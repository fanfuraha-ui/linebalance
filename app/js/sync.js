// Background sync with Supabase over plain REST (no SDK).
//
// Push: every scan, bundle, layout change and rebalance move is written to the
//       tablet first and queued in the outbox. The queue is upserted by the
//       tablet-made UUID, so a retry after a dropped connection never doubles
//       a count. Coupons also have a unique key on the server, so two tablets
//       scanning the same coupon count it once.
// Pull: the line set-up (operators, operations, targets) is refreshed so a
//       manager can change it from the office.
// Auth: each tablet signs in anonymously once and joins its factory with the
//       join code; row-level security then limits it to that factory.
//
// Like a post office box: the tablet drops letters in the box (outbox) all
// day; whenever the van (network) passes, it takes everything in one trip.

import { CONFIG } from './config.js';
import * as store from './store.js';

export const enabled = () => !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);

async function session() {
  let s = await store.getMeta('session');
  const now = Date.now() / 1000;
  if (s && s.expires_at - 60 > now) return s;
  const url = s
    ? `${CONFIG.SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`
    : `${CONFIG.SUPABASE_URL}/auth/v1/signup`;
  const body = s ? { refresh_token: s.refresh_token } : { data: {} };
  const res = await fetch(url, {
    method: 'POST',
    headers: { apikey: CONFIG.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`auth ${res.status}`);
  const j = await res.json();
  s = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || now + j.expires_in, user_id: j.user && j.user.id };
  await store.setMeta('session', s);
  return s;
}

async function rest(path, { method = 'GET', body, prefer } = {}) {
  const s = await session();
  const headers = {
    apikey: CONFIG.SUPABASE_ANON_KEY,
    Authorization: `Bearer ${s.access_token}`,
    'Content-Type': 'application/json',
  };
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${path}`, { method, headers, body: body && JSON.stringify(body) });
  if (!res.ok) throw new Error(`${method} ${path} ${res.status}`);
  return res.status === 204 || res.status === 201 ? null : res.json();
}

async function ensureJoined() {
  if (await store.getMeta('joined')) return;
  if (!CONFIG.FACTORY_JOIN_CODE) throw new Error('no join code');
  await rest('rpc/join_factory', { method: 'POST', body: { code: CONFIG.FACTORY_JOIN_CODE, member_role: 'supervisor' } });
  await store.setMeta('joined', true);
}

// Columns the server accepts per table (anything else stays on the tablet).
const COLUMNS = {
  bundles: ['id', 'factory_id', 'style_id', 'bundle_key', 'cut_no', 'bundle_no', 'size', 'colour', 'qty', 'created_at'],
  scan_events: ['id', 'factory_id', 'line_id', 'operator_id', 'operation_id', 'style_code', 'bundle_key', 'coupon_key', 'qty', 'scanned_at', 'source', 'device_id'],
  operators: ['id', 'line_id', 'operation_id', 'updated_at'],
  rebalance_moves: ['id', 'line_id', 'operator_id', 'kind', 'from_operation_id', 'to_operation_id', 'expected_gain_pph', 'eff_before', 'eff_after', 'rule_text', 'status', 'suggested_at', 'decided_at'],
};
const ORDER = { bundles: 0, operators: 1, scan_events: 2, rebalance_moves: 3 };

const pick = (row, cols) => Object.fromEntries(cols.filter((c) => c in row).map((c) => [c, row[c]]));

export async function pushOutbox() {
  const items = (await store.all('outbox'))
    .sort((a, b) => ORDER[a.table] - ORDER[b.table] || a.queued_at.localeCompare(b.queued_at));
  let sent = 0;
  // Send in batches of 200 per table: one request instead of one per scan.
  for (const table of Object.keys(ORDER)) {
    const rows = items.filter((i) => i.table === table);
    if (table === 'operators') {
      // Layout changes: a supervisor may only change operation_id (see RLS).
      for (const r of rows) {
        await rest(`operators?id=eq.${r.row.id}`, { method: 'PATCH', body: { operation_id: r.row.operation_id, updated_at: r.row.updated_at } });
        await store.del('outbox', r.id);
        sent++;
      }
      continue;
    }
    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200);
      // Scans upsert on the coupon key, so a retry and a second tablet scanning
      // the same coupon both land on the same row. Paper entries get a unique
      // "paper:<uuid>" key.
      const conflict = table === 'scan_events' ? 'factory_id,coupon_key' : 'id';
      await rest(`${table}?on_conflict=${conflict}`, {
        method: 'POST',
        body: chunk.map((r) => pick(r.row, COLUMNS[table])),
        prefer: 'resolution=ignore-duplicates,return=minimal',
      });
      for (const r of chunk) await store.del('outbox', r.id);
      sent += chunk.length;
    }
  }
  return sent;
}

/** Pull operators and operations for this tablet's line (manager edits). */
export async function pullLine(lineId) {
  const [ops, people] = await Promise.all([
    rest(`v_line_operations?line_id=eq.${lineId}&select=*&order=seq`),
    rest(`operators?line_id=eq.${lineId}&active=eq.true&select=id,code,station,name,skills,operation_id`),
  ]);
  if (!ops.length) return false;
  const byId = Object.fromEntries(ops.map((o) => [o.id, o.code]));
  await store.putMany('operations', ops.map((o) => ({
    id: o.id, style_id: o.style_id, seq: o.seq, code: o.code, machine: o.machine_type, sam: Number(o.sam),
    helper_offload: Number(o.helper_offload), after: o.after_codes || [],
    name: { en: o.name_en, sw: o.name_sw }, offload_task: { en: o.offload_en || '', sw: o.offload_sw || '' },
  })));
  await store.putMany('operators', people.map((p) => ({ ...p, line_id: lineId, operation: byId[p.operation_id], active: true })));
  return true;
}

let running = false;
/** Push then pull. Safe to call often; returns a status object for the UI. */
export async function syncNow(lineId) {
  const pending = (await store.all('outbox')).length;
  if (!enabled()) return { state: 'local', pending };
  if (!navigator.onLine) return { state: 'offline', pending };
  if (running) return { state: 'busy', pending };
  running = true;
  try {
    await ensureJoined();
    await pushOutbox();
    if (lineId) await pullLine(lineId);
    await store.setMeta('lastSync', new Date().toISOString());
    return { state: 'synced', pending: (await store.all('outbox')).length };
  } catch (e) {
    console.warn('sync failed', e);
    return { state: 'error', pending: (await store.all('outbox')).length };
  } finally {
    running = false;
  }
}

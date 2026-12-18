// LineBalance Lite: screens and wiring. Everything is written to the tablet
// first (IndexedDB), then synced in the background when there is a network.
import * as store from './store.js';
import * as sync from './sync.js';
import * as scanner from './scanner.js';
import * as E from './engine.js';
import * as seed from './seed.js';
import { t, L, setLang, getLang } from './i18n.js';
import { parseCode, couponCode, badgeCode, bundleKey } from './codes.js';
import { drawReportImage } from './report-image.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hm = (d) => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const r0 = (x) => Math.round(x);
const first = (name) => name.split(' ')[0];

const S = {
  view: 'board',
  line: null, operations: [], operators: [], scans: [], moves: [], bundles: [],
  clockOffset: 0, demo: false, currentOperatorId: null, boardHour: null, bigScreen: false,
  syncState: { state: 'local', pending: 0 }, deviceId: null, lastTickets: null,
};

const now = () => new Date(Date.now() + S.clockOffset);
const opBy = (code) => S.operations.find((o) => o.code === code);
const personBy = (id) => S.operators.find((p) => p.id === id);
const today = () => now();
function ctx() {
  const n = now().toISOString();
  return {
    line: S.line, operations: S.operations, operators: S.operators,
    events: S.scans.filter((e) => e.scanned_at <= n),
    openingWip: S.line.opening_wip || {},
    moves: S.moves,
  };
}

// ---------------------------------------------------------------- loading
async function load() {
  S.deviceId = await store.getMeta('deviceId');
  if (!S.deviceId) { S.deviceId = store.uuid(); await store.setMeta('deviceId', S.deviceId); }
  setLang(await store.getMeta('lang', 'en'));
  S.line = await store.getMeta('line');
  if (!S.line) {
    S.line = { ...seed.LINE, opening_wip: {} };
    await store.setMeta('line', S.line);
    await store.putMany('operations', seed.OPERATIONS);
    await store.putMany('operators', seed.OPERATORS);
  }
  S.operations = (await store.all('operations')).sort((a, b) => a.seq - b.seq);
  S.operators = (await store.all('operators')).sort((a, b) => a.station - b.station);
  S.scans = (await store.all('scans')).sort((a, b) => a.scanned_at.localeCompare(b.scanned_at));
  S.moves = await store.all('moves');
  S.bundles = await store.all('bundles');
  S.clockOffset = await store.getMeta('clockOffset', 0);
  S.demo = await store.getMeta('demo', false);
  S.currentOperatorId = await store.getMeta('currentOperatorId', null);
}

// ---------------------------------------------------------------- shell
const NAV = [
  ['scan', 'i-scan'], ['board', 'i-board'], ['balance', 'i-balance'], ['report', 'i-report'],
  ['paper', 'i-paper'], ['tickets', 'i-ticket'], ['setup', 'i-setup'],
];

function icon(id, cls = 'ico') {
  return `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
}

function renderShell() {
  $('#nav').innerHTML = NAV.map(([v, ic]) => `
    <button class="nav-btn${S.view === v ? ' on' : ''}" data-go="${v}" aria-current="${S.view === v}">
      ${icon(ic)}<span>${t('nav_' + v)}</span>
    </button>`).join('');
  $('#line-name').textContent = `${S.line.name} · ${seed.STYLE.code}`;
  $('#clock').textContent = hm(now()) + (S.demo ? ' · DEMO' : '');
  document.querySelectorAll('.lang b').forEach((b) => b.classList.toggle('on', b.dataset.lang === getLang()));
  const st = S.syncState;
  const net = $('#net');
  net.className = 'net ' + (st.state === 'offline' || st.state === 'error' ? 'off' : st.state === 'local' ? 'local' : 'on');
  net.textContent = st.state === 'local' ? t('local') : st.state === 'offline' ? t('offline') : st.pending ? t('pending', { n: st.pending }) : t('synced');
  document.body.classList.toggle('big', S.bigScreen && S.view === 'board');
}

function go(view) {
  if (S.view === 'scan' && view !== 'scan') scanner.stop();
  S.view = view;
  render();
  window.scrollTo(0, 0);
}

function render() {
  renderShell();
  const v = $('#view');
  const screens = { scan: viewScan, board: viewBoard, balance: viewBalance, report: viewReport, paper: viewPaper, tickets: viewTickets, setup: viewSetup };
  v.innerHTML = screens[S.view]();
  v.dataset.view = S.view;
  if (S.view === 'scan') afterScan();
}

let toastTimer;
function toast(msg, kind = 'ok') {
  const el = $('#toast');
  el.textContent = msg;
  el.className = `toast ${kind}`;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3500);
}

// ---------------------------------------------------------------- recording
async function saveScan(row, { queue = true } = {}) {
  await store.put('scans', row);
  S.scans.push(row);
  S.scans.sort((a, b) => a.scanned_at.localeCompare(b.scanned_at));
  if (queue) {
    await store.enqueue('scan_events', row);
    S.syncState.pending++;
  }
}

function scanRow(operator, op, { qty, styleCode, bundle, coupon, source, at }) {
  return {
    id: store.uuid(), factory_id: seed.FACTORY.id, line_id: S.line.id,
    operator_id: operator.id, operation_id: op.id, operation_code: op.code,
    style_code: styleCode, bundle_key: bundle || null, coupon_key: coupon || `paper:${store.uuid()}`,
    qty, scanned_at: (at || now()).toISOString(), source, device_id: S.deviceId,
  };
}

/** Handle any scanned or typed code. Returns a result for feedback. */
export async function handleCode(raw) {
  const c = parseCode(raw);
  if (!c) return feedback(false, t('scan_bad'));
  if (c.type === 'badge') {
    const p = S.operators.find((x) => x.code === c.operatorCode);
    if (!p) return feedback(false, t('scan_bad'));
    await setOperator(p.id);
    return feedback(true, `${t('station')} ${p.station} · ${p.name}`);
  }
  const p = personBy(S.currentOperatorId);
  if (!p) return feedback(false, t('scan_badge'));
  const op = opBy(c.opCode);
  if (!op) return feedback(false, t('scan_bad'));
  const dupe = S.scans.find((s) => s.coupon_key === c.couponId);
  if (dupe) {
    const who = personBy(dupe.operator_id);
    return feedback(false, t('scan_dupe', { time: hm(dupe.scanned_at), station: who ? who.station : '?' }));
  }
  await saveScan(scanRow(p, op, { qty: c.qty, styleCode: c.styleCode, bundle: c.bundleId, coupon: c.couponId, source: 'scan' }));
  const note = p.operation !== op.code ? ' · ' + t('scan_wrong_op', { name: first(p.name), op: L(opBy(p.operation).name) }) : '';
  return feedback(true, t('scan_ok', { qty: c.qty, op: L(op.name) }) + note);
}

function feedback(ok, msg) {
  scanner.beep(ok);
  const f = $('#flash');
  f.className = `flash ${ok ? 'ok' : 'bad'}`;
  f.innerHTML = `${icon(ok ? 'i-check' : 'i-x', 'flash-ico')}<span>${esc(msg)}</span>`;
  f.hidden = false;
  clearTimeout(f._t);
  f._t = setTimeout(() => { f.hidden = true; }, ok ? 1100 : 2600);
  if (S.view === 'scan') { const keep = $('#wedge') && $('#wedge').value; render(); if (keep) $('#wedge').value = ''; }
  return { ok, msg };
}

async function setOperator(id) {
  S.currentOperatorId = id;
  await store.setMeta('currentOperatorId', id);
}

// ---------------------------------------------------------------- SCAN
function stationGrid(selectedId, attr = 'data-pick') {
  return `<div class="stations">${S.operators.map((p) => `
    <button class="st-btn${p.id === selectedId ? ' on' : ''}" ${attr}="${p.id}">
      <b>${p.station}</b><span>${esc(first(p.name))}</span><small>${esc(L(opBy(p.operation).name))}</small>
    </button>`).join('')}</div>`;
}

function viewScan() {
  const p = personBy(S.currentOperatorId);
  if (!p) {
    return `<section class="panel">
      <h2>${t('scan_who')}</h2><p class="muted">${t('scan_badge')}</p>
      ${wedgeBox()}
      ${stationGrid(null)}
    </section>`;
  }
  const op = opBy(p.operation);
  const start = E.shiftStartOn(S.line, today()).toISOString();
  const mine = S.scans.filter((s) => s.operator_id === p.id && s.scanned_at >= start && s.scanned_at <= now().toISOString());
  const pieces = mine.reduce((s, e) => s + e.qty, 0);
  return `<section class="scan-grid">
    <div class="panel who">
      <p class="eyebrow">${t('scan_for')}</p>
      <div class="who-row"><span class="badge-no">${p.station}</span>
        <div><h2>${esc(p.name)}</h2><p class="muted">${esc(L(op.name))} · SAM ${op.sam.toFixed(2)}</p></div></div>
      <div class="today"><span>${t('scan_today')}</span><b>${pieces}</b><small>${t('pcs')}</small></div>
      <button class="btn ghost wide" data-act="change-op">${icon('i-swap')} ${t('scan_change')}</button>
      <ol class="recent">${mine.slice(-6).reverse().map((s) => `<li><b>${hm(s.scanned_at)}</b> ${esc(s.bundle_key || 'paper')} <span>+${s.qty}</span></li>`).join('')}</ol>
    </div>
    <div class="panel cam">
      <p class="eyebrow">${t('scan_coupon')}</p>
      <div class="viewfinder"><video id="video" playsinline muted></video>
        <div class="frame"></div>
        <button class="btn primary cam-btn" data-act="camera">${icon('i-camera')} ${scanner.running() ? t('scan_stop') : t('scan_camera_on')}</button>
      </div>
      ${wedgeBox()}
    </div>
  </section>`;
}

function wedgeBox() {
  return `<form class="wedge" data-form="wedge">
    <label for="wedge">${t('scan_type')}</label>
    <div class="row"><input id="wedge" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="LB1|C|PL-100|C12-001|P05|10">
    <button class="btn">${t('scan_add')}</button></div>
  </form>`;
}

function afterScan() {
  const w = $('#wedge');
  // Keep the box focused for hand scanners, but not on touch-only tablets
  // where focusing would pop up the keyboard and hide the screen.
  if (w && matchMedia('(pointer: fine)').matches) w.focus();
}

// ---------------------------------------------------------------- BOARD
function currentSlot() {
  const slots = E.hourSlots(S.line, today());
  const n = now();
  const live = slots.filter((s) => s.from <= n);
  return { slots: live, idx: S.boardHour ?? Math.max(0, live.length - 1) };
}

function viewBoard() {
  const { slots, idx } = currentSlot();
  if (!slots.length) return `<section class="panel empty"><h2>${t('nav_board')}</h2><p>${t('set_shift')} ${S.line.shift_start}</p></section>`;
  const slot = slots[Math.min(idx, slots.length - 1)];
  const a = E.analyseWindow(ctx(), slot.from, slot.to, now());
  const live = idx === slots.length - 1;
  const noScans = !S.scans.length;
  const B = a.bottleneck;
  return `
  ${noScans ? `<div class="banner">${t('set_demo_help')} <button class="btn primary" data-act="demo">${t('set_demo')}</button></div>` : ''}
  <section class="kpis">
    ${kpi(t('board_pace'), r0(a.linePace), t('board_pcs_hr'), `${t('board_target')} ${r0(a.lineTarget)} · ${live ? t('board_now') : hm(slot.from)}`)}
    ${kpi(t('board_eff'), r0(a.lineEff) + '%', '', `plan ${r0(S.line.plan_efficiency * 100)}%`)}
    ${noScans ? kpi(t('board_bottleneck'), '–', '', '') : kpi(t('board_bottleneck'), B.op.code, '', esc(L(B.op.name)) + ` · ${r0(B.capacity)} ${t('board_pcs_hr')}`, 'bad')}
    ${kpi(t('board_balance'), r0(a.plannedBalance) + '%', '', t('rep_balance'))}
  </section>
  <div class="hourbar">
    <span class="k-label">${t('board_hour')}</span>
    <div class="chips">${slots.map((s, i) => `<button class="chip${i === idx ? ' on' : ''}" data-hour="${i}">${hm(s.from)}${i === slots.length - 1 ? ' · ' + t('board_now') : ''}</button>`).join('')}</div>
    <button class="btn ghost" data-act="big">${icon('i-expand')} ${t('board_tv')}</button>
  </div>
  <section class="tiles" aria-label="${t('nav_board')}">
    ${a.stations.map((s) => tile(s, live)).join('')}
  </section>
  <p class="legend">${['ok', 'watch', 'slow', 'bottleneck', 'idle', 'assist'].map((f) => `<span class="lg ${f}"><i></i>${t('flag_' + f)}</span>`).join('')}</p>`;
}

function kpi(label, value, unit, sub, cls = '') {
  return `<div class="kpi ${cls}"><span class="k-label">${label}</span><b class="k-val">${value}<small>${unit}</small></b><span class="k-sub">${sub}</span></div>`;
}

function tile(s, live) {
  const why = s.flag === 'idle' ? (s.reason === 'no_scan' ? t('idle_no_scan', { m: s.quietFor }) : t('idle_starved')) : t('flag_' + s.flag);
  return `<article class="tile ${s.flag}">
    <header><b class="st-no">${s.operator.station}</b><span class="st-name">${esc(first(s.operator.name))}</span></header>
    <p class="st-op">${esc(s.op ? L(s.op.name) : '')}</p>
    ${s.flag === 'assist' ? `<p class="st-big">${icon('i-hands', 'ico big')}</p>` : `<p class="st-big">${s.pieces}<small>/${r0(s.target)}</small></p>`}
    <footer>${icon(flagIcon(s.flag))}<span>${esc(why)}</span></footer>
  </article>`;
}
const flagIcon = (f) => ({ ok: 'i-check', watch: 'i-eye', slow: 'i-down', bottleneck: 'i-alert', idle: 'i-pause', assist: 'i-hands' }[f]);

// ---------------------------------------------------------------- BALANCE
function viewBalance() {
  const n = now();
  const from = new Date(Math.max(n.getTime() - 3600000, E.shiftStartOn(S.line, today()).getTime()));
  const a = E.analyseWindow(ctx(), from, n, n);
  const sug = E.suggestMoves(ctx(), a);
  S.suggestions = sug; // what the supervisor sees is exactly what gets saved
  const B = a.bottleneck;
  const maxCap = Math.max(...a.ops.map((o) => o.capacity), a.lineTarget) * 1.05;
  const todayMoves = S.moves.filter((m) => m.suggested_at >= E.shiftStartOn(S.line, today()).toISOString()).sort((x, y) => y.suggested_at.localeCompare(x.suggested_at));
  return `<section class="bal-grid">
    <div>
      <h2>${t('bal_title')}</h2>
      <p class="muted">${t('bal_based', { from: hm(from), to: hm(n) })}</p>
      <div class="limit">${icon('i-alert')} <span>${t('bal_limit', { op: `<b>${B.op.code} ${esc(L(B.op.name))}</b>`, cap: r0(B.capacity) })}</span></div>
      ${sug.length ? sug.map((s, i) => suggestionCard(s, i)).join('') : `<div class="panel">${t('bal_none')}</div>`}
      ${todayMoves.length ? `<h3>${t('bal_moves_today')}</h3><ul class="moves">${todayMoves.map((m) => `<li><b>${hm(m.decided_at || m.suggested_at)}</b> ${esc(m.text)} <span class="tag ${m.status}">${m.status === 'applied' ? t('bal_done') : t('bal_skip')}</span></li>`).join('')}</ul>` : ''}
    </div>
    <div class="panel pipes" aria-label="capacity">
      <h3>${t('bal_cap')}</h3>
      <p class="muted small">${t('bal_cap_help')}</p>
      ${a.ops.map((o) => `
        <div class="pipe${o === B ? ' neck' : ''}">
          <span class="p-code">${o.op.code}</span>
          <span class="p-name">${esc(L(o.op.name))}<small>${o.sewers.length}${o.helpers.length ? ' + ' + o.helpers.length + 'h' : ''} · ${o.op.machine}</small></span>
          <span class="p-bar"><i style="width:${(o.capacity / maxCap) * 100}%"></i><em style="left:${(a.lineTarget / maxCap) * 100}%"></em></span>
          <span class="p-val">${r0(o.capacity)}</span>
        </div>`).join('')}
    </div>
  </section>`;
}

function suggestionText(s) {
  const toStation = S.operators.filter((p) => p.operation === s.to.code).map((p) => p.station)[0];
  if (s.kind === 'assist') return t('bal_assist', { name: s.operator.name, from: s.operator.station, to: toStation, task: L(s.to.offload_task) });
  if (s.kind === 'split') return t('bal_split', { name: s.operator.name, from: s.operator.station, share: s.share, toOp: `${s.to.code} ${L(s.to.name)}` });
  if (s.kind === 'check') return t('bal_check', { name: first(s.operator.name), from: s.operator.station, now: r0((s.effNow / s.skill) * 100) });
  return t('bal_move', { name: s.operator.name, from: s.operator.station, fromOp: L(s.from.name), toOp: `${s.to.code} ${L(s.to.name)}` });
}

const RULE_WHY = {
  assist: (s) => `Rule 1: ${s.to.code} has ${s.to.helper_offload.toFixed(2)} min of hand work per piece. A helper doing it cuts the machinist's time from ${s.to.sam.toFixed(2)} to ${(s.to.sam - s.to.helper_offload).toFixed(2)} min. ${s.from.code} keeps ${r0(s.capD)} pcs/hr, still above the line.`,
  move: (s) => `Rule 2: ${s.operator.name.split(' ')[0]} is rated ${r0((s.operator.skills[s.to.machine] || 0) * 100)}% on ${s.to.machine}. ${s.to.code} rises to ${r0(s.capB)} pcs/hr; ${s.from.code} falls to ${r0(s.capD)} pcs/hr.`,
  split: (s) => `Rule 2b: ${s.from.code} can make ${r0(s.capD / (1 - s.share / 100))} pcs/hr with one person, far more than the line needs. Giving ${s.share}% of the hour to ${s.to.code} still leaves ${r0(s.capD)} pcs/hr.`,
  check: (s) => `Rule 3: usual pace ${r0(s.skill * 100)}%, last hour ${r0(s.effNow * 100)}%, with work waiting. Fixing the cause is worth more than moving people.`,
};

function suggestionCard(s, i) {
  return `<article class="sug" data-sug="${i}">
    <div class="sug-main">
      <span class="sug-n">${i + 1}</span>
      <div><p class="sug-text">${esc(suggestionText(s))}</p>
        <p class="sug-gain"><b>${t('bal_gain', { gain: s.gain })}</b> · ${t('bal_eff', { a: s.effBefore, b: s.effAfter })} · ${t('bal_next', { op: s.nextLimit.code })}${s.needsSpare || s.kind === 'split' ? ' · ' + t('bal_spare', { m: s.to.machine }) : ''}</p>
        <details><summary>${t('bal_why')}</summary><p>${esc(RULE_WHY[s.kind](s))}</p></details>
      </div>
    </div>
    <div class="sug-acts"><button class="btn primary" data-apply="${i}">${icon('i-check')} ${t('bal_apply')}</button><button class="btn ghost" data-skip="${i}">${t('bal_skip')}</button></div>
  </article>`;
}

async function decide(i, apply) {
  const n = now();
  const s = (S.suggestions || [])[i];
  if (!s) return;
  const move = {
    id: store.uuid(), line_id: S.line.id, operator_id: s.operator.id, kind: s.kind,
    from_operation_id: s.from.id, to_operation_id: s.to.id, expected_gain_pph: s.gain,
    eff_before: s.effBefore, eff_after: s.effAfter, rule_text: RULE_WHY[s.kind](s), text: suggestionText(s),
    status: apply ? 'applied' : 'skipped', suggested_at: n.toISOString(), decided_at: n.toISOString(),
  };
  await store.put('moves', move);
  await store.enqueue('rebalance_moves', move);
  S.moves.push(move);
  if (apply && (s.kind === 'assist' || s.kind === 'move')) {
    const p = { ...personBy(s.operator.id), operation: s.to.code, operation_id: s.to.id, updated_at: n.toISOString() };
    await store.put('operators', p);
    await store.enqueue('operators', p);
    S.operators = S.operators.map((x) => (x.id === p.id ? p : x));
  }
  if (apply) toast(t('bal_applied'));
  render();
}

// ---------------------------------------------------------------- REPORT
function buildReport() {
  return E.dayReport(ctx(), today(), now());
}

function viewReport() {
  const r = buildReport();
  const maxLost = Math.max(1, ...r.perOp.map((o) => o.lost));
  const maxHour = Math.max(1, ...r.hours.map((h) => Math.max(h.output, h.target)));
  const finished = now() >= new Date(r.day.getTime() + S.line.shift_minutes * 60000);
  return `<section class="report" id="report">
    <header class="rep-head">
      <div><h2>${t('rep_title')} · ${r.day.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</h2>
      <p class="muted">${esc(seed.FACTORY.name)} · ${esc(S.line.name)} · ${esc(seed.STYLE.name)} · ${hm(r.from)}–${hm(r.to)}${finished ? '' : ' (' + t('rep_so_far') + ')'}</p></div>
      <div class="rep-acts no-print"><button class="btn primary" data-act="share-img">${icon('i-share')} ${t('rep_share_img')}</button><button class="btn" data-act="pdf">${icon('i-print')} ${t('rep_pdf')}</button></div>
    </header>
    <div class="kpis four">
      ${kpi(t('rep_output'), r.output, t('pcs'), `${t('rep_target')} ${r.target}`)}
      ${kpi(t('rep_eff'), r0(r.lineEff) + '%', '', `${r.operatorsPresent} ${t('rep_ops_people')} · plan ${r0(S.line.plan_efficiency * 100)}%`)}
      ${kpi(t('rep_lost'), (r.lostTotal / 60).toFixed(1), t('rep_hrs'), `${r0(r.idleTotal / 60 * 10) / 10} ${t('rep_hrs')} ${t('rep_idle')}`, 'bad')}
      ${kpi(t('rep_balance'), r0(r.plannedBalance) + '%', '', 'SAM ' + E.totalSam(S.operations).toFixed(2))}
    </div>
    <div class="rep-grid">
      <div class="panel">
        <h3>${t('rep_top')}</h3>
        <ol class="top3">${r.topBottlenecks.map((b) => `<li><b>${b.op.code} ${esc(L(b.op.name))}</b><span>${t('rep_was_limit', { h: b.hours, p: r0(b.piecesLost) })}</span></li>`).join('')}</ol>
        <h3>${t('rep_hours')}</h3>
        <div class="hours-chart" role="img" aria-label="${t('rep_hours')}">
          ${r.hours.map((h) => `<div class="hc" title="${hm(h.from)}: ${h.output} / ${h.target}">
            <span class="hc-val">${h.output}</span>
            <span class="hc-col"><i style="height:${(h.output / maxHour) * 100}%"></i><em style="bottom:${(h.target / maxHour) * 100}%"></em></span>
            <span class="hc-lab">${hm(h.from)}</span><span class="hc-b">${h.bottleneck.code}</span></div>`).join('')}
        </div>
        <p class="legend small"><span><span class="lg-bar"></span> ${t('rep_out')}</span><span><span class="lg-dash"></span> ${t('rep_target').toLowerCase()}</span><span>${t('rep_code_note')}</span></p>
      </div>
      <div class="panel">
        <h3>${t('rep_ops')}</h3>
        <p class="legend small"><span><span class="sw slow"></span>${t('rep_slow')}</span><span><span class="sw idle"></span>${t('rep_idle')}</span></p>
        ${r.perOp.slice().sort((x, y) => y.lost - x.lost).map((o) => `
          <div class="lost" title="${o.op.code}: ${r0(o.lost)} min lost (${r0(o.idle)} idle)">
            <span class="l-code">${o.op.code}</span><span class="l-name">${esc(L(o.op.name))}</span>
            <span class="l-bar"><i class="slow" style="width:${(o.slow / maxLost) * 100}%"></i><i class="idle" style="width:${(o.idle / maxLost) * 100}%"></i></span>
            <span class="l-val">${r0(o.lost)} ${t('rep_min')}</span><span class="l-eff">${r0(o.eff)}%</span>
          </div>`).join('')}
      </div>
    </div>
    <div class="panel">
      <h3>${t('rep_operators')}</h3>
      <table class="ops-table"><thead><tr><th>#</th><th>Name</th><th>${t('pap_op')}</th><th>${t('pcs')}</th><th>Eff.</th></tr></thead>
      <tbody>${r.operators.map((s) => `<tr><td>${s.operator.station}</td><td>${esc(s.operator.name)}</td><td>${s.moved ? s.moved.join(' → ') + ' · ' : ''}${esc(s.op ? s.op.code + ' ' + L(s.op.name) : '')}</td><td>${s.pieces}</td><td>${s.eff == null ? '–' : r0(s.eff) + '%'}</td></tr>`).join('')}</tbody></table>
    </div>
  </section>`;
}

async function shareImage() {
  const r = buildReport();
  const canvas = drawReportImage(r, { line: S.line, factory: seed.FACTORY, style: seed.STYLE, operations: S.operations, t, L });
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
  const file = new File([blob], `linebalance-${r.day.toISOString().slice(0, 10)}.png`, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: t('rep_title') }); return; } catch { /* cancelled */ }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ---------------------------------------------------------------- PAPER
const paper = { operatorId: null, qty: 10, hour: null };
function viewPaper() {
  const slots = E.hourSlots(S.line, today()).filter((s) => s.from <= now());
  if (paper.hour == null) paper.hour = Math.max(0, slots.length - 1);
  const p = personBy(paper.operatorId);
  const start = E.shiftStartOn(S.line, today()).toISOString();
  const entered = S.scans.filter((s) => s.source === 'paper' && s.scanned_at >= start).slice(-8).reverse();
  return `<section class="paper-grid">
    <div class="panel">
      <h2>${t('pap_title')}</h2><p class="muted">${t('pap_help')}</p>
      <h3>1 · ${t('pap_station')}</h3>
      ${stationGrid(paper.operatorId, 'data-paper-op')}
    </div>
    <div class="panel">
      <h3>2 · ${t('pap_op')}</h3>
      <select id="pap-op" class="big-select">${S.operations.map((o) => `<option value="${o.code}" ${p && p.operation === o.code ? 'selected' : ''}>${o.code} · ${esc(L(o.name))}</option>`).join('')}</select>
      <h3>3 · ${t('pap_qty')}</h3>
      <div class="stepper"><button class="btn" data-qty="-1">−</button><output id="pap-qty">${paper.qty}</output><button class="btn" data-qty="1">+</button></div>
      <div class="chips">${[5, 10, 20, 30].map((q) => `<button class="chip${paper.qty === q ? ' on' : ''}" data-qset="${q}">${q}</button>`).join('')}</div>
      <h3>4 · ${t('pap_hour')}</h3>
      <div class="chips">${slots.map((s, i) => `<button class="chip${i === paper.hour ? ' on' : ''}" data-phour="${i}">${hm(s.from)}</button>`).join('')}</div>
      <button class="btn primary wide save" data-act="paper-save" ${p ? '' : 'disabled'}>${icon('i-check')} ${t('pap_save')}</button>
      <h3>${t('pap_recent')}</h3>
      <ul class="moves">${entered.map((s) => `<li><b>${hm(s.scanned_at)}</b> ${t('station')} ${personBy(s.operator_id)?.station} · ${s.operation_code} <span>+${s.qty}</span></li>`).join('')}</ul>
    </div>
  </section>`;
}

async function paperSave() {
  const p = personBy(paper.operatorId);
  if (!p) return;
  const op = opBy($('#pap-op').value);
  const slot = E.hourSlots(S.line, today())[paper.hour];
  // A paper line is dated to the middle of the hour it was written in, or now if that is earlier.
  const at = new Date(Math.min(slot.from.getTime() + 30 * 60000, now().getTime()));
  await saveScan(scanRow(p, op, { qty: paper.qty, styleCode: seed.STYLE.code, source: 'paper', at }));
  toast(`${t('pap_saved')}: ${t('station')} ${p.station} +${paper.qty}`);
  render();
}

// ---------------------------------------------------------------- TICKETS
const tix = { cut: 'C12', colour: 'Navy', sizes: { S: 20, M: 40, L: 40, XL: 20, XXL: 0 }, bundle: 10 };
function viewTickets() {
  const total = Object.values(tix.sizes).reduce((a, b) => a + b, 0);
  const last = S.lastTickets;
  return `<section class="tix-grid">
    <div class="panel">
      <h2>${t('tix_title')}</h2>
      <div class="field"><span>${t('tix_style')}</span><b>${seed.STYLE.code} · ${esc(seed.STYLE.name)} · ${S.operations.length} ops</b></div>
      <label class="field"><span>${t('tix_cut')}</span><input id="tx-cut" value="${esc(tix.cut)}" maxlength="6"></label>
      <div class="field"><span>${t('tix_colour')}</span><div class="chips">${seed.STYLE.colours.map((c) => `<button class="chip${tix.colour === c ? ' on' : ''}" data-colour="${c}">${c}</button>`).join('')}</div></div>
      <div class="field"><span>${t('tix_sizes')}</span>
        <div class="sizes">${Object.entries(tix.sizes).map(([k, v]) => `<div class="size"><b>${k}</b><button class="btn" data-size="${k}" data-d="-10">−</button><output>${v}</output><button class="btn" data-size="${k}" data-d="10">+</button></div>`).join('')}</div></div>
      <div class="field"><span>${t('tix_bundle')}</span><div class="chips">${[10, 12, 20, 25, 30].map((q) => `<button class="chip${tix.bundle === q ? ' on' : ''}" data-bsize="${q}">${q}</button>`).join('')}</div></div>
      <p class="field"><span>${t('tix_total')}</span><b>${total}</b></p>
      <button class="btn primary wide" data-act="make-tix" ${total ? '' : 'disabled'}>${icon('i-ticket')} ${t('tix_make')}</button>
      <button class="btn wide" data-act="badges">${icon('i-print')} ${t('tix_badges')}</button>
    </div>
    <div class="panel">
      ${last ? `<p class="ok-line">${icon('i-check')} ${t('tix_made', { n: last.length, c: last.length * S.operations.length })}</p>
        <button class="btn primary" data-act="print-tix">${icon('i-print')} ${t('tix_print')}</button>
        <div class="tix-preview">${ticketHtml(last[0])}</div>` : `<div class="tix-preview muted">${ticketHtml(sampleBundle())}</div>`}
    </div>
  </section>`;
}

function sampleBundle() {
  return { style: seed.STYLE.code, cut: tix.cut, bundle_no: 1, size: 'M', colour: tix.colour, qty: tix.bundle };
}

function qrSvg(text, cell = 3) {
  const q = window.qrcode(0, 'M');
  q.addData(text);
  q.make();
  return q.createSvgTag({ cellSize: cell, margin: 2, scalable: true });
}

function ticketHtml(b) {
  return `<div class="ticket">
    <div class="t-head"><b>${esc(b.style)}</b><span>${esc(b.cut)}-${String(b.bundle_no).padStart(3, '0')}</span><span>${esc(b.size)} · ${esc(b.colour)}</span><b>${b.qty} pcs</b></div>
    <div class="coupons">${S.operations.map((o) => `<div class="coupon">
      ${qrSvg(couponCode(b.style, b.cut, b.bundle_no, o.code, b.qty))}
      <b>${o.code}</b><span>${esc(o.name.en)}</span><small>${esc(b.cut)}-${String(b.bundle_no).padStart(3, '0')} · ${b.size} · ${b.qty}</small></div>`).join('')}</div>
  </div>`;
}

async function makeTickets() {
  tix.cut = ($('#tx-cut').value || 'C1').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'C1';
  const bundles = [];
  let no = 1;
  for (const [size, total] of Object.entries(tix.sizes)) {
    for (let left = total; left > 0; left -= tix.bundle) {
      const qty = Math.min(tix.bundle, left);
      const key = bundleKey(seed.STYLE.code, tix.cut, no);
      bundles.push({ id: key, bundle_key: key, factory_id: seed.FACTORY.id, style_id: seed.STYLE.id, style: seed.STYLE.code, cut: tix.cut, cut_no: tix.cut, bundle_no: no, size, colour: tix.colour, qty, created_at: now().toISOString() });
      no++;
    }
  }
  await store.putMany('bundles', bundles);
  for (const b of bundles) await store.enqueue('bundles', b);
  S.bundles.push(...bundles);
  S.lastTickets = bundles;
  render();
}

function printHtml(html) {
  $('#print').innerHTML = html;
  document.body.classList.add('printing');
  window.print();
  setTimeout(() => document.body.classList.remove('printing'), 500);
}

function printTickets() {
  printHtml(S.lastTickets.map((b) => `<div class="print-ticket">${ticketHtml(b)}</div>`).join(''));
}

function printBadges() {
  printHtml(`<div class="badges">${S.operators.map((p) => `<div class="badge">${qrSvg(badgeCode(p.code), 4)}<b>${p.station}</b><span>${esc(p.name)}</span><small>${p.code}</small></div>`).join('')}</div>`);
}

// ---------------------------------------------------------------- SETUP
function viewSetup() {
  return `<section class="setup-grid">
    <div class="panel">
      <h2>${t('set_title')}</h2>
      <div class="field"><span>${t('set_line')}</span><b>${esc(S.line.name)} · ${esc(seed.FACTORY.name)}</b></div>
      <div class="field"><span>${t('set_shift')}</span><b>${S.line.shift_start} · ${S.line.shift_minutes} min</b></div>
      <div class="field"><span>${t('set_plan')}</span><div class="chips">${[0.6, 0.65, 0.7, 0.75, 0.8, 0.85].map((v) => `<button class="chip${S.line.plan_efficiency === v ? ' on' : ''}" data-plan="${v}">${r0(v * 100)}%</button>`).join('')}</div></div>
      <div class="field"><span>${t('set_lang')}</span><div class="chips"><button class="chip${getLang() === 'en' ? ' on' : ''}" data-setlang="en">English</button><button class="chip${getLang() === 'sw' ? ' on' : ''}" data-setlang="sw">Kiswahili</button></div></div>
      <hr>
      <p class="muted">${t('set_demo_help')}</p>
      <div class="row wrap">
        <button class="btn primary" data-act="demo">${icon('i-play')} ${t('set_demo')}</button>
        ${S.demo ? `<button class="btn" data-act="demo-end">${t('set_end')}</button><button class="btn" data-act="live">${t('set_live')}</button>` : ''}
      </div>
      <hr>
      <button class="btn danger" data-act="reset">${t('set_reset')}</button>
    </div>
    <div class="panel">
      <h3>${t('set_layout')}</h3>
      <table class="layout"><tbody>${S.operators.map((p) => `<tr><td><b>${p.station}</b></td><td>${esc(p.name)}<br><small class="muted">${Object.entries(p.skills).map(([m, v]) => `${m} ${r0(v * 100)}%`).join(' · ')}</small></td>
        <td><select data-assign="${p.id}">${S.operations.map((o) => `<option value="${o.code}" ${p.operation === o.code ? 'selected' : ''}>${o.code} ${esc(L(o.name))}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>
    </div>
  </section>`;
}

/** Demo: pin the clock to 12:10 today and fill today with a simulated shift. */
async function loadDemo(at = '12:10') {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  const start = E.shiftStartOn(S.line, d);
  const { events, openingWip } = seed.simulateShift(start, { operators: seed.OPERATORS, operations: S.operations });
  await store.clear('scans');
  await store.clear('moves');
  await store.clear('outbox');
  await store.putMany('operators', seed.OPERATORS);
  S.operators = seed.OPERATORS.map((p) => ({ ...p }));
  const rows = events.map((e) => {
    const op = opBy(e.operation_code);
    const coupon = `${bundleKey(e.style_code, 'D', e.bundle_no)}:${e.operation_code}`;
    return { ...e, id: store.uuid(), factory_id: seed.FACTORY.id, line_id: S.line.id, operation_id: op.id, bundle_key: bundleKey(e.style_code, 'D', e.bundle_no), coupon_key: coupon, device_id: S.deviceId };
  });
  await store.putMany('scans', rows);
  S.scans = rows;
  S.moves = [];
  S.line = { ...S.line, opening_wip: openingWip };
  await store.setMeta('line', S.line);
  await setClock(at);
  S.demo = true;
  await store.setMeta('demo', true);
  S.boardHour = null;
  S.syncState.pending = 0;
  toast(t('set_demo_on'));
}

async function setClock(at) {
  const target = new Date();
  const [h, m] = at.split(':').map(Number);
  target.setHours(h, m, 0, 0);
  S.clockOffset = target.getTime() - Date.now();
  await store.setMeta('clockOffset', S.clockOffset);
}

async function resetAll() {
  for (const s of ['scans', 'moves', 'outbox', 'bundles']) await store.clear(s);
  await store.putMany('operators', seed.OPERATORS);
  S.operators = seed.OPERATORS.map((p) => ({ ...p }));
  S.scans = []; S.moves = []; S.bundles = []; S.lastTickets = null;
  S.clockOffset = 0; S.demo = false;
  S.line = { ...S.line, opening_wip: {} };
  await store.setMeta('line', S.line);
  await store.setMeta('clockOffset', 0);
  await store.setMeta('demo', false);
}

// ---------------------------------------------------------------- events
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('button, [data-lang]');
  if (!b) return;
  const d = b.dataset;
  if (d.go) return go(d.go);
  if (b.classList.contains('lang')) { const l = getLang() === 'en' ? 'sw' : 'en'; setLang(l); await store.setMeta('lang', l); return render(); }
  if (d.lang) { setLang(d.lang); await store.setMeta('lang', d.lang); return render(); }
  if (d.pick) { await setOperator(d.pick); return render(); }
  if (d.hour != null) { S.boardHour = Number(d.hour); return render(); }
  if (d.apply != null) return decide(Number(d.apply), true);
  if (d.skip != null) return decide(Number(d.skip), false);
  if (d.paperOp) { paper.operatorId = d.paperOp; return render(); }
  if (d.qty) { paper.qty = Math.max(1, paper.qty + Number(d.qty)); return render(); }
  if (d.qset) { paper.qty = Number(d.qset); return render(); }
  if (d.phour != null) { paper.hour = Number(d.phour); return render(); }
  if (d.colour) { tix.colour = d.colour; return render(); }
  if (d.size) { tix.sizes[d.size] = Math.max(0, tix.sizes[d.size] + Number(d.d)); tix.cut = $('#tx-cut').value || tix.cut; return render(); }
  if (d.bsize) { tix.bundle = Number(d.bsize); tix.cut = $('#tx-cut').value || tix.cut; return render(); }
  if (d.plan) { S.line = { ...S.line, plan_efficiency: Number(d.plan) }; await store.setMeta('line', S.line); return render(); }
  if (d.setlang) { setLang(d.setlang); await store.setMeta('lang', d.setlang); return render(); }
  switch (d.act) {
    case 'change-op': await setOperator(null); return render();
    case 'camera':
      if (scanner.running()) { scanner.stop(); return render(); }
      try { await scanner.start($('#video'), handleCode); $('[data-act=camera]').innerHTML = `${icon('i-camera')} ${t('scan_stop')}`; } catch { toast(t('scan_no_camera'), 'bad'); }
      return;
    case 'big': S.bigScreen = !S.bigScreen; return render();
    case 'demo': await loadDemo(); return render();
    case 'demo-end': await setClock('17:05'); toast(t('set_end')); S.view = 'report'; return render();
    case 'live': S.clockOffset = 0; await store.setMeta('clockOffset', 0); return render();
    case 'reset': if (confirm(t('set_reset_q'))) { await resetAll(); render(); } return;
    case 'share-img': return shareImage();
    case 'pdf': return window.print();
    case 'paper-save': return paperSave();
    case 'make-tix': return makeTickets();
    case 'print-tix': return printTickets();
    case 'badges': return printBadges();
    default:
  }
});

document.addEventListener('submit', async (ev) => {
  if (ev.target.dataset.form !== 'wedge') return;
  ev.preventDefault();
  const v = $('#wedge').value;
  $('#wedge').value = '';
  if (v.trim()) await handleCode(v);
});

document.addEventListener('change', async (ev) => {
  const sel = ev.target.closest('[data-assign]');
  if (!sel) return;
  const op = opBy(sel.value);
  const p = { ...personBy(sel.dataset.assign), operation: op.code, operation_id: op.id, updated_at: now().toISOString() };
  await store.put('operators', p);
  await store.enqueue('operators', p);
  S.operators = S.operators.map((x) => (x.id === p.id ? p : x));
  toast(`${t('station')} ${p.station} → ${op.code}`);
});

async function doSync() {
  S.syncState = await sync.syncNow(S.line && S.line.id);
  if (S.syncState.state === 'synced') {
    S.operations = (await store.all('operations')).sort((a, b) => a.seq - b.seq);
    S.operators = (await store.all('operators')).sort((a, b) => a.station - b.station);
  }
  renderShell();
}

// Refresh the board every 30 s so a wall-mounted tablet stays live.
setInterval(() => {
  if (S.view === 'board' || S.view === 'balance') render();
  else renderShell();
}, 30000);

window.addEventListener('online', doSync);
window.addEventListener('offline', renderShell);

(async function main() {
  await load();
  render();
  doSync();
  setInterval(doSync, (await import('./config.js')).CONFIG.SYNC_INTERVAL_MS);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  window.__lb = { S, handleCode, loadDemo, setClock, render, go }; // for tests and support
})();

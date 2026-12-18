// LineBalance Lite: efficiency maths, bottleneck detection and the rule-based
// rebalance engine. Pure functions with no DOM or storage, so the same file
// runs in the tablet app, in Node tests, and (later) in a server job.
//
// Vocabulary
//   SAM       Standard Allowed Minutes for one piece of one operation.
//   Earned    pieces x SAM. The minutes of standard work an operator produced.
//   Available the minutes the operator was on the line.
//   Capacity  pieces per hour an operation can make with its current people.
//
// Think of the line as a set of pipes joined end to end: water leaves at the
// speed of the narrowest pipe. Widening any other pipe does nothing; the only
// useful move is to make the narrowest one wider, by adding people or by taking
// manual work off it, without making another pipe even narrower.

const MIN = 60000;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const round1 = (x) => Math.round(x * 10) / 10;

export function parseHM(hm) {
  const [h, m] = hm.split(':').map(Number);
  return h * 60 + m;
}

/** Shift start as a Date on the calendar day of `day`. */
export function shiftStartOn(line, day) {
  const d = new Date(day);
  d.setHours(0, 0, 0, 0);
  return new Date(d.getTime() + parseHM(line.shift_start) * MIN);
}

/** Hour slots from shift start: [{from, to}] covering the shift. */
export function hourSlots(line, day) {
  const start = shiftStartOn(line, day).getTime();
  const slots = [];
  for (let m = 0; m < line.shift_minutes; m += 60) {
    slots.push({ from: new Date(start + m * MIN), to: new Date(start + Math.min(m + 60, line.shift_minutes) * MIN) });
  }
  return slots;
}

export function totalSam(operations) {
  return operations.reduce((s, o) => s + o.sam, 0);
}

/** The last operation in the flow: nothing lists it in `after`. Its output is the line's output. */
export function finalOperation(operations) {
  const used = new Set(operations.flatMap((o) => o.after));
  const ends = operations.filter((o) => !used.has(o.code));
  return ends.sort((a, b) => b.seq - a.seq)[0];
}

/**
 * Per-operator target, pieces per hour:
 *   target = (60 / SAM) x plan efficiency
 * 60/SAM is what a fully trained operator makes at standard pace; the plan
 * efficiency (e.g. 0.75) is what the factory realistically plans for.
 */
export function operatorTargetPerHour(op, line) {
  return (60 / op.sam) * line.plan_efficiency;
}

/**
 * Line target, pieces per hour (the standard industrial formula):
 *   target = operators x 60 x plan efficiency / garment SAM
 */
export function lineTargetPerHour(line, operations, operatorCount) {
  return (operatorCount * 60 * line.plan_efficiency) / totalSam(operations);
}

/**
 * Who does the sewing and who assists. An operator assigned to a machine
 * operation without a skill on that machine is an assisting helper: they do
 * the operation's manual elements (helper_offload minutes) so the machinist's
 * effective SAM drops.
 */
export function crew(op, operators) {
  const here = operators.filter((p) => p.active !== false && p.operation === op.code);
  if (op.machine === 'HELPER') return { sewers: here, helpers: [] };
  const sewers = here.filter((p) => (p.skills[op.machine] || 0) > 0);
  const helpers = here.filter((p) => !((p.skills[op.machine] || 0) > 0));
  return { sewers, helpers };
}

/** Effective SAM: the minutes the machinist still spends per piece. */
export function effectiveSam(op, helperCount) {
  return helperCount > 0 ? Math.max(op.sam - op.helper_offload, op.sam * 0.5) : op.sam;
}

/**
 * Line balancing efficiency (planned, from the layout):
 *   balance % = sum of SAM / (operators x longest station cycle) x 100
 * where station cycle = effective SAM / people sewing that operation.
 * 100% means every station needs the same time per piece; the gap below 100%
 * is time people spend waiting for the slowest station.
 */
export function plannedBalance(operations, operators) {
  const n = operators.filter((p) => p.active !== false).length;
  let maxCycle = 0;
  for (const op of operations) {
    const { sewers, helpers } = crew(op, operators);
    if (!sewers.length) return 0;
    maxCycle = Math.max(maxCycle, effectiveSam(op, helpers.length) / sewers.length);
  }
  return maxCycle ? (totalSam(operations) / (n * maxCycle)) * 100 : 0;
}

/**
 * Working pace from the spacing of an operator's scans, as an efficiency
 * fraction. A scan marks the end of a bundle, so the time from one scan to the
 * next is how long the next bundle took:
 *   pace = sum(qty after the first scan) x SAM / (last scan - first scan)
 * The first scan is the last one before the window (up to 60 min earlier), or
 * the first one inside it. Hourly piece counts jump in whole bundles; this
 * gives a steadier capacity estimate. Returns null with fewer than 2 scans.
 */
export function paceFromScans(events, operatorId, from, to, sam) {
  const mine = events
    .filter((e) => e.operator_id === operatorId)
    .map((e) => ({ t: Date.parse(e.scanned_at), q: e.qty }))
    .filter((e) => e.t >= from.getTime() - 60 * MIN && e.t < to.getTime())
    .sort((a, b) => a.t - b.t);
  const before = mine.filter((e) => e.t < from.getTime());
  const inside = mine.filter((e) => e.t >= from.getTime());
  const anchor = before.length ? before[before.length - 1] : inside.shift();
  if (!anchor || !inside.length) return null;
  const last = inside[inside.length - 1];
  const mins = (last.t - anchor.t) / MIN;
  if (mins <= 0) return null;
  return (inside.reduce((s, e) => s + e.q, 0) * sam) / mins;
}

function inWindow(e, from, to) {
  const t = Date.parse(e.scanned_at);
  return t >= from.getTime() && t < to.getTime();
}

/** Pieces done per operation from the opening stock plus scans before time t. */
function cumulativeByOp(events, operations, t) {
  const cum = Object.fromEntries(operations.map((o) => [o.code, 0]));
  for (const e of events) if (Date.parse(e.scanned_at) < t && e.operation_code in cum) cum[e.operation_code] += e.qty;
  return cum;
}

/**
 * Work waiting in front of an operation at time t:
 *   WIP = opening WIP + min(pieces done by each predecessor) - pieces done here
 * First operations are fed from cutting and never starve (Infinity).
 */
export function wipBefore(op, cum, openingWip = {}) {
  if (!op.after.length) return Infinity;
  const fed = Math.min(...op.after.map((a) => cum[a]));
  return Math.max(0, (openingWip[op.code] || 0) + fed - cum[op.code]);
}

/**
 * Analyse one time window (usually an hour, or the last 60 minutes).
 * Returns per-station and per-operation numbers, the line's pace and
 * efficiencies, and the bottleneck.
 *
 * Station colour rules (checked in this order):
 *   idle        no scan for line.idle_minutes, or starved (less than one bundle
 *               of work waiting and below 90% of target). Grey.
 *   bottleneck  the operation with the lowest capacity, when it has work
 *               waiting. Red.
 *   slow        under 70% of target with work waiting. Red.
 *   watch       70% to 90% of target. Amber.
 *   ok          90% of target or more. Green.
 */
export function analyseWindow(ctx, from, to, now = new Date()) {
  const { line, operations, operators, events } = ctx;
  const openingWip = ctx.openingWip || {};
  const end = new Date(Math.min(to.getTime(), now.getTime()));
  const minutes = Math.max(1, (end - from) / MIN);
  const active = operators.filter((p) => p.active !== false);
  const win = events.filter((e) => inWindow(e, from, end));
  const cum = cumulativeByOp(events, operations, end.getTime());
  const bundle = line.bundle_size || 10;

  const byOperator = new Map(active.map((p) => [p.id, { pieces: 0, last: null }]));
  for (const e of win) {
    const r = byOperator.get(e.operator_id);
    if (!r) continue;
    r.pieces += e.qty;
    if (!r.last || e.scanned_at > r.last) r.last = e.scanned_at;
  }
  // Last scan ever (not only in window) for the idle rule.
  const lastEver = new Map();
  for (const e of events) {
    if (Date.parse(e.scanned_at) >= end.getTime()) continue;
    const prev = lastEver.get(e.operator_id);
    if (!prev || e.scanned_at > prev) lastEver.set(e.operator_id, e.scanned_at);
  }

  // WIP sampled every 10 minutes through the window. WIP counts the bundles
  // already in the sewers' hands, so a sample at or below (bundle x sewers)
  // means nothing was waiting beyond what they held. Starved = that was true
  // for at least half of the samples.
  const samples = [];
  for (let t = from.getTime() + 10 * MIN; t <= end.getTime(); t += 10 * MIN) samples.push(cumulativeByOp(events, operations, t));
  if (!samples.length) samples.push(cum);

  const ops = operations.map((op) => {
    const { sewers, helpers } = crew(op, operators);
    const sam = effectiveSam(op, helpers.length);
    const wip = wipBefore(op, cum, openingWip);
    const low = samples.filter((c) => wipBefore(op, c, openingWip) <= bundle * Math.max(1, sewers.length)).length;
    const starvedOp = low >= samples.length / 2;
    const pieces = sewers.reduce((s, p) => s + byOperator.get(p.id).pieces, 0);
    const people = sewers.map((p) => {
      const r = byOperator.get(p.id);
      // Operator efficiency = earned minutes / available minutes.
      const eff = (r.pieces * op.sam) / minutes;
      const skill = p.skills[op.machine] || 0.6;
      const pace = paceFromScans(events, p.id, from, end, sam);
      // For planning, a starved operator's slow hour says nothing about their
      // speed, so the better of their measured pace and known skill is used.
      const measured = pace ?? eff;
      const planEff = starvedOp ? Math.max(measured, skill) : clamp(measured, 0.05, 1.3);
      return { p, eff, pace: measured, planEff, skill };
    });
    // Capacity = sum over sewers of (60 / effective SAM) x that sewer's efficiency.
    const capacity = people.reduce((s, x) => s + (60 / sam) * x.planEff, 0);
    return {
      op, sewers, helpers, sam, wip, starved: starvedOp, pieces,
      rate: (pieces / minutes) * 60, capacity, people,
      target: (60 / op.sam) * line.plan_efficiency * sewers.length,
    };
  });

  const finalOp = finalOperation(operations);
  const linePieces = ops.find((o) => o.op.code === finalOp.code).pieces;
  const bottleneck = ops.filter((o) => o.sewers.length).reduce((a, b) => (b.capacity < a.capacity ? b : a), ops[0]);
  const samTotal = totalSam(operations);

  const stations = active
    .slice()
    .sort((a, b) => a.station - b.station)
    .map((p) => {
      const o = ops.find((x) => x.op.code === p.operation);
      const r = byOperator.get(p.id);
      const isHelper = o && o.helpers.includes(p);
      const target = o ? operatorTargetPerHour(o.op, line) * (minutes / 60) : 0;
      const pct = target ? (r.pieces / target) * 100 : 0;
      const last = lastEver.get(p.id);
      const quietFor = last ? (end - Date.parse(last)) / MIN : (end - Math.max(from.getTime(), end.getTime() - 60 * MIN)) / MIN;
      let flag;
      if (isHelper) flag = 'assist';
      else if (quietFor >= line.idle_minutes || (o.starved && pct < 90)) flag = 'idle';
      else if (o === bottleneck && !o.starved) flag = 'bottleneck';
      else if (pct < 70) flag = 'slow';
      else if (pct < 90) flag = 'watch';
      else flag = 'ok';
      return {
        operator: p, op: o && o.op, pieces: r.pieces, target: round1(target), pct: Math.round(pct),
        eff: o ? (r.pieces * o.op.sam) / minutes : 0, quietFor: Math.round(quietFor), flag,
        reason: flag === 'idle' ? (quietFor >= line.idle_minutes ? 'no_scan' : 'starved') : null,
      };
    });

  // Line efficiency = (line output x garment SAM) / (operators x minutes) x 100.
  const lineEff = (linePieces * samTotal) / (active.length * minutes) * 100;
  // Actual balance uses observed capacity instead of the plan:
  //   balance % = sum of SAM / (operators x slowest actual cycle) x 100,
  //   actual cycle of an operation (min per piece, whole crew) = 60 / capacity.
  const slowestCycle = Math.max(...ops.filter((o) => o.capacity > 0).map((o) => 60 / o.capacity));
  const actualBalance = (samTotal / (active.length * slowestCycle)) * 100;
  return {
    from, to: end, minutes, ops, stations, bottleneck,
    linePieces,
    linePace: (linePieces / minutes) * 60,
    lineCapacity: bottleneck.capacity,
    lineTarget: lineTargetPerHour(line, operations, active.length),
    lineEff,
    plannedBalance: plannedBalance(operations, operators),
    actualBalance: Math.min(100, actualBalance),
  };
}

/** Projected line efficiency if the line ran at `pph` pieces per hour. */
export function effAtPace(pph, operations, operatorCount) {
  return (pph * totalSam(operations)) / (operatorCount * 60) * 100;
}

/**
 * Rule-based rebalance suggestions. Every suggestion can be explained in one
 * sentence on the floor; nothing is learned or hidden.
 *
 *  Rule 1 HELPER ASSIST. If the bottleneck has manual elements (helper_offload)
 *         and no helper yet, move a helper from an operation with spare
 *         capacity. Effective SAM drops by the offload minutes.
 *  Rule 2 SKILLED MOVE. Move a machinist who has a skill rating on the
 *         bottleneck's machine type from an operation with spare capacity.
 *         Needs a free machine: either a spare one of that type on the line,
 *         or the donor's own machine is the same type.
 *  Rule 2b SPLIT TIME. A machinist alone on an operation with lots of spare
 *         capacity (e.g. labels) spends part of each hour on a spare machine
 *         at the bottleneck. The share is chosen so the donor keeps at least
 *         115% of the current line pace, capped at 50%.
 *  Rule 3 CHECK STATION. If one sewer on the bottleneck is under 60% of their
 *         usual skill while work is waiting, the cause is probably a machine,
 *         thread or quality problem, not the layout: send the mechanic or
 *         supervisor first.
 *
 * For each candidate the engine recomputes every operation's capacity after
 * the move. New line capacity = the minimum of those. Expected gain = new
 * minimum - old minimum. A move that just creates a new, worse bottleneck
 * somewhere else therefore scores zero or negative and is dropped.
 */
export function suggestMoves(ctx, analysis, { max = 3, minGain = 2 } = {}) {
  const { line, operations, operators } = ctx;
  const B = analysis.bottleneck;
  if (!B || !B.sewers.length) return [];
  const caps = Object.fromEntries(analysis.ops.map((o) => [o.op.code, o.capacity]));
  const oldLine = Math.min(...Object.values(caps));
  const n = operators.filter((p) => p.active !== false).length;
  const effOf = (o, p) => {
    const x = o.people.find((y) => y.p.id === p.id);
    return x ? x.planEff : p.skills[o.op.machine] || 0.6;
  };
  const out = [];

  const evaluate = (changes) => {
    const c = { ...caps, ...changes };
    const [limit, newLine] = Object.entries(c).reduce((a, b) => (b[1] < a[1] ? b : a));
    return { newLine, gain: newLine - oldLine, nextLimit: operations.find((o) => o.code === limit) };
  };

  for (const D of analysis.ops) {
    if (D === B) continue;
    // Rule 1: helper assist (helpers working on a HELPER operation)
    if (D.op.machine === 'HELPER' && B.op.helper_offload > 0 && B.helpers.length === 0 && B.op.machine !== 'HELPER') {
      for (const h of D.sewers) {
        if (D.sewers.length < 2) continue; // never empty an operation
        const newSamB = effectiveSam(B.op, 1);
        const capB = B.people.reduce((s, x) => s + (60 / newSamB) * x.planEff, 0);
        const capD = D.capacity - (60 / D.sam) * effOf(D, h);
        const r = evaluate({ [B.op.code]: capB, [D.op.code]: capD });
        out.push({ kind: 'assist', operator: h, from: D.op, to: B.op, ...r, capB, capD });
      }
    }
    // Rule 2: skilled machinist move
    for (const p of D.sewers) {
      const skill = p.skills[B.op.machine] || 0;
      if (skill < 0.6 || D.sewers.length < 2) continue;
      const machineFree = D.op.machine === B.op.machine || (line.spare_machines && line.spare_machines[B.op.machine] > 0);
      if (!machineFree) continue;
      const capB = B.capacity + (60 / B.sam) * skill;
      const capD = D.capacity - (60 / D.sam) * effOf(D, p);
      const r = evaluate({ [B.op.code]: capB, [D.op.code]: capD });
      out.push({ kind: 'move', operator: p, from: D.op, to: B.op, ...r, capB, capD, needsSpare: D.op.machine !== B.op.machine });
    }
  }

  // Rule 2b: split time from a lone, under-loaded machinist.
  for (const D of analysis.ops) {
    if (D === B || D.sewers.length !== 1 || D.op.machine === 'HELPER') continue;
    const p = D.sewers[0];
    const skill = p.skills[B.op.machine] || 0;
    if (skill < 0.6 || !(line.spare_machines && line.spare_machines[B.op.machine] > 0)) continue;
    const share = Math.min(0.5, 1 - (oldLine * 1.15) / D.capacity);
    if (share < 0.2) continue;
    const capB = B.capacity + (60 / B.sam) * skill * share;
    const capD = D.capacity * (1 - share);
    const r = evaluate({ [B.op.code]: capB, [D.op.code]: capD });
    out.push({ kind: 'split', operator: p, from: D.op, to: B.op, share: Math.round(share * 10) * 10, ...r, capB, capD });
  }

  // Rule 3: check a struggling station on the bottleneck.
  for (const x of B.people) {
    if (B.starved) break;
    if (x.eff < 0.6 * x.skill) {
      const capB = B.capacity + (60 / B.sam) * (x.skill - x.planEff);
      const r = evaluate({ [B.op.code]: capB });
      out.push({ kind: 'check', operator: x.p, from: B.op, to: B.op, ...r, capB, effNow: x.eff, skill: x.skill });
    }
  }

  // Keep real gains; best first; cheaper moves first on a tie; one suggestion
  // per person and per kind of move between the same two operations.
  const rank = { check: 0, assist: 1, split: 2, move: 3 };
  const seen = new Set();
  const seenMove = new Set();
  return out
    .filter((s) => s.gain >= minGain)
    .sort((a, b) => b.gain - a.gain || rank[a.kind] - rank[b.kind] || a.operator.station - b.operator.station)
    .filter((s) => {
      const k = `${s.kind}:${s.from.code}:${s.to.code}`;
      if (seen.has(s.operator.id) || seenMove.has(k)) return false;
      seen.add(s.operator.id);
      seenMove.add(k);
      return true;
    })
    .slice(0, max)
    .map((s) => ({
      ...s,
      gain: round1(s.gain),
      oldLine: round1(oldLine),
      newLine: round1(s.newLine),
      effBefore: round1(effAtPace(oldLine, operations, n)),
      effAfter: round1(effAtPace(s.newLine, operations, n)),
    }));
}

/** Apply a suggestion to a copy of the operator list (the move itself). */
export function applyMove(operators, s) {
  // A split keeps the operator on their own station in the layout; the
  // supervisor records it as a move note only.
  if (s.kind === 'check' || s.kind === 'split') return operators;
  return operators.map((p) => (p.id === s.operator.id ? { ...p, operation: s.to.code } : p));
}

/**
 * Minutes an operator stood idle, from the gaps between their scans:
 * a gap longer than 1.5 x the time one bundle should take counts the excess
 * as idle (waiting for work, machine down, away from the station).
 */
export function idleMinutes(scanTimes, from, to, bundleMinutes) {
  const ts = [from.getTime(), ...scanTimes.map((s) => Date.parse(s)).filter((t) => t >= from && t <= to).sort((a, b) => a - b), to.getTime()];
  let idle = 0;
  for (let i = 1; i < ts.length; i++) {
    const gap = (ts[i] - ts[i - 1]) / MIN;
    idle += Math.max(0, gap - 1.5 * bundleMinutes);
  }
  return idle;
}

/**
 * End-of-day report.
 *   Time lost per operation = available minutes - earned minutes, split into
 *     idle  (long gaps between scans, see idleMinutes) and
 *     slow  (the rest: working below standard pace).
 *   Line efficiency % = line output x garment SAM / (operators x minutes) x 100.
 *   Top 3 bottlenecks: for every hour, the operation with the lowest capacity
 *     is charged with that hour's shortfall (line target - line output). The
 *     three operations with the biggest total shortfall are the top bottlenecks.
 */
/**
 * Where each operator was during the day, from the rebalance moves they did:
 * [{code, from, to}]. Without moves it is one segment on today's operation.
 */
export function assignmentTimeline(p, moves, opsById, start, end) {
  const mine = (moves || [])
    .filter((m) => m.operator_id === p.id && m.status === 'applied' && (m.kind === 'assist' || m.kind === 'move'))
    .sort((a, b) => a.decided_at.localeCompare(b.decided_at));
  const segs = [];
  let code = mine.length ? opsById[mine[0].from_operation_id]?.code || p.operation : p.operation;
  let from = start.getTime();
  for (const m of mine) {
    const t = Math.min(Math.max(Date.parse(m.decided_at), start.getTime()), end.getTime());
    if (t > from) segs.push({ code, from, to: t });
    code = opsById[m.to_operation_id]?.code || code;
    from = t;
  }
  if (end.getTime() > from) segs.push({ code, from, to: end.getTime() });
  return segs;
}

/**
 * End-of-day report.
 *   Pieces per operation come from the scans for that operation, whoever did them.
 *   Available minutes per operation = minutes each person was assigned there
 *     (moves during the day are followed, see assignmentTimeline).
 *   Time lost per operation = available minutes - earned minutes, split into
 *     idle  (long gaps between scans, see idleMinutes) and
 *     slow  (the rest: working below standard pace, or helping).
 *   Line efficiency % = line output x garment SAM / (operators x minutes) x 100.
 *   Top 3 bottlenecks: for every hour, the operation with the lowest capacity
 *     is charged with that hour's shortfall (line target - line output). The
 *     three operations with the biggest total shortfall are the top bottlenecks.
 */
export function dayReport(ctx, day, now = new Date()) {
  const { line, operations, operators, events } = ctx;
  const start = shiftStartOn(line, day);
  const shiftEnd = new Date(start.getTime() + line.shift_minutes * MIN);
  const end = new Date(Math.min(now.getTime(), shiftEnd.getTime()));
  const minutes = Math.max(1, (end - start) / MIN);
  const active = operators.filter((p) => p.active !== false);
  const dayEvents = events.filter((e) => inWindow(e, start, end));
  const whole = analyseWindow({ ...ctx, events }, start, end, end);
  const bundle = line.bundle_size || 10;
  const opsById = Object.fromEntries(operations.map((o) => [o.id, o]));
  const opByCode = Object.fromEntries(operations.map((o) => [o.code, o]));

  const acc = Object.fromEntries(operations.map((o) => [o.code, { available: 0, idle: 0, pieces: 0, people: new Set() }]));
  for (const e of dayEvents) if (acc[e.operation_code]) acc[e.operation_code].pieces += e.qty;
  const operatorsRows = [];
  for (const p of active) {
    const segs = assignmentTimeline(p, ctx.moves, opsById, start, end);
    let sewMin = 0;
    for (const sg of segs) {
      const op = opByCode[sg.code];
      if (!op) continue;
      const a = acc[sg.code];
      const segMin = (sg.to - sg.from) / MIN;
      a.available += segMin;
      a.people.add(p.id);
      const sews = op.machine === 'HELPER' || (p.skills[op.machine] || 0) > 0;
      if (!sews) continue;
      sewMin += segMin;
      const times = dayEvents.filter((e) => e.operator_id === p.id && e.operation_code === sg.code).map((e) => e.scanned_at);
      a.idle += idleMinutes(times, new Date(sg.from), new Date(sg.to), (bundle * op.sam) / (p.skills[op.machine] || 0.6));
    }
    const mine = dayEvents.filter((e) => e.operator_id === p.id);
    const earned = mine.reduce((s, e) => s + e.qty * (opByCode[e.operation_code]?.sam || 0), 0);
    const st = whole.stations.find((x) => x.operator.id === p.id);
    operatorsRows.push({
      ...st, pieces: mine.reduce((s, e) => s + e.qty, 0),
      eff: sewMin > 0 ? (earned / sewMin) * 100 : null,
      moved: segs.length > 1 ? segs.map((sg) => sg.code) : null,
    });
  }
  const perOp = operations.map((op) => {
    const a = acc[op.code];
    const earned = a.pieces * op.sam;
    const lost = Math.max(0, a.available - earned);
    const idle = Math.min(a.idle, lost);
    return { op, people: a.people.size, pieces: a.pieces, available: a.available, earned, lost, idle, slow: lost - idle, eff: a.available ? (earned / a.available) * 100 : 0 };
  });

  const hours = [];
  const blame = new Map();
  for (const slot of hourSlots(line, day)) {
    if (slot.from >= end) break;
    const a = analyseWindow(ctx, slot.from, slot.to, end);
    const target = a.lineTarget * (a.minutes / 60);
    const short = Math.max(0, target - a.linePieces);
    hours.push({ from: slot.from, to: a.to, output: a.linePieces, target: Math.round(target), bottleneck: a.bottleneck.op, eff: a.lineEff });
    const k = a.bottleneck.op.code;
    const b = blame.get(k) || { op: a.bottleneck.op, hours: 0, piecesLost: 0 };
    b.hours += 1;
    b.piecesLost += short;
    blame.set(k, b);
  }
  const top = [...blame.values()].sort((a, b) => b.piecesLost - a.piecesLost || b.hours - a.hours).slice(0, 3);

  return {
    day: start, from: start, to: end, minutes,
    output: whole.linePieces,
    target: Math.round(whole.lineTarget * (minutes / 60)),
    lineEff: whole.lineEff,
    plannedBalance: whole.plannedBalance,
    operatorsPresent: active.length,
    perOp,
    lostTotal: perOp.reduce((s, o) => s + o.lost, 0),
    idleTotal: perOp.reduce((s, o) => s + o.idle, 0),
    hours,
    topBottlenecks: top,
    operators: operatorsRows,
  };
}

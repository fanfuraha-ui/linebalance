import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../app/js/engine.js';
import * as S from '../app/js/seed.js';

const day = new Date('2026-12-18T00:00:00');
const start = E.shiftStartOn(S.LINE, day);
const at = (m) => new Date(start.getTime() + m * 60000);
const base = { line: S.LINE, operations: S.OPERATIONS, operators: S.OPERATORS };

test('seed line: 20 operators, 15 operations, every operation staffed', () => {
  assert.equal(S.OPERATORS.length, 20);
  assert.equal(S.OPERATIONS.length, 15);
  for (const o of S.OPERATIONS) assert.ok(S.OPERATORS.some((p) => p.operation === o.code), o.code);
  assert.ok(Math.abs(E.totalSam(S.OPERATIONS) - 10.79) < 1e-9);
});

test('targets: per operator = 60/SAM x plan efficiency; line = N x 60 x eff / SAM', () => {
  const p05 = S.OPERATIONS.find((o) => o.code === 'P05');
  assert.equal(Math.round(E.operatorTargetPerHour(p05, S.LINE) * 10) / 10, 64.3);
  assert.equal(Math.round(E.lineTargetPerHour(S.LINE, S.OPERATIONS, 20) * 10) / 10, 83.4);
});

test('planned balance = sum SAM / (N x longest station cycle)', () => {
  // longest cycle: P05 0.70 min with 1 sewer -> 10.79 / (20 x 0.70) = 77.07%
  assert.equal(Math.round(E.plannedBalance(S.OPERATIONS, S.OPERATORS) * 10) / 10, 77.1);
});

test('helper assisting lowers effective SAM and raises planned balance', () => {
  const ops = S.OPERATORS.map((p) => (p.station === 1 ? { ...p, operation: 'P05' } : p));
  const p05 = S.OPERATIONS.find((o) => o.code === 'P05');
  const { sewers, helpers } = E.crew(p05, ops);
  assert.equal(sewers.length, 1);
  assert.equal(helpers.length, 1);
  assert.equal(E.effectiveSam(p05, 1), 0.58);
  assert.ok(E.plannedBalance(S.OPERATIONS, ops) > E.plannedBalance(S.OPERATIONS, S.OPERATORS));
});

test('paceFromScans uses spacing between bundles', () => {
  const ev = [10, 20, 30].map((m) => ({ operator_id: 'x', qty: 10, scanned_at: at(m).toISOString() }));
  // 20 pieces in 20 minutes on a 0.7 SAM operation = 0.7 efficiency
  assert.equal(E.paceFromScans(ev, 'x', at(0), at(60), 0.7), 0.7);
  assert.equal(E.paceFromScans(ev.slice(0, 1), 'x', at(0), at(60), 0.7), null);
});

test('idle minutes count only gaps beyond 1.5 bundle times', () => {
  const times = [at(10), at(20), at(80)].map((d) => d.toISOString());
  // gaps: 10,10,60,(end 90) 10; bundle 10 min -> only 60-15 = 45 idle
  assert.equal(E.idleMinutes(times, at(0), at(90), 10), 45);
});

test('wipBefore: opening WIP + min(predecessors) - done here; first ops never starve', () => {
  const p09 = S.OPERATIONS.find((o) => o.code === 'P09');
  assert.equal(E.wipBefore(p09, { P07: 50, P08: 80, P09: 40 }, { P09: 20 }), 30);
  assert.equal(E.wipBefore(S.OPERATIONS[0], {}, {}), Infinity);
});

test('demo shift: bottleneck found, suggestions raise the line minimum and never create a worse one', () => {
  const { events, openingWip } = S.simulateShift(start);
  const ctx = { ...base, events, openingWip };
  for (const m of [90, 150, 240, 300, 420]) {
    const a = E.analyseWindow(ctx, at(m - 60), at(m), at(m));
    const sug = E.suggestMoves(ctx, a);
    for (const s of sug) {
      assert.ok(s.gain >= 2, `gain ${s.gain}`);
      assert.ok(s.newLine > s.oldLine);
      assert.ok(s.effAfter > s.effBefore);
    }
    assert.ok(a.stations.some((st) => st.flag === 'bottleneck' || a.bottleneck.starved));
  }
});

test('machine stoppage on Station 13 leads to a CHECK suggestion and the idle flag', () => {
  const { events, openingWip } = S.simulateShift(start);
  const ctx = { ...base, events, openingWip };
  const during = E.analyseWindow(ctx, at(130), at(190), at(190));
  assert.equal(during.stations.find((s) => s.operator.station === 13).flag, 'idle');
  const after = E.analyseWindow(ctx, at(170), at(230), at(230));
  const sug = E.suggestMoves(ctx, after);
  assert.equal(after.bottleneck.op.code, 'P10');
  assert.ok(sug.some((s) => s.kind === 'check' && s.operator.station === 13));
});

test('no move that empties an operation or lacks a machine', () => {
  const { events, openingWip } = S.simulateShift(start);
  const ctx = { ...base, events, openingWip, line: { ...S.LINE, spare_machines: {} } };
  const a = E.analyseWindow(ctx, at(180), at(240), at(240));
  for (const s of E.suggestMoves(ctx, a, { max: 10, minGain: -999 })) {
    if (s.kind === 'move') assert.equal(s.from.machine, s.to.machine);
    assert.notEqual(s.kind, 'split');
  }
});

test('day report: lost = available - earned, top 3 bottlenecks, moves followed', () => {
  const { events, openingWip } = S.simulateShift(start);
  const ctx = { ...base, events, openingWip };
  const r = E.dayReport(ctx, day, at(600));
  assert.equal(r.minutes, 570);
  assert.ok(r.topBottlenecks.length >= 2 && r.topBottlenecks.length <= 3);
  assert.deepEqual(r.topBottlenecks.map((b) => b.op.code).sort(), ['P05', 'P10']);
  for (const o of r.perOp) {
    assert.ok(Math.abs(o.lost - Math.max(0, o.available - o.earned)) < 1e-6);
    assert.ok(o.idle <= o.lost + 1e-9);
  }
  const avail = r.perOp.reduce((s, o) => s + o.available, 0);
  assert.equal(Math.round(avail), 20 * 570);
  // A helper moved to P05 at 12:00: their minutes split between P01 and P05.
  const p01 = S.OPERATIONS[0];
  const p05 = S.OPERATIONS.find((o) => o.code === 'P05');
  const moves = [{ operator_id: S.OPERATORS[0].id, status: 'applied', kind: 'assist', from_operation_id: p01.id, to_operation_id: p05.id, decided_at: at(270).toISOString() }];
  const r2 = E.dayReport({ ...ctx, moves, operators: S.OPERATORS.map((p, i) => (i === 0 ? { ...p, operation: 'P05' } : p)) }, day, at(600));
  assert.equal(Math.round(r2.perOp[0].available), 570 + 270);
  assert.equal(Math.round(r2.perOp.find((o) => o.op.code === 'P05').available), 570 + 300);
  assert.deepEqual(r2.operators[0].moved, ['P01', 'P05']);
});

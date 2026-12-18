// Demo data: one factory, one sewing line of 20 operators making a basic
// pique polo shirt (2-button placket, flat-knit collar, short sleeves, side vents).
//
// SAM = Standard Allowed Minutes: the time a trained operator needs for one
// piece at normal pace, including personal and fatigue allowances. The values
// below are typical for a basic polo in East African factories (whole garment
// about 10.8 min). Replace them with your own time-study values before a pilot.
//
// Machine types: SNLS single-needle lockstitch, OL 4-thread overlock,
// FL flatlock / coverstitch, BH buttonhole, BS button sew, HELPER manual work.

export const FACTORY = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Demo Apparel Ltd',
  county: 'Machakos',
};

export const LINE = {
  id: '00000000-0000-4000-8000-000000000011',
  factory_id: FACTORY.id,
  name: 'Line 3',
  shift_start: '07:30',
  shift_minutes: 570, // 07:30 to 17:00 with breaks taken in rotation
  plan_efficiency: 0.75, // the efficiency the plan assumes; targets use it
  idle_minutes: 20, // no scan for this long = the station is flagged idle
  bundle_size: 10,
  spare_machines: { SNLS: 1, OL: 1, FL: 0, BH: 0, BS: 0 },
};

export const STYLE = {
  id: '00000000-0000-4000-8000-000000000101',
  factory_id: FACTORY.id,
  code: 'PL-100',
  name: 'Pique polo, 2-button',
  colours: ['Navy', 'White', 'Maroon'],
};

// helper_offload: minutes of manual work (folding, marking, trimming, matching)
// inside the operation that a helper standing beside the machinist can take over.
// after: the operations that must be finished on a bundle before this one.
const OPS = [
  ['P01', 'HELPER', 0.55, 0, [], 'Fuse and mark placket', 'Gundisha na kuweka alama plaketi', '', ''],
  ['P02', 'SNLS', 1.20, 0.15, ['P01'], 'Attach placket', 'Shona plaketi', 'fold and position placket', 'kukunja na kuweka plaketi'],
  ['P03', 'SNLS', 0.62, 0.10, ['P02'], 'Box placket and clip', 'Funga sanduku la plaketi', 'clip and turn placket', 'kukata na kugeuza plaketi'],
  ['P04', 'OL', 0.60, 0.08, ['P03'], 'Join shoulders with tape', 'Unga mabega na tepu', 'match shoulders', 'kulinganisha mabega'],
  ['P05', 'SNLS', 0.70, 0.12, ['P04'], 'Attach collar', 'Shona kola', 'mark collar centre', 'kuweka alama katikati ya kola'],
  ['P06', 'SNLS', 0.65, 0.10, ['P05'], 'Neck tape and topstitch', 'Tepu ya shingo na kushona juu', 'cut and pre-fold tape', 'kukata na kukunja tepu'],
  ['P07', 'SNLS', 0.35, 0.05, ['P06'], 'Attach labels', 'Shona lebo', 'sort labels by size', 'kupanga lebo kwa saizi'],
  ['P08', 'FL', 0.55, 0.08, [], 'Hem sleeves', 'Kunja mikono', 'pair and stack sleeves', 'kuoanisha mikono'],
  ['P09', 'OL', 1.10, 0.15, ['P07', 'P08'], 'Attach sleeves', 'Unga mikono', 'match sleeves to body', 'kulinganisha mikono na mwili'],
  ['P10', 'OL', 1.30, 0.18, ['P09'], 'Close side seams', 'Funga pande', 'align side seams', 'kupanga pande'],
  ['P11', 'SNLS', 0.60, 0.08, ['P10'], 'Side vents and bartack', 'Mipasuo ya pembeni na bartack', 'press vent folds', 'kukunja mipasuo'],
  ['P12', 'FL', 0.62, 0.08, ['P11'], 'Hem bottom', 'Kunja chini', 'turn and position hem', 'kugeuza pindo'],
  ['P13', 'BH', 0.45, 0.05, ['P12'], 'Make 2 buttonholes', 'Tengeneza matundu 2 ya vifungo', 'mark buttonholes', 'kuweka alama za matundu'],
  ['P14', 'BS', 0.40, 0.05, ['P13'], 'Sew 2 buttons', 'Shona vifungo 2', 'mark button points', 'kuweka alama za vifungo'],
  ['P15', 'HELPER', 1.10, 0, ['P14'], 'Trim threads and inspect', 'Kata nyuzi na kukagua', '', ''],
];

export const OPERATIONS = OPS.map(([code, machine, sam, offload, after, en, sw, offEn, offSw], i) => ({
  id: `00000000-0000-4000-8000-0000000002${String(i + 1).padStart(2, '0')}`,
  style_id: STYLE.id,
  seq: i + 1,
  code,
  machine,
  sam,
  helper_offload: offload,
  after,
  name: { en, sw },
  offload_task: { en: offEn, sw: offSw },
}));

// skills: how well the operator runs each machine type, as an efficiency
// fraction (1.00 = standard pace). Used to predict output after a move.
const PEOPLE = [
  // station, name, operation, skills
  [1, 'Mercy Wanjiru', 'P01', { HELPER: 1.0 }],
  [2, 'Faith Mutua', 'P01', { HELPER: 0.95 }],
  [3, 'Grace Achieng', 'P02', { SNLS: 0.82, OL: 0.55 }],
  [4, 'Esther Njeri', 'P02', { SNLS: 0.78 }],
  [5, 'Lucy Wambui', 'P03', { SNLS: 0.80, FL: 0.60 }],
  [6, 'Peter Otieno', 'P04', { OL: 0.84, SNLS: 0.65 }],
  [7, 'Ann Chebet', 'P05', { SNLS: 0.72 }],
  [8, 'Jane Akinyi', 'P06', { SNLS: 0.80 }],
  [9, 'Rose Nduta', 'P07', { SNLS: 0.85, OL: 0.70 }],
  [10, 'Mary Kerubo', 'P08', { FL: 0.80, OL: 0.62 }],
  [11, 'Joyce Wairimu', 'P09', { OL: 0.80 }],
  [12, 'Sarah Moraa', 'P09', { OL: 0.76, SNLS: 0.70 }],
  [13, 'Beatrice Atieno', 'P10', { OL: 0.66 }],
  [14, 'Caroline Muthoni', 'P10', { OL: 0.80 }],
  [15, 'Agnes Nyambura', 'P11', { SNLS: 0.82, OL: 0.68 }],
  [16, 'Diana Jepkoech', 'P12', { FL: 0.84 }],
  [17, 'Kevin Omondi', 'P13', { BH: 0.85, BS: 0.80 }],
  [18, 'Naomi Wangari', 'P14', { BS: 0.82, BH: 0.70 }],
  [19, 'Ruth Adhiambo', 'P15', { HELPER: 0.95 }],
  [20, 'Brian Kiprono', 'P15', { HELPER: 0.90 }],
];

export const OPERATORS = PEOPLE.map(([station, name, op, skills]) => ({
  id: `00000000-0000-4000-8000-0000000003${String(station).padStart(2, '0')}`,
  line_id: LINE.id,
  code: `OP${String(station).padStart(2, '0')}`,
  station,
  name,
  operation: op,
  operation_id: OPERATIONS.find((o) => o.code === op).id,
  skills,
  active: true,
}));

// ---------------------------------------------------------------------------
// Demo shift: a small discrete-event simulation of the line, so the board,
// suggestions and report have realistic data to show. Bundles of 10 move
// through the operations in order; each operator works at their skill pace with
// some noise, and only starts a bundle once all earlier operations finished it.
// Two problems are built in: Station 13 has a machine stoppage 10:05-10:50,
// and side seams (P10) are the natural constraint of this layout.
// ---------------------------------------------------------------------------
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

export function simulateShift(dayStart, { minutes = LINE.shift_minutes, seed = 7, operators = OPERATORS, operations = OPERATIONS, bundleSize = LINE.bundle_size } = {}) {
  const rand = rng(seed);
  const opByCode = Object.fromEntries(operations.map((o) => [o.code, o]));
  const done = Object.fromEntries(operations.map((o) => [o.code, new Set()]));
  const taken = Object.fromEntries(operations.map((o) => [o.code, new Set()]));
  // WIP carried over from yesterday: earlier operations are ahead by 2 bundles each.
  const n = operations.length;
  operations.forEach((o, i) => {
    const ahead = o.after.length === 0 ? 2 * n + 2 : 2 * (n - i);
    for (let b = 1; b <= ahead; b++) { done[o.code].add(b); taken[o.code].add(b); }
  });
  const openingWip = {};
  for (const o of operations) {
    if (o.after.length) openingWip[o.code] = (Math.min(...o.after.map((a) => done[a].size)) - done[o.code].size) * bundleSize;
  }
  const state = operators.map((p) => ({ p, busyUntil: 0, bundle: null }));
  const stoppage = { station: 13, from: 155, to: 200 }; // minutes after shift start
  const events = [];
  const startMs = dayStart.getTime();
  for (let t = 0; t < minutes; t += 0.5) {
    for (const s of state) {
      const op = opByCode[s.p.operation];
      if (s.bundle !== null && t >= s.busyUntil) {
        done[op.code].add(s.bundle);
        events.push({
          operator_id: s.p.id, operation_code: op.code, style_code: STYLE.code,
          bundle_no: s.bundle, qty: bundleSize, source: 'demo',
          scanned_at: new Date(startMs + s.busyUntil * 60000).toISOString(),
        });
        s.bundle = null;
      }
      if (s.bundle !== null) continue;
      if (s.p.station === stoppage.station && t >= stoppage.from && t < stoppage.to) continue;
      // Find the lowest-numbered bundle that is ready for this operation.
      let pick = null;
      if (op.after.length === 0) {
        // Cut panels are always available to the first operations.
        let b = 1; while (taken[op.code].has(b)) b++;
        pick = b;
      } else {
        const ready = [...done[op.after[0]]].filter((b) => !taken[op.code].has(b) && op.after.every((a) => done[a].has(b))).sort((a, b) => a - b);
        if (ready.length) pick = ready[0];
      }
      if (pick === null) continue;
      taken[op.code].add(pick);
      const skill = s.p.skills[op.machine] || 0.6;
      const pace = skill * (0.9 + rand() * 0.2); // +/-10% bundle to bundle
      s.bundle = pick;
      s.busyUntil = t + (bundleSize * op.sam) / pace;
    }
  }
  events.sort((a, b) => a.scanned_at.localeCompare(b.scanned_at));
  return { events, openingWip };
}

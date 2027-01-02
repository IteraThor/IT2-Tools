// Backlit text on the WLED ring: letters that are clear from the face into the channel, so the color strip lights them. They
// stand over the channel, and that reaches under the round edge. So behind a word the face is flat out to the edge, with a soft
// way back to the round edge on both sides, and the outer wall is hollow there, or the letters would stay dark in their outer
// half. All numbers are those of the printed test piece (2027-01-01, scripts/wled ring/backlit_flat.py of the CAD folder).
// Bigger letters than that have no room over the channel: there the ring itself grows outwards behind the word, face, wall and hollow
// alike (`grow`, mm; not printed yet). It ends at 45 degrees below the clear band, so the band, the channel and the snaps stay as they are.

import { ARMS, FLAT_IN, LEN, LINE_IN, arms, armAt, lineEnd, lineStart, toBed, way } from "./ring.js";
import { stations, sweepBy } from "./wled.js";

export const LIT_OUT = 364.5;        // mm radius: outer edge of the letters, where the ring does not grow
export const LIT_MOST = 7.2;         // mm: what fits between that and the inner wall of the channel
export const LIT_BIG = 12;           // mm: highest letters on a ring that grows; more, and the roof of the hollow would stand on the letters
export const GROW = 14;              // mm beside a word: the way back to the normal outline
export const PAD = 2, LATE = 8, BLEND = 10; // mm beside a word: full flat, then to where the light line starts again, and the way back to the round edge
const EDGE = 0.22;                   // how much of the round edge is left behind a word (4.1 mm are 1)
export const OVER_HOOK = LIT_OUT - LINE_IN; // mm: higher letters also stand over the hook
const TOP = 2, HOOK_TOP = 4.4, HOOK = 356.9; // heights of the letters: the floor of the channel, and over the hook at its inner side
const GAP = 0.05;                    // as the light line at a seam
const WALL = 366.1, FULL = 1.004;
const CURVE = [[362, 0], [362.4, 0.42], [362.78, 0.85], [363.15, 1.3], [363.49, 1.76], [363.82, 2.24], [364.13, 2.73], [364.41, 3.24], [364.68, 3.75], [364.92, 4.28], [365.14, 4.81], [365.34, 5.35], [365.52, 5.9], [365.67, 6.46], [365.8, 7.03], [365.91, 7.6], [365.99, 8.17], [366.05, 8.74], [366.09, 9.32], [366.1, 9.9]];
const INSIDE = [[363.6, 9.9], [362.35, 8], [362.35, 5.3], [362.35, 1.3], [361.8, 1.3], [361.8, 0]]; // in the outer wall, clear of the foot of the line
// At the end of a part the next one hooks into a pocket in the wall: 2.2 mm deep, radius 362.1 to 364.1, from 5.4 mm up. It stays open.
const POCKET = 2.9, BESIDE_POCKET = [[364.3, 9.9], [364.3, 5.3], ...INSIDE.slice(2)];
const SEAT = 16.5, SEAT_R = 364.95;  // mm beside the middle of an arm the ring is cut flat for it; the face stays below that
const RIM = 1;                       // mm the ring grows more than the letters: 1.7 instead of 0.7 mm of face outside them, four walls instead of two
const UNDER_BAND = 11.3;             // mm above the bed: the outline is back to normal there, the clear band starts at 11.4
const SKIN = 0.8;                    // mm of wall left at a seam

const away = (areas, u) => Math.min(...areas.flatMap(([a, b]) => [-LEN, 0, LEN].map((o) => Math.max(a + o - u, u - b - o, 0))));
const soft = (d) => 1 - d * d * d * (10 - 15 * d + 6 * d * d); // 1 to 0 for d = 0 to 1
// how far the ring has to grow for letters that reach g mm further out
export const ringGrow = (g) => g + Math.min(g, RIM);
// how far the ring has grown outwards at u; letters: how far these and the hollow go there
export const grownAt = (areas, u, letters = false) => Math.max(0, ...areas.map((q) => (q[2] ? (letters ? q[2] : ringGrow(q[2])) * soft(Math.min(1, away([q], u) / GROW)) : 0)));
// and at most on part k
export function grownOn(areas, k) { let m = 0; const { a, b } = way.parts[k]; if (areas.some((q) => q[2])) for (let u = a; u <= b; u += 1) m = Math.max(m, grownAt(areas, u)); return m; }
// is an arm so near that a ring that grows over half mm on both sides of u would touch its foot?
export const nearArm = (u, half) => ARMS[arms].legs.some((k) => Math.abs(u - armAt(k) - LEN * Math.round((u - armAt(k)) / LEN)) < SEAT + half + PAD + GROW);
const atArm = (u) => ARMS[arms].legs.some((k) => Math.abs(u - armAt(k) - LEN * Math.round((u - armAt(k)) / LEN)) < SEAT);
// stretches of part k that lie within more mm of an area, never past its ends: [[from, to]]
function spans(areas, k, more) {
  const from = lineStart(k), to = lineEnd(k), l = [];
  for (const [a, b] of areas) for (const o of [-LEN, 0, LEN]) { const x = Math.max(from, a + o - more), y = Math.min(to, b + o + more); if (y - x > 0.2) l.push([x, y]); }
  l.sort((p, q) => p[0] - q[0]);
  for (let i = l.length - 1; i > 0; i--) if (l[i][0] <= l[i - 1][1] + 0.3) { l[i - 1][1] = Math.max(l[i - 1][1], l[i][1]); l.splice(i, 1); }
  return l;
}
// does part k carry letters of these words? areas as from litAreas
export const carries = (areas, k) => spans(areas.map(([a, b]) => [a + PAD, b - PAD]), k, 0).length > 0;
// Does a word stand on a camera arm? The wall is not hollow there, so the letters stay darker at the outer edge.
export const onArm = (areas) => ARMS[arms].legs.some((k) => areas.some(([a, b]) => { const m = (a + b) / 2, d = armAt(k) - m; return Math.abs(d - LEN * Math.round(d / LEN)) < (b - a) / 2 - PAD + SEAT; }));
// places along a stretch: where the part bends, and everywhere at most step apart
const places = (k, a, b, step) => { const us = stations(k, a, b), out = []; us.forEach((u, i) => { if (i) { const n = Math.ceil((u - us[i - 1]) / step); for (let q = 1; q < n; q++) out.push(us[i - 1] + ((u - us[i - 1]) * q) / n); } out.push(u); }); return out; };
const ends = (k, a, b) => [a === way.parts[k].a ? GAP : 0, b === way.parts[k].b ? GAP : 0];

// what fills the round edge behind the words on part k
export function fillers(areas, k) {
  if (!areas.length) return [];
  const L = way.parts[k], from = lineStart(k), to = lineEnd(k), grows = areas.some((q) => q[2]);
  return spans(areas, k, areas.some((q) => q[2]) ? GROW : BLEND).map(([a, b]) => sweepBy(places(k, a, b, 0.6), (u, r) => toBed(k, u, r - FLAT_IN), ...ends(k, a, b), (u) => {
    let d = away(areas, u) / BLEND;
    if (from !== L.a) d = Math.max(d, 1 - (u - from) / BLEND);   // the round end of an open ring keeps its edge
    if (to !== L.b) d = Math.max(d, 1 - (to - u) / BLEND);
    d = Math.min(1, d);
    const s = FULL - (FULL - EDGE) * soft(d), g = grownAt(areas, u), most = atArm(u) ? SEAT_R : WALL, edge = WALL - 0.003;
    return [...CURVE.map(([r, z]) => [Math.min(most + g, edge - (WALL - r) * s + g, edge + UNDER_BAND - z), z]), ...(grows ? [[Math.min(most, edge), 9.92 + Math.min(g, UNDER_BAND - 9.92)]] : []), ...(to === L.b && L.b - u < POCKET ? BESIDE_POCKET : INSIDE)];
  }));
}
// the hollow behind the words; its roof climbs at 45 degrees, also away from a seam, where the next part hooks in
export function hollows(areas, k) {
  const L = way.parts[k], out = [];
  for (const [a, b] of spans(areas, k, 0.5)) {
    const x = Math.max(a, L.a + SKIN + 0.1, lineStart(k) + (lineStart(k) === L.a ? 0 : 3)), y = Math.min(b, L.b - SKIN - 0.1, lineEnd(k) - (lineEnd(k) === L.b ? 0 : 3)), free = [];
    if (y - x < 1) continue;
    const us = places(k, x, y, 0.6);
    for (const u of us) { if (atArm(u)) free.push([]); else { if (!free.length) free.push([]); free.at(-1).push(u); } }
    for (const l of free) if (l.length > 2) out.push(sweepBy(l, (u, r) => toBed(k, u, r - FLAT_IN), 0, 0, (u) => {
      const g = grownAt(areas, u, true), roof = Math.min(7.4 - g, TOP + Math.max(0.05, Math.min(lineStart(k) === L.a ? u - L.a : 99, lineEnd(k) === L.b ? L.b - u : 99) - SKIN));
      return [[361.4, TOP], [364.7 + g, TOP], [364.7 + g, roof], [361.4, roof + 3.3 + g]];
    }));
  }
  return out;
}
// a flat sheet over the whole part between two radii: the letters are cut out of it
function sheet(k, r0, r1) {
  const a = lineStart(k), b = lineEnd(k), us = stations(k, a, b), [ga, gb] = ends(k, a, b), pos = [], tri = [];
  us.forEach((u, i) => { for (const r of [r0, r1]) pos.push(...toBed(k, u + (i ? (i === us.length - 1 ? -gb : 0) : ga), r - FLAT_IN), 0); });
  for (let i = 0; i < us.length - 1; i++) { const q = 2 * i; tri.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  return { pos, tri };
}
// the letters on part k as solids. cut(sheet): its triangles, and which of them are letters; grow: as from grownOn
export function letters(k, cut, grow = 0) {
  return [[HOOK, LIT_OUT + grow + 0.3, TOP], [HOOK, LINE_IN, HOOK_TOP]].map(([r0, r1, high]) => {
    const { mesh: { pos, tri }, codes } = cut(sheet(k, r0, r1)), P = [], T = [], name = new Map(), side = new Map();
    const nr = (i) => { if (!name.has(i)) { name.set(i, P.length / 6); P.push(pos[3 * i], pos[3 * i + 1], 0, pos[3 * i], pos[3 * i + 1], high); } return 2 * name.get(i); };
    codes.forEach((c, t) => {
      if (!c) return;
      let [x, y, z] = [0, 1, 2].map((i) => tri[3 * t + i]);
      if ((pos[3 * y] - pos[3 * x]) * (pos[3 * z + 1] - pos[3 * x + 1]) - (pos[3 * z] - pos[3 * x]) * (pos[3 * y + 1] - pos[3 * x + 1]) > 0) [y, z] = [z, y]; // the face looks down
      const [p, q, r] = [x, y, z].map(nr);
      T.push(p, q, r, p + 1, r + 1, q + 1);
      for (const [s, e] of [[p, q], [q, r], [r, p]]) side.has(`${e},${s}`) ? side.delete(`${e},${s}`) : side.set(`${s},${e}`, [s, e]);
    });
    for (const [s, e] of side.values()) T.push(s, s + 1, e, e, s + 1, e + 1);
    return { pos: new Float32Array(P), tri: new Uint32Array(T) };
  }).filter((m) => m.tri.length);
}

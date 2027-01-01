// The WLED ring: what is different from the normal one. It has a front and a back half with a color strip between them.
// Light comes out of a clear line in the front and a clear band around the outside. The line is one profile all the way
// round, so it is made here in any length: clear, or in the color of the ring where a word stands ("closed").

import { FLAT_IN, LEN, R0, corners, joints, line, lineEnd, lineStart, toBed, way } from "./ring.js";

const LINE = [[358.6, 0], [361.6, 0], [361.6, 1.4], [362.2, 1.4], [362.2, 2], [357.9, 2], [357.9, 1.4], [358.6, 1.4]]; // radius, height above the bed; a wider foot holds it
const CAP = [[0, 1, 2], [0, 2, 7], [7, 2, 3], [7, 3, 4], [7, 4, 5], [7, 5, 6]]; // its ends, a T on its head
// Closed it has the color of its neighbors and reaches INTO mm into them, or the slicer sees a hair of air along the border and
// prints walls there, lines in the front. Only from LOW mm on: the face itself ends where the face of the front begins.
const INTO = 0.03, LOW = 0.04;
const CLOSED = [[358.6, 0], [361.6, 0], [361.6 + INTO, LOW], [361.6 + INTO, 1.4 - INTO], [362.2 + INTO, 1.4 - INTO], [362.2 + INTO, 2], [357.9 - INTO, 2], [357.9 - INTO, 1.4 - INTO], [358.6 - INTO, 1.4 - INTO], [358.6 - INTO, LOW]];
const CLOSED_CAP = [[0, 1, 2], [0, 2, 9], [9, 2, 3], [9, 3, 8], [3, 4, 5], [8, 3, 5], [8, 5, 6], [8, 6, 7]];
const GAP = 0.05;                    // mm the line stays away from a seam
const RAD = Math.PI / 180, STEP = 0.5 * RAD, BEND = 1.5 * RAD; // the arcs are off by 0.0035 mm at most, also in the corners of a flat top
const SEAM_NEAR = 5, DASH = 12;      // mm: a closed stretch that ends so near to a seam goes on to it; shorter pieces of light between two are closed too
const TIP_NEAR = DASH + 13;          // the same from the very end of an open ring, its round end is 12.4 mm
export const MOST = 32;              // closed stretches at most, the picture has room for that many

// the same for a shape that changes on the way, shape(u), always with as many points
export function sweepBy(us, at, ga, gb, shape) {
  const pos = [], tri = [], n = us.length - 1, m = shape(us[0]).length;
  us.forEach((u, i) => {
    const [ax, ay] = at(u, 359), [bx, by] = at(u, 360), s = i === 0 ? ga : i === n ? -gb : 0;
    for (const [r, z] of shape(u)) { const [x, y] = at(u, r); pos.push(x - (by - ay) * s, y + (bx - ax) * s, z); }
  });
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const p = i * m + j, q = i * m + ((j + 1) % m); tri.push(p, q + m, q, p, p + m, q + m); }
  for (const [x, y, z] of ears(shape(us[0]))) tri.push(x, y, z);
  for (const [x, y, z] of ears(shape(us[n]))) tri.push(n * m + x, n * m + z, n * m + y);
  return { pos: new Float32Array(pos), tri: new Uint32Array(tri) };
}
// a shape of few points as triangles, cut off ear by ear
function ears(p) {
  const left = p.map((_, i) => i), out = [], turn = (a, b, c) => (p[b][0] - p[a][0]) * (p[c][1] - p[a][1]) - (p[c][0] - p[a][0]) * (p[b][1] - p[a][1]);
  while (left.length > 3) {
    const n = left.length, i = left.findIndex((b, i) => { const a = left[(i + n - 1) % n], c = left[(i + 1) % n]; return turn(a, b, c) > 1e-9 && !left.some((q) => q !== a && q !== b && q !== c && turn(a, b, q) >= 0 && turn(b, c, q) >= 0 && turn(c, a, q) >= 0); }), at = i < 0 ? left.findIndex((b, i) => Math.abs(turn(left[(i + n - 1) % n], b, left[(i + 1) % n])) <= 1e-9) : i;
    if (at < 0) throw new Error("this shape crosses itself");
    out.push([left[(at + n - 1) % n], left[at], left[(at + 1) % n]]);
    left.splice(at, 1);
  }
  return [...out, left];
}

// the line along the places us; at(u, r) = where a point is on the bed; ga, gb = mm it starts later and ends earlier;
// ia, ib = mm it reaches further there above the face
function sweep(us, at, ga, gb, shape = LINE, cap = CAP, ia = 0, ib = 0) {
  const pos = [], tri = [], m = shape.length, n = us.length - 1;
  us.forEach((u, i) => {
    const [ax, ay] = at(u, 359), [bx, by] = at(u, 360); // clockwise is to the left of outwards
    for (const [r, z] of shape) { const [x, y] = at(u, r), s = i === 0 ? ga - (z && ia) : i === n ? (z && ib) - gb : 0; pos.push(x - (by - ay) * s, y + (bx - ax) * s, z); }
  });
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const p = i * m + j, q = i * m + ((j + 1) % m);
    tri.push(p, q + m, q, p, p + m, q + m);
  }
  for (const [x, y, z] of cap) { tri.push(x, y, z); tri.push(n * m + x, n * m + z, n * m + y); }
  return { pos: new Float32Array(pos), tri: new Uint32Array(tri) };
}
const split = (a, b, step) => { const n = Math.max(1, Math.ceil((b - a) / step - 1e-6)); return Array.from({ length: n }, (_, i) => a + ((b - a) * i) / n); };
// a whole round part, long mm
export const roundLine = (long, R) => sweep([...split(-long / 2, long / 2, STEP * R), long / 2], (u, r) => [-r * Math.sin(u / R), r * Math.cos(u / R)], GAP, GAP);
// places from a to b on part k, close enough together that the pieces between them can be straight
export function stations(k, a, b) {
  const bends = [-LEN, 0, LEN].flatMap((o) => corners().map(([p, q]) => [p + o, q + o])), us = [];
  const cuts = [a, ...bends.flat().filter((u) => u > a + 0.01 && u < b - 0.01).sort((p, q) => p - q), b];
  for (let i = 1; i < cuts.length; i++) {
    const m = (cuts[i - 1] + cuts[i]) / 2, bend = bends.some(([p, q]) => m > p && m < q), flat = way.shape === "flat" && !bend && Math.abs(m - LEN * Math.round(m / LEN)) < way.cx;
    us.push(...(flat ? [cuts[i - 1]] : split(cuts[i - 1], cuts[i], bend ? BEND * way.q : STEP * R0)));
  }
  return [...us, b];
}
// the line of part k from a to b (mm along the strip); at a seam it stays a trace away from it
export function lineMesh(k, a, b, closed = false) {
  const at = (u, r) => toBed(k, u, r - FLAT_IN), us = stations(k, a, b), L = way.parts[k];
  const ga = a === L.a ? GAP : 0, gb = b === L.b ? GAP : 0;
  if (!closed) return sweep(us, at, ga, gb);
  // on an open ring the front goes on around its end, the closed line reaches into it there too
  return sweep(us, at, ga, gb, CLOSED, CLOSED_CAP, !ga && a === lineStart(k) ? INTO : 0, !gb && b === lineEnd(k) ? INTO : 0);
}

// Where the line is closed, from the room the words need: [[from, to]], sorted, from in 0..LEN, to can be beyond LEN.
export function stretches(rooms) {
  if (!way.wled || line.through) return [];
  const seams = joints(), wrap = (d) => d - LEN * Math.round(d / LEN);
  let l = rooms.map(([a, b]) => {
    for (const s of seams) { if (Math.abs(wrap(a - s)) < SEAM_NEAR) a -= wrap(a - s); if (Math.abs(wrap(b - s)) < SEAM_NEAR) b -= wrap(b - s); }
    const t = a - (((a % LEN) + LEN) % LEN);
    a -= t; b -= t;
    // nor is there a short piece of light left beside the opening
    if (way.tip) { if (a < TIP_NEAR) a = 0; if (b > LEN - TIP_NEAR) b = Math.max(b, LEN); }
    return [a, b];
  }).sort((p, q) => p[0] - q[0]);
  if (l.some(([a, b]) => b - a >= LEN)) return [[0, LEN]];
  const join = (near) => {
    const o = [];
    for (const [a, b] of l) { const p = o.at(-1); if (p && a - p[1] < near) p[1] = Math.max(p[1], b); else o.push([a, b]); }
    while (o.length > 1 && o[0][0] + LEN - o.at(-1)[1] < near) { const p = o.shift(); o.at(-1)[1] = Math.max(o.at(-1)[1], p[1] + LEN); }
    l = o;
  };
  join(DASH);
  for (let near = DASH * 2; l.length > MOST; near *= 1.3) join(near);
  return l.length === 1 && l[0][1] - l[0][0] > LEN - DASH ? [[0, LEN]] : l;
}
// the pieces of the line on part k: [{ a, b, closed }], mm along the strip, in order
export function piecesOf(list, k) {
  const from = lineStart(k), to = lineEnd(k), cuts = [];
  for (const [a, b] of list) for (const o of [-LEN, 0, LEN]) { const x = Math.max(from, a + o), y = Math.min(to, b + o); if (y - x > 0.01) cuts.push([x, y]); }
  cuts.sort((p, q) => p[0] - q[0]);
  for (let i = cuts.length - 1; i > 0; i--) if (cuts[i][0] - cuts[i - 1][1] < 0.01) { cuts[i - 1][1] = Math.max(cuts[i - 1][1], cuts[i][1]); cuts.splice(i, 1); } // closed all the way round: no cut at 12 o'clock
  const out = [];
  let at = from;
  for (const [x, y] of cuts) { const x0 = x - at > 0.01 ? x : at, y0 = to - y > 0.01 ? y : to; if (x0 > at) out.push({ a: at, b: x0, closed: false }); out.push({ a: x0, b: y0, closed: true }); at = y0; }
  if (to > at) out.push({ a: at, b: to, closed: false });
  return out;
}
export const isClosed = (list, u) => list.some(([a, b]) => [-LEN, 0, LEN].some((o) => u + o >= a && u + o <= b));

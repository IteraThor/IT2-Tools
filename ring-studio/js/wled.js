// The WLED ring: what is different from the normal one. It has a front and a back half with a color strip between them.
// Light comes out of a clear line in the front and a clear band around the outside. The line is one profile all the way
// round, so it is made here in any length: clear, or in the color of the ring where a word stands ("closed").

import { LEN, joints, line, way } from "./ring.js";

const LINE = [[358.6, 0], [361.6, 0], [361.6, 1.4], [362.2, 1.4], [362.2, 2], [357.9, 2], [357.9, 1.4], [358.6, 1.4]]; // radius, height above the bed; a wider foot holds it
const HALF = 15, GAP = 0.05;         // degrees from the middle of a part to its seam, and mm it stays away from that
const STEP = 0.5;                    // degrees; the arcs are off by 0.0035 mm at most
const RAD = Math.PI / 180;
const SEAM_NEAR = 5, DASH = 12;      // mm: a closed stretch that ends so near to a seam goes on to it; shorter pieces of light between two are closed too
export const MOST = 32;              // closed stretches at most, the picture has room for that many

// the line of one part from u0 to u1 (mm from the middle of the part along the ring, clockwise); Infinity = to the seam
export function lineMesh(u0, u1, R0) {
  const end = (r) => HALF - Math.asin(GAP / r) / RAD, pos = [], tri = [], m = LINE.length;
  const a = Math.max(-HALF, u0 / R0 / RAD), b = Math.min(HALF, u1 / R0 / RAD), n = Math.max(1, Math.ceil((b - a) / STEP));
  for (let i = 0; i <= n; i++) for (const [r, z] of LINE) {
    const e = end(r), t = Math.max(-e, Math.min(e, a + ((b - a) * i) / n)) * RAD;
    pos.push(-r * Math.sin(t), r * Math.cos(t), z);
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const p = i * m + j, q = i * m + ((j + 1) % m);
    tri.push(p, q + m, q, p, p + m, q + m);
  }
  // both ends: the profile is a T on its head
  const cap = [[0, 1, 2], [0, 2, 7], [7, 2, 3], [7, 3, 4], [7, 4, 5], [7, 5, 6]];
  for (const [x, y, z] of cap) { tri.push(x, y, z); tri.push(n * m + x, n * m + z, n * m + y); }
  return { pos: new Float32Array(pos), tri: new Uint32Array(tri) };
}

// Where the line is closed, from the room the words need: [[from, to]], sorted, from in 0..LEN, to can be beyond LEN.
export function stretches(rooms) {
  if (!way.wled || line.through) return [];
  const seams = joints(), wrap = (d) => d - LEN * Math.round(d / LEN);
  let l = rooms.map(([a, b]) => {
    for (const s of seams) { if (Math.abs(wrap(a - s)) < SEAM_NEAR) a -= wrap(a - s); if (Math.abs(wrap(b - s)) < SEAM_NEAR) b -= wrap(b - s); }
    const t = a - (((a % LEN) + LEN) % LEN);
    return [a - t, b - t];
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
// the pieces of the line on a part: [{ a, b, closed }], mm from its middle, in order
export function piecesOf(list, mid, long) {
  const h = long / 2, cuts = [];
  for (const [a, b] of list) for (const o of [-LEN, 0, LEN]) { const x = Math.max(-h, a + o - mid), y = Math.min(h, b + o - mid); if (y - x > 0.01) cuts.push([x, y]); }
  cuts.sort((p, q) => p[0] - q[0]);
  for (let i = cuts.length - 1; i > 0; i--) if (cuts[i][0] - cuts[i - 1][1] < 0.01) { cuts[i - 1][1] = Math.max(cuts[i - 1][1], cuts[i][1]); cuts.splice(i, 1); } // closed all the way round: no cut at 12 o'clock
  const out = [];
  let at = -h;
  for (const [x, y] of cuts) { if (x - at > 0.01) out.push({ a: at, b: x, closed: false }); out.push({ a: Math.max(at, x), b: y, closed: true }); at = y; }
  if (h - at > 0.01) out.push({ a: at, b: h, closed: false });
  return out;
}
export const isClosed = (list, u) => list.some(([a, b]) => [-LEN, 0, LEN].some((o) => u + o >= a && u + o <= b));

// Engraves the place of a part into its back, 0.4 mm deep, so that everyone knows which part goes where.
// The back is cut into new triangles along the outlines of the digits; those inside move down, walls close the gap.

import { DEPTH } from "./ring.js";
import { MARKS } from "./marks.js";
import { Mesh2 } from "./cdt.js";

const FLOOR = 27;                    // mm: the back is printed up to 27.4; two layers of 0.2 mm stay open
const GRID = 1e4, Y0 = 345;
// where the digits stand: on = does this point belong to the face, top and deep = its height and that of the floor, mid and high in mm across the ring
const BACK = { on: (x, y, z) => z > DEPTH - 0.004, top: () => DEPTH, deep: () => FLOOR, mid: 361.7, high: 6 }; // the middle of the outer band (r 357.4 to 366)
// WLED ring: on the slope inside a front half, the only place that is wide enough. 0.6 mm deep, because the slope prints in steps.
// The parts of the flat and open rings have it on their round piece, so many degrees clockwise from the top of their mesh. at:
// where that mesh lies
const TURN = { wflat3r: 48.6, wflat3l: -52.5, wflat4r: 33.6, wflat4l: -37.5, wendl: -52.5, wwider: 7.5, wwidel: -2.6 };
const slope = (r) => 7.67 - (r - 346.48) * 0.252663;
export function insideOf(kind, at = [0, 0]) {
  const r = kind === "wflat3m" ? (x, y) => y : (x, y) => Math.hypot(x + at[0], y + at[1]), top = (x, y) => slope(r(x, y)); // the flat part is stored where y is what the radius is elsewhere
  return { on: (x, y, z) => { const q = r(x, y); return q > 346.4 && q < 352.1 && Math.abs(z - slope(q)) < 0.004; }, top, deep: (x, y) => top(x, y) - 0.6, mid: 349.25, high: 4.6, side: -(TURN[kind] || 0) * (Math.PI / 180), at: kind === "wflat3m" ? [0, 0] : at };
}
const SIDE = -7 * (Math.PI / 180);   // beside the seat of the arm, left as seen from behind; on the left leg end of the extra wide ring there is only room on the right
const APART = 0.7;                   // mm more between two digits

// mesh: {pos, tri} of a part; text: digits, ":", "." and ">" for a triangle that points to the right; part: its kind
export function engrave(mesh, text, part = "plain", face = BACK) {
  if (!text) return mesh;
  const MID = face.mid, HIGH = face.high, S = HIGH / 6; // MARKS are 6 mm high
  const { pos, tri } = mesh, rest = [], sides = new Set();
  for (let t = 0; t < tri.length; t += 3) {
    const v = [tri[t], tri[t + 1], tri[t + 2]];
    if (!v.every((i) => face.on(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]))) { rest.push(...v); continue; }
    for (let i = 0; i < 3; i++) sides.add(v[i] + "," + v[(i + 1) % 3]);
  }
  const M = new Mesh2(2e6), old = new Map(), lines = [], border = [], cut = new Set();
  const at = (i) => { const v = M.add(Math.round(pos[3 * i] * GRID), Math.round((pos[3 * i + 1] - Y0) * GRID)); if (old.has(v) && old.get(v) !== i) throw new Error("two points in one place"); old.set(v, i); return v; };
  for (const s of sides) { const [a, b] = s.split(",").map(Number); if (!sides.has(b + "," + a)) border.push([at(a), at(b)]); }

  const wide = [...text].reduce((s, c) => s + MARKS[c].w * S + APART, -APART), [ox, oy] = face.at || [0, 0], side = face !== BACK ? face.side : /^flat/.test(part) ? 0 : part === "widel" ? -SIDE : SIDE, sin = Math.sin(side), cos = Math.cos(side);
  let x = -wide / 2;
  for (const c of text) {
    for (const l of MARKS[c].l) {
      const p = l.map(([px, py]) => { const a = x + px * S, r = MID - HIGH / 2 + py * S; return M.add(Math.round((a * cos + r * sin - ox) * GRID), Math.round((r * cos - a * sin - oy - Y0) * GRID)); });
      p.forEach((v, i) => { lines.push([v, p[(i + 1) % p.length]]); cut.add(v); });
    }
    x += MARKS[c].w * S + APART;
  }
  for (const [a, b] of [...border, ...lines]) M.line(a, b);

  // from outside inwards: across the border of the back, then across the outline of a digit
  const N = M.tri.length / 3, kind = new Int8Array(N).fill(-1), todo = [M.of[0]]; // 0 = beside the part, 1 = back, 2 = digit
  kind[todo[0]] = 0;
  while (todo.length) {
    const q = todo.pop();
    for (let i = 0; i < 3; i++) {
      const g = M.near[3 * q + i], o = Math.floor(g / 3);
      if (g < 0 || kind[o] >= 0) continue;
      const mark = cut.has(M.tri[3 * q + i]);
      if (mark && M.fixed[3 * q + i] && !kind[q]) throw new Error("digits do not fit");
      kind[o] = !M.fixed[3 * q + i] ? kind[q] : mark ? 3 - kind[q] : 1 - kind[q];
      todo.push(o);
    }
  }
  const P = Array.from(pos), low = new Map();
  const top = (v) => { if (!old.has(v)) { old.set(v, P.length / 3); P.push(M.x[v] / GRID, M.y[v] / GRID + Y0, face.top(M.x[v] / GRID, M.y[v] / GRID + Y0)); } return old.get(v); };
  const deep = (v) => { if (!low.has(v)) { low.set(v, P.length / 3); P.push(M.x[v] / GRID, M.y[v] / GRID + Y0, face.deep(M.x[v] / GRID, M.y[v] / GRID + Y0)); } return low.get(v); };
  for (let q = 0; q < N; q++) {
    if (!kind[q]) continue;
    const v = [0, 1, 2].map((i) => M.tri[3 * q + i]);
    rest.push(...v.map(kind[q] === 2 ? deep : top));
    if (kind[q] === 2) for (let i = 0; i < 3; i++) if (M.fixed[3 * q + i]) { const a = v[i], b = v[(i + 1) % 3]; rest.push(top(a), top(b), deep(b), top(a), deep(b), deep(a)); }
  }
  return { pos: P, tri: rest };
}

// Engraves the place of a part into its back, 0.4 mm deep, so that everyone knows which part goes where.
// The back is cut into new triangles along the outlines of the digits; those inside move down, walls close the gap.

import { DEPTH } from "./ring.js";
import { MARKS } from "./marks.js";
import { Mesh2 } from "./cdt.js";

const FLOOR = 27;                    // mm: the back is printed up to 27.4; two layers of 0.2 mm stay open
const GRID = 1e4, Y0 = 345;
const MID = 361.7, HIGH = 6;         // the digits stand in the middle of the outer band (r 357.4 to 366)
const SIDE = -7 * (Math.PI / 180);   // beside the seat of the arm, left as seen from behind; on the left leg end of the extra wide ring there is only room on the right
const APART = 0.7;                   // mm more between two digits

// mesh: {pos, tri} of a part; text: digits, ":", "." and ">" for a triangle that points to the right; part: its kind
export function engrave(mesh, text, part = "plain") {
  if (!text) return mesh;
  const { pos, tri } = mesh, rest = [], sides = new Set();
  for (let t = 0; t < tri.length; t += 3) {
    const v = [tri[t], tri[t + 1], tri[t + 2]];
    if (!v.every((i) => pos[3 * i + 2] > DEPTH - 0.004)) { rest.push(...v); continue; }
    for (let i = 0; i < 3; i++) sides.add(v[i] + "," + v[(i + 1) % 3]);
  }
  const M = new Mesh2(2e6), old = new Map(), lines = [], border = [], cut = new Set();
  const at = (i) => { const v = M.add(Math.round(pos[3 * i] * GRID), Math.round((pos[3 * i + 1] - Y0) * GRID)); if (old.has(v) && old.get(v) !== i) throw new Error("two points in one place"); old.set(v, i); return v; };
  for (const s of sides) { const [a, b] = s.split(",").map(Number); if (!sides.has(b + "," + a)) border.push([at(a), at(b)]); }

  const wide = [...text].reduce((s, c) => s + MARKS[c].w + APART, -APART), side = /^flat/.test(part) ? 0 : part === "widel" ? -SIDE : SIDE, sin = Math.sin(side), cos = Math.cos(side);
  let x = -wide / 2;
  for (const c of text) {
    for (const l of MARKS[c].l) {
      const p = l.map(([px, py]) => { const a = x + px, r = MID - HIGH / 2 + py; return M.add(Math.round((a * cos + r * sin) * GRID), Math.round((r * cos - a * sin - Y0) * GRID)); });
      p.forEach((v, i) => { lines.push([v, p[(i + 1) % p.length]]); cut.add(v); });
    }
    x += MARKS[c].w + APART;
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
  const top = (v) => { if (!old.has(v)) { old.set(v, P.length / 3); P.push(M.x[v] / GRID, M.y[v] / GRID + Y0, DEPTH); } return old.get(v); };
  const deep = (v) => { if (!low.has(v)) { low.set(v, P.length / 3); P.push(M.x[v] / GRID, M.y[v] / GRID + Y0, FLOOR); } return low.get(v); };
  for (let q = 0; q < N; q++) {
    if (!kind[q]) continue;
    const v = [0, 1, 2].map((i) => M.tri[3 * q + i]);
    rest.push(...v.map(kind[q] === 2 ? deep : top));
    if (kind[q] === 2) for (let i = 0; i < 3; i++) if (M.fixed[3 * q + i]) { const a = v[i], b = v[(i + 1) % 3]; rest.push(top(a), top(b), deep(b), top(a), deep(b), deep(a)); }
  }
  return { pos: P, tri: rest };
}

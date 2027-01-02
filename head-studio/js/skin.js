// Normals of a head for the picture. Also used by the Setup Builder.

// normals that are soft over curves and hard at edges (30 degrees)
function soften(pos, tri) {
  const n = tri.length, p = new Float32Array(3 * n), f = new Float32Array(n), out = new Float32Array(3 * n), of = Array.from({ length: pos.length / 3 }, () => []);
  for (let i = 0; i < n; i++) { p.set(pos.subarray(3 * tri[i], 3 * tri[i] + 3), 3 * i); of[tri[i]].push(i); }
  for (let t = 0; t < 3 * n; t += 9) {
    const a = [p[t + 3] - p[t], p[t + 4] - p[t + 1], p[t + 5] - p[t + 2]], b = [p[t + 6] - p[t], p[t + 7] - p[t + 1], p[t + 8] - p[t + 2]];
    f.set([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], t / 3);
  }
  const len = (q) => Math.hypot(f[q], f[q + 1], f[q + 2]) || 1e-12;
  for (const list of of) for (const i of list) {
    const a = i - (i % 3), la = len(a); let x = 0, y = 0, z = 0;
    for (const j of list) { const b = j - (j % 3), d = (f[a] * f[b] + f[a + 1] * f[b + 1] + f[a + 2] * f[b + 2]) / la / len(b); if (d > 0.866) { x += f[b]; y += f[b + 1]; z += f[b + 2]; } }
    const l = Math.hypot(x, y, z) || 1;
    out.set([x / l, y / l, z / l], 3 * i);
  }
  return { p, out };
}
// the whole head at once, so that there is no seam around the back; the back's own points keep these normals
export function soft(h) {
  if (h.soft) return;
  const { p, out } = soften(h.pos, h.tri), n = 9 * h.patch;
  h.soft = { p: p.slice(n), out: out.slice(n) };
  h.backNormals = new Map();
  for (let i = 0; i < 3 * h.patch; i++) h.backNormals.set(h.tri[i], out.slice(3 * i, 3 * i + 3));
}
// the back with what is cut into it (from carve): points, normals from the shape of the back itself, and how light it is; floors are a
// little darker, as light gets in less
export function backOf(head, c) {
  const first = head.pos.length / 3, lists = [[c.back, 1, true], ...c.floors.map((f) => [f.tri, Math.max(0.42, 0.95 + 0.55 * f.height), true]), [c.wall, 0.7, false]], n = lists.reduce((t, l) => t + l[0].length, 0);
  const p = new Float32Array(3 * n), q = new Float32Array(3 * n), col = new Float32Array(3 * n).fill(1), known = new Map();
  const at = (v) => (v < first ? head.pos.subarray(3 * v, 3 * v + 3) : c.more.subarray(3 * (v - first), 3 * (v - first) + 3));
  const normal = (v) => {
    if (!known.has(v)) { const [x, y] = head.toLocal(at(v)), l = 0.8, E = head.area, X = Math.min(E[2], Math.max(E[0], x)), Y = Math.min(E[3] - l / 2, Math.max(E[1], y)), [a, b] = head.slope(X, Y), k = Math.hypot(1, a, b); known.set(v, [0, 1, 2].map((i) => (-a * head.r[i] - b * head.u[i] + head.b[i]) / k)); }
    return known.get(v);
  };
  let i = 0;
  for (const [list, s, smooth] of lists) for (let t = 0; t < list.length; t += 3) {
    const v = [list[t], list[t + 1], list[t + 2]], P = v.map(at);
    let flat = null;
    if (!smooth) { const a = P[1].map((k, j) => k - P[0][j]), b = P[2].map((k, j) => k - P[0][j]); flat = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const l = Math.hypot(...flat) || 1; flat = flat.map((k) => k / l); }
    for (let j = 0; j < 3; j++, i++) { p.set(P[j], 3 * i); q.set(flat || head.backNormals.get(v[j]) || normal(v[j]), 3 * i); col.fill(s, 3 * i, 3 * i + 3); }
  }
  return { p, q, col };
}

// Puts logos, words and frames into the back of a head: their outlines, then new triangles for the back with every area
// lowered along the surface, and upright walls between. One closed body, nothing left to do for the slicer.
import { Mesh2 } from "../../ring-studio/js/cdt.js";

export const PX = 20;                // pixels per mm of the drawings the outlines come from
const GRID = 1e4;                    // steps per mm in the plane
const STEP = 0.5;                    // mm: outlines get a point at least this often, so that they follow the curve
const SPECK = 0.2;                   // mm: smaller spots are left out
const TRIES = [[127.5, 0.012], [126, 0.006], [130, 0.003], [122, 0.0015], [135, 0.0005], [115, 0.004]]; // threshold, mm an outline may differ

// layers: [{mask: 0..255 per pixel, height: mm, below 0 = into the head}], later ones win. w x h pixels, first row at the tip.
// Which layer is on top of each pixel (0 = none), and the heights there are.
export function flatten(layers, w, h, level = 127.5) {
  const top = new Uint8Array(w * h), heights = [0], cls = [0];
  layers.forEach(({ mask, height }, k) => {
    let c = heights.indexOf(height);
    if (c < 0) c = heights.push(height) - 1;
    cls.push(c);
    for (let y = 1; y < h - 1; y++) for (let i = y * w + 1, e = (y + 1) * w - 1; i < e; i++) if (mask[i] > level) top[i] = k + 1;
  });
  return { top, cls, heights };
}

// --- lines between areas of different height, as chains of points in mm of the head's frame
function trace(layers, { top, cls }, w, h, area, level, tol) {
  const pts = [], links = [], node = new Map();
  const cross = (x, y, down) => {    // crossing between this pixel and the one to the right / below
    const key = 2 * (y * w + x) + (down ? 1 : 0);
    let q = node.get(key);
    if (q === undefined) {
      const i = y * w + x, j = down ? i + w : i + 1, { mask } = layers[Math.max(top[i], top[j]) - 1], edge = (o) => { const X = o % w, Y = (o - X) / w; return X === 0 || Y === 0 || X === w - 1 || Y === h - 1; };
      const a = edge(i) ? 0 : mask[i], b = edge(j) ? 0 : mask[j], t = Math.min(0.98, Math.max(0.02, (level - a) / (b - a) || 0.5));
      q = pts.push([area[0] + (x + 0.5 + (down ? 0 : t)) / PX, area[3] - (y + 0.5 + (down ? t : 0)) / PX]) - 1;
      links.push([]); node.set(key, q);
    }
    return q;
  };
  const middle = (...e) => { links.push([]); return pts.push([0, 1].map((k) => e.reduce((s, j) => s + pts[j][k], 0) / e.length)) - 1; };
  const join = (a, b) => { links[a].push(b); links[b].push(a); };
  for (let y = 0; y < h - 1; y++) for (let x = 0, i = y * w; x < w - 1; x++, i++) {
    if (top[i] === top[i + 1] && top[i] === top[i + w] && top[i] === top[i + w + 1]) continue;
    const a = cls[top[i]], b = cls[top[i + 1]], c = cls[top[i + w + 1]], d = cls[top[i + w]], e = [];
    if (a !== b) e.push(cross(x, y, false));
    if (b !== c) e.push(cross(x + 1, y, true));
    if (c !== d) e.push(cross(x, y + 1, false));
    if (d !== a) e.push(cross(x, y, true));
    if (e.length === 2) join(e[0], e[1]);
    else if (e.length === 4 && a === c && b === d) {
      // two corners across from each other: do they hang together?
      const { mask } = layers[Math.max(top[i], top[i + 1], top[i + w], top[i + w + 1]) - 1], full = mask[i] + mask[i + 1] + mask[i + w] + mask[i + w + 1] > 4 * level, up = Math.max(top[i], top[i + w + 1]) > Math.max(top[i + 1], top[i + w]);
      if (full === up) { join(e[0], e[1]); join(e[2], e[3]); } else { join(e[1], e[2]); join(e[3], e[0]); }
    } else if (e.length === 4) {
      // Three or four areas at one corner. Equal ones across from each other hang together, otherwise two meeting points
      // of three areas each: never four walls in one line.
      if (a === c) { join(e[0], e[1]); join(e[2], e[3]); } else if (b === d) { join(e[1], e[2]); join(e[3], e[0]); }
      else { const m = middle(e[0], e[1]), n = middle(e[2], e[3]); join(m, e[0]); join(m, e[1]); join(n, e[2]); join(n, e[3]); join(m, n); }
    } else if (e.length) { const m = middle(...e); for (const j of e) join(j, m); }
  }
  // from meeting point to meeting point
  const lines = [], used = new Set(), id = (a, b) => (a < b ? a * pts.length + b : b * pts.length + a);
  const follow = (a, b) => {
    const c = [a, b];
    used.add(id(a, b));
    while (links[b].length === 2 && b !== c[0]) { const n = links[b][0] === a ? links[b][1] : links[b][0]; a = b; b = n; if (used.has(id(a, b))) break; used.add(id(a, b)); c.push(b); }
    const p = c.map((i) => pts[i]);
    if (c[0] !== c.at(-1)) return lines.push(spaced(simple(p, tol)));
    let ring = p;
    if (links[c[0]].length === 2) {  // a closed one: start at a corner
      if (Math.hypot(...[0, 1].map((k) => Math.max(...p.map((q) => q[k])) - Math.min(...p.map((q) => q[k])))) < SPECK * 1.4) return;
      const s = far(p, p[0]);
      ring = [...p.slice(s, -1), ...p.slice(0, s + 1)];
    }
    const m = far(ring, ring[0]);
    lines.push(spaced([...simple(ring.slice(0, m + 1), tol), ...simple(ring.slice(m), tol).slice(1)]));
  };
  for (let i = 0; i < pts.length; i++) if (links[i].length !== 2) for (const j of links[i]) if (!used.has(id(i, j))) follow(i, j);
  for (let i = 0; i < pts.length; i++) for (const j of links[i]) if (!used.has(id(i, j))) follow(i, j);
  return lines;
}
const far = (p, [x, y]) => { let b = 0, d = -1; p.forEach((q, i) => { const e = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (e > d) (d = e), (b = i); }); return b; };
function simple(p, tol) {            // fewer points, never more than tol away
  const keep = new Uint8Array(p.length), todo = [[0, p.length - 1]];
  keep[0] = keep[p.length - 1] = 1;
  while (todo.length) {
    const [a, b] = todo.pop(), [ax, ay] = p[a], dx = p[b][0] - ax, dy = p[b][1] - ay, l = Math.hypot(dx, dy) || 1e-9;
    let q = -1, best = tol;
    for (let i = a + 1; i < b; i++) { const e = Math.abs((p[i][0] - ax) * dy - (p[i][1] - ay) * dx) / l; if (e > best) (best = e), (q = i); }
    if (q > 0) { keep[q] = 1; todo.push([a, q], [q, b]); }
  }
  return p.filter((_, i) => keep[i]);
}
const spaced = (line) => line.flatMap((p, i) => {
  if (i === line.length - 1) return [p];
  const q = line[i + 1], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / STEP));
  return Array.from({ length: n }, (_, k) => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
});

// --- the back without a logo as a flat mesh, once for each head
const bases = new WeakMap();
const S = (v) => Math.round(v * GRID);
function baseOf(head) {
  if (bases.has(head)) return bases.get(head);
  const M = new Mesh2(1e6), name = [-1, -1, -1], at = new Map(), cy = (head.area[1] + head.area[3]) / 2;
  // neighbors one after the other, so that the way to the next point is short
  const order = [...head.loc].sort(([, p], [, q]) => Math.floor(p[1]) - Math.floor(q[1]) || (Math.floor(p[1]) & 1 ? q[0] - p[0] : p[0] - q[0]));
  for (const [i, [x, y]] of order) { const v = M.add(S(x), S(y - cy)); if (name[v] !== undefined) throw new Error("two points of the back in one place"); name[v] = i; at.set(i, v); }
  const base = { M, name, cy, rim: [...head.rim].map(([p, q]) => [at.get(p), at.get(q)]) };
  bases.set(head, base);
  return base;
}
const copy = (M) => Object.assign(Object.create(Mesh2.prototype), { x: M.x.slice(), y: M.y.slice(), tri: M.tri.slice(), near: M.near.slice(), fixed: M.fixed.slice(), of: M.of.slice(), last: M.last });

// Heights are measured square to the surface. Returns the new points (after those of the head) and triangles: back (the
// surface itself), floors (one list for each height), wall.
export function carve(head, layers, w, h) {
  for (const t of TRIES) try { return cut(head, layers, w, h, ...t); } catch (e) { if (t === TRIES.at(-1)) throw e; }
}
function cut(head, layers, w, h, level, tol) {
  const flat = flatten(layers, w, h, level), { top, cls, heights } = flat, base = baseOf(head), M = copy(base.M), old = base.name, { cy } = base, sides = [];
  for (const line of trace(layers, flat, w, h, head.area, level, tol)) { const v = line.map(([x, y]) => M.add(S(x), S(y - cy))); for (let i = 1; i < v.length; i++) if (v[i] !== v[i - 1]) sides.push([v[i - 1], v[i]]); }
  for (const [a, b] of base.rim) M.line(a, b);
  for (const [a, b] of sides) M.line(a, b);

  // areas between the lines: -1 = beside the back, else number of the height
  const N = M.tri.length / 3, kind = new Int8Array(N), seen = new Uint8Array(N), X = (v) => M.x[v] / GRID, Y = (v) => M.y[v] / GRID + cy;
  for (let s = 0; s < N; s++) {
    if (seen[s]) continue;
    const list = [s], votes = heights.map(() => 0); seen[s] = 1;
    let out = false;
    for (let n = 0; n < list.length; n++) {
      const q = list[n], a = M.tri[3 * q], b = M.tri[3 * q + 1], c = M.tri[3 * q + 2];
      if (a < 3 || b < 3 || c < 3) out = true;
      else {
        const px = Math.floor(((X(a) + X(b) + X(c)) / 3 - head.area[0]) * PX), py = Math.floor((head.area[3] - (Y(a) + Y(b) + Y(c)) / 3) * PX);
        votes[px >= 0 && py >= 0 && px < w && py < h ? cls[top[py * w + px]] : 0] += (X(b) - X(a)) * (Y(c) - Y(a)) - (X(c) - X(a)) * (Y(b) - Y(a));
      }
      for (let i = 0; i < 3; i++) { const g = M.near[3 * q + i]; if (M.fixed[3 * q + i] || g < 0) continue; const o = Math.floor(g / 3); if (!seen[o]) { seen[o] = 1; list.push(o); } }
    }
    const k = out ? -1 : votes.indexOf(Math.max(...votes));
    for (const q of list) kind[q] = k;
  }

  const add = [], first = head.pos.length / 3, points = new Map();
  const point = (v, c) => {          // a point of the plane at one of the heights
    if (!c && old[v] !== undefined) return old[v];
    const key = v * 64 + c;
    if (!points.has(key)) { const x = X(v), y = Y(v), [p, q] = c ? head.slope(x, y) : [0, 0]; points.set(key, first + add.push([x, y, (old[v] !== undefined ? head.loc.get(old[v])[2] : head.height(x, y)) + heights[c] * Math.hypot(1, p, q)]) - 1); }
    return points.get(key);
  };
  const lists = heights.map(() => []), wall = [], steps = [], meet = new Map();
  let size = 0;
  for (let q = 0; q < N; q++) {
    const p = kind[q];
    if (p < 0) continue;
    const v = [M.tri[3 * q], M.tri[3 * q + 1], M.tri[3 * q + 2]];
    lists[p].push(...v.map((o) => point(o, p)));
    if (p) size += ((X(v[1]) - X(v[0])) * (Y(v[2]) - Y(v[0])) - (X(v[2]) - X(v[0])) * (Y(v[1]) - Y(v[0]))) / 2;
    for (let i = 0; i < 3; i++) {
      if (!M.fixed[3 * q + i]) continue;
      const o = kind[Math.floor(M.near[3 * q + i] / 3)], a = v[i], b = v[(i + 1) % 3];
      if (o < 0 && p) throw new Error("logo reaches the rim");
      if (o <= p) continue;          // each wall once, from the side with the smaller number
      steps.push([a, b, p, o]);
      for (const e of [a, b]) meet.has(e) ? meet.get(e).push([p, o]) : meet.set(e, [[p, o]]);
    }
  }
  // Where areas of three heights meet, the longest wall gets the height between as a point too. Every piece of the upright
  // edge must belong to exactly two walls.
  const chains = new Map();
  for (const [v, l] of meet) {
    const all = [...new Set(l.flat())].sort((p, q) => heights[p] - heights[q]);
    for (let i = 1; i < all.length; i++) {
      const mid = (heights[all[i]] + heights[all[i - 1]]) / 2;
      if (l.filter(([p, q]) => (heights[p] - mid) * (heights[q] - mid) < 0).length !== 2) throw new Error("outlines touch in a point");
    }
    chains.set(v, all);
  }
  const from = (v, p, q) => { const l = chains.get(v), i = l.indexOf(p), j = l.indexOf(q); return (i < j ? l.slice(i, j + 1) : l.slice(j, i + 1).reverse()).map((c) => point(v, c)); };
  for (const [a, b, p, o] of steps) {
    const A = from(a, o, p), B = from(b, o, p);
    let i = 0, j = 0;
    while (i < A.length - 1 || j < B.length - 1) if (j < B.length - 1 && (i === A.length - 1 || j <= i)) { wall.push(A[i], B[j], B[j + 1]); j++; } else { wall.push(A[i], B[j], A[i + 1]); i++; }
  }
  const more = new Float32Array(3 * add.length);
  add.forEach((p, i) => more.set(head.toPart(...p), 3 * i));
  return { more, back: lists[0], floors: heights.slice(1).map((height, i) => ({ height, tri: lists[i + 1] })), wall, size };
}
// the whole head as one mesh
export function whole(head, c) {
  const pos = new Float32Array(head.pos.length + c.more.length); pos.set(head.pos); pos.set(c.more, head.pos.length);
  const lists = [head.tri.subarray(3 * head.patch), c.back, ...c.floors.map((f) => f.tri), c.wall], tri = new Uint32Array(lists.reduce((s, l) => s + l.length, 0));
  lists.reduce((o, l) => (tri.set(l, o), o + l.length), 0);
  // points nobody uses any more go
  const nr = new Int32Array(pos.length / 3).fill(-1), keep = [];
  for (let i = 0; i < tri.length; i++) { const v = tri[i]; if (nr[v] < 0) { nr[v] = keep.length / 3; keep.push(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]); } tri[i] = nr[v]; }
  return { pos: new Float32Array(keep), tri };
}
// every side of a triangle must meet exactly one other
export function isClosed({ tri }) {
  const n = 2 ** 26, s = new Set();
  for (let t = 0; t < tri.length; t += 3) for (let j = 0; j < 3; j++) { const k = tri[t + j] * n + tri[t + ((j + 1) % 3)]; if (s.has(k)) return false; s.add(k); }
  for (const k of s) if (!s.has((k % n) * n + Math.floor(k / n))) return false;
  return true;
}

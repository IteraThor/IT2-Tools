// Turns the art into printable areas with clean edges.
//
// The flat front of a part is cut into new triangles along the outlines of the art, each with one filament.
// (Painting like the slicer's brush does it leaves steps of 0.2 mm on every slanted edge, and the printer
// follows them.) The shape of the part stays the same: all new points lie in the flat front.
//
// 1. the art is drawn at PX pixels per mm; soft edges give the outline between two pixels
//    letters are kept apart from the art behind them (labels 4 to 7 instead of 0 to 3), so that it cannot change their shape
// 2. outlines are followed from crossing to crossing and simplified to straight pieces
// 3. they are laid into the outline of the front, and everything is cut into triangles

import { FLAT_V0, artTop, midOf, toBed, fromBed } from "./ring.js";
import { layersOf } from "./art.js";
import { Mesh2 } from "./cdt.js";

const PX = 16;                       // pixels per mm
// [mm a straight piece may differ from the drawn outline, mm the art is moved]. The next one is tried when two outlines
// get in each other's way, or when a point of the art happens to fall on the edge of the front.
const TRIES = [[0.015, 0], [0.004, 0], [0.015, 0.004], [0.004, 0.007], [0.004, -0.005], [0.0005, 0.003], [0, 0.006], [0, -0.008]];
const THIN = 0.42;                   // mm: areas thinner than one line of a 0.4 mm nozzle stay empty in the print, so they join their neighbor, but never a letter if there is another one
const ROUND = 0.14;                  // mm: needle tips are rounded by about this much, the slicer leaves them empty too
const GRID = 1e4;                    // steps per mm
const Y0 = 345;

// how the slicer writes "all of this triangle": filament 2 = 8, 3 = 0C, 4 = 1C; filament 1 is the part's own
const leaf = (c) => (c === 0 ? "" : c === 1 ? "8" : (c - 2).toString(16).toUpperCase() + "C");

// --- 1 and 2: outlines
function trace(art, k, tol, round, top, lit) {
  const { data, words, w, h } = layersOf(art, k, PX, top, lit), n = w * h, S = [0, 1, 2, 3].map(() => new Float32Array(n));
  for (let i = 0; i < n; i++) { const r = data[4 * i], g = data[4 * i + 1], b = data[4 * i + 2]; S[0][i] = Math.max(0, 255 - r - g - b); S[1][i] = r; S[2][i] = g; S[3][i] = b; }
  for (const { c, d } of words) S[4 + c] = Float32Array.from({ length: n }, (_, i) => d[4 * i]);
  const inks = words.map((q) => 4 + q.c);
  // softer: edges that were drawn pixel by pixel lose their steps, needles their tips. Each round adds half a pixel squared.
  const tmp = new Float32Array(n), rounds = Math.max(1, Math.round(2 * (round * PX) ** 2));
  for (const a of S) if (a) for (let q = 0; q < rounds; q++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; tmp[i] = (a[x ? i - 1 : i] + 2 * a[i] + a[x < w - 1 ? i + 1 : i]) / 4; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; a[i] = (tmp[y ? i - w : i] + 2 * tmp[i] + tmp[y < h - 1 ? i + w : i]) / 4; }
  }
  const L = new Uint8Array(n), letters = (i) => { let t = 0; for (const q of inks) t += S[q][i]; return t; };
  // how much more a than b is at pixel i; for a letter only counts how much of the pixel letters cover
  const more = (a, b, i) => (a >= 4 === b >= 4 ? S[a][i] - S[b][i] : (2 * letters(i) - 255) * (a >= 4 ? 1 : -1));
  let one = true;
  for (let i = 0; i < n; i++) { let c = 0; if (letters(i) > 127.5) { c = inks[0]; for (const q of inks) if (S[q][i] > S[c][i]) c = q; } else for (let q = 1; q < 4; q++) if (S[q][i] > S[c][i]) c = q; L[i] = c; if (c !== L[0]) one = false; }
  if (one) return { one: L[0] };
  // rows 0 and h + 1 repeat the first and last row 1 mm outside the front, so that outlines run straight across its edge
  const H = h + 2, row = (y) => Math.min(h - 1, Math.max(0, y - 1)) * w;
  const V = (y) => (y === 0 ? -1 : y === H - 1 ? top - FLAT_V0 + 1 : (y - 0.5) / PX), U = (x) => (x + 0.5 - w / 2) / PX;
  const pts = [], links = [], node = new Map(), mid = midOf(k), T = (u, v) => { const p = toBed(k, mid + u, v); p[1] -= Y0; return p; };
  const newNode = (x, y) => { const x0 = Math.floor(x), y0 = Math.floor(y); pts.push(T(U(x0) + (x - x0) / PX, V(y0) + (y - y0) * ((V(y0 + 1) || 0) - V(y0) || 0))); links.push([]); return pts.length - 1; };
  const cross = (x, y, down) => {
    const key = 2 * (y * w + x) + (down ? 1 : 0);
    let q = node.get(key);
    if (q === undefined) {
      const i = row(y) + x, j = down ? row(y + 1) + x : i + 1, a = L[i], b = L[j], p = more(a, b, i), r = more(b, a, j), t = p + r > 0 ? Math.min(0.99, Math.max(0.01, p / (p + r))) : 0.5;
      q = down ? newNode(x, y + t) : newNode(x + t, y);
      node.set(key, q);
    }
    return q;
  };
  const join = (a, b) => { links[a].push(b); links[b].push(a); };
  for (let y = 0; y < H - 1; y++) for (let x = 0, r = row(y), s = row(y + 1); x < w - 1; x++) {
    const a = L[r + x], b = L[r + x + 1], c = L[s + x + 1], d = L[s + x];
    if (a === b && b === c && c === d) continue;
    const e = [];
    if (a !== b) e.push(cross(x, y, false));
    if (b !== c) e.push(cross(x + 1, y, true));
    if (c !== d) e.push(cross(x, y + 1, false));
    if (d !== a) e.push(cross(x, y, true));
    if (e.length === 2) join(e[0], e[1]);
    else if (e.length === 4 && a === c && b === d) {
      let q = 0;
      for (const i of [r + x, r + x + 1, s + x, s + x + 1]) q += more(a, b, i);
      if (q > 0) { join(e[0], e[1]); join(e[2], e[3]); } else { join(e[1], e[2]); join(e[3], e[0]); }
    } else {
      const m = pts.length;
      pts.push([0, 1].map((i) => e.reduce((t, j) => t + pts[j][i], 0) / e.length)); links.push([]);
      for (const j of e) join(j, m);
    }
  }
  // from crossing to crossing
  const chains = [], used = new Set(), id = (a, b) => (a < b ? a * pts.length + b : b * pts.length + a);
  const follow = (a, b) => {
    const c = [a, b];
    used.add(id(a, b));
    while (links[b].length === 2 && b !== c[0]) { const n = links[b][0] === a ? links[b][1] : links[b][0]; a = b; b = n; if (used.has(id(a, b))) break; used.add(id(a, b)); c.push(b); }
    chains.push(c);
  };
  for (let i = 0; i < pts.length; i++) if (links[i].length !== 2) for (const j of links[i]) if (!used.has(id(i, j))) follow(i, j);
  for (let i = 0; i < pts.length; i++) for (const j of links[i]) if (!used.has(id(i, j))) follow(i, j);
  const lines = [];
  for (const c of chains) {
    const p = c.map((i) => pts[i]);
    if (c[0] !== c.at(-1)) { lines.push(simple(p, tol)); continue; }
    let far = 0, best = -1;          // a ring: start at a corner, cut at the farthest point
    p.forEach((q, i) => { const d = (q[0] - p[0][0]) ** 2 + (q[1] - p[0][1]) ** 2; if (d > best) (best = d), (far = i); });
    if (best < 0.04) continue;       // a speck
    const o = [...p.slice(far, -1), ...p.slice(0, far + 1)];
    let mid = 0; best = -1;
    o.forEach((q, i) => { const d = (q[0] - o[0][0]) ** 2 + (q[1] - o[0][1]) ** 2; if (d > best) (best = d), (mid = i); });
    lines.push([...simple(o.slice(0, mid + 1), tol), ...simple(o.slice(mid), tol).slice(1)]);
  }
  const colorAt = (x, y) => {
    const { u, v } = fromBed(k, x, y + Y0), i = Math.min(w - 1, Math.max(0, Math.floor((u - mid) * PX + w / 2))), j = Math.min(h - 1, Math.max(0, Math.floor(v * PX)));
    return L[j * w + i];
  };
  return { lines, colorAt };
}
// fewer points, never more than tol away
function simple(p, tol) {
  const keep = new Uint8Array(p.length), todo = [[0, p.length - 1]];
  keep[0] = keep[p.length - 1] = 1;
  while (todo.length) {
    const [a, b] = todo.pop(), [ax, ay] = p[a], dx = p[b][0] - ax, dy = p[b][1] - ay, l = Math.hypot(dx, dy);
    let far = -1, best = tol;
    for (let i = a + 1; i < b; i++) { const d = l > 1e-9 ? Math.abs((p[i][0] - ax) * dy - (p[i][1] - ay) * dx) / l : Math.hypot(p[i][0] - ax, p[i][1] - ay); if (d > best) (best = d), (far = i); }
    if (far > 0) { keep[far] = 1; todo.push([a, far], [far, b]); }
  }
  return p.filter((_, i) => keep[i]);
}

// --- 3: the front of a part, prepared once
const fronts = new WeakMap();
function frontOf(mesh) {
  if (fronts.has(mesh)) return fronts.get(mesh);
  const { pos, tri } = mesh, flat = [], rest = [], next = new Map(), sides = new Set();
  for (let t = 0; t < tri.length; t += 3) {
    const v = [tri[t], tri[t + 1], tri[t + 2]], on = v.every((i) => pos[3 * i + 2] < 0.004);
    (on ? flat : rest).push(v);
    if (on) for (let i = 0; i < 3; i++) sides.add(v[i] + "," + v[(i + 1) % 3]);
  }
  for (const s of sides) { const [a, b] = s.split(",").map(Number); if (!sides.has(b + "," + a)) next.set(a, b); }
  const loop = [next.keys().next().value];
  while (next.get(loop.at(-1)) !== loop[0]) { loop.push(next.get(loop.at(-1))); if (loop.length > next.size) throw new Error("front is not one area"); }
  if (loop.length !== next.size) throw new Error("front is not one area");
  const at = loop.map((i) => [Math.round(pos[3 * i] * GRID), Math.round((pos[3 * i + 1] - Y0) * GRID)]);
  let area = 0;
  at.forEach(([x, y], i) => { const [X, Y] = at[(i + 1) % at.length]; area += x * Y - X * y; });
  const f = { flat, rest, loop, at, turn: area < 0 };
  fronts.set(mesh, f);
  return f;
}

// top: how far out the art goes on this mesh (the front of the WLED ring is in two pieces); touches(x, y): is this point on the
// edge to the other piece? Art narrower than a line may go on there, so it stays. lit: cut out the backlit letters instead.
// mesh: the part; slot: filament number of each ink. Returns the new mesh and one color code per triangle.
export function cutPart(mesh, art, k, slot, fine = false, { top = artTop(), touches = null, lit = false } = {}) {
  for (const t of TRIES) try { return cut(mesh, art, k, slot, ...t, fine ? THIN / 2 : THIN, top, touches, lit); } catch (e) { if (t === TRIES.at(-1)) throw e; }
}
function cut(mesh, art, k, slot, tol, move, thin, top, touches, lit) {
  const t = trace(art, k, tol, (thin / THIN) * ROUND, top, lit), f = frontOf(mesh), paint = (c) => leaf(slot[c & 3]);
  if (t.one !== undefined) {
    const tri = [...f.rest, ...f.flat].flat();
    return { mesh: { pos: mesh.pos, tri }, codes: [...f.rest.map(() => ""), ...f.flat.map(() => paint(t.one))] };
  }
  const n = f.at.length, M = new Mesh2(2e6), corner = f.at.map(([x, y]) => M.add(x, y)), onSide = f.at.map(() => []);
  const inside = ([x, y]) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const [ax, ay] = f.at[i], [bx, by] = f.at[j]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c; } return c; };
  // where a line crosses the edge of the front
  const edge = (p, q) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const [ax, ay] = f.at[i], [bx, by] = f.at[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], ex = bx - ax, ey = by - ay, d = dx * ey - dy * ex;
      if (!d) continue;
      const s = ((ax - p[0]) * ey - (ay - p[1]) * ex) / d, u = ((ax - p[0]) * dy - (ay - p[1]) * dx) / d;
      if (s < 0 || s > 1 || u < 0 || u > 1) continue;
      const l = Math.hypot(ex, ey), near = (tol ? 0.01 : 0.0003) * GRID; // close to a corner: use the corner
      let v;
      if (u * l < near) v = corner[i];
      else if ((1 - u) * l < near) v = corner[(i + 1) % n];
      else { const had = onSide[i].find((o) => Math.abs(o.u - u) * l < near); if (had) v = had.v; else { v = M.add(Math.round(ax + u * ex), Math.round(ay + u * ey)); onSide[i].push({ u, v }); } }
      out.push([s, v]);
    }
    return out.sort((a, b) => a[0] - b[0]).map((o) => o[1]);
  };
  const fixed = [];
  for (const l of t.lines) {
    const p = l.map(([x, y]) => [Math.round((x + move) * GRID), Math.round((y + move) * GRID)]);
    let on = inside(p[0]), last = on ? M.add(...p[0]) : -1;
    for (let i = 1; i < p.length; i++) {
      for (const v of edge(p[i - 1], p[i])) { if (on) fixed.push([last, v]); last = v; on = !on; }
      const now = inside(p[i]);
      if (now) { const v = M.add(...p[i]); if (on) fixed.push([last, v]); last = v; }
      on = now;
    }
  }
  f.at.forEach((_, i) => { let a = corner[i]; for (const { v } of onSide[i].sort((p, q) => p.u - q.u)) { fixed.push([a, v]); a = v; } fixed.push([a, corner[(i + 1) % n]]); });
  for (const [a, b] of fixed) M.line(a, b);

  // areas between the lines, and the color of each
  const N = M.tri.length / 3, area = new Int32Array(N).fill(-1), areas = [];
  for (let s = 0; s < N; s++) {
    if (area[s] >= 0) continue;
    const a = { size: 0, round: 0, votes: [0, 0, 0, 0, 0, 0, 0, 0], out: false, by: new Map() }, todo = [s];
    area[s] = areas.length;
    while (todo.length) {
      const q = todo.pop(), v = [0, 1, 2].map((i) => M.tri[3 * q + i]);
      if (v.some((i) => i < 3)) a.out = true;
      const [x, y] = [v.map((i) => M.x[i]), v.map((i) => M.y[i])], z = ((x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])) / 2 / GRID ** 2;
      a.size += z;
      if (!a.out) a.votes[t.colorAt((x[0] + x[1] + x[2]) / 3 / GRID, (y[0] + y[1] + y[2]) / 3 / GRID)] += z;
      for (let i = 0; i < 3; i++) {
        const g = M.near[3 * q + i];
        if (M.fixed[3 * q + i]) { a.round += Math.hypot(x[i] - x[(i + 1) % 3], y[i] - y[(i + 1) % 3]) / GRID; if (touches && touches(x[i] / GRID, y[i] / GRID + Y0) && touches(x[(i + 1) % 3] / GRID, y[(i + 1) % 3] / GRID + Y0)) a.goesOn = true; continue; }
        if (g < 0) continue;
        const o = Math.floor(g / 3);
        if (area[o] < 0) { area[o] = area[s]; todo.push(o); }
      }
    }
    a.color = a.votes.indexOf(Math.max(...a.votes));
    areas.push(a);
  }
  for (let q = 0; q < N; q++) for (let i = 0; i < 3; i++) if (M.fixed[3 * q + i] && M.near[3 * q + i] >= 0) {
    const a = areas[area[q]], o = area[Math.floor(M.near[3 * q + i] / 3)], j = 3 * q + (i + 1) % 3;
    if (o !== area[q] && !areas[o].out) a.by.set(o, (a.by.get(o) || 0) + Math.hypot(M.x[M.tri[3 * q + i]] - M.x[M.tri[j]], M.y[M.tri[3 * q + i]] - M.y[M.tri[j]]));
  }
  for (const a of areas.filter((a) => !a.out).sort((p, q) => p.size - q.size)) if ((2 * a.size) / a.round < thin && a.by.size && !a.goesOn) {
    const by = [...a.by].map(([o, l]) => [areas[o].color, l]), art = by.filter(([c]) => c < 4);
    a.color = (art.length ? art : by).sort((p, q) => q[1] - p[1])[0][0];
  }

  // back to a part: old points keep their number, new ones follow
  const pos = Array.from(mesh.pos), name = new Map(corner.map((v, i) => [v, f.loop[i]])), nr = (v) => { if (!name.has(v)) { name.set(v, pos.length / 3); pos.push(M.x[v] / GRID, M.y[v] / GRID + Y0, 0); } return name.get(v); };
  const tri = [], codes = [];
  // triangles beside the front get the same new points on their side
  const cuts = new Map();
  onSide.forEach((l, i) => { if (l.length) { const a = f.loop[i], b = f.loop[(i + 1) % n], v = l.map((o) => nr(o.v)); cuts.set(a + "," + b, v); cuts.set(b + "," + a, [...v].reverse()); } });
  const put = (a, b, c) => {
    for (const [p, q, r] of [[a, b, c], [b, c, a], [c, a, b]]) { const l = cuts.get(p + "," + q); if (l) { [...l, q].reduce((s, e) => (put(s, e, r), e), p); return; } }
    tri.push(a, b, c); codes.push("");
  };
  for (const [a, b, c] of f.rest) put(a, b, c);
  for (let q = 0; q < N; q++) {
    const a = areas[area[q]];
    if (a.out) continue;
    const [x, y, z] = [0, 1, 2].map((i) => nr(M.tri[3 * q + i]));
    f.turn ? tri.push(x, z, y) : tri.push(x, y, z);
    codes.push(paint(a.color));
  }
  return { mesh: { pos, tri }, codes };
}

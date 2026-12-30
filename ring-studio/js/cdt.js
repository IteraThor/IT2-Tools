// Triangles for a flat area with fixed lines in it (constrained Delaunay). Points are whole numbers, so that
// every left/right test is exact. add() all points first, then line(); after that read tri, near and fixed.
// Triangle t: corners tri[3t..3t+2], counterclockwise; side i runs from corner i to corner i + 1;
// near[3t+i] = the same side in the neighbor, -1 = none; fixed[3t+i] = 1 on a line.
export class Mesh2 {
  constructor(size) {
    const s = size * 8;
    this.x = [-s, s, 0]; this.y = [-s, -s, s];
    this.tri = [0, 1, 2]; this.near = [-1, -1, -1]; this.fixed = [0, 0, 0];
    this.of = [0, 0, 0];             // one triangle of each point
    this.last = 0;
  }
  side(a, b, px, py) { const { x, y } = this; return (x[b] - x[a]) * (py - y[a]) - (y[b] - y[a]) * (px - x[a]); }
  link(h, g) { this.near[h] = g; if (g >= 0) this.near[g] = h; }
  set(t, a, b, c) { const T = this.tri; T[3 * t] = a; T[3 * t + 1] = b; T[3 * t + 2] = c; this.of[a] = this.of[b] = this.of[c] = t; }
  add(px, py) {
    const { tri: T, near: N } = this;
    let t = this.last, from = -1;
    for (let guard = 0; ; guard++) {
      if (guard > 1e6) throw new Error("lost point");
      let go = -1;
      const k = guard % 3;           // start at another side each time: no walking in circles
      for (let q = 0; q < 3; q++) { const i = (q + k) % 3, h = 3 * t + i; if (N[h] !== from && this.side(T[h], T[3 * t + (i + 1) % 3], px, py) < 0) { go = h; break; } }
      if (go < 0) break;
      from = go; t = Math.floor(N[go] / 3);
    }
    const a = T[3 * t], b = T[3 * t + 1], c = T[3 * t + 2], { x, y } = this;
    for (const v of [a, b, c]) if (x[v] === px && y[v] === py) return v;
    const p = x.length;
    x.push(px); y.push(py); this.of.push(t);
    const on = [0, 1, 2].find((i) => this.side(T[3 * t + i], T[3 * t + (i + 1) % 3], px, py) === 0);
    const check = [];
    if (on === undefined) {
      const [n0, n1, n2] = [N[3 * t], N[3 * t + 1], N[3 * t + 2]], u = T.length / 3, w = u + 1;
      T.push(0, 0, 0, 0, 0, 0); N.push(-1, -1, -1, -1, -1, -1); this.fixed.push(0, 0, 0, 0, 0, 0);
      this.set(t, a, b, p); this.set(u, b, c, p); this.set(w, c, a, p);
      this.link(3 * t, n0); this.link(3 * u, n1); this.link(3 * w, n2);
      this.link(3 * t + 1, 3 * u + 2); this.link(3 * u + 1, 3 * w + 2); this.link(3 * w + 1, 3 * t + 2);
      check.push(3 * t, 3 * u, 3 * w);
    } else {
      // on a side: both triangles there are cut in two
      const h = 3 * t + on, g = N[h], s = Math.floor(g / 3), A = T[h], B = T[3 * t + (on + 1) % 3], C = T[3 * t + (on + 2) % 3], D = T[3 * s + ((g % 3) + 2) % 3];
      const nBC = N[3 * t + (on + 1) % 3], nCA = N[3 * t + (on + 2) % 3], nAD = N[3 * s + ((g % 3) + 1) % 3], nDB = N[3 * s + ((g % 3) + 2) % 3], u = T.length / 3, w = u + 1;
      T.push(0, 0, 0, 0, 0, 0); N.push(-1, -1, -1, -1, -1, -1); this.fixed.push(0, 0, 0, 0, 0, 0);
      this.set(t, C, A, p); this.set(u, B, C, p); this.set(s, A, D, p); this.set(w, D, B, p);
      this.link(3 * t, nCA); this.link(3 * u, nBC); this.link(3 * s, nAD); this.link(3 * w, nDB);
      this.link(3 * t + 1, 3 * s + 2); this.link(3 * s + 1, 3 * w + 2); this.link(3 * w + 1, 3 * u + 2); this.link(3 * u + 1, 3 * t + 2);
      check.push(3 * t, 3 * u, 3 * s, 3 * w);
    }
    while (check.length) {
      const h = check.pop(), g = N[h];
      if (g < 0) continue;
      const s = Math.floor(g / 3), d = T[3 * s + ((g % 3) + 2) % 3], q = Math.floor(h / 3);
      if (!this.inCircle(T[3 * q], T[3 * q + 1], T[3 * q + 2], d)) continue;
      const [e, f] = this.flip(h);
      check.push(e, f);
    }
    this.last = this.of[p];
    return p;
  }
  inCircle(a, b, c, d) {
    const { x, y } = this, ax = x[a] - x[d], ay = y[a] - y[d], bx = x[b] - x[d], by = y[b] - y[d], cx = x[c] - x[d], cy = y[c] - y[d];
    return (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay) > 0;
  }
  // turn the side h of its two triangles; returns the two sides across from the point that was across from h
  flip(h) {
    const { tri: T, near: N, fixed: F } = this, g = N[h], t = Math.floor(h / 3), s = Math.floor(g / 3), i = h % 3, j = g % 3;
    const a = T[h], b = T[3 * t + (i + 1) % 3], p = T[3 * t + (i + 2) % 3], d = T[3 * s + (j + 2) % 3];
    const hb = 3 * t + (i + 1) % 3, hp = 3 * t + (i + 2) % 3, ga = 3 * s + (j + 1) % 3, gd = 3 * s + (j + 2) % 3;
    const [nbp, npa, nad, ndb] = [N[hb], N[hp], N[ga], N[gd]], [fbp, fpa, fad, fdb] = [F[hb], F[hp], F[ga], F[gd]];
    this.set(t, a, d, p); this.set(s, d, b, p);
    this.link(3 * t, nad); this.link(3 * t + 1, 3 * s + 2); this.link(3 * t + 2, npa); this.link(3 * s, ndb); this.link(3 * s + 1, nbp);
    F[3 * t] = fad; F[3 * t + 1] = 0; F[3 * t + 2] = fpa; F[3 * s] = fdb; F[3 * s + 1] = fbp; F[3 * s + 2] = 0;
    return [3 * t, 3 * s];
  }
  // side from a to b, or -1
  find(a, b) {
    const { tri: T, near: N } = this, start = this.of[a];
    for (const back of [false, true]) {
      let t = start;
      do {
        const i = T[3 * t] === a ? 0 : T[3 * t + 1] === a ? 1 : 2;
        if (T[3 * t + (i + 1) % 3] === b) return 3 * t + i;
        const g = N[back ? 3 * t + i : 3 * t + (i + 2) % 3];
        if (T[3 * t + (i + 2) % 3] === b) return 3 * t + (i + 2) % 3;
        if (g < 0) break;
        t = Math.floor(g / 3);
      } while (t !== start);
    }
    return -1;
  }
  line(a, b) {
    if (a === b) return;
    const { tri: T, near: N, fixed: F, x, y } = this, mark = (h) => { F[h] = 1; if (N[h] >= 0) F[N[h]] = 1; };
    let h = this.find(a, b);
    if (h >= 0) return mark(h);
    // the triangle at a that the line leaves through
    let t = this.of[a], side = -1;
    const S = (p, q, v) => this.side(p, q, x[v], y[v]), start = t;
    do {
      const i = T[3 * t] === a ? 0 : T[3 * t + 1] === a ? 1 : 2, p = T[3 * t + (i + 1) % 3], q = T[3 * t + (i + 2) % 3], sp = S(a, b, p), sq = S(a, b, q);
      const ahead = (v) => (x[v] - x[a]) * (x[b] - x[a]) + (y[v] - y[a]) * (y[b] - y[a]) > 0;
      for (const [v, s] of [[p, sp], [q, sq]]) if (s === 0 && ahead(v)) { this.line(a, v); return this.line(v, b); }
      if (sp < 0 && sq > 0) { side = 3 * t + (i + 1) % 3; break; }
      t = Math.floor(N[3 * t + (i + 2) % 3] / 3);
    } while (t !== start && t >= 0);
    if (side < 0) throw new Error("no way out");
    const cross = [];                // the sides in the way, as pairs of points
    for (;;) {
      if (F[side]) throw new Error("lines cross");
      cross.push([T[side], T[3 * Math.floor(side / 3) + (side + 1) % 3]]);
      const g = N[side], s = Math.floor(g / 3), v = T[3 * s + ((g % 3) + 2) % 3];
      if (v === b) break;
      const o = S(a, b, v);
      if (o === 0) { this.line(a, v); return this.line(v, b); }
      side = o > 0 ? 3 * s + ((g % 3) + 1) % 3 : 3 * s + ((g % 3) + 2) % 3;
    }
    for (let guard = 0; cross.length; guard++) {
      if (guard > 1e5) throw new Error("line does not fit");
      const [p, q] = cross.shift();
      h = this.find(p, q);
      const g = N[h], u = Math.floor(h / 3), s = Math.floor(g / 3), c = T[3 * u + ((h % 3) + 2) % 3], d = T[3 * s + ((g % 3) + 2) % 3];
      if (S(c, d, T[h]) * S(c, d, T[g]) >= 0 ) { cross.push([p, q]); continue; } // not convex yet
      this.flip(h);
      if (c !== a && c !== b && d !== a && d !== b && S(a, b, c) * S(a, b, d) < 0) cross.push([c, d]);
    }
    mark(this.find(a, b));
  }
}

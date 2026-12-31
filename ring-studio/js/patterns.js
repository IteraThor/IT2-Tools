// Patterns that run once around the ring. Units are mm on the unrolled front: u clockwise from
// 12 o'clock, v from the inner to the outer edge of the flat, 16.5 mm wide. All of them close at 12 o'clock.
//
// draw(g): g.c = canvas context (already in mm), g.u0..g.u1 = the piece to draw, g.v0..g.v1 = the band,
// g.W its width, g.L once around, g.at(h) = where h o'clock is, g.has(h) = is there anything at h o'clock, g.ink[0..3] the filaments (0 = the ring itself), g.z = size (1 = normal), g.s = length scale.
// Nothing is thinner than 0.8 mm, two lines of a 0.4 mm nozzle.

import { LEN } from "./ring.js";
import { beside } from "./layout.js";

const TAU = Math.PI * 2;
const BOARD = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

// same number for the same place, seed and use
const rnd = (g, i, salt = 0) => {
  let h = (Math.imul(i | 0, 374761393) + Math.imul(salt + 1, 668265263) + Math.imul(g.seed | 0, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
const mod = (a, n) => ((a % n) + n) % n;
// n equal tiles of about `len` mm around the ring; f(index 0..n-1, start in mm)
const around = (g, len, f, extra = 0, multiple = 1) => {
  const n = Math.max(multiple, Math.round(g.L / len / multiple) * multiple), p = g.L / n;
  for (let i = Math.floor((g.u0 - extra) / p); i * p < g.u1 + extra; i++) f(mod(i, n), i * p, p, n);
};
const fill = (g, ink, path) => {
  g.c.fillStyle = g.ink[ink];
  g.c.beginPath();
  path(g.c);
  g.c.fill();
  // a hair wider, so that neighbors of one color close up
  g.c.strokeStyle = g.ink[ink];
  g.c.lineWidth = 0.12;
  g.c.lineJoin = "round";
  g.c.stroke();
};
const poly = (c, pts) => {
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
};

// --- noise that repeats after once around
const lattice = (seed, per) => (x, y) => {
  let h = (Math.imul(mod(x, per), 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) / 4294967296) * TAU;
};
const noise = (seed, per) => {
  const l = lattice(seed, per), dot = (x, y, dx, dy) => { const a = l(x, y); return Math.cos(a) * dx + Math.sin(a) * dy; };
  return (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y), a = x - X, b = y - Y, s = a * a * a * (a * (a * 6 - 15) + 10), t = b * b * b * (b * (b * 6 - 15) + 10);
    const p = dot(X, Y, a, b), q = dot(X + 1, Y, a - 1, b), r = dot(X, Y + 1, a, b - 1), w = dot(X + 1, Y + 1, a - 1, b - 1);
    return (p + (q - p) * s + (r - p) * t + (p - q - r + w) * s * t) * 1.5;
  };
};
// f(u, v) on a grid all the way round, kept until pattern, size or seed change
const fields = new Map();
const STEP = 0.5;
function field(g, name, make) {
  const key = `${name}|${g.seed}|${g.s.toFixed(2)}|${g.W.toFixed(1)}|${g.L.toFixed(1)}`;
  let f = fields.get(key);
  if (!f) {
    const w = Math.round(g.L / STEP), h = Math.ceil(g.W / STEP) + 4, d = new Float32Array(w * h), fn = make();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = fn((x * g.L) / w, (y - 1) * STEP);
    f = { w, h, d };
    if (fields.size > 12) fields.delete(fields.keys().next().value);
    fields.set(key, f);
  }
  return f;
}
// paint pixel by pixel: label(value, u, v) returns an ink or -1
function raster(g, f, label) {
  const { canvas } = g.c, w = canvas.width, h = canvas.height, m = g.c.getTransform(), img = g.c.getImageData(0, 0, w, h), px = new Uint32Array(img.data.buffer);
  const col = g.ink.map((c) => { const n = parseInt(c.slice(1), 16); return (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; });
  const k = f.w / g.L, U = new Float64Array(w);
  for (let x = 0; x < w; x++) U[x] = (x + 0.5 - m.e) / m.a;
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5 - m.f) / m.d;
    if (v < g.v0 || v > g.v1) continue;
    const fy = (v - g.v0) / STEP + 1, y0 = Math.min(f.h - 2, Math.floor(fy)), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = mod(U[x] * k, f.w), x0 = Math.floor(fx), tx = fx - x0, x1 = x0 + 1 === f.w ? 0 : x0 + 1;
      const a = f.d[y0 * f.w + x0], b = f.d[y0 * f.w + x1], c = f.d[(y0 + 1) * f.w + x0], d = f.d[(y0 + 1) * f.w + x1];
      const val = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
      const o = label(val, U[x], v);
      if (o >= 0) px[y * w + x] = col[o];
    }
  }
  g.c.putImageData(img, 0, 0);
}
const fractal = (g, size, salt, oct = 2) => {
  const per = Math.max(3, Math.round(g.L / size)), ns = Array.from({ length: oct }, (_, i) => noise(g.seed * 31 + salt * 7 + i, per << i));
  return (u, v) => { let s = 0, a = 1; for (let i = 0; i < oct; i++) { s += a * ns[i]((u / g.L) * (per << i), (v / size) * (1 << i) + 3.7 * i + salt); a *= 0.5; } return s; };
};

// the 20 numbers of the board, each right behind its place: f(n, middle, start, end, is all of it there?)
const numbers = (g, f) => {
  const cut = (c) => Math.min(g.L, Math.max(0, g.at(c)));
  for (let n = 0; n < 20; n++) {
    const h = n * 0.6;
    let a = cut(h - 0.3), b = cut(h + 0.3), u = g.at(h);
    if (n === 0 && a > b) a -= g.L;
    if (b - a < 1) continue;
    if (n === 0 && !g.has(0)) continue;
    const p = cut(3.3) - cut(2.7);
    for (const o of [-g.L, 0, g.L]) if (b + o > g.u0 - 5 && a + o < g.u1 + 5) f(n, u + o, a + o, b + o, b - a > 0.8 * p);
  }
};
const list = {
  liquid: ["Liquid", (g) => {
    const f = field(g, "liquid", () => { const a = fractal(g, 90 * g.s, 1), b = fractal(g, 60 * g.s, 2, 1); return (u, v) => { const w = b(u, v) * 26 * g.s; return a(u + w, v * 1.15 + w * 0.6); }; });
    const seq = [0, 1, 0, 2, 1, 0, 3, 0, 1, 2];
    raster(g, f, (x) => seq[mod(Math.floor((x + 1.6) * 9), seq.length)]);
  }],
  segments: ["Segments", (g) => {
    const e = Math.min(5, g.W * 0.2);
    numbers(g, (i, u, a, b) => {
      const o = i % 2;
      if (o) fill(g, 1, (c) => c.rect(a, g.v0, b - a, g.W));
      fill(g, o ? 3 : 2, (c) => c.rect(a, g.v1 - e, b - a, e));
      fill(g, o ? 3 : 2, (c) => c.rect(a, g.v0, b - a, e));
    });
  }],
  numbers: ["Numbers", (g) => {
    const c = g.c, h = g.W * 0.62 * Math.min(1.35, Math.max(0.7, g.z * 1.1));
    numbers(g, (n, u, a, b, whole) => {
      if (b < g.L || g.has(0)) fill(g, n % 2 ? 2 : 3, (c) => { c.rect(b - 0.7, g.v0, 1.4, g.W); });
      if (!whole) return;
      c.save();
      c.translate(u, (g.v0 + g.v1) / 2);
      if (n > 5 && n < 15) c.rotate(Math.PI);
      c.scale(1, -1);
      c.font = `100px Anton`;
      const m = c.measureText(String(BOARD[n])), k = h / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
      c.scale(k, k);
      c.textAlign = "center";
      c.fillStyle = g.ink[1];
      c.fillText(String(BOARD[n]), 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
      c.restore();
    });
  }],
  braid: ["Braid", (g) => {
    const c = g.c, mid = (g.v0 + g.v1) / 2, A = g.W * 0.36;
    around(g, 92 * g.s, (i, u, p) => {
      // so wide that the dark edge of a strand just clears its neighbor where the order changes: no steps there
      const w = Math.min(g.W * 0.22, Math.max(1.6, 0.866 * A * Math.cos(Math.atan((TAU * A) / p)) - 1.05));
      const y = (k, t) => mid + A * Math.sin(TAU * (t + k / 3)), dep = (k, t) => Math.sin(2 * TAU * (t + k / 3)), N = 60;
      const part = (k, a, b) => { c.beginPath(); for (let q = 0; q <= 12; q++) { const t = a + ((b - a) * q) / 12; c.lineTo(u + t * p, y(k, t)); } c.stroke(); };
      c.lineJoin = "round";
      for (let q = 0; q < 6; q++) [0, 1, 2].sort((a, b) => dep(a, (q + 0.5) / 6) - dep(b, (q + 0.5) / 6)).forEach((k) => {
        const a = q / 6 - 0.006, b = (q + 1) / 6 + 0.006;
        c.lineCap = "butt";
        c.strokeStyle = g.ink[0]; c.lineWidth = w + 2; part(k, a, b);
        c.strokeStyle = g.ink[k + 1]; c.lineWidth = w; part(k, a - 0.003, b + 0.003);
      });
    }, 10);
  }],
  pixels: ["Pixels", (g) => {
    const rows = Math.round(6 / g.z), t = g.W / rows, wave = 3 + Math.floor(rnd(g, 1, 9) * 3), B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    around(g, t, (i, u, p, n) => {
      for (let r = 0; r < rows; r++) {
        const x = (0.5 + 0.5 * Math.sin((i / n) * TAU * wave + rnd(g, 0, 3) * 6)) * 3 + (r / rows - 0.5) * 0.9, d = (B[(i % 4) + 4 * (r % 4)] + 0.5) / 16, ink = Math.min(3, Math.max(0, Math.floor(x + d)));
        if (ink) fill(g, ink, (c) => c.rect(u - 0.03, g.v0 + r * t - 0.03, p + 0.06, t + 0.06));
      }
    }, 0, 4);
  }],
  cracks: ["Cracks", (g) => {
    const f = field(g, "cracks", () => {
      const s = 25 * g.s, n = Math.round(g.L / s), p = g.L / n, wob = fractal(g, 22 * g.s, 3, 2);
      return (u, v) => {
        const w = wob(u, v) * 7, x = (u + w) / p, y = (v + w * 0.7) / p, X = Math.floor(x), Y = Math.floor(y);
        let a = 9, b = 9;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = mod(X + i, n) * 31 + (Y + j) * 7, d = Math.hypot(X + i + rnd(g, q, 1) - x, Y + j + rnd(g, q, 2) - y); if (d < a) (b = a), (a = d); else if (d < b) b = d; }
        return (b - a) * p;
      };
    });
    const w = noise(g.seed + 5, 90);
    raster(g, f, (x, u, v) => (x < 1.5 + 1.5 * Math.max(0, w((u / g.L) * 90, v / 25)) ? 1 : -1));
  }],
};

// --- Calm designs, like the printing on a dartboard surround: a mostly plain ring, thin lines, small shapes
// and a few words. Lines stop in front of words (g.gaps: [middle, half width, item]).
// Made for arms at 1, 5 and 9 o'clock, so words sit at 12, 2, 4, 6, 8 and 10; for other layouts js/seats.js moves them.
const hour = (g, h) => (g.L * h) / 12;      // as a length; the place is g.at(h)
const from = (g, u, m) => mod(u - m + g.L / 2, g.L) - g.L / 2; // signed distance around the ring
const free = (g, u, pad) => g.gaps.every(([m, w]) => Math.abs(from(g, u, m)) > w + pad);
// pieces of the ring between the words
function open(g, pad, f) {
  const cuts = g.gaps.map(([m, w]) => [mod(m, g.L), w + pad]).sort((a, b) => a[0] - b[0]);
  if (!cuts.length) return f(g.u0 - 5, g.u1 + 5);
  cuts.forEach(([m, w], i) => {
    const next = cuts[i + 1] || [cuts[0][0] + g.L, cuts[0][1]], a = m + w, b = next[0] - next[1];
    if (b - a > 4) for (const o of [-g.L, 0, g.L]) if (b + o > g.u0 - 5 && a + o < g.u1 + 5) f(a + o, b + o);
  });
}
const line = (g, ink, v, w, a, b) => fill(g, ink, (c) => c.rect(a, v - w / 2, b - a, w));
// a bar over the full height, leaning by `lean`
const bar = (g, ink, u, w, lean, v0 = g.v0, v1 = g.v1) => fill(g, ink, (c) => poly(c, [[u - w / 2 - lean / 2, v0], [u + w / 2 - lean / 2, v0], [u + w / 2 + lean / 2, v1], [u - w / 2 + lean / 2, v1]]));
const near = (g, f) => { for (const o of [-g.L, 0, g.L]) f(o); };
const thin = (g, w) => Math.max(0.8, w * g.z);
const mid = (g) => (g.v0 + g.v1) / 2;

const BLACK = "#151515", WHITE = "#F8F8F6", RED = "#D8262C", GRAPHITE = "#3C3E42", GOLD = "#E4B45A";
// a cherry blossom: five notched petals, 0.7 mm or more between them
const blossom = (g, x, y, r, turn, ink, heart) => {
  const c = g.c;
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.fillStyle = g.ink[0];
  c.beginPath(); c.arc(0, 0, r * 0.8, 0, TAU); c.fill();
  const petal = (c) => { c.moveTo(0, 0.27 * r); c.bezierCurveTo(-0.2 * r, 0.36 * r, -0.44 * r, 0.62 * r, -0.29 * r, 0.9 * r); c.quadraticCurveTo(-0.2 * r, 1.03 * r, -0.12 * r, 1.03 * r); c.lineTo(0, 0.86 * r); c.lineTo(0.12 * r, 1.03 * r); c.quadraticCurveTo(0.2 * r, 1.03 * r, 0.29 * r, 0.9 * r); c.bezierCurveTo(0.44 * r, 0.62 * r, 0.2 * r, 0.36 * r, 0, 0.27 * r); c.closePath(); };
  for (const back of [true, false]) for (let q = 0; q < 5; q++) {
    if (back) { c.strokeStyle = g.ink[0]; c.lineWidth = 1.7; c.lineJoin = "round"; c.beginPath(); petal(c); c.stroke(); } else fill(g, ink, petal);
    c.rotate(TAU / 5);
  }
  fill(g, heart, (c) => c.arc(0, 0, Math.max(0.55, 0.13 * r), 0, TAU));
  c.restore();
};
const calm = {
  pro: ["Twin", (g) => {
    const w = thin(g, 1);
    open(g, 5, (a, b) => { for (const s of [-1, 1]) line(g, 1, mid(g) + s * (w / 2 + 0.6), w, a, b); });
  }, [BLACK, RED, WHITE, GRAPHITE], [["IT2", "Righteous", 0, 10.5, 2], ["TREBLE", "Righteous", 2, 5, 2], ["DOUBLE", "Righteous", 4, 5, 2], ["GAME ON", "Righteous", 6, 10.5, 2], ["BULL", "Righteous", 8, 5, 2], ["180", "Righteous", 10, 5, 2]]],
  label: ["Label", (g) => {
    open(g, 9, (a, b) => line(g, 1, mid(g), thin(g, 0.9), a, b));
    // words in the color of the ring stand in a solid plate
    for (const [m, w, it] of g.gaps) if (it.color === 0) near(g, (o) => bar(g, 1, m + o, 2 * w + 7, 0, mid(g) - it.size / 2 - 2, mid(g) + it.size / 2 + 2));
  }, [BLACK, GOLD, WHITE, GRAPHITE], [["IT2 2027", "Righteous", 0, 7, 0], ["180", "Righteous", 4, 7, 1], ["180", "Righteous", 8, 7, 1]]],
  slash: ["Slash", (g) => {
    const seats = g.gaps.length ? g.gaps : [[0, 6], [g.L / 2, 6]];
    for (const [m, w] of seats) near(g, (o) => {
      const turn = Math.abs(from(g, m, 0)) > g.L / 4 ? -1 : 1;
      for (const s of [-1, 1]) [1, 2, 3].forEach((ink, i) => bar(g, ink, m + o + s * (w + 7 + i * 5.2 * g.z), 3 * g.z, 6 * turn, mid(g) - 5.2, mid(g) + 5.2));
    });
  }, [BLACK, RED, WHITE, "#7C7F84"], [["IT2", "Russo One", 0, 10, 2], ["GAME ON", "Russo One", 6, 10, 2]]],
  sakura: ["Sakura", (g) => {
    // a branch grows up each side; blossoms sit on it, petals blow off its tip
    const half = g.L / 2, z = g.z, r0 = Math.max(4.2, 6.3 * z);
    for (const side of [1, -1]) near(g, (o) => {
      const U = (d) => o + half - side * d, a = hour(g, 1.35), len = hour(g, 5) - a, salt = side > 0 ? 0 : 500, ph = rnd(g, salt, 1) * TAU;
      const at = (t) => [U(a * 0.55 + t * len), mid(g) + 3.6 * Math.sin(t * len / (17 * Math.max(0.8, z)) + ph)], wide = (t) => Math.max(0.9, 2.3 - 1.4 * t);
      const limb = (f, w, n) => fill(g, 3, (c) => { const l = [], m = []; for (let i = 0; i <= n; i++) { const t = i / n, [x, y] = f(t), [X, Y] = f(t + 0.001), d = Math.hypot(X - x, Y - y) || 1, k = w(t) / 2; l.push([x - ((Y - y) / d) * k, y + ((X - x) / d) * k]); m.push([x + ((Y - y) / d) * k, y - ((X - x) / d) * k]); } poly(c, [...l, ...m.reverse()]); });
      const lo = Math.min(at(0)[0], at(1)[0]), hi = Math.max(at(0)[0], at(1)[0]);
      if (hi + 90 < g.u0 || lo - 90 > g.u1) return;
      limb(at, wide, 160);
      for (const [m, w] of g.gaps) near(g, (q) => fill(g, 0, (c) => c.rect(m + q - w - 5, g.v0, 2 * w + 10, g.W))); // the branch stops in front of words
      const n = Math.round(len / (23 * z)), flowers = [];
      for (let i = 0; i < n; i++) {
        const t = (i + 0.3 + 0.4 * rnd(g, salt + i, 2)) / n, [x, y] = at(t), up = y > mid(g) ? -1 : 1, k = free(g, x, 16) ? rnd(g, salt + i, 3) : 0, r = r0 * (0.72 + 0.34 * rnd(g, salt + i, 4));
        if (k < 0.45) flowers.push([x, y + up * r * 0.35, r, i]);
        else {                       // a twig with a blossom or a bud
          const l = (9 + 4 * rnd(g, salt + i, 5)) * Math.max(0.8, z), h = up * (4 + 2.4 * rnd(g, salt + i, 6)), X = (q) => x - side * l * q, Y = (q) => y + h * Math.sin((q * Math.PI) / 2);
          limb((q) => [X(q), Y(q)], () => 0.9, 14);
          if (k < 0.8) flowers.push([X(1), Y(1), r * 0.85, i]);
          else fill(g, 1, (c) => c.ellipse(X(1.06), Y(1), 1.7, 1.2, 0, 0, TAU));
        }
      }
      const drawn = [];
      for (const [x, y, r, i] of flowers) {
        if (!free(g, x, r + 2) || drawn.some(([a, b, q]) => Math.hypot(a - x, b - y) < q + r + 0.8)) continue;
        drawn.push([x, y, r]);
        blossom(g, x, y, Math.max(3.9, r), rnd(g, salt + i, 7) * TAU, 1, 2);
      }
      const tip = at(1)[0];
      for (let i = 0; i < 9; i++) {
        const x = tip - side * (7 + i * 10 + 5 * rnd(g, salt + i, 8)), y = g.v0 + 2.5 + (g.W - 5) * rnd(g, salt + i, 9), k = Math.max(0.8, z);
        if (!free(g, x, 5)) continue;
        g.c.save();
        g.c.translate(x, y);
        g.c.rotate(rnd(g, salt + i, 10) * TAU);
        fill(g, 1, (c) => { c.moveTo(0, -1.9 * k); c.bezierCurveTo(-1.7 * k, -0.7 * k, -1.3 * k, 1.2 * k, -0.6 * k, 1.8 * k); c.lineTo(0, 1.2 * k); c.lineTo(0.6 * k, 1.8 * k); c.bezierCurveTo(1.3 * k, 1.2 * k, 1.7 * k, -0.7 * k, 0, -1.9 * k); c.closePath(); });
        g.c.restore();
      }
    });
  }, ["#1A1618", "#F4A6C0", "#F8F4EE", "#7A5148"], [["IT2", "Righteous", 0, 10.5, 2], ["GAME ON", "Righteous", 6, 10.5, 2]]],
  seigaiha: ["Seigaiha", (g) => {
    // blue sea waves: rows of circles, each row covers the lower half of the one above
    const n = Math.round(g.L / (16.8 * g.z)), p = g.L / n, R = p / 2, rows = Math.ceil(g.W / (R / 2)) + 2;
    for (let r = rows; r >= 0; r--) around(g, p, (i, u) => {
      const x = u + (r % 2 ? R : 0), y = g.v0 - R + (r * R) / 2 + R * 0.08, k = i * 31 + r, ink = rnd(g, k, 1) > 0.94 ? 1 : 3, on = free(g, x, R + 1);
      (on ? [[1, ink], [0.85, 0], [0.67, ink], [0.51, 0], [0.33, ink]] : [[1, 0]]).forEach(([q, c]) => { g.c.fillStyle = g.ink[c]; g.c.beginPath(); g.c.arc(x, y, R * q, 0, TAU); g.c.fill(); });
    }, p * 2);
  }, ["#12233F", "#E0432F", "#F6F1E6", "#6C9CCB"], [["IT2", "Righteous", 0, 10.5, 2], ["180", "Righteous", 6, 10.5, 2]]],
  pin: ["Pinstripe", (g) => {
    const w = thin(g, 0.8), d = 2.3;
    open(g, 6, (a, b) => {
      line(g, 1, mid(g) - d, w, a, b);
      line(g, 1, mid(g) + d, w, a, b);
      const n = Math.max(1, Math.round((b - a) / 46)), p = (b - a) / n;
      for (let i = 0; i < n; i++) line(g, 1, mid(g), w, a + i * p + (i ? 1.6 : 0), a + (i + 1) * p - (i < n - 1 ? 1.6 : 0));
    });
  }, [BLACK, GOLD, WHITE, GRAPHITE], [["IT2", "Anton", 0, 11, 1], ["GAME ON", "Anton", 6, 9, 1]]],
  wings: ["Wings", (g) => {
    for (const h of [2, 4, 8, 10]) if (g.has(beside(g.layout, h))) near(g, (o) => {
      const m = g.at(beside(g.layout, h)) + o, up = h === 2 || h === 8 ? 1 : -1;
      let x = -34 * g.z;
      [15, 10, 6.5, 4, 2.4, 1.3].forEach((w, i) => { w *= g.z; bar(g, i === 3 ? 1 : 3, m + up * (x + w / 2), Math.max(0.9, w), 9); x += w + 4.2 * g.z; });
    });
  }, [BLACK, RED, WHITE, GRAPHITE], [["IT2", "Righteous", 0, 11, 2], ["GAME ON", "Righteous", 6, 10.5, 2]]],
  shift: ["Shift", (g) => {
    const rows = 4, t = g.W / rows, lean = t * 0.55, q = g.L / Math.round(g.L / 1.5); // sides only on lines 1.5 mm apart: no gap is too small to print
    for (let r = 0; r < rows; r++) around(g, 9 * g.z, (i, u, p) => {
      const x = u + p / 2, side = Math.abs(Math.sin((x / g.L) * TAU)), k = i * 5 + r;
      if (!free(g, x, 12) || rnd(g, k, 1) > 0.62 * Math.max(0, side - 0.3) * 1.6) return;
      const w = p * (0.3 + 0.75 * rnd(g, k, 2)), v = g.v0 + r * t, a = Math.round((x - w / 2) / q) * q, b = Math.max(a + q, Math.round((x + w / 2) / q) * q);
      bar(g, rnd(g, k, 3) > 0.93 ? 1 : 3, (a + b) / 2 + (r - 1.5) * lean, b - a, lean, v, v + t);
    }, 20);
  }, [BLACK, RED, WHITE, "#4A4D52"], [["IT2 2027", "Russo One", 0, 10.5, 2], ["YOUR TEXT", "Russo One", 6, 10.5, 2]]],
  dial: ["Dial", (g) => around(g, g.L / 60, (i, u) => {
    const big = i % 5 === 0;
    if (free(g, u, 4)) fill(g, big ? 1 : 2, (c) => c.rect(u - (big ? 1 : 0.5) * Math.max(0.8, g.z), g.v1 - (big ? 8 : 4) - 1.5, (big ? 2 : 1) * Math.max(0.8, g.z), big ? 8 : 4));
  }), [BLACK, "#FF5B1F", WHITE, GRAPHITE], [["IT2", "Righteous", 0, 9.5, 2]]],
};
const LOUD = ["#151515", "#FF5B1F", "#F3ECDD", "#2B6FE8"];
// The WLED ring has less room, one color less (the clear filament takes a place) and its light line, so only the first three fit;
// full = only without the light in the front, then the art has the whole front.
// inks: which filament stands for each of the four; wide: goes beside the words, where the light line is closed as well -
// pad = mm from a word, empty = places without words. Colors: ring and two more. swap: the main color of the design is its
// fourth, here it is the second.
const WLED = {
  slash: { inks: [0, 1, 2, 1], wide: { pad: (z) => 7 + 2 * 5.2 * z + 1.5 * z + 3 + 2.5, empty: () => [[0, 6], [LEN / 2, 6]] } },
  dial: {},
  shift: { inks: [0, 2, 2, 1], swap: true, colors: [BLACK, "#6A6D72", WHITE, RED] },
  pro: { full: true, inks: [0, 1, 2, 1] }, label: { full: true, inks: [0, 1, 2, 1] }, pin: { full: true, inks: [0, 1, 2, 1] },
  sakura: { full: true, inks: [0, 1, 2, 2] },
  seigaiha: { full: true, inks: [0, 2, 2, 1], swap: true, colors: ["#12233F", "#6C9CCB", "#F6F1E6", "#E0432F"] },
  wings: { full: true, inks: [0, 1, 2, 2] },
  liquid: { full: true, inks: [0, 1, 2, 1] }, braid: { full: true, inks: [0, 1, 2, 1] }, pixels: { full: true, inks: [0, 1, 2, 1] }, cracks: { full: true, inks: [0, 1, 2, 1] },
  segments: { full: true, inks: [0, 1, 2, 2] }, numbers: { full: true, inks: [0, 1, 2, 2] },
};
const pack = (o, quiet) => Object.entries(o).map(([id, [name, draw, colors = LOUD, words = []]]) => ({ id, name, draw, colors, words, quiet, wled: WLED[id] }));
export const PATTERNS = [...pack(calm, true), ...pack(list, false)];

// Sets of four that go together: ring, then three inks.
export const PALETTES = [
  ["#151515", "#FF5B1F", "#F3ECDD", "#2B6FE8"], ["#F4F1EA", "#151515", "#E4322B", "#F6C21C"], ["#151515", "#E4B45A", "#F3ECDD", "#7A2E2A"],
  ["#13294B", "#F05A47", "#F7D774", "#F4F1EA"], ["#F4F1EA", "#0F7B6C", "#F2A03D", "#151515"], ["#151515", "#C6F135", "#F4F1EA", "#6C6F76"],
  ["#2C1B47", "#FF4F9A", "#38D3E0", "#F7E45A"], ["#F2B8CF", "#C81D4E", "#F4F1EA", "#3B1C32"], ["#0E3B2E", "#E8D9B0", "#D6452B", "#151515"],
  ["#C9CCD0", "#151515", "#E4322B", "#F4F1EA"], ["#151515", "#F4F1EA", "#C1272D", "#1B7F4B"], ["#E9D8B4", "#B4532A", "#28586B", "#2A211C"],
];
// for the calm designs: ring, accent, words, quiet tone
export const CALM = [
  ["#151515", "#D8262C", "#F8F8F6", "#3C3E42"], ["#151515", "#E4B45A", "#F3ECDD", "#4A3F2C"], ["#E3E4E3", "#3C3E42", "#151515", "#B4B7BA"], ["#151515", "#7C7F84", "#C9CCD0", "#3C3E42"],
  ["#13294B", "#E4B45A", "#F8F8F6", "#2C4A78"], ["#F4F1EA", "#D8262C", "#151515", "#C9CCD0"], ["#0E3B2E", "#E4B45A", "#F3ECDD", "#235C49"], ["#151515", "#22B8E0", "#F8F8F6", "#3C3E42"], ["#3C3E42", "#FF5B1F", "#F8F8F6", "#6A6D72"],
];

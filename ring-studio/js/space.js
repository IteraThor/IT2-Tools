// "Isolate text": an even outline around the word stays free of art, like the border of a sticker. All sizes in mm.

const FREE = 2;                      // width of the outline
const FILL = 5;                      // notches between letters narrower than twice this are filled, so the outline runs smoothly
const STRIP = 4;                     // no strip of art narrower than this between the outline and the edge of the front
const ROUND = 0.5;                   // corners the outline cuts into the art are rounded, and strips thinner than twice this go
const SPECK = 8;                     // mm2: cut-off leftovers smaller than this go too
export const REACH = FREE + FILL + 1;

// distance in pixels to the nearest marked pixel (Felzenszwalb and Huttenlocher)
function distance(mark, w, h) {
  const F = new Float64Array(w * h), n = Math.max(w, h), f = new Float64Array(n), at = new Int32Array(n), z = new Float64Array(n + 1), FAR = 1e8;
  for (let i = 0; i < F.length; i++) F[i] = mark[i] ? 0 : FAR;
  const line = (o, s, m) => {
    for (let i = 0; i < m; i++) f[i] = F[o + i * s];
    let k = 0;
    at[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < m; q++) {
      let x;
      while ((x = (f[q] + q * q - f[at[k]] - at[k] * at[k]) / (2 * q - 2 * at[k])) <= z[k]) k--;
      at[++k] = q; z[k] = x; z[k + 1] = Infinity;
    }
    for (let q = 0, j = 0; q < m; q++) { while (z[j + 1] < q) j++; F[o + q * s] = (q - at[j]) ** 2 + f[at[j]]; }
  };
  for (let x = 0; x < w; x++) line(x, w, h);
  for (let y = 0; y < h; y++) line(y * w, 1, w);
  for (let i = 0; i < F.length; i++) F[i] = Math.sqrt(F[i]);
  return F;
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
let mask, veil;
// c: canvas with the art on it, 1 unit = 1 mm, not turned; box: [u0, u1] around the word;
// v0, v1: edges of the flat front; draw: draws the word into another canvas
export function makeSpace(c, ink, box, v0, v1, draw) {
  const T = c.getTransform(), px = Math.abs(T.a), X = [T.a * box[0] + T.e, T.a * box[1] + T.e].sort((a, b) => a - b), Y = [T.d * (v0 - 1) + T.f, T.d * (v1 + 1) + T.f].sort((a, b) => a - b);
  const x0 = Math.floor(X[0] - REACH * px), y0 = Math.floor(Y[0]), w = Math.ceil(X[1] + REACH * px) - x0, h = Math.ceil(Y[1]) - y0, n = w * h;
  if (x0 >= c.canvas.width || y0 >= c.canvas.height || x0 + w <= 0 || y0 + h <= 0) return;
  mask ||= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  mask.canvas.width = w; mask.canvas.height = h;
  mask.setTransform(T.a, 0, 0, T.d, T.e - x0, T.f - y0);
  mask.fillStyle = "#000";
  draw(mask);
  const word = mask.getImageData(0, 0, w, h).data, art = c.getImageData(x0, y0, w, h).data, base = rgb(ink[0]), rest = ink.slice(1).map(rgb).filter((q) => q.some((v, i) => v !== base[i]));
  const isWord = new Uint8Array(n), isRing = new Uint8Array(n), edge = new Uint8Array(n), off = (i, q) => (art[4 * i] - q[0]) ** 2 + (art[4 * i + 1] - q[1]) ** 2 + (art[4 * i + 2] - q[2]) ** 2;
  for (let y = 0, i = 0; y < h; y++) {
    const v = (y + y0 + 0.5 - T.f) / T.d, out = v < v0 || v > v1;
    // beside the canvas nothing is known: taken as art
    for (let x = 0; x < w; x++, i++) { isWord[i] = word[4 * i + 3] > 127; edge[i] = out; isRing[i] = out || (art[4 * i + 3] > 0 && rest.every((q) => off(i, base) < 0.5 * off(i, q))); }
  }
  const where = (f) => { const o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = f(i) ? 1 : 0; return o; };
  // outline: grow the word by more than needed, then shrink it back
  const far = distance(isWord, w, h), back = distance(where((i) => far[i] > (FREE + FILL) * px), w, h), keep = new Float32Array(n);
  // the same once more together with the edges, for narrow strips
  const near = distance(where((i) => edge[i] || back[i] > FILL * px), w, h), wide = distance(where((i) => near[i] > (STRIP / 2) * px), w, h);
  for (let i = 0; i < n; i++) keep[i] = edge[i] ? 1 : Math.min(1, Math.max(0, FILL * px - back[i] + 0.5), Math.max(0, (STRIP / 2) * px - wide[i] + 1.5));
  // what a round brush can fill: of the art before and after the cut. Only what the cut made thin or pointed goes.
  const r = ROUND * px, brush = (gone) => { const d = distance(gone, w, h); return distance(where((i) => d[i] >= r), w, h); };
  const had = brush(isRing), has = brush(where((i) => isRing[i] || keep[i] < 0.5));
  for (let i = 0; i < n; i++) if (had[i] <= r && has[i] > had[i] + 0.5) keep[i] = Math.min(keep[i], Math.max(0, r - has[i] + 0.5));
  // leftovers that hang on nothing
  const seen = new Uint8Array(n), todo = [];
  for (let s = 0; s < n; s++) {
    if (seen[s] || isRing[s] || keep[s] <= 0) continue;
    let whole = true, size = 0;
    const all = [s];
    todo.push(s); seen[s] = 1;
    while (todo.length) {
      const i = todo.pop(), x = i % w, y = (i / w) | 0;
      size += keep[i];
      if (keep[i] < 1) whole = false; // the cut touches it
      if (x + x0 <= 0 || x + x0 >= c.canvas.width - 1 || x === 0 || x === w - 1) size = Infinity;
      for (const [o, ok] of [[i - 1, x > 0], [i + 1, x < w - 1], [i - w, y > 0], [i + w, y < h - 1]]) if (ok && !seen[o] && !isRing[o]) { if (keep[o] > 0) { seen[o] = 1; todo.push(o); all.push(o); } else whole = false; }
    }
    if (!whole && size < SPECK * px * px) for (const i of all) keep[i] = 0;
  }
  // soft rims of art that went
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (isRing[i]) for (const o of [i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1]) if (!isRing[o] && keep[o] < keep[i]) keep[i] = keep[o];
  }
  // the soft row on the edge of the front goes with the art beside it
  for (let x = 0; x < w; x++) for (const way of [1, -1]) for (let y = way > 0 ? 1 : h - 2; y > 0 && y < h - 1; y += way) if (edge[y * w + x] && !edge[(y - way) * w + x]) keep[y * w + x] = keep[(y - way) * w + x];
  veil ||= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  veil.canvas.width = w; veil.canvas.height = h;
  const out = veil.createImageData(w, h);
  for (let i = 0; i < n; i++) { out.data[4 * i] = base[0]; out.data[4 * i + 1] = base[1]; out.data[4 * i + 2] = base[2]; out.data[4 * i + 3] = Math.round(255 * (1 - keep[i])); }
  veil.putImageData(out, 0, 0);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(veil.canvas, x0, y0);
  c.restore();
}

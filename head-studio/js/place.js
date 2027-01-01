// Where things go. On the page the arm lies level with its tip to the right; x, y = mm from the middle of the area as seen
// there, x to the right (to the tip), y up. In the frame of the head that is y and -x.
import { PX, flatten } from "./carve.js";

const GAP = 0.3;                     // mm to the edge of the area
export const middle = (area) => [(area[0] + area[2]) / 2, (area[1] + area[3]) / 2];
export const toHead = (x, y, area) => { const [cx, cy] = middle(area); return [cx - y, cy + x]; };
export const fromHead = (x, y, area) => { const [cx, cy] = middle(area); return [y - cy, cx - x]; };
export const roomOf = (area) => [area[3] - area[1] - 2 * GAP, area[2] - area[0] - 2 * GAP]; // width, height

// a point of the source (y up, longer side 1) to mm around the middle of the item; turn clockwise
export function turned(it, [x, y], mm = it.mm) { const t = (it.turn * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), X = it.mirror ? -x : x; return [(X * c + y * s) * mm, (-X * s + y * c) * mm]; }
function extent(it, src) {
  let e = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of src.hull) { const [x, y] = turned(it, p, 1); e = [Math.min(e[0], x), Math.min(e[1], y), Math.max(e[2], x), Math.max(e[3], y)]; }
  return e;
}
// size and place that fit into the area
export function fit(it, src, area) {
  const e = extent(it, src), [W, H] = roomOf(area), max = Math.min(W / (e[2] - e[0]), H / (e[3] - e[1])), mm = Math.min(it.mm, max);
  const lim = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
  return { max, mm, x: lim(it.x, -W / 2 - e[0] * mm, W / 2 - e[2] * mm), y: lim(it.y, -H / 2 - e[1] * mm, H / 2 - e[3] * mm) };
}
// room an item takes: x0, y0, x1, y1 on the page, in mm
export function boundsOf(it, src, area) { const f = fit(it, src, area), e = extent(it, src); return [f.x + e[0] * f.mm, f.y + e[1] * f.mm, f.x + e[2] * f.mm, f.y + e[3] * f.mm]; }

const c = document.createElement("canvas");
const sizeOf = (area) => [Math.round((area[2] - area[0]) * PX), Math.round((area[3] - area[1]) * PX)];
export function draw(it, src, area) {
  const [w, h] = sizeOf(area), k = c.getContext("2d", { willReadFrequently: true }), { mm, x, y } = fit(it, src, area), [hx, hy] = toHead(x, y, area);
  c.width = w; c.height = h;
  // columns of the drawing are the head's x, rows run from the tip down: the page turned by a quarter
  k.translate((hx - area[0]) * PX, (area[3] - hy) * PX);
  k.rotate(((it.turn - 90) * Math.PI) / 180);
  k.scale(mm * PX * (it.mirror ? -1 : 1), mm * PX);
  src.paint(k, mm, PX);
  const d = k.getImageData(0, 0, w, h).data, mask = new Float32Array(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = d[4 * i + 3];
  return mask;
}
// all items as layers for carve(); where they overlap the deeper one counts
export const layersOf = (list, area) => list.map(({ it, src }) => ({ mask: draw(it, src, area), height: -it.depth })).sort((a, b) => b.height - a.height);

// mm2 of areas (or of what stands between them) narrower than two printed lines
export const NARROW = 0.8;
export function narrow(layers, area) {
  const [w, h] = sizeOf(area), { top, cls, heights } = flatten(layers, w, h), r = (NARROW / 2) * PX - 0.5;
  const share = (test) => {
    const on = Uint8Array.from(top, (t) => (test(cls[t]) ? 1 : 0)), deep = far(on, w, h), back = far(Uint8Array.from(deep, (d) => (d >= r ? 0 : 1)), w, h);
    let n = 0;
    for (let i = 0; i < on.length; i++) if (on[i] && back[i] > r + 0.25 * PX) n++;
    return n / PX / PX;
  };
  return { lines: Math.max(0, ...heights.slice(1).map((_, i) => share((q) => q === i + 1))), gaps: share((q) => q === 0) };
}
// distance of every pixel to the next one that is 0, close enough to round (steps of 1 and 1.41)
function far(on, w, h) {
  const d = Float32Array.from(on, (v) => (v ? 1e6 : 0)), at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 1e6 : d[y * w + x]), D = Math.SQRT2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (d[i]) d[i] = Math.min(d[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + D, at(x + 1, y - 1) + D); }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (d[i]) d[i] = Math.min(d[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + D, at(x - 1, y + 1) + D); }
  return d;
}

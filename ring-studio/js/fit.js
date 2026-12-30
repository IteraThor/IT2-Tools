// With four arms a joint runs through every full hour. A word there stays centered on it as well as it can,
// but the joint has to pass between two letters. Three things are weighed against each other:
// how far the word leaves the middle, how much wider its letters are set, and how much of a letter is cut.

import { boxOf, drawWord, joined } from "./art.js";
import { FLAT } from "./ring.js";

const PX = 8;                        // pixels per mm
const ROOM = 0.6;                    // mm without ink on both sides of the joint (it lies up to 0.26 mm beside its line)
const WIDER = [0, 0.03, 0.06, 0.09, 0.12, 0.16]; // space added between all letters, share of the letter height
const FAR = 0.75;                    // a word leaves the middle by this share of the letter height at most
const price = (off, cut) => Math.abs(off) + (cut ? 6 + 3 * cut : 0);
const known = new Map();
export const forgetFits = () => known.clear();

// it: a word; returns off = mm it moves clockwise when upright, open = mm added between letters, cut = mm of ink on the joint
export function fitWord(it) {
  const key = [it.text, it.font, it.size, !!it.slant, it.rot || 0].join("|");
  if (!known.has(key)) {
    if (known.size > 300) known.clear();
    let best = null;
    for (const w of [...it.text.trim()].length < 2 ? [] : joined(it) ? [0] : WIDER) {
      const open = w * it.size, r = look({ ...it, open });
      if (r && (!best || r.cost + 3 * open < best.cost)) best = { off: r.off, open, cut: r.cut, cost: r.cost + 3 * open };
    }
    known.set(key, best || { off: 0, open: 0, cut: 0 }); // one letter alone has no gap
  }
  return known.get(key);
}

let ctx;
function look(it) {
  const b = boxOf(it), rot = it.rot || 0, half = (Math.abs(b.w * Math.cos(rot)) + Math.abs(b.h * Math.sin(rot))) / 2 + 1, W = Math.min(45, half), w = Math.round(2 * W * PX), h = Math.floor(FLAT * PX);
  ctx ||= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  ctx.canvas.width = w; ctx.canvas.height = h;
  ctx.setTransform(PX, 0, 0, PX, w / 2, h / 2);
  ctx.rotate(rot);
  ctx.scale(1, -1);
  ctx.fillStyle = "#000";
  drawWord(ctx, it);
  const d = ctx.getImageData(0, 0, w, h).data, ink = new Float32Array(w);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) ink[x] += d[4 * (y * w + x) + 3] / 255 / PX;
  const some = (x) => ink[x] > 0.05;
  let first = 0, last = w - 1;
  if (W === half) { while (first < last && !some(first)) first++; while (last > first && !some(last)) last--; }
  const r = Math.round(ROOM * PX), far = Math.max(4, FAR * it.size) * PX;
  let best = null;
  for (let x = first + r; x <= last - r; x++) {
    if (Math.abs(x + 0.5 - w / 2) > far) continue;
    let cut = 0;
    for (let q = x - r; q <= x + r; q++) cut = Math.max(cut, ink[q]);
    if (cut <= 0.05) cut = 0;
    const cost = price((x + 0.5) / PX - W, cut);
    if (!best || cost < best.cost) best = { x, cost, cut };
  }
  if (!best) return null;
  let at = best.x + 0.5;
  if (!best.cut) {                   // to the middle of a narrow gap; in a wide one as near to the middle of the word as it goes
    let a = best.x, e = best.x + 1;
    while (a > 0 && !some(a - 1)) a--;
    while (e < w && !some(e)) e++;
    const m = Math.min((e - a) / 2, 1.2 * PX);
    at = Math.min(e - m, Math.max(a + m, w / 2));
  }
  const off = (w / 2 - at) / PX;
  return { off, cut: best.cut, cost: price(off, best.cut) };
}

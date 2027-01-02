// What is on the ring, and how it is drawn. The same drawing goes on the 3D ring (real colors) and into
// the print file (four pure colors that are read back as filament numbers).

import { LEN, BAND, midOf, lenOf, partAt, way, later, layoutOf, hourAt, clockAt, hasHour, isLow, FLAT_V0, artTop, wordTop, wordMid, line, FLAT_IN } from "./ring.js";
import { stretches } from "./wled.js";
import { BLEND, GROW, LATE, LIT_BIG, LIT_MOST, LIT_OUT, PAD as BESIDE, nearArm } from "./lit.js";
import { PATTERNS } from "./patterns.js";
import { isOwn } from "./ownfonts.js";
import { makeSpace, REACH } from "./space.js";

// seven that really look different
export const FONTS = ["Righteous", "Russo One", "Anton", "Bangers", "Permanent Marker", "Pacifico", "Press Start 2P"];
// fonts of earlier versions, in saved designs: the closest one now
export const closest = (f) => ({ "Black Ops One": "Russo One", "Archivo Black": "Russo One", Staatliches: "Anton", Adventor: "Righteous", Creepster: "Bangers" })[f] || f;
export const fontCss = (f, px) => `${px}px "${f}"${isOwn(f) ? ', "Righteous"' : ""}`;

// Art stays on the flat front. On the curves it would run through 50 layers, each with its own color changes.

const PAD = 2;                       // mm drawn beyond both ends of a part

const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
const sizes = new Map();
function textBox(text, font) {
  const key = font + "|" + text;
  if (!sizes.has(key)) {
    probe.font = fontCss(font, 100);
    const m = probe.measureText(text || " "), H = probe.measureText("H");
    if (sizes.size > 400) sizes.clear();
    sizes.set(key, { l: m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, a: m.actualBoundingBoxAscent, d: m.actualBoundingBoxDescent, cap: H.actualBoundingBoxAscent || 72 });
  }
  return sizes.get(key);
}
export const forgetFonts = () => sizes.clear();

// open = mm added between all letters, off = mm the word stands beside its place (see fit.js)
const spread = (it) => (it.open ? ([...it.text].length - 1) * it.open : 0);
// size of a word; where the light line runs on behind the words they have to fit beside it
// backlit words stand over the channel of the color strip, all letters with what hangs below the line have to fit in there
const isLit = () => way.wled && line.lit;
// Height of backlit letters the person wants. it.lit is set with the slider while the words are backlit, so words that were bigger
// before do not change the shape of the ring by themselves.
export const litSize = (it) => Math.min(LIT_BIG, it.lit ?? Math.min(it.size, LIT_MOST));
const litScale = (size, t) => Math.min(size / t.cap, Math.max(LIT_MOST, size) / (t.a + t.d));
const wideOf = (it, t, k) => Math.max(4, (t.l + t.r) * k + spread(it));
// beside an arm the ring cannot grow, its foot is in the way: all copies of the word stay small then
function isHeld(it, t) {
  const size = litSize(it);
  if (size <= LIT_MOST) return false;
  const half = wideOf(it, t, litScale(size, t)) / 2, end = Math.min(LEN / 2, half + BESIDE + GROW + 12.5);
  return placesOf(it, it.repeat || 1, clockAt(((it.u % LEN) + LEN) % LEN)).some(({ u }) => nearArm(way.tip ? Math.min(LEN - end, Math.max(end, u)) : u, half));
}
export const anyHeld = (art) => isLit() && art.items.some((it) => it.text.trim() && isHeld(it, textBox(it.text, it.font)));
const scaleOf = (it, t) => (isLit() ? litScale(isHeld(it, t) ? LIT_MOST : litSize(it), t) : way.wled && line.through ? Math.min(it.size / t.cap, (wordTop() - FLAT_V0 - 1) / (t.a + t.d)) : it.size / t.cap);
// a word around 0, 0 with y down, in mm
// rim: mm to add around the letters
export function drawWord(c, it, rim = 0) {
  const t = textBox(it.text, it.font), k = scaleOf(it, t), y = (t.a - t.d) / 2;
  c.scale(k, k);
  c.font = fontCss(it.font, 100);
  let x = (t.l - t.r) / 2 - spread(it) / 2 / k, before = "";
  const put = (q, x) => { c.fillText(q, x, y); if (rim) { c.lineWidth = (2 * rim) / k; c.lineJoin = "round"; c.strokeText(q, x, y); } };
  if (!it.open) return put(it.text, x);
  for (const q of it.text) { before += q; put(q, x + c.measureText(before).width - c.measureText(q).width); x += it.open / k; }
}
// where the cursor stands in a word: x before letter i, and the height of a capital, in mm around the middle, y up
export function lineOf(it) {
  const t = textBox(it.text, it.font), k = scaleOf(it, t), lo = (-(t.a - t.d) / 2) * k, x0 = ((t.l - t.r) / 2) * k - spread(it) / 2;
  const x = (i) => { probe.font = fontCss(it.font, 100); const s = it.text.slice(0, i); return x0 + probe.measureText(s).width * k + Math.min([...s].length, [...it.text].length - 1) * (it.open || 0); };
  return { x, lo, hi: lo + k * t.cap };
}
// do the letters of this word touch, as in handwriting?
export function joined(it) {
  const px = 60, count = (text) => {
    probe.font = fontCss(it.font, px);
    const w = Math.ceil(probe.measureText(text).width) + 2 * px, h = 3 * px;
    probe.canvas.width = w; probe.canvas.height = h;
    probe.font = fontCss(it.font, px);
    probe.fillText(text, px, 2 * px);
    const d = probe.getImageData(0, 0, w, h).data, seen = new Uint8Array(w * h);
    let n = 0;
    for (let i = 0; i < seen.length; i++) {
      if (seen[i] || d[4 * i + 3] < 128) continue;
      n++;
      const todo = [i]; seen[i] = 1;
      while (todo.length) { const q = todo.pop(); for (const o of [q - 1, q + 1, q - w, q + w]) if (o >= 0 && o < seen.length && !seen[o] && d[4 * o + 3] >= 128) { seen[o] = 1; todo.push(o); } }
    }
    return n;
  };
  return count(it.text) < [...it.text].reduce((s, q) => s + count(q), 0);
}
// width and height in mm; size = height of a capital letter
export function boxOf(it) {
  const b = textBox(it.text, it.font), k = scaleOf(it, b), h = Math.max(k * b.cap * 0.5, (b.a + b.d) * k);
  return { w: wideOf(it, b, k), h };
}
// how far the ring grows outwards behind a backlit word
const growOf = (h) => Math.max(0, h - LIT_MOST);
// every copy: place, turn; words on the lower half are turned so they stay upright
export function copiesOf(it) {
  const n = it.repeat || 1, h = clockAt(((it.u % LEN) + LEN) % LEN);
  if (isLit()) {                     // outer edge always at the same place, upright, and not into the round end of an open ring
    const { w, h: high } = boxOf(it), v = FLAT_V0 + LIT_OUT + growOf(high) - FLAT_IN - high / 2, half = Math.min(LEN / 2, w / 2 + BESIDE + (growOf(high) ? GROW : BLEND) + 12.5);
    return placesOf(it, n, h).map(({ u, low }) => ({ u: way.tip ? Math.min(LEN - half, Math.max(half, u)) : u, v, rot: low ? Math.PI : 0, low }));
  }
  return placesOf(it, n, h).map(({ u, low }) => ({ u, v: it.v + wordMid() - BAND / 2, rot: (it.rot || 0) + (low ? Math.PI : 0), low }));
}
function placesOf(it, n, h) {
  return Array.from({ length: n }, (_, i) => {
    const u = later(it.u, i, n), low = isLow(u);
    return !i || !way.shape || hasHour(h + (i * 12) / n) ? { u: u + (low ? -1 : 1) * (it.off || 0), low } : null; // no copy in the opening
  }).filter(Boolean);
}

// half the room a word takes along the ring
const halfOf = (it, rot = it.rot || 0) => { const b = boxOf(it); return (Math.abs(b.w * Math.cos(rot)) + Math.abs(b.h * Math.sin(rot))) / 2; };
// where words stand: middle, half width along the ring, item
const gapsOf = (art) => art.items.flatMap((it) => {
  return copiesOf(it).map((q) => [q.u, halfOf(it, q.rot), it]);
});

// --- drawing. c is set so that 1 unit = 1 mm, x = u, y = v (towards the outer edge).
export function drawPattern(c, art, ink, u0, u1) {
  const p = PATTERNS.find((x) => x.id === art.pattern?.id), own = way.wled && p?.wled, v0 = FLAT_V0, v1 = own?.wide ? wordTop() : artTop();
  if (own?.inks) ink = own.inks.map((i) => ink[i]);
  c.fillStyle = ink[0];
  c.fillRect(u0 - 5, -5, u1 - u0 + 10, BAND + 10);
  if (!p) return;
  c.save();
  c.beginPath();
  c.rect(u0 - 5, v0, u1 - u0 + 10, v1 - v0);
  c.clip();
  p.draw({ c, u0, u1, v0, v1, W: v1 - v0, L: LEN, at: hourAt, has: hasHour, ink, gaps: p.quiet ? gapsOf(art) : [], layout: layoutOf(art), z: art.pattern.size, s: art.pattern.size * 0.62, seed: art.pattern.seed || 1 });
  c.restore();
}
// Where the light line of the WLED ring is closed: behind the words, and what a design puts right beside them.
const BEHIND = 5;                    // mm on both sides of a word
export function closedLine(art) {
  if (!way.wled || line.through) return [];
  if (!line.front) return [[0, LEN]];
  const words = gapsOf({ items: art.items.filter((i) => i.text.trim()) }), wide = PATTERNS.find((x) => x.id === art.pattern?.id)?.wled?.wide;
  return stretches((wide && !words.length ? wide.empty() : words).map(([u, w]) => { const pad = Math.max(wide ? wide.pad(art.pattern.size) : BEHIND, isLit() ? BESIDE + LATE : 0); return [u - w - pad, u + w + pad]; }));
}
// backlit words: where the face is flat behind them, and how far the ring grows outwards there, [[from, to, mm]]
export const litAreas = (art) => (isLit() ? gapsOf({ items: art.items.filter((i) => i.text.trim()) }).map(([u, w, it]) => [u - w - BESIDE, u + w + BESIDE, growOf(boxOf(it).h)]) : []);
// Is the art kept away from the words? The person decides (art.clear); otherwise busy designs do and calm ones do
// not, they leave room by themselves.
export const isClear = (art) => (!art.wled || art.front === false) && (art.clear ?? !(PATTERNS.find((x) => x.id === art.pattern?.id)?.quiet ?? true));
function clearWord(c, it, ink, u0, u1) {
  const b = boxOf(it), R = Math.hypot(b.w, b.h) / 2;
  for (const q of copiesOf(it)) for (const o of [-LEN, 0, LEN]) {
    if (q.u + o + R + REACH < u0 || q.u + o - R - REACH > u1) continue;
    const W = halfOf(it, q.rot);
    makeSpace(c, ink, [q.u + o - W, q.u + o + W], FLAT_V0, artTop(), (m) => {
      m.translate(q.u + o, q.v);
      m.rotate(q.rot);
      m.scale(1, -1);
      m.save();
      drawWord(m, it);
      m.restore();
      // a space between words belongs to the word, or bits of art would stay in it
      const l = lineOf(it), at = (x, y) => [x, -y];
      for (const gap of it.text.matchAll(/(?<=\S)\s+(?=\S)/g)) {
        const x0 = l.x(gap.index), x1 = l.x(gap.index + gap[0].length);
        m.beginPath(); m.moveTo(...at(x0, l.lo)); m.lineTo(...at(x1, l.lo)); m.lineTo(...at(x1, l.hi)); m.lineTo(...at(x0, l.hi)); m.fill();
      }
    });
  }
}
export function drawItems(c, art, ink, u0, u1, light = null) {
  drawSpace(c, art, ink, u0, u1);
  light && isLit() ? drawLit(c, art, ink, u0, u1, light) : drawWords(c, art, ink, u0, u1);
}
function onFlat(c, u0, u1, draw) {
  c.save();
  c.beginPath();
  c.rect(u0 - 5, FLAT_V0, u1 - u0 + 10, wordTop() - FLAT_V0);
  c.clip();
  draw();
  c.restore();
}
// not clipped: on the soft row at the edge of the front some of the art would stay
const drawSpace = (c, art, ink, u0, u1) => { if (isClear(art)) for (const it of art.items) if (it !== art.moving) clearWord(c, it, ink, u0, u1); };
const drawWords = (c, art, ink, u0, u1) => (isLit() ? drawLit(c, art, ink, u0, u1) : onFlat(c, u0, u1, () => { for (const it of art.items) drawBox(c, it, art, ink, u0, u1); }));
// Backlit words: a rim in the color of the ring, and the letters as holes in the picture (or in the color light). Printed, the
// letters are solids of their own, there the picture only has the rim with everything in it.
const RIM = 0.6;                     // mm
function drawLit(c, art, ink, u0, u1, light = null) {
  const each = (draw) => { for (const it of art.items) if (it.text.trim()) drawBox(c, it, art, ink, u0, u1, draw); };
  each((it) => { c.fillStyle = c.strokeStyle = ink[0]; drawWord(c, it, RIM); });
  if (ink === PURE) return;
  c.save();
  if (!light) c.globalCompositeOperation = "destination-out";
  each((it, u) => { c.fillStyle = light ? light(u) : "#000"; drawWord(c, it); });
  c.restore();
}
function drawBox(c, it, art, ink, u0, u1, draw = null) {
  const b = boxOf(it), R = Math.hypot(b.w, b.h) / 2 + 1;
  for (const q of copiesOf(it)) for (const o of [-LEN, 0, LEN]) {
    if (q.u + o + R < u0 || q.u + o - R > u1) continue;
    c.save();
    c.translate(q.u + o, q.v);
    c.rotate(q.rot);
    c.scale(1, -1);
    c.fillStyle = ink[it.color];
    draw ? draw(it, q.u + o) : drawWord(c, it);
    c.restore();
  }
}
// The parts an item touches.
export function partsOf(it) {
  const s = new Set(), add = (a, b) => { for (let u = a - 2; ; u = Math.min(b + 2, u + 10)) { s.add(partAt(u)); if (u >= b + 2) break; } };
  const b = boxOf(it), R = Math.hypot(b.w, b.h) / 2; for (const q of copiesOf(it)) add(q.u - R, q.u + R);
  return s;
}

// The flat front of one part, px pixels per mm: the art without the words in pure colors, and the letters of each
// color by themselves. Values 0 to 255 say how much of a pixel is covered.
// top: how far out, on the WLED ring the front is in two pieces.
// lit: only the backlit letters, in ink 1 on nothing
export function layersOf(art, k, px, top = artTop(), lit = false) {
  const w = Math.round((lenOf(k) + 2 * PAD) * px), h = Math.floor((top - FLAT_V0) * px), mid = midOf(k);
  work ||= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const u0 = mid - w / 2 / px, u1 = mid + w / 2 / px, sheet = (draw) => {
    work.canvas.width = w; work.canvas.height = h;
    work.setTransform(px, 0, 0, px, w / 2 - mid * px, -FLAT_V0 * px);
    draw();
    return work.getImageData(0, 0, w, h).data;
  };
  const black = () => { work.fillStyle = "#000"; work.fillRect(u0 - 5, -5, u1 - u0 + 10, BAND + 10); };
  if (lit) return { data: sheet(black), words: [{ c: 1, d: sheet(() => { black(); drawLit(work, art, PURE.map(() => "#000"), u0, u1, () => "#fff"); }) }], w, h };
  const data = sheet(() => { drawPattern(work, art, PURE, u0, u1); drawSpace(work, art, PURE, u0, u1); }), words = [];
  for (const c of isLit() ? [0] : new Set(art.items.map((it) => it.color))) {
    const d = sheet(() => { black(); isLit() ? drawLit(work, art, ["#fff"], u0, u1, () => "#fff") : drawWords(work, art, PURE.map((_, i) => (i === c ? "#fff" : "#000")), u0, u1); });
    if (d.some((v, i) => i % 4 === 0 && v)) words.push({ c, d });
  }
  return { data, words, w, h };
}

const PURE = ["#000000", "#ff0000", "#00ff00", "#0000ff"];
let work;
// One part as filament numbers. px = pixels per mm; only for the estimate.
export function labelsOf(art, k, px) {
  const w = Math.round((lenOf(k) + 2 * PAD) * px), h = Math.ceil(BAND * px), mid = midOf(k);
  work ||= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  work.canvas.width = w; work.canvas.height = h;
  work.setTransform(px, 0, 0, px, w / 2 - mid * px, 0);
  const u0 = mid - w / 2 / px, u1 = mid + w / 2 / px;
  drawPattern(work, art, PURE, u0, u1);
  drawItems(work, art, PURE, u0, u1);
  const d = work.getImageData(0, 0, w, h).data, L = new Uint8Array(w * h);
  // soft edges are a mix of two of the pure colors: the bigger share wins
  for (let i = 0; i < L.length; i++) {
    const r = d[4 * i], g = d[4 * i + 1], b = d[4 * i + 2], k0 = 255 - r - g - b;
    L[i] = k0 >= r && k0 >= g && k0 >= b ? 0 : r >= g && r >= b ? 1 : g >= b ? 2 : 3;
  }
  return { L, w, h };
}

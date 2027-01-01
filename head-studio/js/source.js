// What goes on the head: words, pictures and frames. Each becomes a source: w, h = its size as shares of the longer side,
// hull = its outermost points around the middle (y up), paint(c, mm) draws it with the longer side 1 around 0, 0 (y down).
// Pictures are only read in the browser, nothing is uploaded.
import { isOwn } from "../../ring-studio/js/ownfonts.js";

export const FONTS = ["Righteous", "Russo One", "Anton", "Bangers", "Permanent Marker", "Pacifico", "Press Start 2P"]; // files and licences: ring-studio/fonts
export const fontCss = (f, px) => `${px}px "${f}"${isOwn(f) ? ', "Righteous"' : ""}`;

const BIG = 1200;                    // pixels of the longer side
const sheet = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

// cut off what is empty; hull = outermost points, in shares of the longer side around the middle, y up
function finish(c) {
  const { width: w, height: h } = c, d = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  const ends = [];
  for (let y = 0; y < h; y++) {
    let a = -1, b = -1;
    for (let x = 0; x < w; x++) if (d[4 * (y * w + x) + 3] > 100) { if (a < 0) a = x; b = x; }
    if (a < 0) continue;
    ends.push([a, y], [b + 1, y], [a, y + 1], [b + 1, y + 1]);
    x0 = Math.min(x0, a); x1 = Math.max(x1, b + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
  }
  if (x1 < 0) return null;
  const W = x1 - x0, H = y1 - y0, L = Math.max(W, H), out = sheet(W, H);
  out.getContext("2d").drawImage(c, -x0, -y0);
  const levels = [out];              // half the size each time, so that small logos stay clean
  while (Math.min(levels.at(-1).width, levels.at(-1).height) > 60 && levels.length < 5) { const l = levels.at(-1), s = sheet(l.width / 2, l.height / 2), k = s.getContext("2d"); k.imageSmoothingQuality = "high"; k.drawImage(l, 0, 0, s.width, s.height); levels.push(s); }
  const paint = (k, mm, px) => {     // px = pixels per mm of the drawing
    const l = [...levels].reverse().find((q) => Math.max(q.width, q.height) >= mm * px) || levels[0];
    k.imageSmoothingQuality = "high";
    k.drawImage(l, -W / L / 2, -H / L / 2, W / L, H / L);
  };
  return { w: W / L, h: H / L, hull: ends.map(([x, y]) => [(x - x0 - W / 2) / L, -(y - y0 - H / 2) / L]), paint };
}

// space: between the letters, in hundredths of the font size
export async function fromText(text, font, space = 0) {
  if (!text.trim()) return null;
  await document.fonts.load(fontCss(font, 100), text).catch(() => {});
  const c = sheet(1, 1), k = c.getContext("2d");
  k.font = fontCss(font, 100);
  const m = k.measureText(text), letters = [...text], w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight + Math.max(0, space) * (letters.length - 1), h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, s = BIG / Math.max(w, h, 1);
  c.width = Math.ceil(w * s) + 40; c.height = Math.ceil(h * s) + 40;
  k.scale(s, s); k.font = fontCss(font, 100);
  const x = m.actualBoundingBoxLeft + 20 / s, y = m.actualBoundingBoxAscent + 20 / s;
  if (!space) k.fillText(text, x, y);
  else { let before = ""; letters.forEach((q, i) => { before += q; k.fillText(q, x + k.measureText(before).width - k.measureText(q).width + i * space, y); }); }
  return finish(c);
}

// --- frames
export const SHAPES = [["box", "Box"], ["circle", "Circle"], ["hexagon", "Hexagon"], ["shield", "Shield"], ["star", "Star"], ["line", "Line"]];
const round = (p, r) => {            // corners with radius r, as many points
  const out = [];
  p.forEach((b, i) => {
    const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length], u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), d = Math.min(r, lu / 2, lv / 2);
    const P = [b[0] + (u[0] / lu) * d, b[1] + (u[1] / lu) * d], Q = [b[0] + (v[0] / lv) * d, b[1] + (v[1] / lv) * d];
    for (let t = 0; t <= 1.0001; t += 1 / 8) out.push([(1 - t) ** 2 * P[0] + 2 * t * (1 - t) * b[0] + t * t * Q[0], (1 - t) ** 2 * P[1] + 2 * t * (1 - t) * b[1] + t * t * Q[1]]);
  });
  return out;
};
const ring = (n, f) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI, r = f(i); return [r * Math.sin(a), r * Math.cos(a)]; });
const FORM = {                       // in a square from -0.5 to 0.5, y up
  box: () => [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]],
  circle: () => ring(96, () => 0.5),
  hexagon: () => [[-0.5, 0], [-0.25, -0.5], [0.25, -0.5], [0.5, 0], [0.25, 0.5], [-0.25, 0.5]],
  shield: () => [[-0.5, 0.42], [0, 0.5], [0.5, 0.42], [0.5, -0.05], [0.3, -0.33], [0, -0.5], [-0.3, -0.33], [-0.5, -0.05]],
  star: () => { const p = ring(10, (i) => (i % 2 ? 0.23 : 0.5)); const y = p.map((q) => q[1]), lo = Math.min(...y), hi = Math.max(...y), x = Math.max(...p.map((q) => q[0])); return p.map(([a, b]) => [a / 2 / x, (b - lo) / (hi - lo) - 0.5]); },
};
// ratio = width by height; line in mm, or filled; mm = longer side
export function fromShape({ shape, ratio, line, filled, mm }) {
  if (shape === "line") { const h = line / mm; return { w: 1, h, hull: [[-0.5, -h / 2], [0.5, -h / 2], [0.5, h / 2], [-0.5, h / 2]], paint: (k) => k.fillRect(-0.5, -h / 2, 1, h) }; }
  const w = Math.min(1, ratio), h = Math.min(1, 1 / ratio), soft = { box: 0.14, hexagon: 0.03, shield: 0.05, star: 0.02 }[shape] * Math.min(w, h);
  const flat = FORM[shape]().map(([x, y]) => [x * w, y * h]), p = shape === "circle" ? flat : round(flat, soft);
  const paint = (k) => {
    k.beginPath(); p.forEach(([x, y], i) => (i ? k.lineTo(x, -y) : k.moveTo(x, -y))); k.closePath();
    if (filled) return k.fill();
    k.clip(); k.lineWidth = (2 * line) / mm; k.lineJoin = "round"; k.stroke(); // the inner half of the stroke
  };
  return { w, h, hull: p, paint };
}

// --- pictures
export async function readPicture(file) {
  let blob = file;
  if (/svg/i.test(file.type) || /\.svg$/i.test(file.name)) {
    const doc = new DOMParser().parseFromString(await file.text(), "image/svg+xml"), svg = doc.documentElement;
    if (svg.nodeName.toLowerCase() !== "svg") throw new Error("not a picture");
    // size in pixels, as large as we draw it
    const num = (a) => { const v = svg.getAttribute(a) || ""; return /%$/.test(v) ? 0 : parseFloat(v) || 0; }, box = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
    const w = box.length === 4 && box[2] > 0 ? box[2] : num("width") || 300, h = box.length === 4 && box[3] > 0 ? box[3] : num("height") || 150, s = BIG / Math.max(w, h);
    if (box.length !== 4) svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("width", w * s); svg.setAttribute("height", h * s);
    blob = new Blob([new XMLSerializer().serializeToString(doc)], { type: "image/svg+xml" });
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const s = Math.min(1, BIG / Math.max(img.naturalWidth, img.naturalHeight)), c = sheet(img.naturalWidth * s, img.naturalHeight * s), k = c.getContext("2d", { willReadFrequently: true });
    k.imageSmoothingQuality = "high";
    k.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}
// How to read it: "shape" = everything that is not background, "dark" / "light" = only the dark or light parts.
export function guessTake(c) {
  const { d, n, clear } = look(c);
  if (!clear) return edgeLight(c) > 127 ? "dark" : "light";
  let dark = 0, light = 0;
  for (let i = 0; i < n; i++) if (d[4 * i + 3] > 200) lum(d, i) < 90 ? dark++ : lum(d, i) > 180 && light++;
  return Math.min(dark, light) > 0.08 * (dark + light) ? (dark > light ? "light" : "dark") : "shape"; // white on a black disc: the white part is the drawing
}
const lum = (d, i) => 0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2];
function look(c) {
  const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, n = c.width * c.height;
  let holes = 0;
  for (let i = 0; i < n; i++) if (d[4 * i + 3] < 128) holes++;
  return { d, n, clear: holes > n * 0.005 };
}
function edgeOf(c) {                 // the color most of the edge has
  const { width: w, height: h } = c, d = c.getContext("2d").getImageData(0, 0, w, h).data, px = [];
  for (let x = 0; x < w; x++) px.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) px.push(y * w, y * w + w - 1);
  const mid = (k) => { const v = px.map((i) => d[4 * i + k]).sort((a, b) => a - b); return v[v.length >> 1]; };
  return [mid(0), mid(1), mid(2)];
}
const edgeLight = (c) => { const [r, g, b] = edgeOf(c); return 0.299 * r + 0.587 * g + 0.114 * b; };
export function fromPicture(c, take, limit = 0.5) {
  const { width: w, height: h } = c, { d, n, clear } = look(c), out = sheet(w, h), k = out.getContext("2d"), o = k.createImageData(w, h), t = 255 * limit, bg = clear ? null : edgeOf(c);
  for (let i = 0; i < n; i++) {
    const a = d[4 * i + 3] / 255;
    let v;                           // soft step, so that outlines run between the pixels
    if (take === "shape") v = clear ? 255 : 127.5 + 5 * (Math.hypot(d[4 * i] - bg[0], d[4 * i + 1] - bg[1], d[4 * i + 2] - bg[2]) / 1.73 - t * 0.35);
    else v = 127.5 + 3 * (take === "dark" ? t - lum(d, i) : lum(d, i) - t);
    o.data[4 * i + 3] = Math.min(255, Math.max(0, v)) * a;
  }
  k.putImageData(o, 0, 0);
  return finish(out);
}

// The camera heads. The mesh is the one of the print files; its first `patch` triangles are the part of the back where a
// logo can go (tools/make_head.py). Local frame, in mm: x to the right seen from outside, y along the arm to the tip
// (0 = highest point, so negative), h straight out of the back.
import { gunzipSync } from "../../ring-studio/vendor/fflate.module.js";

export const SIZES = ["low", "medium", "long"];
export const SIZE_NAME = { low: "Small", medium: "Medium", long: "Large" }; // as in the shared print files
export const KIND_NAME = { insert: "heat insert", tapping: "self-tapping" };

const get = async (file, how) => {
  const r = await fetch(new URL("../model/" + file, import.meta.url));
  if (!r.ok) throw new Error(`${file}: ${r.status}`);
  return r[how]();
};
let info = null;
const heads = new Map();
export const loadSettings = () => get("settings.json", "json");
export function loadHead(size, kind) {
  const key = `${size}-${kind}`;
  if (!heads.has(key)) heads.set(key, (async () => {
    info ??= get("heads.json", "json");
    const [i, zip] = await Promise.all([info, get(key + ".bin", "arrayBuffer")]);
    return makeHead(gunzipSync(new Uint8Array(zip)), i.heads[key], i.area);
  })().catch((e) => { heads.delete(key); info = null; throw e; }));
  return heads.get(key);
}

export function makeHead(raw, d, area) {
  const pos = new Float32Array(raw.buffer, raw.byteOffset, d.points * 3), tri = new Uint32Array(raw.buffer, raw.byteOffset + d.points * 12, d.triangles * 3);
  const { b, u, r, top, mid, patch } = d, dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const toLocal = (p) => { const q = [p[0], p[1], p[2] - mid]; return [dot(q, r), dot(q, u) - top, dot(q, b)]; };
  const toPart = (x, y, h) => [0, 1, 2].map((i) => x * r[i] + (y + top) * u[i] + h * b[i] + (i === 2 ? mid : 0));
  // points of the patch and its rim
  const ids = [...new Set(tri.subarray(0, 3 * patch))], loc = new Map(ids.map((i) => [i, toLocal([pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]])]));
  const n = 1e8, sides = new Set(), next = new Map();
  for (let t = 0; t < 3 * patch; t += 3) for (let j = 0; j < 3; j++) sides.add(tri[t + j] * n + tri[t + ((j + 1) % 3)]);
  for (const s of sides) { const p = Math.floor(s / n), q = s % n; if (!sides.has(q * n + p)) next.set(p, q); }
  // height of the back at x, y: triangles sorted into squares of 1 mm
  const cells = new Map(), cell = (x, y) => Math.floor(x) * 1000 + Math.floor(y);
  for (let t = 0; t < patch; t++) {
    const p = [0, 1, 2].map((j) => loc.get(tri[3 * t + j])), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) { const c = cell(x, y); cells.has(c) ? cells.get(c).push(p) : cells.set(c, [p]); }
  }
  const height = (x, y) => {
    let best = null, off = 1e-3;
    for (const [p, q, s] of cells.get(cell(x, y)) || []) {
      const d = (q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0]);
      if (Math.abs(d) < 1e-12) continue;
      const v = ((x - p[0]) * (s[1] - p[1]) - (y - p[1]) * (s[0] - p[0])) / d, w = ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) / d, out = Math.max(-v, -w, v + w - 1);
      if (out < off) { off = out; best = p[2] + v * (q[2] - p[2]) + w * (s[2] - p[2]); if (out <= 0) break; }
    }
    if (best === null) throw new Error("beside the back");
    return best;
  };
  const E = 0.4, slope = (x, y) => [(height(x + E, y) - height(x - E, y)) / 2 / E, (height(x, y + E) - height(x, y - E)) / 2 / E];
  return { pos, tri, patch, loc, rim: next, area, b, u, r, toLocal, toPart, height, slope };
}

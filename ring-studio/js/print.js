// From the art to the print file, and what it will cost in color changes and time.

import { PARTS, parts, partList, kindOf, isLeg, flip, engraved, midOf, lenOf, way, line, lineLow, R0, FLAT_IN, LINE_IN, LINE_OUT, FLAT_V0, BAND, CURVE } from "./ring.js";
import { labelsOf, closedLine } from "./art.js";
import { cutPart } from "./cut.js";
import { engrave, INSIDE } from "./engrave.js";
import { build3mf, plates } from "./file3mf.js";
import { buildWled, wledPlates } from "./wled3mf.js";
import { lineMesh, piecesOf, isClosed } from "./wled.js";
import { firstLayer } from "./saved.js";

const rough = (art, k) => labelsOf(art, k, 2);
// filaments that are really on the ring; the ring's own color always is
export function usedInks(art) {
  let bits = 1;
  for (const k of partList()) for (const c of rough(art, k).L) bits |= 1 << c;
  return [0, 1, 2, 3].filter((i) => bits & (1 << i));
}
// how long the special parts take, as a share of a round ring; from sliced files
const SHARE = { flat3r: 0.108, flat3l: 0.105, flat4r: 0.085, flat4l: 0.082, endr: 0.015, endl: 0.012, wider: 0.063, widel: 0.061 };
// Changes of filament over all plates, and hours: fitted to seven sliced files (P1S, 0.2 mm, Arachne), within 0.2 hours.
// An unpainted ring takes 12 hours, half an hour of it for the slow first layer; each change adds 3.3 minutes, each meter of outline of the art 2.4 minutes.
// fine = 0.2 mm nozzle, 0.14 mm layers: fitted to six sliced files, within 0.4 hours; about 50 hours.
export function estimate(art, fine = false) {
  if (way.wled) return estimateWled(art);
  const size = partList().reduce((s, k) => s + (SHARE[kindOf(k)] ?? 1 / PARTS), 0);
  const layer = fine ? 0.14 : 0.2, shell = fine ? 5 : 3; // the art is so many layers deep
  let changes = 0, edge = 0;
  for (const plate of plates()) {
    const layers = new Uint8Array(80).fill(1);
    for (const n of plate) {
      const { L, w, h } = rough(art, flip(n));
      for (let y = 0; y < h; y++) {
        const v = (y + 0.5) / 2, a = Math.min(v, BAND - v) / 14, z = v > CURVE && v < BAND - CURVE ? 0 : 9.9 - 14 * Math.sin(a), i = Math.min(79, Math.max(0, Math.floor(z / layer)));
        let bits = 0;
        for (let x = 0; x < w; x++) {
          const q = y * w + x;
          bits |= 1 << L[q];
          edge += (x > 0 && L[q] !== L[q - 1]) + (y > 0 && L[q] !== L[q - w]);
        }
        layers[i] |= bits;
        if (!z) for (let q = 1; q < shell; q++) layers[q] |= bits;
      }
    }
    for (const b of layers) changes += [0, 1, 2, 3].filter((i) => b & (1 << i)).length - 1;
  }
  return { changes, hours: fine ? 48.1 * size + changes * 0.071 + (edge / 2000) * 0.098 : 12.57 * size + changes * 0.037 + (edge / 2000) * 0.057 };
}

function estimateWled(art) {
  let changes = 0, edge = 0;
  for (const plate of wledPlates()) {
    let bits = 0;
    for (const n of plate) {
      const { L, w, h } = rough(art, flip(n));
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = y * w + x; bits |= 1 << L[q]; edge += (x > 0 && L[q] !== L[q - 1]) + (y > 0 && L[q] !== L[q - w]); }
    }
    changes += 3 * ([0, 1, 2, 3].filter((i) => bits & (1 << i)).length - 1);
  }
  const light = !line.front ? 4 : art.side === false ? 22 : 26; // changes only for the clear filament, on all plates (sliced)
  return { changes: changes + light, hours: 19.05 + changes * 0.037 + (edge / 2000) * 0.057 };
}

let template;
const CLEAR = "#E8EEF2";             // how the clear filament shows in the slicer
export async function makeFile(art, fine, progress) {
  template ||= await fetch(new URL("../model/settings.json", import.meta.url)).then((r) => r.json());
  if (way.wled) return makeWled(art, progress);
  const used = usedInks(art), slot = [0, 0, 0, 0], out = [];
  used.forEach((ink, i) => (slot[ink] = i));
  const all = partList().map(flip).sort((a, b) => a - b); // in the order of the numbers on the back
  for (const n of all) {
    const k = flip(n), kind = kindOf(k);
    await new Promise((r) => setTimeout(r));
    out.push({ ...cutPart(engrave(parts[kind], engraved(n), kind), art, k, slot, fine), n });
    progress?.(out.length / (all.length + 1));
  }
  await new Promise((r) => setTimeout(r));
  const bytes = build3mf(out, used.map((i) => art.colors[i]), template, fine, undefined, firstLayer(fine));
  progress?.(1);
  return bytes;
}

// The WLED ring: its front is in two pieces where the light line is closed, the front half itself and the closed line. Both
// are cut along the same outlines, so a letter runs on from one to the other.
async function makeWled(art, progress) {
  const used = usedInks(art), slot = [0, 0, 0, 0], out = [], closed = closedLine(art), all = partList().map(flip).sort((a, b) => a - b);
  used.forEach((ink, i) => (slot[ink] = i));
  for (const n of all) {
    const k = flip(n), { front, others } = parts[kindOf(k)], mid = midOf(k), long = lenOf(k), bits = piecesOf(closed, mid, long);
    await new Promise((r) => setTimeout(r));
    // on the edge between the two pieces, where the line is closed (R0 / 1000 = a hair along the ring)
    const touches = (x, y) => Math.abs(Math.hypot(x, y) - LINE_IN) < 0.02 && isClosed(closed, mid + Math.atan2(-x, y) * R0);
    const { mesh, codes } = cutPart(engrave(front, engraved(n), "plain", INSIDE), art, k, slot, false, { top: lineLow(), touches });
    const solids = [{ name: "Front", mesh, codes }];
    for (const b of bits) {
      const m = lineMesh(b.a <= -long / 2 + 0.01 ? -Infinity : b.a, b.b >= long / 2 - 0.01 ? Infinity : b.b, R0);
      if (b.closed) solids.push({ name: "Light line, closed", ...cutPart(m, art, k, slot, false, { top: FLAT_V0 + LINE_OUT - FLAT_IN, touches }) });
      else solids.push({ name: "Light line", mesh: m, clear: true });
    }
    for (const o of others) { const clear = o.clear && art.side !== false; solids.push({ name: !o.clear ? "Outer wall" : clear ? "Light band" : "Light band, closed", mesh: o, clear }); }
    out.push({ n, solids });
    progress?.(out.length / (all.length + 1));
  }
  await new Promise((r) => setTimeout(r));
  const bytes = buildWled(out, { leg: parts.bleg, plain: parts.bplain }, [...used.map((i) => art.colors[i]), CLEAR], template, firstLayer(false, true));
  progress?.(1);
  return bytes;
}

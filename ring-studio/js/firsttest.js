// The first layer test: six flat blocks on one plate, all the same except for the flow of their first layer.
// Same print settings as the ring it is for. The colorful side lies on the bed, like the front of the ring.

import { zipSync, strToU8 } from "../vendor/fflate.module.js";
import { settingsFor, RELS, TYPES, num } from "./file3mf.js";
import { Mesh2 } from "./cdt.js";
import { MARKS } from "./marks.js";

export const FLOWS = ["1.00", "1.02", "1.04", "1.06", "1.08", "1.10"];
export const W = 62, H = 44;         // mm
const ROUND = 4, GRID = 1e4;
const THICK = { ring: 0.5, fine: 0.38, wled: 0.6 }; // three whole layers: 0.1 + 2 x 0.2 mm, 0.2 nozzle 0.1 + 2 x 0.14, WLED ring 3 x 0.2
const AT = { x: 25, y: 40, dx: 68, dy: 52, columns: 3 }; // front left corner of the first block, and from block to block

// --- the art, as seen when the print is turned over: x to the right, y up, in mm. ink 0 = the block itself.
const circle = (x, y, r, n = 72) => Array.from({ length: n }, (_, i) => [x + r * Math.cos((2 * Math.PI * i) / n), y + r * Math.sin((2 * Math.PI * i) / n)]);
export function artOf(flow) {
  const shapes = [], k = 10 / 6;
  let x = 5;
  for (const q of flow) { const m = MARKS[q], at = x; shapes.push({ ink: 1, loops: m.l.map((l) => l.map(([a, b]) => [at + a * k, 28.6 + b * k])) }); x += m.w * k; }
  // thin lines, 0.9 mm and as much between them
  for (let i = 0; i < 11; i++) shapes.push({ ink: 3, loops: [[[37 + 1.8 * i, 28.6], [37.9 + 1.8 * i, 28.6], [37.9 + 1.8 * i, 38.6], [37 + 1.8 * i, 38.6]]] });
  // slanted stripes side by side, from wide to thin
  let s = 5;
  for (const [ink, w] of [[1, 5.5], [2, 4.5], [3, 3.6], [2, 2.8], [1, 2], [2, 1.4], [3, 1]]) { shapes.push({ ink, loops: [[[s, 5], [s + w, 5], [s + w + 10, 24], [s + 10, 24]]] }); s += w; }
  // rings
  for (const [ink, r] of [[1, 9.5], [2, 7], [3, 4.6], [0, 2.2]]) shapes.push({ ink, loops: [circle(47.5, 14.5, r)] });
  return shapes;
}
export const outline = () => [[W - ROUND, H - ROUND, 0], [ROUND, H - ROUND, 1], [ROUND, ROUND, 2], [W - ROUND, ROUND, 3]].flatMap(([x, y, q]) => Array.from({ length: 9 }, (_, i) => { const a = ((q + i / 8) * Math.PI) / 2; return [x + ROUND * Math.cos(a), y + ROUND * Math.sin(a)]; }));
// with fewer filaments some inks share one, so that neighbors still differ
export const inkFor = (ink, count) => (count > 3 ? ink : count > 2 ? [0, 1, 2, 1][ink] : ink % 2);

const within = (loops, x, y) => { let c = false; for (const l of loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const [ax, ay] = l[i], [bx, by] = l[j]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c; } return c; };
const leaf = (c) => (c === 0 ? "" : c === 1 ? "8" : (c - 2).toString(16).toUpperCase() + "C"); // as in cut.js

export function block(flow, count, thick) {
  const M = new Mesh2(2e6), shapes = artOf(flow), rim = outline(), n = rim.length;
  const add = (l) => { const v = l.map(([x, y]) => M.add(Math.round(x * GRID), Math.round(y * GRID))); return v; };
  const loops = [rim, ...shapes.flatMap((s) => s.loops)].map(add);
  for (const l of loops) l.forEach((v, i) => M.line(v, l[(i + 1) % l.length]));
  const pos = [], tri = [], codes = [], name = new Map();
  const nr = (v) => { if (!name.has(v)) { name.set(v, pos.length / 3); pos.push(W - M.x[v] / GRID, M.y[v] / GRID, 0); } return name.get(v); };
  loops[0].forEach(nr);              // the rim first: 0 to n - 1
  for (let t = 0; t < M.tri.length; t += 3) {
    const v = [0, 1, 2].map((i) => M.tri[t + i]), x = v.reduce((s, i) => s + M.x[i], 0) / 3 / GRID, y = v.reduce((s, i) => s + M.y[i], 0) / 3 / GRID;
    if (v.some((i) => i < 3) || !within([rim], x, y)) continue;
    const top = shapes.findLast((s) => within(s.loops, x, y));
    tri.push(...v.map(nr)); codes.push(leaf(inkFor(top?.ink ?? 0, count)));
  }
  const up = pos.length / 3;
  for (const [x, y] of rim) pos.push(W - x, y, thick);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri.push(i, up + i, j, j, up + i, up + j); codes.push("", ""); }
  for (let i = 1; i < n - 1; i++) { tri.push(up, up + i + 1, up + i); codes.push(""); }
  return { pos, tri, codes };
}

export function testFile(colors, tpl, fine = false, wled = false) {
  let objects = "", items = "", config = "", inst = "";
  FLOWS.forEach((flow, i) => {
    const { pos, tri, codes } = block(flow, colors.length, THICK[wled ? "wled" : fine ? "fine" : "ring"]), id = i + 1, name = `First layer ${flow}`, v = [], t = [];
    for (let p = 0; p < pos.length; p += 3) v.push(`<vertex x="${num(pos[p])}" y="${num(pos[p + 1])}" z="${num(pos[p + 2])}"/>`);
    codes.forEach((c, q) => t.push(`<triangle v1="${tri[3 * q]}" v2="${tri[3 * q + 1]}" v3="${tri[3 * q + 2]}"${c ? ` paint_color="${c}"` : ""}/>`));
    objects += `<object id="${id}" type="model" name="${name}"><mesh><vertices>${v.join("")}</vertices><triangles>${t.join("")}</triangles></mesh></object>`;
    items += `<item objectid="${id}" transform="1 0 0 0 1 0 0 0 1 ${AT.x + (i % AT.columns) * AT.dx} ${AT.y + (1 - Math.floor(i / AT.columns)) * AT.dy} 0" printable="1"/>`;
    config += `<object id="${id}"><metadata key="name" value="${name}"/><metadata key="extruder" value="1"/><metadata key="initial_layer_flow_ratio" value="${num(+flow)}"/></object>`;
    inst += `<model_instance><metadata key="object_id" value="${id}"/><metadata key="instance_id" value="0"/><metadata key="identify_id" value="${100 + 11 * id}"/></model_instance>`;
  });
  return zipSync({
    "[Content_Types].xml": strToU8(TYPES),
    "_rels/.rels": strToU8(RELS),
    "3D/3dmodel.model": strToU8(`<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"><metadata name="Application">BambuStudio-${tpl.settings.version}</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><metadata name="Title">IT2 first layer test</metadata><resources>${objects}</resources><build>${items}</build></model>`),
    "Metadata/model_settings.config": strToU8(`<?xml version="1.0" encoding="UTF-8"?><config>${config}<plate><metadata key="plater_id" value="1"/><metadata key="plater_name" value="First layer test"/><metadata key="locked" value="false"/>${inst}</plate></config>`),
    "Metadata/project_settings.config": strToU8(JSON.stringify(settingsFor(tpl, colors, fine, 1, null, !wled), null, 1)),
  }, { level: 6 });
}

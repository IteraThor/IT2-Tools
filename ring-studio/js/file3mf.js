// Writes the Bambu Studio / OrcaSlicer project: the painted parts on two plates (three with the long flat top), front face down,
// with the print settings of the ring and one filament per color.

import { zipSync, strToU8 } from "../vendor/fflate.module.js";

import { fileName, flip, kindOf, partList, isEnd, isLeg } from "./ring.js";

export const BED = 256, STEP = BED * 1.2;
const PITCH = 29.2, FRONT = 5;      // mm from part to part / from the front edge of the bed
const HIGH = 36.8, GAP = 4.5;       // front to back of a normal part, and free room between two parts
// Up to six parts per plate, by the numbers on their backs, stacked like bowls; the room behind them is for the prime
// tower. A short end piece or a flat top of the ring for four cams goes last, behind the round ones. The flat top for
// three cams is too long for that: both halves lie across a plate of their own.
export function plates() {
  const all = partList().map(flip).sort((a, b) => a - b), odd = all.filter((n) => /^(end|flat)/.test(kindOf(flip(n)))), round = all.filter((n) => !odd.includes(n)), half = Math.ceil(round.length / 2);
  const own = odd.length && kindOf(flip(odd[0])).startsWith("flat3"), [a, b] = [round.slice(0, half), round.slice(half)];
  return own ? [a, b, odd] : [[...a, ...odd.slice(0, 1)], [...b, ...odd.slice(1)]];
}
const TOWER = [205, 199], TOWER_BIG = [194, 196]; // prime tower, front left corner; with a first layer of 0.1 mm it is up to 57 mm wide
// n: number of the part; turn: around its middle, in degrees; x, y: where x = 0 and the front edge of its mesh go
const placeOf = (list, n) => {
  const p = list.findIndex((l) => l.includes(n)), i = list[p].indexOf(n), kind = kindOf(flip(n)), x = BED / 2 - 0.4 + (p % 2) * STEP, y = -Math.floor(p / 2) * STEP;
  if (kind.startsWith("flat3")) { const o = (i ? 17.8 : -17.8) - 15, c = Math.SQRT1_2; return { plate: p, x: BED / 2 + (p % 2) * STEP + o * c, y: y + BED / 2 + o * c, turn: -45 }; }
  if (/^(end|flat)/.test(kind)) return { plate: p, x, y: y + FRONT + (i - 1) * PITCH + HIGH + GAP - ({ flat4r: 5, flat4l: 2.2 }[kind] || 0) };
  return { plate: p, x, y: y + FRONT + i * PITCH };
};
export function partName(n) {
  const k = flip(n), near = [n + 1, n - 1].find((m) => kindOf(flip(m)) && !isEnd(flip(m)));
  return isEnd(k) ? `End piece beside ${fileName(near)}` : `Part ${fileName(n)}${isLeg(k) ? " (camera arm)" : ""}`;
}
const plateName = (list) => {
  const l = list.filter((n) => !isEnd(flip(n))).sort((a, b) => a - b);
  return kindOf(flip(l[0])).startsWith("flat3") ? `Flat top, parts ${fileName(l[0])} and ${fileName(l[1])}` : `Parts ${fileName(l[0])} to ${fileName(l.at(-1))}${l.length < list.length ? " and an end piece" : ""}`;
};

const turned = (deg) => { const c = num(Math.cos((deg * Math.PI) / 180)), s = Math.sin((deg * Math.PI) / 180); return `${c} ${num(s)} 0 ${num(-s)} ${c} 0 0 0 1`; };
export const num = (x) => String(Math.round(x * 1e5) / 1e5).replace(/^-0$/, "0");
export const RELS = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`;
export const TYPES = `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="text/xml"/></Types>`;

// first: flow of the first layer from the test in the Print Guide, null = not tested
// thin: with the 0.4 mm nozzle the first layer only 0.1 mm high and slow, the best of nine test prints against visible lines.
// The 0.2 mm nozzle has a 0.1 mm first layer anyway. The WLED ring stays without: its snaps were tested with 0.2 mm.
export function settingsFor(tpl, colors, fine, count, first = null, thin = false) {
  const n = colors.length, s = structuredClone(fine ? { ...tpl.settings, ...tpl.fine } : tpl.settings);
  for (const k of tpl.perFilament) s[k] = Array.from({ length: n }, () => s[k]).flat();
  s.filament_colour = colors.map((c) => c.toUpperCase());
  for (const k of ["filament_multi_colour", "filament_colour_type"]) if (s[k]) s[k] = k === "filament_multi_colour" ? [...s.filament_colour] : Array(n).fill("0");
  s.filament_self_index = Array.from({ length: n * tpl.variants }, (_, i) => String(Math.floor(i / tpl.variants) + 1));
  for (const k of ["different_settings_to_system", "inherits_group"]) s[k] = [s[k][0], ...Array(n).fill(""), s[k].at(-1)];
  s.flush_volumes_matrix = Array.from({ length: n * n }, (_, i) => {
    const a = Math.floor(i / n), b = i % n;
    return a === b ? "0" : String(flush(colors[a], colors[b]));
  });
  s.flush_volumes_vector = Array(2 * n).fill("140");
  if (first && first !== 1) {
    s.initial_layer_flow_ratio = String(first);
    s.different_settings_to_system[0] = [...s.different_settings_to_system[0].split(";").filter(Boolean), "initial_layer_flow_ratio"].sort().join(";"); // or Bambu Studio puts it back
  }
  if (thin && !fine) {
    s.initial_layer_print_height = "0.1";
    for (const k of ["initial_layer_speed", "initial_layer_infill_speed"]) s[k] = s[k].map(() => "25");
    s.different_settings_to_system[0] = [...s.different_settings_to_system[0].split(";").filter(Boolean), "initial_layer_print_height", "initial_layer_speed", "initial_layer_infill_speed"].sort().join(";");
  }
  s.enable_prime_tower = n > 1 ? "1" : "0";
  s.wipe_tower_x = Array.from({ length: count }, () => String((fine || thin ? TOWER_BIG : TOWER)[0]));
  s.wipe_tower_y = Array.from({ length: count }, () => String((fine || thin ? TOWER_BIG : TOWER)[1]));
  return s;
}
// mm3 to purge when changing from one color to another: dark to light needs much more than light to dark.
function flush(from, to) {
  const lum = (h) => [1, 3, 5].reduce((s, i, k) => s + parseInt(h.slice(i, i + 2), 16) * [0.299, 0.587, 0.114][k], 0) / 255;
  const a = lum(from), b = lum(to);
  return Math.round(b > a ? 200 + 420 * (b - a) : 160 + 60 * (a - b));
}

// fine: for a 0.2 mm nozzle. parts: {mesh: {pos, tri}, codes: string[], n: number}, in the order of the numbers on the back.
export function build3mf(parts, colors, tpl, fine = false, title = "IT2 ring", first = null) {
  const files = [], add = (s) => files.push(strToU8(s));
  add(`<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"><metadata name="Application">BambuStudio-${tpl.settings.version}</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><metadata name="Title">${title}</metadata><resources>`);
  let items = "", objects = "";
  const list = plates(), inst = list.map(() => "");
  parts.forEach(({ mesh, codes, n }, k) => {
    const id = k + 1, at = placeOf(list, n), name = partName(n);
    let lo = Infinity, out = [];
    const flushOut = () => (add(out.join("")), (out = []));
    for (let i = 1; i < mesh.pos.length; i += 3) lo = Math.min(lo, mesh.pos[i]);
    out.push(`<object id="${id}" type="model" name="${name}"><mesh><vertices>`);
    for (let i = 0; i < mesh.pos.length; i += 3) out.push(`<vertex x="${num(mesh.pos[i])}" y="${num(mesh.pos[i + 1] - lo)}" z="${num(mesh.pos[i + 2])}"/>`);
    out.push("</vertices><triangles>");
    for (let t = 0; t < codes.length; t++) {
      out.push(`<triangle v1="${mesh.tri[3 * t]}" v2="${mesh.tri[3 * t + 1]}" v3="${mesh.tri[3 * t + 2]}"${codes[t] ? ` paint_color="${codes[t]}"` : ""}/>`);
      if (out.length > 5000) flushOut();
    }
    out.push("</triangles></mesh></object>");
    flushOut();
    items += `<item objectid="${id}" transform="${at.turn ? turned(at.turn) : "1 0 0 0 1 0 0 0 1"} ${num(at.x)} ${num(at.y)} 0" printable="1"/>`;
    objects += `<object id="${id}"><metadata key="name" value="${name}"/><metadata key="extruder" value="1"/></object>`;
    inst[at.plate] += `<model_instance><metadata key="object_id" value="${id}"/><metadata key="instance_id" value="0"/><metadata key="identify_id" value="${100 + 11 * id}"/></model_instance>`;
  });
  add(`</resources><build>${items}</build></model>`);
  const model = new Uint8Array(files.reduce((s, f) => s + f.length, 0));
  files.reduce((o, f) => (model.set(f, o), o + f.length), 0);
  const plateXml = list.map((l, i) => `<plate><metadata key="plater_id" value="${i + 1}"/><metadata key="plater_name" value="${plateName(l)}"/><metadata key="locked" value="false"/>${inst[i]}</plate>`).join("");
  return zipSync({
    "[Content_Types].xml": strToU8(TYPES),
    "_rels/.rels": strToU8(RELS),
    "3D/3dmodel.model": model,
    "Metadata/model_settings.config": strToU8(`<?xml version="1.0" encoding="UTF-8"?><config>${objects}${plateXml}</config>`),
    "Metadata/project_settings.config": strToU8(JSON.stringify(settingsFor(tpl, colors, fine, list.length, first, true), null, 1)),
  }, { level: 6 });
}

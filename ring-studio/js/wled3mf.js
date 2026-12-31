// Print file of the WLED ring: twelve painted front halves on two plates, front face down, and twelve back halves on a
// third one, wall side down. A front half is one object of several solids: ring color, and clear for the light.

import { zipSync, strToU8 } from "../vendor/fflate.module.js";
import { num, RELS, TYPES, settingsFor, BED, STEP } from "./file3mf.js";
import { fileName, flip, isLeg, partList, DEPTH } from "./ring.js";

const FRONT = 5, PITCH = 29.2;       // front halves: like the parts of the normal ring
const FRONT_BACK = 9, PITCH_BACK = 18.4; // back halves are only 13.7 mm wide, all twelve fit on one plate
// The snaps of the back halves were tested with these settings, so they keep them.
const TESTED = { wall_generator: "classic", infill_wall_overlap: "15%", initial_layer_line_width: "0.5", min_bead_width: "85%", initial_layer_flow_ratio: "1" };

// Clear pieces print without any hollow, or the light breaks in it and shows patches: walls all the way in, along the ring.
const SOLID = Object.entries({ wall_loops: "20", sparse_infill_density: "100%" }).map(([k, v]) => `<metadata key="${k}" value="${v}"/>`).join("");

export const wledPlates = () => { const all = partList().map(flip).sort((a, b) => a - b); return [all.slice(0, 6), all.slice(6)]; };
const title = (n) => `Front ${fileName(n)}${isLeg(flip(n)) ? " (camera arm)" : ""}`;

// fronts: [{ n, solids: [{ name, mesh, codes, clear }] }], backs: { leg, plain } meshes; colors: ring, art ..., clear last
export function buildWled(fronts, backs, colors, tpl, first = null) {
  const files = [], add = (s) => files.push(strToU8(s)), clear = colors.length;
  add(`<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"><metadata name="Application">BambuStudio-${tpl.settings.version}</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><metadata name="Title">IT2 WLED ring</metadata><resources>`);
  let id = 0, serial = 100, items = "", objects = "";
  const inst = ["", "", ""];
  // a mesh as a solid; to: where a point goes
  const solid = (name, mesh, codes, to) => {
    let out = [`<object id="${++id}" type="model" name="${name}"><mesh><vertices>`];
    const go = () => (add(out.join("")), (out = [])), { pos, tri } = mesh;
    for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = to(pos[i], pos[i + 1], pos[i + 2]); out.push(`<vertex x="${num(x)}" y="${num(y)}" z="${num(z)}"/>`); if (out.length > 5000) go(); }
    out.push("</vertices><triangles>");
    for (let t = 0; t < tri.length; t += 3) { const c = codes?.[t / 3]; out.push(`<triangle v1="${tri[t]}" v2="${tri[t + 1]}" v3="${tri[t + 2]}"${c ? ` paint_color="${c}"` : ""}/>`); if (out.length > 5000) go(); }
    out.push("</triangles></mesh></object>");
    go();
    return id;
  };
  // places: [{ plate, x, y }]
  const object = (name, solids, places, extra = {}) => {
    const me = ++id;
    add(`<object id="${me}" type="model" name="${name}"><components>${solids.map((s) => `<component objectid="${s.id}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>`).join("")}</components></object>`);
    objects += `<object id="${me}"><metadata key="name" value="${name}"/><metadata key="extruder" value="1"/>${Object.entries(extra).map(([k, v]) => `<metadata key="${k}" value="${v}"/>`).join("")}${solids.map((s) => `<part id="${s.id}" subtype="normal_part"><metadata key="name" value="${s.name}"/><metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/><metadata key="extruder" value="${s.clear ? clear : 1}"/>${s.clear ? SOLID : ""}</part>`).join("")}</object>`;
    places.forEach(({ plate, x, y }, i) => {
      items += `<item objectid="${me}" transform="1 0 0 0 1 0 0 0 1 ${num(x + (plate % 2) * STEP)} ${num(y - Math.floor(plate / 2) * STEP)} 0" printable="1"/>`;
      inst[plate] += `<model_instance><metadata key="object_id" value="${me}"/><metadata key="instance_id" value="${i}"/><metadata key="identify_id" value="${(serial += 11)}"/></model_instance>`;
    });
  };
  const list = wledPlates(), lowest = (l) => { let lo = Infinity; for (const m of l) for (let i = 1; i < m.pos.length; i += 3) lo = Math.min(lo, m.pos[i]); return lo; };
  for (const { n, solids } of fronts) {
    const plate = list.findIndex((l) => l.includes(n)), lo = lowest(solids.map((s) => s.mesh));
    object(title(n), solids.map((s) => ({ ...s, id: solid(s.name, s.mesh, s.codes, (x, y, z) => [x, y - lo, z]) })), [{ plate, x: BED / 2 - 0.4, y: FRONT + list[plate].indexOf(n) * PITCH }]);
  }
  // back halves: turned over; the ones for the arms first
  const legs = partList().filter(isLeg).length;
  for (const [kind, name, from, to] of [["leg", "Back (camera arm)", 0, legs], ["plain", "Back", legs, partList().length]]) {
    let hi = -Infinity;
    const m = backs[kind];
    for (let i = 1; i < m.pos.length; i += 3) hi = Math.max(hi, m.pos[i]);
    object(name, [{ name, id: solid(name, m, null, (x, y, z) => [x, hi - y, DEPTH - z]) }], Array.from({ length: to - from }, (_, i) => ({ plate: 2, x: BED / 2 - 0.4, y: FRONT_BACK + (from + i) * PITCH_BACK })), TESTED);
  }
  add(`</resources><build>${items}</build></model>`);
  const model = new Uint8Array(files.reduce((s, f) => s + f.length, 0));
  files.reduce((o, f) => (model.set(f, o), o + f.length), 0);
  const names = [...list.map((l) => `Fronts ${fileName(l[0])} to ${fileName(l.at(-1))}`), "All backs"];
  const plateXml = names.map((n, i) => `<plate><metadata key="plater_id" value="${i + 1}"/><metadata key="plater_name" value="${n}"/><metadata key="locked" value="false"/>${inst[i]}</plate>`).join("");
  return zipSync({
    "[Content_Types].xml": strToU8(TYPES),
    "_rels/.rels": strToU8(RELS),
    "3D/3dmodel.model": model,
    "Metadata/model_settings.config": strToU8(`<?xml version="1.0" encoding="UTF-8"?><config>${objects}${plateXml}</config>`),
    "Metadata/project_settings.config": strToU8(JSON.stringify(settingsFor(tpl, colors, false, 3, first), null, 1)),
  }, { level: 6 });
}

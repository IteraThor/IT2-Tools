// Bambu Studio project: one head on its side in the middle of the plate, as in the shared print files, with the settings of the arms.
import { zipSync, strToU8 } from "../../ring-studio/vendor/fflate.module.js";
import { RELS, TYPES, num, BED } from "../../ring-studio/js/file3mf.js";

const X = { low: 128, medium: 128, long: 134 }; // middle of the head from the left; Large keeps clear of the corner the printer does not reach
const safe = (s) => s.replace(/[<>:/\\|?*"&]/g, (q) => (q === ":" ? "." : " ")); // Bambu Studio refuses these in names

export function build3mf({ pos, tri }, name, size, settings, color) {
  const inks = [color.toUpperCase()];
  const files = [], add = (s) => files.push(strToU8(s)), title = safe(name);
  let out = [`<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"><metadata name="Application">BambuStudio-${settings.version}</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><metadata name="Title">IT2 ${title}</metadata><resources><object id="1" type="model" name="${title}"><mesh><vertices>`];
  const more = (s) => { out.push(s); if (out.length > 8000) { add(out.join("")); out = []; } };
  for (let i = 0; i < pos.length; i += 3) more(`<vertex x="${num(pos[i])}" y="${num(pos[i + 1])}" z="${num(pos[i + 2])}"/>`);
  more("</vertices><triangles>");
  for (let t = 0; t < tri.length; t += 3) more(`<triangle v1="${tri[t]}" v2="${tri[t + 1]}" v3="${tri[t + 2]}"/>`);
  more(`</triangles></mesh></object></resources><build><item objectid="1" transform="1 0 0 0 1 0 0 0 1 ${X[size]} ${BED / 2} 0" printable="1"/></build></model>`);
  add(out.join(""));
  const model = new Uint8Array(files.reduce((s, f) => s + f.length, 0));
  files.reduce((o, f) => (model.set(f, o), o + f.length), 0);
  return zipSync({
    "[Content_Types].xml": strToU8(TYPES), "_rels/.rels": strToU8(RELS), "3D/3dmodel.model": model,
    "Metadata/model_settings.config": strToU8(`<?xml version="1.0" encoding="UTF-8"?><config><object id="1"><metadata key="name" value="${title}"/><metadata key="extruder" value="1"/></object><plate><metadata key="plater_id" value="1"/><metadata key="plater_name" value="${title}"/><metadata key="locked" value="false"/><model_instance><metadata key="object_id" value="1"/><metadata key="instance_id" value="0"/><metadata key="identify_id" value="100"/></model_instance></plate></config>`),
    "Metadata/project_settings.config": strToU8(JSON.stringify({ ...settings, filament_colour: inks, filament_multi_colour: inks }, null, 1)),
  }, { level: 6 });
}

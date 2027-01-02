// One Bambu Studio project with everything a setup needs. The ring comes from Ring Studio's own writer and is taken over as it is, all
// other parts are laid on plates here, sorted by color. Parts were tested with different settings; what can be set per part goes to the
// part, what belongs to the filament to an own filament (shroud), and the rest (first layer) is that of the ring.
import { zipSync, unzipSync, gunzipSync, strToU8, strFromU8 } from "../../ring-studio/vendor/fflate.module.js";
import { build3mf, settingsFor, RELS, TYPES, num, BED, STEP } from "../../ring-studio/js/file3mf.js";
import { buildWled } from "../../ring-studio/js/wled3mf.js";
import { lineMesh, piecesOf } from "../../ring-studio/js/wled.js";
import { engrave, insideOf } from "../../ring-studio/js/engrave.js";
import { firstLayer } from "../../ring-studio/js/saved.js";
import { engraved, flip, kindOf, layoutOf, line, loadParts, partList, parts, setArms } from "../../ring-studio/js/ring.js";

export const CLEAR = "#E8EEF2";
// settings of the finished print files where they differ from those of the ring
const CALM = { infill_wall_overlap: "15%", initial_layer_line_width: "0.5", min_bead_width: "85%", wall_generator: "classic", initial_layer_flow_ratio: "1" };
const STRONG = { ...CALM, sparse_infill_density: "25%", sparse_infill_pattern: "grid", wall_loops: "6" };
const SHEET = { ...CALM, layer_height: "0.28", inner_wall_speed: "120,120", outer_wall_speed: "120,120" };
const BEAM = { ...SHEET, wall_loops: "1", sparse_infill_density: "0%", top_shell_layers: "0", bottom_shell_layers: "1", filter_out_gap_fill: "20", minimum_sparse_infill_area: "0", seam_position: "back" };
const SHROUD = [["Shroud, 12 pieces", { ...SHEET, brim_type: "outer_only", brim_width: "5", brim_object_gap: "0.1", wall_generator: "arachne", wall_loops: "2" }], ["Beam A, pull off sideways", BEAM], ["Beam B, pull off sideways", BEAM]];
const SHROUD_FILAMENT = { additional_cooling_fan_speed: "0", close_fan_the_first_x_layers: "3", fan_cooling_layer_time: "30", fan_max_speed: "60", fan_min_speed: "20", nozzle_temperature: "230", slow_down_layer_time: "6" };

const at = (p) => new URL(p, import.meta.url), get = async (u, how) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r[how](); };
const meshes = new Map(); let info, heads, template;
async function mesh(name) {          // as it lies on the bed, middle at 0
  if (!meshes.has(name)) meshes.set(name, (async () => {
    const head = name.startsWith("head-") && name.slice(5), d = head ? (heads ??= await get(at("../../head-studio/model/heads.json"), "json")).heads[head] : (info ??= await get(at("../model/print.json"), "json"))[name];
    const raw = gunzipSync(new Uint8Array(await get(at(head ? `../../head-studio/model/${head}.bin` : `../model/print/${name}.bin`), "arrayBuffer")));
    const pos = new Float32Array(raw.buffer, raw.byteOffset, d.points * 3), tri = new Uint32Array(raw.buffer, raw.byteOffset + d.points * 12, d.triangles * 3), seam = d.seam ? raw.subarray(d.points * 12 + d.triangles * 12) : null;
    return { pos, tri, seam };
  })().catch((e) => { meshes.delete(name); throw e; }));
  return meshes.get(name);
}

// --- plates: a part goes to the first free place, looked for in steps of 2 mm with its real outline
const CELL = 2, N = BED / CELL, EDGE = 3, ROOM = 2;     // free rim of the bed and room around every part, in cells
const outlines = new Map();
function outline(name, { pos, tri }, turned) {
  const key = name + turned; if (outlines.has(key)) return outlines.get(key);
  const x = (i) => (turned ? -pos[3 * i + 1] : pos[3 * i]), y = (i) => (turned ? pos[3 * i] : pos[3 * i + 1]), b = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length / 3; i++) { b[0] = Math.min(b[0], x(i)); b[1] = Math.min(b[1], y(i)); b[2] = Math.max(b[2], x(i)); b[3] = Math.max(b[3], y(i)); }
  const w = Math.ceil((b[2] - b[0]) / CELL) + 1, h = Math.ceil((b[3] - b[1]) / CELL) + 1, on = new Uint8Array(w * h);
  for (let t = 0; t < tri.length; t += 3) {
    const p = [0, 1, 2].map((j) => [(x(tri[t + j]) - b[0]) / CELL, (y(tri[t + j]) - b[1]) / CELL]), lo = Math.floor(Math.min(...p.map((q) => q[1]))), hi = Math.floor(Math.max(...p.map((q) => q[1])));
    for (let r = lo; r <= hi; r++) { // every cell the triangle touches in this row
      let from = Infinity, to = -Infinity;
      for (let j = 0; j < 3; j++) { const [ax, ay] = p[j], [cx, cy] = p[(j + 1) % 3], u = Math.max(0, Math.min(1, cy === ay ? 0 : (r - ay) / (cy - ay))), v = Math.max(0, Math.min(1, cy === ay ? 1 : (r + 1 - ay) / (cy - ay))); if (Math.max(ay, cy) < r || Math.min(ay, cy) > r + 1) continue; for (const k of [u, v]) { const q = ax + (cx - ax) * k; from = Math.min(from, q); to = Math.max(to, q); } }
      for (let c = Math.floor(from); c <= Math.floor(to); c++) on[r * w + c] = 1;
    }
  }
  const o = { w, h, b, on }; outlines.set(key, o); return o;
}
const emptyBed = () => { const g = new Uint8Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (x < EDGE || y < EDGE || x >= N - EDGE || y >= N - EDGE || (x < 11 && y < 16)) g[y * N + x] = 1; return g; }; // the corner the printer keeps free is 18 x 28 mm
function lay(bed, o) {
  const fits = (x0, y0) => { for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) if (o.on[y * o.w + x] && bed[(y0 + y) * N + x0 + x]) return false; return true; };
  for (let y = 0; y + o.h <= N; y++) for (let x = 0; x + o.w <= N; x++) if (fits(x, y)) {
    for (let r = 0; r < o.h; r++) for (let c = 0; c < o.w; c++) if (o.on[r * o.w + c]) for (let p = -ROOM; p <= ROOM; p++) for (let q = -ROOM; q <= ROOM; q++) { const Y = y + r + p, X = x + c + q; if (X >= 0 && Y >= 0 && X < N && Y < N) bed[Y * N + X] = 1; }
    return [x * CELL - o.b[0], y * CELL - o.b[1]];
  }
  return null;
}
// list: [{ mesh, name, color, set }] big ones first -> [{ color, list: [{ ..., x, y, turned }] }]
async function plan(list, mesh) {
  const plates = [];
  for (const p of list) {
    const m = await mesh(p.mesh); let done = false;
    for (const plate of [...plates.filter((q) => q.color === p.color), null]) {
      const q = plate || { color: p.color, bed: emptyBed(), list: [] };
      for (const turned of [false, true]) { const s = lay(q.bed, outline(p.mesh, m, turned)); if (s) { if (!plate) plates.push(q); q.list.push({ ...p, x: s[0], y: s[1], turned }); done = true; break; } }
      if (done) break;
    }
    if (!done) throw new Error(`${p.name} does not fit on a plate`);
    await new Promise((r) => setTimeout(r));
  }
  return plates;
}
const counted = (list) => { const n = new Map(); for (const p of list) n.set(p.name, (n.get(p.name) || 0) + 1); return [...n].map(([k, c]) => `${c}x ${k}`).join(", "); };

// --- the ring by Ring Studio, plain or with its design
async function ringFile(s) {
  if (s.art) { const { ringProject } = await import("./ringart.js"); return ringProject(s); }
  const art = { arms: s.cams, place: s.place, shape: s.shape, wled: s.light === "wled" }, name = layoutOf(art); await loadParts(name); setArms(name); line.through = line.lit = false; line.front = true;
  template ??= await get(at("../../ring-studio/model/settings.json"), "json");
  const all = partList().map(flip).sort((a, b) => a - b), color = s.color.ring;
  if (!art.wled) return build3mf(all.map((n) => { const k = flip(n), m = engrave(parts[kindOf(k)], engraved(n), kindOf(k)); return { n, mesh: m, codes: Array(m.tri.length / 3).fill("") }; }), [color], template, false, "IT2 setup", firstLayer(false));
  const out = all.map((n) => {
    const k = flip(n), kind = kindOf(k), { front, others } = parts[kind];
    return { n, solids: [{ name: "Front", mesh: engrave(front, engraved(n), kind, insideOf(kind, front.at)) }, ...piecesOf([], k).map((b) => ({ name: "Light line", mesh: lineMesh(k, b.a, b.b), clear: true })), ...others.map((o) => ({ name: o.clear ? "Light band" : "Outer wall", mesh: o, clear: !!o.clear }))] };
  });
  return buildWled(out, parts, [color, CLEAR], template, firstLayer(false));
}

// Plates stand in a grid that grows with their number
const columns = (n) => { const q = Math.sqrt(n), r = Math.round(q); return q > r ? r + 1 : r; };
const corner = (i, cols) => [(i % cols) * STEP, -Math.floor(i / cols) * STEP];
const squeeze = (z) => (z < 0.2 ? z / 2 : z - 0.1);     // first layer 0.1 mm instead of 0.2, all others where they were tested (as in wled3mf.js)
const meta = (o) => Object.entries(o).map(([k, v]) => `<metadata key="${k}" value="${v}"/>`).join("");

// what: list from print.js; s: the setup. Returns { bytes, plates: [{ name, color, parts }] }
export async function makeProject(what, s, progress = () => {}) {
  template ??= await get(at("../../ring-studio/model/settings.json"), "json"); progress(0.04);
  const own = s.light === "ring" || s.light === "wled", mm = own ? squeeze : (z) => z, slots = [], slotOf = (color, kind = "pla") => { let i = slots.findIndex((q) => q.color === color && q.kind === kind); if (i < 0) i = slots.push({ color, kind }) - 1; return i + 1; };
  const model = [], items = [], objects = [], plates = []; let id = 0, serial = 100, painted = false;      // items: { xml(x, y), plate }
  const place = (object, instance, plate, x, y, m = "1 0 0 0 1 0 0 0 1") => { items.push({ object, plate, x, y, m }); plates[plate].inst.push(meta({ object_id: object, instance_id: instance, identify_id: (serial += 11) })); };

  if (own) {                         // take the ring's plates over: new numbers, everything else stays
    const z = unzipSync(await ringFile(s)), xml = strFromU8(z["3D/3dmodel.model"]), cfg = strFromU8(z["Metadata/model_settings.config"]), body = xml.slice(xml.indexOf("<resources>") + 11, xml.indexOf("</resources>"));
    // its filaments come first and in the same order: what is painted on a part names them by number
    for (const c of JSON.parse(strFromU8(z["Metadata/project_settings.config"])).filament_colour) slots.push({ color: c.toUpperCase(), kind: "pla" });
    if (s.light === "wled") slots.at(-1).kind = "clear";
    painted = slots.length > (s.light === "wled" ? 2 : 1);
    model.push(body); id = Math.max(...[...body.matchAll(/<object id="(\d+)"/g)].map((m) => +m[1]));
    const old = [...cfg.matchAll(/<plate>(.*?)<\/plate>/gs)].map((m) => ({ name: m[1].match(/plater_name" value="([^"]*)"/)[1], inst: [...m[1].matchAll(/object_id" value="(\d+)"\/><metadata key="instance_id" value="(\d+)"/g)].map((q) => [+q[1], +q[2]]) }));
    old.forEach((p) => plates.push({ name: `Ring: ${p.name[0].toLowerCase()}${p.name.slice(1)}`, color: s.color.ring, inst: [], count: p.inst.length }));
    const seen = new Map(), where = new Map();
    for (const m of xml.matchAll(/<item objectid="(\d+)" transform="([^"]+)"/g)) { const o = +m[1], i = seen.get(o) || 0; seen.set(o, i + 1); where.set(`${o}-${i}`, m[2].split(" ")); }
    old.forEach((p, i) => p.inst.forEach(([o, k]) => { const t = where.get(`${o}-${k}`), [cx, cy] = corner(i, columns(old.length)); place(o, k, i, +t[9] - cx, +t[10] - cy, t.slice(0, 9).join(" ")); }));
    objects.push(cfg.slice(cfg.indexOf("<config>") + 8, cfg.indexOf("<plate>")));
  }
  progress(0.3);

  const write = async (name, m) => { // one object per part that is different; all copies use it
    const { pos, tri, seam } = m, me = ++id; let out = [`<object id="${me}" type="model" name="${name}"><mesh><vertices>`];
    const go = () => { model.push(out.join("")); out = []; };
    for (let i = 0; i < pos.length; i += 3) { out.push(`<vertex x="${num(pos[i])}" y="${num(pos[i + 1])}" z="${num(mm(pos[i + 2]))}"/>`); if (out.length > 8000) go(); }
    out.push("</vertices><triangles>");
    for (let t = 0; t < tri.length; t += 3) { out.push(`<triangle v1="${tri[t]}" v2="${tri[t + 1]}" v3="${tri[t + 2]}"${seam?.[t / 3] ? ' paint_seam="8"' : ""}/>`); if (out.length > 8000) go(); }
    out.push("</triangles></mesh></object>"); go(); await new Promise((r) => setTimeout(r)); return me;
  };
  const logo = s.logo && (await (await import("./headart.js")).headMesh(s)), real = async (name) => (logo && name.startsWith("head-") ? logo : mesh(name));     // all heads carry the same design
  const laid = await plan(what.filter((p) => p.mesh !== "shroud").map((p) => ({ ...p, color: p.color.toUpperCase() })), real), ids = new Map(), made = new Map(); progress(0.5);
  for (const [i, p] of laid.entries()) {
    const n = plates.push({ name: counted(p.list), color: p.color, inst: [], count: p.list.length }) - 1;
    for (const q of p.list) {
      const key = q.mesh + p.color; if (!ids.has(key)) { const me = await write(q.name, await real(q.mesh)); ids.set(key, me); objects.push(`<object id="${me}">${meta({ name: q.name, extruder: slotOf(p.color), ...(q.strong ? STRONG : CALM) })}</object>`); }
      const me = ids.get(key), k = made.get(me) || 0; made.set(me, k + 1); place(me, k, n, q.x, q.y, q.turned ? "0 1 0 -1 0 0 0 0 1" : undefined);
    }
    progress(0.5 + (0.3 * (i + 1)) / laid.length);
  }
  const sheet = what.find((p) => p.mesh === "shroud");
  if (sheet) {
    const n = plates.push({ name: "Shroud, 12 pieces", color: sheet.color, inst: [], count: 12, bed: "Textured PEI Plate" }) - 1, e = slotOf(sheet.color.toUpperCase(), "shroud");
    for (const [i, [name, set]] of SHROUD.entries()) { const me = await write(name, await mesh(`shroud-${i}`)); objects.push(`<object id="${me}">${meta({ name, extruder: e, ...set })}</object>`); place(me, 0, n, 0, 0); }
  }
  progress(0.85);

  // settings: those of the ring, one filament for each color; the shroud has its own, printed hotter and with less fan
  const colors = slots.map((q) => q.color.toUpperCase()), set = settingsFor(template, colors, false, plates.length, own ? firstLayer(false) : null, own);
  slots.forEach((q, i) => {
    if (q.kind !== "shroud") return;
    for (const [k, v] of Object.entries(SHROUD_FILAMENT)) { const each = template.settings[k].length; for (let j = 0; j < each; j++) set[k][i * each + j] = v; }
    set.different_settings_to_system[i + 1] = Object.keys(SHROUD_FILAMENT).sort().join(";");
  });
  if (s.light === "wled") { set.wipe_tower_x = plates.map(() => "191"); set.wipe_tower_y = plates.map(() => "193"); }
  set.enable_prime_tower = s.light === "wled" || painted ? "1" : "0";     // only the fronts of a WLED or painted ring have more than one filament on a plate

  const cols = columns(plates.length), head = `<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"><metadata name="Application">BambuStudio-${template.settings.version}</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><metadata name="Title">IT2 setup</metadata><resources>`;
  // items in the order of their number within an object, as the plates count them
  const build = items.map((q) => { const [cx, cy] = corner(q.plate, cols); return `<item objectid="${q.object}" transform="${q.m} ${num(q.x + cx)} ${num(q.y + cy)} 0" printable="1"/>`; }).join("");
  const plateXml = plates.map((p, i) => `<plate>${meta({ plater_id: i + 1, plater_name: p.name, locked: "false", ...(p.bed ? { bed_type: p.bed } : {}) })}${p.inst.map((q) => `<model_instance>${q}</model_instance>`).join("")}</plate>`).join("");
  const text = [head, ...model, `</resources><build>${build}</build></model>`].map((q) => strToU8(q)), all = new Uint8Array(text.reduce((n, q) => n + q.length, 0)); text.reduce((o, q) => (all.set(q, o), o + q.length), 0);
  const bytes = zipSync({ "[Content_Types].xml": strToU8(TYPES), "_rels/.rels": strToU8(RELS), "3D/3dmodel.model": all, "Metadata/model_settings.config": strToU8(`<?xml version="1.0" encoding="UTF-8"?><config>${objects.join("")}${plateXml}</config>`), "Metadata/project_settings.config": strToU8(JSON.stringify(set, null, 1)) }, { level: 6 });
  progress(1);
  return { bytes, plates: plates.map(({ name, color, count }) => ({ name, color, count })) };
}

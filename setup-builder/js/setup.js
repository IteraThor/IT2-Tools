// A setup: what people can pick, what goes together, and everything it consists of. The 3D picture, the print file, the parts list and
// the assembly all read from here, so they cannot disagree.
import { ARMS, layoutOf } from "../../ring-studio/js/ring.js";
import { clean, cleanLogo, pack, unpack } from "./artlink.js";
import { BOARDS, FOAMS, SURROUNDS } from "./boards.js";
import { FLOORS, LOOKS, lookOf } from "./walls.js";

export const SIZES = { low: { name: "Small", mm: 269 }, medium: { name: "Medium", mm: 319 }, long: { name: "Large", mm: 369 } };   // total height, measured on the models
export const LIGHTS = { ring: "IT2 light ring", wled: "IT2 WLED ring", corona: "Target Corona", plasma: "Winmau Plasma" };
export const SHAPES = { "": "Round", flat: "Flat top", open: "Open top", wide: "Extra wide open top", below: "Open bottom", widebelow: "Extra wide open bottom" };
export const PLACES = { "": "11", flipped: "6", bottom: "3", top: "20" };      // the segment one of three arms points at
export const START = { cams: 3, size: "medium", kind: "insert", light: "ring", shape: "", place: "", shroud: false, wall: "wall", mount: "plain", look: "paint", floor: "polished", board: "classic", foam: "plain", color: { arm: "#2B2D31", lid: "#FF5B1F", ring: "#2B2D31", shroud: "#F4F2EC", wall: LOOKS.paint.color, floor: FLOORS.polished.color, foam: FOAMS[0][1] }, glow: "", art: null, logo: null };   // look, floor: what the wall and the floor are made of (walls.js), board, foam: how board and surround look (boards.js), art: the design of an IT2 ring (ringart.js), logo: that of the heads (headart.js), null = plain
export const isOwn = (s) => s.light === "ring" || s.light === "wled";

// What does not go together, with the reason people see. null = fine
export function blocked(s, key, v) {
  const t = { ...s, [key]: v };
  if (key === "cams" && v === 4 && !isOwn(s)) return "Bought rings are made for 3 cams";
  if (key === "shape" && v && !isOwn(s)) return "Only for the IT2 rings";
  if (key === "shroud" && v && !isOwn(s)) return "Only for the IT2 rings";
  if (key === "shroud" && v && s.shape) return "Only for the round ring so far";
  if (key === "place" && s.cams === 4) return "4 cams always stand as an X";
  if (key === "mount" && v === "rotating") { if (s.wall !== "plate") return "Needs the baseplate"; if (s.cams === 3 && s.place === "bottom") return "Does not fit with an arm straight down"; }
  return null;
}
// Brings a setup in order after a change: what was picked last stays, the rest follows. Returns the changed setup and what had to follow.
export function settle(s, key) {
  const t = structuredClone(s), told = [];
  if (!isOwn(t)) { if (t.cams === 4) { if (key === "cams") { t.light = "ring"; told.push("Light is now the IT2 light ring, bought rings take 3 cams"); } else { t.cams = 3; told.push("Now 3 cams, bought rings are made for 3"); } } if (t.shape) { if (key === "shape") { t.light = "ring"; } else t.shape = ""; } }
  if (t.cams === 4) t.place = "";
  if (t.cams === 3 && t.shape) {     // a flat or open ring needs its arm at the 3, one open at the bottom at the 20
    const need = /below$/.test(t.shape) ? "top" : "bottom";
    if (t.place !== need) { if (key === "place") { t.shape = ""; told.push("Ring is round again, this shape needs another arm position"); } else { t.place = need; told.push(`One arm now points at the ${PLACES[need]}, this ring needs that`); } }
  }
  if (t.shroud && (!isOwn(t) || t.shape)) { if (key === "shroud") { if (!isOwn(t)) t.light = "ring"; t.shape = ""; told.push("Ring is now a round IT2 ring, the shroud needs it"); } else { t.shroud = false; told.push("Without shroud, it only fits the round IT2 rings"); } }
  const no = t.mount === "rotating" && blocked(t, "mount", "rotating"); if (no) { t.mount = "plain"; told.push(t.wall === "plate" ? "Without the rotating mount, it does not fit with an arm straight down" : "Without the rotating mount, it needs the baseplate"); }
  return [t, told];
}
export const layout = (s) => layoutOf({ arms: s.cams, place: s.place, shape: isOwn(s) ? s.shape : "", wled: s.light === "wled" });
export const arms = (s) => { const { legs, turn } = ARMS[layout(s)]; return legs.map((k) => (k + turn) * 30); };   // degrees clockwise from the top, seen from the front

// Setup in the address: short, and old links stay readable
const LIST = { cams: [3, 4], size: Object.keys(SIZES), kind: ["insert", "tapping"], light: Object.keys(LIGHTS), shape: Object.keys(SHAPES), place: Object.keys(PLACES), shroud: [false, true], wall: ["wall", "plate"], mount: ["plain", "rotating"] };
export const toLink = (s) => Object.entries(LIST).map(([k, l]) => l.indexOf(s[k])).join("") + "-" + ["arm", "lid", "ring", "shroud"].map((k) => s.color[k].slice(1).toLowerCase()).join("-") + (s.glow ? "-" + s.glow.slice(1).toLowerCase() : "") + (s.look === START.look && s.color.wall === START.color.wall ? "" : `_${LOOKS[s.look].n}${s.color.wall.slice(1).toLowerCase()}`) + (s.floor === START.floor && s.color.floor === START.color.floor ? "" : `_f${FLOORS[s.floor].n}${s.color.floor.slice(1).toLowerCase()}`) + (s.board === START.board ? "" : `_b${BOARDS[s.board].n}`) + (s.foam === START.foam && s.color.foam === START.color.foam ? "" : `_s${SURROUNDS[s.foam].n}${s.color.foam.slice(1).toLowerCase()}`) + (s.art && isOwn(s) ? "." + pack(clean(s.art)) : "") + (s.logo ? "~" + pack(cleanLogo(s.logo)) : "");
export function fromLink(text) {
  const m = /^([0-9]{9})((?:-[0-9a-f]{6}){4,5})(?:_([0-9])([0-9a-f]{6}))?(?:_f([0-9])([0-9a-f]{6}))?(?:_b([0-9]))?(?:_s([0-9])([0-9a-f]{6}))?(?:\.([\w-]{1,12000}))?(?:~([\w-]{1,12000}))?$/.exec(text || ""); if (!m) return null;
  const s = structuredClone(START), c = m[2].slice(1).split("-").map((q) => "#" + q.toUpperCase());
  Object.entries(LIST).forEach(([k, l], i) => { s[k] = l[+m[1][i]] ?? s[k]; }); ["arm", "lid", "ring", "shroud"].forEach((k, i) => (s.color[k] = c[i])); s.glow = c[4] || ""; if (m[4]) { s.look = lookOf(LOOKS, m[3], "plaster"); s.color.wall = "#" + m[4].toUpperCase(); } if (m[6]) { s.floor = lookOf(FLOORS, m[5], START.floor); s.color.floor = "#" + m[6].toUpperCase(); } if (m[7]) s.board = lookOf(BOARDS, m[7], START.board); if (m[9]) { s.foam = lookOf(SURROUNDS, m[8], START.foam); s.color.foam = "#" + m[9].toUpperCase(); } s.art = m[10] ? unpack(m[10], clean) : null; s.logo = m[11] ? unpack(m[11], cleanLogo) : null;
  return settle(s, "shape")[0];
}

// Printed parts: grams and minutes of one piece on a shared plate, from the sliced project files (README); the ring as a whole, by layout.
const HEAD = { low: [30, 54], medium: [44, 75], long: [60, 98] }, PLATE = 7;      // minutes every plate needs before it starts
// What a design adds to its ring: { min, colors: the other filaments }. Needs a page to draw on, so the page brings it (ringart.js)
let artCost = () => null; export const costOfArt = (f) => { artCost = f; };
let rings = {}; export const loadRings = async () => { rings = await (await fetch(new URL("../model/rings.json", import.meta.url))).json(); };
export function printed(s) {
  const n = s.cams, c = s.color, list = [], add = (mesh, name, qty, color, [g, min], more = {}) => list.push({ mesh, name, qty, color, g: g * qty, min: min * qty, ...more });
  const how = s.kind === "insert" ? "heat insert" : "self-tapping";
  add(`head-${s.size}-${s.kind}`, `Head, ${SIZES[s.size].name}`, n, c.arm, HEAD[s.size], { id: "head", note: how + (s.logo ? ", your design" : "") });
  add(`leg-${s.kind}`, "Leg", n, c.arm, [55, 99], { id: "leg", note: how });
  add("lid", "Lid with lens hood", n, c.lid, [9.6, 20], { id: "lid" });
  if (s.shroud) { add("shoe", "Back shoe", n, c.lid, [4.2, 8], { id: "shoe" }); add("shoe-slot", "Front shoe with slot", n, c.lid, [4.6, 8], { id: "shoe-slot" }); } else add("shoe", "Shoe", 2 * n, c.lid, [4.2, 8], { id: "shoe" });
  if (s.light === "corona") { add("corona-bottom", "Corona adapter, bottom", n, c.ring, [7, 11], { id: "corona-bottom" }); add("corona-top", "Corona adapter, top", n, c.ring, [7.6, 12], { id: "corona-top" }); }
  if (isOwn(s)) { const r = rings[layout(s)] || [0, 0], a = s.art && artCost(s); list.push({ ring: true, id: "ring", name: LIGHTS[s.light], qty: 1, color: c.ring, more: a?.colors, inks: a?.g, g: r[0] + (r[2] || 0), min: r[1] + (a?.min || 0), clear: r[2] || 0, note: SHAPES[s.shape].toLowerCase() + (a ? `, your design${a.colors.length ? `, ${a.colors.length + 1} colors` : ""}` : "") }); }
  if (s.shroud) list.push({ mesh: "shroud", id: "shroud", name: "Shroud", qty: 12, color: c.shroud, g: 490, min: 672, note: "12 pieces, one plate" });
  if (s.mount === "rotating") for (const [m, name, g, min] of [["mount-disc", "disc", 29, 60], ["mount-cradle", "cradle", 11, 16], ["mount-hook", "hook", 6, 9]]) add(m, `Rotating mount, ${name}`, 1, c.arm, [g, min], { id: m, strong: true });
  return list;
}
// the same by filament, the most used first: [{ color ("clear" = the clear one), g, parts: [words], ids }]
const WORDS = { head: ["head", "heads"], leg: ["leg", "legs"], lid: ["lid", "lids"], "shoe-slot": ["front shoe", "front shoes"], "corona-bottom": ["bottom adapter", "bottom adapters"], "corona-top": ["top adapter", "top adapters"], shroud: ["shroud piece", "shroud pieces"] };
export function filaments(s) {
  const all = new Map(), put = (color, g, words, id) => { const k = color.toUpperCase(); if (!all.has(k)) all.set(k, { color: color === "clear" ? color : k, g: 0, parts: [], ids: [] }); const f = all.get(k); f.g += g; f.parts.push(words); f.ids.push(id); };
  let mount = false;
  for (const p of printed(s)) {
    if (p.ring) { const inks = p.inks || [], rest = p.g - p.clear - inks.reduce((a, g) => a + g, 0); put(p.color, rest, `light ring, ${SHAPES[s.shape].toLowerCase()}`, p.id); inks.forEach((g, i) => put(p.more[i], g, "design of the ring", p.id)); if (p.clear) put("clear", p.clear, "light band of the ring", p.id); continue; }
    if (p.strong) { put(p.color, p.g, mount ? "" : "rotating mount", p.id); mount = true; continue; }
    const w = WORDS[p.id] || (s.shroud ? ["back shoe", "back shoes"] : ["shoe", "shoes"]); put(p.color, p.g, `${p.qty} ${w[p.qty === 1 ? 0 : 1]}`, p.id);
  }
  return [...all.values()].map((f) => ({ ...f, parts: [...new Set(f.parts.filter(Boolean))] })).sort((a, b) => b.g - a.g);
}
// the same as single pieces for the plates, big ones first
export const pieces = (s) => printed(s).filter((p) => p.mesh).flatMap((p) => (p.mesh === "shroud" ? [p] : Array.from({ length: p.qty }, () => ({ mesh: p.mesh, name: p.note && /^(Head|Leg)/.test(p.name) ? `${p.name} (${p.note.split(",")[0]})` : p.name, color: p.color, strong: p.strong }))));
export const totals = (s) => { const l = printed(s); return { mm: SIZES[s.size].mm, g: l.reduce((a, p) => a + p.g, 0), min: l.reduce((a, p) => a + p.min, 0) + 3 * PLATE }; };

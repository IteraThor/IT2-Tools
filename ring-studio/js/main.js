import { createView, TEX_PAD } from "./view.js";
import { LEN, isEnd, lenOf, startOf, setArms, within, way, partList, layoutOf, legNames, kindOf, onJoint, hourAt, clockAt, later, hasHour, angleAt, turnAt, fromAngle, wayAt, ARMS, BAND, FLAT_V0, FLAT_V1, line, artTop, wordTop, wordMid, sceneOf } from "./ring.js";
import { fitWord, fitSeams, forgetFits } from "./fit.js";
import { seatsFor, makeRoom, isHidden, placesFor, repeatFor } from "./seats.js";
import { FONTS, closest, fontCss, boxOf, copiesOf, drawPattern, drawItems, isClear, partsOf, lineOf, forgetFonts, closedLine, litAreas } from "./art.js";
import { LIT_MOST, onArm } from "./lit.js";
import { PATTERNS, PALETTES, CALM } from "./patterns.js";
import { OWN, isOwn, nameOf, addFont, dropFont, restoreFonts } from "./ownfonts.js";
import { estimate, usedInks, makeFile } from "./print.js";
import { firstLayer } from "./saved.js";
import { createGuide } from "./guide.js";
import { createWelcome } from "./welcome.js";
import { plates } from "./file3mf.js";
import { isClosed } from "./wled.js";
import { wledPlates } from "./wled3mf.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k.startsWith("on") ? e.addEventListener(k.slice(2), v) : k in e && k !== "style" ? (e[k] = v) : e.setAttribute(k, v);
  e.append(...kids.filter((x) => x != null));
  return e;
};
const icon = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
const iconButton = (label, d, onclick, cls = "round") => el("button", { className: cls, title: label, "aria-label": label, innerHTML: icon(d), onclick });
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const root = document.documentElement;

// ---------------------------------------------------------------- what is on the ring
// own = the person chose the colors; font = one font for all words; gone = hours without a word
// wled = the WLED ring; line = its light runs on behind the words; glow = color of the light in the picture (none = aurora, drifting colors); front, side = false: no light at the front or the outside;
// plan = the arrangement of the words, { id, texts }: its words have a slot (which text) and get their place from it; free = moved by hand, sized, inked = own size, own color;
// back = what the normal ring had and the WLED ring cannot have, for the way back; wide = the design that waits until the front light is off again
let art = { arms: 3, colors: [...PALETTES[0]], own: false, pattern: null, items: [] };
const ui = { tool: "pattern", color: 1, sel: null, copy: 0, night: false, fine: false };
const KEY = "it2-ring-studio-2";
const past = [], future = [];
let saved = JSON.stringify(art), nextId = 1;

const selected = () => art.items.find((i) => i.id === ui.sel) || null;
const newId = () => nextId++;
const design = (id) => PATTERNS.find((p) => p.id === id);
// Words that belong to an hour (hour = from the design, at = added with +) stand on it; clock = where that hour of the
// design is with these arms (see seats.js). Where there is a joint, fit.js puts it between two letters.
const clockOf = (it, a) => it.clock ?? seatsFor(layoutOf(a), [it.hour])(it.hour).clock;
const spotOf = (it, a) => hourAt(it.hour === undefined ? it.at : clockOf(it, a));
// puts them there; true when something moved
const setLine = (a) => { line.front = a.front !== false; line.lit = !!(a.wled && a.lit); line.through = !!(a.wled && a.line && line.front && !a.lit); };
const seat = (a = art) => { setLine(art); return seatIn(a); };
const seatIn = (a) => within(layoutOf(a), () => seatNow(a));
function seatNow(a) {
  let moved = false;
  for (const it of a.items) {
    if (it.type !== "text" || (it.hour ?? it.at) === undefined) continue;
    const u = spotOf(it, a), { off, open } = way.wled ? fitSeams(it, u) : onJoint(u) ? fitWord(it) : { off: 0, open: 0 };
    if (Math.abs(u - it.u) + Math.abs(off - (it.off || 0)) + Math.abs(open - (it.open || 0)) > 0.01) Object.assign(it, { u, off, open }), (moved = true);
  }
  return moved;
}
// The art with another design on it. A design brings words for some hours of the clock; words the person
// wrote stay at their hour in the look of the new design, and words that were moved stay as they are.
const dressed = (a, id, pattern) => within(layoutOf(a), () => dressedNow(a, id, pattern));
function dressedNow(a, id, pattern = { id, size: 1, seed: 4 }) {
  const d = design(id);
  if (a.plan) return { ...a, colors: a.own || !d ? a.colors : [...((a.wled && d.wled?.colors) || d.colors)], pattern: d ? pattern : null, items: planned(a, d) };
  const loose = a.items.filter((i) => i.hour === undefined).map((i) => ({ ...i })), mine = a.items.filter((i) => i.mine && i.hour !== undefined), gone = a.gone || [];
  const far = (u) => loose.every((k) => copiesOf(k).every((q) => Math.abs(wrapU(q.u - u)) > 45));
  seat({ ...a, items: loose });
  const look = d?.words || [], main = look[0], spec = [...look], has = new Set(look.map((w) => w[2]));
  for (const m of mine) if (!has.has(m.hour)) spec.push(main ? [m.text, main[1], m.hour, main[3], main[4]] : [m.text, m.font, m.hour, m.size, m.color]);
  const seatOf = seatsFor(layoutOf(a), spec.map((w) => w[2])), words = [], taken = new Set(), first = (w) => (mine.some((m) => m.hour === w[2]) ? 0 : 1);
  for (const [text, font, hour, size, color] of spec.sort((x, y) => first(x) - first(y))) {
    const own = mine.find((m) => m.hour === hour), { clock, repeat } = seatOf(hour);
    if (gone.includes(hour) || taken.has(clock)) continue;
    const it = { id: 1000 + hour, type: "text", text: own?.text ?? text, font: a.font || font, u: 0, v: BAND / 2, size, rot: 0, color, repeat, hour, clock, mine: !!own };
    seat({ ...a, items: [it] });
    if (!copiesOf(it).every((q) => far(q.u)) || (way.shape && !own && isHidden(it))) continue;
    taken.add(clock);
    words.push(it);
  }
  return { ...a, colors: a.own || !d ? a.colors : [...((a.wled && d.wled?.colors) || d.colors)], pattern: d ? pattern : null, items: [...words, ...loose] };
}
// The words of an arrangement, in the look of the design. Only what the person changed by hand stays as it is.
function planned(a, d) {
  const { id, texts } = a.plan, look = d?.words[0], had = (n) => a.items.find((i) => i.slot === n);
  const word = (n) => {
    const was = had(n), like = was || a.items.find((i) => i.slot !== undefined), text = texts[n] || "", font = a.font || look?.[1] || was?.font || "Righteous";
    if (was?.free) return { ...was, text, font };
    let fresh = 2000 + n;
    while (a.items.some((i) => i.id === fresh)) fresh += 20;
    return { id: was?.id ?? fresh, type: "text", slot: n, text, font, u: 0, v: BAND / 2, size: (like?.sized ? like.size : look?.[3]) ?? like?.size ?? 9, rot: was?.sized ? was.rot || 0 : 0, color: Math.min(a.wled ? 2 : 3, (like?.inked ? like.color : look?.[4]) ?? like?.color ?? bestInk(a)), ...(like?.sized && { sized: true }), ...(like?.inked && { inked: true }) }; // a new word looks like the others
  };
  const items = spotsOf(a, id).map((spot, n) => (texts[n]?.trim() ? (had(n)?.free ? word(n) : { ...word(n), ...(id === "repeat" ? repeatFor(word(n)) : spot) }) : null)).filter(Boolean);
  seat({ ...a, items });
  return items;
}
// Places the person picked: { h, forced }. With another ring an arm may be there: then the nearest free hour, unless the
// person wanted it behind an arm (forced).
const behind = (h) => isHidden({ type: "text", text: "IT2", font: "Righteous", u: hourAt(h), v: BAND / 2, size: 9 });
function ownSpots(list) {
  const taken = new Set();
  return list.map(({ h, forced }) => {
    const at = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6].map((d) => (h + d + 12) % 12).find((k) => hasHour(k) && !taken.has(k) && (forced || !behind(k))) ?? h;
    taken.add(at);
    return { at, repeat: 1 };
  });
}
// its places with this ring: hour and number of copies for each text
const spotsOf = (a, id) => within(layoutOf(a), () => (id === "own" ? ownSpots(a.plan?.at || []) : id === "repeat" ? [repeatFor(a.items.find((i) => i.slot === 0 && i.text.trim()) || { type: "text", text: "IT2 2027", font: "Righteous", u: 0, v: BAND / 2, size: 9 })] : placesFor(layoutOf(a), id)));
const snapshot = () => JSON.stringify(art);

// one step for undo; call after a change is complete
let armNote = false;                 // said once, until no backlit word is on an arm any more
function commit() {
  const many = art.plan?.id === "repeat" && art.items.find((i) => i.slot === 0 && !i.free && i.text.trim());
  if (many) Object.assign(many, within(layoutOf(art), () => repeatFor(many))); // a longer word repeats less often
  if (seat()) repaintAll();
  const now = snapshot();
  if (now === saved) return;
  past.push(saved);
  if (past.length > 80) past.shift();
  future.length = 0;
  saved = now;
  store();
  buttons();
  const on = onArm(litAreas(art));
  if (on && !armNote) say("A camera arm covers this spot, and the letters stay darker at the outer edge there.", 6000);
  armNote = on;
}
function travel(from, to) {
  if (!from.length) return;
  to.push(saved);
  saved = from.pop();
  art = JSON.parse(saved);
  if (!selected()) leave();
  store();
  syncArms();
  spools();
  tray();
  buttons();
}
function store() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ art, night: ui.night }));
  } catch { /* full or blocked: the art simply is not there next time */ }
}
function restore() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!s?.art?.colors) return;
    art = s.art;
    delete art.flat;
    for (const i of [art, ...art.items]) delete i.slant; // older versions could slant words
    art.items = art.items.filter((i) => i.type === "text"); // older versions had drawings
    for (const i of [art, ...art.items]) if (i.font) i.font = closest(i.font);
    if (art.pattern && !design(art.pattern.id)) art = dressed(art, null); // a design that is no longer offered: words and colors of the user stay
    nextId = Math.max(0, ...art.items.map((i) => i.id < 1000 ? i.id : 0)) + 1;
    ui.night = !!s.night;
    saved = snapshot();
    return true;
  } catch { /* unreadable: start fresh */ }
}

// ---------------------------------------------------------------- painting the 3D ring
let view, under = [];
const todo = new Set();
let trial = null;                    // pattern under the pointer, only shown
let moving = null;                   // a word being dragged: the art gives way to it only once it stays, that keeps it quick
const shown = () => { const a = trial || art; return moving ? { ...a, moving } : a; };
function settle() { const it = moving; moving = null; if (it) repaint(partsOf(it)); }
function paintPartNow(k, patternToo) {
  const { canvas, ctx } = view.paint[k], long = lenOf(k), px = canvas.width / (long + 2 * TEX_PAD), a = shown();
  const u0 = startOf(k) - TEX_PAD, u1 = u0 + long + 2 * TEX_PAD;
  if (patternToo || under[k]?.canvas.width !== canvas.width) {
    if (under[k]?.canvas.width !== canvas.width) under[k] = el("canvas", { width: canvas.width, height: canvas.height }).getContext("2d", { willReadFrequently: true });
    under[k].setTransform(px, 0, 0, px, -u0 * px, TEX_PAD * px);
    drawPattern(under[k], a, a.colors, u0, u1);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(under[k].canvas, 0, 0);
  ctx.setTransform(px, 0, 0, px, -u0 * px, TEX_PAD * px);
  drawItems(ctx, a, a.colors, u0, u1);
  view.painted(k);
}
let patternDirty = false, paintRaf = 0;
function repaint(parts) {
  for (const k of parts) todo.add(k);
  if (!moving && design(art.pattern?.id)?.quiet) patternDirty = true; // its lines give way to words
  paintRaf ||= requestAnimationFrame(() => {
    paintRaf = 0;
    if (patternDirty) for (const k of partList()) todo.add(k);
    for (const k of todo) if (kindOf(k)) paintPartNow(k, patternDirty);
    todo.clear();
    patternDirty = false;
    view.setBody(shown().colors[0]);
    if (way.wled) { view.setClosed(closedLine(shown())); view.setLit(litAreas(shown())); view.setGlow(art.glow || null, sideOn()); }
    view.setArms(art.armColor || shown().colors[0]); // like the ring, until somebody picks a color for them
    view.setLength(art.armSize || "medium");
  });
}
function repaintAll() {
  seat();
  patternDirty = true;
  repaint([]);
}
// layout of the arms: get that room first, then turn ring, paint and words together
async function syncArms() {
  const n = layoutOf(art);
  $("layout").querySelector("svg").outerHTML = miniRing(n);
  $("layout").querySelector("span").textContent = `${form().name}, ${art.arms} cams${art.wled ? ", WLED" : ""}`;
  if (!$("places").hidden) openPlaces(); // also after undo it shows what is on
  const late = setTimeout(() => say("Loading this ring …"), 700);
  try { await view.prepare(n); } catch (e) { console.error(e); return say("The other scene could not be loaded."); } finally { clearTimeout(late); }
  if (n !== layoutOf(art)) return;
  setArms(n);
  view.show(n);
  repaintAll();
}
// ---- normal or WLED
const GLOWS = [["Aurora", null], ["Warm white", "#FFC98A"], ["White", "#F4F6FF"], ["Red", "#FF2A1E"], ["Orange", "#FF7A14"], ["Yellow", "#FFC814"], ["Green", "#1EE650"], ["Cyan", "#14D2F0"], ["Blue", "#2850FF"], ["Purple", "#8C32FF"], ["Pink", "#FF32A0"]];
const AURORA = ["#28EE94", "#1ABCEE", "#A63FF3", "#EE46B4", "#28EE94"]; // the colors of glowAt() in view.js, for the small pictures
const auroraAt = (f) => { const x = (((f % 1) + 1) % 1) * 4, i = Math.floor(x), h = (k, c) => parseInt(AURORA[k].slice(1 + 2 * c, 3 + 2 * c), 16); return `rgb(${[0, 1, 2].map((c) => Math.round(h(i, c) + (h(i + 1, c) - h(i, c)) * (x - i))).join()})`; };
async function pickKind(on) {
  if (!!art.wled === on) return;
  closePops("places");
  const old = art, id = art.pattern?.id ?? null;
  let next = { ...art }, pattern = art.pattern, inks;
  if (on) {
    if (id && !fits(design(id), { ...art, wled: true })) { pattern = { id: "shift", size: 1, seed: 4 }; next.wide = { pattern: art.pattern }; }
    // with colors of their own the main color of the design stays the main color
    else if (art.own && design(id)?.wled.swap) next.colors = [0, 3, 2, 1].map((i) => art.colors[i]);
    inks = [0, 1, 2, 2];               // a word in the third color takes the second
    Object.assign(next, { wled: true, back: { pattern: art.pattern, colors: art.colors } });
  } else {
    const { back, now } = art;
    delete next.wled; delete next.back; delete next.now; delete next.wide;
    if (back) {
      if (id === now.id) pattern = back.pattern;
      if (JSON.stringify(art.colors) === now.colors) next.colors = back.colors;
      if (back.shape && !art.shape && art.place === now.place) Object.assign(next, { shape: back.shape, place: back.place }); // from the days when the WLED ring was always round
    }
  }
  next.items = next.items.map((i) => ({ ...i, color: inks?.[i.color] ?? i.color }));
  setLine(next);
  const own = next.colors, again = (a) => dressed(a, pattern?.id ?? null, pattern);
  art = again(makeRoom(next, old, next.plan ? [] : again({ ...next, items: next.items.filter((i) => i.hour !== undefined) }).items));
  if (!on && !art.own) art.colors = own;
  if (on) art.now = { id: art.pattern?.id ?? null, colors: JSON.stringify(art.colors) };
  if (ui.color > (on ? 2 : 3)) ui.color = 1;
  if (!selected()) leave();
  commit();
  tray();
  spools();
  await syncArms();
}
let roundPlace;                      // where the person had the arm on the round ring, for the way back from another shape
async function pickArms(arms, place, shape) {
  if (!art.shape) roundPlace = art.place;
  if (arms === 3 && shape) place = placeFor(shape);
  if (layoutOf({ ...art, arms, place, shape }) === layoutOf(art)) return;
  const next = { ...art, arms, place, shape }, again = (a) => dressed(a, art.pattern?.id ?? null, art.pattern);
  art = { ...again(makeRoom(next, art, next.plan ? [] : again({ ...next, items: art.items.filter((i) => i.hour !== undefined) }).items)), colors: art.colors };
  if (!selected()) leave();
  commit();
  await syncArms();
  tray();
  spools();
}
// Three arms: one of them points straight at the 11, 6, 3 or 20 of the board, named as in the IT2 manual.
const PLACES = [{ id: undefined, at: 11, what: "Standard" }, { id: "flipped", at: 6, what: "Turned by 180°" }, { id: "bottom", at: 3, what: "Stand or low ceiling" }, { id: "top", at: 20, what: "Not recommended" }];
// The other rings. With three arms one of them points at the 3 then, or at the 20 if the ring is open at the bottom.
const FORMS = [{ id: undefined, name: "Round", what: "All the way round" }, { id: "flat", name: "Flat top", what: "For low ceilings" }, { id: "open", name: "Open top", what: "Nothing at the top" }, { id: "wide", name: "Extra wide top", what: "Open from arm to arm" }, { id: "below", name: "Open bottom", what: "Nothing below" }, { id: "widebelow", name: "Extra wide bottom", what: "Open from arm to arm" }];
// WLED ring, open top or bottom: the color strip starts at the end of the ring, the hole for its cable sits further along. The extra wide ring is better there
const wider = (a = art) => (a.wled && FORMS.find((f) => f.id === { open: "wide", below: "widebelow" }[a.shape] && f.id)) || null;
const STRIP = "The RGB strip is harder to install in this ring. It should start at the end of the ring, but the cable hole is a little further along, so the cable has to be led back to the start.";
const placeFor = (shape) => (/below$/.test(shape) ? "top" : "bottom");
const form = () => FORMS.find((f) => f.id === (ARMS[layoutOf(art)].shape));
// the ring with its arms, small; the straight one stands out
// spots: words on it, for the arrangements
const miniRing = (n, spots = []) => `<svg viewBox="0 0 40 40" aria-hidden="true">${ARMS[n].shape ? within(n, () => { const a = way.tip ? 12 : 0, p = Array.from({ length: 73 }, (_, i) => wayAt(a + ((LEN - 2 * a) * i) / 72 - (a || i < 72 ? 0 : 0.01))); return `<path d="M${p.map((q) => `${(20 + q.x / 27.2).toFixed(2)} ${(20 - q.y / 27.2).toFixed(2)}`).join("L")}"/>`; }) : '<circle cx="20" cy="20" r="13"/>'}<circle class="f" cx="20" cy="20" r="5"/>${ARMS[n].legs.map((k) => `<path class="cam${k % 3 ? "" : " main"}" d="M20 3.5v7" transform="rotate(${(k + ARMS[n].turn) * 30} 20 20)"/>`).join("")}${within(n, () => spots.flatMap(({ at, repeat }) => Array.from({ length: repeat }, (_, i) => later(hourAt(at), i, repeat))).map((u) => `<path class="word" d="M${[-110, -55, 0, 55, 110].map((d) => { const q = wayAt(u + d); return `${(20 + q.x / 27.2).toFixed(2)} ${(20 - q.y / 27.2).toFixed(2)}`; }).join("L")}"/>`).join(""))}</svg>`;
// Everything about the ring itself in one panel: kind, cameras, shape, and for three arms on the round ring which way they
// stand. It stays open while people try things; every choice draws it again (syncArms).
function openPlaces() {
  const box = $("places"), b = $("layout").getBoundingClientRect(), held = box.contains(document.activeElement) && document.activeElement.dataset.key, first = welcome.on;
  closePops("places");
  if (selected()) finish("places");
  $("note").classList.remove("on");
  const three = art.arms === 3, now = form(), back = art.shape ? roundPlace : art.place, arm = PLACES.find((p) => p.id === art.place) || PLACES[0];
  const tab = (key, text, on, go) => el("button", { "data-key": key, "aria-pressed": String(on), textContent: text, onclick: go });
  const tile = (f) => {
    const place = f.id ? placeFor(f.id) : back, n = layoutOf({ ...art, place, shape: f.id });
    return el("button", { "data-key": f.name, title: f.what, "aria-pressed": String(f === now), innerHTML: `${miniRing(n)}<b>${f.name}</b>`, onclick: () => pickArms(art.arms, place, f.id), onpointerenter: () => view.fetch(n) });
  };
  const next = PLACES[(PLACES.indexOf(arm) + 1) % PLACES.length], better = wider();
  box.replaceChildren(...[
    el("h2", { textContent: "Your setup" }),
    first ? el("p", { className: "sub", textContent: "Choose what you have. You can change it later." }) : null,
    el("div", { className: "seg", role: "group", "aria-label": "Kind of ring" }, tab("normal", "Normal", !art.wled, () => pickKind(false)), tab("wled", "WLED", !!art.wled, () => pickKind(true))),
    el("p", { className: "what", textContent: art.wled ? "With a color strip inside that lights up the front and the outside." : "The standard light ring." }),
    el("div", { className: "seg", role: "group", "aria-label": "Number of cameras" }, ...[3, 4].map((n) => tab(`cams${n}`, `${n} cams`, art.arms === n, () => pickArms(n, art.place, art.shape)))),
    el("div", { className: "shapes", role: "group", "aria-label": "Ring shape" }, ...FORMS.map(tile)),
    el("p", { className: "what", textContent: `${now.what}.${three && art.shape ? ` One arm points at the ${arm.at}${arm.id === "top" ? ", which works but is not recommended" : ""}.` : ""}` }),
    better ? el("div", { className: "hard", role: "note" }, el("p", { textContent: "The RGB strip is harder to install in this ring. We recommend the extra wide one." }), el("button", { "data-key": "better", textContent: `Use ${better.name.toLowerCase()}`, onclick: () => pickArms(art.arms, placeFor(better.id), better.id) })) : null,
    three && !art.shape ? el("button", { className: "turn", "data-key": "turn", onclick: () => pickArms(3, next.id), onpointerenter: () => view.fetch(layoutOf({ ...art, place: next.id })), innerHTML: `${icon(AGAIN)}<span><b>Turn arms</b><small>One points at the ${arm.at}: ${arm.what.toLowerCase()}</small></span>` }) : null,
    el("button", { className: "go", "data-key": "done", textContent: first ? "Start designing" : "Done", onclick: () => (welcome.on ? welcome.finish() : closePops()) }),
  ].filter(Boolean));
  box.hidden = false;
  $("layout").setAttribute("aria-expanded", "true");
  const w = box.offsetWidth;
  box.style.left = `${innerWidth >= 760 ? 24 : clamp(b.left + b.width / 2 - w / 2, 12, innerWidth - w - 12)}px`; // beside the ring where there is room
  box.style.top = `${b.bottom + 12}px`;
  if (held) (box.querySelector(`[data-key="${held}"]`) || box.querySelector(".go")).focus({ preventScroll: true });
}
// change one item and repaint only the parts it was and is on
function change(it, props) {
  const before = partsOf(it);
  Object.assign(it, props);
  if (it.slot !== undefined) {       // a word of an arrangement: remember what was changed by hand
    if ("text" in props) art.plan.texts[it.slot] = it.text;
    if ("u" in props) it.free = true;
    if ("size" in props) it.sized = true;
    if ("color" in props) it.inked = true;
  }
  if ("text" in props) { it.mine = true; seat(); }
  else if ("u" in props) { if (it.hour !== undefined) (art.gone ||= []).push(it.hour); delete it.hour; delete it.clock; delete it.at; delete it.home; it.off = it.open = 0; }  // moved by hand: stays where it is put
  else if ("size" in props || "repeat" in props) { if (it.hour !== undefined) it.at = clockOf(it, art); delete it.hour; delete it.clock; seat(); } // out of the design's hands now
  repaint([...before, ...partsOf(it)]);
}

// ---------------------------------------------------------------- bars
const lum = (h) => [1, 3, 5].reduce((s, i, k) => s + (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2 * [0.2126, 0.7152, 0.0722][k], 0);
const contrast = (a, b) => { const x = lum(a) + 0.05, y = lum(b) + 0.05; return Math.max(x, y) / Math.min(x, y); };
function theme() {
  // the buttons take the first ink of the art that stands out from the bar
  const bar = ui.night ? "#f3efe6" : "#141414", hot = inksNow().map((i) => art.colors[i]).find((c) => contrast(c, bar) > 2.4) || (ui.night ? "#141414" : "#f3efe6");
  root.style.setProperty("--hot", hot);
  root.style.setProperty("--onhot", lum(hot) > 0.22 ? "#141414" : "#ffffff");
  root.classList.toggle("night", ui.night);
  $("lamp").setAttribute("aria-pressed", ui.night);
  $("lamp").setAttribute("aria-label", ui.night ? "Turn on the room light" : "Turn off the room light");
}
function buttons() {
  $("undo").disabled = !past.length;
  $("redo").disabled = !future.length;
  if (!$("guidebox").hidden) guide.draw(); // the test shows the colors of the ring
}
// the WLED ring has one color less: the clear filament takes its place
const inksNow = () => (art.wled ? [1, 2] : [1, 2, 3]);
function spools() {
  const names = ["Ring", "Color 1", "Color 2", "Color 3"];
  $("spools").replaceChildren(...art.colors.slice(0, inksNow().length + 1).map((c, i) => el("button", {
    title: names[i], "aria-label": `${names[i]}, ${c}`, "aria-pressed": String(ui.color === i && selected()?.type === "text" && !line.lit),
    innerHTML: `<svg viewBox="0 0 40 40"><circle class="on" cx="20" cy="20" r="21.5"/><circle cx="20" cy="20" r="17.5" fill="${c}" stroke="none"/>${[16, 14.4, 12.8, 11.2, 9.6].map((r) => `<circle class="wind" cx="20" cy="20" r="${r}"/>`).join("")}<circle class="edge" cx="20" cy="20" r="17.5"/><circle class="hub" cx="20" cy="20" r="6.5"/><path d="M20 20V15.5M20 20l3.9 2.2M20 20l-3.9 2.2" stroke-width="1.6"/></svg>`,
    onclick: (e) => tapSpool(i, e.currentTarget),
  })), ...(art.wled ? [el("button", { className: "glow", title: "Light", "aria-label": `Light, ${[frontOn() && "front", sideOn() && "outside"].filter(Boolean).join(" and ")}, ${art.glow || "aurora"}`, innerHTML: `<svg viewBox="0 0 40 40">${art.glow ? "" : `<linearGradient id="aurora" x2="1" y2="1">${AURORA.slice(0, 4).map((c, i) => `<stop offset="${0.12 + i * 0.25}" stop-color="${c}"/>`).join("")}</linearGradient>`}<circle cx="20" cy="20" r="12" fill="none" stroke="${frontOn() ? art.glow || "url(#aurora)" : "#8a8d90"}" stroke-width="${frontOn() ? 5 : 2}"/>${sideOn() ? `<circle cx="20" cy="20" r="17.5" fill="none" stroke="${art.glow || "url(#aurora)"}" stroke-width="4" opacity=".35"/>` : ""}</svg>`, onclick: openGlow })] : []));
  theme();
}
function tapSpool(i) {
  const s = selected(), takes = s && s.type === "text" && !line.lit; // backlit words have the color of the light
  if (takes && ui.color !== i) {
    ui.color = i;
    if (s) { change(s, { color: i }); commit(); }
    closePops();
    spools();
    return;
  }
  ui.color = i;
  spools();
  openPicker(i);
}

const FILAMENTS = [["Black", "#151515"], ["Charcoal", "#3C3E42"], ["Gray", "#7C7F84"], ["Silver", "#C9CCD0"], ["Bone", "#F3ECDD"], ["White", "#F8F8F6"], ["Dark red", "#7A1F2B"], ["Red", "#D8262C"], ["Orange", "#FF5B1F"], ["Apricot", "#F7964F"], ["Yellow", "#F6C21C"], ["Lemon", "#F7E45A"], ["Forest", "#0E4A36"], ["Green", "#12914A"], ["Lime", "#C6F135"], ["Mint", "#8ED9B8"], ["Teal", "#0F8C8C"], ["Cyan", "#22B8E0"], ["Navy", "#13294B"], ["Blue", "#2B6FE8"], ["Sky", "#A3D3F0"], ["Purple", "#6540B8"], ["Pink", "#FF4F9A"], ["Rose", "#F2B8CF"], ["Brown", "#5B3A26"], ["Terracotta", "#B4532A"], ["Gold", "#E4B45A"], ["Sand", "#E1CDA2"], ["Lilac", "#B79CE0"], ["Olive", "#6B7043"]];
function setColor(i, c) {
  art.own = true;
  art.colors[i] = c;
  repaintAll();
  spools();
  chips();
}
// The light of the WLED ring: where it comes out, and its color. The color is only in the picture, the real one is set in WLED.
// One of the two stays on, without any light it would be the normal ring.
const frontOn = (a = art) => a.front !== false, sideOn = (a = art) => a.side !== false;
const fits = (p, a = art) => !a.wled || !!p.wled && (!p.wled.full || !frontOn(a)); // can the ring have this design?
function setLight(name, on) {
  if (on) delete art[name]; else { art[name] = false; delete art[name === "front" ? "side" : "front"]; }
  setLine(art);
  // a design that needs the whole front makes way for Shift, and comes back if that is still there
  if (art.pattern && !fits(design(art.pattern.id))) { const wide = { pattern: art.pattern, colors: art.colors }; art = { ...dressed(art, "shift"), wide }; }
  else if (!frontOn() && art.wide) {
    const { wide, ...rest } = art;
    art = rest;
    if (art.pattern?.id === "shift") { art = dressed(art, wide.pattern.id, wide.pattern); if (wide.colors) art.colors = wide.colors; }
  }
  if (!selected()) leave();
  repaintAll();
  commit();
  spools();
  tray();
  openGlow();
  showLight(name);
}
// The band around the outside is hidden from the front: the view turns to the side, unless it stands there already. The
// switch for the front turns it back, if nobody moved it in between.
let turned = null;                   // { from, to }: the view before and after
function showLight(name) {
  const g = view.goal, now = () => ({ near: g.near, at: g.at, yaw: g.yaw, pitch: g.pitch, roll: g.roll }), same = turned && JSON.stringify(now()) === JSON.stringify(turned.to);
  if (name === "side" && !same && (Math.abs(g.yaw) < 0.7 || g.near > 0.35)) {
    const from = now(), left = -1.5, d = left - g.at;
    if (view.cam.near < 0.03) view.cam.at = g.at = left; else g.at += d - 2 * Math.PI * Math.round(d / (2 * Math.PI));
    Object.assign(g, { near: 0.12, yaw: -0.95, pitch: 0.12, roll: 0 });
    turned = { from, to: now() };
  } else if (name === "front" && same) { Object.assign(g, turned.from); turned = null; }
  view.wake();
}
function openGlow() {
  closePops("picker");
  const box = $("picker"), set = (c) => { if (c) art.glow = c; else delete art.glow; repaintAll(); chips(); spools(); commit(); openGlow(); };
  const where = (label, on, name) => el("button", { className: "same", "aria-pressed": String(on), onclick: () => setLight(name, !on) }, el("span", { textContent: label }), el("i"));
  box.replaceChildren(el("p", {}, el("b", { textContent: "Light" })),
    where("Front", frontOn(), "front"), where("Outside, on the wall", sideOn(), "side"),
    el("p", { className: "sub" }, el("b", { textContent: "Color" }), el("span", { textContent: "Preview, you set it in WLED" })),
    el("div", { className: "colors lights" }, ...GLOWS.map(([n, c]) => el("button", { title: n, "aria-label": n, "aria-pressed": String(c === (art.glow || null)), style: `background:${c || `conic-gradient(${AURORA.join()})`}`, onclick: () => set(c) }))));
  box.hidden = false;
  const b = $("spools").lastChild.getBoundingClientRect(), w = box.offsetWidth;
  box.style.left = `${clamp(b.left + b.width / 2 - w / 2, 12, innerWidth - w - 12)}px`;
  box.style.top = `${b.top - box.offsetHeight - 16}px`;
}
// the camera arms, by their total height without the baseplate (mm); all arms have the same length
const LENGTHS = [["low", "Small", 268], ["medium", "Medium", 319], ["long", "Large", 369]];
// i: one of the ring's filaments, or null for the camera arms (length and color): those only change in the picture. at: where the click was
function openPicker(i, at) {
  closePops("picker");
  const box = $("picker"), arms = i === null, now = arms ? art.armColor || art.colors[0] : art.colors[i], set = (c) => { if (arms) { art.armColor = c; view.setArms(c); } else setColor(i, c); };
  const own = el("input", { type: "color", value: now, oninput: () => set(own.value), onchange: () => { commit(); openPicker(i, at); } });
  box.replaceChildren(
    ...(arms ? [el("p", {}, el("b", { textContent: "Camera arms" }), el("span", { textContent: "Only a preview" })),
      el("div", { className: "choices lengths", role: "group", "aria-label": "Length of the arms" }, ...LENGTHS.map(([id, name, mm]) => el("button", { "aria-pressed": String(id === (art.armSize || "medium")), onclick: () => { if (id === "medium") delete art.armSize; else art.armSize = id; view.setLength(id); commit(); openPicker(i, at); } }, el("b", { textContent: name }), el("small", { textContent: `${mm} mm` }))))] : []),
    el("div", { className: "colors" }, ...FILAMENTS.map(([n, c]) => el("button", { title: n, "aria-label": n, "aria-pressed": String(c.toLowerCase() === now.toLowerCase()), style: `background:${c}`, onclick: () => { set(c); commit(); openPicker(i, at); } }))),
    el("label", { className: "own" }, own, "Your own color"),
    ...(arms && art.armColor ? [el("button", { className: "same", textContent: "Same as the ring", onclick: () => { delete art.armColor; view.setArms(art.colors[0]); commit(); openPicker(i, at); } })] : []));
  box.hidden = false;
  if (arms) {                        // beside the arm that was clicked, towards the side with more room
    const w = box.offsetWidth, h = box.offsetHeight;
    box.style.left = `${innerWidth <= 560 ? (innerWidth - w) / 2 : clamp(at.x < innerWidth / 2 ? at.x - w - 140 : at.x + 90, 12, innerWidth - w - 12)}px`;
    box.style.top = `${innerWidth <= 560 ? innerHeight - h - 12 : clamp(at.y - h / 2, 70, Math.max(70, $("low").getBoundingClientRect().top - h - 12))}px`;
    return;
  }
  const b = $("spools").children[i].getBoundingClientRect(), w = box.offsetWidth;
  box.style.left = `${clamp(b.left + b.width / 2 - w / 2, 12, innerWidth - w - 12)}px`;
  box.style.top = `${b.top - box.offsetHeight - 16}px`;
}
function closePops(keep) {
  if (keep !== "picker") $("picker").hidden = true;
  if (keep !== "fonts" && !$("fonts").hidden) { $("fonts").hidden = true; room(); }
  if (keep !== "spot" && !$("spot").hidden) { $("spot").hidden = true; room(); }
  if (keep !== "places") { $("places").hidden = true; $("layout").setAttribute("aria-expanded", "false"); }
  if (keep !== "sheet") { $("sheet").hidden = true; $("print").setAttribute("aria-expanded", "false"); }
  if (keep !== "guide") { $("guidebox").hidden = true; $("guide").setAttribute("aria-expanded", "false"); }
}

function setTool(t) {
  // Text: first the words to choose from; pressed again while one is open, back to them
  ui.tool = ui.tool === t && !(t === "text" && selected()) ? null : t;
  closePops();
  leave();
  if (ui.tool !== "text") zoomTo(0);
  tray();
  spools();
  view.wake();
}
function markTools() {
  for (const b of document.querySelectorAll("[data-tool]")) b.setAttribute("aria-pressed", String(b.dataset.tool === ui.tool));
}

// ---------------------------------------------------------------- the open tool
// size of these words, height of a capital letter in mm; several keep their proportions
function sizeSlider(list) {
  const from = list.map((i) => (line.lit ? Math.min(i.size, LIT_MOST) : i.size)), r = el("input", { type: "range", min: 4, max: line.lit ? LIT_MOST : 15, step: line.lit ? 0.1 : 0.25, value: from[0], "aria-label": "Text size", title: "Text size" });
  r.oninput = () => { list.forEach((i, n) => change(i, { size: clamp((from[n] * r.value) / from[0], 3, 60) })); view.wake(); };
  r.onchange = commit;
  return el("div", { className: "size" }, el("span", { className: "tag", textContent: "Size" }), r);
}
const toggle = (label, get, set, more = "") => { const b = el("button", { className: "pill", "aria-pressed": String(get()), "aria-label": label + more, innerHTML: label + (more && `<span class="long">${more}</span>`), onclick: () => { set(!get()); b.setAttribute("aria-pressed", String(get())); } }); return b; };
const NEXT = '<path d="M5 12h14M13 6l6 6-6 6"/>', BACK = '<path d="M19 12H5M11 6l-6 6 6 6"/>', BIN = '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7"/>', AGAIN = '<path d="M19 12a7 7 0 1 1-2.2-5.1M19 3.5V8h-4.5"/>';

// the font is the same for all words
const allWords = (props) => { for (const i of art.items) if (i.type === "text") Object.assign(i, props); Object.assign(art, props); repaintAll(); commit(); tray(); openFonts(); };
const fontNow = () => (selected() || wordsAround()[0])?.font || "Righteous";
// WLED ring: letters printed in clear that the color strip lights from behind (js/lit.js); for all words at once
function setLit(on) {
  if (on) art.lit = true; else delete art.lit;
  repaintAll();
  commit();
  spools();
  tray();
  if (on && !armNote) say("The letters are printed in clear, the color strip lights them.");
}
function isolate(on) { delete art.clear; if (isClear(art) !== on) art.clear = on; repaintAll(); commit(); }
function fontButton() {
  const f = fontNow(), b = el("button", { id: "fontbutton", className: "pill", title: "Choose a font", innerHTML: `Font<b></b>${icon('<path d="m7 14 5-5 5 5"/>')}`, onclick: () => ($("fonts").hidden ? openFonts() : closePops()) });
  b.children[0].textContent = nameOf(f);
  b.children[0].style.fontFamily = fontCss(f, 1).slice(4);
  return b;
}
function openFonts() {
  closePops("fonts");
  const box = $("fonts"), now = fontNow(), s = selected() || wordsAround()[0], text = s?.text.trim().slice(0, 10) || "Text";
  box.replaceChildren(
    el("div", { className: "faces" }, ...[...OWN, ...FONTS].map((f) => { const b = el("button", { className: "face", title: nameOf(f), "aria-label": nameOf(f), "aria-pressed": String(now === f), textContent: text, onclick: () => allWords({ font: f }) }); b.style.font = fontCss(f, f === "Press Start 2P" ? 14 : 23); return b; })),
    el("div", { className: "more" }, isOwn(now) ? el("button", { className: "pill", textContent: "Remove this font", onclick: () => forgetFont(now) }) : null,
      el("button", { className: "pill", title: "It stays in this browser and is not uploaded", textContent: "Use your own font", onclick: () => $("fontfile").click() })));
  box.hidden = false;
  const b = $("fontbutton").getBoundingClientRect(), w = box.offsetWidth;
  box.style.left = `${clamp(b.left + b.width / 2 - w / 2, 12, innerWidth - w - 12)}px`;
  box.style.top = `${Math.max(12, b.top - box.offsetHeight - 16)}px`;
  room();
}

// Where the chosen word sits: the ring as a clock with its arms, and arrows for small steps as seen on the screen.
function openSpot(it) {
  drawPoints = null;
  closePops("spot");
  const box = $("spot"), n = it.repeat || 1, now = () => copyOf(it).u, base = (u) => later(u, -(ui.copy || 0), n);
  const hand = el("i", { className: "hand" }), show = () => {
    hand.style.transform = `rotate(${clockAt((now() + LEN) % LEN) * 30}deg)`;
    hours.forEach((b, h) => b.setAttribute("aria-pressed", String(Math.abs(wrapU(now() - hourAt(h))) < (it.at === undefined && it.hour === undefined ? 1.5 : 15)))); // on an hour the joint may move it a little
  };
  const arms = way.legs.map((k) => { const a = el("i", { className: "arm" }); a.style.transform = `rotate(${(k + way.turn) * 30}deg)`; return a; });
  const hours = Array.from({ length: 12 }, (_, h) => { const b = el("button", { textContent: h || 12, "aria-label": `${h || 12} o'clock`, disabled: !hasHour(h), onclick: () => { putAt(it, base(hourAt(h)), it.v); after(); commit(); } }), a = (h / 12) * 2 * Math.PI; b.style.left = `${50 + 36 * Math.sin(a)}%`; b.style.top = `${50 - 36 * Math.cos(a)}%`; return b; });
  const after = () => { show(); goTo(it); };
  // right, up: mm as the word reads
  const nudge = (right, up) => {
    const q = copyOf(it), c = Math.cos(q.rot), s = Math.sin(q.rot), room = Math.max(0, (wordTop() - FLAT_V0 - boxOf(it).h) / 2), v = line.lit ? it.v : it.v + right * s + up * c;
    change(it, { u: (base(q.u) + right * c - up * s + 2 * LEN) % LEN, v: clamp(v, Math.min(it.v, BAND / 2 - room), Math.max(it.v, BAND / 2 + room)) });
    after();
  };
  const arrow = (label, d, right, up) => {
    const b = iconButton(label, d, (e) => { if (!e.detail) { nudge(right, up); commit(); } }); // e.detail 0: keyboard
    let timer = 0;
    b.onpointerdown = (e) => { if (e.button) return; b.setPointerCapture(e.pointerId); moving = it; nudge(right, up); timer = setTimeout(() => (timer = setInterval(() => nudge(right, up), 60)), 350); };
    b.onlostpointercapture = () => { clearTimeout(timer); clearInterval(timer); settle(); commit(); };
    return b;
  };
  box.replaceChildren(
    el("div", { className: "clock", role: "group", "aria-label": "Hour" }, ...arms, hand, ...hours),
    el("div", { className: "steps" },
      el("div", { className: "pad", role: "group", "aria-label": "Small steps" },
        arrow("Up", '<path d="M12 19V5M6 11l6-6 6 6"/>', 0, 0.25), arrow("Left", BACK, -1, 0),
        iconButton("Middle of the ring", '<circle cx="12" cy="12" r="2.5"/>', () => { change(it, { u: it.u, v: BAND / 2 }); after(); commit(); }),
        arrow("Right", NEXT, 1, 0), arrow("Down", '<path d="M12 5v14M6 13l6 6 6-6"/>', 0, -0.25))));
  if (line.lit) for (const l of ["Up", "Middle of the ring", "Down"]) box.querySelector(`[aria-label="${l}"]`).style.visibility = "hidden"; // always at the outer edge
  box.hidden = false;
  show();
  const b = $("spotbutton").getBoundingClientRect(), w = box.offsetWidth;
  box.style.left = `${clamp(b.left + b.width / 2 - w / 2, 12, innerWidth - w - 12)}px`;
  box.style.top = `${Math.max(12, b.top - box.offsetHeight - 16)}px`;
  room();
}
function tray() {
  markTools();
  const box = $("tray"), s = selected(), parts = [];
  const keep = box.querySelector(".reel")?.scrollLeft;
  if (ui.tool === "pattern") {
    const step = (way) => () => { const r = box.querySelector(".reel"); r.scrollBy({ left: way * CHIP * Math.floor(r.clientWidth / CHIP), behavior: "smooth" }); };
    parts.push(el("div", { className: "deck" }, iconButton("Designs before", BACK, step(-1), "round step"), el("div", { className: "reel", onscroll: more }, ...[{ id: null, name: "Plain" }, ...PATTERNS.filter((p) => fits(p))].map((p) => el("button", {
      className: "chip", "aria-pressed": String((art.pattern?.id ?? null) === p.id), "data-id": p.id ?? "", onclick: () => pickPattern(p.id),
      onpointerenter: (e) => e.pointerType === "mouse" && tryOn(p.id), onpointerleave: () => tryOn(),
    }, el("canvas", { width: 224, height: 108 }), el("b", { textContent: p.name })))),
      el("button", { className: "step next", title: "More designs", onclick: step(1), innerHTML: `<span></span><em> more</em>${icon(NEXT)}` })));
    if (art.pattern) {
      const r = el("input", { type: "range", min: 0.6, max: 1.8, step: 0.05, value: art.pattern.size, "aria-label": "Size", title: "Size", oninput: () => { art.pattern.size = +r.value; repaintAll(); }, onchange: () => { chips(); commit(); } });
      const chance = !design(art.pattern.id).quiet || ["shift", "sakura", "seigaiha"].includes(art.pattern.id);
      parts.push(el("div", { className: "bar" }, el("div", { className: "size" }, r), !chance ? null : iconButton("Another version", AGAIN, () => { art.pattern.seed = (Math.random() * 1e6) | 0; repaintAll(); chips(); commit(); })));
    }
  } else if (ui.tool === "text" && s) {
    parts.push(el("div", { className: "bar" }, fontButton(), el("i"),
      sizeSlider([s]), el("i"),
      el("button", { id: "spotbutton", className: "pill short", title: "Move the text in small steps", "aria-label": "Fine tune", innerHTML: `${icon('<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>')}<span>Fine tune</span>`, onclick: () => ($("spot").hidden ? openSpot(s) : closePops()) }),
      el("button", { className: "pill short", "aria-label": "Delete", innerHTML: `${icon('<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10.2 11v5M13.8 11v5"/>')}<span>Delete</span>`, onclick: () => remove(s) }),
      el("button", { className: "pill done", textContent: "Done", onclick: finish })));
  } else if (ui.tool === "text") {
    const list = wordsAround(), on = planNow();
    parts.push(el("div", { className: "bar tall plans", role: "group", "aria-label": "Arrangement of the words" }, ...plansHere().map(([id, name, spots]) => el("button", { "data-plan": id, "aria-pressed": String(id === on), title: id === art.plan?.id && list.some((i) => i.free) ? "Put the words back in their places" : name, innerHTML: `${miniRing(layoutOf(art), spots)}<span>${name}</span>`, onclick: () => arrange(id) })),
      el("button", { "data-plan": "own", "aria-pressed": String(on === "own"), title: "Choose the places for your words", innerHTML: `${on === "own" ? miniRing(layoutOf(art), spotsOf(art, "own")) : DOTS}<span>Pick places</span>`, onclick: () => ($("spot").hidden ? openPoints() : closePops()) })));
    const fields = fieldsNow();
    if (fields.length) parts.push(el("div", { className: "bar tall fields" }, ...fields.map(textField)));
    if (list.length) parts.push(el("div", { className: "bar" }, ...[fontButton(), el("i"), sizeSlider(list), el("i"), ...(art.wled ? [toggle("Backlit", () => !!art.lit, setLit, " text")] : []), art.wled && art.lit ? null : art.wled && frontOn() ? toggle("Light line", () => !!art.line, (on) => { if (on) art.line = true; else delete art.line; repaintAll(); commit(); }, " behind text") : toggle("Isolate text", () => isClear(art), isolate)].filter(Boolean)));
  }
  box.classList.toggle("texts", ui.tool === "text");
  box.replaceChildren(...parts);
  const reel = box.querySelector(".reel"), on = reel?.querySelector('[aria-pressed="true"]');
  more();
  if (reel) reel.scrollLeft = keep ?? (on ? on.offsetLeft - reel.offsetLeft - reel.clientWidth / 2 + 56 : 0);
  if (reel && on) {                  // the chosen design is never cut off
    const a = on.offsetLeft - reel.children[0].offsetLeft;
    if (a < reel.scrollLeft) reel.scrollLeft = a;
    else if (a + CHIP > reel.scrollLeft + reel.clientWidth) reel.scrollLeft = (Math.ceil(a / CHIP) - Math.floor(reel.clientWidth / CHIP) + 1) * CHIP;
  }
  more();
  if (reel) chips();
  if (!$("spot").hidden) drawPoints?.();
  reel?.addEventListener("wheel", (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { reel.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  room();
}
// The row of designs always ends in half a design, and its arrows say that there is more, and how much.
const CHIP = 114;                    // pixels from one design to the next, see .chip
function more() {
  const reel = $("tray").querySelector(".reel");
  if (!reel) return;
  const deck = reel.parentNode, bar = deck.nextElementSibling, own = getComputedStyle($("tray")).flexWrap === "wrap"; // on small screens the row has a line of its own
  // the few designs of the WLED ring often fit all at once
  const all = Math.min(1200, $("low").clientWidth - 2 * parseFloat(getComputedStyle($("low")).paddingLeft)) - (own || !bar ? 0 : bar.offsetWidth + 10) >= reel.children.length * CHIP - 2;
  deck.classList.toggle("all", all);
  if (all) { reel.style.width = `${reel.children.length * CHIP - 2}px`; reel.style.setProperty("--l", 1); reel.style.setProperty("--r", 1); return; }
  const free = Math.min(1200, $("low").clientWidth - 2 * parseFloat(getComputedStyle($("low")).paddingLeft)) - (own || !bar ? 0 : bar.offsetWidth + 10) - deck.firstChild.offsetWidth - deck.lastChild.offsetWidth - (deck.firstChild.offsetWidth ? 16 : 4), n = reel.children.length;
  reel.style.width = `${Math.min(n * CHIP - 2, (Math.max(1, Math.floor(free / CHIP - 0.5)) + 0.5) * CHIP)}px`;
  const end = reel.scrollLeft + reel.clientWidth > n * CHIP - 12, rest = end ? 0 : n - Math.floor((reel.scrollLeft + reel.clientWidth + 12) / CHIP);
  deck.firstChild.disabled = reel.scrollLeft < 8;
  deck.lastChild.disabled = end;
  deck.lastChild.firstChild.textContent = rest;
  reel.style.setProperty("--l", reel.scrollLeft < 8 ? 1 : 0.3);
  reel.style.setProperty("--r", end ? 1 : 0.3);
}
// free space for the ring between the bars
function room() {
  const low = $("low").getBoundingClientRect();
  const v = window.visualViewport, keys = v ? Math.max(0, innerHeight - v.height * v.scale) : 0; // on-screen keyboard
  view.goal.room.top = bare ? 0 : 62;
  view.goal.room.bottom = bare ? 0 : Math.max(keys, innerHeight - low.top + 4, innerWidth <= 560 && !$("fonts").hidden ? innerHeight - $("fonts").offsetTop : 0, $("spot").hidden || (drawPoints && innerWidth >= 760) ? 0 : innerHeight - $("spot").offsetTop); // the word stays in sight above the fonts
  view.wake();
}

// Each pattern is shown as a short piece of the ring in the current colors.
let chipRaf = 0;
const plain = { arms: 3, place: undefined, shape: undefined };
function chips() {
  if (chipRaf) return;
  chipRaf = requestAnimationFrame(() => within(art.wled ? "3-wled" : "3", () => { // always the round ring with three arms
    chipRaf = 0;
    const flat = el("canvas", { width: 224, height: 72 }).getContext("2d", { willReadFrequently: true }), px = 72 / (FLAT_V1 - FLAT_V0 + 5);
    for (const b of document.querySelectorAll(".chip")) {
      const id = b.dataset.id || null, a = art.pattern?.id !== id ? dressed({ ...art, ...plain, items: [] }, id) : sceneOf(layoutOf(art)) === "3" ? art : dressed({ ...art, ...plain }, id, art.pattern), u0 = -112 / px, d = design(id);
      const mid = id === "segments" ? LEN / 40 : id === "wings" ? LEN / 6 : id === "shift" || id === "sakura" || id === "seigaiha" ? LEN / 4 : d?.quiet ? 14 + (a.items.find((i) => i.hour === 0)?.u ?? 0) : 0;
      flat.setTransform(px, 0, 0, -px, 112 - mid * px, 72 + (FLAT_V0 - 2.5) * px);
      drawPattern(flat, a, a.colors, mid + u0, mid - u0);
      if (d?.quiet) drawItems(flat, a, a.colors, mid + u0, mid - u0, (u) => art.glow || auroraAt((u - mid - u0) * px / 300 + 0.05));
      if (art.wled) { const shut = closedLine(a); for (let x = 0; x < 224; x++) { flat.fillStyle = art.glow || auroraAt(x / 300 + 0.05); const u = mid + u0 + (x + 0.5) / px; if (!isClosed(shut, ((u % LEN) + LEN) % LEN)) flat.fillRect(u - 0.5 / px - 0.02, artTop(), 1 / px + 0.04, 3); } }
      flat.setTransform(1, 0, 0, 1, 0, 0);
      const g = flat.createLinearGradient(0, 0, 0, 72);
      for (const [t, c] of [[0, "rgba(0,0,0,.1)"], [0.1, "rgba(255,255,255,.3)"], [0.28, "rgba(255,255,255,.07)"], [0.72, "rgba(0,0,0,.02)"], [1, "rgba(0,0,0,.5)"]]) g.addColorStop(t, c);
      flat.fillStyle = g;
      flat.fillRect(0, 0, 224, 72);
      const c = b.firstChild.getContext("2d");
      c.clearRect(0, 0, 224, 108);
      for (let x = 6; x < 218; x++) { const d = (x - 112) / 112; c.drawImage(flat.canvas, x, 0, 1, 72, x, 8 + 22 * d * d, 1, 72); }
    }
  }));
}
let tryTimer = 0;
function tryOn(id) {
  clearTimeout(tryTimer);
  tryTimer = setTimeout(() => {
    const next = id === undefined || (id ?? null) === (art.pattern?.id ?? null) ? null : dressed(art, id);
    if (JSON.stringify(next) === JSON.stringify(trial)) return;
    trial = next;
    repaintAll();
  }, id === undefined ? 60 : 130);
}
function pickPattern(id) {
  clearTimeout(tryTimer);
  trial = null;
  if ((art.pattern?.id ?? null) !== id) art = dressed(art, id);
  repaintAll();
  commit();
  tray();
  spools();
}

const wordsAround = () => art.items.filter((i) => i.type === "text").sort((a, b) => a.u - b.u);
// ---- arrangements: where the words go. The person picks one and types into its fields, the places follow from the ring.
const PLANS = [["one", "One word"], ["two", "Two words"], ["around", "All around"], ["repeat", "Repeat"]];
const sameSpots = (a, b) => { const k = (l) => l.map((s) => `${s.at}x${s.repeat}`).sort().join(); return k(a) === k(b); };
// those that make a difference with this ring; besides them "own", the places the person picked
const plansHere = () => PLANS.map(([id, name]) => [id, name, spotsOf(art, id)]).filter(([id, , spots], i, all) => id === art.plan?.id || !all.slice(0, i).some((p) => sameSpots(p[2], spots)));
// also the words a design brought can stand like one of them
const planNow = () => art.plan?.id ?? (art.items.every((i) => (i.hour ?? i.at) !== undefined) && plansHere().find(([, , spots]) => sameSpots(spots, art.items.map((i) => ({ at: i.hour === undefined ? i.at : clockOf(i, art), repeat: i.repeat || 1 }))))?.[0]);
const DOTS = `<svg viewBox="0 0 40 40" aria-hidden="true">${Array.from({ length: 12 }, (_, h) => `<circle class="dot${h % 6 ? "" : " on"}" cx="20" cy="7" r="${h % 6 ? 1.7 : 3}" transform="rotate(${h * 30} 20 20)"/>`).join("")}</svg>`;
const SIDES = ["Top", "Top right", "Top right", "Right", "Bottom right", "Bottom right", "Bottom", "Bottom left", "Bottom left", "Left", "Top left", "Top left"];
function fieldsNow() {
  const name = (at, repeat) => (repeat > 2 ? "Repeated" : repeat === 2 ? "Both sides" : SIDES[Math.round(at) % 12]);
  if (!art.plan) return wordsAround().map((it) => ({ name: name(clockAt(it.u), it.repeat || 1), text: it.text, item: () => it }));
  return spotsOf(art, art.plan.id).map((s, slot) => { const item = () => art.items.find((i) => i.slot === slot), it = item(); return { name: it ? name(clockAt(it.u), it.repeat || 1) : name(s.at, s.repeat), text: art.plan.texts[slot] || "", slot, item }; });
}
function textField(f) {
  const i = el("input", { type: "text", value: f.text, maxLength: 60, placeholder: "Type here", autocomplete: "off", spellcheck: false, enterKeyHint: "done" });
  i.oninput = () => {
    const it = f.item(), text = i.value;
    if (it && (text.trim() || f.slot === undefined)) change(it, { text });
    else if (it) drop(it);
    if (f.slot === undefined) return;
    art.plan.texts[f.slot] = text;
    if (it || !text.trim()) return;
    art.items = planned(art, design(art.pattern?.id)); // the first letter in an empty field
    repaint(partsOf(f.item()));
  };
  i.onchange = () => {
    const it = f.item();
    if (it && !it.text.trim()) { drop(it); setTimeout(() => i.isConnected && tray()); }
    commit();
    repaintAll();
  };
  i.onkeydown = (e) => { if ((e.key === "Enter" && !e.isComposing) || e.key === "Escape") { e.preventDefault(); e.stopPropagation(); i.blur(); } };
  return el("label", {}, el("span", { textContent: f.name }), i);
}
function arrange(id) {
  closePops();
  leave();
  const top = (i) => Math.abs(wrapU(i.u));
  let list;                          // the texts so far, the most important first, each with its word
  if (art.plan) list = [...art.plan.texts, ...(art.plan.spare || [])].map((text, n) => ({ text, it: art.items.find((i) => i.slot === n) }));
  else list = [...wordsAround()].sort((a, b) => !!b.mine - !!a.mine || b.size - a.size || top(a) - top(b)).map((it) => ({ text: it.text, it: { ...it, sized: it.hour === undefined, inked: it.hour === undefined } }));
  if (id !== art.plan?.id) list = list.filter((w) => w.text?.trim());
  const fresh = !list.some((w) => w.text?.trim());
  if (fresh) list = [{ text: "YOUR TEXT" }];
  const next = { ...art, plan: { id, texts: list.map((w) => w.text || "") }, items: list.flatMap((w, slot) => (w.it ? [{ ...w.it, slot, free: false }] : [])) };
  delete next.gone;
  art = { ...dressed(next, art.pattern?.id ?? null, art.pattern), colors: art.colors };
  zoomTo(0);
  repaintAll();
  commit();
  tray();
  spools();
  const fields = [...$("tray").querySelectorAll(".fields input")], go = fresh ? fields[0] : fields.find((i) => !i.value);
  if (go && matchMedia("(pointer: fine)").matches) { go.focus({ preventScroll: true }); go.select(); } else $("tray").querySelector(`[data-plan="${id}"]`)?.focus({ preventScroll: true });
}
// ---- picking places: every hour can be switched on and off. It starts from the words as they stand.
function points() {
  const hour = (u) => Math.round(clockAt(((u % LEN) + LEN) % LEN)) % 12, own = art.plan?.id === "own";
  return fieldsNow().flatMap((f, n) => {
    const it = f.item(), spot = art.plan && spotsOf(art, art.plan.id)[n];
    if (own) return [{ ...art.plan.at[n], at: it?.free ? hour(it.u) : spot.at, text: f.text, it }];
    const style = it && { ...it, ...(!art.plan && { sized: it.hour === undefined, inked: it.hour === undefined }) };
    const at = it ? copiesOf(it).map((q) => hour(q.u)) : Array.from({ length: spot.repeat }, (_, i) => hour(later(hourAt(spot.at), i, spot.repeat)));
    return at.map((h, i) => ({ h, at: h, forced: behind(h), text: f.text, it: style && { ...style, free: !!style.free && at.length === 1, id: i ? undefined : style.id } }));
  });
}
function togglePoint(h) {
  const list = points(), i = list.findIndex((p) => p.at === h), { plan } = art;
  const spare = (plan ? (plan.id === "own" ? plan.spare || [] : plan.texts.slice(spotsOf(art, plan.id).length)) : []).filter((t) => t.trim());
  if (i >= 0) { const [{ text }] = list.splice(i, 1); if (text.trim() && !list.some((p) => p.text === text)) spare.unshift(text); } // it goes to the next place that is switched on
  else list.push({ h, at: h, forced: behind(h), text: spare.shift() ?? "YOUR TEXT" });
  list.sort((a, b) => a.at - b.at);
  const next = { ...art, plan: { id: "own", at: list.map(({ h, forced }) => ({ h, forced })), texts: list.map((p) => p.text), spare }, items: list.flatMap((p, slot) => (p.it ? [{ ...p.it, slot }] : [])) };
  delete next.gone;
  art = { ...dressed(next, art.pattern?.id ?? null, art.pattern), colors: art.colors };
  repaintAll();
  commit();
  tray();
  spools();
  if (i < 0 && behind(h)) say("A camera arm covers part of this place.");
}
let drawPoints = null;               // shows what is on, while the clock for picking is open
function openPoints() {
  closePops("spot");
  const box = $("spot");
  const hours = Array.from({ length: 12 }, (_, h) => { const b = el("button", { textContent: h || 12, "aria-label": `${h || 12} o'clock`, disabled: !hasHour(h), onclick: () => togglePoint(h) }), a = (h / 12) * 2 * Math.PI; b.style.left = `${50 + 36 * Math.sin(a)}%`; b.style.top = `${50 - 36 * Math.cos(a)}%`; return b; });
  const arms = way.legs.map((k) => { const a = el("i", { className: "arm" }); a.style.transform = `rotate(${(k + way.turn) * 30}deg)`; return a; });
  drawPoints = () => { const on = new Set(points().map((p) => p.at)); hours.forEach((b, h) => b.setAttribute("aria-pressed", String(on.has(h)))); };
  box.replaceChildren(el("div", { className: "pick" }, el("b", { textContent: "Click the places for your words" }), el("div", { className: "clock", role: "group", "aria-label": "Places" }, ...arms, ...hours), el("button", { className: "quiet", textContent: "Done", onclick: () => closePops() })));
  box.hidden = false;
  drawPoints();
  const b = $("tray").querySelector('[data-plan="own"]').getBoundingClientRect(), w = box.offsetWidth;
  box.style.left = `${innerWidth >= 760 ? 24 : clamp(b.left + b.width / 2 - w / 2, 12, innerWidth - w - 12)}px`; // beside the ring where there is room, so the words can be seen
  box.style.top = `${Math.max(12, $("tray").getBoundingClientRect().top - box.offsetHeight - 12)}px`;
  room();
}
// When a word is dragged, full hours attract it.
const hourNear = (u, reach) => { const h = Math.round(clockAt(u)) % 12; return hasHour(h) && Math.abs(wrapU(u - hourAt(h))) < reach ? h : null; };
const reach = (u) => clamp(view.scaleAt(u, BAND / 2) * 14, 2.5, 16);
function putAt(it, u, v) {
  if (line.lit) v = it.v;            // backlit words only move along the ring
  u = (u + LEN) % LEN;
  if (way.tip) { const half = 14 + (it.rot ? 0 : boxOf(it).w / 2); u = clamp(u, Math.min(half, LEN / 2), Math.max(LEN - half, LEN / 2)); } // not beyond the ends of an open ring
  change(it, { u, v });
  const h = hourNear(it.u, reach(it.u));
  if (h === null) return;
  const before = partsOf(it);
  it.at = h;
  seat({ ...art, items: [it] });
  repaint([...before, ...partsOf(it)]);
}

// ---- typing right on the ring. The real input is invisible and lies over the word; cursor and selection are drawn on it.
const words = $("words");
let camera = null;                   // where the camera stood before it went to a word
const copyOf = (it) => { const q = copiesOf(it); return q[ui.copy] || q[0]; };
// close to the word, turned so that it reads level
function goTo(it) {
  const q = copyOf(it), g = view.goal, turn = turnAt(q.u) + (q.low ? Math.PI : 0) - (it.rot || 0);
  camera ||= { near: g.near };
  aim(angleAt(q.u));
  g.roll = Math.atan2(Math.sin(turn), Math.cos(turn));
  g.near = view.nearFor(Math.max(90, boxOf(it).w * 1.5));
  hint(false);
  view.wake();
}
function edit(it, copy = 0) {
  closePops();
  if (ui.sel !== it.id && ui.sel) leave(true);
  Object.assign(ui, { sel: it.id, copy, tool: "text", color: it.color });
  tray();
  spools();
  goTo(it);
  words.value = it.text;
  words.focus({ preventScroll: true });
  words.select();
  if (!edit.told) { edit.told = true; say("Just type. Press Enter when you are done.", 4500); }
}
// away from the word: an empty one goes, the camera returns to where it was
function leave(stay) {
  const it = selected();
  if (document.activeElement === words) words.blur();
  ui.sel = null;
  if (it && !it.text.trim()) drop(it);
  if (camera && !stay) {
    view.goal.roll = 0;
    if (camera.near < 0.4) zoomTo(0);
    camera = null;
  }
}
function finish(keep) {
  $("note").classList.remove("on");
  closePops(keep);
  leave();
  commit();
  tray();
  spools();
  view.wake();
}
words.addEventListener("input", () => {
  const it = selected();
  if (!it) return;
  change(it, { text: words.value });
  view.goal.near = Math.min(view.goal.near, view.nearFor(Math.max(90, boxOf(it).w * 1.3)));
  caret.style.animation = "none";
  caret.getBoundingClientRect();
  caret.style.animation = "";
  view.wake();
});
words.addEventListener("change", commit);
words.addEventListener("blur", () => view.wake());
words.addEventListener("focus", () => view.wake());
words.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); finish(); } });
document.addEventListener("selectionchange", () => document.activeElement === words && view.wake());
words.addEventListener("selectionchange", () => view.wake());
// buttons do not take the keyboard away from the word
for (const id of ["low", "picker", "fonts", "spot"]) $(id).addEventListener("mousedown", (e) => { if (e.target.closest("button")) e.preventDefault(); });
// font files of the person: read here, never sent anywhere
$("fontfile").onchange = async (e) => {
  const file = e.target.files[0], s = selected();
  e.target.value = "";
  if (!file) return;
  let r;
  try { r = await addFont(file); } catch { return say("This file is not a font the browser can read. Try a TTF, OTF or WOFF file."); }
  forgetFonts();
  forgetFits();
  for (const i of art.items) if (i.type === "text") i.font = r.family;
  art.font = r.family;
  repaintAll();
  commit();
  tray();
  if (!$("fonts").hidden) openFonts();
  say(r.kept ? "Your font stays in this browser. It is not uploaded." : "Your font works until you close the page. This browser does not store it.", 5000);
};
async function forgetFont(f) {
  await dropFont(f);
  forgetFonts();
  forgetFits();
  for (const i of art.items) if (i.font === f) i.font = "Righteous";
  if (art.font === f) art.font = "Righteous";
  repaintAll();
  commit();
  tray();
  openFonts();
}
// the ink that stands out best from everything else
const bestInk = (a = art) => (a.wled ? [1, 2] : [1, 2, 3]).map((i) => [i, contrast(a.colors[0], a.colors[i])]).sort((a, b) => b[1] - a[1])[0][0];
function drop(it) {
  const p = partsOf(it);
  if (it.hour !== undefined) (art.gone ||= []).push(it.hour);
  if (it.slot !== undefined) art.plan.texts[it.slot] = "";
  art.items = art.items.filter((i) => i !== it);
  repaint(p);
}
function remove(it) {
  drop(it);
  finish();
}

// ---------------------------------------------------------------- pointer on the ring
const stage = $("stage"), touches = new Map();
let act = null, tapped = null;
const wrapU = (d) => ((((d + LEN / 2) % LEN) + LEN) % LEN) - LEN / 2;
function hit(p) {
  if (bare) return null;             // just looking
  const slack = Math.min(5, view.scaleAt(p.u, p.v) * 8);
  for (let i = art.items.length - 1; i >= 0; i--) {
    const it = art.items[i];
    const b = boxOf(it);
    for (const [n, q] of copiesOf(it).entries()) {
      const du = wrapU(p.u - q.u), dv = p.v - q.v, c = Math.cos(q.rot), s = Math.sin(q.rot);
      if (Math.abs(du * c + dv * s) < b.w / 2 + slack && Math.abs(-du * s + dv * c) < b.h / 2 + slack) return { it, n };
    }
  }
  return null;
}
stage.addEventListener("pointerdown", (e) => {
  closePops();
  touches.set(e.pointerId, e);
  try { stage.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  if (touches.size === 2) { const [a, b] = [...touches.values()]; act = { kind: "pinch", d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), near: view.goal.near }; return; }
  const p = e.button === 0 ? view.pick(e.clientX, e.clientY, e.pointerType === "touch" ? 6 : 1) : null;
  const arm = e.button === 0 && view.onArm(e.clientX, e.clientY, p), h = p && !arm ? hit(p) : null;
  tapped = null;
  if (document.activeElement !== document.body && !(h && h.it.id === ui.sel)) document.activeElement.blur();
  if (h) {
    act = { kind: "move", it: h.it, copy: h.n, x: e.clientX, y: e.clientY, moved: 0, u: h.it.u + copiesOf(h.it)[0].u - copiesOf({ ...h.it, off: 0 })[0].u, v: h.it.v, from: p };
  } else act = { kind: "look", x: e.clientX, y: e.clientY, moved: 0, arm };
  stage.classList.add("busy");
});
stage.addEventListener("pointermove", (e) => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, e);
  if (!act) return hover(e);
  if (act.kind === "pinch") {
    const [a, b] = [...touches.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    zoomTo(act.near + Math.log(d / act.d) * 0.55, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
  } else if (act.kind === "look") {
    const dx = e.clientX - act.x, dy = e.clientY - act.y;
    act.x = e.clientX; act.y = e.clientY; act.moved += Math.abs(dx) + Math.abs(dy);
    look(dx, dy);
  } else {
    // a word moves only once the pointer clearly drags it; a tap opens it for typing
    if (!act.going) {
      if (Math.hypot(e.clientX - act.x, e.clientY - act.y) < (e.pointerType === "touch" ? 9 : 5)) return;
      act.going = true;
      moving = act.it;
      if (ui.sel !== act.it.id) { leave(true); Object.assign(ui, { sel: act.it.id, tool: "text", color: act.it.color }); tray(); spools(); }
      ui.copy = act.copy;
    }
    const p = view.pick(e.clientX, e.clientY, 60);
    if (!p) return;
    let v = act.v + p.v - act.from.v;
    if (Math.abs(v - BAND / 2) < 1.8) v = BAND / 2;
    putAt(act.it, act.u + wrapU(p.u - act.from.u) + LEN, clamp(v, FLAT_V0, FLAT_V1));
    view.wake();
  }
});
const release = (e) => {
  touches.delete(e.pointerId);
  if (!act) return;
  if (act.kind === "look" && act.moved < 5) {
    if (ui.sel) finish();
    if (act.arm && e.type === "pointerup") tapped = { arm: { x: e.clientX, y: e.clientY } };
  }
  if (act.kind === "move" && act.going) {
    settle();
    commit();
    if (camera && selected()) goTo(selected()); // follow it; past 3 and 9 o'clock it also turns over
  } else if (act.kind === "move" && e.type === "pointerup") tapped = act;
  if (!touches.size) act = null;
  else if (act.kind === "pinch") { const t = [...touches.values()][0]; act = { kind: "look", x: t.clientX, y: t.clientY, moved: 99 }; }
  stage.classList.remove("busy");
};
stage.addEventListener("pointerup", release);
stage.addEventListener("pointercancel", release);
stage.addEventListener("mousedown", (e) => e.preventDefault());
// phones show the keyboard only when the input gets the focus in a click
stage.addEventListener("click", () => {
  const t = tapped;
  tapped = null;
  if (t?.arm) return openPicker(null, t.arm);
  if (!t || !art.items.includes(t.it)) return;
  if (ui.sel !== t.it.id || document.activeElement !== words) return edit(t.it, t.copy);
  // already typing: the cursor goes to where the tap was
  ui.copy = t.copy;
  const q = copyOf(t.it), l = lineOf(t.it), x = wrapU(t.from.u - q.u) * Math.cos(q.rot) + (t.from.v - q.v) * Math.sin(q.rot);
  let best = 0;
  for (let i = 1; i <= t.it.text.length; i++) if (Math.abs(l.x(i) - x) < Math.abs(l.x(best) - x)) best = i;
  words.setSelectionRange(best, best);
  view.wake();
});
function hover(e) {
  if (e.pointerType === "touch") return;
  const p = view.pick(e.clientX, e.clientY, 1), arm = view.onArm(e.clientX, e.clientY, p);
  view.glowArms(arm);
  stage.classList.toggle("arm", arm);
  stage.classList.toggle("item", !arm && !!p && !!hit(p));
}
// Far away a drag walks around the ring; close to it, it slides along it.
function look(sx, sy) {
  const cr = Math.cos(view.cam.roll), sr = Math.sin(view.cam.roll), dx = sx * cr - sy * sr, dy = sx * sr + sy * cr;
  const g = view.goal, n = clamp((g.near - 0.25) / 0.4, 0, 1), a = view.cam.at, tx = Math.cos(a), ty = Math.sin(a);
  const along = dx * tx + dy * ty, ox = dx - along * tx * n, oy = dy - along * ty * n;
  if (n) { const u = fromAngle(a), p = wayAt(u); g.at -= (n * along * view.scaleAt(u, BAND / 2) * Math.max(0.3, Math.cos(turnAt(u) - a))) / Math.hypot(p.x, p.y); }
  g.yaw = clamp(g.yaw - ox * 0.0046, -1.15, 1.15);
  g.pitch = clamp(g.pitch + oy * 0.0046, -1.05, 1.05);
  view.wake();
  hint(false);
}
let home = null;
// turn the camera to a place on the ring (angle from 12 o'clock)
function aim(a) {
  const g = view.goal, turn = (d) => ((((d + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  // close up, look at the front from a little inside the ring; remember the old view for the way back
  if (g.near < 0.35) home ||= { yaw: g.yaw, pitch: g.pitch };
  Object.assign(g, { yaw: -0.3 * Math.sin(a), pitch: -0.3 * Math.cos(a) });
  if (view.cam.near < 0.03) view.cam.at = g.at = a;
  else g.at += turn(a - g.at);
}
function zoomTo(near, x, y) {
  const g = view.goal;
  near = clamp(near, 0, 1);
  x -= stage.offsetLeft; y -= stage.offsetTop;
  if (near > g.near && g.near < 0.35) {
    // go to the place on the ring the pointer is at, seen from the middle
    const c = [3, 9].map((h) => view.project(hourAt(h), BAND / 2)), mx = (c[0].x + c[1].x) / 2, my = (c[0].y + c[1].y) / 2;
    let best = 0, d = Infinity;
    for (let i = 0; i < 120; i++) { const q = view.project((i * LEN) / 120, BAND / 2), ex = q.x - mx, ey = q.y - my, px = x - mx, py = y - my, m = -(ex * px + ey * py) / (Math.hypot(ex, ey) * (Math.hypot(px, py) || 1)); if (m < d) (d = m), (best = i); }
    aim(angleAt((best * LEN) / 120));
  }
  if (near < 0.3) g.roll = 0;
  if (!near && home) { Object.assign(g, home); home = null; }
  g.near = near;
  view.wake();
  hint(false);
}
stage.addEventListener("wheel", (e) => { e.preventDefault(); zoomTo(view.goal.near - clamp(e.deltaY * (e.deltaMode ? 30 : 1), -160, 160) * 0.0013, e.clientX, e.clientY); }, { passive: false });
stage.addEventListener("dblclick", (e) => ui.sel ? words.select() : zoomTo(view.goal.near > 0.4 ? 0 : 0.85, e.clientX, e.clientY));
stage.addEventListener("pointerleave", () => view.glowArms(false));
stage.addEventListener("contextmenu", (e) => e.preventDefault());

// ---------------------------------------------------------------- frame around the chosen thing
const over = $("over"), NS = "http://www.w3.org/2000/svg";
const s = (tag, attrs, html = "") => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.innerHTML = html; return e; };
const boxPath = s("path", { class: "box" });
const grow = s("g", { class: "grow" }, '<circle class="hit" r="22"/><circle r="11"/><path d="m-4-4 8 8M-4-.5V-4h3.5M4 .5V4H.5"/>'), marked = s("path", { class: "marked" }), caret = s("path", { class: "caret" });
const hours = Array.from({ length: 12 }, () => s("circle", { class: "hour", r: 4 }));
over.append(...hours, marked, boxPath, caret, grow);
function frameItem() {
  root.classList.toggle("near", view.cam.near > 0.25);
  const it = selected(), show = !!it, going = show && !!act?.going;
  hours.forEach((c, h) => {
    const u = hourAt(h), p = going && view.project(u, BAND / 2, 0.4), on = going && hasHour(h) && it?.at !== h && Math.abs(wrapU(copyOf(it).u - u)) > boxOf(it).w / 2 + 4;
    c.style.display = on && p.facing ? "" : "none";
    if (on) c.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
  });
  for (const e of [boxPath, grow, marked, caret]) e.style.display = show ? "" : "none";
  if (!show) return;
  const b = boxOf(it), q = copyOf(it), c = Math.cos(q.rot), n = Math.sin(q.rot), W = b.w / 2 + 2, H = b.h / 2 + 1.5;
  const at = (x, y) => view.project(q.u + x * c - y * n, q.v + x * n + y * c, 0.4), path = [], N = Math.ceil(clamp(b.w / 6, 4, 60));
  for (const [x0, y0, x1, y1, m] of [[-W, H, W, H, N], [W, H, W, -H, 6], [W, -H, -W, -H, N], [-W, -H, -W, H, 6]]) for (let i = 0; i < m; i++) { const p = at(x0 + ((x1 - x0) * i) / m, y0 + ((y1 - y0) * i) / m); path.push(`${p.x.toFixed(1)} ${p.y.toFixed(1)}`); }
  boxPath.setAttribute("d", `M${path.join("L")}Z`);
  // buttons a little outside the corners, so small things stay visible
  const mid = at(0, 0), put = (g, p) => { const d = Math.hypot(p.x - mid.x, p.y - mid.y) || 1, k = 1 + 9 / d; g.setAttribute("transform", `translate(${(mid.x + (p.x - mid.x) * k).toFixed(1)} ${(mid.y + (p.y - mid.y) * k).toFixed(1)})`); };
  put(grow, at(W, -H));
  words.style.transform = `translate(${(mid.x + stage.offsetLeft).toFixed(0)}px, ${(mid.y + stage.offsetTop).toFixed(0)}px)`;
  const typing = document.activeElement === words, from = words.selectionStart, to = words.selectionEnd, l = lineOf(it), on = (x, y) => { const p = at(x, y); return `${p.x.toFixed(1)} ${p.y.toFixed(1)}`; };
  marked.style.display = typing && to > from ? "" : "none";
  caret.style.display = typing && to === from ? "" : "none";
  if (!typing) return;
  const x0 = l.x(from), x1 = l.x(to), lo = l.lo - 1, hi = l.hi + 1;
  if (to > from) { const m = Math.max(2, Math.ceil((x1 - x0) / 4)), row = (y, back) => Array.from({ length: m + 1 }, (_, i) => on(x0 + ((x1 - x0) * (back ? m - i : i)) / m, y)); marked.setAttribute("d", `M${[...row(hi), ...row(lo, true)].join("L")}Z`); }
  else caret.setAttribute("d", `M${on(x0, lo)}L${on(x0, hi)}`);
}
const onPage = (p) => ({ x: p.x + stage.offsetLeft, y: p.y + stage.offsetTop });
grow.addEventListener("pointerdown", (e) => {
  const it = selected();
  if (!it) return;
  e.preventDefault();
  grow.setPointerCapture(e.pointerId);
  const q = copyOf(it), mid = onPage(view.project(q.u, q.v)), start = { d: Math.hypot(e.clientX - mid.x, e.clientY - mid.y), a: Math.atan2(e.clientY - mid.y, e.clientX - mid.x), size: line.lit ? Math.min(it.size, LIT_MOST) : it.size, rot: it.rot || 0 };
  const move = (m) => {
    const d = Math.hypot(m.clientX - mid.x, m.clientY - mid.y), a = Math.atan2(m.clientY - mid.y, m.clientX - mid.x);
    let rot = start.rot - (a - start.a);
    rot = Math.atan2(Math.sin(rot), Math.cos(rot));
    for (const k of [0, Math.PI / 2, -Math.PI / 2, Math.PI, -Math.PI]) if (Math.abs(rot - k) < 0.12) rot = k;
    change(it, { size: clamp((start.size * d) / Math.max(8, start.d), 3, line.lit ? LIT_MOST : 60), rot: line.lit ? start.rot : rot });
    view.wake();
  };
  const up = () => { grow.removeEventListener("pointermove", move); commit(); };
  grow.addEventListener("pointermove", move);
  grow.addEventListener("pointerup", up, { once: true });
  grow.addEventListener("pointercancel", up, { once: true });
});

// ---------------------------------------------------------------- print
let busy = false;
// the first layer is the front of the ring: the way to the guide, or the result of its flow test
function firstNote(fine) {
  const f = firstLayer(fine);
  return el("button", { className: "first", onclick: () => openGuide(f ? "pick" : "") }, el("b", { textContent: f ? `First layer ${f.toFixed(2)}` : "Tips for a clean front" }), el("span", { textContent: f ? "From your test, already in the file" : "Before you print, and what helps against gaps" }));
}
const guide = createGuide($("guidebox"), {
  colors: () => usedInks(art).map((i) => art.colors[i]),
  fine: () => ui.fine && !art.wled,
  setFine: () => (art.wled ? null : (f) => (ui.fine = f)),
  download: (blob, name) => download(blob, name),
  print: () => { closePops("sheet"); sheet(); },
  close: () => { closePops(); $("guide").focus(); },
});
function openGuide(page) {
  closePops("guide");
  $("guidebox").hidden = false;
  if ($("note").textContent.startsWith("Drag to")) $("note").classList.remove("on");
  $("guide").setAttribute("aria-expanded", "true");
  guide.open(page);
}
function sheet() {
  if (art.wled) return wledSheet();
  const box = $("sheet"), bare = partList().some(isEnd), used = usedInks(art), r = [false, true].map((fine) => estimate(art, fine)), now = r[+ui.fine];
  const go = el("button", { className: "go", textContent: "Download for Bambu Studio", onclick: () => save(go) });
  box.replaceChildren(
    el("h2", { textContent: `${partList().length} parts, ${plates().length} plates` }),
    el("p", { textContent: `Made for ${art.shape ? `the ${form().name.toLowerCase()} ring and ` : ""}${art.arms} cams${art.arms === 3 ? `, one arm at the ${PLACES.find((p) => p.id === art.place).at}` : ""}. The arms go on the parts ${legNames().join(", ").replace(/, ([^,]+)$/, " and $1")}.` }),
    el("p", { textContent: `${bare ? "The" : "Every"} part${bare ? "s have their" : " has its"} number on the back. Seen from the back they run clockwise, like the hours of a clock${way.shape ? "" : art.arms === 4 ? ", with 12:30 just right of the top" : ", with 12 at the top"}. The triangle points to the next part.${bare ? " The two short end pieces have no number, each fits only at its own end." : ""}` }),
    el("p", { className: "ask", textContent: "Which nozzle do you print with?" }),
    el("div", { className: "nozzles" }, ...[["0.4 mm", "Standard"], ["0.2 mm", "Finer detail, very slow"]].map(([size, what], i) => el("button", { "aria-pressed": String(+ui.fine === i), onclick: () => { ui.fine = !!i; sheet(); } }, el("b", { textContent: size }), el("span", { textContent: `About ${Math.round(r[i].hours)} hours` }), el("small", { textContent: what })))),
    el("p", { textContent: used.length > 1 ? "Load the filaments in this order:" : "One filament is all you need." }),
    el("ol", { className: "ams" }, ...used.map((i, n) => { const li = el("li", {}, el("i"), String(n + 1)); li.style.setProperty("--c", art.colors[i]); return li; })),
    el("p", { className: "cost", textContent: `About ${Math.round(now.hours)} hours for all plates, ${now.changes ? `${now.changes} color changes` : "no color changes"}.` }),
    firstNote(ui.fine), go, el("button", { className: "quiet", textContent: "Save a picture", onclick: snap }));
  box.hidden = false;
  $("print").setAttribute("aria-expanded", "true");
}
function wledSheet() {
  const box = $("sheet"), bare = partList().some(isEnd), count = wledPlates(), sum = (front) => count.reduce((s, p) => s + (p.front === front ? p.list.length : 0), 0), fronts = sum(true), backs = sum(false), words = ["", "one", "two", "three"], used = usedInks(art), { changes, hours } = estimate(art), names = [...used.map((i) => art.colors[i]), "clear"];
  const go = el("button", { className: "go", textContent: "Download for Bambu Studio", onclick: () => save(go) });
  box.replaceChildren(
    el("h2", { textContent: `${fronts + backs} parts, ${count.length} plates` }),
    el("p", { textContent: `${fronts} front halves on ${words[count.filter((p) => p.front).length]} plates, ${backs} back halves on ${count.filter((p) => !p.front).length > 1 ? "two more" : "one more"}. Made for ${art.shape ? `the ${form().name.toLowerCase()} ring and ` : ""}${art.arms} cams${art.arms === 3 ? `, one arm at the ${PLACES.find((p) => p.id === art.place).at}` : ""}. The arms go on the parts ${legNames().join(", ").replace(/, ([^,]+)$/, " and $1")}.` }),
    el("p", { textContent: `${bare ? "The front halves have their" : "Every front half has its"} number inside. Seen from the back they run clockwise, like the hours of a clock. The triangle points to the next part.${bare ? " The short end piece has none, it fits only at its own end." : ""} The back halves are all the same, except those for the arms${{ flat: " and the two of the flat top", open: " and the two short end pieces", below: " and the two short end pieces" }[art.shape] || (art.shape ? ", and the two at the ends are different too" : "")}.` }),
    ...(wider() ? [el("p", { className: "hard", textContent: `${STRIP} We recommend the ring "${wider().name}" (Layout) instead.` })] : []),
    el("p", { textContent: "For the 0.4 mm nozzle. Load the filaments in this order:" }),
    el("ol", { className: "ams" }, ...names.map((c, n) => { const li = el("li", { className: c === "clear" ? "clear" : "" }, el("i"), c === "clear" ? `${n + 1} Clear` : String(n + 1)); if (c !== "clear") li.style.setProperty("--c", c); return li; })),
    el("p", { className: "cost", textContent: `About ${Math.round(hours)} hours for all plates, ${changes} filament changes.` }),
    firstNote(false), go, el("button", { className: "quiet", textContent: "Save a picture", onclick: snap }));
  box.hidden = false;
  $("print").setAttribute("aria-expanded", "true");
}
const download = (blob, name) => { const a = el("a", { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
async function save(button) {
  if (busy) return;
  busy = true;
  const fine = ui.fine;
  button.textContent = "Painting the parts…";
  try {
    const bytes = await makeFile(art, fine, (p) => button.style.setProperty("--p", p));
    download(new Blob([bytes], { type: "model/3mf" }), `IT2 ${art.wled ? "WLED " : ""}ring - ${PATTERNS.find((p) => p.id === art.pattern?.id)?.name || "my art"}${art.arms === 4 ? " - 4 cams" : ""}${art.shape ? ` - ${form().name.toLowerCase()}` : art.arms === 3 && sceneOf(layoutOf(art)) !== "3" ? ` - arm at the ${PLACES.find((p) => p.id === art.place).at}` : ""}${fine && !art.wled ? " - 0.2 nozzle" : ""}${!art.wled ? "" : !frontOn() ? " - no front light" : !sideOn() ? " - no outside light" : ""}.3mf`);
    say("Done. Open the file in Bambu Studio.");
  } catch (e) { console.error(e); say("The file could not be made. Please try again."); }
  busy = false;
  if (!$("sheet").hidden) sheet();
}
async function snap() {
  const keep = ui.sel;
  ui.sel = null;
  download(await view.picture(2000, 2000), "IT2 ring.png");
  ui.sel = keep;
  view.wake();
}

// ---------------------------------------------------------------- the rest
let noteTimer = 0;
function say(text, ms = 3500) { $("note").textContent = text; $("note").classList.add("on"); clearTimeout(noteTimer); noteTimer = setTimeout(() => $("note").classList.remove("on"), ms); }
let hinted = false;
function hint(show) { if (show) say(matchMedia("(pointer: coarse)").matches ? "Drag to turn, pinch to get close" : "Drag to turn, scroll to get close", 6000); else if (!hinted) { hinted = true; if ($("note").textContent.startsWith("Drag to")) $("note").classList.remove("on"); } }
function dice() {
  const pick = (a) => a[Math.floor(Math.random() * a.length)], old = art.pattern?.id;
  const some = PATTERNS.filter((p) => fits(p) && p.id !== old), quiet = some.every((p) => p.quiet) || Math.random() < 0.7, p = pick(some.filter((p) => p.quiet === quiet)), sets = quiet ? CALM : PALETTES;
  art = dressed({ ...art, own: false }, p.id, { id: p.id, size: +(0.85 + Math.random() * 0.4).toFixed(2), seed: (Math.random() * 1e6) | 0 });
  if (Math.random() < 0.6) { const c = pick(sets); art.colors = art.wled && p.wled.swap ? [c[0], c[3], c[2], c[1]] : [...c]; }
  trial = null;
  repaintAll();
  commit();
  tray();
  spools();
}
for (const b of document.querySelectorAll("[data-tool]")) b.addEventListener("click", () => setTool(b.dataset.tool));
$("undo").onclick = () => travel(past, future);
$("redo").onclick = () => travel(future, past);
$("dice").onclick = dice;
$("layout").onclick = () => ($("places").hidden ? openPlaces() : closePops());
$("explode").onclick = () => {
  const on = !view.goal.open;
  view.goal.open = on ? 1 : 0;
  $("explode").setAttribute("aria-pressed", on);
  view.wake();
};
// only the ring: every bar goes, the button stays as the way back and fades while nothing moves
let bare = false, stillTimer = 0;
function hideUi(on) {
  finish();
  bare = on;
  root.classList.toggle("bare", on);
  $("hide").lastChild.textContent = on ? "Show UI" : "Hide UI";
  $("hide").title = on ? "Bring everything back (H)" : "Only the ring (H)";
  room();
  stir();
}
function stir() {
  clearTimeout(stillTimer);
  root.classList.remove("still");
  if (bare) stillTimer = setTimeout(() => root.classList.add("still"), 2500);
}
for (const e of ["pointermove", "pointerdown", "keydown"]) addEventListener(e, () => bare && stir(), true);
$("hide").onclick = () => { hideUi(!bare); $("hide").blur(); };
$("lamp").onclick = () => { ui.night = !ui.night; view.setNight(ui.night); theme(); store(); };
$("guide").onclick = () => ($("guidebox").hidden ? openGuide(guide.page) : closePops());
$("print").onclick = () => { if ($("sheet").hidden) { closePops("sheet"); sheet(); } else closePops(); };
const welcome = createWelcome({ open: openPlaces, close: () => closePops() });
addEventListener("keydown", (e) => {
  if (welcome.on) return;
  const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) && document.activeElement.type !== "range", mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && k === "z" && !typing) { e.preventDefault(); e.shiftKey ? travel(future, past) : travel(past, future); }
  else if (mod && k === "y" && !typing) { e.preventDefault(); travel(future, past); }
  else if (mod && k === "s") { e.preventDefault(); if (bare) hideUi(false); if ($("sheet").hidden) $("print").click(); }
  else if (bare && k === "escape" || k === "h" && !mod && !typing && !selected()) hideUi(!bare);
  else if (k === "t" && !mod && !typing && !selected()) { e.preventDefault(); if (ui.tool !== "text") setTool("text"); }
  else if (k === "escape") { ui.sel ? finish() : closePops(); }
  else if ((k === "delete" || k === "backspace") && !typing && selected()) { e.preventDefault(); remove(selected()); }
  else if (k.length === 1 && !mod && !typing && selected()) edit(selected(), ui.copy); // the letter lands in the word
});
addEventListener("resize", () => { if (!view) return; more(); room(); if (!$("places").hidden) openPlaces(); });
window.visualViewport?.addEventListener("resize", () => view && room());

async function start() {
  const base = new URL("../model/", import.meta.url);
  const restored = restore();
  await Promise.all([...FONTS.map((f) => document.fonts.load(fontCss(f, 20), "Aa1"))]);
  await restoreFonts();
  forgetFonts();
  forgetFits();
  root.classList.toggle("night", ui.night);
  setLine(art);
  setArms(layoutOf(art));
  view = await createView(stage, base);
  view.setNight(ui.night, true);
  view.setLength(art.armSize || "medium", true);
  if (!restored) { art = dressed(art, "shift"); saved = snapshot(); }
  view.onFrame(frameItem);
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.studio = { view, get art() { return art; } };
  Object.assign(view.cam.room, { top: 62, bottom: 170 });
  syncArms();
  spools();
  tray();
  buttons();
  requestAnimationFrame(() => requestAnimationFrame(async () => {
    $("cover").classList.add("gone");
    await welcome.run();
    if (location.hash === "#guide") openGuide(); else hint(true);
  }));
}
start().catch((e) => { console.error(e); $("cover").textContent = "The 3D view could not start. Please try another browser."; });

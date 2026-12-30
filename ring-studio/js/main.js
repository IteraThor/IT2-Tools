import { createView, TEX_PAD } from "./view.js";
import { loadParts, LEN, PARTS, PART_LEN, midOf, setArms, BAND, FLAT_V0, FLAT_V1, R0 } from "./ring.js";
import { fitWord, forgetFits } from "./fit.js";
import { FONTS, closest, fontCss, boxOf, copiesOf, drawPattern, drawItems, isClear, partsOf, forgetFonts } from "./art.js";
import { PATTERNS, PALETTES, CALM } from "./patterns.js";
import { OWN, isOwn, nameOf, addFont, dropFont, restoreFonts } from "./ownfonts.js";
import { estimate, usedInks, makeFile } from "./print.js";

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
// own = the person chose the colors, font and slant the same for the letters; gone = hours without a word
let art = { arms: 3, colors: [...PALETTES[0]], own: false, pattern: null, items: [] };
const ui = { tool: "pattern", color: 1, sel: null, night: false, fine: false };
const KEY = "it2-ring-studio-2";
const past = [], future = [];
let saved = JSON.stringify(art), nextId = 1;

const selected = () => art.items.find((i) => i.id === ui.sel) || null;
const newId = () => nextId++;
const design = (id) => PATTERNS.find((p) => p.id === id);
// Designs are made for three arms. With four, standing as an X, words go between them: 12, 3, 6 and 9 o'clock.
const clockOf = (hour, arms) => (arms === 4 ? { 2: 3, 4: 3, 8: 9, 10: 9 }[hour] ?? hour : hour);
// Words that belong to an hour (hour = from the design, at = added with +) stand on it. With four arms there is a
// joint: fit.js puts it between two letters.
const spotOf = (it, a) => (LEN * (it.hour === undefined ? it.at : clockOf(it.hour, a.arms))) / 12;
// puts them there; true when something moved
function seat(a = art) {
  let moved = false;
  for (const it of a.items) {
    if (it.type !== "text" || (it.hour ?? it.at) === undefined) continue;
    const u = spotOf(it, a), { off, open } = a.arms === 4 ? fitWord(it) : { off: 0, open: 0 };
    if (Math.abs(u - it.u) + Math.abs(off - (it.off || 0)) + Math.abs(open - (it.open || 0)) > 0.01) Object.assign(it, { u, off, open }), (moved = true);
  }
  return moved;
}
// The art with another design on it. A design brings words for some hours of the clock; words the person
// wrote stay at their hour in the look of the new design, and words that were moved stay as they are.
function dressed(a, id, pattern = { id, size: 1, seed: 4 }) {
  const d = design(id), loose = a.items.filter((i) => i.hour === undefined).map((i) => ({ ...i })), mine = a.items.filter((i) => i.mine && i.hour !== undefined), gone = a.gone || [];
  const far = (u) => loose.every((k) => copiesOf(k).every((q) => Math.abs(wrapU(q.u - u)) > 45));
  seat({ ...a, items: loose });
  const look = d?.words || [], main = look[0], spec = [...look], has = new Set(look.map((w) => w[2]));
  for (const m of mine) if (!has.has(m.hour)) spec.push(main ? [m.text, main[1], m.hour, main[3], main[4]] : [m.text, m.font, m.hour, m.size, m.color]);
  const words = [], taken = new Set(), first = (w) => (mine.some((m) => m.hour === w[2]) ? 0 : 1);
  for (const [text, font, hour, size, color] of spec.sort((x, y) => first(x) - first(y))) {
    const own = mine.find((m) => m.hour === hour), clock = clockOf(hour, a.arms);
    if (gone.includes(hour) || taken.has(clock)) continue;
    const it = { id: 1000 + hour, type: "text", text: own?.text ?? text, font: a.font || font, slant: a.slant ?? !!d?.slant, u: 0, v: BAND / 2, size, rot: 0, color, repeat: 1, hour, mine: !!own };
    seat({ ...a, items: [it] });
    if (!far(it.u)) continue;
    taken.add(clock);
    words.push(it);
  }
  return { ...a, colors: a.own || !d ? a.colors : [...d.colors], pattern: d ? pattern : null, items: [...words, ...loose] };
}
const snapshot = () => JSON.stringify(art);

// one step for undo; call after a change is complete
function commit() {
  if (seat()) repaintAll();
  const now = snapshot();
  if (now === saved) return;
  past.push(saved);
  if (past.length > 80) past.shift();
  future.length = 0;
  saved = now;
  store();
  buttons();
}
function travel(from, to) {
  if (!from.length) return;
  to.push(saved);
  saved = from.pop();
  art = JSON.parse(saved);
  if (!selected()) { ui.sel = null; if (ui.tool === "text") ui.tool = null; }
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
    art.items = art.items.filter((i) => i.type === "text"); // older versions had drawings
    for (const i of [art, ...art.items]) if (i.font) i.font = closest(i.font);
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
const shown = () => trial || art;
function paintPartNow(k, patternToo) {
  const { canvas, ctx } = view.paint[k], px = canvas.width / (PART_LEN + 2 * TEX_PAD), mid = midOf(k), a = shown();
  const u0 = mid - PART_LEN / 2 - TEX_PAD, u1 = mid + PART_LEN / 2 + TEX_PAD;
  if (patternToo) {
    under[k] ||= el("canvas", { width: canvas.width, height: canvas.height }).getContext("2d", { willReadFrequently: true });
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
  if (design(art.pattern?.id)?.quiet) patternDirty = true; // its lines give way to words
  paintRaf ||= requestAnimationFrame(() => {
    paintRaf = 0;
    if (patternDirty) for (let k = 0; k < PARTS; k++) todo.add(k);
    for (const k of todo) paintPartNow(k, patternDirty);
    todo.clear();
    patternDirty = false;
    view.setBody(shown().colors[0]);
  });
}
function repaintAll() {
  seat();
  patternDirty = true;
  repaint([]);
}
// number of arms: get that room first, then turn ring, paint and words together
async function syncArms() {
  const n = art.arms === 4 ? 4 : 3;
  for (const b of document.querySelectorAll("[data-arms]")) b.setAttribute("aria-pressed", String(+b.dataset.arms === n));
  try { await view.prepare(n); } catch (e) { console.error(e); return say("The other scene could not be loaded."); }
  if (n !== (art.arms === 4 ? 4 : 3)) return;
  setArms(n);
  view.show(n);
  repaintAll();
}
async function pickArms(n) {
  if (n === art.arms) return;
  art = { ...dressed({ ...art, arms: n }, art.pattern?.id ?? null, art.pattern), colors: art.colors };
  if (!selected()) { ui.sel = null; if (ui.tool === "text") ui.tool = null; }
  commit();
  await syncArms();
  tray();
  spools();
}
// change one item and repaint only the parts it was and is on
function change(it, props) {
  const before = partsOf(it);
  Object.assign(it, props);
  if ("text" in props) { it.mine = true; seat(); }
  else if ("u" in props) { delete it.hour; delete it.at; it.off = it.open = 0; }  // moved by hand: stays where it is put
  else if ("size" in props || "repeat" in props) { if (it.hour !== undefined) it.at = clockOf(it.hour, art.arms); delete it.hour; seat(); } // out of the design's hands now
  repaint([...before, ...partsOf(it)]);
}

// ---------------------------------------------------------------- bars
const lum = (h) => [1, 3, 5].reduce((s, i, k) => s + (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2 * [0.2126, 0.7152, 0.0722][k], 0);
const contrast = (a, b) => { const x = lum(a) + 0.05, y = lum(b) + 0.05; return Math.max(x, y) / Math.min(x, y); };
function theme() {
  // the buttons take the first ink of the art that stands out from the bar
  const bar = ui.night ? "#f3efe6" : "#141414", hot = [1, 2, 3].map((i) => art.colors[i]).find((c) => contrast(c, bar) > 2.4) || (ui.night ? "#141414" : "#f3efe6");
  root.style.setProperty("--hot", hot);
  root.style.setProperty("--onhot", lum(hot) > 0.22 ? "#141414" : "#ffffff");
  root.classList.toggle("night", ui.night);
  $("lamp").setAttribute("aria-pressed", ui.night);
  $("lamp").setAttribute("aria-label", ui.night ? "Turn on the room light" : "Turn off the room light");
}
function buttons() {
  $("undo").disabled = !past.length;
  $("redo").disabled = !future.length;
}
function spools() {
  const names = ["Ring", "Color 1", "Color 2", "Color 3"];
  $("spools").replaceChildren(...art.colors.map((c, i) => el("button", {
    title: names[i], "aria-label": `${names[i]}, ${c}`, "aria-pressed": String(ui.color === i && selected()?.type === "text"),
    innerHTML: `<svg viewBox="0 0 40 40"><circle class="on" cx="20" cy="20" r="21.5"/><circle cx="20" cy="20" r="17.5" fill="${c}" stroke="none"/>${[16, 14.4, 12.8, 11.2, 9.6].map((r) => `<circle class="wind" cx="20" cy="20" r="${r}"/>`).join("")}<circle class="edge" cx="20" cy="20" r="17.5"/><circle class="hub" cx="20" cy="20" r="6.5"/><path d="M20 20V15.5M20 20l3.9 2.2M20 20l-3.9 2.2" stroke-width="1.6"/></svg>`,
    onclick: (e) => tapSpool(i, e.currentTarget),
  })));
  theme();
}
function tapSpool(i) {
  const s = selected(), takes = s && s.type === "text";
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
function openPicker(i) {
  closePops("picker");
  const box = $("picker"), own = el("input", { type: "color", value: art.colors[i], oninput: () => setColor(i, own.value), onchange: () => { commit(); openPicker(i); } });
  box.replaceChildren(
    el("div", { className: "colors" }, ...FILAMENTS.map(([n, c]) => el("button", { title: n, "aria-label": n, "aria-pressed": String(c.toLowerCase() === art.colors[i].toLowerCase()), style: `background:${c}`, onclick: () => { setColor(i, c); commit(); openPicker(i); } }))),
    el("label", { className: "own" }, own, "Your own color"));
  box.hidden = false;
  const b = $("spools").children[i].getBoundingClientRect(), w = box.offsetWidth;
  box.style.left = `${clamp(b.left + b.width / 2 - w / 2, 12, innerWidth - w - 12)}px`;
  box.style.top = `${b.top - box.offsetHeight - 16}px`;
}
function closePops(keep) {
  if (keep !== "picker") $("picker").hidden = true;
  if (keep !== "sheet") { $("sheet").hidden = true; $("print").setAttribute("aria-expanded", "false"); }
}

function setTool(t) {
  ui.tool = ui.tool === t && t !== "text" ? null : t;
  closePops();
  if (ui.tool !== "text" && selected()?.type === "text") ui.sel = null;
  if (ui.tool === "text" && selected()?.type !== "text") {
    const first = wordsAround()[0];
    if (first) ui.sel = first.id;
    else addText();
  }
  if (selected()?.color !== undefined) ui.color = selected().color;
  if (selected()) visit(selected().u);
  else if (!ui.tool || ui.tool === "pattern") zoomTo(0);
  tray();
  spools();
  view.wake();
}
function markTools() {
  for (const b of document.querySelectorAll("[data-tool]")) b.setAttribute("aria-pressed", String(b.dataset.tool === ui.tool));
}

// ---------------------------------------------------------------- the open tool
const stepper = (label, get, set) => {
  const STEPS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 24, 30], out = el("span", { title: label }, `${get()}×`);
  const go = (d) => { const i = STEPS.findIndex((s) => s >= get()), n = STEPS[clamp(i + d, 0, STEPS.length - 1)]; set(n); out.textContent = `${n}×`; };
  return el("div", { className: "count", role: "group", "aria-label": label }, el("button", { className: "round", "aria-label": "Fewer", textContent: "−", onclick: () => go(-1) }), out, el("button", { className: "round", "aria-label": "More", textContent: "+", onclick: () => go(1) }));
};
const toggle = (label, get, set) => { const b = el("button", { className: "pill", "aria-pressed": String(get()), textContent: label, onclick: () => { set(!get()); b.setAttribute("aria-pressed", String(get())); } }); return b; };
const PLUS = '<path d="M12 5v14M5 12h14"/>', NEXT = '<path d="M5 12h14M13 6l6 6-6 6"/>', BACK = '<path d="M19 12H5M11 6l-6 6 6 6"/>', BIN = '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7"/>', AGAIN = '<path d="M19 12a7 7 0 1 1-2.2-5.1M19 3.5V8h-4.5"/>';

function tray() {
  markTools();
  const box = $("tray"), s = selected(), parts = [];
  const keep = box.querySelector(".reel")?.scrollLeft;
  if (ui.tool === "pattern") {
    const step = (way) => () => { const r = box.querySelector(".reel"); r.scrollBy({ left: way * CHIP * Math.floor(r.clientWidth / CHIP), behavior: "smooth" }); };
    parts.push(el("div", { className: "deck" }, iconButton("Designs before", BACK, step(-1), "round step"), el("div", { className: "reel", onscroll: more }, ...[{ id: null, name: "Plain" }, ...PATTERNS].map((p) => el("button", {
      className: "chip", "aria-pressed": String((art.pattern?.id ?? null) === p.id), "data-id": p.id ?? "", onclick: () => pickPattern(p.id),
      onpointerenter: (e) => e.pointerType === "mouse" && tryOn(p.id), onpointerleave: () => tryOn(),
    }, el("canvas", { width: 224, height: 108 }), el("b", { textContent: p.name })))),
      el("button", { className: "step next", title: "More designs", onclick: step(1), innerHTML: `<span></span><em> more</em>${icon(NEXT)}` })));
    if (art.pattern) {
      const r = el("input", { type: "range", min: 0.6, max: 1.8, step: 0.05, value: art.pattern.size, "aria-label": "Size", title: "Size", oninput: () => { art.pattern.size = +r.value; repaintAll(); }, onchange: () => { chips(); commit(); } });
      const chance = !design(art.pattern.id).quiet || ["shift", "hex", "sakura", "seigaiha"].includes(art.pattern.id);
      parts.push(el("div", { className: "bar" }, el("div", { className: "size" }, r), !chance ? null : iconButton("Another version", AGAIN, () => { art.pattern.seed = (Math.random() * 1e6) | 0; repaintAll(); chips(); commit(); })));
    }
  } else if (ui.tool === "text" && s) {
    const say = () => s.text.trim().slice(0, 12) || "Your text", all = (props) => { for (const i of art.items) if (i.type === "text") Object.assign(i, props); Object.assign(art, props); repaintAll(); commit(); tray(); };
    const faces = [...OWN, ...FONTS].map((f) => { const b = el("button", { className: "pill face", title: nameOf(f), "aria-label": nameOf(f), "aria-pressed": String(s.font === f), textContent: say(), onclick: () => all({ font: f }) }); b.style.font = fontCss(f, f === "Press Start 2P" ? 12 : 19); b.style.lineHeight = "44px"; if (s.slant) b.style.fontStyle = "oblique"; return b; });
    const input = el("input", { id: "words", value: s.text, maxLength: 60, placeholder: "Your text", autocomplete: "off", spellcheck: false, "aria-label": "Text on the ring", oninput: () => { change(s, { text: input.value }); for (const b of faces) b.textContent = say(); }, onchange: () => { if (!input.value.trim()) remove(s); commit(); }, onkeydown: (e) => e.key === "Enter" && input.blur() });
    const list = wordsAround();
    parts.push(el("div", { className: "bar" }, input, list.length > 1 ? iconButton("Next text", NEXT, () => { const n = list[(list.indexOf(s) + 1) % list.length]; ui.sel = n.id; ui.color = n.color; aim((n.u / LEN) * 2 * Math.PI); tray(); spools(); view.wake(); }) : null, iconButton("Add another text", PLUS, () => { addText(); tray(); spools(); })),
      el("div", { className: "bar wide faces" }, ...faces),
      el("div", { className: "bar opts" }, el("button", { className: "pill", title: "Use a font file of your own. It stays in this browser.", textContent: "Your font", onclick: () => $("fontfile").click() }),
        isOwn(s.font) ? iconButton("Remove this font", BIN, () => forgetFont(s.font)) : null, el("i"), toggle("Slant", () => !!s.slant, (on) => all({ slant: on })), el("i"), toggle("Clear around", () => isClear(art), (on) => { delete art.clear; if (isClear(art) !== on) art.clear = on; repaintAll(); commit(); tray(); }), el("i"), stepper("Repeat around the ring", () => s.repeat, (n) => { change(s, { repeat: n }); commit(); })));
  }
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
  const faces = box.querySelector(".faces"), face = faces?.querySelector('[aria-pressed="true"]');
  if (face) faces.scrollLeft = face.offsetLeft - faces.offsetLeft - faces.clientWidth / 2 + face.offsetWidth / 2;
  for (const r of [reel, faces]) r?.addEventListener("wheel", (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { r.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  room();
}
// The row of designs always ends in half a design, and its arrows say that there is more, and how much.
const CHIP = 114;                    // pixels from one design to the next, see .chip
function more() {
  const reel = $("tray").querySelector(".reel");
  if (!reel) return;
  const deck = reel.parentNode, bar = deck.nextElementSibling, own = getComputedStyle($("tray")).flexWrap === "wrap"; // on small screens the row has a line of its own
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
  view.goal.room.top = 62;
  view.goal.room.bottom = innerHeight - low.top + 4;
  view.wake();
}

// Each pattern is shown as a short piece of the ring in the current colors.
let chipRaf = 0;
function chips() {
  if (chipRaf) return;
  chipRaf = requestAnimationFrame(() => {
    chipRaf = 0;
    const flat = el("canvas", { width: 224, height: 72 }).getContext("2d", { willReadFrequently: true }), px = 72 / (FLAT_V1 - FLAT_V0 + 5);
    for (const b of document.querySelectorAll(".chip")) {
      const id = b.dataset.id || null, a = art.pattern?.id === id ? art : dressed({ ...art, items: [] }, id), u0 = -112 / px, d = design(id);
      const mid = id === "segments" ? LEN / 40 : id === "wings" ? LEN / 6 : id === "shift" || id === "ticks" || id === "hex" || id === "sakura" || id === "seigaiha" ? LEN / 4 : d?.quiet ? 14 + (a.items.find((i) => i.hour === 0)?.u ?? 0) : 0;
      flat.setTransform(px, 0, 0, -px, 112 - mid * px, 72 + (FLAT_V0 - 2.5) * px);
      drawPattern(flat, a, a.colors, mid + u0, mid - u0);
      if (d?.quiet) drawItems(flat, a, a.colors, mid + u0, mid - u0);
      flat.setTransform(1, 0, 0, 1, 0, 0);
      const g = flat.createLinearGradient(0, 0, 0, 72);
      for (const [t, c] of [[0, "rgba(0,0,0,.1)"], [0.1, "rgba(255,255,255,.3)"], [0.28, "rgba(255,255,255,.07)"], [0.72, "rgba(0,0,0,.02)"], [1, "rgba(0,0,0,.5)"]]) g.addColorStop(t, c);
      flat.fillStyle = g;
      flat.fillRect(0, 0, 224, 72);
      const c = b.firstChild.getContext("2d");
      c.clearRect(0, 0, 224, 108);
      for (let x = 6; x < 218; x++) { const d = (x - 112) / 112; c.drawImage(flat.canvas, x, 0, 1, 72, x, 8 + 22 * d * d, 1, 72); }
    }
  });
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
function addText() {
  // the first free place that no arm covers, below first
  const taken = wordsAround().flatMap((i) => copiesOf(i).map((q) => q.u)), like = selected() || wordsAround()[0];
  const it = { id: newId(), type: "text", text: "GAME ON", font: art.font || like?.font || "Righteous", slant: art.slant ?? !!like?.slant, u: 0, v: BAND / 2, size: 9, rot: 0, color: like?.color || bestInk(), repeat: 1 };
  it.at = (art.arms === 4 ? [6, 0, 3, 9, 2, 4, 8, 10] : [6, 0, 4, 8, 2, 10, 3, 7, 11]).find((h) => { const u = spotOf({ ...it, at: h }, art); return taken.every((t) => Math.abs(wrapU(t - u)) > 60); }) ?? 6;
  seat({ ...art, items: [it] });
  art.items.push(it);
  ui.sel = it.id;
  ui.color = it.color;
  repaint(partsOf(it));
  commit();
  if (view.goal.near > 0.4) aim((it.u / LEN) * 2 * Math.PI);
}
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
  if (s) tray();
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
}
// the ink that stands out best from everything else
const bestInk = () => [1, 2, 3].map((i) => [i, contrast(art.colors[0], art.colors[i])]).sort((a, b) => b[1] - a[1])[0][0];
function remove(it) {
  const p = partsOf(it);
  if (it.hour !== undefined) (art.gone ||= []).push(it.hour);
  art.items = art.items.filter((i) => i !== it);
  if (ui.sel === it.id) ui.sel = null;
  repaint(p);
  commit();
  if (ui.tool === "text" && !ui.sel) ui.tool = null;
  tray();
  spools();
  view.wake();
}

// ---------------------------------------------------------------- pointer on the ring
const stage = $("stage"), touches = new Map();
let act = null;
const wrapU = (d) => ((((d + LEN / 2) % LEN) + LEN) % LEN) - LEN / 2;
function hit(p) {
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
  if (document.activeElement !== document.body) document.activeElement.blur();
  touches.set(e.pointerId, e);
  try { stage.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  if (touches.size === 2) { const [a, b] = [...touches.values()]; act = { kind: "pinch", d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), near: view.goal.near }; return; }
  const p = e.button === 0 ? view.pick(e.clientX, e.clientY, e.pointerType === "touch" ? 6 : 1) : null;
  const h = p ? hit(p) : null;
  if (h) {
    ui.sel = h.it.id;
    ui.tool = h.it.type;
    if (h.it.color !== undefined) ui.color = h.it.color;
    act = { kind: "move", it: h.it, u: h.it.u + copiesOf(h.it)[0].u - copiesOf({ ...h.it, off: 0 })[0].u, v: h.it.v, from: p };
    tray();
    spools();
    view.wake();
  } else act = { kind: "look", x: e.clientX, y: e.clientY, moved: 0 };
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
    const p = view.pick(e.clientX, e.clientY, 60);
    if (!p) return;
    let v = act.v + p.v - act.from.v;
    if (Math.abs(v - BAND / 2) < 1.8) v = BAND / 2;
    change(act.it, { u: (act.u + wrapU(p.u - act.from.u) + LEN) % LEN, v: clamp(v, FLAT_V0, FLAT_V1) });
    view.wake();
  }
});
const release = (e) => {
  touches.delete(e.pointerId);
  if (!act) return;
  if (act.kind === "look" && act.moved < 5 && ui.sel) { ui.sel = null; if (ui.tool === "text") ui.tool = null; tray(); spools(); view.wake(); }
  if (act.kind === "move") commit();
  if (!touches.size) act = null;
  else if (act.kind === "pinch") { const t = [...touches.values()][0]; act = { kind: "look", x: t.clientX, y: t.clientY, moved: 99 }; }
  stage.classList.remove("busy");
};
stage.addEventListener("pointerup", release);
stage.addEventListener("pointercancel", release);
function hover(e) {
  if (e.pointerType === "touch") return;
  const p = view.pick(e.clientX, e.clientY, 1);
  stage.classList.toggle("item", !!p && !!hit(p));
}
// Far away a drag walks around the ring; close to it, it slides along it.
function look(dx, dy) {
  const g = view.goal, n = clamp((g.near - 0.25) / 0.4, 0, 1), a = view.cam.at, tx = Math.cos(a), ty = Math.sin(a);
  const along = dx * tx + dy * ty, ox = dx - along * tx * n, oy = dy - along * ty * n;
  if (n) g.at -= (n * along * view.scaleAt((a / 2 / Math.PI) * LEN, BAND / 2)) / R0;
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
// words are small on the whole ring: go there
function visit(u) {
  if (view.goal.near > 0.4) return;
  aim((u / LEN) * 2 * Math.PI);
  view.goal.near = 0.8;
  hint(false);
  view.wake();
}
function zoomTo(near, x, y) {
  const g = view.goal;
  near = clamp(near, 0, 1);
  if (near > g.near && g.near < 0.35) {
    // go to the place on the ring the pointer is at, seen from the middle
    const c = [0, 1, 2, 3].map((i) => view.project((i * LEN) / 4, BAND / 2)), mx = (c[0].x + c[1].x + c[2].x + c[3].x) / 4, my = (c[0].y + c[1].y + c[2].y + c[3].y) / 4;
    let best = 0, d = Infinity;
    for (let i = 0; i < 120; i++) { const q = view.project((i * LEN) / 120, BAND / 2), ex = q.x - mx, ey = q.y - my, px = x - mx, py = y - my, m = -(ex * px + ey * py) / (Math.hypot(ex, ey) * (Math.hypot(px, py) || 1)); if (m < d) (d = m), (best = i); }
    aim((best / 120) * 2 * Math.PI);
  }
  if (!near && home) { Object.assign(g, home); home = null; }
  g.near = near;
  view.wake();
  hint(false);
}
stage.addEventListener("wheel", (e) => { e.preventDefault(); zoomTo(view.goal.near - clamp(e.deltaY * (e.deltaMode ? 30 : 1), -160, 160) * 0.0013, e.clientX, e.clientY); }, { passive: false });
stage.addEventListener("dblclick", (e) => zoomTo(view.goal.near > 0.4 ? 0 : 0.85, e.clientX, e.clientY));
stage.addEventListener("contextmenu", (e) => e.preventDefault());

// ---------------------------------------------------------------- frame around the chosen thing
const over = $("over"), NS = "http://www.w3.org/2000/svg";
const s = (tag, attrs, html = "") => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.innerHTML = html; return e; };
const boxPath = s("path", { class: "box" });
const grow = s("g", { class: "grow" }, '<circle class="hit" r="22"/><circle r="11"/><path d="m-4-4 8 8M-4-.5V-4h3.5M4 .5V4H.5"/>'), kill = s("g", { class: "kill" }, '<circle class="hit" r="22"/><circle r="11"/><path d="m-3.5-3.5 7 7m0-7-7 7"/>');
over.append(boxPath, grow, kill);
function frameItem() {
  root.classList.toggle("near", view.cam.near > 0.25);
  const it = selected(), show = !!it;
  for (const e of [boxPath, grow, kill]) e.style.display = show ? "" : "none";
  if (!show) return;
  const b = boxOf(it), q = copiesOf(it)[0], c = Math.cos(q.rot), n = Math.sin(q.rot), W = b.w / 2 + 2, H = b.h / 2 + 1.5;
  const at = (x, y) => view.project(q.u + x * c - y * n, q.v + x * n + y * c, 0.4), path = [], N = Math.ceil(clamp(b.w / 6, 4, 60));
  for (const [x0, y0, x1, y1, m] of [[-W, H, W, H, N], [W, H, W, -H, 6], [W, -H, -W, -H, N], [-W, -H, -W, H, 6]]) for (let i = 0; i < m; i++) { const p = at(x0 + ((x1 - x0) * i) / m, y0 + ((y1 - y0) * i) / m); path.push(`${p.x.toFixed(1)} ${p.y.toFixed(1)}`); }
  boxPath.setAttribute("d", `M${path.join("L")}Z`);
  // buttons a little outside the corners, so small things stay visible
  const mid = at(0, 0), put = (g, p) => { const d = Math.hypot(p.x - mid.x, p.y - mid.y) || 1, k = 1 + 9 / d; g.setAttribute("transform", `translate(${(mid.x + (p.x - mid.x) * k).toFixed(1)} ${(mid.y + (p.y - mid.y) * k).toFixed(1)})`); };
  put(grow, at(W, -H));
  put(kill, at(W, H));
}
kill.addEventListener("click", () => selected() && remove(selected()));
grow.addEventListener("pointerdown", (e) => {
  const it = selected();
  if (!it) return;
  e.preventDefault();
  grow.setPointerCapture(e.pointerId);
  const q = copiesOf(it)[0], mid = view.project(q.u, q.v), start = { d: Math.hypot(e.clientX - mid.x, e.clientY - mid.y), a: Math.atan2(e.clientY - mid.y, e.clientX - mid.x), size: it.size, rot: it.rot || 0 };
  const move = (m) => {
    const d = Math.hypot(m.clientX - mid.x, m.clientY - mid.y), a = Math.atan2(m.clientY - mid.y, m.clientX - mid.x);
    let rot = start.rot - (a - start.a);
    rot = Math.atan2(Math.sin(rot), Math.cos(rot));
    for (const k of [0, Math.PI / 2, -Math.PI / 2, Math.PI, -Math.PI]) if (Math.abs(rot - k) < 0.12) rot = k;
    change(it, { size: clamp((start.size * d) / Math.max(8, start.d), 3, 60), rot });
    view.wake();
  };
  const up = () => { grow.removeEventListener("pointermove", move); commit(); };
  grow.addEventListener("pointermove", move);
  grow.addEventListener("pointerup", up, { once: true });
  grow.addEventListener("pointercancel", up, { once: true });
});

// ---------------------------------------------------------------- print
let busy = false;
function sheet() {
  const box = $("sheet"), used = usedInks(art), r = [false, true].map((fine) => estimate(art, fine)), now = r[+ui.fine];
  const go = el("button", { className: "go", textContent: "Download for Bambu Studio", onclick: () => save(go) });
  box.replaceChildren(
    el("h2", { textContent: "12 parts, 2 plates" }),
    el("p", { textContent: `${art.arms} parts with a seat for an arm, ${PARTS - art.arms} plain.` }),
    el("p", { textContent: `The back of each part shows its place, as on a clock seen from the front. ${art.arms === 4 ? "12:30 goes just right of the top." : "12 goes to the top."} The arrow on ${art.arms === 4 ? "1:30 points to 2:30" : "1 points to 2"}.` }),
    el("p", { className: "ask", textContent: "Which nozzle do you print with?" }),
    el("div", { className: "nozzles" }, ...[["0.4 mm", "Standard"], ["0.2 mm", "Finer detail, very slow"]].map(([size, what], i) => el("button", { "aria-pressed": String(+ui.fine === i), onclick: () => { ui.fine = !!i; sheet(); } }, el("b", { textContent: size }), el("span", { textContent: `About ${Math.round(r[i].hours)} hours` }), el("small", { textContent: what })))),
    el("p", { textContent: used.length > 1 ? "Load the filaments in this order:" : "One filament is all you need." }),
    el("ol", { className: "ams" }, ...used.map((i, n) => { const li = el("li", {}, el("i"), String(n + 1)); li.style.setProperty("--c", art.colors[i]); return li; })),
    el("p", { className: "cost", textContent: `About ${Math.round(now.hours)} hours for both plates, ${now.changes ? `${now.changes} color changes` : "no color changes"}.` }),
    go, el("button", { className: "quiet", textContent: "Save a picture", onclick: snap }));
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
    const bytes = await makeFile(art, parts, fine, (p) => button.style.setProperty("--p", p));
    download(new Blob([bytes], { type: "model/3mf" }), `IT2 ring - ${PATTERNS.find((p) => p.id === art.pattern?.id)?.name || "my art"}${fine ? " - 0.2 nozzle" : ""}.3mf`);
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
  const quiet = Math.random() < 0.7, all = PATTERNS.filter((p) => p.quiet === quiet && p.id !== old), p = pick(all), sets = quiet ? CALM : PALETTES;
  art = dressed({ ...art, own: false }, p.id, { id: p.id, size: +(0.85 + Math.random() * 0.4).toFixed(2), seed: (Math.random() * 1e6) | 0 });
  if (Math.random() < 0.6) art.colors = [...pick(sets)];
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
for (const b of document.querySelectorAll("[data-arms]")) b.onclick = () => pickArms(+b.dataset.arms);
$("explode").onclick = () => {
  const on = !view.goal.open;
  view.goal.open = on ? 1 : 0;
  $("explode").setAttribute("aria-pressed", on);
  $("explode").title = on ? "Put the parts together" : "Take the ring apart";
  $("explode").setAttribute("aria-label", $("explode").title);
  view.wake();
};
$("lamp").onclick = () => { ui.night = !ui.night; view.setNight(ui.night); theme(); store(); };
$("print").onclick = () => { if ($("sheet").hidden) { closePops("sheet"); sheet(); } else closePops(); };
addEventListener("keydown", (e) => {
  const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) && document.activeElement.type !== "range", mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && k === "z" && !typing) { e.preventDefault(); e.shiftKey ? travel(future, past) : travel(past, future); }
  else if (mod && k === "y" && !typing) { e.preventDefault(); travel(future, past); }
  else if (mod && k === "s") { e.preventDefault(); if ($("sheet").hidden) $("print").click(); }
  else if (k === "escape") { closePops(); if (ui.sel) { ui.sel = null; if (ui.tool === "text") ui.tool = null; tray(); spools(); view.wake(); } }
  else if ((k === "delete" || k === "backspace") && !typing && selected()) { e.preventDefault(); remove(selected()); }
});
addEventListener("resize", () => { if (view) more(), room(); });

let parts;
async function start() {
  const base = new URL("../model/", import.meta.url);
  const restored = restore();
  await Promise.all([...FONTS.map((f) => document.fonts.load(fontCss(f, 20), "Aa1"))]);
  await restoreFonts();
  forgetFonts();
  forgetFits();
  root.classList.toggle("night", ui.night);
  setArms(art.arms);
  parts = await loadParts(base);
  view = await createView(stage, parts, base);
  view.setNight(ui.night, true);
  if (!restored) { art = dressed(art, "pro"); saved = snapshot(); }
  view.onFrame(frameItem);
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.studio = { view, parts, get art() { return art; } };
  Object.assign(view.cam.room, { top: 62, bottom: 170 });
  syncArms();
  spools();
  tray();
  buttons();
  requestAnimationFrame(() => requestAnimationFrame(() => { $("cover").classList.add("gone"); hint(true); }));
}
start().catch((e) => { console.error(e); $("cover").textContent = "The 3D view could not start. Please try another browser."; });

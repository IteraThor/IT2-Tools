// State, bars and saving.
import { loadHead, loadSettings, SIZES, SIZE_NAME, KIND_NAME } from "./head.js";
import { BASE, MOST, cutInto, first, keyOf, label, meshOf, sourceOf, valid } from "./design.js";
import { FONTS, SHAPES, readPicture, guessTake } from "./source.js";
import { fit, boundsOf, turned, toHead, fromHead, roomOf, layersOf, narrow } from "./place.js";
import { createView } from "./view.js";
import { build3mf } from "./file3mf.js";
import { FILAMENTS } from "./colors.js";
import { OWN, isOwn, nameOf, addFont, dropFont, restoreFonts } from "../../ring-studio/js/ownfonts.js";

const $ = (id) => document.getElementById(id), all = (q) => [...document.querySelectorAll(q)];
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k in e && !k.includes("-") ? (e[k] = v) : e.setAttribute(k, v); e.append(...kids); return e; };
const icon = (inner) => { const t = document.createElement("template"); t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`; return t.content.firstChild; };
const ICON = {
  text: '<path d="M5 7.5V5h14v2.5M12 5v14M9 19h6"/>', picture: '<rect x="4" y="5" width="16" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m5 17 4.5-4 3 2.5L16 11l4 4.5"/>', shape: '<rect x="4" y="6" width="16" height="12" rx="3.5"/>',
  mirror: '<path d="M12 4v16M9 7l-5 10h5zM15 7l5 10h-5z"/>', center: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5"/><circle cx="12" cy="12" r="1.5"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 5.5A2.5 2.5 0 0 0 13.500 4H7a3 3 0 0 0-3 3v6.500A2.500 2.500 0 0 0 5.500 16"/>', bin: '<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 12.500h9l1-12.500M10.500 11v5M13.500 11v5"/>',
};

// Inside the Setup Builder the page is a layer over it: size, screw holes and colors come from the setup, the design goes back to it, and
// the setup prints it. host = { pics, see, change(art), done(), ready(api), failed() }, put on the frame there.
// The page is see-through then: see = the picture of the builder (view.js).
const host = (() => { try { return (parent !== window && frameElement?.studio) || null; } catch { return null; } })();
if (host) document.documentElement.classList.add("inside");
const KEY = "it2-head-studio-2";
let state = { size: "medium", kind: "insert", color: "#7C7F84", items: first() };
const pics = new Map(), urls = host?.pics || new Map(); // drawings people brought, by name; the same as text for the browser's storage
const srcs = new Map();              // id of an item -> { key, src }
let chosen = 0, front = false, head = null, layers = [];
const pick = () => state.items.find((i) => i.id === chosen), srcOf = (it) => srcs.get(it.id)?.src || null;
const shown = () => state.items.map((it) => ({ it, src: srcOf(it) })).filter((q) => q.src);

// --- keeping, and undo
let past = [], next = [], last = "", later = 0;
function commit() {
  clearTimeout(later); later = 0;
  const now = JSON.stringify(state);
  if (now === last) return;
  if (last) { past.push(last); if (past.length > 80) past.shift(); next = []; }
  last = now; steps(); store();
}
function store() {
  if (host) return host.change(art());
  const used = {};
  for (const i of state.items) if (i.pic && urls.has(i.pic)) used[i.pic] = urls.get(i.pic);
  try { localStorage.setItem(KEY, JSON.stringify({ state, pics: used })); } catch { /* blocked or full: starts fresh next time */ }
}
const art = () => ({ items: structuredClone(state.items), color: state.color });
const keep = () => { clearTimeout(later); later = setTimeout(commit, 400); };
const steps = () => { $("undo").disabled = !past.length; $("redo").disabled = !next.length; };
async function step(from, to) {
  if (later) commit();
  if (!from.length) return;
  to.push(last); last = from.pop();
  const kind = state.size + state.kind;
  state = JSON.parse(last);
  if (!pick()) chosen = 0;
  view.setColor(state.color); closePicker();
  store(); steps(); bars(); tray();
  if (kind !== state.size + state.kind) await changeHead();
  refresh(); if (!$("sheet").hidden) sheet();
}
const readUrl = async (url) => readPicture(new File([await (await fetch(url)).blob()], "logo.png", { type: "image/png" }));
async function restore() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (!s || !SIZES.includes(s.state.size) || !KIND_NAME[s.state.kind]) return;
    for (const [n, url] of Object.entries(s.pics || {})) try { pics.set(n, await readUrl(url)); urls.set(n, url); } catch { /* leave it out */ }
    state = { size: s.state.size, kind: s.state.kind, color: /^#[0-9a-f]{6}$/i.test(s.state.color) ? s.state.color : state.color, items: s.state.items.filter((i) => valid(i) && (i.type !== "picture" || pics.has(i.pic))).slice(0, MOST) };
  } catch { /* nothing or unreadable: the start design */ }
}
let quiet = 0;
function note(text) { $("note").textContent = text; $("note").classList.add("on"); clearTimeout(quiet); quiet = setTimeout(() => $("note").classList.remove("on"), 3500); }

// --- from the items to the head
let turnOf = 0;
async function refresh() {           // drawings that changed, then the head
  const mine = ++turnOf;
  for (const it of state.items) {
    const key = keyOf(it);
    if (srcs.get(it.id)?.key === key) continue;
    const src = await sourceOf(it, pics);
    if (mine !== turnOf) return;
    srcs.set(it.id, { key, src });
  }
  soon(); check();
}
let due = false;
function soon() { if (due) return; due = true; requestAnimationFrame(() => { due = false; render(); }); }
function render() {
  if (!head) return;
  try { layers = layersOf(shown(), head.area); view.setBack(cutInto(head, layers)); wrong = false; } catch (e) { console.error(e); wrong = true; }
  values(); check();
}
let wrong = false, checking = 0;
function check() {                   // what the printer may lose
  clearTimeout(checking);
  checking = setTimeout(() => {
    if (!head) return;
    if (view.moving()) return check(); // this takes a moment and would stop the movement
    const { lines, gaps } = layers.length ? narrow(layers, head.area) : { lines: 0, gaps: 0 }, it = pick();
    $("hint").textContent = wrong ? "This does not work here. Move something a little." : it?.type === "picture" && !srcOf(it) ? "Nothing is left of the picture. Try Shape, Dark or Light."
      : hidden() ? "Something lies inside an area of the same or greater depth and cannot be seen. Make it deeper than what is around it."
      : lines > 0.4 && gaps > 0.4 ? "Some lines and gaps are thinner than 0.8 mm and may get lost in the print. Make it larger or simpler."
      : lines > 0.4 ? "Some lines are thinner than 0.8 mm and may get lost in the print. Make it larger or bolder." : gaps > 0.4 ? "Some gaps are thinner than 0.8 mm and may close in the print. Make it larger or simpler." : "";
  }, 250);
}
function hidden() {                  // an item that lies fully in others at least as deep
  return layers.some((a, i) => { const others = layers.filter((b, j) => j !== i && b.height <= a.height); if (!others.length) return false; for (let q = 0; q < a.mask.length; q += 7) if (a.mask[q] > 127.5 && !others.some((b) => b.mask[q] > 127.5)) return false; return true; });
}
let stood = false;                   // the view is set once; after that it stays as it is, also for another size
async function changeHead(jump) {
  const { size: s, kind } = state;
  try {
    const h = await loadHead(s, kind);
    if (s !== state.size || kind !== state.kind) return;
    head = h; view.setHead(h, s, jump); if (!stood) view.stand(front, true);
    stood = true;
    render();
  } catch (e) { console.error(e); note("The head could not be loaded. Check your connection and try again."); }
}

// --- moving things on the head
let start = null;
const under = ([x, y]) => {          // the item there; of a frame only its line, so that one can grab what is inside
  const p = fromHead(x, y, head.area), list = shown().reverse(), hits = list.filter(({ it, src }) => {
    const f = fit(it, src, head.area), t = (it.turn * Math.PI) / 180, dx = p[0] - f.x, dy = p[1] - f.y, X = Math.abs(dx * Math.cos(t) - dy * Math.sin(t)) / f.mm, Y = Math.abs(dx * Math.sin(t) + dy * Math.cos(t)) / f.mm, m = 0.8 / f.mm;
    if (X > src.w / 2 + m || Y > src.h / 2 + m) return false;
    return it.type !== "shape" || it.shape === "line" || it.filled || X > src.w / 2 - m - (it.line + 1) / f.mm || Y > src.h / 2 - m - (it.line + 1) / f.mm || it.shape !== "box" && Math.hypot(X / src.w, Y / src.h) > 0.38;
  });
  const small = (q) => boundsOf(q.it, q.src, head.area).reduce((s, v, i) => s + (i < 2 ? -v : v), 0);
  return hits.sort((a, b) => small(a) - small(b))[0]?.it;
};
const view = createView($("stage"), {
  onGrab: (p, look) => {
    if (!p) { choose(0); return false; }
    const it = head && under(p);
    if (it && !look) { if (chosen !== it.id) choose(it.id); const f = fit(it, srcOf(it), head.area); start = { x: f.x, y: f.y }; }
    return !!it;
  },
  onDrag: (dx, dy) => {
    const it = pick(); if (!it) return;
    const snap = (v) => (Math.abs(v) < 0.5 ? 0 : v);
    it.x = snap(start.x + dy); it.y = snap(start.y - dx); // the head's y runs to the right of the page, its x down
    soon();
  },
  onDrop: () => { const it = pick(); if (it) settle(it); commit(); },
  onFrame: () => frame(),
  see: host?.see,
});
const settle = (it) => { const s = srcOf(it); if (s && head) Object.assign(it, (({ x, y }) => ({ x, y }))(fit(it, s, head.area))); };
function choose(id) { if (id === chosen) return; if (later) commit(); chosen = id; closeFonts(); bars(); tray(); frame(); check(); }

// the box around the chosen one, with a handle for its size and one to turn it
const NS = "http://www.w3.org/2000/svg", mark = (tag, a, ...k) => { const e = document.createElementNS(NS, tag); for (const [n, v] of Object.entries(a)) e.setAttribute(n, v); e.append(...k); return e; };
const box = mark("polygon", { class: "box" }), handle = (cls) => mark("g", { class: cls }, mark("circle", { class: "hit", r: 20 }), mark("circle", { r: 9 })), grow = handle("grow"), spin = handle("turn"), stick = mark("path", { class: "box" }), room = mark("path", { class: "room" });
spin.append(mark("path", { d: "M-3.500 1.500a3.800 3.800 0 1 1 2 2.200M-4.500-1.500l1 3 3-1" }));
$("over").append(room, box, stick, grow, spin);
const follow = () => { if (front !== view.whole()) { front = !front; $("front").setAttribute("aria-pressed", String(front)); } }; // the button follows the view, also after zooming
function frame() {
  if (head) follow();
  const it = pick(), src = it && srcOf(it), on = !!(src && head);
  $("over").style.display = on ? "" : "none";
  if (!on) return;
  const [W, H] = roomOf(head.area), edge = [];   // the area it can be moved in, along the curve of the back
  for (let i = 0; i < 80; i++) { const s = Math.floor(i / 20), t = (i % 20) / 20 - 0.5, [x, y] = [[t, 0.5], [0.5, -t], [-t, -0.5], [-0.5, t]][s]; edge.push(view.project(...toHead(x * W, y * H, head.area))); }
  const seen = edge.reduce((a, [x, y], i) => { const [p, q] = edge[(i + 1) % 80]; return a + x * q - p * y; }, 0) > 0; // clockwise: looking at the back, not from behind it
  if (!seen) return void ($("over").style.display = "none");
  room.setAttribute("d", `M${edge.map((p) => p.map((v) => v.toFixed(1))).join("L")}Z`);
  const f = fit(it, src, head.area), at = (x, y) => { const [p, q] = turned({ ...it, mirror: false }, [x, y], f.mm); return view.project(...toHead(f.x + p, f.y + q, head.area)); }, a = src.w / 2 + 0.6 / f.mm, b = src.h / 2 + 0.6 / f.mm;
  const c = [at(-a, b), at(a, b), at(a, -b), at(-a, -b)], top = at(0, b), mid = at(0, 0), l = Math.hypot(top[0] - mid[0], top[1] - mid[1]) || 1, far = [top[0] + ((top[0] - mid[0]) / l) * 30, top[1] + ((top[1] - mid[1]) / l) * 30];
  box.setAttribute("points", c.map((p) => p.join()).join(" "));
  stick.setAttribute("d", `M${top}L${far}`);
  grow.setAttribute("transform", `translate(${c[2]})`); spin.setAttribute("transform", `translate(${far})`);
}
const middleOf = (it) => { const f = fit(it, srcOf(it), head.area); return view.project(...toHead(f.x, f.y, head.area)); };
function hold(g, begin) {
  g.addEventListener("pointerdown", (e) => {
    e.preventDefault(); e.stopPropagation(); g.setPointerCapture(e.pointerId);
    const it = pick(), move = begin(it, middleOf(it), e), stop = () => { g.removeEventListener("pointermove", move); settle(it); commit(); };
    g.addEventListener("pointermove", move); g.addEventListener("pointerup", stop, { once: true }); g.addEventListener("pointercancel", stop, { once: true });
  });
}
hold(grow, (it, [x, y], e) => { const d = Math.hypot(e.clientX - x, e.clientY - y), mm = fit(it, srcOf(it), head.area).mm; return (m) => { it.mm = limit(it, (mm * Math.hypot(m.clientX - x, m.clientY - y)) / d); refresh(); }; });
hold(spin, (it, [x, y]) => (m) => { it.turn = soft((Math.atan2(m.clientX - x, y - m.clientY) * 180) / Math.PI); soon(); });
const limit = (it, mm) => Math.max(3, Math.min(mm, srcOf(it) ? fit(it, srcOf(it), head.area).max : 36));
const soft = (t) => { const q = Math.round(t / 45) * 45; t = Math.abs(t - q) < 3 ? q : Math.round(t); return t <= -180 ? t + 360 : t; };

// --- bars
function bars() {
  spool();
  for (const b of all("[data-size]")) b.setAttribute("aria-pressed", String(b.dataset.size === state.size));
  $("front").setAttribute("aria-pressed", String(front));
  for (const b of all("[data-add]")) b.disabled = state.items.length >= MOST;
  $("items").replaceChildren(...state.items.map((it) => el("button", { "aria-pressed": String(it.id === chosen), title: "Change it", onclick: () => { choose(it.id === chosen ? 0 : it.id); if (chosen) near(); } }, icon(ICON[it.type]), el("b", { textContent: label(it) }))));
}
const range = (name, key, [min, max, by], show, set) => {
  const it = pick(), out = el("output"), input = el("input", { type: "range", min, max, step: by, "aria-label": name, oninput: () => { set ? set(+input.value) : (it[key] = +input.value); refresh(); keep(); } });
  input.min = min; input.max = max; input.step = by; input.dataset.of = key;
  out.dataset.show = key; shows[key] = show;
  return el("label", { className: "size" }, el("span", { textContent: name }), input, out);
};
const shows = {};
function values() {                  // sliders follow what happens on the head
  const it = pick(), src = it && srcOf(it);
  if (!it) return;
  for (const i of all("#tray input[data-of]")) {
    const k = i.dataset.of, v = k === "mm" && src ? fit(it, src, head.area).mm : it[k];
    if (k === "mm" && src) i.max = Math.max(4, Math.floor(fit(it, src, head.area).max * 2) / 2);
    i.value = k === "ratio" ? Math.log2(v) : v;
    const o = i.parentNode.querySelector("output"); if (o) o.textContent = shows[k](v);
  }
}
const tool = (name, pic, act, on) => el("button", { className: "round", "aria-label": name, title: name, ...(on === undefined ? {} : { "aria-pressed": String(on) }), onclick: act }, icon(ICON[pic]));
const pill = (name, on, act, title = "") => el("button", { className: "pill", textContent: name, title, "aria-pressed": String(on), onclick: act });
function tray() {
  const it = pick();
  if (!it) return void $("tray").replaceChildren();
  const redo = () => { tray(); refresh(); keep(); }, what = el("div", { className: "bar wide" }), set = el("div", { className: "bar wide set" });
  if (it.type === "text") {
    const input = el("input", { id: "text", value: it.text, maxLength: 24, placeholder: "Your text", autocomplete: "off", spellcheck: false, "aria-label": "Text", oninput: () => { it.text = input.value; bars(); refresh(); keep(); } }), face = el("b", { textContent: nameOf(it.font) });
    face.style.fontFamily = `"${it.font}"`;
    what.append(input, el("button", { id: "fontbutton", className: "pill", "aria-expanded": "false", onclick: () => ($("fonts").hidden ? openFonts() : closeFonts()) }, "Font", face), range("Spacing", "space", [-10, 60, 1], (v) => `${v} %`));
  } else if (it.type === "picture") {
    what.append(pill("Other file", false, () => { swap = it.id; $("file").click(); }), el("i"), ...[["shape", "Shape", "Everything that is not background"], ["dark", "Dark", "Only the dark parts"], ["light", "Light", "Only the light parts"]].map(([k, n, t]) => pill(n, it.take === k, () => { it.take = k; redo(); }, t)), range("Edge", "limit", [0.05, 0.95, 0.01], (v) => `${Math.round(v * 100)} %`));
  } else {
    what.append(...SHAPES.map(([k, n]) => pill(n, it.shape === k, () => { if (it.shape !== k) { it.shape = k; if (k === "line") it.filled = false; else if (k !== "box") it.ratio = k === "shield" ? 0.85 : k === "hexagon" ? 1.15 : 1; } bars(); redo(); })));
    if (it.shape !== "line") what.append(el("i"), pill("Outline", !it.filled, () => { it.filled = false; redo(); }), pill("Filled", it.filled, () => { it.filled = true; if (it.depth >= 0.5 && state.items.length > 1) it.depth = 0.3; redo(); }, "What lies on it has to be deeper"));
  }
  what.append(el("i"), tool("Mirror", "mirror", () => { it.mirror = !it.mirror; redo(); }, it.mirror), tool("To the middle", "center", () => { it.x = it.y = 0; soon(); keep(); }), tool("Copy", "copy", () => add({ ...it, x: it.x + 2, y: it.y - 2 })), tool("Delete", "bin", remove));
  if (state.items.length >= MOST) what.querySelector('[aria-label="Copy"]').disabled = true;
  set.append(range("Size", "mm", [3, 36, 0.5], (v) => `${Math.round(v * 2) / 2} mm`), range("Turn", "turn", [-179, 180, 1], (v) => `${v}°`, (v) => (it.turn = soft(v))), range("Depth", "depth", [0.2, 1, 0.1], (v) => `${v.toFixed(1)} mm`));
  if (it.type === "shape") { if (it.shape === "line" || !it.filled) set.append(range("Line", "line", [0.6, 4, 0.1], (v) => `${v.toFixed(1)} mm`)); if (it.shape !== "line") set.append(range("Shape", "ratio", [-1.6, 1.6, 0.05], (v) => (v > 1.03 ? "wide" : v < 0.97 ? "tall" : "even"), (v) => (it.ratio = 2 ** v))); }
  $("tray").replaceChildren(what, set);
  if (head) values();
}
function add(it) {
  if (state.items.length >= MOST) return note(`Up to ${MOST} things fit on a head`);
  const n = { ...BASE, ...it, id: Math.max(0, ...state.items.map((i) => i.id)) + 1 };
  state.items.push(n); chosen = n.id; near(); closeFonts(); bars(); tray(); refresh().then(() => { settle(n); commit(); });
  return n;
}
function remove() { if (!pick()) return; srcs.delete(chosen); state.items = state.items.filter((i) => i.id !== chosen); chosen = 0; closeFonts(); bars(); tray(); frame(); refresh(); commit(); }
const union = () => shown().map(({ it, src }) => boundsOf(it, src, head.area)).reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], [Infinity, Infinity, -Infinity, -Infinity]);
function free(high) {                // room below or above what is there
  const u = union(), H = roomOf(head.area)[1] / 2;
  if (u[0] === Infinity) return { x: 0, y: 0 };
  const x = (u[0] + u[2]) / 2;
  return u[1] + H >= H - u[3] ? { x, y: u[1] - 1.5 - high / 2 } : { x, y: u[3] + 1.5 + high / 2 };
}
const ADD = {
  text: () => { add({ type: "text", text: "TEXT", ...free(5) }); $("text").focus({ preventScroll: true }); $("text").select(); },
  picture: () => { swap = 0; $("file").click(); },
  shape: () => {                     // around everything that is there
    const u = union(), [W, H] = roomOf(head.area);
    if (u[0] === Infinity) return add({ type: "shape", mm: 22 });
    const w = Math.min(W, u[2] - u[0] + 6), h = Math.min(H, u[3] - u[1] + 6);
    add({ type: "shape", ratio: w / h, mm: Math.max(w, h), x: (u[0] + u[2]) / 2, y: (u[1] + u[3]) / 2 });
  },
};

// --- fonts
const closeFonts = () => { $("fonts").hidden = true; $("fontbutton")?.setAttribute("aria-expanded", "false"); };
function openFonts() {
  closePicker();
  const it = pick(), take = (f) => { it.font = f; tray(); refresh(); keep(); openFonts(); };
  const faces = [...FONTS, ...OWN].map((f) => { const b = el("button", { className: "face", textContent: nameOf(f), "aria-pressed": String(f === it.font), onclick: () => take(f) }); b.style.fontFamily = `"${f}"`; return b; });
  const more = el("div", { className: "more" }, el("button", { className: "pill add", textContent: "+ Your own font", title: "TTF, OTF or WOFF. It stays on your device.", onclick: () => $("fontfile").click() }));
  if (isOwn(it.font)) more.append(el("button", { className: "pill", textContent: `Remove ${nameOf(it.font)}`, onclick: async () => { const f = it.font; for (const i of state.items) if (i.font === f) i.font = FONTS[0]; await dropFont(f); take(FONTS[0]); } }));
  $("fonts").replaceChildren(el("div", { className: "faces" }, ...faces), more);
  $("fonts").hidden = false; $("fontbutton")?.setAttribute("aria-expanded", "true");
}
$("fontfile").onchange = async () => {
  const f = $("fontfile").files[0]; $("fontfile").value = "";
  const it = pick(); if (!f || !it) return;
  try { const { family, kept } = await addFont(f); it.font = family; srcs.delete(it.id); tray(); refresh(); keep(); openFonts(); if (!kept) note("The font works now, but this browser does not keep it."); } catch (e) { console.error(e); note("This is not a font the browser can read. Use TTF, OTF or WOFF."); }
};

// --- color of the arms; the print file gets it too
const closePicker = () => { $("picker").hidden = true; $("color").setAttribute("aria-expanded", "false"); };
function openPicker() {
  closeFonts(); closeSheet();
  const set = (c) => { state.color = c; view.setColor(c); spool(); }, own = el("input", { type: "color", value: state.color.toLowerCase(), oninput: () => set(own.value), onchange: () => { commit(); openPicker(); } });
  $("picker").replaceChildren(
    el("p", {}, el("b", { textContent: "Camera arms" }), el("span", { textContent: FILAMENTS.find(([, c]) => c.toLowerCase() === state.color.toLowerCase())?.[0] || "Your own" })),
    el("div", { className: "colors" }, ...FILAMENTS.map(([n, c]) => el("button", { title: n, "aria-label": n, "aria-pressed": String(c.toLowerCase() === state.color.toLowerCase()), style: `background:${c}`, onclick: () => { set(c); commit(); openPicker(); } }))),
    el("label", { className: "own" }, own, "Your own color"));
  $("picker").hidden = false; $("color").setAttribute("aria-expanded", "true");
}
function spool() {
  $("color").innerHTML = `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17.5" fill="${state.color}" stroke="none"/>${[16, 14.4, 12.8, 11.2, 9.6].map((r) => `<circle class="wind" cx="20" cy="20" r="${r}"/>`).join("")}<circle class="edge" cx="20" cy="20" r="17.5"/><circle class="hub" cx="20" cy="20" r="6.5"/><path d="M20 20V15.5M20 20l3.9 2.2M20 20l-3.9 2.2" stroke-width="1.6"/></svg>`;
}

// --- print file. Minutes and grams from sliced files (P1S, PLA)
const COST = { low: [58, 30], medium: [78, 44], long: [101, 60] };
function sheet() {
  closePicker();
  const go = el("button", { className: "go", textContent: "Download for Bambu Studio", onclick: () => save(go) }), [m, g] = COST[state.size];
  const kind = (k, name, small) => el("button", { "aria-pressed": String(state.kind === k), onclick: () => { state.kind = k; changeHead(); keep(); sheet(); } }, el("b", { textContent: name }), el("small", { textContent: small }));
  $("sheet").replaceChildren(el("h2", { textContent: `${SIZE_NAME[state.size]} head` }), el("p", { className: "ask", textContent: "Which screw holes?" }), el("div", { className: "nozzles" }, kind("insert", "Heat insert", "M4 insert, 8.1 mm long"), kind("tapping", "Self-tapping", "Screws cut into the plastic")),
    el("p", { className: "cost", textContent: `About ${m < 90 ? `${m} minutes` : `${Math.floor(m / 60)} h ${m % 60} min`}, ${g} g. One filament, no supports.` }), go);
  $("sheet").hidden = false; $("print").setAttribute("aria-expanded", "true");
}
const closeSheet = () => { $("sheet").hidden = true; $("print").setAttribute("aria-expanded", "false"); };
export async function makeFile() {
  await refresh();
  const [settings, h] = await Promise.all([loadSettings(), loadHead(state.size, state.kind)]), list = shown(), name = `${SIZE_NAME[state.size]} head - ${KIND_NAME[state.kind]}`;
  if (!list.length) throw new Error("nothing on the head");
  const mesh = meshOf(h, list);
  const word = list.map((q) => q.it).filter((i) => i.type !== "shape").map(label)[0] || "frame";
  return { bytes: build3mf(mesh, name, state.size, settings, state.color), name: `IT2 ${name} - ${word.replace(/[^\p{L}\p{N} _-]+/gu, " ").trim().slice(0, 30) || "logo"}.3mf` };
}
async function save(go) {
  if (!shown().length) return note("Add a text or a logo first");
  go.disabled = true; go.textContent = "Making the file"; await new Promise((ok) => setTimeout(ok, 30));
  try {
    const { bytes, name } = await makeFile(), a = el("a", { href: URL.createObjectURL(new Blob([bytes], { type: "model/3mf" })), download: name });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    note("Saved. Open it in Bambu Studio.");
  } catch (e) { console.error(e); note("The file could not be made. Move something a little and try again."); }
  sheet();
}

// --- events
let swap = 0;
async function take(file) {
  if (!file) return;
  try {
    const c = await readPicture(file), id = `p${Date.now()}`, name = file.name.replace(/\.[^.]*$/, "").slice(0, 40), it = state.items.find((i) => i.id === swap);
    pics.set(id, c); urls.set(id, c.toDataURL("image/png"));
    if (it) { Object.assign(it, { pic: id, name, take: guessTake(c), limit: 0.5 }); bars(); tray(); refresh(); keep(); } else add({ type: "picture", pic: id, name, take: guessTake(c), mm: 14, ...free(14) });
  } catch (e) { console.error(e); note("This file could not be read. Use an SVG, PNG or JPG."); }
}
$("file").onchange = () => { take($("file").files[0]); $("file").value = ""; };
addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("drop"); });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("drop"); });
addEventListener("drop", (e) => { e.preventDefault(); document.body.classList.remove("drop"); swap = 0; take(e.dataTransfer.files[0]); });
for (const b of all("[data-size]")) b.onclick = () => { state.size = b.dataset.size; bars(); changeHead(); keep(); if (!$("sheet").hidden) sheet(); };
for (const b of all("[data-add]")) b.onclick = () => ADD[b.dataset.add]();
$("undo").onclick = () => step(past, next);
$("redo").onclick = () => step(next, past);
$("front").onclick = () => { view.stand(!view.whole()); follow(); };
const near = () => { if (view.whole()) { view.stand(false); follow(); } }; // from the whole setup back to the head
$("print").onclick = () => { closeFonts(); $("sheet").hidden ? sheet() : closeSheet(); };
$("color").onclick = () => ($("picker").hidden ? openPicker() : closePicker());
$("stage").addEventListener("pointerdown", () => { closeSheet(); closePicker(); closeFonts(); document.activeElement?.blur?.(); });
addEventListener("keydown", (e) => {
  const typing = e.target.matches?.("input:not([type=range])"), mod = e.ctrlKey || e.metaKey, it = pick(), k = e.key.toLowerCase();
  if (e.key === "Escape") { if (!$("sheet").hidden || !$("fonts").hidden || !$("picker").hidden) { closeSheet(); closePicker(); closeFonts(); } else choose(0); return; }
  if (typing || e.target.matches?.("input[type=range]") && e.key.startsWith("Arrow")) return;
  if (mod && (k === "z" || k === "y")) { e.preventDefault(); return void (k === "y" || e.shiftKey ? step(next, past) : step(past, next)); }
  if (!it) return;
  if (mod && k === "d") { e.preventDefault(); return void add({ ...it, x: it.x + 2, y: it.y - 2 }); }
  if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); return remove(); }
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
  if (d) { e.preventDefault(); const s = e.shiftKey ? 2 : 0.25; it.x += d[0] * s; it.y += d[1] * s; settle(it); soon(); keep(); }
});
addEventListener("pagehide", () => { if (later) commit(); });

// --- inside the Setup Builder
// shows this design on the heads of this setup, without any movement; resolves with the place of the camera once the picture stands
async function enter({ art: a, size, kind, arm, angles }) {
  view.sleep(false); closeSheet(); closePicker(); closeFonts(); clearTimeout(later); later = 0;
  state = { size, kind, color: arm, items: structuredClone(a.items) }; chosen = 0; front = false; srcs.clear(); past = []; next = [];
  await restoreFonts();
  for (const { pic } of state.items) if (pic && !pics.has(pic) && urls.has(pic)) try { pics.set(pic, await readUrl(urls.get(pic))); } catch (e) { console.error(e); }
  last = JSON.stringify(state); steps(); bars(); tray();
  view.arrange({ angles }); view.setColor(arm);
  head = null; await changeHead(true); if (!head) throw new Error("no head");
  await refresh(); view.stand(false, true);
  return view.stood();
}
// everything closed; resolves with the design. The camera stays, the builder flies on from here
async function leave() {
  document.activeElement?.blur?.(); closeSheet(); closePicker(); closeFonts(); choose(0); if (later) commit();
  return art();
}
async function inside() {
  $("done").onclick = () => host.done();
  await view.loadSetup();
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.studio = { view, get state() { return state; }, get head() { return head; }, add, choose, take };
  host.ready({ enter, leave, sleep: () => view.sleep(true) });
}

// --- start
if (host) inside().catch((e) => { console.error(e); host.failed(); });
else await begin();
async function begin() {
  await restoreFonts();
  await restore();
  for (const i of state.items) if (isOwn(i.font) && !OWN.includes(i.font)) i.font = FONTS[0];
  view.setColor(state.color);
  last = JSON.stringify(state); steps(); bars(); tray();
  await Promise.all([changeHead(), view.loadSetup().catch((e) => console.error(e))]); // without the setup it works as well
  await refresh();
  $("cover").classList.add("gone");
}

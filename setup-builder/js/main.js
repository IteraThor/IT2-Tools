// The page: one setup, three ways to look at it (build, parts, assembly). Everything on the right comes from the setup in setup.js.
import { createView } from "./view.js";
import { createStage, C } from "./scene.js";
import { boardPicture } from "./parts3d.js";
import { U, slots } from "./materials.js";
import { LIGHTS, PLACES, SHAPES, SIZES, START, blocked, costOfArt, fromLink, isOwn, loadRings, pieces, printed, settle, toLink, totals } from "./setup.js";
import { change } from "./changes.js";
import { assemble } from "./assembly.js";
import { shopping } from "./bom.js";
import { clamp, mix, soft } from "./motion.js";
import { artCost, artOf, fontsChanged, hasOwnFont, newArt, ready, refit, takeArt } from "./ringart.js";
import { backShape, homeLogo, keepPics, newLogo, takeLogo, urls } from "./headart.js";
import { createStudio } from "./studio.js";
import { LOOKS, PAINTS, WOODS, colorFor } from "./walls.js";

const $ = (id) => document.getElementById(id), canvas = $("stage"), calm = matchMedia("(prefers-reduced-motion: reduce)"), coarse = matchMedia("(pointer: coarse)").matches, narrow = matchMedia("(max-width: 760px)");
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (k in e && k !== "list") e[k] = v; else e.setAttribute(k, v); e.append(...kids.filter((k) => k != null && k !== false)); return e; };
const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, weight = (g) => (g < 1000 ? `${Math.round(g)} g` : `${(g / 1000).toFixed(2)} kg`);
const COLORS = [["Charcoal", "#2B2D31"], ["Black", "#101012"], ["White", "#F4F2EC"], ["Gray", "#8A8D91"], ["Orange", "#FF5B1F"], ["Red", "#C8202B"], ["Yellow", "#F5C518"], ["Green", "#1F8A4C"], ["Blue", "#1F5FBF"], ["Purple", "#6B3FA0"]];
const GLOWS = [["Aurora", ""], ["Orange", "#FF5B1F"], ["Red", "#FF2030"], ["Blue", "#2A6CFF"], ["Green", "#20E070"], ["Purple", "#9A40FF"], ["White", "#FFF1DC"]];

async function begin() {
  costOfArt(artCost);
  const V = createView(canvas, coarse), [picture] = await Promise.all([boardPicture(), loadRings()]), stage = createStage(V.garage, picture);
  let [s, lost] = await homeLogo(fromLink(location.hash.slice(1)) || structuredClone(START)), now = (await stage.build(s)).home(), old = null, mode = "build", tab = "arms", run = null, story = null, wave = null, clock = 0, still = 0, drag = null, busy = false, want = null, all = false, stepAt = -1, mark = null;
  const lamp = { kind: "lamp", now: { p: [0, 0, 0], q: now.ring.now.q.clone(), f: 1, a: 0, v: 1 }, dirty: false }, view = [0.38, 0.06, 2550, 0, C - 10, 60];
  const wake = () => { still = 0; V.stir = 2; };
  let seen = null;                     // back from Head Studio: the view stays near this arm (its angle) until something else is picked

  // ---------- picture
  const arm = () => { let b = null; for (const d of now.angles) { const a = (d * Math.PI) / 180, k = Math.cos(a - 0.7); if (!b || k > b[0]) b = [k, Math.sin(a), Math.cos(a)]; } return b; };
  function goal() {
    if (mode === "parts") return [0.62, 0.1, 2650, 0, C - 10, 60];
    if (tab === "arms" && seen != null) { const a = (seen * Math.PI) / 180, x = Math.sin(a), y = Math.cos(a); return [0.8 * Math.atan2(0.7 * x, 0.71), 0.8 * Math.asin(0.7 * y), 640, x * (narrow.matches ? 350 : 300), C + y * (narrow.matches ? 350 : 300), SIZES[s.size].mm - 40]; }
    if (tab === "arms") { const [, x, y] = arm(); return [0.78, 0.13, 2050, x * 110, C + y * 130, 110]; }
    return { light: [-0.5, -0.05, 2150, 0, C - 20, 90], wall: [1.02, 0.14, 2450, 0, C - 20, 40], colors: [0.38, 0.06, 2450, 0, C - 10, 60] }[tab];
  }
  const room = () => { const w = innerWidth, h = innerHeight; if (!narrow.matches) return [0, 56 / h, 1 - ($("panel").offsetWidth + 24) / w, 1]; return [0, 64 / h, 1, 1 - $("panel").offsetHeight / h]; };
  V.free = room(); V.now = [...V.free];
  const colorNow = () => { const c = s.color, get = { arm: c.arm, lid: c.lid, ring: c.ring, shroud: c.shroud, wall: c.wall }; return get; };
  function paintColors(fade = true) {
    const c = colorNow(); let any = false; if (wave) endWave(); for (const k in slots) { const q = slots[k]; if (q.b.value.getHexString() !== c[k].slice(1).toLowerCase()) { q.a.value.copy(q.b.value); q.b.value.set(c[k]); any = true; } }
    { const q = U.uLook.value, n = Object.keys(LOOKS).indexOf(s.look); if (q.y !== n) { q.set(q.y, n); any = true; } }
    { const q = slots.ring.b.value; stage.setTags(0.3 * q.r + 0.6 * q.g + 0.1 * q.b < 0.16); }
    U.uRainbow.value = s.glow ? 0 : 1; U.uGlow.value.set(s.glow || "#ffffff"); if (any && fade && !calm.matches) wave = { t: 0 }; else endWave(); wake();
  }
  function endWave() { wave = null; U.uWave.value.x = -1e5; U.uLook.value.x = U.uLook.value.y; for (const k in slots) slots[k].a.value.copy(slots[k].b.value); }
  let hush = 0, work = 0;                        // brighter while things are being put together
  function light() {
    { const c = slots.arm.b.value, l = 1 - Math.min(1, 0.3 * c.r + 0.6 * c.g + 0.1 * c.b), on = heads.busy && V.meet ? V.meet.k : 0; U.uLift.value = 0.045 * Math.max(V.lamp, on) * l ** 6; V.soft = mix(1, 0.2 + 0.8 * l, Math.max(on, seen != null ? 1 : 0)); }      // white heads need less light, dark ones more
    const v = clamp(lamp.now.v) * (1 - (V.meet ? V.meet.quiet * V.meet.k : 0)); U.uLed.value = v * (1 - 0.6 * hush); U.uScreen.value = s.shroud ? 1 : 0; U.uColor.value = s.light === "wled" || old?.s.light === "wled" ? v * (1 - 0.9 * hush) : 0; V.garage.dim(v, work); }

  function picture_(n) {
    const pose = (k) => { let v = view; if (run) { const q = clamp(run.t + k * 0.016, 0, run.T.length); run.T.pose(q); if (run.story) v = V.story = mixView(run.T.cameraAt(q)); } light(); old?.pose(); now.pose(); return v; }; V.paint(n, pose, clock);
  }
  // coming from somewhere else, the camera swings into the story softly
  const mixView = (v) => { if (!run.lead || run.lead.k >= 1) return v; const k = soft(clamp(run.lead.k)); return v.map((x, i) => mix(run.lead.from[i], x, k)); };

  function finish() {                  // ends a change at once
    if (!run || run.story) return; const T = run.T; T.pose(T.length); lamp.now.v = 1; old?.free(); old = null; run = null; stage.setLight(now.light); document.body.classList.remove("busy"); wake();
  }
  async function go(next) {            // to another setup; a second choice while it loads takes over
    want = next; if (busy) return; busy = true; document.body.classList.add("wait");
    try {
      while (want) {
        const w = want; want = null; finish(); let built; try { built = await stage.build(w); } catch (e) { console.error(e); say("Could not load this part, please check your connection."); s = now.s; draw(); break; } if (want) { built.free(); continue; }
        built.home(); dim(null, built); if (calm.matches) { now.free(); now = built; stage.setLight(now.light); wake(); continue; }
        const T = change(now, built, lamp); old = now; now = built; run = { T, t: 0 }; document.body.classList.add("busy"); wake();
      }
    } finally { busy = false; document.body.classList.remove("wait"); }
  }

  let last = performance.now(), flip = false;
  function frame(t) {
    requestAnimationFrame(frame); const raw = t - last, dt = Math.min(0.05, raw / 1000); last = t; if (window.hold) return; clock += dt; if (V.resize()) { V.free = room(); wake(); }
    let moving = ring.step(dt) || heads.step(dt); const drew = fresh; fresh = false; follow();
    if (run) {
      const before = run.t, end = run.story ? run.stop : run.T.length; if (run.lead && run.lead.k < 1) { run.lead.k += dt / 1.1; moving = true; }
      if (!run.story || run.play) { run.t = Math.min(end, run.t + dt); moving = true; }
      if (!run.story && old && lamp.now.v < 0.02) stage.setLight(now.light);
      if (run.t >= end) { if (!run.story) finish(); else if (run.play) arrive(); }
      if (run?.story) progress();
    }
    { const g = mode === "assemble" ? 1 - 0.75 * clamp(lamp.now.v) : mark ? 1.6 : 0, q = mark && !mark.test("front") && !mark.test("strip-color") ? 1 : 0; if (Math.abs(q - hush) > 2e-3) { hush += (q - hush) * (1 - Math.exp(-dt * 8)); moving = true; } if (Math.abs(g - work) > 2e-3) { work += (g - work) * (1 - Math.exp(-dt * 4)); moving = true; } }
    const f = V.free, k = 1 - Math.exp(-dt * 4.5); for (let i = 0; i < 4; i++) { const d = f[i] - V.now[i]; if (Math.abs(d) > 1e-4) { V.now[i] += d * (calm.matches ? 1 : k); moving = true; } }
    if (!run?.story) { const g = goal(), e = calm.matches ? 1 : 1 - Math.exp(-dt * 2.6), size = [1, 1, 1000, 500, 500, 500]; for (let i = 0; i < 6; i++) { const d = g[i] - view[i]; if (Math.abs(d) / size[i] > 4e-4) { view[i] += d * e; moving = true; } } }
    if (V.back) { const e = Math.exp(-dt * 5); V.yaw *= e; V.pitch *= e; V.zoom = 1 + (V.zoom - 1) * e; moving = true; if (Math.abs(V.yaw) + Math.abs(V.pitch) + Math.abs(V.zoom - 1) < 2e-3) V.back = false; }
    { const d = (seen != null ? 0.55 : 0) - V.lamp; if (Math.abs(d) > 2e-3) { V.lamp += d * (1 - Math.exp(-dt * 4)); moving = true; } else V.lamp += d; }
    if (wave) { wave.t += dt; const q = clamp(wave.t / 1.15); U.uWave.value.x = mix(1330, -260, soft(q)); moving = true; if (q >= 1) endWave(); }
    let dimming = false; for (const i of now.items.values()) { const g = i.goal ?? 1; if (Math.abs(g - i.dim) > 0.004) { i.dim += (g - i.dim) * (1 - Math.exp(-dt * 9)); if (Math.abs(g - i.dim) < 0.006) i.dim = g; moving = dimming = true; } }
    const alive = s.light === "wled" && !s.glow && !calm.matches; if (alive) { U.uTime.value = clock; }
    if (run || dimming) V.stir = 2;                // shadows only change when parts do
    if (drew) still = 0; else if (moving || drag) { still = 0; V.pace(raw); picture_(run ? V.moments : 1); } else if (still < 14) { still++; picture_(still === 13 ? (coarse ? 6 : 12) : 1); } else if (alive && (flip = !flip)) picture_(2);      // at rest: one fine picture, then nothing to do
  }

  // ---------- turning the view
  let moved = 0, pinch = 0; const fingers = new Map(), locked = () => run && !run.story;
  canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); drag = [e.clientX, e.clientY]; moved = pinch = 0; V.back = false; canvas.classList.add("drag"); });
  canvas.addEventListener("pointermove", (e) => {
    if (!fingers.has(e.pointerId)) { if (e.pointerType === "mouse") { const on = mineAt(e); canvas.classList.toggle("mine", !!on); canvas.title = on ? `Personalize the ${on}` : ""; } return; } fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size > 1) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) V.zoom = clamp((V.zoom * pinch) / d, 0.3, 1.5); pinch = d; moved = 9; return; }
    const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; drag = [e.clientX, e.clientY]; moved += Math.abs(dx) + Math.abs(dy); V.yaw -= dx * 0.0055; V.pitch = clamp(V.pitch + dy * 0.0045, -1.2, 1.4);
  });
  const up = (e) => { fingers.delete(e.pointerId); if (e.type === "pointerup" && moved < 6) { if (locked()) finish(); else { const on = mineAt(e); if (on) personalize(on); } } if (!fingers.size) { drag = null; canvas.classList.remove("drag"); wake(); } else drag = [...fingers.values()][0]; };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up); canvas.addEventListener("dblclick", () => { V.back = true; });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); V.back = false; V.zoom = clamp(V.zoom * Math.exp(e.deltaY * 0.001), 0.3, 1.5); wake(); }, { passive: false });
  canvas.addEventListener("keydown", (e) => { const k = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key]; if (k) { V.yaw += k[0]; V.pitch = clamp(V.pitch + k[1], -1.2, 1.4); wake(); e.preventDefault(); } });

  // ---------- build
  let sayTimer; const say = (text) => { $("say").textContent = text; $("say").classList.add("on"); clearTimeout(sayTimer); sayTimer = setTimeout(() => $("say").classList.remove("on"), 4200); };
  let saveTimer; const link = () => location.origin + location.pathname + (toLink(s) === toLink(START) ? "" : "#" + toLink(s)), save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { try { history.replaceState(null, "", link()); } catch {} }, 250); };   // browsers allow only so many changes of the address
  function pick(key, v) {
    const no = blocked(s, key, v); if (no) return say(no); if (s[key] === v) return;
    const [next, told] = settle({ ...s, [key]: v }, key); s = refit(next); if (told.length) say(told.join(". ") + "."); seen = null; save(); go(s); draw();
  }
  function recolor(k, c) { s = structuredClone(s); if (k === "glow") s.glow = c; else s.color[k] = c; if (k === "ring") s = refit(s); now.s = s; now.art?.recolor(s); if (want) want = s; save(); }
  function paintPart(k, c) { recolor(k, c); paintColors(); draw(); }

  function pickLook(k) { if (k === s.look) return; s = structuredClone(s); s.color.wall = colorFor(s.look, k, s.color.wall); s.look = k; now.s = s; if (want) want = s; save(); paintColors(); draw(); }

  // ---------- own designs: a studio lies over the picture, this page keeps what comes out
  async function rebuild(w, live) { const built = (await stage.build(w, live)).home(); now.free(); now = built; stage.setLight(now.light); paintColors(false); last = performance.now(); }
  // the studio draws through this page: shoot() right when its own picture would come, so boxes and handles of its page fit to it
  let fresh = false, shot = 0, apart = 0; const shoot = () => { const t = performance.now(); follow(); V.pace(t - shot); shot = t; picture_(1); fresh = true; }, tint = (k, c) => { slots[k].a.value.set(c); slots[k].b.value.set(c); wake(); };
  const follow = () => {
    const m = V.meet, o = m ? (m.open || 0) * m.k : 0; if (Math.abs(o - apart) > 1e-4) { apart = o; now.apart(o); V.stir = 2; }
    if (now.art) now.art.shown.value = ring.state === "opening" && blank ? (m?.at ? m.k : 0) : 1; if (laid) { laid = false; now.art.lay(lay); now.relay(); V.stir = 2; }
  };
  const layer = (name, path, take, q) => createStudio({ name, path, V, height: C, calm, say, wake, draw: shoot, change: (art) => { s = take(s, art); now.s = s; save(); draw(); }, async end(art) {
    s = take(s, art); fontsChanged(); save(); try { await rebuild(s); } catch (e) { console.error(e); say("Could not load this part, please check your connection."); } q.stop?.(); draw();
  }, tabs: () => (isOwn(s) ? [["Ring", name === "Ring Studio", () => across("ring")], ["Heads", name === "Head Studio", () => across("heads")]] : []), ...q });
  // Ring Studio: its canvases are the pictures on the ring. lay = light line, backlit words, light to the outside
  const lay = { closed: [], lit: [], side: true, line: {} }; let laid = false, blank = false, live = false; const put = (q) => { Object.assign(lay, q); if (live) { laid = true; wake(); } };
  const ring = layer("Ring Studio", "../../ring-studio/", takeArt, { lamp: 0.5, quiet: 0.3, see: {
    painted(k) { if (live) { now.art.painted(k); wake(); } }, body: (c) => live && tint("ring", c), closed: (closed, line) => put({ closed, line }), lit: (lit) => put({ lit }), glow(c, side) { put({ side }); if (live) { U.uRainbow.value = c ? 0 : 1; U.uGlow.value.set(c || "#ffffff"); } },
  }, async begin(art, api) { blank = !now.art; await rebuild(takeArt(s, art)); now.art.live(api.paint); live = true; if (s.light === "wled") laid = true; follow(); picture_(1); }, stop() { live = false; } });
  // Head Studio: the back it just cut, for all heads
  let cut = null, cutting = false; const carve = () => { if (!cutting || !cut) return; const [h, c] = cut, g = backShape(h, c, s.size, now.head, now.top), old = new Set(); cut = null; for (const i of now.items.values()) if (i.kind === "head") { const m = i.meshes[1]; if (m.geometry.live) old.add(m.geometry); m.geometry = g; } g.live = true; for (const o of old) o.dispose(); wake(); };
  const heads = layer("Head Studio", "../../head-studio/", (s, art) => { const t = takeLogo(s, art); if (t.logo) keepPics(t.logo); return t; }, { more: { pics: urls }, lamp: 1.1, quiet: 0.7, see: {
    back(h, c) { cut = [h, c]; carve(); }, color: (c) => cutting && tint("arm", c),
  }, async begin(art) { await rebuild({ ...structuredClone(s), logo: { items: art.items } }, true); cutting = true; carve(); picture_(1); }, stop() { cutting = false; cut = null; } });
  let crossing = false; const studioOpen = () => ring.busy || heads.busy || crossing, canPersonalize = (what) => mode === "build" && (what !== "ring" || isOwn(s)) && !busy && !run && !studioOpen();
  const mineAt = (e) => { const on = canPersonalize() ? V.hits(e.clientX, e.clientY, now.items.values(), /^(part|front|head|lid|cam|leg)$/) : ""; return on === "head" ? "heads" : /^(part|front)$/.test(on) ? "ring" : ""; };
  async function personalize(what) {
    while (busy) await new Promise((r) => setTimeout(r, 40)); finish(); if (canPersonalize(what)) return enter(what);
  }
  // from one studio straight into the other
  async function across(what) { if (crossing) return; crossing = true; try { const at = await (what === "heads" ? ring : heads).hand(); if (at) await enter(what, at); } finally { crossing = false; } }
  async function enter(what, from) {
    canvas.classList.remove("mine"); canvas.title = "";
    if (what === "heads") {          // the arm that is nearest to 9 o'clock, there Head Studio looks at it
      const off = (a) => Math.abs(((a - 270 + 540) % 360) - 180), a = [...now.angles].sort((a, b) => off(a) - off(b) || Math.cos((b * Math.PI) / 180) - Math.cos((a * Math.PI) / 180))[0]; seen = a;
      return heads.open(s.logo || newLogo(), { size: s.size, kind: s.kind, arm: s.color.arm, angles: [a, ...now.angles.filter((b) => b !== a)], turn: ((270 - a + 540) % 360) - 180 }, from);
    }
    seen = null;
    if (!s.art) await ready({ items: [{ font: "Russo One" }] });
    ring.open(s.art ? artOf(s) : { ...newArt(s), ...(s.glow && { glow: s.glow }) }, { size: s.size, arm: s.color.arm }, from);
  }
  function plain(k) { s = { ...structuredClone(s), [k]: null }; seen = null; save(); go(s); draw(); }
  const warm = () => { if (!coarse) heads.load(newLogo()); };      // starts to load when somebody is about to click
  const mine = (what, k, has, not) => el("section", { role: "group", "aria-label": "Your design" }, el("h3", { textContent: "Your design" }), s[k]
    ? el("div", { className: "two" }, el("button", { type: "button", "data-key": "design", textContent: "Change it", onpointerenter: what === "heads" ? warm : null, onclick: () => personalize(what) }), el("button", { type: "button", textContent: "Remove it", onclick: () => plain(k) }))
    : el("button", { type: "button", className: "wide", "data-key": "design", textContent: `Personalize the ${what}`, onpointerenter: what === "heads" ? warm : null, onclick: () => personalize(what) }), el("p", { className: "note", textContent: s[k] ? has : not }));
  const choice = (key, v, label, more) => { const no = blocked(s, key, v); return el("button", { type: "button", className: no ? "no" : "", "aria-pressed": String(s[key] === v), "aria-disabled": String(!!no), title: no || "", "data-key": `${key}:${v}`, onclick: () => pick(key, v) }, ...(Array.isArray(label) ? label : [label]), more); };
  const group = (name, cls, buttons, note) => el("section", { role: "group", "aria-label": name }, el("h3", { textContent: name }), el("div", { className: cls }, ...buttons), note && el("p", { className: "note", innerHTML: note }));
  const SHAPE = { "": '<circle cx="12" cy="12" r="8.5"/>', flat: '<path d="M6.5 5.1h11a8.5 8.5 0 1 1-11 0z"/>', open: '<path d="M7 5.1a8.5 8.5 0 1 0 10 0"/>', wide: '<path d="M4.6 7.8a8.5 8.5 0 1 0 14.8 0"/>', below: '<path d="M7 18.9a8.5 8.5 0 1 1 10 0"/>', widebelow: '<path d="M4.6 16.2a8.5 8.5 0 1 1 14.8 0"/>' };
  const where = (c) => { const p = (a, r) => `${12 + r * Math.sin(a)} ${12 - r * Math.cos(a)}`, list = c === 4 ? [45, 135, 225, 315] : { "": [30, 150, 270], flipped: [90, 210, 330], bottom: [60, 180, 300], top: [0, 120, 240] }[c]; return icon(`<circle cx="12" cy="12" r="5"/>` + list.map((d) => { const a = (d * Math.PI) / 180; return `<path d="M${p(a, 6.5)}L${p(a, 10.5)}"/>`; }).join("")); };
  const pic = (svg, text) => { const b = el("span", { className: "pic", innerHTML: svg }); return [b, text]; };
  const swatches = (k, name, list = COLORS) => { const cur = k === "glow" ? s.glow : s.color[k], own = !list.some(([, c]) => c === cur); return group(name, "colors", [...list.map(([n, c]) => el("button", { type: "button", className: c ? "" : "aurora", "aria-label": n, title: n, "aria-pressed": String(c === cur), "data-key": `${k}:${c}`, style: c ? `--c:${c}` : "", onclick: () => paintPart(k, c) })), el("label", { className: own ? "own on" : "own", title: "Your own color", style: own ? `--c:${cur}` : "" }, el("input", { type: "color", value: cur || "#ffffff", "aria-label": `${name}, your own color`, oninput: (e) => { clearTimeout(swatches.t); const c = e.target.value.toUpperCase(); swatches.t = setTimeout(() => { recolor(k, c); paintColors(false); }, 60); }, onchange: () => draw() }))]); };
  const TABS = {
    arms: ["Arms", () => [group("Cams", "two", [3, 4].map((n) => choice("cams", n, `${n} cams`))), group("Length of the arms", "three", Object.entries(SIZES).map(([k, v]) => choice("size", k, v.name, el("small", { textContent: `${v.mm} mm` }))), "Height from the wall to the top of the head."), mine("heads", "logo", "It is in the print file, cut into the back of every head.", "Your own logo, words or frame, cut into the back of every head."), group("Screws hold in", "two", [choice("kind", "insert", "Heat inserts"), choice("kind", "tapping", "Plastic")], s.kind === "insert" ? "Brass threads, pressed in with a soldering iron. Lasts through many changes." : "The screws cut their own thread. No soldering iron needed."), group("One arm points at the", "four", ["", "flipped", "bottom", "top"].map((k) => choice("place", k, s.cams === 4 ? PLACES[k] : pic(where(k), PLACES[k]))), s.cams === 4 ? "4 cams always stand as an X." : "")]],
    light: ["Light", () => [group("Light", "two", Object.entries(LIGHTS).map(([k, v]) => choice("light", k, v)), { ring: "Printed ring for a white LED strip.", wled: "Two lights in one: white for the board, color to the outside.", corona: "Your Corona on printed adapters.", plasma: "Your Plasma, screwed straight to the arms." }[s.light]), isOwn(s) && mine("ring", "art", "It is in the print file, in its colors.", "Your own words, patterns and colors, printed into the front."), group("Shape of the ring", "three", Object.entries(SHAPES).map(([k, v]) => choice("shape", k, pic(icon(SHAPE[k]), v)))), group("Shroud", "two", [choice("shroud", false, "Without"), choice("shroud", true, "With shroud")], "White screen between ring and wall. Softer light, and the cams see nothing behind it.")]],
    wall: ["Wall", () => [group("Your wall", "two", Object.entries(LOOKS).map(([k, v]) => el("button", { type: "button", "aria-pressed": String(s.look === k), "data-key": `look:${k}`, textContent: v.name, onclick: () => pickLook(k) })), "Only for the picture, to see how it fits your room."), swatches("wall", LOOKS[s.look].woods ? "Wood" : "Color of the wall", LOOKS[s.look].woods ? WOODS : PAINTS), group("Arms screwed to", "two", [choice("wall", "wall", "The wall"), choice("wall", "plate", "Baseplate")], s.wall === "plate" ? "<b>In development.</b> The picture only shows where it will be. It is not in the print file yet." : "Two screws per arm."), group("Board hangs on", "two", [choice("mount", "plain", "Its own hanger"), choice("mount", "rotating", "Rotating mount")], s.wall === "plate" ? "Rotating mount: lift the board, turn it, put it back." : "The rotating mount needs the baseplate.")]],
    colors: ["Colors", () => [swatches("arm", "Arms"), swatches("lid", s.shroud || true ? "Lids and shoes" : ""), isOwn(s) ? swatches("ring", "Light ring") : s.light === "corona" && swatches("ring", "Corona adapters"), s.shroud && swatches("shroud", "Shroud"), s.light === "wled" && swatches("glow", "Color light", GLOWS), el("p", { className: "note", textContent: "Words, patterns and logos of your own: for the heads under Arms, for the ring under Light." })]],
  };
  function foot() { const t = totals(s); return el("footer", {}, el("dl", {}, ...[["Height", `${t.mm} mm`], ["Plastic", weight(t.g)], ["Print time", `${Math.round(t.min / 60)} h`]].map(([a, b]) => el("div", {}, el("dt", { textContent: a }), el("dd", { textContent: b })))), el("button", { type: "button", className: "main", textContent: "Parts and print file", onclick: () => setMode("parts") })); }
  function drawBuild(box) {
    box.append(el("div", { className: "tabs", role: "tablist", "aria-label": "What to change" }, ...Object.entries(TABS).map(([k, [n]]) => el("button", { type: "button", role: "tab", "aria-selected": String(k === tab), textContent: n, "data-key": "tab:" + k, onclick: () => { tab = k; seen = null; if (k === "light" && isOwn(s) && !coarse) ring.load(artOf({ ...s, art: s.art || { colors: ["#151515", "#151515", "#151515", "#151515"], items: [], pattern: null } })); V.back = true; draw(true); wake(); } }))), el("div", { className: "scroll" }, ...TABS[tab][1]().filter(Boolean)), foot());
  }

  // ---------- parts
  function dim(re, who = now) { mark = re; for (const i of who.items.values()) i.goal = !re || re.test(i.kind) ? 1 : 0.05; wake(); }
  const SHOW = { head: /^head/, leg: /^leg/, lid: /^lid/, shoe: /^shoe-(back|front)/, "shoe-slot": /^shoe-front/, ring: /^(part|front)/, shroud: /^sheet/, "corona-bottom": /^corona-bottom/, "corona-top": /^corona-top/, "mount-disc": /^mount-disc/, "mount-cradle": /^mount-cradle/, "mount-hook": /^mount-hook/ };
  const line = (show, ...kids) => { const r = el("li", show ? { tabIndex: 0, className: "see" } : {}, ...kids); if (show) { r.onpointerenter = (e) => e.pointerType === "mouse" && dim(show); r.onpointerleave = (e) => e.pointerType === "mouse" && dim(null); r.onfocus = () => dim(show); r.onblur = () => dim(null); } return r; };
  const list = () => { const a = [`IT2 setup: ${title()}`, "", "PRINT", ...printed(s).map((p) => `${p.qty}x ${p.name}${p.note ? ` (${p.note})` : ""}, ${Math.round(p.g)} g, ${[p.color, ...(p.more || [])].join(" ")}`)]; for (const g of shopping(s)) a.push("", g.title.toUpperCase(), ...g.rows.map((r) => `${r.qty}x ${r.name}${r.note ? `, ${r.note}` : ""}${r.links ? " " + r.links.map(([n, u]) => `${n}: ${u}`).join(" ") : ""}`)); return a.concat("", "Some links are affiliate links.", link()).join("\n"); };
  const title = () => `${s.cams} cams, ${SIZES[s.size].name}, ${LIGHTS[s.light]}`;
  async function download(b) {
    if (b.disabled) return; const text = b.textContent; b.disabled = true; b.textContent = "Putting it on plates ..."; await new Promise((r) => setTimeout(r, 60));
    try {
      const { makeProject } = await import("./file3mf.js"), { bytes, plates } = await makeProject(pieces(s), s, () => {}), a = el("a", { href: URL.createObjectURL(new Blob([bytes], { type: "model/3mf" })), download: `IT2 setup - ${title().replace(/,/g, "")}.3mf` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      $("files").textContent = `${plates.length} plates, sorted by color. Open it in Bambu Studio, pick your filaments, slice and print.`; say("Print file downloaded.");
    } catch (e) { console.error(e); say("The print file could not be made. Please reload the page and try again."); }
    b.disabled = false; b.textContent = text;
  }
  const copy = async (text, done) => { try { await navigator.clipboard.writeText(text); say(done); } catch { say("Copying is not allowed in this browser."); } };
  function drawParts(box) {
    const p = printed(s), t = totals(s);
    box.append(el("div", { className: "scroll" }, el("h2", { textContent: title() }),
      el("section", {}, el("h3", { textContent: "Print" }), el("ul", { className: "print" }, ...p.map((q) => line(SHOW[q.id], el("i", { style: `--c:${q.color}` }), el("b", { textContent: `${q.qty} x` }), el("span", {}, q.name, q.note && el("small", { textContent: q.note }), q.more?.length && el("small", { className: "inks" }, ...[q.color, ...q.more].map((c) => el("i", { style: `--c:${c}`, title: c })))), el("em", { textContent: `${Math.round(q.g)} g` })))), el("p", { className: "note", textContent: `Together ${weight(t.g)} and about ${Math.round(t.min / 60)} hours. Heads and legs lie as we print them, no supports.${s.wall === "plate" ? " The baseplate is not included yet." : ""}` })),
      ...shopping(s).map((g) => el("section", {}, el("h3", { textContent: g.title }), el("ul", { className: "buy" }, ...g.rows.map((r) => line(r.show, el("b", { textContent: `${r.qty} x` }), el("span", {}, r.name, r.note && el("small", { textContent: r.note })), r.links && el("span", { className: "links" }, ...r.links.map(([n, u]) => el("a", { href: u, target: "_blank", rel: "noopener sponsored", textContent: n })))))))),
      el("p", { className: "note", textContent: "Some links are affiliate links: same price for you, and it helps the project." }),
      el("div", { className: "two small" }, el("button", { type: "button", textContent: "Copy the list", onclick: () => copy(list(), "List copied.") }), el("button", { type: "button", textContent: "Copy link to this setup", onclick: () => copy(link(), (hasOwnFont(s.art) || hasOwnFont(s.logo) ? "Link copied. Your own font stays on this device, others see another one." : "Link copied.") + (s.logo?.items.some((i) => i.pic) ? " Your logo file stays here too, others see the heads without it." : "")) }))),
      el("footer", {}, el("p", { id: "files", className: "note", textContent: "All printed parts of this setup in one project for Bambu Studio, 0.4 mm nozzle." }), el("button", { type: "button", className: "main", textContent: "Download print file (.3mf)", onclick: (e) => download(e.currentTarget) }), el("button", { type: "button", className: "second", textContent: "Show me how to assemble it", onclick: () => setMode("assemble") })));
  }

  // ---------- assembly
  const PLAY = '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>', PAUSE = '<path d="M8.5 6v12M15.5 6v12" stroke-width="3"/>';
  function startStory() { finish(); story = assemble(now, lamp); run = { T: story.T, t: 0, story: true, play: false, stop: 0, lead: { from: [...view], k: 0 } }; for (const k of ["iron", "key", "roll"]) if (now.items.get(k)) now.items.get(k).now.f = 0; toStep(0, true); }
  function endStory() { if (!run?.story) return; view.splice(0, 6, ...(V.story || view)); run = null; story = null; stepAt = -1; now.home(); lamp.now.v = 1; wake(); }
  function toStep(i, play = true) {
    i = clamp(i, 0, story.steps.length - 1); const q = story.steps[i], from = V.story; run.stop = q.end; const jump = Math.abs(run.t - q.t) > 0.25; run.t = q.t; if (jump && from) run.lead = { from, k: 0 }; run.play = play; V.back = true; stepAt = i; drawStep(); wake();
  }
  function arrive() { if (all && stepAt < story.steps.length - 1) { run.stop = story.steps[stepAt + 1].end; stepAt++; drawStep(); } else { run.play = false; drawStep(); } }
  const toggle = () => { const q = story.steps[stepAt]; if (run.play) run.play = false; else if (run.t >= q.end - 0.01) { if (stepAt < story.steps.length - 1) return toStep(stepAt + 1); return toStep(0); } else run.play = true; drawStep(); wake(); };
  function progress() { const q = story.steps[stepAt], b = $("bar"); if (b) b.style.scale = `${clamp((run.t - q.t) / (q.end - q.t)).toFixed(4)} 1`; }
  function drawStep() {
    const q = story.steps[stepAt], n = story.steps.length, done = run.t >= q.end - 0.01 && !run.play;
    for (const [i, l] of [...document.querySelectorAll("#steps > li")].entries()) { const on = i === stepAt; l.className = on ? "on" : i < stepAt ? "done" : ""; l.firstChild.setAttribute("aria-current", on ? "step" : "false"); if (on && !narrow.matches) l.scrollIntoView({ block: "nearest", behavior: calm.matches ? "auto" : "smooth" }); }
    $("now").replaceChildren(el("small", { textContent: `Step ${stepAt + 1} of ${n}` }), el("h2", { textContent: q.title }), el("p", { textContent: q.text }), el("ul", { className: "chips" }, ...q.parts.map(([c, t]) => el("li", {}, el("b", { textContent: `${c} x` }), " " + t)), q.tool && el("li", { className: "tool", textContent: q.tool })));
    const p = $("play"); p.innerHTML = icon(run.play ? PAUSE : done && stepAt < n - 1 ? '<path d="M6 5.5v13l9-6.5z" fill="currentColor"/><path d="M18 6v12" stroke-width="2.6"/>' : PLAY); p.setAttribute("aria-label", run.play ? "Pause" : done ? (stepAt < n - 1 ? "Next step" : "Start again") : "Play"); p.classList.toggle("next", done && stepAt < n - 1); $("back").disabled = stepAt === 0 && run.t < 0.3; $("next").disabled = stepAt === n - 1; progress(); V.free = room();
  }
  function drawStory(box) {
    startStoryLater(); box.append(el("div", { id: "now", "aria-live": "polite" }), el("div", { className: "scroll" }, el("ol", { id: "steps" }, ...story.steps.map((q, i) => el("li", {}, el("button", { type: "button", onclick: () => toStep(i) }, el("i", { textContent: i + 1 }), q.title))))),
      el("footer", { className: "player" }, el("div", { className: "track" }, el("b", { id: "bar" })), el("div", { className: "keys" }, el("button", { type: "button", id: "back", "aria-label": "Back", title: "Back", innerHTML: icon('<path d="m14.5 6-6 6 6 6"/>'), onclick: () => toStep(run.t > story.steps[stepAt].t + 1.2 ? stepAt : stepAt - 1) }), el("button", { type: "button", id: "play", onclick: toggle }), el("button", { type: "button", id: "next", "aria-label": "Next step", title: "Next step", innerHTML: icon('<path d="m9.5 6 6 6-6 6"/>'), onclick: () => toStep(stepAt + 1) }), el("button", { type: "button", id: "again", "aria-label": "Repeat this step", title: "Repeat this step", innerHTML: icon('<path d="M5.5 12a6.5 6.5 0 1 0 2.2-4.9M5 4.5v3.7h3.7"/>'), onclick: () => toStep(stepAt) }), el("label", { className: "all" }, el("input", { type: "checkbox", checked: all, onchange: (e) => { all = e.target.checked; if (all && !run.play) toggle(); } }), "Play all"))));
    queueMicrotask(() => toStep(0, true));
  }
  function startStoryLater() { finish(); story = assemble(now, lamp); run = { T: story.T, t: 0, story: true, play: false, stop: 0, lead: { from: [...view], k: 0 } }; V.story = [...view]; }

  function draw(top = false) {
    const box = $("panel"), at = top ? 0 : box.querySelector(".scroll")?.scrollTop || 0, key = document.activeElement?.dataset?.key; box.replaceChildren(); box.className = mode; ({ build: drawBuild, parts: drawParts, assemble: drawStory })[mode](box);
    const sc = box.querySelector(".scroll"); if (sc) sc.scrollTop = at; if (key) box.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true }); for (const b of document.querySelectorAll("[data-mode]")) b.setAttribute("aria-current", b.dataset.mode === mode ? "page" : "false"); V.free = room(); wake();
  }
  async function setMode(m) {
    if (m === mode || studioOpen()) return; while (busy) await new Promise((r) => setTimeout(r, 40)); if (mode === "assemble") endStory(); finish(); dim(null); mode = m; seen = null; V.back = true; draw(true);
  }
  for (const b of document.querySelectorAll("[data-mode]")) b.onclick = () => setMode(b.dataset.mode);
  addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|A)$/.test(e.target.tagName)) return;
    if (mode === "assemble" && e.target !== canvas) { if (e.key === "ArrowRight") toStep(stepAt + 1); else if (e.key === "ArrowLeft") $("back").click(); else if (e.key === " " && e.target.tagName !== "BUTTON") { toggle(); e.preventDefault(); } } else if (locked() && (e.key === "Escape" || (e.key === " " && e.target === canvas))) { finish(); e.preventDefault(); }
  });
  addEventListener("hashchange", async () => { if (studioOpen()) return save(); let n = fromLink(location.hash.slice(1)); if (n) { [n, lost] = await homeLogo(n); missing(); } if (n && toLink(n) !== toLink(s)) { if (mode === "assemble") { endStory(); mode = "build"; } s = n; paintColors(false); go(s); draw(); } });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { if (locked()) finish(); else if (run?.story && run.play) { run.play = false; drawStep(); } } else { last = performance.now(); wake(); } });
  new ResizeObserver(() => { V.free = room(); wake(); }).observe($("panel"));

  stage.setLight(now.light); paintColors(false); draw(); V.resize(); view.splice(0, 6, ...goal()); view[0] += calm.matches ? 0 : 0.5; view[2] *= calm.matches ? 1 : 1.25; V.now = [...V.free];
  { for (const i of now.items.values()) i.now.f = 0.5; picture_(1); now.home(); picture_(1); }              // everything once half see-through, so nothing has to be prepared during the first change
  const missing = () => { if (lost) say("The logo in the heads is a file on the device it was made on, so it is not shown here."); lost = false; }; missing();
  requestAnimationFrame(frame); $("cover").classList.add("gone");
  window.test = { ring, heads, get studio() { return heads.busy ? heads : ring.busy ? ring : window.test.which || ring; }, personalize, link: () => toLink(s), V, stage, U, C, pick, setMode, toStep, get now() { return now; }, get old() { return old; }, get s() { return s; }, get run() { return run; }, get story() { return story; }, get mode() { return mode; }, get busy() { return busy || !!want; }, view, lamp, finish, shot(t, n = 6) { window.hold = true; V.resize(); if (t != null) run.t = t; if (run?.lead) run.lead.k = 1; work = mode === "assemble" ? 1 - 0.75 * clamp(lamp.now.v) : 0; V.now = [...room()]; V.stir = 2; picture_(n); }, free: () => (window.hold = false) };
}
begin().catch((e) => { console.error(e); $("cover").textContent = "The 3D view could not start in this browser."; $("cover").classList.add("bad"); });

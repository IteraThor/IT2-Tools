// The page: one setup, three ways to look at it (build, parts, assembly). Everything on the right comes from the setup in setup.js.
import { createView } from "./view.js";
import { createStage, C } from "./scene.js";
import { boardPicture } from "./parts3d.js";
import { U, slots } from "./materials.js";
import { LIGHTS, PLACES, SHAPES, SIZES, START, blocked, costOfArt, filaments, fromLink, isOwn, loadRings, pieces, printed, settle, toLink, totals } from "./setup.js";
import { change } from "./changes.js";
import { assemble } from "./assembly.js";
import { SHOPS, shopping } from "./bom.js";
import { tipFor } from "./tips.js";
import { MONEY, costOf, inkKey, keep, keyOf, money, prices, read, rolls, sum } from "./prices.js";
import { clamp, mix, soft } from "./motion.js";
import { artCost, artOf, fontsChanged, hasOwnFont, newArt, ready, refit, takeArt } from "./ringart.js";
import { backShape, homeLogo, keepPics, newLogo, takeLogo, urls } from "./headart.js";
import { createStudio } from "./studio.js";
import { BOARDS, FOAMS, SURROUNDS, faceOf, lineOn, printOf, thumb } from "./boards.js";
import { FLOORS, LOOKS, PAINTS, WOODS, colorFor } from "./walls.js";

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
  let backOpen = false, backTab = "board", seen = null;                     // back from Head Studio: the view stays near this arm (its angle) until something else is picked

  // small parts: the camera goes to the closest place that has them and stays at this arm from line to line
  const tip = $("tip"); let tipOf = null, spot = null, soon = 0;
  function closeUp(re) {
    const groups = new Map(); for (const i of now.items.values()) { if (!re.test(i.kind) || i.kind === "usb" || /^bracket/.test(i.kind) || !i.meshes.length) continue; let top = i; while (top.parent?.inner) top = top.parent; if (!groups.has(top)) groups.set(top, []); groups.get(top).push(i); }
    if (/^power/.test([...groups.values()][0]?.[0].kind || "")) { const i = [...groups.values()][0][0], c = i.parent.inner.localToWorld(i.g.position.clone().set(45, 25, 0)); return [0.5 - V.yaw, 0.25 - V.pitch, 900 / V.zoom, c.x, c.y, c.z]; }      // the cable: where it comes out of the foot
    const inside = re.test("cam") || re.test("m2-0"), from = spot ? V.camera.position.clone().set(spot[3], spot[4], spot[5]) : V.camera.position, now_ = V.camera.position.clone(), rank = (c) => -c.distanceTo(from);
    let best = null; for (const list of groups.values()) {
      const balls = list.flatMap((i) => i.meshes.map((m) => { if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); return m.geometry.boundingSphere.clone().applyMatrix4(m.matrixWorld); })), c = balls[0].center.clone().multiplyScalar(0); for (const b of balls) c.addScaledVector(b.center, 1 / balls.length); const r = Math.max(...balls.map((b) => b.center.distanceTo(c) + b.radius));
      if (!best || rank(c) > rank(best.c) + 1) best = { c, r, one: list[0] };
    }
    if (!best || best.r > 75) return null;                                  // big enough to see from here
    const { c, r, one } = best, d = c.clone().set(0, 0, 1); if (inside) { const x = c.x, y = c.y - C, l = Math.hypot(x, y) || 1, way = now_.sub(c), k = -y * way.x + x * way.y > 0 ? 1 : -1; d.set((-y * k * 0.9 + x * 0.25) / l, (x * k * 0.9 + y * 0.25) / l, 0.75); }      // cams and their screws point in towards the board: seen from the side, the one that is closer else if (one.spins === "x" || /^insert/.test(one.kind)) { d.set(1, 0, 0).transformDirection(one.meshes[0].matrixWorld); if (d.z < 0) d.z = 0; d.z += 0.7; d.y += 0.15; } else d.set(0.45, 0.25, 1); d.normalize();
    return [Math.atan2(d.x, d.z) - V.yaw, clamp(Math.asin(d.y), -0.25, 1.2) - V.pitch, clamp(r * (inside ? 11 : 15), 300, 1200) / V.zoom, c.x, c.y, c.z];
  }
  const fly = (re) => { clearTimeout(soon); soon = setTimeout(() => { spot = mode === "parts" && re ? closeUp(re) : null; if (spot) dim(re, now, 0.3); V.free = room(); wake(); }, re ? 220 : 160); };      // not at every line the mouse passes

  // ---------- picture
  function goal() {
    if (backOpen) return /^(wall|floor)$/.test(backTab) ? [0.56, 0.17, 5000, 0, C - 760, 500] : [0.3, 0.06, backTab === "board" ? 1500 : 1900, 0, C, 60];
    if (spot) return spot;
    if (mode === "parts") return [0.62, 0.1, 2650, 0, C, 60];
    if (tab === "arms" && seen != null) { const a = (seen * Math.PI) / 180, x = Math.sin(a), y = Math.cos(a); return [0.8 * Math.atan2(0.7 * x, 0.71), 0.8 * Math.asin(0.7 * y), 640, x * (narrow.matches ? 350 : 300), C + y * (narrow.matches ? 350 : 300), SIZES[s.size].mm - 40]; }
    return { arms: [0.78, 0.13, 2250, 0, C, 60], light: [-0.5, -0.05, 2150, 0, C, 60], wall: [1.02, 0.14, 2450, 0, C, 60], colors: [0.38, 0.06, 2450, 0, C, 60] }[tab];      // always the bull in the middle, or the board drifts away when somebody turns and zooms
  }
  const room = () => { const w = innerWidth, h = innerHeight; if (spot && !narrow.matches && !tip.hidden) { const r = tip.getBoundingClientRect(), end = w - $("panel").offsetWidth - 24; return Math.min(r.left, h - 76) > Math.min(end, h - r.bottom) ? [0, 56 / h, r.left / w, 1] : [0, r.bottom / h, end / w, 1]; }
    if (!narrow.matches) return [backOpen ? 316 / w : 0, 56 / h, 1 - ($("panel").offsetWidth + 24) / w, 1]; return [0, 64 / h, 1, 1 - $("panel").offsetHeight / h]; };
  V.free = room(); V.now = [...V.free];
  let face = await faceOf(s.board, picture); if (s.foam === "lines") U.uPrint.value = await printOf();
  const colorNow = () => { const c = s.color, get = { arm: c.arm, lid: c.lid, ring: c.ring, shroud: c.shroud, wall: c.wall, floor: c.floor, foam: c.foam, foamline: lineOn(c.foam), wire: BOARDS[s.board].wire, digit: BOARDS[s.board].digit }; return get; };
  function paintColors(fade = true) {
    const c = colorNow(); let any = false, high = false; if (wave) endWave(); for (const k in slots) { const q = slots[k]; if (q.b.value.getHexString() !== c[k].slice(1).toLowerCase()) { q.a.value.copy(q.b.value); q.b.value.set(c[k]); any = true; if (k !== "floor") high = true; } }
    for (const [q, n, top] of [[U.uLook.value, LOOKS[s.look].n, true], [U.uFloorLook.value, FLOORS[s.floor].n, false], [U.uFoam.value, SURROUNDS[s.foam].n, true], [U.uShown.value, BOARDS[s.board].digits ? 1 : 0, true]]) if (q.y !== n) { q.set(q.y, n); any = true; if (top) high = true; }
    if (face !== U.uFaceB.value) { U.uFaceA.value = U.uFaceB.value || face; U.uFaceB.value = face; any = high = true; } if (U.uShown.value.x || U.uShown.value.y) stage.setDigits(true);
    { const q = slots.ring.b.value; stage.setTags(0.3 * q.r + 0.6 * q.g + 0.1 * q.b < 0.16); }
    U.uRainbow.value = s.glow ? 0 : 1; U.uGlow.value.set(s.glow || "#ffffff"); if (any && fade && !calm.matches) wave = high ? { t: 0, from: 1750, time: 1.35 } : { t: 0, from: -800, time: 0.8 }; else endWave(); wake();
  }
  function endWave() { wave = null; U.uWave.value.x = -1e5; U.uLook.value.x = U.uLook.value.y; U.uFloorLook.value.x = U.uFloorLook.value.y; U.uFoam.value.x = U.uFoam.value.y; U.uShown.value.x = U.uShown.value.y; U.uFaceA.value = U.uFaceB.value; stage.setDigits(!!U.uShown.value.y); for (const k in slots) slots[k].a.value.copy(slots[k].b.value); }
  let hush = 0, work = 0;                        // brighter while things are being put together
  function light() {
    { const c = slots.arm.b.value, l = 1 - Math.min(1, 0.3 * c.r + 0.6 * c.g + 0.1 * c.b), on = heads.busy && V.meet ? V.meet.k : 0; U.uLift.value = 0.045 * Math.max(V.lamp, on) * l ** 6; V.soft = mix(1, 0.2 + 0.8 * l, Math.max(on, seen != null ? 1 : 0)); }      // white heads need less light, dark ones more
    const v = clamp(lamp.now.v) * (1 - (V.meet ? V.meet.quiet * V.meet.k : 0)); U.uLed.value = v * (1 - 0.6 * hush); U.uScreen.value = s.shroud ? 1 : 0; U.uColor.value = s.light === "wled" || old?.s.light === "wled" ? v * (1 - 0.9 * hush) : 0; V.garage.dim(v, work); }

  let up = 0;                          // 1 = the floor is up at the table of the assembly, 0 = 1.73 m below the bull
  function picture_(n) {
    const pose = (k) => { let v = view; if (run) { const q = clamp(run.t + k * 0.016, 0, run.T.length); run.T.pose(q); if (run.story) { v = V.story = mixView(run.T.cameraAt(q)); up = mix(run.lead?.up ?? 0, 1 - soft(clamp((q - story.hang) / 1.1)), soft(clamp(run.lead?.k ?? 1))); } } V.garage.lift(up); light(); old?.pose(); now.pose(); return v; }; V.paint(n, pose, clock);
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
    { const g = mode === "assemble" ? 1 - 0.75 * clamp(lamp.now.v) : mark ? (spot ? 0.9 : 1.6) : 0, q = mark && !mark.test("front") && !mark.test("strip-color") ? 1 : 0; { const m = mark ? 1 : 0, d = m - U.uMark.value; if (Math.abs(d) > 2e-3) { U.uMark.value += d * (1 - Math.exp(-dt * 8)); moving = true; } else U.uMark.value = m; } if (Math.abs(q - hush) > 2e-3) { hush += (q - hush) * (1 - Math.exp(-dt * 8)); moving = true; } if (Math.abs(g - work) > 2e-3) { work += (g - work) * (1 - Math.exp(-dt * 4)); moving = true; } }
    const f = V.free, k = 1 - Math.exp(-dt * 4.5); for (let i = 0; i < 4; i++) { const d = f[i] - V.now[i]; if (Math.abs(d) > 1e-4) { V.now[i] += d * (calm.matches ? 1 : k); moving = true; } }
    if (!run?.story) { const g = goal(), e = calm.matches ? 1 : 1 - Math.exp(-dt * 2.6), size = [1, 1, 1000, 500, 500, 500]; for (let i = 0; i < 6; i++) { const d = g[i] - view[i]; if (Math.abs(d) / size[i] > 4e-4) { view[i] += d * e; moving = true; } } }
    if (!run?.story && up) { up = up < 2e-3 || calm.matches ? 0 : up * Math.exp(-dt * 4); moving = true; }
    if (V.back) { const e = Math.exp(-dt * 5); V.yaw *= e; V.pitch *= e; V.zoom = 1 + (V.zoom - 1) * e; moving = true; if (Math.abs(V.yaw) + Math.abs(V.pitch) + Math.abs(V.zoom - 1) < 2e-3) V.back = false; }
    { const d = (seen != null ? 0.55 : 0) - V.lamp; if (Math.abs(d) > 2e-3) { V.lamp += d * (1 - Math.exp(-dt * 4)); moving = true; } else V.lamp += d; }
    if (wave) { wave.t += dt; const q = clamp(wave.t / wave.time); U.uWave.value.x = mix(wave.from, -1270, soft(q)); moving = true; if (q >= 1) endWave(); }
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
  const released = (e) => { fingers.delete(e.pointerId); if (e.type === "pointerup" && moved < 6) { if (locked()) finish(); else { const on = mineAt(e); if (on) personalize(on); } } if (!fingers.size) { drag = null; canvas.classList.remove("drag"); wake(); } else drag = [...fingers.values()][0]; };
  canvas.addEventListener("pointerup", released); canvas.addEventListener("pointercancel", released); canvas.addEventListener("dblclick", () => { V.back = true; });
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

  // board and surround have to be drawn first
  const ROOM = { board: ["board", BOARDS], surround: ["foam", SURROUNDS], wall: ["look", LOOKS], floor: ["floor", FLOORS] }; let asked = 0;
  async function pickLook(part, k) {
    const [key, list] = ROOM[part], turn = ++asked; if (k === s[key]) return; if (part === "board") { const f = await faceOf(k, picture); if (turn !== asked) return; face = f; } else if (k === "lines") { const p = await printOf(); if (turn !== asked) return; U.uPrint.value = p; }
    s = structuredClone(s); if (list[k].color) s.color[part] = colorFor(list, s[key], k, s.color[part]); s[key] = k; now.s = s; if (want) want = s; save(); paintColors(); draw();
  }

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
    canvas.classList.remove("mine"); canvas.title = ""; showBack(false);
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
  const mine = (what, k) => el("section", { role: "group", "aria-label": "Your design" }, el("h3", { textContent: "Your design" }), s[k]
    ? el("div", { className: "two" }, el("button", { type: "button", "data-key": "design", textContent: "Change it", onpointerenter: what === "heads" ? warm : null, onclick: () => personalize(what) }), el("button", { type: "button", textContent: "Remove it", onclick: () => plain(k) }))
    : el("button", { type: "button", className: "wide", "data-key": "design", textContent: `Personalize the ${what}`, onpointerenter: what === "heads" ? warm : null, onclick: () => personalize(what) }));
  const choice = (key, v, label, more) => { const no = blocked(s, key, v); return el("button", { type: "button", className: no ? "no" : "", "aria-pressed": String(s[key] === v), "aria-disabled": String(!!no), title: no || "", "data-key": `${key}:${v}`, onclick: () => pick(key, v) }, ...(Array.isArray(label) ? label : [label]), more); };
  const group = (name, cls, buttons, note) => el("section", { role: "group", "aria-label": name }, el("h3", { textContent: name }), el("div", { className: cls }, ...buttons), note && el("p", { className: "note", innerHTML: note }));
  const SHAPE = { "": '<circle cx="12" cy="12" r="8.5"/>', flat: '<path d="M6.5 5.1h11a8.5 8.5 0 1 1-11 0z"/>', open: '<path d="M7 5.1a8.5 8.5 0 1 0 10 0"/>', wide: '<path d="M4.6 7.8a8.5 8.5 0 1 0 14.8 0"/>', below: '<path d="M7 18.9a8.5 8.5 0 1 1 10 0"/>', widebelow: '<path d="M4.6 16.2a8.5 8.5 0 1 1 14.8 0"/>' };
  const where = (c) => { const p = (a, r) => `${12 + r * Math.sin(a)} ${12 - r * Math.cos(a)}`, list = c === 4 ? [45, 135, 225, 315] : { "": [30, 150, 270], flipped: [90, 210, 330], bottom: [60, 180, 300], top: [0, 120, 240] }[c]; return icon(`<circle cx="12" cy="12" r="5"/>` + list.map((d) => { const a = (d * Math.PI) / 180; return `<path d="M${p(a, 6.5)}L${p(a, 10.5)}"/>`; }).join("")); };
  const pic = (svg, text) => { const b = el("span", { className: "pic", innerHTML: svg }); return [b, text]; };
  const swatches = (k, name, list = COLORS) => { const cur = k === "glow" ? s.glow : s.color[k], own = !list.some(([, c]) => c === cur); return group(name, "colors", [...list.map(([n, c]) => el("button", { type: "button", className: c ? "" : "aurora", "aria-label": n, title: n, "aria-pressed": String(c === cur), "data-key": `${k}:${c}`, style: c ? `--c:${c}` : "", onclick: () => paintPart(k, c) })), el("label", { className: own ? "own on" : "own", title: "Your own color", style: own ? `--c:${cur}` : "" }, el("input", { type: "color", value: cur || "#ffffff", "aria-label": `${name}, your own color`, oninput: (e) => { clearTimeout(swatches.t); const c = e.target.value.toUpperCase(); swatches.t = setTimeout(() => { recolor(k, c); paintColors(false); }, 60); }, onchange: () => draw() }))]); };
  const TABS = {
    arms: ["Arms", () => [group("Cams", "two", [3, 4].map((n) => choice("cams", n, `${n} cams`))), group("Length of the arms", "three", Object.entries(SIZES).map(([k, v]) => choice("size", k, v.name, el("small", { textContent: `${v.mm} mm` })))), mine("heads", "logo"), group("Screws hold in", "two", [choice("kind", "insert", "Heat inserts"), choice("kind", "tapping", "Plastic")]), s.cams === 3 && group("One arm points at the", "four", ["", "flipped", "bottom", "top"].map((k) => choice("place", k, pic(where(k), PLACES[k]))))]],
    light: ["Light", () => [group("Light", "two", Object.entries(LIGHTS).map(([k, v]) => choice("light", k, v))), isOwn(s) && mine("ring", "art"), group("Shape of the ring", "three", Object.entries(SHAPES).map(([k, v]) => choice("shape", k, pic(icon(SHAPE[k]), v)))), group("Shroud", "two", [choice("shroud", false, "Without"), choice("shroud", true, "With shroud")])]],
    wall: ["Mounting", () => [group("Arms screwed to", "two", [choice("wall", "wall", "The wall"), choice("wall", "plate", "Baseplate")], s.wall === "plate" ? "<b>In development.</b> The picture only shows where it will be. It is not in the print file yet." : ""), group("Board hangs on", "two", [choice("mount", "plain", "Its own hanger"), choice("mount", "rotating", "Rotating mount")])]],
    colors: ["Colors", () => [swatches("arm", "Arms"), swatches("lid", s.shroud || true ? "Lids and shoes" : ""), isOwn(s) ? swatches("ring", "Light ring") : s.light === "corona" && swatches("ring", "Corona adapters"), s.shroud && swatches("shroud", "Shroud"), s.light === "wled" && swatches("glow", "Color light", GLOWS)]],
  };
  // ---------- environment: only for the picture, so it has a menu of its own away from the setup
  const back = $("backdrop"), looks = $("looks"), opener = back.querySelector(".open");
  function drawBack() {
    const key = looks.contains(document.activeElement) && document.activeElement.dataset.key, at = looks.scrollTop; back.hidden = mode === "assemble"; opener.setAttribute("aria-expanded", String(backOpen)); opener.firstChild.style.background = s.color.wall; looks.hidden = !backOpen; if (!backOpen) return looks.replaceChildren(); const [key_, list] = ROOM[backTab], now_ = s[key_];
    looks.replaceChildren(el("header", {}, el("h2", { textContent: "Environment" }), el("button", { type: "button", "data-key": "close", "aria-label": "Close", title: "Close", innerHTML: icon('<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>'), onclick: () => showBack(false) })),
      el("div", { className: "tabs", role: "tablist", "aria-label": "What to change" }, ...[["board", "Board"], ["surround", "Surround"], ["wall", "Wall"], ["floor", "Floor"]].map(([k, n]) => el("button", { type: "button", role: "tab", "aria-selected": String(k === backTab), "data-key": "room:" + k, textContent: n, onclick: () => { backTab = k; V.back = true; drawBack(); wake(); } }))),
      group(backTab === "board" || backTab === "surround" ? "Style" : "Surface", backTab === "board" ? "three boards" : backTab === "surround" ? "three" : "two", Object.entries(list).map(([k, v]) => el("button", { type: "button", "aria-pressed": String(now_ === k), "data-key": `${backTab}-look:${k}`, onclick: () => pickLook(backTab, k) }, backTab === "board" && el("img", { src: thumb(k), alt: "" }), v.name))), backTab === "surround" ? swatches("foam", "Color", FOAMS) : backTab === "board" ? "" : swatches(backTab, list[now_].woods ? "Wood" : "Color", list[now_].woods ? WOODS : PAINTS));
    looks.scrollTop = at; if (key) looks.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }
  function showBack(on) { if (on === backOpen) return; const inside = looks.contains(document.activeElement); backOpen = on; V.back = true; drawBack(); if (!on && inside) opener.focus({ preventScroll: true }); V.free = room(); wake(); }
  opener.onclick = () => showBack(!backOpen); addEventListener("keydown", (e) => { if (e.key === "Escape" && backOpen && !studioOpen()) showBack(false); });

  function foot() { const t = totals(s); return el("footer", {}, el("dl", {}, ...[["Height", `${t.mm} mm`], ["Plastic", weight(t.g)], ["Print time", `${Math.round(t.min / 60)} h`]].map(([a, b]) => el("div", {}, el("dt", { textContent: a }), el("dd", { textContent: b })))), el("button", { type: "button", className: "main", textContent: "Parts and print file", onclick: () => setMode("parts") })); }
  function drawBuild(box) {
    box.append(el("div", { className: "tabs", role: "tablist", "aria-label": "What to change" }, ...Object.entries(TABS).map(([k, [n]]) => el("button", { type: "button", role: "tab", "aria-selected": String(k === tab), textContent: n, "data-key": "tab:" + k, onclick: () => { tab = k; seen = null; if (k === "light" && isOwn(s) && !coarse) ring.load(artOf({ ...s, art: s.art || { colors: ["#151515", "#151515", "#151515", "#151515"], items: [], pattern: null } })); V.back = true; draw(true); wake(); } }))), el("div", { className: "scroll" }, ...TABS[tab][1]().filter(Boolean)), foot());
  }

  // ---------- parts
  function dim(re, who = now, rest = 0.5) { mark = re; for (const i of who.items.values()) i.goal = !re || i.kind === "wall" || re.test(i.kind) ? 1 : rest; wake(); }
  const SHOW = { head: /^head/, leg: /^leg/, lid: /^lid/, shoe: /^shoe-(back|front)/, "shoe-slot": /^shoe-front/, ring: /^(part|front)/, shroud: /^sheet/, "corona-bottom": /^corona-bottom/, "corona-top": /^corona-top/, "mount-disc": /^mount-disc/, "mount-cradle": /^mount-cradle/, "mount-hook": /^mount-hook/ };
  // what to call a color: its own name, or the nearest one of these
  const NAMES = [...COLORS, ...PAINTS, ["Green", "#3FA34D"], ["Light green", "#7BE08A"], ["Light blue", "#58C4F0"], ["Pink", "#E86AA6"], ["Brown", "#6B4A32"], ["Beige", "#D9C7A3"], ["Turquoise", "#1FA39A"], ["Gold", "#B8923A"]];
  const nameOf = (c) => { if (c === "clear") return "Clear"; const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), a = rgb(c); let best = null; for (const [n, h] of NAMES) { const b = rgb(h), d = 2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + 3 * (a[2] - b[2]) ** 2; if (!best || d < best[0]) best = [d, n]; } return best[1]; };
  const rollText = (g) => `${rolls(g)} ${rolls(g) === 1 ? "roll" : "rolls"}`;
  const grams = (g) => (g < 3 ? "a few g" : `${Math.round(g)} g`);      // sliced: a tiny bit of color still takes 2 to 3 g with its waste
  const inkList = () => { const all = filaments(s).map((f) => ({ ...f, name: nameOf(f.color) })); return all.map((f) => ({ ...f, twin: all.some((o) => o !== f && o.color !== f.color && nameOf(o.color) === f.name) })).map((f) => ({ ...f, name: f.twin ? `${f.name} ${f.color}` : f.name })); };
  // everything somebody needs: [{ title, rows: [{ key, name, info, show, price, qty, color, had }] }]
  function needs() {
    const row = (key, home, more) => ({ key, had: prices.have[key] ?? !!home, ...more });
    return [{ title: "Filament", rows: inkList().map((f) => row(inkKey(f), false, { ink: f, color: f.color, name: f.name, info: grams(f.g), show: new RegExp(f.ids.map((id) => SHOW[id].source).join("|")), note: `${f.color === "clear" || f.twin ? "" : `${f.color}, `}${grams(f.g)}: ${f.parts.join(", ")}`, price: () => costOf(f) })) },
      ...shopping(s).map((g, i) => ({ title: g.title, rows: g.rows.map((r) => row(keyOf(r), g.home, { bom: r, qty: i < 2 ? r.qty : 0, name: r.name, info: r.short, show: r.show, note: r.note, links: r.links, price: () => read(prices.rows[keyOf(r)]) })) }))];
  }
  const toGet = () => needs().flatMap((g) => g.rows).filter((r) => !r.had), total = () => { const m = toGet(); return { ...sum(m.filter((r) => r.bom).map((r) => r.bom), m.filter((r) => r.ink).map((r) => r.ink)), n: m.length }; };
  const list = () => {
    const q = total(), a = [`IT2 setup: ${title()}`, "[x] = already there"];
    for (const g of needs()) a.push("", g.title.toUpperCase(), ...g.rows.map((r) => { const v = r.had ? null : r.price(); return `[${r.had ? "x" : " "}] ${r.qty ? `${r.qty}x ` : ""}${r.name}${r.note ? `, ${r.note}` : ""}${r.links ? " " + r.links.map(([n, u]) => `${n}: ${u}`).join(" ") : ""}${v == null ? "" : ` = ${money(v)}${r.ink && prices.full ? ` (${rollText(r.ink.g)})` : ""}`}`; }));
    if (q.any) a.push("", `TOTAL ${money(q.total)}${q.open ? ` (${noPrice(q.open)})` : ""}`); return a.concat("", ...(SHOPS ? ["Some links are affiliate links."] : []), link()).join("\n");
  };
  const title = () => `${s.cams} cams, ${SIZES[s.size].name}, ${LIGHTS[s.light]}`;
  async function download(b) {
    if (b.disabled) return; const text = b.textContent; b.disabled = true; b.textContent = "Putting it on plates ..."; await new Promise((r) => setTimeout(r, 60));
    try {
      const { makeProject } = await import("./file3mf.js"), { bytes, plates } = await makeProject(pieces(s), s, () => {}), a = el("a", { href: URL.createObjectURL(new Blob([bytes], { type: "model/3mf" })), download: `IT2 setup - ${title().replace(/,/g, "")}.3mf` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      say(`Downloaded: ${plates.length} plates, sorted by color. Open it in Bambu Studio, pick your filaments, slice and print.`);
    } catch (e) { console.error(e); say("The print file could not be made. Please reload the page and try again."); }
    b.disabled = false; b.textContent = text;
  }
  const copy = async (text, done) => { try { await navigator.clipboard.writeText(text); say(done); } catch { say("Copying is not allowed in this browser."); } };
  const noPrice = (n) => `${n} without a price`;
  const swatch = (c) => el("i", { className: c === "clear" ? "ink clear" : "ink", style: c === "clear" ? "" : `--c:${c}` });
  const lead = (r) => (r.color ? swatch(r.color) : r.qty ? el("b", { textContent: `${r.qty} x` }) : null);
  // ---------- tips: a small window beside the list for the line somebody points at; on a phone the "i" opens it
  function showTip(r) {
    const t = r && tipFor(r); tipOf = t ? r.key : null; tip.hidden = !t; for (const b of document.querySelectorAll(".needs .i")) b.setAttribute("aria-expanded", String(b.dataset.key === "tip:" + tipOf)); if (!t) return;
    tip.replaceChildren(el("button", { type: "button", className: "x", "aria-label": "Close", innerHTML: icon('<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>') }), el("h3", { textContent: r.ink ? "Filament" : r.name }), ...(t.draw ? [el("div", { innerHTML: t.draw })] : []), el("p", { textContent: t.text }), ...(t.list ? [el("ol", {}, ...t.list.map((x) => el("li", { textContent: x })))] : []), ...(t.more ? [el("p", { textContent: t.more })] : []), ...(t.uses ? [el("p", { className: "uses", textContent: `${r.name}: ${t.uses.join(", ")}` })] : []));
  }
  const point = (r, on) => { dim(on && r.show ? r.show : null); showTip(on ? r : null); fly(on && !r.ink ? r.show : null); };
  tip.onclick = () => point({}, false); addEventListener("pointerdown", (e) => { if (tipOf && e.pointerType !== "mouse" && !e.target.closest?.("#tip, #stage, .needs .i")) point({}, false); }); addEventListener("keydown", (e) => { if (e.key === "Escape" && tipOf) point({}, false); });
  // one line: tick it off, pointing at it shows it in the picture
  function need(r) {
    const cost = r.had ? null : r.price(), box = el("input", { type: "checkbox", checked: r.had, "data-key": "have:" + r.key, "aria-label": `${r.qty ? `${r.qty} x ` : ""}${r.name}, I have this` }), row = el("li", { className: r.had ? "had" : "" }, el("label", {}, box, lead(r), el("span", {}, r.name, r.info && el("small", { textContent: r.info })), r.links && el("span", { className: "links" }, ...r.links.map(([n, u]) => el("a", { href: u, target: "_blank", rel: "noopener sponsored", textContent: n }))), cost != null && el("em", { textContent: money(cost) })), tipFor(r) && el("button", { type: "button", className: "i", "data-key": "tip:" + r.key, "aria-label": `Tip: ${r.name}`, "aria-expanded": String(tipOf === r.key), textContent: "i", onclick: () => point(r, tipOf !== r.key) }));
    box.onchange = () => { prices.have[r.key] = box.checked; keep(); draw(); };
    row.onpointerenter = (e) => e.pointerType === "mouse" && point(r, true); row.onpointerleave = (e) => e.pointerType === "mouse" && point(r, false); box.setAttribute("aria-describedby", "tip"); box.onfocus = () => box.matches(":focus-visible") && point(r, true); box.onblur = () => point(r, false);
    return row;
  }
  function drawParts(box) {
    const t = totals(s), q = total(), all = needs();
    box.append(el("div", { className: "scroll" }, el("div", {}, el("h2", { textContent: "What you need" }), el("p", { className: "note", textContent: "Tick off what you already have." })),
      ...all.map((g) => el("section", {}, el("h3", { textContent: g.title }), el("ul", { className: "needs" }, ...g.rows.map(need)))), SHOPS && el("p", { className: "note", textContent: "Some links are affiliate links: same price for you, and it helps the project." }),
      el("div", { className: "two small" }, el("button", { type: "button", textContent: "Copy list", onclick: () => copy(list(), "List copied.") }), el("button", { type: "button", textContent: "Copy link", onclick: () => copy(link(), (hasOwnFont(s.art) || hasOwnFont(s.logo) ? "Link copied. Your own font stays on this device, others see another one." : "Link copied.") + (s.logo?.items.some((i) => i.pic) ? " Your logo file stays here too, others see the heads without it." : "")) }))),
      el("footer", {}, el("div", { className: "sum" }, el("span", {}, q.n ? (q.any ? money(q.total) : `${q.n} ${q.n === 1 ? "thing" : "things"} to get`) : "You have everything", q.n && q.any ? el("small", { textContent: q.open ? noPrice(q.open) : "All prices set" }) : null), q.n ? el("button", { type: "button", "data-key": "prices", textContent: q.any ? "Change prices" : "Set prices", onclick: openPrices }) : null),
        el("button", { type: "button", className: "main", textContent: "Download print file (.3mf)", onclick: (e) => download(e.currentTarget) }), el("p", { className: "note", textContent: `${weight(t.g)}, about ${Math.round(t.min / 60)} hours, 0.4 mm nozzle, no supports.${s.wall === "plate" ? " The baseplate is not in it yet." : ""}` })));
  }
  // ---------- prices: a window of its own, only for what is still missing
  const shop = $("prices"), store = (box, k) => (v) => { if (v.trim()) box[k] = v; else delete box[k]; };
  function drawSum() { const q = total(); $("total").textContent = money(q.total); $("open").textContent = q.open ? noPrice(q.open) : ""; }
  const field = (label, value, set) => el("input", { type: "text", inputMode: "decimal", className: "price", value, placeholder: "0.00", maxLength: 12, autocomplete: "off", "aria-label": label, oninput: (e) => { set(e.target.value); e.target.classList.toggle("bad", !!e.target.value.trim() && read(e.target.value) == null); keep(); drawSum(); }, onfocus: (e) => e.target.select(), onkeydown: (e) => { if (e.key !== "Enter") return; e.preventDefault(); const all = [...shop.querySelectorAll(".price")], n = all[all.indexOf(e.target) + 1]; if (n) n.focus(); else shop.close(); } });
  function drawPrices() {
    const at = shop.querySelector(".scroll")?.scrollTop || 0, m = toGet(), inks = m.filter((r) => r.ink), rest = m.filter((r) => r.bom), rows = (list) => el("ul", { className: "buy" }, ...list.map((r) => el("li", {}, lead(r), el("span", {}, r.name), r.ink && el("em", { textContent: prices.full ? rollText(r.ink.g) : r.info }), r.ink ? field(`${r.name}, price per kg`, prices.kg[r.color] || "", store(prices.kg, r.color)) : field(`${r.qty ? `${r.qty} x ` : ""}${r.name}, price`, prices.rows[r.key] || "", store(prices.rows, r.key)))));
    shop.replaceChildren(el("header", {}, el("h2", { textContent: "Prices" }), el("select", { "aria-label": "Currency", onchange: (e) => { prices.money = e.target.value; keep(); drawSum(); } }, ...MONEY.map((v) => el("option", { value: v, textContent: v, selected: v === prices.money }))), el("button", { type: "button", "aria-label": "Close", title: "Close", innerHTML: icon('<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>'), onclick: () => shop.close() })),
      el("div", { className: "scroll" }, inks.length ? el("section", {}, el("h3", { textContent: "Filament, per kg" }), rows(inks), el("label", { className: "full" }, el("input", { type: "checkbox", checked: prices.full, onchange: (e) => { prices.full = e.target.checked; keep(); drawPrices(); shop.querySelector(".full input").focus(); } }), "Count full 1 kg rolls")) : "", rest.length ? el("section", {}, el("h3", { textContent: "Parts, per line" }), rows(rest)) : ""),
      el("footer", {}, el("div", { className: "total" }, el("span", {}, "Total", el("small", { id: "open" })), el("b", { id: "total", "aria-live": "polite" })), el("button", { type: "button", className: "main", textContent: "Done", onclick: () => shop.close() })));
    shop.querySelector(".scroll").scrollTop = at; drawSum();
  }
  function openPrices() { point({}, false); drawPrices(); shop.showModal(); if (!coarse) shop.querySelector(".price")?.focus(); }
  shop.addEventListener("close", () => { draw(); document.querySelector('[data-key="prices"]')?.focus({ preventScroll: true }); }); shop.addEventListener("pointerdown", (e) => { if (e.target === shop) shop.close(); });

  // ---------- assembly
  const PLAY = '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>', PAUSE = '<path d="M8.5 6v12M15.5 6v12" stroke-width="3"/>';
  function startStory() { finish(); story = assemble(now, lamp); run = { T: story.T, t: 0, story: true, play: false, stop: 0, lead: { from: [...view], k: 0, up } }; for (const k of ["iron", "key", "roll"]) if (now.items.get(k)) now.items.get(k).now.f = 0; toStep(0, true); }
  function endStory() { if (!run?.story) return; view.splice(0, 6, ...(V.story || view)); run = null; story = null; stepAt = -1; now.home(); lamp.now.v = 1; wake(); }
  function toStep(i, play = true) {
    i = clamp(i, 0, story.steps.length - 1); const q = story.steps[i], from = V.story; run.stop = q.end; const jump = Math.abs(run.t - q.t) > 0.25; run.t = q.t; if (jump && from) run.lead = { from, k: 0, up }; run.play = play; V.back = true; stepAt = i; drawStep(); wake();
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
  function startStoryLater() { finish(); story = assemble(now, lamp); run = { T: story.T, t: 0, story: true, play: false, stop: 0, lead: { from: [...view], k: 0, up } }; V.story = [...view]; }

  function draw(top = false) {
    const box = $("panel"), at = top ? 0 : box.querySelector(".scroll")?.scrollTop || 0, key = document.activeElement?.dataset?.key; box.replaceChildren(); box.className = mode; ({ build: drawBuild, parts: drawParts, assemble: drawStory })[mode](box);
    const sc = box.querySelector(".scroll"); if (sc) sc.scrollTop = at; if (key) box.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true }); for (const b of document.querySelectorAll("[data-mode]")) b.setAttribute("aria-current", b.dataset.mode === mode ? "page" : "false"); drawBack(); V.free = room(); wake();
  }
  async function setMode(m) {
    if (m === mode || studioOpen()) return; while (busy) await new Promise((r) => setTimeout(r, 40)); if (mode === "assemble") endStory(); finish(); dim(null); showTip(null); clearTimeout(soon); spot = null; mode = m; seen = null; V.back = true; if (m === "assemble") backOpen = false; draw(true);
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
  window.test = { ring, heads, get studio() { return heads.busy ? heads : ring.busy ? ring : window.test.which || ring; }, personalize, link: () => toLink(s), V, stage, U, C, pick, setMode, toStep, get now() { return now; }, get old() { return old; }, get s() { return s; }, get run() { return run; }, get story() { return story; }, get mode() { return mode; }, get busy() { return busy || !!want; }, view, lamp, finish, shot(t, n = 6) { window.hold = true; V.resize(); if (t != null) run.t = t; if (run?.lead) run.lead.k = 1; work = mode === "assemble" ? 1 - 0.75 * clamp(lamp.now.v) : 0; V.now = [...room()]; V.stir = 2; picture_(n); }, free: () => (window.hold = false), still(n = 12) { view.splice(0, 6, ...goal()); endWave(); up = run?.story ? up : 0; V.yaw = V.pitch = 0; V.zoom = 1; this.shot(null, n); } };
}
begin().catch((e) => { console.error(e); $("cover").textContent = "The 3D view could not start in this browser."; $("cover").classList.add("bad"); });

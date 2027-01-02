// Ring Studio and Head Studio as layers over the builder. Their pages are see-through here: they bring the bars and the pointer, the picture is
// always the one of the builder (V). Its camera flies to the place where the studio wants it and then follows the studio, and what is made
// there is shown on the setup at once. The page is loaded once and sleeps while nobody sees it.
import { clamp, mix, soft } from "./motion.js";
import { FLOOR } from "./walls.js";

const FLY = 1.15;                      // s
const near = (a, b) => a + 2 * Math.PI * Math.round((b - a) / (2 * Math.PI));      // the same angle, the short way from b

// name, path = the studio, more = what its page gets besides; V = view of the builder, height = of the middle of the board in its room;
// see = what the studio shows on the setup; begin(art, api) = get the setup ready for that, change(art) = something was changed,
// end(art) = for good; draw() = a picture now; tabs() = [[name, is it this one, go there], ...]
export function createStudio({ name, path, more = {}, see, lamp = 0, quiet = 0, V, height, calm, begin, change, end, draw, say, wake, tabs }) {
  let frame = null, api = null, loading = null, state = "closed", leave = false, fly = null, turn = 0;
  const body = document.body.classList, root = () => frame.contentDocument.documentElement.classList;
  // turn: degrees the studio shows the setup turned clockwise, so the camera turns the other way. The last number is its roll
  const spin = (x, y, t) => { const c = Math.cos(t), s = Math.sin(t); return [x * c - y * s, x * s + y * c]; }, rad = () => (turn * Math.PI) / 180;
  const place = (at) => {
    const t = rad(), [x, y] = spin(at.x, at.y, t), h = Math.cos(at.pitch), [dx, dy] = spin(h * Math.sin(at.yaw), Math.sin(at.pitch), t);
    return [Math.atan2(dx, h * Math.cos(at.yaw)), Math.asin(clamp(dy, -1, 1)), at.dist, x, y + height, at.z, 0, (at.shift / innerHeight) * V.h, t - (at.roll || 0)];
  };
  const eye = {
    draw(at) { if (state !== "open") return; V.meet = { k: 1, at: place(at), lamp, quiet, open: at.open || 0 }; draw(); },
    lift(p) { const t = rad(), [, y] = spin(p.x, p.y, t), up = FLOOR + 14 - height - y; if (up > 0) { p.x += up * Math.sin(t); p.y += up * Math.cos(t); } },     // the floor; V.look stops at the same height
    ...see,
  };

  function load(art) {
    return (loading ||= new Promise((ok, no) => {
      const f = (frame = document.createElement("iframe")), late = setTimeout(() => f.studio.failed(), 45000); f.className = "studio"; f.title = name; f.inert = true;
      f.studio = { ...more, art, see: eye, change, done: () => (history.state?.studio ? history.back() : close()), ready(a) { clearTimeout(late); api = a; root().add("away"); a.sleep(); ok(a); }, failed() { clearTimeout(late); f.remove(); frame = api = loading = null; no(new Error(`${name} did not start`)); } };
      f.src = new URL(path, import.meta.url).href; document.body.append(f);
    }));
  }
  function bar() {                     // from one studio straight to the other
    const doc = frame.contentDocument, head = doc.querySelector("header"), list = tabs(), box = doc.createElement("div"); head.querySelector(".switch")?.remove(); if (list.length < 2) return; box.className = "switch"; box.setAttribute("role", "group"); box.setAttribute("aria-label", "What to personalize");
    for (const [text, on, go] of list) { const b = doc.createElement("button"); b.type = "button"; b.textContent = text; b.setAttribute("aria-pressed", String(on)); if (!on) b.onclick = go; box.append(b); } head.insertBefore(box, head.querySelector(".acts"));
  }
  const show = (on) => { frame.classList.toggle("on", on); root().toggle("away", !on); frame.inert = !on; };
  // to = 1: to the place `at` of the studio, out of the builder or from the place `from` of the other studio; to = 0: back to the builder
  const travel = (to, at, from, open = 0) => new Promise((ok) => { if (calm.matches) { V.meet = to ? { k: 1, at, lamp, quiet, open: 0 } : null; wake(); return ok(); } fly = { t: 0, to, at, from, open, ok, was: V.meet }; step(0); wake(); });

  async function open(art, setup, from) {
    if (state !== "closed") return; state = "opening"; leave = false; body.add("personal"); V.yaw = near(V.yaw, 0); V.back = true;
    if (!history.state?.studio) history.pushState({ studio: true }, ""); const slow = setTimeout(() => say(`Opening ${name} ...`), 900);
    try {
      const a = await load(art); turn = setup.turn || 0; bar(); const at = place(await a.enter({ art, ...setup })); await begin(art, a); clearTimeout(slow); document.getElementById("say").classList.remove("on");
      const ui = setTimeout(() => show(true), calm.matches ? 0 : FLY * 600); frame.classList.add("on"); await travel(1, at, from); clearTimeout(ui); show(true);
      state = "open"; frame.contentWindow.focus(); if (leave) close();
    } catch (e) { console.error(e); clearTimeout(slow); V.meet = null; body.remove("personal"); frame?.classList.remove("on"); state = "closed"; wake(); say(`${name} could not be loaded, please check your connection.`); if (history.state?.studio) history.back(); }
  }
  async function finish() { state = "closing"; show(false); frame.classList.add("on"); const art = await api.leave(); api.sleep(); return art; }
  async function close() {
    if (state === "opening") leave = true; if (state !== "open") return; const art = await finish(), at = [...V.meet.at]; at[8] = near(at[8], 0); change(art); body.remove("personal"); document.getElementById("stage").focus({ preventScroll: true }); state = "back"; for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);      // the panel first, then the flight
    await travel(0, at, null, V.meet.open); frame.classList.remove("on"); await end(art); state = "closed"; wake();
  }
  // the other studio takes over, resolves with the place of the camera
  async function hand() { if (state !== "open") return null; const art = await finish(), { at } = V.meet; change(art); await end(art); frame.classList.remove("on"); V.meet = { k: 1, at, lamp, quiet, open: 0 }; state = "closed"; return at; }
  addEventListener("popstate", close);   // "Done" and the back button of the browser are the same
  function step(dt) {
    if (!fly) return false; fly.t += dt; const q = clamp(fly.t / FLY), k = soft(q), { to, ok, at, from, open, was } = fly;
    V.meet = from ? { k: 1, at: at.map((a, i) => (i === 2 ? from[2] * (a / from[2]) ** k : i === 0 || i === 8 ? mix(near(from[i], a), a, k) : mix(from[i], a, k))), lamp: mix(was.lamp, lamp, k), quiet: mix(was.quiet, quiet, k), open: 0 } : { k: to ? k : 1 - k, at, lamp, quiet, open };
    if (q >= 1) { fly = null; if (!to) V.meet = null; ok(); } return true;
  }
  return { open, hand, step, load: (art) => load(art).catch(() => {}), get live() { return state === "open"; }, get busy() { return state !== "closed"; }, get state() { return state; }, get frame() { return frame; } };
}

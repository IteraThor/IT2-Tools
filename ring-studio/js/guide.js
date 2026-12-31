// The print guide: a small menu with two steps to a clean first layer, tricks, and fixes. One of the fixes is the flow test:
// its file and the choice of the best block.
import { FLOWS, W, H, artOf, outline, inkFor, testFile } from "./firsttest.js";
import { saved, keep, firstLayer, testOf } from "./saved.js";

const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k in e ? (e[k] = v) : e.setAttribute(k, v); e.append(...kids); return e; };
const p = (html, className = "") => el("p", { innerHTML: html, className });
const list = (...items) => el("ol", { className: "do" }, ...items.map((innerHTML) => el("li", { innerHTML })));
const STEPS = [["prepare", "Get ready"], ["ring", "Print your ring"]];
const MORE = [["tricks", "Extra tricks"], ["trouble", "Fix a problem"]];
const FIXES = [["test", "Flow test"], ["pick", "Pick the best block"], ["calibrate", "Calibrate the Flow Rate"]]; // behind "Fix a problem"

// ---------------------------------------------------------------- pictures
const path = (loops) => loops.map((l) => "M" + l.map(([x, y]) => `${x.toFixed(2)} ${(H - y).toFixed(2)}`).join("L") + "Z").join("");
const picture = (flow, colors) => `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Block ${flow}"><path fill="${colors[0]}" d="${path([outline()])}"/>${artOf(flow).map((q) => `<path fill="${colors[inkFor(q.ink, colors.length)]}" fill-rule="evenodd" d="${path(q.loops)}"/>`).join("")}</svg>`;
// close-ups of a first layer: drawn, not photos
const LOOKS = [["Too little", "Dark gaps"], ["Right", "Closed, smooth"], ["Too much", "Rough ridges"]].map(([name, what], i) => {
  const lines = Array.from({ length: 24 }, (_, q) => {
    const x = q * 10 - 130, line = (dx, c, t, dash = "") => `<path d="M${x + dx} 110L${x + dx + 120} -10" stroke="${c}" stroke-width="${t}" stroke-linecap="butt" ${dash && `stroke-dasharray="${dash}"`}/>`;
    return line(0, "#ff5b1f", i ? 7.6 : 5.3) + (i === 1 ? line(3.5, "#ee5119", 0.5) : i === 2 ? line(3.6, "#a93205", 2.2, `${9 + (q % 4) * 5} ${2 + (q % 3)}`) + line(2.2, "#ffb393", 1.1, `${14 + (q % 3) * 6} 4`) : "");
  }).join("");
  return `<figure><svg viewBox="0 0 100 80" aria-hidden="true"><rect width="100" height="80" fill="${i ? "#ff5b1f" : "#3a1204"}" stroke="none"/>${lines}</svg><figcaption><b>${name}</b>${what}</figcaption></figure>`;
}).join("");
// sliced for the P1S, by number of filaments
const HOURS = { 2: "1 hour", 3: "1 hour", 4: "1 hour 10 minutes" }, HOURS_WLED = { 2: "50 minutes", 3: "55 minutes", 4: "1 hour" };

// box: the panel; colors(): filaments of the ring; fine(): 0.2 nozzle?; wled(): WLED ring?; setFine: null = only the 0.4 nozzle;
// download(blob, name); print(): open "Print it"; close(): close the panel
export function createGuide(box, { colors, fine, wled, setFine, download, print, close }) {
  let page = "";
  const kind = () => testOf(fine(), wled()), flow = () => firstLayer(fine(), wled()), none = () => saved.outside?.[kind()];
  // the test needs an edge between two colors
  const inks = () => { const c = colors().slice(0, 4); if (c.length < 2) c.push(parseInt(c[0].slice(1, 3), 16) > 127 ? "#141414" : "#f6f3ec"); return c; };
  const done = (step) => !!saved.done?.[step];
  const mark = (step, yes = true) => keep({ done: { ...saved.done, [step]: yes } });
  const go = (textContent, onclick, className = "go") => el("button", { className, textContent, onclick });

  const pages = {
    prepare: () => [
      p("The front of the ring is printed face down. Its first layer is what you see later."),
      list("<b>Wash the build plate</b> with warm water and dish soap, and dry it. Do not touch the top afterwards.",
        "<b>Use dry filament.</b> Damp filament leaves gaps and strings.",
        "<b>Choose the plate you like.</b> Its surface shows on the front: a smooth plate makes a smooth ring."),
      go("Ready", () => { mark("prepare"); open("ring"); })],
    ring: () => [
      p("The settings for a clean front are already in the file."),
      list("<b>Download your ring</b> and open it in Bambu Studio. If it asks about changed settings, keep them.",
        "<b>Choose your printer and your plate.</b> The plate type sets the temperature.",
        "<b>Switch on Bed Leveling</b> when you send the print.",
        "<b>Let the plate cool down</b> before you take the parts off."),
      go("Print my ring", () => { mark("ring"); print(); }),
      go("The front has gaps or lines", () => open("trouble"), "quiet")],
    calibrate: () => [
        p("Helps if your prints often have gaps or look rough. Do it for each filament, in the tab <b>Calibration</b> of Bambu Studio."),
        list("<b>Open Flow Rate.</b> Choose your filament and <b>Complete Calibration</b>.",
          "<b>Print the two sets of blocks.</b> Each time choose the block with the smoothest top.",
          "<b>Save it.</b> You get a new filament with “Flow Rate Calibrated” in its name. Use that one for the ring."),
        el("details", {}, el("summary", { textContent: "Flow Dynamics" }), p("It mostly changes corners and the ends of lines, not gaps in the first layer. If you want it too, do it before Flow Rate: on a P1P or P1S by hand in the same tab, other Bambu printers can do it when you send a print."))],
    test: () => {
      const c = inks(), blocks = el("div", { className: "blocks", innerHTML: FLOWS.map((f) => picture(f, c)).join("") });
      const load = go(done("test") ? "Download again" : "Download the test", async () => {
        load.disabled = true;
        try {
          const tpl = await fetch(new URL("../model/settings.json", import.meta.url)).then((r) => r.json());
          download(new Blob([testFile(c, tpl, fine(), wled())], { type: "model/3mf" }), `IT2 first layer test${wled() ? " - WLED ring" : fine() ? " - 0.2 nozzle" : ""}.3mf`);
          mark("test");
          load.textContent = "Download again";
        } catch (e) { console.error(e); load.textContent = "That did not work, try again"; }
        load.disabled = false;
      });
      return [
        p("Only for gaps between the lines. Six small blocks in the colors of your ring, each with a little more plastic in its first layer. Everything else is as in your ring file."),
        blocks,
        ...(setFine() ? [el("div", { className: "two", role: "group", "aria-label": "Nozzle" }, ...[false, true].map((f) => el("button", { textContent: `${f ? "0.2" : "0.4"} mm nozzle`, "aria-pressed": String(f === fine()), onclick: () => { setFine()(f); draw(); } })))] : []),
        p(`About ${fine() ? "2 hours, 10" : wled() ? HOURS_WLED[c.length] + ", 15" : HOURS[c.length] + ", 13"} g.${colors().length < 2 ? " Take any second filament for it." : ""}`),
        load,
        list("Open the file, choose your printer and plate. If it asks about changed settings, keep them.",
          "Choose the same filaments as for the ring, in the same order. The result only fits these.",
          "Print it, and let the plate cool down before you take the blocks off."),
        el("button", { className: "quiet", textContent: "I printed it", onclick: () => open("pick") })];
    },
    pick: () => {
      const f = flow(), off = none(), c = inks();
      // 0 and not deleted: a value from before must not come back
      const choose = (v) => { keep({ flow: { ...saved.flow, [kind()]: v > 0 ? +v : 0 }, outside: { ...saved.outside, [kind()]: v > 0 ? null : v } }); draw(); box.querySelector(".result").scrollIntoView({ block: "nearest" }); };
      const again = (much) => [p(`Your filament ${much ? "gets too much" : "needs more"} plastic`, "big"), p(`Calibrate its Flow Rate, then print this test once more. Already done? Do it again and take the next ${much ? "lower" : "higher"} block there.`), go("Calibrate the Flow Rate", () => open("calibrate"))];
      const where = wled() ? "WLED ring" : `ring file for the ${fine() ? "0.2" : "0.4"} mm nozzle`;
      return [
        p("Turn the blocks over and hold them under a lamp at a low angle."),
        el("div", { className: "looks", innerHTML: LOOKS }),
        p("<b>Which one is closed and still smooth?</b> If some look the same, take the lowest number of them."),
        el("div", { className: "blocks", role: "group", "aria-label": "Best block" }, ...FLOWS.map((v) => el("button", { innerHTML: picture(v, c), "aria-label": `${v} is the best`, "aria-pressed": String(!off && +v === f), onclick: () => choose(v) }))),
        el("div", { className: "two" }, ...[["low", "1.10 still has gaps"], ["high", "1.00 is already rough"]].map(([v, textContent]) => el("button", { textContent, "aria-pressed": String(off === v), onclick: () => choose(v) }))),
        ...(off || f ? [el("div", { className: "result", role: "status" }, ...(off ? again(off === "high") : [p(`${f.toFixed(2)} is saved`, "big"), p(`It now goes into every ${where}. You do not have to set anything.`), go("Print my ring", print)]))] : [])];
    },
    tricks: () => [
      p("<b>Your ring file already has these</b> (the WLED ring all but the first three). For other prints, set them in Bambu Studio. A thin, slow first layer hides the lines best, the rest closes small gaps."),
      el("dl", {}, ...[["Layer height, Initial layer", "0.1 mm"], ["Speed, Initial layer", "25 mm/s"], ["Speed, Initial layer infill", "25 mm/s"], ["Wall generator", "Arachne"], ["Infill/Wall overlap", "40 %"], ["Line width, Initial layer", "0.4 mm"], ["Minimum wall width", "60 %"], ["Initial layer flow ratio", (firstLayer(false) || 1).toFixed(2)]].flatMap(([a, b]) => [el("dt", { textContent: a }), el("dd", { textContent: b })])),
      p("For the 0.4 mm nozzle. Some only show with “Develop mode” switched on in the Preferences."),
      p("<b>Worth a try</b>"),
      list("<b>Warm up the plate</b> for about ten minutes before a big print.",
        "<b>Light colors look dirty?</b> Raise the Multiplier in “Flushing volumes” by 0.2.")],
    trouble: () => [...[["Gaps between the lines everywhere", "Too little plastic. The flow test shows how much more your filament needs.", "test"],
      ["Gaps only where two colors meet", "Keep the settings of the ring file, and calibrate the Flow Rate of every filament, not only the main color.", "calibrate"],
      ["Rough, with ridges or scratches", "Too much plastic. If you picked a block in the flow test, take a lower one. If not, calibrate the Flow Rate.", flow() > 1 ? "pick" : "calibrate"],
      ["Gaps on one side of the plate only", "The plate is dirty or not flat there. Wash it, look for crumbs below it, and switch on Bed Leveling when you send the print."],
      ["Corners or small letters come off", "Wash the plate again and keep cold air away from the printer."],
      ["A light color looks dirty", "The old color is still in the nozzle. Raise the Multiplier in “Flushing volumes”."],
      ["The front has a grainy pattern", "That is the surface of a textured plate, not a fault. For a smooth front use a smooth plate."]].map(([q, a, to]) => el("details", {}, el("summary", { textContent: q }), p(a), ...(to ? [go(FIXES.find((x) => x[0] === to)[1], () => open(to))] : []))),
      ...(done("test") || flow() ? [el("div", { className: "menu" }, row(["pick", "I printed the flow test"]))] : [])],
  };

  const row = ([id, name], i) => { const ok = i !== undefined && done(id); return el("button", { className: ok ? "ok" : "", onclick: () => open(id), "aria-label": ok ? `${name}, done` : name }, ...(i === undefined ? [] : [el("i", { textContent: ok ? "✓" : i + 1 })]), name); };
  function draw() {
    const top = box.scrollTop, n = STEPS.findIndex((s) => s[0] === page), fix = FIXES.some((s) => s[0] === page), title = [...STEPS, ...MORE, ...FIXES].find((s) => s[0] === page)?.[1];
    const shut = el("button", { className: "round", onclick: close, "aria-label": "Close the guide", title: "Close", innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>` });
    if (!title) box.replaceChildren(el("div", { className: "head" }, el("h2", { textContent: "Print guide", tabIndex: -1 }), shut), p("Two steps to a clean front. The right settings are already in your ring file."), el("div", { className: "menu" }, ...STEPS.map(row)), el("div", { className: "menu" }, ...MORE.map((m) => row(m))));
    else box.replaceChildren(
      el("div", { className: "head" }, el("button", { className: "back", onclick: () => open(fix ? "trouble" : ""), innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg>${fix ? "Fix a problem" : n < 0 ? "Print guide" : `Step ${n + 1} of 2`}`, "aria-label": fix ? "Back to Fix a problem" : "Back to the menu of the guide" }), shut),
      el("h2", { textContent: title, tabIndex: -1 }), ...pages[page]());
    box.scrollTop = top;
  }
  function open(id = "") {
    page = id;
    draw();
    box.scrollTop = 0;
    box.querySelector("h2").focus({ preventScroll: true });
  }
  return { open, draw, get page() { return page; } };
}

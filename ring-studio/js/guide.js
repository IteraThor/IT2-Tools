// The print guide: a small menu with four steps to a clean first layer, the test file and the choice of the best block.
import { FLOWS, W, H, artOf, outline, inkFor, testFile } from "./firsttest.js";
import { saved, keep, firstLayer } from "./saved.js";

const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k in e ? (e[k] = v) : e.setAttribute(k, v); e.append(...kids); return e; };
const p = (html, className = "") => el("p", { innerHTML: html, className });
const list = (...items) => el("ol", { className: "do" }, ...items.map((innerHTML) => el("li", { innerHTML })));
const STEPS = [["prepare", "Get ready"], ["calibrate", "Calibrate"], ["test", "Print the test"], ["pick", "Pick the best"]];
const MORE = [["tricks", "Extra tricks"], ["trouble", "Fix a problem"]];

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
const HOURS = { 2: "50 minutes", 3: "55 minutes", 4: "1 hour" }; // sliced for the P1S; with the 0.2 nozzle 2 hours

// box: the panel; colors(): filaments of the ring; fine(): 0.2 nozzle?; setFine: null = only the 0.4 nozzle;
// download(blob, name); print(): open "Print it"; close(): close the panel
export function createGuide(box, { colors, fine, setFine, download, print, close }) {
  let page = "";
  const nozzle = () => (fine() ? "0.2" : "0.4"), flow = () => firstLayer(fine());
  // the test needs an edge between two colors
  const inks = () => { const c = colors().slice(0, 4); if (c.length < 2) c.push(parseInt(c[0].slice(1, 3), 16) > 127 ? "#141414" : "#f6f3ec"); return c; };
  const done = (step) => (step === "pick" ? !!flow() && !saved.none : !!saved.done?.[step]);
  const mark = (step, yes = true) => keep({ done: { ...saved.done, [step]: yes } });
  const go = (textContent, onclick, more = {}) => el("button", { className: "go", textContent, onclick, ...more });

  const pages = {
    prepare: () => [
      p("The front of the ring is printed face down. Its first layer is what you see later."),
      list("<b>Wash the build plate</b> with warm water and dish soap, and dry it. Do not touch the top afterwards.",
        "<b>Use dry filament.</b> Damp filament leaves gaps and strings.",
        "<b>Use the plate and nozzle you want for the ring.</b> The surface of the plate shows on the front."),
      go("Ready", () => { mark("prepare"); open("calibrate"); })],
    calibrate: () => {
      const next = go("Next", () => open("test"), { disabled: !done("calibrate") });
      return [
        p("Do this once for every filament of your ring, in the tab <b>Calibration</b> of Bambu Studio."),
        list("<b>Open Flow Rate.</b> Choose your filament and <b>Complete Calibration</b>.",
          "<b>Print the two sets of blocks.</b> Each time choose the block with the smoothest top.",
          "<b>Save it.</b> You get a new filament with “Flow Rate Calibrated” in its name. Use that one from now on."),
        el("details", {}, el("summary", { textContent: "Flow Dynamics: you can skip it" }), p("It mostly changes corners and the ends of lines, not gaps in the first layer. If you want it, do it before Flow Rate: on a P1P or P1S by hand in the same tab, other Bambu printers can do it when you send a print.")),
        el("label", { className: "check" }, el("input", { type: "checkbox", checked: done("calibrate"), onchange: (e) => { mark("calibrate", e.target.checked); next.disabled = !e.target.checked; } }), "Flow Rate is done for every filament of my ring"),
        next];
    },
    test: () => {
      const c = inks(), ready = done("calibrate"), blocks = el("div", { className: "blocks", innerHTML: FLOWS.map((f) => picture(f, c)).join("") });
      const load = go(done("test") ? "Download again" : "Download the test", async () => {
        load.disabled = true;
        try {
          const tpl = await fetch(new URL("../model/settings.json", import.meta.url)).then((r) => r.json());
          download(new Blob([testFile(c, tpl, fine())], { type: "model/3mf" }), `IT2 first layer test${fine() ? " - 0.2 nozzle" : ""}.3mf`);
          mark("test");
          load.textContent = "Download again";
        } catch (e) { console.error(e); load.textContent = "That did not work, try again"; }
        load.disabled = false;
      }, { disabled: !ready });
      return [
        p("Six small blocks on one plate, in the colors of your ring. Each gets a little more plastic in its first layer. All settings are in the file."),
        blocks,
        ...(setFine() ? [el("div", { className: "two", role: "group", "aria-label": "Nozzle" }, ...[false, true].map((f) => el("button", { textContent: `${f ? "0.2" : "0.4"} mm nozzle`, "aria-pressed": String(f === fine()), onclick: () => { setFine()(f); draw(); } })))] : []),
        p(`About ${fine() ? "2 hours, 10" : HOURS[c.length] + ", 15"} g.${colors().length < 2 ? " Take any second filament for it." : ""}`),
        load,
        ...(ready ? [] : [p("Confirm the calibration first, or the test shows the wrong thing."), el("button", { className: "quiet", textContent: "Go to step 2", onclick: () => open("calibrate") })]),
        list("Open the file, choose your printer and plate. If it asks about changed settings, keep them.",
          "Choose your calibrated filaments, in the same order as for the ring.",
          "Print it, and let the plate cool down before you take the blocks off."),
        el("button", { className: "quiet", textContent: "I printed it", onclick: () => open("pick") })];
    },
    pick: () => {
      const f = flow(), none = saved.none, c = inks();
      const choose = (v) => { const all = { ...saved.flow }; if (v > 0) all[nozzle()] = +v; else delete all[nozzle()]; keep({ flow: all, none: v > 0 ? null : v }); draw(); box.querySelector(".result").scrollIntoView({ block: "nearest" }); };
      const again = (much) => [p(`Your filament ${much ? "gets too much" : "needs more"} plastic`, "big"), p(`Do the Flow Rate calibration again and take the next ${much ? "lower" : "higher"} block there. Then print this test once more.`), go("Back to calibration", () => open("calibrate"))];
      return [
        p("Turn the blocks over and hold them under a lamp at a low angle."),
        el("div", { className: "looks", innerHTML: LOOKS }),
        p("<b>Which one is closed and still smooth?</b> If two look the same, take the lower number."),
        el("div", { className: "blocks", role: "group", "aria-label": "Best block" }, ...FLOWS.map((v) => el("button", { innerHTML: picture(v, c), "aria-label": `${v} is the best`, "aria-pressed": String(!none && +v === f), onclick: () => choose(v) }))),
        el("div", { className: "two" }, ...[["low", "1.05 still has gaps"], ["high", "1.00 is already rough"]].map(([v, textContent]) => el("button", { textContent, "aria-pressed": String(none === v), onclick: () => choose(v) }))),
        ...(none || f ? [el("div", { className: "result", role: "status" }, ...(none ? again(none === "high") : [p(`${f.toFixed(2)} is saved`, "big"), p(`It now goes into every ring file for the ${nozzle()} mm nozzle. You do not have to set anything.`), go("Print my ring", print)]))] : [])];
    },
    tricks: () => [
      p("<b>Your ring file already has these.</b> For other prints, set them in Bambu Studio. They close small gaps in the first layer."),
      el("dl", {}, ...[["Wall generator", "Arachne"], ["Infill/Wall overlap", "40 %"], ["Line width, Initial layer", "0.4 mm"], ["Minimum wall width", "60 %"], ["Initial layer flow ratio", firstLayer(false)?.toFixed(2) || "your test"]].flatMap(([a, b]) => [el("dt", { textContent: a }), el("dd", { textContent: b })])),
      p("For the 0.4 mm nozzle. Some only show with “Develop mode” switched on in the Preferences."),
      p("<b>Worth a try</b>"),
      list("<b>Warm up the plate</b> for about ten minutes before a big print.",
        "<b>Print the first layer slower.</b> Set the speeds of the initial layer to half.",
        "<b>Light colors look dirty?</b> Raise the Multiplier in “Flushing volumes” by 0.2.")],
    trouble: () => [["Gaps between the lines everywhere", "Too little plastic. Take the next higher block of the test. If 1.05 is not enough, do the Flow Rate calibration again."],
      ["Gaps only where two colors meet", "Keep the settings of the ring file, and check that every filament is calibrated, not only the main color."],
      ["Rough, with ridges or scratches", "Too much plastic. Take a lower block. If 1.00 is rough too, do the Flow Rate calibration again."],
      ["Gaps on one side of the plate only", "The plate is dirty or not flat there. Wash it, look for crumbs below it, and switch on Bed Leveling when you send the print."],
      ["Corners or small letters come off", "Wash the plate again and keep cold air away from the printer."],
      ["A light color looks dirty", "The old color is still in the nozzle. Raise the Multiplier in “Flushing volumes”."],
      ["The front has a grainy pattern", "That is the surface of a textured plate, not a fault. For a smooth front use a smooth plate."]].map(([q, a]) => el("details", {}, el("summary", { textContent: q }), p(a))),
  };

  const row = ([id, name], i) => { const ok = i !== undefined && done(id); return el("button", { className: ok ? "ok" : "", onclick: () => open(id), "aria-label": ok ? `${name}, done` : name }, ...(i === undefined ? [] : [el("i", { textContent: ok ? "✓" : i + 1 })]), name); };
  function draw() {
    const top = box.scrollTop, n = STEPS.findIndex((s) => s[0] === page), title = [...STEPS, ...MORE].find((s) => s[0] === page)?.[1];
    const shut = el("button", { className: "round", onclick: close, "aria-label": "Close the guide", title: "Close", innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>` });
    if (!title) box.replaceChildren(el("div", { className: "head" }, el("h2", { textContent: "Print guide", tabIndex: -1 }), shut), p("Four steps to a clean front without gaps."), el("div", { className: "menu" }, ...STEPS.map(row)), el("div", { className: "menu" }, ...MORE.map((m) => row(m))));
    else box.replaceChildren(
      el("div", { className: "head" }, el("button", { className: "back", onclick: () => open(""), innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg>${n < 0 ? "Print guide" : `Step ${n + 1} of 4`}`, "aria-label": "Back to the menu of the guide" }), shut),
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

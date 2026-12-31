// The pages of the guide, the test file and the choice of the best block.
import { FLOWS, W, H, artOf, outline, inkFor, testFile } from "./blocks.js";
import { saved, keep, firstLayer } from "./saved.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k in e ? (e[k] = v) : e.setAttribute(k, v); e.append(...kids); return e; };
const nozzle = () => (saved.fine ? "0.2" : "0.4");
const DEFAULT = ["#141414", "#f6f3ec", "#ff5b1f", "#2e7bd6"];
// the filaments of the last ring in Ring Studio; the test needs two at least, or there is no edge between colors to look at
let colors = (saved.colors || []).slice(0, 4);
for (const c of DEFAULT) if (colors.length < (saved.colors?.length ? 2 : 3) && !colors.includes(c)) colors.push(c);

// ---------------------------------------------------------------- pages
const pages = [...document.querySelectorAll("main > section")], links = [...document.querySelectorAll("nav a")];
function open(first) {
  const now = pages.find((p) => p.id === "page-" + location.hash.slice(1)) || pages[0];
  for (const p of pages) p.hidden = p !== now;
  for (const a of links) a.hash.slice(1) === now.id.slice(5) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  document.title = `${now.querySelector("h2").textContent} - Print Guide`;
  if (first === true) return;
  scrollTo(0, innerWidth <= 800 ? $("book").querySelector("main").offsetTop - 12 : 0);
  const h = now.querySelector("h2");
  h.tabIndex = -1; h.focus({ preventScroll: true });
}
addEventListener("hashchange", open);

// ---------------------------------------------------------------- pictures
const path = (loops) => loops.map((l) => "M" + l.map(([x, y]) => `${x.toFixed(2)} ${(H - y).toFixed(2)}`).join("L") + "Z").join("");
function picture(flow) {
  const paint = (ink) => colors[inkFor(ink, colors.length)];
  const s = artOf(flow).map((q) => `<path fill="${paint(q.ink)}" fill-rule="evenodd" d="${path(q.loops)}"/>`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Block ${flow}"><path fill="${colors[0]}" d="${path([outline()])}"/>${s}</svg>`;
}
// close-ups of a first layer: drawn, not photos. w = width of a line, 10 from line to line
const LOOKS = [["Too little", "Dark gaps between the lines", 7.4], ["Right", "Closed, feels smooth", 10.6], ["Too much", "Rough, ridges stand up", 10.6]];
$("looks").innerHTML = LOOKS.map(([name, what, w], i) => {
  const lines = Array.from({ length: 24 }, (_, q) => {
    const x = q * 10 - 130, line = (dx, c, t, more = "") => `<path d="M${x + dx} 110L${x + dx + 120} -10" stroke="${c}" stroke-width="${t}" ${more}/>`;
    return line(0, "#ff5b1f", w * 0.72) + (i === 1 ? line(3.5, "#ee5119", 0.5) : i === 2 ? line(3.6, "#a93205", 2.2, `stroke-dasharray="${9 + (q % 4) * 5} ${2 + (q % 3)}"`) + line(2.2, "#ffb393", 1.1, `stroke-dasharray="${14 + (q % 3) * 6} 4"`) : "");
  }).join("");
  return `<figure><svg viewBox="0 0 100 80" aria-hidden="true"><rect width="100" height="80" fill="${i ? "#ff5b1f" : "#3a1204"}"/>${lines}</svg><figcaption><b>${name}</b>${what}</figcaption></figure>`;
}).join("");

// ---------------------------------------------------------------- state on the pages
const TIME = { 2: ["50 minutes", "2 hours"], 3: ["55 minutes", "2 hours"], 4: ["1 hour", "2 hours"] }; // sliced for the P1S
function draw() {
  const flow = saved.flow?.[nozzle()], none = saved.none, done = saved.done || {};
  $("show").innerHTML = FLOWS.map(picture).join("");
  $("choose").replaceChildren(...FLOWS.map((f) => { const b = el("button", { onclick: () => choose(f), "aria-pressed": String(!none && +f === flow), "aria-label": `${f} is the best` }); b.innerHTML = picture(f); return b; }));
  for (const b of document.querySelectorAll("[data-none]")) b.setAttribute("aria-pressed", String(b.dataset.none === none));
  $("colors").replaceChildren(
    ...colors.map((c, i) => { const s = el("label", { className: "spool" }, el("input", { type: "color", value: c, "aria-label": `Filament ${i + 1}`, onchange: (e) => { colors[i] = e.target.value; keep({ colors }); draw(); } }), el("b", { textContent: i + 1 })); s.style.setProperty("--c", c); return s; }),
    el("button", { className: "other", textContent: "Add", disabled: colors.length > 3, onclick: () => { colors.push(DEFAULT.find((c) => !colors.includes(c)) || "#808080"); keep({ colors }); draw(); } }),
    el("button", { className: "other", textContent: "Remove", disabled: colors.length < 3, onclick: () => { colors.pop(); keep({ colors }); draw(); } }));
  $("nozzle").replaceChildren(...["0.4", "0.2"].map((n) => el("button", { className: "size", textContent: `${n} mm`, "aria-pressed": String(n === nozzle()), onclick: () => { keep({ fine: n === "0.2", none: null }); draw(); } })));
  $("cost").textContent = `About ${TIME[colors.length][+!!saved.fine]} and ${saved.fine ? 10 : 15} g.`;
  $("calibrated").checked = !!done.calibrate;
  $("tested").setAttribute("aria-disabled", String(!done.calibrate));
  $("tested").tabIndex = done.calibrate ? 0 : -1;
  $("load").disabled = !done.calibrate;
  $("locked").hidden = !!done.calibrate;
  const has = { ...done, pick: !!flow && !none };
  for (const a of links) if ("step" in a.dataset) { const ok = !!has[a.hash.slice(1)]; a.classList.toggle("done", ok); a.querySelector("i").textContent = ok ? "✓" : links.indexOf(a) + 1; ok ? a.setAttribute("aria-label", a.lastChild.textContent + ", done") : a.removeAttribute("aria-label"); }
  $("mine").textContent = firstLayer(false)?.toFixed(2) || "from your test";
  result(none, flow);
}
function result(none, flow) {
  const box = $("result"), p = (textContent, className = "") => el("p", { textContent, className }), again = el("a", { className: "go", href: "#calibrate", textContent: "Back to calibration" });
  box.hidden = !none && !flow;
  if (none === "low") box.replaceChildren(p("Your filament needs more plastic", "big"), p("Do the Flow Rate calibration again and take the next higher block there. Then print this test once more. If only one side of the plate has gaps, wash the plate first."), again);
  else if (none === "high") box.replaceChildren(p("Your filament gets too much plastic", "big"), p("Do the Flow Rate calibration again and take the next lower block there. Then print this test once more."), again);
  else if (flow) box.replaceChildren(p(`${flow.toFixed(2)} is saved`, "big"),
    p(`Ring Studio in this browser now puts it into every ring file for the ${nozzle()} mm nozzle. You do not have to set anything.`),
    p(`For other prints: “Initial layer flow ratio” under Quality in Bambu Studio. It only shows with “Develop mode” switched on in the Preferences.`),
    el("a", { className: "go", href: "../ring-studio/", textContent: "Make my ring" }));
}
const mark = (step, yes = true) => { keep({ done: { ...saved.done, [step]: yes } }); draw(); };
function choose(f) { keep({ flow: { ...saved.flow, [nozzle()]: +f }, none: null }); draw(); $("result").scrollIntoView({ block: "nearest" }); document.querySelector(`#choose [aria-label^="${f}"]`).focus({ preventScroll: true }); }
for (const b of document.querySelectorAll("[data-none]")) b.onclick = () => { const flow = { ...saved.flow }; delete flow[nozzle()]; keep({ flow, none: b.dataset.none }); draw(); $("result").scrollIntoView({ block: "nearest" }); };
for (const a of document.querySelectorAll("[data-done]")) a.addEventListener("click", () => mark(a.dataset.done));
$("calibrated").onchange = (e) => mark("calibrate", e.target.checked);
$("load").onclick = async () => {
  const b = $("load");
  b.disabled = true;
  try {
    const tpl = await fetch(new URL("../ring-studio/model/settings.json", import.meta.url)).then((r) => r.json());
    const a = el("a", { href: URL.createObjectURL(new Blob([testFile(colors, tpl, !!saved.fine)], { type: "model/3mf" })), download: `IT2 first layer test${saved.fine ? " - 0.2 nozzle" : ""}.3mf` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    mark("test");
    b.textContent = "Download again";
  } catch (e) { console.error(e); b.textContent = "That did not work, try again"; }
  b.disabled = false;
};
open(true);
draw();

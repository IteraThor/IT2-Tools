// The design of the ring, made in Ring Studio: on the ring in the picture, in the print file, and what it costs. Everything that
// draws comes from Ring Studio, nothing is copied.
import * as THREE from "../../ring-studio/vendor/three.module.js";
import { BAND, CURVE, FLAT_IN, LEN, R0, arms, kindOf, layoutOf, lenOf, line, lineEnd, lineStart, loadParts, midOf, partList, placeOf, setArms, startOf, way, within } from "../../ring-studio/js/ring.js";
import { FONTS, labelsOf, closedLine, drawItems, drawPattern, fontCss, forgetFonts, litAreas } from "../../ring-studio/js/art.js";
import { forgetFits } from "../../ring-studio/js/fit.js";
import { OWN, isOwn as isOwnFont, restoreFonts } from "../../ring-studio/js/ownfonts.js";
import { firstArt, onBase, seat, setLine, sideOn, withKind, withRing } from "../../ring-studio/js/design.js";
import { estimate, makeFile, usedInks } from "../../ring-studio/js/print.js";
import { fillers } from "../../ring-studio/js/lit.js";
import { lineMesh, piecesOf } from "../../ring-studio/js/wled.js";
import { isOwn, layout } from "./setup.js";
import * as M from "./materials.js";

// ---- setup <-> design. The setup knows the ring, its color and the color of its light; s.art holds the rest.
const ringOf = (s) => ({ arms: s.cams, place: s.place || undefined, shape: s.shape || undefined });
// the whole art as Ring Studio has it
export function artOf(s) { const a = { ...structuredClone(s.art), ...ringOf(s), colors: [s.color.ring, ...s.art.colors.slice(1)], fixed: true }; if (s.light === "wled") a.wled = true; else delete a.wled; if (s.glow) a.glow = s.glow; else delete a.glow; return a; }
// back into the setup, with the colors that may have changed there
export function takeArt(s, art) { const { armColor, armSize, glow, ...a } = structuredClone(art), t = structuredClone(s); t.color.ring = art.colors[0].toUpperCase(); t.glow = (glow || "").toUpperCase(); t.art = a; return t; }
export const newArt = (s) => inRing(s, () => { let a = firstArt({ ...ringOf(s), colors: [s.color.ring, "#151515", "#F8F8F6", "#7C7F84"], fixed: true }); if (s.light === "wled") a = withKind(a, true); return a; });
// after a change of the setup: the same design on the ring it has now
export function refit(s) {
  if (!s.art || !isOwn(s)) return s; const was = s.art, to = ringOf(s), t = structuredClone(s);
  return inRing(s, () => {
    let a = structuredClone(was); a.colors[0] = s.color.ring;
    if (layoutOf(a) !== layoutOf({ ...a, ...to })) a = withRing(a, to.arms, to.place, to.shape);
    a = withKind(a, s.light === "wled"); a.colors = a.own ? [s.color.ring, ...a.colors.slice(1)] : onBase({ ...a, colors: [s.color.ring] }, a.colors); t.art = a; return t;
  });
}
// does something with the ring of this setup and puts everything back: picture, parts list and print file share these numbers
export function inRing(s, f) { const l = { ...line }; try { return within(layout(s), () => { if (s.art) setLine(artOf(s)); return f(); }); } finally { Object.assign(line, l); } }

// ---- fonts
const costs = new Map(); let asked = false; const there = new Set();
export async function ready(art) {
  const names = [...new Set(art.items.map((i) => i.font))]; if (names.some((f) => isOwnFont(f) && !OWN.includes(f)) && !asked) { asked = true; await restoreFonts(); }
  const fresh = names.filter((f) => !there.has(f) && (FONTS.includes(f) || OWN.includes(f))); if (!fresh.length) return;
  await Promise.all(fresh.map((f) => document.fonts.load(fontCss(f, 20), "Aa1").then(() => there.add(f), () => {}))); forgetFonts(); forgetFits(); costs.clear();
}
export const fontsChanged = () => { asked = false; };      // somebody brought a font in Ring Studio
export const hasOwnFont = (art) => !!art?.items.some((i) => isOwnFont(i.font));

// ---- on the ring in the picture
// The front of a part as a picture: red, green and blue say how much of color 1, 2 and 3 is there, the rest has the color of the ring, and
// what is see-through are backlit letters. So a new color needs no new picture.
const PURE = ["#000000", "#ff0000", "#00ff00", "#0000ff"], PAD = 1, RAD = Math.PI / 180, phone = matchMedia("(pointer: coarse)").matches, sheets = new Map();
function pictures(art) {
  const key = JSON.stringify([arms, art.pattern, art.clear, art.front, art.line, art.lit, art.items.map((i) => [i.text, i.font, i.u, i.v, i.size, i.lit, i.rot, i.color, i.repeat, i.off, i.open]), art.items.some((i) => isOwnFont(i.font)) && OWN.length]);
  let q = sheets.get(key); if (q) { q.users++; return q; }
  q = { users: 1, map: new Map(), free() { if (--this.users) return; for (const t of this.map.values()) t.dispose(); sheets.delete(key); } };
  for (const k of partList()) {
    const u0 = startOf(k) - PAD, long = lenOf(k) + 2 * PAD, px = Math.min(phone ? 4 : 8, 4094 / long), c = document.createElement("canvas"); c.width = Math.round(long * px); c.height = Math.round((BAND + 2 * PAD) * px);
    const x = c.getContext("2d"); x.setTransform(px, 0, 0, px, -u0 * px, PAD * px); drawPattern(x, art, PURE, u0, u0 + long); drawItems(x, art, PURE, u0, u0 + long);
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.NoColorSpace; q.map.set(k, t);
  }
  sheets.set(key, q); return q;
}
// place along the ring (mm from the middle of the part) and how far out, for a point of a part that stands at 12 o'clock; as wayFrom() in ring.js
const f = (x) => x.toFixed(6);
const find = () => `uniform sampler2D uArt; uniform vec3 uInk[3]; uniform vec4 uAt; uniform float uOut, uLive, uShow;
  const float RING = ${f(LEN)};
  vec2 find(vec2 v) { vec2 p = ${way.base ? "-" : ""}vec2(v.x * uAt.x + v.y * uAt.y, v.y * uAt.x - v.x * uAt.y); float a = atan(p.x, p.y); if (a < 0.0) a += 6.283185307; float u = RING * 0.5 + (a - 3.141592654) * ${f(R0)}, d = length(p) - ${f(R0)};
    ${way.shape === "flat" ? `if (p.y > 0.0) { float s = p.x < 0.0 ? -1.0 : 1.0, X = abs(p.x), t = -1.0, w = atan(X - ${f(way.cx)}, p.y - ${f(way.y - way.q)});
      if (X <= ${f(way.cx)}) { t = X; d = p.y - ${f(way.y)}; } else if (w < ${f(way.a)}) { t = ${f(way.cx)} + w * ${f(way.q)}; d = length(vec2(X - ${f(way.cx)}, p.y - ${f(way.y - way.q)})) - ${f(way.q)}; } if (t >= 0.0) u = s > 0.0 ? t : RING - t; }` : ""}
    return vec2(mod(u - uAt.z + 0.5 * RING, RING) - 0.5 * RING, ${f(R0)} + d); }`;
const BODY = `{ vec2 w = find(vP.xy), q = vec2((w.x + uAt.w + ${f(PAD)}) / (2.0 * (uAt.w + ${f(PAD)})), (${f(CURVE - FLAT_IN)} + w.y + ${f(PAD)}) / ${f(BAND + 2 * PAD)}); vec4 m = texture2D(uArt, q);
  float face = step(180.7, vP.z) * step(${f(FLAT_IN - 0.1)}, w.y) * step(w.y, uOut) * step(0.5, vN.z) * uShow; vec3 ink = m.rgb / max(1.0, m.r + m.g + m.b);
  base = mix(base, uLive > 0.5 ? mix(base, m.rgb, m.a) : base * (1.0 - ink.r - ink.g - ink.b) + uInk[0] * ink.r + uInk[1] * ink.g + uInk[2] * ink.b, face); shine = (1.0 - m.a) * face; base *= 1.0 - 0.7 * shine; }`;

// for the ring that is set (setArms); the design has to be at home on it, see refit
export function dress(s) {
  const art = artOf(s); seat(art); setLine(art); const sheet = pictures(art), mats = new Map(), pics = new Map(), out = { value: 0 }, live = { value: 0 }, shown = { value: 1 }, near = (q, k) => { const a = midOf(k), r = lenOf(k) / 2 + 60; return [-LEN, 0, LEN].some((o) => q[1] + o > a - r && q[0] + o < a + r); }; let closed = closedLine(art), lit = litAreas(art), own = null;
  const pic = (k) => { if (!pics.has(k)) pics.set(k, { value: own?.get(k) || sheet.map.get(k) }); return pics.get(k); }, reach = () => { out.value = lit.length ? 372 : 362.05; }; reach();
  const inks = { value: art.colors.slice(1).map((c) => new THREE.Color(c)) }, head = find();
  return {
    art, shown, dark: !sideOn(art),
    // while Ring Studio is open: the pictures it paints, get(k) = its canvas of part k. They already have their colors
    live(get) { own = new Map(partList().map((k) => { const t = new THREE.CanvasTexture(get(k)); t.flipY = false; t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; return [k, t]; })); live.value = 1; for (const [k, p] of pics) p.value = own.get(k); },
    painted(k) { const t = own?.get(k); if (t) t.needsUpdate = true; },
    // where the light line is closed, which words are backlit, whether it shines outwards
    lay(q) { closed = q.closed; lit = q.lit; this.dark = !q.side; Object.assign(line, q.line); reach(); },
    laid: (k) => JSON.stringify([piecesOf(closed, k), lit.filter((q) => near(q, k))]),
    recolor(s) { inks.value.forEach((c, i) => c.set(s.art.colors[i + 1])); },
    paint(k) {
      if (!mats.has(k)) { const a = placeOf(k); mats.set(k, M.printed("ring", { head, body: BODY, key: `paint${way.shape === "flat" || way.base ? way.name : way.shape ? "open" + LEN : ""}`, uniforms: { uArt: pic(k), uLive: live, uShow: shown, uInk: inks, uAt: { value: new THREE.Vector4(Math.cos(a), Math.sin(a), ((midOf(k) % LEN) + LEN) % LEN, lenOf(k) / 2) }, uOut: out } })); }
      return mats.get(k);
    },
    lines: (k) => [...piecesOf(closed, k).map((b) => ({ mesh: lineMesh(k, b.a, b.b, b.closed), clear: !b.closed })), ...fillers(lit, k).map((mesh) => ({ mesh }))],
    free() { sheet.free(); if (own) for (const t of own.values()) t.dispose(); for (const m of mats.values()) M.drop(m); },
  };
}

// ---- print file and time
export async function ringProject(s) { const art = artOf(s); await ready(art); await loadParts(layoutOf(art)); setArms(layoutOf(art)); seat(art); setLine(art); return makeFile(art, false); }
// grams of each color that lies in the front, 0.6 mm deep (three layers), two dots per mm
function inkGrams(art) { const n = [0, 0, 0, 0]; for (const k of partList()) for (const c of labelsOf(art, k, 2).L) n[c]++; return n.map((v) => (v / 4) * 0.6 * 0.00124); }
export function artCost(s) {
  const art = artOf(s), key = JSON.stringify([art, OWN.length]); if (!costs.has(key)) { if (costs.size > 40) costs.clear();
    costs.set(key, inRing(s, () => { seat(art); setLine(art); const plain = estimate({ ...art, pattern: null, items: [] }), e = estimate(art); return { min: Math.max(0, Math.round((e.hours - plain.hours) * 60)), changes: e.changes, colors: usedInks(art).slice(1).map((i) => art.colors[i]), g: inkGrams(art).filter((g, i) => i && usedInks(art).includes(i)) }; })); }
  return costs.get(key);
}

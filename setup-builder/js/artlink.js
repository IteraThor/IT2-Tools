// The designs of ring and heads in the address: what the studios keep about them, small, and checked when it comes back. An address can come
// from anybody, so only what is known gets through, numbers as numbers and colors as colors.
import { deflateSync, inflateSync, strFromU8, strToU8 } from "../../ring-studio/vendor/fflate.module.js";
import { PATTERNS } from "../../ring-studio/js/patterns.js";


const hex = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c.toUpperCase() : null), num = (x, a, b) => (Number.isFinite(x) ? Math.min(b, Math.max(a, Math.round(x * 1000) / 1000)) : undefined), whole = (x, a, b) => (Number.isInteger(x) && x >= a && x <= b ? x : undefined);
const text = (t) => (typeof t === "string" ? t.slice(0, 60) : ""), yes = (x) => (x === true ? true : undefined), font = (f) => (typeof f === "string" && f ? f.slice(0, 48).replace(/["\\;{}<>]/g, "") : undefined), list = (l, n) => (Array.isArray(l) ? l.slice(0, n) : []);
const tidy = (o) => { for (const k in o) if (o[k] === undefined) delete o[k]; return o; };
const word = (i, n) => i && typeof i === "object" && tidy({
  id: whole(i.id, 1, 1e6) ?? 5000 + n, type: "text", text: text(i.text), font: font(i.font) || "Righteous", u: num(i.u, 0, 4000) ?? 0, v: num(i.v, 0, 40) ?? 19, size: num(i.size, 3, 60) ?? 9, lit: num(i.lit, 3, 12), rot: num(i.rot, -7, 7) ?? 0, color: whole(i.color, 0, 3) ?? 1,
  repeat: whole(i.repeat, 1, 12), hour: whole(i.hour, 0, 11), clock: whole(i.clock, 0, 11), at: whole(i.at, 0, 11), slot: whole(i.slot, 0, 11), off: num(i.off, -20, 20), open: num(i.open, 0, 10), mine: yes(i.mine), free: yes(i.free), sized: yes(i.sized), inked: yes(i.inked),
  home: i.home && typeof i.home === "object" ? tidy({ u: num(i.home.u, 0, 4000) ?? 0, at: whole(i.home.at, 0, 11) }) : undefined,
});
// only what belongs to the design; the ring, its color and its light come from the setup
export function clean(a) {
  if (!a || typeof a !== "object") return null; const c = list(a.colors, 4).map(hex), p = a.pattern, known = p && PATTERNS.some((q) => q.id === p.id), P = a.plan && typeof a.plan === "object" && /^(one|two|around|repeat|own)$/.test(a.plan.id) ? a.plan : null;
  if (c.length !== 4 || c.includes(null)) return null;
  return tidy({
    colors: c, own: a.own === true, fixed: true, pattern: known ? { id: p.id, size: num(p.size, 0.6, 1.8) ?? 1, seed: whole(p.seed, 0, 1e7) ?? 4 } : null, items: list(a.items, 24).map(word).filter(Boolean),
    font: font(a.font), clear: typeof a.clear === "boolean" ? a.clear : undefined, line: yes(a.line), lit: yes(a.lit), front: a.front === false ? false : undefined, side: a.side === false && a.front !== false ? false : undefined, gone: a.gone ? list(a.gone, 12).filter((h) => whole(h, 0, 11) !== undefined) : undefined,
    plan: P ? tidy({ id: P.id, texts: list(P.texts, 12).map(text), at: P.id === "own" ? list(P.at, 12).map((q) => ({ h: whole(q?.h, 0, 11) ?? 0, forced: q?.forced === true })) : undefined, spare: P.spare ? list(P.spare, 12).map(text) : undefined }) : undefined,
  });
}
// the heads, item by item. Pictures go by their name only, they stay in the browser they were brought to
const one = (x, l, d) => (l.includes(x) ? x : d);
export function cleanLogo(a) {
  const items = list(a?.items, 8).map((i, n) => i && typeof i === "object" && ["text", "picture", "shape"].includes(i.type) && (i.type !== "picture" || /^p\d{1,20}$/.test(i.pic)) && {
    type: i.type, text: text(i.text).slice(0, 24), font: font(i.font) || "Righteous", space: num(i.space, -10, 60) ?? 0, pic: i.type === "picture" ? i.pic : "", name: text(i.name).slice(0, 40), take: one(i.take, ["shape", "dark", "light"], "shape"), limit: num(i.limit, 0.05, 0.95) ?? 0.5,
    shape: one(i.shape, ["box", "circle", "hexagon", "shield", "star", "line"], "box"), ratio: num(i.ratio, 0.05, 20) ?? 1.6, line: num(i.line, 0.6, 4) ?? 1.2, filled: i.filled === true, mirror: i.mirror === true, mm: num(i.mm, 3, 36) ?? 14, turn: num(i.turn, -180, 180) ?? 0, x: num(i.x, -40, 40) ?? 0, y: num(i.y, -40, 40) ?? 0, depth: num(i.depth, 0.2, 1) ?? 0.6, id: n + 1,
  }).filter(Boolean);
  return items.length ? { items } : null;
}
export const pack = (a) => btoa(String.fromCharCode(...deflateSync(strToU8(JSON.stringify(a)), { level: 9 }))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export function unpack(s, clean) {
  try { const b = Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)); return clean(JSON.parse(strFromU8(inflateSync(b, { out: new Uint8Array(60000) })).replace(/\0+$/, ""))); } catch { return null; }
}

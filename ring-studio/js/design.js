// What a design makes of a ring: where its words stand, which colors it brings, and what becomes of it on another ring. No page in
// here, so that the Setup Builder can use it too. `a` is always the whole art, see js/main.js for what is in it.

import { LEN, BAND, within, way, layoutOf, hourAt, hasHour, onJoint, line } from "./ring.js";
import { fitWord, fitSeams } from "./fit.js";
import { seatsFor, makeRoom, isHidden, placesFor, repeatFor } from "./seats.js";
import { copiesOf } from "./art.js";
import { PATTERNS, PALETTES } from "./patterns.js";

export const design = (id) => PATTERNS.find((p) => p.id === id);
export const wrapU = (d) => ((((d + LEN / 2) % LEN) + LEN) % LEN) - LEN / 2;
// The light of the WLED ring: where it comes out. One of the two stays on, without any light it would be the normal ring.
export const frontOn = (a) => a.front !== false, sideOn = (a) => a.side !== false;
export const fits = (p, a) => !a.wled || (!!p.wled && (!p.wled.full || !frontOn(a))); // can the ring have this design?

// ---- colors
export const lum = (h) => [1, 3, 5].reduce((s, i, k) => s + (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2 * [0.2126, 0.7152, 0.0722][k], 0);
export const contrast = (a, b) => { const x = lum(a) + 0.05, y = lum(b) + 0.05; return Math.max(x, y) / Math.min(x, y); };
// the ink that stands out best from everything else
export const bestInk = (a) => (a.wled ? [1, 2] : [1, 2, 3]).map((i) => [i, contrast(a.colors[0], a.colors[i])]).sort((a, b) => b[1] - a[1])[0][0];
// fixed = the color of the ring comes from the setup (Setup Builder) and a design does not change it. Inks that cannot be told from it
// turn black or white.
export const onBase = (a, colors) => {
  if (!a.fixed) return [...colors];
  const base = a.colors[0];
  return [base, ...colors.slice(1).map((c) => (contrast(c, base) > 1.25 ? c : lum(base) > 0.18 ? "#151515" : "#F8F8F6"))];
};
const inksOf = (a, d) => (a.own || !d ? a.colors : onBase(a, (a.wled && d.wled?.colors) || d.colors));

// ---- words
// Words that belong to an hour (hour = from the design, at = added with +) stand on it; clock = where that hour of the
// design is with these arms (see seats.js). Where there is a joint, fit.js puts it between two letters.
export const clockOf = (it, a) => it.clock ?? seatsFor(layoutOf(a), [it.hour])(it.hour).clock;
const spotOf = (it, a) => hourAt(it.hour === undefined ? it.at : clockOf(it, a));
export const setLine = (a) => { line.front = a.front !== false; line.lit = !!(a.wled && a.lit); line.through = !!(a.wled && a.line && line.front && !a.lit); };
// puts them there; true when something moved
export const seat = (a) => { setLine(a); return within(layoutOf(a), () => seatNow(a)); };
function seatNow(a) {
  let moved = false;
  for (const it of a.items) {
    if (it.type !== "text" || (it.hour ?? it.at) === undefined) continue;
    const u = spotOf(it, a), { off, open } = way.wled ? fitSeams(it, u) : onJoint(u) ? fitWord(it) : { off: 0, open: 0 };
    if (Math.abs(u - it.u) + Math.abs(off - (it.off || 0)) + Math.abs(open - (it.open || 0)) > 0.01) Object.assign(it, { u, off, open }), (moved = true);
  }
  return moved;
}
// The art with another design on it. A design brings words for some hours of the clock; words the person
// wrote stay at their hour in the look of the new design, and words that were moved stay as they are.
export const dressed = (a, id, pattern) => within(layoutOf(a), () => dressedNow(a, id, pattern));
function dressedNow(a, id, pattern = { id, size: 1, seed: 4 }) {
  const d = design(id);
  if (a.plan) return { ...a, colors: inksOf(a, d), pattern: d ? pattern : null, items: planned(a, d) };
  const loose = a.items.filter((i) => i.hour === undefined).map((i) => ({ ...i })), mine = a.items.filter((i) => i.mine && i.hour !== undefined), gone = a.gone || [];
  const far = (u) => loose.every((k) => copiesOf(k).every((q) => Math.abs(wrapU(q.u - u)) > 45));
  seat({ ...a, items: loose });
  const look = d?.words || [], main = look[0], spec = [...look], has = new Set(look.map((w) => w[2]));
  for (const m of mine) if (!has.has(m.hour)) spec.push(main ? [m.text, main[1], m.hour, main[3], main[4]] : [m.text, m.font, m.hour, m.size, m.color]);
  const seatOf = seatsFor(layoutOf(a), spec.map((w) => w[2])), words = [], taken = new Set(), first = (w) => (mine.some((m) => m.hour === w[2]) ? 0 : 1);
  for (const [text, font, hour, size, color] of spec.sort((x, y) => first(x) - first(y))) {
    const own = mine.find((m) => m.hour === hour), { clock, repeat } = seatOf(hour);
    if (gone.includes(hour) || taken.has(clock)) continue;
    const it = { id: 1000 + hour, type: "text", text: own?.text ?? text, font: a.font || font, u: 0, v: BAND / 2, size, rot: 0, color, repeat, hour, clock, mine: !!own, ...(own?.lit && { lit: own.lit }) };
    seat({ ...a, items: [it] });
    if (!copiesOf(it).every((q) => far(q.u)) || (way.shape && !own && isHidden(it))) continue;
    taken.add(clock);
    words.push(it);
  }
  return { ...a, colors: inksOf(a, d), pattern: d ? pattern : null, items: [...words, ...loose] };
}
// The words of an arrangement, in the look of the design. Only what the person changed by hand stays as it is.
export function planned(a, d) {
  const { id, texts } = a.plan, look = d?.words[0], had = (n) => a.items.find((i) => i.slot === n);
  const word = (n) => {
    const was = had(n), like = was || a.items.find((i) => i.slot !== undefined), text = texts[n] || "", font = a.font || look?.[1] || was?.font || "Righteous";
    if (was?.free) return { ...was, text, font };
    let fresh = 2000 + n;
    while (a.items.some((i) => i.id === fresh)) fresh += 20;
    return { id: was?.id ?? fresh, type: "text", slot: n, text, font, u: 0, v: BAND / 2, size: (like?.sized ? like.size : look?.[3]) ?? like?.size ?? 9, rot: was?.sized ? was.rot || 0 : 0, color: Math.min(a.wled ? 2 : 3, (like?.inked ? like.color : look?.[4]) ?? like?.color ?? bestInk(a)), ...(like?.sized && { sized: true }), ...(like?.lit && { lit: like.lit }), ...(like?.inked && { inked: true }) }; // a new word looks like the others
  };
  const items = spotsOf(a, id).map((spot, n) => (texts[n]?.trim() ? (had(n)?.free ? word(n) : { ...word(n), ...(id === "repeat" ? repeatFor(word(n)) : spot) }) : null)).filter(Boolean);
  seat({ ...a, items });
  return items;
}
// Places the person picked: { h, forced }. With another ring an arm may be there: then the nearest free hour, unless the
// person wanted it behind an arm (forced).
export const behind = (h) => isHidden({ type: "text", text: "IT2", font: "Righteous", u: hourAt(h), v: BAND / 2, size: 9 });
function ownSpots(list) {
  const taken = new Set();
  return list.map(({ h, forced }) => {
    const at = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6].map((d) => (h + d + 12) % 12).find((k) => hasHour(k) && !taken.has(k) && (forced || !behind(k))) ?? h;
    taken.add(at);
    return { at, repeat: 1 };
  });
}
// its places with this ring: hour and number of copies for each text
export const spotsOf = (a, id) => within(layoutOf(a), () => (id === "own" ? ownSpots(a.plan?.at || []) : id === "repeat" ? [repeatFor(a.items.find((i) => i.slot === 0 && i.text.trim()) || { type: "text", text: "IT2 2027", font: "Righteous", u: 0, v: BAND / 2, size: 9 })] : placesFor(layoutOf(a), id)));

// ---- another ring
const rooms = (next, old, again) => again(makeRoom(next, old, next.plan ? [] : again({ ...next, items: next.items.filter((i) => i.hour !== undefined) }).items));
// normal or WLED
export function withKind(art, on) {
  if (!!art.wled === on) return art;
  const id = art.pattern?.id ?? null;
  let next = { ...art }, pattern = art.pattern, inks;
  if (on) {
    if (id && !fits(design(id), { ...art, wled: true })) { pattern = { id: "shift", size: 1, seed: 4 }; next.wide = { pattern: art.pattern }; }
    // with colors of their own the main color of the design stays the main color
    else if (art.own && design(id)?.wled.swap) next.colors = [0, 3, 2, 1].map((i) => art.colors[i]);
    inks = [0, 1, 2, 2];               // a word in the third color takes the second
    Object.assign(next, { wled: true, back: { pattern: art.pattern, colors: art.colors } });
  } else {
    const { back, now } = art;
    delete next.wled; delete next.back; delete next.now; delete next.wide;
    if (back) {
      if (id === now.id) pattern = back.pattern;
      if (JSON.stringify(art.colors) === now.colors) next.colors = back.colors;
      if (back.shape && !art.shape && art.place === now.place) Object.assign(next, { shape: back.shape, place: back.place }); // from the days when the WLED ring was always round
    }
  }
  next.items = next.items.map((i) => ({ ...i, color: inks?.[i.color] ?? i.color }));
  setLine(next);
  const own = next.colors;
  next = rooms(next, art, (a) => dressed(a, pattern?.id ?? null, pattern));
  if (!on && !next.own) next.colors = own;
  if (on) next.now = { id: next.pattern?.id ?? null, colors: JSON.stringify(next.colors) };
  return next;
}
// other arms or another shape
export function withRing(art, arms, place, shape) {
  const next = { ...art, arms, place, shape };
  return { ...rooms(next, art, (a) => dressed(a, art.pattern?.id ?? null, art.pattern)), colors: art.colors };
}
// the first design on a ring nobody has designed yet
export const firstArt = (ring) => dressed({ arms: 3, colors: [...PALETTES[0]], own: false, pattern: null, items: [], ...ring }, "shift");

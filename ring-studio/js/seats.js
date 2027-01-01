// Where the words of a design go when the camera arms stand somewhere else. Designs are made for arms at 1, 5 and
// 9 o'clock, with words at full hours: 12 and 6 for the big ones, 2, 4, 8 and 10 for small ones.

import { ARMS, LEN, ROUND, within, layoutOf, sceneOf, blocked, hourAt, clockAt, hasHour, way } from "./ring.js";
import { boxOf, copiesOf } from "./art.js";
import { beside } from "./layout.js";

const wrap = (u) => u - LEN * Math.round(u / LEN);

// hours: all hours the design has words for. Gives hour -> { clock, repeat }
export function seatsFor(layout, hours) {
  layout = sceneOf(layout);          // normal and WLED ring: the same places
  const open = /-(open|wide)$/.test(layout), twice = { clock: 3, repeat: 2 }; // twice: at 3 and 9 o'clock
  if (layout[0] === "4") return (h) => ((open && h === 0) || (/below$/.test(layout) && h === 6) ? twice : { clock: { 2: 3, 4: 3, 8: 9, 10: 9 }[h] ?? h, repeat: 1 }); // between the arms: 12, 3, 6, 9
  // nothing at the top and an arm at the bottom: the two big words go to the sides, the small ones below them
  if (open) return (h) => (h === 0 ? (hours.includes(6) ? { clock: 9, repeat: 1 } : twice) : { clock: { 2: 4, 4: 5, 6: 3, 8: 7, 10: 8 }[h] ?? h, repeat: 1 });
  // nothing at the bottom and an arm at the top: the same, with the small words above
  if (/^3-top-.*below$/.test(layout)) return (h) => (h === 0 ? (hours.includes(6) ? { clock: 9, repeat: 1 } : twice) : { clock: { 2: 1, 4: 2, 6: 3, 8: 10, 10: 11 }[h] ?? h, repeat: 1 });
  if (!/^3-(bottom|top)/.test(layout)) return (h) => ({ clock: h, repeat: 1 });      // flipped: nothing is in the way
  const top = layout.startsWith("3-top");
  // a design with words only at 12, 4 and 8 fits between the arms as it is, or turned upside down
  if (hours.every((h) => h % 4 === 0)) return (h) => ({ clock: top ? (18 - h) % 12 : h, repeat: 1 });
  // the word that would be behind the upright arm shows twice; small words go right beside the arms
  const hidden = top ? 0 : 6;
  return (h) => (h === hidden ? twice : { clock: beside(layout, h), repeat: 1 });
}

// is some copy of this word behind an arm, in a corner or at the opening?
export const isHidden = (it) => { const w = boxOf(it).w / 2; return copiesOf({ ...it, off: 0 }).some((q) => blocked().some(([m, l]) => Math.abs(wrap(q.u - m)) < w + l)); };

// Where the words of an arrangement go (see PLANS in js/main.js): hour and number of copies, one for each text. Left and
// right alike, between the arms. "Repeat" is repeatFor.
export function placesFor(layout, id) {
  const s = sceneOf(layout), four = s[0] === "4", open = /-(open|wide)$/.test(s), below = /below$/.test(s);
  const seat = (h, hours) => { const { clock, repeat } = seatsFor(s, hours)(h); return { at: clock, repeat }; };
  if (id === "one") return [seat(0, open || below ? [0] : [0, 6])];
  if (id === "two") return [seat(0, [0, 6]), seat(6, [0, 6])];
  const around = four ? (open ? [9, 3, 6] : below ? [0, 9, 3] : [0, 6, 9, 3]) : open ? [9, 3, 7, 5] : below ? [9, 3, 11, 1] : s === "3-top" ? [6, 10, 2] : [0, 8, 4];
  return around.map((at) => ({ at, repeat: 1 }));
}
// One word as often as it fits evenly, with no copy behind an arm. For the ring that is set.
export function repeatFor(it) {
  const four = way.legs.length === 4, w = boxOf(it).w;
  const [repeat, at] = [[6, 0], [6, 1], [4, 0], [3, 0], [3, 2], [2, 3], [2, 0], [1, 0]].find(([n, h]) => {
    if (four && n % 3 === 0) return false; // not the same distance to every arm
    const t = { ...it, rot: 0, off: 0, repeat: n, u: hourAt(h) };
    return hasHour(h) && copiesOf(t).length === n && (n === 1 || w + 12 < LEN / n) && !isHidden(t);
  }) || [1, hasHour(0) ? 0 : 6];
  return { at, repeat };
}

// The words for another ring. Those the person placed stay at their place on the clock, unless an arm (or a corner, or
// the opening) is there now: then they go to the nearest free place, if possible away from other words. `home`
// remembers the old one, so changing back brings them back.
export function makeRoom(a, before, others) {
  const loose = a.items.filter((i) => i.hour === undefined), rest = a.items.filter((i) => i.hour !== undefined), out = [];
  const clocks = within(layoutOf(before), () => loose.map((i) => (i.home ? (i.home.u * 12) / ROUND : clockAt(i.u))));
  within(layoutOf(a), () => loose.forEach((old, n) => {
    const { home, ...it } = old, from = home || { u: (clocks[n] * ROUND) / 12, at: it.at };
    if (from.at === undefined) delete it.at; else it.at = from.at;
    it.u = hourAt(it.at ?? clocks[n]);
    if (isHidden(it) || (it.at !== undefined && !hasHour(it.at))) {
      const w = boxOf(it).w / 2, busy = [...others, ...out].flatMap((o) => copiesOf(o).map((q) => [q.u, boxOf(o).w / 2 + 3]));
      const onWord = (t) => copiesOf({ ...t, off: 0 }).some((q) => busy.some(([u, half]) => Math.abs(wrap(q.u - u)) < w + half));
      const tries = [];
      if (it.at !== undefined) for (const d of [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) { const at = (it.at + d + 12) % 12; if (hasHour(at)) tries.push({ ...it, at, u: hourAt(at) }); }
      else for (let d = 1; d < LEN / 2; d++) for (const s of [1, -1]) tries.push({ ...it, u: (it.u + s * d + LEN) % LEN });
      const free = tries.filter((t) => !isHidden(t)), best = free.find((t) => !onWord(t)) || free[0];
      if (best) { Object.assign(it, best); it.home = from; }
    }
    out.push(it);
  }));
  return { ...a, items: [...rest, ...out] };
}

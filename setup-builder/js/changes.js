// From one setup to the next, calmly: what goes slides off the way it really comes off and fades, what comes slides in the same way.
// Ring parts close and open like an iris, because that way is free: in front of them stand the heads of the arms.
import { Timeline, HOME, GONE, at, into, out, soft } from "./motion.js";

const turnBetween = (a, b) => { const d = (((b - a) % 360) + 540) % 360 - 180; return (d * Math.PI) / 180; };   // shortest way, clockwise
// which old arm becomes which new one: as little movement as possible
function pairs(old, now) {
  const used = new Set(), to = new Map(), all = [];
  if (old.length === now.length) { let best = null; for (let s = 0; s < now.length; s++) { const c = now.reduce((q, a, i) => q + Math.abs(turnBetween(old[(i + s) % old.length], a)), 0); if (!best || c < best[0] - 1e-6) best = [c, s]; } now.forEach((_, i) => to.set(i, (i + best[1]) % old.length)); return to; }
  now.forEach((a, i) => old.forEach((b, j) => all.push([Math.abs(turnBetween(a, b)), i, j]))); all.sort((p, q) => p[0] - q[0]);
  for (const [, i, j] of all) if (!to.has(i) && !used.has(j)) { to.set(i, j); used.add(j); } return to;
}
const IRIS = (i) => at(-i.out[0] * 105, -i.out[1] * 105, 46, null, 0), FAR_HEAD = at(-34, 150, 0, [0, 0, 0.42], 0), OVER = at(-9, 52, 0, [0, 0, 0.3]), HOOKED = at(0, 0, 0, [0, 0, 0.1]);

// lamp: item whose value is the light of the ring. Returns the timeline; old parts that stay the same are hidden at once.
export function change(old, now, lamp) {
  const T = new Timeline(), a = old.s, b = now.s, O = (id) => old.items.get(id), N = (id) => now.items.get(id), match = pairs(old.angles, now.angles), round = (s) => s.light + s.shape + s.cams + s.shroud;
  const sameRing = round(a) === round(b), heads = a.size !== b.size || a.kind !== b.kind, mount = a.mount !== b.mount, moved = now.angles.some((d, i) => match.has(i) && Math.abs(turnBetween(old.angles[match.get(i)], d)) > 1e-3);
  const dark = !sameRing || moved, play = new Set();   // play: old items with something to do
  const leave = (i, t, d, to, more) => { if (!i) return; for (let p = i; p; p = p.parent?.kids ? p.parent : null) play.add(p); T.move(i, t, d, to, { ease: into, ...more }); };
  if (dark) T.move(lamp, 0, 0.35, at(0, 0, 0, null, 1, { v: 0 }), { from: at(0, 0, 0, null, 1, { v: 1 }) });
  let t = dark ? 0.25 : 0.05;

  // ring out
  if (!sameRing) {
    for (const i of old.items.values()) if (/^(part|front|sheet)$/.test(i.kind)) leave(i, t + 0.018 * i.n + (i.kind === "sheet" ? 0.3 : 0), 0.6, IRIS(i));
      else if (i.kind === "bought") leave(i, t, 0.6, at(0, 0, 60, null, 0)); else if (/^strip/.test(i.kind) || i.kind === "power") leave(i, t, 0.25, GONE);
      else if (/^m4-ring/.test(i.kind)) leave(i, t, 0.45, at(16, 0, 0, null, 0, { a: 12 })); else if (/^corona/.test(i.kind)) leave(i, t + 0.1, 0.5, at(48, 8, 0, null, 0));
    t += 0.62;
  }
  // arms go round, come and go
  let arms = 0;
  now.angles.forEach((deg, i) => {
    if (!match.has(i)) { T.move(N(`arm:${i}`), t, 0.9, HOME, { from: at(Math.sin((deg * Math.PI) / 180) * 170, Math.cos((deg * Math.PI) / 180) * 170, 30, null, 0), ease: out }); arms = 0.9; return; }
    const by = turnBetween(old.angles[match.get(i)], deg); if (Math.abs(by) > 1e-3) { T.move(N(`arm:${i}`), t, 1.2, HOME, { from: at(0, 0, 0, null, 1, { a: -by }) }); arms = 1.2; }
  });
  old.angles.forEach((deg, j) => { if (![...match.values()].includes(j)) { leave(O(`arm:${j}`), t, 0.7, at(Math.sin((deg * Math.PI) / 180) * 170, Math.cos((deg * Math.PI) / 180) * 170, 30, null, 0)); arms = Math.max(arms, 0.7); } });
  if (sameRing && moved) T.move(N("ring"), t, 1.2, HOME, { from: at(0, 0, 0, null, 1, { a: -turnBetween(old.angles[match.get(0)], now.angles[0]) }) });

  // heads off, new ones on
  if (heads) {
    now.angles.forEach((_, i) => {
      const s = t + 0.13 * i, o = match.get(i), same = a.size === b.size;
      for (const j of [0, 1]) { const q = N(`m4-head-${j}:${i}`); T.move(q, s, 0.45, at(15, 0, 0, null, 1, { a: 24 })).move(q, s + 0.45, 0.25, at(38, -8, j ? -10 : 10, null, 0, { a: 26 })).move(q, s + 2.0, 0.3, at(15, 0, 0, null, 1, { a: 24 })).move(q, s + 2.3, 0.5, HOME); }
      if (same) {
        const h = N(`head:${i}`); T.move(h, s + 0.5, 0.25, HOOKED).move(h, s + 0.75, 0.5, OVER, { bow: [2, 0, 0] }).move(h, s + 1.55, 0.45, HOOKED, { bow: [2, 0, 0] }).move(h, s + 2.0, 0.2, HOME);
        for (const q of ["insert-head-0", "insert-head-1", "insert-leg-0", "insert-leg-1"]) { if (O(`${q}:${o}`)) { leave(O(`${q}:${o}`), s + 0.95, 0.4, at(14, 0, 0, null, 0)); if (/head/.test(q)) { O(`head:${o}`).meshes.forEach((m) => (m.layers.mask = 0)); } } if (N(`${q}:${i}`)) T.move(N(`${q}:${i}`), s + 1.1, 0.4, HOME, { from: at(14, 0, 0, null, 0) }); }
      } else {
        const g = O(`head:${o}`), h = N(`head:${i}`); leave(g, s + 0.5, 0.22, HOOKED, { ease: soft }); leave(g, s + 0.72, 0.36, OVER, { bow: [2, 0, 0] }); leave(g, s + 1.08, 0.42, FAR_HEAD, { ease: out });
        T.move(h, s + 0.98, 0.62, OVER, { from: FAR_HEAD, ease: out }).move(h, s + 1.6, 0.36, HOOKED, { bow: [2, 0, 0] }).move(h, s + 1.96, 0.22, HOME);
      }
    });
    t += 0.13 * (now.angles.length - 1) + 2.8;
  }
  // board off, mount, board on; the wall steps back for the baseplate
  if (mount) {
    const B = N("board"), Q = O("board"), new_ = b.mount === "rotating"; T.move(B, t, 0.6, at(0, 12, 150)).move(B, t + 1.25, 0.6, HOME);
    for (const k of ["mount-cradle:", "mount-hook:", "bracket:"]) { const id = k.slice(0, -1); if (O(id)) leave(O(id), t + 0.55, 0.4, at(0, 0, 40, null, 0)); if (N(id)) T.move(N(id), t + 0.75, 0.45, HOME, { from: at(0, 0, 60, null, 0), ease: out }); }
    for (const i of old.items.values()) if (i.kind === "mount-screw") leave(i, t + 0.5, 0.35, at(0, 0, 40, null, 0)); else if (i.kind === "mount-disc" || i.kind === "wood") play.delete(i);
    for (const i of now.items.values()) if (i.kind === "mount-screw") T.move(i, t + 0.95, 0.4, HOME, { from: at(0, 0, 60, null, 0, { a: 18 }), ease: out });
    t += 1.9;
  }
  if (a.wall !== b.wall) {
    const back = b.wall === "plate" ? 24 : -24; T.move(N("wall"), t, 0.8, HOME, { from: at(0, 0, back) }); for (const k of ["plate"]) { if (N(k)) T.move(N(k), t + 0.35, 0.8, HOME, { from: GONE }); leave(O(k), t, 0.5, GONE); }
    t += 1.15;
  }
  // new ring: shroud first, then the parts, strips, screws
  if (!sameRing) {
    let r = t + Math.max(0.1, arms * 0.6);
    for (const i of now.angles.keys()) { const f = N(`shoe-front:${i}`); if (a.shroud !== b.shroud) { leave(O(`shoe-front:${match.get(i)}`), r - 0.3, 0.35, at(26, 6, 0, [0, 0, 0.3], 0)); T.move(f, r, 0.5, HOME, { from: at(26, 6, 0, [0, 0, 0.3], 0), ease: out }); } for (const k of ["corona-bottom", "corona-top"]) T.move(N(`${k}:${i}`), k === "corona-top" ? r + 0.7 : r, 0.6, HOME, { from: k === "corona-top" ? at(26, 30, 0, [0, 0, -0.35], 0) : at(48, 0, 0, null, 0), ease: out }); }
    if (b.shroud) { for (const i of now.items.values()) if (i.kind === "sheet") T.move(i, r + 0.02 * i.n, 0.5, at(0, 0, 46), { from: { ...IRIS(i), p: [-i.out[0] * 105, -i.out[1] * 105, 62] }, ease: out }).move(i, r + 0.52 + 0.02 * i.n, 0.4, HOME); r += 0.75; }
    for (const i of now.items.values()) if (i.kind === "part") T.move(i, r + 0.022 * i.n, 0.75, HOME, { from: IRIS(i), ease: soft }); else if (i.kind === "front") T.move(i, r + 0.3 + 0.022 * i.n, 0.8, HOME, { from: IRIS(i), ease: soft }); else if (i.kind === "bought") T.move(i, r, 0.8, HOME, { from: at(0, 0, 60, null, 0), ease: out }); else if (/^strip/.test(i.kind) || i.kind === "power") T.move(i, r + 0.75, 0.35, HOME, { from: GONE });
    r += b.light === "wled" ? 1.3 : 0.95;
    for (const i of now.items.values()) if (/^m4-ring/.test(i.kind)) T.move(i, r - 0.3, 0.25, at(14, 0, 0, null, 1, { a: 20 }), { from: at(30, 0, 0, null, 0, { a: 22 }) }).move(i, r - 0.05, 0.4, HOME);
    t = r + 0.3;
  } else t += moved ? 1.15 : arms * 0.9;
  if (dark) T.move(lamp, t, 0.7, at(0, 0, 0, null, 1, { v: 1 }));
  T.length = Math.max(T.length, t);
  for (const [i, l] of T.tracks) for (const m of l) if (/^(part|front|sheet|lid|corona-top|shoe-front|board)$/.test(i.kind) && m.to === HOME && now.items.get(i.id) === i && i.n % 3 === 0) T.sound(m.t + m.d - 0.05, "click", 0.4); else if (/^m4-/.test(i.kind) && i.n === 0 && /0$/.test(i.kind) && m.d > 0.35) T.sound(m.t, "turn", 0.6);
  // old parts that have nothing to do go at once: the new ones stand in the same place
  for (const i of old.items.values()) { const busy = play.has(i) || [...T.tracks.keys()].some((k) => { for (let p = i.parent; p?.kids; p = p.parent) if (p === k && old.items.get(k.id) === k) return true; return false; }); if (!busy) { i.now.f = 0; i.dirty = true; } else if (play.has(i) && !T.tracks.has(i)) { i.meshes.forEach((m) => (m.layers.mask = 0)); } }
  return T;
}

import { roundLine } from "./wled.js";

// Shape of the ring's front, measured on the print file (mm).
//
// Two ways to say where a point is:
//   part    as printed: ring axis at x = y = 0, middle of the part at +y, front face at z = 0 facing down
//   strip   the front rolled out flat: u = clockwise along the ring from 12 o'clock (along the middle of the flat front),
//           v = across the front from the inner to the outer edge, following the curves
//
// Besides the round ring there are three for low ceilings, all with an arm pointing at the 3 or with four arms: a flat
// top, an open one, and an extra wide open one that ends beside the arms. "below" and "widebelow" are the two open ones
// upside down, with an arm at the 20 or four. The WLED ring comes in all of them too. On those the strip follows the real way of the ring: along the straight top and round its
// corners, or from one end of the opening to the other; with the opening at the bottom u starts at 6 o'clock. LEN is its length.
export const R0 = 353.725;          // middle of the flat front
export const ROUND = 2 * Math.PI * R0; // once around the round ring, 2222.5 mm
export let LEN = ROUND;
export const PARTS = 12;             // places for parts, one for every hour; not all are used by the open and flat rings
export const PART_LEN = ROUND / PARTS;
const CR = 14, CZ = 9.9;            // both edges: 14 mm curve that ends 9.9 mm above the bed
export const FLAT_IN = 345.45;
const FLAT_OUT = 362.0, IN_C = FLAT_IN + 9.9, OUT_C = FLAT_OUT - 9.9;
export const CURVE = (CR * Math.PI) / 4;
export const FLAT = FLAT_OUT - FLAT_IN;
export const BAND = FLAT + 2 * CURVE; // 38.5 mm
export const FLAT_V0 = CURVE, FLAT_V1 = CURVE + FLAT;
export const DEPTH = 27.45;         // front to back
// The WLED ring: a clear line in the front, and front halves that stand a quarter of a part further round than the arms.
export const LINE_IN = 358.6, LINE_OUT = 361.6;
const SHIFT = 7.5;                   // degrees
export const line = { through: false, front: true, lit: false }; // does the light line run on behind the words? Else it is closed there. lit: backlit text, see lit.js
const RAD = Math.PI / 180, WALL = 366.1, TIP = WALL - R0; // TIP: radius of the round end of an open ring

// Camera arms, the layouts: which parts carry one, and how far the ring is turned (in parts). Three arms have one that
// points straight at the 11, 6, 3 or 20 of the board; four stand as an X, for that the ring turns by half a part and a
// joint sits at 12 o'clock. The names are also those of the traced rooms, model/scene-NAME.
export const ARMS = {
  "3": { legs: [1, 5, 9], turn: 0 }, "3-flipped": { legs: [3, 7, 11], turn: 0 }, "3-bottom": { legs: [2, 6, 10], turn: 0 }, "3-top": { legs: [0, 4, 8], turn: 0 },
  "4": { legs: [1, 4, 7, 10], turn: 0.5 },
};
export const SHAPES = ["flat", "open", "wide"];
for (const base of ["3-bottom", "4"]) for (const shape of SHAPES) ARMS[`${base}-${shape}`] = { ...ARMS[base], shape };
for (const base of ["3-top", "4"]) for (const shape of ["below", "widebelow"]) ARMS[`${base}-${shape}`] = { ...ARMS[base], shape };
for (const n of Object.keys(ARMS)) ARMS[`${n}-wled`] = { ...ARMS[n], wled: true };
export const sceneOf = (n) => n.replace(/-wled$/, ""); // the room around it is the same
export const layoutOf = (art) => {
  const base = art.arms === 4 ? "4" : ARMS[`3-${art.place}`] ? `3-${art.place}` : "3";
  return (ARMS[`${base}-${art.shape}`] ? `${base}-${art.shape}` : base) + (art.wled ? "-wled" : "");
};

// --- the way of a ring
const BESIDE = 0.5881;               // degrees: a part's middle lies so far beside the place it is made for (tools/make_special.py)
const wide = (a) => a - 3.13;        // the extra wide ring ends beside the arm: middle of its round end, degrees from the top
function wayOf(name) {
  const { legs, turn, shape, wled } = ARMS[name], four = turn > 0, edge = four ? 30 : 45, off = wled ? SHIFT : shape ? BESIDE : 0, base = /below$/.test(shape) ? 180 : 0, ends = /^wide/.test(shape), w = { name, legs, turn, shape, wled, off, hour: wled ? 0 : off, base, parts: [] }; // hour: the same for the places of words; base: where the strip starts, degrees
  if (shape === "flat") {            // numbers of scripts/light ring/variants/variants_fusion.py
    const top = four ? 323.5 : 269.1, a = (edge - (four ? 0.39 : 0.32)) * RAD, rho = (top - WALL * Math.cos(a)) / (1 - Math.cos(a));
    Object.assign(w, { a, y: top - TIP, cx: (WALL - rho) * Math.sin(a), q: rho - TIP }); // straight at height y up to cx, then a corner of radius q round by a
    w.len = 2 * (w.cx + w.q * a + (Math.PI - a) * R0);
  } else if (shape) {
    w.tip = ends ? wide(four ? 45 : 60) : edge - 1.232;
    w.len = 2 * ((180 - w.tip) * RAD * R0 + TIP);
  } else w.len = ROUND;
  const u = (deg) => w.len / 2 + ((base ? (deg - base + 360) % 360 : deg) - 180) * RAD * R0;
  w.u = u;
  for (let k = 0; k < PARTS; k++) {
    const deg = (k + turn) * 30, from = (deg - base + 360) % 360, mid = Math.min(from, 360 - from), first = from < 180; // first: clockwise from the start of the strip
    let p = { kind: (wled ? "w" : "") + (legs.includes(k) ? "leg" : "plain"), mid: shape ? undefined : (k + turn + off / 30) * PART_LEN, a: u(deg + off) - PART_LEN / 2, b: u(deg + off) + PART_LEN / 2, place: deg + off, dir: wled ? deg + off : deg };
    if (wled && shape) p = frontOf(w, k, p, edge, (k + base / 30) % PARTS);
    else if (shape === "flat" && mid < edge + 1) {
      if (k !== (four ? (first ? 0 : 11) : first ? 1 : 11)) p = null;
      else p = { kind: `flat${four ? 4 : 3}${first ? "r" : "l"}`, a: first ? 0 : u(360 - edge + off), b: first ? u(edge + off) : w.len, place: 0, dir: first ? edge / 2 : -edge / 2 };
    } else if ((shape === "open" || shape === "below") && mid < edge + 1) {
      if ((k + base / 30) % PARTS !== (four ? (first ? 0 : 11) : first ? 1 : 11)) p = null;
      else p = { kind: first ? "endr" : "endl", a: first ? 0 : u(base + 360 - edge + off), b: first ? u(base + edge + off) : w.len, place: base + (first ? edge - 45 : 45 - edge), dir: base + (first ? edge : -edge) };
    } else if (ends) {
      if (mid < edge + 1 && !legs.includes(k)) p = null;
      else if (legs.includes(k) && mid < 90) p = { ...p, kind: first ? "wider" : "widel", ...(first ? { a: 0 } : { b: w.len }) };
    }
    w.parts.push(p);
  }
  // The back halves of the WLED ring stand like the parts of the normal one. place: how far the mesh is turned
  if (wled) w.backs = shape
    ? wayFor(name.replace("-wled", "")).parts.flatMap((p, k) => (p ? [{ ...p, k, kind: `b${p.kind}`, place: /^(flat|end)/.test(p.kind) ? p.place : (k + turn) * 30, dir: /^(flat|end)/.test(p.kind) ? p.dir : (k + turn) * 30 }] : []))
    : w.parts.map((p, k) => ({ ...p, k, kind: legs.includes(k) ? "bleg" : "bplain", place: (k + turn) * 30, dir: (k + turn) * 30 }));
  w.order = w.parts.flatMap((p, k) => (p ? [k] : [])).sort((a, b) => w.parts[a].a - w.parts[b].a); // along the strip
  return w;
}
// The front halves of the flat and open WLED rings. They stand a quarter of a part further round than the back halves, so the
// one with the left arm would reach above a flat top: there it is one piece with the corner or the end. The seams on the flat
// top are 90 mm right and 100 mm left of the middle (3 arms) or 45 mm left of it (4). j: number of the place from the start of the strip
const FLAT_SEAMS = { 3: [90, -100], 4: [-45] };
function frontOf({ u, shape, turn, base, len }, k, p, edge, j) {
  const four = turn > 0, right = four ? 0 : 1, end = base + edge + SHIFT, start = base + 360 - edge - 15 - SHIFT;
  if (shape === "flat") {
    const x = FLAT_SEAMS[four ? 4 : 3];
    if (k === right) return { ...p, kind: four ? "wflat4r" : "wflat3r", a: x[0], b: u(end), place: 0, dir: edge / 2 };
    if (k === 10) return { ...p, kind: four ? "wflat4l" : "wflat3l", a: u(start), b: len + x.at(-1), place: 0, dir: -edge / 2 - 15 };
    if (k === 0) return { ...p, kind: "wflat3m", a: x[1], b: x[0], place: 0, dir: 0 };
    return k === 11 ? null : p;
  }
  if (/^wide/.test(shape)) {         // the arms stand at the ends
    if (j === right + 1) return { ...p, kind: "wwider", a: 0, place: p.place - SHIFT, dir: p.place - SHIFT };
    if (j === 10) return { ...p, kind: "wwidel", b: len, place: p.place - SHIFT, dir: p.place - SHIFT };
    return j <= right || j === 11 ? null : p;
  }
  if (j === right) return { ...p, kind: "wendr", a: 0, b: u(end), place: base + edge - 45, dir: base + edge };
  if (j === 10) return { ...p, kind: "wendl", a: u(start), b: len, place: base + 45 - edge, dir: base - edge };
  return j < right || j === 11 ? null : p;
}
const ways = new Map(), wayFor = (n) => { if (!ways.has(n)) ways.set(n, wayOf(n)); return ways.get(n); };
export let arms = "3";
export let way = wayFor("3");
export const setArms = (n) => { arms = ARMS[n] ? n : "3"; way = wayFor(arms); LEN = way.len; };
// does something as if the ring had layout n
export function within(n, f) { const old = arms; setArms(n); try { return f(); } finally { setArms(old); } }

// parts of this ring, clockwise from the top as seen from the front
export const partList = () => way.parts.flatMap((p, k) => (p ? [k] : []));
export const kindOf = (k) => way.parts[k]?.kind;
export const isEnd = (k) => /^(end|wendr)/.test(kindOf(k) || "");
export const isLeg = (k) => ARMS[arms].legs.includes(k);
export const startOf = (k) => way.parts[k].a;
export const lenOf = (k) => way.parts[k].b - way.parts[k].a;
export const midOf = (k) => way.parts[k].mid ?? (way.parts[k].a + way.parts[k].b) / 2; // middle of part k, mm from 12 o'clock
export const placeOf = (k) => way.parts[k].place * RAD;            // how far its mesh is turned
export const outOf = (k) => { const a = way.parts[k].dir * RAD; return [Math.sin(a), Math.cos(a)]; }; // where it goes in the exploded view
export const armAt = (k) => way.u((k + ARMS[arms].turn) * 30);     // the arm itself
export function partAt(u) {
  if (!way.shape) return (((Math.round(u / PART_LEN - ARMS[arms].turn - way.off / 30) % PARTS) + PARTS) % PARTS);
  u = ((u % LEN) + LEN) % LEN;
  return way.order.find((k) => u < way.parts[k].b + 1e-6) ?? (way.parts[way.order[0]].a < 0 ? way.order[0] : way.order.at(-1)); // on a flat WLED ring a part lies across 12 o'clock
}
export const joints = () => partList().filter((k) => !(way.tip && way.parts[k].b === LEN)).map((k) => way.parts[k].b % LEN);
export const onJoint = (u) => joints().some((j) => Math.abs(((u - j + 1.5 * LEN) % LEN) - LEN / 2) < 0.5);

// How far out art goes, and words, and the middle of a word: up to the light line on the WLED ring, words across it where
// it is closed.
export const artTop = () => (!way.wled ? FLAT_V1 : line.front ? lineLow() : wordTop());
export const lineLow = () => FLAT_V0 + LINE_IN - FLAT_IN; // inner edge of the light line; the front half ends there, with or without light
export const wordTop = () => (!way.wled ? FLAT_V1 : line.through ? artTop() : FLAT_V0 + LINE_OUT - FLAT_IN);
export const wordMid = () => (way.wled && line.through ? (FLAT_V0 + artTop()) / 2 : BAND / 2);

// Hours of the clock and places on the strip. On the flat top the hours are spread evenly over its two parts.
export function hourAt(h) {
  h = ((h % 12) + 12) % 12;
  if (!way.shape) return (LEN * h) / 12;
  if (way.shape === "flat") {
    const e = ARMS[arms].turn ? 1 : 1.5, u = way.u(30 * e + way.hour), v = way.u(360 - 30 * e + way.hour);
    if (h < e) return (u * h) / e;
    if (h > 12 - e) return v + ((LEN - v) * (h - 12 + e)) / e;
  }
  return Math.min(LEN, Math.max(0, way.u(30 * h + way.hour)));
}
export function clockAt(u) {
  if (!way.shape) return (u * 12) / LEN;
  if (way.shape === "flat") {
    const e = ARMS[arms].turn ? 1 : 1.5, a = way.u(30 * e + way.hour), b = way.u(360 - 30 * e + way.hour);
    if (u < a) return (u * e) / a;
    if (u > b) return 12 - e + ((u - b) * e) / (LEN - b);
  }
  return (((u - LEN / 2) / R0 / RAD + 180 + way.base - way.hour) / 30 + 12) % 12;
}
// between 3 and 9 o'clock: words stand the other way round there
export function isLow(u) {
  const a = hourAt(3), b = hourAt(9);
  return way.base ? u > a + 0.01 || u < b - 0.01 : u > a + 0.01 && u < b - 0.01;
}
// copy i of n around the clock, for a word at u
export const later = (u, i, n) => (way.shape && i ? hourAt(clockAt(((u % LEN) + LEN) % LEN) + (i * 12) / n) : (((u + (i * LEN) / n) % LEN) + LEN) % LEN);
// what words have to stay clear of: arms, tight corners, the opening. [middle, half the length]
export const HALF_ARM = 25;          // half of what an arm hides, in mm along the ring; estimated from the scene
export const blocked = () => [
  ...ARMS[arms].legs.map((k) => [armAt(k), HALF_ARM]),
  ...(way.shape === "flat" ? [1, -1].map((s) => [(LEN + s * (way.cx + (way.q * way.a) / 2)) % LEN, (way.q * way.a) / 2 + 2]) : []),
  ...(way.tip ? [[0, TIP + 1]] : []),
];
// is there a place for a word at this hour at all?
export const hasHour = (h) => { const u = hourAt(h); return !blocked().slice(ARMS[arms].legs.length).some(([m, l]) => Math.abs(((u - m + 1.5 * LEN) % LEN) - LEN / 2) < l + 8); };

// Middle of the front at u, seen from the front with x to the right and y up, and the way outwards from there.
export function wayAt(u) {
  u = ((u % LEN) + LEN) % LEN;
  if (way.shape === "flat") {
    const s = u > LEN / 2 ? -1 : 1, t = s > 0 ? u : LEN - u;
    if (t <= way.cx) return { x: s * t, y: way.y, nx: 0, ny: 1 };
    const w = (t - way.cx) / way.q;
    if (w < way.a) return { x: s * (way.cx + way.q * Math.sin(w)), y: way.y - way.q + way.q * Math.cos(w), nx: s * Math.sin(w), ny: Math.cos(w) };
  }
  const a = (u - LEN / 2) / R0 + Math.PI + way.base * RAD;
  return { x: R0 * Math.sin(a), y: R0 * Math.cos(a), nx: Math.sin(a), ny: Math.cos(a) };
}
// and back: { u, d }, d = mm outwards from the middle of the front. cap: past the end of an open ring d is counted from the round end
export function wayFrom(x, y, cap = false) {
  if (way.shape === "flat" && y > 0) {
    const s = x < 0 ? -1 : 1, X = Math.abs(x), to = (t) => (s > 0 ? t : LEN - t);
    if (X <= way.cx) return { u: to(X), d: y - way.y };
    const w = Math.atan2(X - way.cx, y - way.y + way.q);
    if (w < way.a) return { u: to(way.cx + w * way.q), d: Math.hypot(X - way.cx, y - way.y + way.q) - way.q };
  }
  let a = Math.atan2(x, y) - way.base * RAD; if (a < 0) a += 2 * Math.PI;
  const u = LEN / 2 + (a - Math.PI) * R0;
  if (cap && way.tip && (u < TIP || u > LEN - TIP)) {
    const e = (way.base + (u < TIP ? way.tip : 360 - way.tip)) * RAD;
    return { u: Math.min(LEN - 0.01, Math.max(0.01, u)), d: Math.hypot(x - R0 * Math.sin(e), y - R0 * Math.cos(e)) };
  }
  return { u: way.shape ? u : u % LEN, d: Math.hypot(x, y) - R0 };
}
export const turnAt = (u) => { const p = wayAt(u); return Math.atan2(p.nx, p.ny); };   // which way is outwards there, angle from 12 o'clock
export const angleAt = (u) => { const p = wayAt(u); return Math.atan2(p.x, p.y); };    // where it is, seen from the middle of the board
export const fromAngle = (a) => { a = (((a - way.base * RAD) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); if (way.shape === "flat" && Math.cos(a) > 0) { const t = Math.abs(Math.tan(a)) * way.y; if (t <= way.cx) return wayFrom(Math.sin(a) * 1e-9 + Math.sign(Math.sin(a)) * t, way.y).u; } return Math.min(LEN, Math.max(0, LEN / 2 + (a - Math.PI) * R0)); };

// --- parts on the bed: mm in the mesh of part k <-> strip
export const parts = {};             // filled by loadParts: { leg, plain, and the special ones }, each { pos, tri, at }
const atOf = (k) => parts[kindOf(k)]?.at || [0, 0];
export function toBed(k, u, v) {
  const p = way.shape ? wayAt(u) : null, a = placeOf(k), [ox, oy] = atOf(k), d = FLAT_IN - R0 + v; // v: from the inner edge of the flat
  if (!p) { const b = u / R0 - a, r = R0 + d; return [-r * Math.sin(b), r * Math.cos(b)]; }
  let U = u; if (U < 0 || U >= LEN) { const e = wayAt(U); p.x = e.x; p.y = e.y; }
  const x = p.x + d * p.nx, y = p.y + d * p.ny, c = Math.cos(a), s = Math.sin(a);
  return [-(x * c - y * s) - ox, x * s + y * c - oy];
}
export function fromBed(k, bx, by) {
  const a = placeOf(k), [ox, oy] = atOf(k), X = -(bx + ox), Y = by + oy, c = Math.cos(a), s = Math.sin(a), q = wayFrom(X * c + Y * s, Y * c - X * s), m = midOf(k);
  return { u: m + ((((q.u - m + LEN / 2) % LEN) + LEN) % LEN) - LEN / 2, v: q.d + R0 - FLAT_IN };
}

// Number of a part, engraved on its back. Seen from the back the numbers run like a clock, 12 at the top and then
// clockwise; that is how the ring is put together. n = 0 to 11 in that order, k = part clockwise from the front.
// The flat and open rings keep these numbers, some of them are just not there.
export const flip = (n) => (2 * PARTS - n - (ARMS[arms].turn ? 1 : 0)) % PARTS; // n to k and k to n
export const nameOf = (n) => `${n || 12}${ARMS[arms].turn ? ":30" : ""}`;
export const fileName = (n) => nameOf(n).replace(":", "."); // for names in the print file: Bambu Studio refuses <>:/\|?*"
export const legNames = () => ARMS[arms].legs.map(flip).map((n) => n || 12).sort((a, b) => a - b).map(nameOf);
// the dot tells 6 from 9, the triangle points to the next higher number; the short end pieces fit only in one place
export const engraved = (n) => {
  const k = flip(n), next = way.shape === "flat" ? 0 : (k + PARTS - 1) % PARTS;
  if (isEnd(k)) return "";
  return `${nameOf(n)}${!ARMS[arms].turn && (n === 6 || n === 9) ? "." : ""}${way.tip && (!kindOf(next) || isEnd(next)) ? "" : ">"}`;
};

// v to radius, height above the bed (0 = front) and the outward normal in (r, height).
export function fromV(v) {
  if (v < CURVE) {
    const a = v / CR;
    return { r: IN_C - CR * Math.cos(a), z: CZ - CR * Math.sin(a), nr: -Math.cos(a), nz: -Math.sin(a) };
  }
  if (v > BAND - CURVE) {
    const a = (BAND - v) / CR;
    return { r: OUT_C + CR * Math.cos(a), z: CZ - CR * Math.sin(a), nr: Math.cos(a), nz: -Math.sin(a) };
  }
  return { r: FLAT_IN + v - CURVE, z: 0, nr: 0, nz: -1 };
}

// The clear line of the WLED ring ends where the round end of an open ring starts
export const lineStart = (k) => (way.tip && way.parts[k].a === 0 ? TIP : way.parts[k].a);
export const lineEnd = (k) => (way.tip && way.parts[k].b === LEN ? LEN - TIP : way.parts[k].b);
// where the way of a flat top bends, along the strip: [from, to] of both corners
export const corners = () => (way.shape === "flat" ? [[way.cx, way.cx + way.q * way.a], [LEN - way.cx - way.q * way.a, LEN - way.cx]] : []);

const base = new URL("../model/", import.meta.url);
async function load(name) {
  const [meta, bin] = await Promise.all([
    fetch(new URL(`${name}.json`, base)).then((r) => r.json()),
    fetch(new URL(`${name}.bin`, base)).then((r) => r.arrayBuffer()),
  ]);
  return Object.assign(parts, unpack(meta, bin));
}
let special = null, wled = null, wledSpecial = null;
// the front halves of the WLED ring come in pieces, for two filaments: { front, others: [{ pos, tri, clear }] } beside the whole one
function joinPieces() {
  for (const n of Object.keys(parts).filter((k) => k.endsWith(".front")).map((k) => k.slice(0, -6)).filter((k) => !parts[k])) {
    const front = parts[`${n}.front`], others = Object.keys(parts).filter((k) => k.startsWith(`${n}.`) && /\d$/.test(k)).map((k) => parts[k]), all = [front, parts[`${n}.line`] || roundLine(PART_LEN, R0), ...others];
    const pos = new Float32Array(all.reduce((s, p) => s + p.pos.length, 0)), tri = new Uint32Array(all.reduce((s, p) => s + p.tri.length, 0));
    let a = 0, b = 0;
    for (const p of all) { pos.set(p.pos, a); for (let i = 0; i < p.tri.length; i++) tri[b + i] = p.tri[i] + a / 3; a += p.pos.length; b += p.tri.length; }
    parts[n] = { pos, tri, front, others, at: front.at };
  }
}
// the parts a layout needs: those of the flat and open rings only come when somebody wants them
export async function loadParts(n) {
  if (!parts.plain) await load("ring");
  if (ARMS[n].wled && !parts.wleg) await (wled ||= load("wled").then(joinPieces).catch((e) => { wled = null; throw e; }));
  if (ARMS[n].wled && ARMS[n].shape && !parts.wendl) await (wledSpecial ||= load("wled-special").then(joinPieces).catch((e) => { wledSpecial = null; throw e; }));
  if (ARMS[n].shape && !ARMS[n].wled && !parts.endr) await (special ||= load("special").catch((e) => { special = null; throw e; }));
  return parts;
}
export const unpack = (meta, bin) => Object.fromEntries(Object.entries(meta).filter(([, m]) => m.vertices).map(([n, m]) => [n, { pos: new Float32Array(bin, m.pos, m.vertices * 3), tri: new Uint32Array(bin, m.idx, m.triangles * 3), at: m.at, clear: !!m.clear }]));

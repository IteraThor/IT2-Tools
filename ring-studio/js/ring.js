// Shape of the ring's front, measured on the print file (mm).
//
// Two ways to say where a point is:
//   part    as printed: ring axis at x = y = 0, middle of the part at +y, front face at z = 0 facing down
//   strip   the front rolled out flat: u = clockwise along the ring from 12 o'clock (at radius R0),
//           v = across the front from the inner to the outer edge, following the curves
export const R0 = 353.725;          // middle of the flat front
export const LEN = 2 * Math.PI * R0; // once around, 2222.5 mm
export const PARTS = 12;
export const PART_LEN = LEN / PARTS;
const CR = 14, CZ = 9.9;            // both edges: 14 mm curve that ends 9.9 mm above the bed
const FLAT_IN = 345.45, FLAT_OUT = 362.0, IN_C = FLAT_IN + 9.9, OUT_C = FLAT_OUT - 9.9;
export const CURVE = (CR * Math.PI) / 4;
export const FLAT = FLAT_OUT - FLAT_IN;
export const BAND = FLAT + 2 * CURVE; // 38.5 mm
export const FLAT_V0 = CURVE, FLAT_V1 = CURVE + FLAT;
export const DEPTH = 27.45;         // front to back
// Camera arms: which parts carry one, and how far the ring is turned (in parts). Three arms stand at 1, 5 and
// 9 o'clock; four stand as an X, for that the ring turns by half a part and a joint sits at 12 o'clock.
export const ARMS = { 3: { legs: [1, 5, 9], turn: 0 }, 4: { legs: [1, 4, 7, 10], turn: 0.5 } };
export let arms = 3;
export const setArms = (n) => (arms = ARMS[n] ? n : 3);
export const isLeg = (k) => ARMS[arms].legs.includes(k);
export const midOf = (k) => (k + ARMS[arms].turn) * PART_LEN; // middle of part k, mm from 12 o'clock
// place of a part as on a clock, seen from the front; engraved on its back. The dot tells 6 from 9; the first
// part has an arrow to where the second goes: seen from behind the clock runs to the left.
export const placeName = (k) => { const h = (k === 1 ? "<" : "") + (k || 12); return ARMS[arms].turn ? `${h}:30` : h + (h === "6" || h === "9" ? "." : ""); };
export const partAt = (u) => (((Math.round(u / PART_LEN - ARMS[arms].turn) % PARTS) + PARTS) % PARTS);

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

export async function loadParts(base) {
  const [meta, bin] = await Promise.all([
    fetch(new URL("ring.json", base)).then((r) => r.json()),
    fetch(new URL("ring.bin", base)).then((r) => r.arrayBuffer()),
  ]);
  return unpack(meta, bin);
}
export function unpack(meta, bin) {
  const part = (m) => ({ pos: new Float32Array(bin, m.pos, m.vertices * 3), tri: new Uint32Array(bin, m.idx, m.triangles * 3) });
  return { leg: part(meta.leg), plain: part(meta.plain) };
}

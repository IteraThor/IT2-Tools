// The shapes: real parts (tools/make_models.py), and the small things made here: screws, inserts, cables, strips, board, wall.
import * as THREE from "../../ring-studio/vendor/three.module.js";
import { shaded } from "./materials.js";
import { gunzipSync } from "../../ring-studio/vendor/fflate.module.js";

const here = (f) => new URL("../model/" + f, import.meta.url), TYPE = { i1: Int8Array, i2: Int16Array, u1: Uint8Array, u2: Uint16Array, u4: Uint32Array };
const get = async (u, how) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r[how](); };
const files = new Map(), unpack = async (name) => { const [J, z] = await Promise.all([get(here(name + ".json"), "json"), get(here(name + ".bin"), "arrayBuffer")]), b = gunzipSync(new Uint8Array(z)); return [J, (d) => new TYPE[d.type](b.buffer, b.byteOffset + d.at, d.n)]; };
// { mesh: { name: geometry }, top, height }
export function family(name) {
  if (!files.has(name)) files.set(name, unpack(name).then(([J, arr]) => {
    const out = { ...J, mesh: {} };
    for (const [k, d] of Object.entries(J.mesh)) {
      const g = new THREE.BufferGeometry(), p = arr(d.pos), v = new Float32Array(p.length); for (let i = 0; i < p.length; i++) v[i] = p[i] / J.unit + d.mid[i % 3];
      g.setAttribute("position", new THREE.BufferAttribute(v, 3)); g.setAttribute("normal", new THREE.BufferAttribute(arr(d.nor), 3, true)); g.setAttribute("ao", new THREE.BufferAttribute(arr(d.ao), 1, true)); g.setAttribute("led", new THREE.BufferAttribute(arr(d.led), 1, true)); g.setIndex(new THREE.BufferAttribute(arr(d.idx), 1)); g.computeBoundingSphere(); g.userData = { lies: d.lies || [0, 0], clear: !!d.clear }; out.mesh[k] = g;
    }
    return out;
  }).catch((e) => { files.delete(name); throw e; }));
  return files.get(name);
}
// light of the ring on board, foam ring and wall: { board, wall, surround } textures for a layout
let rooms; const lamps = new Map();
export async function roomLight(layout) {
  const name = layout.replace(/-wled$/, ""); rooms ??= unpack("light").catch((e) => { rooms = null; throw e; }); const [J, arr] = await rooms;
  if (!lamps.has(name)) lamps.set(name, Object.fromEntries(Object.entries(J[name]).map(([k, d]) => {
    const u = arr({ type: "u1", at: d.at, n: d.w * d.h }), f = new Uint16Array(u.length); for (let i = 0; i < f.length; i++) f[i] = THREE.DataUtils.toHalfFloat((u[i] / 255) ** 2 * d.top);
    const t = new THREE.DataTexture(f, d.w, d.h, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; if (k === "surround") t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; return [k, t];
  })));
  return lamps.get(name);
}
export const boardPicture = () => new THREE.TextureLoader().loadAsync(new URL("../../ring-studio/model/board.webp", import.meta.url).href).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; });

// gives a made-up shape what the materials want to know: open to the light, light of the ring (0 to 1)
export function plain(g, led = 0.3, ao = 1) { const n = g.attributes.position.count; g.setAttribute("ao", new THREE.BufferAttribute(new Uint8Array(n).fill(ao * 255), 1, true)); g.setAttribute("led", new THREE.BufferAttribute(new Uint8Array(n).fill(led * 255), 1, true)); return g; }
function join(list) {                // [[geometry, part]] -> one geometry; part tells the material what it is
  const pos = [], nor = [], idx = [], part = []; let n = 0;
  for (const [g, k] of list) { const p = g.attributes.position, m = g.attributes.normal, i = g.index; for (let j = 0; j < p.count; j++) { pos.push(p.getX(j), p.getY(j), p.getZ(j)); nor.push(m.getX(j), m.getY(j), m.getZ(j)); part.push(k); } for (let j = 0; j < (i ? i.count : p.count); j++) idx.push(n + (i ? i.getX(j) : j)); n += p.count; }
  const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute("part", new THREE.Float32BufferAttribute(part, 1)); o.setIndex(idx); return plain(o, 0.12);
}
const lathe = (p, n = 40) => { const q = new THREE.LatheGeometry(p.map(([r, x]) => new THREE.Vector2(r, x)), n); q.rotateZ(-Math.PI / 2); return q; };
// DIN 912 along X: head towards +X, 0 = under the head. d = thread, l = length, h = height of the head, w = its radius
export function screw(d, l, w, h, hex) {
  const r = d / 2, face = new THREE.Shape(), rim = (S) => { const s = new S(); for (let i = 0; i <= 6; i++) s[i ? "lineTo" : "moveTo"](hex * Math.cos((i * Math.PI) / 3), hex * Math.sin((i * Math.PI) / 3)); return s; };
  face.absarc(0, 0, w - 0.3, 0, 2 * Math.PI); face.holes.push(rim(THREE.Path));
  const top = new THREE.ShapeGeometry(face, 24); top.rotateY(Math.PI / 2); top.translate(h, 0, 0);
  const well = new THREE.CylinderGeometry(hex, hex, h * 0.55, 6, 1, true); well.index.array.reverse(); { const n = well.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); } well.rotateY(Math.PI / 2); well.rotateZ(-Math.PI / 2); well.translate(h * 0.725, 0, 0);
  const floor = new THREE.CircleGeometry(hex, 6); floor.rotateY(Math.PI / 2); floor.translate(h * 0.45, 0, 0);
  return join([[lathe([[w, 0.15], [w, h - 0.4]]), 1], [lathe([[r, 0], [w - 0.15, 0], [w, 0.15]]), 0], [lathe([[w, h - 0.4], [w - 0.3, h]]), 0], [lathe([[0.01, -l], [r - 0.45, -l], [r - 0.05, 0.45 - l], [r - 0.05, 0]], 32), 2], [top, 0], [well, 3], [floor, 3]]);
}
// countersunk wood screw along X, 0 = top of the head, with a cross for the screwdriver
export function woodScrew(d, l, w) {
  const a = w * 0.13, b = w * 0.5, face = new THREE.Shape(), cross = new THREE.Path(); [[a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a], [-a, b], [a, b], [a, a]].forEach(([x, y], i) => cross[i ? "lineTo" : "moveTo"](x, y)); face.absarc(0, 0, w, 0, 2 * Math.PI); face.holes.push(cross);
  const top = new THREE.ShapeGeometry(face, 20).rotateY(Math.PI / 2), floor = new THREE.CircleGeometry(w * 0.7, 16).rotateY(Math.PI / 2).translate(-0.5, 0, 0);
  return join([[top, 0], [floor, 3], [lathe([[d / 2 - 0.1, -(w - d / 2) - 0.1], [w, 0]]), 0], [lathe([[0.01, -l], [d / 2 - 0.2, -l + 3], [d / 2 - 0.1, -(w - d / 2)]], 32), 2]]);
}
export function insert(len) { return plain(lathe([[1.7, -len], [1.7, -0.5], [2.05, 0], [2.95, 0], [3.1, -0.25], [3.1, -2.6], [2.8, -2.8], [2.8, -3.2], [3.1, -3.4], [3.1, -len], [1.7, -len]], 36), 0.1); }   // brass, from its mouth at 0 along -X
export function tube(points, r, n = 90) { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, "centripetal"), n, r, 10); return plain(g, 0.12); }
export function box(w, h, d, r = 0) { const s = new THREE.Shape(), x = w / 2, y = h / 2; if (!r) return plain(new THREE.BoxGeometry(w, h, d)); s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, 1.5 * Math.PI); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 12 }); g.translate(0, 0, -d / 2); return plain(g); }
// The hanger behind the board: one piece of sheet metal, 80 x 50 x 1.5 mm. Two flat feet with a hole, between them a bridge 7 mm off the wall with a
// slot for the screw in the back of the board; 0 = where that screw rests. Cut into strips along the bends, each pushed out as far as the metal goes there.
export const HANGER = { hole: [28.5, -0.8], t: 1.5 };
export function hanger() {
  const W = 40, top = 24.2, low = -25.8, r = 4.5, A = 11, B = 18.5, V = 15.5, slot = 5.3, deep = 12.6, t = HANGER.t, n = 10, list = [];
  const ease = (x) => { const u = Math.min(1, Math.max(0, (B - Math.abs(x)) / (B - A))); return [7 * u * u * (3 - 2 * u), (-Math.sign(x) * 7 * 6 * u * (1 - u)) / (B - A)]; }, edge = (x) => (x >= V ? top : top - ((V - x) * (top - deep)) / (V - slot));
  const put = (shape) => list.push([new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 20 }), 0]), poly = (p) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const s of [1, -1]) {
    const f = new THREE.Shape(), hole = new THREE.Path(); hole.absarc(s * HANGER.hole[0], HANGER.hole[1], 3.4, 0, 2 * Math.PI); f.moveTo(s * B, low); f.lineTo(s * (W - r), low); f.quadraticCurveTo(s * W, low, s * W, low + r); f.lineTo(s * W, top - r); f.quadraticCurveTo(s * W, top, s * (W - r), top); f.lineTo(s * B, top); f.closePath(); f.holes.push(hole); put(f);
    const cuts = [...Array.from({ length: n + 1 }, (_, i) => A + ((B - A) * i) / n), V].sort((a, b) => a - b); for (let i = 1; i < cuts.length; i++) { const [a, b] = [cuts[i - 1], cuts[i]]; if (b - a > 1e-6) put(poly([[s * a, low], [s * b, low], [s * b, edge(b)], [s * a, edge(a)]])); }
  }
  const m = new THREE.Shape(); m.moveTo(-A, low); m.lineTo(A, low); m.lineTo(A, edge(A)); m.lineTo(slot, deep); m.lineTo(slot, 0); m.absarc(0, 0, slot, 0, Math.PI, true); m.lineTo(-slot, deep); m.lineTo(-A, edge(A)); m.closePath(); put(m);
  const g = join(list), p = g.attributes.position, q = g.attributes.normal; for (let i = 0; i < p.count; i++) { const [z, d] = ease(p.getX(i)); p.setZ(i, p.getZ(i) + z); const k = q.getZ(i); if (Math.abs(k) > 0.9) { const l = Math.hypot(d, 1); q.setXYZ(i, (-d / l) * k, 0, k / l); } }
  return plain(g, 0.12);
}
// a ring with a given outline [[r, z]], around z
export function turned(profile, led = 0.2, n = 200) { const g = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), n); g.rotateX(Math.PI / 2); return plain(g, led); }
// the same with flat faces and sharp edges, like bent sheet metal; the outline runs counterclockwise (r to the right, z up)
export function bent(profile, led = 0.15, n = 200) { return plain(join(profile.map((p, i) => { const g = new THREE.LatheGeometry([p, profile[(i + 1) % profile.length]].map(([r, z]) => new THREE.Vector2(r, z)), n); g.rotateX(Math.PI / 2); return [g, 0]; })), led); }
// a strip along the way of the ring: way(u) -> { x, y, nx, ny }; d = mm outwards, z from/to, side = 1 shines outwards
export function strip(way, from, len, d, z0, z1, side, n = 420) {
  const pos = [], nor = [], run = [], idx = [];
  for (let i = 0; i <= n; i++) { const u = (len * i) / n, p = way(from + u); for (const z of [z0, z1]) { pos.push(p.x + d * p.nx, p.y + d * p.ny, z); nor.push(side * p.nx, side * p.ny, 0); run.push(u, z === z0 ? 0 : 1); } if (i < n) { const q = 2 * i; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(run, 2)); g.setIndex(idx); return g;
}
// The USB cable of a cam along these points: the black cable, out of its end four thin wires, on them a 4-pin JST plug; the last point = the back of the plug.
// It lies flat in the plane of its arm, the plug is wide across it. show(v): pushed in this far (0 to 1), the plug always in front.
const WIRES = ["#c9252b", "#eceae4", "#1f8f4a", "#1b1c1f"], PLUG = "#e9e6dc", paint = (g, c) => { const q = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(3 * n); for (let i = 0; i < n; i++) q.toArray(a, 3 * i); return g.setAttribute("color", new THREE.BufferAttribute(a, 3)); };
export function lead(points, tail = 15, rows = 400) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, "centripetal"); curve.arcLengthDivisions = 3000;
  const all = curve.getLength(), long = all - tail, along = (s) => Math.min(1, Math.max(0, s / all)), part = new THREE.Curve(); part.getPoint = (t, o) => curve.getPointAt(along(t * long), o); part.getPointAt = part.getPoint; part.getTangent = (t, o) => curve.getTangentAt(along(t * long), o); part.getTangentAt = part.getTangent;
  const cord = plain(new THREE.TubeGeometry(part, rows, 1.9, 10), 0.12); cord.computeBoundingSphere(); cord.boundingSphere.radius += 30;
  // plug, flat on x (across) and y, forwards along z: a collar that stays outside the socket, the body inside it, four dark holes for the wires
  const block = (w, h, z0, z1, r) => { const g = box(w, h, z1 - z0, r); return g.translate(0, 0, (z0 + z1) / 2); }, fixed = [[block(9.4, 3.7, 0, 1.7, 0.4), PLUG], [block(8.7, 2.7, 1.7, 6.6), PLUG], ...[0, 1, 2, 3].map((k) => [new THREE.CircleGeometry(0.85, 14).rotateY(Math.PI).translate(2.54 * (k - 1.5), 0, -0.02), "#2a2a2a"])], cap = new THREE.CircleGeometry(1.9, 16);
  const N = 30, R = 8, pos = [], col = [], idx = [], rest = []; let n = 0; const give = (g, c, kind) => { const p = g.attributes.position, m = g.attributes.normal, q = new THREE.Color(c); for (let i = 0; i < p.count; i++) { rest.push([kind, p.getX(i), p.getY(i), p.getZ(i), m.getX(i), m.getY(i), m.getZ(i)]); pos.push(0, 0, 0); col.push(q.r, q.g, q.b); } for (let i = 0; i < (g.index ? g.index.count : p.count); i++) idx.push(n + (g.index ? g.index.getX(i) : i)); n += p.count; };
  for (const [g, c] of fixed) give(g, c, "plug"); give(cap, "#101113", "cap"); const first = n;
  WIRES.forEach((c, k) => { const q = new THREE.Color(c); for (let i = 0; i <= N; i++) for (let j = 0; j < R; j++) { pos.push(0, 0, 0); col.push(q.r, q.g, q.b); if (i < N) { const a = n + i * R + j, b = n + i * R + ((j + 1) % R); idx.push(a, b, a + R, b, b + R, a + R); } } n += (N + 1) * R; });
  const end = new THREE.BufferGeometry(); end.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); end.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); end.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); end.setIndex(idx); plain(end, 0.12); end.boundingSphere = cord.boundingSphere.clone();
  const P = end.attributes.position, Q = end.attributes.normal, o = new THREE.Vector3(), f = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), v3 = new THREE.Vector3(), frame = (s) => { curve.getPointAt(along(s), o); curve.getTangentAt(along(s), f); w.set(0, 0, 1).addScaledVector(f, -f.z).normalize(); u.crossVectors(f, w); }; let was = -1;
  const show = (v) => {
    const k = Math.round(rows * v); if (k === was) return; was = k; cord.setDrawRange(0, k * 60); end.setDrawRange(0, k ? Infinity : 0); if (!k) return; const s = (k / rows) * long, tip = s + tail;
    for (const kind of ["plug", "cap"]) { frame(kind === "plug" ? tip : s); rest.forEach(([a, x, y, z, nx, ny, nz], i) => { if (a !== kind) return; v3.copy(o).addScaledVector(w, x).addScaledVector(u, y).addScaledVector(f, z).toArray(P.array, 3 * i); v3.set(0, 0, 0).addScaledVector(w, nx).addScaledVector(u, ny).addScaledVector(f, nz).toArray(Q.array, 3 * i); }); }
    for (let i = 0; i <= N; i++) { const at = s - 2 + ((tail + 2.3) * i) / N, e = tip - at, t = 1 - THREE.MathUtils.smoothstep(e, 1, 11); frame(at); if (at > tip) o.addScaledVector(f, at - tip);
      for (let c = 0; c < 4; c++) { const a0 = ((c + 0.5) * Math.PI) / 2, x = (1 - t) * 0.78 * -Math.cos(a0) + t * 2.54 * (c - 1.5), y = (1 - t) * 0.78 * Math.sin(a0); for (let j = 0; j < R; j++) { const a = (j / R) * 2 * Math.PI, m = 3 * (first + c * (N + 1) * R + i * R + j); v3.set(0, 0, 0).addScaledVector(w, Math.cos(a)).addScaledVector(u, Math.sin(a)).toArray(Q.array, m); v3.copy(o).addScaledVector(w, x + 0.56 * Math.cos(a)).addScaledVector(u, y + 0.56 * Math.sin(a)).toArray(P.array, m); } } }
    P.needsUpdate = Q.needsUpdate = true;
  };
  show(1); return { cord, end, show };
}
// the socket on the cam board: white, its four pins metal
export const socket = (g) => { paint(g, "#f1efe8"); const p = g.attributes.position, c = g.attributes.color, pin = new THREE.Color("#b9a06a"); for (let i = 0; i < p.count; i++) if (p.getY(i) > -37.55 && p.getY(i) < -35.9) c.setXYZ(i, pin.r, pin.g, pin.b); return g; };
export const turnedX = (p) => plain(lathe(p.map(([r, x]) => [r, x]), 40), 0.1);
export function hexKey() { const c = new THREE.CatmullRomCurve3([[0, 0, 0], [30, 0, 0], [62, 0, 0], [70, 0, 0], [76, -2, 0], [78, -8, 0], [78, -16, 0], [78, -30, 0]].map((p) => new THREE.Vector3(...p)), false, "centripetal"); return plain(new THREE.TubeGeometry(c, 60, 1.6, 6), 0.1); }
export const handle = shaded({ color: "#ff5b1f", roughness: 0.55 }), reel = shaded({ color: "#d9d6cb", roughness: 0.6 });

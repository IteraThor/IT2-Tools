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
// countersunk wood screw along X
export const woodScrew = (d, l, w) => join([[lathe([[0.01, 0.02], [w, 0], [d / 2, -(w - d / 2)]]), 0], [lathe([[0.01, -l], [d / 2 - 0.2, -l + 3], [d / 2 - 0.1, -(w - d / 2)]], 32), 2]]);
export function insert(len) { return plain(lathe([[1.7, -len], [1.7, -0.5], [2.05, 0], [2.95, 0], [3.1, -0.25], [3.1, -2.6], [2.8, -2.8], [2.8, -3.2], [3.1, -3.4], [3.1, -len], [1.7, -len]], 36), 0.1); }   // brass, from its mouth at 0 along -X
export function tube(points, r, n = 90) { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, "centripetal"), n, r, 10); return plain(g, 0.12); }
export function box(w, h, d, r = 0) { const s = new THREE.Shape(), x = w / 2, y = h / 2; if (!r) return plain(new THREE.BoxGeometry(w, h, d)); s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, 1.5 * Math.PI); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 12 }); g.translate(0, 0, -d / 2); return plain(g); }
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
export const turnedX = (p) => plain(lathe(p.map(([r, x]) => [r, x]), 40), 0.1);
export function hexKey() { const c = new THREE.CatmullRomCurve3([[0, 0, 0], [30, 0, 0], [62, 0, 0], [70, 0, 0], [76, -2, 0], [78, -8, 0], [78, -16, 0], [78, -30, 0]].map((p) => new THREE.Vector3(...p)), false, "centripetal"); return plain(new THREE.TubeGeometry(c, 60, 1.6, 6), 0.1); }
export const handle = shaded({ color: "#ff5b1f", roughness: 0.55 }), reel = shaded({ color: "#d9d6cb", roughness: 0.6 });

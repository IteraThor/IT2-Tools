// The design in the backs of the camera heads, made in Head Studio: on the heads in the picture and in the print file. Everything that draws
// and cuts comes from Head Studio, nothing is copied. All heads of a setup carry the same design.
import * as THREE from "../../ring-studio/vendor/three.module.js";
import { loadHead } from "../../head-studio/js/head.js";
import { cutInto, first, keyOf, meshOf, sourceOf } from "../../head-studio/js/design.js";
import { layersOf } from "../../head-studio/js/place.js";
import { backOf, soft } from "../../head-studio/js/skin.js";
import { readPicture } from "../../head-studio/js/source.js";
import { ready } from "./ringart.js";
import * as M from "./materials.js";

// ---- setup <-> design. s.logo = { items } as Head Studio has them, null = plain
export const newLogo = () => ({ items: first() });
export function takeLogo(s, { items, color }) { const t = structuredClone(s); t.color.arm = color.toUpperCase(); t.logo = items.length ? { items } : null; return t; }

// ---- pictures people brought. The setup and its link only hold their names, they stay in this browser (the newest 30)
export const urls = new Map(); const pics = new Map(), KEEP = 30;
const store = async (mode, f) => {
  const d = await new Promise((ok, no) => { const r = indexedDB.open("it2-setup-builder", 1); r.onupgradeneeded = () => r.result.createObjectStore("logos"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  try { return await new Promise((ok, no) => { const t = d.transaction("logos", mode), r = f(t.objectStore("logos")); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); }
};
const names = (logo) => [...new Set(logo.items.map((i) => i.pic).filter(Boolean))], kept = new Set();
export async function keepPics(logo) {
  for (const n of names(logo)) if (urls.has(n) && !kept.has(n)) { kept.add(n); try { await store("readwrite", (o) => o.put(urls.get(n), n)); const all = (await store("readonly", (o) => o.getAllKeys())).sort(); for (const old of all.slice(0, -KEEP)) await store("readwrite", (o) => o.delete(old)); } catch { /* no room or no storage: gone after a reload */ } }
}
// a setup from a link: items whose picture is not in this browser go. Returns the setup and whether something is missing
export async function homeLogo(s) {
  if (!s.logo) return [s, false];
  for (const n of names(s.logo)) if (!urls.has(n)) try { const u = await store("readonly", (o) => o.get(n)); if (u) { urls.set(n, u); kept.add(n); } } catch { /* no storage */ }
  const items = s.logo.items.filter((i) => i.type !== "picture" || urls.has(i.pic)); if (items.length === s.logo.items.length) return [s, false];
  return [{ ...structuredClone(s), logo: items.length ? { items } : null }, true];
}
async function drawn(logo) {         // [{ it, src }]
  await ready({ items: logo.items.filter((i) => i.type === "text") });
  for (const n of names(logo)) if (!pics.has(n) && urls.has(n)) pics.set(n, await readPicture(new File([await (await fetch(urls.get(n))).blob()], "logo.png", { type: "image/png" })));
  return (await Promise.all(logo.items.map(async (it) => ({ it, src: await sourceOf(it, pics) })))).filter((q) => q.src);
}

// ---- in the picture: the smooth back of the head is left out, the real one with everything cut in stands in its place
const same = (s) => JSON.stringify([s.size, s.kind, s.logo.items.map((i) => [keyOf(i), i.mirror, i.mm, i.turn, i.x, i.y, i.depth])]), made = new Map(), holes = new Map(); let floor = null;      // floor: material of the real back, darker where it is cut
// plain: shape of the head in the picture, top: place of its back (both from model/arm). Returns [[shape, material], ...] for the head
// always: also when there is nothing to cut, for a studio that is about to
export async function dressHead(s, plain, top, always) {
  const key = same(s); let g = made.get(key);
  const h = await loadHead(s.size, s.kind), back = new THREE.Matrix4().fromArray(top).invert();
  if (!g) {
    const list = await drawn(s.logo); if (!list.length && !always) return null;
    soft(h); g = backShape(h, backOf(h, cutInto(h, layersOf(list, h.area))), s.size, plain, top);
    made.set(key, g); if (made.size > 4) { const old = made.keys().next().value; made.get(old).dispose(); made.delete(old); }      // one still in use is simply sent to the graphics card again
  }
  return [[plain, hole(s.size, back, h.area)], [g, (floor ??= M.printed("arm", [0, 0, 1], true, { key: "cut", head: "varying float vCut;", body: "base *= vCut * vCut;", uniforms: {}, vertex: ["attribute float cut; varying float vCut;", "vCut = cut;"] }))]];
}
// the back as Head Studio makes it (skin.js) as a shape on the arm: h = the head, p, q, col = points, normals, how light; what it is given changes
export function backShape(h, { p, q, col }, size, plain, top) {
  const n = p.length / 3, P = new Float32Array(3 * n), Q = new Float32Array(3 * n), ao = new Uint8Array(n), led = new Uint8Array(n), cut = new Uint8Array(n), T = new THREE.Matrix4().fromArray(top), h0 = h.height(0, -28), near = lightOf(size, plain, T.clone().invert(), h);
  const o = h.toLocal([0, 0, 0]), { r, u, b } = h, L = new THREE.Matrix4().set(r[0], r[1], r[2], o[0], u[0], u[1], u[2], o[1], b[0], b[1], b[2], o[2] - h0, 0, 0, 0, 1), e = T.multiply(L).elements, l = L.elements, got = [0, 0];      // part -> back -> arm
  for (let i = 0; i < 3 * n; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2], a = q[i], d = q[i + 1], c = q[i + 2], k = i / 3;
    for (let j = 0; j < 3; j++) { P[i + j] = e[j] * x + e[4 + j] * y + e[8 + j] * z + e[12 + j]; Q[i + j] = e[j] * a + e[4 + j] * d + e[8 + j] * c; }
    near(l[0] * x + l[4] * y + l[8] * z + l[12], l[1] * x + l[5] * y + l[9] * z + l[13], got); ao[k] = got[0]; led[k] = got[1]; cut[k] = 255 * col[i];
  }
  const g = new THREE.BufferGeometry(), set = (name, a, w, norm) => g.setAttribute(name, new THREE.BufferAttribute(a, w, norm)); set("position", P, 3); set("normal", Q, 3); set("ao", ao, 1, true); set("led", led, 1, true); set("cut", cut, 1, true); g.computeBoundingSphere(); return g;
}
function hole(size, back, [x0, y0, x1, y1]) {
  if (!holes.has(size)) { const E = 0.05, f = (v) => v.toFixed(3); holes.set(size, M.printed("arm", [0, 0, 1], true, { key: "hole", head: "uniform mat4 uBack;", uniforms: { uBack: { value: back } },
    body: `{ vec3 l = (uBack * vec4(vP, 1.0)).xyz; if (l.x > ${f(x0 + E)} && l.x < ${f(x1 - E)} && l.y > ${f(y0 + E)} && l.y < ${f(y1 - E)} && dot(mat3(uBack) * vN, vec3(0.0, 0.0, 1.0)) > 0.25) discard; }` })); }
  return holes.get(size);
}
// how much light reaches a place of the back, taken over from the smooth head (model/arm), so that no edge shows around it
const lights = new Map();
function lightOf(size, plain, back, h) {
  if (lights.has(size)) return lights.get(size);
  const P = plain.attributes.position, N = plain.attributes.normal, A = plain.attributes.ao.array, L = plain.attributes.led.array, v = new THREE.Vector3(), R = new THREE.Matrix3().setFromMatrix4(back), h0 = h.height(0, -28), pts = [];
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(N, i).applyMatrix3(R); if (v.z < 0.25) continue; v.fromBufferAttribute(P, i).applyMatrix4(back); if (Math.abs(v.x) < 15.4 && v.y > -45.9 && v.y < -9.6 && Math.abs(v.z + h0 - h.height(v.x, v.y)) < 0.5) pts.push([v.x, v.y, A[i], L[i]]); }
  const X = -16, Y = -47, W = 33, H = 39, grid = new Float32Array(2 * W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let w = 0, a = 0, l = 0; for (const [x, y, p, q] of pts) { const k = 1 / ((x - X - i) ** 2 + (y - Y - j) ** 2 + 0.3) ** 2; w += k; a += k * p; l += k * q; } grid[2 * (j * W + i)] = a / w; grid[2 * (j * W + i) + 1] = l / w; }
  const near = (x, y, out) => {
    const u = Math.min(W - 1.001, Math.max(0, x - X)), t = Math.min(H - 1.001, Math.max(0, y - Y)), i = Math.floor(u), j = Math.floor(t), a = u - i, b = t - j, g = 2 * (j * W + i);
    for (let k = 0; k < 2; k++) out[k] = (grid[g + k] * (1 - a) + grid[g + 2 + k] * a) * (1 - b) + (grid[g + 2 * W + k] * (1 - a) + grid[g + 2 * W + 2 + k] * a) * b;
  };
  lights.set(size, near); return near;
}

// ---- print file: the whole head, closed, as Head Studio writes it. null = nothing to cut
export async function headMesh(s) { const [h, list] = await Promise.all([loadHead(s.size, s.kind), drawn(s.logo)]); return list.length ? meshOf(h, list) : null; }

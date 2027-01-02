// Camera and picture. A view is [yaw (0 = from the front), pitch, distance, x, y, z of what it looks at]; people can turn and zoom on top of it.
import * as THREE from "../../ring-studio/vendor/three.module.js";
import { createGarage } from "./garage.js";
import { createPost } from "./post.js";
import { clamp } from "./motion.js";

export function createView(canvas, phone) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const camera = new THREE.PerspectiveCamera(26, 1, 60, 17000), garage = createGarage(renderer, phone), post = createPost(renderer), target = new THREE.Vector3();
  const V = { renderer, camera, garage, post, yaw: 0, pitch: 0, zoom: 1, free: [0, 0, 1, 1], w: 0, h: 0, moments: phone ? 2 : 6, ratio: Math.min(devicePixelRatio, phone ? 1.5 : 1.75), stir: 3 };
  let sx = 0, sy = 0;                  // the picture sits in the free part of the window: free = [left, top, right, bottom] as shares

  V.resize = () => {
    const w = Math.max(2, Math.round(innerWidth * V.ratio)), h = Math.max(2, Math.round(innerHeight * V.ratio)); if (w === V.w && h === V.h) return false;
    V.w = w; V.h = h; renderer.setPixelRatio(1); renderer.setSize(w, h, false); post.resize(w, h); garage.resize(w, h); camera.aspect = w / h; return true;
  };
  // V.meet = { k, at }: on the way (k = 0 to 1) to the camera of a studio that is about to lie over the picture, at = its place as numbers, the last one its roll; lamp: how much light comes along with the camera; quiet: how much the light ring steps back; open: how far the ring is taken apart
  V.meet = null; V.lamp = 0; V.soft = 1;           // lamp: some of that light stays while the view is near a head
  V.look = (v) => {
    const [l, t, r, b] = V.now || V.free, w = r - l, h = b - t, fit = Math.max(1 / h, (camera.aspect < 1 ? 1.04 : 0.92) / (camera.aspect * w)), d = clamp(v[2] * V.zoom * fit, 190, Math.max(6600, v[2] / h)), p = clamp(v[1] + V.pitch, -0.3, 1.5), y = v[0] + V.yaw;
    let q = [y, p, d, v[3], v[4], v[5], (0.5 - (l + r) / 2) * V.w, (0.5 - (t + b) / 2) * V.h, 0];
    if (V.meet) { const { k, at } = V.meet; q = q.map((a, i) => (i === 2 ? a * (at[i] / a) ** k : a + (at[i] - a) * k)); }
    camera.near = V.meet && q[2] < 500 ? 20 : 60; target.set(q[3], q[4], q[5]); camera.position.set(q[3] + q[2] * Math.cos(q[1]) * Math.sin(q[0]), Math.max(garage.level + 14, q[4] + q[2] * Math.sin(q[1])), q[5] + q[2] * Math.cos(q[1]) * Math.cos(q[0])); camera.up.set(-Math.sin(q[8]), Math.cos(q[8]), 0); camera.lookAt(target);
    sx = q[6]; sy = q[7];
  };
  // what stands at this place of the window, out of the kinds in `what`; "" = nothing of it
  const ray = new THREE.Raycaster(), spot = new THREE.Vector2();
  V.hits = (x, y, items, what) => {
    camera.updateMatrixWorld(); ray.setFromCamera(spot.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera); let near = Infinity, kind = "";
    for (const i of items) if (what.test(i.kind)) for (const h of ray.intersectObjects(i.meshes, false)) if (h.distance < near) { near = h.distance; kind = i.kind; } return kind;
  };
  const halton = (i, b) => { let r = 0, k = 1 / b, j = i + 1; while (j) { r += k * (j % b); j = Math.floor(j / b); k /= b; } return r - 0.5; };
  // one picture out of n moments; moment(k) puts everything in place (k from -0.5 to 0.5 of the time the shutter is open) and returns the view
  V.paint = (n, moment, clock = 0) => {
    const place = (k, i) => { V.look(moment(k)); camera.setViewOffset(V.w, V.h, sx + (n > 1 ? halton(i, 2) : 0), sy + (n > 1 ? halton(i, 3) : 0), V.w, V.h); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); };
    place(0, 0); if (V.stir > 0) { V.stir--; garage.key.shadow.needsUpdate = true; } garage.lamp(camera, target, V.soft * Math.max(V.lamp, V.meet ? V.meet.lamp * V.meet.k ** 2 : 0)); garage.reflect(camera, target); post.begin();
    for (let i = 0; i < n; i++) { place(n > 1 ? (i + 0.5) / n - 0.5 : 0, i); renderer.setRenderTarget(post.shot); renderer.render(garage.scene, camera); post.take(n); }
    post.U.uTime.value = clock % 7; post.finish();
  };
  // A slower graphics card gets less motion blur, then fewer pixels. If that does not make it faster, it was not the picture (a browser that
  // saves power, for example): back to the better one, and leave it alone.
  let sum = 0, count = 0, was = null, done = false;
  V.pace = (ms) => {
    if (done || ms > 250) return; sum += ms; if (++count < 24) return; const mean = sum / count; sum = count = 0;
    if (was && mean > was.mean * 0.87) { V.moments = was.moments; V.ratio = was.ratio; done = true; return; }
    if (mean < 21) { was = null; return; } was = { mean, moments: V.moments, ratio: V.ratio }; if (V.moments > 1) V.moments >>= 1; else if (V.ratio > 1) V.ratio = Math.max(1, V.ratio - 0.3); else done = true;
  };
  return V;
}

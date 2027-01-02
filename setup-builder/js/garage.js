// The garage: polished floor that mirrors, honeycomb of light tubes far behind, a few lights. Everything dark except the setup.
import * as THREE from "../../ring-studio/vendor/three.module.js";
import { U, slots } from "./materials.js";
import { FLOOR, FLOOR_COLOR, FLOOR_HEAD } from "./walls.js";

const HEX = `vec4 hex(vec2 p) { const vec2 s = vec2(1.0, 1.7320508); vec4 c = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5; vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s); return dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, c.xy) : vec4(h.zw, c.zw + 0.5); }
  float rim(vec2 p) { p = abs(p); return 0.5 - max(dot(p, vec2(0.5, 0.8660254)), p.x); }   // 0 on the tube
  float pick(vec2 i) { return fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453); }`;
export const LIGHT = { key: 2.3, warm: 0.4, cool: 1.7, room: 0.4 }, FAR = 4200, RING = 690;

export function createGarage(renderer, small) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0.0035, 0.0038, 0.0045);
  const ORANGE = new THREE.Color(1, 0.2, 0.035), COOL = new THREE.Color(0.55, 0.75, 1);
  { // what the parts reflect: honeycomb above, two tall strips, a low orange one
    const env = new THREE.Scene(), glow = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide });
    env.background = new THREE.Color(0.012, 0.013, 0.016);
    const tube = new THREE.BoxGeometry(1, 0.09, 0.09), mat = glow(0xffffff, 15), R = 1.15, seen = new Set();
    for (let q = -4; q <= 4; q++) for (let r = -3; r <= 3; r++) {
      const cx = R * 1.5 * q, cz = R * Math.sqrt(3) * (r + (q & 1) / 2); if (Math.hypot(cx, cz) > 5.6) continue;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3, b = a + Math.PI / 3, x0 = cx + R * Math.cos(a), z0 = cz + R * Math.sin(a), x1 = cx + R * Math.cos(b), z1 = cz + R * Math.sin(b), k = [((x0 + x1) * 50) | 0, ((z0 + z1) * 50) | 0].join(); if (seen.has(k)) continue; seen.add(k);
        const t = new THREE.Mesh(tube, mat); t.position.set((x0 + x1) / 2, 4.6, (z0 + z1) / 2); t.scale.x = Math.hypot(x1 - x0, z1 - z0); t.rotation.y = -Math.atan2(z1 - z0, x1 - x0); env.add(t);
      }
    }
    const strip = (c, k, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow(c, k)); m.position.set(x, y, z); m.lookAt(0, 0.4, 0); env.add(m); };
    strip(0xffffff, 9, 5.5, 1.6, 5.5, 0.7, 5); strip(0xbfd6ff, 7, -6.5, 1.5, 3.5, 0.5, 6); strip(0xff5a1c, 7, -4.5, 0.6, -6, 5, 0.6); strip(0xffffff, 3, 7, 0.2, -2.5, 0.35, 4);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, 0.012).texture; pm.dispose(); scene.environmentIntensity = LIGHT.room;
  }
  const aim = (l, x, y, z, ty = 560) => { l.position.set(x, y, z); l.target.position.set(0, ty, 0); scene.add(l, l.target); return l; };
  const key = aim(new THREE.SpotLight("#fff3e4", LIGHT.key, 0, 0.4, 0.8, 0), 900, 1750, 1900);
  key.castShadow = true; key.shadow.mapSize.set(small ? 1024 : 3072, small ? 1024 : 3072); Object.assign(key.shadow.camera, { near: 1100, far: 3900 }); key.shadow.bias = -0.00025; key.shadow.normalBias = 1.2; key.shadow.radius = 3; key.shadow.autoUpdate = false;
  const warm = aim(new THREE.SpotLight(ORANGE, LIGHT.warm, 0, 0.6, 0.8, 0), -2100, 420, 260), cool = aim(new THREE.SpotLight(COOL, LIGHT.cool, 0, 0.6, 0.8, 0), -1500, 1500, 1300);

  const wall = { uOn: { value: 1 } };   // the same honeycomb far behind, drawn already out of focus
  const back = new THREE.Mesh(new THREE.CylinderGeometry(FAR, FAR, 4200, 96, 1, true), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: wall,
    vertexShader: "varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec3 vP; uniform float uOn; ${HEX}
      void main() { float y = (vP.y + 2100.0) / 2.8; vec2 p = vec2(atan(vP.z, vP.x) * 1500.0, y) / 210.0; vec4 h = hex(p); float d = rim(h.xy) * 210.0; vec2 m = p * 0.42 + 3.0, i = floor(m), f = fract(m); f = f * f * (3.0 - 2.0 * f); float n = mix(mix(pick(i), pick(i + vec2(1, 0)), f.x), mix(pick(i + vec2(0, 1)), pick(i + 1.0), f.x), f.y), lit = smoothstep(0.3, 0.68, n), one = smoothstep(0.35, 0.9, sin(p.x * 0.55 + 1.3) * sin(p.y * 0.8 + 0.6));
        float core = exp(-d * d / 95.0), halo = exp(-d / 26.0); vec3 c = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.33, 0.08), one), base = vec3(0.004, 0.0045, 0.0055);
        gl_FragColor = vec4(c * lit * uOn * smoothstep(150.0, 420.0, y) * (1.0 - smoothstep(900.0, 1350.0, y)) * (core * 0.115 + halo * 0.02) + base, 1.0); }` }));
  scene.add(back);

  const mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });   // floor: dark and polished; mirrors the scene, more at flat angles
  const F = { tMirror: { value: mirror.texture }, uMirror: { value: new THREE.Matrix4() }, uRing: { value: 1 }, uTable: { value: 0 } };
  const ground = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.62, specularIntensity: 0.12, envMapIntensity: 0.1 });
  ground.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, F, { uFloorA: slots.floor.a, uFloorB: slots.floor.b, uFloorLook: U.uFloorLook, uWave: U.uWave });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vW; uniform sampler2D tMirror; uniform mat4 uMirror; uniform float uRing; ${FLOOR_HEAD}
      float band(float x, float w) { float f = fwidth(x); return 1.0 - smoothstep(w - f, w + f, abs(x)); }
      float grit(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }`)
      .replace("#include <color_fragment>", FLOOR_COLOR).replace("#include <opaque_fragment>", `{
        float r = length(vW.xz); vec3 see = normalize(cameraPosition - vW); float fres = 0.05 + 0.95 * pow(1.0 - see.y, 5.0);
        float worn = grit(vW.xz / 110.0) * 0.6 + grit(vW.xz / 27.0) * 0.4, disc = floorRing * (1.0 - smoothstep(${(RING - 2).toFixed(1)}, ${RING.toFixed(1)}, r));
        vec4 m = uMirror * vec4(vW, 1.0); vec2 q = m.xy / m.w; vec3 sum = vec3(0.0); float soft_ = mix(0.0035, 0.0075, worn) * mix(1.4, 0.8, disc) * floorBlur;
        for (int i = 0; i < 12; i++) { float k = (float(i) + 0.5) / 12.0, t = float(i) * 2.399963 + grit(gl_FragCoord.xy) * 6.28; sum += min(textureLod(tMirror, q + vec2(cos(t), 2.2 * sin(t)) * sqrt(k) * soft_, 1.6).rgb, vec3(4.0)); }
        outgoingLight += diffuseColor.rgb * vec3(1.0, 0.94, 0.86) * floorLit * (0.05 + 0.3 * exp(-r * r / 3.2e6));
        outgoingLight += floorGloss * sum / 12.0 * mix(0.16, 0.34, disc) * (0.55 + 3.0 * fres) * (0.8 + 0.4 * worn);
        outgoingLight += floorRing * uRing * vec3(1.0, 0.24, 0.045) * (2.6 * band(r - ${RING.toFixed(1)}, 2.6) + 0.045 * exp(-abs(r - ${RING.toFixed(1)}) / 40.0));
        outgoingLight = mix(outgoingLight, vec3(0.0045, 0.005, 0.006), smoothstep(1500.0, ${(FAR - 200).toFixed(1)}, r)); }
        #include <opaque_fragment>`);
  };
  const floor = new THREE.Mesh(new THREE.CircleGeometry(FAR, 96), ground); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const eye = new THREE.PerspectiveCamera();
  const near = new THREE.DirectionalLight("#fff6ea", 0); scene.add(near, near.target);       // comes along with the camera when Head Studio opens, from the same side as the light there
  const lamp = (camera, target, k) => { near.intensity = 3.2 * k; if (k > 0) { near.target.position.copy(target); near.position.set(-0.75, 1, 0.6).applyQuaternion(camera.quaternion).multiplyScalar(300).add(target); near.target.updateMatrixWorld(); } };
  function reflect(camera, target) {       // the scene seen from below the floor
    eye.position.copy(camera.position); eye.position.y = 2 * G.level - eye.position.y; eye.up.set(0, 1, 0).applyQuaternion(camera.quaternion); eye.up.y *= -1;
    eye.lookAt(target.x, 2 * G.level - target.y, target.z); eye.projectionMatrix.copy(camera.projectionMatrix); eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse); eye.updateMatrixWorld();
    F.uMirror.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    floor.visible = false; renderer.setRenderTarget(mirror); renderer.render(scene, eye); floor.visible = true;
  }
  const G = { scene, key, warm, cool, wall, floor: F, reflect, lamp, resize: (w, h) => mirror.setSize(Math.max(4, w >> 1), Math.max(4, h >> 1)),
    dim(k, work = 0) { key.intensity = LIGHT.key * (1 - 0.5 * k / (1 + work)) * (1 + 0.3 * work); cool.intensity = LIGHT.cool * (1 - 0.35 * k) * (1 + 0.5 * work); warm.intensity = LIGHT.warm * (1 - 0.3 * k) * (1 - 0.85 * work); scene.environmentIntensity = LIGHT.room * (1 - 0.25 * k) * (1 + 1.3 * work); },
    level: 0, lift(up) { F.uTable.value = Math.min(1, up * 1.6); G.level = floor.position.y = FLOOR * (1 - up); back.position.y = G.level + 2100; } }; G.lift(0); return G;   // the light ring is on: the room steps back
}

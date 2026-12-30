// The room: ring, arms, board and wall with light that was traced beforehand (tools/bake.py), so only
// reflections are worked out live. Directions: x right, y up, z out of the wall, mm, ring axis at 0.

import * as THREE from "../vendor/three.module.js";
import { BAND, CURVE, FLAT, R0, LEN, PARTS, PART_LEN, ARMS, arms, midOf, partAt, fromV } from "./ring.js";

export const TEX_PAD = 1;           // mm of picture beyond the front, on all sides
const OUT = 55, OUT_ARM = 85;        // mm the parts and the arms move out in the exploded view
const FRONT_Z = 181;                // front face of the ring above the baseplate
// `art` is the room light on the ring: at night it stays a little brighter than the room, so the art can be seen
const day = { room: 0.86, led: 0.42, art: 1.12 }, night = { room: 0.022, led: 1.1, art: 0.48 };

const COMMON = /* glsl */ `
  uniform float uRoom, uLed, uArt, uOpen;
  const vec3 LEDTINT = vec3(1.0, 0.965, 0.90);
  vec3 ringLight(vec3 room, vec3 led) { return room * uArt + led * LEDTINT * uLed; }
  vec3 unpackLight(vec3 room, vec3 led) { return room * uRoom + led * LEDTINT * uLed; }
`;

export async function createView(canvas, parts, base) {
  // one room for each number of arms, with its own light
  const load = (n) => Promise.all([
    fetch(new URL(`scene-${n}.json`, base)).then((r) => r.json()),
    fetch(new URL(`scene-${n}.bin`, base)).then((r) => r.arrayBuffer()),
  ]);
  const [first, boardTex] = await Promise.all([
    load(arms), new THREE.TextureLoader().loadAsync(new URL("board.webp", base).href),
  ]);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const small = matchMedia("(pointer: coarse)").matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 2 : 2));
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 20, 24000);
  const U = { uRoom: { value: day.room }, uLed: { value: day.led }, uArt: { value: day.art }, uOpen: { value: 0 } };

  // --- what the surfaces reflect: the same window and strip light as in the traced scene
  {
    const env = new THREE.Scene(), glow = (v) => new THREE.MeshBasicMaterial({ color: new THREE.Color(v[0], v[1], v[2]), side: THREE.DoubleSide });
    env.add(new THREE.Mesh(new THREE.SphereGeometry(60, 32, 16), glow([0.62, 0.61, 0.6])));
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), glow([0.62, 0.6, 0.57]));
    wall.position.z = -6;
    env.add(wall);
    const light = (p, w, h, v) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow(v));
      m.position.set(...p);
      m.lookAt(0, 0, 0);
      env.add(m);
    };
    light([-13, 14, 15], 11, 8, [18, 17, 15.8]);
    light([19, -1, 9], 3, 15, [7.6, 8.4, 9.2]);
    light([2, 24, 6], 14, 3, [3, 3, 3]);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(env, 0.02, 0.1, 100).texture;
    pm.dispose();
  }

  // A standard material whose diffuse light comes from the traced numbers. `light` sets vec3 baked;
  // reflections get weaker where the traced light is weak, so they do not shine through shadows.
  const lit = (opts, { uniforms = {}, vertex = "", vertexHead = "", head = "", color = "", normal = "", light, emit = "", spec = "1.0" }) => {
    const m = new THREE.MeshStandardMaterial(opts);
    m.customProgramCacheKey = () => vertexHead + vertex + head + color + normal + light + emit + spec;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U, uniforms);
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${vertexHead}`).replace("#include <begin_vertex>", `#include <begin_vertex>\n${vertex}`);
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>\n${COMMON}\n${head}`)
        .replace("#include <color_fragment>", `#include <color_fragment>\n${color}`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${normal}`)
        .replace("#include <lights_fragment_maps>", /* glsl */ `
          vec3 baked = vec3(0.0);
          ${light}
          irradiance += baked * PI;
          float occ = clamp(dot(baked, vec3(0.333)) * 1.5, 0.0, 1.15) * (${spec});
          radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness) * occ;`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${emit}`)
        // a trace of noise against stripes in soft gradients
        .replace("#include <dithering_fragment>", `gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;`);
    };
    return m;
  };

  const paint = [];
  const texSize = (px) => ({ w: Math.round((PART_LEN + 2 * TEX_PAD) * px), h: Math.round((BAND + 2 * TEX_PAD) * px) });
  const px = Math.min(12, (Math.min(renderer.capabilities.maxTextureSize, small ? 1600 : 4096) - 2) / (PART_LEN + 2 * TEX_PAD));
  for (let k = 0; k < PARTS; k++) {
    const { w, h } = texSize(px), cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false;
    t.anisotropy = aniso;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    paint.push({ canvas: cv, ctx: cv.getContext("2d"), texture: t });
  }
  const bodyColor = { value: new THREE.Color(0.1, 0.1, 0.1) }, armColor = { value: new THREE.Color(0.05, 0.051, 0.055) }, armGlow = { value: 0 };

  // Everything that belongs to one number of arms.
  const build = (n, [J, bin]) => {
  const room = new THREE.Group(), pieces = [], { legs, turn } = ARMS[n];
  scene.add(room);
  // --- numbers from the file
  const TYPES = { u1: Uint8Array, u2: Uint16Array, u4: Uint32Array, i1: Int8Array, i2: Int16Array };
  const arr = (d) => new TYPES[d.type](bin, d.at, d.n);
  const lightTex = (g, which, wrap = false) => {
    const a = arr(g[which]), out = new Uint16Array(g.w * g.h * 4);
    for (let i = 0, j = 0; i < a.length; i += 3, j += 4) {
      for (let c = 0; c < 3; c++) out[j + c] = THREE.DataUtils.toHalfFloat((a[i + c] / 65535) ** 2 * 4);
      out[j + 3] = 15360;
    }
    const t = new THREE.DataTexture(out, g.w, g.h, THREE.RGBAFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    if (wrap) t.wrapS = THREE.RepeatWrapping;
    t.needsUpdate = true;
    return t;
  };

  // --- wall
  {
    const g = new THREE.PlaneGeometry(24000, 16000), t = { tRoom: { value: lightTex(J.wall, "room") }, tLed: { value: lightTex(J.wall, "led") } };
    const mat = lit({ color: new THREE.Color(0.62, 0.6, 0.57), roughness: 0.95 }, {
      uniforms: t,
      vertexHead: "varying vec3 vP;", vertex: "vP = position;",
      head: /* glsl */ `varying vec3 vP; uniform sampler2D tRoom, tLed;
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`,
      color: "diffuseColor.rgb *= 0.975 + 0.05 * n2(vP.xy / 90.0) * n2(vP.xy / 31.0 + 7.0);",
      normal: /* glsl */ `{ float px = fwidth(vP.x) + fwidth(vP.y), k = 0.018 * smoothstep(5.0, 1.0, px);
        float a = n2(vP.xy / 5.0), b = n2(vP.xy / 5.0 + vec2(0.2, 0.0)), c = n2(vP.xy / 5.0 + vec2(0.0, 0.2));
        normal = normalize(normal + mat3(viewMatrix) * vec3(a - b, a - c, 0.0) * k * 5.0); }`,
      light: "vec2 q = vP.xy / vec2(3200.0, 2400.0) + 0.5; vec2 far = max(abs(q - 0.5) - 0.5, 0.0); baked = unpackLight(texture2D(tRoom, q).rgb, texture2D(tLed, q).rgb * exp(-8.0 * length(far))) * exp(-1.2 * length(far)); baked *= 1.0 + dot(normal - normalize(vNormal), vec3(-0.6, 0.7, 0.0)) * 1.2;",
      spec: "0.0",
    });
    const m = new THREE.Mesh(g, mat);
    m.position.z = -22;
    room.add(m);
  }

  // --- board
  const boardLight = { tRoom: { value: lightTex(J.board, "room") }, tLed: { value: lightTex(J.board, "led") } };
  const fromBoard = "vec2 q = vP.xy / 452.0 + 0.5; baked = unpackLight(texture2D(tRoom, q).rgb, texture2D(tLed, q).rgb);";
  {
    boardTex.colorSpace = THREE.SRGBColorSpace;
    boardTex.anisotropy = aniso;
    const m = new THREE.Mesh(new THREE.CircleGeometry(225.5, 160), lit({ map: boardTex, roughness: 0.92 }, {
      uniforms: boardLight, vertexHead: "varying vec3 vP;", vertex: "vP = position;", head: "varying vec3 vP; uniform sampler2D tRoom, tLed;", light: fromBoard, spec: "0.35",
    }));
    m.position.z = 50;
    room.add(m);
  }

  // --- surround: black foam round the board, a turned profile
  {
    const { profile, w, h } = J.surround, n = 240, pos = [], nor = [], row = [], idx = [];
    profile.forEach(([r, z, nr, nz], i) => {
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * 2 * Math.PI, x = Math.sin(a), y = Math.cos(a), q = i * (n + 1) + k;
        pos.push(r * x, r * y, z);
        nor.push(nr * x, nr * y, nz);
        row.push(i);
        if (i && k < n) idx.push(q - n - 1, q, q - n, q, q + 1, q - n);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("aRow", new THREE.Float32BufferAttribute(row, 1));
    g.setIndex(idx);
    room.add(new THREE.Mesh(g, lit({ color: new THREE.Color(0.013, 0.013, 0.014), roughness: 0.7, side: THREE.DoubleSide }, {
      uniforms: { tRoom: { value: lightTex(J.surround, "room", true) }, tLed: { value: lightTex(J.surround, "led", true) } },
      vertexHead: "attribute float aRow; varying float vRow; varying vec3 vP;", vertex: "vRow = aRow; vP = position;",
      head: `varying float vRow; varying vec3 vP; uniform sampler2D tRoom, tLed;
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`,
      // fine grain of foam, only close up
      normal: `{ float k = 0.10 * smoothstep(1.1, 0.25, fwidth(vP.x) + fwidth(vP.y)); vec2 p = vP.xy / 0.9; float a = n2(p); normal = normalize(normal + mat3(viewMatrix) * vec3(a - n2(p + vec2(0.5, 0.0)), a - n2(p + vec2(0.0, 0.5)), 0.0) * k); }`,
      light: `vec2 lq = vec2(atan(vP.x, vP.y) / 6.2831853 + ${(0.5 / w).toFixed(6)}, (vRow + 0.5) / ${h.toFixed(1)}); baked = unpackLight(texture2D(tRoom, lq).rgb, texture2D(tLed, lq).rgb);`,
      spec: "0.4",
    })));
  }

  // --- arms, baseplate, wires
  // The file holds the shape of one arm, after the parts that belong to no arm; here it is turned to all its hours.
  const shape = (d) => {
    const step8 = (v) => Math.max(-127, Math.min(127, Math.round(v))); // 128 would turn into -128
    const p = arr(d.pos), n = arr(d.nor), t = arr(d.idx), hours = d.hours || [], fix = d.hours ? d.fixed : d.count, one = p.length / 3 - fix;
    const cut = t.findIndex((i) => i >= fix), nt = cut < 0 ? t.length : cut, at = t.length - nt;
    const pos = new Float32Array(d.count * 3), nor = new Int8Array(d.count * 3), idx = new Uint32Array(nt + at * hours.length), arm = new Uint8Array(d.count);
    for (let i = 0; i < 3 * fix; i++) { pos[i] = p[i] / 50; nor[i] = n[i]; }
    idx.set(t.subarray(0, nt));
    hours.forEach((h, k) => {
      const a = ((h - hours[0]) / 24) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), move = k * one;
      for (let i = fix; i < fix + one; i++) {
        const q = 3 * i, o = 3 * (i + move);
        pos[o] = (p[q] * c + p[q + 1] * s) / 50; pos[o + 1] = (p[q + 1] * c - p[q] * s) / 50; pos[o + 2] = p[q + 2] / 50;
        nor[o] = step8(n[q] * c + n[q + 1] * s); nor[o + 1] = step8(n[q + 1] * c - n[q] * s); nor[o + 2] = n[q + 2];
        arm[i + move] = h;
      }
      for (let i = 0; i < at; i++) idx[nt + k * at + i] = t[nt + i] + move;
    });
    return { pos, nor, idx, arm };
  };
  const mesh = (d, mat) => {
    const g = new THREE.BufferGeometry(), { pos, nor, idx, arm } = shape(d);
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3, true));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    if (d.room) {
      g.setAttribute("aRoom", new THREE.BufferAttribute(arr(d.room), 3, true));
      g.setAttribute("aLed", new THREE.BufferAttribute(arr(d.led), 3, true));
      g.setAttribute("aArm", new THREE.BufferAttribute(arm, 1));
    }
    room.add(new THREE.Mesh(g, mat));
  };
  const perPoint = {
    vertexHead: "uniform float uOpen; attribute float aArm; attribute vec3 aRoom, aLed; varying vec3 vRoom, vLed; varying vec3 vP;", vertex: `vRoom = aRoom * aRoom * 4.0; vLed = aLed * aLed * 4.0; vP = position;
      if (aArm > 0.5) {  // half hours of the clock; an arm slides out in one piece, away from its part of the ring
        float a = aArm / 24.0 * 6.2831853;
        transformed.xy += vec2(sin(a), cos(a)) * ${OUT_ARM.toFixed(1)} * uOpen;
      }`,
    head: "varying vec3 vRoom, vLed, vP;", light: "baked = unpackLight(vRoom, vLed);",
  };
  const pla = new THREE.Color(0.05, 0.051, 0.055);
  // the arms with their foot caps can take another color; the plate they stand on and the camera stay dark
  const armed = (which) => ({
    ...perPoint, uniforms: { uArm: armColor, uGlow: armGlow }, vertexHead: `${perPoint.vertexHead} varying float vArm;`, vertex: `${perPoint.vertex} vArm = ${which};`,
    head: `${perPoint.head} varying float vArm; uniform vec3 uArm; uniform float uGlow;`, color: "diffuseColor.rgb = mix(diffuseColor.rgb, uArm + (1.0 - uArm) * 0.07 * uGlow, vArm);",
    normal: "roughnessFactor = mix(roughnessFactor, 0.48, vArm);",
  });
  mesh(J.mesh.pla, lit({ color: pla, roughness: 0.48 }, armed("step(0.5, aArm)")));
  // black parts of an arm: the caps are the ones near the wall (up to 17 mm), the camera sits above 280 mm
  mesh(J.mesh.black, lit({ color: new THREE.Color(0.012, 0.012, 0.013), roughness: 0.62 }, armed("step(0.5, aArm) * step(position.z, 60.0)")));
  mesh(J.mesh.steel, lit({ color: 0xb9bbbf, roughness: 0.3, metalness: 1 }, perPoint));
  mesh(J.mesh.glass, lit({ color: new THREE.Color(0.02, 0.01, 0.05), roughness: 0.06, metalness: 0.4 }, { ...perPoint, spec: "3.0" }));
  mesh(J.mesh.wire, lit({ color: 0xc9cbd0, roughness: 0.32, metalness: 1, side: THREE.DoubleSide }, {
    uniforms: boardLight, vertexHead: "varying vec3 vP;", vertex: "vP = position;", head: "varying vec3 vP; uniform sampler2D tRoom, tLed;", light: fromBoard, spec: "1.0",
  }));

  mesh(J.mesh.number, lit({ color: 0xf1f0ec, roughness: 0.36 }, {
    uniforms: boardLight, vertexHead: "varying vec3 vP;", vertex: "vP = position;", head: "varying vec3 vP; uniform sampler2D tRoom, tLed;", light: fromBoard, spec: "1.0",
  }));

  // --- LED strip on the inside of the ring
  {
    const g = new THREE.CylinderGeometry(351.6, 351.6, 12, 360, 1, true);
    g.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: U, side: THREE.BackSide,
      vertexShader: "varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `${COMMON} varying vec3 vP; void main() { float on = smoothstep(5.9, 2.5, abs(vP.z)); gl_FragColor = vec4(LEDTINT * (0.12 + (0.13 + 6.0 * uLed) * on * on), 1.0); // brightest in the middle, so its rim behind the ring is no dotted line\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
    }));
    m.position.z = FRONT_Z - 17;
    room.add(m);
  }

  // --- ring: 12 real parts; everything about the front (place, normal, paint, layers, seams) is worked
  //     out per pixel from where it is on the ring, so curves stay round and paint stays sharp
  const ringLight = { tRoom: { value: lightTex(J.ring, "room", true) }, tLed: { value: lightTex(J.ring, "led", true) } };
  const ringMat = (k) => {
    return lit({ color: 0xffffff, roughness: 0.5 }, {
      uniforms: { ...ringLight, tPaint: { value: paint[k].texture }, uBody: bodyColor, uClock: { value: (k + turn) / PARTS } },
      vertexHead: "varying vec3 vP;", vertex: "vP = position;",
      head: /* glsl */ `
        varying vec3 vP; uniform mat3 normalMatrix; uniform sampler2D tRoom, tLed, tPaint; uniform vec3 uBody; uniform float uClock;
        const float R0 = ${R0.toFixed(4)}, BAND = ${BAND.toFixed(5)}, CV = ${CURVE.toFixed(5)}, FLAT = ${FLAT.toFixed(4)}, HALF = ${(PART_LEN / 2).toFixed(5)}, PAD = ${TEX_PAD.toFixed(2)};
        float hash(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
        float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }
        // place on the front: x = v, y = 1 on the front / 0 elsewhere; nrz = normal in (outward, towards the bed)
        void place(float r, float z, out float v, out bool front, out vec2 nrz) {
          front = z < 9.92 && (z < 0.03 || abs(length(vec2(r < R0 ? 355.35 - r : r - 352.1, 9.9 - z)) - 14.0) < 0.12);
          if (z < 0.03) { v = CV + r - 345.45; nrz = vec2(0.0, 1.0); }
          else if (r < R0) { float a = atan(9.9 - z, 355.35 - r); v = 14.0 * a; nrz = vec2(-cos(a), sin(a)); }
          else { float a = atan(9.9 - z, r - 352.1); v = BAND - 14.0 * a; nrz = vec2(cos(a), sin(a)); }
        }`,
      color: /* glsl */ `
        float rr = length(vP.xy), dl = atan(-vP.x, vP.y), uu = dl * R0, vv; bool front; vec2 nrz;
        place(rr, vP.z, vv, front, nrz);
        vec2 rad = vP.xy / rr;
        vec3 face = normalize(cross(dFdx(vP), dFdy(vP)));
        vec2 puv = vec2((uu + HALF + PAD) / (2.0 * (HALF + PAD)), (vv + PAD) / (BAND + 2.0 * PAD));
        vec3 paintC = texture2D(tPaint, puv).rgb;
        vec3 bodyC = uBody;
        diffuseColor.rgb = front ? paintC : bodyC;
        // seam between two parts
        // (the joints are cut a trace off the radius, measured with tools/seam.py)
        float off = !front ? 0.0 : vv < CV ? mix(0.26, 0.22, vv / CV) : vv < CV + FLAT ? mix(0.22, 0.04, (vv - CV) / FLAT) : mix(0.04, 0.0, (vv - CV - FLAT) / CV);
        float gap = HALF - abs(uu - off), fw = fwidth(uu) + 1e-4;
        bool side = front || rr > 366.0;
        float seam = side ? clamp((0.16 + fw * 0.5 - gap) / fw, 0.0, 1.0) * min(1.0, 0.32 / fw) : 0.0;
        diffuseColor.rgb *= 1.0 - 0.8 * seam * (1.0 - uOpen);`,
      normal: /* glsl */ `
        vec3 nP;
        if (front) nP = vec3(rad * nrz.x, -nrz.y);
        else if (abs(face.z) < 0.02 && abs(dot(face.xy, rad)) > 0.99) nP = vec3(rad * sign(dot(normalize(vP - vec3(rad * 356.0, vP.z)).xy, rad)), 0.0);
        else nP = face * (gl_FrontFacing ? 1.0 : 1.0);
        float lay = vP.z / 0.2, lf = fwidth(lay), lk = smoothstep(0.55, 0.12, lf);
        if (side && vP.z > 0.1) {         // printed layers show on the curves and the wall
          vec3 along = vec3(-rad * nrz.y * sign(nrz.x), -abs(nrz.x));
          if (!front) along = vec3(0.0, 0.0, -1.0);
          nP = normalize(nP + along * (0.30 * sin(6.28318 * lay)) * lk);
          diffuseColor.rgb *= 1.0 + (hash(floor(lay)) - 0.5) * 0.05 * smoothstep(1.2, 0.3, lf);
        } else if (front) {               // the flat front has the fine grain of a textured plate
          float gk = smoothstep(0.35, 0.06, fwidth(uu)); vec2 gp = vec2(uu, vv) / 0.28;
          float g0 = grain(gp);
          nP = normalize(nP + vec3(vec2(rad.y, -rad.x) * (g0 - grain(gp + vec2(0.4, 0.0))) + rad * (g0 - grain(gp + vec2(0.0, 0.4))), 0.0) * 0.35 * gk);
        }
        normal = normalize(normalMatrix * nP);
        if (dot(normal, normalize(vViewPosition)) < 0.0 && !front) normal = -normal;`,
      light: /* glsl */ `
        float th = dl / 6.2831853 + uClock + 0.5 / 768.0, row;
        if (front) row = vv < CV ? 3.0 + 12.0 * vv / CV : vv < CV + FLAT ? 15.0 + 12.0 * (vv - CV) / FLAT : 27.0 + 12.0 * (vv - CV - FLAT) / CV;
        else row = rr > 360.0 ? 39.0 + 8.0 * (vP.z - 9.9) / 17.55 : 3.0 - 3.0 * (vP.z - 9.9) / 1.35;
        vec2 lq = vec2(th, (clamp(row, 0.0, 47.0) + 0.5) / 48.0);
        if (front || rr > 366.0 || (rr < 341.5 && vP.z < 11.3)) {
          // the edge between flat and curve must stay an edge: do not mix across it
          baked = ringLight(texture2D(tRoom, lq).rgb, texture2D(tLed, lq).rgb);
        } else if (rr < 353.5) baked = vec3(0.18) * uArt + LEDTINT * uLed * 1.6;
        else baked = vec3(0.12) * uArt + LEDTINT * uLed * 0.08;
        // the ends of two parts stand 0.06 mm apart: no light gets in there
        if (!front && abs(abs(uu) - HALF) < 0.6 && abs(dot(face.xy, rad)) < 0.3 && abs(face.z) < 0.3) baked *= mix(0.05, 1.0, uOpen);`,
    });
  };
  {
    const geo = (p) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(p.pos, 3));
      g.setIndex(new THREE.BufferAttribute(p.tri, 1));
      g.computeVertexNormals();
      return g;
    };
    const leg = geo(parts.leg), plain = geo(parts.plain);
    for (let k = 0; k < PARTS; k++) {
      const m = new THREE.Mesh(legs.includes(k) ? leg : plain, ringMat(k)), a = ((k + turn) / PARTS) * 2 * Math.PI;
      // from lying face down on the bed to facing the player, then clockwise to its place
      m.matrixAutoUpdate = false;
      m.matrix.makeRotationZ(-a).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).setPosition(0, 0, FRONT_Z);
      pieces.push({ m, x: Math.sin(a), y: Math.cos(a) });
      room.add(m);
    }
  }

  // the arms once more, one by one, to find out whether the pointer is on them; made when first needed
  let solid = null;
  const armShapes = () => (solid ||= legs.map((k) => {
    const pos = [], a = midOf(k) / LEN, half = Math.round(a * 24);
    for (const d of [J.mesh.pla, J.mesh.black]) { const { pos: p, idx: i, arm: w } = shape(d); for (let t = 0; t < i.length; t += 3) if (w[i[t]] === half) for (let q = 0; q < 3; q++) pos.push(p[3 * i[t + q]], p[3 * i[t + q] + 1], p[3 * i[t + q] + 2]); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
    return { m: new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), x: Math.sin(a * 2 * Math.PI), y: Math.cos(a * 2 * Math.PI) };
  }));
  return { room, pieces, armShapes };
  };
  const rooms = { [arms]: build(arms, first) };
  let now = rooms[arms];

  // --- place on the ring <-> place on the screen
  const point = (u, v, lift = 0) => {
    const a = (u / LEN) * 2 * Math.PI, p = fromV(Math.min(BAND, Math.max(0, v))), r = p.r + p.nr * lift;
    const o = cam.open * OUT, b = (midOf(partAt(u)) / LEN) * 2 * Math.PI;
    return new THREE.Vector3(r * Math.sin(a) + o * Math.sin(b), r * Math.cos(a) + o * Math.cos(b), FRONT_Z - p.z - p.nz * lift);
  };
  const normalAt = (u, v) => {
    const a = (u / LEN) * 2 * Math.PI, p = fromV(Math.min(BAND, Math.max(0, v)));
    return new THREE.Vector3(p.nr * Math.sin(a), p.nr * Math.cos(a), -p.nz);
  };
  const ray = new THREE.Raycaster(), tmp = new THREE.Vector2();
  // march to the round front; null when the pointer is not on it
  const pick = (x, y, slack = 0) => {
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(tmp.set(((x - b.left) / b.width) * 2 - 1, 1 - ((y - b.top) / b.height) * 2), camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    if (d.z > -1e-4) return null;
    if (cam.open > 0.01) { // parts stand apart: look at each one as if it were in its place
      for (let k = 0; k < PARTS; k++) {
        const b = (midOf(k) / LEN) * 2 * Math.PI, q = march(o.x - cam.open * OUT * Math.sin(b), o.y - cam.open * OUT * Math.cos(b), o.z, d, slack);
        if (q && partAt(q.u) === k) return q;
      }
      return null;
    }
    return march(o.x, o.y, o.z, d, slack);
  };
  const march = (ox, oy, oz, d, slack) => {
    let best = null;
    const t0 = (FRONT_Z + 1 - oz) / d.z, t1 = (FRONT_Z - 12 - oz) / d.z;
    for (let i = 0; i <= 90; i++) {
      const t = t0 + ((t1 - t0) * i) / 90, X = ox + d.x * t, Y = oy + d.y * t, Z = FRONT_Z - (oz + d.z * t), r = Math.hypot(X, Y);
      const inside = r > 341.35 - slack && r < 366.1 + slack && Z > -0.05 && (Z > 9.9 || (r >= 345.45 && r <= 362) || Math.hypot(r < R0 ? 355.35 - r : r - 352.1, 9.9 - Z) < 14.05 + slack);
      if (!inside) continue;
      const v = Z < 0.2 && r > 345.45 && r < 362 ? CURVE + r - 345.45 : r < R0 ? 14 * Math.atan2(Math.max(0, 9.9 - Z), 355.35 - r) : BAND - 14 * Math.atan2(Math.max(0, 9.9 - Z), r - 352.1);
      best = { u: ((Math.atan2(X, Y) / (2 * Math.PI)) * LEN + LEN) % LEN, v: Math.min(BAND, Math.max(0, v)) };
      break;
    }
    return best;
  };
  // is the pointer on an arm? ring: what pick() found there; the nearer of the two counts
  const onArm = (x, y, ring) => {
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(tmp.set(((x - b.left) / b.width) * 2 - 1, 1 - ((y - b.top) / b.height) * 2), camera);
    const far = ring ? point(ring.u, ring.v).distanceTo(camera.position) : Infinity;
    return now.armShapes().some(({ m, x, y }) => {
      m.position.set(x * OUT_ARM * cam.open, y * OUT_ARM * cam.open, 0);
      m.updateMatrixWorld();
      return ray.intersectObject(m).some((h) => h.distance < far);
    });
  };
  const project = (u, v, lift = 0.2) => {
    const p = point(u, v, lift), facing = normalAt(u, v).dot(camera.position.clone().sub(p)) > 0;
    p.project(camera);
    return { x: ((p.x + 1) / 2) * canvas.clientWidth, y: ((1 - p.y) / 2) * canvas.clientHeight, facing };
  };

  // --- camera: near = 0 shows everything, 1 is a hand's width away from the ring at clock angle `at`
  // roll turns the picture, so that a word at the side can be read level
  const cam = { at: 0, near: 0, yaw: -0.42, pitch: 0.16, roll: 0, open: 0, room: { top: 0, bottom: 0 } }, goal = structuredClone(cam);
  const full = new THREE.Vector3(), close = new THREE.Vector3();
  let farthest = 3000;
  const placeCamera = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight, aspect = w / h;
    const hv = Math.tan((camera.fov * Math.PI) / 360), usable = Math.max(0.3, 1 - (cam.room.top + cam.room.bottom) / h);
    const wide = 1 + 0.17 * cam.open, fit = Math.max((415 * wide) / (hv * usable), ((aspect < 1 ? 470 : 425) * wide) / (hv * aspect)) * 1.03;
    farthest = fit;
    const n = 1 - (1 - cam.near) ** 1.0, e = n * n * (3 - 2 * n), dist = Math.exp(Math.log(fit) * (1 - e) + Math.log(250) * e);
    const a = cam.at, R = R0 + cam.open * OUT, focus = new THREE.Vector3(R * Math.sin(a), R * Math.cos(a), FRONT_Z - 2), mid = new THREE.Vector3(0, 0, 110);
    full.copy(mid).lerp(focus, 1 - (1 - e) ** 2.8);
    const y = cam.yaw, p = cam.pitch;
    close.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
    camera.position.copy(full).addScaledVector(close, dist);
    camera.position.z = Math.max(camera.position.z, 60);
    camera.up.set(Math.sin(cam.roll), Math.cos(cam.roll), 0);
    camera.lookAt(full);
    // keep the ring in the middle of the free space between the bars
    const shift = ((cam.room.bottom - cam.room.top) / 2) * (1 - e * 0.5);
    camera.setViewOffset(w, h, 0, shift, w, h);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };

  let lamp = { ...day }, lampGoal = day, dirty = true, last = 0, raf = 0;
  const listeners = [];
  const wake = () => {
    dirty = true;
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016), k = calm.matches ? 1 : 1 - Math.exp(-dt * 11);
    last = t;
    let moving = false;
    const step = (o, g, key, eps, f = k) => {
      const d = g[key] - o[key];
      if (Math.abs(d) > eps) (o[key] += d * f), (moving = true);
      else o[key] = g[key];
    };
    for (const [key, eps] of [["at", 1e-4], ["near", 1e-4], ["yaw", 1e-4], ["pitch", 1e-4], ["roll", 1e-4]]) step(cam, goal, key, eps);
    step(cam, goal, "open", 1e-3, k * 0.6);
    U.uOpen.value = cam.open;
    for (const p of now.pieces) p.m.matrix.setPosition(p.x * OUT * cam.open, p.y * OUT * cam.open, FRONT_Z);
    step(cam.room, goal.room, "top", 0.3);
    step(cam.room, goal.room, "bottom", 0.3);
    step(lamp, lampGoal, "room", 1e-3, k * 0.45);
    step(lamp, lampGoal, "led", 1e-3, k * 0.45);
    step(lamp, lampGoal, "art", 1e-3, k * 0.45);
    U.uRoom.value = lamp.room;
    U.uLed.value = lamp.led;
    U.uArt.value = lamp.art;
    placeCamera();
    renderer.render(scene, camera);
    for (const f of listeners) f();
    dirty = moving;
    if (moving) raf = requestAnimationFrame(frame);
  };
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    wake();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  return {
    paint, px, goal, cam, wake, pick, onArm, project,
    onFrame: (f) => listeners.push(f),
    setBody: (hex) => (bodyColor.value.set(hex), wake()),
    setArms: (hex) => (armColor.value.set(hex), wake()),
    glowArms: (on) => { if (armGlow.value !== +on) { armGlow.value = +on; wake(); } },
    setNight: (on, now = false) => {
      lampGoal = on ? night : day;
      if (now) lamp = { ...lampGoal };
      wake();
    },
    // get the room for n arms ready, then show it
    prepare: async (n) => (rooms[n] ||= build(n, await load(n))),
    show: (n) => {
      now = rooms[n];
      for (const r of Object.values(rooms)) r.room.visible = r === now;
      wake();
    },
    painted: (k) => (paint[k].texture.needsUpdate = true),
    // how near the camera goes to show so many mm from side to side
    nearFor: (mm) => {
      const hv = Math.tan((camera.fov * Math.PI) / 360), dist = Math.max(250, mm / (2 * hv * (canvas.clientWidth / canvas.clientHeight)));
      const e = Math.min(1, Math.max(0, Math.log(farthest / dist) / Math.log(farthest / 250)));
      let a = 0, b = 1;
      for (let i = 0; i < 20; i++) { const n = (a + b) / 2; n * n * (3 - 2 * n) < e ? (a = n) : (b = n); }
      return Math.min(0.95, a);
    },
    // mm on the ring per screen pixel around a place
    scaleAt: (u, v) => {
      const a = project(u - 2, v), b = project(u + 2, v);
      return 4 / Math.max(0.01, Math.hypot(a.x - b.x, a.y - b.y));
    },
    picture: async (w, h) => {
      const old = renderer.getPixelRatio(), s = [canvas.clientWidth, canvas.clientHeight], room = { ...cam.room };
      cam.room.top = cam.room.bottom = 0;
      placeCamera();
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      camera.clearViewOffset();
      camera.aspect = w / h;
      camera.zoom = cam.near < 0.1 ? 0.84 : 1; // room for the arms at the sides
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
      camera.zoom = 1;
      Object.assign(cam.room, room);
      renderer.setPixelRatio(old);
      renderer.setSize(...s, false);
      wake();
      return blob;
    },
  };
}

// The room: ring, arms, board and wall with light that was traced beforehand (tools/bake.py), so only
// reflections are worked out live. Directions: x right, y up, z out of the wall, mm, ring axis at 0.

import * as THREE from "../vendor/three.module.js";
import { BAND, CURVE, FLAT, R0, LEN, PARTS, arms, way, within, loadParts, parts, midOf, lenOf, partAt, partList, kindOf, placeOf, outOf, wayAt, wayFrom, fromAngle, fromV, sceneOf, line, FLAT_IN, LINE_IN, LINE_OUT } from "./ring.js";
import { MOST } from "./wled.js";
import { fillers, grownAt } from "./lit.js";
import { gunzipSync } from "../vendor/fflate.module.js";

export const TEX_PAD = 1;           // mm of picture beyond the front, on all sides
const OUT = 55, OUT_ARM = 85, OUT_BACK = 45;        // mm the parts and the arms move out in the exploded view, and the back halves of the WLED ring towards the wall
const RAD = Math.PI / 180, FRONT_Z = 181;                // front face of the ring above the baseplate
// `art` is the room light on the ring: at night it stays a little brighter than the room, so the art can be seen
const day = { room: 0.86, led: 0.42, art: 1.12 }, night = { room: 0.022, led: 1.1, art: 0.48 };

const COMMON = /* glsl */ `
  uniform float uRoom, uLed, uArt, uOpen, uSide, uAurora, uTime; uniform vec3 uLight;
  const vec3 LEDTINT = vec3(1.0, 0.965, 0.90);
  vec3 ringLight(vec3 room, vec3 led) { return room * uArt + led * LEDTINT * uLed; }
  vec3 unpackLight(vec3 room, vec3 led) { return room * uRoom + led * LEDTINT * uLed; }
  // light of the WLED ring at an angle (clockwise from the top): one color, or northern lights that drift slowly
  vec3 glowAt(float a) {
    if (uAurora < 0.5) return uLight;
    float w = 0.5 + 0.5 * sin(a * 2.0 - uTime * 0.31 + 1.1 * sin(a + uTime * 0.17)), p = 0.5 + 0.5 * sin(a + uTime * 0.23 + 0.9 * sin(a * 2.0 - uTime * 0.13) + 2.0);
    vec3 c = mix(vec3(0.02, 0.85, 0.30), vec3(0.01, 0.50, 0.85), smoothstep(0.15, 0.75, w));
    c = mix(c, vec3(0.38, 0.05, 0.90), smoothstep(0.5, 0.95, p));
    c = mix(c, vec3(0.85, 0.06, 0.45), 0.7 * smoothstep(0.75, 1.0, p * w + 0.12));
    return c * (0.82 + 0.18 * sin(a * 5.0 + uTime * 0.47 + 2.0 * sin(a * 3.0 - uTime * 0.29)));
  }
`;

// Inside the Setup Builder nothing is drawn here: `see` is its picture, which follows this camera and shows this paint. Places, pointer
// and camera work as always. see = { draw(camera), lift(position), painted(part), body(color), closed(list, line), lit(areas), glow(color, side) }
const BLIND = { capabilities: { maxTextureSize: 4096, getMaxAnisotropy: () => 1 }, setPixelRatio() {}, setSize() {}, initTexture() {}, async compileAsync() {} };
export async function createView(canvas, base, see = null) {
  // one room for each layout of the arms, with its own light
  const load = (n) => see ? loadParts(n).then(() => []) : Promise.all([
    fetch(new URL(`scene-${sceneOf(n)}.json`, base)).then((r) => r.json()),
    fetch(new URL(`scene-${sceneOf(n)}.bin`, base)).then((r) => r.arrayBuffer()),
    loadParts(n),
  ]);
  // the arm in the other two lengths: how far each of its points moves and its new normal (tools/make_lengths.py)
  const loadLengths = async () => {
    const [J, z] = await Promise.all([fetch(new URL("lengths.json", base)).then((r) => r.json()), fetch(new URL("lengths.bin", base)).then((r) => r.arrayBuffer())]), b = gunzipSync(new Uint8Array(z));
    const arr = (d) => new (d.type === "i2" ? Int16Array : Int8Array)(b.buffer, b.byteOffset + d.at, d.n);
    return Object.fromEntries(Object.entries(J.sizes).map(([k, mats]) => [k, Object.fromEntries(Object.entries(mats).map(([m, d]) => [m, { move: arr(d.move), nor: arr(d.nor) }]))]));
  };
  const [first, lengths, boardTex] = await Promise.all([
    load(arms), ...(see ? [] : [loadLengths(), new THREE.TextureLoader().loadAsync(new URL("board.webp", base).href)]),
  ]);
  const renderer = see ? { ...BLIND } : new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const small = matchMedia("(pointer: coarse)").matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 2 : 2));
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 20, 24000);
  const U = { uRoom: { value: day.room }, uLed: { value: day.led }, uArt: { value: day.art }, uOpen: { value: 0 },
    // WLED ring: color of its light, and where the line in the front is closed (middle and half the length, mm; -1 = nothing)
    uLight: { value: new THREE.Color(0, 0, 0) }, uAurora: { value: 0 }, uTime: { value: 0 }, uSide: { value: 1 }, uShut: { value: Array.from({ length: MOST }, () => new THREE.Vector2(0, -1)) } };

  // --- what the surfaces reflect: the same window and strip light as in the traced scene
  if (!see) {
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

  // The pictures on the parts, twice: while the layout changes the old ring keeps its own.
  const sets = [[], []];
  let paint = sets[0];
  const widest = Math.min(renderer.capabilities.maxTextureSize, small ? 1600 : 4096) - 2;
  // the picture of a part, as long as the part is on this ring
  const fit = (k) => {
    const mm = lenOf(k) + 2 * TEX_PAD, px = Math.min(12, widest / mm), w = Math.round(mm * px), h = Math.round((BAND + 2 * TEX_PAD) * px), { canvas: c, texture } = paint[k];
    if (c.width === w && c.height === h) return;
    c.width = w; c.height = h;
    texture.dispose();
  };
  for (const set of sets) for (let k = 0; k < PARTS; k++) {
    const cv = document.createElement("canvas"), t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false;
    t.anisotropy = aniso;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    set.push({ canvas: cv, ctx: cv.getContext("2d"), texture: t });
  }
  partList().forEach(fit);
  const bodyColor = { value: new THREE.Color(0.1, 0.1, 0.1) }, armColor = { value: new THREE.Color(0.05, 0.051, 0.055) }, armGlow = { value: 0 };
  const armLength = { value: new THREE.Vector2() }; // how much of Small and of Large; 0, 0 = Medium, as in the files of the rooms

  let armSize = "medium", growth = null; // growth: on the way to another length, { from, to, t }
  const shapes = {};                 // the parts as three.js wants them, shared by all layouts
  // Everything that belongs to one layout of the arms.
  const build = (n, data) => within(n, () => buildRoom(data));
  const buildRoom = ([J, bin]) => {
  const room = new THREE.Group(), pieces = [], backs = [], paints = [], lights = [], { legs, turn, shape: special, wled } = way;
  // where the arms are while the layout changes, by half hours of the clock: turned by (radians), moved out by, foot of
  // the baseplate drawn in by (mm)
  const move = Array.from({ length: 25 }, () => new THREE.Vector3());
  room.visible = false;              // only frame() shows a room
  if (see) return { name: arms, room, pieces, backs, armShapes: () => [], paints, lights, move, hours: legs.map((k) => Math.round(((k + turn) / PARTS) * 24) || 24) };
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
    lights.push(t);
    return t;
  };

  // how far a place on the wall is beyond the ring; part: how much of the light goes that way. Beside the opening the band has ended, and
  // it only shines away from the middle.
  const beyond = () => { const f = (x) => x.toFixed(5), W = 366.1 - R0, t = ((way.tip || 0) * Math.PI) / 180; return /* glsl */ `
        float beyond(vec2 p, out float part) {
          part = 1.0; ${way.base ? "p = -p;" : ""}
          ${special === "flat" ? `if (p.y > 0.0) {
            float X = abs(p.x), w = atan(X - ${f(way.cx)}, p.y - ${f(way.y - way.q)});
            if (X <= ${f(way.cx)}) return p.y - ${f(way.y + W)};
            if (w < ${f(way.a)}) return length(vec2(X - ${f(way.cx)}, p.y - ${f(way.y - way.q)})) - ${f(way.q + W)};
          }` : `if (atan(abs(p.x), p.y) < ${f(t)}) {
            vec2 c = vec2(${f(Math.sin(t))}, ${f(Math.cos(t))}), o = vec2(abs(p.x), p.y) - c * ${f(R0)}; float d = length(o);
            part = max(0.0, dot(o, c) / max(d, 1e-3)); return d - ${f(W)};
          }`}
          return length(p) - 366.1;
        }`; };

  // --- wall
  {
    const g = new THREE.PlaneGeometry(24000, 16000), t = { tRoom: { value: lightTex(J.wall, "room") }, tLed: { value: lightTex(J.wall, "led") } };
    const mat = lit({ color: new THREE.Color(0.62, 0.6, 0.57), roughness: 0.95 }, {
      uniforms: t,
      vertexHead: "varying vec3 vP;", vertex: "vP = position;",
      head: /* glsl */ `varying vec3 vP; uniform sampler2D tRoom, tLed; ${wled && special ? beyond() : ""}
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`,
      color: "diffuseColor.rgb *= 0.975 + 0.05 * n2(vP.xy / 90.0) * n2(vP.xy / 31.0 + 7.0);",
      normal: /* glsl */ `{ float px = fwidth(vP.x) + fwidth(vP.y), k = 0.018 * smoothstep(5.0, 1.0, px);
        float a = n2(vP.xy / 5.0), b = n2(vP.xy / 5.0 + vec2(0.2, 0.0)), c = n2(vP.xy / 5.0 + vec2(0.0, 0.2));
        normal = normalize(normal + mat3(viewMatrix) * vec3(a - b, a - c, 0.0) * k * 5.0); }`,
      light: "vec2 q = vP.xy / vec2(3200.0, 2400.0) + 0.5; vec2 far = max(abs(q - 0.5) - 0.5, 0.0); baked = unpackLight(texture2D(tRoom, q).rgb, texture2D(tLed, q).rgb * exp(-8.0 * length(far))) * exp(-1.2 * length(far));" + (!wled ? "" : `
        // light of the clear band outside, worked out here as a long lamp 189 mm in front of the wall (not traced: no shadows)
        float far1 = 1.0, x = ${!special ? "length(vP.xy) - 366.0" : "beyond(vP.xy, far1)"}; x = max(x, 0.0);
        float lamp = far1 * 2.598 * x * 189.0 * 189.0 / pow(x * x + 189.0 * 189.0, 1.5);
        // the farther from the ring, the more of it shines there: colors run into each other
        float wa = atan(vP.x, vP.y), ws = 0.1 + 0.3 * min(1.0, x / 700.0);
        baked += (glowAt(wa) * 0.3 + (glowAt(wa - ws) + glowAt(wa + ws)) * 0.22 + (glowAt(wa - 2.0 * ws) + glowAt(wa + 2.0 * ws)) * 0.13) * uSide * lamp * 0.55;`) + " baked *= 1.0 + dot(normal - normalize(vNormal), vec3(-0.6, 0.7, 0.0)) * 1.2;",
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
  // `name` of an arm part: what it needs for the other lengths, the same for each arm (turned to its hour in the shader)
  const mesh = (d, mat, name) => {
    const g = new THREE.BufferGeometry(), { pos, nor, idx, arm } = shape(d);
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3, true));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    if (d.room) {
      g.setAttribute("aRoom", new THREE.BufferAttribute(arr(d.room), 3, true));
      g.setAttribute("aLed", new THREE.BufferAttribute(arr(d.led), 3, true));
      g.setAttribute("aArm", new THREE.BufferAttribute(arm, 1));
      // the baseplate: every point goes with the arm next to it; what gets out of shape is behind the board
      const foot = new Uint8Array(arm.length), hours = legs.map((k) => Math.round(((k + turn) / PARTS) * 24) || 24);
      for (let i = 0; i < foot.length; i++) if (!arm[i]) {
        const h = (Math.atan2(pos[3 * i], pos[3 * i + 1]) / Math.PI) * 12, off = (a) => Math.abs(((a - h + 60) % 24) - 12);
        foot[i] = hours.reduce((a, b) => (off(b) < off(a) ? b : a));
      }
      g.setAttribute("aFoot", new THREE.BufferAttribute(foot, 1));
      for (const [k, size] of [["low", "Small"], ["long", "Large"]]) {
        const { move: by, nor: n } = lengths[k][name], B = new Int16Array(arm.length * 3), N = new Int8Array(arm.length * 3);
        for (let i = d.fixed * 3; i < B.length; i += by.length) { B.set(by, i); N.set(n, i); }
        g.setAttribute(`a${size}`, new THREE.BufferAttribute(B, 3));
        g.setAttribute(`a${size}N`, new THREE.BufferAttribute(N, 3, true));
      }
    }
    room.add(new THREE.Mesh(g, mat));
  };
  const perPoint = {
    uniforms: { uMove: { value: move }, uLength: armLength },
    vertexHead: "uniform float uOpen; uniform vec3 uMove[25]; uniform vec2 uLength; attribute vec3 aSmall, aSmallN, aLarge, aLargeN; attribute float aArm, aFoot; attribute vec3 aRoom, aLed; varying vec3 vRoom, vLed; varying vec3 vP;", vertex: `vRoom = aRoom * aRoom * 4.0; vLed = aLed * aLed * 4.0; vP = position;
      {                  // half hours of the clock; an arm slides out in one piece, away from its part of the ring
        bool isArm = aArm > 0.5; float hour = isArm ? aArm : aFoot, held = isArm ? 1.0 : smoothstep(120.0, 300.0, length(position.xy));
        if (isArm) {     // the other lengths are for an arm at 9 o'clock
          float w = (hour - 18.0) / 24.0 * 6.2831853; mat2 there = mat2(cos(w), -sin(w), sin(w), cos(w));
          vec3 by = (aSmall * uLength.x + aLarge * uLength.y) / 50.0, n = aSmallN * uLength.x + aLargeN * uLength.y;
          transformed += vec3(there * by.xy, by.z);
          objectNormal = normalize(objectNormal * (1.0 - uLength.x - uLength.y) + vec3(there * n.xy, n.z));
        }
        vec3 mv = uMove[int(hour + 0.5)]; float by = mv.x * held, a = hour / 24.0 * 6.2831853 + mv.x, c = cos(by), s = sin(by);
        mat2 turned = mat2(c, -s, s, c);
        transformed.xy = turned * transformed.xy + vec2(sin(a), cos(a)) * (isArm ? ${OUT_ARM.toFixed(1)} * uOpen + mv.y : -mv.z * held);
        vNormal = normalize(normalMatrix * vec3(turned * objectNormal.xy, objectNormal.z));
      }`,
    head: "varying vec3 vRoom, vLed, vP;", light: "baked = unpackLight(vRoom, vLed);",
  };
  const pla = new THREE.Color(0.05, 0.051, 0.055);
  // the arms with their foot caps can take another color; the plate they stand on and the camera stay dark
  const armed = (which) => ({
    ...perPoint, uniforms: { ...perPoint.uniforms, uArm: armColor, uGlow: armGlow }, vertexHead: `${perPoint.vertexHead} varying float vArm;`, vertex: `${perPoint.vertex} vArm = ${which};`,
    head: `${perPoint.head} varying float vArm; uniform vec3 uArm; uniform float uGlow;`, color: "diffuseColor.rgb = mix(diffuseColor.rgb, uArm + (1.0 - uArm) * 0.07 * uGlow, vArm);",
    normal: "roughnessFactor = mix(roughnessFactor, 0.48, vArm);",
  });
  mesh(J.mesh.pla, lit({ color: pla, roughness: 0.48 }, armed("step(0.5, aArm)")), "pla");
  // black parts of an arm: the caps are the ones near the wall (up to 17 mm), the camera sits above 280 mm
  mesh(J.mesh.black, lit({ color: new THREE.Color(0.012, 0.012, 0.013), roughness: 0.62 }, armed("step(0.5, aArm) * step(position.z, 60.0)")), "black");
  mesh(J.mesh.steel, lit({ color: 0xb9bbbf, roughness: 0.3, metalness: 1 }, perPoint), "steel");
  mesh(J.mesh.glass, lit({ color: new THREE.Color(0.02, 0.01, 0.05), roughness: 0.06, metalness: 0.4 }, { ...perPoint, spec: "3.0" }), "glass");
  mesh(J.mesh.wire, lit({ color: 0xc9cbd0, roughness: 0.32, metalness: 1, side: THREE.DoubleSide }, {
    uniforms: boardLight, vertexHead: "varying vec3 vP;", vertex: "vP = position;", head: "varying vec3 vP; uniform sampler2D tRoom, tLed;", light: fromBoard, spec: "1.0",
  }));

  mesh(J.mesh.number, lit({ color: 0xf1f0ec, roughness: 0.36 }, {
    uniforms: boardLight, vertexHead: "varying vec3 vP;", vertex: "vP = position;", head: "varying vec3 vP; uniform sampler2D tRoom, tLed;", light: fromBoard, spec: "1.0",
  }));

  // --- LED strip on the inside of the ring
  {
    let g;
    if (!special) { g = new THREE.CylinderGeometry(351.6, 351.6, 12, 360, 1, true); g.rotateX(Math.PI / 2); }
    else {                           // along the way of the ring; an open one has it from end to end
      const a = way.tip ? 13 : 0, n = 480, pos = [], idx = [];
      for (let i = 0; i <= n; i++) {
        const p = wayAt(a + ((LEN - 2 * a) * i) / n), d = 351.6 - R0;
        for (const z of [-6, 6]) pos.push(p.x + d * p.nx, p.y + d * p.ny, z);
        if (i < n) { const q = 2 * i; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      }
      g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
    }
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
  // On the other rings the way is not a circle: this finds the place along it, how far out, and which way is outwards.
  // The round end of an open ring turns the outer side of the front once around.
  const f = (x) => x.toFixed(6), tip = way.tip ? (way.tip * Math.PI) / 180 : 0, START = way.tip ? 366.1 - R0 : 0;
  const along = !special ? "" : /* glsl */ `
        uniform vec4 uTurn; uniform vec2 uAt; uniform float uMid;
        const float LEN = ${f(LEN)};
        float glowA = 0.0;           // angle from the top, for the color of the light
        void find(vec2 bed, out float uu, out float rr, out vec2 rad, out float th, out float cap, out float lead) {
          vec2 q = bed + uAt, p = ${way.base ? "-" : ""}vec2(-q.x * uTurn.x + q.y * uTurn.y, q.x * uTurn.y + q.y * uTurn.x), n; // from the start of the strip
          float a = atan(p.x, p.y), u, d; if (a < 0.0) a += 6.283185307; glowA = a + ${f((way.base * Math.PI) / 180)};
          u = LEN * 0.5 + (a - 3.141592654) * R0; d = length(p) - R0; n = normalize(p); cap = 0.0; lead = 0.0;
          ${special === "flat" ? `if (p.y > 0.0) {
            float s = p.x < 0.0 ? -1.0 : 1.0, X = abs(p.x), t = -1.0, w = atan(X - ${f(way.cx)}, p.y - ${f(way.y - way.q)});
            if (X <= ${f(way.cx)}) { t = X; d = p.y - ${f(way.y)}; n = vec2(0.0, 1.0); }
            else if (w < ${f(way.a)}) { t = ${f(way.cx)} + w * ${f(way.q)}; d = length(vec2(X - ${f(way.cx)}, p.y - ${f(way.y - way.q)})) - ${f(way.q)}; n = vec2(s * sin(w), cos(w)); }
            if (t >= 0.0) u = s > 0.0 ? t : LEN - t;
          }
          th = u / LEN + 0.5 / 768.0;` : `float e = u < LEN * 0.5 ? 1.0 : -1.0;
          if (u < ${f(START)} || u > LEN - ${f(START)}) {
            vec2 c = R0 * vec2(e * ${f(Math.sin(tip))}, ${f(Math.cos(tip))}), o = p - c;
            float before = d; d = length(o); lead = 0.5 - 0.5 * dot(o / max(d, 1e-4), normalize(c)); n = o / max(d, 1e-4); cap = 1.0;
          }
          th = clamp((u - ${f(START)}) / (LEN - ${f(2 * START)}), 0.0, 1.0) * ${f(767 / 768)} + 0.5 / 768.0;`}
          uu = mod(u - uMid + 0.5 * LEN, LEN) - 0.5 * LEN; rr = R0 + d;
          ${way.base ? "n = -n;" : ""}
          rad = vec2(-(n.x * uTurn.x - n.y * uTurn.y), n.x * uTurn.y + n.y * uTurn.x);
        }`;
  // b: a back half of the WLED ring; it stands right behind the arm, a front half a quarter of a part further round
  const ringMat = (k, b = null) => {
    paints[k] ||= { value: paint[k].texture };
    const back = !!b, p = b || way.parts[k], mid = special ? (p.a + p.b) / 2 : midOf(k), s0 = b ? (b.place * Math.PI) / 180 : placeOf(k), [ox, oy] = parts[p.kind].at || [0, 0], half = (p.b - p.a) / 2, own = !special ? {} : {
      uTurn: { value: new THREE.Vector4(Math.cos(s0), Math.sin(s0), 0, 0) }, uAt: { value: new THREE.Vector2(ox, oy) },
    };
    return lit({ color: 0xffffff, roughness: 0.5 }, {
      uniforms: { ...ringLight, tPaint: paints[k], uBody: bodyColor, uClock: { value: (k + turn + (wled && !back ? way.off / 30 : 0)) / PARTS }, uMid: { value: mid }, uHalf: { value: half }, uSeam: { value: new THREE.Vector2(way.tip && p.a === 0 ? 0 : 1, way.tip && p.b === LEN ? 0 : 1) }, ...own },
      vertexHead: "varying vec3 vP;", vertex: "vP = position;",
      head: /* glsl */ `
        varying vec3 vP; uniform mat3 normalMatrix; uniform sampler2D tRoom, tLed, tPaint; uniform vec3 uBody; uniform float uClock, uHalf; uniform vec2 uSeam;
        const float R0 = ${R0.toFixed(4)}, BAND = ${BAND.toFixed(5)}, CV = ${CURVE.toFixed(5)}, FLAT = ${FLAT.toFixed(4)}, PAD = ${TEX_PAD.toFixed(2)};
        float hash(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
        float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        ${wled ? `uniform vec2 uShut[${MOST}]; ${special ? "" : "uniform float uMid; "}float clearAt = 0.0; vec3 glowC = vec3(0.0);` : ""}
        float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }
        // place on the front: x = v, y = 1 on the front / 0 elsewhere; nrz = normal in (outward, towards the bed)
        void place(float r, float z, out float v, out bool front, out vec2 nrz) {
          front = z < 9.92 && (z < 0.03 || abs(length(vec2(r < R0 ? 355.35 - r : r - 352.1, 9.9 - z)) - 14.0) < 0.12);
          if (z < 0.03) { v = CV + r - 345.45; nrz = vec2(0.0, 1.0); }
          else if (r < R0) { float a = atan(9.9 - z, 355.35 - r); v = 14.0 * a; nrz = vec2(-cos(a), sin(a)); }
          else { float a = atan(9.9 - z, r - 352.1); v = BAND - 14.0 * a; nrz = vec2(cos(a), sin(a)); }
        }${along}`,
      color: /* glsl */ `
        float vv; bool front; vec2 nrz;
        ${special ? "float rr, uu, th, cap, lead; vec2 rad; find(vP.xy, uu, rr, rad, th, cap, lead);" : "float rr = length(vP.xy), dl = atan(-vP.x, vP.y), uu = dl * R0; vec2 rad = vP.xy / rr;"}
        place(rr, vP.z, vv, front, nrz);
        vec3 face = normalize(cross(dFdx(vP), dFdy(vP)));
        bool rim = !front && vP.z < 9.92 && rr > 362.0 && (abs(dot(face.xy, rad)) > 0.25 || abs(face.z) > 0.7); // the edge behind backlit words, nearly flat
        vec3 bodyC = uBody;
        ${special ? `float vp = cap > 0.5 ? CV + length(vec2(-vP.x - uAt.x, vP.y + uAt.y)) - 345.45 : vv;` : "float vp = vv;"} // on a round end the art runs on straight
        vec2 puv = vec2((uu + uHalf + PAD) / (2.0 * (uHalf + PAD)), (vp + PAD) / (BAND + 2.0 * PAD));
        vec4 paint4 = texture2D(tPaint, puv);
        vec3 paintC = paint4.rgb;
        ${special ? "if (cap > 0.5 && vP.z > 0.03) paintC = bodyC;" : ""}
        diffuseColor.rgb = front ? paintC : bodyC;
        ${!wled || back ? "" : `{ glowC = glowAt(${special ? "glowA" : "(uu + uMid) / R0"}); // the light: a line in the front, closed behind words, and the band around the outside
          float wr = fwidth(rr) + 1e-4, wu = fwidth(uu) + 1e-4;
          if (front && vP.z < 0.03${special ? " && cap < 0.5" : ""}) {
            clearAt = smoothstep(${LINE_IN.toFixed(1)} - wr * 0.5, ${LINE_IN.toFixed(1)} + wr * 0.5, rr) * (1.0 - smoothstep(${LINE_OUT.toFixed(1)} - wr * 0.5, ${LINE_OUT.toFixed(1)} + wr * 0.5, rr));
            for (int i = 0; i < ${MOST}; i++) if (uShut[i].y > 0.0) clearAt *= smoothstep(uShut[i].y - wu * 0.5, uShut[i].y + wu * 0.5, abs(mod(uu + uMid - uShut[i].x + ${(LEN / 2).toFixed(4)}, ${LEN.toFixed(4)}) - ${(LEN / 2).toFixed(4)}));
            clearAt = max(clearAt, 1.0 - paint4.a); // backlit letters are holes in the picture
          } else if (rr > 365.5 && vP.z > 11.4 && vP.z < 16.4${special ? " && cap < 0.5" : ""}) clearAt = uSide;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5) * (1.0 - 0.85 * min(1.0, max(glowC.r, max(glowC.g, glowC.b)))), clearAt);
        }`}
        // seam between two parts
        // (the joints are cut a trace off the radius, measured with tools/seam.py)
        float off = !front ? 0.0 : vv < CV ? mix(0.26, 0.22, vv / CV) : vv < CV + FLAT ? mix(0.22, 0.04, (vv - CV) / FLAT) : mix(0.04, 0.0, (vv - CV - FLAT) / CV);
        float gap = uHalf - abs(uu - off) + (uu < 0.0 ? 1.0 - uSeam.x : 1.0 - uSeam.y) * 99.0, fw = fwidth(uu) + 1e-4;
        bool side = front || rim || rr > 366.0;
        float seam = side ? clamp((0.16 + fw * 0.5 - gap) / fw, 0.0, 1.0) * min(1.0, 0.32 / fw) : 0.0;
        diffuseColor.rgb *= 1.0 - 0.8 * seam * (1.0 - uOpen);`,
      normal: /* glsl */ `
        vec3 nP;
        if (front) nP = vec3(rad * nrz.x, -nrz.y);
        else if (abs(face.z) < 0.02 && abs(dot(face.xy, rad)) > 0.99) nP = vec3(rad * sign(rr - 356.0), 0.0);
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
        ${special ? "" : "float th = dl / 6.2831853 + uClock + 0.5 / 768.0;"} float row;
        if (front) row = vv < CV ? 3.0 + 12.0 * vv / CV : vv < CV + FLAT ? 15.0 + 12.0 * (vv - CV) / FLAT : 27.0 + 12.0 * (vv - CV - FLAT) / CV;
        else if (rim) row = mix(39.0, 27.0, abs(face.z));
        else row = rr > 360.0 ? 39.0 + 8.0 * (vP.z - 9.9) / 17.55 : 3.0 - 3.0 * (vP.z - 9.9) / 1.35;
        vec2 lq = vec2(th, (clamp(row, 0.0, 47.0) + 0.5) / 48.0);
        if (front || rim || rr > 366.0 || (rr < 341.5 && vP.z < 11.3)) {
          // the edge between flat and curve must stay an edge: do not mix across it
          baked = ringLight(texture2D(tRoom, lq).rgb, texture2D(tLed, lq).rgb);
          ${special && way.tip ? `if (cap > 0.5 && front) { // around the round end from the light of the outer to that of the inner side
            vec2 li = vec2(th, (clamp(42.0 - row, 0.0, 47.0) + 0.5) / 48.0);
            baked = mix(baked, ringLight(texture2D(tRoom, li).rgb, texture2D(tLed, li).rgb), smoothstep(0.0, 1.0, lead));
          }` : ""}
        } else if (rr < 353.5) baked = vec3(0.18) * uArt + LEDTINT * uLed * 1.6;
        else baked = vec3(0.12) * uArt + LEDTINT * uLed * 0.08;
        // the ends of two parts stand 0.06 mm apart: no light gets in there
        if (!front && (uu < 0.0 ? uSeam.x : uSeam.y) > 0.5 && abs(abs(uu) - uHalf) < 0.6 && abs(dot(face.xy, rad)) < 0.3 && abs(face.z) < 0.3) baked *= mix(0.05, 1.0, uOpen);`,
      emit: !wled || back ? "" : "totalEmissiveRadiance += glowC * clearAt * 1.15;",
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
    const put = (kind, turn, dir, mat, more, list) => {
      const { at: [ox, oy] = [0, 0] } = parts[kind], m = new THREE.Mesh((shapes[kind] ||= geo(parts[kind])), mat), c = Math.cos(turn), s = Math.sin(turn), [x, y] = dir;
      // from lying face down on the bed to facing the player, then clockwise to its place
      m.matrixAutoUpdate = false;
      m.matrix.makeRotationZ(-turn).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).setPosition(-ox * c + oy * s, ox * s + oy * c, FRONT_Z);
      list.push({ ...more, m, x, y, away: 0, x0: -ox * c + oy * s, y0: ox * s + oy * c });
      room.add(m);
    };
    const reach = (p) => ({ from: p.a, long: p.b - p.a });
    for (const k of partList()) put(kindOf(k), placeOf(k), outOf(k), ringMat(k), { k, ...reach(way.parts[k]) }, pieces);
    for (const b of way.backs || []) put(b.kind, b.place * RAD, [Math.sin(b.dir * RAD), Math.cos(b.dir * RAD)], ringMat(b.k, b), reach(b), backs);
  }

  // the arms once more, one by one, to find out whether the pointer is on them; made when first needed
  let solid = null, solidSize;
  const armShapes = () => (solid && solidSize === armSize ? solid : (solid?.forEach(({ m }) => { m.geometry.dispose(); m.material.dispose(); }), (solidSize = armSize), (solid = legs.map((k) => {
    const pos = [], a = (k + turn) / PARTS, half = Math.round(a * 24) || 24; // 12 o'clock is 24, 0 means no arm
    for (const name of ["pla", "black"]) {
      const d = J.mesh[name], { pos: p, idx: i, arm: w } = shape(d), by = lengths[armSize]?.[name].move, r = ((half - 18) / 12) * Math.PI, c = Math.cos(r), s = Math.sin(r);
      if (by) for (let q = d.fixed; q < w.length; q++) if (w[q] === half) { const o = ((q - d.fixed) * 3) % by.length; p[3 * q] += (by[o] * c + by[o + 1] * s) / 50; p[3 * q + 1] += (by[o + 1] * c - by[o] * s) / 50; p[3 * q + 2] += by[o + 2] / 50; }
      for (let t = 0; t < i.length; t += 3) if (w[i[t]] === half) for (let q = 0; q < 3; q++) pos.push(p[3 * i[t + q]], p[3 * i[t + q] + 1], p[3 * i[t + q] + 2]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
    return { m: new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), x: Math.sin(a * 2 * Math.PI), y: Math.cos(a * 2 * Math.PI) };
  }))));
  return { name: arms, room, pieces, backs, armShapes, paints, lights, move, hours: legs.map((k) => Math.round(((k + turn) / PARTS) * 24) || 24) };
  };
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const rooms = { [arms]: build(arms, first) }, coming = {}, getting = {};
  let now = rooms[arms];
  now.room.visible = true;

  // --- from one layout to the next. Both rooms are drawn: the arms turn to their new places in both at the same time,
  // parts of the old ring that do not fit the new one slide out, then the new ones slide in, and in between the old
  // picture fades into the new one, with its light and its art.
  const TIME = 1.05, AWAY = 95, ARM_AWAY = 190, FOOT_IN = 110, LIFT = 20;
  let trip = null;                   // { from, to, t, hold, arms: [[from, to] half hours], quick, done }
  const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x < 0.5 ? 4 * x * x * x : 1 - (2 - 2 * x) ** 3 / 2; };
  const shortest = (a, b) => ((b - a + 36) % 24) - 12;
  // which arm goes where: every order is tried, the shortest way wins; with 3 and 4 arms one stays over
  const pairs = (a, b) => {
    const swap = a.length > b.length, [few, many] = swap ? [b, a] : [a, b];
    let best = null;
    const go = (i, used, sum) => {
      if (best && sum >= best.sum - 1e-6) return;
      if (i === few.length) { best = { sum, used: [...used] }; return; }
      many.forEach((h, j) => { if (!used.includes(j)) go(i + 1, [...used, j], sum + shortest(few[i], h) ** 2); });
    };
    go(0, [], 0);
    return best.used.map((j, i) => (swap ? [many[j], few[i]] : [few[i], many[j]]));
  };
  // parts of ring a that ring b does not cover
  const misfits = (a, b) => {
    const all = [...a.pieces, ...a.backs], spots = within(a.name, () => all.map(({ from, long }) => Array.from({ length: 9 }, (_, i) => wayAt(from + (long * (i + 0.5)) / 9))));
    return within(b.name, () => all.filter((_, i) => spots[i].filter((p) => Math.abs(wayFrom(p.x, p.y, true).d) < 1.5).length < 7));
  };
  const old = { value: null }, sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { tOld: old, uMix: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: "varying vec2 vQ; void main() { vQ = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "varying vec2 vQ; uniform sampler2D tOld; uniform float uMix; void main() { gl_FragColor = vec4(texture2D(tOld, vQ).rgb, uMix); }",
  })), over = new THREE.Scene(), flatCam = new THREE.Camera(), size = new THREE.Vector2();
  sheet.frustumCulled = false;
  over.add(sheet);
  const still = (r) => { for (const v of r.move) v.set(0, 0, 0); for (const p of [...r.pieces, ...r.backs]) p.away = 0; };
  const pose = () => {
    const { from, to, t, arms: ways, out, into } = trip;
    if (calm.matches) return;         // people who want less motion only get the fade
    const e = ease(t), gone = ease(t / 0.62) , there = 1 - ease((t - 0.38) / 0.62), rad = Math.PI / 12, lift = LIFT * Math.sin(Math.PI * e);
    for (const v of from.move) v.set(0, ARM_AWAY * gone, FOOT_IN * gone);
    for (const v of to.move) v.set(0, ARM_AWAY * there, FOOT_IN * there);
    for (const [a, b] of ways) {
      const d = shortest(a, b) * rad, up = d ? lift : 0;
      from.move[a].set(d * e, up, 0);
      to.move[b].set(d * (e - 1), up, 0);
    }
    for (const p of out) p.away = AWAY * gone;
    for (const p of into) p.away = AWAY * there;
  };
  const arrive = () => {
    if (!trip) return;
    const { from, to, done } = trip;
    trip = null;
    still(from); still(to);
    from.room.visible = false; to.room.visible = true;
    for (const p of sets.find((s) => s !== paint)) p.texture.dispose(); // its canvas stays, only the copy on the graphics card goes
    old.value?.dispose(); old.value = null;
    done();
  };
  const place = (r) => { for (const p of r.pieces) p.m.matrix.setPosition(p.x0 + p.x * (OUT * cam.open + p.away), p.y0 + p.y * (OUT * cam.open + p.away), FRONT_Z); for (const p of r.backs) p.m.matrix.setPosition(p.x0 + p.x * (OUT * cam.open + p.away), p.y0 + p.y * (OUT * cam.open + p.away), FRONT_Z - OUT_BACK * cam.open); };
  const draw = () => {
    if (see) return see.draw({ ...stood, open: cam.open });
    place(now);
    if (!trip) return renderer.render(scene, camera);
    const { from, to, t } = trip, x = Math.min(1, Math.max(0, (t - 0.3) / 0.4)), mix = 1 - x * x * (3 - 2 * x);
    place(from);
    if (mix > 0) {                   // the old room first; what is on the canvas is kept as a picture
      from.room.visible = true; to.room.visible = false;
      renderer.render(scene, camera);
      if (mix === 1 && !trip.hold) return;
      renderer.getDrawingBufferSize(size);
      if (old.value?.image.width !== size.x || old.value?.image.height !== size.y) { old.value?.dispose(); old.value = new THREE.FramebufferTexture(size.x, size.y); }
      renderer.copyFramebufferToTexture(old.value);
    }
    from.room.visible = false; to.room.visible = true;
    renderer.render(scene, camera);
    if (mix > 0) {
      sheet.material.uniforms.uMix.value = mix;
      renderer.autoClear = false;
      renderer.render(over, flatCam);
      renderer.autoClear = true;
    }
  };

  // --- place on the ring <-> place on the screen
  const across = (v) => (line.lit && v > BAND - CURVE && v < CURVE + 26 ? { ...fromV(CURVE + 1), r: FLAT_IN + v - CURVE } : fromV(Math.min(BAND, Math.max(0, v)))); // behind backlit words the face is flat further out
  const point = (u, v, lift = 0) => {
    const w = wayAt(u), p = across(v), d = p.r - R0 + p.nr * lift, o = cam.open * OUT, [x, y] = o ? outOf(partAt(u)) : [0, 0];
    return new THREE.Vector3(w.x + d * w.nx + o * x, w.y + d * w.ny + o * y, FRONT_Z - p.z - p.nz * lift);
  };
  const normalAt = (u, v) => {
    const w = wayAt(u), p = across(v);
    return new THREE.Vector3(p.nr * w.nx, p.nr * w.ny, -p.nz);
  };
  const ray = new THREE.Raycaster(), tmp = new THREE.Vector2();
  // march to the front; null when the pointer is not on it
  const pick = (x, y, slack = 0) => {
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(tmp.set(((x - b.left) / b.width) * 2 - 1, 1 - ((y - b.top) / b.height) * 2), camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    if (d.z > -1e-4) return null;
    if (cam.open > 0.01) { // parts stand apart: look at each one as if it were in its place
      for (const k of partList()) {
        const [x, y] = outOf(k), q = march(o.x - cam.open * OUT * x, o.y - cam.open * OUT * y, o.z, d, slack);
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
      const t = t0 + ((t1 - t0) * i) / 90, X = ox + d.x * t, Y = oy + d.y * t, Z = FRONT_Z - (oz + d.z * t), w = wayFrom(X, Y, true), r = R0 + w.d;
      if (line.lit && Z > -0.05 && Z < 0.3 && r > 362 && now.areas?.length && r < 365.2 + grownAt(now.areas, w.u)) { best = { u: w.u, v: CURVE + r - 345.45 }; break; } // the flat face behind backlit words
      const inside = r > 341.35 - slack && r < 366.1 + slack && Z > -0.05 && (Z > 9.9 || (r >= 345.45 && r <= 362) || Math.hypot(r < R0 ? 355.35 - r : r - 352.1, 9.9 - Z) < 14.05 + slack);
      if (!inside) continue;
      const straight = way.tip ? R0 + wayFrom(X, Y).d : r; // at a round end the strip runs on straight
      const v = straight !== r ? CURVE + straight - 345.45 : Z < 0.2 && r > 345.45 && r < 362 ? CURVE + r - 345.45 : r < R0 ? 14 * Math.atan2(Math.max(0, 9.9 - Z), 355.35 - r) : BAND - 14 * Math.atan2(Math.max(0, 9.9 - Z), r - 352.1);
      best = { u: w.u, v: Math.min(BAND, Math.max(0, v)) };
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
  let stood = null;                  // the camera as numbers, for the Setup Builder: its own flies to the same place
  const placeCamera = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight, aspect = w / h;
    const hv = Math.tan((camera.fov * Math.PI) / 360), usable = Math.max(0.3, 1 - (cam.room.top + cam.room.bottom) / h);
    const wide = 1 + 0.17 * cam.open, fit = Math.max((415 * wide) / (hv * usable), ((aspect < 1 ? 470 : 425) * wide) / (hv * aspect)) * 1.03;
    farthest = fit;
    const n = 1 - (1 - cam.near) ** 1.0, e = n * n * (3 - 2 * n), dist = Math.exp(Math.log(fit) * (1 - e) + Math.log(250) * e);
    const a = cam.at, R = R0 + cam.open * OUT, on = () => { const p = way.shape === "flat" ? wayAt(fromAngle(a)) : { x: R0 * Math.sin(a), y: R0 * Math.cos(a) }; return new THREE.Vector3(p.x + (R - R0) * Math.sin(a), p.y + (R - R0) * Math.cos(a), FRONT_Z - 2); }, focus = trip ? within(trip.from.name, on).lerp(on(), ease(trip.t)) : on(), mid = new THREE.Vector3(0, 0, 110);
    full.copy(mid).lerp(focus, 1 - (1 - e) ** 2.8);
    const y = cam.yaw, p = cam.pitch;
    close.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
    camera.position.copy(full).addScaledVector(close, dist);
    camera.position.z = Math.max(camera.position.z, 60);
    see?.lift(camera.position);      // not under the floor
    camera.up.set(Math.sin(cam.roll), Math.cos(cam.roll), 0);
    camera.lookAt(full);
    // keep the ring in the middle of the free space between the bars
    const shift = ((cam.room.bottom - cam.room.top) / 2) * (1 - e * 0.5);
    camera.setViewOffset(w, h, 0, shift, w, h);
    stood = { yaw: y, pitch: p, roll: cam.roll, dist, x: full.x, y: full.y, z: full.z, shift };
    if (see) { const o = camera.position.clone().sub(full), l = o.length(); Object.assign(stood, { yaw: Math.atan2(o.x, o.z), pitch: Math.asin(o.y / l), dist: l }); }      // where it really is
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };

  let lamp = { ...day }, lampGoal = day, dirty = true, last = 0, raf = 0, idle = 0;
  const listeners = [];
  let asleep = false;                // nobody sees the picture
  const wake = () => {
    dirty = true;
    if (asleep) return;
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016), k = calm.matches ? 1 : 1 - Math.exp(-dt * 11);
    const since = Math.min(0.3, (t - last) / 1000 || 0);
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
    const drift = way.wled && U.uAurora.value && !calm.matches && !see;
    if (drift) U.uTime.value += since * 2.4; // by the clock, so a slow computer shows the same speed
    if (trip) {
      moving = true;
      if (trip.hold) trip.hold--;    // the first pictures take longer: the clock starts after them
      else if ((trip.t += (dt / (calm.matches ? 0.3 : TIME)) * (trip.quick ? 3 : 1)) >= 1) arrive();
      if (trip) pose();
    }
    if (growth) {
      moving = true;
      growth.t = calm.matches ? 1 : Math.min(1, growth.t + dt / 0.65);
      armLength.value.lerpVectors(growth.from, growth.to, growth.t * growth.t * (3 - 2 * growth.t));
      if (growth.t === 1) growth = null;
    }
    step(cam.room, goal.room, "top", 0.3);
    step(cam.room, goal.room, "bottom", 0.3);
    step(lamp, lampGoal, "room", 1e-3, k * 0.45);
    step(lamp, lampGoal, "led", 1e-3, k * 0.45);
    step(lamp, lampGoal, "art", 1e-3, k * 0.45);
    U.uRoom.value = lamp.room;
    U.uLed.value = lamp.led;
    U.uArt.value = lamp.art;
    placeCamera();
    draw();
    for (const f of listeners) f();
    dirty = moving;
    if (moving) raf = requestAnimationFrame(frame);
    else if (drift) idle ||= setTimeout(() => { idle = 0; wake(); }, 25); // nothing else moves: about 30 pictures a second are enough
  };
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    wake();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  const fetched = (n) => (coming[n] ||= load(n).catch((e) => { delete coming[n]; throw e; }));
  // builds a room and hands everything to the graphics card, so that the first picture of it does not stutter
  const make = async (n) => {
    const r = build(n, await fetched(n));
    delete coming[n];
    for (const t of r.lights) renderer.initTexture(t);
    await renderer.compileAsync(r.room, camera, scene);
    return (rooms[n] = r);
  };
  return {
    get paint() { return paint; },
    goal, cam, wake, pick, onArm, project,
    sleep: (on) => { asleep = on; if (on) { cancelAnimationFrame(raf); raf = 0; clearTimeout(idle); idle = 0; } else wake(); },
    // the camera stands still: resolves with where it is
    stood: () => new Promise((ok) => { let n = 0; const look = () => { const g = goal, far = ["at", "near", "yaw", "pitch", "roll", "open"].some((k) => Math.abs(g[k] - cam[k]) > 2e-3) || Math.abs(g.room.top - cam.room.top) + Math.abs(g.room.bottom - cam.room.bottom) > 1; if ((trip || far) && ++n < 240) return requestAnimationFrame(look); Object.assign(cam, { at: g.at, near: g.near, yaw: g.yaw, pitch: g.pitch, roll: g.roll, open: g.open }); Object.assign(cam.room, g.room); placeCamera(); wake(); ok(stood); }; look(); }),
    onFrame: (f) => listeners.push(f),
    setBody: (hex) => (bodyColor.value.set(hex), see?.body(hex), wake()),
    setArms: (hex) => (armColor.value.set(hex), wake()),
    // "low", "medium" or "long"; now: without the movement
    setLength: (size, now = false) => {
      if (size === armSize && !now) return;
      armSize = size;
      const to = new THREE.Vector2(+(size === "low"), +(size === "long"));
      growth = now ? null : { from: armLength.value.clone(), to, t: 0 };
      if (now) armLength.value.copy(to);
      wake();
    },
    // light of the WLED ring: a color (null = aurora), and whether it shines outwards too
    setGlow: (hex, side) => { see?.glow(hex, side); U.uAurora.value = hex ? 0 : 1; if (hex) U.uLight.value.set(hex); U.uSide.value = side ? 1 : 0; wake(); },
    setClosed: (list) => { see?.closed(list, { ...line }); U.uShut.value.forEach((v, i) => (list[i] ? v.set((list[i][0] + list[i][1]) / 2, (list[i][1] - list[i][0]) / 2 + (list[i][1] - list[i][0] >= LEN ? 5 : 0)) : v.set(0, -1))); wake(); },
    // backlit words: the flat face behind them, [[from, to]] along the ring
    setLit: (areas) => {
      see?.lit(areas);
      const key = JSON.stringify(areas);
      if (now.name !== arms || (now.lit || "[]") === key) return;
      now.lit = key; now.areas = areas;
      for (const p of now.pieces) {
        for (const c of [...p.m.children]) { p.m.remove(c); c.geometry.dispose(); }
        for (const f of fillers(areas, p.k)) {
          const g = new THREE.BufferGeometry();
          g.setAttribute("position", new THREE.BufferAttribute(f.pos, 3));
          g.setIndex(new THREE.BufferAttribute(f.tri, 1));
          g.computeVertexNormals();
          p.m.add(new THREE.Mesh(g, p.m.material));
        }
      }
      wake();
    },
    glowArms: (on) => { if (armGlow.value !== +on) { armGlow.value = +on; wake(); } },
    setNight: (on, now = false) => {
      lampGoal = on ? night : day;
      if (now) lamp = { ...lampGoal };
      wake();
    },
    // get the room for layout n ready, then show it
    prepare: async (n) => {
      if (!rooms[n]) await (getting[n] ||= make(n).finally(() => delete getting[n]));
      if (trip) {                      // one change after the other; the running one hurries up
        if (document.hidden) arrive();
        else { trip.quick = true; await trip.over; }
      }
    },
    // only fetch its files, for when somebody is about to choose it
    fetch: (n) => { if (!rooms[n] && !getting[n]) fetched(n).catch(() => {}); },
    // now: without the movement
    show: (n, now_ = false) => {
      const from = now, to = rooms[n];
      if (to === from) return wake();
      arrive();
      now = to;
      paint = sets.find((s) => s !== paint);
      partList().forEach(fit);         // setArms(n) came before
      to.paints.forEach((u, k) => (u.value = paint[k].texture));
      let done;
      const over = new Promise((r) => (done = r));
      trip = { from, to, t: 0, hold: 3, arms: pairs(from.hours, to.hours), out: misfits(from, to), into: misfits(to, from), done, over };
      pose();
      if (document.hidden || now_) arrive();
      wake();
    },
    painted: (k) => { paint[k].texture.needsUpdate = true; see?.painted(k); },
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
      arrive(); place(now);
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

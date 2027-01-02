// How things look: printed plastic in the colors of the setup, metal, glass, the clear parts of the WLED ring. All of them know the light of the
// ring (worked out beforehand, tools/make_models.py), so it can be switched on and off like a lamp.
import * as THREE from "../../ring-studio/vendor/three.module.js";

const color = (c) => ({ value: new THREE.Color(c) });
export const slots = Object.fromEntries(["arm", "lid", "ring", "shroud", "wall", "floor", "foam", "foamline", "wire", "digit"].map((k) => [k, { a: color("#888"), b: color("#888") }]));
export const U = { uMark: { value: 0 }, uLed: { value: 0 }, uWave: { value: new THREE.Vector2(-1e5, 160) }, uLook: { value: new THREE.Vector2() }, uFloorLook: { value: new THREE.Vector2() }, uFoam: { value: new THREE.Vector2() }, uPrint: { value: null }, uFaceA: { value: null }, uFaceB: { value: null }, uShown: { value: new THREE.Vector2(1, 1) }, uGlow: color("#ff5b1f"), uRainbow: { value: 0 }, uColor: { value: 0 }, uTime: { value: 0 }, uScreen: { value: 0 }, uSheen: { value: 0.0025 }, uLift: { value: 0 } };   // uScreen: 1 = a shroud stands between the ring and the outside; uSheen: what every part throws back, whatever its color; uLift: dark arms a little lighter while somebody looks at a head, or nothing of the design could be seen
export const LED = "vec3(1.0, 0.95, 0.86)", SCALE = 680;           // color of the white strip; light on a part when it is on

// centroid: on a sliver of a triangle the numbers would otherwise run far beyond those of its corners, and one pixel would shine like a lamp
const HEAD = `attribute float ao, led; centroid varying float vAo, vLed; varying vec3 vP, vN, vW;`;
const BEGIN = `#include <begin_vertex>
  vAo = ao; vLed = led; vP = position; vN = normal; vW = (modelMatrix * vec4(position, 1.0)).xyz;`;
const AO = `{ float nv = saturate(dot(normal, normalize(vViewPosition)));
  reflectedLight.indirectDiffuse *= vAo; reflectedLight.indirectSpecular *= saturate(pow(nv + vAo, exp2(-16.0 * roughnessFactor - 1.0)) - 1.0 + vAo) * smoothstep(0.0, 0.35, vAo);
  float in_ = smoothstep(0.04, 0.5, vAo); reflectedLight.directDiffuse *= in_; reflectedLight.directSpecular *= in_;
  vec3 fromRing = ${LED} * uLed * (1.0 - uScreen * step(353.0, length(vW.xy - vec2(0.0, 640.0))) * (1.0 - smoothstep(150.0, 160.0, vW.z))) * (${SCALE.toFixed(1)} * vLed * vLed * 0.15 + 0.035 * vAo); reflectedLight.directDiffuse += fromRing * (diffuseColor.rgb * (1.0 - metalnessFactor) * 0.318 + uSheen + 0.2 * metalnessFactor * diffuseColor.rgb); }`;
export const GLOW = `uniform vec3 uGlow; uniform float uRainbow, uColor, uTime;
  vec3 glowAt(vec2 p) { if (uRainbow < 0.5) return uGlow; float a = fract(atan(p.x, p.y) / 6.2831853 + uTime * 0.02) * 4.0, k = smoothstep(0.0, 1.0, fract(a)); vec3 c[5]; c[0] = vec3(0.021, 0.855, 0.296); c[1] = vec3(0.01, 0.503, 0.855); c[2] = vec3(0.381, 0.05, 0.896); c[3] = vec3(0.855, 0.061, 0.456); c[4] = c[0]; int i = int(a); return mix(c[i], c[i + 1], k); }`;

// The plastic of all printed parts: smooth, without layer lines (they looked like a fault up close). A new color comes down over the setup like a curtain: uWave.x = its lower edge.
const made = new Map();
// paint: { head, body, key, uniforms, vertex }, a picture on the part (ringart.js, headart.js). body may change `base` and set `shine`, how much of the
// color light comes through; vertex = [declarations, code]
export function printed(slot, paint = null) {
  if (!paint && made.has(slot)) return made.get(slot);
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.52, specularIntensity: 0.9 }), S = slots[slot];
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uA: S.a, uB: S.b, uLift: slot === "arm" ? U.uLift : { value: 0 }, uWave: U.uWave, uLed: U.uLed, uScreen: U.uScreen, uSheen: U.uSheen, ...(paint && { uGlow: U.uGlow, uRainbow: U.uRainbow, uColor: U.uColor, uTime: U.uTime, ...paint.uniforms }) });
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${HEAD} ${paint?.vertex?.[0] || ""}`)
      .replace("#include <begin_vertex>", `${BEGIN} ${paint?.vertex?.[1] || ""}`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      uniform vec3 uA, uB; uniform vec2 uWave; uniform float uLift, uLed, uScreen, uSheen; centroid varying float vAo, vLed; varying vec3 vP, vN, vW;
      ${paint ? GLOW + paint.head : ""}`)
      .replace("#include <color_fragment>", `vec3 base = mix(uA, uB, smoothstep(uWave.x, uWave.x + uWave.y, vW.y)) + uLift; ${paint ? `float shine = 0.0; ${paint.body}` : ""} diffuseColor.rgb = 0.84 * base;`)
      .replace("#include <aomap_fragment>", AO + "\n{ vec3 q = reflectedLight.directSpecular; float top = max(q.r, max(q.g, q.b)); if (!(top < 1.5)) reflectedLight.directSpecular = vec3(0.0); }");      // a sliver of a triangle can have no clear direction: one pixel would shine like a lamp
    if (paint) s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += glowAt(vW.xy - vec2(0.0, 640.0)) * uColor * 5.0 * shine;");
  };
  m.customProgramCacheKey = () => `printed${paint?.key || ""}`; if (!paint) made.set(slot, m); return m;
}
// metal, glass, black plastic: shading in the corners and the light of the ring
export function shaded(opts, name = "shaded", more = (s) => s) {
  const m = new THREE.MeshPhysicalMaterial(opts);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uMark: U.uMark, uLed: U.uLed, uScreen: U.uScreen, uSheen: U.uSheen, uGlow: U.uGlow, uRainbow: U.uRainbow, uColor: U.uColor, uTime: U.uTime });
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${HEAD}`).replace("#include <begin_vertex>", BEGIN);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform float uScreen, uSheen; uniform float uLed; centroid varying float vAo, vLed; varying vec3 vP, vN, vW; ${GLOW}`).replace("#include <aomap_fragment>", AO);
    more(s); s.vertexShader = s.vertexShader.replace("vAo = ao;", "vAo = mix(ao, 1.0, uMark);").replace("attribute float ao", "uniform float uMark; attribute float ao");      // a part somebody points at in the list: nothing around it keeps the light away
  };
  m.customProgramCacheKey = () => name; return m;
}
export const black = shaded({ color: "#0b0b0c", roughness: 0.42 }), steel = shaded({ color: "#c3c6cb", metalness: 1, roughness: 0.28 }), sheet = shaded({ color: "#d2d1ce", metalness: 0.85, roughness: 0.36 }), brass = shaded({ color: "#d9a441", metalness: 1, roughness: 0.3, side: THREE.DoubleSide });
export const wood = shaded({ color: "#8a6a4a", roughness: 0.92, specularIntensity: 0.3 });
export const glass = shaded({ color: "#07040f", roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02 }), cable = shaded({ color: "#b4b8bd", roughness: 0.5 }), cord = shaded({ color: "#1a1b1e", roughness: 0.5 }), tinted = shaded({ color: "#ffffff", roughness: 0.45, vertexColors: true });      // tinted: wires and plugs, the color is in the shape
export const clear = shaded({ color: "#8d9599", roughness: 0.34, specularIntensity: 1 }, "clear", (s) => {     // clear filament: lit from inside by the color strip
  s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += glowAt(vW.xy - vec2(0.0, 640.0)) * uColor * 5.0;");
});
// M4x10 and friends: one mesh; part = 0 plain, 1 knurled side, 2 thread, 3 dark inside of the hexagon
export const screwSteel = shaded({ color: "#c3c6cb", metalness: 1, roughness: 0.26 }, "screw", (s) => {
  s.vertexShader = s.vertexShader.replace("attribute float ao", "attribute float part; varying float vPart; varying vec3 vT, vR; attribute float ao").replace("vAo = ao;", "vAo = ao; vPart = part; vT = normalMatrix * vec3(0.0, -position.z, position.y); vR = normalMatrix * vec3(1.0, 0.0, 0.0);");
  s.fragmentShader = s.fragmentShader.replace("uniform float uLed;", "uniform float uLed; varying float vPart; varying vec3 vT, vR;").replace("#include <color_fragment>", "if (vPart > 2.5) diffuseColor.rgb *= 0.18; else if (vPart > 1.5) diffuseColor.rgb *= 0.78;")
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      { float a = atan(vP.z, vP.y) / 6.2831853; if (vPart > 0.5 && vPart < 1.5) { float w = fwidth(a * 44.0); normal = normalize(normal + normalize(vT) * 0.55 * sin(a * 44.0 * 6.2831853) * (1.0 - smoothstep(0.25, 0.7, w < 20.0 ? w : 0.0))); }
        else if (vPart > 1.5 && vPart < 2.5) { float w = fwidth(vP.x / 0.7); normal = normalize(normal + normalize(vR) * 0.95 * sin((vP.x / 0.7 + a) * 6.2831853) * (1.0 - smoothstep(0.3, 0.8, w))); } }`);
});

// a see-through twin of a material, for parts that come and go
const twins = new Map();
export function twin(m) { const t = m.clone(); t.onBeforeCompile = m.onBeforeCompile; t.customProgramCacheKey = m.customProgramCacheKey; t.transparent = true; return t; }
export function spare(m) { const l = twins.get(m) || twins.set(m, []).get(m); return l.pop() || Object.assign(twin(m), { home: m }); }
export const giveBack = (t) => twins.get(t.home)?.push(t);
export const drop = (m) => { for (const t of twins.get(m) || []) t.dispose(); twins.delete(m); m.dispose(); };      // a material that only one setup had

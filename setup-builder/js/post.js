// From the raw light to the picture: real motion blur (several moments added up), bloom, film curve, a little lens.
import * as THREE from "../../ring-studio/vendor/three.module.js";

const VERT = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
export function createPost(renderer) {
  const half = (samples = 0, depth = false) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples, depthBuffer: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const shot = half(4, true), sum = half(), LEVELS = 6, down = [], up = [];
  for (let i = 0; i < LEVELS; i++) { down.push(half()); up.push(half()); }
  const cam = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), scene = new THREE.Scene(); quad.frustumCulled = false; scene.add(quad);
  const pass = (uniforms, fragmentShader, more) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: "varying vec2 vUv;\n" + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...more });
  const add = pass({ t: { value: shot.texture }, k: { value: 1 } }, "uniform sampler2D t; uniform float k; void main() { gl_FragColor = vec4(min(texture2D(t, vUv).rgb, vec3(60.0)) * k, 1.0); }", { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  const shrink = pass({ t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, `uniform sampler2D t; uniform vec2 px; uniform float first; vec3 at(float x, float y) { return texture2D(t, vUv + vec2(x, y) * px).rgb; }
    void main() { vec3 c = at(0., 0.) * .125 + (at(-2., -2.) + at(2., -2.) + at(-2., 2.) + at(2., 2.)) * .03125 + (at(0., -2.) + at(0., 2.) + at(-2., 0.) + at(2., 0.)) * .0625 + (at(-1., -1.) + at(1., -1.) + at(-1., 1.) + at(1., 1.)) * .125;
      if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= max(l - .85, 0.) / max(l, 1e-4); } gl_FragColor = vec4(max(c, 0.), 1.); }`);
  const grow = pass({ t: { value: null }, base: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0.72 } }, `uniform sampler2D t, base; uniform vec2 px; uniform float k; vec3 at(float x, float y) { return texture2D(t, vUv + vec2(x, y) * px).rgb; }
    void main() { vec3 c = at(0., 0.) * .25 + (at(-1., 0.) + at(1., 0.) + at(0., -1.) + at(0., 1.)) * .125 + (at(-1., -1.) + at(1., -1.) + at(-1., 1.) + at(1., 1.)) * .0625; gl_FragColor = vec4(texture2D(base, vUv).rgb + c * k, 1.); }`);
  const U = { t: { value: sum.texture }, glow: { value: up[0].texture }, toneMappingExposure: { value: 1 }, uGlow: { value: 0.34 }, uTime: { value: 0 }, uWide: { value: 1 }, uFade: { value: 1 } };
  const last = pass(U, `uniform sampler2D t, glow; uniform float uGlow, uTime, uWide, uFade;
    #include <tonemapping_pars_fragment>
    float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime * 37.0) * 43758.5453); }
    void main() { vec2 d = (vUv - .5) * vec2(uWide, 1.), o = (vUv - .5) * dot(d, d) * .0015;
      vec3 c = vec3(texture2D(t, vUv - o).r, texture2D(t, vUv).g, texture2D(t, vUv + o).b) + uGlow * vec3(texture2D(glow, vUv - o).r, texture2D(glow, vUv).g, texture2D(glow, vUv + o).b);
      c *= uFade * mix(1., .5, smoothstep(.12, 1.05, dot(d, d) * 1.5)); c = ACESFilmicToneMapping(c * 1.5);
      c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); gl_FragColor = vec4(c + (h(gl_FragCoord.xy) - .5) * .022, 1.); }`);
  const run = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(scene, cam); };
  let W = 4, H = 4;
  return {
    U, shot,
    resize(w, h) { W = w; H = h; shot.setSize(w, h); sum.setSize(w, h); for (let i = 0; i < LEVELS; i++) { const a = Math.max(2, w >> (i + 1)), b = Math.max(2, h >> (i + 1)); down[i].setSize(a, b); up[i].setSize(a, b); } U.uWide.value = w / h; },
    begin() { renderer.setRenderTarget(sum); renderer.setClearColor(0, 1); renderer.clear(); },
    take(n) { add.uniforms.k.value = 1 / n; renderer.autoClear = false; run(add, sum); renderer.autoClear = true; },
    finish(to = null) {
      let from = sum.texture, w = W, h = H;
      for (let i = 0; i < LEVELS; i++) { shrink.uniforms.t.value = from; shrink.uniforms.px.value.set(1 / w, 1 / h); shrink.uniforms.first.value = i ? 0 : 1; run(shrink, down[i]); from = down[i].texture; w = down[i].width; h = down[i].height; }
      let big = down[LEVELS - 1];
      for (let i = LEVELS - 2; i >= 0; i--) { grow.uniforms.t.value = big.texture; grow.uniforms.base.value = down[i].texture; grow.uniforms.px.value.set(1 / big.width, 1 / big.height); run(grow, up[i]); big = up[i]; }
      run(last, to);
    },
  };
}

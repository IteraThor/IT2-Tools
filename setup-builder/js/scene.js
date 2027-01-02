// The setup in 3D. build(setup) gives every single part as an item with its place; the same list feeds changes and assembly.
// World: x right, y up, z towards the player, in mm; the middle of the board at height C, the floor 1.73 m below it (walls.js); only for the work on the table of the assembly it comes up to 0. Inside `hang` the middle of the
// board is at 0 and the wall (or the top of the baseplate) at z = 0.
import * as THREE from "../../ring-studio/vendor/three.module.js";
import { ARMS, LEN, R0, engraved, flip, isLeg, kindOf, line, lineEnd, lineStart, outOf, partList, parts as prints, placeOf, setArms, way, wayAt } from "../../ring-studio/js/ring.js";
import { lineMesh } from "../../ring-studio/js/wled.js";
import { arms, isOwn, layout } from "./setup.js";
import * as P from "./parts3d.js";
import { FACE_HEAD, FACE_LIGHT, FACE_MAP, FOAM_COLOR, FOAM_HEAD, FOAM_TILT, WIRE_COLOR, WIRE_HEAD } from "./boards.js";
import * as M from "./materials.js";
import { HOME } from "./motion.js";
import { dress, ready } from "./ringart.js";
import { dressHead } from "./headart.js";
import { BULL, WALL, WALL_COLOR, WALL_HEAD, WALL_TILT } from "./walls.js";

export const C = 640, AXIS = 375.38, JOINT = [-12, 163, 0];       // JOINT: the head turns around its hook, at the back of the leg
export const HEADSCREW = [6.3, 171.52, 11], RINGSCREW = [17.55, 159.71, 7.95], CORONASCREW = [14.1, 159.71, 7.95], PLASMASCREW = [12.77, 159.71, 7.95], M2 = [[-14, -8], [14, -36]], FOOT = [[25.03, 3.2, -13.33], [-24.97, 3.2, 13.33]];
const sizes = { low: [[0.2, 200], [1.8, 212], [4.3, 226]], medium: [[0.2, 200], [0.2, 248], [2.9, 272], [6.5, 285]], long: [[0.2, 200], [0.2, 290], [3.1, 308], [8.5, 320], [15.8, 332]] };   // middle of the cable channel in the neck: X, Y

const Z = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4();
export const ringScrew = (s) => (s.light === "corona" ? CORONASCREW : s.light === "plasma" ? PLASMASCREW : RINGSCREW);
// Winmau Plasma: 2.3 mm sheet bent to an L, a flat rim in front and a straight band behind it, the strip inside the band. Sizes read off the
// drawing in the manual (scale from the two screw holes), good to about 1 mm
const PLASMA = [[362.7, 176.9], [362.7, 154.2], [363, 153.9], [364.7, 153.9], [365, 154.2], [365, 178.8], [364.6, 179.2], [349.2, 179.2], [348.8, 178.8], [348.8, 176.9]];
export function armPlace(deg, out = 0, z = 0) { const a = (deg * Math.PI) / 180, o = new THREE.Vector3(Math.sin(a), Math.cos(a), 0), x = o.clone().negate(); return { p: o.clone().multiplyScalar(AXIS + out).setZ(z), q: new THREE.Quaternion().setFromRotationMatrix(m4.makeBasis(x, Z, x.clone().cross(Z))) }; }
export const onArm = (deg, X, Y, side = 0) => { const { p, q } = armPlace(deg); return new THREE.Vector3(X, Y, side).applyQuaternion(q).add(p); };   // place on an arm -> place in `hang`

const spin = new THREE.Quaternion();
let shapes = null;                    // small things, made once
const small = () => (shapes ??= { m4: P.screw(4, 10, 3.5, 3.95, 1.74), m2: P.screw(2, 6, 1.9, 2, 0.87), wall: P.woodScrew(4, 40, 4), wood: P.woodScrew(4, 16, 3.9), insert: P.insert(8.1) });

class Item {
  constructor(id, parent, meshes, more = {}) {
    Object.assign(this, { id, parent, kind: id.split(":")[0], n: +id.split(":")[1] || 0, meshes: [], kids: [] }, more);
    this.g = new THREE.Group(); this.home = { p: new THREE.Vector3(...(more.p || [0, 0, 0])), q: more.q || new THREE.Quaternion() }; this.now = { p: [0, 0, 0], q: new THREE.Quaternion(), f: 1, a: 0, v: 1 }; this.shown = -1; this.dim = 1; this.dirty = true;
    const inner = (this.inner = new THREE.Group()); this.g.add(inner); if (more.pivot) inner.position.set(...more.pivot).negate();
    for (const q of meshes) this.mesh(...q);
    if (parent) { (parent.inner || parent).add(this.g); parent.kids?.push(this); }
  }
  mesh(g, m, place) { const o = new THREE.Mesh(g, m); if (place) { o.position.set(...place.p); if (place.q) o.quaternion.copy(place.q); } o.castShadow = !this.flat; o.receiveShadow = true; o.solid = m; this.inner.add(o); this.meshes.push(o); return o; }
  apply(f = 1) {                      // where it is now, and how visible; children follow
    const s = this.now, a = s.f * f;
    if (this.dirty) { this.g.position.set(s.p[0], s.p[1], s.p[2]); if (this.local) this.g.position.applyQuaternion(this.home.q); this.g.position.add(this.home.p); this.g.quaternion.copy(this.home.q).multiply(s.q); if (this.orbits) { const r = spin.setFromAxisAngle(Z, -s.a); this.g.position.applyQuaternion(r); this.g.quaternion.premultiply(r); } else if (this.spins) this.inner.rotation[this.spins] = s.a; this.reveal?.(s.v); this.dirty = false; }
    this.fade(a * this.dim * (this.reveal ? 1 : s.v)); this.g.visible = a > 0.004; if (this.g.visible) for (const k of this.kids) k.apply(a);
  }
  fade(a) {
    if (this.shown === a) return; this.shown = a; const solid = a > 0.996;
    for (const o of this.meshes) { o.visible = a > 0.004; if (!o.solid.isShaderMaterial) { if (solid) { if (o.material !== o.solid) { M.giveBack(o.material); o.material = o.solid; } } else { if (o.material === o.solid) o.material = M.spare(o.solid); o.material.opacity = a * (o.solid.opacity ?? 1); } } else if (o.solid.uniforms.uFade) o.solid.uniforms.uFade.value = a; o.castShadow = !this.flat && a > 0.5; }
  }
  // state for an absolute place and turn inside its parent
  to(p, q, f = 1, more) { return { p: [p[0] - this.home.p.x, p[1] - this.home.p.y, p[2] - this.home.p.z], q: this.home.q.clone().invert().multiply(q), f, a: 0, v: 1, ...more }; }
  free() { this.fade(1); this.g.removeFromParent(); for (const k of this.kids) k.free(); for (const o of this.meshes) if (o.own) { o.geometry.dispose(); if (o.ownMat) o.solid.dispose(); } }
}

const STRIP = (ring) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, transparent: true, uniforms: { uMark: M.U.uMark, uLed: M.U.uLed, uColor: M.U.uColor, uGlow: M.U.uGlow, uRainbow: M.U.uRainbow, uTime: M.U.uTime, uShow: { value: 1e6 }, uFade: { value: 1 } },
  vertexShader: "varying vec2 vU; varying vec3 vP, vNo, vSee; void main() { vU = uv; vP = position; vec4 v = modelViewMatrix * vec4(position, 1.0); vNo = normalMatrix * normal; vSee = -v.xyz; gl_Position = projectionMatrix * v; }",
  fragmentShader: `varying vec2 vU; varying vec3 vP, vNo, vSee; uniform float uMark, uLed, uShow, uFade; ${M.GLOW}
    void main() { if (vU.x > uShow) discard; float front = step(0.0, dot(vNo, vSee)), w = fwidth(vU.x), lit = 0.25 + 0.75 * abs(normalize(vNo).z), sharp = 1.0 - smoothstep(1.5, 4.0, w);
      float x = abs(mod(vU.x, 8.33) - 4.17), y = abs(vU.y - 0.5), chip = (1.0 - smoothstep(1.3 - w, 1.3 + w, x)) * (1.0 - smoothstep(0.16, 0.2, y)), pad = (1.0 - smoothstep(0.7, 0.7 + w, abs(x - 3.4))) * step(0.3, y) * step(y, 0.42);
      vec3 base = ${ring ? "vec3(0.5, 0.5, 0.47)" : "vec3(0.36, 0.36, 0.34)"}; base = mix(base, ${ring ? "vec3(0.62, 0.6, 0.5)" : "vec3(0.62, 0.5, 0.14)"}, chip * sharp); base = mix(base, vec3(0.45, 0.25, 0.1), pad * sharp);
      vec3 on = ${ring ? "glowAt(vP.xy) * uColor * 5.0 * smoothstep(0.5, 0.25, y)" : `${M.LED} * uLed * mix(3.2, 1.2 + 9.0 * chip, sharp) * smoothstep(0.52, 0.2, y)`};
      gl_FragColor = vec4(mix(vec3(0.05), base, front) * lit * 0.34 + on * max(front, 0.45 * uMark), uFade); }`,
});

export function createStage(garage, picture) {
  const hang = new THREE.Group(); hang.position.y = C; garage.scene.add(hang);
  const lamp = { uBoard: { value: null }, uWall: { value: null }, uSurround: { value: null } };
  const lit = (opts, name, from, more) => M.shaded(opts, name, (s) => { Object.assign(s.uniforms, lamp); s.fragmentShader = s.fragmentShader.replace("uniform float uLed;", "uniform float uLed; uniform sampler2D uBoard, uWall, uSurround;").replace("vec3 fromRing", `${from}\n vec3 fromRing`).replace("0.15 + 0.035 * vAo)", "0.0 + light)"); more?.(s); });
  const ONBOARD = "float light = texture2D(uBoard, (vP.xy + 2.3) / 456.7 + 0.5).r * 2.5;";
  const into = (s, head, uniforms, ...parts) => { Object.assign(s.uniforms, { uWave: M.U.uWave }, uniforms); s.fragmentShader = s.fragmentShader.replace("void main() {", `${head}\nvoid main() {`); for (const [a, b] of parts) s.fragmentShader = s.fragmentShader.replace(a, b); };
  const wires = (slot) => (s) => into(s, WIRE_HEAD, { uA: M.slots[slot].a, uB: M.slots[slot].b, uShown: M.U.uShown }, ["#include <color_fragment>", WIRE_COLOR]);
  const boardMat = lit({ map: picture, roughness: 0.92, specularIntensity: 0.5 }, "board", ONBOARD + FACE_LIGHT, (s) => into(s, FACE_HEAD, { uFaceA: M.U.uFaceA, uFaceB: M.U.uFaceB, uShown: M.U.uShown }, ["#include <map_fragment>", FACE_MAP])), wireMat = lit({ metalness: 1, roughness: 0.32, side: THREE.DoubleSide }, "onboard", ONBOARD, wires("wire")), numberMat = lit({ roughness: 0.36 }, "onboard", ONBOARD, wires("digit"));
  const foamMat = lit({ roughness: 0.75, side: THREE.DoubleSide }, "foam", "float light = texture2D(uSurround, vec2(atan(vP.x, vP.y) / 6.2831853, 0.4)).r * 1.1 * smoothstep(-0.2, 1.0, vN.z);", (s) => into(s, FOAM_HEAD, { uA: M.slots.foam.a, uB: M.slots.foam.b, uLineA: M.slots.foamline.a, uLineB: M.slots.foamline.b, uFoam: M.U.uFoam, uPrint: M.U.uPrint }, ["#include <color_fragment>", FOAM_COLOR], ["#include <normal_fragment_maps>", FOAM_TILT]));
  const wallMat = lit({ color: "#ffffff", roughness: 0.9, specularIntensity: 0.3 }, "wall", `vec2 wq = vP.xy / 1575.0 + 0.5; float off = max(1.0, max(abs(vP.x), abs(vP.y)) / 780.0), light = texture2D(uWall, wq).r * 9.0 * step(0.5, vN.z) / (off * off * off);
    reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.95, 0.88) * 0.05 * step(0.5, vN.z) * exp(-dot(vP.xy, vP.xy) / 4.5e6); { float far = max(0.0, length(vP.xy) - 366.0); reflectedLight.directDiffuse += glowAt(vP.xy) * uColor * 0.62 * pow(1.0 + far * far / 32000.0, -1.5) * smoothstep(320.0, 380.0, length(vP.xy)) * smoothstep(0.0, 60.0, far + 30.0) * step(0.5, vN.z) * (diffuseColor.rgb + 0.12); }`, (s) => {
    Object.assign(s.uniforms, { uWallA: M.slots.wall.a, uWallB: M.slots.wall.b, uLook: M.U.uLook, uWave: M.U.uWave });
    s.fragmentShader = s.fragmentShader.replace("void main() {", `${WALL_HEAD}\nvoid main() {`).replace("#include <color_fragment>", WALL_COLOR).replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor += wallRough;").replace("#include <normal_fragment_maps>", WALL_TILT);
  });
  const plasmaMat = M.shaded({ color: "#101113", roughness: 0.38 }), coronaMat = M.shaded({ color: "#17181b", roughness: 0.42 }), diffuser = M.shaded({ color: "#e8eaec", roughness: 0.6 }, "diffuser", (s) => { s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\ntotalEmissiveRadiance += ${M.LED} * uLed * 4.5;`); });
  const pcb = M.shaded({ color: "#131417", roughness: 0.4 }), holo = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uFade: { value: 1 } }, vertexShader: "varying vec3 vP, vNo; void main() { vP = position; vNo = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec3 vP, vNo; uniform float uFade; void main() { vec2 g = abs(fract(vP.xy / 20.0 + 0.5) - 0.5) * 20.0, w = fwidth(vP.xy); float l = max(1.0 - smoothstep(0.25, 0.25 + w.x * 1.5, g.x), 1.0 - smoothstep(0.25, 0.25 + w.y * 1.5, g.y)); float edge = 1.0 - step(0.5, abs(vNo.z)); gl_FragColor = vec4(vec3(0.42, 0.66, 0.9) * (0.35 + 0.7 * edge + 0.4 * l), uFade * (0.16 + 0.34 * edge + 0.16 * l)); }" });
  let wired = null;

  // live: heads with the real back even if nothing is cut into it yet, for Head Studio
  async function build(s, live) {
    const name = layout(s), own = isOwn(s), wled = s.light === "wled", special = own && s.shape;
    const need = ["arm", "board", ...(own ? (wled ? ["wled", ...(special ? ["wled-special", "special"] : [])] : ["ring", ...(special ? ["special"] : [])]) : []), ...(s.shroud ? ["shroud"] : []), ...(s.light === "corona" ? ["corona"] : []), ...(s.mount === "rotating" ? ["mount"] : [])];
    const [light, ...fams] = await Promise.all([P.roomLight(name), ...need.map(P.family)]), F = Object.fromEntries(need.map((k, i) => [k, fams[i]])), A = F.arm, K = small(), items = new Map(), angles = arms(s);
    if (own && s.art) await ready(s.art);
    const head = (s.logo && (await dressHead(s, A.mesh["head-" + s.size], A.top[s.size], live))) || [[A.mesh["head-" + s.size], M.printed("arm")]];      // with the design in its back
    setArms(name); line.through = line.lit = false; line.front = true;
    const art = own && s.art ? dress(s) : null, fronts = [];      // the design on this ring: pictures and materials for its parts; sets `line`
    const add = (id, parent, meshes, more) => { const i = new Item(id, parent, meshes, more); items.set(id, i); return i; };
    const arm = (k, slot = "arm") => [A.mesh[k], M.printed(slot)];
    const half = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), down = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));   // screws point along -X; down: along -Y

    // wall, baseplate, board
    const plate = s.wall === "plate";
    add("wall", hang, [[(wired ??= { wall: P.box(WALL.w, WALL.h, WALL.d).translate(0, WALL.h / 2 - BULL, 0) }).wall, wallMat]], { p: [0, 0, plate ? -39 : -15] });
    if (plate) add("plate", hang, [[hologram(angles), holo]], { flat: true }).meshes[0].own = true;
    if (s.mount === "rotating") {
      add("mount-cradle", hang, [[F.mount.mesh["mount-cradle"], M.printed("arm")]]); add("mount-hook", hang, [[F.mount.mesh["mount-hook"], M.printed("arm")]]);
      const face = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0)), screwAt = (id, r, deg, g) => add(id, hang, [[g, M.screwSteel]], { p: [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180), 1.6], q: face, spins: "x" });
      [[61.52, 240], [61.52, 300], [15.25, 0], [15.25, 90], [15.25, 180]].forEach(([r, d], i) => screwAt(`mount-screw:${i}`, r, d, K.m4));
    } else {
      const b = add("bracket", hang, [[(wired.bracket ??= P.hanger()), M.sheet]]), face = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0));
      if (!plate) [-1, 1].forEach((k, i) => add(`bracketscrew:${i}`, b, [[K.wall, M.screwSteel]], { p: [k * P.HANGER.hole[0], P.HANGER.hole[1], P.HANGER.t + 0.6], q: face, spins: "x" }));
    }
    const board = add("board", hang, [[(wired.board ??= P.plain(new THREE.CircleGeometry(225.5, 160)).translate(0, 0, 50)), boardMat], [(wired.side ??= P.turned([[225.5, 12], [225.5, 50]])), M.black], [(wired.back ??= P.plain(new THREE.CircleGeometry(225.5, 160).rotateY(Math.PI).translate(0, 0, 12))), M.wood], [F.board.mesh.wire, wireMat], [F.board.mesh.number, numberMat]]);
    if (s.mount === "rotating") { add("mount-disc", board, [[F.mount.mesh["mount-disc"], M.printed("arm")]]); for (let i = 0; i < 4; i++) { const a = ((22.5 + 90 * i) * Math.PI) / 180; add(`wood:${i}`, board, [[K.wood, M.screwSteel]], { p: [41.5 * Math.cos(a), 41.5 * Math.sin(a), 0.3], q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), spins: "x" }); } }
    add("surround", hang, [[(wired.foam ??= P.turned([[333, 4], [333, 38], [332.4, 41.7], [330.7, 45.05], [328.05, 47.7], [324.7, 49.4], [321, 50], [260, 50], [227.5, 50], [226.4, 49.6], [226.05, 48.9], [226, 46], [226, 4]])), foamMat]]);

    // arms
    angles.forEach((deg, i) => {
      const { p, q } = armPlace(deg), a = add(`arm:${i}`, hang, [], { p: p.toArray(), q, deg, orbits: true }), top = new THREE.Matrix4().fromArray(A.top[s.size]), tp = new THREE.Vector3(), tq = new THREE.Quaternion(); top.decompose(tp, tq, new THREE.Vector3());
      add(`leg:${i}`, a, [arm("leg")]);
      add(`shoe-front:${i}`, a, [arm(s.shroud ? "shoe-slot" : "shoe", "lid")], { p: [14, 14, 0], pivot: [14, 14, 0] }); add(`shoe-back:${i}`, a, [[...arm("shoe", "lid"), { p: [0, 0, 0], q: half }]], { p: [-14, 14, 0], pivot: [-14, 14, 0] });
      if (s.kind === "insert") for (const j of [0, 1]) add(`insert-leg-${j}:${i}`, a, [[K.insert, M.brass]], { p: [10.3, 159.71, j ? -7.95 : 7.95] });
      const h = add(`head:${i}`, a, head, { p: JOINT, pivot: JOINT });
      if (s.kind === "insert") for (const j of [0, 1]) add(`insert-head-${j}:${i}`, h, [[K.insert, M.brass]], { p: [0.6, HEADSCREW[1], j ? -11 : 11] });
      const frame = { p: tp.toArray(), q: tq, local: true };
      add(`lid:${i}`, h, [arm("lid", "lid")], frame);
      const eye = [(wired.eye ??= P.plain(new THREE.SphereGeometry(4.2, 24, 12, 0, 2 * Math.PI, 0, 0.9).rotateX(-Math.PI / 2).translate(0, -22, -28.6))), M.glass];
      add(`cam:${i}`, h, [[A.mesh.black, M.black], [(wired.pcb ??= P.box(32, 32, 1.6, 1).translate(0, -22, -14.9)), pcb], eye, [(wired.jst ??= P.socket(A.mesh.glass.clone())), M.tinted]], frame);
      M2.forEach(([x, y], j) => add(`m2-${j}:${i}`, h, [[(wired["m2" + j] ??= A.mesh[`m2-${j}`].clone().translate(-x, -y, 0)), M.steel]], { p: new THREE.Vector3(x, y, 0).applyMatrix4(top).toArray(), q: tq, local: true, spins: "z" }));
      for (const j of [0, 1]) add(`m4-head-${j}:${i}`, a, [[K.m4, M.screwSteel]], { p: [HEADSCREW[0], HEADSCREW[1], j ? -HEADSCREW[2] : HEADSCREW[2]], spins: "x" });
      for (const j of [0, 1]) { const S = ringScrew(s); add(`m4-ring-${j}:${i}`, a, [[K.m4, M.screwSteel]], { p: [S[0], S[1], j ? -S[2] : S[2]], spins: "x" }); }
      FOOT.forEach((f, j) => add(`wallscrew-${j}:${i}`, a, [[K.wall, M.screwSteel]], { p: f, q: down, spins: "x" }));
      const end = [[0, -51, -12.2], [-0.4, -45.5, -8.2], [-0.8, -41, -6], [-1, -38.3, -5.7], [-1, -36.95, -6.5], [-1, -36.63, -8]].map((q) => new THREE.Vector3(...q).applyMatrix4(top).toArray()), way_ = sizes[s.size].slice(0, -1), usb = P.lead([[150, 2.4, 0], [90, 2.4, 0], [42, 2.4, 0], [28, 4, 0], [6, 18, 0], [0, 45, 0], [0, 140, 0], [0.2, 180, 0], ...way_.map(([x, y]) => [x, y, 0]), ...end]);      // through the neck, over the edge of the cam board and from behind into its socket
      const c = add(`usb:${i}`, a, [[usb.cord, M.cord], [usb.end, M.tinted]], { reveal: usb.show }); for (const q of c.meshes) q.own = true;
      if (s.light === "corona") { add(`corona-bottom:${i}`, a, [[F.corona.mesh["corona-bottom"], M.printed("ring")]]); add(`corona-top:${i}`, a, [[F.corona.mesh["corona-top"], M.printed("ring")]], { p: [30, 176, 0], pivot: [30, 176, 0] }); }
    });

    // tools, only seen in the assembly: soldering iron and hex key, both along X like the screws
    const steel_ = M.steel, iron = (wired.iron ??= [[P.turnedX([[0.01, 0], [1.6, 0.4], [2.2, 9], [2.6, 9.2], [2.6, 55]]), steel_], [P.turnedX([[2.6, 55], [7, 56], [8, 62], [7.5, 130], [9, 150], [8, 158], [0.01, 160]]), P.handle]]), key = (wired.key ??= [[P.hexKey(), M.black]]);
    add("iron", items.get(`arm:${0}`), iron, { spins: "x" }); add("key", items.get("arm:0"), key, { spins: "x" });

    // light
    const ring = add("ring", hang, [], { orbits: true }), turn = (r) => new THREE.Quaternion().setFromAxisAngle(Z, -r);
    if (own) {
      const all = partList(), plastic = M.printed("ring"), pick = (k) => F.ring?.mesh[k] || F.special?.mesh[k] || F.wled?.mesh[k] || F["wled-special"]?.mesh[k];
      const tongue = (g) => { const p = g.attributes.position; let a = 0, b = 0; for (let i = 0; i < p.count; i += 3) { const t = Math.atan2(p.getX(i), p.getY(i)); a = Math.min(a, t); b = Math.max(b, t); } return -a > b ? -1 : 1; };
      const look = (k) => art?.paint(k) || plastic;
      ring.tongue = tongue(pick(wled ? "bplain" : "plain")); ring.open = !!way.tip;
      if (!wled) for (const k of all) { const it = add(`part:${k}`, ring, [[pick(kindOf(k)), look(k)]], { q: turn(placeOf(k)), out: outOf(k), leg: isLeg(k), label: engraved(flip(k)), start: way.parts[k].a }); label(it, kindOf(k)); }
      else {
        for (const b of way.backs) add(`part:${b.k}`, ring, [[pick(b.kind), plastic]], { q: turn((b.place * Math.PI) / 180), out: [Math.sin((b.dir * Math.PI) / 180), Math.cos((b.dir * Math.PI) / 180)], leg: isLeg(b.k), label: "", start: b.a });
        for (const k of all) {
          const kind = kindOf(k), list = Object.keys({ ...F.wled.mesh, ...F["wled-special"]?.mesh }).filter((n) => n.startsWith(kind + ".")), at = prints[kind]?.at || [0, 0];
          const fromBed_ = (l) => { const g = new THREE.BufferGeometry(), v = new Float32Array(l.pos.length); for (let i = 0; i < v.length; i += 3) { v[i] = -l.pos[i] - at[0]; v[i + 1] = l.pos[i + 1] + at[1]; v[i + 2] = 181.02 - l.pos[i + 2]; }
            g.setAttribute("position", new THREE.BufferAttribute(v, 3)); g.setIndex(new THREE.BufferAttribute(l.tri, 1)); const flat = g.toNonIndexed(); flat.computeVertexNormals(); return P.plain(flat, 0, 0.9); };
          // the light line, closed behind words, and what makes the face flat behind backlit ones
          const made = () => (art ? art.lines(k) : [{ mesh: lineMesh(k, lineStart(k), lineEnd(k)), clear: true }]).map(({ mesh, clear }) => [fromBed_(mesh), clear ? M.clear : look(k)]), first = made();
          const it = add(`front:${k}`, ring, [...list.map((n) => [pick(n), pick(n).userData.clear ? (art?.dark ? plastic : M.clear) : n.endsWith(".front") ? look(k) : plastic]), ...first], { q: turn(placeOf(k)), out: outOf(k), leg: isLeg(k), start: way.parts[k].a }); for (const m of it.meshes.slice(-first.length)) m.own = true; fronts.push({ it, k, made, was: art?.laid(k), band: it.meshes.filter((m) => m.geometry.userData.clear) });
        }
      }
      // strips: they start at the arm the cable goes through, the lowest one
      const low = angles.indexOf(angles.reduce((b, a) => (Math.cos((a * Math.PI) / 180) < Math.cos((b * Math.PI) / 180) - 1e-6 ? a : b))), end = way.tip ? 13 : 0, from = way.tip ? end : way.u(angles[low]), long = LEN - 2 * end;
      ring.cable = low; const sweep = (d, z0, z1, side, color) => { const mat = STRIP(color), o = add(color ? "strip-color" : "strip", ring, [[P.strip(wayAt, from, long, d, z0, z1, side), mat]], { flat: true, reveal: (v) => (mat.uniforms.uShow.value = v * long + (v >= 1 ? 1 : 0)), way: (v) => wayAt(from + v * long), d }); Object.assign(o.meshes[0], { own: true, ownMat: true }); return o; };
      sweep(352.1 - R0, 160, 170, -1, false);
      { const spot = (v, d, z) => { const p = wayAt(from + v * long); return [p.x + d * p.nx, p.y + d * p.ny, z]; }; add("roll", ring, [[(wired.roll ??= P.turned([[8, -5], [24, -5], [24, 5], [8, 5], [8, -5]], 0.3, 64)), P.reel]], { reveal() { const s = this.now, c = s.a > 0.5; this.g.position.set(...spot(s.v, c ? 357.6 + 26 - R0 : 352.1 - 26 - R0, c ? 170 : 165)); } }); } if (wled) sweep(357.6 - R0, 164.5, 175.5, 1, true);
      if (s.shroud) all.forEach((_, i) => { const k = i, a = (k + ARMS[name].turn) * 30; add(`sheet:${k}`, ring, [[F.shroud.mesh[angles.some((d, j) => j === low && Math.abs(d - a) < 1) ? "sheet-cable" : "sheet"], M.printed("shroud")]], { q: turn((a * Math.PI) / 180), out: [Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)] }); });
      const run = [[22.6, 163, 0], [18, 156, 0], [11, 149, 0], [6, 140, 1], [5, 110, 3], [6, 30, 4], [20, 8, 4], [36, 3, 5], [60, 2.2, 5], [150, 2.2, 5]], power = P.tube(run, 1.7, 90), n = power.index.count, curve = power.parameters.path, tan = new THREE.Vector3(), pt = new THREE.Vector3();
      const pw = add(`power:${low}`, items.get(`arm:${low}`), [[power, M.cable]], { reveal: (v) => power.setDrawRange(0, Math.round((n * v) / 60) * 60) }); pw.meshes[0].own = true;
      curve.getPointAt(1, pt); curve.getTangentAt(1, tan); add(`socket:${low}`, items.get(`arm:${low}`), [[(wired.plug ??= P.plain(new THREE.CylinderGeometry(5.2, 5.2, 30, 24).translate(0, 15, 0))), M.black]], { p: pt.toArray(), q: new THREE.Quaternion().setFromUnitVectors(UP, tan) });
    } else if (s.light === "corona") {
      add("bought", ring, [[(wired.corona ??= P.turned([[318.5, 160.5], [320, 159.3], [328.3, 159.3], [329.8, 160.8], [329.8, 174.6], [328.3, 176], [319.5, 176], [318, 174.5]], 0.15)), coronaMat], [(wired.coronaLight ??= P.turned([[318.2, 172.5], [318.2, 162.5]], 0)), diffuser]]);
    } else add("bought", ring, [[(wired.plasma ??= P.bent(PLASMA)), plasmaMat], [(wired.plasmaLight ??= P.bent([[361.4, 174.8], [361.4, 164.8], [362.7, 164.8], [362.7, 174.8]], 0)), diffuser]]);
    // while Ring Studio is open: light line, flat faces behind words and the band outside as they are now; only parts that changed
    const relay = () => { for (const f of fronts) {
      for (const m of f.band) { const solid = art.dark ? M.printed("ring") : M.clear; if (m.solid !== solid) m.solid = m.material = solid; }
      const now = art.laid(f.k); if (now === f.was) continue; f.was = now;
      for (const m of f.it.meshes.filter((m) => m.own)) { m.removeFromParent(); m.geometry.dispose(); } f.it.meshes = f.it.meshes.filter((m) => !m.own); for (const [g, m] of f.made()) f.it.mesh(g, m).own = true;
    } };
    // taken apart, as in Ring Studio: 0 = together
    const apart = (o) => { for (const i of items.values()) { const d = /^(part|front|sheet)$/.test(i.kind) ? [i.out[0] * 55 * o, i.out[1] * 55 * o, wled && i.kind === "part" ? -45 * o : 0] : i.kind === "arm" ? [0, 1].map((j) => (j ? Math.cos : Math.sin)((i.deg * Math.PI) / 180) * 85 * o).concat(0) : null; if (d) { i.now.p = d; i.dirty = true; } } };
    return { s, name, items, angles, light, ring, art, relay, apart, top: A.top[s.size], head: A.mesh["head-" + s.size], free() { for (const i of items.values()) if (i.parent === hang) i.free(); art?.free(); }, pose() { for (const i of items.values()) if (i.parent === hang) i.apply(); }, home() { for (const i of items.values()) { i.now = { p: [0, 0, 0], q: new THREE.Quaternion(), f: /^(iron|key|roll)$/.test(i.kind) ? 0 : 1, a: 0, v: 1 }; i.dirty = true; } return this; } };
  }
  // number of a ring part, as it is engraved in its back
  const tags = new Map(), tagColor = new THREE.Color("#000");
  function label(item, kind) {
    if (!item.label) return; const text = item.label;
    if (!tags.has(text)) { const c = document.createElement("canvas"); c.width = 192; c.height = 64; const x = c.getContext("2d"), t = text.replace(">", ""); x.font = "700 52px Adventor, sans-serif"; x.textBaseline = "middle"; x.fillStyle = "#fff"; const w = x.measureText(t).width; x.textAlign = "left"; x.fillText(t, 96 - w / 2 - (text.includes(">") ? 16 : 0), 34); if (text.includes(">")) { x.beginPath(); const a = 96 + w / 2 - 4; x.moveTo(a, 14); x.lineTo(a + 26, 33); x.lineTo(a, 52); x.fill(); } const tex = new THREE.CanvasTexture(c); tex.anisotropy = 4; tags.set(text, new THREE.MeshBasicMaterial({ color: tagColor, alphaMap: tex, transparent: true, opacity: 0.62, polygonOffset: true, polygonOffsetFactor: -2 })); }
    const o = new THREE.Mesh((wired.tag ??= new THREE.PlaneGeometry(21, 7)), tags.get(text)), a = ((/^flat/.test(kind) ? 0 : kind === "widel" ? 7 : -7) * Math.PI) / 180, [ox, oy] = item.meshes[0].geometry.userData.lies;
    o.position.set(-(361.7 * Math.sin(a) + ox), 361.7 * Math.cos(a) + oy, 153.5); o.quaternion.setFromAxisAngle(Z, a).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)); item.inner.add(o);
  }
  function hologram(angles) {          // outline of the baseplate to come: a middle and a 68 mm wide arm under every camera arm
    const s = new THREE.Shape(), n = 1440; for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * Math.PI; let r = 122; for (const d of angles) { const t = a - (d * Math.PI) / 180, c = Math.cos(t); if (c > 0) r = Math.max(r, Math.min(34 / Math.max(1e-6, Math.abs(Math.sin(t))), 414 / c)); } s[i ? "lineTo" : "moveTo"](r * Math.sin(a), r * Math.cos(a)); }
    const g = new THREE.ExtrudeGeometry(s, { depth: 23.6, bevelEnabled: false }); g.translate(0, 0, -23.8); return g;
  }
  return { hang, build, async setDigits(on) { (await P.family("board")).mesh.number.setDrawRange(0, on ? Infinity : 0); }, setTags: (dark) => { tagColor.set(dark ? "#c9cdd2" : "#000"); for (const m of tags.values()) m.color.copy(tagColor); }, setLight: (l) => { lamp.uBoard.value = l.board; lamp.uWall.value = l.wall; lamp.uSurround.value = l.surround; } };
}
export { HOME };

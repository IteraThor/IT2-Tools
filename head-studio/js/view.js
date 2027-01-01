// The head in its setup, at 9 o'clock left of the board. World: x right (to the tip), y up, z out of the wall, ring axis at 0.
import * as THREE from "../../ring-studio/vendor/three.module.js";
import { gunzipSync } from "../../ring-studio/vendor/fflate.module.js";

export function createView(canvas, { onDrag, onGrab, onDrop, onFrame }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false });
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 15, 14000), group = new THREE.Group();
  scene.background = new THREE.Color("#b9b5ad");
  scene.fog = new THREE.Fog("#b9b5ad", 2900, 6500); // only the far end of the wall
  group.matrixAutoUpdate = false;
  scene.add(group);
  { // a room with two soft windows, only for the reflections
    const room = new THREE.Scene(), wall = (v, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
    room.background = new THREE.Color(0.32, 0.31, 0.3);
    wall(9, -5, 5, 4, 4, 3); wall(3.5, 6, 1, 4, 2, 6); wall(2, 0, -6, 3, 8, 2);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(room, 0.03).texture;
    pm.dispose();
  }
  const key = new THREE.DirectionalLight("#fff6ea", 3.4);
  scene.add(key, key.target);

  const RING = "#3a3b3e", printed = new THREE.Color("#55565a"); // color of everything that is printed for the arms
  const plastic = new THREE.MeshStandardMaterial({ color: printed, roughness: 0.5, vertexColors: true }), plain = new THREE.MeshStandardMaterial({ color: printed, roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.BufferGeometry(), plastic), back = new THREE.Mesh(new THREE.BufferGeometry(), plastic);
  group.add(body, back);
  // while the size changes: the head is still on its way, its neck goes from the leg (stays) to the head (moves along)
  const way = { uMove: { value: new THREE.Matrix4() }, uNeck: { value: new THREE.Vector2(0, 1) } };
  plastic.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, way);
    s.vertexShader = "uniform mat4 uMove; uniform vec2 uNeck;\n" + s.vertexShader
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nfloat along = smoothstep(uNeck.x, uNeck.y, position.x); objectNormal = normalize(mix(objectNormal, mat3(uMove) * objectNormal, along));")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed = mix(transformed, (uMove * vec4(transformed, 1.0)).xyz, along);");
  };
  body.frustumCulled = back.frustumCulled = false;

  // --- the setup around it (tools/make_setup.py). Wall, board and ring carry light that was traced for Ring Studio.
  const arms = [group]; // the other two arms have the same head
  const turned = (k) => new THREE.Matrix4().makeRotationZ((-k * 2 * Math.PI) / 3);
  let stands = null, placed = "";
  for (const k of [1, 2]) { const g = new THREE.Group(); g.matrixAutoUpdate = false; g.visible = false; g.add(new THREE.Mesh(body.geometry, plastic), new THREE.Mesh(back.geometry, plastic)); for (const m of g.children) m.frustumCulled = false; scene.add(g); arms.push(g); }
  async function loadSetup() {
    const at = (f) => new URL("../model/" + f, import.meta.url), ok = (r) => { if (!r.ok) throw new Error(r.url); return r; };
    const [J, zip, face] = await Promise.all([fetch(at("setup.json")).then((r) => ok(r).json()), fetch(at("setup.bin")).then((r) => ok(r).arrayBuffer()), new THREE.TextureLoader().loadAsync(new URL("../../ring-studio/model/board.webp", import.meta.url).href)]);
    const bin = gunzipSync(new Uint8Array(zip)), TYPES = { u2: Uint16Array, u4: Uint32Array, i2: Int16Array, i1: Int8Array }, arr = (d) => new TYPES[d.type](bin.buffer, bin.byteOffset + d.at, d.n);
    const light = (d, around) => {
      const a = arr(d.light), out = new Uint16Array(d.w * d.h * 4);
      for (let i = 0, j = 0; i < a.length; i += 3, j += 4) { for (let c = 0; c < 3; c++) out[j + c] = THREE.DataUtils.toHalfFloat((a[i + c] / 65535) ** 2 * 4); out[j + 3] = 15360; }
      const t = new THREE.DataTexture(out, d.w, d.h, THREE.RGBAFormat, THREE.HalfFloatType);
      t.minFilter = t.magFilter = THREE.LinearFilter; if (around) t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true;
      return t;
    };
    const lit = (lightMap, more) => new THREE.MeshBasicMaterial({ lightMap, lightMapIntensity: Math.PI, ...more });
    const put = (g, m, z = 0) => { const q = new THREE.Mesh(g, m); q.position.z = z; scene.add(q); return q; };
    { // wall: the light reaches over 3.2 x 2.4 m, farther out its edge goes on
      const g = new THREE.PlaneGeometry(16000, 12000), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - 0.5) * 5 + 0.5, (uv.getY(i) - 0.5) * 5 + 0.5);
      put(g, lit(light(J.wall), { color: new THREE.Color(0.62, 0.6, 0.57) }), -22);
    }
    const boardLight = light(J.board);
    face.colorSpace = THREE.SRGBColorSpace; face.anisotropy = renderer.capabilities.getMaxAnisotropy();
    put(new THREE.CircleGeometry(225.5, 128), lit(boardLight, { map: face }), 50);
    const lathe = ({ profile, w, h }, n) => { // profile: r, z; the light has a row for each of its points and starts at 12 o'clock
      const pos = [], uv = [], idx = [];
      profile.forEach(([r, z], i) => { for (let k = 0; k <= n; k++) {
        const a = (k / n) * 2 * Math.PI, q = i * (n + 1) + k;
        pos.push(r * Math.sin(a), r * Math.cos(a), z); uv.push(k / n + 0.5 / (w || 1), (i + 0.5) / (h || 1));
        if (i && k < n) idx.push(q - n - 1, q, q - n, q, q + 1, q - n);
      } });
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      return g;
    };
    const both = { side: THREE.DoubleSide };
    put(lathe(J.surround, 240), lit(light(J.surround, true), { color: new THREE.Color(0.016, 0.016, 0.017), ...both }));
    put(lathe(J.ring, 384), lit(light(J.ring, true), { color: RING, ...both }));
    put(lathe({ profile: [[366.1, 153.55], [352.4, 153.55], [352.4, 174.75], [347.9, 173.7], [343.3, 170.17], [341.35, 169.75]] }, 240), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.012, 0.012, 0.012), ...both }));
    put(lathe({ profile: [[351.8, 156], [351.8, 172]] }, 240), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.52, 1.4), ...both }));
    const shape = (d) => {
      const g = new THREE.BufferGeometry(), p = arr(d.pos), q = new Float32Array(p.length);
      for (let i = 0; i < p.length; i++) q[i] = p[i] / 50;
      g.setAttribute("position", new THREE.BufferAttribute(q, 3)); g.setAttribute("normal", new THREE.BufferAttribute(arr(d.nor), 3, true)); g.setIndex(new THREE.BufferAttribute(arr(d.idx), 1));
      return g;
    };
    const flat = (d, color) => { const g = shape(d), p = g.attributes.position, uv = new Float32Array(2 * p.count); for (let i = 0; i < p.count; i++) uv.set([p.getX(i) / 452 + 0.5, p.getY(i) / 452 + 0.5], 2 * i); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); put(g, lit(boardLight, { color })); };
    flat(J.mesh.wire, new THREE.Color(0.55, 0.56, 0.58)); flat(J.mesh.number, new THREE.Color(0.85, 0.85, 0.83));
    const std = (color, more) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...more });
    const MATS = { pla: plain, black: std(new THREE.Color(0.014, 0.014, 0.015), { roughness: 0.6 }), steel: std("#b9bbbf", { roughness: 0.3, metalness: 1 }), glass: std(new THREE.Color(0.02, 0.01, 0.05), { roughness: 0.06, metalness: 0.4 }) };
    put(shape(J.mesh.plate), std(RING));
    for (const [name, d] of Object.entries(J.mesh)) {
      const [where, what] = name.split("-");
      if (!what) continue;
      const g = shape(d);
      arms.forEach((arm, k) => {
        const m = new THREE.Mesh(g, name === "foot-black" ? plain : MATS[what]); // the shoes over the wall screws are printed like the arm
        if (where === "foot") { m.applyMatrix4(turned(k)); scene.add(m); } else { m.matrixAutoUpdate = false; m.userData.top = true; arm.add(m); }
      });
    }
    stands = J.stand; placed = "";
    for (const a of arms) a.visible = true;
    place(); draw();
  }
  // the head of this size on its leg; lid and camera go with its back
  let size = "", move = null;
  const top = new THREE.Matrix4(), middleOf = (h) => new THREE.Matrix4().makeBasis(new THREE.Vector3(...h.r), new THREE.Vector3(...h.u), new THREE.Vector3(...h.b)).setPosition(...h.toPart(0, -28, h.height(0, -28)));
  const now = () => group.matrix.clone().multiply(way.uMove.value); // where the back is at this moment
  function glide(s) {                // s: 0 = where the head of the size before was, 1 = at its own place
    const end = group.matrix.clone().multiply(move.middle), p = new THREE.Vector3(), q = new THREE.Quaternion(), p1 = new THREE.Vector3(), q1 = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    move.from.decompose(p, q, new THREE.Vector3()); end.decompose(p1, q1, new THREE.Vector3());
    target.copy(p.lerp(p1, s));
    way.uMove.value.copy(group.matrix).invert().multiply(new THREE.Matrix4().compose(p, q.slerp(q1, s), one)).multiply(move.middle.clone().invert());
    if (s === 1) { way.uMove.value.identity(); move = null; }
    for (const g of arms) { for (const m of g.children) if (m.userData.top) m.matrix.multiplyMatrices(way.uMove.value, top); g.matrixWorldNeedsUpdate = true; }
  }
  function place() {
    if (!head || placed === size + !!stands) return;
    const [a, b] = stands?.[size] || [232, -361];
    const base = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)).setPosition(b, -20, a);
    const o = head.toPart(0, 0, head.height(0, -28)); top.makeBasis(new THREE.Vector3(...head.r), new THREE.Vector3(...head.u), new THREE.Vector3(...head.b)).setPosition(...o);
    arms.forEach((g, k) => { g.matrix.multiplyMatrices(turned(k), base); for (const m of g.children) if (m.userData.top) m.matrix.copy(top); g.matrixWorldNeedsUpdate = true; });
    group.updateMatrixWorld(true);
    target.set(...head.toPart(0, -28, head.height(0, -28))).applyMatrix4(group.matrix);
    placed = size + !!stands;
  }

  let head = null, target = new THREE.Vector3(), yaw = 0, pitch = 0, dist = 250, goal = null, want = true;
  const draw = () => (want = true), look = new THREE.Vector3(), smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

  // normals that are soft over curves and hard at edges (30 degrees)
  function soften(pos, tri) {
    const n = tri.length, p = new Float32Array(3 * n), f = new Float32Array(n), out = new Float32Array(3 * n), of = Array.from({ length: pos.length / 3 }, () => []);
    for (let i = 0; i < n; i++) { p.set(pos.subarray(3 * tri[i], 3 * tri[i] + 3), 3 * i); of[tri[i]].push(i); }
    for (let t = 0; t < 3 * n; t += 9) {
      const a = [p[t + 3] - p[t], p[t + 4] - p[t + 1], p[t + 5] - p[t + 2]], b = [p[t + 6] - p[t], p[t + 7] - p[t + 1], p[t + 8] - p[t + 2]];
      f.set([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], t / 3);
    }
    const len = (q) => Math.hypot(f[q], f[q + 1], f[q + 2]) || 1e-12;
    for (const list of of) for (const i of list) {
      const a = i - (i % 3), la = len(a); let x = 0, y = 0, z = 0;
      for (const j of list) { const b = j - (j % 3), d = (f[a] * f[b] + f[a + 1] * f[b + 1] + f[a + 2] * f[b + 2]) / la / len(b); if (d > 0.866) { x += f[b]; y += f[b + 1]; z += f[b + 2]; } }
      const l = Math.hypot(x, y, z) || 1;
      out.set([x / l, y / l, z / l], 3 * i);
    }
    return { p, out };
  }
  const attr = (g, name, a) => g.setAttribute(name, new THREE.BufferAttribute(a, 3));
  function setHead(h, of) {
    const from = head && size !== of && !matchMedia("(prefers-reduced-motion: reduce)").matches ? now().multiply(middleOf(head)) : null;
    head = h; size = of; place();
    if (from) {
      let low = Infinity, neck = Infinity;
      for (let i = 0; i < h.pos.length; i += 3) low = Math.min(low, h.pos[i]);
      for (const i of h.loc.keys()) neck = Math.min(neck, h.pos[3 * i]);
      way.uNeck.value.set(low, neck - 8); // the whole back moves as one piece
      move = { from, middle: middleOf(h), t: 0, last: 0 };
      glide(0);
    }
    if (!h.soft) { // the whole head at once, so that there is no seam around the back; its own points keep these normals
      const { p, out } = soften(h.pos, h.tri), n = 9 * h.patch;
      h.soft = { p: p.slice(n), out: out.slice(n) };
      h.backNormals = new Map();
      for (let i = 0; i < 3 * h.patch; i++) h.backNormals.set(h.tri[i], out.slice(3 * i, 3 * i + 3));
    }
    body.geometry.dispose(); body.geometry = new THREE.BufferGeometry();
    attr(body.geometry, "position", h.soft.p); attr(body.geometry, "normal", h.soft.out); attr(body.geometry, "color", new Float32Array(h.soft.p.length).fill(1));
    for (const g of arms.slice(1)) g.children[0].geometry = body.geometry;
    draw();
  }
  // the back with what is cut into it: normals from the shape of the back itself; floors a little darker, as light gets in less
  function setBack(c) {
    const first = head.pos.length / 3, lists = [[c.back, 1, true], ...c.floors.map((f) => [f.tri, Math.max(0.42, 0.95 + 0.55 * f.height), true]), [c.wall, 0.7, false]], n = lists.reduce((t, l) => t + l[0].length, 0);
    const p = new Float32Array(3 * n), q = new Float32Array(3 * n), col = new Float32Array(3 * n).fill(1), known = new Map();
    const at = (v) => (v < first ? head.pos.subarray(3 * v, 3 * v + 3) : c.more.subarray(3 * (v - first), 3 * (v - first) + 3));
    const normal = (v) => {
      if (!known.has(v)) { const [x, y] = head.toLocal(at(v)), l = 0.8, E = head.area, X = Math.min(E[2], Math.max(E[0], x)), Y = Math.min(E[3] - l / 2, Math.max(E[1], y)), [a, b] = head.slope(X, Y), k = Math.hypot(1, a, b); known.set(v, [0, 1, 2].map((i) => (-a * head.r[i] - b * head.u[i] + head.b[i]) / k)); }
      return known.get(v);
    };
    let i = 0;
    for (const [list, s, smooth] of lists) for (let t = 0; t < list.length; t += 3) {
      const v = [list[t], list[t + 1], list[t + 2]], P = v.map(at);
      let flat = null;
      if (!smooth) { const a = P[1].map((k, j) => k - P[0][j]), b = P[2].map((k, j) => k - P[0][j]); flat = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const l = Math.hypot(...flat) || 1; flat = flat.map((k) => k / l); }
      for (let j = 0; j < 3; j++, i++) { p.set(P[j], 3 * i); q.set(flat || head.backNormals.get(v[j]) || normal(v[j]), 3 * i); col.fill(s, 3 * i, 3 * i + 3); }
    }
    back.geometry.dispose(); back.geometry = new THREE.BufferGeometry();
    attr(back.geometry, "position", p); attr(back.geometry, "normal", q); attr(back.geometry, "color", col);
    for (const g of arms.slice(1)) g.children[1].geometry = back.geometry;
    draw();
  }

  const WHOLE = 2450, middle = new THREE.Vector3(0, 0, 120);
  function stand(all, jump) {        // close to the back of the head, or the whole setup from the front
    const b = new THREE.Vector3(...head.b).transformDirection(group.matrix);
    aim(all ? { yaw: 0, pitch: 0, dist: WHOLE } : { yaw: Math.atan2(b.x, b.z), pitch: 0, dist: 230 }, jump);
  }
  function aim(g, jump) { goal = { ...g, from: { yaw, pitch, dist }, t: performance.now(), jump: jump || matchMedia("(prefers-reduced-motion: reduce)").matches }; draw(); }

  // --- looking around, and moving the logo
  const ray = new THREE.Raycaster(), hit = (e) => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    if (move) ray.ray.applyMatrix4(group.matrix.clone().multiply(now().invert()));
    const h = ray.intersectObject(back, false)[0];
    return h ? head.toLocal(h.point.applyMatrix4(group.matrix.clone().invert()).toArray()) : null;
  };
  const fingers = new Map();
  let grab = null, pinch = 0, still = false, path = 0;
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    goal = null; path = 0;
    if (fingers.size === 1 && head) { const p = hit(e); grab = p && onGrab(p) ? p : null; still = !grab; } else { if (grab) onDrop(); grab = null; pinch = 0; }
    canvas.classList.add("busy");
  });
  canvas.addEventListener("pointermove", (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) { if (head && e.pointerType === "mouse") { const p = hit(e); canvas.classList.toggle("item", !!p && onGrab(p, true)); } return; }
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; return; }
    if (grab) { const p = hit(e); if (p) onDrag(p[0] - grab[0], p[1] - grab[1]); return; }
    path += Math.hypot(e.clientX - was[0], e.clientY - was[1]);
    yaw -= (e.clientX - was[0]) * 0.006;
    pitch = Math.min(1.45, Math.max(-1.45, pitch + (e.clientY - was[1]) * 0.006));
    draw();
  });
  for (const t of ["pointerup", "pointercancel"]) canvas.addEventListener(t, (e) => { fingers.delete(e.pointerId); pinch = 0; if (grab) { grab = null; onDrop(); } else if (still && path < 5 && t === "pointerup") onGrab(null); still = false; if (!fingers.size) canvas.classList.remove("busy"); });
  const zoom = (f) => { dist = Math.min(2900, Math.max(110, dist * f)); draw(); };
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); goal = null; zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });

  function frame() {
    requestAnimationFrame(frame);
    const w = canvas.clientWidth, h = canvas.clientHeight, q = Math.min(2, devicePixelRatio || 1);
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * q) || canvas.height !== Math.round(h * q)) { renderer.setPixelRatio(q); renderer.setSize(w, h, false); want = true; }
    if (goal) {
      const t = goal.jump ? 1 : Math.min(1, (performance.now() - goal.t) / 800), s = 1 - (1 - t) ** 3, turn = ((goal.yaw - goal.from.yaw + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
      yaw = goal.from.yaw + turn * s; pitch = goal.from.pitch + (goal.pitch - goal.from.pitch) * s; dist = goal.from.dist * (goal.dist / goal.from.dist) ** s;
      if (t === 1) goal = null;
      want = true;
    }
    if (move) { // counted in frames drawn: a slow frame makes it wait, not jump
      const t = performance.now();
      if (move.last) move.t = Math.min(1, move.t + Math.min(34, t - move.last) / 650);
      move.last = t;
      glide(smooth(move.t));
      want = true;
    }
    if (!want) return;
    want = false;
    camera.aspect = w / h;
    const far = smooth((dist - 400) / (WHOLE - 400)), up = Math.min(90, h * 0.09) * (1 - 0.85 * far); // the bars cover the lower part
    camera.setViewOffset(w, h, 0, up, w, h);
    const d = dist * Math.max(1, (0.85 + 0.05 * far) / camera.aspect);
    look.copy(target).lerp(middle, far); // farther away it is about the whole setup
    camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    camera.position.multiplyScalar(camera.position.z < 0 ? Math.min(d, (look.z - 65) / -camera.position.z) : d).add(look); // not into the wall
    camera.lookAt(look);
    scene.fog.near = d + 450; scene.fog.far = d + 4200;
    camera.updateMatrixWorld();
    key.target.position.copy(target); // over the left shoulder of the one who looks: flat enough to show the edges
    key.position.set(-0.75, 1, 0.6).applyQuaternion(camera.quaternion).multiplyScalar(300).add(target);
    key.target.updateMatrixWorld();
    const focus = camera.position.distanceTo(target) + 45, W = canvas.width, H = canvas.height; // sharp down to the leg side of the head
    if (shot.width !== W || shot.height !== H) shot.setSize(W, H);
    lens.uniforms.uSize.value.set(W, H); lens.uniforms.uFocus.value = focus; lens.uniforms.uBlur.value = (H / 800) * 24 * (1 - far);
    renderer.setRenderTarget(shot); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.render(sheet, only);
    onFrame();
  }
  // a point of the back (frame of the head) in pixels of the page
  const spot = new THREE.Vector3(), project = (x, y) => {
    const E = head.area, h = head.height(Math.min(E[2], Math.max(E[0], x)), Math.min(E[3], Math.max(E[1], y))), r = canvas.getBoundingClientRect();
    spot.set(...head.toPart(x, y, h)).applyMatrix4(way.uMove.value).applyMatrix4(group.matrix).project(camera);
    return [r.left + ((spot.x + 1) / 2) * r.width, r.top + ((1 - spot.y) / 2) * r.height];
  };
  // --- the picture: what is behind the head is out of focus, less so from farther away
  const shot = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) });
  const lens = new THREE.ShaderMaterial({
    uniforms: { tShot: { value: shot.texture }, tDepth: { value: shot.depthTexture }, uSize: { value: new THREE.Vector2() }, uNear: { value: camera.near }, uFar: { value: camera.far }, uFocus: { value: 200 }, uBlur: { value: 0 } },
    vertexShader: "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }", depthTest: false, depthWrite: false,
    fragmentShader: /* glsl */ `
      #include <packing>
      uniform sampler2D tShot, tDepth; uniform vec2 uSize; uniform float uNear, uFar, uFocus, uBlur;
      float blurAt(vec2 q) { float z = -perspectiveDepthToViewZ(texture2D(tDepth, q).r, uNear, uFar); return uBlur * clamp(1.0 - uFocus / z, 0.0, 1.0); }
      void main() {
        vec2 q = gl_FragCoord.xy / uSize, e = 1.0 / uSize, slope = vec2(0.0); float mine = blurAt(q), own = mine, least = mine;
        for (int i = 0; i < 8; i++) { vec2 p = vec2(cos(float(i) * 0.7853982), sin(float(i) * 0.7853982)); float k = blurAt(q + p * 1.2 * e); slope += p * k; own = max(own, k); least = min(least, k); }
        bool rim = own > 0.7 && least < 0.35 * own; if (!rim) own = mine; vec3 here = min(texture2D(tShot, q).rgb, 4.0); vec4 sum = vec4(here, 1.0);
        if (own > 0.7) for (int i = 1; i < 72; i++) {
          float r = own * sqrt(float(i) / 72.0), a = float(i) * 2.3999632;
          vec2 p = q + r * vec2(cos(a), sin(a)) / uSize;
          float w = smoothstep(r * 0.6 - 1.0, r * 0.6 + 0.5, blurAt(p)); // nothing sharp runs out into the blur
          sum += vec4(min(texture2D(tShot, p).rgb, 4.0), 1.0) * w * (1.0 - 0.75 * float(i) / 72.0);
        }
        vec3 c = sum.rgb / sum.a; // beside the head: no farther from the blur than the head itself, so its edge is smooth
        float shade = mix(1.0, 0.72, smoothstep(0.0, 1.0, own / max(uBlur, 1e-3) * 1.6) * smoothstep(0.0, 8.0, uBlur));
        c *= shade;
        if (rim) { vec3 edge = min(texture2D(tShot, q - normalize(slope + 1e-5) * 2.0 * e).rgb, 4.0); c = mine > 0.35 * own ? mix(c, clamp(here * shade, min(edge, c), max(edge, c)), 0.8) : clamp(here, min(edge, c), max(edge, c)); }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lens), only = new THREE.Camera();
  sheet.frustumCulled = false;
  frame();
  return { moving: () => !!move, setHead, setBack, stand, draw, project, loadSetup, setColor: (hex) => { for (const m of [plastic, plain]) m.color.set(hex).lerp(new THREE.Color("white"), 0.035); draw(); } /* black plastic is never quite black */, whole: () => (goal ? goal.dist : dist) > 1200 };
}

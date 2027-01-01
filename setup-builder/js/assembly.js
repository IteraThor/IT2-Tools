// The assembly as one long movement with chapters, made for exactly this setup. Order and screws follow the manual of the IT2; what the
// manual does not cover (ring from parts, shroud, rotating mount) is worked out on the models.
import { Quaternion, Matrix4, Vector3 } from "../../ring-studio/vendor/three.module.js";
import { Timeline, HOME, GONE, at, out, soft, into } from "./motion.js";
import { C, FOOT, HEADSCREW, ringScrew } from "./scene.js";
import { SIZES, LIGHTS, isOwn } from "./setup.js";

const turn = (x, y) => new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(...x), new Vector3(...y), new Vector3(...x).cross(new Vector3(...y))));
const upright = (a) => turn([Math.sin(a), 0, Math.cos(a)], [0, 1, 0]), same = new Quaternion();
const DOWN = { p: [0, 181.2 - C, 0], q: turn([-1, 0, 0], [0, 0, -1]) }, UP = { p: [0, -153.2 - C, 0], q: turn([1, 0, 0], [0, 0, -1]) };   // ring on the table: front down, front up; the 12 is far away
const FLOAT = at(0, 66, 0), OVER = at(-9, 52, 0, [0, 0, 0.3]), HOOKED = at(0, 0, 0, [0, 0, 0.1]), TURNS = 22, AIR = 280;

export function assemble(now, lamp) {
  const T = new Timeline(), s = now.s, n = now.angles.length, steps = [], I = (id) => now.items.get(id), own = isOwn(s), wled = s.light === "wled", corona = s.light === "corona", plate = s.wall === "plate", rotating = s.mount === "rotating", insert = s.kind === "insert";
  const all = [...now.items.values()], kind = (re) => all.filter((i) => re.test(i.kind)), high = SIZES[s.size].mm, others = `other ${n - 1} arms`; let t = 0;
  for (const i of all) if (!/^(arm|ring)$/.test(i.kind)) T.move(i, 0, 0, GONE); T.move(lamp, 0, 0, at(0, 0, 0, null, 1, { v: 0 }));
  const step = (title, text, parts, tool, views) => { if (steps.length) steps.at(-1).end = t; steps.push({ t, title, text, parts, tool }); for (const [d, v] of views) T.view(t + d, v); };
  const stand = (i, x, z, a = 0) => I(`arm:${i}`).to([x, 0.5 - C, z], upright(a)), iron = I("iron"), key = I("key");
  const show = (i, d = 0.5, from = GONE, to = HOME, when = t) => T.move(i, when, d, to, { from, ease: out });
  // a screw goes in, with the hex key if it is the one people look at
  const drive = (id, when, p, hex = true, far = 15, len = 1.15) => {
    const i = I(id); T.move(i, when, 0.45, at(far, 0, 0, null, 1, { a: TURNS }), { from: at(far + 22, 0, 0, null, 0, { a: TURNS }), ease: out }).move(i, when + 0.6, len, HOME); T.sound(when + 0.6, "turn", hex ? 1 : 0.5);
    if (hex) T.move(key, when + 0.3, 0.3, at(p[0] + far + 1.9, p[1], p[2], null, 1, { a: TURNS }), { from: at(p[0] + far + 40, p[1], p[2], null, 0, { a: TURNS }), ease: out }).move(key, when + 0.6, len, at(p[0] + 1.9, p[1], p[2])).move(key, when + 0.65 + len, 0.3, at(p[0] + 30, p[1], p[2], null, 0));
    return when + 0.7 + len;
  };
  const pair = (a, b, when, p, hex) => { const e = drive(a, when, p, hex); return drive(b, hex ? e - 0.1 : when + 0.3, [p[0], p[1], -p[2]], hex); };

  // ---------- one arm, up close
  const look = (yaw, pitch, dist, y, x = 0) => [yaw, pitch, dist, x, y, 0];
  T.move(I("arm:0"), 0, 0, stand(0, 0, 0, 0.5)); for (let i = 1; i < n; i++) T.move(I(`arm:${i}`), 0, 0, stand(i, (i - (n - 1) / 2) * 190, 0, 0.35)); const X = 0.5;
  if (insert) {
    step("Press in the heat inserts", "Put an insert on each hole and let the hot soldering iron sink it in slowly, until it is flush: two in the leg, two in the head.", [[4, "M4 heat insert"]], "Soldering iron", [[0, look(X + 0.75, 0.12, 620, 178)], [1.2, look(X + 0.7, 0.14, 460, 176)], [5.6, look(X + 0.55, 0.16, 470, 212)], [8.4, look(X + 0.5, 0.12, 640, 205)]]);
    show(I("leg:0"), 0.6); show(I("head:0"), 0.6, at(0, 90, 0, null, 0), FLOAT); let w = t + 1;
    for (const [id, x, y, z] of [["insert-leg-0", 10.3, 159.71, 7.95], ["insert-leg-1", 10.3, 159.71, -7.95], ["insert-head-0", 0.6, 237.52, 11], ["insert-head-1", 0.6, 237.52, -11]]) {
      T.move(I(`${id}:0`), w, 0.4, at(8.2), { from: at(26, 0, 0, null, 0), ease: out }).move(I(`${id}:0`), w + 0.7, 0.85, HOME);
      T.move(iron, w + 0.3, 0.35, at(x + 8.2 - 6.5, y, z), { from: at(x + 48, y, z, null, w > t + 1.1 ? 1 : 0), ease: soft }).move(iron, w + 0.7, 0.85, at(x - 6.5, y, z)).move(iron, w + 1.6, 0.35, at(x + 44, y, z, null, id === "insert-head-1" ? 0 : 1)); T.sound(w + 0.7, "hiss"); w += 1.85;
    }
    t = w + 0.3;
  }
  step("Hook the head into the leg", `The hook goes in at the back, then tip the head forward. Two M4x10 screws hold it, hand tight is enough.`, [[1, "Leg"], [1, `Head, ${SIZES[s.size].name}`], [2, "M4x10 screw"]], "3 mm hex key", [[0, look(X + 0.9, 0.1, 620, 200)], [2, look(X + 0.95, 0.12, 560, 185)], [3.4, look(X + 0.55, 0.16, 440, 178)], [7.2, look(X + 0.5, 0.14, 560, 185)]]);
  if (!insert) { show(I("leg:0"), 0.6); show(I("head:0"), 0.6, at(0, 90, 0, null, 0), FLOAT); t += 0.8; }
  T.move(I("head:0"), t + 0.5, 0.6, OVER).move(I("head:0"), t + 1.2, 0.8, HOOKED, { bow: [-2, 0, 0] }).move(I("head:0"), t + 2.1, 0.4, HOME, { ease: into }).sound(t + 2.45, "click");
  t = pair("m4-head-0:0", "m4-head-1:0", t + 3, HEADSCREW, true) + 0.4;

  step("Pull the cable through", "Push the USB cable in at the foot, pull it out at the top and plug it into the cam.", [[1, "USB cable of the cam"]], null, [[0, look(X + 0.6, 0.1, 620, 180)], [1.4, look(X + 1.0, 0.08, high * 2.15, high * 0.5)], [4.6, look(X + 0.8, 0.1, 620, high * 0.8)]]);
  for (const k of ["leg:0", "head:0"]) T.move(I(k), t + 0.3, 0.6, at(0, 0, 0, null, 1, { v: 0.42 })).move(I(k), t + 4, 0.6, HOME); T.move(I("usb:0"), t + 1, 2.8, HOME, { from: at(0, 0, 0, null, 1, { v: 0 }) }).sound(t + 1, "slide"); t += 4.8;

  step("Screw in the cam", "The lens looks out of the head. Two small screws are enough, they cut their own thread.", [[1, "USB cam"], [2, "M2x6 screw"]], "1.5 mm hex key", [[0, look(X + 0.15, -0.12, 560, high - 50)], [1.4, look(X + 0.1, -0.2, 430, high - 42)], [4.6, look(X + 0.1, -0.16, 470, high - 45)]]);
  T.move(I("cam:0"), t + 0.3, 1, HOME, { from: at(0, 8, -70, null, 0) }).sound(t + 1.2, "click", 0.6); for (const j of [0, 1]) T.move(I(`m2-${j}:0`), t + 1.5 + j * 1.2, 0.4, at(0, 0, -11, null, 1, { a: -TURNS }), { from: at(0, 0, -34, null, 0, { a: -TURNS }), ease: out }).move(I(`m2-${j}:0`), t + 2 + j * 1.2, 0.9, HOME).sound(t + 2 + j * 1.2, "turn", 0.6); t += 4.8;

  step("Click on the lid", "It is lens hood and lid in one. Press until it clicks.", [[1, "Lid with lens hood"]], null, [[0, look(X + 0.25, -0.05, 560, high - 50)], [1.9, look(X + 0.4, 0.05, 640, high - 70)], [2.8, look(X + 0.45, 0.08, 800, high * 0.62)]]);
  T.move(I("lid:0"), t + 0.3, 1.1, at(0, 2, -9), { from: at(0, 26, -95, [-0.5, 0, 0.2], 0), ease: out }).move(I("lid:0"), t + 1.5, 0.3, HOME, { ease: into }).sound(t + 1.75, "click"); t += 2.9;

  const row = (i) => (i - (n - 1) / 2) * 190;
  step(`Build the ${others} the same way`, `You need ${n} arms.`, [[n - 1, "Arm"]], null, [[0, look(X, 0.1, 900, high * 0.55)], [1.4, [0.25, 0.16, 1250, 0, high * 0.5, 0]], [4.4, [0.15, 0.18, 1300, 0, high * 0.5, 0]]]);
  T.move(I("arm:0"), t, 1.2, stand(0, row(0), 0, 0.35));
  for (let i = 1; i < n; i++) {
    const w = t + 0.6 + (i - 1) * 0.35, J = (k) => I(`${k}:${i}`); show(J("leg"), 0.5, at(0, 0, 0, null, 0), HOME, w); T.move(J("head"), w, 0.5, FLOAT, { from: at(0, 90, 0, null, 0), ease: out }).move(J("head"), w + 0.7, 0.9, HOME, { bow: [-4, 0, 0] });
    if (insert) for (const k of ["insert-leg-0", "insert-leg-1", "insert-head-0", "insert-head-1"]) T.move(J(k), w + 0.25, 0.4, HOME, { from: at(14, 0, 0, null, 0) });
    for (const j of [0, 1]) { T.move(J(`m4-head-${j}`), w + 1.5, 0.6, HOME, { from: at(20, 0, 0, null, 0, { a: TURNS }) }); T.move(J(`m2-${j}`), w + 2.1, 0.4, HOME, { from: at(0, 0, -16, null, 0, { a: -TURNS }) }); }
    T.move(J("usb"), w + 1.2, 1, HOME, { from: at(0, 0, 0, null, 1, { v: 0 }) }); T.move(J("cam"), w + 1.7, 0.5, HOME, { from: at(0, 4, -40, null, 0) }); T.move(J("lid"), w + 2.5, 0.6, HOME, { from: at(0, 20, -60, [-0.3, 0, 0], 0) }).sound(w + 3.05, "click", 0.7);
  }
  t += 4.2 + 0.35 * (n - 2);

  const park = (when) => { for (let i = 0; i < n; i++) T.move(I(`arm:${i}`), when, 1.1, stand(i, row(i), -560, 0.1)); };
  const table = (pitch, dist, yaw = 0, x = 0, z = 0) => [yaw, pitch, dist, x, 20, z], gone = (p) => at(0, 0, p, null, 0), ring = now.ring;

  // ---------- light ring on the table
  if (own) {
    const first = kind(wled ? /^part$/ : /^part$/), list = [...first].sort((a, b) => a.start - b.start); if (ring.tongue > 0) list.reverse(); const low = `arm:${ring.cable}`, name = wled ? "back halves" : "ring parts";
    const order = list.map((q) => q.label.replace(/[>.]/g, "")).filter(Boolean).slice(0, 3).join(", "), close = ring.open ? "" : " For the last one, lift the free end of the first part a little.", push = `Push each part down into the one before it until both lie flat.${close}`;
    step(`Put the ${name} together`, wled ? `Work on a flat table, open side down. They have no numbers: all are the same except the ${n} for the arms${ring.open || s.shape ? "" : `, which are every ${n === 3 ? "4th" : "3rd"} part`}. ${push}` : `Work on a flat table, front side down, in the order of the numbers on the back: ${ring.open ? "start at one end, then " : ""}${order} and so on. ${push}`, [[list.length, wled ? "Ring part, back half" : "Ring part"]], null, [[0, [0.15, 0.2, 1350, 0, 120, 0]], [1.4, [0, 0.72, 620, -110, 30, -320]], [3, [0.1, 0.78, 700, -190, 30, -270]], [5, table(0.95, 1650)], [7.2, table(0.8, 1800)]]);
    park(t); T.move(ring, t, 0, ring.to(DOWN.p, DOWN.q)); list.forEach((p, i) => T.move(p, t + 1.1 + i * 0.36, 0.45, at(0, 0, -46), { from: gone(-110), ease: out }).move(p, t + 1.6 + i * 0.36, 0.34, HOME, { ease: into }).sound(t + 1.9 + i * 0.36, "click", 0.55)); t += 2.4 + list.length * 0.36 + 0.5;
    if (wled) {
      step("Glue in the color strip", "Turn the ring over. The strip goes around the inner wall of the channel and shines outwards, its cable comes out at the leg with the cable hole.", [[1, "Color strip"]], null, [[0, table(0.8, 1800)], [0.8, table(0.6, 2150, 0.15)], [2.2, table(0.7, 1500, 0.3)], [5.4, table(0.75, 1600, -0.2)]]);
      T.move(ring, t + 0.1, 1.3, ring.to(UP.p, UP.q), { bow: [0, 330, 0] }); const g = I("strip-color"); T.move(g, t + 1.5, 3.4, HOME, { from: at(0, 0, 0, null, 1, { v: 0 }) }).sound(t + 1.5, "slide"); T.move(I("roll"), t + 1.3, 0.2, at(0, 0, 0, null, 1, { v: 0, a: 1 }), { from: at(0, 0, 0, null, 0, { v: 0, a: 1 }) }).move(I("roll"), t + 1.5, 3.4, at(0, 0, 0, null, 1, { v: 1, a: 1 })).move(I("roll"), t + 4.95, 0.3, at(0, 0, 0, null, 0, { v: 1, a: 1 })); t += 5.6;
      const f = kind(/^front$/).sort((a, b) => a.start - b.start); step("Press on the front halves", "Their number is on the inside. Every front half sits over the joint of two back halves. Press all around until the snaps click.", [[f.length, "Ring part, front half"]], null, [[0, table(0.75, 1600, -0.2)], [2, table(0.85, 1650, 0.1)], [5.4, table(0.7, 1750)]]);
      f.forEach((p, i) => T.move(p, t + 0.3 + i * 0.3, 0.5, at(0, 0, 26), { from: gone(90), ease: out }).move(p, t + 0.85 + i * 0.3, 0.3, HOME, { ease: into }).sound(t + 1.1 + i * 0.3, "click", 0.55)); t += 1.5 + f.length * 0.3 + 0.4;
    }
    step("Glue in the white LED strip", `${wled ? "Turn the ring over again. " : ""}It goes all around the inside, pushed up against the front${ring.open ? "" : ". Start and end at the leg with the cable hole"}. Solder or clip its two wires on first if they are still loose.`, [[1, "White LED strip"]], null, wled ? [[0, table(0.7, 1750)], [0.8, table(0.6, 2150, 0.1)], [2.9, table(0.6, 1150, 0.25, 0, 90)], [6.3, table(0.7, 1500, -0.15)]] : [[0, table(0.8, 1800)], [1.6, table(0.6, 1150, 0.25, 0, 90)], [5, table(0.7, 1500, -0.15)]]);
    if (wled) { T.move(ring, t + 0.1, 1.3, ring.to(DOWN.p, DOWN.q), { bow: [0, 330, 0] }); t += 1.3; }
    T.move(I("strip"), t + 0.6, 3.6, HOME, { from: at(0, 0, 0, null, 1, { v: 0 }) }).sound(t + 0.6, "slide"); T.move(I("roll"), t + 0.35, 0.25, at(0, 0, 0, null, 1, { v: 0 }), { from: at(0, 0, 0, null, 0, { v: 0 }) }).move(I("roll"), t + 0.6, 3.6, at(0, 0, 0, null, 1, { v: 1 })).move(I("roll"), t + 4.25, 0.3, at(0, 0, 0, null, 0, { v: 1 })); t += 5;
    if (s.shroud) {
      const sh = kind(/^sheet$/).sort((a, b) => a.n - b.n), c = sh.findIndex((q) => q.meshes[0].geometry.userData.cable); step("Snap in the shroud", "Each sheet slides down into the one before it and snaps into the groove of the ring. The sheet with the notch belongs at the leg with the cable hole.", [[12, "Shroud sheet"]], null, [[0, table(0.7, 1500, -0.15)], [1.5, table(0.55, 1750, 0.2)], [5.5, table(0.5, 1800, 0)]]);
      sh.forEach((p, i) => T.move(p, t + 0.3 + i * 0.36, 0.4, at(0, 0, -150), { from: gone(-210), ease: out }).move(p, t + 0.72 + i * 0.36, 0.55, HOME, { ease: soft }).sound(t + 1.2 + i * 0.36, "click", 0.5)); t += 1.6 + 12 * 0.36 + 0.3;
    }
  }

  // ---------- arms and ring become one
  const o = now.angles.map((d) => [Math.sin((d * Math.PI) / 180), Math.cos((d * Math.PI) / 180)]), away = (i, d, z = AIR) => at(o[i][0] * d, o[i][1] * d, z), a0 = now.angles[0] * Math.PI / 180, near = (yaw, pitch, dist, i = 0, r = 330, z = AIR + 150) => [yaw, pitch, dist, o[i][0] * r, C + o[i][1] * r, z], whole = (yaw, pitch, dist, z = 120) => [yaw, pitch, dist, 0, C - 10, z];
  const inward = (i) => -Math.sign(o[i][0] || 1) * 0.7, fix = ringScrew(s);
  if (corona) {
    step("Screw on the Corona adapters", "The lower part goes on the front of each leg with two M4x10.", [[n, "Corona adapter, bottom"], [2 * n, "M4x10 screw"]], "3 mm hex key", [[0, [0.15, 0.18, 1300, 0, high * 0.5, 0]], [1.4, [0.7, 0.16, 620, row(0), 165, 0]], [5.2, [0.3, 0.16, 1200, 0, high * 0.5, 0]]]);
    for (let i = 0; i < n; i++) T.move(I(`corona-bottom:${i}`), t + 0.5 + i * 0.15, 0.8, HOME, { from: at(60, 0, 0, null, 0), ease: out }); const e = pair("m4-ring-0:0", "m4-ring-1:0", t + 1.4, fix, true); for (let i = 1; i < n; i++) pair(`m4-ring-0:${i}`, `m4-ring-1:${i}`, t + 1.9 + i * 0.3, fix, false); t = e + 0.5;
    step("Lay in the ring", `Hold the arms around your ${LIGHTS[s.light]}, hook in the upper adapter parts and press them down until they click.`, [[1, LIGHTS[s.light]], [n, "Corona adapter, top"]], null, [[0, [0.3, 0.16, 1200, 0, high * 0.5, 0]], [1.6, whole(0.5, 0.12, 2300, AIR)], [3.2, near(inward(0), 0.05, 620)], [5.4, whole(0.3, 0.1, 2400, AIR)]]);
    T.move(I("bought"), t + 0.4, 0.8, at(0, 0, 0), { from: at(0, 0, 90, null, 0), ease: out }); T.move(ring, t, 0, at(0, 0, AIR)); for (let i = 0; i < n; i++) { T.move(I(`arm:${i}`), t + 0.2, 1.2, away(i, 70)).move(I(`arm:${i}`), t + 1.6, 0.8, away(i, 0)); T.move(I(`corona-top:${i}`), t + 2.5 + i * 0.1, 0.8, at(0, 3, 0, [0, 0, -0.22]), { from: at(20, 40, 0, [0, 0, -0.5], 0), ease: out }).move(I(`corona-top:${i}`), t + 3.5 + i * 0.1, 0.35, HOME, { ease: into }).sound(t + 3.8 + i * 0.1, "click"); } t += 5.6;
  } else {
    const c = own ? ring.cable : 0;
    step(own ? "Thread the strip's wires" : "Put the arms around the ring", own ? `Before you screw the arms on: pull the two wires of the LED strip${wled ? " and the cable of the color strip" : ""} through the hole in the front of this leg and out at the foot.` : `The arms fit the holes in the back of your ${LIGHTS[s.light]}.`, own ? [] : [[1, LIGHTS[s.light]], [n, "Arm"]], null, [[0, own ? table(0.5, 1800) : [0.3, 0.16, 1250, 0, high * 0.5, 0]], [1.8, whole(0.55, 0.1, 2350, AIR)], ...(own ? [[3.2, near(inward(c), 0.12, 900, c, 340, AIR + 90)], [5.8, near(inward(c), 0.1, 950, c, 340, AIR + 90)]] : [[3.4, whole(0.45, 0.1, 2300, AIR)]])]);
    if (own) T.move(ring, t + 0.1, 1.5, at(0, 0, AIR)); else { T.move(ring, t, 0, at(0, 0, AIR)); T.move(I("bought"), t + 0.4, 0.9, HOME, { from: at(0, 0, 90, null, 0), ease: out }); }
    for (let i = 0; i < n; i++) T.move(I(`arm:${i}`), t + 0.4, 1.4, away(i, i === c ? 46 : 80)).move(I(`arm:${i}`), own ? (i === c ? t + 2 : t + 4.9) : t + 2.1, 0.8, away(i, 0));
    if (own) { const w = I(`power:${c}`); for (const k of [`leg:${c}`]) T.move(I(k), t + 2.7, 0.4, at(0, 0, 0, null, 1, { v: 0.28 })).move(I(k), t + 5.2, 0.5, HOME); T.move(w, t + 3, 2.2, HOME, { from: at(0, 0, 0, null, 1, { v: 0 }) }).sound(t + 3, "slide"); t += 6; } else t += 3.5;
    step("Screw the arms to the ring", "Two M4x10 from the inside for every arm. Hand tight is enough.", [[2 * n, "M4x10 screw"]], "3 mm hex key", [[0, whole(0.5, 0.1, 2300, AIR)], [1.3, near(-Math.sign(o[0][0] || 1) * 1.1, 0.06, 430, 0, 335, AIR + 160)], [4.4, near(-Math.sign(o[0][0] || 1) * 1.0, 0.08, 470, 0, 335, AIR + 160)], [6.2, whole(0.4, 0.1, 2400, AIR)]]);
    const e = pair("m4-ring-0:0", "m4-ring-1:0", t + 1, fix, true); for (let i = 1; i < n; i++) pair(`m4-ring-0:${i}`, `m4-ring-1:${i}`, t + 1.3 + i * 0.4, fix, false); t = e + 1;
  }

  // ---------- board and wall; arms and ring wait out of the picture
  const wait = (when) => { for (let i = 0; i < n; i++) { T.move(I(`arm:${i}`), when, 0.9, away(i, 0, 900)); } T.move(ring, when, 0.9, at(0, 0, 900)); }, hide = (when, f) => { for (let i = 0; i < n; i++) T.move(I(`arm:${i}`), when, 0.5, { ...away(i, 0, 900), f }); T.move(ring, when, 0.5, { ...at(0, 0, 900), f }); };
  const wallIn = () => { T.move(I("wall"), t + 0.2, 0.9, HOME, { from: GONE }); if (plate) T.move(I("plate"), t + 0.6, 0.9, HOME, { from: GONE }); };
  if (rotating) {
    step("Screw the mount to the baseplate", `The round middle of the cradle is the middle of the board, 1.73 m above the floor. The hook goes inside it. The baseplate is still in development, this step can change.`, [[1, "Cradle"], [1, "Hook"], [5, "M4x10 screw"]], "3 mm hex key", [[0, whole(0.4, 0.1, 2400, AIR)], [1.4, [0.45, 0.12, 900, 0, C, 0]], [4.6, [0.3, 0.1, 820, 0, C, 0]]]);
    hide(t, 0); wallIn(); T.move(I("mount-cradle"), t + 1.2, 0.8, HOME, { from: at(0, 0, 90, null, 0), ease: out }); T.move(I("mount-hook"), t + 1.5, 0.8, HOME, { from: at(0, 0, 110, null, 0), ease: out }); kind(/^mount-screw$/).forEach((i, k) => T.move(i, t + 2.3 + k * 0.25, 0.4, at(0, 0, 14, null, 1, { a: TURNS }), { from: at(0, 0, 50, null, 0, { a: TURNS }), ease: out }).move(i, t + 2.8 + k * 0.25, 0.8, HOME).sound(t + 2.8 + k * 0.25, "turn", 0.6)); t += 5;
    step("Screw the disc to the board", "Exactly in the middle of the back. Four wood screws 4x16, no longer, so they stay inside the board.", [[1, "Disc"], [4, "4x16 mm wood screw"]], "Screwdriver", [[0, [0.3, 0.1, 820, 0, C, 0]], [1.5, [-0.45, 0.14, 1100, 0, C, 430]], [4.8, [-0.35, 0.12, 1200, 0, C, 430]]]);
    for (const k of ["wall", "plate", "mount-cradle", "mount-hook", ...kind(/^mount-screw$/).map((i) => i.id)]) if (I(k)) T.move(I(k), t + 0.2, 0.5, GONE).move(I(k), t + 5.1, 0.7, HOME); const turned = at(0, 0, 440, [0, Math.PI, 0]); T.move(I("board"), t + 0.5, 0.8, turned, { from: { ...turned, f: 0 }, ease: out }); T.move(I("mount-disc"), t + 1.5, 0.8, HOME, { from: at(0, 0, -90, null, 0), ease: out }); for (let i = 0; i < 4; i++) T.move(I(`wood:${i}`), t + 2.4 + i * 0.3, 0.4, at(0, 0, -18, null, 1, { a: TURNS }), { from: at(0, 0, -50, null, 0, { a: TURNS }), ease: out }).move(I(`wood:${i}`), t + 2.9 + i * 0.3, 0.8, HOME).sound(t + 2.9 + i * 0.3, "turn", 0.6); t += 5;
    step("Hang up the board", "The disc drops into the cradle and the hook holds it. To turn the board: lift, turn, put back. Then put the surround around it.", [[1, "Dartboard"], [1, "Surround"]], null, [[0, [-0.35, 0.12, 1200, 0, C, 430]], [1.5, [0.7, 0.12, 2100, 0, C, 60]], [4.2, whole(0.4, 0.08, 2300)]]);
    T.move(I("board"), t + 0.3, 1.5, at(0, 14, 60)).move(I("board"), t + 2, 0.9, HOME).sound(t + 2.85, "click"); t += 3.1;
  } else {
    step("Hang up the board", plate ? "The hanger of your board goes in the middle of the baseplate. The baseplate is still in development, this step can change." : "The bull is 1.73 m above the floor. Fix the hanger of your board, hang the board and put the surround around it.", [[1, "Dartboard"], [1, "Surround"], ...(plate ? [] : [[2, "4 mm wall screw"]])], plate ? null : "Drill, level", [[0, whole(0.4, 0.1, 2400, AIR)], [1.5, whole(0.55, 0.1, 2100, 40)], [4.4, whole(0.4, 0.08, 2300)]]);
    hide(t, 0); wallIn(); T.move(I("bracket"), t + 1, 0.6, HOME, { from: at(0, 0, 60, null, 0), ease: out }); T.move(I("board"), t + 1.7, 1, HOME, { from: at(0, 10, 220, null, 0) }).sound(t + 2.6, "click"); t += 2.8;
  }
  T.move(I("surround"), t, 1, HOME, { from: at(0, 0, 200, null, 0) }); t += 1.6;

  step(plate ? "Screw the arms to the baseplate" : "Screw everything to the wall", plate ? "Hold arms and ring over the board and screw the feet to the baseplate. It is still in development, this step can change." : `Hold arms and ring over the board so the ring has the same distance all around. Mark two holes per foot, one in front and one behind, diagonally. Take it off, drill, screw it on.`, plate ? [] : [[2 * n, "4 mm wall screw"]], plate ? null : "Drill, level, pencil", [[0, whole(0.4, 0.08, 2300)], [1.8, whole(0.7, 0.14, 2200)], [3, near(Math.sign(o[0][0] || 1) * 0.7, 0.22, 460, 0, 385, 20)], [5.4, near(Math.sign(o[0][0] || 1) * 0.66, 0.22, 500, 0, 385, 20)]]);
  hide(t, 1); for (let i = 0; i < n; i++) T.move(I(`arm:${i}`), t + 0.6, 1.8, HOME); T.move(ring, t + 0.6, 1.8, HOME); T.sound(t + 2.35, "click");
  for (let i = 0; i < n; i++) for (const j of [0, 1]) T.move(I(`wallscrew-${j}:${i}`), t + 2.7 + i * 0.15 + j * 0.5, 0.4, at(0, 0, 16, null, 1, { a: TURNS }), { from: at(0, 0, 60, null, 0, { a: TURNS }), ease: out }).move(I(`wallscrew-${j}:${i}`), t + 3.2 + i * 0.15 + j * 0.5, 1, HOME); T.sound(t + 3.2, "turn").sound(t + 3.7, "turn"); t += 5.6;

  const foot = (yaw, dist, pitch = 0.2) => near(Math.sign(o[0][0] || 1) * yaw, pitch, dist, 0, 372, 20), SHOE = at(30, 6, 0, [0, 0, 0.35], 0), BACK = at(-30, 6, 0, [0, 0, -0.35], 0);
  const click = (id, from, when) => T.move(I(id), when, 0.7, at(from.p[0] * 0.12, 2, 0, [0, 0, Math.sign(from.p[0]) * 0.16]), { from, ease: out }).move(I(id), when + 0.75, 0.3, HOME, { ease: into }).sound(when + 1, "click", 0.7);
  if (s.shroud) {
    step("Click on the back shoes", "They cover the screws. Hook in first, then press down.", [[n, "Back shoe"]], null, [[0, near(Math.sign(o[0][0] || 1) * 0.66, 0.22, 500, 0, 385, 20)], [1, foot(0.9, 500)], [2.2, foot(0.9, 580)]]); for (let i = 0; i < n; i++) click(`shoe-back:${i}`, BACK, t + 0.5 + i * 0.1); t += 2.4;
    step("Front shoes and shroud", `Take out the ${2 * n} screws of the ring and pull the ring 10 mm towards you. Click on the front shoes, then push the ring back: the sheets drop into the slots. Put the screws back in.`, [[n, "Front shoe with slot"]], "3 mm hex key", [[0, foot(0.9, 580)], [1.6, near(-Math.sign(o[0][0] || 1) * 1.05, 0.06, 620, 0, 340, 110)], [3.2, near(-Math.sign(o[0][0] || 1) * 0.85, 0.02, 480, 0, 345, 45)], [5.6, near(-Math.sign(o[0][0] || 1) * 0.85, 0.02, 520, 0, 345, 60)], [7, near(-Math.sign(o[0][0] || 1) * 1, 0.06, 640, 0, 340, 110)], [8.6, whole(0.5, 0.1, 2200)]]);
    for (let i = 0; i < n; i++) { for (const j of [0, 1]) T.move(I(`m4-ring-${j}:${i}`), t + 0.8, 0.8, at(15, 0, 0, null, 1, { a: TURNS })).move(I(`m4-ring-${j}:${i}`), t + 1.6, 0.3, at(34, 0, 0, null, 0, { a: TURNS })).move(I(`m4-ring-${j}:${i}`), t + 5.9, 0.4, at(15, 0, 0, null, 1, { a: TURNS })).move(I(`m4-ring-${j}:${i}`), t + 6.4, 1, HOME); click(`shoe-front:${i}`, SHOE, t + 3 + i * 0.1); }
    T.move(I("surround"), t + 1, 0.6, at(0, 0, 0, null, 1, { v: 0.12 })).move(I("surround"), t + 7, 0.8, HOME); T.move(ring, t + 2, 0.7, at(0, 0, 12)).move(ring, t + 4.7, 0.9, HOME).sound(t + 5.5, "click").sound(t + 0.8, "turn").sound(t + 6.4, "turn"); t += 8.4;
  } else { step("Click on the shoes", "They cover the screws: one in front, one behind on every foot. Hook in first, then press down.", [[2 * n, "Shoe"]], null, [[0, near(Math.sign(o[0][0] || 1) * 0.66, 0.22, 500, 0, 385, 20)], [1.1, foot(0.8, 470)], [3, foot(0.75, 540)]]); for (let i = 0; i < n; i++) { click(`shoe-back:${i}`, BACK, t + 0.5 + i * 0.1); click(`shoe-front:${i}`, SHOE, t + 1.3 + i * 0.1); } t += 3.3; }

  step("Plug in and switch on", own ? `Put the DC socket on the wires, red is +, black is -, and plug in the 12 V supply.${wled ? " The color strip goes to the WLED controller." : ""} The ${n} cams go to your PC by USB. Done!` : `Plug in the ${LIGHTS[s.light]}, the ${n} cams go to your PC by USB. Done!`, own ? [[1, "DC socket"], [1, "12 V supply"], ...(wled ? [[1, "WLED controller"]] : [])] : [], null, [[0, foot(0.75, 540)], [1.6, own ? near(Math.sign(o[ring.cable][0] || 1) * -0.5, 0.3, 720, ring.cable, 300, 20) : whole(0.5, 0.1, 2300)], [3, whole(0.3, 0.06, 2500)], [6, whole(-0.25, 0.05, 2700)]]);
  if (own) T.move(I(`socket:${ring.cable}`), t + 1, 0.9, HOME, { from: at(0, 0, 50, null, 0), ease: out }).sound(t + 1.8, "click"); T.move(lamp, t + 2.4, 1.1, at(0, 0, 0, null, 1, { v: 1 })).sound(t + 2.4, "light"); t += 6.2; steps.at(-1).end = t; T.length = t;
  return { T, steps };
}

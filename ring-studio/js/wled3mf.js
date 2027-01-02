// Print file of the WLED ring: painted front halves on two plates, front face down, and the back halves on a third one, wall
// side down (the long ones of the flat top for three arms on a fourth). A front half is one object of several solids: ring
// color, and clear for the light.

import { zipSync, strToU8 } from "../vendor/fflate.module.js";
import { num, RELS, TYPES, settingsFor, BED, STEP } from "./file3mf.js";
import { fileName, flip, isEnd, isLeg, kindOf, partList, way, DEPTH } from "./ring.js";

const FRONT = 5, PITCH = 29.2;       // front halves: like the parts of the normal ring
const FRONT_BACK = 9, PITCH_BACK = 18.4;
const ROUND_LOW = 329.2205;          // lowest y of a round front half, so that short ones lie on the same circle
// back halves are only 13.7 mm wide, all twelve of a round ring fit on one plate
// The snaps of the back halves were tested with these settings, so they keep them.
const TESTED = { wall_generator: "classic", infill_wall_overlap: "15%", initial_layer_line_width: "0.5", min_bead_width: "85%", initial_layer_flow_ratio: "1" };

const TOWER = ["191", "193"];        // prime tower, front left corner; with four colors and clear it is 63 mm wide
// The first layer is 0.1 mm high (smoother front), all others 0.2: the lowest 0.2 mm of every part are squeezed to that and the rest
// moves down by 0.1 mm. So snaps and clear pieces get the same layers as in the tested prints with 0.2 mm everywhere.
const squeeze = (z) => (z < 0.2 ? z / 2 : z - 0.1);

// Clear pieces print without any hollow, or the light breaks in it and shows patches: walls all the way in, along the ring.
const SOLID = Object.entries({ wall_loops: "20", sparse_infill_density: "100%" }).map(([k, v]) => `<metadata key="${k}" value="${v}"/>`).join("");

// Places on the bed. Round pieces are stacked like bowls: row = which one from the front, turn = degrees to lay a short one
// straight; the closing wall of a wide end is deeper, the next row keeps away from it. The others have the middle of their mesh at x, y (mm) after a turn of so many degrees, or their left front corner
// at left, low. Found by a small search, the prime tower and the corner the printer keeps free are left out.
const FLAT_FRONTS = {                // both long halves of a flat top and the round ones between them
  3: { wflat3l: [354.2, 124, 156.9], wflat3r: [117.7, 172.4, 107.5], round: [[118.2, 54.1, 115.7], [299.1, 106.6, 93.3]] },
  4: { wflat4l: [165, 139.5, 127.5], wflat4r: [327.9, 123.8, 182.2], round: [[276.9, 32.8, 99.9], [356.4, 154.2, 30.5], [146.6, 162.3, 129.1]] },
};
const FLAT_BACKS = { bflat3r: [294.6, 195.3, 130.4], bflat3l: [115.3, 72.5, 132.6] };
const ROOM = 5.8, LOST = 1.9, MOST = 2.9, AHEAD = 1.5;        // the ring has grown behind a backlit word: mm all rows of a plate can move back together, and how much of it fits between two rows anyway, the most one row needs (further out the slope of the grown part sets the distance), and how much nearer to the front edge of the bed such a plate starts
const LAY = { wwider: -9.7, wwidel: 2.2, bwider: -5.3, bwidel: 5.1 };
const at = ([turn, x, y]) => ({ turn, x, y });
// [{ front, list: [{ n or kind, leg, place }] }]. grow(n): how far part n has grown outwards, mm
export function wledPlates(grow = () => 0) {
  const all = partList().map(flip).sort((a, b) => a - b), kind = (n) => kindOf(flip(n)), row = (n, i) => ({ n, place: { row: i, turn: LAY[kind(n)] || 0 } });
  const odd = all.filter((n) => /^w(flat|end)/.test(kind(n))), round = all.filter((n) => !odd.includes(n)), find = (k) => odd.find((n) => kind(n) === k);
  let fronts;
  if (way.shape === "flat") {
    const four = !!find("wflat4r"), { round: free, ...long } = FLAT_FRONTS[four ? 4 : 3], a = round.slice(0, -free.length), b = round.slice(-free.length);
    fronts = [a.map(row), [...Object.keys(long).map((k) => ({ n: find(k), place: at(long[k]) })), ...b.map((n, i) => ({ n, place: at(free[i]) }))]];
    if (!four) fronts[0].push({ n: find("wflat3m"), place: { turn: 90, x: 16.5, y: 128 } }); // upright at the left edge
  } else if (way.shape) {
    // The closed ends are in ring color where all others are clear, that is 24 more changes of filament: both on one plate.
    const ends = odd.length ? [] : round.filter((n) => /^wwide/.test(kind(n))), free = round.filter((n) => !ends.includes(n));
    fronts = odd.length ? [free.slice(0, -3).map(row), free.slice(-3).map(row)] : [free.slice(0, 5).map(row), [...free.slice(5), ...ends].map(row)];
    // the end pieces of an open ring lie behind the round ones
    if (odd.length) fronts[1].push({ n: find("wendl"), place: { left: 8, low: 106 } }, { n: find("wendr"), place: { left: 128, low: 110 } });
  } else { const half = Math.ceil(round.length / 2); fronts = [round.slice(0, half).map(row), round.slice(half).map(row)]; }
  if (all.some((n) => grow(n))) fronts = withGrown(fronts, grow);
  // back halves: the ones for the arms first
  const order = (b) => (b.kind === "bleg" ? 0 : b.kind === "bplain" ? 1 : /^bwide/.test(b.kind) ? 2 : b.kind.endsWith("r") ? 3 : 4), backs = [...way.backs].sort((a, b) => order(a) - order(b)), one = [], more = [];
  backs.forEach(({ kind: k }, i) => {
    if (FLAT_BACKS[k]) more.push({ kind: k, place: at(FLAT_BACKS[k]) });
    else one.push({ kind: k, place: /^bend/.test(k) ? { left: k === "bendr" ? 30 : 70, low: FRONT_BACK + (i - (k === "bendl")) * PITCH_BACK + 13 } : /^bflat/.test(k) ? { left: 34, low: FRONT_BACK + i * PITCH_BACK + (k === "bflat4r" ? 12 : 18) } : { row: i + (k === backs.at(-1).kind && LAY[k] ? 0.7 : 0), turn: LAY[k] || 0 } });
  });
  return [...fronts.map((list) => ({ front: true, list })), { front: false, list: one }, ...(more.length ? [{ front: false, list: more }] : [])];
}
// Parts that have grown need more room. On a round ring they go to the front of their plate, away from the prime tower, and the rows behind
// them move back; what does not fit there, and all of them on the other rings, get plates of their own.
function withGrown(fronts, grow) {
  const need = (n) => Math.min(MOST, Math.max(0, grow(n) - LOST)), rows = (list, from = 0) => { let y = -AHEAD; return list.map((n, i) => { const q = { n, place: { row: from + i + y / PITCH, turn: LAY[kindOf(flip(n))] || 0 } }; y += need(n); return q; }); }, over = [];
  const kept = fronts.map((list) => {
    if (way.shape) { over.push(...list.filter((q) => grow(q.n))); return list.filter((q) => !grow(q.n)); }
    let used = 0;
    const big = [], rest = list.map((q) => q.n).filter((n) => { if (!grow(n)) return true; if (used + need(n) <= ROOM) { used += need(n); big.push(n); } else over.push({ n }); return false; });
    return big.length ? rows([...big, ...rest]) : list.map((q, i) => ({ ...q, place: { ...q.place, row: i } })).filter((q) => !grow(q.n));
  });
  const isLong = (n) => /^w(flat|end)/.test(kindOf(flip(n))), round = over.filter((q) => !isLong(q.n)).map((q) => q.n), long = over.filter((q) => isLong(q.n));
  for (let i = 0; i < round.length; i += 5) kept.push(rows(round.slice(i, i + 5)));
  for (const { n, place } of long) kept.push([{ n, place: kindOf(flip(n)) === "wflat3m" ? { turn: 90, x: 60, y: 128 } : place }]);
  return kept.filter((l) => l.length);
}
const title = (n) => (isEnd(flip(n)) ? `Front end piece beside ${fileName([n + 1, n - 1].find((m) => kindOf(flip(m))))}` : `Front ${fileName(n)}${isLeg(flip(n)) ? " (camera arm)" : ""}`);
const BACKS = { bleg: "Back (camera arm)", bplain: "Back", bwider: "Back, end right (camera arm)", bwidel: "Back, end left (camera arm)", bendr: "Back end piece, right", bendl: "Back end piece, left" };
const backTitle = (k) => BACKS[k] || `Back, flat top ${k.endsWith("r") ? "right" : "left"}`;
// how the points of these meshes get to a place on the bed; over: turned over, wall side down
function mover(meshes, place, pitch, over) {
  const c = Math.cos(((place.turn || 0) * Math.PI) / 180), s = Math.sin(((place.turn || 0) * Math.PI) / 180), low = over ? -1 : 1, box = (go) => {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const { pos } of meshes) for (let i = 0; i < pos.length; i += 3) { const [x, y] = go(pos[i], pos[i + 1]); if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }
    return b;
  };
  const z = over ? (q) => DEPTH - q : (q) => q;
  if (place.row !== undefined) {     // x = 0 of the mesh goes to the middle of the bed
    const go = (x, y) => [x * c - y * s, low * (x * s + y * c)], lo = over ? box(go)[1] : ROUND_LOW;
    return { to: (x, y, q) => { const p = go(x, y); return [p[0], p[1] - lo, z(q)]; }, x: BED / 2 - 0.4, y: pitch[0] + place.row * pitch[1] };
  }
  const b = box((x, y) => [x, low * y]), mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2;
  if (place.left !== undefined) return { to: (x, y, q) => [x - b[0], low * y - b[1], z(q)], x: place.left, y: place.low };
  return { to: (x, y, q) => { const X = x - mx, Y = low * y - my; return [X * c - Y * s, X * s + Y * c, z(q)]; }, x: place.x, y: place.y };
}

// fronts: [{ n, solids: [{ name, mesh, codes, clear }] }], backs: { kind: mesh }; colors: ring, art ..., clear last
export function buildWled(fronts, backs, colors, tpl, first = null, grow = undefined) {
  const files = [], add = (s) => files.push(strToU8(s)), clear = colors.length;
  add(`<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"><metadata name="Application">BambuStudio-${tpl.settings.version}</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><metadata name="Title">IT2 WLED ring</metadata><resources>`);
  let id = 0, serial = 100, items = "", objects = "";
  const list = wledPlates(grow), inst = list.map(() => ""), across = Math.ceil(Math.sqrt(list.length)); // Bambu Studio's own way to lay out plates
  // a mesh as a solid; to: where a point goes
  const solid = (name, mesh, codes, to) => {
    let out = [`<object id="${++id}" type="model" name="${name}"><mesh><vertices>`];
    const go = () => (add(out.join("")), (out = [])), { pos, tri } = mesh;
    for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = to(pos[i], pos[i + 1], pos[i + 2]); out.push(`<vertex x="${num(x)}" y="${num(y)}" z="${num(squeeze(z))}"/>`); if (out.length > 5000) go(); }
    out.push("</vertices><triangles>");
    for (let t = 0; t < tri.length; t += 3) { const c = codes?.[t / 3]; out.push(`<triangle v1="${tri[t]}" v2="${tri[t + 1]}" v3="${tri[t + 2]}"${c ? ` paint_color="${c}"` : ""}/>`); if (out.length > 5000) go(); }
    out.push("</triangles></mesh></object>");
    go();
    return id;
  };
  // places: [{ plate, x, y }]
  const object = (name, solids, places, extra = {}) => {
    const me = ++id;
    add(`<object id="${me}" type="model" name="${name}"><components>${solids.map((s) => `<component objectid="${s.id}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>`).join("")}</components></object>`);
    objects += `<object id="${me}"><metadata key="name" value="${name}"/><metadata key="extruder" value="1"/>${Object.entries(extra).map(([k, v]) => `<metadata key="${k}" value="${v}"/>`).join("")}${solids.map((s) => `<part id="${s.id}" subtype="${s.hollow ? "negative_part" : "normal_part"}"><metadata key="name" value="${s.name}"/><metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/><metadata key="extruder" value="${s.clear ? clear : 1}"/>${s.clear ? SOLID : ""}</part>`).join("")}</object>`;
    places.forEach(({ plate, x, y }, i) => {
      items += `<item objectid="${me}" transform="1 0 0 0 1 0 0 0 1 ${num(x + (plate % across) * STEP)} ${num(y - Math.floor(plate / across) * STEP)} 0" printable="1"/>`;
      inst[plate] += `<model_instance><metadata key="object_id" value="${me}"/><metadata key="instance_id" value="${i}"/><metadata key="identify_id" value="${(serial += 11)}"/></model_instance>`;
    });
  };
  for (const { n, solids } of fronts) {
    const plate = list.findIndex((p) => p.front && p.list.some((q) => q.n === n)), { to, x, y } = mover(solids.map((s) => s.mesh), list[plate].list.find((q) => q.n === n).place, [FRONT, PITCH]);
    object(title(n), solids.map((s) => ({ ...s, id: solid(s.name, s.mesh, s.codes, to) })), [{ plate, x, y }]);
  }
  // back halves: turned over; the same ones are one object with many copies
  const same = new Map();
  list.forEach(({ front, list: l }, plate) => { if (!front) for (const { kind, place } of l) { if (!same.has(kind)) same.set(kind, []); same.get(kind).push({ plate, place }); } });
  for (const [kind, l] of same) {
    const m = backs[kind], name = backTitle(kind), go = l.map(({ plate, place }) => ({ plate, ...mover([m], place, [FRONT_BACK, PITCH_BACK], true) }));
    object(name, [{ name, id: solid(name, m, null, go[0].to) }], go, TESTED);
  }
  add(`</resources><build>${items}</build></model>`);
  const model = new Uint8Array(files.reduce((s, f) => s + f.length, 0));
  files.reduce((o, f) => (model.set(f, o), o + f.length), 0);
  const range = (l) => { const n = l.map((q) => q.n).filter((q) => !isEnd(flip(q))).sort((p, q) => p - q), gap = n.some((q, i) => i && q - n[i - 1] > 1 && partList().map(flip).some((o) => o > n[i - 1] && o < q)); return gap ? n.map(fileName).join(", ") : `${fileName(n[0])} to ${fileName(n.at(-1))}`; };
  const bare = list.filter((p) => !p.front).length > 1, names = list.map((p) => (p.front ? `Fronts ${range(p.list)}` : !bare ? "All backs" : p.list.some((q) => q.kind === "bplain") ? "Round backs" : "Backs of the flat top"));
  const plateXml = names.map((n, i) => `<plate><metadata key="plater_id" value="${i + 1}"/><metadata key="plater_name" value="${n}"/><metadata key="locked" value="false"/>${inst[i]}</plate>`).join("");
  return zipSync({
    "[Content_Types].xml": strToU8(TYPES),
    "_rels/.rels": strToU8(RELS),
    "3D/3dmodel.model": model,
    "Metadata/model_settings.config": strToU8(`<?xml version="1.0" encoding="UTF-8"?><config>${objects}${plateXml}</config>`),
    "Metadata/project_settings.config": strToU8(JSON.stringify({ ...settingsFor(tpl, colors, false, list.length, first, true), wipe_tower_x: list.map(() => TOWER[0]), wipe_tower_y: list.map(() => TOWER[1]) }, null, 1)),
  }, { level: 6 });
}

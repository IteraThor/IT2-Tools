// How the dartboard and the surround look. Everything is drawn here, so there are no pictures or names of any maker in it.
import * as THREE from "../../ring-studio/vendor/three.module.js";

// n = its number in the link: never use one again. digits = a wire ring with numbers stands on it, otherwise they are printed; wire, digit = their colors
const RED = "#C4242C", GREEN = "#157A45", WHITE = "#EDEBE4", CREAM = "#E4D3A8";
export const BOARDS = {
  classic: { n: 0, name: "Classic", light: CREAM, dark: "#17171A", edge: "#131315", digits: true, wire: "#C9CBD0", digit: "#F1F0EC" },
  match: { n: 1, name: "Match", light: WHITE, dark: "#141416", edge: "#0E0E10", wire: "#B9BCC2", digit: "#F1F0EC" },
  stage: { n: 2, name: "Stage", light: WHITE, dark: "#141416", edge: "#0E0E10", wire: "#B9BCC2", digit: "#F1F0EC" },
  gray: { n: 3, name: "Gray edge", light: WHITE, dark: "#1B1C1F", edge: "#3C3E43", digits: true, wire: "#B9BCC2", digit: "#F1F0EC" },
  red: { n: 4, name: "Red edge", light: CREAM, dark: "#17171A", edge: "#131315", wire: "#B9BCC2", digit: "#F1F0EC" },
  dark: { n: 5, name: "Blackout", light: "#54555A", dark: "#2B2A2C", edge: "#232225", wire: "#8E9096", digit: "#D2A24C" },
};
export const SURROUNDS = { plain: { n: 0, name: "Plain" }, lines: { n: 1, name: "Lines" }, facets: { n: 2, name: "Facets" } };
export const FOAMS = [["Black", "#1C1C1E"], ["Gray", "#5C5F64"], ["Light gray", "#A9ACB0"], ["White", "#E6E5E0"], ["Red", "#B3202A"], ["Blue", "#1F55B0"], ["Navy", "#1C2C4E"], ["Green", "#1E6B45"], ["Pink", "#D9588F"], ["Gold", "#A98748"]];
// the lines: red, and white where red could not be seen
export const lineOn = (c) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); return r > 110 && r > 1.5 * g && r > 1.2 * b ? "#F1F0EC" : "#D22630"; };

const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5], R = 225.5, rad = (d) => (d * Math.PI) / 180;
const pen = (size, half) => { const c = document.createElement("canvas"); c.width = c.height = size; const x = c.getContext("2d"); x.scale(size / 2 / half, size / 2 / half); x.translate(half, half); x.textAlign = "center"; x.textBaseline = "middle"; return [c, x]; };      // mm, 0 = bull
const ring = (x, a, b, from, to, color) => { x.beginPath(); x.arc(0, 0, b, rad(from - 90), rad(to - 90)); x.arc(0, 0, a, rad(to - 90), rad(from - 90), true); x.closePath(); x.fillStyle = color; x.fill(); };
// words along the edge, in the lower half the other way round so they can be read
function word(x, text, at, r, px, color, gap = 0) {
  x.font = `${px}px "Russo One"`; x.fillStyle = color; const low = at > 90 && at < 270, w = [...text].map((c) => x.measureText(c).width + gap), all = w.reduce((a, b) => a + b, 0) - gap; let u = -all / 2;
  [...text].forEach((c, i) => { const a = rad(at) + ((low ? -1 : 1) * (u + (w[i] - gap) / 2)) / r; x.save(); x.rotate(a); x.translate(0, -r); if (low) x.rotate(Math.PI); x.fillText(c, 0, 0); x.restore(); u += w[i]; });
}
function number(x, i, r, px, color) { const a = rad(18 * i), f = Math.cos(a) < -1e-6 ? a - Math.PI : a, t = Math.sin(2 * f) / 2; x.save(); x.translate(r * Math.sin(a), -r * Math.cos(a)); x.rotate(t); x.font = `700 ${px}px Adventor`; x.fillStyle = color; x.fillText(String(ORDER[i]), 0, px * 0.04); x.restore(); }
const EDGE = {
  match(x) { for (let i = 0; i < 20; i++) number(x, i, 208, 19, WHITE); for (let i = 0; i < 20; i++) word(x, i % 2 ? "GAME ON" : "IT2", 9 + 18 * i, i % 2 ? 190 : 191, i % 2 ? 6.5 : 12, i % 4 === 2 ? "#D22630" : i % 2 ? "#85888E" : WHITE, 0.5); },
  stage(x) { for (let i = 0; i < 20; i++) number(x, i, 205, 20, WHITE); word(x, "IT2", 0, 184, 17, WHITE, 2); word(x, "GAME ON", 180, 184, 13, "#D22630", 1); },
  gray(x) { for (let i = 0; i < 20; i += 2) word(x, "IT2", 9 + 18 * i, 196, 13, "#777A81", 1); },
  red(x) { for (let i = 0; i < 10; i++) { ring(x, 181, 201, 36 * i + 11, 36 * i + 25, "#A51E26"); word(x, "IT2", 36 * i + 18, 191, 12, "#2A090B", 1.5); } ring(x, 205, 206.2, 0, 360, "#A51E26"); for (let i = 0; i < 20; i++) number(x, i, 215, 14, WHITE); },
  dark(x) { for (let i = 0; i < 20; i++) number(x, i, 203, 24, "#D2A24C"); ring(x, 219.5, 220.7, 0, 360, "#D2A24C"); },
};
let grain = null;                    // sisal: short fibers, seen from the end
function sisal() {
  if (grain) return grain; const c = document.createElement("canvas"); c.width = c.height = 512; const x = c.getContext("2d"), d = x.createImageData(512, 512); let q = 7;
  for (let i = 0; i < d.data.length; i += 4) { q = (q * 16807) % 2147483647; const v = q / 2147483647; d.data[i] = d.data[i + 1] = d.data[i + 2] = v > 0.5 ? 255 : 0; d.data[i + 3] = Math.abs(v - 0.5) * 46; } x.putImageData(d, 0, 0); return (grain = c);
}
function draw(k, size) {
  const b = BOARDS[k], [c, x] = pen(size, R); x.fillStyle = b.edge; x.fillRect(-R, -R, 2 * R, 2 * R);
  for (let i = 0; i < 20; i++) { const f = 18 * i - 9, t = f + 18, on = i % 2 ? GREEN : RED; ring(x, 15, 170, f, t + 0.1, i % 2 ? b.light : b.dark); ring(x, 99, 107, f, t + 0.1, on); ring(x, 162, 170, f, t + 0.1, on); }
  ring(x, 0, 15.9, 0, 360, GREEN); ring(x, 0, 6.35, 0, 360, RED);
  if (size > 500) { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = x.createPattern(sisal(), "repeat"); x.fillRect(0, 0, size, size); x.restore(); }
  else if (b.digits) { for (let i = 0; i < 20; i++) number(x, i, 200, 24, b.digit); ring(x, 219, 221, 0, 360, b.digit); }      // in the small picture there is no wire ring
  EDGE[k]?.(x);
  return c;
}
const made = new Map(), texture = (c) => { const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t; };
const fonts = () => Promise.all(['20px "Russo One"', "700 20px Adventor"].map((f) => document.fonts.load(f, "IT2 GAME ON 0123456789"))).catch(() => {});
// picture of a board; the classic one is that of Ring Studio, `classic`
export async function faceOf(k, classic) { if (k === "classic") return classic; if (!made.has(k)) { await fonts(); made.set(k, texture(draw(k, 2048))); } return made.get(k); }
// what is printed on the surround: red = the lines, green = the words
export async function printOf() {
  if (made.has("print")) return made.get("print"); await fonts(); const [c, x] = pen(2048, 334); x.fillStyle = "#000"; x.fillRect(-334, -334, 668, 668); x.globalCompositeOperation = "lighter";
  for (const [a, b] of [[14, 166], [194, 346]]) { ring(x, 309, 311.4, a, b, "#f00"); } ring(x, 240, 241.2, 0, 360, "#0f0"); word(x, "IT2", 0, 309, 32, "#0f0", 4); word(x, "GAME ON", 180, 309, 22, "#0f0", 3);
  const t = texture(c); t.colorSpace = THREE.NoColorSpace; made.set("print", t); return t;
}
const small = new Map();
export function thumb(k) { if (!small.has(k)) small.set(k, draw(k, 200).toDataURL()); return small.get(k); }

// two looks at once while the new one comes down over the old one, as on the wall (walls.js)
const WAVE = "uniform vec2 uWave;", NOW = "float k = smoothstep(uWave.x, uWave.x + uWave.y, vW.y);";
export const FACE_HEAD = `${WAVE} uniform vec2 uShown; uniform sampler2D uFaceA, uFaceB;`, FACE_MAP = `{ ${NOW} diffuseColor *= mix(texture2D(uFaceA, vMapUv), texture2D(uFaceB, vMapUv), k); }`;
// the light picture has the shadow of the wire numbers in it; where they are printed it is the mean over one number
export const FACE_LIGHT = `{ float r = length(vP.xy), shown = mix(uShown.x, uShown.y, smoothstep(uWave.x, uWave.x + uWave.y, vW.y)); if (r > 172.0 && shown < 1.0) { float a = atan(vP.x, vP.y), sum = 0.0; for (int i = 0; i < 8; i++) { float q = a + (float(i) - 3.5) * 0.0392699; sum += texture2D(uBoard, (vec2(sin(q), cos(q)) * r + 2.3) / 456.7 + 0.5).r; } light = mix(light, sum / 8.0 * 2.5, smoothstep(172.0, 180.0, r) * (1.0 - shown)); } }`;
export const WIRE_HEAD = `${WAVE} uniform vec3 uA, uB; uniform vec2 uShown;`, WIRE_COLOR = `{ ${NOW} if (length(vP.xy) > 174.0 && mix(uShown.x, uShown.y, step(0.5, k)) < 0.5) discard; diffuseColor.rgb = mix(uA, uB, k); }`;
export const FOAM_HEAD = `${WAVE} uniform vec3 uA, uB, uLineA, uLineB; uniform vec2 uFoam; uniform sampler2D uPrint; vec2 foamTilt = vec2(0.0);
  float fh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec3 foamAt(float kind, vec3 col, vec3 line, float face, out vec2 tilt) {
    tilt = vec2(0.0); if (kind < 0.5 || face < 0.5) return col;
    if (kind < 1.5) { vec2 m = texture2D(uPrint, vP.xy / 668.0 + 0.5).rg; vec3 ink = dot(col, vec3(0.3, 0.6, 0.1)) > 0.4 ? vec3(0.012) : vec3(0.84); return mix(mix(col, line, m.r), ink, m.g); }
    vec2 p = vP.xy / 46.0, q = vec2(p.x - p.y * 0.57735, p.y * 1.1547), i = floor(q), f = fract(q); vec2 id = i * 2.0 + vec2(step(1.0, f.x + f.y), 0.0);      // triangles, each leans its own way
    tilt = 0.5 * (vec2(fh(id), fh(id + 31.0)) - 0.5); return col * (0.72 + 0.62 * fh(id + 7.0));
  }`;
export const FOAM_COLOR = `{ ${NOW} vec2 t; float face = step(0.98, vN.z); vec3 a = foamAt(uFoam.x, uA, uLineA, face, t), b = foamAt(uFoam.y, uB, uLineB, face, foamTilt); foamTilt = mix(t, foamTilt, k); diffuseColor.rgb = mix(a, b, k); }`;
export const FOAM_TILT = "normal = normalize(normal + mat3(viewMatrix) * vec3(foamTilt, 0.0));";

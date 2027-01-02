// The wall behind the board: what it can be made of, and how each of it is drawn. Everything is worked out in the shader (mm on the wall), so there
// are no pictures to load, it stays sharp up close and takes any color. Two looks at once while a new one comes down over the old one (uWave).
export const WALL = { w: 3600, h: 2300, d: 30 };       // mm; it stands on the floor
export const PAINTS = [["Dark gray", "#3A3C41"], ["Black", "#17181A"], ["Gray", "#7C7F82"], ["Light gray", "#B9BBBC"], ["White", "#E9E7E1"], ["Sand", "#B9A68A"], ["Brick", "#6E4335"], ["Terracotta", "#8F4B36"], ["Sage", "#6F7F6A"], ["Forest", "#22402F"], ["Petrol", "#1E4650"], ["Navy", "#1D2A44"], ["Wine", "#53202A"]];
export const WOODS = [["Oak", "#B58C5E"], ["Light oak", "#CDAE85"], ["Smoked oak", "#6A4C35"], ["Walnut", "#54362A"], ["Gray oak", "#8C857B"], ["Black oak", "#242221"]];
// color = what it starts with
export const LOOKS = { paint: { name: "Paint", color: "#3A3C41" }, plaster: { name: "Plaster", color: "#B9BBBC" }, concrete: { name: "Concrete", color: "#7C7F82" }, brick: { name: "Brick", color: "#6E4335" }, panels: { name: "Acoustic panels", color: "#B58C5E", woods: true } };
// The color for another look: one of your own stays, as long as both are painted or both are wood
export const colorFor = (from, to, color) => (color === LOOKS[from].color || !LOOKS[from].woods !== !LOOKS[to].woods ? LOOKS[to].color : color);

export const WALL_HEAD = `uniform vec3 uWallA, uWallB; uniform vec2 uLook, uWave;
  float wh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + 1.0), f.x), f.y); }
  float wf(vec2 p) { return 0.5 * wn(p) + 0.25 * wn(p * 2.03 + 7.1) + 0.15 * wn(p * 4.1 + 3.7) + 0.1 * wn(p * 8.3 + 1.3); }
  float ws(float w, float size) { return 1.0 - smoothstep(0.25, 0.7, w / size); }      // details smaller than a pixel go away softly
  vec2 wb(vec2 p) { float a = wn(p); return vec2(a - wn(p + vec2(0.35, 0.0)), a - wn(p + vec2(0.0, 0.35))); }
  vec3 wood(vec3 col, vec2 p, float n, float w) {       // grain along y; n = number of the slat, each is another piece
    vec2 q = p + vec2(wh(vec2(n, 3.0)) * 900.0, wh(vec2(n, 8.0)) * 7000.0); float bend = 9.0 * wn(vec2(q.x / 60.0, q.y / 420.0));
    float ring = wn(vec2((q.x + bend) / 3.2, q.y / 900.0)), fine = wn(vec2(q.x / 0.7, q.y / 60.0)), pore = smoothstep(0.66, 0.9, wn(vec2(q.x / 0.55, q.y / 13.0))), tone = wn(q / vec2(50.0, 330.0));
    return col * (1.0 + 0.2 * (wh(vec2(n, 1.0)) - 0.5) + 0.3 * (ring - 0.5) * ws(w, 6.0) + 0.16 * (fine - 0.5) * ws(w, 1.6) + 0.16 * (tone - 0.5) - 0.26 * pore * ws(w, 1.3)) * mix(vec3(1.0), vec3(1.03, 1.0, 0.94), ring);
  }
  // kind, color, place on the wall (0, 0 = bull), direction to the eye, mm per pixel -> color; tilt = of the surface, rough = added roughness
  vec3 wallAt(float kind, vec3 col, vec2 p, vec3 eye, float w, out vec2 tilt, out float rough) {
    tilt = vec2(0.0); rough = 0.0;
    if (kind < 0.5) { tilt = 0.1 * wb(p / 2.6) * ws(w, 2.6); return col * (0.98 + 0.04 * wn(p / 260.0)); }
    if (kind < 1.5) { vec2 q = p + 14.0 * vec2(wn(p / 31.0), wn(p / 31.0 + 50.0)); tilt = 0.34 * wb(q / vec2(11.0, 7.0)) * ws(w, 7.0) + 0.4 * wb(q / 2.7 + 9.0) * ws(w, 2.7) + 0.16 * wb(p / 48.0) + 0.1 * wb(p / 130.0); return col * (0.94 + 0.12 * mix(0.5, wn(q / 5.0), ws(w, 5.0))) * (0.93 + 0.14 * wf(p / 300.0)); }
    if (kind < 2.5) {                 // slabs from a formwork, with the holes of its ties
      vec2 slab = vec2(1200.0, 900.0), g = p + vec2(600.0, 190.0), id = floor(g / slab), m = g - id * slab, e = min(m, slab - m), t = abs(abs(m - slab * 0.5) - slab * vec2(0.3, 0.28));
      float joint = 1.0 - smoothstep(1.6 - 0.5 * w, 1.6 + w, min(e.x, e.y)), r = length(t), hole = 1.0 - smoothstep(11.0 - w, 11.0 + w, r), cloud = wf(p / 210.0 + id * 5.0), spot = smoothstep(0.86, 0.96, wn(p / 2.3)) * smoothstep(0.35, 0.75, wn(p / 75.0)) * ws(w, 2.6);
      tilt = 0.14 * wb(p / 3.0) * ws(w, 3.0) + 0.1 * wb(p / 40.0); rough = -0.08 * cloud;
      return col * (0.72 + 0.5 * cloud + 0.07 * (wh(id) - 0.5) + 0.06 * (wn(p / 1.7) - 0.5) * ws(w, 1.7)) * (1.0 - 0.55 * joint) * (1.0 - 0.72 * hole) * (1.0 - 0.3 * spot);
    }
    if (kind < 3.5) {                 // 240 x 71 mm, joints of 10 mm
      float row = floor((p.y + 35.5) / 81.0), x = p.x + 120.0 + 125.0 * mod(row, 2.0), n = floor(x / 250.0); vec2 m = vec2(x - n * 250.0, p.y + 35.5 - row * 81.0), wav = 1.6 * vec2(wn(p / 16.0), wn(p / 16.0 + 40.0)) - 0.8, c = m + wav - vec2(120.0, 35.5), e = vec2(120.0, 35.5) - abs(c);
      float d = min(e.x, e.y), on = smoothstep(-0.5 * w - 0.6, 0.5 * w + 0.6, d), edge = (1.0 - smoothstep(0.0, 4.5, d)) * on; vec2 to = e.x < e.y ? vec2(sign(c.x), 0.0) : vec2(0.0, sign(c.y)); vec2 id = vec2(n, row);
      tilt = (0.5 * wb(p / 5.0) * ws(w, 5.0) + 0.3 * wb(p / 17.0)) * mix(0.7, 1.0, on) + 0.55 * to * edge * ws(w, 6.0);
      vec3 brick = col * (0.72 + 0.5 * wh(id)) * mix(vec3(1.0), vec3(1.08, 0.97, 0.9), wh(id + 9.0)) * (0.84 + 0.32 * wf(p / 22.0 + id * 3.0)), mortar = mix(vec3(0.3, 0.29, 0.27), col, 0.45) * (0.85 + 0.25 * wn(p / 3.0) * ws(w, 3.0)) * (0.55 + 0.45 * smoothstep(0.0, -5.0, d));
      return mix(mortar, brick, on);
    }
    // acoustic panels: slats of 28 mm on black felt, 12 mm apart and 11 mm deep. Between them the line of sight is followed down to the felt or to the side of a slat
    float n = floor((p.x + 14.0) / 40.0), f = p.x + 14.0 - n * 40.0, on = smoothstep(-0.5 * w, 0.5 * w, f) * smoothstep(-0.5 * w, 0.5 * w, 28.0 - f);
    float g = clamp(f - 28.0, 0.0, 12.0), run = -eye.x / max(eye.z, 0.05), down = run < 0.0 ? g / -run : run > 0.0 ? (12.0 - g) / run : 1e4, x = g + run * 11.0, y = p.y - eye.y / max(eye.z, 0.05) * min(down, 11.0);
    vec3 felt = vec3(0.011) * (0.7 + 0.6 * wn(vec2(x + n * 40.0, y) / 1.1) * ws(w, 1.1)) * (0.35 + 0.65 * smoothstep(0.0, 5.0, min(x, 12.0 - x))), side = wood(col, vec2(down + 50.0, y), run < 0.0 ? n : n + 1.0, w) * 0.5 * (1.0 - 0.85 * smoothstep(0.0, 11.0, down));
    float e = min(f, 28.0 - f); tilt = vec2((f < 14.0 ? -1.0 : 1.0) * 0.5 * (1.0 - smoothstep(0.0, 1.3, e)) * ws(w, 1.6), 0.0) * on; rough = -0.28 * on;
    return mix(down < 11.0 ? side : felt, wood(col, vec2(f, p.y), n, w), on);
  }`;
// in place of the plain color, and of the plain surface
export const WALL_COLOR = `vec2 wallTilt = vec2(0.0); float wallRough = 0.0;
  { vec3 eye = normalize(cameraPosition - vW); vec2 dx = dFdx(vP.xy), dy = dFdy(vP.xy), t2; float w = max(0.02, sqrt(max(dot(dx, dx), dot(dy, dy)))), r2, k = smoothstep(uWave.x, uWave.x + uWave.y, vW.y); vec3 c;
    if (vN.z < 0.5) c = mix(uWallA, uWallB, k) * 0.8;
    else { c = wallAt(k > 0.0 ? uLook.y : uLook.x, k > 0.0 ? uWallB : uWallA, vP.xy, eye, w, wallTilt, wallRough); if (k > 0.0 && k < 1.0) { c = mix(wallAt(uLook.x, uWallA, vP.xy, eye, w, t2, r2), c, k); wallTilt = mix(t2, wallTilt, k); wallRough = mix(r2, wallRough, k); } }
    diffuseColor.rgb = c; }`;
export const WALL_TILT = "normal = normalize(normal + mat3(viewMatrix) * vec3(wallTilt, 0.0));";

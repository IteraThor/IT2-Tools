// Movements as a formula: pose(t) puts everything where it is at t seconds. Nothing is remembered between two pictures, so skipping,
// going back and motion blur all work the same way.
import { Euler, Quaternion, Vector3 } from "../../ring-studio/vendor/three.module.js";

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
export const soft = (k) => k * k * k * (k * (k * 6 - 15) + 10), out = (k) => 1 - (1 - k) ** 3, into = (k) => k * k * (1.6 * k - 0.6), even = (k) => k;
// how something stands: p = mm away from its place, q = turned, f = how visible (0 to 1), a = turned around its own axis, v = its own value (length of a cable ...)
export const at = (x = 0, y = 0, z = 0, r = null, f = 1, more) => ({ p: [x, y, z], q: r ? new Quaternion().setFromEuler(new Euler(...r)) : new Quaternion(), f, a: 0, v: 1, ...more });
export const HOME = at(), GONE = at(0, 0, 0, null, 0);
const q = new Quaternion();

export class Timeline {
  constructor() { this.tracks = new Map(); this.views = []; this.sounds = []; this.length = 0; }
  // item goes to `to`, from where it was before (or `from`); bow: [x, y, z] the way swings out so far
  move(item, t, d, to, { from, ease = soft, bow } = {}) {
    if (!item) return this;
    let l = this.tracks.get(item); if (!l) this.tracks.set(item, (l = []));
    l.push({ t, d: Math.max(d, 1e-4), from: from || l.at(-1)?.to || HOME, to, ease, bow }); this.length = Math.max(this.length, t + d); return this;
  }
  sound(t, name, loud = 1) { this.sounds.push([t, name, loud]); return this; }
  view(t, v) { this.views.push([t, v]); return this; }
  pose(t) {
    for (const [item, l] of this.tracks) {
      let m = l[0]; for (const n of l) if (n.t <= t) m = n; else break;
      const r = clamp((t - m.t) / m.d), k = m.ease(r), { from: A, to: B } = m, s = item.now, b = m.bow ? Math.sin(Math.PI * k) : 0;
      for (let i = 0; i < 3; i++) s.p[i] = mix(A.p[i], B.p[i], k) + (b ? m.bow[i] * b : 0);
      s.q.copy(A.q).slerp(q.copy(B.q), k); s.f = mix(A.f, B.f, r < 1 ? k : 1); s.a = mix(A.a, B.a, k); s.v = mix(A.v, B.v, k); item.dirty = true;
    }
  }
  cameraAt(t) {                      // soft way through all views (Catmull-Rom over time), still at both ends
    const l = this.views; if (l.length < 2 || t <= l[0][0]) return l[0]?.[1]; if (t >= l.at(-1)[0]) return l.at(-1)[1];
    let i = 0; while (i < l.length - 2 && t > l[i + 1][0]) i++;
    const [ta, A] = l[i], [tb, B] = l[i + 1], d = tb - ta, k = clamp((t - ta) / d), k2 = k * k, k3 = k2 * k;
    const slope = (j, c) => { if (j <= 0 || j >= l.length - 1) return 0; const p = l[j - 1], n = l[j][1][c], m = l[j + 1]; return (m[1][c] - n) * (n - p[1][c]) <= 0 ? 0 : (m[1][c] - p[1][c]) / (m[0] - p[0]); };   // no swinging past a view
    return A.map((a, c) => (2 * k3 - 3 * k2 + 1) * a + (k3 - 2 * k2 + k) * d * slope(i, c) + (3 * k2 - 2 * k3) * B[c] + (k3 - k2) * d * slope(i + 1, c));
  }
}
export const vec = (a) => new Vector3(...a);

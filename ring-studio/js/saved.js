// What the print guide knows: steps done and the best block of the flow test. Kept in this browser only.
const KEY = "it2-guide";
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
export const saved = read();
export function keep(change) {
  Object.assign(saved, read(), change);
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* blocked: it is only gone next time */ }
}
// Rings with a different first layer have their own test: 0.2 mm nozzle, thin first layer (0.4 mm nozzle), WLED ring.
export const testOf = (fine, wled) => (wled ? "wled" : fine ? "0.2" : "thin");
// best flow of the first layer from the test; null = not tested. "0.4" was saved while both rings still had the same first layer.
export const firstLayer = (fine, wled = false) => { const all = read().flow || {}, k = testOf(fine, wled), f = Number(all[k] ?? (k === "0.2" ? 0 : all["0.4"])); return f >= 1 && f <= 1.1 ? f : null; };

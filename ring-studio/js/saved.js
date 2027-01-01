// What the print guide knows: steps done and the best block of the flow test. Kept in this browser only.
const KEY = "it2-guide";
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
export const saved = read();
export function keep(change) {
  Object.assign(saved, read(), change);
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* blocked: it is only gone next time */ }
}
// Each nozzle has its own test; the WLED ring has the first layer of the normal one. ("wled" was saved while it was 0.2 mm high, that value no longer fits.)
export const testOf = (fine) => (fine ? "0.2" : "thin");
// best flow of the first layer from the test; null = not tested. "0.4" was saved before the first layer was 0.1 mm high.
export const firstLayer = (fine) => { const all = read().flow || {}, k = testOf(fine), f = Number(all[k] ?? (k === "0.2" ? 0 : all["0.4"])); return f >= 1 && f <= 1.1 ? f : null; };

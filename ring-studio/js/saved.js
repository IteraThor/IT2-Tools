// What the print guide knows: steps done and the best block. Kept in this browser only.
const KEY = "it2-guide";
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
export const saved = read();
export function keep(change) {
  Object.assign(saved, read(), change);
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* blocked: it is only gone next time */ }
}
// best flow of the first layer from the test, for each nozzle; null = not tested
export const firstLayer = (fine) => { const f = Number(read().flow?.[fine ? "0.2" : "0.4"]); return f >= 1 && f <= 1.05 ? f : null; };

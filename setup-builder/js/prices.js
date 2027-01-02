// What a setup costs, with the prices people type in themselves. They stay on the device: not in the link, not in the setup.
// have = what somebody has ticked off, the same way: key of the row or "kg " and the color -> yes or no.
// Filament has a price per kg for each color, everything else the price for all pieces of its row. With another number of pieces a row asks again.
const KEY = "it2-setup-prices", LEFT = ["$", "\u00a3"];
export const MONEY = ["\u20ac", "$", "\u00a3", "CHF", "kr", "z\u0142"];
const load = () => { try { const p = JSON.parse(localStorage.getItem(KEY)) || {}, text = (v) => (typeof v === "string" ? v.slice(0, 12) : ""); const texts = (o) => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).map(([k, v]) => [k, text(v)])); return { have: Object.fromEntries(Object.entries(p.have && typeof p.have === "object" ? p.have : {}).map(([k, v]) => [k, v === true])), full: !!p.full, money: MONEY.includes(p.money) ? p.money : MONEY[0], kg: texts(p.kg), rows: texts(p.rows) }; } catch { return { have: {}, full: false, money: MONEY[0], kg: {}, rows: {} }; } };
export const prices = load();
export const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(prices)); } catch {} };
export const keyOf = (r) => `${r.qty} ${r.name.replace(/, [\d.]+ m$/, "")}`;       // the length of a strip does not matter, they come on rolls
export const inkKey = (f) => `kg ${f.color}`;
// "12,50", "12.50", "1.250,00" -> number; null = nothing or not a price
export function read(text) {
  let t = String(text ?? "").replace(/[^\d.,-]/g, ""); if (!t || t.includes("-")) return null; const at = Math.max(t.lastIndexOf(","), t.lastIndexOf(".")), digits = t.length - at - 1, seps = t.replace(/\d/g, "");
  if (at >= 0) { const whole = digits === 3 && at > 0 && t[0] !== "0" && new Set(seps).size === 1; t = whole ? t.replace(/[.,]/g, "") : `${t.slice(0, at).replace(/[.,]/g, "")}.${t.slice(at + 1)}`; }
  const n = parseFloat(t); return Number.isFinite(n) ? n : null;
}
export const money = (n) => (LEFT.includes(prices.money) ? `${prices.money}${n.toFixed(2)}` : `${n.toFixed(2)} ${prices.money}`);
// what the filament of one color costs; full = whole rolls of 1 kg, also if only a part of it is used
export const rolls = (g) => Math.max(1, Math.ceil(g / 1000));
export const costOf = (f) => { const v = read(prices.kg[f.color]); return v == null ? null : v * (prices.full ? rolls(f.g) : f.g / 1000); };
// rows = what is still missing, colors = filaments() that are still missing; open = how many prices are missing, any = is there one at all
export function sum(rows, colors) {
  const all = [...colors.map(costOf), ...rows.map((r) => read(prices.rows[keyOf(r)]))];
  return { total: all.reduce((a, b) => a + (b || 0), 0), open: all.filter((v) => v == null).length, any: all.some((v) => v != null) };
}

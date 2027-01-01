// Everything a setup needs besides the printed parts, with the links of the IT2 manual.
import { LIGHTS, isOwn, layout } from "./setup.js";
import { LEN, R0, setArms } from "../../ring-studio/js/ring.js";

const L = { m4: [["AliExpress", "https://s.click.aliexpress.com/e/_c4WUfT79"], ["Amazon.de", "https://amzn.to/49r8kCE"]], m2: [["AliExpress", "https://s.click.aliexpress.com/e/_c4WUfT79"], ["Amazon.de", "https://amzn.to/4u4l5du"]], insert: [["AliExpress", "https://s.click.aliexpress.com/e/_c3iaYfkD"], ["Amazon.de", "https://amzn.to/4wZr2uZ"]], hex: [["AliExpress", "https://s.click.aliexpress.com/e/_c3OuwTrf"], ["Amazon.de", "https://amzn.to/4nWmdhU"]], iron: [["AliExpress", "https://s.click.aliexpress.com/e/_c3Jtjkzn"], ["Amazon.de", "https://link.amazon/B0cF42QVw"]], cut: [["AliExpress", "https://s.click.aliexpress.com/e/_c4NYxuoH"], ["Amazon.de", "https://amzn.to/3PBMeql"]], cam: [["AliExpress", "https://s.click.aliexpress.com/e/_c4bziy33"]], led: [["AliExpress", "https://s.click.aliexpress.com/e/_c3z7FC4l"]], psu: [["AliExpress", "https://s.click.aliexpress.com/e/_c2IYxq1R"]], dc: [["AliExpress", "https://s.click.aliexpress.com/e/_c3L2uy4H"]] };
// mm of strip once around: white inside, color in the channel; an open ring leaves its round ends dark
export function strips(s) { if (!isOwn(s)) return [0, 0]; setArms(layout(s)); const open = /open|below|wide/.test(s.shape) ? 26 : 0, turns = open ? (LEN - open) / R0 : s.shape ? 2 * Math.PI * 0.94 : 2 * Math.PI; return [LEN - open - turns * 1.3, LEN - open + turns * 3.3]; }
const meters = (mm) => `${(Math.ceil(mm / 100) / 10).toFixed(1)} m`;

// [{ title, rows: [{ qty, name, note, links, show }] }]; show = kinds of items to point at in the picture
export function shopping(s) {
  const n = s.cams, own = isOwn(s), rotating = s.mount === "rotating", plate = s.wall === "plate", [white, color] = strips(s), row = (qty, name, note, links, show) => ({ qty, name, note, links, show });
  const screws = [row(4 * n + (rotating ? 5 : 0), "M4x10 screw", "DIN 912, hex socket", L.m4, /^(m4-|mount-screw)/), row(2 * n, "M2x6 screw", "DIN 912, holds the cams", L.m2, /^m2-/)];
  if (s.kind === "insert") screws.push(row(4 * n, "M4 heat insert", "6.3 mm outside, 9 mm long at most", L.insert, /^insert/));
  if (!plate) screws.push(row(2 * n + 2, "4 mm wall screw", "with wall plugs: two per arm, two for the board hanger", null, /^(wallscrew|bracket)/));
  if (rotating) screws.push(row(4, "4x16 mm wood screw", "countersunk, goes into the board", null, /^(wood|mount-disc)/));
  const electric = [row(n, "USB cam, 32 x 32 mm board", "we recommend the HBV OV2710", L.cam, /^(cam|usb)/)];
  if (own) electric.push(row(1, `White LED strip, ${meters(white)}`, "12 V, 5000 K, 10 mm wide at most, for example Auxmer 9.6 W/m", L.led, /^strip$/), row(1, "Power supply 12 V, 3 A", "for the white strip", L.psu), row(1, "DC socket 2.1 mm", "joins power supply and strip", L.dc, /^power/));
  if (s.light === "wled") electric.push(row(1, `Color strip, ${meters(color)}`, "WS2811 COB, 10 or 12 mm wide, for example BTF-LIGHTING", null, /^strip-color/), row(1, "WLED controller", "ESP32 board with WLED", null), row(1, "Power supply for the color strip", "voltage and power as the strip asks for", null));
  if (!own) electric.push(row(1, LIGHTS[s.light], "bought light ring with its own power supply", null, /^bought/));
  const have = [row(1, "Dartboard", "", null, /^board/), row(1, "Surround", "", null, /^surround/), row(1, "PC or mini PC", "runs Autodarts", null)];
  const tools = [row(1, "Hex keys", "for M4 and M2", L.hex), ...(s.kind === "insert" ? [row(1, "Soldering iron", "for the heat inserts", L.iron)] : []), row(1, "Side cutters", "only if your cam boards have a 38 mm frame", L.cut), ...(plate ? [] : [row(1, "Drill and level", "for the holes in the wall", null)])];
  return [{ title: "Screws", rows: screws }, { title: "Electronics", rows: electric }, { title: "Tools", rows: tools }, { title: "You probably have this", rows: have }];
}

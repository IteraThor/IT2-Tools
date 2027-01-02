// Everything a setup needs besides the printed parts, with the links of the IT2 manual.
import { LIGHTS, isOwn, layout } from "./setup.js";
import { LEN, R0, setArms } from "../../ring-studio/js/ring.js";

export const SHOPS = false;            // true = show the links to the shops (affiliate) in the parts list and in the copied list
const L = { m4: [["AliExpress", "https://s.click.aliexpress.com/e/_c4WUfT79"], ["Amazon.de", "https://amzn.to/49r8kCE"]], m2: [["AliExpress", "https://s.click.aliexpress.com/e/_c4WUfT79"], ["Amazon.de", "https://amzn.to/4u4l5du"]], insert: [["AliExpress", "https://s.click.aliexpress.com/e/_c3iaYfkD"], ["Amazon.de", "https://amzn.to/4wZr2uZ"]], hex: [["AliExpress", "https://s.click.aliexpress.com/e/_c3OuwTrf"], ["Amazon.de", "https://amzn.to/4nWmdhU"]], iron: [["AliExpress", "https://s.click.aliexpress.com/e/_c3Jtjkzn"], ["Amazon.de", "https://link.amazon/B0cF42QVw"]], cut: [["AliExpress", "https://s.click.aliexpress.com/e/_c4NYxuoH"], ["Amazon.de", "https://amzn.to/3PBMeql"]], cam: [["AliExpress", "https://s.click.aliexpress.com/e/_c4bziy33"]], led: [["AliExpress", "https://s.click.aliexpress.com/e/_c3z7FC4l"]], psu: [["AliExpress", "https://s.click.aliexpress.com/e/_c2IYxq1R"]], dc: [["AliExpress", "https://s.click.aliexpress.com/e/_c3L2uy4H"]] };
// mm of strip once around: white inside, color in the channel; an open ring leaves its round ends dark
export function strips(s) { if (!isOwn(s)) return [0, 0]; setArms(layout(s)); const open = /open|below|wide/.test(s.shape) ? 26 : 0, turns = open ? (LEN - open) / R0 : s.shape ? 2 * Math.PI * 0.94 : 2 * Math.PI; return [LEN - open - turns * 1.3, LEN - open + turns * 3.3]; }
const meters = (mm) => `${(Math.ceil(mm / 100) / 10).toFixed(1)} m`;

// home = most people have it already, ticked off from the start
// [{ title, rows: [{ qty, name, note, links, show, short }] }]; show = kinds of items to point at in the picture, short = what the page shows of the
// note (the copied list has all of it)
export function shopping(s) {
  const n = s.cams, own = isOwn(s), rotating = s.mount === "rotating", plate = s.wall === "plate", [white, color] = strips(s), row = (qty, name, note, links, show, short = "") => ({ qty, name, note, links: SHOPS && links, show, short });
  const screws = [row(4 * n + (rotating ? 5 : 0), "M4x10 screw", "ISO 4762 / DIN 912, socket head cap screw", L.m4, /^(m4-|mount-screw)/, "ISO 4762 / DIN 912"), row(2 * n, "M2x6 screw", "any head, holds the cams", L.m2, /^m2-/, "any head")];
  if (s.kind === "insert") screws.push(row(4 * n, "M4 heat insert", "max. 9 mm long, 6.3 mm outside", L.insert, /^insert/, "Ø 6.3, max. 9 mm long"));
  if (!plate) screws.push(row(2 * n + 2, "4 mm wall screw", "two per arm, two for the board hanger; wood: 4x16 mm, no plugs; concrete or brick: 4x40 mm with 6x30 mm plugs, holes 6 mm wide and 45 mm deep", null, /^(wallscrew|bracket)/, "wood 4x16, concrete 4x40 + plugs"));
  if (rotating) screws.push(row(4, "4x16 mm wood screw", "countersunk, goes into the board", null, /^(wood|mount-disc)/, "countersunk"));
  const electric = [row(n, "USB cam, 32 x 32 mm", "we recommend the HBV F2655HD or the HBV OV2710", L.cam, /^(cam|usb)/, "HBV F2655HD")];
  if (own) electric.push(row(1, `White LED strip, about ${(white / 1000).toFixed(1)} m`, "any white strip with 12 V or 24 V, not USB, longer ones can be cut", L.led, /^strip$/, "12 V or 24 V, not USB"), row(1, "Power supply, white strip", "same voltage as the strip: 12 V, 3 A or 24 V, 2 A", L.psu, null, "12 V, 3 A or 24 V, 2 A"), row(1, "DC socket*", "only needed if you buy a strip with open cable ends, 5.5 x 2.1 mm", L.dc, /^power/, "* only if your strip has open cable ends"));
  if (s.light === "wled") electric.push(row(1, `Color strip, ${meters(color)}`, "WS2811 COB, 10 or 12 mm wide, for example BTF-LIGHTING", null, /^strip-color/, "WS2811 COB"), row(1, "WLED controller", "ESP32 board with WLED", null, null, "ESP32"), row(1, "Power supply, color strip", "voltage and power as the strip asks for", null, null, "to match it"));
  if (!own) electric.push(row(1, LIGHTS[s.light], "bought light ring with its own power supply", null, /^bought/));
  const have = [row(1, "Dartboard", "", null, /^board/), row(1, "Surround", "", null, /^surround/), row(1, "PC or mini PC", "runs Autodarts", null)];
  const tools = [row(1, "Hex keys", "for M4 and M2", L.hex), ...(s.kind === "insert" ? [row(1, "Soldering iron", "for the heat inserts", L.iron)] : []), row(1, "Side cutters", "only if your cam boards have a 38 mm frame", L.cut, undefined, "for 38 mm cam boards"), ...(plate ? [] : [row(1, "Drill and level", "for the holes in the wall", null)])];
  return [{ title: "Screws", rows: screws }, { title: "Electronics", rows: electric }, { title: "Tools", rows: tools }, { title: "Board and PC", rows: have, home: true }];
}

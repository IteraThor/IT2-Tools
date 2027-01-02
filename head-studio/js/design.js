// What a design on a head is, without the page: its items, their drawings, and the head with everything cut in. Also used by the Setup Builder.
import { carve, whole, isClosed } from "./carve.js";
import { SHAPES, fromText, fromShape, fromPicture } from "./source.js";
import { layersOf } from "./place.js";

export const MOST = 8;
export const BASE = { type: "text", text: "", font: "Righteous", space: 0, pic: "", name: "", take: "shape", limit: 0.5, shape: "box", ratio: 1.6, line: 1.2, filled: false, mirror: false, mm: 14, turn: 0, x: 0, y: 0, depth: 0.6 };
export const first = () => [{ ...BASE, id: 1, text: "IT2", mm: 22, x: 2 }];
export const valid = (i) => i && ["text", "picture", "shape"].includes(i.type) && Object.keys(BASE).every((k) => typeof i[k] === typeof BASE[k]) && Number.isInteger(i.id);
export const label = (it) => (it.type === "text" ? it.text.trim() || "Text" : it.type === "picture" ? it.name || "Logo" : SHAPES.find(([k]) => k === it.shape)[1]);
// the drawing of an item; the key tells when it has to be made again. pics: pictures by name
export const keyOf = (it) => (it.type === "text" ? [it.text, it.font, it.space] : it.type === "picture" ? [it.pic, it.take, it.limit] : [it.shape, it.ratio, it.line, it.filled, it.mm]).join("|");
export const sourceOf = async (it, pics) => (it.type === "text" ? fromText(it.text, it.font, it.space) : it.type === "picture" ? (pics.has(it.pic) ? fromPicture(pics.get(it.pic), it.take, it.limit) : null) : fromShape(it));
// list: [{ it, src }] -> the back with everything cut in, or the whole head for the print file
export const cutInto = (head, layers) => carve(head, layers, Math.round((head.area[2] - head.area[0]) * 20), Math.round((head.area[3] - head.area[1]) * 20));
export function meshOf(head, list) { const mesh = whole(head, cutInto(head, layersOf(list, head.area))); if (!isClosed(mesh)) throw new Error("mesh is open"); return mesh; }

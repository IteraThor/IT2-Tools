// Writes the project file of a setup without the page.   node make.mjs OUT.3mf [LINK | JSON with the changes to the start setup]
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
globalThis.fetch = async (u) => { const b = await readFile(fileURLToPath(u)); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
globalThis.localStorage = { getItem: () => null };
const { START, fromLink, pieces, settle } = await import("../js/setup.js"), { makeProject } = await import("../js/file3mf.js");
const [out, what = "{}"] = process.argv.slice(2), change = what.startsWith("{") ? JSON.parse(what) : null, s = change ? settle({ ...structuredClone(START), ...change, color: { ...START.color, ...change.color } }, Object.keys(change).at(-1))[0] : fromLink(what);
const t = Date.now(), { bytes, plates } = await makeProject(pieces(s), s);
await writeFile(out, bytes); console.log(out.split(/[\\/]/).at(-1), (bytes.length / 1e6).toFixed(1), "MB", Date.now() - t, "ms"); plates.forEach((p, i) => console.log(" ", i + 1, p.name, p.color));

// Grams and minutes of every ring, sliced with Bambu Studio.   node slices.mjs BAMBU_STUDIO_EXE EMPTY_FOLDER    -> model/rings.json
import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
globalThis.fetch = async (u) => { const b = await readFile(fileURLToPath(u)); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
globalThis.localStorage = { getItem: () => null };
const { LIGHTS, PLACES, SHAPES, START, layout, settle } = await import("../js/setup.js"), { makeProject } = await import("../js/file3mf.js");
const [exe, dir] = process.argv.slice(2), todo = new Map(), out = {};
for (const light of ["ring", "wled"]) for (const cams of [3, 4]) for (const shape of Object.keys(SHAPES)) for (const place of Object.keys(PLACES)) { const s = settle({ ...structuredClone(START), light, cams, shape, place }, "shape")[0]; todo.set(layout(s), s); }
const jobs = [...todo];
async function work() {
  for (let j; (j = jobs.shift()); ) {
    const [name, s] = j, d = join(dir, name), f = join(d, "ring.3mf"); await mkdir(d, { recursive: true }); await writeFile(f, (await makeProject([], s)).bytes);
    await new Promise((ok, no) => execFile(exe, ["--outputdir", d, "--slice", "0", "--export-3mf", "sliced.3mf", f], { maxBuffer: 1 << 28 }, (e) => (e ? no(new Error(name + " " + e.message)) : ok())));
    const { unzipSync, strFromU8 } = await import("../../ring-studio/vendor/fflate.module.js"), info = strFromU8(unzipSync(await readFile(join(d, "sliced.3mf")))["Metadata/slice_info.config"]), sum = (r) => [...info.matchAll(r)].reduce((a, m) => a + +m[1], 0);
    out[name] = [Math.round(sum(/<filament id="1"[^>]* used_g="([\d.]+)"/g)), Math.round(sum(/key="prediction" value="(\d+)"/g) / 60), Math.round(sum(/<filament id="2"[^>]* used_g="([\d.]+)"/g)), [...info.matchAll(/<plate>/g)].length];
    console.log(name, out[name].join(" "), (info.match(/<warning [^>]*>/g) || []).join(" "));
  }
}
await Promise.all([1, 2, 3].map(work));
await writeFile(join(dirname(fileURLToPath(import.meta.url)), "../model/rings.json"), JSON.stringify(out)); console.log(Object.keys(out).length, "rings");

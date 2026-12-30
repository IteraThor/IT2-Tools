// Fonts people bring themselves. The file is read in the browser and kept there (IndexedDB) for the next visit.
// Nothing is uploaded, and the print file only holds painted surfaces, not the font.
export const OWN = [];               // family names, in the order they were added
export const isOwn = (f) => f.startsWith("own ");
export const nameOf = (f) => (isOwn(f) ? f.slice(4) : f);

const db = () => new Promise((ok, no) => {
  const r = indexedDB.open("it2-ring-studio", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("fonts");
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
const run = async (mode, f) => {
  const d = await db();
  try {
    return await new Promise((ok, no) => {
      const t = d.transaction("fonts", mode), r = f(t.objectStore("fonts"));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  } finally { d.close(); }
};
const faces = new Map();
async function use(family, data) {
  const face = await new FontFace(family, data).load(); // throws when it is not a font
  if (faces.has(family)) document.fonts.delete(faces.get(family));
  document.fonts.add(face);
  faces.set(family, face);
  if (!OWN.includes(family)) OWN.push(family);
}
// a font file -> { family, kept }; kept = false when the browser does not store it for next time
export async function addFont(file) {
  const name = file.name.replace(/\.[^.]*$/, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().slice(0, 40) || "Font";
  const family = "own " + name, data = await file.arrayBuffer();
  await use(family, data);
  try { await run("readwrite", (s) => s.put(data, family)); return { family, kept: true }; } catch { return { family, kept: false }; }
}
export async function dropFont(family) {
  document.fonts.delete(faces.get(family));
  faces.delete(family);
  OWN.splice(OWN.indexOf(family), 1);
  try { await run("readwrite", (s) => s.delete(family)); } catch { /* was not stored */ }
}
export async function restoreFonts() {
  try {
    const names = await run("readonly", (s) => s.getAllKeys());
    for (const n of names) try { await use(n, await run("readonly", (s) => s.get(n))); } catch { /* unreadable: leave it out */ }
  } catch { /* no storage: start without */ }
}

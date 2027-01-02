# Setup Builder

Pick a setup in 3D, get one print file for Bambu Studio, a parts list and an animated assembly guide for exactly that version. Not linked
from the start page of IT2 Tools yet. Open it with the local server of IT2 Tools at `/setup-builder/`. No build step.

- **Build:** cams, length, heat inserts or self-tapping, light (own ring, WLED ring, Target Corona, Winmau Plasma), shape of the ring, place
  of the arms, shroud, wall or baseplate, rotating mount, colors. What the wall looks like is not part of the build and has its own button on the picture, "Environment". Every change is a short movement of the real parts; a click skips it.
- **Parts:** one list of everything a setup needs, filament by color included. What somebody has is ticked off; a small window takes prices for the rest. Pointing at a line shows a tip with a sketch (`js/tips.js`), fades everything else and flies to the part if it is small; on a phone the "i" does that. Download of the `.3mf`, list and link to copy.
- **Assembly:** one step after the other. Play, next, back, repeat, "Play all"; arrow keys and space work too.

- **Personalize the ring:** button in "Light", or a click on the ring. Ring Studio opens as a layer over the picture, "Done" (or the back button
  of the browser) goes back. The design is then on the ring in all three steps and in the print file.
- **Personalize the heads:** button in "Arms", or a click on a head. Head Studio opens the same way, at the arm nearest to 9 o'clock. All heads
  carry the same design. Afterwards the view stays near that head until something else is picked.

The address holds the whole setup with the designs of ring and heads, so a link opens the same one. Own font files and logo files stay on the
device (the newest 30 logos, IndexedDB `it2-setup-builder`); who opens the link elsewhere is told that a logo is missing.

## Rules

- `js/setup.js` is the only place that says what exists, what goes together and what a setup consists of. Picture, print file, parts list
  and assembly all read from it.
- Calm movement: no sparks, no shaking. Devices that ask for less motion get the change at once, without movement.
- Movements are a formula of time (`js/motion.js`). Nothing is remembered between two pictures, so any moment can be asked for.
- Text, logos and art are made in Ring Studio and Head Studio. Rings, heads and everything that draws come from there, they are not copied.
- The setup decides about the ring: cams, shape, place, kind, its color and the color of its light. The design (`s.art`) is the rest. After a
  change of the setup `refit()` moves the words with the rules of Ring Studio.
- While a studio is open there is only one 3D picture, the one of the builder. The page of the studio lies over it, see-through: bars, pointer and
  places come from there, and it says where the camera stands and what is painted or cut (`see` in `js/studio.js` and `js/main.js`). Its camera has the
  same lens and zero point; whoever changes it in Ring Studio (`placeCamera()`), in Head Studio (`frame()`) or `V.look()` here checks that boxes and
  handles still lie on the words. The pages must stay dark (`color-scheme`), or the browser puts a white sheet under them.
- The baseplate is a placeholder until its design is done: see-through in the picture, not in the print file.

## Files

| | |
|---|---|
| `js/setup.js` | Choices, rules, link, pieces, weight and time |
| `js/scene.js`, `js/parts3d.js`, `js/materials.js` | The parts of a setup and where they sit; loading and small parts; plastic and light |
| `js/changes.js` | The movement from one setup to the next |
| `js/assembly.js` | The steps: text, parts, tool, movement, camera |
| `js/motion.js`, `js/view.js`, `js/post.js`, `js/garage.js` | Timeline; camera and picture; blur and bloom; the room |
| `js/headart.js` | Design of the heads: the real back with everything cut in, in the picture and in the print file; the logo files |
| `js/studio.js` | Ring Studio and Head Studio as layers: loading, flight, camera, from one to the other, back button |
| `js/ringart.js`, `js/artlink.js` | Design of the ring: on the picture, in the print file, its colors and time; packed into the link and checked |
| `js/boards.js` | Looks of the dartboard and the surround, all drawn here: no photos, names or logos of makers |
| `js/prices.js` | Prices people type in for the parts list, kept on their device; filament per kg and color, the rest per row |
| `js/walls.js` | The room: height of the bull (1.73 m), wall (paint, plaster, brick, acoustic panels) and floor (polished, wood, tiles, carpet), their colors, drawn in the shader without pictures. Each look keeps its number `n`, the link uses it |
| `js/file3mf.js` | The print file: each part with its own tested settings, plates sorted by color |
| `js/bom.js` | The parts list |
| `js/main.js` | The page. `window.test` is for checks |
| `model/` | Parts for the screen, light of the ring, weight and time of each ring (`rings.json`) |
| `model/print/` | The real print meshes, 1:1 |
| `tools/` | Make `model/` again: `make_models.py` (needs Blender), `make_light.py`, `make_print.py`, `slices.mjs` (needs Bambu Studio). `make.mjs` writes a print file without the page |

Run `make_models.py` and `make_print.py` again when a part of the arm, the shroud or the mount changes, `slices.mjs` when a ring changes.

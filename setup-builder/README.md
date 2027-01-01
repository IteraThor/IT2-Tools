# Setup Builder

Pick a setup in 3D, get one print file for Bambu Studio, a parts list and an animated assembly guide for exactly that version. Not linked
from the start page of IT2 Tools yet. Open it with the local server of IT2 Tools at `/setup-builder/`. No build step.

- **Build:** cams, length, heat inserts or self-tapping, light (own ring, WLED ring, Target Corona, Winmau Plasma), shape of the ring, place
  of the arms, shroud, wall or baseplate, rotating mount, colors. Every change is a short movement of the real parts; a click skips it.
- **Parts:** what to print and to buy. Pointing at a line shows the part. Download of the `.3mf`, list and link to copy.
- **Assembly:** one step after the other. Play, next, back, repeat, "Play all"; arrow keys and space work too.

The address holds the whole setup, so a link opens the same one.

## Rules

- `js/setup.js` is the only place that says what exists, what goes together and what a setup consists of. Picture, print file, parts list
  and assembly all read from it.
- Calm movement: no sparks, no shaking. Devices that ask for less motion get the change at once, without movement.
- Movements are a formula of time (`js/motion.js`). Nothing is remembered between two pictures, so any moment can be asked for.
- Text, logos and art stay in Ring Studio and Head Studio. Rings and heads come from there, they are not copied.
- The baseplate is a placeholder until its design is done: see-through in the picture, not in the print file.

## Files

| | |
|---|---|
| `js/setup.js` | Choices, rules, link, pieces, weight and time |
| `js/scene.js`, `js/parts3d.js`, `js/materials.js` | The parts of a setup and where they sit; loading and small parts; plastic and light |
| `js/changes.js` | The movement from one setup to the next |
| `js/assembly.js` | The steps: text, parts, tool, movement, camera |
| `js/motion.js`, `js/view.js`, `js/post.js`, `js/garage.js`, `js/sound.js` | Timeline; camera and picture; blur and bloom; the room; sounds (off at the start) |
| `js/file3mf.js` | The print file: each part with its own tested settings, plates sorted by color |
| `js/bom.js` | The parts list |
| `js/main.js` | The page. `window.test` is for checks |
| `model/` | Parts for the screen, light of the ring, weight and time of each ring (`rings.json`) |
| `model/print/` | The real print meshes, 1:1 |
| `tools/` | Make `model/` again: `make_models.py` (needs Blender), `make_light.py`, `make_print.py`, `slices.mjs` (needs Bambu Studio). `make.mjs` writes a print file without the page |

Run `make_models.py` and `make_print.py` again when a part of the arm, the shroud or the mount changes, `slices.mjs` when a ring changes.

# Head Studio

Web page to put logos, words and frames into the back of an IT2 2027 camera head (Small, Medium, Large; heat insert or self-tapping).
One of the [IT2 Tools](../README.md). A plain static page, nothing is sent anywhere. Look, fonts and libraries come from `../ring-studio/`.

- Up to 8 items on a head, each with its own size, turn, mirror and depth. Everything is cut in, nothing stands out.
- Text: seven fonts or your own (TTF, OTF, WOFF; shared with Ring Studio, stays in the browser), letter spacing.
- Logo: SVG, PNG, JPG or WEBP, chosen or dropped on the page. "Shape" takes everything that is not background, "Dark" and "Light" only those parts; "Edge" moves the limit. The licence of a logo is up to the person.
- Frame: box, circle, hexagon, shield, star or line, as an outline or filled. A new one goes around what is already there.
- Click an item to choose it, drag it to move it; the white handles change size and turn. Drag beside it to look around. Arrow keys, Delete, Ctrl+D, Ctrl+Z and Ctrl+Shift+Z work too. Items always stay inside the area where they can be cut (31 x 36.5 mm); dots on the head show it while something is chosen.
- Depth 0.2 to 1 mm, measured square to the surface; the floor follows the curve of the back. Where items overlap, the deeper one counts, so things on a filled frame have to be deeper than it.
- A note appears when lines or gaps are thinner than 0.8 mm (an estimate, not from test prints).
- Export: Bambu Studio project with one head and the settings of the published arms. What is cut in is part of the mesh, not a separate body.
- Around the head stands a whole setup (3 arms, black ring, board, surround) at 9 o'clock, out of focus. "Whole setup" or zooming out shows all of it. All three arms carry the design, the file holds one head. Only for the look: nothing of it is exported, and without `model/setup.*` the page works with the head alone.
- The spool in the bar sets the color of the arms (leg, lid and screw covers too), the same 30 as in Ring Studio or your own. The print file gets it as filament color.
- The design is kept in the browser (`it2-head-studio-2`).

| File | What |
|---|---|
| `js/head.js` | Loads a head; shape of its back |
| `js/source.js` | Words, pictures and frames as drawings |
| `js/place.js` | Size and place that fit, layers by depth, thin lines |
| `js/design.js` | What a design is, without the page: items, their drawings, the finished head. Also used by the Setup Builder |
| `js/skin.js` | Normals of a head for the picture, also used there |
| `js/carve.js` | Outlines, new triangles for the back, walls |
| `js/view.js` | 3D scene, setup, blur of the background |
| `js/file3mf.js` | Print file |
| `js/colors.js` | Filament colors, a copy of the list in `../ring-studio/js/main.js` |
| `js/main.js` | State, bars, handles, undo |
| `model/` | Heads (gzip), frame of their backs, print settings (from `Cam Arms - all parts.3mf`) |
| `model/setup.*` | The setup without the heads: parts and light traced for Ring Studio; the picture of the board comes from `../ring-studio/model/` |
| `tools/make_setup.py` | Makes the setup from `../ring-studio/model/scene-3.*` and the print file of the lid: `python tools/make_setup.py EXPORTS_FOLDER`, run after `make_head.py` (needs numpy, scipy, trimesh) |
| `tools/make_head.py` | Makes the heads from the print files: `python tools/make_head.py EXPORTS_FOLDER` (needs numpy, shapely) |

Inside the Setup Builder the page runs in a frame (`host` in `js/main.js`, class `inside`): no size, no print button, nothing saved in the browser, "Done" gives the design back. It draws no 3D picture then: the builder's shows through and gets camera, color and the back that was just cut (`see` in `js/view.js`). On its own nothing of this is active.

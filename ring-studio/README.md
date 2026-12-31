# Ring Studio

Web page to put words and a simple design on the normal (not WLED) IT2 light ring, for 3 or 4 cameras (4 stand as an X). Round, with a flat, open or extra wide open top for low ceilings, or with an open or extra wide open bottom.
One of the [IT2 Tools](../README.md). A plain static page, nothing is sent anywhere.

- Starts with the design Shift, "IT2 2027" at the top and "YOUR TEXT" at the bottom (`start` in `js/main.js`), or with the last ring of this browser.
- Art only on the flat front (16.5 mm wide): it is done after three layers.
- Four filaments at most: color of the ring and three more.
- "Layout", ring shape: round, flat top, open or extra wide top, open or extra wide bottom (extra wide: ends beside the arms). With 3 arms the first three need the arm at the 3 and an open bottom the one at the 20; choosing a shape sets it, and the menu then shows only that one. Back to round brings the earlier place back. The two open at the bottom (`below` and `widebelow` in the code) are those of the top turned by 180 degrees. Their parts are the real print files (`tools/make_special.py`). Art follows the way of the ring, along the straight top and round its corners; words stay clear of corners and opening. The two short end pieces of the open rings have no number, each fits only at its own end.
- "Layout", arms (only 3, round ring): which way one arm points, at the 11 (standard), 6, 3 or 20 of the board. At the 20 is not recommended, the page says so. Four arms always stand as an X. Words of a design move out from behind the arms (`js/seats.js`): with an arm at the 3 or 20 the big word it would hide shows twice, at 3 and 9 o'clock. Words placed by hand only move when an arm hides them, and go back when the layout is changed back.
- Change of layout (`trip` in `js/view.js`): about a second. The old and the new scene are both drawn; the arms turn to their new places in both, parts that do not fit slide out, the new ones slide in, light and art fade over. Everything is loaded before it starts; choosing again hurries it up. With "less motion" set in the system it only fades. In windows from 1100 px the layout menu stands beside the ring and stays open.
- With 4 arms every full hour is a joint (on the flat tops also 12 o'clock with 3 arms): a word stays centered on it, and `js/fit.js` puts the joint between two letters (moves the word a little, sets the letters up to 16 % of their height wider). Handwriting has no gaps, there it cuts where the letters touch least. Words moved by hand stay where they are put.
- Text: click a word on the ring or in the list. The view goes to it and turns it level, and you type right on the ring (the real input `#words` is invisible, cursor and selection are drawn). Enter, Esc, "Done" or a click beside the ring goes back. The font is the same for all words, and all words are upright.
- "Add text" and "Move": the ring shows a field at every full hour where the word fits without covering another word and no arm hides it. The one nearest to the pointer lights up, a click or tap puts the word there. Esc cancels. The word is painted only once it is down. While a word is dragged the art gives way to it only at the end (`moving` in `js/main.js`), for speed.
- "Space evenly" (two words or more): all words at equal distances, middle to middle, in the order they have. It avoids the arms, then prefers the same left and right, then few joints in words. Pressed again it takes other places only if they are as good, and never swaps words on the same places. Words with different numbers of copies cannot be exactly even, they go as far apart as possible.
- "Position": the ring as a clock with marks where the arms are; a click on an hour puts the word there, the arrows move it in small steps as seen on the screen (1 mm along, 0.25 mm across, hold to go on), the dot puts it in the middle of the front.
- "Isolate text" (`js/space.js`): a smooth outline 2 mm around the letters stays free of art. The gap between two words belongs to it. Where less than 4 mm would remain between it and the edge of the front it runs on to the edge; cut corners are rounded and small leftovers go. On by itself in the busy designs.
- Each part has its number engraved on the back, 0.4 mm deep (`js/engrave.js`): 12, 1, 2 ... with 3 arms, 12:30, 1:30 ... with 4. Seen from the back they run like a clock, so the ring is put together clockwise from behind. A triangle after each number points to the next higher one. Plates and part names use the same numbers, with a dot (1.30) because Bambu Studio refuses a colon in names.
- Nozzle: 0.4 mm (0.2 mm layers) or 0.2 mm (0.14 mm layers). `model/settings.json` holds the 0.4 settings and under `fine` what changes for 0.2; made by `tools/nozzle.py`.
- Own fonts (TTF, OTF, WOFF): read in the browser and kept there, never uploaded; the print file holds only painted surfaces. The licence is up to the person. The 7 built-in fonts may be hosted (`fonts/licenses/`).
- In the file letters are cut apart from the art behind them (`layersOf` in `js/art.js`), so a line behind a word cannot change the shape of its letters.
- "Hide UI" (H) shows only the ring; Esc, H or the same button brings the bars back.
- "Explode" takes the ring apart, only to look at.
- The camera arms and their foot caps have the main color of the ring. Click an arm to give them another one; it then stays, also when the ring changes. This is only a preview and not part of the print file.
- The black surround in the scene is only for the look: 452 mm inside, 666 mm outside, 50 mm high, flush with the face of the board. These sizes are assumed.
- Export: 9 to 12 parts on 2 plates (3 for the flat top with 3 arms, its two halves lie across a plate of their own) as a Bambu Studio project, with the settings of the published ring and Arachne walls. The flat front is cut into triangles along the outlines, one filament each; the shape does not change. Areas thinner than one printed line (0.42 mm, half of that for the 0.2 nozzle) join their neighbor and needle tips are rounded a little: the slicer would leave them empty.
- Few gaps in the first layer: wall overlap 40 % (was 15), first layer line 0.4 mm (was 0.5), thinnest wall line 60 % of the nozzle (was 85). With the 0.2 nozzle the line stays 0.25 mm. (Painting like the slicer's brush left 0.2 mm steps on slanted edges.)

| File | What |
|---|---|
| `js/ring.js` | Shape and parts of all rings, their front rolled out flat |
| `js/patterns.js` | Designs. `calm` = like a surround, with words; `list` = the loud ones |
| `js/space.js` | The free outline around words |
| `js/main.js` | State, bars, typing and placing on the ring |
| `js/art.js` | Fonts, words |
| `js/fit.js` | Joint between two letters |
| `js/seats.js`, `js/layout.js` | Where words go for each layout of the arms |
| `js/engrave.js`, `js/marks.js` | Place of a part on its back; outlines of the digits |
| `js/ownfonts.js` | Font files people bring themselves |
| `js/view.js` | 3D scene |
| `js/cut.js`, `js/cdt.js` | Cut the front of a part along the outlines of the art |
| `js/file3mf.js`, `js/print.js` | Print file, time estimate |
| `model/` | Ring parts, traced light, print settings |
| `tools/` | Make `model/` again: `make_ring.py`, `make_special.py` (parts of the flat and open rings, from their print files), `board.py`, `digits.py` (numbers of the board, used by `bake.py`), `bake.py` (Blender; once for each light and layout), `pack.py` (once for each layout); `seam.py` measures the joints; `marks.py` digits; `nozzle.py` settings for the 0.2 mm nozzle |

After a change to the ring in Fusion: export the parts, run `make_ring.py`; bake again only if the shape changed visibly.
Fonts: licences in `fonts/licenses/`.

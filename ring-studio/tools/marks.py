"""Outlines of the digits that are engraved on the back of the parts -> js/marks.js (needs Pillow).
Run from ring-studio: python tools/marks.py"""
import math, json
from PIL import Image, ImageDraw, ImageFont

FONT, HIGH, PX, TOL = "fonts/texgyreadventor-bold.otf", 6.0, 200, 0.012  # mm high, pixels per mm, mm off the outline at most
font = ImageFont.truetype(FONT, 2000)
box = font.getbbox("1", anchor="ls")
font = ImageFont.truetype(FONT, round(2000 * HIGH * PX / (box[3] - box[1])))


def loops(ch):
    w = math.ceil(font.getlength(ch)) + 400
    im = Image.new("L", (w, 2000)); ImageDraw.Draw(im).text((200, 1600), ch, 255, font, anchor="ls")
    p = im.load(); on = lambda x, y: p[x, y] > 127
    go = {}  # sides of the pixels, filled side on the left (y up)
    for y in range(1, 1999):
        for x in range(1, w - 1):
            if not on(x, y): continue
            if not on(x, y + 1): go.setdefault((x, y + 1), []).append((x + 1, y + 1))
            if not on(x + 1, y): go.setdefault((x + 1, y + 1), []).append((x + 1, y))
            if not on(x, y - 1): go.setdefault((x + 1, y), []).append((x, y))
            if not on(x - 1, y): go.setdefault((x, y), []).append((x, y + 1))
    out = []
    while go:
        a = next(iter(go)); l = [a]
        while True:
            n = go[l[-1]].pop()
            if not go[l[-1]]: del go[l[-1]]
            if n == a: break
            l.append(n)
        if len(l) < 60: continue
        m = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip(l, l[1:] + l[:1])]  # middles of the sides: no steps
        m = [((x - 200) / PX, (1600 - y) / PX) for x, y in m]
        far = max(range(len(m)), key=lambda i: math.dist(m[i], m[0])); m = m[far:] + m[:far]
        mid = max(range(len(m)), key=lambda i: math.dist(m[i], m[0]))
        out.append([[round(x, 3), round(y, 3)] for x, y in simple(m[: mid + 1])[:-1] + simple(m[mid:] + m[:1])[:-1]])
    return out


def simple(p):
    keep, todo = {0, len(p) - 1}, [(0, len(p) - 1)]
    while todo:
        a, b = todo.pop(); (ax, ay), (bx, by) = p[a], p[b]; l = math.dist(p[a], p[b]) or 1; far, best = -1, TOL
        for i in range(a + 1, b):
            d = abs((p[i][0] - ax) * (by - ay) - (p[i][1] - ay) * (bx - ax)) / l
            if d > best: far, best = i, d
        if far > 0: keep.add(far); todo += [(a, far), (far, b)]
    return [p[i] for i in sorted(keep)]


marks = {c: {"w": round(font.getlength(c) / PX, 3), "l": loops(c)} for c in "0123456789:."}
# "<" = arrow to the left
marks["<"] = {"w": 6.4, "l": [[[0, 3], [3, 0.6], [3, 2.4], [6.4, 2.4], [6.4, 3.6], [3, 3.6], [3, 5.4]]]}
with open("js/marks.js", "w", encoding="utf8", newline="\n") as f:
    f.write("// Made by tools/marks.py from TeX Gyre Adventor Bold: digits 6 mm high, w = width, l = outlines (mm).\nexport const MARKS = {\n")
    for c, m in marks.items(): f.write(f"  {json.dumps(c)}: {json.dumps(m, separators=(',', ':'))},\n")
    f.write("};\n")
for c, m in marks.items():
    a = [sum(x * Y - X * y for (x, y), (X, Y) in zip(l, l[1:] + l[:1])) / 2 for l in m["l"]]
    print(c, m["w"], [len(l) for l in m["l"]], [round(q, 2) for q in a], "y", min(y for l in m["l"] for _, y in l), max(y for l in m["l"] for _, y in l))

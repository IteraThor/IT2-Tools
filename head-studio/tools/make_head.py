"""Heads from the print files for Head Studio.   python make_head.py EXPORTS_FOLDER
Reads "<Low|Medium|Long> head - <heat insert|self-tapping>.3mf" and writes model/<size>-<kind>.bin (gzip) and model/heads.json.
The mesh stays as it is; only the order of the triangles changes: those of the back where a logo can go come first.

Frame of the back:  b = straight out of the back,  u = along the arm to the tip,  r = u x b = to the right, seen from outside.
x = along r from the middle of the head, y = along u from the highest point (so negative), h = along b."""
import gzip, json, re, sys, zipfile
from pathlib import Path
import numpy as np
from shapely.geometry import Polygon, box

SRC, OUT = Path(sys.argv[1]), Path(__file__).resolve().parent.parent / 'model'
SIZES, KINDS = {'low': 'Low', 'medium': 'Medium', 'long': 'Long'}, {'insert': 'heat insert', 'tapping': 'self-tapping'}
AREA = (-15.5, -46.0, 15.5, -9.5)      # where a logo can go: x0, y0, x1, y1
EDGE = 0.6                             # mm the changed patch reaches further
FLOOR = 405.5                          # mm2, the flat floor of the camera pocket: it gives the direction of the back

def load(path):
    s = zipfile.ZipFile(path).read('3D/3dmodel.model').decode()
    v = np.array(re.findall(r'<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"', s), float)
    return v, np.array(re.findall(r'<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"', s), int)

def one(path):
    v, t = load(path)
    T = v[t]; n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); a = np.linalg.norm(n, axis=1) / 2
    n = n / np.maximum(2 * a, 1e-12)[:, None]
    planes = {}
    for i, q in enumerate(zip(n.round(3).tolist(), (n * T[:, 0]).sum(1).round(2))):
        if abs(q[0][2]) < 1e-3: planes.setdefault((*q[0], q[1]), []).append(i)
    f = [k for k, i in planes.items() if abs(a[i].sum() - FLOOR) < 1]
    assert len(f) == 1, f
    i = planes[f[0]]; f = (n[i] * a[i, None]).sum(0); f[2] = 0
    b = -f / np.linalg.norm(f); u = np.array([-b[1], b[0], 0]); u *= np.sign(u[0]); r = np.cross(u, b)
    top = (v @ u).max(); mid = (v[:, 2].min() + v[:, 2].max()) / 2
    L = np.stack([(v - [0, 0, mid]) @ r, v @ u - top, v @ b], 1)
    P = L[t]
    area = box(AREA[0] - EDGE, AREA[1] - EDGE, AREA[2] + EDGE, AREA[3] + EDGE)
    lo, hi = P[:, :, :2].min(1), P[:, :, :2].max(1); x0, y0, x1, y1 = area.bounds
    cand = np.where((n @ b > 0.3) & (hi[:, 0] > x0) & (lo[:, 0] < x1) & (hi[:, 1] > y0) & (lo[:, 1] < y1) & (P[:, :, 2].min(1) > L[:, 2].max() - 14))[0]
    pick = {int(k) for k in cand if Polygon(P[k, :, :2]).intersects(area)}
    # one closed outline without pinches
    side = {}
    for k in pick:
        for j in range(3): side[t[k, j], t[k, (j + 1) % 3]] = k
    # only what hangs together with the outermost point: inner faces of the camera pocket look the same way
    todo = [max(pick, key=lambda k: P[k, :, 2].max())]; pick = set(todo)
    while todo:
        k = todo.pop()
        for j in range(3):
            o = side.get((t[k, (j + 1) % 3], t[k, j]))
            if o is not None and o not in pick: pick.add(o); todo.append(o)
    side = {s: k for s, k in side.items() if k in pick}
    rim = {p: q for p, q in side if (q, p) not in side}
    assert len(rim) == sum((q, p) not in side for p, q in side), 'pinched'
    loop = [next(iter(rim))]
    while rim[loop[-1]] != loop[0]: loop.append(rim[loop[-1]])
    assert len(loop) == len(rim), 'more than one outline'
    poly = Polygon(L[loop, :2])
    assert poly.is_valid and poly.contains(area), 'outline'
    assert abs(poly.area - sum(Polygon(P[k, :, :2]).area for k in pick)) < 1e-3, 'patch folds over'
    order = sorted(pick) + [k for k in range(len(t)) if k not in pick]
    return v, t[order], dict(patch=len(pick), b=b.tolist(), u=u.tolist(), r=r.tolist(), top=float(top), mid=float(mid)), poly, len(loop)

info = {'area': AREA, 'heads': {}}
for s, S in SIZES.items():
    for k, K in KINDS.items():
        v, t, d, poly, rim = one(SRC / f'{S} head - {K}.3mf')
        raw = v.astype('<f4').tobytes() + t.astype('<u4').tobytes()
        data = gzip.compress(raw, 9, mtime=0)
        (OUT / f'{s}-{k}.bin').write_bytes(data)
        info['heads'][f'{s}-{k}'] = dict(points=len(v), triangles=len(t), **d)
        print(s, k, len(v), 'points', len(t), 'triangles, patch', d['patch'], 'rim', rim, 'bounds', np.round(poly.bounds, 1).tolist(), round(len(data) / 1e6, 2), 'MB', 'r', np.round(d['r'], 3).tolist())
(OUT / 'heads.json').write_text(json.dumps(info, indent=1))

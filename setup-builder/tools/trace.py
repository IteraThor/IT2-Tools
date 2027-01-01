"""Started by make_models.py in Blender. For every corner: how open it is (64 rays, up to 70 mm) and the light of the white strip on it,
with everything in the way. The strip: r 352.2, z 168, shines inwards (cosine), once around."""
import json, sys
from pathlib import Path
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
D, NR, WHAT = sys.argv[sys.argv.index('--') + 1:]; D = Path(D); A = np.load(D / 'in.npz'); W = json.loads((D / 'with.json').read_text()); out = {}
RAYS, REACH = 64, 70.
i = np.arange(RAYS) + .5; r, a = np.sqrt(i / RAYS), i * 2.399963; L = np.column_stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)])
# the strip: close to the part every 1.5 degrees, further away every 6; weight = length of its piece
g = np.r_[np.arange(-45, 45, 1.5) + .75, np.arange(45, 315, 6) + 3.]; w = np.where(abs(g) < 45, 1.5, 6.) * np.pi / 180 * 352.2; s, c = np.sin(np.radians(g)), np.cos(np.radians(g))
if W['arm']: S = np.column_stack([W['axis'] - 352.2 * c, np.full(len(g), 168.), -352.2 * s]); I = np.column_stack([c, 0 * g, s])      # frame of the arm
else: S = np.column_stack([352.2 * s, 352.2 * c, np.full(len(g), 168.)]); I = np.column_stack([-s, -c, 0 * g])
def tree(l):
    V, F = [], []
    for o in l: F += (A[o + '|t'] + len(V)).tolist(); V += A[o + '|p'].tolist()
    return BVHTree.FromPolygons(V, F, all_triangles=True)
made = {}
for k in WHAT.split(','):
    n1, n2 = tuple(W['near'][k]), tuple(sorted(set(W['near'][k] + W['far'][k])))
    for q in (n1, n2): made.setdefault(q, None); made[q] = made[q] or tree(q)
    near, every = made[n1], made[n2]; p, n = A[k + '|p'], A[k + '|n']; v = np.zeros(len(p)); led = np.zeros(len(p))
    t = np.cross(n, np.where(np.abs(n[:, :1]) < .6, [[1, 0, 0]], [[0, 1, 0]])); t /= np.linalg.norm(t, axis=1)[:, None]; b = np.cross(n, t)
    for j in range(len(p)):
        o = Vector(p[j] + .06 * n[j]); got = 0.
        for d in L @ np.stack([t[j], b[j], n[j]]):
            q = near.ray_cast(o, Vector(d), REACH)[3]; got += 1 if q is None else min(1, q / REACH) ** 1.5 * .7
        v[j] = got / RAYS
        d = S - p[j]; far = np.linalg.norm(d, axis=1); d /= far[:, None]; e = np.maximum(0, d @ n[j]) * np.maximum(0, -(d * I).sum(1)) / np.maximum(far, 3) ** 2 * w
        for q in np.where(e > 1e-5)[0]:
            if every.ray_cast(o, Vector(d[q]), far[q] - 1.2)[3] is None: led[j] += e[q]
    out[k + '|ao'] = v; out[k + '|led'] = led
np.savez(D / f'{NR}.npz', **out)

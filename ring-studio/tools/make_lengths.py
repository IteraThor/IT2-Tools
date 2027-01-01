"""The camera arm of the scenes in the other two lengths.   python make_lengths.py   (needs numpy, scipy, trimesh; after pack.py or ../../head-studio/tools/make_head.py)
The scenes hold the Medium arm. This bends it into Small and Large: the leg stays, the head moves as one piece, the neck between follows
the line it has in Fusion (straight, one arc, straight) and is then laid onto the surface of the real heads of Head Studio.
Writes model/lengths.bin and lengths.json: for every point of an arm how far it moves (1/50 mm) and its new normal, for the arm at 9 o'clock.
The light is not traced again, every point keeps the one it has on Medium."""
import gzip, json, math
from pathlib import Path
import numpy as np, trimesh
from scipy.spatial import cKDTree

OUT = Path(__file__).resolve().parent.parent / 'model'; HEAD = OUT.parent.parent / 'head-studio' / 'model'
J = json.loads((OUT / 'scene-3.json').read_text()); raw = (OUT / 'scene-3.bin').read_bytes()
arr = lambda d: np.frombuffer(raw, '<' + d['type'], d['n'], d['at'])
H = json.loads((HEAD / 'heads.json').read_text())['heads']; STAND = json.loads((HEAD / 'setup.json').read_text())['stand']
TILT = dict(low=35.5, medium=40.5, long=46.5)
DEEP, LOW = 24.214, 192.    # depth of the neck; below LOW (height over the baseplate) nothing moves

def real(k):        # the printed head in the world: x right, y up, z out of the wall
    d = H[k + '-insert']; b = gzip.decompress((HEAD / (k + '-insert.bin')).read_bytes())
    v = np.frombuffer(b, '<f4', 3 * d['points']).reshape(-1, 3).astype(float); t = np.frombuffer(b, '<u4', 3 * d['triangles'], 12 * d['points']).reshape(-1, 3)
    return trimesh.Trimesh(np.column_stack([v[:, 1] + STAND[k][1], v[:, 2] - 20, v[:, 0] + STAND[k][0]]), t, process=False)
REAL = {k: real(k) for k in TILT}
class Near:         # closest point of a surface
    def __init__(s, mesh):
        s.tri = mesh.triangles; rng = np.random.default_rng(1); s.pick = np.r_[np.arange(len(s.tri)), rng.choice(len(s.tri), 500000, p=mesh.area_faces / mesh.area)]
        s.tree = cKDTree((s.tri[s.pick] * rng.dirichlet([1, 1, 1], len(s.pick))[..., None]).sum(1))
    def __call__(s, q):
        _, near = s.tree.query(q, k=12, workers=-1); best, at = np.full(len(q), np.inf), q.copy()
        for c in near.T:
            p = trimesh.triangles.closest_point(s.tri[s.pick[c]], q); e = np.linalg.norm(p - q, axis=1); w = e < best; best[w], at[w] = e[w], p[w]
        return best, at
NEAR = {k: Near(m) for k, m in REAL.items()}

AX = {k: (np.array([math.sin(math.radians(a)), math.cos(math.radians(a))]), np.array([math.cos(math.radians(a)), -math.sin(math.radians(a))])) for k, a in TILT.items()}  # along the head, out of its front (x, z)
def corner(k):      # of the head: its highest point along itself, and its straight back
    f, n = AX[k]; q = REAL[k].vertices[:, [0, 2]]; top = (q @ f).max(); w = (q @ f > top - 45); return top * f + (q @ n)[w].min() * n
def rigid(k):       # Medium head -> head of this length
    M = np.column_stack(AX[k]) @ np.column_stack(AX['medium']).T; t = corner(k) - M @ corner('medium')
    if k == 'medium': return M, t
    f, _ = AX['medium']; v = REAL['medium'].vertices; v = v[v[:, [0, 2]] @ f > corner('medium') @ f - 45][::11]
    for i in range(15):
        p = v.copy(); p[:, [0, 2]] = v[:, [0, 2]] @ M.T + t; e, a = NEAR[k](p)
        w = e < .5; t = t + (a - p)[w][:, [0, 2]].mean(0) * 1.5
    print(k, 'head on head, off by (50, 95, 99 %)', np.percentile(e, [50, 95, 99]).round(3)); return M, t
RIGID = {k: rigid(k) for k in TILT}

def bend(P, k, R):  # R: radius of the front line of the neck
    front = REAL['medium'].vertices[:, 0].min() + DEEP; ox = front + R; c = corner('medium') + AX['medium'][1] * DEEP
    def start(k): M, t = RIGID[k]; p = M @ c + t; f = AX[k][0]; return p[1] + (front - p[0]) / f[0] * f[1] - R * math.tan(math.radians(TILT[k]) / 2)
    z0, z1, th0, th1 = start('medium'), start(k), math.radians(TILT['medium']), math.radians(TILT[k]); X, Z = P[:, 0], P[:, 2]
    past = (P[:, [0, 2]] - [ox, z0]) @ AX['medium'][0] > 0
    Q = P.copy(); low = Z <= z0; top = ~low & past; mid = ~low & ~past
    a = np.clip((Z[low] - LOW) / (z0 - LOW), 0, 1); Q[low, 2] += a * (z1 - z0)
    r = np.hypot(Z[mid] - z0, ox - X[mid]); w = np.arctan2(Z[mid] - z0, ox - X[mid]) / th0 * th1; Q[mid, 0] = ox - r * np.cos(w); Q[mid, 2] = z1 + r * np.sin(w)
    M, t = RIGID[k]; Q[np.ix_(top, [0, 2])] = P[np.ix_(top, [0, 2])] @ M.T + t
    turn = np.zeros(len(P)); turn[mid] = np.clip(w - w / th1 * th0, -abs(th1 - th0), abs(th1 - th0)); turn[top] = th1 - th0      # from up towards the front
    return Q, top, z0, z1, turn

# the arm of the scene at 9 o'clock
P, N, T, mats, off = [], [], [], {}, 0
for m in ('pla', 'black', 'steel', 'glass'):
    q = J['mesh'][m]; x = q['fixed']; p = arr(q['pos']).reshape(-1, 3)[x:] / 50.; n = arr(q['nor']).reshape(-1, 3)[x:] / 127.; t = arr(q['idx']).reshape(-1, 3).astype(int); t = t[(t >= x).all(1)] - x
    w = math.radians(15 * (18 - q['hours'][0])); A = np.array([[math.cos(w), -math.sin(w), 0], [math.sin(w), math.cos(w), 0], [0, 0, 1]])
    P.append(p @ A); N.append(n @ A); T.append(t + off); mats[m] = (off, len(p)); off += len(p)
P, N, T = map(np.vstack, (P, N, T))
d0, _ = NEAR['medium'](P); head = d0 < .2; print('points', len(P), 'on the printed head', head.sum())
def faces(Q): return np.cross(Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]])
def around(Q):      # mean direction of the faces at each point
    f = faces(Q); g = np.zeros_like(Q)
    for i in range(3): np.add.at(g, T[:, i], f)
    return g / np.maximum(np.linalg.norm(g, axis=1), 1e-12)[:, None]

blob = bytearray(); info = dict(points={m: n for m, (_, n) in mats.items()}, sizes={})
def put(a, t):
    while len(blob) % 4: blob.append(0)
    o = len(blob); blob.extend(np.ascontiguousarray(a).astype('<' + t).tobytes()); return dict(at=o, n=int(a.size), type=t)
for k in ('low', 'long'):
    def miss(R): Q, top, *_ = bend(P, k, R); w = head & ~top & (P[:, 2] > LOW); return np.minimum(NEAR[k](Q[w])[0], 3).mean()
    R = min(np.arange(24, 42, 1.), key=miss); Q, top, z0, z1, turn = bend(P, k, R); e, at = NEAR[k](Q); neck = head & ~top & (P[:, 2] > LOW - 8)
    print(k, 'radius', R, 'arc from', round(z0, 1), 'to', round(z1, 1), '| neck off by (50, 95, 99, 100 %)', np.percentile(e[neck], [50, 95, 99, 100]).round(2), '| head', np.percentile(e[head & top], [50, 95, 99, 100]).round(2))
    lay = neck & (e < 1.5); Q[lay] = at[lay]
    c, v = np.cos(turn), np.sin(turn); n = np.column_stack([N[:, 0] * c + N[:, 2] * v, N[:, 1], N[:, 2] * c - N[:, 0] * v])      # normals turn with the bend: smoother than from the faces
    g = around(Q); w = neck & (e < .3) & (np.linalg.norm(g, axis=1) > .5) & ((around(P) * N).sum(1) > .99); print('  normals of the neck against its faces, degrees (50, 95, 99 %)', np.percentile(np.degrees(np.arccos(np.clip((g * n).sum(1)[w], -1, 1))), [50, 95, 99]).round(1))
    f0, f1 = faces(P), faces(Q); big = np.linalg.norm(f0, axis=1) > .2; flip = ((f0 * f1).sum(1) < 0) & big; e, _ = NEAR[k](Q[head])
    print('  highest point', Q[:, 2].max().round(2), 'real', REAL[k].vertices[:, 2].max().round(2), '| printed head now off by', np.percentile(e, [50, 95, 99, 100]).round(3), '| turned over', int(flip.sum()), 'of', len(T), '| below the neck moved', np.abs(Q - P)[P[:, 2] < LOW - 8].max())
    info['sizes'][k] = {m: dict(move=put(np.round((Q - P)[o:o + c_] * 50), 'i2'), nor=put(np.clip(np.round(n[o:o + c_] * 127), -127, 127), 'i1')) for m, (o, c_) in mats.items()}
z = gzip.compress(bytes(blob), 9, mtime=0); (OUT / 'lengths.bin').write_bytes(z); (OUT / 'lengths.json').write_text(json.dumps(info, separators=(',', ':'))); print(len(blob), 'bytes,', len(z), 'packed')

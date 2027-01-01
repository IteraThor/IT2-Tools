"""The setup around the head (wall, board, ring, arms) for the page.   python make_setup.py EXPORTS_FOLDER   (after make_head.py)
Taken from the round room with three arms of Ring Studio (../ring-studio/model/scene-3): its traced light, and of its arm
(Medium) everything but the head. The lid is the one of the print file "Lid with lens hood.3mf". Writes model/setup.bin (gzip) and model/setup.json.

World: x right, y up, z out of the wall, ring axis at 0; the arm is the one at 9 o'clock.
foot = leg, shoes (they cover the wall screws) and leg screws in the world.  top = lid, camera and lid screws in the frame of the back (x, y as in
make_head.py, h from the back at 0, -28), so that they fit all sizes.  stand = where the heads go: world = (y + b, z - 20, x + a) of the print file."""
import gzip, json, math, re, sys, zipfile
from pathlib import Path
import numpy as np
import trimesh
from scipy.spatial import cKDTree

OUT = Path(__file__).resolve().parent.parent / 'model'
SRC = OUT.parent.parent / 'ring-studio' / 'model'
J = json.loads((SRC / 'scene-3.json').read_text()); raw = (SRC / 'scene-3.bin').read_bytes()
H = json.loads((OUT / 'heads.json').read_text())['heads']
arr = lambda d: np.frombuffer(raw, '<' + d['type'], d['n'], d['at'])
blob = bytearray(); info = {}

def put(a, t):
    while len(blob) % 4: blob.append(0)
    a = np.ascontiguousarray(a).astype('<' + t); o = len(blob); blob.extend(a.tobytes())
    return dict(at=o, n=int(a.size), type=t)

# --- light: room and LED strip in one picture by day, stored as sqrt(value / 4); the last bits are left out, they are only grain
TINT = np.array([1, .965, .9])
def light(d, room):
    v = lambda k: (arr(d[k]).reshape(-1, 3) / 65535.) ** 2 * 4
    a = v('room') * room + v('led') * TINT * .42
    return dict(w=d['w'], h=d['h'], light=put(np.round(np.sqrt(np.clip(a, 0, 4) / 4) * 2047) * 32, 'u2'))
info['wall'], info['board'] = light(J['wall'], .86), light(J['board'], .86)
info['surround'] = dict(light(J['surround'], .86), profile=[p[:2] for p in J['surround']['profile']])
def ring():     # the rows of tools/bake.py: inner tip, inner curve, flat, outer curve, outer wall
    r = [(341.35, 11.25 - .45 * i) for i in range(3)]
    for i in range(13): a = math.pi / 4 * i / 12; r.append((355.35 - 14 * math.cos(a), 9.9 - 14 * math.sin(a)))
    r += [(345.45 + 16.55 * i / 12, 0) for i in range(1, 12)]
    for i in range(13): a = math.pi / 4 * (1 - i / 12); r.append((352.1 + 14 * math.cos(a), 9.9 - 14 * math.sin(a)))
    r += [(366.1, 9.9 + 17.55 * i / 8) for i in range(1, 9)]
    return [[round(a, 3), round(181 - b, 3)] for a, b in r]
info['ring'] = dict(light(J['ring'], 1.12), profile=ring())
assert len(info['ring']['profile']) == J['ring']['h']

# --- where the heads stand: same joint, so the same lower end and the same back
head = {}
for k in ('low', 'medium', 'long'):
    d = H[k + '-insert']; b = gzip.decompress((OUT / (k + '-insert.bin')).read_bytes())
    head[k] = np.frombuffer(b, '<f4', 3 * d['points']).reshape(-1, 3).astype(float), np.frombuffer(b, '<u4', 3 * d['triangles'], 12 * d['points']).reshape(-1, 3)
def arm(m):     # first arm of the room, turned to 9 o'clock
    d = J['mesh'][m]; p = arr(d['pos']).reshape(-1, 3) / 50.; n = arr(d['nor']).reshape(-1, 3) / 127.; t = arr(d['idx']).reshape(-1, 3)
    w = math.radians(15 * (18 - d['hours'][0])); R = np.array([[math.cos(w), -math.sin(w), 0], [math.sin(w), math.cos(w), 0], [0, 0, 1]])
    return p @ R, n @ R, t[(t >= d['fixed']).all(1)], t[(t < d['fixed']).all(1)], p, n
P, N, T, fixed, P0, N0 = arm('pla')
z1, x0 = P[T][:, :, 2].max(), P[T][:, :, 0][P[T][:, :, 2].min(1) > 190].min()
lowest, back = z1 - np.ptp(head['medium'][0][:, 0]), x0
stand = {}
for k, (v, _) in head.items():
    neck = v[v[:, 0] < v[:, 0].min() + 60]
    stand[k] = [round(lowest - v[:, 0].min(), 3), round(back - neck[:, 1].min(), 3)]
info['stand'] = stand; print('stand', stand)
toWorld = lambda v, k: np.column_stack([v[:, 1] + stand[k][1], v[:, 2] - 20, v[:, 0] + stand[k][0]])

# --- the arm without its head: leave out what lies on the surface of the Medium head
v, f = head['medium']; tri = toWorld(v, 'medium')[f]
rng = np.random.default_rng(1); area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
pick = np.r_[np.arange(len(tri)), rng.choice(len(tri), 600000, p=area / area.sum())]; w = rng.dirichlet([1, 1, 1], len(pick)); tree = cKDTree((tri[pick] * w[..., None]).sum(1))
def off(q):     # distance to the head
    _, near = tree.query(q, k=12, workers=-1); best = np.full(len(q), np.inf)
    for c in near.T: best = np.minimum(best, np.linalg.norm(trimesh.triangles.closest_point(tri[pick[c]], q) - q, axis=1))
    return best
far = off(P); mid = off(P[T].mean(1)); rest = T[~((far[T].max(1) < .25) & (mid < .25))]  # its curves are in coarser steps, up to 0.16 mm off
print('arm', len(T), 'triangles,', len(rest), 'are not head')
d = H['medium-insert']; b, u, r = (np.array(d[k]) for k in 'bur')
def high(x, y): # of the back at a place in its frame
    a = v[f[:d['patch']]] - [0, 0, d['mid']]; X, Y, Z = a @ r, a @ u - d['top'], a @ b
    k = (X[:, 1] - X[:, 0]) * (Y[:, 2] - Y[:, 0]) - (Y[:, 1] - Y[:, 0]) * (X[:, 2] - X[:, 0])
    s = ((x - X[:, 0]) * (Y[:, 2] - Y[:, 0]) - (y - Y[:, 0]) * (X[:, 2] - X[:, 0])) / k; t = ((X[:, 1] - X[:, 0]) * (y - Y[:, 0]) - (Y[:, 1] - Y[:, 0]) * (x - X[:, 0])) / k
    i = np.where((s >= -1e-6) & (t >= -1e-6) & (s + t <= 1 + 1e-6))[0][0]; return Z[i, 0] + s[i] * (Z[i, 1] - Z[i, 0]) + t[i] * (Z[i, 2] - Z[i, 0])
h0 = high(0, -28); print('back at', round(h0, 3))
def local(p): q = np.column_stack([p[:, 2] - stand['medium'][0], p[:, 0] - stand['medium'][1], p[:, 1]]); return np.column_stack([q @ r, q @ u - d['top'], q @ b - h0])
def localN(n): q = np.column_stack([n[:, 2], n[:, 0], n[:, 1]]); return np.column_stack([q @ r, q @ u, q @ b])

def lid():      # print file -> frame of the back; the lid lies 33.09 degrees tilted on its front (fitted to the lid of the scene)
    s = zipfile.ZipFile(Path(sys.argv[1]) / 'Lid with lens hood.3mf').read('3D/3dmodel.model').decode()
    p = np.array(re.findall(r'<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"', s), float); t = np.array(re.findall(r'<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"', s), int)
    c, e = math.cos(math.radians(33.0913)), math.sin(math.radians(33.0913))
    full = trimesh.Trimesh(p @ np.array([[-1, 0, 0], [0, -c, e], [0, e, c]]).T + [0, -27.071, -34.2504], t, process=False)  # 0.04 mm into the head: lid and head touch exactly, and light would show through the joint
    # soft over curves, hard at edges (30 degrees): the normal of a corner is that of the faces around it that look about the same way
    fn, area, tri = full.face_normals, full.area_faces, full.faces; of = tri.ravel(); order = np.argsort(of, kind='stable'); start = np.r_[0, np.cumsum(np.bincount(of, minlength=len(p)))]
    soft = np.zeros((len(of), 3))
    for v in range(len(p)):
        k = order[start[v]:start[v + 1]]; g = fn[k // 3]; soft[k] = ((g @ g.T > .866) * area[k // 3]) @ g
    soft /= np.maximum(np.linalg.norm(soft, axis=1), 1e-12)[:, None]; soft = soft.reshape(-1, 3, 3)
    a = np.round(np.column_stack([full.vertices[of] * 50, soft.reshape(-1, 3) * 120])).astype(int); _, first, inv = np.unique(a, axis=0, return_index=True, return_inverse=True)
    rank = np.argsort(np.argsort(of[first], kind='stable')); first = first[np.argsort(rank)]; inv = rank[inv.ravel()]   # in the order of the file: packs better
    print('lid', len(t), 'triangles,', len(first), 'points')
    return full.vertices[of[first]], soft.reshape(-1, 3)[first], inv.reshape(-1, 3)

def mesh(parts, fine=False):
    p, n, i, c = [], [], [], 0
    for a, m, t in parts:
        ids, inv = np.unique(t, return_inverse=True); p.append(a[ids]); n.append(m[ids]); i.append(inv.reshape(-1, 3) + c); c += len(ids)
    p, n, i = map(np.vstack, (p, n, i)); assert np.abs(p).max() * 50 < 32767
    return dict(pos=put(np.round(p * 50), 'i2'), nor=put(np.round(n * 1000) * 32, 'i2') if fine else put(np.clip(np.round(n * 127), -127, 127), 'i1'), idx=put(i, 'u4')), p
def split(p, t): up = p[t][:, :, 2].min(1) > 265; return t[up], t[~up]
info['mesh'] = {}
for name, (p, n, t) in {'pla': (P, N, rest), **{m: arm(m)[:3] for m in ('black', 'steel', 'glass')}}.items():
    up, low = split(p, t)
    for where, q, (a, m) in (('top', up, (local(p), localN(n))), ('foot', low, (p, n))):
        if where + name == 'toppla': continue
        if not len(q): continue
        info['mesh'][f'{where}-{name}'], s = mesh([(a, m, q)]); print(f'{where}-{name}', len(q), s.min(0).round(1), s.max(0).round(1))
info['mesh']['top-pla'], _ = mesh([lid()], True)
info['mesh']['plate'], _ = mesh([(P0, N0, fixed)])
for m in ('wire', 'number'):
    q = J['mesh'][m]; info['mesh'][m], _ = mesh([(arr(q['pos']).reshape(-1, 3) / 50., arr(q['nor']).reshape(-1, 3) / 127., arr(q['idx']).reshape(-1, 3))])
z = gzip.compress(bytes(blob), 9, mtime=0)
(OUT / 'setup.bin').write_bytes(z); (OUT / 'setup.json').write_text(json.dumps(info, separators=(',', ':')))
print(len(blob), 'bytes,', len(z), 'packed')

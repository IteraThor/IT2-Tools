"""All parts of a setup for the screen: lighter meshes, shading and the light of the ring worked out beforehand. The print files stay as they are.
python make_models.py EXPORTS_FOLDER BLENDER_EXE [FAMILY ...]      (after ../head-studio/tools and ../ring-studio/tools)
Writes model/FAMILY.bin (gzip) and FAMILY.json. Families: arm, ring, special, wled, wled-special, shroud, corona, mount.

Frames, in mm. Arm parts and Corona adapter: X towards the middle of the board, Y up along the arm (away from the wall), Z to the side; foot at 0, axis of the leg at 0.
Everything else as it hangs on the wall: x right, y up, z away from the wall, middle of the board at 0. Ring and shroud parts stand at 12 o'clock.
ao: how open a place is to the light. led: light of the white strip on it, as the square root (both 0 to 1, traced by trace.py in Blender)."""
import gzip, json, re, subprocess, sys, tempfile, zipfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import fast_simplification as fs
import numpy as np
import trimesh
from scipy.spatial import cKDTree

HERE = Path(__file__).resolve().parent; OUT = HERE.parent / 'model'; HEAD = HERE.parent.parent / 'head-studio' / 'model'; RING = HERE.parent.parent / 'ring-studio' / 'model'
AXIS = 375.38                                       # leg to the middle of the board
SIZES = ['low', 'medium', 'long']
OFF = {'shroud': .12}; OFF_ = .06                                           # mm a simplified surface may be away from the real one (99.5 % of it)
LONG = {'arm': 9., 'shroud': 48., 'special': 26., 'wled-special': 26.}                   # mm, longest edge: the shading sits in the corners of the triangles; 12 for the rest
LED = .15                                           # light of the strip that counts as 1
turn = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]])

exec((HERE / 'make_print.py').read_text(encoding='utf-8').split('info = {}')[0].split('SRC = ')[0] + 'SRC = Path(sys.argv[1])\n' + 'def read' + (HERE / 'make_print.py').read_text(encoding='utf-8').split('info = {}')[0].split('def read')[1])

def soft(m, limit=.866):                            # normal of every corner: faces around the point that look about the same way
    of = m.faces.ravel(); fn, area = m.face_normals, m.area_faces; order = np.argsort(of, kind='stable'); cut = np.r_[0, np.cumsum(np.bincount(of, minlength=len(m.vertices)))]; out = np.zeros((len(of), 3))
    for v in range(len(m.vertices)):
        k = order[cut[v]:cut[v + 1]]; g = fn[k // 3]; out[k] = ((g @ g.T > limit) * area[k // 3]) @ g
    return (out / np.maximum(np.linalg.norm(out, axis=1), 1e-12)[:, None]).reshape(-1, 3, 3)
def nearest(m, seed=1):                             # function: nearest place on the surface and its triangle
    rng = np.random.default_rng(seed); n = max(300000, 3 * len(m.faces)); T = m.triangles; i = np.r_[np.arange(len(T)), rng.choice(len(T), n, p=m.area_faces / m.area)]
    tree = cKDTree((T[i] * rng.dirichlet([1, 1, 1], len(i))[..., None]).sum(1))
    def find(q):
        best = np.full(len(q), np.inf); at = np.zeros((len(q), 3)); tri = np.zeros(len(q), int)
        for many in (6, 60, 400):                   # a big triangle next to many small ones shows up late
            w = np.where(best > .005)[0]
            if not len(w): break
            for c in tree.query(q[w], k=many)[1].T:
                p = np.nan_to_num(trimesh.triangles.closest_point(T[i[c]], q[w]), nan=1e6); d = np.linalg.norm(p - q[w], axis=1); k = d < best[w]; g = w[k]; best[g] = d[k]; at[g] = p[k]; tri[g] = i[c][k]
        return at, best, tri
    return find
def lighter(name, v, f, long, OFF):                      # print mesh -> fewer triangles, normals of the real surface
    full = trimesh.Trimesh(v, f, process=False); full.merge_vertices(); full.update_faces(full.nondegenerate_faces()); rich = soft(full); probe = trimesh.sample.sample_surface(full, 6000, seed=2)[0]; far = 9
    for agg in (5, 4, 3, 1):
        p, t = fs.simplify(full.vertices.astype(np.float32), full.faces.astype(np.int32), target_count=max(12, len(f) // 14), agg=agg); m = trimesh.Trimesh(p, t, process=False); far = np.percentile(nearest(m)(probe)[1], 99.5) if len(t) else 9
        if far < OFF: break
    if far >= OFF: m, far = full.copy(), 0.
    p, t = trimesh.remesh.subdivide_to_size(m.vertices, m.faces, long, max_iter=20); m = trimesh.Trimesh(p, t); m.merge_vertices()
    tri = m.triangles; mid = tri.mean(1, keepdims=True); q = (tri + .12 * (mid - tri)).reshape(-1, 3); c, _, k = nearest(full)(q)   # corner normals: the real face below a place just inside the corner
    with np.errstate(all='ignore'): w = np.clip(np.nan_to_num(trimesh.triangles.points_to_barycentric(full.triangles[k], c), nan=1 / 3, posinf=1, neginf=0), 0, 1)
    n = (rich[k] * w[..., None]).sum(1); fn = np.repeat(m.face_normals, 3, 0)
    n = np.where((n * fn).sum(1)[:, None] < .35, fn, n); flat = np.linalg.norm(n, axis=1) < 1e-6; n[flat] = rich[k[flat], 0]; n /= np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]
    key = np.round(np.column_stack([m.faces.ravel(), n * 16])).astype(int); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    s = np.zeros((len(first), 3)); np.add.at(s, inv, n); s /= np.maximum(np.linalg.norm(s, axis=1), 1e-9)[:, None]; assert np.isfinite(s).all()
    return m.vertices[m.faces.ravel()[first]], s, inv.reshape(-1, 3), f'{name}: {len(f)} -> {len(m.faces)} triangles, {len(first)} points, {far:.3f} mm off'

def arm():                                          # {name: (points, triangles) or ready-made (points, normals, triangles)}
    J = json.loads((HEAD / 'setup.json').read_text()); raw = gzip.decompress((HEAD / 'setup.bin').read_bytes()); H = json.loads((HEAD / 'heads.json').read_text())['heads']
    arr = lambda d: np.frombuffer(raw, '<' + d['type'], d['n'], d['at']); page = lambda w: np.column_stack([w[:, 0] + AXIS, w[:, 2], -w[:, 1]])   # world of Head Studio -> arm
    def setup(k):
        d = J['mesh'][k]; n = arr(d['nor']).reshape(-1, 3).astype(float)
        return arr(d['pos']).reshape(-1, 3) / 50., n / np.linalg.norm(n, axis=1)[:, None], arr(d['idx']).reshape(-1, 3).astype(int)
    p, t, _ = read('Leg - heat insert.3mf')[0]; z = zipfile.ZipFile(SRC / 'Leg - heat insert.3mf').read('3D/3dmodel.model').decode(); p = np.array(re.findall(r'<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"', z), float)
    P = {'leg': (page(np.column_stack([p[:, 1] - 375.35, p[:, 2] - 20, p[:, 0] + 90.5])), t)}; tops = {}
    shoe = lambda f: (lambda q: (q[0] - (q[0].min(0) + q[0].max(0)) / 2 + [26.79, 8.5, 0], q[1]))(read(f)[0])
    P['shoe'] = shoe('Shoe.3mf'); P['shoe-slot'] = shoe('shroud/Front shoe with slot - 3 pieces.3mf')    # as in front; the back one is turned by 180 degrees
    for k in SIZES:
        h = H[k + '-insert']; b = gzip.decompress((HEAD / (k + '-insert.bin')).read_bytes()); a, c = J['stand'][k]
        v = np.frombuffer(b, '<f4', 3 * h['points']).reshape(-1, 3).astype(float); f = np.frombuffer(b, '<u4', 3 * h['triangles'], 12 * h['points']).reshape(-1, 3).astype(int)
        W = lambda q: page(np.column_stack([q[:, 1] + c, q[:, 2] - 20, q[:, 0] + a])); P['head-' + k] = (W(v), f)
        B, U, R = (np.array(h[i]) for i in 'bur'); T = (v[f[:h['patch']]] - [0, 0, h['mid']]); X, Y, Z = T @ R, T @ U - h['top'], T @ B      # lid and camera: their frame (x, y as on the back, h from the back at 0, -28) -> arm
        d = (X[:, 1] - X[:, 0]) * (Y[:, 2] - Y[:, 0]) - (Y[:, 1] - Y[:, 0]) * (X[:, 2] - X[:, 0])
        i = (-X[:, 0] * (Y[:, 2] - Y[:, 0]) - (-28 - Y[:, 0]) * (X[:, 2] - X[:, 0])) / d; j = ((X[:, 1] - X[:, 0]) * (-28 - Y[:, 0]) + (Y[:, 1] - Y[:, 0]) * X[:, 0]) / d
        n = np.where((i >= -1e-6) & (j >= -1e-6) & (i + j <= 1 + 1e-6))[0][0]; h0 = Z[n, 0] + i[n] * (Z[n, 1] - Z[n, 0]) + j[n] * (Z[n, 2] - Z[n, 0])
        o = W((h['top'] * U + h0 * B + [0, 0, h['mid']])[None])[0]; M = np.eye(4); M[:3, :3] = np.column_stack([turn @ np.array([q[1], q[2], q[0]]) for q in (R, U, B)]); M[:3, 3] = o; tops[k] = M
    v, n, f = setup('top-pla'); m = trimesh.Trimesh(v, f, process=False); m.merge_vertices(merge_norm=True, merge_tex=True); P['lid'] = (np.array(m.vertices), np.array(m.faces))
    for k in ('black', 'glass'): P[k] = setup('top-' + k)
    v, n, f = setup('top-steel'); first = v[f].mean(1)[:, 0] < 0                                          # the two M2x6
    for k, on in (('m2-0', first), ('m2-1', ~first)): u, i = np.unique(f[on], return_inverse=True); P[k] = (v[u], n[u], i.reshape(-1, 3))
    return P, tops
def ring(name):
    J = json.loads((RING / f'{name}.json').read_text()); b = (RING / f'{name}.bin').read_bytes(); P = {}
    for k, m in J.items():
        if not isinstance(m, dict) or not m.get('vertices') or k.endswith('.line'): continue             # the clear line is made in the page
        v = np.frombuffer(b, '<f4', m['vertices'] * 3, m['pos']).reshape(-1, 3).astype(float); f = np.frombuffer(b, '<u4', m['triangles'] * 3, m['idx']).reshape(-1, 3).astype(int); o = m.get('at') or [0, 0]
        P[k] = (np.column_stack([-v[:, 0] - o[0], v[:, 1] + o[1], 181 - v[:, 2]]), f)
    return P, None
def shroud():
    v, f, _ = read('shroud/Shroud - 12 pieces.3mf')[0]; c = trimesh.Trimesh(v, f).split(only_watertight=False); c = sorted(c, key=lambda m: m.bounds[0][1]); P = {}
    for k, m in (('sheet-cable', c[0]), ('sheet', c[1])):
        p = m.vertices; q = p[abs(p[:, 0] - 128) < 60]; A = np.c_[2 * q[:, :2], np.ones(len(q))]; s = np.linalg.lstsq(A, (q[:, :2] ** 2).sum(1), rcond=None)[0]; R = np.sqrt(s[2] + s[0] ** 2 + s[1] ** 2); print(k, 'radius', R.round(2), 'middle x', s[0].round(2))
        y0 = p[abs(p[:, 0] - 128) < 8][:, 1].mean() - 356.3; P[k] = (np.column_stack([128 - p[:, 0], p[:, 1] - y0, 156.3 - p[:, 2]]), m.faces)
    return P, None
def corona():
    c = read('corona adapter/Corona adapter 2027 - full set.3mf')
    return {'corona-bottom': (c[0][0] + [-93.97, -6.8, -15.12], c[0][1]), 'corona-top': (c[1][0] + [-90.25, 21.41, -15.11], c[1][1])}, None
def mount():
    a, d, h = read('mount/Rotating mount.3mf')
    v = a[0] - [128, 0, 0]; low = v[abs(v[:, 0]) < 12][:, 1].mean() < 65; y = v[:, 1] - 45.36 if low else 84.64 - v[:, 1]; A = np.column_stack([-v[:, 0] if low else v[:, 0], y - 69.3, 5.6 - v[:, 2]])
    v = h[0] - [215, 0, 0]; side = v[(abs(abs(v[:, 0]) - 15.25) < 2.4) & (v[:, 2] > 5)][:, 1].mean() < 60; y = v[:, 1] - 41.25 if side else 78.75 - v[:, 1]; B = np.column_stack([-v[:, 0] if side else v[:, 0], y - 6.5, 5.6 - v[:, 2]]); print('mount: turned', low, side)
    return {'mount-cradle': (A, a[1]), 'mount-disc': (d[0] - [128, 150, 0], d[1]), 'mount-hook': (B, h[1])}, None
def board():                                        # wires and numbers of the board, outline of the foam ring; no light is traced for them
    J = json.loads((HEAD / 'setup.json').read_text()); raw = gzip.decompress((HEAD / 'setup.bin').read_bytes()); arr = lambda d: np.frombuffer(raw, '<' + d['type'], d['n'], d['at']); P = {}
    for k in ('wire', 'number'): d = J['mesh'][k]; n = arr(d['nor']).reshape(-1, 3).astype(float); P[k] = (arr(d['pos']).reshape(-1, 3) / 50., n / np.linalg.norm(n, axis=1)[:, None], arr(d['idx']).reshape(-1, 3).astype(int))
    return P, None
FAMILY = {'board': board, 'arm': arm, 'ring': lambda: ring('ring'), 'special': lambda: ring('special'), 'wled': lambda: ring('wled'), 'wled-special': lambda: ring('wled-special'), 'shroud': shroud, 'corona': corona, 'mount': mount}

if __name__ == '__main__':
    want = sys.argv[3:] or list(FAMILY)
    for fam in want:
        src, tops = FAMILY[fam](); todo = {k: q for k, q in src.items() if len(q) == 2}; P = {k: q for k, q in src.items() if len(q) == 3}
        with ProcessPoolExecutor(5) as pool:
            if todo:
              for k, r in zip(todo, pool.map(lighter, todo, *zip(*todo.values()), [LONG.get(fam, 12.)] * len(todo), [OFF.get(fam, OFF_)] * len(todo))): P[k] = r[:3]; print(' ', r[3])
        # what stands around a part when it is traced: everything that touches it in the finished setup
        whole = lambda k: [o for o in P if o.split('.')[0] == k.split('.')[0]]; M = tops['medium'] if tops else None
        on = lambda q, r=True: q @ M[:3, :3].T + (M[:3, 3] if r else 0)
        here = {k: (on(v), on(n, False), f) if fam == 'arm' and k in ('lid', 'black', 'm2-0', 'm2-1', 'glass') else (v, n, f) for k, (v, n, f) in P.items()}
        near = {k: whole(k) for k in P}; far = {k: [] for k in P}                                       # near: shading, far: only shade from the strip
        if fam == 'arm': top = ['lid', 'black']; near |= {k: ['leg', 'shoe'] for k in ('leg', 'shoe', 'shoe-slot')} | {k: [k] for k in ('head-low', 'head-medium', 'head-long', 'lid')} | {k: ['black', 'head-medium'] for k in ('black', 'm2-0', 'm2-1', 'glass')}; far |= {'lid': ['head-medium', 'leg'], 'head-medium': top + ['leg'], 'head-low': ['leg'], 'head-long': ['leg'], 'leg': ['head-medium', 'shoe']}
        if fam == 'board': A = {k + q: np.ones(len(P[k][0])) * (q == '|ao') for k in P for q in ('|ao', '|led')}
        else:
         with tempfile.TemporaryDirectory() as d:
            d = Path(d); np.savez(d / 'in.npz', **{f'{k}|{i}': a for k, q in here.items() for i, a in zip('pnt', q)}); (d / 'with.json').write_text(json.dumps(dict(near=near, far=far, arm=fam in ('arm', 'corona'), ring=fam in ('ring', 'special', 'wled', 'wled-special'), axis=AXIS)))
            jobs = [[] for _ in range(6)]
            for k in sorted(P, key=lambda k: -len(P[k][0])): min(jobs, key=lambda j: sum(len(P[q][0]) for q in j)).append(k)
            jobs = [j for j in jobs if j]; run = [subprocess.Popen([sys.argv[2], '-b', '--factory-startup', '-t', '1', '-P', str(HERE / 'trace.py'), '--', str(d), str(i), ','.join(q)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True) for i, q in enumerate(jobs)]; A = {}
            for i, r in enumerate(run): t = r.communicate()[0]; assert not r.returncode and (d / f'{i}.npz').exists(), t[-1500:]; A.update(np.load(d / f'{i}.npz'))
        blob = bytearray(); info = {'mesh': {}}
        if tops: info |= {'top': {k: np.round(M.T, 5).ravel().tolist() for k, M in tops.items()}, 'height': {k: round(float(P['head-' + k][0][:, 1].max()), 1) for k in SIZES}}
        def put(a, t):
            while len(blob) % 4: blob.append(0)
            a = np.ascontiguousarray(a).astype('<' + t); o = len(blob); blob.extend(a.tobytes()); return dict(at=o, n=int(a.size), type=t)
        unit = 80 if fam in ('arm', 'corona', 'mount') else 64
        for k, (v, n, f) in P.items():
            mid = np.round((v.min(0) + v.max(0)) / 2); assert np.abs(v - mid).max() * unit < 32767
            info['mesh'][k] = dict(mid=mid.tolist(), pos=put(np.round((v - mid) * unit), 'i2'), nor=put(np.round(n * 127), 'i1') if fam != 'arm' else put(np.round(n * 32767), 'i2'), ao=put(np.round(A[k + '|ao'] * 255), 'u1'), led=put(np.round(np.sqrt(np.minimum(1, A[k + '|led'] / LED)) * 255), 'u1'), idx=put(f, 'u2' if len(v) < 65536 else 'u4'))
        if (RING / f'{fam}.json').exists():                                                             # clear filament, and where a mesh of the flat and open rings lies in Ring Studio's files
            for k, m in json.loads((RING / f'{fam}.json').read_text()).items():
                if k in info['mesh']: info['mesh'][k] |= {n: m[q] for q, n in (('at', 'lies'), ('clear', 'clear')) if m.get(q)}
        info['unit'] = unit; z = gzip.compress(bytes(blob), 9, mtime=0); (OUT / f'{fam}.bin').write_bytes(z); (OUT / f'{fam}.json').write_text(json.dumps(info, separators=(',', ':')))
        print(fam, sum(len(q[2]) for q in P.values()), 'triangles,', len(z), 'bytes packed; most light', {k: round(float(A[k + '|led'].max()), 3) for k in P}, flush=True)

"""The print meshes for the project file, 1:1 from the finished print files.   python make_print.py EXPORTS_FOLDER
Heads and rings are not here: they come from ../head-studio/model and ../ring-studio/model. Writes model/print/NAME.bin (gzip) and model/print.json.
NAME.bin: points (float32 x y z, as they lie on the bed), triangles (uint32), and for the shroud one byte per triangle: 1 = no seam here."""
import gzip, json, re, sys, zipfile
from pathlib import Path
import numpy as np

SRC = Path(sys.argv[1]); OUT = Path(__file__).resolve().parent.parent / 'model'; (OUT / 'print').mkdir(exist_ok=True)
def read(f):        # [(points, triangles, no seam)] of a print file, as they lie on the bed, in the order of the plate
    z = zipfile.ZipFile(SRC / f); files = {n: z.read(n).decode() for n in z.namelist() if n.endswith('.model')}; top = files['3D/3dmodel.model']; out = []
    obj = {(n, m[1]): m[2] for n, s in files.items() for m in re.finditer(r'<object id="(\d+)"[^>]*>(.*?)</object>', s, re.S)}
    def go(n, i, M):
        s = obj[n, i]; c = re.findall(r'<component ([^>]*)>', s)
        for a in c: p = re.search(r'p:path="/([^"]+)"', a); t = np.array(re.search(r'transform="([^"]+)"', a)[1].split(), float).reshape(4, 3); yield from go(p[1] if p else n, re.search(r'objectid="(\d+)"', a)[1], (t, M))
        if not c:
            v = np.array(re.findall(r'<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"', s), float); f = np.array(re.findall(r'<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"', s), int)
            while M: t, M = M; v = v @ t[:3] + t[3]
            yield v, f, np.array([bool(re.search('paint_seam="8"', q)) for q in re.findall(r'<triangle ([^>]*)>', s)])
    for m in re.finditer(r'<item objectid="(\d+)"[^>]*transform="([^"]+)"', top): out += list(go('3D/3dmodel.model', m[1], (np.array(m[2].split(), float).reshape(4, 3), None)))
    return out
info = {}
def put(name, parts, centre=True):
    for n, (v, f, seam) in zip([name] if len(parts) == 1 else [f'{name}-{i}' for i in range(len(parts))], parts):
        lo, hi = v.min(0), v.max(0); v = v - ([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]] if centre else [0, 0, lo[2]])
        raw = np.round(v, 5).astype('<f4').tobytes() + f.astype('<u4').tobytes() + (seam.astype('u1').tobytes() if seam.any() else b'')
        (OUT / 'print' / (n + '.bin')).write_bytes(gzip.compress(raw, 9, mtime=0)); info[n] = dict(points=len(v), triangles=len(f), **({'seam': 1} if seam.any() else {}))
        print(n, len(f), 'triangles', np.ptp(v, 0).round(1), (OUT / 'print' / (n + '.bin')).stat().st_size, 'bytes')
put('leg-insert', read('Leg - heat insert.3mf')); put('leg-tapping', read('Leg - self-tapping.3mf')); put('lid', read('Lid with lens hood.3mf')); put('shoe', read('Shoe.3mf'))
put('shoe-slot', read('shroud/Front shoe with slot - 3 pieces.3mf')[:1])
c = read('corona adapter/Corona adapter 2027 - full set.3mf'); put('corona-bottom', c[:1]); put('corona-top', c[1:2])
m = read('mount/Rotating mount.3mf'); [put(n, [q]) for n, q in zip(('mount-cradle', 'mount-disc', 'mount-hook'), m)]
put('shroud', read('shroud/Shroud - 12 pieces.3mf')[:3], centre=False)
(OUT / 'print.json').write_text(json.dumps(info, separators=(',', ':')))

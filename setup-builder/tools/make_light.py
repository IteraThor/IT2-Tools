"""The light of the ring on board, foam ring and wall, for every layout: made small from the traced rooms of Ring Studio.   python make_light.py
Writes model/light.bin (gzip) and light.json. One byte per place: the square root of the brightness, 255 = top."""
import gzip, json
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent; SRC = HERE.parent.parent / 'ring-studio' / 'model'; OUT = HERE.parent / 'model'
blob, info = bytearray(), {}
for f in sorted(SRC.glob('scene-*.json')):
    J = json.loads(f.read_text()); raw = f.with_suffix('.bin').read_bytes(); name = f.stem[6:]; info[name] = {}
    for k, step in (('board', 3), ('wall', 2), ('surround', (4, 1))):
        d = J[k]; a = (np.frombuffer(raw, '<u2', d['led']['n'], d['led']['at']) / 65535.) ** 2 * 4; a = a.reshape(d['h'], d['w'], 3) @ [.3, .5, .2]; sx, sy = step if isinstance(step, tuple) else (step, step)
        if k == 'wall': y, x = np.mgrid[0:d['h'], 0:d['w']]; keep = (abs(x / (d['w'] - 1) - .5) * 3200 < 800) & (abs(y / (d['h'] - 1) - .5) * 2400 < 800); a = a[keep.any(1)][:, keep.any(0)]; sx = sy = 1
        b = a[::sy, ::sx] if k != 'surround' else a.reshape(d['h'], -1, sx).mean(2); top = float(b.max()); u = np.round(np.sqrt(np.clip(b / top, 0, 1)) * 255).astype('u1')
        info[name][k] = dict(at=len(blob), w=u.shape[1], h=u.shape[0], top=round(top, 4)); blob.extend(u.tobytes())
z = gzip.compress(bytes(blob), 9, mtime=0); (OUT / 'light.bin').write_bytes(z); (OUT / 'light.json').write_text(json.dumps(info, separators=(',', ':'))); print(len(info), 'rooms', len(z), 'bytes', info['3'])

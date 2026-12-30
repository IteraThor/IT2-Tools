"""Packs the traced light and the scene for the page.  python pack.py BAKE_FOLDER 3|4   (arms; after bake.py room and led)
model/scene-3.bin: numbers, scene-3.json: where they are. Light is stored as sqrt(value / 4) in 16 bit."""
import sys,json,numpy as np
from pathlib import Path
from PIL import Image
from scipy.ndimage import gaussian_filter
B=Path(sys.argv[1]); N=sys.argv[2]; OUT=Path(__file__).resolve().parents[1]/'model'; R,L=(np.load(B/('bake_%s_%s.npz'%(w,N))) for w in('room','led')); mats=json.load(open(B/('mats_%s.json'%N))); blob=bytearray(); J={}
def put(a,t):
    while len(blob)%4: blob.append(0)
    a=np.ascontiguousarray(a).astype(t); o=len(blob); blob.extend(a.tobytes()); return dict(at=o,n=int(a.size),type=t[1:])
enc=lambda v,bits:np.round(np.sqrt(np.clip(v,0,4)/4)*(2**bits-1))
def grid(n,w,h,step,s):
    out={}
    for k,d in(('room',R),('led',L)):
        a=d['l|'+n].reshape(h,w,3).astype(float)
        if n=='board': # outside the round board there is nothing: fill with the edge
            y,x=np.mgrid[0:h,0:w]; m=np.hypot(x-(w-1)/2,y-(h-1)/2)<(w-1)/2*.985; f=gaussian_filter(m.astype(float),4)+1e-6; a=np.where(m[...,None],a,np.stack([gaussian_filter(a[...,c]*m,4)/f for c in range(3)],-1))
        g=lambda q:np.stack([gaussian_filter(a[...,c],q,mode='nearest') for c in range(3)],-1)
        if n=='wall': # far from the ring the light is weak and grainy, and has no sharp shadows: smooth it more there
            y,x=np.mgrid[0:h,0:w]; t=np.clip((np.hypot((x-(w-1)/2)*3200/(w-1),(y-(h-1)/2)*2400/(h-1))-430)/330,0,1)[...,None]; t=t*t*(3-2*t); a=g(s)*(1-t)+g(8 if k=='led' else 3)*t
        else: a=g(s)
        a=a[::step,::step]; out[k]=put(enc(a,16),'<u2')
    J[n]=dict(w=a.shape[1],h=a.shape[0],**out)
grid('wall',385,289,2,1.2); grid('board',385,385,2,1.0)
o={}; P=R['SP']; t=np.gradient(P,axis=0); t/=np.linalg.norm(t,axis=1)[:,None]
for k,d in(('room',R),('led',L)):
    a=d['l|surround'].reshape(len(P),-1,3).astype(float); a=np.stack([gaussian_filter(a[...,c],(0.6,1.5),mode=('nearest','wrap')) for c in range(3)],-1); o[k]=put(enc(a,16),'<u2')
J['surround']=dict(w=a.shape[1],h=a.shape[0],profile=np.column_stack([P,-t[:,1],t[:,0]]).round(4).tolist(),**o)  # r, z, normal r, normal z
o={}
for k,d in(('room',R),('led',L)):
    a=d['l|ring'].reshape(-1,768,3).astype(float); print(k,'ring noise along the ring %.4f'%np.abs(np.diff(a[20].mean(1),2)).mean()); a=np.stack([gaussian_filter(a[...,c],(0.0,1.6),mode=('nearest','wrap')) for c in range(3)],-1); o[k]=put(enc(a,16),'<u2')
J['ring']=dict(w=768,h=a.shape[0],**o)
kind={'leg':'pla','lid':'pla','shoe':'black','black':'black','glass':'glass','steel':'steel'}; G={}
def add(m,v,n,i,r,l,h):  # h: hour of the arm, 0 = no arm
    g=G.setdefault(m,[[],[],[],[],[],0,[]]); g[6].append(np.full(len(v),round(2*h))); g[0].append(v); g[1].append(n); g[2].append(i+g[5]); g[3].append(r); g[4].append(l); g[5]+=len(v)
for k in R.files:
    if k.startswith('g|') and k.endswith('|v'):
        n=k[2:-2]; add(kind[mats[n]] if n in mats else 'pla' if n.startswith('base') else 'black',R[k],R['g|%s|n'%n],R['g|%s|i'%n],R['l|'+n],L['l|'+n],float(n[3:].split('_')[0]) if n in mats else 0)
J['mesh']={}
for m,(v,n,i,r,l,c,h) in G.items():
    v=np.vstack(v); J['mesh'][m]=dict(count=c,pos=put(np.round(v*50),'<i2'),nor=put(np.round(np.vstack(n)*127),'<i1'),idx=put(np.vstack(i),'<u4'),room=put(enc(np.vstack(r),8),'<u1'),led=put(enc(np.vstack(l),8),'<u1'),arm=put(np.concatenate(h),'<u1')); print(m,c,sum(len(q) for q in i),'max mm',abs(v).max().round(1))
J['mesh']['wire']=dict(count=len(R['Wv']),pos=put(np.round(R['Wv']*50),'<i2'),nor=put(np.round(R['Wn']*127),'<i1'),idx=put(R['Wi'],'<u4'))
(OUT/('scene-%s.bin'%N)).write_bytes(bytes(blob)); (OUT/('scene-%s.json'%N)).write_text(json.dumps(J,separators=(',',':'))); Image.open(B/'board.png').save(OUT/'board.webp',quality=88); print(len(blob),'bytes, board',(OUT/'board.webp').stat().st_size)

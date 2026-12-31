"""Packs the traced light and the scene for the page.  python pack.py BAKE_FOLDER LAYOUT   (3, 3-flipped, 3-bottom, 3-top, 4 and those of the other rings; after bake.py room and led)
model/scene-LAYOUT.bin: numbers, scene-LAYOUT.json: where they are. Light is stored as sqrt(value / 4) in 16 bit."""
import sys,json,numpy as np
from pathlib import Path
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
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
    a=d['l|ring'].reshape(-1,768,3).astype(float); print(k,'ring noise along the ring %.4f'%np.abs(np.diff(a[20].mean(1),2)).mean()); a=np.stack([gaussian_filter(a[...,c],(0.0,1.6),mode=('nearest','nearest' if N.endswith(('-open','-wide','-below','-widebelow')) else 'wrap')) for c in range(3)],-1); o[k]=put(enc(a,16),'<u2')
J['ring']=dict(w=768,h=a.shape[0],**o)
def even(v,n,ls,s=3.0): # light on a part without grain: each point takes the mean of its surroundings (s mm) that face the same way, so edges stay edges
    t=cKDTree(v); d,q=t.query(v,k=min(64,len(v)),workers=-1); w=np.exp(-d*d/(2*s*s))*np.clip((n[:,None]*n[q]).sum(-1),0,1)**12
    w=w*((ls[0]+ls[1]).sum(1)>1e-4)[q]   # points inside another part are black: they take the light next to them
    z=w.sum(1); return [np.where((z>1e-6)[:,None],(w[...,None]*l[q]).sum(1)/np.maximum(z,1e-9)[:,None],l) for l in ls]
kind={'leg':'pla','lid':'pla','shoe':'black','black':'black','glass':'glass','steel':'steel'}; G={}
def add(m,v,n,i,r,l,h):  # h: hour of the arm, 0 = no arm
    g=G.setdefault(m,[[],[],[],[],[],0,[]]); g[6].append(np.full(len(v),round(2*h))); g[0].append(v); g[1].append(n); g[2].append(i+g[5]); g[3].append(r); g[4].append(l); g[5]+=len(v)
for k in R.files:
    if k.startswith('g|') and k.endswith('|v'):
        n=k[2:-2]; r,l=even(R[k],R['g|%s|n'%n],(R['l|'+n].astype(float),L['l|'+n].astype(float))); add(kind[mats[n]] if n in mats else 'pla' if n.startswith('base') else 'black',R[k],R['g|%s|n'%n],R['g|%s|i'%n],r,l,float(n[3:].split('_')[0]) if n in mats else 0)
J['mesh']={}
# all arms have the same shape: it is stored once (after the parts that belong to no arm), the page turns it to the other hours; light is stored for every point
for m,(v,n,i,r,l,c,h) in G.items():
    v,n,i,h=np.vstack(v),np.vstack(n),np.vstack(i),np.concatenate(h); hs=sorted(set(h.tolist())-{0}); fix=int((h==0).sum()); one=int((h==hs[0]).sum()); assert c==fix+one*len(hs) and (h==np.r_[np.zeros(fix),np.repeat(hs,one)]).all(); k=fix+one; t=i[i.max(1)<k]
    a=np.radians(15*(hs[-1]-hs[0])); w=v[fix:k]; assert np.abs(np.column_stack([w[:,0]*np.cos(a)+w[:,1]*np.sin(a),w[:,1]*np.cos(a)-w[:,0]*np.sin(a),w[:,2]])-v[-one:]).max()<.01
    J['mesh'][m]=dict(count=c,fixed=fix,hours=hs,pos=put(np.round(v[:k]*50),'<i2'),nor=put(np.round(n[:k]*127),'<i1'),idx=put(t,'<u4'),room=put(enc(np.vstack(r),16),'<u2'),led=put(enc(np.vstack(l),16),'<u2')); print(m,c,len(i),'max mm',abs(v).max().round(1))
J['mesh']['wire']=dict(count=len(R['Wv']),pos=put(np.round(R['Wv']*50),'<i2'),nor=put(np.round(R['Wn']*127),'<i1'),idx=put(R['Wi'],'<u4'))
J['mesh']['number']=dict(count=len(R['Nv']),pos=put(np.round(R['Nv']*50),'<i2'),nor=put(np.round(R['Nn']*127),'<i1'),idx=put(R['Ni'],'<u4'))
(OUT/('scene-%s.bin'%N)).write_bytes(bytes(blob)); (OUT/('scene-%s.json'%N)).write_text(json.dumps(J,separators=(',',':'))); Image.open(B/'board.png').save(OUT/'board.webp',quality=88); print(len(blob),'bytes, board',(OUT/'board.webp').stat().st_size)

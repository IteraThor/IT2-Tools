"""Where the parts end on the front, by v (mm across the front). python seam.py"""
import json,numpy as np
from pathlib import Path
M=Path(__file__).resolve().parents[1]/'model'; m=json.load(open(M/'ring.json')); b=(M/'ring.bin').read_bytes(); R0=353.725
for n in('plain','leg'):
    q=m[n]; P=np.frombuffer(b,'<f4',q['vertices']*3,q['pos']).reshape(-1,3).astype(float); F=np.frombuffer(b,'<u4',q['triangles']*3,q['idx']).reshape(-1,3)
    r=np.hypot(P[:,0],P[:,1]); z=P[:,2]; u=np.arctan2(-P[:,0],P[:,1])*R0; inn=r<R0; dx=np.where(inn,355.35-r,r-352.1); a=np.arctan2(9.9-z,dx); v=np.where(z<.004,10.9956+r-345.45,np.where(inn,14*a,38.5412-14*a))
    on=((z<.004)&(r>345.43)&(r<362.02))|((z>=.004)&(z<9.904)&(abs(np.hypot(dx,9.9-z)-14)<.04)); T=on[F].all(1); print(n,'front triangles',T.sum(),'of',len(F)); A=.5*np.linalg.norm(np.cross(P[F[T,1]]-P[F[T,0]],P[F[T,2]]-P[F[T,0]]),axis=1); print('  area',A.sum().round(1),'expected',round(38.5412*2*np.pi*R0/12,1))
    t=F[T]; E=np.sort(np.vstack([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1); k,c=np.unique(E,axis=0,return_counts=True); B=k[c==1]   # outline of the front
    for side in(-1,1):
        s=B[(np.sign(u[B[:,0]])==side)&(abs(u[B]).min(1)>80)&(abs(v[B[:,0]]-v[B[:,1]])+abs(u[B[:,0]]-u[B[:,1]])>.02)]; pts=sorted({(round(v[i],2),round(u[i]-side*92.604,2)) for i in s.ravel()}); print('  end',side,'(v, mm beyond 15 deg):',pts[::max(1,len(pts)//16)])

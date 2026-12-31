"""Helpers for the meshes of the page, used by make_special.py and make_wled.py."""
import numpy as np
TOL=.02
def thin(v,f):
    """collapses edges shorter than TOL; no point ends up more than TOL from where it was, no face turns over, the mesh stays closed"""
    F=[list(t) for t in f.tolist()]; at=[set() for _ in v]
    for i,t in enumerate(F):
        for a in t: at[a].add(i)
    P=v.tolist(); far=[0.]*len(P); lvl=np.where(v[:,2]<.004,1,np.where(v[:,2]>27.446,2,0)).tolist()
    def nor(a,b,c):
        ux,uy,uz=b[0]-a[0],b[1]-a[1],b[2]-a[2]; wx,wy,wz=c[0]-a[0],c[1]-a[1],c[2]-a[2]; return uy*wz-uz*wy,uz*wx-ux*wz,ux*wy-uy*wx
    def go(a,b):             # b goes into a
        if lvl[b] and lvl[b]!=lvl[a]: return False
        d=sum((x-y)**2 for x,y in zip(P[a],P[b]))**.5+far[b]
        if d>TOL: return False
        A={x for i in at[a] for x in F[i]}-{a,b}; B={x for i in at[b] for x in F[i]}-{a,b}; both=at[a]&at[b]
        if len(both)!=2 or A&B!={x for i in both for x in F[i]}-{a,b}: return False
        for i in at[b]-both:
            t=[P[x] for x in F[i]]; n=nor(*t); u=nor(*[P[a] if x==b else P[x] for x in F[i]]); ln=sum(x*x for x in n)**.5; lu=sum(x*x for x in u)**.5
            if lu<1e-9 or (ln>2e-3 and sum(x*y for x,y in zip(n,u))<.9*ln*lu): return False
        for i in both:
            for x in F[i]: at[x].discard(i)
            F[i]=None
        for i in at[b]: F[i][F[i].index(b)]=a; at[a].add(i)
        at[b]=set(); far[a]=max(far[a],d); return True
    todo=True; k=0
    while todo and k<12:
        k+=1; todo=False
        for i in range(len(F)):
            if F[i] is None: continue
            t=F[i]; e=sorted((sum((x-y)**2 for x,y in zip(P[t[j]],P[t[j-1]])),t[j],t[j-1]) for j in range(3))[0]
            if e[0]<TOL*TOL and (go(e[1],e[2]) or go(e[2],e[1])): todo=True
    f=np.array([t for t in F if t]); u,i=np.unique(f,return_inverse=True); return v[u],i.reshape(-1,3)
def closed(f):
    e=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); k=e[:,0]*(1<<32)+e[:,1]; r=e[:,1]*(1<<32)+e[:,0]; return len(np.unique(k))==len(k) and np.isin(k,r).all()
vol=lambda v,f:np.einsum('ij,ij->i',v[f[:,0]],np.cross(v[f[:,1]],v[f[:,2]])).sum()/6000

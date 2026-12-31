"""The special parts of the flat and open rings for the web page: writes model/special.bin + special.json (run make_ring.py first).
Same directions as there: front face at z = 0 facing down, ring axis at x = y = 0, clockwise (seen from the front) is -x.
Flat tops and end pieces: 12 o'clock is at +y (end pieces as on the ring for 3 cameras). Leg ends: middle of the part at +y.
"middle" of a normal part is half way between its two ends; the place it is made for lies "beside" degrees next to that. On a
round ring that does not matter, a flat top would stand crooked. It is measured here and written into special.json.
"at": what to add to x and y to get there; the points themselves are stored near x = 0, y = 350, where the normal parts are.
python make_special.py "FOLDER WITH THE PRINT FILES" """
import re,sys,json,zipfile,numpy as np
from pathlib import Path
from scipy.spatial import cKDTree
SRC=Path(sys.argv[1]); OUT=Path(__file__).resolve().parents[1]/'model'; TOL=.02
# file, name there, name here, end that joins the ring (degrees clockwise), turn on the print bed or None, height of the flat outside
LIST=[('Flat top, 3 cameras - left and right','Flat top, 3 cameras, right','flat3r',45,-45,269.1),('Flat top, 3 cameras - left and right','Flat top, 3 cameras, left','flat3l',-45,-45,269.1),
      ('Flat top, 4 cameras - left and right','Flat top, 4 cameras, right','flat4r',30,0,323.5),('Flat top, 4 cameras - left and right','Flat top, 4 cameras, left','flat4l',-30,0,323.5),
      ('End pieces for the open ring','End piece, pocket','endr',45,0,None),('End pieces for the open ring','End piece, tongue','endl',-45,0,None),
      ('Leg ends for the extra wide open ring','Leg end, right','wider',15,None,None),('Leg ends for the extra wide open ring','Leg end, left','widel',-15,None,None)]
rot=lambda p,a:np.column_stack([p[:,0]*np.cos(a)-p[:,1]*np.sin(a),p[:,0]*np.sin(a)+p[:,1]*np.cos(a),p[:,2:]])
def read(f,n):
    x=zipfile.ZipFile(SRC/(f+'.3mf')).read('3D/3dmodel.model').decode(); m=re.search(r'<object id="\d+" type="model" name="%s">(<mesh>.*?</mesh>)'%re.escape(n),x,re.S)[1]
    return np.array(re.findall(r'<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"',m),float),np.array(re.findall(r'<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"',m),int)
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
R=json.loads((OUT/'ring.json').read_text()); ring=(OUT/'ring.bin').read_bytes(); J={}; blob=b''
get=lambda m:np.frombuffer(ring,'<f4',3*m['vertices'],m['pos']).reshape(-1,3).astype(float)
plain=get(R['plain'])
beside=None
for f,n,name,end,ang,top in sorted(LIST,key=lambda l:l[2]!='endr'):
    v,t=read(f,n); v[:,2]-=v[:,2].min(); side=np.sign(end); V0=vol(v,t); n0=len(t); v,t=thin(v,t)
    # the same end of a normal part, where it has to be. On the bed clockwise is towards -x
    ref=rot(plain,np.radians(end-side*15+(beside or 0 if ang is not None else 0))); d=np.degrees(np.arctan2(-ref[:,0],ref[:,1])); ref=ref[abs(d-end-(beside or 0 if ang is not None else 0))<1.6]
    def fit(p,turn,free):    # move (and turn) until the corners of the joint lie on those of the normal part
        for i in range(80):
            e,q=cKDTree(p).query(ref); ok=e<=max(np.quantile(e,.6 if i<20 else .35),1e-6); a,b=p[q[ok],:2],ref[ok,:2]; ca,cb=a.mean(0),b.mean(0); H=(a-ca).T@(b-cb)
            w=np.arctan2(H[0,1]-H[1,0],H[0,0]+H[1,1]) if turn else 0; p=rot(p-np.r_[ca,0],w)+np.r_[ca+(cb-ca)*free,0]
        return p,np.quantile(cKDTree(p).query(ref)[0],[.25,.5,.6]),len(ref)
    def near(P,*o):          # from many starts: the best one
        c=[np.quantile(cKDTree(q).query(ref)[0],.5) for q in P]; return min((fit(P[i],*o) for i in np.argsort(c)[:6]),key=lambda m:m[1][1])
    if ang is not None:      # the turn is known
        p=rot(v,-np.radians(ang)); lo,hi=p[:,:2].min(0),p[:,:2].max(0); g,h=ref[:,:2].min(0),ref[:,:2].max(0)   # the end of the joint is its outermost point
        if beside is None: # how far does it have to turn to fit exactly?
            q=p.copy()
        p+=[g[0]-lo[0] if side>0 else h[0]-hi[0],0,0]; p[:,1]+=(top or 262)-p[:,1].max(); p=p[:]; best=near([p+[x,y,0] for x in np.arange(-6,6.1,.6) for y in np.arange(-8,8.1,.6)],False,1)
        if beside is None: # it does not fit without a turn: that turn is what we look for
            m=fit(best[0],True,1); a,b=q[0]-q[len(q)//2],m[0][0]-m[0][len(q)//2]; w=np.degrees(np.arctan2(b[1],b[0])-np.arctan2(a[1],a[0])); beside=-((w+180)%360-180); print('turned by %.4f degrees, fits within %.4f mm'%(beside,m[1][1])); best=(rot(m[0],np.radians(beside)),*m[1:])
    else:                    # the outer wall lies on a circle: that gives the axis
        N=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); L=np.linalg.norm(N,axis=1); w=(abs(N[:,2])<1e-3*L)&(L>4); o=(v[t][:,:,:2].mean(1)-N[:,:2]/np.maximum(L,1e-9)[:,None]*366.1)[w]; k=max(range(len(o)),key=lambda i:L[w][np.hypot(*(o-o[i]).T)<1.5].sum()); c=np.median(o[np.hypot(*(o-o[k]).T)<1.5],axis=0)
        p=v-np.r_[c,0]; m=p[:,:2].mean(0); p=rot(p,np.pi/2-np.arctan2(m[1],m[0])); r=np.hypot(p[:,0],p[:,1]); d=np.degrees(np.arctan2(-p[:,0],p[:,1]))[abs(r-366.1)<.5]; p=rot(p,np.radians(end-(d.max() if side>0 else d.min()))); best=near([rot(p,np.radians(x)) for x in np.arange(-1.6,1.61,.08)],True,1)
    p,e,m=best; p=p.astype('<f4'); r=np.hypot(p[:,0],p[:,1]); th=np.degrees(np.arctan2(-p[:,0],p[:,1]))
    print('%-7s %6d -> %5d triangles, closed %s, volume %.3f -> %.3f cm3, joint off by %s mm (%d points), angle %.2f..%.2f, highest %.3f, outer wall %.3f'%(name,n0,len(t),closed(t),V0,vol(v,t),np.round(e,4),m,th.min(),th.max(),p[:,1].max(),r[(abs(th-end)<2)&(side*(end-th)>.3)].max()))
    at=[0.,0.] if name[:4]=='wide' else [round(float(p[:,0].min()+p[:,0].max())/2,3),round(float(p[:,1].max())-366.1,3)]; p[:,:2]-=np.array(at,'f4')
    J[name]=dict(at=at,vertices=len(p),triangles=len(t),pos=len(blob)); blob+=p.tobytes(); J[name]['idx']=len(blob); blob+=t.astype('<u4').tobytes()
J['beside']=round(float(beside),4)
(OUT/'special.bin').write_bytes(blob); (OUT/'special.json').write_text(json.dumps(J)); print(len(blob),'bytes')

"""The parts of the round WLED ring for the web page: writes model/wled.bin + wled.json, from the print files of the ring.
All parts lie like the normal ones (make_ring.py): front face at z = 0 facing down, ring axis at x = y = 0, clockwise (seen from
the front) is -x. Front halves: middle between their two seams at +y; the place they are made for lies 7.5 degrees back from
there. Back halves: their own middle at +y, wall side up at z = 27.45.
The clear line of the front is not in the file: it is the same profile all the way round, js/wled.js makes it in any length. This
script only checks that against the real one.
python make_wled.py "../../../exports/wled ring" """
import re,sys,json,zipfile,numpy as np
from pathlib import Path
sys.dont_write_bytecode=True; from meshes import thin,closed,vol
SRC=Path(sys.argv[1]); OUT=Path(__file__).resolve().parents[1]/'model'
def read(f):
    x=zipfile.ZipFile(SRC/f).read('3D/3dmodel.model').decode()
    return [(m[1],np.array(re.findall(r'<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"',m[2]),float),np.array(re.findall(r'<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"',m[2]),int)) for m in re.finditer(r'<object id="\d+" type="model" name="([^"]*)">(<mesh>.*?</mesh>)',x,re.S)]
def weld(v,t):         # the print files hold the points of an edge once for each face
    u,i=np.unique(np.round(v,5),axis=0,return_inverse=True); t=i.reshape(-1)[t]; return u,t[(t[:,0]!=t[:,1])&(t[:,1]!=t[:,2])&(t[:,2]!=t[:,0])]
def axis(p,radii):       # circles of known radius around one point
    c=p.mean(0); u=np.linalg.svd(p-c)[2][1]; best=None
    for q in(1,-1):
        o=c+q*u*360
        for _ in range(80): d=p-o; r=np.hypot(*d.T); R=radii[np.argmin(abs(r[:,None]-radii),1)]; o=o-np.linalg.lstsq(-d/r[:,None],r-R,rcond=None)[0]
        d=p-o; e=np.abs(np.hypot(*d.T)[:,None]-radii).min(1).max()
        if best is None or e<best[0]: best=(e,o)
    return best
J={}; blob=b''
def put(n,v,t,**more):
    global blob
    v,t=weld(v,t); assert closed(t),n; V0=vol(v,t); n0=len(t); v,t=thin(v,t); assert closed(t),n; assert abs(vol(v,t)-V0)<.004,(n,V0,vol(v,t)); v=v.astype('<f4')
    J[n]=dict(vertices=len(v),triangles=len(t),pos=len(blob),**more); blob+=v.tobytes(); J[n]['idx']=len(blob); blob+=t.astype('<u4').tobytes()
    r=np.hypot(v[:,0],v[:,1]); a=np.degrees(np.arctan2(-v[:,0],v[:,1])); print('%-12s %6d -> %5d triangles, %.3f cm3, r %.2f..%.2f, z %.2f..%.2f, angle %.2f..%.2f'%(n,n0,len(t),V0,r.min(),r.max(),v[:,2].min(),v[:,2].max(),a.min(),a.max()))
F=read('WLED ring 1b - first 2 front halves (two filaments).3mf'); start=[i for i,q in enumerate(F) if q[0]=='Front half']; assert len(start)==2
for name,P in(('wleg',F[start[0]:start[1]]),('wplain',F[start[1]:])):
    line=[q for q in P if q[0]=='Clear line, front'][0]; low=line[1][abs(line[1][:,2])<4e-3][:,:2]; e,o=axis(low,np.array([358.6,361.6])); assert e<1e-3,e; n=0
    a=np.degrees(np.arctan2(-(low-o)[:,0],(low-o)[:,1])); print(name,'axis within %.5f mm, line from %.4f to %.4f degrees, %.4f cm3'%(e,a.min(),a.max(),vol(line[1],line[2])))
    assert abs(a.min()+a.max())<1e-3 and abs(vol(line[1],line[2])-1.278)<.002
    for q,v,t in P:
        if q=='Clear line, front': continue
        v=v-np.r_[o,0]
        if q=='Front half': put(name+'.front',v,t)
        else: put('%s.%d'%(name,n),v,t,**({'clear':1} if q.startswith('Clear') else {})); n+=1
B={n:(v,t) for n,v,t in read('WLED ring 1a - first 2 back halves (one filament).3mf')}
for name,q in(('bleg','Back half, leg'),('bplain','Back half')):
    v,t=B[q]; N=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); L=np.linalg.norm(N,axis=1); w=(abs(N[:,2])<1e-3*L)&(L>4); N=N[:,:2]/np.maximum(L,1e-9)[:,None]
    o=(v[t][:,:,:2].mean(1)-N*366.1)[w]; k=max(range(len(o)),key=lambda i:L[w][np.hypot(*(o-o[i]).T)<.3].sum()); s=np.hypot(*(o-o[k]).T)<.3; p=v[np.unique(t[np.where(w)[0][s]])][:,:2]; e,o=axis(p[abs(np.hypot(*(p-o[k]).T)-366.1)<.1],np.array([366.1])); assert e<.002,e
    w=v-np.r_[o,0]; print(name,'axis within %.5f mm'%e); v=np.column_stack([w[:,0],-w[:,1],27.45-w[:,2]]); assert v[:,1].mean()>300; put(name,v,t)
(OUT/'wled.bin').write_bytes(blob); (OUT/'wled.json').write_text(json.dumps(J)); print(len(blob),'bytes')

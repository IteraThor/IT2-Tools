"""Ring parts for the web page: reads the print file of the complete ring, writes model/ring.bin + ring.json.
Meshes stay exactly as in the print file, only moved: ring axis at x = y = 0, middle of the part at +y, front face at z = 0 facing down.
python make_ring.py "../../../exports/light ring/Light Ring 2027 - complete ring, 3 cameras.3mf" """
import re,sys,json,zipfile,numpy as np
from pathlib import Path
R=366.1; OUT=Path(__file__).resolve().parents[1]/'model'
x=zipfile.ZipFile(sys.argv[1]).read('3D/3dmodel.model').decode(); parts={}; blob=b''
for n,m in re.findall(r'<object id="\d+" type="model" name="([^"]*)">(<mesh>.*?</mesh>)',x,re.S):
    if n in parts: continue
    v=np.array(re.findall(r'<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"',m),float); f=np.array(re.findall(r'<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"',m),int)
    a=v[f]; nn=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]); L=np.linalg.norm(nn,axis=1); nn/=np.maximum(L,1e-12)[:,None]; w=(abs(nn[:,2])<1e-3)&(L>10); c=a[w].mean(1)[:,:2]; q=nn[w][:,:2]; ar=L[w]
    # axis: where the normals of the outer wall meet, 366 mm behind it
    o=c-q*R; k=max(range(len(o)),key=lambda i:ar[np.hypot(*(o-o[i]).T)<.3].sum()); s=np.hypot(*(o-o[k]).T)<.3; o=(o[s]*ar[s][:,None]).sum(0)/ar[s].sum()
    p=v[np.unique(f[np.where(w)[0][s]])][:,:2]
    for _ in range(20):   # circle through the wall points
        d=p-o; r=np.hypot(*d.T); J=np.column_stack([-d/r[:,None],-np.ones(len(r))]); o=o-np.linalg.lstsq(J,r-r.mean(),rcond=None)[0][:2]
    d=v[:,:2]-o; r=np.hypot(*d.T); th=np.arctan2(d[:,1],d[:,0]); e=th[abs(r-R)<.02]; mid=(e.min()+e.max())/2; t=np.pi/2-mid
    P=np.column_stack([d[:,0]*np.cos(t)-d[:,1]*np.sin(t),d[:,0]*np.sin(t)+d[:,1]*np.cos(t),v[:,2]-v[:,2].min()]).astype('<f4')
    th=np.degrees(np.arctan2(-P[:,0],P[:,1])); r=np.hypot(P[:,0],P[:,1])
    print(n,len(P),len(f),'r %.3f..%.3f'%(r.min(),r.max()),'angle %.3f..%.3f, outer wall %.3f..%.3f'%(th.min(),th.max(),th[abs(r-R)<.02].min(),th[abs(r-R)<.02].max()))
    parts[n]=dict(vertices=len(P),triangles=len(f),pos=len(blob)); blob+=P.tobytes(); parts[n]['idx']=len(blob); blob+=f.astype('<u4').tobytes()
(OUT/'ring.bin').write_bytes(blob); (OUT/'ring.json').write_text(json.dumps(dict(leg=parts['Leg segment'],plain=parts['Segment'])))
print(len(blob),'bytes')

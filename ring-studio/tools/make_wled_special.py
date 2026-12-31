"""The special parts of the flat and open WLED rings for the web page: writes model/wled-special.bin + wled-special.json (run
make_wled.py first), from their print files. Same directions as there: front face at z = 0 facing down, clockwise (seen from the
front) is -x. 12 o'clock is at +y (end pieces as on the ring for 3 cameras); leg ends: the arm is at +y.
The parts lie turned on their plates: POSE = degrees to turn and mm to move them back into the ring. Found once by laying the
points on those of the Fusion parts (all within 0.0002 mm); new print files need new ones, the checks below say so.
"at": what to add to x and y to get there; the points themselves are stored near x = 0, y = 350, where the normal parts are.
Front halves come in pieces: NAME.front (with the front face), NAME.line (the clear line, only for the picture, js/wled.js makes
the one for printing), NAME.0 ... the others. On the end pieces and leg ends the round end joins front, outer wall and edge.
python make_wled_special.py "../../../exports/wled ring" """
import re,sys,json,zipfile,numpy as np,concurrent.futures as cf
from pathlib import Path
sys.dont_write_bytecode=True; sys.path.insert(0,str(Path(__file__).resolve().parent)); from meshes import thin,closed,vol
OUT=Path(__file__).resolve().parents[1]/'model'; F3='Flat top, 3 cameras, '; F4='Flat top, 4 cameras, '
FILES={'flat3':'WLED flat top, 3 cameras','flat4':'WLED flat top, 4 cameras','end':'WLED open','wide':'WLED open extra wide'}
# name here, file, name there, place of the normal part whose end it has (degrees clockwise), which end: 1 = the clockwise one,
# degrees to turn it on, height of the flat outside. The front halves lie 7.5 degrees further round than the back halves
LIST=[('wflat3r','flat3',F3+'front right',37.5,1,0,269.1),('wflat3m','flat3',F3+'front middle',None,0,0,269.1),('wflat3l','flat3',F3+'front left',-52.5,-1,0,269.1),
      ('wflat4r','flat4',F4+'front right',22.5,1,0,323.5),('wflat4l','flat4',F4+'front left',-37.5,-1,0,323.5),
      ('wendr','end','End piece, right, front',37.5,1,0,None),('wendl','end','End piece, left, front',-52.5,-1,0,None),
      ('wwider','wide','Leg end, right, front',67.5,1,-60,None),('wwidel','wide','Leg end, left, front',-52.5,-1,60,None),
      ('bflat3r','flat3',F3+'back right',30,1,0,269.1),('bflat3l','flat3',F3+'back left',-30,-1,0,269.1),('bflat4r','flat4',F4+'back right',15,1,0,323.5),('bflat4l','flat4',F4+'back left',-15,-1,0,323.5),
      ('bendr','end','End piece, right, back',30,1,0,None),('bendl','end','End piece, left, back',-30,-1,0,None),('bwider','wide','Leg end, right, back',60,1,-60,None),('bwidel','wide','Leg end, left, back',-60,-1,60,None)]
POSE={'wflat3r':(292.305850,-189.19779,238.47019),'wflat3m':(280.584091,6.00872,256.71872),'wflat3l':(85.041136,219.10498,198.94444),
      'wflat4r':(323.953510,-87.90363,297.17079),'wflat4l':(311.628872,167.70652,264.86308),'wendr':(268.175145,-261.37019,237.82189),
      'wendl':(311.628872,285.26866,198.29613),'wwider':(311.628872,-323.40598,125.14878),'wwidel':(268.175150,311.03185,167.24087),
      'bflat3r':(228.371127,-128.56031,257.81295),'bflat3l':(38.033512,128.83596,259.97738),'bflat4r':(228.371129,-91.16486,313.41231),
      'bflat4l':(54.573472,90.98522,315.26228),'bendr':(228.371127,-246.91004,257.14788),'bendl':(271.824839,245.01032,257.14788),
      'bwider':(228.371127,-319.21152,146.64503),'bwidel':(271.824853,318.23807,148.54036)}
rot=lambda p,a:np.column_stack([p[:,0]*np.cos(a)-p[:,1]*np.sin(a),p[:,0]*np.sin(a)+p[:,1]*np.cos(a),p[:,2:]])
ang=lambda p:np.degrees(np.arctan2(-p[:,0],p[:,1]))
def weld(v,t):
    u,i=np.unique(np.round(v,5),axis=0,return_inverse=True); t=i.reshape(-1)[t]; return u,t[(t[:,0]!=t[:,1])&(t[:,1]!=t[:,2])&(t[:,2]!=t[:,0])]
def read(f,n): # the solids of one object
    x=zipfile.ZipFile(f).read('3D/3dmodel.model').decode(); ids=re.findall(r'objectid="(\d+)"',re.search(r'name="%s"><components>(.*?)</components>'%re.escape(n),x,re.S)[1]); o=[]
    for i in ids:
        m=re.search(r'<object id="%s" type="model" name="([^"]*)">(<mesh>.*?</mesh>)'%i,x,re.S); o.append([re.sub(r' \(\d+\)$','',m[1]),*weld(np.array(re.findall(r'<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"',m[2]),float),np.array(re.findall(r'<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"',m[2]),int))])
    return o
def job(a):
    src,(name,fkey,there,mid,end,on,top)=a; back=name[0]=='b'; S=read(src/(FILES[fkey]+(' - back halves (one filament).3mf' if back else ' - front halves (two filaments).3mf')),there); V0=[vol(v,t) for _,v,t in S]
    if back: S=[(n,np.column_stack([v[:,0],-v[:,1],27.45-v[:,2]]),t) for n,v,t in S]
    say=''
    g,x,y=POSE[name]; S=[(n,rot(v,np.radians(g))+[x,y,0],t) for n,v,t in S]; P=np.vstack([v for _,v,_ in S]); assert np.hypot(P[:,0],P[:,1]).max()<366.105
    if mid is not None: # its end is that of the normal part?
        J=json.loads((OUT/'wled.json').read_text()); B=(OUT/'wled.bin').read_bytes(); far=(max if end>0 else min); ref=mid+far(ang(np.vstack([np.frombuffer(B,'<f4',3*m['vertices'],m['pos']).reshape(-1,3).astype(float) for n,m in J.items() if n.startswith('bplain' if back else 'wplain')])))
        d=far(ang(P))-ref; say='end %.4f degrees beside that of a normal part'%d; assert abs(d)<.005,(name,d)
    S=[(n,rot(v,np.radians(on)),t) for n,v,t in S]
    P=np.vstack([v for _,v,_ in S])
    if top: # does the flat top lie level? highest points of the outer wall on both sides
        w=P[P[:,1]>top-.005]; say+=', flat top %.4f..%.4f high over %.1f mm'%(w[:,1].min(),w[:,1].max(),np.ptp(w[:,0])); assert abs(P[:,1].max()-top)<.04
    at=np.array([round(float(P[:,0].min()+P[:,0].max())/2,3),round(float(P[:,1].max())-366.1,3)]) if name[1:5]!='wide' else np.zeros(2); out=[]; n=0
    # the piece with the front face
    face=lambda q:(q[1][:,2]<.004).sum() if q[0].startswith('Front half') and q[0]!='Front half, outer wall' else -1; first=max(range(len(S)),key=lambda i:face(S[i]))
    for i,(m,v,t) in enumerate(S):
        v=v-np.r_[at,0]; c=vol(v,t); assert closed(t),(name,m); w,f=thin(v,t); assert closed(f),(name,m); assert abs(vol(w,f)-c)<.006,(name,m,c,vol(w,f)); assert abs(c-V0[i])<1e-6
        k=name if back else name+('.front' if i==first else '.line' if m=='Clear line, front' else '.%d'%n); n+=not back and i!=first and m!='Clear line, front'
        out.append((k,m.startswith('Clear') and m!='Clear line, front',w.astype('<f4'),f,len(t),c))
    return name,at,out,say
if __name__=='__main__':
    src=Path(sys.argv[1]).resolve(); J={}; blob=b''
    with cf.ProcessPoolExecutor(6) as E:
        for name,at,out,say in E.map(job,[(src,l) for l in LIST]):
            P=np.vstack([v for _,_,v,_,_,_ in out]); print('%-8s %s'%(name,say)); print('         at %s, x %.2f..%.2f, y %.2f..%.2f'%(at,P[:,0].min(),P[:,0].max(),P[:,1].min(),P[:,1].max()))
            for k,clear,v,t,n0,c in out:
                J[k]=dict(at=at.tolist(),vertices=len(v),triangles=len(t),pos=len(blob),**({'clear':1} if clear else {})); blob+=v.tobytes(); J[k]['idx']=len(blob); blob+=t.astype('<u4').tobytes(); print('         %-14s %6d -> %5d triangles, %.3f cm3'%(k,n0,len(t),c))
    (OUT/'wled-special.bin').write_bytes(blob); (OUT/'wled-special.json').write_text(json.dumps(J)); print(len(blob),'bytes')

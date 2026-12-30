"""Light for the web page: builds the scene in Blender, traces the light, writes bake_*.npz for pack.py.
blender -b --factory-startup -P bake.py -- arm.json OUT_FOLDER SAMPLES FONT.otf room|led 3|4 [preview.png]
One light per run: with AMD cards Blender 5.3 crashes on the second trace of a session.
Same directions as on the page: x right, y up, z out of the wall, ring axis at 0; 1 unit = 100 mm. Baseplate top z = 0, board face 50, ring front 181 mm."""
import bpy,sys,json,math,numpy as np,time
from mathutils import Vector
A=sys.argv[sys.argv.index('--')+1:]; OUT=A[1]; SPP=int(A[2]); FONT=A[3]; WHICH=A[4]; HOURS=(1,5,9) if A[5]=="3" else (1.5,4.5,7.5,10.5); PRE=A[6] if len(A)>6 else None; K=.01; T0=time.time()
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.engine='CYCLES'
pr=bpy.context.preferences.addons['cycles'].preferences; dev='CPU'
for t in('OPTIX','CUDA','HIP','ONEAPI'):
    try: pr.compute_device_type=t; pr.get_devices(); g=[d for d in pr.devices if d.type==t]
    except Exception: continue
    if g:
        for d in pr.devices: d.use=d.type==t
        dev=t; sc.cycles.device='GPU'; break
print('DEVICE',dev,[d.name for d in pr.devices if d.use])
sc.cycles.samples=SPP; sc.cycles.max_bounces=6; sc.cycles.use_denoising=False; sc.cycles.sample_clamp_indirect=8
def mat(n,c,rough=.6,metal=0,emit=0):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=(1,1,1,1); b.inputs['Emission Strength'].default_value=emit
    return m
WALL=mat('wall',(.62,.60,.57),.9); PLA=mat('pla',(.05,.05,.055),.5); RING=mat('ring',(.25,.25,.25),.5); BLK=mat('black',(.02,.02,.02),.6); STEEL=mat('steel',(.6,.6,.6),.3,1); LED=mat('led',(.9,.9,.9),.5,0,1)
def obj(n,V,F,m,smooth=True):
    me=bpy.data.meshes.new(n); me.from_pydata([tuple(v) for v in V],[],[tuple(f) for f in F]); me.update(); me.materials.append(m)
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    o=bpy.data.objects.new(n,me); sc.collection.objects.link(o); return o
def grid(x0,x1,y0,y1,n,m,z): # n x m points
    X,Y=np.meshgrid(np.linspace(x0,x1,n),np.linspace(y0,y1,m)); V=np.column_stack([X.ravel(),Y.ravel(),np.full(n*m,z)]); i=np.arange((m-1)*n).reshape(m-1,n)[:,:-1].ravel(); return V,np.column_stack([i,i+1,i+n+1,i+n])
def lathe(prof,n): # prof: (r,z) list -> grid of points, closed around; column 0 = 12 o'clock, clockwise
    a=2*np.pi*np.arange(n)/n; p=np.array(prof); V=np.stack([np.outer(p[:,0],np.sin(a)),np.outer(p[:,0],np.cos(a)),np.outer(p[:,1],np.ones(n))],-1).reshape(-1,3); F=[]
    for i in range(len(p)-1):
        for j in range(n): q=(j+1)%n; F.append((i*n+j,i*n+q,(i+1)*n+q,(i+1)*n+j))
    return V,F
bake=[]
# wall 3.2 x 2.4 m
V,F=grid(-16,16,-12,12,385,289,-.22); wall=obj('wall',V,F,WALL); bake.append(('wall',wall))
# board: face as a grid of points (cut round on the page), body and rim
V,F=grid(-2.26,2.26,-2.26,2.26,385,385,.5); F=F[np.hypot(*(V[F].mean(1)[:,:2].T))<2.253]; 
bt=bpy.data.images.load(OUT+'/board.png'); BOARD=mat('board',(1,1,1),.9); nt=BOARD.node_tree; ti=nt.nodes.new('ShaderNodeTexImage'); ti.image=bt; tc=nt.nodes.new('ShaderNodeTexCoord'); mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1/4.51,1/4.51,1); mp.inputs['Location'].default_value=(.5,.5,0); nt.links.new(tc.outputs['Object'],mp.inputs[0]); nt.links.new(mp.outputs[0],ti.inputs[0]); nt.links.new(ti.outputs[0],nt.nodes['Principled BSDF'].inputs['Base Color'])
board=obj('board',V,F,BOARD); bake.append(('board',board))
V,F=lathe([(2.255,.5),(2.255,.12)],192); rim=obj('rim',V,F,BLK); bake.append(('rim',rim))
# surround: plain black foam round the board. 666 mm wide, so it stays clear of the feet of the arms (from r 335)
def surround():
    r=[(228,4),(228,20),(228,32),(228,38)]
    for i in range(1,7): a=math.pi/2*i/6; r.append((234-6*math.cos(a),38+6*math.sin(a)))
    for i in range(1,20): r.append((234+87*i/19,44))
    for i in range(1,11): a=math.pi/2*i/10; r.append((321+12*math.sin(a),32+12*math.cos(a)))
    return r+[(333,24),(333,14),(333,4)]
SP=surround(); NS=384; V,F=lathe([(r*K,z*K) for r,z in SP],NS); sur=obj('surround',V,F,BLK); bake.append(('surround',sur))
# ring front for the bake: inner tip, inner curve, flat, outer curve, outer wall. Same rows as RING_ROWS on the page
def prof():
    z=lambda q:(181-q)*K; r=[]
    for i in range(3): r.append((341.35*K,z(11.25-1.35*i/3)))
    for i in range(13): a=math.pi/4*i/12; r.append(((355.35-14*math.cos(a))*K,z(9.9-14*math.sin(a))))
    for i in range(1,12): r.append(((345.45+16.55*i/12)*K,z(0)))
    for i in range(13): a=math.pi/4*(1-i/12); r.append(((352.1+14*math.cos(a))*K,z(9.9-14*math.sin(a))))
    for i in range(1,9): r.append((366.1*K,z(9.9+17.55*i/8)))
    return r
PR=prof(); NA=768; V,F=lathe(PR,NA); ring=obj('ring',V,F,RING); bake.append(('ring',ring))
z=lambda q:(181-q)*K
V,F=lathe([(3.661,z(27.45)),(3.524,z(27.45)),(3.524,z(6.25)),(3.479,z(7.3)),(3.433,z(10.83)),(3.4135,z(11.25))],NA); back=obj('ringback',V,F,RING)
V,F=lathe([(3.518,z(25)),(3.518,z(9))],NA); led=obj('led',V,F,LED)
# arms at 1, 5 and 9 o'clock, or four of them as an X; the arm of the file stands at -60 degrees around (375.38, 0)
arm=json.load(open(A[0])); M={'leg':PLA,'shoe':BLK,'lid':PLA,'glass':BLK,'black':BLK,'steel':STEEL}; arms=[]
def cut(P,N,I,L): # halve long sides until all are shorter than L, so the light has enough points
    P=[tuple(p) for p in P]; N=[tuple(n) for n in N]; mid={}; todo=[tuple(t) for t in I]; done=[]
    def m(a,b):
        k=(min(a,b),max(a,b))
        if k not in mid: mid[k]=len(P); P.append(tuple((P[a][i]+P[b][i])/2 for i in range(3))); n=[N[a][i]+N[b][i] for i in range(3)]; q=math.sqrt(sum(v*v for v in n)) or 1; N.append(tuple(v/q for v in n))
        return mid[k]
    d=lambda a,b:sum((P[a][i]-P[b][i])**2 for i in range(3))
    while todo:
        a,b,c=todo.pop(); e=(d(b,c),d(c,a),d(a,b)); k=max(range(3),key=lambda i:(round(e[i],6),)) 
        if e[k]<L*L: done.append((a,b,c)); continue
        if k==1: a,b,c=b,c,a
        elif k==2: a,b,c=c,a,b
        q=m(b,c); todo+=[(a,b,q),(a,q,c)]
    return np.array(P),np.array(N),np.array(done)
geo=[]
for m in arm:
    P=np.array(m['pos']).reshape(-1,3); N=np.array(m['nor']).reshape(-1,3); I=np.array(m['idx']).reshape(-1,3)
    if m['mat'] in('leg','lid','shoe'): P,N,I=cut(P,N,I,9)
    P=P-[375.38,0,-165]; geo.append((m['mat'],P,N,I))
for h in HOURS:
    th=math.radians(90-30*h)+math.radians(60); c,s=math.cos(th),math.sin(th); Rm=np.array([[c,-s,0],[s,c,0],[0,0,1]]).T
    for k,(mt,P,N,I) in enumerate(geo):
        o=obj('arm%g_%d'%(h,k),P@Rm*K,I,M[mt]); arms.append((h,k,mt,P@Rm,N@Rm,I)); bake.append(('arm%g_%d'%(h,k),o))
# plain stand-in for the baseplate: three bars under the arms and a middle
def box(w,l0,l1,ang,z0,z1,b=.06):
    bpy.ops.mesh.primitive_cube_add(size=1); o=bpy.context.object; o.scale=(l1-l0,w,z1-z0); bpy.ops.object.transform_apply(scale=True); o.location=((l0+l1)/2,0,(z0+z1)/2); bpy.ops.object.transform_apply(location=True); o.rotation_euler=(0,0,ang); bpy.ops.object.transform_apply(rotation=True)
    md=o.modifiers.new('b','BEVEL'); md.width=b; md.segments=4; bpy.ops.object.modifier_apply(modifier='b'); o.data.materials.append(PLA)
    import bmesh; bm=bmesh.new(); bm.from_mesh(o.data)
    for _ in range(6):
        e=[e for e in bm.edges if e.calc_length()>.12]
        if not e: break
        bmesh.ops.subdivide_edges(bm,edges=e,cuts=1)
    bmesh.ops.triangulate(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free(); o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons)); return o
for h in HOURS: o=box(.62,.3,4.25,math.radians(90-30*h),-.2,0); o.name='base%g'%h; bake.append((o.name,o))
# spider and numbers: steel, take the board's light on the page
wires=[]
def ringwire(r,t,zz):
    bpy.ops.mesh.primitive_torus_add(major_radius=r*K,minor_radius=t*K,major_segments=160,minor_segments=6,location=(0,0,zz*K)); return bpy.context.object
for r in(170,162,107,99,15.9,6.35): wires.append(ringwire(r,.55,50.4))
for i in range(20):
    a=math.radians(9+18*i); d=Vector((math.sin(a),math.cos(a),0)); bpy.ops.mesh.primitive_cylinder_add(radius=.5*K,depth=(172-15.9)*K,vertices=6,location=d*((172+15.9)/2*K)+Vector((0,0,.504)),rotation=d.to_track_quat('Z','Y').to_euler()); wires.append(bpy.context.object)
fnt=bpy.data.fonts.load(FONT); wires.append(ringwire(213,.9,52)); wires.append(ringwire(180,.9,52))
for i,n in enumerate([20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5]):
    cu=bpy.data.curves.new('n','FONT'); cu.body=str(n); cu.font=fnt; cu.size=.31; cu.align_x='CENTER'; cu.align_y='CENTER'; cu.extrude=.006; cu.bevel_depth=.004; cu.resolution_u=3; o=bpy.data.objects.new('n',cu); sc.collection.objects.link(o); a=math.radians(18*i); o.location=(1.965*math.sin(a),1.965*math.cos(a),.52); bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.convert(target='MESH'); o=bpy.context.object; o.select_set(False)
    bb=[o.matrix_world@Vector(c) for c in o.bound_box]; o.location-=Vector(((bb[0].x+bb[6].x)/2-1.965*math.sin(a),(bb[0].y+bb[6].y)/2-1.965*math.cos(a),0)); wires.append(o)
for o in wires: o.data.materials.clear(); o.data.materials.append(STEEL)
# light: a big soft window high on the left, a cool strip on the right, a little from everywhere
def area(loc,to,w,h,p,col):
    l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size=w; l.size_y=h; l.energy=p; l.color=col; o=bpy.data.objects.new('a',l); sc.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
room=[area((-13,14,15),(0,0,0),11,8,5200,(1,.95,.88)),area((19,-1,9),(0,0,1),3,15,1300,(.82,.91,1))]
wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; BG=wd.node_tree.nodes['Background']; BG.inputs[0].default_value=(.95,.97,1,1)
def light(which):
    for l in room: l.hide_render=which!='room'
    BG.inputs[1].default_value=.22 if which=='room' else 0
    LED.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=45 if which=='led' else 0
if PRE:
    cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co; cam.lens=50; co.location=(-6,-2.5,13); co.rotation_euler=(Vector((0,0,.8))-co.location).to_track_quat('-Z','Y').to_euler(); sc.render.resolution_x=900; sc.render.resolution_y=700; sc.cycles.samples=48; sc.cycles.use_denoising=True
    for w in(WHICH,): light(w); sc.render.filepath=PRE.replace('.png','_'+w+'.png'); bpy.ops.render.render(write_still=True); print(w,'%.1f s'%(time.time()-T0))
    sys.exit()
# everything that takes light becomes one mesh: one trace per run
def flat(o):
    me=o.data; V=np.empty(len(me.vertices)*3); me.vertices.foreach_get('co',V); mw=np.array(o.matrix_world); V=V.reshape(-1,3)@mw[:3,:3].T+mw[:3,3]; return V,[tuple(p.vertices) for p in me.polygons],me.materials[0]
def geom(o):
    me=o.data; me.calc_loop_triangles(); V=np.array([o.matrix_world@v.co for v in me.vertices]); N=np.array([(o.matrix_world.to_3x3()@v.normal).normalized() for v in me.vertices]); return V/K,N,np.array([t.vertices[:] for t in me.loop_triangles])
bpy.context.view_layer.update(); base=[(n,)+geom(o) for n,o in bake if n.startswith('base') or n=='rim']; W=[geom(o) for o in wires]
Vs=[];Fs=[];Mi=[];mats=[];span={};off=0
for n,o in bake:
    V,F,m=flat(o)
    if m not in mats: mats.append(m)
    Vs.append(V); Fs+=[tuple(i+off for i in f) for f in F]; Mi+=[mats.index(m)]*len(F); span[n]=(off,off+len(V)); off+=len(V); bpy.data.objects.remove(o,do_unlink=True)
me=bpy.data.meshes.new('all'); me.from_pydata(np.vstack(Vs).tolist(),[],Fs); me.update()
for m in mats: me.materials.append(m)
me.polygons.foreach_set('material_index',Mi); me.polygons.foreach_set('use_smooth',[True]*len(Mi)); O=bpy.data.objects.new('all',me); sc.collection.objects.link(O); c=me.color_attributes.new('L','FLOAT_COLOR','POINT'); me.color_attributes.active_color=c; print('points',off,'%.1f s'%(time.time()-T0),flush=True)
light(WHICH); res={}
for o in list(bpy.context.selected_objects): o.select_set(False)
O.select_set(True); bpy.context.view_layer.objects.active=O; B=sc.render.bake; B.target='VERTEX_COLORS'; B.use_pass_direct=B.use_pass_indirect=True; B.use_pass_color=False
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},target='VERTEX_COLORS')
a=np.empty(off*4,np.float32); me.color_attributes['L'].data.foreach_get('color',a); a=a.reshape(-1,4)[:,:3]
for n,(i,j) in span.items(): res[n]=a[i:j].copy()
print(WHICH,'baked %.1f s'%(time.time()-T0),'wall max',res['wall'].max(),'ring',res['ring'].mean(0),flush=True)
off=0; Wv,Wn,Wi=[],[],[]
for v,n,i in W: Wv.append(v); Wn.append(n); Wi.append(i+off); off+=len(v)
np.savez(OUT+'/bake_%s_%s.npz'%(WHICH,A[5]),SP=np.array(SP,float),**{'l|'+k:v for k,v in res.items()},Wv=np.vstack(Wv),Wn=np.vstack(Wn),Wi=np.vstack(Wi),**{'g|%s|%s'%(b[0],q):b[i+1] for b in base for i,q in enumerate('vni')},**{'g|arm%g_%d|%s'%(a[0],a[1],q):a[3+i] for a in arms for i,q in enumerate('vni')})
json.dump({'arm%g_%d'%(a[0],a[1]):a[2] for a in arms},open(OUT+'/mats_%s.json'%A[5],'w')); print('done %.1f s'%(time.time()-T0))

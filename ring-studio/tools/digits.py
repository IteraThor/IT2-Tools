"""Numbers of the dartboard as bent round wire: each digit is a line of arcs and straights with a tube around it."""
import numpy as np
H,W,R=22.0,.56,1.75        # height of the line (mm), width (part of the height), radius of the wire (mm)
def arc(cx,cy,rx,ry,a,b,n=28):
    t=np.radians(np.linspace(a,b,n)); return [(cx+rx*np.cos(q),cy+ry*np.sin(q)) for q in t]
def bez(p,q,r,n=16):
    t=np.linspace(0,1,n)[:,None]; p,q,r=map(np.array,(p,q,r)); return [tuple(v) for v in (1-t)**2*p+2*t*(1-t)*q+t*t*r]
def bend(P,f=.07):         # straight pieces with rounded corners
    P=[np.array(p,float) for p in P]; out=[tuple(P[0])]
    for a,b,c in zip(P,P[1:],P[2:]): u=(a-b)/np.linalg.norm(a-b); v=(c-b)/np.linalg.norm(c-b); out+=bez(b+u*f,b,b+v*f,8)
    return out+[tuple(P[-1])]
six=bez((.45,1),(.0,.72),(0,.31),20)+arc(.28,.31,.28,.31,180,540,48)[1:]
DIGIT={'0':(W,[arc(.28,.72,.28,.28,0,180)+arc(.28,.28,.28,.28,180,360)+[(.56,.72)]]),'1':(.24,[bend([(0,.76),(.24,1),(.24,0)],.05)]),
 '2':(W,[arc(.28,.72,.27,.28,168,-32)+bend([(.40,.42),(0,0),(W,0)],.05)[1:]]),
 '3':(W,[arc(.27,.765,.25,.235,150,-90)+[(.2,.53)],arc(.27,.265,.29,.265,90,-152)]),
 '4':(.6,[bend([(.44,0),(.44,1),(0,.28),(.6,.28)],.05)]),'5':(W,[bend([(.50,1),(.09,1),(.05,.54)],.05)+arc(.27,.32,.29,.32,128,-150,36)[1:]]),
 '6':(W,[six]),'7':(W,[bend([(0,1),(W,1),(.17,0)],.06)]),'8':(W,[arc(.28,.765,.235,.235,-90,270,40),arc(.28,.265,.28,.265,90,450,44)]),'9':(W,[[(W-x,1-y) for x,y in six]])}
def tube(P,r,m=12):        # points, normals, triangles; round ends
    P=np.array(P); P=P[np.r_[True,np.linalg.norm(np.diff(P,axis=0),axis=1)>1e-6]]; loop=np.linalg.norm(P[0]-P[-1])<1e-6
    if loop: P=P[:-1]; T=np.roll(P,-1,0)-np.roll(P,1,0)
    else: T=np.gradient(P,axis=0)
    T/=np.linalg.norm(T,axis=1)[:,None]; S=np.column_stack([T[:,1],-T[:,0]]); q=2*np.pi*np.arange(m)/m; V=[];N=[]
    def ring(c,s,t,k,rr): # t: part of the normal along the line
        for a in q: n=np.array([s[0]*np.cos(a)*rr+k[0]*t,s[1]*np.cos(a)*rr+k[1]*t,np.sin(a)*rr]); N.append(n); V.append(np.array([c[0],c[1],0])+n*r)
    E=[] if loop else [(np.cos(a),np.sin(a)) for a in np.linspace(.02,np.pi/2,6)[:-1]]
    for t,rr in E: ring(P[0],S[0],-t,T[0],rr)
    for c,s,k in zip(P,S,T): ring(c,s,0,k,1)
    for t,rr in E[::-1]: ring(P[-1],S[-1],t,T[-1],rr)
    n=len(V)//m; F=[]
    for i in range(n if loop else n-1):
        for j in range(m): a,b=i*m+j,i*m+(j+1)%m; c,d=((i+1)%n)*m+j,((i+1)%n)*m+(j+1)%m; F+=[(a,b,d),(a,d,c)]
    return np.array(V),np.array(N),np.array(F)
def numbers(radius,z):     # all twenty, upright, middle of the tubes at height z
    Vs,Ns,Fs,off=[],[],[],0
    for i,n in enumerate((20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5)):
        s=str(n); gap=.27; w=sum(DIGIT[c][0] for c in s)+gap*(len(s)-1); x=-w/2; a=np.radians(18*i); M=np.array([radius*np.sin(a),radius*np.cos(a)])
        for c in s:
            for L in DIGIT[c][1]: V,N,F=tube((np.array(L)+[x,-.5])*H+M,R); V[:,2]+=z; Vs.append(V); Ns.append(N); Fs.append(F+off); off+=len(V)
            x+=DIGIT[c][0]+gap
    V,N,F=np.vstack(Vs),np.vstack(Ns),np.vstack(Fs); t=V[F]; g=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); flip=(g*N[F].sum(1)).sum(1)<0; F[flip]=F[flip][:,::-1]; return V,N,F

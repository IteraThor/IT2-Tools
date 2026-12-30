"""Picture of the dartboard face (451 mm): sisal in the usual colors. python board.py OUT.png"""
import sys,numpy as np
from PIL import Image,ImageFilter
n=1536; s=3072; y,x=np.mgrid[0:s,0:s]; k=451/s; X=(x+.5)*k-225.5; Y=225.5-(y+.5)*k; r=np.hypot(X,Y); a=np.degrees(np.arctan2(X,Y))%360; seg=((a+9)//18).astype(int)%20; odd=seg%2==1
C=lambda *c:np.array(c,float); blk,crm,red,grn=C(24,23,23),C(222,205,170),C(176,30,34),C(20,104,62)
im=np.empty((s,s,3)); im[:]=C(19,19,20); m=r<170; im[m&odd]=crm; im[m&~odd]=blk; b=((r>162)&(r<170))|((r>99)&(r<107)); im[b&odd]=grn; im[b&~odd]=red; im[r<15.9]=grn; im[r<6.35]=red
g=np.random.default_rng(3); f=np.zeros((s,s))
for q,w in((1,.5),(2,.35),(6,.3),(40,.25)):   # fibre ends seen from the front, a little uneven over the board
    e=g.normal(size=(s//q+1,s//q+1)); e=np.array(Image.fromarray(e.astype('f4')).resize((s,s),Image.BICUBIC)); f+=w*e/e.std()
im*=np.clip(1+.085*f,.6,1.4)[...,None]; im=np.array(Image.fromarray(np.clip(im,0,255).astype('u1')).resize((n,n),Image.LANCZOS)); Image.fromarray(im).save(sys.argv[1])

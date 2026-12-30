"""Scenes: python look.py layout name v  -> the reef's json;   python look.py post name v level out w"""
import sys, json, math, os
import numpy as np
from PIL import Image, ImageFilter
import water as w
A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../art/')
def spr(n): return Image.open(A+n+'.webp').convert('RGBA')
class Pic:
    def __init__(s,name,v,level,seed=3):
        f=np.load(f'out/{name}.npz'); J=json.load(open(f'{name}.json')); s.J=J; s.v,s.p,s.l,s.seed=v,J['ppt'],level,seed; s.c,s.z=f['col'].astype(float),f['z'].astype(float); s.X,s.Y=w.world(s.z.shape,s.p,J['reg']); s.b=w.bed(s.c,v); s.tint={'a':(1,1,1),'b':(1.02,.90,.74),'c':(.94,.98,1)}[v]
    def layer(s,im,x,y,W,H,rot=0,op=1.,frame=None,blur=0):
        if frame: c,r,i,j=frame; fw,fh=im.width/c,im.height/r; im=im.crop((round(i*fw),round(j*fh),round((i+1)*fw),round((j+1)*fh)))
        im=im.resize((max(1,round(W*s.p)),max(1,round(H*s.p))),Image.LANCZOS)
        if rot: im=im.rotate(-math.degrees(rot),expand=True,resample=Image.BICUBIC)
        if blur:
            q=round(blur*s.p*3)+2; e=Image.new('RGBA',(im.width+2*q,im.height+2*q)); e.paste(im,(q,q)); im=e
            im=im.filter(ImageFilter.GaussianBlur(blur*s.p))
        L=Image.new('RGBA',(s.z.shape[1],s.z.shape[0])); L.paste(im,(round((x-s.J['reg'][0])*s.p-im.width/2),round((y-s.J['reg'][1])*s.p-im.height/2))); a=np.asarray(L,float)/255; return w.lin(a[...,:3])*np.array(s.tint),a[...,3:]*op
    def floor(s,lay,h=.15,dark=False):
        c,a=lay; s.b=s.b*(1-a)+(0 if dark else c*.8)*a; s.z=np.where(a[...,0]>.5,np.maximum(s.z,0)*0+h,s.z)
    def bot(s,n,x,y,rot,k=.92): L=s.layer(spr(f'sea/suit-{n}'),x+.07,y+.12,k,k,rot,.55,blur=.05); s.b*=1-L[1]; s.floor(s.layer(spr(f'sea/suit-{n}'),x,y,k,k,rot))
    def art(s,n,box,x,y,k=1.,**q): return s.layer(spr(n),x+(box[0]+box[2])/2*k,y+(box[1]+box[3])/2*k,(box[2]-box[0])*k,(box[3]-box[1])*k,**q)
    def water(s): s.o=w.under(s.b,s.z,s.X,s.Y,s.l,s.v,s.seed)
    def top(s): s.o=w.over(s.o,s.z,s.X,s.Y,s.l,s.v,s.seed)
    def add(s,lay,fade=0.):
        c,a=lay; d=np.array(w.W[s.v]['deep'])*1.6; s.o=s.o*(1-a)+(c*(1-fade)+d*fade)*a
    def dome(s,x,y,r,o,glass,things):
        u=r/34.5; box=(-49,-49,49,49); s.add(s.art(f'sea/dome-whole@{o}' if glass!='glass-flood' or s.l<1 else f'sea/dome-flood@{o}',box,x,y,u))
        for n,a,b,k in things:
            im=spr(f'buildings/{n}@{o}'); L=s.layer(im,a+.10,b+.12,k,k*im.height/im.width,op=.5,blur=.06); s.o*=1-L[1]; c,al=s.layer(im,a,b,k,k*im.height/im.width); s.o=s.o*(1-al)+c*al
        if glass=='glass-flood' and s.l>1:
            m=(np.hypot(s.X-x,s.Y-y)<r*1.02)[...,None]*.72; flat=w.under(s.o,s.z*0+.1,s.X,s.Y,s.l,s.v,s.seed); s.o=s.o*(1-m)+flat*m
        s.add(s.art('sea/'+glass,(-34.5,-45,34.5,36.5),x,y,u))
    def sub(s,n,box,x,y,rot,o,deep=.35,shade=True,k=1.25):
        im=spr(f'sea/{n}@{o}'); W,H=(box[2]-box[0])*k,(box[3]-box[1])*k; c,a=s.layer(im,x+.35,y+.75,W,H,rot,.55 if shade else 0,blur=.10); s.o=s.o*(1-a)
        s.add(s.layer(im,x,y,W,H,rot),deep*.45)
    def save(s,path,W=None,q=86):
        im=w.out(s.o,'out/_%d.png'%os.getpid())
        if W: im=im.resize((W,round(im.height*W/im.width)),Image.LANCZOS)
        im.save(path,quality=q,method=6)
PIKE=(-.6064,-.2256,.6943,.2256); SLEDGE=(-.798,-.4515,.8558,.4568); PEN=(-1.4,-1.0971,1.124,.9692)

"""Sea floor for look pictures. from sea import *
T px a tile. sea_ground(w,h,T,seed) -> RGB lit seabed (before the water); water(im,lamps,depth) -> what it looks like down there:
lamps = [(x,y,radius_px,(r,g,b),strength)]. put(base,sprite,cx,cy,size_px,rot,sh=.45) pastes with a soft shadow.
glow(im,[(x,y,r,(r,g,b),k)]) adds light. bubbles(im,[(x,y,n,spread,dx,dy)],seed). sprite(path-under-art without extension)."""
from PIL import Image, ImageFilter, ImageDraw
import numpy as np, os, glob
_R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))) # renderer/
A=os.path.join(os.path.dirname(_R),'art','')
def out(n): return os.path.join(os.environ.get('OCEAN_OUT') or os.path.join(_R,'out'),n,'') # where the renders are and the pictures go
def sprite(n):
    f=sorted(glob.glob(glob.escape(A+n)+'.webp')+glob.glob(glob.escape(A+n)+'.png')); return Image.open(f[0]).convert('RGBA')
def _noise(w,h,cell,seed):
    r=np.random.RandomState(seed); g=r.rand(h//cell+3,w//cell+3).astype('float32')
    im=Image.fromarray((g*255).astype('uint8')).resize(((w//cell+3)*cell,(h//cell+3)*cell),Image.BICUBIC); return np.asarray(im)[:h,:w].astype('float32')/255
def sea_ground(w,h,T=128,seed=3):
    g=Image.open(A+'tiles/ground.webp').convert('RGB').resize((T*4,T*4),Image.LANCZOS)
    b=Image.new('RGB',(w,h))
    for x in range(0,w,T*4):
        for y in range(0,h,T*4): b.paste(g,(x,y))
    a=np.asarray(b).astype('float32')/255; l=a.mean(2,keepdims=True); a=a*.45+l*.55
    n=_noise(w,h,int(T*1.6),seed)*.6+_noise(w,h,max(8,T//3),seed+1)*.4
    # sand ripples, bent by the noise
    yy,xx=np.mgrid[0:h,0:w].astype('float32'); rp=np.sin((xx*.35+yy)/T*22+_noise(w,h,T,seed+2)*14); rp=rp*np.clip(_noise(w,h,int(T*1.3),seed+5)*2-.7,0,1)
    a=a*(0.72+0.5*n[...,None])*(1+.10*rp[...,None])
    return Image.fromarray((a.clip(0,1)*255).astype('uint8'))
def water(im,lamps=(),depth=1.0,seed=9):
    a=np.asarray(im.convert('RGB')).astype('float32')/255; h,w=a.shape[:2]; l=a.mean(2,keepdims=True)
    amb=np.array([.10,.27,.36],'float32')/depth; base=(a*.55+l*.45)*amb*1.25
    yy,xx=np.mgrid[0:h,0:w].astype('float32'); lit=np.zeros((h,w,3),'float32')
    for x,y,r,c,k in lamps:
        d=np.sqrt((xx-x)**2+(yy-y)**2)/r; f=np.clip(1-d,0,1)**1.6*k; lit+=f[...,None]*np.array(c,'float32')/255
    out=base+a*lit+np.array([.006,.022,.034])+lit*np.array([.012,.022,.026])
    n=_noise(w,h,max(24,w//9),seed); out*=(.88+.24*n[...,None])
    return Image.fromarray((out.clip(0,1)*255).astype('uint8'))
def put(b,im,cx,cy,size,rot=0,sh=.45,off=(6,8)):
    s=int(size); im=im.resize((s,int(im.height*s/im.width)),Image.LANCZOS)
    if rot: im=im.rotate(rot,Image.BICUBIC,expand=True)
    x,y=int(cx-im.width/2),int(cy-im.height/2)
    if sh:
        q=Image.new('RGBA',im.size,(0,0,0,0)); q.putalpha(im.getchannel('A').point(lambda v:int(v*sh))); q=q.filter(ImageFilter.GaussianBlur(5)); b.paste(q,(x+off[0],y+off[1]),q)
    b.paste(im,(x,y),im)
def glow(im,gl):
    a=np.asarray(im.convert('RGB')).astype('float32')/255; h,w=a.shape[:2]; yy,xx=np.mgrid[0:h,0:w].astype('float32')
    for x,y,r,c,k in gl:
        d=((xx-x)**2+(yy-y)**2)/(r*r); a=1-(1-a)*(1-np.exp(-d*3)[...,None]*k*np.array(c,'float32')/255)
    return Image.fromarray((a.clip(0,1)*255).astype('uint8'))
def bubbles(im,groups,seed=5):
    r=np.random.RandomState(seed); S=2; o=Image.new('RGBA',(im.width*S,im.height*S),(0,0,0,0)); d=ImageDraw.Draw(o)
    for x,y,n,sp,dx,dy in groups:
        for i in range(n):
            t=r.rand(); px=(x+dx*t+r.randn()*sp*(.35+t))*S; py=(y+dy*t+r.randn()*sp*(.35+t))*S; q=(1.0+r.rand()**2*3.6)*S; al=int(190*(1-.6*t))
            d.ellipse((px-q,py-q,px+q,py+q),fill=(150,220,235,al//5),outline=(200,240,250,al),width=S); d.ellipse((px-q*.5,py-q*.55,px-q*.1,py-q*.15),fill=(240,255,255,al))
    im=im.convert('RGBA'); im.alpha_composite(o.resize(im.size,Image.LANCZOS)); return im.convert('RGB')

"""Finish the top-down sprite: python3 squid_top.py <name> <out.png> [size]  (hi/lo/alp/glo -> tone map, bloom, 2x down, transparent)"""
import sys, sea, numpy as np
from PIL import Image, ImageFilter
D=sea.out('sea_squid')+'w/'
def ld(n,k): return np.asarray(Image.open(D+f'{n}.{k}.png').convert('RGB')).astype('float32')
def linear(n):
    v=(ld(n,'hi')+ld(n,'lo')/255.99)/255; return v*v*16, ld(n,'alp')[...,:1]/255, (ld(n,'glo')/255)**2*4
def aces(c,e=1.0):
    I=np.array([[.59719,.35458,.04823],[.07600,.90834,.01566],[.02840,.13383,.83777]],'float32'); O=np.array([[1.60475,-.53108,-.07367],[-.10208,1.10813,-.00605],[-.00327,-.07276,1.07602]],'float32')
    v=(c*e/.6)@I.T; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return np.clip(v@O.T,0,1)
l2s=lambda c: np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,1e-6)**(1/2.4)-.055)
def gb(a,r): # blur a float picture
    return np.stack([np.asarray(Image.fromarray(a[...,i],'F').filter(ImageFilter.GaussianBlur(r))) if False else np.asarray(Image.fromarray((np.clip(a[...,i]/4,0,1)**.5*255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype('float32') for i in range(3)],2)
def blur8(a,r,top=1.0): im=Image.fromarray((np.clip(a/top,0,1)*255).astype('uint8')); return np.asarray(im.filter(ImageFilter.GaussianBlur(r))).astype('float32')/255*top
def fin(n,size=512,exp=1.0,gk=1.0,out=None):
    c,a,g=linear(n); c=c*np.array({'c':(1.06,.96,.80)}.get(n[-1],(1.,1.,1.)),'float32'); s=c.shape[1]/1024; p=c/np.maximum(a,1e-3); p=l2s(aces(p,exp))*a; gm=np.clip(g,0,1)
    add=(blur8(gm,2.2*s)*.55+blur8(gm,7*s)*.70+blur8(gm,20*s)*.45)*gk; add=np.clip(add,0,1)
    q=1-(1-p)*(1-add); al=np.clip(np.maximum(a,add.max(2,keepdims=True)*.9),0,1); o=np.concatenate([q,al],2)
    H,W=o.shape[0]//2,o.shape[1]//2; o=o[:H*2,:W*2].reshape(H,2,W,2,4).mean((1,3)); rgb=np.clip(o[...,:3]/np.maximum(o[...,3:],1e-4),0,1)
    im=Image.fromarray((np.concatenate([rgb,o[...,3:]],2)*255+.5).astype('uint8'),'RGBA')
    if im.width!=size: im=im.resize((size,size),Image.LANCZOS)
    if out: im.save(out)
    return im
if __name__=='__main__': fin(sys.argv[1],int(sys.argv[3]) if len(sys.argv)>3 else 512,out=sys.argv[2])

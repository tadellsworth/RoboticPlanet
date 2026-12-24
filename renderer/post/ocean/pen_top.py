"""Finish a layer of the Sub Pen for the game: python3 pen_top.py <render, without its .uhi.png..> <layer: s u o h1.. b> <out.png> [size] [exp]
(hi/lo/alp/glo of b/subpen.js -> tone map, bloom, half its size, transparent). flash() does what a welder's flash lights up."""
import sys, numpy as np
from PIL import Image, ImageFilter
def ld(n,k): return np.asarray(Image.open(f'{n}.{k}.png').convert('RGB')).astype('float32')
def linear(n,l=''):
    v=(ld(n,l+'hi')+ld(n,l+'lo')/255.99)/255; return v*v*16, ld(n,l+'alp')[...,:1]/255, (ld(n,l+'glo')/255)**2*4
_I=np.array([[.59719,.35458,.04823],[.07600,.90834,.01566],[.02840,.13383,.83777]],'float32'); _O=np.array([[1.60475,-.53108,-.07367],[-.10208,1.10813,-.00605],[-.00327,-.07276,1.07602]],'float32')
def aces(c,e=1.0):
    v=(c*e/.6)@_I.T; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return np.clip(v@_O.T,0,1)
l2s=lambda c: np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,1e-6)**(1/2.4)-.055)
def blur8(a,r,top=1.0): im=Image.fromarray((np.clip(a/top,0,1)*255).astype('uint8')); return np.asarray(im.filter(ImageFilter.GaussianBlur(r))).astype('float32')/255*top
def half(o): H,W=o.shape[0]//2,o.shape[1]//2; return o[:H*2,:W*2].reshape(H,2,W,2,4).mean((1,3))
def edge(o,s): e=lambda n_: np.clip((np.minimum(np.arange(n_),np.arange(n_)[::-1])-2)/(56*s),0,1); return o*(e(o.shape[1])[None,:,None]*e(o.shape[0])[:,None,None]).astype('float32') # nothing is cut off at the frame's edge
def layer(n,l='',exp=1.0,gk=1.0): # half size, 0..1, colours weighted by the alpha
    c,a,g=linear(n,l); s=c.shape[1]/1792; p=c/np.maximum(a,1e-3); p=p*np.array([.97,1.0,1.02],'float32'); p=l2s(aces(p,exp)); p=p+.10*(p*p*(3-2*p)-p); p=p*a; gm=np.clip(g,0,1)
    add=(blur8(gm,3*s)*.42+blur8(gm,11*s)*.42+blur8(gm,34*s)*.26)*gk; add=np.clip(add,0,1)
    q=1-(1-p)*(1-add); al=np.clip(np.maximum(a,add.max(2,keepdims=True)*.9),0,1); return half(edge(np.concatenate([q,al],2),s))
def flash(n,l='w',exp=1.0): # light alone, to be added to the picture under it
    c,a,_=linear(n,l); s=c.shape[1]/1792; p=np.clip(l2s(aces(c,exp))-.02,0,1); p=np.clip(p*.85+blur8(p,16*s)*.5,0,1); return half(edge(np.concatenate([p,p.max(2,keepdims=True)],2),s))
def picture(o):
    rgb=np.clip(o[...,:3]/np.maximum(o[...,3:],1e-4),0,1); return Image.fromarray((np.concatenate([rgb,o[...,3:]],2)*255+.5).astype('uint8'),'RGBA')
def fin(n,l='',size=896,exp=1.0,gk=1.0,out=None):
    im=picture(layer(n,l,exp,gk))
    if size and im.width!=size: im=im.resize((size,size),Image.LANCZOS)
    if out: im.save(out)
    return im
if __name__=='__main__':
    a=sys.argv; fin(a[1],a[2],int(a[4]) if len(a)>4 else 896,float(a[5]) if len(a)>5 else 1.0,out=a[3])

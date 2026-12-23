"""Finish top-down sprites: bloom the glow pass (as the Gunship was finished), halve. python3 top.py <in> <out.png> [glowk]"""
import sys, numpy as np
from PIL import Image, ImageFilter
def fin(n, out=None, k=1.0):
    b=np.asarray(Image.open(n+'.beauty.png').convert('RGBA')).astype('float32')/255; gi=Image.open(n+'.glow.png').convert('RGB')
    g=np.asarray(gi).astype('float32')/255; bl=lambda r: np.asarray(gi.filter(ImageFilter.GaussianBlur(r))).astype('float32')/255
    s=b.shape[1]/1024; add=(g*.10+bl(4*s)*.80+bl(13*s)*.80)*k
    a=b[...,3:4]; m=g.max(2,keepdims=True); q=b[...,:3]*a; q=q*(1-m*.72)+g*a*.72*1.06; p=np.clip(q+add,0,1); a=np.clip(np.maximum(a,add.max(2,keepdims=True)*.95),0,1)
    o=np.concatenate([p,a],2); H,W=o.shape[0]//2,o.shape[1]//2; o=o[:H*2,:W*2].reshape(H,2,W,2,4).mean((1,3))
    rgb=np.clip(o[...,:3]/np.maximum(o[...,3:],1e-4),0,1); im=Image.fromarray((np.concatenate([rgb,o[...,3:]],2)*255+.5).astype('uint8'),'RGBA')
    if im.width!=512: im=im.resize((512,512),Image.LANCZOS)
    if out: im.save(out)
    return im
if __name__=='__main__': fin(sys.argv[1],sys.argv[2],float(sys.argv[3]) if len(sys.argv)>3 else 1.0)

"""Finish top-down sprites as the sub's were (bloom the glow pass, halve), and lay a few on the sea to look at.
python3 shark_top.py name.. -> <name>.png ;  look.png shows them big on sea colour and at game size"""
import sys, sea, numpy as np
from PIL import Image, ImageFilter
D=sea.out('sea_shark')+'w/'
def fin(n, out=None, k=None):
    if k is None: k=.55 if n.split('/')[-1][1]=='b' else 1.0
    b=np.asarray(Image.open(n+'.beauty.png').convert('RGBA')).astype('float32')/255; gi=Image.open(n+'.glow.png').convert('RGB')
    g=np.asarray(gi).astype('float32')/255; bl=lambda r: np.asarray(gi.filter(ImageFilter.GaussianBlur(r))).astype('float32')/255
    s=b.shape[1]/1024; add=(bl(3*s)*.55+bl(11*s)*.65)*k
    a=b[...,3:4]; q=b[...,:3]*a; p=np.clip(q+add,0,1); a=np.clip(np.maximum(a,add.max(2,keepdims=True)*.95),0,1)
    o=np.concatenate([p,a],2); H,W=o.shape[0]//2,o.shape[1]//2; o=o[:H*2,:W*2].reshape(H,2,W,2,4).mean((1,3))
    rgb=np.clip(o[...,:3]/np.maximum(o[...,3:],1e-4),0,1); im=Image.fromarray((np.concatenate([rgb,o[...,3:]],2)*255+.5).astype('uint8'),'RGBA')
    if im.width!=512: im=im.resize((512,512),Image.LANCZOS)
    if out: im.save(out)
    return im
if __name__=='__main__':
    N=sys.argv[1:]; ims=[fin(D+n,D+n+'.png') for n in N]
    W=Image.new('RGB',(min(3,len(ims))*640,((len(ims)+2)//3)*400+150),(20,52,64))
    for i,im in enumerate(ims):
        big=im.resize((640,640),Image.LANCZOS).crop((0,120,640,520)); W.paste(big,(i%3*640,i//3*400),big); q=im.resize((136,136),Image.LANCZOS); W.paste(q,(20+i*150,W.height-143),q)
    W.save(D+'look.png')

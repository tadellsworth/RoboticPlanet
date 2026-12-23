# finish a top view: fish_top.py <name in w/> <out.png> [exp] [bloom]    hdr + alpha -> bloom from what glows, tone, half size
import sys, sea
from fish_util import *
W=sea.out('sea_fish')+'w/'
def go(n,out,e=.75,gk=1.0):
    h=hdr(W+n+'.hdr.png'); a=np.asarray(Image.open(W+n+'.alpha.png').convert('L')).astype('float32')[...,None]/255
    lm=h.max(2,keepdims=True); br=np.minimum(h*np.clip(lm-1.5,0,9)/np.maximum(lm,1e-4),6); bl=blur(br,3)*.5+blur(br,9)*.45+blur(br,24)*.4
    H,Wd=a.shape[:2]; c=np.where(a>1e-3,h/np.maximum(a,1e-3),0); p=l2s(tone(c*e))*a
    b=l2s(1-np.exp(-np.maximum(bl,0)*gk*1.1)); p=1-(1-p)*(1-b*.75); a2=np.clip(np.maximum(a,b.max(2,keepdims=True)*.85),0,1)
    o=np.concatenate([p,a2],2).reshape(H//2,2,Wd//2,2,4).mean((1,3)); rgb=np.where(o[...,3:]>1e-3,o[...,:3]/np.maximum(o[...,3:],1e-3),0); Image.fromarray((np.concatenate([np.clip(rgb,0,1),o[...,3:]],2)*255+.5).astype('uint8'),'RGBA').save(out)
if __name__=='__main__': go(sys.argv[1],sys.argv[2],*map(float,sys.argv[3:]))

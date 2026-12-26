import os,sys
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageFilter
import numpy as np
O='/tmp/claude-0/s/194746754552/scratchpad/geode/'
def one(n):
    f=O+'r/'+n; c=np.asarray(Image.open(f+'.col.png').convert('RGB')).astype(float); 
    if n[0]=='b' and 'burst' not in n: c=np.clip(255*(1-(1-c/255)**1.28)*np.array([1.0,.985,.945]),0,255)
    L=lambda k:np.asarray(Image.open(f+'.'+k+'.png').convert('L')).astype(float)[...,None]/255
    m=L('mask'); s=L('shade'); H,W=m.shape[:2]; yy,xx=np.mgrid[0:H,0:W]; e=np.minimum.reduce([xx,yy,W-1-xx,H-1-yy])/W; fe=np.clip(e/.08,0,1)[...,None]; 
    bl=lambda a,k:np.asarray(Image.fromarray((np.clip(a[...,0],0,1)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(k*W/(640)))).astype(float)[...,None]/255
    o=1-m; s=np.clip(bl(s*o,3.2)/np.maximum(bl(o,3.2),.02),0,1); s=np.where(m>.98,0,s)*fe*fe*(3-2*fe)
    A=1-(1-m)*(1-s*.8); rgb=np.where(A>1e-3,c*m/np.maximum(A,1e-3),0); Image.fromarray(np.dstack([np.clip(rgb,0,255),A[...,0]*255]).round().astype('uint8'),'RGBA').save(O+'pic/'+n+'.png')
    l=np.asarray(Image.open(f+'.light.png').convert('RGB')).astype(float)*m; Image.fromarray(l.round().astype('uint8')).save(O+'pic/'+n+'-l.png'); return n
if __name__=='__main__':
    N=sys.argv[1:] or sorted({f[:-9] for f in os.listdir(O+'r') if f.endswith('.mask.png') and f[:2] in('a-','b-','c-')})
    with ProcessPoolExecutor(4) as p: print(len(list(p.map(one,N))))

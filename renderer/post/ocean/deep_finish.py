# the last touches on a hero shot: the dark closing in, marine snow lit by the lamps, a little deep-water grade
import os, sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np; from sea import out; from PIL import Image, ImageFilter
D=out('deep')
from PIL import ImageDraw
def disk(t,r): # soft round flecks
    H,W=t.shape; o=Image.new('L',(W,H),0); d=ImageDraw.Draw(o)
    for y,x in zip(*np.nonzero(t)): d.ellipse((x-r,y-r,x+r,y+r),fill=int(255*min(1,t[y,x])))
    return np.asarray(o.filter(ImageFilter.GaussianBlur(r*.55))).astype('float32')/255
for v in sys.argv[1:]:
    im=Image.open(D+f'w/hero-{v}.png').convert('RGB'); W,H=im.size; q=np.asarray(im).astype('float32')/255; yy,xx=np.mgrid[0:H,0:W].astype('float32'); u,w=xx/W,yy/H
    ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
    soft=np.asarray(im.filter(ImageFilter.GaussianBlur(W/28))).astype('float32')/255; lum=soft.mean(2)
    # a breath of blue-green in the water round the light, gone black at the top and the corners
    g=np.exp(-(((u-.62)/.5)**2+((w-.40)/.26)**2)); q=1-(1-q)*(1-g[...,None]*np.array([.004,.050,.060]))
    q*=(1-.80*ss(.30,-.02,w))[...,None]; q*=(1-.55*ss(.62,1.22,np.hypot((u-.52)/.72,(w-.52)/.66)))[...,None]
    R=np.random.RandomState(8); sn=np.zeros((H,W),'float32')
    for n,r,a in ((900,.7,.8),(190,1.5,.8),(30,5,.22)):
        t=np.zeros((H,W),'float32'); t[R.randint(0,H,n),R.randint(0,W,n)]=R.rand(n)**1.6; t=np.asarray(Image.fromarray((np.clip(t,0,1)*255).astype('uint8')).resize((W,H)).filter(ImageFilter.GaussianBlur(.6))).astype('float32')/255 if r<1 else disk(t,r); sn+=t*a
    q=1-(1-q)*(1-np.clip(sn,0,1)[...,None]*(np.array([.05,.13,.15])+np.clip(lum*1.5,0,.8)[...,None]*np.array([.55,.95,.95])))
    q=q**np.array([1.03,1.0,.985]); Image.fromarray((q.clip(0,1)*255+.5).astype('uint8')).save(D+f'deep-{v}-hero.png')

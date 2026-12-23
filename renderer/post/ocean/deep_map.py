# the game view: map.py <v> -> deep-<v>-map.png   (sprites from the folder above this one)
import sys, json; import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import sea
from sea import *
from PIL import ImageFilter
O=out('deep'); W,H,T=1280,420,170; S=int(.75*T)
v=sys.argv[1]
def spr(n): return Image.open(O+'w/'+n+'.png').convert('RGBA')
def lamps(n):
    m=json.load(open(O+'w/'+n+'.geom.json'))['marks']; return [((m[k][0]-.5)*S,(m[k][1]-.5)*S) for k in ('lamp0','lamp1') if k in m]
wb,wr,ha=f'warbot-{v}-0',f'warbot-{v}-1',f'hauler-{v}-0'
units=[(None,86,92,0),(ha,262,214,0),(wb,452,98,0),(wb,452,330,0),(wb,628,214,0),(wr,1086,112,180),(wr,1160,316,180)]
g=sea_ground(W,H,T,31); a=np.asarray(g).astype('float32')/255
base=np.asarray(water(g,[(W*.45,H*.5,760,(120,200,215),.10)],1.12)).astype('float32')/255
yy,xx=np.mgrid[0:H,0:W].astype('float32'); lit=np.zeros((H,W,3),'float32'); haze=np.zeros((H,W,3),'float32')
ss=lambda e0,e1,x:(lambda t:t*t*(3-2*t))(np.clip((x-e0)/(e1-e0),0,1))
for n,x,y,r in units:
    if not n: continue
    s=-1 if r else 1
    for i,(lx,ly) in enumerate(lamps(n)):
        px,py=x+s*lx,y+s*ly; dx,dy=(xx-px)*s,yy-py; d=np.hypot(dx,dy)+1e-3; toe=.05*(1 if ly*s>0 else -1); an=np.arctan2(dy,dx)-toe
        cone=1-ss(.17,.40,np.abs(an)); cone*=(dx>-2); t=d/T
        lit+=(cone*ss(.02,.55,t)*np.exp(-np.maximum(t-.35,0)*1.15)*(1-ss(1.35,2.1,t))*.95)[...,None]*np.array([.62,1.,.95],'float32')
        core=1-ss(.05,.30,np.abs(an)); core*=(dx>-2)
        haze+=(core*np.exp(-t*2.3)*(1-ss(1.2,2.0,t))*.17)[...,None]*np.array([.45,1.,.95],'float32')
lit=1.25*(1-np.exp(-lit*1.05)); out=base+a*lit*.92+lit*np.array([.012,.026,.028],'float32')
n1=sea._noise(W,H,46,5); out*=(.9+.2*n1[...,None])
im=Image.fromarray((out.clip(0,1)*255).astype('uint8'))
def silt(im,x,y,s,seed): # a wisp of silt hanging behind the tracks, drawn out along the way it came
    q=np.asarray(im).astype('float32')/255; m=np.zeros((H,W),'float32'); R=np.random.RandomState(seed)
    for side in (-1,1):
        for j in range(14):
            t=j/13; cx=x-s*(S*.40+t*S*.95); cy=y+side*S*(.235-.05*t)+R.randn()*3*(1+t*2); w=6+17*t; m+=np.exp(-(((xx-cx)/(w*1.9))**2+((yy-cy)/w)**2))*(.30*(1-t)**.9)
    def st(cell,sd): # noise stretched along x
        z=sea._noise(W//3+8,H,cell,sd); return np.asarray(Image.fromarray((z*255).astype('uint8')).resize((W,H),Image.BICUBIC)).astype('float32')/255
    nz=st(16,seed)*.5+st(9,seed+1)*.3+sea._noise(W,H,9,seed+2)*.2; m=np.clip(m*(nz*1.5-.12),0,.5)[...,None]
    return Image.fromarray(((q*(1-m)+np.array([.30,.45,.45])*m).clip(0,1)*255).astype('uint8'))
for i,(n,x,y,r) in enumerate(units):
    if n: im=silt(im,x,y,-1 if r else 1,40+i)
for n,x,y,r in units:
    im=im.convert('RGB'); put(im,spr(n) if n else sprite('tod/night/bots/warbot@0-f0'),x,y,S,r,.6,(5,7))
q=np.asarray(im).astype('float32')/255; q=1-(1-q)*(1-haze.clip(0,.8)); im=Image.fromarray((q.clip(0,1)*255).astype('uint8'))
fl=[]
for n,x,y,r in units:
    if n: fl+=[(x+(-1 if r else 1)*(lx+3),y+(-1 if r else 1)*ly,15,(215,255,245),.55) for lx,ly in lamps(n)]
im=glow(im,fl)
im=bubbles(im,[(x-(S*.40 if not r else -S*.40),y-6,8,4,(-34 if not r else 34),-30) for n,x,y,r in units if n],11)
# specks of marine snow, brighter in the light
R=np.random.RandomState(3); q=np.asarray(im).astype('float32')/255; sn=np.zeros((H,W),'float32')
for _ in range(420): sn[R.randint(H),R.randint(W)]=R.rand()**2*1.6
sn=np.asarray(Image.fromarray((sn.clip(0,1)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(.7))).astype('float32')/255*2.2
q=q+sn[...,None]*(np.array([.10,.16,.17])+lit*.55); vg=1-.28*ss(.62,1.15,np.hypot((xx-W/2)/(W/2),(yy-H/2)/(H/2)*.8)); q*=vg[...,None]
Image.fromarray((q.clip(0,1)*255).astype('uint8')).save(O+f'deep-{v}-map.png')

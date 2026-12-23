# game view composite: python3 comp.py <look> <state> [srcname] -> ../pdome-<look>-<state>.png
import sys, json, numpy as np
import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from sea import *
from sea import _noise
D=out('pdome'); W,H,T=1280,1120,128
v,st=sys.argv[1],sys.argv[2]; n=f'{v}-{st}'; dst=sys.argv[3] if len(sys.argv)>3 else D+f'pdome-{v}-{st}.png'
def L(k):
    a=np.asarray(Image.open(f'{D}w/{n}.{k}.png').convert('RGB')).astype('float32')/255
    s=a.shape[1]//W; return a.reshape(H,s,W,s,3).mean((1,3)) if s>1 else a
def layer(k,w): k,w=L(k),L(w); return k,np.clip(1-(w-k).mean(2,keepdims=True),0,1)
def blur(a,r): 
    f=4 if r>12 else 1; im=[Image.fromarray(a[...,c].astype('float32'),'F') for c in range(3)]
    if f>1: im=[i.resize((W//f,H//f),Image.BOX) for i in im]
    # (gaussian on float: three box passes)
    def g(x,r):
        for _ in range(3):
            for ax in (0,1):
                k=max(1,int(r*1.0)); p=np.pad(x,[(k+1,k) if i==ax else (0,0) for i in (0,1)],mode='constant'); c=np.cumsum(p,ax); m=x.shape[ax]
                x=(np.take(c,range(2*k+1,2*k+1+m),ax)-np.take(c,range(0,m),ax))/(2*k+1)
        return x
    o=[g(np.asarray(i),r/f) for i in im]
    if f>1: o=[np.asarray(Image.fromarray(i.astype('float32'),'F').resize((W,H),Image.BICUBIC)) for i in o]
    return np.stack(o,-1)
geo=json.load(open(f'{D}w/{n}.geom.json'))['marks']; mk=lambda k:(geo[k][0]*W,geo[k][1]*H)
PX=lambda x,z,y=0:(640+12.8*x, .52*H+12.8*(z*.8387-y*.5446))
TEAM=(56,212,255); live=st!='flooded'; crack=st=='cracked'; flood=st=='flooded'
# ---- the sea bed, lit by the dome
g=sea_ground(W,H,T,seed=3)
wk={'whole':1,'cracked':.62,'flooded':0}[st]; lamps=[]
cx,cy=PX(0,0)
if wk: lamps+=[(cx,cy,640,(255,178,104),.45*wk)]
for i,(dx,dz) in enumerate([(47,0),(0,46),(-47,0),(0,-46)]): lamps.append((*PX(dx,dz),190,(120,215,255),.62 if live else .4))
for a in range(45,360,90): lamps.append((*PX(41*np.cos(np.radians(a)),41*np.sin(np.radians(a))),230,(255,150,70) if crack else (110,205,240),.34 if live else .10))
if crack: lamps+=[(cx,cy,640,(255,120,40),.16)]
if flood: lamps+=[(cx,cy,600,(60,165,190),.16)]
yy,xx=np.mgrid[0:H,0:W].astype('float32')
def add(im,a): return 1-(1-im)*(1-np.clip(a,0,1))
gr=np.asarray(g).astype('float32')/255
im=np.asarray(water(g,lamps,depth=1.3)).astype('float32')/255
if wk: # the lattice's shadow in the light it throws
    s=L('spill'); f=np.clip((np.sqrt(((xx-cx)/12.8)**2+((yy-cy)/10.73)**2)-36)/34,0,1)[...,None]; s=blur(s,4)*(1-f)+blur(s,12)*f; s=s*(1-f*.55)*(1-f)**.6; im=add(im,gr*s*(.36 if v=='b' else .5)*wk*np.array([1,.80,.56]))
    rr=np.sqrt(((xx-cx)/12.8)**2+((yy-cy-6)/10.73)**2)[...,None]; hal=np.exp(-np.clip(rr-36.5,0,None)/7.5)*np.clip((rr-20)/14,0,1); im=add(im,gr*hal*.85*wk*np.array([1.,.66,.36]))
# ---- under
u,ua=layer('uk','uw'); im=u+im*(1-ua)
P=Image.fromarray((im.clip(0,1)*255).astype('uint8'))
# ---- the buildings
def tone(s,m,ga=1.0,lift=0):
    a=np.asarray(s).astype('float32')/255; a[...,:3]=np.clip(np.power(a[...,:3],ga)*np.array(m)+lift,0,1); return Image.fromarray((a*255).astype('uint8'),'RGBA')
def stand(s,x,z,w,sh=.5):
    px,py=PX(x,z); s2=int(w*T); put(P,s,px,py+(.5-.615)*s2,s2,sh=sh,off=(5,7))
B=[('smelter',-18.5,-9.5,1.4),('fab',18.5,-9.5,1.4),('lander',0,0,2.4),('foundry',-18.5,9.5,1.4),('smelter',18.5,9.5,1.4)]
def warm(s,m,k=1.0):
    a=np.asarray(s).astype('float32')/255; c=a[...,:3]; sat=(c.max(2,keepdims=True)-c.min(2,keepdims=True))/np.maximum(c.max(2,keepdims=True),.05); cool=np.clip((c[...,2:3]-c[...,0:1])*3,0,1); w=1-cool*np.clip(sat*1.6,0,1)
    a[...,:3]=np.clip(c*(np.array(m)*w+(1-w)*1.12)*k,0,1); return Image.fromarray((a*255).astype('uint8'),'RGBA')
def drown(s,k=1):
    a=np.asarray(s).astype('float32')/255; l=a[...,:3].mean(2,keepdims=True); c=np.minimum(a[...,:3]*.35+l*.65,.8)**1.15; c=c*np.array([.24,.50,.56])*k+np.array([.008,.03,.04]); a[...,:3]=np.clip(c,0,1); return Image.fromarray((a*255).astype('uint8'),'RGBA')
for b,x,z,w in B:
    if live: s=warm(sprite(f'buildings/{b}@0'),(1.04,.90,.72) if st=='whole' else (.88,.70,.54))
    else:
        if b=='lander': s=tone(sprite('tod/night/buildings/lander@0'),(.86,1,1.0))
        else: s=drown(sprite(f'buildings/{b}@0'),.9)
    stand(s,x,z,w)
im=np.asarray(P).astype('float32')/255
def add(im,a): return 1-(1-im)*(1-np.clip(a,0,1))
yy,xx=np.mgrid[0:H,0:W].astype('float32')
def ell(x,y,rx,ry,c,k): d=((xx-x)/rx)**2+((yy-y)/ry)**2; return np.exp(-d*2.2)[...,None]*np.array(c,'float32')/255*k
if live: # warm air
    im=im*(1+ell(cx,cy,430,360,(255,200,130),.22*wk)); im=add(im,ell(cx,cy-20,420,340,(255,170,90),.085*wk))
if v=='c' and live: im=im*(1+ell(cx,cy,430,360,(255,120,-60),.16))
if v=='b' and live:
    x_,y_=mk('lamp'); im=add(im,(ell(x_,y_+22,150,120,(255,196,120),.42)+ell(x_,y_+30,70,50,(255,226,170),.30))*wk)
ugl=L('ug'); im=add(im,blur(ugl,3)*.55+blur(ugl,14)*.75)
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'fx_in.py')).read())
# ---- over
o,oa=layer('ok','ow'); im=o+im*(1-oa)
ogl=L('og'); im=add(im,blur(ogl,3)*.5+blur(ogl,13)*.7)
P=Image.fromarray((im.clip(0,1)*255).astype('uint8'))
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'fx_out.py')).read())
# ---- the squad by the south gate
for k,(x,y,r) in enumerate([(772,1066,172),(868,1050,168),(962,1026,163)]):
    put(P,tone(sprite('tod/night/bots/warbot@0-f0'),(1.25,1.25,1.25)),x,y,.6*T,rot=180-r+180 if False else r,sh=.6)
P=glow(P,[(x-62,y-10,40,(150,225,255),.26) for x,y,r in [(772,1066,172),(868,1050,168),(962,1026,163)]])
# grade: the corners fall into the dark
im=np.asarray(P).astype('float32')/255; d=np.sqrt(((xx-cx)/900)**2+((yy-cy)/800)**2); im=im*np.clip(1.12-.42*d**2,.45,1.08)[...,None]
Image.fromarray((im.clip(0,1)*255).astype('uint8')).save(dst); print(dst)

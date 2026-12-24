"""The Cargo Sub's concept picture, as from the game's camera. python3 cargo_map.py <v>
(reads the renders <v>0, <v>1 and <v>e in out/cargosub/w, the Pike's sprite and the Dry Suit Hauler's)"""
import sys, json, os, numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from sea import *; from sea import _noise
from sub_top import fin
v=sys.argv[1]; HERE=out('cargosub')+'w/'
W,H,T=1280,420,170
sp={k:fin(HERE+v+k) for k in ('0','1','e')}; sp['p']=sp['0']; mk=json.load(open(HERE+v+'0.geom.json'))['marks']   # loaded, red, empty, set down (lamp dimmed)
pike=Image.open(out('sub')+'sub-b-0.png').convert('RGBA'); haul=Image.open(out('deep')+'w/hauler-b-0.png').convert('RGBA')
def ext(s):
    a=np.asarray(s.getchannel('A'))>150; x=np.where(a.any(0))[0]; return x[0],x[-1]
def frame(s,tiles): x0,x1=ext(s); return tiles*T*s.width/(x1-x0+1)      # the frame that makes her that many tiles long
F=frame(sp['0'],1.6); FP=frame(pike,1.5)
A=(196,108); B=(628,112); R=(1090,150); D=(520,318); K=(980,338); HA=[(742,268,192),(258,334,-12)]
P=lambda c,m,f=1:(c[0]+(mk[m][0]-.5)*F*f, c[1]+(mk[m][1]-.5)*F*f)
g=sea_ground(W,H,T,{'a':21,'b':26,'c':33}[v]); C=(150,225,245); RD=(255,150,160); WM=(255,214,160)
la,lb,lr,ld=P(A,'lamp'),P(B,'lamp',-1),P(R,'lamp',-1),P(D,'lamp'); lk=(K[0]+.452*FP,K[1])
lamps=[]
for p,d,k in ((la,1,1.),(lb,-1,1.),(lr,-1,1.),(lk,1,.8)): lamps+=[(p[0]+d*112,p[1]+42,146,(255,236,205),.78*k),(p[0]+d*56,p[1]+34,118,(200,235,245),.34*k)]
for c,col in ((A,C),(B,C),(R,RD),(K,C)): lamps+=[(c[0],c[1]+44,200,col,.44)]
lamps+=[(D[0],D[1],190,C,.42),(D[0]-20,D[1]-6,150,WM,.28),(ld[0]+46,ld[1],90,(255,236,205),.55)]+[(x,y,92,C,.5) for x,y,_ in HA]
im=water(g,lamps,.92)
a=np.asarray(im).astype('float32')/255; yy,xx=np.mgrid[0:H,0:W].astype('float32')
# the haulers' own lamps
def hl(x,y,rot):
    m=[(104,-36),(104,36)]; r=np.deg2rad(rot); o=np.zeros((H,W),'float32')
    for lx,ly in m:
        k=.75*T/256; px=x+k*(lx*np.cos(r)+ly*np.sin(r)); py=y+k*(-lx*np.sin(r)+ly*np.cos(r)); dx=(xx-px)*np.cos(r)-(yy-py)*np.sin(r); dy=(xx-px)*np.sin(r)+(yy-py)*np.cos(r); t=np.hypot(dx,dy)/T; an=np.abs(np.arctan2(dy,dx+1e-4)); c=np.clip((.42-an)/.24,0,1); o+=c*c*(3-2*c)*np.clip(t/.4,0,1)*np.exp(-np.maximum(t-.2,0)*2.0)*np.clip((1.25-t)/.5,0,1)
    return o
ga=np.asarray(g).astype('float32')/255; hz=np.zeros((H,W),'float32')
for q in HA: hz+=hl(*q)
a=a+ga*(hz*.75)[...,None]*np.array([.62,1.,.95],'float32')+(hz*.02)[...,None]*np.array([.5,1.,1.])
im=Image.fromarray((a.clip(0,1)*255).astype('uint8'))
def shadow(im,s,c,rot,off,k,bl,FF):
    n=int(FF); q=s.resize((n,n),Image.LANCZOS).rotate(rot,Image.BICUBIC); al=q.getchannel('A').point(lambda t:int(max(0,t-60)*255/195*k)); lay=Image.new('L',im.size,0); lay.paste(al,(int(c[0]-n/2+off[0]),int(c[1]-n/2+off[1]))); sh=Image.new('RGBA',im.size,(1,6,10,0)); sh.putalpha(lay.filter(ImageFilter.GaussianBlur(bl))); o=im.convert('RGBA'); o.alpha_composite(sh); return o.convert('RGB')
off=(30,58)
im=shadow(im,sp['0'],A,0,off,.74,9,F); im=shadow(im,sp['e'],B,180,off,.74,9,F); im=shadow(im,sp['1'],R,180,off,.74,9,F); im=shadow(im,pike,K,0,(26,50),.7,9,FP); im=shadow(im,sp['p'],D,0,(5,8),.85,5,F); im=shadow(im,sp['p'],D,0,(2,3),.6,2,F)
for x,y,r in HA: put(im,haul,x,y,.75*T,r,.65,(5,7))
# beams through the silt, wash behind the screws
a=np.asarray(im).astype('float32')/255; add=np.zeros((H,W,3),'float32'); nz=_noise(W,H,46,21)*.6+_noise(W,H,17,22)*.4
for p,d,k in ((la,1,1.),(lb,-1,1.),(lr,-1,1.),(lk,1,.9),(ld,1,.45)):
    s=(xx-p[0])*d; e=(yy-p[1]-s*.10)/(7+np.maximum(s,0)*.30); add+=((s>0)*(np.exp(-e**4)*.6+np.exp(-(e*2.2)**2)*.6)*np.exp(-np.maximum(s,0)/95)*.5*k*(.55+.9*nz))[...,None]*np.array([.80,.95,.98],'float32')
np_=[k for k in mk if k.startswith('prop')]; RW={'a':1.25,'b':.95,'c':1.45}[v]
ws=[(P(c,k,d),d,t,RW) for c,d,t in ((A,1,(.35,.80,.95)),(B,-1,(.35,.80,.95)),(R,-1,(.95,.55,.60))) for k in np_]+[((K[0]-.445*FP,K[1]),1,(.35,.80,.95),1.2)]
for (x,y),d,t,rw in ws:
    s=(x-xx)*d-4; e=(yy-y)/(12*rw+np.maximum(s,0)*.085); add+=((s>0)*np.exp(-e**2*1.2)*np.exp(-np.maximum(s,0)/95)*.75*np.clip((nz-.25)*2.2,0,1.3))[...,None]*(np.array([.30,.50,.56],'float32')*.75+np.array(t,'float32')*.25)
im=Image.fromarray(((1-(1-a)*(1-np.clip(add,0,1)))*255).astype('uint8'))
r=np.random.RandomState(7); S4=4; bl=Image.new('RGBA',(W*S4,H*S4),(0,0,0,0)); bd=ImageDraw.Draw(bl)
def bub(x,y,q,al,big):
    x,y,q=x*S4,y*S4,q*S4
    if big: bd.ellipse((x-q,y-q,x+q,y+q),fill=(140,210,228,al//5),outline=(196,236,246,al),width=max(2,int(q*.22))); bd.ellipse((x-q*.55,y-q*.6,x-q*.1,y-q*.15),fill=(240,253,255,al))
    else: bd.ellipse((x-q,y-q,x+q,y+q),fill=(188,232,243,al))
for (x0,y0),dd,_,rw in ws:
    w0=8.5*rw; m=int((330 if len(np_)==1 or rw==1.2 else 210))
    for i in range(m):
        t=r.exponential(50)
        if t>185: continue
        side=r.choice([-1,1]); e=(side*(.75+.25*r.rand()) if r.rand()<.55 else r.uniform(-1,1))*(w0+t*.055)+r.randn()*(.6+t*.02); bub(x0-dd*(5+t),y0+e-t*.02,.45+r.rand()**2*.9,int(215*np.exp(-t/120)*r.uniform(.45,1)),False)
    for i in range(15 if len(np_)==1 else 10): t=r.uniform(6,160); bub(x0-dd*(5+t),y0+r.uniform(-1,1)*(w0*.9+t*.07),1.5+r.rand()*1.9,int(205*np.exp(-t/190)),True)
im=im.convert('RGBA'); im.alpha_composite(bl.resize((W,H),Image.LANCZOS))
def sub(s,c,rot,FF): n=int(FF); im.alpha_composite(s.resize((n,n),Image.LANCZOS).rotate(rot,Image.BICUBIC),(int(c[0]-n/2),int(c[1]-n/2)))
sub(sp['p'],D,0,F); sub(pike,K,0,FP); sub(sp['0'],A,0,F); sub(sp['e'],B,180,F); sub(sp['1'],R,180,F)
im=glow(im.convert('RGB'),[(la[0]+4,la[1],46,(205,238,250),.75),(lb[0]-4,lb[1],46,(205,238,250),.75),(lr[0]-4,lr[1],46,(205,238,250),.75),(lk[0]+4,lk[1],44,(205,238,250),.7),(ld[0]+3,ld[1],30,(205,238,250),.45)])
im=bubbles(im,[(D[0]-.49*F,D[1]-14,6,4,-14,-34),(HA[0][0]+66,HA[0][1]-14,6,3,18,-26),(HA[1][0]-66,HA[1][1]-10,6,3,-16,-28)],11)
im=im.filter(ImageFilter.UnsharpMask(1,40,2)); im.save(out('cargosub')+f'cargosub-{v}-map.png')

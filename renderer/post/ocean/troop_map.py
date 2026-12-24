"""The Troop Sub's concept picture, as from the game's camera. python3 troop_map.py <v>
(reads the renders <v>0, <v>1 and <v>m, set down with its ramp open, in out/troopsub/w, the Pike's sprite and the Dry Suit Warbot's)"""
import sys, json, os, numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from sea import *; from sea import _noise
from sub_top import fin
v=sys.argv[1]; D=out('troopsub')+'w/'
W,H,T=1280,420,170
jl=lambda n:json.load(open(D+n+'.geom.json'))
s0,s1,sm=fin(D+v+'0'),fin(D+v+'1'),fin(D+v+'m'); mk=jl(v+'0')['marks']; mg=jl(v+'0')['margins']; F=int(round(1.8*T/(1-mg['left']-mg['right'])))
pike=Image.open(out('sub')+'sub-b-0.png').convert('RGBA'); PF=int(1.6*T); wb=Image.open(out('deep')+'warbot-b-0.png').convert('RGBA'); S=int(.75*T)
pmk=json.load(open(out('sub')+'w/b0.geom.json'))['marks']; wmk=json.load(open(out('deep')+'w/warbot-b-0.geom.json'))['marks']
# where everything is: the runner, the one set down, the red one, the Pike, the robots (x, y, turn: degrees clockwise)
LAY={'a':dict(L=(196,112),M=(452,288),R=(1078,118),P=(1124,346),W=[(650,289,0),(786,252,-16),(884,342,14)],seed=3),
     'b':dict(L=(192,104),M=(628,282),R=(1082,118),P=(1112,344),W=[(558,132,-90),(452,72,-128),(676,74,-46)],seed=8),
     'c':dict(L=(196,120),M=(792,284),R=(1076,122),P=(1122,352),W=[(584,285,180),(446,330,170),(306,350,194)],seed=14)}[v]
L_,M_,R_,P_,WB=LAY['L'],LAY['M'],LAY['R'],LAY['P'],LAY['W']
P=lambda c,m,f=1,k=mk,Z=F:(c[0]+(k[m][0]-.5)*Z*f, c[1]+(k[m][1]-.5)*Z*f)
yy,xx=np.mgrid[0:H,0:W].astype('float32'); C=(150,225,245); RD=(255,150,160)
ss=lambda e0,e1,x:(lambda t:t*t*(3-2*t))(np.clip((x-e0)/(e1-e0),0,1))
g=sea_ground(W,H,T,LAY['seed']); lp=P(L_,'lamp'); rp=P(R_,'lamp',-1); ml=P(M_,'lamp'); pl=P(P_,'lamp',1,pmk,PF)
lamps=[(lp[0]+118,lp[1]+40,150,(255,236,205),.8),(lp[0]+60,lp[1]+36,120,(200,235,245),.35),(L_[0]-10,L_[1]+44,235,C,.5),(rp[0]-118,rp[1]+40,150,(255,236,205),.8),(rp[0]-60,rp[1]+36,120,(200,235,245),.35),(R_[0]+10,R_[1]+44,235,RD,.42),
       (M_[0],M_[1],230,C,.34),(ml[0]+70,ml[1],130,(255,236,205),.62),(P_[0],P_[1]+30,170,C,.36),(pl[0]+70,pl[1]+20,100,(255,236,205),.45)]
if v=='c': lamps.append((M_[0]-.44*F,M_[1],110,(255,214,165),.5))
im=water(g,lamps,.92)
# the robots' headlamps on the sand
a=np.asarray(g).astype('float32')/255; q=np.asarray(im).astype('float32')/255; lit=np.zeros((H,W,3),'float32'); haze=np.zeros((H,W,3),'float32'); wl=[]
for x,y,r in WB:
    t=np.deg2rad(r); c,s=np.cos(t),np.sin(t)
    for k in ('lamp0','lamp1'):
        if k not in wmk: continue
        lx,ly=(wmk[k][0]-.5)*S,(wmk[k][1]-.5)*S; px,py=x+c*lx-s*ly,y+s*lx+c*ly; wl.append((px,py)); dx=(xx-px)*c+(yy-py)*s; dy=-(xx-px)*s+(yy-py)*c; d=np.hypot(dx,dy)+1e-3; toe=.05*(1 if ly>0 else -1); an=np.arctan2(dy,dx)-toe; t_=d/T
        cone=(1-ss(.17,.40,np.abs(an)))*(dx>-2); lit+=(cone*ss(.02,.55,t_)*np.exp(-np.maximum(t_-.35,0)*1.5)*(1-ss(1.0,1.6,t_))*.85)[...,None]*np.array([.62,1.,.95],'float32')
        core=(1-ss(.05,.30,np.abs(an)))*(dx>-2); haze+=(core*np.exp(-t_*2.6)*(1-ss(.9,1.5,t_))*.15)[...,None]*np.array([.45,1.,.95],'float32')
q=q+a*lit*.85; im=Image.fromarray((q.clip(0,1)*255).astype('uint8'))
def shadow(im,s,c,rot,off,k,bl,Z): # `off` = how far below her it falls
    q=s.resize((Z,Z),Image.LANCZOS).rotate(rot,Image.BICUBIC); a=q.getchannel('A').point(lambda t:int(max(0,t-60)*255/195*k)); sh=Image.new('RGBA',im.size,(1,6,10,0)); lay=Image.new('L',im.size,0); lay.paste(a,(int(c[0]-Z/2+off[0]),int(c[1]-Z/2+off[1]))); sh.putalpha(lay.filter(ImageFilter.GaussianBlur(bl))); o=im.convert('RGBA'); o.alpha_composite(sh); return o.convert('RGB')
im=shadow(im,s0,L_,0,(34,62),.74,10,F); im=shadow(im,s1,R_,180,(34,62),.74,10,F); im=shadow(im,pike,P_,0,(24,40),.7,8,PF)
im=shadow(im,sm,M_,0,(0,0),.9,12,F); im=shadow(im,sm,M_,0,(6,9),.85,4,F)
def silt(im,m,seed,k=1.):
    n=_noise(W,H,40,seed)*.55+_noise(W,H,15,seed+1)*.45; m=np.clip(m*(n*1.9-.35),0,.62)[...,None]*k; q=np.asarray(im).astype('float32')/255; return Image.fromarray(((q*(1-m)+np.array([.27,.42,.44])*m).clip(0,1)*255).astype('uint8'))
# the silt she raised when she sat down, lying low round her
al=Image.new('L',(W,H),0); al.paste(sm.resize((F,F),Image.LANCZOS).getchannel('A'),(int(M_[0]-F/2),int(M_[1]-F/2))); ring=np.asarray(al.filter(ImageFilter.GaussianBlur(26))).astype('float32')/255; im=silt(im,ring*1.25,61,.8)
m=np.zeros((H,W),'float32')
for i,(x,y,r) in enumerate(WB[1:]): # and what the robots' tracks stir up behind them
    t=np.deg2rad(r); c,s=np.cos(t),np.sin(t)
    for sd in (-1,1):
        for j in range(9):
            u=j/8; d=-(S*.36+u*S*.55); cx,cy=x+c*d-s*sd*S*.23,y+s*d+c*sd*S*.23; w=6+13*u; m+=np.exp(-((xx-cx)**2+(yy-cy)**2)/w**2)*.34*(1-u)
im=silt(im,m,71)
# beams through the silt, the pale wash behind the screws
a=np.asarray(im).astype('float32')/255; add=np.zeros((H,W,3),'float32'); nz=_noise(W,H,46,21)*.6+_noise(W,H,17,22)*.4
for p,d,k,ln in ((lp,1,1,95),(rp,-1,1,95),(ml,1,.6,60),(pl,1,.6,70)):
    s=(xx-p[0])*d; e=(yy-p[1]-s*.10)/(7+np.maximum(s,0)*.30); add+=((s>0)*(np.exp(-e**4)*.6+np.exp(-(e*2.2)**2)*.6)*np.exp(-np.maximum(s,0)/ln)*.5*k*(.55+.9*nz))[...,None]*np.array([.80,.95,.98],'float32')
pr=[k for k in mk if k.startswith('prop')]; xs_=[mk[k][0] for k in pr]
def wk(k): return .28 if v=='c' and mk[k][0]>.5 else 1.
rad={'a':.72,'b':1.05,'c':.6}[v]/15*F
pt=(.35,.80,.95); jobs=[(P(L_,k,1),1,pt,rad,wk(k)) for k in pr]+[(P(R_,k,-1),-1,(.95,.55,.60),rad,wk(k)) for k in pr]+[(P(P_,k,1,pmk,PF),1,pt,1.07/15*PF,.55) for k in pmk if k.startswith('prop')]
if v=='b': jobs=[j for j in jobs if j[4]!=1.]+[j for i,j in enumerate([j for j in jobs if j[4]==1.]) if i%2==0]
for (x,y),d,t,rw,k in jobs:
    s=(x-xx)*d-4; e=(yy-y)/(rw*.95+np.maximum(s,0)*.085); add+=((s>0)*np.exp(-e**2*1.2)*np.exp(-np.maximum(s,0)/(95*k+5))*.80*k**.5*np.clip((nz-.25)*2.2,0,1.3))[...,None]*(np.array([.30,.50,.56],'float32')*.75+np.array(t,'float32')*.25)
im=Image.fromarray(((1-(1-a)*(1-np.clip(add,0,1)))*255).astype('uint8'))
r=np.random.RandomState(7); S4=4; bl=Image.new('RGBA',(W*S4,H*S4),(0,0,0,0)); bd=ImageDraw.Draw(bl)
def bub(x,y,q,al,big):
    x,y,q=x*S4,y*S4,q*S4
    if big: bd.ellipse((x-q,y-q,x+q,y+q),fill=(140,210,228,al//5),outline=(196,236,246,al),width=max(2,int(q*.22))); bd.ellipse((x-q*.55,y-q*.6,x-q*.1,y-q*.15),fill=(240,253,255,al))
    else: bd.ellipse((x-q,y-q,x+q,y+q),fill=(188,232,243,al))
nn={'a':2,'b':1,'c':3}[v]
for (x0,y0),dd,t_,rw,kk in jobs:
    w0=rw*.72
    for i in range(int(330*kk/nn**.5)):
        t=r.exponential(52*max(kk,.4))
        if t>190: continue
        side=r.choice([-1,1]); e=(side*(.75+.25*r.rand()) if r.rand()<.55 else r.uniform(-1,1))*(w0+t*.055)+r.randn()*(.6+t*.02); bub(x0-dd*(5+t),y0+e-t*.02,.45+r.rand()**2*.9,int(215*np.exp(-t/120)*r.uniform(.45,1)),False)
    for i in range(int(17*kk/nn**.4)):
        t=r.uniform(6,165*max(kk,.4)); bub(x0-dd*(5+t),y0+r.uniform(-1,1)*(w0*.9+t*.07),1.5+r.rand()*1.9,int(205*np.exp(-t/190)),True)
for i in range(26): # air let out of her tanks as she sat down
    x=M_[0]+r.uniform(-.36,.2)*F; y=M_[1]+r.choice([-1,1])*r.uniform(.13,.24)*F; bub(x,y-r.rand()*10,.9+r.rand()*1.9,170,True)
im=im.convert('RGBA')
def sub(s,c,rot,Z): im.alpha_composite(s.resize((Z,Z),Image.LANCZOS).rotate(rot,Image.BICUBIC),(int(c[0]-Z/2),int(c[1]-Z/2)) if c[0]>Z/2 and c[1]>Z/2 else (0,0)) if c[0]>Z/2 and c[1]>Z/2 else over(s,c,rot,Z)
def over(s,c,rot,Z):
    q=s.resize((Z,Z),Image.LANCZOS).rotate(rot,Image.BICUBIC); l=Image.new('RGBA',im.size,(0,0,0,0)); l.paste(q,(int(c[0]-Z/2),int(c[1]-Z/2))); im.alpha_composite(l)
sub(sm,M_,0,F); im=im.convert('RGB')
for x,y,r_ in WB: put(im,wb,x,y,S,-r_,.62,(5,7))
q=np.asarray(im).astype('float32')/255; q=1-(1-q)*(1-haze.clip(0,.8)); im=Image.fromarray((q.clip(0,1)*255).astype('uint8')).convert('RGBA')
sub(pike,P_,0,PF)
im.alpha_composite(bl.resize((W,H),Image.LANCZOS)); sub(s0,L_,0,F); sub(s1,R_,180,F)
im=glow(im.convert('RGB'),[(lp[0]+4,lp[1],46,(205,238,250),.75),(rp[0]-4,rp[1],46,(205,238,250),.75),(ml[0]+3,ml[1],34,(205,238,250),.5),(pl[0]+3,pl[1],36,(205,238,250),.55)]+[(x,y,14,(215,255,245),.5) for x,y in wl])
im=im.filter(ImageFilter.UnsharpMask(1,40,2)); im.save(out('troopsub')+f'troopsub-{v}-map.png')

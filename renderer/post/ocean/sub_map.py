import sys, json, numpy as np
import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from sea import *
from sub_top import fin
v=sys.argv[1]; D=out('sub'); W,H,T=1280,420,170; F=1.6*T
if len(sys.argv)>2: s0,s1,sd=[fin(D+'w/'+v+k) for k in '01d']; mk=json.load(open(D+'w/'+v+'0.geom.json'))['marks']
else: s0,s1,sd=[Image.open(D+f'sub-{v}-{k}.png') for k in ('0','1','drift')]; mk=json.load(open(D+f'w/{v}0.geom.json'))['marks']
tp=[fin(D+'w/tp0'),fin(D+'w/tp1')]
L=(218,142); M=(655,296); R=(1062,150) if v!='b' else (1062,190)
if v=='b': L=(218,120); M=(640,290)
P=lambda c,m,f=1:(c[0]+(mk[m][0]-.5)*F*f, c[1]+(mk[m][1]-.5)*F*f)
g=sea_ground(W,H,T,{'a':3,'b':8,'c':14}[v]); C=(150,225,245); RD=(255,150,160)
lp=P(L,'lamp'); rp=P(R,'lamp',-1); wb=[(415,352),(868,318 if v!='b' else 92)]
im=water(g,[(lp[0]+118,lp[1]+40,150,(255,236,205),.8),(lp[0]+60,lp[1]+36,120,(200,235,245),.35),(L[0]-10,L[1]+40,215,C,.5),(rp[0]-118,rp[1]+40,150,(255,236,205),.8),(rp[0]-60,rp[1]+36,120,(200,235,245),.35),(R[0]+10,R[1]+40,215,RD,.42)]+[(x+14,y,95,C,.6) for x,y in wb]+[(M[0],M[1],150,C,.06)],.92)
def shadow(im,s,c,rot,off,k,bl=9):
    n=int(F); q=s.resize((n,n),Image.LANCZOS).rotate(rot,Image.BICUBIC); a=q.getchannel('A').point(lambda t:int(max(0,t-60)*255/195*k)); sh=Image.new('RGBA',im.size,(1,6,10,0)); lay=Image.new('L',im.size,0); lay.paste(a,(int(c[0]-n/2+off[0]),int(c[1]-n/2+off[1]))); sh.putalpha(lay.filter(ImageFilter.GaussianBlur(bl))); o=im.convert('RGBA'); o.alpha_composite(sh); return o.convert('RGB')
for x,y in wb: wbot=sprite('tod/night/bots/warbot@0-f0'); wa=np.asarray(wbot).astype('float32'); wa[...,:3]=255*(1-(1-wa[...,:3]/255)**1.5)+6*(wa[...,3:]>40); wbot=Image.fromarray(wa.clip(0,255).astype('uint8'),'RGBA'); put(im,wbot,x,y,.6*T,{415:-8}.get(x,-28),.6,(4,6))
off=(30,54); im=shadow(im,s0,L,0,off,.72); im=shadow(im,s1,R,180,off,.72); im=shadow(im,sd,M,0,(22,40),.5,8)
# the lamps' beams through the silt, and the pale wash behind the propellers
S=2; yy,xx=np.mgrid[0:H,0:W].astype('float32'); a=np.asarray(im).astype('float32')/255; add=np.zeros((H,W,3),'float32'); nz=0
from sea import _noise
nz=_noise(W,H,46,21)*.6+_noise(W,H,17,22)*.4
for p,d in ((lp,1),(rp,-1)):
    s=(xx-p[0])*d; e=(yy-p[1]-s*.10)/(7+np.maximum(s,0)*.30); add+=((s>0)*(np.exp(-e**4)*.6+np.exp(-(e*2.2)**2)*.6)*np.exp(-np.maximum(s,0)/95)*.5*(.55+.9*nz))[...,None]*np.array([.80,.95,.98],'float32')
np_=[k for k in mk if k.startswith('prop')]
for c,d,t in ((L,1,(.35,.80,.95)),(R,-1,(.95,.55,.60))):
    for k in np_:
        x,y=P(c,k,d); s=(x-xx)*d-4; e=(yy-y)/(12*(1.25 if v=='b' else 1)+np.maximum(s,0)*.085); add+=((s>0)*np.exp(-e**2*1.2)*np.exp(-np.maximum(s,0)/95)*.80*np.clip((nz-.25)*2.2,0,1.3))[...,None]*(np.array([.30,.50,.56],'float32')*.75+np.array(t,'float32')*.25)
im=Image.fromarray(((1-(1-a)*(1-np.clip(add,0,1)))*255).astype('uint8'))
# bubbles behind the propellers, the torpedo's thin trail
r=np.random.RandomState(7); S4=4; bl=Image.new('RGBA',(W*S4,H*S4),(0,0,0,0)); bd=ImageDraw.Draw(bl)
def bub(x,y,q,al,big):
    x,y,q=x*S4,y*S4,q*S4
    if big: bd.ellipse((x-q,y-q,x+q,y+q),fill=(140,210,228,al//5),outline=(196,236,246,al),width=max(2,int(q*.22))); bd.ellipse((x-q*.55,y-q*.6,x-q*.1,y-q*.15),fill=(240,253,255,al))
    else: bd.ellipse((x-q,y-q,x+q,y+q),fill=(188,232,243,al))
for c,dd in ((L,1),(R,-1)):
    for kk in np_:
        x0,y0=P(c,kk,dd); w0=8.5*(1.25 if v=='b' else 1); m=int(330/len(np_)**.5)
        for i in range(m):
            t=r.exponential(52); 
            if t>190: continue
            side=r.choice([-1,1]); e=(side*(.75+.25*r.rand()) if r.rand()<.55 else r.uniform(-1,1))*(w0+t*.055)+r.randn()*(.6+t*.02); bub(x0-dd*(5+t),y0+e-t*.02,.45+r.rand()**2*.9,int(215*np.exp(-t/120)*r.uniform(.45,1)),False)
        for i in range(int(17/len(np_)**.4)):
            t=r.uniform(6,165); bub(x0-dd*(5+t),y0+r.uniform(-1,1)*(w0*.9+t*.07),1.5+r.rand()*1.9,int(205*np.exp(-t/190)),True)
tb=P(L,{'a':'tube0','b':'tube2','c':'tube2'}[v]); tq=P(L,'tube'+{'a':'5','b':'3','c':'5'}[v]); y=max(tb[1],tq[1]); tx=max(tb[0],tq[0])+158
im=im.convert('RGBA'); im.alpha_composite(bl.resize((W,H),Image.LANCZOS)); im=im.convert('RGB')
o=Image.new('RGBA',(W*2,H*2),(0,0,0,0)); d=ImageDraw.Draw(o); r=np.random.RandomState(4)
for i in range(74):
    t=r.rand()**.8; x=tx-30-t*(tx-30-tq[0]-4); q=(.7+r.rand()*1.5)*2; yb=y+r.randn()*(1.0+2.6*t)-3*t; al=int(225*(1-.55*t)); d.ellipse((x*2-q,yb*2-q,x*2+q,yb*2+q),fill=(170,228,240,al//3),outline=(210,244,252,al),width=2 if q>3 else 1)
im=im.convert('RGBA'); im.alpha_composite(o.resize((W,H),Image.LANCZOS))
n=int(5/15*F); q=tp[0].resize((n,n),Image.LANCZOS); qs=Image.new('RGBA',im.size,(1,6,10,0)); la=Image.new('L',im.size,0); la.paste(q.getchannel('A').point(lambda t:int(max(0,t-80)*.9)),(int(tx-n/2+20),int(y-n/2+36))); qs.putalpha(la.filter(ImageFilter.GaussianBlur(4))); im.alpha_composite(qs); im.alpha_composite(q,(int(tx-n/2),int(y-n/2)))
n=int(F)
def sub(s,c,rot): im.alpha_composite(s.resize((n,n),Image.LANCZOS).rotate(rot,Image.BICUBIC),(int(c[0]-n/2),int(c[1]-n/2)))
dk=np.asarray(sd).astype('float32'); dk[...,:3]*=np.array([.70,.78,.84]); sub(Image.fromarray(dk.clip(0,255).astype('uint8'),'RGBA'),M,0); sub(s0,L,0); sub(s1,R,180)
im=glow(im.convert('RGB'),[(lp[0]+4,lp[1],46,(205,238,250),.75),(rp[0]-4,rp[1],46,(205,238,250),.75),(tx-32,y,20,(56,212,255),.6)])
im=im.filter(ImageFilter.UnsharpMask(1,40,2)); im.save(D+f'sub-{v}-map.png' if len(sys.argv)<3 else D+f'w/{v}m.png')

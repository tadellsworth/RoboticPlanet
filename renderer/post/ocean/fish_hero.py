# finish a hero shot: fish_hero.py <name in w/> <out.png> [k=v ...]   colour lost with distance, the beams, bloom, motes, bubbles, focus
import sys, json, sea
from fish_util import *
W_=sea.out('sea_fish')+'w/'
n,out=sys.argv[1],sys.argv[2]; P=dict(a.split('=') for a in sys.argv[3:]); f=lambda k,d: float(P.get(k,d))
J=hdr(W_+n+'.hdr.png'); H,W=J.shape[:2]; S=W/2560; q=np.asarray(Image.open(W_+n+'.depth.png').convert('RGB')).astype('float32'); d=(q[...,0]+q[...,1]/255)/255*120
vol=np.maximum(0,rs(blur(hdr(W_+n+'.vol.png'),1.4*max(.5,S)),W,H)); cam=json.loads(open(W_+n+'.cam.png','rb').read()); rng=np.random.default_rng(7)
yy,xx=np.mgrid[0:H,0:W].astype('float32'); u=xx/W-.5; v=yy/H-.5
d0=f('d0',10.5); r=np.maximum(0,d-d0)[...,None]; T=np.exp(-r*np.array([.085,.036,.034],'float32')*f('fog',1))
glow=np.exp(-((u-.05)**2/.12+(v+.06)**2/.07))[...,None]; amb=np.array([.0035,.030,.040],'float32')*(.25+1.0*glow)*f('amb',1)
V=n[2]; Mk=np.asarray(Image.open(W_+n+'.fish.png').convert('RGB')).astype('float32')/255; mf=np.clip(Mk[...,0:1],0,1); ml=np.clip(Mk[...,1:2],0,1)
# the shoal: no highlight burns out (its scales and eye stay to be seen), and the far ones are laid into the water they are in:
# colour and highlights together run to one soft tone, so they end as solid dull shapes and not as bright outlines
lm=J.max(2,keepdims=True)+1e-5; kn,mx=f('kn',{'a':.42,'b':.20,'c':.42}[V]),f('mx',{'a':1.45,'b':.55,'c':1.0}[V]); f0=ss(13.5,25,d)[...,None]; kn=kn*(1-.75*f0); mx=mx*(1-.80*f0); sl=np.where(lm>kn,kn+(mx-kn)*(1-np.exp(-(lm-kn)/(mx*1.7-kn))),lm); Jf=J*(sl/lm)
fa=(ss(13.5,30,d)*mf[...,0])[...,None]; Lf=Jf@np.array([.3,.5,.2],'float32'); sh=(Lf/(Lf+.16))[...,None]; TN={'a':([.018,.040,.046],[.13,.20,.205]),'b':([.021,.050,.058],[.010,.018,.020]),'c':([.040,.036,.034],[.20,.145,.115])}[V]
flat=np.array(TN[0],'float32')+np.array(TN[1],'float32')*sh; Jf=Jf*(1-fa*.86)+flat*fa*.86
J=J*(1-mf)+Jf*mf if V!='b' else np.where(ml>.02,J*(1-mf)+Jf*mf,J*(1-mf)+Jf*mf)
if V!='a': J=J*(1-ml)+hdr(W_+n+'.hdr.png')*ml*np.clip(1.15-ss(12,30,d)[...,None]*.85,0,1)
br=np.maximum(0,J.max(2,keepdims=True)-1.6); br=J*br/np.maximum(J.max(2,keepdims=True),1e-4); br=np.minimum(br,5)*T
im=J*T; oc=fa*{'a':.10,'b':.62,'c':.12}[V]*ss(.03,.12,vol[...,1]*f('vol',.155))[...,None]   # (a far dark body also hides the lit water behind it)
# focus: the big fish and the turn of the shoal are sharp, the far tail and the machine soften
foc=np.clip((d-f('f0',20))/18,0,1)*f('dof',1.7)*S*2
if f('dof',1.7)>0:
    a=blur(im,1.6*S*2); b=blur(im,3.4*S*2); k1=np.clip(foc/(1.6*S*2),0,1)[...,None]; k2=np.clip((foc-1.6*S*2)/(1.8*S*2),0,1)[...,None]; im=im*(1-k1)+(a*(1-k2)+b*k2)*k1
im=im+(amb*(1-np.exp(-r/13))+vol*np.array([.60,.98,.92],'float32')*f('vol',.155))*(1-oc)
bl=blur(br,6*S)*.35+blur(br,24*S)*.30+blur(br,90*S)*.22; im+=np.maximum(0,bl)*f('bloom',1)
# the lamps themselves, seen through water
for x,y,ds in cam['lamps']:
    e=np.hypot(xx-x*W,yy-y*H)/S; hal=np.exp(-(e/16)**2)*2.2+np.exp(-e/42)*.5+np.exp(-e/170)*.13; im+=hal[...,None]*np.array([.78,1.,.94],'float32')*f('flare',1)
# motes: bright where the beams pass, a trace elsewhere; a few big soft ones near the glass
L1=vol[...,1]*f('vol',.155); lay=np.zeros((H,W),'float32')
def dot(x,y,R,a,ring=0):
    x0,y0,x1,y1=int(x-R*2.5-2),int(y-R*2.5-2),int(x+R*2.5+3),int(y+R*2.5+3)
    if x0<0 or y0<0 or x1>=W or y1>=H: return
    X,Y=np.meshgrid(np.arange(x0,x1)-x,np.arange(y0,y1)-y); e=np.hypot(X,Y)/R
    if ring: m=np.exp(-((e-.84)/.15)**2)*(.35+.65*np.clip((-X*.6-Y*.5)/R,0,1)+.35*np.clip((X*.6+Y*.6)/R,0,1))+.06*(e<1)+1.6*np.exp(-(((X/R+.34)**2+(Y/R+.36)**2)/.018))
    else: m=np.exp(-e*e*1.4)
    lay[y0:y1,x0:x1]+=(m*a).astype('float32')
for _ in range(int(2600*f('motes',1))):
    x,y=rng.random()*W,rng.random()*H; z=rng.random(); dot(x,y,(1.1+2.0*z**5)*S*1.6,(.018+1.5*L1[int(y),int(x)])*rng.random()**2*1.1)
im+=lay[...,None]*np.array([.62,.95,.92],'float32'); lay[:]=0
for _ in range(int(26*f('motes',1))): dot(rng.random()*W,rng.random()*H,rng.uniform(8,26)*S,rng.uniform(.006,.022))
im+=lay[...,None]*np.array([.5,.95,1.],'float32'); lay[:]=0
bx,by,bd=cam['bot']
for k,(cx,cy,sp,nn,rm) in enumerate([(bx+.035,by-.05,.012,16,3.0),(bx+.055,by-.05,.010,10,2.6),(f('bubx',.10),f('buby',.70),.016,15,9.0)]):
    for i in range(nn):
        t=(i+rng.random())/nn; x=cx+np.sin(t*8+k)*.008*t+rng.normal()*sp*(.3+.7*t); y=cy-t*(.42 if k<2 else .62); R=(.45+.55*rng.random()**2)*rm*(.8+.5*t)*S*1.5; X0,Y0=int(np.clip(x*W,0,W-1)),int(np.clip(y*H,0,H-1)); dot(x*W,y*H,R,(.10+1.1*L1[Y0,X0])*rng.uniform(.6,1)*(1-.5*t),1)
im+=lay[...,None]*np.array([.7,1.,.98],'float32')
vig=np.clip(1-.62*np.clip(np.hypot(u*1.0,v*1.05)-.30,0,1)**1.25*1.7,0,1); top=ss(-.56,-.18,v)*.55+.45; im=im*(vig*top)[...,None]
o=l2s(tone(np.maximum(0,im)*f('exp',1.0))); o=o+(rng.normal(0,1,(H,W))*.007)[...,None]; o=np.clip(o,0,1)
if S>.6: o=o[:H//2*2,:W//2*2].reshape(H//2,2,W//2,2,3).mean((1,3))
Image.fromarray((np.clip(o,0,1)*255+.5).astype('uint8')).save(out)

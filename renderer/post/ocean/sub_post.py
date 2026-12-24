"""Finish a hero shot: water (colour lost with distance), the lamp's beam through silt, the propellers' wash and bubbles,
marine snow, bloom. python3 post.py <name> <out.png>   (reads <name>.beauty/.glow/.depth/.cam.png beside it)"""
import sys, json, numpy as np
from PIL import Image
n,out=sys.argv[1],sys.argv[2]
P=dict(a.split('=') for a in sys.argv[3:])
f=lambda k,d: float(P.get(k,d))
ld=lambda p:np.asarray(Image.open(p).convert('RGBA')).astype('float32')/255
s2l=lambda c: np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4); l2s=lambda c: np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,1e-6)**(1/2.4)-.055)
b=ld(n+'.beauty.png'); g=ld(n+'.glow.png')[...,:3]; dp=np.asarray(Image.open(n+'.depth.png').convert('RGB')).astype('float32')
cam=json.loads(open(n+'.cam.png','rb').read()); team=np.array([int(P.get('team','38d4ff')[i:i+2],16)/255 for i in (0,2,4)],'float32'); teamL=s2l(team)
H,W=b.shape[:2]; d=(dp[...,0]+dp[...,1]/255)/255*120; ident=dp[...,2]
def box(a,r):
    r=int(max(1,r)); 
    for ax in (0,1):
        p=[(0,0)]*a.ndim; p[ax]=(r+1,r); c=np.cumsum(np.pad(a,p,mode='edge'),axis=ax,dtype='float64')
        i1=[slice(None)]*a.ndim; i0=list(i1); i1[ax]=slice(2*r+1,None); i0[ax]=slice(0,-(2*r+1)); a=((c[tuple(i1)]-c[tuple(i0)])/(2*r+1)).astype('float32')
    return a
def blur(a,s):
    k=max(1,int(s/6)); 
    if k>1: h,w=a.shape[:2]; h2,w2=h//k*k,w//k*k; q=a[:h2,:w2].reshape(h2//k,k,w2//k,k,-1).mean((1,3))
    else: q=a.reshape(a.shape[0],a.shape[1],-1)
    r=s/k*.95
    for _ in range(3): q=box(q,r)
    if k>1:
        q=np.stack([np.asarray(Image.fromarray(q[...,i]).resize((w,h),Image.BICUBIC)) for i in range(q.shape[2])],2)
    return q.reshape(a.shape)
# rays
view=np.array(cam['cam']['view']).reshape(4,4).T; proj=np.array(cam['cam']['proj']).reshape(4,4).T; VP=proj@view; IV=np.linalg.inv(VP); eye=np.array(cam['cam']['pos'],'float32'); FY=cam['cam']['floor']
def rays(w,h):
    x=((np.arange(w)+.5)/w*2-1); y=1-(np.arange(h)+.5)/h*2; X,Y=np.meshgrid(x,y); q=np.stack([X,Y,np.full_like(X,.5),np.ones_like(X)],-1)@IV.T; q=q[...,:3]/q[...,3:]-eye; return (q/np.linalg.norm(q,axis=-1,keepdims=True)).astype('float32')
def proj2(p):
    q=np.concatenate([p,np.ones((len(p),1))],1)@VP.T; return np.stack([(q[:,0]/q[:,3]+1)/2*W,(1-q[:,1]/q[:,3])/2*H],1), np.linalg.norm(p-eye,axis=1)
rng=np.random.default_rng(5)
def vol(n,seed,cells):
    r=np.random.default_rng(seed); o=np.zeros((n,n,n),'float32'); 
    for c,k in cells:
        g=r.random((c,c,c)).astype('float32'); i=np.arange(n)*c/n; i0=i.astype(int); t=(i-i0).astype('float32'); t=t*t*(3-2*t); i1=(i0+1)%c
        a=g[i0]*(1-t)[:,None,None]+g[i1]*t[:,None,None]; a=a[:,i0]*(1-t)[None,:,None]+a[:,i1]*t[None,:,None]; a=a[:,:,i0]*(1-t)[None,None]+a[:,:,i1]*t[None,None]; o+=a*k
    return o
VN=vol(128,3,[(8,.5),(16,.3),(32,.2)])
def noise(p,s): q=(p*s*128/8).astype(int)&127; return VN[q[...,0],q[...,1],q[...,2]]
w2,h2=W//4,H//4; rd=rays(w2,h2); dd=np.asarray(Image.fromarray(np.where(ident>10,d,200)).resize((w2,h2),Image.BILINEAR))
scat=np.zeros((h2,w2,3),'float32')
c0=float(np.linalg.norm(eye)); 
def march(fn,t0,t1,n):
    o=np.zeros((h2,w2),'float32'); dt=(t1-t0)/n; j=rng.random((h2,w2)).astype('float32')
    for i in range(n):
        t=t0+(i+j)*dt; p=eye+rd*t[...,None]; o+=fn(p)*(t<dd)*dt
    return o
def sstep(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
beam=np.zeros((h2,w2),'float32')
if 'spot' in cam and f('beam',1)>0:
    A=np.array(cam['spot']['p'],'float32'); D=np.array(cam['spot']['d'],'float32'); ta=np.tan(cam['spot']['ang'])
    def fb(p):
        q=p-A; s=q@D; r=np.linalg.norm(q-s[...,None]*D,axis=-1); R=.38+np.maximum(s,0)*ta*.86; e=r/R
        return (s>0)*(np.exp(-(e*1.15)**4)*.55+np.exp(-(e*2.6)**2)*.8)*np.exp(-np.maximum(s,0)*.075)/(1+(np.maximum(s,0)/5.5)**1.6)*(.45+1.1*noise(p+[0,0,0],.55)**1.5*1.6)
    beam=march(fb,c0-15,c0+13,72)
    scat+=beam[...,None]*np.array([.62,.90,.95],'float32')*.24*f('beam',1)
wash=np.zeros((h2,w2),'float32'); 
props=[np.array(q if len(q)>4 else [*q,1.]) for q in cam['props']] if f('wash',1)>0 else []
for px,py,pz,pr,pk in props: # (pk: how hard this one pushes; a small one is a short wash)
    def fw(p):
        s=px-.3-p[...,0]; r=np.hypot(p[...,1]-py-.012*s*s*.25,p[...,2]-pz); R=pr*(.92+.10*np.maximum(s,0)); e=r/R
        nn=noise(p*np.array([.55,1,1],'float32')+[pz*3,0,0],.9)*.6+noise(p*np.array([.8,1.6,1.6],'float32')+3,2.2)*.4
        return (s>0)*np.exp(-(e*1.05)**3)*np.clip((nn-.32)*2.6,0,1.6)*np.exp(-np.maximum(s,0)*(f('fade',.13) if pk>=.5 else .6))*sstep(0,.8,s)*pk
    wash+=march(fw,c0-14,c0+22,72)
if len(props):
    scat+=wash[...,None]*(np.array([.10,.22,.26],'float32')*.42+teamL*.10)
# water over the picture
J=s2l(b[...,:3]); a=b[...,3:4]; k=np.array([.060,.021,.017],'float32')*f('fog',1); dw=np.where(ident>10,d,90.); r2=np.maximum(0,dw-(c0-9))
T=np.exp(-r2[...,None]*k*np.where(ident[...,None]>200,.55,1.)); fade=np.exp(-r2[...,None]*np.array([.075,.05,.045],'float32')*np.where(ident[...,None]>200,.35,1.))
yy,xx=np.mgrid[0:H,0:W].astype('float32'); u=xx/W-.5; v=yy/H-.5
amb=np.array([.0030,.0215,.0310],'float32')*f('amb',1); gl=np.exp(-((u+.02)**2/.16+(v+.02)**2/.10))[...,None]
AW=amb*(.22+1.35*gl)
# the floor only shows where the sub's own light reaches it: a pool round her, the lamp's pool ahead, then the dark
wp=rays(w2,h2)*np.asarray(Image.fromarray(np.where(ident>10,d,90.)).resize((w2,h2),Image.BILINEAR))[...,None]+eye
rr=np.hypot(wp[...,0]-.8,wp[...,2]*1.05)/f('pool',8.5); near=.10+1.0*np.exp(-rr**2.2)
if 'spot' in cam:
    L0=np.array(cam['spot']['p']); D0=np.array(cam['spot']['d']); s0=(FY-L0[1])/D0[1]; hx=L0+D0*s0; near=near+.9*np.exp(-(((wp[...,0]-hx[0]-.6)/5.)**2+((wp[...,2]-hx[2])/3.6)**2))
near=np.asarray(Image.fromarray(near.astype('float32')).resize((W,H),Image.BICUBIC))[...,None]
im=J*a*np.where(ident[...,None]>200,T,fade*near)+AW*(1-np.exp(-r2/14.))[...,None]*np.where(ident>10,.75,1.)[...,None]
up=lambda q:np.stack([np.asarray(Image.fromarray(q[...,i]).resize((W,H),Image.BICUBIC)) for i in range(3)],2)
im+=np.maximum(0,up(blur(scat,1.6)))
S=W/2560
# bubbles: spirals off the blade tips, loose froth, a few big ones wobbling up; hidden by what stands in front
layer=np.zeros((H,W,3),'float32')
def dots(p,r,c,al,ring=True):
    q,di=proj2(p); fpx=proj[1,1]*H/2
    for (x,y),dist,rr,aa,cc in zip(q,di,r,al,c):
        R=rr*fpx/dist; x0,y0=int(x-R*2-2),int(y-R*2-2); x1,y1=int(x+R*2+3),int(y+R*2+3)
        if x0<0 or y0<0 or x1>=W or y1>=H: continue
        if ident[int(y),int(x)]>10 and d[int(y),int(x)]<dist-.05: continue
        X,Y=np.meshgrid(np.arange(x0,x1)-x,np.arange(y0,y1)-y); e=np.hypot(X,Y)/R
        if R<2.2*S*1.6 or not ring: m=np.exp(-e*e*1.3)
        else: m=np.exp(-((e-.86)/.17)**2)*(.55+.45*np.clip(-(X*.5+Y)/R,-1,1))+.13*(e<1)+1.5*np.exp(-(((X/R+.32)**2+(Y/R+.38)**2)/.025))+.4*np.exp(-(((X/R-.3)**2+(Y/R-.4)**2)/.05))
        layer[y0:y1,x0:x1]+=m[...,None]*cc*aa
for pi,(px,py,pz,pr,pk) in enumerate(props):
    SL=1 if pk>=.5 else .3
    cb=np.array([.30,.62,.70]); N=int(2600*pk*f('bub',1)/len(props)**.5); s=rng.exponential(3.6*SL,N); bl=rng.integers(0,7,N); th=bl*2*np.pi/7+s*2.1*(1 if pi else -1); sp=.02+.055*s
    rr=pr*(.97+.06*s); p=np.stack([px-.25-s,py+np.cos(th)*rr+rng.normal(0,1,N)*sp+.010*s*s,pz+np.sin(th)*rr+rng.normal(0,1,N)*sp],1)
    lit=np.exp(-s*.16); col=(cb[None]*.75+teamL[None]*.45)*lit[:,None]; dots(p,rng.uniform(.008,.024,N),col,rng.uniform(.25,.95,N)*.75)
    N=int(1500*pk*f('bub',1)/len(props)**.5); s=rng.exponential(4.2*SL,N); R=pr*np.sqrt(rng.random(N))*(.8+.09*s); th=rng.random(N)*6.28; p=np.stack([px-.3-s,py+np.cos(th)*R+.014*s*s,pz+np.sin(th)*R],1); lit=np.exp(-s*.13); dots(p,.008+.034*rng.random(N)**3,(cb[None]*.8+teamL[None]*.3)*lit[:,None],rng.uniform(.2,.9,N)*.7)
    N=int(130*pk*f('bub',1)/len(props)**.5); s=rng.random(N)*11*SL+.4; R=pr*(.3+.75*rng.random(N))*(1+.07*s); th=rng.random(N)*6.28; p=np.stack([px-.3-s,py+np.cos(th)*R+.03*s*s*rng.random(N),pz+np.sin(th)*R],1); dots(p,.035+.075*rng.random(N)**2,np.tile(cb*.95,(N,1))*np.exp(-s*.07)[:,None],rng.uniform(.4,1,N)*.85)
# marine snow: lit where the beam passes, a trace everywhere, near flakes soft
N=int(2200*f('snow',1)); t=rng.uniform(c0-16,c0+22,N); ux=rng.random(N); vy=rng.random(N); fr=rays(256,256); rdx=fr[(vy*255.9).astype(int),(ux*255.9).astype(int)]+rng.normal(0,.001,(N,3)); p=eye+rdx*t[:,None]
al=np.full(N,.05)
if 'spot' in cam and f('beam',1)>0: al=al+np.minimum(1.2,fb(p.astype('float32'))*1.15)
al*=rng.uniform(.3,1,N); keep=p[:,1]>FY+.2; dots(p[keep],rng.uniform(.006,.017,N)[keep],np.tile([.62,.80,.82],(N,1))[keep],al[keep],False)
im+=layer
near=np.zeros((H,W),'float32')
for i in range(int(34*f('snow',1))):
    x,y,R=rng.random()*W,rng.random()*H,rng.uniform(9,30)*S; X0,X1,Y0,Y1=int(max(0,x-R-2)),int(min(W,x+R+3)),int(max(0,y-R-2)),int(min(H,y+R+3)); X,Y=np.meshgrid(np.arange(X0,X1)-x,np.arange(Y0,Y1)-y); near[Y0:Y1,X0:X1]+=np.clip((R-np.hypot(X,Y))/3,0,1)*rng.uniform(.004,.016)
im+=blur(near,5*S)[...,None]*np.array([.55,.9,1.],'float32')*.7
# bloom from the lamps and strips, seen through water: a tight one and a wide haze
gl=s2l(g)*np.where(ident[...,None]>10,1,1)
im+=blur(gl,7*S)*.55*f('glow',1)+blur(gl,30*S)*.50*f('glow',1)+blur(gl,110*S)*.40*f('glow',1)
if 'spot' in cam and f('beam',1)>0:
    q,_=proj2(np.array([cam['spot']['p']])); x,y=q[0]; e=np.hypot(xx-x,yy-y)/S; hal=np.exp(-(e/34)**2)*1.3+np.exp(-e/70)*.38+np.exp(-e/260)*.10; hal+=np.exp(-np.abs(yy-y)/S/2.6)*np.exp(-np.abs(xx-x)/S/200)*.28; im+=hal[...,None]*np.array([.82,.97,1.],'float32')*f('flare',1)
vig=1-.55*np.clip(np.hypot(u*1.05,v*1.05)-.28,0,1)**1.3*1.6; im*=np.clip(vig,0,1)[...,None]
im=np.maximum(0,im)*f('exp',1.15); im=1-np.exp(-im*1.0)*(1/(1+im*.25)); im=np.clip(im,0,1); o=l2s(im); o=o+(rng.normal(0,1,(H,W))*.010)[...,None]; o=np.clip(o,0,1)
Hh,Ww=H//2*2,W//2*2; o=o[:Hh,:Ww].reshape(Hh//2,2,Ww//2,2,3).mean((1,3)); o=np.clip((o-.012)/.988,0,1); I=Image.fromarray((o*255+.5).astype('uint8')); I.save(out); print(out,I.size)

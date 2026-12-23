"""Finish a shark hero: water (colour lost with distance), the robot's two beams through silt with the shark's shadow in
them, marine snow, bubbles, bloom.  python3 shark_hero.py <name> <out.png> [k=v ..]  (after sub_post.py)"""
import sys, json, sea, numpy as np
from PIL import Image
D=sea.out('sea_shark')+'w/'
n,out=D+sys.argv[1],sys.argv[2]
P=dict(a.split('=') for a in sys.argv[3:]); f=lambda k,d: float(P.get(k,d))
ld=lambda p:np.asarray(Image.open(p).convert('RGBA')).astype('float32')/255
s2l=lambda c: np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4).astype('float32'); l2s=lambda c: np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,1e-6)**(1/2.4)-.055)
b=ld(n+'.beauty.png'); g=ld(n+'.glow.png')[...,:3]; dp=np.asarray(Image.open(n+'.depth.png').convert('RGB')).astype('float32')
J=json.loads(open(n+'.cam.png','rb').read()); C=J['cam']; H,W=b.shape[:2]; S=W/2560
d=(dp[...,0]+dp[...,1]/255)/255*120; ident=dp[...,2]; any_=ident>10; shark=ident>220; robot=(ident>160)&(ident<220)
def box(a,r):
    r=int(max(1,r))
    for ax in (0,1):
        p=[(0,0)]*a.ndim; p[ax]=(r+1,r); c=np.cumsum(np.pad(a,p,mode='edge'),axis=ax,dtype='float64'); i1=[slice(None)]*a.ndim; i0=list(i1); i1[ax]=slice(2*r+1,None); i0[ax]=slice(0,-(2*r+1)); a=((c[tuple(i1)]-c[tuple(i0)])/(2*r+1)).astype('float32')
    return a
def blur(a,s):
    k=max(1,int(s/6)); h,w=a.shape[:2]
    if k>1: h2,w2=h//k*k,w//k*k; q=a[:h2,:w2].reshape(h2//k,k,w2//k,k,-1).mean((1,3))
    else: q=a.reshape(h,w,-1)
    for _ in range(3): q=box(q,s/k*.95)
    if k>1: q=np.stack([np.asarray(Image.fromarray(q[...,i]).resize((w,h),Image.BICUBIC)) for i in range(q.shape[2])],2)
    return q.reshape(a.shape)
M=lambda q:np.array(q,'float32').reshape(4,4).T
view,proj=M(C['view']),M(C['proj']); VP=proj@view; IV=np.linalg.inv(VP); eye=np.array(C['pos'],'float32'); FY=C['floor']; c0=float(P.get('c0',np.linalg.norm(eye)))
def rays(w,h):
    x=((np.arange(w)+.5)/w*2-1); y=1-(np.arange(h)+.5)/h*2; X,Y=np.meshgrid(x,y); q=np.stack([X,Y,np.full_like(X,.5),np.ones_like(X)],-1)@IV.T; q=q[...,:3]/q[...,3:]-eye; return (q/np.linalg.norm(q,axis=-1,keepdims=True)).astype('float32')
def proj2(p): q=np.concatenate([p,np.ones((len(p),1))],1)@VP.T; return np.stack([(q[:,0]/q[:,3]+1)/2*W,(1-q[:,1]/q[:,3])/2*H],1), np.linalg.norm(p-eye,axis=1)
rng=np.random.default_rng(5)
def vol(n,seed,cells):
    r=np.random.default_rng(seed); o=np.zeros((n,n,n),'float32')
    for c,k in cells:
        g=r.random((c,c,c)).astype('float32'); i=np.arange(n)*c/n; i0=i.astype(int); t=(i-i0).astype('float32'); t=t*t*(3-2*t); i1=(i0+1)%c
        a=g[i0]*(1-t)[:,None,None]+g[i1]*t[:,None,None]; a=a[:,i0]*(1-t)[None,:,None]+a[:,i1]*t[None,:,None]; a=a[:,:,i0]*(1-t)[None,None]+a[:,:,i1]*t[None,None]; o+=a*k
    return o
VN=vol(128,3,[(8,.5),(16,.3),(32,.2)])
def noise(p,s): q=(p*s*16).astype(int)&127; return VN[q[...,0],q[...,1],q[...,2]]
rs=lambda a,w,h: np.asarray(Image.fromarray(a.astype('float32')).resize((w,h),Image.BILINEAR))
w2,h2=W//4,H//4; rd=rays(w2,h2); dd=rs(np.where(any_,d,200),w2,h2)
# ---- the beams, dark where the shark stands in them
beam=np.zeros((h2,w2),'float32'); fb=lambda p:0
if J['lamps']:
    LC=J['lampcam']; lp=np.array(LC['pos'],'float32'); lvp=M(LC['proj'])@M(LC['view']); li=np.asarray(Image.open(n+'.lamp.png').convert('RGB')).astype('float32'); ldm=np.where(li[...,2]>10,(li[...,0]+li[...,1]/255)/255*120,200.); LN=ldm.shape[0]
    Ls=[(np.array(l['p'],'float32'),np.array(l['d'],'float32'),np.tan(l['ang'])) for l in J['lamps']]
    def fb(p):
        q=p@lvp[:, :3].T+lvp[:,3]; wv=np.maximum(q[...,3],1e-3); u=((q[...,0]/wv+1)/2*LN); v=((1-q[...,1]/wv)/2*LN); ok=(q[...,3]>.1)&(u>=0)&(u<LN-1)&(v>=0)&(v<LN-1); ui,vi=np.clip(u,0,LN-1).astype(int),np.clip(v,0,LN-1).astype(int)
        occ=np.where(ok,(np.linalg.norm(p-lp,axis=-1)<ldm[vi,ui]+.12),1.); o=0
        for A,Dv,ta in Ls:
            r=p-A; s=r@Dv; e=np.linalg.norm(r-s[...,None]*Dv,axis=-1)/(.16+np.maximum(s,0)*ta*.62)
            o=o+(s>0)*(np.exp(-(e*1.1)**4)*.5+np.exp(-(e*2.4)**2)*.7)*np.exp(-np.maximum(s,0)*.10)/(1+(np.maximum(s,0)/3.2)**1.7)
        return o*occ*(.45+1.7*noise(p,.5)**1.5)
    def march(fn,t0,t1,m):
        o=np.zeros((h2,w2),'float32'); dt=(t1-t0)/m; j=rng.random((h2,w2)).astype('float32')
        for i in range(m): t=t0+(i+j)*dt; o+=fn(eye+rd*t[...,None])*(t<dd)*dt
        return o
    beam=march(fb,max(2,c0-9),c0+13,84); ddo=dd; dd=np.where(rs((shark&(b[...,3]<.97)).astype('float32'),w2,h2)>.5,200.,dd); beam2=march(fb,max(2,c0-9),c0+13,40) if ((shark)&(b[...,3]<.97)).any() else beam; dd=ddo
# ---- water over the picture
Jm=s2l(b[...,:3]); G0=s2l(g); lum=lambda q:(q@np.array([.25,.65,.10],'float32'))[...,None]; a=b[...,3:4]; far=(a<.999)&any_[...,None]
if f('bk',1)>0:   # the robot keeps the depth and glow of its own picture: contrast up, colour up, its lamps and strips truly lit
    q=np.maximum(Jm,0)**1.22*1.30; q=lum(q)+(q-lum(q))*1.22; Jm=np.where(robot[...,None],np.maximum(q,0)+G0*f('emi',1.5),Jm)
    q=np.maximum(Jm,0)**1.12*1.10; q=lum(q)+(q-lum(q))*1.06; Jm=np.where(shark[...,None],np.maximum(q,0),Jm)
dw=np.where(any_,d,90.); r2=np.maximum(0,dw-(c0-6.5))
k=np.array([.075,.024,.019],'float32')*f('fog',1); T=np.exp(-r2[...,None]*k*np.where((shark|robot)[...,None],.45,1.))
yy,xx=np.mgrid[0:H,0:W].astype('float32'); u=xx/W-.5; v=yy/H-.5
gl=np.exp(-((u+.05)**2/.20+(v+.06)**2/.13))[...,None]; AW=np.array([.0034,.0245,.0345],'float32')*f('amb',1)*(.20+1.45*gl)
wp=rd*rs(np.where(any_,d,90.),w2,h2)[...,None]+eye; Bx,Bz=(np.array(J['lamps'][0]['p'])[[0,2]] if J['lamps'] else (0,0))
rr=np.hypot(wp[...,0]-Bx-1.5,(wp[...,2]-Bz)*1.05)/f('pool',5.6); near=.05+.86*np.exp(-rr**2.0)
near=rs(near,W,H)[...,None]; near=np.where(shark[...,None],1.,np.where(robot[...,None],f('bot',.80),near))
wn=(1-np.exp(-r2/13.))[...,None]*np.where(any_,.8,1.)[...,None]*np.where(robot[...,None],.35,1.); im=Jm*a*T*near+AW*np.where(far,wn*a+(1-a)*.95,wn)
up=lambda q:np.asarray(Image.fromarray(q).resize((W,H),Image.BICUBIC))
bm=np.maximum(0,up(blur(beam,1.6)))[...,None]; bm=np.where(far,bm*a+(1-a)*np.maximum(0,up(blur(beam2,1.6)))[...,None],bm); im+=bm*np.where(robot[...,None],.45,1.)*np.array([.40,.86,.84],'float32')*.15*f('beam',1)
if J.get('foot') and f('silt',1)>0:
    K=J['foot']; ca,sa=np.cos(K['a']),np.sin(K['a']); L0,L1,zc=K['x0'],K['x1'],(K['zi']+K['zo'])/2; hz=(K['zo']-K['zi'])/2
    def fs(p):
        dx,dz=p[...,0]-K['x'],p[...,2]-K['z']; q=dx*ca-dz*sa; w=np.abs(dx*sa+dz*ca); h=p[...,1]-FY-q*.05
        t=np.clip((L0+.3-q)/4.6,0,1); beh=(q<L0+.3)*np.exp(-((w-zc)/(hz*(.8+1.1*t)))**2)*(1-t)**1.4*np.exp(-(np.maximum(h,0)/(.22+1.0*t))**1.5)*1.5
        e=np.hypot(np.maximum(0,np.maximum(L0-q,q-L1)),np.maximum(0,np.maximum(w-K['zo'],K['zi']-w))); al=np.exp(-(e/.30)**2)*np.exp(-(np.maximum(h,0)/.20)**1.5)*.55*(q>L0-.2)
        return (beh+al)*(h>-.3)*np.clip(noise(p,.42)*2.2-.55+noise(p,1.3)*.5,0,1.6)
    si=np.maximum(0,up(blur(march(fs,max(2,c0-9),c0+9,72),1.4)))[...,None]; o_=1-np.exp(-si*.75*f('silt',1)); im=im*(1-o_*.75)+o_*np.array([.050,.098,.098],'float32')*f('siltl',1.7)
# ---- bubbles and marine snow
layer=np.zeros((H,W,3),'float32'); fpx=proj[1,1]*H/2
def dots(p,r,c,al,ring=True):
    q,di=proj2(p)
    for (x,y),ds,rr,aa,cc in zip(q,di,r,al,c):
        R=rr*fpx/ds; x0,y0,x1,y1=int(x-R*2-2),int(y-R*2-2),int(x+R*2+3),int(y+R*2+3)
        if x0<0 or y0<0 or x1>=W or y1>=H: continue
        if any_[int(y),int(x)] and d[int(y),int(x)]<ds-.05: continue
        X,Y=np.meshgrid(np.arange(x0,x1)-x,np.arange(y0,y1)-y); e=np.hypot(X,Y)/R
        if R<3.4*S*1.6 or not ring: m=np.exp(-e*e*1.3)
        else: m=np.exp(-((e-.88)/.13)**2)*(.45+.55*np.clip(-(X*.5+Y)/R,-1,1))+.07*(e<1)+1.5*np.exp(-(((X/R+.32)**2+(Y/R+.38)**2)/.02))+.45*np.exp(-(((X/R-.3)**2+(Y/R-.42)**2)/.05))
        layer[y0:y1,x0:x1]+=np.maximum(m,0)[...,None]*cc*aa
def lit(p): return np.minimum(1.4,fb(p.astype('float32'))*1.3) if J['lamps'] else 0
if f('bub',1)>0 and J['lamps']:
    A=np.array(J['lamps'][0]['p']); src=[(A+np.array([-3.4,.25,-.6]),26),(A+np.array([-3.5,.3,.7]),22),(A+np.array([-.6,.1,-1.5]),9)]   # from the air bottles and a seal
    for q0,m in src:
        t=np.sort(rng.random(m)); p=np.stack([q0[0]+np.sin(t*8+q0[2])*.16*t+rng.normal(0,.09,m)*(.5+t)-.3*t*t,q0[1]+.1+t*6.2,q0[2]+rng.normal(0,.09,m)*(.5+t)],1); dots(p,(.022+.062*rng.random(m)**2.2)*(.7+.6*t),np.tile(np.array([.34,.62,.66]),(m,1)),(.5+.5*rng.random(m))*(1-.35*t)*f('bub',1))
N=int(2600*f('snow',1)); t=rng.uniform(c0-9,c0+20,N); ux,vy=rng.random(N),rng.random(N); fr=rays(256,256); p=eye+(fr[(vy*255.9).astype(int),(ux*255.9).astype(int)]+rng.normal(0,.001,(N,3)))*t[:,None]
al=(.055+lit(p))*rng.uniform(.3,1,N); kp=p[:,1]>FY+.2; dots(p[kp],rng.uniform(.005,.015,N)[kp],np.tile([.62,.80,.80],(N,1))[kp],al[kp],False); im+=layer
nr=np.zeros((H,W),'float32')
for i in range(int(30*f('snow',1))):
    x,y,R=rng.random()*W,rng.random()*H,rng.uniform(8,26)*S; X0,X1,Y0,Y1=int(max(0,x-R-2)),int(min(W,x+R+3)),int(max(0,y-R-2)),int(min(H,y+R+3)); X,Y=np.meshgrid(np.arange(X0,X1)-x,np.arange(Y0,Y1)-y); nr[Y0:Y1,X0:X1]+=np.clip((R-np.hypot(X,Y))/3,0,1)*rng.uniform(.004,.014)
im+=blur(nr,5*S)[...,None]*np.array([.55,.9,1.],'float32')*.7
# ---- bloom: strips, lamps, living light
G=s2l(g); q=np.where(shark[...,None],G*f('live',1.1),G); im+=blur(q,6*S)*.50*f('glow',1)+blur(q,28*S)*.42*f('glow',1)+blur(q,100*S)*.30*f('glow',1)
for l in J['lamps']:
    P0=np.array([l['p']]); q,di=proj2(P0); x,y=q[0]; rr=l.get('r',.3); R=rr*fpx/di[0]; e=np.hypot(xx-x,yy-y)
    free=((d>di[0]-rr*.95)|~any_|~robot).astype('float32'); m=int(R*7); y0,y1,x0,x1=int(max(0,y-m)),int(min(H,y+m)),int(max(0,x-m)),int(min(W,x+m)); see=np.ones((H,W),'float32')*.55; see[y0:y1,x0:x1]=blur(free[y0:y1,x0:x1,None],R*.10)[...,0]
    q2=free[int(max(0,y-R*.6)):int(y+R*.6)+1,int(max(0,x-R*.6)):int(x+R*.6)+1]; op=.30+.70*float(q2.mean()); soft=np.maximum(see,.42)
    im+=((np.exp(-(e/(R*.62))**2)*1.5*see+np.exp(-(e/(R*1.25))**2)*.40*see)+(np.exp(-e/(R*1.1))*.26*soft+np.exp(-e/(R*4.2))*.050)*op)[...,None]*np.array([.90,1.,.93],'float32')*f('flare',1)
vig=1-.55*np.clip(np.hypot(u*1.05,v*1.05)-.30,0,1)**1.3*1.6; im*=np.clip(vig,0,1)[...,None]
im=np.maximum(0,im)*f('exp',1.3); im=1-np.exp(-im*(1+.10*im))*(1/(1+im*.25)); o=l2s(np.clip(im,0,1)); o=np.clip(o+(rng.normal(0,1,(H,W))*.009)[...,None],0,1)
o=o[:H//2*2,:W//2*2].reshape(H//2,2,W//2,2,3).mean((1,3)); o=np.clip((o-.012)/.988,0,1); I=Image.fromarray((o*255+.5).astype('uint8')); I.save(out); print(out,I.size)

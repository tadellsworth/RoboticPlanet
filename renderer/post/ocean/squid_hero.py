"""Finish the hero shot: python3 squid_hero.py <name> <out.png> [key=value ...]
Water (colour lost with distance, black below the floor), the lamp's beam through silt with the arms' shadows in it, motes,
bubbles, bloom, tone. Reads <name>.hi/.lo/.glo/.aux/.lampd/.info.png beside it."""
import sys, json, numpy as np
from squid_top import *
n,out=sys.argv[1],sys.argv[2]; P=dict(a.split('=') for a in sys.argv[3:]); f=lambda k,d: float(P.get(k,d))
J,_,G=linear(n); aux=ld(n,'aux'); H,W=J.shape[:2]; S=W/2560; idn=aux[...,0]; zd=(aux[...,1]+aux[...,2]/255)/255*160; bg=idn<1; info=json.loads(open(D+n+'.info.png','rb').read())
C=info['cam']; view=np.array(C['view']).reshape(4,4).T; proj=np.array(C['proj']).reshape(4,4).T; VP=proj@view; IV=np.linalg.inv(VP); eye=np.array(C['pos'],'float32'); fwd=-view[2,:3].astype('float32')
rng=np.random.default_rng(5)
def rays(w,h):
    x=((np.arange(w)+.5)/w*2-1); y=1-(np.arange(h)+.5)/h*2; X,Y=np.meshgrid(x,y); q=np.stack([X,Y,np.full_like(X,.5),np.ones_like(X)],-1)@IV.T; q=q[...,:3]/q[...,3:]-eye; q=(q/np.linalg.norm(q,axis=-1,keepdims=True)).astype('float32'); return q, q@fwd
def rz(a,w,h,m=Image.BILINEAR): return np.asarray(Image.fromarray(a.astype('float32')).resize((w,h),m))
def up3(q): return np.stack([rz(q[...,i],W,H,Image.BICUBIC) for i in range(q.shape[2])],2)
def fblur(a,s): # wide gaussian on float, done small
    k=max(1,int(s/3)); h,w=a.shape[0]//k,a.shape[1]//k; q=a[:h*k,:w*k].reshape(h,k,w,k,-1).mean((1,3)); r=s/k; m=q.max()+1e-6; ch=[]
    for i in range(q.shape[2]): ch.append(rz(np.asarray(Image.fromarray(np.uint8(np.clip(q[...,i]/m,0,1)**.5*255)).filter(ImageFilter.GaussianBlur(r))).astype('float32')/255,a.shape[1],a.shape[0],Image.BICUBIC)**2*m)
    return np.stack(ch,2)
def vol(n,seed,cells):
    r=np.random.default_rng(seed); o=np.zeros((n,n,n),'float32')
    for c,k in cells:
        g=r.random((c,c,c)).astype('float32'); i=np.arange(n)*c/n; i0=i.astype(int); t=(i-i0).astype('float32'); t=t*t*(3-2*t); i1=(i0+1)%c
        a=g[i0]*(1-t)[:,None,None]+g[i1]*t[:,None,None]; a=a[:,i0]*(1-t)[None,:,None]+a[:,i1]*t[None,:,None]; a=a[:,:,i0]*(1-t)[None,None]+a[:,:,i1]*t[None,None]; o+=a*k
    return o
VN=vol(128,3,[(8,.5),(16,.3),(32,.2)])
def noise(p,s): q=(p*s*16).astype(int)&127; return VN[q[...,0],q[...,1],q[...,2]]
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
rd,rf=rays(W,H); dist=np.where(bg,150.,zd/np.maximum(rf,.2)); wp=eye+rd*dist[...,None]
yy,xx=np.mgrid[0:H,0:W].astype('float32'); u=xx/W; v=yy/H
# ---- the water itself
fog=f('fog',1); k=np.array([.050,.0165,.0135],'float32')*fog; d0=f('d0',26); T=np.exp(-np.maximum(0,dist-d0)[...,None]*k)
below=np.exp(np.minimum(0,wp[...,1]+1.5)*f('pit',.085)); cen=np.exp(-(((u-f('cu',.40))/.52)**2+((v-f('cv',.30))/.46)**2)); hor=np.exp(-((v-.24)/.20)**2)
amb=np.array([.0045,.034,.044],'float32')*f('amb',1); A=amb*(.16+1.25*cen+.45*hor)[...,None]; w2,h2=W//4,H//4; r2,f2=rays(w2,h2); cl=np.zeros((h2,w2),'float32')
for t in np.linspace(26,70,7): cl+=noise(eye+r2*t+50,.06)/7
A=A*(.55+.9*rz(cl,W,H,Image.BICUBIC))[...,None]
far=1-np.exp(-np.maximum(0,dist-d0)/f('haze',26)); A2=A*np.where(bg,ss(-.34,-.20,rd[...,1]),below)[...,None]
look=P.get('v','a'); tint={'a':(1.10,1.,.90),'b':(1.,1.,1.),'c':(1.06,1.,.96)}[look]; J=np.where((idn>199)[...,None],J*np.array(tint,'float32'),np.where((idn==150)[...,None],J*np.array([1.0,1.06,1.10],'float32')*f('sub',1.45)*np.array({'b':(.84,1.,1.04)}.get(look,(1.,1.,1.)),'float32'),J)); J=J/(1+np.maximum(0,J.max(2,keepdims=True)-.70)/2.6)
fgd=ss(.50,.30,u)*ss(.58,.72,v)*ss(27,24,zd)*(idn>199); J=J*(1-f('fgd',{'a':.36,'b':.36,'c':.50}[look])*fgd)[...,None]
live=idn>199; rim=np.where(idn>140,1.,f('floor',.62))
im=J*T*np.where(live,below**f('mb',.45),below)[...,None]*rim[...,None]+A2*far[...,None]
B_=np.array(info['body']); bq,bd=(lambda q:(q[:,:2]/q[:,3:]*[W/2,-H/2]+[W/2,H/2],np.linalg.norm(B_-eye,axis=1)))(np.concatenate([B_,np.ones((5,1))],1)@VP.T)
def seg(X,Y): # distance in picture units from the mantle's line
    m=np.full(np.shape(X),1e9)
    for a_,b_ in zip(bq[:-1],bq[1:]): d_=b_-a_; t_=np.clip(((X-a_[0])*d_[0]+(Y-a_[1])*d_[1])/(d_@d_),0,1); m=np.minimum(m,np.hypot(X-a_[0]-t_*d_[0],Y-a_[1]-t_*d_[1]))
    return m/S
mg=np.exp(-(seg(xx-0*S,yy)/f('mr',330))**2)*(.55+.9*rz(cl,W,H,Image.BICUBIC)); im+=(mg*np.where(bg|(zd>bd[2]+4)|((idn<140)&(wp[...,1]<-3)),1,0)*f('mglow',.030))[...,None]*np.array([.10,.62,.66],'float32')
# ---- the beam, marched, with the arms standing in it
L=info['lamp']; lp=np.array(L['p'],'float32'); ld_=np.array(L['d'],'float32'); LC=info['lampCam']; LVP=np.array(LC['proj']).reshape(4,4).T@np.array(LC['view']).reshape(4,4).T; Lv=np.array(LC['view']).reshape(4,4).T; lim=np.asarray(Image.open(D+n+'.lampd.png').convert('RGB')).astype('float32'); lz=(lim[...,1]+lim[...,2]/255)/255*160; lz=np.where(lim[...,0]<1,999,lz)
ta=np.tan(L['ang']*f('cone',.80)); dd=rz(dist,w2,h2)
def beam(p,hard=True):
    q=p-lp; s=q@ld_; r=np.linalg.norm(q-s[...,None]*ld_,axis=-1); e=r/(.5+np.maximum(s,0)*ta); I=(s>0)*(np.exp(-(e*1.05)**4)*.5+np.exp(-(e*2.0)**2)*.9)*np.exp(-np.maximum(s,0)*.030)*(1-ss(7,12,s))/(1+(np.maximum(s,0)/7.5)**1.5)
    h=np.concatenate([p,np.ones(p.shape[:-1]+(1,),'float32')],-1); c=h@LVP.T.astype('float32'); z=-(h@Lv[2].astype('float32')); w=np.maximum(c[...,3],1e-3); X=((c[...,0]/w+1)/2*1023).clip(0,1023).astype(int); Y=((1-c[...,1]/w)/2*1023).clip(0,1023).astype(int); return I*((lz[Y,X]>z-.3)|(s<1.2))
bm=np.zeros((h2,w2),'float32'); c0=float(np.linalg.norm(lp-eye)); t0,t1,NB=c0-13,c0+22,90; j=rng.random((h2,w2)).astype('float32')
for i in range(NB):
    t=t0+(i+j)*(t1-t0)/NB; p=eye+r2*t[...,None]; bm+=beam(p)*(t<dd)*(.35+1.5*noise(p+[3,0,0],.16)**1.6*1.7)*(t1-t0)/NB
bm3=fblur(bm[...,None],1.4)[...,0]; im+=up3(bm3[...,None]*np.array([.60,.86,.82],'float32'))*.085*f('beam',1)
# ---- points in the water
def proj2(p): q=np.concatenate([p,np.ones((len(p),1))],1)@VP.T; return np.stack([(q[:,0]/q[:,3]+1)/2*W,(1-q[:,1]/q[:,3])/2*H],1), np.linalg.norm(p-eye,axis=1)
layer=np.zeros((H,W,3),'float32'); px=proj[1,1]*H/2
def dots(p,r,c,al,ring=True):
    q,di=proj2(p)
    for (x,y),ds,rr,aa,cc in zip(q,di,r,al,c):
        Rr=rr*px/ds; x0,y0,x1,y1=int(x-Rr*2-2),int(y-Rr*2-2),int(x+Rr*2+3),int(y+Rr*2+3)
        if x0<0 or y0<0 or x1>=W or y1>=H or dist[int(y),int(x)]<ds: continue
        X,Y=np.meshgrid(np.arange(x0,x1)-x,np.arange(y0,y1)-y); e=np.hypot(X,Y)/Rr
        if Rr<4*S or not ring: m=np.exp(-e*e*1.3)
        else: m=np.exp(-((e-.86)/.16)**2)*(.55+.45*np.clip(-(X*.5+Y)/Rr,-1,1))+.10*(e<1)+1.6*np.exp(-(((X/Rr+.32)**2+(Y/Rr+.38)**2)/.025))+.4*np.exp(-(((X/Rr-.3)**2+(Y/Rr-.4)**2)/.05))
        layer[y0:y1,x0:x1]+=m[...,None]*cc*aa
N=int(5200*f('snow',1)); t=rng.uniform(9,70,N)**1.0; R,_=rays(256,256); q=R[(rng.random(N)*255.9).astype(int),(rng.random(N)*255.9).astype(int)]+rng.normal(0,.0012,(N,3)).astype('float32'); p=eye+q*t[:,None]; al=.035+np.minimum(1.6,beam(p.astype('float32'))*2.2)+.10*np.exp(-((p-eye)@fwd-18)**2/200); al*=rng.uniform(.25,1,N)*(p[:,1]>.2); pq,pdz=proj2(p); al*=1-f('clean',.6)*np.exp(-(seg(pq[:,0],pq[:,1])/240)**4)*(pdz<bd[2]+3); dots(p,rng.uniform(.010,.030,N),np.tile([.62,.80,.80],(N,1)),al,False)
pr=info['prop']; pp=np.array(pr['p']); pd=np.array(pr['d']); a1=np.cross(pd,[0,1,0]); a1/=np.linalg.norm(a1); a2=np.cross(pd,a1)
N=int(1500*f('bub',1)); s=rng.exponential(2.6,N); th=rng.random(N)*6.28; rr=pr['r']*np.sqrt(rng.random(N))*(.9+.10*s); p=pp+pd*s[:,None]+a1*(np.cos(th)*rr)[:,None]+a2*(np.sin(th)*rr)[:,None]+np.array([0,1,0])*(.05*s**1.6)[:,None]; dots(p,.012+.045*rng.random(N)**3,np.tile([.34,.66,.72],(N,1))*np.exp(-s*.16)[:,None],rng.uniform(.2,.9,N))
for bx in info.get('rise',[]): # strings of bubbles going up
    b0=np.array(bx[:3]); N=int(bx[3]); s=np.sort(rng.random(N))*bx[4]; w=.35+.02*s; p=b0+np.stack([np.sin(s*.9+b0[0])*w+rng.normal(0,.35,N),s,np.cos(s*.7)*w+rng.normal(0,.35,N)],1); dots(p,.03+.13*rng.random(N)**2.2,np.tile([.30,.56,.60],(N,1)),rng.uniform(.35,.95,N)*.55*np.exp(-np.maximum(0,s-bx[4]*.6)*.1))
im+=layer
nr=np.zeros((H,W),'float32')
for i in range(int(46*f('snow',1))):
    x,y,Q_=rng.random()*W,rng.random()*H,rng.uniform(9,34)*S; X0,X1,Y0,Y1=int(max(0,x-Q_-2)),int(min(W,x+Q_+3)),int(max(0,y-Q_-2)),int(min(H,y+Q_+3)); X,Y=np.meshgrid(np.arange(X0,X1)-x,np.arange(Y0,Y1)-y); nr[Y0:Y1,X0:X1]+=np.clip((Q_-np.hypot(X,Y))/3,0,1)*rng.uniform(.003,.014)
im+=fblur(nr[...,None],5*S)*np.array([.55,.9,.95],'float32')
# ---- bloom: what glows, and what the lamp burns bright
gl=G*np.where(bg,0,T.mean(2))[...,None]*np.where(idn==150,2.2,1.)[...,None]; im+=G*(idn==150)[...,None]*T*.6; hot=np.maximum(0,im-1.1)*.5; gk=f('glow',1)
im+=fblur(gl,6*S)*.55*gk+fblur(gl,24*S)*.42*gk+fblur(gl,90*S)*.26*gk+fblur(hot,14*S)*.35+fblur(hot,60*S)*.16
q,_=proj2(np.array([L['p']])); x,y=q[0]; e=np.hypot(xx-x,yy-y)/S; fl=f('flare',1); im+=(np.exp(-(e/17)**2)*1.5+np.exp(-e/28)*.42+np.exp(-e/150)*.09)[...,None]*np.array([1.,.97,.88],'float32')*fl
# the lamp's own picture in a wet eye
for ex in info.get('eye',[]):
    q,ds=proj2(np.array([ex[:3]])); m_=(np.abs(idn-210)<3)&(np.hypot(xx-q[0,0],yy-q[0,1])<ex[3]*px/ds[0]*1.15)&(np.abs(dist-ds[0])<ex[3]*1.3)
    if m_.sum()<900*S*S: continue
    X_=np.percentile(xx[m_],[1,99]); Y_=np.percentile(yy[m_],[1,99]); x=X_[0]+(X_[1]-X_[0])*f('gx',.40); y=Y_[0]+(Y_[1]-Y_[0])*f('gy',.30); e=np.hypot(xx-x,(yy-y)*1.1)/S; im+=((np.exp(-(e/8.)**4)*4.5+np.exp(-(np.hypot(xx-x-26*S,yy-y-20*S)/S/4)**2)*.5)*m_+np.exp(-e/16)*.45)[...,None]*np.array([1.,.96,.86],'float32')
# ---- tone
vig=1-.62*np.clip(np.hypot((u-.5)*1.05,(v-.48)*1.05)-.30,0,1)**1.3*1.6; im*=np.clip(vig,0,1)[...,None]; o=l2s(aces(np.maximum(im,0),f('exp',1.5))); sat=f('sat',1.06); g=o@np.array([.3,.55,.15],'float32'); o=g[...,None]+(o-g[...,None])*sat; o=o+np.array([.000,.012,.018],'float32')*(1-o)**6
o=o+(rng.normal(0,1,(H,W))*.009)[...,None]; o=np.clip(o,0,1); I=Image.fromarray((np.clip(o,0,1)*255+.5).astype('uint8'))
if I.width!=1280 and not P.get('raw'): I=I.resize((1280,1124),Image.LANCZOS)
I.save(out); print(out,I.size)

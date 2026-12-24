"""The hero picture of a Sub Pen: python3 pen_hero.py <render, without its .hi.png..> <out.png> [exposure] [seed]
hi/lo/glo/aux/info of b/subpen.js (view=hero) -> water between the camera and things, lamps' beams through silt, bubbles, bloom."""
import sys, json, base64, numpy as np
from PIL import Image, ImageFilter
import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from pen_top import ld, aces, l2s
n,out=sys.argv[1],sys.argv[2]; EXP=float(sys.argv[3]) if len(sys.argv)>3 else 1.15; rng=np.random.default_rng(int(sys.argv[4]) if len(sys.argv)>4 else 7)
c=(ld(n,'hi')+ld(n,'lo')/255.99)/255; c=c*c*16; g=(ld(n,'glo')/255)**2*4; al=ld(n,'alp')[...,:1]/255; ax=ld(n,'aux'); dep=(ax[...,1]+ax[...,2]/255)/255*320; idm=ax[...,0]
info=json.loads(base64.b64decode(open(n+'.info.png','rb').read())) if open(n+'.info.png','rb').read(1)!=b'{' else json.load(open(n+'.info.png'))
H,W=c.shape[:2]; s=W/2560; dep=np.where(idm<1,400,dep)
view=np.array(info['cam']['view']).reshape(4,4).T; proj=np.array(info['cam']['proj']).reshape(4,4).T; pos=np.array(info['cam']['pos'])
def gb(b,sg):
    r=max(1,int(np.ceil(sg*3))); k=np.exp(-.5*(np.arange(-r,r+1)/sg)**2); k/=k.sum()
    for ax_ in (0,1):
        p=[(0,0)]*b.ndim; p[ax_]=(r,r); e=np.pad(b,p,'edge'); m=b.shape[ax_]; o=0
        for i,v in enumerate(k): o=o+v*np.take(e,np.arange(i,i+m),ax_)
        b=o
    return b.astype('float32')
def upto(b,w,h): return np.stack([np.asarray(Image.fromarray(b[...,i].astype('float32')).resize((w,h),Image.BICUBIC)) for i in range(b.shape[2])],-1)
def fblur(a,r):
    k=max(1,int(r/3)); h,w=a.shape[:2]; b=a[:h//k*k,:w//k*k].reshape(h//k,k,w//k,k,-1).mean((1,3)).astype('float32'); return upto(gb(b,r/k),w,h)
def project(p):
    q=np.concatenate([np.asarray(p,'float64'),np.ones((len(p),1))],1)@view.T; z=-q[:,2]; r=q@proj.T; return (r[:,0]/r[:,3]*.5+.5)*W,(.5-r[:,1]/r[:,3]*.5)*H,z
# the open sea floor is lit by the pen's own lamps: it dies away with the distance from it
_y,_x=np.mgrid[0:H,0:W]; _d=np.stack([((_x+.5)/W*2-1)/proj[0,0],(1-(_y+.5)/H*2)/proj[1,1],-np.ones((H,W))],-1)@view[:3,:3]; wp=pos+_d*np.minimum(dep,300)[...,None]; rr=np.maximum(np.hypot(np.maximum(abs(wp[...,0])-8,0),np.maximum(abs(wp[...,2])-8,0)),0)
c=c*(.20+.80*np.exp(-(rr/11.5)**1.5))[...,None]; del _y,_x,_d,wp
# --- rays, at a quarter of the size
q=4; h,w=H//q,W//q; yy,xx=np.mgrid[0:h,0:w]; nx=(xx+.5)/w*2-1; ny=1-(yy+.5)/h*2; dv=np.stack([nx/proj[0,0],ny/proj[1,1],-np.ones_like(nx)],-1); R=view[:3,:3]; dw=dv@R; zl=dep[q//2::q,q//2::q][:h,:w]
def noise3(shape,seed):
    r=np.random.default_rng(seed); a=0
    for o,k in ((1,8),(.5,16),(.25,32)):
        v=r.random((k,k,k)); 
        for ax_ in range(3):
            x=np.arange(64)*k/64; i=x.astype(int); f=x-i; f=f*f*(3-2*f); f=f.reshape([-1 if j==ax_ else 1 for j in range(3)]); v=np.take(v,i%k,ax_)*(1-f)+np.take(v,(i+1)%k,ax_)*f
        a=a+v*o
    return a/1.75
NV=noise3(64,3).astype('float32')
def nz(p,k): i=(p*k).astype(int)%64; return NV[i[...,0],i[...,1],i[...,2]]
fog=np.zeros((h,w,3)); jit=np.random.default_rng(1).random((h,w))
hexc=lambda s:np.array([int(s[i:i+2],16)/255 for i in (1,3,5)])**2.2
# beams: marched where the ray runs near the lamp
for sp in info['spots']:
    p=np.array(sp['p']); d=np.array(sp['d']); ca=np.cos(sp['ang']*.80); z0=-(view[:3,:3]@p+view[:3,3])[2]; L=min(13.0,sp['far']); a,b=z0-L*.9,z0+L*.9; N=34; col=hexc(sp['col'])*sp['beam']
    for i in range(N):
        z=a+(b-a)*(i+jit)/N; m=z<zl; P=pos+dw*z[...,None]; v=P-p; r=np.linalg.norm(v,axis=-1)+1e-3; cs=(v@d)/r; k=np.clip((cs-ca)/(1-ca),0,1); k=k*k*(3-2*k)
        I=k*m*np.exp(-r/7.5)/(1+(r/2.6)**1.5)*np.clip(1-r/L,0,1)*(.35+1.3*nz(P+100,3.3)**1.4); fog+=I[...,None]*col*(b-a)/N*.30
# every lamp hangs in its own ball of lit water
c0=c.copy(); wat=np.array([.010,.052,.070]); far=np.exp(-np.clip(dep-52,0,None)/21)[...,None]; far2=np.exp(-np.clip(dep-52,0,None)/46)[...,None]
sil=nz(pos+dw*np.clip(zl,0,140)[...,None]*.93+300,.9); sil=fblur(np.repeat(np.repeat(sil,q,0),q,1)[:H,:W,None],18*s)
if sil.shape[:2]!=(H,W): sil=np.pad(sil,((0,H-sil.shape[0]),(0,W-sil.shape[1]),(0,0)),'edge')
gy=np.linspace(0,1,H)[:,None,None]; murk=wat*(.30+.75*np.exp(-((gy-.30)/.34)**2))*(.6+.8*sil)
img=c*np.array([.80,1.0,1.06])*far+murk*(1-far2)*.95
f=upto(gb(fog.astype('float32'),1.2),W,H); img=img+f*np.array([.62,.98,1.05])
# bloom
b=np.minimum(g,3)*far2+np.clip(c-1.4,0,3)*.35; img=img+fblur(b,5*s)*.34+fblur(b,20*s)*.30+fblur(b,70*s)*.26+fblur(b,190*s)*.18*np.array([.6,1,1.1])
def star(x,y,r,col,k,arr):
    x0,x1,y0,y1=int(max(0,x-r)),int(min(W,x+r+1)),int(max(0,y-r)),int(min(H,y+r+1))
    if x1<=x0 or y1<=y0: return
    Y,X=np.mgrid[y0:y1,x0:x1]; d=np.hypot(X-x,Y-y)/r; arr[y0:y1,x0:x1]+=(np.clip(1-d,0,1)**2.2)[...,None]*np.asarray(col)*k
for sp in info['spots']:
    x,y,z=project([sp['p']]); f_=np.dot((pos-np.array(sp['p']))/np.linalg.norm(pos-np.array(sp['p'])),sp['d']); x,y,z=x[0],y[0],z[0]
    if 0<x<W and 0<y<H and dep[int(y),int(x)]>z-1.6: star(x,y,(44+60*max(0,f_))*s,hexc(sp['col']),.16+.7*max(0,f_),img)
for p in info['halo']:
    x,y,z=project([p]); x,y,z=x[0],y[0],z[0]
    if 0<x<W and 0<y<H and dep[int(y),int(x)]>z-1.2: star(x,y,60*s,(.55,.9,1),.5,img)
if 'spark' in info and idm.max()>0 and info.get('build'):
    sp=np.array(info['spark']); x,y,z=project([sp]); star(x[0],y[0],120*s,(.6,.85,1.0),1.6,img); star(x[0],y[0],40*s,(1,1,1),4,img)
    for i in range(70):
        v=rng.normal(size=3)*np.array([1,.8,1]); v[1]=abs(v[1])*.5; v/=np.linalg.norm(v); L=rng.random()**1.5*2.0+.25; t0=rng.random()*.35; A=sp+v*L*t0; B=sp+v*L*(t0+.35)+np.array([0,-.35*L*.35,0]); X,Y,Z=project([A,B])
        for t in np.linspace(0,1,14): star(X[0]+(X[1]-X[0])*t,Y[0]+(Y[1]-Y[0])*t,3.2*s,(1,.62,.25),1.2*(1-t*.5),img)
# bubbles and what drifts in the water
def bub(p,r,k=1):
    x,y,z=project([p]); x,y,z=x[0],y[0],z[0]
    if not(4<x<W-5 and 4<y<H-5) or dep[int(y),int(x)]<z: return
    R_=max(1.4,r*proj[1,1]/z*H/2); x0,x1,y0,y1=int(max(0,x-R_-2)),int(min(W,x+R_+3)),int(max(0,y-R_-2)),int(min(H,y+R_+3)); Y,X=np.mgrid[y0:y1,x0:x1]; d=np.hypot(X-x,Y-y)/R_; rim=np.exp(-((d-.84)/.15)**2)*(.35+.65*np.clip((-(Y-y)-(X-x)*.6)/R_*.6+.5,0,1)); hl=np.exp(-(np.hypot(X-x+.34*R_,Y-y+.38*R_)/(.22*R_))**2); lit=img[y0:y1,x0:x1].mean()+.12
    img[y0:y1,x0:x1]+=((rim*.8+hl*1.6)*np.clip(1.15-d,0,1)**.3)[...,None]*np.array([.6,.95,1.0])*k*min(lit*1.6,1.1)
bh,zb=info['bh'],info['zb']
src=[([-7.2,bh+.2,zb],46,1.0,5.5),([-6.9,bh-.3,zb+1.1],16,.6,4)]+[([p[0],p[1],p[2]],40,.55,8) for p in info['bub']]
src+=[([x,.3,z],9,.4,7) for x,z in ((9.5,-zb+2.6),(4.0,10.6),(-3,11.2),(11.5,1.0))]
for p,m,wd,ht in src:
    for i in range(m):
        t=rng.random()**1.3; e=np.array([rng.normal()*wd*(.25+t),t*ht,rng.normal()*wd*(.25+t)]); bub(np.array(p)+e,.035+.12*rng.random()**3+.03*t)
snow=np.zeros((H,W,1),'float32')
for i in range(1500):
    z=rng.uniform(22,95); x=rng.random()*W; y=rng.random()*H; yi,xi=int(y),int(x)
    if dep[yi,xi]<z: continue
    r=np.clip(60/z,0,3)*s*rng.uniform(.8,1.7)+.4; star(x,y,r*1.6,(1,),(.10+.35*rng.random()**3)*(.25+min(1.6,float(img[yi,xi].mean())*4)),snow)
for i in range(26):
    x=rng.random()*W; y=rng.random()*H; star(x,y,rng.uniform(9,26)*s,(1,),rng.uniform(.012,.035),snow)
img=img+snow*np.array([.7,1,1.05])
Y,X=np.mgrid[0:H,0:W]; v=np.hypot((X/W-.5)/.80,(Y/H-.53)/.78); img=img*(1-.80*np.clip(v-.42,0,1)**1.35*1.4).clip(.05,1)[...,None]
o=l2s(aces(img,EXP)); o=o+.12*(o*o*(3-2*o)-o); lum=o.mean(2,keepdims=True); o=o+(o-lum)*.08; o=o*np.array([.985,1.0,1.0])+np.array([.0,.006,.010])
im=Image.fromarray((np.clip(o,0,1)*255+rng.random((H,W,1))-.5).clip(0,255).astype('uint8')).resize((1280,1124),Image.LANCZOS); im=im.filter(ImageFilter.UnsharpMask(1.0,55,2)); im.save(out); print(out,im.size)

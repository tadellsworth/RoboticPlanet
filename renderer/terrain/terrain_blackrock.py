# Blackrock's rock and floor (look A, White Vein): seamless pictures from periodic noise and wrapped cells.
# Run from the repository's root: python3 renderer/terrain/terrain_blackrock.py (writes art/caves/vein-rock.webp and vein-ground.webp;
# vein-foot and vein-open are the geode look's, taken to gray)
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
N=1024
def noise(seed,beta,lo=1,ax=1.0,ay=1.0):
    r=np.random.default_rng(seed); f=np.fft.fft2(r.standard_normal((N,N))); k=np.fft.fftfreq(N)*N; kx,ky=np.meshgrid(k*ax,k*ay); q=np.hypot(kx,ky); q[0,0]=1
    f*=np.where(q<lo,0,q**(-beta/2)); f[0,0]=0; n=np.fft.ifft2(f).real; return n/n.std()
yy,xx=np.mgrid[0:N,0:N]/N
def cells(seed,n,warp=0.0,ws=5,ax=1.0):
    r=np.random.default_rng(seed); p=r.random((n,2)); q=np.concatenate([p+[a,b] for a in(-1,0,1) for b in(-1,0,1)])
    x=xx+warp*noise(ws,3.2,2); y=yy+warp*noise(ws+1,3.2,2); t=cKDTree(q*[1,ax]); d,i=t.query(np.stack([x.ravel(),y.ravel()*ax],1),k=2); return d[:,0].reshape(N,N),(d[:,1]-d[:,0]).reshape(N,N),(i[:,0]%n).reshape(N,N)
def light(h,amp,soft=.35):
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*amp; gy=(np.roll(h,-1,0)-np.roll(h,1,0))*amp; nz=1/np.sqrt(1+gx*gx+gy*gy)
    L=np.array([-.55,-.62,.56]); s=(-gx*L[0]-gy*L[1]+L[2])*nz; ao=np.clip(1+(h-gaussian_filter(h,18,mode='wrap'))*.5,.45,1.25)
    return np.clip(soft+(1-soft)*s/.56,.05,1.9)*ao
def ramp(v,cols):
    v=np.clip(v,0,1)*(len(cols)-1); i=np.minimum(v.astype(int),len(cols)-2); f=(v-i)[...,None]; c=np.array(cols,float); return c[i]*(1-f)+c[i+1]*f
def u(n): return .5+n*.2
def mix(a,b,m): return a*(1-m[...,None])+np.array(b,float)*m[...,None]
def vein(seed,w,cut=0.2,ax=1,ay=1):  # a branching vein: the zero line of a noise, thick here and thin there
    n=noise(seed,3.4,2,ax,ay); g=np.hypot(*np.gradient(n))+1e-4; d=np.abs(n)/g; k=np.clip(noise(seed+9,3,2)-cut,0,1.4)
    return np.clip(1.3-d/(w*k+.01),0,1)*(k>0.03)
def save(rgb,name): Image.fromarray(np.clip(rgb,0,255).astype('uint8')).resize((512,512),Image.LANCZOS).save(f'art/caves/{name}.webp',quality=95)
fine=noise(1,2.0,6); big=noise(2,3.2,1)

def cellv(seed,n,warp,ax=1.0):
    r=np.random.default_rng(seed); p=r.random((n,2)); 
    for _ in range(3): # (spread out evenly)
        q=np.concatenate([p+[a,b] for a in(-1,0,1) for b in(-1,0,1)]); g=r.random((6000,2)); _,i=cKDTree(q*[1,ax]).query(g*[1,ax]); off=q[i]-p[i%n]; s_=np.zeros((n,2)); w=np.zeros(n); np.add.at(s_,i%n,g-off); np.add.at(w,i%n,1); p=np.where(w[:,None]>0,s_/np.maximum(w,1)[:,None],p)
    q=np.concatenate([p+[a,b] for a in(-1,0,1) for b in(-1,0,1)]); x=xx+warp*noise(seed+40,4,2); y=yy+warp*noise(seed+41,4,2); P=np.stack([x.ravel(),y.ravel()*ax],1); Q=q*[1,ax]; d,i=cKDTree(Q).query(P,k=2)
    A,B=Q[i[:,0]],Q[i[:,1]]; e=((P-(A+B)/2)*(A-B)).sum(1)/np.linalg.norm(A-B,axis=1); v=P-A; pair=np.minimum(i[:,0]%n,i[:,1]%n)*1009+np.maximum(i[:,0]%n,i[:,1]%n)
    R=lambda z:z.reshape(N,N); return R(e),R(i[:,0]%n),R(v[:,0]),R(v[:,1]),R(pair)
mid=noise(3,3.0,4); soft=noise(4,3.6,2)
def ground_(m,amp,base=.45): return np.clip(light(m,amp,base),.2,1.7)
def rockc(seed,n,cols,ax=1.0,crack=.006,tilt=1.0,warp=.004,rough=1.0):
    e,i,vx,vy,pair=cellv(seed,n,warp,ax); r=np.random.default_rng(seed+7); a=r.standard_normal((n,2)); k=n**.5
    e2,i2,wx,wy,_=cellv(seed+1,n*5,warp*1.5,ax); b=r.standard_normal((n*5,2)); k2=(n*5)**.5
    m=tilt*(a[i,0]*vx+a[i,1]*vy)*22/ (k/4) + tilt*(b[i2,0]*wx+b[i2,1]*wy)*16/(k2/9)*.8+rough*(.10*mid+.018*fine)
    s=ground_(m,16,.35); g=np.clip(e/crack,0,1); g2=np.clip(e2/(crack*.5),0,1); g2=1-(1-g2)*.45
    t=r.random(n); c=ramp(.5+.13*soft+(t[i]-.5)*.5,cols); lip=np.exp(-((e-crack*1.6)/(crack*.8))**2)*.22
    return c*((s*(.12+.88*g)*g2+lip)[...,None]),e,pair,s
def seams(e,pair,seed,share,w):
    t=np.random.default_rng(seed).random(1200000)[pair%1200000]; ww=w*np.clip(.75+.5*noise(seed+2,3.2,2),.15,1.9)*(t<share); return np.clip((ww-e)/.0014,0,1)
def floorc(seed,cols,n,crack=.0035,pebble=700,pcol=(90,90,94),grit=.03,dustcol=None):
    e,i,vx,vy,_=cellv(seed,n,.006); r=np.random.default_rng(seed+1); a=r.standard_normal((n,2)); dust=np.clip(.45+.6*noise(seed+3,3.8,1),0,1)
    m=(a[i,0]*vx+a[i,1]*vy)*4*(1-dust)+.16*mid*(.4+.6*(1-dust))+.1*soft+grit*fine; s=ground_(m,12,.55); g=1-(1-np.clip(e/crack,0,1))*(1-dust)*.72
    t=r.random(n); c=ramp(.5+.10*soft+(t[i]-.5)*.55*(1-dust),cols)
    if dustcol: c=mix(c,dustcol,dust*.7)
    c=c*(s*g)[...,None]; P=r.random((pebble,2)); R=.0016+.0055*r.random(pebble)**5
    for (px,py),q in zip(P,R):
        w=int(q*N*2.2)+2; X=np.arange(int(px*N)-w,int(px*N)+w); Y=np.arange(int(py*N)-w,int(py*N)+w); gx,gy=np.meshgrid(X,Y); dx=(gx-px*N)/(q*N); dy=(gy-py*N)/(q*N); ix=np.ix_(Y%N,X%N)
        sh=np.clip(1.25-np.hypot(dx-.5,dy-.6),0,1)*.5; bb=c[ix]*(1-sh[...,None]); in_=np.hypot(dx,dy)<1; l=np.clip(.8-.4*dx-.45*dy,.3,1.5); bb[in_]=(np.array(pcol)*l[...,None])[in_]; c[ix]=bb
    return c
# A. White Vein
c,e,pair,s=rockc(11,16,[(30,31,35),(44,46,51),(58,60,66)]); v=np.maximum(seams(e,pair,5,.55,.011),0); e3,_,_,_,p3=cellv(77,34,.012); v=np.maximum(v,seams(e3,p3,8,.28,.004)); c=mix(c,(0,0,0),v)+v[...,None]*np.array([222,220,212])*np.clip(.62+.33*s+.05*fine,.4,1.15)[...,None]; save(c,'vein-rock')
save(floorc(12,[(104,106,110),(126,127,129),(146,145,142)],26,pcol=(74,76,82),dustcol=(150,149,146)),'vein-ground')

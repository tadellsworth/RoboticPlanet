# The medals beside player names (ART_GUIDE.md): from m-<id>.png (masks.js), in the folder it's run in. B is the look in the game.
import numpy as np, sys
from PIL import Image
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as gf
N=1000; Y,X=np.mgrid[0:N,0:N].astype(float); X-=499.5; Y-=499.5; Rr=np.hypot(X,Y); A=np.arctan2(Y,X)
rng=np.random.default_rng(4)
METAL=dict(gold=[(38,20,4),(150,92,20),(238,180,70),(255,244,200)],silver=[(18,22,28),(96,106,118),(190,200,210),(255,255,255)],bronze=[(30,12,6),(118,60,30),(208,128,76),(255,226,190)],steel=[(8,11,16),(44,54,66),(104,120,136),(226,238,248)])
def ramp(c,t):
    c=np.array(c,float); return np.stack([np.interp(t,[0,.38,.72,1],c[:,i]) for i in range(3)],-1)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def dome(m,w): d=np.minimum(edt(m),w)/w; return np.sqrt(1-(1-d)**2)
def shade(h,metal,rough=1.5,tex=None):
    h=gf(h,rough); gy,gx=np.gradient(h); n=np.stack([-gx,-gy,np.ones_like(h)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True)
    ry=2*n[...,2]*n[...,1]; rx=2*n[...,2]*n[...,0]              # the reflection's way: up is the sky
    up=-ry*.86-rx*.5+(-Y-X*.6)/N*.42
    t=.50+.50*np.tanh(up*1.75)+.10*np.sin(up*7+.6)
    L=np.array([-.45,-.62,.64]); L/=np.linalg.norm(L); H=L+[0,0,1]; H/=np.linalg.norm(H); t+=.7*np.clip(n@H,0,1)**34
    ao=np.clip((gf(h,16)-h)/26,0,1); t=t*(1-.62*ao)
    t+=gf(rng.normal(0,1,(N,N)),(0.6,5))*.035
    if tex is not None: t+=tex
    return ramp(METAL[metal],np.clip(t,0,1)),n
def emblem(k,s=1.0,dy=0):
    im=Image.open(f'm-{k}.png').convert('L'); z=int(N*s); c=Image.new('L',(N,N)); c.paste(im.resize((z,z),Image.LANCZOS),((N-z)//2,(N-z)//2+dy)); a=np.asarray(c,float)/255
    m=a>.35; return m,dome(m,20)*(.55+.45*gf(a,2))*24
def out(rgb,al,n,f,shadow=True):
    a=np.clip(al,0,1); im=np.dstack([np.clip(rgb,0,255),a*255]).astype('uint8'); return Image.fromarray(im,'RGBA').resize((500,500),Image.LANCZOS)
def aa(d): return np.clip(d+.5,0,1)
def ring(r0,r1,w=14): m=(Rr>r0)&(Rr<r1); return m,dome(m,w)
def lookA(k,metal,crown=0):                                    # struck coin: all one metal, beads round the rim
    sz=470; m,e=emblem(k,.98); h=np.zeros((N,N)); f=ring(sz-52,sz,20)[1]*30; h=np.maximum(h,f)
    q=((A/(2*np.pi)*64)%1-.5)*2*np.pi*394/64; b=np.hypot(q,Rr-394); h=np.maximum(h,np.sqrt(np.clip(1-(b/15)**2,0,1))*17)
    h=np.maximum(h,e); field=(Rr<372)&~m; tex=np.where(field,-.2+.05*np.sin(Rr*.9)*0,0)+np.where(field,gf(rng.normal(0,1,(N,N)),1.3)*.12,0)
    rgb,_=shade(h,metal,tex=tex); return out(rgb,aa(sz-Rr),0,0)
def lookB(k,metal,col,gem=None,sc=.95,rays=36):                          # enamel: coloured glass over a cut sunburst, a metal emblem on it
    sz=470; m,e=emblem(k,sc); h=ring(sz-34,sz,16)[1]*26; h=np.maximum(h,ring(sz-78,sz-50,12)[1]*17)
    n0=48; q=(A/(2*np.pi)*n0)%1; h+=np.where((Rr<sz-36)&(Rr>sz-48),0,0)
    h=np.maximum(h,e); rgb,_=shade(h,metal)
    en=(Rr<sz-79)&~m; c=np.array(col,float); cut=np.abs(((A/(2*np.pi)*rays)%1)-.5)*2; g=.42+.5*cut*ss(0,260,Rr)+.16*np.sin(Rr*.16)*.3
    g=g*(1.12-.62*(Rr/391)**2.2); base=c*g[...,None]*1.45
    ao=np.clip(gf(m.astype(float),16),0,1)+np.clip(gf((Rr>sz-79).astype(float),14),0,1)*.9; base*=(1-.62*np.clip(ao,0,1))[...,None]
    gl=ss(392,300,np.hypot(X+20,Y+60))*ss(-20,-330,Y+X*.35)*.36; base=base+(255-base)*gl[...,None]
    w=gf(en.astype(float),1.0)[...,None]; rgb=rgb*(1-w)+base*w; return out(rgb,aa(sz-Rr),0,0)
def hexd(s):                                                    # distance inside a rounded, flat-topped shield-hexagon
    d=np.full((N,N),1e9); 
    for i in range(6): a=np.pi/6+i*np.pi/3; d=np.minimum(d,s-(X*np.cos(a)+Y*np.sin(a)))
    return np.minimum(d,s*1.105-Rr)
def lookC(k,col,metal='steel'):                                  # plated steel with the emblem lit from within
    d=hexd(425); m,e=emblem(k,.88); o=d>0; rim=o&(d<46); h=dome(rim,16)*26; inn=(d>62)&(d<74); h=h-inn*10.
    for i in range(6):
        a=i*np.pi/3; b=np.hypot(X-432*np.cos(a),Y-432*np.sin(a)); h=np.maximum(h,np.sqrt(np.clip(1-(b/19)**2,0,1))*30*(b<19)+(b<19)*8)
    h=h-dome(m,14)*0-m*12.; tex=np.where((d>74)&~m,-.17+.05*(np.abs(((X+Y)/26)%1-.5)<.12),0); rgb,_=shade(h,metal,tex=tex)
    c=np.array(col,float); core=gf(m.astype(float),1.2)[...,None]; edge=np.clip(dome(m,26),0,1)[...,None]; hot=c+(255-c)*(edge**2*.72)
    rgb=rgb*(1-core)+hot*core; gl=(gf(m.astype(float),16)*.75+gf(m.astype(float),48)*.8)*(1-m)*(d>0); rgb=rgb+c*gl[...,None]*.9
    li=gf(inn.astype(float),1.5); rgb=rgb*(1-li[...,None])+hot.max()*0+ (c*.9+30)*li[...,None]; rgb+=c*(gf(inn.astype(float),12)*.7)[...,None]
    return out(rgb,aa(d),0,0)
def creator():
    base=np.asarray(lookB('creator','gold',(92,34,168),sc=1.0,rays=60).resize((760,760),Image.LANCZOS)); 
    # a sunburst of gold points behind it, and a gem set at the top
    w=.5+.5*np.cos(A*16); w2=.5+.5*np.cos(A*16+np.pi); r=402+92*w**5+48*w2**7; d=(r-Rr); m=d>0; h=dome(m,30)*22+np.abs(((A/(2*np.pi)*16)%1)-.5)*-26*ss(370,420,Rr); rgb,_=shade(np.where(m,h,0),'gold')
    im=Image.fromarray(np.dstack([np.clip(rgb,0,255),aa(d)*255]).astype('uint8'),'RGBA'); im.alpha_composite(Image.fromarray(base),(120,120))
    gx,gy=0,-368; gr=np.hypot(X-gx,Y-gy); hh=np.where(gr<62,dome(gr<62,14)*26,0); s,_=shade(hh,'gold'); a=np.arctan2(Y-gy,X-gx); fc=.5+.5*np.cos(np.round(a/(np.pi/4))*2.4+1); fc=np.where(gr<22,.95,fc*.75+.12); gem=np.array([80,225,255.])*fc[...,None]+40*fc[...,None]; g=(gr<44); s[g]=gem[g]
    im.alpha_composite(Image.fromarray(np.dstack([np.clip(s,0,255),aa(62-gr)*255]).astype('uint8'),'RGBA')); return im.resize((500,500),Image.LANCZOS)
K=['planet','missile','crystal','gear','bolt','murmur','bison','warbot']
MA=['silver','bronze','gold','bronze','silver','gold','bronze','silver']
EN=[(30,110,200),(205,52,30),(24,160,120),(196,120,16),(28,44,120),(110,36,170),(120,64,30),(30,72,84)]
GL=[(70,170,255),(255,96,50),(70,240,190),(255,176,50),(120,150,255),(190,90,255),(255,140,90),(90,225,240)]
if __name__=='__main__':
    for i,k in enumerate(K): lookA(k,MA[i]).save(f'A-{k}.png'); lookB(k,'gold' if i%2 else 'silver',EN[i]).save(f'B-{k}.png'); lookC(k,GL[i]).save(f'C-{k}.png')
    creator().save('creator.png')

import sys, json, numpy as np
import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from sea import *
D=out('pdome'); W,H=1280,1124
v=sys.argv[1]; n=f'{v}-hero'; dst=sys.argv[2] if len(sys.argv)>2 else D+f'pdome-{v}-hero.png'; AZ,EL,DIST=[float(x) for x in (sys.argv[3] if len(sys.argv)>3 else ('42,30,188' if v=='b' else '27,30,188')).split(',')]
def raw(k): return np.asarray(Image.open(f'{D}w/{n}.{k}.png').convert('RGB')).astype('float32')/255
def dn(a): s=a.shape[1]//W; return a.reshape(H,s,W,s,-1).mean((1,3)) if s>1 else a
L=lambda k: dn(raw(k))
def blur(a,r):
    f=4 if r>12 else 1
    def g(x,r):
        for _ in range(3):
            for ax in (0,1):
                k=max(1,int(r)); p=np.pad(x,[(k+1,k) if i==ax else (0,0) for i in (0,1)],mode='constant'); c=np.cumsum(p.astype('float64'),ax); m=x.shape[ax]
                x=(np.take(c,range(2*k+1,2*k+1+m),ax)-np.take(c,range(0,m),ax))/(2*k+1)
        return x.astype('float32')
    o=[]
    for c in range(a.shape[-1]):
        i=Image.fromarray(a[...,c].astype('float32'),'F'); i=i.resize((W//f,H//f),Image.BOX) if f>1 else i
        q=g(np.asarray(i),r/f); o.append(np.asarray(Image.fromarray(q,'F').resize((W,H),Image.BICUBIC)) if f>1 else q)
    return np.stack(o,-1)
add=lambda a,b: 1-(1-a)*(1-np.clip(b,0,.999))
hero=L('hero'); gl=L('hglow'); sp=L('hspill'); glass=L('hglass')
e=raw('hdepth'); s=e.shape[1]//W; e=e[s//2::s,s//2::s]; d=(e*np.array([1,1/255,1/65025])).sum(2)*900
# ---- where every pixel is
az,el=np.radians(AZ),np.radians(EL); at=np.array([0,3.5,0]); cp=at+DIST*np.array([np.cos(el)*np.sin(az),np.sin(el),np.cos(el)*np.cos(az)])
fw=(at-cp)/DIST; rt=np.cross(fw,[0,1,0]); rt/=np.linalg.norm(rt); up=np.cross(rt,fw); th=np.tan(np.radians(13.5))
yy,xx=np.mgrid[0:H,0:W].astype('float32'); nx=(xx+.5)/W*2-1; ny=1-(yy+.5)/H*2
dr=fw+rt*(nx*th*W/H)[...,None]+up*(ny*th)[...,None]; dr/=np.linalg.norm(dr,axis=2,keepdims=True); P3=cp+dr*d[...,None]; r=np.hypot(P3[...,0],P3[...,2]); r=np.where(d>850,400,r)
def proj(p): q=np.array(p)-cp; z=q@fw; return ((q@rt)/z/(th*W/H)+1)/2*W,(1-(q@up)/z/th)/2*H
inside=np.clip((33-r)/2,0,1)[...,None]
# ---- the light only reaches so far
out_=np.clip(r-37,0,None); fall=np.exp(-out_/26)[...,None]; amb=.24+.76*fall
im=hero*np.where(inside>0,1,amb); 
im=add(im,sp*np.array([1.,.72,.44])*np.exp(-out_/20)[...,None]*(.4 if v=='b' else 1.05)*(1-inside))
hal=np.exp(-out_/8.5)[...,None]*(1-inside)*np.clip(1-P3[...,1:2]/9,0,1); im=add(im,hero*hal*np.array([1.5,.95,.5])*.9)
lum=im.mean(2,keepdims=True)
# ---- the water: it eats the red first, then everything
w=(np.clip(d-(DIST-42),0,None)*(1-inside[...,0]*.88)+out_*.8); T=np.exp(-w[...,None]*np.array([.0125,.0052,.0042])); sea=np.array([.62,1.04,1.16])*np.clip(out_/34,0,1)[...,None]+np.array([1,1,1])*(1-np.clip(out_/34,0,1)[...,None]); im=(im*.82+lum*.18)*T*np.where(inside>0,1,sea)
fogc=np.array([.006,.050,.074]); near=np.exp(-np.hypot((xx-W*.5)/520,(yy-H*.52)/430)**2)[...,None]
im=im+fogc*(1-np.exp(-w/70))[...,None]*(.35+1.9*near)
# ---- glow: lamps, the warm shell, shafts through the lattice
wm=np.clip(hero-.30,0,1)*inside*np.array([1.,.72,.42]); wm=np.clip(wm,0,.6)
cx,cy=proj((0,8,0)); Z=wm.copy(); acc=np.zeros_like(wm); small=Image.fromarray((np.clip(wm,0,1)*255).astype('uint8')); 
for i in range(26):
    k=1+.030*i; a=(1/k,0,cx-cx/k,0,1/k,cy-cy/k); acc+=np.asarray(small.transform((W,H),Image.AFFINE,a,Image.BILINEAR)).astype('float32')/255*(1-i/26)
acc=blur(acc/13,3); im=add(im,acc*(1-inside*.85)*.5)
im=add(im,(blur(wm,26)*.42+blur(wm,90)*.62)*np.array([1.,.74,.50])*(1-inside*.72))
# inside: the lamplight amber, the shadows kept, the team's own lights left cold
q=im.max(2,keepdims=True); cool=np.clip((im[...,2:3]-im[...,0:1]*1.15-.05)*4,0,1); cv=np.clip((im-.055)*1.13,0,1); cv=cv*(1-.35)+.35*(cv*cv*(3-2*cv)); wa=cv*(np.array([1.15,.96,.74])*(1-cool)+np.array([1.0,1.02,1.03])*cool); im=im*(1-inside)+inside*wa
im=add(im,blur(gl,2.5)*.62+blur(gl,13)*.72+blur(gl,46)*.5)
# a breath of cold light from above behind it
im=im*(1-.0)+np.array([.004,.016,.022])*near
PI_=Image.fromarray((im.clip(0,1)*255).astype('uint8'))
# ---- motes near and far, then bubbles from the locks and the ring
rs=np.random.RandomState(12); m=Image.new('RGB',(W*2,H*2)); dd=ImageDraw.Draw(m)
for i in range(900):
    x,y=rs.rand()*W,rs.rand()*H; q=np.exp(-np.hypot((x-cx)/430,(y-cy)/360)**2); wr=rs.rand()<.55; b=int((18+170*q)*rs.rand()**1.5); s_=.6+1.5*rs.rand()**3; c=(b,int(b*.82),int(b*.6)) if (wr and q>.35) else (int(b*.6),int(b*.95),b)
    dd.ellipse((x*2-s_*2,y*2-s_*2,x*2+s_*2,y*2+s_*2),fill=c)
m1=np.asarray(m.filter(ImageFilter.GaussianBlur(1.2)).resize((W,H),Image.LANCZOS)).astype('float32')/255
m=Image.new('RGB',(W,H)); dd=ImageDraw.Draw(m)
for i in range(26):
    x,y=rs.rand()*W,rs.rand()*H; s_=4+9*rs.rand(); b=int(16+34*rs.rand()); dd.ellipse((x-s_,y-s_,x+s_,y+s_),fill=(int(b*.5),int(b*.9),b))
m2=np.asarray(m.filter(ImageFilter.GaussianBlur(3.5))).astype('float32')/255
im=np.asarray(PI_).astype('float32')/255; im=add(add(im,m1*.8),m2*.55); PI_=Image.fromarray((im.clip(0,1)*255).astype('uint8'))
g=[]
for (x,y,z,n_,sp_,hh) in [(3,7,38,30,8,-190),(39,7,-3,34,9,-230),(-30,6,24,16,6,-200),(28,5,26,18,6,-210),(-40,6,2,14,6,-190)]:
    a,b=proj((x,y,z)); g.append((a,b,n_,sp_,18,hh))
PI_=bubbles(PI_,g,seed=7)
im=np.asarray(PI_).astype('float32')/255; vg=np.hypot((xx-W*.5)/(W*.72),(yy-H*.53)/(H*.72)); im=im*np.clip(1.1-.62*np.clip(vg-.25,0,None)**1.6,.12,1.1)[...,None]
im=np.clip(im,0,1); im=im*(1-.10)+.10*(im*im*(3-2*im)); im=np.power(im,.94)
Image.fromarray((im.clip(0,1)*255).astype('uint8')).save(dst); print(dst)

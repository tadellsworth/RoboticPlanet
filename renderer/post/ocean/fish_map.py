# the game view: fish_map.py <v> -> sea_fish-<v>-map.png. Two Dry Suit warbots with their lamps lit, a shoal parting round the first,
# a calm shoal in the dark, the big fish on its own
import sys, json, math, sea
from sea import *
from fish_util import hdr,l2s,tone,blur,ss
DW,DS=sea.out('deep'),sea.out('sea_fish'); W,H,T=1280,420,170; S=int(.75*T); v=sys.argv[1]; F=DS+'w/'
def arg(k,d): return next((float(a.split('=')[1]) for a in sys.argv[2:] if a.startswith(k+'=')),d)
# a fish as two layers: what the light falls on (display colours, not multiplied), and what it glows itself
def layers(n,size,e=.95):
    h=hdr(F+n+'.hdr.png'); a=np.asarray(Image.open(F+n+'.alpha.png').convert('L')).astype('float32')[...,None]/255; lm=h.max(2,keepdims=True)
    k=np.clip((lm-1.5)/2.5,0,1) if v!='a' else np.zeros_like(lm); g=h*k
    if v=='b': cold=np.clip(1-(h[...,:1]-h[...,2:])/np.maximum(lm,1e-3)*3,0,1); g=g*(1-cold)+k*cold*np.array([5.4,8.2,7.0],'float32')*(5.2 if size<200 else .42)   # the small ones' lights would sink between the pixels
    b=np.where(a>1e-3,np.minimum(h,1.5+0*h)/np.maximum(a,1e-3),0)*(1-k)
    f=lambda z:np.asarray(Image.fromarray(z.astype('float32')).resize((size,size),Image.BOX if z.shape[0]>size*3 else Image.LANCZOS))
    P=l2s(tone(b*e))*a; P=np.stack([f(P[...,i]) for i in range(3)],2); A=f(a[...,0]); G=np.stack([f(g[...,i]) for i in range(3)],2); return np.dstack([P,A,G]).astype('float32')
SM=12.0; px=lambda k:max(8,int(round(k)))
FR=[layers(f'm{v}{f}',120,{'a':1.7,'b':.8,'c':.86}[v]) for f in range(8)]; BG=layers('B'+v,300,{'a':1.25,'b':1.7,'c':.80}[v])
def turn(L,size,ang): # -> premultiplied rgb, alpha, glow, turned by ang (degrees, anticlockwise on the screen)
    n=int(size*1.5)|1; out=[]
    for i in range(L.shape[2]):
        im=Image.fromarray(L[...,i]); k=L.shape[0]/size; c,s=math.cos(math.radians(ang)),math.sin(math.radians(ang)); m=L.shape[0]/2; r=n/2; SSs=3
        big=im.transform((n*SSs,n*SSs),Image.AFFINE,(c*k/SSs,-s*k/SSs,m-(c-s)*k*r,s*k/SSs,c*k/SSs,m-(s+c)*k*r),Image.BILINEAR); out.append(np.asarray(big.resize((n,n),Image.BOX)))
    return np.stack(out,2)
wb=json.load(open(DW+'w/warbot-b-0.geom.json'))['marks']; LP=[((wb[k][0]-.5)*S,(wb[k][1]-.5)*S) for k in ('lamp0','lamp1')]
WB=Image.open(DW+'w/warbot-b-0.png').convert('RGBA'); units=[(478,236),(836,128)]
g=sea_ground(W,H,T,57); a=np.asarray(g).astype('float32')/255; base=np.asarray(water(g,[(W*.45,H*.5,760,(120,200,215),.10)],1.0)).astype('float32')/255
yy,xx=np.mgrid[0:H,0:W].astype('float32'); lit=np.zeros((H,W,3),'float32'); haze=np.zeros((H,W,3),'float32')
for x,y in units:
    for lx,ly in LP:
        dx,dy=xx-x-lx,yy-y-ly; d=np.hypot(dx,dy)+1e-3; an=np.arctan2(dy,dx)-.05*(1 if ly>0 else -1); t=d/T
        cone=(1-ss(.17,.40,np.abs(an)))*(dx>-2); core=(1-ss(.05,.30,np.abs(an)))*(dx>-2)
        lit+=(cone*ss(.02,.55,t)*np.exp(-np.maximum(t-.35,0)*.95)*(1-ss(1.5,2.4,t))*.95)[...,None]*np.array([.62,1.,.95],'float32')
        haze+=(core*np.exp(-t*2.0)*(1-ss(1.3,2.2,t))*.17)[...,None]*np.array([.45,1.,.95],'float32')
lit=1.25*(1-np.exp(-lit*1.05))
# ---- where the fish are: [x, y, heading (screen degrees, anticlockwise), size, height above the floor 0..1, frame]
R=np.random.RandomState(12); fish=[]
def far(x,y,m): return all((x-f[0])**2+((y-f[1])*1.25)**2>m*m for f in fish)
cx,cy=units[0][0]+6,units[0][1]; Rx,Ry=92,66   # the first shoal streams past the warbot like water round a stone
def flow(x,y):
    X,Y=(x-cx)/Rx,(y-cy)/Ry; r2=X*X+Y*Y; u=-(1-(X*X-Y*Y)/(r2*r2)); w=2*X*Y/(r2*r2); return u*Rx,w*Ry,r2,Y*(1-1/max(r2,1e-3))*Ry
n=0; tries=0
while n<44 and tries<60000:
    tries+=1; x=cx+R.uniform(-150,255); y=cy+R.uniform(-160,160); u,w,r2,psi=flow(x,y)
    if r2<1.12 or abs(psi)>(58 if x<cx+90 else 58-14*(x-cx-90)/165) or not far(x,y,25+R.rand()*5): continue
    fish.append([x,y,math.degrees(math.atan2(-w,u))+R.randn()*5,R.uniform(.90,1.14),R.uniform(.35,1),int(x*.11+R.randint(3))%8]); n+=1
n=0; tries=0
while n<23 and tries<60000:   # the second one, resting in the dark
    tries+=1; x=R.uniform(26,286); y=R.uniform(30,390); q=(x-150)/125; w=(y-(196-62*q+30*q*q))/54
    if q*q+w*w>1 or not far(x,y,29+R.rand()*5) or (x>262 and y>150): continue
    fish.append([x,y,24-22*q+R.randn()*5,R.uniform(.92,1.12),R.uniform(.3,.9),R.randint(8)]); n+=1
bigx,bigy,biga={'a':(1092,262,196),'b':(1100,268,163),'c':(1092,266,200)}[v]; BS={'a':104,'b':116,'c':110}[v]
sm=px(arg('sm',30))*{'a':1.05,'b':1.12,'c':1.04}[v]
items=[(turn(FR[f],sm*s*(.92+.12*h),A),x,y,h,0) for x,y,A,s,h,f in fish]+[(turn(BG,BS,biga),bigx,bigy,.45,1)]
# ---- shadows first: down and to the right in the dark, away from the lamps inside a beam
L=lit.mean(2); sh=np.zeros((H,W),'float32'); gl=np.zeros((H,W,3),'float32')
def add(dst,q,x,y,mode):
    n=q.shape[0]; x0,y0=int(round(x-n/2)),int(round(y-n/2)); X0,Y0=max(0,x0),max(0,y0); X1,Y1=min(W,x0+n),min(H,y0+n)
    if X1<=X0 or Y1<=Y0: return
    s=q[Y0-y0:Y1-y0,X0-x0:X1-x0]; d=dst[Y0:Y1,X0:X1]
    if mode=='max': np.maximum(d,s,out=d)
    elif mode=='add': d+=s
    else: d*=(1-s[...,3:4]); d+=s[...,:3]
for q,x,y,h,b in items:
    ix,iy=int(np.clip(x,0,W-1)),int(np.clip(y,0,H-1)); l=min(1,L[iy,ix]*1.3); dx,dy=(4+4*h,7+7*h) if not b else (9,13)
    if l>.1: ux,uy=min(units,key=lambda u:math.hypot(x-u[0]-60,y-u[1])+(0 if x>u[0] else 9999)); r=math.hypot(x-ux-40,y-uy)+1; dx,dy=dx*(1-l)+l*(x-ux-40)/r*(10+7*h),dy*(1-l)*.9+l*((y-uy)/r*14+4)
    add(sh,q[...,3]*(.62+.25*l),x+dx,y+dy,'max')
sh=np.clip(blur(sh,1.7)*1.05,0,.8)
out=base+a*lit*.92+lit*np.array([.012,.026,.028],'float32'); nz=sea._noise(W,H,46,5); out*=(.9+.2*nz[...,None]); out*=(1-sh[...,None])
im=out.clip(0,1)
def silt(q,x,y,seed): # a wisp of silt behind the tracks (as in the warbot's own map)
    m=np.zeros((H,W),'float32'); r=np.random.RandomState(seed)
    for side in (-1,1):
        for j in range(14):
            t=j/13; X=x-(S*.40+t*S*.95); Y=y+side*S*(.235-.05*t)+r.randn()*3*(1+t*2); w=6+17*t; m+=np.exp(-(((xx-X)/(w*1.9))**2+((yy-Y)/w)**2))*(.30*(1-t)**.9)
    def st(cell,sd): z=sea._noise(W//3+8,H,cell,sd); return np.asarray(Image.fromarray((z*255).astype('uint8')).resize((W,H),Image.BICUBIC)).astype('float32')/255
    m=np.clip(m*((st(16,seed)*.5+st(9,seed+1)*.3+sea._noise(W,H,9,seed+2)*.2)*1.5-.12),0,.5)[...,None]; return q*(1-m)+np.array([.30,.45,.45])*m
for i,(x,y) in enumerate(units): im=silt(im,x,y,40+i)
if v=='b':   # what the living lights throw on the sand: the lure's warm pool under the head, a breath of pearl under the shoal
    ca,sa=math.cos(math.radians(biga)),math.sin(math.radians(biga)); lx,ly=bigx+BS*.42*ca,bigy-BS*.42*sa; d2=((xx-lx-4)**2+((yy-ly-9)*1.12)**2); pool=np.exp(-d2/(30**2))*.95+np.exp(-d2/(66**2))*.42; im=im+(a*pool[...,None]*np.array([.98,.78,.44],'float32')*.72+pool[...,None]*np.array([.034,.026,.012],'float32'))*(1-sh[...,None]*.75)
    pw=np.zeros((H,W),'float32')
    for f_ in fish: pw+=np.exp(-((xx-f_[0]-3)**2+(yy-f_[1]-7)**2)/(17**2))
    im=im+a*np.minimum(pw,1.2)[...,None]*np.array([.05,.26,.22],'float32')*.70
im=Image.fromarray((im.clip(0,1)*255).astype('uint8'))
for x,y in units: put(im,WB,x,y,S,0,.6,(5,7))
q0=np.asarray(im).astype('float32')/255; q0=q0.copy()
AMB=np.array({'a':[.60,.74,.80],'b':[.24,.30,.34],'c':[.66,.66,.68]}[v],'float32')*arg('amb',1); AMBB=np.array({'a':[.86,1.0,1.04],'b':[.62,.74,.80],'c':[.74,.74,.76]}[v],'float32'); LC={'a':1.05,'b':.38,'c':.62}[v]*arg('lk',1)
for q,x,y,h,b in sorted(items,key=lambda t:t[3]):
    ix,iy=int(np.clip(x,0,W-1)),int(np.clip(y,0,H-1)); l=lit[max(0,iy-8):iy+9,max(0,ix-8):ix+9].mean((0,1)); k=(AMBB if b else AMB*(.84+.2*h))+np.minimum(l,1.1)*LC
    q=q.copy(); q[...,:3]=np.minimum(q[...,:3]*k,q[...,3:4]); add(q0,q[...,:4],x,y,'over'); add(gl,q[...,4:7],x,y,'add')
if v!='a':
    gs={'b':.80,'c':.35}[v]*arg('gk',1); b1=blur(gl,1.0)*(2.6 if v=='b' else .9)+blur(gl,4)*(2.5 if v=='b' else 1.2)+blur(gl,12)*(2.3 if v=='b' else 3.4); q0=1-(1-q0)*np.exp(-(gl*3.2+b1*np.array([.80,1.05,1.0]))*gs*.6)
q=1-(1-q0.clip(0,1))*(1-haze.clip(0,.8)*.8); im=Image.fromarray((q.clip(0,1)*255).astype('uint8'))
im=glow(im,[(x+lx+3,y+ly,15,(215,255,245),.55) for x,y in units for lx,ly in LP])
im=bubbles(im,[(x-S*.40,y-6,8,4,-34,-30) for x,y in units],11)
R=np.random.RandomState(3); q=np.asarray(im).astype('float32')/255; sn=np.zeros((H,W),'float32')
for _ in range(420): sn[R.randint(H),R.randint(W)]=R.rand()**2*1.6
q=q+blur(sn,.9)[...,None]*2.2*(np.array([.10,.16,.17])+lit*.55); vg=1-.24*ss(.66,1.2,np.hypot((xx-W/2)/(W/2),(yy-H/2)/(H/2)*.8)); q*=vg[...,None]
Image.fromarray((q.clip(0,1)*255).astype('uint8')).save(DS+f'sea_fish-{v}-map.png'); print(v,len(fish),'fish')

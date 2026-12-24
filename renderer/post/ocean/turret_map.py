"""The Torpedo Turret's concept picture, as from the game's camera, on sea.py's sea floor at 170 px a tile: python3 turret_map.py <a|b|c>
Three of ours, one just firing at a red Pike; a red one far left; a Dry Suit warbot for scale. (deep_map.py's and sub_map.py's ways.)
Reads w/<v>-base-<t>, w/<v>-h<k>-<t>, w/<v>-f<k> (the head just fired), all as run.js leaves them, and the picks' own sprites."""
import sys, os, json, numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import sea; from sea import *; from sub_top import fin
O=out('torpturret'); W_=O+'w/'
v=sys.argv[1]; W,H,T=1280,420,170; F=T*1.34933; CX,CY=.5,.62128
C=(150,225,245); RD=(255,150,160)
G=[(104,214,'1',2),(330,138,'0',10),(604,296,'0',15),(926,322,'0',14)]           # x, y of the tile's middle, team, heading
fire=2; pk=(1100,122); wb=(400,340,-6)
def geo(n): return json.load(open(W_+n+'.geom.json'))['marks']
def nm(i): x,y,t,k=G[i]; return f'{v}-f{k}' if i==fire else f'{v}-h{k}-{t}'
def P(i,m): x,y,t,k=G[i]; q=geo(nm(i))[m]; return np.array([x+(q[0]-CX)*F,y+(q[1]-CY)*F])
yy,xx=np.mgrid[0:H,0:W].astype('float32'); ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
g=sea_ground(W,H,T,{'a':3,'b':22,'c':31}[v]); a=np.asarray(g).astype('float32')/255
pl=[(W*.5,H*.5,780,(120,200,215),.07)]+[(x,y+26,150,C if t=='0' else RD,.40) for x,y,t,k in G]+[(pk[0]+6,pk[1]+44,190,RD,.36),(pk[0]-190,pk[1]+46,150,(255,236,205),.62),(wb[0]+10,wb[1],90,C,.35)]
base=np.asarray(water(g,pl,1.02)).astype('float32')/255; lit=np.zeros((H,W,3),'float32'); haze=np.zeros((H,W,3),'float32')
nz=sea._noise(W,H,46,21)*.6+sea._noise(W,H,17,22)*.4
for i in range(len(G)):
    p,q=P(i,'lamp'),P(i,'lampf'); dv=q-p; th=np.arctan2(dv[1],dv[0]); dx,dy=xx-p[0],yy-p[1]; s=dx*np.cos(th)+dy*np.sin(th); e=-dx*np.sin(th)+dy*np.cos(th); d=np.hypot(dx,dy)+1e-3; an=np.arctan2(e,s); t=d/T
    cone=(1-ss(.10,.36,np.abs(an)))*(s>-2); lit+=(cone*ss(.05,.7,t)*np.exp(-np.maximum(t-.4,0)*1.25)*(1-ss(1.3,2.1,t))*.95)[...,None]*np.array([.72,1.,.95],'float32')
    haze+=((1-ss(.04,.27,np.abs(an)))*(s>-2)*np.exp(-t*1.9)*(1-ss(1.1,1.9,t))*.30*(.55+.9*nz))[...,None]*np.array([.62,1.,.98],'float32')
s=(pk[0]-118-xx); e=(yy-pk[1]-s*.08)/(7+np.maximum(s,0)*.30); haze+=((s>0)*(np.exp(-e**4)*.6+np.exp(-(e*2.2)**2)*.6)*np.exp(-np.maximum(s,0)/95)*.5*(.55+.9*nz))[...,None]*np.array([.80,.95,.98],'float32')
lit=1.25*(1-np.exp(-lit*1.05)); o=base+a*lit*.85+lit*np.array([.012,.026,.028],'float32'); im=Image.fromarray((o.clip(0,1)*255).astype('uint8')).convert('RGBA')
def shadow(im,s,x,y,off,k,bl):
    q=s.getchannel('A').point(lambda t:int(max(0,t-70)*255/185*k)); l=Image.new('L',im.size,0); l.paste(q,(int(x+off[0]),int(y+off[1]))); sh=Image.new('RGBA',im.size,(1,6,10,0)); sh.putalpha(l.filter(ImageFilter.GaussianBlur(bl))); im.alpha_composite(sh)
def paste(im,s,x,y): # with sub-pixel care left aside
    im.alpha_composite(s,(max(0,int(round(x))),max(0,int(round(y)))),(max(0,-int(round(x))),max(0,-int(round(y)))))
n=int(round(F)); R=lambda s:s.resize((n,n),Image.LANCZOS)
def sprites(i): x,y,t,k=G[i]; return R(fin(W_+f'{v}-base-{t}')),R(fin(W_+nm(i)))
wbot=Image.open(out('deep')+'w/warbot-b-0.png').convert('RGBA'); put(im,wbot,wb[0],wb[1],.75*T,wb[2],.6,(5,7))
for i in sorted(range(len(G)),key=lambda i:G[i][1]):
    x,y,t,k=G[i]; b,h=sprites(i); X,Y=x-CX*F,y-CY*F
    shadow(im,h,X,Y,(16,34),.38,8); paste(im,b,X,Y); hs=Image.new('RGBA',im.size,(0,0,0,0)); shadow(hs,h,X,Y,(4,11),.55,5); m=Image.new('L',im.size,0); ba=b.getchannel('A'); m.paste(ba,(int(round(X)),int(round(Y)))); hs.putalpha(Image.fromarray((np.asarray(hs.getchannel('A')).astype('float32')*np.asarray(m)/255).astype('uint8'))); im.alpha_composite(hs); paste(im,h,X,Y)
# the Pike
f2=int(1.6*T); s1=Image.open(out('sub')+'sub-b-1.png').convert('RGBA').resize((f2,f2),Image.LANCZOS).rotate(180-7,Image.BICUBIC); shadow(im,s1,pk[0]-f2/2,pk[1]-f2/2,(30,54),.72,9); im.alpha_composite(s1,(int(pk[0]-f2/2),int(pk[1]-f2/2)))
q=np.asarray(im.convert('RGB')).astype('float32')/255; q=1-(1-q)*(1-haze.clip(0,.8)); im=Image.fromarray((q.clip(0,1)*255).astype('uint8')).convert('RGBA')
# the torpedo on its way, its thin trail, the burst it left at the mouth
tube={'a':'tube0','b':'tube1','c':'tube1'}[v]; m=P(fire,tube); goal=np.array([pk[0]-60,pk[1]+4.]); dv=goal-m; dv/=np.linalg.norm(dv); tp=m+dv*{'a':178,'b':170,'c':165}[v]; ang=np.degrees(np.arctan2(dv[1],dv[0])); L={'a':78,'b':68,'c':60}[v]
S=4; o=Image.new('RGBA',(W*S,H*S),(0,0,0,0)); d=ImageDraw.Draw(o); r=np.random.RandomState(4)
def bub(x,y,q,al,big):
    x,y,q=x*S,y*S,q*S
    if big: d.ellipse((x-q,y-q,x+q,y+q),fill=(140,210,228,al//4),outline=(200,238,247,al),width=max(2,int(q*.24))); d.ellipse((x-q*.55,y-q*.6,x-q*.1,y-q*.15),fill=(240,253,255,al))
    else: d.ellipse((x-q,y-q,x+q,y+q),fill=(190,233,244,al))
tail=tp-dv*L*.5; nv=np.array([-dv[1],dv[0]]); D_=np.dot(tail-m,dv)
for i in range(230):
    t=r.rand()**.75; p=tail-dv*t*D_+nv*r.randn()*(.9+2.6*t)-np.array([0,3.*t]); bub(*p,.5+r.rand()**2*1.2,int(225*(1-.5*t)*r.uniform(.5,1)),False)
for i in range(26):
    t=r.rand(); p=tail-dv*t*D_+nv*r.randn()*(1.4+3.2*t)-np.array([0,4.*t]); bub(*p,1.4+r.rand()*1.5,int(215*(1-.45*t)),True)
k_={'a':1.,'b':.8,'c':.66}[v]
for i in range(330): # the burst: a ring blown out of the tube, froth behind it
    t=r.rand()**1.3; p=m+dv*(2+34*t)*k_+nv*r.randn()*(6+8*t)*k_-np.array([0,6*t*r.rand()]); bub(*p,(.6+r.rand()**2*1.7)*k_**.5,int(225*(1-.62*t)*r.uniform(.4,1)),False)
for i in range(34): t=r.rand(); p=m+dv*(4+44*t)*k_+nv*r.randn()*(8+9*t)*k_-np.array([0,16*t*r.rand()]); bub(*p,(1.7+r.rand()*2.6)*k_**.5,int(220*(1-.4*t)),True)
for i in range(len(G)): # a breath of bubbles off each
    x,y,t,k=G[i]; 
    for j in range(7): u=r.rand(); bub(x-34+r.randn()*4-6*u,y-44-46*u,1.0+r.rand()*2.0,int(190*(1-.5*u)),True)
for i in range(330): t=r.exponential(50); (t<190) and bub(pk[0]+124+t,pk[1]+15+t*.12+r.uniform(-1,1)*(10+t*.06),.45+r.rand()**2*.9,int(210*np.exp(-t/120)*r.uniform(.45,1)),False)
q=np.asarray(im.convert('RGB')).astype('float32')/255; e=(xx-m[0])*dv[0]+(yy-m[1])*dv[1]-14*k_; w=(xx-m[0])*nv[0]+(yy-m[1])*nv[1]; fog=np.exp(-(e/(20*k_))**2-(w/(12*k_))**2)*.42*(.5+nz); q=1-(1-q)*(1-fog[...,None]*np.array([.62,.86,.9])); im=Image.fromarray((q.clip(0,1)*255).astype('uint8')).convert('RGBA')
im.alpha_composite(o.resize((W,H),Image.LANCZOS))
ts=fin(W_+'tp-'+v); z=int(L*7/5.1); ts=ts.resize((z,z),Image.LANCZOS).rotate(-ang,Image.BICUBIC); shadow(im,ts,tp[0]-z/2,tp[1]-z/2,(16,30),.7,4); im.alpha_composite(ts,(int(tp[0]-z/2),int(tp[1]-z/2)))
im=glow(im.convert('RGB'),[(*(P(i,'lamp')+0),26,(205,238,250),.40) for i in range(len(G))]+[(pk[0]-122,pk[1]+15,40,(205,238,250),.7),(tail[0],tail[1],15,(56,212,255),.55)])
rs=np.random.RandomState(3); q=np.asarray(im).astype('float32')/255; sn=np.zeros((H,W),'float32')
for _ in range(420): sn[rs.randint(H),rs.randint(W)]=rs.rand()**2*1.6
sn=np.asarray(Image.fromarray((sn.clip(0,1)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(.7))).astype('float32')/255*2.2
q=q+sn[...,None]*(np.array([.08,.13,.14])+lit*.5); q*=(1-.26*ss(.66,1.15,np.hypot((xx-W/2)/(W/2),(yy-H/2)/(H/2)*.8)))[...,None]
Image.fromarray((q.clip(0,1)*255).astype('uint8')).filter(ImageFilter.UnsharpMask(1,40,2)).save(O+f'torpturret-{v}-map.png')

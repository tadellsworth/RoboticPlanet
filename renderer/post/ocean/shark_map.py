"""The game view: three sharks (swim frames 0, 3, 5) circling a dead robot, two robots with lit lamps keeping clear, a sub for size.
python3 shark_map.py <v> [out.png]"""
import sys, json, sea
from sea import *
from shark_top import fin
v=sys.argv[1]; DW,DB,DS=sea.out('deep'),sea.out('sub'),sea.out('sea_shark'); D=DS+'w/'; out=sys.argv[2] if len(sys.argv)>2 else DS+f'sea_shark-{v}-map.png'
W,H,T=1280,420,170; S=int(.75*T); F=int(1.6*T); WR=(640,216)
bots=[(92,104,4),(150,322,-6)]; sub=(1128,176); SH=[(0,592,92,10),(3,838,222,-98),(5,556,334,171)]
yy,xx=np.mgrid[0:H,0:W].astype('float32'); ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
A_=lambda im:np.asarray(im).astype('float32')/255; I_=lambda a:Image.fromarray((np.clip(a,0,1)*255).astype('uint8'))
g=sea_ground(W,H,T,{'a':31,'b':44,'c':12}[v]); a=A_(g); base=A_(water(g,[(W*.5,H*.5,720,(120,200,215),.16)],1.0))
wm=json.load(open(DW+'w/warbot-b-0.geom.json'))['marks']; sm=json.load(open(DB+'w/b0.geom.json'))['marks']
def rot(x,y,r): r=np.radians(r); return x*np.cos(r)+y*np.sin(r),-x*np.sin(r)+y*np.cos(r)
LP=[]; LI=[]
for x,y,r in bots:
    for k in ('lamp0','lamp1'):
        lx,ly=(wm[k][0]-.5)*S,(wm[k][1]-.5)*S; q=rot(lx,ly,r); LP.append((x+q[0],y+q[1],-np.radians(r)+.05*np.sign(ly),.95,.40,1.35,2.6,(.62,1.,.95),.17))
lx,ly=(sm['lamp'][0]-.5)*F,(sm['lamp'][1]-.5)*F; SL=(sub[0]-lx,sub[1]-ly); LP.append((SL[0],SL[1],np.pi-.04,1.05,.46,1.2,2.3,(1.,.95,.84),.24))
lit=np.zeros((H,W,3),'float32'); haze=np.zeros((H,W,3),'float32')
for px,py,an0,k,wd,t0,t1,c,hz in LP:
    dx,dy=xx-px,yy-py; d=np.hypot(dx,dy)+1e-3; an=np.abs((np.arctan2(dy,dx)-an0+np.pi)%(2*np.pi)-np.pi); t=d/T; c=np.array(c,'float32')
    q=((1-ss(.16,wd,an))*ss(.02,.55,t)*np.exp(-np.maximum(t-.5,0)*.75)*(1-ss(t0,t1,t))*k)[...,None]*c; lit+=q
    LI.append((dx/d,dy/d,((1-ss(.20,wd*1.35,an))*np.exp(-np.maximum(t-.6,0)*.55)*(1-ss(t0,t1*1.35,t))*k)[...,None]*c))
    haze+=((1-ss(.05,wd*.75,an))*np.exp(-t*2.0)*(1-ss(1.2,2.0,t))*hz)[...,None]*c*np.array([.75,1.,.97])
lit=1.3*(1-np.exp(-lit*1.1)); q=base+a*lit*.92+lit*np.array([.012,.026,.028],'float32'); q*=(.9+.2*sea._noise(W,H,46,5)[...,None])
# burnt ground, spilled oil and scraps round the dead robot
e=np.hypot((xx-WR[0])/92,(yy-WR[1])/74)+(sea._noise(W,H,34,8)-.5)*.9; q*=(1-.62*np.exp(-np.maximum(e,0)**2*1.3))[...,None]; im=I_(q)
r=np.random.RandomState(6); o=Image.new('RGBA',(W*4,H*4),(0,0,0,0)); d=ImageDraw.Draw(o)
for i in range(46):
    an,dd=r.rand()*6.283,40+r.exponential(34); x,y=WR[0]+np.cos(an)*dd*1.15,WR[1]+np.sin(an)*dd*.9; s=(1.2+r.rand()**2*6); th=r.rand()*3.14; n=r.randint(3,6)
    p=[(x+np.cos(th+j*6.283/n)*s*(.5+.6*r.rand()),y+np.sin(th+j*6.283/n)*s*(.4+.5*r.rand())) for j in range(n)]; c=int(22+r.rand()*34)
    d.polygon([((X+2)*4,(Y+3)*4) for X,Y in p],fill=(1,6,9,150)); d.polygon([(X*4,Y*4) for X,Y in p],fill=(c,int(c*1.25),int(c*1.35),255)); d.line([(p[0][0]*4,p[0][1]*4),(p[1][0]*4,p[1][1]*4)],fill=(c+34,c+52,c+58,255),width=3)
im=im.convert('RGBA'); im.alpha_composite(o.resize((W,H),Image.LANCZOS)); im=im.convert('RGB')
def silt(im,x,y,rr,seed,k=.30):
    q=A_(im); m=np.zeros((H,W),'float32'); R=np.random.RandomState(seed); s=1
    for side in (-1,1):
        for j in range(12):
            t=j/11; cx,cy=x-s*(S*.40+t*S*.7),y+side*S*(.235-.05*t)+R.randn()*3*(1+t*2); w=6+16*t; m+=np.exp(-(((xx-cx)/(w*1.9))**2+((yy-cy)/w)**2))*k*(1-t)**.9
    nz=sea._noise(W,H,18,seed)*.6+sea._noise(W,H,8,seed+2)*.4; m=np.clip(m*(nz*1.5-.12),0,.5)[...,None]; return I_(q*(1-m)+np.array([.30,.45,.45])*m)
for i,(x,y,r_) in enumerate(bots): im=silt(im,x,y,r_,40+i)
# the wreck: no lights, scorched, tilted, half sunk in the silt
w=np.asarray(sprite('tod/night/bots/warbot@0-f0')).astype('float32')/255; al=w[...,3:]; l=w[...,:3].mean(2,keepdims=True); hot=ss(.28,.6,w[...,2:3]-w[...,0:1]*.6)
nz=sea._noise(w.shape[1],w.shape[0],max(8,w.shape[1]//9),4)[...,None]; c=(np.minimum(l,.5)**.8*.95+.055)*np.array([.88,1.02,1.06])*(1-.80*hot)*(.80+.45*nz); c=c*(1-ss(.60,.72,nz)*.55)+ss(.58,.72,nz)*np.array([.050,.026,.014])
w=Image.fromarray((np.concatenate([np.clip(c,0,1),al],2)*255).astype('uint8'),'RGBA'); put(im,w,WR[0],WR[1],.86*T,38,.75,(5,8))
q=A_(im); e=np.hypot((xx-WR[0]-34)/46,(yy-WR[1]-34)/24)+(sea._noise(W,H,15,17)-.5)*1.1; m=(np.exp(-np.maximum(e,0)**2*1.6)*.85)[...,None]; im=I_(q*(1-m)+A_(I_(base+a*lit*.8))*.9*m)
def shadow(im,s,n,cx,cy,rr,off,k,bl):
    q=s.resize((n,n),Image.LANCZOS).rotate(rr,Image.BICUBIC,expand=True).getchannel('A').point(lambda t:int(max(0,t-90)*255/165*k)); lay=Image.new('L',im.size,0); lay.paste(q,(int(cx-q.width/2+off[0]),int(cy-q.height/2+off[1]))); sh=Image.new('RGBA',im.size,(1,6,10,0)); sh.putalpha(lay.filter(ImageFilter.GaussianBlur(bl))); im=im.convert('RGBA'); im.alpha_composite(sh); return im.convert('RGB')
sub_s=Image.open(DB+'sub-b-0.png').convert('RGBA'); fr={f:fin(D+f's{v}{f}',k=.55 if v=='b' else 1) for f,_,_,_ in SH}
im=shadow(im,sub_s,F,*sub,180,(30,54),.70,9)
bl=lambda q,s:np.asarray(I_(q).filter(ImageFilter.GaussianBlur(s))).astype('float32')/255
def laid(im_,x,y,r_,off=(0,0)):
    q=im_.resize((F,F),Image.LANCZOS).rotate(r_,Image.BICUBIC,expand=True); lay=Image.new(im_.mode,(W,H),0); lay.paste(q,(int(x-q.width/2+off[0]),int(y-q.height/2+off[1]))); return lay
live=np.zeros((H,W,3),'float32')
if v=='b':
    for f,x,y,r_ in SH: live+=A_(laid(Image.open(D+f's{v}{f}.glow.png').convert('RGB'),x,y,r_))**2.2
    fl=np.zeros_like(live)
    for f,x,y,r_ in SH: fl+=A_(laid(Image.open(D+f's{v}{f}.glow.png').convert('RGB'),x,y,r_,(20,34)))**2.2
    fl=bl(np.clip(fl*2.2,0,1),15)*.6+bl(np.clip(fl*2.2,0,1),34)*1.0; q=A_(im); im=I_(q+(a*1.5+.05)*fl*np.array([.62,1.,.64])*3.4)
for f,x,y,r_ in SH: im=shadow(im,fr[f],F,x,y,r_,(34,60),{'a':.86,'b':.62,'c':.84}[v],7)
bot=Image.open(DW+'w/warbot-b-0.png').convert('RGBA')
for x,y,r_ in bots: put(im,bot,x,y,S,r_,.6,(5,7))
q=1-(1-A_(im))*(1-haze.clip(0,.8)); im=I_(q)
# wash behind the sub's propellers
nz=sea._noise(W,H,46,21)*.6+sea._noise(W,H,17,22)*.4; add=np.zeros((H,W),'float32'); P=[(sub[0]-(sm[k][0]-.5)*F,sub[1]-(sm[k][1]-.5)*F) for k in sm if k.startswith('prop')]
for x,y in P: s=xx-x-4; e=(yy-y)/(14+np.maximum(s,0)*.085); add+=(s>0)*np.exp(-e**2*1.2)*np.exp(-np.maximum(s,0)/95)*.7*np.clip((nz-.25)*2.2,0,1.3)
im=I_(1-(1-A_(im))*(1-np.clip(add[...,None]*np.array([.28,.50,.56]),0,1))); im=bubbles(im,[(x+4,y,46,5,92,0) for x,y in P],7)
im.paste(sub_s.resize((F,F),Image.LANCZOS).rotate(180),(sub[0]-F//2,sub[1]-F//2),sub_s.resize((F,F),Image.LANCZOS).rotate(180))
im=bubbles(im,[(x-S*.40,y-6,8,4,-34,-26) for x,y,_ in bots]+[(WR[0]-14,WR[1]-10,9,4,10,-64)],11)
# the sharks, lit by whatever lamp reaches them
def relight(q):
    # the sprite as this place lights it: sunk in the blue-green dark, its own colours only where a lamp falls on it, a rim on that side
    c,al=q[...,:3],q[...,3:]; h=bl(al[...,0],6); gy,gx=np.gradient(h); soft=bl(np.clip(lit/1.3,0,1),16); face=np.zeros((H,W,3),'float32')
    for dx,dy,li in LI: face+=li*np.clip((gx*dx+gy*dy)*16,0,1)[...,None]      # dx,dy point away from the lamp, the gradient into the body
    face=1.2*(1-np.exp(-face*1.2)); rim=np.clip((al[...,0]-bl(al[...,0],1.6))*2.3,0,1)[...,None]*(al>.3)
    lum=(c@np.array([.3,.6,.1],'float32'))[...,None]
    if v=='c': c=lum+(c-lum)*.90; return np.clip(c*(np.array([.47,.55,.58])+soft*np.array([.82,.60,.46])+face*np.array([1.32,1.06,.84]))+rim*face*np.array([.40,.30,.20]),0,1)
    if v=='a': return np.clip(c*(np.array([.80,.92,1.0])+soft*.30+face*.9)+rim*(face*np.array([.30,.46,.54])+.028*np.array([.5,.9,1.1])),0,1)
    return np.clip(c*(.92+face*.7)+rim*face*np.array([.20,.30,.30]),0,1)
for f,x,y,r_ in SH:
    q=A_(laid(fr[f],x,y,r_)); al=q[...,3:]; im=I_(A_(im)*(1-al)+relight(q)*al)
if v=='b':   # its light hangs in the water round it
    L3=np.clip(live*1.6,0,1); nz=(.65+.7*sea._noise(W,H,40,12))[...,None]; g_=bl(L3,1.8)*.7+bl(L3,6)*1.3+bl(L3,18)*2.3*nz; im=I_(1-(1-A_(im))*(1-np.clip(g_*np.array([.80,1.,.74]),0,.92)))
    im=glow(im,[(x,y,135,(120,225,125),.10) for f,x,y,r_ in SH])
im=glow(im,[(x+3,y,15,(215,255,245),.55) for x,y,*_ in LP[:4]]+[(SL[0]-4,SL[1],44,(225,240,240),.75)])
R=np.random.RandomState(3); q=A_(im); sn=np.zeros((H,W),'float32')
for _ in range(420): sn[R.randint(H),R.randint(W)]=R.rand()**2*1.6
sn=np.asarray(I_(sn).filter(ImageFilter.GaussianBlur(.7))).astype('float32')/255*2.2; q=q+sn[...,None]*(np.array([.10,.16,.17])+lit*.5); q*=(1-.26*ss(.62,1.15,np.hypot((xx-W/2)/(W/2),(yy-H/2)/(H/2)*.8)))[...,None]
im=I_(q*1.08).filter(ImageFilter.UnsharpMask(1,40,2)); im.save(out); print(out,im.size)

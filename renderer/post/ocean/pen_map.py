"""The Sub Pen's concept picture, as from the game's camera: python3 pen_map.py <a|b|c>
(1280 x 560, 170 px a tile, from the renders <v>0 and <v>1 in out/subpen/w, the Pike's sprite and the Dry Suit Warbot's)"""
import sys, os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from pen_top import *; from sea import *
v_=sys.argv[1]; o=out('subpen')+f'subpen-{v_}-map.png'; LY=lambda l,t: fin(out('subpen')+f'w/{v_}{t}',l[0],int(2.8*170),{'a':1,'b':1.15,'c':1.08}[v_]); T=170; W,H=1280,560; F=int(2.8*T); rng=np.random.default_rng(5)
PX,PY=286,282; RX=1086; b1=(PX,PY+.42*T); ax,ay=PX+2.36*T,PY+.42*T-10
g=sea_ground(W,H,T,31); im=water(g,[(PX,PY,330,(170,228,238),.55),(PX+190,PY,240,(190,236,240),.40),(RX,PY,250,(238,168,168),.30),(ax+140,ay,190,(200,238,240),.45)],.95).convert('RGBA')
def spr(p,k,rot=0): q=Image.open(p).convert('RGBA').resize((k,k),Image.LANCZOS); return q.rotate(rot,Image.BICUBIC) if rot else q
def shade(q,x,y,dx,dy,k,bl):
    a=q.split()[3]; s=Image.new('RGBA',im.size,(0,0,0,0)); m=Image.new('L',im.size,0); m.paste(a,(int(x-q.width/2+dx),int(y-q.height/2+dy))); m=m.filter(ImageFilter.GaussianBlur(bl)).point(lambda v:int(v*k)); s.paste((0,6,10,255),(0,0),m); im.alpha_composite(s)
def over(q,x,y):
    L=Image.new('RGBA',im.size,(0,0,0,0)); L.paste(q,(int(round(x-q.width/2)),int(round(y-q.height/2)))); im.alpha_composite(L)
def add(a): 
    global im
    b=np.asarray(im.convert('RGB')).astype('float32')/255; b=1-(1-b)*(1-np.clip(a,0,1)); im=Image.fromarray((b*255).astype('uint8')).convert('RGBA')
yy,xx=np.mgrid[0:H,0:W].astype('float32')
def beam(x,y,L,wd,col,k):
    d=(xx-x)/L; w=(yy-y)/(6+wd*np.clip(d,0,1.4)*L); return (np.clip(d*14,0,1)*np.exp(-np.clip(d,0,9)*2.4)*np.exp(-w*w*2.2)*(d>0)*np.clip(1.25-d,0,1))[...,None]*np.array(col)*k
# the pens, a submarine lying between the layers of the blue one
u,v=LY('under',0),LY('over',0); r0,r1=LY('under',1),LY('over',1); S=spr(out('sub')+'sub-b-0.png',int(1.6*T))
over(r0,RX,PY-6); over(r1,RX,PY-6)
over(u,PX,PY); L=Image.new('RGBA',im.size,(0,0,0,0)); im_=im; shade(S,b1[0],b1[1],5,9,.55,5); over(S,*b1); over(v,PX,PY); add(beam(b1[0]+.70*T,b1[1],150,.22,(.62,.95,1),.26))
# the second boat, just out of the slip, with its wake
wash=np.zeros((H,W,3),'float32')
for i in range(26):
    x=ax-.72*T-i*6.2-rng.random()*8; y=ay+rng.normal()*(3+i*.55); r=7+i*.75; wash+=(np.exp(-((xx-x)**2+(yy-y)**2)/(2*r*r))*(.085*(1-i/28)))[...,None]*np.array([.55,.95,1])
add(wash); shade(S,ax,ay,20,38,.50,9); over(S,ax,ay); add(beam(ax+.70*T,ay,230,.30,(.62,.95,1),.40))
def bubble(x,y,r,k):
    x0,x1,y0,y1=int(max(0,x-r-3)),int(min(W,x+r+4)),int(max(0,y-r-3)),int(min(H,y+r+4))
    if x1<=x0 or y1<=y0: return
    d=np.hypot(xx[y0:y1,x0:x1]-x,yy[y0:y1,x0:x1]-y)/r; m=np.exp(-((d-.8)/.28)**2)*(.45+.55*np.clip(-(yy[y0:y1,x0:x1]-y)/r,0,1))+np.exp(-((xx[y0:y1,x0:x1]-x+.3*r)**2+(yy[y0:y1,x0:x1]-y+.35*r)**2)/(.10*r*r+.2)); A[y0:y1,x0:x1]+=(np.clip(m,0,1.3)*k)[...,None]*np.array([.66,.96,1])
A=np.zeros((H,W,3),'float32')
for i in range(54): t=rng.random()**1.3; bubble(ax-.74*T-t*165,ay-6+rng.normal()*(3+16*t)-t*10,1.0+3.3*rng.random()**2.2,.30+.45*rng.random())
for i in range(9): t=rng.random(); bubble(PX-.62*T+rng.normal()*10,b1[1]-t*46,1+2*rng.random()**2,.35)
add(A)
# two Dry Suits on the sea floor with their lamps on
wk=int(.75*T); wb=Image.open(out('deep')+'w/warbot-b-0.png').convert('RGBA')
for x,y,fl in ((PX+2.02*T,PY-.86*T,0),(PX+2.92*T,PY+1.16*T,1)):
    q=wb.resize((wk,int(wk*wb.height/wb.width)),Image.LANCZOS); q=q.transpose(Image.FLIP_LEFT_RIGHT) if fl else q; e=-1 if fl else 1
    d=(xx-x)*e/120-.10; ww=(yy-y-(xx-x)*e*.12)/(8+.42*np.clip(d,0,2)*120); add((np.clip(d*8,0,1)*np.exp(-np.clip(d,0,9)*2.2)*np.exp(-ww*ww*2)*(d>0)*np.clip(1.2-d,0,1))[...,None]*np.array([.85,.95,.9])*.34); shade(q,x,y,4,8,.55,4); over(q,x,y)
# what drifts in the water, and the dark at the edges
A=np.zeros((H,W,3),'float32'); lum=np.asarray(im.convert('L').filter(ImageFilter.GaussianBlur(14))).astype('float32')/255
for i in range(300):
    x,y=rng.random()*W,rng.random()*H; r=.7+1.0*rng.random()**2; x0,y0=int(max(0,x-3)),int(max(0,y-3)); s_=np.s_[y0:y0+7,x0:x0+7]; A[s_]+=(np.exp(-((xx[s_]-x)**2+(yy[s_]-y)**2)/(r*r))*(.08+.7*lum[int(y),int(x)])*rng.uniform(.4,1))[...,None]*np.array([.7,1,1])
add(A); b=np.asarray(im.convert('RGB')).astype('float32'); vg=np.hypot((xx/W-.5)/.74,(yy/H-.5)/.80); b*=(1-.55*np.clip(vg-.42,0,1)**1.4*1.7).clip(.2,1)[...,None]
Image.fromarray(np.clip(b,0,255).astype('uint8')).save(o); print(o)

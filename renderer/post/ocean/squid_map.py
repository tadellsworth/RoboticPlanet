"""The game view: python3 squid_map.py <name> <look> <out.png>. The render gives the squid, the trench and the light on the floor;
sea.py gives the sea floor, the sprites' shadows, glows and bubbles."""
import sys, json, sea, numpy as np
DW,DB=sea.out('deep'),sea.out('sub'); from sea import *; from sea import _noise; from squid_top import linear, aces, l2s, ld, D
n,v,out=sys.argv[1:4]; W,H,T=1280,640,170; J,_,G=linear(n); aux=ld(n,'aux'); idn=aux[...,0]; y=60-(aux[...,1]+aux[...,2]/255)/255*160; info=json.loads(open(D+n+'.info.png','rb').read())
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); s2l=lambda c: np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
g=sea_ground(W,H,T,{'a':3,'b':8,'c':14}[v]); gl=(lambda q:q*.45+q.mean(2,keepdims=True)*np.array([.52,.55,.60],'float32'))(s2l(np.asarray(g.resize((J.shape[1],J.shape[0]),Image.BICUBIC)).astype('float32')/255))
fl=(idn>50)&(idn<70); top=(ss(-1.9,-.9,y)*(idn<61))[...,None]; sq=idn>199
def calm(a,m): # stray bright pixels along the floor mesh's seams: brought down to the middle of their neighbourhood
    g=a.mean(2); t=np.percentile(g[m],99.9)*1.05; e=np.sqrt(np.clip(g/t,0,1)); q=np.asarray(Image.fromarray((e*255+.5).astype('uint8')).filter(ImageFilter.MedianFilter(9))).astype('float32')/255; med=q*q*t
    bad=m&(g>med*1.05); return np.where(bad[...,None],a*(med/np.maximum(g,1e-5))[...,None],a)
fm=(idn==60)&(y>-1.2); J=calm(J,fm)
rock=gl.mean(2,keepdims=True); rock=(.30+.70*rock/rock.mean()); J=np.where(fl[...,None],J*np.array({'a':(.84,1.01,1.06),'b':(1.,1.,1.),'c':(.74,1.0,1.06)}[v],'float32'),J)
c=np.where(fl[...,None], J*(top*gl*3.6+(1-top)*rock*np.array([.98,1.03,1.02],'float32')*1.25), J)
# each look keeps its own colour in the dim water: it is graded less than the floor
def grade(c,m,sat): c=c*np.array(m,'float32'); g=c@np.array([.32,.52,.16],'float32'); return np.maximum(0,g[...,None]+(c-g[...,None])*sat)
sqc=grade(c,{'a':(1.62,.96,.84),'b':(1.,1.,1.),'c':(1.36,.985,.84)}[v],{'a':1.22,'b':1.,'c':1.10}[v]); sqc=sqc/(1+np.maximum(0,sqc.max(2,keepdims=True)-.45)/1.3)
c=np.where(sq[...,None],sqc,c)
# a cool rim where the body turns away toward the upper right, out of the trench's own faint light
ys=np.asarray(Image.fromarray(np.where(sq,y,-6.).astype('float32')).filter(ImageFilter.BoxBlur(1)) if False else y.astype('float32')); gy,gx=np.gradient(ys); k_=J.shape[1]/75.3; sl=(-gx*.75+gy*.66)*k_; rm=ss(1.3,4.2,sl)*sq*ss(3,12,k_)
rm=np.asarray(Image.fromarray((rm*255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.2*J.shape[1]/W))).astype('float32')/255*sq; c=c+rm[...,None]*np.array([.10,.40,.50],'float32')*{'a':.46,'b':.40,'c':.30}[v]
deep=np.exp(np.minimum(0,y+1.6)*.150)*ss(-40,-24,y); dark=np.where(sq,np.exp(np.minimum(0,y+.5)*.07),deep); c=c*dark[...,None]
def down(a): k=a.shape[1]//W; return a[:H*k,:W*k].reshape(H,k,W,k,-1).mean((1,3)) if a.shape[1]>=W else np.stack([np.asarray(Image.fromarray(a[...,i]).resize((W,H),Image.BICUBIC)) for i in range(a.shape[2])],2)
def bl(a,r):
    m=a.max()+1e-6; return np.stack([np.asarray(Image.fromarray((np.clip(a[...,i]/m,0,1)**.5*255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype('float32') for i in range(3)],2)**2/255**2*m
S1=J.shape[1]/W
if v=='b': halo=bl(G*dark[...,None],22*S1)*5.+bl(G*dark[...,None],7*S1)*1.6; c=c+np.where(fl[...,None],halo*(top*gl*3.4+(1-top)*.30)*np.exp(np.minimum(0,y+1.6)*.08)[...,None],0)   # its own light lies on the floor under it
im=l2s(aces(c,1.5)); im=down(im); Gd=down(G*dark[...,None]); im=im+np.array([.004,.020,.030],'float32')*(1-im)
glw=np.clip(bl(Gd,1.6)*.7+bl(Gd,6)*.9+bl(Gd,20)*.8,0,1); im=1-(1-np.clip(im,0,1))*(1-glw)
U=17.; yy,xx=np.mgrid[0:H,0:W].astype('float32'); nz=_noise(W,H,46,21)*.6+_noise(W,H,17,22)*.4; add=np.zeros((H,W,3),'float32'); wash=np.zeros((H,W,3),'float32')
def cone(x,z,a,w0,ta,L,k,col,fl=True):
    s=(xx-x)*np.cos(a)+(yy-z)*np.sin(a); e=(-(xx-x)*np.sin(a)+(yy-z)*np.cos(a))/(w0+np.maximum(s,0)*ta); I=(s>0)*(np.exp(-e**4)*.45+np.exp(-(e*2.0)**2)*.75)*np.exp(-np.maximum(s,0)/L)*k*(.5+1.0*nz); add[:]+=I[...,None]*np.array(col,'float32'); e2=e*(w0+np.maximum(s,0)*ta)/(w0+4+np.maximum(s,0)*ta*1.15); wash[:]+=fl*((s>-4)*np.exp(-e2**4)*np.exp(-(np.maximum(s,0)/62)**2)*ss(-6,10,s)*k)[...,None]*np.array(col,'float32')
sx,sz,sa=info['sub']; wm=json.load(open(DW+'w/warbot-b-0.geom.json'))['marks']; F=.75*T
for x,z,a in info['bots']:
    for m in ('lamp0','lamp1'):
        dx,dy=(wm[m][0]-.5)*F,(wm[m][1]-.5)*F; cone(x*U+dx*np.cos(a)-dy*np.sin(a),z*U+dx*np.sin(a)+dy*np.cos(a),a,3,.27,150,.13,(1.,.96,.86),False)
mk=json.load(open(DB+'w/b0.geom.json'))['marks']; Fs=1.6*T; q=lambda m:((mk[m][0]-.5)*Fs,(mk[m][1]-.5)*Fs); rot=lambda d:(sx*U+d[0]*np.cos(sa)-d[1]*np.sin(sa),sz*U+d[0]*np.sin(sa)+d[1]*np.cos(sa)); lp=rot(q('lamp')); pp=rot(q('prop0'))
cone(*lp,sa,6,.26,190,.40,(1.,.96,.86))
s=(pp[0]-xx)*np.cos(sa)+(pp[1]-yy)*np.sin(sa)-4; e=((xx-pp[0])*-np.sin(sa)+(yy-pp[1])*np.cos(sa)+.0011*s*s)/(14+np.maximum(s,0)*.09); add+=((s>0)*np.exp(-e**2*1.2)*np.exp(-np.maximum(s,0)/80)*.55*np.clip((nz-.25)*2.2,0,1.3))[...,None]*np.array([.28,.56,.66],'float32')
gt=np.asarray(g).astype('float32').mean(2)[...,None]/255; gt=gt/gt.mean(); im=1-(1-np.clip(im,0,1))*(1-np.clip(wash*gt*2.0,0,.9)); im=1-(1-np.clip(im,0,1))*(1-np.clip(add*.9,0,1)); im=Image.fromarray((np.clip(im,0,1)*255+.5).astype('uint8'))
# the shadows and the machines
def shadow(im,s,c,r,off,k,b,F):
    m=int(F); q=s.resize((m,m),Image.LANCZOS).rotate(r,Image.BICUBIC); a=q.getchannel('A').point(lambda t:int(max(0,t-60)*255/195*k)); la=Image.new('L',im.size,0); la.paste(a,(int(c[0]-m/2+off[0]),int(c[1]-m/2+off[1]))); sh=Image.new('RGBA',im.size,(1,6,10,0)); sh.putalpha(la.filter(ImageFilter.GaussianBlur(b))); o=im.convert('RGBA'); o.alpha_composite(sh); return o.convert('RGB')
sb=Image.open(DB+'sub-b-0.png').convert('RGBA'); im=shadow(im,sb,(sx*U,sz*U),-np.degrees(sa),(26,48),.62,9,Fs)
for i,(x,z,a) in enumerate(info['bots']): w=Image.open(DW+'w/warbot-b-0.png').convert('RGBA'); put(im,w,x*U,z*U,F,-np.degrees(a),.6,(5,8))
r=np.random.RandomState(6); im=bubbles(im,[(pp[0],pp[1],60,5,-np.cos(sa)*80,-np.sin(sa)*80-14)],7)
q=sb.resize((int(Fs),int(Fs)),Image.LANCZOS).rotate(-np.degrees(sa),Image.BICUBIC); im=im.convert('RGBA'); im.alpha_composite(q,(max(0,int(sx*U-Fs/2)),0),(max(0,-int(sx*U-Fs/2)),max(0,-int(sz*U-Fs/2)))) if sz*U<Fs/2 else im.alpha_composite(q,(int(sx*U-Fs/2),int(sz*U-Fs/2))); im=im.convert('RGB')
im=glow(im,[(lp[0]+4*np.cos(sa),lp[1]+4*np.sin(sa),44,(255,240,214),.85)]+[(x*U+(wm[m][0]-.5)*F*np.cos(a)-(wm[m][1]-.5)*F*np.sin(a),z*U+(wm[m][0]-.5)*F*np.sin(a)+(wm[m][1]-.5)*F*np.cos(a),20,(255,244,222),.7) for x,z,a in info['bots'] for m in ('lamp0','lamp1')])
im=bubbles(im,[(920,600,26,16,-30,-150),(985,330,18,12,20,-120),(850,120,14,9,10,-90),(640,470,9,7,6,-60)],11)
a=np.asarray(im).astype('float32')/255; lum=a.mean(2); sn=np.zeros((H*2,W*2),'float32'); r=np.random.RandomState(3)
for i in range(900): px,py,k=r.randint(4,W*2-4),r.randint(4,H*2-4),r.uniform(.2,1); sn[py:py+2,px:px+2]+=k*(.10+1.1*min(.6,lum[py//2,px//2]))
sn=np.asarray(Image.fromarray(sn).resize((W,H),Image.BOX)); a=1-(1-a)*(1-np.clip(sn,0,.7)[...,None]*np.array([.7,.95,1.],'float32'))
im=Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).filter(ImageFilter.UnsharpMask(1,40,2)); im.save(out); print(out,im.size)

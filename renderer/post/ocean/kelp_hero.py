import sys,os,json,subprocess,urllib.parse
H=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,H); sys.dont_write_bytecode=True
from sea import *
os.chdir(os.path.dirname(os.path.dirname(H))); O=out('kelp'); W=O+'w/'; v=sys.argv[1]
P={'a':dict(s=1,cam='[12,23,57]',look='[2.5,11.0,0]',front='[[-3,11.6,2,0.9],[1.2,12.2,1,1],[12,11.8,2,0.85]]'),
   'b':dict(s=1,cam='[12.5,24,41]',look='[2.2,3.2,1.6]',front='[[-9,11.5,2,1],[-4.6,11.6,2,0.72],[-1.5,12.0,1,1.05],[14.5,1.5,3,0.85],[19,5.5,2,1],[-13,13,3,0.8]]'),
   'c':dict(s=1,cam='[12,23,55]',look='[2.5,8.4,0]',front='[[-2.5,11.5,2,0.95],[1.6,12.2,1,1],[10.8,12.3,2,0.8]]')}[v]
def render():
    ex=urllib.parse.urlencode(dict(v=v,view='hero',**P)); subprocess.run(['nice','-n','10','node','run.js',W,f'kelp:::h{v}:{ex}'],check=True,timeout=118)
def F(im,r): return np.asarray(im.filter(ImageFilter.GaussianBlur(r))).astype('float32')/255
def comp():
    b=Image.open(W+f'h{v}.beauty.png').convert('RGB'); g=Image.open(W+f'h{v}.glow.png').convert('RGB'); S=(1280,1124); b=b.resize(S,Image.BOX); g=g.resize(S,Image.BOX); a=np.asarray(b).astype('float32')/255
    m=json.load(open(W+f'h{v}.geom.json'))['marks']; h,w=S[1],S[0]; lx=(m['lampA'][0]+m['lampB'][0])/2*w; ly=(m['lampA'][1]+m['lampB'][1])/2*h; ax,ay=m['aim'][0]*w,m['aim'][1]*h
    yy,xx=np.mgrid[0:h,0:w].astype('float32')
    ga=np.asarray(g).astype('float32')/255; lamp=ga*np.exp(-(((xx-lx)**2+(yy-ly)**2)/70**2))[...,None]
    li=Image.fromarray((lamp*255).clip(0,255).astype('uint8'))
    # shafts: the lamp's visible pieces smeared away from it, through the gaps between the fronds
    sh=np.zeros_like(a); cur=li
    N=36
    for i in range(N):
        t=1+i*.16; q=li.transform(S,Image.AFFINE,(1/t,0,lx-lx/t,0,1/t,ly-ly/t),Image.BILINEAR); sh+=np.asarray(q).astype('float32')/255*(1-i/N)**1.6
    shi=Image.fromarray((sh/N*3.2*255).clip(0,255).astype('uint8')); sh=F(shi,3)
    ad=.5*F(g,3)+.55*F(g,14)+.35*F(g,46); 
    if v=='c': ad=.22*F(g,3)+.38*F(g,14)+.40*F(g,46)
    ad+=1.1*F(li,10)+1.6*F(li,34)*np.array([.75,1,.95])+1.3*F(li,110)*np.array([.5,.95,.95])+sh*np.array([.8,1,.95])*.9
    a=1-(1-a)*(1-ad.clip(0,1))
    # the water: a faint blue-green veil with drifting silt, thicker with distance, and a vignette to black
    n=(sea_noise(w,h,210,3)*.6+sea_noise(w,h,80,4)*.4); up=np.clip(1-yy/h*1.1,0,1); veil=np.array([.010,.040,.046])*(.4+1.2*n[...,None])*(.4+up[...,None]); a=1-(1-a)*(1-veil)
    d=np.sqrt(((xx-w*.52)/(w*.74))**2+((yy-h*.54)/(h*.76))**2); a*=(1-np.clip(d-.45,0,1)**1.5*1.15).clip(.05,1)[...,None]
    lm=a.mean(2,keepdims=True); a=(lm+(a-lm)*(.94 if v=='b' else 1.12))*1.14
    a*=(1-.40*np.clip(1-yy/h*2.6,0,1)**1.3)[...,None]
    im=Image.fromarray((a.clip(0,1)*255).astype('uint8'))
    im=motes(im,520,11,[(lx,ly,300),((lx+ax)/2,(ly+ay)/2,330)]); im=bubbles(im,[(lx-60,ly-40,16,9,25,-260),(w*.24,h*.7,9,6,20,-190),(w*.78,h*.6,7,6,18,-160)],seed=8)
    im.save(O+f'kelp-{v}-hero.png')
def sea_noise(w,h,c,s):
    import sea; return sea._noise(w,h,c,s)
def motes(im,n,seed,near):
    r=np.random.RandomState(seed); S=2; o=Image.new('RGBA',(im.width*S,im.height*S),(0,0,0,0)); d=ImageDraw.Draw(o); o2=o.copy(); d2=ImageDraw.Draw(o2)
    for i in range(n):
        x,y=r.rand()*im.width,r.rand()*im.height; k=.20+sum(max(0,1-((x-a)**2+(y-b)**2)**.5/c)*.8 for a,b,c in near); big=r.rand()<.07; q=((2.5+r.rand()*5) if big else (.5+r.rand()**3*1.7))*S; al=int(min(210,(40 if big else 150)*k*(.4+.6*r.rand())))
        (d2 if big else d).ellipse((x*S-q,y*S-q,x*S+q,y*S+q),fill=(180,222,214,al))
    im=im.convert('RGBA'); im.alpha_composite(o2.filter(ImageFilter.GaussianBlur(5)).resize(im.size,Image.LANCZOS)); im.alpha_composite(o.filter(ImageFilter.GaussianBlur(1)).resize(im.size,Image.LANCZOS)); return im.convert('RGB')
for a in sys.argv[2:]: {'render':render,'comp':comp}[a]()

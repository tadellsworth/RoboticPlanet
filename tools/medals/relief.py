# Medals struck from the real models (renderer/b/murmur_dark.js and murmur_bat.js, hero=3): r-<name>.png beside this, with murmur-masks.js's
# m-claws.png, earned.py and medal.py. Writes v-<id>.png at 500. The renders, from renderer/ (then <name>.beauty.png -> r-<name>.png):
#   node run.js <out> 'murmur_dark:::a:v=mask&hero=3&c=harrow&det=0.5&cam=3.7,1.0,0&at=0.1,-0.27,0&fov=20'
#   ... :::c: the same with cam=3.2,0.75,2.0&at=0.18,-0.27,0   |   :::h: the same with on=hand&cam=5,0.7,0&at=0,0.55,0&fov=26
#   ... :::l:v=mask&hero=3&c=bat&look=lantern&det=1.1&cam=24,4.2,0&at=0,3.3,0
from earned import *; from scipy.ndimage import label
METAL['pewter']=[(8,8,14),(66,64,84),(168,166,190),(252,250,255)]
E1=1180                                                          # the canvas: room for what breaks the rim
def cut(name,thr=60):                                            # the largest piece alone, cropped
    a=np.asarray(Image.open(f'r-{name}.png').convert('RGBA'),float); l,n=label(a[...,3]>40); k=1+np.argmax([ (l==i+1).sum() for i in range(n)]); a[...,3]*=(l==k); y,x=np.where(l==k); return Image.fromarray(a.astype('uint8'),'RGBA').crop((x.min(),y.min(),x.max()+1,y.max()+1))
def strike(im,lo=14,hi=236,g=1.75,keep=0):                        # its light and shade as pewter; keep: how much of its own violet shows
    a=np.asarray(im,float); c=a[...,:3]; v=c.max(2)-c.min(2); L=np.clip((c.mean(2)-lo)/(hi-lo),0,1); d=L-gf(L,9); L=np.clip(L**g*1.04+d*1.25+.05*(L>.12),0,1); rgb=ramp(METAL['pewter'],L)
    if keep: w=np.clip((c[...,2]-c[...,1]-22)/50,0,1)[...,None]*keep; rgb=rgb*(1-w)+np.clip(c*1.5+30,0,255)*w
    return I(rgb,a[...,3]/255)
def on(o,im,x,y,h,ang=0,flip=0,sh=.85,s=12):                     # placed by its middle, h high, with its shadow
    if flip: im=im.transpose(Image.FLIP_LEFT_RIGHT)
    im=im.resize((max(1,round(im.width*h/im.height)),round(h)),Image.LANCZOS)
    if ang: im=im.rotate(ang,Image.BICUBIC,expand=True)
    t=Image.new('RGBA',o.size); t.paste(im,(round(o.width/2+x-im.width/2),round(o.height/2+y-im.height/2))); al=np.asarray(t,float)[...,3]/255; b=np.asarray(o,float)[...,3]/255
    S=np.zeros((*al.shape,4)); S[...,3]=np.clip(np.roll(gf(al,s),(10,6),(0,1))*sh,0,1)*b*255; o.alpha_composite(Image.fromarray(S.astype('uint8'),'RGBA')); o.alpha_composite(t)
def glow(o,x,y,rx,ry,col,k):
    yy,xx=np.mgrid[0:o.height,0:o.width]; g=np.exp(-(((xx-o.width/2-x)/rx)**2+((yy-o.height/2-y)/ry)**2)*1.6)*k; a=np.asarray(o,float).copy(); a[...,:3]=np.clip(a[...,:3]*(1-.35*g[...,None])+np.array(col,float)*g[...,None],0,255); o.paste(Image.fromarray(a.astype('uint8'),'RGBA'))
def base(col,dark=.62):                                          # claw ring and enamel field, no emblem
    Image.new('L',(1000,1000)).save('m-none.png'); b=np.asarray(lookB('none','pewter',col,rays=60).resize((N,N),Image.LANCZOS),float).copy(); w=(gf(((Rr<388)).astype(float),2)*(1-ss(120,388,Rr)*(1-dark)*.9))[...,None]; w=np.where(Rr[...,None]<392,np.clip(.35+.65*w,0,1),1); b[...,:3]*=w
    b=Image.fromarray(b.astype('uint8'),'RGBA').resize((780,780),Image.LANCZOS); o=Image.new('RGBA',(N,N)); o.paste(b,((N-780)//2,)*2); o=stack([piece('claws','pewter',30,18),o]); c=Image.new('RGBA',(E1,E1)); c.paste(o,((E1-N)//2,)*2); return c
def save(o,k): o.crop(((E1-N)//2,)*2+((E1+N)//2,)*2).resize((500,500),Image.LANCZOS).save(f'v-{k}.png')
V=(170,96,255)
def jaw():
    o=base((84,26,140)); glow(o,0,90,150,230,V,.95); on(o,strike(cut('a')),0,10,800); save(o,'harrow-a')
def lunge():
    o=base((84,26,140)); glow(o,30,110,170,210,V,.95); on(o,strike(cut('c')),6,8,770); save(o,'harrow-b')
def grip():
    o=base((84,26,140)); glow(o,0,90,140,220,V,.95); h=strike(cut('h'))
    on(o,strike(cut('a')),0,-20,740)
    for f in (0,1): q=1 if f else -1; on(o,h,q*338,165,330,q*40,flip=f)
    save(o,'harrow-c')
def lantern():                                                   # head and lit ribs large, its wings behind them, out over the ring
    o=base((24,58,140)); glow(o,0,60,230,230,V,.9); im=cut('l'); a=np.asarray(im,float).copy(); c=a[...,:3].copy(); h,w=c.shape[:2]; dark=np.clip(1-c.mean(2)/60,0,1)[...,None]
    ry=np.arange(h)[:,None]/h; rx=np.abs(np.arange(w)[None]/w-.5); a[...,3]*=1-ss(-.012,.012,ry-(.56-.95*rx))*(rx<.36)  # (the wings' upper half alone)
    a[...,:3]=np.clip(c*1.1+dark*np.array((58,54,78)),0,255); wg=strike(Image.fromarray(a.astype('uint8'),'RGBA'),g=1.0,keep=1); z=1.0*985/w; on(o,wg,0,-15,h*z*1.0,s=9)
    yy,xx=np.mgrid[0:h,0:w]; m=ss(.35,.6,gf(((c[...,1]>78)|((c[...,2]>120)&(np.abs(xx-w/2)<w*.03))).astype(float),2.2))*(np.abs(xx-w/2)<w*.082)*(yy<h*.655); l,n=label(m>.5); k=1+np.argmax([(l==q+1).sum() for q in range(n)]); b=np.asarray(im,float).copy(); b[...,3]=np.minimum(b[...,3],m*255)*(l==k)
    y,x=np.where(l==k); f=Image.fromarray(b.astype('uint8'),'RGBA').crop((x.min(),y.min(),x.max()+1,y.max()+1)); f=strike(f,lo=30,hi=250,g=2.1,keep=1); q=np.asarray(f,float).copy(); H,W=q.shape[:2]; yy,xx=np.mgrid[0:H,0:W]; t=np.exp(-(((xx-W*.5)/(W*.2))**2+((yy-H*.72)/(H*.17))**2)**1.5)[...,None]; L=q[...,:3].mean(2,keepdims=True)/255; q[...,:3]=q[...,:3]*(1-t)+t*np.clip(np.array((150,70,255.))*(.35+1.0*L)+np.array((105,120,60.))*L**3,0,255)
    on(o,Image.fromarray(q.astype('uint8'),'RGBA'),0,30,620); save(o,'lantern')
if __name__=='__main__':
    for f in (jaw,lunge,grip,lantern): f()

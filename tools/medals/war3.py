# Doomsday, Kingbreaker and General (ART_GUIDE.md), from 3D models: renderer/b/medal_war.js. Beside relief.py, horde.py and their renders and masks.
# The renders, from renderer/ (then <name>.beauty.png -> r-<name>.png), each 'medal_war:::<name>:<query>':
#   kb of=skull,crown&crack=0.13&h=0.09&cam=16,1.2,0&at=0,0.25,0&fov=20   |   ge of=skull,helmet&h=0.09&cam=16,0.5,0&at=0,-0.1,0&fov=18
#   cloud of=cloud&cam=30,2.5,0&at=0,4.2,0&fov=19   |   sab of=saber&tone=1&cam=16,2.8,0&at=0,2.8,0&fov=36   |   nk of=nuke&cam=17,7,5&at=0,4.4,0&fov=36&up=0,-1,0
#   hq2 (medal_unit) of=hq&cam=34,5,14&at=0,3,0&fov=22
# And from renderer/b/medal_war2.js, each 'medal_war2:::<name>:<query>':
#   wm of=skull,casque&h=0.09&cam=18,0.5,0&at=0,0.1,0&fov=20   |   ro of=rounds&cam=40,0,0&fov=19   |   ba of=banner&cam=30,0,3&at=0,-1.7,0&fov=18
#   sks of=skulls&h=0.09&cam=30,1,0&at=0,-0.3,0&fov=16   |   ea of=eagle&h=0.09&cam=40,0,0&at=0,0.6,0&fov=19   |   fl of=flags&cam=40,0,0&at=0,0,0&fov=20
#   gs of=mask | gr of=rays | gb of=blade, each with &h=0.09&cam=40,1,0&at=0,0.2,0&fov=12
# python3 war3.py [ids]: writes v-<id>.png at 500.
from war import burst; from horde import *; from scipy.ndimage import binary_fill_holes
def solid(im):                                                   # what shows through a skull's openings is black
    a=np.asarray(im,float).copy(); m=a[...,3]>120; f=binary_fill_holes(m); k=(f&~m); a[k]=(3,3,5,255); w=gf(f.astype(float),.7); a[...,3]=np.maximum(a[...,3],k*255.); return I(a[...,:3],a[...,3]/255)
METAL['skull']=[(6,6,8),(70,66,64),(176,170,160),(250,247,238)]
def struck(im,bone='skull',g=1.85,hat=0,au_hi=.62):                              # bone as metal; gold, red and green parts in their own
    a=np.asarray(im,float); c=a[...,:3]; mx,mn=c.max(2),c.min(2); sat=(mx-mn)/(mx+1); L=c.mean(2)/255; d=L-gf(L,8)
    def k(m,lo,hi,g): return ramp(METAL[m],np.clip(np.clip((L-lo)/(hi-lo),0,1)**g+d*1.4,0,1))
    out=k(bone,.03,.88,g); w=lambda m: gf(m.astype(float),.8)[...,None]
    au=(c[...,0]>c[...,2]*1.55)&(c[...,1]>c[...,2]*1.12)&(mx>46)&(c[...,0]>c[...,1]*1.1); rd=(c[...,0]>c[...,1]*2.1)&(mx>50); gr=(c[...,1]>c[...,2]*1.14)&~au&~rd; gr|=(np.arange(a.shape[0])[:,None]<a.shape[0]*hat)&~au&~rd   # (hat: how much of its height is helmet)
    for m,n,lo,hi,q in ((gr*(bone!='gold'),'olive',.05,1.12,1.1),(au,'gold',.10,au_hi,.9),(rd,'red',.04,.42,.9)): W=w(m); out=out*(1-W)+k(n,lo,hi,q)*W
    bl=(c[...,2]>c[...,0]*1.9)&(c[...,2]>60)
    vg=(c[...,1]>c[...,0]*1.6)&(c[...,1]>c[...,2]*1.5)&(mx>40)   # (a green flag)
    if vg.any() and not hat: W=w(vg); out=out*(1-W)+k('green',.02,.42,.9)*W
    if bl.any(): W=w(bl); out=out*(1-W)+k('blue',.05,.5,1)*W
    return I(out,a[...,3]/255)
METAL['olive']=[(10,14,8),(56,66,42),(128,142,98),(238,244,214)]
def back(o,L,z=1.0):                                             # behind the ring, breaking its rim: war.py's parts
    q=stack(L); c=Image.new('RGBA',(E1,E1)); s=round(N*z); c.paste(q.resize((s,s),Image.LANCZOS),((E1-s)//2,)*2); c.alpha_composite(o); return c
def disk(col,metal,z,rays=60):
    b=np.asarray(lookB('none',metal,col,rays=rays).resize((N,N),Image.LANCZOS),float).copy(); b[...,:3]*=np.where(Rr<392,1-ss(90,388,Rr)*.5,1)[...,None]; b=Image.fromarray(b.astype('uint8'),'RGBA').resize((z,z),Image.LANCZOS); c=Image.new('RGBA',(E1,E1)); c.paste(b,((E1-z)//2,)*2); return c
def kingbreaker():                                               # the crown split, and who wore it; the sword that did it behind
    o=back(disk((118,12,24),'gold',760),[burst(12,372,112,44,'iron')]); s=Image.new('RGBA',(N,N)); s.alpha_composite(war.sword()); on(o,s.crop(s.getchannel('A').getbbox()),0,0,1000); glow(o,0,40,300,300,(0,0,0),.5)
    on(o,struck(solid(cut('kb'))),0,-18,730,s=16); save(o,'kingbreaker')
def general():                                                   # four stars on the helmet and four over it, two sabers behind
    o=disk((20,34,58),'gold',760); t=Image.new('RGBA',(E1,E1)); sb=struck(cut('sab'),'silver',1.3)
    for f in (0,1): on(t,sb,(-1 if f else 1)*30,20,1000,ang=(48 if f else -48),flip=f)
    t.alpha_composite(o); o=t; on(o,struck(solid(cut('ge')),hat=.25),0,20,690,s=16)
    save(o,'general')
def fiery(im):
    a=np.asarray(im,float); c=a[...,:3]; L=c.mean(2); d=L-gf(L,6); return I(np.clip((c-128)*1.22+122+d[...,None]*1.5,0,255),a[...,3]/255)
def doomsday():                                                  # the blast, a Command Base black against its foot
    o=back(disk((150,40,8),'iron',800),[war.P('misX','iron'),war.P('nosX','red')]); glow(o,0,-40,330,330,(255,120,20),.75); glow(o,0,250,330,90,(255,200,90),.6)
    on(o,fiery(cut('cloud')),0,-40,800,s=18); q=np.asarray(cut('hq2'),float).copy(); L=q[...,:3].mean(2); q[...,:3]=np.clip(L[...,None]*.10*np.array([1.3,.8,.6]),0,60); field(o,I(q[...,:3],q[...,3]/255),0,205,250,r=318,sh=.3); save(o,'doomsday')
def whole(n): q=Image.open(f'r-{n}.png').convert('RGBA'); return q.crop(q.getchannel('A').getbbox())    # all its pieces, not the largest alone
def warmaster():                                                 # the skull in a war helmet, ringed with shells
    o=Image.new('RGBA',(E1,E1)); on(o,struck(whole('ro'),au_hi=.95),0,0,1000); d=disk((120,14,16),'gold',640); o.alpha_composite(d); glow(o,0,60,260,260,(0,0,0),.45); on(o,struck(solid(cut('wm')),au_hi=.85),0,-22,720,s=18); save(o,'warmaster')
def legion():                                                    # a torn banner over iron skulls
    o=Image.new('RGBA',(E1,E1)); r=war.P('rifles','iron'); r=r.crop(r.getchannel('A').getbbox()); on(o,r,0,-60,700); on(o,struck(cut('ba'),au_hi=.8),0,-40,900,s=14)
    on(o,struck(solid(cut('sks')),'steel',1.35),0,300,400,s=18); save(o,'legion')
def onecolony():                                                 # the last eagle up, four flags down
    o=Image.new('RGBA',(E1,E1)); on(o,struck(cut('fl'),au_hi=.85),0,190,420,s=10); on(o,struck(cut('ea'),au_hi=.88),0,0,860,s=16); save(o,'onecolony')
def godslayer():                                                 # a god's mask, broken, the sword through it
    o=Image.new('RGBA',(E1,E1)); 
    for n,b in (('gr','skull'),('gb','steel'),('gs','gold')):    # the three share one camera, so they drop into place
        q=Image.open(f'r-{n}.png').convert('RGBA'); on(o,struck(q,b,au_hi=.85),0,0,1000,s=0 if n=='gr' else 12)
    save(o,'godslayer')
W3=dict(godslayer=godslayer,warmaster=warmaster,legion=legion,onecolony=onecolony,doomsday=doomsday,kingbreaker=kingbreaker,general=general)
def go3(k): W3[k]()
if __name__=='__main__':
    with ProcessPoolExecutor(3) as x: list(x.map(go3,sys.argv[1:] or W3))

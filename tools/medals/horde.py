# The Horde medals (ART_GUIDE.md): a battlement ring, and what came over it. Struck like relief.py's, which must be beside this with its renders,
# and war-masks.js's m-fort.png. Three more renders, from renderer/ (then <name>.beauty.png -> r-<name>.png):
#   node run.js <out> 'medal_unit:::pt:of=pulseturret&parts=base,head&rot=0&cam=16,5,5&at=0.4,2.1,0&fov=25'   |   fk: of=flak&parts=head&rot=1&cam=16,3,0&at=0.5,3,0&fov=26
#   wb: of=rob_warbot&cam=6,9,14&at=0,0.5,0&fov=30
# python3 horde.py [ids]: writes v-<id>.png at 500.
from relief import *
from PIL import ImageDraw, ImageFont
import war
METAL['stone']=[(14,14,18),(78,80,90),(150,154,166),(236,240,250)]
STEEL=[(6,8,12),(52,60,72),(150,162,178),(250,253,255)]
def wall(metal,col,z=860):                                       # a round fortress wall from above: merlons, courses of block, a field of enamel
    n=20; f=(A*n/(2*np.pi))%1; top=np.where(np.abs(f-.5)<.29,492,452); m=(Rr>372)&(Rr<top); h=dome(m,16)*26
    j=np.minimum(np.abs(Rr-424),np.abs(((A*40/(2*np.pi)+(Rr>424)*.5)%1)-.5)*Rr*2*np.pi/40+ (Rr>452)*99); h=h-np.exp(-(j/4)**2)*13*m
    b=np.asarray(lookB('none',metal,col,rays=60).resize((N,N),Image.LANCZOS),float).copy(); b[...,:3]*=np.where(Rr<392,1-ss(110,388,Rr)*.42,1)[...,None]; q=Image.fromarray(b.astype('uint8'),'RGBA'); o=Image.new('RGBA',(N,N)); s=880; q=q.resize((s,s),Image.LANCZOS); o.paste(q,((N-s)//2,)*2)
    a=np.asarray(o,float).copy(); a[...,3]*=aa(380-Rr); o=Image.fromarray(a.astype('uint8'),'RGBA'); rgb,_=shade(h,metal,1.15); w=I(rgb,gf(m.astype(float),.8)); o=stack([o,w]).resize((z,z),Image.LANCZOS)
    c=Image.new('RGBA',(E1,E1)); c.paste(o,((E1-z)//2,)*2); return c
def tint(im,metal,g=1.2,lo=4,hi=205):                            # a render in a metal's own colors
    a=np.asarray(im,float); c=a[...,:3]; L=np.clip((c.mean(2)-lo)/(hi-lo),0,1); d=L-gf(L,8); return I(ramp(metal if isinstance(metal,list) else METAL[metal],np.clip(L**(1/g)+d*1.3,0,1)),a[...,3]/255)
def lit(im,col=(70,205,255)):                                    # a machine: its steel brighter, its lights in one color
    a=np.asarray(im,float); c=a[...,:3]; L=c.mean(2); d=L-gf(L,7); n=np.clip(c*1.55+d[...,None]*1.2+10,0,255); w=(np.clip((c[...,2]-c[...,0]-8)/22,0,1)*np.clip((L-105)/60,0,1))[...,None]; s=ramp(STEEL,np.clip(L/150+d/90,0,1)); h=np.clip((L-150)/105,0,1)[...,None]; lt=np.array(col,float)*(.8+.2*h)+60*h
    return I(np.clip(lt,0,255)*w+(s*.6+n*.4)*(1-w),a[...,3]/255)
def cut2(a): q=Image.fromarray(a.astype('uint8'),'RGBA'); return q.crop(q.getchannel('A').getbbox())
def fort(metal): return P1('fort',metal)
def P1(k,metal,e=24,w=13): im=war.P(k,metal,e,w); b=im.getchannel('A').getbbox(); return im.crop(b)
def hand(): return strike(cut('h'))
def grips(o,L,h=300,r=395):                                      # hands over the wall, fingers in: L their places in degrees from the top
    q=hand()
    for k,a in enumerate(L): on(o,q,r*np.sin(np.radians(a)),-r*np.cos(np.radians(a)),h,180-a-20)
def fire(o,k=1.0): glow(o,0,210,330,170,(255,110,20),.75*k); glow(o,0,290,200,90,(255,190,60),.6*k)
def level(id,metal,col,L,back=None,hh=300):
    o=wall(metal,col)
    if back: back(o)
    on(o,fort(metal),0,60 if back else 0,430 if back else 520); grips(o,L,hh); save(o,id)
def hwave(n):                                                    # a number struck in gold
    im=Image.new('L',(N,N)); d=ImageDraw.Draw(im); f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',470); b=d.textbbox((0,0),n,font=f); d.text(((N-b[2]-b[0])/2,(N-b[3]-b[1])/2),n,font=f,fill=255); im.save('m-num.png'); return P1('num','gold',34,16)
def settler(): level('hsettler','bronze',(46,120,56),[180])
def pioneer(): level('hpioneer','steel',(28,92,170),[128,232])
def colonist(): level('hcolonist','silver',(18,120,116),[122,180,238],lambda o:on(o,face('sc1'),0,-175,330))
def commander(): level('hcommander','gold',(168,26,28),[70,125,180,235,290],lambda o:on(o,strike(cut('br1')),0,-120,500),270)
def warlord():
    o=wall('black',(120,26,10)); fire(o); glow(o,20,60,150,190,V,.8); grips(o,[30,72,112,152,208,248,288,330],250,405); on(o,strike(cut('c')),6,0,800); save(o,'hwarlord')
def wave40():
    o=wall('gold',(70,24,130)); glow(o,0,0,260,220,V,.5); grips(o,[i*36+18 for i in range(10)],235,350); on(o,hwave('40'),0,0,270,s=20); save(o,'wave40')
def boss():                                                      # a Harrow, and the wall that held
    o=wall('silver',(40,54,120)); glow(o,30,-10,170,190,V,.7); on(o,P1('fort','gold',26,14),0,95,450); on(o,strike(cut('c')),30,-85,650); save(o,'unbroken')
def guns():
    o=wall('steel',(170,60,16)); glow(o,120,-120,260,190,(255,170,60),.6); a=np.asarray(cut('pt'),float).copy(); h,w=a.shape[:2]; yy,xx=np.mgrid[0:h,0:w]; a[...,3]*=~(((xx>.78*w)&(yy>.42*h))|((xx<.10*w)&(yy>.3*h))); on(o,lit(cut2(a)),10,10,480); save(o,'hguns')
def lights():                                                    # a Lantern between two Flak Guns
    o=wall('steel',(20,58,130)); glow(o,0,-120,230,200,(120,190,255),.55); im=cut('l'); a=np.asarray(im,float).copy(); H=a.shape[0]; a[int(H*.60):,:,3]=0; on(o,strike(cut2(a),keep=1),0,-190,300); g=lit(cut('fk'))
    for f in (0,1): field(o,g,(1 if f else -1)*185,215,560,r=322,flip=f)
    save(o,'lightson')
def shared():                                                    # two colonies' warbots, one wall
    o=wall('gold',(26,96,60)); im=cut('wb')
    for f in (1,0): on(o,lit(im,(255,150,40) if f else (70,205,255)),(1 if f else -1)*120,-105 if f else 85,400,flip=f)
    save(o,'hcoop')
HM=dict(hsettler=settler,hpioneer=pioneer,hcolonist=colonist,hcommander=commander,hwarlord=warlord,wave40=wave40,unbroken=boss,hguns=guns,lightson=lights,hcoop=shared)
def goh(k): HM[k]()
if __name__=='__main__':
    with ProcessPoolExecutor(4) as x: list(x.map(goh,sys.argv[1:] or HM))

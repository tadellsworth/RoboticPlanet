# The war medals (ART_GUIDE.md): from war-masks.js's pictures, in the folder it's run in. python3 war.py [ids]
import sys; from medal import *
from scipy.ndimage import binary_fill_holes
from concurrent.futures import ProcessPoolExecutor
METAL.update(blade=[(26,32,40),(120,132,146),(206,216,226),(255,255,255)],leather=[(10,5,4),(48,22,16),(96,50,36),(190,140,110)],red=[(40,2,4),(150,10,14),(226,34,30),(255,190,170)],
 iron=[(6,7,9),(40,44,50),(98,104,112),(214,222,230)],black=[(2,2,4),(16,17,22),(50,53,64),(190,200,220)],bone=[(24,18,12),(120,104,82),(214,200,172),(255,252,240)],fire=[(80,10,0),(214,66,6),(255,164,30),(255,246,190)],
 violet=[(14,4,26),(74,36,112),(150,100,196),(244,224,255)],blue=[(4,12,40),(18,60,150),(50,120,220),(200,226,255)],green=[(4,24,10),(20,96,44),(50,160,80),(210,255,215)],amber=[(50,24,0),(180,110,10),(244,190,40),(255,250,200)],brass=[(40,22,6),(150,100,34),(226,180,92),(255,246,214)],copper=[(40,12,4),(150,66,34),(224,126,82),(255,226,204)])
def I(rgb,al): return Image.fromarray(np.dstack([np.clip(rgb,0,255),np.clip(al,0,1)*255]).astype('uint8'),'RGBA')
def M(k): return np.asarray(Image.open(f'm-{k}.png').convert('L'),float)/255
def P(k,metal,edge=20,w=13,big=0,R=130,deep=26):            # a part: a rounded edge, a body `big` high, its cuts `deep`
    a=M(k); m=binary_fill_holes(a>.3) if big or deep else a>.3; h=dome(m,w)*edge
    if big: h=h+gf(dome(m,R),9)*big
    cut=gf(np.where(m,1-a,0),1.6); h=h-cut*deep; rgb,_=shade(h,metal,1.2); d=np.clip(gf(np.where(m,1-a,0),1),0,1)[...,None]
    return I(rgb*(1-.80*ss(.45,1,d)),gf(m.astype(float),.8))
def glow(k,col,z=1.0):                                        # lit eyes
    L=gf(M(k),1); c=np.array(col,float); g=np.clip(gf(L,9)*.9+gf(L,26)*.8,0,1)*z; al=np.maximum(L,g*(1-L)); rgb=np.where(L[...,None]>.25,c*.72+np.array([70,46,40.]),c); return ('glow',I(rgb,al))
def shadow(im,s=13,k=.8): a=np.asarray(im,float)[...,3]/255; return I(np.zeros((N,N,3)),np.roll(gf(a,s),9,0)*k)
def stack(L):
    o=Image.new('RGBA',(N,N))
    for i,im in enumerate(L):
        g=isinstance(im,tuple); im=im[1] if g else im
        if i: 
            al=np.asarray(o)[...,3]
            if g: q=np.asarray(im).copy(); q[...,3]=np.minimum(q[...,3],al); o.alpha_composite(Image.fromarray(q)); continue
            sh=np.asarray(shadow(im)).copy(); sh[...,3]=np.minimum(sh[...,3],al); o.alpha_composite(Image.fromarray(sh))
        o.alpha_composite(im)
    return o
def disc(col,z,metal='gold',dy=0,rays=48): b=lookB('blank',metal,col,rays=rays).resize((z,z),Image.LANCZOS); o=Image.new('RGBA',(N,N)); o.paste(b,((N-z)//2,(N-z)//2+dy)); return o
def burst(n,r0,a1,a2,metal='gold'):
    w=.5+.5*np.cos(A*n); w2=.5-.5*np.cos(A*n); r=r0+a1*w**5+a2*w2**7; m=r>Rr; h=dome(m,30)*24-np.abs(((A/(2*np.pi)*n)%1)-.5)*26*ss(r0*.9,r0,Rr); rgb,_=shade(np.where(m,h,0),metal); return I(rgb,aa(r-Rr))
def fit(im,z,dx=0,dy=0): q=Image.new('RGBA',(N,N)); s=int(N*z); q.paste(im.resize((s,s),Image.LANCZOS),((N-s)//2+dx,(N-s)//2+dy)); return q
def flip(im): return im.transpose(Image.FLIP_TOP_BOTTOM)
def sword(b='blade',g='gold',k='blade',l='leather'): return stack([P(k,b,30,18),P('grip',l,20,12),P('guard',g,28,16)])
def enamel(im,k,z=1): return im
RED,EYE=(178,28,26),(255,40,20)
def mk(k):
    if k=='sergeant': L=[P('rifles','iron'),P('shield','iron',24,14,40,160),P('chev3','bronze',22,12)]
    if k=='captain': L=[P('riflesLow','iron'),P('gear','bronze',26,14),disc((30,84,62),640,'bronze'),fit(sword('blade','bronze'),.98)]
    if k=='colonel': L=[P('wreath','silver',20,10),disc((26,70,170),660,'silver'),fit(P('cannons','brass',30,20,30,60),.96),P('star1','silver',22,40)]
    if k=='general': L=[P('misW','gold'),P('nosW','red'),P('swordsB','blade',26,16),P('swordsH','leather'),P('swordsG','gold',26,14),disc((14,16,24),660,'gold'),P('skullG','silver',18,12,64),glow('eyesG',EYE),P('brod','gold',20,12,60),P('stars4','gold',18,24)]
    if k=='warmaster': L=[P('riflesLow','iron'),P('misUp','gold'),P('nosUp','red'),fit(P('cas','brass',18,10),.92),fit(P('bul','copper',18,10),.92),disc((120,10,12),620,'gold'),fit(stack([P('skull','bone',18,12,70),glow('eyes',EYE),P('helmO','black',24,14,60,150),P('trim','gold',18,9)]),.74,0,-6)]
    if k=='kingbreaker': L=[burst(12,330,130,40,'iron'),disc((110,14,30),690,'gold'),fit(sword(),1.0),fit(stack([P('skullC','silver',18,12,74),glow('eyesC',EYE),P('crown','gold',22,12,34)]),.76,0,30)]
    if k=='legion': L=[P('rifles','iron'),P('pole','gold',22,12),P('vex','red',18,12),P('vexs','gold',16,10),P('pile1','iron',18,11,40),glow('pileE1',EYE,.7),P('pile2','steel',18,11,50),glow('pileE2',EYE)]
    if k=='doomsday': L=[P('misX','iron'),P('nosX','red'),disc((186,16,12),850,'iron'),disc((24,14,18),670,'gold',rays=60),fit(stack([P('cloud','fire',22,16,44,90),glow('cloudE',EYE)]),.8,0,18)]
    if k=='untouched': L=[P('wreath','gold',20,10),fit(P('hexs','blade',26,18),.84),fit(P('hexI','blue',14,10),.80),fit(P('gunsF','brass',18,10),.66,0,-8),fit(P('fort','silver',22,13),.66,0,10)]
    if k=='blitz': L=[burst(10,350,128,46,'steel'),disc((150,20,16),740,'gold'),fit(P('tankL','silver',22,13),.74),fit(P('tankR','silver',22,13),.74),P('bolt','amber',26,26)]
    if k=='laststand': L=[disc((40,22,30),860,'iron'),P('staff','brass',20,10),P('torn','red',18,12),P('rifS','steel'),P('pyre','fire',22,18),P('brodS','silver',20,12,40)]
    if k=='hill': L=[P('guns12','steel',24,12),disc((150,24,18),830,'gold'),P('hill','steel',22,14,30,90),P('hillF','gold',22,12)]
    if k=='exterminator': L=[fit(P('jaws','violet',22,14,30),.9),disc((46,110,20),620,'black'),fit(stack([P('jaws','violet',22,14,30),P('bug','violet',20,14,80),glow('bugE',(120,255,60))]),.72,0,20),fit(flip(sword()),1.0)]
    if k=='conqueror': L=[burst(16,400,92,40,'gold'),P('riflesLow','iron'),P('wreath','gold',20,10),fit(stack([P('palm','blade',34,30,0,1,20),P('globe','blue',18,14,120,300,16),P('lands','green',10,12),P('globeR','gold',16,9),P('fist','blade',44,52,0,1,18)]),.86)]
    if k=='godslayer': L=[P('riflesLow','iron'),P('halo','gold',24,12),flip(sword('black','gold','blade2')),fit(stack([P('maskC','gold',20,12,20),P('mask','gold',20,14,84),glow('maskE',EYE)]),.7,0,-6)]
    if k=='onecolony': L=[P('poles','brass',18,8),P('ban1','red',16,10),P('ban2','blue',16,10),P('ban3','green',16,10),P('ban4','amber',16,10),P('eagleW','gold',22,12),P('eagle','gold',24,14,50),P('eagleH','silver',20,12,44),P('beak','amber',18,12,20),P('eskull','silver',14,9,34),glow('eeyes',EYE)]
    stack(L).resize((500,500),Image.LANCZOS).save(f'w-{k}.png'); return k
IDS='sergeant captain colonel general warmaster kingbreaker legion doomsday untouched blitz laststand hill exterminator conqueror godslayer onecolony'.split()
def sheet(ids,o,cols=4,z=360):
    S=Image.new('RGB',(cols*z,-(-len(ids)//cols)*z),(16,20,34))
    for n,k in enumerate(ids): i=Image.open(f'w-{k}.png').resize((z-24,z-24),Image.LANCZOS); S.paste(i,(n%cols*z+12,n//cols*z+12),i)
    S.save(o)
if __name__=='__main__':
    ids=sys.argv[1:] or IDS
    with ProcessPoolExecutor(4) as x: list(x.map(mk,ids))
    sheet(ids if len(ids)<16 else IDS,'sheet.png')

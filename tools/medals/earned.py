# The earned medals (ART_GUIDE.md, Medals beside player names): from earned-masks.js's pictures, in the folder it's run in.
from medal import *
from concurrent.futures import ProcessPoolExecutor
def I(rgb,al): return Image.fromarray(np.dstack([np.clip(rgb,0,255),np.clip(al,0,1)*255]).astype('uint8'),'RGBA')
def piece(k,metal,hh=24,w=16):
    a=np.asarray(Image.open(f'm-{k}.png').convert('L'),float)/255; m=a>.35; h=dome(m,w)*(.5+.5*gf(a,2))*hh; rgb,_=shade(h,metal,1.3); return I(rgb,gf(m.astype(float),.8))
def burst(n,r0,a1,a2,metal='gold'):
    w=.5+.5*np.cos(A*n); w2=.5-.5*np.cos(A*n); r=r0+a1*w**5+a2*w2**7; m=r>Rr; h=dome(m,30)*24-np.abs(((A/(2*np.pi)*n)%1)-.5)*26*ss(r0*.9,r0,Rr); rgb,_=shade(np.where(m,h,0),metal); return I(rgb,aa(r-Rr))
def gem(x,y,r,col):
    gr=np.hypot(X-x,Y-y); s,_=shade(np.where(gr<r*1.4,dome(gr<r*1.4,12)*22,0),'gold'); a=np.arctan2(Y-y,X-x); f=.5+.5*np.cos(np.round(a/(np.pi/4))*2.4+1); f=np.where(gr<r*.5,1.15,f*.75+.2); g=gr<r; s[g]=(np.array(col,float)*f[...,None]+60*(f**3)[...,None])[g]; return I(s,aa(r*1.4-gr))
def shadow(im,s=14,k=.75): a=np.asarray(im,float)[...,3]/255; return I(np.zeros((N,N,3)),np.roll(gf(a,s),8,0)*k)
def stack(L):
    o=Image.new('RGBA',(N,N))
    for i,im in enumerate(L):
        if i:
            sh=np.asarray(shadow(im)).copy(); al=np.asarray(o)[...,3]; sh[...,3]=np.minimum(sh[...,3],al); o.alpha_composite(Image.fromarray(sh))
        o.alpha_composite(im)
    return o
def medal(k,col,z,dy=0,metal='gold',rays=60,sc=1.0):
    b=lookB(k,metal,col,sc=sc,rays=rays).resize((z,z),Image.LANCZOS); o=Image.new('RGBA',(N,N)); o.paste(b,((N-z)//2,(N-z)//2+dy)); return o

L=[('m','steps','First Steps',(30,110,200)),('m','grow','Growing the Colony',(24,140,70)),('m','roads','Roads and Traffic',(70,76,92)),('m','industry','Industry and Trade',(196,104,16)),('m','seasky','Sea and Sky',(14,130,160)),('m','void','Into the Void',(44,34,120)),('m','contact','First Contact',(110,36,170)),('m','war','War',(178,28,26)),('m','every','Every mission',(16,18,26)),
('a','warlord','Beat a Warlord',(178,28,26)),('a','sovereign','Beat a Sovereign',(92,34,168)),('a','doctrines','Beat all 5 doctrines',(28,44,120)),('a','maps','Win on every map type',(20,110,180)),('a','maw','Destroy the Maw',(80,20,96)),('a','horde','Clear wave 25',(120,64,30)),('a','colony','Settle 80% of the land',(24,130,90)),('a','lab','Finish every upgrade',(14,130,160)),
('p','mp1','First win',(30,72,130)),('p','mp10','10 wins',(24,120,80)),('p','mp50','50 wins',(178,28,26)),('p','ffa','Win a 4-player free-for-all',(92,34,168)),('p','coop','Win a co-op game',(196,104,16))]
def make(j):
    f,k,n,c=j
    if f=='m': im=stack([piece('wreath','gold' if k!='every' else 'silver',22,12),medal(k,c,730,0,'silver' if k!='every' else 'gold',sc=.9)])
    elif f=='a': im=stack([burst(8,372,112,44),medal(k,c,770,0,'gold',sc=.9)])
    else: im=stack([piece('swords','silver',30,18),medal(k,c,740,0,'gold',sc=.88)])
    im=im.resize((500,500),Image.LANCZOS); im.save(f'e-{k}.png'); return k
if __name__=='__main__':
    with ProcessPoolExecutor(3) as x: list(x.map(make,L))

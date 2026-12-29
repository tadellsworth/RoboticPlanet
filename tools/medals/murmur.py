# The Murmur medals (ART_GUIDE.md, Medals beside player names): from murmur-masks.js's pictures; scale u-<id>.png to 128.
from earned import *; from PIL import ImageDraw, ImageFont
L=[('scuttler','Scuttler',(70,110,60)),('brute','Brute',(150,40,34)),('leech','Leech',(180,130,10)),('spitter','Spitter',(20,120,110)),('sapper','Sapper',(120,74,34)),('harrow','Harrow',(84,26,140))]
METAL['pewter']=[(10,10,16),(62,60,78),(150,148,170),(244,242,255)]
SC=lambda k: .74 if k=='harrow' else .86
def one(j):
    k,n,c=j; body=lookB(k,'pewter',c,sc=SC(k),rays=60).resize((N,N),Image.LANCZOS); a=np.asarray(body,float).copy()
    z=int(1000*SC(k)); cm=Image.new('L',(N,N)); cm.paste(Image.open(f'c-{k}.png').convert('L').resize((z,z),Image.LANCZOS),((N-z)//2,)*2); m=np.asarray(cm,float)/255; mm=m>.5
    ang=np.arctan2(Y,X); f=.55+.45*np.sin(X*.11+Y*.05)*np.sin(Y*.13-X*.04); f=.55+.6*np.clip(f,0,1); d=dome(mm,12); col=np.array((186,120,255.))*f[...,None]+70*(d**3)[...,None]; w=gf(m,.8)[...,None]
    g=(gf(m,22)*.5)[...,None]; a[...,:3]=np.clip(a[...,:3]*(1-w)+col*w+np.array((150,80,240.))*g*(1-w),0,255); body=Image.fromarray(a.astype('uint8'),'RGBA').resize((780,780),Image.LANCZOS)
    o=Image.new('RGBA',(N,N)); o.paste(body,(110,110)); im=stack([piece('claws','pewter',30,18),o]).resize((500,500),Image.LANCZOS); im.save(f'u-{k}.png')
if __name__=='__main__':
    with ProcessPoolExecutor(3) as x: list(x.map(one,L))
    F=lambda z:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',z)
    o=Image.new('RGB',(1200,860),(9,14,27)); d=ImageDraw.Draw(o); d.text((40,24),'Murmur medals: kill one of each',font=F(32),fill='#fff')
    for i,(k,n,c) in enumerate(L):
        im=Image.open(f'u-{k}.png'); x=45+i%3*385; y=90+i//3*385; z=im.resize((290,290),Image.LANCZOS); o.paste(z,(x,y),z); s=im.resize((48,48),Image.LANCZOS); o.paste(s,(x+300,y+120),s); d.text((x+145-d.textlength(n,font=F(20))/2,y+302),n,font=F(20),fill='#dfe3ee')
    o.save('murmur.png')

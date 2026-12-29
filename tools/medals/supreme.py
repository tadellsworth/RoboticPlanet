# The creator's medal, Supreme Commander (ART_GUIDE.md): from supreme-masks.js's pictures, in the folder it's run in.
import sys; from medal import *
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
def eyes(o,z,dy,col):                                   # the helm's eyes, lit
    L=np.zeros((N,N)); s=z/1000
    from PIL import ImageDraw
    im=Image.new('L',(N,N)); d=ImageDraw.Draw(im); T=lambda P:[(500+(x-500)*s,500+dy+(y-500)*s) for x,y in P]
    for P in ([(372,500),(462,528),(462,570),(382,552)],[(628,500),(538,528),(538,570),(618,552)]): d.polygon(T(P),fill=255)
    L=np.asarray(im,float)/255; c=np.array(col,float); a=np.asarray(o,float).copy(); g=gf(L,14)*1.3+gf(L,34)*.9; a[...,:3]=a[...,:3]*(1-L[...,None])+(c*.35+165)*L[...,None]+c*(g*(1-L))[...,None]; return Image.fromarray(np.clip(a,0,255).astype('uint8'),'RGBA')

METAL['blade']=[(26,32,40),(120,132,146),(206,216,226),(255,255,255)]; METAL['leather']=[(10,5,4),(48,22,16),(96,50,36),(190,140,110)]
def flip(im): return im.transpose(Image.FLIP_TOP_BOTTOM)
def sword(down=False,dy=0):
    P=[]
    for k,mt,h,w in (('blade2','blade',34,40),('grip','leather',22,20),('guard','blade',30,18)):
        a=np.asarray(Image.open(f'm-{k}.png').convert('L'),float)/255; a=a[::-1] if down else a; m=a>.35; hh=dome(m,w)*(.45+.55*gf(a,1.5))*h; rgb,_=shade(hh,mt,1.1); P.append(I(rgb,gf(m.astype(float),.8)))
    o=stack(P)
    if dy: q=Image.new('RGBA',(N,N)); q.paste(o,(0,dy)); return q
    return o
def redstar(cx,cy,R,col=(205,14,18),rim=20,k=.42,metal='gold'):     # faceted red enamel in a gold edge
    x=X-(cx-500); y=Y-(cy-500); r=np.hypot(x,y); a=(np.arctan2(y,x)+np.pi/2)%(2*np.pi/5); half=np.minimum(a,2*np.pi/5-a)
    # distance to the star's edge, from its tip (R,0) to its notch (kR, 36 deg)
    px=r*np.cos(half); py=r*np.sin(half); nx,ny=R*k*np.cos(np.pi/5),R*k*np.sin(np.pi/5); ex,ey=nx-R,ny; L=np.hypot(ex,ey); d=-( (px-R)*ey-(py)*ex)/L*-1
    d=((R-px)*ey+py*ex)/L; m=d>0; h=np.where(m,np.minimum(d,rim)/rim,0); h=np.sqrt(1-(1-h)**2)*22; h=np.where(d>rim,8,h); rgb,_=shade(h,metal,1.3)
    side=np.where(a<np.pi/5,1,-1); an=np.arctan2(y,x); th=np.round((an+np.pi/2)/(2*np.pi/5))*(2*np.pi/5)-np.pi/2+side*np.pi/5*1.35
    li=np.cos(th-np.radians(-125)); g=.72+.42*li+.1*np.clip(d/R*3,0,1); c=np.array(col,float); f=c*g[...,None]*1.12+np.array([255,150,120.])*(np.clip(li,0,1)**3*.24)[...,None]
    ridge=np.minimum(py,np.abs(r*np.sin(np.pi/5-half)))<2.2; f=np.where(ridge[...,None]&(d>rim)[...,None],f+np.array([90,50,40.]),f)
    ao=np.clip(1-(d-rim)/14,0,1); f=f*(1-.55*ao)[...,None]; w=gf((d>rim).astype(float),.9)[...,None]; return I(rgb*(1-w)+f*w,aa(d))
def disc(col,z,cy,rays=60): return medal('blank',col,z,cy-500,rays=rays)
def up(im,dy): q=Image.new('RGBA',(N,N)); q.paste(im,(0,dy)); return q

METAL['red']=[(40,2,4),(150,10,14),(226,34,30),(255,190,170)]
P=lambda k,m,h=26,w=14: piece(k,m,h,w)
S=lambda z=.46: redstar(500,500,400,(200,12,16),24,z)
def one3(L): return stack(L)
vA=one3([P('misA','gold'),P('nosA','red'),S(),sword()])
vA.resize((500,500),Image.LANCZOS).save('creator.png')

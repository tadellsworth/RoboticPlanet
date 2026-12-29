"""The page's pictures. python pics.py name ..."""
import sys, math, numpy as np
from PIL import Image
import look as l, water as w
I='page/img/'; R=np.random.default_rng
def fr(n,f): return Image.open(f'out/f-{n}-{f}.png').convert('RGBA')
def beast(p,n,x,y,size,rot,f=1,deep=.25,h=.5):
    """size: its picture's width in tiles. h: how far over the floor, for its shadow."""
    im=fr(n,f); H=size*im.height/im.width; c,a=p.layer(im,x+h*.5,y+h*.95,size,H,rot,.42,blur=.05+.06*h); p.o=p.o*(1-a); p.add(p.layer(im,x,y,size,H,rot),deep)
def school(p,n,x,y,k,rot,seed,size=.42,spread=1.,deep=.15,curl=.5):
    g=R(seed); pts=sorted([(g.normal(0,1.),g.normal(0,.55)) for _ in range(k)],key=lambda q:q[1])
    for a,b in pts:
        t=a*spread; q=rot+curl*t*.35; X=x+t*math.cos(rot)-b*spread*math.sin(rot); Y=y+t*math.sin(rot)+b*spread*math.cos(rot)+curl*.12*t*t; flip=math.cos(q)<0; im=fr(n,[0,2,4,6][g.integers(4)]); s=size*g.uniform(.8,1.15)
        if flip: im=im.transpose(Image.FLIP_TOP_BOTTOM)
        c,al=p.layer(im,X+.14,Y+.3,s,s,q,.38,blur=.03); p.o=p.o*(1-al); p.add(p.layer(im,X,Y,s,s,q+g.normal(0,.12)),deep)
def clams(p,L):
    for x,y,s,r in L: c,a=p.layer(fr('clam',0),x+.05,y+.08,s,s,r,.5,blur=.05); p.b=p.b*(1-a); p.floor(p.layer(fr('clam',0),x,y,s,s,r))
def life(p,high,k=1):
    clams
    school(p,'anthias',15.6,1.0,16,.4,1,.38,1.); school(p,'yellowtang',16.7,16.6,9,-.7,2,.44,.75); school(p,'bluetang',19.2,14.4,8,2.5,3,.44,.7); school(p,'clown',10.4,1.2,4,.1,4,.3,.35); school(p,'parrot',21.4,13.0,5,.3,5,.5,.8); school(p,'angel',24.6,4.6,5,2.0,6,.42,.6); school(p,'anthias',12.8,17.2,12,-.3,7,.34,.8)
    beast(p,'turtle',3.0,2.7,1.5,.5,1,.10,.4); beast(p,'octopus',20.8,16.5,.95,.8,2,.05,.1); beast(p,'jelly',24.6,11.2,.62,-1.9,0,.2,.7); beast(p,'jelly',25.3,12.4,.5,-1.7,4,.25,.7); beast(p,'jelly',24.0,12.9,.44,-2.0,2,.3,.7)
    if high: beast(p,'whale',22.8,7.4,6.6,2.75,2,.30,1.2); beast(p,'manta',3.2,15.0,2.5,-.6,1,.2,.9); beast(p,'manta',5.6,16.8,2.0,-.5,5,.25,.9)
    else: beast(p,'shark',22.4,10.4,2.1,-2.5,1,.12,.5); beast(p,'shark',24.4,8.2,1.8,-2.2,4,.15,.5); beast(p,'turtle',2.2,14.2,1.25,-1.0,5,.12,.4); beast(p,'dolphin',21.8,3.4,2.,.5,2,.1,.6); beast(p,'dolphin',20.6,2.7,1.8,.6,5,.1,.6)
def base(name,v,lev,toy=False,enemy=(),seed=3,mine=True):
    p=l.Pic(name,v,lev,seed); clams(p,[(18.0,12.2,.7,.3),(13.6,7.5,.55,1.2),(20.3,8.9,.6,2.2)]); p.bot('worker@0-f1',10.9,6.0,-.6); p.bot('hauler@0-f0',11.6,12.4,2.9)
    if not toy: p.bot('warbot@0-f0',13.2,9.4,.1); p.bot('warbot@0-f0',13.2,10.7,.0)
    p.water()
    if mine: im=l.spr('buildings/mine@0'); c,a=p.layer(im,12.5,4.7,1.9,1.9*im.height/im.width); p.o=p.o*(1-a)+c*a
    for n in ('pen-under@0','pen-over@0'): b={'pen-under@0':l.PEN,'pen-over@0':(-1.1308,-.599,.1548,.5115)}[n]; p.add(p.art('sea/'+n,b,11.7,14.9))
    if not toy:
        for x,y in ((15.2,9.0),(15.2,11.7)): turret(p,x,y)
    p.dome(7,8.6,3.7,0,'glass-whole',[('lander',7,7.6,3.1),('smelter',5.3,10.3,1.9),('foundry',8.6,10.4,1.9)]); return p
def turret(p,x,y,o=0,f=0): p.add(p.art(f'sea/torp-base@{o}',(-.528,-.413,.528,.4304),x,y)); im=l.spr(f'sea/torp-head@{o}'); p.add(p.layer(im,x,y-.18,1.085,.94,0,1,(4,4,f%4,f//4)))
def sub(p,*a,**k): p.sub('pike',l.PIKE,*a,**k)
def flash(p,x,y,s,f=5): c,a=p.layer(l.spr('sea/sea-burst'),x,y,s,s,0,1,(4,4,f%4,f//4)); p.o=p.o*(1-a*.95)+c*1.5*a*.95
def torp(p,x,y,r,o=0):
    for i in range(1,9): X=x-math.cos(r)*.16*i-.25*math.cos(r); Y=y-math.sin(r)*.16*i-.25*math.sin(r); m=np.exp(-((p.X-X)**2+(p.Y-Y)**2)/(.05+.008*i)**2)[...,None]*(.55-.05*i); p.o=p.o*(1-m)+.9*m
    p.add(p.layer(l.spr(f'sea/torpedo@{o}'),x,y,.62,.17,r))
def look(v):
    p=base('look-'+v,v,w.LOW); life(p,False); p.top(); sub(p,14.4,14.4,.2,0); sub(p,21.4,5.7,2.6,1,k=1.35); p.save(I+f'look-{v}.webp',q=86)
def tide():
    p=base('look-a','a',w.HIGH); life(p,True); p.top()
    for x,y,r in ((16.7,3.2,2.75),(17.6,5.3,2.8),(19.6,3.4,2.75)): sub(p,x,y,r,1,deep=.1,k=1.35)
    torp(p,14.6,4.0,2.9,1); flash(p,12.9,4.5,1.3,3); p.save(I+'high.webp',q=86)
def toy():
    for n,lev,sd in (('t-low',w.LOW,3),('t-low2',w.LOW,8),('t-mid1',1.05,3),('t-mid2',1.5,3),('t-high',1.85,3),('t-high2',1.85,8)):
        p=base('look-a','a',lev,toy=True,seed=sd); p.top(); p.save(I+n+'.webp',q=80)
def mapp(v,W):
    for lev,t in ((w.LOW,''),(w.HIGH,'-high')) if v=='a' else ((w.LOW,''),):
        p=l.Pic('map-'+v,v,lev); p.water()
        for o,x,y in ((0,10,23),(1,62,25)): p.dome(x,y,3.9,o,'glass-whole',[('lander',x,y-.8,3.2)])
        g=R(2)
        for n,x,y,k,r in (('anthias',20,8,12,1),('yellowtang',24,29,10,-1),('bluetang',47,19,10,2),('parrot',52,38,8,.5),('angel',33,31,8,.2),('anthias',44,30,12,2.6),('yellowtang',39,15,9,.4),('bluetang',17,42,9,1.2)): school(p,n,x,y,k,r,int(x),.62,1.2)
        if lev>1: beast(p,'whale',34,8,7,.25,2,.2,1.2); beast(p,'manta',29,18,3.2,-.4,1,.15,.9); beast(p,'manta',26.6,19.4,2.6,-.4,5,.2,.9); beast(p,'manta',46,31,3.0,2.7,2,.15,.9)
        for x,y,r in ((5,15,.6),(66,34,3.6),(40,44,3.1),(28,45.5,.2)): beast(p,'turtle',x,y,2.,r,3,.1,.4)
        for x,y,r in ((37,40,.3),(39.4,41.4,.3),(37.6,42.6,.3)): beast(p,'dolphin',x,y,2.8,r,1,.1,.6)
        for x,y,r in ((48,6,2.6),(50.5,7.4,2.6)): beast(p,'shark',x,y,2.6,r,1,.1,.5)
        p.top(); p.save(I+f'map-{v}{t}.webp',W,q=82)
def stuck():
    p=l.Pic('stuck','a',w.LOW); clams(p,[(3.4,7.6,.8,.4)])
    for x,y,r in ((4.6,8.0,-1.0),(6.6,8.5,-1.25),(8.9,8.1,-1.9)): p.bot('warbot@0-f0',x,y,r)
    p.water(); school(p,'yellowtang',12.6,7.2,8,.4,2,.46,.7); school(p,'anthias',2.4,1.2,14,.2,3,.38,.9); school(p,'bluetang',12.,1.2,7,2.8,5,.46,.7); beast(p,'octopus',1.4,6.4,1.1,.4,2,.03,.1); p.top()
    sub(p,6.9,4.0,2.6,1,deep=0,k=1.6); sub(p,10.6,3.5,3.3,1,deep=0,k=1.6); flash(p,7.5,4.4,1.1,3); flash(p,6.1,4.7,.8,2); p.save(I+'stuck.webp',q=86)
def blast():
    p=l.Pic('blast','a',w.LOW); p.water(); school(p,'anthias',6.4,1.4,15,2.6,3,.40,.9); school(p,'parrot',5.6,9.4,6,2.4,4,.55,.8); school(p,'clown',10.8,8.9,4,.4,6,.36,.4); beast(p,'turtle',2.6,3.0,1.8,3.5,1,.05,.4); p.top()
    flash(p,8.9,4.9,1.5,6); flash(p,7.9,6.4,1.1,8); torp(p,10.3,5.3,3.1,1); sub(p,12.8,5.4,3.12,1,deep=.05,k=1.5); sub(p,13.4,7.8,3.3,1,deep=.05,k=1.5); p.save(I+'blast.webp',q=86)
def hide():
    p=l.Pic('hide','a',1.5)
    for x,y,r in ((4.6,6.2,.1),(6.2,7.3,-.2),(5.6,5.0,.3)): p.bot('skirmisher@0-f0',x,y,r); 
    p.water()
    # the grass over them: their colour laid back at two thirds
    f=l.Pic('hide','a',1.5); f.water(); m=np.clip(1.15-np.hypot((p.X-5.4)/3.2,(p.Y-6.4)/2.6),0,1)[...,None]>.0; g=(f.b[...,1:2]<.16)*m*.72; p.o=p.o*(1-g)+f.o*g
    beast(p,'manta',11.2,7.4,3.6,-2.7,1,.08,1.); beast(p,'turtle',2.0,9.3,1.7,-.5,3,.05,.4); school(p,'yellowtang',8.8,2.6,9,.2,2,.5,.9); school(p,'angel',12.6,4.6,5,2.6,3,.5,.6); school(p,'bluetang',9.6,9.9,8,-.2,6,.48,.8); p.top(); p.save(I+'hide.webp',q=86)
F=dict(la=lambda:look('a'),lb=lambda:look('b'),lc=lambda:look('c'),tide=tide,toy=toy,ma=lambda:mapp('a',1728),mb=lambda:mapp('b',900),mc=lambda:mapp('c',900),stuck=stuck,blast=blast,hide=hide)
if __name__=='__main__': [F[n]() for n in sys.argv[1:]]

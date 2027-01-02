"""The Warhead Hauler, three looks. python bombtruck.py <out> <a|b|c>-<hero|top> [quick]"""
import math, sys, os
import numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import stevedore as W, town as T, kit as K
skin,lamp,unit,TAU=W.skin,W.lamp,W.unit,W.TAU
class Lot(W.Bot):
    def __init__(s,look):
        super().__init__('e'); d=('#5b5346',.3)
        c={'a':('#a4a9ab','#4a2420'),'b':('#6f7468','#3a3d37'),'c':('#3f454b','#2a2e33')}[look]
        s.m.update(paint=skin('paint',c[0],.5,.2,dust=d,edge=.9,tone=.22,streak=.7,seams=(.40,.30)),bed=skin('bed',c[1],.7,.2,dust=d,edge=.8,tone=.3,streak=.6),can=skin('can','#b9bcba',.38,.6,dust=d,edge=.8,tone=.2,streak=.8),mark=skin('mark','#b3221c',.55,.1,edge=.7),yel=skin('yel','#e2b51c',.55,edge=.5),grn=lamp('grn','#b6ff3a',3.2),head=lamp('head','#fff1d2',7),bomb=skin('bomb','#4d5648',.42,.5,dust=d,edge=.9,tone=.25,streak=.7,seams=(.5,.24)))
    def blk(s,m,rows,cut=.12): s.add(m,*W.K_hull([(*r[:3],0,*r[3:]) for r in rows],cut))
    def quad(s,m,c,u,v,w,h,n,t=.006):
        c,u,v,n=(np.asarray(q,float) for q in (c,u,v,n)); s.lim(m,c-u*w,c+u*w,h,t,side=v,cut=0)
    def trefoil(s,c,u,v,r):
        """The radiation sign on a face at c, u and v its ways."""
        c,u,v=(np.asarray(q,float) for q in (c,u,v)); n=unit(np.cross(u,v)); P=lambda r,a,h:c+u*r*math.cos(a)+v*r*math.sin(a)+n*h
        s.turn('yel',c,c+n,[(0,0),(r,0),(r,.008),(0,.008)],36); s.turn('black',c,c+n,[(0,.009),(r*.17,.009),(r*.17,.013),(0,.013)],20)
        for k in range(3):
            a0=math.pi/2+k*TAU/3-TAU/12; A=np.linspace(a0,a0+TAU/6,9); V=[P(q,a,h) for h in (.009,.013) for q in (r*.27,r*.86) for a in A]; F=[]; g=lambda h,q,i:h*18+q*9+i
            for i in range(8): F+=[(g(1,0,i),g(1,1,i),g(1,1,i+1)),(g(1,0,i),g(1,1,i+1),g(1,0,i+1)),(g(0,1,i),g(1,1,i+1),g(1,1,i)),(g(0,1,i),g(0,1,i+1),g(1,1,i+1))]
            s.add('black',V,F)
    def wheel(s,x,y,sd,r=.215,w=.085):
        c=np.array((x,y,r)); s.drum('rubber',c,(0,1,0),r,w,40)
        for k in range(26):
            a=k*TAU/26; p=c+np.array((math.cos(a),0,math.sin(a)))*r; s.lim('rubber',p-(0,w*.9,0),p+(0,w*.9,0),.017,.009,side=(-math.sin(a),0,math.cos(a)),cut=0)
        q=c+(0,sd*w,0); s.turn('steel',q,q+(0,sd,0),[(r*.60,0),(r*.60,.012),(r*.50,.012),(r*.42,-.02),(r*.20,-.02),(r*.18,.03),(0,.03)],30)
        for k in range(8): a=k*TAU/8; p=q+np.array((math.cos(a),0,math.sin(a)))*r*.32; s.turn('dark',p-(0,sd*.02,0),p+(0,sd,0),[(0,0),(.011,0),(.011,.012),(0,.012)],8)
def truck(look):
    q=Lot(look); arm=look=='c'; w=.40
    # frame, wheels
    for s in (-1,1): q.box('dark',-1.22,1.10,*sorted((s*.16,s*.24)),.24,.34)
    for x in (.78,-.52,-1.00):
        for s in (-1,1): q.wheel(x,s*(.36 if x>0 else .35),s); 
        q.lim('dark',(x,-.34,.21),(x,.34,.21),.05,.05)
    for x in (-.52,-1.0):
        for s in (-1,1): q.wheel(x,s*.18,s,w=.075)
    # cab-over
    if not arm:
        q.wedge=lambda m,P,y0,y1:lot_wedge(q,m,P,y0,y1)
        q.wedge('paint',[(.46,.34),(1.20,.34),(1.235,.62),(1.13,1.04),(1.03,1.10),(.50,1.10),(.46,1.04)],-w,w)
        q.lim('glass',(1.235,-.35,.86-.0),(1.235,.35,.86),.004,.004)   # (a thread, so the material is in use)
        n=unit((.42,0,.105)); A=np.array((1.216,0,.70)); B=np.array((1.142,0,.99)); q.lim('black',(A+B)/2-(0,.36,0)+n*.004,(A+B)/2+(0,.36,0)+n*.004,.158,.006,side=unit(B-A),cut=0); 
        for s in (-1,1): q.lim('glass',(A+B)/2+(0,s*.02,0)+n*.010,(A+B)/2+(0,s*.34,0)+n*.010,.138,.005,side=unit(B-A),cut=0)
        for s in (-1,1):
            q.box('black',.70,1.08,*sorted((s*w,s*(w+.006))),.70,.98); q.box('glass',.72,1.06,*sorted((s*(w+.004),s*(w+.010))),.72,.96); q.box('dark',.655,.665,*sorted((s*w,s*(w+.005))),.40,1.02); q.box('steel',.70,.78,*sorted((s*(w+.004),s*(w+.016))),.62,.64)
            q.box('team',.48,1.16,*sorted((s*w,s*(w+.008))),.545,.585)
            q.box('head',1.236,1.246,*sorted((s*.24,s*.34)),.46,.53); q.rod('dark',(1.12,s*w,.96),(1.18,s*.50,.98),.010); q.box('dark',1.16,1.19,*sorted((s*.47,s*.55)),.80,1.0); q.box('dark',.60,.98,*sorted((s*.36,s*.44)),.42,.45)
        q.box('dark',1.21,1.30,-w-.02,w+.02,.26,.40); q.stripes(1.301,1.306,-.38,.38,.29,.37,1,9); [q.box('dark',1.228,1.24,-.20,.20,z,z+.016) for z in np.arange(.45,.60,.032)]
        q.vent(.54,.70,-.26,.26,1.10,5); q.turn('dark',(.86,.18,1.10),(.86,.18,1.2),[(0,0),(.085,0),(.085,.012),(.06,.02),(0,.02)],20); [q.turn('warm',(.98,y,1.10),(.98,y,1.2),[(0,0),(.018,0),(.018,.025),(0,.03)],12) for y in (-.3,-.15,0,.15,.3)]
        q.box('glow',1.06,1.08,-.16,.16,1.083,1.10)
    else:
        lot_wedge(q,'paint',[(.42,.30),(1.16,.26),(1.34,.52),(1.06,.98),(.92,1.08),(.42,1.08)],-.43,.43); lot_wedge(q,'paint',[(1.10,.22),(1.42,.40),(1.36,.54),(1.16,.40)],-.34,.34); n=unit((.46,0,.28)); c=np.array((1.20,0,.75))
        for y in (-.26,0,.26): q.lim('black',c+(0,y-.09,0)+n*.004,c+(0,y+.09,0)+n*.004,.045,.012,side=(-n[2],0,n[0]),cut=0); q.lim('glass',c+(0,y-.075,0)+n*.014,c+(0,y+.075,0)+n*.014,.028,.004,side=(-n[2],0,n[0]),cut=0)
        for s in (-1,1):
            q.box('black',.70,.94,*sorted((s*.43,s*.436)),.80,.88); q.box('team',.46,1.12,*sorted((s*.43,s*.438)),.60,.64); q.box('head',1.27,1.30,*sorted((s*.28,s*.36)),.545,.59)
            for x in (.50,.64,.90,1.04): q.box('bed',x-.05,x+.05,*sorted((s*.43,s*.455)),.36,.56)
        q.vent(.50,.70,-.28,.28,1.08,5); q.turn('dark',(.84,0,1.08),(.84,0,1.2),[(0,0),(.12,0),(.12,.03),(.09,.045),(0,.045)],24); q.box('glow',1.0,1.02,-.14,.14,1.02,1.055)
    for s in (-1,1):   # what hangs under the bed
        q.turn('steel',(.30,s*.31,.32),(-.12,s*.31,.32),[(0,0),(.085,0),(.10,.02),(.10,.40),(.085,.42),(0,.42)],26) if s<0 else q.box('dark',-.14,.28,.22,.40,.22,.42)
        q.rod('dark',(.40,s*.30,.40),(.40,s*.30,1.26),.030,14); q.turn('steel',(.40,s*.30,.62),(.40,s*.30,1.1),[(.040,0),(.040,.42)],14)
        for x in (-.52,-1.0): q.lim('dark',(x-.20,s*.36,.47),(x+.20,s*.36,.47),.09,.010,cut=0)
        q.box('red',-1.292,-1.285,*sorted((s*.26,s*.36)),.40,.46)
    # the bed
    q.box('bed',-1.28,.36,-.43,.43,.50,.56); q.stripes(-1.292,-1.284,-.42,.42,.49,.56,1,10)
    if look=='a':
        for s in (-1,1):
            for z in (.62,.74,.86): q.box('bed',-1.28,.36,*sorted((s*.415,s*.435)),z,z+.075)
            for x in np.linspace(-1.26,.34,6): q.box('dark',x-.02,x+.02,*sorted((s*.43,s*.455)),.50,.97)
            q.trefoil((.10,s*.462,.76),(-s,0,0),(0,0,1),.155)
        for x in (-1.27,.35):
            for z in (.62,.74,.86): q.box('bed',x-.012,x+.012,-.42,.42,z,z+.075)
        for k,x in enumerate((-.96,-.45,.06)):
            r=.33; q.blk('can',[(.56,x-.215,x+.215,-.36,.36),(.92,x-.215,x+.215,-.36,.36),(1.10,x-.205,x+.205,-.22,.22)],.04)
            for e in (-.17,.17): q.blk('dark',[(.57,x+e-.018,x+e+.018,-.372,.372),(.925,x+e-.018,x+e+.018,-.372,.372),(1.112,x+e-.018,x+e+.018,-.228,.228)],.02)
            for s in (-1,1): q.lim('mark',(x-.11,s*.292,1.018),(x+.11,s*.292,1.018),.085,.010,side=(0,s*-.62,.78),cut=0)
            q.box('grn',x-.05,x+.05,-.03,.03,1.10,1.116); q.box('mark',x-.13,x+.13,-.17,-.07,1.098,1.108); q.box('mark',x-.13,x+.13,.07,.17,1.098,1.108)
    elif look=='b':
        for x in (-1.04,-.10): q.blk('bed',[(.56,x-.09,x+.09,-.38,.38),(.80,x-.07,x+.07,-.34,.34)],.05); q.blk('dark',[(.56,x-.10,x+.10,-.20,.20),(.70,x-.08,x+.08,-.16,.16)],.05)
        a,b=(-1.26,0,.94),(.36,0,.94); q.turn('bomb',a,b,[(0,.02),(.16,.02),(.20,.06),(.27,.24),(.315,.36),(.315,1.12),(.30,1.28),(.24,1.44),(.14,1.555),(0,1.60)],56)
        for z in (.40,.98): q.turn('yel',np.array(a)+(z,0,0),b,[(.315,0),(.322,.004),(.322,.05),(.315,.054)],56)
        q.turn('mark',np.array(a)+(1.16,0,0),b,[(.312,0),(.319,.004),(.312,.09),(.305,.094)],56)
        for k in range(4): an=TAU/8+k*TAU/4; d=np.array((0,math.cos(an),math.sin(an))); q.lim('bomb',np.array((-1.24,0,.94))+d*.24,np.array((-.98,0,.94))+d*.24,.012,.17,side=np.cross(d,(1,0,0)),cut=0)
        for x in (-1.04,-.10):
            q.turn('dark',(x-.02,0,.94),b,[(.317,0),(.328,.003),(.328,.045),(.317,.048)],56); [q.ram((x,s*.41,.56),(x,s*.335,.92),.022) for s in (-1,1)]
        for s in (-1,1): q.trefoil((-.52,s*.233,1.163),(-s,0,0),(0,-s*.68,.73),.135); q.box('steel',-1.26,.34,*sorted((s*.40,s*.42)),.56,.61)
        q.box('dark',-.66,-.40,-.08,.08,1.245,1.29); [q.box('grn',x-.02,x+.02,-.05,.05,1.29,1.30) for x in (-.60,-.53,-.46)]; q.hose((-.40,.04,1.28),(-.1,.1,1.42),(.40,.18,1.12),r=.014); q.hose((-.40,-.04,1.28),(-.1,-.1,1.40),(.40,-.18,1.12),r=.014)
    else:
        lot_wedge(q,'paint',[(-1.30,.50),(.36,.50),(.36,1.02),(.24,1.14),(-1.18,1.14),(-1.30,1.02)],-.44,.44)
        for s in (-1,1):
            for k in range(5): x=-1.16+k*.33; q.lim('bed',(x-.14,s*.452,.78),(x+.14,s*.452,.78),.17,.014,side=(0,0,1),cut=.12)
            q.trefoil((-.50,s*.470,.80),(-s,0,0),(0,0,1),.135)
        for x in (-.92,-.47,-.02):
            q.turn('dark',(x,0,1.14),(x,0,2),[(0,0),(.19,0),(.19,.03),(.165,.045),(.15,.02),(0,.02)],36); q.turn('can',(x,0,1.15),(x,0,2),[(0,0),(.135,0),(.135,.05),(.10,.09),(0,.10)],36); q.turn('grn',(x,0,1.15),(x,0,2),[(.158,.012),(.158,.030),(.140,.030),(.140,.012)],36)
        q.stripes(-1.20,.26,-.42,-.38,1.138,1.146,0,18); q.stripes(-1.20,.26,.38,.42,1.138,1.146,0,18)
    return q
def lot_wedge(s,m,P,y0,y1):
    V=[(x,y,z) for y in (y0,y1) for x,z in P]; n=len(P); s.add(m,V,[t for i in range(n) for a,b,c,d in [(i,(i+1)%n,n+(i+1)%n,n+i)] for t in ((a,b,c),(a,c,d))]+[(0,i+1,i) for i in range(1,n-1)]+[(n,n+i,n+i+1) for i in range(1,n-1)])
def shot(name,out,quick):
    look,view=name.split('-'); K.clean(); q=truck(look)
    if look=='b': q.V.setdefault('x',[]); del q.V['x']
    hero=view=='hero'; T.LEAN=math.radians(27 if hero else 89.99); T.SL,T.CL=math.sin(T.LEAN),math.cos(T.LEAN)
    q.flush(math.radians(-142) if hero else 0.); T.light(False)
    g=K.mesh('ground',[[-60,-60,0],[60,-60,0],[60,60,0],[-60,60,0]],[[0,1,2,3]],skin('ground','#77777a',.95,tone=.2),soft=False); g.is_shadow_catcher=True
    w,h,wide,at=(900,660,3.0,(.02,.56)) if hero else (512,512,3.0,(0,0)); k=1
    T.snap(w//k,h//k,wide,at,8 if quick else 14,1,.5).save(f'{out}/{name}.png'); print(name,flush=True)
if __name__=='__main__':
    for n in sys.argv[2:]:
        if n!='quick': shot(n,sys.argv[1],'quick' in sys.argv)

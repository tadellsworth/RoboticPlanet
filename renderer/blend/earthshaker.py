"""The Earthshaker (the owner's look C, the Hammer, Dec 31 2026): a colony's own war machine built round a Harrow's core, its Core Works, and the core
itself. Stevedore's kit (stevedore.py). x is ahead, z up, one unit a tile. titan(): the machine, `gait(k, s)` how far foot k (0 behind, 1 a fist) on side s
is ahead and lifted, `slam` 0 to 1 how far the fists are raised for the slam, 2 when they have struck; works(): its yard; core(): the core on the ground.
The game's pictures: earthshaker_game.py."""
import math
import numpy as np
import stevedore as W
T, K, unit, TAU = W.T, W.K, W.unit, W.TAU
skin, lamp = T.skin, T.lamp
VI = '#8426ff'


class Lot(W.Bot):
    def __init__(s,paint,paint2,seed='e'):
        super().__init__(seed); d=('#5b5346',.3)
        s.m.update(paint=skin('paint',paint,.5,.25,dust=d,edge=1.,tone=.3,streak=.8,seams=(.46,.34),grain=1.6),paint2=skin('paint2',paint2,.55,.3,dust=d,edge=1.,tone=.3,streak=.8,grain=1.6),bone=skin('bone','#8d8a80',.42,.6,dust=d,edge=.8,streak=.6),
                   core=lamp('core',VI,8),eye=lamp('eye','#8a4bff',6),vein=lamp('vein',VI,3.2),shard=skin('shard','#160a26',.18,.4,edge=.6))
    def wedge(s,m,P,y0,y1):
        y0,y1=sorted((y0,y1)); V=[(x,y,z) for y in (y0,y1) for x,z in P]; n=len(P)
        s.add(m,V,[t for i in range(n) for a,b,c,d in [(i,(i+1)%n,n+(i+1)%n,n+i)] for t in ((a,b,c),(a,c,d))]+[(0,i+1,i) for i in range(1,n-1)]+[(n,n+i,n+i+1) for i in range(1,n-1)])
    def blk(s,m,rows,cut=.12): s.add(m,*W.K_hull([r if len(r)==4 else (*r[:3],0,*r[3:]) for r in rows],cut))
    def chain(s,m,P,w,d,side=(1,0,0),taper=1.,cut=.2):
        n=len(P)-1
        for i in range(n):
            f0,f1=1+(taper-1)*i/n,1+(taper-1)*(i+1)/n; s.lim(m,P[i],P[i+1],w*f0,d*f0,w*f1,d*f1,side=side,cut=cut,over=.012)
    def heart(s,c,r,long=1.35):
        """The Harrow's core: a knot of dark crystal, burning violet through its cracks."""
        c=np.asarray(c,float); R=np.random.default_rng(7); s.V.setdefault('core',[]); k=np.arange(40)
        s.ball('core',c,r*.74,26)
        for i in range(38):
            z=1-2*(i+.5)/38; a=i*2.39996; d=np.array([math.sqrt(1-z*z)*math.cos(a)*long,math.sqrt(1-z*z)*math.sin(a),z]); u=unit(d); L=r*R.uniform(1.0,1.42); t=unit(np.cross(u,[.3,.5,.8]))
            s.lim('shard',c+d*r*.62,c+d*L,r*.235,r*.20,r*.05,r*.05,side=t,cut=.3)
    def shell(s,m,x0,x1,w,h,z,a0,a1,th=.05,flare=.06,n=16,side=1):
        """A curved plate over the back: from angle a0 to a1 (0 at the top), higher at its rear edge so that the next slides under."""
        A=np.radians(np.linspace(a0,a1,n)); V=[]
        for e in (0,th):
            for x,f in ((x0,1+flare),(x1,1.)):
                for a in A: V.append((x+(.10*(a/1.5)**2 if x==x1 else .06*(a/1.5)**2),side*math.sin(a)**.85*(w*f-e),z+max(0,math.cos(a))**.8*(h*f-e)))
        g=lambda e,r,i:e*2*n+r*n+i; F=[]
        for i in range(n-1):
            for a,b,c,d in ((g(0,0,i),g(0,1,i),g(0,1,i+1),g(0,0,i+1)),(g(1,0,i),g(1,0,i+1),g(1,1,i+1),g(1,1,i)),(g(0,0,i),g(0,0,i+1),g(1,0,i+1),g(1,0,i)),(g(0,1,i),g(1,1,i),g(1,1,i+1),g(0,1,i+1))): F+=[(a,b,c),(a,c,d)]
        for i in (0,n-1): a,b,c,d=g(0,0,i),g(1,0,i),g(1,1,i),g(0,1,i); F+=[(a,b,c),(a,c,d)]
        F=np.array(F); s.add(m,V,F if side>0 else F[:,::-1])
    def leg(s,hip,knee,foot,w,sd,col='paint',claws=3,big=1.):
        hip,knee,foot=(np.asarray(v,float) for v in (hip,knee,foot)); ank=foot+(0,0,.20*big); out=unit((foot-hip)*(1,1,0)); ax=unit(np.cross(out,(0,0,1)))
        s.drum('dark',hip,ax,w*1.35,w*1.25,m2='steel'); s.lim('hull',hip,knee,w*.82,w*.86,w*.74,w*.78,side=ax); s.lim(col,hip+(knee-hip)*.16+(0,0,w*.32),hip+(knee-hip)*.88+(0,0,w*.32),w*1.10,w*.74,w*.95,w*.66,side=ax,cut=.2)
        s.drum('hull',knee,ax,w*1.10,w*1.14,m2='team'); t=ank-knee; s.lim('hull',knee,ank,w*.70,w*.78,w*.60,w*.62,side=ax)
        s.lim(col,knee+t*.12+out*w*.5,knee+t*.96+out*w*.36,w*1.02,w*.52,w*1.22,w*.66,side=ax,cut=.2); s.lim('team',knee+t*.30+out*w*1.02,knee+t*.42+out*w*1.02,w*.74,w*.10,side=ax,cut=0)
        for e in (-1,1): W.rivets(s,[(knee+t*k+out*w*1.04+ax*e*w*.86,out) for k in (.2,.55,.8)],r=.012); s.ram(hip+(knee-hip)*.30-(0,0,w*.95)+ax*e*w*.5,knee+t*.42-out*w*.8+ax*e*w*.5,.032*big)
        s.hose(hip+ax*w*1.2+(0,0,w*.5),(hip+knee)/2+ax*w*1.5+(0,0,w*1.5),knee+ax*w*1.3,r=.02*big); s.hose(hip-ax*w*1.2+(0,0,w*.5),(hip+knee)/2-ax*w*1.5+(0,0,w*1.5),knee-ax*w*1.3,r=.02*big)
        for f in (.62,.80): s.lim('paint2',knee+t*f+out*w*.98,knee+t*(f+.13)+out*w*1.02,w*1.08,w*.12,side=ax,cut=.1)
        s.lathe('dark',foot[0],foot[1],[(0,0),(w*1.7,0),(w*1.75,.03),(w*1.55,.10*big),(w*.9,.17*big),(0,.20*big)],10)
        for k in range(claws):
            a=math.atan2(out[1],out[0])+(k-(claws-1)/2)*.75; d=np.array((math.cos(a),math.sin(a),0)); p=foot+(0,0,.10*big); s.lim('steel',p+d*w*1.1,p+d*w*2.5-(0,0,.07*big),w*.36,.06*big,w*.12,.018,side=(-d[1],d[0],0),cut=.2)
def fist(q, s, f):
    """A hammer fist, f from where it stands at rest."""
    x, y, z = f; Y = lambda a, b: sorted((s * a + y, s * b + y))
    q.blk('dark', [(z, 1.16 + x, 1.98 + x, *Y(1.10, 1.84)), (z + .36, 1.12 + x, 1.96 + x, *Y(1.08, 1.86)), (z + .52, 1.22 + x, 1.84 + x, *Y(1.16, 1.78))], .16)
    for k in range(3): c = s * (1.23 + k * .24) + y; q.blk('steel', [(z + .02, 1.94 + x, 2.10 + x, c - .10, c + .10), (z + .34, 1.94 + x, 2.12 + x, c - .10, c + .10), (z + .44, 1.86 + x, 2.02 + x, c - .09, c + .09)], .2)
    q.stripes(1.24 + x, 1.80 + x, *Y(1.845, 1.862), z + .14, z + .24, 0, 7)


def titan(gait=lambda k, s: (0., 0.), slam=0.):
    """Huge shoulders and hammer fists; it walks on its knuckles, the core a reactor in its back."""
    q=Lot('#5c6670','#343b42')
    for s in (-1,1):
        dx,dz=gait(0,s); q.leg((-1.05,s*.50,.92),(-1.12+dx*.4,s*.98,.92+dz*.5),(-1.42+dx,s*1.12,dz),.175,s,claws=3,big=1.15)
        dx,dz=gait(1,s); u=min(slam,1.) if slam<=1 else 0.; hit=slam>1
        fi=np.array((1.50+dx-.62*u+(.22 if hit else 0),s*(1.46-.72*u-(.50 if hit else 0)),.34+dz+2.0*u)); f=fi-(1.50,s*1.46,.34)
        sh,el=np.array((.62,s*.98,1.62)),np.array((.92+dx*.5-.10*u+(.12 if hit else 0),s*(1.52+.10*u-(.12 if hit else 0)),1.22+dz*.6+.95*u)); ax=unit(np.cross(fi-el,(0,s,.3)))
        q.ball('dark',sh,.34,26); q.blk('paint',[(1.42,.22,1.02,*sorted((s*.66,s*1.36))),(1.78,.26,.98,*sorted((s*.68,s*1.36))),(2.02,.36,.86,*sorted((s*.74,s*1.20)))],.2); q.blk('team',[(1.62,.38,.86,*sorted((s*1.36,s*1.385))),(1.72,.38,.86,*sorted((s*1.36,s*1.385)))],0)
        q.blk('paint2',[(2.02,.44,.78,*sorted((s*.80,s*1.12))),(2.07,.48,.74,*sorted((s*.84,s*1.08)))]); q.lim('hull',sh,el,.22,.24,.20,.22,side=(1,0,0)); q.drum('hull',el,(0,1,0),.27,.25,m2='team')
        t=fi-el; q.lim('hull',el,fi,.24,.22,side=(0,1,0)); q.lim('paint',el+t*.10+(.05,0,.05),el+t*.80+(.05,0,.05),.27,.30,.36,.36,side=(0,1,0),cut=.24); q.lim('paint2',el+t*.24+(.10,s*.02,.10),el+t*.62+(.10,s*.02,.10),.17,.32,.22,.34,side=(0,1,0),cut=.2)
        for e in (-1,1): q.lim('vein',el+t*.20+(.36,s*.02+e*.20,.24),el+t*.66+(.40,s*.02+e*.25,.27),.011,.02,side=(0,1,0),cut=0); q.ram(sh+(-.22,s*.1+e*.08,-.25),el+t*.30+(-.30,e*.09,-.06),.045)
        fist(q,s,f)
        q.path('vein',[(-.10,s*.40,1.74),(.12,s*.56,1.86),(.30,s*.72,1.84)],.030,10)
    # torso
    q.wedge('hull',[(-1.35,.78),(-.6,.62),(.75,.86),(1.10,1.16),(1.00,1.60),(-1.20,1.16)],-.50,.50); q.wedge('paint',[(-1.45,.95),(-1.25,1.22),(-.62,1.40),(-.62,1.10),(-1.30,.86)],-.58,.58)
    q.wedge('paint',[(.10,1.28),(1.12,1.18),(1.22,1.40),(1.02,1.82),(.42,1.96),(.10,1.90)],-.70,.70); q.wedge('paint2',[(.52,1.94),(.98,1.80),(.98,1.86),(.58,2.00)],-.42,.42); q.vent(-1.16,-.80,-.36,.36,1.37,7)
    for k in range(3): q.wedge('paint2' if k%2 else 'paint',[(.98-k*.30,1.86+k*.05),(1.20-k*.30,1.70+k*.06),(1.26-k*.30,1.76+k*.06),(1.00-k*.30,1.95+k*.05),(.66-k*.30,2.00+k*.04),(.66-k*.30,1.94+k*.04)],-.60+k*.05,.60-k*.05)
    q.lim('team',(.98,-.30,1.975),(.98,.30,1.975),.05,.02,side=(1,0,-.3),cut=0)
    q.wedge('paint2',[(1.05,1.10),(1.56,1.02),(1.74,1.14),(1.62,1.42),(1.10,1.60)],-.30,.30); q.wedge('paint',[(1.20,1.52),(1.58,1.40),(1.76,1.38),(1.70,1.48),(1.30,1.66)],-.36,.36); q.box('black',1.60,1.70,-.24,.24,1.26,1.36); q.lim('eye',(1.705,-.18,1.31),(1.705,.18,1.31),.017,.010,side=(0,0,1),cut=0)
    for s in (-1,1): q.lim('bone',(1.52,s*.30,1.10),(1.96,s*.24,1.00),.07,.07,.015,.015); q.lim('bone',(.30,s*1.10,2.00),(.02,s*1.28,2.38),.09,.09,.015,.015); q.lim('bone',(.66,s*1.16,2.00),(.50,s*1.40,2.32),.08,.08,.013,.013); q.blk('hull',[(1.10,-.62,.12,*sorted((s*.48,s*.66))),(1.44,-.56,.12,*sorted((s*.48,s*.66)))])
    # the reactor
    q.lathe('dark',-.24,0,[(0,1.2),(.62,1.2),(.62,1.56),(.52,1.66),(.44,1.60),(.44,1.45),(0,1.45)],40); q.lathe('steel',-.24,0,[(.625,1.40),(.65,1.41),(.65,1.47),(.625,1.48)],40); q.heart((-.24,0,1.66),.36,1.1)
    for k in range(6): a=k*TAU/6+TAU/12; d=np.array((math.cos(a),math.sin(a),0)); c=np.array((-.24,0,0)); q.chain('hull',[c+d*.60+(0,0,1.48),c+d*.62+(0,0,1.86),c+d*.46+(0,0,2.06),c+d*.30+(0,0,2.10)],.075,.06,side=(-d[1],d[0],0),taper=.6)
    for s in (-1,1): q.turn('dark',(-.95,s*.46,1.24),(-1.40,s*.52,1.86),[(.10,0),(.10,.46),(.125,.47),(.125,.56),(.09,.56),(.09,.4)],18); q.box('red',-1.46,-1.445,*sorted((s*.40,s*.50)),.96,1.02)
    return q


def core(cradle=False):
    """The Harrow's core where it lies: the crystal knot in a claw of broken plates."""
    q = Lot('#454b52', '#2c3136'); q.heart((0, 0, .30), .34, 1.1); R = np.random.default_rng(3)
    for k in range(7):
        a = k * TAU / 7 + R.uniform(-.2, .2); d = np.array((math.cos(a), math.sin(a), 0)); q.lim('shard', d * .30 + (0, 0, .05), d * R.uniform(.50, .66) + (0, 0, R.uniform(.02, .16)), .12, .07, .03, .02, side=(-d[1], d[0], 0), cut=.3)
    for k in range(5): a = k * TAU / 5 + .4; d = np.array((math.cos(a), math.sin(a), 0)); q.lim('vein', d * .26 + (0, 0, .03), d * .62 + (0, 0, .012), .012, .006, side=(-d[1], d[0], 0), cut=0)
    return q


def works(lit=False):
    """The Core Works, two tiles square: an open yard with a round cradle in the middle, four crane arms over it, a hall along the back."""
    q = Lot('#5c6670', '#343b42'); m = q.m; m['pad'] = skin('pad', '#5d5f5e', .85, .05, dust=('#6b5b45', .4), seams=(.32, .32), edge=.3); m['floor'] = skin('floor', '#25282b', .7, .4, seams=(.2, .2), edge=.4)
    q.blk('pad', [(0, -.98, .98, .98), (.05, -.96, .96, .96)], .10); q.box('floor', -.86, .86, -.86, .60, .05, .058)
    q.stripes(-.80, .80, -.90, -.86, .05, .062, 0, 20)
    for s in (-1, 1): q.stripes(*sorted((s * .86, s * .90)), -.80, .50, .05, .062, 1, 16)
    # the cradle
    q.lathe('dark', 0, -.14, [(0, .05), (.50, .05), (.50, .12), (.44, .16), (.36, .14), (.34, .08), (0, .08)], 40); q.lathe('steel', 0, -.14, [(.505, .06), (.53, .07), (.53, .11), (.505, .12)], 40)
    for k in range(6):
        a = k * TAU / 6 + TAU / 12; d = np.array((math.cos(a), math.sin(a), 0)); c = np.array((0, -.14, 0)); q.chain('hull', [c + d * .46 + (0, 0, .12), c + d * .47 + (0, 0, .34), c + d * .36 + (0, 0, .46)], .055, .05, side=(-d[1], d[0], 0), taper=.6)
    if lit: q.heart((0, -.14, .36), .23, 1.05); [q.lim('vein', (.36 * math.cos(a), -.14 + .36 * math.sin(a), .165), (.43 * math.cos(a), -.14 + .43 * math.sin(a), .165), .03, .01, cut=0) for a in np.arange(0, TAU, TAU / 12)]
    else: q.lathe('black', 0, -.14, [(0, .085), (.33, .085), (0, .086)], 30)
    # the hall along the back, its roof stepped
    q.blk('paint', [(.05, -.88, .88, .62, .94), (.62, -.88, .88, .62, .94), (.70, -.82, .82, .66, .90)], .05); q.blk('paint2', [(.05, -.50, .50, .56, .96), (.84, -.50, .50, .56, .96), (.94, -.42, .42, .62, .92)], .06)
    q.box('team', -.86, -.54, .612, .62, .44, .52); q.box('team', .54, .86, .612, .62, .44, .52); q.box('dark', -.30, .30, .552, .562, .08, .58); [q.box('steel', -.29, .29, .546, .553, z, z + .012) for z in np.arange(.14, .56, .08)]; q.box('warm', -.34, .34, .54, .56, .62, .645)
    q.vent(-.80, -.58, .70, .88, .70, 5); q.vent(.58, .80, .70, .88, .70, 5)
    for x in (-.22, .22): q.lathe('dark', x, .78, [(0, .94), (.085, .94), (.085, 1.12), (.10, 1.13), (.10, 1.17), (.07, 1.17), (.07, 1.10), (0, 1.10)], 18)
    q.box('red', -.03, .03, .60, .62, .87, .90)
    # four crane arms
    for sx in (-1, 1):
        for y, r in ((-.68, 1), (.36, -1)):
            b = np.array((sx * .72, y, .05)); q.lathe('dark', b[0], b[1], [(0, .05), (.12, .05), (.12, .12), (.08, .16), (0, .16)], 16); e = b + (sx * .02, 0, .58); h = np.array((sx * .34, -.14 + (y + .14) * .42, .72)); q.lim('paint', b + (0, 0, .08), e, .06, .07, .05, .055); q.drum('hull', e, (0, 1, 0), .07, .07, m2='team'); q.lim('hull', e, h, .045, .05, .035, .035); q.ram(b + (-sx * .07, 0, .22), e + (h - e) * .45 - (0, 0, .03), .016); q.rod('steel', h, h - (0, 0, .14), .014, 8); q.ball('dark', h, .045, 12)
            for w in (-1, 1): q.lim('steel', h - (0, 0, .14), h + (0, w * .05, -.22), .012, .012, .006, .006)
    # what it is made of, stacked
    q.sheets(-.84, -.60, -.42, -.14, .06, 5, .014, .006); q.sheets(.60, .84, -.42, -.14, .06, 4, .014, .006)
    for x, y in ((-.78, .06), (-.66, .09), (.78, .06), (.66, .10)): q.box('haz', x - .05, x + .05, y - .05, y + .05, .058, .15); q.box('dark', x - .052, x + .052, y - .012, y + .012, .058, .152)
    return q

"""Plants for the jungle island (samples)."""
import sys, os
T=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,T); os.chdir(T)
import numpy as np
from plants_real_earth import *
EM=['#0c2f1c','#114026','#16522e','#1f6636','#2f7c3e','#4a9448']
def giant(q):
    rng,H=np.random.default_rng(101),Heap()
    tree(H,rng,(0,0),(104,94),(66,140),1700,13,74,per=26,tight=(0.87,0.80),dome=(1.9,1.8),shell=0.5,spray=7.6,lumps=0.09,uneven=0.10,out=(1.1,0.4),bark='#3a3226',trunk=5,shine=0.05,thru=(0.25,0.55,0.18),bare=0.0,
      colour=turning(EM,7,0.46,slow=0.12,bough=0.09,limb=0.09,brown=0.0))
    return photo(H,'jungle',at=(116,130),tau=(0.12,0.24,0.08),op=0.55,contact=0.22,soft=1.8,expo=1.12,clarity=0.7,**q)
def ohia(q):
    rng,H=np.random.default_rng(118),Heap()
    base=turning(['#17341f','#1f4527','#2b5830','#3b6b3a','#55804a'],9,0.42,slow=0.1,bough=0.07,brown=0.0)
    red=np.array([lin(c) for c in ('#8e1418','#b21d1c','#cc2f22','#a01a26')])
    def col(r,p,t,b,l,rr):
        c=base(r,p,t,b,l,rr); tw=np.random.default_rng(4).uniform(size=t.max()+1)<0.15
        on=tw[t]&(rr<0.62); c[on]=red[r.integers(0,4,on.sum())]*r.uniform(0.7,1.25,(on.sum(),1)); return c
    tree(H,rng,(0,0),(82,74),(50,112),1000,10,52,per=25,tight=(0.84,0.78),dome=(1.6,1.6),shell=0.5,spray=7.0,lumps=0.11,uneven=0.1,leaf=(3.0,2.2),bark='#6a5f52',trunk=3.4,shine=0.04,thru=(0.35,0.45,0.15),bare=0.0,colour=col)
    return photo(H,'jungle',at=(116,130),tau=(0.18,0.22,0.08),op=0.5,contact=0.2,soft=1.6,expo=1.12,clarity=0.7,**q)
def treefern(q):
    rng,H=np.random.default_rng(130),Heap()
    for (x,y,h,S,n) in ((-14,12,52,1.0,19),(50,-46,26,0.60,15)):
        wood(H,bend((x,y,0),(x+4,y+2,h),0,8,0.03,rng),np.linspace(5*S,4*S,8),lin('#3b2618'),9,0.2)
        for k in range(n):
            ring=k/n; yaw=k*2.399963+rng.normal()*0.16
            frond(H,rng,(x+4+np.cos(yaw)*2,y+2+np.sin(yaw)*2,h+3*ring),yaw,(98-30*ring)*S*rng.uniform(0.86,1.06),np.radians(30+36*ring),np.radians(rng.uniform(-52,-30)+22*ring),int(34*S**0.4),24*S,5.0*S**0.6,
              ['#0f3a20','#17512b','#226a36','#358244','#57a050'],0.34+0.36*ring+rng.normal()*0.07,rng.normal()*0.22,rng.normal()*0.2,0.02,'#5d4426',dead=0.0,thru=(0.35,0.7,0.2),shine=0.05,each=0.06)
        for k in range(3):
            c,_=cane((x+4,y+2,h+3),rng.uniform(0,6.28),16*S,np.radians(80),np.radians(-120),10); wood(H,c,np.linspace(1.8,2.4,10)*S,lin('#6b4a24'),6)
    return photo(H,'jungle',at=(118,128),tau=(0.14,0.30,0.08),op=0.5,contact=0.2,soft=1.6,expo=1.15,clarity=0.35,**q)
def palmtree(H,rng,x,y,tip,h,S,n=20,dry=2):
    p=np.array([[x+tip[0]*t**1.7,y+tip[1]*t**1.7,h*t] for t in np.linspace(0,1,16)]); ringc=np.where(np.arange(16)%2,0.8,1.05)[:,None]*lin('#8a7a62')
    wood(H,p,np.linspace(4.2,2.5,16)*S,ringc,9,0.05); o=p[-1]
    for k in range(n+dry):
        old=k<dry; r=0 if old else (k-dry)/n; yaw=k*2.399963+rng.normal()*0.2; L=S*(88-24*r)*rng.uniform(0.88,1.06)
        frond(H,rng,o+[np.cos(yaw)*2,np.sin(yaw)*2,1+2*r],yaw,L,np.radians((-8 if old else 14+48*r)+rng.normal()*5),np.radians(rng.uniform(-72,-48)+34*r),int(36*S**0.3),21*S,2.7*S**0.6,
          ['#6d5228','#8c6c36','#a07f45'] if old else ['#1c4a22','#2a6129','#3f7a33','#609241','#86aa55'],0.32+0.3*r+rng.normal()*0.08,rng.normal()*0.35,rng.normal()*0.6,0.04,'#8a8a44',dead=0.03,thru=(0.4,0.62,0.18),shine=0.10,shape=0.55,slack=0.7,each=0.07)
    for k in range(7):
        a=rng.uniform(0,6.28); c=o+[np.cos(a)*5*S,np.sin(a)*5*S,-3*S]; t=np.linspace(-1,1,8); wood(H,c+np.outer(t,[0.3,0.3,3.4*S]),3.4*S*np.sqrt(np.maximum(1-t*t,0.02)),lin(rng.choice(['#5a4a22','#6b6a2a','#4c3a1e'])),9)
def palm(q):
    rng,H=np.random.default_rng(141),Heap(); palmtree(H,rng,14,-34,(-26,30),92,0.98)
    return photo(H,'tropical',at=(118,150),tau=(0.18,0.30,0.08),op=0.5,contact=0.15,soft=1.2,expo=1.1,clarity=0.3,**q)
def palms(q):
    rng,H=np.random.default_rng(146),Heap(); palmtree(H,rng,6,-30,(-34,22),84,0.80); palmtree(H,rng,12,-34,(32,-8),66,0.68,18); palmtree(H,rng,14,-24,(26,46),50,0.52,16)
    return photo(H,'tropical',at=(116,150),tau=(0.18,0.30,0.08),op=0.5,contact=0.15,soft=1.2,expo=1.1,clarity=0.3,**q)
def bamboo(q):
    rng,H=np.random.default_rng(155),Heap()
    col=turning(['#2c5a26','#3f7430','#588d3a','#76a448','#98b858'],3,0.5,slow=0.12,bough=0.10,brown=0.01,dead='#a58c50')
    for (x,y,R,h,n) in ((-22,12,64,120,58),(34,-14,52,98,42),(-6,-40,40,74,26)):
        fountain(H,rng,(x,y),R,h,n,col,leaf=(7.4,1.5),dense=0.62,bark='#8a9a44',thru=(0.45,0.7,0.2))
    return photo(H,'jungle',at=(118,132),tau=(0.2,0.34,0.1),op=0.5,contact=0.2,soft=1.5,expo=1.08,clarity=0.7,**q)
def bigleaf(q):
    """Taro and wild ginger: great heart leaves in a drift, with red torches among them."""
    rng,H=np.random.default_rng(163),Heap(); cols=['#0e3d22','#165430','#226c3a','#378547','#5da052']
    pts=[(rng.normal()*36,rng.normal()*30) for _ in range(15)]
    for i,(x,y) in enumerate(pts):
        for k in range(7):
            yaw=k*2.4+rng.normal()*0.3; L=rng.uniform(13,24); hh=rng.uniform(12,30)
            c,_=cane((x,y,0),yaw,L+hh*0.5,np.radians(72),np.radians(4),8); wood(H,c,np.linspace(0.9,0.5,8),lin('#5c7a3a'),5)
            P=c[-1:]; d=nrm(np.array([[np.cos(yaw),np.sin(yaw),-0.45]])); l=rng.uniform(17,27)
            for s in (-1,1):   # two lobes, a rib between them
                e=np.array([[-np.sin(yaw),np.cos(yaw),0]])*s
                leaves(H,P-d*l*0.32+e*l*0.10,nrm(d+e*0.16),nrm(UP[None]+d*0.35-e*0.22),l,l*0.60,ramp(rng,cols,np.array([rng.uniform(0.2,0.9)])),thru=np.array((0.3,0.65,0.2)),shine=0.12,fold=0.12,curl=0.2,rng=rng)
    for k in range(8):
        x,y=pts[k]; h=rng.uniform(30,42); m=26; a=rng.uniform(0,6.28,m); z=rng.uniform(0,1,m)
        D=np.stack([np.cos(a)*(1-0.6*z),np.sin(a)*(1-0.6*z),0.5+z],-1); leaves(H,np.array([x+6,y+6,h])+D*0.5,nrm(D),nrm(UP*0.4+D),6.0-2.5*z,2.6,np.tile(lin('#b3231d'),(m,1))*rng.uniform(0.6,1.3,(m,1)),thru=np.array((0.5,0.15,0.1)),rng=rng)
    return photo(H,'jungle',at=(120,130),tau=(0.12,0.28,0.08),op=0.5,contact=0.25,soft=1.4,expo=1.12,clarity=0.4,**q)
A=dict(giant=giant,ohia=ohia,treefern=treefern,palm=palm,palms=palms,bamboo=bamboo,bigleaf=bigleaf)
if __name__=='__main__':
    qk='quick' in sys.argv
    for n in [a for a in sys.argv[1:] if a!='quick']: A[n](dict(out=os.path.join(os.environ.get('OUT','/tmp/emerald'),n+'.png'),quick=qk))

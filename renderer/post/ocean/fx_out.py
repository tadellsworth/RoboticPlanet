# outside: bubbles from the locks; torrents from the cracks; the slow last air from a drowned dome
def stream(P,p,dirn,n,seed,l1=70,up=170,w0=2.5,w1=20,rmax=6.2,foam=True):
    rs=np.random.RandomState(seed); S=2; o=Image.new('RGBA',(W*S,H*S),(0,0,0,0)); d=ImageDraw.Draw(o); f=Image.new('L',(W,H)); fd=ImageDraw.Draw(f)
    p=np.array(p,'float32'); u=np.array(dirn,'float32'); u=u/max(1e-3,np.hypot(*u)); c=p+u*l1; e=c+u*26+np.array([rs.randn()*8,-up])
    q=lambda t:(1-t)**2*p+2*t*(1-t)*c+t*t*e
    if foam:
        for i in range(220):
            t=.42*rs.rand()**1.5; x=q(t)+rs.randn(2)*(2+16*t); s=1.4+6*t*rs.rand()+1.5*rs.rand(); fd.ellipse((x[0]-s,x[1]-s,x[0]+s,x[1]+s),fill=int(190*(1-t*2)))
    for i in range(n):
        t=rs.rand()**.85; x=(q(t)+rs.randn(2)*(w0+(w1-w0)*t))*S; r=(1.0+(rmax-1)*(t**.6)*rs.rand()**1.5)*S; al=int(235*(1-.62*t))
        d.ellipse((x[0]-r,x[1]-r,x[0]+r,x[1]+r),fill=(150,220,235,al//5),outline=(214,246,252,al),width=2 if r<8 else 3); d.ellipse((x[0]-r*.5,x[1]-r*.55,x[0]-r*.05,x[1]-r*.1),fill=(244,255,255,al))
    a=np.asarray(P).astype('float32')/255; fm=np.asarray(f.filter(ImageFilter.GaussianBlur(3))).astype('float32')[...,None]/255; a=a*(1-fm*.75)+fm*.75*np.array([.80,.94,.97]); P=Image.fromarray((a.clip(0,1)*255).astype('uint8')).convert('RGBA')
    o=o.resize((W,H),Image.LANCZOS); sh=Image.new('RGBA',(W,H),(4,16,20,0)); sh.putalpha(o.getchannel('A').filter(ImageFilter.GaussianBlur(5)).point(lambda q:min(80,int(q*.8)))); P.alpha_composite(sh); P.alpha_composite(o); return P.convert('RGB')
gb=[(*mk('gate1'),9,6,26,-60),(*mk('gate0'),12,6,16,-90),(*mk('gate2'),12,6,-16,-90)]
P=bubbles(P,gb,seed=4)
if crack:
    NJ=sum(1 for k in geo if k.startswith('crackf'))
    for i in range(NJ):
        p=np.array(mk(f'crack{i}')); q=np.array(mk(f'crackn{i}')); u=q-p; u=u+np.array([np.sign(p[0]-cx)*14,0]); P=stream(P,p,u,210 if i<3 else 130,50+i,l1=56 if i<3 else 40,up=225 if i<3 else 165,w1=20,rmax=8)
if flood:
    holes={'a':[(-13,13,8),(-9,19,5),(16,-4,8)],'b':[(-15,15,6),(24,0,5)],'c':[(-13,11,6),(14,-3,6),(2,21,5)]}[v]
    for i,(x,z,y) in enumerate(holes): P=stream(P,PX(x,z,y),(0.2*(-1)**i,-1),64,90+i,l1=60,up=230,w0=15,w1=26,rmax=7.5,foam=False)
    P=bubbles(P,[(cx+rs_*60,cy-40,5,20,0,-160) for rs_ in (-2,-1,1,2)],seed=8)
if not flood and not crack: P=bubbles(P,[(*PX(-34,20),5,5,-6,-50),(*PX(34,18),5,5,6,-50)],seed=14)

# inside, under the glass: water coming in (cracked); murk, sparks (flooded)
rs=np.random.RandomState(31)
def draw(fn,bl=.6):
    o=Image.new('RGBA',(W*2,H*2),(0,0,0,0)); fn(ImageDraw.Draw(o)); o=o.filter(ImageFilter.GaussianBlur(bl*2)) if bl else o; o=np.asarray(o.resize((W,H),Image.LANCZOS)).astype('float32')/255; return o[...,:3],o[...,3:4]
def over(im,ca): c,a=ca; return c*a+im*(1-a)
if crack:
    NJ=sum(1 for k in geo if k.startswith('crackf'))
    for i in range(NJ):
        p=np.array(mk(f'crack{i}')); f=np.array(mk(f'crackf{i}')); f=f*.8+p*.2+np.array([0,26])
        def jets(d,k):
            for j in range(26):
                e=f+np.array([rs.randn()*20,rs.randn()*10]); a=int((70 if k else 150)*rs.rand()+40); pts=[]
                for t in np.linspace(0,1,12): q=p+(e-p)*t; pts.append((2*(q[0]),2*(q[1]-26*np.sin(np.pi*t)*(1-t))))
                d.line(pts,fill=(214,242,248,a),width=int(5 if k else 1+rs.rand()*2.5))
        im=over(im,draw(lambda d:jets(d,1),3.0)); im=over(im,draw(lambda d:jets(d,0),.5))
        im=add(im,ell(f[0],f[1]+4,44,22,(190,232,240),.55)+ell(f[0],f[1]-4,80,46,(150,210,225),.20))
        def drops(d):
            for j in range(46):
                a=rs.rand()*7; q=8+34*rs.rand(); x,y=f[0]+np.cos(a)*q*1.3,f[1]+3+np.sin(a)*q*.55-9*rs.rand(); s_=.7+1.5*rs.rand(); d.ellipse((2*x-2*s_,2*y-2*s_,2*x+2*s_,2*y+2*s_),fill=(232,250,253,int(210*rs.rand()+40)))
            for q in (16,27): d.ellipse((2*(f[0]-q*1.3),2*(f[1]+3-q*.6),2*(f[0]+q*1.3),2*(f[1]+3+q*.6)),outline=(210,240,246,120),width=3)
        im=over(im,draw(drops,.3))
if flood:
    # everything inside sunk in the same water as outside, silt hanging in it, the Command Base's own light in the middle
    m=np.clip((1.0-np.sqrt(((xx-cx)/(31.5*12.8))**2+((yy-cy+20)/(29.5*10.73))**2))*9,0,1)[...,None]
    n1=_noise(W,H,150,41)*.6+_noise(W,H,56,42)*.4; hqm=np.exp(-(((xx-cx)/165)**2+((yy-cy+12)/135)**2)**1.6)[...,None]
    lit=.50+.62*hqm; im=im*(1-m)+m*(im*lit*np.array([.82,1,1.04])+np.array([.006,.030,.040]))
    sil=np.clip(n1-.42,0,1)[...,None]*m*(1-.8*hqm); im=im*(1-sil*1.0)+sil*np.array([.13,.185,.17])*1.0
    im=add(im,ell(cx,cy-14,250,205,(50,185,222),.26))
    # one factory still shorting out
    fx_,fy_=PX(18.5,-9.5,5.5)
    def sparks(d):
        for (x0,y0,x1,y1) in [(-34,-8,6,-26),(6,-26,40,2),(-10,14,28,-10),(22,16,46,34)]:
            for w_,c in ((11,(120,200,255,110)),(4,(244,252,255,255))):
                rs2=np.random.RandomState(int(x0+99)); pts=[(2*(fx_+x0+(x1-x0)*t+rs2.randn()*5*(0<t<1)),2*(fy_+y0+(y1-y0)*t+rs2.randn()*6*(0<t<1))) for t in np.linspace(0,1,8)]; d.line(pts,fill=c,width=w_)
        for j in range(60):
            a=rs.rand()*7; q=60*rs.rand()**.7; x,y=fx_+8+np.cos(a)*q,fy_-6+np.sin(a)*q*.8; l=2+7*rs.rand(); d.line((2*x,2*y,2*(x+np.cos(a)*l),2*(y+np.sin(a)*l)),fill=(255,int(170+70*rs.rand()),110,int(120+130*rs.rand())),width=2+int(rs.rand()*2))
    im=over(im,draw(sparks,.35)); im=add(im,ell(fx_+6,fy_-6,78,62,(110,190,255),.50)+ell(fx_+6,fy_-14,14,11,(235,248,255),.45))

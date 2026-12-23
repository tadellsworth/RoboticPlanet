# map.py v render|comp : the game view
import sys,os,json,subprocess,urllib.parse
H=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,H); sys.dont_write_bytecode=True
from sea import *
os.chdir(os.path.dirname(os.path.dirname(H))); O=out('kelp'); W=O+'w/'
v=sys.argv[1]; T=128
# robots: name, x, y (foot), rot (deg, anticlockwise), hidden
BOTS=[('warbot@0-f0',520,470,14,1),('warbot@0-f1',372,558,-12,1),('worker@0-f0',742,588,172,0),('worker@0-f1',640,700,150,0)]
if v=='b': BOTS[1]=('warbot@0-f1',352,520,-12,1); BOTS[2:]=[('worker@0-f0',792,580,172,0),('worker@0-f1',676,706,150,0)]
WLAMP=[(BOTS[2][1]-26,BOTS[2][2]-3,'#ffe6b8',105),(BOTS[3][1]-22,BOTS[3][2]-16,'#ffe6b8',90)]
DARK=.62; PD={'a':(.635,.76),'b':(.93,.7),'c':(.22,.7)}[v]
RED=(92,672,14)
BEAM=[(118,664,420,590,'#eefaf4',420)]
_sp=sprite
def sprite(n): # a day sprite with its lights taken from the night one: at sea they are the only bright, coloured thing on it
    i=_sp(n)
    if not n.startswith('bots/'): return i
    q=np.asarray(_sp('tod/night/'+n).resize(i.size)).astype('float32')/255; d=np.asarray(i).astype('float32')/255; c=q[...,:3]
    e=np.clip((c.max(2)-c.min(2)-.12)*4,0,1)*np.clip(c.max(2)*2-.5,0,1); e=np.asarray(Image.fromarray((e*255).astype('uint8')).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1))).astype('float32')[...,None]/255
    d[...,:3]=d[...,:3]*(1-e)+c*e; return Image.fromarray((d*255).clip(0,255).astype('uint8'),'RGBA')
def render():
    if v=='b':
        for i,w in enumerate(WLAMP): WLAMP[i]=(w[0]+4,w[1]+4,w[2],w[3]*.55)
    if v=='c':
        for i,w in enumerate(WLAMP): WLAMP[i]=(*w[:3],w[3]*.7)
    ex=urllib.parse.urlencode(dict(v=v,view='map',ps={'a':0,'b':.2,'c':.09}[v],clear=json.dumps([[b[1],b[2]] for b in BOTS if not b[4]],separators=(',',':')),hide=json.dumps([[b[1],b[2],PD[i]] for i,b in enumerate(BOTS) if b[4]],separators=(',',':')),cuts=','.join(str(b[2]+14) for b in BOTS),lamps=json.dumps(WLAMP,separators=(',',':')),beams=json.dumps(BEAM,separators=(',',':'))))
    subprocess.run(['nice','-n','10','node','run.js',W,f'kelp:::m{v}:{ex}'],check=True,timeout=118)
def L(n): return Image.open(W+n+'.png').convert('RGBA').resize((1280,900),Image.BOX)
def comp():
    g=sea_ground(1280,900,T,seed=11)
    big=(440,470,520,(230,235,205),.42) if v!='c' else (520,430,480,(208,196,80),1.15)
    lamps=[big,(BOTS[2][1],BOTS[2][2],230,(255,226,170),.95),(BOTS[3][1],BOTS[3][2],210,(255,226,170),.85),(230,640,215,(225,245,240),.62),(118,664,110,(225,245,240),.5),(1150,520,170,(200,235,240),.55),(1215,512,120,(225,245,240),.5)]
    sh=L(f'm{v}.shadow'); k=.62; sh.putalpha(sh.getchannel('A').point(lambda a:int(a*k)).filter(ImageFilter.GaussianBlur(1.6)))
    base=g.copy()
    put(base,sprite('bots/warbot@1-f0'),*RED[:2],.6*T,RED[2]); 
    try: hs=sprite('tod/night/bots/hauler@0-f0')
    except IndexError: hs=sprite('bots/hauler@0-f0')
    hs=sprite('bots/hauler@0-f0'); put(base,hs,1150,520,.6*T,6)
    im=water(base,lamps).convert('RGBA'); im.alpha_composite(sh)
    # the two in the open stand over the grove's shadow again
    top=water(base,lamps); 
    for n,x,y,rt in (('bots/warbot@1-f0',*RED),('bots/hauler@0-f0',1150,520,6)):
        m=Image.new('RGBA',im.size,(0,0,0,0)); put(m,sprite(n),x,y,.6*T,rt,sh=0); im.paste(top,(0,0),m.getchannel('A'))
    MASK,COV={},{}
    def lay(i):
        l=L(f'm{v}.L{i}'); al=np.asarray(l.getchannel('A')).astype('float32')
        for n,x,y,rt,h in BOTS[:i]:
            if h and (n,x,y) in MASK: COV[(n,x,y)]=np.maximum(COV.get((n,x,y),0),al/255)
        if os.path.exists(W+f'm{v}.S{i}.png') and os.path.getmtime(W+f'm{v}.S{i}.png')>=os.path.getmtime(W+f'm{v}.beauty.png')-90: # the few thin fronds, seen through
            q=L(f'm{v}.S{i}'); q.putalpha(q.getchannel('A').point(lambda a:int(a*.7))); l.alpha_composite(q)
        return l
    for i,(n,x,y,rt,hid) in enumerate(BOTS):
        im.alpha_composite(lay(i))
        b=im.convert('RGB'); s=sprite('bots/'+n); put(b,s,x,y,.6*T,rt,sh=.5)
        m=Image.new('RGBA',im.size,(0,0,0,0)); put(m,s,x,y,.6*T,rt,sh=0); m=m.getchannel('A')
        if hid: MASK[(n,x,y)]=np.asarray(m)>128
        lit=water(b,[(x,y,150,(200,225,225) if hid else (255,226,170),DARK if hid else .8)])
        n2=b.convert('RGBA'); n2.paste(lit,(0,0),m); im=n2.convert('RGBA')
        if hid: im=strips(im,[('bots/'+n,x,y,rt,.95)]).convert('RGBA')
    im.alpha_composite(lay(len(BOTS)))
    for q in MASK: print(v,q,'covered by solid fronds: %.0f%%'%(100*COV[q][MASK[q]].mean()))
    # lights: the lanterns' bloom, the lamps themselves
    im=strips(im,[('bots/warbot@1-f0',*RED,1.),('bots/hauler@0-f0',1150,520,6,.8)]+[('bots/'+n,x,y,rt,.8) for n,x,y,rt,h in BOTS if not h])
    gl=Image.open(W+f'm{v}.glow.png').convert('RGB').resize((1280,900),Image.BOX); a=np.asarray(im.convert('RGB')).astype('float32')/255
    if v=='c':
        ad=bloom(gl)
        a=1-(1-a)*(1-ad.clip(0,1))
    im=Image.fromarray((a.clip(0,1)*255).astype('uint8'))
    im=glow(im,[*[(b[1]-dx,b[2]-dy,r_,c_,k_) for b,dx,dy in ((BOTS[2],30,4),(BOTS[3],25,14)) for r_,c_,k_ in ((16,(255,236,190),.9),(60,(255,220,150),.25))],(124,663,15,(240,255,250),.95),(134,661,60,(190,235,235),.30),(1181,517,12,(235,255,250),.8),(1186,516,50,(190,235,235),.25)])
    im=glow(im,[(RED[0]-6,RED[1],46,(255,60,80),.38)])
    # a light cone in the silt from the red warbot's lamp, and motes
    im=beam(im,124,663,-.24,330,.36,(170,215,210),.20); im=beam(im,1181,517,-.1,150,.4,(170,215,210),.16)
    im=motes(im,260,7,[(d[0],d[1],d[2]) for d in lamps]); im=bubbles(im,[(BOTS[2][1],BOTS[2][2]-10,12,6,30,-80),(BOTS[3][1],BOTS[3][2]-10,10,6,30,-70),(470,380,9,10,40,-90),(1120,512,8,5,-50,-40),(92,660,6,5,-40,-40)],seed=4)
    im.save(O+f'kelp-{v}-map.png')
def bloom(gl):
    return ((.24*np.asarray(gl.filter(ImageFilter.GaussianBlur(3))).astype('float32')+.50*np.asarray(gl.filter(ImageFilter.GaussianBlur(14))).astype('float32')+.62*np.asarray(gl.filter(ImageFilter.GaussianBlur(46))).astype('float32'))/255).clip(0,1)
def strips(im,L_): # the robots' own coloured lights, which the water's grade would lose
    a=np.asarray(im.convert('RGB')).astype('float32')/255
    for n,x,y,rt,k in L_:
        m=Image.new('RGBA',im.size,(0,0,0,0)); put(m,sprite('tod/night/'+n),x,y,.6*T,rt,sh=0); q=np.asarray(m).astype('float32')/255; c=q[...,:3]*q[...,3:]; e=(np.clip((c.max(2)-c.min(2)-.25)*3,0,1)*np.clip(c.max(2)*1.8-.5,0,1))[...,None]
        b=Image.fromarray((e*c*255).astype('uint8')); g=np.asarray(b.filter(ImageFilter.GaussianBlur(5))).astype('float32')/255*1.3+np.asarray(b.filter(ImageFilter.GaussianBlur(14))).astype('float32')/255*.9
        cc=c.copy(); w=cc.min(2,keepdims=True); cc=(cc-w*.55)*1.12
        a=a*(1-e*k)+cc.clip(0,1)*e*k; a=1-(1-a)*(1-(g*k).clip(0,1))
    return Image.fromarray((a.clip(0,1)*255).astype('uint8'))
def beam(im,x,y,ang,L_,half,c,k):
    a=np.asarray(im.convert('RGB')).astype('float32')/255; h,w=a.shape[:2]; yy,xx=np.mgrid[0:h,0:w].astype('float32'); dx,dy=xx-x,yy-y; r=np.sqrt(dx*dx+dy*dy)+1e-3; d=np.arctan2(dy,dx)-ang
    f=np.exp(-(d/half)**2*2.2)*np.clip(1-r/L_,0,1)**1.5*np.clip(r/8,0,1); return Image.fromarray(((1-(1-a)*(1-f[...,None]*k*np.array(c,'float32')/255)).clip(0,1)*255).astype('uint8'))
def motes(im,n,seed,near=()):
    r=np.random.RandomState(seed); S=2; o=Image.new('RGBA',(im.width*S,im.height*S),(0,0,0,0)); d=ImageDraw.Draw(o)
    for i in range(n):
        x,y=r.rand()*im.width,r.rand()*im.height; k=.22+sum(max(0,1-((x-a)**2+(y-b)**2)**.5/c)*.7 for a,b,c in near); q=(.5+r.rand()**3*1.5)*S; al=int(min(200,150*k*(.4+.6*r.rand())))
        d.ellipse((x*S-q,y*S-q,x*S+q,y*S+q),fill=(190,225,220,al))
    im=im.convert('RGBA'); im.alpha_composite(o.filter(ImageFilter.GaussianBlur(1)).resize(im.size,Image.LANCZOS)); return im.convert('RGB')
if __name__=='__main__':
    for a in sys.argv[2:]: {'render':render,'comp':comp}[a]()

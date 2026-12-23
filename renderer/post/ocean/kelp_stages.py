import sys,os
sys.argv=[sys.argv[0],sys.argv[1]]+sys.argv[2:]
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'kelp_map.py')).read().split("if __name__")[0])
def srender():
    subprocess.run(['nice','-n','10','node','run.js',W,f'kelp:::s{v}:v={v}&view=stages'],check=True,timeout=118)
def scomp():
    S=(1280,360); g=sea_ground(*S,92,seed=23); X={'a':[128,416,706,1000],'b':[104,372,652,958],'c':[112,405,690,978]}[v]
    col=(232,232,205) if v!='c' else (225,212,150)
    im=water(g,[(x+30,270,190,col,.80) for x in X]+([(X[3]+60,240,240,(225,190,85),.5),(X[2]+30,250,190,(225,190,85),.22)] if v=='c' else [])).convert('RGBA')
    def L2(n): return Image.open(W+n+'.png').convert('RGBA').resize(S,Image.BOX)
    sh=L2(f's{v}.shadow'); sh.putalpha(sh.getchannel('A').point(lambda a:int(a*.6)).filter(ImageFilter.GaussianBlur(1.6))); im.alpha_composite(sh); im.alpha_composite(L2(f's{v}.beauty'))
    a=np.asarray(im.convert('RGB')).astype('float32')/255
    if v=='c':
        gl=Image.open(W+f's{v}.glow.png').convert('RGB').resize(S,Image.BOX); a=1-(1-a)*(1-bloom(gl))
    im=Image.fromarray((a.clip(0,1)*255).astype('uint8')); im=motes(im,120,5,[(x+30,240,190) for x in X]); im=bubbles(im,[(X[3]+80,150,7,8,20,-90),(X[2]+40,210,5,6,20,-70)],seed=3); im.save(O+f'kelp-{v}-stages.png')
for a in sys.argv[2:]: {'render':srender,'comp':scomp}[a]()

# art/biomes/emerald from jungle's: deeper, bluer greens. python3 recolor.py
import os,shutil,subprocess
import numpy as np
from PIL import Image
TMP=os.path.join(os.environ.get('OUT','/tmp/emerald'),'_t.png')
T=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../art/biomes/');J=T+'jungle/';E=T+'emerald/'
os.makedirs(E,exist_ok=True)
G={'land-ground','land-drift','land-crag','land-cliff','land-bits','land-soil','land-float','land-water','ground','rock','cliff','fertile','heal','heal-flowers','water'}
def green(im,rough=1.0,dark=0.80,name=''):
    a=np.asarray(im.convert('RGBA')).astype(np.float32)/255; r,g,b=a[...,0],a[...,1],a[...,2]
    mx=np.maximum(np.maximum(r,g),b); mn=np.minimum(np.minimum(r,g),b); c=mx-mn+1e-5
    gr=np.clip((g-np.maximum(r,b)*0.96)/(c*0.55+0.01),0,1)*np.clip(c/0.10,0,1)   # how much of it is leaf
    l=0.3*r+0.6*g+0.1*b
    # leaf: the same light, in emerald: from near black green to a fresh one
    x=np.clip(l*1.02,0,1)
    st=np.array([[0.0,.015,.06,.03],[.2,.055,.20,.095],[.36,.115,.36,.15],[.52,.23,.53,.24],[.75,.46,.76,.42],[1,.8,.96,.72]])
    e=np.stack([np.interp(x*0.90,st[:,0],st[:,k]) for k in (1,2,3)],-1)
    w=gr[...,None]*0.86
    rgb=a[...,:3]*(1-w)+e*w
    if name in('land-ground','ground'): rgb*=0.94
    out=np.concatenate([np.clip(rgb,0,1),a[...,3:]],-1)
    return Image.fromarray((out*255+.5).astype(np.uint8),'RGBA')
for f in sorted(os.listdir(J)):
    n=f[:-5]
    if n.startswith('plant-'): continue
    if n in G or n.startswith('stump'):
        im=Image.open(J+f); o=green(im,name=n); alpha=im.mode=='RGBA'
        (o if alpha else o.convert('RGB')).save(TMP)
        subprocess.run(['cwebp','-quiet','-q','82','-m','6','-alpha_q','90',TMP,'-o',E+f],check=True)
    else: shutil.copyfile(J+f,E+f)
P=os.environ.get('OUT','/tmp/emerald')+'/'
for k,n in enumerate(['giant','ohia','palm','bamboo','treefern','bigleaf'],1):
    im=Image.open(P+n+'.png').convert('RGBA').resize((256,256),Image.LANCZOS); im.save(TMP)
    subprocess.run(['cwebp','-quiet','-q','78','-m','6','-alpha_q','85',TMP,'-o',E+f'plant-{k}.webp'],check=True)

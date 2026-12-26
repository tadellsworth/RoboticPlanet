from PIL import Image
import numpy as np, json
O='/tmp/claude-0/s/194746754552/scratchpad/geode/'; T=24; amb=np.array([150,142,172])/255
cells=[]; spec={'turn':(5,5,3.05,1.0,range(8)),'heart':(8,8,4.9,.86,range(9)),'facet':(4,4,2.6,1.15,[0,1,4,5]),'burst':(4,4,2.6,.92,[1,2,3])}; meta={}
x=y=rowh=0; SW=1440; sheet=Image.new('RGBA',(SW,1100))
def pm(im,w,h):
    a=np.asarray(im).astype(float); al=a[...,3:]/255; q=Image.fromarray(np.dstack([a[...,:3]*al,a[...,3:]]).round().astype('uint8'),'RGBA').resize((w,h),Image.LANCZOS); m=np.asarray(q).astype(float); al=m[...,3:]/255
    return np.where(al>1e-3,m[...,:3]/np.maximum(al,1e-3),0),m[...,3:]
for k,(tw,th,f,s,N) in spec.items():
    w,h=round(tw*s*T),round(th*s*T); meta[k]={'w':w,'h':h,'fx':w/2,'fy':f*s*T,'at':{}}
    for n in N:
        at=[]
        for lit in (0,1):
            if lit: c=np.asarray(Image.open(f'{O}pic/a-{k}{n}-l.png').convert('RGB').resize((w,h),Image.LANCZOS)).astype(float); al=c.max(-1,keepdims=True); im=Image.fromarray(np.dstack([np.clip(c/np.maximum(al,1)*255,0,255),al]).round().astype('uint8'),'RGBA')
            else: c,al=pm(Image.open(f'{O}pic/a-{k}{n}.png'),w,h); im=Image.fromarray(np.dstack([np.clip(c*amb*1.08,0,255),al]).round().astype('uint8'),'RGBA')
            if x+w>SW: x=0; y+=rowh; rowh=0
            sheet.paste(im,(x,y)); at+=[x,y]; x+=w; rowh=max(rowh,h)
        meta[k]['at'][n]=at
sheet=sheet.crop((0,0,SW,y+rowh)); print(sheet.size); import os; os.makedirs(O+'page/img',exist_ok=True); sheet.save(O+'page/img/crystals.webp',quality=86,method=6)
json.dump(meta,open(O+'sprites.json','w'))
def out(src,dst,size,box=None,q=84):
    im=Image.open(O+'out/'+src+'.png').convert('RGB'); im=im.crop(box) if box else im; im.resize(size,Image.LANCZOS).save(O+'page/img/'+dst+'.webp',quality=q,method=6)
for n in ('dark','bright'): out(n,n,(1152,1728),q=80)
for v in 'abc': out('map-'+v,'map-'+v,(640,960)); out('look-'+v,'look-'+v,(960,712))
out('look','look-a',(960,712))
for n in ('beam','burn','heart'): out(n,n,(1280,950))
for n in ('turn1','turn2'): out(n,n,(1080,802))
for n in ('break1','break2','break3'): out(n,n,(900,800),(0,0,1710,1520))

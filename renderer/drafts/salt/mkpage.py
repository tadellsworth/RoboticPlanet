import json,os; from PIL import Image
O='/tmp/claude-0/s/194746754552/scratchpad/salt/'; h=open(O+'page.src.html').read().replace('/*G*/',json.load(open(O+'toy.json'))['g']); open(O+'page/index.html','w').write(h)
for n,w in [('map-a',1152),('map-b',768),('map-c',768)]+[(n,1280) for n in ('see','there','road','shell','look-a','look-b','look-c')]+[(n,1100) for n in ('crust1','crust2','crust3')]:
    f=O+'out/'+n+'.png'
    if os.path.exists(f): a=Image.open(f).convert('RGB'); a.resize((w,round(a.height*w/a.width)),Image.LANCZOS).save(O+'page/img/'+n+'.webp',quality=84,method=5)
Image.open(O+'pic/a-hole1.png').resize((256,256),Image.LANCZOS).save(O+'page/img/hole.webp',quality=88)
print(len(h),sum(os.path.getsize(O+'page/img/'+f) for f in os.listdir(O+'page/img'))//1024,'KB')

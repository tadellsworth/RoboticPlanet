"""The squid's large pictures are rendered in strips (tile=i/n): python3 squid_join.py <name> <n> joins <name>_0.. into <name>"""
import sys, os, sea
from PIL import Image
n,T=sys.argv[1],int(sys.argv[2]); D=sea.out('sea_squid')+'w/'
for k in ('hi','lo','alp','glo','aux'):
    I=[Image.open(D+f'{n}_{i}.{k}.png').convert('RGB') for i in range(T)]; o=Image.new('RGB',(I[0].width,sum(i.height for i in I))); y=0
    for i in I: o.paste(i,(0,y)); y+=i.height
    o.save(D+f'{n}.{k}.png')
for k in ('lampd','info'):
    if os.path.exists(D+f'{n}_0.{k}.png'): os.replace(D+f'{n}_0.{k}.png',D+f'{n}.{k}.png')
for f in os.listdir(D):
    if any(f.startswith(f'{n}_{i}.') for i in range(T)): os.remove(D+f)

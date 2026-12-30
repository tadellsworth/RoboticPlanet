"""The page's small pictures: strips of frames, turret, pike, torpedo."""
from PIL import Image
import look as l, water as w, numpy as np
I='page/img/'
for n in ('whale','manta','dolphin','turtle','shark','octopus','jelly','clam','clown','bluetang','yellowtang','parrot','angel','anthias'):
    fs=[0] if n=='clam' else [0,2,4,6] if n not in ('whale','manta','dolphin','turtle','shark') else range(8); S=[Image.open(f'out/f-{n}-{f}.png').convert('RGBA') for f in fs]; W,H=S[0].size; o=Image.new('RGBA',(W*len(S),H)); [o.paste(s,(i*W,0)) for i,s in enumerate(S)]; o.save(I+f's-{n}.webp',quality=86,method=6)
l.spr('sea/torp-base@0').save(I+'turret.webp',quality=88); h=l.spr('sea/torp-head@0'); h.crop((0,0,h.width//4,h.height//4)).save(I+'head.webp',quality=88); l.spr('sea/pike@1').save(I+'pike.webp',quality=88); l.spr('sea/torpedo@1').save(I+'torpedo.webp',quality=88); l.spr('sea/sea-burst').save(I+'burst.webp',quality=82)
p=l.Pic('hide','a',2.2,5); s=np.s_[:,:]; p.b=p.b*0+np.array([.80,.70,.47]); p.z=p.z*0; p.water(); p.top(); im=w.out(p.o,'out/_w.png'); im.crop((100,100,820,580)).save(I+'water.webp',quality=80)

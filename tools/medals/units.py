# The free unit medals (ART_GUIDE.md, Medals beside player names): from unit-masks.js's pictures, in the folder it's run in; scale u-<id>.png to 128.
from medal import *
from PIL import ImageDraw, ImageFont
L=[('bulwark','Bulwark','silver',(30,86,170)),('torch','Torch','gold',(196,62,18)),('skirmisher','Skirmisher','silver',(24,124,84)),('arccaster','Arc Caster','silver',(96,44,176)),('railgunner','Railgunner','gold',(20,58,110)),('bomber','Vulcan Bomber','silver',(170,26,30)),('tunneler','Tunneler','gold',(120,68,28)),('destroyer','Destroyer','silver',(12,110,140))]
F=lambda z:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',z)
o=Image.new('RGB',(1500,860),(9,14,27)); d=ImageDraw.Draw(o); d.text((40,24),'Free unit medals',font=F(32),fill='#fff')
for i,(k,n,m,c) in enumerate(L):
    im=lookB(k,m,c,sc=.80); im.save(f'u-{k}.png'); x=45+i%4*360; y=90+i//4*385; z=im.resize((270,270),Image.LANCZOS); o.paste(z,(x,y),z); s=im.resize((48,48),Image.LANCZOS); o.paste(s,(x+280,y+110),s); d.text((x+135-d.textlength(n,font=F(20))/2,y+286),n,font=F(20),fill='#dfe3ee')
o.save('units.png')

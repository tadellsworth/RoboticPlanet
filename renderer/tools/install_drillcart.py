# The drill carts (ART_GUIDE Batch 82): the layers tools/render_drillcart.sh made, into the game at 192 px.
#   python3 tools/install_drillcart.py <render folder>     (from renderer/)
import sys, os
from PIL import Image
d = sys.argv[1]; art = os.path.join(os.path.dirname(__file__), '..', '..', 'art')
jobs = [(f'body@{t}-f{f}', f'digcart@{t}-f{f}') for t in (0, 1) for f in range(4)] + [(f'{k}-f{f}', f'digcart-{k}-f{f}') for k in ('drill', 'drum', 'reaper', 'laser') for f in range(4)] + [(f'load-{l}', f'digcart-load-{l}') for l in ('ore', 'stone', 'uranium', 'titanium', 'fiber', 'crystal')]
n = size = 0
for t, sub in (('day', ''), ('morning', 'tod/morning/'), ('evening', 'tod/evening/'), ('night', 'tod/night/')):
    for a, b in jobs:
        i = Image.open(f'{d}/{t}/{a}.png').convert('RGBA').resize((192, 192), Image.LANCZOS); p = f'{art}/{sub}bots/{b}.webp'
        i.save(p, quality=86, method=6); n += 1; size += os.path.getsize(p)
print(n, 'files', size // 1024, 'KB')

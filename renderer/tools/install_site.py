# The parts of a building site (ART_GUIDE Batch 83): what tools/render_site.sh made, into the game.
#   python3 tools/install_site.py <render folder>     (from renderer/)
import sys, os
from PIL import Image
d = sys.argv[1]; art = os.path.join(os.path.dirname(__file__), '..', '..', 'art')
names = [f'site-base@{t}' for t in (0, 1)] + [f'crane-{l}-f{k}' for l in (0, 1) for k in range(10)] + [f'scaf-{v}' for v in (1, 2, 3)]
n = size = 0
for t, sub in (('day', ''), ('morning', 'tod/morning/'), ('evening', 'tod/evening/'), ('night', 'tod/night/')):
    for k in names:
        i = Image.open(f'{d}/{t}/{k}.png').convert('RGBA'); px = 512 if k.startswith('site') else 320; p = f'{art}/{sub}buildings/{k}.webp'
        if i.size[0] != px: i = i.resize((px, px), Image.LANCZOS)
        i.save(p, quality=86, method=6); n += 1; size += os.path.getsize(p)
print(n, 'files', size // 1024, 'KB')

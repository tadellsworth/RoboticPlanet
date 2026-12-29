# The Command Base on the move (ART_GUIDE Batch 79): composed renders of b/mcb.js and b/mcbpack.js (look A) into the game.
#   python3 tools/install_basetruck.py <render folder>     (from renderer/)
# Names in the folder: <time>0..3 the wheel frames, <time>p1..p12 packing up, <time>pad the pad; time d m e n.
import sys, os
from PIL import Image
d = sys.argv[1]; art = os.path.join(os.path.dirname(__file__), '..', '..', 'art')
n = 0
for t, sub in (('d', ''), ('m', 'tod/morning/'), ('e', 'tod/evening/'), ('n', 'tod/night/')):
    jobs = [(f'{t}{f}', f'bots/base-truck@0-f{f}', 320) for f in range(4)] + [(f'{t}p{k}', f'buildings/base-truck-p{k}@0', 512) for k in range(1, 13)] + [(f'{t}pad', 'buildings/base-truck-pad@0', 512)]
    for name, to, size in jobs:
        i = Image.open(f'{d}/{name}.png').convert('RGBA')
        if i.size[0] != size: i = i.resize((size, size), Image.LANCZOS)
        i.save(f'{art}/{sub}{to}.webp', quality=88, method=6); n += 1
print(n, 'files')

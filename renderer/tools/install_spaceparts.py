# usage: python3 tools/install_spaceparts.py <stage folder> <the game's art folder> [--q 82] [--dry]
# Installs the space maps' last code-drawn parts (ART_GUIDE.md, Batch 68: the owner's picks, Dec 21 2026) as the game
# loads them (art/art-manifest.js; the lazy space art, js/space.js SPACE_ART). The stage folder holds
# post/spaceparts_fin.py's output (from tools/render_spaceparts.sh: renderer/b/spaceparts.js). Writes WebP into space/:
#   flagship-gun@0, @1              256 x 256  A "Twin barbette": the Flagship's battery turret, straight down, barrels east
# The other parts of that batch (decks, hulls, bridges, control boxes, wreckage) are painted by terrain/space_*.py now.
import os
import sys
from PIL import Image

a = sys.argv[1:]
src, dst = a[0], a[1]
q = int(a[a.index('--q') + 1]) if '--q' in a else 82
dry = '--dry' in a
total = n = 0


def put(name, size, lossless=False):
    global total, n
    S = os.path.join(src, name + '.png')
    if not os.path.exists(S): sys.exit(f'missing {S}')
    im = Image.open(S).convert('RGBA')
    if im.size != (size, size): im = im.resize((size, size), Image.LANCZOS)
    D = os.path.join(dst, 'space', name + '.webp')
    if not dry:
        os.makedirs(os.path.dirname(D), exist_ok=True)
        im.save(D, 'WEBP', quality=q, method=6, lossless=lossless)
        total += os.path.getsize(D)
    n += 1


for t in (0, 1): put(f'flagship-gun@{t}', 256)
print(f'{n} files, total {total // 1024} KB')

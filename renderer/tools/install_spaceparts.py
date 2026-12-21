# usage: python3 tools/install_spaceparts.py <stage folder> <the game's art folder> [--q 82] [--dry]
# Installs the space maps' last code-drawn parts (ART_GUIDE.md, Batch 68: the owner's picks, Dec 21 2026) as the game
# loads them (art/art-manifest.js; the lazy space art, js/space.js SPACE_ART). The stage folder holds
# post/spaceparts_fin.py's output (from tools/render_spaceparts.sh: renderer/b/spaceparts.js). Writes WebP into space/:
#   orb-deck                        512 x 512  A "Station panels": the deck plating, 4 x 4 tiles (2 x 2 panels), baked
#   hull-orb-<1|2>-<0..3>           128 x 128  A "Ribbed hull": a station's face under a south deck edge (first and second
#   hull-grave-<1|2>-<0..3>                    tile down, four columns across, tileable), and the Graveyard's wreck, baked
#   orb-seg                         384 x 384  C "Armoured ramp": a drawbridge's deck, 3 tiles along by 3 across, baked
#                                              (and the leaf, every frame)
#   orb-hinge                       384 x 384  its hinge housing across the low end (the strip running east of it)
#   orb-post                        256 x 256  a corner pylon, the buildings' 57 degree view (its lamp tinted in code)
#   flagship-gun@0, @1              256 x 256  A "Twin barbette": the Flagship's battery turret, straight down, barrels east
#   obox, obox-up (+ @0, @1)        256 x 256  A "Lever console": a bridge control box, 57 degree view; unheld (no @)
#                                              and in each team's colour, lever down / up (the bridge up)
#   grave-wreck-1..3                192 x 192  A "Plate heap": wreckage piles on the Graveyard's hulks, baked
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


put('orb-deck', 512)
for k in ('orb', 'grave'):
    for t in (1, 2):
        for c in range(4): put(f'hull-{k}-{t}-{c}', 128)
put('orb-seg', 384); put('orb-hinge', 384); put('orb-post', 256)
for t in (0, 1): put(f'flagship-gun@{t}', 256)
for u in ('', '-up'):
    for t in ('', '@0', '@1'): put(f'obox{u}{t}', 256)
for s in (1, 2, 3): put(f'grave-wreck-{s}', 192)
print(f'{n} files, total {total // 1024} KB')

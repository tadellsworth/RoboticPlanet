# usage: python3 tools/install_roads.py <stage folder> <the game's art folder> [--q 82] [--dry]
# Installs the roads (ART_GUIDE.md, Batch 67: the owner's pick A "Kerb & blacktop") as the game loads them
# (art/art-manifest.js; js/render.js roadArtKey, drawRoad, drawExpress, drawGantry, roadGlowTile). The stage folder
# holds post/road_fin.py's output (from tools/render_roads.sh: renderer/b/roadset.js). Writes WebP into roads/:
#   road-<shape>-<q>, asphalt-<shape>-<q>[-1w], xl-<piece>-<q>   128 x 128  the pieces, pre-turned, baked with the ground
#   road-<shape>-<q>-strip, xl-<piece>-<q>-strip                 128 x 128  white mask (lossless): the kerb's top (a
#                                                                           pair's barrier crest), lit at night in the
#                                                                           owner's colour; Asphalt's are Road's (the
#                                                                           same kerb), a lone lane has none
#   road-<shape>-<q>-verge, xl-<piece>-<q>-verge                 128 x 128  white mask (lossless): the packed dust either
#                                                                           side, tinted per biome; Asphalt uses Road's
#   xl-<piece>-<q>-glow                                           64 x 64   the cat's-eyes and studs, the night glow map
#   gantry-<ew|ns>-<a|b> (+ -shadow mask, -lit)                  144 x 288  the sign gantry (ns: 288 x 144)
import os
import sys
import glob
import numpy as np
from PIL import Image

a = sys.argv[1:]
src, dst = a[0], a[1]
q = int(a[a.index('--q') + 1]) if '--q' in a else 82
dry = '--dry' in a
total = n = 0


def put(name, size=None, lossless=False):
    global total, n
    S = os.path.join(src, name + '.png')
    if not os.path.exists(S): sys.exit(f'missing {S}')
    im = Image.open(S).convert('RGBA')
    if size and im.size != size: im = im.resize(size, Image.LANCZOS)
    D = os.path.join(dst, 'roads', name + '.webp')
    if not dry:
        os.makedirs(os.path.dirname(D), exist_ok=True)
        im.save(D, 'WEBP', quality=q, method=6, lossless=lossless)
        total += os.path.getsize(D)
    n += 1


def empty(name): return np.asarray(Image.open(os.path.join(src, name + '.png')).convert('RGBA'))[..., 3].max() < 8


pieces = sorted(os.path.basename(f)[:-4] for f in glob.glob(f'{src}/*.png'))
pieces = [p for p in pieces if not any(p.endswith(s) for s in ('-strip', '-verge', '-glow', '-lit', '-shadow'))]
for p in pieces:
    if p.startswith('gantry-'):
        put(p); put(p + '-lit'); put(p + '-shadow', tuple(v // 2 for v in Image.open(os.path.join(src, p + '.png')).size), lossless=True)
        continue
    put(p, (128, 128))
    if p.startswith('asphalt-'): continue  # (its masks are Road's: the same kerb and verge)
    for m in ('strip', 'verge'):
        if not empty(f'{p}-{m}'): put(f'{p}-{m}', (128, 128), lossless=True)
    if os.path.exists(os.path.join(src, p + '-glow.png')): put(p + '-glow', (64, 64))
print(f'{n} files, total {total // 1024} KB')

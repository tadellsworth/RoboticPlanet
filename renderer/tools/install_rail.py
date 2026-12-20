# usage: python3 tools/install_rail.py <stage folder> <the game's art folder> [--q 82] [--dry]
# Installs the rail track (ART_GUIDE.md, Batch 66: the owner's pick C "Colony guideway") as the game loads it
# (art/art-manifest.js; js/render.js drawRail, drawTrackPower, railGlowTile, drawViaductDeckArt). The stage folder holds
# post/rail_fin.py's output (from tools/render_rail.sh: renderer/b/railset.js). Writes WebP into rail/:
#   rail-<piece>-<q>          128 x 128  the pieces, pre-turned (straight 0-1, curve 0-3, tee 0-3, cross 0, end 0-3,
#                                        level-crossing 0-1, diag 0-3), baked with the ground
#   rail-<piece>-<q>-strip    128 x 128  white mask (lossless): the power strip and the curbs' light lines, tinted the
#                                        owner's colour in the game
#   rail-end-<q>-glow          64 x 64   the buffer's lamps, for the night glow map (16 px a tile)
# and removes the old single images (rail-straight, -curve, -tee, -cross, -end, -level-crossing and their tod copies).
import os
import sys
from PIL import Image

a = sys.argv[1:]
src, dst = a[0], a[1]
q = int(a[a.index('--q') + 1]) if '--q' in a else 82
dry = '--dry' in a
PIECES = [('straight', 2), ('curve', 4), ('tee', 4), ('cross', 1), ('end', 4), ('level-crossing', 2), ('diag', 4)]
total = 0


def put(name, px, lossless=False):
    global total
    S = os.path.join(src, name + '.png')
    if not os.path.exists(S): sys.exit(f'missing {S}')
    im = Image.open(S).convert('RGBA')
    if im.size[0] != px: im = im.resize((px, px), Image.LANCZOS)
    D = os.path.join(dst, 'rail', name + '.webp')
    if not dry:
        os.makedirs(os.path.dirname(D), exist_ok=True)
        im.save(D, 'WEBP', quality=q, method=6, lossless=lossless)
        total += os.path.getsize(D)
    print(f'rail/{name + ".webp":36s} {px}x{px} {os.path.getsize(D) if not dry else 0:8d}')


for p, n in PIECES:
    for k in range(n):
        put(f'rail-{p}-{k}', 128)
        put(f'rail-{p}-{k}-strip', 128, lossless=True)
        if os.path.exists(os.path.join(src, f'rail-{p}-{k}-glow.png')): put(f'rail-{p}-{k}-glow', 64)
for old in ['straight', 'curve', 'tee', 'cross', 'end', 'level-crossing']:
    for d in [os.path.join(dst, 'rail')] + [os.path.join(dst, 'tod', t, 'rail') for t in ('morning', 'evening', 'night')]:
        f = os.path.join(d, f'rail-{old}.webp')
        if os.path.exists(f) and not dry: os.remove(f); print('removed', os.path.relpath(f, dst))
print(f'total {total // 1024} KB')

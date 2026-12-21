# usage: python3 tools/install_naval.py <option folder root: out/> <the game's art folder> [--q 82] [--dry]
# Installs the naval war's art (ART_GUIDE.md, Batch 69: the owner's picks, Dec 21 2026: the Destroyer A "Shard", the
# Coastal Battery C "Rampart") as the game loads it (art/art-manifest.js; js/render.js drawDestroyer, drawBuilding's
# coastal). Its input is post/naval_fin.py's output (out/destroyer/A/art, out/coastal-battery/C/art: renders of
# renderer/b/destroyer.js and renderer/b/coastal.js). Writes WebP:
#   bots/destroyer@0, @1              512  the hull, straight down, bow east, 2.4 tiles across (turned to its heading)
#   bots/destroyer-gun-0..15          208  the gun house by aim (16 ways, unturned), 0.975 tiles, on the hull's gun mark
#   bots/destroyer-aa-0..15            80  the laser mount by aim, 0.375 tiles, on the hull's aa mark
#   bots/destroyer-flash              128  the muzzle flash, 0.6 tiles, turned to the aim
#   bots/destroyer-shadow             256  the hull's soft silhouette (drawn down-sun, turned with it)
#   buildings/coastal@0, @1, coastal-dmg@0, @1, coastal-head-0..15, coastal-flash-0..15   512  B3D at scale 1.45
# Night versions (the renders' -night) go to tod/night/ (same paths); morning and evening are the day art graded as
# post/tod_post.py grades (the renders have day and night only). The sprites with a night version join TOD_KEYS.
import os
import sys
import numpy as np
from PIL import Image

a = sys.argv[1:]
src, dst = a[0], a[1]
q = int(a[a.index('--q') + 1]) if '--q' in a else 82
dry = '--dry' in a
GRADE = {'morning': ((1.0, 0.85, 0.79), (0.06, 0.05, 0.09)), 'evening': ((0.92, 0.64, 0.5), (0.01, 0, 0.02))}
total = n = 0


def save(im, D):
    global total, n
    if not dry:
        os.makedirs(os.path.dirname(D), exist_ok=True)
        im.save(D, 'WEBP', quality=q, method=6)
        total += os.path.getsize(D)
    n += 1


def grade(im, tod):
    m, add = [np.array(v, np.float32) for v in GRADE[tod]]
    x = np.asarray(im).astype(np.float32) / 255
    rgb = np.clip(x[..., :3] * m + add, 0, 1)
    return Image.fromarray((np.dstack([rgb, x[..., 3:]]) * 255 + 0.5).astype(np.uint8), 'RGBA')


def put(folder, name, sub, out=None, tod=True):
    S = os.path.join(src, folder, name + '.png')
    if not os.path.exists(S): sys.exit(f'missing {S}')
    im = Image.open(S).convert('RGBA')
    rel = os.path.join(sub, (out or name) + '.webp')
    save(im, os.path.join(dst, rel))
    N = os.path.join(src, folder, name + '-night.png')
    if tod and os.path.exists(N):
        save(Image.open(N).convert('RGBA'), os.path.join(dst, 'tod', 'night', rel))
        for t in GRADE: save(grade(im, t), os.path.join(dst, 'tod', t, rel))


D, C = 'destroyer/A/art', 'coastal-battery/C/art'
for t in (0, 1): put(D, f'destroyer@{t}', 'bots')
for k in range(16): put(D, f'destroyer-gun-{k}', 'bots'); put(D, f'destroyer-aa-{k}', 'bots')
put(D, 'destroyer-flash', 'bots', tod=False)
put(D, 'destroyer-shadow', 'bots', tod=False)
for t in (0, 1):
    put(C, f'coastal@{t}', 'buildings')
    # (the damaged base: team 1's has no night render, so neither has a re-lit set: graded copies at dusk and night)
    put(C, f'coastal-dmg@{t}', 'buildings', tod=False)
for k in range(16): put(C, f'coastal-head-{k}', 'buildings'); put(C, f'coastal-flash-{k}', 'buildings', tod=False)
print(f'{n} files, {total // 1024} KB' + (' (dry run)' if dry else ''))

"""Writes the Machine Shop's art (b/machshop.js, ART_GUIDE Batch 74) into the game's art folder as WebP, from the renders
tools/render_machshop.sh makes. Run from renderer/:
    python3 tools/install_machshop.py [<game>/art]

  buildings/machine-shop@T.webp         the shop, its arm at rest over the gear on the table (512, the buildings' frame, B3D)
  buildings/machine-shop-base@T.webp    the same without the arm
  buildings/machine-shop-work-K.webp    the arm alone, K = 1 .. 11 from the table to the belt, with its shadow; cropped to one
                                        square round all of them (the scale and anchor it prints go in art/art-manifest.js)
  tod/<time>/buildings/...              the same, re-lit for morning, evening and night (ADV_TOD_KEYS in art/tod/tod-keys.js)

It also prints MSHOP's tip and strip (js/render.js): where the claw's end and the arm's light strip are in each pose, in
tiles from the tile's center on screen.
"""
import json
import os
import sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '..', 'art')
OUT = os.path.join(ROOT, 'out', 'machshop')
TODS, POSES, SC = ('day', 'morning', 'evening', 'night'), 12, 1.4
work = [f'machine-shop-work-{k}' for k in range(1, POSES)]
im = lambda tod, n: Image.open(f'{OUT}/{tod}/{n}.png').convert('RGBA')
geom = lambda n: json.load(open(f'{OUT}/day/{n}.geom.json'))

# one square round every pose at every time of day, 3 px spare
x0, y0, x1, y1 = 512, 512, 0, 0
for tod in TODS:
    for n in work:
        ys, xs = np.nonzero(np.asarray(im(tod, n))[..., 3] > 3)
        x0, y0, x1, y1 = min(x0, xs.min()), min(y0, ys.min()), max(x1, xs.max() + 1), max(y1, ys.max() + 1)
side = int(max(x1 - x0, y1 - y0) + 6)
side += side % 2
bx, by = int((x0 + x1 - side) // 2), int((y0 + y1 - side) // 2)

total = files = 0
for tod in TODS:
    d = os.path.join(ART, '' if tod == 'day' else f'tod/{tod}', 'buildings')
    for n in [f'machine-shop{p}@{t}' for p in ('', '-base') for t in (0, 1)] + work:
        i = im(tod, n)
        if n in work:
            i = i.crop((bx, by, bx + side, by + side))
        p = os.path.join(d, n + '.webp')
        i.save(p, 'WEBP', quality=88, method=6)
        total += os.path.getsize(p); files += 1

g = geom(work[0]); ax, ay = g['anchor']
T = lambda m: [round((m[0] - ax) * SC, 4), round((m[1] - ay) * SC, 4)]
print(f"MSHOP_FRAME = {{ scale: {round(SC * side / 512, 4)}, anchor: [{round((ax * 512 - bx) / side, 4)}, {round((ay * 512 - by) / side, 4)}] }}  ({side} px)")
print('tip:', T(geom('machine-shop@0')['marks']['tip']))
print('strip:', json.dumps([[]] + [T(geom(n)['marks']['strip0']) + T(geom(n)['marks']['strip1']) for n in work]))
print(f'{files} files, {total // 1024} KB')

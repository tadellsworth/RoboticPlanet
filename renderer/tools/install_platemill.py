"""Writes the Plate Mill's art (b/platemill.js, ART_GUIDE Batch 75) into the game's art folder as WebP, from the renders
tools/render_platemill.sh makes. Run from renderer/:
    python3 tools/install_platemill.py [<game>/art]

  buildings/plate-mill@T.webp        the mill, its press up and its hot plate run out (512, the buildings' frame, B3D)
  buildings/plate-mill-bed@T.webp    the opening under the press without what moves: laid over the mill while it works. It is
                                     the mill's own picture outside the opening, so its edges don't show
  buildings/plate-mill-die.webp      the die table and its hot plate alone
  buildings/plate-mill-ram.webp      the ram alone, down on the plate, its rods up to the crown
  tod/<time>/buildings/...           the same, re-lit for morning, evening and night (ADV_TOD_KEYS in art/tod/tod-keys.js)

The last three are cropped to a square each: the scale and anchor it prints go in art/art-manifest.js, and the places it
prints in MILL (js/plate.js), in tiles from the tile's middle on screen.
"""
import json
import os
import sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '..', 'art')
OUT = os.environ.get('RENDERS') or os.path.join(ROOT, 'out', 'platemill')
TODS, SC, AY = ('day', 'morning', 'evening', 'night'), 1.4, 0.615  # (B3D's scale and anchor)
im = lambda tod, n: np.asarray(Image.open(f'{OUT}/{tod}/{n}.png').convert('RGBA'))
M = json.load(open(f'{OUT}/day/plate-mill@0.geom.json'))['marks']
crown, kerb = M['crown'][1] * 512, M['kerb'][1] * 512  # the opening, top and bottom (both run level across the screen)
tods = [t for t in TODS if os.path.exists(f'{OUT}/{t}/plate-mill-ram.png')]


def square(x0, y0, x1, y1, pad=2):
    side = int(max(x1 - x0, y1 - y0)) + 2 * pad
    side += side % 2
    return int((x0 + x1 - side) // 2), int((y0 + y1 - side) // 2), side


# each piece's square: round all of it at every time of day (the ram: only what can show under the crown)
box = {}
for n in ('die', 'ram'):
    a = np.max([im(t, f'plate-mill-{n}')[..., 3] for t in tods], axis=0).copy()
    if n == 'ram':
        a[: int(crown) - 3] = 0
    ys, xs = np.nonzero(a > 3)
    box[n] = square(xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
d = np.zeros((512, 512), bool)
for t in tods:
    for k in (0, 1):
        d |= np.abs(im(t, f'plate-mill@{k}').astype(int) - im(t, f'plate-mill-bed@{k}')).max(axis=2) > 6
d[: int(crown)] = d[int(np.ceil(kerb)):] = False
ys, xs = np.nonzero(d)
box['bed'] = square(xs.min(), ys.min(), xs.max() + 1, ys.max() + 1, 4)

total = files = 0
for t in tods:
    dst = os.path.join(ART, '' if t == 'day' else f'tod/{t}', 'buildings')
    out = {f'plate-mill@{k}': im(t, f'plate-mill@{k}') for k in (0, 1)}
    for k in (0, 1):  # the opening from the bed, all round it the mill itself (half of each on the edge's own row)
        y = np.arange(512)[:, None, None] + 0.5
        w = np.clip(np.minimum(y - crown, kerb - y) + 0.5, 0, 1)
        a = im(t, f'plate-mill-bed@{k}') * w + out[f'plate-mill@{k}'] * (1 - w)
        out[f'plate-mill-bed@{k}'] = (a + 0.5).astype(np.uint8)
    for n in ('die', 'ram'):
        out[f'plate-mill-{n}'] = im(t, f'plate-mill-{n}')
    for n, a in out.items():
        i = Image.fromarray(a, 'RGBA')
        c = n.split('-')[-1].split('@')[0]
        if c in box:
            x, y, s = box[c]
            i = i.crop((x, y, x + s, y + s))
        p = os.path.join(dst, n + '.webp')
        i.save(p, 'WEBP', quality=88, method=6)
        total += os.path.getsize(p); files += 1

for n, (x, y, s) in box.items():
    print(f"{n}: {{ scale: {round(SC * s / 512, 4)}, anchor: [{round((256 - x) / s, 4)}, {round((AY * 512 - y) / s, 4)}] }}  ({s} px)")
V = lambda m: round((M[m][1] - AY) * SC, 4)
U = lambda m: round(abs(M[m][0] - 0.5) * SC, 4)
print(f"MILL: die: [{V('die0')}, {V('die1')}, {round(U('dieL1') / U('dieL0'), 4)}], ram: [{V('ram1')}, {V('ram0')}, {round(U('ramL0') / U('ramL1'), 4)}], open: [{V('crown')}, {V('kerb')}, {round((box['bed'][2] / 2) / 512 * SC, 4)}], land: {V('land')}")
print(f'{files} files, {total // 1024} KB, {", ".join(tods)}')

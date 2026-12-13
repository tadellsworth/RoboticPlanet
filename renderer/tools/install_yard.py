"""Writes the container yard's art (b/yard.js, ART_GUIDE Batch 48) into the game's art folder as WebP, from the
composed renders tools/render_yard.sh makes. Run from renderer/:
    python3 tools/install_yard.py [<game>/art]

  buildings/yard-pad.webp       the yard's slab (stained concrete, painted bays, twistlock plates, the crane's rails)
                                with the crane's shadow on the ground round it
  buildings/yard-crane.webp     the gantry crane without its trolley: portal, girders, boom, machinery house and cab
  buildings/yard-trolley.webp   the trolley, parked over the middle of the stack
  buildings/yard-spreader.webp  the spreader, hanging under the trolley
  buildings/yard-box.webp       a box on the stack's back-left bay, white: the game colours it by the goods inside
  buildings/yard-box-top.webp   the box from straight above for the vehicles' decks, facing right, white
  tod/<time>/...                the same, re-lit for morning, evening and night

The building parts are drawn in the buildings' frame (B3D: scale 1.4 tiles, the tile's centre at [0.5, 0.615]), each
cropped to a square round what it shows: the scale and anchor it prints go in art/art-manifest.js. It also prints
YARD_ART (js/render.js): where the moving parts go, in tiles from the tile's centre on screen.
"""
import json
import os
import sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '..', 'art')
OUT = os.path.join(ROOT, 'out', 'yard-game')
PARTS = ['pad', 'crane', 'trolley', 'spreader', 'box']
SC = 1.4
written = []

def crop_box(name):
    """A square round what the part shows at any time of day (so every time's image lines up), 2 px spare."""
    x0, y0, x1, y1 = 512, 512, 0, 0
    for tod in ('day', 'morning', 'evening', 'night'):
        a = np.asarray(Image.open(f'{OUT}/{tod}/{name}.png'))[..., 3]
        ys, xs = np.nonzero(a > 2)
        x0, y0, x1, y1 = min(x0, xs.min()), min(y0, ys.min()), max(x1, xs.max() + 1), max(y1, ys.max() + 1)
    side = max(x1 - x0, y1 - y0) + 4
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    bx, by = int(round(cx - side / 2)), int(round(cy - side / 2))
    return bx, by, side

def rect_box(name):
    x0, y0, x1, y1 = 1e9, 1e9, 0, 0
    for tod in ('day', 'morning', 'evening', 'night'):
        a = np.asarray(Image.open(f'{OUT}/{tod}/{name}.png'))[..., 3]
        ys, xs = np.nonzero(a > 8)
        x0, y0, x1, y1 = min(x0, xs.min()), min(y0, ys.min()), max(x1, xs.max() + 1), max(y1, ys.max() + 1)
    return int(x0), int(y0), int(x1), int(y1)

manifest = {}
for p in PARTS:
    name = f'yard-{p}'
    g = json.load(open(f'{OUT}/day/{name}.geom.json'))
    bx, by, side = crop_box(name)
    ax, ay = g['anchor'][0] * 512, g['anchor'][1] * 512
    manifest[name] = {'scale': round(SC * side / 512, 4), 'anchor': [round((ax - bx) / side, 4), round((ay - by) / side, 4)]}
    for tod in ('day', 'morning', 'evening', 'night'):
        pre = '' if tod == 'day' else f'tod/{tod}/'
        im = Image.open(f'{OUT}/{tod}/{name}.png').convert('RGBA')
        c = Image.new('RGBA', (side, side)); c.paste(im.crop((max(0, bx), max(0, by), min(512, bx + side), min(512, by + side))), (max(0, -bx), max(0, -by)))
        path = os.path.join(ART, f'{pre}buildings/{name}.webp')
        os.makedirs(os.path.dirname(path), exist_ok=True)
        c.save(path, 'WEBP', quality=86, method=6)
        written.append(os.path.getsize(path))
# the box from above: cropped to the box itself (the game stretches it over a deck slot)
x0, y0, x1, y1 = rect_box('yard-box-top')
for tod in ('day', 'morning', 'evening', 'night'):
    pre = '' if tod == 'day' else f'tod/{tod}/'
    im = Image.open(f'{OUT}/{tod}/yard-box-top.png').convert('RGBA').crop((x0, y0, x1, y1))
    path = os.path.join(ART, f'{pre}buildings/yard-box-top.webp')
    im.save(path, 'WEBP', quality=88, method=6)
    written.append(os.path.getsize(path))

# YARD_ART: the marks in tiles from the tile's centre on screen (the B3D frame is 1.4 tiles across)
g = json.load(open(f'{OUT}/day/yard-crane.geom.json')); a = g['anchor']
T = lambda m: [round((m[0] - a[0]) * SC, 4), round((m[1] - a[1]) * SC, 4)]
ya = {k: T(v) for k, v in g['marks'].items()}
gb = json.load(open(f'{OUT}/day/yard-box.geom.json'))['marks']
ya['boxH'] = round((gb['top'][1] - gb['foot'][1]) * SC, 4)        # a box's height on screen (one tier)
ya['sten'] = [round((gb['sten'][0] - gb['foot'][0]) * SC, 4), round((gb['sten'][1] - gb['foot'][1]) * SC, 4)]  # the stencil, from its foot
ya['hang'] = 1.15   # (b/yard.js: a hanging box's foot is the spreader's twistlocks, 0.2, and a box, 0.95, below the spreader's top)
print('manifest:')
for k, v in manifest.items():
    print(f"  '{k}': {{ src: 'buildings/{k}.webp', scale: {v['scale']}, anchor: [{v['anchor'][0]}, {v['anchor'][1]}] }},")
print("  'yard-box-top': 'buildings/yard-box-top.webp',")
print('YARD_ART =', json.dumps(ya, separators=(', ', ': ')))
print(f'{len(written)} files, {sum(written) // 1024} KB')

"""Writes the Mandate Array's art (b/mandate.js) into the game's art folder as WebP, from the renders
tools/render_mandate.sh makes. Run from renderer/:
    python3 tools/install_mandate.py [<game>/art]

  buildings/mandate@T.webp        the array's tower without its head (the owner's pick, look A, the Crown Dish), 3 x 3,
                                  512, framed wide like the Great Uplink
  buildings/mandate-head-K@T.webp its head (the turned mount and the dish) turned way K of 16 (0 east, then clockwise),
                                  the same frame: the game turns it to the colony it locks onto (turretHead)
  buildings/mandate-site1@T.webp  the footing poured, formwork, a crawler crane (under construction, to 45%), and
  buildings/mandate-site2@T.webp  the tower rising in scaffolding (to 85%): only when rendered (SITES=1)
  tod/<time>/...                  the same, re-lit for morning, evening and night

It prints MANDATE_FRAME (art/art-manifest.js: the frame's scale in tiles and its anchor, the middle of the square),
MANDATE_HEADS (js/render.js: for each of the 16 ways, where the beam leaves the feed horn, in tiles from the square's
middle on screen) and the deck's two front beacons (image fractions, for MEGA_LAMPS.mandate).
"""
import json
import os
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '..', 'art')
OUT = os.path.join(ROOT, 'out', 'mandate-game')
written = []


def save(im, rel, q=82):
    p = os.path.join(ART, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    im.save(p, 'WEBP', quality=q, method=6)
    written.append((rel, os.path.getsize(p)))


for tod in ('day', 'morning', 'evening', 'night'):
    pre = '' if tod == 'day' else f'tod/{tod}/'
    for t in (0, 1):
        keys = ['mandate'] + [f'mandate-head-{k}' for k in range(16)]
        keys += [k for k in ('mandate-site1', 'mandate-site2') if os.path.exists(f'{OUT}/{tod}/{k}@{t}.png')]
        for k in keys:
            save(Image.open(f'{OUT}/{tod}/{k}@{t}.png').convert('RGBA'), f'{pre}buildings/{k}@{t}.webp')

g = json.load(open(f'{OUT}/day/mandate@0.geom.json'))
sc = round(1 / (g['padTop'][2][0] - g['padTop'][3][0]), 4)
def rel(p): return [round((p[0] - g['anchor'][0]) * sc, 3), round((p[1] - g['anchor'][1]) * sc, 3)]
print('MANDATE_FRAME', json.dumps({'scale': sc, 'anchor': [round(v, 4) for v in g['anchor']]}))
heads = [rel(json.load(open(f'{OUT}/day/mandate-head-{k}@0.geom.json'))['marks']['emit']) for k in range(16)]
print('MANDATE_HEADS', json.dumps(heads, separators=(',', ':')))
print('MANDATE beacons', json.dumps({k: [round(v, 3) for v in g['marks'][k]] for k in ('bcnW', 'bcnE')}))
total = sum(n for _, n in written)
print(f'{len(written)} files, {total // 1024} KB')

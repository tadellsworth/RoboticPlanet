"""Writes the burning-oil ruins (b/oilruin.js) into the game's art folder as WebP, from the renders
tools/render_oilruin.sh makes. Run from renderer/:
    python3 tools/install_oilruin.py [<game>/art]

  buildings/oilwell-ruin.webp     the Oil Pump's ruin: the beam and horse head fallen, the wellhead alone, the tank burst
  buildings/refinery-ruin.webp    the Refinery's: the tall column toppled across the sagging rack, a sphere burst
  buildings/fueltank-ruin.webp    the Fuel Tank's: the big tank burst open, the second's roof fallen in, the third buckled
  tod/<time>/...                  the same, re-lit for morning, evening and night

Team-neutral, framed like the buildings (scale 1.4, anchor [0.5, 0.615]: art/art-manifest.js B3D). It prints each one's
fire mark (where the game's flame rises: js/warfx.js WARFX.oil[...].at), in tiles from the anchor on screen.
"""
import json
import os
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '..', 'art')
OUT = os.path.join(ROOT, 'out', 'oilruin-game')
KEYS = ('oilwell-ruin', 'refinery-ruin', 'fueltank-ruin')
written = []

for tod in ('day', 'morning', 'evening', 'night'):
    pre = '' if tod == 'day' else f'tod/{tod}/'
    for k in KEYS:
        p = os.path.join(ART, f'{pre}buildings/{k}.webp')
        os.makedirs(os.path.dirname(p), exist_ok=True)
        Image.open(f'{OUT}/{tod}/{k}.png').convert('RGBA').save(p, 'WEBP', quality=82, method=6)
        written.append(os.path.getsize(p))

for k in KEYS:
    g = json.load(open(f'{OUT}/day/{k}.geom.json'))
    sc = 1.4  # (B3D: the image is 1.4 tiles across)
    f = g['marks']['fire']
    print(k, 'fire at', [round((f[0] - g['anchor'][0]) * sc, 3), round((f[1] - g['anchor'][1]) * sc, 3)], 'anchor', g['anchor'])
print(f'{len(written)} files, {sum(written) // 1024} KB')

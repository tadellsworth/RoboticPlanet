"""Writes the Barracks' art (ART_GUIDE Batch 47) into the game's art folder as WebP, from the renders
tools/render_barracks.sh makes. Run from renderer/:
    bash tools/render_barracks.sh && python3 tools/install_barracks.py [<game>/art]

  buildings/barracks@T.webp           the Rack Yard (b/barracks.js v=c), 512, the usual building frame (B3D)
  tod/<time>/buildings/barracks@T...  re-lit for morning, evening and night (charging lamps, windows, floodlights, beacon)

and prints the hero view's path for the Field Manual's card (tools/guide/assets.json, key `barracks`).
"""
import os
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '..', 'art')
OUT = os.path.join(ROOT, 'out', 'barracks')
total = 0
for tod in ('day', 'morning', 'evening', 'night'):
    pre = '' if tod == 'day' else f'tod/{tod}/'
    for t in (0, 1):
        p = os.path.join(ART, f'{pre}buildings/barracks@{t}.webp')
        os.makedirs(os.path.dirname(p), exist_ok=True)
        Image.open(f'{OUT}/{tod}/barracks@{t}.png').convert('RGBA').save(p, 'WEBP', quality=82, method=6)
        total += os.path.getsize(p)
print(f'8 files, {total // 1024} KB; hero: {OUT}/hero/barracks-hero.png')

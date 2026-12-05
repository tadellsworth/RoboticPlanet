"""Writes the Streamliner's art (the owner's pick C, "Needle", b/streamliner.js) and the Freight Train's Troop Car and
Tank Car (b/freight.js) into the game's art folder as WebP, from the composed renders tools/render_streamliner.sh makes.
Run from renderer/:
    python3 tools/install_streamliner.py [<render out dir, default out/streamliner>] [<game>/art]

  bots/stream-loco@<team>.webp                 the Streamliner's locomotive: 256 px, facing east, no shadow (one frame:
                                               its skirts hide the wheels); the nose reaches x 4.85 of the frame's 5
  bots/stream-wagon@<team>.webp                its goods car, empty (the load the game draws: x 50-206, y 93-163 of 256)
  bots/stream-car-troop@<team>.webp            its Troop Car, the windows dark
  bots/stream-car-tank@<team>.webp             its Tank Car
  bots/freight-car-troop@<team>.webp, -tank    the Freight Train's Troop Car and Tank Car (ART_GUIDE Batch 49)
  bots/stream-car-troop-lights.webp,           the 12 troop windows alone, lit amber: the game shows one per two riders
  bots/freight-car-troop-lights.webp           (js/render.js, TROOP_WINDOWS)
  bots/stream-loco-brake.webp                  the brake lights
  tod/<morning|evening|night>/bots/...         the cars re-lit for each time of day
  tod/shared/stream-loco-headlights.webp       the Streamliner's beams (post/headlights.py)
"""
import os
import shutil
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'out', 'streamliner')
ART = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, '..', 'art')
written = []


def save(src, rel, size=256, q=82):
    im = Image.open(src).convert('RGBA')
    if im.size != (size, size):
        im = im.resize((size, size), Image.LANCZOS)
    p = os.path.join(ART, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    im.save(p, 'WEBP', quality=q, method=6)
    written.append((rel, os.path.getsize(p)))


CARS = ['stream-loco', 'stream-wagon', 'stream-car-troop', 'stream-car-tank', 'freight-car-troop', 'freight-car-tank']
for tod in ('day', 'morning', 'evening', 'night'):
    pre = '' if tod == 'day' else f'tod/{tod}/'
    for t in (0, 1):
        for r in CARS:
            save(f'{OUT}/{tod}/{r}@{t}.png', f'{pre}bots/{r}@{t}.webp')
for o in ('stream-loco-brake', 'stream-car-troop-lights', 'freight-car-troop-lights'):
    save(f'{OUT}/over/{o}.png', f'bots/{o}.webp')
save(f'{OUT}/over/stream-loco-headlights.png', 'tod/shared/stream-loco-headlights.webp', size=768)
total = sum(n for _, n in written)
print(f'{len(written)} files, {total // 1024} KB')

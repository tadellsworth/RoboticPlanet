"""Writes the Track Layer car's art (ART_GUIDE Batch 51; b/layerkit.js) into the game's art folder as WebP, from the
composed renders tools/render_layer.sh makes. Run from renderer/:
    python3 tools/install_layer.py [<render out dir, default out/layer>] [<game>/art]

  bots/<set>-car-layer@<team>.webp          the car, its sleepers full (set: freight, the Freight Train's; stream, the
  bots/<set>-car-layer-half@<team>.webp     Streamliner's), half gone and all gone: the game picks by its hopper's
  bots/<set>-car-layer-empty@<team>.webp    Cement. 256 px, facing east, no shadow, coupler to coupler 8 of 10 units
  bots/<set>-car-layer-arm@<team>.webp      its slewing gantry alone, swung by the game while it lays about x 2.62
                                            (freight) or 2.45 (stream) of the frame's 10 units
  bots/<set>-car-layer-rails.webp           its two lengths of rail alone (shown while it has Alloy)
  tod/<morning|evening|night>/bots/...      all of them re-lit for each time of day
"""
import os
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'out', 'layer')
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


for tod in ('day', 'morning', 'evening', 'night'):
    pre = '' if tod == 'day' else f'tod/{tod}/'
    for s in ('freight', 'stream'):
        for t in (0, 1):
            for r in ('', '-half', '-empty', '-arm'):
                save(f'{OUT}/{tod}/{s}-car-layer{r}@{t}.png', f'{pre}bots/{s}-car-layer{r}@{t}.webp')
        save(f'{OUT}/{tod}/{s}-car-layer-rails.png', f'{pre}bots/{s}-car-layer-rails.webp')
total = sum(n for _, n in written)
print(f'{len(written)} files, {total // 1024} KB')

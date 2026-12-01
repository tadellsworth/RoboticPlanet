"""Writes the Troop Carrier's art (the owner's pick B, "Drover", b/carrier.js) into the game's art folder as WebP, from
the composed renders tools/render_carrier.sh makes. Run from renderer/:
    python3 tools/install_carrier.py [<render out dir, default out/carrier>] [<game>/art]

  bots/carrier@<team>-f<0..3>.webp       driving with riders aboard, the cover shut: 256 px, facing east (as the robots)
  bots/carrier-open@<team>-f<0..3>.webp  driving empty, the cover rolled up and the benches showing (also its Barracks' bay)
  bots/carrier-brake.webp, -boost.webp   the brake lights and the dust kicked up, the same framing
  tod/<morning|evening|night>/bots/...   the driving frames, re-lit for each time of day
  tod/shared/carrier-headlights.webp     a copy of the Freight Truck's beams (the same cab and lamps, drawn at the same size)
The rider lamps on the cover are rendered unlit; the game lights one per rider (js/render.js, CARRIER_LAMPS).
"""
import os
import shutil
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'out', 'carrier')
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
    for t in (0, 1):
        for f in range(4):
            for r in ('carrier', 'carrier-open'):
                save(f'{OUT}/{tod}/{r}@{t}-f{f}.png', f'{pre}bots/{r}@{t}-f{f}.webp')
for o in ('brake', 'boost'):
    save(f'{OUT}/brake/carrier-{o}.png', f'bots/carrier-{o}.webp')
p = os.path.join(ART, 'tod/shared/carrier-headlights.webp')
shutil.copyfile(os.path.join(ART, 'tod/shared/truck-headlights.webp'), p)
written.append(('tod/shared/carrier-headlights.webp', os.path.getsize(p)))
total = sum(n for _, n in written)
print(f'{len(written)} files, {total // 1024} KB')

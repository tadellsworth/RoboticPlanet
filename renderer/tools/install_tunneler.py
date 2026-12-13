"""Writes the Tunneler set (the owner's pick A, "Auger") into the game's art folder as WebP, from the composed renders
tools/render_tunneler.sh makes. Run from renderer/:
    bash tools/render_tunneler.sh && python3 tools/install_tunneler.py [<game>/art]

  bots/tunneler@<team>-f<0..3>.webp       the Tunneler, its cutter head turned a quarter each frame: 256 px, facing east,
                                          26 world units across (2.17 tiles: the manifest's scale)
  buildings/portal-<s|n|e|w>@<team>.webp  the portal, its mouth facing that way (the bore behind it): 512 px, the
                                          buildings' 57 degree camera on its 1 x 2 pad; the manifest's anchor is the
                                          centre of the mouth's tile (the portal's own), its scale 2.45 tiles
  buildings/portal-<s|n|e|w>-sealed.webp  the same, caved in: the mouth choked with rubble, the lights dead
  buildings/spoil-<1|2>.webp              the spoil heap by an entrance, fresh and grown
  tod/<morning|evening|night>/bots/tunneler@<team>-f<0..3>.webp
                                          the Tunneler re-lit for each time of day, its lamps and beacon lit at evening
                                          and night (TOD_KEYS in art/tod/tod-keys.js)
  tod/<morning|evening|night>/buildings/portal-<s|n|e|w>@<team>.webp, …/portal-<s|n|e|w>-sealed.webp, …/spoil-<1|2>.webp
                                          the portals (their lamps lit at evening and night, a sealed one dark) and the
                                          spoil re-lit likewise
"""
import os
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '..', 'art')
OUT = os.path.join(ROOT, 'out', 'tunneler')
written = []


def save(name, rel, size, q=84, src=OUT):
    im = Image.open(f'{src}/{name}.png').convert('RGBA')
    if im.size != (size, size):
        im = im.resize((size, size), Image.LANCZOS)
    p = os.path.join(ART, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    im.save(p, 'WEBP', quality=q, method=6)
    written.append((rel, os.path.getsize(p)))


for t in (0, 1):
    for f in range(4):
        save(f'tunneler@{t}-f{f}', f'bots/tunneler@{t}-f{f}.webp', 256)
    for d in 'snew':
        save(f'portal-{d}@{t}', f'buildings/portal-{d}@{t}.webp', 512)
for d in 'snew':
    save(f'portal-{d}-sealed', f'buildings/portal-{d}-sealed.webp', 512)
for g in (1, 2):
    save(f'spoil-{g}', f'buildings/spoil-{g}.webp', 256)
for tod in ('morning', 'evening', 'night'):
    for t in (0, 1):
        for f in range(4):
            save(f'tunneler@{t}-f{f}', f'tod/{tod}/bots/tunneler@{t}-f{f}.webp', 256, src=f'{OUT}/{tod}')
    for d in 'snew':
        for t in (0, 1):
            save(f'portal-{d}@{t}', f'tod/{tod}/buildings/portal-{d}@{t}.webp', 512, src=f'{OUT}/{tod}')
        save(f'portal-{d}-sealed', f'tod/{tod}/buildings/portal-{d}-sealed.webp', 512, src=f'{OUT}/{tod}')
    for g in (1, 2):
        save(f'spoil-{g}', f'tod/{tod}/buildings/spoil-{g}.webp', 256, src=f'{OUT}/{tod}')
total = sum(n for _, n in written)
print(f'{len(written)} files, {total // 1024} KB')

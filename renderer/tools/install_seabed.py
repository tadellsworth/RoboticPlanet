"""Writes the sea floor's art (tools/render_seabed.sh) into the game as WebP. Run from renderer/:
    python3 tools/install_seabed.py [<rendered dir>] [<game>/art]
  biomes/seafloor/<ground|rock|fertile>.webp, cliff.webp, drifts.webp (grey), plant-<1..6>.webp, <boulder|ore|crystal>-<1..3>.webp
  and the -glow pictures of those that shine, bits.webp. art/art-manifest.js (seafloorSet) lists them.
"""
import os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'out', 'seabed')
DST = os.path.join(sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, '..', 'art'), 'biomes', 'seafloor')
os.makedirs(DST, exist_ok=True)
Q = {'ground': 74, 'drifts': 62, 'rock': 74, 'fertile': 78, 'cliff': 86, 'bits': 84}      # (what is shown largest, a little better)
total = 0
for k in ['ground', 'drifts', 'rock', 'fertile', 'cliff', 'bits'] + [f'plant-{v}' for v in range(1, 7)] + [f'{k}-{v}' for k in ('boulder', 'ore', 'crystal') for v in (1, 2, 3)]:
    for g in ('', '-glow'):
        f = os.path.join(SRC, f'{k}{g}.png')
        if not os.path.exists(f):
            continue
        im = Image.open(f)
        im = im.convert('RGB' if k in ('ground', 'drifts', 'rock', 'fertile', 'cliff') else 'RGBA')
        out = os.path.join(DST, f'{k}{g}.webp')
        im.save(out, 'WEBP', quality=Q.get(k, 84), method=6)
        total += os.path.getsize(out)
        print(f'{k}{g}.webp', im.size, f'{os.path.getsize(out) / 1024:.1f} KB')
print(f'{total / 1024:.0f} KB in all')

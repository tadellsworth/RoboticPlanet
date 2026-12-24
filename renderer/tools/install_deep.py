"""Writes the art of the Grey Sound's deep places (tools/render_deep.sh) into the game as WebP. Run from renderer/:
    python3 tools/install_deep.py [<rendered dir>] [<game>/art]
  sea/deep-wall, deep-face, deep-top, bridge-5, bridge-3, cave-floor, cave-drip-1..3, cave-lamp, vent, vent-glow; sea/sea-art.js lists them.
"""
import os, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sea_list import add

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'out', 'deep'), 'done')
DST = os.path.join(sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, '..', 'art'), 'sea')
# name: [the size it's kept at (None: as it is), quality]
ART = {'deep-wall': (None, 72), 'deep-face': (None, 74), 'deep-top': ((512, 512), 74), 'bridge-5': (None, 78), 'bridge-3': (None, 78), 'cave-floor': (None, 72), 'cave-lamp': ((160, 160), 86),
       'vent': ((272, 288), 86), 'vent-glow': ((136, 144), 80), **{f'cave-drip-{v}': ((160, 112), 84) for v in (1, 2, 3)}}
total = 0
for k, (size, q) in ART.items():
    im = Image.open(os.path.join(SRC, k + '.png'))
    if size:
        p = im.convert('RGBa').resize(size, Image.LANCZOS).convert('RGBA')
        im = p
    out = os.path.join(DST, k + '.webp')
    im.save(out, 'WEBP', quality=q, method=6)
    total += os.path.getsize(out)
    print(k, im.size, f'{os.path.getsize(out) / 1024:.1f} KB')
add(DST, {k: [0, 0, 0, 0] for k in ART})
print(f'{total / 1024:.0f} KB in all')

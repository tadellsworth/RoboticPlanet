"""Writes the battle leftovers' sprites (ART_GUIDE Batch 62: the owner's picks, scrap C "Fallen machines", bones A
"Bleached skeleton", stumps C "Regrowth") into the game's art folder as WebP, from the finished renders
(tools/render_leftovers.sh, then post/leftovers_post.py: half size, the -team masks). Run from renderer/:
    python3 tools/install_leftovers.py <finished dir> [<game>/art]

  scars/scrap-<bits|hull|wreck>-<n>.webp, -team.webp   a fallen robot, team-neutral; the mask (white, its alpha where the
                                                       colony's paint shows) the game tints with the owner's colour
  scars/scrap-rubble-<n>.webp, scrap-cut-<n>.webp      a building's rubble; a stripped (salvaged) frame
  scars/bones-<k>-<n>.webp                             a skeleton: k 0 small (fox, hare), 1 deer, 2 bison
  biomes/<b>/stump-<1|2|3|log>-<g>.webp                a charcoal stump (or log) of the biome's tree family at regrowth
                                                       stage g: 1 bare, 2 sprouting, 3 leafing out
All 256 x 256, the ground point in the middle, lit from the upper left (drawn unrotated). The healing ground's carpet is
made by terrain/heal_carpet.py.
"""
import glob, os, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1]
ART = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, '..', 'art')
os.makedirs(os.path.join(ART, 'scars'), exist_ok=True)
n = 0
for f in sorted(glob.glob(os.path.join(SRC, '*.png'))):
    name = os.path.basename(f)[:-4]
    im = Image.open(f).convert('RGBA')
    if name.endswith('-team'):  # (the mask in the alpha, so the game can tint it without reading pixels)
        m = np.asarray(im.convert('L'))
        im = Image.fromarray(np.dstack([np.full(m.shape + (3,), 255, np.uint8), m]), 'RGBA')
    if name.startswith('stump-'):
        _, b, rest = name.split('-', 2)
        out = os.path.join(ART, 'biomes', b, f'stump-{rest}.webp')
    else:
        out = os.path.join(ART, 'scars', name + '.webp')
    im.save(out, quality=88, method=6, exact=name.endswith('-team'))
    n += 1
print('installed', n)

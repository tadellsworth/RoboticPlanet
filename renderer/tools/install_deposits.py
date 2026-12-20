"""Writes the biomes' Boulder, Ore vein and Crystal cluster (ART_GUIDE Batch 64) into the game's art folder as WebP, from
the finished renders (tools/render_deposits.sh). Run from renderer/:
    python3 tools/install_deposits.py <finished dir> [<game>/art]

  resources/<boulder|ore|crystal>.webp, <ore|crystal>-glow.webp   the Desert's set, also every other biome's fallback
  biomes/<b>/<boulder|ore|crystal>.webp, <key>-glow.webp          each other biome's own (a glow only where it has one:
                                                                  Ore and Crystal everywhere, the Boulder on the Bloom
                                                                  and in the Hollow)
All 256 x 256 (one tile), the deposit in the middle; art/art-manifest.js (depositSet) lists them.
"""
import glob, os, re, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1]
ART = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, '..', 'art')
n = 0
for f in sorted(glob.glob(os.path.join(SRC, '*.png'))):
    m = re.fullmatch(r'(boulder|ore|crystal)-([a-z]+)(-glow)?\.png', os.path.basename(f))
    if not m:
        continue
    k, b, glow = m.group(1), m.group(2), m.group(3) or ''
    dst = os.path.join(ART, 'resources', f'{k}{glow}.webp') if b == 'desert' else os.path.join(ART, 'biomes', b, f'{k}{glow}.webp')
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    Image.open(f).convert('RGBA').save(dst, 'WEBP', quality=90, method=6)
    n += 1
print(f'{n} images written')

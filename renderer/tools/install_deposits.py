"""Writes the biomes' Boulder, Ore vein, Crystal cluster (ART_GUIDE Batch 64), Uranium (Batch 70) and Titanium (Batch 71) into the game's art folder as
WebP, from the finished renders (tools/render_deposits.sh, tools/render_uranium.sh, tools/render_titanium.sh). Run from renderer/:
    python3 tools/install_deposits.py <finished dir> [<game>/art]

  resources/<boulder|ore|crystal>.webp, <ore|crystal>-glow.webp   the Desert's set, also every other biome's fallback
  biomes/<b>/<boulder|ore|crystal>.webp, <key>-glow.webp          each other biome's own (a glow only where it has one:
                                                                  Ore and Crystal everywhere, the Boulder on the Bloom
                                                                  and in the Hollow)
  resources/uranium-<left>.webp, uranium-<left>-glow.webp         Uranium with 4, 3, 2 or 1 left; its light is the same in
  biomes/<b>/uranium-<left>.webp                                  every biome but the Bloom and the Hollow (their caps'
                                                                  light is in it), so only those two have a -glow of their own
  resources/titanium-<left>.webp, titanium-<left>-glow.webp       Titanium with 4, 3, 2 or 1 quarters left, and its light, in
  biomes/<b>/titanium-<left>.webp, titanium-<left>-glow.webp      every biome (lunar: Argos and the space maps)
All 256 x 256 (one tile), the deposit in the middle; art/art-manifest.js (depositSet) lists them.
"""
import glob, os, re, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1]
ART = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, '..', 'art')
n = 0
for f in sorted(glob.glob(os.path.join(SRC, '*.png'))):
    m = re.fullmatch(r'(boulder|ore|crystal|(?:uranium|titanium)-[1-4])-([a-z]+)(-glow)?\.png', os.path.basename(f))
    if not m:
        continue
    k, b, glow = m.group(1), m.group(2), m.group(3) or ''
    if k.startswith('uranium') and (b == 'lunar' or (glow and b not in ('desert', 'alien', 'hollow'))):
        continue
    dst = os.path.join(ART, 'resources', f'{k}{glow}.webp') if b == 'desert' else os.path.join(ART, 'biomes', b, f'{k}{glow}.webp')
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    Image.open(f).convert('RGBA').save(dst, 'WEBP', quality=90, method=6)
    n += 1
print(f'{n} images written')

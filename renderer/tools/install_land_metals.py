"""Puts the finished Uranium and Titanium of the land (post/land_metals.py: <resource>-<biome>-<which>-<left>[-glow].webp) into the game's art:
    python3 tools/install_land_metals.py <finished dir> [<game>/art]
  biomes/<biome>/<resource>-<left>-<which>[-glow].webp (LAND_METAL_ART in art/art-manifest.js), beside the old <resource>-<left>.webp"""
import glob, os, re, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, ART = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, '..', 'art')
n, size = 0, {}
for f in sorted(glob.glob(os.path.join(SRC, '*.webp'))):
    m = re.fullmatch(r'(uranium|titanium)-([a-z]+)-([123])-([1234])(-glow)?\.webp', os.path.basename(f))
    if not m:
        continue
    k, b, v, left, g = m.groups()
    os.makedirs(os.path.join(ART, 'biomes', b), exist_ok=True)
    shutil.copyfile(f, os.path.join(ART, 'biomes', b, f'{k}-{left}-{v}{g or ""}.webp'))
    n += 1
    size[k] = size.get(k, 0) + os.path.getsize(f)
print(n, 'pictures,', ', '.join(f'{k} {s / 1024:.0f} KB' for k, s in size.items()))

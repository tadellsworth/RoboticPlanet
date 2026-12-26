"""Puts the finished realistic deposits (post/land_deposits.py: <key>-<biome>-<v>[-glow|-rich].webp) into the game's art, beside the old ones:
    python3 tools/install_land_deposits.py <finished dir> [<game>/art]
  resources/<key>-<v>[-glow|-rich].webp for the Desert, biomes/<b>/<key>-<v>[-glow|-rich].webp for the rest (landResSet in art/art-manifest.js)"""
import glob, os, re, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, ART = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, '..', 'art')
n = size = 0
for f in sorted(glob.glob(os.path.join(SRC, '*.webp'))):
    m = re.fullmatch(r'(boulder|ore|crystal)-([a-z]+)-([123])(-glow|-rich)?\.webp', os.path.basename(f))
    if not m:
        continue
    k, b, v, g = m.group(1), m.group(2), m.group(3), m.group(4) or ''
    shutil.copyfile(f, os.path.join(ART, 'resources' if b == 'desert' else f'biomes/{b}', f'{k}-{v}{g}.webp'))
    n += 1
    size += os.path.getsize(f)
print(f'{n} pictures, {size / 1024:.0f} KB')

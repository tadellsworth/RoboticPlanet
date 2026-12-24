"""The ocean floor's litter into the game: python3 tools/install_seafloor.py <renders> <../art/sea>
Reads what tools/render_seafloor.sh renders and writes sea-wreck-<kind>-<n>@<0|1> (192 px, a robot's frame) and sea-pod-fall, sea-pod-down (256 px; the
list in art/sea/sea-art.js says where each stands and where its beacon is: [across, down] in parts of the picture)."""
import glob, json, os, sys
from PIL import Image
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(HERE, 'tools'))
from sea_list import add
D, OUT = sys.argv[1].rstrip('/'), sys.argv[2]; NEW = {}
for f in sorted(glob.glob(f'{D}/wreck-*@[01].png')):
    n = 'sea-' + os.path.basename(f)[:-4]; Image.open(f).convert('RGBA').resize((192, 192), Image.LANCZOS).save(f'{OUT}/{n}.webp', quality=82, method=6, alpha_quality=88); NEW[n] = 1
for v in ('fall', 'down'):
    Image.open(f'{D}/pod-{v}.png').convert('RGBA').save(f'{OUT}/sea-pod-{v}.webp', quality=84, method=6, alpha_quality=88)
    M = json.load(open(f'{D}/pod-{v}.geom.json'))['marks']; NEW[f'sea-pod-{v}'] = {k: [round(M[k][0], 4), round(M[k][1], 4)] for k in ('foot', 'beacon')}
add(OUT, NEW); print(len(NEW), 'pictures,', sum(os.path.getsize(f'{OUT}/{k}.webp') for k in NEW) // 1024, 'KB')

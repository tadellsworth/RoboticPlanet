"""The Geode's animals (b/geode_moth.js and b/geode_crab.js, look A of each: the owner's picks) into the game:
python3 tools/install_geode_life.py <renders> <../art/geode>     (js/geode-life-ui.js draws them)
Sixteen pictures of each, seen from straight above and heading right, go in one picture, four by four, 192 px each:
  life-moth, life-walk, life-eat   and -shade: its shadow, soft, 96 px each
Then it adds them to the list of pictures, geode-art.js."""
import json, os, re, sys, numpy as np
from PIL import Image, ImageFilter
D, OUT = sys.argv[1], sys.argv[2]
def small(a, n): return np.stack([np.asarray(Image.fromarray(a[..., i]).resize((n, n), Image.LANCZOS)) for i in range(a.shape[2])], 2).clip(0, 1) # (premultiplied)
def read(n, mode): return np.asarray(Image.open(f'{D}/{n}.png').convert(mode)).astype('float32') / 255
def sheet(cells):
    n = cells[0].shape[0]; o = np.zeros((n * 4, n * 4, cells[0].shape[2]), 'float32')
    for k, c in enumerate(cells): o[k // 4 * n:k // 4 * n + n, k % 4 * n:k % 4 * n + n] = c
    return o
L = open(f'{OUT}/geode-art.js').read(); m = re.search(r'window\.GEODE_ART = (\{.*\});', L); names = json.loads(m[1])
for kind, soft in (('moth', 5), ('walk', 2.2), ('eat', 2.2)):
    C, S = [], []
    for k in range(16):
        c, a = read(f'{kind}{k:02d}.col', 'RGB'), read(f'{kind}{k:02d}.mask', 'L')[..., None]; C.append(small(np.dstack([c * a, a]), 192))
        s = Image.fromarray((small(a, 96)[..., 0] * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(soft * 96 / 192)); S.append(np.asarray(s).astype('float32')[..., None] / 255)
    o, s = sheet(C), sheet(S); a = o[..., 3:]; rgb = np.where(a > 1 / 255, o[..., :3] / np.maximum(a, 1 / 255), 0).clip(0, 1)
    Image.fromarray((np.dstack([rgb, a]) * 255 + .5).astype('uint8'), 'RGBA').save(f'{OUT}/life-{kind}.webp', quality=86, method=6, alpha_quality=92)
    Image.fromarray((np.dstack([np.zeros(s.shape[:2] + (3,), 'float32'), s]) * 255 + .5).astype('uint8'), 'RGBA').save(f'{OUT}/life-{kind}-shade.webp', quality=40, method=6, alpha_quality=80)
    names[f'life-{kind}'] = names[f'life-{kind}-shade'] = 1
open(f'{OUT}/geode-art.js', 'w').write(L[:m.start(1)] + json.dumps({n: names[n] for n in sorted(names)}) + L[m.end(1):])
print({n: os.path.getsize(f'{OUT}/{n}.webp') // 1024 for n in names if n.startswith('life-')}, 'KB')

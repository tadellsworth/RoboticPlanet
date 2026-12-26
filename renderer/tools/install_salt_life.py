"""The Salt Mirror's animals (b/salt_bird.js look a and b/salt_shrimp.js look c: the owner's picks) into the game:
python3 tools/install_salt_life.py <renders> <../art/salt>     (js/salt-life-ui.js draws them)
  life-stand   the flamingo standing: 58 cells of 224 px (8 units, its feet .8996 down), ten across, in the order of STAND below
  life-go      running up into the air (16), then coming down (12): 28 cells of 256 px (10.8 units, its body in the middle), seven across
  life-fly     flying: eight pictures of a wing beat across, nine ways down (from up the screen, by the right, to down it), 224 px
  life-stand-far, life-go-far   what the water shows of the first two, half the size, bluer and a little wavy
  life-shade   its shadow, straight down and going right, 4 x 2 cells of 96 px
  life-shrimp, life-shrimp-shade   the shrimp swimming, straight down and going right: 4 x 4 cells of 192 and 96 px
Then it adds them to the list of pictures, salt-art.js."""
import json, os, re, sys, numpy as np
from PIL import Image, ImageFilter
D, OUT = sys.argv[1], sys.argv[2]
STAND = [f'{n}{k:02d}' for n, a, b in (('look', 0, 6), ('down', 1, 8), ('feed', 0, 7), ('walk', 0, 11), ('wade', 0, 11), ('rest', 1, 7), ('turn', 0, 3)) for k in range(a, b + 1)]
GO = [f'take{k:02d}' for k in range(16)] + [f'land{k:02d}' for k in range(12)]
def read(n, mode): return np.asarray(Image.open(f'{D}/{n}.png').convert(mode)).astype('float32') / 255
def small(a, n): return a if a.shape[0] == n else np.stack([np.asarray(Image.fromarray(a[..., i]).resize((n, n), Image.LANCZOS)) for i in range(a.shape[2])], 2).clip(0, 1)
def cell(name, n): c, a = read(name + '.col', 'RGB'), read(name + '.mask', 'L')[..., None]; return small(np.dstack([c * a, a]), n) # (premultiplied)
def shade(name, n, soft): return np.asarray(Image.fromarray((small(read(name + '.mask', 'L')[..., None], n)[..., 0] * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(soft))).astype('float32')[..., None] / 255
def sheet(cells, across):
    n = cells[0].shape[0]; o = np.zeros((n * -(-len(cells) // across), n * across, cells[0].shape[2]), 'float32')
    for k, c in enumerate(cells): y, x = k // across * n, k % across * n; o[y:y + n, x:x + n] = c
    return o
names = {}
def save(name, o, q, aq=90):
    if o.shape[2] == 1: o = np.dstack([np.zeros(o.shape[:2] + (3,), 'float32'), o])
    a = o[..., 3:]; rgb = np.where(a > 1 / 255, o[..., :3] / np.maximum(a, 1 / 255), 0).clip(0, 1)
    Image.fromarray((np.dstack([rgb, a]) * 255 + .5).astype('uint8'), 'RGBA').save(f'{OUT}/{name}.webp', quality=q, method=6, alpha_quality=aq); names[name] = 1
def water(c):
    """What still water shows: a little bluer, and each line of it a little to one side."""
    n = c.shape[0]; o = c.copy(); o[..., :3] = o[..., :3] * .74 + np.array([110, 158, 212.]) / 255 * .26 * o[..., 3:]
    for y in range(n): o[y] = np.roll(o[y], int(round(np.sin(y / n * 44) * 1.15 * min(1, y / n * 4))), 0)
    return o
save('life-stand', sheet([cell(n, 224) for n in STAND], 10), 84); save('life-stand-far', sheet([water(cell(n + '-m', 112)) for n in STAND], 10), 72, 80)
save('life-go', sheet([cell(n, 256) for n in GO], 7), 84); save('life-go-far', sheet([water(cell(n + '-m', 128)) for n in GO], 7), 72, 80)
save('life-fly', sheet([cell(f'fly{d}{k}', 224) for d in range(9) for k in range(8)], 8), 84); save('life-shade', sheet([shade(f'shade{k}', 96, 1.6) for k in range(8)], 4), 40, 80)
save('life-shrimp', sheet([cell(f'swim{k:02d}', 192) for k in range(16)], 4), 86, 92); save('life-shrimp-shade', sheet([shade(f'swim{k:02d}', 96, 1.8) for k in range(16)], 4), 40, 80)
L = open(f'{OUT}/salt-art.js').read(); m = re.search(r'window\.SALT_ART = (\{.*\});', L); had = json.loads(m[1]); had.update(names)
open(f'{OUT}/salt-art.js', 'w').write(L[:m.start(1)] + json.dumps({n: had[n] for n in sorted(had)}) + L[m.end(1):])
print({n: os.path.getsize(f'{OUT}/{n}.webp') // 1024 for n in names}, 'KB')

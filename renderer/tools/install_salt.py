"""The Salt Mirror's pictures into the game: python3 tools/install_salt.py <renders> <../art/salt>   (js/salt-ui.js draws them)
  wet-1..4, dry-1..4, soil, white, sky, cloud, ring, crack-1..4, trail-1..3   the ground and what it shows (terrain/terrain_salt.py)
  brine-1..3                  the water in a hole, 4 x 4 tiles for a hole 2 wide
  break                       the crust breaking, ten steps of it (across) and three kinds (down), 3.6 x 3.6 tiles for a hole 2 wide; the last step is how it stays
  rock-1..4, cactus-1..4      what stands on the firm ground, with its shadow: 4 x 4.2 and 5 x 4.8 tiles; -far: what the water shows of it, 4 and 3 x 8
and salt-art.js: the list of them."""
import json, os, sys
import numpy as np
from PIL import Image, ImageFilter
D, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True); names = {}
def rgb(n): return np.asarray(Image.open(f'{D}/{n}.png').convert('RGB')).astype('float32')
def grey(n): return np.asarray(Image.open(f'{D}/{n}.png').convert('L')).astype('float32') / 255
def blur(a, r): return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype('float32') / 255
def save(name, im, q, **o): im.save(f'{OUT}/{name}.webp', quality=q, method=6, **o); names[name] = 1
def put(name, c, a, q=82): save(name, Image.fromarray((np.dstack([c.clip(0, 255), a.clip(0, 1) * 255]) + .5).astype('uint8'), 'RGBA'), q, alpha_quality=88)
def cut(n):
    """A render with its shadow in the alpha."""
    c, m, s = rgb(n + '.col'), blur(grey(n + '.mask'), .6), grey(n + '.shade'); H, W = m.shape; yy, xx = np.mgrid[0:H, 0:W]; e = np.clip(np.minimum.reduce([xx, yy, W - 1 - xx, H - 1 - yy]) / W / .08, 0, 1)
    s = blur(np.where(m > .5, 0, s), W / 260) * e * e * (3 - 2 * e); A = 1 - (1 - m) * (1 - s * .55); return (c * m[..., None] + np.array([26, 40, 66.]) * (A - m)[..., None]) / np.maximum(A, 1e-3)[..., None], A
for n in ('soil', 'white', 'sky'): save(n, Image.open(f'{D}/{n}.png').convert('RGB'), 80)
for n, q in [(f'{w}-{k}', 62) for w in ('wet', 'dry') for k in (1, 2, 3, 4)] + [('cloud', 78), ('ring', 74)] + [(f'crack-{k}', 78) for k in (1, 2, 3, 4)] + [(f'trail-{k}', 80) for k in (1, 2, 3)] + [(f'brine-{k}', 80) for k in (1, 2, 3)]:
    save(n, Image.open(f'{D}/{n}.png').convert('RGBA'), q, alpha_quality=70 if q < 70 else 84)
for c in ('rock', 'cactus'):
    for k in (1, 2, 3, 4): put(f'{c}-{k}', *cut(f'{c}-{k}')); put(f'{c}-{k}-far', rgb(f'{c}-{k}-far.mirror'), blur(grey(f'{c}-{k}-far.mirmask'), .5), 76)
C = np.zeros((3 * 288, 10 * 288, 3), 'float32'); A = np.zeros(C.shape[:2], 'float32')
for n in range(3):
    for k in range(10): c, a = cut(f'hole-{n + 1}-{k}'); r = np.s_[n * 288:n * 288 + 288, k * 288:k * 288 + 288]; C[r] = c[16:304, 16:304]; A[r] = a[16:304, 16:304]
put('break', C, A, 80)
for n in ('life-stand', 'life-stand-far', 'life-go', 'life-go-far', 'life-fly', 'life-shade', 'life-shrimp', 'life-shrimp-shade'): # (its animals: install_salt_life.py)
    if os.path.exists(f'{OUT}/{n}.webp'): names[n] = 1
open(f'{OUT}/salt-art.js', 'w').write("'use strict';\n/* The Salt Mirror's pictures (renderer/tools/install_salt.py writes this list; js/salt-ui.js reads it). */\nwindow.SALT_ART = " + json.dumps({n: names[n] for n in sorted(names)}) + ';\n')
print({n: os.path.getsize(f'{OUT}/{n}.webp') // 1024 for n in names}, sum(os.path.getsize(f'{OUT}/{n}.webp') for n in names) // 1024, 'KB')

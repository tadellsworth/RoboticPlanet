"""The sea's own deposits and plants, finished: python3 post/ocean/sea_deposits.py <dir> <name ...>   (names: boulder-1 ... crystal-3, plant-1 ... plant-6)
Each is rendered twice (b/sea_deposits.js, b/seabed.js): <name>.day.beauty.png in plain light and <name>.deep.beauty.png as it must look on
the dark bed. The game lays the first in the ground, which the water's teal light then darkens and a lamp lights up, and adds
the second picture over it (drawResGlow, drawPlantGlow). So that second one is what is missing: the deep look less what
the water leaves of the first; and together they are the render exactly.
  <name>.png (128; a plant's 256) the picture in the ground, with its shadow;   <name>-glow.png (224; 192) what is added"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

d = sys.argv[1]
SEA = np.array([.14, .37, .45], np.float32)          # the light down there (SEA_BED.amb in js/ocean-bed-ui.js)
DARK = {'boulder': .62, 'ore': .5, 'crystal': .45, 'plant': .8}     # how much of the day picture goes in the ground (a lamp on it adds the more the more there is)
HALO = {'ore': ([1, .42, .14], .20), 'crystal': ([.5, .34, 1], .34), 'plant-4': ([.3, .9, .82], .3), 'plant-5': ([.2, .8, .85], .12)}   # the soft light round what shines


def read(n):
    a = np.asarray(Image.open(f'{d}/{n}.png').convert('RGBA')).astype(np.float32) / 255
    a[..., :3] *= a[..., 3:]
    return a


def size(a, n): return np.stack([np.asarray(Image.fromarray(a[..., k]).resize((n, n), Image.LANCZOS)) for k in range(a.shape[-1])], -1).clip(0, 1)


def save(prem, al, f):
    rgb = np.where(al > 1 / 255, prem / np.maximum(al, 1e-4), 0).clip(0, 1)
    Image.fromarray((np.concatenate([rgb, al], -1) * 255 + .5).astype(np.uint8), 'RGBA').save(f)


for n in sys.argv[2:]:
    kind = n.split('-')[0]
    day, deep = read(n + '.day.beauty'), read(n + '.deep.beauty')
    day[..., :3] *= DARK[kind]
    add = (deep[..., :3] - day[..., :3] * SEA).clip(0, 1)
    if n in HALO or kind in HALO:
        c, k = HALO.get(n) or HALO[kind]
        hot = (deep[..., :3].max(-1) - deep[..., :3].min(-1)).clip(0, 1) * (deep[..., :3].max(-1) > .35)   # (what is bright and coloured shines)
        w = add.shape[0] / 768
        g = nd.gaussian_filter(hot, 14 * w) * .6 + nd.gaussian_filter(hot, 40 * w) * 1.0
        add = 1 - (1 - add) * (1 - g[..., None] * np.array(c) * k)
        y, x = np.mgrid[0:add.shape[0], 0:add.shape[1]] / add.shape[0] * 2 - 1                              # (and is gone before the picture's edge)
        add *= (1 - ((np.maximum(abs(x), abs(y)) - .86) / .14).clip(0, 1))[..., None]
    b = size(day, 256 if kind == 'plant' else 128); save(b[..., :3], b[..., 3:], f'{d}/{n}.png')
    add = size(add, 192 if kind == 'plant' else 224); save(add, add.max(-1, keepdims=True), f'{d}/{n}-glow.png')
    print('finished', n)

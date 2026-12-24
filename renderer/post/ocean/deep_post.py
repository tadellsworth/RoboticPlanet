"""Finishes the deep places' renders (b/seadeep.js, terrain/terrain_seadeep.py) for the game: python3 post/ocean/deep_post.py <dir>
Reads <name>.beauty.png and .glow.png, writes <dir>/done/<name>.png, half the size:
  deep-wall    1536 x 372  the trench's wall, 96 px a tile, gone at its foot (the water there is black, js/ocean-deep-ui.js)
  deep-face    1536 x 136  a cave's dry rock face
  deep-top     768 x 768   bare sea rock from above, over 8 x 8 tiles, seamless both ways
  bridge-5, -3  576, 384 x 768  a natural bridge and its flanks, which end in nothing
  vent, vent-glow  the chimneys (their own light at night), and the light of their cracks and mouths alone, to beat
  cave-lamp    a work lamp, alight; cave-drip-1..3  stalagmites; cave-floor  the floor (512, over 4 x 4 tiles)
"""
import os
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

d = sys.argv[1]
os.makedirs(f'{d}/done', exist_ok=True)


def read(n):
    a = np.asarray(Image.open(f'{d}/{n}.png').convert('RGBA')).astype(np.float32) / 255
    a[..., :3] *= a[..., 3:]                                       # (worked on with the see-through already in the colour)
    h, w = a.shape[0] // 2, a.shape[1] // 2
    return a[:h * 2, :w * 2].reshape(h, 2, w, 2, 4).mean((1, 3))


def save(a, n):
    k = a[..., 3:]
    a = np.concatenate([np.where(k > 1e-4, a[..., :3] / np.maximum(k, 1e-4), 0), k], -1).clip(0, 1)
    Image.fromarray((a * 255 + .5).astype(np.uint8), 'RGBA').save(f'{d}/done/{n}.png')
    print(n, a.shape[1], 'x', a.shape[0])


def ramp(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def dim(a, k, g=1.0):
    """Darker by k, with more (g over 1) or less between its lights and darks."""
    rgb = a[..., :3] / np.maximum(a[..., 3:], 1e-4)
    a[..., :3] = (rgb.clip(0, 1) ** g) * k * a[..., 3:]
    return a


# the trench's wall: the top trimmed to where the rock begins, then darker and thinner all the way down
a = dim(read('wall.beauty'), 0.70, 1.35)[12:]
y = np.arange(a.shape[0], dtype=np.float32)[:, None, None] / 96                       # tiles down
a[..., :3] *= 0.16 + 0.84 * np.exp(-y / 1.55)
wave = nd.gaussian_filter(np.random.default_rng(5).normal(size=a.shape[:2]), (26, 40), mode='wrap')
a *= 1 - ramp(2.1, 3.7, y + (wave / wave.std() * 0.22)[..., None])
save(a, 'deep-wall')
save(dim(read('face.beauty'), 0.86, 1.25)[8:], 'deep-face')
a = dim(read('top.beauty'), 0.95, 1.3)[..., :3]                                      # (its ninth row of tiles fades into the first)
t = ramp(0.0, 1.0, np.arange(96, dtype=np.float32) / 95)[:, None, None]
a[:96] = a[768:864] * (1 - t) + a[:96] * t
save(np.concatenate([a[:768], np.ones((768, 768, 1), np.float32)], -1), 'deep-top')
for n in (5, 3):
    a = dim(read(f'bridge{n}.beauty'), 1.0, 1.35)
    x = np.arange(a.shape[1], dtype=np.float32) / 96
    a *= ramp(0, 0.2, np.minimum(x, x[::-1]))[None, :, None]
    save(a, f'bridge-{n}')

# what shines
for src, n, box in (('smoker', 'vent', (52, 40, 460, 472)), ('lamp', 'cave-lamp', None)):
    a, g = read(src + '.beauty'), read(src + '.glow')
    gl = g[..., :3]
    halo = 0.8 * nd.gaussian_filter(gl, (2.2, 2.2, 0)) + 0.9 * nd.gaussian_filter(gl, (9, 9, 0))
    if src == 'lamp':
        halo = halo * 0.5 + 0.55 * nd.gaussian_filter(gl, (19, 19, 0))
        a[..., :3] += halo * (1 - 0.6 * a[..., 3:])                                      # (a haze in the water, less of it over the lamp itself)
        a[..., 3] = np.maximum(a[..., 3], halo.max(-1)).clip(0, 1)
        c = a.shape[1] // 2
        a = a[60:400, c - 170:c + 170]
        im = a
    else:
        # (the rock itself is black, and what light it gets is the sea's: only its cracks are red)
        hot = nd.gaussian_filter(gl.max(-1), 1.2)[..., None].clip(0, 0.5) * 2
        y = (a[..., :3] * [0.45, 0.4, 0.15]).sum(-1, keepdims=True)
        rock = (0.36 * a[..., :3] + 0.64 * y * [0.86, 1.02, 1.06]) * 1.05
        a[..., :3] = a[..., :3] * hot + rock * (1 - hot)
        a[..., :3] += halo * 0.24 * a[..., 3:]
        im = a[box[1]:box[3], box[0]:box[2]]
        light = np.concatenate([halo + gl, (halo + gl).max(-1, keepdims=True)], -1).clip(0, 1)[box[1]:box[3], box[0]:box[2]]
        save(light, 'vent-glow')
    save(im, n)
for v in (1, 2, 3):
    a = dim(read(f'drip-{v}.beauty'), 0.82, 1.15)
    save(a[140:420, 56:456], f'cave-drip-{v}')
Image.open(f'{d}/cave-floor.png').convert('RGB').save(f'{d}/done/cave-floor.png')

"""Finish the Uranium deposit's renders (b/deposits.js, ART_GUIDE Batch 70): as post/resource_post.py (a 256 px day sprite with
a touch of its glow, and its night glow map at 0.4), plus the faint green glow on the ground round the rock that the
drawing in code has, under the day sprite and in the night map.

    python3 post/uranium_post.py <dir> uranium-<left>-<biome> [...]
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

DAY, GROUND, GK = 0.16, 0.26, 0.4   # the glow added by day, the ground glow's strength, the night map's strength
LIME = np.array([157, 255, 58], np.float32) / 255
NIGHT = np.array([.62, .9, .3], np.float32)   # the shards' light at night a full lime (the pale green washed out white over the blue night)
d = sys.argv[1]


def load(p):
    return np.asarray(Image.open(p).convert('RGBA')).astype(np.float32) / 255


def down(a):
    return a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2, a.shape[2]).mean((1, 3))


def bloom(gl):
    im = Image.fromarray((gl * 255).astype(np.uint8))
    b = [np.asarray(im.filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255 for r in (3.5, 11)]
    return np.clip(gl + 0.9 * b[0] + 1.1 * b[1], 0, 1)


def save(rgb, a, p):
    Image.fromarray((np.concatenate([np.clip(rgb, 0, 1), a], -1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(p)


y, x = np.mgrid[0:512, 0:512].astype(np.float32)
edge = np.clip(1 - np.sqrt(((x - 256) / 236) ** 2 + ((y - 262) / 214) ** 2), 0, 1)
for n in sys.argv[2:]:
    b, g = load(f'{d}/{n}.beauty.png'), load(f'{d}/{n}.glow.png')
    a, gl = b[..., 3:4], g[..., :3] * g[..., 3:4]
    shards = int(n.split('-')[1]) + 1
    disc = (np.minimum(1, edge * 1.7) ** 1.4 * (0.45 + 0.11 * shards) * GROUND)[..., None]   # (fewer shards, less light)
    prem = np.clip(b[..., :3] * a + bloom(gl) * DAY * a, 0, 1) + LIME * disc * (1 - a)
    q = down(np.concatenate([prem, a + disc * (1 - a)], -1))
    save(np.where(q[..., 3:] > 1e-4, q[..., :3] / np.maximum(q[..., 3:], 1e-4), 0), q[..., 3:], f'{d}/{n}.png')
    gn = np.where(gl[..., :1] > gl[..., 2:3], gl * NIGHT, gl)   # (the Bloom's caps keep their teal)
    h = down(np.clip(bloom(gn) + LIME * disc * 0.8, 0, 1))
    ga = np.clip(h.max(-1, keepdims=True) * GK, 0, 1)
    save(np.where(ga > 1e-4, h * GK / np.maximum(ga, 1e-4), 0), ga, f'{d}/{n}-glow.png')
    print('finished', n)

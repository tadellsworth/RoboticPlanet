"""Finish the Titanium deposit's renders (b/deposits.js, ART_GUIDE Batch 76): the day sprite at 256 px (one tile), and its light at
night. Titanium doesn't glow: the night map is the bare metal's own picture, a little deeper (the glow pass is its mask), with a
soft edge, at half strength, so the silver catches the moon. The Bloom's and the Hollow's caps keep their own light in it.

    python3 post/titanium_post.py <dir> titanium-<left>-<biome> [...]
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

GK = 0.5   # the night map's strength
d = sys.argv[1]


def load(p):
    return np.asarray(Image.open(p).convert('RGBA')).astype(np.float32) / 255


def down(a):
    return a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2, a.shape[2]).mean((1, 3))


def save(rgb, a, p):
    Image.fromarray((np.concatenate([np.clip(rgb, 0, 1), a], -1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(p)


for n in sys.argv[2:]:
    b, g = load(f'{d}/{n}.beauty.png'), load(f'{d}/{n}.glow.png')
    a, gl = b[..., 3:4], g[..., :3] * g[..., 3:4]
    q = down(np.concatenate([b[..., :3] * a, a], -1))
    save(np.where(q[..., 3:] > 1e-4, q[..., :3] / np.maximum(q[..., 3:], 1e-4), 0), q[..., 3:], f'{d}/{n}.png')
    metal = gl.min(-1, keepdims=True) > 0.9
    lit = np.where(metal, b[..., :3] ** 1.35, gl)
    soft = np.asarray(Image.fromarray((np.clip(lit, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9))).astype(np.float32) / 255
    h = down(np.clip(lit + 0.35 * soft, 0, 1))
    ga = np.clip(h.max(-1, keepdims=True) * GK, 0, 1)
    save(np.where(ga > 1e-4, h * GK / np.maximum(ga, 1e-4), 0), ga, f'{d}/{n}-glow.png')
    print('finished', n)

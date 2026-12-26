"""Finish the land's Stone, Ore and Crystal (b/land_deposits.js): python3 post/land_deposits.py <dir> <name ...>
   names: boulder-desert-1 ... crystal-polar-3, each with <name>.beauty.png (the day) and, for Ore and Crystal, <name>.light.png (only what
   glows and what its light falls on), 1024 px a tile.
  <name>.webp        256 px, one tile: the day's picture, brought down in linear light and a touch sharpened
  <name>-glow.webp   256 px: the light alone with its soft halo, RGB its colour and alpha its strength; the game adds it at night
Nothing reaches the tile's edge: the ground of the next tile is painted over it (`faint`, RIM)."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

d, names = sys.argv[1], sys.argv[2:]
HALO = {'ore': (.10, .16), 'crystal': (.08, .20)}      # the near and the wide halo's strength
GAIN = {'ore': .70, 'crystal': .78}                    # (as strong as the game adds it at midnight)


def lin(a): return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
def enc(a): return np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 0) ** (1 / 2.4) - .055)


def down(a, n=256):
    k = a.shape[0] // n
    return a[:k * n, :k * n].reshape(n, k, n, k, -1).mean((1, 3))


y, x = np.mgrid[0:256, 0:256]
edge = np.minimum(np.minimum(x + .5, 255.5 - x), np.minimum(y + .5, 255.5 - y))
RIM = np.clip((edge - 1) / 13, 0, 1)
RIM = (RIM * RIM * (3 - 2 * RIM))[..., None]


def step(a, b, v):
    v = np.clip((v - a) / (b - a), 0, 1)
    return v * v * (3 - 2 * v)


# What is faint (a shadow on the ground, the last of the light on it) dies away long before the edge, so no tile shows as a square;
# what is solid or bright is kept to the rim.
def faint(v, a, b, far):
    w = step(1, far, edge)[..., None]
    return w + (1 - w) * step(a, b, v)

for n in names:
    b = np.asarray(Image.open(f'{d}/{n}.beauty.png').convert('RGBA')).astype(np.float32) / 255
    al = b[..., 3:]
    p = down(np.concatenate([lin(b[..., :3]) * al, al], -1))
    a = p[..., 3:]
    c = enc(np.where(a > 1e-4, p[..., :3] / np.maximum(a, 1e-4), 0))
    solid = nd.gaussian_filter(a[..., 0], 1.2)[..., None]
    soft = np.stack([nd.gaussian_filter(c[..., k] * a[..., 0], 1.0) for k in range(3)], -1) / np.maximum(nd.gaussian_filter(a[..., 0], 1.0)[..., None], 1e-3)
    c = np.clip(c + .38 * (c - soft) * np.clip(solid * 2 - 1, 0, 1), 0, 1)
    a = a * faint(a, .55, .85, 34)
    out = (np.concatenate([c, a * RIM], -1) * 255 + .5).astype(np.uint8)
    Image.fromarray(out, 'RGBA').save(f'{d}/{n}.webp', quality=90, method=6)
    k = n.split('-')[0]
    if k not in HALO:
        print('finished', n)
        continue
    g = lin(np.asarray(Image.open(f'{d}/{n}.light.png').convert('RGB')).astype(np.float32) / 255)
    g = down(g)
    near, wide = HALO[k]
    h = np.stack([nd.gaussian_filter(g[..., q], 3) * near + nd.gaussian_filter(g[..., q], 12) * wide for q in range(3)], -1)
    g = (g + h) * GAIN[k]
    g = enc(np.clip(g * faint(g.max(-1, keepdims=True), .02, .14, 52), 0, 1)) * RIM
    ga = g.max(-1, keepdims=True)
    rgb = np.where(ga > 1e-3, g / np.maximum(ga, 1e-3), 0)
    Image.fromarray((np.concatenate([rgb, ga], -1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{d}/{n}-glow.webp', quality=88, method=6)
    print('finished', n, 'glow')

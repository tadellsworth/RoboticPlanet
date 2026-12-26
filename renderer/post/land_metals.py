"""Finish the land's Uranium and Titanium (b/land_metals.js), as post/land_deposits.py does the Stone, Ore and Crystal:
    python3 post/land_metals.py <dir> <name ...>
   names: uranium-<biome>-<v>-<left> and titanium-…, each with <name>.beauty.png (the day) and <name>.light.png, 1024 px a tile.
  <name>.webp        256 px, one tile: the day's picture, brought down in linear light and a touch sharpened
  <name>-glow.webp   256 px, only with --glow: the light alone (Uranium's with its soft halo; Titanium's is the metal under the moon),
                     RGB its colour and alpha its strength; the game adds it at night
Nothing reaches the tile's edge: the ground of the next tile is painted over it (`faint`, RIM)."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

GLOW = '--glow' in sys.argv
d, *names = [a for a in sys.argv[1:] if a != '--glow']
HALO = {'uranium': (.08, .20), 'titanium': (.03, .03)}   # the near and the wide halo's strength
GAIN = {'uranium': 1.90, 'titanium': .60, 'titanium-polar': .95}   # (as strong as the game adds it at midnight; the darker steel of the snow gives less back)
SHEEN = {'titanium-polar': .18, 'titanium-tropical': .40}  # on snow and coral sand Titanium is darker: its lit faces shine more


BYTE = np.arange(256, dtype=np.float32) / 255
LIN = np.where(BYTE <= .04045, BYTE / 12.92, ((BYTE + .055) / 1.055) ** 2.4).astype(np.float32)  # (a byte of a picture as light)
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
    k = n.split('-')[0]
    b = np.asarray(Image.open(f'{d}/{n}.beauty.png').convert('RGBA'))
    al = BYTE[b[..., 3:]]
    p = down(np.concatenate([LIN[b[..., :3]] * al, al], -1))
    a = p[..., 3:]
    c = enc(np.where(a > 1e-4, p[..., :3] / np.maximum(a, 1e-4), 0))
    solid = nd.gaussian_filter(a[..., 0], 1.2)[..., None]
    soft = np.stack([nd.gaussian_filter(c[..., q] * a[..., 0], 1.0) for q in range(3)], -1) / np.maximum(nd.gaussian_filter(a[..., 0], 1.0)[..., None], 1e-3)
    c = np.clip(c + .38 * (c - soft) * np.clip(solid * 2 - 1, 0, 1), 0, 1)
    if SHEEN.get('-'.join(n.split('-')[:2])):
        L = (c * [.30, .59, .11]).sum(-1, keepdims=True)
        t = step(.38, .80, L)
        c = np.clip(c * (L * (1 - .10 * (1 - t)) + SHEEN['-'.join(n.split('-')[:2])] * t * (1 - L)) / np.maximum(L, 1e-3), 0, 1)
    a = a * faint(a, .55, .85, 34)
    Image.fromarray((np.concatenate([c, a * RIM], -1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{d}/{n}.webp', quality=88, method=5, alpha_quality=90)
    if GLOW:
        g = down(LIN[np.asarray(Image.open(f'{d}/{n}.light.png').convert('RGB'))])
        near, wide = HALO[k]
        h = np.stack([nd.gaussian_filter(g[..., q], 3) * near + nd.gaussian_filter(g[..., q], 12) * wide for q in range(3)], -1)
        g = (g + h) * GAIN.get('-'.join(n.split('-')[:2]), GAIN[k])
        g = enc(np.clip(g * faint(g.max(-1, keepdims=True), .02, .14, 52), 0, 1)) * RIM
        ga = g.max(-1, keepdims=True)
        rgb = np.where(ga > 1e-3, g / np.maximum(ga, 1e-3), 0)
        Image.fromarray((np.concatenate([rgb, ga], -1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{d}/{n}-glow.webp', quality=86, method=5, alpha_quality=90)
    print('finished', n, flush=True)

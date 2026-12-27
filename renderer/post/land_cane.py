"""Finish the cane and the crops (cane/cane.js): python3 post/land_cane.py <dir of the pictures> <the game's art/resources>
  cane.webp / crop.webp (as land-cane.webp, land-crop.webp)   a sheet: a row for each clump or planting, a column for each state; 96 px a
        tile, so a cane's cell is 192 (2 x 2 tiles) and a crop's 96. The plant with its shadow, straight alpha.
  land-cane-light.webp, land-crop-light.webp   the same sheet of what shines at night (its colour, its strength in the alpha), and under it
        the soft halo of each, a quarter of the size, one after another.
A shadow, and the last of a light, dies away before its cell's edge, so no plant shows as a square."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

src, out = sys.argv[1], sys.argv[2]
def lin(a): return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
def enc(a): return np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 0) ** (1 / 2.4) - .055)
def down(a, n):
    """to n x n, each pixel the mean of what it covers"""
    im = [np.asarray(Image.fromarray(a[..., k].astype(np.float32), 'F').resize((n, n), Image.BOX)) for k in range(a.shape[-1])]
    return np.stack(im, -1)
def step(a, b, v): v = np.clip((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v)


for kind, V, S, side, gain in (('cane', 5, 6, 2, 1.10), ('crop', 3, 4, 1, 1.0)):
    n = 96 * side; day = np.zeros((V * n, S * n, 4), np.float32); q = n // 4; per = S * 4; rows = -(-V * S // per)
    night = np.zeros((V * n + rows * q, S * n, 4), np.float32)
    y, x = np.mgrid[0:n, 0:n]; edge = np.minimum(np.minimum(x + .5, n - .5 - x), np.minimum(y + .5, n - .5 - y)); rim = step(0, 5, edge); far = step(2, 22 if side == 2 else 11, edge)
    for v in range(V):
        for s in range(S):
            a = np.asarray(Image.open(f'{src}/{kind}-{v}-{s}.day.png').convert('RGBA')).astype(np.float32) / 255
            solid = (a[..., 3] > .99).astype(np.float32); sh = a[..., 3] * (1 - solid); sh = np.clip((sh - .035) / .965, 0, 1)
            c = lin(a[..., :3]) * gain
            p = down(np.concatenate([c * solid[..., None], solid[..., None], sh[..., None], (1 - solid)[..., None]], -1), n)
            al = p[..., 3]; shade = p[..., 4] / np.maximum(p[..., 5], 1e-3) * far        # (the shade beside it, not thinned by the plant)
            rgb = enc(np.clip(p[..., :3] / np.maximum(al, 1e-3)[..., None], 0, 1))
            soft = np.stack([nd.gaussian_filter(rgb[..., k] * al, .9) for k in range(3)], -1) / np.maximum(nd.gaussian_filter(al, .9), 1e-3)[..., None]
            rgb = np.clip(rgb + .45 * (rgb - soft), 0, 1)
            A = al + (1 - al) * shade; dk = np.array([.055, .05, .07])
            C = (rgb * al[..., None] + dk * (shade * (1 - al))[..., None]) / np.maximum(A, 1e-3)[..., None]
            day[v * n:v * n + n, s * n:s * n + n] = np.concatenate([np.where(A[..., None] > .004, C, dk), (A * rim)[..., None]], -1)
            g = down(lin(np.asarray(Image.open(f'{src}/{kind}-{v}-{s}.light.png').convert('RGB')).astype(np.float32) / 255), n)
            near = np.stack([nd.gaussian_filter(g[..., k], .8) * .55 + nd.gaussian_filter(g[..., k], 3.2) * .5 for k in range(3)], -1); g1 = enc(np.clip(g * .8 + near, 0, 1)) * far[..., None]
            m = g1.max(-1, keepdims=True); night[v * n:v * n + n, s * n:s * n + n] = np.concatenate([np.where(m > .01, g1 / np.maximum(m, 1e-3), 1), m], -1)
            h = np.stack([nd.gaussian_filter(g[..., k], 5) * .9 + nd.gaussian_filter(g[..., k], 14) * .9 for k in range(3)], -1); h = enc(np.clip(down(h * far[..., None], q), 0, 1)); m = h.max(-1, keepdims=True)
            k = v * S + s; Y, X = V * n + k // per * q, k % per * q; night[Y:Y + q, X:X + q] = np.concatenate([np.where(m > .01, h / np.maximum(m, 1e-3), 1), m], -1)
    for name, im, ql in ((f'land-{kind}', day, 80), (f'land-{kind}-light', night, 62)):
        Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{out}/{name}.webp', quality=ql, alpha_quality=80, method=6)
        print(name, im.shape[1], 'x', im.shape[0])

"""How the Machine Shop's arm moves from each of its pictures to the next: MSHOP.swing in js/render.js (ART_GUIDE Batch 74).
Run after tools/install_machshop.py, from renderer/ (about a minute; needs numpy, scipy and Pillow):
    python3 tools/machshop_swing.py [<game>/art]

The game draws the arm between two poses as the nearer one's picture moved the rest of the way, so it turns smoothly instead of
in eleven steps. This finds that move by laying each day picture over the next: the point (x, y) of the picture, in tiles from
the tile's center, goes by (a + b x + c y, d + e x + f y). Each of a ... f changes evenly along the way, so two rows do for all
of them: a ... f at pose p is the first row + p times the second. It prints both, and how well the pictures meet halfway
(their difference before and after, out of 765; about 3 is what WebP alone leaves).
"""
import os
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

ART = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), '..', 'art')
POSES, SCALE, ANCHOR = 12, 1.0664, (0.5, 0.5272)  # (as in art/art-manifest.js)


def load(k):
    a = np.asarray(Image.open(f'{ART}/buildings/machine-shop-work-{k}.webp').convert('RGBA')).astype(float) / 255
    al = np.clip((a[..., 3] - 0.55) / 0.4, 0, 1)  # (the arm itself, not its shadow)
    return np.dstack([a[..., 0] * al, a[..., 1] * al, a[..., 2] * al, al])


pic = {k: load(k) for k in range(1, POSES)}
N = pic[1].shape[0]
T = N / SCALE  # (px a tile)
YY, XX = np.mgrid[0:N, 0:N].astype(float)
X, Y = (XX - ANCHOR[0] * N) / T, (YY - ANCHOR[1] * N) / T  # (tiles from the tile's center)


def moved(im, m):
    """Picture im with every point moved by m (a ... f)."""
    a, b, c, d, e, f = m
    i = np.linalg.inv(np.array([[1 + b, c], [e, 1 + f]]))
    u, v = X - a, Y - d
    x, y = (i[0, 0] * u + i[0, 1] * v) * T + ANCHOR[0] * N, (i[1, 0] * u + i[1, 1] * v) * T + ANCHOR[1] * N
    return np.dstack([map_coordinates(im[..., k], [y, x], order=1, cval=0) for k in range(4)])


def fit(p, q):
    """The move that lays picture p over picture q: least squares, coarse to fine."""
    m = np.zeros(6)
    for blur in (8, 4, 2, 1):
        a, b = (np.dstack([gaussian_filter(im[..., k], blur) for k in range(4)]) for im in (p, q))
        for _ in range(20):
            w = moved(a, m)
            gx, gy = np.gradient(w, axis=1) * T, np.gradient(w, axis=0) * T
            j = np.stack([(-g * k[..., None]).ravel() for g in (gx, gy) for k in (np.ones_like(X), X, Y)], 1)
            step = np.linalg.lstsq(j.T @ j, j.T @ (b - w).ravel(), rcond=None)[0]
            m += step
            if np.abs(step).max() < 1e-6:
                break
    return m


off = lambda p, q: np.abs(p - q)[..., :3].sum(-1).mean() * 255
at = np.arange(1, POSES - 1) + 0.5
Q, P = np.polyfit(at, np.array([fit(pic[k], pic[k + 1]) for k in range(1, POSES - 1)]), 1)
half = lambda k, r: moved(pic[k], r * (P + Q * (k + r / 2)))
for k in range(1, POSES - 1):
    print(f'{k} to {k + 1}: {off(pic[k], pic[k + 1]):.1f} apart, {off(half(k, 0.5), half(k + 1, -0.5)):.1f} where they meet')
row = lambda r: '[' + ', '.join(f'{v:.5f}'.rstrip('0') for v in r) + ']'
print(f'swing: [{row(P)}, {row(Q)}],')

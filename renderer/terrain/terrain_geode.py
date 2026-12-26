"""The Geode's floor and rock: three textures, 1024 seamless over 8 x 8 tiles (js/geode-ui.js lays them over one another).

floor: worn, polished agate: close mottles with faint thin rings in it.
druse: the same floor grown over with small crystal faces, each its own tilt, a few catching the light.
rock:  the dark stone the geode lies in, past the bands of its rind.
Grey-violet in plain daylight; the light of the beams is laid over it all in the game.

Run from renderer/:  GEODE_OUT=<folder> PYTHONPATH=terrain python3 terrain/terrain_geode.py
"""
import os
import sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from tex import *

N, SS, OUT = 1024, 2, os.environ.get('GEODE_OUT', 'out/geode')
C = lambda *v: np.array(v, float) / 255
A, B, D, GLINT = C(134, 124, 136), C(166, 155, 164), C(112, 102, 118), C(226, 206, 255)


def cells(n, nx, ny, seed):
    """Cells of a jittered grid that wraps round: how far each pixel is from its point and the next one, its id, and where in its cell it is."""
    rng = np.random.default_rng(seed); jx, jy = rng.uniform(0, 1, (ny, nx)), rng.uniform(0, 1, (ny, nx))
    y, x = np.mgrid[0:n, 0:n]; x = (x + .5) / n * nx; y = (y + .5) / n * ny; ci, cj = x.astype(int), y.astype(int)
    d1, d2, ID, px, py = np.full((n, n), 9.), np.full((n, n), 9.), np.zeros((n, n), int), np.zeros((n, n)), np.zeros((n, n))
    for b in (-1, 0, 1):
        for a in (-1, 0, 1):
            i, j = (ci + a) % nx, (cj + b) % ny; u, v = ci + a + jx[j, i] - x, cj + b + jy[j, i] - y; d = u * u + v * v; near = d < d1
            d2 = np.where(near, d1, np.minimum(d2, d)); d1 = np.where(near, d, d1); ID = np.where(near, j * nx + i, ID); px = np.where(near, -u, px); py = np.where(near, -v, py)
    return np.sqrt(d1), np.sqrt(d2), ID, px, py


def base(n, seed):
    big, mid = fbm(n, seed, 1, 6, beta=1.6), fbm(n, seed + 1, 5, 40, beta=1.4)
    col = mix(A, B, smoothstep(-1.4, 1.6, big)); col = mix(col, D, 0.55 * smoothstep(0.2, 1.9, -mid))
    ring = np.abs((big * 1.1 + mid * 0.05 + 40) % 1 - .5) * 2; col = mix(col, C(204, 196, 212), 0.10 * smoothstep(0.90, 1.0, ring))
    return col


def floor():
    n = N * SS; col = base(n, 7101); H = 0.8 * fbm(n, 7110, 20, 90, beta=1.6) + 0.35 * fbm(n, 7111, 90, 300, beta=1.0)
    lit = relief(normals_from_height(H * SS), 225, 56); col = col * (0.74 + 0.26 * lit)[..., None] * (1 + 0.02 * fbm(n, 7112, 200, 500, beta=.4))[..., None]
    f1, f2, ID, px, py = cells(n, 70, 80, 7120); r = np.random.default_rng(7121).uniform(0, 1, 5600)[ID] # (a few crystal chips lie on it)
    chip = (r > .988) * smoothstep(.05, .10, f2 - f1); col = mix(col, C(196, 172, 228) * (0.9 + 0.7 * px)[..., None], chip * .75)
    return col


def druse():
    n = N * SS; col = base(n, 7101); rng = np.random.default_rng(7130); f1, f2, ID, px, py = cells(n, 47, 55, 7131)
    a0, h2 = rng.uniform(0, 6.283, 47 * 55)[ID], rng.uniform(0, 1, 47 * 55)[ID]; fac = (px * np.cos(a0) + py * np.sin(a0)) * .5 + (h2 - .5) * .55; rim = np.clip((f2 - f1) * 5, 0, 1)
    fine = 1 + 0.05 * fbm(n, 7132, 60, 260, beta=.8); k = (1 + fac * .46 - (1 - rim) * .10) * fine; gl = np.where((h2 > .965) & (fac > .12), (fac - .12) * 2.4, 0)
    return mix(col * k[..., None], GLINT, np.clip(gl, 0, .7))


def rock():
    n = N * SS; H = 1.6 * fbm(n, 7140, 3, 24, beta=1.8) + 0.7 * np.abs(fbm(n, 7141, 8, 60, beta=1.5)) + 0.3 * fbm(n, 7142, 60, 260, beta=1.0)
    lit = relief(normals_from_height(H * SS * 2.2), 225, 48); return C(52, 45, 56) * (0.35 + 0.75 * lit)[..., None] * (1 + 0.10 * fbm(n, 7143, 2, 14, beta=1.2))[..., None]


for name, f in (('floor', floor), ('druse', druse), ('rock', rock)):
    im = np.clip(f(), 0, 1); im = im.reshape(N, SS, N, SS, 3).mean((1, 3)); Image.fromarray((im * 255 + .5).astype('uint8')).save(f'{OUT}/{name}.png')

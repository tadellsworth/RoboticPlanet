"""The fertile soil of the natural land look (js/land-soil.js), one picture for each land biome:

  <out>/<biome>/land-soil.webp   1152 seamless over 12 x 12 tiles (96 px a tile): dark ploughed earth.

It is a height field: furrows (three to a tile) that wander, run deep and shallow and break off, earth thrown up along them
in clods and crumbs, lit from the top left with shadows of their own like every ground picture. Then what each biome lays on it:
snow, ash, dust or blown sand in the furrows, leaves, straw, standing water, and in all of them a few stones and sprouts.
The furrows' line is ROW, which js/land-soil.js knows too (SOIL_LOOK.row): the crumbling edge of a field follows them.

Run from renderer/:  PYTHONPATH=terrain python3 terrain/land_soil.py <out> [biomes]
"""
import os
import sys
import numpy as np
from PIL import Image
from tex import *
from terrain_biomes import over, leaf_patch, cast_shadow
from land_look import cells, occlusion

C = hexrgb
TILES, PX, SS = 12, 96, 2
N = TILES * PX * SS          # worked out twice as fine
T = PX * SS                  # pixels a tile
# The furrows: tile (x, y) lies at phase 3 y + sum of a sin(2 pi (kx x + ky y) / 12 + p); a crest at every whole number.
ROW = [(0.42, 1, 1, 0.6), (0.24, 2, -1, 2.1), (0.15, 3, 2, 4.4), (0.09, 5, -3, 1.3)]


def rows(seed):
    ys, xs = (np.mgrid[0:N, 0:N] + 0.5) / T
    ph = 3 * ys
    for a, kx, ky, p in ROW:
        ph = ph + a * np.sin(TAU * (kx * xs + ky * ys) / TILES + p)
    return ph + 0.07 * fbm(N, seed, 14, 90, beta=1.6)     # (and uneven by hand's breadths)


def lumps(seed, per, size, seen, jit=0.9):
    """Clods: rounded lumps on a grid of `per` to a tile, each its own height and shape; `seen` (0..1, a field) says how many there are."""
    g = TILES * per
    w = T / per * 0.35
    F1, F2, ID, DX, DY = cells(N, N, g, g, seed, jit, (w * fbm(N, seed + 1, 40, 220, beta=1.3), w * fbm(N, seed + 2, 40, 220, beta=1.3)))
    rng = np.random.default_rng(seed + 3)
    on, hi, r = rng.uniform(0, 1, g * g), rng.uniform(0.45, 1.0, g * g), rng.uniform(0.26, 0.50, g * g)
    b = np.clip(1 - (F1 / r[ID]) ** 2, 0, 1) ** 0.6 * hi[ID]
    tilt = (rng.normal(0, 0.5, g * g)[ID] * DX + rng.normal(0, 0.5, g * g)[ID] * DY)
    k = smoothstep(on[ID] - 0.06, on[ID] + 0.06, seen)
    return np.clip(b * (1 + tilt), 0, 2) * k * size * T, ID, k * (b > 0.05)


def stonefield(seed, per, share, size):
    g = TILES * per
    F1, F2, ID, DX, DY = cells(N, N, g, g, seed, 0.8, (T / per * 0.05 * fbm(N, seed + 1, 40, 110, beta=1.4), T / per * 0.05 * fbm(N, seed + 2, 40, 110, beta=1.4)))
    rng = np.random.default_rng(seed + 3)
    on, r, sq = rng.uniform(0, 1, g * g) < share, rng.uniform(0.5, 1.0, g * g) * size, rng.uniform(0.6, 0.95, g * g)
    an = rng.uniform(0, 3.1, g * g)
    u, v = DX * np.cos(an[ID]) + DY * np.sin(an[ID]), (-DX * np.sin(an[ID]) + DY * np.cos(an[ID])) / sq[ID]
    d = np.hypot(u, v) / r[ID]
    m = np.where(on[ID], smoothstep(1.0, 0.86, d), 0)
    H = np.where(on[ID], np.minimum(np.sqrt(np.clip(1 - d ** 2, 0, 1)), 0.75), 0) * r[ID] / per * 0.8 * T
    return H, m, rng.uniform(0.8, 1.2, g * g)[ID]


_earth = {}


def earth(s=9100):
    """The ploughed earth all biomes have in common: its height, in pixels, and what else is known of it."""
    if _earth: return _earth
    ph = rows(s)
    ridge = 0.5 + 0.5 * np.cos(TAU * ph)
    ridge = 0.62 * ridge ** 1.25 + 0.38 * smoothstep(0.1, 0.9, ridge)
    # how deep the plough went: long stretches along a furrow, and here and there it's lost
    deep = fbm(N, s + 11, 5, 40, beta=1.25, aniso=(0.42, 1.7))
    each = np.random.default_rng(s + 12).uniform(0, 1, 3 * TILES + 8)
    gap = fbm(N, s + 13, 6, 60, beta=1.3, aniso=(0.5, 1.5))
    D = np.clip(0.74 + 0.26 * deep, 0.12, 1.2) * smoothstep(-2.0, -0.9, gap)
    line = np.floor(ph + 0.5).astype(int) % (3 * TILES)
    D = D * (0.80 + 0.36 * each[line])
    bed = 0.088 * T * D * ridge
    wide = 0.012 * T * fbm(N, s + 15, 6, 24, beta=1.5)
    big, idb, kb = lumps(s + 20, 6, 0.052, np.clip(0.02 + 0.50 * ridge * D + 0.10 * fbm(N, s + 21, 8, 40, beta=1.3), 0, 0.8))
    mid, idm, km = lumps(s + 30, 11, 0.030, np.clip(0.16 + 0.62 * ridge * D + 0.10 * fbm(N, s + 31, 9, 60, beta=1.2), 0, 0.95))
    small, ids, ks = lumps(s + 40, 22, 0.014, np.full((N, N), 0.72))
    H = bed + wide + np.maximum(big, 0.75 * mid) + 0.25 * mid + small
    H = H + 0.0032 * T * fbm(N, s + 50, 300, 1100, beta=0.5) + 0.0042 * T * fbm(N, s + 51, 90, 400, beta=1.0)
    _earth.update(H=H, bed=bed, wide=wide, ridge=ridge, D=D, big=big, mid=mid, small=small, idm=idm, km=km, s=s)
    return _earth


def field(P):
    """The earth with a biome's stones in it."""
    F = dict(earth()); s = F['s']
    sh, sm, st = stonefield(s + 60, 3, P.get('stones', 0.09), 0.17)
    F['H'] = np.where(sm > 0.02, np.maximum(F['H'], F['bed'] * 0.6 + F['wide'] + sh + 0.01 * T), F['H'])
    F['low'] = np.clip(1 - (F['bed'] + 0.5 * np.maximum(F['big'], F['mid']) + 0.3 * F['small']) / (0.075 * T), 0, 1)       # the furrows' beds
    F['stone'], F['tone'] = sm, st
    return F


def sprouts(col, P, F, rng):
    """A few seedlings along the crests, each with its small shadow."""
    img = np.concatenate([col, np.ones((N, N, 1))], -1)
    n = int(P.get('sprouts', 1.1) * TILES * TILES)
    for _ in range(n):
        x, y = rng.uniform(0, N), rng.uniform(0, N)
        for q in range(10):      # (up on to the crest near it)
            yy = int(y + (q - 5) * T / 24) % N
            if F['ridge'][yy, int(x)] > 0.8: y = yy; break
        else: continue
        a0, c = rng.uniform(0, TAU), C(P['green'][rng.integers(len(P['green']))])
        for k in range(rng.integers(2, 5)):
            a = a0 + k * 2.2 + rng.normal(0, 0.3); L = rng.uniform(0.045, 0.085) * T
            p = leaf_patch(L, L * rng.uniform(0.26, 0.40), a, c * rng.uniform(0.8, 1.15), c * 1.2, ss=3, shadow=(2.2, 2.6), sh_op=0.5)
            stamp(img, p, x + np.cos(a) * L * 0.45, y + np.sin(a) * L * 0.40)
    return img[..., :3]


def litter(col, kinds, rng):
    """Leaves, straw, chips lying about: kinds = [(how many a tile, length in tiles, width as a share, [colours]), ...]"""
    img = np.concatenate([col, np.ones((N, N, 1))], -1)
    for per, L0, w, cols in kinds:
        for _ in range(int(per * TILES * TILES)):
            c = C(cols[rng.integers(len(cols))]) * rng.uniform(0.8, 1.1); L = L0 * T * rng.uniform(0.6, 1.15)
            stamp(img, leaf_patch(L, max(1.6, L * w * rng.uniform(0.8, 1.2)), rng.uniform(0, 3.14), c, c * 0.75, ss=3, shadow=(1.8, 2.1), sh_op=0.45), rng.uniform(0, N), rng.uniform(0, N))
    return img[..., :3]


# dark: the furrow's bed; mid; dry: what the sun dried on the crests; lay: what the land lays in it, over what share of it, how thick,
# and how it lies ('soft' in smooth drifts, 'tuft' in blades and crumbs, 'wet' as standing water); litter: litter()'s kinds
PAL = {
    'desert': dict(mean=45, dark='#2a1a11', mid='#4a3020', dry='#76513a', stone='#93705a', lay='#b98a5e', layA=0.72, share=0.09, how='soft', green=['#6d7d3a', '#7f8c48'], stones=0.10),
    'jungle': dict(mean=36, dark='#1b140c', mid='#352719', dry='#58432e', stone='#7a766a', lay='#4f6b2c', layA=0.66, share=0.07, how='tuft', green=['#5d8a34', '#78a245', '#46702a'], sprouts=1.9, stones=0.05),
    'polar': dict(mean=58, dark='#2a2420', mid='#483d35', dry='#6e6054', stone='#8a8f96', lay='#dde5ee', layA=0.94, share=0.17, how='soft', green=['#6b7d4e', '#7d8c60'], sprouts=0.7, stones=0.10),
    'autumn': dict(mean=37, dark='#17110d', mid='#2e231b', dry='#524032', stone='#77736c', lay='#7a4a28', layA=0.45, share=0.06, how='tuft', green=['#7d8a3e', '#93963f'], sprouts=0.8, stones=0.06, litter=[(2.0, 0.085, 0.55, ['#b5622a', '#c98a35', '#8e3b22', '#a8702c', '#7a4a26'])]),
    'savanna': dict(mean=51, dark='#24170d', mid='#452d1a', dry='#72502f', stone='#9a7a58', lay='#a98a52', layA=0.62, share=0.09, how='soft', green=['#8a8f42', '#77853a'], stones=0.07, litter=[(4.0, 0.15, 0.09, ['#c9ae6a', '#b89a58', '#d8c07e', '#a5884c'])]),
    'tropical': dict(mean=54, dark='#2b1f14', mid='#4d3826', dry='#77593c', stone='#a89c84', lay='#dcc9a2', layA=0.85, share=0.12, how='soft', green=['#5f9040', '#79a84c'], sprouts=1.4, stones=0.05, litter=[(0.5, 0.045, 0.75, ['#e6dcc6', '#d8c8ac'])]),
    'springs': dict(mean=54, dark='#2c1c12', mid='#503523', dry='#7c573c', stone='#a48a68', lay='#e2d3b0', layA=0.80, share=0.10, how='soft', green=['#7d8f42', '#68803a'], stones=0.09),
    'swamp': dict(mean=26, dark='#0e0c07', mid='#231c12', dry='#42362a', stone='#5e5c50', lay='#2e3c36', layA=0.88, share=0.15, how='wet', green=['#7f9a48', '#93ab52', '#5f7c36'], sprouts=1.9, stones=0.03),
    'volcanic': dict(mean=37, dark='#18110d', mid='#32241b', dry='#594436', stone='#3c3634', lay='#958e88', layA=0.80, share=0.13, how='soft', green=['#8a8f46', '#74803e'], sprouts=0.7, stones=0.14, litter=[(0.4, 0.035, 0.8, ['#a85426', '#8e3f1c'])]),
    'lunar': dict(mean=47, dark='#1e1916', mid='#3b312a', dry='#604f42', stone='#8c8a8c', lay='#a2a2a8', layA=0.85, share=0.14, how='soft', green=['#7d8a5a', '#8f9868'], sprouts=0.7, stones=0.13),
    'alien': dict(mean=32, dark='#130910', mid='#2d1a24', dry='#52323f', stone='#6a5a74', lay='#8f4e96', layA=0.60, share=0.08, how='tuft', green=['#4fa79a', '#6cc0ac'], sprouts=1.4, stones=0.05, litter=[(0.7, 0.035, 0.9, ['#d77ac4', '#b85cae'])]),
    'hollow': dict(mean=35, dark='#130e12', mid='#2d2327', dry='#4f3f42', stone='#746c84', lay='#7a70a4', layA=0.66, share=0.11, how='soft', green=['#7ec0b8', '#8fb6d0'], sprouts=1.0, stones=0.09),
}


def soil(b):
    P = PAL[b]; F = field(P); s = F['s']; H = F['H']
    rng = np.random.default_rng(77)
    # the light: the lie of the furrows and the clods, their shadows, the dark between them
    nrm = normals_from_height(blur_wrap(H, 0.8), 1.0)
    lit = relief(nrm, 225, 47)
    lit = 1 + 0.80 * np.tanh((lit - 1) / 0.9) * 0.9
    sun = cast_shadow(H, 34, 38)
    ao = occlusion(H, 5, 0.09) + occlusion(H, 18, 0.045)
    # its colour: moist and dark in the beds, dried paler on the crests and on the clods that stand up
    up = np.clip(F['ridge'] * F['D'] * 0.7 + 0.35 * np.clip(F['mid'] / (0.026 * T), 0, 1) + 0.25 * np.clip(F['big'] / (0.04 * T), 0, 1), 0, 1.3)
    damp = fbm(N, s + 70, 6, 30, beta=1.4)
    d = np.clip(up + 0.10 * damp + 0.05 * fbm(N, s + 71, 30, 200, beta=1.2) - 0.05, 0, 1.2)
    col = mix(np.ones((N, N, 3)) * C(P['dark']), C(P['mid']), smoothstep(0.0, 0.55, d))
    col = mix(col, C(P['dry']), smoothstep(0.42, 1.10, d) * 0.95)
    r = np.random.default_rng(s + 5)
    col = col * (1 + 0.10 * r.normal(0, 1, F['idm'].max() + 1)[F['idm']] * F['km'] + 0.05 * fbm(N, s + 72, 100, 700, beta=0.7))[..., None]
    col = np.where(F['stone'][..., None] > 0, mix(col, C(P['stone']) * F['tone'][..., None], F['stone']), col)
    col = col * np.clip(lit, 0.25, 1.9)[..., None] * (1 - 0.62 * (1 - sun))[..., None] * (1 - 0.60 * np.clip(ao, 0, 1))[..., None]
    if P.get('lay'):
        # what the land lays in it: in the furrows' beds, in patches along them; it has a soft light of its own
        how = P['how']; bed = zscore(blur_wrap(F['low'], 2.5 if how != 'tuft' else 1.0))
        patch = 0.62 * fbm(N, s + 80, 8, 70, beta=1.1, aniso=(0.30, 1.6)) + (0.62 if how == 'tuft' else 0.20) * fbm(N, s + 81, 90, 700, beta=0.6) + 1.15 * bed - 1.5 * (F['stone'] > 0.5)
        q = np.quantile(patch[::4, ::4], 1 - P['share'])       # (that much of the field, whatever the numbers)
        a = smoothstep(q - (0.05 if how == 'wet' else 0.25), q + (0.12 if how == 'wet' else 0.75), patch) * P['layA']
        soft = relief(normals_from_height(blur_wrap(H, 5.0), 0.8), 225, 50)
        L = (np.ones((N, N, 3)) * C(P['lay'])) * (np.clip(0.55 + 0.45 * soft, 0.4, 1.3) * (1 - 0.35 * (1 - sun)) * (1 + 0.06 * fbm(N, s + 82, 200, 900, beta=0.6)))[..., None]
        if how == 'wet':       # (the sky in it, broken by what floats there)
            sky = smoothstep(0.2, 1.6, fbm(N, s + 83, 6, 50, beta=1.4, aniso=(0.5, 1.6)))
            L = np.ones((N, N, 3)) * C(P['lay']) * (0.62 + 0.95 * sky * smoothstep(q + 0.15, q + 0.7, patch))[..., None]
        if how == 'tuft': L = L * (1 + 0.30 * np.tanh(fbm(N, s + 84, 200, 900, beta=0.4, aniso=(2.0, 0.7))))[..., None]
        lay = (L, a)
    # (as light, all in all, as it should be beside its own ground: P['mean'], before anything lies on it)
    k = P['mean'] / 255 / np.clip(col, 0, 1).mean((0, 1)).dot([0.3, 0.6, 0.1])
    col = col * np.where(F['stone'] > 0.02, min(1, k) * 0.86, k)[..., None]       # (the stones keep their own colour)
    if P.get('lay'): col = mix(col, *lay)
    if P.get('litter'): col = litter(col, P['litter'], rng)
    col = sprouts(col, P, F, rng)
    return downsample(np.clip(col, 0, 1), SS)


if __name__ == '__main__':
    out, names = sys.argv[1], sys.argv[2:] or list(PAL)
    for b in names:
        im = soil(b); os.makedirs(f'{out}/{b}', exist_ok=True)
        q = (np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8)
        Image.fromarray(q, 'RGB').save(f'{out}/{b}/land-soil.png')
        Image.fromarray(q, 'RGB').save(f'{out}/{b}/land-soil.webp', quality=78, method=6)
        print(b, os.path.getsize(f'{out}/{b}/land-soil.webp') // 1024, 'KB')

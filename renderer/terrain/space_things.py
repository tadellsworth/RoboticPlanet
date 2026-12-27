"""What floats and flies on the space maps, painted (ART_GUIDE.md, "Space: what floats and flies"): ships, craft, modules, wreckage.

  renderer/tools/render_space_things.sh <work>            the scenes' plain facts (gbuf.js)
  python3 renderer/terrain/space_things.py <work> [name ...]   writes art/space/<name>-paint.webp and -form.webp, and the pictures of
                                                          the same names the game had before (art/bots, art/space: nose east, by day,
                                                          for menus and for pages that can't light their own)
Paint and light: space_lit.py. It writes each one's height into SPACE_LIT.tall (js/space-lit.js). `--look` only makes
<work>/look-<name>.jpg: three headings by day, one at dusk, one at night. About 10 s each.
"""
import os
import re
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import space_hf as hf  # noqa: E402
import space_lit as sl  # noqa: E402

ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')


def pale(hexes, g=0.82, k=0.86, tint=(1.0, 1.0, 1.0)):
    """The scenes' greys are the finished photographs' (dark, for a dim light): the same greys, as pale as this light needs them."""
    return {h: tuple((np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255) ** g * k * np.array(tint)) for h in hexes}


GREYS = ['#8b9198', '#787e85', '#5c6269', '#4d545c', '#434a52', '#454b52', '#33393f', '#2c3136', '#23272b', '#626970', '#1a1c1f', '#121518', '#101214', '#4a4f55', '#3a3e43', '#6b6f73', '#8d949c']
NAVY = {**pale(GREYS, 0.70, 0.92), '#5a4f42': (0.265, 0.232, 0.198), '#121518': (0.075, 0.08, 0.09), '#101214': (0.05, 0.055, 0.06), '#08090a': (0.02, 0.022, 0.026), '#1a1c1f': (0.09, 0.095, 0.105)}
CAP = {**NAVY, '#8b9198': (0.52, 0.545, 0.57), '#787e85': (0.44, 0.465, 0.495)}

WRECK = {**NAVY, '#b9b6ad': (0.60, 0.585, 0.55), '#8c8a84': (0.44, 0.43, 0.41), '#a9a59b': (0.50, 0.49, 0.46), '#17130f': (0.055, 0.05, 0.045), '#2a2c2e': (0.12, 0.125, 0.13), '#4b4f54': (0.30, 0.31, 0.33)}
BOXES = {'#8b6a2e': (0.50, 0.37, 0.16), '#8a4a2e': (0.47, 0.25, 0.15), '#5f6a4a': (0.32, 0.36, 0.25), '#4d5a63': (0.29, 0.34, 0.38), '#7a5a36': (0.40, 0.31, 0.20)}
CRAFT = {**NAVY, **BOXES, '#4d545c': (0.42, 0.45, 0.485), '#434a52': (0.36, 0.385, 0.42), '#33393f': (0.275, 0.30, 0.335)}


def edge(c):
    """A building's plate: its rim and corners in pale paint, rubbed and chipped, so its foot is plain on a deck of nearly its own colour."""
    g = c['g']; X, Y, Z, N = g['X'], g['Y'], g['Z'], g['N']; W1, W2 = c['W'][1:3]; e = np.maximum(np.abs(X), np.abs(Z)); q = c['on'] & (e < 5.12) & (Y < 0.35) & (N[..., 1] > 0.5) & (c['team'] + c['lamp'] < 0.05)
    k = np.clip(hf.smooth(4.76, 4.80, e) + hf.smooth(9.05, 9.10, np.abs(X) + np.abs(Z)) * hf.smooth(4.1, 4.15, np.minimum(np.abs(X), np.abs(Z))), 0, 1) * hf.smooth(0.33, 0.50, W2 * 0.6 + W1 * 0.4); P = np.array([0.80, 0.80, 0.785]) * (0.82 + 0.36 * W2)[..., None]
    c['P'] = np.where(q[..., None], c['P'] * (1 - k)[..., None] + P * k[..., None], c['P'])


def cells(c, seed=5):
    """The solar wings' glass: cells in a fine grid, each a little off true, some struck, some gone with only a stay left."""
    g, r = c['g'], hf.rng(seed); key = (g['base'][..., 0].astype(int) << 16) | (g['base'][..., 1].astype(int) << 8) | g['base'][..., 2]; q = c['on'] & ((key == 0x2b3f78) | (key == 0x1b2a52)); X, Z = g['X'], g['Z']; W1, W2 = c['W'][1], c['W'][2]
    P = c['P'].copy(); s = 1.90
    for sx in (-1, 1):
        for sz in (-1, 1):
            w = q & (X * sx > 0) & (Z * sz > 0)
            if not w.any(): continue
            x0, z0, x1, z1 = X[w].min(), Z[w].min(), X[w].max(), Z[w].max(); nx, nz = max(1, round((x1 - x0) / s)), max(1, round((z1 - z0) / s)); dx, dz = (x1 - x0) / nx, (z1 - z0) / nz
            i, j = np.clip(((X - x0) / dx).astype(int), 0, nx - 1), np.clip(((Z - z0) / dz).astype(int), 0, nz - 1); u, v = X - x0 - i * dx, Z - z0 - j * dz; e = np.minimum(np.minimum(u, dx - u), np.minimum(v, dz - v)); row = r.normal(0, 0.05, nz)
            for a in range(nx):
                for b in range(nz):
                    k = w & (i == a) & (j == b); f = r.random(); torn = sx > 0 and sz < 0 and b == 0 and a != 1
                    if torn or f < 0.05:
                        stay = np.abs(u / dx - v / dz) < 0.05; c['on'] &= ~(k & (e > 0.08) & ~stay); P[k] = (0.34, 0.36, 0.39); continue
                    P[k] = np.array([0.050, 0.090, 0.200]) * r.uniform(0.75, 1.25); c['N'][k] = np.array([r.normal(0, 0.03), 1, row[b] + r.normal(0, 0.03)]); c['gloss'][k] = 1
                    ln = k & (((u % 0.24) < 0.035) | ((v % 0.38) < 0.04)); P[ln] = (0.15, 0.20, 0.32); P[k & (np.abs(u % (dx / 2) - dx / 4) < 0.03)] = (0.24, 0.27, 0.34); P[k & (e < 0.07)] = (0.30, 0.32, 0.35)
                    if f > 0.84:
                        cu, cv = r.uniform(0.4, dx - 0.4), r.uniform(0.4, dz - 0.4); d, t = np.hypot(u - cu, v - cv), np.arctan2(v - cv, u - cu); P[k & (d < 0.75) & (np.abs(np.sin(t * 3.5 + 0.6 * np.sin(9 * d))) < 0.16)] = (0.45, 0.50, 0.58); P[k & (d < 0.13)] = 0.02
    c['N'] /= np.linalg.norm(c['N'], axis=2, keepdims=True); d = (hf.smooth(0.5, 0.85, W1) * 0.05 + 0.5 * (W1 - 0.5) * P.mean(2))[..., None]; c['P'] = np.where(q[..., None], np.clip(P + d, 0, 1), c['P']); c['gloss'] = np.where(q, c['gloss'] * hf.smooth(0.2, 0.7, W2 * 0.4 + W1 * 0.6), c['gloss'])


def shards(c, n=7, seed=8, spread=(8.4, 6.2)):
    """Torn plate and rib adrift round the pieces: few and large, dark, each its own ragged shape, curled, its edge turned up so that the sun catches one side of it."""
    g, r = c['g'], hf.rng(seed); N = c['on'].shape[0]; un = c['W0']; yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); X, Z = (xx - N / 2) * un, (yy - N / 2) * un; f, f2 = hf.fbm(N, N, 1.5 / un, 77, 3, wrap=False) - 0.5, hf.fbm(N, N, 0.34 / un, 78, 3, wrap=False) - 0.5
    for k in range(n):
        for _ in range(40):                                                                                             # (clear of the others)
            t, d, a, w, l = r.uniform(0, 6.28), np.sqrt(r.random()), r.uniform(0, 3.14), r.uniform(0.55, 0.95), r.uniform(1.2, 2.1); x, z = np.cos(t) * d * spread[0], np.sin(t) * d * spread[1]; u, v = (X - x) * np.cos(a) + (Z - z) * np.sin(a), -(X - x) * np.sin(a) + (Z - z) * np.cos(a)
            q = np.ones((N, N), bool)                                                                                   # (cut straight on two sides, ripped on the others)
            for m, h in enumerate((l, w, l * 0.9, w * 0.9)): b = m * np.pi / 2 + r.normal(0, 0.16); q &= u * np.cos(b) + v * np.sin(b) < h * (1 + (0.05 if m in (k % 4, (k + 1) % 4) else 1) * (2.0 * f + 1.7 * f2))
            if not (ndi.binary_dilation(q[::4, ::4], iterations=max(1, int(0.35 / un / 4))) & c['on'][::4, ::4]).any(): break
        else: continue
        P = np.array([(0.33, 0.33, 0.325), (0.265, 0.275, 0.295), (0.205, 0.215, 0.24), (0.265, 0.245, 0.225)][k % 4]) * r.uniform(0.85, 1.15); W1, W2 = c['W'][1:3]; e = ndi.gaussian_filter(ndi.distance_transform_edt(q), 1.0) * un; gy, gx = np.gradient(e, un); up = 1 - hf.smooth(0.04, 0.17, e)
        rib = np.abs((u + 40) % 0.62 - 0.31) < 0.055; cu, cv, tu, tv = r.uniform(-0.55, 0.55), r.uniform(-0.4, 0.4), r.normal(0, 0.12), r.normal(0, 0.12); a1, b1 = tu + cu * u / l + 0.5 * f, tv + cv * v / w; nx, nz = a1 * np.cos(a) - b1 * np.sin(a) - 0.95 * up * gx, a1 * np.sin(a) + b1 * np.cos(a) - 0.95 * up * gy
        nn = np.dstack([nx, np.ones_like(nx), nz]); nn /= np.linalg.norm(nn, axis=2, keepdims=True); ru = hf.smooth(0.52, 0.72, W1 * 0.5 + W2 * 0.5) * 0.6
        t = (P * (0.88 + 0.36 * (W2 - 0.5) + 0.4 * (W1 - 0.5))[..., None] * np.where(rib & (k % 4 == 1), 0.5, 1)[..., None]) * (1 - ru)[..., None] + np.array([0.17, 0.115, 0.085]) * ru[..., None]
        c['P'][q] = t[q]; c['N'][q] = nn[q]; c['H'][q] = r.uniform(0, 1.0); c['sky'][q] = 1; c['gloss'][q] = r.uniform(0.1, 0.4); c['on'] |= q


def dish(c, seed=4):
    """The relay's dish: petals bolted to rings, not deck plates laid flat; old paint worn thin toward the rim, runs of dirt from the seams, one petal put on later."""
    g, r = c['g'], hf.rng(seed); n = c['on'].shape[0]; X, Z = g['X'] - 14, g['Z']; i = np.unravel_index(np.argmin(np.hypot(X - 3.5, Z - 3.5)), X.shape); q = c['on'] & (g['part'] == g['part'][i]) & (np.hypot(X, Z) < 7.7)
    d, t = np.hypot(X, Z), (np.arctan2(Z, X) / (2 * np.pi) + 0.02) % 1; W0, W1, W2 = c['W'][:3]; P = np.zeros((n, n, 3), np.float32); bump = np.zeros((n, n), np.float32)
    rings = [0, 3.1, 5.6, 7.8]; count = [8, 16, 16]; seam = np.full((n, n), 9.0, np.float32)
    for k in range(3):
        a = (d >= rings[k]) & (d < rings[k + 1]); j = np.floor(t * count[k]).astype(int) % count[k]; tone = 1 + r.normal(0, 0.075, count[k]); warm = r.normal(0, 0.012, count[k]); odd = r.integers(count[k]) if k else -1
        v = np.array([0.575, 0.565, 0.54]) * tone[j][..., None] + np.array([1, 0.2, -1.0]) * warm[j][..., None]; v = np.where((j == odd)[..., None], np.array([0.40, 0.405, 0.405]), v); P[a] = v[a]
        u = (t * count[k]) % 1; side = np.minimum(u, 1 - u) / count[k] * 2 * np.pi * d; e = np.minimum(side, np.minimum(d - rings[k] if k else 9, rings[k + 1] - d)); seam[a] = np.minimum(e, 9)[a]
        run = hf.smooth(0.52, 0.80, W2 * 0.55 + W1 * 0.45) * np.exp(-side / 0.35) * hf.smooth(0, 1.2, d - rings[k]); P[a] *= (1 - 0.35 * run)[a][:, None]
    P *= (1 + 1.1 * (W1 - 0.5) + 0.55 * (W0 - 0.5))[..., None]; pit = hf.smooth(0.63, 0.74, W2); P = P * (1 - 0.30 * pit)[..., None]
    burn = hf.smooth(1.0, 0.2, np.hypot(X - 3.4, Z + 3.9) / 2.6 * (1 + 0.9 * (W1 - 0.5))); P = P * (1 - 0.62 * burn)[..., None]; P *= (1 - 0.5 * np.exp(-(seam / 0.075) ** 2))[..., None]; P *= (0.86 + 0.14 * hf.smooth(1.0, 6.5, d))[..., None]
    bump = 0.10 * (1 - np.exp(-(seam / 0.11) ** 2)) + 0.05 * (W1 - 0.5); un = c['W0']; gy, gx = np.gradient(bump, un); N = g['N'].copy(); N[..., 0] -= gx * 0.8; N[..., 2] -= gy * 0.8; N /= np.linalg.norm(N, axis=2, keepdims=True)
    c['P'][q] = np.clip(P, 0, 1)[q]; c['N'][q] = N[q]; c['gloss'][q] = (0.25 * hf.smooth(0.3, 0.7, W1))[q]


SHEETS = {
    'ship': dict(seed=3, plate=(5.2, 3.4)),
    'craft': dict(size=40, res=32, seed=11, plate=(2.4, 1.6), least=0.55, seam=0.05, relief=0.035, bits=0.06, dent=0.03, tone=0.11),
    'slab': dict(size=24, res=52, seed=23, plate=(2.6, 2.0), least=0.7, seam=0.035, relief=0.022, bits=0.05, dent=0.02, mirror=False),
    'arb': dict(size=60, res=22, seed=17, plate=(4.0, 2.6), least=0.8, seam=0.06, relief=0.045, bits=0.08, dent=0.045),
}
_sheets = {}


def sheet(k):
    if k not in _sheets: _sheets[k] = sl.Sheet(**SHEETS[k])
    return _sheets[k]


# name: units across its frame, the finished width, the band's height, its plates, its paint, its scorch marks (x, z, radius, how much), the rest for scene();
# old: the picture of before that it stands in for (where, its width; both teams' or none's)
T = {
    'flagship': dict(W=68, out=1152, band=336, sheet='ship', tones=CAP, scorch=[(-31, 0, 8, 0.9)], how=dict(wear=1.35, rust=0.7), old=('bots', 768)),
    'line': dict(W=50, out=864, band=216, sheet='ship', tones=CAP, scorch=[(-23, 0, 6, 0.9), (25, 0, 2.5, 0.8)], off=(17.0, 0.0), how=dict(wear=1.35, rust=0.7, grow=4), old=('bots', 576)),
    'flagship-gun': dict(W=24, out=512, band=224, sheet='craft', tones=NAVY, scorch=[(11, 0, 3, 0.8)], how=dict(thin=0.5), old=('space', 256)),
}
for k in ('shuttle', 'dropship'):
    for v in ('', '-park') + (('-ramp1', '-ramp2') if k == 'dropship' else ()): T[k + v] = dict(W=18, out=320, band=144, sheet='craft', tones=CRAFT, off=(0.0, 0.0) if k == 'dropship' else (9.0, 6.0), scorch=[(-7.6, 0, 2.6, 0.9)], how=dict(wear=1.2, rust=0.45, frost=0.3, grow=5, lampthin=0.3), old=('bots', 320))
for v in ('', '-park'): T['gunship' + v] = dict(W=15, out=256, band=128, sheet='craft', tones=CRAFT, off=(-11.0, 7.0), scorch=[(-4.6, 0, 1.6, 0.8), (6.5, 0, 0.9, 0.7)], how=dict(wear=1.2, rust=0.4, frost=0.3, grow=5), old=('bots', 256))
T['mod-solar'] = dict(W=26, out=384, band=336, sheet='craft', tones=WRECK, how=dict(wear=1.3, rust=0.6), post=cells, old=('space', 384), dead=True)
T['mod-dock'] = dict(W=26, out=384, band=288, sheet='craft', tones=WRECK, off=(5.0, -9.0), scorch=[(6.5, 5.0, 3.2, 0.9), (-8.0, -2.0, 2.2, 0.7), (0, 0, 2.4, 0.4)], how=dict(wear=1.5, rust=0.8, frost=0.7, thin=0.55), old=('space', 384), dead=True)
for v in ('', '-held'): T['mod-hulk' + v] = dict(W=26, out=384, band=160, sheet='craft', tones={**WRECK, **BOXES}, off=(-6.0, 11.0), scorch=[(1.6, 0, 3.6, 1.0), (-3.6, 0.6, 2.8, 0.9), (8.6, 1.4, 1.5, 0.7)], how=dict(wear=1.6, rust=0.9, frost=0.6, torn=(0.35, 0.9), crumple=0.10), old=('space', 384), dead=True)
for v in (0, 1):
    for t in ('', '-tow'): T[f'grave-salvage-{v}{t}'] = dict(W=14 if t else 12, out=256, band=208 if t else (208 if v == 0 else 240), sheet='craft', tones={**WRECK, '#23272b': (0.30, 0.315, 0.34), '#7a5a36': (0.34, 0.27, 0.185)}, off=(3.0 + 7 * v, 2.0), scorch=[(0.6, 0.4, 2.6, 0.9), (4.6, -2.6, 1.6, 0.5)], how=dict(wear=1.7, rust=1.0, frost=0.6, torn=(0.62, 0.8), crumple=0.16, lampthin=0.35), old=('space', 256), dead=True)
T['grave-junk'] = dict(W=24, out=256, band=160, sheet='craft', tones={**WRECK, '#b9b6ad': (0.42, 0.415, 0.40), '#8c8a84': (0.32, 0.315, 0.305)}, off=(-3.0, -12.0), how=dict(wear=1.5, rust=0.9, frost=0.5, torn=(0.5, 1.0), crumple=0.20), post=shards, old=('space', 256), dead=True)
T['grave-arb'] = dict(W=46, out=448, band=256, sheet='arb', tones={**WRECK, '#b9b6ad': (0.56, 0.55, 0.52), '#33393f': (0.38, 0.405, 0.44), '#23272b': (0.41, 0.435, 0.475)}, off=(12.0, 5.0), scorch=[(3, -3, 1.8, 0.7), (-4, 2, 2.0, 0.7), (-15.5, 0, 2.0, 0.5)], how=dict(glass=(0.22, 0.24, 0.265), wear=1.6, rust=0.7, frost=0.7, thin=0.5, lampthin=0.1, flow=0.4), post=dish, still=True, old=('space', 448), dead=True)
T['rock-tow'] = dict(W=16, out=256, band=192, sheet='craft', tones=NAVY, how=dict(lampthin=0.3), post=lambda c: c['on'].__iand__(c['g']['kind'] != sl.KIND['rough']), old=None, dead=True)   # (the harness alone: the rock in it is drawn as any other)
SLAB = {**CRAFT, '#857e73': (0.65, 0.675, 0.70), '#9a9285': (0.59, 0.615, 0.645), '#3f4449': (0.36, 0.385, 0.415), '#5a5d60': (0.50, 0.52, 0.55), '#c7c2b6': (0.62, 0.61, 0.585), '#c9c4b8': (0.62, 0.61, 0.585), '#1c1814': (0.17, 0.162, 0.158), '#434a52': (0.42, 0.45, 0.49), '#33393f': (0.36, 0.39, 0.43), '#23272b': (0.22, 0.24, 0.27), '#4a4f55': (0.42, 0.45, 0.49), '#101214': (0.10, 0.11, 0.12)}
P3 = {'launchpad': dict(W=11.6, out=512, spill=4.2, sheet='slab', tones={**SLAB, '#857e73': (0.70, 0.725, 0.75), '#9a9285': (0.65, 0.675, 0.70), '#5a5d60': (0.60, 0.62, 0.65), '#ff8a1e': (0.85, 0.78, 1.0)}, scorch=[(0, 0, 3.4, 0.55), (-3.7, -3.4, 1.4, 0.3)], how=dict(wear=1.3, rust=0.6, frost=0.3, flow=0.0), post=edge)}
for k in range(8): P3[f'pdturret-{k}'] = dict(W=11.6, out=256, sheet='slab', tones={**SLAB, '#ff8a1e': (1.0, 0.72, 1.0)}, scorch=[(3.4 * np.cos(k * np.pi / 4), 3.4 * np.sin(k * np.pi / 4), 1.6, 0.4)], how=dict(wear=1.3, rust=0.6, frost=0.3, grow=1, flow=0.0), post=edge)
# (The modules, wreckage, relay and tow harness are 3D models now, renderer/blend/space_game.py: made here only if named, and naming one overwrites the model's pictures.)
HELD = ('mod-solar', 'mod-dock', 'grave-arb')                 # (one picture serves both: with no holder its team's lamps are dark)
T['flagship-launch'] = T['flagship']; T['line-fireL'] = T['line-fireR'] = T['line']


def make(work, name):
    t = T[name]; n = Image.open(f'{work}/{name}.base.png').width; sc = n // t['out']
    c = sl.scene(work, name, sheet(t['sheet']), t['tones'], scorch=t.get('scorch', ()), off=t.get('off', (0, 0)), **t.get('how', {})); c['unit'] = n / t['W']; c['W0'] = t['W'] / n
    if t.get('post'): t['post'](c)
    f = sl.form(c, band=t['band'], scale=sc, still=t.get('still', False)); f['unit'] = t['out'] / t['W']; return t, f


def stand(work, name, only=False):
    """A building: finished pictures at four hours, in both teams' colours (art/buildings and art/tod/<hour>/buildings)."""
    t = P3[name]; n = Image.open(f'{work}/{name}.base.png').width; c = sl.scene(work, name, sheet(t['sheet']), t['tones'], scorch=t['scorch'], **t['how']); c['unit'] = n / t['W'] * 0.88; t['post'](c); b, row = 0, []
    for hour in ('day', 'evening', 'night') if only else ('day', 'morning', 'evening', 'night'):
        for m in (0, 1):
            p, a = sl.photo(c, hour, m, n // t['out'], t.get('spill', 1.0))
            if only: row.append(p * a[..., None] + 0.2 * (1 - a[..., None])); continue
            im = Image.fromarray((np.dstack([np.clip(sl.fill_out(p, a, 0.02), 0, 1), np.clip(a, 0, 1)]) * 255 + 0.5).astype(np.uint8), 'RGBA')
            for k in (name,):
                q = f"{ART}/{'' if hour == 'day' else 'tod/' + hour + '/'}buildings/{k}@{m}.webp"; assert os.path.exists(q), q; im.save(q, quality=80, alpha_quality=88, method=6); b += os.path.getsize(q)
    if only: Image.fromarray((np.concatenate([np.concatenate(row[0::2], 1), np.concatenate(row[1::2], 1)], 0) * 255).astype(np.uint8)).save(f'{work}/look-{name}.jpg', quality=90)
    return b


def square(p, a, n):
    P = np.zeros((n, n, 3), np.float32); A = np.zeros((n, n), np.float32); y = (n - a.shape[0]) // 2; P[y:y + a.shape[0]] = p; A[y:y + a.shape[0]] = a; return P, A


def look(work, name, t, f, k=1.0):
    row = []
    for turn, hour in ((-np.pi / 2, 'day'), (0.6, 'day'), (2.6, 'day'), (0.6, 'evening'), (0.6, 'night')):
        p, a = sl.lit(f, turn, None if t.get('dead') and hour == 'day' else 0, hour, unit=f['unit']); row.append(sl.turned(p, a, turn))
    im = Image.fromarray((np.concatenate(row, 1) * 255).astype(np.uint8)); im.resize((int(im.width * k), int(im.height * k)), Image.LANCZOS).save(f'{work}/look-{name}.jpg', quality=90)


if __name__ == '__main__':
    a = sys.argv[1:]; only_look = '--look' in a; a = [v for v in a if v != '--look']; work, names = a[0], a[1:] or [k for k in T if not k.startswith(('mod-', 'grave-', 'rock-'))]; total, talls = 0, {}
    if not a[1:]: names += list(P3)
    for name in names:
        if name in P3: b = stand(work, name, only_look); total += b; print(f'{name}: {b} bytes', flush=True); continue
        t, f = make(work, name)
        if only_look: look(work, name, t, f, min(1.0, 2400 / (5 * t['out'] * 1.05))); print(name, 'tall', round(f['top'] / t['W'], 4), flush=True); continue
        b = sl.write(f, f'{ART}/space', name); talls[name] = round(f['top'] / t['W'], 4)
        if not t['old']: total += b; print(f'{name}: {b} bytes', flush=True); continue
        d, n = t['old']
        for m in ((0, 1) if not t.get('dead') or name.endswith('-held') else (None, 0, 1) if name in HELD else (None,)):
            p, al = sl.lit(f, 0.0, m, 'day', unit=f['unit']); P, A = square(p, al, t['out']); im = Image.fromarray((np.dstack([np.clip(sl.fill_out(P, A), 0, 1), A]) * 255 + 0.5).astype(np.uint8), 'RGBA')
            q = f"{ART}/{d}/{name.replace('-held', '')}{'' if m is None else f'@{m}'}.webp"; im.resize((n, n), Image.LANCZOS).save(q, quality=78, alpha_quality=88, method=6); b += os.path.getsize(q)
        total += b; print(f"{name}: tall {f['top'] / t['W']:.4f}, {b} bytes", flush=True)
    if total:
        q = f'{ART}/../js/space-lit.js'; js = open(q).read(); m = re.search(r"tall: \{(.*?)\}", js); had = dict(re.findall(r"'?([\w-]+)'?: ([\d.]+)", m[1])); had.update(talls)
        open(q, 'w').write(js[:m.start()] + 'tall: { ' + ', '.join(f"'{k}': {v}" if '-' in k else f'{k}: {v}' for k, v in had.items()) + ' }' + js[m.end():]); print('total', total)

"""Fertile soil options (the game's `fertile` key: 512x512 seamless, one image per 4x4 map tiles, 128 px a tile).

  A  Furrowed field: ploughed east-west furrows, lit ridges and shaded troughs, a row of seedlings on each ridge.
  B  Seed beds: every tile one raised bed of compost in a low stone kerb, three planted rows in it.
  C  Rich loam: no rows, a natural patch of dark crumbly humus with clods, mulch and moss.

Each in twelve biome palettes (the owner picked A, Dec 18 2026: installed as fertile and fertile-<biome>, ART_GUIDE Batch 57). Built on the terrain renderer's tex.py like the shipped ground tiles.
    python3 fertile.py <outdir> [A|B|C] [biome ...]
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from tex import *

N = 512
BIOMES = ['desert', 'jungle', 'polar', 'autumn', 'savanna', 'swamp', 'volcanic', 'lunar', 'alien', 'hollow', 'springs', 'tropical']

PAL = {
    'desert':   dict(dark='#3e2414', mid='#5f3a22', hi='#93603c', sp='#5e8a2e', sp2='#a6c85a', acc='straw', ac=['#b08a52', '#c9a468']),
    'jungle':   dict(dark='#1d1710', mid='#33271a', hi='#5a4630', sp='#3f8f2a', sp2='#8fd04a', acc='litter', ac=['#5e4228', '#6a4c2c', '#76603a']),
    'polar':    dict(dark='#2a2522', mid='#423a33', hi='#6e625a', sp='#4f7a4a', sp2='#9cc08a', acc='frost', ac=['#eef5fb', '#b9cde0']),
    'autumn':   dict(dark='#26180e', mid='#3f2a19', hi='#6a4a2e', sp='#5f8a30', sp2='#a8c45a', acc='leaves', ac=['#b5532a', '#d07a2a', '#c99a34', '#8e3a22']),
    'savanna':  dict(dark='#3a2614', mid='#5a3c22', hi='#8c6640', sp='#6a8a30', sp2='#b4c862', acc='straw', ac=['#c9a75e', '#dcc07a']),
    'swamp':    dict(dark='#16170e', mid='#2a2a18', hi='#4c4a2c', sp='#4a7a2a', sp2='#9ac24c', acc='wet', ac=['#6b7a5a', '#b8c8b0']),
    'volcanic': dict(dark='#171514', mid='#2c2826', hi='#55504a', sp='#5a8a34', sp2='#a8d05c', acc='ash', ac=['#9a948c', '#b7b0a6', '#8a3a1c']),
    'lunar':    dict(dark='#24221f', mid='#3b3833', hi='#67625a', sp='#4e8a52', sp2='#9ed49a', acc='grit', ac=['#a4a4a8', '#c8c8cc']),
    'alien':    dict(dark='#1e1526', mid='#33243f', hi='#5c4670', sp='#3fa58e', sp2='#8af0d0', acc='spores', ac=['#e07ad8', '#ffb0f0', '#7ae8ff']),
    'springs':  dict(dark='#2e2820', mid='#4a4134', hi='#7a6c58', sp='#4f8a3a', sp2='#a0cc5a', acc='grit', ac=['#d8b040', '#e8d08a']),
    'tropical': dict(dark='#2a1e12', mid='#46331f', hi='#76583a', sp='#3f9a34', sp2='#96dc58', acc='litter', ac=['#7a5a30', '#8c6c3a', '#a08446']),
    'hollow':   dict(dark='#18161c', mid='#2a2630', hi='#4c4656', sp='#6a5a8a', sp2='#b8a6e0', acc='mycel', ac=['#d8d0c4', '#bfb4a6']),
}


def over(col, rgb, a):
    a = np.clip(a, 0, 1)[..., None]
    return col * (1 - a) + np.asarray(rgb) * a


def ds_rgba(p, ss):
    a = p[..., 3:4]
    pm = downsample(np.concatenate([p[..., :3] * a, a], -1), ss)
    a = pm[..., 3:4]
    return np.concatenate([np.where(a > 1e-6, pm[..., :3] / np.maximum(a, 1e-6), 0), a], -1)


def blade_patch(L, W, ang, col, hi, ss=4, sh=(1.3, 1.5), sh_op=0.45):
    pad = int(L / 2 + 5)
    S = 2 * pad * ss
    ys, xs = (np.mgrid[0:S, 0:S] + 0.5) / ss - pad
    c, s = np.cos(ang), np.sin(ang)
    out = np.zeros((S, S, 4))

    def lens(x, y):
        a = (c * x + s * y) / (L / 2)
        b = -s * x + c * y
        half = W * 0.5 * np.sqrt(np.clip(1 - a * a, 0, 1))
        return a, b, half
    a, b, half = lens(xs - sh[0], ys - sh[1])
    m = np.clip((half - np.abs(b)) * 1.5 + 0.3, 0, 1) * (np.abs(a) < 1)
    out[..., :3] = np.array([0.04, 0.03, 0.02])
    out[..., 3] = ndimage.gaussian_filter(m, ss * 0.7) * sh_op
    a, b, half = lens(xs, ys)
    m = np.clip((half - np.abs(b)) * ss * 0.6, 0, 1) * (np.abs(a) < 1)
    side = np.clip(-b / (half + 1e-6) * np.sign(-(c + s) + 1e-6), -1, 1)
    t = np.clip(0.5 + 0.5 * side, 0, 1) * (1 - 0.4 * np.abs(a))
    colv = mix(np.asarray(col)[None, None] * 0.8, np.asarray(hi)[None, None], t * 0.85)
    out[..., :3] = out[..., :3] * (1 - m[..., None]) + colv * m[..., None]
    out[..., 3] = out[..., 3] * (1 - m) + m
    return ds_rgba(out, ss)


def sprout(img, x, y, rng, P, size=1.0):
    n = rng.integers(2, 5)
    a0 = rng.uniform(0, np.pi)
    for k in range(n):
        ang = a0 + k * np.pi * 2 / n + rng.uniform(-0.3, 0.3)
        L = rng.uniform(5, 8) * size
        col, hi = hexrgb(P['sp']) * rng.uniform(0.85, 1.1), hexrgb(P['sp2'])
        p = blade_patch(L, L * 0.45, ang, col, hi, sh_op=0.4)
        stamp(img, p, x + np.cos(ang) * L * 0.42, y + np.sin(ang) * L * 0.42)


def accent(img, P, rng, H, amount=1.0, mask=None):
    k = P['acc']
    ac = [hexrgb(c) for c in P['ac']]
    col = img[..., :3]
    ys, xs = np.mgrid[0:N, 0:N]
    if k in ('straw', 'litter', 'leaves'):
        n = int({'straw': 70, 'litter': 50, 'leaves': 55}[k] * amount)
        for i in range(n):
            x, y = rng.uniform(0, N, 2)
            if mask is not None and mask[int(y) % N, int(x) % N] < 0.5:
                continue
            if k == 'straw':
                L = rng.uniform(7, 14); p = blade_patch(L, 1.3, rng.uniform(0, np.pi), ac[i % len(ac)] * rng.uniform(0.85, 1.1), ac[-1], sh_op=0.35)
            else:
                L = rng.uniform(6, 11); p = blade_patch(L, L * 0.5, rng.uniform(0, np.pi * 2), ac[i % len(ac)] * rng.uniform(0.8, 1.1), ac[i % len(ac)] * 1.25, sh_op=0.4)
            stamp(img, p, x, y)
    elif k == 'frost':
        low = smoothstep(-0.5, -1.1, H) * amount
        f = smoothstep(0.6, 1.8, fbm(N, 9301, 30, 200, beta=0.8))
        col[:] = over(col, ac[0], np.clip(low * (0.3 + 0.5 * f), 0, 0.6))
        col[:] = over(col, ac[1], f * 0.12 * amount)
    elif k == 'ash':
        a = smoothstep(0.8, 2.0, fbm(N, 9311, 40, 256, beta=0.6)) * 0.55 * amount
        col[:] = over(col, ac[0], a)
        col[:] = over(col, ac[1], smoothstep(1.6, 2.4, fbm(N, 9312, 4, 40, beta=2.0)) * 0.35 * amount)
        sp = smoothstep(2.4, 3.0, fbm(N, 9313, 100, 256, beta=0.2)) * amount
        col[:] = over(col, ac[2], sp * 0.7)
    elif k == 'grit':
        a = smoothstep(1.4, 2.4, fbm(N, 9321, 60, 256, beta=0.4)) * 0.6 * amount
        col[:] = over(col, ac[0], a)
    elif k == 'wet':
        low = smoothstep(-0.05, -0.7, H) * amount
        col[:] = over(col, np.array([0.06, 0.07, 0.045]), low * 0.6)
        s = spec(normals_from_height(H * 4), 30, 225, 40) * low
        col[:] = over(col, ac[1], s * 0.6)
    elif k == 'spores':
        for i in range(int(160 * amount)):
            x, y = rng.uniform(0, N, 2); r = rng.uniform(0.7, 1.6)
            d = np.hypot(((xs - x + N / 2) % N) - N / 2, ((ys - y + N / 2) % N) - N / 2)
            col[:] = over(col, ac[i % len(ac)], np.clip(r + 0.6 - d, 0, 1) * 0.9)
    elif k == 'mycel':
        w = 0.05 * fbm(N, 9331, 12, 60, beta=1.5)
        z = fbm(N, 9332, 6, 30, beta=1.8) + w
        th = np.clip(1 - np.abs(z) / 0.05, 0, 1) ** 1.5 * smoothstep(-0.2, 0.8, fbm(N, 9333, 3, 10, beta=2))
        col[:] = over(col, ac[0], th * 0.55 * amount)


def soil_base(P, seed, H):
    z = fbm(N, seed + 1, 4, 40, beta=2.0)
    col = mix(hexrgb(P['dark']), hexrgb(P['mid']), smoothstep(-1.4, 1.0, 0.6 * H + 0.5 * z))
    return col * (1 + 0.1 * fbm(N, seed + 2, 90, 256, beta=0.3))[..., None]


def crumbs(seed, dens=1.0):
    return smoothstep(0.6 - 0.4 * dens, 1.8, fbm(N, seed, 40, 140, beta=1.0))


def option_A(b):
    P = PAL[b]
    rng = np.random.default_rng(100 + BIOMES.index(b))
    ys, xs = np.mgrid[0:N, 0:N].astype(float)
    period = 32
    wob = 2.2 * fbm(N, 1201, 2, 8, beta=2.0) + 0.6 * fbm(N, 1202, 8, 40, beta=1.5)
    ridge = np.cos((ys + wob) / period * TAU)
    prof = np.sign(ridge) * np.abs(ridge) ** 0.7
    H = 0.9 * prof + 0.35 * crumbs(1203, 1.1) + 0.12 * fbm(N, 1204, 20, 200, beta=1.0)
    col = soil_base(P, 1210, H)
    lit = relief(normals_from_height(H * 7.0), 225, 48)
    col = col * (0.5 + 0.55 * lit)[..., None]
    col = over(col, hexrgb(P['hi']), smoothstep(0.55, 1.0, prof) * smoothstep(1.1, 1.5, lit) * 0.35)
    img = np.concatenate([col, np.ones((N, N, 1))], -1)
    accent(img, P, rng, H, 0.8)
    for row in range(N // period):
        y0 = row * period
        x = rng.uniform(0, 12)
        while x < N:
            yy = y0 - wob[int(y0) % N, int(x) % N] + rng.uniform(-1.2, 1.2)
            if rng.uniform() < 0.82:
                sprout(img, x, yy, rng, P, rng.uniform(0.75, 1.15))
            x += rng.uniform(13, 22)
    return img[..., :3]


def option_B(b):
    P = PAL[b]
    rng = np.random.default_rng(200 + BIOMES.index(b))
    T = 128
    ys, xs = np.mgrid[0:N, 0:N].astype(float)
    u, v = xs % T, ys % T
    e = np.minimum(np.minimum(u, T - u), np.minimum(v, T - v))
    wob = 0.8 * fbm(N, 1301, 6, 40, beta=1.6)
    kerb_in, kerb_out = 15.0, 5.0
    inside = smoothstep(kerb_in - 0.6, kerb_in + 0.6, e + wob)
    kerb = smoothstep(kerb_out - 0.6, kerb_out + 0.6, e + wob) * (1 - inside)
    rowph = np.cos((v - T / 2) / 30 * TAU)
    cr = crumbs(1303, 1.0)
    Hs = 0.45 * rowph * inside + 0.4 * cr
    along = np.where(np.minimum(u, T - u) < np.minimum(v, T - v), v, u)
    blk = np.floor(along / 21.0)
    bj = fbm(N, 1304, 30, 200, beta=0.6)
    H = np.where(kerb > 0.5, 2.2 + 0.25 * bj, 0) + inside * (1.1 + Hs) + (1 - inside) * (1 - kerb) * (0.15 * cr)
    H = blur_wrap(H, 0.9)
    lit = relief(normals_from_height(H * 5.5), 225, 48)
    soil = soil_base(P, 1310, Hs * 2)
    path = mix(hexrgb(P['mid']), hexrgb(P['hi']), 0.55) * np.ones((N, N, 1))
    path = path * (1 + 0.08 * fbm(N, 1312, 60, 256, beta=0.4))[..., None]
    stone_tint = {'alien': '#7a7088', 'hollow': '#6a6672', 'volcanic': '#5e5a56', 'polar': '#8a9098', 'lunar': '#8c8c90'}.get(b, '#8a8072')
    stone = hexrgb(stone_tint) * (0.88 + 0.12 * ((blk * 7.31) % 1.0))[..., None]
    stone = stone * (1 + 0.12 * bj)[..., None]
    col = over(path, stone, kerb)
    col = over(col, soil, inside)
    col = col * (0.45 + 0.6 * lit)[..., None]
    jt = np.abs((along % 21.0) - 0.5) < 0.8
    col = over(col, np.array([0.08, 0.06, 0.05]), jt * kerb * 0.6)
    shk = blur_wrap(np.roll(np.roll(kerb, 3, 0), 3, 1), 2.0) * inside
    col = col * (1 - 0.35 * shk)[..., None]
    img = np.concatenate([col, np.ones((N, N, 1))], -1)
    accent(img, P, rng, Hs - 0.3, 0.6, mask=inside)
    for ty in range(4):
        for tx in range(4):
            for r in range(3):
                y = ty * T + T / 2 + (r - 1) * 30
                x = tx * T + kerb_in + 7 + rng.uniform(0, 5)
                while x < (tx + 1) * T - kerb_in - 6:
                    sprout(img, x, y + rng.uniform(-1, 1), rng, P, rng.uniform(0.9, 1.25))
                    x += rng.uniform(14, 19)
    return img[..., :3]


def option_C(b):
    P = PAL[b]
    rng = np.random.default_rng(300 + BIOMES.index(b))
    cr = crumbs(1403, 1.4)
    H = 0.55 * cr + 0.35 * fbm(N, 1404, 3, 24, beta=2.0) + 0.18 * fbm(N, 1405, 24, 220, beta=0.9)
    col = soil_base(P, 1410, H)
    col = col * (1 - 0.25 * smoothstep(0.3, 1.3, fbm(N, 1406, 3, 16, beta=2.0)))[..., None]
    lit = relief(normals_from_height(H * 6.5), 225, 48)
    col = col * (0.5 + 0.55 * lit)[..., None]
    col = over(col, hexrgb(P['hi']), smoothstep(1.15, 1.45, lit) * 0.3)
    mm = smoothstep(0.7, 1.5, fbm(N, 1407, 3, 30, beta=1.8) + 0.4 * fbm(N, 1408, 30, 160, beta=1.0))
    mcol = mix(hexrgb(P['sp']) * 0.55, hexrgb(P['sp']), smoothstep(-1, 1.5, fbm(N, 1409, 60, 256, beta=0.7)))
    col = over(col, mcol * (0.6 + 0.5 * lit)[..., None], mm * 0.8)
    img = np.concatenate([col, np.ones((N, N, 1))], -1)
    accent(img, P, rng, H - 0.4, 1.0)
    for i in range(70):
        x, y = rng.uniform(0, N, 2)
        if rng.uniform() > 0.35 + 0.6 * mm[int(y) % N, int(x) % N]:
            continue
        sprout(img, x, y, rng, P, rng.uniform(0.8, 1.3))
    return img[..., :3]


if __name__ == '__main__':
    out = sys.argv[1]
    opts = [a for a in sys.argv[2:] if a in ('A', 'B', 'C')] or ['A', 'B', 'C']
    bs = [a for a in sys.argv[2:] if a in BIOMES] or BIOMES
    fn = {'A': option_A, 'B': option_B, 'C': option_C}
    for o in opts:
        for b in bs:
            img = fn[o](b)
            save_rgb(img, f'{out}/{o}/fertile-{b}.png')
            print(o, b, (np.clip(img, 0, 1).reshape(-1, 3).mean(0) * 255).round(), flush=True)

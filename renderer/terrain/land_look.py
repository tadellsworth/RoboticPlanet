"""The natural ground of the Rust and Greenreach (js/land-look.js), for each: <out>/<biome>/

  land-ground   512 seamless over 4 x 4 tiles: the biome's ground with nothing in it large enough to be seen coming round again.
  land-drift    1024 seamless over 16 x 16 tiles, laid over the ground with the "overlay" blend (mid grey changes nothing):
                sand banks, wind ripples and redder flats; sunny and damp grass, bare earth.
  land-crag     1024 seamless over 8 x 8 tiles: impassable rock seen from above, broken into facets.
  land-cliff    1536 px over 16 tiles, joins up left to right, alpha; three strips one above the other (CLIFF_ROWS):
                the tall face, the low ledge, and the rubble that lies along the foot of both.
  land-bits     640 x 320, 8 x 4 cells of 80 px, alpha: boulders, stones, gravel, and small growth or cracks.
  (land-ramp)   not used any more: js/land-look.js builds its ramps itself, of each biome's own ground and rock (landRampPic), so
                no biome needs one; ramp() stays only until every biome's set is joined up. It was
                480 x 480, 4 x 4 cells of 120 px (1.25 tiles, the tile in the middle), alpha: the trodden way up a ramp. Across:
                uphill to the north, east, south, west. Down: on its own; another ramp to its left; to its right; to both
                (left and right as seen walking up).

All of it is a height field cut from noise, cracks and tilted facets, lit from the top left like every ground picture.
Run from renderer/:  PYTHONPATH=terrain python3 terrain/land_look.py <out> [desert jungle] [ground drift crag cliff bits ramp]
"""
import os
import sys
import numpy as np
from PIL import Image
from tex import *
from terrain_biomes import over, leaf_patch, cast_shadow, ds_rgba
from terrain_seafloor import ripple_field

C = hexrgb


def cells(w, h, gx, gy, seed, jit=0.9, warp=None):
    """Periodic Worley on a gx x gy jittered grid over w x h pixels. Returns F1, F2 (in cells), ids, and the way from each
    pixel's own point (dx, dy, in cells)."""
    rng = np.random.default_rng(seed)
    off = 0.5 + rng.uniform(-jit / 2, jit / 2, (gy, gx, 2))
    ys, xs = np.mgrid[0:h, 0:w].astype(float)
    if warp is not None:
        xs, ys = xs + warp[0], ys + warp[1]
    u, v = (xs + 0.5) / w * gx, (ys + 0.5) / h * gy
    ci, cj = np.floor(u).astype(int), np.floor(v).astype(int)
    F1 = np.full((h, w), 9.0); F2 = np.full((h, w), 9.0)
    ID = np.zeros((h, w), int); DX = np.zeros((h, w)); DY = np.zeros((h, w))
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            a, b = ci + di, cj + dj
            am, bm = a % gx, b % gy
            dx, dy = u - (a + off[bm, am, 0]), v - (b + off[bm, am, 1])
            d = np.hypot(dx, dy)
            c = d < F1
            F2 = np.where(c, F1, np.minimum(F2, d))
            ID = np.where(c, bm * gx + am, ID); DX = np.where(c, dx, DX); DY = np.where(c, dy, DY)
            F1 = np.where(c, d, F1)
    return F1, F2, ID, DX, DY


def facets(w, h, gx, gy, seed, tilt, step, warp=None, jit=0.9):
    """Broken rock: every cell a flat face of its own height and tilt. Returns the height and how near a pixel is to a break."""
    rng = np.random.default_rng(seed + 7)
    F1, F2, ID, DX, DY = cells(w, h, gx, gy, seed, jit, warp)
    n = gx * gy
    t = rng.normal(0, tilt, (n, 2)); s = rng.uniform(-1, 1, n) * step
    return t[ID, 0] * DX + t[ID, 1] * DY + s[ID], F2 - F1, ID


def occlusion(H, r, k):
    """The soft dark of low places among high ones."""
    return np.clip((ndimage.gaussian_filter(H, r, mode='wrap') - H) * k, 0, 1)


# ------------------------------------------------------------------ ground

def ground(b):
    N = 512
    if b == 'desert':
        z1, z2 = fbm(N, 401, 14, 160, beta=1.7), fbm(N, 402, 14, 160, beta=1.7)
        z3, z4 = fbm(N, 403, 56, 256, beta=1.2), fbm(N, 404, 56, 256, beta=1.2)
        col = np.ones((N, N, 3)) * C('#a6754a')
        col = over(col, C('#784a2b'), 0.01 + 0.10 * z1)
        col = over(col, C('#c79968'), -0.1 - 0.13 * z2)
        col = over(col, C('#4d2e1a'), -0.03 + 0.17 * z3)
        col = over(col, C('#dbb380'), -0.05 + 0.17 * z4)
        h = fbm(N, 409, 9, 60, beta=1.8, aniso=(1.0, 3.2)) + 0.16 * fbm(N, 410, 24, 160, beta=1.5, aniso=(1, 3))
        col = col * (0.7 + 0.3 * 1.3 * lambert(normals_from_height((0.5 + 0.12 * h) * 8.8), 225, 55))[..., None]
        img = np.concatenate([col, np.ones((N, N, 1))], -1)
        # grit, evenly spread and all alike in weight, so none marks the repeat
        rng = np.random.default_rng(41); F = 11
        for a in range(F):
            for q in range(F):
                x, y = (a + rng.uniform(0.05, 0.95)) * N / F, (q + rng.uniform(0.05, 0.95)) * N / F
                c = C(['#7b5a42', '#8c6b52', '#6a4632', '#c09870', '#94735a'][rng.integers(5)])
                L = rng.uniform(1.6, 3.0)
                stamp(img, leaf_patch(L, L * rng.uniform(0.7, 1.0), rng.uniform(0, 3.1), c, c * 0.8, ss=4, shadow=(0.8, 0.8), sh_op=0.35), x, y)
        return img[..., :3]
    rng = np.random.default_rng(1171)
    col = mix(C('#4b6b2d'), C('#5f8437'), smoothstep(-1.5, 1.5, fbm(N, 1701, 12, 70, beta=1.6)))
    g = 0.4 * fbm(N, 1703, 60, 256, beta=0.6, aniso=(1.0, 5.0), angle=0.35) + 0.4 * fbm(N, 1704, 60, 256, beta=0.6, aniso=(1.0, 5.0), angle=-0.5) + 0.4 * fbm(N, 1714, 60, 256, beta=0.6, aniso=(1.0, 4.0), angle=1.2)
    col = col * (1 + 0.15 * zscore(g))[..., None]
    col = over(col, C('#8ba84f'), smoothstep(1.3, 2.4, zscore(g)) * 0.5)
    # tussocks: the grass stands in low soft clumps, dark between them
    F1, F2, ID, _, _ = cells(N, N, 30, 30, 1720, 0.95, (4 * fbm(N, 1721, 10, 60, beta=1.4), 4 * fbm(N, 1722, 10, 60, beta=1.4)))
    H = 2.6 * np.sqrt(np.clip(0.75 - F1, 0, 1)) * rng.uniform(0.5, 1.2, 900)[ID] + 0.35 * fbm(N, 1723, 50, 220, beta=0.9)
    col = col * (0.74 + 0.27 * relief(normals_from_height(H * 1.5), 225, 50))[..., None]
    col = col * (0.95 + 0.10 * rng.uniform(0, 1, 900)[ID])[..., None]
    img = np.concatenate([col, np.ones((N, N, 1))], -1)
    F = 17
    for a in range(F):
        for q in range(F):
            x, y = (a + rng.uniform(0.05, 0.95)) * N / F, (q + rng.uniform(0.05, 0.95)) * N / F
            k = rng.integers(6)
            c = C(['#6f9440', '#7da04a', '#3a5522', '#83703c', '#6a5a30', '#95ad58'][k]) * rng.uniform(0.9, 1.08)
            L = rng.uniform(4, 8)
            stamp(img, leaf_patch(L, L * rng.uniform(0.22, 0.42), rng.uniform(0, 3.1), c, c * 0.8, ss=4, shadow=(0.7, 0.8), sh_op=0.3), x, y)
    return img[..., :3]


# ------------------------------------------------------------------ drifts

def drift(b):
    n = 1024
    if b == 'desert':
        # wind ripples in broad fields that fade in and out, over long low banks of sand
        ph, a = ripple_field(n, 7101, 16 / 0.34, np.pi / 2 - 0.16, 0.22, 6.0)
        ph2, a2 = ripple_field(n, 7102, 16 / 0.9, np.pi / 2 - 0.26, 0.24, 3.0)
        saw = lambda p: np.cos(p + 0.4 * np.sin(p))
        m1, m2 = smoothstep(-0.2, 1.3, fbm(n, 7103, 2, 8, beta=1.7)), smoothstep(-0.6, 1.2, fbm(n, 7104, 2, 8, beta=1.7))
        swell = fbm(n, 7105, 3, 14, beta=1.7, aniso=(0.55, 1.5), angle=0.18)
        H = 0.42 * saw(ph) * np.clip(a, 0.2, 1.4) * m1 + 0.95 * saw(ph2) * np.clip(a2, 0.2, 1.4) * m2
        H = blur_wrap(H, 1.2) + 2.6 * swell + 0.5 * fbm(n, 7106, 10, 50, beta=1.8)
        lit = relief(normals_from_height(H), 225, 46)
        v = 0.55 * np.tanh((lit - 1) / 0.36) * 0.36
        tone = fbm(n, 7110, 2, 12, beta=1.7, aniso=(0.8, 1.3), angle=0.3)          # redder flats, paler blown sand
        pale = fbm(n, 7111, 3, 18, beta=1.7, aniso=(0.7, 1.4), angle=0.2)
        o = np.stack([v + 0.008 * tone + 0.020 * pale, v - 0.012 * tone + 0.020 * pale, v - 0.020 * tone + 0.017 * pale], -1)
        # bare hardpan showing through in a few places: darker, finely cracked
        hp = smoothstep(1.0, 1.7, fbm(n, 7112, 3, 20, beta=1.8))
        F1, F2, _, _, _ = cells(n, n, 74, 74, 7113, 0.95, (3 * fbm(n, 7114, 10, 60), 3 * fbm(n, 7115, 10, 60)))
        o = o - (hp * (0.05 + 0.11 * (1 - smoothstep(0.03, 0.12, F2 - F1))))[..., None] * np.array([0.8, 1.0, 1.1])
        o -= o.mean((0, 1))
        return 0.5 + 0.24 * np.tanh(o / 0.24)
    # sunny and damp grass in broad soft fields, and bare trodden earth
    sun, damp = fbm(n, 7201, 2, 14, beta=1.7), fbm(n, 7202, 3, 26, beta=1.6)
    v = 0.030 * sun - 0.024 * damp + 0.018 * fbm(n, 7203, 20, 90, beta=1.2)
    o = np.stack([v + 0.020 * sun, v + 0.004 * sun, v - 0.012 * sun], -1)
    e = fbm(n, 7204, 4, 30, beta=1.75) + 0.28 * fbm(n, 7205, 30, 160, beta=1.0)
    earth = smoothstep(1.35, 2.1, e)
    o = o + earth[..., None] * np.array([0.085, -0.075, 0.0])
    litter = smoothstep(0.9, 2.2, fbm(n, 7206, 3, 40, beta=1.6)) * (1 - earth)
    o = o + litter[..., None] * np.array([0.035, -0.035, -0.015])
    H = 2.2 * fbm(n, 7207, 4, 30, beta=1.8)
    o = o + (0.10 * (relief(normals_from_height(H), 225, 46) - 1))[..., None]
    o -= o.mean((0, 1))
    return 0.5 + 0.26 * np.tanh(o / 0.26)


# ------------------------------------------------------------------ rock from above

def crag(b):
    n = 1024
    W = (7 * fbm(n, 7301, 5, 40, beta=1.6), 7 * fbm(n, 7302, 5, 40, beta=1.6))
    W2 = (1.5 * fbm(n, 7303, 14, 120, beta=1.2), 1.5 * fbm(n, 7304, 14, 120, beta=1.2))
    J = b == 'jungle'
    a, ea, ia = facets(n, n, 6, 6, 7310, 46, 24, W)
    c, ec, ic = facets(n, n, 15, 15, 7311, 24, 11, W)
    d, ed, idd = facets(n, n, 38, 38, 7312, 8.0, 3.2, W2)
    f, ef, _ = facets(n, n, 92, 92, 7313, 2.4, 1.0, W2)
    H = a + c + d + f + 0.8 * fbm(n, 7314, 40, 300, beta=1.0) + 9 * fbm(n, 7315, 2, 10, beta=1.8)
    cr = smoothstep(-0.2, 1.2, fbm(n, 7316, 4, 20, beta=1.6))                       # (the cracks open only here and there)
    H -= 7 * cr * (1 - smoothstep(0.0, 0.07, ea)) + 4 * cr * (1 - smoothstep(0.0, 0.08, ec)) + 1.0 * (1 - smoothstep(0, 0.10, ed))
    H = blur_wrap(H, 0.9)
    Nn = normals_from_height(H * 0.55)
    lit = lambert(Nn, 225, 44)
    sh = blur_wrap(cast_shadow(H, 34, 42), 1.0)
    ao = occlusion(H, 9, 0.055) + occlusion(H, 3, 0.12)
    rng = np.random.default_rng(731)
    if J:
        base = mix(C('#4d5250'), C('#7a7c74'), smoothstep(-1.4, 1.4, fbm(n, 7320, 4, 60, beta=1.7)))
        base = base * (0.86 + 0.26 * rng.uniform(0, 1, 225)[ic])[..., None]
    else:
        base = mix(C('#5f3e2b'), C('#8d6143'), smoothstep(-1.4, 1.4, fbm(n, 7320, 4, 60, beta=1.7)))
        base = over(base, C('#a8764e'), smoothstep(0.7, 1.9, fbm(n, 7321, 5, 60, beta=1.6)) * 0.5)
        base = over(base, C('#3c2920'), smoothstep(0.6, 1.8, fbm(n, 7322, 4, 50, beta=1.6)) * 0.5)   # desert varnish
        base = base * (0.86 + 0.26 * rng.uniform(0, 1, 225)[ic])[..., None]
    base = base * (1 + 0.06 * fbm(n, 7323, 90, 400, beta=0.5))[..., None]
    col = base * (0.24 + 1.02 * lit * (0.34 + 0.66 * sh))[..., None] * (1 - 0.62 * np.clip(ao, 0, 1))[..., None]
    up = smoothstep(0.80, 0.98, blur_wrap(Nn[..., 2], 2))
    if J:
        m = smoothstep(0.25, 1.1, fbm(n, 7330, 4, 50, beta=1.7) + 1.1 * (up - 0.6) + 0.5 * (1 - smoothstep(0, 0.2, ec)))
        mh = fbm(n, 7331, 60, 300, beta=0.8)
        moss = mix(C('#3b5324'), C('#6b8a3a'), smoothstep(-1.4, 1.6, mh)) * (0.42 + 0.72 * lit * (0.4 + 0.6 * sh))[..., None]
        col = over(col, moss, m * 0.86)
        lich = smoothstep(1.5, 1.8, fbm(n, 7332, 10, 90, beta=1.4)) * (1 - m)
        col = over(col, C('#a4a694') * (0.5 + 0.6 * lit)[..., None], lich * 0.5)
    else:
        s = smoothstep(0.35, 1.2, fbm(n, 7340, 5, 50, beta=1.6) + 1.2 * (up - 0.75) + 0.6 * (1 - smoothstep(0, 0.16, ec)))
        sand = C('#a87a50') * (0.60 + 0.42 * lit * (0.4 + 0.6 * sh))[..., None]
        col = over(col, sand, s * 0.62)                                              # sand blown into the hollows
    return col


# ------------------------------------------------------------------ the cliffs

CLIFF_ROWS = {'tall': (0, 224), 'low': (224, 84), 'foot': (308, 52)}                  # (y, height; 96 px a tile, 360 px in all)
RIM = 12                                                                             # (the crest stands this many px above the edge)


def face(b, h_px, seed, low):
    """One rock face, RGBA, h_px tall with its crest: beds and joints break it into blocks that stand out or lie back."""
    SS = 2; w, h = 1536 * SS, h_px * SS
    F = lambda s, lo, hi, beta=1.6, an=(1, 1): fbm(w, s, lo, hi, beta=beta, aniso=an, ny=h)
    ys, xs = np.mgrid[0:h, 0:w] / float(SS)
    J = b == 'jungle'
    rng = np.random.default_rng(seed)
    bend = (3.2 if not J else 9.0) * F(seed + 1, 3, 16, 1.8) + (1.1 if not J else 2.6) * F(seed + 2, 20, 90, 1.4)
    # the beds: layers of unequal thickness, harder ones standing out
    y = ys + bend
    th = 7 + 30 * rng.uniform(0, 1, 40) ** 1.7 if not J else rng.uniform(18, 60, 30)
    if low: th = th * 0.7
    top = np.concatenate([[-24], -24 + np.cumsum(th)])
    lay = np.clip(np.searchsorted(top, y, side='right') - 1, 0, len(th) - 1)
    yb = (y - top[lay]) / th[lay]
    hard = rng.uniform(0, 1, len(th))
    # the joints: upright cracks, in every bed at places of its own, some running right through
    gx = 30 if not J else 26
    if low: gx = int(gx * 1.3)
    off = rng.uniform(0, 1, len(th)) * (0.55 if not J else 0.3)
    u = ((xs + (3.4 if not J else 8.0) * F(seed + 3, 12, 80, 1.4)) / 1536 * gx + off[lay]) % gx
    jit = rng.uniform(-0.34, 0.34, gx)
    c = np.floor(u).astype(int)
    fr = u - c
    left = fr < 0.5 + jit[c]
    col_id = np.where(left, c, c + 1) % gx
    edge = np.minimum(np.abs(fr - 0.5 - jit[c]), 1.0) * 1536 / gx                     # (px from the joint)
    wide = rng.uniform(0, 1, gx)                                                      # (deep clefts here and there)
    cl = wide[np.where(left, c, c) % gx]
    big = np.cumsum(rng.normal(0, 1, gx)); big = big - np.linspace(big[0], big[-1], gx); big = big / (np.abs(big).max() + 1e-6)
    blk = rng.uniform(-1, 1, (len(th), gx))[lay, col_id]
    H = 7.0 * big[col_id] + (2.6 * blk + 11 * (hard[lay] - 0.5) if not J else 6.0 * blk + 5 * (hard[lay] - 0.5))
    H = H + 2.4 * np.clip(1 - np.abs(yb - 0.42) * 1.9, 0, 1)                           # (each bed worn round at its top and foot)
    q = 0 if not J else 1
    a, ea, _ = facets(w, h, 90 - 34 * q, max(3, int((90 - 34 * q) * h / w)), seed + 11, 3.4 + 7 * q, 2.0 + 2.5 * q, (5 * F(seed + 5, 10, 60), 5 * F(seed + 6, 10, 60)))
    a2, ea2, _ = facets(w, h, 260, max(8, int(260 * h / w)), seed + 12, 1.3, 0.8)
    H = H + a + a2 + 0.9 * F(seed + 7, 40, 400, 1.0)
    H -= 8.5 * (0.35 + 0.65 * (cl > 0.62)) * (1 - smoothstep(0.4, 3.4 + 2.4 * (cl > 0.8), edge))
    H -= 3.4 * (1 - smoothstep(0.0, 0.16, yb)) * (0.4 + 0.6 * hard[lay])
    H = ndimage.gaussian_filter(H, 0.8 * SS, mode=('nearest', 'wrap')) * SS
    gxn = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * 0.5; gyn = np.gradient(H, axis=0)
    Nn = np.stack([-gxn, -gyn, np.ones_like(H) * 1.15], -1); Nn /= np.linalg.norm(Nn, axis=-1, keepdims=True)
    L = np.array([-0.52, -0.62, 0.59]); lit = np.clip((Nn * L).sum(-1), 0, 1)
    bl = lambda r: ndimage.gaussian_filter(H, r * SS, mode=('nearest', 'wrap'))
    ao = np.clip((bl(3) - H) * 0.12 / SS, 0, 1) + np.clip((bl(10) - H) * 0.05 / SS, 0, 1)
    # shadow thrown by what stands out above and to the left
    occ = np.zeros_like(H)
    for k in range(1, 15):
        s = np.roll(H, k * SS // 2 + 0, 1); s = np.concatenate([np.repeat(s[:1], k * SS // 2 + 1, 0), s])[:h]
        occ = np.maximum(occ, s - H - k * SS * 0.62)
    sh = 1 - smoothstep(0, 3 * SS, occ)
    if not J:
        pal = np.array([C(q) for q in ('#9c5a35', '#b87345', '#7f4226', '#c98e5c', '#a5623a', '#6d3720', '#b98052', '#8e4d2c')])
        base = pal[rng.integers(0, 8, len(th))][lay]
        base = mix(base, C('#a4643d'), 0.42)
        base = base * (0.90 + 0.2 * rng.uniform(0, 1, (len(th), gx))[lay, col_id])[..., None]
        streak = smoothstep(0.7, 1.9, F(seed + 20, 10, 120, 1.3, (1, 0.09)))
        base = over(base, C('#40231a'), streak * 0.42 * smoothstep(0.05, 0.4, ys / h_px))
    else:
        base = mix(C('#565b57'), C('#85867c'), smoothstep(-1.4, 1.5, F(seed + 20, 6, 90, 1.5)))
        base = base * (0.84 + 0.30 * rng.uniform(0, 1, (len(th), gx))[lay, col_id])[..., None]
        streak = smoothstep(0.6, 1.8, F(seed + 21, 10, 120, 1.3, (1, 0.10)))
        base = over(base, C('#2c322c'), streak * 0.5)
        base = over(base, C('#8a7a55'), smoothstep(1.2, 2.0, F(seed + 22, 8, 80, 1.4)) * 0.35)
    base = base * (1 + 0.07 * F(seed + 23, 90, 700, 0.6))[..., None]
    col = base * (0.30 + 1.05 * lit * (0.36 + 0.64 * sh))[..., None] * (1 - 0.66 * np.clip(ao, 0, 1))[..., None]
    up = smoothstep(0.30, 0.72, -Nn[..., 1])
    if not J:
        col = over(col, C('#c08c5c') * (0.62 + 0.5 * lit * sh)[..., None], up * 0.55 * smoothstep(-0.9, 0.8, F(seed + 24, 10, 80)))   # sand on the ledges
    else:
        m = up * smoothstep(-0.8, 0.8, F(seed + 24, 6, 60)) + 0.9 * smoothstep(0.8, 1.7, F(seed + 25, 5, 50) - 0.6 * ys / h_px)
        moss = mix(C('#38501f'), C('#6d8d3b'), smoothstep(-1.2, 1.5, F(seed + 26, 80, 500, 0.8))) * (0.45 + 0.75 * lit * (0.4 + 0.6 * sh))[..., None]
        col = over(col, moss, np.clip(m, 0, 1) * 0.85)
    # the crest: broken stone by stone, the ground lying over it, pale where the sun catches it
    step = rng.uniform(0, 1, gx)[col_id[RIM * SS]] * 5.5 + 1.6 * F(seed + 30, 30, 200, 1.2)[0] + 1.4
    rim = RIM - step                                                                  # (px from the top)
    dy = ys - rim[None]
    al = smoothstep(-0.7, 0.7, dy)
    cap = 1 - smoothstep(1.2, 4.5 + 1.6 * np.clip(F(seed + 31, 20, 200, 1.2)[0][None], -1.4, 3), dy)
    if not J:
        col = over(col, mix(C('#c4935f'), C('#dcae7a'), smoothstep(-1, 1, F(seed + 32, 60, 400, 0.8))), cap * 0.66)
    else:
        drop = 6 + 5.5 * np.clip(F(seed + 33, 40, 260, 1.0)[0][None], -0.6, 2.4)       # (grass hanging over it)
        g = 1 - smoothstep(drop - 1.0, drop + 1.6, dy)
        gc = mix(C('#4b6c2a'), C('#84a448'), smoothstep(-1.3, 1.5, F(seed + 34, 90, 700, 0.5, (1, 0.25))))
        col = over(col, gc * (1.05 - 0.05 * np.clip(dy, 0, 12))[..., None], g * 0.95)
        col = over(col, C('#10160c'), smoothstep(drop - 0.4, drop + 1.2, dy) * (1 - smoothstep(drop + 1.2, drop + 6, dy)) * 0.5)
    col = col * (1 - 0.40 * smoothstep(0.55, 1.0, (ys - RIM) / (h_px - RIM)))[..., None] if not low else col
    out = np.concatenate([np.clip(col, 0, 1), al[..., None]], -1)
    return ds_rgba(out, SS)


def stone(R, seed, pal, moss=0.0, ss=4, pad=None):
    """A lump of broken rock from above, R px in radius: the space under some tilted planes. RGBA float with its soft shadow."""
    rng = np.random.default_rng(seed)
    pad = pad or int(R * 1.9 + 5)
    S = 2 * pad * ss
    ys, xs = (np.mgrid[0:S, 0:S] + 0.5) / ss - pad
    sq = rng.uniform(0.72, 1.0); an = rng.uniform(0, 3.14)
    X = np.cos(an) * xs + np.sin(an) * ys; Y = (-np.sin(an) * xs + np.cos(an) * ys) / sq
    z = np.full((S, S), 1e9); k = np.zeros((S, S), int); n = rng.integers(7, 11)
    for i in range(n):
        a = i / n * TAU + rng.uniform(-0.3, 0.3); el = rng.uniform(0.35, 1.15)
        d = R * rng.uniform(0.82, 1.0)
        zi = (d - X * np.cos(a) - Y * np.sin(a)) * np.tan(el)
        k = np.where(zi < z, i, k); z = np.minimum(z, zi)
    for i in range(3):
        a = rng.uniform(0, TAU); s = rng.uniform(0.02, 0.35)
        zi = R * rng.uniform(0.55, 0.85) - (X * np.cos(a) + Y * np.sin(a)) * s
        k = np.where(zi < z, 20 + i, k); z = np.minimum(z, zi)
    nn = ndimage.gaussian_filter(rng.normal(size=(S, S)), ss * 0.9); nn /= nn.std()
    n2 = ndimage.gaussian_filter(rng.normal(size=(S, S)), ss * 2.6); n2 /= n2.std()
    zz = z + 0.10 * R ** 0.5 * nn + 0.22 * R ** 0.5 * n2
    m = np.clip(zz * 1.2 + 0.5, 0, 1)
    zs = ndimage.gaussian_filter(np.maximum(zz, 0), ss * 0.55)
    gy, gx = np.gradient(zs, 1 / ss)
    Nn = np.stack([-gx, -gy, np.ones_like(zs)], -1); Nn /= np.linalg.norm(Nn, axis=-1, keepdims=True)
    lit = np.clip((Nn * light_dir(225, 45)).sum(-1), 0, 1)
    c = mix(C(pal[0]), C(pal[1]), np.clip(0.5 + 0.22 * n2 + rng.uniform(-0.3, 0.3), 0, 1)) * (0.92 + 0.10 * nn)[..., None]
    col = c * (0.30 + 0.98 * lit)[..., None] * (0.72 + 0.28 * smoothstep(0, R * 0.45, zs))[..., None]
    if moss:
        g = smoothstep(0.1, 0.9, 0.7 * n2 + 2.2 * (Nn[..., 2] - 0.72)) * moss
        col = over(col, C('#5f7f36') * (0.45 + 0.75 * lit)[..., None] * (1 + 0.12 * nn)[..., None], g)
    # its shadow, down and to the right, and the dark line where it sits in the ground
    sa = np.zeros((S, S)); ms = (zz > 0).astype(float)
    for q in np.linspace(0.05, 0.75, 7):
        o = int(q * R * ss * 0.8); f = np.roll(np.roll(ms * (zz > q * R * 0.62), o, 1), int(o * 0.62), 0); sa = np.maximum(sa, f * (1 - 0.4 * q))
    sa = ndimage.gaussian_filter(np.maximum(sa, 0.8 * np.roll(np.roll(ms, ss, 0), ss, 1)), ss * 0.8) * 0.52
    out = np.zeros((S, S, 4)); out[..., :3] = C('#1a0f09')
    out[..., 3] = sa
    out[..., :3] = out[..., :3] * (1 - m[..., None]) + col * m[..., None]; out[..., 3] = sa * (1 - m) + m
    return ds_rgba(np.clip(out, 0, 1), ss)


PAL = {'desert': [('#8d5c40', '#c08a60'), ('#7a4e38', '#aa7652'), ('#9c6c4a', '#cf9f72'), ('#6b4a39', '#977056')],
       'jungle': [('#5e625c', '#92948a'), ('#4e534e', '#7d8078'), ('#6c6c60', '#a19f90'), ('#4a4a42', '#75746a')]}


def put(img, p, cx, cy, wrap):
    """p laid over img (RGBA, straight alpha) with its middle at (cx, cy), joined up left to right when wrap."""
    H, W = img.shape[:2]; h, w = p.shape[:2]
    for o in ((-W, 0, W) if wrap else (0,)):
        x0, y0 = int(round(cx + o - w / 2)), int(round(cy - h / 2))
        xa, ya, xb, yb = max(0, x0), max(0, y0), min(W, x0 + w), min(H, y0 + h)
        if xa >= xb or ya >= yb: continue
        s = p[ya - y0:yb - y0, xa - x0:xb - x0]; d = img[ya:yb, xa:xb]
        a = s[..., 3:]; A = a + d[..., 3:] * (1 - a)
        d[..., :3] = np.where(A > 1e-6, (s[..., :3] * a + d[..., :3] * d[..., 3:] * (1 - a)) / np.maximum(A, 1e-6), 0); d[..., 3:] = A


def foot(b):
    """The rubble along a cliff's foot: fallen blocks and stones, thick in heaps and thin between them; its line is a third down."""
    w, h = 1536, CLIFF_ROWS['foot'][1]
    img = np.zeros((h, w, 4)); rng = np.random.default_rng(77 if b == 'desert' else 78)
    heap = fbm(w, 7401 if b == 'desert' else 7402, 5, 40, beta=1.3, ny=64)[0]
    # broken stuff too small to tell apart
    ys, xs = np.mgrid[0:h, 0:w]
    dust = smoothstep(1.0, 0.0, np.abs(ys - h * 0.36) / (h * (0.16 + 0.10 * np.clip(heap, -1, 2)))[None]) * (0.45 + 0.3 * smoothstep(-0.6, 1.2, fbm(w, 7403, 60, 500, beta=0.6, ny=64)[:h]))
    img[..., :3] = mix(C('#7d5036' if b == 'desert' else '#40452f'), C('#b5835a' if b == 'desert' else '#66693f'), smoothstep(-1.2, 1.4, fbm(w, 7404, 90, 700, beta=0.5, ny=64)[:h]))
    img[..., 3] = np.clip(dust, 0, 1) * 0.8
    st = []
    for i in range(640):
        x = rng.uniform(0, w); k = heap[int(x) % w]
        if rng.uniform() > 0.30 + 0.42 * k: continue
        R = 1.5 + 5.6 * rng.uniform() ** 2.6 * (1 + 0.35 * max(0, k))
        st.append((h * 0.36 + rng.normal(0, 3.6 + 3.0 * max(0, k)) + (4.0 - R) * 0.5, x, R, i))
    for y, x, R, i in sorted(st):
        if R + 1 < y < h - 1.5 * R - 2: put(img, stone(R, 9000 + i, PAL[b][i % 4], 0.8 if b == 'jungle' and i % 3 == 0 else 0), x, y, True)
    return img


def cliff(b):
    s = 7500 if b == 'desert' else 7600
    img = np.zeros((360, 1536, 4))
    for k, f in (('tall', lambda h: face(b, h, s, False)), ('low', lambda h: face(b, h, s + 40, True)), ('foot', lambda h: foot(b))):
        y, h = CLIFF_ROWS[k]; img[y:y + h] = f(h)
    return img


# ------------------------------------------------------------------ the bits

def bits(b):
    Z = 80; img = np.zeros((4 * Z, 8 * Z, 4)); J = b == 'jungle'
    rng = np.random.default_rng(88 if not J else 89)
    at = lambda i, r: ((i + 0.5) * Z, (r + 0.5) * Z)
    P = PAL[b]
    for i in range(8):
        x, y = at(i, 0)
        put(img, stone(rng.uniform(13, 21), 9700 + i + 50 * J, P[i % 4], 0.9 if J and i % 2 else 0), x - 3, y - 3, False)       # boulders
        if i % 3: put(img, stone(rng.uniform(4, 7), 9720 + i, P[i % 4], 0), x + rng.uniform(12, 18), y + rng.uniform(6, 14), False)
        x, y = at(i, 1)
        for q in range(rng.integers(3, 7)):                                                                                          # stones
            put(img, stone(rng.uniform(3.2, 8.5), 9740 + 9 * i + q, P[(i + q) % 4], 0.8 if J and q % 2 else 0), x + rng.normal(0, 10), y + rng.normal(0, 8), False)
        x, y = at(i, 2)
        for q in range(rng.integers(9, 18)):                                                                                         # gravel
            put(img, stone(rng.uniform(1.3, 3.4), 9840 + 20 * i + q, P[(i + q) % 4], 0), x + np.clip(rng.normal(0, 12), -26, 26), y + np.clip(rng.normal(0, 9), -26, 26), False)
        x, y = at(i, 3)
        if not J and i >= 5:                                                                                                         # cracked hardpan
            F1, F2, _, _, _ = cells(Z, Z, 6, 6, 9900 + i, 0.95)
            ys, xs = np.mgrid[0:Z, 0:Z] - Z / 2 + 0.5
            m = smoothstep(1.0, 0.35, np.hypot(xs, ys * 1.25) / 36 + 0.18 * np.sin(np.arctan2(ys, xs) * 3 + i)) * (1 - smoothstep(0.02, 0.10, F2 - F1)) * 0.55
            c = img[int(y - Z / 2):int(y + Z / 2), int(x - Z / 2):int(x + Z / 2)]; c[..., :3] = C('#4a2a18'); c[..., 3] = m
            continue
        n = rng.integers(16, 26) if not J else rng.integers(20, 34)                                                                  # tufts
        cs = ['#b99a62', '#a3824c', '#8a6a3c', '#cdb27c'] if not J else ['#7fa046', '#5c8332', '#95b356', '#45672a', '#a8b86a']
        for q in range(n):
            a = rng.uniform(0, TAU); L = rng.uniform(9, 19) * (1 if not J else 1.05); r = L * 0.42
            c = C(cs[rng.integers(len(cs))]) * rng.uniform(0.85, 1.1)
            put(img, leaf_patch(L, 1.7 if not J else 2.3, a, c, c * 0.7, shadow=(1.6, 1.8), sh_op=0.35, curl=rng.uniform(-1, 1)), x + np.cos(a) * r + rng.normal(0, 1.5), y + np.sin(a) * r * 0.8 + rng.normal(0, 1.5), False)
        if J and i % 3 == 0:
            for q in range(7):
                c = C(['#efe9d8', '#ead36a', '#c9b3e2'][i // 3])
                put(img, stone(1.7, 9990 + q + i, ('#efe9d8', '#ffffff') if i == 0 else ('#e2c44c', '#f6e58e') if i == 3 else ('#a98cc8', '#d9c6ee')), x + rng.normal(0, 11), y + rng.normal(0, 9), False)
    return img


def ramp(b):
    T, Z = 96, 120; J = b == 'jungle'; pad = (Z - T) / 2
    img = np.zeros((4 * Z, 4 * Z, 4)); P = PAL[b]
    n = 256; no = fbm(n, 9301, 4, 60, 1.2)[:Z, :Z]; fi = fbm(n, 9302, 24, 110, 0.7)[:Z, :Z]; lo = fbm(n, 9303, 2, 9, 1.4)[:Z, :Z]
    for row in range(4):
        for k in range(4):
            ys, xs = np.mgrid[0:Z, 0:Z].astype(float) + 0.5
            u = (xs - pad) / T; v = 1 - (ys - pad) / T                                  # across, and the way up (0 foot .. 1 top)
            w = 0.024 * np.sin(v * TAU + 0.8) + 0.010 * np.sin(2 * v * TAU)             # (the wheels' lines meet the next ramp's)
            rut = lambda c, r: np.exp(-((u - c - w - 0.016 * lo) / r) ** 2)
            R2 = (rut(0.31, 0.034) + rut(0.41, 0.026) * 0.45 + rut(0.69, 0.034) + rut(0.60, 0.024) * 0.35) * np.clip(0.7 + 0.45 * lo, 0.15, 1.2)
            gully = np.exp(-((u - 0.5 - 0.05 * np.sin(v * TAU * 0.5 + 1.1) - 0.05 * lo) / 0.03) ** 2) * smoothstep(0.75, 0.1, v)   # rain has washed a groove down it
            H = -3.6 * R2 - 1.6 * gully + 0.9 * lo + 0.42 * no + 0.22 * fi
            L, Rt = row & 1, row >> 1
            H = np.rot90(H, -k); lam = lambert(normals_from_height(ndimage.gaussian_filter(H, 0.6), 0.46), 225, 45) / np.sin(np.radians(45))
            tone = [0.93, 1.05, 1.08, 0.96][k]
            c0, c1 = (C('#85573a'), C('#c08e60')) if not J else (C('#5e5236'), C('#8f8058'))
            col = mix(c0, c1, np.clip(0.55 + 0.2 * np.rot90(no, -k) + 0.2 * np.rot90(lo, -k) - 0.45 * np.rot90(np.clip(R2 + 0.6 * gully, 0, 1), -k), 0, 1)) * (tone * np.clip(lam, 0.35, 1.6))[..., None]
            a = smoothstep(-0.14, 0.16, v + 0.07 * no + 0.07 * lo) * smoothstep(1.14, 0.84, v + 0.07 * no - 0.07 * lo) * (0.84 if J else 0.86)
            if not L: a = a * smoothstep(0.02, 0.26, u + 0.07 * no + 0.05 * lo)
            if not Rt: a = a * smoothstep(0.98, 0.74, u + 0.07 * no - 0.05 * lo)
            du = np.maximum(0, np.where(u < 0.5, 0 if L else 0.5 - u, 0 if Rt else u - 0.5) - 0.12) / 0.40; dv = np.maximum(0, np.abs(v - 0.5) - 0.20) / 0.44
            a = a * smoothstep(1.05, 0.55, np.hypot(du, dv) + 0.07 * no + 0.05 * lo)              # (its corners are round)
            if L: a = a * (u >= 0)
            if Rt: a = a * (u < 1)
            if J: a = a * (1 - 0.75 * smoothstep(0.15, 0.03, np.abs(u - 0.5) + 0.06 * no + 0.05 * lo) * smoothstep(-0.5, 0.8, no + 0.3)) * (1 - 0.7 * smoothstep(0.5, 1.6, no - 0.4 * lo))  # (grass down the middle, and coming back in patches)
            cell = np.zeros((Z, Z, 4)); cell[..., :3] = np.clip(col, 0, 1); cell[..., 3] = np.rot90(a, -k)
            rng = np.random.default_rng(9310 + 5 * row + k)
            for side, open_ in ((0.06, not L), (0.94, not Rt)):                          # stones pushed to its open sides
                if not open_: continue
                for q in range(9):
                    vv = (q + rng.uniform(0.1, 0.9)) / 9; uu = side + rng.normal(0, 0.03)
                    x, y = pad + uu * T, pad + (1 - vv) * T
                    for _ in range(k): x, y = Z - y, x
                    put(cell, stone(rng.choice([1.7, 2.3, 2.7, 3.9, 5.4]), 9400 + 40 * k + q + int(side * 100), P[q % 4], 0.7 if J and q % 3 == 0 else 0), x, y, False)
            img[row * Z:row * Z + Z, k * Z:k * Z + Z] = cell
    return img


JOBS = {'ground': ground, 'drift': drift, 'crag': crag, 'cliff': cliff, 'bits': bits, 'ramp': ramp}

if __name__ == '__main__':
    out = sys.argv[1]; a = sys.argv[2:]
    for b in ([k for k in a if k in ('desert', 'jungle')] or ['desert', 'jungle']):
        os.makedirs(f'{out}/{b}', exist_ok=True)
        for k in ([k for k in a if k in JOBS] or JOBS):
            im = np.clip(JOBS[k](b), 0, 1); q = (im * 255 + 0.5).astype(np.uint8)
            Image.fromarray(q, 'RGBA' if im.shape[2] == 4 else 'RGB').save(f'{out}/{b}/land-{k}.png')
            m = im[..., :3].reshape(-1, 3).mean(0) if im.shape[2] == 3 else (im[..., :3] * im[..., 3:]).reshape(-1, 3).sum(0) / im[..., 3].sum()
            print(b, k, im.shape, (m * 255).round(1), flush=True)

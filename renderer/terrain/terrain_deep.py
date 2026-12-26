"""The deep (js/deep-look.js), look A: its floor, rock, walls and the Bloom's mat, seamless.

Written like terrain_caves.py (512 px, one picture per 4 x 4 map tiles; the mat 6 x 6, so no two neighbours are alike), in
day values: near black stone, but light enough that the violet light laid over it finds its grain.

  ground  black stone worn by water: broad flat slabs with dished, polished tops and fine old cracks
  mat     the Bloom's finest roots grown into the stone, violet, with its own alpha: laid only along the veins
  rock    the rock's top: folded black crag
  wall    a face, 8 tiles long and 3 high, seamless left to right: broken upright blocks and dark ledges; what is seen going down in a chasm too

usage: python3 terrain/terrain_deep.py ../art/deep   (from renderer/)
"""
import os
import sys
import numpy as np
from PIL import Image
from tex import *
from terrain_biomes import N, over, crag_height, cast_shadow, ridged
from terrain_alien import jworley, disc_patch

YY, XX = np.mgrid[0:N, 0:N].astype(float)


def ground():
    rng = np.random.default_rng(71)
    # broad slabs, their joints wandering; each a little higher or lower and tilted its own way
    wp = (15 * fbm(N, 7101, 1.5, 9, beta=2.0) + 2.5 * fbm(N, 7102, 8, 50, beta=1.6), 15 * fbm(N, 7103, 1.5, 9, beta=2.0) + 2.5 * fbm(N, 7104, 8, 50, beta=1.6))
    F1, F2, ID = jworley(N, 4, 7105, jit=0.85, warp=wp)
    e = (F2 - F1) * N / 4
    r2 = np.random.default_rng(7106); lev, gx, gy = (r2.uniform(-1, 1, 16)[ID] for _ in range(3))
    G1, G2, GD = jworley(N, 11, 7107, jit=0.95, warp=(6 * fbm(N, 7108, 3, 30, beta=1.7), 6 * fbm(N, 7109, 3, 30, beta=1.7)))
    g = (G2 - G1) * N / 11
    broken = smoothstep(0.1, 0.9, fbm(N, 7110, 1.5, 8, beta=2.0))                  # where the slabs have shattered
    broad = fbm(N, 7111, 1.5, 14, beta=2.2)
    flow = fbm(N, 7112, 3, 90, beta=1.7, aniso=(1.0, 2.4), angle=0.5)               # water's grain over all of it
    H = 5.0 * lev * smoothstep(0, 7, e) + 5.5 * smoothstep(0.2, 8, e) + 2.2 * broad + 1.0 * flow + 0.42 * fbm(N, 7113, 24, 190, beta=1.15)
    H += broken * (3.0 * smoothstep(0.1, 3.4, g) + 2.2 * np.random.default_rng(7114).uniform(-1, 1, 121)[GD] * smoothstep(0, 2, g))
    pits = smoothstep(1.1, 2.3, fbm(N, 7115, 10, 44, beta=1.0)); H -= 2.4 * pits
    Nn = normals_from_height(blur_wrap(H, 0.75) * 0.62)
    tone = smoothstep(-1.7, 1.7, 0.8 * broad + 0.9 * lev)
    col = mix(hexrgb('#4c4b5a'), hexrgb('#716f80'), tone)
    col = over(col, hexrgb('#5a5668'), smoothstep(0.3, 1.6, fbm(N, 7116, 2, 16, beta=2.0)) * 0.5)
    col = col * (1 + 0.055 * fbm(N, 7117, 30, 220, beta=0.9))[..., None]
    col = col * (0.34 + 0.70 * relief(Nn, 225, 44))[..., None]
    crack = np.maximum(1 - smoothstep(0.4, 2.6, e), broken * 0.85 * (1 - smoothstep(0.2, 1.5, g)))
    hair = (1 - smoothstep(0.0, 0.055, np.abs(fbm(N, 7118, 2, 26, beta=1.8)))) * smoothstep(0.0, 0.8, fbm(N, 7119, 2, 12, beta=1.8))
    col = over(col, hexrgb('#0b0a12'), np.clip(blur_wrap(crack, 2.2) * 0.55, 0, 1)); col = over(col, hexrgb('#07060c'), crack * 0.85 + 0.4 * hair * (1 - crack))
    col = over(col, hexrgb('#16141f'), pits * 0.45)
    col = over(col, hexrgb('#b9b4d6'), spec(Nn, 34, 225, 46) * 0.30)                # it is wet
    img = np.concatenate([col, np.ones((N, N, 1))], -1)
    for k in range(230):                                                          # grit in the joints
        x, y = rng.uniform(0, N, 2)
        if crack[int(y) % N, int(x) % N] < 0.15 and k % 5: continue
        stamp(img, disc_patch(0.7 + 2.1 * rng.uniform() ** 3, hexrgb(['#5d5b6c', '#4a4857', '#77748a'][k % 3]), hl=0.4, sh_op=0.5), x, y)
    return img[..., :3]


def threads(n, seed, count, L, wd, bend=0.5, step=2.0):
    """Fine roots wandering over a torus of n px: a height and how far along each is (0 at its root)."""
    rng = np.random.default_rng(seed); H, U = np.zeros((n, n)), np.zeros((n, n)); f = fbm(n, seed + 1, 2, 9, beta=2.0) * bend * 2.2
    for k in range(count):
        x, y = rng.uniform(0, n, 2); l = L * rng.uniform(0.4, 1.3); w = wd * rng.uniform(0.5, 1.3); a0 = rng.uniform(0, TAU); m = int(l / step)
        for i in range(m):
            u = i / m; a = a0 + f[int(y) % n, int(x) % n] + 0.5 * np.sin(0.09 * i + k); x += np.cos(a) * step; y += np.sin(a) * step; r = max(0.6, w * (1 - 0.8 * u)); q = int(np.ceil(r)) + 1
            ix, iy = int(np.floor(x)), int(np.floor(y)); gy, gx = np.mgrid[iy - q:iy + q + 1, ix - q:ix + q + 1]; d = np.hypot(gx - x, gy - y) / r; h = np.sqrt(np.clip(1 - d * d, 0, 1)) * r
            np.maximum.at(H, (gy % n, gx % n), h)
    return H


def mat():
    n = 768
    a = threads(n, 7201, 330, 130, 3.6, 0.6); b = threads(n, 7203, 900, 60, 1.7, 0.9); H = np.maximum(a, b * 0.8)
    Nn = normals_from_height(blur_wrap(H, 0.6) * 0.75); F1, F2, _ = jworley_n(n, 96, 7205)
    sponge = 1 - smoothstep(0, 0.7, F1); low = smoothstep(-0.9, 1.0, fbm(n, 7206, 3, 40, beta=1.6))
    col = mix(hexrgb('#1d1230'), hexrgb('#4a2f78'), sponge * 0.75); c2 = mix(hexrgb('#55358c'), hexrgb('#9a72e0'), smoothstep(0.5, 3.4, H)); t = smoothstep(0.25, 1.1, H)
    col = over(col, c2, t); col = col * (0.42 + 0.62 * relief(Nn, 225, 44))[..., None]; col = over(col, hexrgb('#0d0716'), np.clip(blur_wrap(t, 2.4) - t, 0, 1) * 0.7)
    return col, np.clip(np.maximum(t, 0.12 + 0.75 * low * (0.35 + 0.65 * sponge)), 0, 1)


def jworley_n(n, k, seed):
    rng = np.random.default_rng(seed); g = (np.arange(k) + 0.5) / k; pts = np.stack(np.meshgrid(g, g), -1).reshape(-1, 2) + rng.uniform(-0.45, 0.45, (k * k, 2)) / k; from scipy.spatial import cKDTree
    P = np.concatenate([pts + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]); y, x = np.mgrid[0:n, 0:n]; d, i = cKDTree(P).query(np.stack([(x + 0.5) / n, (y + 0.5) / n], -1).reshape(-1, 2), k=2); d = d.reshape(n, n, 2) * k; return d[..., 0], d[..., 1], i[:, 0].reshape(n, n) % (k * k)


def rock():
    H, edge, r = crag_height(731, n_blocks=13, amp=30)
    H = blur_wrap(H, 1.6) + 7 * ridged(7302, 2, 14, beta=2.0) + 2.0 * fbm(N, 7303, 14, 120, beta=1.5)
    Nn = normals_from_height(H * 0.62); sh = cast_shadow(H, 30, 40)
    base = mix(hexrgb('#2b2935'), hexrgb('#4a4757'), smoothstep(-1.4, 1.4, fbm(N, 7304, 3, 70, beta=1.8)))
    col = base * (0.24 + 1.0 * lambert(Nn, 225, 45) * (0.35 + 0.65 * sh))[..., None]
    col = over(col, hexrgb('#a9a2cc'), spec(Nn, 30, 225, 45) * 0.22 * sh)
    return over(col, hexrgb('#050409'), (1 - smoothstep(0.5, 5, edge)) * 0.7)


def wall():
    """8 x 3 tiles at 128 px: 1024 x 384, seamless left to right. Broken basalt: upright blocks, sheared off in ledges of different heights, each block standing out or back from its neighbours. The top edge is the brow, the bottom the foot (or, in a chasm, the last that light finds)."""
    W, Hh = 1024, 384; y, x = np.mgrid[0:Hh, 0:W].astype(float); f = lambda s, lo, hi, b, an=(1, 1), ang=0.0: fbm(W, s, lo, hi, beta=b, aniso=an, angle=ang)[:Hh]
    rng = np.random.default_rng(741); big = f(7403, 2, 10, 2.0, (1.0, 0.4)); wx = 7 * f(7401, 2, 9, 2.2, (1.0, 0.5)) + 0.5 * f(7406, 30, 120, 1.2); wy = 5 * f(7407, 2, 14, 2.2) + 0.5 * f(7408, 30, 120, 1.2); fine = f(7404, 24, 200, 1.5, (1.0, 0.6)); H = np.zeros((Hh, W)); edge = np.full((Hh, W), 99.0); tone = np.zeros((Hh, W))
    for lay, (cw, amp) in enumerate(((92, 30.0), (27, 13.0))):                       # two sizes of block, the small ones on the big ones
        n = round(W / cw); xs = (np.arange(n) + rng.uniform(-0.32, 0.32, n)) * W / n; X = (x + wx) % W; k = np.searchsorted(xs, X, 'right') - 1; k = k % n
        d0 = (X - xs[k]) % W; wd = (xs[(k + 1) % n] - xs[k]) % W; d1 = wd - d0; cuts = []
        for i in range(n): c = [0.0]; exec('while c[-1] < Hh: c.append(c[-1] + rng.uniform(1.6, 6.5) * cw)'); cuts.append(np.array(c) - rng.uniform(0, 0.5 * cw)) if lay else cuts.append(np.array([0.0] + [v + rng.uniform(-13, 13) for v in (48, 122, 214, 300)] + [420.0]))
        q = np.zeros((Hh, W)); u0 = np.zeros((Hh, W)); u1 = np.zeros((Hh, W)); V = np.clip(y + wy + 0.13 * (d0 - wd / 2) * ((k * 7 % 5) - 2), 0, Hh - 0.1)
        for i in range(n):
            m = k == i; j = np.clip(np.searchsorted(cuts[i], V[m], 'right') - 1, 0, len(cuts[i]) - 2); out = np.random.default_rng(900 + i + 50 * lay).uniform(-1, 1, len(cuts[i])); q[m] = out[j] + (0.55 * j if not lay else 0); u0[m] = V[m] - cuts[i][j]; u1[m] = cuts[i][j + 1] - V[m]
        e = np.minimum(np.minimum(d0, d1), np.minimum(u0 * 0.8, u1)); t = d0 / wd; peak = 0.3 + 0.4 * (np.sin(k * 5.1 + lay) * 0.5 + 0.5); lean = 1.5 * np.minimum(t / peak, (1 - t) / (1 - peak))
        H += amp * (0.42 * q + 0.55 * lean) - amp * (0.20 if not lay else 0.10) * (1 - smoothstep(0, 4.0 if not lay else 2.0, e)) + amp * 0.10 * (1 - smoothstep(0, 9, u0)); edge = np.minimum(edge, e * (1.0 if not lay else 1.5)); tone += 0.5 * np.sin(k * 3.7 + q * 9)
    H += 5 * big + 1.5 * fine; import scipy.ndimage as ndi; H = ndi.gaussian_filter(H, 0.8, mode=('nearest', 'wrap')); soft = lambda s: ndi.gaussian_filter(H, s, mode=('nearest', 'wrap'))
    gyy = np.gradient(H, axis=0); gxx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * 0.5; n = np.stack([-gxx * 0.36, -gyy * 0.36, np.ones_like(H)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    L = np.array([-0.50, -0.62, 0.60]); L /= np.linalg.norm(L); d = np.clip((n * L).sum(-1), 0, 1); hf = L + np.array([0, 0, 1.0]); hf /= np.linalg.norm(hf); s = np.clip((n * hf).sum(-1), 0, 1) ** 22
    occ = np.clip(1 + (H - soft(9)) * 0.035 + (H - soft(26)) * 0.022, 0.25, 1.35); sh = np.zeros((Hh, W))
    for t in range(2, 26, 2): z = np.roll(np.roll(H, t, 0), int(t * 0.7), 1); z[:t] = -99; sh = np.maximum(sh, np.clip((z - H - t * 0.75) / 5, 0, 1))     # each block's shadow on the one below and beside it
    col = mix(hexrgb('#4c4960'), hexrgb('#827d9a'), smoothstep(-1.4, 1.4, big + tone + 0.25 * fine)); col = col * ((0.16 + 1.12 * d * (1 - 0.72 * sh)) * occ)[..., None]; col = over(col, hexrgb('#cfc8ee'), s * 0.30 * (1 - sh)); col = over(col, hexrgb('#06050a'), (1 - smoothstep(0.0, 1.5, edge)) * 0.38)
    return np.clip(col, 0, 1)


def main():
    out = sys.argv[1]; what = sys.argv[2:] or ['ground', 'mat', 'rock', 'wall']; os.makedirs(out, exist_ok=True)
    for w in what:
        r = globals()[w](); a = np.concatenate([r[0], r[1][..., None]], -1) if isinstance(r, tuple) else r
        Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA' if a.shape[2] == 4 else 'RGB').save(f'{out}/{w}.webp', quality=90, method=5); print(w, a.shape, os.path.getsize(f'{out}/{w}.webp') // 1024, 'KB', flush=True)


if __name__ == '__main__':
    main()

"""The Accord station deck, straight down: the "Station panels" (ART_GUIDE Batch 68) as worn, welded, uneven steel.

  python3 renderer/terrain/space_deck.py <out dir> [px a tile, 96] [arb]

(arb: only arb-plate.webp, the Arbiter's deck on The Graveyard, the same way in the Accord's old white, its paint come off here
and there)

writes deck-plate.webp: 16 x 16 tiles in four blocks of 8 x 8, each block ending on a seam along its sides, so the game
lays them in any order (orbDeckPaint, js/orbital.js) and no two neighbours are the same block. And deck-wear.webp: 1152 px
over 24 x 24 tiles, grey, laid on in "overlay" (mid grey changes nothing): old stains, tracks, soot and pale frost
that run on across plates and blocks, so nothing comes round where the plates do. Needs space_hf.py beside it.
"""
import os
import sys

import numpy as np
from scipy import ndimage as ndi

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import space_hf as hf  # noqa: E402

BASE = np.array([0.505, 0.545, 0.590])        # the plates' own blue-grey, pale: the game's light (js/space-look.js) is what makes them dark
TONES = [(1, 1, 1), (0.93, 0.95, 0.97), (1.06, 1.05, 1.03), (0.99, 0.965, 0.93), (0.90, 0.94, 0.99), (1.03, 1.0, 0.955), (1.17, 1.14, 1.09), (0.82, 0.86, 0.92)]


def split(r, x, y, w, h, out):
    """Cut a rectangle (units of half a tile) into plates of 1 to 4 tiles a side, long ones and short ones."""
    big = max(w, h)
    if big <= 8 and w * h <= 40 and min(w, h) >= 2 and (r.random() < (0.45 if big > 4 else 0.72) or big <= 3):
        out.append((x, y, w, h))
        return
    if w > h or (w == h and r.random() < 0.5):
        if w < 4:
            out.append((x, y, w, h)); return
        c = int(r.integers(2, w - 1))
        split(r, x, y, c, h, out); split(r, x + c, y, w - c, h, out)
    else:
        if h < 4:
            out.append((x, y, w, h)); return
        c = int(r.integers(2, h - 1))
        split(r, x, y, w, c, out); split(r, x, y + c, w, h - c, out)


def block(seed, T, calm=False):
    """One 8 x 8 tile block: (height px, colour, bare metal 0..1, grime 0..1). calm: fewer open trenches and no dark gratings (the Arbiter's)."""
    n, u, r = 8 * T, T // 2, hf.rng(seed)
    k = T / 96
    H = np.zeros((n, n), np.float32); C = np.zeros((n, n, 3), np.float32); bare = np.zeros((n, n), np.float32); dirt = np.zeros((n, n), np.float32)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    plates = []
    # a cable trench or two across the block first, then the plates either side of it
    ty = int(r.integers(4, 12)); trench = r.random() < (0.45 if calm else 0.75)
    if trench:
        split(r, 0, 0, 16, ty, plates); split(r, 0, ty + 1, 16, 15 - ty, plates)
    else:
        split(r, 0, 0, 16, 16, plates)
    warp = [hf.fbm(n, n, 90 * k, seed + 5, 3), hf.fbm(n, n, 30 * k, seed + 6, 3)]

    def rect(x0, y0, x1, y1):
        """Distance inside a rectangle to its nearest side, px (negative outside)."""
        return np.minimum(np.minimum(xx - x0, x1 - 1 - xx), np.minimum(yy - y0, y1 - 1 - yy))

    def put(sl, dh, m):
        H[sl] += dh * m

    kinds = r.permutation(len(plates))
    for q, (px, py, pw, ph) in enumerate(plates):
        x0, y0, x1, y1 = px * u, py * u, (px + pw) * u, (py + ph) * u
        sl = (slice(y0, y1), slice(x0, x1))
        d = rect(x0, y0, x1, y1)[sl]
        tone = np.array(TONES[int(r.integers(len(TONES)))]) * (1 + r.normal(0, 0.035))
        lift = r.normal(0, 0.55) * k
        # each plate bows a little and is dished between its ribs
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        bow = -((xx[sl] - cx) ** 2 / (x1 - x0) ** 2 + (yy[sl] - cy) ** 2 / (y1 - y0) ** 2)
        g = (1.7 if pw * ph >= 12 else 1.1) * k                  # the big plates' seams are open, the small ones' close
        H[sl] = np.where(d < g, -3.4 * k, lift + 1.6 * k * np.clip((d - g) / (3.0 * k), 0, 1) + bow * r.uniform(0.6, 2.4) * k)
        C[sl] = BASE * tone
        bare[sl] = np.maximum(bare[sl], np.exp(-((d - g - 1.4 * k) / (1.5 * k)) ** 2) * (0.25 + 0.75 * hf.smooth(0.45, 0.62, warp[1][sl])))
        dirt[sl] = np.maximum(dirt[sl], np.exp(-np.maximum(d - g, 0) / (4 * k)) * (0.10 + 0.95 * hf.smooth(0.4, 0.7, warp[0][sl])))
        w, h = x1 - x0, y1 - y0
        # rivets in a row a little in from the sides
        if r.random() < 0.62:
            s = 16 * k; inset = 8 * k
            for a in np.arange(inset, w - inset + 1, s if w > 2 * u else s * 1.5):
                for b in (inset, h - inset):
                    if r.random() < 0.96: rivet(H, C, bare, x0 + a, y0 + b, 2.1 * k)
            for b in np.arange(inset + s, h - inset - s / 2, s):
                for a in (inset, w - inset):
                    if r.random() < 0.96: rivet(H, C, bare, x0 + a, y0 + b, 2.1 * k)
        kind = kinds[q] % 23
        if min(pw, ph) < 2:
            continue
        if kind in (0, 11):                                     # a maintenance hatch, off the middle
            s = r.uniform(0.30, 0.42) * T; ax, ay = cx + r.uniform(-0.2, 0.2) * (w - 2 * s), cy + r.uniform(-0.2, 0.2) * (h - 2 * s)
            hatch(H, C, bare, dirt, xx, yy, ax, ay, s, s * r.uniform(0.7, 1.0), k, r)
        elif kind in (2, 13):                                   # a vent: slots over the dark
            vw, vh = r.uniform(0.32, 0.5) * T, r.uniform(0.22, 0.34) * T
            vent(H, C, bare, dirt, xx, yy, cx + r.uniform(-0.15, 0.15) * w, cy + r.uniform(-0.15, 0.15) * h, vw, vh, k, *((0.72, 1.8) if calm else ()))
        elif kind == 4 and pw * ph <= 12:                       # an open grating, pipes seen under it
            (mesh if calm else grating)(H, C, bare, dirt, xx, yy, x0 + 10 * k, y0 + 10 * k, x1 - 10 * k, y1 - 10 * k, k, r)
        elif kind in (5, 16, 21):                                        # a stiffening swage pressed into the plate
            for m in range(int(r.integers(1, 4))):
                b = y0 + h * (m + 1) / 4 if w >= h else None
                if b is not None: ridge(H, xx, yy, x0 + 18 * k, b, x1 - 18 * k, b, 5 * k, 2.6 * k)
                else: a = x0 + w * (m + 1) / 4; ridge(H, xx, yy, a, y0 + 18 * k, a, y1 - 18 * k, 5 * k, 2.6 * k)
        elif kind == 6:                                        # a patch welded over an old hole, not quite square
            patch(H, C, bare, dirt, xx, yy, cx, cy, r.uniform(0.22, 0.36) * T, r.uniform(0.16, 0.3) * T, r.uniform(-0.5, 0.5), k, r)
        elif kind == 7:                                         # worn hazard paint along one side
            stripes(C, bare, xx, yy, x0 + 7 * k, y1 - 17 * k, x1 - 7 * k, y1 - 7 * k, k, hf.fbm(n, n, 14 * k, seed + 40 + q, 4))
    if trench:
        y0, y1 = ty * u, (ty + 1) * u
        sl = (slice(y0, y1), slice(0, n)); d = np.minimum(yy[sl] - y0, y1 - 1 - yy[sl])
        low = 2 if calm else 11                                 # (calm: the pipes' channel shallow and light, or it's a black bar behind the robots)
        H[sl] = np.where(d < 7 * k, 1.8 * k, -low * k); C[sl] = np.where((d < 7 * k)[..., None], BASE * 1.05, BASE * (0.78 if calm else 0.42))
        bare[sl] = np.where(np.abs(d - 6 * k) < 1.4 * k, 0.9, 0)
        for m, (o, w2, col) in enumerate([(-9.5, 4.2, (0.42, 0.40, 0.37)), (-0.5, 3.4, (0.30, 0.33, 0.37)), (7, 2.4, (0.42, 0.25, 0.13)), (11.6, 1.7, (0.16, 0.18, 0.21))]):
            e = np.abs(yy[sl] - (y0 + y1) / 2 - o * k - 0.8 * k * np.sin(xx[sl] / (60 * k) + m)) / (w2 * k)
            m2 = e < 1; H[sl] = np.where(m2, (1 - low) * k + w2 * k * (0.8 if calm else 2) * np.sqrt(np.clip(1 - e * e, 0, 1)), H[sl]); C[sl] = np.where(m2[..., None], np.array(col) * 0.5 + BASE * 0.4 if calm else np.array(col), C[sl])
        for a in np.arange(T * 0.5, n, T * 1.0):                # straps over the pipes, a cover plate now and then
            if r.random() < (0.9 if calm else 0.3):
                m2 = (np.abs(xx[sl] - a) < T * (0.488 if calm else 0.46)) & (d > 3 * k); H[sl] = np.where(m2, 2.4 * k, H[sl]); C[sl] = np.where(m2[..., None], BASE * 0.98, C[sl]); bare[sl] = np.where(m2 & (np.abs(np.abs(xx[sl] - a) - T * (0.478 if calm else 0.45)) < 1.3 * k), 0.9, bare[sl])
            else:
                m2 = (np.abs(xx[sl] - a) < 3.5 * k) & (d > 4 * k); H[sl] = np.where(m2, -1.0 * k, H[sl]); C[sl] = np.where(m2[..., None], BASE * 1.1, C[sl])
    # dents and one or two hard knocks
    for _ in range(int(r.integers(10, 18))):
        a, b, s = r.uniform(0, n), r.uniform(0, n), r.uniform(5, 22) * k
        H -= r.uniform(0.8, 2.6) * k * np.exp(-((xx - a) ** 2 + ((yy - b) * r.uniform(0.7, 1.4)) ** 2) / (2 * s * s))
    return H, C, bare, dirt


def rivet(H, C, bare, x, y, s):
    X, Y, q = int(x), int(y), int(s * 2 + 2)
    n = H.shape[0]
    if X - q < 0 or Y - q < 0 or X + q >= n or Y + q >= n: return
    b, a = np.mgrid[-q:q + 1, -q:q + 1]
    e = np.clip(1 - (a * a + b * b) / (s * s), 0, 1)
    H[Y - q:Y + q + 1, X - q:X + q + 1] += 1.5 * s * 0.62 * np.sqrt(e)
    bare[Y - q:Y + q + 1, X - q:X + q + 1] = np.maximum(bare[Y - q:Y + q + 1, X - q:X + q + 1], 0.5 * (e > 0.5))


def box(xx, yy, cx, cy, w, h, a=0.0, r=0.0):
    """Signed distance inside a turned, rounded box, px."""
    c, s = np.cos(a), np.sin(a)
    X, Y = np.abs((xx - cx) * c + (yy - cy) * s) - w / 2 + r, np.abs(-(xx - cx) * s + (yy - cy) * c) - h / 2 + r
    return -(np.hypot(np.maximum(X, 0), np.maximum(Y, 0)) + np.minimum(np.maximum(X, Y), 0) - r)


def hatch(H, C, bare, dirt, xx, yy, cx, cy, w, h, k, r):
    o = box(xx, yy, cx, cy, w + 12 * k, h + 12 * k, 0, 9 * k); i = box(xx, yy, cx, cy, w, h, 0, 6 * k)
    m = o > 0
    H[m] = np.where(i[m] > 0, np.where(i[m] < 2.4 * k, -3.5 * k, 1.0 * k), 3.4 * k * np.clip(o[m] / (2 * k), 0, 1))
    C[m] = np.where((i[m] > 0)[..., None], BASE * 0.86, BASE * 1.08)
    bare[m] = np.maximum(np.exp(-((o[m] - 2 * k) / (1.4 * k)) ** 2) * 0.8, 0)
    dirt[m] = np.maximum(dirt[m], np.exp(-np.abs(i[m]) / (4 * k)) * 0.8)
    for s in (-1, 1):                                           # hinges, and a bar to lift it by
        b = box(xx, yy, cx + s * w * 0.28, cy - h / 2 - 2 * k, 9 * k, 7 * k, 0, 2 * k); H[b > 0] = 5.5 * k; C[b > 0] = BASE * 0.7
    b = box(xx, yy, cx, cy + h * 0.24, w * 0.34, 4 * k, 0, 2 * k); H[b > 0] = 4.6 * k; C[b > 0] = np.array([0.52, 0.43, 0.20]); bare[b > 0] = 0.35


def vent(H, C, bare, dirt, xx, yy, cx, cy, w, h, k, dark=0.18, deep=10):
    o = box(xx, yy, cx, cy, w + 9 * k, h + 9 * k, 0, 4 * k); i = box(xx, yy, cx, cy, w, h, 0, 2 * k); m = o > 0
    H[m] = 2.2 * k; C[m] = BASE * 0.95; bare[m] = np.exp(-((o[m] - 1.6 * k) / (1.2 * k)) ** 2) * 0.7
    s = ((yy - cy + h / 2) / (8.5 * k)) % 1; m = i > 0; op = m & (s > 0.42)
    H[m] = np.where(s[m] > 0.42, -deep * k, 1.8 * k - 3 * k * s[m]); C[op] = BASE * dark; bare[op] = 0
    dirt[:] = np.maximum(dirt, 0.75 * np.exp(-np.maximum(-o, 0) / (10 * k)) * (yy > cy - h / 2) * (o < 0))


def grating(H, C, bare, dirt, xx, yy, x0, y0, x1, y1, k, r):
    m = (xx > x0) & (xx < x1) & (yy > y0) & (yy < y1); s = ((xx - x0) / (5.2 * k)) % 1; t = ((yy - y0) / (26 * k)) % 1
    bar = m & ((s < 0.34) | (t < 0.12)); hole = m & ~bar
    e = np.abs(yy - (y0 + (y1 - y0) * r.uniform(0.3, 0.7))) / (9 * k); pipe = hole & (e < 1)
    H[hole] = -20 * k; C[hole] = BASE * 0.16; H[pipe] = -15 * k + 7 * k * np.sqrt(np.clip(1 - e[pipe] ** 2, 0, 1)); C[pipe] = np.array([0.32, 0.24, 0.17])
    H[bar] = 0.6 * k; C[bar] = BASE * 0.9; bare[bar] = 0.25


def mesh(H, C, bare, dirt, xx, yy, x0, y0, x1, y1, k, r, col=None):
    """A fine steel grating to walk on, in a flat frame: nearly as bright as the plates round it, what's below it only guessed at."""
    col = BASE if col is None else col; d = np.minimum(np.minimum(xx - x0, x1 - xx), np.minimum(yy - y0, y1 - yy)); m = d > 0; fr = m & (d < 6 * k); inn = d >= 6 * k; along = x1 - x0 >= y1 - y0
    u, v = (xx - x0, yy - y0) if along else (yy - y0, xx - x0); s = (u / (4.6 * k)) % 1; t = (v / (15 * k)) % 1; bar = inn & ((s < 0.60) | (t < 0.22)); hole = inn & ~bar; joint = inn & ((u % (0.5 * 96 * k)) < 2.4 * k)
    H[hole] = -5 * k; C[hole] = col * 0.50; H[bar] = 0.2 * k + 1.0 * k * (t[bar] < 0.22); C[bar] = col * 0.97; H[joint] = 1.2 * k; C[joint] = col * 1.0; H[fr] = 2.4 * k * np.clip(d[fr] / (1.6 * k), 0, 1); C[fr] = col * 1.02
    bare[inn] = 0; bare[fr] = 0.35 * np.exp(-((d[fr] - 2 * k) / (1.4 * k)) ** 2); dirt[inn] = 0.08; dirt[fr] = 0.05
    for a in (x0 + 3.2 * k, x1 - 3.2 * k):                       # bolts at its corners and halfway
        for b in (y0 + 3.2 * k, (y0 + y1) / 2, y1 - 3.2 * k): rivet(H, C, bare, a, b, 1.7 * k)


def ridge(H, xx, yy, x0, y0, x1, y1, w, h):
    L = np.hypot(x1 - x0, y1 - y0) + 1e-3; t = np.clip(((xx - x0) * (x1 - x0) + (yy - y0) * (y1 - y0)) / L ** 2, 0, 1)
    d = np.hypot(xx - x0 - t * (x1 - x0), yy - y0 - t * (y1 - y0)); H += h * np.clip(1 - (d / w) ** 2, 0, 1)


def patch(H, C, bare, dirt, xx, yy, cx, cy, w, h, a, k, r):
    o = box(xx, yy, cx, cy, w, h, a, 5 * k); m = o > 0
    H[m] += 2.6 * k * np.clip(o[m] / (1.5 * k), 0, 1); C[m] = BASE * np.array([1.08, 1.02, 0.94]) * r.uniform(0.86, 1.1)
    bead = np.exp(-(o / (2.4 * k)) ** 2) * (0.6 + 0.4 * np.sin((xx + yy) / (1.5 * k))); H += 1.7 * k * bead; bare[:] = np.maximum(bare, 0.55 * bead)
    dirt[:] = np.maximum(dirt, 0.7 * np.exp(-np.maximum(-o, 0) / (8 * k)) * (o < 0))


def stripes(C, bare, xx, yy, x0, y0, x1, y1, k, wear):
    m = (xx > x0) & (xx < x1) & (yy > y0) & (yy < y1) & (wear < 0.56)
    s = ((xx + yy) / (13 * k)) % 2 < 1
    C[m & s] = np.array([0.50, 0.38, 0.12]); C[m & ~s] = np.array([0.10, 0.105, 0.115]); bare[m] *= 0.3


def flake(C, H, seed, T):
    """The Arbiter's white paint, come off to the grey under it: most along the seams (where H dips) and in broad ragged patches."""
    n, k = H.shape[0], T / 96
    a = hf.fbm(n, n, 150 * k, seed + 50, 6, 0.62) + 0.22 * np.clip(-(H - hf.blur(H, 9 * k)) / (2 * k), 0, 1) - 0.10 * (hf.fbm(n, n, 520 * k, seed + 51, 3) - 0.5)
    m = hf.smooth(0.745, 0.775, a); edge = np.clip(m - ndi.shift(m, (2 * k, 2 * k), order=1, mode='grid-wrap'), 0, 1)
    return C * (1 - m[..., None]) + m[..., None] * np.array([0.655, 0.655, 0.645]) * (C.mean(2, keepdims=True) / 0.70), H - 0.8 * k * m, 0.6 * edge


def finish(H, C, bare, dirt, seed, T, worn=1.0):
    """Scratches, grain, bare metal and grime over the plates (worn: how much of it), then the light."""
    n, k, r = H.shape[0], T / 96, hf.rng(seed + 900)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    grain = hf.fbm(n, n, 5, seed + 1, 2); mott = hf.fbm(n, n, 44 * k, seed + 2, 5); big = hf.fbm(n, n, 260 * k, seed + 3, 4); streak = ndi.gaussian_filter1d(hf.rng(seed + 4).random((n, n)).astype(np.float32), 14 * k, axis=1, mode='wrap')
    streak = (streak - streak.mean()) / streak.std()
    C = C * (1 + 0.10 * (grain - 0.5) + worn * 0.42 * (mott - 0.5) + worn * 0.40 * (big - 0.5) + 0.012 * streak)[..., None]
    H = H + 0.5 * (grain - 0.5) * k + 2.0 * (mott - 0.5) * k
    # scratches: thin, mostly along the ways things are dragged
    from PIL import Image, ImageDraw
    im = Image.new('L', (n * 2, n * 2)); dr = ImageDraw.Draw(im)
    for _ in range(int(900 * (n / 1536) ** 2)):
        a, b = r.uniform(0, 2 * n, 2); t = r.normal(0, 0.25) + (0 if r.random() < 0.6 else np.pi / 2) if r.random() < 0.7 else r.uniform(0, np.pi)
        L = r.exponential(34) * k + 6; c = int(r.uniform(40, 170)); bend = r.normal(0, 0.2)
        p = [(a + L * s * np.cos(t + bend * s), b + L * s * np.sin(t + bend * s)) for s in (0, 0.5, 1)]
        dr.line(p, fill=c, width=1 if r.random() < 0.85 else 2)
    sc = worn * np.asarray(im.resize((n, n), Image.BOX), np.float32) / 255
    H = H - 0.8 * k * sc
    bare = np.clip(bare * (0.4 + 1.3 * hf.smooth(0.42, 0.6, mott)) + 0.75 * sc, 0, 1)
    C = C * (1 - 0.62 * worn * (dirt * (0.45 + 0.9 * hf.smooth(0.35, 0.65, mott)))[..., None] * np.array([0.86, 0.95, 1.0])) + bare[..., None] * np.array([0.17, 0.175, 0.18])
    rust = hf.smooth(0.62, 0.8, hf.fbm(n, n, 70 * k, seed + 8, 5)) * np.clip(dirt * 1.4 + 0.12, 0, 1)
    C = C * (1 - 0.35 * rust[..., None]) + rust[..., None] * np.array([0.10, 0.052, 0.024])
    return hf.lit(H, np.clip(C, 0, 1), reach=26 * k, relief=1.0, sheen=0.07 + 0.10 * bare)


def pale(sheet, T):
    """The Arbiter's deck in the Accord's old warm white, a plain light ground for small dark robots: its paint raised, its seams let up a little."""
    k = T / 96; v = sheet.mean(2); far = hf.blur(v, 22 * k); v2 = v + 0.52 * np.clip(far - v, 0, 1) * (v < far); up = hf.smooth(0.15, 0.45, v2)
    g = (v2 / np.maximum(v, 0.02)) * (1 + 0.50 * up); p = sheet * g[..., None] * (1 + up[..., None] * np.array([0.045, 0.0, -0.070]))
    return np.where(p > 0.80, 0.80 + 0.17 * np.tanh((p - 0.80) / 0.17), p)       # (the brightest let down softly: worn paint, not a lamp)


def wear(n, tiles, seed):
    """The grey sheet laid over everything in overlay: soft stains, soot, wheel tracks, frost."""
    T = n / tiles; r = hf.rng(seed)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    v = 0.5 + 0.55 * (hf.fbm(n, n, 7 * T, seed, 5) - 0.5) + 0.30 * (hf.fbm(n, n, 1.6 * T, seed + 1, 5) - 0.5)
    wx, wy = hf.fbm(n, n, 1.2 * T, seed + 2, 4) - 0.5, hf.fbm(n, n, 1.2 * T, seed + 3, 4) - 0.5

    def at(cx, cy): return (xx - cx + n / 2) % n - n / 2, (yy - cy + n / 2) % n - n / 2
    for _ in range(11):                                         # soot, blown one way, ragged
        a, b = at(*r.uniform(0, n, 2)); s = r.uniform(0.7, 1.9) * T; t = r.uniform(0, 6.28)
        u, w = a * np.cos(t) + b * np.sin(t), -a * np.sin(t) + b * np.cos(t)
        d = np.hypot(u / (1.0 + 0.7 * (u > 0)), w * 1.25) / s + 2.6 * wx
        v -= r.uniform(0.10, 0.25) * np.clip(1 - d, 0, 1) ** 1.3
    for _ in range(9):                                          # spills: a flat stain with a darker rim
        a, b = at(*r.uniform(0, n, 2)); s = r.uniform(0.35, 1.0) * T; d = np.hypot(a, b) / s + 2.2 * wy
        v -= 0.07 * hf.smooth(1.0, 0.9, d) + 0.08 * np.exp(-((d - 0.93) / 0.07) ** 2)
    for _ in range(9):                                          # tracks worn by wheels, in pairs, curving
        y0 = r.uniform(0, n); amp, fr, ph = r.uniform(0.2, 1.2) * T, int(r.integers(1, 3)), r.uniform(0, 6.28); vert = r.random() < 0.45
        U, W = (yy, xx) if vert else (xx, yy); c = y0 + amp * np.sin(2 * np.pi * fr * U / n + ph)
        fade = hf.smooth(0.42, 0.62, hf.noise(n, n, 4 * T, int(r.integers(1e6))))
        for o in (-0.17, 0.17):
            e = ((W - c - o * T + n / 2) % n - n / 2) / (0.055 * T); v += 0.055 * np.exp(-e * e) * fade * (1 if r.random() < 0.5 else -1)
    fr = hf.smooth(0.63, 0.82, hf.fbm(n, n, 3.2 * T, seed + 9, 6))   # frost: pale, crystalline
    v += 0.16 * fr * (0.5 + 1.0 * hf.fbm(n, n, 6, seed + 10, 2))
    return np.clip(np.where(v < 0.42, 0.42 - 0.20 * np.tanh((0.42 - v) / 0.20), v), 0.08, 0.92)      # (the darkest let up: a stain, not a hole)


if __name__ == '__main__':
    out = sys.argv[1]; T = int(sys.argv[2]) if len(sys.argv) > 2 else 96; arb = 'arb' in sys.argv
    os.makedirs(out, exist_ok=True)
    if arb:
        BASE = np.array([0.700, 0.690, 0.655]); TONES = [(1, 1, 1), (0.97, 0.97, 0.975), (1.03, 1.03, 1.02), (0.985, 0.97, 0.94), (0.95, 0.955, 0.97), (1.02, 1.0, 0.97), (0.90, 0.91, 0.93), (1.04, 1.035, 1.025)]
    n = 8 * T; sheet = np.zeros((2 * n, 2 * n, 3), np.float32)
    parts = [np.zeros((2 * n, 2 * n) + s, np.float32) for s in ((), (3,), (), ())]
    for q in range(4):
        for p, b in zip(parts, block((6200 if arb else 4100) + 17 * q, T, arb)):
            p[(q // 2) * n:(q // 2 + 1) * n, (q % 2) * n:(q % 2 + 1) * n] = b
    if arb:
        parts[1], parts[0], e = flake(parts[1], parts[0], 6277, T); parts[2] = np.maximum(parts[2], 0.4 * e); sheet = pale(finish(*parts, 6277, T, 0.55), T)
        print('arb: mean', (sheet.mean((0, 1)) * 255).round(1), 'sd', round(float(sheet.mean(2).std() * 255), 1))
        hf.save(os.path.join(out, 'arb-plate.webp'), sheet, q=74); sys.exit()
    sheet = finish(*parts, 4177, T)
    print('deck: mean', (sheet.mean((0, 1)) * 255).round(1), 'sd', round(float(sheet.mean(2).std() * 255), 1))
    hf.save(os.path.join(out, 'deck-plate.webp'), sheet, q=80)
    w = wear(1152, 24, 77)
    hf.save(os.path.join(out, 'deck-wear.webp'), np.dstack([w] * 3), q=78)

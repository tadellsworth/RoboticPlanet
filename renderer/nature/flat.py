"""The two landmarks that lie flat in the ground, seen straight down: Glass Lake (clear ice, frozen to its bed) and Silent Crater.
Used by landmarks.py (python3 nature/landmarks.py <out> lake crater); drawn in tiles, x right, y down, the sun from the upper left.
Both are drawn with the ground, whose light grades them for the hour: day pictures only.
"""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

SUN = np.array((-0.62, -0.58, 0.53))   # lower than for the standing ones: what is flat needs the long light to be read
G = ndimage.gaussian_filter


def hexc(h): return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255.0
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * (t[..., None] if np.ndim(t) else t)


def noise(x, y, f, seed, octaves=4, sx=1.0, sy=1.0):
    """Soft noise at (x, y) tiles, f waves a tile (sx, sy: drawn out along x or y), about -1 to 1."""
    z = np.zeros_like(x); a, tot = 1.0, 0.0; r = np.random.default_rng(seed)
    for _ in range(octaves):
        g = r.uniform(-1, 1, (128, 128)); o = r.uniform(0, 128, 2)
        z += a * ndimage.map_coordinates(g, [(y * f * sy + o[1]) % 128, (x * f * sx + o[0]) % 128], order=3, mode='grid-wrap'); tot += a; a *= 0.5; f *= 2.03
    return z / tot * 1.7


def cells(x, y, f, seed, lo, hi):
    """The cells of points strewn f to a tile: which one, how far to its edge (tiles), which edge."""
    r = np.random.default_rng(seed); n = int((hi[0] - lo[0]) * (hi[1] - lo[1]) * f * f); P = r.uniform(lo, hi, (n, 2)); q = np.stack([x.ravel(), y.ravel()], 1)
    _, i = cKDTree(P).query(q, k=2, workers=2); a, b = P[i[:, 0]], P[i[:, 1]]; d = b - a; L = np.hypot(d[:, 0], d[:, 1]); e = ((a + b) / 2 - q); e = (e * d).sum(1) / np.maximum(L, 1e-6)
    lo2, hi2 = np.minimum(i[:, 0], i[:, 1]), np.maximum(i[:, 0], i[:, 1]); edge = (lo2 * 7919 + hi2 * 104729) % 1000003
    s = x.shape; return i[:, 0].reshape(s), e.reshape(s), edge.reshape(s)


def pick(i, seed): return np.random.default_rng(seed).uniform(0, 1, 1000003)[i % 1000003]
def slope(h, step): gy, gx = np.gradient(h, step); return gx, gy


def light(h, step, sun=SUN):
    gx, gy = slope(h, step); n = np.sqrt(gx * gx + gy * gy + 1); return np.maximum(0, (-gx * sun[0] - gy * sun[1] + sun[2]) / n) / sun[2]


def shade(h, step, sun=SUN, reach=1.6, soft=0.05):
    """Where the sun does not get to over the heights h: 0 lit, 1 in shadow."""
    d = np.hypot(sun[0], sun[1]); k = int(reach / step); s = np.full(h.shape, -9.0); up = sun[2] / d
    for i in range(2, k, 2):
        t = i * step; s = np.maximum(s, ndimage.shift(h, (-sun[1] / d * i, -sun[0] / d * i), order=1, mode='nearest') - h - up * t)
    return sm(-soft * 0.3, soft, s)


def lake(n=1024, scale=12.0, over=2):
    m = n * over; v = ((np.arange(m) + 0.5) / m - 0.5) * scale; x, y = np.meshgrid(v, v); st = scale / m; lo, hi = (-6.5, -6.5), (6.5, 6.5)
    e = np.hypot(x / 4.78, y / 3.26); far = np.maximum(e, 0.3); e = e + 0.036 * noise(x, y, 0.42, 1, 2) * sm(0.3, 0.8, far) + 0.030 * noise(x, y, 1.1, 2, 3) + 0.010 * noise(x, y, 6, 3, 3)
    deep = sm(1.0, 0.30, e + 0.10 * noise(x, y, 0.5, 4, 3))
    # the ice itself: black-green over the deep, paler and greyer toward the shore, clouded in places
    c = mix(hexc(0x5d7f83), hexc(0x2b5a66), sm(0.02, 0.35, deep)); c = mix(c, hexc(0x143c4a), sm(0.25, 0.70, deep)); c = mix(c, hexc(0x0a2632), sm(0.6, 1.0, deep)); c = c * (1 + 0.16 * noise(x, y, 0.9, 5, 5))[..., None]
    # its bed, near the shore: stones, seen through it
    bed = np.zeros_like(x)
    for f, w, q in ((3.2, 1.0, 9), (6.5, 0.8, 12)):   # large stones among small, none of them all there
        k, d, _ = cells(x + 0.10 * noise(x, y, 3, q, 2), y + 0.10 * noise(x, y, 3, q + 1, 2), f, q, lo, hi); p = pick(k, q + 40); bed = np.where(p > 0.45, np.maximum(bed, w * (0.35 + 0.75 * pick(k, q + 41)) * sm(0.02, 0.30 / f, d)), bed)
    bed = G(bed, 0.016 / st) + 0.30 * noise(x, y, 5, 10, 4); seen = 0.42 * sm(0.55, 0.05, deep); c = c * (1 + seen * (bed - 0.45))[..., None]; c = mix(c, c * np.array((1.16, 1.02, 0.82)), seen)
    # cracks: great ones right across, each a sheet going down into the ice, and a web of small ones between
    def lines(f, seed, keep, w, bend):
        X = x + bend * noise(x, y, 0.55 * f, seed + 1, 2) + 0.018 * noise(x, y, 5, seed + 2, 3); Y = y + bend * noise(x, y, 0.55 * f, seed + 3, 2) + 0.018 * noise(x, y, 5, seed + 4, 3); _, d, g = cells(X, Y, f, seed, lo, hi)
        p = pick(g, seed + 5); W = w * (0.45 + 1.3 * pick(g, seed + 6) ** 2) * (0.75 + 0.7 * noise(x, y, 3.2, seed + 7, 3)); return np.where(p < keep, 1 - sm(0.35, 1.0, d / np.maximum(W, st * 0.8)), 0) * (0.55 + 0.45 * pick(g, seed + 8)), p
    big, _ = lines(0.62, 20, 0.86, 0.030, 0.35); mid, _ = lines(1.5, 40, 0.62, 0.016, 0.20); web, _ = lines(4.2, 60, 0.55, 0.0085, 0.06)
    inside = sm(1.0, 0.97, e); web *= sm(-0.05, 0.45, noise(x, y, 0.8, 71, 3)); sheet = np.zeros_like(x); src = np.maximum(big, 0.7 * mid)
    for i in range(1, 15): sheet = np.maximum(sheet, ndimage.shift(src, (i * 0.0125 / st * 0.9, i * 0.0125 / st * 0.55), order=1) * (1 - i / 15) ** 1.3)
    tear = np.clip(0.55 + 0.9 * noise(x, y, 5, 72, 4), 0, 1); c = mix(c, hexc(0x86b4bd), 0.42 * sheet * tear * inside); c = mix(c, hexc(0x9fc6cc), 0.30 * G(src, 0.05 / st) * 2.2 * tear * inside)
    # bubbles of gas frozen on their way up, in stacks
    r = np.random.default_rng(80); bub = np.zeros_like(x)
    for cx, cy, q in ((-1.9, 0.9, 40), (1.7, -1.2, 34), (0.6, 1.5, 30), (-2.9, -0.8, 22), (3.0, 0.5, 26), (-0.5, -0.4, 14)):
        for _ in range(q):
            bx, by = r.normal(cx, 0.42), r.normal(cy, 0.30); s = 0.014 + 0.050 * r.random() ** 2.5
            for j in range(4, -1, -1):
                X, Y, S = bx + j * 0.016, by + j * 0.026, s * (0.75 + 0.5 * r.random()); i0, i1, j0, j1 = [int(np.clip((t + scale / 2) / st, 0, m - 1)) for t in (Y - S * 1.5, Y + S * 1.5, X - S * 1.5, X + S * 1.5)]
                if i1 <= i0 or j1 <= j0: continue
                xx, yy = x[i0:i1, j0:j1] - X, y[i0:i1, j0:j1] - Y; a = np.arctan2(yy, xx); rr = np.hypot(xx, yy) / (S * (1 + 0.13 * np.sin(2 * a + bx * 9) + 0.08 * np.sin(5 * a + by * 7))); disc = sm(1.05, 0.80, rr) * (0.62 + 0.38 * sm(0.4, 1.0, rr)); bub[i0:i1, j0:j1] = np.maximum(bub[i0:i1, j0:j1] * (1 - 0.25 * disc), disc * (0.85 - 0.16 * j))
    c = mix(c, hexc(0xb9d3d6), 0.62 * bub * inside * sm(0.98, 0.85, e))
    c = mix(c, hexc(0xcfe2e5), 0.40 * web * inside); c = mix(c, hexc(0xd5e6e9), 0.62 * mid * inside); c = mix(c, hexc(0xe4eff1), 0.85 * big * inside)
    # the sky on it: a broad sheen, broken by how the wind has polished it
    c = c + (0.055 * sm(1.4, -1.2, (x + 1.3 * y) / 3.2 + 0.5 * noise(x, y, 0.7, 90, 3)) * inside)[..., None] * np.array((0.80, 0.95, 1.05)); c = mix(c, hexc(0x9db9bf), 0.20 * sm(0.15, 0.75, noise(x, y, 0.55, 91, 4, 0.55, 1.5)) * inside)
    # a ridge where two sheets have pushed together: broken plates on edge, from shore to shore
    ry = -0.55 + 0.17 * x + 0.36 * noise(x, y * 0, 0.45, 100, 2) + 0.05 * noise(x, y * 0, 3, 101, 2); off = (y - ry); wid = np.maximum(0.035, 0.085 * (0.65 + 0.9 * noise(x, y * 0, 1.1, 102, 3))) * sm(1.02, 0.93, e); k, d, _ = cells(x, y, 13, 103, lo, hi); on = sm(1.1, 0.75, np.abs(off + 0.05 * (pick(k, 104) - 0.5)) / np.maximum(wid, 1e-3)) * (wid > 0.02)
    h = on * (0.03 + 0.07 * pick(k, 105)) + on * 0.55 * ((x * (pick(k, 106) - 0.5)) % 0.4 * 0 + (pick(k, 107) - 0.5) * (d)); lit = np.clip(light(G(h, 0.004 / st), st), 0.25, 1.7); under = np.clip(G(ndimage.shift(on, (0.05 / st, 0.05 / st), order=1), 0.02 / st) - on, 0, 1)
    c = c * (1 - 0.45 * under * inside)[..., None]; c = mix(c, mix(hexc(0x8fb3bd), hexc(0xdbe7ea), pick(k, 108)) * (0.42 + 0.58 * lit)[..., None], 0.95 * on)
    # snow: blown into long low drifts over the ice, banked against the shore and thinning out over the ground beyond
    u, w = 0.90 * x + 0.43 * y, -0.43 * x + 0.90 * y; drift = noise(u, w, 0.8, 110, 5, 0.42, 1.5) + 0.35 * noise(u, w, 3.0, 111, 4, 0.35, 1.6); shore = sm(0.80, 1.02, e); H = 0.36 * drift - 0.27 + 0.66 * shore; snow = sm(0.0, 0.17, H) * (0.55 + 0.45 * sm(0.0, 0.35, H))
    hs = 0.10 * np.clip(H, 0, 0.6) + 0.006 * noise(u, w, 6, 112, 4, 0.5, 1.7) + 0.10 * np.exp(-((e - 1.03) / 0.045) ** 2) * (0.7 + 0.5 * noise(x, y, 2.2, 113, 3)); lit = np.clip(light(G(hs, 0.012 / st), st), 0.2, 1.7); under = G(ndimage.shift(snow, (0.035 / st, 0.035 / st), order=1), 0.02 / st)
    c = c * (1 - 0.30 * np.clip(under - snow, 0, 1))[..., None]; sc = mix(hexc(0x8ea3bd), hexc(0xe3eaf0), np.clip(lit * 0.78 - 0.05, 0, 1)); c = mix(c, sc, 0.94 * snow)
    # rocks of the shore, through the snow
    out = sm(1.17, 1.035, e + 0.055 * noise(x, y, 1.7, 120, 4) + 0.03 * noise(x, y, 7, 121, 3)); r = np.random.default_rng(122); hr = np.zeros_like(x)
    for i in range(46):
        a = r.uniform(0, 6.2832); q = 1.0 + 0.055 * r.normal(); X, Y, S = 4.80 * q * np.cos(a), 3.28 * q * np.sin(a), 0.045 + 0.17 * r.random() ** 3; i0, i1, j0, j1 = [int(np.clip((t + scale / 2) / st, 0, m - 1)) for t in (Y - S * 1.6, Y + S * 1.6, X - S * 1.6, X + S * 1.6)]
        xx, yy = x[i0:i1, j0:j1] - X, y[i0:i1, j0:j1] - Y; t = r.uniform(0, 3.14); p, w2 = xx * np.cos(t) + yy * np.sin(t), (-xx * np.sin(t) + yy * np.cos(t)) * 1.35; f = np.max([p * np.cos(g) + w2 * np.sin(g) - S * (0.72 + 0.4 * r.random()) for g in np.arange(7) * 0.8976 + r.random()], 0); hr[i0:i1, j0:j1] = np.maximum(hr[i0:i1, j0:j1], np.minimum(np.clip(-f * 1.4, 0, None), S * (0.75 + 0.2 * np.sin(p / S * 2.1 + 1))))
    hr = hr + (hr > 0) * 0.012 * noise(x, y, 14, 123, 4); rk = sm(0.0, 0.012, hr); lit = np.clip(light(G(hr, 0.006 / st), st), 0.12, 1.6); cap = sm(0.35, 0.75, light(G(hr, 0.02 / st), st) - 0.55 + 0.5 * noise(x, y, 6, 124, 3)) * sm(0.02, 0.06, hr) * 0
    under = shade(np.maximum(hr, 0), st, reach=0.45); c = c * (1 - 0.45 * under * (1 - rk))[..., None]; c = mix(c, (hexc(0x5e5f60) * (1 + 0.28 * noise(x, y, 7, 125, 4))[..., None]) * (0.35 + 0.72 * lit)[..., None], rk * (1 - 0.7 * cap)); out = np.maximum(out, np.maximum(rk, 0.45 * under * (e > 1.02)))
    return down(np.concatenate([np.clip(c, 0, 1), out[..., None]], -1), over)


def crater(n=768, scale=8.0, over=2):
    m = n * over; v = ((np.arange(m) + 0.5) / m - 0.5) * scale; x, y = np.meshgrid(v, v); st = scale / m; r0 = np.hypot(x, y); a = np.arctan2(y, x); lo, hi = (-4.5, -4.5), (4.5, 4.5)
    ca, sa = np.cos(a), np.sin(a); R = 2.72 * (1 + 0.055 * noise(ca, sa, 0.9, 1, 2) + 0.030 * noise(ca, sa, 2.6, 2, 3)); q = (r0 + 0.05 * noise(x, y, 2.4, 3, 4)) / R
    # the bowl: a sharp rim, walls that have slumped in steps, a flat floor, the peak in its middle; outside, what was thrown out
    on = sm(0.44, 0.60, q) * sm(1.0, 0.90, q); cu, su = ca + 0.16 * noise(x, y, 1.1, 25, 3), sa + 0.16 * noise(x, y, 1.1, 26, 3); qw = q + on * (0.050 * noise(cu, su, 1.9, 31, 3) + 0.028 * noise(x, y, 1.6, 22, 3)); slid = sm(0.02, 0.30, noise(cu, su, 1.25, 33, 2))   # (the steps run into each other, and here and there the whole wall has slid down smooth)
    wall = np.interp(qw, [0, 0.42, 0.52, 0.60, 0.66, 0.70, 0.79, 0.835, 0.93, 1.0], [0, 0.0, 0.03, 0.15, 0.17, 0.27, 0.31, 0.44, 0.55, 0.70]); even = np.interp(q, [0, 0.42, 0.56, 0.75, 0.90, 1.0], [0, 0.0, 0.05, 0.25, 0.48, 0.70]); wall = G(wall + (even - wall) * 0.80 * slid, 0.015 / st) + on * 0.016 * noise(cu, su, 8.0, 34, 3); terr = 0.05 * noise(ca, sa, 3.4, 4, 3) * np.exp(-((q - 0.73) / 0.16) ** 2)
    outer = 0.70 * np.maximum(q, 1) ** -4.2 - 0.02; h = np.where(q < 1, wall + terr, outer); ray = noise(ca, sa, 5.5, 5, 4); h = h + sm(0.98, 1.06, q) * np.exp(-(q - 1) * 3.4) * (0.085 * ray + 0.05 * noise(x, y, 3.0, 6, 4))
    pk = np.hypot(x + 0.03 + 0.14 * noise(x, y, 1.7, 7, 3), y + 0.02 + 0.14 * noise(x, y, 1.7, 77, 3)); peak = 0.60 * np.exp(-(pk / 0.42) ** 1.5) * (1 + 0.30 * noise(x, y, 2.6, 8, 4)) + 0.17 * np.exp(-(((x - 0.47) / 0.22) ** 2 + ((y - 0.22) / 0.17) ** 2)); h = h + peak
    f = np.random.default_rng(9)
    for i in range(150):   # small ones, later than it
        s = 0.022 + 0.24 * f.random() ** 5; X, Y = f.uniform(-3.9, 3.9, 2)
        if np.hypot(X, Y) < 0.75 or abs(np.hypot(X, Y) - 2.7) < s * 1.2 and s > 0.1: continue
        i0, i1, j0, j1 = [int(np.clip((t + scale / 2) / st, 0, m - 1)) for t in (Y - s * 2.6, Y + s * 2.6, X - s * 2.6, X + s * 2.6)]; d = np.hypot((x[i0:i1, j0:j1] - X), (y[i0:i1, j0:j1] - Y) * (0.9 + 0.2 * f.random())) / s; h[i0:i1, j0:j1] += s * (np.where(d < 1, 0.52 * d ** 2.2 - 0.36, 0.16 * np.maximum(d, 1) ** -4) ) * sm(2.6, 1.6, d)
    k, d, _ = cells(x, y, 9, 10, lo, hi); big = pick(k, 11); where = (0.10 + 0.9 * np.exp(-((q - 0.60) / 0.11) ** 2) + 0.8 * np.exp(-(pk / 0.6) ** 2) + 0.55 * np.exp(-((q - 1.06) / 0.09) ** 2)) * (0.6 + 0.8 * noise(x, y, 1.3, 12, 3)); stone = np.where(big < 0.17 * where, np.clip(d - 0.022 * pick(k, 13) - 0.012, 0, 0.05), 0); h = h + stone * 1.3   # blocks fallen from the walls
    h = G(h + 0.016 * noise(x, y, 4.5, 14, 5), 0.0075 / st); far = G(h, 0.026 / st); lit = np.where(q < 1.0, light(h, st), 0) + np.where(q < 1.0, 0, light(far, st));   # (outside, broader light: the ground there has its own grain)
    sh = shade(h, st, reach=2.2, soft=0.07); occ = np.clip((G(h, 0.16 / st) - h) * 2.2, 0, 0.5)
    L = 0.28 + 0.72 * np.clip(lit, 0, 2.0) ** 0.85 * (1 - 0.72 * sh) - 0.40 * occ; tint = 1 + 0.10 * noise(x, y, 1.1, 16, 4); fresh = sm(0.55, 1.0, np.hypot(*slope(G(h, 0.02 / st), st))) * 0.22
    # light and shadow laid over the ground that is there, whose own grain goes on across it; inside, half of it its own finer dust
    core = 0.58 * sm(1.06, 0.98, q); g = np.array((0.420, 0.430, 0.462)) * (tint * (1 + 0.16 * noise(x, y, 2.6, 18, 4)) + fresh)[..., None] * L[..., None]
    edge = np.where(q < 1, 1, sm(3.98, 3.05, r0 + 0.35 * noise(x, y, 1.0, 19, 3)) * sm(3.78, 3.50, np.maximum(abs(x), abs(y))));   # (nothing left of it at the edge of the picture)
    k2 = (G(L + 0.6 * fresh * (q < 1), 0.022 / st) - 1.0) * edge; over_a = np.where(k2 < 0, np.clip(-k2 * 1.02, 0, 0.80), np.clip(k2 * 0.62, 0, 0.45)); bright = 0.10 * sm(0.05, 0.6, ray) * sm(0.99, 1.05, q) * np.exp(-np.maximum(q - 1, 0) * 3.0) * edge; ink = np.where((k2 < 0)[..., None], np.array((0.05, 0.055, 0.07)), np.array((0.90, 0.92, 0.97)))
    A2 = 1 - (1 - over_a) * (1 - bright); ink = (ink * (over_a * (1 - bright))[..., None] + 0.86 * bright[..., None]) / np.maximum(A2, 1e-4)[..., None]; A = core + A2 * (1 - core); c = (g * core[..., None] + ink * (A2 * (1 - core))[..., None]) / np.maximum(A, 1e-4)[..., None]
    return smoother(down(np.concatenate([np.clip(c, 0, 1), np.where(A < 0.012, 0, A)[..., None]], -1), over), np.array((0.45, 0.46, 0.49)), 6)


def smoother(p, ground, s):
    """The same picture on ground of that colour, with all its detail in the colour and what is see-through left smooth: half the bytes, and no steps to see in it."""
    c, a = p[..., :3], p[..., 3:]; b = G(ndimage.maximum_filter(a[..., 0], 2 * s + 1), s)[..., None]; c = (c * a + ground * (b - a)) / np.maximum(b, 1e-3); return np.concatenate([np.clip(c, 0, 1), np.where(b < 0.012, 0, b)], -1)


def down(p, k):
    """Smaller by k, colour weighed by how solid it is."""
    a = p[..., 3:]; q = np.concatenate([p[..., :3] * a, a], -1); n = p.shape[0] // k; q = q.reshape(n, k, n, k, 4).mean((1, 3)); return np.concatenate([q[..., :3] / np.maximum(q[..., 3:], 1e-4), q[..., 3:]], -1)

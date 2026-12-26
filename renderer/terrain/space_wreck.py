"""The Graveyard's dead ships, straight down: buckled hull plates over their frames, torn off at the edges, burnt and frosted.

  python3 renderer/terrain/space_wreck.py <out dir> [px a tile, 96] [which: plate rim hull heap, all]

A height map like the station's (space_deck.py, whose rivets, hatches and finish it uses). See ART_GUIDE.md, "Space: the shared look".
writes
  wreck-plate.webp   16 x 16 tiles in four blocks of 8 x 8, as deck-plate.webp: long strakes of plate sunk between the frames
                     under them, some gone (the frames and the floor below seen), gouges and holes from the old fight
  wreck-rim.webp     16 tiles long, four strips each half a tile deep (space beyond them to the north, south, west, east; the
                     last two lie on their side) of the torn edge's bent and burnt lip, and below them the four again: what of
                     the tile is gone, to be cut out of the deck
  wreck-skirt.webp   16 tiles long, three strips 0.95 tile deep (north, west, east): the frames, floors and hull standing out
                     from under a torn edge, from 0.35 tile inside it
  wreck-hull.webp    16 x 2.35 tiles, alpha: the flank under a south edge, from 0.35 tile inside it: dead ports, bare ribs, holes
  wreck-hull-glow.webp   the one or two lights in it that still answer
  wreck-heap.webp    3 x 2 cells of 240 px (2.5 tiles): heaps of torn plate and beams, the crags of the wrecks, with their shade
"""
import os
import sys

import numpy as np
from scipy import ndimage as ndi

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import space_hf as hf  # noqa: E402
import space_deck as sd  # noqa: E402
import space_hull as sh  # noqa: E402

STEEL = np.array([0.560, 0.578, 0.598])       # the dead hulls' gunmetal, painted pale: the game's light makes it dark
TONES = [(1, 1, 1), (0.90, 0.92, 0.95), (1.07, 1.06, 1.04), (1.02, 0.95, 0.87), (0.84, 0.87, 0.92), (1.0, 0.98, 0.95), (1.16, 1.14, 1.11), (0.95, 0.87, 0.80)]


def cuts(r, total, lo, hi):
    """Lengths between lo and hi that add up to total."""
    while True:
        out, left = [], total
        while left > 0:
            v = int(r.integers(lo, hi + 1)); v = left if left - v < lo else v
            out.append(v); left -= v
        if max(out) <= hi + lo - 1: return out


def block(seed, T):
    """One 8 x 8 tile block: (height px, colour, bare metal 0..1, grime 0..1)."""
    n, u, k, r = 8 * T, T // 2, T / 96, hf.rng(seed)
    H = np.zeros((n, n), np.float32); C = np.zeros((n, n, 3), np.float32); bare = np.zeros((n, n), np.float32); dirt = np.zeros((n, n), np.float32)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    w1, w2, w3 = hf.fbm(n, n, 90 * k, seed + 5, 4), hf.fbm(n, n, 30 * k, seed + 6, 4), hf.fbm(n, n, 100 * k, seed + 7, 2)
    fold = np.exp(-(np.abs(hf.fbm(n, n, 150 * k, seed + 8, 2) - 0.5) / 0.012) ** 1.5) * hf.smooth(0.5, 0.66, hf.fbm(n, n, 120 * k, seed + 9, 2))     # hard creases where a sheet has folded
    sag = np.sin(np.pi * ((xx / T) % 1)) ** 2                    # (a frame under every tile's side: thin plate sinks between them)
    plates, y = [], 0
    for h in cuts(r, 16, 2, 5):
        x = 0
        for w in cuts(r, 16, 3, 9): plates.append((x, y, w, h)); x += w
        y += h
    big = [q for q, p in enumerate(plates) if p[2] * p[3] >= 10]; gone = set(r.permutation(big)[:1 + int(r.random() < 0.5)].tolist())
    for q, (px, py, pw, ph) in enumerate(plates):
        x0, y0, x1, y1 = px * u, py * u, (px + pw) * u, (py + ph) * u; sl = (slice(y0, y1), slice(x0, x1)); X, Y = xx[sl], yy[sl]
        d = np.minimum(np.minimum(X - x0, x1 - 1 - X), np.minimum(Y - y0, y1 - 1 - Y))
        tone = np.array(TONES[int(r.integers(len(TONES)))]) * (1 + r.normal(0, 0.05)); lift = r.normal(0, 1.2) * k; g = r.uniform(1.0, 2.6) * k
        v = lift + 1.8 * k * np.clip((d - g) / (3 * k), 0, 1) - sag[sl] * r.uniform(1.0, 5.0) * k * np.clip(d / (20 * k), 0, 1) + (w3[sl] - 0.5) * r.choice([8, 18, 46], p=[0.5, 0.3, 0.2]) * k + np.roll(fold, tuple(r.integers(0, n, 2)), (0, 1))[sl] * 4.5 * k
        # a corner sprung up off its frames
        if r.random() < 0.42:
            a, b = (x0 if r.random() < 0.5 else x1), (y0 if r.random() < 0.5 else y1); e = np.hypot(X - a, Y - b) / (r.uniform(0.5, 1.1) * T); v += r.uniform(6, 13) * k * np.clip(1 - e, 0, 1) ** 1.6
        H[sl] = np.where(d < g, -4.5 * k, v); C[sl] = STEEL * tone
        bare[sl] = np.exp(-((d - g - 1.4 * k) / (1.6 * k)) ** 2) * (0.2 + 0.8 * hf.smooth(0.45, 0.62, w2[sl])); dirt[sl] = np.exp(-np.maximum(d - g, 0) / (6 * k)) * (0.25 + 0.95 * hf.smooth(0.4, 0.65, w1[sl]))
        if r.random() < 0.8:                                    # bolted down along both its long sides, some bolts lost
            for a in np.arange(x0 + 9 * k, x1 - 8 * k, r.choice([15, 19, 24]) * k):
                for b in (y0 + 8 * k, y1 - 8 * k):
                    if r.random() < 0.86: sd.rivet(H, C, bare, a, b, 2.2 * k)
        cx, cy, w, h = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0
        if q in gone:                                           # the plate is gone: its frames, and the floor below them
            hole(H, C, bare, dirt, X, Y, sl, x0, y0, x1, y1, d, w2[sl], w1[sl], k, T, r)
        elif r.random() < 0.13: sd.hatch(H, C, bare, dirt, xx, yy, cx + r.uniform(-0.2, 0.2) * w, cy, r.uniform(0.34, 0.5) * T, r.uniform(0.3, 0.42) * T, k, r)
        elif r.random() < 0.10: sd.vent(H, C, bare, dirt, xx, yy, cx + r.uniform(-0.2, 0.2) * w, cy, r.uniform(0.4, 0.6) * T, min(h - 20 * k, r.uniform(0.25, 0.4) * T), k)
        elif r.random() < 0.13: sd.patch(H, C, bare, dirt, xx, yy, cx + r.uniform(-0.25, 0.25) * w, cy, r.uniform(0.3, 0.55) * T, r.uniform(0.2, 0.36) * T, r.uniform(-0.5, 0.5), k, r)
        elif r.random() < 0.12: sd.stripes(C, bare, xx, yy, x0 + 7 * k, y1 - 19 * k, x1 - 7 * k, y1 - 8 * k, k, w2 + 0.06)
    # the old fight: long gouges with their lips thrown up, small holes punched through, dents
    for _ in range(int(r.integers(2, 4))):
        a, b, t, L = r.uniform(0, n), r.uniform(0, n), r.normal(0.5, 0.7), r.uniform(1.0, 3.2) * T; X = (xx - a + n / 2) % n - n / 2; Y = (yy - b + n / 2) % n - n / 2
        s, e = X * np.cos(t) + Y * np.sin(t), -X * np.sin(t) + Y * np.cos(t) + 26 * k * (w2 - 0.5); wd = r.uniform(3, 6.5) * k * np.sqrt(np.clip(1 - (2 * s / L) ** 2, 0, 1)) * (0.6 + 0.8 * w3) + 1e-3
        m = np.abs(e) < wd; H = np.where(m, H - 9 * k * np.sqrt(np.clip(1 - (e / wd) ** 2, 0, 1)), H + 3.5 * k * np.exp(-(np.abs(e) - wd) / (3 * k)) * (wd > 1)); bare = np.maximum(bare, 0.7 * np.exp(-((np.abs(e) - wd) / (2 * k)) ** 2) * (wd > 1)); C[m] *= 0.45
        dirt = np.maximum(dirt, 0.9 * np.exp(-np.abs(e) / (14 * k)) * np.clip(1.15 - np.abs(2 * s / L), 0, 1) ** 0.7 * hf.smooth(0.3, 0.6, w1))
    A, B = r.uniform(0, n), r.uniform(0, n)
    for _ in range(int(r.integers(4, 8))):                      # (a burst of shot across one place)
        a, b, s = A + r.normal(0, 0.9) * T, B + r.normal(0, 0.55) * T, r.choice([1.8, 2.6, 4.2, 7.5], p=[0.35, 0.3, 0.25, 0.1]) * k; e = np.hypot((xx - a + n / 2) % n - n / 2, (yy - b + n / 2) % n - n / 2) / s * (1 + 0.7 * (w2 - 0.5))
        H = np.where(e < 1, -12 * k, H + 3.2 * k * np.exp(-(e - 1) * 2.2)); C[e < 1] = STEEL * 0.12; bare = np.maximum(bare, 0.8 * np.exp(-((e - 1.2) / 0.3) ** 2)); dirt = np.maximum(dirt, 0.8 * np.exp(-np.maximum(e - 1, 0) / 3))
    for _ in range(int(r.integers(7, 12))):
        a, b, s = r.uniform(0, n), r.uniform(0, n), r.uniform(12, 40) * k; H -= r.uniform(2.5, 7) * k * np.exp(-(((xx - a + n / 2) % n - n / 2) ** 2 + ((yy - b + n / 2) % n - n / 2) ** 2) / (2 * s * s))
    return H, C, bare, dirt


def hole(H, C, bare, dirt, X, Y, sl, x0, y0, x1, y1, d, w2, w1, k, T, r):
    """What a lost plate leaves: a ragged rest of it round the sides, curled up, and frames, stringers and pipes over a dim floor."""
    rest = d - (4 + 30 * np.clip(w1 - 0.42, 0, 1) * 3 + 26 * (w2 - 0.5)) * k; m = rest > 0
    f = np.full(X.shape, -15 * k, np.float32); c = np.tile(STEEL * 0.40, X.shape + (1,)); b = np.zeros(X.shape, np.float32); e = np.full(X.shape, 0.35, np.float32)
    s = np.abs(((X - x0) / (T / 2) + 0.5) % 1 - 0.5) * T / 2; q = s < 5.0 * k; f[q] = -4.5 * k; c[q] = STEEL * 0.92; b[q] = 0.25; e[q] = 0; q = (s < 9 * k) & (s >= 5 * k); f[q] = -11 * k; c[q] = STEEL * 0.7       # frames, with a flange
    for a in np.arange(y0 + 0.36 * T, y1 - 0.2 * T, 0.9 * T): q = np.abs(Y - a) < 3.6 * k; q &= f < -7 * k; f[q] = -7 * k; c[q] = STEEL * 0.8; b[q] = 0.2; e[q] = 0                    # stringers
    for col, o, rad in (((0.40, 0.25, 0.15), r.uniform(0.25, 0.75), 4.5), ((0.30, 0.33, 0.37), r.uniform(0.2, 0.8), 3.2)):
        z = np.abs(Y - (y0 + (y1 - y0) * o) - 7 * k * np.sin(X / (70 * k) + o * 9)) / (rad * k); q = (z < 1) & (f < -8 * k); f[q] = -13 * k + 1.6 * rad * k * np.sqrt(1 - z[q] ** 2); c[q] = col; e[q] = 0.1
    H[sl] = np.where(m, f, H[sl] + np.exp(rest / (7 * k)) * 7 * k * (0.3 + 1.2 * w2)); C[sl] = np.where(m[..., None], c, C[sl]); bare[sl] = np.where(m, b, np.maximum(bare[sl], np.exp(-(rest / (2 * k)) ** 2))); dirt[sl] = np.where(m, e, np.maximum(dirt[sl], 0.7 * np.exp(rest / (16 * k))))


def plates(out, T):
    n = 8 * T; parts = [np.zeros((2 * n, 2 * n) + s, np.float32) for s in ((), (3,), (), ())]
    for q in range(4):
        for p, b in zip(parts, block(5200 + 17 * q, T)): p[(q // 2) * n:(q // 2 + 1) * n, (q % 2) * n:(q % 2 + 1) * n] = b
    H, C, bare, dirt = parts; k = T / 96; N = 2 * n
    frost = hf.smooth(0.60, 0.80, hf.fbm(N, N, 210 * k, 5301, 6, 0.6)); soot = hf.smooth(0.56, 0.80, hf.fbm(N, N, 300 * k, 5302, 6, 0.58))
    C = C * (1 - 0.55 * soot[..., None] * np.array([0.92, 0.97, 1.0])); C = C * (1 - 0.35 * frost[..., None]) + 0.35 * frost[..., None] * np.array([0.60, 0.65, 0.70]) * (0.7 + 0.6 * hf.fbm(N, N, 5, 5303, 2))[..., None]
    s = sd.finish(H, C, bare, dirt, 5277, T); print('wreck: mean', (s.mean((0, 1)) * 255).round(1), 'sd', round(float(s.mean(2).std() * 255), 1))
    hf.save(os.path.join(out, 'wreck-plate.webp'), s, q=74)


def torn(n, T, seed, lo, hi, cell=0.55):
    """A torn edge along n px (it joins up with itself): how far in it is, px: in steps where sheets broke off at their seams, ragged between."""
    r = hf.rng(seed); x = np.arange(n, dtype=np.float32); N = n / T; at, v = [], []; a = 0.0
    while a < N - 0.25: at.append(a); v.append(r.uniform(lo, hi)); a += r.exponential(cell) + 0.22
    j = hf.fbm(1, n, 0.16 * T, seed + 1, 5, 0.62)[0] - 0.5; w = hf.fbm(1, n, 0.5 * T, seed + 2, 3)[0] - 0.5
    lev = np.array(v)[np.clip(np.searchsorted(at, ((x + 30 * j * T / 96) / T) % N, 'right') - 1, 0, len(v) - 1)]
    return np.clip(ndi.gaussian_filter1d(lev, 0.012 * T, mode='wrap') + 0.16 * j + 0.10 * w, 0.02, hi + 0.1) * T


def turn(side, *a):
    """Strips worked out with the deck below and space above, turned to lie as they do on the map (and back: it undoes itself)."""
    if side in 'we': a = [np.swapaxes(v, 0, 1) for v in (np.flip(v, 0) if side == 'e' else v for v in a)]
    elif side == 's': a = [np.flip(v, 0) for v in a]
    return a


def back(side, *a):
    if side in 'we': a = [np.swapaxes(v, 0, 1) for v in a]
    return [np.flip(v, 0) for v in a] if side in 'se' else a


def wrapx(a, m, fn):
    """Work on a strip lengthened by m px of itself at both ends, so its light runs on over its joint."""
    p = fn(*[np.concatenate([v[:, -m:], v, v[:, :m]], 1) for v in a]); return [v[:, m:-m] for v in p]


def rim(T, side, seed):
    n, m, k, r = 16 * T, T // 2, T / 96, hf.rng(seed)
    yy, xx = np.mgrid[0:m, 0:n].astype(np.float32); w = [hf.fbm(m, n, c * k, seed + q, 4) for q, c in ((3, 60), (4, 26), (5, 110))]
    d = yy - torn(n, T, seed, 0.03, 0.26)[None] - 5 * k * (w[1] - 0.5)
    up = (w[2] - 0.40) * 60 * k; H = np.where(d > 0, np.clip(up, -9 * k, 15 * k) * np.exp(-np.maximum(d, 0) / (7 * k)), -26 * k); H += 3 * k * (w[1] - 0.5) * (d > 0)
    C = np.tile(STEEL, (m, n, 1)) * (0.92 + 0.6 * (w[0] - 0.5))[..., None]; char = np.exp(-np.maximum(d, 0) / ((6 + 26 * np.clip(w[0] - 0.35, 0, 1)) * k)); C = C * (1 - 0.80 * char[..., None] * np.array([0.90, 0.96, 1.0]))
    rust = hf.smooth(0.5, 0.7, w[1]) * char; C += rust[..., None] * np.array([0.10, 0.045, 0.015]); bright = np.exp(-(np.maximum(d, 0) / (2.6 * k)) ** 2) * (d > 0) * (0.35 + 0.9 * w[1]); C += bright[..., None] * np.array([0.42, 0.43, 0.44])
    A = np.clip((d + 0.5), 0, 1) * (1 - hf.smooth(9 * k, 24 * k, d + 14 * k * (w[1] - 0.5)))
    def light(H, C0, C1, C2):
        h, c0, c1, c2 = turn(side, H, C0, C1, C2); p = hf.lit(h, np.clip(np.dstack([c0, c1, c2]), 0, 1), reach=30 * k, wrap=False, sheen=0.06); s = hf.shadow(h, 30 * k, wrap=False); return back(side, p[..., 0], p[..., 1], p[..., 2], s)
    p = wrapx((H, C[..., 0], C[..., 1], C[..., 2]), 60, light); S = 1 - p[3]; P = np.dstack(p[:3])
    # (past the lip: only the shade it throws on the deck)
    far = (d > 0) * (1 - A) * S * 0.55 * (1 - hf.smooth(0.8, 1.0, yy / m)); P = P * (A / np.maximum(A + far, 1e-3))[..., None]; A = A + far
    cut = np.clip(0.5 - d, 0, 1); f = side in 'se'
    return (np.flip(P, 0), np.flip(A, 0), np.flip(cut, 0)) if f else (P, A, cut)


def skirt(T, side, seed):
    """Canonical: y = 0 lies 0.35 tile inside the deck's side, space further down."""
    n, m, k, r = 16 * T, int(0.95 * T), T / 96, hf.rng(seed); e0 = 0.35 * T
    yy, xx = np.mgrid[0:m, 0:n].astype(np.float32); w = [hf.fbm(m, n, c * k, seed + q, 4) for q, c in ((3, 60), (4, 24))]
    H = np.full((m, n), -90 * k, np.float32); C = np.tile(STEEL * 0.5, (m, n, 1)).astype(np.float32); A = np.zeros((m, n), np.float32); bare = np.zeros((m, n), np.float32)
    def lay(q, h, col, b=0.0):
        q = q & (h > H); H[q] = np.broadcast_to(h, H.shape)[q]; C[q] = col; A[q] = 1; bare[q] = np.broadcast_to(b, H.shape)[q]
    def X(a): return (xx - a + n / 2) % n - n / 2
    lay(yy < e0 + torn(n, T, seed + 11, 0.16, 0.56, 0.9)[None], -46 * k - 14 * k * np.clip((yy - e0) / (0.5 * T), 0, 1) ** 2 + 6 * k * (w[0] - 0.5), STEEL * 0.62)      # the hull's own shoulder, going down
    e = e0 + torn(n, T, seed + 21, -0.02, 0.30, 0.6)[None]; lay(yy < e, -24 * k + 5 * k * (w[1] - 0.5), STEEL * 0.72, 0.8 * np.exp(-((e - yy) / (2 * k)) ** 2))                         # a floor below the deck
    for q in range(32):                                          # frames standing out past it, bent and broken off, many of them gone
        a = (q + 0.5) * T / 2 + r.normal(0, 5) * k; L = e0 + r.choice([-0.35, 0.02, 0.20, 0.34, 0.50], p=[0.42, 0.17, 0.18, 0.15, 0.08]) * T + r.normal(0, 4) * k; b = r.normal(0, 0.30) * (r.random() < 0.6)
        c = X(a + b * np.maximum(yy - 0.8 * e0, 0) ** 1.35 / T ** 0.35); t = 4.2 * k
        lay((np.abs(c) < 8 * k) & (yy < L - 5 * k + 3 * k * np.sin(c)), -15 * k, STEEL * 0.55); lay((np.abs(c) < t) & (yy < L), -10 * k, STEEL * 0.74, 0.3)
    for o, z in ((0.50, -10), (0.74, -16)):                      # stringers along it, in lengths
        a = 0
        while a < 16:
            L = r.uniform(0.5, 2.6); lay((np.abs(X((a + L / 2) * T)) < L * T / 2) & (np.abs(yy - o * T - 5 * k * np.sin(xx / T * 1.4 + o * 9)) < 2.8 * k), z * k, STEEL * 0.66, 0.25); a += L + r.uniform(0.6, 3.2)
    for _ in range(9):                                           # cables and pipes hanging out
        a, L, b = r.uniform(0, n), e0 + r.uniform(0.15, 0.55) * T, r.normal(0, 0.5); c = X(a + b * (yy / T) ** 2 * T * 0.35 + 5 * k * np.sin(yy / (14 * k) + a)); col = ((0.30, 0.18, 0.10), (0.16, 0.18, 0.21), (0.36, 0.35, 0.32))[int(r.integers(3))]
        lay((np.abs(c) < 1.9 * k) & (yy < L), -4 * k, np.array(col))
    H[: int(0.04 * T)] = 0; C *= (1 + 0.8 * (w[0] - 0.5) + 0.3 * (w[1] - 0.5))[..., None]; C += (bare * hf.smooth(0.35, 0.6, w[1]))[..., None] * 0.20
    def light(H, C0, C1, C2):
        o = {'n': 's', 'w': 'e', 'e': 'w'}[side]; h, c0, c1, c2 = turn(o, H, C0, C1, C2); g = np.gradient(ndi.gaussian_filter(h, 1.0)); p = hf.lit(h, np.clip(np.dstack([c0, c1, c2]), 0, 1), reach=80 * k, wrap=False, sheen=0.04, amb=0.36)
        p = p + np.clip((g[0] + g[1]) / 3, 0, 1)[..., None] * np.array([0.05, 0.065, 0.09]); return back(o, p[..., 0], p[..., 1], p[..., 2])
    P = np.dstack(wrapx((H, C[..., 0], C[..., 1], C[..., 2]), 90, light)); down = np.clip(-H / (60 * k), 0, 1)
    P = P * (1 - 0.55 * down * hf.smooth(0.3, 1, yy / m))[..., None]; P = np.where((yy < e0)[..., None], P * 1.55, P)           # (inside the deck's side the ground's light is laid over it as well)
    A = ndi.gaussian_filter(A, 0.7, mode=('nearest', 'wrap')); return (np.flip(P, 0), np.flip(A, 0)) if side in 'nw' else (P, A)


def hull(T, seed):
    n, m, k, r = 16 * T, int(2.35 * T), T / 96, hf.rng(seed); e0 = 0.35 * T
    yy, xx = np.mgrid[0:m, 0:n].astype(np.float32); yy = yy - e0; w1, w2 = hf.fbm(m, n, 70 * k, seed + 7, 5, 0.6), hf.fbm(m, n, 22 * k, seed + 8, 4)
    H = np.full((m, n), -60 * k, np.float32); C = np.tile(STEEL * 0.5, (m, n, 1)).astype(np.float32); A = np.zeros((m, n), np.float32); G = np.zeros((m, n, 3), np.float32); dirt = np.zeros((m, n), np.float32); bare = np.zeros((m, n), np.float32)
    def X(a): return (xx - a + n / 2) % n - n / 2
    def lay(q, h, col, b=0.0, g=0.1):
        q = q & (h > H); 
        for v, z in ((H, h), (bare, b), (dirt, g)): v[q] = np.broadcast_to(z, H.shape)[q]
        C[q] = col; A[q] = 1
    grey = STEEL * 0.66
    foot = torn(n, T, seed + 3, 0.62, 1.12, 0.9)[None] + 10 * k * (w2 - 0.5); keel = torn(n, T, seed + 4, 0.85, 1.72, 0.7)[None] + 14 * k * (w2 - 0.5)
    lay(yy < keel, -34 * k + 8 * k * (w1 - 0.5), grey * 0.55)                                            # what's left of the lower hull, far under
    for q in range(16):                                          # its ribs: some whole, some snapped short, some bent out of line
        a = (q + 0.5) * T + r.normal(0, 6) * k; L = r.choice([0.9, 1.3, 1.62, 1.9]) * T + r.normal(0, 8) * k; b = r.normal(0, 0.22) * (r.random() < 0.55); c = X(a + b * np.maximum(yy - 0.7 * T, 0) ** 1.4 / T ** 0.4)
        lay((np.abs(c) < 10 * k) & (yy < L - 7 * k), -20 * k, grey * 0.8); lay((np.abs(c) < 4.5 * k) & (yy < L), -12 * k, grey * 1.15, 0.4)
    for y, z in ((0.55, -14), (0.98, -17), (1.34, -20)):         # decks inside, seen end on through the holes
        lay((np.abs(yy - y * T) < 4.5 * k) & (hf.fbm(m, n, 160 * k, seed + int(y * 100), 2) > 0.42) & (yy < keel), z * k, grey * 1.0, 0.5)
    # the plating: strakes of it, dented, holed, gone where the noise says so
    hold = hf.fbm(m, n, 150 * k, seed + 12, 5, 0.62) - 0.10 * hf.smooth(0.2, 1.1, yy / T); y = -e0
    for hgt in (0.35 + 0.30, 0.34, 0.42):
        x = r.uniform(0, 1) * T; end = x + n; y1 = y + hgt * T
        while x < end - 4:
            w = min(end - x, r.uniform(0.7, 2.2) * T); w = end - x if end - x - w < 0.5 * T else w; c = x + w / 2; d = np.minimum(np.minimum(X(c) + w / 2, w / 2 - X(c)), np.minimum(yy - y, y1 - yy)); tone = r.uniform(0.78, 1.15); lift = r.normal(0, 1.4) * k
            if r.random() < 0.86: lay((d > 1.0 * k) & (hold > 0.43) & (yy < foot), lift + 1.5 * k * np.clip(d / (3 * k), 0, 1) + 34 * k * (w1 - 0.5) * 0.35, grey * tone * np.array([1, 0.98 + r.normal(0, 0.03), 0.96 + r.normal(0, 0.05)]), 0.5 * np.exp(-((d - 2 * k) / (1.4 * k)) ** 2) + 0.9 * np.exp(-((hold - 0.43) / 0.008) ** 2), 0.7 * np.exp(-d / (7 * k)) + 0.5 * np.exp(-np.maximum(hold - 0.43, 0) / 0.05))
            x += w
        y = y1
    for a in np.arange(0.3, 16, 0.42):                           # a row of dead ports
        if r.random() < 0.72:
            q = (np.abs(X(a * T)) < 8.5 * k) & (np.abs(yy - 0.42 * T) < 6.5 * k) & (H > -8 * k); H[q] += 2.4 * k; q &= (np.abs(X(a * T)) < 5.5 * k) & (np.abs(yy - 0.42 * T) < 3.8 * k); H[q] -= 7 * k; C[q] = grey * 0.10; bare[q] = 0
            if r.random() < 0.09: G[q] = np.array([1.0, 0.62, 0.28]) * 0.8
    for _ in range(9):                                           # cables hanging out of it
        a, y0, L, b = r.uniform(0, n), r.uniform(0.3, 1.0) * T, r.uniform(0.5, 1.0) * T, r.normal(0, 0.3); c = X(a + b * (yy - y0) + 4 * k * np.sin(yy / (15 * k) + a)); lay((np.abs(c) < 1.8 * k) & (yy > y0) & (yy < y0 + L), -2 * k, np.array(((0.30, 0.18, 0.10), (0.12, 0.13, 0.15))[int(r.integers(2))]))
    P, A, G = sh.under(H, C, A, G, bare, dirt, seed, T, 0.62, 0.30)
    P = P * (0.62 + 0.38 * hf.smooth(-0.02, 0.22, yy / T))[..., None]; P = np.where((yy < 0)[..., None], P * 1.55, P); return P, A, G


def heap(seed, n=400):
    """One heap (drawn at twice its size): plates bent and thrown on each other, the higher the nearer the middle, beams and pipes among them."""
    k, r = n / 400, hf.rng(seed); T = n / 2.5; yy, xx = np.mgrid[0:n, 0:n].astype(np.float32); c = n / 2; X, Y = xx - c, yy - c
    w = [hf.fbm(n, n, q * k, seed + 3 + i, 4, wrap=False) - 0.5 for i, q in enumerate((90, 30))]
    H = np.full((n, n), -1.0, np.float32); C = np.zeros((n, n, 3), np.float32); bare, dirt = np.zeros((n, n), np.float32), np.zeros((n, n), np.float32)
    def lay(q, h, col, b, g):
        q = q & (h > H); H[q] = h[q]; C[q] = col if np.ndim(col) == 1 else col[q]; bare[q] = b[q]; dirt[q] = g[q]
    N = 56
    for i in range(N):                                           # from the lowest and largest to the highest and smallest
        f = i / N; a, e = r.uniform(0, 6.28), (1 - 0.75 * f) * 0.62 * T * np.sqrt(r.random()); x0, y0 = e * np.cos(a), e * np.sin(a); up = (6 + 46 * f * (1 - 0.6 * e / T)) * k + r.uniform(0, 8) * k
        t = r.uniform(0, 3.14); u, v = (X - x0) * np.cos(t) + (Y - y0) * np.sin(t), -(X - x0) * np.sin(t) + (Y - y0) * np.cos(t); kind = r.random()
        if kind < 0.68:                                          # a sheet, bent, its corners torn
            a1, b1 = r.uniform(0.16, 0.44) * T * (1.15 - 0.45 * f), r.uniform(0.10, 0.28) * T * (1.15 - 0.45 * f); d = np.minimum(a1 - np.abs(u + 0.25 * v), b1 - np.abs(v)) + 26 * k * w[1] - 0.10 * T * (r.random() < 0.6) * (u * r.choice([-1, 1]) + v > (a1 + b1) * 0.6)
            gx, gy, bend = r.normal(0, 0.34, 2).tolist() + [r.normal(0, 0.0045) / k]; h = up + gx * u + gy * v + bend * u * u; tone = r.uniform(0.62, 1.25) * STEEL * np.array(TONES[int(r.integers(len(TONES)))]); tone = np.array([0.66, 0.65, 0.61]) * r.uniform(0.7, 1.0) if r.random() < 0.13 else tone
            lay(d > 0, h, tone, 0.95 * np.exp(-(d / (2.6 * k)) ** 2), 0.55 * np.exp(-np.maximum(d, 0) / (12 * k)) + 0.5 * hf.smooth(-0.05, 0.2, w[0]))
        elif kind < 0.90:                                        # a beam: a web and two flanges
            L, b1 = r.uniform(0.35, 0.85) * T, r.uniform(5, 8.5) * k; q = (np.abs(u) < L / 2) & (np.abs(v) < b1); h = up + 8 * k + r.normal(0, 0.22) * u - 7 * k * (np.abs(v) < b1 * 0.55); lay(q, h, STEEL * r.uniform(0.7, 1.05), 0.4 * (np.abs(v) > b1 * 0.55), 0.25 + 0 * u)
        else:                                                    # a pipe
            L, b1 = r.uniform(0.3, 0.8) * T, r.uniform(3, 6) * k; z = (v - 0.0016 / k * u * u * r.choice([-1, 0, 1])) / b1; h = up + 4 * k + 1.6 * b1 * np.sqrt(np.clip(1 - z * z, 0, 1)) + r.normal(0, 0.15) * u; lay((np.abs(z) < 1) & (np.abs(u) < L / 2), h, np.array([(0.42, 0.27, 0.16), (0.33, 0.35, 0.38)][int(r.integers(2))]), 0 * u, 0.2 + 0 * u)
    on = H >= 0; H = np.where(on, H, 0); f = hf.fbm(n, n, 5, seed + 9, 2, wrap=False); C = C * (1 + 0.7 * w[1] + 0.2 * (f - 0.5))[..., None] * (1 - 0.38 * dirt[..., None]) * 1.5 + (bare * (0.5 + 2 * w[1]))[..., None].clip(0, 1) * 0.24
    p = hf.lit(H, np.clip(C, 0, 1), reach=70 * k, wrap=False, sheen=0.05, amb=0.5); s = hf.blur(1 - hf.shadow(H, 110 * k, wrap=False), 2.2 * k, False); near = hf.blur(on.astype(np.float32), 9 * k, False)
    e = np.clip((np.minimum(np.minimum(xx, n - 1 - xx), np.minimum(yy, n - 1 - yy)) / (18 * k)), 0, 1); al = np.where(on, 1.0, np.clip(0.62 * s + 0.5 * near, 0, 0.72)) * e; p = np.where(on[..., None], p * 1.12, np.array([0.02, 0.026, 0.04]))
    q = (n // 2, 2, n // 2, 2); wa = al.reshape(q).mean((1, 3)); return (p * al[..., None]).reshape(q + (3,)).mean((1, 3)) / np.maximum(wa, 1e-3)[..., None], wa


def heaps(out, T):
    c = [heap(1500 + 13 * q, T * 5) for q in range(6)]; row = lambda i, m: np.concatenate([v[m] for v in c[i:i + 3]], 1)
    hf.save(os.path.join(out, 'wreck-heap.webp'), np.concatenate([row(0, 0), row(3, 0)]), np.concatenate([row(0, 1), row(3, 1)]), q=78)


def edges(out, T):
    R = [rim(T, s, 700 + 31 * q) for q, s in enumerate('nswe')]; z = np.zeros_like(R[0][0])
    hf.save(os.path.join(out, 'wreck-rim.webp'), np.concatenate([p for p, _, _ in R] + [z] * 4), np.concatenate([a for _, a, _ in R] + [c for _, _, c in R]), q=80)
    K = [skirt(T, s, 900 + 31 * q) for q, s in enumerate('nwe')]; hf.save(os.path.join(out, 'wreck-skirt.webp'), np.concatenate([p for p, _ in K]), np.concatenate([a for _, a in K]), q=78)


def flank(out, T):
    P, A, G = hull(T, 1103); hf.save(os.path.join(out, 'wreck-hull.webp'), P, A, q=80); hf.save(os.path.join(out, 'wreck-hull-glow.webp'), G[::2, ::2], q=78)


if __name__ == '__main__':
    out = sys.argv[1]; T = int(sys.argv[2]) if len(sys.argv) > 2 else 96; want = sys.argv[3:]
    os.makedirs(out, exist_ok=True)
    for name, fn in (('plate', plates), ('rim', edges), ('hull', flank), ('heap', heaps)):
        if not want or name in want: fn(out, T)

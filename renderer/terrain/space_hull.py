"""What goes round a station deck: the coaming along its edges and the hull that hangs under its south side.

  python3 renderer/terrain/space_hull.py <out dir> [px a tile, 96]

writes
  deck-rim.webp    16 tiles long, four strips each 0.4 tile deep: the coaming with space beyond it to the north, the south,
                   the west and the east (the last two lie on their side: along the strip is down the map). The deck's side
                   of each strip ends see-through, with the shadow or the light the coaming throws on the plates.
  deck-post.webp   the corner block, 0.5 tile, with its lamp (4 cells: outer NW, NE, SW, SE all alike but for the light)
  hull-face.webp   16 x 2 tiles, alpha: the hull below a south edge, seen from the south, in the deck's own shade, lit from
                   below by the planet: strakes, ports, pipes, tanks, keel frames, ending in its own outline, not in a fade
  hull-face-glow.webp   its lights alone, to be added at night
Used by orbRim and orbVoidPaint (js/orbital.js). Needs space_hf.py beside it.
"""
import os
import sys

import numpy as np
from scipy import ndimage as ndi

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import space_hf as hf  # noqa: E402

PALE = np.array([0.90, 0.90, 0.885])          # the Accord's off-white, worn
STEEL = np.array([0.30, 0.332, 0.372])


def rim(T, side, seed, STEEL=np.array([0.505, 0.545, 0.590])):
    """One strip: x along the edge, y across it from the void (0) to the deck. side: n, s, w, e."""
    n, m, k, r = 16 * T, int(0.4 * T), T / 96, hf.rng(seed)
    yy, xx = np.mgrid[0:m, 0:n].astype(np.float32)
    w = 21 * k                                                   # the coaming's own width
    H = np.zeros((m, n), np.float32); C = np.tile(STEEL * 0.9, (m, n, 1)).astype(np.float32); bare = np.zeros((m, n), np.float32); dirt = np.zeros((m, n), np.float32)
    inn = yy < w
    prof = 9 * k * np.clip(np.minimum(yy + 1, w - yy) / (4 * k), 0, 1)
    H = np.where(inn, prof, 0); C[inn] = PALE
    bare = np.exp(-((np.minimum(yy, w - yy) - 3 * k) / (1.8 * k)) ** 2) * inn * 0.9
    dirt = np.where(inn, 0.10, np.exp(-(yy - w) / (5 * k)))
    x = 0.0
    while x < n - 1:                                             # lengths of it, 1.2 to 3 tiles, no two alike
        L = min(n - x, r.uniform(1.2, 3.0) * T); L = n - x if n - x - L < 0.8 * T else L
        a, b = xx - x, x + L - xx; m1 = inn & (a >= 0) & (b > 0); t = r.random()
        C[m1] *= 1 + r.normal(0, 0.06)
        j = m1 & (np.minimum(a, b) < 1.6 * k); H[j] = 2.5 * k; C[j] = STEEL * 0.4; bare[j] = 0
        for q in (a, b): j = m1 & (np.abs(q - 9 * k) < 3 * k); H[j] += 1.6 * k
        for u in np.arange(18 * k, L - 14 * k, 24 * k):
            e = np.clip(1 - ((a - u) ** 2 + (yy - w / 2) ** 2) / (2.4 * k) ** 2, 0, 1); H += np.where(m1, 1.6 * k * np.sqrt(e), 0)
        if t < 0.24:                                             # worn hazard paint
            s = ((xx + yy) / (15 * k)) % 2 < 1; p = m1 & (a > 14 * k) & (b > 14 * k); C[p & s] = np.array([0.52, 0.39, 0.11]); C[p & ~s] = np.array([0.12, 0.125, 0.135])
        elif t < 0.44:                                           # a length patched in bare steel
            C[m1] = STEEL * 1.08
        elif t < 0.60:                                           # bent in by a knock
            c = x + L * r.uniform(0.3, 0.7); g = np.exp(-((xx - c) / (0.2 * T)) ** 2); H = np.where(inn, H * (1 - 0.62 * g), H); dirt = np.maximum(dirt, 0.8 * g * inn); bare = np.maximum(bare, 0.5 * np.exp(-((xx - c) / (0.1 * T)) ** 2) * inn)
        if r.random() < 0.5:                                     # a cleat to tie down to
            c = x + L * r.uniform(0.25, 0.75); d = (np.abs(xx - c) < 8 * k) & (np.abs(yy - w - 5 * k) < 4 * k); H[d] = 6 * k; C[d] = STEEL * 0.62; bare[d] = 0.4
        x += L
    if side in 's e'.split() or side == 's': pass
    flip = side in ('s', 'e')
    if flip: H, C, bare, dirt = [np.flip(v, 0) for v in (H, C, bare, dirt)]
    if side in ('w', 'e'): H, C, bare, dirt = [np.swapaxes(v, 0, 1) for v in (H, C, bare, dirt)]
    h2, w2 = H.shape
    mott = hf.fbm(h2, w2, 30 * k, seed + 1, 4, wrap=False); fine = hf.fbm(h2, w2, 5, seed + 2, 2, wrap=False)
    bare = bare * (0.2 + 1.3 * hf.smooth(0.42, 0.62, mott))
    C = C * (1 + 0.5 * (mott - 0.5) + 0.12 * (fine - 0.5))[..., None] * (1 - 0.6 * (dirt * (0.4 + hf.smooth(0.35, 0.65, mott)))[..., None]) + bare[..., None] * 0.13
    P = hf.lit(H + 1.2 * k * (mott - 0.5), np.clip(C, 0, 1), reach=26 * k, wrap=False, sheen=0.08)
    sh = hf.shadow(H, 26 * k, wrap=False)
    if side in ('w', 'e'): P, sh, H = np.swapaxes(P, 0, 1), sh.T, H.T
    if flip: P, sh, H = [np.flip(v, 0) for v in (P, sh, H)]
    # the deck's side: only the shade that falls on the plates
    out = yy >= w; dark = np.clip((1 - sh) * 0.62 + 0.38 * np.exp(-(yy - w) / (4.5 * k)), 0, 0.85) * (1 - hf.smooth(0.8, 1.0, yy / m))
    cl = (H > 3 * k) & out
    A = np.where(out & ~cl, dark, 1.0); P = np.where((out & ~cl)[..., None], np.array([0.02, 0.03, 0.05]), P)
    if flip: P, A = np.flip(P, 0), np.flip(A, 0)                 # (laid out as it lies on the map: the void below, or to the right)
    return P, A


def post(T, seed):
    s, k = T // 2, T / 96
    yy, xx = np.mgrid[0:s, 0:s].astype(np.float32); c = (s - 1) / 2
    e = np.maximum(np.abs(xx - c), np.abs(yy - c)); cut = np.maximum(e, (np.abs(xx - c) + np.abs(yy - c)) * 0.74); R = 17 * k
    H = np.where(cut < R, 13 * k * np.clip((R - cut) / (4 * k), 0, 1), 0); d = np.hypot(xx - c, yy - c)
    H = np.where(d < 8 * k, 10 * k, H); C = np.tile(PALE * 0.96, (s, s, 1)); C[d < 8 * k] = STEEL * 0.5; C[d < 6 * k] = np.array([0.8, 0.78, 0.7]); H = np.where(d < 6 * k, 12 * k + 4 * k * np.sqrt(np.clip(1 - (d / (6 * k)) ** 2, 0, 1)), H)
    m = hf.fbm(s, s, 14 * k, seed, 4, wrap=False); C = C * (0.86 + 0.5 * (m - 0.5))[..., None]
    P = hf.lit(H, np.clip(C, 0, 1), reach=22 * k, wrap=False); sh = hf.shadow(H, 22 * k, wrap=False)
    A = np.where(cut < R, 1.0, (1 - sh) * 0.6 * np.clip((s / 2 - e) / (4 * k), 0, 1)); P = np.where((cut < R)[..., None], P, np.array([0.02, 0.03, 0.05]))
    return P, np.clip(A * np.clip((R + 0.8 - cut), 0, 1) + (cut >= R) * A, 0, 1)


def hull(T, seed):
    n, m, k, r = 16 * T, 2 * T, T / 96, hf.rng(seed)
    yy, xx = np.mgrid[0:m, 0:n].astype(np.float32)
    H = np.full((m, n), -60 * k, np.float32); C = np.tile(STEEL * 0.8, (m, n, 1)).astype(np.float32); A = np.zeros((m, n), np.float32); G = np.zeros((m, n, 3), np.float32); dirt = np.zeros((m, n), np.float32); bare = np.zeros((m, n), np.float32)

    def X(a): return (xx - a + n / 2) % n - n / 2

    def slab(a, w, y0, y1, h, col, bev=3.0):
        d = np.minimum(np.minimum(X(a) + w / 2, w / 2 - X(a)), np.minimum(yy - y0, y1 - yy)); q = d > 0
        v = h * k - 2.2 * k * (1 - np.clip(d / (bev * k), 0, 1)); q &= v >= H; H[q] = v[q]; C[q] = col; A[q] = 1; bare[q] = np.exp(-((d[q] - 1.6 * k) / (1.3 * k)) ** 2) * 0.6; dirt[q] = np.exp(-d[q] / (5 * k)) * 0.5

    def tube(y, rad, h, col, a=None, w=None):
        e = (yy - y) / (rad * k); q = np.abs(e) < 1
        if a is not None: q &= np.abs(X(a)) < w / 2
        v = h * k + rad * k * np.sqrt(np.clip(1 - e * e, 0, 1)); q &= v >= H; H[q] = v[q]; C[q] = col; A[q] = 1; bare[q] = 0; dirt[q] = 0.1
    soil, run = hf.fbm(m, n, 46 * k, seed + 61, 5, 0.6), ndi.gaussian_filter1d(hf.rng(seed + 62).random((m, n)).astype(np.float32), 26 * k, axis=0, mode='nearest'); run = (run - run.mean()) / run.std()

    def plated(a, w, y0, y1):
        """A hanging box made of plates: seams, rivets beside them, a hatch or a row of slots, a patch, rust run down from its bolts."""
        u = X(a) + w / 2; on = (u > 0) & (u < w) & (yy > y0) & (yy < y1); at = [0.0]
        while at[-1] < w - 0.62 * T: at.append(at[-1] + r.uniform(0.30, 0.62) * T)
        for v, b in zip(at, at[1:] + [w]):                       # every plate its own shade, a little higher or lower than the next
            q = on & (u >= v) & (u < b); rows = [y0 + (y1 - y0) * z for z in sorted(r.uniform(0.2, 0.8, int(r.choice([0, 1, 2], p=[0.35, 0.5, 0.15]))))]
            for y2, y3 in zip([y0] + rows, rows + [y1]): c1 = q & (yy >= y2) & (yy < y3); C[c1] *= r.uniform(0.74, 1.22) * np.array([1, 1 + r.normal(0, 0.02), 1 + r.normal(0, 0.04)]); H[c1] += r.normal(0, 0.9) * k
            for z in rows: c1 = q & (np.abs(yy - z) < 1.1 * k); H[c1] -= 3.0 * k; C[c1] *= 0.55; bare[c1] = 0
        for v in at[1:]:
            q = on & (np.abs(u - v) < 1.2 * k); H[q] -= 3.2 * k; C[q] *= 0.45; bare[q] = 0
            for y2 in np.arange(y0 + 8 * k, y1 - 4 * k, 13 * k):
                for o in (-6, 6): e = np.clip(1 - ((u - v - o * k) ** 2 + (yy - y2) ** 2) / (1.9 * k) ** 2, 0, 1) * on; H[:] += 1.5 * k * np.sqrt(e)
        t, c1, y2 = r.random(), w * r.uniform(0.25, 0.75), y0 + (y1 - y0) * r.uniform(0.45, 0.75)
        if t < 0.50:                                             # a hatch, its rim and hinges
            d = np.minimum(0.13 * T - np.abs(u - c1), 0.10 * T - np.abs(yy - y2)); q = on & (d > 0); H[q] += np.where(d[q] < 2.2 * k, -3 * k, 2.4 * k); C[q] *= 1.16; q = on & (d > 5 * k) & (np.abs(yy - y2) < 1.6 * k); H[q] += 3 * k; C[q] = np.array([0.40, 0.33, 0.16])
        elif t < 0.80:                                           # slots
            d = np.minimum(0.17 * T - np.abs(u - c1), 0.09 * T - np.abs(yy - y2)); q = on & (d > 0); z = ((yy - y2) / (6 * k)) % 1; H[q] += np.where(z[q] < 0.5, -6 * k, 1.5 * k); C[q] *= np.where(z[q] < 0.5, 0.3, 1.1)[:, None]
        q = on & (soil > 0.44); g = np.clip((soil - 0.44) * 4, 0, 1) * np.clip(0.5 + 0.35 * run, 0, 1); C[q] = C[q] * (1 - 0.62 * g[q])[:, None] + (g[q] * 0.055)[:, None] * np.array([1.0, 0.52, 0.26])
    # keel frames and a longeron: the lowest things, dark, their own outline against the sky
    x = 0
    while x < n - 0.4 * T:
        w = r.uniform(0.9, 2.2) * T; w = n - x if n - x - w < 0.8 * T else w; c = x + w / 2; dep = r.uniform(1.02, 1.75) * T
        slab(c, w - 3 * k, 0.6 * T, dep, -16, STEEL * r.uniform(0.80, 1.02)); s2 = r.random() < 0.6
        if s2: a2, w2, d2 = c + r.uniform(-0.2, 0.2) * w, w * r.uniform(0.25, 0.5), min(1.97 * T, dep + r.uniform(0.1, 0.3) * T)
        r2 = r; r = hf.rng(seed * 31 + int(x)); plated(c, w - 3 * k, 0.78 * T, dep); r = r2       # (its own dice, so what hangs where stays as it was)
        if s2: slab(a2, w2, dep - 0.1 * T, d2, -20, STEEL * 0.7)
        if r.random() < 0.55:                                   # a mast or probe hanging below
            slab(c + r.uniform(-0.4, 0.4) * w, 4 * k, dep, min(1.98 * T, dep + r.uniform(0.2, 0.55) * T), -22, STEEL * 0.7, 1.5)
        x += w
    tube(1.12 * T, 5, -14, STEEL * 0.95); tube(1.0 * T, 3, -13, np.array([0.40, 0.27, 0.16]))
    # the hull proper, in bays between ribs
    x = 0
    while x < n - 0.4 * T:
        w = r.uniform(0.8, 2.1) * T; w = n - x if n - x - w < 0.7 * T else w; c = x + w / 2
        slab(c, w, -10, r.uniform(0.80, 0.94) * T, 0, STEEL * r.uniform(0.86, 1.06))
        t = r.random()
        if t < 0.46:                                             # a row of ports, a few of them lit
            for u in np.arange(-w / 2 + 0.24 * T, w / 2 - 0.14 * T, 0.26 * T):
                a = c + u; on = r.random() < 0.42; slab(a, 0.17 * T, 0.32 * T, 0.50 * T, 2.6, STEEL * 1.0, 2); q = (np.abs(X(a)) < 0.055 * T) & (np.abs(yy - 0.41 * T) < 0.055 * T); H[q] = -1 * k; bare[q] = 0; C[q] = np.array([0.05, 0.06, 0.08])
                if on: G[q] = np.array([1.0, 0.80, 0.52]) * r.uniform(0.6, 1.0) if r.random() < 0.8 else np.array([0.62, 0.84, 1.0]) * 0.8
        elif t < 0.72:                                           # tanks slung under the lip
            for u in np.arange(-w / 2 + 0.3 * T, w / 2 - 0.2 * T, 0.42 * T):
                rad = 0.15 * T; e = X(c + u) / rad; f = np.clip((np.abs(yy - 0.52 * T) - 0.17 * T) / rad, 0, 1); q = (e * e + f * f < 1); v = 2 * k + rad * np.sqrt(np.clip(1 - e * e - f * f, 0, 1)); q &= v > H; H[q] = v[q]; g = np.clip(0.86 + 1.3 * (soil - 0.5) - 0.12 * np.clip(run, -1, 2), 0.5, 1.05); C[q] = (np.array([0.61, 0.605, 0.58]) * g[..., None])[q] + ((1 - np.clip(g, 0, 1))[..., None] * np.array([0.10, 0.055, 0.03]))[q]; bare[q] = 0; dirt[q] = 0.35
                b = q & (np.abs(np.abs(yy - 0.52 * T) - 0.12 * T) < 2 * k); H[b] += 1.5 * k; C[b] = STEEL * 0.6
        elif t < 0.86:                                           # louvres
            q = (np.abs(X(c)) < w * 0.34) & (np.abs(yy - 0.45 * T) < 0.2 * T); s = (yy / (8 * k)) % 1; H[q] = (-6 * k + 8 * k * s[q]); C[q] = STEEL * 0.7; bare[q] = 0
        slab(x + w, 8 * k, -10, 1.0 * T, 7, STEEL * 1.02)
        x += w
    slab(0, 2 * n, -10, 0.12 * T, 9, PALE * 0.8); tube(0.20 * T, 4.5, 4, STEEL * 1.1); tube(0.70 * T, 5.5, 5, STEEL * 0.9); tube(0.775 * T, 2.6, 6, np.array([0.42, 0.25, 0.13]))
    for _ in range(9):                                           # a small lamp under the lip here and there
        a = r.uniform(0, n); q = np.hypot(X(a), yy - 0.24 * T) < 3.6 * k; G[q] = np.array([1.0, 0.86, 0.62]); H[q] = 12 * k
    return under(H, C, A, G, bare, dirt, seed, T)


def under(H, C, A, G, bare, dirt, seed, T, dim=0.5, fog=0.42):
    """What hangs under a south edge, in its light: none from the sun; from the open sky ahead, and warm from the planet below; darker the further under the deck."""
    m, n = H.shape; k = T / 96; yy = np.mgrid[0:m, 0:n][0].astype(np.float32)
    mott = hf.fbm(m, n, 40 * k, seed + 1, 5); fine = hf.fbm(m, n, 5, seed + 2, 2); drip = ndi.gaussian_filter1d(hf.rng(seed + 3).random((m, n)).astype(np.float32), 16 * k, axis=0, mode='nearest'); drip = (drip - drip.mean()) / drip.std()
    C = C * (1 + 0.55 * (mott - 0.5) + 0.12 * (fine - 0.5) - 0.045 * np.clip(drip, 0, 3))[..., None] * (1 - 0.6 * dirt[..., None]) + (bare * hf.smooth(0.4, 0.6, mott))[..., None] * 0.12
    gy, gx = np.gradient(ndi.gaussian_filter(H, 0.7)); nz = 1 / np.sqrt(1 + gx * gx + gy * gy); nx, ny = -gx * nz, -gy * nz
    ao = hf.occlusion(np.maximum(H, -34 * k), (3, 8, 20), wrap=False); side = np.clip(-0.55 * nx + 0.30 * nz + 0.1, 0, 1); below = np.clip(0.85 * ny + 0.35 * nz, 0, 1)
    down = yy / m; lip = hf.smooth(0.0, 0.30, down); L = side[..., None] * np.array([0.62, 0.72, 0.92]) * 1.1 + below[..., None] * np.array([0.62, 0.50, 0.42]) * 0.75 + 0.10
    P = C * L * (ao * (0.30 + 0.70 * lip) * (1 - dim * hf.smooth(0.35, 1.0, down)))[..., None] * 1.7
    haze = fog * hf.smooth(0.42, 1.0, down)[..., None]; P = P * (1 - haze) + np.array([0.028, 0.036, 0.056]) * haze       # (down into the dark, not into a mist: there is no air)
    glow = sum(ndi.gaussian_filter(G, (s, s, 0)) * a for s, a in ((0.8 * k, 1.0), (4 * k, 1.5), (13 * k, 3.2)))
    P = P + glow * 0.62
    return P, ndi.gaussian_filter(A, 0.6), np.clip(glow, 0, 1)


if __name__ == '__main__':
    out = sys.argv[1]; T = int(sys.argv[2]) if len(sys.argv) > 2 else 96
    os.makedirs(out, exist_ok=True)
    S = [rim(T, s, 300 + 7 * q) for q, s in enumerate('nswe')]
    hf.save(os.path.join(out, 'deck-rim.webp'), np.concatenate([p for p, _ in S]), np.concatenate([a for _, a in S]), q=82)
    hf.save(os.path.join(out, 'deck-post.webp'), *post(T, 9), q=86)
    P, A, G = hull(T, 41); hf.save(os.path.join(out, 'hull-face.webp'), P, A, q=84); hf.save(os.path.join(out, 'hull-face-glow.webp'), G[::2, ::2], q=80)

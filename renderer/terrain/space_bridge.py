"""Orbital platforms' drawbridges in the space maps' look: the "Armoured ramp" (ART_GUIDE Batch 68) as ribbed, worn steel.

  python3 renderer/terrain/space_bridge.py <out dir> [px a tile, 96]

  orb-ramp.webp      9 tiles along by 6: three rows (one edge, the middle, the other edge) lit for a bridge that lies west to east, and
                     the same three lit for one that lies north to south, which the game turns a quarter (orbSegCell, js/orbital.js)
  orb-barrel.webp    two pictures of 3 x 3 tiles, the hinge line half a tile in from the left: lit for each way as above
  orb-truss.webp     8 tiles by 1: the girders under a bridge's south side

Along a bridge all three join up with themselves. Needs space_hf.py beside it.
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import space_hf as hf  # noqa: E402

STEEL = np.array([0.575, 0.605, 0.640])
PALE = np.array([0.70, 0.735, 0.775])         # the kerbs: the decks' own coaming
SUN = hf.SUN.copy()
TURNED = np.array([SUN[1], -SUN[0], SUN[2]])  # the same light, for a picture that will be turned a quarter clockwise


def finish(H, C, bare, dirt, seed, k, wrap=True, turned=False):
    n, m = H.shape; grain, mott, big = hf.fbm(n, m, 5, seed + 1, 2), hf.fbm(n, m, 40 * k, seed + 2, 5), hf.fbm(n, m, 170 * k, seed + 3, 4)
    C = C * (1 + 0.10 * (grain - 0.5) + 0.42 * (mott - 0.5) + 0.36 * (big - 0.5))[..., None]
    C = C * (1 - 0.60 * np.clip(dirt * (0.4 + 1.1 * hf.smooth(0.35, 0.65, mott)), 0, 1))[..., None] + (np.clip(bare * (0.3 + 1.5 * hf.smooth(0.42, 0.6, mott)), 0, 1))[..., None] * 0.19
    rust = hf.smooth(0.60, 0.78, hf.fbm(n, m, 60 * k, seed + 8, 5)) * np.clip(dirt * 1.3 + 0.12, 0, 1); C = C * (1 - 0.35 * rust[..., None]) + rust[..., None] * np.array([0.10, 0.052, 0.024])
    hf.SUN = TURNED if turned else SUN
    out = hf.lit(H + (0.5 * (grain - 0.5) + 1.6 * (mott - 0.5)) * k, np.clip(C, 0, 1), reach=26 * k, wrap=wrap, sheen=0.06 + 0.10 * np.clip(bare, 0, 1)); hf.SUN = SUN
    return out


def seg(T):
    """(height, colour, bare, dirt) of 9 tiles of bridge, three wide."""
    k, r = T / 96, hf.rng(911); w, h = 9 * T, 3 * T; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    H = np.zeros((h, w), np.float32); C = np.ones((h, w, 1)) * STEEL; bare, dirt = np.zeros((h, w), np.float32), np.zeros((h, w), np.float32)
    e = np.minimum(yy, h - 1 - yy); road = e > 0.21 * T
    # tread plates two to the width, their ribs across the way; every one its own tone, some worn through to the grating
    for q in range(12):
        x0, x1 = q * 0.75 * T, (q + 1) * 0.75 * T
        for s in (0, 1):
            y0, y1 = (0.21 * T, 1.42 * T) if s == 0 else (1.58 * T, 2.79 * T); d = np.minimum(np.minimum(xx - x0, x1 - 1 - xx), np.minimum(yy - y0, y1 - 1 - yy)); m = d >= 0
            tone = STEEL * (1 + r.normal(0, 0.075)) * np.array([1, 1 + r.normal(0, 0.012), 1 + r.normal(0, 0.02)]); lift = r.normal(0, 0.5) * k; u = ((xx - x0) / (0.15 * T)) % 1
            rib = np.clip(1 - (np.abs(u - 0.5) / 0.26) ** 2, 0, 1) * hf.smooth(5 * k, 11 * k, d); H[m] = np.where(d < 1.5 * k, -4.0 * k, lift + 1.5 * k * np.clip((d - 1.5 * k) / (3 * k), 0, 1) + 2.2 * k * rib)[m]; C[m] = tone
            bare[m] = np.maximum(0.30 * (rib > 0.75), 0.55 * np.exp(-((d - 3 * k) / (1.4 * k)) ** 2))[m]; dirt[m] = np.maximum(0.55 * np.exp(-np.maximum(d, 0) / (4 * k)), 0.14 * (rib < 0.1))[m]
            if r.random() < 0.09:                               # open grating, a girder under it
                g = d > 9 * k; a, b = ((xx - x0) / (6 * k)) % 1, ((yy - y0) / (21 * k)) % 1; bar = (a < 0.36) | (b < 0.14); hole = g & ~bar; H[g] = np.where(bar, 0.8 * k, -18 * k)[g]; C[hole] = STEEL * 0.15; C[g & bar] = STEEL * 0.92; bare[g] = 0.25 * bar[g]; dirt[g] = 0
    m = np.abs(yy - 1.5 * T) < 0.075 * T; d = np.minimum(0.075 * T - np.abs(yy - 1.5 * T), np.abs((xx / (1.5 * T) + 0.5) % 1 - 0.5) * 1.5 * T); H[m] = (np.where(d < 1.2 * k, -4 * k, 2.4 * k * np.clip((d - 1.2 * k) / (2.5 * k), 0, 1)))[m]; C[m] = STEEL * 0.96; bare[m] = (0.5 * np.exp(-((d - 3 * k) / (1.3 * k)) ** 2))[m]; dirt[m] = (0.3 * np.exp(-d / (3 * k)))[m]
    # what's driven over it, the lane's worn paint down the spine between the plates
    wear = hf.fbm(h, w, 16 * k, 921, 4); long = hf.fbm(h, w, 200 * k, 922, 3)
    for y in (0.62, 1.12, 1.88, 2.38): dirt += 0.42 * np.exp(-((yy / T - y - 0.025 * np.sin(xx * 2 * np.pi / w * 2 + y * 9)) / 0.085) ** 2) * (0.35 + 1.3 * long) * road
    dash = (np.abs(yy - 1.5 * T) < 4.2 * k) & (((xx / (0.75 * T)) % 1 - 0.5).__abs__() < 0.27) & (wear < 0.60); C[dash] = np.array([0.68, 0.54, 0.20]); bare[dash] *= 0.3
    # the gutter, and the kerb: a box beam in lengths, bolted down
    m = (e <= 0.21 * T); H[m] = -7 * k; C[m] = STEEL * 0.42; bare[m] = 0; dirt[m] = 0.3
    for side in (0, 1):
        y = yy if side == 0 else h - 1 - yy; joints = np.cumsum(r.choice([1.5, 2, 1, 1.5], 40)) * T; joints = np.concatenate([[0], joints[joints < w - 0.9 * T], [w]])
        for a, b in zip(joints[:-1], joints[1:]):
            d = np.minimum(np.minimum(xx - a, b - 1 - xx), np.minimum(y, 0.150 * T - y)); m = d > 0.6 * k; H[m] = (9.5 * k * np.clip(d / (3.2 * k), 0, 1))[m]; C[m] = PALE * (1 + r.normal(0, 0.05)); z = m & (wear < 0.58) & (r.random() < 0.34); t = ((xx + yy) / (15 * k)) % 2 < 1; C[z & t] = np.array([0.60, 0.45, 0.14]); C[z & ~t] = np.array([0.13, 0.135, 0.145]); bare[m] = (0.6 * np.exp(-((d - 3 * k) / (1.3 * k)) ** 2))[m]; dirt[m] = (0.35 * np.exp(-d / (3 * k)))[m]
            for x in np.arange(a + 11 * k, b - 6 * k, 21 * k): c = np.clip(1 - ((xx - x) ** 2 + (y - 0.075 * T) ** 2) / (2.4 * k) ** 2, 0, 1); H += 2.0 * k * np.sqrt(c)
    # joints that let it stretch: a comb of dark teeth every three tiles, plated on both sides
    for x in (0, 3 * T, 6 * T):
        dx = (xx - x + w / 2) % w - w / 2; t = np.abs(((yy / (7 * k)) % 1) - 0.5) * 4 - 1; z = np.abs(dx - 3.4 * k * t); m = road & (np.abs(dx) < 9 * k); H[m] = 2.6 * k; C[m] = STEEL * 1.12; bare[m] = 0.55; m = road & (z < 1.6 * k); H[m] = -9 * k; C[m] = STEEL * 0.2; bare[m] = 0
    return H, C, bare, np.clip(dirt, 0, 1), k


def hinge(T):
    """The hinge: a barrel in knuckles across the low end, its bearings either side and the rams that lift the leaf, lying along the gutters."""
    k, r = T / 96, hf.rng(931); n = 3 * T; yy, xx = np.mgrid[0:n, 0:n].astype(np.float32); X = xx - 0.5 * T
    H = np.full((n, n), -1.0, np.float32); C = np.ones((n, n, 1)) * STEEL; bare, dirt = np.zeros((n, n), np.float32), np.zeros((n, n), np.float32)
    def lay(m, h, c, b=0.0, g=0.0): H[m] = (h + 0 * xx)[m]; C[m] = c; bare[m] = (b + 0 * xx)[m]; dirt[m] = (g + 0 * xx)[m]
    lay((np.abs(X) < 0.235 * T) & (yy > 0.05 * T) & (yy < n - 0.05 * T), 1.6 * k, STEEL * 0.88, 0.5 * np.exp(-((np.abs(X) - 0.225 * T) / (1.6 * k)) ** 2), 0.5 * np.exp(-((np.abs(X) - 0.13 * T) / (5 * k)) ** 2))
    y = 0.10 * T; q = 0                                         # the knuckles, one from the station, the next from the leaf
    while y < n - 0.12 * T:
        L = min(0.35 * T, n - 0.10 * T - y); d = np.minimum(yy - y, y + L - yy); z = X / (0.125 * T); m = (d > 1.0 * k) & (np.abs(z) < 1); lay(m, 1.6 * k + 11 * k * np.sqrt(np.clip(1 - z * z, 0, 1)) * np.clip(d / (2 * k), 0.75, 1), STEEL * (1.18 if q % 2 else 0.92) * (1 + r.normal(0, 0.04)), 0.6 * np.exp(-((d - 2 * k) / (1.4 * k)) ** 2) + 0.22 * (np.abs(z + 0.3) < 0.16), 0.5 * np.exp(-d / (3 * k)))
        y += L; q += 1
    for s in (0.10 * T, n - 0.10 * T):                          # bearings
        d = np.minimum(0.21 * T - np.abs(X), 0.125 * T - np.abs(yy - s)); lay(d > 0, 15 * k * np.clip(d / (4 * k), 0, 1), PALE * 0.96, 0.6 * np.exp(-((d - 4 * k) / (1.5 * k)) ** 2), 0.3 * np.exp(-np.maximum(d, 0) / (3 * k)))
        c = np.hypot(X, yy - s) / (0.062 * T); lay(c < 1, 12 * k + 5 * k * np.sqrt(np.clip(1 - c * c, 0, 1)), STEEL * 0.8, 0.4)
        a = s + (0.085 if s < n / 2 else -0.085) * T
        for x0, x1, w, c, b in ((0.21, 0.78, 0.050, STEEL * 0.72, 0.1), (0.78, 1.34, 0.026, np.array([0.74, 0.76, 0.78]), 0.6), (1.30, 1.42, 0.060, STEEL * 1.05, 0.4)):
            z = (yy - a) / (w * T); m = (X > x0 * T) & (X < x1 * T) & (np.abs(z) < 1); lay(m, 2 * k + w * T * 0.9 * np.sqrt(np.clip(1 - z * z, 0, 1)), c, b, 0.15)
    return H, C, bare, dirt, k


def truss(T):
    """The girders under a bridge seen from the south: a deep beam, a lattice, its lower chord, all going down into the dark."""
    k, r = T / 96, hf.rng(941); w, h = 8 * T, T; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); H = np.full((h, w), -14 * k, np.float32); al = np.zeros((h, w), np.float32); C = np.ones((h, w, 1)) * STEEL; bare = np.zeros((h, w), np.float32)
    def bar(x0, y0, x1, y1, t, top, c=1.0):
        for o in (-w, 0, w):
            L = np.hypot(x1 - x0, y1 - y0); u = np.clip(((xx - x0 - o) * (x1 - x0) + (yy - y0) * (y1 - y0)) / L ** 2, 0, 1); d = t - np.hypot(xx - x0 - o - u * (x1 - x0), yy - y0 - u * (y1 - y0)); m = d > 0; H[m] = np.maximum(H, top + 2.5 * k * np.clip(d / (2 * k), 0, 1))[m]; C[m] = STEEL * c; np.maximum(al, np.clip(d + 0.5, 0, 1), out=al)      # (soft by a pixel at its edges: hard ones showed as steps)
    for q in range(16):                                         # the far side's lattice first, dimmer, then the near one's
        x = q * T / 2; bar(x, 0.18 * T, x + T / 2, 0.58 * T, 3.0 * k, -10 * k, 0.38); bar(x + T / 2, 0.18 * T, x, 0.58 * T, 3.0 * k, -10 * k, 0.38)
    for q in range(8):
        x = q * T; bar(x, 0.20 * T, x + T / 2, 0.66 * T, 4.6 * k, 0, 0.95); bar(x + T / 2, 0.66 * T, x + T, 0.20 * T, 4.6 * k, 0, 0.85); bar(x, 0.2 * T, x, 0.70 * T, 5.4 * k, 1 * k, 0.9)
        for a, b in ((x, 0.66 * T), (x + T / 2, 0.68 * T)): m = np.maximum(np.abs(((xx - a + w / 2) % w) - w / 2) / 1.5, np.abs(yy - b)) < 8 * k; H[m] = 5 * k; C[m] = STEEL; al[m] = 1
    m = (yy > 0.62 * T) & (yy < 0.74 * T); H[m] = np.where(np.abs(yy - 0.68 * T) > 0.038 * T, 6 * k, 1 * k)[m]; C[m] = STEEL * 0.9; al[m] = 1
    m = yy < 0.25 * T; H[m] = np.where((yy > 0.20 * T) | (yy < 0.05 * T), 7 * k, 0)[m]; C[m] = STEEL; al[m] = 1; bare[m] = (0.5 * np.exp(-((yy - 0.21 * T) / (1.6 * k)) ** 2))[m]
    for x in np.arange(0, w, T / 2): m = (np.abs(((xx - x + w / 2) % w) - w / 2) < 2.6 * k) & (yy < 0.25 * T); H[m] = 5 * k
    for q, c in ((0.79, (0.40, 0.25, 0.14)), (0.84, (0.28, 0.31, 0.35))): z = (yy / T - q - 0.02 * np.cos(xx * 2 * np.pi / T)) / 0.020; m = np.abs(z) < 1; H[m] = (-2 * k + 3 * k * np.sqrt(np.clip(1 - z * z, 0, 1)))[m]; C[m] = np.array(c); np.maximum(al, np.clip((1 - np.abs(z)) * 0.020 * T + 0.5, 0, 1), out=al)
    p = finish(H, C, bare, 0.25 + 0 * H, 944, k); f = (0.66 - 0.40 * yy / T)[..., None]
    return p * f, al * (1 - 0.35 * hf.smooth(0.6, 1.0, yy / T))


if __name__ == '__main__':
    out = sys.argv[1]; T = int(sys.argv[2]) if len(sys.argv) > 2 else 96; os.makedirs(out, exist_ok=True)
    S = seg(T); a = np.concatenate([finish(*S[:4], 917, S[4]), finish(*S[:4], 917, S[4], turned=True)]); print('seg: mean', (a.mean((0, 1)) * 255).round(1)); hf.save(os.path.join(out, 'orb-ramp.webp'), a, q=78)
    H, C, b, d, k = hinge(T); on = H > -0.5; P, A = [], []
    for t in (False, True):
        P.append(finish(np.maximum(H, 0), C, b, d, 937, k, wrap=False, turned=t)); hf.SUN = TURNED if t else SUN; s = hf.blur(1 - hf.shadow(np.maximum(H, 0), 26 * k, wrap=False), 1.6 * k, False); hf.SUN = SUN
        A.append(np.where(on, 1, np.clip(0.75 * s + 0.35 * hf.blur(on.astype(np.float32), 5 * k, False), 0, 0.8))); P[-1] = np.where(on[..., None], P[-1], np.array([0.02, 0.026, 0.04]))
    hf.save(os.path.join(out, 'orb-barrel.webp'), np.concatenate(P, 1), np.concatenate(A, 1), q=80)
    p, al = truss(T); hf.save(os.path.join(out, 'orb-truss.webp'), p, al, q=76)

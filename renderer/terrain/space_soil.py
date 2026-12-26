"""Fertile soil on a deck: shallow trays let into the plates, dark earth in them, spilt here and there over their sides.

  python3 renderer/terrain/space_soil.py <out dir> [px a tile, 96]

  soil-bed.webp     6 x 6 tiles of earth, joining up with itself: soft broken ridges west to east, clods, a few green shoots
  soil-tray.webp    8 tiles by 4 strips of half a tile: the tray's north, south, west and east side (the last two turned over their
                    diagonal, as the coaming's are), the bare deck's outermost tenth left clear but for crumbs

The game (spSoil, js/space-look.js) lays the bed over a fertile tile and a strip along each side with none beyond. Needs space_hf.py.
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import space_hf as hf  # noqa: E402

EARTH = np.array([0.435, 0.350, 0.265])        # umber, greyer than Ore's rock, which often lies on it
FRAME = np.array([0.60, 0.625, 0.655])


def earth(h, w, T, seed, wrap=True):
    """(height, colour) of loose dark earth."""
    k = T / 96; f = lambda c, s, o=4: hf.fbm(h, w, c * k, seed + s, o, wrap=wrap)
    a, b, c, big = f(34, 1), f(13, 2, 3), f(6, 3, 2), f(210, 4)
    H = 6 * k * (a - 0.5) * 2 + 4 * k * np.maximum(b - 0.52, 0) * 6 + 1.8 * k * (c - 0.5) * 2
    C = EARTH * (1 + 0.9 * (a - 0.5) + 0.5 * (c - 0.5) + 0.8 * (big - 0.5))[..., None]; pale = hf.smooth(0.60, 0.74, f(22, 5)); C = C * (1 - 0.3 * pale[..., None]) + pale[..., None] * np.array([0.12, 0.095, 0.07])
    return H, C


def bed(T):
    n, k, r = 6 * T, T / 96, hf.rng(951); yy, xx = np.mgrid[0:n, 0:n].astype(np.float32); H, C = earth(n, n, T, 960)
    way = hf.fbm(n, n, 120 * k, 971, 3) - 0.5; row = np.cos((yy / T + 0.16 * way) * 2 * np.pi * 3); tilled = hf.smooth(0.30, 0.5, hf.fbm(n, n, 130 * k, 972, 4))
    H += 3.4 * k * row * tilled; C *= (1 + 0.13 * row * tilled)[..., None]
    for _ in range(190):                                         # clods and small stones
        a, b, s = int(r.uniform(0, n)), int(r.uniform(0, n)), r.exponential(1.5) * k + 1.4 * k; q = int(s * 1.5 + 2); v, u = np.mgrid[-q:q + 1, -q:q + 1]; e = np.clip(1 - (u * u + (v * 1.2) ** 2) / (s * s), 0, 1); i = np.ix_((v[:, 0] + b) % n, (u[0] + a) % n)
        H[i] = np.where(e > 0, np.maximum(H[i], H[b, a] + 1.1 * s * np.sqrt(e)), H[i]); C[i] = np.where((e > 0)[..., None], (np.array([0.40, 0.385, 0.37]) if r.random() < 0.3 else EARTH * 1.15) * r.uniform(0.75, 1.1), C[i])
    for _ in range(300):                                         # shoots, on the ridges
        t = r.uniform(0, n); b = (np.round(r.uniform(0, 18)) / 3 * T + r.normal(0, 3) * k) % n; a = t
        for _ in range(int(r.integers(2, 5))):
            d, L = r.uniform(0, 6.28), r.uniform(4, 9) * k; col = np.array([0.33, 0.44, 0.20]) * r.uniform(0.75, 1.25)
            for s in np.linspace(0, 1, 14): y0, x0 = int(b + L * s * np.sin(d)), int(a + L * s * np.cos(d)); w = 1 if s > 0.7 else 2; i = np.ix_(np.arange(y0, y0 + w) % n, np.arange(x0, x0 + w) % n); C[i] = col; H[i] = H[int(b) % n, int(a) % n] + (4 + 4 * s) * k
    return hf.lit(H, np.clip(C, 0, 1), reach=14 * k, sheen=0.012, amb=0.46)


def side(T, seed, low):
    """One strip, y = 0 at the tile's side; low: the south and east ones, whose face turns to the light, turned over at the end."""
    n, m, k = 8 * T, T // 2, T / 96; big = 60; yy, xx = np.mgrid[0:m, -big:n + big].astype(np.float32); w = n + 2 * big
    def wr(c, s, o=4): v = hf.fbm(m, n, c * k, seed + s, o); return np.concatenate([v[:, -big:], v, v[:, :big]], 1)
    f0, f1 = 0.10 * T, 0.195 * T; d = np.minimum(yy - f0, f1 - yy); on = d > 0
    H = np.where(yy < f0, 0, np.where(on, 7.5 * k * np.clip(d / (2.6 * k), 0, 1), -7 * k)); C = np.tile(FRAME, (m, w, 1)) * (1 + 0.5 * (wr(30, 1) - 0.5))[..., None]; bare = on * 0.7 * np.exp(-((d - 2.6 * k) / (1.3 * k)) ** 2)
    for x in np.arange(0, n + 1, 2 * T): j = np.abs(xx - x) < 1.3 * k; H[j & on] = 1 * k; C[j & on] *= 0.4
    eH = wr(26, 5); eb = wr(10, 6, 3); E = -5 * k + 26 * k * np.clip(eH - 0.50 + 0.10 * hf.smooth(f1, m, yy), 0, 1) + 6 * k * (eb - 0.5) - 24 * k * np.maximum((f0 + 0.03 * T - yy) / T, 0) * 6    # the earth: banked against the side, over it here and there
    E += 7 * k * hf.smooth(0.30 * T, 0.2 * T, yy) * (yy >= f1); ec = EARTH * (1 + 1.0 * (eH - 0.5) + 0.7 * (eb - 0.5))[..., None]
    soil = (E > H) | (yy >= f1); H = np.maximum(H, E * soil + (1 - soil) * -99); C[soil] = ec[soil]; bare[soil] = 0
    A = np.where(yy < f0, soil, 1).astype(np.float32); A = A * (1 - hf.smooth(0.30 * T, 0.5 * T, yy + 9 * k * (eb - 0.5) * 2)); C = C + bare[..., None] * 0.2
    if low: H, C, A = np.flip(H, 0), np.flip(C, 0), np.flip(A, 0)
    p = hf.lit(H, np.clip(C, 0, 1), reach=16 * k, wrap=False, sheen=0.03, amb=0.46); sh = hf.blur(1 - hf.shadow(H, 16 * k, wrap=False), 1.2 * k, False); y = np.flip(yy, 0) if low else yy; far = np.where(y < f0, 0.55 * sh * (1 - A), 0); P = p * (A / np.maximum(A + far, 1e-3))[..., None]
    return P[:, big:-big], (A + far)[:, big:-big]


if __name__ == '__main__':
    out = sys.argv[1]; T = int(sys.argv[2]) if len(sys.argv) > 2 else 96; os.makedirs(out, exist_ok=True)
    b = bed(T); print('bed: mean', (b.mean((0, 1)) * 255).round(1)); hf.save(os.path.join(out, 'soil-bed.webp'), b, q=70)
    s = [side(T, 981 + 40 * q, q % 2 == 1) for q in range(4)]; hf.save(os.path.join(out, 'soil-tray.webp'), np.concatenate([v[0] for v in s]), np.concatenate([v[1] for v in s]), q=76)

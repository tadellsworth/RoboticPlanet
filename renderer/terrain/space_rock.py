"""Things adrift, from straight above, lit as the decks are: a drifting rock at 16 turns, and the derelict solar array.

  python3 renderer/terrain/space_rock.py <out dir>

writes
  (mod-solar and the rock-*-turn sheets here are the old ones: the game's come from renderer/blend/space_game.py now)
  rock-plain-turn.webp   4 x 4 cells of 160 px: the same rock turned by 0, 22.5, 45 ... degrees, the light always from the
                         upper left (the game shows two neighbouring turns, one fading into the other: js/space-look.js)
  rock-ore-turn, rock-crystal-turn   the same with its deposit, in the resource's own colours
  mod-solar.webp         384 px, the picture's old frame and layout, as a height map: glass cells, frames, a torn wing
  orb-rubble.webp        4 cells of 192 px (2 tiles): crushed rock and dust to lie under a deposit on a deck
Needs space_hf.py beside it.
"""
import os
import sys

import numpy as np
from scipy import ndimage as ndi

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import space_hf as hf  # noqa: E402

ROCK = np.array([0.36, 0.342, 0.33])           # the regolith's grey, a little warm
SOFT = np.array([0.27, 0.34, 0.47])            # what the planet and the sky throw back into the shade


def rock(n, seed, kind):
    """Height, colour, glow of one rock, n px (drawn large, then turned and lit)."""
    r = hf.rng(seed)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32); c = n / 2; X, Y = (xx - c) / c, (yy - c) / c
    th, rho = np.arctan2(Y, X), np.hypot(X, Y)
    R = 0.60 + sum(a * np.cos(k * th + p) for k, a, p in ((1, 0.05, 0.4), (2, 0.085, 1.1), (3, 0.05, 2.6), (5, 0.022, 0.3), (7, 0.016, 4.0)))
    w = [hf.fbm(n, n, n / 5, seed + k, 4, wrap=False) - 0.5 for k in (1, 2)]
    R = R + 0.09 * w[0]
    q = rho / R
    H = 0.62 * np.sqrt(np.clip(1 - q ** 2.4, 0, 1))                                  # its bulk
    # broken faces: the lowest of many tilted planes, softened, so it has flats and edges as the crags do
    P = np.full((n, n), 9.0, np.float32)
    for k in range(26):
        a, e = r.uniform(0, 2 * np.pi), r.uniform(0.25, 1.15); d = r.uniform(0.40, 0.56)
        P = np.minimum(P, (d - (X * np.cos(a) + Y * np.sin(a)) * np.sin(e) * 0.8 - 0.05 * w[1]) / np.cos(e * 0.8))
    H = np.minimum(H, P)
    H = H + 0.10 * (hf.fbm(n, n, n / 7, seed + 11, 6, 0.55, wrap=False) - 0.5) * (q < 1)
    rid = 1 - np.abs(2 * hf.fbm(n, n, n / 9, seed + 13, 4, wrap=False) - 1); H -= 0.022 * hf.smooth(0.93, 1.0, rid)
    for k in range(15):                                                              # craters
        a, d, s = r.uniform(0, 6.28), 0.62 * np.sqrt(r.random()), r.uniform(0.03, 0.15) * (1 if k > 2 else 1.3)
        e = np.hypot(X - d * np.cos(a), Y - d * np.sin(a)) / s * (1 + 0.25 * w[0])
        H += s * (0.42 * (np.clip(e, 0, 1) ** 2 - 1) * (e < 1) + 0.16 * np.exp(-((e - 1.05) / 0.2) ** 2))
    m1, fine = hf.fbm(n, n, n / 4, seed + 21, 5, wrap=False), hf.fbm(n, n, 4, seed + 22, 2, wrap=False)
    C = ROCK * (1 + 0.95 * (m1 - 0.5) + 0.30 * (fine - 0.5))[..., None] * (1 + np.array([0.10, 0, -0.10]) * (m1 - 0.5)[..., None] * 2)
    G = np.zeros((n, n, 3), np.float32)
    if kind != 'plain':                                                              # its seam: angular lumps or upright shards across it
        ang = 0.6
        for k in range(46 if kind == 'ore' else 30):
            u, v = r.normal(0, 0.27), r.normal(0, 0.10); x0, y0 = u * np.cos(ang) - v * np.sin(ang), u * np.sin(ang) + v * np.cos(ang)
            i, j = int(c + x0 * c), int(c + y0 * c)
            if not (0 <= i < n and 0 <= j < n) or q[j, i] > 0.86:
                continue
            base = H[j, i]; s = r.uniform(0.03, 0.095); t = r.uniform(0, 6.28); dx, dy = X - x0, Y - y0
            if kind == 'ore':
                h = np.full_like(H, 9.0)
                for m in range(6):
                    b = t + m * 1.05 + r.uniform(-0.3, 0.3); e = r.uniform(0.5, 1.2); h = np.minimum(h, (s - (dx * np.cos(b) + dy * np.sin(b)) * np.sin(e)) / np.cos(e))
                h = np.where(np.hypot(dx, dy) < s * 1.25, np.minimum(h, s * 0.8), -9); col = np.array([0.60, 0.25, 0.115]) * r.uniform(0.75, 1.2)
            else:
                s *= 1.35; a_ = dx * np.cos(t) + dy * np.sin(t); b_ = -dx * np.sin(t) + dy * np.cos(t); ln = s * r.uniform(1.2, 2.1); wd = s * 0.42
                h = np.minimum((wd - np.abs(b_)) * 2.0, (ln - np.abs(a_)) * 1.1) + 0.0; h = np.where((np.abs(a_) < ln) & (np.abs(b_) < wd), 0.35 * s + h + 0.25 * s * (a_ / ln), -9); col = np.array([0.46, 0.40, 0.80]) * r.uniform(0.85, 1.15)
            z = base - 0.012 + h; on = z > H
            H = np.where(on, z, H); C = np.where(on[..., None], col, C)
            if kind == 'crystal': G = np.where(on[..., None], np.array([0.30, 0.22, 0.62]) * r.uniform(0.35, 0.9), G)
    return H * c, np.clip(C, 0, 1), hf.smooth(1.0, 0.975, q), G


def turns(kind, seed, cell=160):
    big = cell * 2; H, C, A, G = rock(big, seed, kind); out, oa = np.zeros((4 * cell, 4 * cell, 3), np.float32), np.zeros((4 * cell, 4 * cell), np.float32)
    for k in range(16):
        ro = lambda v, cv=0.0: ndi.rotate(v, -22.5 * k, reshape=False, order=1, cval=cv)
        h, a = ro(H), ro(A); c = np.dstack([ro(C[..., m], 0.28) for m in range(3)])
        p = hf.lit(h, c, reach=big * 0.3, wrap=False, sheen=0.02, amb=0.30, shade=SOFT)
        gy, gx = np.gradient(ndi.gaussian_filter(h, 2)); rim = np.clip((gx + gy) / 3.0, 0, 1)                  # its dark side: a little light from the planet below
        p = p * 1.25 + rim[..., None] * np.array([0.040, 0.058, 0.090])
        if kind == 'crystal':
            g = np.dstack([ro(G[..., m]) for m in range(3)]); p = p + g + sum(ndi.gaussian_filter(g, (s, s, 0)) * w for s, w in ((5, 0.5), (16, 0.7)))
        y, x = (k // 4) * cell, (k % 4) * cell
        out[y:y + cell, x:x + cell] = p.reshape(cell, 2, cell, 2, 3).mean((1, 3)); oa[y:y + cell, x:x + cell] = a.reshape(cell, 2, cell, 2).mean((1, 3))
    return out, oa


def solar(n=768, seed=5):
    k, r = n / 250, hf.rng(seed)                                                     # (laid out in the old picture's 250ths)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32); X, Y = xx / k, yy / k
    H, C, A = np.zeros((n, n), np.float32), np.zeros((n, n, 3), np.float32), np.zeros((n, n), np.float32); sheen = np.zeros((n, n), np.float32)
    def box(x0, x1, y0, y1, h, col, bev=1.0, sh=0.06):
        d = np.minimum(np.minimum(X - x0, x1 - X), np.minimum(Y - y0, y1 - Y)); q = (d > 0); v = h - 0.8 * bev * (1 - np.clip(d / bev, 0, 1)); q &= v * k * 0.5 >= H; H[q] = v[q] * k * 0.5; C[q] = col; A[q] = 1; sheen[q] = sh
    st, pale = np.array([0.34, 0.36, 0.39]), np.array([0.55, 0.555, 0.55])
    for side, x0, x1, y0, y1 in ((0, 33, 105, 20, 113), (0, 33, 105, 137, 229), (1, 145, 217, 77, 113), (1, 145, 217, 137, 229)):
        rows = 5 if y1 - y0 > 50 else 2; dh = (y1 - y0) / rows
        box(x0 - 1.4, x1 + 1.4, y0 - 1.4, y1 + 1.4, 3.0, st, 1.2)
        for a in range(rows):
            lost = (side == 1 and y0 == 77 and a == 0)
            ya, yb = y0 + a * dh + 0.9, y0 + (a + 1) * dh - 0.9; tilt = r.normal(0, 0.10); tone = r.uniform(0.75, 1.25)
            for c in range(4):
                xa, xb = x0 + c * (x1 - x0) / 4 + 0.6, x0 + (c + 1) * (x1 - x0) / 4 - 0.6; hole = lost and c != 1 or r.random() < 0.07
                if hole:
                    q = (X > xa) & (X < xb) & (Y > ya) & (Y < yb); H[q] = 0; A[q] = 0
                    s = q & (np.abs((X - xa) - (Y - ya) * 0.95) < 0.9); H[s] = 1.5 * k * 0.5; C[s] = st; A[s] = 1; continue
                box(xa, xb, ya, yb, 4.0, np.array([0.040, 0.075, 0.175]) * tone * r.uniform(0.85, 1.15), 0.7, 0.42)
                q = (X > xa) & (X < xb) & (Y > ya) & (Y < yb); g = q & ((((X - xa) % 3.0) < 0.35) | (((Y - ya) % 4.4) < 0.35)); C[g] = np.array([0.15, 0.20, 0.31]); b = q & (np.abs(((X - xa) % 9.0) - 4.5) < 0.45); C[b] = np.array([0.34, 0.36, 0.40])
                H[q] += (tilt * (Y[q] - ya) + r.normal(0, 0.03) * (X[q] - xa)) * k * 0.5
                if r.random() < 0.16:                                                # struck: a star of cracks
                    cx, cy = r.uniform(xa + 3, xb - 3), r.uniform(ya + 3, yb - 3); d = np.hypot(X - cx, Y - cy); t = np.arctan2(Y - cy, X - cx); ray = q & (d < 8) & (np.abs(np.sin(t * 3.5 + 0.6 * np.sin(d))) < 0.16); C[ray] = np.array([0.45, 0.5, 0.58]); hol = q & (d < 1.5); H[hol] = 0; C[hol] = 0.02
    def tube(x0, x1, y0, y1, h, col, vert):
        c, w = ((x0 + x1) / 2, (x1 - x0) / 2) if vert else ((y0 + y1) / 2, (y1 - y0) / 2); e = ((X if vert else Y) - c) / w; q = (np.abs(e) < 1) & (X > x0) & (X < x1) & (Y > y0) & (Y < y1); v = (h + w * np.sqrt(np.clip(1 - e * e, 0, 1))) * k * 0.5; q &= v > H; H[q] = v[q]; C[q] = col; A[q] = 1; sheen[q] = 0.12
    tube(120.5, 129.5, 17, 231, 4, st * 1.25, True)
    for y in np.arange(24, 228, 9.5): box(119.4, 130.6, y, y + 1.6, 9.4, st * 0.8, 0.5)
    for y in (66, 95, 155, 184): tube(100, 150, y, y + 2.4, 3, st, False)
    tube(103, 147, 113, 137, 6, pale, False); box(105, 111, 111.5, 138.5, 18.6, np.array([0.50, 0.36, 0.13]), 1.5, 0.3); box(139, 145, 111.5, 138.5, 18.6, np.array([0.50, 0.36, 0.13]), 1.5, 0.3)
    d = np.hypot(X - 125, Y - 125); q = d < 6; H[q] = 21 * k * 0.5; C[q] = st * 0.55; q = d < 3.4; H[q] = (22 + 2 * np.sqrt(np.clip(1 - (d[q] / 3.4) ** 2, 0, 1))) * k * 0.5; C[q] = np.array([0.95, 0.85, 0.62])
    m, f = hf.fbm(n, n, n / 9, seed + 1, 5, wrap=False), hf.fbm(n, n, 5, seed + 2, 2, wrap=False)
    C = C * (1 + 0.8 * (m - 0.5) + 0.2 * (f - 0.5))[..., None] + (hf.smooth(0.55, 0.85, m) * 0.045)[..., None]          # dust on the glass
    p = hf.lit(H, np.clip(C, 0, 1), reach=26 * k, wrap=False, sheen=0.06) + (sheen * hf.smooth(0.35, 0.75, hf.fbm(n, n, n / 3, seed + 3, 3, wrap=False)))[..., None] * np.array([0.20, 0.27, 0.40])
    glow = np.exp(-(d / 5.0) ** 2)[..., None] * np.array([1.0, 0.8, 0.5]) * 0.6; p = p + glow
    s = 2; return p.reshape(n // s, s, n // s, s, 3).mean((1, 3)), A.reshape(n // s, s, n // s, s).mean((1, 3))


def rubble(cell=192):
    out, oa = [], []
    for k in range(4):
        n, r = cell, hf.rng(60 + k); yy, xx = np.mgrid[0:n, 0:n].astype(np.float32); X, Y = (xx - n / 2) / (n / 2), (yy - n / 2) / (n / 2)
        w = hf.fbm(n, n, n / 3, 70 + k, 5, wrap=False) - 0.5; q = np.hypot(X, Y) * (1 + 1.1 * w); bed = 1 - hf.smooth(0.30, 0.86, q)
        H = bed * 5 + 2.5 * (hf.fbm(n, n, 10, 80 + k, 3, wrap=False) - 0.5) * bed; S = np.zeros((n, n), np.float32); C = np.tile(ROCK * 1.15, (n, n, 1))
        for _ in range(170):
            a, d = r.uniform(0, 6.28), abs(r.normal(0, 0.40)); cx, cy = n / 2 * (1 + d * np.cos(a)), n / 2 * (1 + d * np.sin(a)); s = r.uniform(1.3, 7.5) * (1.1 - d); s = max(1.1, s)
            if d > 0.9: continue
            h = np.full((n, n), 99.0, np.float32); t = r.uniform(0, 6.28)
            for m in range(6): b = t + m * 1.05 + r.uniform(-0.3, 0.3); e = r.uniform(0.6, 1.25); h = np.minimum(h, (s * 0.8 - ((xx - cx) * np.cos(b) + (yy - cy) * np.sin(b)) * np.sin(e)) / np.cos(e))
            h = np.minimum(h, s * 0.9); j = (h > 0); z = h + H * 0.6; on = j & (z > H); H = np.where(on, z, H); S = np.where(on, 1, S); C = np.where(on[..., None], ROCK * r.uniform(1.2, 1.9), C)
        f = hf.fbm(n, n, 4, 90 + k, 2, wrap=False); p = hf.lit(H, C * (0.85 + 0.3 * f)[..., None], reach=24, wrap=False, sheen=0.01)
        sh = 1 - hf.shadow(H, 20, wrap=False); a = np.maximum(np.maximum(S, np.clip(bed * (0.75 + 1.4 * (f - 0.4)), 0, 0.92)), 0.5 * sh * (q < 1.2)); a = a * (1 - hf.smooth(0.74, 0.96, np.maximum(np.maximum(abs(X), abs(Y)), np.hypot(X, Y) * 0.92))); dark = (S < 0.5) & (bed < 0.15);  # (nothing reaches the cell's edge, or a pale deck shows the cut)
        p = np.where(dark[..., None], 0.03, p)
        out.append(p); oa.append(np.clip(ndi.gaussian_filter(a, 0.5), 0, 1))
    return np.concatenate(out, 1), np.concatenate(oa, 1)


if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for kind in ('plain', 'ore', 'crystal'): hf.save(os.path.join(out, f'rock-{kind}-turn.webp'), *turns(kind, 33), q=80)
    hf.save(os.path.join(out, 'mod-solar.webp'), *solar(), q=84); hf.save(os.path.join(out, 'orb-rubble.webp'), *rubble(), q=80)

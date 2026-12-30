"""The Spitter's shot (ART_GUIDE.md, Batch 17): a gob of violet slurry with ground Crystal in it, seen from above, lit from the
upper left. Liquid is a smooth union of balls: its height gives the normals, its thickness the light inside it.

  fx-spit        10 frames, a loop: the gob in flight, going right, its tail whipping behind it    (320 x 160 each)
  fx-spit-mouth   6 frames: the burst at the mouth as it leaves, going right                       (192)
  fx-spit-hit    12 frames: it strikes and spreads, throws drops, and sinks to a wet stain         (256; come from the left)
  fx-spit-drop    4 small splats, for what it sheds on the way                                      (64)
Each with a -glow: its light alone, added over it.

    python3 fx/spit_volley.py <outdir> [install]       install: writes art/effects/*.webp
"""
import os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as gf
SS = 3
L = np.array([-.46, -.62, .64]); L /= np.linalg.norm(L); H = L + [0, 0, 1]; H /= np.linalg.norm(H)
DEEP, MID, HOT, RIM = (np.array(c, float) for c in ((74, 14, 150), (158, 52, 255), (244, 214, 255), (24, 4, 46)))
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def liquid(w, h, balls, shards=(), heat=1.0, flat=1.0, fade=1.0, haze=0.5):
    """balls: (x, y, r) in px; shards: (x, y, len, angle). heat: how bright inside; flat: how much of its height is left."""
    W, HH = w * SS, h * SS; Y, X = np.mgrid[0:HH, 0:W].astype(np.float32); X = (X + .5) / SS; Y = (Y + .5) / SS
    f = np.zeros((HH, W), np.float32); fr = np.zeros_like(f)
    for x, y, r in balls:
        if r < .4: continue
        R = r * 2.6; x0, x1, y0, y1 = (int(max(0, v)) for v in ((x - R) * SS, (x + R) * SS + 1, (y - R) * SS, (y + R) * SS + 1)); s = np.s_[y0:y1, x0:x1]
        g = np.exp(-1.5 * (((X[s] - x) ** 2 + (Y[s] - y) ** 2) / r ** 2 - 1)); f[s] += g; fr[s] += g * r
    lf = np.log(np.maximum(f, 1e-9)) / 1.5; rr = fr / np.maximum(f, 1e-9); hgt = rr * np.sqrt(np.clip(lf, 0, None)) * flat
    a = np.where(f > 1e-5, np.clip(lf * rr * SS * .5 + .5, 0, 1), 0); hs = gf(hgt * SS, 1.2)
    gy, gx = np.gradient(hs); n = np.stack([-gx, -gy, np.ones_like(hs)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    th = np.clip(gf(hgt, 1.5 * SS) / (max(r for *_, r in balls) * flat), 0, 1.15); ed = np.clip(lf, 0, 1); d = np.clip(n @ L, 0, 1); sp = np.clip(n @ H, 0, 1)
    core = np.clip(ss(.5, 1.1, th) * heat, 0, 1); c = DEEP + (MID - DEEP) * (ss(.0, .5, th) * (.45 + .55 * min(1, heat)))[..., None]; c = c + (HOT - c) * (core * .9)[..., None]
    c = c * (.55 + .6 * d * (1 - core * .5) + .5 * core)[..., None]; c = RIM + (c - RIM) * ss(0, .3, ed)[..., None]
    c = c + 255 * (sp ** 160 * .9)[..., None] + np.array([70, 46, 110.]) * (ss(.55, .95, n[..., 1] * .7 + n[..., 0] * .5) * ed)[..., None]   # (a wet glint, and the light of its own under its lower edge)
    lit = gf(core, 1) * .8 + a * ss(.1, .7, th) * .3 * heat
    for x, y, l, an in shards:                                       # splinters of Crystal: two facets, a bright edge
        u = (X - x) * np.cos(an) + (Y - y) * np.sin(an); v = -(X - x) * np.sin(an) + (Y - y) * np.cos(an); hw = l * .3 * np.clip(1 - np.abs(u + l * .12) / l, 0, 1); m = np.clip((hw - np.abs(v)) * SS + .5, 0, 1) * (np.abs(u) < l * 1.2)
        up = (v * np.cos(an) - 0 > 0); q = np.where(up[..., None], np.array([172, 122, 250.]), np.array([252, 244, 255.])); q = np.where((np.abs(np.abs(v) - hw) < .35)[..., None], np.array([92, 44, 170.]), q)
        c = c * (1 - m[..., None]) + q * m[..., None]; a = np.maximum(a, m); lit = np.maximum(lit, m * .55 * heat)
    # a haze of its own light round it, so that it stands out on any ground
    hz = np.clip(gf(a * heat, 5 * SS) * .75, 0, 1) * haze * (1 - a); A = a + hz; c = (c * a[..., None] + np.array([140, 70, 235.]) * hz[..., None]) / np.maximum(A, 1e-4)[..., None]
    g = np.clip(lit + gf(lit, 4 * SS) * .9 + gf(a * heat, 9 * SS) * .35, 0, 1); gc = np.array([150, 84, 255.]) + (np.array([250, 236, 255.]) - np.array([150, 84, 255.])) * ss(.55, 1, lit)[..., None]
    out = [np.dstack([np.clip(c, 0, 255), np.clip(A, 0, 1) * 255 * fade]), np.dstack([gc, g * 255 * fade])]
    return [Image.fromarray(o.astype('uint8'), 'RGBA').resize((w, h), Image.BOX) for o in out]

T = 2 * np.pi
def flight(i):
    r, p = np.random.default_rng(5), i / 10 * T; b, s = [], []
    hx, hy = 238, 80
    b += [(hx, hy, 27 + 1.5 * np.sin(p)), (hx - 20, hy + 5 * np.sin(p + 1), 25), (hx + 14 + 3 * np.cos(p), hy - 5 * np.sin(p), 18)]
    for k in range(6): a = k / 6 * T + p; b.append((hx - 8 + 19 * np.cos(a), hy + 18 * np.sin(a), 9 + 2.5 * np.sin(2 * a)))   # it rolls over itself
    for lane, (amp, ph, end, r0) in enumerate(((9, 0, 34, 17), (15, 2.1, 78, 9), (14, 4.2, 66, 9))):                         # the tail: three ropes, whipping
        for t in np.linspace(0, 1, 34):
            x = hx - 24 - t * (hx - 24 - end); b.append((x, hy + (lane and (13 if lane == 1 else -13)) * min(1, t * 3) * (1 - .4 * t) + amp * t * np.sin(ph + p - t * 5.5), r0 * (1 - t) ** .8 * (.86 + .2 * np.sin(t * 22 + p + lane)) + 1.6))
    for k in range(9): t = ((k * .37 + i / 10) % 1); b.append((hx - 60 - 160 * t, hy + (r.uniform(-1, 1)) * (16 + 26 * t), (5.5 - 1.3 * (k % 3)) * (1 - t) + .3))   # drops torn off it
    for k in range(9): a = k * 2.4 + p * (1 if k % 2 else -1) * 1; q = r.uniform(4, 21); s.append((hx - 6 + q * np.cos(a), hy + q * np.sin(a), r.uniform(7, 12), a + 1.1))
    for k in range(5): t = (k / 5 + i / 10 * (1 / 1)) % 1; s.append((hx - 40 - 120 * t, hy + 9 * np.sin(k * 2 + t * 5), 8 * (1 - t) + 1, .3 * k + t * 3))
    return liquid(320, 160, b, s, 1.0)
def mouth(i):
    r, t = np.random.default_rng(9), (i + .4) / 6; b, s = [], []
    if i < 4: b += [(34 + 12 * t, 96, 21 * (1 - t) + 3)]
    for k in range(17):
        a = r.normal(0, .42); sp = r.uniform(.35, 1) * (1 - abs(a) * .4); d = 26 + 140 * sp * t ** .7; rad = r.uniform(5, 13) * (1 - t) ** .7
        for j in range(5): b.append((22 + (d - j * 7 * (1 - t)) * np.cos(a), 96 + (d - j * 7 * (1 - t)) * np.sin(a), rad * (1 - j * .17)))
        if k % 3 == 0: s.append((22 + (d + 8) * np.cos(a), 96 + (d + 8) * np.sin(a), 9 * (1 - t) + 1, a))
    return liquid(192, 192, b, s, 1.0 if i < 3 else 1 - (i - 2) * .22, fade=1 if i < 4 else [.75, .4][i - 4])
def hit(i):
    r, t = np.random.default_rng(14), i / 11; cx, cy = 128, 128; b, s = [], []; e = 1 - (1 - min(1, (i + .6) / 5)) ** 2.4; sink = ss(4, 11, i)
    b.append((cx, cy, 30 + 16 * e))
    for k in range(15):                                              # arms thrown out, the longer ones on past the struck side
        a = k / 15 * T + r.normal(0, .12); far = (52 + 40 * r.uniform() + 14 * np.cos(a)) * e; w = r.uniform(8, 14)
        for q in np.linspace(.3, 1, 8): b.append((cx + far * q * np.cos(a), cy + far * q * np.sin(a), w * (1 - .62 * q) * (1 - .25 * sink) + (3.6 if q == 1 else 0)))
    for k in range(20):                                              # drops in the air, then down
        a = r.uniform(0, T); v = r.uniform(60, 118); q = min(1, (i + .5) / 6); up = np.sin(q * np.pi) if q < 1 else 0; b.append((cx + v * q ** .7 * np.cos(a), cy + v * q ** .7 * np.sin(a) - 12 * up, (r.uniform(3, 7)) * (1 + .5 * up) * (1 if i < 7 else .8)))
    for k in range(16): a = r.uniform(0, T); v = r.uniform(12, 96) * e; s.append((cx + v * np.cos(a), cy + v * np.sin(a), r.uniform(6, 12) * (1 - .35 * sink), a + r.uniform(-.5, .5)))
    heat = [1.25, 1.2, 1.1, 1, .92, .84, .76, .68, .6, .54, .48, .42][i]
    im = liquid(256, 256, b, s, heat, flat=1 - .72 * sink, haze=.8 if i < 3 else .45)
    if i < 3:                                                         # the flash as it bursts
        y, x = np.mgrid[0:256, 0:256]; d = np.hypot(x - cx, y - cy) / (44 + 26 * i); f = np.clip(1 - d, 0, 1) ** 1.3 * [1, .75, .35][i]
        fl = Image.fromarray(np.dstack([np.full_like(f, 250), np.full_like(f, 236), np.full_like(f, 255), f * 255]).astype('uint8'), 'RGBA'); im = [Image.alpha_composite(q, fl) for q in im]
    return im
def drop(i):
    r = np.random.default_rng(40 + i); b = [(32, 32, 9 + 2 * r.uniform())]
    for k in range(7): a = k / 7 * T + r.normal(0, .3); d = r.uniform(9, 20); b += [(32 + d * q * np.cos(a), 32 + d * q * np.sin(a), 4.5 * (1 - .5 * q)) for q in (.5, .8, 1)]
    return liquid(64, 64, b, [(32 + r.uniform(-7, 7), 32 + r.uniform(-7, 7), 5, r.uniform(0, 6)) for _ in range(2)], .75, flat=.5, haze=.3)
SHEETS = {'fx-spit': (flight, 10), 'fx-spit-mouth': (mouth, 6), 'fx-spit-hit': (hit, 12), 'fx-spit-drop': (drop, 4)}
def job(a): return SHEETS[a[0]][0](a[1])
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    with ProcessPoolExecutor(4) as x: R = list(x.map(job, [(k, i) for k, (_, n) in SHEETS.items() for i in range(n)]))
    for k, (_, n) in SHEETS.items():
        fr, R = R[:n], R[n:]; w, h = fr[0][0].size
        for g, suf in enumerate(('', '-glow')):
            S = Image.new('RGBA', (w * n, h)); [S.paste(f[g], (i * w, 0)) for i, f in enumerate(fr)]; S.save(f'{out}/{k}{suf}.png')
            if 'install' in sys.argv: p = os.path.join(os.path.dirname(os.path.abspath(__file__)), f'../../art/effects/{k}{suf}.webp'); S.save(p, quality=84, method=6); print(k + suf, S.size, os.path.getsize(p))

"""Painting and lighting a scene's plain facts (gbuf.js): the space maps' ships, modules, wreckage and buildings.

The scenes in b/ keep their shapes, frames and lamps; here their metal becomes worn plates (seams, dents, bare edges, scorch,
stains, frost) and the light Corvane's. The library under things.py and works.py (ART_GUIDE.md, "Space: what floats and
flies"). Two ways out:
  form()   for what turns: the paint with no sun on it, and a strip of five grey pictures one under the other (which way each
           px faces across and down, how high it stands, the team's lamps, the other lamps; what never turns has a sixth, `shade`). js/space-lit.js lights them at
           the angle they fly at, so the sun stays where it is; `lit` here is the same sum, for pictures that never turn.
  photo()  for buildings, which don't turn: the finished picture at one time of day.
Colours are 0..1 as they look on screen, as in space_hf.py. Fixed seeds.
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import space_hf as hf  # noqa: E402

SUN = hf.SUN                                   # (x right, y down the screen, z out of it)
KIND = dict(paint=1, plain=2, steel=3, hazard=4, emit=5, ribbed=6, rough=7, grating=8, grille=9, glass=10, pad=11)
TEAM = (0, 255, 255)                           # the scenes are drawn with team=#00ffff, so its lamps can be told apart
TEAMS = [np.array([0x38, 0xd4, 0xff]) / 255, np.array([0xff, 0x5a, 0x6e]) / 255]
# The light at each hour: the sun's, the soft light from everywhere else, how strongly the lamps shine. js/space-lit.js has
# the same numbers (SPACE_LIT.hour): change both.
HOUR = {
    'morning': ((1.03, 0.86, 0.74), (0.37, 0.41, 0.53), 0.65),
    'day': ((1.10, 1.08, 1.04), (0.40, 0.47, 0.60), 0.62),
    'evening': ((0.95, 0.79, 0.67), (0.355, 0.385, 0.49), 0.8),
    'night': ((0.27, 0.33, 0.47), (0.33, 0.41, 0.57), 1.0),
}


def load(d, name):
    im = lambda k: np.asarray(Image.open(f'{d}/{name}.{k}.png').convert('RGB'))
    g = {}
    for k in 'xyz':
        a = im('pos-' + k).astype(np.float32); g[k.upper()] = (a[..., 0] * 256 + a[..., 1]) / 512 - 64; g['on'] = a[..., 2] > 0
    n = im('nrm').astype(np.float32) / 255 * 2 - 1; g['N'] = n / np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-3)
    g['base'] = im('base').copy(); k = im('kind'); g['kind'] = np.round(k[..., 0] / 16).astype(int); g['power'] = k[..., 1] / 32.0; g['part'] = k[..., 2].astype(int)
    g['sun'] = im('sun')[..., 0] / 255.0; g['sky'] = np.clip(im('sky')[..., 0] / 200.0, 0, 1.2)
    return g


# ------------------------------------------------------------------ metal: a flat sheet of plates, laid on whatever faces it

class Sheet:
    """Plates over a square `size` units across at `res` px a unit: relief (units), tone (h, w, 3), gloss."""

    def __init__(s, size=80, res=16, seed=1, plate=(5.5, 3.6), least=1.1, mirror=True, seam=0.055, relief=0.05, tone=0.13, bits=0.10, lost=0.0, dent=0.05, hue=0.018):
        n = int(size * res); r = hf.rng(seed); s.size, s.res = size, res
        H = np.zeros((n, n), np.float32); T = np.ones((n, n, 3), np.float32); G = np.full((n, n), 0.5, np.float32); s.bare = np.zeros((n, n), np.float32)
        half = n // 2; Y0 = half if mirror else 0; todo = [(0, Y0, n, n)]
        while todo:
            x0, y0, x1, y1 = todo.pop(); w, h = (x1 - x0) / res, (y1 - y0) / res
            if (w > plate[0] * r.uniform(0.75, 1.9) or h > plate[1] * r.uniform(0.75, 1.9)) and max(w, h) > 2 * least:
                if w / plate[0] * r.uniform(0.8, 1.25) > h / plate[1]:
                    c = int(x0 + (x1 - x0) * r.uniform(0.33, 0.67)); todo += [(x0, y0, c, y1), (c, y0, x1, y1)]
                else:
                    c = int(y0 + (y1 - y0) * r.uniform(0.33, 0.67)); todo += [(x0, y0, x1, c), (x0, c, x1, y1)]
                continue
            yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32); d = np.minimum(np.minimum(xx - x0 + 0.5, x1 - xx - 0.5), np.minimum(yy - y0 + 0.5, y1 - yy - 0.5)) / res
            lift = r.uniform(0.2, 1.0) * relief; e = hf.smooth(seam * 0.35, seam * 1.5, d); h2 = lift * e - relief * 0.9 * (1 - hf.smooth(0, seam, d))
            t = 1 + r.normal(0, tone) + np.array([1, 0.2, -1.1]) * r.normal(0, hue); g = r.uniform(0.25, 0.8); bare = np.zeros_like(d)
            tilt = (xx - (x0 + x1) / 2) * r.normal(0, 0.006) / res + (yy - (y0 + y1) / 2) * r.normal(0, 0.006) / res; h2 = h2 + tilt * e
            k = r.random(); u, v = (xx - x0) / res, (yy - y0) / res; tt = np.ones(d.shape + (3,), np.float32) * t
            if k < bits and min(w, h) > 1.2:                                          # a hatch: a sunk frame, a lid, its bolts
                q = 0.28 * min(w, h); lid = d > q; ring = (d > q - 0.10) & ~lid; h2 = np.where(ring, -relief * 1.1, np.where(lid, lift + relief * 0.7, h2)); tt[ring] *= 0.6; tt[lid] *= r.uniform(0.85, 1.15)
            elif k < bits * 1.8 and w > 1.4 and h > 1.0:                              # a grille
                q = (d > 0.26); s_ = ((v if h < w else u) % 0.30) < 0.14; h2 = np.where(q & s_, -relief * 2.2, h2); tt[q & s_] *= 0.42
            elif k < bits * 2.6 and w > 1.6:                                          # a run of pipe along the plate
                for c in ((0.5,) if h < 1.6 else (0.36, 0.6)):
                    p = np.clip(1 - ((v - c * h) / 0.13) ** 2, 0, 1); on = (p > 0) & (u > 0.2) & (u < w - 0.2); h2 = np.where(on, np.maximum(h2, lift + 0.16 * np.sqrt(p)), h2); tt[on] *= 0.86
            elif k > 1 - lost:                                                        # gone: the ribs and the dark under it
                q = d > 0.12; rib = ((u % 0.9) < 0.2) | ((v % 1.3) < 0.18); h2 = np.where(q, np.where(rib, -0.2, -0.75), h2); tt[q] = np.where(rib[q][:, None], 0.42, 0.10); g = 0.15
            elif k > 0.93 - lost:                                                     # a plate put on later, never painted
                bare[:] = 1; g = 0.95
            sl = (slice(y0, y1), slice(x0, x1)); H[sl], T[sl], G[sl], s.bare[sl] = h2, tt, g, bare
        if mirror:
            for A in (H, T, G, s.bare): A[:half] = A[half:][::-1][:half]
        H += dent * (hf.fbm(n, n, 2.6 * res, seed + 5, 3) - 0.5) + 0.35 * dent * (hf.fbm(n, n, 0.7 * res, seed + 6, 2) - 0.5)
        s.H, s.T, s.G = H, T, G
        s.gy, s.gx = np.gradient(H, 1.0 / res)
        s.wear = [hf.fbm(n, n, c * res, seed + 20 + i, 5) for i, c in enumerate((11, 4.2, 1.5))]
        st = hf.rng(seed + 9).random((n, n)).astype(np.float32); st = ndi.gaussian_filter(st, (0.10 * res, 2.2 * res), mode='wrap'); s.wear.append((st - st.mean()) / st.std() * 0.17 + 0.5)

    def at(s, A, u, v, order=1):
        n = A.shape[0]; q = [((v + s.size / 2) * s.res) % n, ((u + s.size / 2) * s.res) % n]
        if A.ndim == 3: return np.dstack([ndi.map_coordinates(A[..., k], q, order=order, mode='grid-wrap') for k in range(A.shape[2])])
        return ndi.map_coordinates(A, q, order=order, mode='grid-wrap')


def lay(g, sh, off=(0.0, 0.0)):
    """The sheet over the scene: each px takes it from the side it faces. Colour factor, relief's slope (world x, y, z), gloss, bare metal, wear."""
    X, Y, Z, N = g['X'], g['Y'], g['Z'], g['N']; a = np.abs(N); side = np.where(a[..., 1] > 0.5, 0, np.where(a[..., 2] >= a[..., 0], 1, 2))
    u = np.where(side == 2, Z, X) + off[0]; v = np.where(side == 0, Z, Y * 1.0 + 11) + off[1]
    f = lambda A: sh.at(A, u, v); gx, gy = f(sh.gx), f(sh.gy); D = np.zeros_like(N)
    D[..., 0] = np.where(side == 2, 0, gx); D[..., 2] = np.where(side == 0, gy, np.where(side == 2, gx, 0)); D[..., 1] = np.where(side == 0, 0, gy)
    return dict(T=f(sh.T), D=D, H=f(sh.H), G=f(sh.G), bare=f(sh.bare), W=[f(w) for w in sh.wear])


def bend(N, s=1.0):
    """How sharply the surface bends across the picture: (edges that stand out, corners that lie deep), 0..1."""
    n = ndi.gaussian_filter(N, (s, s, 0)); d = np.gradient(n[..., 0], axis=1) + np.gradient(n[..., 2], axis=0) * 1.0 + 0.0
    return np.clip(d * 3 * s, 0, 1), np.clip(-d * 3 * s, 0, 1)


def scene(d, name, sh, tones, wear=1.0, rust=0.5, frost=0.4, flow=1.0, off=(0.0, 0.0), scorch=(), relief=1.0, thin=0.0, lampthin=0.0, grow=0, torn=None, crumple=0.0, glass=(0.13, 0.145, 0.165), plated=('paint', 'steel', 'ribbed', 'rough', 'pad')):
    """The scene `name` painted: a dict with paint, N (with the plates' relief), height, team and lamp light, gloss, alpha."""
    g = load(d, name)
    if torn:                                                                                                             # (ripped edges: how deep in units, how coarse)
        n = g['on'].shape[0]; un = np.ptp(g['X'][g['on']]) / np.ptp(np.nonzero(g['on'])[1]); r = hf.fbm(n, n, torn[1] / un, 31, 4, wrap=False); r = r * 0.7 + 0.3 * hf.fbm(n, n, torn[1] * 0.22 / un, 32, 2, wrap=False)
        e = ndi.distance_transform_edt(g['on']) * un; fat = ndi.maximum_filter(e[::4, ::4], int(1.4 / un / 4) | 1).repeat(4, 0).repeat(4, 1)[:n, :n]   # (a thin rib keeps its middle)
        g['on'] = g['on'] & ((e > np.minimum(torn[0], fat * 0.75) * hf.smooth(0.38, 0.72, r)) | (g['kind'] == KIND['emit']))
    on, key = g['on'], (g['base'][..., 0].astype(int) << 16) | (g['base'][..., 1].astype(int) << 8) | g['base'][..., 2]
    L = lay(g, sh, off); W0, W1, W2, ST = L['W']; kind = g['kind']
    C = g['base'].astype(np.float32) / 255; soft = np.zeros(on.shape, np.float32)
    for h, c in tones.items():
        q = key == int(h.lstrip('#'), 16); C[q] = c if not callable(c) else c(g)[q]
    pl = np.isin(kind, [KIND[k] for k in plated]); emit = kind == KIND['emit']
    P = np.where(pl[..., None], C * L['T'], C * (0.93 + 0.14 * W2)[..., None])
    # old paint: broad fading, streaks run aft, edges rubbed bare, dirt in the corners, stains and a little rust
    out, deep = bend(g['N']); far, _ = bend(g['N'], 3.0)
    m = (1 + wear * (0.42 * (W0 - 0.5) + 0.5 * (W1 - 0.5) + 0.22 * (W2 - 0.5)))[..., None]; P = np.where(emit[..., None], P, P * m)
    st = hf.smooth(0.56, 0.86, ST) * wear * flow; P = np.where((pl & ~emit)[..., None], P * (1 - 0.40 * st)[..., None], P)
    P = np.where(((L['bare'] > 0.5) & pl)[..., None], np.array([0.50, 0.495, 0.48]) * (0.75 + 0.5 * W2)[..., None], P)
    rub = np.clip(out * 0.9 + far * 0.35, 0, 1) * hf.smooth(0.36, 0.60, W2 * 0.6 + W1 * 0.4) * (pl & ~emit); P = P * (1 - 0.75 * rub)[..., None] + np.array([0.66, 0.665, 0.66]) * (0.75 * rub)[..., None]
    ru = hf.smooth(0.60, 0.78, W1 * 0.55 + W2 * 0.45) * rust * (pl & ~emit); P = P * (1 - 0.6 * ru)[..., None] + np.array([0.23, 0.135, 0.085]) * (0.6 * ru)[..., None]
    dirt = np.clip(deep * 0.8 + 1.3 * np.clip(0.80 - g['sky'], 0, 1), 0, 1) * (0.55 + 0.9 * (W1 - 0.5)) * ~emit; P = P * (1 - 0.55 * np.clip(dirt, 0, 1))[..., None]
    for (sx, sz, r0, k) in scorch:
        q = np.hypot(g['X'] - sx, g['Z'] - sz) / r0 * (1 + 0.9 * (W1 - 0.5)); s = k * (1 - hf.smooth(0.25, 1.0, q)) * ~emit; P = P * (1 - 0.86 * np.clip(s, 0, 1))[..., None] + np.array([0.02, 0.017, 0.015]) * np.clip(s, 0, 1)[..., None]
    fr = hf.smooth(0.60, 0.80, W0 * 0.45 + W1 * 0.35 + W2 * 0.2) * frost * hf.smooth(0.2, 0.7, g['N'][..., 1]) * ~emit; P = P * (1 - 0.6 * fr)[..., None] + np.array([0.70, 0.76, 0.83]) * (0.6 * fr)[..., None]
    if (kind == KIND['hazard']).any():
        q = kind == KIND['hazard']; s = ((g['X'] + g['Z'] + g['Y']) % 1.3) < 0.65; w = hf.smooth(0.44, 0.56, W2 * 0.7 + W1 * 0.3); c = np.where(s[..., None], np.array([0.66, 0.47, 0.12]), np.array([0.10, 0.10, 0.105])); P[q] = (c * (0.5 + 0.5 * w)[..., None] + np.array([0.26, 0.26, 0.27]) * (0.5 * (1 - w))[..., None])[q]
    D = L['D'] * (relief * pl)[..., None]
    if crumple:                                                                                                          # (dented and creased: broad folds with sharp backs)
        n = on.shape[0]; un = np.ptp(g['X'][on]) / np.ptp(np.nonzero(on)[1]); f = np.abs(hf.fbm(n, n, 2.6 / un, 41, 3, wrap=False) - 0.5) + 0.5 * np.abs(hf.fbm(n, n, 1.1 / un, 42, 3, wrap=False) - 0.5); f = ndi.gaussian_filter(f, 1.2)
        gy, gx = np.gradient(f, un); D[..., 0] += crumple * gx * pl; D[..., 2] += crumple * gy * pl
    if (kind == KIND['pad']).any():                                                                                      # (the slab a building stands on: plates, a hazard border worn half away, bolts)
        q = kind == KIND['pad']; X, Z = g['X'], g['Z']; e = np.maximum(np.abs(X), np.abs(Z)); band = q & (e > 4.45) & (e < 4.80); s = ((X + Z) % 0.8) < 0.4; w = hf.smooth(0.46, 0.60, W2 * 0.6 + W1 * 0.4)
        P[band] = (np.where(s[..., None], np.array([0.60, 0.44, 0.13]), np.array([0.11, 0.11, 0.115])) * w[..., None] + P * (1 - w)[..., None])[band]
    N = g['N'] - D; N = N / np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-3)
    ta = emit & (key == 0x00ffff); lp = emit & ~ta; P[ta] = glass                                                         # (an unlit lamp: dark glass)
    if lampthin: q = ndi.distance_transform_edt(lp); q = q > lampthin * ndi.maximum_filter(q, 61); P[lp & ~q] = (0.16, 0.165, 0.175); lp &= q
    if grow: ta = ndi.binary_dilation(ta, iterations=grow) & on                         # (a hair-thin strip: wide enough to be seen)
    if thin: ta &= ndi.distance_transform_edt(ta) > thin * ndi.maximum_filter(ndi.distance_transform_edt(ta), 41)        # (a wide band of light: only its middle shines)
    H = g['Y'] + L['H'] * relief * pl * (g['N'][..., 1] > 0.5)
    G = np.where(pl, L['G'] * (0.55 + 0.9 * (W1 - 0.5)) * (1 - st * 0.6), 0.2) * ~emit * (1 - np.clip(dirt, 0, 1) * 0.7)
    return dict(on=on, P=np.clip(P, 0, 1), N=N, H=np.where(on, H, -64), team=ta * np.clip(g['power'], 0.6, 1), lamp=lp * np.clip(g['power'], 0.6, 1), gloss=np.clip(G, 0, 1), sky=g['sky'], sun=g['sun'], g=g, W=L['W'])


def half(A, s=2):
    h, w = A.shape[0] // s * s, A.shape[1] // s * s; return A[:h, :w].reshape((h // s, s, w // s, s) + A.shape[2:]).mean((1, 3))


def shade(c, blur=1.3, least=0.12):
    """How much of the sun reaches each px of a scene that never turns, from the scene's own shadows (thin struts throw thin shadows, which a height for each px can't): edges `blur` px of the finished picture soft, never under `least`."""
    g = c['g']; L = np.array([SUN[0], SUN[2], SUN[1]]); flat = np.clip((g['N'] * L).sum(2), 0, None); q = c['on'] & (flat > 0.08); s = np.where(q, np.clip(g['sun'] / np.maximum(flat, 0.08), 0, 1), 0).astype(np.float32)
    s, w = ndi.gaussian_filter(s, blur), ndi.gaussian_filter(q.astype(np.float32), blur); return least + (1 - least) * np.where(w > 0.02, s / np.maximum(w, 0.02), 1)


def form(c, band=None, scale=2, lift=None, still=False):
    """What js/space-lit.js needs, from a painted scene seen from straight above: paint (h, w, 3), alpha, and the five greys, `scale` times smaller."""
    a = half(c['on'].astype(np.float32), scale); k = np.maximum(a, 1e-3)[..., None]; q = c['on'][..., None]
    P = c['P'] * (0.40 + 0.60 * np.clip(c['sky'], 0, 1) ** 0.8)[..., None]; core = np.clip(c['team'] + c['lamp'], 0, 1)[..., None]; P = P * (1 - core) + c['P'] * core
    p = half(P * q, scale) / k; n = half(c['N'] * q, scale) / k
    un = c['on'] & (c['H'] > -60); lo = c['H'][un].min() if lift is None else lift; Z = np.where(un, c['H'], lo); ht = half(Z, scale) - lo
    def lamps(m, w):
        s = ndi.gaussian_filter(m, 0.9 * w) * 2.0 + ndi.gaussian_filter(m, 3.0 * w) * 2.2; return np.maximum(half(np.clip(m * 1.0, 0, 1), scale), np.clip(half(s, scale) * 0.42, 0, 0.24))
    w = c.get('unit', 20.0) / 6
    out = dict(paint=p, a=a, nx=n[..., 0], ny=n[..., 2], ht=ht, top=float(ht.max()), team=lamps(c['team'], w), lamp=lamps(c['lamp'], w), gloss=half(c['gloss'] * c['on'], scale) / k[..., 0])
    if still: out['shade'] = half(shade(c, 1.3 * scale), scale)
    if band:
        h = out['a'].shape[0]; y0 = (h - band) // 2; out = {m: (v[y0:y0 + band] if isinstance(v, np.ndarray) else v) for m, v in out.items()}
    return out


def fill_out(p, a, least=0.5):
    """The paint carried a little way out past its edge (where there is less than `least` of it), so a smaller copy never takes in black."""
    i = ndi.distance_transform_edt(a < least, return_distances=False, return_indices=True); return np.where((a < least)[..., None], p[tuple(i)], p)


def write(f, out, key, q=88, qf=88):
    """<key>-paint.webp and <key>-form.webp (the five greys one under the other, height as a share of its tallest)."""
    os.makedirs(out, exist_ok=True); hf.save(f'{out}/{key}-paint.webp', fill_out(f['paint'], f['a']), f['a'], q=q)
    g = np.concatenate([f['nx'] * 0.5 + 0.5, f['ny'] * 0.5 + 0.5, f['ht'] / max(f['top'], 1e-3), f['team'], f['lamp']] + ([f['shade']] if 'shade' in f else []), 0); hf.save(f'{out}/{key}-form.webp', np.dstack([g] * 3), None, q=qf)
    return os.path.getsize(f'{out}/{key}-paint.webp') + os.path.getsize(f'{out}/{key}-form.webp')


def lit(f, turn=0.0, team=0, hour='day', unit=11.3, sheen=0.16):
    """The picture js/space-lit.js makes: a form() turned by `turn` (radians, clockwise on screen), before it is turned: (h, w, 3), alpha."""
    c, s = np.cos(turn), np.sin(turn); lx, ly, lz = SUN[0] * c + SUN[1] * s, -SUN[0] * s + SUN[1] * c, SUN[2]
    sc, fc, k = HOUR[hour]; sc, fc = np.array(sc), np.array(fc); nx, ny = f['nx'], f['ny']; nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0.0, 1))
    d = np.clip(nx * lx + ny * ly + nz * lz, 0, None) / lz
    hx, hy, hz = lx, ly, lz + 1; r = np.sqrt(hx * hx + hy * hy + hz * hz); sp = np.clip((nx * hx + ny * hy + nz * hz) / r, 0, 1) ** 22 * sheen * f['gloss']
    H = f['ht'] * unit; top = np.full_like(H, -1e9); l = np.hypot(lx, ly); slope = lz / l; t = 1.0
    while t < f['top'] * unit / slope + 2:
        top = np.maximum(top, ndi.shift(H, (-ly / l * t, -lx / l * t), order=1, mode='nearest') - t * slope); t *= 1.25 if t > 4 else 1; t += 1 if t <= 4 else 0
    sh = 1 - hf.smooth(-0.1, 0.9, (top - H) / max(1.0, unit * 0.10))
    if 'shade' in f: sh = f['shade']
    back = np.clip(-(nx * lx + ny * ly), 0, 1)
    p = f['paint'] * (sc * (d * sh * 0.60)[..., None] + fc * ((0.75 + 0.25 * nz) * 0.66)[..., None]) + sc * (sp * sh)[..., None] + fc * (back * 0.11)[..., None]
    for m, col in ((f['team'], None if team is None else TEAMS[team]), (f['lamp'], None)):
        if m is f['team'] and team is None: continue
        core = hf.smooth(0.25, 0.85, m)[..., None]; own = f['paint'] if col is None else col; w = np.array([1.0, 0.78, 0.5]) if col is None else col
        p = p + f['paint'] * w * (np.clip(m, 0, 0.25) * k * 4.6)[..., None]; p = p * (1 - core) + np.clip(own * (0.80 + 0.35 * k) + 0.10 * k, 0, 1) * core
    return np.clip(p, 0, 1), f['a']


def wide(A, sig, s=4):
    """A broad blur of (h, w, 3), worked out small."""
    h, w = A.shape[:2]; q = half(A.astype(np.float32), s); q = ndi.gaussian_filter(q, (sig / s, sig / s, 0)); return np.dstack([ndi.zoom(q[..., k], s, order=1, mode='nearest', grid_mode=True) for k in range(3)])


def photo(c, hour, team=0, scale=4, spill=1.0):
    """A building's finished picture at `hour`, seen as its scene's camera sees it (it never turns): (h, w, 3), alpha. spill: how much its lamps light its plates after dark."""
    g = c['g']; sc, fc, k = HOUR[hour]; sc, fc = np.array(sc), np.array(fc); L = np.array([SUN[0], SUN[2], SUN[1]]); dot = lambda N: np.clip((N * L).sum(2), 0, None)
    flat = dot(g['N']); own = dot(c['N']); sun = np.where(flat > 0.02, g['sun'] * own / np.maximum(flat, 0.02), 0) / SUN[2]
    # what lies flat takes the tower's shadow with a soft edge, and some light back from the sunlit plates round it: deep, never a black bar
    lie = (c['on'] & (g['N'][..., 1] > 0.9) & (g['Y'] < 0.75)).astype(np.float32); u0 = c['unit']; w = ndi.gaussian_filter(lie, 0.10 * u0); s0 = ndi.gaussian_filter(np.clip(g['sun'] / np.maximum(flat, 0.02), 0, 1) * lie, 0.10 * u0) / np.maximum(w, 1e-3)
    sun = np.where(lie > 0, own * (0.34 + 0.66 * s0) / SUN[2], sun)
    V = np.array([0, np.sin(np.radians(57)), np.cos(np.radians(57))]); h = L + V; h /= np.linalg.norm(h); sp = np.clip((c['N'] * h).sum(2), 0, 1) ** 22 * 0.16 * c['gloss'] * (g['sun'] > 0.05)
    up = 0.5 + 0.5 * g['N'][..., 1]; soft = 0.88 * np.clip(c['sky'], 0, 1.1) ** 0.7 * (0.62 + 0.38 * up)
    soft = soft + 0.50 * np.clip(g['N'][..., 2], 0, 1) * (1 - np.abs(g['N'][..., 1]))                               # (the walls that face us: the lit deck in front of them)
    P = c['P'] * (sc * (sun * 0.60)[..., None] + fc * soft[..., None]) + sc * sp[..., None]
    n = c['on'].shape[0]; u = c['unit']
    for m, col in ((c['team'], TEAMS[team]), (c['lamp'], None)):
        m = m * c['on']; q = int(0.07 * u) | 1; own = ndi.maximum_filter(c['P'] * (m > 0.5)[..., None], (q, q, 1)) if col is None else np.broadcast_to(col, c['P'].shape); m = ndi.gaussian_filter(ndi.maximum_filter(m, q), 0.02 * u) * c['on']
        # its light on the plates: small and bright close by, wide and faint; after dark much of what lights the foot of a building is its own
        dark = np.clip((k - 0.62) / 0.25, 0, 1) * spill; w = ndi.gaussian_filter(own * m[..., None], (0.16 * u, 0.16 * u, 0)) * 1.2 + wide(own * m[..., None], 0.55 * u) * (1.6 + 4.2 * dark) + wide(own * m[..., None], 1.3 * u) * 1.8 * dark; w = 0.85 * (1 - np.exp(-w / 0.85))
        P = P + (c['P'] * 0.9 + 0.05) * w * (0.9 + 0.5 * min(dark, 1.4)); core = np.clip(m, 0, 1)[..., None]; P = P * (1 - core) + np.clip(own * (0.80 + 0.35 * k) + 0.14 * k, 0, 1) * core
    a = half(c['on'].astype(np.float32), scale); p = np.clip(half(P * c['on'][..., None], scale) / np.maximum(a, 1e-3)[..., None], 0, 1)
    q = u / scale; s = np.clip(ndi.shift(ndi.gaussian_filter(a, 0.22 * q), (0.24 * q, 0.26 * q), order=1) * 0.55 + ndi.gaussian_filter(a, 0.14 * q) * 0.45, 0, 1) * 0.62 * (0.45 if hour == 'night' else 1)     # its shadow and its foot's dark on the plates round it
    A = a + s * (1 - a); return (p * a[..., None] + np.array([0.012, 0.016, 0.028]) * (s * (1 - a))[..., None]) / np.maximum(A, 1e-3)[..., None], A


def turned(p, a, turn, bg=None):
    """A test picture: p turned as the game would, on a dark sky."""
    n = int(np.hypot(*a.shape)) + 8; P = np.zeros((n, n, 4), np.float32); y, x = (n - a.shape[0]) // 2, (n - a.shape[1]) // 2; P[y:y + a.shape[0], x:x + a.shape[1], :3] = p * a[..., None]; P[y:y + a.shape[0], x:x + a.shape[1], 3] = a
    R = np.dstack([ndi.rotate(P[..., m], -np.degrees(turn), reshape=False, order=1) for m in range(4)]); bg = np.array([0.075, 0.085, 0.115]) if bg is None else bg; return np.clip(R[..., :3] + bg * (1 - R[..., 3:]), 0, 1)

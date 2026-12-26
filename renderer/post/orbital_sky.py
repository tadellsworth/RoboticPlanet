"""Orbital platforms' backdrop: Ithaca I seen from the Accord station decks (js/orbital.js, ART_GUIDE.md, Batch 39).

Paints the layers the game draws behind the decks, ray-traced in numpy over the planet's own surface map (the
Contingency globe's art/globe/ithaca-4096.webp, so the continents are the atlas's: the Rust, Greenreach, the Bloom,
Violet Reach and the rest), with detail made up where the map runs out of pixels: relief, crinkled coasts, two
decks of cloud and their shadows, the sea's glint, the thin blue air (as the menu planet's and the globe's halo),
the Ring in the sky and its shadow bands on the ground, and the colonies' lights on the night side.

  python3 renderer/post/orbital_sky.py <out dir> [concept A|B|C] [width] [deep] [day] [dusk] [night]

(deep: the dark, quiet look the game shows; with no times named, all three)

writes, for each time of day, orb-day.webp, orb-dusk.webp and orb-night.webp (the whole view, opaque), the drifting
cloud tile orb-cloud.webp (tileable, RGBA), and orbital.json (the limb circle in the picture, as fractions of its
width, for the game to clip the stars and the near clouds to; null when no limb is in view).

Concepts (the design canvas "Orbital platforms backdrop concepts"):
  A  Limb: looking out over the planet toward its curved limb, Corvane's light from the upper left (the game's key
     light), the Ring an arc in the sky above the limb. By day lit; at dusk the terminator crosses the view and
     Corvane sits on the limb; at night the colonies' lights and the Ring still sunlit overhead. (installed)
  B  Nadir: straight down through the haze onto the continents, the Ring's shadow bands across them.
  C  Terminator: facing Corvane low behind the limb, the dusk line across the view, colony lights below.
Deterministic (fixed seeds): the same command makes the same pictures.
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


def load(path, mode='RGBA'):
    return np.asarray(Image.open(os.path.join(ROOT, path)).convert(mode), dtype=np.float32) / 255.0


def sample(tex, u, v):
    """Bilinear lookup, u wrapping (longitude), v clamped (latitude). u, v in 0..1."""
    h, w = tex.shape[:2]
    x = (u % 1.0) * w - 0.5
    y = np.clip(v * h - 0.5, 0, h - 1.001)
    x0 = np.floor(x).astype(np.int64)
    y0 = np.floor(y).astype(np.int64)
    fx = (x - x0)[..., None] if tex.ndim == 3 else x - x0
    fy = (y - y0)[..., None] if tex.ndim == 3 else y - y0
    x0 %= w
    x1 = (x0 + 1) % w
    y1 = np.minimum(y0 + 1, h - 1)
    a, b, c, d = tex[y0, x0], tex[y0, x1], tex[y1, x0], tex[y1, x1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def hash3(ix, iy, iz, seed):
    n = (ix * 374761393 + iy * 668265263 + iz * 1274126177 + seed * 974634917) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    n = n ^ (n >> 16)
    return (n & 0xFFFFFF).astype(np.float32) / float(0xFFFFFF)


def vnoise3(x, y, z, seed):
    xi, yi, zi = np.floor(x), np.floor(y), np.floor(z)
    fx, fy, fz = x - xi, y - yi, z - zi
    xi, yi, zi = xi.astype(np.int64), yi.astype(np.int64), zi.astype(np.int64)
    s = lambda t: t * t * (3 - 2 * t)
    u, v, w = s(fx), s(fy), s(fz)
    def h(a, b, c):
        return hash3(xi + a, yi + b, zi + c, seed)
    l0 = (h(0, 0, 0) * (1 - u) + h(1, 0, 0) * u) * (1 - v) + (h(0, 1, 0) * (1 - u) + h(1, 1, 0) * u) * v
    l1 = (h(0, 0, 1) * (1 - u) + h(1, 0, 1) * u) * (1 - v) + (h(0, 1, 1) * (1 - u) + h(1, 1, 1) * u) * v
    return l0 * (1 - w) + l1 * w


def fbm3(p, freq, octaves, seed, gain=0.5):
    x, y, z = p[..., 0] * freq, p[..., 1] * freq, p[..., 2] * freq
    tot, amp, norm = 0.0, 1.0, 0.0
    for o in range(octaves):
        tot = tot + amp * vnoise3(x, y, z, seed + o * 31)
        norm += amp
        amp *= gain
        x, y, z = x * 2.03 + 17.1, y * 2.03 + 3.7, z * 2.03 + 11.3
    return tot / norm


def heaps(p, fr, seed):
    """Round heads of cloud packed side by side, about 1 / fr across (p: points, x y z last): 1 on top of each, 0 in the creases between them."""
    q = p * fr - 0.5
    c = np.floor(q)
    f, ci, best = q - c, c.astype(np.int64), np.full(p.shape[:-1], 9.0)
    for a in (0, 1):
        for b in (0, 1):
            for d in (0, 1):
                r = [hash3(ci[..., 0] + a, ci[..., 1] + b, ci[..., 2] + d, seed + k) for k in range(3)]
                best = np.minimum(best, sum((s + 0.7 * (r[k] - 0.5) - f[..., k]) ** 2 for k, s in enumerate((a, b, d))))
    return np.clip(1 - best * 1.45, 0, 1)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def norm(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def dot(a, b):
    return np.sum(a * b, axis=-1)


def basis(lat, lon):
    """Up, north and east at a point on the unit sphere (degrees)."""
    la, lo = np.radians(lat), np.radians(lon)
    up = np.array([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)])
    east = np.array([-np.sin(lo), np.cos(lo), 0.0])
    north = np.cross(up, east)
    return up, north, east


def soft_land(g, sg=9.0):
    """The map's land colours alone, blurred (the sea's kept out of them)."""
    k = (g[..., 3] > 0.99).astype(np.float32)
    n = ndimage.gaussian_filter(k, sg, mode='wrap') + 1e-4
    return np.stack([ndimage.gaussian_filter(g[..., m] * k, sg, mode='wrap') / n for m in range(3)], -1)


def worn_country(globe, pn, lat, lon, foot, size, seed):
    """Relief for ground seen closer than the map was drawn for: a stretch of the Rust's own ranges (its light and shade alone, from the map's upper left), `size`
    as big as it is, laid three times over with other places of it and chosen between by noise, so it never comes round; softer where a px (foot) covers more."""
    H, W = globe.shape[:2]
    lum = dot(globe[int(0.4297 * H):int(0.6006 * H), int(0.0488 * W):int(0.1367 * W), :3], np.array([0.3, 0.55, 0.15]))
    rel = np.clip(lum / ndimage.gaussian_filter(lum, 16, mode='wrap'), 0.35, 1.9)
    h, w = rel.shape
    m = 40                                                                                   # (its edges run into one another)
    k = np.linspace(0, 1, m)
    rel[:, :m] = rel[:, :m] * k + rel[:, -m:] * (1 - k)
    rel[:m] = rel[:m] * k[:, None] + rel[-m:] * (1 - k[:, None])
    rel = rel[:h - m, :w - m]
    lev = [rel] + [ndimage.gaussian_filter(rel, sg, mode='wrap') for sg in (1.0, 2.0, 4.0, 8.0)]
    step = 2 * np.pi / W * size                                                              # (one of its px, on the ground)
    want = np.clip(np.log2(np.maximum(foot / step, 0.5)) + 0.4, 0, 3.999)
    x, y = lon * np.cos(np.radians(30)) / step, -lat / step
    out, tot = 0, 0
    rng = np.random.default_rng(seed)
    for c in range(3):
        ox, oy, sc = rng.random() * w, rng.random() * h, 0.85 + 0.3 * rng.random()
        pic = 0
        for n in range(5):
            wt = np.clip(1 - np.abs(want - n), 0, 1)
            if wt.max() > 0:
                pic = pic + wt * ndimage.map_coordinates(lev[n], [(y * sc + oy) % rel.shape[0], (x * sc + ox) % rel.shape[1]], order=1, mode='grid-wrap')
        a = np.exp(70 * fbm3(pn, 9 / size ** 0.5, 4, seed + 3 + c))
        out, tot = out + a * pic, tot + a
    return out / tot


# The Ring (as js/ring.js draws it: rspRing's bands, radius in planet radii, width, opacity), round Ithaca I's
# equator, its plane tilted a little from the planet's turning (the ringfall belt swings: LORE.md).
RING_BANDS = [(1.92, 0.09, 0.16), (1.81, 0.04, 0.46), (1.69, 0.07, 0.3), (1.56, 0.03, 0.18), (1.46, 0.05, 0.24)]
RING_AXIS = norm(np.array([0.0, np.sin(0.32), np.cos(0.32)]))


def ring_density(r):
    d = np.zeros_like(r)
    for rk, wk, a in RING_BANDS:
        d = d + min(1.0, a * 1.8) * np.exp(-((r - rk) / (wk * 0.6)) ** 2)
    grooves = 0.75 + 0.25 * np.sin(r * 310.0) * np.sin(r * 87.0)
    return np.clip(d * grooves, 0, 1) * (r > 1.4) * (r < 2.0)


# The views. Camera: over (lat, lon) at height h (planet radii), heading (degrees east of north) and pitch (degrees
# below the horizontal); the field of view across. Sun per time of day as (azimuth from the camera's heading, degrees
# clockwise, and elevation above the local horizontal at the camera's foot).
CONCEPTS = {
    'A': dict(lat=-32.0, lon=-108.0, heading=42.0, h=0.32, pitch=55.0, fov=64.0,
              sun={'day': (-62.0, 48.0), 'dusk': (-38.0, -26.0), 'night': (-30.0, -74.0)}),
    'B': dict(lat=-10.0, lon=-90.0, heading=0.0, h=0.42, pitch=90.0, fov=58.0,
              sun={'day': (-30.0, 35.0), 'dusk': (-60.0, 4.0), 'night': (-60.0, -45.0)}),
    'C': dict(lat=18.0, lon=60.0, heading=95.0, h=0.30, pitch=52.0, fov=66.0,
              sun={'day': (8.0, -14.0), 'dusk': (6.0, -33.0), 'night': (4.0, -58.0)}),
}

AIR = np.array([0.36, 0.62, 1.0], dtype=np.float32)        # the blue of the air (the Contingency globe's halo)
DUSK = np.array([1.0, 0.52, 0.24], dtype=np.float32)       # the low sun through the air
LIGHTS = np.array([1.0, 0.74, 0.40], dtype=np.float32)     # colony lights (sodium, as light-sodium)
RINGC = np.array([0.96, 0.90, 0.81], dtype=np.float32)     # the Ring's ivory (rspRing)
SPACE_TOP = np.array([0.008, 0.012, 0.04], dtype=np.float32)
SPACE_LOW = np.array([0.014, 0.03, 0.08], dtype=np.float32)


def render(concept, tod, W, H, tex, deep=False):
    """One view. deep: the quiet, dark look the space maps have now (ART_GUIDE.md, "Space: the shared look"): a low sun, folded
    cloud over much of the ground, a black sky, everything well under the decks' own brightness."""
    C = CONCEPTS[concept]
    if deep:
        C = {**C, 'sun': {**C['sun'], 'day': (-74.0, 17.0)}}
    up0, n0, e0 = basis(C['lat'], C['lon'])
    hd = np.radians(C['heading'])
    fwd_h = np.cos(hd) * n0 + np.sin(hd) * e0              # the camera's heading along the ground
    right = np.cross(fwd_h, up0)
    pt = np.radians(C['pitch'])
    f = np.cos(pt) * fwd_h - np.sin(pt) * up0
    upc = np.cross(right, f)
    o = up0 * (1 + C['h'])
    tx = np.tan(np.radians(C['fov']) / 2)
    ty = tx * H / W
    sx = (np.arange(W) + 0.5) / W * 2 - 1
    sy = 1 - (np.arange(H) + 0.5) / H * 2
    SX, SY = np.meshgrid(sx, sy)
    d = norm(f[None, None, :] + SX[..., None] * tx * right + SY[..., None] * ty * upc)
    az, el = np.radians(C['sun'][tod][0]), np.radians(C['sun'][tod][1])
    L = norm(np.cos(el) * (np.cos(az) * fwd_h + np.sin(az) * right) + np.sin(el) * up0)

    b = dot(d, o)
    c = dot(o, o) - 1
    disc = b * b - c
    hit = (disc > 0) & (b < 0)
    th = np.where(hit, -b - np.sqrt(np.maximum(disc, 0)), 0)
    p = o + d * th[..., None]
    pn = norm(np.where(hit[..., None], p, d))

    # (texture coordinates of the ground, crinkled a little at middle scale so coasts aren't the map's soft edge)
    lat = np.arcsin(np.clip(pn[..., 2], -1, 1))
    lon = np.arctan2(pn[..., 1], pn[..., 0])
    wu = (fbm3(pn, 60, 4, 101) - 0.5) * 0.006
    wv = (fbm3(pn, 60, 4, 202) - 0.5) * 0.006
    u = lon / (2 * np.pi) + 0.5 + wu
    v = 0.5 - lat / np.pi + wv
    g = sample(tex['globe'], u, v)
    alb = g[..., :3] ** 2.2 * 0.84                         # (the globe's picture is a little bright for this close)
    if deep:                                               # (its colours only: its own ranges, this near, would be soft dark blots)
        alb = alb * (1 - (g[..., 3:] > 0.99)) + (sample(tex['soft'], u, v)[..., :3] ** 2.2 * 0.84) * (g[..., 3:] > 0.99)
    land = np.clip((g[..., 3] - 224 / 255) / (31 / 255), 0, 1)
    sea = 1 - land

    mu = dot(pn, L)
    day = ss(-0.06, 0.16, mu)
    lam = np.clip(mu, 0, 1) ** 0.9

    # Relief: a made-up height field, lit from the sun (shade = slope toward the light).
    Lt = norm(L - pn * mu[..., None] + 1e-6)

    def from_sun(im, t):
        """Picture im of the ground, each px taken from the spot t (planet radii) nearer the sun."""
        w = pn + Lt * t - o
        dep = dot(w, f)
        x, y = (dot(w, right) / dep / tx * 0.5 + 0.5) * W - 0.5, (0.5 - dot(w, upc) / dep / ty * 0.5) * H - 0.5
        return ndimage.map_coordinates(im.astype(np.float32), [y, x], order=1, mode='nearest')
    hgt = fbm3(pn, 260, 5, 303)
    hgt2 = fbm3(pn + Lt * 0.0016, 260, 5, 303)
    relief = 1 + (hgt - hgt2) * 3.5 * land
    if deep:                                               # (ranges and gullies finer than the map's own pixels: its own worn country again at a few hundredths the size)
        foot = th * 2 * tx / W / np.maximum(-dot(pn, d), 0.08)            # (how much ground one px covers)
        big_, near_, fine_ = (worn_country(tex['globe'], pn, lat, lon, foot, 1 / k, 601 + k) for k in (2, 5, 12))
        relief = 1 + (big_ ** 1.4 * near_ ** 1.5 * fine_ ** 0.9 - 1) * land
        # (what the ground is made of changes at every size: pale basins, dark flows, dust drawn out by the wind)
        wq = np.stack([fbm3(pn, 9, 3, 371 + k) for k in range(3)], -1) - 0.5
        bas = fbm3(pn + 0.02 * wq, 15, 7, 381, 0.58); flow = ss(0.50, 0.62, fbm3(pn + 0.006 * wq, 30, 8, 391, 0.62))
        alb = alb * (1 + land * (1.3 * (bas - 0.5) - 0.26 * flow))[..., None].clip(0.35, 2.0)
    grain = 0.9 + 0.2 * fbm3(pn, 900, 3, 404)
    alb = alb * (1 + (grain[..., None] - 1) * land[..., None]) * relief[..., None].clip(*((0.22, 2.1) if deep else (0.5, 1.6)))

    # Clouds: the globe's cloud map for where the weather is, detail for its shape; shadows cast toward the sun's away side.
    cmap = sample(tex['clouds'], u, v)[..., 0]
    def cover(q):
        n = fbm3(q, 22, 6, 505)
        return ss(0.46, 0.68, n * 0.74 + cmap * 0.5 + 0.03)
    if deep:                                               # (how high the cloud stands: arms wound round two storms' eyes, broken into heaps, torn at the edges)
        a = np.stack([fbm3(pn, 8, 3, 520 + k) for k in range(3)], -1) - 0.5
        e = np.stack([fbm3(pn, 30, 4, 530 + k, 0.6) for k in range(3)], -1) - 0.5
        q1 = pn + 0.10 * a
        n = fbm3(q1 + 0.03 * e, 15, 5, 505, 0.54) + 0.16 * (cmap - 0.3)
        for fa, ra_, rr_, tn, wt in ((0.33, -0.12, 0.150, 1.15, 1.0), (0.64, 0.42, 0.100, -1.2, 0.8)):
            cc = norm(up0 + fwd_h * fa + right * ra_); e1 = norm(np.cross(cc, up0)); e2 = np.cross(cc, e1)
            q = norm(pn + 0.020 * a + 0.022 * e); dd = np.arccos(np.clip(dot(q, cc), -1, 1)); th_ = np.arctan2(dot(q, e2), dot(q, e1))
            arm = (0.5 + 0.5 * np.cos(2 * th_ + tn * 3.4 * np.log(dd / rr_ + 0.08))) ** 1.4
            n = n + wt * (np.exp(-(dd / (1.25 * rr_)) ** 4) * 0.85 * (0.40 + 0.46 * arm * (1 - 0.25 * dd / rr_) - n) + 0.12 * np.exp(-(dd / (0.20 * rr_)) ** 2) - 0.5 * np.exp(-(dd / (0.032 * rr_)) ** 2))
        q = pn + 0.0085 * e
        torn = fbm3(q, 58, 7, 571, 0.62)
        head = 0.34 * heaps(q, 150, 541) + 0.38 * heaps(q, 330, 551) + 0.28 * heaps(q, 720, 561)
        bank = n + 0.62 * (torn - 0.5) + 0.07 * (head - 0.5) - 0.575
        veil = 0.05 * ss(-0.12, 0.02, bank) * ss(0.35, 0.6, torn)
        bank = 1 - np.exp(-np.maximum(bank, 0) / 0.12)
        bank = bank * (0.62 + 0.38 * head * ss(0.05, 0.6, bank) + 0.30 * (torn - 0.35))
        field = ss(0.40, 0.52, n) * ss(0.45, 0.60, fbm3(pn, 28, 3, 581))      # (fair-weather heads in the clear air beside a bank)
        small = field * np.clip((heaps(q, 420, 591) * 0.55 + 0.7 * fbm3(q, 200, 4, 595, 0.6) - 0.73) / 0.25, 0, 1) * 0.3
        high = np.clip(np.maximum(np.maximum(bank, small), veil), 0, 1) * hit
        # (its light: each head bright toward the low sun and dark behind, the tall ones' shade over the low, and its shadow on the ground)
        slope = (from_sun(high, 0.0008) - from_sun(high, -0.0008)) * 0.9 + (from_sun(high, 0.0026) - from_sun(high, -0.0026)) * 0.6
        shade = np.zeros_like(high)
        for t in (0.0016, 0.0034, 0.0058, 0.0090):
            shade = np.maximum(shade, from_sun(high, t) - high - t * 55)
        clit = np.clip(0.80 - 1.9 * slope, 0.30, 1.7) * (1 - 0.6 * ss(0.0, 0.5, shade)) * (0.70 + 0.50 * ss(0.1, 0.9, high) + 0.5 * ss(0.66, 0.95, high))
        cl = ss(0.012, 0.28, high)
        csh = ss(0.03, 0.40, np.maximum(from_sun(high, 0.0035), 0.9 * from_sun(high, 0.0065)))
    else:
        cl, csh = cover(pn), cover(norm(pn + Lt * 0.006))
    # Ring shadow on the ground.
    den = np.abs(dot(L, RING_AXIS)) + 1e-4
    tr = -dot(pn, RING_AXIS) / np.where(np.abs(dot(L, RING_AXIS)) < 1e-4, 1e-4, dot(L, RING_AXIS))
    qr = pn + L * tr[..., None]
    rshadow = np.clip(ring_density(np.linalg.norm(qr, axis=-1)) * 1.3, 0, 0.9) * (tr > 0)
    _ = den
    light = lam * (1 - rshadow) * (1 - (0.70 if deep else 0.55) * csh)
    twi = np.exp(-((mu - 0.02) / 0.09) ** 2)               # the band along the terminator, lit through the most air
    sunc = 1.0 * (1 - twi[..., None]) + DUSK * twi[..., None]
    ground = alb * (light[..., None] * sunc * 1.25 + 0.003)
    # the sea's glint
    hv = norm(L - d)
    spec = np.clip(dot(pn, hv), 0, 1) ** 500 * 1.4 * sea * day * (1 - cl)
    ground = ground + spec[..., None] * sunc
    # cloud on top
    ccol = (np.clip(mu, 0, 1)[..., None] ** 0.7 * 1.05 * sunc + 0.002) * (1 - rshadow[..., None] * 0.8)
    if deep:
        ccol = ccol * clit[..., None]
        gl0 = dot(ground, np.array([0.3, 0.55, 0.15]))[..., None]
        ground = (gl0 + (ground - gl0) * 0.62) * (0.74 if tod == 'day' else 1)   # (seen through all that air: the land's colours muted)
    ground = ground * (1 - cl[..., None] * (0.96 if deep else 0.92)) + ccol * cl[..., None] * (0.96 if deep else 0.92)

    # Night: the colonies' lights (the atlas's lights for where; small towns and roads for the grain).
    hub = sample(tex['lights'], u, v)
    fine = fbm3(pn, 2200, 3, 606)
    town = ss(0.86 - 0.22 * hub, 0.95 - 0.18 * hub, fine) * (0.5 + 0.5 * hub)   # (dense streets in a town's heart, thinning out)
    far = ss(0.86, 0.93, fbm3(pn, 260, 3, 808)) * ss(0.7, 0.85, fine) * 0.5   # (a lone outpost now and then)
    if deep:                                               # (streets as strings of small round lights, thick in a town's heart, thin along the roads between)
        def dots(fr, seed, keep):
            q = pn * fr; c = np.floor(q); f = q - c; ci = c.astype(np.int64)
            r = [hash3(ci[..., 0], ci[..., 1], ci[..., 2], seed + k) for k in range(5)]
            e = sum((f[..., k] - 0.3 - 0.4 * r[k]) ** 2 for k in range(3))
            return np.exp(-e / 0.030) * (r[3] < keep) * (0.25 + 1.6 * r[4] ** 3)
        web = lambda fr, sd: 1 - np.abs(2 * fbm3(pn, fr, 3, sd) - 1)
        # (few towns and uneven: most of the ground dark, a heart here and there, thin roads out of it and nothing between them)
        lived = ss(0.50, 0.66, fbm3(pn, 19, 3, 877)); heart = ss(0.60, 0.80, fbm3(pn, 52, 4, 878, 0.6)) * lived * ss(0.05, 0.3, hub)
        roads = ss(0.955, 0.992, web(34, 831)) * (0.25 + lived) * ss(0.03, 0.15, hub) + ss(0.90, 0.98, web(170, 832)) * heart * 1.4
        dens = np.clip(0.85 * heart + 0.60 * roads, 0, 0.92)
        town = dots(480, 841, dens * 0.8) * 1.0 + dots(1050, 851, dens) * 0.65
        far = dots(300, 861, 0.0015) * 0.6
        hub = np.ones_like(hub)
    lights = (town * ss(0.03, 0.25, hub) + far) * land * (1 - ss(-0.12, 0.02, mu)) * (1 - cl * 0.7)
    # (each town a soft glow round its streets, as it shows from orbit)
    from PIL import ImageFilter
    lim = Image.fromarray((np.clip(lights, 0, 1) * 255).astype(np.uint8), 'L')
    glow = np.asarray(lim.filter(ImageFilter.GaussianBlur(max(2, W / 400))), dtype=np.float32) / 255
    ground = ground + LIGHTS[None, None, :] * (lights * (1.8 if deep else 0.8) + glow * (0.7 if deep else 2.2))[..., None]
    # (the Ring's light on the night side: a faint cool ambient)
    dim = cl * 0.3
    if deep:                                               # (its heaps and hollows still show, thin cloud thinner)
        dim = cl * (0.10 + 0.34 * high ** 0.8) * np.clip(clit, 0.35, 1.5) ** 1.3
        alb = alb * (1 - 0.7 * cl * ss(0.05, 0.5, high))[..., None]
    ground = ground + (alb * 0.5 + dim[..., None]) * np.array([0.006, 0.009, 0.016]) * (2.6 if deep else 1) * (1 - day)[..., None]

    # The air: thicker toward the limb; blue where lit, warm at the terminator.
    ra = 1.035
    c2 = dot(o, o) - ra * ra
    disc2 = b * b - c2
    tin = -b - np.sqrt(np.maximum(disc2, 0))
    path = np.where(hit, th - np.maximum(tin, 0), 0)
    tau = path / 0.035
    haze = 1 - np.exp(-tau * (0.15 if deep else 0.17))
    airlit = ss(-0.18, 0.25, mu)
    aircol = AIR * 0.55 * (1 - twi[..., None]) + DUSK * 0.6 * twi[..., None]
    out = ground * (1 - haze[..., None] * 0.85) + aircol * (haze * airlit)[..., None]

    # Space where the ray misses: the deep sky, the limb's glow, the Ring, Corvane.
    perp = np.sqrt(np.maximum(dot(o, o) - b * b, 0))
    alt = np.clip(perp - 1, 0, None)
    ahead = b < 0
    tang = norm(o + d * (-b)[..., None])
    mut = dot(tang, L)
    glow_l = ss(-0.35, 0.3, mut)
    fwd = np.clip(dot(d, L), 0, 1) ** 6                   # (toward the sun the air lights up brightest: dusk)
    gl = (np.exp(-alt / 0.004) * 0.9 + np.exp(-alt / 0.016) * 0.35 + np.exp(-alt / 0.05) * 0.08) * ahead
    if deep:
        gl = (np.exp(-alt / 0.004) * 0.62 + np.exp(-alt / 0.014) * 0.16 + np.exp(-alt / 0.05) * 0.02) * ahead
    gcol = AIR[None, None, :] * (glow_l * (1 - fwd * 0.6))[..., None] + DUSK[None, None, :] * (fwd * 1.6 * ss(-0.4, 0.05, mut))[..., None]
    t01 = (SY * 0.5 + 0.5)[..., None]
    space = SPACE_TOP * t01 + SPACE_LOW * (1 - t01)
    if deep:
        space = space * {'day': 0.45, 'dusk': 0.30, 'night': 0.15}[tod]
    space = space + gcol * gl[..., None]
    # Ring: where the ray meets the ring plane in front, not behind the planet; lit unless in the planet's shadow.
    dr = dot(d, RING_AXIS)
    tp = -dot(o, RING_AXIS) / np.where(np.abs(dr) < 1e-6, 1e-6, dr)
    q = o + d * tp[..., None]
    rr = np.linalg.norm(q, axis=-1)
    rd = ring_density(rr) * (tp > 0) * (~hit | (tp < th))
    bq = dot(q, L)
    shad = (bq < 0) & (dot(q, q) - bq * bq < 1)
    ringlit = np.where(shad, 0.03, 1.0) * (0.85 if not deep else {'day': 0.62, 'dusk': 0.26, 'night': 0.13}[tod])
    rgrain = 0.85 + 0.3 * vnoise3(rr * 900, rr * 3.1, rr * 0.7, 909)
    ringcol = RINGC * (ringlit * rgrain)[..., None]
    ra_ = (rd * 0.78)[..., None]
    out_hit = out
    out = np.where(hit[..., None], out_hit, space)
    out = out * (1 - ra_) + ringcol * ra_
    # Corvane: a small hot disc and its glare, where it's in view and not behind the planet.
    cosang = dot(d, L)
    ang = np.arccos(np.clip(cosang, -1, 1))
    tl = dot(o, L)
    sunhid = (dot(o, o) - tl * tl < 1) and (tl < 0)
    sunv = 0.0 if sunhid else 1.0
    glare = (np.exp(-ang / 0.006) * 6 + np.exp(-ang / 0.04) * 0.6 + np.exp(-ang / 0.18) * 0.12) * sunv
    if deep:                                               # (its light is the star's own, not a fog over half the sky: there is no air up here)
        glare = (np.exp(-ang / 0.006) * 6 + np.exp(-ang / 0.022) * 0.45 + np.exp(-ang / 0.10) * 0.035) * sunv
    out = out + np.array([1.0, 0.78, 0.55]) * glare[..., None]

    # Tone: a soft shoulder, then back to sRGB.
    out = 1 - np.exp(-out * ({'day': 0.27, 'dusk': 0.8, 'night': 1.15}[tod] if deep else 1.6))
    out = np.clip(out, 0, 1) ** (1 / 2.2)
    if deep:                                               # (deep blue in its shadows, and nothing pale)
        g = dot(out, np.array([0.3, 0.55, 0.15]))[..., None]
        out = np.clip(g + (out - g) * 1.18, 0, 1) ** 1.22 * np.array([1.06, 1.05, 1.10]) + np.array([0.006, 0.012, 0.030]) * (1 - g)
        out = np.clip(out, 0, 1)
    img = (out * 255 + 0.5).astype(np.uint8)
    return img, hit


def limb_circle(hit):
    """The limb as a circle through its top at three columns (fractions of the width), or None."""
    H, W = hit.shape
    pts = []
    for fx in (0.04, 0.5, 0.96):
        col = hit[:, int(fx * (W - 1))]
        if not col.any() or col.all():
            return None
        y = int(np.argmax(col))
        pts.append((fx * W, float(y)))
    (x1, y1), (x2, y2), (x3, y3) = pts
    a = np.array([[x2 - x1, y2 - y1], [x3 - x1, y3 - y1]], dtype=np.float64) * 2
    bb = np.array([x2 ** 2 - x1 ** 2 + y2 ** 2 - y1 ** 2, x3 ** 2 - x1 ** 2 + y3 ** 2 - y1 ** 2])
    try:
        cx, cy = np.linalg.solve(a, bb)
    except np.linalg.LinAlgError:
        return None
    r = float(np.hypot(x1 - cx, y1 - cy))
    return {'cx': round(cx / W, 5), 'cy': round(cy / W, 5), 'r': round(r / W, 5), 'top': round(y2 / H, 5)}


def atlas_lights():
    """The atlas's night lights (art/lore/ithaca-map.webp's alpha: 255 none, 254 down to 225 ever brighter, as
    mplAtlas reads it), spread a little so a town is a glow the speckle of streets can sit in."""
    from PIL import ImageFilter
    a = np.asarray(Image.open(os.path.join(ROOT, 'art/lore/ithaca-map.webp')).convert('RGBA'))[..., 3].astype(np.float32)
    lit = np.where((a < 255) & (a >= 200), np.clip((140 + (254 - a) * 4) / 255, 0, 1), 0)
    im = Image.fromarray((lit * 255).astype(np.uint8), 'L').resize((1024, 512), Image.BILINEAR).filter(ImageFilter.GaussianBlur(3))
    m = np.asarray(im, dtype=np.float32) / 255
    return np.clip(m / max(1e-3, m.max()) * 1.6, 0, 1)


def cloud_tile(size, seed=4711):
    """The near deck of cloud that drifts under the decks: tileable, white, its underside shaded, on transparent."""
    def per_noise(per, s):
        lat = np.array([[hash3(np.int64(i % per), np.int64(j % per), np.int64(0), s) for i in range(per + 1)] for j in range(per + 1)], dtype=np.float32)
        x = np.arange(size) / size * per
        xi = np.floor(x).astype(int)
        fx = x - xi
        fx = fx * fx * (3 - 2 * fx)
        X0, Y0 = np.meshgrid(xi, xi)
        FX, FY = np.meshgrid(fx, fx)
        a, b2, c2, d2 = lat[Y0, X0], lat[Y0, X0 + 1], lat[Y0 + 1, X0], lat[Y0 + 1, X0 + 1]
        return (a * (1 - FX) + b2 * FX) * (1 - FY) + (c2 * (1 - FX) + d2 * FX) * FY
    v = np.zeros((size, size), np.float32)
    amp, tot = 1.0, 0.0
    per = 5
    for o in range(6):
        v += amp * per_noise(per, seed + o * 13)
        tot += amp
        amp *= 0.5
        per *= 2
    v /= tot
    a = ss(0.5, 0.68, v)
    # lit from the upper left: lighter where the field rises toward the light
    sh = np.roll(np.roll(v, 3, axis=0), 3, axis=1)
    lightk = np.clip(0.82 + (v - sh) * 6, 0.62, 1.05)
    rgb = np.stack([lightk * 0.97, lightk * 0.98, lightk * 1.0], -1)
    img = np.concatenate([np.clip(rgb, 0, 1), a[..., None] * 0.92], -1)
    return (img * 255 + 0.5).astype(np.uint8)


def main():
    out = sys.argv[1]
    concept = (sys.argv[2] if len(sys.argv) > 2 else 'A').upper()
    W = int(sys.argv[3]) if len(sys.argv) > 3 else 2048
    deep = 'deep' in sys.argv[4:]
    only = [t for t in ('day', 'dusk', 'night') if t in sys.argv[4:]] or ['day', 'dusk', 'night']
    H = W * 5 // 8
    os.makedirs(out, exist_ok=True)
    tex = {
        'globe': load('art/globe/ithaca-4096.webp'),
        'clouds': load('art/globe/ithaca-clouds.webp', 'RGB'),
        'lights': atlas_lights(),
    }
    if deep:
        tex['soft'] = soft_land(tex['globe'])
    meta = None
    for tod in only:
        img, hit = render(concept, tod, W, H, tex, deep)
        Image.fromarray(img, 'RGB').save(os.path.join(out, f'orb-{tod}.webp'), quality=84, method=6)
        if tod == 'day':
            meta = limb_circle(hit)
        print(out, concept, tod, 'done', flush=True)
    Image.fromarray(cloud_tile(512 if W >= 1024 else 256), 'RGBA').save(os.path.join(out, 'orb-cloud.webp'), quality=80, method=6)
    info = {'concept': concept, 'w': W, 'h': H, 'limb': meta, 'cloud': 512 if W >= 1024 else 256}
    with open(os.path.join(out, 'orbital.json'), 'w') as fh:
        json.dump(info, fh)
    # the list the game loads (js/orbital.js, ensureOrbArt; in the one-file build, dist/orbital-art.js with the pictures in it)
    with open(os.path.join(out, 'orbital-art.js'), 'w') as fh:
        fh.write('// Orbital platforms\' backdrop (renderer/post/orbital_sky.py writes this file; ART_GUIDE.md, Batch 39): the layers and the limb.\n')
        fh.write('window.ORBITAL_ART = ' + json.dumps({**info, 'names': ['orb-day', 'orb-dusk', 'orb-night', 'orb-cloud']}) + ';\n')


if __name__ == '__main__':
    main()

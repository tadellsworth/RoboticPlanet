#!/usr/bin/env python3
"""Contingency's four callsign emblems (art/contingency/*.webp; ART_GUIDE.md, The callsign emblems), struck in numpy.

Each emblem is a stack of plates: a shape (a polygon, or shapes joined and cut), a thickness, a bevel and a material
(polished steel, dark steel, enamel over an engine-turned ground, or light). Every plate is lit by the same studio (a big
soft light upper left, as Corvane lights the globe; a strip at the right; a rim in the callsign's colour from below right),
throws a shadow on the plates under it, and the lights glow. Drawn at 1536 px and brought down to 512 and 128.

  python3 renderer/post/contingency_emblems.py            all four, into art/contingency/
  python3 renderer/post/contingency_emblems.py tyrian DIR one, into DIR (as .png too)
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi

S = int(os.environ.get('EMBLEM_PX', 1536))  # drawn at this many pixels a side (fewer for a quick look)
U = S * 0.485                 # one unit (the emblems are drawn from -1 to 1, y down)
OUT = [(512, ''), (128, '-s')]
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
X, Y = (xx + 0.5 - S / 2) / U, (yy + 0.5 - S / 2) / U


def lin(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
    return c ** 2.2


def blur(a, s):
    """Softened by s units (a wide one on a smaller copy: the same to the eye, far quicker)."""
    k = int(s * U / 5)
    if k < 2:
        return ndi.gaussian_filter(a, s * U, mode='constant', truncate=3)
    h, w = a.shape; n = lambda v: -(-v // k)
    q = np.asarray(Image.fromarray(a).resize((n(w), n(h)), Image.BOX))
    return np.asarray(Image.fromarray(ndi.gaussian_filter(q, s * U / k, mode='constant', truncate=3)).resize((w, h), Image.BICUBIC))


def window(m, pad):
    """The part of the picture a shape is in, with pad units round it (every plate is worked in its own window)."""
    r, c = np.flatnonzero(m.any(1)), np.flatnonzero(m.any(0)); p = int(pad * U) + 2
    if not len(r):
        return None
    return np.s_[max(0, r[0] - p):min(S, r[-1] + p + 1), max(0, c[0] - p):min(S, c[-1] + p + 1)]


# ---------------------------------------------------------------- shapes

def bez(d, n=40):
    """An SVG-like path ('M x y L x y C x y x y x y ...') as points."""
    t, i, pts, cmd = d.replace(',', ' ').split(), 0, [], 'M'
    while i < len(t):
        if t[i].isalpha():
            cmd = t[i]; i += 1
            if cmd in 'Zz':
                continue
        if cmd in 'ML':
            pts.append((float(t[i]), float(t[i + 1]))); i += 2
        elif cmd == 'C':
            p0 = np.array(pts[-1]); p1, p2, p3 = [np.array((float(t[i + k]), float(t[i + k + 1]))) for k in (0, 2, 4)]; i += 6
            for u in np.linspace(0, 1, n + 1)[1:]:
                pts.append(tuple((1 - u) ** 3 * p0 + 3 * (1 - u) ** 2 * u * p1 + 3 * (1 - u) * u * u * p2 + u ** 3 * p3))
    return pts


def mirror(pts):
    """A right half (from the top of the axis to its foot) made whole."""
    return pts + [(-x, y) for x, y in reversed(pts)]


def flip(pts):
    return [(-x, y) for x, y in pts]


def poly(*shapes):
    im = Image.new('L', (S, S), 0); d = ImageDraw.Draw(im)
    for p in shapes:
        d.polygon([(x * U + S / 2, y * U + S / 2) for x, y in p], fill=255)
    return np.asarray(im) > 127


def disc(cx, cy, r):
    return (X - cx) ** 2 + (Y - cy) ** 2 < r * r


def grow(m, by):
    """The shape bigger (by > 0) or smaller by that many units."""
    if by < 0:
        return ndi.distance_transform_edt(m) > -by * U
    return ndi.distance_transform_edt(~m) < by * U


def stroke(pts, w0, w1=None, closed=False):
    """A line through pts, w0 wide at its start and w1 at its end."""
    w1 = w0 if w1 is None else w1
    p = np.array(pts + ([pts[0]] if closed else []), np.float32)
    seg = np.hypot(*np.diff(p, axis=0).T); at = np.concatenate([[0], np.cumsum(seg)]) / max(1e-6, seg.sum())
    im = Image.new('L', (S, S), 0); d = ImageDraw.Draw(im)
    L, R = [], []
    for i in range(len(p)):
        a, b = p[max(0, i - 1)], p[min(len(p) - 1, i + 1)]
        t = (b - a) / max(1e-6, np.hypot(*(b - a))); n = np.array([-t[1], t[0]]); w = (w0 + (w1 - w0) * at[i]) / 2
        L.append(p[i] + n * w); R.append(p[i] - n * w)
    d.polygon([(x * U + S / 2, y * U + S / 2) for x, y in L + R[::-1]], fill=255)
    return np.asarray(im) > 127


# ---------------------------------------------------------------- light

LIGHT = np.array([-0.46, 0.60, 0.66]); LIGHT = LIGHT / np.linalg.norm(LIGHT)


def studio(nx, ny, nz, rim, rough=0.0, w=np.s_[:, :]):
    """What a polished surface facing (nx, ny up, nz) shows of the room round it, as rgb light."""
    rx, ry, rz = 2 * nz * nx + X[w] * 0.34, 2 * nz * ny - Y[w] * 0.40, 2 * nz * nz - 1
    l = np.sqrt(rx * rx + ry * ry + rz * rz) + 1e-6; rx, ry, rz = rx / l, ry / l, rz / l
    def box(d, a, b):
        d = np.array(d) / np.linalg.norm(d); c = rx * d[0] + ry * d[1] + rz * d[2]
        return np.clip((c - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((c - a) / (b - a), 0, 1))
    sky = 0.025 + 0.17 * np.clip(ry * 0.6 + 0.45, 0, 1)
    key = 1.95 * box((-0.62, 0.72, 0.42), 0.62 - rough, 0.96)
    key2 = 0.30 * box((-0.10, 0.50, 0.86), 0.84 - rough, 1.0)
    strip = 0.55 * box((0.92, 0.30, 0.30), 0.80 - rough, 0.97)
    low = 0.95 * box((0.62, -0.74, 0.22), 0.70 - rough, 0.98)
    w = (sky + key + key2 + strip)[..., None] * np.array([1.0, 1.0, 1.03], np.float32)
    return w + low[..., None] * (rim * 1.25 + 0.06)


def grain(seed, sx, sy, amp):
    r = np.random.default_rng(seed).normal(size=(S, S)).astype(np.float32)
    r = ndi.gaussian_filter(r, (sy * S / 1536, sx * S / 1536)); return r / r.std() * amp


BRUSH = grain(7, 26, 0.7, 0.020)
FINE = grain(8, 1.1, 1.1, 0.012)


class Emblem:
    def __init__(self, col, deep):
        self.c, self.deep = lin(col), lin(deep)
        self.rgb = np.zeros((S, S, 3), np.float32); self.a = np.zeros((S, S), bool); self.glow = np.zeros((S, S, 3), np.float32)

    def shade(self, m, t):
        """What a plate t thick throws on the plates under it: a soft shadow down and right, darker at its foot."""
        w = window(m, t * 3.2)
        if w is None:
            return
        f = m[w].astype(np.float32); k = t * U
        s = ndi.shift(blur(f, t * 0.55), (k * 0.85, k * 0.6), order=1, mode='constant')
        c = blur(f, t * 0.22)
        self.rgb[w] *= (1 - 0.66 * np.clip(s, 0, 1))[..., None] * (1 - 0.45 * np.clip(c, 0, 1))[..., None]

    def normals(self, m, t, b, round_=False, pillow=0.0):
        d = ndi.distance_transform_edt(m).astype(np.float32) / U
        q = np.clip(d / b, 0, 1)
        h = t * (np.sqrt(np.clip(1 - (1 - q) ** 2, 0, 1)) if round_ else q)
        if pillow:
            h = h + pillow * blur(m.astype(np.float32), 0.16)
        h = ndi.gaussian_filter(h, S / 960)
        gy, gx = np.gradient(h * U)
        return -gx, gy, np.ones_like(h)

    def put(self, w, m, rgb):
        self.rgb[w][m] = rgb[m]; self.a[w] |= m

    def metal(self, m, t=0.05, b=0.04, tint=0.10, dark=0.0, round_=False, pillow=0.0, normal=None, gain=1.0, cast=True, brush=1.0):
        """A plate of steel: tint, how much of the callsign's colour is in it; dark, how blackened."""
        if cast:
            self.shade(m, t)
        w = window(m, 0.03 + pillow * 8)
        if w is None:
            return
        m = m[w]
        nx, ny, nz = self.normals(m, t, b, round_, pillow)
        if normal is not None:
            nx, ny = nx + normal[0], ny + normal[1]
        nx, ny = nx + BRUSH[w] * brush * 0.5 + FINE[w], ny + BRUSH[w] * brush + FINE[w]
        l = np.sqrt(nx * nx + ny * ny + nz * nz); nx, ny, nz = nx / l, ny / l, nz / l
        base = np.array([0.90, 0.93, 0.98], np.float32) * (1 - tint) + (self.c * 1.15 + 0.03) * tint
        base = base * (1 - dark) + (np.array([0.075, 0.085, 0.11], np.float32) + self.c * 0.05) * dark
        ndl = np.clip(nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2], 0, 1)
        out = studio(nx, ny, nz, self.c, 0.05 + 0.1 * dark, w) * base * (0.82 + 0.18 * dark) + base * (0.05 + 0.13 * ndl[..., None])
        if dark:
            out += dark * 0.10 * studio(nx, ny, nz, self.c, 0.02, w)
        self.put(w, m, out * gain)

    def enamel(self, m, col, col2=None, along=None, turned=None, t=0.02, b=0.02, sink=True, gloss=1.0):
        """Glass enamel over an engine-turned ground: col to col2 along (0..1), turned a 0..1 pattern cut under it."""
        if not sink:
            self.shade(m, t)
        w = window(m, 0.06)
        if w is None:
            return
        m = m[w]; col = np.asarray(col, np.float32)
        c = np.broadcast_to(col, m.shape + (3,)) if along is None else col + (np.asarray(col2, np.float32) - col) * np.clip(along[w], 0, 1)[..., None]
        c = c * 1.0
        if turned is not None:
            c = c * (0.52 + 0.80 * turned[w][..., None])
        if sink:   # (let into the plate round it: its wall's shadow along the upper left)
            k = 0.030 * U
            sh = ndi.shift(ndi.gaussian_filter(1 - m.astype(np.float32), 0.014 * U), (k, k * 0.7), order=1, mode='nearest')
            c = c * (1 - 0.72 * np.clip(sh, 0, 1))[..., None]
        nx, ny, nz = self.normals(m, t, b, True, 0.05)
        l = np.sqrt(nx * nx + ny * ny + nz * nz); nx, ny, nz = nx / l, ny / l, nz / l
        ndl = np.clip(nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2], 0, 1)
        fres = 0.035 + 0.5 * (1 - nz) ** 3
        self.put(w, m, c * (0.42 + 0.80 * ndl[..., None]) + studio(nx, ny, nz, self.c, 0.0, w) * (fres * gloss)[..., None])

    def light(self, m, col=None, k=1.6, core=0.55, soft=0.004):
        """Etched light: a lit line or shape, white-hot at its middle, that glows over what's round it."""
        w = window(m, 0.03)
        if w is None:
            return
        col = self.c if col is None else np.asarray(col, np.float32); m = m[w]
        f = ndi.gaussian_filter(m.astype(np.float32), soft * U)
        d = np.clip(ndi.distance_transform_edt(m).astype(np.float32) / U / 0.016, 0, 1) * core
        e = (col * (1 - d[..., None]) + (col * 0.35 + 0.65) * d[..., None]) * (f * k)[..., None]
        self.rgb[w] = self.rgb[w] * (1 - f)[..., None] + e; self.a[w] |= m; self.glow[w] += e

    def done(self):
        g = self.glow
        b1 = np.stack([blur(g[..., i], 0.018) for i in range(3)], -1); b2 = np.stack([blur(g[..., i], 0.065) for i in range(3)], -1)
        c = self.rgb + b1 * 0.55 + b2 * 0.65
        c = c * 1.12; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14)   # (a filmic curve)
        c = np.clip(c, 0, 1) ** (1 / 2.2)
        im = Image.fromarray((np.dstack([c, self.a.astype(np.float32)]) * 255 + 0.5).astype(np.uint8), 'RGBA')
        return im


def small(im, n):
    """Brought down to n px, colour weighted by its alpha, and sharpened a touch."""
    a = np.asarray(im).astype(np.float32) / 255; a[..., :3] *= a[..., 3:]
    ch = [np.asarray(Image.fromarray(a[..., i]).resize((n, n), Image.LANCZOS)) for i in range(4)]
    al = np.clip(ch[3], 0, 1); rgb = np.stack(ch[:3], -1) / np.maximum(al, 1e-3)[..., None]
    o = Image.fromarray((np.dstack([np.clip(rgb, 0, 1), al]) * 255 + 0.5).astype(np.uint8), 'RGBA')
    s = o.convert('RGB').filter(ImageFilter.UnsharpMask(0.8, 55 if n > 200 else 80, 0)); s.putalpha(o.getchannel('A'))
    return s


# ---------------------------------------------------------------- the engine-turned grounds

def rays(cx, cy, n, sharp=0.5):
    a = np.arctan2(Y - cy, X - cx); return 0.5 + 0.5 * np.sign(np.sin(a * n)) * np.abs(np.sin(a * n)) ** sharp


def rings(cx, cy, w, wob=0.0, lobes=0):
    r = np.hypot(X - cx, Y - cy) + (wob * np.sin(np.arctan2(Y - cy, X - cx) * lobes) if lobes else 0)
    return 0.5 + 0.5 * np.sin(r / w * 2 * np.pi)


# ---------------------------------------------------------------- the four

def cobalt():
    """A federation of coastal cities that wrote the Accord's road standards: a route shield, the arterial road running in
    from the tide to the towers."""
    E = Emblem('#38d4ff', '#06283f')
    out = poly(mirror(bez('M 0 -0.90 C 0.16 -0.80 0.40 -0.78 0.62 -0.97 C 0.67 -0.90 0.74 -0.84 0.83 -0.80 C 0.74 -0.54 0.92 -0.32 0.92 0.00 C 0.92 0.48 0.42 0.74 0 0.99')))
    E.metal(out, 0.085, 0.045, tint=0.10, dark=0.0, pillow=0.02)
    E.metal(grow(out, -0.075), 0.03, 0.02, dark=1.0, cast=False)
    rim = grow(out, -0.100); E.metal(rim, 0.03, 0.012, tint=0.45, gain=1.1)
    f = grow(out, -0.118); hz = -0.13
    E.enamel(f, E.deep * 0.9, E.c * 0.42, along=1 - np.abs(Y - hz) / 0.72, turned=rays(0, hz, 64, 0.4))
    # the sun of the coast coming up behind the towers: a half ring of light
    r = np.hypot(X, Y - hz)
    E.light(f & (r < 0.440) & (r > 0.424) & (Y < hz), k=1.1, core=0.2)
    # the towers
    def tower(x0, x1, top, cut):
        return [(x0, hz + 0.05), (x0, top + (cut if cut > 0 else 0)), (x1, top + (-cut if cut < 0 else 0)), (x1, hz + 0.05)]
    for a in (tower(-0.355, -0.255, -0.30, 0.05), tower(0.255, 0.355, -0.30, -0.05)):
        E.metal(poly(a) & f, 0.03, 0.03, tint=0.30, gain=0.75)
    for a in (tower(-0.235, -0.120, -0.47, 0.06), tower(0.120, 0.235, -0.47, -0.06)):
        E.metal(poly(a) & f, 0.035, 0.035, tint=0.18, gain=0.9)
    E.metal(poly([(-0.088, hz + 0.05), (-0.088, -0.60), (-0.02, -0.70), (0, -0.80), (0.02, -0.70), (0.088, -0.60), (0.088, hz + 0.05)]) & f, 0.045, 0.045, tint=0.06)
    # the tide: swells stacked toward the shore, each a raised plate with a lit crest
    for k, (y0, n, amp) in enumerate([(-0.105, 0.150, 0.045), (0.075, 0.205, 0.066), (0.295, 0.275, 0.090), (0.560, 0.360, 0.115)]):
        ax = np.abs(X) + 0.31 * n * k; u = (ax / n) % 1.0; fall = 0.20
        up = np.clip(u / (1 - fall), 0, 1); dn = np.clip((u - 1 + fall) / fall, 0, 1)
        rise = up ** 1.9 * (1 - dn * dn * (3 - 2 * dn))                       # (a slow swell, then the crest falls away toward the road)
        crest = y0 + amp * (0.5 - rise) + X * X * 0.10
        m = f & (Y > crest)
        q = (Y - crest)
        E.enamel(m, E.c * (0.60 - 0.05 * k), E.deep * 1.1, along=q / (0.10 + 0.05 * k), turned=0.5 + 0.5 * np.sin(q / (0.017 + 0.004 * k) * 2 * np.pi), t=0.03, b=0.02, sink=False, gloss=1.4)
        E.metal(m & (q < 0.019 + 0.005 * k), 0.02, 0.014, tint=0.12, cast=False, gain=1.15)
    # the road
    def road(w0, w1, top=hz - 0.004):
        R = bez(f'M {w0} {top} C {w0 * 1.5} 0.12 {w1 * 0.55} 0.52 {w1} 1.02'); return poly(R + flip(R)[::-1])
    kerb = road(0.040, 0.42) & f; E.metal(kerb, 0.05, 0.030, tint=0.06)
    bed = road(0.024, 0.335) & f; E.metal(bed, 0.01, 0.010, dark=1.0, cast=False, gain=1.5)
    ys = [-0.10, -0.045, 0.02, 0.105, 0.215, 0.355, 0.54, 0.79]
    for i in range(len(ys) - 1):
        a, b = ys[i], ys[i] + (ys[i + 1] - ys[i]) * 0.58; w = lambda y: 0.006 + 0.030 * ((y - hz) / 1.0) ** 1.15
        E.light(poly([(-w(a), a), (w(a), a), (w(b), b), (-w(b), b)]) & f, k=1.7)
    return E


def gear(cx, cy, r0, r1, n, half, a0, a1):
    """Teeth round (cx, cy) between angles a0 and a1 (degrees, 0 right, 90 down)."""
    ps = []
    for k in range(n):
        a = np.radians(a0 + (a1 - a0) * k / (n - 1)); w0, w1 = np.radians(half), np.radians(half * 0.68)
        p = lambda ang, r: (cx + r * np.cos(ang), cy + r * np.sin(ang))
        ps.append([p(a - w0, r0), p(a - w1, r1), p(a + w1, r1), p(a + w0, r0)])
    return ps


def vermilion():
    """A mountain republic of mining houses: the peak, its foundry alight inside, the melt run out to the wheel."""
    E = Emblem('#ff5a6e', '#3a0a12')
    hot, amber = np.array([1.0, 0.33, 0.10]), np.array([1.0, 0.62, 0.22])
    cy = 0.17
    wheel = disc(0, cy, 0.735) | poly(*gear(0, cy, 0.70, 0.835, 11, 7.4, -14, 194))
    peak = [(-0.93, 0.30), (-0.60, -0.20), (-0.50, -0.30), (-0.36, -0.20), (0, -0.98), (0.30, -0.36), (0.42, -0.46), (0.62, -0.20), (0.93, 0.30)]
    E.metal(wheel, 0.075, 0.040, tint=0.12, pillow=0.02)
    E.metal(disc(0, cy, 0.655), 0.03, 0.02, dark=1.0, cast=False)
    E.metal(disc(0, cy, 0.628), 0.03, 0.012, tint=0.45)
    f = disc(0, cy, 0.608)
    E.enamel(f, E.c * 0.50, E.deep * 0.8, along=np.hypot(X, Y - 0.30) / 0.62, turned=rays(0, 0.30, 56, 0.4))
    # the melt: one fall from the furnace into the pool at the wheel's foot, between stacked ingots
    top = 0.575 + 0.012 * np.cos(X * 26)
    pool = f & (Y > top); q = np.clip((Y - top) / 0.20, 0, 1)
    E.metal(f & (Y > top - 0.030), 0.03, 0.02, tint=0.2)
    s = ndi.gaussian_filter(pool.astype(np.float32), 0.003 * U)[..., None]
    lava = hot * np.array([0.95, 0.62, 0.55]) * (1.05 - 0.90 * q)[..., None] + amber * (np.exp(-((Y - top) / 0.014) ** 2) * 1.0 + np.exp(-(X / 0.12) ** 2 - (q / 0.5) ** 2) * 0.8)[..., None]
    lava = lava * (0.80 + 0.20 * np.sin((Y - top) / 0.030 * 2 * np.pi + np.cos(X * 9) * 1.2))[..., None]
    E.rgb = E.rgb * (1 - s) + lava * s; E.glow += lava * s * 0.22
    for sx in (-1, 1):
        for x, y in ((0.235, 0.440), (0.405, 0.440), (0.320, 0.345)):
            E.metal(poly([(sx * (x - 0.056), y), (sx * (x + 0.056), y), (sx * (x + 0.080), y + 0.085), (sx * (x - 0.080), y + 0.085)]) & f, 0.040, 0.026, tint=0.14, gain=1.0 if sx < 0 else 0.8)
    fall = stroke([(0, 0.22), (0, 0.60)], 0.085, 0.120)
    E.light(fall & f, hot * 0.95 + amber * 0.12, k=1.15, core=0.55, soft=0.006)
    # the mountain: a steel edge, then its planes, each facing its own way
    P = poly(peak); E.metal(P, 0.085, 0.030, tint=0.08)
    In = grow(P, -0.028)
    foot = 0.30
    planes = [  # (points, facing x, facing y up, how bright)
        ([(-0.93, 0.30), (-0.50, -0.30), (-0.47, 0.02), (-0.56, 0.30)], -0.30, 0.16, 0.86),
        ([(-0.50, -0.30), (-0.36, -0.20), (-0.28, 0.30), (-0.56, 0.30), (-0.47, 0.02)], 0.26, -0.10, 0.60),
        ([(0.93, 0.30), (0.42, -0.46), (0.46, -0.06), (0.62, 0.30)], 0.34, -0.14, 0.50),
        ([(0.42, -0.46), (0.30, -0.36), (0.26, 0.30), (0.62, 0.30), (0.46, -0.06)], -0.22, 0.20, 0.78),
        ([(0, -0.98), (-0.36, -0.20), (-0.44, 0.30), (-0.16, 0.30), (-0.10, -0.40)], -0.34, 0.18, 0.92),
        ([(0, -0.98), (-0.10, -0.40), (-0.16, 0.30), (0, 0.30), (0.02, -0.30)], -0.10, 0.34, 1.02),
        ([(0, -0.98), (0.02, -0.30), (0, 0.30), (0.20, 0.30), (0.14, -0.34)], 0.22, -0.02, 0.62),
        ([(0, -0.98), (0.14, -0.34), (0.20, 0.30), (0.44, 0.30), (0.30, -0.36)], 0.40, -0.16, 0.44)]
    for pts, nx, ny, g in planes:
        E.metal(poly(pts) & In, 0.016, 0.012, tint=0.94, dark=0.40, normal=(nx, ny), gain=g * 1.12, cast=False, brush=0.8)
    # snow on the summit: bare steel, cut to a ragged hem
    cap = [(0, -0.98), (-0.175, -0.60), (-0.115, -0.665), (-0.07, -0.53), (-0.02, -0.635), (0.03, -0.50), (0.075, -0.625), (0.125, -0.555), (0.165, -0.64)]
    E.metal(poly(cap) & In & (X < 0.012), 0.02, 0.014, tint=0.02, normal=(-0.22, 0.26), gain=1.25)
    E.metal(poly(cap) & In & (X >= 0.012), 0.02, 0.014, tint=0.10, normal=(0.24, 0.02), gain=0.85, cast=False)
    # the furnace mouth
    def arch(w, top, bot):
        R = bez(f'M 0 {top} C {w * 0.62} {top + 0.10} {w} {top + 0.20} {w} {top + 0.34} L {w} {bot}'); return poly(R + flip(R)[::-1])
    E.metal(arch(0.185, -0.325, foot), 0.045, 0.034, tint=0.08)
    mouth = arch(0.128, -0.245, foot); E.metal(mouth, 0.01, 0.01, dark=1.0, cast=False)
    q = np.clip((foot + 0.04 - Y) / 0.52, 0, 1)[..., None]
    fire = (np.array([1.0, 0.70, 0.30]) * (1 - q) ** 2.4 * 1.5 + hot * (1 - q) * 1.05 + np.array([0.75, 0.05, 0.03]) * 0.55) * np.clip(1.05 - np.abs(X) / 0.15, 0.25, 1)[..., None]
    inner = grow(mouth, -0.012); s = ndi.gaussian_filter(inner.astype(np.float32), 0.006 * U)[..., None]
    E.rgb = E.rgb * (1 - s) + fire * s; E.glow += fire * s * 0.38
    E.metal(poly([(-0.215, foot - 0.005), (0.215, foot - 0.005), (0.185, foot + 0.050), (-0.185, foot + 0.050)]), 0.03, 0.02, tint=0.08)
    return E


def viridian():
    """An agricultural union: the grown field, an ear of grain risen from its furrows, two leaves round it."""
    E = Emblem('#5be06c', '#08301a')
    cy = 0.06; D = disc(0, cy, 0.70)
    E.metal(D, 0.070, 0.040, tint=0.12, pillow=0.02)
    E.metal(disc(0, cy, 0.635), 0.03, 0.02, dark=1.0, cast=False)
    E.metal(disc(0, cy, 0.612), 0.03, 0.012, tint=0.45)
    f = disc(0, cy, 0.592); hz = 0.05
    E.enamel(f, E.c * 0.52, E.deep * 0.8, along=np.hypot(X, Y - hz) / 0.58, turned=rays(0, hz, 60, 0.4))
    r = np.hypot(X, Y - hz); E.light(f & (r < 0.372) & (r > 0.356) & (Y < hz), k=1.05, core=0.2)
    # the furrows: ridges fanning from the horizon to the plough
    ground = f & (Y > hz)
    E.metal(ground, 0.02, 0.012, dark=0.9, tint=0.2, gain=1.2)
    edge = np.array([0.03, 0.115, 0.215, 0.335, 0.49, 0.72, 1.10])
    for k in range(-6, 6):
        a, b = (edge[k], edge[k + 1]) if k >= 0 else (-edge[-k - 1], -edge[-k] if -k < 7 else -1.4)
        if k < 0:
            a, b = -edge[-k], -edge[-k - 1]
        m = abs(a + b) / 2; g = 0.16 * (b - a)
        ridge = poly([(a * 0.10 + (0.002 if a > 0 else -0.002), hz), (b * 0.10, hz), (b - g, 0.70), (a + g, 0.70)]) & ground
        E.metal(ridge, 0.040, 0.050, tint=0.62, gain=0.92 - 0.10 * m, cast=False, normal=(0.0, 0.10))
    E.metal(f & (np.abs(Y - hz) < 0.010), 0.012, 0.008, tint=0.1)
    # the leaves, round the field from its foot
    leaf = bez('M 0.00 1.00 C 0.34 0.97 0.72 0.82 0.90 0.46 C 1.05 0.14 0.98 -0.30 0.74 -0.70 C 0.72 -0.40 0.66 -0.20 0.60 0.02 C 0.52 0.36 0.30 0.62 0.00 1.00')
    vein = bez('M 0.03 0.965 C 0.36 0.80 0.66 0.56 0.745 0.20 C 0.80 -0.06 0.80 -0.34 0.745 -0.62')
    for s in (1, -1):
        L = [(x * s, y) for x, y in leaf]; V = [(x * s, y) for x, y in vein]
        m = poly(L); E.metal(m, 0.080, 0.030, tint=0.10)
        In = grow(m, -0.024)
        # each half of the blade turned its own way off the vein
        outer = poly([(x * s, y) for x, y in bez('M 0.00 1.00 C 0.34 0.97 0.72 0.82 0.90 0.46 C 1.05 0.14 0.98 -0.30 0.74 -0.70')] + V[::-1]) & In
        inner = In & ~outer
        E.metal(outer, 0.03, 0.05, tint=0.66, normal=(0.20 * s, 0.02), gain=0.95 if s < 0 else 0.70, cast=False, brush=1.6)
        E.metal(inner, 0.03, 0.05, tint=0.72, normal=(-0.22 * s, 0.12), gain=0.72 if s < 0 else 0.98, cast=False, brush=1.6)
        for i in range(24, 78, 7):   # the side veins
            p, q = np.array(V[min(i, len(V) - 1)]), np.array(V[min(i + 3, len(V) - 1)]); t = (q - p) / np.hypot(*(q - p))
            for o in (1, -1):
                n = np.array([-t[1], t[0]]) * o; e = p + t * 0.150 + n * 0.150
                c = p + t * 0.095 + n * 0.055
                E.metal(stroke([tuple(p), tuple(c), tuple(e)], 0.013, 0.004) & In, 0.010, 0.006, tint=0.30, cast=False, gain=1.1)
        E.metal(stroke(V, 0.036, 0.008) & m, 0.022, 0.018, tint=0.04, gain=1.15)
    # the ear: a stalk and its kernels, up through the rim
    E.metal(stroke([(0, 0.60), (0, -0.60)], 0.040, 0.022), 0.040, 0.020, tint=0.06)
    def kernel(x, y, a, l, w):
        c, s_ = np.cos(np.radians(a)), np.sin(np.radians(a)); R = bez(f'M 0 {-l} C {w * 0.9} {-l * 0.55} {w * 1.12} {-l * 0.18} {w * 0.22} 0'); p = R + flip(R)[::-1]
        return poly([(x + px * c - py * s_, y + px * s_ + py * c) for px, py in p])
    for k in range(5):
        y = 0.300 - k * 0.185; l, w = 0.330 - 0.016 * k, 0.086 - 0.004 * k
        for s in (-1, 1):
            m = kernel(0.018 * s, y, 33 * s, l, w)
            E.metal(m, 0.060, 0.060, tint=0.10, gain=1.08 if s < 0 else 0.92)
            E.light(stroke([(0.018 * s + 0.055 * s, y - 0.085), (0.018 * s + 0.128 * s, y - 0.200)], 0.010, 0.006), k=0.9, core=0.3)
    E.metal(kernel(0, -0.590, 0, 0.385, 0.082), 0.060, 0.060, tint=0.08, gain=1.1)
    # the plough's foot where the leaves meet
    E.metal(poly([(0, 0.62), (0.105, 0.80), (0, 1.0), (-0.105, 0.80)]), 0.06, 0.06, tint=0.10)
    E.light(poly([(0, 0.745), (0.030, 0.80), (0, 0.855), (-0.030, 0.80)]), k=1.5)
    return E


def tyrian():
    """A merchant league of orbital stations: the Ring as the beam of a balance, a pan at each end of the ledger."""
    E = Emblem('#b36bff', '#1d0a3a')
    cy, rc = 0.02, 0.76
    E.metal(disc(0, cy, rc), 0.070, 0.040, tint=0.12, pillow=0.02)
    E.metal(disc(0, cy, rc - 0.066), 0.03, 0.02, dark=1.0, cast=False)
    E.metal(disc(0, cy, rc - 0.090), 0.03, 0.012, tint=0.45)
    f = disc(0, cy, rc - 0.110)
    E.enamel(f, E.c * 0.34, E.deep * 0.75, along=np.hypot(X, Y + 0.16) / 0.72, turned=rings(0, -0.16, 0.026, 0.012, 24))
    # the stations' orbit marks
    for a in range(0, 360, 15):
        c, s_ = np.cos(np.radians(a)), np.sin(np.radians(a)); l = 0.045 if a % 45 else 0.075
        E.light(stroke([(c * 0.635, cy + s_ * 0.635), (c * (0.635 - l), cy + s_ * (0.635 - l))], 0.009), k=0.7, core=0.1)
    py, pr = -0.20, 0.350
    ry = 0.235                       # how open the Ring is
    e = np.hypot(X, (Y - py) / ry)   # (the Ring's own radius at each point)
    ring = lambda a, b: (e > a) & (e < b)
    band = ring(0.560, 0.985); g = 0.66 + 0.50 * np.clip((Y - py) / 0.10 + 0.5, 0, 1)[..., None]
    E.metal(band, 0.030, 0.014, tint=0.10)
    for a, b, tn in ((0.585, 0.665, 0.50), (0.685, 0.790, 0.22), (0.812, 0.962, 0.40)):
        E.metal(ring(a, b), 0.010, 0.010, tint=tn, gain=0.72 + 0.4 * (tn < 0.3), cast=False, brush=0.4)
    E.metal(ring(0.796, 0.806), 0.004, 0.004, dark=1.0, cast=False)
    E.rgb = np.where(band[..., None], E.rgb * g, E.rgb); kept = E.rgb.copy()
    # the planet
    P = disc(0, py, pr); E.metal(P, 0.05, 0.022, tint=0.10)
    p = disc(0, py, pr - 0.022); z = np.sqrt(np.clip(1 - (X * X + (Y - py) ** 2) / pr ** 2, 0, 1)); nl = np.clip((X * LIGHT[0] - (Y - py) * LIGHT[1]) / pr + z * LIGHT[2], 0, 1)
    lat = 0.5 + 0.5 * np.sin((Y - py + 0.10 * z) / 0.030 * 2 * np.pi)
    body = (E.c * 0.85 + 0.03) * (0.05 + 1.25 * nl ** 1.35)[..., None] * (0.72 + 0.4 * lat)[..., None] + (nl ** 26)[..., None] * 0.9 + (E.c * 0.9) * ((1 - z) ** 3 * np.clip((X + Y - py) / pr, 0, 1))[..., None]
    E.put(np.s_[:, :], p, body.astype(np.float32))
    # the balance's post, from its finial to its foot
    post = mirror(bez('M 0 -1.00 L 0.050 -0.86 L 0.026 -0.76 L 0.030 0.60 L 0.070 0.70 L 0.034 0.76 L 0 1.00'))
    # the near side of the Ring, across the planet
    near = band & (Y >= py)
    E.shade(near & (np.abs(X) < 0.5), 0.055)
    E.rgb[near] = kept[near]
    # the pans
    for s in (-1, 1):
        hx, hy, pw, pyy = 0.500 * s, py + ry * np.sqrt(0.77 ** 2 - 0.5 ** 2) + 0.005, 0.205, 0.420
        for o in (-1, 0, 1):
            E.metal(stroke([(hx, hy), (hx + o * pw * 0.94, pyy)], 0.014), 0.018, 0.007, tint=0.05, gain=1.1)
        bowl = poly(bez(f'M {hx - pw} {pyy} C {hx - pw * 0.86} {pyy + 0.150} {hx - pw * 0.40} {pyy + 0.180} {hx} {pyy + 0.180} C {hx + pw * 0.40} {pyy + 0.180} {hx + pw * 0.86} {pyy + 0.150} {hx + pw} {pyy}'))
        E.metal(bowl, 0.070, 0.070, tint=0.12, round_=True)
        E.metal(poly([(hx - pw * 1.08, pyy - 0.016), (hx + pw * 1.08, pyy - 0.016), (hx + pw * 1.08, pyy + 0.018), (hx - pw * 1.08, pyy + 0.018)]), 0.020, 0.014, tint=0.03, gain=1.15)
        E.light(poly([(hx, pyy + 0.062), (hx + 0.030, pyy + 0.098), (hx, pyy + 0.134), (hx - 0.030, pyy + 0.098)]), k=1.4)
        E.metal(disc(hx, hy, 0.034), 0.03, 0.03, tint=0.04, round_=True)
    E.metal(poly(post), 0.075, 0.034, tint=0.06)
    E.metal(disc(0, py + ry * 0.77, 0.082), 0.050, 0.030, tint=0.06)
    E.light(disc(0, py + ry * 0.77, 0.036), k=1.7)
    E.light(stroke([(0, 0.10), (0, 0.58)], 0.012), k=1.2, core=0.3)
    return E


ALL = {'cobalt': cobalt, 'vermilion': vermilion, 'viridian': viridian, 'tyrian': tyrian}
if __name__ == '__main__':
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
    names = [a for a in sys.argv[1:] if a in ALL] or list(ALL); rest = [a for a in sys.argv[1:] if a not in ALL]
    to = rest[0] if rest else os.path.join(root, 'art', 'contingency')
    os.makedirs(to, exist_ok=True)
    for k in names:
        im = ALL[k]().done()
        for n, tag in OUT:
            o = small(im, n)
            if rest:
                o.save(os.path.join(to, k + tag + '.png'))
            o.save(os.path.join(to, k + tag + '.webp'), quality=88, method=6, alpha_quality=95)
            print(k + tag, os.path.getsize(os.path.join(to, k + tag + '.webp')))

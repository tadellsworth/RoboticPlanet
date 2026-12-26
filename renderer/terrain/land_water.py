"""The water of the natural ground (js/land-water.js), every biome's own, and the light of its ground at night: <out>/<biome>/

  land-water       seamless, WATER[b]['per'] tiles a side: the face of the water alone, evenly worked, with nothing in it large
                   enough to be seen coming round again. Its depth, its shallows and its calm and ruffled reaches are laid on by
                   js/land-water.js from the lake itself, so no two places are alike.
                   volcanic: the lava, 16 tiles a side: dark crust in plates of every size, split by thin bright seams.
  land-float       1024 x 512, 8 x 4 cells of 128 px, alpha: what floats on it, scattered by js/land-water.js:
                   ice floes (polar), duckweed and lily pads (swamp, jungle), fallen leaves (autumn).
  land-glow        256 seamless over 16 x 16 tiles (the night glow map's own 16 px a tile): where the ground gives light at
                   night, taken from the new ground's own pictures, so the light lies on its threads and cracks (alien, volcanic, hollow).
  land-water-glow  the same for the water (alien, hollow); the lava's (volcanic) is 512.
  land-lava-life   768 over the lava's 16 tiles (volcanic): the cracks that open and close in its crust, a third of them in each colour.
  land-ice         1536 over 16 tiles (polar): the river of The Hard Crossing when it is frozen.
  land-frost       1024 over 16 tiles, on black (polar, lunar, autumn): the rime of early morning, laid on with 'screen'.

Lit from the top left like every ground picture. Run from renderer/:
  PYTHONPATH=terrain python3 terrain/land_water.py <out> [biomes] [water ice float glow water-glow lava-life frost]
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw
from tex import *
from terrain_biomes import over, leaf_patch, ds_rgba
from terrain_seafloor import ripple_field
from terrain_alien import jworley, advect, contour_lines, sample_wrap
from land_look import put

C = hexrgb
HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, '../../art/biomes')

# per: tiles a side; px: pixels; col: the water's own colour at middling depth, its dark and its lit side; chop: how rough its face is
WATER = {
    'desert': dict(per=8, px=1024, seed=31000, col=('#1f6a7b', '#2c8194', '#7abcc4'), chop=1.0),
    'jungle': dict(per=8, px=1024, seed=31100, col=('#356866', '#457e7b', '#8fb9af'), chop=0.75),
    'autumn': dict(per=8, px=1024, seed=31200, col=('#2d586d', '#3d7088', '#88afbd'), chop=0.8),
    'savanna': dict(per=8, px=1024, seed=31300, col=('#2a4247', '#3a585d', '#a3babb'), chop=0.9),
    'tropical': dict(per=8, px=1024, seed=31400, col=('#178a9f', '#22a3b4', '#93e2de'), chop=0.9),
    'springs': dict(per=8, px=1024, seed=31500, col=('#239692', '#35ada6', '#a4e6d6'), chop=0.45),
    'swamp': dict(per=8, px=1024, seed=31600, col=('#2e3533', '#3f4743', '#8b9994'), chop=0.6),
    'polar': dict(per=8, px=1024, seed=31700, col=('#16344e', '#1f4664', '#6f9ab8'), chop=0.85),
    'hollow': dict(per=8, px=1024, seed=31800, col=('#121423', '#1c1f36', '#4c4c74'), chop=0.5),
}


def even(f, s):
    """A field with its strength evened out over s px, so no patch of it stands out."""
    f = f - blur_wrap(f, s * 1.5)
    return f / (np.sqrt(blur_wrap(f * f, s)) + 1e-6)


def chop(n, per, seed):
    """The face of open water in a light wind from the west: short crests that fork and die, in three sizes. z-scored."""
    w = lambda k, L, ang, spread, wide: (lambda p: np.cos(p[0] + 0.45 * np.sin(p[0])) * np.clip(p[1], 0, 1.7))(ripple_field(n, seed + k, per / L, np.pi / 2 + ang, spread, wide * per))
    H = 1.00 * w(1, 0.30, -0.10, 0.62, 0.85) + 0.80 * w(2, 0.17, 0.20, 0.72, 1.6) + 0.45 * w(3, 0.095, -0.30, 0.9, 2.6)
    return zscore(blur_wrap(even(H, n / per * 0.7), 0.7))


def face(H, k, col):
    """Colour from the shape of the water: its far slopes mirror the dark of the deep, those toward the light the sky."""
    N = normals_from_height(H * k); d, m, l = (C(c) for c in col)
    s = np.clip((N * light_dir(250, 40)).sum(-1) / light_dir(250, 40)[2] - 1, -1, 1)
    s = s / (np.abs(s).mean() * 2.2)
    c = mix(m, d, np.clip(-s, 0, 1) * 0.75)
    return over(c, l, np.clip(s, 0, 1.6) ** 1.7 * 0.17)


def water(b):
    if b == 'volcanic': return lava()[0]
    if b == 'lunar': return cryo()
    if b == 'alien': return bloom()[0]
    D = WATER[b]; n, per, s = D['px'], D['per'], D['seed']
    H = chop(n, per, s)
    col = face(H, 2.2 * D['chop'], D['col'])
    # a few crests that catch the sky, all of a size, spread evenly
    glint = smoothstep(2.0, 3.0, H + 0.35 * even(fbm(n, s + 20, 20, 90, beta=1.0), 60))
    col = over(col, C(D['col'][2]), glint * 0.34 * D['chop'])
    # the water itself: hardly any difference, and none of it larger than half a tile
    tone = even(fbm(n, s + 30, per * 1.6, per * 9, beta=1.2), n / per * 0.8)
    col = col * (1 + 0.030 * np.clip(tone, -2, 2))[..., None]
    if b == 'swamp':    # a skin of dust, spores and rotting bits on still water
        bits = smoothstep(1.5, 2.3, even(fbm(n, s + 40, 40, 200, beta=0.6), 50)) * smoothstep(-0.4, 1.2, fbm(n, s + 41, per * 1.2, per * 6, beta=1.3))
        col = over(col, C('#7c7a4a'), bits * 0.30)
    if b == 'hollow':
        smear = smoothstep(0.8, 2.2, even(warped(fbm(n, s + 42, per * 1.4, per * 8, beta=1.3, aniso=(1.0, 3.5), angle=0.3), s + 43, 40), n / per))
        col = over(col, C('#35325a'), smear * 0.20)
    if b == 'savanna':  # silt in the water, drawn out by the wind
        silt = even(warped(fbm(n, s + 44, per * 1.4, per * 8, beta=1.4, aniso=(1.0, 3.0)), s + 45, 26), n / per)
        col = over(col, C('#6b6d52'), smoothstep(0.0, 2.0, silt) * 0.20)
    return col


def warped(f, seed, k):
    n = f.shape[0]; ys, xs = np.mgrid[0:n, 0:n].astype(float)
    return sample_wrap(f, xs + k * fbm(n, seed, 4, 16, beta=1.8), ys + k * fbm(n, seed + 1, 4, 16, beta=1.8))


# ------------------------------------------------------------------ Argos: ice

def fractures(n, seed, count, length, wide, branch=0.0, ss=2):
    """Long cracks as ice breaks: nearly straight, bending a little, some with shorter ones leaving them at a slant. 0 .. 1, joined up."""
    rng = np.random.default_rng(seed); Z = n * ss; im = Image.new('L', (Z, Z), 0); pen = ImageDraw.Draw(im)
    def crack(x, y, th, L, w, tone, deep):
        P = [(x, y)]; bend = rng.normal(0, 0.0016); step = 9.0 * ss; k = 0; go = L
        while go > 0:
            th += bend * step / ss + rng.normal(0, 0.055); x += np.cos(th) * step; y += np.sin(th) * step; P.append((x, y)); go -= step; k += 1
            if deep and rng.uniform() < branch: crack(x, y, th + rng.choice([-1, 1]) * rng.uniform(0.45, 1.1), L * rng.uniform(0.15, 0.45), w * 0.7, tone * 0.85, deep - 1)
        m = len(P)
        for q in range(m - 1): # (thin at both its ends)
            f = min(1, 4 * min(q + 1, m - q) / m); W = max(1, int(round(w * ss * f))); x0, y0 = P[q]; x1, y1 = P[q + 1]
            for ox in (-Z, 0, Z):
                for oy in (-Z, 0, Z):
                    if max(x0, x1) + ox < -9 or min(x0, x1) + ox > Z + 9 or max(y0, y1) + oy < -9 or min(y0, y1) + oy > Z + 9: continue
                    pen.line([(x0 + ox, y0 + oy), (x1 + ox, y1 + oy)], fill=int(255 * tone * (0.45 + 0.55 * f)), width=W)
    g = int(np.ceil(np.sqrt(count)))
    for k in range(count): # (begun evenly over the picture)
        x, y = (k % g + rng.uniform(0, 1)) / g * Z, (k // g + rng.uniform(0, 1)) / g * Z
        crack(x % Z, y % Z, rng.uniform(0, TAU), length * ss * rng.uniform(0.5, 1.4), wide * rng.uniform(0.7, 1.3), rng.uniform(0.55, 1), 2)
    return downsample(np.asarray(im, float) / 255, ss)


def cryo(s=32000, dark='#627a90', pale='#7890a6', air='#c4d3df', side='#a9c0d1', shade='#33485d', edge='#dfeaf2', blown='#a3a6ab', lies=0.26, from_=0.7, turn=34, fine_=120, lines=1.0):
    """Argos: water frozen as hard as stone. Dark clear ice, clouded in its depths, healed fractures through it at every size, dust blown over it."""
    n, per = 1536, 16; T = n / per
    cloud = even(fbm(n, s, per * 0.8, per * 7, beta=1.5), T * 1.4); fine = fbm(n, s + 1, 60, 400, beta=0.9)
    col = mix(C(dark), C(pale), smoothstep(-1.8, 1.8, cloud)) * (1 + 0.018 * fine)[..., None]
    fl = smoothstep(1.2, 2.6, even(fbm(n, s + 2, per * 2.6, 300, beta=0.7), T)) * smoothstep(-0.2, 1.4, even(fbm(n, s + 3, per * 0.9, per * 4), T * 1.5))
    col = over(col, C(air), fl * 0.30)                                                       # (air caught in it)
    H = np.zeros((n, n))
    for k, (cnt, L, w, a0, br) in enumerate(((30, 5.0 * T, 2.4, 0.62, 0.050), (120, 2.0 * T, 1.5, 0.46, 0.045), (480, 0.75 * T, 1.0, 0.30, 0.03))):
        line = fractures(n, s + 10 + k, cnt, L, w, br); a = min(1, a0 * lines)
        # (each goes down into the ice at a slant: a paler sheet beside it, fading with depth)
        sheet = np.zeros((n, n)); d = 26 // (k + 1)
        for q in range(1, d): sheet = np.maximum(sheet, np.roll(line, (q, int(q * 0.45)), (0, 1)) * (1 - q / d) ** 1.4)
        col = over(col, C(side), blur_wrap(sheet, 1.0) * a * 0.34)
        col = over(col, C(shade), np.roll(line, (-1, -1), (0, 1)) * a * 0.55)
        col = over(col, C(edge), line * a); H += line
    dust = smoothstep(from_, 2.4, even(warped(fbm(n, s + 60, per * 0.9, fine_, beta=1.3, aniso=(1.0, 3.2), angle=0.4), s + 61, turn), T * 1.6))
    return over(col, C(blown), dust * lies)


def river_ice(b):
    """The Hard Crossing's river in winter: pale river ice, cracked by its own weight, snow blown over it in long low drifts."""
    return cryo(32500, '#6f97b0', '#93b6ca', '#e4eff5', '#c2d9e6', '#4a7590', '#f2f8fb', '#dfe9f0', 0.74, -0.2, 7, 420, 1.45)


# ------------------------------------------------------------------ the Bloom: magenta water

def bloom():
    """The Bloom: water thick with something living, drawn out in slow swirls. Returns the water and its light at night."""
    n, per, s = 1536, 16, 33000; T = n / per
    psi = even(fbm(n, s, per * 0.30, per * 0.75, beta=2.0), T * 3)
    marb = even(blur_wrap(advect(fbm(n, s + 1, per * 0.7, per * 4, beta=1.6, aniso=(1.0, 2.0), angle=0.4), psi, steps=36, dist=150), 1.6), T * 1.6)
    m2 = even(advect(fbm(n, s + 2, per * 0.8, per * 6, beta=1.5), psi, steps=26, dist=110), T * 1.6)
    col = mix(C('#7d2468'), C('#98367d'), smoothstep(-1.9, 1.9, m2 + 0.5 * marb))
    col = over(col, C('#b9569b'), smoothstep(0.5, 2.6, marb) * 0.30)
    col = over(col, C('#601a55'), smoothstep(0.5, 2.6, -marb) * 0.26)
    fil = contour_lines(marb - 1.35, 1.7) * smoothstep(0.2, 1.6, fbm(n, s + 5, per * 0.5, per * 2.5, beta=1.5)); fil = np.clip(blur_wrap(fil, 0.8) * 1.3, 0, 1)
    col = over(col, C('#e996cd'), fil * 0.36)
    H = chop(n, per, s + 6); Nn = normals_from_height(H * 1.0)
    col = col * (0.74 + 0.26 * relief(Nn, 245, 45))[..., None]
    col = over(col, C('#f0b4de'), smoothstep(1.8, 3.0, H) * 0.12)
    g = np.clip(blur_wrap(fil, 2.4) * 1.5 + 0.20 * smoothstep(0.0, 2.2, marb), 0, 1) * (0.45 + 0.55 * smoothstep(-1.2, 1.4, fbm(n, s + 7, per * 0.3, per * 1.0, beta=1.8)))
    glow = C('#ff4cb0') * (g * 0.62)[..., None] + C('#c040a0') * (0.10 * smoothstep(-0.5, 2.0, marb))[..., None]
    return col, glow


# ------------------------------------------------------------------ the Cinderlands: lava

STOPS = [(0.00, '#15100f'), (0.10, '#261c19'), (0.20, '#3f2018'), (0.31, '#722611'), (0.43, '#b03a10'), (0.56, '#df5e19'), (0.70, '#f58a28'), (0.83, '#ffb640'), (0.93, '#ffd86c'), (1.00, '#ffeeb0')]


def cells(n, g, seed, jit, wx, wy):
    """jworley, with the second nearest cell's number too."""
    rng = np.random.default_rng(seed); off = 0.5 + rng.uniform(-jit / 2, jit / 2, (g, g, 2)); ys, xs = np.mgrid[0:n, 0:n].astype(float)
    u, v = (xs + wx + 0.5) / n * g, (ys + wy + 0.5) / n * g; ci, cj = np.floor(u).astype(int), np.floor(v).astype(int)
    F1 = np.full((n, n), 9.0); F2 = F1.copy(); I1 = np.zeros((n, n), int); I2 = I1.copy()
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            a, b = ci + di, cj + dj; am, bm = a % g, b % g; d = np.hypot(u - a - off[bm, am, 0], v - b - off[bm, am, 1]); q = bm * g + am; c = d < F1; e = ~c & (d < F2)
            F2 = np.where(c, F1, np.where(e, d, F2)); I2 = np.where(c, I1, np.where(e, q, I2)); F1 = np.where(c, d, F1); I1 = np.where(c, q, I1)
    return (F2 - F1) * n / g, I1, I2


_LAVA = []


def lava():
    """A lava lake: plates of crust of every size adrift on streaming melt, closer here and wider apart there. Returns it, its light, and the cracks in its crust."""
    if _LAVA: return _LAVA[0]
    n, per, s = 1536, 16, 34000; T = n / per; f = lambda k, lo, hi, beta=1.5, **o: fbm(n, s + k, lo * 4, hi * 4, beta=beta, **o)          # (frequencies: per four tiles)
    ys, xs = np.mgrid[0:n, 0:n].astype(float); A = 0.62; bend = lambda q, k: sample_wrap(q, xs + k * wx, ys + k * wy)
    wx, wy = f(1, 0.8, 7, 2.0), f(2, 0.8, 7, 2.0)
    # the melt: streaks drawn out along the flow and bent into eddies
    st = zscore(bend(0.8 * f(3, 3, 60, 1.5, aniso=(1.0, 4.0), angle=A) + 0.2 * f(4, 8, 90, 1.2, aniso=(1.0, 5.0), angle=A), 15))
    broad = even(bend(f(5, 1.0, 14, 2.0, aniso=(1.0, 2.0), angle=A), 10), T * 1.5)
    molten = 0.60 + 0.105 * st + 0.075 * broad
    # the crust: cells of three sizes, bent so that no two are alike; more of them stay where it has lain still
    still = even(f(6, 0.7, 3.5, 1.4), T * 2.2); rag = 2.2 * f(7, 8, 60, 1.2) + 1.0 * f(8, 30, 90, 0.8); crust = np.zeros((n, n)); inner = np.zeros((n, n)); tone = np.zeros((n, n))
    for k, (g, keep, g0, g1, wp) in enumerate(((17, 0.30, 5, 12, 20), (30, 0.50, 3.5, 9, 13), (58, 0.34, 2.2, 5, 7))):
        e, I, _ = cells(n, g, s + 20 + k, 0.95, wp * wx + 0.5 * wp * f(30 + k, 3, 16, 1.8), wp * wy + 0.5 * wp * f(40 + k, 3, 16, 1.8)); rng = np.random.default_rng(s + 50 + k); r, gp, tn = rng.uniform(0, 1, g * g), rng.uniform(g0, g1, g * g), rng.uniform(-1, 1, g * g)
        # (a cell stays or goes as a whole: how still it lies at its middle)
        m = ndimage.mean(still, I, np.arange(g * g)); on = (r < keep + 0.20 * np.clip(m, -1.4, 1.4))[I]; room = 1 - smoothstep(0.0, 0.3, blur_wrap(crust, (7, 4.5, 3)[k]))
        p = on * smoothstep(gp[I], gp[I] + 3.0, e + rag) * room; inner = np.where(p > crust, smoothstep(gp[I], gp[I] + (26, 17, 9)[k], e), inner); tone = np.where(p > crust, tn[I], tone); crust = np.maximum(crust, p)
    e, I1, I2 = cells(n, 64, s + 60, 0.8, 5 * wx + 2 * f(61, 8, 60), 5 * wy + 2 * f(62, 8, 60)); cr = (1 - smoothstep(0.2, 1.7, e)) * smoothstep(-0.4, 0.8, f(63, 1, 10, 1.8))
    Tc = 0.06 + 0.21 * (1 - inner) + 0.035 * f(64, 6, 60, 1.0) + 0.02 * tone; Tc = np.maximum(Tc, cr * (0.50 - 0.22 * inner))
    Tm = molten * (1 - crust) + Tc * crust
    skin = smoothstep(0.8, 2.0, bend(f(65, 6, 60, 1.5, aniso=(1.0, 4.0), angle=A), 15)); Tm -= 0.20 * skin * (1 - crust)          # (cooler skin drawn out over it)
    Tm += 0.19 * (1 - crust) * (1 - smoothstep(0.25, 0.85, blur_wrap(1 - crust, 5.0))); Tm = np.clip(Tm, 0, 1)                       # (hottest where plates have just parted)
    xs_ = [a for a, _ in STOPS]; cs = np.array([C(c) for _, c in STOPS]); col = np.stack([np.interp(Tm, xs_, cs[:, k]) for k in range(3)], -1)
    H = crust * (3.0 + 0.45 * f(70, 8, 60, 1.3, aniso=(3.0, 1.0), angle=A) + 1.5 * f(71, 5, 50, 1.6) + 0.25 * f(72, 40, 190, 0.6)) - 1.3 * cr * crust; H = blur_wrap(H, 0.5)
    N = normals_from_height(H * 1.5); top = crust * smoothstep(0.35, 1.0, inner); cc = over(col, C('#40332e'), top * 0.26) * (0.55 + 0.55 * relief(N, 225, 50))[..., None]
    cc = over(cc, C('#8a7a74'), spec(N, 22, 225, 40) * top * 0.16); col = col * (1 - crust[..., None]) + cc * crust[..., None]
    g = smoothstep(0.30, 0.95, Tm) ** 1.2; g = np.clip(0.7 * g + 0.3 * np.clip(blur_wrap(g, 5.0) * 1.3, 0, 1), 0, 1); hot = smoothstep(0.6, 1.0, g)[..., None]
    # the cracks that open and close in the crust, in three lots, one a colour
    lot = np.random.default_rng(s + 80).integers(0, 3, 9973)[(np.minimum(I1, I2) * 4099 + np.maximum(I1, I2)) % 9973]; ck = np.clip(1 - e / 2.6, 0, 1) * smoothstep(0.24, 0.13, Tm) * crust
    _LAVA.append((col, (C('#ff5a14') * (1 - hot) + C('#ffb048') * hot) * g[..., None], np.stack([ck * (lot == q) for q in range(3)], -1)))
    return _LAVA[0]


# ------------------------------------------------------------------ what floats on it: 8 x 4 cells of 128 px

def floe(R, seed, thick=1.0):
    """A plate of sea ice R px in radius: snow on it, its broken edge, and the ice that runs on under the water round it."""
    ss = 3; Z = 128 * ss; rng = np.random.default_rng(seed); ys, xs = (np.mgrid[0:Z, 0:Z] + 0.5) / ss - 64
    k = rng.integers(5, 9); a = np.sort(rng.uniform(0, 1, k) * 0.7 / k + np.arange(k) / k) * TAU; st = rng.uniform(0.75, 1.25); th = rng.uniform(0, np.pi)
    x, y = (np.cos(th) * xs + np.sin(th) * ys) * st, (-np.sin(th) * xs + np.cos(th) * ys) / st
    d = np.full((Z, Z), -99.0)
    for q in a: d = np.maximum(d, np.cos(q) * x + np.sin(q) * y - R * rng.uniform(0.66, 0.98))
    d = np.maximum(d, np.hypot(x, y) - R)
    n1 = np.random.default_rng(seed + 1); no = zscore(ndimage.gaussian_filter(n1.normal(size=(Z, Z)), 7 * ss)); nf = zscore(ndimage.gaussian_filter(n1.normal(size=(Z, Z)), 1.6 * ss))
    d = d + 0.055 * R * no + 0.5 * nf
    m = smoothstep(0.5, -0.5, d); under = smoothstep(0.17 * R + 2, 0.0, ndimage.shift(d, (1.2 * ss, 1.2 * ss), mode='nearest'))
    sn = zscore(ndimage.gaussian_filter(n1.normal(size=(Z, Z)), (2.0 * ss, 6 * ss)))
    H = smoothstep(0, -3.2, d) * 2.4 + 0.30 * sn + 0.10 * nf; N = normals_from_height(H * ss * 0.55); lit = relief(N, 225, 48)
    col = mix(C('#b9cfe0'), C('#eef4f9'), np.clip(0.66 + 0.18 * sn + 0.10 * no, 0, 1)); col = over(col, C('#8fb4cf'), smoothstep(-2.6, -0.2, d) * 0.5)
    col = col * (0.52 + 0.48 * np.clip(lit, 0, 1.25))[..., None]
    o = np.zeros((Z, Z, 4)); o[..., :3] = C('#3f86a8') * (1 - m[..., None]) + np.clip(col, 0, 1) * m[..., None]; o[..., 3] = under * 0.42 * (1 - m) + m
    # (a long plate can reach past its cell, and would be cut off straight there: such a one is made smaller until all of it fits)
    if max(o[:2 * ss, :, 3].max(), o[-2 * ss:, :, 3].max(), o[:, :2 * ss, 3].max(), o[:, -2 * ss:, 3].max()) > 0: return floe(R * 0.96, seed)
    return ds_rgba(o, ss)


def brash(seed):
    """A drift of small broken pieces between the floes."""
    rng = np.random.default_rng(seed); img = np.zeros((128, 128, 4))
    for q in range(26):
        a, r = rng.uniform(0, TAU), 50 * rng.uniform(0, 1) ** 0.7; p = floe(rng.uniform(3, 8.5), seed * 31 + q); p = p[44:84, 44:84]
        put(img, p, 64 + np.cos(a) * r, 64 + np.sin(a) * r * 0.7, False)
    return img


def weed(seed, R, cols, flat=0.8):
    """A raft of duckweed: thousands of leaves the size of a fingernail, thick in its middle, straggling at its edge."""
    ss = 2; Z = 128 * ss; rng = np.random.default_rng(seed); ys, xs = (np.mgrid[0:Z, 0:Z] + 0.5) / ss - 64; no = lambda s: zscore(ndimage.gaussian_filter(rng.normal(size=(Z, Z)), s * ss))
    big, mid, fine = no(9), no(3.2), no(0.75); th = rng.uniform(-0.4, 0.4); x, y = np.cos(th) * xs + np.sin(th) * ys, (-np.sin(th) * xs + np.cos(th) * ys) / flat
    d = 1 - np.hypot(x, y) / R + 0.22 * big + 0.13 * mid
    cover = smoothstep(-0.02, 0.34, d) * smoothstep(-0.5 + 0.9 * (1 - np.clip(d * 1.6, 0, 1)), 0.5 + 0.9 * (1 - np.clip(d * 1.6, 0, 1)), fine + 0.7)
    cover = cover * smoothstep(1.0, 0.86, np.hypot(xs, ys) / 62)
    c0, c1, c2 = (C(c) for c in cols); col = mix(c0, c1, np.clip(0.5 + 0.28 * fine + 0.22 * mid, 0, 1)); col = over(col, c2, smoothstep(0.9, 2.2, fine) * 0.5)
    col = col * (0.80 + 0.24 * relief(normals_from_height((fine * 0.5 + mid * 0.5) * 1.6), 225, 50))[..., None]
    o = np.zeros((Z, Z, 4)); o[..., :3] = np.clip(col, 0, 1); o[..., 3] = cover * 0.94
    return ds_rgba(o, ss)


def pads(seed, cols, n=9):
    """A few lily pads, each with its notch, lying flat and overlapping a little."""
    rng = np.random.default_rng(seed); img = np.zeros((128, 128, 4)); ss = 4
    for q in range(n):
        r = rng.uniform(5.5, 11.5); Z = int(2 * r + 10) * ss; ys, xs = (np.mgrid[0:Z, 0:Z] + 0.5) / ss - Z / ss / 2; an = np.arctan2(ys, xs); d = np.hypot(xs, ys); t0 = rng.uniform(-np.pi, np.pi)
        da = np.angle(np.exp(1j * (an - t0))); lim = r * (1 + 0.03 * np.sin(5 * an + q)); notch = smoothstep(0.05, 0.16, np.abs(da) - 0.03 * r / (d + 1))
        m = smoothstep(0.4, -0.4, d - lim) * notch; sh = ndimage.gaussian_filter(np.roll(m, (int(1.2 * ss), int(1.2 * ss)), (0, 1)), ss * 0.9) * 0.45
        c = C(cols[rng.integers(len(cols))]) * rng.uniform(0.88, 1.1); vein = np.clip(np.cos(da * 9) - 0.93, 0, 1) * 9
        col = c * (0.84 + 0.20 * (-(xs * 0.6 + ys * 0.6) / r) + 0.14 * smoothstep(0.7, 1.0, d / r) + 0.10 * vein)[..., None]
        o = np.zeros((Z, Z, 4)); o[..., :3] = C('#0b0f08') * (1 - m[..., None]) + np.clip(col, 0, 1) * m[..., None]; o[..., 3] = sh * (1 - m) + m
        a, rr = rng.uniform(0, TAU), 40 * rng.uniform(0, 1) ** 0.6; put(img, ds_rgba(o, ss), 64 + np.cos(a) * rr, 64 + np.sin(a) * rr * 0.75, False)
    return img


def leaves(seed, n, spread):
    """Leaves fallen on the water, gathered in a drift by the wind."""
    rng = np.random.default_rng(seed); img = np.zeros((128, 128, 4)); P = ['#a5502a', '#bb6c2e', '#8b3b26', '#c08a3c', '#7a4a2c', '#94602f']; th = rng.uniform(-0.3, 0.3)
    for q in range(n):
        u, v = rng.normal(0, spread), rng.normal(0, spread * 0.36); x, y = np.cos(th) * u - np.sin(th) * v, np.sin(th) * u + np.cos(th) * v
        if np.hypot(x, y) > 56: continue
        c = C(P[rng.integers(len(P))]) * rng.uniform(0.72, 1.0); L = rng.uniform(3.4, 6.4)
        put(img, leaf_patch(L, L * rng.uniform(0.45, 0.75), rng.uniform(0, 3.1), c, c * 0.7, ss=4, shadow=(0.6, 0.7), sh_op=0.35), 64 + x, 64 + y, False)
    return img


def floats(b):
    img = np.zeros((512, 1024, 4)); rng = np.random.default_rng(35000)
    for r in range(4):
        for c in range(8):
            k = 35100 + 97 * r + 13 * c
            if b == 'polar': p = floe((58, 52, 44)[r] * rng.uniform(0.86, 1), k) if r < 3 else brash(k)
            elif b == 'autumn': p = leaves(k, (120, 60, 26, 9)[r], (19, 20, 22, 26)[r])
            else:
                W = ('#4a5c26', '#6d8436', '#97a94e') if b == 'swamp' else ('#476a2c', '#5f8a3a', '#8fb257'); G = ['#4c6a2c', '#5b7a33', '#3f5a28', '#6f7f3a'] if b == 'swamp' else ['#4b7a36', '#5b8a3c', '#3e6a30', '#7a8f42']
                p = weed(k, (60, 46, 30)[r], W) if r < 3 else pads(k, G)
            img[r * 128:r * 128 + 128, c * 128:c * 128 + 128] = p
    return img


# ------------------------------------------------------------------ the light at night

def glow(b):
    """The light of the ground: the old picture's light, on the threads and cracks laid into the new ground at the very same places,
    strong here and gone there, and with it the new drifts' own roots (alien) and Bloom (hollow), found in their picture by their colour."""
    q = np.asarray(Image.open(f'{ART}/{b}/ground-glow.webp').convert('RGB').resize((256, 256), Image.LANCZOS), float) / 255      # 4 tiles, 64 px a tile
    n = 1024; old = np.tile(q, (4, 4, 1)); s = 36000 + sum(map(ord, b))
    d = np.asarray(Image.open(f'{ART}/{b}/land-drift.webp').convert('RGB'), float) / 255; d = d - blur_wrap3(d, 60)
    R_, G_, B_ = d[..., 0], d[..., 1], d[..., 2]
    patch = lambda k, lo, hi, a, z: smoothstep(a, z, fbm(n, s + k, lo, hi, beta=1.6))
    if b == 'alien': m, c, k = np.clip(R_ - G_ - 0.06, 0, 1) * 5.0, C('#ff5cb8'), 0.80
    elif b == 'volcanic': m, c, k = 0 * R_, C('#f0521c'), 0                                          # (its drifts are only stained: nothing in them is hot)
    else: m, c, k = np.clip((B_ + 0.6 * R_) * 0.62 - G_ - 0.025, 0, 1) * 6.5, C('#a05cff'), 0.90
    m = np.clip(blur_wrap(np.clip(m, 0, 1), 1.6) * 1.25, 0, 1) * patch(3, 3, 14, -1.1, 0.9)
    old = old * (0.12 + 1.25 * patch(1, 3, 12, -0.7, 1.1) * patch(2, 8, 40, -1.6, 0.6))[..., None] * {'alien': 2.0, 'volcanic': 3.2, 'hollow': 3.0}[b]
    o = old + c * (m * k)[..., None] + c * (0.35 * k * blur_wrap(m, 11))[..., None]
    return downsample(np.clip(o, 0, 1), 4)


def blur_wrap3(a, s): return np.stack([blur_wrap(a[..., k], s) for k in range(3)], -1)


def water_glow(b):
    if b == 'volcanic': return downsample(lava()[1], 3)
    if b == 'alien': return downsample(np.clip(bloom()[1], 0, 1), 6)
    # the Hollow: the Bloom on the roof, mirrored in black water: faint lilac smears, and points here and there
    n, s = 1024, 37000; sm = smoothstep(0.9, 2.6, fbm(n, s, 10, 90, beta=1.5, aniso=(1.0, 3.0), angle=0.2)) * smoothstep(-0.2, 1.6, fbm(n, s + 1, 3, 12, beta=1.6))
    pt = np.zeros((n, n)); rng = np.random.default_rng(s + 2)
    for x, y in rng.integers(0, n, (150, 2)): pt[y, x] = rng.uniform(0.3, 1)
    pt = blur_wrap(pt, 3.0) * 60
    return downsample(np.clip(C('#7a5cc8') * (sm * 0.20)[..., None] + C('#b49cff') * (np.clip(pt, 0, 1) * 0.30)[..., None], 0, 1), 4)


def frost(b):
    """Rime on biome b's own ground, 16 tiles a side, brighter where it is thicker (the game makes it clear ice, lakeRime): on the lit side of every clod, leaf and grain, thick in beds, thin between."""
    n = 1024; T = n / 16; s = 38000 + sum(map(ord, b)); L = lambda f, z: np.asarray(Image.open(f'{ART}/{b}/{f}.webp').convert('L').resize((z, z), Image.LANCZOS), float) / 255
    g = np.tile(L('land-ground', n // 4), (4, 4)) + 0.8 * L('land-drift', n); g = even(g, 14)
    bed = even(fbm(n, s, 10, 90, beta=1.6), T * 2); mid = even(fbm(n, s + 1, 50, 260, beta=1.1), T); fine = fbm(n, s + 2, 180, 460, beta=0.3)
    kg, km, kb, lo = {'lunar': (0.20, 0.10, 0.80, -1.3), 'autumn': (0.45, 0.20, 0.65, -0.8), 'polar': (0.62, 0.40, 0.55, -0.5)}[b]  # (Argos: a film of ice on dust, no clods to catch it)
    v = kg * g + km * mid + kb * bed; rime = smoothstep(lo, 2.3, v) * (0.80 + 0.20 * np.clip(fine, -1, 1.5)); spark = smoothstep(2.5, 3.3, fine) * smoothstep(0, 1.2, v)
    return np.repeat(np.clip(rime * 0.60 + spark * 0.45, 0, 1)[..., None], 3, 2)


JOBS = {'frost': (frost, ('polar', 'lunar', 'autumn')), 'lava-life': (lambda b: downsample(lava()[2], 2), ('volcanic',)), 'water': (water, None), 'ice': (river_ice, ('polar',)), 'float': (floats, ('polar', 'swamp', 'jungle', 'autumn')), 'glow': (glow, ('alien', 'volcanic', 'hollow')), 'water-glow': (water_glow, ('alien', 'volcanic', 'hollow'))}
ALL = [*WATER, 'lunar', 'alien', 'volcanic']

if __name__ == '__main__':
    out = sys.argv[1]; a = sys.argv[2:]
    for b in ([k for k in a if k in ALL] or ALL):
        os.makedirs(f'{out}/{b}', exist_ok=True)
        for k in ([k for k in a if k in JOBS] or JOBS):
            job, own = JOBS[k]
            if own and b not in own: continue
            im = np.clip(job(b), 0, 1); q = (im * 255 + 0.5).astype(np.uint8)
            Image.fromarray(q, 'RGBA' if im.shape[2] == 4 else 'RGB').save(f'{out}/{b}/land-{k}.png')
            print(b, k, im.shape, (im[..., :3].reshape(-1, 3).mean(0) * 255).round(1), flush=True)

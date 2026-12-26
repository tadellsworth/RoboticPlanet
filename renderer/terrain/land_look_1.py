"""The natural ground of the Polar Caps, Emberwood, the Long Grass, the Shoals and Steamwells (js/land-looks.js): the same six
pictures as land_look.py makes for the Rust and Greenreach, in the same sizes (its head says what each one is).

  polar     wind-packed snow with sastrugi, blue ice where the wind has swept it bare; frost-shattered blue-grey rock with
            snow in its breaks; faces under a snow cornice, hung with icicles and frozen seeps.
  autumn    fallen leaves in red and gold drifts over dark earth and thinning grass; grey-brown stone with leaves in its cracks.
  savanna   dry gold grass combed by the wind, cracked earth between; kopjes of round ochre boulders, layered bluffs.
  tropical  white coral sand in ripples; pale limestone eaten into holes, shells, weed and driftwood.
  springs   sinter in shallow steps with ochre, white and rust stains and wet runnels; travertine terraces for cliffs.

The drifts are painted as the colours they should come out as and turned into the "overlay" that makes them (laid): so a
drift may be a thing of its own (ice, leaves, cracked earth, a terrace's rim) and not a shade alone.
Run from renderer/:  PYTHONPATH=terrain python3 terrain/land_look_1.py <out> [biomes] [ground drift crag cliff bits ramp]
writes <out>/<biome>/land-<picture>.webp (the drift needs land-ground.webp there: its mean colour).
"""
import os
import sys
import numpy as np
from PIL import Image
from tex import *
from terrain_biomes import over, leaf_patch, cast_shadow, ds_rgba
from terrain_seafloor import ripple_field
from land_look import cells, facets, occlusion, put, CLIFF_ROWS, RIM

C = hexrgb
BIOMES = ('polar', 'autumn', 'savanna', 'tropical', 'springs')
QUALITY = {'ground': 84, 'drift': 80, 'crag': 82, 'cliff': 84, 'bits': 88, 'ramp': 86}


# ------------------------------------------------------------------ tools

def laid(T, A):
    """The overlay picture that turns ground of mean colour A into colour T."""
    A = np.asarray(A)[None, None]
    b = np.where(A < 0.5, T / (2 * A), 1 - (1 - T) / (2 * (1 - A)))
    return np.clip(b, 0.02, 0.98)


def lights(H, k=0.55, el=44, steps=34, cel=42, a1=0.055, a2=0.12):
    """A height field lit from the top left: its normals, the light on it, the shade thrown across it, the dark in its hollows."""
    Nn = normals_from_height(H * k)
    return Nn, lambert(Nn, 225, el), blur_wrap(cast_shadow(H, steps, cel), 1.0), np.clip(occlusion(H, 9, a1) + occlusion(H, 3, a2), 0, 1)


def filled(H, r, up, rough, lap=0.0):
    """What lies in the hollows of H (snow, sand, leaves), smooth over what it covers and thinning out over its edge (lap): the new
    height, and how much of each pixel it is."""
    S = blur_wrap(H, r) + up + rough
    d = S - H
    return np.where(d > 0, S, H), smoothstep(-lap, 0.9, d)


def leaves(w, h, gx, gy, seed, pal, warp=None):
    """A mat of leaves: each cell one leaf of its own colour, tilted its own way. Returns the colour and the height."""
    rng = np.random.default_rng(seed)
    F1, F2, ID, DX, DY = cells(w, h, gx, gy, seed + 1, 0.95, warp)
    n = gx * gy
    p = np.array([C(q) for q in pal]); c = p[rng.integers(0, len(p), n)] * rng.uniform(0.82, 1.14, (n, 1))
    t = rng.normal(0, 1.0, (n, 2))
    H = t[ID, 0] * DX + t[ID, 1] * DY + rng.uniform(-0.7, 0.7, n)[ID]
    return c[ID] * (0.80 + 0.20 * smoothstep(0.02, 0.20, F2 - F1))[..., None], H * 1.3


def strewn(w, h, gx, gy, seed, pal, dens, size=1.0):
    """Single leaves (or shells) lying apart: each cell holds one, there or not by how thick they lie at its place (dens, 0 .. 1).
    Returns the colour, the height, and where one lies."""
    rng = np.random.default_rng(seed); n = gx * gy
    F1, F2, ID, DX, DY = cells(w, h, gx, gy, seed + 1, 0.9)
    yy, xx = np.mgrid[0:gy, 0:gx]
    d = dens[((yy + 0.5) * h / gy).astype(int) % h, ((xx + 0.5) * w / gx).astype(int) % w].ravel()
    on = rng.uniform(0, 1, n) < d
    a = rng.uniform(0, TAU, n); L = rng.uniform(0.40, 0.62, n) * size; r = rng.uniform(0.45, 0.8, n)
    u = np.cos(a)[ID] * DX + np.sin(a)[ID] * DY; v = (-np.sin(a)[ID] * DX + np.cos(a)[ID] * DY) / r[ID]
    e = 1 - np.hypot(u, v) / L[ID]
    p = np.array([C(q) for q in pal]); c = p[rng.integers(0, len(p), n)] * rng.uniform(0.84, 1.12, (n, 1))
    m = smoothstep(0.0, 0.30, e) * on[ID]
    return c[ID] * (1 + 0.22 * np.clip(-(u + v), -1, 1))[..., None], m


def combed(n, seed, lo, hi, stretch, angs, turn, beta=0.7):
    """Grass laid by the wind: fine streaks whose lie wanders from angle to angle over the picture."""
    K = len(angs); w = (np.tanh(turn * 0.8) * 0.5 + 0.5) * (K - 1.001); k = np.floor(w).astype(int); u = w - k
    F = [fbm(n, seed + q, lo, hi, beta=beta, aniso=(1, stretch), angle=a) for q, a in enumerate(angs)]
    o = np.zeros((n, n))
    for q in range(K): o = o + F[q] * (np.where(k == q, 1 - u, 0) + np.where(k == q - 1, u, 0))
    return zscore(o)


def basins(h, seed, count, lo, hi, on, up=0.0, squash=1.0):
    """Travertine: round basins of still water laid over a slope, each level at the height of its own middle, so that it stands out
    of the slope below it with a scalloped lip and runs into the slope above. h: the slope; on: how thick they lie (0 .. 1).
    Returns the new height, which basin a pixel is in (-1: none), and how far it lies from that basin's lip (px)."""
    n = h.shape[0]; rng = np.random.default_rng(seed)
    H = h.copy(); ID = np.full((n, n), -1); D = np.full((n, n), 99.0)
    for i in range(count):
        x, y, r = rng.uniform(0, n), rng.uniform(0, n), lo + (hi - lo) * rng.uniform() ** 1.8
        a, b = rng.uniform(0, TAU, 2); g = rng.uniform()
        if g > on[int(y), int(x)]: continue
        R = int(r * 1.3 + 2); ys, xs = np.mgrid[-R:R + 1, -R:R + 1].astype(float)
        th = np.arctan2(ys, xs); d = r * (1 + 0.11 * np.sin(3 * th + a) + 0.07 * np.sin(5 * th + b)) - np.hypot(xs, ys / squash)
        I, J = np.ix_((int(y) + np.arange(-R, R + 1)) % n, (int(x) + np.arange(-R, R + 1)) % n)
        z = h[int(y), int(x)] + up; m = (d > 0) & (z > H[I, J])
        H[I, J] = np.where(m, z, H[I, J]); ID[I, J] = np.where(m, i, ID[I, J]); D[I, J] = np.where(m, d, D[I, J])
    return H, ID, D


def heap(n, seed, lots):
    """Boulders worn round, heaped on one another: (how many, smallest, largest radius, how deep they lie) for each lot. Returns
    the height and which boulder a pixel is."""
    rng = np.random.default_rng(seed); H = np.full((n, n), -60.0); ID = np.zeros((n, n), int); i = 0
    for count, lo, hi, deep in lots:
        for _ in range(count):
            i += 1; r = lo + (hi - lo) * rng.uniform() ** 1.6; x, y, a = rng.uniform(0, n), rng.uniform(0, n), rng.uniform(0, 3.14)
            sq, p, q = rng.uniform(0.66, 1.0), rng.uniform(1.8, 2.9), rng.uniform(0, TAU)
            R = int(r + 2); ys, xs = np.mgrid[-R:R + 1, -R:R + 1].astype(float)
            u = (np.cos(a) * xs + np.sin(a) * ys) / r; v = (-np.sin(a) * xs + np.cos(a) * ys) / (r * sq)
            d = (np.abs(u) ** p + np.abs(v) ** p) ** (1 / p) * (1 + 0.05 * np.sin(3 * np.arctan2(v, u) + q))
            z = 0.62 * r * np.clip(1 - d ** 2.4, 0, 1) ** 0.5 + rng.uniform(-0.20, 0.20) * r - deep - 14 + 0.10 * (xs * np.cos(q) + ys * np.sin(q))
            I, J = np.ix_((int(y) + np.arange(-R, R + 1)) % n, (int(x) + np.arange(-R, R + 1)) % n)
            m = (d < 1) & (z > H[I, J]); H[I, J] = np.where(m, z, H[I, J]); ID[I, J] = np.where(m, i, ID[I, J])
    return H, ID


def scatter(img, F, seed, one):
    """`one(rng)` -> a patch, F x F of them spread evenly over a seamless picture."""
    rng = np.random.default_rng(seed); N = img.shape[0]
    for k in rng.permutation(F * F):
        a, q = k % F, k // F
        p = one(rng)
        if p is not None: stamp(img, p, (a + rng.uniform(0, 1)) * N / F, (q + rng.uniform(0, 1)) * N / F)


def solid(col): return np.concatenate([col, np.ones(col.shape[:2] + (1,))], -1)


# ------------------------------------------------------------------ ground (512 over 4 x 4 tiles)

FALL = ['#7a4a24', '#8a5226', '#6b3d1e', '#99602a', '#5c351c', '#a5682c', '#84401f', '#74502a']
BRIGHT = ['#c0702a', '#b5491f', '#cf9736', '#a83a1c', '#d8a944', '#8f3018']


def ground(b):
    N = 512
    f = lambda s, lo, hi, beta=1.6, an=(1, 1), ang=0.0: fbm(N, s, lo, hi, beta=beta, aniso=an, angle=ang)
    if b == 'polar':
        # small sastrugi: sharp little ridges along the wind, and the snow's grain
        a = 0.14
        r1, r2 = 1 - np.abs(f(2101, 8, 34, 1.7, (1, 4.2), a)), 1 - np.abs(f(2102, 20, 80, 1.6, (1, 3.6), a + 0.1))
        H = 1.7 * r1 + 0.6 * r2 + 0.7 * f(2103, 9, 34, 2.0, (1, 3.0), a) + 0.07 * f(2104, 60, 250, 0.8)
        lit = relief(normals_from_height(blur_wrap(H, 1.0) * 0.8), 225, 46)
        col = mix(C('#93abc8'), C('#edf2f8'), np.clip(0.62 + 0.95 * (lit - 1), 0, 1))
        return col * (1 + 0.010 * f(2105, 12, 60, 1.4) + 0.012 * f(2106, 120, 256, 0.3))[..., None]
    if b == 'autumn':
        w = (3 * f(2201, 10, 60, 1.4), 3 * f(2202, 10, 60, 1.4))
        col, H = leaves(N, N, 58, 58, 2210, ['#76502b', '#835a30', '#694524', '#8c5f33', '#614023', '#80492a', '#936a3a'], w)
        col = over(col, C('#51381f'), smoothstep(0.5, 1.7, f(2203, 14, 70, 1.5)) * 0.55)                 # (earth between them)
        H = H + 0.8 * f(2204, 12, 80, 1.6)
        col = col * (0.66 + 0.34 * relief(normals_from_height(H * 1.4), 225, 48))[..., None]
        img = solid(col)

        def leaf(rng):
            k = rng.uniform(); c = C((BRIGHT if k > 0.88 else FALL)[rng.integers(6 if k > 0.88 else 8)]) * rng.uniform(0.90, 1.10)
            L = rng.uniform(7, 13)
            return leaf_patch(L, L * rng.uniform(0.42, 0.66), rng.uniform(0, TAU), c, c * 0.68, ss=3, shadow=(0.9, 1.0), sh_op=0.40, curl=rng.uniform(-0.6, 0.6))
        scatter(img, 32, 2220, leaf)
        return img[..., :3]
    if b == 'savanna':
        g = combed(N, 2304, 26, 230, 7, (-0.6, -0.85, -1.1), f(2302, 4, 10, 1.6), 0.6)
        g2 = combed(N, 2314, 10, 80, 5, (-0.6, -0.85, -1.1), f(2302, 4, 10, 1.6), 1.0)
        col = mix(C('#86693a'), C('#c2a263'), np.clip(0.5 + 0.17 * g + 0.17 * g2, 0, 1))
        col = over(col, C('#6d5229'), smoothstep(0.6, 2.2, -g2) * 0.40)
        H = 0.9 * g + 1.0 * g2 + 0.6 * f(2305, 9, 50, 1.7)
        col = col * (0.72 + 0.28 * relief(normals_from_height(H * 0.9), 225, 48))[..., None]
        img = solid(col)

        def blade(rng):
            c = C(['#dcc17f', '#cfae6a', '#b9944f', '#e5cf97', '#9e7d43', '#c7ab6c'][rng.integers(6)]) * rng.uniform(0.88, 1.06)
            return leaf_patch(rng.uniform(10, 22), rng.uniform(1.1, 1.8), -0.85 + rng.normal(0, 0.26), c, c * 0.8, ss=3, shadow=(0.9, 1.1), sh_op=0.34, curl=rng.uniform(-1.6, 1.6))
        scatter(img, 34, 2320, blade)
        return img[..., :3]
    if b == 'tropical':
        col = mix(C('#cbbb98'), C('#dccfb1'), smoothstep(-1.8, 1.8, f(2401, 8, 60, 1.6)))
        H = 0.55 * f(2403, 9, 40, 2.0, (1, 1.8), -0.4) + 0.05 * f(2404, 60, 256, 0.7)
        col = col * (0.72 + 0.28 * relief(normals_from_height(blur_wrap(H, 0.8) * 1.3), 225, 48))[..., None]
        col = col * (1 + 0.022 * f(2405, 110, 256, 0.2))[..., None]
        img = solid(col)

        def grit(rng):                                                                                      # (coral grit, white and rose)
            k = rng.uniform(); c = C(['#f7f0e0', '#efe5cf', '#b7a37f', '#ddb8a4', '#a28d6b', '#f6efe0'][rng.integers(6)])
            L = rng.uniform(1.4, 2.6) if k < 0.95 else rng.uniform(3.6, 5.0)
            return leaf_patch(L, L * rng.uniform(0.55, 1.0), rng.uniform(0, 3.1), c, c * 0.8, ss=4, shadow=(0.7, 0.8), sh_op=0.30)
        scatter(img, 16, 2420, grit)
        return img[..., :3]
    # springs: sinter, a smooth crust with its grain, crazed here and there
    col = mix(C('#b09d7a'), C('#cbbb98'), smoothstep(-1.8, 1.8, f(2501, 8, 50, 1.8)))
    col = over(col, C('#bb9858'), smoothstep(0.6, 2.4, f(2502, 8, 50, 1.7)) * 0.26)
    F1, F2, _, _, _ = cells(N, N, 26, 26, 2510, 0.95, (4 * f(2505, 8, 60), 4 * f(2506, 8, 60)))
    H = 0.42 * f(2503, 8, 30, 2.2) + 0.05 * f(2508, 30, 200, 1.0) - 0.22 * (1 - smoothstep(0.0, 0.06, F2 - F1)) * smoothstep(0.0, 1.2, f(2507, 6, 24))
    col = col * (0.68 + 0.32 * relief(normals_from_height(blur_wrap(H, 0.8) * 1.6), 225, 48))[..., None]
    col = col * (1 + 0.022 * f(2509, 90, 256, 0.3))[..., None]
    img = solid(col)

    def nub(rng):
        c = C(['#ded0a8', '#9a8460', '#efe6cb', '#ab7d49', '#b8a47c'][rng.integers(5)]); L = rng.uniform(1.4, 2.8)
        return leaf_patch(L, L * rng.uniform(0.7, 1.0), rng.uniform(0, 3.1), c, c * 0.8, ss=4, shadow=(0.8, 0.8), sh_op=0.32)
    scatter(img, 13, 2520, nub)
    return img[..., :3]


# ------------------------------------------------------------------ drifts (1024 over 16 x 16 tiles), painted in the colours they come out as

def drift(b, A):
    n = 1024
    f = lambda s, lo, hi, beta=1.7, an=(1, 1), ang=0.0: fbm(n, s, lo, hi, beta=beta, aniso=an, angle=ang)
    T = np.ones((n, n, 3)) * A
    if b == 'polar':
        a = 0.14
        # long low drifts, and over them sastrugi in broad fields: ridges cut sharp on the side the wind comes from
        swell = f(3101, 3, 16, 1.8, (0.7, 1.7), a)
        m = smoothstep(-0.6, 1.0, f(3102, 2, 9))
        r = (1 - np.abs(f(3103, 14, 60, 1.5, (0.5, 2.6), a))) + 0.6 * (1 - np.abs(f(3104, 26, 110, 1.4, (0.5, 2.4), a - 0.1)))
        H = 3.6 * swell + 2.2 * r * (0.25 + 0.75 * m) + 0.8 * f(3105, 10, 50, 1.7, (0.6, 1.8), a)
        lit = relief(normals_from_height(blur_wrap(H, 0.8) * 0.8), 225, 44)
        v = np.tanh((lit - 1) / 0.5)
        T = mix(T, C('#f4f7fb'), np.clip(v, 0, 1) * 0.75)
        T = mix(T, C('#8fa8c8'), np.clip(-v, 0, 1) * 0.95)
        T = mix(T, C('#b4c6db'), smoothstep(-0.2, 1.8, -swell) * 0.42)                                        # (the hollows blue)
        # blue ice where the wind has swept the snow away, its edge a low step in the snow; white cracks run through it
        e = f(3110, 3, 14, 1.8, (0.8, 1.9), a) + 0.30 * f(3111, 16, 90, 1.4, (0.6, 1.8), a) - 0.22 * r
        ice = smoothstep(1.32, 1.46, e)
        ic = mix(C('#86a8c4'), C('#aecbdd'), smoothstep(-1.4, 1.4, f(3112, 6, 60, 1.5, (0.7, 1.4), a)))
        F1, F2, _, _, _ = cells(n, n, 22, 30, 3113, 0.95, (9 * f(3114, 6, 40), 9 * f(3115, 6, 40)))
        G1, G2, _, _, _ = cells(n, n, 60, 80, 3116, 0.95, (4 * f(3117, 8, 60), 4 * f(3118, 8, 60)))
        ic = over(ic, C('#e6f2f8'), (1 - smoothstep(0.0, 0.05, F2 - F1)) * 0.8 + (1 - smoothstep(0.0, 0.06, G2 - G1)) * 0.28)
        ic = over(ic, C('#6a90b0'), smoothstep(0.5, 1.8, f(3119, 5, 40)) * 0.4)
        T = over(T, ic, ice * 0.92)
        lip = ice * (1 - smoothstep(0.0, 0.9, blur_wrap(np.roll(np.roll(ice, 3, 0), 3, 1), 1.6)))              # (the snow's edge shades it from the top left)
        T = over(T, C('#4f7397'), lip * 0.55)
        edge = np.clip(blur_wrap(ice, 2.0) - ice, 0, 1); T = over(T, C('#fbfdff'), edge * 1.1)
        return laid(T, A)
    if b == 'autumn':
        # leaves blown into long soft drifts, each tree's own colour, lying leaf by leaf thicker and thinner; grass where they are thin
        soft = lambda s, lo, hi, an=(0.7, 1.7), ang=0.22: f(s, lo, hi, 1.8, an, ang)
        fine = combed(n, 3205, 50, 400, 4, (-0.5, -1.2), f(3209, 4, 12))
        gr = smoothstep(0.15, 1.5, f(3201, 3, 14, 1.8) + 0.14 * f(3202, 30, 160, 1.0))
        gc = mix(C('#4c5a26'), C('#86893d'), np.clip(0.5 + 0.22 * fine + 0.2 * f(3203, 6, 40), 0, 1))
        T = over(T, gc, gr * 0.80)
        ea = smoothstep(0.7, 2.0, f(3204, 3, 18, 1.8)) * (1 - gr); T = over(T, C('#4d3720') * (1 + 0.06 * fine)[..., None], ea * 0.50)
        H = 1.5 * soft(3207, 4, 20)
        R, G, O = soft(3210, 3, 13), soft(3220, 3, 13), soft(3230, 3, 16)
        for s, d, pal, wash, g in ((3240, O, ['#a9632c', '#b87433', '#94532a', '#c08644'], '#9c6130', 150), (3250, G, ['#c08f3c', '#ad7c2c', '#cb9f4c', '#9c6e2a', '#b98f46'], '#a07434', 140), (3260, R, ['#a8452a', '#963820', '#bb5c30', '#83301c', '#c4733a'], '#8f4528', 145)):
            k = smoothstep(0.1, 2.3, d) * (1 - 0.6 * gr); T = over(T, C(wash), k * 0.42)                                        # (seen from far off: its tint; near by: its leaves)
            for q in range(2):
                c, m = strewn(n, n, g - 14 * q, g - 14 * q, s + 7 * q, pal, (0.05 + 0.62 * smoothstep(0.1, 2.2, d)) * (1 - 0.72 * gr), 1.1); T = over(T, c, m * 0.42); H = H + 0.5 * m * (0.5 + 0.5 * k)
            H = H + 1.6 * k
        T = T * (0.72 + 0.28 * relief(normals_from_height(H * 0.9), 225, 46))[..., None]
        T = T * (np.asarray(A) / T.mean((0, 1)))[None, None] ** 0.7
        return laid(T, A)
    if b == 'savanna':
        turn = f(3300, 2, 7, 1.8)
        g = combed(n, 3301, 40, 420, 9, (-0.5, -0.8, -1.1), turn, 0.6); g2 = combed(n, 3311, 16, 120, 6, (-0.5, -0.8, -1.1), turn, 1.0)
        sw = f(3302, 3, 15, 1.9, (0.8, 1.9), 0.30) + 0.16 * g2                                                 # swathes: tall pale grass, shorter and browner between
        T = mix(C('#987640') * np.ones((n, n, 1)), C('#cda862') * np.ones((n, n, 1)), smoothstep(-1.9, 1.9, sw))
        T = over(T, C('#8f8644'), smoothstep(0.8, 2.4, f(3304, 3, 20)) * 0.34)                                 # (a little green left in the low places)
        tall = smoothstep(-0.4, 1.6, sw)
        T = T * (1 + (0.035 + 0.045 * tall) * g + (0.03 + 0.035 * tall) * g2)[..., None]
        H = 1.0 * f(3305, 4, 22, 1.9, (0.8, 2.2), 0.30) + 0.35 * sw
        T = T * (0.86 + 0.14 * relief(normals_from_height(H), 225, 44))[..., None]
        # earth baked bare and cracked, the grass closing over its edge blade by blade
        e = f(3310, 4, 22, 1.9) + 0.20 * f(3318, 24, 160, 1.1) - 0.16 * g2
        m = smoothstep(1.30, 1.60, e)
        F1, F2, ID, _, _ = cells(n, n, 58, 58, 3312, 0.95, (4 * f(3313, 10, 60), 4 * f(3314, 10, 60)))
        G1, G2, _, _, _ = cells(n, n, 150, 150, 3315, 0.95)
        pl = np.random.default_rng(3316).uniform(-1, 1, 58 * 58)[ID]
        ec = mix(C('#a87449'), C('#c4976a'), np.clip(0.5 + 0.25 * f(3317, 8, 60) + 0.12 * pl, 0, 1))
        ec = ec * (0.90 + 0.10 * smoothstep(0.02, 0.35, F2 - F1))[..., None]
        ec = over(ec, C('#6b4a2e'), (1 - smoothstep(0.015, 0.10, F2 - F1)) * 0.75 + (1 - smoothstep(0.02, 0.14, G2 - G1)) * 0.12)
        T = over(T, ec, m * 0.88)
        T = T * (np.asarray(A) / T.mean((0, 1)))[None, None] ** 0.45
        return laid(T, A)
    if b == 'tropical':
        # ripples in broad fields that fade in and out over long low banks; the crests smooth, the troughs narrow
        ph, a1 = ripple_field(n, 3401, 16 / 0.36, np.pi / 2 - 0.40, 0.15, 3.4)
        ph2, a2 = ripple_field(n, 3402, 16 / 1.1, np.pi / 2 - 0.52, 0.22, 2.6)
        saw = lambda p: np.cos(p + 0.5 * np.sin(p))
        m1, m2 = smoothstep(-0.9, 0.7, f(3403, 2, 8)), smoothstep(-0.4, 1.3, f(3404, 2, 8))
        swell = f(3405, 3, 11, 1.9, (0.6, 1.5), -0.35)
        H = blur_wrap(0.80 * saw(ph) * np.clip(a1, 0.35, 1.2) * m1 + 0.9 * saw(ph2) * np.clip(a2, 0.2, 1.4) * m2, 0.8) + 2.2 * swell
        v = np.tanh((relief(normals_from_height(H), 225, 45) - 1) / 0.42)
        T = mix(T, C('#f0e7d2'), smoothstep(-0.4, 1.9, f(3407, 2, 9, 1.8, (0.8, 1.3), -0.35)) * 0.45)          # whiter sand, rosier sand
        T = mix(T, C('#cdab8c'), smoothstep(0.2, 2.2, f(3408, 3, 12, 1.8)) * 0.30)
        T = mix(T, C('#fffaf0'), np.clip(v, 0, 1) * 0.60); T = mix(T, C('#a3906e'), np.clip(-v, 0, 1) * 0.60)
        # broken shell washed into thin beds, and the creeper that holds the dunes
        d = smoothstep(0.6, 2.4, f(3410, 3, 20, 1.8, (0.6, 1.6), -0.35))
        for q in range(2):
            c, m = strewn(n, n, 210 - 20 * q, 210 - 20 * q, 3412 + 9 * q, ['#fbf6ea', '#f0e2cc', '#dfae9b', '#b69c7a', '#fffdf6', '#c98f7c'], 0.02 + 0.55 * d, 0.95); T = over(T, c, m * 0.75)
        g = smoothstep(0.9, 2.6, f(3413, 3, 18, 1.8))
        for q in range(2):
            c, m = strewn(n, n, 170 - 18 * q, 170 - 18 * q, 3440 + 9 * q, ['#7c8a45', '#939c55', '#68773a', '#a8a868'], 0.70 * g, 1.1); T = over(T, c, m * 0.62)
        return laid(T, A)
    # springs: the crust stained in broad fans; and on its slopes shallow round basins, each a step below the last
    slope = 9.0 * f(3504, 2, 6, 2.3) + 0.8 * f(3505, 6, 24, 1.9)
    where = smoothstep(0.3, 1.1, f(3506, 2, 9, 1.9))
    H, ID, D = basins(slope, 3507, 900, 18, 62, where, 0.35)
    on = ID >= 0; tone = np.random.default_rng(3508).uniform(-1, 1, 2600)[np.maximum(ID, 0)]
    rim = on * np.exp(-(D / 2.6) ** 2); H = H + 0.8 * blur_wrap(rim, 0.9)
    under = np.clip(blur_wrap(np.roll(np.roll(rim, 4, 0), 1, 1), 3.0), 0, 1)                                    # (what runs over the lip stains the step below it)
    st, ru, wh = f(3509, 2, 14, 1.9) + 0.18 * f(3515, 16, 120, 1.3), f(3511, 3, 14, 1.9) + 0.18 * f(3512, 18, 140, 1.1), f(3510, 2, 9, 1.9)
    T = over(T, C('#e4dabd'), smoothstep(-0.6, 1.7, wh) * 0.72)                                                # white sinter
    T = over(T, C('#c4943f'), smoothstep(0.2, 1.8, st) * 0.72)                                                 # ochre
    T = over(T, C('#a5623a'), smoothstep(0.7, 2.1, ru) * 0.66)                                                 # rust
    T = over(T, C('#998f79'), smoothstep(0.8, 2.3, f(3513, 3, 14, 1.9)) * 0.42)                                # grey mud
    T = over(T, mix(C('#b19768'), C('#d8cba6'), np.clip(0.5 + 0.5 * tone, 0, 1)), on * 0.55)
    T = over(T, C('#a9723f'), under * 0.75 * (1 - rim)); T = over(T, C('#f1e8d0'), rim * 0.12)
    lit = np.tanh((relief(normals_from_height(blur_wrap(H, 1.0)), 225, 45) - 1) / 0.6)
    T = mix(T, C('#fbf4e2'), np.clip(lit, 0, 1) * 0.50); T = mix(T, C('#735a3b'), np.clip(-lit, 0, 1) * 0.62)
    where = blur_wrap(on.astype(float), 3)
    # runnels: threads of water that wander down over the crust, dark and wet with a glint, rust along their banks
    w = np.abs(f(3520, 2, 7, 2.2) + 0.04 * f(3521, 14, 70, 1.6)) * (1 + 0.4 * f(3524, 4, 20)); on = smoothstep(0.1, 0.8, f(3522, 2, 7)) * (1 - where)
    T = over(T, C('#a8703f'), (1 - smoothstep(0.02, 0.11, w)) * on * 0.45)
    T = over(T, C('#5a7f73'), (1 - smoothstep(0.012, 0.030, w)) * on * 0.72)
    T = over(T, C('#cfe8dc'), (1 - smoothstep(0.0, 0.012, w)) * on * smoothstep(0.0, 1.0, f(3523, 20, 120, 1.0)) * 0.6)
    T = T * (np.asarray(A) / T.mean((0, 1)))[None, None] ** 0.5
    return laid(T, A)


# ------------------------------------------------------------------ rock from above (1024 over 8 x 8 tiles)

def crag(b):
    n = 1024
    f = lambda s, lo, hi, beta=1.6, an=(1, 1), ang=0.0: fbm(n, s, lo, hi, beta=beta, aniso=an, angle=ang)
    w1 = lambda s, k=7: (k * f(s, 5, 40), k * f(s + 1, 5, 40)); w2 = lambda s, k=1.5: (k * f(s, 14, 120, 1.2), k * f(s + 1, 14, 120, 1.2))
    rng = np.random.default_rng(4000 + BIOMES.index(b))
    if b in ('polar', 'autumn'):
        P = b == 'polar'; s0 = 4100 if P else 4200
        # polar: split by frost along straight joints into plates and splinters; autumn: old stone in worn blocks
        a, ea, _ = facets(n, n, 6, 7, s0 + 10, 50 if P else 38, 26 if P else 22, w1(s0 + 1, 4 if P else 9))
        c, ec, ic = facets(n, n, 14, 19, s0 + 11, 30 if P else 20, 13 if P else 12, w1(s0 + 1, 4 if P else 9))
        d, ed, _ = facets(n, n, 34, 46, s0 + 12, 6.5, 3.0, w2(s0 + 3))
        g, eg, _ = facets(n, n, 88, 104, s0 + 13, 1.5, 0.7, w2(s0 + 3))
        H = a + c + d + g + 0.7 * f(s0 + 14, 40, 300, 1.0) + 9 * f(s0 + 15, 2, 10, 1.8)
        cr = smoothstep(-0.5, 1.0, f(s0 + 16, 4, 20))
        ck = 0.42 if P else 1.0
        H -= ck * 9 * cr * (1 - smoothstep(0.0, 0.08, ea)) + ck * 5 * cr * (1 - smoothstep(0.0, 0.09, ec)) + 1.2 * (1 - smoothstep(0, 0.10, ed))
        H = blur_wrap(H, 0.8 if P else 1.2)
        H2, m = filled(H, 15 if P else 11, -3.6 if P else -7.0, (4.2 if P else 3.6) * f(s0 + 17, 3, 14, 1.9) + (0.2 if P else 0.7) * f(s0 + 18, 20, 90, 1.4), 4.5 if P else 0.0)
        base = mix(C('#5a6878'), C('#8f9fb1'), smoothstep(-1.4, 1.4, f(s0 + 20, 4, 60, 1.7))) if P else mix(C('#686156'), C('#a49a8b'), smoothstep(-1.4, 1.4, f(s0 + 20, 4, 60, 1.7)))
        if P: base = over(base, C('#6f665f'), smoothstep(0.7, 1.9, f(s0 + 21, 5, 60)) * 0.45)
        else: base = over(base, C('#6d5640'), smoothstep(0.5, 1.8, f(s0 + 21, 5, 60)) * 0.5)
        base = base * (0.84 + 0.30 * rng.uniform(0, 1, 14 * 19)[ic])[..., None] * (1 + 0.06 * f(s0 + 23, 90, 400, 0.5))[..., None]
        Nn, lit, sh, ao = lights(H2)
        if P: ao = ao * (1 - 0.75 * blur_wrap(m, 1.5))
        col = base * (0.24 + 1.04 * lit * (0.34 + 0.66 * sh))[..., None] * (1 - 0.62 * ao)[..., None]
        up = smoothstep(0.82, 0.98, blur_wrap(Nn[..., 2], 2))
        if P:
            dust = smoothstep(0.45, 1.05, up + 0.22 * f(s0 + 25, 6, 40, 1.7) - 0.10) * 0.45                     # (dusted where it lies flat)
            snow = mix(C('#7f97b6'), C('#f3f7fb'), np.clip(0.12 + 1.02 * lit * (0.45 + 0.55 * sh) , 0, 1)) * (1 - 0.10 * ao)[..., None]
            ice = smoothstep(1.2, 1.7, f(s0 + 26, 4, 24)) * (1 - m); col = over(col, C('#86abc6') * (0.42 + 0.85 * lit)[..., None], ice * 0.55)   # (blue ice frozen in it)
            col = over(col, snow, np.clip(np.maximum(m, dust), 0, 1) * 0.96)
        else:
            mo = smoothstep(0.6, 1.6, f(s0 + 27, 4, 40) + 0.6 * (up - 0.5)) * (1 - m); col = over(col, mix(C('#4d5427'), C('#7d7c3c'), smoothstep(-1, 1.4, f(s0 + 28, 60, 300, 0.8))) * (0.42 + 0.72 * lit * sh)[..., None], mo * 0.66)
            lc, lh = leaves(n, n, 104, 104, s0 + 30, ['#a9552a', '#8b3a1e', '#c08738', '#7d4a28', '#b5682e', '#6b3d22', '#cf9d48', '#94502a'])
            ll = 0.50 + 0.52 * lambert(normals_from_height(H2 * 0.4 + lh * 1.2), 225, 46) * (0.45 + 0.55 * sh)
            col = over(col, lc * ll[..., None] * (1 - 0.35 * ao)[..., None], m * 0.94)
            c2, on = strewn(n, n, 84, 84, s0 + 33, ['#a5592a', '#b98639', '#8f3d20', '#9a6a38', '#c39a4c'], 0.02 + 0.30 * smoothstep(0.0, 2.0, f(s0 + 34, 3, 20)), 1.0)
            col = over(col, c2 * (0.45 + 0.68 * lit * sh)[..., None], on * 0.9)                                  # (single leaves on the stone)
        return col
    if b == 'savanna':
        # a kopje: boulders weathered round, heaped on one another, dry grass and dark clefts between
        H, who = heap(n, 4310, ((150, 46, 84, 0), (420, 20, 44, 10), (900, 9, 20, 14)))
        seam = blur_wrap(((who != np.roll(who, 1, 0)) | (who != np.roll(who, 1, 1))).astype(float), 2.2) * 4.5       # (the cleft where two lie together)
        p1, _, _ = facets(n, n, 24, 26, 4314, 9.5, 4.5, w1(4315, 6)); p2, _, _ = facets(n, n, 70, 74, 4316, 2.6, 1.3, w2(4303, 2))
        H = blur_wrap(H + p1 + p2, 1.1) - 6.5 * np.clip(seam, 0, 1.2) + 0.30 * f(4305, 30, 200, 1.1) + 1.8 * f(4306, 6, 30, 1.8)
        a, ea, _ = facets(n, n, 9, 10, 4313, 0, 0, w1(4307, 12)); H -= 5 * (1 - smoothstep(0.0, 0.030, ea)) * smoothstep(0.4, 1.3, f(4308, 3, 14))   # (split boulders)
        H2, m = filled(H, 16, -13.0, 3.0 * f(4309, 4, 24, 1.6))
        tone = np.random.default_rng(4320).uniform(0, 1, 1500)[who]
        base = mix(C('#8a5a38'), C('#c08a58'), np.clip(0.5 + 0.26 * f(4321, 3, 50, 1.7) + 0.5 * (tone - 0.5), 0, 1))
        base = over(base, C('#cfa577'), smoothstep(0.6, 1.9, f(4322, 5, 60)) * 0.45)                              # sun-bleached
        base = over(base, C('#4f3526'), smoothstep(0.5, 1.8, f(4323, 8, 80, 1.4, (1, 0.35), 0.9)) * 0.60)          # dark stains run down them
        base = over(base, C('#a9843a'), smoothstep(1.3, 1.9, f(4324, 8, 90, 1.4)) * 0.45)                         # lichen
        base = base * (1 + 0.055 * f(4325, 70, 400, 0.5))[..., None]
        Nn, lit, sh, ao = lights(H2, 0.60, 42, 40, 42, 0.035, 0.10)
        col = base * (0.24 + 1.06 * lit * (0.32 + 0.68 * sh))[..., None] * (1 - 0.72 * ao)[..., None]
        g = combed(n, 4330, 40, 260, 6, (-0.4, -0.9, -1.4), f(4334, 4, 14), 0.6)
        gc = mix(C('#7d6231'), C('#d0ad66'), np.clip(0.5 + 0.24 * g, 0, 1)) * (0.42 + 0.68 * sh)[..., None] * (1 - 0.45 * ao)[..., None]
        return over(col, gc, m * 0.90)
    if b == 'tropical':
        # raised reef: pale limestone, blocky at large, eaten by rain and spray into pits, runnels and blades
        a, ea, _ = facets(n, n, 6, 7, 4410, 26, 20, w1(4401, 10)); c, ec, ic = facets(n, n, 15, 17, 4411, 15, 9, w1(4401, 10))
        H = a + c + 8 * f(4402, 2, 10, 1.8) + 5.0 * (1 - np.abs(f(4403, 9, 60, 1.5))) + 2.6 * (1 - np.abs(f(4404, 26, 140, 1.3)))
        H -= 7 * (1 - smoothstep(0, 0.09, ea)) + 4 * (1 - smoothstep(0, 0.10, ec))
        pit = np.zeros((n, n))
        for gx, dep, sz, s1 in ((20, 15, 0.46, 4420), (44, 8, 0.44, 4421), (100, 3.4, 0.46, 4422)):
            F1, _, ID, _, _ = cells(n, n, gx, gx, s1, 0.9, w2(4405, 4)); r = np.random.default_rng(s1).uniform(0, 1, gx * gx)[ID]
            p = smoothstep(sz * (0.55 + 0.45 * r), sz * 0.25 * r, F1) * (r > 0.34); H = H - dep * (0.4 + 0.6 * r) * p; pit = np.maximum(pit, p * min(1, dep / 9))
        H = blur_wrap(H, 0.9)
        H2, m = filled(H, 14, -11.0, 3.6 * f(4406, 3, 18, 1.8))
        base = mix(C('#b5ac92'), C('#e6decb'), smoothstep(-1.4, 1.4, f(4430, 4, 60, 1.7)))
        base = over(base, C('#a8a08a'), smoothstep(0.4, 1.7, f(4431, 5, 60)) * 0.42)                               # grey with old weed
        base = over(base, C('#bfa27a'), smoothstep(0.9, 2.0, f(4432, 5, 60)) * 0.45)
        base = base * (0.88 + 0.22 * rng.uniform(0, 1, 15 * 17)[ic])[..., None] * (1 + 0.05 * f(4433, 90, 400, 0.5))[..., None]
        Nn, lit, sh, ao = lights(H2)
        col = base * (0.36 + 1.02 * lit * (0.40 + 0.60 * sh))[..., None] * (1 - 0.56 * ao)[..., None]
        col = over(col, C('#4a4434'), pit * (1 - m) * 0.34)
        gr = smoothstep(1.5, 2.3, f(4434, 4, 40) + 0.4 * (1 - smoothstep(0, 0.2, ec))) * (1 - m)
        col = over(col, mix(C('#62693a'), C('#96995a'), smoothstep(-1.2, 1.4, f(4435, 60, 300, 0.8))) * (0.42 + 0.70 * lit * sh)[..., None], gr * 0.62)
        sand = C('#dccba4') * (0.42 + 0.62 * lit * (0.45 + 0.55 * sh))[..., None]
        return over(col, sand, m * 0.92)
    # springs: travertine built up by the water: heaped terraces of round basins, their fronts hung with stained flowstone
    h = 46 * f(4501, 2, 5, 2.4) + 13 * f(4502, 5, 16, 2.0)
    H, i1, D1 = basins(h, 4510, 420, 34, 105, np.ones((n, n)), 1.0)
    H, i2, D2 = basins(H, 4511, 1900, 9, 34, smoothstep(-0.6, 0.8, f(4503, 3, 12)), 2.2)
    on = i2 >= 0; D = np.where(on, D2, D1); tone = np.random.default_rng(4512).uniform(-1, 1, 3000)[np.where(on, 600 + i2, i1 + 1)]
    rim = np.exp(-(D / 3.6) ** 2)
    H = H + 2.6 * blur_wrap(rim, 0.9); lip = blur_wrap(H, 1.0)
    H = blur_wrap(H, 1.0) + 0.40 * f(4506, 30, 260, 1.0) + 0.9 * f(4507, 9, 50, 1.6)
    Nn, lit, sh, ao = lights(H, 0.62, 44, 34, 38, 0.075, 0.12)
    under = np.clip(blur_wrap(np.roll(rim, 6, 0), 4.0) * 1.6, 0, 1); steep = np.maximum(smoothstep(0.93, 0.66, blur_wrap(Nn[..., 2], 1.4)), under)
    st = f(4520, 3, 26) + 0.5 * f(4521, 14, 160, 1.1)
    base = mix(C('#b39d72'), C('#e6d8b4'), np.clip(0.5 + 0.35 * tone + 0.12 * f(4522, 10, 80), 0, 1))
    base = over(base, C('#8f8574'), smoothstep(0.4, 1.8, f(4523, 4, 40)) * 0.55)
    run = mix(C('#b9782f'), C('#8a4a27'), smoothstep(-0.9, 1.0, st)); run = over(run, C('#d9c79c'), smoothstep(0.7, 1.7, f(4524, 5, 60)) * 0.6)
    base = over(base, run, np.clip(0.95 * steep + 0.55 * smoothstep(0.2, 1.6, st), 0, 1) * 0.86)
    base = over(base, C('#efe6cc'), rim * 0.72)
    base = base * (1 + 0.05 * f(4525, 90, 400, 0.5))[..., None]
    return base * (0.28 + 1.02 * lit * (0.36 + 0.64 * sh))[..., None] * (1 - 0.56 * ao)[..., None]


# ------------------------------------------------------------------ the cliffs (1536 px over 16 tiles)

def tiers(h_px, seed, low):
    """The Steamwells' face, RGBA: travertine in tiers. Round basins one below the other, each a flat pale floor with a white lip, and
    from the lip a curtain of flowstone hanging, fluted, stained where the water runs, tapering to the tier below."""
    SS = 2; w, h = 1536 * SS, h_px * SS; rng = np.random.default_rng(seed)
    F = lambda s, lo, hi, beta=1.6, an=(1, 1): fbm(w, seed + s, lo, hi, beta=beta, aniso=an, ny=h)
    ys, xs = np.mgrid[0:h, 0:w] / float(SS)
    ochre, rust, grey, run = F(1, 4, 30, 1.7, (1, 0.6)), F(2, 5, 50, 1.6, (1, 0.35)), F(3, 4, 30, 1.7), F(4, 40, 300, 1.0, (1, 0.05)); grain = F(5, 90, 700, 0.7)
    stone = over(over(over(np.ones((h, w, 3)) * C('#d9c9a2'), C('#c2924c'), smoothstep(-0.3, 1.5, ochre + 0.25 * run) * 0.72), C('#a05c33'), smoothstep(0.35, 1.8, rust + 0.35 * run) * 0.74), C('#93897a'), smoothstep(0.9, 2.0, grey) * 0.42)
    stone = stone * (1 + 0.05 * grain + 0.05 * run)[..., None]
    col = stone * (0.60 + 0.07 * run)[..., None]                                                    # what is seen between them, in shade
    foot_ = h_px + 6; n = 400 if not low else 215; q = ((np.arange(n) + rng.uniform(0, 1, n)) / n) ** (1.25 if low else 1.0); Y = RIM + 1 + q * (foot_ - RIM - 6)
    for i in range(n):
        x0, y0 = rng.uniform(0, 1536), Y[i]; a = (10 + 40 * rng.uniform() ** 2.2) * (0.78 if low else 1.0); e = 0.9 + 0.066 * a                       # (half its width; how deep its floor looks from here)
        L = (26 + 0.9 * a) * rng.uniform(0.8, 1.4) * (0.7 if low else 1.0); xi = np.arange(int((x0 - a - 9) * SS), int((x0 + a + 9) * SS)); y1, y2 = int(max(0, (y0 - e - 3) * SS)), int(min(h, (y0 + e + L + 8) * SS))
        if y2 <= y1 + 2: continue
        X = xi[None] / float(SS) - x0; Yp = np.arange(y1, y2)[:, None] / float(SS) - y0; ii = (slice(y1, y2),); jx = xi % w
        g = rng.uniform(-1, 1, 6); lobe = 1 + 0.30 * np.sin(4 * X / a + 3 * g[0]) + 0.22 * np.sin(9 * X / a + 3 * g[1])                              # (its lip in scallops)
        u = X / a; arc = np.sqrt(np.clip(1 - u ** 2, 0, 1)); lipy = e * arc * lobe                                                              # the near edge of its floor
        t = np.clip((Yp - lipy) / L, 0, 1.2); th_ = np.arcsin(np.clip(u, -1, 1)); fl = np.sin(th_ * (5 + 0.42 * a) + 4 * g[2]) * 0.5 + np.sin(th_ * (11 + 0.7 * a) + 4 * g[3] + 1.3 * t) * 0.5
        end = 1 - 0.20 * (1 - arc) - 0.16 * (0.5 - 0.5 * fl)                                                                             # (the curtain's foot: longer and shorter by its flutes)
        wide = a * (1 - 0.16 * np.clip(t, 0, 1) ** 1.4)
        mb = np.clip((wide - np.abs(X)) * SS * 0.7 + 0.5, 0, 1) * (Yp >= lipy - 0.6) * np.clip((end - t) * L * SS * 0.5 + 0.5, 0, 1); mt = np.clip((1 - np.hypot(u / 1.0, Yp / np.maximum(e * lobe, 0.5))) * a * 0.55 * SS, 0, 1)
        c0 = col[y1:y2][:, jx]; s0 = stone[y1:y2][:, jx]
        both = np.maximum(mb, mt); sd = np.zeros_like(both); sd[5:, 5:] = both[:-5, :-5]; shd = ndimage.gaussian_filter(sd, 2.0 * SS, mode='constant'); c0 = c0 * (1 - 0.46 * shd * (1 - both))[..., None]
        nx = np.sin(th_); lit = np.clip(0.56 - 0.40 * nx - 0.20 * nx ** 2 + 0.17 * fl * (0.5 + 0.5 * arc), 0.08, 1.15) * (1.12 - 0.72 * np.clip(t, 0, 1) ** 0.8)
        body = s0 * (0.27 + 1.20 * lit)[..., None] * (0.86 + 0.22 * rng.uniform())
        c0 = over(c0, body, mb)
        pool = rng.uniform() < 0.34 and a > 18; floor = mix(s0, np.ones(s0.shape) * C('#e9dfc4'), np.clip(0.50 + 0.35 * (Yp / e) - 0.15 * u, 0, 1)) * (0.88 + 0.05 * g[4])
        if pool: floor = over(floor, C('#6d9c92'), smoothstep(0.95, 0.55, np.hypot(u, Yp / np.maximum(e, 0.5))) * 0.70)
        c0 = over(c0, floor, mt * 0.96)
        rimm = np.exp(-((Yp - lipy) / 0.95) ** 2) * (np.abs(u) < 1) * (0.35 + 0.65 * arc); c0 = over(c0, C('#fbf4e2'), rimm * 0.66)
        r2 = col[y1:y2]; r2[:, jx] = c0
    down = np.clip((ys - RIM) / (h_px - RIM), 0, 1); rim = RIM - 2.0 - 0.8 * fbm(w, seed + 30, 8, 50, beta=1.5, ny=64)[0]; dy = ys - rim[None]
    m_ = col.mean(-1, keepdims=True); col = np.clip(m_ + (col - m_) * 1.32, 0, 1) * (0.80 if low else 0.94)          # (stronger stains, and darker than the ground above and below)
    col = col * (1 - 0.34 * np.exp(-((dy - 6) / 5.0) ** 2))[..., None]
    col = over(col, C('#f3ead0') * (1 + 0.03 * grain)[..., None], (1 - smoothstep(1.6, 4.6, dy)) * 0.85)
    if not low: col = col * (1 - 0.34 * smoothstep(0.55, 1.0, down))[..., None]
    return ds_rgba(np.concatenate([np.clip(col, 0, 1), smoothstep(-0.7, 0.7, dy)[..., None]], -1), SS)


def face(b, h_px, seed, low):
    """One rock face, RGBA, h_px tall with its crest, in the biome's own stone and with its own ground hanging over the edge."""
    if b == 'springs': return tiers(h_px, seed, low)
    SS = 2; w, h = 1536 * SS, h_px * SS
    F = lambda s, lo, hi, beta=1.6, an=(1, 1): fbm(w, seed + s, lo, hi, beta=beta, aniso=an, ny=h)
    ys, xs = np.mgrid[0:h, 0:w] / float(SS); X = xs[0]
    rng = np.random.default_rng(seed); wave = lambda s, lo, hi, beta=1.3: fbm(w, seed + s, lo, hi, beta=beta, ny=64)[0]
    k = {'polar': dict(gx=34, bend=(4, 1.6), th=(12, 42), off=0.45, big=8, blk=6.0, hard=6, fa=(70, 6.0, 3.6), crack=9),
         'autumn': dict(gx=26, bend=(6, 2.2), th=(10, 34), off=0.5, big=7, blk=4.4, hard=8, fa=(76, 5.0, 3.0), crack=8),
         'savanna': dict(gx=17, bend=(3.4, 1.0), th=(16, 46), off=0.6, big=9, blk=3.4, hard=13, fa=(60, 3.4, 1.6), crack=7),
         'tropical': dict(gx=17, bend=(6, 2.4), th=(22, 64), off=0.5, big=15, blk=7.0, hard=7, fa=(56, 4.6, 2.6), crack=7)}[b]
    tc = lambda c, amt, m: over(col, C(c) if isinstance(c, str) else c, np.clip(m, 0, 1) * amt)
    bend = k['bend'][0] * F(1, 3, 16, 1.8) + k['bend'][1] * F(2, 20, 90, 1.4); y = ys + bend
    th = k['th'][0] + (k['th'][1] - k['th'][0]) * rng.uniform(0, 1, 40) ** 1.5
    if low: th = th * 0.62
    top = np.concatenate([[-24], -24 + np.cumsum(th)]); lay = np.clip(np.searchsorted(top, y, side='right') - 1, 0, len(th) - 1); yb = (y - top[lay]) / th[lay]
    hard = rng.uniform(0, 1, len(th)); gx = int(k['gx'] * (1.35 if low else 1))
    u = ((xs + 5 * F(3, 12, 80, 1.4)) / 1536 * gx + (rng.uniform(0, 1, len(th)) * k['off'])[lay]) % gx; jit = rng.uniform(-0.34, 0.34, gx)
    c = np.floor(u).astype(int); fr = u - c; col_id = np.where(fr < 0.5 + jit[c], c, c + 1) % gx
    e = np.abs(fr - 0.5 - jit[c]) * 1536 / gx; cl = rng.uniform(0, 1, gx)[c % gx]
    big = np.cumsum(rng.normal(0, 1, gx)); big = big - np.linspace(big[0], big[-1], gx); big = big / (np.abs(big).max() + 1e-6)
    blk = rng.uniform(-1, 1, (len(th), gx))[lay, col_id]
    H = k['big'] * big[col_id] + k['blk'] * blk + k['hard'] * (hard[lay] - 0.5)
    if b == 'savanna': H = H + 7.5 * np.sqrt(np.clip(1 - (2 * np.clip(yb, 0, 1) - 1) ** 2, 0, 1)) * (0.4 + 0.6 * hard[lay]) + 3.4 * np.sqrt(np.clip(1 - (1 - np.clip(e / 13, 0, 1)) ** 2, 0, 1))   # (worn round, bed by bed)
    else: H = H + 2.6 * np.clip(1 - np.abs(yb - 0.42) * 1.9, 0, 1)
    fa = k['fa']; a, ea, _ = facets(w, h, fa[0], max(3, int(fa[0] * h / w)), seed + 11, fa[1], fa[2], (5 * F(5, 10, 60), 5 * F(6, 10, 60)))
    a2, _, _ = facets(w, h, 250, max(8, int(250 * h / w)), seed + 12, 1.3, 0.8); H = H + a + a2 + 0.8 * F(7, 40, 400, 1.0)
    H -= k['crack'] * (0.30 + 0.70 * (cl > 0.60)) * (1 - smoothstep(0.4, 3.2 + 2.6 * (cl > 0.8), e)); H -= 3.0 * (1 - smoothstep(0.0, 0.16, yb)) * (0.4 + 0.6 * hard[lay])
    if b == 'tropical':                                                              # eaten into holes and hung with drips; undercut at the foot
        pits = np.zeros((h, w))
        for g2, dep, sz, s1 in ((46, 9, 0.40, 61), (120, 3.6, 0.42, 62), (300, 1.1, 0.46, 63)):
            F1, _, ID, _, _ = cells(w, h, g2, max(3, int(g2 * h / w * 0.75)), seed + s1, 0.9, (5 * F(64, 10, 90), 5 * F(65, 10, 90))); r = np.random.default_rng(seed + s1).uniform(0, 1, ID.max() + 1)[ID]
            p = smoothstep(sz * (0.5 + 0.5 * r), sz * 0.2 * r, F1) * (r > 0.46); H = H - dep * (0.4 + 0.6 * r) * p; pits = np.maximum(pits, p * min(1, dep / 7))
        H = H + 1.6 * F(66, 16, 90, 1.5, (1, 0.16))
    H = ndimage.gaussian_filter(H, 0.8 * SS, mode=('nearest', 'wrap')) * SS
    gxn = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * 0.5; gyn = np.gradient(H, axis=0)
    Nn = np.stack([-gxn, -gyn, np.ones_like(H) * 1.15], -1); Nn /= np.linalg.norm(Nn, axis=-1, keepdims=True)
    lit = np.clip((Nn * np.array([-0.52, -0.62, 0.59])).sum(-1), 0, 1)
    bl = lambda r: ndimage.gaussian_filter(H, r * SS, mode=('nearest', 'wrap'))
    ao = np.clip(np.clip((bl(3) - H) * 0.12 / SS, 0, 1) + np.clip((bl(10) - H) * 0.05 / SS, 0, 1), 0, 1)
    occ = np.zeros_like(H)
    for q in range(1, 15):
        o = np.roll(H, q * SS // 2, 1); o = np.concatenate([np.repeat(o[:1], q * SS // 2 + 1, 0), o])[:h]; occ = np.maximum(occ, o - H - q * SS * 0.62)
    sh = 1 - smoothstep(0, 3 * SS, occ); up = smoothstep(0.30, 0.72, -Nn[..., 1])
    blkt = rng.uniform(0, 1, (64, 64))[lay % 64, col_id % 64]; streak = lambda s, lo, hi: smoothstep(lo, hi, F(s, 10, 120, 1.3, (1, 0.09)))
    down = np.clip((ys - RIM) / (h_px - RIM), 0, 1)
    if b == 'polar':
        base = mix(C('#566576'), C('#93a4b6'), smoothstep(-1.4, 1.5, F(20, 6, 90, 1.5))) * (0.84 + 0.30 * blkt)[..., None]
        col = base; col = tc('#384554', 0.45, streak(21, 0.7, 1.9)); col = tc('#776d66', 0.35, smoothstep(1.0, 2.0, F(22, 8, 80, 1.4)))
    elif b == 'autumn':
        base = mix(C('#746b5e'), C('#b3a795'), smoothstep(-1.4, 1.5, F(20, 6, 90, 1.5))) * (0.84 + 0.30 * blkt)[..., None]
        col = base; col = tc('#322a22', 0.48, streak(21, 0.6, 1.8)); col = tc('#7d5b3c', 0.45, smoothstep(0.8, 1.9, F(22, 8, 80, 1.4)))
    elif b == 'savanna':
        pal = np.array([C(q) for q in ('#b57a48', '#c99259', '#9d6239', '#d6a66c', '#b8814e', '#8c5533', '#c08a54', '#a86d40')])
        base = mix(pal[rng.integers(0, 8, len(th))][lay], C('#bb8450'), 0.40) * (0.90 + 0.2 * blkt)[..., None]
        col = base; col = tc('#d9b684', 0.40, smoothstep(0.6, 1.9, F(22, 8, 60, 1.5))); col = tc('#43291b', 0.55, streak(21, 0.6, 1.8) * smoothstep(0.03, 0.3, down))
    elif b == 'tropical':
        base = mix(C('#c6baa0'), C('#efe7d2'), smoothstep(-1.4, 1.5, F(20, 6, 90, 1.5))) * (0.88 + 0.22 * blkt)[..., None]
        col = base; col = tc('#7d7560', 0.42, streak(21, 0.6, 1.9)); col = tc('#c49e6f', 0.40, smoothstep(0.9, 2.0, F(22, 8, 80, 1.4))); col = tc('#4b4a3a', 0.55, smoothstep(0.62, 1.0, down + 0.05 * F(23, 6, 60)) * (0 if low else 1))   # (dark with weed at the foot)
        col = tc('#3b372b', 0.45, pits)
    col = col * (1 + 0.06 * F(25, 90, 700, 0.6))[..., None]
    col = col * (0.30 + 1.05 * lit * (0.36 + 0.64 * sh))[..., None] * (1 - 0.66 * ao)[..., None]
    shine = lit * (0.45 + 0.55 * sh)
    # what lies on the ledges
    if b == 'polar':
        si = smoothstep(0.9, 1.5, F(40, 5, 26, 1.7, (1, 0.45)) - 0.5 * down)                                    # seeps frozen on the face, ribbed like curtains
        rib = np.clip(0.5 + 0.30 * F(41, 60, 260, 0.9, (1, 0.03)) + 0.35 * (lit - 0.55), 0, 1); col = over(col, mix(C('#6d97b7'), C('#e2f0f7'), rib), si * 0.80)
        sm = np.clip(up * smoothstep(-0.9, 0.5, F(42, 8, 60)) * 1.15, 0, 1); col = over(col, mix(C('#9fb4cc'), C('#f4f8fc'), np.clip(0.2 + 0.95 * shine, 0, 1)), sm * 0.95)
    elif b == 'autumn':
        lc, _ = leaves(w, h, 340, int(340 * h / w), seed + 43, ['#a9552a', '#8b3a1e', '#c08738', '#7d4a28', '#b5682e', '#cf9d48', '#6b3d22']); m = np.clip(up * smoothstep(-0.7, 0.7, F(44, 8, 60)), 0, 1)
        col = over(col, lc * (0.5 + 0.6 * shine)[..., None], m * 0.92)
        mo = smoothstep(1.0, 1.8, F(45, 5, 50) - 0.5 * down); col = over(col, mix(C('#4a5024'), C('#7f7e3e'), smoothstep(-1.2, 1.5, F(46, 80, 500, 0.8))) * (0.42 + 0.72 * shine)[..., None], mo * 0.62)
    elif b == 'savanna': col = over(col, C('#d2ab75') * (0.55 + 0.55 * shine)[..., None], up * 0.45 * smoothstep(-0.9, 0.8, F(44, 10, 80)))
    elif b == 'tropical':
        col = over(col, C('#e6d8b6') * (0.52 + 0.55 * shine)[..., None], up * 0.50 * smoothstep(-0.6, 0.9, F(44, 10, 80)))
        mo = smoothstep(1.2, 1.9, F(45, 6, 60) - 0.7 * down); col = over(col, mix(C('#5e6a31'), C('#97a050'), smoothstep(-1.2, 1.5, F(46, 80, 500, 0.8))) * (0.42 + 0.72 * shine)[..., None], mo * 0.62)
    # the crest: the ground lying over the edge
    if b == 'polar':
        lobe = 7.0 + 3.4 * np.clip(wave(50, 14, 60, 1.5), -1.2, 2.2) + 1.2 * wave(51, 60, 220)                   # (a cornice of snow, its under-edge in soft lobes)
        rim = np.full(w, 2.2) + 0.7 * wave(52, 10, 60, 1.6)
        t = (ys - rim[None]) / np.maximum(lobe, 3)[None]; al = smoothstep(-0.7, 0.7, ys - rim[None])
        sc = mix(C('#f7fafd'), C('#a9bed6'), smoothstep(0.25, 1.05, t)); sc = sc * (1 + 0.012 * F(53, 60, 400, 0.6))[..., None]
        edge = rim + np.maximum(lobe, 3); d = ys - edge[None]
        col = over(col, C('#1b2a3b'), smoothstep(-0.5, 0.8, d) * (1 - smoothstep(0.8, 8.5, d)) * 0.62)          # its shade
        # icicles, in rows, long ones among short
        ic = np.zeros((h, w)); hue = np.zeros((h, w)); thick = wave(54, 10, 50, 1.4)
        for q in range(300):
            x = rng.uniform(0, 1536); g = thick[int(x * SS) % w]
            if rng.uniform() > 0.42 + 0.34 * g: continue
            L = (6 + 30 * rng.uniform() ** 2.6) * (0.72 if low else 1.25) * (0.8 + 0.3 * max(0, g)); W = 0.9 + 0.045 * L + rng.uniform(0, 0.5); e0 = edge[int(x * SS) % w] - 1.2
            dx = (X - x + 768) % 1536 - 768; j = np.nonzero(np.abs(dx) < W + 1)[0]; Y = ys[:, j]; tt = (Y - e0) / L; hw = W * np.clip(1 - tt, 0, 1) ** 0.75
            m = np.clip((hw - np.abs(dx[j])[None]) * 1.6 + 0.3, 0, 1) * (tt >= 0) * (tt < 1); f0 = np.clip(0.62 - 0.55 * dx[j][None] / np.maximum(hw, 0.4), 0, 1)
            hue[:, j] = np.where(m > ic[:, j], f0, hue[:, j]); ic[:, j] = np.maximum(ic[:, j], m)
        col = over(col, mix(C('#7da6c6'), C('#f2f9fd'), hue), ic * 0.92)
        col = over(col, sc, 1 - smoothstep(-0.7, 0.6, d))
    else:
        rag = {'autumn': (4.6, 1.6), 'savanna': (3.6, 1.0), 'tropical': (3.8, 1.3)}[b]
        stp = rng.uniform(0, 1, 97)[col_id[RIM * SS] % 97] * rag[0] + rag[1] * wave(30, 30, 200, 1.2) + 1.4
        rim = RIM - stp; dy = ys - rim[None]; al = smoothstep(-0.7, 0.7, dy)
        if b == 'autumn':                                                                 # turf and leaves over the edge, roots hanging out
            drop = 5.5 + 4.2 * np.clip(wave(33, 24, 200, 1.0), -0.8, 2.4); lc, _ = leaves(w, h, 300, int(300 * h / w), seed + 60, ['#a9552a', '#97431f', '#c08738', '#8a5228', '#b5682e', '#cf9d48', '#6b4a26', '#5c5a2a'])
            for q in range(150):
                x = rng.uniform(0, 1536); L = rng.uniform(8, 24) * (0.7 if low else 1); wob = rng.uniform(-3, 3); dx = (X - x + 768) % 1536 - 768; j = np.nonzero(np.abs(dx) < 6)[0]
                tt = np.clip(dy[:, j] / L, 0, 1); m = np.clip(0.9 - np.abs(dx[j][None] - wob * tt ** 1.5) * 1.1, 0, 1) * (dy[:, j] > 0) * (dy[:, j] < L); col[:, j] = over(col[:, j], C('#4a3320') if q % 3 else C('#8a6a45'), m * 0.72)
            col = over(col, C('#1a100a'), smoothstep(drop - 0.4, drop + 1.2, dy) * (1 - smoothstep(drop + 1.2, drop + 6, dy)) * 0.5)
            col = over(col, lc * (1.08 - 0.045 * np.clip(dy, 0, 12))[..., None], (1 - smoothstep(drop - 1.0, drop + 1.4, dy)) * 0.95)
        elif b == 'savanna':                                                              # long dry grass leaning out over it
            drop = 4.2 + 1.0 * wave(33, 20, 120); g = F(34, 90, 700, 0.5, (1, 0.22)); tu = smoothstep(-0.5, 1.4, wave(35, 14, 70, 1.4))
            blade = drop + 9.0 * np.clip(0.5 * g + 0.3, 0, 1.2) * tu[None]
            col = over(col, C('#2a180d'), smoothstep(-0.4, 1.2, dy - drop) * (1 - smoothstep(1.2, 7, dy - drop)) * 0.45)
            col = over(col, mix(C('#96733a'), C('#e4c987'), np.clip(0.5 + 0.28 * g, 0, 1)) * (1.06 - 0.030 * np.clip(dy, 0, 14))[..., None], (1 - smoothstep(-0.9, 0.9, dy - blade)) * 0.95)
        elif b == 'tropical':                                                             # sand, and creeper trailing down
            cap = 1 - smoothstep(1.6, 5.0 + 1.6 * np.clip(wave(31, 20, 200, 1.2)[None], -1.4, 3), dy); col = over(col, mix(C('#d8c8a2'), C('#f1e7cc'), smoothstep(-1, 1, F(32, 60, 400, 0.8))), cap * 0.85)
            lc, _ = leaves(w, h, 420, int(420 * h / w), seed + 60, ['#6d7d38', '#8a994a', '#57682c', '#a0a85c', '#77883e']); drop = -6 + 15 * smoothstep(0.7, 2.0, wave(33, 10, 60, 1.4)) * (0.65 + 0.35 * np.clip(wave(36, 60, 300, 0.8), -1.5, 1.5)) * (1.0 if low else 1.7)
            col = over(col, lc * (1.0 - 0.02 * np.clip(dy, 0, 20))[..., None], (1 - smoothstep(-0.9, 0.9, dy - drop)) * (dy > 0) * 0.95)
    if not low: col = col * (1 - 0.36 * smoothstep(0.55, 1.0, down))[..., None]
    return ds_rgba(np.concatenate([np.clip(col, 0, 1), al[..., None]], -1), SS)


def lump(R, seed, b, cap=0.0, ss=4):
    """One stone from above, R px in radius, in the biome's own rock: broken (polar, autumn), worn round (savanna), eaten into holes
    (tropical) or built up in rings (springs); `cap`: snow, leaves or crust lying on it. RGBA with its soft shadow."""
    rng = np.random.default_rng(seed); pad = int(R * 1.9 + 5); S = 2 * pad * ss; ys, xs = (np.mgrid[0:S, 0:S] + 0.5) / ss - pad
    nz = lambda k: (lambda v: v / v.std())(ndimage.gaussian_filter(rng.normal(size=(S, S)), ss * k)); n1, n2, n3 = nz(0.8), nz(2.6), nz(max(1.2, R * 0.32))
    sq, an = rng.uniform(0.72, 1.0), rng.uniform(0, 3.14); X = np.cos(an) * xs + np.sin(an) * ys; Y = (-np.sin(an) * xs + np.cos(an) * ys) / sq
    if b in ('savanna', 'springs'):
        p = rng.uniform(1.9, 2.6); d = ((np.abs(X) ** p + np.abs(Y) ** p) ** (1 / p) / R) * (1 + 0.06 * np.sin(3 * np.arctan2(Y, X) + rng.uniform(0, 6)) + 0.035 * n3)
        zz = R * 0.72 * np.sign(1 - d) * np.abs(1 - np.clip(d, 0, 2) ** 2.3) ** 0.52
        if b == 'springs': st = R * 0.20 + 0.6; q = zz / st; zz = np.where(zz > 0, (np.floor(q) + smoothstep(0.0, 0.45, q - np.floor(q))) * st, zz)
        zz = zz + 0.05 * R ** 0.5 * n1 + 0.10 * R ** 0.5 * n2
    else:
        zz = np.full((S, S), 1e9); n = rng.integers(6, 10)
        for i in range(n):
            a = i / n * TAU + rng.uniform(-0.3, 0.3); el = rng.uniform(0.35, 1.15); zz = np.minimum(zz, (R * rng.uniform(0.82, 1.0) - X * np.cos(a) - Y * np.sin(a)) * np.tan(el))
        for i in range(3):
            a = rng.uniform(0, TAU); s = rng.uniform(0.02, 0.40); zz = np.minimum(zz, R * rng.uniform(0.50, 0.85) - (X * np.cos(a) + Y * np.sin(a)) * s)
        zz = zz + (0.09 if b != 'tropical' else 0.16) * R ** 0.5 * n1 + 0.20 * R ** 0.5 * n2
        if b == 'tropical': zz = zz - 0.42 * R ** 0.6 * smoothstep(0.7, 1.5, nz(max(0.7, R * 0.085)))
    m = np.clip(zz * 1.2 + 0.5, 0, 1); zs = ndimage.gaussian_filter(np.maximum(zz, 0), ss * 0.5); gy, gx = np.gradient(zs, 1 / ss)
    Nn = np.stack([-gx, -gy, np.ones_like(zs)], -1); Nn /= np.linalg.norm(Nn, axis=-1, keepdims=True); lit = np.clip((Nn * light_dir(225, 45)).sum(-1), 0, 1)
    p0, p1 = STONE[b][seed % len(STONE[b])]; c = mix(C(p0), C(p1), np.clip(0.5 + 0.20 * n2 + rng.uniform(-0.3, 0.3), 0, 1)) * (0.93 + 0.08 * n1)[..., None]
    if b == 'springs': c = over(c, C('#a4602f'), smoothstep(0.55, 0.05, zs / R) * 0.55)                                       # (rust at the foot)
    if b == 'savanna': c = over(c, C('#54382a'), smoothstep(0.6, 1.6, n3) * 0.35)
    col = c * (0.30 + 0.98 * lit)[..., None] * (0.70 + 0.30 * smoothstep(0, R * 0.45, zs))[..., None]
    if cap:
        g = smoothstep(0.15, 0.75, 0.42 * n3 + 2.4 * (Nn[..., 2] - 0.72) + (0.55 if b == 'polar' else 0.0)) * cap
        if b == 'polar': cc = mix(C('#93abc8'), C('#fbfdff'), np.clip(lit * 1.25 - 0.10, 0, 1))
        elif b == 'autumn': q = rng.integers(0, 5, (S // (3 * ss) + 2, S // (3 * ss) + 2)); cc = np.array([C(v) for v in ('#a9552a', '#c08738', '#7d4a28', '#5b6230', '#8f3d20')])[q[(ys * ss + S / 2).astype(int) // (3 * ss), (xs * ss + S / 2).astype(int) // (3 * ss)]] * (0.55 + 0.6 * lit)[..., None]
        elif b == 'tropical': cc = C('#e9ddbf') * (0.55 + 0.55 * lit)[..., None]
        elif b == 'springs': cc = C('#f0e8d2') * (0.55 + 0.55 * lit)[..., None]
        else: cc = C('#b59350') * (0.5 + 0.6 * lit)[..., None]
        col = over(col, cc, g)
    sa = np.zeros((S, S)); ms = (zz > 0).astype(float)                                                                          # its shadow, down and to the right
    for q in np.linspace(0.05, 0.75, 7):
        o = int(q * R * ss * 0.8); sa = np.maximum(sa, np.roll(np.roll(ms * (zz > q * R * 0.62), o, 1), int(o * 0.62), 0) * (1 - 0.4 * q))
    sa = ndimage.gaussian_filter(np.maximum(sa, 0.8 * np.roll(np.roll(ms, ss, 0), ss, 1)), ss * 0.8) * (0.52 if b != 'polar' else 0.60)
    out = np.zeros((S, S, 4)); out[..., :3] = C(SHADOW[b]) * (1 - m[..., None]) + col * m[..., None]; out[..., 3] = sa * (1 - m) + m
    return ds_rgba(np.clip(out, 0, 1), ss)


STONE = {'polar': [('#5b6979', '#9db0c3'), ('#4e5b6b', '#8595a8'), ('#6b7480', '#a9b6c4'), ('#665f5c', '#978f8a')],
         'autumn': [('#5f584d', '#9b9080'), ('#514a41', '#857b6d'), ('#6d6252', '#a8997f'), ('#565450', '#8c8a83')],
         'savanna': [('#9a6238', '#d09a62'), ('#875231', '#bb8450'), ('#a87245', '#dcae78'), ('#74482e', '#a97348')],
         'tropical': [('#a89e84', '#e3dac2'), ('#958c74', '#cfc5a9'), ('#b5a888', '#eee5cd'), ('#8a8573', '#bdb79f')],
         'springs': [('#a98a5a', '#e0cfa6'), ('#a0743f', '#d3ab66'), ('#9a917d', '#cfc5ab'), ('#8f5a34', '#c98d54')]}
SHADOW = {'polar': '#243a57', 'autumn': '#140b06', 'savanna': '#2a1709', 'tropical': '#3a2f1c', 'springs': '#33230f'}
ICE = [('#6f9dc0', '#dcedf6'), ('#86b0cc', '#eef8fc')]


def foot(b):
    """What lies along a cliff's foot, its line a third of the way down: heaped stones, and the ground banked up against the rock."""
    w, h = 1536, CLIFF_ROWS['foot'][1]; img = np.zeros((h, w, 4)); i0 = 5000 + 100 * BIOMES.index(b); rng = np.random.default_rng(i0)
    N1 = lambda s, lo, hi, beta=1.3: fbm(w, i0 + s, lo, hi, beta=beta, ny=64); heap_ = N1(1, 5, 40)[0]; ys, xs = np.mgrid[0:h, 0:w]
    lo, hi, op, wd = {'polar': ('#b3c5da', '#f3f7fb', 0.92, 0.26), 'autumn': ('#5b3a20', '#9a5f2e', 0.85, 0.20), 'savanna': ('#8a6233', '#cda468', 0.80, 0.17), 'tropical': ('#c3b088', '#efe4c8', 0.88, 0.22), 'springs': ('#a7793f', '#e2d4ae', 0.88, 0.22)}[b]
    d = (ys - h * 0.36) / (h * (wd + 0.10 * np.clip(heap_, -1, 2)))[None]
    a = smoothstep(1.0, 0.0, np.abs(d)) * (0.55 + 0.25 * smoothstep(-0.6, 1.2, N1(3, 60, 500, 0.6)[:h]))
    if b == 'polar': a = np.clip(smoothstep(-0.9, -0.2, d + 0.10 * N1(3, 20, 200)[:h]) * smoothstep(1.05, 0.2, d) * 1.1, 0, 1)
    tone = N1(4, 90, 700, 0.5)[:h]; c = mix(C(lo), C(hi), smoothstep(-1.2, 1.4, tone + (-0.9 * d if b == 'polar' else 0)))
    if b == 'autumn': lc, _ = leaves(w, h, 190, 7, i0 + 5, ['#a9552a', '#8b3a1e', '#c08738', '#7d4a28', '#b5682e', '#cf9d48', '#6b3d22']); c = mix(c, lc, 0.72)
    if b == 'springs': c = over(c, C('#97532b'), smoothstep(0.5, 1.6, N1(6, 10, 80)[:h]) * 0.6)
    img[..., :3] = c; img[..., 3] = np.clip(a, 0, 1) * op
    st = []; few = {'polar': 0.62, 'tropical': 0.80, 'springs': 0.62}.get(b, 0.95)
    for i in range(560):
        x = rng.uniform(0, w); k = heap_[int(x) % w]
        if rng.uniform() > few * (0.30 + 0.42 * k): continue
        R = 1.5 + 5.8 * rng.uniform() ** 2.5 * (1 + 0.35 * max(0, k)); st.append((h * 0.36 + rng.normal(0, 3.4 + 3.0 * max(0, k)) + (4.0 - R) * 0.5, x, R, i))
    for y, x, R, i in sorted(st):
        if R + 1 < y < h - 1.5 * R - 2:
            if b == 'polar' and i % 5 == 0: STONE['ice'] = ICE; SHADOW['ice'] = '#2c4a6b'; p = lump(R, i0 + 900 + i, 'ice', 0)
            else: p = lump(R, i0 + 900 + i, b, 0.95 if b == 'polar' else 0.7 if i % 3 == 0 else 0)
            put(img, p, x, y, True)
    return img


def cliff(b):
    s = 5600 + 1000 * BIOMES.index(b); img = np.zeros((360, 1536, 4))
    for k, g in (('tall', lambda h: face(b, h, s, False)), ('low', lambda h: face(b, h, s + 400, True)), ('foot', lambda h: foot(b))):
        y, h = CLIFF_ROWS[k]; img[y:y + h] = g(h)
    return img


# ------------------------------------------------------------------ the bits (8 x 4 cells of 80 px)

def tuft(img, x, y, rng, n, L, W, cs, flat=0.8, lean=0.0):
    """A tuft of grass or fern from above, its blades out from the middle, leaning a little with the wind."""
    for q in range(n):
        a = rng.uniform(0, TAU); l = rng.uniform(*L); c = C(cs[rng.integers(len(cs))]) * rng.uniform(0.85, 1.1)
        put(img, leaf_patch(l, W, a, c, c * 0.7, shadow=(1.6, 1.8), sh_op=0.36, curl=rng.uniform(-1, 1)), x + np.cos(a) * l * 0.42 + lean * l * 0.3 + rng.normal(0, 1.5), y + np.sin(a) * l * 0.42 * flat - lean * l * 0.3 + rng.normal(0, 1.5), False)


def bits(b):
    Z = 80; img = np.zeros((4 * Z, 8 * Z, 4)); i0 = 7000 + 200 * BIOMES.index(b); rng = np.random.default_rng(i0)
    STONE['ice'] = ICE; SHADOW['ice'] = '#2c4a6b'; at = lambda i, r: ((i + 0.5) * Z, (r + 0.5) * Z); N = rng.normal; U = rng.uniform
    capk = {'polar': 1.0, 'autumn': 0.8, 'savanna': 0.0, 'tropical': 0.6, 'springs': 0.6}[b]
    one = lambda R, k, x, y, cap=0.0, kind=b: put(img, lump(R, i0 + k, kind, cap), x, y, False)
    yy, xx = np.mgrid[0:Z, 0:Z] - Z / 2 + 0.5

    def ground_(i, r, c, a):                                                                   # something lying flat in cell (i, r)
        q = img[r * Z:(r + 1) * Z, i * Z:(i + 1) * Z]; q[..., :3] = c; q[..., 3] = np.clip(a, 0, 1)
    for i in range(8):
        x, y = at(i, 0); one(U(13, 21), i, x - 3, y - 3, capk if (b == 'polar' or i % 2) else 0)                                 # boulders
        if i % 3: one(U(4, 7), 20 + i, x + U(12, 18), y + U(6, 14), capk * (b == 'polar'))
        x, y = at(i, 1)
        for q in range(rng.integers(3, 7)):                                                                                       # stones
            ice = b == 'polar' and i % 4 == 3; one(U(3.2, 8.5), 40 + 9 * i + q, x + N(0, 10), y + N(0, 8), 0 if ice else capk * (b == 'polar' or q % 2), 'ice' if ice else b)
        x, y = at(i, 2); far = lambda v: np.clip(v, -26, 26)
        for q in range(rng.integers(9, 18) if b not in ('autumn', 'tropical') else rng.integers(3, 7)):                            # gravel
            one(U(1.3, 3.2), 120 + (20 * i + q) % 70, x + far(N(0, 12)), y + far(N(0, 9)))
        if b == 'autumn':                                                                                                          # fallen leaves, one tree's to a cell
            cs = (['#b5491f', '#93341a', '#c4642c', '#7d2c17'], ['#cf9d3e', '#b98430', '#dcb458', '#a5702a'], ['#a5622c', '#84491f', '#c08236', '#6d3f20'])[i % 3]
            for q in range(rng.integers(13, 24)):
                c = C(cs[rng.integers(4)]) * U(0.88, 1.1); L = U(6, 11); put(img, leaf_patch(L, L * U(0.42, 0.68), U(0, TAU), c, c * 0.66, shadow=(1.0, 1.2), sh_op=0.42, curl=U(-0.7, 0.7)), x + far(N(0, 12)), y + far(N(0, 10)), False)
        if b == 'tropical':                                                                                                        # shells
            for q in range(rng.integers(5, 10)):
                R = U(1.8, 3.8); a0 = U(0, TAU); S = 24; v, u = np.mgrid[0:S * 4, 0:S * 4] / 4 - S / 2 + 0.125; X, Y = np.cos(a0) * u + np.sin(a0) * v, -np.sin(a0) * u + np.cos(a0) * v
                an, d = np.arctan2(Y, X + R * 0.8), np.hypot(X + R * 0.8, Y) / (1.8 * R); m = np.clip((1 - d) * 6, 0, 1) * (np.abs(an) < 0.85); c = C(['#f7efe0', '#ecd3c0', '#dfa692', '#efe2c4', '#c98d74'][rng.integers(5)])
                p = np.zeros((S * 4, S * 4, 4)); sd = np.roll(m, 4, (0, 1)); p[..., :3] = C(SHADOW[b]); p[..., 3] = ndimage.gaussian_filter(sd, 2.5) * 0.45
                p = np.concatenate([p[..., :3] * (1 - m[..., None]) + (c * (0.80 + 0.22 * np.cos(an * 15))[..., None] * (0.80 + 0.30 * d)[..., None]) * m[..., None], (p[..., 3] * (1 - m) + m)[..., None]], -1); put(img, ds_rgba(np.clip(p, 0, 1), 4), x + far(N(0, 12)), y + far(N(0, 10)), False)
        x, y = at(i, 3)
        if b == 'polar':
            if i < 4: tuft(img, x, y, rng, rng.integers(14, 22), (8, 16), 1.6, ['#a39a83', '#c9c5b6', '#8b8370', '#e4e8ea'], 0.8, 0.4)     # dead grass, rimed
            else:                                                                                                                      # a small drift, its lee side blue
                d = 1 - np.hypot((xx + 0.35 * yy) / 27, yy / 11) + 0.10 * np.sin(xx / 5 + i); H = np.clip(d, 0, 1) ** 0.7 * 9; lit = relief(normals_from_height(ndimage.gaussian_filter(H, 1.2)), 225, 45)
                ground_(i, 3, mix(C('#8ea7c6'), C('#fbfdff'), np.clip(0.62 + 0.8 * (lit - 1), 0, 1)), smoothstep(0.0, 0.35, d) * 0.92)
        elif b == 'autumn':
            if i in (3, 6):                                                                                                            # toadstools among leaves
                tuft(img, x, y, rng, 9, (8, 13), 4.2, ['#8a5228', '#a9632c', '#6d3f20'], 0.9)
                for q in range(rng.integers(3, 6)):
                    R = U(2.4, 4.6); STONE['cap'] = [('#a8693a', '#e0b27c'), ('#8f4a26', '#d08a52')]; SHADOW['cap'] = SHADOW[b]; one(R, 190 + q % 6, x + N(0, 8), y + N(0, 7), 0, 'cap')
            elif i == 5:                                                                                                               # a fallen twig
                for q, (l, a) in enumerate(((44, 0.5), (20, 1.3), (16, -0.4), (14, 1.0))): put(img, leaf_patch(l, 3.2 - 0.4 * q, a, C('#6b4a30'), C('#94704c'), shadow=(1.6, 1.9), sh_op=0.45, curl=0.8), x + (0, 9, -8, 14)[q], y + (0, -1, -7, 11)[q], False)
            else: tuft(img, x, y, rng, rng.integers(16, 26), (12, 21), 3.0, [['#8c5a2a', '#a8712f', '#6f4522', '#bd8a3c'], ['#6d7034', '#8d8a42', '#54592a', '#a59545']][i % 2], 0.85)   # bracken, russet or still green
        elif b == 'savanna':
            if i < 6: tuft(img, x, y, rng, rng.integers(34, 52), (13, 27), 1.7, ['#dcc07c', '#c9a75f', '#a98542', '#ecd9a4', '#8d6c36'], 0.8, 0.55)   # tussocks
            else:
                F1, F2, _, _, _ = cells(Z, Z, 6, 6, i0 + i, 0.95); w = np.hypot(xx, yy * 1.25) / 35 + 0.16 * np.sin(np.arctan2(yy, xx) * 3 + i); lin = 1 - smoothstep(0.02, 0.10, F2 - F1)
                ground_(i, 3, over(np.ones((Z, Z, 3)) * C('#bd8d5d'), C('#5b3a22'), lin), smoothstep(1.0, 0.55, w) * (0.42 + 0.45 * lin))
        elif b == 'tropical':
            if i < 3:                                                                                                                  # driftwood, bleached and split
                a, l, W = U(-0.7, 0.9), U(48, 64), U(6, 9); S = 4; v, u = np.mgrid[0:Z * S, 0:Z * S] / S - Z / 2; X, Y = np.cos(a) * u + np.sin(a) * v, -np.sin(a) * u + np.cos(a) * v; Y = Y + 2.4 * np.sin(X / 13 + i)
                hw = W / 2 * np.clip(1 - (np.abs(X) / (l / 2)) ** 5, 0, 1) ** 0.5 * (1 - 0.22 * X / l) + 0.35 * np.sin(X * 0.9); m = np.clip((hw - np.abs(Y)) * 2.5, 0, 1); t = Y / np.maximum(hw, 0.5)
                g = np.sin(Y * 3.1 + 1.2 * np.sin(X * 0.12)) * 0.5 + np.sin(Y * 6.7 + X * 0.05) * 0.5; c = mix(C('#8c7f6a'), C('#ded3bb'), np.clip(0.55 - 0.42 * t * (np.cos(a) + 0.4) + 0.16 * g, 0, 1))
                sh = ndimage.gaussian_filter(np.roll(np.roll(m, int(3 * S), 0), int(2.5 * S), 1), 1.4 * S) * 0.5; p = np.zeros((Z * S, Z * S, 4)); p[..., :3] = C(SHADOW[b]) * (1 - m[..., None]) + c * m[..., None]; p[..., 3] = sh * (1 - m) + m; put(img, ds_rgba(np.clip(p, 0, 1), S), x, y, False)
                put(img, leaf_patch(18, 3.6, a - 0.8, C('#a89b83'), C('#cfc4aa'), shadow=(1.6, 1.9), sh_op=0.45), x + 9 * np.cos(a) + 5, y + 9 * np.sin(a) - 6, False)
            elif i < 5:                                                                                                                # weed cast up by the tide
                for q in range(30): L = U(8, 20); c = C(['#5b5528', '#7a6d32', '#463f20', '#8a5f33'][rng.integers(4)]); put(img, leaf_patch(L, U(1.6, 3.0), U(-0.9, 0.6), c, c * 1.3, shadow=(0.9, 1.0), sh_op=0.36, curl=U(-2.4, 2.4)), x + far(N(0, 14)), y + far(N(0, 5)) - 0.25 * N(0, 14), False)
            else: tuft(img, x, y, rng, rng.integers(22, 34), (11, 22), 1.8, ['#a3a862', '#7f8d48', '#c3bd84', '#5f7038'], 0.82, 0.45)      # dune grass
        else:
            if i < 3:                                                                                                                  # a dead vent: a low cone, stained in rings
                d = np.hypot(xx, yy * 1.08) + 1.6 * np.sin(np.arctan2(yy, xx) * 5 + i) + 1.0 * np.sin(np.arctan2(yy, xx) * 9); R = 26 - 3 * i
                H = 9 * np.exp(-((d - R * 0.36) / (R * 0.24)) ** 2); H = np.floor(H * 0.8) / 0.8 * 0.6 + H * 0.4; lit = relief(normals_from_height(ndimage.gaussian_filter(H, 0.9)), 225, 45)
                c = mix(C('#c5ab78'), C('#a5642f'), smoothstep(R * 0.35, R * 0.75, d)); c = over(c, C('#efe5c9'), np.exp(-((d - R * 0.34) / 3.0) ** 2) * 0.8); c = over(c, C('#33291c'), smoothstep(R * 0.24, R * 0.10, d) * 0.92)
                ground_(i, 3, c * np.clip(0.35 + 0.65 * lit, 0.2, 1.5)[..., None], smoothstep(R, R * 0.62, d) * 0.94)
            elif i < 6: tuft(img, x, y, rng, rng.integers(16, 26), (9, 18), 1.7, ['#b99c5e', '#8f7440', '#d3bd86', '#a55f34'], 0.8, 0.3)       # dry sedge
            else:                                                                                                                      # crazed crust
                F1, F2, _, _, _ = cells(Z, Z, 6, 6, i0 + i, 0.95); w = np.hypot(xx, yy * 1.25) / 35 + 0.16 * np.sin(np.arctan2(yy, xx) * 3 + i); lin = 1 - smoothstep(0.02, 0.09, F2 - F1)
                ground_(i, 3, over(np.ones((Z, Z, 3)) * C('#d8c69c'), C('#6b4b2c'), lin), smoothstep(1.0, 0.5, w) * (0.30 + 0.45 * lin))
    return img


# ------------------------------------------------------------------ the way up (4 x 4 cells of 120 px: land_look.py says which is which)

WAY = {  # bed: the trodden ground, dark and light; bar: what holds each step (kind, dark, light); bank: what is thrown up along the open sides
    'polar': dict(bed=('#59687a', '#8d9cad'), bar=('log', '#3c3a3b', '#8b8078'), bank=('#a9bdd6', '#fbfdff'), high=5.5),
    'autumn': dict(bed=('#957048', '#c9a271'), bar=('log', '#3d2817', '#8f6740'), bank=('#6b3f1e', '#b8702f'), high=3.0),
    'savanna': dict(bed=('#8a4a2a', '#b56e43'), bar=('slab', '#a57f55', '#efd5a6'), bank=('#8f6d38', '#d9bb79'), high=2.6),
    'tropical': dict(bed=('#8a7350', '#b69c73'), bar=('log', '#6f6656', '#e6dcc6'), bank=('#cdbb93', '#f6edd6'), high=3.6),
    'springs': dict(bed=('#6f5136', '#9c7750'), bar=('slab', '#a88f66', '#f3ead0'), bank=('#a9824c', '#e6d8b2'), high=3.0)}
STEPS = 5


def ramp(b):
    T, Z, S = 96, 120, 3; W = WAY[b]; img = np.zeros((4 * Z, 4 * Z, 4)); n = Z * S; pad = (Z - T) / 2 * S; i0 = 8000 + 100 * BIOMES.index(b)
    f = lambda s, lo, hi, beta: fbm(512, i0 + s, lo, hi, beta)[:n, :n]
    ys, xs = np.mgrid[0:n, 0:n].astype(float) + 0.5; u = (xs - pad) / (T * S); v = 1 - (ys - pad) / (T * S)          # across, and the way up (0 foot .. 1 top)
    for row in range(4):
        L, Rt = row & 1, row >> 1; rng = np.random.default_rng(i0 + row); no, fi, lo = f(1 + row, 6, 60, 1.3), f(11, 40, 200, 0.7), f(12, 2, 9, 1.4)
        w = 0.012 * np.sin(v * TAU + 0.8); rut = lambda c: np.exp(-((u - c - w) / 0.065) ** 2)
        # the bed, worn hollow between the bars and along the wheels' two lines
        s = v * STEPS; fr = s - np.floor(s); H = S * (2.2 * fr - 1.5 * (rut(0.29) + rut(0.71)) + 0.45 * no + 0.22 * fi)
        bed = mix(C(W['bed'][0]), C(W['bed'][1]), np.clip(0.42 + 0.17 * no + 0.12 * lo + 0.22 * (rut(0.29) + rut(0.71)), 0, 1))
        kind, d0, d1 = W['bar']; col = bed; bar = np.zeros((n, n))
        for q in range(-1, STEPS + 1):
            r2 = np.random.default_rng(i0 + 40 + q % STEPS); g0, g1 = (-9 if L else 0.10 + r2.uniform(-0.02, 0.03)), (9 if Rt else 0.90 + r2.uniform(-0.03, 0.02)); tilt = r2.uniform(-0.02, 0.02) * (0 if L or Rt else 1)
            dv = (v - (q + 0.5) / STEPS - tilt * (u - 0.5) - 0.006 * np.sin(u * TAU + q)) * T * S; on = smoothstep(g0 - 0.008, g0 + 0.008, u) * smoothstep(g1 + 0.008, g1 - 0.008, u)
            if kind == 'log':
                R = (3.5 + 0.7 * r2.uniform(-1, 1)) * S; e = np.clip(1 - (dv / R) ** 2, 0, 1); m = np.clip(e * 5, 0, 1) * on; z = np.sqrt(e) * R * 1.15
                g = np.clip(0.5 + 0.20 * fi + 0.35 * r2.uniform(-1, 1) + 0.25 * np.sin(dv * 0.9 / S + 0.8 * np.sin(u * 9 + q)), 0, 1); c = mix(C(d0), C(d1), g)
            else:
                R = 4.6 * S
                m = np.clip((R - np.abs(dv) + 1.2 * no) / (0.8 * S), 0, 1) * on * (0.25 + 0.75 * np.clip(((np.minimum((u * 3 + 0.37 * (q % 3)) % 1, 1 - (u * 3 + 0.37 * (q % 3)) % 1)) - 0.012) * 60, 0, 1)); z = m * 3.4 * S + 0.35 * S * no
                c = mix(C(d0), C(d1), np.clip(0.62 + 0.16 * no + 0.16 * fi + 0.2 * r2.uniform(-1, 1), 0, 1))
            H = np.where(m > 0.4, np.maximum(H, H * 0.3 + z), H); col = over(col, c, m); bar = np.maximum(bar, m)
        # the banks: what was cut out of the way, thrown up to either side
        edge = np.minimum(9 if L else u, 9 if Rt else 1 - u) + 0.020 * no + 0.012 * lo; bank = smoothstep(0.135, 0.055, edge)
        H = np.where(bank > 0.02, np.maximum(H * (1 - bank), 0) + S * W['high'] * np.exp(-((edge - 0.030) / 0.055) ** 2) + 0.35 * S * no * bank, H)
        bc = mix(C(W['bank'][0]), C(W['bank'][1]), np.clip(0.5 + 0.22 * no + 0.16 * fi, 0, 1))
        if b == 'autumn': lc, _ = leaves(n, n, 40, 40, i0 + 60, ['#a9552a', '#8b3a1e', '#c08738', '#7d4a28', '#b5682e', '#cf9d48']); bc = mix(bc, lc, 0.75)
        if b == 'savanna': bc = over(bc, C('#ecd9a4'), smoothstep(0.6, 1.6, f(13, 60, 220, 0.6)) * 0.6)
        col = over(col, bc, bank)
        a = smoothstep(-0.115, 0.02, v + 0.030 * no) * smoothstep(1.115, 0.98, v + 0.030 * no)
        if not L: a = a * smoothstep(-0.055, 0.035, u + 0.020 * no)
        if not Rt: a = a * smoothstep(1.055, 0.965, u + 0.020 * no)
        du = np.maximum(0, np.where(u < 0.5, 0 if L else 0.5 - u, 0 if Rt else u - 0.5) - 0.24) / 0.33; dv = np.maximum(0, np.abs(v - 0.5) - 0.32) / 0.30
        a = a * smoothstep(1.08, 0.82, np.hypot(du, dv) + 0.05 * no); a = np.where(((u < 0) & bool(L)) | ((u >= 1) & bool(Rt)), 0, a)
        for k in range(4):
            H2, c2, a2, b2 = (np.rot90(q, -k) for q in (H, col, a, bar)); Hs = ndimage.gaussian_filter(H2, 0.8 * S)
            lam = relief(normals_from_height(Hs * 0.62 / S * 1.6), 225, 45); sh = ndimage.gaussian_filter(np.roll(np.roll(b2, int(3.2 * S), 0), int(2.4 * S), 1), 1.3 * S) * (1 - b2)
            occ = np.clip((ndimage.gaussian_filter(H2, 4 * S) - H2) * 0.16 / S, 0, 0.6)
            lgt = np.clip(0.30 + 0.70 * lam, 0.28, 1.45) * (1 - 0.50 * sh) * (1 - 0.55 * occ) * [0.97, 1.03, 1.05, 0.99][k]
            cell = ds_rgba(np.concatenate([np.clip(c2 * lgt[..., None], 0, 1), a2[..., None]], -1), S); rng = np.random.default_rng(i0 + 20 + 5 * row + k)
            for side, open_ in ((0.035, not L), (0.965, not Rt)):                                                              # stones pushed to its open sides
                if not open_: continue
                for q in range(6):
                    uu, vv = side + rng.normal(0, 0.022), (q + rng.uniform(0.1, 0.9)) / 6; x, y = (pad / S + uu * T), pad / S + (1 - vv) * T
                    for _ in range(k): x, y = Z - y, x
                    put(cell, lump(rng.choice([1.9, 2.5, 3.2, 4.2]), i0 + 60 + (q + 7 * k + int(side * 20)) % 30, b, 0.9 if b == 'polar' else 0.5 * (q % 2)), x, y, False)
            img[row * Z:row * Z + Z, k * Z:k * Z + Z] = cell
    return img


JOBS = {'ground': ground, 'drift': drift, 'crag': crag, 'cliff': cliff, 'bits': bits, 'ramp': ramp}

if __name__ == '__main__':
    out = sys.argv[1]; a = sys.argv[2:]
    for b in ([k for k in a if k in BIOMES] or BIOMES):
        os.makedirs(f'{out}/{b}', exist_ok=True)
        for k in ([k for k in a if k in JOBS] or JOBS):
            if k == 'drift': im = drift(b, np.asarray(Image.open(f'{out}/{b}/land-ground.webp').convert('RGB'), float).reshape(-1, 3).mean(0) / 255)
            else: im = JOBS[k](b)
            q = (np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8); p = f'{out}/{b}/land-{k}.webp'
            Image.fromarray(q, 'RGBA' if im.shape[2] == 4 else 'RGB').save(p, quality=QUALITY[k], method=6)
            print(b, k, im.shape, q[..., :3].reshape(-1, 3).mean(0).round(1), os.path.getsize(p) // 1024, 'KB', flush=True)

"""Batch 2 map-ground options: fords (River delta) and tidal flats (Tidal flats), as seamless overlays like `fertile`
(512 x 512, one image spans 4 x 4 map tiles, 128 px a tile), lit from the top-left like the shipped terrain tiles.

  ford A  Stepping stones: a gravel bar under clear shallow water, flat-topped stepping stones in staggered pairs,
          a wet band and a ring of ripples round each, caustic light on the gravel.
  ford B  Cobble riffle: a bed of rounded river cobbles, the bigger ones breaking the surface, white water lacing
          between them.
  ford C  Sandbar shoal: a pale sand bar barely under the water, ripple marks, dry humps showing, scattered pebbles
          and a few boulders.
  flat A  Ripple sand: wet sand in long current ripples, water lying in the troughs, a few shallow tide pools.
  flat B  Mudflat: glossy grey-brown silt cut by branching drainage rills, worm casts, scattered shells.
  flat C  Weed and shells: softer ripples, patches of sea lettuce and wrack, shells and pebbles, small pools.
  ice A   River ice (The Hard Crossing): grey-blue ice, clear where thin and milky where thick, a net of cracks, long
          pressure cracks, strings of bubbles, snow drifting on it and scratches (installed as `ice`, Batch 59).

Fords are see-through (RGBA): the river shows through the water over the bar. Flats are opaque; the game's soft
edge (as the fertile soil's) fades both into what is round them.
The owner picked ford A and flat C (Dec 18 2026): installed as `ford` and `flat` (art/tiles, WebP; ART_GUIDE Batch 58).
    python3 water_ground.py <outdir> [fordA fordB fordC flatA flatB flatC iceA]
"""
import sys, os
sys.path.insert(0, os.environ.get('TEX', os.path.dirname(os.path.abspath(__file__))))  # (tex.py, beside it)
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
from tex import fbm, hexrgb, smoothstep, normals_from_height, relief, spec, mix, blur_wrap, downsample, TAU

SS = 2
N = 512 * SS            # worked at twice the size, then halved
ys, xs = np.mgrid[0:N, 0:N].astype(float)


def over(col, rgb, a):
    a = np.clip(a, 0, 1)[..., None]
    return col * (1 - a) + np.asarray(rgb) * a


def cells(pts):
    """Periodic Worley over the image: F1, F2 (px) and the nearest point's index, via a KD-tree of the wrapped points."""
    pts = np.asarray(pts, float)
    m = len(pts)
    off = np.array([(a, b) for a in (-N, 0, N) for b in (-N, 0, N)], float)
    allp = (pts[None] + off[:, None]).reshape(-1, 2)
    tree = cKDTree(allp)
    q = np.stack([xs.ravel() + 0.5, ys.ravel() + 0.5], -1)
    d, i = tree.query(q, k=2)
    return d[:, 0].reshape(N, N), d[:, 1].reshape(N, N), (i[:, 0] % m).reshape(N, N)


def tdist(x, y):
    """Toroidal offset of every pixel from (x, y)."""
    dx = (xs - x + N / 2) % N - N / 2
    dy = (ys - y + N / 2) % N - N / 2
    return dx, dy


def stones(spec_list, seed, flat_top=0.0):
    """Height field and id map of bigger stones: spec_list of (x, y, r, squash, angle). Rounded domes with a wobbly outline;
    flat_top > 0 flattens their tops (stepping stones)."""
    H = np.zeros((N, N)); ID = np.full((N, N), -1)
    w1 = fbm(N, seed, 6, 40, beta=1.4)
    for k, (x, y, r, sq, ang) in enumerate(spec_list):
        dx, dy = tdist(x, y)
        c, s = np.cos(ang), np.sin(ang)
        u, v = (c * dx + s * dy), (-s * dx + c * dy) / sq
        d = np.hypot(u, v) / r
        d = d * (1 + 0.09 * w1)
        h = np.sqrt(np.clip(1 - d * d, 0, 1))
        if flat_top:
            h = np.minimum(h, 1 - flat_top) / (1 - flat_top)
            h = h ** 0.6
        h = h * r / (12 * SS)
        m = h > H
        ID[m] = k
        H = np.maximum(H, h)
    return H, ID


def pebble_bed(seed, n, rmin, cols, jitter=1.0, fill=0.92):
    """A bed of packed, rounded pebbles: points on a jittered grid, each a dome as wide as its room (half the gap to its
    nearest neighbour), its own colour from cols. Returns height, colour, gap (0 on a pebble, 1 between) and the index."""
    rng = np.random.default_rng(seed)
    g = int(np.sqrt(n)); step = N / g
    gx, gy = np.meshgrid(np.arange(g), np.arange(g))
    pts = np.stack([(gx.ravel() + 0.5 + rng.uniform(-0.45, 0.45, g * g)) * step, (gy.ravel() + 0.5 + rng.uniform(-0.45, 0.45, g * g)) * step], -1) % N
    n = len(pts)
    off = np.array([(a, b) for a in (-N, 0, N) for b in (-N, 0, N)], float)
    tree = cKDTree((pts[None] + off[:, None]).reshape(-1, 2))
    nn = tree.query(pts, k=2)[0][:, 1]
    r = 0.5 * step * rng.uniform(fill - 0.18, fill + 0.15, n)
    sq = rng.uniform(0.8, 1.0, n); an = rng.uniform(0, np.pi, n)
    q = np.stack([xs.ravel() + 0.5, ys.ravel() + 0.5], -1)
    d, ii = tree.query(q, k=3)
    H = np.zeros(N * N); ID = np.zeros(N * N, int); best = np.full(N * N, 9.0)
    allp = (pts[None] + off[:, None]).reshape(-1, 2)
    for k in range(3):
        i = ii[:, k]; p = i % n
        dx, dy = q[:, 0] - allp[i, 0], q[:, 1] - allp[i, 1]
        c, s_ = np.cos(an[p]), np.sin(an[p])
        u, v = c * dx + s_ * dy, (-s_ * dx + c * dy) / sq[p]
        e = np.hypot(u, v) / r[p]
        m = e < best
        best = np.where(m, e, best); ID = np.where(m, p, ID)
    w = fbm(N, seed + 7, 8, 60, beta=1.2).ravel()
    best = best * (1 + 0.06 * w)
    H = (np.sqrt(np.clip(1 - best ** 2, 0, 1)) * r[ID] / (6 * SS)).reshape(N, N)
    ID = ID.reshape(N, N)
    gap = smoothstep(0.92, 1.05, best).reshape(N, N)
    pal = np.array([hexrgb(c) for c in cols])
    pick = rng.integers(0, len(cols), n)
    tint = rng.uniform(0.82, 1.12, n) * jitter + (1 - jitter)
    col = pal[pick][ID] * tint[ID][..., None]
    return H, col, gap, ID


def caustics(seed, n=260, w=1.4):
    rng = np.random.default_rng(seed)
    pts = rng.uniform(0, N, (n, 2))
    F1, F2, _ = cells(pts)
    warp = fbm(N, seed + 1, 4, 30, beta=1.5)
    e = F2 - F1 + 2.0 * SS * warp
    c = blur_wrap(np.clip(1 - np.abs(e) / (w * SS), 0, 1), 1.2 * SS)
    return c / (c.max() + 1e-6) * smoothstep(-0.6, 1.0, fbm(N, seed + 2, 2, 10, beta=1.5)) * 0.6


def finish(img, path, alpha=None):
    if alpha is None:
        alpha = np.ones((N, N))
    rgba = np.concatenate([np.clip(img, 0, 1) * alpha[..., None], alpha[..., None]], -1)
    d = downsample(rgba, SS)
    a = d[..., 3:4]
    rgb = np.where(a > 1e-5, d[..., :3] / np.maximum(a, 1e-5), 0)
    out = np.concatenate([np.clip(rgb, 0, 1), np.clip(a, 0, 1)], -1)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGBA').save(path)
    Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGBA').resize((256, 256), Image.LANCZOS).save(path.replace('.png', '-256.png'))


WATER = hexrgb('#3d8a8c')        # the colour shallow river water lays over what is under it
FOAM = hexrgb('#eef6f2')


def lattice(rng, per_tile, jit, rr):
    """Stones on a staggered lattice: per_tile across and down each 128 px tile, so a path runs whichever way the river does."""
    T = 128 * SS
    step = T / per_tile
    out = []
    for gy in range(int(N / step)):
        for gx in range(int(N / step)):
            x = (gx + 0.5 + (0.5 if gy % 2 else 0)) * step + rng.uniform(-jit, jit) * step
            y = (gy + 0.5) * step + rng.uniform(-jit, jit) * step
            out.append((x % N, y % N, rng.uniform(*rr) * SS, rng.uniform(0.72, 0.95), rng.uniform(0, np.pi)))
    return out


def ford_A():
    rng = np.random.default_rng(11)
    hb, cb, gap, _ = pebble_bed(101, 3600, 3, ['#9c8f78', '#857a68', '#b3a48a', '#76716a', '#a39a8c', '#8c7a5e', '#6c665e'], fill=1.08)
    fines = hexrgb('#6e6450') * (1 + 0.1 * fbm(N, 109, 60, 500, beta=0.3))[..., None]
    st = lattice(rng, 1.5, 0.12, (25, 31))
    Hs, IDs = stones(st, 103, flat_top=0.3)
    stv = rng.uniform(0.85, 1.12, len(st))
    on = Hs > 0.02
    Hg = hb + 0.15 * fbm(N, 102, 2, 12, beta=2)
    litg = relief(normals_from_height(Hg * 4.0), 225, 50)
    g = mix(cb, fines, gap) * (0.5 + 0.55 * litg)[..., None]
    g = mix(g, WATER, 0.24)
    g = g + 0.22 * caustics(104)[..., None] * np.array([0.85, 1.0, 0.95])
    H = np.maximum(Hg * 0.3, Hs * 2.2)
    n = normals_from_height(H * 5.0)
    lit = relief(n, 225, 50)
    grain = fbm(N, 105, 30, 300, beta=0.6)
    sc = hexrgb('#8f897e') * stv[np.maximum(IDs, 0)][..., None] * (1 + 0.08 * grain)[..., None]
    sc = over(sc, hexrgb('#9c9a6a'), smoothstep(1.2, 2.2, fbm(N, 106, 10, 80, beta=1.2)) * 0.3)
    wet = smoothstep(0.5, 0.08, Hs) * on
    sc = sc * (1 - 0.45 * wet)[..., None]
    sc = sc * (0.48 + 0.6 * lit)[..., None]
    sc = sc + 0.25 * (spec(n, 40, 225, 45) * wet)[..., None]
    on3 = np.tile(on, (3, 3))
    dist = ndimage.distance_transform_edt(1 - on3)[N:2 * N, N:2 * N]
    shadow = blur_wrap(np.roll(np.roll(on.astype(float), 6 * SS, 0), 6 * SS, 1), 3 * SS) * (1 - on)
    g = g * (1 - 0.45 * shadow)[..., None]
    ring = np.clip(1 - np.abs(dist - 3.0 * SS) / (1.5 * SS), 0, 1) * 0.6 + np.clip(1 - np.abs(dist - 8 * SS) / (1.3 * SS), 0, 1) * 0.25
    ring *= smoothstep(-0.8, 0.8, fbm(N, 107, 6, 40, beta=1.2))
    col = np.where(on[..., None], sc, g)
    col = over(col, FOAM, ring * (1 - on))
    depth = smoothstep(-1.4, 1.4, fbm(N, 108, 2, 8, beta=2.0))
    a = np.where(on, 1.0, 0.74 + 0.16 * depth)
    a = np.maximum(a, ring * 0.9)
    return col, a


def ford_B():
    rng = np.random.default_rng(12)
    hb, cb, gap, ID = pebble_bed(201, 640, 6, ['#8a8174', '#a2937a', '#6f6a62', '#9a9488', '#b19c7c', '#7a6e5c', '#5e5a56'], fill=1.08)
    big = rng.uniform(0, 1, ID.max() + 1)
    Hb = hb * (0.55 + 0.8 * big[ID]) + 0.25 * fbm(N, 206, 2, 10, beta=2.0)
    n = normals_from_height(Hb * 4.0)
    lit = relief(n, 225, 50)
    col = mix(cb, hexrgb('#5a5244'), gap) * (0.45 + 0.6 * lit)[..., None]
    lvl = np.quantile(Hb, 0.62)
    dry = smoothstep(lvl - 0.03, lvl + 0.08, Hb) * (1 - gap)
    under = 1 - dry
    col = mix(col, col * 0.6, smoothstep(lvl + 0.35, lvl, Hb) * dry)
    col = col + 0.2 * (spec(n, 30, 225, 45) * dry)[..., None]
    col = mix(col, mix(col, WATER, 0.22), under)
    on3 = np.tile(dry > 0.5, (3, 3))
    dist = ndimage.distance_transform_edt(1 - on3)[N:2 * N, N:2 * N]
    churn = smoothstep(-0.4, 1.2, fbm(N, 203, 5, 50, beta=1.0) + 0.5 * fbm(N, 204, 2, 8, beta=2.0))
    foam = (np.clip(1 - dist / (5 * SS), 0, 1) ** 1.5 * 0.9 + 0.5 * gap * smoothstep(lvl - 0.4, lvl, Hb)) * churn * under
    foam = blur_wrap(foam, 0.9 * SS)
    lace = smoothstep(0.0, 0.6, fbm(N, 207, 12, 90, beta=0.8, aniso=(1, 3.5), angle=0.3)) * foam
    col = over(col, FOAM, np.clip(foam * 0.6 + lace * 0.8, 0, 0.92))
    col = col + 0.14 * caustics(205, 200)[..., None] * under[..., None]
    a = np.clip(0.8 + 0.2 * dry + 0.25 * foam, 0, 1)
    return col, a


def ford_C():
    rng = np.random.default_rng(13)
    ang = 0.35
    warp = 9 * SS * fbm(N, 301, 2, 10, beta=2.0)
    r = np.cos(((xs * np.sin(ang) + ys * np.cos(ang)) + warp) / (12 * SS) * TAU)
    Hr = 0.3 * np.sign(r) * np.abs(r) ** 0.6
    hump = fbm(N, 302, 3, 12, beta=2.0)
    Hs = 0.5 * hump + Hr * smoothstep(1.6, 1.2, hump) + 0.08 * fbm(N, 303, 40, 400, beta=0.6)
    lit = relief(normals_from_height(Hs * 4.0), 225, 50)
    sand = mix(hexrgb('#a8956f'), hexrgb('#cbb994'), smoothstep(-1.2, 1.5, hump))
    col = sand * (0.62 + 0.45 * lit)[..., None] * (1 + 0.06 * fbm(N, 309, 60, 400, beta=0.4))[..., None]
    lev = hump + 0.25 * Hr / 0.18 * 0.3
    dry = smoothstep(1.45, 1.8, lev)
    wetband = smoothstep(1.0, 1.45, lev) * (1 - dry)
    col = mix(col, col * 0.74, wetband)
    under = 1 - dry
    col = mix(col, mix(col, WATER, 0.3), under * (1 - wetband))
    col = col + 0.2 * caustics(304, 220, 1.2)[..., None] * (under * (1 - wetband))[..., None]
    peb = [(*rng.uniform(0, N, 2), rng.uniform(2.5, 5) * SS, rng.uniform(0.7, 0.95), rng.uniform(0, 3)) for _ in range(170)]
    peb += [(*rng.uniform(0, N, 2), rng.uniform(9, 14) * SS, rng.uniform(0.75, 0.95), rng.uniform(0, 3)) for _ in range(6)]
    Hp, IDp = stones(peb, 305)
    on = Hp > 0.01
    pc = np.array([hexrgb(c) for c in ['#7d766c', '#968a76', '#5f5b56', '#a89c86', '#8a7058']])[rng.integers(0, 5, len(peb))]
    plit = relief(normals_from_height(np.maximum(Hp, Hs * 0.2) * 6.0), 225, 50)
    pcol = pc[np.maximum(IDp, 0)] * (0.5 + 0.6 * plit)[..., None]
    pcol = mix(pcol, mix(pcol, WATER, 0.3), under * smoothstep(0.6, 0.2, Hp))
    shadow = blur_wrap(np.roll(np.roll(on.astype(float), 3 * SS, 0), 3 * SS, 1), 2 * SS) * (1 - on)
    col = col * (1 - 0.35 * shadow)[..., None]
    col = np.where(on[..., None], pcol, col)
    a = np.where(on | (dry > 0.5), 1.0, 0.66 + 0.26 * smoothstep(-1, 1.3, hump))
    a = np.maximum(a, wetband)
    return col, a


SAND = hexrgb('#a68c66')
SAND_WET = hexrgb('#7d6648')
SKY = hexrgb('#a9c6cc')


def flat_A():
    warp = 12 * SS * fbm(N, 401, 2, 8, beta=2.0) + 2.5 * SS * fbm(N, 402, 8, 30, beta=1.5)
    ph = (ys + warp) / (26 * SS)
    # asymmetric current ripples: steep lee face, long stoss slope
    f = ph % 1.0
    prof = np.where(f < 0.7, f / 0.7, (1 - f) / 0.3)
    # crests split now and then (a second set half a period out, faded in and out)
    ph2 = (ys + warp + 13 * SS) / (26 * SS) % 1.0
    prof2 = np.where(ph2 < 0.7, ph2 / 0.7, (1 - ph2) / 0.3)
    k = smoothstep(0.6, 1.4, fbm(N, 403, 3, 14, beta=1.6))
    prof = prof * (1 - k) + prof2 * k
    big = fbm(N, 404, 2, 6, beta=2.2)
    prof = blur_wrap(prof, 0.8 * SS)
    H = 0.55 * prof + 0.3 * big + 0.02 * fbm(N, 405, 60, 400, beta=0.5)
    lit = relief(normals_from_height(H * 3.0 * SS / 2), 225, 50)
    wetness = smoothstep(0.35, -0.2, prof) + 0.4 * smoothstep(0.5, -1.0, big)
    col = mix(SAND, SAND_WET, np.clip(wetness, 0, 1) * 0.8)
    col = col * (1 + 0.04 * fbm(N, 406, 30, 300, beta=0.4))[..., None]
    col = col * (0.62 + 0.42 * lit)[..., None]
    # water lying in the troughs: a thin film, sky in it
    film = smoothstep(0.16, 0.02, prof) * smoothstep(-0.2, 0.6, fbm(N, 407, 3, 20, beta=1.5) - 0.5 * big)
    col = over(col, mix(SAND_WET * 0.8, SKY, 0.55), film * 0.75)
    # tide pools in the low places
    pool = smoothstep(-1.25, -1.45, big + 0.15 * fbm(N, 408, 10, 50, beta=1.2))
    rim = smoothstep(-1.1, -1.25, big) * (1 - pool)
    col = mix(col, col * 0.8, rim)
    pc = mix(SAND_WET * 0.75, SKY, 0.45 + 0.2 * smoothstep(-1.5, -2.2, big))
    col = over(col, pc, pool * 0.9)
    col = col + 0.3 * (spec(normals_from_height(H * 3.0), 60, 225, 40) * (film + pool) * 0.7)[..., None]
    return col, None


def flat_B():
    rng = np.random.default_rng(21)
    base = fbm(N, 501, 2, 8, beta=2.0)
    mud = mix(hexrgb('#5b5246'), hexrgb('#786a58'), smoothstep(-1.5, 1.5, base))
    # branching drainage rills: zero-crossings of a few warped noise fields, the bigger ones wider
    rill = np.zeros((N, N))
    for s, (lo, hi, w) in enumerate([(2, 5, 4.5), (3, 9, 2.4)]):
        z = fbm(N, 510 + s, lo, hi, beta=1.6, aniso=(1.0, 2.2), angle=0.5) + 0.12 * fbm(N, 520 + s, 20, 60, beta=1)
        line = np.clip(1 - np.abs(z) / (0.06 * w), 0, 1)
        gate = smoothstep(-0.4, 0.6, fbm(N, 530 + s, 2, 6, beta=2.0) + (0.6 if s == 0 else 0))
        rill = np.maximum(rill, line * gate)
    rill = blur_wrap(rill, 0.8 * SS)
    H = 0.25 * base - 1.4 * rill + 0.03 * fbm(N, 502, 40, 400, beta=0.5)
    n = normals_from_height(H * 4.0)
    lit = relief(n, 225, 50)
    col = mud * (0.65 + 0.4 * lit)[..., None]
    col = col * (1 + 0.05 * fbm(N, 503, 40, 300, beta=0.3))[..., None]
    water = smoothstep(0.3, 0.7, rill)
    col = mix(col, col * 0.7, smoothstep(0.05, 0.35, rill))
    col = over(col, mix(hexrgb('#3e382f'), SKY, 0.45), water * 0.9)
    # the whole flat glistens
    col = col + (0.16 * spec(n, 25, 225, 40) + 0.25 * spec(n, 90, 225, 40) * water)[..., None]
    img = np.concatenate([col, np.ones((N, N, 1))], -1)
    # worm casts: little coiled heaps; shells: pale specks
    for _ in range(140):
        x, y = rng.uniform(0, N, 2)
        if rill[int(y), int(x)] > 0.2:
            continue
        dx, dy = tdist(x, y)
        r = rng.uniform(2.2, 3.4) * SS
        d = np.hypot(dx, dy)
        m = d < r * 1.6
        if not m.any():
            continue
        coil = np.clip(1 - d / r, 0, 1) * (0.6 + 0.4 * np.cos(np.arctan2(dy, dx) * 2 + d / SS * 2.2))
        img[..., :3] = over(img[..., :3], hexrgb('#8a7a64'), np.clip(coil, 0, 1) * 0.85)
        img[..., :3] = over(img[..., :3], hexrgb('#3d362e'), np.clip(1 - np.hypot(dx - 1.5 * SS, dy - 1.5 * SS) / (r * 1.2), 0, 1) * (1 - np.clip(coil * 2, 0, 1)) * 0.35)
    for _ in range(90):
        x, y = rng.uniform(0, N, 2)
        dx, dy = tdist(x, y)
        a = rng.uniform(0, np.pi)
        u, v = np.cos(a) * dx + np.sin(a) * dy, -np.sin(a) * dx + np.cos(a) * dy
        r = rng.uniform(1.6, 3.0) * SS
        e = np.hypot(u / r, v / (r * 0.7))
        c = hexrgb(['#e6ded0', '#d8cbb6', '#c9b8a8', '#efe6da'][rng.integers(0, 4)])
        img[..., :3] = over(img[..., :3], c * 0.7, np.clip((1.25 - e) * 3, 0, 1) * (np.hypot(dx - SS, dy - SS) < r * 1.3) * 0.4)
        img[..., :3] = over(img[..., :3], c, np.clip((1 - e) * 4, 0, 1))
    return img[..., :3], None


def flat_C():
    rng = np.random.default_rng(31)
    warp = 16 * SS * fbm(N, 601, 2, 8, beta=2.0) + 4 * SS * fbm(N, 602, 8, 30, beta=1.5)
    f = ((xs * 0.25 + ys + warp) / (17 * SS)) % 1.0
    prof = np.where(f < 0.6, f / 0.6, (1 - f) / 0.4)
    big = fbm(N, 604, 2, 6, beta=2.2)
    H = 0.35 * prof + 0.35 * big + 0.05 * fbm(N, 605, 60, 400, beta=0.5)
    lit = relief(normals_from_height(H * 3.0 * SS / 2), 225, 50)
    sand = mix(hexrgb('#ae9670'), hexrgb('#857052'), np.clip(smoothstep(0.3, -0.1, prof) * 0.6 + 0.4 * smoothstep(0.4, -1.0, big), 0, 1))
    col = sand * (0.64 + 0.4 * lit)[..., None] * (1 + 0.05 * fbm(N, 606, 30, 300, beta=0.4))[..., None]
    pool = smoothstep(-1.15, -1.4, big + 0.2 * fbm(N, 607, 10, 50, beta=1.2))
    col = mix(col, col * 0.78, smoothstep(-0.95, -1.15, big) * (1 - pool))
    col = over(col, mix(SAND_WET * 0.7, SKY, 0.5), pool * 0.9)
    # weed: soft mats of green algae where it stays wettest, folded; strands of wrack washed up along them
    wz = blur_wrap(fbm(N, 610, 3, 16, beta=1.6) - 0.7 * big, 1.5 * SS)
    lettuce = smoothstep(1.05, 1.3, wz + 0.15 * fbm(N, 611, 16, 60, beta=1.0))
    fold = fbm(N, 614, 10, 60, beta=1.2)
    nl = relief(normals_from_height((H + 0.5 * lettuce * (1 + 0.4 * fold)) * 4.0), 225, 50)
    lcol = mix(hexrgb('#344f22'), hexrgb('#5b7a32'), smoothstep(-1.2, 1.4, fold))
    sh = blur_wrap(np.roll(np.roll(lettuce, 3 * SS, 0), 3 * SS, 1), 2 * SS) * (1 - lettuce)
    col = col * (1 - 0.3 * sh)[..., None]
    col = over(col, lcol * (0.6 + 0.45 * nl)[..., None], lettuce * 0.95)
    col = col + 0.2 * (spec(normals_from_height(H * 3.0), 50, 225, 40) * pool)[..., None]
    img = np.concatenate([col, np.ones((N, N, 1))], -1)
    for _ in range(26):
        # a strand of wrack: a sinuous olive-brown ribbon with bladders along it
        x, y = rng.uniform(0, N, 2); ang = rng.uniform(0, np.pi * 2); L = rng.uniform(22, 44) * SS
        pts = []
        for t in np.linspace(0, 1, 28):
            ang += rng.uniform(-0.25, 0.25)
            x += np.cos(ang) * L / 28; y += np.sin(ang) * L / 28; pts.append((x, y))
        for k, (px, py) in enumerate(pts):
            w = (1.6 - 0.8 * k / 28) * SS
            dx, dy = tdist(px, py)
            d = np.hypot(dx, dy)
            img[..., :3] = over(img[..., :3], np.zeros(3), np.clip((w * 1.6 - np.hypot(dx - 1.5 * SS, dy - 1.5 * SS)) / SS, 0, 1) * 0.12)
            c = hexrgb('#5e4c22')[None, None] * (0.8 + 0.35 * np.clip(-(dx + dy) / (w * 1.5), -1, 1))[..., None]
            img[..., :3] = over(img[..., :3], c, np.clip((w - d) / SS + 0.5, 0, 1))
            if k % 6 == 3:
                bx, by = px + rng.uniform(-3, 3) * SS, py + rng.uniform(-3, 3) * SS
                dx, dy = tdist(bx, by); d = np.hypot(dx, dy); r = 1.9 * SS
                cb = hexrgb('#7a6430')[None, None] * (0.75 + 0.45 * np.clip(-(dx + dy) / (r * 1.4), -1, 1))[..., None]
                img[..., :3] = over(img[..., :3], cb, np.clip((r - d) / SS + 0.5, 0, 1))
    # shells (a cockle's ribs, a pale whelk) and pebbles
    for _ in range(70):
        x, y = rng.uniform(0, N, 2)
        dx, dy = tdist(x, y)
        a = rng.uniform(0, np.pi)
        u, v = np.cos(a) * dx + np.sin(a) * dy, -np.sin(a) * dx + np.cos(a) * dy
        r = rng.uniform(2.2, 4.2) * SS
        e = np.hypot(u / r, v / (r * 0.8))
        m = e < 1.3
        c = hexrgb(['#eee4d4', '#e2c8b4', '#d9d2c4', '#f2e8dc', '#c8a890'][rng.integers(0, 5)])
        ribs = 0.85 + 0.15 * np.cos(np.arctan2(v, u + r) * 14)
        sh = np.clip((1.3 - np.hypot((u + SS * 1.2) / r, (v + SS * 1.2) / (r * 0.8))) * 3, 0, 1) * 0.35
        img[..., :3] = over(img[..., :3], np.zeros(3), sh * m)
        lt = 0.75 + 0.3 * np.clip(-(u + v) / (r * 1.4), -1, 1)
        img[..., :3] = over(img[..., :3], c[None, None] * (ribs * lt)[..., None], np.clip((1 - e) * 4, 0, 1))
    peb = [(*rng.uniform(0, N, 2), rng.uniform(2.5, 5) * SS, rng.uniform(0.7, 0.95), rng.uniform(0, 3)) for _ in range(60)]
    Hp, IDp = stones(peb, 620)
    on = Hp > 0.01
    pc = np.array([hexrgb(c) for c in ['#6f6a62', '#8a8070', '#55514c', '#9a8e7a']])[rng.integers(0, 4, len(peb))]
    plit = relief(normals_from_height(Hp * 6.0), 225, 50)
    img[..., :3] = np.where(on[..., None], pc[np.maximum(IDp, 0)] * (0.5 + 0.6 * plit)[..., None], img[..., :3])
    return img[..., :3], None


def ice_A():
    """River ice (The Hard Crossing): a sheet of grey-blue ice over dark water, clear black ice where it is thin and pale
    where it is thick and snowed on; a net of cracks (pale on the near side, a dark seam on the far), a few long
    pressure cracks across them, trapped air bubbles in strings, wind-blown snow lying in drifts and skate-like scratches.
    Opaque; the game's soft edge fades it into the banks."""
    rng = np.random.default_rng(71)
    thick = fbm(N, 701, 2, 8, beta=2.0) + 0.2 * fbm(N, 702, 8, 40, beta=1.2)
    deep = hexrgb('#3a5d74'); clear = hexrgb('#6e98b2'); milky = hexrgb('#b2cad9'); snow = hexrgb('#e8f0f5')
    col = mix(deep, clear, smoothstep(-1.6, 0.2, thick))
    col = mix(col, milky, smoothstep(-0.1, 1.4, thick) * 0.85)
    # the depth: soft streaks of darker, clearer ice and paler veils, as if frozen in layers
    veil = fbm(N, 703, 3, 24, beta=1.3, aniso=(1.0, 3.0), angle=0.5)
    col = col * (1 + 0.08 * veil)[..., None]
    # cracks: a Worley net (plates), its edges a pale fracture line with a thin dark seam beside it
    pts = rng.uniform(0, N, (24, 2))
    F1, F2, _ = cells(pts)
    warp = 3.0 * SS * fbm(N, 704, 6, 40, beta=1.4)
    e = F2 - F1 + warp
    line = np.clip(1 - np.abs(e) / (1.5 * SS), 0, 1)
    seam = np.clip(1 - np.abs(e - 2.0 * SS) / (1.1 * SS), 0, 1)
    halo = blur_wrap(line, 4 * SS)
    col = mix(col, milky * 1.05, np.clip(halo * 0.9, 0, 0.45))
    col = over(col, hexrgb('#1c3242'), seam * 0.6)
    col = over(col, hexrgb('#eaf4fa'), line * 0.9)
    # long pressure cracks running across the plates
    for _ in range(5):
        x, y = rng.uniform(0, N, 2); ang = rng.uniform(0, np.pi * 2)
        for k in range(90):
            ang += rng.uniform(-0.22, 0.22)
            x = (x + np.cos(ang) * 3.2 * SS) % N; y = (y + np.sin(ang) * 3.2 * SS) % N
            if k % 2:
                continue
            dx, dy = tdist(x, y); d = np.hypot(dx, dy)
            w = (1.4 + 0.6 * np.sin(k * 0.3)) * SS
            col = over(col, hexrgb('#18303f'), np.clip((w * 1.3 - np.hypot(dx - SS, dy - SS)) / SS, 0, 1) * 0.35)
            col = over(col, hexrgb('#f2f8fc'), np.clip((w * 0.6 - d) / SS + 0.5, 0, 1) * 0.85)
    # bubbles: strings of small white dots frozen in, in the clearer ice
    for _ in range(40):
        x, y = rng.uniform(0, N, 2); ang = rng.uniform(0, np.pi * 2)
        for k in range(rng.integers(4, 9)):
            x = (x + np.cos(ang) * 6 * SS) % N; y = (y + np.sin(ang) * 6 * SS) % N; ang += rng.uniform(-0.4, 0.4)
            dx, dy = tdist(x, y); r = rng.uniform(0.9, 2.2) * SS
            d = np.hypot(dx, dy)
            col = over(col, hexrgb('#f4fbff'), np.clip((r - d) / SS + 0.5, 0, 1) * 0.55 * (1 - smoothstep(0.2, 1.2, thick)))
            col = over(col, hexrgb('#ffffff'), np.clip((r * 0.45 - np.hypot(dx + 0.4 * r, dy + 0.4 * r)) / SS + 0.5, 0, 1) * 0.6)
    # snow: drifts lying on the ice, thicker where the ice is pale, ragged edged, ripples along the wind
    drift = fbm(N, 705, 2, 7, beta=2.0) + 0.18 * fbm(N, 706, 14, 70, beta=1.0) + 0.25 * thick
    ripple = 0.5 + 0.5 * np.sin((xs * 0.8 + ys * 0.35 + 6 * SS * fbm(N, 707, 3, 12, beta=1.5)) / (3.2 * SS))
    sn = smoothstep(1.15, 1.45, drift) * (0.8 + 0.2 * ripple)
    Hs = blur_wrap(sn, 1.2 * SS)
    lit = relief(normals_from_height(Hs * 5.0), 225, 50)
    col = mix(col, snow * (0.82 + 0.2 * lit)[..., None], sn * 0.92)
    # scratches: thin pale arcs scored into the surface
    for _ in range(14):
        cx, cy = rng.uniform(0, N, 2); r0 = rng.uniform(40, 120) * SS; a0 = rng.uniform(0, np.pi * 2); span = rng.uniform(0.3, 0.8)
        for a in np.linspace(a0, a0 + span, 30):
            x, y = (cx + np.cos(a) * r0) % N, (cy + np.sin(a) * r0) % N
            dx, dy = tdist(x, y)
            col = over(col, hexrgb('#dbe9f2'), np.clip((0.7 * SS - np.hypot(dx, dy)) / SS + 0.5, 0, 1) * 0.35)
    # a glassy sheen on the bare ice, lit from the top-left
    Hi = 0.4 * thick + 0.6 * blur_wrap(line, 2 * SS)
    sp = spec(normals_from_height(Hi * 4.0), 40, 225, 45)
    col = col + (0.18 * sp * (1 - sn))[..., None]
    col = col * (1 + 0.035 * fbm(N, 708, 60, 400, beta=0.3))[..., None]
    return col, None


FN = {'fordA': ford_A, 'fordB': ford_B, 'fordC': ford_C, 'flatA': flat_A, 'flatB': flat_B, 'flatC': flat_C, 'iceA': ice_A}
if __name__ == '__main__':
    out = sys.argv[1]
    for k in (sys.argv[2:] or FN):
        col, a = FN[k]()
        kind, opt = k[:-1], k[-1]
        finish(col, f'{out}/{kind}s/{opt}/{kind}.png', a)
        print('made', k)

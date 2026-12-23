"""The caves under the map (js/caves-ui.js): floors, rock and natural openings, three looks, one for each kind of biome
(UG_BIOMES there says which goes where).

Written like the other biomes' terrain (512 seamless, one image per 4 x 4 map tiles), lit as a work lamp would show them;
the game darkens them to the cave's own light and lights them again round lamps.

  a  limestone: pale stone worn by water, flowstone terraces and small clear pools; the opening a round sinkhole
  b  sandstone: the land's own layered stone, dust and rubble on the floor; the opening a cleft with slabs fallen in
  c  geode:     black basalt columns, crystal seams that glow; the opening a shaft with a crystal lip

usage: python3 terrain/terrain_caves.py <a|b|c|all> ../art/caves   (run from renderer/; art/caves/<look>-<piece>.webp)
"""
import os
import sys
import numpy as np
from PIL import Image
from tex import *
from terrain_biomes import N, over, crag_height, cast_shadow, ridged
from terrain_alien import jworley, disc_patch, contour_lines, glow_add

YY, XX = np.mgrid[0:N, 0:N].astype(float)


def hexes(n, gx, gy, seed, jit=0.3):
    """The tops of basalt columns: Worley cells on a staggered lattice, loosened a little. F1, F2 (in textures), ids, how many."""
    rng = np.random.default_rng(seed)
    pts = np.array([[((i + 0.25 + 0.5 * (j % 2)) / gx + rng.uniform(-jit, jit) / gx) % 1, ((j + 0.5) / gy + rng.uniform(-jit, jit) / gy) % 1] for j in range(gy) for i in range(gx)])
    F1, F2, ID = worley(n, pts)
    return F1, F2, ID, len(pts)


def pebbles(img, rng, n, cols, r=(0.6, 2.2)):
    for k in range(n):
        x, y = rng.uniform(0, N, 2)
        q = r[0] + (r[1] - r[0]) * rng.uniform() ** 3
        stamp(img, disc_patch(q, hexrgb(cols[k % len(cols)]) * rng.uniform(0.85, 1.1), hl=0.35, sh_op=0.4), x, y)


# ------------------------------------------------------------------ a: limestone

def ground_a():
    rng = np.random.default_rng(11)
    f = fbm(N, 1101, 1.5, 9, beta=2.4)
    steps = 4.0
    q = f * steps / 3
    fl = np.floor(q); fr = q - fl
    terr = fl + smoothstep(0.62, 1.0, fr)              # terraces: flat pans with a rounded lip
    H = terr * 3.2 + 0.5 * fbm(N, 1102, 6, 60, beta=1.6) + 0.18 * fbm(N, 1103, 40, 200, beta=1.0)
    Nn = normals_from_height(blur_wrap(H, 1.1) * 1.25)
    tone = smoothstep(-1.6, 1.6, fbm(N, 1104, 2, 30, beta=1.9))
    col = mix(hexrgb('#857f76'), hexrgb('#aba797'), tone)
    col = over(col, hexrgb('#b9b39d'), smoothstep(0.4, 1.7, fbm(N, 1105, 2, 14, beta=2.0)) * 0.45)      # ochre stain
    col = over(col, hexrgb('#6b6a68'), smoothstep(0.5, 1.8, fbm(N, 1106, 3, 20, beta=2.0)) * 0.4)
    col = col * (0.55 + 0.5 * relief(Nn, 225, 48))[..., None]
    lip = smoothstep(0.62, 0.9, fr) * (1 - smoothstep(0.96, 1.0, fr))
    col = over(col, hexrgb('#d8d3c0'), lip * 0.2)
    # damp in the lowest pans: darker, smoother, with a thin sheen (the pools themselves are the game's, one by one)
    wet = smoothstep(-0.7, -1.7, f)
    col = over(col, hexrgb('#5a5a57'), wet * 0.5)
    col = over(col, hexrgb('#cfd6d2'), wet * spec(Nn, 26, 225, 45) * 0.2)
    img = np.concatenate([col, np.ones((N, N, 1))], -1)
    pebbles(img, rng, 260, ['#8d9494', '#b4b7ae', '#6b7478'])
    return img[..., :3]


def rock_a():
    H, edge, r = crag_height(121, n_blocks=16, amp=24)
    H = blur_wrap(H, 2.4)
    Nn = normals_from_height(H * 0.9)
    sh = cast_shadow(H, 26, 42)
    base = mix(hexrgb('#5d666c'), hexrgb('#8b9294'), smoothstep(-1.4, 1.4, fbm(N, 1201, 3, 70, beta=1.8)))
    base = over(base, hexrgb('#a69f88'), smoothstep(0.6, 1.8, fbm(N, 1202, 2, 12, beta=2.0)) * 0.4)
    col = base * (0.36 + 0.85 * lambert(Nn, 225, 45) * (0.45 + 0.55 * sh))[..., None]
    col = over(col, hexrgb('#0e1216'), (1 - smoothstep(0.5, 3.5, edge)) * 0.6)
    return col


# ------------------------------------------------------------------ b: sandstone

def ground_b():
    rng = np.random.default_rng(21)
    broad = fbm(N, 2101, 2, 20, beta=2.0)
    col = mix(hexrgb('#80523a'), hexrgb('#b07d58'), smoothstep(-1.6, 1.6, broad))
    rip = np.sin(XX * TAU * 6 / N + YY * TAU * 14 / N + 5.5 * fbm(N, 2102, 1.5, 6, beta=2.2))
    dust = smoothstep(-0.2, 1.1, fbm(N, 2103, 2, 10, beta=2.0))
    # flat plates of the bed below showing where the dust is thin
    F1, F2, ID = jworley(N, 6, 2104, jit=0.8, warp=(9 * fbm(N, 2105, 2, 12, beta=1.6), 9 * fbm(N, 2106, 2, 12, beta=1.6)))
    plate = smoothstep(0.02, 0.07, F2 - F1) * (1 - dust)
    pt = np.random.default_rng(2107).uniform(-1, 1, 36)[ID]
    col = over(col, mix(hexrgb('#7b4a35'), hexrgb('#a06a49'), 0.5 + 0.5 * pt), plate * 0.75)
    H = 1.0 * plate * (1 + 0.6 * pt) + 0.22 * rip * dust + 0.4 * broad + 0.3 * fbm(N, 2108, 20, 160, beta=1.3)
    col = col * (0.66 + 0.4 * relief(normals_from_height(H * 2.4), 225, 48))[..., None]
    crack = (1 - smoothstep(0.0, 0.022, F2 - F1)) * (1 - dust)
    col = over(col, hexrgb('#35201a'), crack * 0.75)
    img = np.concatenate([col, np.ones((N, N, 1))], -1)
    pebbles(img, rng, 620, ['#8a5c44', '#c09068', '#63402f', '#a87552'], (0.6, 3.4))
    return img[..., :3]


def rock_b():
    # a cut through the land: beds of stone one over another, bent a little, thin dark partings between them
    warp = 16 * fbm(N, 2201, 1, 4, beta=2.4) + 3 * fbm(N, 2202, 3, 16, beta=1.8)
    v = (YY + warp) % N
    rng = np.random.default_rng(22)
    cuts = np.sort(np.concatenate([[0], np.cumsum(rng.uniform(14, 46, 40))])); cuts = cuts[cuts < N - 12]
    k = np.searchsorted(cuts, v, 'right') - 1
    lo = cuts[k]; hi = np.append(cuts, N)[k + 1]
    d = np.minimum(v - lo, hi - v)
    pal = np.array([hexrgb(c) for c in ['#8c4f36', '#a9653f', '#74402f', '#bd8357', '#96583c', '#60362b', '#c79a6c', '#83492f']])
    bed = rng.integers(0, len(pal), len(cuts))
    col = pal[bed[k]]
    col = col * (1 + 0.09 * fbm(N, 2203, 8, 160, beta=1.1, aniso=(1.0, 5.0)))[..., None]
    H = 5 * smoothstep(0, 5, d) + 2.5 * rng.uniform(-1, 1, len(cuts))[k] + 1.6 * fbm(N, 2204, 5, 90, beta=1.5, aniso=(1.0, 2.0))
    G1, G2, _ = jworley(N, 5, 2205, jit=0.9)
    joint = (1 - smoothstep(0.0, 0.012, G2 - G1)) * smoothstep(-0.3, 0.6, fbm(N, 2206, 2, 12, beta=1.6))
    H -= 4 * joint
    sh = 0.62 + 0.42 * relief(normals_from_height(blur_wrap(H, 0.8) * 0.9), 250, 50)
    col = col * sh[..., None]
    col = over(col, hexrgb('#2c1812'), (1 - smoothstep(0.6, 2.6, d)) * 0.7 + joint * 0.6 * smoothstep(0.6, 2.6, d))
    return col


# ------------------------------------------------------------------ c: geode

def ground_c():
    rng = np.random.default_rng(31)
    F1, F2, ID, m = hexes(N, 12, 14, 3101)
    e = (F2 - F1) * N
    tone = np.random.default_rng(3102).uniform(-1, 1, m)[ID]
    lev = np.random.default_rng(3103).uniform(0, 1, m)[ID]
    col = mix(hexrgb('#34373f'), hexrgb('#565b66'), 0.5 + 0.5 * tone)
    col = col * (1 + 0.07 * fbm(N, 3104, 20, 200, beta=1.0))[..., None]
    H = 3.0 * lev + 2.0 * smoothstep(0.0, 3.4, e) + 0.25 * fbm(N, 3105, 20, 160, beta=1.2)
    col = col * (0.62 + 0.45 * relief(normals_from_height(blur_wrap(H, 0.7) * 1.1), 225, 48))[..., None]
    silt = smoothstep(0.5, 1.6, fbm(N, 3106, 2, 14, beta=2.0))
    col = over(col, hexrgb('#4b4d55'), silt * 0.8)
    gap = (1 - smoothstep(0.3, 1.5, e)) * (1 - 0.8 * silt)
    col = over(col, hexrgb('#0c0d12'), gap * 0.85)
    glow = np.zeros((N, N, 3))
    seam = gap * smoothstep(1.25, 1.9, fbm(N, 3107, 2, 9, beta=2.0))
    col = over(col, hexrgb('#6fd6d8'), seam * 0.6)
    glow_add(glow, seam, hexrgb('#48d8dc'), 0.7)
    glow_add(glow, blur_wrap(seam, 3.5), hexrgb('#2aa7b4'), 0.7)
    img = np.concatenate([col, np.ones((N, N, 1))], -1)
    pebbles(img, rng, 200, ['#5a5f6a', '#3c3f48', '#7fbfc6'], (0.5, 1.6))
    return img[..., :3], np.clip(glow, 0, 1)


def rock_c():
    H, edge, r = crag_height(331, n_blocks=30, amp=22)
    Nn = normals_from_height(H * 0.8)
    sh = cast_shadow(H, 26, 42)
    base = mix(hexrgb('#23252c'), hexrgb('#3c404a'), smoothstep(-1.4, 1.4, fbm(N, 3301, 3, 80, beta=1.8)))
    col = base * (0.4 + 0.95 * lambert(Nn, 225, 45) * (0.45 + 0.55 * sh))[..., None]
    seam = (1 - smoothstep(0.6, 2.4, edge)) * smoothstep(0.35, 1.3, fbm(N, 3302, 2, 8, beta=2.0))
    col = over(col, hexrgb('#0a0b10'), (1 - smoothstep(0.5, 3, edge)) * 0.8)
    col = over(col, hexrgb('#62ccd2'), seam * 0.7)
    glow = np.zeros((N, N, 3))
    glow_add(glow, seam, hexrgb('#48d8dc'), 0.8)
    glow_add(glow, blur_wrap(seam, 4), hexrgb('#2aa7b4'), 0.6)
    return col, np.clip(glow, 0, 1)


# ------------------------------------------------------------------ the openings (one picture, 512 px over 4 x 4 tiles, its middle the tile you walk in at)

def noise_ring(th, seed, amp):
    rng = np.random.default_rng(seed)
    return sum(amp / k * np.cos(k * th + rng.uniform(0, TAU)) * rng.uniform(0.5, 1) for k in (2, 3, 4, 5, 7, 9))


def lit(H, col, dark, az=225, el=46, k=1.0, steps=60):
    """A height field in pixels lit from the top left, its own shadow on it."""
    Nn = normals_from_height(blur_wrap(H, 0.8) * k)
    t = np.tan(np.radians(el)); occ = np.zeros_like(H)
    for q in range(1, steps + 1):
        d = int(round(q * 1.4 / np.sqrt(2)))
        occ = np.maximum(occ, np.roll(np.roll(H, d, 0), d, 1) - H - q * 1.4 * t)
    sh = 1 - 0.62 * smoothstep(0.0, 4.0, occ)
    out = col * (0.42 + 0.6 * relief(Nn, az, el))[..., None] * sh[..., None]
    return out * (1 - dark)[..., None]


def finish(col, a, glow=None):
    img = np.concatenate([np.clip(col, 0, 1), np.clip(a, 0, 1)[..., None]], -1)
    return img


def polar():
    x, y = (XX - N / 2) / 128, (YY - N / 2) / 128   # in tiles from the middle
    return x, y, np.hypot(x, y), np.arctan2(y, x)


def opening_a():
    """A round sinkhole: the ground broken in rings, ledges of limestone going down to a pale blue dark."""
    x, y, r, th = polar()
    rr = r / (1 + noise_ring(th, 41, 0.13)) + 0.035 * fbm(N, 4101, 4, 40, beta=1.6)
    R = 1.12
    depth = np.clip((R - rr) / R, 0, 1)
    led = depth * 5
    fl = np.floor(led); st = fl + smoothstep(0.55, 1.0, led - fl)
    side = 0.55 + 0.45 * np.cos(th - np.pi / 2)                      # the south side shelves gently: the way in
    H = -26 * st * (1.15 - 0.45 * side)
    lipw = np.exp(-((rr - R) / 0.13) ** 2)
    H += 5 * lipw + 2.2 * fbm(N, 4102, 6, 80, beta=1.5)
    F1, F2, ID = jworley(N, 9, 4103, jit=0.9)
    crack = (1 - smoothstep(0.0, 0.05, F2 - F1)) * smoothstep(R + 0.42, R + 0.02, rr)
    H -= 5 * crack
    base = mix(hexrgb('#8d9494'), hexrgb('#b6b4a6'), smoothstep(-1.2, 1.4, fbm(N, 4104, 3, 40, beta=1.8)))
    dark = np.clip(smoothstep(0.22, 0.86, depth) * 0.985, 0, 1)
    col = lit(H, base, dark)
    col = over(col, hexrgb('#123640'), smoothstep(0.5, 0.95, depth) * 0.5)
    a = smoothstep(R + 0.42 + 0.12 * np.maximum(-2, fbm(N, 4105, 4, 30, beta=1.6)), R + 0.1, rr) * smoothstep(1.85, 1.7, r)
    # at night: what little light the wet stone gives back, up out of the hole on its ledges, and the lip catching it
    well = smoothstep(0.02, 0.3, depth) * (0.3 + 0.7 * smoothstep(0.15, 0.9, depth))
    glow = (lit(H, base, 0 * dark) * well[..., None] * 1.15 + 0.16 * well[..., None] + 0.55 * np.exp(-((rr - R) / 0.03) ** 2)[..., None]) * hexrgb('#9fd8dc')
    return finish(col, a), np.clip(glow, 0, 1) * a[..., None]


def opening_b():
    """A cleft: the land has slumped along a crack; slabs of it lie down into the dark as a ramp, the beds showing in the back wall."""
    x, y, r, th = polar()
    w = 0.86 + 0.16 * np.sin(y * 2.2 + 0.6) + 0.05 * fbm(N, 4201, 3, 30, beta=1.7)
    top, bot = -0.95 + 0.07 * fbm(N, 4202, 3, 24, beta=1.7) + 0.18 * x * x, 1.42
    inx = smoothstep(w, w - 0.03, np.abs(x)); iny = smoothstep(top, top + 0.03, y) * smoothstep(bot + 0.05, bot - 0.25, y)
    hole = inx * iny
    t = np.clip((bot - y) / (bot - top), 0, 1)                      # 0 at the south lip, 1 at the back wall
    F1, F2, ID = jworley(N, 9, 4203, jit=0.9)
    rng = np.random.default_rng(42)
    gx, gy, off = rng.uniform(-1, 1, 81)[ID], rng.uniform(-1, 1, 81)[ID], rng.uniform(-1, 1, 81)[ID]
    slab = 6 * off + 7 * (gx * np.sin(x * 9) + gy * np.cos(y * 9)) * 0.4 - 9 * (1 - smoothstep(0.0, 0.07, F2 - F1))
    H = -hole * (92 * t) + hole * slab * smoothstep(0.02, 0.2, t)
    H += hole * 0.9 * fbm(N, 4208, 24, 200, beta=1.0)
    H += (1 - hole) * (3 * np.exp(-((np.abs(x) - w) / 0.12) ** 2) + 1.6 * fbm(N, 4204, 8, 80, beta=1.5))
    base = mix(hexrgb('#935a3f'), hexrgb('#b98660'), smoothstep(-1.2, 1.4, fbm(N, 4205, 3, 40, beta=1.8)))
    base = over(base, mix(hexrgb('#7c4632'), hexrgb('#c08c60'), 0.5 + 0.5 * off), hole * 0.7)
    # the back wall and the sides: beds
    vb = (y * 128 + 5 * fbm(N, 4206, 1.5, 8, beta=2.2))
    bed = 0.5 + 0.5 * np.sin(vb * 0.42) * np.cos(vb * 0.17)
    back = hole * smoothstep(top + 0.5, top + 0.42, y)
    base = over(base, mix(hexrgb('#5f3527'), hexrgb('#c99a6c'), bed), back)
    dark = hole * np.clip(smoothstep(0.3, 0.78, t) * 0.98 - 0.72 * back * smoothstep(top + 0.42, top, y), 0, 1)
    col = lit(H, base, dark)
    d = np.maximum(np.abs(x) - w, np.maximum(top - y, y - bot))
    a = smoothstep(0.34 + 0.1 * np.maximum(-2, fbm(N, 4207, 4, 30, beta=1.6)), 0.02, d)
    # at night: a warm dimness out of the cleft, over its slabs and the beds behind, and its lip
    well = hole * (0.22 + 0.78 * smoothstep(0.05, 0.75, t))
    glow = (lit(H, base, 0 * dark) * well[..., None] * 1.3 + 0.1 * well[..., None] + 0.6 * (np.exp(-(d / 0.03) ** 2) * smoothstep(bot - 0.04, bot - 0.6, y))[..., None]) * hexrgb('#f0b070')
    return finish(col, a), np.clip(glow, 0, 1) * a[..., None]


def opening_c():
    """A shaft in black columns: they step down like seats round it into the dark, crystal in the joints of the lip."""
    x, y, r, th = polar()
    F1, F2, ID, m = hexes(N, 16, 18, 4301, 0.24)
    cx, cy = np.zeros(m), np.zeros(m)
    cnt = np.bincount(ID.ravel(), minlength=m)
    cx = np.bincount(ID.ravel(), x.ravel(), m) / cnt; cy = np.bincount(ID.ravel(), y.ravel(), m) / cnt
    rc = np.hypot(cx, cy) / (1 + noise_ring(np.arctan2(cy, cx), 43, 0.12))
    rng = np.random.default_rng(43)
    R = 1.2
    dc = np.clip((R - rc) / R, 0, 1)
    up = np.where((rc > R) & (rc < R + 0.34), rng.uniform(0, 1, m) ** 2 * 16, 0)
    hc = -np.floor(dc * 7) * 17 - rng.uniform(0, 6, m) * (dc > 0) + up
    inn = (rc < R + 0.34 + rng.uniform(-0.18, 0.12, m)) & (np.hypot(cx, cy) < 1.75)
    e = (F2 - F1) * N
    H = hc[ID] + 3 * smoothstep(0, 3, e) + 0.5 * fbm(N, 4302, 20, 160, beta=1.2)
    tone = rng.uniform(-1, 1, m)[ID]
    base = mix(hexrgb('#3b3f49'), hexrgb('#666c79'), 0.5 + 0.5 * tone)
    dark = np.clip(smoothstep(0.3, 0.92, dc[ID]) * 0.99, 0, 1)
    col = lit(H, base, dark)
    gap = 1 - smoothstep(0.4, 1.8, e)
    col = over(col, hexrgb('#08090d'), gap * 0.8)
    seam = (1 - smoothstep(0.5, 2.2, e)) * np.exp(-((rc[ID] - R * 0.86) / 0.3) ** 2) * smoothstep(-0.2, 0.7, fbm(N, 4303, 2, 9, beta=1.8))
    col = over(col, hexrgb('#7fe0e2'), seam * 0.85)
    glow = np.zeros((N, N, 3)); glow_add(glow, seam, hexrgb('#4fe0e4'), 0.9); glow_add(glow, blur_wrap(seam, 4), hexrgb('#2aa7b4'), 0.9)
    # crystals standing in the lip
    im = Image.fromarray((np.zeros((N, N, 4)) * 255).astype(np.uint8)); from PIL import ImageDraw, ImageFilter
    S4 = 4; big = Image.new('RGBA', (N * S4, N * S4)); d = ImageDraw.Draw(big); gl = Image.new('RGBA', big.size); dg = ImageDraw.Draw(gl)
    for k in range(17):
        an = rng.uniform(0, TAU); rad = R * (1 + float(noise_ring(np.array(an), 43, 0.12))) * rng.uniform(0.96, 1.16)
        px, py = (N / 2 + np.cos(an) * rad * 128) * S4, (N / 2 + np.sin(an) * rad * 128) * S4
        L = rng.uniform(16, 40) * S4; wd = L * rng.uniform(0.2, 0.28); tilt = np.cos(an) * 0.55 + rng.uniform(-0.2, 0.2)
        ux, uy = np.sin(tilt), -np.cos(tilt); vx, vy = -uy, ux
        P = lambda a, b: (px + ux * L * a + vx * wd * b, py + uy * L * a + vy * wd * b)
        d.ellipse([px - wd * 0.6, py - wd * 0.2, px + wd * 2.4, py + wd * 0.9], fill=(5, 8, 12, 110))
        d.polygon([P(0, -1), P(0.74, -1), P(1, 0), P(0.74, 0.1), P(0, 0.1)], fill=(176, 240, 240, 255))
        d.polygon([P(0, 0.1), P(0.74, 0.1), P(1, 0), P(0.74, 1), P(0, 1)], fill=(66, 150, 162, 255))
        dg.polygon([P(0, -1), P(0.74, -1), P(1, 0), P(0.74, 1), P(0, 1)], fill=(90, 220, 226, 255))
    cr = np.asarray(big.resize((N, N), Image.LANCZOS)).astype(float) / 255
    cg = np.asarray(gl.resize((N, N), Image.LANCZOS)).astype(float) / 255
    col = over(col, cr[..., :3], cr[..., 3])
    glow += cg[..., :3] * cg[..., 3:4] * 0.75 + np.stack([blur_wrap(cg[..., c] * cg[..., 3], 5) for c in range(3)], -1) * 0.6
    a = np.maximum(inn[ID].astype(float) * (r < 1.78), cr[..., 3])  # (cells cut by the tile's edge are left out)
    a = np.maximum(np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))).astype(float) / 255, 0)
    return finish(col, a), np.clip(glow, 0, 1) * np.clip(a + 0.5, 0, 1)[..., None] * (1 - smoothstep(1.7, 1.85, r))[..., None]


def foot(k):
    """What fell in under an opening: a low heap of broken stone in the cave's own rock, thinning out over the floor."""
    x, y, r, th = polar()
    seed = 70 + ord(k)
    rng = np.random.default_rng(seed)
    if k == 'c':
        F1, F2, ID, m = hexes(N, 22, 25, seed, 0.3)
    else:
        F1, F2, ID = jworley(N, 22, seed, jit=0.95, warp=(3 * fbm(N, seed + 1, 3, 20, beta=1.6), 3 * fbm(N, seed + 2, 3, 20, beta=1.6))); m = 22 * 22
        F1, F2 = F1 / 22, F2 / 22
    cnt = np.maximum(1, np.bincount(ID.ravel(), minlength=m))
    cx = np.bincount(ID.ravel(), x.ravel(), m) / cnt; cy = np.bincount(ID.ravel(), y.ravel(), m) / cnt
    rc = np.hypot(cx, cy)
    there = rng.uniform(0, 1, m) < np.clip(1.25 - rc / 1.15, 0, 0.93)
    there &= (rc < 1.6) & (np.bincount(ID.ravel(), r.ravel() > 1.8, m) == 0)   # (none cut by the picture's edge)
    e = (F2 - F1) * N
    body = smoothstep(1.0, 6.0, e) * there[ID]
    hs = rng.uniform(4, 11, m)[ID] + 9 * np.clip(1 - rc / 1.0, 0, 1)[ID]
    H = body * hs + 1.2 * body * fbm(N, seed + 3, 10, 120, beta=1.3)
    pal = {'a': ('#7c868b', '#b4b8b2'), 'b': ('#7c4632', '#b98660'), 'c': ('#3b3f49', '#666c79')}[k]
    col = lit(H, mix(hexrgb(pal[0]), hexrgb(pal[1]), rng.uniform(0, 1, m)[ID]), np.zeros((N, N)), steps=24)
    a = smoothstep(0.1, 0.45, body)
    sh = np.roll(np.roll(blur_wrap(a, 2.2), 4, 0), 4, 1) * 0.55
    out = np.concatenate([col, np.ones((N, N, 1))], -1)
    al = np.maximum(a, sh); out[..., :3] = col * (a / np.maximum(al, 1e-6))[..., None]
    return finish(out[..., :3], al)


def main():
    which, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    for k in 'abc' if which == 'all' else which:
        name = {'a': 'limestone', 'b': 'sandstone', 'c': 'geode'}[k]

        def save(n, a, q=88):
            Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA' if a.shape[2] == 4 else 'RGB').save(f'{out}/{name}-{n}.webp', quality=q, method=6)
        if k == 'c':
            (g, gg), (r, rg) = ground_c(), rock_c()
            save('ground-glow', gg, 82); save('rock-glow', rg, 82)
        else:
            g, r = (ground_a(), rock_a()) if k == 'a' else (ground_b(), rock_b())
        o, og = {'a': opening_a, 'b': opening_b, 'c': opening_c}[k]()
        save('open-glow', og, 82)
        save('ground', g); save('rock', r); save('open', o); save('foot', foot(k))


if __name__ == '__main__':
    main()

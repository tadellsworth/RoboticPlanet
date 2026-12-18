"""Ramp options (the game's `slope` key: one tile, uphill at the TOP of the image; the game rotates it to face uphill).
The game paints the tile's own ground first and the slope over it (drawSlope), so a slope image may leave parts
see-through and the biome's ground shows there: one image then sits in every biome.

  A  Graded track: a see-through overlay. The biome's own ground, cut and packed into a ramp: shade deepening
     toward the foot, two worn wheel ruts running uphill, low rubble berms along both sides.
  B  Stone ramp: a laid ramp of rough cut flagstones in five shallow steps, kerb blocks on both sides, rubble spilling
     into the ground at its edges. Opaque in the middle.
  C  Colony ramp: a poured concrete ramp with anti-slip grooves, faded yellow chevrons pointing uphill and steel
     kerbs with hazard bands (the same language as the Ramp's construction art). Opaque in the middle.

Built like the terrain tiles: a heightfield at 4x, lit from the top-left (kept soft, as the game turns the image),
then downsampled. Writes <out>/<opt>/slope.png (256) and slope-128.png.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from scipy import ndimage
from tex import fbm, hexrgb, smoothstep, mix, relief, normals_from_height, light_dir

def mx(a, b, t):
    t = np.asarray(t)
    if t.ndim == 2: t = t[..., None]
    return a + (np.asarray(b) - a) * t


SS = 4
OUT = 256
N = OUT * SS
ys, xs = (np.mgrid[0:N, 0:N] + 0.5) / N  # 0..1, y down (uphill is y=0)


def noise(seed, lo, hi, beta=1.5):
    return fbm(N, seed, lo, hi, beta=beta)


def finish(col, a, path):
    a = np.clip(a, 0, 1)
    pm = np.concatenate([np.clip(col, 0, 1) * a[..., None], a[..., None]], -1)
    pm = pm.reshape(OUT, SS, OUT, SS, 4).mean((1, 3))
    al = pm[..., 3:4]
    rgb = np.where(al > 1e-5, pm[..., :3] / np.maximum(al, 1e-5), 0)
    im = Image.fromarray((np.concatenate([rgb, al], -1) * 255 + 0.5).astype(np.uint8), 'RGBA')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path)
    im.resize((128, 128), Image.LANCZOS).save(path.replace('.png', '-128.png'))


def wings(col, a, style):
    """Wing walls: the cliff the ramp is cut into, standing beside its top and tapering away to nothing toward its
    foot, so the ramp meets the cliff faces drawn on the tiles either side of it."""
    side = np.minimum(xs, 1 - xs)
    w = 0.19 * (1 - smoothstep(0.0, 0.78, ys)) ** 1.1
    m = np.clip((w - side) * N * 0.6, 0, 1)
    left = xs < 0.5
    rim = np.exp(-((side - w) / 0.008) ** 2) * (w > 0.01)          # the wall's top edge, along the ramp
    # its shadow on the ramp (light from the left: the left wall shades the ramp beside it)
    shm = np.clip((w + 0.035 * (1 - ys) - side) * N * 0.3, 0, 1) * left * (1 - m)
    shm = __import__('scipy').ndimage.gaussian_filter(shm, 5)
    if style == 'earth':
        st = 0.5 + 0.5 * np.sin((side - w) * 220 + 3 * noise(61, 3, 20))
        wc = mx(hexrgb('#16120e'), hexrgb('#3a322a'), st * 0.6)
        wc = mx(wc, hexrgb('#6a6056'), (~left) * 0.3)
        wa = 0.72
    elif style == 'stone':
        r = (ys * 9 + (np.floor(side * 60) % 2) * 0.5)
        joint = np.maximum(np.exp(-(((r % 1) - 0.5) / 0.06) ** 2), np.exp(-((((side * 60) % 1) - 0.5) / 0.08) ** 2))
        wc = hexrgb('#7c7266') * (0.85 + 0.15 * noise(62, 20, 200))[..., None]
        wc = mx(wc * (0.7 + 0.35 * (~left))[..., None], hexrgb('#2a241e'), joint * 0.6)
        wa = 1.0
    else:
        wc = hexrgb('#8d877e') * (0.88 + 0.12 * noise(63, 20, 300))[..., None] * (0.72 + 0.3 * (~left))[..., None]
        hz = ((ys * 12 + side * 12) % 1.0) < 0.5
        band = np.clip(1 - np.abs(side - (w - 0.018)) / 0.016, 0, 1) * (w > 0.03)
        wc = mx(wc, np.where(hz[..., None], hexrgb('#d2a326'), hexrgb('#24221f')), band)
        wa = 1.0
    sh = shm * 0.42
    col = mx(col, hexrgb('#0e0804'), sh * (a > 0.4) + 0)
    a2 = a + sh * (1 - a) * (a <= 0.4)
    col = np.where(((a <= 0.4) & (sh > 0.01))[..., None], mx(col, hexrgb('#0e0804'), np.clip(sh / np.maximum(a2, 1e-4), 0, 1)), col)
    a = a2
    mm = m * wa
    col = (col * (a * (1 - mm))[..., None] + wc * mm[..., None]) / np.maximum(a * (1 - mm) + mm, 1e-4)[..., None]
    a = a * (1 - mm) + mm
    col = mx(col, hexrgb('#f2e2c8'), rim * 0.55)
    a = np.maximum(a, rim * 0.55)
    return col, a


def lightk(H, k, el=62):
    return relief(normals_from_height(H * k), 225, el)


def stones(rng, n, region, rmin, rmax, seed=0):
    """Height bumps of loose stones (sum of rounded cones) and a mask of them."""
    H = np.zeros((N, N)); M = np.zeros((N, N))
    for i in range(n):
        x, y = region(rng)
        r = rng.uniform(rmin, rmax)
        e = rng.uniform(0.6, 1.0)
        ang = rng.uniform(0, np.pi)
        dx, dy = xs - x, ys - y
        u = (dx * np.cos(ang) + dy * np.sin(ang)) / r
        v = (-dx * np.sin(ang) + dy * np.cos(ang)) / (r * e)
        d = np.sqrt(u * u + v * v)
        h = np.sqrt(np.clip(1 - d * d, 0, 1)) * r * 40
        H = np.maximum(H, h)
        M = np.maximum(M, np.clip((1 - d) * 6, 0, 1))
    return H, M


def shadow_of(M, dx=0.012, dy=0.014, blur=6):
    s = np.roll(np.roll(M, int(dy * N), 0), int(dx * N), 1)
    return ndimage.gaussian_filter(s, blur)


# ------------------------------------------------------------------------------------------------- A graded track
def option_A(out):
    rng = np.random.default_rng(11)
    side = np.minimum(xs, 1 - xs)                         # distance from the left or right edge
    berm = smoothstep(0.02, 0.09, side) * (1 - smoothstep(0.13, 0.2, side))
    # wheel ruts: two bands at x 0.34 and 0.66, a little wavy
    wob = 0.012 * noise(21, 2, 6, 2.0)
    rut = np.maximum(np.exp(-((xs - 0.34 + wob) / 0.055) ** 2), np.exp(-((xs - 0.66 + wob) / 0.055) ** 2))
    tread = 0.5 + 0.5 * np.sign(np.sin(ys * 64 * np.pi + 3 * (xs > 0.5)))  # tyre tread marks across the ruts
    g = noise(22, 30, 220, 1.0)
    Hs, Ms = stones(rng, 46, lambda r: (r.choice([r.uniform(0.03, 0.17), r.uniform(0.83, 0.97)]), r.uniform(0, 1)), 0.012, 0.03)
    H = 1.6 * berm * (0.7 + 0.3 * noise(23, 4, 30)) - 0.5 * rut + 0.04 * g + Hs * 0.035
    lit = lightk(H, 30, 60)
    # colour: a mostly transparent overlay. Shade (darker toward the foot), the ruts' packed dark, lit berm tops.
    col = np.zeros((N, N, 3)); a = np.zeros((N, N))
    foot = smoothstep(0.15, 1.0, ys)
    # base tint: the cut is darker and a touch warmer than the ground round it, deepening downhill
    col[:] = hexrgb('#2a1a10'); a += 0.02 + 0.2 * foot ** 1.5
    # graded benches: four soft terraces, each with a lit lip and a shadow under it
    bf = (ys * 4 + 0.05 * noise(25, 2, 10, 2.0)) % 1.0
    blip = np.exp(-((bf - 0.93) / 0.07) ** 2) * (0.6 + 0.4 * noise(26, 4, 30)) * (ys > 0.2) * (1 - smoothstep(0.17, 0.2, side) * 0) * (side > 0.12)
    bsh = np.exp(-((bf - 0.08) / 0.09) ** 2) * (ys > 0.2) * (side > 0.12)
    col = (col * a[..., None] + hexrgb('#140c06') * (bsh * 0.12)[..., None]) / np.maximum(a + bsh * 0.12, 1e-4)[..., None]; a = a + bsh * 0.12 * (1 - a)
    # top lip: a lighter band where it meets the higher ground
    lip = 1 - smoothstep(0.0, 0.12, ys)
    col = col * (1 - lip[..., None]) + hexrgb('#f4dcb8') * lip[..., None]; a = np.maximum(a, lip * 0.16)
    # ruts: compacted, darker, with tread
    hl = np.clip(blip, 0, 1) * 0.16
    col = (col * a[..., None] + hexrgb('#ffeacc') * hl[..., None]) / np.maximum(a + hl, 1e-4)[..., None]; a = a + hl * (1 - a)
    ra = rut * (0.18 + 0.08 * tread) * (1 - lip * 0.6)
    col = col * (1 - ra[..., None]) + hexrgb('#1c120a') * ra[..., None]; a = a + ra * (1 - a)
    # berms: lit tops and shaded far sides
    hi = np.clip(lit - 1.0, 0, 1) * berm; lo = np.clip(1.0 - lit, 0, 1) * berm
    col = (col * a[..., None] + hexrgb('#fff0d8') * (hi * 0.5)[..., None]) / np.maximum(a + hi * 0.5, 1e-4)[..., None]; a = a + hi * 0.5 * (1 - a)
    col = (col * a[..., None] + hexrgb('#140c06') * (lo * 0.9)[..., None]) / np.maximum(a + lo * 0.9, 1e-4)[..., None]; a = a + lo * 0.9 * (1 - a)
    # the outer edges fall away into the cliffs beside: a soft dark band
    edge = 1 - smoothstep(0.0, 0.035, side)
    col = col * (1 - edge[..., None]) + hexrgb('#120a05') * edge[..., None]; a = np.maximum(a, edge * 0.0)
    # loose stones on the berms: opaque grey-brown pebbles, lit, with shadows
    sh = shadow_of(Ms) * 0.5
    col = (col * a[..., None] + hexrgb('#140c06') * sh[..., None]) / np.maximum(a + sh, 1e-4)[..., None]; a = a + sh * (1 - a)
    sl = lightk(Hs, 0.06, 50)
    scol = hexrgb('#7a6a5c')[None, None] * (0.55 + 0.6 * sl)[..., None] * (0.9 + 0.2 * noise(24, 20, 100))[..., None]
    col = col * (1 - Ms[..., None]) + scol * Ms[..., None]; a = np.maximum(a, Ms)
    col, a = wings(col, a, 'earth')
    finish(col, a, f'{out}/A/slope.png')


# ------------------------------------------------------------------------------------------------- B stone ramp
def option_B(out):
    rng = np.random.default_rng(12)
    side = np.minimum(xs, 1 - xs)
    kerbM = smoothstep(0.045, 0.055, side) * (1 - smoothstep(0.155, 0.165, side))
    deck = smoothstep(0.155, 0.165, side)
    # five steps: each a band of flagstones; the step's lip (its downhill edge) a little raised and lit
    nst = 5
    sy = ys * nst
    k = np.floor(sy); f = sy - k                           # f: 0 at the step's uphill side, 1 at its lip
    stepH = (nst - k) * 0.25 + (1 - f) * 0.0               # higher uphill
    # flagstone joints: across at each step, along at staggered places
    jx = (xs * 3.2 + 0.5 * (k % 2) + 0.13 * noise(31, 2, 8)) % 1.0
    jointA = np.exp(-(np.minimum(jx, 1 - jx) / 0.012) ** 2)
    jointS = np.exp(-(np.minimum(f, 1 - f) / 0.018) ** 2)
    stoneN = noise(32, 20, 260, 0.9)
    H = stepH * deck + 0.02 * stoneN - 0.05 * (jointA + jointS) * deck
    # rounded edges of each flag: bevel near joints
    H += 0.03 * deck * (1 - np.exp(-(np.minimum(f, 1 - f) / 0.06) ** 2))
    # kerb blocks: taller, blocky
    kb = np.floor(ys * 4 + 0.3)
    kerbH = 1.75 - ys * 0.3 + 0.04 * noise(33, 10, 120)
    kj = np.exp(-(np.minimum((ys * 4 + 0.3) % 1, 1 - (ys * 4 + 0.3) % 1) / 0.02) ** 2)
    H = np.where(kerbM > 0.5, kerbH - 0.08 * kj, H)
    H = ndimage.gaussian_filter(H, 1.2)
    lit = lightk(H, 26, 58)
    # flag colours: weathered warm grey with per-stone variation
    sid = (k * 7 + np.floor(xs * 3.2 + 0.5 * (k % 2) + 0.13 * noise(31, 2, 8))) % 5
    base = mx(hexrgb('#8d8478'), hexrgb('#a59c8e'), (sid / 4)[..., None] * 0.8)
    base = base * (0.9 + 0.12 * stoneN)[..., None]
    base = mx(base, hexrgb('#5e554a'), (smoothstep(1.3, 2.2, noise(34, 6, 60, 1.6)) * 0.5)[..., None])   # grime
    base = base * (1.08 - 0.3 * smoothstep(0.0, 1.0, ys))[..., None]   # a little darker downhill
    kcol = hexrgb('#7c7469') * (0.92 + 0.1 * noise(35, 20, 200))[..., None]
    col = mx(base, kcol, kerbM)
    col = col * (0.42 + 0.62 * lit)[..., None]
    col = mx(col, hexrgb('#2a241e'), (0.55 * np.maximum(jointA, jointS) * deck)[..., None])
    col = mx(col, hexrgb('#2a241e'), (0.5 * kj * kerbM)[..., None])
    # shadow cast by each step's lip onto the flag below it, and by the kerbs onto the deck
    lipsh = np.exp(-(f / 0.1) ** 2) * 0.5 * deck * (k > 0)
    col = mx(col, hexrgb('#efe6d6'), (np.exp(-((f - 0.985) / 0.02) ** 2) * 0.45 * deck * (k < nst - 1))[..., None])
    ksh = ndimage.gaussian_filter(np.roll(kerbM, int(0.02 * N), 1), 8) * deck * 0.45
    col = col * (1 - lipsh - ksh)[..., None]
    a = np.maximum(deck, kerbM)
    # outside the kerbs: rubble and a dark fall-off into the cliff beside (see-through, ground shows)
    Hs, Ms = stones(rng, 40, lambda r: (r.choice([r.uniform(0.0, 0.05), r.uniform(0.95, 1.0)]), r.uniform(0, 1)), 0.01, 0.026)
    outside = 1 - smoothstep(0.045, 0.055, side)
    sh = (shadow_of(Ms) * 0.45 + (1 - smoothstep(0.0, 0.05, side)) * 0.45) * outside
    col = col * (1 - sh * (1 - a))[..., None] * 1 + 0
    col = np.where((a < 0.5)[..., None], hexrgb('#120a05'), col)
    a = a + sh * (1 - a)
    sl = lightk(Hs, 0.06, 50)
    scol = hexrgb('#80776c')[None, None] * (0.55 + 0.6 * sl)[..., None]
    Ms = Ms * outside
    col = col * (1 - Ms[..., None]) + scol * Ms[..., None]; a = np.maximum(a, Ms)
    col, a = wings(col, a, 'stone')
    finish(col, a, f'{out}/B/slope.png')


# ------------------------------------------------------------------------------------------------- C colony ramp
def option_C(out):
    rng = np.random.default_rng(13)
    side = np.minimum(xs, 1 - xs)
    kerbM = smoothstep(0.035, 0.045, side) * (1 - smoothstep(0.125, 0.135, side))
    deck = smoothstep(0.125, 0.135, side)
    groove = np.exp(-((((ys * 18) % 1.0) - 0.5) / 0.08) ** 2)            # anti-slip grooves across
    cn = noise(41, 20, 300, 0.8)
    H = (1 - ys) * 0.6 * deck - 0.04 * groove * deck + 0.01 * cn
    # slab joints: one across the middle, one along the centre line
    jA = np.exp(-((xs - 0.5) / 0.006) ** 2) * deck
    jS = np.exp(-((ys - 0.5) / 0.006) ** 2) * deck
    H -= 0.05 * (jA + jS)
    H = np.where(kerbM > 0.5, 1.4 - ys * 0.4, H)
    H = ndimage.gaussian_filter(H, 1.0)
    lit = lightk(H, 26, 60)
    con = hexrgb('#9a948a') * (0.92 + 0.1 * cn)[..., None]
    con = mx(con, hexrgb('#6c665c'), (smoothstep(1.0, 2.0, noise(42, 4, 50, 1.7)) * 0.45)[..., None])     # stains
    con = mx(con, hexrgb('#4a3a2c'), (rutsC := np.maximum(np.exp(-((xs - 0.33) / 0.05) ** 2), np.exp(-((xs - 0.67) / 0.05) ** 2)) * 0.22)[..., None])  # tyre wear
    # chevrons pointing uphill, faded yellow paint
    cx = np.abs(xs - 0.5)
    chev = np.zeros((N, N))
    for y0 in (0.28, 0.5, 0.72):
        d = (ys - y0) - cx * 0.9
        chev = np.maximum(chev, (np.abs(d) < 0.03) * (cx < 0.22))
    chev = ndimage.gaussian_filter(chev.astype(float), 1.2)
    wear = smoothstep(-0.3, 1.2, noise(43, 10, 160, 1.0))
    con = mx(con, hexrgb('#d9a62a'), (chev * 0.85 * wear)[..., None])
    # steel kerbs with hazard bands
    hz = ((ys * 10 + xs * 0) % 1.0) < 0.5
    kcol = np.where(hz[..., None], hexrgb('#d2a326'), hexrgb('#24221f'))
    kcol = mx(kcol, hexrgb('#5a5650'), (smoothstep(0.5, 1.8, noise(44, 10, 120)) * 0.5)[..., None])
    col = mx(con, kcol, kerbM)
    col = col * (0.42 + 0.62 * lit)[..., None]
    col = mx(col, hexrgb('#2e2a26'), (0.6 * (jA + jS) + 0.25 * groove * deck)[..., None])
    ksh = ndimage.gaussian_filter(np.roll(kerbM, int(0.018 * N), 1), 7) * deck * 0.4
    col = col * (1 - ksh)[..., None]
    a = np.maximum(deck, kerbM)
    outside = 1 - smoothstep(0.035, 0.045, side)
    sh = (1 - smoothstep(0.0, 0.04, side)) * 0.5 * outside
    col = np.where((a < 0.5)[..., None], hexrgb('#120a05'), col)
    a = a + sh * (1 - a)
    # bolts on the kerbs
    for yb in np.arange(0.06, 1.0, 0.125):
        for xb in (0.085, 0.915):
            d = np.hypot(xs - xb, ys - yb)
            m = np.clip((0.008 - d) * N * 0.5, 0, 1)
            col = mx(col, hexrgb('#c9c4ba'), m[..., None] * 0.9)
    col, a = wings(col, a, 'concrete')
    finish(col, a, f'{out}/C/slope.png')


if __name__ == '__main__':
    out = sys.argv[1]
    for o in (sys.argv[2:] or ['A', 'B', 'C']):
        {'A': option_A, 'B': option_B, 'C': option_C}[o](out)
        print('ramp', o)

"""Healing ground, "Creeping carpet" (the owner's pick B, ART_GUIDE Batch 62): a seamless overlay per biome (4 x 4 tiles,
512 px: 128 px a tile), the regrowth as a carpet (short grass and moss, dry straw, sand drifting over, snow settling,
violet moss) that creeps over the scorch in patches as it heals. Writes, into the game's art folder layout:

  biomes/<b>/heal.webp           the whole carpet (every stage shows part of it)
  biomes/<b>/heal-flowers.webp   three layers of flowers side by side (1536 x 512): stage 4 shows the first, 5 the first
                                 two, 6 all three (none on the Polar caps or Volcanic ground)
  scars/heal-order.webp          the growth order (grey: dark grows first), shared by every biome

The game makes each stage from these (healStage in js/warfx.js, the same sums as stage() here): stage k of 6 shows the
carpet where the order is under 0.04 + 0.84 (k/6)^0.85 (a soft edge), a darker rim where it meets the scorch, and the
flowers on the grown part. `--stages` also writes heal-<b>-1..6.png, the stages as the game makes them, to look at.
    python3 heal_carpet.py <art dir> [--stages <dir>] [biome ...]
"""
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

N = 512
args = sys.argv[1:]
stages_dir = None
if '--stages' in args:
    k = args.index('--stages'); stages_dir = args[k + 1]; del args[k:k + 2]
art = args[0]
B = {
    'jungle': dict(form='grass', grass=['#5f8a34', '#77a03e', '#4f7a2c'], moss=['#4f7a2c', '#6a9438'], flowers=['#f2e9d0', '#f4c542', '#e86a8a']),
    'swamp': dict(form='grass', grass=['#5c6a2e', '#75823c', '#4a5626'], moss=['#4a5626', '#5c6a2e'], flowers=['#e8e2c8', '#c9a7e8']),
    'autumn': dict(form='grass', grass=['#6c6c2c', '#9c8a3c', '#7a5a26'], moss=['#5e5e28', '#7a6a30'], flowers=['#f0e4c0', '#e0a040', '#c8603a']),
    'savanna': dict(form='dry', grass=['#a8984e', '#c4ab5c', '#8e7c3e'], moss=['#8e7c3e', '#a08a48'], flowers=['#f4d36a', '#f0ead8']),
    'tropical': dict(form='grass', grass=['#729053', '#94a75a', '#5f7d44'], moss=['#5f7d44', '#729053'], flowers=['#ff8fa8', '#ffe27a', '#ffffff']),
    'springs': dict(form='grass', grass=['#8d9a5e', '#a9ac70', '#73804a'], moss=['#73804a', '#8d9a5e'], flowers=['#f2ecd6', '#d9b8e8']),
    'desert': dict(form='sand', grass=['#9a8a50', '#b49c5c', '#806e3e'], sand='#ab7a50', flowers=['#f4d06a']),
    'volcanic': dict(form='moss', grass=['#5a6040', '#6f7448', '#4a5034'], moss=['#4a5034', '#5a6040', '#6f7448'], flowers=[]),
    'polar': dict(form='snow', grass=['#8a8a5a', '#a8a77a'], flowers=[]),
    'alien': dict(form='alien', grass=['#6a4c9a', '#8a62c8', '#5a3e88'], moss=['#5a3e88', '#6a4c9a'], flowers=['#cfa3ff', '#efe2ff']),
    'hollow': dict(form='alien', grass=['#4f3c70', '#7a52b8', '#3e2f5a'], moss=['#3e2f5a', '#4f3c70'], flowers=['#c093ff']),
}
rng = np.random.default_rng(5)


def tnoise(scale, seed, octaves=4):
    """Tileable value noise on N x N (periodic), 0..1."""
    r = np.random.default_rng(seed)
    acc = np.zeros((N, N)); amp = 1; tot = 0
    for o in range(octaves):
        g = scale * 2 ** o
        grid = r.random((g, g))
        x = np.arange(N) * g / N; i0 = np.floor(x).astype(int); f = x - i0; f = f * f * (3 - 2 * f)
        a = grid[np.ix_(i0 % g, i0 % g)]; b = grid[np.ix_(i0 % g, (i0 + 1) % g)]; c = grid[np.ix_((i0 + 1) % g, i0 % g)]; d = grid[np.ix_((i0 + 1) % g, (i0 + 1) % g)]
        fy = f[:, None]; fx = f[None, :]
        acc += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy); tot += amp; amp *= 0.5
    return acc / tot


def hexc(h, k=1.0):
    return tuple(int(min(255, int(h[i:i + 2], 16) * k)) for i in (1, 3, 5))


def wrap_draw(im, fn):
    """Draw fn(draw, dx, dy) nine times shifted by the tile so strokes over an edge come back on the other side."""
    d = ImageDraw.Draw(im)
    for dx in (-N, 0, N):
        for dy in (-N, 0, N):
            fn(d, dx, dy)


def carpet(b):
    P = B[b]
    form = P['form']
    im = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    if form in ('grass', 'dry', 'moss', 'alien'):
        # a mat of moss / short growth under the blades
        base = tnoise(8, 11)
        mc = np.array([hexc(c) for c in P['moss']], float)
        k = (tnoise(16, 12) * len(mc)).astype(int).clip(0, len(mc) - 1)
        rgb = mc[k] * (0.75 + 0.45 * base[..., None])
        lum = 0.85 + 0.3 * (tnoise(64, 13, 2) - 0.5)
        rgb = rgb * lum[..., None]
        a = np.full((N, N), 0.8 if form != 'dry' else 0.5)
        im = Image.fromarray(np.dstack([rgb.clip(0, 255), a * 255]).astype(np.uint8), 'RGBA')
        # blades: short strokes, a dark root and shadow (down-right), a lit tip (the light from the upper left)
        nb = {'grass': 5200, 'dry': 4200, 'moss': 1200, 'alien': 2400}[form]
        L = {'grass': 7, 'dry': 10, 'moss': 4, 'alien': 6}[form]
        pts = rng.random((nb, 2)) * N
        ang = -math.pi / 2 + rng.normal(0, 0.55 if form != 'dry' else 0.8, nb)
        ln = L * (0.6 + 0.8 * rng.random(nb))
        cols = [hexc(c) for c in P['grass']]
        ci = rng.integers(0, len(cols), nb)

        def blades(d, dx, dy):
            for (x, y), a2, l, c in zip(pts, ang, ln, ci):
                x += dx; y += dy
                if x < -20 or x > N + 20 or y < -20 or y > N + 20:
                    continue
                x1, y1 = x + math.cos(a2) * l, y + math.sin(a2) * l
                d.line([(x + 1.2, y + 1.0), (x1 + 2.0, y1 + 1.6)], fill=(10, 14, 6, 70), width=2)
                cc = cols[c]
                d.line([(x, y), (x1, y1)], fill=cc + (255,), width=2 if form != 'dry' else 1)
                d.line([((x + x1) / 2, (y + y1) / 2), (x1, y1)], fill=tuple(min(255, int(v * 1.25 + 18)) for v in cc) + (255,), width=1)
        wrap_draw(im, blades)
        if form == 'alien':  # glowing spore dots
            sp = rng.random((260, 2)) * N
            wrap_draw(im, lambda d, dx, dy: [d.ellipse([x + dx - 1.6, y + dy - 1.6, x + dx + 1.6, y + dy + 1.6], fill=hexc(P['flowers'][0]) + (255,)) for x, y in sp])
    elif form == 'sand':
        # wind-laid sand drifting over the scorch: ripples across it, lit on their upwind faces
        y, x = np.mgrid[0:N, 0:N] / N
        warp = tnoise(4, 21) * 0.08
        rip = np.sin((x * 0.35 + y + warp) * 2 * math.pi * 22)
        sh = np.clip(rip, -1, 1)
        base = np.array(hexc(P['sand']), float)
        rgb = base * (0.92 + 0.12 * sh[..., None]) * (0.92 + 0.16 * tnoise(16, 22)[..., None])
        a = np.full((N, N), 0.95)
        im = Image.fromarray(np.dstack([rgb.clip(0, 255), a * 255]).astype(np.uint8), 'RGBA')
        # a few dry tussocks
        pts = rng.random((140, 2)) * N
        cols = [hexc(c) for c in P['grass']]

        def tus(d, dx, dy):
            for x, y in pts:
                x += dx; y += dy
                if x < -20 or x > N + 20 or y < -20 or y > N + 20:
                    continue
                for q in range(9):
                    a2 = -math.pi / 2 + (q - 4) * 0.28; l = 6 + 4 * ((q * 7) % 3)
                    d.line([(x + 1.5, y + 1), (x + math.cos(a2) * l + 3, y + math.sin(a2) * l + 2)], fill=(40, 20, 8, 70), width=2)
                    d.line([(x, y), (x + math.cos(a2) * l, y + math.sin(a2) * l)], fill=cols[q % len(cols)] + (255,), width=1)
        wrap_draw(im, tus)
    else:  # snow settling: the Polar ground's own blue-white, drifts shaded blue, wind streaks, thinner here and there
        n1 = tnoise(6, 31); n2 = tnoise(24, 32, 2); n3 = tnoise(10, 33, 3)
        sh = (n1 - np.roll(n1, (3, 3), (0, 1))) * 6
        y, x = np.mgrid[0:N, 0:N] / N
        streak = np.sin((y * 1.0 + x * 0.18 + tnoise(4, 34) * 0.15) * 2 * math.pi * 30) * (tnoise(8, 35) - 0.35).clip(0, 1)
        rgb = np.array([220, 231, 243], float) * (0.95 + 0.07 * sh[..., None] + 0.06 * (n2[..., None] - 0.5) + 0.025 * streak[..., None])
        rgb[..., 0] -= 14 * np.clip(-sh, 0, 1); rgb[..., 1] -= 7 * np.clip(-sh, 0, 1)  # (shade blue, not grey)
        a = 0.66 + 0.24 * n3
        im = Image.fromarray(np.dstack([rgb.clip(0, 255), a * 255]).astype(np.uint8), 'RGBA')
        pts = rng.random((120, 2)) * N
        cols = [hexc(c) for c in P['grass']]

        def tus(d, dx, dy):
            for x, y in pts:
                x += dx; y += dy
                if x < -20 or x > N + 20 or y < -20 or y > N + 20:
                    continue
                for q in range(6):
                    a2 = -math.pi / 2 + (q - 2.5) * 0.35; l = 5 + 3 * (q % 2)
                    d.line([(x, y), (x + math.cos(a2) * l, y + math.sin(a2) * l)], fill=cols[q % len(cols)] + (255,), width=1)
        wrap_draw(im, tus)
    return im


def flowers_layer(b, k):
    P = B[b]
    im = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    if not P['flowers']:
        return im
    r = np.random.default_rng(40 + k)
    pts = r.random((70, 2)) * N  # (layer k: 70 more; the stages add them up)
    ci = r.integers(0, len(P['flowers']), len(pts))

    def fl(d, dx, dy):
        for (x, y), c in zip(pts, ci):
            x += dx; y += dy
            if x < -6 or x > N + 6 or y < -6 or y > N + 6:
                continue
            d.ellipse([x - 1.2, y - 0.5, x + 4.2, y + 4.5], fill=(20, 26, 10, 90))
            d.ellipse([x - 2.6, y - 2.6, x + 2.6, y + 2.6], fill=hexc(P['flowers'][c]) + (255,))
            d.ellipse([x - 0.8, y - 0.8, x + 0.8, y + 0.8], fill=(247, 214, 90, 255))
    wrap_draw(im, fl)
    return im


RIM = {'polar': 0.12}  # (how much darker the edge of the new growth is: snow's edge only a little)
FADE = {'polar': 0.1}   # (how soft that edge is, in growth order: snow thins out)


def stage(car, order, fl, st, b):
    """Stage st (1..6) of biome b as the game makes it (healStage in js/warfx.js): float RGBA."""
    thr = 0.04 + 0.84 * (st / 6) ** 0.85
    m = np.clip((thr - order) / FADE.get(b, 0.06), 0, 1)
    o = car.copy(); o[..., 3] *= m
    rim = np.clip(1 - np.abs(thr - order) / 0.05, 0, 1) * (m > 0)
    o[..., :3] *= (1 - RIM.get(b, 0.25) * rim[..., None])
    for k in range(st - 3):
        f = fl[:, k * N:(k + 1) * N].copy(); f[..., 3] *= (m > 0.9)
        fa, oa = f[..., 3:4], o[..., 3:4]
        na = fa + oa * (1 - fa)
        o[..., :3] = np.where(na > 0, (f[..., :3] * fa + o[..., :3] * oa * (1 - fa)) / np.maximum(na, 1e-6), 0)  # (over)
        o[..., 3:4] = na
    return o


biomes = args[1:] or list(B)
os.makedirs(f'{art}/scars', exist_ok=True)
# the growth order: patches first (low noise), creeping outward; a fine noise breaks the edges
order = 0.75 * tnoise(5, 57, 3) + 0.25 * tnoise(40, 52, 2)
order = (order - order.min()) / (order.max() - order.min())
Image.fromarray((order * 255).astype(np.uint8), 'L').save(f'{art}/scars/heal-order.webp', quality=92, method=6)
order = np.asarray(Image.open(f'{art}/scars/heal-order.webp').convert('L')).astype(np.float32) / 255  # (as the game reads it)
for b in biomes:
    rng = np.random.default_rng(5 + sum(map(ord, b)))  # (each biome its own, whichever are made)
    car = carpet(b)
    os.makedirs(f'{art}/biomes/{b}', exist_ok=True)
    car.save(f'{art}/biomes/{b}/heal.webp', quality=85, method=6)
    fl = None
    if B[b]['flowers']:
        strip = Image.new('RGBA', (N * 3, N), (0, 0, 0, 0))
        for k in range(3):
            strip.paste(flowers_layer(b, k + 1), (k * N, 0))
        strip.save(f'{art}/biomes/{b}/heal-flowers.webp', quality=90, method=6)
        fl = np.asarray(Image.open(f'{art}/biomes/{b}/heal-flowers.webp').convert('RGBA')).astype(np.float32) / 255
    if stages_dir:
        os.makedirs(stages_dir, exist_ok=True)
        c = np.asarray(Image.open(f'{art}/biomes/{b}/heal.webp').convert('RGBA')).astype(np.float32) / 255
        for st in range(1, 7):
            o = stage(c, order, fl if fl is not None else np.zeros((N, N * 3, 4), np.float32), st, b)
            Image.fromarray((o * 255 + 0.5).clip(0, 255).astype(np.uint8), 'RGBA').save(f'{stages_dir}/heal-{b}-{st}.png')
    print(b)

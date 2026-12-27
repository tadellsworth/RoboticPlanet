"""Finish the land's Stone, Ore and Crystal (b/land_deposits.js): python3 post/land_deposits.py [--night] <dir> <name ...>
   names: boulder-desert-1 ... crystal-hollow-3, each with <name>.beauty.png (the day), for
   Ore and Crystal, <name>.rich.png (only the glints of a rich one), and
   <name>.light.png (only what glows and what its light falls on; the Stone's: the moonlight on it), 1024 px a tile.
   --night: the light alone, the day's pictures left as they are.
   --again <picture ...>: AGAIN, below, done to finished pictures in art/ (their renders are gone): Argos' and the Shoals' Stone and its moonlight were toned
   so once, Dec 26 2026, as were Emberwood's three Ores (VEIN), and are in art/ as they came out. Not a second time. A new render has it done to it here, with the rest.
  <name>.webp        256 px, one tile: the day's picture, brought down in linear light and a touch sharpened
  <name>-glow.webp   256 px: the light alone with its soft halo, RGB its colour and alpha its strength; the game adds it at night
  <name>-rich.webp   256 px: the glints of an Ore or a Crystal, the same way; the game adds them on a rich one
Nothing reaches the tile's edge: the ground of the next tile is painted over it (`faint`, RIM)."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

NIGHT = '--night' in sys.argv
REDO = '--again' in sys.argv
d, *names = [a for a in sys.argv[1:] if not a.startswith('--')]
HALO = {'ore': (.10, .16), 'crystal': (.05, .13), 'boulder': (.10, .22)}   # the near and the wide halo's strength
GAIN = {'ore': .92, 'crystal': 1.0, 'boulder': .9}                         # (as strong as the game adds it at midnight)
LIT = ('alien', 'hollow')                                                  # (whose Stone has growth on it that shines)
# The Stone by day, told apart from far out: (red, green, blue, contrast, lift). It is the warm grey one, Titanium the cool one; on dark ground
# it is paler than as rendered, on pale ground darker, and there is more between its sunny and its shaded faces.
TONE = {'desert': (1.00, 1.01, 1.03, 1.20, .03), 'jungle': (1.03, 1.00, .95, 1.12, .05), 'polar': (1.02, .99, .94, 1.18, -.07), 'autumn': (1.00, 1.01, 1.00, 1.14, .04),
        'savanna': (1.00, 1.02, 1.06, 1.20, .05), 'tropical': (1.04, .99, .92, 1.15, -.04), 'springs': (1.04, .99, .92, 1.10, .01), 'swamp': (1.06, 1.00, .92, 1.12, .10),
        'volcanic': (1.03, 1.00, .95, 1.13, .09), 'lunar': (1.02, 1.00, .96, 1.10, .02), 'alien': (1.04, 1.12, .92, 1.16, .07), 'hollow': (1.05, 1.13, .94, 1.16, .08)}
# And after that, where it wasn't enough: (its own colour kept, red, green, blue, contrast, lift, more light and dark in its detail, and in its broad shapes, the
# lightness from which it is let be: the sand round it). Argos' came out cream, like sandstone: it is a neutral grey, paler than its ground, neither sand nor
# Titanium's cool silver. The Shoals' was one dull grey-brown: its sunny faces are lit now, and its shaded ones dark.
AGAIN = {'lunar': (.07, 1.0, 1.0, 1.0, 1.25, -.09, 0, 0, 9), 'tropical': (1.0, 1.0, 1.0, 1.0, 1.0, -.005, .22, 1.15, .62)}
# Ore's veins and rock where the land itself is orange: (red, green, blue of the veins, how much darker the rock). Emberwood's lay among red and orange trees,
# orange on orange: its veins are a bright amber now, paler than any crown, on blacker rock.
VEIN = {'autumn': (1.10, 1.19, 1.11, .25)}
# How strong the moonlight on the Stone is, by how light its ground lies at night: found as easily as the rest in every biome.
MOON = {'desert': 1.45, 'jungle': 1.6, 'polar': 1.35, 'autumn': 1.6, 'savanna': 1.7, 'tropical': 2.0, 'springs': 1.60, 'swamp': 1.6, 'volcanic': 0.62, 'lunar': 1.8}


def lin(a): return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
def enc(a): return np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 0) ** (1 / 2.4) - .055)


def down(a, n=256):
    k = a.shape[0] // n
    return a[:k * n, :k * n].reshape(n, k, n, k, -1).mean((1, 3))


y, x = np.mgrid[0:256, 0:256]
edge = np.minimum(np.minimum(x + .5, 255.5 - x), np.minimum(y + .5, 255.5 - y))
RIM = np.clip((edge - 1) / 13, 0, 1)
RIM = (RIM * RIM * (3 - 2 * RIM))[..., None]


def step(a, b, v):
    v = np.clip((v - a) / (b - a), 0, 1)
    return v * v * (3 - 2 * v)


def again(c, a, bio):
    if bio not in AGAIN: return c
    own, r, g, b, con, lift, fine, form, keep = AGAIN[bio]
    L = (c * np.array([.30, .59, .11], np.float32)).sum(-1, keepdims=True)
    let = 1 - step(keep, keep + .18, L)
    q = L + (c - L) * own
    if fine or form:
        s = a * (a > .6)
        near = lambda s, r: (nd.gaussian_filter((L * s)[..., 0], r) / np.maximum(nd.gaussian_filter(s[..., 0], r), 1e-3))[..., None]
        q = q + fine * (L - near(s, 9)) + form * (near(s * let, 4) - .47)
    q = np.clip((q * np.array([r, g, b], np.float32) - .45) * con + .45 + lift, .03, 1)
    return c + step(.04, .22, c.mean(-1, keepdims=True)) * let * (q - c)


def vein(c, bio):
    if bio not in VEIN: return c
    *v, dark = VEIN[bio]
    w = np.clip((c[..., :1] - np.maximum(c[..., 2:], .12)) * 1.6, 0, 1)     # (how much of a vein it is: red without blue)
    return np.clip(c * (1 + (np.array(v, np.float32) - 1) * w - dark * (1 - w)), 0, 1)


def again_light(rgb, bio):                                                 # (the moonlight on it, as grey as it is now)
    if bio not in AGAIN: return rgb
    m = rgb.mean(-1, keepdims=True)
    q = m + (rgb - m) * AGAIN[bio][0]
    return q / np.maximum(q.max(-1, keepdims=True), 1e-3)


if REDO:
    for f in [d, *names]:
        p = np.asarray(Image.open(f).convert('RGBA')).astype(np.float32) / 255
        bio, c, a = f.split('/')[-2], p[..., :3], p[..., 3:]
        ore = f.split('/')[-1].startswith('ore-')
        c = (c if ore else again_light(c, bio)) if f.endswith('-glow.webp') else vein(c, bio) if ore else again(c, a, bio)
        Image.fromarray((np.concatenate([c, a], -1) * 255 + .5).astype(np.uint8), 'RGBA').save(f, quality=88 if '-glow' in f else 92, method=6)
        print('toned again', f)
    sys.exit()


# What is faint (a shadow on the ground, the last of the light on it) dies away long before the edge, so no tile shows as a square;
# what is solid or bright is kept to the rim.
def faint(v, a, b, far):
    w = step(1, far, edge)[..., None]
    return w + (1 - w) * step(a, b, v)

for n in names:
    k, bio = n.split('-')[:2]
    if not NIGHT:
        b = np.asarray(Image.open(f'{d}/{n}.beauty.png').convert('RGBA')).astype(np.float32) / 255
        al = b[..., 3:]
        p = down(np.concatenate([lin(b[..., :3]) * al, al], -1))
        a = p[..., 3:]
        c = enc(np.where(a > 1e-4, p[..., :3] / np.maximum(a, 1e-4), 0))
        solid = nd.gaussian_filter(a[..., 0], 1.2)[..., None]
        soft = np.stack([nd.gaussian_filter(c[..., k] * a[..., 0], 1.0) for k in range(3)], -1) / np.maximum(nd.gaussian_filter(a[..., 0], 1.0)[..., None], 1e-3)
        c = np.clip(c + .38 * (c - soft) * np.clip(solid * 2 - 1, 0, 1), 0, 1)
        if k == 'boulder':
            t = TONE[bio]
            w = step(.04, .22, c.mean(-1, keepdims=True))                  # (not its shadow on the ground)
            c = c + w * (np.clip((c * np.array(t[:3], np.float32) - .45) * t[3] + .45 + t[4], .04, 1) - c)
            c = again(c, a, bio)
        if k == 'ore': c = vein(c, bio)
        a = a * faint(a, .55, .85, 34)
        out = (np.concatenate([c, a * RIM], -1) * 255 + .5).astype(np.uint8)
        Image.fromarray(out, 'RGBA').save(f'{d}/{n}.webp', quality=90, method=6)
    if k != 'boulder' and not NIGHT:
        r = enc(np.clip(down(lin(np.asarray(Image.open(f'{d}/{n}.rich.png').convert('RGB')).astype(np.float32) / 255)), 0, 1)) * RIM
        ra = r.max(-1, keepdims=True)
        Image.fromarray((np.concatenate([np.where(ra > .02, r / np.maximum(ra, 1e-3), 1), np.where(ra > .02, ra, 0)], -1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{d}/{n}-rich.webp', quality=80, method=6)
    g = lin(np.asarray(Image.open(f'{d}/{n}.light.png').convert('RGB')).astype(np.float32) / 255)
    g = down(g)
    moon = k == 'boulder' and bio not in LIT
    near, wide = (0, 0) if moon else HALO[k]
    h = np.stack([nd.gaussian_filter(g[..., q], 3) * near + nd.gaussian_filter(g[..., q], 12) * wide for q in range(3)], -1)
    g = (g + h) * (MOON[bio] if moon else GAIN[k])
    g = enc(np.clip(g * faint(g.max(-1, keepdims=True), .02, .14, 52), 0, 1)) * RIM
    ga = g.max(-1, keepdims=True)
    rgb = np.where(ga > 1e-3, g / np.maximum(ga, 1e-3), 0)
    if moon: rgb = again_light(rgb, bio)
    Image.fromarray((np.concatenate([rgb, ga], -1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{d}/{n}-glow.webp', quality=88, method=6)
    print('finished', n, 'glow')

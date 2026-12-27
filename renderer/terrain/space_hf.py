"""Things seen from straight above, worked out as a height map and lit: the space maps' decks, hulls and rocks.

The library under space_deck.py, space_hull.py and space_rock.py (ART_GUIDE.md, "Space: the shared look"). A picture is
a height in pixels, a colour, and where paint, bare metal, grime and frost lie; `lit` gives it Corvane's hard white light
from the upper left with true cast shadows, a little light back from the planet, dirt in the corners and a dull sheen.
Everything wraps (a sheet joins up with itself) when `wrap` is on. Only numpy, scipy and Pillow; fixed seeds.
"""
import numpy as np
from scipy import ndimage as ndi

SUN = np.array([-0.62, -0.58, 0.53])          # toward the light: left, up the screen, out of it
SUN = SUN / np.linalg.norm(SUN)
SUNLIT = np.array([1.0, 0.985, 0.955])        # Corvane's light on metal
SHADE = np.array([0.40, 0.47, 0.60])          # what falls into the shadows: the sky's blue and light thrown back


def rng(seed):
    return np.random.default_rng(seed)


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def noise(h, w, cell, seed, wrap=True):
    """Soft noise, 0..1, about `cell` px across; joins up with itself when wrap."""
    ny, nx = max(1, int(round(h / cell))), max(1, int(round(w / cell)))
    g = rng(seed).random((ny, nx) if wrap else (ny + 3, nx + 3)).astype(np.float32)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    y, x = y * ny / h, x * nx / w
    return ndi.map_coordinates(g, [y, x], order=3, mode='grid-wrap' if wrap else 'nearest', prefilter=False)


def fbm(h, w, cell, seed, octaves=5, gain=0.5, wrap=True):
    out, a, tot = 0, 1.0, 0
    for k in range(octaves):
        if cell < 1.6:
            break
        out = out + a * noise(h, w, cell, seed + 97 * k, wrap)
        tot += a
        a *= gain
        cell /= 2.03 if not wrap else 2
    out = out / tot
    return (out - out.mean()) / (out.std() + 1e-6) * 0.17 + 0.5


def blur(a, s, wrap=True):
    return ndi.gaussian_filter(a, s, mode='wrap' if wrap else 'nearest')


def shadow(H, reach, soft=1.0, wrap=True):
    """How much of the sun reaches each px (0..1) past what stands toward the light, `reach` px away at most."""
    d = SUN[:2] / np.hypot(*SUN[:2])
    slope = SUN[2] / np.hypot(*SUN[:2])
    top = np.full_like(H, -1e9)
    k = 1.0
    while k <= reach:
        dy, dx = d[1] * k, d[0] * k
        s = ndi.shift(H, (-dy, -dx), order=1, mode='grid-wrap' if wrap else 'nearest') - k * slope
        np.maximum(top, s, out=top)
        k *= 1.12 if k > 8 else 1
        k += 1 if k <= 8 else 0
    return 1 - smooth(-0.2 * soft, 0.9 * soft, top - H)


def occlusion(H, scales=(3, 9, 26), wrap=True):
    """Dirt and darkness in the corners: how far each px lies below what's round it."""
    o = 0
    for s in scales:
        o = o + np.clip((blur(H, s, wrap) - H) / (s * 0.9 + 1.5), 0, 1)
    return np.clip(1 - 0.75 * o, 0.12, 1)


def lit(H, rgb, reach=40, relief=1.0, sheen=0.10, rough=None, wrap=True, amb=0.42, sun=1.0, shade=SHADE, sunlit=SUNLIT):
    """The picture (h, w, 3), 0..1: height H (px) and colour rgb (0..1) under the space maps' light."""
    gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * 0.5 if wrap else np.gradient(H, axis=0)
    gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * 0.5 if wrap else np.gradient(H, axis=1)
    n = np.dstack([-gx * relief, -gy * relief, np.ones_like(H)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    d = np.clip(n @ SUN, 0, 1) / SUN[2]               # (flat ground: 1)
    sh = shadow(H, reach, wrap=wrap)
    ao = occlusion(H, wrap=wrap)
    half = SUN + np.array([0, 0, 1.0])
    half /= np.linalg.norm(half)
    r = 26 if rough is None else 8 + 60 * (1 - rough)
    sp = np.clip(n @ half, 0, 1) ** r * sheen
    out = rgb * (sunlit * (sun * d * sh)[..., None] * (1 - amb) + shade * (ao * amb * (0.75 + 0.25 * n[..., 2]))[..., None] * 1.55)
    out = out * (0.45 + 0.55 * ao)[..., None] + (sp * sh * sun)[..., None] * sunlit
    return out


def save(path, rgb, a=None, q=86):
    """rgb (0..1), a (0..1) or None, as WebP through cwebp (it keeps thin bright lines Pillow smears)."""
    import os
    import subprocess
    import tempfile
    from PIL import Image
    im = np.clip(rgb * 255 + (rng(5).random(rgb.shape[:2]) - 0.5)[..., None], 0, 255).astype(np.uint8)
    if a is not None:
        im = np.dstack([im, np.clip(a * 255, 0, 255).astype(np.uint8)])
    t = tempfile.NamedTemporaryFile(suffix='.png', delete=False)
    Image.fromarray(im, 'RGB' if a is None else 'RGBA').save(t.name)
    subprocess.run(['cwebp', '-quiet', '-m', '6', '-q', str(q), '-alpha_q', '90', '-sharp_yuv', t.name, '-o', path], check=True)
    os.unlink(t.name)

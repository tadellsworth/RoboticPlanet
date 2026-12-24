"""The silt a robot stirs up off the floor of the Grey Sound (js/ocean-robots-ui.js): python3 post/ocean/suit_silt.py <out.png>
Four soft puffs side by side, 128 px each: a cloud's edge torn by noise, thick at its heart, in the floor's own grey-green (it is
drawn with the ground, so the deep's light and the robots' headlamps fall on it)."""
import sys, numpy as np
from PIL import Image
def noise(n, cells, rng): # (smooth value noise that wraps)
    g = rng.random((cells, cells)); g = np.pad(g, ((0, 1), (0, 1)), 'wrap'); t = np.linspace(0, cells, n, endpoint=False); i = t.astype(int); f = t - i; f = f * f * (3 - 2 * f)
    a = g[np.ix_(i, i)] * (1 - f[None]) + g[np.ix_(i, i + 1)] * f[None]; b = g[np.ix_(i + 1, i)] * (1 - f[None]) + g[np.ix_(i + 1, i + 1)] * f[None]
    return a * (1 - f[:, None]) + b * f[:, None]
def puff(seed, n=256):
    rng = np.random.default_rng(seed); y, x = (np.mgrid[0:n, 0:n] + .5) / n * 2 - 1
    q = sum(noise(n, c, rng) * w for c, w in ((3, .45), (6, .28), (12, .16), (24, .11)))
    wx, wy = x + (noise(n, 4, rng) - .5) * .5, y + (noise(n, 4, rng) - .5) * .5; r = np.hypot(wx, wy)
    a = np.clip(1 - r / .86, 0, 1) ** .8 * np.clip((q - .28 - r * .2) * 3.2, 0, 1); a *= np.clip((1 - np.hypot(x, y)) * 5, 0, 1)
    lit = np.clip(.86 + (np.roll(q, 6, 0) - q) * 2.4 + (np.roll(q, 6, 1) - q) * 1.6, .6, 1.12)[..., None] # (its lumps catch the light from the upper left)
    return np.concatenate([np.clip(np.array([136, 170, 166]) * lit, 0, 255), (a * 215)[..., None]], 2).astype('uint8')
Image.fromarray(np.concatenate([puff(s) for s in (3, 8, 21, 34)], 1), 'RGBA').resize((512, 128), Image.LANCZOS).save(sys.argv[1])

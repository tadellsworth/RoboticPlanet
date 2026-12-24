"""A Torch's flame under water (js/ocean-robots-ui.js, suitJet): python3 post/ocean/sea_jet.py <out.png>
Eight frames, one under another, 256 by 80 px each, the nozzle at the left edge: a cutting torch's jet, white-hot and blue where it
leaves the nozzle, beaded, amber and torn where the sea puts it out, in a sleeve of steam and froth that boils off it. The same
folded noise as a blast's (sea_burst.py), running along it from frame to frame."""
import sys, numpy as np
from PIL import Image
W, H, F, Q = 256, 80, 8, 3; rng = np.random.default_rng(23)
def ss(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
SH = [rng.random((64, 64)) for _ in range(9)]
def val(X, Y, s):
    i, j = np.floor(X).astype(int), np.floor(Y).astype(int); u, v = X - i, Y - j; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); G = SH[s]; g = lambda a, b: G[b % 64, a % 64]
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v
def fbm(X, Y, s, o=5): return sum(val(X * 2 ** k + 7.3 * k, Y * 2 ** k - 3.1 * k, (s + k) % 9) * .5 ** k for k in range(o)) / sum(.5 ** k for k in range(o))
u = np.broadcast_to((np.arange(W * Q) + .5) / (W * Q), (H * Q, W * Q)); v = np.broadcast_to(((np.arange(H * Q) + .5) / (H * Q) * 2 - 1)[:, None], (H * Q, W * Q))
def frame(n):
    t = n * .55; X, Y = u * 6 - t, v * 1.9
    wob = (fbm(u * 3 - t * .6, 3 + 0 * v, 1, 3) - .5) * .34 * u; V = v - wob
    n1, n2 = fbm(X, Y + 9, 2), fbm(X * 1.7 + 5, Y * 1.7, 5)
    # the froth round it: thin at the nozzle, billowing out and hanging back
    w2 = .10 + .62 * ss(0, .75, u) ** .8; b = n1 * .9 + n2 * .5 - .55; fr = ss(0, .55, b + .62 * (1 - np.abs(V) / w2) - .30) * ss(.02, .22, u) * (1 - ss(.84, 1, u + .1 * (n2 - .5))) * .62
    lit = np.clip(.42 + 1.5 * (n2 - .5) - .35 * V, 0, 1)[..., None]; c = np.array([58, 128, 146.]) * (1 - lit) + np.array([226, 248, 248.]) * lit
    # the flame: thin at the nozzle, fullest a third of the way, torn to a point
    w = (.10 + .17 * np.sin(np.pi * np.clip(u * 1.15 + .02, 0, 1)) ** .8) * (1 + .55 * (n1 - .5) * u * 2); end = 1 - ss(.62, .97, u + .55 * (n1 - .5) * u + .12 * np.abs(V) / w)
    I = np.exp(-(V / w) ** 2 * 1.9) * end; bead = .85 + .15 * np.cos(u * 44 - n * .3) * (1 - ss(.1, .5, u)); core = np.exp(-(V / (w * .42)) ** 2) * (1 - ss(.36, .80, u + .3 * (n2 - .5))) * bead
    hue = ss(.28, .66, u + .35 * (n1 - .5))[..., None]; f = np.array([70, 176, 255.]) * (1 - hue) + np.array([255, 138, 44.]) * hue; f = f + (np.array([255, 252, 240.]) - f) * np.clip(core * 1.25, 0, 1)[..., None]
    a1 = np.clip(I * 1.25, 0, 1); rgb = c * fr[..., None]; A = fr; rgb = rgb * (1 - a1[..., None]) + f * a1[..., None]; A = A * (1 - a1) + a1
    im = np.concatenate([rgb, A[..., None] * 255], 2).reshape(H, Q, W, Q, 4).mean((1, 3)); im[..., :3] /= np.maximum(im[..., 3:] / 255, 1e-3)
    return Image.fromarray(im.clip(0, 255).astype('uint8'), 'RGBA')
o = Image.new('RGBA', (W, H * F))
for n in range(F): o.paste(frame(n), (0, n * H))
o.save(sys.argv[1])

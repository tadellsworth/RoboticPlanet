"""A blast under water (js/ocean-robots-ui.js, suitBlast): python3 post/ocean/sea_burst.py <out.png>
Sixteen frames, four across, 160 px each: the gas a charge lets go in the sea. A hot heart that is gone at once, a ball of gas and
torn water swelling fast round it, clear enough to see the sea bed through; then the sea shuts it again, it opens from the middle
and is drawn out into wisps of froth and a scatter of bubbles that rise. (The game adds the flash and the light on the silt.)
It's a sheet of folded noise carried outward with the gas and worn thinner from frame to frame, lit from the upper left."""
import sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as soft
N, F = 480, 16; rng = np.random.default_rng(11)
def ss(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
y, x = (np.mgrid[0:N, 0:N] + .5) / N * 2 - 1
SH = [rng.random((64, 64)) for _ in range(9)]
def val(X, Y, s): # (smooth noise at X, Y, a sheet of it that repeats every 64)
    i, j = np.floor(X).astype(int), np.floor(Y).astype(int); u, v = X - i, Y - j; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); G = SH[s]; g = lambda a, b: G[b % 64, a % 64]
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v
def fbm(X, Y, s, o=5): return sum(val(X * 2 ** k + 7.3 * k, Y * 2 ** k - 3.1 * k, (s + k) % 9) * .5 ** k for k in range(o)) / sum(.5 ** k for k in range(o))
bub = [] # (the bubbles it leaves, in bunches: which way, how far out, how big, when)
for q in range(13):
    t0, q0, late = rng.uniform(0, 6.283), rng.uniform(.25, 1.0), rng.uniform(.15, .6)
    for k in range(rng.integers(3, 9)): bub.append((t0 + rng.normal(0, .13) / q0, q0 + rng.normal(0, .07), .004 + .013 * rng.random() ** 2.2, late + rng.uniform(-.05, .1)))
def frame(n):
    g = n / (F - 1); size = .16 + .60 * (1 - (1 - min(1, g * 1.45)) ** 2.4) + .08 * g
    px, py = x, y + .10 * g # (it lifts as it goes)
    r = np.hypot(px, py) / size; th = np.arctan2(py, px)
    # the stuff of it goes outward with it: folded noise (turned, so no straight edge of its own lies level)
    U, V = (px * .79 + py * .61) / size, (py * .79 - px * .61) / size; wx, wy = fbm(U * 2.2 + 3, V * 2.2, 0, 4) - .5, fbm(U * 2.2, V * 2.2 + 9, 1, 4) - .5
    n1 = fbm(U * 2.4 + 3.2 * wx + 20, V * 2.4 + 3.2 * wy + 20, 2, 6)
    puff = sum(np.minimum(1, 2.6 * np.abs(2 * val((U + .5 * wx) * 2.3 * 2 ** k + 40 + 5 * k, (V + .5 * wy) * 2.3 * 2 ** k + 11, (4 + k) % 9) - 1)) ** .6 * .55 ** k for k in range(4)) / 2.0 # (round billows with creases between them)
    ray = val(th * 7 + 30 + wx * 3, r * 1.3 + 8, 5) * .6 + val(th * 15 + 9 + wy * 3, r * 2 + 3, 6) * .4
    edge = 1 - ss(.62 + .42 * ray, 1.02 + .30 * ray, r)                       # torn at its rim into fingers
    hollow = ss(.18, .72, g) * (1 - ss(.15, .95, r + .35 * (n1 - .5)))          # it opens from the middle
    worn = .16 + .50 * ss(.10, 1.0, g)                                        # and is worn thin
    d = (.50 * n1 + .52 * puff) * edge - .75 * hollow; a = ss(worn - .12, worn + .46, d) * (.80 - .30 * g) * (1 - ss(.62, 1.0, g))
    h = soft(d, 3.2) * .30 * size + .5 * size * np.sqrt(np.clip(1.1 - r * r, 0, 1)); gy, gx = np.gradient(h, 2 / N); lit = np.clip(.46 + (gx * .55 + gy * .8) * .34 + .42 * (soft(d, 1.2) - .42), 0, 1)[..., None]
    dark, mid, hi = np.array([30, 84, 100.]), np.array([116, 186, 196.]), np.array([236, 251, 250.])
    c = np.where(lit < .5, dark + (mid - dark) * lit * 2, mid + (hi - mid) * (lit * 2 - 1))
    hot = ((1 - ss(.10, .46, g)) * (1 - ss(.10, 1.05 - .6 * g, r + .7 * (n1 - .5) + .3 * (.5 - puff))))[..., None]  # the heart of it, white to amber to dull red
    fire = np.array([255, 226, 160.]) * (1 - ss(0, .24, g)) + np.array([246, 128, 48.]) * ss(0, .24, g)
    c = c * (1 - hot) + fire * hot; a = np.maximum(a, hot[..., 0] * .95)
    rgb = c * a[..., None]; A = a
    for t0, q, br, late in bub: # (the bubbles it leaves, going up)
        k = ss(late * .7, late * .7 + .15, g) * (1 - ss(.80, 1.02, g)); s = br * (1 + .5 * g)
        if k <= 0: continue
        X, Y = np.cos(t0) * q * size * (.75 + .45 * g), np.sin(t0) * q * size * (.75 + .45 * g) - .22 * g * g; i0, i1, j0, j1 = [int(np.clip((v + 1) / 2 * N, 0, N)) for v in (X - 2 * s, X + 2 * s, Y - 2 * s, Y + 2 * s)]
        if i1 <= i0 or j1 <= j0: continue
        xx, yy = x[j0:j1, i0:i1] - X, y[j0:j1, i0:i1] - Y; dd = np.hypot(xx, yy)
        e = np.clip(.8 * np.exp(-((dd - s) / .0055) ** 2) + .18 * (dd < s) + np.exp(-(np.hypot(xx + s * .35, yy + s * .4) / (s * .34)) ** 2), 0, 1) * k * .72
        rgb[j0:j1, i0:i1] = rgb[j0:j1, i0:i1] * (1 - e[..., None]) + np.array([214, 246, 248]) * e[..., None]; A[j0:j1, i0:i1] = A[j0:j1, i0:i1] * (1 - e) + e
    rim = np.clip((1 - np.maximum(np.abs(x), np.abs(y))) * 14, 0, 1); c = rgb / np.maximum(A, 1e-3)[..., None]
    im = np.concatenate([rgb * rim[..., None], (A * rim)[..., None] * 255], 2).reshape(160, 3, 160, 3, 4).mean((1, 3)); im[..., :3] /= np.maximum(im[..., 3:] / 255, 1e-3)
    return Image.fromarray(im.clip(0, 255).astype('uint8'), 'RGBA')
o = Image.new('RGBA', (640, 640))
for n in range(F): o.paste(frame(n), (n % 4 * 160, n // 4 * 160))
o.save(sys.argv[1])

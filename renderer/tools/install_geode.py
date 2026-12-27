"""The Geode's pictures into the game: python3 tools/install_geode.py <renders> <../art/geode>   (js/geode-ui.js draws them)
  floor, druse, rock          the ground, 1024 px seamless over 8 x 8 tiles
  ridge-1..6, bits-1..4       a heap of points of a wall (5 x 6 tiles), small points (2 x 2), each with its shadow
  facet-0..7, burst-1..3, left-1..3   a crystal of the wall that never turns, a heap that blows up, what is left of one (4 x 4), with their shadows
  turn-0..7, heart-0..8       the crystals that turn (5 x 5; 8 x 8 tiles), no shadow; -shade: the shadow alone; grow-0: a broken one
  <any>-light                 what it gives off with a beam in it, on black: added to the picture
  swing, hswing, hrise, grow  sheets of those in between: 5 degrees at a time, the Heart 7.5, rising (three for each way), and growing back (three for each way); -shade, -light: the same
  shard                       twelve splinters, six by two (the lower row a heap's)
and geode-art.js: the list of them, and how the sheets are cut: { n, cols, box: [left, top, right, bottom] in tiles of the whole picture }."""
import json, os, sys
import numpy as np
from PIL import Image, ImageFilter
D, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True); names = {}
def rgb(n): return np.asarray(Image.open(f'{D}/{n}.png').convert('RGB')).astype('float32')
def grey(n): return np.asarray(Image.open(f'{D}/{n}.png').convert('L')).astype('float32') / 255
def blur(a, r): return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype('float32') / 255
def fit(pm, w):
    if pm.shape[1] == w: return pm
    h = round(w * pm.shape[0] / pm.shape[1]); return np.stack([np.asarray(Image.fromarray(pm[..., i].astype('float32')).resize((w, h), Image.LANCZOS)) for i in range(pm.shape[2])], 2)
def save(name, im, q, **o): im.save(f'{OUT}/{name}.webp', quality=q, method=6, **o); names.setdefault(name, 1)
def put(name, pm, q=82): # premultiplied: 0..255 and its alpha 0..1
    a = pm[..., 3:].clip(0, 1); c = np.where(a > 1 / 255, pm[..., :3] / np.maximum(a, 1 / 255), 0).clip(0, 255)
    save(name, Image.fromarray((np.dstack([c, a * 255]) + .5).astype('uint8'), 'RGBA'), q, alpha_quality=88)
def glow(name, l, q=76): save(name, Image.fromarray(l.clip(0, 255).astype('uint8')), q)
def dark(name, s): save(name, Image.fromarray(np.dstack([np.zeros(s.shape + (3,), 'uint8'), (s.clip(0, 1) * 255).astype('uint8')]), 'RGBA'), 40, alpha_quality=80)
def parts(n):
    """A render as (premultiplied picture, its alpha, its shadow (soft, none beyond the picture's edge), its light)."""
    c, m, s, l = rgb(n + '.col'), grey(n + '.mask'), grey(n + '.shade'), rgb(n + '.light'); H, W = m.shape; yy, xx = np.mgrid[0:H, 0:W]; fe = np.clip(np.minimum.reduce([xx, yy, W - 1 - xx, H - 1 - yy]) / W / .08, 0, 1)
    k, o = 3.2 * W / 640, 1 - m; s = np.clip(blur(s * o, k) / np.maximum(blur(o, k), .02), 0, 1); s = np.where(m > .98, 0, s) * fe * fe * (3 - 2 * fe) * .8
    return c * m[..., None], m, s, l * m[..., None]
half = lambda a: max(2, a.shape[1] // 2)
for n in [f'ridge-{k}' for k in range(1, 7)] + [f'bits-{k}' for k in range(1, 5)] + [f'facet-{k}' for k in range(8)] + [f'burst-{k}' for k in (1, 2, 3)] + [f'left-{k}' for k in (1, 2, 3)]:
    c, m, s, l = parts(n); put(n, np.dstack([c, 1 - (1 - m) * (1 - s)]).astype('float32'), 80)
    if n[:4] != 'left': glow(n + '-light', fit(l, half(l)))
for src, n in [(f'turn-{k}', f'turn-{k}') for k in range(8)] + [(f'heart-{k}', f'heart-{k}') for k in range(9)] + [('grow-0-0', 'grow-0')]:
    c, m, s, l = parts(src); put(n, np.dstack([c, m]).astype('float32')); dark(n + '-shade', fit(s[..., None], s.shape[1] // 4)[..., 0])
    if n != 'grow-0': glow(n + '-light', fit(l, half(l)))
def sheet(name, files, cols, tiles):
    P = [parts(f) for f in files]; W = P[0][1].shape[1]; u = W / tiles; seen = np.max([np.maximum(p[1], (p[2] > .03) * 1.) for p in P], 0); ys, xs = np.where(seen > .02); t = max(4, round(u / 4)) # (cut to whole quarter tiles)
    x0, y0, x1, y1 = xs.min() // t * t, ys.min() // t * t, min(W, -(-(xs.max() + 1) // t) * t), min(W, -(-(ys.max() + 1) // t) * t); w, h = x1 - x0, y1 - y0; rows = -(-len(P) // cols); A, S, L = np.zeros((rows * h, cols * w, 4), 'float32'), np.zeros((rows * h, cols * w), 'float32'), np.zeros((rows * h, cols * w, 3), 'float32')
    for k, (c, m, s, l) in enumerate(P): r = np.s_[k // cols * h:k // cols * h + h, k % cols * w:k % cols * w + w]; cut = np.s_[y0:y1, x0:x1]; A[r] = np.dstack([c, m])[cut]; S[r] = s[cut]; L[r] = l[cut]
    put(name, A, 78); dark(name + '-shade', fit(S[..., None], S.shape[1] // 4)[..., 0]); glow(name + '-light', fit(L, half(L)), 70); names[name] = {'n': len(P), 'cols': cols, 'box': [round(float(v / u), 4) for v in (x0, y0, x1, y1)]}
sheet('swing', [f'swing-{k}' for k in range(72)], 9, 5)
sheet('hswing', [f'hswing-{k}' for k in range(48)], 8, 8)
sheet('hrise', [f'hrise-{n}-{u}' for n in range(8) for u in (25, 50, 75)], 6, 8)
sheet('grow', [f'grow-{n}-{g}' for n in range(8) for g in (25, 50, 75)], 6, 5)
A = np.zeros((2 * 154, 6 * 154, 4), 'float32')
for r, h in enumerate(('', 'hot-')):
    for k in range(6): c, m, s, l = parts(f'shard-{h}{k + 1}'); A[r * 154:r * 154 + 154, k * 154:k * 154 + 154] = np.dstack([c, m])[:154, :154]
put('shard', A)
for n in ('floor', 'druse', 'rock'): save(n, Image.open(f'{D}/{n}.png').convert('RGB'), 78)
for n in ('life-moth', 'life-walk', 'life-eat'): # (its animals: install_geode_life.py)
    if os.path.exists(f'{OUT}/{n}.webp'): names[n] = names[n + '-shade'] = 1
open(f'{OUT}/geode-art.js', 'w').write("'use strict';\n/* The Geode's pictures (renderer/tools/install_geode.py writes this list; js/geode-ui.js reads it). */\nwindow.GEODE_ART = " + json.dumps({n: names[n] for n in sorted(names)}) + ';\n')
print({n: os.path.getsize(f'{OUT}/{n}.webp') // 1024 for n in names}, sum(os.path.getsize(f'{OUT}/{n}.webp') for n in names) // 1024, 'KB')

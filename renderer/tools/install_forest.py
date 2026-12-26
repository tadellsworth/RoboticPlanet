"""The Giant Forest's pictures into the game: python3 tools/install_forest.py <renders> <../art/forest>   (js/forest-ui.js draws them)
  crown-1..5     the treetop from straight above, 10.4 x 10.4 tiles, the crown itself 9 across
  bare-1..2      the same of a burnt tree
  fall           eight layers of crown-1 from the lowest boughs to the top, four by two: the crown of a tree as it falls
  base, stump    6 x 7 tiles: the foot of a standing tree, fading out as it goes up, and what is left of one that fell
  log            14 x 7 tiles: a fallen one, its foot at the left. With its shadow, as base and stump
  base-burnt, stump-burnt, log-burnt   the same, burnt: black, and the log with no leaves
  cap-1..3, cap-1..3-light, fern-1..2  2.6 x 2.6 tiles: mushrooms among ferns, what they give off when lit, and ferns alone
and forest-art.js, the list of them."""
import json, os, sys
import numpy as np
from PIL import Image, ImageFilter
D, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True); names = []
def rgb(n): return np.asarray(Image.open(f'{D}/{n}.png').convert('RGB')).astype('float32')
def grey(n): return np.asarray(Image.open(f'{D}/{n}.png').convert('L')).astype('float32')[..., None] / 255
def alpha(n): return np.asarray(Image.open(f'{D}/{n}.png').convert('RGBA')).astype('float32')[..., 3:] / 255
def fit(pm, w): # a premultiplied picture (0..255 and its alpha 0..1), w wide
    h = round(w * pm.shape[0] / pm.shape[1]); return np.stack([np.asarray(Image.fromarray(pm[..., i]).resize((w, h), Image.LANCZOS)) for i in range(4)], 2)
def put(name, pm, q=84):
    a = pm[..., 3:].clip(0, 1); c = np.where(a > 1 / 255, pm[..., :3] / np.maximum(a, 1 / 255), 0).clip(0, 255)
    Image.fromarray((np.dstack([c, a * 255]) + .5).astype('uint8'), 'RGBA').save(f'{OUT}/{name}.webp', quality=q, method=6, alpha_quality=90); names.append(name)
def over(c, m, s, k): # c (premultiplied) over its shadow s, which is k dark
    return np.dstack([c, 1 - (1 - m) * (1 - s * k)])
def burnt(c): # charred: hardly any colour, dark, the furrows black
    g = (c * [0.3, 0.59, 0.11]).sum(2, keepdims=True) / 255; v = np.clip((g - 0.10) * 1.1, 0, 1) ** 1.15 * 0.46 + 0.02; return (v * np.array([1.06, 0.99, 0.95]) * 255).astype('float32')
def shade(name, k=.8): # what is under a crown is seen by the light that comes through it: its own soft shadow is part of the picture
    return grey(name + '.shade') * k
for n in range(1, 6): a = alpha(f'crown-b{n}.mask'); put(f'crown-{n}', fit(np.dstack([rgb(f'crown-b{n}.col') * a, a]), 1000), 82)
for n in (1, 2): a = alpha(f'bare-b{n}.mask'); put(f'bare-{n}', fit(np.dstack([rgb(f'bare-b{n}.col') * a, a]), 800))
S, F = 500, np.zeros((1000, 2000, 4), 'float32')
for k in range(8): a = alpha(f'lay{k}.mask'); F[k // 4 * S:k // 4 * S + S, k % 4 * S:k % 4 * S + S] = fit(np.dstack([rgb(f'lay{k}.col') * a, a]), S)
put('fall', F)
for n in ('base', 'stump'):
    c, m, s = rgb(f'{n}-b.col'), grey(f'{n}-b.mask'), grey(f'{n}-b.shade'); h, w = m.shape[:2]; yy, xx = np.mgrid[0:h, 0:w]; e = np.minimum.reduce([xx, yy, w - 1 - xx, h - 1 - yy])[..., None] / w
    m = m * np.clip(e / .02, 0, 1); s = s * np.clip(e / .12, 0, 1) ** 1.5 # (nothing ends at the picture's edge)
    put(n, fit(over(c * m, m, s, .8), 528)); put(n + '-burnt', fit(over(burnt(c) * m, m, s, .8), 528))
c, m, s = rgb('log-b.col'), grey('log-b.mask'), grey('log-b.shade'); put('log-burnt', fit(over(burnt(c) * m, m, s, .8), 1232))
f, im = rgb('leaves-b.col'), Image.open(f'{D}/leaves-b.mask.png').convert('RGBA').getchannel('A'); A, u = np.asarray(im).astype('float32')[..., None] / 255, im.width / 14
b = np.asarray(im.filter(ImageFilter.GaussianBlur(u * .14))).astype('float32') / 255; dx, dy = int(u * .28), int(u * .36); fs = np.zeros_like(b); fs[dy:, dx:] = b[:-dy, :-dx]; fs = fs[..., None] # (the leaves' shadow)
put('log', fit(over(c * m * (1 - fs * .55 * (1 - A)) * (1 - A) + f * A, 1 - (1 - m) * (1 - A), 1 - (1 - s * .8) * (1 - fs * .72), 1), 1232))
for n in ('cap1', 'cap2', 'cap3', 'fern1', 'fern2'):
    c, m, s = rgb(n + '.col'), grey(n + '.mask'), grey(n + '.shade'); h, w = m.shape[:2]; yy, xx = np.mgrid[0:h, 0:w]; e = np.clip(np.minimum.reduce([xx, yy, w - 1 - xx, h - 1 - yy]) / w / .13, 0, 1)[..., None]; e = e * e * (3 - 2 * e)
    N = n[:-1] + '-' + n[-1]; put(N, fit(over(c * m, m, s * e, .75).astype('float32'), 312))
    if n[0] == 'c': Image.open(f'{D}/{n}.light.png').convert('RGB').resize((312, 312), Image.LANCZOS).save(f'{OUT}/{N}-light.webp', quality=80, method=6); names.append(N + '-light')
open(f'{OUT}/forest-art.js', 'w').write("'use strict';\n/* The Giant Forest's pictures (renderer/tools/install_forest.py writes this list; js/forest-ui.js reads it). */\nwindow.FOREST_ART = " + json.dumps({n: 1 for n in sorted(names)}) + ';\n')
print({n: os.path.getsize(f'{OUT}/{n}.webp') // 1024 for n in names})

"""Under the Ice's own animals (b/sea_seal.js and b/sea_jelly.js, look A of each: the owner's picks) into the game:
python3 tools/install_ice_life.py <renders> <../art/sea>     (js/ocean-ice-life-ui.js draws them)
Each one's sixteen pictures of a stroke, seen from straight above and heading right, go in one picture, four by four:
  life-seal   320 x 160 each, and in sea-art.js life-seal-back: how far to the side its back is, as install_life.py measures it
  life-jelly  288 x 192 each, see-through as it is; and life-jelly-light, only what it gives off, added on top
Prints how much of its picture the seal fills, from tail to nose (LIFE.seal.from and .to)."""
import sys, os, numpy as np
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H, os.path.join(os.path.dirname(H), 'post', 'ocean')]
from sea_list import add
D, OUT = sys.argv[1], sys.argv[2]; F = {}
def read(n, mode): return np.asarray(Image.open(f'{D}/{n}.png').convert(mode)).astype('float32') / 255
def small(im, w, h): return np.stack([np.asarray(Image.fromarray(im[..., i]).resize((w, h), Image.LANCZOS)) for i in range(im.shape[2])], 2).clip(0, 1) # (premultiplied)
def sheet(name, cells, q=86):
    h, w = cells[0].shape[:2]; o = np.zeros((h * 4, w * 4, 4), 'float32')
    for k, c in enumerate(cells): o[k // 4 * h:k // 4 * h + h, k % 4 * w:k % 4 * w + w] = c
    rgb = np.where(o[..., 3:] > 1 / 255, o[..., :3] / np.maximum(o[..., 3:], 1 / 255), 0).clip(0, 1)
    Image.fromarray((np.dstack([rgb, o[..., 3]]) * 255 + .5).astype('uint8'), 'RGBA').save(f'{OUT}/{name}.webp', quality=q, method=6, alpha_quality=92); F[name] = [w, h]
S = []
for k in range(16):
    c, m = read(f'seal{k:02d}.col', 'RGB'), read(f'seal{k:02d}.mask', 'L')[..., None]; S.append(small(np.dstack([c * m, m]), 320, 160))
sheet('life-seal', S)
a = np.max([c[..., 3].max(0) for c in S], 0); on = np.where(a > .4)[0]; x0, x1 = on[0] / 320, (on[-1] + 1) / 320
n, yy, A = 24, np.arange(160)[:, None] - 79.5, []
for c in S: # the middle of its body, column by column, over the stroke (its fore flippers go out to both sides alike)
    al = c[..., 3] ** 2; m = al.sum(0); mid = np.where(m > .2, (al * yy).sum(0) / np.maximum(m, .2), np.nan); X = np.arange(320); ok = ~np.isnan(mid); mid = np.interp(X, X[ok], mid[ok])
    A.append([np.mean(mid[max(0, int(round((x1 - v * (x1 - x0)) * 320)) - 3):][:7]) / ((x1 - x0) * 320) for v in np.linspace(0, 1, n)])
A = np.array(A); p = np.arange(16) / 16 * 2 * np.pi; u = np.linspace(0, 1, n); even = lambda v: [round(float(x), 4) for x in np.polyval(np.polyfit(u, v, 5), u)]
F['life-seal-back'] = [even((A * np.sin(p)[:, None]).mean(0) * 2), even((A * np.cos(p)[:, None]).mean(0) * 2)]
J, L = [], []
for k in range(16):
    c, m, g = read(f'jelly{k:02d}.col', 'RGB'), read(f'jelly{k:02d}.mask', 'L'), read(f'jelly{k:02d}.light', 'RGB')
    J.append(small(np.dstack([c, np.maximum(m, c.max(2))]), 288, 192)); L.append(small(np.dstack([g, g.max(2)]), 288, 192))
sheet('life-jelly', J); sheet('life-jelly-light', L, 80)
add(OUT, F); print({k: os.path.getsize(f'{OUT}/{k}.webp') // 1024 for k in F if not k.endswith('-back')}, 'seal from', round(x0, 3), 'to', round(x1, 3))

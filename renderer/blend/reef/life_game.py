"""The Sunlit Reef's animals into the game (art/sea/life-*): python life_game.py <frames: out/g-<name>-<n>.png> <art/sea>
Small fish and the clam and crab: sixteen pictures of a stroke, four by four. The slow ones (turtle, manta, dolphin, octopus, jelly): thirty-two, eight by four.
The shark and the whale shark: sixteen, and the curve of their backs, by which the game bends them between two pictures."""
import sys, os, numpy as np
from PIL import Image
sys.path.insert(0, os.environ.get('SEA_TOOLS', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../tools'))); import sea_list
D, OUT = sys.argv[1:3]; L = {}
SMALL = dict(clown=96, bluetang=96, yellowtang=96, parrot=96, angel=96, anthias=80, crab=112, clam=112); SLOW = dict(turtle=(192, 192), manta=(320, 288), dolphin=(256, 144), octopus=(192, 192), jelly2=(144, 144)); BIG = dict(reefshark=(288, 160), whale=(512, 288))
G = dict(reefshark=1.06, whale=1.1, manta=1.35, dolphin=1.06, bluetang=1.12, octopus=1.05)  # (a little brighter than the renders)
def pic(n, k, w, h):
    im = np.asarray(Image.open(f'{D}/g-{dict(jelly2="jelly", reefshark="shark").get(n, n)}-{k:g}.png').convert('RGBA')).astype('float32') / 255; a = im[..., 3:]; p = np.concatenate([np.clip(im[..., :3] * G.get(n, 1.04), 0, 1) * a, a], -1)
    r = max(p.shape[1] / w, p.shape[0] / h); W, H = round(p.shape[1] / r), round(p.shape[0] / r); q = np.stack([np.asarray(Image.fromarray(p[..., i]).resize((W, H), Image.LANCZOS)) for i in range(4)], -1).clip(0, 1); o = np.zeros((h, w, 4), 'float32'); y, x = (h - H) // 2, (w - W) // 2; o[y:y + H, x:x + W] = q; return o
def sheet(n, cells, cols):
    h, w = cells[0].shape[:2]; o = np.zeros((h * (len(cells) // cols), w * cols, 4), 'float32')
    for k, c in enumerate(cells): o[k // cols * h:k // cols * h + h, k % cols * w:k % cols * w + w] = c
    rgb = np.where(o[..., 3:] > 1 / 255, o[..., :3] / np.maximum(o[..., 3:], 1 / 255), 0).clip(0, 1); Image.fromarray((np.dstack([rgb, o[..., 3]]) * 255 + .5).astype('uint8'), 'RGBA').save(f'{OUT}/life-{n}.webp', quality=84, method=6, alpha_quality=90); L['life-' + n] = [w, h]
def back(n, cells, x0, x1):  # as renderer/tools/install_life.py: the middle of the body, column by column, over the stroke
    h, w = cells[0].shape[:2]; long = (x1 - x0) * w; m_ = 24; yy = np.arange(h)[:, None] - (h - 1) / 2; A = []
    for c in cells:
        a = c[..., 3] ** 2; m = a.sum(0); mid = np.where(m > .2, (a * yy).sum(0) / np.maximum(m, .2), np.nan); X = np.arange(w); ok = ~np.isnan(mid); mid = np.interp(X, X[ok], mid[ok]); A.append([np.mean(mid[max(0, int(round((x1 - v * (x1 - x0)) * w)) - 3):][:7]) / long for v in np.linspace(0, 1, m_)])
    A = np.array(A); p = np.arange(16) / 16 * 2 * np.pi; s, c = (A * np.sin(p)[:, None]).mean(0) * 2, (A * np.cos(p)[:, None]).mean(0) * 2; u = np.linspace(0, 1, m_); even = lambda v: [round(float(x), 4) for x in np.polyval(np.polyfit(u, v, 5), u)]; L[f'life-{n}-back'] = [even(s), even(c)]
for n, s in SMALL.items(): sheet(n, [pic(n, k, s, s) for k in range(16)], 4)
for n, (w, h) in SLOW.items(): sheet(n, [pic(n, k / 2, w, h) for k in range(32)], 8)
for n, (w, h) in BIG.items():
    C = [pic(n, k, w, h) for k in range(16)]; sheet(n, C, 4); a = np.max([c[..., 3] for c in C], 0).max(0); xs = np.where(a > .3)[0]; x0, x1 = xs[0] / w, (xs[-1] + 1) / w; back(n, C, x0, x1); print(n, round(x0, 3), round(x1, 3))
sea_list.add(OUT, L); print({k: os.path.getsize(f'{OUT}/{k}.webp') // 1024 for k in L if not k.endswith('-back')})

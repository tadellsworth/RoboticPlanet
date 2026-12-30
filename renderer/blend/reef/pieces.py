"""The Sunlit Reef's pieces for the game (art/sea/reef-*, kelp-g*): python pieces.py plan -> the scenes; after reef.py on each: python pieces.py cut <art/sea>.
Heaps of coral on their rock, single corals, broken coral, seagrass; and the sand, the light through the waves and the foam, which join up with themselves."""
import json, sys, os, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
import water as w
CELL = 4.8; PPT = 104
R = np.random.default_rng(12)
HEAPS = [(0, 0, 1.2), (.35, .1, 1.1), (-.3, .25, 1.1), (.1, -.3, 1.15), (.3, .3, 1.05), (.0, .2, 1.25), (-.4, 0, 1.1), (.2, -.2, 1.2), (0, 0, .85), (.2, .1, .8), (-.15, .15, .8), (0, .1, .7)]
def cells(n, cols=4): return [((k % cols + .5) * CELL, (k // cols + .5) * CELL) for k in range(n)]
def plan():
    P = cells(12); json.dump(dict(v='a', reg=[0, 0, 4 * CELL, 3 * CELL], ppt=PPT, n=28, seed=21, res=.04, rough=.55, cut=.02, dens=1.75, near=[[x, y, r + .42] for (x, y), (a, b, r) in zip(P, HEAPS)], reefs=[dict(p=[[x - a, y - b], [x + a, y + b]], w=r) for (x, y), (a, b, r) in zip(P, HEAPS)], flat=[], grass=[], ore=[]), open('heaps.json', 'w'))
    P = cells(4); json.dump(dict(v='a', reg=[0, 0, 4 * CELL, CELL], ppt=PPT, n=24, seed=5, res=.06, cut=9, reefs=[dict(p=[[-20, -20], [-21, -20]], w=1)], flat=[], ore=[], grass=[[x, y, .62, 26] for x, y in P]), open('grass.json', 'w'))
    P = cells(16, 8); K = [k for k in range(16)]; json.dump(dict(v='a', reg=[0, 0, 8 * 1.6, 2 * 1.6], ppt=120, n=24, seed=9, res=.06, cut=9, reefs=[dict(p=[[-20, -20], [-21, -20]], w=1)], flat=[], ore=[], grass=[], solo=[[(k % 8 + .5) * 1.6, (k // 8 + .5) * 1.6, k] for k in K]), open('bits.json', 'w'))
    P = [((k % 4 + .5) * 3.2, (k // 4 + .5) * 3.2) for k in range(8)]; json.dump(dict(v='a', reg=[0, 0, 12.8, 6.4], ppt=PPT, n=24, seed=33, res=.03, rough=.6, cut=.02, dens=0, reefs=[dict(p=[[x - a, y - b], [x + a, y + b]], w=r) for (x, y), (a, b, r) in zip(P, [(.2, 0, .95), (-.1, .2, .9), (.25, .1, .85), (0, -.2, .95), (.1, 0, .7), (0, .1, .66), (-.1, 0, .72), (0, 0, .62)])], flat=[], grass=[], ore=[]), open('rock.json', 'w'))
def tone(c): e = w.eye(w.bed(c, 'a')); y = e.mean(-1, keepdims=True); e = np.clip(y + (e - y) * 1.10, 0, 1); b = ndimage.gaussian_filter(e, (1.1, 1.1, 0)); return np.clip(e + .35 * (e - b), 0, 1)
def load(n):
    f = np.load(f'out/{n}.npz'); a = np.clip(f['a'].astype(float), 0, 1)[..., None]; c = f['col'].astype(float) / np.maximum(a, 1e-3); return np.concatenate([tone(c), a], -1), json.load(open(n + '.json'))['ppt']
def save(a, path, q=88): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(path, quality=q, method=6, alpha_quality=92)
def cut(A, p, x, y, size):
    r = size / 2; q = A[round((y - r) * p):round((y + r) * p), round((x - r) * p):round((x + r) * p)]; al = q[..., 3] > .02; ys, xs = np.where(al.any(1))[0], np.where(al.any(0))[0]; t, b, l, r_ = ys[0], ys[-1] + 1, xs[0], xs[-1] + 1
    return q[t:b, l:r_], [round(v / p - r, 4) for v in (l, t, r_, b)]
def loop(X, Y, f, seed):  # smooth noise on a square that joins up with itself after f cells
    A = np.random.default_rng(seed).random((f, f)); return ndimage.map_coordinates(A, [(Y * f) % f, (X * f) % f], order=3, mode='grid-wrap')
def seams(X, Y, f, seed, warp=.02):  # lines of light, joined up with themselves
    P = seed if hasattr(seed, 'shape') else np.random.default_rng(seed).random((f, f, 2)); wx = (X + warp * np.sin(2 * np.pi * (Y * 3 + .3)) + warp * .6 * np.sin(2 * np.pi * (Y * 5 + X * 2))) * f; wy = (Y + warp * np.sin(2 * np.pi * (X * 3 + .7)) + warp * .6 * np.sin(2 * np.pi * (X * 5 - Y * 2))) * f; ix, iy = np.floor(wx).astype(int), np.floor(wy).astype(int); a = np.full(X.shape, 9.); b = a.copy()
    for i in (-1, 0, 1):
        for j in (-1, 0, 1): q = P[(iy + j) % f, (ix + i) % f]; d = np.hypot(ix + i + q[..., 0] - wx, iy + j + q[..., 1] - wy); b = np.where(d < a, a, np.minimum(b, d)); a = np.minimum(a, d)
    return b - a
def grid(n): v = (np.arange(n) + .5) / n; return np.meshgrid(v, v)
def flat(out):
    n = 1056; X, Y = grid(n)  # sand, 12 x 12 tiles
    z = .9 * loop(X, Y, 5, 1) + .35 * loop(X, Y, 11, 2); m = w.smooth(.35, .7, loop(X, Y, 7, 3)); rip = np.sin(2 * np.pi * (Y * 34 - X * 9) + 7 * loop(X, Y, 6, 4) + 3 * loop(X, Y, 14, 5)); z = z * 26 + rip * 1.05 * m + .9 * loop(X, Y, 120, 6) + .5 * loop(X, Y, 260, 7)
    gx = np.roll(z, -1, 1) - np.roll(z, 1, 1); gy = np.roll(z, -1, 0) - np.roll(z, 1, 0); l = np.clip(1 + .13 * (gx * .8 + gy * .9), .6, 1.35)
    a, b = np.array([.925, .872, .735]), np.array([.845, .775, .620]); s = w.smooth(.3, .7, loop(X, Y, 8, 8))[..., None]; c = (a * (1 - s) + b * s) * l[..., None] * (.965 + .07 * loop(X, Y, 340, 9))[..., None]
    sp = loop(X, Y, 200, 10); c = np.where((sp > 1.0)[..., None], c * .80, c); c = np.where((loop(X, Y, 170, 11) > 1.0)[..., None], np.minimum(c * 1.14, 1), c); Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).save(out + '/reef-sand.webp', quality=84, method=6)
    n = 320; X, Y = grid(n); f = 10; at = np.random.default_rng(3).random((f, f, 2)); ph = np.random.default_rng(4).random((f, f, 2)) * 2 * np.pi; O = np.zeros((4 * n, 6 * n))  # the light through the waves, 8 x 8 tiles: 24 pictures of it moving, the last running into the first
    for k in range(24): t = 2 * np.pi * k / 24; P = at + .24 * np.dstack([np.cos(t + ph[..., 0]), np.sin(t + ph[..., 1])]); c = np.exp(-seams(X, Y, f, P, .022) * 9.5); c = ndimage.gaussian_filter(c, .7, mode='wrap'); O[k // 6 * n:k // 6 * n + n, k % 6 * n:k % 6 * n + n] = np.clip(c * 1.06 - .08, 0, 1)
    Image.fromarray((O[..., None] * np.array([1., 1., .93]) * 255 + .5).astype(np.uint8)).save(out + '/reef-light.webp', quality=72, method=6); n = 512; X, Y = grid(n)
    c = np.exp(-seams(X, Y, 18, 21, .008) * 6.5) * w.smooth(.25, .6, loop(X, Y, 9, 12)) + .5 * np.exp(-seams(X, Y, 31, 22, .005) * 7) * w.smooth(.4, .7, loop(X, Y, 12, 13)); save(np.dstack([np.ones((n, n, 3)), np.clip(c, 0, 1)]), out + '/reef-foam.webp', 80)
if __name__ == '__main__':
    if sys.argv[1] == 'plan': plan()
    elif sys.argv[1] == 'flat': flat(sys.argv[2])
    else:
        out = sys.argv[2]; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../tools' if 'renderer' in os.path.abspath(__file__) else '/home/user/RoboticPlanet/renderer/tools')); import sea_list; L = {}
        for n in ('sand', 'light', 'foam'): L['reef-' + n] = [0, 0, 0, 0]
        A, p = load('heaps')
        for k, (x, y) in enumerate(cells(12)): q, box = cut(A, p, x, y, CELL); save(q, f'{out}/reef-heap-{k + 1}.webp'); L[f'reef-heap-{k + 1}'] = box
        A, p = load('grass')
        for k, (x, y) in enumerate(cells(4)):
            q, box = cut(A, p, x, y, CELL); save(q, f'{out}/reef-grass-{k + 1}.webp'); L[f'reef-grass-{k + 1}'] = box
        A, p = load('rock')
        for k in range(8): q, box = cut(A, p, (k % 4 + .5) * 3.2, (k // 4 + .5) * 3.2, 3.18); save(q, f'{out}/reef-rock-{k + 1}.webp'); L[f'reef-rock-{k + 1}'] = box
        A, p = load('bits')
        for k in range(16): q, box = cut(A, p, (k % 8 + .5) * 1.6, (k // 8 + .5) * 1.6, 1.58); save(q, f'{out}/reef-bit-{k + 1}.webp'); L[f'reef-bit-{k + 1}'] = box
        sea_list.add(out, L)

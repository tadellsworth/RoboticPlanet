"""(ART_GUIDE Batch 65; tools/render_crude.sh) Finish renders: <dir>/<name>.beauty.png + .glow.png -> <out>/<outname>.png (bloom added, premultiplied 2x
downsample) and, with --glowlayer, <out>/<outname>-glow.png (the bloom alone, an additive layer the game can pulse).
    python3 fin.py <dir> <out> name[=outname] ... [--glow 1.0] [--b1 7] [--b2 22] [--glowlayer] [--teammask]
--teammask: <outname>-team.png from <name>.team.png (an extra pass: white where the team colour shows)."""
import sys, os
import numpy as np
from PIL import Image, ImageFilter
a = sys.argv[1:]
d, out = a[0], a[1]
def opt(k, dflt): return float(a[a.index(k) + 1]) if k in a else dflt
k, B1, B2 = opt('--glow', 1.0), opt('--b1', 7.0), opt('--b2', 22.0)
skip = set()
for f in ('--glow', '--b1', '--b2'):
    if f in a: skip |= {a.index(f), a.index(f) + 1}
names = [x for i, x in enumerate(a[2:], 2) if i not in skip and not x.startswith('--')]
os.makedirs(out, exist_ok=True)
def load(p): return np.asarray(Image.open(p).convert('RGBA')).astype(np.float32) / 255
def down(x):
    h, w = x.shape[0] // 2, x.shape[1] // 2
    return x[:h * 2, :w * 2].reshape(h, 2, w, 2, x.shape[2]).mean((1, 3))
def save(arr, p): Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(p)
for nm in names:
    n, o = (nm.split('=') + [nm])[:2]
    b = load(f'{d}/{n}.beauty.png'); g = load(f'{d}/{n}.glow.png')
    al = b[..., 3:4]; prem = b[..., :3] * al
    gl = g[..., :3] * g[..., 3:4]
    gi = Image.fromarray((gl * 255).astype(np.uint8))
    add = (0.9 * np.asarray(gi.filter(ImageFilter.GaussianBlur(B1))).astype(np.float32) / 255 + 1.1 * np.asarray(gi.filter(ImageFilter.GaussianBlur(B2))).astype(np.float32) / 255) * k
    if '--glowlayer' in a:
        L = down(np.concatenate([add + gl * 0.6, np.ones_like(al)], -1))[..., :3].clip(0, 1)
        mx = L.max(-1, keepdims=True)   # (straight alpha: the colour at full strength, the light's amount in alpha, so a
        save(np.concatenate([np.where(mx > 1e-4, L / np.maximum(mx, 1e-4), 0), mx], -1), f'{out}/{o}-glow.png')  # 'lighter' draw adds exactly L)
        add = add * 0.35  # (by day only a touch of it is baked in; the game adds the layer by night and pulse)
    prem = np.clip(prem + add, 0, 1); a2 = np.clip(al + add.max(-1, keepdims=True) * 0.95, 0, 1)
    r = down(np.concatenate([prem, a2], -1)); A = r[..., 3:4]
    save(np.concatenate([np.where(A > 1e-4, r[..., :3] / np.maximum(A, 1e-4), 0), A], -1), f'{out}/{o}.png')
    if '--teammask' in a and os.path.exists(f'{d}/{n}.team.png'):
        t = load(f'{d}/{n}.team.png'); m = down(t[..., :1] * t[..., 3:4] * al)
        Image.fromarray((m[..., 0] * 255).clip(0, 255).astype(np.uint8), 'L').save(f'{out}/{o}-team.png')
print('fin', len(names))

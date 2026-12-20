"""Finish the battle leftovers renders (ART_GUIDE Batch 62, tools/render_leftovers.sh): <name>.beauty.png (+ .glow.png) -> <out>/<name>.png at half size (premultiplied downsample),
<name>-team.png (scrap: the colony's paint mask, white) and, where parts glow (alien plants), a touch of glow added by day.
    python3 post_lo.py <renderdir> <outdir> name [name ...] [--team]
"""
import sys, os
import numpy as np
from PIL import Image, ImageFilter
a = sys.argv[1:]
d, out = a[0], a[1]
team = '--team' in a
names = [x for x in a[2:] if not x.startswith('--')]
os.makedirs(out, exist_ok=True)
def load(p): return np.asarray(Image.open(p).convert('RGBA')).astype(np.float32) / 255
def down(x):
    h, w = x.shape[0] // 2, x.shape[1] // 2
    return x[:h * 2, :w * 2].reshape(h, 2, w, 2, x.shape[2]).mean((1, 3))
for n in names:
    b = load(f'{d}/{n}.beauty.png'); g = load(f'{d}/{n}.glow.png')
    al = b[..., 3:4]
    gl = g[..., :3] * g[..., 3:4]
    white = (gl.min(-1, keepdims=True) > 0.85).astype(np.float32)
    col = gl * (1 - white)
    if col.max() > 0.05:  # glowing plants: a soft touch of their light by day
        gi = Image.fromarray((col * 255).astype(np.uint8))
        bloom = np.asarray(gi.filter(ImageFilter.GaussianBlur(4))).astype(np.float32) / 255
        b = b.copy(); b[..., :3] = np.clip(b[..., :3] + 0.1 * (col + bloom), 0, 1)
    prem = np.concatenate([b[..., :3] * al, al], -1)
    o = down(prem); A = o[..., 3:4]
    rgb = np.where(A > 1e-4, o[..., :3] / np.maximum(A, 1e-4), 0)
    Image.fromarray((np.concatenate([rgb, A], -1) * 255 + 0.5).clip(0, 255).astype(np.uint8)).save(f'{out}/{n}.png')
    if team:
        m = down(white * al)[..., 0]
        if m.max() > 0.05:
            Image.fromarray((m * 255).clip(0, 255).astype(np.uint8), 'L').convert('RGBA').save(f'{out}/{n}-team.png')
print('post', len(names))

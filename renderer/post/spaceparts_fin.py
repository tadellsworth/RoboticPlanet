"""ART_GUIDE Batch 68 (the space maps' last code-drawn parts): finishes renderer/b/spaceparts.js renders
(tools/render_spaceparts.sh) for tools/install_spaceparts.py.
Usage: python3 post/spaceparts_fin.py <render folder> <out folder> name ...
<name>.beauty.png + .glow.png (1024) -> <out>/<name>.png: the glow bloomed in, premultiplied, halved. The hull faces
(hull-orb, hull-grave: c=hull, a 40 x 40 unit frame, four tile columns across, the face in its top half) are cut to that
half, split into the first and second tile down of each column (<name>-1-<k>, <name>-2-<k>) and lifted 1.5 x (a south
face gets no sun in the render)."""
import sys, os
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance
d, out, names = sys.argv[1], sys.argv[2], sys.argv[3:]
os.makedirs(out, exist_ok=True)
def load(p): return np.asarray(Image.open(p).convert('RGBA')).astype(np.float32) / 255
def down(x):
    h, w = x.shape[0] // 2, x.shape[1] // 2
    return x[:h * 2, :w * 2].reshape(h, 2, w, 2, x.shape[2]).mean((1, 3))
def save(arr, p): Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(p)
for n in names:
    b = load(f'{d}/{n}.beauty.png'); g = load(f'{d}/{n}.glow.png')
    al = b[..., 3:4]; prem = b[..., :3] * al; gl = g[..., :3] * g[..., 3:4]
    gi = Image.fromarray((gl * 255).astype(np.uint8))
    add = 0.9 * np.asarray(gi.filter(ImageFilter.GaussianBlur(7))).astype(np.float32) / 255 + 1.1 * np.asarray(gi.filter(ImageFilter.GaussianBlur(22))).astype(np.float32) / 255
    prem = np.clip(prem + add, 0, 1); a2 = np.clip(al + add.max(-1, keepdims=True) * 0.95, 0, 1)
    r = down(np.concatenate([prem, a2], -1)); A = r[..., 3:4]
    p = f'{out}/{n}.png'
    save(np.concatenate([np.where(A > 1e-4, r[..., :3] / np.maximum(A, 1e-4), 0), A], -1), p)
    if not n.startswith('hull-'): continue
    im = Image.open(p); w, h = im.size; face = im.crop((0, 0, w, h // 2)); t = w // 4
    for k in range(4):
        for row in (1, 2):
            c = face.crop((k * t, (row - 1) * t, k * t + t, row * t)).convert('RGBA'); a = c.getchannel('A')
            o = ImageEnhance.Brightness(c.convert('RGB')).enhance(1.5).convert('RGBA'); o.putalpha(a); o.save(f'{out}/{n}-{row}-{k}.png')
print('fin', len(names))

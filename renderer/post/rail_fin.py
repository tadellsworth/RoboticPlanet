"""ART_GUIDE Batch 66 (the rail track): finishes renderer/b/railset.js renders (tools/render_rail.sh).
Usage: python3 post/rail_fin.py <render folder> <out folder> [name ...]
<name>.beauty.png (512) -> <out>/<name>.png (128, premultiplied box downsample)
<name>.glow.png -> <out>/<name>-strip.png (white where the glow pass is white: the power strip and lit curbs, tinted the
owner's colour in the game) and <out>/<name>-glow.png (the other lamps, bloomed, for the night glow map; only if any)."""
import sys, os, glob, numpy as np
from PIL import Image, ImageFilter
d, out = sys.argv[1], sys.argv[2]
names = sys.argv[3:] or [os.path.basename(f)[:-11] for f in sorted(glob.glob(f'{d}/*.beauty.png'))]
os.makedirs(out, exist_ok=True)
def down(a, k=4):
    H, W = a.shape[0] // k, a.shape[1] // k
    return a[:H * k, :W * k].reshape(H, k, W, k, -1).mean(axis=(1, 3))
for n in names:
    b = np.asarray(Image.open(f'{d}/{n}.beauty.png').convert('RGBA')).astype(np.float32) / 255
    g = np.asarray(Image.open(f'{d}/{n}.glow.png').convert('RGBA')).astype(np.float32) / 255
    a = b[..., 3:4]; pm = np.concatenate([b[..., :3] * a, a], 2); pm = down(pm)
    rgb = np.where(pm[..., 3:4] > 1e-4, pm[..., :3] / np.maximum(pm[..., 3:4], 1e-4), 0)
    Image.fromarray((np.concatenate([np.clip(rgb, 0, 1), pm[..., 3:4]], 2) * 255 + 0.5).astype(np.uint8), 'RGBA').save(f'{out}/{n}.png')
    gc = g[..., :3] * g[..., 3:4]
    white = (gc.min(axis=2) > 0.85).astype(np.float32)
    m = down(white[..., None])[..., 0]
    s = np.zeros(m.shape + (4,), np.float32); s[..., :3] = 1; s[..., 3] = m
    Image.fromarray((s * 255 + 0.5).astype(np.uint8), 'RGBA').save(f'{out}/{n}-strip.png')
    lampish = ((gc.max(axis=2) - gc.min(axis=2)) > 0.12).astype(np.float32)   # (coloured lamps; the white strip's soft edges are not)
    other = gc * (lampish * (1 - white))[..., None]
    if other.max() > 0.05:
        im = Image.fromarray((other * 255).astype(np.uint8))
        b1 = np.asarray(im.filter(ImageFilter.GaussianBlur(6))).astype(np.float32) / 255
        b2 = np.asarray(im.filter(ImageFilter.GaussianBlur(18))).astype(np.float32) / 255
        add = np.clip(other + 0.9 * b1 + 1.2 * b2, 0, 1); add = down(add)
        al = np.clip(add.max(axis=2), 0, 1)
        rgb = np.where(al[..., None] > 1e-3, add / np.maximum(al[..., None], 1e-3), 0)
        Image.fromarray((np.concatenate([np.clip(rgb, 0, 1), al[..., None]], 2) * 255 + 0.5).astype(np.uint8), 'RGBA').save(f'{out}/{n}-glow.png')
    elif os.path.exists(f'{out}/{n}-glow.png'): os.remove(f'{out}/{n}-glow.png')
print('split', len(names))

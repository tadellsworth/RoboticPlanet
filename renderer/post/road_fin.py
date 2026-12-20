"""ART_GUIDE Batch 67 (the roads): finishes renderer/b/roadset.js renders (tools/render_roads.sh).
Usage: python3 post/road_fin.py <render folder> <out folder> [name ...]
<name>.beauty.png (512) + .mask/.strip/.verge/.glow2 (512, from the scene) ->
  <out>/<name>.png         the piece at 128: the surface and kerb as rendered, and outside them only the shadows the
                           kerbs and barriers cast (dark, see-through), so the ground shows round it
  <out>/<name>-strip.png   white where the owner's colour goes (the game tints it)
  <out>/<name>-verge.png   white, the packed dust either side as alpha (the game tints it per biome)
  <out>/<name>-glow.png    cat's-eyes and studs, bloomed, for the night glow map (only if any)
Gantries (<name> starting gantry-): beauty -> <name>.png, its alpha -> <name>-shadow.png, the glow pass -> <name>-lit.png."""
import sys, os, glob, numpy as np
from PIL import Image, ImageFilter
d, out = sys.argv[1], sys.argv[2]
names = sys.argv[3:] or [os.path.basename(f)[:-11] for f in sorted(glob.glob(f'{d}/*.beauty.png'))]
os.makedirs(out, exist_ok=True)
K = 4
def down(a, k=K):
    H, W = a.shape[0] // k, a.shape[1] // k
    return a[:H * k, :W * k].reshape(H, k, W, k, -1).mean(axis=(1, 3))
def rgba(f): return np.asarray(Image.open(f).convert('RGBA')).astype(np.float32) / 255
def save(a, f): Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(f)
def unpm(pm):
    a = pm[..., 3:4]; rgb = np.where(a > 1e-4, pm[..., :3] / np.maximum(a, 1e-4), 0); return np.concatenate([rgb, a], 2)
L0 = None
for n in names:
    b = rgba(f'{d}/{n}.beauty.png')
    if n.startswith('gantry'):
        a = b[..., 3:4]; pm = np.concatenate([b[..., :3] * a, a], 2); save(unpm(down(pm)), f'{out}/{n}.png')
        sh = np.zeros_like(b); sh[..., 3] = (a[..., 0] > 0.5); save(down(sh), f'{out}/{n}-shadow.png')
        g = rgba(f'{d}/{n}.glow.png'); gc = g[..., :3] * g[..., 3:4]
        lit = (gc.max(axis=2) > 0.08).astype(np.float32)[..., None] * gc
        im = Image.fromarray((lit * 255).astype(np.uint8))
        b1 = np.asarray(im.filter(ImageFilter.GaussianBlur(5))).astype(np.float32) / 255
        add = np.clip(lit + 0.8 * b1, 0, 1); add = down(add); al = np.clip(add.max(axis=2), 0, 1) * 0.45   # (the boards washed with light, not blown out)
        save(np.concatenate([np.where(al[..., None] > 1e-3, add / np.maximum(add.max(axis=2, keepdims=True), 1e-3), 0), al[..., None]], 2), f'{out}/{n}-lit.png')
        continue
    m = rgba(f'{d}/{n}.mask.png')[..., 3:4]
    lum = (b[..., :3] * [0.299, 0.587, 0.114]).sum(2, keepdims=True)
    ground = m[..., 0] < 0.01
    l0 = np.percentile(lum[ground], 92) if ground.sum() > 400 else (L0 or 0.73)
    L0 = L0 or l0
    shade = np.clip(1 - lum / l0, 0, 1) * 1.15 * (1 - m)                       # the kerbs' and barriers' shadows on the ground
    sh_rgb = np.array([0.07, 0.055, 0.04], np.float32)
    rgb = b[..., :3] * m + sh_rgb * shade
    a = m + shade * 0.85
    pm = np.concatenate([rgb * np.where(m + shade > 0, a / np.maximum(m + shade, 1e-4), 0), a], 2)
    # (premultiplied: the surface's colour at its coverage, the shadow's at its strength)
    pm = np.concatenate([b[..., :3] * m + sh_rgb * shade * 0.85, a], 2)
    save(unpm(down(pm)), f'{out}/{n}.png')
    for k, suf in (('strip', '-strip'), ('verge', '-verge')):
        s = rgba(f'{d}/{n}.{k}.png')[..., 3:4]
        o = np.concatenate([np.ones(s.shape[:2] + (3,), np.float32), s], 2); save(down(o), f'{out}/{n}{suf}.png')
    g = rgba(f'{d}/{n}.glow2.png'); gc = g[..., :3] * g[..., 3:4]
    if gc.max() > 0.05:
        im = Image.fromarray((gc * 255).astype(np.uint8))
        b1 = np.asarray(im.filter(ImageFilter.GaussianBlur(5))).astype(np.float32) / 255
        b2 = np.asarray(im.filter(ImageFilter.GaussianBlur(14))).astype(np.float32) / 255
        add = np.clip(gc + 1.0 * b1 + 1.2 * b2, 0, 1); add = down(add); al = np.clip(add.max(axis=2), 0, 1)
        save(np.concatenate([np.where(al[..., None] > 1e-3, add / np.maximum(al[..., None], 1e-3), 0), al[..., None]], 2), f'{out}/{n}-glow.png')
    elif os.path.exists(f'{out}/{n}-glow.png'): os.remove(f'{out}/{n}-glow.png')
print('split', len(names))

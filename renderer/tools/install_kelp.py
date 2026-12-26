"""The Grey Sound's Lantern Kelp (b/kelp.js look c, ?view=game) into the game: python3 tools/install_kelp.py <renders> <../art/sea>
Reads what tools/render_kelp.sh renders and writes, for each of three clumps v:
  kelp-<v>-<0|1|2|3|3a|3b>   the plants: just cut, shoots, half grown, full grown, and full grown with a third and two thirds cut
  …-light, …-shade           their lanterns' light (laid over with 'screen') and their shadow on the floor, small and soft
  kelp-h<v>, …-lit0, …-lit1, …-shade   the hiding kelp with its lanterns out, and what each half of them adds when it's lit
Their list goes in art/sea/sea-art.js (sea_list.py): [left, top, right, bottom] in tiles from the middle of the tile they stand on."""
import os, sys, numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(HERE, 'tools'))
from sea_list import add
D, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2]; NEW = {}
UNITS, OX, OY = 36, 9 / 36, 28 / 36  # (the picture is 36 units across, the tile's middle this far across and down it)
TILE = {'0': 10, '1': 10.5, '2': 12, '3': 14, '3a': 14, '3b': 14, 'h': 13}  # units a tile: the young ones are shown bigger, so a field cut down still reads
PX, SOFT = 112, 32  # pixels a tile: the plants, and what is soft

def load(name, tile, px, pad=0):
    """A pass, `px` pixels a tile, with `pad` tiles of nothing round it: premultiplied floats, and its left top corner in tiles."""
    im = Image.open(D + name + '.png').convert('RGBA'); n = round(UNITS / tile * px)
    a = np.asarray(im).astype('float32') / 255; a[..., :3] *= a[..., 3:]
    a = np.stack([np.asarray(Image.fromarray(a[..., k]).resize((n, n), Image.LANCZOS)) for k in range(4)], 2).clip(0, 1)
    q = round(pad * px); a = np.pad(a, ((q, q), (q, q), (0, 0)))
    return a, (-UNITS / tile * OX - q / px, -UNITS / tile * OY - q / px)
def blur1(a, r):
    """A soft blur of radius r of one channel, along the rows and then the columns (nothing beyond the edges)."""
    m = int(r * 3 + 1); k = np.exp(-.5 * (np.arange(-m, m + 1) / r) ** 2); k /= k.sum()
    for _ in (0, 1): a = np.apply_along_axis(lambda v: np.convolve(v, k)[m:-m], 1, a).T
    return a.astype('float32')
def blur(a, r): return np.stack([blur1(a[..., k], r) for k in range(a.shape[2])], 2)
def save(rgb, al, corner, px, name, q=82, cut=4):
    """Crop to what shows and write it: rgb premultiplied by al."""
    ys, xs = np.nonzero(al * 255 > cut); b = [max(0, xs.min() - 1), max(0, ys.min() - 1), min(al.shape[1], xs.max() + 2), min(al.shape[0], ys.max() + 2)]
    o = np.concatenate([np.clip(rgb / np.maximum(al, 1e-3)[..., None], 0, 1), al[..., None]], 2)[b[1]:b[3], b[0]:b[2]]
    Image.fromarray((o * 255 + .5).astype('uint8'), 'RGBA').save(f'{OUT}/{name}.webp', quality=q, method=6, alpha_quality=88)
    NEW[name] = [round(float(corner[0] + b[0] / px), 4), round(float(corner[1] + b[1] / px), 4), round(float(corner[0] + b[2] / px), 4), round(float(corner[1] + b[3] / px), 4)]
def bloom(g, px, k=(.24, .50, .62)): # (as post/ocean/kelp_map.py blooms the lanterns: 3, 14 and 46 pixels at 128 a tile)
    return sum(w * blur(g, r * px / 128) for w, r in zip(k, (3, 14, 46)))
def husk(a):
    """The hiding kelp's lanterns are out, not black: dull olive husks with some shape to them, or they look like beads from any distance."""
    al = np.maximum(a[..., 3:], 1e-3); c = a[..., :3] / al; l = c.max(2, keepdims=True); m = np.clip((c[..., :1] - .84 * c[..., 1:2]) / .03, 0, 1) * np.clip((.42 - l) / .2, 0, 1)
    return np.clip(1 - (1 - c * 1.14) * (1 - m * np.array([.52, .47, .20], 'float32') * np.clip(l / .17, .22, 1.3)), 0, 1) * a[..., 3:]
def light(rgb, corner, px, name, q=88):
    rgb = rgb.clip(0, 1); save(rgb, rgb.max(2), corner, px, name, q, 2)
def shade(n, tile, name):
    a, c = load(n + '.shadow', tile, 64, .3); s = a[..., 3]; s = blur1(s, 2.2)[::2, ::2].copy()
    save(np.zeros(s.shape + (3,)) + np.array([0, .02, .03]) * s[..., None], s, c, 32, name, 60)

if __name__ == '__main__': # (tools/install_scars.py uses what is above)
    for v in (1, 2, 3):
        for g in ('0', '1', '2', '3', '3a', '3b'):
            n, name, t = f'k{v}-{g}', f'kelp-{v - 1}-{g}', TILE[g]
            a, c = load(n + '.beauty', t, PX); save(a[..., :3], a[..., 3], c, PX, name)
            l, c = load(n + '.glow', t, 64, 1); l = bloom(l[..., :3], 64)[::2, ::2]
            if l.max() > .06: light(l, c, SOFT, name + '-light')
            shade(n, t, name + '-shade')
        n, name, t = f'h{v}', f'kelp-h{v - 1}', TILE['h']
        dark, c = load(n + '.dark', t, PX); save(husk(dark), dark[..., 3], c, PX, name); shade(n, t, name + '-shade')
        dark, c = load(n + '.dark', t, 72, .8)
        for h in (0, 1):
            lit, _ = load(f'{n}.lit{h}', t, 72, .8); d = (lit[..., :3] - dark[..., :3]).clip(0, 1); d[d.max(2) < .02] = 0
            hot = d * np.clip((d.max(2, keepdims=True) - .3) * 4, 0, 1)
            light(1 - (1 - d) * (1 - bloom(hot, 72, (.3, .5, .55)).clip(0, 1)), c, 72, f'{name}-lit{h}', 80)
    add(OUT, NEW)
    kb = {k: os.path.getsize(f'{OUT}/{k}.webp') / 1024 for k in NEW}; print({k: round(v, 1) for k, v in kb.items()}); print('KB in all:', round(sum(kb.values())))

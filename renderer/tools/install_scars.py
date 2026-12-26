"""The war scars of the Grey Sound's sea life (tools/render_scars.sh) into the game:
python3 tools/install_scars.py <renders> <../art/sea>     (js/ocean-scars-ui.js and js/ocean-kelp-ui.js draw them)
  life-silver-dead, life-lantern-dead   a small fish rolling over, 8 pictures of 64 px, four by two; its fifth is it on its side
  life-big-dead                         the big one, 12 pictures of 160 px, four by three; its tenth is it on its side
  sea-bones-<a1..a4|b1|b2|g1|g2>        skeletons: the silver fish's, the lantern fish's, the big one's
  kelp-<v>-<2|3|3a|3b><t|r>             the kelp torn by a blast (t) and coming back (r), with -shade, and -light where it has any"""
import sys, os, numpy as np
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H, os.path.join(os.path.dirname(H), 'post', 'ocean')]
from install_kelp import D, OUT, NEW, PX, SOFT, TILE, load, save, bloom, light, shade
from sea_list import add
from fish_util import hdr, l2s, tone
def pic(n, exp, px): # one render, `px` pixels: premultiplied floats
    h = hdr(f'{D}{n}.hdr.png'); a = np.asarray(Image.open(f'{D}{n}.alpha.png').convert('L')).astype('float32')[..., None] / 255
    b = np.where(a > 1e-3, np.minimum(h, 1.5) / np.maximum(a, 1e-3), 0); o = np.dstack([l2s(tone(b * exp)) * a, a])
    return np.stack([np.asarray(Image.fromarray(o[..., i].astype('float32')).resize((px, px), Image.LANCZOS)) for i in range(4)], 2).clip(0, 1)
def put(name, cells, rows, q=84):
    n = cells[0].shape[0]; w = len(cells) // rows; o = np.zeros((n * rows, n * w, 4), 'float32')
    for k, c in enumerate(cells): o[k // w * n:k // w * n + n, k % w * n:k % w * n + n] = c
    rgb = np.where(o[..., 3:] > 1 / 255, o[..., :3] / np.maximum(o[..., 3:], 1 / 255), 0).clip(0, 1)
    Image.fromarray((np.dstack([rgb, o[..., 3]]) * 255 + .5).astype('uint8'), 'RGBA').save(f'{OUT}/{name}.webp', quality=q, method=6, alpha_quality=92); NEW[name] = [n, n]
def grey(c, k, mul): # (the dead lose their colour)
    l = c[..., :3].mean(2, keepdims=True); c = c.copy(); c[..., :3] = (l + (c[..., :3] - l) * k) * np.array(mul, 'float32'); return c
put('life-silver-dead', [grey(pic(f'silverdead{k}', 1.1, 64), .7, (.86, .9, .9)) for k in range(8)], 2)
put('life-lantern-dead', [pic(f'lanterndead{k}', 1.15, 64) for k in range(8)], 2)
put('life-big-dead', [grey(pic(f'bigdead{k:02d}', 1.15, 160), .7, (.62, .70, .72)) for k in range(12)], 3)
for n in ('a1', 'a2', 'a3', 'a4', 'b1', 'b2'): put('sea-bones-' + n, [pic('bones-' + n, 1.2, 112)], 1)
for n in ('g1', 'g2'): put('sea-bones-' + n, [pic('bones-' + n, 1.2, 256)], 1)
for v in (1, 2, 3):
    for g in ('2', '3', '3a', '3b'):
        for s in 'tr':
            n, name, t = f'{s}{v}-{g}', f'kelp-{v - 1}-{g}{s}', TILE[g]
            a, c = load(n + '.beauty', t, PX); save(np.clip(a[..., :3] * (1.3 if s == 't' else 1), 0, a[..., 3:]), a[..., 3], c, PX, name)
            if s == 'r':
                l, c = load(n + '.glow', t, 64, 1); l = bloom(l[..., :3], 64)[::2, ::2]
                if l.max() > .06: light(l, c, SOFT, name + '-light')
            shade(n, t, name + '-shade')
add(OUT, NEW)
kb = {k: os.path.getsize(f'{OUT}/{k}.webp') / 1024 for k in NEW}; print({k: round(v, 1) for k, v in kb.items()}); print('KB in all:', round(sum(kb.values())))

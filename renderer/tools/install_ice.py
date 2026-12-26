"""Under the Ice's ice (render_ice.sh) into the game's folder: tools/install_ice.py out/ice/game ../art/sea
Each piece is two pictures at 96 pixels a tile: ice-<kind>-<n>.webp (the ice on its own shadow) and -core (the light inside it,
added over it after the sea's own light: js/ocean-ice-ui.js iceFloor). Kinds: heap 5 x 5 tiles, slab 7 x 6, bits 2 x 2."""
import glob, os, sys
import numpy as np
from PIL import Image, ImageChops
from sea_list import add
SRC, OUT, Z = sys.argv[1], sys.argv[2], .6
SIZE = {'heap': (5, 5), 'slab': (7, 6), 'bits': (2, 2)}; new = {}
for f in sorted(glob.glob(f'{SRC}/*-[1-6].col.png')):
    n = f[:-8]; kind, i = os.path.basename(n).split('-')
    c, m, s, q = [Image.open(f'{n}.{p}.png') for p in ('col', 'mask', 'shade', 'core')]
    c, m, s, q = c.convert('RGB'), m.convert('L'), s.convert('L'), q.convert('RGB'); sz = (round(c.width * Z), round(c.height * Z))
    ice = c.convert('RGBA'); ice.putalpha(m); sh = Image.new('RGBA', c.size, (3, 8, 14, 0)); sh.putalpha(s.point(lambda a: int(a * .74))); sh.alpha_composite(ice)
    r, g, b, a = sh.split(); P = np.asarray(Image.merge('RGBA', [ImageChops.multiply(x, a) for x in (r, g, b)] + [a]).resize(sz, Image.LANCZOS)).astype('float32')
    P[..., :3] = np.clip(P[..., :3] * 255 / np.maximum(P[..., 3:], 1), 0, 255) # (made smaller premultiplied: no dark or pale rim)
    Image.fromarray(P.astype('uint8'), 'RGBA').save(f'{OUT}/ice-{kind}-{i}.webp', quality=90)
    Image.composite(q, Image.new('RGB', c.size), m).resize(sz, Image.LANCZOS).save(f'{OUT}/ice-{kind}-{i}-core.webp', quality=85)
    new[f'ice-{kind}-{i}'] = new[f'ice-{kind}-{i}-core'] = list(SIZE[kind])
add(OUT, new); print(len(new), 'pictures,', round(sum(os.path.getsize(f'{OUT}/{k}.webp') for k in new) / 1024), 'KB in all')

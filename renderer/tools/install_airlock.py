"""The Airlock (b/airlock.js) into the game: python3 tools/install_airlock.py <renders> <../art/sea>
Writes airlock-<whole|crack|flood>@<0|1>.webp and their places in sea-art.js ([left, top, right, bottom] in tiles from the middle
of its tile). Lit once, for where it always stands: whole and cracked by the dome's lamps (cooler and darker than the
other buildings there, or it would sink into the pale floor), flooded by the sea (js/ocean-ui.js, TOD_TIMES.drowned)."""
import sys, os, numpy as np
from PIL import Image
D, OUT = sys.argv[1], sys.argv[2]; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from sea_list import add
PX, UNIT, WIDE = 128, 36.0, 8.9 # pixels a tile in the game; pixels a unit in the finished render; units to a tile (the ring is 9.9 across: a little over its tile, as the other buildings are)
LIGHT = {'whole': ((.80, .84, .80), (.01, .01, .01)), 'crack': ((.82, .82, .75), (.012, .008, .004)), 'flood': ((.36, .56, .62), (.008, .034, .044))}
F = {}
for t in (0, 1):
    for st, (mul, plus) in LIGHT.items():
        im = Image.open(f'{D}/airlock-{st}{t}.png').convert('RGBA'); a = np.asarray(im).astype('float32') / 255; al = a[..., 3]
        ys, xs = np.where(al > .5); bottom = ys.max() + 1; T = UNIT * WIDE; cx = (xs.min() + xs.max() + 1) / 2 if st == 'flood' else im.width / 2; cy = bottom - .51 * T
        lum = a[..., :3].max(2, keepdims=True); own = np.clip((lum - .86) / .12, 0, 1) if st != 'flood' else 0 # (its own lights keep their colour)
        c = a[..., :3]; c = c * own + (c * np.array(mul, 'float32') + np.array(plus, 'float32')) * (1 - own); o = np.dstack([np.clip(c, 0, 1) * al[..., None], al])
        ys, xs = np.where(al > .01); x0, x1, y0, y1 = xs.min() - 1, xs.max() + 2, ys.min() - 1, ys.max() + 2; w, h = round((x1 - x0) / T * PX), round((y1 - y0) / T * PX)
        o = np.stack([np.asarray(Image.fromarray(o[..., i]).resize((w, h), Image.LANCZOS, box=(x0, y0, x1, y1))) for i in range(4)], 2).clip(0, 1)
        rgb = np.where(o[..., 3:] > 1 / 255, o[..., :3] / np.maximum(o[..., 3:], 1 / 255), 0).clip(0, 1); n = f'airlock-{st}@{t}'
        Image.fromarray((np.dstack([rgb, o[..., 3]]) * 255 + .5).astype('uint8'), 'RGBA').save(f'{OUT}/{n}.webp', quality=86, method=6, alpha_quality=92)
        F[n] = [round(float(v), 4) for v in ((x0 - cx) / T, (y0 - cy) / T, (x1 - cx) / T, (y1 - cy) / T)]
add(OUT, F); print({k: (os.path.getsize(f'{OUT}/{k}.webp') / 1024, F[k]) for k in F})

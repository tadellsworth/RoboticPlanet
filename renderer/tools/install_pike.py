"""The attack submarine, the Pike (b/attacksub.js, look b), into the game: python3 tools/install_pike.py <renders> <../art/sea>
Reads what tools/render_pike.sh renders and writes pike@<0|1> (its hull, without the screw's blades), pike-still@<0|1> (engines
and lamps off, screw and all), pike-screw<0..3>@<0|1> (the seven blades, a quarter of the way to the next blade a picture), its
shadow pike-shade, and torpedo@<0|1>. Bow to the right; their list goes in art/sea/sea-art.js (sea_list.py), in tiles from the middle."""
import os, sys, numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [os.path.join(HERE, 'post', 'ocean'), os.path.join(HERE, 'tools')]
from sub_top import fin
from sea_list import add
D, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2]; NEW = {}
CUT = 50 # (of 512 px across 1.5 tiles: the blades end here, the ring round them begins)
def save(im, name, tiles, pad=0):
    a = np.asarray(im)[..., 3]; ys, xs = np.nonzero(a > 3); n = im.width
    b = [max(0, xs.min() - 1), max(0, ys.min() - 1), min(n, xs.max() + 2), min(n, ys.max() + 2)]
    im.crop([int(v) for v in b]).save(f'{OUT}/{name}.webp', quality=88, method=6, alpha_quality=92)
    NEW[name] = [round((float(v) / n - .5) * tiles, 4) for v in b]
arr = lambda im: np.asarray(im).astype('float32')
img = lambda a: Image.fromarray(a.clip(0, 255).astype('uint8'), 'RGBA')
run = [arr(fin(D + f'run{t}')) for t in (0, 1)]; spin = [run[0]] + [arr(fin(D + f'spin{k}')) for k in (1, 2, 3)]
for t in (0, 1):
    hull = run[t].copy(); hull[:, :CUT] = 0; save(img(hull), f'pike@{t}', 1.5)
    for k in range(4):
        s = spin[k].copy() if not t else run[1] + spin[k] - run[0]; s[:, CUT + 1:] = 0; save(img(s), f'pike-screw{k}@{t}', 1.5)
    save(fin(D + f'still{t}'), f'pike-still@{t}', 1.5)
    save(fin(D + f'torp{t}').resize((192, 192), Image.LANCZOS), f'torpedo@{t}', .5)
still = np.asarray(fin(D + 'still0'))[..., 3]; big = Image.new('L', (768, 768)); big.paste(Image.fromarray(np.where(still > 60, still, 0).astype('uint8')), (128, 128))
sh = Image.new('RGBA', big.size, (1, 6, 10, 0)); sh.putalpha(big.filter(ImageFilter.GaussianBlur(16))); save(sh.resize((256, 256), Image.LANCZOS), 'pike-shade', 2.25)
add(OUT, NEW); print({k: os.path.getsize(f'{OUT}/{k}.webp') // 1024 for k in NEW})

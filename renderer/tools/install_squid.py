"""The giant squid (b/sea_squid.js, look A) into the game: python3 tools/install_squid.py <renders> <../art/sea>
Reads what tools/render_squid.sh renders and writes squid-swim<00..23>, squid-strike<00..15> and squid-hold<00..15>.webp (512 px, 56 of
the model's units across, head to the right; what it holds has its middle 32 px right of the picture's), and over-strike… and
over-hold….webp: the arms that lie over the submarine, by themselves. Their list goes in art/sea/sea-art.js (sea_list.py)."""
import glob, os, sys, numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [os.path.join(HERE, 'post', 'ocean'), os.path.join(HERE, 'tools')]
import squid_top as T
from sea_list import add
D, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2]; T.D = D
Q = 512; PX = Q / 56; CX = 8.7; NEW = {} # the middle of the picture is x = 8.7 on the animal, a submarine lies at x = 11
def save(im, name, box):
    im = im.crop(box); im.save(f'{OUT}/{name}.webp', quality=86, method=6, alpha_quality=90)
    NEW[name] = [round((v - Q / 2) / PX - d, 3) for v, d in zip(box, (11 - CX, 0, 11 - CX, 0))] # (left, top, right, bottom, in units from the submarine's middle)
def fit(a): ys, xs = np.nonzero(a > 3); return [max(0, xs.min() - 1), max(0, ys.min() - 1), min(Q, xs.max() + 2), min(Q, ys.max() + 2)]
for f in sorted(glob.glob(D + '*.aux.png')):
    n = os.path.basename(f)[:-8]
    if not n.startswith(('swim', 'strike', 'hold')): continue
    im = T.fin(n, Q); al = np.asarray(im.split()[3]).astype('float32'); save(im, 'squid-' + n, [int(v) for v in fit(al)])
    if n.startswith('swim'): continue
    a = np.asarray(Image.open(f).convert('RGB')).astype('float32'); y = 40 - (a[..., 1] + a[..., 2] / 255) / 255 * 160 # the height of what is seen there
    m = np.clip((y - .2) * 2, 0, 1) * (a[..., 0] > 0); m = np.asarray(Image.fromarray((m * 255).astype('uint8')).resize((Q, Q), Image.BOX)).astype('float32') / 255
    x = np.arange(Q)[None] / PX - Q / 2 / PX + CX; m = m * np.clip((x - 6.2) * 1.5, 0, 1) # (its arms past the hull's near side, not its head)
    o = im.copy(); o.putalpha(Image.fromarray((al * m).astype('uint8'))); save(o, 'over-' + n, [int(v) for v in fit(al * m)])
add(OUT, NEW); print({k: os.path.getsize(f'{OUT}/{k}.webp') // 1024 for k in NEW})

"""The Cargo Sub (the Barge, b/cargosub.js look b) and the Troop Sub (the Sledge, b/troopsub.js look c) into the game:
python3 tools/install_subs.py <renders> <../art/sea>. Reads what tools/render_subs.sh renders. Bow to the right; team 0 and 1.
  barge@t, barge-still@t        its hull with an empty hold and no blades; with its engines and lamps off
  barge-some@t, -full@t, -kit@t what lies in the hold: half of it full, all of it, a folded Drop Outpost; barge-off-<...>: by no light
  barge-screws@t                a sheet: its two screws' blades, a quarter of the way to the next blade a picture
  sledge@t, sledge-still@t      its hull without ramp and thrusters; whole, with its engines and lamps off
  sledge-crew@t, -off-crew      six warbots in its berths, by its lights and without
  sledge-stern@t                a sheet: its ramp, closed to down, in thirteen pictures
  sledge-port@t, sledge-star@t  sheets: the thrusters of one side, level to tipped up, in the same thirteen, then four pictures of
                                their turning blades level and four tipped up
  barge-shade, sledge-shade     their soft shadows;  icon-<pike|barge|sledge>@t  small pictures for the panels
Their list goes in art/sea/sea-art.js (sea_list.py), in tiles from the middle; a sheet's ends with its columns and pictures."""
import json, os, re, sys, numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [os.path.join(HERE, 'post', 'ocean'), os.path.join(HERE, 'tools')]
from sub_top import fin
from sea_list import add
D, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2]; NEW = {}
SIZE = {'b': (1.67, 336), 's': (2.1, 400)} # (tiles across a picture's frame, and its pixels in the game)
Q = dict(quality=82, method=6, alpha_quality=85)
def get(name):
    n = SIZE[name[0]][1]; a = np.asarray(fin(D + name)).astype('float32'); a[..., :3] *= a[..., 3:] / 255 # (made smaller with its colour weighted by what's there)
    a = np.stack([np.asarray(Image.fromarray(a[..., c]).resize((n, n), Image.LANCZOS)) for c in range(4)], 2).clip(0, 255)
    k = np.stack([blur(a[..., c]) for c in range(4)], 2); a[..., :3] = (a[..., :3] + .5 * (a[..., :3] - k[..., :3] / np.maximum(k[..., 3:], 1) * a[..., 3:])).clip(0, a[..., 3:]) # (and a touch sharper, as the concept pictures were finished)
    return a
def blur(c): # softened over a pixel or so
    for ax in (0, 1): c = .25 * np.roll(c, 1, ax) + .5 * c + .25 * np.roll(c, -1, ax)
    return c
def pic(p): # colours weighted by what's there, back to a plain picture
    a = np.minimum(p[..., 3:], 255); return Image.fromarray(np.concatenate([np.clip(p[..., :3] / np.maximum(a, 1) * 255, 0, 255), a], 2).round().astype('uint8'), 'RGBA')
def bounds(p, pad=1): ys, xs = np.nonzero(p[..., 3] > 3); n = p.shape[0]; return [max(0, xs.min() - pad), max(0, ys.min() - pad), min(n, xs.max() + 1 + pad), min(n, ys.max() + 1 + pad)]
def note(name, b, t, n, *more): NEW[name] = [round((float(v) / n - .5) * t, 4) for v in b] + list(more)
def save(p, name, k):
    b = bounds(p); pic(p[b[1]:b[3], b[0]:b[2]]).save(f'{OUT}/{name}.webp', **Q); note(name, b, *SIZE[k])
def sheet(ps, name, k, cols, small=1): # (small: its pictures so much smaller than the hull's; each a multiple of 4 across, so the game's half and quarter size copies keep them apart)
    b = bounds(np.maximum.reduce(ps)); w, h = [-(-round(v * small) // 4) * 4 for v in (b[2] - b[0], b[3] - b[1])]; o = np.zeros((h * -(-len(ps) // cols), w * cols, 4), 'float32')
    for i, p in enumerate(ps): y, x = i // cols * h, i % cols * w; o[y:y + h, x:x + w] = np.stack([np.asarray(Image.fromarray(p[b[1]:b[3], b[0]:b[2], c]).resize((w, h), Image.LANCZOS)) for c in range(4)], 2).clip(0, 255)
    pic(o).save(f'{OUT}/{name}.webp', **{**Q, **({'quality': 74, 'alpha_quality': 78} if small < 1 else {})}); note(name, b, *SIZE[k], cols, len(ps))
def box(k, l, t, r, b, soft=2): # a window, tiles from the middle, its edge soft by so many pixels
    T, n = SIZE[k]; m = np.zeros((n, n), 'float32'); q = [max(0, int(round((v / T + .5) * n))) for v in (l, t, r, b)]; m[q[1]:q[3], q[0]:q[2]] = 255
    return np.asarray(Image.fromarray(m.astype('uint8')).filter(ImageFilter.GaussianBlur(soft * .6))).astype('float32')[..., None] / 255
def changed(p, base, lo=3, hi=9, grow=5): # what of p isn't base: its soft outline as a mask
    d = np.abs(p - base).max(2); m = Image.fromarray((np.clip((d - lo) / (hi - lo), 0, 1) * 255).astype('uint8')).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.MaxFilter(grow)).filter(ImageFilter.GaussianBlur(.8))
    return np.asarray(m).astype('float32')[..., None] / 255
def shade(p, name, k, blur=16):
    T, n = SIZE[k]; a = np.asarray(Image.fromarray(np.where(p[..., 3] > 60, p[..., 3], 0).astype('uint8')).resize((512, 512))); big = Image.new('L', (768, 768)); big.paste(Image.fromarray(a), (128, 128))
    im = Image.new('RGBA', big.size, (1, 6, 10, 0)); im.putalpha(big.filter(ImageFilter.GaussianBlur(blur))); im = im.resize((192, 192), Image.LANCZOS); a = np.asarray(im)[..., 3]; ys, xs = np.nonzero(a > 3); b = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]
    im.crop(b).save(f'{OUT}/{name}.webp', **Q); NEW[name] = [round((v / 192 - .5) * T * 1.5, 4) for v in b]
def icon(im, name, w=144):
    b = im.getchannel('A').point(lambda v: 255 * (v > 40)).getbbox(); im = im.crop(b); im.resize((w, round(w * im.height / im.width)), Image.LANCZOS).save(f'{OUT}/{name}.webp', **Q); NEW[name] = [0, 0, w, round(w * im.height / im.width)]
over = lambda p, q: q + p * (1 - q[..., 3:] / 255)

HOLD = box('b', -.612, -.176, .372, .176) # (inside its coamings' lights)
for t in (0, 1):
    hull, still = get(f'b-hull{t}'), get(f'b-still{t}'); save(hull, f'barge@{t}', 'b'); save(still, f'barge-still@{t}', 'b')
    for q in ('some', 'full', 'kit'): p = get(f'b-{q}{t}'); save(p * HOLD * changed(p, hull), f'barge-{q}@{t}', 'b')
    tail = box('b', -.84, -.5, -.63, .5)
    if not t: hull0, spin0 = hull, [get(f'b-spin{k}') for k in range(4)]
    spin = [(hull + p - hull0).clip(0, 255) for p in spin0]; sheet([p * tail * changed(p, hull, 4, 12, 3) for p in spin], f'barge-screws@{t}', 'b', 4)
    if not t:
        shade(still, 'barge-shade', 'b')
        for q in ('some', 'full', 'kit'): p = get(f'b-off-{q}'); save(p * HOLD * changed(p, still), f'barge-off-{q}', 'b')
    icon(pic(over(spin[0], get(f'b-full{t}') * HOLD)), f'icon-barge@{t}')
if os.path.exists(D + 's-off-crew.geom.json'):
    BX, BZ = [-.2 + .94 * x for x in (-2.67, -.35, 1.97)], .94
    berths = sum(box('s', (x - 1.02) / 15 * 2.1, (s * BZ - .74) / 15 * 2.1, (x + 1.02) / 15 * 2.1, (s * BZ + .74) / 15 * 2.1, 1.5) for x in BX for s in (-1, 1)).clip(0, 1)
    for t in (0, 1):
        hull, still = get(f's-hull{t}'), get(f's-still{t}'); save(hull, f'sledge@{t}', 's'); save(still, f'sledge-still@{t}', 's')
        crew = get(f's-crew{t}'); save(crew * berths * changed(crew, hull), f'sledge-crew@{t}', 's')
        if not t: p = get('s-off-crew'); save(p * berths * changed(p, still), 'sledge-off-crew', 's'); shade(still, 'sledge-shade', 's')
        steps = [get(f's-ramp{k:02d}-{t}') for k in range(13)]; diff = [p * changed(p, hull) for p in steps]; pods = [p * changed(p, hull, 12, 26) for p in steps]
        mid = box('s', -1.05, -.37, .9, .37, 1); sheet([p * mid * box('s', -1.05, -.5, -.4, .5, 1) for p in diff], f'sledge-stern@{t}', 's', 7, .8)
        if not t: ends, fans0 = [steps[0], steps[12]], [get(f's-fan{r}{k}') for r in (0, 1) for k in range(4)]
        fans = [(steps[12 * (i > 3)] + p - ends[i > 3]).clip(0, 255) for i, p in enumerate(fans0)]; blades = [p * changed(p, steps[12 * (i > 3)], 4, 12, 3) for i, p in enumerate(fans)]
        for side, win in (('port', box('s', -1.05, -1.05, 1.05, -.37, 1)), ('star', box('s', -1.05, .37, 1.05, 1.05, 1))): sheet([p * win for p in pods + blades], f'sledge-{side}@{t}', 's', 7, .8)
        icon(pic(over(fans[0], crew * berths)), f'icon-sledge@{t}')
for t in (0, 1): # (the Pike's, from its own pictures)
    L = json.loads(re.search(r'= (\{.*\});', open(f'{OUT}/sea-art.js').read(), re.S)[1]); n = 512; im = Image.new('RGBA', (n, n))
    for name in (f'pike-screw0@{t}', f'pike@{t}'): b = L[name]; q = Image.open(f'{OUT}/{name}.webp').convert('RGBA'); im.alpha_composite(q, (round((b[0] / 1.5 + .5) * n), round((b[1] / 1.5 + .5) * n)))
    icon(im, f'icon-pike@{t}')
add(OUT, NEW); kb = {k: os.path.getsize(f'{OUT}/{k}.webp') / 1024 for k in NEW}; print({k: round(v, 1) for k, v in kb.items()}, 'total', round(sum(kb.values())), 'KB')

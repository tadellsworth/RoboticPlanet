"""The Sub Pen (the Slipway, b/subpen.js look a) and the Torpedo Turret (the Twin Tube, b/torpturret.js look a) into the game:
python3 tools/install_pen.py <pen|torp> <renders> <../art/sea>. Reads what tools/render_pen.sh and render_torpturret.sh render.
@0 and @1 the two teams, -off with the lamps out (the same for both, but for pen-under-off, torp-base-off and torp-head-off, each @0 and @1: their paint stays).
  pen-silt, pen-under, pen-over     the silt heaped round it (on the ground, under everything); what lies under the submarines in
                                    its berths; what stands over them
  pen-hull                          a sheet: the hull it is building, in four steps, in the top berth
  pen-flash                         what the welder's flash lights up, to be added
  torp-silt, torp-base              the silt round the emplacement; the emplacement
  torp-head                         a sheet: its head at sixteen headings (0 right, then clockwise from above), its tubes empty
  torp-nose                         a sheet: a torpedo's nose in its tube, about the tube's mouth: heading by heading, tube 0 deep in
                                    it, coming up, loaded, then tube 1
  torp-shade                        a sheet: the head's shadow at the sixteen headings, on the emplacement and on the ground round it
  icon-pen, icon-torp               the two of them whole, for the Build menu and the panels
Their list goes in art/sea/sea-art.js (sea_list.py), in tiles from the middle of what they stand on."""
import math, os, sys, numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [os.path.join(HERE, 'post', 'ocean'), os.path.join(HERE, 'tools')]
from sea_list import add
WHAT, D, OUT, NEW = sys.argv[1], sys.argv[2].rstrip('/') + '/', sys.argv[3], {}
Q = dict(quality=82, method=6, alpha_quality=85)
# a picture here: 0..255, its colours weighted by its alpha
def small(a, n): # to n across, a touch sharper
    a = np.stack([np.asarray(Image.fromarray(a[..., c].astype('float32')).resize((n, n), Image.LANCZOS)) for c in range(4)], 2).clip(0, 255); k = np.stack([soft(a[..., c]) for c in range(4)], 2)
    a[..., :3] = (a[..., :3] + .5 * (a[..., :3] - k[..., :3] / np.maximum(k[..., 3:], 1) * a[..., 3:])).clip(0, a[..., 3:]); return a
def soft(c):
    for ax in (0, 1): c = .25 * np.roll(c, 1, ax) + .5 * c + .25 * np.roll(c, -1, ax)
    return c
def blur(a, px): # one channel, 0..255 (blurred with a margin: nothing comes round the edge)
    m = int(px * 3) + 1; return np.asarray(Image.fromarray(np.pad(a, m).clip(0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(px))).astype('float32')[m:-m, m:-m]
def pic(p): a = p[..., 3:].clip(0, 255); return Image.fromarray(np.concatenate([(p[..., :3] / np.maximum(a, 1) * 255).clip(0, 255), a], 2).round().astype('uint8'), 'RGBA')
def bounds(p, four=False): # what is there, a pixel to spare; `four`: a multiple of four each way, so the game's half and quarter size copies keep a sheet's pictures apart
    ys, xs = np.nonzero(p[..., 3] > 5); b = [xs.min() - 1, ys.min() - 1, xs.max() + 2, ys.max() + 2]
    if four: b[2] += -(b[2] - b[0]) % 4; b[3] += -(b[3] - b[1]) % 4
    return [int(v) for v in b]
def cut(p, b): m = 8; return np.pad(p, ((m, m), (m, m), (0, 0)))[b[1] + m:b[3] + m, b[0] + m:b[2] + m]
def note(name, b, T, n, mid=(.5, .5), *more): NEW[name] = [round((v / n - mid[i % 2]) * T, 4) for i, v in enumerate(b)] + list(more)
def save(p, name, T, mid=(.5, .5), **q): b = bounds(p); pic(cut(p, b)).save(f'{OUT}/{name}.webp', **{**Q, **q}); note(name, b, T, p.shape[0], mid)
def sheet(ps, name, cols, T, mid=(.5, .5), b=None, **q):
    n = ps[0].shape[0]; b = b or bounds(np.maximum.reduce(ps), True); w, h = b[2] - b[0], b[3] - b[1]; o = np.zeros((h * -(-len(ps) // cols), w * cols, 4), 'float32')
    for i, p in enumerate(ps): y, x = i // cols * h, i % cols * w; o[y:y + h, x:x + w] = cut(p, b)
    pic(o).save(f'{OUT}/{name}.webp', **{**Q, **q}); note(name, b, T, n, mid, cols, len(ps))
def icon(ps, name, big=.96, w=192): # whole, in the middle of a square, as the other buildings' small pictures are
    p = ps[0]
    for q in ps[1:]: p = q + p * (1 - q[..., 3:] / 255)
    im = pic(p); im = im.crop(im.getchannel('A').point(lambda v: 255 * (v > 40)).getbbox()); k = w * big / max(im.size); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    o = Image.new('RGBA', (w, w)); o.paste(im, ((w - im.width) // 2, (w - im.height) // 2)); o.save(f'{OUT}/{name}.webp', **Q); NEW[name] = [0, 0, w, w]

def silt(p, T=0): # in the light it's rendered in, which is the sea bed's own, a touch greener; T: fading out before the frame's edge
    p = p * np.array([1.05, 1.08, 1.04, 1]); p[..., :3] = np.minimum(p[..., :3], p[..., 3:])
    if T:
        n = p.shape[0]; y, x = (np.mgrid[0:n, 0:n] + .5) / n * T - T / 2; e = lambda d: np.clip(d / .26, 0, 1) ** 2 * (3 - 2 * np.clip(d / .26, 0, 1)); p = p * (e(1.36 - abs(x)) * e(1.24 - abs(y)))[..., None]
    return p

if WHAT == 'pen':
    from pen_top import layer, flash
    T, N = 2.8, 416 # (tiles across the frame, its pixels in the game: 148 a tile)
    get = lambda n, l, k=N: small(layer(D + n, l) * 255, k); looks = (('@0', '0'), ('@1', '1'), ('-off', 'off')); b = None
    for tag, t in (('@0', '0'), ('@1', '1'), ('-off@0', 'off0'), ('-off@1', 'off1')): save(get(f'both-{t}', 'u'), 'pen-under' + tag, T)
    for tag, t in looks:
        q = 'both-off0' if t == 'off' else f'both-{t}'; save(get(q, 'o'), 'pen-over' + tag, T); save(silt(get(q, 's', 320), T), 'pen-silt' + tag, T, quality=74)
        if t != 'off': icon([layer(D + f'both-{t}', l) * 255 for l in 'uo'], f'icon-pen@{t}')
        H = [get(f'build-{t}', f'h{k}') for k in (1, 2, 3, 4)]; b = b or bounds(np.maximum.reduce(H), True); sheet(H, 'pen-hull' + tag, 1, T, b=b)
    save(small(flash(D + 'build-0') * 255, 208), 'pen-flash', T, quality=72)
else:
    T, N, MID = 1.34933, 184, (.5, .62128) # (the frame, its pixels: 136 a tile; the tile's middle in it)
    raw = lambda n: np.asarray(Image.open(D + n + '.png').convert('RGBA')).astype('float32')
    def lit(n, g): # its glow bloomed over it, as the concept pictures were finished (post/ocean/sub_top.py)
        p, im = raw(n) / 255, Image.open(D + g + '.png').convert('RGB'); s = p.shape[0] / 1024; near = lambda r: np.asarray(im.filter(ImageFilter.GaussianBlur(r))).astype('float32') / 255
        g = near(0); more = (g * .10 + near(4 * s) * .80 + near(13 * s) * .80); a = p[..., 3:]; m = g.max(2, keepdims=True); q = p[..., :3] * a; q = q * (1 - m * .72) + g * a * .72 * 1.06
        return np.concatenate([np.clip(q + more, 0, 1), np.clip(np.maximum(a, more.max(2, keepdims=True) * .95), 0, 1)], 2) * 255
    def flat(n): p = raw(n); p[..., :3] *= p[..., 3:] / 255; return p
    at = lambda k: f'head{k // 4 * 4}.'; heads = {}
    looks = (('@0', '0'), ('@1', '1'), ('-off@0', 'off0'), ('-off@1', 'off1'))
    for tag, t in looks:
        f = (lambda l: lit(l + t, l + t + 'g')) if len(t) < 2 else (lambda l: flat(l + t))
        base = f('base.b-'); save(small(base, N), 'torp-base' + tag, T, MID)
        if t != 'off1': save(silt(small(flat('base.s-' + t), 160)), 'torp-silt' + tag.replace('-off@0', '-off'), T, MID, quality=74)
        heads[t] = [f(f'{at(k)}h{k:02d}-') for k in range(16)]
    sm = {t: [small(p, N) for p in v] for t, v in heads.items()}; b = bounds(np.maximum.reduce(sm['0'] + sm['1']), True)
    for tag, t in looks: sheet(sm[t], 'torp-head' + tag, 4, T, MID, b)
    # the noses, each about its tube's mouth (the place torpAt in js/ocean-pen-ui.js works out too)
    def mouth(k, i):
        e, a, y0, z = math.radians(9), k * math.pi / 8, 3.6, 1.6 if i == 0 else -1.6; x, y = 4.75 * math.cos(e), y0 + 4.75 * math.sin(e)
        return (x * math.cos(a) - z * math.sin(a)) / 10, ((x * math.sin(a) + z * math.cos(a)) * math.sin(math.radians(57)) - y * math.cos(math.radians(57))) / 10
    C, half = 36, 18 / (N / T); o = np.zeros((16 * C, 6 * C, 4), 'float32')
    for k in range(16):
        for i in (0, 1):
            for q in (0, 1, 2):
                p = flat(f'{at(k)}n{k:02d}-{i}{q}'); n = p.shape[0]; mx, my = mouth(k, i); X, Y = (mx / T + MID[0]) * n, (my / T + MID[1]) * n; r = half / T * n
                o[k * C:(k + 1) * C, (i * 3 + q) * C:(i * 3 + q + 1) * C] = np.stack([np.asarray(Image.fromarray(p[..., c]).resize((C, C), Image.LANCZOS, box=(X - r, Y - r, X + r, Y + r))) for c in range(4)], 2).clip(0, 255)
    pic(o).save(f'{OUT}/torp-nose.webp', **Q); NEW['torp-nose'] = [round(v, 4) for v in (-half, -half, half, half)] + [6, 96]
    # the head's shadow: close under it on the emplacement, further off and softer on the ground
    n = raw('base.b-0').shape[0]; u = n / T; pad = int(.3 * u); on = np.pad(raw('base.b-0')[..., 3], pad) / 255; L = []
    for k in range(16):
        a = np.pad(raw(f'{at(k)}h{k:02d}-0')[..., 3], pad); near, far = (np.roll(blur(a, bl * u), (int(dy * u), int(dx * u)), (0, 1)) for dx, dy, bl in ((.024, .065, .03), (.094, .20, .047)))
        s = on * near * .55 + (1 - on) * far * .40; m = s.shape[0]; r = round(m / u * 48); im = np.asarray(Image.fromarray(s).resize((r, r), Image.LANCZOS)).clip(0, 255); L.append(np.stack([im * 0, im * .02, im * .04, im], 2))
    Ts = m / u; sheet(L, 'torp-shade', 4, Ts, tuple((v * T + pad / u) / Ts for v in MID), quality=70)
    for t in ('0', '1'):
        big = lit(f'base.b-{t}', f'base.b-{t}g'); sh = small(np.stack([np.asarray(Image.fromarray(c).resize((m, m))) for c in np.moveaxis(L[2], 2, 0)], 2), m)[pad:pad + n, pad:pad + n]
        icon([big, sh * on[pad:pad + n, pad:pad + n, None], heads[t][2], flat(f'{at(2)}n02-02'), flat(f'{at(2)}n02-12')], f'icon-torp@{t}', .86)
add(OUT, NEW); kb = {k: os.path.getsize(f'{OUT}/{k}.webp') / 1024 for k in NEW}; print({k: round(v, 1) for k, v in kb.items()}, 'total', round(sum(kb.values())), 'KB')

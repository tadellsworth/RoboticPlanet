"""The landmarks of nature, drawn as photographs of real places (js/landmarks.js, ART_GUIDE "Batch 32"): the Long Falls, the Clock Geyser, the
Stone Forest, the Ring Shard Spire (solid shapes, traced by trace.c), Glass Lake and Silent Crater.

usage: python3 nature/landmarks.py <out> [name ...] [spp=64] [size=1.0] [day]      pictures and a sheet of them on their ground
       python3 nature/landmarks.py install <out> [name ...]                       into ../art as WebP, within MOST bytes
names: falls geyser pillar-1 ... pillar-6 spire lake crater.   size: a share of full size, for a quick look.

One trace gives the light of the sky and of the sun at three hours apart; HOURS mixes them (their colours only touched: the rest
comes with the next step), and each hour is then brought to the light the game puts on the ground at that hour (GRADE: post/tod_post.py's), so a landmark lies in the same light as what is round it.
"""
import ctypes, os, subprocess, sys, time
import numpy as np
import flat
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__)); ART = os.path.join(HERE, '..', '..', 'art')
F = np.ctypeslib.ndpointer(np.float32, flags='C')
HOURS = {  # sun: which of the three, colour and strength; sky: colour and strength
    'day': (0, (1.0, 0.93, 0.80), 2.75, (0.70, 0.82, 1.0), 0.80), 'morning': (1, (1.0, 0.90, 0.80), 2.7, (0.84, 0.90, 1.0), 0.80),
    'evening': (2, (1.0, 0.82, 0.62), 2.8, (0.78, 0.82, 1.0), 0.66), 'night': (0, (0.88, 0.96, 1.06), 2.2, (0.88, 0.94, 1.0), 0.95)}
GRADE = {'morning': ((1.0, 0.85, 0.79), (0.06, 0.05, 0.09)), 'evening': ((0.92, 0.64, 0.5), (0.01, 0, 0.02)), 'night': ((0.19, 0.23, 0.37), (0.008, 0.01, 0.025))}

# name: scene, parameters, canvas px, tiles across, anchor, box low, box high, light the ground throws up, slant
P = {
    'falls': dict(sc=0, par=[], px=512, scale=4.3141, anchor=(0.5, 0.62), lo=(-1.75, -1.25, -0.05), hi=(1.75, 0.70, 2.0), gc=(0.07, 0.10, 0.07)),
    'geyser': dict(sc=1, par=[], px=512, scale=4.0193, anchor=(0.5, 0.58), lo=(-1.95, -1.95, -0.30), hi=(1.95, 1.65, 0.85), gc=(0.36, 0.29, 0.20), moon=0.8),
    'pillar-1': dict(sc=2, par=[2.15, 0.225, 0.00, 11, 0.03, 0], px=384, scale=3.5716, anchor=(0.5, 0.58), lo=(-0.62, -0.62, -0.03), hi=(0.66, 0.64, 2.32), gc=(0.36, 0.21, 0.11), shade=0.82, exp=1.18, moon=1.1, dusk=1.2),
    'pillar-2': dict(sc=2, par=[1.68, 0.275, 0.03, 23, -0.04, 0], px=384, scale=3.5716, anchor=(0.5, 0.58), lo=(-0.62, -0.62, -0.03), hi=(0.66, 0.64, 1.88), gc=(0.36, 0.21, 0.11), shade=0.82, exp=1.18, moon=1.1, dusk=1.2),
    'pillar-3': dict(sc=2, par=[1.58, 0.185, 0.13, 37, 0.02, 0], px=384, scale=3.5716, anchor=(0.5, 0.58), lo=(-0.62, -0.62, -0.03), hi=(0.66, 0.64, 1.78), gc=(0.36, 0.21, 0.11), shade=0.82, exp=1.18, moon=1.1, dusk=1.2),
    'pillar-4': dict(sc=2, par=[0.95, 0.270, 0.00, 55, 0.02, 1], px=384, scale=3.5716, anchor=(0.5, 0.58), lo=(-0.62, -0.62, -0.03), hi=(0.66, 0.64, 1.35), gc=(0.36, 0.21, 0.11), shade=0.82, exp=1.18, moon=1.1, dusk=1.2),
    'pillar-5': dict(sc=2, par=[1.86, 0.205, 0.02, 64, 0.13, 0], px=384, scale=3.5716, anchor=(0.5, 0.58), lo=(-0.62, -0.62, -0.03), hi=(0.66, 0.64, 2.05), gc=(0.36, 0.21, 0.11), shade=0.82, exp=1.18, moon=1.1, dusk=1.2),
    'pillar-6': dict(sc=2, par=[1.98, 0.180, 0.03, 78, -0.03, 2], px=384, scale=3.5716, anchor=(0.5, 0.58), lo=(-0.62, -0.62, -0.03), hi=(0.66, 0.64, 2.16), gc=(0.36, 0.21, 0.11), shade=0.82, exp=1.18, moon=1.1, dusk=1.2),
    'spire': dict(sc=3, par=[], px=768, scale=5.5432, anchor=(0.46, 0.66), lo=(-1.95, -1.75, -0.05), hi=(1.95, 1.75, 4.40), gc=(0.05, 0.045, 0.04), pitch=0.017, shade=0.85),
}


def lib():
    so = os.path.join(HERE, 'trace.so'); src = [os.path.join(HERE, f) for f in ('trace.c', 'scenes.h')]
    if not os.path.exists(so) or any(os.path.getmtime(s) > os.path.getmtime(so) for s in src):
        subprocess.check_call(['gcc', '-O3', '-march=native', '-ffast-math', '-shared', '-fPIC', '-fopenmp', src[0], '-o', f'{so}.{os.getpid()}', '-lm']); os.replace(f'{so}.{os.getpid()}', so)   # (a run under way keeps the one it has)
    L = ctypes.CDLL(so); L.setup.argtypes = [ctypes.c_int, F, ctypes.c_int, F, F, ctypes.c_float, ctypes.c_float, F]
    L.render.argtypes = [ctypes.c_int, ctypes.c_int] + [ctypes.c_float] * 3 + [ctypes.c_int, ctypes.c_int, F]; return L


def f32(*a): return np.ascontiguousarray(np.array(a, np.float32).ravel())
def srgb(x): x = np.clip(x, 0, 1); return np.where(x <= 0.0031308, 12.92 * x, 1.055 * x ** (1 / 2.4) - 0.055)
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def tone(x, e=1.0):
    """Light to picture: straight in the darks, a soft shoulder, so that white water keeps its shape."""
    x = np.maximum(x, 0) * e; k = 0.62; return srgb(np.where(x < k, x, k + (1 - k) * (1 - np.exp(-(x - k) / (1 - k)))))


def trace(name, spp, size):
    p = P[name]; n = int(round(p['px'] * size)); ppt = n / p['scale']; L = lib(); t = time.time()
    par = f32(*(p['par'] or [0])); pitch = p.get('pitch', 1.6 * p['scale'] / p['px'])
    L.setup(p['sc'], par, len(par), f32(*p['lo']), f32(*p['hi']), pitch, p.get('k', 0.6494), f32(*p['gc']))
    t1 = time.time(); o = np.zeros((n, n, L.nout()), np.float32)
    L.render(n, n, ppt, -p['anchor'][0] * p['scale'], -p['anchor'][1] * p['scale'], spp, 7, o)
    print(f'{name}: grid {t1 - t:.0f} s, light {time.time() - t1:.0f} s', flush=True); return o


def picture(o, hour, p):
    """One hour's picture (0 to 1, straight alpha)."""
    s, sc, sk, yc, yk = HOURS[hour]; a = o[..., 0]; ex = p.get('exp', 1.0)
    lit = o[..., 5 + 3 * s:8 + 3 * s] * np.array(sc) * sk + o[..., 2:5] * np.array(yc) * yk; em = o[..., 14:17] * p.get('em', {}).get(hour, 0)
    col = tone((lit + em) / np.maximum(a, 1e-4)[..., None], ex * 0.60)
    if hour == 'night' and p.get('moon'):   # the moon on what faces it, faint and blue, as on the map's cliffs
        ml = o[..., 5:8].mean(-1) / np.maximum(a, 1e-4); ml = np.clip(ml / np.percentile(ml[a > 0.5], 96), 0, 1.3); col = np.concatenate([col, ml[..., None]], -1)
    g = o[..., 17]; sun = SZ[s] * sk * np.mean(sc); sky = yk * np.mean(yc); left = (o[..., 19 + s] * sun + o[..., 18] * sky) / np.maximum(g, 1e-4) / (sun + sky)
    sh, sg = np.clip(1 - left, 0, 1) * g, 1.3 * a.shape[0] / 384; sh = np.minimum(ndimage.gaussian_filter(sh, sg) / np.maximum(ndimage.gaussian_filter(g, sg), 1e-3), 1) * g   # (its grain smoothed out: grain in what is see-through costs bytes)
    return col, a, sh


SZ = [15 / np.sqrt(49 + 42.25 + 225), 10.5 / np.sqrt(196 + 25 + 110.25), 8.2 / np.sqrt(196 + 16 + 67.24)]


def compose(o, hour, p, shade=0.62, day=None, extra=None):
    """The picture with its shadow, in that hour's light on the ground. extra(col, alpha, shadow, hour, p): a scene's own finish."""
    col, a, sh = picture(o, hour, p); ml = col[..., 3:]; col = col[..., :3]
    if extra: col, a, sh = extra(col, a, sh, hour, p)
    shade *= p.get('shade', 1)
    if hour != 'day':
        m, b = (np.array(v) for v in GRADE[hour]); w = (a * (a > 0.5))[..., None]; want = ((day[0] * m + b) * w).sum((0, 1)) / w.sum() * (p.get('dusk', 1) if hour == 'night' else 1)
        for _ in range(4): col = np.clip(col, 0, 1) ** 1.0 * (want / np.maximum(((np.clip(col, 0, 1)) * w).sum((0, 1)) / w.sum(), 1e-4))
        if ml.shape[-1]: col = col + p['moon'] * ml ** 1.5 * np.array((0.046, 0.060, 0.088))
        col = np.clip(col, 0, 1)
    n = a.shape[0]; v = (np.arange(n) + 0.5) / n; w = smooth(0, 0.14, v) * smooth(0, 0.14, 1 - v); sh = sh * w * w[:, None]   # (a long shadow thins out before the canvas ends)
    sh = np.clip(sh * shade * {'day': 1, 'morning': 0.95, 'evening': 0.95, 'night': 0.8}[hour], 0, 1) * (1 - a)
    A = a + sh; ink = np.array({'day': (0.05, 0.045, 0.05), 'night': (0.01, 0.012, 0.03)}.get(hour, (0.05, 0.035, 0.05)))
    rgb = (col * a[..., None] + ink * sh[..., None]) / np.maximum(A, 1e-4)[..., None]
    return np.concatenate([rgb, A[..., None]], -1), (col, a)


def grain(n, f, seed, o=4):
    """Soft noise over n x n pixels, f waves across, about -1 to 1."""
    r = np.random.default_rng(seed); z = np.zeros((n, n)); a = 1.0
    for k in range(o):
        m = int(f * 2 ** k) + 3; z += a * ndimage.zoom(r.uniform(-1, 1, (m, m)), n / m, order=3)[:n, :n]; a *= 0.5
    return z


def xy(n, p): s, (ax, ay) = p['scale'], p['anchor']; v = (np.arange(n) + 0.5) / n; return (v - ax) * s, ((v - ay) * s)[:, None]


def falls_extra(col, a, sh, hour, p):
    """The spray that hangs where the water lands; and no shadow on the map's own rock behind (it stands as high). Where it thins out into that rock, and in the finest grain, a touch softer:
    nobody sees it at 110 px a tile, and it saves a quarter of the file."""
    a = np.where(ndimage.binary_erosion(a < 0.92), ndimage.gaussian_filter(a, 1.2), a); col = ndimage.gaussian_filter(col, (0.45, 0.45, 0))
    n = a.shape[0]; x, y = xy(n, p); sh = sh * smooth(-0.55, 0.0, y)
    q = grain(n, 14, 5); u, v = (x - 0.05 + 0.05 * q) / 0.62, (y + 0.02 + 0.05 * grain(n, 14, 6)) / np.where(y < 0, 0.42, 0.26)
    m = np.clip(0.80 * np.exp(-(u * u + v * v)) * (0.85 + 0.38 * grain(n, 9, 7)) + 0.35 * np.exp(-(((x + 0.9) / 0.2) ** 2 + ((y - 0.02) / 0.2) ** 2)), 0, 0.85)
    c = np.array((0.90, 0.935, 0.935)); A = m + a * (1 - m); col = (c * m[..., None] + col * (a * (1 - m))[..., None]) / np.maximum(A, 1e-4)[..., None]
    return col, A, sh * (1 - m)


def flow(o, n):
    """Where water falls, as a mask (white, its alpha how much): the game runs its moving threads through it (lmFallsRun, js/landmarks.js)."""
    m = np.asarray(Image.fromarray(np.clip(o[..., 1], 0, 1).astype(np.float32)).resize((n, n), Image.BOX)); m = ndimage.gaussian_filter(m, 0.7)
    return img(np.concatenate([np.ones((n, n, 3)), m[..., None]], -1))


def glow(o, p):
    """Its own light alone, laid over the picture by the game after dark (added to it): the crystals, what they throw on the rock, the haze round them."""
    e = np.maximum(o[..., 14:17], 0); n = e.shape[0]; x, y = xy(n, p); lum = e.max(-1, keepdims=True); e = e * (1 + 2.2 * np.exp(-lum * 5))   # (what is thrown on the rock, brought up: the eye opens to it)
    foot = np.exp(-(((x - 0.05) / 1.9) ** 2 + ((y - 0.15) / 1.7) ** 2)); e = e + (o[..., 2:5].mean(-1) * foot * 0.50)[..., None] * np.array((0.50, 0.34, 0.92))   # (the light pool the game lays on the ground round it goes on over its rubble)
    e = e + sum(k * ndimage.gaussian_filter(e, (n * s, n * s, 0)) for s, k in ((0.006, 0.40), (0.022, 0.35), (0.055, 0.30)))
    v = np.arange(n) / n; w = smooth(0, 0.06, v) * smooth(0, 0.06, 1 - v); e *= (w[:, None] * w[None])[..., None]; c = srgb(1 - np.exp(-0.80 * e)); t = c.max(-1); r = max(3, n // 80); a = np.minimum(1, np.maximum(ndimage.gaussian_filter(ndimage.maximum_filter(t, 2 * r + 1), r * 0.5), t)); a = np.where(a < 0.010, 0, a)   # (its see-through part smooth, all its detail in the colour: that packs small)
    return img(np.concatenate([c / np.maximum(a, 1e-3)[..., None], a[..., None]], -1))


EXTRA = {'falls': falls_extra}


def img(x): return Image.fromarray((np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')


MOST = {'falls': 19000, 'falls-flow': 5000, 'geyser': 28000, **{f'pillar-{k}': 7400 for k in range(1, 7)}, 'spire': 62000, 'spire-glow': 60000, 'lake': 76000, 'crater': 44000}   # bytes
SOFT = {'crater': 8, 'falls': 10, 'geyser': 8, **{f'pillar-{k}': 8 for k in range(1, 7)}}


def webp(src, dst, most, soft=4):
    """src as WebP in dst, as good as its size limit allows. soft: the steps in which what is see-through is kept (4: 64 of them, 8: 32), rounded here and
    then packed without loss: smaller than cwebp's own -alpha_q at the same fineness, whose 16 steps or fewer (70 and below) show as rings in soft light and
    shadow. Stops at a picture that its canvas cuts off."""
    p = np.asarray(Image.open(src).convert('RGBA')).copy(); a = p[..., 3]; e = max(a[0].max(), a[-1].max(), a[:, 0].max(), a[:, -1].max()); assert e <= 4, f'{src}: cut off by the edge of its canvas (alpha {e} there)'
    a[:] = np.where(a > 243, 255, np.where(a < 5, 0, np.minimum(252, np.round(a / soft) * soft))); os.makedirs(os.path.dirname(dst), exist_ok=True); lo, hi, tmp = 30, 90, f'{src}.{os.getpid()}.tmp.png'; Image.fromarray(p).save(tmp)
    def go(q): subprocess.check_call(['cwebp', '-quiet', '-q', str(q), '-alpha_q', '100', '-alpha_filter', 'best', '-m', '6', '-sharp_yuv', tmp, '-o', dst]); return os.path.getsize(dst)
    if go(hi) > most:
        while hi - lo > 1:
            m = (lo + hi) // 2
            if go(m) > most: hi = m
            else: lo = m
        go(lo); hi = lo
    os.remove(tmp); return hi, os.path.getsize(dst)


def install(out, names):
    for n in names:
        for h in ('day', 'morning', 'evening', 'night', 'glow', 'flow'):
            src = f'{out}/{n}' + ('' if h == 'day' else '-' + h) + '.png'; key = f'lm-{n}' + ('-' + h if h in ('glow', 'flow') else '')
            if os.path.exists(src): print(key, h, webp(src, os.path.join(ART, *(['tod', h] if h in GRADE else []), 'landmarks', key + '.webp'), MOST.get(key[3:], 20000), SOFT.get(key[3:], 4)))


if __name__ == '__main__':
    if sys.argv[1] == 'install': install(sys.argv[2], sys.argv[3:] or list(P) + ['lake', 'crater']); sys.exit()
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); args = sys.argv[2:]; opt = dict(a.split('=') for a in args if '=' in a); names = [a for a in args if '=' not in a and a != 'day'] or list(P) + ['lake', 'crater']
    for name in names:
        if name not in P: img({'lake': flat.lake, 'crater': flat.crater}[name]()).save(f'{out}/{name}.png'); continue   # (flat in the ground: by day only)
        p = P[name]; o = trace(name, int(opt.get('spp', 64)), float(opt.get('size', 1))); np.save(f'{out}/{name}.npy', o)
        if name == 'falls': flow(o, 256).save(f'{out}/falls-flow.png')
        if name == 'spire': glow(o, p).save(f'{out}/spire-glow.png')
        d, day = compose(o, 'day', p, extra=EXTRA.get(name)); img(d).save(f'{out}/{name}.png')
        if 'day' not in args:
            for h in ('morning', 'evening', 'night'): img(compose(o, h, p, day=day, extra=EXTRA.get(name))[0]).save(f'{out}/{name}-{h}.png')

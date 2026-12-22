# Ithaca I's coasts, ice and territories from its shape (shape.py), in any window of the globe. Used by land.py (mountains and
# rivers) and paint.py (the picture). Everything comes from fixed seeds.
import os, ctypes, subprocess, numpy as np
from numpy.ctypeslib import ndpointer as nd_
from scipy import ndimage as nd
import shape as SH
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')                      # (what each step leaves for the next; not in the repository)
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
os.makedirs(OUT, exist_ok=True)
def lib():
    c, so = os.path.join(HERE, 'planet.c'), os.path.join(OUT, 'libplanet.so')
    if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(c):
        subprocess.check_call(['gcc', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-shared', '-fPIC', c, '-o', so, '-lm'])
    return ctypes.CDLL(so)
L = lib()
F = nd_(np.float32, flags='C'); B = nd_(np.uint8, flags='C'); I = nd_(np.int32, flags='C')
ci, cf, cl_ = ctypes.c_int, ctypes.c_float, ctypes.c_long
L.noise.argtypes = [cl_, F, F, F, cf, ci, cf, cf, ci, ci, F]; L.chain.argtypes = [cl_, F, F, F, ci, F, F, F, F, F]
L.samp.argtypes = [cl_, F, ci, ci, F, F, F]
L.erode.argtypes = [ci, ci, F, F, F, F, B, ci, F, F, cf, ci, cf, ci, ctypes.c_void_p]
L.flow.argtypes = [ci, ci, F, F, B, ci, F, F, ci, ctypes.c_void_p, F, I, F]
L.sky.argtypes = [ci, ci, F, ci, ci, F, F]; L.shadow.argtypes = [ci, ci, F, ci, ci, F, cf, cf, cf, cf, F]
f4 = lambda a: np.ascontiguousarray(a, np.float32)
def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def vec(lo, la):
    lo, la = np.radians(lo), np.radians(la); return np.stack([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)], -1)

class Win:
    """A window of the globe: lon0..lon0+dl*W, lat0 down, cells dl degrees. The whole planet: Win.globe(W)."""
    def __init__(s, lon0, lat0, dl, W, H, wrap=False, merc=False):
        s.lon0, s.lat0, s.dl, s.W, s.H, s.wrap = lon0, lat0, dl, W, H, wrap
        s.lon = lon0 + (np.arange(W) + .5) * dl; s.lat = lat0 - (np.arange(H) + .5) * dl; s.merc = merc
        if merc: s.y0 = np.degrees(np.arctanh(np.sin(np.radians(lat0)))); s.lat = np.degrees(np.arcsin(np.tanh(np.radians(s.y0 - (np.arange(H) + .5) * dl))))
        LO, LA = np.meshgrid(s.lon, s.lat); P = vec(LO, LA)
        s.X, s.Y, s.Z = (f4(P[..., k]) for k in range(3)); s.LA = f4(LA); s.LO = f4(LO)
        s.cl = f4(np.maximum(np.cos(np.radians(s.lat)), .05))
        s.cx = f4(dl * np.maximum(np.cos(np.radians(s.lat)), .12)); s.cy = s.cx if merc else f4(np.full(H, dl))   # (a cell, east and north, degrees)
        s.mode = ('nearest', 'wrap') if wrap else 'nearest'
    @staticmethod
    def globe(W): return Win(-180, 90, 360 / W, W, W // 2, True)
    @staticmethod
    def square(W):
        """The planet between the caps on a grid of square cells (Mercator), for the rivers: they lean no way at any latitude."""
        dl = 360 / W; H = int(2 * np.degrees(np.arctanh(np.sin(np.radians(78.)))) / dl); return Win(-180, 78., dl, W, H, True, True)
    def row(s, lat):
        return ((s.y0 - np.degrees(np.arctanh(np.sin(np.radians(np.clip(lat, -80, 80)))))) if s.merc else (s.lat0 - lat)) / s.dl - .5
    def noise(s, f, oct=5, gain=.5, lac=2.03, seed=1, mode=0, at=None):
        x, y, z = at if at is not None else (s.X, s.Y, s.Z)
        out = np.empty_like(x); L.noise(x.size, x, y, z, f, oct, gain, lac, seed, mode, out); return out
    def warp(s, amps, seed):
        """The points pushed about by noise: amps [(degrees, frequency, octaves)]."""
        d = [np.zeros_like(s.X) for _ in range(3)]
        for q, (a, f, o) in enumerate(amps):
            for k in range(3): d[k] += np.radians(a) * 1.8 * s.noise(f, o, seed=seed + 10 * q + k)
        x, y, z = s.X + d[0], s.Y + d[1], s.Z + d[2]; n = np.sqrt(x * x + y * y + z * z)
        return f4(x / n), f4(y / n), f4(z / n)
    def take(s, img, at=None):
        """A whole-planet picture (rows north to south) read at this window's points (or at pushed ones)."""
        H, W = img.shape
        if at is None: lo, la = s.LO, s.LA
        else: lo = np.degrees(np.arctan2(at[1], at[0])); la = np.degrees(np.arcsin(np.clip(at[2], -1, 1)))
        out = np.empty_like(s.X)
        L.samp(out.size, f4(img), W, H, f4((lo + 180) / 360 * W - .5), f4((90 - la) / 180 * H - .5), out); return out
    def blur(s, a, deg): return nd.gaussian_filter(a, deg / s.dl, mode=s.mode)

def chain_pts(ch):
    P = []
    for k in range(len(ch) - 1 or 1):
        a = ch[k]; b = ch[min(k + 1, len(ch) - 1)]; va, vb = vec(*a[:2]), vec(*b[:2])
        n = max(2, int(np.degrees(np.arccos(np.clip(va @ vb, -1, 1))) / .6)) if len(ch) > 1 else 1
        for t in np.linspace(0, 1, n):
            v = va + (vb - va) * t; v /= np.linalg.norm(v); P.append((*v, a[2] + (b[2] - a[2]) * t))
    return np.array(P, np.float32)
def chain_field(w, chains):
    out = np.full_like(w.X, -999.)
    for ch in chains:
        p = chain_pts(ch); o = np.empty_like(w.X); L.chain(w.X.size, w.X, w.Y, w.Z, len(p), *(np.ascontiguousarray(p[:, k]) for k in range(4)), o)
        np.maximum(out, o, out)
    return out
def smax(a, b, k): h = np.clip(.5 + .5 * (a - b) / k, 0, 1); return b + (a - b) * h + k * h * (1 - h)

POLAR = {SH.IX['northcap'], SH.IX['southcap']}; SHOALS = {SH.IX['palmkeys'], SH.IX['lantern']}
LANDT = [i for i in range(25) if i not in POLAR]

class Shape:
    """The shape's fields on a 1024 x 512 globe, before the noise: S (each territory), base (land > 0), isle, shoal, keys, gap."""
    n = 1   # (part of every seed: the shape was the first of three)
    def __init__(s):
        import first_shape as F1
        D = s.D = SH.SHAPE; w = Win.globe(1024); fn = os.path.join(OUT, 'first.npz')
        if not os.path.exists(fn):
            F1.calibrate(); S, g0 = F1.fields(*(a.astype(float) for a in (w.X, w.Y, w.Z))); np.savez(fn, S=S.astype(np.float32), g0=g0.astype(np.float32))
        z = np.load(fn); s.S = (z['S'] + 1) * 24; base = z['g0'] * 24
        for q in POLAR: s.S[q] = -999
        # the Shoals are only islets: their sea is kept clear of everyone else's land
        for k, ch in D['own'].items(): s.S[SH.IX[k]] = np.maximum(s.S[SH.IX[k]], chain_field(w, ch))
        for k, b in D['bias'].items(): s.S[SH.IX[k]] += b
        # the straits: how far inside its own continent each spot is, against the nearest other one (degrees)
        G = {'W': range(0, 9), 'M': range(9, 14), 'E': [16, 17, 18, 19, 20, 23, 24]}
        C0 = np.stack([np.max([s.S[i] for i in v], 0) for v in G.values()]); C = np.sort(C0, 0)
        s.C = C0.astype(np.float32); s.gap = (C[-1] - C[-2]) / 2
        neck = chain_field(w, D['neck']); s.gap = np.where(neck > -4, s.gap + 6 * sstep(-4, 0, neck), s.gap)
        s.keys = chain_field(w, D['keys'])
        s.shoal = np.maximum(s.S[SH.IX['palmkeys']], s.S[SH.IX['lantern']])
        oth = np.max([s.S[i] for i in LANDT if i not in SHOALS], 0); base = np.where(s.shoal > oth, np.minimum(base, oth), base)
        for ch in D['add']: base = smax(base, chain_field(w, [ch]), 3.)
        cut = chain_field(w, D['carve'])
        s.base = -smax(-base, cut, 2.5); s.isle = chain_field(w, D['isles'])
        s.off = 0.

COAST_WARP = [(5.0, 2.2, 2), (3.3, 5.6, 3), (1.1, 18, 3)]
FINE_WARP = [(.30, 60, 4)]
def lay(w, sh):
    """Coast, ice and territories in a window: g (degrees inside the coast, > 0 land), ice (> 0 in the caps), tid (-1 sea)."""
    at = w.warp(COAST_WARP + FINE_WARP, 40 + sh.n)
    rough = sstep(-.35, .45, w.noise(3.1, 3, seed=70 + sh.n))                      # (some coasts broken, some smooth)
    fj = sstep(44, 60, np.abs(w.LA)); rough = np.maximum(rough, fj * .9)
    n1 = w.noise(16, 7, .56, seed=80 + sh.n); n2 = w.noise(7, 4, seed=85 + sh.n)
    rid = w.noise(26, 5, seed=88 + sh.n, mode=1)
    base = w.take(sh.base, at) + sh.off
    g = base + 2.1 * n2 + (1.0 + 2.6 * rough) * n1 - 2.6 * rough * fj * sstep(.45, .85, rid) * np.exp(-np.abs(base) / 4)
    isl = w.take(sh.isle, at) + 1.9 * n1 + .8 * n2; g = np.maximum(g, isl)
    g = np.minimum(g, (w.take(sh.gap, at) - 1.7 - 1.3 * sstep(-.2, .5, n2)) * 1.3 + 1.2 * n1)   # the straits between continents stay open
    # the Shoals: reefs and keys where the noise stands high, within their two circles
    k = w.noise(19, 6, .55, seed=95 + sh.n); sf = w.take(sh.shoal, at)
    key = np.maximum(np.minimum((k - .10) * 9, (sf - 1.) * .5), w.take(sh.keys, at) - .6 + 3.6 * n1 + 1.8 * n2)
    g = np.where(sf > -2.5, np.minimum(g, -sf * .8 - .4 + 1.2 * n1), g); g = np.maximum(g, key)
    # the caps: the edge breaks into bays, tongues and shelves
    la = np.abs(w.LA); c1 = w.noise(2.9, 3, seed=130 + sh.n, at=at); c2 = w.noise(9, 6, .55, seed=134 + sh.n, at=at)
    ice = la - 73 + 17 * c1 + 9 * c2 + 2 * n1
    # territories
    bw = w.warp([(2.6, 3.2, 3), (.8, 13, 3)], 60 + sh.n)
    cont = np.argmax([w.take(c, at) for c in sh.C], 0); isk = ((key >= g - 1e-6) & (key > 0)) | (sf > .2)   # (which continent's land it is; the keys')
    best = np.full_like(w.X, -1e9); tid = np.full(w.X.shape, -1, np.int16)
    for i in LANDT:
        ok = isk if i in SHOALS else ~isk & (cont == (0 if i < 9 else 1 if i < 14 else 2))
        v = w.take(sh.S[i], bw); m = ok & (v > best); best[m] = v[m]; tid[m] = i
    near = tid.copy()
    tid[g <= 0] = -1
    tid[(ice > 0) & (w.LA > 0)] = SH.IX['northcap']; tid[(ice > 0) & (w.LA < 0)] = SH.IX['southcap']
    return dict(g=g, ice=ice, tid=tid, near=near, base=base, n1=n1, key=key)

def calibrate(sh, goal=.652):
    w = Win.globe(512); lo, hi = -8., 8.
    wt = np.cos(np.radians(w.LA))
    for _ in range(11):
        sh.off = (lo + hi) / 2; q = lay(w, sh); a = ((q['tid'] >= 0) * wt).sum() / wt.sum()
        if a > goal: hi = sh.off
        else: lo = sh.off
    return a

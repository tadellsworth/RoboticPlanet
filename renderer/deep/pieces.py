"""The deep's standing pieces, built from roots, stone, earth and Crystal: the Crystal and the robot parts rendered by march.c, the mound and the pillars by relief.c.
Build those two first, as their first lines say.

  mound out, then mound_show out, then mound_save out      pillar out 1 [1 2 3 4: which]      crystal out 1 <1 or 2> <from> <to> (a strip, 0 to 1), then crystal_save out

usage: python3 pieces.py <mound|pillar|heap|crystal|parts> <outdir> [quality]    (quality: the share of full size, 0.3 for a quick look)
Writes <piece>.webp (lit from the top left) and <piece>-glow.webp (its own light, to be added) into outdir.
"""
import ctypes, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__)); NF = 32
lib = ctypes.CDLL(os.path.join(HERE, 'march.so')); F = np.ctypeslib.ndpointer(np.float32, flags='C'); I = np.ctypeslib.ndpointer(np.int32, flags='C')
lib.dome.restype = ctypes.c_float; lib.dome.argtypes = [F, ctypes.c_int] + [ctypes.c_float] * 4
lib.cells.argtypes = [F, ctypes.c_int, F, I, ctypes.c_float, ctypes.c_float, I, ctypes.c_void_p]
lib.render.argtypes = [F, ctypes.c_int, I, I, F, I, ctypes.c_float, ctypes.c_float, ctypes.c_int, ctypes.c_int] + [ctypes.c_float] * 4 + [ctypes.c_int, ctypes.c_float, ctypes.c_float, F, F, F, F]
import time; T0 = time.time(); say = lambda *a: print(f'{time.time() - T0:.1f}s', f'{time.process_time():.1f}s cpu', *a, flush=True)
TAU = 2 * np.pi
ROOT, RESIN, ROCK, XTAL, METAL, STONE, EARTH = 1, 3, 0, 2, 4, 5, 7


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


class Scene:
    def __init__(self): self.p = []

    def add(self, kind, mat, col, v, glow=0.0, seed=0.0, extra=0.0):
        f = np.zeros(NF, np.float32); f[0] = kind; f[1] = mat; f[2:5] = col; f[5] = glow; f[6] = seed; f[7] = extra; f[8:8 + len(v)] = v; self.p.append(f)

    def tube(self, pts, rad, mat=ROOT, col=(0.055, 0.036, 0.075), glow=1.0, seed=0.0, ls=1.0, group=0.0):
        pts = np.asarray(pts, float); rad = np.broadcast_to(np.asarray(rad, float), len(pts)); s = 0.0
        t = np.diff(pts, axis=0); n = np.cross(t[0], [0, 0, 1.0]); n = n if np.linalg.norm(n) > 1e-6 else np.array([1.0, 0, 0]); n = np.cross(n, t[0]); n /= np.linalg.norm(n)
        for i in range(len(pts) - 1):
            d = t[i] / (np.linalg.norm(t[i]) + 1e-9); n = n - d * (n @ d); n /= np.linalg.norm(n) + 1e-9; L = np.linalg.norm(t[i])
            self.add(0, mat, col, [*pts[i], rad[i], *pts[i + 1], rad[i + 1], *n, s * ls, (s + L) * ls], glow, seed, group); s += L

    def ell(self, c, r, mat, col, glow=0.0, seed=0.0): self.add(1, mat, col, [*c, *r], glow, seed)

    def prism(self, b, ax, r, L, tip=0.3, roll=0.0, foot=1.0, glow=1.0, seed=0.0): ax = np.asarray(ax, float); ax /= np.linalg.norm(ax); self.add(2, XTAL, (0.3, 0.24, 0.5), [*b, *ax, r, L, tip, roll, foot, np.cos(roll), np.sin(roll)], glow, seed)

    def box(self, c, h, rnd, col, turn=0.0, lean=0.0, spec=0.6, glow=0.0, seed=0.0): self.add(3, METAL, col, [*c, *h, rnd, turn, lean], glow, seed, spec)

    def cyl(self, c, ax, r, hh, rnd, col, bore=0.0, spec=0.6, glow=0.0, seed=0.0): ax = np.asarray(ax, float); ax /= np.linalg.norm(ax); self.add(4, METAL, col, [*c, *ax, r, hh, rnd, bore], glow, seed, spec)

    def arr(self): return np.ascontiguousarray(np.stack(self.p), np.float32)


def spline(P, n):
    P = np.asarray(P, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); m = len(P) - 3; out = []
    for u in np.linspace(0, m, n):
        i = min(int(u), m - 1); t = u - i; a, b, c, d = P[i:i + 4]; out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)


def render(S, box, px, ztop, ground=1, cell=0.25, margin=0.2, kr=0.05, kd=0.5, lights=(1, 1, 1), ss=2, key=(-0.42, -0.46, 0.78), up=0.0):
    """box: x0, y0, x1, y1 on the map. Returns lit rgb (linear), alpha, glow rgb, position, ground info; at px a tile."""
    A = S.arr(); x0, y0, x1, y1 = box; k = 0.6494
    ext = []                                                    # the grid's reach: every prim, roughly
    for f in A:
        t = int(f[0])
        if t == 0: ext += [f[8:11] - f[11], f[8:11] + f[11], f[12:15] - f[15], f[12:15] + f[15]]
        elif t == 1: ext += [f[8:11] - f[11:14], f[8:11] + f[11:14]]
        elif t == 2: ext += [f[8:11] - f[14], f[8:11] + f[14], f[8:11] + f[11:14] * f[15] - f[14], f[8:11] + f[11:14] * f[15] + f[14]]
        elif t == 3: r = np.linalg.norm(f[11:14]); ext += [f[8:11] - r, f[8:11] + r]
        elif t == 4: r = np.hypot(f[14], f[15]); ext += [f[8:11] - r, f[8:11] + r]
        else: ext += [f[8:11] - [f[11] * 1.6, f[11] * 1.6, 0.1], f[8:11] + [f[11] * 1.6, f[11] * 1.6, f[12]]]
    ext = np.array(ext); lo, hi = ext.min(0) - 0.45, np.minimum(ext.max(0) + 0.45, [1e9, 1e9, ztop + 0.3])
    lo[2] = max(lo[2], -0.45) if ground else lo[2]
    go = lo.astype(np.float32); gn = np.ceil((hi - lo) / cell).astype(np.int32); gi = np.zeros(int(np.prod(gn)) + 1, np.int32)
    n = lib.cells(A, len(A), go, gn, cell, margin, gi, None); gl = np.zeros(max(n, 1), np.int32); lib.cells(A, len(A), go, gn, cell, margin, gi, gl.ctypes.data)
    p = px * ss; W, H = int(round((x1 - x0) * px)) * ss, int(round((y1 - y0) * px)) * ss
    print(f'{len(A)} prims, grid {tuple(gn)}, {n / max(1, len(gi)):.1f} a cell, {W} x {H}', flush=True)
    col, glo, pos = np.zeros((H, W, 4), np.float32), np.zeros((H, W, 3), np.float32), np.zeros((H, W, 4), np.float32)
    lib.render(A, len(A), gi, gl, go, gn, cell, margin, W, H, x0, y0, p, ztop, ground, kr, kd, np.array([*lights, up, *key], np.float32), col, glo, pos)
    return col, glo, pos


def down(a, f):
    h, w = a.shape[:2]; return a.reshape(h // f, f, w // f, f, -1).mean((1, 3))


def tone(x): return np.clip(x / (1 + 0.22 * np.maximum(x, 0)), 0, 1) ** (1 / 2.2)


def bloom(g, px, k=((0.05, 0.5), (0.16, 0.32), (0.4, 0.16))):
    out = g.copy()
    for s, a in k: out += a * np.stack([ndimage.gaussian_filter(g[..., c], s * px) for c in range(3)], -1)
    return out


def save(path, rgb, a=None, q=90):
    im = np.clip(rgb, 0, 1); im = np.concatenate([im, np.clip(a, 0, 1)[..., None]], -1) if a is not None else im
    Image.fromarray((im * 255 + 0.5).astype(np.uint8), 'RGBA' if a is not None else 'RGB').save(path, quality=q, method=5, **({'alpha_quality': 95} if a is not None else {})); print(path, os.path.getsize(path) // 1024, 'KB', im.shape[:2])


# ------------------------------------------------------------------------------------------------ the mound

rl = ctypes.CDLL(os.path.join(HERE, 'relief.so')); f_, i_, V = ctypes.c_float, ctypes.c_int, ctypes.c_void_p
rl.earth.argtypes = [i_, i_, f_, f_, f_] + [V] * 5
rl.root.argtypes = [i_, i_, f_, f_, f_, V, i_, V, f_, i_, i_] + [V] * 6
rl.stone.argtypes = [i_, i_, f_, f_, f_, V, f_, V, i_, V, i_, i_] + [V] * 5
rl.show.argtypes = [i_, i_, f_, f_] + [V] * 8 + [f_, i_] + [V] * 3


class Relief:
    """A height for each point of the box (x0, y0, x1, y1), p pixels a tile: see relief.c."""
    def __init__(self, box, p):
        self.p, (self.x0, self.y0, x1, y1) = p, box; self.W, self.H = int(round((x1 - self.x0) * p)), int(round((y1 - self.y0) * p)); n = (self.H, self.W)
        self.z, self.gl, self.al = np.zeros(n, np.float32), np.zeros(n, np.float32), np.zeros((*n, 3), np.float32); self.hr = np.full(n, -9, np.float32); self.mat, self.gr = np.zeros(n, np.uint8), np.zeros(n, np.uint8)
        self.a = (self.W, self.H, p, self.x0, self.y0)

    def grid(self, f=1): y, x = np.mgrid[0:self.H:f, 0:self.W:f].astype(np.float32); return self.x0 + (x + 0.5 * f) / self.p, self.y0 + (y + 0.5 * f) / self.p

    def earth(self, z0): z0 = np.ascontiguousarray(z0, np.float32); rl.earth(*self.a, z0.ctypes.data, *(q.ctypes.data for q in (self.z, self.al, self.gl, self.mat)))

    def root(self, pts, rad, col, glow=0.0, seed=0, grp=0):
        P = np.ascontiguousarray(np.column_stack([pts, np.broadcast_to(rad, len(pts))]), np.float32); c = np.asarray(col, np.float32); rl.root(*self.a, P.ctypes.data, len(P), c.ctypes.data, glow, int(seed), grp, *(q.ctypes.data for q in (self.z, self.hr, self.al, self.gl, self.mat, self.gr)))

    def stone(self, c, s, col, rng, flat=0.6, lean=0.35, grp=0, n=9):
        """A broken block about c, s tiles across, `flat`: its height against its width, leaning by up to `lean`."""
        F = [[*(lambda v: v / np.linalg.norm(v))(np.array([rng.uniform(-lean, lean), rng.uniform(-lean, lean), 1.0])), s * flat * 0.8]]; t0 = rng.uniform(0, TAU)
        for k in range(n): a = t0 + TAU * (k + rng.uniform(-0.3, 0.3)) / n; v = np.array([np.cos(a), np.sin(a), rng.choice([0.05, 0.35, 0.8])]); F.append([*(v / np.linalg.norm(v)), s * rng.uniform(0.62, 0.95) / np.sqrt(1 + 0.4 * v[2])])
        F = np.array(F, np.float32); c, col = np.asarray(c, np.float32), np.asarray(col, np.float32); rl.stone(*self.a, c.ctypes.data, float(s * 1.25), F.ctypes.data, len(F), col.ctypes.data, int(rng.integers(1, 9999)), grp, *(q.ctypes.data for q in (self.z, self.al, self.gl, self.mat, self.gr)))

    def at(self, x, y): i = np.clip(int((x - self.x0) * self.p), 0, self.W - 1); j = np.clip(int((y - self.y0) * self.p), 0, self.H - 1); return float(self.base[j, i])

    def show(self, key, lk, oy0, oy1):
        n = int(round((oy1 - oy0) * self.p)); out, og, pos = np.zeros((n, self.W, 4), np.float32), np.zeros((n, self.W), np.float32), np.zeros((n, self.W, 2), np.float32); L = np.array(key, np.float32); L /= np.linalg.norm(L); lk = np.array(lk, np.float32)
        rl.show(self.W, self.H, self.p, self.y0, *(q.ctypes.data for q in (self.z, self.hr, self.al, self.gl, self.mat, self.gr, L, lk)), oy0, n, out.ctypes.data, og.ctypes.data, pos.ctypes.data); return out, og, pos


VIOLET = np.array((0.70, 0.34, 1.0), np.float32)
SUN = (-0.78, -0.16, 0.60)                                                       # low, from the left: one side lit, one side dark


def mound(out, q):
    """The mound: a heap of turned earth as high as a house, and over it the roots, like a strangling fig on a ruin: one knot at the crown, coming down thick, forking and thinning, in and
    out of the ground. It is shut. Only thin light gets out, in a few crevices."""
    rng = np.random.default_rng(11); ss = 2; px = int(100 * q); X0, Y0, X1, Y1 = -8.2, -6.6, 8.2, 6.2; T = Relief((X0, Y0, X1, Y1 + 0.4), px * ss); ex, ey = 4.35, 3.35; cr = np.array([0.15, -0.55])
    # the heap: as steep as loose earth will lie, slumped here and there, one shoulder lower than the other
    f = 4; x, y = T.grid(f); wob = lambda s, a: sum(a / (k + 1) * np.sin((k + 1) * np.arctan2(y / ey, x / ex) * (1 + (k > 1)) + s * (k + 1.3)) for k in range(4)); e = np.hypot(x / ex, y / ey) / (1 + wob(1.0, 0.045)); d = np.hypot((x - cr[0]) / ex, (y - cr[1]) / ey)
    # (e: 1 at the foot; t: 0 at the crown, 1 at the foot, whichever way one goes down)
    t = np.clip(d / np.maximum(d + (1 - e), 1e-3), 0, 2.0); z0 = 4.1 * np.clip(1 - t, 0, 1) ** 1.22 * (1 + 0.10 * np.sin(np.pi * np.clip(t, 0, 1))) + 0.05
    for (a, b, r, h) in ((-2.1, 0.7, 1.2, 0.45), (2.3, 0.3, 1.4, 0.70), (0.7, 1.4, 1.2, 0.40), (-1.7, -1.2, 1.4, 0.5), (1.2, -0.9, 1.0, 0.45), (-0.7, 0.6, 0.9, 0.35)): z0 = z0 + h * np.exp(-((x - a) ** 2 + (y - b) ** 2) / (r * r) * 1.6)
    z0 = 3.95 - np.log1p(np.exp((3.95 - z0) * 5.0)) / 5.0 + 0.0                    # (its top rounded over)
    step = 0.62; z0 = z0 + 0.10 * np.sin((z0 + 0.25 * np.sin(1.3 * x + 0.7 * y)) * TAU / step) * smooth(0.2, 0.8, z0)   # it has slid down in steps
    z0 = np.where(e < 1.12, z0 * (1 - smooth(0.86, 1.08, e)) - 0.32 * smooth(0.98, 1.06, e), -1); T.base = ndimage.zoom(z0.astype(np.float32), f, order=1)[:T.H, :T.W]; T.base = np.pad(T.base, ((0, T.H - T.base.shape[0]), (0, T.W - T.base.shape[1])), mode='edge'); T.earth(T.base)
    bark = lambda k=1.0: tuple(np.array((0.140, 0.117, 0.150)) * rng.uniform(0.78, 1.22) * k); st = lambda: np.array((0.110, 0.107, 0.128)) * rng.uniform(0.7, 1.2)
    way = lambda th, r: cr + (np.array([ex * np.cos(th), ey * np.sin(th)]) - cr) * r        # r of the way from the crown (0) to the foot (1), at turn th

    def root(th0, r0, r1, w0, w1, turn, lie, dip, glow=0.0, n=40, wob=0.09, col=None, end=0.2):
        """Down the heap from r0 to r1 of the way to its foot, turning by `turn`; lie: how far its middle is over the earth (in its own widths); dip: how deep it goes under now and then."""
        c = col or bark(); ph = rng.uniform(0, TAU); u = np.linspace(0, 1, n); r = r0 + (r1 - r0) * u; th = th0 + turn * u + wob * (np.sin(8.8 * u * (r1 - r0) + ph) + 0.45 * np.sin(21 * u * (r1 - r0) + ph * 2)); w = (w0 + (w1 - w0) * u ** 0.85) * (1 + 0.10 * np.sin(9 * u + ph)); XY = np.array([way(a, b) for a, b in zip(th, r)])
        z = np.array([T.at(*p) for p in XY]); z = ndimage.gaussian_filter1d(z, 1.2, mode='nearest') + w * lie + dip * w * np.sin(11 * u * (r1 - r0) + ph * 1.7); z[-3:] -= end * np.array([0.2, 0.5, 1.0]); P = spline(np.column_stack([XY, z]), 4 * n); T.root(P, np.interp(np.linspace(0, 1, 4 * n), u, w), c, glow, rng.integers(1, 200)); return c

    say('earth')
    for i in range(90):                                                         # boulders in its sides, more of them low down
        r = 0.25 + 0.72 * rng.uniform() ** 0.6; X, Y = way(rng.uniform(0, TAU), r); s = 0.08 + 0.26 * rng.uniform() ** 2.2; T.stone((X, Y, T.at(X, Y) - 0.10 - 0.25 * s), s, st(), rng, rng.uniform(0.6, 1.0), 0.7)
    for i in range(150): r0 = 0.10 + 0.72 * rng.uniform() ** 0.7; root(rng.uniform(0, TAU), r0, min(1.0, r0 + rng.uniform(0.14, 0.5)), rng.uniform(0.022, 0.060), 0.012, rng.uniform(-0.3, 0.6), 0.1, 1.0, rng.choice([0, 0, 0, 0.8]), 18, 0.08, bark(0.85), 0.1)   # hair roots
    n = 11
    for i in range(n):                                                          # the great ones; each forks, and its forks fork
        th = TAU * (i + rng.uniform(-0.25, 0.25)) / n; w = (0.40, 0.25, 0.33, 0.21, 0.29)[i % 5] * rng.uniform(0.92, 1.1); turn = rng.uniform(0.42, 0.80); fk = rng.uniform(0.38, 0.60); gl = rng.choice([0.0, 0.0, 0.7]); c = bark(); a1 = th + turn
        for k, s in enumerate((-1, 1) if i % 3 else (-1, 1, 0.1)):
            sp = s * rng.uniform(0.15, 0.30) + 0.35 * turn; w2 = w * (0.62, 0.50, 0.40)[k] * rng.uniform(0.9, 1.1); end = rng.uniform(0.84, 1.0)
            for j in range(2): r2 = fk + (end - fk) * rng.uniform(0.2, 0.7); g = (r2 - fk) / (end - fk); root(a1 + sp * g, r2, min(1.0, r2 + rng.uniform(0.22, 0.45)), w2 * 0.55, w2 * 0.16, rng.choice([-1, 1]) * rng.uniform(0.12, 0.36), 0.12, 0.7, gl, 24, 0.05, c)
            root(a1, fk - 0.04, end, w * 0.70 if k < 2 else w * 0.5, w2 * 0.55, sp, 0.20, 0.45, gl, 34, 0.05, c)
        root(th, 0.0, fk + 0.02, w * 1.06, w * 0.76, turn, 0.26, 0.22, gl, 40, 0.06, c, 0.0)
    for i in range(7):                                                          # the knot they come out of
        w = rng.uniform(0.17, 0.27); t0 = TAU * i / 7 + rng.uniform(-0.3, 0.3); u = np.linspace(0, 1, 14); XY = np.array([way(t0 + 2.5 * v, 0.20 * np.sin(np.pi * (0.1 + 0.9 * v)) + 0.012) for v in u]); z = np.array([T.at(*p) for p in XY]) + w * 0.35 + 0.14 * np.sin(np.pi * u) - 0.12 * u; T.root(spline(np.column_stack([XY, z]), 60), w * (0.7 + 0.35 * np.sin(np.pi * np.linspace(0, 1, 60))), bark(), 0.0, rng.integers(1, 200))
    m = 58
    for i in range(m):                                                          # slabs of the floor it has pushed up, leaning on its foot: where it stands is plain
        th = TAU * (i + rng.uniform(-0.45, 0.45)) / m; r = rng.uniform(0.93, 1.03); s = rng.uniform(0.16, 0.44) * (0.75 if i % 2 else 1); T.stone((ex * r * np.cos(th), ey * r * np.sin(th), -0.05), s, st(), rng, rng.uniform(0.45, 0.85), 0.65)
    # on the floor round it (group 1: it lies in the ground's own picture): roots from under the heap, clods, chips
    for i in range(44):
        big = i % 4 == 0; a0 = TAU * (i + rng.uniform(-0.4, 0.4)) / 44; r0 = rng.uniform(0.13, 0.21) if big else rng.uniform(0.035, 0.09); reach = rng.uniform(1.28, 1.62) if big else rng.uniform(1.12, 1.42); bend = rng.uniform(-0.1, 0.35); ph = rng.uniform(0, TAU); u = np.linspace(0, 1, 60); e2 = 0.94 + (reach - 0.94) * u; a = a0 - bend * u ** 1.4 + 0.045 * np.sin(8 * u + ph) + 0.02 * np.sin(19 * u + ph); r = np.maximum(r0 * (1 - 0.88 * u ** 0.8), 0.012)
        T.root(np.column_stack([ex * e2 * np.cos(a), ey * e2 * np.sin(a), -0.35 * r - 0.9 * r * u ** 3 + 0.3 * r * np.sin(6 * u + ph)]), r, bark(0.62), rng.choice([0, 0.5, 1.0]), rng.integers(1, 200), 1)
    for i in range(420): th = rng.uniform(0, TAU); r = 1.0 + 0.36 * rng.uniform() ** 2.6; s = 0.010 + 0.050 * rng.uniform() ** 3; T.stone((ex * r * np.cos(th), ey * r * np.sin(th), 0), s, st() if i % 3 else np.array((0.066, 0.050, 0.052)), rng, 0.45, 0.6, 1, 7)
    say('painted'); np.savez(os.path.join(out, 'relief.npz'), z=T.z, hr=T.hr, al=T.al.astype(np.float16), gl=T.gl, mat=T.mat, gr=T.gr, box=(X0, Y0, X1, Y1 + 0.4), p=T.p, view=(Y0, Y1), px=px, ss=ss)
    if q < 0.8: mound_show(out)


def mound_show(out):
    Z = np.load(os.path.join(out, 'relief.npz')); T = Relief(tuple(Z['box']), float(Z['p'])); px, ss = int(Z['px']), int(Z['ss']); T.z, T.hr, T.gl, T.mat, T.gr = (np.ascontiguousarray(Z[k]) for k in ('z', 'hr', 'gl', 'mat', 'gr')); T.al = np.ascontiguousarray(Z['al'].astype(np.float32)); Y0, Y1 = Z['view']
    col, glo, pos = T.show(SUN, (3.0, 0.25, 0.80), Y0, Y1); say('lit'); np.savez(os.path.join(out, 'mound.npz'), col=col.astype(np.float16), glo=glo.astype(np.float16), pos=pos.astype(np.float16), px=px, ss=ss)
    if px < 80: mound_save(out)


def mound_save(out):
    Z = np.load(os.path.join(out, 'mound.npz')); col, glo, pos = (Z[k].astype(np.float32) for k in ('col', 'glo', 'pos')); px, ss = int(Z['px']), int(Z['ss'])
    solid = (col[..., 3] > 0.5).astype(np.float32); gnd = (col[..., 3] < -0.5).astype(np.float32); st = solid * (pos[..., 0] < 0.5)                    # standing: the heap and all that is part of it, its edge crisp; the rest lies in the ground picture
    rgb = np.where(solid[..., None] > 0, col[..., :3], 0); g = (glo * solid)[..., None] * VIOLET * 1.5; A = down(st[..., None], ss)[..., 0]; pm = down(rgb * st[..., None], ss); gs = down(g * st[..., None], ss)
    save(os.path.join(out, 'mound.webp'), tone(pm / np.maximum(A, 1e-4)[..., None]), A, q=93)
    h, w = A.shape; ex, ey = np.abs(np.arange(w) / w * 2 - 1)[None, :], np.abs(np.arange(h) / h * 2 - 1)[:, None]; edge = ((1 - smooth(0.8, 1.0, ex)) * (1 - smooth(0.8, 1.0, ey)))[..., None]
    save(os.path.join(out, 'mound-glow.webp'), tone(bloom(gs, px, ((0.03, 0.40), (0.10, 0.22), (0.30, 0.12)))) * edge, q=88)
    al = down(solid[..., None], ss)[..., 0]; sh = down((gnd * (1 - (0.22 + 0.78 * col[..., 0]) * (0.30 + 0.70 * col[..., 1])))[..., None], ss)[..., 0] * edge[..., 0]; pf = down(rgb * solid[..., None], ss); a2 = al + (1 - al) * np.clip(sh, 0, 1)
    save(os.path.join(out, 'mound-foot.webp'), np.clip(tone(pf / np.maximum(a2, 1e-4)[..., None]) * 1.15, 0, 1), a2)
    save(os.path.join(out, 'mound-foot-glow.webp'), tone(bloom(down(g * (pos[..., 0:1] > 0.5), ss), px)) * edge, q=84)


# ------------------------------------------------------------------------------------------------ the pillars

rl.skin.argtypes = [i_, i_] + [f_] * 5 + [i_, i_, f_] + [V] * 3
rl.shaft.argtypes = [i_, i_] + [f_] * 4 + [V] * 6 + [i_, i_, f_, f_] + [V] * 3
LEFT = (-0.86, 0.02, 0.50)


def pillar(out, q, *which):
    """Round shafts of worn stone, a groove wound round each as true as if it had been measured; and the Bloom's roots on them, on each in another way:
    1 nearly bare, two roots at its foot   2 wound the other way, one great root climbing round it   3 overgrown to half its height   4 wound the other way, broken edges, roots hanging down it from above
    3.2 tiles wide, 5.8 tall up the screen, the foot 4.8 down. Nobody sees their tops: they blacken, solid, and only the last of them melts into the dark."""
    R = 0.58; ss = 2; px = int(150 * q); p = px * ss; Z = 7.6; box = (-1.6, -4.8, 1.6, 1.0)
    for v in (int(w) for w in (which or (1, 2, 3, 4))):
        rng = np.random.default_rng(60 + v); way = (1, -1, 1, -1)[v - 1]; T = Relief((-np.pi * 0.62 * R, 0.0, np.pi * 0.62 * R, Z), p); bark = lambda k=1.0: tuple(np.array((0.120, 0.098, 0.120)) * rng.uniform(0.8, 1.2) * k)   # (unrolled: x round it, y up it)
        rl.skin(T.W, T.H, p, T.x0, 0.0, R, way * 0.30, 3, v * 5 + 1, (0.5, 0.7, 0.6, 1.5)[v - 1], *(k.ctypes.data for k in (T.z, T.al, T.mat)))
        def climb(a0, z0, z1, turn, r0, r1, lie=0.35, wob=0.12, c=None, glow=0.0, knee=0.0):
            """A root on the shaft from height z0 to z1, starting at turn a0 (0: the front), going round it by `turn` radians a tile."""
            c = c or bark(); u = np.linspace(0, 1, 90); z = z0 + (z1 - z0) * u; ph = rng.uniform(0, TAU); a = a0 + turn * (z - z0) + wob * (np.sin(1.9 * z + ph) + 0.4 * np.sin(4.7 * z + ph * 2)); r = (r0 + (r1 - r0) * u ** 0.8) * (1 + 0.10 * np.sin(7 * z + ph)); h = r * lie - 0.035 + knee * np.exp(-z * 4.5)
            for k in range(-3, 4):
                x = (a + TAU * k) * R
                if x.max() < T.x0 - 0.3 or x.min() > -T.x0 + 0.3: continue
                T.root(np.column_stack([x, z, h]), r, c, glow, rng.integers(1, 200))
            return c, (lambda zz: a0 + turn * (zz - z0) + wob * (np.sin(1.9 * zz + ph) + 0.4 * np.sin(4.7 * zz + ph * 2)))
        def fine(n, z0, z1, L):
            for _ in range(n): a = rng.uniform(-1.9, 1.9); s = rng.uniform(z0, z1); climb(a, s, s + rng.uniform(0.4, 1) * L, rng.uniform(-1.2, 1.2), rng.uniform(0.014, 0.032), 0.006, 0.3, 0.2, bark(0.85))
        if v == 1: fine(12, 0, 0.8, 1.2); climb(-0.9, -0.1, 2.0, 0.55, 0.085, 0.018, knee=0.05); climb(0.7, -0.1, 1.3, -0.4, 0.07, 0.014, knee=0.05); climb(2.4, -0.1, 3.0, -1.0, 0.07, 0.014)
        if v == 2:
            fine(16, 0, 3.0, 1.3); c, A = climb(-1.5, -0.1, Z, 1.15, 0.180, 0.110, 0.42, 0.10, None, 0.55, knee=0.08)
            for z in (0.5, 1.5, 2.3, 3.4, 4.4): climb(A(z), z, z + rng.uniform(0.9, 1.6), rng.choice([-0.6, 2.1]), 0.075, 0.014, 0.3, 0.12, c)
            climb(0.9, -0.1, 1.6, 0.3, 0.08, 0.015, knee=0.05)
        if v == 3:
            fine(40, 0, 2.2, 1.6); A = []
            for i in range(15): a = -2.6 + 5.2 * i / 14 + rng.uniform(-0.2, 0.2); A.append((*climb(a, -0.1, rng.uniform(1.6, 3.6), rng.uniform(0.0, 0.75), rng.uniform(0.09, 0.19), 0.018, 0.40, 0.16, None, rng.choice([0, 0, 0.6]), knee=0.07), a))
            for c, f, a in A[::2]: z = rng.uniform(0.5, 1.4); climb(f(z), z, z + rng.uniform(1.0, 2.2), rng.uniform(-0.9, -0.2), 0.06, 0.012, 0.35, 0.12, c)
        if v == 4:
            fine(14, 0.0, 0.6, 0.9); fine(18, 2.2, 4.5, 1.2); climb(-0.4, -0.1, 0.9, 0.5, 0.075, 0.013, knee=0.05)
            for i in range(6): a = -1.9 + 3.8 * i / 5 + rng.uniform(-0.3, 0.3); climb(a, rng.uniform(1.0, 2.8), Z, rng.uniform(-0.45, 0.2), 0.016, rng.uniform(0.09, 0.15), 0.4, 0.14)
        W1, H1 = int(round(3.2 * p)), int(round(5.8 * p)); W1 -= W1 % ss; H1 -= H1 % ss; o, g, oy = np.zeros((H1, W1, 4), np.float32), np.zeros((H1, W1), np.float32), np.full((H1, W1), -9, np.float32); L = np.array(LEFT, np.float32); L /= np.linalg.norm(L); lk = np.array((3.0, 0.26, 0.34, 0.45), np.float32)
        rl.shaft(T.W, T.H, p, T.x0, 0.0, R, *(k.ctypes.data for k in (T.z, T.al, T.gl, T.mat, L, lk)), W1, H1, box[0], box[1], o.ctypes.data, g.ctypes.data, oy.ctypes.data)
        # what lies round its foot: a collar of broken stone and the knees of its roots stand with it (group 0), the rest lies in the ground (1)
        F = Relief((-1.6, -1.1, 1.6, 1.2), p); x, y = F.grid(); F.hr[:] = -9; st = lambda: np.array((0.120, 0.116, 0.138)) * rng.uniform(0.7, 1.2)
        for i in range((9, 12, 20, 7)[v - 1]):
            a = rng.uniform(0, TAU); big = i < (2, 3, 7, 2)[v - 1]; r0 = rng.uniform(0.07, 0.12) if big else rng.uniform(0.02, 0.05); Ln = rng.uniform(0.45, 0.85) if big else rng.uniform(0.25, 0.7); u = np.linspace(0, 1, 40); ph = rng.uniform(0, TAU); rr = R * 0.95 + Ln * u; t = a + 0.35 * u * way + 0.10 * np.sin(7 * u + ph); r = np.maximum(r0 * (1 - 0.88 * u ** 0.85), 0.01); c = bark(0.9)
            F.root(np.column_stack([rr * np.cos(t), rr * np.sin(t), 0.14 * np.exp(-u * 7) - 0.4 * r - 0.8 * r * u ** 3]), r, c, 0.0, rng.integers(1, 200), 1)
        for i in range(38): a = TAU * (i + rng.uniform(-0.4, 0.4)) / 38; s = rng.uniform(0.035, 0.105); r = R * rng.uniform(1.10, 1.22); F.stone((r * np.cos(a), r * np.sin(a), -0.02), s, st() * (0.75 if i % 2 else 1), rng, 0.55, 0.6, 0, 7)
        for i in range(60): a = rng.uniform(0, TAU); r = R * (1.25 + 1.0 * rng.uniform() ** 2); s = 0.012 + 0.05 * rng.uniform() ** 2.5; F.stone((r * np.cos(a), r * np.sin(a), 0), s, st(), rng, 0.55, 0.6, 1, 7)
        inside = np.hypot(x, y) < R * 0.98; F.z[inside] = np.maximum(F.z[inside], 0.28); F.mat[inside] = 3; F.al[inside] = 0.0; F.gr[inside] = 2                                       # (the shaft, for its shade)
        fc, fg, fp = F.show(LEFT, (2.7, 0.34, 0.34), -4.8, 1.0); n = min(H1, len(fc)); fy = box[1] + (np.arange(n)[:, None] + 0.5) / p + 0.6494 * fp[:n, :W1, 1]; near = (fc[:n, :W1, 3] > 0.5) & (fp[:n, :W1, 0] < 0.5) & (np.hypot(x[0][None, :W1], fy) > R * 0.99)
        solid = (o[..., 3] > 0.5); top = np.zeros_like(solid); top[:n] = near & (~solid[:n] | (fy > oy[:n])); rgb = np.where(top[..., None], np.pad(fc[..., :3][:n, :W1], ((0, H1 - n), (0, 0), (0, 0))), o[..., :3] * solid[..., None]); st = (solid | top).astype(np.float32)
        yy = box[1] + (np.arange(H1)[:, None] + 0.5) / p; shade = 0.02 + 0.98 * smooth(-3.75, -1.15, yy); A = down(st[..., None], ss)[..., 0]; yh = box[1] + (np.arange(H1 // ss)[:, None] + 0.5) / px
        for sg, a, b in ((0.07, -3.0, -3.6), (0.16, -3.4, -4.1)): m = smooth(a, b, yh); A = A * (1 - m) + ndimage.gaussian_filter(A, sg * px, mode='nearest') * m
        A = A * smooth(-4.55, -3.45, yh)                                                 # solid all the way up; black before it ends, and that end has no edge
        pm = down(rgb * (shade * st)[..., None], ss) / np.maximum(down(st[..., None], ss), 1e-4); save(os.path.join(out, f'pillar-{v}.webp'), tone(pm), A, q=92)
        gs = down((g * solid * ~top * shade)[..., None] * VIOLET, ss); save(os.path.join(out, f'pillar-{v}-glow.webp'), tone(bloom(gs, px)), q=86)
        k = int(round((4.8 - 1.1) * px)); solid2 = (fc[..., 3:4] > 0.5) & (fp[..., 0:1] < 1.5); gnd = (fc[..., 3:4] < -0.5) | ((fc[..., 3:4] > 0.5) & ~solid2); al = down(solid2.astype(np.float32), ss)[..., 0]; w = 1 - smooth(0.86, 1.0, np.hypot(x / 1.6, y / 1.1)); w = down(np.pad(w, ((int(3.7 * p), 0), (0, 0)))[:len(fc), :, None].astype(np.float32), ss)[..., 0]
        sh = down(gnd * (1 - np.where(fc[..., 3:4] < 0, (0.35 + 0.65 * fc[..., 0:1]) * (0.25 + 0.75 * fc[..., 1:2]), 0)), ss)[..., 0] * w; pf = down(fc[..., :3] * solid2, ss); a2 = (al + (1 - al) * np.clip(sh, 0, 1)); save(os.path.join(out, f'pillar-{v}-foot.webp'), np.clip(tone(pf / np.maximum(a2, 1e-4)[..., None]) * 1.1, 0, 1)[k:], a2[k:]); say('pillar', v)


def heap(out, q):
    """The foot of the way down: a heap of broken black stone fallen in from above, seen from the game's slant, its shade on the floor. 3.2 tiles across, its middle in the middle."""
    ss = 2; px = int(150 * q); p = px * ss; F = Relief((-1.6, -1.6, 1.6, 1.6), p); x, y = F.grid(); F.hr[:] = -9; rng = np.random.default_rng(77); st = lambda k=1.0: np.array((0.128, 0.122, 0.146)) * rng.uniform(0.65, 1.25) * k
    top = lambda r: 0.46 * max(0.0, 1 - r / 0.98) ** 1.15                               # (how high it lies at r from its middle)
    for i in range(150): a = rng.uniform(0, TAU); r = 0.15 + 1.35 * rng.uniform() ** 1.5; F.stone((r * np.cos(a), r * np.sin(a) * 0.9, -0.01), 0.012 + 0.045 * rng.uniform() ** 2, st(), rng, 0.55, 0.6, 1, 7)   # the small stuff round it
    for i in range(130):
        r = 1.02 * (1 - i / 130) ** 0.62 * rng.uniform(0.86, 1.1); a = i * 2.399963 + rng.uniform(-0.5, 0.5); s = rng.uniform(0.07, 0.15) * (1.25 if i % 7 == 0 else 1) * (0.8 + 0.4 * (r < 0.7)); F.stone((r * np.cos(a), r * np.sin(a) * 0.86, top(r) - 0.4 * s), s, st(0.8 + 0.5 * top(r)), rng, rng.uniform(0.45, 0.8), 0.75, 0, int(rng.integers(6, 10)))
    fc, fg, fp = F.show(LEFT, (2.7, 0.34, 0.34), -1.6, 1.6); solid = (fc[..., 3:4] > 0.5) & (fp[..., 0:1] < 1.5); gnd = (fc[..., 3:4] < -0.5) | ((fc[..., 3:4] > 0.5) & ~solid)
    al = down(solid.astype(np.float32), ss)[..., 0]; w = down((1 - smooth(0.8, 1.0, np.hypot(x, y) / 1.6))[:len(fc), :, None].astype(np.float32), ss)[..., 0]
    sh = down(gnd * (1 - np.where(fc[..., 3:4] < 0, (0.35 + 0.65 * fc[..., 0:1]) * (0.25 + 0.75 * fc[..., 1:2]), 0)), ss)[..., 0] * w; pf = down(fc[..., :3] * solid, ss); a2 = al + (1 - al) * np.clip(sh, 0, 1)
    save(os.path.join(out, 'heap.webp'), np.clip(tone(pf / np.maximum(a2, 1e-4)[..., None]) * 1.1, 0, 1), a2); say('heap')


# ------------------------------------------------------------------------------------------------ the floating Crystal

def crystal(out, q, only=0, s0=0, s1=1):
    """Two masses, hanging: a keel of black rock with the Bloom's torn roots under it, Crystal burning out of it above and below. 2.3 r wide; the middle of the raft at the picture's middle.
    It hangs clear of what is under it: broad above, short below. only: 1 or 2; s0, s1: just that share of its rows (crystal_save puts the shares together)."""
    for v in ((1, 2) if not only else (int(only),)):
        rng = np.random.default_rng(40 + v); S = Scene(); C0 = 4.0                    # units: r = 1
        crag = lambda c, r: S.ell(c, r, 6, np.array((0.060, 0.054, 0.082)) * rng.uniform(0.75, 1.3), 0.7, v * 3.1)   # the rock: a torn block, a keel narrowing down; mostly hidden
        crag((0, 0, C0 - 0.06), (0.60, 0.38, 0.12)); crag((0.05, 0.02, C0 - 0.20), (0.44, 0.29, 0.15)); crag((-0.06, 0.03, C0 - 0.33), (0.27, 0.18, 0.16)); crag((0.02, 0.0, C0 - 0.47), (0.14, 0.10, 0.13))
        great = [(0.02, 0.0, 1.18, 0.05), (-0.24, 0.05, 0.98, -0.30), (0.25, 0.04, 1.06, 0.27), (-0.44, -0.04, 0.80, -0.60), (0.46, 0.04, 0.78, 0.62), (0.10, 0.20, 0.72, 0.10), (-0.16, 0.24, 0.62, -0.22)]
        for i, (x, y, L, t) in enumerate(great if v == 1 else great[:2] + great[3:6]):                     # the great ones
            L *= rng.uniform(0.9, 1.08); S.prism([x, y, C0 - 0.02], [t + rng.uniform(-0.08, 0.08), rng.uniform(-0.05, 0.30), 1.0], L * rng.uniform(0.09, 0.118), L, rng.uniform(0.2, 0.3), rng.uniform(0, 1), 0.78, 1.25, i + v * 9)
        n = 84 if v == 1 else 60
        for i in range(n):                                                         # many smaller, a thick bank to the rim
            a = i * 2.39996 + rng.uniform(-0.3, 0.3); e = 0.66 * np.sqrt((i + 1.5) / n) * rng.uniform(0.92, 1.05); L = (0.26 + 0.42 * rng.uniform() ** 1.5) * (1.1 - 0.35 * e); r = L * rng.uniform(0.095, 0.14) + 0.012; t = 0.12 + 1.9 * e ** 1.5
            S.prism([e * np.cos(a), e * np.sin(a) * 0.66, C0 + 0.01 - 0.16 * e], [np.cos(a) * t + rng.uniform(-0.2, 0.2), np.sin(a) * t * 0.8 + rng.uniform(-0.2, 0.2), 1.0], r, L, rng.uniform(0.22, 0.4), rng.uniform(0, 1), 0.82, 0.92, i + v * 19)
        for i in range(44 if v == 1 else 32):                                      # and hanging under it, longest at the keel
            a = rng.uniform(0, TAU); e = 0.56 * np.sqrt(rng.uniform(0.0, 1)); L = rng.uniform(0.12, 0.30) * (1.3 - e * 1.0); r = L * rng.uniform(0.085, 0.125) + 0.012; S.prism([e * np.cos(a), e * np.sin(a) * 0.62, C0 - 0.10 - 0.30 * (1 - e / 0.56)], [np.cos(a) * e * 1.5 + rng.uniform(-0.15, 0.15), np.sin(a) * e * 1.2 + rng.uniform(-0.15, 0.15), -1.0], r, L, rng.uniform(0.3, 0.5), rng.uniform(0, 1), 0.82, 0.8, i + v * 31)
        for i in range(12):                                                        # roots it tore loose with, hanging
            a = rng.uniform(0, TAU); e = rng.uniform(0.1, 0.55); L = rng.uniform(0.25, 0.60); r0 = rng.uniform(0.012, 0.026); P = [[e * np.cos(a) + 0.10 * np.sin(4 * u + i) * u, e * np.sin(a) * 0.7 + 0.05 * np.cos(5 * u + i), C0 - 0.35 - L * u] for u in np.linspace(0, 1, 8)]
            S.tube(spline(P, 22), np.linspace(r0, 0.005, 22), glow=rng.choice([0.4, 1.4]), seed=rng.uniform(0, 9), ls=4)
        px = int((330 if v == 1 else 270) * q); k = 0.6494; ss = 2; h = int(round(2.3 * px)); a, b = int(round(s0 * h)), int(round(s1 * h)); y0 = -k * C0 - 1.20
        col, glo, pos = render(S, (-1.15, y0 + a / px, 1.15, y0 + b / px), px, C0 + 1.6, ground=0, kr=0.012, kd=0.09, ss=ss, cell=0.12, margin=0.1, lights=(1.15, 0.9, 0.55), key=(-0.60, -0.36, 0.72))
        np.savez(os.path.join(out, f'crystal-{v}-{a:04d}.npz'), col=col.astype(np.float16), glo=glo.astype(np.float16), px=px, ss=ss); say('crystal', v, a, b)
    if s0 == 0 and s1 == 1: crystal_save(out)


def crystal_save(out):
    import glob
    for v in (1, 2):
        fs = sorted(glob.glob(os.path.join(out, f'crystal-{v}-*.npz')))
        if not fs: continue
        Z = [np.load(f) for f in fs]; col, glo = (np.concatenate([z[k].astype(np.float32) for z in Z]) for k in ('col', 'glo')); px, ss = int(Z[0]['px']), int(Z[0]['ss']); col = col[:len(col) // ss * ss, ::-1]; glo = glo[:len(col), ::-1]   # (turned over: lit from the left, as all else here)
        solid = (col[..., 3] > 0.5).astype(np.float32); A = down(solid[..., None], ss)[..., 0]; pm = down(col[..., :3] * solid[..., None], ss); gs = down(glo * solid[..., None], ss)
        full = tone((pm + gs) * 1.5 / np.maximum(A, 1e-4)[..., None]) ** 1.5; save(os.path.join(out, f'crystal-{v}.webp'), full, A, q=92)
        b = bloom(gs, px * 1.0, ((0.03, 0.22), (0.09, 0.18), (0.24, 0.14))) - gs; H, W = b.shape[:2]; w = np.minimum(np.minimum(np.arange(W), W - 1 - np.arange(W))[None, :] / W, np.minimum(np.arange(H), H - 1 - np.arange(H))[:, None] / H); save(os.path.join(out, f'crystal-{v}-glow.webp'), tone(np.clip(b * 0.6, 0, 9)) * smooth(0.0, 0.2, w)[..., None] * 0.5, q=84)


# ------------------------------------------------------------------------------------------------ the robot parts

def parts(out, q):
    """battery, wheel, plate, arm, chip, foot, cable: one strip, 0.8 tiles square each, straight down on the floor, worn and dusty."""
    st, dk, pl = (0.30, 0.31, 0.35), (0.05, 0.05, 0.065), (0.40, 0.42, 0.47); kinds = ['battery', 'wheel', 'plate', 'arm', 'chip', 'foot', 'cable']; ims = []
    for n, k in enumerate(kinds):
        S = Scene(); b, c = S.box, S.cyl; s = n * 1.3
        if k == 'battery':
            b((-0.02, 0, 0.09), (0.21, 0.135, 0.09), 0.025, (0.42, 0.17, 0.035), seed=s); b((-0.02, 0, 0.10), (0.05, 0.145, 0.095), 0.01, dk, seed=s); b((-0.02, 0, 0.17), (0.16, 0.03, 0.02), 0.008, (0.5, 0.48, 0.42), seed=s)
            for y in (-0.06, 0.06): c((0.225, y, 0.10), (1, 0, 0), 0.034, 0.03, 0.008, (0.62, 0.52, 0.34), spec=1.2)
            for x in (-0.16, 0.12): b((x, 0, 0.095), (0.014, 0.142, 0.097), 0.006, (0.14, 0.13, 0.13))
        elif k == 'wheel':
            c((0, 0, 0.09), (0, 0, 1), 0.235, 0.085, 0.03, (0.035, 0.035, 0.045), bore=0.125, spec=0.25, seed=s); c((0, 0, 0.09), (0, 0, 1), 0.13, 0.055, 0.012, st, bore=0.035, seed=s)
            for i in range(18): a = i * TAU / 18; b((0.232 * np.cos(a), 0.232 * np.sin(a), 0.09), (0.016, 0.022, 0.075), 0.006, (0.045, 0.045, 0.055), turn=a, spec=0.25)
            for i in range(5): a = i * TAU / 5 + 0.3; c((0.082 * np.cos(a), 0.082 * np.sin(a), 0.15), (0, 0, 1), 0.017, 0.012, 0.004, (0.6, 0.6, 0.64), spec=1.2)
        elif k == 'plate':
            b((0, 0, 0.045), (0.25, 0.19, 0.035), 0.02, pl, seed=s, lean=0.03); b((0.02, 0, 0.082), (0.17, 0.012, 0.012), 0.004, dk); b((-0.17, 0, 0.082), (0.022, 0.16, 0.010), 0.004, (0.20, 0.42, 0.46), glow=0)
            for x in (-0.21, 0.21):
                for y in (-0.15, 0.15): c((x, y, 0.085), (0, 0, 1), 0.017, 0.012, 0.004, (0.55, 0.55, 0.6), spec=1.2)
        elif k == 'arm':
            b((-0.17, 0, 0.09), (0.14, 0.055, 0.05), 0.02, st, seed=s); b((0.15, 0, 0.08), (0.13, 0.04, 0.038), 0.015, (0.17, 0.18, 0.21), seed=s); c((0, 0, 0.09), (0, 0, 1), 0.085, 0.075, 0.015, (0.42, 0.17, 0.035), spec=0.8); c((0, 0, 0.16), (0, 0, 1), 0.04, 0.02, 0.006, st, spec=1.0); c((-0.17, -0.075, 0.10), (1, 0, 0), 0.018, 0.11, 0.004, (0.6, 0.6, 0.65), spec=1.4)
            for y in (-0.045, 0.045): b((0.31, y, 0.07), (0.05, 0.016, 0.025), 0.006, pl)
        elif k == 'chip':
            b((0, 0, 0.03), (0.175, 0.175, 0.018), 0.006, (0.035, 0.13, 0.085), seed=s); b((0, 0, 0.055), (0.085, 0.085, 0.025), 0.008, (0.025, 0.025, 0.03), spec=1.0)
            for i in range(6):
                for sx, sy in ((1, 0), (-1, 0), (0, 1), (0, -1)): o = (i - 2.5) * 0.05; b((sx * 0.135 + (o if sx == 0 else 0), sy * 0.135 + (o if sy == 0 else 0), 0.052), (0.022 if sx else 0.010, 0.022 if sy else 0.010, 0.006), 0.002, (0.70, 0.55, 0.22), spec=1.4)
        elif k == 'foot':                                                      # a robot's leg: a round pad with its bolts, the strut, the hinge at the top
            c((0.15, 0, 0.035), (0, 0, 1), 0.145, 0.03, 0.012, (0.13, 0.135, 0.165), seed=s); c((0.15, 0, 0.075), (0, 0, 1), 0.085, 0.02, 0.008, st, seed=s)
            for i in range(6): a = i * TAU / 6; c((0.15 + 0.115 * np.cos(a), 0.115 * np.sin(a), 0.07), (0, 0, 1), 0.013, 0.01, 0.003, (0.6, 0.6, 0.64), spec=1.2)
            b((-0.07, 0, 0.09), (0.19, 0.036, 0.03), 0.012, st, seed=s); b((-0.05, 0, 0.125), (0.12, 0.012, 0.012), 0.004, (0.42, 0.17, 0.035)); c((-0.28, 0, 0.09), (0, 1, 0), 0.055, 0.085, 0.01, (0.17, 0.18, 0.21), spec=1.0); c((-0.28, 0, 0.09), (0, 1, 0), 0.026, 0.10, 0.006, (0.6, 0.6, 0.64), spec=1.2)
        else:                                                                  # a coil of cable, tied, its plug laid beside it
            for j, (r, z) in enumerate(((0.215, 0.03), (0.165, 0.03), (0.19, 0.068), (0.118, 0.03))): S.tube([[r * np.cos(t) - 0.02, r * np.sin(t) * 0.97, z] for t in np.linspace(0, TAU, 40)], 0.0195, mat=METAL, col=(0.32, 0.10, 0.045), seed=s + j)
            S.tube(spline([[0.17, 0.0, 0.05], [0.20, 0.12, 0.04], [0.27, 0.18, 0.03], [0.31, 0.21, 0.03]], 14), 0.018, mat=METAL, col=(0.32, 0.10, 0.045), seed=s); c((0.325, 0.225, 0.035), (1, 0.6, 0), 0.028, 0.035, 0.006, (0.6, 0.5, 0.3), spec=1.2)
            for a in (0.9, 3.0, 5.1): b((0.168 * np.cos(a) - 0.02, 0.163 * np.sin(a), 0.065), (0.075, 0.016, 0.034), 0.006, dk, turn=a)
        px = int(200 * q); col, glo, pos = render(S, (-0.4, -0.44, 0.4, 0.36), px, 0.4, cell=0.08, margin=0.06, kr=0.01, ss=3, lights=(1.35, 1.2, 1))
        solid = (col[..., 3] > 0.5).astype(np.float32); gnd = (col[..., 3] < -0.5).astype(np.float32); al = down(solid, 3)[..., 0]; sh = down(gnd * (1 - (0.3 + 0.7 * col[..., 0]) * (0.2 + 0.8 * col[..., 1])), 3)[..., 0]; pf = down(col[..., :3] * solid[..., None], 3); a2 = al + (1 - al) * np.clip(sh, 0, 1); ims.append(np.concatenate([tone(pf / np.maximum(a2, 1e-4)[..., None]), a2[..., None]], -1))
    np.save(os.path.join(out, 'parts.npy'), np.concatenate(ims, 1).astype(np.float16)); parts_save(out)


def parts_save(out):
    """Old, and dusty: the paint worn in blotches, grit lying on the tops."""
    im = np.load(os.path.join(out, 'parts.npy')).astype(np.float32); rng = np.random.default_rng(3); H, W = im.shape[:2]; f = lambda s: (lambda a: (a - a.mean()) / a.std())(ndimage.gaussian_filter(rng.standard_normal((H, W)), s))
    w = np.clip(0.80 + 0.10 * f(7) + 0.07 * f(2.2) + 0.05 * f(0.8), 0.45, 1.05)[..., None]; g = smooth(0.7, 1.7, f(3.0) * 0.8 + 0.5 * f(1.0))[..., None] * 0.34; rgb = np.clip(im[..., :3], 0, 1) ** 1.02 * (w + 0.12); grey = rgb.mean(-1, keepdims=True); rgb = grey + (rgb - grey) * 0.86; rgb = rgb * (1 - g) + g * np.array((0.27, 0.25, 0.31)) * (0.5 + grey)
    save(os.path.join(out, 'parts.webp'), rgb, im[..., 3], q=92)


if __name__ == '__main__':
    what, out = sys.argv[1], sys.argv[2]; q = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0; os.makedirs(out, exist_ok=True)
    globals()[what](*((out,) if what.endswith(('_save', '_show')) else (out, q)), *map(float, sys.argv[4:]))

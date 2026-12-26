"""The studio for the realistic native plants (plants_real_native.py): shapes, chance and the light.

A plant is built out of fine meshes (a point or two for every pixel of the finished picture, so wrinkles, veins and warts are real
relief that catches the light), then lit by a small path tracer, plants_real_trace.c, which this file builds with the machine's C
compiler the first time it is needed. Units: 1 is a pixel of the 256 x 256 picture; x right, y away from the eye, z up. The eye looks
down at 70 degrees and the sun stands at the upper left, as in r3d.py, so the shadows fall as they always have.
"""
import ctypes
import hashlib
import os
import subprocess
import tempfile
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ELEV = np.radians(70)
SE, CE = np.sin(ELEV), np.cos(ELEV)
SUN = (-1.0, 0.85, 2.1)
PI, TAU = np.pi, 2 * np.pi
SOLID, LEAF, FLESH = 0, 1, 2


# ----------------------------------------------------------------------------------------------- small things

def C(c):
    """A colour as the eye sees it ('#rrggbb' or three 0..1 numbers) as light (linear)."""
    if isinstance(c, str):
        c = [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return np.asarray(c, float) ** 2.2


def mix(a, b, t):
    return a + (b - a) * np.asarray(t, float)[..., None]


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def unit(a):
    return a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12)


def bump(x, w):
    return np.exp(-(x / w) ** 2)


_LAT = {}


def noise(P, freq, seed=0, octaves=4, gain=0.5):
    """Smooth lumpy chance at the points P (.., 3 or 2), about -1..1: `freq` lumps to a unit, each octave twice as fine."""
    P = np.asarray(P, float)
    if P.shape[-1] == 2:
        P = np.concatenate([P, np.zeros(P.shape[:-1] + (1,))], -1)
    N = 32
    out, tot, a = 0, 0, 1.0
    for o in range(octaves):
        k = (seed * 31 + o) % 97
        if k not in _LAT:
            _LAT[k] = np.random.default_rng(1000 + k).uniform(-1, 1, (N, N, N)).astype(np.float32)
        T = _LAT[k]
        q = P * freq * 2 ** o + 13.7 * (o + 1) + seed * 0.37
        i = np.floor(q).astype(int)
        f = q - i
        f = f * f * f * (f * (f * 6 - 15) + 10)
        i0, i1 = i % N, (i + 1) % N
        fx, fy, fz = f[..., 0], f[..., 1], f[..., 2]
        g = lambda x, y, z: T[x[..., 0], y[..., 1], z[..., 2]]
        c0 = (g(i0, i0, i0) * (1 - fx) + g(i1, i0, i0) * fx) * (1 - fy) + (g(i0, i1, i0) * (1 - fx) + g(i1, i1, i0) * fx) * fy
        c1 = (g(i0, i0, i1) * (1 - fx) + g(i1, i0, i1) * fx) * (1 - fy) + (g(i0, i1, i1) * (1 - fx) + g(i1, i1, i1) * fx) * fy
        out = out + a * (c0 * (1 - fz) + c1 * fz)
        tot += a * a
        a *= gain
    return out / np.sqrt(tot) * 1.7


def cells(Q, step, seed=0, k=2, box=None):
    """Uneven cells over the plane points Q (.., 2), about `step` across. The k nearest middles' distances (over step) and the nearest's number."""
    sh = Q.shape[:-1]
    q = Q.reshape(-1, 2)
    lo, hi = (q.min(0) - 2 * step, q.max(0) + 2 * step) if box is None else box
    rng = np.random.default_rng(seed)
    nx, ny = (np.ceil((hi - lo) / step)).astype(int) + 1
    gx, gy = np.meshgrid(np.arange(nx), np.arange(ny), indexing='ij')
    pts = np.stack([gx.ravel(), gy.ravel()], -1) + rng.uniform(-0.45, 0.45, (nx * ny, 2)) + 0.5 * (gy.ravel() % 2)[:, None] * [1, 0]
    d, i = cKDTree(pts * step + lo).query(q, k=k)
    return [d[:, j].reshape(sh) / step for j in range(k)] + [i[:, 0].reshape(sh)]


def grid_faces(n, m, wrap):
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m if wrap else m - 1), indexing='ij')
    a, b = i * m + j, i * m + (j + 1) % m
    c, d = a + m, b + m
    return np.concatenate([np.stack([a, c, b], -1).reshape(-1, 3), np.stack([b, c, d], -1).reshape(-1, 3)])


def grid_normals(P, wrap):
    du = np.gradient(P, axis=0)
    dv = (np.roll(P, -1, 1) - np.roll(P, 1, 1)) * 0.5 if wrap else np.gradient(P, axis=1)
    n = np.cross(du, dv)
    ln = np.linalg.norm(n, axis=-1, keepdims=True)
    n = np.where(ln > 1e-9, n / np.maximum(ln, 1e-9), 0)
    if wrap:  # (the ends, drawn together to a point)
        for e, i in ((0, 1), (-1, -2)):
            if (ln[e] < 1e-6).any():
                n[e] = unit(n[i].mean(0))
    return n


def curve(pts, n):
    """A smooth line through the points (Catmull-Rom), n points evenly along it."""
    P = np.asarray(pts, float)
    Q = np.concatenate([2 * P[:1] - P[1:2], P, 2 * P[-1:] - P[-2:-1]])
    t = np.linspace(0, len(P) - 1 - 1e-9, max(n * 4, 64))
    i = t.astype(int)
    f = (t - i)[:, None]
    a, b, c, d = Q[i], Q[i + 1], Q[i + 2], Q[i + 3]
    X = 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(X, axis=0), axis=1))])
    u = np.linspace(0, s[-1], n)
    return np.stack([np.interp(u, s, X[:, k]) for k in range(3)], -1)


def frames(sp):
    """Along a line: its way, and two ways square to it that don't twist."""
    T = unit(np.gradient(sp, axis=0))
    a = np.cross(T[0], [0, 0, 1.0])
    if np.linalg.norm(a) < 1e-3:
        a = np.array([1.0, 0, 0])
    A = [unit(a)]
    for t in T[1:]:
        v = A[-1] - np.dot(A[-1], t) * t
        A.append(unit(v))
    A = np.array(A)
    return T, A, np.cross(T, A)


# ----------------------------------------------------------------------------------------------- the stage

class Stage:
    def __init__(self):
        self.parts = []
        self.nv = 0

    def mesh(self, V, F, N, col, thru=0.0, emit=0.0, spec=0.0, rough=0.5, mat=SOLID, mfp=1.0, deep=1.0):
        n = len(V)
        a3 = lambda x: np.broadcast_to(np.asarray(x, float) if np.ndim(x) else np.full(3, x), (n, 3)).astype(np.float32)
        a1 = lambda x: np.broadcast_to(np.asarray(x, float), (n,)).astype(np.float32)
        if mat == FLESH:
            a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
            if np.einsum('ij,ij->i', a - V.mean(0), np.cross(b - V.mean(0), c - V.mean(0))).sum() < 0:
                F, N = F[:, ::-1], -N
        self.parts.append((V.astype(np.float32), N.astype(np.float32), np.clip(a3(col), 0, 0.97), np.clip(a3(thru), 0, 1.0 if mat == SOLID else 0.9), a3(emit), a1(spec), a1(rough),
                           (F + self.nv).astype(np.int32), mat, mfp, deep))
        self.nv += n

    def sheet(self, P, wrap=False, disp=None, keep=None, **kw):
        """A surface from an (n, m, 3) net of points, pushed out by disp (n, m) along its own way out; `keep` (n, m) false cuts holes."""
        if disp is not None:
            P = P + grid_normals(P, wrap) * disp[..., None]
        n, m = P.shape[:2]
        F = grid_faces(n, m, wrap)
        if keep is not None:
            F = F[keep.ravel()[F].all(1)]
        kw = {k: (v.reshape(n * m, -1).squeeze() if isinstance(v, np.ndarray) and v.ndim >= 2 else v) for k, v in kw.items()}
        self.mesh(P.reshape(-1, 3), F, grid_normals(P, wrap).reshape(-1, 3), **kw)
        return P

    # ------------------------------------------------------------------------------------------- the light

    def light(self, env, foot=(128, 128), spp=64, gspp=None, size=256, scale=1.0, seed=1):
        E = ENV[env]
        cat = lambda i: np.ascontiguousarray(np.concatenate([p[i] for p in self.parts]))
        V, N, col, thru, emit, spec, rough, F = (cat(i) for i in range(8))
        nf = [len(p[7]) for p in self.parts]
        part = np.repeat(np.arange(len(nf)), nf).astype(np.int32)
        mat = np.repeat([p[8] for p in self.parts], nf).astype(np.uint8)
        mfp, deep = (np.array([p[i] for p in self.parts], np.float32) for i in (9, 10))
        e = np.concatenate([SUN, E['sun'], E['sky'], E['low'], C(E['ground']), E['halo'], [E.get('disc', 0.05)]]).astype(np.float32)
        out = np.zeros((size, size, 13), np.float32)
        f = lambda a: a.ctypes.data_as(ctypes.POINTER(ctypes.c_float))
        g = lambda a: a.ctypes.data_as(ctypes.POINTER(ctypes.c_int))
        tracer().plants_trace(len(V), len(F), f(V), f(N), f(col), f(thru), f(emit), f(spec), f(rough), g(F), g(part), mat.ctypes.data_as(ctypes.POINTER(ctypes.c_uint8)),
                              f(mfp), f(deep), f(e), size, ctypes.c_float(scale), ctypes.c_float(foot[0]), ctypes.c_float(foot[1]), ctypes.c_float(ELEV), int(spp), int(gspp or spp),
                              ctypes.c_uint64(seed), f(out))
        out[out[..., 7] < 0, 7:10] = 0.3
        return out.astype(float), E


_T = None


def tracer():
    global _T
    if _T is None:
        src = os.path.join(HERE, 'plants_real_trace.c')
        so = os.path.join(tempfile.gettempdir(), 'plants_real_trace-' + hashlib.sha1(open(src, 'rb').read()).hexdigest()[:12] + '.so')
        if not os.path.exists(so):
            subprocess.check_call([os.environ.get('CC', 'cc'), '-O3', '-march=native', '-ffast-math', '-shared', '-fPIC', '-o', so, src, '-lm'])
        _T = ctypes.CDLL(so)
        _T.plants_trace.restype = None
    return _T


def _env(sun, sky, low, ground, halo=0.25, **kw):
    sun, sky, low = (np.asarray(x, float) for x in (sun, sky, low))
    return dict(sun=sun, sky=sky, low=low, ground=ground, halo=sun * halo, **kw)


# The regions' daylight, near that of r3d.ENVS: `sky` overhead, `low` by the horizon, the ground's colour thrown back up, the colour and depth of the shadow.
ENV = {
    'alien': _env([0.98, 0.92, 0.96], [0.36, 0.33, 0.47], [0.46, 0.40, 0.54], '#604a79', shadow='#140a24', deep=0.80),
    'swamp': _env([0.94, 0.92, 0.84], [0.40, 0.45, 0.46], [0.48, 0.50, 0.46], '#4f502c', shadow='#0c1006', deep=0.80),
    'volcanic': _env([1.04, 0.95, 0.86], [0.34, 0.35, 0.39], [0.44, 0.42, 0.41], '#544d48', shadow='#120d0a', deep=0.80),
    'tropical': _env([1.06, 1.0, 0.90], [0.36, 0.42, 0.52], [0.50, 0.52, 0.54], '#d2c4a4', shadow='#2a2416', deep=0.66),
}


def develop(x):
    """Light to a picture: straight, with the brightest rolled off as film does."""
    x = np.clip(x, 0, None)
    a = 0.62
    y = np.where(x < a, x, a + (1 - a) * (1 - np.exp(-(x - a) / (1 - a))))
    return np.clip(y, 0, 1) ** (1 / 2.2)


def day_picture(out, E, expose=1.0, blur=0.9, contrast=0.0, side=0.0, weight=1.0):
    """The plant by day, its shadow round it as a dark see-through veil: RGBA, 0..1.
    side: how much stronger the light is on the side toward the sun than on the far one (the share by which each differs from the middle), so a low plant still has a light side and
    a dark one from far off. weight: how heavy its shadow is, 1 as the region's others."""
    cov = out[..., 0:1]
    lum = np.array([0.3, 0.55, 0.15])
    k = expose / (((E['sky'] + E['low']) * 0.5 + E['sun'] * SUN[2] / np.linalg.norm(SUN)) @ lum)
    n = len(out)
    on = cov[..., 0] > 0.5
    Y, X = np.mgrid[:n, :n].astype(float)
    way = -((X - X[on].mean()) + 0.85 * (Y - Y[on].mean())) / 1.31
    way = way / np.percentile(np.abs(way[on]), 90)
    rgb = develop(out[..., 1:4] / np.maximum(cov, 1e-4) * k * (1 + side * np.tanh(way))[..., None])
    if contrast:
        rgb = np.clip(rgb + contrast * (rgb - 0.4) * rgb * (1 - rgb) * 4, 0, 1)
    sh = np.stack([ndimage.gaussian_filter(out[..., 7 + c], blur) for c in range(3)], -1)
    a = np.clip((1 - sh @ lum) * weight, 0, 1) * E['deep']
    e = np.minimum(np.arange(n), np.arange(n)[::-1]).astype(float)
    a = np.clip(a - 0.012, 0, None) / 0.988 * smooth(0, 22, e)[:, None] * smooth(0, 22, e)[None, :]    # (gone at the edge, so the square never shows)
    a = a[..., None] * (1 - cov)
    A = cov + a
    tint = np.array([int(E['shadow'][i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.concatenate([np.where(A > 1e-4, (rgb * cov + tint * a) / np.maximum(A, 1e-4), 0), A], -1)


def night_picture(out, k=1.0, floor=0.004, blur=0.5, ground=0.5, reach=26, power=0.68, tint=(1, 1, 1)):
    """The plant's own light: as the game takes it, the light's colour with its strength as alpha, over the plant itself in black (so it hides the glowing ground).
    ground: how much of the light it throws on the ground is kept; it is gone reach pixels from the plant, so the square never shows.
    power: how the light turns to picture; above the eye's own 0.45 the bright parts stand out and the rest of the plant stays dark, as in a photograph by night. tint: what the light's own colour is
    turned by (red flesh would leave little of a yellow light)."""
    cov = out[..., 0:1]
    G = np.stack([ndimage.gaussian_filter(out[..., 10 + c] * (1 - cov[..., 0]), 5) for c in range(3)], -1) / np.maximum(ndimage.gaussian_filter(1 - cov[..., 0], 5), 0.05)[..., None]
    n = len(G)
    e = np.minimum(np.arange(n), np.arange(n)[::-1]).astype(float)
    d = ndimage.gaussian_filter(np.clip(1 - ndimage.distance_transform_edt(cov[..., 0] < 0.5) / reach, 0, 1), 3)
    G = G * ground * (d ** 1.5 * smooth(2, 26, e)[:, None] * smooth(2, 26, e)[None, :])[..., None]
    L = np.stack([ndimage.gaussian_filter(out[..., 4 + c], blur) for c in range(3)], -1)
    L = np.clip((L + G * (1 - cov)) * k * np.array(tint, float) - floor, 0, None)
    top = L.max(-1, keepdims=True)
    L = L * np.where(top > 1e-6, (1 - np.exp(-top)) / np.maximum(top, 1e-6), 1)  # (never burnt out: the strongest light keeps its colour)
    s = np.clip(L, 0, 1) ** power
    ga = s.max(-1, keepdims=True)
    A = ga + cov * (1 - ga)
    return np.concatenate([np.clip(s / np.maximum(A, 1e-4), 0, 1), A], -1)


def write(a, path, most=0):
    """Saves the picture; most: about how many bytes it may take (the quality gives way, down to a point)."""
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
    for q in (90, 87, 84, 81, 78, 75, 72):
        im.save(path, quality=q, alpha_quality=min(q, 85), method=6)
        if not most or os.path.getsize(path) <= most:
            break
    return os.path.getsize(path), q

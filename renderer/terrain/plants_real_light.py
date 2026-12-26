"""The light for realistic plants: what a photograph from high up would show of a heap of leaves, twigs and wood.

World as in r3d.py: X right, Y up the screen, Z up, 1 unit = 1 pixel of the finished 256 px picture, sun from the upper left
(r3d.LIGHT). The camera looks almost straight down (80 degrees).

The light is added up from many directions, each with its own shadow: a sky of ~50 and a small disc of sun. A leaf doesn't
simply block it: every leaf on the way takes its share and tints the rest, so the inside of a crown is dark but glows in the
leaves' own colour, and a leaf lit from behind shines through. Shadows on the ground are worked out the same way and kept as
see-through dark, like the older plants'.
"""
import os
import numpy as np
from scipy import ndimage
from PIL import Image
from r3d import LIGHT, C, nrm, smoothstep, tube, lerpc, sinnoise  # noqa: F401 (some are for the plants' own scripts)

ELEV = np.radians(80)


def lin(c):
    """sRGB (hex or 0..1) to linear."""
    return np.clip(C(c), 0, 1) ** 2.2


class Heap:
    """Triangles, each corner with its place, normal, colour, how much light comes through (`thru`), shine and roughness of colour."""

    def __init__(self):
        self.V, self.N, self.K, self.T, self.S, self.F, self.W = [], [], [], [], [], [], []
        self.n = 0

    def add(self, V, F, N, col, thru=0.0, shine=0.0, wood=False):
        """col: linear (n,3) or (3,). thru: colour (3,) or (n,3) of the light let through, as a share of `col`'s own light."""
        n = len(V)
        self.V.append(np.asarray(V, float))
        self.N.append(np.asarray(N, float))
        self.K.append(np.broadcast_to(np.asarray(col, float), (n, 3)))
        self.T.append(np.broadcast_to(np.asarray(thru, float).reshape(-1, 1) if np.ndim(thru) == 1 and len(np.atleast_1d(thru)) == n and n != 3 else np.asarray(thru, float), (n, 3)))
        self.S.append(np.broadcast_to(np.asarray(shine, float), (n,)))
        F = np.asarray(F)
        self.F.append(F + self.n)
        self.W.append(np.full(len(F), bool(wood)))
        self.n += n

    def arrays(self):
        c = np.concatenate
        return c(self.V), c(self.N), c(self.K), c(self.T), c(self.S), c(self.F), c(self.W)


def leaves(H, P, D, U, L, W, col, thru=0.55, shine=0.05, fold=0.35, curl=0.15, wide=0.42, rng=None):
    """Many small leaves at once: from P along D, facing U (unit vectors, n x 3), L long, W wide, folded along the rib, the tip
    curling down. Four triangles each, the two halves not alike."""
    n = len(P)
    if not n:
        return
    P, D, U = np.asarray(P, float), nrm(D), np.asarray(U, float)
    Sd = nrm(np.cross(D, U))
    U = np.cross(Sd, D)
    b = lambda a: np.broadcast_to(np.asarray(a, float), (n,))[:, None]
    L, W, fold, curl = b(L), b(W), b(fold), b(curl)
    V, F = [], []
    tip = P + D * L - U * (curl * L)
    mid = P + D * (L * 0.55) + U * (curl * L * 0.12)
    j = (lambda s: 1 + (rng.uniform(-s, s, (n, 1)) if rng is not None else 0))
    for s in (-1, 1):
        a = P + D * (L * (wide - 0.14) * j(0.25)) + Sd * (s * W * 0.46 * j(0.2)) + U * (fold * W * 0.46)
        c = P + D * (L * (wide + 0.24) * j(0.2)) + Sd * (s * W * 0.40 * j(0.25)) + U * (fold * W * 0.40 - curl * L * 0.2)
        V += [P, a, c, tip, mid]
    V = np.stack(V, 1)  # n, 10, 3
    q = np.array([[0, 1, 4], [1, 2, 4], [2, 3, 4], [5, 9, 6], [6, 9, 7], [7, 9, 8]])
    F = (np.arange(n)[:, None, None] * 10 + q[None]).reshape(-1, 3)
    N = np.zeros((n, 10, 3))
    for h in (0, 5):
        fn = np.cross(V[:, h + 1] - V[:, h], V[:, h + 3] - V[:, h])
        fn = nrm(fn)
        fn = np.where((fn * U).sum(-1, keepdims=True) < 0, -fn, fn)
        N[:, h:h + 5] = fn[:, None]
    col = np.broadcast_to(np.asarray(col, float), (n, 3))
    rp = lambda a: np.repeat(np.asarray(a, float), 10, 0)
    th = np.broadcast_to(np.asarray(thru, float), (n, 3)) if np.ndim(thru) else np.full((n, 3), float(thru))
    H.add(V.reshape(-1, 3), F, N.reshape(-1, 3), rp(col), rp(th), rp(np.broadcast_to(np.asarray(shine, float), (n,))))


def wood(H, pts, r, col, nseg=6, rough=0.0, seed=0, shine=0.0):
    """A branch along pts, r thick (one number a point), coloured col (linear, (3,) or one a point)."""
    pts = np.asarray(pts, float)
    V, F, u, v = tube(pts, np.broadcast_to(np.asarray(r, float), (len(pts),)), nseg)
    n = len(pts)
    ax = np.repeat(pts, nseg, 0)
    N = nrm(V - ax)
    if rough:
        k = sinnoise(V, seed, 0.25, 12)
        V = ax + (V - ax) * (1 + rough * k)[:, None]
    col = np.asarray(col, float)
    if col.ndim == 2:
        col = np.repeat(col, nseg, 0)
    H.add(V, F, N, col, 0.0, shine, wood=True)


# --------------------------------------------------------------------------- triangles to pixels

def frags(x, y, z, F, W, H, chunk=4_000_000):
    """Every pixel each triangle covers: pixel number, depth, triangle, two of its weights."""
    x0, x1, x2 = x[F[:, 0]], x[F[:, 1]], x[F[:, 2]]
    y0, y1, y2 = y[F[:, 0]], y[F[:, 1]], y[F[:, 2]]
    ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
    ax, bx = np.floor(np.minimum(np.minimum(x0, x1), x2) + 0.5).astype(int), np.ceil(np.maximum(np.maximum(x0, x1), x2) - 0.5).astype(int)
    ay, by = np.floor(np.minimum(np.minimum(y0, y1), y2) + 0.5).astype(int), np.ceil(np.maximum(np.maximum(y0, y1), y2) - 0.5).astype(int)
    ext = np.maximum(bx - ax, by - ay) + 1
    ok = (np.abs(ar) > 1e-9) & (bx >= 0) & (by >= 0) & (ax < W) & (ay < H) & (ext > 0)
    out = []
    B, left = 1, ok.copy()
    while left.any():
        s = np.nonzero(left & (ext <= B))[0]
        left[s] = False
        step = max(1, chunk // (B * B))
        for i in range(0, len(s), step):
            t = s[i:i + step]
            gx = ax[t, None, None] + np.arange(B)[None, None, :]
            gy = ay[t, None, None] + np.arange(B)[None, :, None]
            cx, cy, e = gx + 0.5, gy + 0.5, (lambda a: a[t, None, None])
            w0 = ((e(x1) - cx) * (e(y2) - cy) - (e(x2) - cx) * (e(y1) - cy)) / e(ar)
            w1 = ((e(x2) - cx) * (e(y0) - cy) - (e(x0) - cx) * (e(y2) - cy)) / e(ar)
            m = (w0 >= 0) & (w1 >= 0) & (w0 + w1 <= 1) & (gx >= 0) & (gx < W) & (gy >= 0) & (gy < H)
            k, r, c = np.nonzero(m)
            f = t[k]
            w0, w1 = w0[m], w1[m]
            out.append(((ay[f] + r) * W + ax[f] + c, w0 * z[F[f, 0]] + w1 * z[F[f, 1]] + (1 - w0 - w1) * z[F[f, 2]], f, w0, w1))
        B *= 2
    if not out:
        return (np.zeros(0, int), np.zeros(0), np.zeros(0, int), np.zeros(0), np.zeros(0))
    return tuple(np.concatenate([o[k] for o in out]) for k in range(5))


class Dark:
    """How many leaves lie between a point and a far light along d (and, turned round, the light from -d)."""

    def __init__(self, V, F, isw, d, k):
        d = nrm(d)
        a = nrm(np.cross(d, [0.3, 0.1, 1.0] if abs(d[2]) < 0.95 else [1.0, 0.2, 0]))
        b = np.cross(d, a)
        self.a, self.b, self.d, self.k = a, b, d, k
        u, v, w = V @ a, V @ b, V @ d
        self.u0, self.v0 = u.min() - 2, v.min() - 2
        self.W, self.H = int((u.max() - self.u0 + 4) * k) + 2, int((v.max() - self.v0 + 4) * k) + 2
        self.w0, self.w1 = w.min() - 1, w.max() + 1
        self.keys = []
        for m in (~isw, isw):
            if m.any():
                p, z, *_ = frags((u - self.u0) * k, (v - self.v0) * k, w, F[m], self.W, self.H)
                self.keys.append(np.sort(p + (z - self.w0) / (self.w1 - self.w0) * 0.999))
            else:
                self.keys.append(np.zeros(0))

    def layers(self, P, bias=0.5, jx=0.0, jy=0.0, both=False):
        """(leaves, wood) between each P and the light at d; with both, also those on the other side."""
        x, y = ((P @ self.a - self.u0) * self.k + jx).astype(int), ((P @ self.b - self.v0) * self.k + jy).astype(int)
        ins = (x >= 0) & (y >= 0) & (x < self.W) & (y < self.H)
        p = np.where(ins, y * self.W + x, -5)
        w = P @ self.d
        q = lambda s: np.clip((w + s - self.w0) / (self.w1 - self.w0), 0, 1) * 0.999
        r = []
        for K in self.keys:
            r.append(np.searchsorted(K, p + 1) - np.searchsorted(K, p + q(bias)))
        if both:
            for K in self.keys:
                r.append(np.searchsorted(K, p + q(-bias)) - np.searchsorted(K, p))
        return r


def sky_dirs(n):
    """n directions over the upper half, evenly."""
    i = np.arange(n) + 0.5
    z = i / n
    a = np.pi * (1 + 5 ** 0.5) * i
    r = np.sqrt(1 - z * z)
    return np.stack([r * np.cos(a), r * np.sin(a), z], -1)


# sun and sky (linear), the light the ground throws back, and the shadow: near r3d's, so that new and old stand together
LIGHTS = {
    'autumn': dict(sun=(1.0, 0.90, 0.74), sky=(0.66, 0.70, 0.78), ground=(0.42, 0.27, 0.15), shadow='#1a0e05', op=0.60),
    'jungle': dict(sun=(1.0, 0.93, 0.80), sky=(0.60, 0.72, 0.88), ground=(0.22, 0.30, 0.12), shadow='#0b1206', op=0.66),
    'tropical': dict(sun=(1.0, 0.94, 0.82), sky=(0.66, 0.78, 0.92), ground=(0.80, 0.68, 0.48), shadow='#2a2113', op=0.45),
}


def photo(H, env, out=None, size=256, ss=4, at=(128, 128), tau=(0.30, 0.30, 0.12), sun_k=3.3, sky_k=0.5, ground_k=0.35, nsky=44, nsun=10,
          contact=0.32, quick=False, elev=ELEV, op=None, soft=0.8, **dev):
    """Take the picture. `at`: where the world's (0, 0, 0) falls in it. `tau`: the share (r, g, b) of light that gets past one leaf.
    `op`, `soft`: how dark the sun's shadow on the ground is, if not the region's own, and how soft its edge.
    What was caught is kept beside `out` as .npy, so that develop() can be tried again without taking it anew; `dev` goes to develop()."""
    if quick:
        nsky, nsun, ss = 16, 4, 2
    E = LIGHTS[env]
    V, N, K, T, S, F, isw = H.arrays()
    SE, CE = np.sin(elev), np.cos(elev)
    cam = np.array([0.0, -CE, SE])
    n = size * ss
    px, py = (V[:, 0] + at[0]) * ss, (-(V[:, 1] * SE + V[:, 2] * CE) + at[1]) * ss
    p, z, f, w0, w1 = frags(px, py, V @ cam, F, n, n)
    o = np.lexsort((-z, p))
    p, f, w0, w1 = p[o], f[o], w0[o], w1[o]
    first = np.ones(len(p), bool)
    first[1:] = p[1:] != p[:-1]
    p, f, w0, w1 = p[first], f[first], w0[first], w1[first]
    tr = F[f]
    ip = lambda A: (A[tr[:, 0]].T * w0 + A[tr[:, 1]].T * w1 + A[tr[:, 2]].T * (1 - w0 - w1)).T
    Pp, Np, Kp, Tp, Sp = ip(V), nrm(ip(N)), ip(K), ip(T), ip(S)
    face = (Np @ cam) < 0
    Np[face] *= -1
    tau = np.asarray(tau, float)
    Lsun, Lsky, Lgr = (np.asarray(E[c]) for c in ('sun', 'sky', 'ground'))
    past = lambda c, w: tau[None] ** np.minimum(c, 12)[:, None] * (w == 0)[:, None]
    # --- the sky (and the ground below), worked out at the corners of the triangles, for both faces of each
    # (corners that share a place and a normal, a leaf half's, share one sample)
    key = np.round(np.concatenate([V * 2, N * 8], 1)).astype(np.int64)
    use = np.unique(tr)
    _, inv = np.unique(key[use], axis=0, return_inverse=True)
    inv = inv.ravel()
    m = inv.max() + 1
    cnt = np.bincount(inv, minlength=m)[:, None]
    A = np.stack([np.bincount(inv, V[use, c], m) for c in range(3)], -1) / cnt
    B = nrm(np.stack([np.bincount(inv, N[use, c], m) for c in range(3)], -1))
    up, dn = np.zeros((m, 3)), np.zeros((m, 3))
    # ground points, for its shadow
    gn = size
    gx, gy = np.meshgrid(np.arange(gn) + 0.5, np.arange(gn) + 0.5)
    G = np.stack([(gx.ravel() / gn * size - at[0]), -(gy.ravel() / gn * size - at[1]) / SE, np.full(gn * gn, 0.02)], -1)
    gsky, gtot = np.zeros(gn * gn), 0
    for d in sky_dirs(nsky):
        dk = Dark(V, F, isw, d, 1.6)
        a, aw, b, bw = dk.layers(A, 0.7, both=True)
        t1, t2 = past(a, aw) * Lsky * (0.75 + 0.5 * max(0, d @ LIGHT)), past(b, bw) * Lgr * ground_k / sky_k
        c = B @ d
        w = 2.0 / nsky
        up += w * (np.maximum(c, 0)[:, None] * t1 + np.maximum(-c, 0)[:, None] * t2)
        dn += w * (np.maximum(-c, 0)[:, None] * t1 + np.maximum(c, 0)[:, None] * t2)
        a, aw = dk.layers(G, 0.4)
        gsky += d[2] * (0.25 ** np.minimum(a, 8)) * (aw == 0)
        gtot += d[2]
    back = np.zeros(len(V), int)
    back[use] = inv
    EU, ED = up[back], dn[back]
    eu, ed = ip(EU), ip(ED)
    eu[face], ed[face] = ed[face].copy(), eu[face].copy()
    # --- the sun, at every pixel
    rng = np.random.default_rng(5)
    s_top, s_back, gs = np.zeros((len(p), 3)), np.zeros((len(p), 3)), np.zeros(gn * gn)
    ea = nrm(np.cross(LIGHT, [0, 0, 1.0]))
    eb = np.cross(LIGHT, ea)
    half = nrm(LIGHT + cam)
    for i in range(nsun):
        a = 2.399963 * i
        r = np.sqrt((i + 0.5) / nsun) * 0.045
        d = nrm(LIGHT + ea * np.cos(a) * r + eb * np.sin(a) * r)
        dk = Dark(V, F, isw, d, 3.0)
        c, cw = dk.layers(Pp + np.sign(Np @ d)[:, None] * Np * 0.25, 0.45, rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.5))
        t = past(c, cw) / nsun
        cs = Np @ d
        s_top += np.maximum(cs, 0)[:, None] * t
        s_back += np.maximum(-cs, 0)[:, None] * t
        c, cw = dk.layers(G, 0.3)
        gs += (0.13 ** np.minimum(c, 8)) * (cw == 0) / nsun
    # --- colour
    top = s_top * Lsun * sun_k / 2 + eu * sky_k
    und = s_back * Lsun * sun_k / 2 + ed * sky_k
    col = Kp * top + Kp ** 0.85 * Tp * und
    sh = np.clip(Np @ half, 0, 1) ** 26 * Sp
    col += (s_top.max(1) * sh)[:, None] * Lsun * sun_k + (Sp * 0.16)[:, None] * eu * sky_k
    # --- the ground's shadow
    dim = 1 - (1 - (1 - gs) * (E['op'] if op is None else op)) * (1 - contact * (1 - gsky / gtot))
    dim = ndimage.gaussian_filter(dim.reshape(gn, gn), soft)
    big = np.kron(dim, np.ones((ss, ss)))
    img = np.zeros((n * n, 4))
    img[:, :3] = lin(E['shadow']) * big.ravel()[:, None]
    img[:, 3] = big.ravel()
    img[p, :3] = col
    img[p, 3] = 1
    cover = np.zeros(n * n)
    cover[p] = 1
    img = img.reshape(n, n, 4)
    img = img.reshape(size, ss, size, ss, 4).mean((1, 3))
    img = np.concatenate([img, (cover.reshape(size, ss, size, ss).mean((1, 3)))[..., None]], -1).astype(np.float32)
    if out:
        os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
        np.save(out[:-4] + '.npy', img)
    return develop(img, E['shadow'], out, **dev)


def develop(img, shadow, out=None, expo=1.0, sat=1.0, clarity=0.7, fine=4.0, wide=30.0, knee=0.72, tint=(1, 1, 1)):
    """From the light that was caught to the finished picture. clarity: how far the boughs' own light and dark is brought out over the leaves'
    glitter (a photograph's local contrast), so that a crown still has its shape when it is 40 pixels wide."""
    size = img.shape[0]
    rgb, a, c = img[..., :3].astype(float), img[..., 3:4].astype(float), img[..., 4:5].astype(float)
    dark = lin(shadow) * (a - c)  # (the ground's shadow in it)
    sh = np.maximum(a - c - 0.07 * (1 - c), 0) / 0.93  # (its faint far end left out: it would show as a square round the plant)
    leaf = np.maximum(rgb - dark, 0) * expo * np.asarray(tint)
    g = leaf @ np.array([0.30, 0.59, 0.11])
    blur = lambda x, s: ndimage.gaussian_filter(x, s)
    low = lambda s: blur(g, s) / np.maximum(blur(c[..., 0], s), 0.02)
    k = np.clip((low(fine) + 1e-4) / (low(wide) + 1e-4), 0.25, 3) ** clarity
    leaf *= k[..., None]
    g *= k
    leaf = np.maximum(g[..., None] + (leaf - g[..., None]) * sat, 0)
    u = leaf / np.maximum(c, 1e-4)
    # (the brightest leaves roll off as film does)
    u = np.where(u > knee, knee + (1 - knee) * (1 - np.exp(-(u - knee) / (1 - knee))), u)
    img = np.concatenate([u * c + lin(shadow) * sh, c + sh], -1)
    a = img[..., 3:4]
    rgb = np.where(a > 1e-4, img[..., :3] / np.maximum(a, 1e-4), 0)
    rgb = np.clip(rgb, 0, 1) ** (1 / 2.2)
    # (nothing may touch the picture's edge)
    e = np.minimum(np.arange(size), np.arange(size)[::-1])
    a = a * np.minimum(1, np.minimum(e[:, None], e[None]) / 6.0)[..., None]
    im = Image.fromarray((np.concatenate([rgb, a], -1) * 255 + 0.5).astype(np.uint8), 'RGBA')
    A8 = np.asarray(im)[..., 3]
    ys, xs = np.nonzero(A8 > 200)
    y2, x2 = np.nonzero(A8 > 4)
    body = np.asarray(im)[A8 > 250][:, :3]
    print(f'{out}: body x {xs.min()}..{xs.max()} y {ys.min()}..{ys.max()}, all x {x2.min()}..{x2.max()} y {y2.min()}..{y2.max()}, mean {body.mean(0).round()} spread {body.mean(1).std():.0f}', flush=True)
    if out:
        im.save(out)
    return im

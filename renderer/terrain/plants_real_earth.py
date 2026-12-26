"""The plants sown from Earth, as an overhead photograph shows them (the new land look).

  python3 plants_real_earth.py <outDir> [name ...] [quick]     draw them
  python3 plants_real_earth.py install <outDir> [name ...]     put them in art/biomes

Names: autumn-1 red maple, autumn-2 two yellow birches, autumn-3 brown oak, autumn-6 crimson barberry, jungle-4 pale tree,
jungle-5 mossy log, tropical-6 sword fern. Writes <name>.png (256 x 256, its shadow in it).

A tree is grown from the outside in: where its twigs end is scattered over an uneven, lumpy crown, those ends are gathered
into branches and the branches into limbs, each gathering drawn a little together, so that gaps open between the boughs as
they do in a real crown. Every twig carries a small spray of leaves, each leaf its own size, tilt and colour.
"""
import os
import sys
import numpy as np
from PIL import Image
from scipy.cluster.vq import kmeans2
from plants_real_light import *
from r3d import gf, vertex_normals

UP = np.array([0, 0, 1.0])


def bend(a, b, sag=0.0, n=7, wob=0.0, rng=None):
    """A curved line from a to b, bowed up by sag (a share of its length)."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0, 1, n)[:, None]
    L = np.linalg.norm(b - a)
    p = a + (b - a) * t + UP * (np.sin(np.pi * t) * sag * L)
    if wob and rng is not None:
        w = rng.normal(size=(2, 3)) * wob * L
        p = p + np.sin(np.pi * t) * w[0] + np.sin(2 * np.pi * t) * w[1] * 0.6
    return p


def gather(P, k, rng):
    """P gathered into k groups by nearness: (their middles, which group each is in)."""
    c, l = kmeans2(P, P[rng.choice(len(P), k, replace=False)], minit='matrix', iter=12, seed=1)
    return c, l


def tree(H, rng, base, R, z, twigs, limbs, branches, colour, per=20, leaf=(3.6, 2.3), spray=8.5, lumps=0.12, tight=(0.93, 0.86),
         flat=2.4, shell=0.74, bark='#4a3b2e', trunk=4.2, thru=(0.55, 0.42, 0.25), bare=0.03, uneven=0.10, droop=0.35, dome=(0.35, 0.9),
         shine=0.05, tilt=0.42, lean=(0, 0), skirt=0.45, fork=0.35, fit=True, out=(0.95, 0.5)):
    """One tree at base. R: (rx, ry) of its crown; z: (underside, top) of it; colour: see turning()."""
    bx, by = base
    z0, z1 = z
    n = twigs
    th = rng.uniform(0, 2 * np.pi, n)
    rho = np.sqrt(rng.uniform(0, 1, n))
    # an outline that is no circle: slow swings of the radius, and a few notches
    ph = rng.uniform(0, 2 * np.pi, 6)
    f = 1 + sum(lumps * rng.uniform(0.6, 1.2) * w * np.cos(k * th + ph[k % 6]) for k, w in ((2, 0.3), (3, 0.6), (5, 0.6), (7, 0.45), (8, 0.3)))
    top = z0 + (z1 - z0) * np.clip(1 - rho ** flat, 0, 1) ** 0.62
    low = z0 - (z1 - z0) * skirt * rng.uniform(0, 1, n) ** 1.5 * smoothstep(0.75, 1.0, rho)
    d = 1 - (1 - shell) * rng.uniform(0, 1, n) ** 1.6
    foc = np.array([bx + lean[0] * 0.3, by + lean[1] * 0.3, z0 * 0.8])
    P = np.stack([bx + lean[0] + R[0] * f * rho * np.cos(th), by + lean[1] + R[1] * f * rho * np.sin(th), np.where(rho > 0.86, top + (low - z0), top)], -1)
    P = foc + (P - foc) * d[:, None]
    # twigs into branches, branches into limbs, each a little apart from its neighbours and at its own height
    bc, bl = gather(P, branches, rng)
    lc, ll = gather(bc, limbs, rng)
    push = 1 + rng.normal(size=limbs) * uneven
    lc2 = foc + (lc - foc) * push[:, None] + UP * (rng.normal(size=limbs) * uneven * (z1 - z0) * 0.9)[:, None]
    bc2 = lc2[ll] + (bc - lc[ll]) * tight[0] + UP * (rng.normal(size=branches) * uneven * (z1 - z0) * 0.7)[:, None]
    # every limb and every branch holds its twigs up in a dome of its own: high in the middle, falling away to the gaps
    ob = nrm(bc2 - foc) * 0.6 + UP * 0.6
    q = np.linalg.norm(bc - lc[ll], axis=1)
    bc2 = bc2 - ob * (dome[0] * q * q / max(q.mean() * 2, 1))[:, None]
    P2 = bc2[bl] + (P - bc[bl]) * tight[1]
    q = np.linalg.norm(P - bc[bl], axis=1)
    P2 = P2 - ob[bl] * (dome[1] * q * q / max(q.mean() * 2, 1))[:, None]
    # the crown fills the room it is given
    if fit:
        for k in (0, 1):
            a, b = np.quantile(P2[:, k], (0.004, 0.996))
            m0, g = (a + b) / 2, 2 * (R[k] - spray * 0.75) / (b - a)
            for A in (P2, bc2, lc2):
                A[:, k] = (A[:, k] - m0) * g + base[k] + lean[k]
    dead = rng.uniform(size=branches) < bare
    wd = lin(bark)
    # trunk, limbs, branches, twigs
    ftop = np.array([bx + lean[0] * 0.25, by + lean[1] * 0.25, z0 * (0.62 + fork * 0.4)])
    wood(H, bend((bx, by, -1), ftop, 0, 6, 0.03, rng), np.linspace(trunk, trunk * 0.7, 6), wd, 8, 0.08)
    for i in range(limbs):
        mine = np.nonzero(ll == i)[0]
        if not len(mine):
            continue
        a = np.array([bx, by, 0]) + (ftop - [bx, by, 0]) * rng.uniform(0.7, 1.0)
        e = lc2[i] * 0.82 + foc * 0.18 - UP * 5
        lp = bend(a, e, 0.06, 9, 0.05, rng)
        lr = np.linspace(trunk * 0.55, trunk * 0.24, 9)
        wood(H, lp, lr, wd, 6, 0.06)
        for j in mine:
            tw = np.nonzero(bl == j)[0]
            if not len(tw):
                continue
            k = int(np.clip(rng.normal(6.5, 1.5), 3, 8))
            be = bc2[j] - nrm(bc2[j] - foc) * 6
            bp = bend(lp[k], be, 0.08, 6, 0.05, rng)
            wood(H, bp, np.linspace(lr[k] * 0.7, 0.7, 6), wd, 5)
            for q in tw:
                s = bp[int(rng.integers(3, 6))]
                wood(H, bend(s, P2[q], 0.07, 4, 0.05, rng), np.linspace(0.62, 0.25, 4), wd * 1.1, 4)
    # leaves: a small domed spray round each twig's end
    live = np.nonzero(~dead[bl])[0]
    cnt = np.maximum(3, rng.poisson(per * np.exp(rng.normal(size=len(live)) * 0.22)))
    t = np.repeat(live, cnt)
    m = len(t)
    o = nrm(P2 - foc)
    o[:, 2] = np.maximum(o[:, 2], 0.05)
    face = nrm(o * out[0] + UP * out[1] + rng.normal(size=(n, 3)) * 0.2)[t]
    e1 = nrm(np.cross(face, [0.3, 1, 0.2]))
    e2 = np.cross(face, e1)
    a, r = rng.uniform(0, 2 * np.pi, m), np.sqrt(rng.uniform(0, 1, m))
    size = spray * np.exp(rng.normal(size=n) * 0.22)[t]
    rad = e1 * np.cos(a)[:, None] + e2 * np.sin(a)[:, None]
    p = P2[t] + rad * (r * size)[:, None] + face * (size * (0.10 - 0.42 * r ** 2) + rng.normal(size=m) * size * 0.16)[:, None]
    D = nrm(rad * 0.8 + o[t] * 0.45 - face * droop * (0.4 + r[:, None]) + rng.normal(size=(m, 3)) * 0.42)
    U = nrm(face + rad * (0.45 * r[:, None]) + rng.normal(size=(m, 3)) * tilt)
    L = leaf[0] * np.exp(rng.normal(size=m) * 0.22)
    W = leaf[1] * np.exp(rng.normal(size=m) * 0.18) * L / leaf[0]
    K = colour(rng, p, t, bl[t], ll[bl[t]], r)
    K = K * np.exp(rng.normal(size=branches) * 0.10)[bl[t]][:, None]
    leaves(H, p - D * (L * 0.3)[:, None], D, U, L, W, K, thru=np.asarray(thru), shine=shine * rng.uniform(0, 2, m) , fold=rng.uniform(0.1, 0.6, m), curl=rng.uniform(0, 0.35, m), rng=rng)
    return dict(leaves=m)


def ramp(rng, cols, x, jitter=0.10, hue=0.05):
    """Leaf colours along a row of colours, x 0..1 along it (linear)."""
    c = np.stack([C(k) for k in cols])
    x = np.clip(x, 0, 1) * (len(c) - 1)
    i = np.minimum(x.astype(int), len(c) - 2)
    c = c[i] + (c[i + 1] - c[i]) * (x - i)[:, None]
    n = len(x)
    c = c * (1 + rng.normal(size=(n, 1)) * jitter) * (1 + rng.normal(size=(n, 3)) * hue)
    return np.clip(c, 0.01, 1) ** 2.2


def turning(cols, seed, mid=0.5, slow=0.22, bough=0.10, each=0.12, freq=0.018, brown=0.03, dead='#5a3a22'):
    """Autumn's way of colouring a crown: it drifts from one side to the other, differs a little bough by bough and leaf by leaf."""
    def f(rng, p, t, b, l, r):
        x = mid + slow * sinnoise(p, seed, freq, 8) + bough * rng.normal(size=b.max() + 1)[b] + each * rng.normal(size=len(p))
        c = ramp(rng, cols, x)
        d = rng.uniform(size=len(p)) < brown
        c[d] = lin(dead) * rng.uniform(0.6, 1.4, (d.sum(), 1))
        return c
    return f


def autumn_1(q):
    """A red maple: rugged boughs in crimson and scarlet, orange where the sun has been at them longest."""
    rng, H = np.random.default_rng(14), Heap()
    tree(H, rng, (0, 0), (92, 82), (62, 124), 1300, 12, 64, per=25, tight=(0.88, 0.80), dome=(1.5, 1.7), shell=0.55, spray=7.8, lumps=0.05,
         uneven=0.08, out=(1.1, 0.4), bark='#3a2a1e', shine=0.02, thru=(0.5, 0.30, 0.15),
         colour=turning(['#5e1e14', '#7c2817', '#96341c', '#aa4622', '#ba602c', '#c4873e'], 17, 0.50, slow=0.27))
    return photo(H, 'autumn', at=(112, 129), tau=(0.25, 0.08, 0.03), expo=1.18, clarity=0.8, **q)


def autumn_2(q):
    """Two birches, one behind the other: thin airy crowns of small gold leaves, white limbs showing through, a little green left."""
    rng, H = np.random.default_rng(24), Heap()
    gold = ['#6f6a2a', '#94802c', '#b08c2e', '#c49c36', '#cfae4c', '#b88734', '#8e5f28']
    for i, (b, R, z, n, li, br) in enumerate([((-48, 32), (58, 55), (68, 132), 640, 10, 30), ((29, -20), (50, 47), (56, 112), 480, 8, 24)]):
        tree(H, rng, b, R, z, n, li, br, per=22, tight=(0.84, 0.76), dome=(1.6, 1.9), shell=0.5, spray=7, lumps=0.10, leaf=(3.0, 2.3), flat=2.0,
             out=(1.0, 0.45), bark='#8d8370', trunk=2.4, shine=0.03, thru=(0.62, 0.5, 0.16), droop=0.55, tilt=0.5, bare=0.0,
             colour=turning(gold, 5 + i, 0.50, each=0.13))
    return photo(H, 'autumn', at=(127, 134), tau=(0.26, 0.17, 0.05), clarity=0.85, tint=(1.02, 0.95, 0.9), **q)


def autumn_3(q):
    """The old oak beside them: broad and heavy, brown and amber, a little dull green still in it."""
    rng, H = np.random.default_rng(59), Heap()
    tree(H, rng, (0, 0), (94, 84), (62, 122), 1400, 14, 68, per=28, tight=(0.88, 0.80), dome=(1.6, 1.7), shell=0.5, spray=7.8, lumps=0.05,
         uneven=0.08, out=(1.1, 0.4), bark='#40332a', trunk=5.5, shine=0.02, thru=(0.42, 0.32, 0.16),
         colour=turning(['#5e5a2c', '#74602f', '#896838', '#9a723c', '#965f33', '#82482a', '#683720'], 27, 0.62, slow=0.24))
    return photo(H, 'autumn', at=(112, 128), tau=(0.25, 0.16, 0.06), expo=1.15, clarity=0.9, **q)


def jungle_4(q):
    """A pale tree, honey locust or young ash: three light stems from one foot, thin yellow-green crowns, limbs and ground showing through."""
    rng, H = np.random.default_rng(44), Heap()
    pale = ['#4a6a30', '#5f8039', '#749647', '#8aa957', '#9fb868', '#a9ae60']
    for i, (l, R, z, n, li, br) in enumerate([((-42, 24), (49, 45), (64, 120), 470, 9, 30), ((42, 35), (46, 41), (60, 112), 400, 8, 26), ((9, -42), (48, 45), (54, 104), 440, 9, 28)]):
        tree(H, rng, (l[0] * 0.12, l[1] * 0.12), R, z, n, li, br, per=22, tight=(0.86, 0.80), dome=(1.3, 1.3), shell=0.5, spray=7.5, lumps=0.10,
             leaf=(3.2, 1.7), flat=2.0, out=(1.0, 0.45), bark='#5c5638', trunk=2.4, shine=0.03, thru=(0.5, 0.6, 0.2), droop=0.4, tilt=0.5,
             lean=(l[0] * 0.88, l[1] * 0.88), colour=turning(pale, 15 + i, 0.52, each=0.12, brown=0.012))
    return photo(H, 'jungle', at=(115, 124), tau=(0.22, 0.30, 0.09), expo=1.12, clarity=0.8, **q)


def cane(p, yaw, L, p0, p1, n=10, sway=0.0):
    """An arching stem from p: setting out at compass yaw and climb p0 (radians), bending over to p1 at its tip, swaying sideways."""
    t = np.linspace(0, 1, n)
    c, y = p0 + (p1 - p0) * t ** 1.15, yaw + sway * t ** 1.5
    d = np.stack([np.cos(c) * np.cos(y), np.cos(c) * np.sin(y), np.sin(c)], -1)
    q = np.asarray(p, float) + np.concatenate([np.zeros((1, 3)), np.cumsum((d[:-1] + d[1:]) / 2 * L / (n - 1), 0)])
    return q, d


def along(pts, s):
    """Points and headings at the shares s (0..1) of a line's length."""
    n = len(pts) - 1
    i = np.minimum((s * n).astype(int), n - 1)
    f = (s * n - i)[:, None]
    return pts[i] + (pts[i + 1] - pts[i]) * f, nrm(pts[i + 1] - pts[i])


def autumn_6(q):
    """A barberry: four mounds grown into one low bush, small wine-red leaves, arching canes thrown out past its edges."""
    rng, H = np.random.default_rng(61), Heap()
    wine = ['#3e0f1a', '#561522', '#6e1c29', '#84262e', '#963432', '#a44c3a']
    turn = turning(wine, 9, 0.46, slow=0.16, bough=0.13, each=0.11, freq=0.024, brown=0.015)
    for (x, y, rx, ry, h, n, li, br) in ((-40, 24, 50, 46, 60, 560, 9, 34), (40, 36, 44, 40, 52, 430, 8, 28), (-8, -32, 50, 44, 56, 540, 9, 34), (48, -12, 42, 40, 44, 380, 7, 25)):
        tree(H, rng, (x, y), (rx, ry), (12, h), n, li, br, turn, per=19, tight=(0.82, 0.78), dome=(1.5, 1.5), shell=0.5, spray=6.2, lumps=0.10, leaf=(3.6, 2.0), flat=2.0,
             out=(1.15, 0.35), bark='#3c211c', trunk=2.0, shine=0.03, thru=(0.5, 0.22, 0.16), droop=0.3, tilt=0.45, skirt=0.15, bare=0.02, uneven=0.13)
        for k in range(int(rx * 0.24)):
            yaw = rng.uniform(0, 2 * np.pi)
            c, _ = cane((x + rng.normal() * 6, y + rng.normal() * 6, 0), yaw, (rx + ry) / 2 * rng.uniform(1.0, 1.55), np.radians(rng.uniform(52, 84)), np.radians(rng.uniform(-50, -5)), 12, rng.normal() * 0.4)
            c[:, 2] = np.maximum(c[:, 2] * h / 46, 1)
            wood(H, c, np.linspace(0.8, 0.25, 12), lin('#4a2a22'), 4)
            m = 13
            P, D = along(c, np.clip(np.linspace(0.45, 1, m) + rng.normal(size=m) * 0.02, 0, 1))
            t = np.repeat(np.arange(m), rng.poisson(4.5, m) + 1)
            m = len(t)
            d = nrm(rng.normal(size=(m, 3)) * [1, 1, 0.5] + D[t] * 0.7)
            L = 4.3 * np.exp(rng.normal(size=m) * 0.24)
            leaves(H, P[t], d, nrm(UP * 0.8 + rng.normal(size=(m, 3)) * 0.4), L, L * 0.55, ramp(rng, wine, 0.55 + 0.15 * rng.normal() + 0.1 * rng.normal(size=m)), thru=np.array([0.5, 0.22, 0.16]), shine=0.03, curl=0.2, rng=rng)
    return photo(H, 'autumn', at=(123, 131), tau=(0.24, 0.06, 0.05), clarity=0.8, tint=(1.0, 1.0, 0.86), **q)


def frond(H, rng, o, yaw, L, p0, p1, pairs, pl, pw, cols, x=0.5, sway=0.0, roll=0.0, gap=0.0, rib='#5a5a2a', dead=0.0, start=0.10, thru=(0.45, 0.6, 0.2), shine=0.05, shape=0.62, each=0.09, slack=0.35):
    """One fern frond: a rib and its two rows of narrow leaflets, longest a third of the way up, none quite like the next."""
    c, _ = cane(o, yaw, L, p0, p1, 16, sway)
    c[:, 2] = np.maximum(c[:, 2], 1.0 + 1.5 * np.linspace(1, 0, 16))
    wood(H, c, np.linspace(1.1, 0.25, 16) * (L / 90) ** 0.5, lin(rib), 5)
    s = np.linspace(start, 0.985, pairs)
    P, D, U, l, w, X = [], [], [], [], [], []
    sd = nrm(np.cross(np.gradient(c, axis=0), UP))
    tw = roll * np.linspace(0, 1, 16)
    for sg in (-1, 1):
        ss = np.clip(s + rng.normal(size=pairs) * 0.22 / pairs + sg * 0.25 / pairs, 0, 0.995)
        p, d = along(c, ss)
        e = nrm(np.cross(d, UP))
        n = np.cross(e, d)
        a = np.interp(ss, np.linspace(0, 1, 16), tw)[:, None]
        e, n = e * np.cos(a) + n * np.sin(a), n * np.cos(a) - e * np.sin(a)
        z = np.clip((ss - start) / (1 - start), 0, 1)
        prof = np.clip(np.sin(np.pi * np.clip(0.16 + 0.84 * z, 0, 1) ** shape) ** 0.75, 0.05, 1)
        k = rng.uniform(size=pairs) > gap
        ang = np.radians(74 - 34 * z ** 2) + rng.normal(size=pairs) * 0.09
        dd = nrm(d * np.cos(ang)[:, None] + e * (sg * np.sin(ang))[:, None] - n * (slack * rng.uniform(0.5, 1.5, pairs))[:, None] + rng.normal(size=(pairs, 3)) * 0.06)
        P.append(p[k]), D.append(dd[k]), U.append(nrm(n + rng.normal(size=(pairs, 3)) * 0.14 + e * sg * 0.12)[k])
        l.append((pl * prof * np.exp(rng.normal(size=pairs) * 0.09))[k]), w.append((pw * prof ** 0.5 * np.exp(rng.normal(size=pairs) * 0.10))[k]), X.append((z + rng.normal(size=pairs) * 0.0)[k])
    P, D, U, l, w, X = (np.concatenate(v) for v in (P, D, U, l, w, X))
    n = len(P)
    K = ramp(rng, cols, x + 0.10 * (X - 0.4) + each * rng.normal(size=n), 0.07, 0.03)
    b = rng.uniform(size=n) < dead
    K[b] = lin('#7d5f34') * rng.uniform(0.6, 1.3, (b.sum(), 1))
    l = np.where(b, l * rng.uniform(0.4, 1, n), l)
    leaves(H, P, D, U, l, w, K, thru=np.asarray(thru), shine=shine * rng.uniform(0.4, 1.6, n), fold=0.18, curl=rng.uniform(0.05, 0.32, n), wide=0.32, rng=rng)


def jungle_5(q):
    """A fallen trunk: rotting bark with bare wood where it has dropped off, a snapped end, moss on its back, shelf fungi and a
    tuft of small brown mushrooms in its shade, a fern at its far end, grass and litter grown up round it."""
    rng, H = np.random.default_rng(55), Heap()
    a, b = np.array([-101.0, 17.0, 0]), np.array([74.0, -24.0, 0])
    ax = nrm(b - a)
    sd = np.array([-ax[1], ax[0], 0])  # (away from us)
    nu, nv, Lt = 520, 150, np.linalg.norm(b - a)
    u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 2 * np.pi, nv, endpoint=False), indexing='ij')
    flat = np.stack([u * Lt, np.cos(v) * 14, np.sin(v) * 14], -1).reshape(-1, 3)
    n1, n2, n3 = (sinnoise(flat * k, sd_, f, 16).reshape(nu, nv) for k, sd_, f in (((0.22, 1, 1), 1, 0.30), ((0.35, 1, 1), 2, 0.75), ((1, 1, 1), 3, 0.05)))
    n4 = sinnoise(flat, 4, 0.13, 14).reshape(nu, nv)
    r = 15.5 - 4.2 * u + 1.2 * n3 + 1.4 * np.exp(-((u - 0.62) / 0.03) ** 2)
    bark = smoothstep(-0.62, -0.42, n3 * 0.45 + n4 * 0.6 + 0.10 * np.sin(v))  # (1 where the bark still holds)
    fur = np.clip(np.abs(n1) * 0.9 + np.abs(n2) * 0.45, 0, 1.6)
    r = r + bark * (0.5 + 1.25 * fur) + (1 - bark) * 0.12 * n2
    # the ends: splintered on the left, rotted down to nothing on the right
    k = np.arange(nv)
    jag = np.interp(np.arange(nv), np.sort(rng.choice(nv, 26, replace=False)), rng.uniform(0, 1, 26), period=nv) ** 2 * 0.075
    jag2 = np.interp(np.arange(nv), np.sort(rng.choice(nv, 20, replace=False)), rng.uniform(0, 1, 20), period=nv) ** 1.5 * 0.05
    ue = jag[None] + u * (1 - jag2[None] - jag[None])
    bow = np.stack([np.zeros_like(u), 3.5 * np.sin(ue * 2.4) - 1, 11 + 2.0 * np.sin(np.pi * ue) - 3 * ue], -1)
    P = a + ax * (ue * Lt)[..., None] + sd * (np.cos(v) * r + bow[..., 1])[..., None] + UP * (np.sin(v) * r * 0.94 + bow[..., 2])[..., None]
    P[..., 2] = np.maximum(P[..., 2], 0.1)
    F = gf(nu, nv, True)
    N = vertex_normals(P.reshape(-1, 3), F)
    ctr = a + ax * (ue * Lt)[..., None] + sd * bow[..., 1:2] + UP * bow[..., 2:3]
    N = np.where(((P - ctr).reshape(-1, 3) * N).sum(-1, keepdims=True) < 0, -N, N)
    kb = lin('#54402f') * (0.55 + 0.55 * fur[..., None]) * (1 + 0.16 * n4[..., None])
    kw = lin('#77634a') * (1 + 0.22 * n2[..., None] + 0.16 * n4[..., None])
    K = kb * bark[..., None] + kw * (1 - bark[..., None])
    K = K * (1 - 0.5 * (smoothstep(0.35, 0.0, np.abs(bark - 0.5)))[..., None])
    # damp and moss creep down from the top
    n5 = sinnoise(flat * (0.6, 1, 1), 6, 0.20, 14).reshape(nu, nv)
    mossy = np.clip(np.sin(v) * 0.75 + 0.18 * n3 + 0.42 * n4 + 0.42 * n5 + 0.12 * n1 - 0.40 - 0.9 * smoothstep(0.90, 1.0, u) - 0.7 * smoothstep(0.10, 0.0, u) - 0.25 * (1 - bark), 0, 1)
    K = K + (lin('#3e4d22') - K) * smoothstep(0.0, 0.3, mossy)[..., None] * 0.8
    H.add(P.reshape(-1, 3), F, N, np.clip(K, 0.004, 1).reshape(-1, 3), 0, 0.03, wood=True)
    # the hollow at the snapped end, and splinters
    m = 40
    for (e, s_, rr, cc) in ((0.035, -1, 13.0, '#2a1d13'), (0.97, 1, 9.5, '#3a2a1c')):
        c = a + ax * (e * Lt) + sd * (3.5 * np.sin(e * 2.4) - 1) + UP * (11 + 2 * np.sin(np.pi * e) - 3 * e)
        g = np.linspace(0, 2 * np.pi, m, endpoint=False)
        ring = c + sd * (np.cos(g) * rr)[:, None] + UP * (np.sin(g) * rr * 0.92)[:, None]
        ring[:, 2] = np.maximum(ring[:, 2], 0.1)
        V = np.concatenate([[c - ax * s_ * 5], ring])
        H.add(V, np.array([[0, 1 + i, 1 + (i + 1) % m] for i in range(m)]), np.tile(ax * s_ + UP * 0.2, (m + 1, 1)), np.concatenate([[lin(cc) * 0.3], np.tile(lin(cc), (m, 1))]), 0, 0, wood=True)
        for i in range(26):
            g = rng.uniform(0, 2 * np.pi)
            q0 = c + sd * np.cos(g) * rr * 0.93 + UP * max(np.sin(g) * rr * 0.86, -9) - ax * s_ * 3
            wood(H, np.stack([q0, q0 + ax * s_ * rng.uniform(4, 11) + rng.normal(size=3) * 0.7]), [rng.uniform(0.8, 1.5), 0.2], lin(['#8d7350', '#a08a66', '#6d553a'][i % 3]) * rng.uniform(0.6, 1.1), 4)
    # stubs of two limbs
    for (e, dr, L, r0) in ((0.40, sd * 0.9 + UP * 0.45 + ax * 0.35, 27, 4.0), (0.66, -sd * 0.55 + UP * 0.75 + ax * 0.5, 13, 3.2)):
        c = a + ax * (e * Lt) + UP * 13 + sd * (dr @ sd) * 8
        d = nrm(dr)
        p = bend(c, c + d * L, 0.05, 9, 0.03, rng)
        wood(H, p, np.linspace(r0, r0 * 0.55, 9), lin('#57473a'), 10, 0.10, 7)
        H.add(np.concatenate([[p[-1]], p[-1] + (sd * np.cos(np.linspace(0, 6.283, 9))[:, None] + UP * np.sin(np.linspace(0, 6.283, 9))[:, None]) * r0 * 0.55]), np.array([[0, i, i + 1] for i in range(1, 9)]), np.tile(d, (10, 1)), lin('#9a7f5a'), 0, 0, wood=True)
    # moss: a pile of tiny shoots wherever the damp holds
    w = mossy.ravel() ** 0.8
    j = rng.choice(len(w), 15000, p=w / w.sum())
    pm, nm_ = P.reshape(-1, 3)[j] + rng.normal(size=(len(j), 3)) * 0.35, N[j]
    thick = (w[j] * (0.6 + 0.4 * np.clip(n4.ravel()[j] + 0.6, 0, 1.6)))[:, None]
    x = 0.40 + 0.20 * n4.ravel()[j] + 0.14 * n2.ravel()[j] + 0.12 * rng.normal(size=len(j))
    K = ramp(rng, ['#2f4018', '#445a1f', '#5a7428', '#738a35', '#8e9a48'], x, 0.12, 0.05)
    leaves(H, pm + nm_ * thick * rng.uniform(0, 2.0, (len(j), 1)), nrm(nm_ * 0.7 + rng.normal(size=(len(j), 3)) * 0.6 + UP * 0.2), nrm(rng.normal(size=(len(j), 3)) + UP * 0.8), 2.2 * rng.uniform(0.6, 1.3, len(j)), 1.0, K, thru=np.array([0.5, 0.6, 0.2]), shine=0.0, rng=rng)
    # shelf fungi along the near side, in a tiered row and a pair
    for (e, g, w_, n_) in ((0.24, -2.6, 7.0, 5), (0.30, -2.35, 5.5, 4), (0.55, -2.5, 6.0, 3), (0.60, -2.75, 4.5, 3)):
        for i in range(n_):
            ee, gg, ww = e + rng.normal() * 0.014, g + (i - n_ / 2) * 0.17 + rng.normal() * 0.05, w_ * rng.uniform(0.6, 1.1)
            rr = 16.5 - 4.2 * ee
            c = a + ax * (ee * Lt) + sd * (np.cos(gg) * rr + 3.5 * np.sin(ee * 2.4) - 1) + UP * max(np.sin(gg) * rr * 0.94 + 12, 2)
            o = nrm(sd * np.cos(gg) + UP * 0.12)
            t, h = np.meshgrid(np.linspace(0, 1, 9), np.linspace(-1.75, 1.75, 17), indexing='ij')
            rim = 1 + 0.07 * np.sin(h * 5 + i) + 0.05 * np.sin(h * 9 + 2 * i)
            V = c + (o * (np.cos(h) * t * ww * rim)[..., None] + ax * (np.sin(h) * t * ww * 1.15 * rim)[..., None]) + UP * (1.6 * (1 - t ** 2) + 0.35 * np.sin(t * 14))[..., None]
            band = 0.5 + 0.5 * np.sin(t * 11 + rng.uniform(0, 6))
            kk = lin('#7a5a3a') + (lin('#b79a70') - lin('#7a5a3a')) * band[..., None]
            kk = kk + (lin('#d8c8a6') - kk) * smoothstep(0.82, 1.0, t)[..., None]
            FF = gf(9, 17)
            NN = vertex_normals(V.reshape(-1, 3), FF)
            NN = np.where(NN[:, 2:3] < 0, -NN, NN)
            H.add(V.reshape(-1, 3), FF, NN, (kk * rng.uniform(0.75, 1.05)).reshape(-1, 3), 0.1, 0.05, wood=True)
    # brown mushrooms, one crowded tuft and a few strays, rust-red to tan
    for (e, o_, n_, sp) in ((0.36, 24, 15, 5.0), (0.47, 27, 6, 3.4), (0.29, 30, 3, 5.5)):
        c0 = a + ax * (e * Lt) - sd * o_
        for i in range(n_):
            x, y = c0[:2] + rng.normal(size=2) * [sp * 1.25, sp * 0.8]
            h_, rr = rng.uniform(5, 9), rng.uniform(2.0, 4.1)
            top = np.array([x + rng.normal(), y + rng.normal(), h_])
            wood(H, bend((x, y, 0), top, 0, 4), [0.9, 0.8, 0.75, 0.8], lin('#b5a07c'), 5)
            t, g = np.meshgrid(np.linspace(0, 1, 7), np.linspace(0, 2 * np.pi, 14, endpoint=False), indexing='ij')
            wob = 1 + 0.08 * np.sin(2 * g + i) + 0.05 * np.sin(3 * g + 2 * i)
            tl = rng.normal(size=2) * 0.18
            V = np.stack([np.cos(g) * t * rr * wob, np.sin(g) * t * rr * wob, 0.62 * rr * (1 - t ** 2.2) + 0.35 * np.exp(-(t / 0.25) ** 2)], -1)
            V[..., 2] += V[..., 0] * tl[0] + V[..., 1] * tl[1]
            kk = lin('#55301a') + (lin(['#875028', '#74391f', '#946436'][i % 3]) - lin('#55301a')) * smoothstep(0.0, 0.6, t)[..., None]
            kk = kk + (lin('#c9a878') - kk) * (smoothstep(0.80, 1.0, t) * 0.7)[..., None]
            FF = gf(7, 14, True)
            NN = vertex_normals(V.reshape(-1, 3), FF)
            NN = np.where(NN[:, 2:3] < 0, -NN, NN)
            H.add((V + top).reshape(-1, 3), FF, NN, (kk * rng.uniform(0.7, 1.1)).reshape(-1, 3), 0.05, 0.10, wood=True)
    # the fern, and two small ones in the moss
    fern = ['#2c5226', '#3b6a2e', '#4c7d36', '#639144', '#86a452']
    for (o, n_, L_, pl) in (((84, 16, 3), 13, 41, 8.6), ((-30, 6, 24), 6, 15, 4.2), ((38, -16, 22), 5, 13, 3.8)):
        for i in range(n_):
            yaw = i * 2.399963 + rng.normal() * 0.3
            frond(H, rng, np.array(o, float), yaw, L_ * rng.uniform(0.62, 1.1), np.radians(rng.uniform(25, 62)), np.radians(rng.uniform(-38, -8)), int(11 + L_ * 0.2), pl, 2.5 * (pl / 8.6) ** 0.5,
                  fern, 0.45 + rng.normal() * 0.13, rng.normal() * 0.35, rng.normal() * 0.3, 0.05, '#5a6a30', dead=0.03, shine=0.04)
    # grass against the trunk, dead leaves and twigs on the ground
    n = 900
    e, f = rng.uniform(-0.01, 1.0, n), rng.choice([-1, 1], n, p=[0.6, 0.4])
    clump = sinnoise(np.stack([e * 90, f * 20, f * 0], -1), 12, 0.35, 8) > 0.15
    e, f = e[clump], f[clump]
    n = len(e)
    p = a + ax * (e * Lt)[:, None] + sd * (f * (14.5 - 3.5 * e + np.abs(rng.normal(size=n)) * 3) + 3.5 * np.sin(e * 2.4) - 1)[:, None]
    leaves(H, p, nrm(UP * 1.1 + sd * (f * 0.5)[:, None] + rng.normal(size=(n, 3)) * 0.55), nrm(rng.normal(size=(n, 3)) + sd * f[:, None]), rng.uniform(5, 11, n), 0.9, ramp(rng, ['#33521f', '#46692a', '#5f7f38', '#8a8f4c'], rng.uniform(0, 0.9, n)), thru=np.array([0.5, 0.6, 0.2]), curl=0.35, rng=rng)
    n = 60
    e, off = rng.uniform(-0.05, 1.08, n), rng.normal(size=n) * 14
    p = a + ax * (e * Lt)[:, None] + sd * (off + np.sign(off) * 14)[:, None] + UP * rng.uniform(0.3, 1.2, (n, 1))
    leaves(H, p, nrm(rng.normal(size=(n, 3)) * [1, 1, 0.12]), nrm(UP + rng.normal(size=(n, 3)) * 0.35), rng.uniform(3.5, 6.5, n), rng.uniform(2, 3.4, n), ramp(rng, ['#4a3420', '#6b4a2a', '#8a6636', '#8e7a48'], rng.uniform(0, 1, n)), thru=0.2, rng=rng)
    for i in range(7):
        e, off = rng.uniform(0, 1), rng.choice([-1, 1]) * rng.uniform(19, 34)
        p = a + ax * e * Lt + sd * off + UP * 0.8
        g = rng.uniform(0, np.pi)
        wood(H, bend(p, p + np.array([np.cos(g), np.sin(g), 0.05]) * rng.uniform(8, 20), 0.03, 5, 0.06, rng), np.linspace(0.8, 0.35, 5), lin('#5a4836'), 5)
    return photo(H, 'jungle', at=(127, 134), tau=(0.20, 0.28, 0.08), clarity=0.25, tint=(0.97, 1, 0.92), **q)


def tropical_6(q):
    """A sword fern: some thirty fronds of every length thrown out from one crown, the old ones brown and flat on the sand."""
    rng, H = np.random.default_rng(66), Heap()
    green = ['#1c3a20', '#264a28', '#305a2e', '#3c6a34', '#51793a', '#6f8a44']
    dry = ['#5a4526', '#77603a', '#8f7547', '#7a5a34']
    for k in range(5):
        frond(H, rng, (rng.normal() * 3, rng.normal() * 3, 2), rng.uniform(0, 2 * np.pi), rng.uniform(58, 88), np.radians(rng.uniform(5, 18)), np.radians(-8), 24, 11, 3.0, dry, rng.uniform(0.2, 0.8), rng.normal() * 0.5, rng.normal() * 0.6, 0.3, '#6a5030', thru=(0.3, 0.25, 0.1), shine=0.0, slack=0.1)
    n = 33
    for k in range(n):
        ring = k / n  # (outer, older fronds first: longer, lower, darker)
        yaw = k * 2.399963 + rng.normal() * 0.22
        L = (109 - 38 * ring) * rng.uniform(0.76, 1.05)
        frond(H, rng, (np.cos(yaw) * 3 + rng.normal(), np.sin(yaw) * 3 + rng.normal(), 3 + 3 * ring), yaw, L, np.radians(34 + 42 * ring + rng.normal() * 6), np.radians(rng.uniform(-44, -14) + 30 * ring), int(24 + L * 0.13), 14.5 * (L / 95) ** 0.7, 3.5,
              green, 0.30 + 0.28 * ring + rng.normal() * 0.10, rng.normal() * 0.35, rng.normal() * 0.45, 0.03 if k % 5 else 0.16, '#4d5a2c' if k % 4 else '#6a5a30', dead=0.02 if k % 6 else 0.12, shine=0.07)
    for k in range(4):  # young ones, still curled
        yaw = rng.uniform(0, 2 * np.pi)
        c, _ = cane((0, 0, 5), yaw, 20, np.radians(82), np.radians(-70), 9)
        wood(H, c, np.linspace(1.3, 1.6, 9), lin('#6f8040'), 6)
    return photo(H, 'tropical', at=(126, 122), tau=(0.16, 0.26, 0.06), clarity=0.3, **q)


def webp(png, dst, most):
    """The finished picture as the game keeps it: the best quality that stays under `most` bytes."""
    import io
    im = Image.open(png)
    for q in range(94, 40, -2):
        b = io.BytesIO()
        im.save(b, 'WEBP', quality=q, alpha_quality=min(100, q + 6), method=6)
        if b.tell() <= most:
            break
    open(dst, 'wb').write(b.getvalue())
    print(f'{dst}: {b.tell()} bytes at quality {q}')


PLANTS = {'autumn-1': autumn_1, 'autumn-2': autumn_2, 'autumn-3': autumn_3, 'autumn-6': autumn_6, 'jungle-4': jungle_4, 'jungle-5': jungle_5,
          'tropical-6': tropical_6}

# the most a file may weigh: one and a half times what the older drawing did
MOST = {'autumn-1': 26514, 'autumn-2': 23886, 'autumn-3': 26961, 'autumn-6': 25365, 'jungle-4': 23133, 'jungle-5': 13563, 'tropical-6': 18477}

if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'install':
        art = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../art/biomes')
        for name in a[2:] or PLANTS:
            b, k = name.split('-')
            webp(f'{a[1]}/{name}.png', os.path.normpath(f'{art}/{b}/plant-{k}.webp'), MOST[name])
        sys.exit()
    quick = 'quick' in a
    a = [x for x in a if x != 'quick']
    for name in a[1:] or PLANTS:
        PLANTS[name](dict(out=f'{a[0]}/{name}.png', quick=quick))

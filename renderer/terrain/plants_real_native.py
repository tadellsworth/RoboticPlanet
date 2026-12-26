"""The native plants of Ithaca I as living things: all six of the Bloom, Cinderlands' ember flower, Blackwater's red-podded plant and
bush on stilt roots, and the Shoals' star-leaf (LORE.md, Native and sown).

  nice -n 15 python3 plants_real_native.py <out folder> [names ...] [spp=196]

Writes <biome>-plant-<n>.webp (and -glow.webp for the Bloom), 256 x 256. Each is modelled on real living things, named in its
own note, and lit in plants_real_studio.py. Measures are pixels of the finished picture.
"""
import sys
import time
from plants_real_studio import *

R = np.random.default_rng


def held(c, k):
    """The colour c in k times the light."""
    return np.clip(C(c) * k, 0, 1) ** (1 / 2.2)


def grid(n, m, wrap=False):
    u = np.linspace(0, 1, n)[:, None] * np.ones((1, m))
    v = np.ones((n, 1)) * (np.linspace(0, 1, m, endpoint=False) if wrap else np.linspace(-1, 1, m))[None, :]
    return u, v


def ring(a, seed, n=5, amp=0.1):
    """A closed uneven line: how far out at the angle a, about 1."""
    r = R(seed)
    return 1 + sum(amp / (k + 1) ** 0.8 * r.uniform(0.5, 1) * np.sin((k + 1) * a + r.uniform(0, TAU)) for k in range(n))


# --------------------------------------------------------------------------------------------- the Bloom

def cap(S, at, rad, H, seed, warts=(), rim_n=420, rows=170, young=False, splits=(), glow=1.0):
    """A toadstool's cap seen from above: skin streaked from the crown to the edge, what is left of the torn veil lying on it in a few thick patches,
    a grooved edge that is uneven, split and gnawed all the way round. warts: how many patches, and the half width of the biggest."""
    r = R(seed)
    t, a = grid(rows, rim_n, True)
    a = a * TAU
    s = np.clip(t / 0.80, 0, 1)      # from the middle out to the edge ...
    b = np.clip((t - 0.80) / 0.20, 0, 1)   # ... and back in underneath
    rho = np.where(t < 0.80, np.sin(s * PI / 2) ** 0.92, 1 - 0.62 * b ** 1.2)
    rnd = np.stack([np.cos(a), np.sin(a)], -1)
    out = ring(a, seed + 1, 7, 0.060)
    edge = 1 - 0.030 * np.clip(noise(rnd, 4.0, seed + 31, 3), -0.6, 2) ** 2 - 0.018 * np.clip(noise(rnd, 11.0, seed + 32, 2), 0, 2)      # (gnawed a little everywhere)
    for (ba, bw, bd) in splits:
        d = np.angle(np.exp(1j * (a - ba - 0.02 * noise(rnd * rho[..., None], 6, seed + 33, 2))))
        edge -= bd * np.clip(1 - np.abs(d) / bw, 0, 1) ** 1.4
    far = np.clip(edge, 0.5, 1)
    rr = rho * out * (1 - (1 - far) * smooth(0.45, 1.0, rho))
    prof = lambda x: (1 - np.clip(x, 0, 1) ** 1.95) ** 0.66
    x, y = rr * np.cos(a), rr * np.sin(a) * 0.97
    z = H * prof(rr / out * 0.985) - H * 0.05 * np.exp(-(rr / 0.16) ** 2) * (0 if young else 1)
    under = b > 0
    z = np.where(under, z.min() - 0.02 * H - 5.0 * np.sin(PI * np.clip(b * 0.5, 0, 1)) * rad / 88, z)
    lift = noise(rnd, 1.3, seed, 2) * 0.10 * H * smooth(0.35, 1.0, rr)
    P = np.stack([x * rad, y * rad, z + lift], -1)
    Q = P[..., :2]
    q = rr / out
    # relief: grooves at the edge, long low swellings from the crown outward, the patches
    na = 46
    ph = a * na / TAU + 0.9 * noise(rnd, 4, seed + 3, 2)
    groove = np.abs((ph % 1) - 0.5) * 2
    depth = smooth(0.80, 0.98, q) * (1 - 0.8 * b) * (0.55 + 0.45 * noise(rnd, 3, seed + 13, 2))
    swell = noise(np.concatenate([rnd * 3.2, q[..., None] * 0.7], -1), 1.0, seed + 14, 3)
    disp = -0.9 * (1 - groove) ** 2 * depth * rad / 88 + (0.7 * noise(Q, 0.05, seed + 4, 3) + 1.5 * swell * smooth(0.12, 0.6, q)) * rad / 88
    W, thick, wash = np.zeros_like(a), np.zeros_like(a), np.zeros_like(a)
    if warts:   # what is left of the torn veil: few patches, thick by the crown, thin and small toward the edge
        n, big = warts
        put = []
        for go in range(4000):
            f, w = r.random() ** 0.62 * 0.90, r.uniform(0, TAU)
            size = big * (1.06 - 0.66 * f) * r.choice([1.0, 0.75, 0.55], p=[0.38, 0.40, 0.22]) * r.uniform(0.85, 1.12)
            c = np.array([np.cos(w), np.sin(w)]) * f * rad
            if r.random() > 0.55 + 0.6 * noise(c[None], 1.7 / rad, seed + 8, 2)[0] or any(np.hypot(*(c - o)) < (size + p_) * 1.02 + 0.8 for o, p_, _ in put):
                continue
            put.append((c, size, w))
            if len(put) == n:
                break
        far_ = np.full(a.shape, -9.0)
        warp = Q + np.stack([noise(Q, 0.22, seed + 5, 2), noise(Q, 0.22, seed + 15, 2)], -1) * 0.9
        for (c, size, w) in put:       # (each a cracked-off scrap: straight breaks, no two alike)
            g_ = r.uniform(0, TAU, 1) + np.cumsum(r.uniform(0.7, 1.7, 6))
            reach = size * r.uniform(0.62, 1.12, 6)
            d = (warp - c) @ np.array([np.cos(g_), np.sin(g_)])
            far_ = np.maximum(far_, (reach - d).min(-1))
        far_ = np.where(under, -9, far_)
        W = smooth(-0.15, 0.55, far_)
        thick = smooth(0.95, 0.15, q)
        disp = disp + W * (0.7 + 1.3 * thick) * (0.55 + 0.45 * smooth(0, 2.5, far_)) + W * 0.45 * noise(Q, 0.40, seed + 6, 3)
        wash = bump(np.clip(-far_, 0, None), 1.6) * (1 - W)       # (the skin darker and cleaner just round each)
    streak = noise(np.concatenate([rnd * 10, q[..., None] * 1.1], -1), 1.0, seed + 7, 4)
    broad = noise(np.concatenate([rnd * 2.6, q[..., None] * 1.6], -1), 1.0, seed + 17, 3)
    blot = noise(Q, 1.9 / rad, seed + 8, 4)
    mid, body, rim = C('#481737'), C('#9b3e72'), C('#b07c82')
    col = mix(mix(np.broadcast_to(mid, a.shape + (3,)), body, smooth(0.0, 0.50, q + 0.10 * blot)), rim, smooth(0.66, 1.05, q + 0.07 * streak + 0.06 * broad) * 0.75)
    col = col * np.exp(0.20 * streak * smooth(0.1, 0.5, q) + 0.20 * broad + 0.10 * blot)[..., None]
    col = mix(col, C('#5a2a34'), 0.55 * smooth(0.55, 1.5, -blot - 0.3 * streak) * smooth(0.15, 0.5, q))      # (bruised)
    col = mix(col, C('#c09a84'), 0.45 * smooth(0.7, 1.5, blot + 0.4 * streak) * smooth(0.3, 0.7, q))      # (weathered)
    col = mix(col, C('#4e2632'), 0.40 * (1 - groove) ** 2 * depth)
    col = mix(col, C('#d2b49e'), 0.65 * smooth(far - 0.030, far - 0.004, q) * (far < 0.985) * (~under))              # (flesh at the gnawed edge)
    col = col * (1 - 0.30 * wash)[..., None]
    veil = mix(C('#e0cbbd'), C('#b99a90'), np.clip(0.45 + 0.45 * noise(Q, 0.22, seed + 10, 3) + 0.25 * (1 - thick), 0, 1))
    col = mix(col, veil, W * (0.62 + 0.34 * thick))
    col = np.where(under[..., None], C('#c79a96') * (0.8 + 0.2 * np.cos(a * 150))[..., None], col)
    # its own light: from the gills underneath and through the thin edge, faint branching threads in the flesh, the strongest on one side
    em = np.zeros(a.shape + (3,))
    pink, gold = np.array([1.0, 0.20, 0.55]), np.array([1.0, 0.42, 0.30])
    em += under[..., None] * mix(pink, gold, 0.35) * 1.5
    th = 1 - np.abs(noise(Q, 3.2 / rad, seed + 21, 3)) * 3.2
    em += (np.clip(th, 0, 1) ** 2 * (0.10 + 0.34 * q ** 2) * smooth(-0.9, 0.7, noise(Q, 2.0 / rad, seed + 23, 2)) * (1 - W) * ~under)[..., None] * pink * 0.60
    em += (q ** 7 * ~under * np.clip(0.7 + 0.6 * broad, 0.15, 1.4))[..., None] * mix(pink, gold, 0.1) * 0.24
    em += ((0.012 + 0.050 * smooth(0.1, 1.0, q + 0.25 * blot)) * (1 - 0.6 * W) * ~under)[..., None] * np.array([0.72, 0.20, 0.80])   # (and dimly through its flesh)
    em += (W * smooth(-0.2, 0.9, noise(Q, 0.05, seed + 22, 2)))[..., None] * np.array([0.95, 0.40, 0.80]) * 0.22
    em *= (0.80 + 0.68 * np.clip((-rnd[..., 0] + 0.85 * rnd[..., 1]) / 1.31 * q, -1, 1))[..., None]
    P[..., 2] += at[2]
    P[..., 0] += at[0]
    P[..., 1] += at[1]
    S.sheet(P, True, disp, col=np.clip(col, 0, 1), emit=em * glow, spec=0.85 * (1 - 0.85 * W), rough=0.50 + 0.3 * W, mat=FLESH, mfp=1.2, deep=0.60)
    return P


def stalk(S, a, b, r0, r1, col, seed=1, n=60, m=40, **kw):
    """A plain fibrous stalk from a to b, closed at both ends."""
    sp = curve(np.array([a, (np.asarray(a) + b) / 2 + R(seed).uniform(-1, 1, 3) * r0 * 0.5, b], float), n)
    return hose(S, sp, np.linspace(r0, r1, n), lambda u, v, Q: mix(np.broadcast_to(C(col), u.shape + (3,)), C(col) * 0.5, smooth(0, 1.2, noise(Q * [1, 1, 0.15], 0.5, seed, 3))), m=m, **kw)


def hose(S, sp, rad, col, m=24, disp=None, emit=None, mat=FLESH, mfp=1.2, deep=0.7, spec=0.4, rough=0.45, squash=None, thru=0.0, ends=True):
    """A round living thing along the line sp, rad thick. col, disp and emit are given (u along, v round it, the points)."""
    n = len(sp)
    T, A, B = frames(sp)
    u, v = grid(n, m, True)
    rad = np.asarray(rad, float)
    if ends:
        e = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(sp, axis=0), axis=1))])
        cut = np.minimum(e, e[-1] - e) / np.maximum(rad, 1e-3)
        rad = rad * np.sqrt(np.clip(1 - (1 - np.clip(cut, 0, 1)) ** 2, 1e-6, 1))
    ca, sa = np.cos(v * TAU), np.sin(v * TAU)
    k = 1.0 if squash is None else np.asarray(squash)[:, None, None] if np.ndim(squash) else squash
    P = sp[:, None] + rad[:, None, None] * (ca[..., None] * A[:, None] + sa[..., None] * B[:, None] * k)
    N = grid_normals(P, True)
    mid = sp[:, None]
    if ((P - mid) * N).sum() < 0:  # (faces outward)
        P = P[:, ::-1]
        u, v = u[:, ::-1], v[:, ::-1]
    d = None if disp is None else disp(u, v, P)
    c = col(u, v, P) if callable(col) else np.broadcast_to(C(col), u.shape + (3,))
    e = 0.0 if emit is None else emit(u, v, P)
    return S.sheet(P, True, d, col=c, emit=e, mat=mat, mfp=mfp, deep=deep, spec=spec, rough=rough, thru=thru)


def bloom_dome(S):
    """The pink dome: a broad toadstool (fly agaric, blusher), scraps of its veil still on it, two buttons at its foot."""
    g = R(12)
    stalk(S, (0, 0, -4), (2, 2, 70), 13, 10, '#a88fa0', 3)
    splits = [(q * TAU / 13 + g.uniform(-0.2, 0.2), g.uniform(0.012, 0.045), g.uniform(0.03, 0.13)) for q in range(13)]
    cap(S, (2, 1, 45), 88, 50, 11, (27, 8.6), splits=splits, glow=1.0)
    for (x, y, z, r, h, s) in [(-76, -57, 9, 13, 12, 31), (-54, -78, 6, 9.5, 9, 47)]:
        stalk(S, (x, y, -2), (x, y, z + 3), r * 0.45, r * 0.4, '#b9a2ac', s)
        cap(S, (x, y, z), r, h * 1.15, s, (5, 2.6), rim_n=150, rows=70, young=True, glow=0.7)


def leaf(S, at, yaw, L, W, up=0.6, down=-0.4, seed=0, shape=None, turn=0.0, fold=0.25, cup=0.0, wave=0.0, waves=3.0, roll=0.0, teeth=0.0, nteeth=16, pairs=7, slant=0.95,
         bow=0.35, net=4.0, quilt=0.8, paint=None, thru=0.55, holes=0, bites=0, dens=1.0, spec=0.5, rough=0.42, emit=None, bend=0.9, scorch=0.3, floor=0.4, stray=0.22):
    """One leaf: from `at`, setting out toward `yaw`, L long and W half wide, rising at `up` and ending at `down` (radians), with real
    veins (their relief, the flesh between them puffed up), an uneven, toothed or wavy edge, and the marks of having been eaten."""
    r = R(seed)
    n, m = int(max(L * 1.5 * dens, 24)), int(max(W * 2 * 1.5 * dens, 13)) | 1
    u, v = grid(n, m)
    s = u[:, 0]
    pitch = up + (down - up) * s ** bend + 0.10 * np.sin(s * 5 + r.uniform(0, 6)) * (1 - s)
    yw = yaw + turn * s ** 1.3
    d = np.stack([np.cos(pitch) * np.cos(yw), np.cos(pitch) * np.sin(yw), np.sin(pitch)], -1)
    sp = np.asarray(at, float) + np.concatenate([[np.zeros(3)], np.cumsum((d[1:] + d[:-1]) / 2 * L / (n - 1), 0)])
    side = np.stack([-np.sin(yw), np.cos(yw), np.zeros(n)], -1)
    top = np.cross(d, side)
    ro = np.broadcast_to(roll + 0.12 * np.sin(s * 3 + r.uniform(0, 6)), (n,))[:, None]
    side, top = side * np.cos(ro) + top * np.sin(ro), top * np.cos(ro) - side * np.sin(ro)
    w = W * (shape or (lambda q: np.sin(PI * np.clip(q, 0, 1) ** 0.72) ** 0.85 * (1 - 0.12 * q)))(s)
    # the edge: a little uneven, each side its own
    lop = np.where(v >= 0, 1 + 0.10 * noise(np.stack([s * 3, s * 0], -1), 1, seed, 2)[:, None], 1 + 0.10 * noise(np.stack([s * 3, s * 0 + 9], -1), 1, seed + 1, 2)[:, None])
    if teeth:
        tq = s * nteeth + 0.35 * noise(np.stack([s * 5, s * 0], -1), 1, seed + 2, 2)
        saw = np.where(v >= 0, (tq % 1)[:, None], ((tq + 0.45) % 1)[:, None])
        lop = lop * (1 - teeth * (1 - saw) * (0.6 + 0.4 * noise(np.stack([np.floor(tq) * 3.3, s * 0], -1), 1, seed + 3, 1)[:, None]) * smooth(0.5, 1.0, np.abs(v)))
    Y = v * w[:, None] * lop
    X = u * L
    ay = np.abs(v)
    ang = r.uniform(0, TAU, 2)
    ph = np.where(v >= 0, np.sin(X * TAU * waves / L + ang[0]), np.sin(X * TAU * waves * 1.13 / L + ang[1])) + 0.5 * noise(np.stack([X, Y], -1), 2.5 / L, seed + 5, 2)
    z = fold * np.abs(Y) - cup * Y ** 2 / max(W, 1) + wave * W * ph * ay ** 2.2 * np.sin(PI * np.clip(u, 0.04, 0.97)) ** 0.5
    P = sp[:, None] + side[:, None] * Y[..., None] + top[:, None] * z[..., None]
    if floor is not None:
        P[..., 2] = np.maximum(P[..., 2], floor + 0.02 * np.abs(Y))
    Q = np.stack([X, Y], -1)
    # veins
    sg = L * 0.86 / pairs
    wob = stray * noise(Q, 1.8 / max(W, 4), seed + 6, 2)
    p2 = (X - np.abs(Y) / np.tan(slant) - bow * Y ** 2 / max(W, 1)) / sg + np.where(v >= 0, 0.13, 0.55) + wob
    dv = np.abs(p2 - np.round(p2)) * sg * np.sin(slant)
    g = np.clip(p2 / pairs, 0, 1)
    ribs = bump(dv, 0.55 + 0.8 * (1 - ay) * W / 26) * smooth(0.0, 0.6, p2) * (1 - ay ** 4 * 0.7)
    mid = bump(Y, (0.45 + 1.5 * (1 - u) * min(W / 18, 1.6)))
    f1, f2, cid = cells(Q + 0.8 * noise(Q, 0.5 / net * 2, seed + 7, 2)[..., None], net, seed)
    mesh = bump(f2 - f1, 0.16)
    puff = smooth(0, sg * 0.33, dv) * smooth(0, 3 + W * 0.1, np.abs(Y))
    disp = quilt * (puff * 1.1 - 0.7 * ribs - 1.0 * mid - 0.22 * mesh) + 0.25 * quilt * noise(Q, 0.3, seed + 8, 2)
    lot = dict(dv=dv, u=u, v=v, X=X, Y=Y, ribs=ribs, mid=mid, net=mesh, cell=cid, Q=Q, puff=puff, ay=ay, blot=noise(Q, 2.6 / max(L, 1), seed + 9, 4), fine=noise(Q, 0.35, seed + 10, 3), r=r)
    col = paint(lot)
    # eaten
    keep, gone = None, np.full(u.shape, 99.0)
    spots = [(r.uniform(0.2, 0.92), r.choice([-1, 1]) * r.uniform(0.92, 1.15), r.uniform(0.10, 0.30) * W) for _ in range(bites)] + [(r.uniform(0.2, 0.85), r.uniform(-0.75, 0.75), r.uniform(0.05, 0.13) * W + 0.6) for _ in range(holes)]
    for (hu, hv, hr) in spots:
        i = min(int(hu * (n - 1)), n - 1)
        for q in range(2):
            c = np.array([hu * L + r.normal() * hr * 0.7 * q, hv * w[i] + r.normal() * hr * 0.5 * q])
            gone = np.minimum(gone, np.hypot(X - c[0], Y - c[1]) - hr * r.uniform(0.7, 1.1))
    if spots:
        gone = gone + 0.35 * noise(Q, 0.6, seed + 11, 2)
        keep = gone > 0
        col = mix(col, C('#4a3322'), 0.8 * bump(np.clip(gone, 0, None), 1.1))
    if scorch:  # (the tip and parts of the edge gone dry)
        dry = smooth(0.55, 1.0, np.maximum(u ** 6, ay ** 7 * 0.85) + 0.33 * noise(Q, 3.0 / max(L, 1), seed + 12, 3) - 0.05) * scorch
        col = mix(col, C('#6b4a2c') * (1 + 0.3 * lot['fine'])[..., None], np.clip(dry, 0, 1))
        disp = disp + 0.7 * dry * noise(Q, 0.4, seed + 13, 2)
    t = col ** 0.8 * thru * np.array([1.05, 1.0, 0.75]) * (1 - 0.45 * np.clip(ribs + mid, 0, 1))[..., None]
    e = 0.0 if emit is None else emit(lot)
    return S.sheet(P, False, disp, keep, col=col, thru=t, emit=e, spec=spec * (1 - 0.3 * mesh), rough=rough, mat=LEAF)


def lump(S, at, size, seed, col, n=36, m=54, rough_=0.08, freq=1.6, yaw=0.0, tip=0.0, pear=0.0, **kw):
    """A lumpy closed thing, about a ball: size is its three half widths; pear: how much thinner it is at its top."""
    t, a = grid(n, m, True)
    th, a = t * PI, a * TAU
    d = np.stack([np.sin(th) * np.cos(a), np.sin(th) * np.sin(a), np.cos(th)], -1)
    q = d * (1 + rough_ * noise(d, freq, seed, 3))[..., None] * np.asarray(size, float)
    q[..., :2] *= (1 - pear * (0.35 + d[..., 2:]))
    c, s_ = np.cos(tip), np.sin(tip)
    q = np.stack([q[..., 0] * c + q[..., 2] * s_, q[..., 1], -q[..., 0] * s_ + q[..., 2] * c], -1)
    c, s_ = np.cos(yaw), np.sin(yaw)
    q = np.stack([q[..., 0] * c - q[..., 1] * s_, q[..., 0] * s_ + q[..., 1] * c, q[..., 2]], -1)
    P = q + np.asarray(at, float)
    kw = {k: (f(t, a, d) if callable(f) else f) for k, f in dict(col=col, **kw).items()}
    kw['col'] = C(kw['col']) if isinstance(kw['col'], str) else kw['col']
    return S.sheet(P, True, None, **{**dict(mat=FLESH, mfp=1.5, deep=0.8, spec=0.5, rough=0.4), **kw})


def mat(S, at, rad, h, seed, col, col2, step=1.0, lobes=0.22, freq=0.16, gap=0.0, spec=0.2, emit=0.0, soak=None):
    """A low crust spread on the ground, thin and broken at its edge."""
    n, m = int(rad * 1.2 / step), int(rad * 5.5 / step)
    t, a = grid(n, m, True)
    a = a * TAU
    out = ring(a, seed, 9, lobes) * rad
    x, y = t * out * np.cos(a), t * out * np.sin(a)
    Q = np.stack([x, y], -1)
    b = noise(Q, freq, seed + 1, 4)
    z = h * (1 - t ** 3) * (0.55 + 0.45 * b) - (h * 0.4 + 0.6) * t ** 6 + gap * noise(Q, freq * 2, seed + 2, 3)
    P = np.stack([x + at[0], y + at[1], z], -1)
    c = mix(C(col), C(col2), 0.5 + 0.5 * b) * (1 + 0.25 * noise(Q, 0.45, seed + 3, 3))[..., None]
    thru = 0.0
    if soak:   # (a wet place: so much of it hides the ground in the middle, none at the edge)
        P[..., 2] = 0.25
        thru = np.repeat((1 - soak * smooth(1.0, 0.30, t + 0.22 * b))[..., None], 3, -1)
    S.sheet(P, True, None, col=np.clip(c, 0, 1), spec=spec, rough=0.5, emit=emit, thru=thru)
    return P


def tube_sponge(S, top, base, r, seed, glow=1.0, rows=150):
    """One sponge pipe: a wall with an outside, a thin uneven lip and an inside, open at the top."""
    g = R(seed)
    top, base = np.asarray(top, float), np.asarray(base, float)
    h = top[2]
    bow = np.array([g.uniform(-1, 1), g.uniform(-1, 1), 0]) * r * 0.35
    n_out, n_in = int(rows * 0.5), int(rows * 0.5)
    sp = curve([base + [0, 0, -3], (base * 0.6 + top * 0.4) * [1, 1, 1] + bow, top], 90)
    T, A, B = frames(sp)
    m = int(max(r * 6.5 * 1.5, 40))
    low = float(np.clip(13 / h, 0.18, 0.62))             # (its floor, above the crust)
    k = np.concatenate([np.linspace(0, 1, n_out), np.linspace(1, low, n_in), np.full(6, low)])
    inside = np.concatenate([np.zeros(n_out), np.ones(n_in + 6)])
    shut = np.concatenate([np.ones(n_out + n_in), np.linspace(0.8, 0.0, 6)])
    lip = np.concatenate([smooth(0.90, 1.0, np.linspace(0, 1, n_out)), smooth(0.86, 1.0, np.linspace(1, low, n_in)), np.zeros(6)])
    wall = r * (0.24 - 0.13 * np.clip(k, 0, 1) ** 3) * (1 - 0.45 * lip) + 0.35
    rad = r * (0.74 + 0.20 * np.sin(PI * np.clip(k, 0, 1) ** 0.8) * 0.9 + 0.26 * smooth(0.55, 1.0, k))
    rad = np.where(inside > 0, rad - wall, rad) * shut + 1e-3
    i = k * 89
    j = np.clip(i.astype(int), 0, 88)
    f = (i - j)[:, None]
    pick = lambda X: X[j] * (1 - f) + X[j + 1] * f
    c, a_, b_ = pick(sp), unit(pick(A)), unit(pick(B))
    v = np.linspace(0, TAU, m, endpoint=False)[None, :] * np.ones((len(k), 1))
    u = k[:, None] * np.ones((1, m))
    sq = g.uniform(0.80, 1.0)
    form = ring(v, seed + 1, 5, 0.10 * 1.0)
    form = 1 + (form - 1) * (0.5 + 0.9 * u)
    ca, sa = np.cos(v), np.sin(v) * sq
    P = c[:, None] + (rad[:, None] * form)[..., None] * (ca[..., None] * a_[:, None] + sa[..., None] * b_[:, None])
    # the lip higher here, lower there, torn in a place or two
    way = unit(pick(T))
    ragged = 0.16 * noise(np.stack([np.cos(v), np.sin(v)], -1), 1.4, seed + 2, 3) - 0.35 * np.clip(noise(np.stack([np.cos(v), np.sin(v)], -1), 2.6, seed + 3, 2) - 0.9, 0, 1)
    P = P + way[:, None] * (ragged * r * u ** 4)[..., None]
    io = inside[:, None] * np.ones((1, m))
    K = np.stack([np.cos(v) * rad[:, None], np.sin(v) * rad[:, None], u * h], -1)      # (where it really is, so the floor inside has lumps and no spokes)
    knob = noise(K, 0.30, seed + 4, 3)
    ridge = np.abs(noise(K * [1, 1, 0.22], 0.24, seed + 5, 2))
    disp = np.where(io > 0, 0.25 * knob, 0.75 * knob - 1.3 * bump(ridge, 0.16)) * (1 - 0.8 * lip[:, None]) * min(r / 14, 1)
    N = grid_normals(P, True)
    if ((P - c[:, None]) * N * np.where(io > 0, -1, 1)[..., None]).sum() < 0:
        disp = -disp
    q = lip[:, None]
    warm = g.uniform(-0.06, 0.06)
    out_c = mix(C('#4f2154'), C('#a4568c') * (1 + warm), smooth(0.0, 0.95, u + 0.10 * knob)) * (1 + 0.20 * knob - 0.45 * bump(ridge, 0.2))[..., None]
    in_c = mix(C('#220a28'), C('#8a3f74'), u ** 1.5 * smooth(0.18, 1.0, u)) * (1 + 0.16 * knob)[..., None]
    col = mix(np.where(io[..., None] > 0, in_c, out_c), C('#e0a9bd') * (1 + 0.10 * knob)[..., None], q * 0.9)
    pores = bump(cells(np.stack([v * r, u * h], -1), 3.4, seed)[0], 0.20) * (io > 0) * (u < 0.93) * smooth(low + 0.02, low + 0.12, u)
    col = col * (1 - 0.55 * pores)[..., None]
    em = (io * (0.16 + 0.30 * smooth(low, 1.0, u)) * (1 - 0.6 * pores))[..., None] * np.array([0.55, 0.16, 0.95]) + (q * (0.52 + 0.30 * knob) + io * 0.36 * u ** 6)[..., None] * np.array([1.0, 0.30, 0.72]) * 1.1
    S.sheet(P, True, disp, col=np.clip(col, 0, 1), emit=em * glow, spec=0.45, rough=0.5, mat=FLESH, mfp=1.7, deep=0.85)


def bloom_tubes(S):
    """The tubes: a colony of pipe sponges (the lilac vase sponge, organ-pipe coral), old and young, on the crust they grow from."""
    fx, fy = 128, 150
    #        mouth in the picture, height, radius
    mouths = [(122, 66, 66, 26), (70, 70, 58, 22), (173, 63, 54, 21), (137, 34, 52, 17), (45, 72, 44, 14), (201, 102, 40, 16), (53, 134, 36, 18), (101, 160, 34, 22), (180, 145, 34, 19),
              (203, 182, 22, 13), (84, 197, 20, 13.5), (128, 200, 18, 15), (152, 118, 26, 9), (30, 108, 24, 8), (158, 188, 12, 7), (66, 178, 11, 6), (221, 140, 16, 6.5)]
    mat(S, (0, 2), 84, 9, 5, '#5a3d6a', '#9874ac', lobes=0.16, freq=0.12, gap=0.7, emit=np.array([0.05, 0.012, 0.07]))
    for k, (mx, my, h, r) in enumerate(mouths):
        x, y = mx - fx, (fy - my - h * CE) / SE
        lean = 0.42 if h > 30 else 0.25
        tube_sponge(S, (x, y, h), (x * (1 - lean), (y - 4) * (1 - lean) + 2, 0), r, 60 + k * 7, glow=[1, 0.8, 1, 0.75, 0.55, 0.9, 1, 0.85, 1, 0.7, 0.9, 0.6, 0.5, 0.4, 0.5, 0.4, 0.5][k], rows=int(90 + r * 3))
    g = R(77)
    for q in range(46):   # polyps, shut, on the crust
        a, d = g.uniform(0, TAU), np.sqrt(g.uniform(0.15, 1)) * 74
        rr = g.uniform(1.4, 3.2)
        lump(S, (d * np.cos(a), d * np.sin(a) + 2, 5.5 + rr * 0.3 - 4 * (d / 76) ** 4), (rr, rr * g.uniform(0.7, 1), rr * g.uniform(0.6, 1)), q, mix(C('#6d3f69'), C('#b77f98'), g.uniform()), n=10, m=14, emit=np.array([1.0, 0.25, 0.6]) * g.choice([0, 0, 0.35]))


def bead_hair(S, p, d, L, r, seed, col='#8f3f63', drop='#c98797', rd=0.95, glow=0.0):
    """A gland hair with its drop, as a sundew's."""
    g = R(seed)
    q = np.asarray(p) + np.asarray(d) * L * 0.55 + g.normal(0, 0.12, 3) * L
    e = np.asarray(p) + np.asarray(d) * L + g.normal(0, 0.10, 3) * L
    sp = curve([np.asarray(p) - np.asarray(d) * 0.6, q, e], 8)
    hose(S, sp, np.linspace(r, r * 0.55, 8), col, m=6, deep=0.0, spec=0.3, ends=False)
    if rd:
        lump(S, e, (rd, rd, rd * 1.1), seed, C(drop), n=8, m=10, rough_=0.0, spec=1.6, rough=0.12, mfp=2.0, emit=np.array([1.0, 0.45, 0.6]) * glow)


def tendril(S, yaw, reach, z, coil, turns, thick, hand, seed, eye, light, size=1.0, start=0.0, dead=False):
    """A stalk that winds up at its end like a young fern, with sticky hairs along it and a berry in the middle of the coil (size 0: none yet).
    start: how far off its way it sets out, so that it swings across its neighbours. light: how strongly the berry shines at night."""
    g = R(seed)
    d = np.array([np.cos(yaw), np.sin(yaw), 0])
    f = np.array([np.cos(yaw + start), np.sin(yaw + start), 0])
    s = np.array([-np.sin(yaw), np.cos(yaw), 0]) * hand
    Z = np.array([0, 0, 1.0])
    c = d * (reach + coil * 0.2) + s * coil * 1.0 + Z * z * 0.9
    th = np.linspace(0, 1, 30)
    w1, w2 = g.uniform(-0.10, 0.10, 2) * reach
    pts = [f * 3 + Z * 2, f * reach * 0.34 + Z * z * 0.60 + s * w1, (d + f * 0.25) / 1.25 * reach * 0.70 + Z * z * 0.95 + s * (w2 * 0.7 - coil * 0.12)]
    oval_, lean = g.uniform(0.80, 1.0), g.uniform(-0.45, 0.45)
    for t in th:
        a = -PI / 2 + turns * TAU * t
        q = coil * (1 - 0.76 * t ** 0.85) * (1 + 0.10 * np.sin(a * 1.4 + seed))
        pts.append(c + d * q * np.cos(a) * oval_ + s * q * np.sin(a) + Z * (lean * q * np.cos(a) + 5 * t))
    n = 230
    sp = curve(pts, n)
    sp[:, 2] = np.maximum(sp[:, 2], thick * 0.7)
    u = np.linspace(0, 1, n)
    rad = thick * (1.55 - 1.18 * u ** 0.62) * (1 + 0.08 * np.sin(u * 47 + seed) + 0.10 * noise(np.stack([u * 9, u * 0], -1), 1, seed, 2))
    base, end = C('#5d3270'), C('#c486a4')
    if dead:
        base, end = C('#4d3a3c'), C('#7d6455')
    def col(q, v, P):
        b = noise(P, 0.30, seed, 3)
        return mix(base, end, smooth(0.0, 0.85, q + 0.10 * b)) * (1 + 0.28 * b + 0.12 * np.sin(v * TAU * 3 + q * 20))[..., None]
    hose(S, sp, rad, col, m=20, disp=lambda q, v, P: 0.35 * noise(P, 0.35, seed + 1, 3), mfp=1.0, deep=0.6, spec=0.45, rough=0.45)
    T, A, B = frames(sp)
    for q in range(0 if dead else 24):
        i = int(g.uniform(0.12, 0.92) ** 0.85 * (n - 1))
        a = g.uniform(0, TAU)
        w = unit(A[i] * np.cos(a) + B[i] * np.sin(a) + Z * 0.45)
        bead_hair(S, sp[i] + w * rad[i] * 0.8, w, g.uniform(2.5, 6.0) * (1.1 - 0.5 * i / n), 0.45, seed * 100 + q, rd=g.uniform(0.55, 0.95) if g.random() < 0.55 else 0, col='#8a4468', drop='#b98a86', glow=0.10)
    if not size:
        return
    e = sp[-1] + Z * size * 0.35
    if dead:
        lump(S, e, (size * 0.8, size * 0.6, size * 0.6), seed, C('#54403a'), rough_=0.28, freq=2.2, spec=0.2, deep=0.2)
        return
    # the eye: cloudy flesh round a dark seed, a little squashed or drawn out, its skin dull and dented
    w = unit(np.array([g.normal(0, 0.75), g.normal(-0.25, 0.75), 0.75]))   # (the withered end of the flower: a baneberry's dark eye)
    sun_ = unit(np.array([-1, 0.85, 2.1]))
    hue = np.array([1.0, 0.60, 0.22])
    def parts(dd):
        off = np.arccos(np.clip(dd @ w, -1, 1)) * (1 + 0.22 * noise(dd, 2.6, seed + 6, 2))
        clear = smooth(0.35, -0.75, dd @ (sun_ - 1.2 * np.array([0, 0, 1.0])))          # (light gathers on the side away from the sun)
        return off, clear, noise(dd, 1.3, seed + 4, 3), np.abs(noise(dd, 1.9, seed + 8, 2))
    def skin(t, a, dd):
        off, clear, b, line = parts(dd)
        x = C(eye) * (0.80 + 0.40 * clear + 0.22 * b)[..., None]
        x = mix(x, C('#6a3436'), 0.34 * bump(line, 0.10) + 0.38 * smooth(0.4, 1.6, b + 0.4 * noise(dd, 5, seed + 9, 2)))
        x = mix(x, C('#8a5a48'), 0.35 * smooth(0.0, -1.0, dd[..., 2]))
        return np.clip(mix(x, C('#241216'), 0.88 * smooth(0.46, 0.14, off)), 0, 1)
    def shine(t, a, dd):
        off, clear, b, line = parts(dd)
        return hue * ((0.35 + 0.65 * clear) * (1 - 0.35 * bump(line, 0.12)) * (1 + 0.3 * b) * (1 - 0.85 * smooth(0.48, 0.16, off)))[..., None] * np.array([1.0, 0.92, 0.75]) * 0.30 * light
    lump(S, e, np.array([1, g.uniform(0.80, 0.95), g.uniform(0.80, 1.0)]) * size, seed + 5, skin, n=44, m=64, rough_=0.075, freq=0.9, yaw=g.uniform(0, PI), tip=g.uniform(-0.9, 0.9), pear=g.uniform(0.0, 0.26), mfp=1.4, deep=0.78, spec=0.42, rough=0.36, emit=shine)
    for q in range(5):  # (the cup it sits in)
        a = q / 5 * TAU + g.uniform(-0.3, 0.3)
        w = np.array([np.cos(a), np.sin(a), 0])
        hose(S, curve([e - Z * size * 0.9, e + w * size * 0.85 - Z * size * 0.55, e + w * size * 1.05 + Z * size * g.uniform(-0.1, 0.25)], 14), np.linspace(1.5, 0.5, 14), '#83506e', m=8)


def plum_leaf(dark='#38203f', light='#6d4168', vein='#a4748c', edge=0.0):
    a, b, c = C(dark), C(light), C(vein)
    def paint(q):
        x = mix(a, b, np.clip(0.45 + 0.35 * q['blot'] + 0.25 * q['puff'] - 0.25 * q['u'], 0, 1)) * (1 + 0.12 * q['fine'])[..., None]
        x = mix(x, c, np.clip(q['mid'] * 0.75 + q['ribs'] * 0.5 + q['net'] * 0.12, 0, 1))
        return x
    return paint


def bloom_eyes(S):
    """The eye stalks: a sundew's sticky arms wound up like young ferns, no two alike, most with a cloudy berry in the coil, over a rosette of leaves."""
    g = R(303)
    for k in range(10):
        yaw = k * 2.39996 + g.uniform(-0.35, 0.35)
        L = g.uniform(58, 88) * (1 - 0.02 * k)
        leaf(S, (np.cos(yaw) * 3, np.sin(yaw) * 3, 2 + k * 0.5), yaw, L, L * g.uniform(0.21, 0.30), up=0.25 + 0.05 * k, down=-0.35 + 0.02 * k, seed=300 + k * 13, turn=g.uniform(-0.5, 0.5), fold=0.22, wave=0.10,
             pairs=6, net=3.2, paint=plum_leaf('#50305c', '#885b84', '#b78fa8'), bites=int(g.random() < 0.35), holes=int(g.random() < 0.4) * 2, thru=0.4, scorch=0.5 if k < 5 else 0.15,
             shape=lambda q: np.sin(PI * np.clip(q, 0, 1) ** 1.05) ** 0.75 * (0.75 + 0.35 * q))
    #        yaw, reach, height, coil, turns, thick, hand, berry's colour, light, size, sets out off its way by
    arms = [(0.20, 76, 50, 26, 1.20, 3.3, 1, '#c39c58', 1.0, 14.0, 0.0), (1.02, 74, 56, 18, 1.50, 3.0, 1, '#cfb98e', 0.5, 9.5, 0.45), (2.10, 80, 42, 24, 1.15, 3.3, 1, '#b07c44', 0.85, 12.5, -0.2), (2.84, 62, 30, 13, 1.6, 2.5, -1, '#a2707a', 0.25, 7.0, 0.3),
            (3.50, 86, 5, 19, 1.30, 3.0, 1, '#cdb68a', 0.5, 10.0, 0.35), (4.42, 56, 40, 23, 1.30, 3.4, 1, '#c09654', 1.0, 13.5, -0.3), (4.98, 92, 16, 13, 1.45, 2.7, -1, '#a87480', 0.3, 7.5, 1.05), (5.62, 74, 34, 21, 1.1, 3.1, -1, '#cbb082', 0.65, 11.0, -0.80),
            (1.62, 26, 46, 10, 2.3, 3.0, 1, '#000000', 0, 0, 0.0)]
    for k, (yaw, reach, z, coil, turns, th, hand, eye, light, size, off) in enumerate(arms):
        tendril(S, yaw, reach, z, coil, turns, th, hand, 330 + k * 11, eye, light, size, off)
    tendril(S, 3.02, 88, 8, 9, 0.8, 1.9, -1, 431, '#000000', 0, 4.5, dead=True)


def lantern(S, at, r, tip, yaw, seed, tone, glow=1.0, torn=0, bare=False):
    """A papery husk round a berry (the winter cherry's): six ribs, a net of veins, drawn to a point underneath; old ones worn to the net."""
    g = R(seed)
    n, m = int(r * 5.0) + 20, int(r * 9) + 30
    t, a = grid(n, m, True)
    a = a * TAU
    lob = 6 if seed % 3 else 5
    prof = np.sin(PI * np.clip(t, 0, 1) ** 0.86) ** 0.72 * (1 - 0.10 * t)
    # (dimpled where the stem goes in, a point below)
    h = 1.02 * np.cos(PI * t ** 0.92) - 0.22 * bump(t, 0.16) - 0.45 * smooth(0.86, 1.0, t)
    ang = a + 0.15 * np.sin(t * 4 + seed) + 0.05 * noise(np.stack([np.cos(a), np.sin(a), t * 2], -1), 1.5, seed, 2)
    rib = np.cos(lob * ang)
    k = prof * (1 + 0.085 * np.sign(rib) * np.abs(rib) ** 0.7 - 0.05) * (1 + 0.05 * noise(np.stack([np.cos(a), np.sin(a), t * 2], -1), 1.1, seed + 1, 2))
    P = np.stack([k * np.cos(a), k * np.sin(a), h], -1) * r
    c, s = np.cos(tip), np.sin(tip)
    P = np.stack([P[..., 0] * c + P[..., 2] * s, P[..., 1], -P[..., 0] * s + P[..., 2] * c], -1)
    c, s = np.cos(yaw), np.sin(yaw)
    P = np.stack([P[..., 0] * c - P[..., 1] * s, P[..., 0] * s + P[..., 1] * c, P[..., 2]], -1) + np.asarray(at, float)
    Q = np.stack([(a - PI) * r * 0.8, t * r * 3.0], -1)
    x = np.abs(((ang * lob / TAU) % 1) - 0.0)
    x = np.minimum(x, 1 - x) * TAU / lob * prof * r        # from the nearest rib
    big = bump(x, 0.55 + 0.35 * (1 - t))
    f1, f2, _ = cells(Q + 0.7 * noise(Q, 0.4, seed + 2, 2)[..., None], r * 0.27, seed)
    net = bump(f2 - f1, 0.10)
    g1, g2, _ = cells(Q, r * 0.12, seed + 5)
    fine = bump(g2 - g1, 0.16)
    b = noise(Q, 1.6 / r, seed + 3, 3)
    A, B = C(tone[0]), C(tone[1])
    col = mix(A, B, np.clip(0.35 + 0.45 * t + 0.35 * b, 0, 1)) * (1 + 0.10 * noise(Q, 0.5, seed + 4, 2))[..., None]
    col = mix(col, C('#6e3a4c'), np.clip(big * 0.75 + net * 0.55 + fine * 0.20, 0, 0.9))
    col = mix(col, C('#5b4a56'), 0.8 * smooth(0.16, 0.04, t))
    keep = None
    if bare:
        keep = (np.maximum(big, np.maximum(net * 1.1, fine * 0.62)) > 0.38) | (t < 0.10) | (b > 0.85)
        col = mix(C('#7d6552'), C('#a58d72'), np.clip(0.5 + 0.5 * b, 0, 1))
    elif torn:
        q = np.angle(np.exp(1j * (a - g.uniform(0, TAU))))
        keep = ((q / 0.55) ** 2 + ((t - 0.42) / 0.20) ** 2 + 0.35 * noise(Q, 0.25, seed + 6, 3)) > 1
    disp = 0.35 * (big + 0.5 * net) * 1.0 + 0.45 * noise(Q, 0.22, seed + 7, 3)
    thru = col ** 0.75 * np.array([1.0, 0.86, 0.80]) * (0.62 * (1 - 0.8 * np.clip(big + net * 0.7 + 0.3 * fine, 0, 1)))[..., None]
    N = grid_normals(P, True)
    if ((P - np.asarray(at)) * N).sum() < 0:
        disp = -disp
    # the light in it hangs low: seen from above, brightest a little below the middle and gone to deep amber by the edge, the ribs brown against it
    px, py = P[..., 0] - at[0], (P[..., 1] - at[1]) * SE + (P[..., 2] - at[2]) * CE
    deep_ = np.exp(-((px / (0.60 * r)) ** 2 + ((py + 0.16 * r) / (0.56 * r)) ** 2))
    dark = np.clip(big + 0.7 * net + 0.35 * fine, 0, 1)
    lit = mix(np.array([1.0, 0.44, 0.16]) * 0.13, np.array([1.0, 0.74, 0.32]) * 1.0, deep_ * (1 - 0.80 * dark)) * (1 - 0.45 * dark)[..., None] * (1 + 0.35 * b)[..., None]
    S.sheet(P, True, disp, keep, col=np.clip(col, 0, 1), thru=thru, spec=0.35, rough=0.5, mat=LEAF, emit=lit * 0.42 * glow * (0.25 if bare else 1))
    lump(S, np.asarray(at) - np.array([0, 0, r * 0.12]), np.array([0.46, 0.46, 0.44]) * r, seed + 8, C('#7b2a2e') if not bare else C('#4a2430'), n=22, m=30, rough_=0.03, spec=0.9, rough=0.25, emit=np.array([1.0, 0.60, 0.22]) * 1.2 * glow)
    c, s = np.sin(tip), np.cos(tip)
    return np.asarray(at) + np.array([np.cos(yaw) * c, np.sin(yaw) * c, s]) * r * 0.86


def bloom_pods(S):
    """The pods: winter cherries, papery lanterns with a berry in each, on arching stems; one torn, one worn to its net."""
    g = R(404)
    fx, fy = 126, 138
    for k in range(9):
        yaw = k * 2.39996 + 0.4 + g.uniform(-0.2, 0.2)
        L = g.uniform(66, 88) * (1 - 0.03 * k)
        leaf(S, (np.cos(yaw) * 3, np.sin(yaw) * 3, 3 + k), yaw, L, L * g.uniform(0.17, 0.23), up=0.30 + 0.04 * k, down=-0.45, seed=410 + k * 17, turn=g.uniform(-0.5, 0.5), fold=0.25, wave=0.13, waves=3.5, teeth=0.16, nteeth=11,
             pairs=7, net=3.6, paint=lambda q, f=plum_leaf('#3f2a4d', '#6d4b74', '#a17c94'): mix(f(q), C('#a98a9c'), 0.75 * smooth(0.90, 1.0, q['ay'])), bites=g.integers(0, 3), holes=g.integers(0, 4), thru=0.42, scorch=0.6 if k in (1, 4, 6) else 0.25)
    pods = [(124, 106, 60, 25, 0.06), (134, 46, 50, 16, 0.24), (61, 90, 44, 24.5, 0.22), (180, 86, 48, 17.5, 0.24), (206, 133, 30, 15.5, 0.34), (39, 146, 26, 11, 0.36), (90, 172, 32, 23.5, 0.24), (163, 166, 33, 18, 0.28), (92, 50, 34, 8.5, 0.3), (124, 194, 20, 10.5, 0.35)]
    tones = [('#dfb0b4', '#b8708a'), ('#dfb8a2', '#c07f80'), ('#d0a2b8', '#a2688e')]
    H = 92
    hose(S, curve([(0, 0, -2), (2, 1, H * 0.5), (1, 2, H - 8)], 60), np.linspace(3.6, 2.2, 60), lambda u, v, P: C('#4a2c4d') * (1 + 0.3 * noise(P, 0.3, 4, 3))[..., None], m=16)
    for k, (mx, my, z, r, tilt) in enumerate(pods):
        x, y = mx - fx, (fy - my - z * CE) / SE
        yaw = np.arctan2(y, x) if np.hypot(x, y) > 8 else -1.2
        top = lantern(S, (x, y, z), r, tilt * g.uniform(0.8, 1.5), yaw + g.uniform(-0.4, 0.4), 440 + k * 9, tones[k % 3], glow=[1, 0.6, 0.9, 0.12, 0.35, 0.35, 0.75, 0.55, 0.10, 0.10][k], torn=k == 6, bare=k == 4)
        a = np.array([1, 2, H - 12 - 3.0 * (k % 4)])
        d = np.hypot(x, y)
        mid = np.array([top[0] * 0.55 + g.uniform(-4, 4), top[1] * 0.55 + g.uniform(-4, 4), max(a[2], top[2]) + 7 + 0.05 * d])
        near = top + np.array([0, 0, 7.0]) + (mid - top) * [0.12, 0.12, 0]
        sp = curve([a, mid, near, top - [0, 0, r * 0.05]], 70)
        w = np.linspace(1.9, 1.05, 70) * (1 + 0.5 * bump(np.linspace(0, 1, 70) - 0.42, 0.02)) + 0.9 * smooth(0.95, 1.0, np.linspace(0, 1, 70))
        hose(S, sp, w, lambda u, v, P: mix(C('#4a2a4c'), C('#7e5a72'), u) * (1 + 0.25 * noise(P, 0.4, 4, 2))[..., None], m=10, deep=0.4)


def petal(S, yaw, L, W, turn, up, down, seed, glow=1.0, roll=0.0, cups=True):
    """One petal of the star: thick and channelled, broad where it joins its neighbours, drawn out to a curling end; plum with paler streaks, turning orange well before the
    tip. Two uneven rows of suckers, the biggest by the heart."""
    g = R(seed)
    root, body, warm, pale = C('#331036'), C('#864482'), C('#b0704c'), C('#c4966c')
    def paint(q):
        line = np.abs(((q['v'] * 0.5 + 0.5) * 7 + 0.35 * noise(q['Q'], 0.06, seed, 2)) % 1 - 0.5) * 2
        x = mix(root, body, smooth(0.02, 0.40, q['u'] + 0.14 * q['blot'] + 0.10 * q['ay']))
        x = mix(x, warm, smooth(0.46, 0.98, q['u'] + 0.14 * q['blot'] + 0.12 * q['ay'] + 0.05 * line) * 0.90)
        x = mix(x, pale, 0.6 * smooth(0.86, 1.0, q['u']))
        x = mix(x, C('#c98a9a'), 0.42 * smooth(0.80, 1.0, q['ay'] + 0.10 * q['fine']) * (1 - q['u']))           # (its rim, thin and pale)
        x = mix(x, C('#4a1a38'), np.clip(0.42 * bump(1 - line, 0.30) + 0.35 * q['mid'], 0, 0.7) * (1 - 0.5 * q['u']))
        x = mix(x, C('#43212f'), 0.6 * smooth(0.9, 1.7, noise(q['Q'], 0.10, seed + 3, 3)))
        return x * (1 + 0.16 * q['blot'] + 0.13 * q['fine'])[..., None]
    def shine(q):
        return glow * ((smooth(0.45, 1.0, q['u'] + 0.10 * q['blot']) ** 1.4)[..., None] * np.array([1.0, 0.36, 0.13]) * 0.17 + (0.030 * smooth(0.55, 0.0, q['u']) + 0.05 * q['ay'] ** 8 * (1 - q['u']))[..., None] * np.array([1.0, 0.16, 0.6]))
    P = leaf(S, (np.cos(yaw) * 5, np.sin(yaw) * 5, 6), yaw, L, W, up, down, seed, turn=turn, fold=0.18, cup=-0.55, wave=0.05, waves=2.0, roll=roll, pairs=2, slant=0.16, net=3.4, quilt=0.75, bow=0, paint=paint, emit=shine, thru=0.40, spec=0.75, rough=0.36,
             scorch=0.35, bites=int(g.random() < 0.3), bend=0.8, dens=1.15, shape=lambda q: (0.50 + 0.50 * smooth(0.0, 0.26, q)) * (1 - np.clip(q, 0, 1) ** 1.25) ** 1.05 + 0.035 * (1 - q ** 8))
    if not cups:
        return
    N = grid_normals(P, False)
    n, m = P.shape[:2]
    for row in (-1, 1):
        x = g.uniform(0.17, 0.24)
        while x < 0.74:
            z = 4.7 * (1 - 0.80 * x) * g.uniform(0.74, 1.12) * W / 18
            if g.random() > 0.12:
                i, j = int(x * (n - 1)), int(np.clip((row * (0.48 + g.uniform(-0.10, 0.10)) * 0.5 + 0.5) * (m - 1), 0, m - 1))
                w = N[i, j] * np.sign(N[i, j, 2] + 1e-9)
                sucker(S, P[i, j] - w * 0.3, w, z, seed * 50 + i + (row > 0) * 7, glow * (1 - 0.75 * x) * g.choice([1.0, 0.7, 0.35]))
            x += (z * g.uniform(2.3, 3.6) + 1.5) / L


def sucker(S, p, up, r, seed, lit):
    """A soft cup, seen from above: a lip round a dimple; some are shut to a bud, some have gone flat."""
    g = R(seed)
    n, m = 14, 22
    t, a = grid(n, m, True)
    a = a * TAU
    shut = g.random()
    k = np.interp(t, [0, 0.18, 0.40, 0.62, 0.85, 1], [0, 0.42, 0.66, 0.92, 1.0, 0.75])
    dip = 0.12 if shut > 0.35 else 0.75
    h = np.interp(t, [0, 0.18, 0.40, 0.62, 0.85, 1], [dip, dip * 1.02, 0.62, 0.60, 0.25, -0.6]) * g.uniform(0.5, 1.0)
    A = unit(np.cross(up, [0.3, 1, 0.1]))
    B = np.cross(up, A)
    w = ring(a, seed, 3, 0.16)
    P = p + r * ((k * w * np.cos(a))[..., None] * A * g.uniform(0.75, 1.0) + (k * w * np.sin(a))[..., None] * B + h[..., None] * up)
    lip = bump(t - 0.45, 0.30) if shut > 0.35 else smooth(0.95, 0.0, t)
    col = mix(C('#6a2c48'), mix(C('#cf9fa6'), C('#b98488'), g.random()) * g.uniform(0.75, 1.05), lip)
    S.sheet(P, True, None, col=col, emit=(0.25 + 0.75 * bump(t - 0.4, 0.3))[..., None] * np.array([1.0, 0.24, 0.55]) * 0.55 * lit, spec=0.6, rough=0.38, mat=FLESH, mfp=0.9, deep=0.8)


def heart(S, at, r, seed):
    """A carrion flower's heart: a thick wrinkled ring round a dark well, a knob in the well with five horns round it."""
    g = R(seed)
    at = np.asarray(at, float)
    t, a = grid(60, 120, True)
    a = a * TAU
    k = np.interp(t, [0, 0.25, 0.45, 0.7, 0.9, 1], [0, 0.40, 0.60, 0.95, 1.15, 1.10])
    h = np.interp(t, [0, 0.25, 0.42, 0.62, 0.85, 1], [-0.30, -0.22, 0.30, 0.52, 0.10, -0.6])
    h = ndimage.gaussian_filter1d(h, 2.5, axis=0, mode='nearest')
    w = ring(a, seed, 6, 0.10) * (1 + 0.05 * np.cos(5 * a + 0.4))
    P = at + r * np.stack([k * w * np.cos(a), k * w * np.sin(a), h + 0.07 * noise(np.stack([np.cos(a), np.sin(a), t], -1), 1.6, seed, 2)], -1)
    Q = P[..., :2]
    wr = noise(np.stack([np.cos(a) * 5, np.sin(a) * 5, t * 1.5], -1), 1.0, seed + 1, 3)
    col = mix(C('#3a0f22'), C('#c58a86'), smooth(0.24, 0.50, t + 0.03 * wr)) * (1 + 0.18 * wr)[..., None]
    col = mix(col, C('#7e2c48'), 0.8 * smooth(0.72, 1.0, t + 0.05 * wr))
    col = mix(col, C('#6a2236'), 0.7 * bump(cells(Q, 3.3, seed)[0], 0.24) * smooth(0.4, 0.55, t))
    S.sheet(P, True, 0.35 * wr, col=np.clip(col, 0, 1), emit=(bump(t - 0.52, 0.16) * (1 + 0.4 * wr))[..., None] * np.array([1.0, 0.26, 0.50]) * 0.30, spec=0.6, rough=0.36, mat=FLESH, mfp=1.4, deep=0.8)
    lump(S, at + [0, 0, -0.12 * r], np.array([0.24, 0.24, 0.22]) * r, seed + 3, C('#d6b08a'), n=16, m=24, emit=np.array([1.0, 0.5, 0.35]) * 0.25)
    for q in range(5):
        b = q / 5 * TAU + 0.3 + g.uniform(-0.2, 0.2)
        d = np.array([np.cos(b), np.sin(b), 0])
        hose(S, curve([at + d * r * 0.16 + [0, 0, -0.2 * r], at + d * r * 0.34 + [0, 0, 0.12 * r], at + d * r * g.uniform(0.44, 0.60) + [0, 0, g.uniform(0.15, 0.4) * r]], 14), np.linspace(1.5, 0.7, 14), '#c79a72', m=8)


def bloom_star(S):
    """The star: a carrion flower (stapelia) with an octopus's suckers: thick channelled petals joined round a ringed heart, drawn out to curling ends, no two bent alike."""
    g = R(505)
    #        yaw, length, half width, bend, how steeply it sets out and ends, twist
    arms = [(3.70, 116, 22, 0.55, 0.24, -0.14, 0.1), (6.20, 120, 22, 1.05, 0.55, -0.55, -0.2), (5.50, 116, 23, 1.45, 0.50, -0.55, 0.2), (2.22, 122, 22, -1.05, 0.62, -0.50, 0.15), (4.80, 104, 20, 0.80, 0.55, -0.40, -0.1),
            (0.74, 102, 21, 1.55, 0.80, -0.60, 0.2), (2.84, 98, 20, 1.30, 0.75, -0.60, -0.25), (4.22, 78, 17, -1.00, 0.80, -0.30, 0.0), (1.42, 84, 18, -0.45, 1.00, 2.45, 0.1)]
    for k, (yaw, L, W, turn, up, down, roll) in enumerate(arms):
        petal(S, yaw, L, W, turn, up, down, 510 + k * 7, glow=[1, 0.8, 1, 0.7, 0.55, 0.9, 1, 0.5, 0.4][k], roll=roll, cups=k < 8)
    heart(S, (0, 0, 21), 14.5, 590)


def coleus(margin='#c4743e', heart='#7e2a50', vein='#d49a80', wide=1.0, rim=0.0, shade=1.0):
    """A painted nettle's leaf: heart in the middle, margin at the edge. rim: how much narrower the margin is; shade: how light the whole leaf."""
    a, b, c = C(margin), C(heart), C(vein)
    def paint(q):
        r = q['r']
        e = np.maximum(q['ay'] ** 1.6, smooth(0.62, 1.05, q['u']) * 0.95)
        e = smooth(0.31 + rim, 0.80 + rim * 0.6, e + 0.16 * q['blot'] + 0.10 * q['fine'] + 0.10 * (q['ribs'] > 0.4) - 0.05 * wide)
        x = mix(b * (1 + 0.22 * q['blot'] + 0.10 * q['fine'])[..., None], a * (1 + 0.14 * q['fine'])[..., None], e)
        x = mix(x, C('#8d9254') * 0.8, 0.30 * smooth(0.5, 1.6, q['blot']) * e)
        return mix(x, c, np.clip(q['mid'] * 0.65 + q['ribs'] * 0.45 + q['net'] * 0.14, 0, 0.8)) * shade
    return paint


def bloom_leaf(S):
    """The orange leaf: a head of toothed, puckered leaves (painted nettle, begonia), plum at the heart and amber at the edge."""
    g = R(606)
    n = 25
    dim = np.array([0.95, 0.34, 0.80])
    for k in range(n):
        f = k / (n - 1)
        yaw = k * 2.39996 + 0.9 + g.uniform(-0.22, 0.22)
        L = (107 - 67 * f ** 1.1) * g.uniform(0.86, 1.10)
        W = L * g.uniform(0.27, 0.36)
        up = 0.42 + 0.75 * f + g.uniform(-0.08, 0.08)
        old = k < 4
        shade = 1 - 0.34 * smooth(-0.3, 1.0, (np.cos(yaw) - 0.85 * np.sin(yaw)) / 1.31) * (0.5 + 0.5 * f)      # (those away from the sun stand in the others' shade)
        m = coleus(*[('#bd7038', '#982b6c', '#d09a86'), ('#b4663a', '#a23678', '#cf968a'), ('#be8044', '#862866', '#d0a484')][k % 3], wide=g.uniform(-1, 1), rim=0.24 * f, shade=shade)
        if old:
            m = coleus('#96683c', '#5f3340', '#a98360')
        amt, cut = g.choice([0.92, 0.8, 0.6, 0.35]) * (0.35 if old else 1), g.uniform(0.55, 0.95)
        leaf(S, (np.cos(yaw) * 4 * (1 - f), np.sin(yaw) * 4 * (1 - f), 5 + 20 * f), yaw, L, W, up, up - 1.15 + g.uniform(-0.15, 0.25) + 0.25 * f, 610 + k * 11, turn=g.uniform(-0.35, 0.35), fold=0.28, cup=0.10, wave=0.16, waves=g.uniform(2.5, 4.5),
             teeth=0.22, nteeth=int(L / 6.5), pairs=max(int(L / 9), 4), slant=0.9, net=3.4, quilt=1.15, roll=g.uniform(-0.22, 0.22), paint=m, thru=0.60, bites=int(g.random() < 0.45) + (2 if k == 7 else 0), holes=int(g.integers(0, 3)) if k > 2 else 4,
             scorch=0.75 if old else 0.22, spec=0.45, rough=0.45, shape=lambda q: np.sin(PI * np.clip(q, 0, 1) ** 0.62) ** 0.78 * (1 - 0.25 * q),
             emit=lambda q, amt=amt, cut=cut, f=f: ((np.clip(q['mid'] * 1.1 + q['ribs'] * 0.42 * smooth(0.55, 0.25, q['ay']) * (q['r'].random() < 0.8), 0, 1.1) ** 1.5 * smooth(cut, cut - 0.35, q['u'] + 0.12 * q['blot'])
                                                         * smooth(0.0, 0.16, q['u']) * np.clip(1 + 0.7 * q['blot'], 0.1, 1.6) + 0.022) * (1 - 0.5 * f))[..., None] * dim * amt)


# --------------------------------------------------------------------------------------------- the other regions

def straight(a, b, edge, vein, dry='#5a3426'):
    """The colouring of a long leaf or petal whose veins run along it: a at the root, b toward the end."""
    a, b, edge, vein = (C(x) for x in (a, b, edge, vein))
    def paint(q):
        line = np.abs(((q['v'] * 0.5 + 0.5) * 9 + 0.25 * noise(q['Q'], 0.08, 3, 2)) % 1 - 0.5) * 2
        x = mix(a, b, smooth(0.05, 0.75, q['u'] + 0.12 * q['blot'])) * (1 + 0.16 * q['blot'] + 0.13 * q['fine'])[..., None]
        x = mix(x, edge, 0.6 * smooth(0.6, 1.0, q['ay'] + 0.12 * q['fine']))
        return mix(x, vein, np.clip(0.45 * bump(1 - line, 0.22) * (1 - 0.6 * q['u']) + 0.40 * q['mid'], 0, 0.8))
    return paint


def ember_flower(S):
    """The ember flower: broad fleshy bracts in two rows round a pale brush of stamens (a king protea), on long grey felted leaves, singed at the tips."""
    g = R(707)
    away = lambda yaw: smooth(-0.6, 1.0, (np.cos(yaw) - 0.85 * np.sin(yaw)) / 1.31)       # (0 toward the sun, 1 on the far side)
    felt = lambda h: (lambda q: mix(C('#605c52'), C('#9e9886'), np.clip(0.5 + 0.35 * q['blot'] + 0.3 * q['mid'] - 0.2 * q['ribs'], 0, 1)) * h * (1 + 0.18 * q['fine'])[..., None])
    for k in range(9):
        yaw = k / 9 * TAU + g.uniform(-0.22, 0.22)
        L = g.uniform(84, 112)
        leaf(S, (np.cos(yaw) * 5, np.sin(yaw) * 5, 2), yaw, L, L * g.uniform(0.15, 0.19), 0.20, -0.20, 720 + k * 5, turn=g.uniform(-0.5, 0.5), wave=0.12, pairs=6, net=3, paint=felt(1 - 0.3 * away(yaw)), thru=0.2, spec=0.05, rough=0.8, scorch=0.5,
             bites=int(g.random() < 0.4), holes=int(g.random() < 0.4), shape=lambda q: np.sin(PI * np.clip(q, 0, 1) ** 0.95) ** 0.8)
    #        yaw, length, half width, how steeply it sets out and ends
    rows = [(0, 9, 90, 16.5, 0.42, -0.45, '#2c0c10', '#8a2c28'), (1, 6, 66, 13.5, 0.78, -0.30, '#340e12', '#93342c')]
    for j, n, L0, W0, up, down, a, b in rows:
        for k in range(n):
            yaw = (k + 0.5 * j) / n * TAU + g.uniform(-0.15, 0.15) + 0.35
            L = L0 * g.uniform(0.76, 1.10)
            h = g.uniform(0.92, 1.08) * (1.16 - 0.42 * away(yaw))
            leaf(S, (np.cos(yaw) * 9, np.sin(yaw) * 9, 13 + 6 * j), yaw, L, W0 * g.uniform(0.86, 1.12), up + g.uniform(-0.12, 0.12), down + g.uniform(-0.2, 0.2), 740 + j * 40 + k * 3, turn=g.uniform(-0.32, 0.32), fold=0.34, cup=-0.10,
                 wave=0.07, waves=2, roll=g.uniform(-0.3, 0.3), pairs=2, slant=0.2, net=2.6, quilt=0.5, paint=straight(held(a, h), held(b, h * g.uniform(0.80, 1.12)), held('#a4583a', h), held(['#4a1416', '#b0683f'][int(g.random() < 0.35)], h)), thru=0.42, spec=0.45, rough=0.42, scorch=g.uniform(0.35, 1.0),
                 bites=int(g.random() < 0.3), shape=lambda q: (0.52 + 0.55 * np.sin(PI * np.clip(q, 0, 1) ** 0.8)) * (1 - np.clip(q, 0, 1) ** 2.6) ** 0.8)
    lump(S, (0, 0, 22), (34, 34, 9), 7, C('#2a0f10'), mat=SOLID, spec=0.1)
    n = 380
    for k in range(n):
        q = np.sqrt((k + 0.5) / n)
        a = k * 2.39996 + g.uniform(-0.2, 0.2)
        r = 30 * q
        lean = 0.12 + 0.62 * q + g.uniform(-0.18, 0.18)
        d = np.array([np.cos(a) * np.sin(lean), np.sin(a) * np.sin(lean), np.cos(lean)])
        b = np.array([np.cos(a) * r * 0.66, np.sin(a) * r * 0.66, 30 - 6 * q ** 2])
        L = g.uniform(6, 11) * (0.7 + 0.4 * q)
        e = b + d * L
        old = g.random() < 0.14
        hose(S, curve([b, b + d * L * 0.6 + g.normal(0, 0.5, 3), e], 6), np.linspace(0.6, 0.45, 6), '#b88a4c' if q < 0.75 else '#8a4a2c', m=5, deep=0, spec=0.2, ends=False)
        c = C(['#eecf80', '#f5e2a4', '#dcb25c'][k % 3]) * g.uniform(0.80, 1.08) * (0.42 if old else 1) * (1 - 0.25 * q ** 3)
        lump(S, e, (1.25, 1.25, g.uniform(1.6, 2.4)), k, c, n=7, m=8, tip=g.uniform(-0.8, 0.8), yaw=a, rough_=0.12, mat=SOLID, spec=0.1, rough=0.8)
    for k in range(40):   # pollen shaken on to the bracts
        a, r = g.uniform(0, TAU), 34 + 22 * g.random() ** 1.6
        lump(S, (np.cos(a) * r, np.sin(a) * r, 38 - r * 0.16), (0.55, 0.55, 0.5), k, C('#d6b466'), n=5, m=6, mat=SOLID, spec=0)


def green(a, b, vein, odd=0.0):
    a, b, vein = C(a), C(b), C(vein)
    def paint(q):
        x = mix(a, b, np.clip(0.45 + 0.4 * q['blot'] + 0.25 * q['puff'] - 0.2 + odd, 0, 1)) * (1 + 0.12 * q['fine'])[..., None]
        x = mix(x, C('#6f6a2a'), 0.5 * smooth(1.0, 1.9, q['blot'] + 0.4 * q['fine']))
        return mix(x, vein, np.clip(q['mid'] * 0.7 + q['ribs'] * 0.32, 0, 0.8))
    return paint


def oval(blunt=0.9, tip=0.12):
    return lambda q: np.sin(PI * np.clip(q, 0, 1) ** blunt) ** 0.7 * (1 - tip * q) + 0.03


def pitcher(S, mouth, tail, r, seed, tone):
    """A hanging flask with a ribbed lip and a lid (the pitcher plant's), mouth up. Red over green, darker inside."""
    g = R(seed)
    mouth, tail = np.asarray(mouth, float), np.asarray(tail, float)
    d = mouth - tail
    L = np.linalg.norm(d)
    way = unit(d)
    sp = curve([tail, tail + d * 0.35 + [0, 0, -0.10 * L], tail + d * 0.75 + [0, 0, -0.06 * L], mouth], 90)
    T, A, B = frames(sp)
    no, ni = 60, 40
    k = np.concatenate([np.linspace(0, 1, no), np.linspace(1, 0.35, ni), np.full(5, 0.35)])
    io = np.concatenate([np.zeros(no), np.ones(ni + 5)])
    shut = np.concatenate([np.ones(no + ni), np.linspace(0.8, 0, 5)])
    prof = lambda x: np.interp(x, [0, 0.06, 0.2, 0.45, 0.65, 0.85, 0.94, 0.985, 1.0], [0.10, 0.2, 0.46, 0.92, 1.0, 0.80, 0.82, 1.02, 1.0])
    rad = r * prof(k) * np.where(io > 0, 0.86, 1) * shut + 1e-3
    j = np.clip((k * 89).astype(int), 0, 88)
    f = (k * 89 - j)[:, None]
    pick = lambda X: X[j] * (1 - f) + X[j + 1] * f
    m = int(r * 11) + 16
    v = np.linspace(0, TAU, m, endpoint=False)[None] * np.ones((len(k), 1))
    u = k[:, None] * np.ones((1, m))
    IO = io[:, None] * np.ones((1, m))
    c = pick(sp)
    P = c[:, None] + (rad[:, None] * (1 + 0.06 * np.cos(2 * v + seed)))[..., None] * (np.cos(v)[..., None] * unit(pick(A))[:, None] + np.sin(v)[..., None] * unit(pick(B))[:, None])
    K = np.stack([np.cos(v) * r, np.sin(v) * r, u * L], -1)
    b = noise(K, 0.16, seed, 3)
    lip = smooth(0.955, 0.985, u)
    rib = np.abs(np.sin(v * 13))
    disp = 0.25 * noise(K, 0.35, seed + 1, 3) + lip * 0.35 * rib
    N = grid_normals(P, True)
    if ((P - c[:, None]) * N * np.where(IO > 0, -1, 1)[..., None]).sum() < 0:
        disp = -disp
    line = bump(np.abs(noise(K * [1, 1, 0.3], 0.34, seed + 2, 2)), 0.10)
    skin = mix(C('#5f6a2c'), C(tone), smooth(0.10, 0.42, u + 0.12 * b))
    skin = skin * (1 + 0.22 * b)[..., None]
    skin = mix(skin, C('#4e1118'), 0.45 * line + 0.35 * smooth(0.5, 1.4, b))
    col = np.where(IO[..., None] > 0, mix(C('#48100e'), C('#a8483a'), smooth(0.40, 1.0, u)), skin)
    col = mix(col, mix(C('#5c0f18'), C('#a63a34'), rib), lip)
    S.sheet(P, True, disp, col=np.clip(col, 0, 1), spec=0.5 * (1 - 0.6 * IO), rough=0.32, mat=FLESH, mfp=1.1, deep=0.8)
    back = unit(np.array([way[0], way[1], 0]) + 1e-6)
    leaf(S, mouth - back * r * 0.85 + [0, 0, r * 0.15], np.arctan2(back[1], back[0]) + g.uniform(-0.4, 0.4), r * 2.1, r * 0.92, 0.85, 0.15, seed + 3, paint=green(tone, '#c0604c', '#6a1e20'), pairs=4, quilt=0.4, scorch=0.3, shape=oval(0.8), dens=1.3)


def shrub(S, at, rad, high, twigs, leaves, L, W, seed, tones, whorl=False, odd=(), roll=0.35, bare=0.0, light=None, few=0.03):
    """A bush from above: twigs out of the middle, each with its leaves round it, thinner in places so the inside shows."""
    g = R(seed)
    at = np.asarray(at, float)
    for t in range(twigs):
        q = np.sqrt((t + 0.4) / twigs)
        a = t * 2.39996 + g.uniform(-0.35, 0.35)
        lean = q * 1.42 * g.uniform(0.85, 1.08)
        out = np.array([np.cos(a) * np.sin(lean), np.sin(a) * np.sin(lean), np.cos(lean)])
        k = g.uniform(0.84, 1.10) * (1 + 0.10 * np.sin(2 * a + seed) + 0.07 * np.sin(3 * a + 2 * seed))
        end = at + out * [rad * k, rad * k, high * k]
        start = at + [0, 0, -high * 0.35]
        sp = curve([start, at + out * [rad * 0.35, rad * 0.35, high * 0.45], end], 40)
        hose(S, sp, np.linspace(1.9, 0.7, 40), lambda u, v, P: C('#4a3d2c') * (1 + 0.3 * noise(P, 0.4, 4, 2))[..., None], m=8, mat=SOLID, spec=0.1)
        if g.random() < bare:
            continue
        T = unit(sp[-1] - sp[-6])
        n = leaves if whorl else leaves + g.integers(-2, 3)
        glad = g.uniform(-0.25, 0.25) + 0.25 * out[2]
        for i in range(n):
            f = i / max(n - 1, 1)
            s = 1 - (0.12 if whorl else 0.62) * (1 - f) ** 0.9
            p = sp[int(s * 39)]
            b = a + i * 2.39996 + g.uniform(-0.3, 0.3)
            w = unit(np.array([np.cos(b), np.sin(b), 0]) * 1.0 + T * [1, 1, 0] * 0.8)
            yaw = np.arctan2(w[1], w[0])
            size = g.uniform(0.7, 1.12) * (0.62 + 0.45 * np.sin(PI * min(f + 0.25, 1)) if not whorl else (1.1 - 0.5 * f))
            x = g.random()
            tone = tones[g.integers(len(tones))]
            y = odd[g.integers(len(odd))] if odd and x < few * (3 if f < 0.4 else 1) else tone
            if light:
                y = [held(q, light) for q in y]
            up = (0.15 + 0.75 * f if whorl else 0.35 + 0.45 * out[2]) + g.uniform(-0.25, 0.25)
            leaf(S, p, yaw, L * size, W * size, up, up - g.uniform(0.5, 1.1), seed * 100 + t * 20 + i, turn=g.uniform(-0.4, 0.4), fold=0.35, wave=0.10, waves=2, roll=g.uniform(-roll, roll), pairs=5, net=3, quilt=0.40, paint=green(*y, odd=glad),
                 thru=0.55, spec=0.65, rough=0.38, scorch=0.25 if g.random() < 0.7 else 0.9, bites=int(g.random() < 0.16), holes=int(g.random() < 0.10), shape=oval(1.15 if whorl else 0.82), dens=1.15, floor=None)


def blossom(S, at, r, seed, face=(0, 0)):
    """A small half-open flower, four narrow uneven petals, turned toward face[0], face[1] over."""
    g = R(seed)
    n = 4 + seed % 2
    for k in range(n):
        yaw = k / n * TAU + g.uniform(-0.25, 0.25) + face[0]
        up = 0.75 - face[1] * np.cos(yaw - face[0])
        leaf(S, at, yaw, r * g.uniform(0.80, 1.12), r * g.uniform(0.27, 0.36), up, up - 1.1, seed + k, wave=0.16, pairs=4, quilt=0.4, paint=straight('#6e2a40', '#a96676', '#bb8a92', '#874056'), thru=0.6, shape=oval(1.0, 0.1), scorch=0.5, dens=1.4)
    for k in range(3):
        bead_hair(S, at, unit(np.array([np.cos(face[0]) * face[1], np.sin(face[0]) * face[1], 1]) + g.normal(0, 0.2, 3)), r * 0.4, 0.35, seed + 9 + k, '#a8707a', '#c89c4c', 0.6)


def red_pods(S):
    """The red-podded plant: a glossy bush whose lowest leaves run out into tendrils, each with a flask on its end (a pitcher plant)."""
    g = R(808)
    fx, fy = 134, 148
    tones = [('#1f3f1c', '#446f2e', '#6f8d4c'), ('#234620', '#4d7832', '#789652'), ('#1a381c', '#3c662e', '#66854c')]
    for (mx, my, z, r, s, to, over) in [(105, 84, 31, 11.5, 881, 2.2, 0.6), (180, 87, 30, 10.5, 890, 0.9, 0.4), (190, 112, 25, 9.5, 899, -0.4, 0.8)]:
        blossom(S, ((mx - fx), (fy - my - z * CE) / SE, z), r, s, (to, over))
    shrub(S, (3, 12, 30), 55, 38, 52, 11, 23, 7.4, 81, tones, odd=[('#7a6a22', '#a08a3a', '#c0a860'), ('#5c3a1e', '#80502a', '#9a7040')])
    pods = [(45, 121, 5.4, -0.4), (90, 146, 6.4, 0.2), (60, 176, 7.9, -0.2), (77, 187, 5.2, 0.35), (118, 176, 5.6, 0.3), (131, 206, 7.2, -0.3), (163, 183, 7.4, 0.1), (180, 177, 5.0, 0.5), (199, 129, 6.2, 0.3), (214, 160, 7.8, -0.1)]
    tones = ['#a83430', '#b04634', '#962a30']
    for k, (mx, my, r, t) in enumerate(pods):
        r = r * 1.14
        z = r * 2.3 + g.uniform(0, 4)
        x, y = mx - fx, (fy - my - z * CE) / SE
        a = np.arctan2(y, x) + t
        back = np.array([np.cos(a), np.sin(a), 0])
        tail = np.array([x, y, 0]) - back * r * 2.3 + [0, 0, r * 0.55]
        pitcher(S, (x, y, z), tail, r, 820 + k * 5, tones[k % 3])
        root = np.array([np.cos(a) * 14, np.sin(a) * 14 + 4, 8])
        lo = (root + tail) / 2 + np.array([g.uniform(-8, 8), g.uniform(-8, 8), 0]) + [0, 0, 6]
        hose(S, curve([root, lo, tail + [0, 0, 0.3]], 60), np.linspace(1.6, 1.0, 60), lambda u, v, P: mix(C('#3f4f24'), C('#7a3a2c'), u) * (1 + 0.25 * noise(P, 0.4, 2, 2))[..., None], m=8, deep=0.3)
    for k in range(9):
        a = -2.9 + k * 0.33 + g.uniform(-0.12, 0.12)
        L = g.uniform(40, 62)
        leaf(S, (np.cos(a) * 8, np.sin(a) * 8 + 4, 4), a, L, L * 0.15, 0.3, -0.45, 860 + k * 7, turn=g.uniform(-0.4, 0.4), wave=0.12, pairs=8, net=3, paint=green(*[('#1c3a1a', '#3f6a2c', '#7f9a58'), ('#2a3f1c', '#55702f', '#93a05e')][k % 2]), scorch=0.6, bites=int(g.random() < 0.5), holes=int(g.integers(0, 3)))


def stilt_bush(S):
    """The bush on stilt roots: a red mangrove, leathery leaves in rosettes at the ends of a few limbs with gaps between, standing over wet mud on pale arching roots."""
    g = R(909)
    bark = lambda k: (lambda u, v, P: np.clip(mix(C('#b3a58c'), C('#635744'), np.clip(smooth(22, 1, P[..., 2]) * 0.80 + 0.25 * noise(P, 0.25, k, 3), 0, 1)) * (1 + 0.25 * noise(P * [1, 1, 1], 0.5, k + 1, 3))[..., None], 0, 1))
    mat(S, (4, -8), 74, 0, 921, '#1d2016', '#2c2d1e', lobes=0.12, freq=0.05, spec=0.7, soak=0.72)
    hose(S, curve([(0, 0, 14), (1, 2, 30), (0, 3, 44)], 40), np.linspace(7.5, 5.0, 40), bark(1), m=20, mat=SOLID, spec=0.1, disp=lambda u, v, P: 0.5 * noise(P, 0.3, 3, 3))
    for k in range(14):
        a = k / 14 * TAU + g.uniform(-0.20, 0.20)
        r = g.uniform(70, 106) * (0.92 if np.sin(a) > 0.4 else 1)
        d = np.array([np.cos(a), np.sin(a), 0])
        s = np.array([-d[1], d[0], 0]) * g.uniform(-13, 13)
        h = g.uniform(18, 36)
        sp = curve([d * 3 + [0, 0, h * 0.95], d * r * 0.34 + s * 0.4 + [0, 0, h], d * r * 0.72 + s + [0, 0, h * 0.62], d * r + s * 0.6 + [0, 0, -3]], 70)
        th = g.uniform(2.7, 4.6)
        hose(S, sp, np.linspace(th, th * 0.55, 70) * (1 + 0.12 * noise(sp, 0.15, k, 2)), bark(k), m=14, mat=SOLID, spec=0.12, disp=lambda u, v, P, k=k: 0.4 * noise(P, 0.45, k + 5, 3))
        for f in range(g.integers(0, 3)):
            i = g.integers(24, 50)
            w = unit(d + np.array([-d[1], d[0], 0]) * g.choice([-1, 1]) * g.uniform(0.4, 0.9))
            q = g.uniform(14, 28)
            hose(S, curve([sp[i], sp[i] + w * q * 0.6 + [0, 0, -sp[i][2] * 0.25], sp[i] + w * q + [0, 0, -sp[i][2] - 3]], 40), np.linspace(th * 0.75, th * 0.42, 40), bark(k + 40), m=9, mat=SOLID, spec=0.12)
    tones = [('#1b3b20', '#45743e', '#7f9a5e'), ('#17351d', '#3a6636', '#749058'), ('#213f1e', '#507c40', '#8ba264')]
    #         where each clump of leaves stands, how wide, how light
    clumps = [(-4, 12, 66, 20, 1.25), (-40, 32, 50, 18, 1.35), (8, 54, 44, 16, 1.05), (45, 30, 50, 18, 0.80), (32, -18, 42, 17, 0.62), (-22, -24, 44, 18, 0.95), (-70, -4, 34, 13, 1.15), (66, -6, 30, 9, 0.62)]
    for k, (x, y, z, w, light) in enumerate(clumps):
        hose(S, curve([(0, 2, 34), (x * 0.45 + g.uniform(-4, 4), y * 0.45 + g.uniform(-4, 4), 34 + (z - 34) * 0.4), (x, y, z - w * 0.35)], 40), np.linspace(3.4, 1.7, 40), bark(60 + k), m=12, mat=SOLID, spec=0.1)
        shrub(S, (x, y, z), w, w * 0.75, max(int(w * w / 34), 4), 10, w * 0.62 + 3.5, w * 0.21 + 1.2, 101 + k, tones, whorl=True, light=light, odd=[('#8a7424', '#b39a3c', '#c8b060'), ('#7c4a22', '#9c6a34', '#b48a50')] if k in (1, 4) else (), few=0.022)


def star_leaf(S):
    """The star-leaf: seven or so great leaves flat on the sand (a giant taro's, a rhubarb's), puckered between red ribs, torn and burnt at the edges."""
    g = R(1010)
    def paint(tone, h):
        a, b = C(tone[0]), C(tone[1])
        def f(q):
            x = mix(a, b, np.clip(0.38 + 0.35 * q['blot'] + 0.38 * q['puff'], 0, 1)) * (1 + 0.10 * q['fine'])[..., None]
            x = mix(x, C('#7d7f38') * h, 0.45 * smooth(0.7, 1.8, q['blot'] + 0.3 * q['fine']))
            wide = bump(q['Y'], 1.1 + 2.4 * (1 - q['u'])) + 0.75 * bump(q['dv'], 1.35) * (1 - 0.7 * q['ay']) * smooth(0.0, 0.10, q['u'])
            red = np.clip(np.maximum(q['mid'] * 1.0 + q['ribs'] * 0.85 * (1 - 0.75 * q['ay']), wide), 0, 0.90)
            x = mix(x, C('#8c2f47') * h, red)
            x = mix(x, C('#8a8a48') * h, 0.22 * q['net'])
            return mix(x, C('#c6b58e'), 0.55 * smooth(1.25, 2.1, noise(q['Q'], 0.30, 5, 2) + 0.6 * noise(q['Q'], 0.03, 6, 2)) * (1 - q['ribs']))  # (sand blown on to it)
        return f
    tones = [('#2a4c1e', '#557d36'), ('#2e5020', '#5d8540'), ('#254820', '#4d7734'), ('#385422', '#6b8c42')]
    away = lambda yaw: smooth(-0.7, 1.0, (np.cos(yaw) - 0.85 * np.sin(yaw)) / 1.31)       # (0 toward the sun, 1 on the far side)
    #       yaw, length, half width, fold: no two the same way apart or the same size, one short, one folded up
    big = [(6.10, 124, 37, 0.16), (0.80, 116, 33, 0.20), (1.62, 74, 25, 0.12), (2.42, 126, 39, 0.14), (3.36, 106, 34, 0.18), (4.16, 118, 30, 0.75), (5.18, 112, 38, 0.16)]
    for k, (yaw, L, W, fold) in enumerate(big):
        h = 1.14 - 0.42 * away(yaw)
        leaf(S, (np.cos(yaw) * 4, np.sin(yaw) * 4, 4 + (k * 5 % 7)), yaw, L, W, 0.40 + g.uniform(-0.05, 0.10), -0.30 + g.uniform(-0.12, 0.08), 1020 + k * 9, turn=[0.22, -0.30, 0.35, 0.12, -0.25, 0.30, -0.18][k], fold=fold, cup=0.05,
             wave=0.11, waves=g.uniform(2.2, 3.6), roll=g.uniform(-0.10, 0.10) + (0.35 if k == 5 else 0), pairs=[6, 6, 5, 7, 6, 6, 6][k], slant=0.78, bow=0.45, net=6.0, quilt=0.55, stray=0.30, paint=paint([held(q, h) for q in tones[k % 4]], h), thru=0.42,
             spec=0.60 + 0.45 * (1 - away(yaw)), rough=0.40, bites=[2, 1, 0, 3, 1, 2, 2][k], scorch=[0.5, 0.9, 0.4, 0.7, 1.0, 0.5, 0.8][k], shape=lambda q: np.sin(PI * np.clip(q, 0, 1) ** 0.78) ** 0.86 * (1 - 0.10 * q) + 0.05 * (1 - q))
    for k, (yaw, L, W, up) in enumerate([(0.35, 68, 21, 0.75), (2.95, 58, 19, 0.85), (4.75, 66, 21, 0.80), (3.9, 34, 9, 1.05), (1.9, 42, 11, 1.0)]):
        leaf(S, (np.cos(yaw) * 2, np.sin(yaw) * 2, 12), yaw, L, W, up, up - 1.0, 1090 + k * 9, turn=g.uniform(-0.3, 0.3), fold=0.55 if k < 3 else 1.2, wave=0.10, pairs=5, slant=0.8, net=4.5, quilt=0.5, stray=0.25, paint=paint(('#4f762c', '#8cab52'), 1.08), thru=0.6, spec=0.6, rough=0.35, bites=int(k == 1), scorch=0.15)


PLANTS = {  # name: (region, number, shape, where its foot stands in the picture, how bright it is developed, how many bytes the picture and its glow may take: 1.5 times the old ones')
    'dome': ('alien', 1, bloom_dome, (116, 122), 1.0, 14700, 15500),
    'tubes': ('alien', 2, bloom_tubes, (128, 150), 1.08, 23700, 18400),
    'eyes': ('alien', 3, bloom_eyes, (124, 132), 1.08, 28300, 24800),
    'pods': ('alien', 4, bloom_pods, (126, 138), 1.14, 21000, 18600),
    'star': ('alien', 5, bloom_star, (126, 136), 1.08, 22200, 21200),
    'leaf': ('alien', 6, bloom_leaf, (124, 134), 1.0, 21600, 20200),
    'ember': ('volcanic', 4, ember_flower, (126, 124), 1.05, 22300, 0),
    'stilts': ('swamp', 4, stilt_bush, (128, 142), 1.0, 18900, 0),
    'redpods': ('swamp', 6, red_pods, (134, 148), 1.0, 24000, 0),
    'starleaf': ('tropical', 3, star_leaf, (126, 128), 1.0, 16000, 0),
}

# by day: how much lighter the side toward the sun is than the middle, and how heavy the shadow, where it isn't the usual
SIDE = {'dome': 0.22, 'eyes': 0.10, 'pods': 0.10, 'star': 0.28, 'leaf': 0.10, 'ember': 0.10, 'redpods': 0.15, 'stilts': 0.10, 'starleaf': 0.12}
WEIGHT = {'ember': 1.2}

# by night: how strongly each one's own light is developed, and what its colour is turned by
NIGHT = {'dome': (1.7, (0.86, 1.20, 1.35)), 'tubes': (0.52, (1, 1.4, 1)), 'eyes': (2.0, (1, 1.24, 1.25)), 'pods': (1.8, (1.0, 1.28, 1.1)), 'star': (2.2, (1, 1.1, 1.15)), 'leaf': (2.55, (0.95, 1.2, 1.35))}

if __name__ == '__main__':
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    spp = 196
    names = []
    for a in sys.argv[2:]:
        if a.startswith('spp='):
            spp = int(a[4:])
        else:
            names.append(a)
    for name in names or PLANTS:
        biome, n, make, foot, bright, most, most_glow = PLANTS[name]
        t0 = time.time()
        S = Stage()
        make(S)
        t1 = time.time()
        px, E = S.light(biome, foot, spp)
        f = f'{out}/{biome}-plant-{n}'
        size = write(day_picture(px, E, bright, side=SIDE.get(name, 0.0), weight=WEIGHT.get(name, 1.0)), f + '.webp', most)
        if biome == 'alien':
            size = (size, write(night_picture(px, NIGHT[name][0], tint=NIGHT[name][1]), f + '-glow.webp', most_glow))
        print(f'{name}: {sum(len(p[7]) for p in S.parts)} faces, shaped in {t1 - t0:.1f} s, lit in {time.time() - t1:.1f} s, {size} bytes', flush=True)

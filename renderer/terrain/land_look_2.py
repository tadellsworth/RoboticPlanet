"""The natural ground of Blackwater (swamp), the Cinderlands (volcanic), Argos (lunar), the Bloom (alien) and the Hollow
(hollow): the same six pictures as land_look.py makes for the Rust and Greenreach, at the same sizes and with the same tools
(js/land-look.js paints with them; each biome's numbers are in js/land-looks.js). Each biome's rock, cliff and litter are its own:

  swamp     dark wet mud and peat under mats of moss, puddles, reed litter; drowned round boulders; banks of peat bound by roots.
  volcanic  ash and cinders over ropy lava; a crag of basalt columns and clinker; columnar faces, a few joints still hot.
  lunar     regolith with soft craters of every size and the rays of a few fresh ones; sharp broken rock in hard shade.
  alien     violet moss over dark soil, swollen roots; purple-grey rock the roots creep over, with thin bright threads.
  hollow    a wet cavern floor in low stone terraces; dripstone domes; flowstone curtains with the Bloom along their brow.

Where a biome's ground lights up at night (ground-glow.webp, kept as it is), its cracks or threads are laid into the new ground
at the very same places, so the light comes out of something.

Run from renderer/:  PYTHONPATH=terrain python3 terrain/land_look_2.py <out> [swamp volcanic lunar alien hollow] [ground drift crag cliff bits ramp]
"""
import os
import sys
import numpy as np
from PIL import Image
from tex import *
from terrain_biomes import over, leaf_patch, cast_shadow, ds_rgba
from terrain_seafloor import ripple_field
from land_look import C, cells, facets, occlusion, put, CLIFF_ROWS, RIM

BIOMES = ('swamp', 'volcanic', 'lunar', 'alien', 'hollow')
SEED = {'swamp': 21000, 'volcanic': 22000, 'lunar': 23000, 'alien': 24000, 'hollow': 25000}
HERE = os.path.dirname(os.path.abspath(__file__))
ss_ = smoothstep


# ------------------------------------------------------------------ tools

def glow(b, n=512):
    """How bright the biome's ground is at night at each place (0 .. 1), over the ground picture's 4 x 4 tiles."""
    im = Image.open(os.path.join(HERE, '../../art/biomes', b, 'ground-glow.webp')).convert('RGB').resize((n, n), Image.LANCZOS)
    return np.asarray(im, float).max(-1) / 255.0


def tubes(w, h, paths, wrap=(True, True)):
    """Round roots, ropes and threads laid along paths of (x, y, r): how high each stands (0: none), whose it is, and how far along."""
    H = np.zeros((h, w)); ID = np.full((h, w), -1); T = np.zeros((h, w))
    for k, p in enumerate(paths):
        n = len(p)
        for q in range(n):
            x, y, r = p[q]
            if r <= 0: continue
            R = int(np.ceil(r)) + 1; ix, iy = int(np.floor(x)), int(np.floor(y))
            xs = np.arange(ix - R, ix + R + 1); ys = np.arange(iy - R, iy + R + 1)
            z = r * r - (xs + 0.5 - x)[None] ** 2 - (ys + 0.5 - y)[:, None] ** 2
            okx = np.ones(len(xs), bool) if wrap[0] else (xs >= 0) & (xs < w); oky = np.ones(len(ys), bool) if wrap[1] else (ys >= 0) & (ys < h)
            if not okx.any() or not oky.any(): continue
            z = z[oky][:, okx]; Y, X = np.ix_(ys[oky] % h, xs[okx] % w); z = np.sqrt(np.clip(z, 0, None))
            up = z > H[Y, X]
            H[Y, X] = np.where(up, z, H[Y, X]); ID[Y, X] = np.where(up, k, ID[Y, X]); T[Y, X] = np.where(up, q / n, T[Y, X])
    return H, ID, T


def wander(rng, x, y, ang, L, r0, r1, turn=0.10, pull=None, k=0.05, step=None, bulge=0.0):
    """A path from (x, y) heading `ang`, L px long, r0 px thick thinning to r1, winding; `pull` an angle it keeps coming back to."""
    step = step or max(1.0, 0.5 * min(r0, 3)); n = max(4, int(L / step)); da = 0.0; o = np.zeros((n, 3)); ph = rng.uniform(0, 6.3)
    for q in range(n):
        t = q / n; r = r0 + (r1 - r0) * t
        o[q] = (x, y, r * (1 + bulge * np.sin(ph + q * step / (r0 * 2.6))))
        da = da * 0.90 + rng.normal(0, turn) * step ** 0.5 * 0.20
        if pull is not None: da -= k * np.sin(ang - pull) * step * 0.12
        ang += da; x += np.cos(ang) * step; y += np.sin(ang) * step
    return o


def branch(rng, p, n, L, turn=0.12, spread=0.9, pull=None, k=0.05):
    """Side roots of path p."""
    o = []
    for _ in range(n):
        q = int(len(p) * rng.uniform(0.12, 0.8)); x, y, r = p[q]; a = np.arctan2(p[min(q + 3, len(p) - 1), 1] - y, p[min(q + 3, len(p) - 1), 0] - x)
        o.append(wander(rng, x, y, a + rng.choice([-1, 1]) * rng.uniform(0.4, spread), L * rng.uniform(0.4, 1.1), r * 0.62, max(0.4, r * 0.18), turn, pull, k))
    return o


def shade(H, k, el=45, sh_el=34, sh_n=34, sh_soft=1.0, dark=0.34):
    """The light on a height field that joins up: how lit each place is, and its own thrown shade in it (flat ground: about 1)."""
    N = normals_from_height(H * k); lit = lambert(N, 225, el) / np.sin(np.radians(el))
    sh = blur_wrap(cast_shadow(H, sh_n, sh_el), sh_soft)
    return lit, sh, lit * (dark + (1 - dark) * sh), N


def gloss(N, power=26):
    return spec(N, power, 225, 40)


def squash(o, m):
    """Drift offsets round 0, evened out and kept within m of mid grey."""
    o = o - o.mean((0, 1)); return np.clip(0.5 + m * np.tanh(o / m), 0.02, 0.98)


# ------------------------------------------------------------------ ground: 512 px over 4 x 4 tiles

def strew(img, seed, F, cols, L, W, shadow=0.3):
    """Litter evenly spread, all alike in weight, so none marks where the picture comes round again."""
    rng = np.random.default_rng(seed); N = img.shape[0]
    for a in range(F):
        for q in range(F):
            x, y = (a + rng.uniform(0.05, 0.95)) * N / F, (q + rng.uniform(0.05, 0.95)) * N / F
            c = C(cols[rng.integers(len(cols))]) * rng.uniform(0.9, 1.1); l = rng.uniform(*L)
            stamp(img, leaf_patch(l, l * rng.uniform(*W), rng.uniform(0, 3.1), c, c * 0.8, ss=4, shadow=(0.8, 0.8), sh_op=shadow), x, y)


def ground(b):
    N = 512; s = SEED[b]; f = lambda k, lo, hi, beta=1.4, **o: fbm(N, s + k, lo, hi, beta=beta, **o)
    rgba = lambda c: np.concatenate([np.clip(c, 0, 1), np.ones((N, N, 1))], -1)
    if b == 'swamp':
        z1, z2, z3 = f(1, 14, 120, 1.6), f(2, 14, 160, 1.6), f(3, 60, 256, 1.0)
        col = mix(C('#3f3a22'), C('#56532f'), ss_(-1.6, 1.6, z1))                      # mud
        col = over(col, C('#2c2616'), ss_(0.2, 1.9, z2) * 0.55)                         # peat
        H = 0.9 * z1 + 0.22 * z3 + 0.4 * f(4, 30, 120, 1.4)
        m = 0.12 + 0.66 * ss_(-0.9, 1.5, f(5, 13, 90, 1.7) + 0.2 * z3)                 # moss, in low cushions
        F1, _, ID, _, _ = cells(N, N, 44, 44, s + 6, 0.95, (3 * f(7, 12, 60), 3 * f(8, 12, 60)))
        cu = np.sqrt(np.clip(0.8 - F1, 0, 1)); H = H + m * (1.0 * cu + 0.25 * z3)
        rng = np.random.default_rng(s); v = rng.uniform(0, 1, 44 * 44)[ID]
        moss = mix(C('#47502a'), C('#6d7a3e'), np.clip(0.30 + 0.45 * cu + 0.30 * (v - 0.5) + 0.12 * z3, 0, 1))
        col = over(col, moss, m * 0.88)
        lit, _, l, Nn = shade(H, 0.55, 50, 40, 10); col = col * (0.62 + 0.40 * l)[..., None]
        wet = ss_(0.4, 1.6, -blur_wrap(H, 2) / H.std()) * (1 - m) * 0.8
        col = over(col, C('#23231a'), wet * 0.45) + (wet * gloss(normals_from_height(blur_wrap(H, 1) * 0.7), 14) * 0.22)[..., None] * C('#b9c4a8')
        img = rgba(col); strew(img, s + 9, 20, ['#7d7445', '#6b6136', '#8d8350', '#4a3d22', '#5f5a30', '#93924f'], (4, 9), (0.10, 0.26)); return img[..., :3]
    if b == 'volcanic':
        z1, z2, z3 = f(1, 14, 140, 1.6), f(2, 14, 160, 1.6), f(3, 70, 256, 0.9)
        col = mix(C('#3b3634'), C('#59524d'), ss_(-1.7, 1.7, z1)); col = over(col, C('#756d66'), ss_(0.5, 2.2, z2) * 0.5)
        H = 0.55 * z1 + 0.22 * z3 + 0.3 * f(4, 26, 110, 1.4)
        # the old lava under the ash: pocked, with gas holes
        F1, _, ID, _, _ = cells(N, N, 60, 60, s + 5, 0.95); rng = np.random.default_rng(s); big = rng.uniform(0, 1, 3600)[ID]
        pit = (1 - ss_(0.10, 0.30, F1)) * (big > 0.62) * ss_(-0.2, 0.9, f(6, 13, 40, 1.4)); H = H - 1.2 * pit
        g = glow(b, N); wide = np.clip(ndimage.gaussian_filter(g, 2.2, mode='wrap') * 3.2, 0, 1); H = H - 2.6 * wide
        lit, _, l, Nn = shade(H, 0.55, 50, 40, 10); col = col * (0.58 + 0.44 * l)[..., None] * (1 - 0.35 * pit)[..., None]
        img = rgba(over(col, C('#171110'), wide * 0.8))
        strew(img, s + 9, 24, ['#2a2625', '#1f1c1b', '#5b4038', '#6d4636', '#8b827a', '#3a3533', '#4d4642'], (1.8, 3.6), (0.7, 1.0), 0.4)
        return over(img[..., :3], C('#a8421c'), np.clip(g * 1.5, 0, 1) * 0.75)                # (the old light's own cracks, a dull red by day)
    if b == 'lunar':
        z1, z2, z3 = f(1, 14, 90, 1.6), f(2, 16, 160, 1.5), f(3, 80, 256, 0.7)
        col = mix(C('#74757a'), C('#8e8f94'), ss_(-1.8, 1.8, z1 + 0.4 * z2)) * (1 + 0.035 * z3)[..., None]
        H = 0.28 * z1 + 0.12 * f(4, 40, 200, 1.0)
        rng = np.random.default_rng(s)
        for (n, r0, r1) in ((625, 1.8, 3.6), (121, 4.0, 7.5), (16, 8, 12)):                                # small pits, evenly spread
            F = int(round(n ** 0.5))
            for a in range(F):
                for q in range(F): crater(H, (a + rng.uniform(0, 1)) * N / F, (q + rng.uniform(0, 1)) * N / F, rng.uniform(r0, r1), rng.uniform(0.35, 0.95) * (0.7 if r1 > 8 else 1))
        l = shade(H, 0.42, 38, 30, 8)[2]; col = col * (0.52 + 0.50 * l)[..., None]
        img = rgba(col); strew(img, s + 9, 15, ['#a5a6aa', '#5a5b60', '#8f9094', '#b8b9bd'], (1.5, 2.8), (0.7, 1.0), 0.6); return img[..., :3]
    if b == 'alien':
        z1, z2, z3 = f(1, 14, 100, 1.8), f(2, 14, 160, 1.6), f(3, 70, 256, 0.8)
        soil = mix(C('#3c2f4b'), C('#544267'), ss_(-1.7, 1.7, z1)); m = ss_(-1.9, 0.9, f(5, 13, 80, 1.5) + 0.2 * z3)
        F1, F2, ID, _, _ = cells(N, N, 34, 34, s + 6, 0.95, (5 * f(7, 12, 70), 5 * f(8, 12, 70)))
        rng = np.random.default_rng(s); v = rng.uniform(0, 1, 34 * 34)[ID]
        cu = np.sqrt(np.clip(0.8 - F1, 0, 1)); H = 0.45 * z1 + 0.15 * z3 + m * (1.0 * cu * (0.6 + 0.6 * v) + 0.22 * z3)
        moss = mix(C('#533f70'), C('#7d62a0'), np.clip(0.16 + 0.55 * cu + 0.32 * (v - 0.5) + 0.10 * z3, 0, 1))
        col = over(soil, moss, m * 0.92); col = over(col, C('#a487c4'), ss_(1.5, 2.6, z3 + 0.6 * cu) * m * 0.45)
        g = glow(b, N); core = np.clip(g * 1.5, 0, 1); body = np.clip(ndimage.gaussian_filter(g, 1.6, mode='wrap') * 2.4, 0, 1); H = H + 2.2 * body
        lit, _, l, Nn = shade(H, 0.55, 50, 40, 10); col = col * (0.60 + 0.42 * l)[..., None]
        img = rgba(col); strew(img, s + 9, 16, ['#6a4a86', '#38284a', '#9a7ab8', '#58406e'], (2.5, 5), (0.4, 0.8), 0.3)
        return over(over(img[..., :3], C('#7d3f86'), body * 0.42), C('#c98ad0'), core * 0.42)
    # the Hollow
    z1, z2, z3 = f(1, 14, 90, 2.0), f(2, 14, 160, 1.9), f(3, 70, 256, 0.8)
    col = mix(C('#5a5368'), C('#7a7288'), ss_(-1.9, 1.9, z1 + 0.3 * z2)); col = over(col, C('#37313f'), ss_(0.4, 2.0, z2) * 0.5)
    F1, F2, ID, _, _ = cells(N, N, 13, 13, s + 5, 0.9, (7 * f(6, 12, 60), 7 * f(7, 12, 60)))
    cr = (1 - ss_(0.0, 0.05, F2 - F1)) * ss_(-0.4, 0.8, f(8, 12, 40, 1.4)); H = 0.45 * z1 + 0.10 * f(4, 30, 140, 1.6) + 0.03 * z3 - 1.7 * cr
    G1, _, GID, _, _ = cells(N, N, 40, 40, s + 9, 0.95); rng = np.random.default_rng(s); dot = (1 - ss_(0.12, 0.34, G1)) * (rng.uniform(0, 1, 1600)[GID] > 0.7); H = H - 0.8 * dot   # drip pits
    g = glow(b, N); core = np.clip(g * 2.0, 0, 1); body = np.clip(ndimage.gaussian_filter(g, 2.4, mode='wrap') * 4.0, 0, 1); H = H + 1.5 * body
    lit, _, l, Nn = shade(H, 0.55, 48, 40, 10); col = col * (0.58 + 0.44 * l)[..., None] * (1 - 0.30 * cr)[..., None]
    col = col + (gloss(normals_from_height(blur_wrap(H, 1.2) * 0.9), 18) * 0.16 * ss_(-0.6, 1.2, -z2))[..., None] * C('#c9c6e8')     # wet
    moss = mix(C('#4b3470'), C('#8762bd'), np.clip(0.5 + 0.3 * z3, 0, 1)) * (0.6 + 0.5 * l)[..., None]
    col = over(col, moss, np.clip(body * 0.9 + ss_(1.3, 2.2, f(10, 13, 120, 1.4)) * 0.6, 0, 1)); return over(col, C('#a981e6'), core * 0.5)


def crater(H, cx, cy, R, amp, rim=0.30):
    """A bowl of radius R px sunk into H (joined up all round), its floor round, a raised rim thinning outward; amp 1 = fresh."""
    n, w = H.shape; r = int(R * 2.1) + 2; x0, y0 = int(np.floor(cx)), int(np.floor(cy))
    ys, xs = np.mgrid[y0 - r:y0 + r + 1, x0 - r:x0 + r + 1]; d = np.hypot(xs + 0.5 - cx, ys + 0.5 - cy) / R
    z = np.where(d < 1, (d ** 2 - 1) * 0.42 + rim * 0.30, rim * 0.30 * np.exp(-(np.clip(d - 1, 0, 9) / 0.32) ** 1.2))
    np.add.at(H, (ys % n, xs % w), z * R * amp)


# ------------------------------------------------------------------ drifts: 1024 px over 16 x 16 tiles, laid over the ground ("overlay")

def drift(b):
    n = 1024; s = SEED[b] + 100; f = lambda k, lo, hi, beta=1.7, **o: fbm(n, s + k, lo, hi, beta=beta, **o); V = lambda *c: np.array(c, float)
    if b == 'swamp':
        a, p = f(1, 3, 40, 1.6), f(2, 3, 50, 1.6); fine = f(3, 60, 300, 0.9)
        mat = ss_(-0.6, 1.5, a + 0.14 * fine); peat = ss_(0.0, 1.9, p + 0.10 * fine) * (1 - 0.7 * mat)
        o = 0.045 * f(4, 2, 12)[..., None] * V(1, 1, 1) + mat[..., None] * V(0.010, 0.075, -0.030) + peat[..., None] * V(-0.075, -0.155, -0.085)
        # puddles: small, dark and still, the sky in them, mud banked round them
        w = f(5, 7, 40, 2.0) + 0.05 * fine + 0.35 * np.clip(p, -1, 1.2); pool = ss_(1.62, 1.95, w); bank = ss_(0.8, 1.6, w) * (1 - pool)
        H = 2.6 * f(7, 3, 24, 1.8) + 1.4 * mat + 0.5 * mat * fine - 3.4 * ss_(1.1, 1.9, w)
        l = relief(normals_from_height(blur_wrap(H, 0.8) * 0.8), 225, 46) - 1
        o = o + (0.24 * l * (1 - pool))[..., None] + bank[..., None] * V(-0.085, -0.125, -0.08)
        o = over(o, V(-0.215, -0.245, -0.09), pool * 0.92) + (pool * ss_(-0.4, 1.6, f(8, 6, 40, 1.6, aniso=(0.5, 1.6))) * 0.17)[..., None] * V(0.8, 0.9, 1.3)
        straw = ss_(1.1, 2.4, f(9, 30, 200, 0.8, aniso=(1, 5), angle=0.7) + f(10, 30, 200, 0.8, aniso=(1, 5), angle=-0.5)) * ss_(0.2, 1.4, f(11, 3, 16)) * (1 - pool)
        o = o + straw[..., None] * V(0.12, 0.085, 0.01); return squash(o, 0.36)
    if b == 'volcanic':
        # ropy lava: tongues of it that cooled as they crept, their skin dragged into curved ropes
        wx, wy = f(1, 3, 9, 1.8), f(2, 3, 9, 1.8); ys, xs = np.mgrid[0:n, 0:n].astype(float)
        ang = 0.5; u = (xs * np.cos(ang) + ys * np.sin(ang)); ph, a = ripple_field(n, s + 3, 16 / 0.31, ang, 0.55, 9.0)
        ph = ph + 3.0 * wx + 1.4 * wy + 0.5 * f(4, 14, 50, 1.6); rope = np.abs(np.sin(ph / 2)) ** 0.8
        lobe = f(5, 3, 26, 1.7); m = ss_(0.62, 0.90, lobe); edge = ss_(0.30, 0.66, lobe) * (1 - m)
        H = m * (2.4 + 2.6 * rope * np.clip(a, 0.35, 1.4)) + 1.1 * f(6, 4, 40, 1.6) + 0.25 * f(7, 60, 300, 0.8)
        l = relief(normals_from_height(blur_wrap(H, 0.9) * 0.9), 225, 46) - 1
        o = (0.23 * np.clip(l, -0.9, 1.1))[..., None] + m[..., None] * V(-0.085, -0.080, -0.068) - edge[..., None] * 0.030
        ash = ss_(0.3, 1.7, f(8, 3, 40, 1.6, aniso=(0.8, 1.9), angle=-0.42) + 0.16 * f(9, 40, 200, 0.9)) * (1 - 0.75 * m)      # pale ash, blown one way
        rust = ss_(0.9, 2.1, f(10, 4, 40, 1.6)) * (1 - ash); o = o + ash[..., None] * V(0.170, 0.160, 0.150) + rust[..., None] * V(0.075, -0.005, -0.040)
        cin = ss_(1.0, 2.0, f(11, 80, 400, 0.6)) * ss_(0.0, 1.2, f(12, 3, 18)) ; return squash(o - (0.10 * cin)[..., None], 0.34)
    if b == 'lunar':
        rng = np.random.default_rng(s); H = 4.0 * f(1, 2, 10, 1.9) + 0.25 * f(2, 20, 120, 1.4); bright = 0.35 * f(3, 2, 14)
        rs = []
        for R0, R1, k in ((84, 60, 3), (58, 36, 8), (34, 20, 26), (19, 10, 90), (10, 5, 330)):                               # (px, 64 a tile)
            for _ in range(k):
                R = rng.uniform(R1, R0)
                for _ in range(40):
                    x, y = rng.uniform(0, n, 2)
                    if R < 18 or all(np.hypot((x - c[0] + n / 2) % n - n / 2, (y - c[1] + n / 2) % n - n / 2) > 0.9 * (R + c[2]) for c in rs): break
                rs.append((x, y, R)); crater(H, x, y, R, (0.46 + 0.54 * rng.uniform() ** 1.5) * (0.55 if R > 58 else 0.72 if R > 34 else 0.9 if R > 19 else 1.0))
        ys, xs = np.mgrid[0:n, 0:n].astype(float) + 0.5
        for q in range(4):                                                                                                      # fresh ones, their rays thrown wide
            x, y = (np.array([[0.2, 0.3], [0.7, 0.16], [0.45, 0.72], [0.88, 0.62]])[q] + rng.uniform(-0.06, 0.06, 2)) * n; R = rng.uniform(9, 17); crater(H, x, y, R, 0.95, 0.42)
            dx, dy = (xs - x + n / 2) % n - n / 2, (ys - y + n / 2) % n - n / 2; d = np.hypot(dx, dy) / R; th = np.arctan2(dy, dx)
            ray = sum(np.exp(-((np.angle(np.exp(1j * (th - t))) * np.clip(d, 1, 9) / rng.uniform(0.7, 1.5)) ** 2)) * np.exp(-d / rng.uniform(2.2, 5.5)) * rng.uniform(0.5, 1.2) for t in rng.uniform(-np.pi, np.pi, 13))
            bright = bright + 1.5 * ray * (0.75 + 0.35 * f(20 + q, 30, 200, 1.0)) + 0.9 * np.exp(-(d / 2.0) ** 2)
        l = relief(normals_from_height(blur_wrap(H, 0.7) * 0.62), 225, 34) - 1
        o = (0.50 * np.clip(l, -0.85, 1.1))[..., None] + (0.050 * bright)[..., None] * V(1, 1, 1.02) + 0.02 * f(5, 3, 30)[..., None] * V(1.1, 1.0, 0.85); return squash(o, 0.36)
    if b == 'alien':
        rng = np.random.default_rng(s); a, p = f(1, 3, 40, 1.6), f(2, 3, 40, 1.6); fine = f(3, 60, 300, 0.9)
        bare = ss_(0.2, 1.7, p + 0.16 * fine); lush = ss_(0.1, 1.4, a) * (1 - bare)
        P = []
        for _ in range(17):                                                                                                    # roots, swollen under the moss
            q = wander(rng, *rng.uniform(0, n, 2), rng.uniform(0, TAU), rng.uniform(300, 760), rng.uniform(4.4, 7.4), 1.0, 0.085, bulge=0.12); P += [q] + branch(rng, q, 6, 190)
        R, ID, T = tubes(n, n, P); r = ss_(0.0, 2.5, blur_wrap(R, 0.8))
        H = 2.4 * f(4, 3, 24, 1.8) + 1.3 * (1 - bare) + 0.5 * (1 - bare) * fine + 1.15 * blur_wrap(R, 0.9)
        l = relief(normals_from_height(blur_wrap(H, 0.8) * 0.8), 225, 46) - 1
        o = (0.24 * l)[..., None] + 0.03 * f(5, 2, 10)[..., None] * V(1, 1, 1) + bare[..., None] * V(-0.125, -0.055, -0.185) + lush[..., None] * V(0.080, 0.055, 0.090) + r[..., None] * V(0.13, -0.02, 0.01)
        o = o - (0.10 * np.clip(ndimage.gaussian_filter(r, 5, mode='wrap') - r, 0, 1))[..., None]
        blush = ss_(1.1, 2.0, f(6, 4, 50, 1.6) + 0.2 * fine) * (1 - bare); return squash(o + blush[..., None] * V(0.105, -0.02, 0.015), 0.36)
    # the Hollow: low terraces of flowstone, each with a thin raised lip, still water lying in some
    z = f(1, 3, 14, 2.0) + 0.05 * f(2, 20, 90, 1.6); st = z * 2.1; k = np.floor(st); fr = st - k
    lip = np.exp(-((fr - 0.05) / 0.055) ** 2); on = ss_(-0.3, 0.7, f(3, 3, 12)); H = on * (2.6 * (k + ss_(0.0, 0.08, fr)) + 2.2 * lip) + 2.2 * f(4, 3, 30, 1.8) + 0.3 * f(5, 40, 200, 1.0)
    l = relief(normals_from_height(blur_wrap(H, 0.9) * 0.85), 225, 46) - 1
    wet = on * ss_(0.12, 0.5, fr) * ss_(0.5, 1.4, f(6, 3, 14)); silt = ss_(0.2, 1.5, f(7, 3, 40, 1.6))
    o = (0.24 * np.clip(l, -0.9, 1.2))[..., None] + (on * lip * 0.07)[..., None] * V(1, 1, 1) + silt[..., None] * V(0.055, 0.045, 0.035)
    o = o + wet[..., None] * V(-0.13, -0.12, -0.075) + (wet * ss_(0.4, 1.8, f(8, 8, 60, 1.5)) * 0.10)[..., None] * V(0.9, 1, 1.4)
    blm = ss_(1.0, 1.9, f(9, 4, 60, 1.5) + 0.2 * f(10, 60, 300, 0.9)); return squash(o + blm[..., None] * V(0.02, -0.055, 0.07), 0.34)


# ------------------------------------------------------------------ rock from above: 1024 px over 8 x 8 tiles

def crag(b):
    n = 1024; s = SEED[b] + 200; f = lambda k, lo, hi, beta=1.6, **o: fbm(n, s + k, lo, hi, beta=beta, **o); rng = np.random.default_rng(s)
    if b == 'swamp':
        # drowned boulders, worn round, black water and peat between them, moss over the tops and roots across
        W = (16 * f(1, 4, 24), 16 * f(2, 4, 24)); a1, a2, ia, dx, dy = cells(n, n, 9, 9, s + 3, 0.8, W); b1, b2, ib, ex, ey = cells(n, n, 24, 24, s + 4, 0.9, W)
        t = rng.normal(0, 1, (81, 3)); u = rng.normal(0, 1, (576, 3))
        H = 40 * np.sqrt(np.clip(1.0 - (a1 / 0.86) ** 2, 0, 1)) + 5 * t[ia, 0] + 9 * (t[ia, 1] * dx + t[ia, 2] * dy) + 9 * np.sqrt(np.clip(1.0 - (b1 / 0.9) ** 2, 0, 1)) + 4 * (u[ib, 1] * ex + u[ib, 2] * ey)
        c, ec, _ = facets(n, n, 30, 30, s + 5, 7, 2.4, W); H = H + c + 2.0 * f(6, 14, 90, 1.7) + 0.8 * f(7, 60, 360, 0.9)
        P = []
        for _ in range(26): q = wander(rng, *rng.uniform(0, n, 2), rng.uniform(0, TAU), rng.uniform(200, 560), rng.uniform(4.0, 8.5), 1.2, 0.11); P += [q] + branch(rng, q, 4, 110)
        R, ID, T = tubes(n, n, P); rt = R > 0.6; H = np.where(rt, blur_wrap(H, 6) + 1.1 * R + 3, H); H = blur_wrap(H, 0.8)
        lit, sh, l, Nn = shade(H, 0.42, 45, 34, 40); ao = np.clip(occlusion(H, 12, 0.05) + occlusion(H, 3, 0.10), 0, 1); up = ss_(0.70, 0.97, blur_wrap(Nn[..., 2], 2))
        base = mix(C('#3c3e37'), C('#6a6c60'), ss_(-1.5, 1.5, f(8, 5, 60) + 0.5 * t[ia, 0])); m = ss_(-0.35, 0.7, f(9, 5, 70) + 1.4 * (up - 0.62)); mh = f(10, 70, 340, 0.8)
        base = over(base, mix(C('#30391d'), C('#56663a'), ss_(-1.6, 1.8, 0.7 * mh + 0.6 * f(11, 8, 50))), m * 0.88 * (1 - 0.6 * rt))
        base = np.where(rt[..., None], mix(C('#40341f'), C('#66543a'), np.clip(0.4 + 0.2 * mh, 0, 1)) * (1 - 0.4 * m[..., None] * V3(0.4, 0.0, 0.5)), base)
        col = base * (0.20 + 0.92 * l)[..., None] * (1 - 0.78 * ao)[..., None]; low = ss_(0.45, 1.0, ao) * (1 - rt)
        return over(col, C('#0f130d'), low * 0.6) + (low * gloss(normals_from_height(f(12, 8, 40, 1.6) * 1.5), 10) * 0.05)[..., None]
    if b == 'volcanic':
        # the tops of basalt columns, each broken at its own height, with clinker lying over a good part of them
        W = (3.2 * f(1, 5, 40), 3.2 * f(2, 5, 40)); gx = 30; a1, a2, ia, dx, dy = cells(n, n, gx, gx, s + 3, 0.62, W); e = a2 - a1
        slow = f(4, 3, 12, 1.9); py, px = np.divmod(np.arange(gx * gx), gx); hc = 26 * slow[(py * n // gx + 17) % n, (px * n // gx + 17) % n] + rng.normal(0, 9.0, gx * gx); hc = np.round(hc / 9) * 9 + rng.normal(0, 1.2, gx * gx)
        t = rng.normal(0, 1, (gx * gx, 2)); colH = hc[ia] + 7.0 * (t[ia, 0] * dx + t[ia, 1] * dy) - 5.5 * (1 - ss_(0.02, 0.16, e)) - 1.5 * a1 ** 2 * 6
        c, ec, _ = facets(n, n, 26, 26, s + 5, 26, 10, (5 * f(6, 8, 60), 5 * f(7, 8, 60))); d, ed, _ = facets(n, n, 60, 60, s + 8, 12, 4.4, (4 * f(6, 8, 60), 4 * f(7, 8, 60)))
        cl = 14 * slow + c + d + 4.5 * np.abs(f(9, 30, 200, 1.0)) + 1.5 * f(10, 70, 400, 0.8) + 5; mk = ss_(-0.45, 0.10, f(11, 3, 22, 1.7) + 0.25 * f(12, 20, 90))
        H = colH * (1 - mk) + cl * mk + 0.5 * f(13, 80, 400, 0.7); H = blur_wrap(H, 0.75)
        lit, sh, l, Nn = shade(H, 0.46, 44, 34, 40); ao = np.clip(occlusion(H, 9, 0.06) + occlusion(H, 3, 0.12), 0, 1)
        base = mix(C('#363231'), C('#5a5350'), ss_(-1.5, 1.5, f(14, 5, 60))) * (0.82 + 0.34 * rng.uniform(0, 1, gx * gx)[ia] * (1 - mk) + 0.10 * mk)[..., None]
        base = over(base, C('#5a3a2e'), ss_(0.8, 1.9, f(15, 6, 60)) * 0.45 * mk); base = over(base, C('#8b837b'), ss_(0.62, 0.97, blur_wrap(Nn[..., 2], 1.5)) * ss_(0.1, 1.5, f(16, 5, 60)) * 0.36)     # ash lying on the flats
        col = base * (0.20 + 1.0 * l)[..., None] * (1 - 0.72 * ao)[..., None]; return col + (gloss(Nn, 40) * 0.10 * mk * sh)[..., None]
    if b == 'lunar':
        # big plates of rock snapped off clean, black shade between them, dust in the lows
        W = (5 * f(1, 5, 40), 5 * f(2, 5, 40)); W2 = (1.2 * f(3, 14, 120, 1.2), 1.2 * f(4, 14, 120, 1.2))
        a, ea, ia = facets(n, n, 7, 7, s + 5, 38, 20, W); c, ec, ic = facets(n, n, 17, 17, s + 6, 27, 11, W2); d, ed, _ = facets(n, n, 44, 44, s + 7, 10, 3.6, W2)
        H = a + c + d + 0.5 * f(8, 50, 340, 0.9) + 8 * f(9, 2, 9, 1.8) - 6 * (1 - ss_(0, 0.05, ea)) - 2.5 * (1 - ss_(0, 0.06, ec)) * ss_(-0.3, 0.8, f(10, 4, 20)); H = blur_wrap(H, 0.7)
        Nn = normals_from_height(H * 0.50); lit = lambert(Nn, 225, 36) / np.sin(np.radians(36)); sh = blur_wrap(cast_shadow(H, 52, 30), 0.7); ao = occlusion(H, 9, 0.05)
        base = mix(C('#66676c'), C('#8d8e93'), ss_(-1.5, 1.5, f(11, 4, 60))) * (0.88 + 0.22 * rng.uniform(0, 1, 289)[ic])[..., None] * (1 + 0.04 * f(12, 90, 400, 0.5))[..., None]
        dust = ss_(0.3, 1.2, f(13, 5, 40) + 1.3 * ss_(0.75, 0.97, blur_wrap(Nn[..., 2], 3)) - 0.4 + 0.5 * ao); base = over(base, C('#8b8c91'), dust * 0.6)
        return np.clip(base * (0.13 + 0.74 * np.clip(lit, 0, 1.7) * (0.06 + 0.94 * sh))[..., None] * (1 - 0.35 * ao)[..., None], 0, 1)
    if b == 'alien':
        W = (9 * f(1, 5, 40), 9 * f(2, 5, 40)); a, ea, ia = facets(n, n, 7, 7, s + 3, 40, 22, W); c, ec, ic = facets(n, n, 18, 18, s + 4, 18, 8, W); d, ed, _ = facets(n, n, 46, 46, s + 5, 5, 2.0, W)
        H = a + c + d + 3 * f(6, 8, 50, 1.8) + 1.3 * f(7, 40, 320, 1.0) - 5 * (1 - ss_(0, 0.07, ea)); H = blur_wrap(H, 0.9)
        P = []
        for _ in range(20): q = wander(rng, *rng.uniform(0, n, 2), rng.uniform(0, TAU), rng.uniform(320, 760), rng.uniform(6, 11.5), 1.8, 0.085, bulge=0.12); P += [q] + branch(rng, q, 5, 200)
        R, ID, T = tubes(n, n, P); rt = ss_(0.5, 2.0, R); H = np.where(R > 0, np.maximum(H, blur_wrap(H, 9) + 0.95 * R), H); Q = []
        for _ in range(26): q = wander(rng, *rng.uniform(0, n, 2), rng.uniform(0, TAU), rng.uniform(90, 300), 1.7, 0.7, 0.16); Q += [q] + branch(rng, q, 3, 70)
        TH, _, _ = tubes(n, n, Q); th = ss_(0.2, 1.1, blur_wrap(TH, 0.6)); H = blur_wrap(H + 0.6 * TH, 0.8)
        lit, sh, l, Nn = shade(H, 0.42, 45, 34, 40); ao = np.clip(occlusion(H, 10, 0.05) + occlusion(H, 3, 0.10), 0, 1); fine = f(8, 70, 340, 0.8)
        base = mix(C('#393549'), C('#605b7a'), ss_(-1.5, 1.5, f(9, 5, 60))) * (0.88 + 0.24 * rng.uniform(0, 1, 324)[ic])[..., None]
        m = ss_(0.35, 1.2, f(10, 5, 60) + 1.1 * (ss_(0.75, 0.97, blur_wrap(Nn[..., 2], 2)) - 0.6)); base = over(base, mix(C('#48345f'), C('#735a8c'), ss_(-1.6, 1.8, fine)), m * 0.85)
        flesh = mix(C('#4a2c55'), C('#7d4d80'), np.clip(0.45 + 0.24 * f(11, 10, 90) + 0.16 * fine, 0, 1)); base = over(base, flesh, rt * (1 - 0.55 * m))
        col = base * (0.22 + 0.95 * l)[..., None] * (1 - 0.70 * ao)[..., None] + (gloss(Nn, 30) * rt * sh * 0.07)[..., None] * C('#ffd9f2')
        return over(col, C('#d98ad6'), th * 0.50)
    # the Hollow: dripstone, dome on dome where the water has dropped, dark and wet
    W = (10 * f(1, 5, 30), 10 * f(2, 5, 30)); H = 6 * f(3, 3, 16, 1.8)
    for g, h, k in ((7, 74, 4), (17, 34, 5), (40, 11, 6)):
        a1, a2, ia, _, _ = cells(n, n, g, g, s + k, 0.85, W); v = rng.uniform(0.35, 1.1, g * g)[ia]; d = np.clip(1 - a1 / 0.95, 0, 1); H = H + h * v * (0.72 * d ** 1.25 + 0.28 * np.floor(d * 7 + 0.35 * f(20 + k, 20, 90)) / 7)
    H = H + 1.0 * f(8, 50, 300, 1.0); H = blur_wrap(H, 1.0); lit, sh, l, Nn = shade(H, 0.42, 45, 34, 40); ao = np.clip(occlusion(H, 11, 0.05) + occlusion(H, 3, 0.10), 0, 1)
    base = mix(C('#17141d'), C('#2b2734'), ss_(-1.5, 1.5, f(9, 5, 60))); m = ss_(0.7, 1.5, f(10, 5, 60) + 0.15 * f(11, 60, 300, 0.8)); base = over(base, mix(C('#2c1f49'), C('#523a80'), ss_(-1.6, 1.8, f(11, 60, 300, 0.8))), m * 0.70)
    col = base * (0.20 + 0.92 * l)[..., None] * (1 - 0.74 * ao)[..., None]; return col + (gloss(Nn, 34) * sh * 0.11)[..., None] * C('#cdc8f0')   # (kept near black: down there the rock is what the light doesn't reach)


def V3(*c): return np.array(c, float)


# ------------------------------------------------------------------ the cliffs: 1536 px over 16 tiles, three strips (CLIFF_ROWS)

def columns(xs, ys, seed, w0, w1, lean):
    """Upright basalt columns across the strip (joined up): each pixel's column, how far across it, and its width in px."""
    rng = np.random.default_rng(seed); ws = rng.uniform(w0, w1, 200); k = int(np.searchsorted(np.cumsum(ws), 1536)); ws = ws[:k]; ws = ws * 1536 / ws.sum()
    top = np.concatenate([[0], np.cumsum(ws)]); u = (xs + lean) % 1536; c = np.clip(np.searchsorted(top, u, side='right') - 1, 0, k - 1); return c, (u - top[c]) / ws[c], ws[c], k


def face(b, h_px, seed, low):
    """One face, RGBA, h_px tall with its crest."""
    SS = 2; w, h = 1536 * SS, h_px * SS; rng = np.random.default_rng(seed); ys, xs = np.mgrid[0:h, 0:w] / float(SS); v = ys / h_px
    F = lambda k, lo, hi, beta=1.6, an=(1, 1): fbm(w, seed + k, lo, hi, beta=beta, aniso=an, ny=h)
    wide = lambda k, lo, hi, beta=1.2: F(k, lo, hi, beta)[0]                             # (one number for each px along it)
    clinch = 1.0; hot = None; wetk = 0.0; step = 1.4 + 1.5 * wide(1, 30, 200)
    if b == 'volcanic':
        c, fr, cw, K = columns(xs, ys, seed + 2, 11 if not low else 9, 29 if not low else 21, 2.2 * F(3, 3, 9, 2.0) + 0.45 * F(4, 40, 200, 1.3) + 0.045 * (ys - h_px / 2) * wide(5, 3, 9, 1.8)[None])
        p1, p2 = rng.uniform(0.16, 0.38, K)[c], rng.uniform(0.60, 0.84, K)[c]; prof = np.where(fr < p1, fr / p1, np.where(fr < p2, 1 + 0.16 * (fr - p1) / (p2 - p1), (1 - fr) / (1 - p2) * 1.16))
        slow = np.interp(np.arange(K) / K, np.arange(65) / 64, np.tile(rng.normal(0, 1, 64), 2)[:65]); slow = ndimage.gaussian_filter1d(slow, 2.2, mode='wrap'); slow = slow / slow.std()
        H = 0.36 * cw * prof + (6.0 * slow + rng.normal(0, 3.0, K))[c]
        sp = rng.uniform(13, 44, K)[c]; yj = (ys + rng.uniform(0, 60, K)[c] + 1.6 * fr) / sp; H = H + 1.5 * (np.sin(np.floor(yj) * 12.9898 + c * 78.233) ) - 2.0 * (1 - ss_(0.0, 1.6 / sp, yj - np.floor(yj)))
        brk = np.where(rng.uniform(0, 1, K) < (0.36 if not low else 0.22), rng.uniform(0.10, 0.62, K) * h_px, -9)[c]; H = H - 9.0 * (ys < brk) * (rng.uniform(0.5, 1.2, K)[c])   # columns snapped off, leaving ledges
        H = H - 3.2 * (1 - ss_(0.0, 1.3, np.minimum(fr, 1 - fr) * cw)) + 0.55 * F(6, 60, 500, 0.9); step = rng.uniform(0, 1, K)[c[RIM * SS]] ** 1.5 * 8.5 + 0.8 + 0.5 * wide(7, 60, 300)
        base = mix(C('#4d4846'), C('#746d68'), np.clip(rng.uniform(0, 1, K)[c] * 0.7 + 0.15 * F(8, 6, 90) + 0.15, 0, 1)); base = over(base, C('#6b4334'), ss_(0.9, 2.0, F(9, 6, 70, 1.5, (1, 0.35))) * 0.45)
        base = over(base, C('#262121'), ss_(0.7, 1.9, F(10, 12, 120, 1.3, (1, 0.12))) * 0.40); ledge, la = C('#938a82'), 0.60
        gap = 1 - ss_(0.2, 2.0, np.minimum(fr, 1 - fr) * cw); hc = np.zeros(K); hc[rng.permutation(K)[:max(3, K // 17)]] = 1.0; hc = np.maximum(hc, 0.6 * np.roll(hc, 1) * (rng.uniform(0, 1, K) < 0.4))
        hot = gap * hc[c] * (fr < 0.5) * ss_(0.30, 0.55, v + 0.10 * F(11, 20, 90)) * ss_(1.0, 0.80, v) * ss_(-0.8, 0.5, F(12, 30, 160, 1.0, (1, 0.5)))
    elif b == 'lunar':
        W = (6 * F(2, 8, 50), 6 * F(3, 8, 50)); q = 1 if not low else 1.6; r_ = lambda g: max(2, int(round(g * h / w * 1.15)))
        a, ea, ia = facets(w, h, int(24 * q), r_(24 * q), seed + 4, 26 / q, 15 / q, W); d, ed, idd = facets(w, h, int(58 * q), r_(58 * q), seed + 5, 11 / q, 5 / q, (2 * F(6, 20, 160, 1.2), 2 * F(7, 20, 160, 1.2))); e, _, _ = facets(w, h, 170, r_(170), seed + 6, 2.6, 1.3)
        H = a + d + e + 7 * F(8, 3, 14, 1.8) * (0.4 if low else 1) - 5 * (1 - ss_(0, 0.045, ea)) - 1.8 * (1 - ss_(0, 0.05, ed)) + 0.35 * F(9, 80, 600, 0.8)
        base = mix(C('#717277'), C('#a0a1a6'), ss_(-1.5, 1.5, F(10, 6, 80))) * (0.84 + 0.28 * rng.uniform(0, 1, idd.max() + 1)[idd])[..., None]; ledge, la = C('#a9aaaf'), 0.75; clinch = 1.25
        step = 1.0 + 2.6 * np.clip(rng.uniform(0, 1, ia.max() + 1)[ia[RIM * SS]] * 2 - 0.7, 0, 2) + 0.9 * wide(11, 30, 240)
    elif b == 'swamp':
        lay = ys + 5 * F(2, 4, 30, 1.8); H = 2.6 * np.sin(lay * 0.19 + 1.2 * F(3, 3, 20)) + 6.5 * F(4, 5, 40, 1.8) * (0.5 if low else 1) + 2.4 * F(5, 24, 160, 1.5) + 0.6 * F(6, 90, 600, 0.9)
        P = []; n = 92 if not low else 84; deep = h_px * SS                                          # roots, down out of the turf, over and into each other
        for i in range(n):
            x = (i + rng.uniform(-0.4, 0.4)) * w / n; r0 = rng.choice([1.3, 1.9, 2.8, 4.0], p=[0.3, 0.34, 0.24, 0.12]) * SS * (0.78 if low else 1); L = deep * rng.uniform(0.5, 1.6)
            q = wander(rng, x, (RIM + rng.uniform(-2, 7)) * SS, np.pi / 2 + rng.normal(0, 0.55), L, r0, r0 * 0.28, 0.20, np.pi / 2, 0.05, step=1.6); P += [q] + branch(rng, q, 3, L * 0.5, 0.15, 1.2, np.pi / 2, 0.05)
        R, ID, T = tubes(w, h, P, (True, False)); rt = R > 0.4; fade = 1 - 0.55 * T; H = np.where(rt, ndimage.gaussian_filter(H, 5 * SS, mode=('nearest', 'wrap')) + 1.0 * R / SS * fade + 2.2, H)
        base = mix(C('#2b2318'), C('#4b3c28'), ss_(-1.5, 1.5, F(7, 6, 90) + 0.5 * np.sin(lay * 0.19))); base = over(base, C('#565a4a'), ss_(1.0, 1.8, F(8, 8, 60)) * 0.5)
        rv = rng.uniform(0, 1, len(P) + 1)[ID]; base = np.where(rt[..., None], mix(C('#5a4831'), C('#8d7755'), np.clip(0.5 * rv + 0.3 + 0.12 * F(9, 90, 600, 0.7), 0, 1)) * (0.72 + 0.4 * rv)[..., None], base)
        ledge, la = C('#4d5f2b'), 0.55; wetk = 0.16; step = 1.5 + 1.3 * wide(10, 20, 140)
    elif b == 'alien':
        W = (7 * F(2, 8, 50), 7 * F(3, 8, 50)); q = 1.25 if low else 1; r_ = lambda g: max(2, int(round(g * h / w * 0.8)))
        a, ea, ia = facets(w, h, int(26 * q), r_(26 * q), seed + 4, 15 / q, 9 / q, W); d, ed, idd = facets(w, h, int(64 * q), r_(64 * q), seed + 5, 6, 2.6, W)
        H = a + d + 4 * F(6, 6, 40, 1.8, (1, 0.35)) + 1.7 * F(7, 30, 260, 1.1, (1, 0.6)) - 4 * (1 - ss_(0, 0.06, ea)); H = ndimage.gaussian_filter(H, 1.0 * SS, mode=('nearest', 'wrap')); P = []; n = 44 if not low else 46
        for i in range(n):                                                                              # swollen roots, down over the edge
            x = (i + rng.uniform(-0.45, 0.45)) * w / n; r0 = rng.choice([1.8, 2.9, 4.4, 6.2], p=[0.28, 0.32, 0.26, 0.14]) * SS * (0.7 if low else 1); L = h * rng.uniform(0.6, 1.5)
            q = wander(rng, x, (RIM + rng.uniform(-3, 5)) * SS, np.pi / 2 + rng.normal(0, 0.6), L, r0, r0 * 0.30, 0.16, np.pi / 2, 0.05, step=1.8, bulge=0.13); P += [q] + branch(rng, q, 3, L * 0.5, 0.15, 1.2, np.pi / 2, 0.05)
        R, ID, T = tubes(w, h, P, (True, False)); rt = ss_(0.3, 1.6, R); H = np.where(R > 0.3, np.maximum(H, ndimage.gaussian_filter(H, 6 * SS, mode=('nearest', 'wrap')) + 1.05 * R / SS + 2.4), H)
        Q = [wander(rng, rng.uniform(0, w), rng.uniform(0.05, 0.6) * h, np.pi / 2 + rng.normal(0, 0.9), h * rng.uniform(0.25, 0.7), 1.0 * SS, 0.4 * SS, 0.18, np.pi / 2, 0.03, step=1.2) for _ in range(46)]
        TH, _, _ = tubes(w, h, Q, (True, False)); hot = ss_(0.3, 1.6, TH) * ss_(-1.0, 0.6, F(8, 20, 120)); H = H + 0.25 * TH / SS
        base = mix(C('#4b4763'), C('#7a75a0'), ss_(-1.5, 1.5, F(9, 6, 80))) * (0.86 + 0.24 * rng.uniform(0, 1, idd.max() + 1)[idd])[..., None]; rv = rng.uniform(0, 1, len(P) + 1)[ID]
        base = over(base, mix(C('#573462'), C('#8c5a90'), np.clip(0.55 * rv + 0.25 + 0.18 * F(10, 40, 300), 0, 1)), rt); ledge, la = C('#7a5a9c'), 0.6; step = 1.5 + 1.5 * wide(11, 20, 160)
    else:
        # flowstone: folded curtains that hang in tiers, each ending in a fringe of drip points over a dark gap
        x_ = 7 * F(2, 4, 24, 1.8, (1, 0.12)) + 1.4 * F(3, 20, 120, 1.4, (1, 0.12)); folds = 1.5 * np.sqrt(np.abs(F(4, 12, 46, 1.3, (1, 0.10)))) + 0.42 * np.sqrt(np.abs(F(5, 50, 150, 1.0, (1, 0.10))))
        H = 6.0 * F(6, 3, 16, 1.8, (1, 0.25)) + 5.5 * folds + 0.55 * F(7, 40, 500, 1.1, (1, 0.45)); tiers = (0.40, 0.78) if not low else (0.62,)
        for q, t in enumerate(tiers):
            spk = (np.clip(wide(20 + q, 60, 190, 0.4) - 0.2, 0, 2.2) ** 0.8 * 13 * np.clip(0.75 + 0.5 * wide(30 + q, 5, 30), 0.1, 1.8))[None] * (1 if not low else 0.55)
            end = h_px * (t + 0.022 * wide(24 + q, 4, 18, 1.7) + 0.05 * np.sign(wide(26 + q, 14, 60, 1.0)) * np.abs(wide(27 + q, 14, 60, 1.0)) ** 0.5)[None] + spk; H = H - (9.0 if not low else 5.5) * ss_(-1.0, 1.0, ys - end) * ss_(-0.9, 0.5, wide(34 + q, 6, 26, 1.4))[None] * np.exp(-np.clip(ys - end, 0, None) / (17 if not low else 9)) + 1.5 * np.exp(-((ys - end + 5) / 6.0) ** 2)
        base = mix(C('#5a5369'), C('#8d849c'), ss_(-1.5, 1.6, F(8, 8, 120, 1.4, (1, 0.12)))); base = over(base, C('#3a3446'), ss_(0.6, 1.8, F(9, 10, 100, 1.4, (1, 0.10))) * 0.5)
        m = ss_(0.85, 1.7, F(10, 5, 50, 1.6, (1, 0.5)) + 0.10 * F(11, 90, 600, 0.8) + 0.8 * (0.25 - v)); base = over(base, mix(C('#553a84'), C('#9270d0'), ss_(-1.3, 1.5, F(12, 80, 500, 0.8))), m * 0.85)
        ledge, la = C('#8a80a4'), 0.35; wetk = 0.42; step = 1.6 + 1.4 * wide(13, 16, 90)
    # the light on it: from the upper left, as in land_look.face
    H = ndimage.gaussian_filter(H, 0.75 * SS, mode=('nearest', 'wrap')) * SS; gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * 0.5; gy = np.gradient(H, axis=0)
    Nn = np.stack([-gx, -gy, np.ones_like(H) * 1.15], -1); Nn /= np.linalg.norm(Nn, axis=-1, keepdims=True); L = np.array([-0.52, -0.62, 0.59]); lit = np.clip((Nn * L).sum(-1), 0, 1)
    bl = lambda r: ndimage.gaussian_filter(H, r * SS, mode=('nearest', 'wrap')); ao = np.clip((bl(3) - H) * 0.12 / SS, 0, 1) + np.clip((bl(10) - H) * 0.05 / SS, 0, 1); occ = np.zeros_like(H)
    for k in range(1, 15 if clinch == 1 else 24): z = np.roll(H, k * SS // 2, 1); z = np.concatenate([np.repeat(z[:1], k * SS // 2 + 1, 0), z])[:h]; occ = np.maximum(occ, z - H - k * SS * 0.62 / clinch)
    sh = 1 - ss_(0, 3 * SS / clinch, occ); base = base * (1 + 0.06 * F(40, 90, 700, 0.6))[..., None]; lo = 0.30 if b != 'lunar' else 0.13; bk = 0.36 if b != 'lunar' else 0.10
    if hot is not None and b == 'alien': base = over(base, C('#cf86d4'), hot * 0.75)
    col = base * (lo + 1.08 * lit * (bk + (1 - bk) * sh))[..., None] * (1 - 0.66 * np.clip(ao, 0, 1))[..., None]; up = ss_(0.30, 0.72, -Nn[..., 1])
    col = over(col, ledge * (0.56 + 0.52 * lit * sh)[..., None], up * la * ss_(-0.9, 0.8, F(41, 10, 80)))
    if wetk: V_ = np.array([0, 0, 1.0]); Hh = (L + V_) / np.linalg.norm(L + V_); col = col + (np.clip((Nn * Hh).sum(-1), 0, 1) ** 22 * sh * wetk)[..., None] * C('#cfd0e2')
    rim = RIM - step; dy = ys - rim[None]; al = ss_(-0.7, 0.7, dy)                                   # the crest
    cap = 1 - ss_(1.2, 4.5 + 1.6 * np.clip(wide(42, 20, 200), -1.4, 3)[None], dy); fine = F(43, 60, 400, 0.8)
    if b in ('swamp', 'alien'):                                                                        # moss hanging over it
        drop = (6.0 + 5.5 * np.clip(0.75 * wide(44, 14, 60, 1.0) + 0.45 * wide(46, 60, 260, 1.0), -0.7, 2.4)[None]) * (1.15 if b == 'swamp' else 0.95); g = 1 - ss_(drop - 1.0, drop + 1.6, dy)
        a_, b_ = ('#3b4524', '#6f7c42') if b == 'swamp' else ('#523f74', '#8a6fac'); gc = mix(C(a_), C(b_), ss_(-1.5, 1.7, F(45, 40, 420, 0.9, (1, 0.6))))
        col = over(col, gc * (1.05 - 0.05 * np.clip(dy, 0, 12))[..., None], g * 0.95); col = over(col, C('#0d0f0a'), ss_(drop - 0.4, drop + 1.2, dy) * (1 - ss_(drop + 1.2, drop + 6, dy)) * 0.5)
    else:
        a_, b_, k = {'volcanic': ('#7b736d', '#a39a92', 0.55), 'lunar': ('#a8a9ae', '#cfd0d5', 0.80), 'hollow': ('#8d82a8', '#b9a9d8', 0.72)}[b]; col = over(col, mix(C(a_), C(b_), ss_(-1, 1, fine)), cap * k)
    if not low: col = col * (1 - 0.40 * ss_(0.55, 1.0, (ys - RIM) / (h_px - RIM)))[..., None]
    if hot is not None and b == 'volcanic':
        g = np.clip(ndimage.gaussian_filter(hot, 3.2 * SS, mode=('nearest', 'wrap')) * 1.7, 0, 1); col = over(col, C('#7a2410'), g * 0.55); col = over(col, C('#ff8a34'), np.clip(hot * 1.25, 0, 1) * 0.92)
    return ds_rgba(np.concatenate([np.clip(col, 0, 1), al[..., None]], -1), SS)


# ------------------------------------------------------------------ loose things

def lump(R, seed, pal, kind='rock', cap=None, ca=0.0, ss=4, long=1.0, dark='#120d0c', gl=0.0):
    """A loose thing from above, R px in radius: a broken rock (the space under some tilted planes), a round one, or a spike
    of dripstone; RGBA float with its own shade thrown down and to the right. cap: what grows or lies on top of it."""
    rng = np.random.default_rng(seed); pad = int(R * (1.6 + 0.6 * long) + 5); S = 2 * pad * ss; ys, xs = (np.mgrid[0:S, 0:S] + 0.5) / ss - pad
    sq = rng.uniform(0.74, 1.0); an = rng.uniform(0, 3.14); X = np.cos(an) * xs + np.sin(an) * ys; Y = (-np.sin(an) * xs + np.cos(an) * ys) / sq
    nn = ndimage.gaussian_filter(rng.normal(size=(S, S)), ss * 0.9); nn /= nn.std(); n2 = ndimage.gaussian_filter(rng.normal(size=(S, S)), ss * 2.6); n2 /= n2.std()
    if kind == 'rock':
        z = np.full((S, S), 1e9); n = rng.integers(6, 10)
        for i in range(n):
            a = i / n * TAU + rng.uniform(-0.3, 0.3); el = rng.uniform(0.35, 1.15); z = np.minimum(z, (R * rng.uniform(0.80, 1.0) - X * np.cos(a) - Y * np.sin(a)) * np.tan(el))
        for i in range(3): a = rng.uniform(0, TAU); z = np.minimum(z, R * rng.uniform(0.55, 0.85) - (X * np.cos(a) + Y * np.sin(a)) * rng.uniform(0.02, 0.35))
        zz = z + 0.10 * R ** 0.5 * nn + 0.22 * R ** 0.5 * n2
    else:
        d = np.hypot(X, Y) / R * (1 + 0.05 * n2); zz = np.where(d < 1, R * 0.85 * np.sqrt(np.clip(1 - d * d, 0, 1)), -R * (d - 1)) if kind == 'round' else np.where(d < 1, R * 2.7 * (0.45 * np.clip(1 - d, 0, 1) ** 0.8 + 0.55 * np.clip((1 - d) * 1.25 - 0.3, 0, 1) ** 0.9) + 0.35 * np.sin(d * 22), -R * (d - 1))
        zz = zz + 0.05 * R ** 0.5 * nn + 0.07 * R ** 0.5 * n2
    m = np.clip(zz * 1.2 + 0.5, 0, 1); zs = ndimage.gaussian_filter(np.maximum(zz, 0), ss * 0.55); gy, gx = np.gradient(zs, 1 / ss)
    Nn = np.stack([-gx, -gy, np.ones_like(zs)], -1); Nn /= np.linalg.norm(Nn, axis=-1, keepdims=True); lit = np.clip((Nn * light_dir(225, 45)).sum(-1), 0, 1)
    c = mix(C(pal[0]), C(pal[1]), np.clip(0.5 + 0.22 * n2 + rng.uniform(-0.3, 0.3), 0, 1)) * (0.92 + 0.10 * nn)[..., None]; amb = 0.30 if long <= 1.2 else 0.12
    if cap is not None: c = over(c, C(cap), ss_(0.0, 0.9, 0.6 * n2 + 2.2 * (Nn[..., 2] - 0.70)) * ca)
    col = c * (amb + 0.98 * lit)[..., None] * (0.72 + 0.28 * ss_(0, R * 0.45, zs))[..., None]
    if gl: col = col + (np.clip((Nn * np.array([-0.36, -0.36, 0.86])).sum(-1), 0, 1) ** 26 * gl)[..., None]
    sa = np.zeros((S, S)); ms = zz > 0; hi = max(zs.max(), 1)
    for q in np.linspace(0.05, 0.95, 9): o = int(q * hi * ss * 0.95 * long); sa = np.maximum(sa, np.roll(np.roll(ms & (zz > q * hi), o, 1), int(o * 0.62), 0) * (1 - 0.35 * q / max(long, 1)))
    sa = ndimage.gaussian_filter(np.maximum(sa, 0.8 * np.roll(np.roll(ms, ss, 0), ss, 1)), ss * (0.8 if long <= 1.2 else 0.45)) * (0.52 if long <= 1.2 else 0.72)
    out = np.zeros((S, S, 4)); out[..., :3] = C(dark) * (1 - m[..., None]) + col * m[..., None]; out[..., 3] = sa * (1 - m) + m; return ds_rgba(np.clip(out, 0, 1), ss)


PAL = {'swamp': [('#45473c', '#72746a'), ('#3a3b32', '#5f6054'), ('#544c3a', '#7d7258'), ('#33342c', '#55574a')],
       'volcanic': [('#393433', '#69615c'), ('#2d2928', '#544d4a'), ('#54382f', '#7d5546'), ('#4a4441', '#7f766f')],
       'lunar': [('#85868b', '#b4b5ba'), ('#74757a', '#a1a2a7'), ('#93949a', '#c3c4c9'), ('#67686d', '#94959a')],
       'alien': [('#4c4866', '#7b76a2'), ('#403c57', '#696490'), ('#5a4d74', '#8b7bab'), ('#3b3650', '#5f587f')],
       'hollow': [('#5b546a', '#8f869f'), ('#4c465a', '#7b728b'), ('#6a6278', '#a096ae'), ('#443e50', '#6e667c')]}
CAP = {'swamp': '#5b6f31', 'volcanic': '#8d857d', 'lunar': '#a6a7ac', 'alien': '#7b5a9e', 'hollow': '#7c5cb6'}


def rock(b, R, seed, i=0, cap=0.0, kind=None):
    kind = kind or ('round' if b == 'swamp' and seed % 3 else 'rock')
    return lump(R, seed, PAL[b][i % 4], kind, CAP[b], cap, long=1.75 if b == 'lunar' else 1.0, gl=0.10 if b == 'hollow' else 0.0, dark='#07070a' if b == 'lunar' else '#120d0c')


def foot(b):
    """The rubble along a cliff's foot: fallen pieces, thick in heaps and thin between; its line is a third down."""
    w, h = 1536, CLIFF_ROWS['foot'][1]; s = SEED[b] + 400; img = np.zeros((h, w, 4)); rng = np.random.default_rng(s); heap = fbm(w, s + 1, 5, 40, beta=1.3, ny=64)[0]; ys, xs = np.mgrid[0:h, 0:w]
    a_, b_ = {'swamp': ('#2f2a1a', '#4d4a2c'), 'volcanic': ('#2f2a29', '#5a524d'), 'lunar': ('#6d6e73', '#96979c'), 'alien': ('#3b2e4e', '#66507f'), 'hollow': ('#453f52', '#6f677d')}[b]
    dust = ss_(1.0, 0.0, np.abs(ys - h * 0.36) / (h * (0.16 + 0.10 * np.clip(heap, -1, 2)))[None]) * (0.45 + 0.3 * ss_(-0.6, 1.2, fbm(w, s + 2, 60, 500, beta=0.6, ny=64)[:h]))
    img[..., :3] = mix(C(a_), C(b_), ss_(-1.2, 1.4, fbm(w, s + 3, 90, 700, beta=0.5, ny=64)[:h])); img[..., 3] = np.clip(dust, 0, 1) * 0.8; st = []
    many, big = {'swamp': (420, 0.85), 'volcanic': (760, 1.0), 'lunar': (620, 1.12), 'alien': (460, 0.95), 'hollow': (460, 0.9)}[b]
    for i in range(many):
        x = rng.uniform(0, w); k = heap[int(x) % w]
        if rng.uniform() > 0.30 + 0.42 * k: continue
        R = (1.5 + 5.6 * rng.uniform() ** 2.6 * (1 + 0.35 * max(0, k))) * big; st.append((h * 0.36 + rng.normal(0, 3.6 + 3.0 * max(0, k)) + (4.0 - R) * 0.5, x, R, i))
    for y, x, R, i in sorted(st):
        if not R + 1 < y < h - 1.5 * R - 2: continue
        if b in ('swamp', 'alien') and i % 6 == 0:                                                      # a root's end, fallen or grown out
            q = rng.uniform(0, 3.14); c = C('#77613f' if b == 'swamp' else '#935a92') * rng.uniform(0.8, 1.15); put(img, leaf_patch(14 + 2 * R, 3.0, q, c, c * 0.7, shadow=(1.2, 1.4), sh_op=0.45, curl=rng.uniform(-1, 1)), x, min(y, h - 14), True); continue
        put(img, rock(b, R, s + 500 + i, i, 0.75 if b in ('swamp', 'alien', 'hollow') and i % 3 == 0 else 0.4 if b == 'volcanic' and i % 2 else 0.0), x, y, True)
    return img


def cliff(b):
    s = SEED[b] + 300; img = np.zeros((360, 1536, 4))
    for k, g in (('tall', lambda h: face(b, h, s, False)), ('low', lambda h: face(b, h, s + 50, True)), ('foot', lambda h: foot(b))): y, h = CLIFF_ROWS[k]; img[y:y + h] = g(h)
    return img


# ------------------------------------------------------------------ loose things on the ground: 8 across, 4 down, 80 px each

def puddle(Z, seed, rx, ry, water, mud, gl):
    """A small pool: its water, darker mud round it, and the sky's light along one side of it."""
    ys, xs = (np.mgrid[0:Z, 0:Z] + 0.5) - Z / 2; no = fbm(128, seed, 3, 30, 1.6)[:Z, :Z]; d = np.hypot(xs / rx, ys / ry) + 0.10 * no
    w = ss_(1.0, 0.90, d); m = ss_(1.55, 0.95, d) * 0.55; c = np.zeros((Z, Z, 4)); g = w * ss_(0.25, 0.95, (xs * 0.6 + ys * 0.8) / ry * 0.8 + 0.25 * no) * gl
    c[..., :3] = over(np.ones((Z, Z, 3)) * C(mud), C(water), w) + g[..., None] * V3(0.75, 0.9, 1.1); c[..., 3] = np.maximum(m, w * 0.94); return c


def bits(b):
    Z = 80; img = np.zeros((4 * Z, 8 * Z, 4)); s = SEED[b] + 700; big = {'swamp': (11, 18), 'volcanic': (12, 20), 'lunar': (10, 16), 'alien': (11, 18), 'hollow': (11, 18)}[b]
    off = (-9, -6) if b == 'lunar' else (-3, -3); grown = b in ('swamp', 'alien', 'hollow')
    for i in range(8):
        for row in range(4):
            rng = np.random.default_rng(s + 40 * row + i); c = np.zeros((Z, Z, 4)); m = Z / 2; P = lambda p, x, y: put(c, p, m + x, m + y, False)
            if row == 0:                                                                                 # boulders
                P(rock(b, rng.uniform(*big), s + 200 + i, i, (0.9 if i % 2 else 0.35) if grown else 0.5 if b == 'volcanic' and i % 2 else 0.0), *off)
                for q in range(1 + i % 3): P(rock(b, rng.uniform(2.5, 6.5), s + 220 + 5 * i + q, i + q), rng.uniform(9, 17) + off[0], rng.uniform(4, 13) + off[1])
            elif row == 1:                                                                               # a few stones
                for y, x, q in sorted((rng.normal(0, 7), rng.normal(0, 10), q) for q in range(rng.integers(3, 7))): P(rock(b, rng.uniform(3.0, 8.0), s + 260 + 9 * i + q, i + q, 0.7 if grown and q % 2 else 0), x + off[0] * 0.5, y + off[1] * 0.5)
            elif row == 2:                                                                               # gravel, cinders
                for q in range(rng.integers(10, 19)): P(rock(b, rng.uniform(1.2, 3.3), s + 340 + 20 * i + q, 2 if b == 'volcanic' and i % 3 == 0 else i + q), np.clip(rng.normal(0, 12), -26, 26), np.clip(rng.normal(0, 9), -26, 26))
            elif b == 'swamp':
                if i >= 6: c[:] = puddle(Z, s + 600 + i, 22 - 5 * (i - 6), 14, '#20261f', '#332b1c', 0.16)
                if i in (4, 5):
                    for y, x, q in sorted((rng.normal(0, 7), rng.normal(0, 10), q) for q in range(7)): P(lump(rng.uniform(4, 9), s + 620 + 10 * i + q, ('#46532a', '#75864a'), 'round', '#7f8f4e', 0.5), x, y)
                cs = ['#8c8a4e', '#6d7338', '#a59a62', '#566130', '#b3a878']
                for q in range(rng.integers(16, 26) if i < 4 else 9 if i > 5 else 0):                                     # reeds, bent over
                    a = rng.uniform(0, TAU); L = rng.uniform(13, 27); k = L * 0.44; cc = C(cs[rng.integers(5)]) * rng.uniform(0.8, 1.05); rr = 2.0 if i < 6 else 17
                    P(leaf_patch(L, rng.uniform(1.5, 2.5), a, cc, cc * 0.65, shadow=(2.0, 2.4), sh_op=0.42, curl=rng.uniform(-1.6, 1.6)), np.cos(a) * k + rng.normal(0, rr) * 0.8, np.sin(a) * k * 0.7 + rng.normal(0, rr) * 0.5)
            elif b == 'volcanic':
                ys, xs = np.mgrid[0:Z, 0:Z] - Z / 2 + 0.5; no = fbm(128, s + 640 + i, 3, 40, 1.4)[:Z, :Z]; rim = np.hypot(xs, ys * 1.2) / 33 + 0.16 * no
                if i < 4:                                                                                  # a skin of cooled rock, cracked into plates
                    F1, F2, _, _, _ = cells(Z, Z, 6, 6, s + 660 + i, 0.95); cr = 1 - ss_(0.02, 0.11, F2 - F1); c[..., :3] = C('#1c1817'); c[..., 3] = ss_(1.0, 0.5, rim) * cr * 0.7
                elif i < 6:
                    for q in range(26): P(lump(rng.uniform(1.2, 3.6), s + 680 + 30 * i + q, ('#5b3529', '#8a5642') if q % 3 else PAL[b][1]), np.clip(rng.normal(0, 11), -25, 25), np.clip(rng.normal(0, 8), -25, 25))
                else:                                                                                      # a crust where gas comes out
                    g = ss_(1.0, 0.25, rim) * ss_(-0.7, 1.0, fbm(128, s + 690 + i, 20, 64, 0.8)[:Z, :Z]); c[..., :3] = mix(C('#8d7f52'), C('#c9bc86'), ss_(-1, 1.4, no)); c[..., 3] = g * 0.62
                    d = np.hypot(xs + 3, ys * 1.3) / 5; c[..., :3] = over(c[..., :3], C('#1a1512'), ss_(1.2, 0.6, d)); c[..., 3] = np.maximum(c[..., 3], ss_(1.2, 0.6, d) * 0.9)
            elif b == 'lunar':                                                                           # a small fresh hole, its rim and what it threw out
                n = 160; H = np.zeros((n, n)); R = rng.uniform(9, 15) * 2; crater(H, 80, 80, R, 1.0)
                for q in range(rng.integers(0, 4)): a = rng.uniform(0, TAU); crater(H, 80 + np.cos(a) * R * 1.5, 80 + np.sin(a) * R * 1.4, rng.uniform(3, 7), 0.9)
                H += 0.10 * fbm(n, s + 700 + i, 10, 60, 1.0); lit, sh, li, _ = shade(H, 0.62, sh_el=30); ys, xs = np.mgrid[0:n, 0:n] - 79.5; d = np.hypot(xs, ys) / R; an = np.arctan2(ys, xs)
                ray = ss_(2.5, 1.0, d) * (0.35 + 0.65 * ss_(0.1, 0.9, np.sin(an * 7 + i) * 0.5 + 0.5 * np.sin(an * 11 + 2.2 * i))) * ss_(0.9, 1.15, d) * 0.42
                t = (li - 1) * ss_(2.0, 1.5, d); up, dn = np.clip(t * 1.1, 0, 0.75) + ray * (t > -0.1), np.clip(-t * 1.25, 0, 0.9); al = np.clip(up + dn, 0, 1)
                q = np.zeros((n, n, 4)); q[..., :3] = np.where((up > dn)[..., None], C('#eeeef2'), C('#0a0a0e')); q[..., 3] = al; c[:] = ds_rgba(q, 2)
            elif b == 'alien':
                if i < 3:                                                                                  # rosettes
                    for q in range(3 - i % 2):
                        x0, y0, k0 = rng.normal(0, 13), rng.normal(0, 9), rng.uniform(9, 17); hue = C(['#7d5aa8', '#94609f', '#5f4f92'][(i + q) % 3])
                        for ring, nl in ((1.0, 11), (0.62, 8), (0.34, 5)):
                            for z in range(nl): a = z / nl * TAU + ring * 2 + rng.normal(0, 0.12); L = k0 * ring; cc = hue * (1.25 - 0.45 * ring) * rng.uniform(0.9, 1.1); P(leaf_patch(L, L * 0.36 + 1, a, cc, cc * 1.35, shadow=(1.2, 1.5), sh_op=0.4), x0 + np.cos(a) * L * 0.5, y0 + np.sin(a) * L * 0.46)
                elif i < 6:                                                                                # a runner, with its side shoots
                    w = Z * 3; q = wander(rng, 30, rng.uniform(80, 160), rng.uniform(-0.5, 0.5), 210, 8, 2.0, 0.10, 0.0, 0.05, step=1.4, bulge=0.16); H, ID, T = tubes(w, w, [q] + branch(rng, q, 5, 80), (False, False)); lit = lambert(normals_from_height(ndimage.gaussian_filter(H, 1.0) * 0.9), 225, 45) / 0.707
                    o = np.zeros((w, w, 4)); al = np.clip(H, 0, 1); sa = ndimage.gaussian_filter(np.roll(np.roll((H > 0) * 1.0, 6, 0), 6, 1), 2.4) * 0.5; col = mix(C('#58366a'), C('#935f98'), 0.5 + 0.2 * fbm(256, s + i, 6, 60)[:w, :w]) * np.clip(0.25 + 0.72 * lit, 0, 1.6)[..., None]
                    o[..., :3] = col * al[..., None]; o[..., 3] = al + sa * (1 - al); o[..., :3] /= np.maximum(o[..., 3:], 1e-6); c[:] = ds_rgba(np.clip(o, 0, 1), 3)
                else:                                                                                      # pods, a light in each
                    for y, x, q in sorted((rng.normal(0, 8), rng.normal(0, 11), q) for q in range(7)): R = rng.uniform(2.6, 6.5); P(lump(R, s + 760 + 10 * i + q, ('#6a4680', '#a076b4'), 'round', gl=0.18), x, y); P(lump(R * 0.35, s + 780 + q, ('#e3a6e6', '#ffd9ff'), 'round'), x - R * 0.2, y - R * 0.25)
            else:
                if i < 5:                                                                                  # stubs of dripstone
                    for y, x, q in sorted((rng.normal(0, 7), rng.normal(-3, 10), q) for q in range(2 + i % 4)): P(lump(rng.uniform(4.5, 11), s + 800 + 9 * i + q, ('#6f667f', '#ada2bd'), 'spike', '#8d72bd', 0.25 if q % 2 else 0.0, gl=0.20, long=1.15), x, y)
                elif i < 7:                                                                                # the Bloom, coming up
                    for q in range(24): a = rng.uniform(0, TAU); L = rng.uniform(6, 14); cc = C(['#7450b4', '#8f6bd0', '#5b3f94'][q % 3]); P(leaf_patch(L, 2.6, a, cc, cc * 1.3, shadow=(1.2, 1.4), sh_op=0.4, curl=rng.uniform(-1, 1)), np.cos(a) * L * 0.42 + rng.normal(0, 7), np.sin(a) * L * 0.36 + rng.normal(0, 5))
                    for q in range(6): P(lump(rng.uniform(1.2, 2.2), s + 860 + q, ('#c9a6ff', '#efe0ff'), 'round'), rng.normal(0, 11), rng.normal(0, 8))
                else: c[:] = puddle(Z, s + 880, 23, 15, '#171424', '#3a3447', 0.22)
            img[row * Z:row * Z + Z, i * Z:i * Z + Z] = c
    return img


# ------------------------------------------------------------------ ramps: 4 ways up across, 4 kinds down (land_look.ramp says which), 120 px each

RAMP = {  # the worn way (dark, light), what its ruts hold, its banks (dark, light), how deep the ruts, how high the banks
    'swamp': dict(way=('#7d6f50', '#a5946c'), rut='#463b27', bank=('#3a301e', '#5d5133'), deep=4.2, high=5.0, wet=0.20),
    'volcanic': dict(way=('#8f8378', '#bdb0a2'), rut='#6a5d54', bank=('#352f2d', '#5c524c'), deep=3.0, high=5.6, wet=0.0),
    'lunar': dict(way=('#a4a5aa', '#c8c9ce'), rut='#8f9095', bank=('#85868b', '#b6b7bc'), deep=3.0, high=5.2, wet=0.0),
    'alien': dict(way=('#937f9f', '#bcaac0'), rut='#725e80', bank=('#3d3057', '#664f86'), deep=3.2, high=5.0, wet=0.05),
    'hollow': dict(way=('#988da9', '#c6bbd3'), rut='#80758f', bank=('#4a4459', '#756c88'), deep=1.6, high=4.6, wet=0.30)}


def ramp(b):
    """The way up: a pale worn track down the middle of a cutting, spilling out wide at its foot and pinched at its head, with
    raised banks where it has no neighbour. What repeats, repeats every tile, so ramps side by side are one broad way."""
    T, Z, SS = 96, 120, 2; img = np.zeros((4 * Z, 4 * Z, 4)); D = RAMP[b]; s = SEED[b] + 900; n = T * SS; pad = (Z - T) // 2 * SS; w = Z * SS
    til = lambda a: np.tile(a, (3, 3))[n - pad:n - pad + w, n - pad:n - pad + w]; F = lambda k, lo, hi, be, **o: til(fbm(n, s + k, lo, hi, be, **o))
    no, fi, lo, st = F(1, 3, 20, 1.7), F(2, 14, 90, 0.9), F(3, 1, 5, 1.4), F(4, 3, 22, 1.3, aniso=(1, 0.22)); ys, xs = np.mgrid[0:w, 0:w] + 0.5; u, v = (xs - pad) / n, 1 - (ys - pad) / n   # (st: streaks along the way)
    for row in range(4):
        L, Rt = row & 1, row >> 1
        for k in range(4):
            sway = 0.016 * np.sin(v * TAU + 0.8) + 0.008 * np.sin(2 * v * TAU + 0.3); g = lambda c, q: np.exp(-(((u % 1) - c - sway) / q) ** 2); rut = g(0.33, 0.055) + g(0.67, 0.055); lip = g(0.44, 0.04) + g(0.56, 0.04) + g(0.22, 0.04) + g(0.78, 0.04)
            H = -D['deep'] * rut * (0.8 + 0.2 * no) + 0.8 * lip + 0.9 * no + 0.35 * st + 0.22 * fi
            if b == 'lunar': H = H + 0.55 * np.sin(v * TAU * 13) * ss_(0.35, 0.9, rut) * ss_(-0.9, 0.6, lo)        # (tread marks)
            if b in ('hollow', 'volcanic', 'alien'):                                                       # low worn steps, bowed downhill
                q = v * 4 + 0.35 * np.sin(u * np.pi) ** 2 + 0.22 * lo + 0.10 * no; f = q - np.floor(q); H = H + (2.6 if b == 'hollow' else 1.2) * (1 - ss_(0.0, 0.42, f) + ss_(0.42, 1.0, f)) * ss_(-1.3, 0.5, no + 0.6)
            e = 0.085 + 0.115 * ss_(-0.1, 0.9, v) + 0.026 * no + 0.022 * lo; dl, dr = u - e, 1 - e - u                         # (how far inside its own edge, each side)
            side = np.minimum(9 if L else dl, 9 if Rt else dr); top = 0.35 + 0.65 * ss_(-0.02, 0.45, v) * ss_(1.15, 0.85, v)
            H = np.where(side < 0.5, H * ss_(-0.01, 0.09, side) + D['high'] * SS * 0.5 * top * np.exp(-(np.clip(side + 0.045, -9, 9) / np.where(side > -0.045, 0.040, 0.060)) ** 2), H)
            R_ = lambda a: np.rot90(a, -k); Hr = ndimage.gaussian_filter(R_(H), 1.5) * 1.45; big = np.pad(Hr, 40, mode='edge'); lit, sh, li, Nn = shade(big, 0.55, sh_el=36, sh_n=30, dark=0.42 if b != 'lunar' else 0.20); cut = lambda a: a[40:-40, 40:-40]
            way = mix(C(D['way'][0]), C(D['way'][1]), np.clip(0.50 + 0.15 * no + 0.14 * lo + 0.05 * st + 0.05 * fi + 0.25 * (1 - ss_(0.0, 0.3, np.abs(u - 0.5))) * (1 - L) * (1 - Rt), 0, 1)); way = over(way, C(D['rut']), ss_(0.35, 0.95, rut) * 0.42)
            col = over(way, mix(C(D['bank'][0]), C(D['bank'][1]), ss_(-1.3, 1.4, fi + 0.5 * no)), ss_(0.055, -0.03, side) * 0.94)
            col = R_(col) * np.clip(cut(li), 0.10, 1.7)[..., None]
            if D['wet']: col = col + (cut(gloss(Nn, 34)) * R_(ss_(0.4, 1.0, rut)) * D['wet'] + (cut(gloss(Nn, 30)) * 0.10 if b == 'hollow' else 0))[..., None] * V3(0.85, 0.9, 1.05)
            # its ends run out in tongues along the way; its banks sink into the ground
            ed_ = 0.055 * no + 0.03 * lo + 0.045 * st + 0.028 * fi; a = ss_(-0.12, 0.42, v + ed_) * ss_(1.13, 0.80, v + ed_) * 0.94
            a = a * ss_(-0.165, -0.04, side + 0.016 * fi + 0.01 * no) * (1 - 0.35 * ss_(-0.02, -0.08, side))
            for o, un in ((not L, 0.5 - u), (not Rt, u - 0.5)):                                                  # (round corners where it stands open)
                if o: a = a * ss_(1.08, 0.74, np.hypot(np.maximum(0, un - 0.14) / 0.44, np.maximum(0, np.abs(v - 0.5) - 0.16) / 0.44) + 0.05 * no + 0.04 * lo)
            if L: a = a * (u >= 0)
            if Rt: a = a * (u < 1)
            c = np.zeros((w, w, 4)); c[..., :3] = np.clip(col, 0, 1); c[..., 3] = R_(a); cell = ds_rgba(c, SS); rng = np.random.default_rng(s + 5 * row + k)
            for at, open_ in ((0, not L), (1, not Rt)):                                                       # stones fallen from its open banks
                if not open_: continue
                for q in range(8):
                    vv = rng.uniform(0.02, 0.98); ed = 0.055 + 0.10 * vv + rng.normal(0, 0.030); uu = 1 - ed if at else ed; x, y = 12 + uu * T, 12 + (1 - vv) * T
                    for _ in range(k): x, y = Z - y, x
                    put(cell, rock(b, rng.choice([1.4, 1.9, 2.5, 3.3, 4.6]), s + 40 * k + q + at * 100, q, 0.7 if b in ('swamp', 'alien') and q % 3 == 0 else 0), x, y, False)
            img[row * Z:row * Z + Z, k * Z:k * Z + Z] = cell
    return img


JOBS = {'ground': ground, 'drift': drift, 'crag': crag, 'cliff': cliff, 'bits': bits, 'ramp': ramp}

if __name__ == '__main__':
    out = sys.argv[1]; a = sys.argv[2:]
    for b in ([k for k in a if k in BIOMES] or BIOMES):
        os.makedirs(f'{out}/{b}', exist_ok=True)
        for k in ([k for k in a if k in JOBS] or JOBS):
            im = np.clip(JOBS[k](b), 0, 1); q = (im * 255 + 0.5).astype(np.uint8)
            Image.fromarray(q, 'RGBA' if im.shape[2] == 4 else 'RGB').save(f'{out}/{b}/land-{k}.png')
            m = im[..., :3].reshape(-1, 3).mean(0) if im.shape[2] == 3 else (im[..., :3] * im[..., 3:]).reshape(-1, 3).sum(0) / im[..., 3].sum()
            print(b, k, im.shape, (m * 255).round(1), flush=True)

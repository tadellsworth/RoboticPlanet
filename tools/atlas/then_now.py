# Ithaca I, then and now (the Lore guide's Ithaca I page): the same face of the planet twice, art/lore/ithaca-then-now.webp. Left: as
# the survey found it, T-60: coral rock, dust and ice, with the Bloom in wide bands wherever the ringfall had left Crystal
# (LORE.md: Before the garden). Right: as it is now, the Contingency globe's own face. Only the living ground differs: the coasts,
# mountains, rivers, seas, caps and the Cinderlands' ash are the globe's in both.
# Drawn from what is in the repository (art/globe/ithaca-4096.webp, its clouds, data/territory.png), so it needs none of the
# planet's long steps. Fixed seeds: the same picture each time. No words in it: the page writes them over it.
# Usage: python3 tools/atlas/make.py thennow        (a minute or two)
import os, math, numpy as np
from scipy import ndimage as nd
from PIL import Image
import planet as P, shape as SH
from planet import Win, sstep
from paint import C, mix, grade
W, H, R = 1600, 840, 318                                  # the picture, and a globe's radius in it (px)
GAP, SS = 16, 2                                           # between the two plates; drawn at twice the size, then shrunk
FACE = (-106, 16)                                         # the longitude and latitude in the middle of both globes
ROLL, LIGHT = -.12, (-.36, -.40, .84)                     # how far the poles lean; Corvane, upper left (right, down, toward you)
OPEN, SLANT = .30, -.30                                   # the Ring: how open it lies, and its slant
AIR = np.array([.30, .55, 1.0], np.float32)
img = lambda f, m: np.asarray(Image.open(os.path.join(P.ROOT, f)).convert(m), np.float32) / 255

# ---------------------------------------------------------------------------------------------------- the ground, then
def belt(w): return w.LA - 28 * np.cos(np.radians(w.LO + 120))        # (degrees north of the ringfall belt: atlas.py)
def bloom(w, g, rust):
    """How thick the Bloom stood (0..1): a wide band along the belt and a thinner one either side, wandering and broken as roots run,
    fed by the valleys (g, how the ground stands to the light); only scraps of it in the Rust."""
    d = belt(w) + 15 * w.noise(1.7, 3, seed=901) + 7 * w.noise(5, 5, .6, seed=902)
    def band(at, wide, k): return k * np.exp(-(np.abs(d - at) / wide) ** 2.4)
    f = np.maximum.reduce([band(1, 13, 1.), band(30, 11, .92), band(-31, 9, .85)]) + .50 * w.noise(4.6, 6, .60, seed=915) + .34 * w.noise(15, 6, .62, seed=903) + .20 * w.noise(52, 4, .6, seed=904)
    return sstep(.40, .60, f - .10 * g - .40 * rust)
def then(S):
    """The planet's picture with everything that was sown taken off it: S is the globe's (rows north to south, 0..1)."""
    w = Win.globe(S.shape[1]); k = w.W // 2048; land = S[..., 3] > .94; S = S[..., :3]
    t = np.asarray(Image.open(os.path.join(P.HERE, 'data', 'territory.png'))); t = t.repeat(k, 0).repeat(k, 1); cap = (t == 14) | (t == 15); dry = land & ~cap
    # what the ground's relief does to the light, whatever grows on it: each spot against the mean round it, snow and rivers left out
    top, low = np.maximum(S.max(-1), .02), S.min(-1); al = np.abs(w.LA); lum = S @ np.array([.3, .59, .11], np.float32)
    snow = np.clip((low / top - .60) / (.92 - .60), 0, 1) * sstep(.20, .36, top); snow = np.where(al < 40, sstep(.55, 1, snow), snow); river = sstep(1.04, 1.35, S[..., 2] / np.maximum(S[..., 0], .02)) * sstep(.86, 1, S[..., 2] / np.maximum(S[..., 1], .02)) * sstep(.45, .3, top)
    k = (dry & (snow < .1) & (river < .1)).astype(np.float32); rel = np.clip(lum / np.maximum(w.blur(lum * k, 1.1) / np.maximum(w.blur(k, 1.1), 1e-3), .02), .30, 1.9)
    # which region each spot is in, blended over a couple of degrees
    reg = np.array([SH.REGIONS.index(r) for r in SH.REG] + [-1]); i = nd.distance_transform_edt(np.pad((t == 255) | cap, ((0, 0), (64, 64)), 'wrap'), return_distances=False, return_indices=True)[:, :, 64:-64]
    ii = i[1] - 64; r = reg[np.where(t == 255, 25, t)]; r = r[i[0], ii % w.W]; rw = {n: w.blur((r == q).astype(np.float32), 1.9) for q, n in enumerate(SH.REGIONS)}
    n0, n1, n2 = w.noise(5, 5, .55, seed=910), w.noise(17, 5, .58, seed=911), w.noise(60, 5, .6, seed=912); v = np.clip(.5 + .9 * n1 + .55 * n2, 0, 1); big = np.clip(.5 + 2 * n0 + .5 * n1, 0, 1)
    # bare ground: the Rust's own coral and ochre, each climate its own shade of it
    c = mix(C('#94503a'), C('#c88764'), .30 + .5 * v + .2 * big); c = mix(c, C('#5f3a30'), .75 * sstep(.50, .2, big) * sstep(.35, .7, v)); c = mix(c, C('#dba683'), .8 * sstep(.60, .84, big))
    c = mix(c, C('#e2cdb8'), .8 * sstep(.28, .38, w.noise(15, 4, seed=913)))                                                                                     # (pans of dust)
    for n, h, m in (('green', '#9c7060', .45), ('ember', '#8a4a38', .45), ('grass', '#cfae88', .62), ('black', '#6d4c42', .60), ('shoals', '#d8b195', .60)): c = mix(c, C(h) * (.72 + .56 * v)[..., None], m * rw[n])
    c = mix(c, C('#8f8078') * (.8 + .4 * v)[..., None], .75 * sstep(56, 68, al + 9 * n1))                                                              # (grey cold dust toward the ice)
    # the Bloom over it, as the Bloom is painted (paint.py)
    ve = w.noise(15, 6, .6, seed=640, mode=1, at=w.warp([(1.2, 10, 3)], 641)); b = mix(C('#43305c'), C('#7d5c98'), v); b = mix(b, C('#2b2246'), .6 * sstep(.5, .2, big)); b = mix(b, C('#a4508f'), .55 * sstep(.5, .85, ve)); b = mix(b, C('#a68fb4'), .35 * sstep(.68, .9, big))
    m = bloom(w, np.clip(rel - 1, -.5, .5), rw['rust']) * (1 - .7 * sstep(60, 70, al)); c = mix(c, b, .95 * m)
    c = mix(c, c.mean(-1, keepdims=True) * C('#fff8ec'), np.full(rel.shape, .22)) * .94 + .022; c = grade(c * (rel ** 1.25)[..., None] * 1.06)
    # kept as they are: the sea, the ice and the snow; the Cinderlands, Steamwells and the Bloom that still stands; the Rust, but for its bands and the green along its rivers
    o = mix(c, lum[..., None] * C('#f2f5fa') * 1.06, snow); o = mix(o, C('#17485a') * (.6 + 1.6 * lum)[..., None], .85 * river); keep = np.clip(rw['cinder'] + rw['steam'] + rw['bloom'], 0, 1); keep = np.maximum(keep, rw['rust'] * (1 - m) * (1 - sstep(.80, .92, S[..., 1] / np.maximum(S[..., 0], .02)) * sstep(.66, .54, top))); o = mix(o, S, sstep(.25, .75, keep))
    a = nd.gaussian_filter(dry.astype(np.float32), .8); return np.where(dry[..., None], o, S) * a[..., None] + S * (1 - a[..., None])

# ---------------------------------------------------------------------------------------------------- a globe and its Ring
BANDS = [(1.40, .035, .18), (1.47, .05, .32), (1.56, .035, .22), (1.635, .05, .55), (1.70, .04, .42), (1.81, .035, .75), (1.865, .02, .5), (1.93, .05, .26), (2.02, .03, .09)]   # (tools/ringsky/ringsky.py's)
def tau(q, az):
    t = sum(d * np.exp(-((q - r) / k) ** 2) for r, k, d in BANDS); g = np.random.default_rng(77); f = 0
    for k in range(14): a = 40 + g.random() * 260; f = f + np.sin(q * a + g.random() * 6.28) * (.5 / (1 + k * .4))
    t = t * (1 + .16 * f) * (1 + .08 * np.sin(az * 3 + q * 9)) * .7 * sstep(1.33, 1.40, q) * (1 - sstep(2.04, 2.12, q)); return np.maximum(np.where((q > 1.735) & (q < 1.765), t * .12, t), 0)
def dust(q):
    k = np.clip((q - 1.35) / .75, 0, 1)[..., None]; g = np.random.default_rng(78); s = 0
    for j in range(9): s = s + np.sin(q * (25 + g.random() * 120) + g.random() * 6.28) * .5 / (1 + j * .5)
    return (np.array([.60, .58, .60]) * (1 - k) + np.array([.96, .80, .66]) * k) * (.82 + .18 * np.tanh(s))[..., None]
def read(tex, lo, la):
    h, w = tex.shape[:2]; at = [(90 - la) / 180 * h - .5, ((lo + 180) % 360) / 360 * w - .5]; f = lambda a: nd.map_coordinates(a, at, order=1, mode='grid-wrap', output=np.float32)
    return f(tex) if tex.ndim == 2 else np.stack([f(tex[..., i]) for i in range(tex.shape[2])], -1)
def globe(tex, sea, cloud, sky):
    """One plate: the planet over the sky, the light, air and glint the Contingency globe's own, the Ring round it."""
    h, w = sky.shape[:2]; L = np.array(LIGHT) / np.linalg.norm(LIGHT); y, x = np.mgrid[0:h, 0:w].astype(np.float32); x = (x + .5 - w / 2) / (R * SS); y = (y + .5 - h * CY) / (R * SS); d = np.sqrt(x * x + y * y); z = np.sqrt(np.clip(1 - d * d, 0, 1)); disc = np.clip((1 - d) * R * SS + .5, 0, 1)[..., None]
    ca, sa = math.cos(ROLL), math.sin(ROLL); px, py = x * ca + y * sa, -(-x * sa + y * ca); a = math.radians(FACE[1]); Y = py * math.cos(a) + z * math.sin(a); Z = -py * math.sin(a) + z * math.cos(a)
    la = np.degrees(np.arcsin(np.clip(Y, -1, 1))); lo = np.degrees(np.arctan2(px, Z)) + FACE[0]; c = read(tex, lo, la); water = read(sea, lo, la); cl = read(cloud, lo + 162, la); cs = read(cloud, lo + 160.6, la); cl, cs = cl * (.45 + .45 * water), cs * (.45 + .45 * water)
    s = x * L[0] + y * L[1] + z * L[2]; day = sstep(-.18, .55, s)
    # the Ring's plane, and its shadow on the ground
    e = math.asin(OPEN); n = np.array([-math.cos(e) * math.sin(SLANT), math.cos(e) * math.cos(SLANT), -math.sin(e)]); ln = L @ n; f = -(x * n[0] + y * n[1] + z * n[2]) / ln; q = np.sqrt((x + f * L[0]) ** 2 + (y + f * L[1]) ** 2 + (z + f * L[2]) ** 2)
    shade = np.where(f > 0, 1 - .55 * (1 - np.exp(-tau(q, np.arctan2(y + f * L[1], x + f * L[0])) * 1.6)), 1)
    lit = (.045 + day * (.58 + .47 * np.maximum(s, 0)) * 1.06) * shade; warm = np.clip(1 - np.abs(s - .04) * 5, 0, 1) * (.6 + .4 * (1 - cl))
    c = c * ((1 - .28 * cs * (1 - cl) * day) * (1 - .2 * cl))[..., None]; c = c + (np.array([.97, .97, .98]) - c) * (cl * .9)[..., None]; c = c * np.stack([lit + .24 * warm * shade, lit + .08 * warm * shade, lit - .02 * warm], -1)
    hv = L + [0, 0, 1]; hv = hv / np.linalg.norm(hv); p = np.maximum(x * hv[0] + y * hv[1] + z * hv[2], 0) ** 12; c = c + ((p ** 5.8 * .30 + p * .09) * day * (1 - cl) * water * shade)[..., None] * np.array([1, .95, .85])
    fr = (1 - z) ** 2.4; c = c * (1 - .35 * fr)[..., None] + (.52 * fr * np.clip(s + .35, 0, 1))[..., None] * AIR
    # the Ring itself, and the planet's shadow across it
    tz = -(n[0] * x + n[1] * y) / n[2]; q = np.sqrt(x * x + y * y + tz * tz); T = tau(q, np.arctan2(y, x)); b = x * L[0] + y * L[1] + tz * L[2]; dark = nd.gaussian_filter(((b * b - q * q + 1 > 0) & (b < 0) & (q > 1)).astype(np.float32), 1.2 * SS)
    ra = 1 - np.exp(-T / abs(n[2])); rc = dust(q) * ((.26 + .98 * abs(ln) ** .5) * ra * (1 - .92 * dark))[..., None] + np.array([.10, .05, .04]) * ra[..., None] * .3; ra = ra[..., None]; front = (tz > 0)[..., None]
    o = np.where(front, sky, sky * (1 - ra) + rc); k = np.clip((x * L[0] + y * L[1]) / np.maximum(d, 1e-4) * .5 + .62, 0, 1); e = np.maximum(d - 1, 0); o = o + ((np.exp(-e / .014) * .55 + np.exp(-e / .06) * .20) * k)[..., None] * AIR
    o = o * (1 - disc) + c * disc; return np.where(front, o * (1 - ra * .92) + rc, o)
CY = .47                                                  # (the globes stand a little high: their dates are under them)
def space(h, w, seed=31):
    """The sky behind both: deep navy, the galaxy's band faint across it, stars."""
    g = np.random.default_rng(seed); y, x = np.mgrid[0:h, 0:w].astype(np.float32); u, v = x / w, y / h; o = np.stack([.030 + .012 * u, .046 - .012 * v, .100 - .035 * v], -1)
    def fog(s, k):
        a = 0; t = 0
        for q in range(5): n = s / 2 ** q; z = nd.zoom(np.random.default_rng(k + q).random((int(h / n) + 4, int(w / n) + 4)).astype(np.float32), n, order=3)[:h, :w]; a = a + z * .5 ** q; t += .5 ** q
        return a / t
    f = fog(460, seed) ; b = np.exp(-(((v - .5) * .9 + (u - .5) * -.62) / .24) ** 2); o = o + (b * sstep(.35, .8, f))[..., None] * np.array([.055, .040, .085]) + (sstep(.5, .85, fog(620, seed + 50)) * .5)[..., None] * np.array([.02, .05, .08])
    n = int(w * h / 1500); s = np.zeros((h, w), np.float32); np.add.at(s, (g.integers(0, h, n), g.integers(0, w, n)), g.random(n) ** 4 * .9 + .05); s = nd.gaussian_filter(s, .55 * SS) * 2.6 * SS * SS * .55; return np.clip(o + s[..., None] * np.array([.92, .95, 1.]), 0, 1)
def draw(out=None):
    S = img('art/globe/ithaca-4096.webp', 'RGBA'); sea = np.clip((1 - S[..., 3]) / .12, 0, 1); cloud = img('art/globe/ithaca-clouds.webp', 'L'); w = (W - GAP) // 2; T = then(S)
    if out: Image.fromarray((np.clip(T, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(out, 'then-map.png'))
    sky = space(H * SS, w * SS); im = np.zeros((H, W, 3), np.float32); im[:] = C('#0a1225')
    for x, tex in ((0, T), (W - w, S[..., :3])): p = np.clip(globe(tex, sea, cloud, sky), 0, 1); im[:, x:x + w] = p.reshape(H, SS, w, SS, 3).mean((1, 3))
    im = Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)); fn = os.path.join(out or os.path.join(P.ROOT, 'art', 'lore'), 'ithaca-then-now.webp'); im.save(fn, quality=81, method=6); print(fn, im.size, os.path.getsize(fn)); return im
if __name__ == '__main__':
    import sys; draw(sys.argv[1] if len(sys.argv) > 1 else None)

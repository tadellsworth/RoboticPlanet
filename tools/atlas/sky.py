# Ithaca I's weather (a cloud picture stirred by winds and storms) and the colonies' lights at night.
import numpy as np
from scipy import ndimage as nd
from PIL import Image, ImageDraw
import planet as P, shape as SH, land as BL
from planet import Win, sstep, f4
def clouds(W=2048, seed=9):
    w = Win.globe(W); s = Win.globe(512); rg = np.random.default_rng(seed)
    # the wind: jets by latitude, slow eddies, and storms turning (one way in the north, the other in the south)
    e = .012; la = np.radians(s.LA); psi = .35 * s.noise(2.6, 3, seed=900) + .16 * s.noise(6, 3, seed=901)
    storms = []
    for k in range(26):
        lo, a = rg.uniform(-180, 180), rg.choice([-1, 1]) * rg.uniform(32, 63); 
        if all(np.hypot((lo - q[0] + 180) % 360 - 180, a - q[1]) > 24 for q in storms): storms.append((lo, a, rg.uniform(5, 9), rg.uniform(.7, 1.2)))
    for k in range(5): storms.append((rg.uniform(-180, 180), rg.choice([-1, 1]) * rg.uniform(11, 20), 3.6, 1.3))
    for lo, a, r, st in storms:
        v = P.vec(lo, a); d = np.degrees(np.arccos(np.clip(s.X * v[0] + s.Y * v[1] + s.Z * v[2], -1, 1))); psi = psi - np.sign(a) * st * .10 * (r / 6) * np.exp(-(d / r) ** 1.3) * 2
    gy, gx = np.gradient(psi); dl = np.radians(s.dl); u = gy / dl; v = gx / dl / s.cl[:, None]; u = nd.gaussian_filter(u, 1, mode=('nearest', 'wrap')); v = nd.gaussian_filter(v, 1, mode=('nearest', 'wrap'))
    u = u + .5 * np.sin(np.abs(la) * 6 - 1.2) * np.cos(la)
    calm = .28 + .72 * sstep(16, 40, np.abs(s.LA)); u, v = u * calm, v * calm
    lo, a = w.LO.copy(), w.LA.copy()
    def smp(f, lo, a):
        o = np.empty_like(w.X); P.L.samp(o.size, f4(f), 512, 256, f4((lo + 180) / 360 * 512 - .5), f4((90 - a) / 180 * 256 - .5), o); return o
    for k in range(7):
        uu, vv = smp(u, lo, a), smp(v, lo, a); lo = lo - uu * .72 / np.maximum(np.cos(np.radians(a)), .15); a = np.clip(a - vv * .72, -89, 89)
    p = P.vec(lo, a); at = tuple(f4(p[..., i]) for i in range(3))
    b = w.noise(3.2, 6, .56, seed=910, at=at); t = w.noise(13, 7, .60, seed=915, at=at); puff = w.noise(70, 5, .6, seed=920); cel = w.noise(38, 4, .55, seed=925, mode=2)
    A_ = np.abs(w.LA); zone = -.05 + .20 * np.exp(-((A_ - 50) / 15) ** 2) + .20 * np.exp(-(w.LA - 3) ** 2 / 55) - .17 * np.exp(-((A_ - 25) / 9) ** 2)
    c = b + .55 * t + zone; m = sstep(.03, .42, c) * (.55 + .45 * sstep(-.3, .3, t + .5 * puff)); brk = sstep(-.35, .22, puff + .5 * w.noise(26, 4, .6, seed=927)); m = m * (.42 + .58 * brk); m = np.maximum(m, .85 * sstep(-.10, .22, c) * sstep(.12, .42, puff + .8 * w.noise(26, 4, .6, seed=927)) * sstep(34, 18, A_))
    wisp = sstep(.1, .5, w.noise(5, 7, .62, seed=930, at=at)) * .22
    for lo_, a_, r, st in storms:
        v_ = P.vec(lo_, a_); d = np.degrees(np.arccos(np.clip(w.X * v_[0] + w.Y * v_[1] + w.Z * v_[2], -1, 1))); m = np.maximum(m, .9 * np.exp(-(d / (r * .38)) ** 2) * sstep(-.35, .25, t + .4 * puff)); 
        if r < 4: m *= 1 - .9 * np.exp(-(d / .38) ** 2)
    # (thin threads melt into haze, and the winter storms' decks break into cells as the trade winds' do)
    far = sstep(24, 36, A_); so = w.blur(m, .42); m = m + (so - m) * .62 * far; m = m * (1 - far * .55 * sstep(.25, -.25, puff + .7 * w.noise(30, 5, .6, seed=935)))
    m = np.clip(m + w.blur(wisp, .3) * (1 - m), 0, 1); return m.astype(np.float32)
def lights(D, W=4096):
    """Where the colonies are lit: towns by rivers, coasts and in the territories' hearts, strung along the roads between them."""
    w = Win.globe(1024); tid, h = D['tid'], D['h']; f = D['tid'].shape[1] // 1024; tid = tid[::f, ::f]; h = h[::f, ::f]; land = (tid >= 0) & (tid != 14) & (tid != 15)
    from lines import lines
    pl = lines()['place']; few = dict(rust=.9, green=1.1, ember=.8, grass=1.15, black=.7, cinder=.5, steam=.9, shoals=.7, bloom=.22, polar=0)
    riv = BL.draw_rivers(w, D['R'], lambda q: np.clip(.1 * q ** .4, .1, .8)); wr = lambda a: np.concatenate([a[:, -64:], a, a[:, :64]], 1); inn = nd.distance_transform_edt(wr(land))[:, 64:-64] * w.dl
    p = land * (.06 + .55 * np.exp(-inn / 1.2) + .9 * np.clip(w.blur(riv, .4) * 3, 0, 1)) * sstep(.45, .12, h) * np.exp(1.8 * w.noise(7, 4, seed=950)) * w.cl[:, None]
    p *= np.array([few[r] for r in SH.REG] + [0])[tid]; heart = np.zeros_like(p)
    for k, (lo, la) in pl.items():
        v = P.vec(lo, la); d = np.degrees(np.arccos(np.clip(w.X * v[0] + w.Y * v[1] + w.Z * v[2], -1, 1))); heart = np.maximum(heart, np.exp(-(d / 5) ** 2) * few[SH.REG[k]])
    p *= .4 + 2.6 * heart; rg = np.random.default_rng(13); q = p.ravel() / p.sum(); idx = rg.choice(p.size, 1500, replace=False, p=q); lo = w.LO.ravel()[idx] + rg.uniform(-.17, .17, 1500); la = w.LA.ravel()[idx] + rg.uniform(-.17, .17, 1500); sz = rg.pareto(1.5, 1500) + .35; sz = np.minimum(sz, 9)
    I_ = Image.new('F', (W, W // 2)); d = ImageDraw.Draw(I_); k = W / 360; from scipy.spatial import cKDTree
    V = P.vec(lo, la); T = cKDTree(V); lt = np.zeros((W // 2, W), np.float32)
    for i in range(1500):
        for dd, j in zip(*T.query(V[i], 4)):
            if j <= i or dd > .09 or abs(lo[i] - lo[j]) > 30: continue
            ok = all(land[int((90 - (la[i] + (la[j] - la[i]) * t)) / 180 * 512), int((lo[i] + (lo[j] - lo[i]) * t + 180) / 360 * 1024) % 1024] for t in (.25, .5, .75))
            if ok: d.line([(lo[i] + 180) * k, (90 - la[i]) * k, (lo[j] + 180) * k, (90 - la[j]) * k], fill=float(.10 + .03 * min(sz[i], sz[j])), width=1)
    road = np.asarray(I_, np.float32) * np.clip(.6 + 1.5 * Win.globe(W).noise(120, 3, seed=955), 0, 1.6)
    for i in range(1500):
        m = int(4 + sz[i] * 9); a, r = rg.uniform(0, 6.28, m), np.abs(rg.normal(0, .035 + .05 * sz[i] ** .6, m)); x = ((lo[i] + r * np.cos(a) / max(.2, np.cos(np.radians(la[i]))) + 180) * k).astype(int) % W; y = np.clip(((90 - la[i] - r * np.sin(a)) * k).astype(int), 0, W // 2 - 1); np.add.at(lt, (y, x), rg.uniform(.25, 1.0, m))
    lt = np.minimum(lt, 2.2) + road; sm = nd.gaussian_filter(lt, .55, mode=('nearest', 'wrap')) * 1.5 + 1.6 * nd.gaussian_filter(lt, 2.6, mode=('nearest', 'wrap')) + 1.2 * nd.gaussian_filter(lt, 7, mode=('nearest', 'wrap'))
    t = np.clip(sm, 0, 1.6); return np.clip(np.stack([t * 1.0, t * .72, t * .40], -1) + np.clip(t - .8, 0, 1)[..., None] * .5, 0, 1)
def moon(n):
    """Argos: grey, cratered, lit from the upper left like the planet (n pixels across, clear round it)."""
    y, x = np.mgrid[0:n, 0:n]; u = f4((x + .5) / n * 2 - 1); v = f4(1 - (y + .5) / n * 2); rr = u * u + v * v; z = f4(np.sqrt(np.clip(1 - rr, 0, 1))); w = Win.globe(8); no = lambda f, o, s: w.noise(f, o, .58, seed=s, at=(u, v, z))
    h = .05 * no(3, 5, 990); m = .56 + .10 * no(5, 5, 991) - .13 * sstep(.02, .28, no(1.5, 3, 992)); rg = np.random.default_rng(3)
    for k in range(260):
        a, b = rg.uniform(-85, 85), rg.uniform(-85, 85); c = P.vec(a, b)[[1, 2, 0]]; r = 1.6 + 12 * rg.random() ** 7; d = np.degrees(np.arccos(np.clip(u * c[0] + v * c[1] + z * c[2], -1, 1))) / r
        h = h + (r / 260) * (np.where(d < 1, (d ** 2 - 1) * .8, 0) + .34 * np.exp(-((d - 1) / .2) ** 2)); m = m + .035 * np.exp(-(d / 1.7) ** 2) * (rg.random() < .3)
    gy, gx = np.gradient(h, 2 / n); s = np.clip((gx + gy) * .5 * z + 1, .4, 1.5); nl = u * -.44 + v * .48 + z * .76; c = np.clip(m * s * (.10 + .98 * sstep(-.12, .6, nl) * (.6 + .4 * np.maximum(nl, 0))) * 1.12, 0, 1) * 255
    return Image.fromarray(np.dstack([c * .99, c * .98, c * .96, np.clip((1 - np.sqrt(rr)) * n / 2 + .5, 0, 1) * 255]).astype(np.uint8), 'RGBA')

# Ithaca I painted as seen from orbit (the owner's pick, Dec 22 2026: natural satellite colours, the ground's own shapes doing the
# work, no line anywhere). paint(W) returns the whole planet's picture, 0..1, from what land.py built.
import numpy as np
from scipy import ndimage as nd
import planet as P, shape as SH, land as BL
from planet import Win, sstep, f4, L
def C(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255
def mix(a, b, t): return a + (b - a) * np.asarray(t, np.float32)[..., None]
def ramp(x, stops):
    xs = [s[0] for s in stops]; cs = np.array([C(s[1]) for s in stops]); return np.stack([np.interp(x, xs, cs[:, k]) for k in range(3)], -1).astype(np.float32)
def light(w, h, k, az=135, alt=42):
    """Hillshade 0..1 (flat ground at sin(alt)), lit from the upper left; h in heights, k how steep a height of 1 over a degree looks."""
    hp = np.pad(h, 1, 'edge')
    if w.wrap: hp[1:-1, 0] = h[:, -1]; hp[1:-1, -1] = h[:, 0]
    dx = (hp[1:-1, 2:] - hp[1:-1, :-2]) / 2 / (w.dl * w.cl[:, None]) * k; dy = (hp[:-2, 1:-1] - hp[2:, 1:-1]) / 2 / w.dl * k
    a, t = np.radians(az), np.radians(alt); lx, ly, lz = np.cos(a) * np.cos(t), np.sin(a) * np.cos(t), np.sin(t)
    return np.maximum((-dx * lx - dy * ly + lz) / np.sqrt(1 + dx * dx + dy * dy), 0), np.sqrt(dx * dx + dy * dy)
def skyv(w, h, k, R):
    o = np.empty_like(w.X); L.sky(w.W, w.H, f4(h * k / w.dl), int(w.wrap), R, w.cl, o); return o
def cast(w, h, k, R, tn=.55, soft=.6):
    o = np.empty_like(w.X); L.shadow(w.W, w.H, f4(h * k / w.dl), int(w.wrap), R, w.cl, -.707, .707, tn, soft, o); return o
class Land:
    """Everything a painting needs in a window: heights with the young craters, coasts, ice, depth, region weights, rivers."""
    def __init__(s, w, D, sh):
        s.w, s.D, s.sh = w, D, sh; g, ice, h = D['g'], D['ice'], D['h']
        gy, gx = np.gradient(g); s.aland = np.clip(.5 + g / (np.sqrt(gx * gx + gy * gy) + 1e-6), 0, 1)
        gy, gx = np.gradient(ice); s.aice = np.clip(.5 + ice / (np.sqrt(gx * gx + gy * gy) + 1e-6), 0, 1)
        s.land = g > 0; s.cap = ice > 0; s.dry = s.land & ~s.cap
        s.h, s.ba, s.rq = BL.young(w, sh, h, s.aland * ~s.cap)
        pad = min(w.W // 4, int(24 / w.dl)); wr = (lambda a: np.concatenate([a[:, -pad:], a, a[:, :pad]], 1)) if w.wrap else (lambda a: a); un = (lambda a: a[:, pad:-pad]) if w.wrap else (lambda a: a)
        s.off = un(nd.distance_transform_edt(wr(~(s.land | s.cap)))).astype(np.float32) * w.dl     # degrees out from the shore
        s.inn = un(nd.distance_transform_edt(wr(s.land | s.cap))).astype(np.float32) * w.dl         # degrees in from it
        # regions, blended: ragged on the plains, following the ground
        reg = np.array([SH.REGIONS.index(r) for r in SH.REG]); tid = np.where(D['tid'] >= 0, D['tid'], D['near']); s.tid = D['tid']
        s.reg = reg[tid]; s.W = None; s.coarse = w.dl > .05   # (how the snow lies: the globe's own way; a closer picture may lean on the folds more)
    def weights(s, wide=1.3, rag=1.0, sharp=.10):
        """How much each region's ground shows at each spot (10, H, W), the join wide degrees across and ragged by noise and height."""
        w = s.w; out = np.zeros((10,) + s.h.shape, np.float32); top = np.full(s.h.shape, -9., np.float32)
        base = s.reg.copy(); pol = SH.REGIONS.index('polar'); near = np.array([SH.REGIONS.index(r) for r in SH.REG])[s.D['near']]; base[base == pol] = near[base == pol]
        for k in np.unique(base):
            m = nd.gaussian_filter((base == k).astype(np.float32), wide / w.dl, mode=w.mode)
            m = m + rag * (.34 * w.noise(9, 6, .6, seed=300 + k) + .22 * w.noise(55, 4, .6, seed=320 + k)) * (m > .01) * (4 * m * (1 - m)) ** .5; m[m < .02] = 0; out[k] = m
        s1 = out.max(0); out = np.exp((out - s1) / sharp) * (out > 0); out /= out.sum(0); s.W = out; return out
    def rw(s, k): return s.W[SH.REGIONS.index(k)]
def depth(s, seed=400):
    """The sea floor, 0 at the shore to 1 in the deep: shelves of uneven width, then the slope, then hills and trenches."""
    w = s.w; n = w.noise(3.5, 4, seed=seed); wide = .7 + 1.9 * sstep(-.2, .45, n); d = s.off * (1 + .35 * w.noise(11, 4, seed=seed + 1))
    sh_ = np.zeros_like(d); shoal = w.take(s.sh.shoal); wide = wide + 2.4 * sstep(-3, 2, shoal)
    x = d / wide; return np.clip(.24 * np.minimum(x, 1) + .56 * sstep(1, 2.3, x) + .2 * sstep(2, 7, x), 0, 1)
def common(s):
    """Noise and ground every painting uses."""
    w = s.w; s.n0 = w.noise(5, 5, .55, seed=600); s.n1 = w.noise(17, 5, .58, seed=605); s.n2 = w.noise(60, 5, .6, seed=610); s.n3 = w.noise(190, 4, .6, seed=615) if w.dl < .1 else 0 * s.n0
    s.lowh = w.blur(s.h, .55); s.dip = np.clip((s.lowh - s.h) * 3, -1, 1)                      # (valley floors > 0, crests < 0)
    s.riv = BL.draw_rivers(w, s.D['R'], lambda f: np.clip(.022 * f ** .42, .012, .26)); s.wet = np.clip(w.blur(s.riv, .45) * 5, 0, 1); s.dp = depth(s)
    s.al = np.abs(w.LA)
def snowline(la): return np.interp(la, [0, 30, 45, 56, 64, 70, 76], [1.32, 1.08, .80, .54, .32, .13, -.1]).astype(np.float32)
def plumes(s):
    """Silt off the big rivers' mouths."""
    w = s.w; m = np.zeros_like(s.h)
    for R in s.D['R']:
        if R[-1, 2] < 14: continue
        i = int((((R[-1, 0] + 180) % 360) - 180 - w.lon0) / w.dl); j = int((w.lat0 - R[-1, 1]) / w.dl)
        if 0 <= i < w.W and 0 <= j < w.H: m[j, i] += R[-1, 2] ** .8
    a = w.blur(m, .9) * (1 / w.dl) ** 2; return np.clip(a * .035 * (1 + 1.2 * s.n1), 0, 1)
def icepaint(s, white='#eef3f7', blue='#b9d2e4', deep='#7fa9c6', k=1.):
    """The caps: domes and flow lines, crevasses at the edge, bare peaks poking through; and the pack ice off them."""
    w = s.w; ic = s.D['ice']; f = w.noise(10, 6, .56, seed=700, at=w.warp([(3, 6, 3)], 701)); r = w.noise(34, 5, .55, seed=705, mode=1)
    hh = .10 * f + .035 * r * np.exp(-np.maximum(ic, 0) / 3.5) + .10 * sstep(0, 5, ic); lt = light(w, hh, 1.5 * k)[0] / .669
    c = mix(C(white), C(blue), sstep(-.1, .5, f) * .55); c = mix(c, C(deep), .55 * sstep(.55, .95, r) * np.exp(-np.maximum(ic, 0) / 4))
    c = c * (.45 + .55 * lt)[..., None]
    pk = sstep(.60, .78, w.noise(7, 6, .55, seed=710, mode=1) + .25 * w.noise(3, 3, seed=711)) * sstep(1.5, 5, ic); c = mix(c, C('#5c5b5d') * (.35 + .75 * lt)[..., None], pk * .8 * sstep(9, 5, ic) * sstep(.62, 1.05, lt * .6 + .5 * r))
    cell = w.noise(52, 3, .5, seed=720, mode=2, at=w.warp([(.35, 40, 2)], 721)); cell2 = w.noise(19, 4, .55, seed=722)
    t = sstep(-9, -.3, ic + 5 * cell2); floe = sstep(.02, .09, cell - .52 * (1 - t) ** 1.2) * sstep(-9.5, -5, ic + 6 * cell2)
    return c, floe * (1 - s.aland) * (1 - s.aice)
def finish(s, sea, land, ice, floe, fc):
    out = mix(sea, fc, floe); out = mix(out, land, s.aland); return np.clip(mix(out, ice, s.aice), 0, 1)
def grade(c, sat=1.35, con=1.12):
    """The colours a step richer than a satellite's, so each region reads at a glance through the globe's air (the greens deep, the Rust warm)."""
    l = (c @ np.array([.3, .59, .11], np.float32))[..., None]; c = .30 * (np.maximum(l + (c - l) * sat, 0) / .30) ** con
    return np.clip(np.where(c > .72, .72 + .24 * (1 - np.exp(-(np.maximum(c, .72) - .72) / .24)), c), 0, 1)       # (snow and ice keep their folds)
def picture(s):
    """The painting: each region's ground, bare rock and snow by height, the light, rivers and lakes, the sea, the ice."""
    common(s); w = s.w; s.weights(4.2, 2.3, .15); h, n0, n1, n2, n3, dip, al = s.h, s.n0, s.n1, s.n2, s.n3, s.dip, s.al
    v = np.clip(.5 + .9 * n1 + .55 * n2 + .35 * n3, 0, 1); big = np.clip(.5 + 2.0 * n0 + .5 * n1, 0, 1); out = np.zeros(h.shape + (3,), np.float32)
    def put(k, c): nonlocal out; out += c * s.rw(k)[..., None]
    # the Rust: coral and ochre plains, dark lava rock and iron hills, pale sand seas with dunes, salt pans; green only along its rivers
    c = mix(C('#944a31'), C('#c97f58'), .25 + .65 * v * .6 + .3 * big); c = mix(c, C('#5f3528'), .75 * sstep(.52, .2, big) * sstep(.35, .7, v)); c = mix(c, C('#dc9d74'), .8 * sstep(.62, .82, big))
    dn = np.sin((w.X * .3 + w.Y * .8 + w.Z * .52) * 520 + 34 * w.noise(7, 4, seed=620)); c *= (1 + .07 * dn * sstep(.55, .75, big) * (h < .22))[..., None]
    c = mix(c, C('#e4cdb6'), .75 * sstep(.30, .38, w.noise(15, 4, seed=622)) * (h < .12)); c = mix(c, C('#7a7a4a'), .6 * s.wet * sstep(.5, 0, h)); put('rust', c)
    # Greenreach: deep conifer green, lighter glades and valley floors
    c = mix(C('#1f3a1e'), C('#47632f'), v); c = mix(c, C('#7d8852'), .75 * sstep(.55, .85, big) * (.4 + .6 * v)); c = mix(c, C('#2a4a3a'), .5 * sstep(.4, .1, big)); c = mix(c, C('#16301f'), .5 * np.clip(dip, 0, 1)); put('green', c)
    # Emberwood: rust-red and gold crowns over dark pine
    c = mix(C('#6b3a1d'), C('#b8722c'), v); c = mix(c, C('#8c331c'), .7 * sstep(.1, .4, w.noise(26, 5, .6, seed=625))); c = mix(c, C('#33401f'), .75 * sstep(.05, .35, w.noise(11, 5, .6, seed=626) + .3 * dip)); put('ember', c)
    # the Long Grass: straw and gold, greener by water
    c = mix(C('#94804f'), C('#c6ad72'), v); c = mix(c, C('#737c45'), .85 * sstep(.52, .15, big)); c = mix(c, C('#d2bd8a'), .5 * sstep(.65, .9, big)); c = mix(c, C('#5f7038'), .65 * s.wet); c = mix(c, C('#b27e50'), .35 * sstep(.2, .45, w.noise(9, 4, seed=628))); put('grass', c)
    # Blackwater: peat, moss and standing black water
    c = mix(C('#27351f'), C('#4f5c31'), v); wtr = sstep(.16, .26, w.noise(44, 5, .6, seed=630) + .2 * big - .1); c = mix(c, C('#15242a'), .85 * wtr * sstep(.3, .05, h)); c = mix(c, C('#5f7a35'), .4 * sstep(.6, .9, v) * (1 - wtr)); put('black', c)
    # Cinderlands: basalt, ash fields, iron stain, old flows
    fl = w.noise(12, 6, .58, seed=632, mode=1, at=w.warp([(1.5, 9, 3)], 633)); c = mix(C('#262322'), C('#5d5650'), v); c = mix(c, C('#8c8379'), .55 * sstep(.6, .85, big)); c = mix(c, C('#171516'), .75 * sstep(.45, .8, fl)); c = mix(c, C('#6b3a28'), .45 * sstep(.12, .45, w.noise(8, 5, seed=634))); put('cinder', c)
    # Steamwells: limestone and sulfur, terraced; turquoise pools
    c = mix(C('#a8946c'), C('#ddd0aa'), v); c = mix(c, C('#c79a3e'), .6 * sstep(.15, .4, w.noise(20, 5, .6, seed=636))); c = mix(c, C('#7f8a55'), .45 * sstep(.5, .15, big)); c *= (1 + .05 * np.sin(h * 90 + 3 * n1))[..., None]
    pool = sstep(.36, .42, w.noise(58, 4, .55, seed=637)) * (h < .35); c = mix(c, C('#2fa9a6'), .85 * pool); put('steam', c)
    # the Shoals: jungle keys with white sand
    c = mix(C('#2c5a2a'), C('#6f8f45'), v); c = mix(c, C('#ecdfbd'), .85 * sstep(1, .35, s.inn / (.05 + .42 * sstep(-.05, .35, w.noise(16, 4, seed=684)) + .05 * n2))); put('shoals', c)
    # the Bloom: violet moss, indigo hollows, magenta veins
    ve = w.noise(15, 6, .6, seed=640, mode=1, at=w.warp([(1.2, 10, 3)], 641)); c = mix(C('#43305c'), C('#7d5c98'), v); c = mix(c, C('#2b2246'), .6 * sstep(.5, .2, big)); c = mix(c, C('#a4508f'), .55 * sstep(.5, .85, ve)); c = mix(c, C('#a68fb4'), .35 * sstep(.68, .9, big)); put('bloom', c)
    # height: bare rock, then snow; the far north thins to tundra
    rock = np.zeros_like(out); 
    for k, r in dict(rust='#6a4030', cinder='#3b3634', bloom='#54486a', steam='#8d7a60').items(): rock += C(r) * s.rw(k)[..., None]
    rest = 1 - s.rw('rust') - s.rw('cinder') - s.rw('bloom') - s.rw('steam'); rock += C('#6e6455') * rest[..., None]
    out = mix(out, rock * (1 + .5 * n2)[..., None], .8 * sstep(.30, .62, h + .12 * n1 - .15 * np.clip(dip, 0, 1)))
    warm = 1 - s.rw('cinder') * .5; out = mix(out, C('#7d7560') * (1 + .3 * n2)[..., None], .55 * sstep(60, 71, al + 9 * n1) * warm)
    sl = snowline(al + 3 * n0); q_ = .4 if s.coarse else .62; hb = q_ * h + (1 - q_) * (s.lowh * 1.55); sn = sstep(-.10, .16, hb - sl + .20 * n1 + (.16 if s.coarse else .26) * n2 - .10 * np.clip(dip, 0, 1)) * .93; thin = .45 * sstep(63, 72, al + 10 * n0 + 5 * n2)
    out = mix(out, out.mean(-1, keepdims=True) * C('#fff8ec'), np.full(h.shape, .30)); out = out * .94 + .022; hz = sstep(1.12, .9, s.ba) * s.aland; out = mix(out, C('#211d22'), .55 * hz * sstep(.55, .9, s.ba) + .30 * hz)
    sh, slp = light(w, nd.gaussian_filter(h, .4), 1.25); ao = skyv(w, h, 1.0, 12); sd = cast(w, h, .30, 20)
    lit = (.30 + 1.02 * sh / .669 * .70) * (.62 + .43 * ao) * (.80 + .20 * sd)
    out = mix(out, C('#1c3b40'), .85 * s.riv * (1 - .5 * s.rw('rust'))); lake = sstep(.40, .44, w.noise(38, 4, .5, seed=645)) * sstep(44, 54, al) * (h < .22) * (s.inn > .3) * (s.rw('green') + s.rw('ember')); out = mix(out, C('#1b343f'), .9 * lake)
    out = out * lit[..., None] * 1.08; out = mix(out, (C('#dfe5ea') * (.42 + .62 * sh / .669 * .95)[..., None]) * (.7 + .33 * ao)[..., None], np.clip(np.maximum(sn, thin), 0, 1))
    ri = np.exp(-((s.rq) / .16) ** 2); out = mix(out, C('#d8602a'), .8 * ri * sstep(-.1, .2, n1) * s.aland)
    beach = np.exp(-s.inn / .10) * (1 - s.rw('cinder')) * (1 - s.rw('black')) * sstep(56, 40, al); out = mix(out, C('#d9c79c'), .5 * beach)
    sea = seapaint(s); ic, fl_ = icepaint(s); return grade(finish(s, sea, out, ic, .9 * fl_, C('#dfe9ef')))
def seapaint(s, cols=('#3f9c9c', '#227785', '#12506e', '#0b3052', '#071e3a'), cold=('#3d6a72', '#27566a', '#17435c', '#0e2e4b', '#0a2039')):
    w = s.w; bk = sstep(-.05, .32, w.noise(6, 4, .55, seed=656)); bk = np.maximum(bk, sstep(-3, 2, w.take(s.sh.shoal))); dp = np.clip(s.dp + .05 * s.n1 + (1 - bk) * .42 * sstep(0, .22, s.off), 0, 1); xs = (0, .12, .30, .62, 1); a = ramp(dp, list(zip(xs, cols))); b = ramp(dp, list(zip(xs, cold))); c = mix(a, b, sstep(28, 50, s.al + 8 * s.n0))
    hill = w.noise(8, 6, .55, seed=650, mode=1); c = c * (.88 + .22 * hill)[..., None] * (1 + .08 * s.n0)[..., None]
    c = mix(c, C('#7f9a7c'), .5 * plumes(s)); reef = sstep(.16, .42, w.noise(34, 7, .62, seed=655)) * (.6 + .4 * sstep(-.3, .3, w.noise(210, 3, seed=658))) * sstep(.30, .1, s.dp) * sstep(34, 22, s.al); c = mix(c, C('#7fc8b8'), .38 * reef); return mix(c, C('#cfe6d2'), .35 * np.exp(-s.off / .05) * sstep(.25, .1, s.dp) * (w.dl < .06))
def paint(W=4096):
    D = BL.load(W); sh = P.Shape(); sh.off = float(D['off']); return picture(Land(Win.globe(W), D, sh))

# Ithaca I's finer ground, for pictures that stand closer to the planet than the 4096 globe is drawn for (11.4 px a degree): the space
# maps' disc and what lies below Orbital platforms. The same land, not a new one: the coasts, the ice and the regions come from the same
# shape at more points, the rivers go on wearing the heights land.py left, and the painting is paint.py's own. At the end each picture is
# corrected by whatever it differs from art/globe/ithaca-4096.webp once shrunk to it, so the two are the same planet to the pixel.
#   nice -n 15 python3 tools/atlas/make.py land        first, once (8 minutes; out/land-4096.npz)
#   nice -n 15 python3 tools/atlas/finer.py OUT        every layer, coarse to fine (about 30 minutes on a busy machine, 1.5 GB); or only the
#                                                      ones named after it (disc orbit near), from the heights it left there
#   python3 tools/atlas/finer.py OUT night             only the towns' lights again (a minute)
#   python3 tools/atlas/finer.py OUT check             how well each layer lines up with the globe
# Layers (LAYERS): longitude west and east, latitude north and south, and how many times finer than the 4096 globe. Each leaves in OUT
#   NAME-color.npy uint8 H,W,3 as the globe's own picture (its soft light from the upper left in it) | NAME-land.npy uint8, 255 land or
#   ice, 0 sea, the edge smooth | NAME-height.npy float16, 0 the sea to about 1.5 (one height over one degree of ground is a slope of
#   1.25 to paint.py's light) | NAME-night.npy uint8, the towns' lights (art/globe/ithaca-night.webp's own towns, drawn smaller)
# and ground.json says where each lies. tools/atlas/view.py's Ground reads them all, the finest there is at every spot, the globe beyond.
import os, sys, json, time, gc, numpy as np
from scipy import ndimage as nd
from PIL import Image
import planet as P, shape as SH, land as BL, paint as PA
from planet import Win, f4
G0 = 360 / 4096
LAYERS = dict(disc=(-176, -16, 90, -52, 2), orbit=(-118, -38, 42, -20, 4), near=(-111, -50, 13, -18, 8))
WEAR = {2: (.007, 5), 4: (.0045, 4), 8: (.003, 3)}    # (how long the rivers go on wearing at each level: dt, times)
ROUGH = {2: .11, 4: .055, 8: .03}                     # (how rough the ground is before they do, in heights)
SPUR = {2: 0, 4: .075, 8: .075}                       # (and how much smaller spurs and gullies stand on its steep sides, which the rivers leave flat)
CORE = 1024                                           # (painted in squares this wide, and a rim more all round)
say = lambda *a: print(time.strftime('%H:%M:%S'), *a, flush=True)
def part(w, j0, j1, i0, i1):
    """A piece of a window (its cells and the window's agree)."""
    v = Win(w.lon0 + i0 * w.dl, w.lat0 - j0 * w.dl, w.dl, i1 - i0, j1 - j0)
    if w.merc:
        v.merc = True; v.y0 = w.y0 - j0 * w.dl; v.lat = w.lat[j0:j1].copy(); LO, LA = np.meshgrid(v.lon, v.lat); p = P.vec(LO, LA); v.X, v.Y, v.Z = (f4(p[..., k]) for k in range(3)); v.LA, v.LO = f4(LA), f4(LO); v.cl = f4(np.maximum(np.cos(np.radians(v.lat)), .05)); v.cx = f4(w.dl * np.maximum(np.cos(np.radians(v.lat)), .12)); v.cy = v.cx
    return v
class Lite:
    """A big window without its points (they are made a strip at a time)."""
    def __init__(s, la, grow=0, merc=False, wrap=False):
        k = la[4]; s.dl = G0 / k; w, e = la[0] - grow, la[1] + grow; n, b = min(90, la[2] + grow), max(-90, la[3] - grow)
        if merc: n, b = min(78, n), max(-78, b)
        y = (lambda a: np.degrees(np.arctanh(np.sin(np.radians(a))))) if merc else (lambda a: a)
        # (on the globe's own cells, so shrinking a layer gives the globe's pixels)
        s.lon0 = -180 + np.floor((w + 180) / G0) * G0; s.W = int(round((e - s.lon0) / G0)) * k; s.merc = merc; s.wrap = wrap; s.mode = 'nearest'
        if merc: s.lat0 = n; s.H = int((y(n) - y(b)) / s.dl); s.y0 = y(n); s.lat = np.degrees(np.arcsin(np.tanh(np.radians(s.y0 - (np.arange(s.H) + .5) * s.dl))))
        else: s.lat0 = 90 - np.floor((90 - n) / G0) * G0; s.H = int(round((s.lat0 - b) / G0)) * k; s.lat = s.lat0 - (np.arange(s.H) + .5) * s.dl
        s.lon = s.lon0 + (np.arange(s.W) + .5) * s.dl; c = np.cos(np.radians(s.lat)); s.cl = f4(np.maximum(c, .05)); s.cx = f4(s.dl * np.maximum(c, .12)); s.cy = s.cx if merc else f4(np.full(s.H, s.dl))
    row = Win.row
    def strips(s, n=256):
        for j in range(0, s.H, n): yield j, min(s.H, j + n), part(s, j, min(s.H, j + n), 0, s.W)
WHOLE = Lite((-180, 180, 90, -90, 1), wrap=True)
def read(a, w0, w1, stir=0):
    """land.py's cubic reading of a coarser window, a strip at a time. stir: how far (in the coarser cells) the reading wanders about, so that
    the coarser grid's straight reaches and flat faces bend; under a cell, so nothing leaves its place."""
    pad = 8; b = np.pad(a, ((pad, pad), (0, 0)), 'edge'); b = np.pad(b, ((0, 0), (pad, pad)), 'wrap' if w0.wrap else 'edge'); c = nd.spline_filter(b.astype(np.float32), 3, output=np.float32); del b
    out = np.empty((w1.H, w1.W), np.float32); x = (w1.lon - w0.lon0) / w0.dl - .5 + pad; y = np.clip(w0.row(w1.lat), -4, w0.H + 3) + pad
    for j in range(0, w1.H, 256):
        Y, X = np.meshgrid(y[j:j + 256], x, indexing='ij')
        if stir: v = part(w1, j, min(w1.H, j + 256), 0, w1.W); f = 57.3 / (7 * w0.dl); X = X + 2 * stir * v.noise(f, 5, .6, seed=800); Y = Y + 2 * stir * v.noise(f, 5, .6, seed=801)
        out[j:j + 256] = nd.map_coordinates(c, [Y, X], order=3, prefilter=False, output=np.float32)
    return out
def inflow(w0, h0, rain0, sea0, w1):
    """The rivers that come in over a window's edges: what they carry, on the window's rim cells (coarse flow, laid on the finer cells)."""
    A, r = flow(w0, h0, rain0, sea0, np.zeros_like(h0)); acc = np.zeros((w1.H, w1.W), np.float32); x = np.floor((w0.lon - w1.lon0) / w1.dl).astype(int); y = np.floor(w1.row(w0.lat) + .5).astype(int)
    ins = (((x > 1) & (x < w1.W - 2))[None, :] & ((y > 1) & (y < w1.H - 2))[:, None]).ravel(); c = np.flatnonzero(~ins & (r.ravel() >= 0) & (sea0.ravel() == 0)); d = r.ravel()[c]; m = ins[d]; c, d = c[m], d[m]
    np.add.at(acc, (y[d // w0.W], x[d % w0.W]), A.ravel()[c]); return acc
def wear(name, la, D, sh, off, prev):
    """The heights of a layer: the coarser ones, a little roughness, and rivers wearing it again."""
    k = la[4]; w = Lite(la, 3.0, True); w0, h0 = prev; h = np.maximum(read(h0, w0, w, 1.0), 0); g1 = Win.globe(1024); near = D['near'][2::4, 2::4]; rn = BL.rainmap(g1, dict(near=near)); sea = np.empty(h.shape, np.uint8); K = np.empty(h.shape, np.float32); rain = np.empty(h.shape, np.float32); U = np.empty(h.shape, np.float32)
    for a, b, v in w.strips():
        q = P.lay(v, sh); sea[a:b] = (q['g'] <= 0) | (q['ice'] > 0); K[a:b] = 5.5 * (1 + .5 * v.noise(9, 3, seed=260)); rain[a:b] = v.take(rn); U[a:b] = v.take(D['U'])
        h[a:b] += (.012 + ROUGH[k] * (.25 + np.minimum(h[a:b], .75)) * (v.noise(110 * k / 2, 6, .62, seed=262) + .5 * v.noise(260 * k / 2, 5, .6, seed=263, mode=1)))
    h = np.maximum(h, 0); h[sea > 0] = 0; dt, it = WEAR[k]; say(name, 'heights', h.shape)
    c = Lite((la[0] - 14, la[1] + 14, min(la[2] + 14, 90), max(la[3] - 14, -90), 1), 0, True); hc = np.maximum(read(D['h'], WHOLE, c), 0); cs = np.empty(hc.shape, np.uint8); cr = np.empty(hc.shape, np.float32)
    for a, b, v in c.strips(): q = P.lay(v, sh); cs[a:b] = (q['g'] <= 0) | (q['ice'] > 0); cr[a:b] = v.take(rn)
    acc = inflow(c, hc, cr, cs, w); del hc, cs, cr
    h = BL.erode(w, h, U, K, rain, sea, dt, it, .8, 8192 * k, acc); say(name, 'worn'); del K, U
    A, r = flow(w, h, rain, sea, acc); R = brooks(w, A, r, sea > 0); say(name, 'brooks', len(R)); return w, h, R
def flow(w, h, rain, sea, acc):
    A = np.empty_like(h); r = np.empty(h.shape, np.int32); f = np.empty_like(h); a = f4(acc); P.L.flow(w.W, w.H, h, rain, sea, 0, w.cx, w.cy, 5, a.ctypes.data, A, r, f); return A, r
def brooks(w, A, r, sea):
    """The streams too small for the globe's rivers, as smooth lines (lon, lat, flow), each up to where it grows into one of those."""
    return BL.rivers(w, np.where(A < .75, A, 0), r, sea, .55 * (w.dl / G0) ** 1.1)
SKYV, CAST = PA.skyv, PA.cast      # (they look as far over the ground as on the globe, not as few cells)
class Tile(PA.Land):
    def __init__(s, w, D, sh, F, box):
        j0, j1, i0, i1 = box; s.w, s.D, s.sh = w, D, sh; q = lambda n: F[n][j0:j1, i0:i1]
        for n in ('aland', 'aice', 'h', 'ba', 'rq', 'off', 'inn', 'lowh', 'riv', 'wetb', 'plume'): setattr(s, n, f4(q(n)))
        s.land = q('land'); s.cap = q('cap'); s.dry = s.land & ~s.cap; s.W = None; s.coarse = True; s.F = F
    def weights(s, wide=1.3, rag=1.0, sharp=.10):
        w = s.w; out = np.zeros((10,) + s.h.shape, np.float32)
        for k, b in s.F['near'].items():
            m = w.take(b); m = m + rag * (.34 * w.noise(9, 6, .6, seed=300 + k) + .22 * w.noise(55, 6, .6, seed=320 + k)) * (m > .01) * (4 * m * (1 - m)) ** .5; m[m < .02] = 0; out[k] = m
        top = out.max(0); out = np.exp((out - top) / sharp) * (out > 0); out /= out.sum(0); s.W = out; return out
def common(s):
    w = s.w; s.n0 = w.noise(5, 5, .55, seed=600); s.n1 = w.noise(17, 5, .58, seed=605); s.n2 = w.noise(60, 6, .6, seed=610); s.n3 = w.noise(190, 5, .6, seed=615)
    s.dip = np.clip((s.lowh - s.h) * 3, -1, 1); s.wet = np.clip(s.wetb * 5, 0, 1); s.dp = PA.depth(s); s.al = np.abs(w.LA)
def plumes(s): return np.clip(s.plume * .035 * (1 + 1.2 * s.n1), 0, 1)
def edge(a):
    o = np.empty(a.shape, np.float32)
    for j in range(0, a.shape[0], 512):
        j0, j1 = max(0, j - 2), min(a.shape[0], j + 514); gy, gx = np.gradient(a[j0:j1]); o[j:j + 512] = np.clip(.5 + a[j0:j1] / (np.sqrt(gx * gx + gy * gy) + 1e-6), 0, 1)[j - j0:j - j0 + 512]
    return o
def wide(a, px):
    """A wide blur, made on a coarser grid."""
    f = max(1, int(px / 4)); H, W = a.shape; h, w = -(-H // f) * f, -(-W // f) * f; b = np.pad(a, ((0, h - H), (0, w - W)), 'edge').reshape(h // f, f, w // f, f).mean((1, 3)); b = nd.gaussian_filter(b, px / f, mode='nearest')
    if f == 1: return b
    o = np.empty_like(a, dtype=np.float32); x = (np.arange(W) + .5) / f - .5
    for j in range(0, H, 512): Y, X = np.meshgrid((np.arange(j, min(H, j + 512)) + .5) / f - .5, x, indexing='ij'); o[j:j + 512] = nd.map_coordinates(b, [Y, X], order=1, mode='nearest')
    return o
def shrink(a, k): H, W = a.shape[:2]; return a.reshape((H // k, k, W // k, k) + a.shape[2:]).astype(np.float32).mean((1, 3))
def truth(w, k, n='ithaca-4096.webp', c=slice(0, 3)):
    im = np.asarray(Image.open(os.path.join(P.ROOT, 'art', 'globe', n)).convert('RGBA'))[..., c].astype(np.float32); f = im.shape[1] / 4096; assert f == 1
    j, i = int(round((90 - w.lat0) / G0)), int(round((w.lon0 + 180) / G0)); return im[j:j + w.H // k, i:i + w.W // k]
def spurs(w, h, k):
    if not SPUR[k]: return
    gy, gx = np.gradient(wide(h, .10 / w.dl)); s = np.sqrt(gy * gy + (gx / np.maximum(w.cl, .1)[:, None]) ** 2) / w.dl; del gy, gx; s = np.clip((s - .25) / 1.1, 0, 1)
    for a, b, v in w.strips(): h[a:b] += SPUR[k] * s[a:b] * (v.noise(230, 5, .62, seed=270, mode=1) + .5 * v.noise(620, 4, .6, seed=271, mode=1)) * np.minimum(h[a:b] * 8, 1)
def paint(name, la, D, sh, mw, mh, brk, out):
    k = la[4]; w = Lite(la, 2.0); F = {}; H, W = w.H, w.W; say(name, 'the ground', (H, W), '%.1f px a degree' % (1 / w.dl)); h = np.maximum(read(mh, mw, w), 0); spurs(w, h, k); g = np.empty((H, W), np.float32); ice = np.empty((H, W), np.float32)
    for a, b, v in w.strips(): q = P.lay(v, sh); g[a:b] = q['g']; ice[a:b] = q['ice']
    F['aland'], F['aice'], F['land'], F['cap'] = edge(g), edge(ice), g > 0, ice > 0; h[~F['land']] = 0; del g; F['h'] = np.empty_like(h); F['ba'] = np.empty_like(h); F['rq'] = np.empty_like(h)
    for a, b, v in w.strips(): F['h'][a:b], F['ba'][a:b], F['rq'][a:b] = BL.young(v, sh, h[a:b], F['aland'][a:b] * ~F['cap'][a:b])
    del h; m = F['land'] | F['cap']; F['off'] = nd.distance_transform_edt(~m).astype(np.float32) * w.dl; F['inn'] = nd.distance_transform_edt(m).astype(np.float32) * w.dl; del m
    F['lowh'] = wide(F['h'], .55 / w.dl); D = dict(D); big = lambda f: np.clip(.022 * f ** .42, .012, .26); small = lambda f: np.clip(.020 * f ** .42, 1.1 * w.dl, .02); F['riv'] = np.zeros((H, W), np.float32); only = np.zeros((H, W), np.float32)
    for a, b, v in w.strips(512): only[a:b] = BL.draw_rivers(v, D['R'], big); F['riv'][a:b] = np.maximum(only[a:b], .8 * BL.draw_rivers(v, brk, small))
    F['wetb'] = wide(only, .45 / w.dl); del only; pl = np.zeros((H, W), np.float32)
    for R in D['R']:
        if R[-1, 2] < 14: continue
        i, j = int((((R[-1, 0] + 180) % 360) - 180 - w.lon0) / w.dl), int((w.lat0 - R[-1, 1]) / w.dl)
        if 0 <= i < W and 0 <= j < H: pl[j, i] += R[-1, 2] ** .8
    F['plume'] = wide(pl, .9 / w.dl) * (1 / w.dl) ** 2; del pl; reg = np.array([SH.REGIONS.index(r) for r in SH.REG]); pol = SH.REGIONS.index('polar'); base = reg[np.where(D['tid'] >= 0, D['tid'], D['near'])]; nr = reg[D['near']]; base = np.where(base == pol, nr, base); g1 = Win.globe(1024)
    F['near'] = {i: g1.blur((base == i).astype(np.float32).reshape(512, 4, 1024, 4).mean((1, 3)), 4.2) for i in np.unique(base)}; del base, nr
    PA.common, PA.plumes = common, plumes; RIM = 20 * k + 8; PA.skyv = lambda w, h, z, R: SKYV(w, h, z, R * k); PA.cast = lambda w, h, z, R: CAST(w, h, z, R * k, soft=.3 * k); img = np.empty((H, W, 3), np.uint8); n = 0; tot = -(-H // CORE) * -(-W // CORE)
    for j in range(0, H, CORE):
        for i in range(0, W, CORE):
            box = (max(0, j - RIM), min(H, j + CORE + RIM), max(0, i - RIM), min(W, i + CORE + RIM)); v = part(w, *box); D['ice'] = ice[box[0]:box[1], box[2]:box[3]]; t = Tile(v, D, sh, F, box); a = PA.picture(t)
            e, f = min(H, j + CORE), min(W, i + CORE); img[j:e, i:f] = (np.clip(a[j - box[0]:e - box[0], i - box[2]:f - box[2]], 0, 1) * 255 + .5).astype(np.uint8); del t, a; n += 1; say(name, 'painted', n, 'of', tot)
    # the same planet: whatever this differs from the globe's picture once shrunk to it (but for that file's own grain) is put right
    T = truth(w, k); S = shrink(img, k); d = T - S; say(name, 'before putting right: differs by %.1f of 255 on average, %.1f at the 99th percentile' % (np.abs(d).mean(), np.percentile(np.abs(d), 99)))
    d = np.stack([nd.gaussian_filter(d[..., c], 1.1, mode='nearest') for c in range(3)], -1); x = (np.arange(W) + .5) / k - .5
    for j in range(0, H, 512):
        Y, X = np.meshgrid((np.arange(j, min(H, j + 512)) + .5) / k - .5, x, indexing='ij')
        for c in range(3): img[j:j + 512, :, c] = np.clip(img[j:j + 512, :, c] + nd.map_coordinates(d[..., c], [Y, X], order=1, mode='nearest') + .5, 0, 255).astype(np.uint8)
    land = (np.maximum(F['aland'], F['aice']) * 255 + .5).astype(np.uint8); hh = F['h'].astype(np.float16)
    # keep the layer itself, without the margin
    i0, j0 = int(round((np.floor((la[0] + 180) / G0) - round((w.lon0 + 180) / G0)) * k)), int(round((np.floor((90 - la[2]) / G0) - round((90 - w.lat0) / G0)) * k)); i1, j1 = i0 + int(round((la[1] - la[0]) / G0)) * k, j0 + int(round((la[2] - la[3]) / G0)) * k; i0, j0, i1, j1 = max(i0, 0), max(j0, 0), min(i1, W), min(j1, H); c = lambda a: np.ascontiguousarray(a[j0:j1, i0:i1])
    info = dict(lon0=w.lon0 + i0 * w.dl, lat0=w.lat0 - j0 * w.dl, dl=w.dl, W=i1 - i0, H=j1 - j0, finer=k)
    for n, a in (('color', img), ('land', land), ('height', hh)): np.save(os.path.join(out, '%s-%s.npy' % (name, n)), c(a))
    np.save(os.path.join(out, name + '-night.npy'), night(info)); fn = os.path.join(out, 'ground.json'); J = json.load(open(fn)) if os.path.exists(fn) else {}; J[name] = info; json.dump(J, open(fn, 'w'), indent=1); say(name, 'saved')
def night(q):
    """The shipped lights' own towns drawn with this layer's finer pen: each bright spot becomes the lights of a town, few of them strong and most of them near its middle; the roads stay faint."""
    im = np.asarray(Image.open(os.path.join(P.ROOT, 'art', 'globe', 'ithaca-night.webp')).convert('L')).astype(np.float32) / 255; Hh, Ww = im.shape; s = 360 / Ww; pk = (im == nd.maximum_filter(im, 3, mode=('nearest', 'wrap'))) & (im > .20); sm = nd.uniform_filter(im, 3, mode=('nearest', 'wrap')) * 9; rg = np.random.default_rng(17); out = np.zeros((q['H'], q['W']), np.float32); dim = nd.gaussian_filter(np.minimum(im, .30), .5, mode=('nearest', 'wrap'))
    for y, x in zip(*np.nonzero(pk)):
        n = int((6 + 26 * sm[y, x]) * (q['finer'] / 2) ** .8); a, r, b = rg.uniform(0, 6.28, n), rg.exponential(.085 + .036 * sm[y, x], n) * (1 + .5 * rg.random(n)) + .03 * rg.random(n), .16 + .84 * rg.random(n) ** (q['finer'] / 2 + .5); yy = slice(max(0, y - 1), y + 2); xx = np.arange(x - 1, x + 2); p = im[yy][:, xx % Ww]; cy, cx = (p.sum(1) @ np.arange(yy.start, yy.start + p.shape[0])) / p.sum(), (p.sum(0) @ xx) / p.sum()
        lo, la = -180 + (cx + .5) * s, 90 - (cy + .5) * s; X = ((lo + r * np.cos(a) / max(.2, np.cos(np.radians(la))) - q['lon0']) / q['dl']).astype(int); Y = ((q['lat0'] - la - r * np.sin(a)) / q['dl']).astype(int); m = (X >= 0) & (X < q['W']) & (Y >= 0) & (Y < q['H']); np.add.at(out, (Y[m], X[m]), b[m])
    k = q['finer']; o = nd.gaussian_filter(out, .7) * 2.2 + nd.gaussian_filter(out, 1.1 * k) * .5; o *= 1.25 / (1 + .8 * o); x = (q['lon0'] + (np.arange(q['W']) + .5) * q['dl'] + 180) / s - .5; y = (90 - q['lat0'] + (np.arange(q['H']) + .5) * q['dl']) / s - .5; X, Y = np.meshgrid(x, y); o += .55 * nd.map_coordinates(dim, [Y, X], order=1, mode='nearest').astype(np.float32); return (np.clip(o, 0, 1) * 255).astype(np.uint8)
def check(out):
    """Each layer shrunk to the globe's own size, against the globe."""
    J = json.load(open(os.path.join(out, 'ground.json')))
    for n, q in J.items():
        w = type('w', (), q); k = q['finer']; H, W = q['H'] // k * k, q['W'] // k * k; w.H, w.W = H, W; T = truth(w, k); C_ = shrink(np.load(os.path.join(out, n + '-color.npy'), mmap_mode='r')[:H, :W], k); L_ = shrink(np.load(os.path.join(out, n + '-land.npy'), mmap_mode='r')[:H, :W], k); A = truth(w, k, c=slice(3, 4))[..., 0] > 240
        best = min((float(np.abs(T[4 + b:-4 + b or None, 4 + a:-4 + a or None].astype(np.float32) - C_[4:-4, 4:-4]).mean()), a, b) for a in range(-2, 3) for b in range(-2, 3)); print('%-6s %d x %d, %.1f px a degree: land and sea agree on %.2f%% of the globe\'s pixels; color differs by %.1f of 255; best fit at a shift of %d,%d px' % (n, q['W'], q['H'], 1 / q['dl'], 100 * ((L_ > 127) == A).mean(), np.abs(T - C_).mean(), best[1], best[2]))
def main():
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    if 'check' in sys.argv[2:]: return check(out)
    if 'night' in sys.argv[2:]:
        for n, q in json.load(open(os.path.join(out, 'ground.json'))).items(): np.save(os.path.join(out, n + '-night.npy'), night(q))
        return
    D = BL.load(4096); sh = P.Shape(); sh.off = float(D['off']); prev = WHOLE, D['h']; want = sys.argv[2:] or list(LAYERS)
    for n, la in LAYERS.items():
        fn = os.path.join(out, n + '-worn.npz')
        if os.path.exists(fn): z = np.load(fn); w = Lite(la, 3.0, True); h = z['h'].astype(np.float32); R = np.split(z['rv'], np.cumsum(z['rn'])[:-1])
        else: w, h, R = wear(n, la, D, sh, None, prev); np.savez(fn, h=h.astype(np.float16), rv=np.concatenate(R), rn=[len(x) for x in R])
        gc.collect()
        if n in want: paint(n, la, D, sh, w, h, R, out); gc.collect()
        prev = w, h
if __name__ == '__main__': main()

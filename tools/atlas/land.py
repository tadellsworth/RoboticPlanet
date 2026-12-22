# Ithaca I's land: builds it at W across (build(W)) and leaves it in out/land-<W>.npz (read back with load(W)):
# heights carved by rivers, coasts, ice, territories whose borders follow the ranges' crests and the rivers, and the rivers.
import os, numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from PIL import Image, ImageDraw
import planet as P, shape as SH
from planet import Win, sstep, f4, vec, L
WET = dict(rust=.16, green=1.2, ember=1.0, grass=.5, black=1.3, polar=.3, cinder=.35, steam=.6, shoals=1., bloom=.8)
HILL = dict(rust=.30, green=.26, ember=.36, grass=.10, black=.03, polar=.3, cinder=.40, steam=.26, shoals=.10, bloom=.30)
def erode(w, h, U, K, rain, sea, dt, it, talus, seed, acc=None):
    h = f4(h).copy(); a = f4(acc) if acc is not None else None
    L.erode(w.W, w.H, h, f4(U), f4(K), f4(rain), np.ascontiguousarray(sea, np.uint8), int(w.wrap), w.cx, w.cy, dt, it, talus, seed, a.ctypes.data if a is not None else None); return h
def flow(w, h, rain, sea, seed=5, acc=None):
    A = np.empty_like(w.X); r = np.empty(w.X.shape, np.int32); f = np.empty_like(w.X); a = f4(acc) if acc is not None else None
    L.flow(w.W, w.H, f4(h), f4(rain), np.ascontiguousarray(sea, np.uint8), int(w.wrap), w.cx, w.cy, seed, a.ctypes.data if a is not None else None, A, r, f); return A, r, f
def up(a, w0, w1):
    """A window's picture read at a finer window inside it (cubic)."""
    y = np.clip(w0.row(w1.lat), -4, w0.H + 3); x = (w1.lon - w0.lon0) / w0.dl - .5
    pad = 8; b = np.pad(a, ((pad, pad), (0, 0)), 'edge'); b = np.pad(b, ((0, 0), (pad, pad)), 'wrap' if w0.wrap else 'edge')
    c = nd.spline_filter(b.astype(np.float32), 3, output=np.float32)
    Y, X = np.meshgrid(y + pad, x + pad, indexing='ij'); return nd.map_coordinates(c, [Y, X], order=3, prefilter=False, output=np.float32)
def pair_dist(w, tid):
    """For each border between two territories: how far (degrees) each spot is from it, at 512 wide."""
    out = {}; q = np.stack([w.X, w.Y, w.Z], -1).reshape(-1, 3)
    r, d = np.roll(tid, -1, 1), np.vstack([tid[1:], tid[-1:]])
    for (a, b), (kind, s) in SH.BORDERS.items():
        a, b = SH.IX[a], SH.IX[b]; m = ((tid == a) & ((r == b) | (d == b))) | ((tid == b) & ((r == a) | (d == a)))
        if not m.any(): continue
        t = cKDTree(np.stack([w.X[m], w.Y[m], w.Z[m]], -1)); v, i = t.query(q, distance_upper_bound=.35); out[(a, b)] = (kind, s, np.degrees(np.minimum(v, 9)).reshape(w.X.shape).astype(np.float32))
    return out
def uplift(w, sh, q):
    """What pushes the land up: ranges along the borders (the plates meet there), ranges of their own, hills by region."""
    s = Win.globe(512); qs = P.lay(s, sh); pd = pair_dist(s, qs['tid'])
    at = w.warp([(3.2, 3.6, 3), (1.2, 12, 3)], 200 + sh.n)
    along = np.clip(.80 + 1.0 * w.noise(5, 3, seed=210 + sh.n), .25, 1.4); wid = 2.9 * (1 + 1.1 * w.noise(4.2, 3, seed=212 + sh.n)); wid = np.clip(wid, 1.5, 4.6)
    fold = .55 + .75 * w.noise(17, 4, seed=214 + sh.n, mode=1, at=w.warp([(1.2, 9, 2)], 215))   # (ridges within a range, side by side)
    prof = lambda v: np.exp(-(v / wid) ** 2) * fold + .20 * np.exp(-(v / (2.6 * wid)) ** 2)
    U = np.zeros_like(w.X); riv = np.zeros_like(w.X)
    for (a, b), (kind, st, d) in pd.items():
        if kind == 'm':
            v = w.take(np.minimum(d, 25), at); U = np.maximum(U, st * along * prof(v))
        elif kind == 'r':
            v = w.take(np.minimum(d, 25)); riv = np.maximum(riv, np.exp(-(v / 1.5) ** 2))
    for ch in sh.D['ranges']:
        p = P.chain_pts(ch); t = cKDTree(p[:, :3]); v, i = t.query(np.stack([s.X, s.Y, s.Z], -1).reshape(-1, 3))
        d = np.degrees(v).reshape(s.X.shape); st = p[i, 3].reshape(s.X.shape); v = w.take(f4(np.minimum(d, 25)), at); st = w.take(f4(st), at)
        U = np.maximum(U, st * along * prof(v))
    near = q['near']; hl = np.array([HILL[r] for r in SH.REG], np.float32)[near]; hl = w.blur(hl, 1.2)
    n = w.noise(6, 4, seed=220 + sh.n); U = U + .05 + hl * sstep(-.15, .5, n) * .55
    g = q['g']; U *= .25 + .75 * sstep(0, 2.5, g)
    return U * (1 - .93 * riv) + .008, riv
def rainmap(w, q):
    r = w.blur(np.array([WET[r] for r in SH.REG], np.float32)[q['near']], 1.5); return np.maximum(r * (1 + .5 * w.noise(4, 3, seed=230)), .03)
def craterlist(sh, fresh):
    rg = np.random.default_rng(5 if fresh else 6); out = []
    for k in range(150 if fresh else 90):
        lo = rg.uniform(-180, 180); la = 28 * np.cos(np.radians(lo + 120)) + rg.normal(0, 7)
        out.append((lo, la, (.22 + .5 * rg.random() ** 3 * 2.6) if fresh else (.7 + 2.3 * rg.random() ** 2)))
    return out
def crater(w, h, lst, amp, n):
    for lo, la, r in lst:
        j0, j1 = np.searchsorted(-w.lat, [-(la + 2.6 * r), -(la - 2.6 * r)])
        if j1 <= j0: continue
        v = vec(lo, la); dot = w.X[j0:j1] * v[0] + w.Y[j0:j1] * v[1] + w.Z[j0:j1] * v[2]; m = dot > np.cos(np.radians(2.5 * r))
        if not m.any(): continue
        a = np.degrees(np.arccos(np.clip(dot[m], -1, 1))) / r * (1 + .16 * n[j0:j1][m]); s = h[j0:j1]
        prof = np.where(a < 1, np.maximum((a ** 2.4 - 1) * .55, -.42), 0) + .34 * np.exp(-((a - 1) / .16) ** 2) + .09 * np.exp(-((a - 1) / .7) ** 2) * (a > 1)
        if r > 1.6: prof = prof + .22 * np.exp(-(a / .16) ** 2)
        s[m] += amp * prof * r ** .5
    return h
def young(w, sh, h, land):
    """What is too new for rivers to have worn: the belt's fresh craters, Ringfall Basin and its spire, the Cinder Rift."""
    n = w.noise(14, 4, seed=240); d = np.zeros_like(h); crater(w, d, craterlist(sh, True), .20, n)
    lo, la, r = sh.D['basin']; v = vec(lo, la); a = np.degrees(np.arccos(np.clip(w.X * v[0] + w.Y * v[1] + w.Z * v[2], -1, 1))) / r * (1 + .13 * n + .17 * w.noise(4, 3, seed=242))
    rg = np.clip(.62 + 1.7 * w.noise(5, 4, seed=243), .05, 1.25); bas = -.62 * sstep(1.0, .70, a) + .46 * rg * np.exp(-((a - 1.0) / .10) ** 2) + .14 * rg * np.exp(-((a - .80) / .04) ** 2) + .22 * np.exp(-((a - 1.05) / .25) ** 2) + .6 * np.exp(-(a / .055) ** 2) + .15 * np.exp(-((a - .34) / .05) ** 2)
    d += bas * (1 + .5 * n)
    ch = P.chain_pts([(*p, 1) for p in sh.D['rift']]); at = w.warp([(1.6, 5, 3), (.4, 20, 3)], 250); t = cKDTree(ch[:, :3])
    q = np.degrees(t.query(np.stack(at, -1).reshape(-1, 3), distance_upper_bound=.12, workers=2)[0]); q = np.minimum(q, 9).reshape(h.shape)
    q = q + 1.4 * w.noise(3.2, 3, seed=252) * (q < 3) * sstep(-.1, .3, w.noise(2.2, 2, seed=253)); rift = sstep(1.15, .5, q); d += -.45 * rift + .30 * np.exp(-((q - 1.25) / .35) ** 2)
    return h + d * land, a, q
def rivers(w, A, r, sea, thr, cells=None):
    """The rivers as smooth lines: [(lon, lat, flow)...], from their springs to the sea or the river they join."""
    on = (A > thr) & ~sea; R = r.ravel(); a = A.ravel(); o = on.ravel()
    idx = np.flatnonzero(o); up_ = np.zeros(a.size, np.int32); rr = R[idx]; ok = rr >= 0; np.add.at(up_, rr[ok], 1)
    big = np.full(a.size, -1, np.int64); order = idx[np.argsort(a[idx])]
    big[R[order][R[order] >= 0]] = order[R[order] >= 0]   # (each spot's greatest giver, last written wins)
    out = []; heads = [c for c in idx if up_[c] == 0]; done = np.zeros(a.size, bool)
    # from each mouth or join upstream along the greatest giver: so the main stem is one line
    starts = [c for c in idx if R[c] < 0 or not o[R[c]] or big[R[c]] != c]
    for c in starts:
        path = [c]; x = c
        while big[x] >= 0 and o[big[x]] and R[big[x]] == x: x = big[x]; path.append(x)
        if len(path) < 6: continue
        path = path[::-1]; e = R[path[-1]]
        if e >= 0: path.append(e)
        p = np.array(path); X = (p % w.W).astype(float); Y = (p // w.W).astype(float); fl = np.maximum.accumulate(np.where(o[p], a[p], 0))
        X = np.unwrap(X, period=w.W) if w.wrap else X
        k = min(2.2, len(p) / 8); xs, ys = nd.gaussian_filter1d(X, k, mode='nearest'), nd.gaussian_filter1d(Y, k, mode='nearest'); xs[-1], ys[-1], xs[0], ys[0] = X[-1], Y[-1], X[0], Y[0]
        out.append(np.stack([w.lon0 + (xs + .5) * w.dl, np.interp(ys, np.arange(w.H), w.lat), fl], 1).astype(np.float32))
    return out
def draw_rivers(w, riv, wid, ss=2):
    """The rivers' cover (0..1) in a window; wid(flow) their width in degrees."""
    I_ = Image.new('L', (w.W * ss, w.H * ss)); d = ImageDraw.Draw(I_); k = ss / w.dl
    for R in riv:
        for off in ((-360, 0, 360) if w.wrap else (0,)):
            x = (R[:, 0] + off - w.lon0) * k; y = (w.lat0 - R[:, 1]) * k
            if x.max() < -5 or x.min() > w.W * ss + 5 or y.max() < -5 or y.min() > w.H * ss + 5: continue
            ww = wid(R[:, 2]) * k / 1
            for i in range(len(x) - 1):
                b = ww[i]; f = int(min(255, 255 * min(1, b))); b = max(1, b)
                d.line([x[i], y[i], x[i + 1], y[i + 1]], fill=f, width=int(round(b)))
                if b > 2.5: d.ellipse([x[i] - b / 2, y[i] - b / 2, x[i] + b / 2, y[i] + b / 2], fill=f)
    a = np.asarray(I_, np.float32) / 255; return a.reshape(w.H, ss, w.W, ss).mean((1, 3))
def settle(w, tid, h, R, sea, kinds):
    """Moves each border onto the crest or the river it runs along: the territories grow from their hearts until they meet there."""
    H, W = tid.shape; pad = 64; s = lambda a: np.concatenate([a[:, -pad:], a, a[:, :pad]], 1)
    e = np.zeros_like(tid, bool)
    for sh_, ax in ((1, 1), (-1, 1), (1, 0), (-1, 0)):
        o = np.roll(tid, sh_, ax); e |= (o != tid) & (o >= 0) & (tid >= 0)
    d = nd.distance_transform_edt(~s(e))[:, pad:-pad] * w.dl
    m = np.where(d > 2.0, tid + 2, 0).astype(np.int32); m[sea] = 1
    hh = nd.gaussian_filter(h, .8, mode=w.mode); ridge = np.clip(hh / .9, 0, 1) * 150
    I_ = Image.new('L', (w.W, w.H)); dr = ImageDraw.Draw(I_)
    for c in R:
        for off in (-360, 0, 360):
            x = (c[:, 0] + off - w.lon0) / w.dl; y = (w.lat0 - c[:, 1]) / w.dl
            for i in range(len(x) - 1): dr.line([x[i], y[i], x[i + 1], y[i + 1]], fill=int(np.clip(np.log2(c[i, 2] / .8) * 45, 0, 200)), width=2)
    rv = np.asarray(I_, np.float32)
    rk = w.take(kinds); cost = np.where(rk > .3, rv, ridge) + 20; cost[sea] = 255
    t = nd.watershed_ift(np.clip(s(cost), 0, 255).astype(np.uint8), s(m), structure=np.ones((3, 3), int))[:, pad:-pad] - 2
    # smooth it a touch, keep the sea
    best = np.full(t.shape, -1., np.float32); o = tid.copy()
    for i in range(25):
        v = nd.gaussian_filter((t == i).astype(np.float32), .45 / w.dl, mode=w.mode); k = v > best; best[k] = v[k]; o[k] = i
    # (never across water into another continent: those keep what they were)
    far = ~np.isin(o, [i for i in range(25) if i not in P.POLAR]); o[far] = tid[far]
    cont = np.array([0] * 9 + [1] * 5 + [3, 4] + [2] * 5 + [5, 6] + [2] * 2); bad = cont[o] != cont[np.maximum(tid, 0)]; o[bad] = tid[bad]
    o[sea] = -1; return o.astype(np.int16)
def build(W=4096):
    """Coarse to fine: 1024 across, then 2048, then 4096, each worn by its rivers from where the last left it."""
    sh = P.Shape(); P.calibrate(sh)
    w = w1 = Win.square(1024); q = P.lay(w, sh); cap = q['ice'] > 0; sea = (q['g'] <= 0) | cap
    U, riv = uplift(w, sh, q); rain = rainmap(w, q)
    K = 5.5 * (1 + .5 * w.noise(9, 3, seed=260)); h = .02 * (1 + w.noise(20, 3, seed=261)) + .15 * U; h[sea] = 0
    h = erode(w, h, U, K, rain, sea, .035, 110, .55, 1); h = nd.gaussian_filter(h, .5, mode=w.mode) * ~sea
    print('level 1', np.percentile(h[~sea], [50, 90, 99, 99.9]).round(2), flush=True)
    k = 1 / np.percentile(h[~sea], 99.7); h *= k; Uk = U * k
    lv = w
    for WW, it, dt in ((2048, 26, .02), (4096, 9, .012)):
        if WW > W: break
        w = Win.square(WW); q = P.lay(w, sh); cap = q['ice'] > 0; sea = (q['g'] <= 0) | cap
        h = np.maximum(up(h, lv, w), 0) + .012 * (1 + w.noise(WW / 26, 3, seed=262)); h[sea] = 0
        if WW == 2048: h = crater(w, h, craterlist(sh, False), .16, w.noise(14, 4, seed=241)); h[sea] = 0; h = np.maximum(h, 0)
        U, rain = up(Uk, w1, w), rainmap(w, q)
        h = erode(w, h, U, 5.5 * (1 + .5 * w.noise(9, 3, seed=260)), rain, sea, dt, it, .8, WW); lv = w; print('level', WW, flush=True)
    A, r, f = flow(w, h, rain, sea); R = rivers(w, A, r, sea, .55)
    v = Win.globe(W); h = np.maximum(up(h, w, v), 0); U = up(Uk, w1, v); q = P.lay(v, sh); w = v; cap = q['ice'] > 0; sea = (q['g'] <= 0) | cap; tid = q['tid'].copy(); h[q['g'] <= 0] = 0
    z = Win.globe(2048); qz = q if W == 2048 else P.lay(z, sh); hz = h if W == 2048 else np.maximum(up(h, w, z), 0)
    if W >= 2048:
        t = settle(z, qz['tid'].copy(), hz, R, (qz['g'] <= 0) | (qz['ice'] > 0), up(riv, w1, Win.globe(1024)))
        if W > 2048: t = np.asarray(Image.fromarray((t + 1).astype(np.uint8)).resize((W, W // 2), Image.NEAREST)).astype(np.int16) - 1; t = np.where((t < 0) | (t == 14) | (t == 15), tid, t)
        land = ~sea; tid[land] = t[land]
    tid = tidy(tid)
    print('rivers', len(R))
    np.savez(os.path.join(P.OUT, 'land-%d.npz' % W), h=h.astype(np.float16), g=q['g'].astype(np.float16), ice=q['ice'].astype(np.float16), tid=tid.astype(np.int8), near=q['near'].astype(np.int8), U=U.astype(np.float16), off=sh.off,
             rv=np.concatenate(R), rn=np.array([len(x) for x in R]))
def tidy(tid):
    """The last word on whose ground is whose: the corners shape.py gives by hand, then every scrap cut off by a neighbour goes to it."""
    H, W = tid.shape; t = tid.copy(); lo = (np.arange(W) + .5) * 360 / W - 180; la = (90 - (np.arange(H) + .5) * 180 / H)[:, None]; lo = lo + .35 * np.sin(la * 1.9) + .2 * np.sin(la * 4.3)   # (no ruled lines)
    for a, b, (w, e, s, n) in SH.SHAPE['give']: t[(t == SH.IX[a]) & (lo > w) & (lo < e) & (la > s) & (la < n)] = SH.IX[b]
    for i in range(25):
        lb, n = nd.label(t == i); sz = np.bincount(lb.ravel()); box = nd.find_objects(lb)
        for k in np.nonzero(sz < W * W // 25000)[0]:
            if k == 0: continue
            y, x = box[k - 1]; y = slice(max(0, y.start - 1), y.stop + 1); x = slice(max(0, x.start - 1), x.stop + 1); m = lb[y, x] == k
            o = t[y, x][nd.binary_dilation(m) & ~m]; o = o[o >= 0]
            if len(o): t[y, x][m] = np.bincount(o).argmax()
    return t
def load(W):
    z = np.load(os.path.join(P.OUT, 'land-%d.npz' % W)); D = {k: z[k] for k in z.files}; D['R'] = np.split(D['rv'], np.cumsum(D['rn'])[:-1])
    for k in ('h', 'g', 'ice', 'U'): D[k] = D[k].astype(np.float32)
    D['tid'] = D['tid'].astype(int); D['near'] = D['near'].astype(int); return D

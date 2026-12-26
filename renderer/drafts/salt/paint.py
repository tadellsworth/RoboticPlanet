"""The Salt Mirror's ground for the plan's pictures: python3 -I paint.py look x0 y0 w h ppt out.png [state.json]
Worked out in map coordinates, so any piece at any size joins up. state.json: {trails:[{p:[[x,y]..],age,w}], holes:[[x,y,r,seed]], worn:[[x,y,r,k]]}."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage
O = os.path.dirname(os.path.abspath(__file__)); F = np.fromfile(O + '/field.bin', 'float32').reshape(2, 577, 385)
C = lambda *v: np.array(v, 'float32') / 255
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def mix(a, b, k): k = np.asarray(k, 'float32'); k = k[..., None] if k.ndim == 2 else k; return a + (b - a) * k
_lat = {}
def vn(x, y, seed):
    if seed not in _lat: _lat[seed] = np.random.default_rng(seed).uniform(0, 1, (256, 256)).astype('float32')
    L = _lat[seed]; i, j = np.floor(x).astype(int), np.floor(y).astype(int); f, g = (x - i).astype('float32'), (y - j).astype('float32'); f = f * f * f * (f * (f * 6 - 15) + 10); g = g * g * g * (g * (g * 6 - 15) + 10)
    i &= 255; j &= 255; i1, j1 = (i + 1) & 255, (j + 1) & 255; return (L[j, i] * (1 - f) + L[j, i1] * f) * (1 - g) + (L[j1, i] * (1 - f) + L[j1, i1] * f) * g
def fbm(x, y, seed, n=4, gain=.5):
    a, k, t = 0, .5, 0
    for o in range(n): c, s = np.cos(o * .7), np.sin(o * .7); u, v = (c * x - s * y) * 2.03 ** o + o * 17.3, (s * x + c * y) * 2.03 ** o + o * 9.1; a = a + k * vn(u, v, seed + o); t += k; k *= gain
    return a / t
def cells(x, y, seed, jit=.62):
    """(how far to the nearest edge, the cell's own number 0..1, its middle)"""
    r = np.random.default_rng(seed); jx, jy, ID = (r.uniform(0, 1, (128, 128)).astype('float32') for _ in range(3)); X, Y = x, y / .8660254; cj = np.floor(Y).astype(int); ci = np.floor(X - .5 * (cj & 1)).astype(int)
    P = []
    for b in range(-2, 3):
        for a in range(-2, 3):
            j = cj + b; i = ci + a; px = i + .5 + .5 * (j & 1) + (jx[j & 127, i & 127] - .5) * jit; py = (j + .5 + (jy[j & 127, i & 127] - .5) * jit) * .8660254; P.append((px - x, py - y, ID[j & 127, i & 127]))
    d1 = np.full(x.shape, 99., 'float32'); bx = by = bi = np.zeros(x.shape, 'float32')
    for u, v, i in P: d = u * u + v * v; n = d < d1; d1 = np.where(n, d, d1); bx = np.where(n, u, bx); by = np.where(n, v, by); bi = np.where(n, i, bi)
    e = np.full(x.shape, 9., 'float32')
    for u, v, i in P: du, dv = u - bx, v - by; l = np.hypot(du, dv); e = np.where(l > 1e-3, np.minimum(e, ((bx + u) * .5 * du + (by + v) * .5 * dv) / np.maximum(l, 1e-3)), e)
    return e, bi, -bx, -by
def light(H, ppt, k=1.):
    """Lit from the upper left: 1 on the flat."""
    gy, gx = np.gradient(H); n = 1 / np.sqrt(1 + (gx * ppt * k) ** 2 + (gy * ppt * k) ** 2); return np.clip((.52 * gx * ppt * k + .42 * gy * ppt * k + .74) * n / .74, 0, 2.2)
LOOK = {
 'a': dict(deep=C(62, 120, 186), pale=C(126, 182, 222), salt=C(236, 242, 246), shade=C(150, 178, 204), cloud=C(252, 252, 253), under=C(158, 178, 210), wet=1., cell=1.55, edge=.055, high=.06, brine=(C(18, 86, 118), C(70, 190, 196)), soil=(C(176, 142, 98), C(134, 100, 66), C(206, 178, 132)), rut=C(66, 108, 146)),
 'b': dict(deep=C(222, 228, 234), pale=C(240, 242, 242), salt=C(255, 254, 250), shade=C(150, 172, 206), cloud=C(255, 255, 255), under=C(226, 232, 240), wet=0., cell=1.35, edge=.085, high=.13, brine=(C(0, 92, 112), C(64, 206, 200)), soil=(C(122, 92, 74), C(86, 62, 52), C(158, 126, 100)), rut=C(150, 140, 132)),
 'c': dict(deep=C(158, 44, 62), pale=C(224, 112, 112), salt=C(252, 236, 230), shade=C(196, 120, 132), cloud=C(255, 214, 200), under=C(214, 110, 116), wet=.55, cell=1.15, edge=.10, high=.07, brine=(C(84, 10, 34), C(176, 38, 60)), soil=(C(150, 122, 100), C(108, 84, 72), C(190, 164, 136)), rut=C(112, 26, 48)),
}
def paint(v, x0, y0, w, h, ppt, st=None):
    K = LOOK[v]; nx, ny = int(round(w * ppt)), int(round(h * ppt)); X, Y = np.meshgrid(x0 + (np.arange(nx, dtype='float32') + .5) / ppt, y0 + (np.arange(ny, dtype='float32') + .5) / ppt); px = 1 / ppt; st = st or {}
    fld = lambda k: ndimage.map_coordinates(F[k], [np.clip(Y * 8, 0, 576), np.clip(X * 8, 0, 384)], order=1)
    n1, n2 = fbm(X * 1.7, Y * 1.7, 31, 5), fbm(X * 5.3, Y * 5.3, 41, 4); firm = fld(0) + (n1 - .5) * .9 + (n2 - .5) * .28; eye = fld(1) + (n1 - .5) * .5 + (n2 - .5) * .12
    # ---- the crust: big plates with raised edges, finer cracks in them, crumbs of salt
    wx, wy = (fbm(X * .9, Y * .9, 51, 3) - .5) * .8, (fbm(X * .9, Y * .9, 57, 3) - .5) * .8; e, cid, ux, uy = cells((X + wx) / K['cell'], (Y + wy) / K['cell'], 7); e = e * K['cell']; e2, cid2, _, _ = cells((X + wx * .6) / .42, (Y + wy * .6) / .42, 9, .8); e2 = e2 * .42
    big, dry = fbm(X / 7.5, Y / 7.5, 61, 4), fbm(X / 3.4, Y / 3.4, 71, 4); grain = vn(X * 21, Y * 21, 81) * .5 + vn(X * 47, Y * 47, 82) * .5; rough = ss(.36, .62, dry) if v != 'b' else np.ones_like(dry) * .9
    wid = K['edge'] * (.55 + .9 * n2) * (.35 + .75 * rough); rim = 1 - ss(wid * .35, wid * 1.25, e); rim2 = (1 - ss(.006, .030, e2)) * rough * ss(.42, .62, fbm(X * .8, Y * .8, 91, 3))
    near_e = 1 - ss(0, .42, e); H = K['high'] * rim * (.7 + .6 * grain) + .012 * rim2 + .012 * grain * rough + K['high'] * .35 * near_e * rough + (.03 * (cid - .5) if v == 'b' else 0)
    lit = light(ndimage.gaussian_filter(H, .6), ppt)
    # water over it, with the sky in it
    sky = mix(K['deep'], K['pale'], ss(.30, .72, big)); puff = lambda u, v: fbm(u / 6.4 + 3, v / 4.6 + 7, 101, 3, .5) * .74 + .30 * (1 - np.abs(fbm(u / 1.9, v / 1.6, 107, 4, .55) * 2 - 1)); cl = puff(X, Y); cl0 = puff(X - .45, Y - .5); cm = ss(.592, .690, cl); ck = np.clip((cl0 - cl) * -6.5 + .66 - .5 * ss(.62, .80, cl) * 0, 0, 1); cloud = mix(K['under'], K['cloud'], ck)
    sky = mix(sky, cloud, cm * (.88 if v == 'a' else .34 if v == 'c' else 0))
    if v != 'b': # (the Ring: a sheaf of thin bright lines right across the sky)
        q = (X * .50 + (Y - 36) * .866) - .006 * (X * .866 - (Y - 36) * .5) ** 2 + 3; band = np.exp(-(q / 2.3) ** 2); fine = ss(.35, .9, vn(q * 7.0, q * 0 + 3, 111)) * .8 + .6 * ss(.35, .8, vn(q * 19., q * 0 + 9, 112)); gap = 1 - .8 * np.exp(-((q - .55) / .16) ** 2); sky = mix(sky, C(255, 250, 238) if v == 'a' else C(255, 220, 196), np.clip(band * fine * gap * (.80 if v == 'a' else .42), 0, 1) * (1 - .75 * cm))
    saltc = mix(K['salt'], K['shade'], .28 * (1 - grain) + .20 * ss(.5, .8, n1)); 
    if v == 'a': under = .06 + .26 * rough * (1 - .5 * cm); col = mix(sky, saltc, np.clip(under * (.7 + .6 * n2), 0, 1)); show = np.clip(rim * 1.15 + rim2 * .55, 0, 1); col = mix(col, saltc * 1.03, show); wet = 1 - show
    elif v == 'c': raft = ss(.50, .60, fbm(X / 2.6, Y / 2.6, 121, 5) + (cid - .5) * .30) * ss(.02, .07, e); col = mix(sky, C(255, 190, 176), .12 * n2); show = np.clip(rim * 1.2 + rim2 * .8 + raft * (.80 + .3 * grain), 0, 1); col = mix(col, saltc, show); H = H + .035 * raft; lit = light(ndimage.gaussian_filter(H, .7), ppt); wet = 1 - show
    else: col = mix(K['deep'], K['pale'], ss(.3, .7, big + (cid - .5) * .35)); col = mix(col, K['salt'], np.clip(rim + .35 * near_e, 0, 1)); col = col * (.94 + .10 * grain)[..., None]; wet = np.zeros_like(big)
    sh = mix(K['shade'] / np.maximum(K['salt'], .01), np.ones(3, 'float32'), np.clip((lit - .35) / .65, 0, 1)); k = (1 - wet * .75); col = col * mix(np.ones(3, 'float32'), sh, k * (1. if v == 'b' else .85)); col = col + (np.clip(lit - 1, 0, 1) * .22 * k)[..., None]
    # ---- trails, worn crust and holes
    H2 = np.zeros_like(X)
    for tr in st.get('trails', []):
        P = np.array(tr['p'], float); a = np.linspace(tr.get('a0', 1), tr.get('a1', 1), len(P)); gw = tr.get('g', .17); cut = np.zeros_like(X); bank = np.zeros_like(X); s0 = 0
        for q in range(1, len(P)):
            (ax, ay), (bx, by) = P[q - 1], P[q]; l = np.hypot(bx - ax, by - ay); 
            if l < 1e-6: continue
            i0, i1 = np.searchsorted(X[0], [min(ax, bx) - .6, max(ax, bx) + .6]); j0, j1 = np.searchsorted(Y[:, 0], [min(ay, by) - .6, max(ay, by) + .6])
            if i0 >= i1 or j0 >= j1: s0 += l; continue
            sx, sy = X[j0:j1, i0:i1], Y[j0:j1, i0:i1]; dx, dy = (bx - ax) / l, (by - ay) / l; al = (sx - ax) * dx + (sy - ay) * dy; sd = -(sx - ax) * dy + (sy - ay) * dx; ok = ((al > -.02) & (al < l + .02)); tread = .86 + .14 * np.sin((s0 + al) * 40 + np.sign(sd) * 1.1); wob = (n2[j0:j1, i0:i1] - .5) * .11 + (grain[j0:j1, i0:i1] - .5) * .035
            t = (1 - ss(.020, .078, np.abs(np.abs(sd + wob) - gw))) * ok * tread * a[q] * (.45 + .75 * n1[j0:j1, i0:i1] + .3 * (grain[j0:j1, i0:i1] - .5)); bk = (1 - ss(.006, .045, np.abs(np.abs(np.abs(sd + wob * 1.3) - gw) - .085))) * ok * a[q] * ss(.38, .62, n2[j0:j1, i0:i1] * .6 + grain[j0:j1, i0:i1] * .5); cut[j0:j1, i0:i1] = np.maximum(cut[j0:j1, i0:i1], t); bank[j0:j1, i0:i1] = np.maximum(bank[j0:j1, i0:i1], bk); s0 += l
        on = ss(.0, -.35, firm); col = mix(col, K['rut'], np.clip(cut, 0, 1) * on * (.80 if v != 'b' else .70)); col = mix(col, K['salt'], bank * on * (.95 if v != 'b' else .6)); col = col * (1 - .10 * bank * on * (n2 < .45))[..., None]
    for x, y, r, k in st.get('worn', []):
        d = np.hypot(X - x, Y - y); m = ss(r, r * .35, d + (n1 - .5) * .7) * k; er, _, _, _ = cells((X + wx * .4) / .33, (Y + wy * .4) / .33, 19, .9); er *= .33; cr = (1 - ss(.008, .034 * (1 + k), er)) * m; col = mix(col, K['rut'] * .75, cr * .85); col = col * (1 - .16 * m)[..., None]
    for x, y, r, sd in st.get('holes', []):
        ang = np.arctan2(Y - y, X - x); kk = np.floor(ang / 6.2832 * 9 + 4.5); fr = (ang / 6.2832 * 9 + 4.5) % 1; hh = lambda q: vn((q % 9) * 7.31 + sd * 3.7, q * 0 + .5, 131); rr = r * (.84 + .30 * (hh(kk) * (1 - fr) + hh(kk + 1) * fr)) ; d = np.hypot(X - x, Y - y) - rr + (n2 - .5) * .07; m = ss(.02, -.02, d); b0, b1 = K['brine']; depth = ss(0, -.5, d); wc = mix(b1, b0, depth); shd = ss(.0, .26, (X - x) * -.6 + (Y - y) * -.6 - rr * .15); wc = wc * (1 - .45 * shd)[..., None]; rimw = (1 - ss(.0, .07, np.abs(d - .05))); col = mix(col, K['salt'], rimw * .8 * (d > 0)); col = mix(col, wc, m); col = col * (1 - .25 * ss(.45, .0, d) * (1 - m) * (n1 > .45))[..., None]
    # ---- open brine: steps of salt going down into it
    if (eye > -1.2).any():
        b0, b1 = K['brine']; st1 = ss(-.02, .02, eye); step = np.clip(eye / 1.35, 0, 1); lv = np.floor(step * 5 + n2 * .7) / 5 * .5 + step * .5; wc = mix(b1, b0, np.clip(lv * 1.15, 0, 1)); fr = (step * 5 + n2 * .7) % 1; wc = mix(wc, K['salt'], (1 - ss(.0, .16, fr)) * .42 * (1 - step)); ed = 1 - ss(.03, .20, np.abs(eye + .06)); L2 = light(-ndimage.gaussian_filter(np.clip(eye, -.2, .5) * .5 + n2 * .05, 1.2), ppt * .5); wc = wc * (.80 + .20 * L2)[..., None]
        wc = mix(wc, mix(K['deep'], K['cloud'], cm * .6) if v != 'b' else C(150, 214, 226), .16 * (1 - step)); col = mix(col, K['salt'], ed * .92); col = mix(col, wc, st1)
    # ---- firm ground: old rock and gravel, a white tide line round it
    s0, s1, s2 = K['soil']; g1, g2 = fbm(X * .55, Y * .55, 141, 4), fbm(X * 3.1, Y * 3.1, 151, 4); sc = mix(s0, s1, ss(.42, .66, g1)); sc = mix(sc, s2, .7 * ss(.52, .72, g2)); es, ids, _, _ = cells(X * 5.2, Y * 5.2, 23, .95); peb = (ids > .72) * ss(.03, .10, es) * (.4 + .6 * vn(X * 1.3, Y * 1.3, 161)); hs = .10 * np.clip(firm, 0, .55) / .55 * 1.6 + .030 * g2 + .016 * peb + .012 * grain; ls = light(ndimage.gaussian_filter(hs, .7), ppt); dune = .5 + .5 * np.sin((X * .8 + Y * 1.9 + 5 * fbm(X * .7, Y * .7, 171, 3)) * 5.); sc = sc * (.93 + .11 * dune)[..., None]; scr = ss(.60, .74, fbm(X * 2.3, Y * 2.3, 181, 4)) * ss(.35, .8, firm) * ss(.35, .6, vn(X * 13, Y * 13, 191)); sc = mix(sc, C(96, 104, 62), scr * .55); sc = mix(sc, s2 * 1.06, peb * .35) * (.52 + .50 * ls)[..., None]
    pow_ = ss(.62, .05, firm + (n2 - .5) * .5); sc = mix(sc, K['salt'] * (.86 + .16 * ls)[..., None], pow_ * .82); isl = ss(-.02, .03, firm); 
    shad = ss(-.55, 0, ndimage.shift(firm, (.18 * ppt, .22 * ppt), order=1, mode='nearest')) * (1 - isl); col = col * (1 - .20 * shad)[..., None]; surf = np.exp(-((firm + .16) / .07) ** 2); col = mix(col, K['salt'], surf * .7); col = mix(col, sc, isl)
    return np.clip(col, 0, 1), np.clip(wet * (1 - isl), 0, 1)
if __name__ == '__main__':
    v, a, out = sys.argv[1], [float(q) for q in sys.argv[2:7]], sys.argv[7]; st = json.load(open(sys.argv[8])) if len(sys.argv) > 8 else None
    c, w = paint(v, *a, st); im = (c * 255 + .5).astype('uint8'); Image.fromarray(im).save(out.replace('.rgba.png', '.rgb.png')); out.endswith('.rgba.png') and Image.fromarray(np.dstack([im, (w * 255).astype('uint8')]), 'RGBA').save(out)

"""The Salt Mirror's ground (js/salt-ui.js lays it over the sky): look a of drafts/salt/paint.py, cut into pieces that repeat.

wet-1..4, dry-1..4  the crust, 1152 px over 12 x 12 tiles, clear where the water shows the sky: thin plates under water, and thick
                    ones grown over with cracks and crumbs (the game goes from one to the other). Any of the four meets any other
soil                old rock and gravel, 1024 over 8 x 8; white: the salt at its edge, 512 over 4 x 4
sky, cloud          what the water shows: 512 and 2048 over 48 x 48; ring: the Ring across it, 140 x 18 tiles
crack-1..4          cracked crust, 3 x 3 tiles; brine-1..3: the water in a hole, 4 x 4 tiles for a hole 2 wide
trail-1..3          a robot's trail, a few robots' and an army's, 4 tiles long, 1, 1.6 and 2.4 wide

Run from renderer/:  SALT_OUT=<folder> python3 terrain/terrain_salt.py [names]
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
OUT = os.environ.get('SALT_OUT', 'out/salt'); os.makedirs(OUT, exist_ok=True)
C = lambda *v: np.array(v, 'float32') / 255
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
DEEP, PALE, SALT, SHADE, CLOUD, UNDER, RUT = C(62, 120, 186), C(126, 182, 222), C(236, 242, 246), C(150, 178, 204), C(252, 252, 253), C(158, 178, 210), C(66, 108, 146)
SOIL, BRINE, EDGE, HIGH = (C(176, 142, 98), C(134, 100, 66), C(206, 178, 132)), (C(18, 86, 118), C(70, 190, 196)), .055, .06


def mix(a, b, k):
    k = np.asarray(k, 'float32'); k = k[..., None] if k.ndim == 2 else k
    return a + (b - a) * k


def grid(w, h, q):
    return np.meshgrid((np.arange(round(w * q), dtype='float32') + .5) / q, (np.arange(round(h * q), dtype='float32') + .5) / q)


def noise(x, y, nx, ny, seed):
    """Value noise on nx by ny points that repeat; x, y in 0..1 across the picture."""
    L = np.random.default_rng(seed).uniform(0, 1, (ny, nx)).astype('float32'); x, y = x * nx, y * ny; i, j = np.floor(x).astype(int), np.floor(y).astype(int); f, g = x - i, y - j
    f = f * f * f * (f * (f * 6 - 15) + 10); g = g * g * g * (g * (g * 6 - 15) + 10); i0, i1, j0, j1 = i % nx, (i + 1) % nx, j % ny, (j + 1) % ny
    return (L[j0, i0] * (1 - f) + L[j0, i1] * f) * (1 - g) + (L[j1, i0] * (1 - f) + L[j1, i1] * f) * g


def fbm(x, y, nx, ny, seed, n=4, gain=.5):
    a, k, t = 0, .5, 0
    for o in range(n): a = a + k * noise(x + o * .137, y + o * .291, nx << o, ny << o, seed * 31 + o); t += k; k *= gain
    return a / t


def cells(X, Y, P, nx, ny, jit, jx, jy, ids):
    """How far each point is from the nearest edge between two cells (tiles), and its cell's own number."""
    cw, ch = P / nx, P / ny; cj = np.floor(Y / ch).astype(int); ci = np.floor(X / cw - .5 * (cj & 1)).astype(int); Q = []
    for b in range(-2, 3):
        for a in range(-2, 3):
            j, i = cj + b, ci + a; u, v = i % nx, j % ny; Q.append(((i + .5 + .5 * (j & 1) + (jx[v, u] - .5) * jit) * cw - X, (j + .5 + (jy[v, u] - .5) * jit) * ch - Y, ids[v, u]))
    d1 = np.full(X.shape, 99., 'float32'); bx = np.zeros(X.shape, 'float32'); by, bi = bx.copy(), bx.copy()
    for u, v, i in Q: d = u * u + v * v; n = d < d1; d1 = np.where(n, d, d1); bx = np.where(n, u, bx); by = np.where(n, v, by); bi = np.where(n, i, bi)
    e = np.full(X.shape, 9., 'float32')
    for u, v, i in Q: du, dv = u - bx, v - by; l = np.hypot(du, dv); e = np.where(l > 1e-3, np.minimum(e, ((bx + u) * .5 * du + (by + v) * .5 * dv) / np.maximum(l, 1e-3)), e)
    return e, bi


def light(H, q):
    """Lit from the upper left: 1 on the flat. (H repeats.)"""
    gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * .5 * q; gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * .5 * q
    return np.clip((.52 * gx + .42 * gy + .74) / np.sqrt(1 + gx * gx + gy * gy) / .74, 0, 2.2)


soft = lambda a, r: ndimage.gaussian_filter(a, r, mode='wrap')


def save(name, rgb, a=None):
    im = np.clip(rgb, 0, 1) if a is None else np.dstack([np.clip(rgb, 0, 1), np.clip(a, 0, 1)])
    Image.fromarray((im * 255 + .5).astype('uint8'), 'RGB' if a is None else 'RGBA').save(f'{OUT}/{name}.png')


def crust(k):
    """The four are one and the same along their edges, so any can lie beside any."""
    P, q, SS = 12, 96, 1; X, Y = grid(P, P, q); x, y = X / P, Y / P; w = ss(1.0, 3.2, np.minimum.reduce([X, P - X, Y, P - Y]))
    F = lambda nx, ny, seed, n=4, g=.5: fbm(x, y, nx, ny, seed, n, g) * (1 - w) + fbm(x, y, nx, ny, seed + 1000 * k, n, g) * w
    def plates(nx, ny, seed, jit, edge):
        A, B = np.random.default_rng(seed), np.random.default_rng(seed + 1000 * k); a, b = A.uniform(0, 1, (3, ny, nx)).astype('float32'), B.uniform(0, 1, (3, ny, nx)).astype('float32')
        i, j = np.meshgrid((np.arange(nx) + .75) * P / nx, (np.arange(ny) + .5) * P / ny); inner = np.minimum.reduce([i, P - i, j, P - j]) > edge; return np.where(inner, b, a)
    n1, n2 = F(20, 20, 31, 5), F(64, 64, 41, 4); grain = noise(x, y, 252, 252, 81) * .5 + noise(x, y, 564, 564, 82) * .5
    wx, wy = (F(11, 11, 51, 3) - .5) * .8, (F(11, 11, 57, 3) - .5) * .8
    e, cid = cells((X + wx) % P, (Y + wy) % P, P, 8, 10, .62, *plates(8, 10, 7, .62, 3.0)); e2, _ = cells((X + wx * .6) % P, (Y + wy * .6) % P, P, 28, 32, .8, *plates(28, 32, 9, .8, 1.4)); web = ss(.40, .60, F(10, 10, 91, 3))
    near = 1 - ss(0, .42, e)
    for name, rough in (('wet', .16), ('dry', .95)):
        wid = EDGE * (.55 + .9 * n2) * (.35 + .75 * rough); rim = 1 - ss(wid * .35, wid * 1.25, e); rim2 = (1 - ss(.006, .030, e2)) * rough * web
        H = HIGH * rim * (.7 + .6 * grain) + .012 * rim2 + .012 * grain * rough + HIGH * .35 * near * rough; lit = light(soft(H, .6), q)
        salt = mix(SALT, SHADE, .28 * (1 - grain) + .20 * ss(.5, .8, n1)); veil = np.clip((.06 + .26 * rough) * (.7 + .6 * n2), 0, 1); show = np.clip(rim * 1.15 + rim2 * .55, 0, 1); a = 1 - (1 - veil) * (1 - show)
        c = salt * (1 + .03 * show)[..., None]; hard = (.25 + .75 * show); sh = mix(SHADE / SALT, np.ones(3, 'float32'), np.clip((lit - .35) / .65, 0, 1)); m = mix(np.ones(3, 'float32'), sh, hard * .85)
        pm = c * a[..., None] * m + (np.clip(lit - 1, 0, 1) * .22 * hard)[..., None]; A = 1 - (1 - a) * m.mean(2); A = np.maximum(A, pm.max(2)); save(f'{name}-{k}', pm / np.maximum(A, 1e-3)[..., None], A)


def relief(P, q, seed):
    X, Y = grid(P, P, q); x, y = X / P, Y / P; g2 = fbm(x, y, 25, 25, 151 + seed, 4); grain = noise(x, y, 21 * P, 21 * P, 81) * .5 + noise(x, y, 47 * P, 47 * P, 82) * .5; nx, ny = round(5.2 * P), round(3 * P) * 2; r = np.random.default_rng(23 + seed).uniform(0, 1, (3, ny, nx)).astype('float32')
    es, ids = cells(X, Y, P, nx, ny, .95, *r); peb = (ids > .72) * ss(.03, .10, es * 5.2) * (.4 + .6 * noise(x, y, 10, 10, 161)); return x, y, g2, grain, peb


def soil():
    P, q = 8, 128; x, y, g2, grain, peb = relief(P, q, 0); s0, s1, s2 = SOIL
    ls = light(soft(.030 * g2 + .016 * peb + .012 * grain, .7), q); col = mix(s0, s1, .30 * ss(.35, .7, fbm(x, y, 9, 9, 141))); col = mix(col, s2, .7 * ss(.52, .72, g2))
    dune = .5 + .5 * np.sin((x * 5 + y * 12) * 6.28319 + 9 * fbm(x, y, 6, 6, 171, 3)); col = col * (.93 + .11 * dune)[..., None]
    scr = ss(.62, .76, fbm(x, y, 18, 18, 181, 4)) * ss(.35, .6, noise(x, y, 104, 104, 191)); col = mix(col, C(96, 104, 62), scr * .45); save('soil', mix(col, s2 * 1.06, peb * .35) * (.52 + .50 * ls)[..., None])


def white():
    P, q = 4, 128; X, Y = grid(P, P, q); x, y = X / P, Y / P; grain = noise(x, y, 84, 84, 281) * .5 + noise(x, y, 188, 188, 282) * .5; r = np.random.default_rng(71).uniform(0, 1, (3, 26, 23)).astype('float32'); e, ids = cells(X, Y, P, 23, 26, .95, *r)
    H = .05 * fbm(x, y, 9, 9, 261, 5) + .022 * ss(.0, .05, e) * ids + .014 * grain; ls = light(soft(H, .7), q); col = mix(SALT, SHADE, .20 * (1 - grain) + .16 * ss(.5, .75, fbm(x, y, 7, 7, 271, 4))); save('white', col * (.78 + .24 * ls)[..., None])


def sky():
    P = 48; X, Y = grid(P, P, 512 / P); save('sky', mix(DEEP, PALE, ss(.30, .72, fbm(X / P, Y / P, 6, 6, 61, 4))))
    q = 2048 / P; X, Y = grid(P, P, q); x, y = X / P, Y / P; cl = fbm(x, y, 8, 10, 101, 3) * .74 + .15 * fbm(x, y, 25, 30, 107, 5, .58) + .11 * (1 - np.abs(fbm(x, y, 22, 26, 113, 4, .5) * 2 - 1)); lo = float(np.quantile(cl, .62)); cl0 = np.roll(cl, (round(.5 * q), round(.45 * q)), (0, 1))
    save('cloud', mix(UNDER, CLOUD, np.clip((cl0 - cl) * -6.5 + .66, 0, 1)), ss(lo, lo + .085, cl) * .9)


def ring():
    W, H, w, h = 140, 18, 2560, 400; X, Y = np.meshgrid((np.arange(w) + .5) / w * W - W / 2, (np.arange(h) + .5) / h * H - H / 2); q = Y + 4 - .0018 * X * X; r = np.random.default_rng(111); L1, L2 = r.uniform(0, 1, 400), r.uniform(0, 1, 900)
    f = lambda L, u: np.interp(u, np.arange(len(L)), L); fine = ss(.35, .9, f(L1, q * 7 + 120)) * .8 + .6 * ss(.35, .8, f(L2, q * 19 + 300)); gap = 1 - .8 * np.exp(-((q - .55) / .16) ** 2)
    save('ring', np.broadcast_to(C(255, 250, 238), (h, w, 3)), np.clip(np.exp(-(q / 2.3) ** 2) * fine * gap * .8, 0, 1) * ss(70, 60, np.abs(X)))


def cracks():
    q = 96
    for k in (1, 2, 3, 4):
        X, Y = grid(3, 3, q); x, y = X / 3, Y / 3; n1, n2 = fbm(x, y, 5, 5, 300 + k, 5), fbm(x, y, 16, 16, 310 + k, 4); r = np.random.default_rng(320 + k).uniform(0, 1, (3, 10, 9)).astype('float32')
        er, _ = cells((X + (n1 - .5) * .3) % 3, (Y + (n2 - .5) * .12) % 3, 3, 9, 10, .9, *r); m = ss(1.35, .40, np.hypot(X - 1.5, Y - 1.5) + (n1 - .5) * .7); cr = (1 - ss(.010, .050, er + (n2 - .5) * .014)) * m * .9; lip = (1 - ss(.0, .022, np.abs(er - .055))) * m * .5
        a = 1 - (1 - cr) * (1 - .10 * m); col = mix(np.broadcast_to(RUT * .62, X.shape + (3,)), SALT, np.clip(lip * (1 - cr) / np.maximum(lip + a, .01), 0, 1)); save(f'crack-{k}', col, np.maximum(a, lip * .8))


def brine():
    q = 80
    for k in (1, 2, 3):
        X, Y = grid(4, 4, q); X, Y = X - 2, Y - 2; n2 = fbm(X / 4 + .5, Y / 4 + .5, 21, 21, 330 + k, 4); r = np.random.default_rng(340 + k).uniform(0, 1, 9); an = (np.arctan2(Y, X) / 6.2832 * 9 + 4.5) % 9; i = np.floor(an).astype(int) % 9; f = an - np.floor(an)
        rr = .84 + .30 * (r[i] * (1 - f) + r[(i + 1) % 9] * f); d = np.hypot(X, Y) - rr + (n2 - .5) * .07; c = mix(BRINE[1], BRINE[0], ss(0, -.5, d)); c = c * (1 - .42 * ss(-.35, .75, (X + Y) * -.6))[..., None]
        inside, rim, sh = ss(.02, -.02, d), (1 - ss(.0, .07, np.abs(d - .05))) * .85 * (d > 0), ss(.45, .0, d) * .22; a = np.maximum(np.maximum(inside, rim), sh); col = np.where((d > 0)[..., None], mix(np.broadcast_to(RUT * .6, c.shape), SALT, rim / np.maximum(np.maximum(rim, sh), 1e-3)), c); save(f'brine-{k}', mix(col, c, inside), a)


def trails():
    q, L = 96, 4
    for k, (tall, lanes) in enumerate(((1., ((0, 1.),)), (1.6, ((-.30, .75), (.02, 1.), (.31, .8))), (2.4, ((-.78, .55), (-.46, .85), (-.14, 1.), (.17, .95), (.49, .8), (.80, .5)))), 1):
        X, Y = grid(L, tall, q); Y = Y - tall / 2; x, y = X / L, (Y + 2) / 4; n1, n2 = fbm(x, y, 7, 7, 31, 5), fbm(x, y, 22, 22, 41, 4); grain = noise(x, y, 84, 84, 81) * .5 + noise(x, y, 188, 188, 82) * .5; cut = np.zeros(X.shape, 'float32'); bank = cut.copy()
        for s, (o, a) in enumerate(lanes):
            sd = Y - o - (noise(x, y * 0 + s * .13, 6, 6, 350 + s) - .5) * .10; wob = (n2 - .5) * .11 + (grain - .5) * .035; tread = .86 + .14 * np.sin(X * 2 * np.pi * 6 + np.sign(sd) * 1.1 + s)
            t = (1 - ss(.020, .078, np.abs(np.abs(sd + wob) - .17))) * tread * a * (.45 + .75 * n1 + .3 * (grain - .5)); b = (1 - ss(.006, .045, np.abs(np.abs(np.abs(sd + wob * 1.3) - .17) - .085))) * a * ss(.38, .62, n2 * .6 + grain * .5); cut = np.maximum(cut, t); bank = np.maximum(bank, b)
        a1, a2 = np.clip(cut, 0, 1) * .8, bank * .95; A = 1 - (1 - a1) * (1 - a2); pm = RUT * (a1 * (1 - a2))[..., None] + SALT * a2[..., None]; save(f'trail-{k}', pm / np.maximum(A, 1e-3)[..., None], A)


if __name__ == '__main__':
    J = {**{f'crust{k}': (lambda k=k: crust(k)) for k in (1, 2, 3, 4)}, 'soil': soil, 'white': white, 'sky': sky, 'ring': ring, 'cracks': cracks, 'brine': brine, 'trails': trails}
    for n in sys.argv[1:] or J: J[n]()

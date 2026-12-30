"""The reef's animals (planned), seen from above, head to the right. python life.py name out.png [frame of 8]"""
import sys, math
src = open('reef.py').read().split('\nmain(*sys.argv')[0]; exec(src)
smooth = K.smooth; S = srgb; mix = lambda a, b, t: np.asarray(a) * (1 - np.asarray(t)[..., None]) + np.asarray(b) * np.asarray(t)[..., None]
li = lambda C: np.where(C <= .04045, C / 12.92, ((np.maximum(C, .04045) + .055) / 1.055) ** 2.4)
name, out = sys.argv[1:3]; ph = (float(sys.argv[3]) if len(sys.argv) > 3 else 0) / 8 * TAU
P = Parts(); R = np.random.default_rng(5); U = R.uniform
nz = lambda x, y, f, s, o=3: K.noise(np.asarray(x) * f, np.asarray(y) * f, 0, s, o)
cr = lambda T_, V, t: np.interp(t, T_, V)
def body(W, H, col, L=1., n=90, m=64, sway=lambda t: 0 * t, lift=lambda t: 0 * t, pw=1.):
    """W, H: [[t, half width], ...], smoothed; col(t, a, x, y): colour, a the angle round (pi/2 the back)."""
    from scipy.interpolate import PchipInterpolator as Q
    W, H = np.array(W, float), np.array(H, float); t, a = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, TAU, m), indexing='ij'); w, h = Q(W[:, 0], W[:, 1])(t), Q(H[:, 0], H[:, 1])(t); s = lambda v: np.sign(v) * np.abs(v) ** pw
    x = L * (.5 - t); y = w * s(np.cos(a)) + sway(t); z = h * s(np.sin(a)) + lift(t); P.grid(np.stack([x, y, z], -1), li(np.clip(col(t, a, x, y - sway(t)), 0, 1)))
def fin(root0, root1, tips, col, n=16, z=0., drop=0., sway=lambda t: 0 * t, L=1.):
    """A thin fin: from the root's line to an edge through the tips."""
    from scipy.interpolate import PchipInterpolator as Q
    tips = np.array(tips, float); k = np.linspace(0, 1, len(tips)); u, v = np.meshgrid(np.linspace(0, 1, 40), np.linspace(0, 1, n), indexing='ij'); E = np.stack([Q(k, tips[:, 0])(u), Q(k, tips[:, 1])(u)], -1); A = np.array(root0) * (1 - u[..., None]) + np.array(root1) * u[..., None]; X = A * (1 - v[..., None]) + E * v[..., None]; x, y = X[..., 0], X[..., 1]
    zz = z + drop * v ** 1.5; C = li(np.clip(col(u, v, x, y) * (1 - .20 * rays * (.5 + .5 * np.cos(u * 75)) * v ** .5)[..., None], 0, 1)); y = y + sway(.5 - x / L); P.grid(np.stack([x, y, zz], -1), C); P.grid(np.stack([x, y, zz - .006], -1)[::-1], C[::-1] * .8)
one = lambda c: (lambda u, v, x, y: np.broadcast_to(np.asarray(c), x.shape + (3,)))
def eyes(x, y, z, r, sway=0.):
    for q in (-1, 1): put(ball(r), x, q * y + sway, z, 1, '#101216', E_)
def ball(r):
    Q = Parts(); a, b = np.meshgrid(np.linspace(-1.57, 1.57, 14), np.linspace(0, TAU, 20), indexing='ij'); Q.grid(np.stack([r * np.cos(a) * np.cos(b), r * np.cos(a) * np.sin(b), r * np.sin(a)], -1), 1.); return Q.mesh('eye')
K.clean(); E_ = coat('eye', .1, .9); SK = coat('skin', .42, .45, .0015, 40.); soft_ = coat('thin', .5, .3)
wide, high = 1.3, 1.3; rays = 1. if name in ('clown', 'bluetang', 'yellowtang', 'parrot', 'angel', 'anthias') else .15
if name == 'turtle':
    def shell(t, a, x, y):
        pts = [(.27 - .135 * i, 0) for i in range(5)] + [(.21 - .135 * i, s * (.155 - .012 * abs(i - 1.3))) for i in range(4) for s in (-1, 1)] + [(.36 * math.cos(q), .29 * math.sin(q)) for q in np.linspace(0, TAU, 23)[:-1]]; D = np.stack([np.hypot(x - p, (y - q) * 1.02) - (0 if i < 13 else .03) for i, (p, q) in enumerate(pts)]); D.sort(0); g = smooth(.004, .022, D[1] - D[0]); ray = nz(np.arctan2(y, x + .02) * 6, D[0] * 9, 1.6, 4)
        c = mix(S('#6b4a22'), S('#b98a3e'), smooth(.3, .7, ray)); c = mix(c, S('#3a4a24'), .45 * smooth(.35, .7, nz(x, y, 7, 8))); return mix(S('#e2cf96'), c, g)
    body([[0, .02], [.08, .15], [.3, .275], [.55, .275], [.8, .17], [1, .02]], [[0, .01], [.15, .09], [.45, .16], [.8, .08], [1, .01]], shell, L=.78, n=150, m=150)
    skin_ = lambda x, y, s=17: (lambda D: mix(S('#e8dcae'), S('#5c6a3a'), D))(smooth(.05, .16, np.abs(nz(x, y, s, 9, 2) - .5) * 2))
    f = lambda u, v, x, y: mix(skin_(x, y, 24), S('#4a5a34'), v * .25); b = .5 + .5 * math.sin(ph); q = .20 * b
    for s in (-1, 1):
        fin((.27, s * .19), (.13, s * .23), [(.36 - q * .8, s * .36), (.30 - q * 1.2, s * .53), (.12 - q * 1.6, s * (.66 - q * .3)), (.06 - q, s * .55), (.10 - q * .4, s * .36)], f, z=-.02, drop=.12 * math.cos(ph)); fin((-.25, s * .14), (-.31, s * .08), [(-.27, s * .24), (-.38, s * .30), (-.47, s * .24), (-.40, s * .12)], f, z=-.02)
    k = Parts(); P0 = P; P = k; body([[0, .02], [.2, .065], [.55, .085], [.8, .06], [1, .05]], [[0, .02], [.3, .06], [.6, .075], [1, .04]], lambda t, a, x, y: skin_(x, y, 20), L=.27, m=50)
    for V, F, C in zip(k.V, k.F, k.C): P0.add(V + [.47, 0, 0], F - F.min(), C)
    P = P0; eyes(.545, .062, .03, .016)
elif name == 'manta':
    fl = .22 * math.sin(ph); n, m = 80, 121; v, t = np.meshgrid(np.linspace(-1, 1, m), np.linspace(0, 1, n), indexing='xy'); av = np.abs(v); lead = .24 - .30 * av ** 1.7 + .03 * np.cos(v * 6) * (1 - av); trail = -.20 - .015 * av + .16 * np.sin(np.clip(av, 0, 1) * math.pi) ** 1.5 * .75 + (-.01); trail = np.minimum(trail, lead - .004); x = lead * (1 - t) + trail * t; x = (x + .16) * (1 - .97 * smooth(.62, 1., av)) - .16 - .10 * smooth(.62, 1., av); y = v * .62; th = .085 * np.exp(-(av / .22) ** 2) * np.sin(np.pi * np.clip(t, 0, 1)) ** .7 + .012 * np.sin(np.pi * t); z = fl * av ** 1.8 + th
    sh = smooth(.052, .020, np.hypot((x - .075 + .22 * (np.abs(y) - .12)) * 1.25, (np.abs(y) - .145) * .55)) * smooth(.02, .05, np.abs(y)); c = mix(S('#27333f'), S('#141b24'), smooth(.3, .7, nz(x, y, 5, 3))); c = mix(c, S('#dfe6e6'), sh); c = mix(c, S('#8a979c'), .7 * smooth(.93, 1., av)); P.grid(np.stack([x, y, z], -1), li(np.clip(c, 0, 1))); P.grid(np.stack([x, y, z - 2 * th], -1)[::-1], .5)
    for s in (-1, 1): fin((.235, s * .045), (.225, s * .115), [(.33, s * .035), (.36, s * .055), (.335, s * .085), (.27, s * .12)], one(S('#1b242e')), z=.01)
    P.tube([[-.19, 0, .02], [-.4, .02 * math.sin(ph), .01], [-.62, .05 * math.sin(ph + 1), 0]], [.014, .007, .002], li(S('#1b242e')), li(S('#1b242e'))); eyes(.235, .125, .01, .013); wide = 1.45
elif name in ('shark', 'whale', 'dolphin'):
    sw = (lambda t: .05 * np.sin(ph - t * 4.2) * t ** 1.6) if name != 'dolphin' else (lambda t: 0 * t); lf = (lambda t: .05 * np.sin(ph - t * 4) * t ** 1.6) if name == 'dolphin' else (lambda t: 0 * t)
    if name == 'shark':
        col = lambda t, a, x, y: mix(mix(S('#8f887a'), S('#6d685e'), smooth(.35, .65, nz(x, y, 9, 4))), S('#ece6d6'), smooth(.25, -.2, np.sin(a))); tip = lambda u, v, x, y: mix(S('#7f796c'), S('#17181a'), smooth(.66, .82, v)); wd = [[0, .012], [.06, .045], [.2, .078], [.4, .08], [.65, .05], [.86, .018], [1, .008]]
    elif name == 'dolphin': col = lambda t, a, x, y: mix(mix(S('#5d7182'), S('#7f94a2'), smooth(.55, .15, np.abs(y) * 12)), S('#cfd9dc'), smooth(.45, -.1, np.sin(a))); tip = one(S('#4d6070')); wd = [[0, .012], [.05, .022], [.10, .028], [.14, .062], [.25, .085], [.45, .09], [.7, .05], [.9, .016], [1, .01]]
    else:
        def col(t, a, x, y):
            c = mix(S('#3c5566'), S('#2c4252'), smooth(.3, .7, nz(x, y, 5, 4))); i, j = x / .034, (y + 0 * x) / .034; ii = np.round(i); jj = np.round(j - .5 * (ii % 2)) + .5 * (ii % 2); rr = .26 + .10 * np.sin(ii * 12.9 + jj * 78.2); d = np.hypot(i - ii + .16 * np.sin(ii * 5.1 + jj * 3.3), j - jj + .16 * np.cos(ii * 2.7 + jj * 6.1)); c = mix(c, S('#e6efe8'), .9 * smooth(rr + .05, rr - .06, d)); c = mix(c, S('#9db4ba'), .5 * smooth(.09, .03, np.abs(i - ii + .5 - np.round(i - ii + .5))) * (t > .2)); return mix(c, S('#dfe8e4'), smooth(.1, -.3, np.sin(a)))
        def tip(u, v, x, y): i, j = x / .034, y / .034; d = np.hypot(i - np.round(i), j - np.round(j)); return mix(S('#33495a'), S('#dfe8e4'), .9 * smooth(.30, .2, d))
        wd = [[0, .035], [.012, .072], [.035, .098], [.12, .117], [.3, .115], [.5, .095], [.72, .05], [.9, .02], [1, .01]]
    body(wd, [[t, h * (.85 if name != 'whale' else .75)] for t, h in wd], col, sway=sw, lift=lf, n=160, m=90, pw=.9)
    k = {'shark': 1., 'dolphin': .72, 'whale': 1.05}[name]
    for s in (-1, 1): fin((.18, s * .06), (.07, s * .06), [(.15, s * (.06 + .12 * k)), (.06, s * (.06 + .21 * k)), (.02, s * (.06 + .17 * k)), (.055, s * .10)], tip, z=-.01, sway=sw); (fin((-.18, s * .03), (-.23, s * .03), [(-.21, s * .085), (-.26, s * .095), (-.25, s * .04)], tip, z=-.01, sway=sw) if name != 'dolphin' else 0)
    fin((.02, 0), (-.09, 0), [(-.02, .012), (-.085, .028 if name != 'whale' else .02), (-.12, .012), (-.11, 0)], lambda u, v, x, y: tip(u, v, x, y) * .85, z=.075, drop=.05, sway=sw); fin((.02, 0), (-.09, 0), [(-.02, -.006), (-.085, -.008), (-.12, -.004), (-.11, 0)], lambda u, v, x, y: tip(u, v, x, y) * .75, z=.075, drop=.05, sway=sw)
    if name == 'dolphin':
        for s in (-1, 1): fin((-.46, 0), (-.50, 0), [(-.50, s * .06), (-.57, s * .135), (-.575, s * .08), (-.545, 0)], tip, z=float(lf(np.array(1.))))
    else: e_ = float(.05 * math.sin(ph - 4.8)) * 1.6; fin((-.45, float(sw(np.array(.95)))), (-.5, float(sw(np.array(1.)))), [(-.52, .012 + e_), (-.62, .035 + e_ * 1.6), (-.60, .012 + e_ * 1.4), (-.53, -.012 + e_)], lambda u, v, x, y: tip(u, v * .9, x, y), z=.02, drop=.04)
    eyes({'shark': .43, 'dolphin': .36, 'whale': .44}[name], {'shark': .047, 'dolphin': .066, 'whale': .102}[name], .01, .010 if name != 'whale' else .008); high = .8; wide = 1.4
elif name in ('clown', 'bluetang', 'yellowtang', 'parrot', 'angel', 'anthias'):
    roll = math.radians(58); sw = lambda t: .06 * np.sin(ph - t * 4) * t ** 1.5
    def pat(x, y):  # x along (head +.5), y up the flank -1..1
        n = nz(x, y, 6, 3)
        if name == 'clown': c = mix(S('#f07a1c'), S('#ffa23a'), smooth(-.2, -.9, y)); [c := mix(mix(c, S('#141414'), smooth(w + .028, w + .016, np.abs(x - q - .03 * np.cos(y * 2)))), S('#fbf7ee'), smooth(w + .008, w - .004, np.abs(x - q - .03 * np.cos(y * 2)))) for q, w in ((.27, .04), (-.02, .055), (-.33, .028))]; return c
        if name == 'bluetang': c = mix(S('#1f4fd8'), S('#3b7bf0'), smooth(.4, -.8, y)); d = smooth(.10, .04, np.abs(np.hypot((x + .02) / 1.9, (y - .25) * .30) - .14)); c = mix(c, S('#0c1230'), np.maximum(d, smooth(.55, .8, y) * (x < .3)) * .95); return mix(c, S('#ffd21f'), smooth(-.40, -.46, x))
        if name == 'yellowtang': return mix(S('#ffd61c'), S('#ffe870'), smooth(.02, 0, np.abs(y)) * .6 + .2 * n)
        if name == 'parrot': i = np.cos(x * 60) * np.cos(y * 11 + (np.round(x * 19) % 2) * 3); c = mix(S('#1fae9c'), S('#e86aa0'), .75 * smooth(.35, .9, i)); c = mix(c, S('#f2c33a'), smooth(.26, .34, x) * smooth(.4, .6, n)); return mix(c, S('#2a7fe0'), smooth(-.36, -.44, x))
        if name == 'angel': s = smooth(-.1, .35, np.sin((y * 1.1 + x * 1.2) * 13)); c = mix(S('#1c3fa8'), S('#ffd440'), s); c = mix(c, S('#141a3a'), smooth(.05, .02, np.abs(x - .34)) ); return mix(c, S('#ffb52a'), smooth(-.38, -.42, x))
        return mix(S('#ff6a4a'), S('#d93f9a'), smooth(-.1, .7, y))
    hh = {'clown': .19, 'bluetang': .25, 'yellowtang': .30, 'parrot': .17, 'angel': .27, 'anthias': .15}[name]; Hh = [[0, .02], [.06, .4 * hh], [.2, .82 * hh], [.4, hh], [.62, .8 * hh], [.82, .32 * hh], [.92, .22 * hh], [1, .2 * hh]]; Hh[0][1] = .15 * hh
    from scipy.interpolate import PchipInterpolator as Q; hq = Q(*np.array(Hh).T); body([[t, max(.006, .42 * h * (1 - .5 * t))] for t, h in Hh], Hh, lambda t, a, x, y: pat(x, np.sin(a)) * (1 - .10 * smooth(.2, .9, np.cos(x * 95 + a * 9) * np.cos(x * 95 - a * 9)))[..., None] * (.78 + .22 * smooth(-1, .6, np.sin(a)))[..., None], sway=sw, L=.86)
    fc = lambda u, v, x, y: mix(pat(x * 0 - (.5 if name not in ('clown', 'anthias', 'yellowtang') else 0), 0 * x), S('#141414'), .8 * smooth(.86, .95, v) * (name in ('clown', 'angel')))
    def vfin(P0, P1, tips): # an upright fin, in x and z
        Q_ = Parts(); global P; keep = P; P = Q_; fin(P0, P1, tips, (lambda u, v, x, y: fc(u, v, x, y)) if P0[0] < -.3 else (lambda u, v, x, y: mix(pat(x, np.sign(y) * .9 + 0 * y), S('#141414'), .8 * smooth(.84, .95, v) * (name == 'clown')))); P = keep
        for V, F, C in zip(Q_.V, Q_.F, Q_.C): x, z, d = V.T; P.add(np.stack([x, sw(.5 - x / .86) + d, z], -1), F - F.min(), C)
    e = .43; tail = {'clown': [(-.50, .10), (-.57, .11), (-.60, 0), (-.57, -.11), (-.50, -.10)], 'anthias': [(-.55, .13), (-.70, .20), (-.52, 0), (-.70, -.20), (-.55, -.13)]}.get(name, [(-.52, .13), (-.62, .19), (-.56, 0), (-.62, -.19), (-.52, -.13)]); vfin((-.40, .3 * hh), (-.40, -.3 * hh), tail)
    f_ = {'yellowtang': .16, 'angel': .15, 'bluetang': .09}.get(name, .075); g = lambda x: float(hq(.5 - x / .86)); vfin((.16, g(.16) * .9), (-.34, g(-.34) * .8), [(.08, g(.08) + f_ * .8), (-.10, g(-.1) + f_), (-.28, g(-.28) + f_ * 1.1), (-.38, g(-.36) + .02)]); vfin((.02, -g(.02) * .9), (-.34, -g(-.34) * .8), [(-.04, -g(-.04) - f_ * .7), (-.16, -g(-.16) - f_), (-.28, -g(-.28) - f_), (-.38, -g(-.36) - .02)])
    fin((.12, .06), (.06, .06), [(.08, .16), (-.02, .20), (-.04, .12)], one(pat(np.zeros((1,)), np.zeros((1,)))[0]), z=.02, drop=.04); eyes(.31, .055 if hh < .2 else .062, .035, .020)
    A = np.array([[1, 0, 0], [0, math.cos(roll), -math.sin(roll)], [0, math.sin(roll), math.cos(roll)]]); P.V = [V @ A.T for V in P.V]
elif name == 'octopus':
    c0, c1 = li(S('#a8452e')), li(S('#e8a27a')); from scipy.interpolate import CubicSpline
    for q in range(8):
        a = math.pi + (q - 3.5) * .62; b = .35 * math.sin(ph + q * 1.7); pts = [[-.05, 0, .05]]
        for s in range(9): a += (.16 + .11 * s * (1 if q % 2 else -1) * .55) * (1 if q > 3 else -1) * .8 + b * .10; pts.append([pts[-1][0] + .075 * math.cos(a), pts[-1][1] + .075 * math.sin(a), .05 * (1 - s / 9)])
        t = np.linspace(0, 9, 60); C_ = CubicSpline(range(10), pts)(t); P.tube(C_, .045 * (1 - t / 9) ** .8 + .004, c0, c1, 12)
    body([[0, .02], [.15, .11], [.45, .155], [.75, .10], [1, .07]], [[0, .02], [.2, .11], [.5, .14], [1, .07]], lambda t, a, x, y: mix(mix(S('#a8452e'), S('#d97a52'), smooth(.35, .65, nz(x, y, 12, 3))), S('#f0c49a'), .7 * smooth(.62, .7, nz(x, y, 24, 7))), L=.44); P.V[-1][:, 0] += .17; eyes(-.0, .085, .10, .020)
elif name == 'clam':
    body([[0, .01], [.5, .03], [1, .01]], [[0, .01], [1, .01]], lambda t, a, x, y: np.zeros(x.shape + (3,)) + .06, L=.74, lift=lambda t: .2 + 0 * t)
    for s in (-1, 1):
        a, r = np.meshgrid(np.linspace(0, math.pi, 90), np.linspace(0, 1, 16), indexing='ij'); w = 1 + .10 * np.sin(a * 11); x = .42 * np.cos(a) * (.6 + .4 * r) * w; y = s * (.02 + .30 * np.sin(a) * r * w); P.grid(np.stack([x, y, .22 - .30 * r ** 2 + .03 * np.sin(a * 11) * r], -1)[::s], li(mix(S('#cfc3a4'), S('#8f8a72'), smooth(.3, .7, nz(x, y, 14, 3)))))
        x = .39 * np.cos(a) * (1 - .10 * (1 - r)) ; y = s * (.010 + (.06 + .10 * np.sin(a)) * np.sin(a) ** .4 * r * (1 + .22 * np.sin(a * 22))); d = nz(x, y, 34, 5); P.grid(np.stack([x, y, .25 + .02 * np.sin(a * 11) - .05 * r], -1)[::s], li(mix(mix(S('#1a56d8'), S('#27d0c8'), smooth(.4, .62, d)), S('#6a2fc0'), smooth(.75, 1, r)))
        )
    q = .34 + .33 * (1 + math.cos(ph)); P.V = [V * [1, q, 1] for V in P.V]  # (open at 0, shut at 4)
elif name == 'crab':
    body([[0, .10], [.25, .27], [.55, .30], [.85, .20], [1, .10]], [[0, .03], [.4, .11], [.8, .09], [1, .02]], lambda t, a, x, y: mix(mix(S('#d8502c'), S('#f08a4a'), smooth(.35, .65, nz(x, y, 11, 3))), S('#ffe0b8'), .8 * smooth(.64, .72, nz(x, y, 22, 6))), L=.40, pw=.85); c0, c1 = li(S('#d2542e')), li(S('#f7b27a')); eyes(.215, .07, .06, .022)
    for s in (-1, 1):
        for q in range(4): w = .055 * math.sin(ph + q * 1.57 + (s > 0) * math.pi); x = .09 - q * .085; e = .07 - q * .095; P.tube([[x, s * .22, 0], [x + e * .8 + w * .5, s * .36, .05], [x + e * 1.7 + w, s * .52, -.05]], [.030, .024, .006], c0, c1)
        b = .02 * math.sin(ph * 1. + s); P.tube([[.13, s * .20, 0], [.24, s * .34, .03], [.36, s * (.27 + b), .03]], [.034, .036, .040], c0, c0)
        for k in (-1, 1): P.tube([[.35, s * (.27 + b), .03], [.43, s * (.27 + b) + k * .055, .04], [.51, s * (.27 + b) + k * .018, .03]], [.040, .034, .006], c0, c1)
elif name == 'jelly':
    t, a = np.meshgrid(np.linspace(0, 1, 60), np.linspace(0, TAU, 160), indexing='ij'); q = 1 + .06 * math.sin(ph); r = .30 * q * np.sin(t * 1.6) ; x, y = r * np.cos(a), r * np.sin(a); c = mix(S('#f7c9e2'), S('#d8589a'), smooth(.55, 1, t)); c = mix(c, S('#fff2f8'), .9 * smooth(.35, .9, np.sin(a * 8) * smooth(.1, .4, t) * smooth(1, .6, t))); c = mix(c, S('#b83a86'), .8 * smooth(.6, .9, np.sin(a * 16)) * (t > .8)); P.grid(np.stack([x, y, .24 * np.cos(t * 1.55)], -1), li(np.clip(c, 0, 1)))
    for k_ in range(26): b = k_ / 26 * TAU; l = U(.12, .32); P.tube([[.28 * math.cos(b), .28 * math.sin(b), 0], [.28 * math.cos(b) - l * .5, .28 * math.sin(b) + .03 * math.sin(ph + k_), -.05], [.28 * math.cos(b) - l * 1.1, .28 * math.sin(b) + .05 * math.sin(ph + k_ + 1), -.1]], [.007, .005, .002], li(S('#f2a6cc')), li(S('#fbe0ee')), 5)
me = P.mesh(name); put(me, 0, 0, 0, 1, '#ffffff', SK)
for o in bpy.data.objects: o.matrix_world = Matrix.Diagonal((1, 1, 1, 1)) @ o.matrix_world
def sun(d, e, col, a): l = bpy.data.lights.new('sun', 'SUN'); l.energy, l.color, l.angle = e, col, a; o = bpy.data.objects.new('sun', l); o.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o)
sun((-.5, .75, 1.5), 3.4, (1, .97, .9), .08); wo = bpy.data.worlds.new('w'); bpy.context.scene.world = wo; wo.use_nodes = True; bg = wo.node_tree.nodes['Background']; bg.inputs[0].default_value = (.62, .80, .92, 1); bg.inputs[1].default_value = .8
T.LEAN = math.radians(89.9); T.SL, T.CL = 1., .001; px = int(sys.argv[4]) if len(sys.argv) > 4 else 300; A = T.snap(round(wide * px), round(high * px), wide, (-.04 if wide > 1.35 else 0, 0), int(sys.argv[5]) if len(sys.argv) > 5 else 48, 1, 0); A.save(out); print(name, flush=True)

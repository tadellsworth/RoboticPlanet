"""The Sunlit Reef (planned): coral, sand and shallow water. python reef.py scene.json out  -> out.npz (colour without water, height)
Tiles: x right, game y down, z up. The reef's top is at TOP; low water stands at LOW, high water at HIGH."""
import sys, os, math, json, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import numpy as np
from scipy import ndimage
import bpy
from mathutils import Matrix, Vector
import town as T, kit as K
T.LEAN = math.radians(57); T.SL, T.CL = math.sin(T.LEAN), math.cos(T.LEAN); SL, CL = T.SL, T.CL
TOP = 1.02
TAU = 2 * math.pi
LOOKS = dict(
    a=dict(sand='#e6d9b8', sand2='#cfc09a', rock='#a08d74', rock2='#6f6a5c', sun=4.4, hue=(1, .97, .9), sundir=(-.8, .55, 1.6), sky=(.62, .78, .95), grass='#5f8f3a',
           coral=dict(brain=['#d9b24a', '#8fae5a', '#c98a5a'], table=['#c77fb4', '#d8a06a', '#7f8fd0', '#d3738a'], stag=['#f0a04a', '#e8c65a', '#5f8fe0', '#e77fa8'], tube=['#a05fd0', '#e9c23e', '#e0643c'], fan=['#b84fc0', '#e0506a', '#e8a23a'], lump=['#b9a24e', '#7f9a62', '#c57f6a', '#9c86b8'], leaf=['#e2965a', '#b98ad0', '#8fb06a'], anem=['#f0c9d8', '#9fe0c0'])),
    b=dict(sand='#d9b27a', sand2='#b88c56', rock='#8c6e52', rock2='#5e4a3a', sun=4.2, hue=(1, .80, .52), sundir=(-1.7, .5, 1.0), sky=(.62, .60, .78), grass='#6e8a2e',
           coral=dict(brain=['#c78a3a', '#a89040'], table=['#a05a8a', '#c8743c', '#8a5aa8'], stag=['#e88a34', '#d85a3c', '#a868c0'], tube=['#8a4ab8', '#e0a830'], fan=['#9a3f9a', '#d04a3a'], lump=['#a8803c', '#8a6a7a', '#b06040'], leaf=['#c87a3c', '#8f5f9f'], anem=['#f0c090'])),
    c=dict(sand='#3a3a3c', sand2='#28292c', rock='#4a4442', rock2='#2a2726', sun=4.6, hue=(1, .97, .92), sundir=(-.8, .55, 1.6), sky=(.62, .80, .92), grass='#3f8a4a',
           coral=dict(brain=['#d8503a', '#e0a040'], table=['#e0483c', '#f08a3a', '#d83a6a'], stag=['#f2c23c', '#f06a34', '#f4f0e0'], tube=['#f0b030', '#e84a30'], fan=['#e02a3a', '#f07a2a'], lump=['#c8503a', '#d88a40', '#a83a50'], leaf=['#e8703a', '#d8c050'], anem=['#f4e8d0'])))


def srgb(c): return np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def coat(name, rough=.75, spec=.25, bump=.0, grain=30., glow=0.):
    M = K.Mat(name); p = M.n('BsdfPrincipled'); v = M.n('VertexColor', layer_name='Col'); oi = M.n('ObjectInfo'); mx = M.n('Mix', data_type='RGBA'); mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1.
    M.l(v.outputs[0], mx.inputs[6]); M.l(oi.outputs['Color'], mx.inputs[7]); M.l(mx.outputs[2], p.inputs['Base Color']); p.inputs['Roughness'].default_value = rough; p.inputs['Specular IOR Level'].default_value = spec
    if glow: M.l(mx.outputs[2], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = glow
    if bump: tc = M.n('NewGeometry'); nz = M.n('TexNoise'); nz.inputs['Scale'].default_value, nz.inputs['Detail'].default_value = grain, 8; M.l(tc.outputs['Position'], nz.inputs['Vector']); b = M.n('Bump'); b.inputs['Distance'].default_value = bump; b.inputs['Strength'].default_value = .8; M.l(nz.outputs[0], b.inputs['Height']); M.l(b.outputs[0], p.inputs['Normal'])
    M.l(p.outputs[0], M.out.inputs[0]); return M


class Parts:
    """Pieces of one coral, made into one mesh."""
    def __init__(s): s.V, s.F, s.C, s.n = [], [], [], 0
    def add(s, V, F, c): V = np.asarray(V, float); s.V.append(V); s.F.append(np.asarray(F) + s.n); s.C.append(np.broadcast_to(np.asarray(c, float), (len(V), 3)).copy()); s.n += len(V)
    def grid(s, P, c):  # an n by m sheet of points
        n, m = P.shape[:2]; i = np.arange((n - 1) * (m - 1)); a = i // (m - 1) * m + i % (m - 1); s.add(P.reshape(-1, 3), np.stack([a, a + 1, a + m + 1, a + m], -1), c.reshape(-1, 3) if np.ndim(c) == 3 else c)
    def tube(s, P, R, c0, c1, k=7):
        P, R = np.asarray(P, float), np.asarray(R, float); d = np.gradient(P, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; u = np.cross(d, [.31, .2, .93]); u /= np.linalg.norm(u, axis=1, keepdims=True) + 1e-9; w = np.cross(d, u); a = np.linspace(0, TAU, k + 1)
        G = P[:, None] + R[:, None, None] * (np.cos(a)[None, :, None] * u[:, None] + np.sin(a)[None, :, None] * w[:, None]); t = np.linspace(0, 1, len(P))[:, None, None] ** 1.6; s.grid(G, np.broadcast_to(np.array(c0) * (1 - t) + np.array(c1) * t, G.shape))
    def mesh(s, name):
        V, C = np.concatenate(s.V), np.concatenate(s.C); quads = [f for f in s.F if f.shape[1] == 4]; F = np.concatenate(quads); me = bpy.data.meshes.new(name); me.from_pydata([], [], []); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(len(F)) * 4); me.polygons.foreach_set('loop_total', np.full(len(F), 4)); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); me.update(calc_edges=True)
        a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([C, np.ones((len(C), 1))], 1).ravel()); return me


def dome(P, r, squash, fn, n=70, m=110, low=-.25):
    e, a = np.meshgrid(np.linspace(low, math.pi / 2, n), np.linspace(0, TAU, m), indexing='ij'); D = np.stack([np.cos(e) * np.cos(a), np.cos(e) * np.sin(a), np.sin(e)], -1); d, c = fn(D); P.grid(D * (r * (1 + d))[..., None] * [1, 1, squash], c[..., None] * np.ones(3))


def corals(seed):
    """Pictures of every kind, in white and gray: each piece takes its own colour. All about 1 across."""
    R = np.random.default_rng(seed); U = R.uniform; out = {}
    N = lambda D, f, sd, o=4: K.noise(D[..., 0] * f, D[..., 1] * f, D[..., 2] * f, sd, o)
    def brain(k):
        P = Parts(); sd = 10 + k
        def fn(D):
            w = D + .16 * np.stack([N(D, 3.1, sd), N(D, 3.1, sd + 1), N(D, 3.1, sd + 2)], -1); g = np.abs(N(w, 8.5, sd + 3, 1) - .5) * 2; g = K.smooth(.0, .22, g); return .05 * g + .12 * (N(D, 1.6, sd + 4) - .5), .42 + .62 * g
        dome(P, .5, .72, fn, 130, 220); return P
    def lump(k):
        P = Parts()
        for q in range(7):
            a = U(0, TAU); d = .26 * (q > 0) * U(.7, 1.3); r = U(.2, .34); sd = 40 + 9 * k + q; Q = Parts(); dome(Q, r, U(.8, 1.15), lambda D: (.16 * (N(D, 2.6, sd) - .5) + .03 * N(D, 14, sd + 1, 2), .62 + .5 * N(D, 9, sd + 1, 2)), 40, 60)
            for V, F, C in zip(Q.V, Q.F, Q.C): P.add(V + [d * math.cos(a), d * math.sin(a), 0], F - F.min(), C)
        return P
    def table(k):
        P = Parts(); n, m = 26, 150; r, a = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, TAU, m), indexing='ij'); sd = 70 + k; D = np.stack([np.cos(a), np.sin(a), a * 0], -1); e = .5 * (1 + .34 * (N(D, 1.1, sd, 2) - .5) + .05 * (N(D, 6, sd + 1, 2) - .5)); rr = r * e; z = .30 + .10 * r ** 2 + .05 * (N(D * r[..., None], 4, sd + 2) - .5)
        rib = .5 + .5 * np.sin(a * 34 + 6 * N(D * r[..., None], 5, sd + 3)); c = (.50 + .34 * r + .14 * rib)[..., None] * np.ones(3); P.grid(np.stack([rr * np.cos(a), rr * np.sin(a), z], -1), c); P.grid(np.stack([rr * np.cos(a), rr * np.sin(a), z - .035 - .16 * (1 - r) ** 2], -1)[::-1], .4); P.tube([[0, 0, -.1], [.02, 0, .15], [0, 0, .3]], [.13, .08, .16], [.4] * 3, [.45] * 3)
        for _ in range(420):
            q, b = math.sqrt(U(0, 1)) * .97, U(0, TAU); E = np.interp(b, a[0], e[0]); x, y = q * E * math.cos(b), q * E * math.sin(b); zz = .30 + .10 * q * q; h = U(.03, .075); P.tube([[x, y, zz], [x + .02 * math.cos(b), y + .02 * math.sin(b), zz + h * .6], [x + .03 * math.cos(b), y + .03 * math.sin(b), zz + h]], [.014, .012, .005], [.62 + .2 * q] * 3, [1.25] * 3, 5)
        return P
    def stag(k):
        P = Parts()
        def grow(p, d, r, l, g):
            n = 5; Q = [p]
            for _ in range(n): d = d + R.normal(0, .13, 3); d[2] = max(d[2], -.1) + .05; d /= np.linalg.norm(d); p = p + d * l / n; Q.append(p)
            P.tube(Q, np.linspace(r, r * (.72 if g else .35), n + 1), [.5 + .12 * (3 - g)] * 3, [.66 + .14 * (3 - g) + (.3 if not g else 0)] * 3, 7)
            if g:
                for _ in range(3 if g > 1 else 2):
                    e = d + R.normal(0, .62, 3); e[2] = abs(e[2]) * .8 + .1; grow(p, e / np.linalg.norm(e), r * .74, l * U(.68, .9), g - 1)
        for q in range(7): a = q / 7 * TAU + U(-.3, .3); d = np.array([math.cos(a), math.sin(a), U(.45, 1.1)]); grow(np.array([.07 * math.cos(a), .07 * math.sin(a), -.05]), d / np.linalg.norm(d), .034, .19, 3)
        return P
    def tube(k):
        P = Parts()
        for q in range(9):
            a, d = U(0, TAU), .06 + .2 * math.sqrt(q / 9); x, y = d * math.cos(a), d * math.sin(a); h, r = U(.3, .72) * (1.15 - d), U(.055, .085); lx, ly = x * .7, y * .7; Z = np.linspace(0, 1, 9)
            P.tube([[x + lx * t * t, y + ly * t * t, h * t - .05] for t in Z], [r * (.75 + .4 * t + .05 * math.sin(t * 17 + q)) for t in Z], [.55] * 3, [1.] * 3, 14); tx, ty, tz, R1 = x + lx, y + ly, h - .05, r * 1.15; a_ = np.linspace(0, TAU, 15); P.grid(np.stack([np.stack([tx + rr * np.cos(a_), ty + rr * np.sin(a_), np.full(15, tz + dz)], -1) for rr, dz in ((R1, 0), (R1 * .8, .012), (R1 * .62, -.02), (R1 * .5, -.12), (.001, -.14))]), np.array([1.2, 1.1, .5, .10, .06])[:, None, None] * np.ones((5, 15, 3)))
        return P
    def fan(k):
        P = Parts(); yaw = U(-.5, .5)
        def grow(x, z, a, r, l, g):
            x1, z1 = x + math.sin(a) * l, z + math.cos(a) * l; bend = lambda x, z: [x, .12 * x * x + .10 * z + .02 * math.sin(9 * x), z]; P.tube([bend(x, z), bend((x + x1) / 2 + U(-.01, .01), (z + z1) / 2), bend(x1, z1)], [r, r * .9, r * .8], [.6 + .05 * (7 - g)] * 3, [.65 + .06 * (7 - g)] * 3, 5)
            if g: [grow(x1, z1, a * .93 + q * U(.18, .42), r * .76, l * U(.8, .95), g - 1) for q in (-1, 1)]
        grow(0, -.05, 0, .026, .14, 7); return P
    def leaf(k):
        P = Parts()
        for q in range(8):
            a0 = q * 2.4 + U(-.3, .3); r0 = .10 + .045 * q; n, m = 12, 40; t, a = np.meshgrid(np.linspace(0, 1, n), np.linspace(-1.15, 1.15, m), indexing='ij'); rr = r0 * (.3 + .9 * t) + .025 * t * np.sin(a * 11 + q); z = .10 + .30 * t ** .7 * (1 - .06 * q) + .03 * t * np.sin(a * 14 + 2 * q) - .02 * q; c = (.45 + .75 * t ** 2)[..., None] * np.ones(3); P.grid(np.stack([rr * np.cos(a + a0), rr * np.sin(a + a0), z], -1), c)
        return P
    def anem(k):
        P = Parts()
        for q in range(230):
            r, a = .26 * math.sqrt(U(0, 1)), U(0, TAU); x, y = r * math.cos(a), r * math.sin(a); l = U(.12, .2); w = [math.cos(a) * r * 1.2 + .25, math.sin(a) * r * 1.2, 0]; P.tube([[x, y, 0], [x + w[0] * l * .4, y + w[1] * l * .4, l * .75], [x + w[0] * l * 1.1, y + w[1] * l * 1.1, l]], [.013, .011, .012], [.55] * 3, [1.15] * 3, 5)
        return P
    def grass(k):
        P = Parts()
        for q in range(150):
            x, y = R.normal(0, .19, 2); h = U(.16, .42); b = U(.05, .22); a = U(-.5, .5); w = U(.010, .018); t = np.linspace(0, 1, 6); cx = x + b * t ** 2 * math.cos(a); cy = y + b * t ** 2 * math.sin(a); z = h * t - .02; W = w * (1 - t ** 3 * .85); P.grid(np.stack([np.stack([cx - W * .7, cy + W * .7, z], -1), np.stack([cx + W * .7, cy - W * .7, z], -1)], 1), np.repeat((.45 + .75 * t)[:, None, None], 2, 1) * np.ones(3) * U(.75, 1.15))
        return P
    def stone(k):
        P = Parts(); sd = 300 + k; dome(P, .5, U(.5, .8), lambda D: (.5 * (N(D, 1.5, sd) - .5) + .16 * (N(D, 5, sd + 1) - .5), .6 + .5 * N(D, 7, sd + 2)), 46, 70, -.6); return P
    def star(k):
        P = Parts(); a = np.linspace(0, TAU, 101); r = .2 * (.36 + .64 * (.5 + .5 * np.cos(a * 5)) ** 1.6); P.grid(np.stack([np.stack([f * r * np.cos(a), f * r * np.sin(a), np.full(101, z)], -1) for f, z in ((1, 0), (.8, .03), (.4, .05), (.001, .06))]), 1.); return P
    def shard(k):  # crystal
        P = Parts()
        for q in range(9): a, d = U(0, TAU), U(0, .26); h = U(.25, .7) * (1.2 - 2 * d); x, y = d * math.cos(a), d * math.sin(a); P.tube([[x, y, -.05], [x * 1.4, y * 1.4, h * .8], [x * 1.55, y * 1.55, h]], [.065, .055, .002], [.5] * 3, [1.3] * 3, 6)
        return P
    for name, n, f in (('brain', 3, brain), ('lump', 4, lump), ('table', 4, table), ('stag', 4, stag), ('tube', 3, tube), ('fan', 3, fan), ('leaf', 3, leaf), ('anem', 2, anem), ('grass', 4, grass), ('stone', 5, stone), ('star', 1, star), ('shard', 3, shard)): out[name] = [f(k).mesh(f'{name}{k}') for k in range(n)]
    return out


def field(c, X, Y):
    """How far inside a reef each spot is, in tiles (under 0: open floor). Reefs: { p: [[x, y], ...], w: half its width, gap: [[x, y, r], ...] }."""
    n1 = K.noise(X * .55, Y * .55, 0, 5, 4) - .5; n2 = K.noise(X * 1.9, Y * 1.9, 0, 6, 3) - .5; best = np.full(X.shape, -9.)
    for r in c['reefs']:
        P = np.array(r['p'], float); d = np.full(X.shape, 99.); W = np.full(X.shape, 0.); w = np.broadcast_to(r['w'], len(P)).astype(float)
        for (ax, ay), (bx, by), wa, wb in zip(P[:-1], P[1:], w[:-1], w[1:]):
            L = (bx - ax) ** 2 + (by - ay) ** 2 + 1e-9; t = np.clip(((X - ax) * (bx - ax) + (Y - ay) * (by - ay)) / L, 0, 1); q = np.hypot(X - ax - t * (bx - ax), Y - ay - t * (by - ay)); k = q - (wa + (wb - wa) * t) < d - W; d = np.where(k, q, d); W = np.where(k, wa + (wb - wa) * t, W)
        best = np.maximum(best, W - d + n1 * c.get('rough', 1.5) + n2 * .5)
    for gx, gy, gr in c.get('gaps', []): best = np.minimum(best, np.hypot(X - gx, Y - gy) - gr + n1 * .5)
    return best


def put(me, x, y, z, size, col, mat, yaw=0., tilt=(0, 0), tall=1.):
    if not me.materials: me.materials.append(mat.m)
    o = bpy.data.objects.new('o', me); M = Matrix.Translation((x, y / SL, z)) @ Matrix.Rotation(tilt[0], 4, 'X') @ Matrix.Rotation(tilt[1], 4, 'Y') @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Diagonal((size, size, size * tall, 1)); o.matrix_world = M; o.color = (*K.lin(col), 1); bpy.context.scene.collection.objects.link(o)


def main(js, out):
    t0 = time.time(); c = json.load(open(js)); L = LOOKS[c['v']]; K.clean(); R = np.random.default_rng(c.get('seed', 4)); U = R.uniform; x0, g0, w, h = c['reg']; res = c.get('res', .045); m = 1.6; dens = c.get('dens', 1.); big = c.get('big', 1.)
    X, G = np.meshgrid(np.arange(x0 - m, x0 + w + m, res), np.arange(g0 - m, g0 + h + m + 1, res)); f = field(c, X, G)
    n = lambda q, s, o=4: K.noise(X * q, G * q, 0, s, o)
    up = K.smooth(-.15, .55, f); ridge = np.abs(n(.9, 21) - .5) * 2; top = TOP + .16 * (n(1.3, 22) - .5) * 2 - .16 * K.smooth(.16, .0, ridge) - .10 * K.smooth(1.4, 2.6, f); foot = .16 * K.smooth(-1.6, .1, f)
    dune = .055 * np.sin(G * 1.1 + X * .35 + 3.5 * n(.22, 25)) + .30 * (n(.16, 26) - .5); rip = .020 * np.sin((G * .95 - X * .32) * 15 + 9 * n(.5, 27)) * K.smooth(.35, .65, n(.35, 28)); Z = dune * .6 + rip + foot + up * (top - foot) + (.10 * (n(4.5, 23) - .5) + .05 * (n(11, 24) - .5)) * K.smooth(-.6, .2, f)
    for a, b, r in c.get('flat', []): k = K.smooth(r + 1., r, np.hypot(X - a, G - b)); Z = Z * (1 - k)
    lin = lambda q: K.lin(q); s = K.smooth(.3, .7, n(.3, 31))[..., None]; sand = lin(L['sand']) * (1 - s) + lin(L['sand2']) * s; sand = sand * (.93 + .14 * n(30, 32, 2))[..., None]; r_ = K.smooth(.25, .75, n(1.7, 33))[..., None]; rock = lin(L['rock']) * (1 - r_) + lin(L['rock2']) * r_; pal = [lin(q) for v in L['coral'].values() for q in v]
    for i in range(7): k = K.smooth(.60, .72, n(1.15, 60 + i))[..., None] * .55; rock = rock * (1 - k) + pal[(i * 5 + 2) % len(pal)] * .8 * k
    q = K.smooth(-.45, .15, f + .5 * (n(3, 34) - .5))[..., None]; C = sand * (1 - q) + rock * q
    V = np.stack([X, -G / SL, Z], -1); P = Parts(); P.grid(V[::-1], C[::-1])
    if 'cut' in c: fv = f[::-1].ravel(); P.F[0] = P.F[0][fv[P.F[0]].max(1) > c['cut']]  # (pieces for the game: the sand left out, seen through)
    me = P.mesh('floor'); g = coat('floor', .9, .15, .012, 26.); me.materials.append(g.m); o = bpy.data.objects.new('floor', me); bpy.context.scene.collection.objects.link(o)
    at = lambda A, x, y: float(ndimage.map_coordinates(A, [[(y - g0 + m) / res], [(x - x0 + m) / res]], order=1, mode='nearest')[0])
    M = corals(3); soft, hard, glow = coat('soft', .6, .3), coat('hard', .8, .2, .006, 60.), coat('glow', .25, .6, glow=1.1); cl = L['coral']; pick = lambda a: a[R.integers(len(a))]; count = 0
    clear = lambda x, y: any(math.hypot(x - a, y - b) < r + .4 for a, b, r in c.get('flat', [])) or any(math.hypot(x - a, y - b) < r for a, b, r in c.get('gaps', []))
    ex = lambda q: K.noise(np.array(q[0] * .35), np.array(q[1] * .35), 0, q[2], 3)
    # coral: thick on the reef and its edge, a few heads on the sand
    N = int((w + 2 * m) * (h + 2 * m) * 15 * dens); XY = np.stack([U(x0 - m, x0 + w + m, N), U(g0 - m, g0 + h + m, N)], -1); Fv = ndimage.map_coordinates(f, [(XY[:, 1] - g0 + m) / res, (XY[:, 0] - x0 + m) / res], order=1, mode='nearest'); Zv = ndimage.map_coordinates(Z, [(XY[:, 1] - g0 + m) / res, (XY[:, 0] - x0 + m) / res], order=1, mode='nearest')
    for (x, y), F, z in zip(XY, Fv, Zv):
        if 'near' in c and not any(math.hypot(x - p, (y - q) * 1.1) < r for p, q, r in c['near']): continue
        if F < -.7 or clear(x, y): continue
        edge = math.exp(-((F - .3) / .55) ** 2); p = .25 + .75 * edge
        if U() > p * (1 if F > -.25 else .4): continue
        zone = float(ex((x, y, 50))); kinds = ['lump', 'brain', 'leaf', 'stag', 'table', 'tube', 'fan', 'anem', 'stone']; wt = np.array([1.5, 1.2, 1.2, 2.2 * K.smooth(.4, .6, zone) + .5, 1.8 * K.smooth(.6, .4, zone) + .5, .8, .9 * edge, .45, .7]); k = kinds[R.choice(9, p=wt / wt.sum())]
        sz = dict(lump=(.45, 1.), brain=(.4, 1.), leaf=(.5, .95), stag=(.55, 1.05), table=(.6, 1.25), tube=(.5, .85), fan=(.55, .95), anem=(.5, .8), stone=(.3, .8))[k]; s_ = U(*sz) * big * (.75 if F > 1.2 else 1); col = pick(cl[k]) if k != 'stone' else L['rock']; j = R.normal(0, .035, 3); col = np.clip(srgb(col) + j + R.normal(0, .02), 0, 1)
        put(pick(M[k]), x, -y, z - .04, s_, col, soft if k in ('stag', 'tube', 'fan', 'leaf', 'anem') else hard, U(0, TAU) if k != 'fan' else U(-.6, .6), (R.normal(0, .12), R.normal(0, .12)), U(.75, 1.) * (.8 if F > .6 else 1)); count += 1
    for x, y, r, nn in c.get('grass', []):
        for _ in range(int(nn)):
            a, d = U(0, TAU), r * math.sqrt(U(0, 1)); a, b = x + d * math.cos(a) * 1.25, y + d * math.sin(a)
            if at(f, a, b) < -.4: put(pick(M['grass']), a, -b, at(Z, a, b), U(.8, 1.35), np.clip(srgb(L['grass']) * U(.8, 1.2), 0, 1), soft, U(-.4, .4)); count += 1
    for _ in range(0 if 'cut' in c else int(w * h * .10 * dens)):
        x, y = U(x0, x0 + w), U(g0, g0 + h)
        if at(f, x, y) < -.8 and not clear(x, y): k = pick(['stone', 'stone', 'lump', 'brain', 'star', 'stag', 'anem']); put(pick(M[k]), x, -y, at(Z, x, y) - .02, U(.18, .5) * big if k != 'star' else U(.7, 1.1), np.clip(srgb(pick(cl[k]) if k in cl else L['rock'] if k == 'stone' else '#e0603a') + R.normal(0, .03, 3), 0, 1), hard, U(0, TAU)); count += 1
    for x, y, k in c.get('solo', []):  # single corals, stars and stones, and (from 12 on) broken coral
        K_ = [('stone', '#9c8a70'), ('star', '#e0603a'), ('star', '#d8a03a'), ('brain', None), ('lump', None), ('stag', None), ('anem', None), ('leaf', None), ('tube', None), ('stone', '#b8a88c'), ('table', None), ('fan', None)]
        if k < 12: n_, col = K_[k]; put(pick(M[n_]), x, -y, 0, .62 if n_ not in ('star', 'stone') else 1. if n_ == 'star' else .5, srgb(col or pick(cl[n_])), hard, U(0, TAU) if n_ != 'fan' else .1); continue
        for _ in range(26): a_, d_ = U(0, TAU), .62 * math.sqrt(U(0, 1)); n_ = pick(['stone', 'stone', 'stag', 'lump']); put(pick(M[n_]), x + d_ * math.cos(a_), -y - d_ * math.sin(a_) * .8, 0, U(.10, .26), np.clip(srgb(pick(['#c9bda4', '#b3a68c', '#d8cfbc', '#c79a8a', '#a99ab0'])) * U(.8, 1.1), 0, 1), hard, U(0, TAU), (U(-.6, .6), U(-.6, .6)))
    for kind, x, y, r in c.get('ore', []):
        for _ in range(int(5 * r * r + 3)):
            a, d = U(0, TAU), r * math.sqrt(U(0, 1)); a, b = x + d * math.cos(a), y + d * math.sin(a); K_ = dict(ore=('stone', '#b5562a', hard), crystal=('shard', '#45d8f0', glow), stone=('stone', '#b9b4a6', hard), oil=('stone', '#1c1a22', hard))[kind]; put(pick(M[K_[0]]), a, -b, at(Z, a, b) - .03, U(.45, .85) * big, np.clip(srgb(K_[1]) * U(.85, 1.15), 0, 1), K_[2], U(0, TAU))
    d, e = L['sundir'], L['sun']
    def sun(d, e, col, a): l = bpy.data.lights.new('sun', 'SUN'); l.energy, l.color, l.angle = e, col, a; o = bpy.data.objects.new('sun', l); o.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o)
    sun(d, e, L['hue'], .05); wo = bpy.data.worlds.new('w'); bpy.context.scene.world = wo; wo.use_nodes = True; bg = wo.node_tree.nodes['Background']; bg.inputs[0].default_value = (*L['sky'], 1); bg.inputs[1].default_value = .75
    px = c['ppt']; sh = lambda n: T.snap(round(w * px), round(h * px), w, (x0 + w / 2, -g0 - h / 2), n, 1, 0, raw=True)
    A = sh(c.get('n', 24)); E = K.Mat('z'); gg = E.n('NewGeometry'); sp = E.n('SeparateXYZ'); ad = E.n('Math', operation='ADD'); ad.inputs[1].default_value = 1.; em = E.n('Emission'); E.l(gg.outputs['Position'], sp.inputs[0]); E.l(sp.outputs[2], ad.inputs[0]); E.l(ad.outputs[0], em.inputs[0]); E.l(em.outputs[0], E.out.inputs[0]); bpy.context.view_layer.material_override = E.m; bpy.context.scene.world = None
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
    Zp = sh(6)[..., 0] - 1; np.savez_compressed(out, col=A[..., :3].astype(np.float16), a=A[..., 3].astype(np.float16), z=Zp.astype(np.float16)); print(out, A.shape, 'pieces', count, round(time.time() - t0, 1), 's', 'z', Zp.min(), Zp.max(), 'col', A[..., :3].mean((0, 1)), flush=True)


main(*sys.argv[1:3])

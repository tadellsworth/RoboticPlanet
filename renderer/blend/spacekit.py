"""What the space pieces share (space.py): sunlight in the void, team lights and their bloom, hulls, rings, trusses, sun panels, tanks and rock.
Shapes, skins and rays are kit.py's. Units: 1 is a tile. x right, y away, z up."""
import math
import os
import numpy as np
import bpy
from mathutils import Vector
from PIL import Image
from scipy import ndimage
import kit as K
from kit import Place, mix, noise, smooth, lin, eye, TAU

TEAM = {'0': '#38d4ff', '1': '#ff5a6e'}
SUN = (-1.0, 0.85, 1.75)


def lamp(d, power, colour, angle):
    L = bpy.data.lights.new('sun', 'SUN')
    L.energy, L.color, L.angle = power, tuple(colour), angle
    o = bpy.data.objects.new('sun', L)
    o.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)


def void(sun=4.1, fill=0.55, sky=0.55):
    """The light out there: a hard warm sun from the upper left, the planet's blue from below, a dim sky for metal to show."""
    lamp(SUN, sun, (1.0, 0.95, 0.86), 0.02)
    lamp((0.9, -1.0, 0.25), fill, (0.45, 0.66, 1.0), 0.6)
    K._world(dict(sun=SUN), np.array([0.80, 0.95, 1.2]) * sky)


def camera(wide, down=False, at=(0, 0, 0)):
    """`wide` tiles across; down: straight down (for what turns as it drifts), else the buildings' lean."""
    c = bpy.data.cameras.new('eye')
    c.type, c.ortho_scale, c.clip_end = 'ORTHO', wide, 200
    o = bpy.data.objects.new('eye', c)
    bpy.context.scene.collection.objects.link(o)
    lean = math.pi / 2 if down else K.LEAN
    fwd = np.array([0, math.cos(lean), -math.sin(lean)])
    o.location, o.rotation_euler = tuple(np.asarray(at, float) - fwd * 40), (math.pi / 2 - lean, 0, 0)
    bpy.context.scene.camera = o


def snap(size, samples=48, over=2, bloom=0.55, crisp=0.45, rich=1.10, knee=0.72):
    """The picture, see-through, its brightest lights bloomed."""
    px = size * over
    A = K._shoot(px, samples)
    a = np.clip(A[..., 3:], 0, 1)
    c = np.clip(A[..., :3], 0, 40)
    hot = np.clip(c - 1.25, 0, 3)
    g = sum(ndimage.gaussian_filter(hot, (s * px / 768, s * px / 768, 0)) * w for s, w in ((3, .5), (9, .35), (22, .25)))
    m = c.max(-1, keepdims=True)
    c = c * np.where(m > knee, (knee + (1 - knee) * (1 - np.exp(-(m - knee) / (1 - knee)))) / np.maximum(m, 1e-6), 1)
    e = eye(np.clip(c / np.maximum(a, 1e-3), 0, 1))
    y = e.mean(-1, keepdims=True)
    e = np.clip(y + (e - y) * rich, 0, 1) * a
    gl = eye(np.clip(g * bloom, 0, 1))
    pre = np.concatenate([1 - (1 - e) * (1 - gl), np.maximum(a, gl.max(-1, keepdims=True))], -1)
    pre = pre.reshape(size, over, size, over, 4).mean((1, 3))
    blur = ndimage.gaussian_filter(pre[..., :3], (0.9, 0.9, 0))
    pre[..., :3] = np.clip(pre[..., :3] + crisp * (pre[..., :3] - blur) * (pre[..., 3:] > 0.98), 0, pre[..., 3:])
    out = np.concatenate([pre[..., :3] / np.maximum(pre[..., 3:], 1e-4), pre[..., 3:]], -1)
    return Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')


# ------------------------------------------------------------------------------------------------- the stuff of it

def glow(name, colour, power):
    M = K.Mat(name)
    e = M.n('Emission')
    e.inputs[0].default_value, e.inputs[1].default_value = (*lin(colour), 1), power
    M.l(e.outputs[0], M.out.inputs[0])
    return M.m


def foil(name='foil', colour='#d8a23c', rough=0.24, crinkle=0.035, grain=17):
    """Crinkled metal foil."""
    M = K.Mat(name)
    p, co, v, b = M.n('BsdfPrincipled'), M.n('NewGeometry'), M.n('TexVoronoi'), M.n('Bump')
    p.inputs['Base Color'].default_value, p.inputs['Metallic'].default_value, p.inputs['Roughness'].default_value = (*lin(colour), 1), 0.92, rough
    v.inputs['Scale'].default_value = grain
    M.l(co.outputs['Position'], v.inputs['Vector'])
    M.l(v.outputs[0], b.inputs['Height'])
    b.inputs['Distance'].default_value = crinkle
    M.l(b.outputs[0], p.inputs['Normal'])
    M.l(p.outputs[0], M.out.inputs[0])
    return M.m


def cells(name, w, d, ppt=230, cell=0.105, base='#16305f', line='#b9c0c8', back='#0a1020', seed=0, dead=0.06, holes=(), shine=0.22):
    """A sheet of sun cells, w by d tiles: cells with cut corners, their silver wires, no two quite one blue, some burnt out, some gone."""
    W, H = int(w * ppt), int(d * ppt)
    S, T = np.meshgrid((np.arange(W) + .5) / ppt, (np.arange(H) + .5) / ppt)
    nx, ny = max(1, round(w / cell)), max(1, round(d / cell))
    u, v = S / w * nx, T / d * ny
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = np.abs(u - i - .5), np.abs(v - j - .5)
    R = np.random.default_rng(seed)
    tone, gone = R.uniform(-1, 1, (nx + 1, ny + 1))[i, j], R.uniform(0, 1, (nx + 1, ny + 1))[i, j]
    inside = smooth(0.475, 0.445, np.maximum(fu, fv)) * smooth(0.86, 0.82, fu + fv)
    alb = mix(lin(back), lin(base) * (1 + 0.38 * tone)[..., None], inside)
    sheen = 0.5 + 0.5 * noise(S * 1.3, T * 1.3, seed=seed + 1, octaves=2)
    alb = mix(alb, lin(base) * np.array([1.5, 1.7, 1.9]), inside * 0.35 * smooth(0.3, 1.1, sheen))
    wires = np.maximum(smooth(0.03, 0.012, np.abs(fu - 0.17)), smooth(0.012, 0.004, np.abs((v * 9) % 1 - .5) / 9 + 0.0) * 0.25) * inside
    alb = mix(alb, lin(line), wires * 0.55)
    burnt = (gone < dead) * inside
    alb = mix(alb, lin('#0b0a0a'), burnt * 0.9)
    alpha = np.ones(S.shape)
    far = np.full(S.shape, 9.0)
    for x, y, r in holes:
        far = np.minimum(far, np.hypot(S - x, T - y) - r + 0.05 * noise(S * 9, T * 9, seed=seed + 3))
    alpha *= far > 0
    alb = mix(alb, lin('#080706'), smooth(0.10, 0.0, far) * 0.9)
    frame = smooth(0.012, 0.007, np.minimum(np.minimum(S, w - S), np.minimum(T, d - T)))
    alb = mix(alb, lin('#9a9c9c'), frame)
    return K.painted(name, dict(alb=np.clip(alb, .001, .95), rough=np.clip(shine + 0.25 * (1 - inside) + 0.5 * burnt, 0, 1), metal=0.35 * inside * (1 - burnt) + 0.6 * frame,
                                hgt=0.5 + 0.12 * inside + 0.03 * tone * inside + 0.35 * frame, alpha=alpha), 0.010, back=(0.10, 0.095, 0.085), wrap=False)


def panel(name, w, d, mat, place, bend=0.0, thick=0.02, seed=0, n=14):
    """A flat stiff sheet wearing the whole of its material's picture."""
    return K.plate(name, w, d, mat, place, bend=bend, seed=seed, n=n, ragged=0.0, thick=thick)


def can(name, L, r, mat, place, bevel=0.05, r2=None, sides=48, dent=0.004, seed=0):
    """A closed drum along x, its middle at the place, its rims rounded. r2: its far end's radius."""
    r2, b = r if r2 is None else r2, bevel
    xs = [-L / 2, -L / 2, -L / 2 + b * .3, -L / 2 + b, L / 2 - b, L / 2 - b * .3, L / 2, L / 2]
    rs = [0.0, r - b, r - b * .3, r, r2, r2 - b * .3, r2 - b, 0.0]
    m = 10
    x = np.concatenate([xs[:4], np.linspace(xs[3], xs[4], m)[1:-1], xs[4:]])
    q = np.concatenate([rs[:4], np.linspace(rs[3], rs[4], m)[1:-1], rs[4:]])
    return K.lathe(name, x, q, mat, place, sides, dent=dent, seed=seed)


def bands(name, at, r, mat, place, wide=0.04, high=0.015):
    """Collars round a drum along x."""
    for i, x in enumerate(at):
        K.lathe(f'{name}{i}', [x - wide / 2, x - wide / 2, x + wide / 2, x + wide / 2], [r - .01, r + high, r + high, r - .01], mat, place, 48)


def ring(name, R, r, mat, place, part=(0, 1), n=160, m=28, square=2.0, flat=1.0, dent=0.0, seed=0, uvs=1):
    """A ring lying flat (round z), its tube r thick; part: how much of the way round it there is."""
    a, b = np.meshgrid(np.linspace(part[0], part[1], n) * TAU, np.linspace(0, TAU, m + 1), indexing='ij')
    y, z = K.ring(b, r, r * flat, square)
    k = 1 + dent * noise(a * 3, np.cos(b), np.sin(b), seed=seed)
    P = np.stack([(R + y * k) * np.cos(a), (R + y * k) * np.sin(a), z * k], -1)
    U = np.stack([(a - part[0] * TAU) / ((part[1] - part[0]) * TAU) * uvs, b / TAU], -1)
    return K.mesh(name, place(P.reshape(-1, 3)), K.quads(n, m + 1), mat, uv=U.reshape(-1, 2))


def truss(name, a, b, wide, mat, bays=8, r=0.014, up=(0, 0, 1), snap=0.0, seed=0):
    """A square lattice boom from a to b; snap: its far end broken, bars bent out of line."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    u = np.cross(d, up)
    u /= np.linalg.norm(u)
    w = np.cross(u, d)
    c = [(u * p + w * q) * wide / 2 for p, q in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
    R = np.random.default_rng(seed)
    for k in range(4):
        t = 1 - snap * R.uniform(0, .5)
        q = np.linspace(0, t, 9)[:, None]
        P = a + (b - a) * q + c[k]
        if snap:
            P = P + (c[k] * 1.5 + R.normal(size=3) * wide * .4) * np.clip((q - .7) / .3, 0, 1) ** 2
        K.tube(f'{name}l{k}', P, r, mat, 6)
    for i in range(bays + (0 if snap else 1)):
        p = a + (b - a) * i / bays
        for k in range(4):
            K.tube(f'{name}s{i}{k}', [p + c[k], p + c[(k + 1) % 4]], r * .75, mat, 4)
            if i < bays:
                K.tube(f'{name}d{i}{k}', [p + c[k], p + (b - a) / bays + c[(k + 1) % 4]], r * .6, mat, 4)


def balls(name, P, r, mat, detail=2):
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1)
    V0, F0 = np.array([v.co[:] for v in bm.verts]), np.array([[v.index for v in f.verts] for f in bm.faces])
    bm.free()
    P = np.asarray(P, float).reshape(-1, 3)
    r = np.broadcast_to(np.asarray(r, float), (len(P),))
    K.mesh(name, np.concatenate([V0 * q + p for p, q in zip(P, r)]), np.concatenate([F0 + i * len(V0) for i in range(len(P))]), mat)


def shell(name, r, mat, place, cutout=None, n=90, m=180, squash=1.0, pole='z'):
    """A ball's skin; cutout(x, y, z on the unit ball) true where it is gone."""
    t, a = np.meshgrid(np.linspace(0, math.pi, n), np.linspace(0, TAU, m + 1), indexing='ij')
    N = np.stack([np.sin(t) * np.cos(a), np.sin(t) * np.sin(a), np.cos(t)], -1)
    F = K.quads(n, m + 1)
    if cutout is not None:
        c = cutout(N[..., 0], N[..., 1], N[..., 2]).ravel()
        F = F[~c[F].any(1)]
    return K.mesh(name, place((N * r * [1, 1, squash]).reshape(-1, 3)), F, mat, uv=np.stack([a / TAU, 1 - t / math.pi], -1).reshape(-1, 2))


def greebles(name, n, area, mat, place, seed=0, small=0.03, big=0.10, high=0.05):
    """Boxes, hatches and housings scattered on a flat of area (w, d) at z 0 of the place."""
    R = np.random.default_rng(seed)
    for i in range(n):
        s = R.uniform(small, big, 2) * R.choice([(1, 1), (1.8, .7), (.7, 1.8)])
        h = R.uniform(.3, 1) * high
        K.box(f'{name}{i}', (R.uniform(-.5, .5) * (area[0] - s[0]), R.uniform(-.5, .5) * (area[1] - s[1]), h / 2), (*s, h), mat[i % len(mat)] if isinstance(mat, (list, tuple)) else mat, place)


def hang(name, a, b, sag, r, mat, seed=0):
    """A loose cable from a to b."""
    t = np.linspace(0, 1, 26)[:, None]
    R = np.random.default_rng(seed)
    P = np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t + np.asarray(sag, float) * 4 * t * (1 - t) + 0.06 * np.sin(t * TAU * 1.5) * R.normal(size=3) * np.sin(t * math.pi)
    K.tube(name, P, r, mat, 6)


def slab(name, at, size, mat, place=None, bev=0.018, ppt=1.0, off=0.0):
    """A block with its edges taken off and each side wearing its own piece of a skin (1 / ppt tiles across)."""
    x, y, z = [q / 2 for q in size]
    b = min(bev, x * .45, y * .45, z * .45)
    V, F, U = [], [], []

    def face(P, n):
        P = np.array(P, float)
        a = int(np.argmax(np.abs(n)))
        i, j = [(1, 2), (0, 2), (0, 1)][a]
        if np.cross(P[1] - P[0], P[2] - P[0]) @ n < 0:
            P = P[::-1]
        k = len(V)
        V.extend(P)
        U.extend([((p[i] + at[i]) / ppt + off + .13 * a, (p[j] + at[j]) / ppt + off * 1.7) for p in P])
        F.append([k, k + 1, k + 2, k + 3])
    X_, Y_, Z_ = x - b, y - b, z - b
    for s in (1, -1):
        face([(s * x, -Y_, -Z_), (s * x, Y_, -Z_), (s * x, Y_, Z_), (s * x, -Y_, Z_)], np.array([s, 0, 0.]))
        face([(-X_, s * y, -Z_), (X_, s * y, -Z_), (X_, s * y, Z_), (-X_, s * y, Z_)], np.array([0, s, 0.]))
        face([(-X_, -Y_, s * z), (X_, -Y_, s * z), (X_, Y_, s * z), (-X_, Y_, s * z)], np.array([0, 0, s * 1.]))
        for t in (1, -1):
            face([(s * x, t * Y_, -Z_), (s * x, t * Y_, Z_), (s * X_, t * y, Z_), (s * X_, t * y, -Z_)], np.array([s, t, 0.]))
            face([(s * x, -Y_, t * Z_), (s * x, Y_, t * Z_), (s * X_, Y_, t * z), (s * X_, -Y_, t * z)], np.array([s, 0, t * 1.]))
            face([(-X_, s * y, t * Z_), (X_, s * y, t * Z_), (X_, s * Y_, t * z), (-X_, s * Y_, t * z)], np.array([0, s, t * 1.]))
            for r in (1, -1):
                face([(s * x, t * Y_, r * Z_), (s * X_, t * y, r * Z_), (s * X_, t * Y_, r * z), (s * X_, t * Y_, r * z)], np.array([s, t, r * 1.]))
    P = np.array(V) + np.asarray(at, float)
    return K.mesh(name, place(P) if place else P, F, mat, uv=np.array(U), soft=False)


# ------------------------------------------------------------------------------------------------- rock

def ball(detail):
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1)
    V, F = np.array([v.co[:] for v in bm.verts]), np.array([[v.index for v in f.verts] for f in bm.faces])
    bm.free()
    return V, F


def stone_mat(name, grain=9.0, rough=0.95, bump=0.02):
    """Rock in its points' own colors, grainy, with fine pits and cracks."""
    M = K.Mat(name)
    p, co, at = M.n('BsdfPrincipled'), M.n('NewGeometry'), M.n('VertexColor', layer_name='Col')
    p.inputs['Roughness'].default_value, p.inputs['Specular IOR Level'].default_value = rough, .25
    n1, n2, vo = M.n('TexNoise'), M.n('TexNoise'), M.n('TexVoronoi', feature='DISTANCE_TO_EDGE')
    n1.inputs['Scale'].default_value, n1.inputs['Detail'].default_value = grain, 9
    n2.inputs['Scale'].default_value, n2.inputs['Detail'].default_value = grain * 5, 5
    vo.inputs['Scale'].default_value = grain * .8
    for t in (n1, n2, vo):
        M.l(co.outputs['Position'], t.inputs['Vector'])
    r1, cr = M.n('MapRange'), M.n('MapRange')
    r1.inputs[1].default_value, r1.inputs[2].default_value, r1.inputs[3].default_value, r1.inputs[4].default_value = .32, .68, .55, 1.38
    M.l(n1.outputs[0], r1.inputs[0])
    cr.inputs[1].default_value, cr.inputs[2].default_value, cr.inputs[3].default_value = 0, .025, .55
    M.l(vo.outputs[0], cr.inputs[0])
    m1, sc, h, b = M.n('Math', operation='MULTIPLY'), M.n('VectorMath', operation='SCALE'), M.n('Math', operation='ADD'), M.n('Bump')
    M.l(r1.outputs[0], m1.inputs[0])
    M.l(cr.outputs[0], m1.inputs[1])
    M.l(at.outputs[0], sc.inputs[0])
    M.l(m1.outputs[0], sc.inputs['Scale'])
    M.l(sc.outputs[0], p.inputs['Base Color'])
    M.l(n1.outputs[0], h.inputs[0])
    M.l(n2.outputs[0], h.inputs[1])
    M.l(h.outputs[0], b.inputs['Height'])
    b.inputs['Distance'].default_value = bump
    M.l(b.outputs[0], p.inputs['Normal'])
    M.l(p.outputs[0], M.out.inputs[0])
    return M.m


def gem(name, colour, inner, power=0.6, rough=0.08):
    """Crystal: clear color, a light deep in it."""
    M = K.Mat(name)
    p, lw, mx = M.n('BsdfPrincipled'), M.n('LayerWeight'), M.n('Mix', data_type='RGBA')
    lw.inputs[0].default_value = .35
    M.l(lw.outputs[1], mx.inputs[0])
    mx.inputs[6].default_value, mx.inputs[7].default_value = (*lin(colour), 1), (*lin(inner), 1)
    M.l(mx.outputs[2], p.inputs['Base Color'])
    M.l(mx.outputs[2], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value, p.inputs['Roughness'].default_value, p.inputs['Specular IOR Level'].default_value = power, rough, .9
    M.l(p.outputs[0], M.out.inputs[0])
    return M.m


def prisms(name, items, mat, seed=0):
    """Six-sided crystals: (root point, way it grows, length, radius) each, faceted, pointed."""
    R = np.random.default_rng(seed)
    Vs, Fs, n = [], [], 0
    for root, d, L, r in items:
        d = np.asarray(d, float) / np.linalg.norm(d)
        u = np.cross(d, [.31, .7, .2])
        u /= np.linalg.norm(u)
        w = np.cross(d, u)
        a = np.arange(6) / 6 * TAU + R.uniform(0, 1)
        k = R.uniform(.8, 1.15, 6)
        q = np.stack([(np.cos(t) * u + np.sin(t) * w) * r * e for t, e in zip(a, k)])
        tip = np.asarray(root) + d * L + q.mean(0) + (u * R.uniform(-.4, .4) + w * R.uniform(-.4, .4)) * r
        V = np.concatenate([root + q * .8, root + d * L * R.uniform(.62, .78) + q, tip[None]])
        F = []
        for i in range(6):
            j = (i + 1) % 6
            F += [[i, j, 6 + j], [i, 6 + j, 6 + i], [6 + i, 6 + j, 12]]
        Vs.append(V)
        Fs.append(np.array(F) + n)
        n += 13
    return K.mesh(name, np.concatenate(Vs), np.concatenate(Fs), mat, soft=False)

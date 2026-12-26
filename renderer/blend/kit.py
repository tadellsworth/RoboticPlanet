"""The studio for things people made and left behind (wrecks, hulls, signs): shapes, weathered metal, disturbed earth and the light.

It drives Blender's Cycles, a real path tracer, from Python; nothing is opened by hand:
    pip install bpy            (Blender as a Python module, about 430 MB; numpy, scipy and Pillow besides)
Units: 1 is a tile of the map. x right, y away from the eye along the ground, z up. The eye looks down at LEAN degrees and sees no
perspective, so a tile on the ground is a tile wide; `deep` stretches a length on the ground so that it is as deep on the picture too.

The light is measured, not guessed: level ground of colour c comes out as colour c by day, and at the other hours as the game itself
darkens its ground (TOD_TIMES in js/daynight.js). So earth taken from the land's own picture lies in the game's ground without a seam.
"""
import math
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(os.path.dirname(HERE))
LEAN = math.radians(62)
SL, CL = math.sin(LEAN), math.cos(LEAN)
TAU = 2 * math.pi
# the game's own grading of its ground, by the hour (js/daynight.js), and where the light stands: its way, the part of it that is sun, its colour and the sky's
HOURS = {
    'day': dict(mul=(1, 1, 1), add=(0, 0, 0), sun=(-1.0, 0.85, 1.75), part=0.76, hue=(1.05, 1.0, 0.92), sky=(0.86, 0.97, 1.2)),
    'morning': dict(mul=(1.0, .85, .79), add=(.06, .05, .09), sun=(1.35, 0.5, 0.95), part=0.68, hue=(1.10, 0.98, 0.84), sky=(0.80, 1.0, 1.3)),
    'evening': dict(mul=(.92, .64, .5), add=(.01, 0, .02), sun=(-1.4, 0.42, 0.72), part=0.70, hue=(1.12, 0.96, 0.78), sky=(0.75, 1.0, 1.5)),
    'night': dict(mul=(.18, .22, .35), add=(.010, .013, .026), sun=(-0.8, 0.95, 2.0), part=0.55, hue=(1.0, 1.0, 1.0), sky=(1.0, 1.0, 1.0)),
}
# the same for the ground itself, measured on the screen: dusk, dawn and moonlight lie on it once more (js/sunset.js), and not on what stands on it
GROUND = {'day': ((1, 1, 1), (0, 0, 0)), 'morning': ((1.02, .87, .82), (.01, .03, .08)), 'evening': ((1.0, .53, .43), (0, 0, .05)), 'night': ((.145, .15, .30), (.043, .057, .065))}
HOUR = 'day'


# ------------------------------------------------------------------------------------------------- small things

def lin(c):
    """A colour as the eye sees it ('#rrggbb' or 0..1 numbers) as light."""
    if isinstance(c, str):
        c = [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    c = np.asarray(c, float)
    return np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0.04045) + 0.055) / 1.055) ** 2.4)


def eye(c):
    c = np.clip(c, 0, None)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t, float)
    a, b = np.asarray(a, float), np.asarray(b, float)
    if t.ndim and any(q.ndim > t.ndim or (q.ndim == 1 and len(q) == 3) for q in (a, b)):
        t = t[..., None]
    return a + (b - a) * t


_LAT = {}
FLOOR = {}


def noise(x, y, z=0.0, seed=0, octaves=4, gain=0.5):
    """Lumpy chance at points (their coordinates in lumps), about -1..1; each octave twice as fine."""
    x, y, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float), np.asarray(z, float))
    N, out, a, tot = 64, 0, 1.0, 0
    for o in range(octaves):
        k = (seed * 31 + o) % 211
        if k not in _LAT:
            _LAT[k] = np.random.default_rng(500 + k).uniform(-1, 1, (N, N, N)).astype(np.float32)
        T, s = _LAT[k], 2.0 ** o
        p = [x * s + 11.3 * o + seed * 0.7, y * s + 5.1 * o, z * s + 3.7 * o]
        i = [np.floor(q).astype(int) for q in p]
        f = [q - j for q, j in zip(p, i)]
        f = [q * q * (3 - 2 * q) for q in f]
        i0, i1 = [j % N for j in i], [(j + 1) % N for j in i]
        c = [[T[a_, b_, i0[2]] * (1 - f[2]) + T[a_, b_, i1[2]] * f[2] for b_ in (i0[1], i1[1])] for a_ in (i0[0], i1[0])]
        out = out + a * ((c[0][0] * (1 - f[1]) + c[0][1] * f[1]) * (1 - f[0]) + (c[1][0] * (1 - f[1]) + c[1][1] * f[1]) * f[0])
        tot += a * a
        a *= gain
    return out / math.sqrt(tot) * 1.7


def rot(yaw=0, pitch=0, roll=0):
    """Turned in degrees: roll about its length (x), then pitch (nose up), then yaw (against the clock seen from above)."""
    y, p, r = map(math.radians, (yaw, pitch, roll))
    Rx = np.array([[1, 0, 0], [0, math.cos(r), -math.sin(r)], [0, math.sin(r), math.cos(r)]])
    Ry = np.array([[math.cos(p), 0, -math.sin(p)], [0, 1, 0], [math.sin(p), 0, math.cos(p)]])
    Rz = np.array([[math.cos(y), -math.sin(y), 0], [math.sin(y), math.cos(y), 0], [0, 0, 1]])
    return Rz @ Ry @ Rx


class Place:
    """Where a thing stands: points of its own to points of the scene. Places nest (`Place(..., inside=other)`)."""
    def __init__(s, at=(0, 0, 0), yaw=0, pitch=0, roll=0, size=1.0, inside=None):
        s.M, s.t = rot(yaw, pitch, roll) * size, np.asarray(at, float)
        if inside is not None:
            s.M, s.t = inside.M @ s.M, inside.M @ s.t + inside.t

    def __call__(s, P):
        return np.asarray(P, float) @ s.M.T + s.t


# ------------------------------------------------------------------------------------------------- into Blender

def clean():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.view_settings.view_transform = 'Standard'
    return s


def picture(name, A, colour=False):
    """Numbers as a picture for a material (rows from the top; `colour`: already light, so nothing is changed)."""
    A = np.asarray(A, np.float32)
    if A.ndim == 2:
        A = np.repeat(A[..., None], 3, -1)
    if A.shape[2] == 3:
        A = np.concatenate([A, np.ones(A.shape[:2] + (1,), np.float32)], -1)
    im = bpy.data.images.new(name, A.shape[1], A.shape[0], alpha=True, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    im.alpha_mode = 'CHANNEL_PACKED'
    im.pixels.foreach_set(A[::-1].astype(np.float32).ravel())
    im.update()
    return im


class Mat:
    """A material, made of nodes one after the other."""
    def __init__(s, name):
        s.m = bpy.data.materials.new(name)
        s.m.use_nodes = True
        s.t = s.m.node_tree
        s.t.nodes.clear()
        s.out = s.t.nodes.new('ShaderNodeOutputMaterial')

    def n(s, kind, **k):
        o = s.t.nodes.new('ShaderNode' + kind)
        for a, v in k.items():
            setattr(o, a, v)
        return o

    def l(s, a, b):
        s.t.links.new(a, b)

    def tex(s, name, A):
        o = s.n('TexImage', interpolation='Cubic', extension='EXTEND')
        o.image = picture(name, A)
        return o


def painted(name, maps, relief=0.012, back=(0.06, 0.066, 0.055), wrap=True):
    """A material out of a skin's pictures (`skin`): colour, what is cut away, how rough, how much bare metal, and its relief (tiles high).
    back: the colour of its inside (None: a closed thing, the same all over)."""
    M = Mat(name)
    p = M.n('BsdfPrincipled')
    a = M.tex(name + '-c', np.concatenate([maps['alb'], maps['alpha'][..., None]], -1))
    r = M.tex(name + '-r', np.stack([maps['rough'], maps['metal'], maps['hgt']], -1))
    if wrap:
        a.extension = r.extension = 'REPEAT'
    sep = M.n('SeparateColor')
    M.l(r.outputs[0], sep.inputs[0])
    M.l(a.outputs[0], p.inputs['Base Color'])
    M.l(sep.outputs[0], p.inputs['Roughness'])
    M.l(sep.outputs[1], p.inputs['Metallic'])
    b = M.n('Bump')
    b.inputs['Strength'].default_value = 1.0
    b.inputs['Distance'].default_value = relief
    M.l(sep.outputs[2], b.inputs['Height'])
    M.l(b.outputs[0], p.inputs['Normal'])
    side = p
    if back is not None:
        inside = M.n('BsdfDiffuse')
        inside.inputs[0].default_value = (*back, 1)
        geo = M.n('NewGeometry')
        side = M.n('MixShader')
        M.l(geo.outputs['Backfacing'], side.inputs[0])
        M.l(p.outputs[0], side.inputs[1])
        M.l(inside.outputs[0], side.inputs[2])
    if maps['alpha'].min() < 1:
        cut, tr = M.n('MixShader'), M.n('BsdfTransparent')
        th = M.n('Math', operation='GREATER_THAN')
        th.inputs[1].default_value = 0.5
        M.l(a.outputs[1], th.inputs[0])
        M.l(th.outputs[0], cut.inputs[0])
        M.l(tr.outputs[0], cut.inputs[1])
        M.l(side.outputs[0], cut.inputs[2])
        side = cut
    M.l(side.outputs[0], M.out.inputs[0])
    return M.m


def stuff(name, colour='#808080', rough=0.8, metal=0.0, vary=0.25, grain=14.0, rust=0.0, dust=None, bump=0.004, glow=None, spec=0.4, attr=False):
    """A plain material with life in it: its colour uneven, rust breaking through (0..1), dust (a colour) lying on what faces up.
    `attr`: takes its colour from the mesh's own (mesh(..., col=)). `glow`: (colour, strength), light it gives off."""
    M = Mat(name)
    p = M.n('BsdfPrincipled')
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    p.inputs['Specular IOR Level'].default_value = spec
    co = M.n('NewGeometry')
    nz = M.n('TexNoise')
    nz.inputs['Scale'].default_value = grain
    nz.inputs['Detail'].default_value = 6
    M.l(co.outputs['Position'], nz.inputs['Vector'])
    base = M.n('RGB')
    base.outputs[0].default_value = (*lin(colour), 1)
    c = base.outputs[0]
    if attr:
        at = M.n('VertexColor', layer_name='Col')
        c = at.outputs[0]

    def blend(kind, f, a, b, k=None):
        o = M.n('Mix', data_type='RGBA', blend_type=kind)
        if k is not None:
            o.inputs[0].default_value = k
        else:
            M.l(f, o.inputs[0])
        M.l(a, o.inputs[6])
        if hasattr(b, 'links'):
            M.l(b, o.inputs[7])
        else:
            o.inputs[7].default_value = (*b, 1)
        return o.outputs[2]
    ramp = M.n('MapRange')
    ramp.inputs[1].default_value, ramp.inputs[2].default_value = 0.3, 0.7
    ramp.inputs[3].default_value, ramp.inputs[4].default_value = 1 - vary, 1 + vary * 0.6
    M.l(nz.outputs[0], ramp.inputs[0])
    gray = M.n('CombineColor')
    for i in range(3):
        M.l(ramp.outputs[0], gray.inputs[i])
    c = blend('MULTIPLY', None, c, gray.outputs[0], 1.0)
    if rust:
        n2 = M.n('TexNoise')
        n2.inputs['Scale'].default_value = grain * 0.55
        n2.inputs['Detail'].default_value = 8
        M.l(co.outputs['Position'], n2.inputs['Vector'])
        rr = M.n('MapRange')
        rr.inputs[1].default_value, rr.inputs[2].default_value = 0.66 - 0.34 * rust, 0.74 - 0.30 * rust
        M.l(n2.outputs[0], rr.inputs[0])
        c = blend('MIX', rr.outputs[0], c, lin('#6b3a20'))
        if metal:
            inv = M.n('MapRange')
            inv.inputs[3].default_value, inv.inputs[4].default_value = metal, 0.0
            M.l(rr.outputs[0], inv.inputs[0])
            M.l(inv.outputs[0], p.inputs['Metallic'])
    if dust is not None:
        col, k = dust
        sx = M.n('SeparateXYZ')
        M.l(co.outputs['Normal'], sx.inputs[0])
        up = M.n('MapRange')
        up.inputs[1].default_value, up.inputs[2].default_value, up.inputs[4].default_value = 0.35, 0.95, k
        M.l(sx.outputs[2], up.inputs[0])
        mu = M.n('Math', operation='MULTIPLY')
        M.l(up.outputs[0], mu.inputs[0])
        M.l(ramp.outputs[0], mu.inputs[1])
        c = blend('MIX', mu.outputs[0], c, lin(col))
    M.l(c, p.inputs['Base Color'])
    if bump:
        b = M.n('Bump')
        b.inputs['Distance'].default_value = bump
        M.l(nz.outputs[0], b.inputs['Height'])
        M.l(b.outputs[0], p.inputs['Normal'])
    if glow:
        p.inputs['Emission Color'].default_value = (*lin(glow[0]), 1)
        p.inputs['Emission Strength'].default_value = glow[1]
    M.l(p.outputs[0], M.out.inputs[0])
    return M.m


def mesh(name, V, F, mat, uv=None, col=None, soft=True, glows=False):
    """A mesh out of points V (n, 3) and faces F (m, 3 or 4). uv: for each point. col: each point's own colour (light)."""
    V, F = np.asarray(V, np.float32).reshape(-1, 3), np.asarray(F, np.int32)
    k = F.shape[1]
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V))
    me.vertices.foreach_set('co', V.ravel())
    me.loops.add(F.size)
    me.loops.foreach_set('vertex_index', F.ravel())
    me.polygons.add(len(F))
    me.polygons.foreach_set('loop_start', np.arange(0, F.size, k, dtype=np.int32))
    me.polygons.foreach_set('loop_total', np.full(len(F), k, np.int32))
    me.polygons.foreach_set('use_smooth', np.full(len(F), bool(soft)))
    if uv is not None:
        uv = np.asarray(uv, np.float32)
        uv = uv[F.ravel()] if len(uv) == len(V) else uv
        me.uv_layers.new(name='UV').data.foreach_set('uv', uv.ravel())
    if col is not None:
        a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.concatenate([col, np.ones((len(col), 1))], 1).astype(np.float32).ravel())
    me.update()
    me.validate()
    ob = bpy.data.objects.new(name, me)
    me.materials.append(mat)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def quads(n, m, wrap=False):
    """The faces of a sheet of n by m points (wrap: its second way closed into a ring)."""
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m if wrap else m - 1), indexing='ij')
    a, b = i * m + j, i * m + (j + 1) % m
    return np.stack([a, a + m, b + m, b], -1).reshape(-1, 4)


def tube(name, pts, r, mat, sides=8, cap=True):
    """A rod or a wire along points, r thick (or one for each point)."""
    P = np.asarray(pts, float)
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
    u = np.cross(T, [0, 0, 1.0])
    bad = np.linalg.norm(u, axis=1) < 1e-3
    u[bad] = [1.0, 0, 0]
    u /= np.linalg.norm(u, axis=1, keepdims=True)
    w = np.cross(T, u)
    a = np.linspace(0, TAU, sides, endpoint=False)
    R = np.broadcast_to(np.asarray(r, float), (len(P),))[:, None, None]
    V = P[:, None] + R * (np.cos(a)[None, :, None] * u[:, None] + np.sin(a)[None, :, None] * w[:, None])
    F = quads(len(P), sides, True)
    V = V.reshape(-1, 3)
    if cap:
        n = len(V)
        V = np.concatenate([V, P[:1], P[-1:]])
        j = np.arange(sides)
        e = (len(P) - 1) * sides
        F = np.concatenate([F, np.stack([j, (j + 1) % sides, np.full(sides, n), np.full(sides, n)], -1), np.stack([e + (j + 1) % sides, e + j, np.full(sides, n + 1), np.full(sides, n + 1)], -1)])
        F = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
        F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    return mesh(name, V, F, mat)


def box(name, at, size, mat, place=None, uv=False):
    """A block, its middle at `at`, its edges a little broken by its bumps."""
    x, y, z = [s / 2 for s in size]
    V = np.array([[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]]) + np.asarray(at)
    if place:
        V = place(V)
    F = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
    return mesh(name, V, F, mat, soft=False)


def plate(name, w, d, mat, place, bend=0.05, seed=0, n=24, ragged=0.12, thick=0.012, uv=(0, 0, 1, 1)):
    """A torn sheet of skin, w by d, bent and buckled, its outline ragged. uv: the part of its material's picture it wears."""
    s, t = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, n), indexing='ij')
    x = s * w / 2 * (1 + ragged * noise(t * 3 + seed, seed, octaves=3) * np.abs(s) ** 4)
    y = t * d / 2 * (1 + ragged * noise(s * 3 + seed, seed + 9, octaves=3) * np.abs(t) ** 4)
    z = bend * (noise(s * 0.8 + seed * 3, t * 0.8, octaves=2) + 0.8 * s * s) + 0.15 * bend * noise(s * 4, t * 4 + seed, octaves=2)
    T = np.stack([x, y, z], -1).reshape(-1, 3)
    U = np.stack([uv[0] + (s + 1) / 2 * (uv[2] - uv[0]), uv[1] + (t + 1) / 2 * (uv[3] - uv[1])], -1).reshape(-1, 2)
    F = quads(n, n)
    V = np.concatenate([T, T - [0, 0, thick]])
    rim = np.concatenate([np.arange(n) * n, (n - 1) * n + np.arange(n), (np.arange(n)[::-1]) * n + n - 1, np.arange(n)[::-1]])
    E = np.stack([rim[:-1], rim[1:], rim[1:] + n * n, rim[:-1] + n * n], -1)
    E = E[E[:, 0] != E[:, 1]]
    return mesh(name, place(V), np.concatenate([F, F[:, ::-1] + n * n, E]), mat, uv=np.concatenate([U, U]))


# ------------------------------------------------------------------------------------------------- weathered skin

def words(shape, text, at, high, ppt, font='/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf', turn=0, squeeze=1.0, gap=0.0):
    """Lettering as a mask 0..1 on a skin of `shape`: its middle `at` (along, round, in tiles), `high` tiles high."""
    f = ImageFont.truetype(font, int(high * ppt * 1.35))
    w = sum(f.getlength(c) + gap * high * ppt for c in text)
    t = Image.new('L', (int(w) + 8, int(high * ppt * 1.8)))
    d, x = ImageDraw.Draw(t), 4
    for c in text:
        d.text((x, high * ppt * 0.9), c, fill=255, font=f, anchor='lm')
        x += f.getlength(c) + gap * high * ppt
    if squeeze != 1:
        t = t.resize((max(1, int(t.width * squeeze)), t.height), Image.LANCZOS)
    t = t.rotate(turn, expand=True, resample=Image.BICUBIC)
    m = Image.new('L', (shape[1], shape[0]))
    m.paste(t, (int(at[0] * ppt - t.width / 2), int(at[1] * ppt - t.height / 2)))
    return np.asarray(m, float) / 255


def skin(L, G, ppt=220, seed=0, paint='#cfcac0', panel=(0.36, 0.27), top=0.25, holes=(), broken=(None, None), wear=0.5, rust=0.35, dirt=0.5,
         grime='#4a4030', soot=1.0, marks=None, line=0.007, bare='#8d8f90', dust=None, ragged=0.07, metalled=0.75, seams=0.55, glass=(), cut=()):
    """The pictures of a hull's skin, L tiles long and G round it: plates of slightly different tone, seams, chipped paint, rust, dirt run down
    from the seams, soot and bare torn metal round what is broken away. `top`: where round it (0..1) the crown lies: dirt runs down from there.
    holes: (from, to along; from, to round) in tiles, torn open. broken: where it ends, fore and aft, torn across (tiles, or None).
    cut: openings with clean edges (a cargo bay), the same four. glass: windows (from, to along; from, to round), dark and smooth. marks(alb, S, T, W): paints its own bands and letters before the weather has at them. Returns the maps `painted` takes, and `gap`:
    how far each spot is from the nearest tear."""
    w, h = int(L * ppt), int(G * ppt)
    S, T = np.meshgrid((np.arange(w) + 0.5) / ppt, (np.arange(h) + 0.5) / ppt)
    N = lambda f, o=4, k=0, sx=1.0, sy=1.0: noise(S * f * sx, T * f * sy, 0.37 * k, seed=seed + k, octaves=o)
    col = np.floor(S / panel[0])
    off = np.random.default_rng(seed).uniform(0, 1, 400)[(col.astype(int)) % 400]
    row = np.floor(T / panel[1] + off * 0.5)
    tone = np.random.default_rng(seed + 1).uniform(-1, 1, (64, 64))[(col.astype(int)) % 64, (row.astype(int)) % 64]
    ds = np.abs((S / panel[0] + 0.5) % 1 - 0.5) * panel[0]
    dt = np.abs((T / panel[1] + off * 0.5 + 0.5) % 1 - 0.5) * panel[1]
    seam = np.minimum(ds, dt)
    alb = np.broadcast_to(lin(paint), S.shape + (3,)).copy()
    if marks:
        alb = marks(alb, S, T, lambda *a, **k: words(S.shape, *a, ppt=ppt, **k))
    alb = alb * (1 + 0.10 * tone)[..., None] * (1 + 0.10 * N(2.2, 3, 3))[..., None]
    # what is torn away
    jag = ragged * (N(3.5, 4, 5) + 0.5 * N(11, 2, 6))
    far = np.full(S.shape, 9.0)
    for a, b, c, d in holes:
        q = np.maximum(np.maximum(a - S, S - b), np.maximum(c - T, T - d))
        far = np.minimum(far, q + jag)
    step = 0.45 * panel[0] * (np.random.default_rng(seed + 2).uniform(-1, 1, 64)[(row.astype(int)) % 64])
    if broken[0] is not None:
        far = np.minimum(far, S - broken[0] + jag * 1.3 + step * 0.6)
    if broken[1] is not None:
        far = np.minimum(far, broken[1] - S + jag * 1.3 + step * 0.6)
    alpha = (far > 0).astype(float)
    for a, b, c, d in cut:
        q = np.maximum(np.maximum(a - S, S - b), np.maximum(c - T, T - d))
        alpha *= q > 0
        alb = mix(alb, lin('#4c4c49'), smooth(0.035, 0.028, q) * 0.8)
    # paint gone to bare metal: at the seams, in scuffs, round the tears
    chip = N(9, 5, 7) + 0.55 * N(2.4, 3, 8) + 0.9 * smooth(0.02, 0.0, seam) - 1.75 + 1.0 * wear + 1.5 * smooth(0.10, 0.0, far)
    chip = smooth(0.0, 0.10, chip)
    scuff = smooth(0.55, 1.1, N(3, 5, 9, 0.35, 2.2) + 0.5 * wear - 0.3) * 0.5
    met = np.clip(np.maximum(chip, scuff * 0.7), 0, 1)
    alb = mix(alb, lin(bare) * (1 + 0.25 * N(14, 3, 10))[..., None], met)
    # rust, and the dirt that runs down from it
    ru = smooth(0.0, 0.35, N(4.2, 5, 11) + 0.8 * chip + 0.5 * smooth(0.03, 0, seam) - 1.75 + 1.1 * rust)
    alb = mix(alb, mix(lin('#7a4526'), lin('#4b2a1b'), smooth(-0.6, 0.8, N(13, 3, 12))), ru * 0.9)
    round_ = ((T / G - top + 0.5) % 1) - 0.5
    fall = np.abs(round_) * G
    run = noise(S * 26, fall * 1.6 + 7, seed=seed + 21, octaves=3) + 0.6 * noise(S * 7, fall * 1.0, seed=seed + 22, octaves=2)
    run = smooth(0.35, 1.3, run) * smooth(0.02, 0.25, fall)
    alb = mix(alb, lin(grime), np.clip(run * dirt * 0.75, 0, 1))
    alb = mix(alb, lin(grime) * 0.8, np.clip(smooth(-0.1, 1.2, N(1.7, 5, 13)) * dirt * 0.45, 0, 1))
    alb = mix(alb, lin(grime) * 0.35, seams * smooth(line * 1.5, line * 0.4, seam))
    # soot round the tears, the torn edge itself bright
    so = np.clip(smooth(0.34, 0.0, far + 0.10 * N(5, 4, 14)) * soot, 0, 1)
    alb = mix(alb, np.array([0.012, 0.011, 0.010]), so * 0.86)
    lip = smooth(0.016, 0.004, far) * smooth(-0.2, 0.6, N(8, 2, 15))
    alb = mix(alb, lin('#b0aca4'), lip * 0.8)
    if dust is not None:
        c, k = dust
        up = smooth(0.30, 0.05, np.abs(round_)) if k < 2 else 1
        lay = smooth(0.1, 0.9, N(2.6, 5, 16) + 0.5 * N(9, 3, 17) + 1.6 * up * min(k, 1) - 0.6)
        alb = mix(alb, lin(c) * (1 + 0.12 * N(20, 2, 18))[..., None], lay * min(k, 1) * 0.92)
        met, ru = met * (1 - lay), ru * (1 - lay)
        chip = chip * (1 - lay)
    hgt = 0.5 - 0.5 * smooth(line * 1.6, 0, seam) - 0.10 * met + 0.10 * ru * N(16, 3, 19) + 0.05 * N(1.6, 2, 20) + 0.05 * tone
    # rows of rivets beside the seams
    rv = smooth(0.0065, 0.003, np.hypot((T / 0.045 % 1 - 0.5) * 0.045, ds - 0.022)) + smooth(0.0065, 0.003, np.hypot((S / 0.045 % 1 - 0.5) * 0.045, dt - 0.022))
    hgt = hgt + 0.18 * np.clip(rv, 0, 1)
    rough = np.clip(0.55 + 0.12 * N(6, 3, 23) + 0.3 * ru + 0.25 * so - 0.14 * met, 0.2, 1)
    metal = np.clip(met * (1 - ru) * (1 - so) * metalled + lip * 0.6, 0, 1)
    for a, b, c, d in glass:
        q = np.maximum(np.abs(S - (a + b) / 2) - (b - a) / 2, np.abs(T - (c + d) / 2) - (d - c) / 2)
        g, fr = smooth(0.004, -0.004, q), smooth(0.022, 0.016, np.abs(q - 0.006))
        alb = mix(mix(alb, lin('#2b2a27'), fr * 0.8), lin('#0b0f11') + 0.05 * smooth(0.2, 1.2, N(5, 4, 24))[..., None], g)
        rough, metal, hgt = mix(rough, 0.16 + 0.3 * smooth(0.0, 1.0, N(6, 4, 25)), g), metal * (1 - g), mix(hgt, 0.25, g)
    return dict(alb=np.clip(alb, 0.002, 0.95), rough=rough, metal=metal, hgt=np.clip(hgt, 0, 1), alpha=alpha, gap=far, L=L, G=G, ppt=ppt)


def concrete(w, h, ppt=200, seed=0, base='#918d82', lift=0.3, bay=0.6, stain=0.6, moss=0.3, wet=None, foot=0.25, marks=None, wear=0.4):
    """The pictures of old poured concrete, w tiles along and h down (rows from its top edge): the boards' and the lifts' lines, no two pours
    quite one tone, dirt and lime run down from the joints, moss toward its `foot`, its edges knocked. wet: (from, to along), dark and slick."""
    W, H = int(w * ppt), int(h * ppt)
    S, T = np.meshgrid((np.arange(W) + 0.5) / ppt, (np.arange(H) + 0.5) / ppt)
    N = lambda f, o=4, k=0, sx=1.0, sy=1.0: noise(S * f * sx, T * f * sy, 0.37 * k, seed=seed + k, octaves=o)
    col, row = np.floor(S / bay).astype(int), np.floor(T / lift).astype(int)
    R = np.random.default_rng(seed)
    tone = R.uniform(-1, 1, (64, 64))[col % 64, row % 64]
    ds, dt = np.abs((S / bay + 0.5) % 1 - 0.5) * bay, np.abs((T / lift + 0.5) % 1 - 0.5) * lift
    alb = np.broadcast_to(lin(base), S.shape + (3,)).copy() * (1 + 0.09 * tone + 0.16 * N(1.6, 5, 1) + 0.10 * N(9, 4, 2) + 0.06 * N(40, 2, 3))[..., None]
    if marks:
        alb = marks(alb, S, T, lambda *a, **k: words(S.shape, *a, ppt=ppt, **k))
    run = noise(S * 17, T * 1.1 + 3, seed=seed + 21, octaves=4) + 0.7 * noise(S * 5, T * 0.7, seed=seed + 22, octaves=3)
    run = smooth(0.10, 1.25, run) * smooth(0, 0.12, T)
    alb = mix(alb, lin('#3a382f'), np.clip(run * stain, 0, 0.85))
    lime = smooth(0.85, 1.5, noise(S * 13, T * 0.9 + 9, seed=seed + 23, octaves=3) + 0.35 * smooth(0.05, 0, ds)) * smooth(0, 0.2, T)
    alb = mix(alb, lin('#c4c0b2'), 0.45 * lime * stain)
    alb = mix(alb, lin('#45433a'), 0.55 * smooth(0.1, 1.2, N(1.1, 5, 5)) * stain)
    joint = np.maximum(smooth(0.010, 0.003, ds), 0.8 * smooth(0.008, 0.002, dt))
    alb = mix(alb, lin('#2c2a24'), 0.75 * joint)
    m = smooth(0.35, 1.0, N(5, 5, 7) + 1.5 * smooth(foot, 0, h - T) + 0.8 * joint + moss - 0.45) * min(1, moss * 2.5)
    alb = mix(alb, lin('#3f4a26') * (1 + 0.3 * N(30, 2, 8))[..., None], m * 0.85)
    chip = smooth(0.0, 0.10, N(7, 5, 9) + 0.9 * smooth(0.02, 0, np.minimum(ds, dt)) - 1.65 + wear)
    alb = mix(alb, lin('#6f6a5e') * (1 + 0.35 * N(50, 2, 10))[..., None], chip * 0.8)
    rough = np.clip(0.88 + 0.08 * N(6, 3, 11), 0.5, 1)
    if wet is not None:
        q = smooth(0.10, 0.0, np.maximum(wet[0] - S, S - wet[1]) + 0.05 * N(3, 3, 12)) * smooth(0.0, 0.7, 1 + 0.5 * N(4, 4, 13, 3, 0.5))
        alb = alb * (1 - 0.62 * q)[..., None] + lin('#1d2317') * (0.10 * q)[..., None]
        rough = rough * (1 - 0.55 * q)
    hgt = np.clip(0.55 - 0.45 * joint - 0.30 * chip + 0.06 * N(45, 3, 14) + 0.08 * N(6, 3, 15) + 0.05 * tone + 0.12 * m * N(35, 2, 16), 0, 1)
    return dict(alb=np.clip(alb, 0.002, 0.95), rough=rough, metal=np.zeros(S.shape), hgt=hgt, alpha=np.ones(S.shape), L=w, G=h, ppt=ppt)


def at_map(A, u, v):
    """The value of a skin's map at u along, v round (0..1)."""
    h, w = A.shape[:2]
    return ndimage.map_coordinates(A, [np.asarray(v) % 1 * h - 0.5, np.asarray(u) * w - 0.5], order=1, mode='nearest')


def ring(a, wide, high, n=3.0, flat=0.0):
    """A cross-section: at angle a (0..TAU, from the right side up and over), wide by high (halves), rounder for a small n, boxy for a big one."""
    c, s = np.cos(a), np.sin(a)
    k = (np.abs(c) ** n + np.abs(s) ** n) ** (-1 / n)
    y, z = c * k * wide, s * k * high
    if flat:
        z = np.where(z < 0, z * (1 - flat), z)
    return y, z


def hull(name, maps, form, place, mat, nu=200, nv=180, dent=0.02, curl=0.07, seed=0):
    """A hull out of a skin (`skin`, `painted`). form(u) -> (x, y0, z0, half width, half height, squareness) along it, u 0..1.
    Dented all over, its torn edges curled in and out. Returns its points (nu, nv, 3) in the scene."""
    u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv + 1), indexing='ij')
    x, y0, z0, w, h, n = [np.broadcast_to(np.asarray(q, float), u.shape) for q in form(u)]
    y, z = ring(v * TAU, w, h, n)
    gap = at_map(maps['gap'], u, v)
    k = 1 + dent * noise(u * 5, np.cos(v * TAU) * 1.6, np.sin(v * TAU) * 1.6, seed=seed + 40, octaves=3)
    k = k + curl * np.exp(-np.maximum(gap, 0) / 0.09) * (noise(u * 9, v * 14, seed=seed + 41, octaves=2) + 0.2) / np.maximum(np.minimum(w, h), 0.05) * 0.35
    P = place(np.stack([x, y0 + y * k, z0 + z * k], -1))
    U = np.stack([u, 1 - v], -1)
    mesh(name, P.reshape(-1, 3), quads(nu, nv + 1)[:, ::-1], mat, uv=U.reshape(-1, 2))
    return P


def ribs(name, form, place, at, mat, inner=0.95, wide=0.02, deep=0.035, part=(0, 1), stringers=0, run=(0, 1), bent=0.0, seed=0):
    """The frames inside a hull (rings at `at` along it, 0..1) and the stringers that tie them, seen where the skin is gone."""
    m = 72
    v = np.linspace(part[0], part[1], m) * TAU
    for i, u in enumerate(at):
        x, y0, z0, w, h, n = [float(np.asarray(q)) for q in form(np.float64(u))]
        b = bent * noise(v * 0.7, i * 3.1 + seed, octaves=2)
        rows = []
        for dx, k in ((-wide / 2, inner), (wide / 2, inner), (wide / 2, inner - deep / max(min(w, h), 0.05)), (-wide / 2, inner - deep / max(min(w, h), 0.05))):
            y, z = ring(v, w * k, h * k, n)
            rows.append(np.stack([x + dx + b * 0.5, y0 + y * (1 + b), z0 + z * (1 + b)], -1))
        P = np.stack(rows, 1)
        mesh(f'{name}-r{i}', place(P.reshape(-1, 3)), quads(m, 4, True), mat)
    for j in range(stringers):
        a = (part[0] + (part[1] - part[0]) * (j + 0.5) / stringers) * TAU
        q = np.linspace(run[0], run[1], 30)
        x, y0, z0, w, h, n = [np.broadcast_to(np.asarray(t, float), q.shape) for t in form(q)]
        y, z = ring(np.full(30, a), w * inner, h * inner, n)
        wob = bent * 0.5 * noise(q * 6, j + seed, octaves=2)
        tube(f'{name}-s{j}', place(np.stack([x, y0 + y * (1 + wob), z0 + z * (1 + wob)], -1)), 0.008, mat, 5)


def lathe(name, xs, rs, mat, place, sides=40, uv=True, dent=0.0, seed=0, part=1.0):
    """A turned shape along x: radius rs at xs (an engine, a dish, a tank)."""
    xs, rs = np.asarray(xs, float), np.asarray(rs, float)
    a = np.linspace(0, TAU * part, sides + 1)
    k = 1 + dent * noise(xs[:, None] * 5, np.cos(a)[None] * 1.5, np.sin(a)[None] * 1.5, seed=seed, octaves=3)
    P = np.stack([np.repeat(xs[:, None], sides + 1, 1), rs[:, None] * np.cos(a)[None] * k, rs[:, None] * np.sin(a)[None] * k], -1)
    s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(xs), np.diff(rs)))])
    U = np.stack(np.broadcast_arrays((s / s[-1])[:, None], (a / TAU)[None]), -1)
    return mesh(name, place(P.reshape(-1, 3)), quads(len(xs), sides + 1)[:, ::-1], mat, uv=U.reshape(-1, 2))


def wing(name, root, tip, mat, place, thick=0.10, nu=60, nv=40, dent=0.02, seed=0, snap=0.0):
    """A wing or a fin: from its root ((leading x, trailing x), y, z) to its tip, `thick` of its chord deep; snap: its tip torn ragged."""
    (r0, r1), ry, rz = root
    (t0, t1), ty, tz = tip
    s, t = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, 2 * nv), indexing='ij')
    q = np.where(t < 0.5, t * 2, 2 - t * 2)
    end = 1 + snap * noise(q * 5, seed, octaves=3) if snap else 1
    ss = s * end
    a, b = r0 + (t0 - r0) * ss, r1 + (t1 - r1) * ss
    c = b - a
    f = 5 * thick * (0.2969 * np.sqrt(q) - 0.126 * q - 0.3516 * q ** 2 + 0.2843 * q ** 3 - 0.1036 * q ** 4)
    z = rz + (tz - rz) * ss + np.where(t < 0.5, 1, -1) * f * np.abs(c) + dent * noise(ss * 3, q * 3, seed=seed + 3, octaves=3)
    P = np.stack([a + c * q, ry + (ty - ry) * ss, z], -1)
    U = np.stack([ss, np.where(t < 0.5, q * 0.5, 1 - q * 0.5)], -1)
    F = quads(nu, 2 * nv)
    # its two ends closed
    ends = []
    for r in (0, nu - 1):
        j = np.arange(nv - 1)
        ends.append(np.stack([r * 2 * nv + j, r * 2 * nv + j + 1, r * 2 * nv + 2 * nv - 2 - j, r * 2 * nv + 2 * nv - 1 - j], -1))
    F = np.concatenate([F, ends[0], ends[1][:, ::-1]])
    if ry > ty:
        F = F[:, ::-1]
    mesh(name, place(P.reshape(-1, 3)), F, mat, uv=U.reshape(-1, 2))
    return place(P.reshape(-1, 3)).reshape(P.shape)


# ------------------------------------------------------------------------------------------------- the earth it lies in

class Earth:
    """The ground a thing has broken, thrown up and lies in: a height field over the picture's own piece of land, in the region's own
    earth, fading into the game's ground in crumbs. `own`: how much of the spot is this earth (0..1), from which its outline comes."""
    def __init__(s, wide, deep, biome=None, n=760, seed=0, colour=None, off=(0.3, 0.7), middle=(0, 0)):
        s.n, s.seed, s.biome = n, seed, biome
        s.m = int(n * deep / wide)
        s.x, s.y = np.meshgrid(np.linspace(-wide / 2, wide / 2, n) + middle[0], np.linspace(-deep / 2, deep / 2, s.m) + middle[1])
        s.step = wide / (n - 1)
        s.h, s.own = np.zeros(s.x.shape), np.zeros(s.x.shape)
        if biome:
            im = np.asarray(Image.open(f'{GAME}/art/biomes/{biome}/land-ground.webp').convert('RGB'), float) / 255
            k = im.shape[0] / 4.0
            g = [ndimage.map_coordinates(im[..., c], [(-s.y * SL + off[1] * 4) * k, (s.x + off[0] * 4) * k], order=1, mode='grid-wrap') for c in range(3)]
            s.c = lin(np.stack(g, -1))
            if colour is not None:  # (as the game shows it there, its drifts and shade laid in)
                s.c = s.c * (lin(colour) / np.median(s.c.reshape(-1, 3), 0))
        else:
            s.c = np.broadcast_to(lin(colour), s.x.shape + (3,)).copy()
        s.rough, s.c0 = np.full(s.x.shape, 0.95), s.c

    def N(s, f, o=4, k=0, sx=1.0, sy=1.0):
        return noise(s.x * f * sx + 31, s.y * f * sy + 17, 0.41 * k, seed=s.seed + k, octaves=o)

    def under(s, P, low=0.03, high=0.35, lowest=True):
        """How far each spot is from where the thing P (points in the scene) goes into the ground, and the way there: (distance, nearest dy)."""
        Q = P.reshape(-1, 3)
        Q = Q[Q[:, 2] < high] if high is not None else Q
        i = np.clip(((Q[:, 0] - s.x[0, 0]) / s.step).round().astype(int), 0, s.n - 1)
        j = np.clip(((Q[:, 1] - s.y[0, 0]) / (s.y[1, 0] - s.y[0, 0])).round().astype(int), 0, s.m - 1)
        M = np.zeros(s.x.shape, bool)
        M[j, i] = True
        M = ndimage.binary_closing(M, iterations=6)
        M = ndimage.binary_fill_holes(M)
        out = ndimage.distance_transform_edt(~M, sampling=(s.y[1, 0] - s.y[0, 0], s.step))
        inn = ndimage.distance_transform_edt(M, sampling=(s.y[1, 0] - s.y[0, 0], s.step))
        return out - inn

    def bank(s, d, high, wide, rough=0.4, seed=3, own=1.0, reach=1.6):
        """Earth thrown up against a thing `d` away (from `under`): highest at its foot, uneven, its own ground as far as `reach` widths."""
        k = np.clip(1 + rough * 1.5 * s.N(2.3, 3, seed), 0.05, 3)
        s.h = np.maximum(s.h, high * k * np.exp(-np.maximum(d, 0) / (wide * np.clip(k, 0.5, 1.6))))
        s.own = np.maximum(s.own, own * smooth(wide * reach * 1.5, wide * 0.4, d + wide * 0.8 * s.N(1.8, 4, seed + 1)))

    def furrow(s, pts, wide, deep, seed=5, berm=0.8, own=1.0):
        """A track dug along points on the ground: sunk in the middle, its earth pushed up along both sides."""
        P = np.asarray(pts, float)
        d = np.full(s.x.shape, 9.0)
        t = np.zeros(s.x.shape)
        L = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))])
        for a, b, l0, l1 in zip(P[:-1], P[1:], L[:-1], L[1:]):
            ab = b - a
            q = np.clip(((s.x - a[0]) * ab[0] + (s.y - a[1]) * ab[1]) / (ab @ ab), 0, 1)
            e = np.hypot(s.x - a[0] - q * ab[0], s.y - a[1] - q * ab[1])
            m = e < d
            d, t = np.where(m, e, d), np.where(m, (l0 + q * (l1 - l0)) / L[-1], t)
        w = wide * (1 + 0.25 * s.N(1.7, 3, seed))
        r = d / w
        k = 1 + 0.5 * s.N(3.1, 3, seed + 1)
        s.h += -deep * np.exp(-(r / 0.75) ** 4) + berm * deep * k * np.exp(-((r - 1.25) / 0.38) ** 2)
        s.own = np.maximum(s.own, own * smooth(2.4, 1.3, r + 0.5 * s.N(2.6, 4, seed + 2)))
        return r, t

    def crumbs(s, k=1.0, f=7):
        """Clods, lumps and grain all over what is dug up."""
        s.h += s.own * k * (0.022 * s.N(f, 5, 9) + 0.010 * np.abs(s.N(f * 3.1, 3, 10)) + 0.004 * s.N(f * 9, 2, 11))

    def tint(s, colour, where, k=1.0):
        s.c = mix(s.c, lin(colour) * (0.75 + 0.5 * (s.c.mean(-1) / np.median(s.c.mean(-1))))[..., None] if k < 2 else np.broadcast_to(lin(colour), s.c.shape), np.clip(where * min(k, 1), 0, 1))

    def shade(s, where, k):
        """Damp or dry: that much darker (or lighter) there."""
        s.c = s.c * (1 + (k - 1) * np.clip(where, 0, 1))[..., None]

    def lay(s, name='earth', relief=0.02, spec=0.25, edge=0.5, soft=0.22, chance=1.0, border=0.14):
        """Into the scene. The outline: where `own` (with chance in it, less for sand) passes `edge`, over `soft`; faded out over `border` of the way in."""
        x0, x1, y0, y1 = s.x[0, 0], s.x[0, -1], s.y[0, 0], s.y[-1, 0]
        rim = np.minimum(np.minimum(s.x - x0, x1 - s.x), np.minimum(s.y - y0, y1 - s.y)) # (nothing of it reaches the picture's border)
        s.own = s.own * smooth(0.02, border * min(x1 - x0, y1 - y0), rim + 0.10 * s.N(1.5, 3, 14))
        a = smooth(edge - soft, edge + soft, s.own + chance * (0.20 * s.N(9, 4, 12) + 0.12 * s.N(28, 2, 13)))
        a = np.where(s.own <= 0.02, 0, a)
        g = eye(np.median(s.c0.reshape(-1, 3), 0))
        mul, add = map(np.array, GROUND[HOUR])
        s.c = s.c * np.clip(lin(np.clip(g * mul + add, 0, 1)) / lin(g) / falls(HOUR), 0.2, 4) # (as the game's ground looks at this hour)
        M = Mat(name)
        p, t = M.n('BsdfPrincipled'), M.tex(name + '-c', np.concatenate([s.c, a[..., None]], -1)[::-1])
        r = M.tex(name + '-r', s.rough[::-1])
        M.l(t.outputs[0], p.inputs['Base Color'])
        M.l(r.outputs[0], p.inputs['Roughness'])
        p.inputs['Specular IOR Level'].default_value = spec
        nz, co, b = M.n('TexNoise'), M.n('NewGeometry'), M.n('Bump')
        nz.inputs['Scale'].default_value, nz.inputs['Detail'].default_value = 60, 5
        M.l(co.outputs['Position'], nz.inputs['Vector'])
        M.l(nz.outputs[0], b.inputs['Height'])
        b.inputs['Distance'].default_value = relief
        rr = M.n('Math', operation='MULTIPLY')
        rr.inputs[1].default_value = 0.9
        M.l(r.outputs[0], rr.inputs[0])
        M.l(rr.outputs[0], b.inputs['Strength'])
        M.l(b.outputs[0], p.inputs['Normal'])
        tr, mx = M.n('BsdfTransparent'), M.n('MixShader')
        M.l(t.outputs[1], mx.inputs[0])
        M.l(tr.outputs[0], mx.inputs[1])
        M.l(p.outputs[0], mx.inputs[2])
        M.l(mx.outputs[0], M.out.inputs[0])
        u, v = np.meshgrid(np.linspace(0, 1, s.n), np.linspace(0, 1, s.m))
        z = np.where(a > 0, s.h, 0) * smooth(0, 0.6, a) + 0.002
        # (its outermost rim taken off, where nothing of it shows)
        F = quads(s.m, s.n)
        F = F[(a.ravel()[F] > 0).any(1)]
        s.z, s.a = z, a
        FLOOR['but'] = (s.x, s.y, a)
        o = mesh(name, np.stack([s.x, s.y, z], -1).reshape(-1, 3), F[:, ::-1], M.m, uv=np.stack([u, v], -1).reshape(-1, 2))
        return o

    def water(s, level, colour='#161a14', rough=0.06, seed=0, scum=None):
        """Standing water, up to `level`, wherever the earth (laid already) goes deeper."""
        F = quads(s.m, s.n)[:, ::-1]
        F = F[(s.a.ravel()[F] > 0.99).all(1) & (s.z.ravel()[F] < level + 0.012).any(1)]
        if not len(F):
            return
        M = Mat('water')
        p, nz, co, b = M.n('BsdfPrincipled'), M.n('TexNoise'), M.n('NewGeometry'), M.n('Bump')
        nz.inputs['Scale'].default_value, nz.inputs['Detail'].default_value = 7, 3
        M.l(co.outputs['Position'], nz.inputs['Vector'])
        M.l(nz.outputs[0], b.inputs['Height'])
        b.inputs['Distance'].default_value = 0.006
        M.l(b.outputs[0], p.inputs['Normal'])
        p.inputs['Base Color'].default_value, p.inputs['Roughness'].default_value, p.inputs['Specular IOR Level'].default_value = (*lin(colour), 1), rough, 0.7
        if scum:
            n2, r, m = M.n('TexNoise'), M.n('MapRange'), M.n('Mix', data_type='RGBA')
            n2.inputs['Scale'].default_value, n2.inputs['Detail'].default_value = 9, 7
            M.l(co.outputs['Position'], n2.inputs['Vector'])
            r.inputs[1].default_value, r.inputs[2].default_value = 0.52, 0.60
            M.l(n2.outputs[0], r.inputs[0])
            M.l(r.outputs[0], m.inputs[0])
            m.inputs[6].default_value, m.inputs[7].default_value = (*lin(colour), 1), (*lin(scum), 1)
            M.l(m.outputs[2], p.inputs['Base Color'])
            M.l(r.outputs[0], p.inputs['Roughness'])
        M.l(p.outputs[0], M.out.inputs[0])
        mesh('water', np.stack([s.x, s.y, np.full(s.x.shape, level)], -1).reshape(-1, 3), F, M.m)

    def height(s, x, y):
        q = [(np.atleast_1d(y) - s.y[0, 0]) / (s.y[1, 0] - s.y[0, 0]), (np.atleast_1d(x) - s.x[0, 0]) / s.step]
        z = ndimage.map_coordinates(s.z, q, order=1, mode='nearest')
        return float(z[0]) if np.ndim(x) == 0 else z


def stones(name, xyr, mat, height=None, seed=0, flat=0.7, sink=0.3, rough=0.35, detail=3, cut=True, soft=True):
    """Broken stones, clods, rubble: (x, y, size) each, all in one mesh, faceted by chance (soft=False: sharp, as if just broken)."""
    me = bpy.data.meshes.new('ico')
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1)
    V0 = np.array([v.co[:] for v in bm.verts])
    F0 = np.array([[v.index for v in f.verts] for f in bm.faces])
    bm.free()
    bpy.data.meshes.remove(me)
    R = np.random.default_rng(seed)
    Vs, Fs, n = [], [], 0
    for i, (x, y, r) in enumerate(xyr):
        V = V0.copy()
        if cut:  # (flat faces struck off it)
            for _ in range(9):
                d = R.normal(size=3)
                d /= np.linalg.norm(d)
                c = R.uniform(0.55, 0.85)
                e = V @ d
                V = V - np.maximum(e - c, 0)[:, None] * d
        V = V * (1 + rough * 0.5 * noise(V[:, 0] * 1.3 + i * 7.7, V[:, 1] * 1.3, V[:, 2] * 1.3, seed=seed, octaves=3))[:, None]
        V = V * np.array([R.uniform(0.8, 1.35), R.uniform(0.75, 1.1), flat * R.uniform(0.7, 1.15)]) @ rot(R.uniform(0, 360), R.uniform(-20, 20), R.uniform(-20, 20)).T
        z = float(height(x, y)) if height is not None else 0
        Vs.append(V * r + [x, y, z + r * flat * (1 - sink) * 0.6])
        Fs.append(F0 + n)
        n += len(V)
    if Vs:
        return mesh(name, np.concatenate(Vs), np.concatenate(Fs), mat, soft=soft)


def quarry(name, xyzr, mat, seed=0, detail=4, flat=0.8, cuts=15):
    """Broken quarry stone and fallen crag: (x, y, z, size) each, z where its middle stands. Struck into flat faces that meet in sharp edges,
    split along a bed or two, no two alike: long ones, slabs, wedges. All in one mesh; `rubble` is what they are made of."""
    import bmesh
    me = bpy.data.meshes.new('ico')
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1)
    V0 = np.array([v.co[:] for v in bm.verts])
    F0 = np.array([[v.index for v in f.verts] for f in bm.faces])
    bm.free()
    bpy.data.meshes.remove(me)
    R = np.random.default_rng(seed)
    Vs, Fs, Cs, n = [], [], [], 0
    for i, (x, y, z, r) in enumerate(xyzr):
        V = V0 * 1.35
        bed = R.normal(size=3) * [0.35, 0.35, 1]
        bed /= np.linalg.norm(bed)
        for k in range(cuts): # (its faces: three pairs nearly square to each other, as rock breaks, then odd corners)
            d = bed if k < 2 else R.normal(size=3)
            if 2 <= k < 6:
                d = d - bed * (d @ bed)
            d = d / np.linalg.norm(d) * (1 if k % 2 else -1)
            e = V @ d
            V = V - np.maximum(e - R.uniform(0.48, 0.80), 0)[:, None] * d
        q = V @ bed
        V = V * (1 - 0.05 * (np.abs((q * R.uniform(2.0, 3.2) + R.uniform()) % 1 - 0.5) > 0.44))[:, None] # (a crack along its bed)
        V = V * (1 + 0.045 * noise(V[:, 0] * 3 + i * 7.7, V[:, 1] * 3, V[:, 2] * 3, seed=seed, octaves=4))[:, None]
        V = V * np.array([R.uniform(0.85, 1.5), R.uniform(0.75, 1.1), flat * R.uniform(0.75, 1.2)]) @ rot(R.uniform(0, 360), R.uniform(-28, 28), R.uniform(-28, 28)).T
        Vs.append(V * r + [x, y, z])
        Fs.append(F0 + n)
        Cs.append(np.full((len(V), 3), R.uniform(0.72, 1.22)) * [1, R.uniform(0.97, 1.01), R.uniform(0.92, 1.02)])
        n += len(V)
    if Vs:
        return mesh(name, np.concatenate(Vs), np.concatenate(Fs), mat, col=np.concatenate(Cs), soft=False)


def rubble(name, colour='#74726d', grain=26.0, wet=0.0):
    """What `quarry` is made of: neutral grey rock, each stone its own tone, fine cracks through it, dust in the hollows."""
    M = Mat(name)
    p, co = M.n('BsdfPrincipled'), M.n('NewGeometry')
    p.inputs['Roughness'].default_value, p.inputs['Specular IOR Level'].default_value = 0.92 - 0.4 * wet, 0.3
    n1, n2, vo = M.n('TexNoise'), M.n('TexNoise'), M.n('TexVoronoi', feature='DISTANCE_TO_EDGE')
    n1.inputs['Scale'].default_value, n1.inputs['Detail'].default_value = grain * 0.45, 8
    n2.inputs['Scale'].default_value, n2.inputs['Detail'].default_value = grain * 3, 4
    vo.inputs['Scale'].default_value = grain * 0.27
    for t in (n1, n2):
        M.l(co.outputs['Position'], t.inputs['Vector'])
    wob = M.n('VectorMath', operation='MULTIPLY_ADD') # (the cracks wander)
    wob.inputs[1].default_value = (0.06, 0.06, 0.06)
    M.l(n1.outputs[1], wob.inputs[0])
    M.l(co.outputs['Position'], wob.inputs[2])
    M.l(wob.outputs[0], vo.inputs['Vector'])
    cr, tone = M.n('MapRange'), M.n('MapRange')
    cr.inputs[1].default_value, cr.inputs[2].default_value, cr.inputs[3].default_value = 0.0, 0.030, 0.35
    M.l(vo.outputs[0], cr.inputs[0])
    tone.inputs[1].default_value, tone.inputs[2].default_value, tone.inputs[3].default_value, tone.inputs[4].default_value = 0.3, 0.7, 0.62, 1.28
    M.l(n1.outputs[0], tone.inputs[0])
    mul = M.n('Math', operation='MULTIPLY')
    M.l(cr.outputs[0], mul.inputs[0])
    M.l(tone.outputs[0], mul.inputs[1])
    at, a, b = M.n('VertexColor', layer_name='Col'), M.n('VectorMath', operation='SCALE'), M.n('VectorMath', operation='MULTIPLY')
    M.l(at.outputs[0], a.inputs[0])
    M.l(mul.outputs[0], a.inputs['Scale'])
    M.l(a.outputs[0], b.inputs[0])
    b.inputs[1].default_value = tuple(lin(colour) * (1 - 0.5 * wet))
    M.l(b.outputs[0], p.inputs['Base Color'])
    h, bu = M.n('Math', operation='MULTIPLY_ADD'), M.n('Bump')
    h.inputs[1].default_value = 0.35
    M.l(n2.outputs[0], h.inputs[0])
    M.l(cr.outputs[0], h.inputs[2])
    bu.inputs['Distance'].default_value = 0.012
    M.l(h.outputs[0], bu.inputs['Height'])
    M.l(bu.outputs[0], p.inputs['Normal'])
    M.l(p.outputs[0], M.out.inputs[0])
    return M.m


def scatter(n, wide, deep, where, seed=0, small=0.012, big=0.05, power=2.2, middle=(0, 0)):
    """Up to n spots (x, y, size) by chance, thickest where where(x, y) is near 1; many small, few big."""
    R = np.random.default_rng(seed)
    out = []
    for _ in range(n * 30):
        if len(out) >= n:
            break
        x, y = R.uniform(-wide / 2, wide / 2) + middle[0], R.uniform(-deep / 2, deep / 2) + middle[1]
        if R.uniform() < where(x, y):
            out.append((x, y, small + (big - small) * R.uniform() ** power))
    return out


def blades(name, roots, mat, colours, high=(0.25, 0.5), wide=0.012, lean=0.35, seed=0, height=None, bend=0.5, wind=(0.2, -0.1)):
    """Grass or reeds: thin bent blades from the spots `roots` (x, y), each its own height, lean and colour."""
    R = np.random.default_rng(seed)
    k, Vs, Fs, Cs, n = 7, [], [], [], 0
    cols = [lin(c) for c in colours]
    for x, y in roots:
        h, a = R.uniform(*high), R.uniform(0, TAU)
        d = np.array([math.cos(a), math.sin(a)]) * abs(R.normal(0, lean)) + np.asarray(wind)
        t = np.linspace(0, 1, k)[:, None]
        z0 = float(height(x, y)) if height is not None else 0
        c = np.concatenate([np.array([[x, y]]) + d * h * (0.35 * t + bend * t ** 2), z0 - 0.02 + h * (t - 0.32 * np.hypot(*d) * t ** 2)], 1)
        e = np.array([-math.sin(a + 0.7), math.cos(a + 0.7), 0]) * wide * R.uniform(0.7, 1.3)
        w = (1 - t ** 2.2) * 0.9 + 0.1
        V = np.stack([c - e * w, c + e * w], 1).reshape(-1, 3)
        Vs.append(V)
        i = np.arange(k - 1) * 2
        Fs.append(np.stack([i, i + 1, i + 3, i + 2], -1) + n)
        col = cols[R.integers(len(cols))] * R.uniform(0.7, 1.25)
        Cs.append(np.repeat(col[None] * (0.45 + 0.65 * np.repeat(t, 2, 0)), 1, 0))
        n += len(V)
    return mesh(name, np.concatenate(Vs), np.concatenate(Fs), mat, col=np.clip(np.concatenate(Cs), 0, 1))


def litter(name, spots, mat, colours, size=(0.018, 0.034), seed=0, height=None, up=0.006, tilt=35):
    """Fallen leaves: (x, y) or (x, y, z) each, small curled pointed leaves lying every way."""
    R = np.random.default_rng(seed)
    o = np.array([[-1, 0], [-0.35, 0.55], [0.35, 0.5], [1, 0], [0.35, -0.5], [-0.35, -0.55]])
    Vs, Fs, Cs, n = [], [], [], 0
    cols = [lin(c) for c in colours]
    for q in spots:
        r = R.uniform(*size)
        V = np.concatenate([o * r, (np.abs(o[:, 1:]) * 0.5 - np.abs(o[:, :1]) * 0.15) * r], 1) * [1, R.uniform(0.7, 1.1), R.uniform(-0.6, 1.4)]
        V = V @ rot(R.uniform(0, 360), R.normal(0, tilt * 0.5), R.normal(0, tilt * 0.5)).T
        z = q[2] if len(q) > 2 else (float(height(q[0], q[1])) if height is not None else 0)
        Vs.append(V + [q[0], q[1], z + up + R.uniform(0, 0.012)])
        Fs.append(np.array([[0, 5, 4, 1], [1, 4, 3, 2]]) + n)
        Cs.append(np.repeat((cols[R.integers(len(cols))] * R.uniform(0.6, 1.2))[None], 6, 0))
        n += 6
    return mesh(name, np.concatenate(Vs), np.concatenate(Fs), mat, col=np.clip(np.concatenate(Cs), 0, 1), soft=False)


# ------------------------------------------------------------------------------------------------- the light and the picture

def _world(H, share):
    """The sky: brighter toward the sun, with a little cloud in it for metal to show; `share`: how much light it gives level ground (r, g, b)."""
    w = bpy.data.worlds.new('sky')
    bpy.context.scene.world = w
    w.use_nodes = True
    t = w.node_tree
    t.nodes.clear()
    out, bg, co = t.nodes.new('ShaderNodeOutputWorld'), t.nodes.new('ShaderNodeBackground'), t.nodes.new('ShaderNodeTexCoord')
    nz, dot, a, b = t.nodes.new('ShaderNodeTexNoise'), t.nodes.new('ShaderNodeVectorMath'), t.nodes.new('ShaderNodeMath'), t.nodes.new('ShaderNodeMath')
    nz.inputs['Scale'].default_value, nz.inputs['Detail'].default_value = 2.2, 4
    dot.operation = 'DOT_PRODUCT'
    s = np.array(H['sun'], float)
    s[2] = 0
    s /= np.linalg.norm(s)
    dot.inputs[1].default_value = tuple(s * 0.45)
    a.operation = b.operation = 'ADD'
    t.links.new(co.outputs['Generated'], nz.inputs['Vector'])
    t.links.new(co.outputs['Generated'], dot.inputs[0])
    t.links.new(dot.outputs['Value'], a.inputs[0])
    t.links.new(nz.outputs[0], a.inputs[1])
    t.links.new(a.outputs[0], b.inputs[0])
    b.inputs[1].default_value = 0.5
    mx = t.nodes.new('ShaderNodeVectorMath')
    mx.operation = 'SCALE'
    mx.inputs[0].default_value = tuple(share)
    t.links.new(b.outputs[0], mx.inputs['Scale'])
    t.links.new(mx.outputs[0], bg.inputs[0])
    t.links.new(bg.outputs[0], out.inputs[0])


def falls(hour):
    """How much light (r, g, b) falls on level ground at that hour: 1 by day."""
    H = HOURS[hour]
    return lin(np.clip(0.42 * np.array(H['mul']) + H['add'], 0, 1)) / lin(np.full(3, 0.42))


def light(hour, ground='#6a6050'):
    """Sun, sky and the ground that catches the shadow (and throws its own colour back up)."""
    H = HOURS[hour]
    want = falls(hour)
    hue, sky = np.array(H['hue']), np.array(H['sky'])
    hue, sky = hue / hue.mean(), sky / sky.mean()
    p = H['part']
    one = p * hue + (1 - p) * sky
    sun, dome = want * p * hue / one, want * (1 - p) * sky / one
    d = np.array(H['sun'], float)
    d /= np.linalg.norm(d)
    L = bpy.data.lights.new('sun', 'SUN')
    k = math.pi / d[2]
    m = max(sun)
    L.energy, L.color, L.angle = float(m * k), tuple(float(q) for q in sun / m), (0.02 if hour == 'day' else 0.05) * SOFT[0]
    o = bpy.data.objects.new('sun', L)
    from mathutils import Vector
    o.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    _world(H, dome)
    V, F = np.array([[-9, -9, 0], [9, -9, 0], [9, 9, 0], [-9, 9, 0.0]]), np.array([[0, 1, 2, 3]])
    if 'but' in FLOOR: # (none under earth that covers it: that may be dug out below it)
        x, y, a = [q[::4, ::4] for q in FLOOR.pop('but')]
        m, n = x.shape
        a = ndimage.minimum_filter(a, 3)
        P = np.stack([x, y, 0 * x], -1).reshape(-1, 3)
        q = quads(m, n)[:, ::-1]
        q = q[(a.ravel()[q] < 0.995).any(1)]
        x0, x1, y0, y1 = x[0, 0], x[0, -1], y[0, 0], y[-1, 0]
        c = np.array([[-9, -9], [9, -9], [9, 9], [-9, 9], [x0, y0], [x1, y0], [x1, y1], [x0, y1]])
        V = np.concatenate([P, np.concatenate([c, np.zeros((8, 1))], 1)])
        F = np.concatenate([q, np.array([[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) + len(P)])
    f = mesh('floor', V, F, stuff('floor', ground, 0.95, vary=0, bump=0), soft=False)
    f.is_shadow_catcher = True


def eye_at(scale, anchor):
    """The camera: `scale` tiles across the picture, the scene's middle at `anchor` (0..1 across and down)."""
    c = bpy.data.cameras.new('eye')
    c.type, c.ortho_scale, c.clip_end = 'ORTHO', scale, 100
    o = bpy.data.objects.new('eye', c)
    bpy.context.scene.collection.objects.link(o)
    fwd, up = np.array([0, CL, -SL]), np.array([0, SL, CL])
    at = -fwd * 30 + np.array([1, 0, 0]) * (0.5 - anchor[0]) * scale + up * (anchor[1] - 0.5) * scale
    o.location, o.rotation_euler = tuple(at), (math.pi / 2 - LEAN, 0, 0)
    bpy.context.scene.camera = o


SOFT = [1.0] # (how much softer the sun's shadows are than the plain ones)
PART = [None] # (left, top, right, bottom, 0 to 1: the only part of the picture that is worked out, where the rest is cut away after)


def _shoot(px, samples, noisy=False):
    s = bpy.context.scene
    r = s.render
    r.resolution_x = r.resolution_y = px
    r.film_transparent = True
    r.use_border, r.use_crop_to_border = PART[0] is not None, False
    if PART[0]:
        r.border_min_x, r.border_max_y, r.border_max_x, r.border_min_y = PART[0][0], 1 - PART[0][1], PART[0][2], 1 - PART[0][3]
    r.threads_mode, r.threads = 'FIXED', int(os.environ.get('THREADS', 3))
    r.image_settings.file_format, r.image_settings.color_mode, r.image_settings.color_depth = 'OPEN_EXR', 'RGBA', '32'
    s.cycles.samples, s.cycles.use_adaptive_sampling = samples, False
    s.cycles.max_bounces, s.cycles.diffuse_bounces, s.cycles.glossy_bounces, s.cycles.transparent_max_bounces = 6, 3, 3, 24
    s.cycles.sample_clamp_indirect = 4
    s.cycles.use_denoising = not noisy
    if not noisy:
        s.cycles.denoiser = 'OPENIMAGEDENOISE'
    s.cycles.pixel_filter_type, s.cycles.filter_width = 'BLACKMAN_HARRIS', 1.4
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        r.filepath = d + '/a.exr'
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(r.filepath)
        im.colorspace_settings.name = 'Non-Color'
        im.alpha_mode = 'PREMUL'
        A = np.empty(px * px * 4, np.float32)
        im.pixels.foreach_get(A)
        bpy.data.images.remove(im)
    return A.reshape(px, px, 4)[::-1].astype(float)


def shoot(size, samples=64, over=2, crisp=0.35, rich=1.05, knee=0.80):
    """The picture, size x size, see-through: what stands there, and beside it only its shadow, as dark as the game's own way of laying one
    picture on another needs it. Done at `over` times the size and taken down."""
    px = size * over
    A = _shoot(px, samples)
    # what of it is a thing and not only shade: the same view once more, the ground holding out
    f = bpy.data.objects['floor']
    f.is_shadow_catcher, f.is_holdout = False, True
    s = bpy.context.scene
    keep = s.world
    s.world = None
    for o in bpy.data.lights:
        o.energy *= 1e-6
    B = _shoot(px, 16 if over == 1 else 8, True)[..., 3]
    s.world = keep
    f.is_shadow_catcher, f.is_holdout = True, False
    B = np.clip(np.minimum(B, A[..., 3]), 0, 1)
    shade = np.clip((A[..., 3] - B) / np.maximum(1 - B, 1e-3), 0, 1)
    shade = smooth(0.02, 0.06, shade) * ndimage.gaussian_filter(shade, 0.7 * over)
    c = A[..., :3] / np.maximum(B, 1e-3)[..., None]
    c = np.where(B[..., None] > 0.02, c, 0)
    # (bright light bent over softly, not cut off)
    m = c.max(-1, keepdims=True)
    c = c * np.where(m > knee, (knee + (1 - knee) * (1 - np.exp(-(m - knee) / (1 - knee)))) / np.maximum(m, 1e-6), 1)
    g = eye(c)
    y = g.mean(-1, keepdims=True)
    g = np.clip(y + (g - y) * rich, 0, 1)
    sh = 1 - (1 - shade) ** (1 / 2.2)
    a = B + (1 - B) * sh
    pre = np.concatenate([g * B[..., None], a[..., None]], -1)
    if over > 1:
        pre = pre.reshape(size, over, size, over, 4).mean((1, 3))
    if crisp:
        blur = np.stack([ndimage.gaussian_filter(pre[..., i], 0.9) for i in range(3)], -1)
        pre[..., :3] = np.clip(pre[..., :3] + crisp * (pre[..., :3] - blur) * (pre[..., 3:] > 0.98), 0, pre[..., 3:])
    out = np.concatenate([pre[..., :3] / np.maximum(pre[..., 3:], 1e-4), pre[..., 3:]], -1)
    return Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')

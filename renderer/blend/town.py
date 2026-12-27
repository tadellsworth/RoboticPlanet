"""Passenger Town in three looks (the owner picked c, the Deep Stack, Dec 27 2026: town_game.py makes the game's pictures from it).

    python town.py <outDir> <kind>[:WxH[:v]]-<a|b|c>[@night] ... [quick]

  a "New Arrivals": cream and white colony modules slotted into a frame, round-cornered, orange and teal ends, sun panels, white roofs
  b "Old Quarter": brick and stone walk-ups with cornices, iron fire escapes, slate and copper roofs, ivy and roof gardens gone wild
  c "Deep Stack": dark blocks of concrete and steel piled up, pipes, ducts and great fans, ribbon windows, hanging signs, cyan strips

A lot is w by h tiles, its front (toward the viewer) at y 0, z up. Square on, in the buildings' 57 degree view, the ground true to the tile (y is
stretched to make up for the lean), so only fronts and tops are ever seen. Boxes and rods are gathered into one mesh a material."""
import math
import os
import sys
import time
import tempfile
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Matrix  # noqa: E402
from PIL import Image  # noqa: E402
from scipy import ndimage  # noqa: E402
import kit as K  # noqa: E402
from kit import lin, eye, TAU  # noqa: E402

LEAN = math.radians(57)
SL, CL = math.sin(LEAN), math.cos(LEAN)
FH = .34                                   # a floor


# ------------------------------------------------------------------------------------------------- materials

def skin(name, col, rough=.8, metal=0., tone=.16, streak=.45, grime=.7, edge=.35, dust=None, brick=None, seams=None, bump=.004, spec=.35, grain=1.):
    """A weathered surface. brick: (long, high, second colour, mortar). seams: (long, high) of its panels. dust: (colour, how much) on what faces up."""
    M = K.Mat(name)
    p, geo = M.n('BsdfPrincipled'), M.n('NewGeometry')
    p.inputs['Metallic'].default_value, p.inputs['Specular IOR Level'].default_value = metal, spec

    def math_(op, a, b=None, c=None):
        o = M.n('Math', operation=op)
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if hasattr(v, 'links'): M.l(v, o.inputs[i])
            else: o.inputs[i].default_value = v
        return o.outputs[0]

    def ramp(v, a, b, lo=0., hi=1.):
        o = M.n('MapRange')
        for i, k in ((1, a), (2, b), (3, lo), (4, hi)): o.inputs[i].default_value = k
        M.l(v, o.inputs[0])
        return o.outputs[0]

    def blend(kind, f, a, b):
        o = M.n('Mix', data_type='RGBA', blend_type=kind)
        for i, v in ((0, f), (6, a), (7, b)):
            if hasattr(v, 'links'): M.l(v, o.inputs[i])
            elif i == 0: o.inputs[0].default_value = v
            else: o.inputs[i].default_value = (*v, 1)
        return o.outputs[2]

    def vec(x, y, z):
        o = M.n('CombineXYZ')
        for i, v in enumerate((x, y, z)):
            if hasattr(v, 'links'): M.l(v, o.inputs[i])
            else: o.inputs[i].default_value = v
        return o.outputs[0]

    def noise(v, scale, detail=5):
        o = M.n('TexNoise')
        o.inputs['Scale'].default_value, o.inputs['Detail'].default_value = scale, detail
        M.l(v, o.inputs['Vector'])
        return o.outputs[0]
    s, sn = M.n('SeparateXYZ'), M.n('SeparateXYZ')
    M.l(geo.outputs['Position'], s.inputs[0])
    M.l(geo.outputs['True Normal'], sn.inputs[0])
    x, y, z = s.outputs
    y = math_('MULTIPLY', y, SL)
    up = ramp(sn.outputs[2], .45, .75)
    side = math_('SUBTRACT', 1., up)
    flat = M.n('Mix', data_type='VECTOR')
    M.l(up, flat.inputs[0])
    M.l(vec(math_('ADD', x, math_('MULTIPLY', y, .97)), z, 0.), flat.inputs[4])
    M.l(vec(x, y, 0.), flat.inputs[5])
    flat = flat.outputs[1]
    pos = geo.outputs['Position']
    big, fine = noise(pos, 2.3 * grain), noise(pos, 38 * grain, 3)
    c, h = lin(col), fine
    if brick or seams:
        t = M.n('TexBrick')
        M.l(flat, t.inputs['Vector'])
        L, H = (brick or seams)[:2]
        t.inputs['Scale'].default_value = 1.
        t.inputs['Brick Width'].default_value, t.inputs['Row Height'].default_value = L, H
        t.inputs['Mortar Size'].default_value, t.inputs['Mortar Smooth'].default_value = (.0045, .3) if brick else (.0035, .2)
        t.inputs['Color1'].default_value = (*lin(col), 1)
        t.inputs['Color2'].default_value = (*(lin(brick[2]) if brick else lin(col) * .82), 1)
        t.inputs['Mortar'].default_value = (*(lin(brick[3]) if brick else lin(col) * .28), 1)
        if seams: t.offset = 0.
        c = t.outputs[0]
        h = math_('SUBTRACT', math_('MULTIPLY', fine, .5), math_('MULTIPLY', t.outputs[1], 1.4))
    g = M.n('CombineColor')
    k = math_('ADD', ramp(big, .3, .7, -tone, tone), ramp(fine, .3, .7, 1 - tone * .5, 1 + tone * .5))
    for i in range(3): M.l(k, g.inputs[i])
    c = blend('MULTIPLY', 1., c, g.outputs[0])
    run = noise(vec(math_('MULTIPLY', x, 13.), math_('MULTIPLY', y, 13.), math_('MULTIPLY', z, .9)), 1., 4)
    c = blend('MIX', math_('MULTIPLY', math_('MULTIPLY', ramp(run, .5, .78), side), streak), c, lin(col) * .22 + lin('#2a2620') * .4)
    if dust:
        c = blend('MIX', math_('MULTIPLY', math_('MULTIPLY', ramp(noise(pos, 5.), .40, .66), up), dust[1]), c, lin(dust[0]))
    b = M.n('Bevel', samples=4)
    b.inputs[0].default_value = .009
    dot = M.n('VectorMath', operation='DOT_PRODUCT')
    M.l(b.outputs[0], dot.inputs[0])
    M.l(geo.outputs['True Normal'], dot.inputs[1])
    e = math_('MULTIPLY', ramp(dot.outputs['Value'], .995, .90), ramp(noise(pos, 21.), .38, .60, .1, 1.))
    c = blend('MIX', math_('MULTIPLY', e, edge), c, np.clip(lin(col) * 1.6 + .06, 0, .8))
    ao = M.n('AmbientOcclusion', samples=6)
    ao.inputs['Distance'].default_value = .16
    c = blend('MIX', math_('MULTIPLY', ramp(ao.outputs['AO'], .85, .25), grime), c, lin('#17140f'))
    M.l(c, p.inputs['Base Color'])
    M.l(ramp(big, .3, .7, rough - .08, min(1, rough + .1)), p.inputs['Roughness'])
    u = M.n('Bump')
    u.inputs['Distance'].default_value = bump
    M.l(h, u.inputs['Height'])
    M.l(b.outputs[0], u.inputs['Normal'])
    M.l(u.outputs[0], p.inputs['Normal'])
    M.l(p.outputs[0], M.out.inputs[0])
    return M.m


def lamp(name, col, power):
    M = K.Mat(name)
    e = M.n('Emission')
    e.inputs[0].default_value, e.inputs[1].default_value = (*lin(col), 1), power
    M.l(e.outputs[0], M.out.inputs[0])
    return M.m


def pane(name, col, rough=.12, spec=.7, glow=None):
    M = K.Mat(name)
    p = M.n('BsdfPrincipled')
    p.inputs['Base Color'].default_value, p.inputs['Roughness'].default_value, p.inputs['Specular IOR Level'].default_value = (*lin(col), 1), rough, spec
    if glow: p.inputs['Emission Color'].default_value, p.inputs['Emission Strength'].default_value = (*lin(glow[0]), 1), glow[1]
    M.l(p.outputs[0], M.out.inputs[0])
    return M.m


def clear(name, tint, see=.80):
    M = K.Mat(name)
    a, t, m = M.n('BsdfPrincipled'), M.n('BsdfTransparent'), M.n('MixShader')
    a.inputs['Base Color'].default_value, a.inputs['Roughness'].default_value = (*lin(tint), 1), .08
    t.inputs[0].default_value = (*np.clip(lin(tint) * .4 + .6, 0, 1), 1)
    m.inputs[0].default_value = see
    M.l(a.outputs[0], m.inputs[1]); M.l(t.outputs[0], m.inputs[2]); M.l(m.outputs[0], M.out.inputs[0])
    return M.m


GRIT = ('#6d675a', .55)
MOSS = ('#4c5a30', .75)


def paints(look, R, night):
    """The look's materials."""
    pick = lambda *a: a[R.integers(len(a))]
    m = {}
    if look == 'a':
        d = ('#8f8674', .45)
        m = dict(wall=skin('wall', pick('#cfc9ba', '#c4beb0', '#d6d1c4'), .6, seams=(.5, .34), dust=d), wall2=skin('wall2', pick('#8fa3a6', '#a39a88', '#b3b0a6'), .6, seams=(.5, .34), dust=d),
                 trim=skin('trim', '#cdc8bb', .5, dust=d, streak=.5), pop=skin('pop', pick('#c8622a', '#cf7a30'), .5, dust=d), pop2=skin('pop2', '#2f7c80', .5, dust=d),
                 roof=skin('roof', pick('#b9b6ac', '#adaca4'), .75, seams=(.62, .62), dust=('#6f695a', .7)), roof2=skin('roof2', '#8a8b86', .8, seams=(.4, .4), dust=GRIT),
                 frame=skin('frame', '#59606a', .5, .3), base=skin('base', '#7f7d76', .85, seams=(.5, .17), dust=GRIT))
    elif look == 'b':
        br = pick(('#8d4a34', '#6f3626'), ('#9c6244', '#7d4a35'), ('#a58763', '#8a6d4d'), ('#74382c', '#582a22'))
        b2 = pick(('#a99170', '#8f7858'), ('#7e4030', '#653226'), ('#90806c', '#776856'))
        m = dict(wall=skin('wall', br[0], .9, brick=(.074, .026, br[1], '#8b8272'), dust=MOSS, bump=.006), wall2=skin('wall2', b2[0], .9, brick=(.074, .026, b2[1], '#8b8272'), dust=MOSS, bump=.006),
                 trim=skin('trim', '#bfb39a', .85, dust=MOSS, streak=.7), pop=skin('pop', '#2f5a4c', .6), pop2=skin('pop2', '#7c2f28', .6),
                 roof=skin('roof', pick('#5b564d', '#645a4c'), .95, seams=(.7, .5), dust=MOSS), roof2=skin('roof2', pick('#4d5560', '#565049'), .8, brick=(.09, .05, '#3e444d', '#22252a'), dust=('#4c5a30', .55), bump=.012),
                 frame=skin('frame', '#23282b', .6, .4), base=skin('base', '#8a8170', .9, brick=(.24, .12, '#786f60', '#4b453a'), dust=MOSS), copper=skin('copper', '#5f9a80', .6, .1, seams=(.16, 9), tone=.25, dust=('#3f6a58', .5)))
    else:
        d = ('#5d5648', .5)
        m = dict(wall=skin('wall', pick('#7a8087', '#857f75', '#6f7784'), .75, seams=(.42, .34), dust=d, edge=.6), wall2=skin('wall2', pick('#948471', '#8a6a58', '#5c808a'), .75, seams=(.3, .34), dust=d, edge=.6),
                 trim=skin('trim', '#7d7f80', .55, .35, dust=d, edge=.7), pop=skin('pop', '#c4902c', .55, edge=.7), pop2=skin('pop2', '#8c3a28', .6, edge=.7),
                 roof=skin('roof', pick('#565852', '#50524f'), .9, seams=(.5, .36), dust=d), roof2=skin('roof2', '#3f4345', .7, .4, seams=(.2, .2), dust=d),
                 frame=skin('frame', '#343a3f', .5, .5, edge=.7), base=skin('base', '#605d57', .9, seams=(.6, .3), dust=GRIT))
    m |= dict(steel=skin('steel', '#8d9193', .4, .8, edge=.5, dust=('#7a7264', .5)), dark=skin('dark', '#1c1f21', .6, .2), white=skin('white', '#c9c5b9', .55, dust=GRIT), rust=skin('rust', '#7c452a', .9, .1),
              wood=skin('wood', '#7a5a3c', .9, seams=(.3, .035)), soil=skin('soil', '#3c3226', 1.), cloth=pane('cloth', '#c9bda2', .95, .1), cloth2=pane('cloth2', '#8b4a3a', .95, .1), cloth3=pane('cloth3', '#46707c', .95, .1),
              net=clear('net', '#4a6450', .38), sun=skin('sun', '#16294e', .18, .4, streak=0, seams=(.075, .075), dust=('#6f695a', .5), spec=.8), g0=pane('g0', '#0d1418'), g1=pane('g1', '#1b2a33'), g2=pane('g2', '#2e4552', .2), g3=pane('g3', '#070809', .5),
              g4=pane('g4', '#b5a98d', .7, .2), glass=clear('glass', '#a9cdd2'), glass2=clear('glass2', '#88b8b4', .68), leaf=K.stuff('leaf', '#4f6b2c', .8, attr=True, vary=.2, bump=0),
              amber=lamp('amber', '#ffb04a', 5 if night else 1.5), cyan=lamp('cyan', '#38d8ee', 5 if night else 1.4), red=lamp('red', '#ff4326', 5 if night else 2), lit=lamp('lit', '#ffc676', 2.6), lit2=lamp('lit2', '#ffe2b0', 2.2))
    return m


# ------------------------------------------------------------------------------------------------- the builder

class Lot:
    def __init__(s, look, w, h, seed, night=False):
        s.look, s.w, s.h, s.night, s.v = look, w, h, night, seed
        s.R = np.random.default_rng(seed * 97 + w * 7 + h * 13 + ord(look))
        s.m = paints(look, s.R, night)
        s.V, s.F, s.C, s.used = {}, {}, {}, []
        s.marks, s.posts, s.lits, s.mass, s.strip = {}, [], [], [], 0  # for the game: marks, where a sentry can stand, lit windows, its blocks; how far it's stripped

    def rnd(s, a=0., b=1.): return s.R.uniform(a, b)
    def pick(s, *a): return a[s.R.integers(len(a))]

    def add(s, m, V, F, col=None):
        n = sum(len(v) for v in s.V.setdefault(m, []))
        s.V[m].append(np.asarray(V, float)); s.F.setdefault(m, []).append(np.asarray(F) + n)
        if col is not None: s.C.setdefault(m, []).append(col)

    def box(s, m, x0, x1, y0, y1, z0, z1):
        V = [[x, y, z] for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
        s.add(m, V, [[a, b, c] for q in ([0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]) for a, b, c in ((q[0], q[1], q[2]), (q[0], q[2], q[3]))])

    def quad(s, m, *P):
        s.add(m, P, [[0, 1, 2], [0, 2, 3]])

    def lathe(s, m, x, y, prof, n=28, squash=1.):
        """Turned about an upright: prof of (r, z) from its foot up."""
        a = np.arange(n) / n * TAU
        V = np.concatenate([np.stack([x + r * np.cos(a), y + squash * r * np.sin(a), 0 * a + z], -1) for r, z in prof])
        F = K.quads(len(prof), n, True)[:, ::-1]
        s.add(m, V, np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]))

    def cyl(s, m, x, y, r, z0, z1, n=28): s.lathe(m, x, y, [(0, z0), (r, z0), (r, z1), (0, z1)], n)

    def rod(s, m, a, b, r=.008, n=6):
        a, b = np.asarray(a, float), np.asarray(b, float)
        t = (b - a) / (np.linalg.norm(b - a) + 1e-9)
        u = np.cross(t, [0, 0, 1.] if abs(t[2]) < .9 else [1., 0, 0]); u /= np.linalg.norm(u); w = np.cross(t, u)
        k = np.arange(n) / n * TAU
        o = r * (np.cos(k)[:, None] * u + np.sin(k)[:, None] * w)
        F = K.quads(2, n, True)
        s.add(m, np.concatenate([a + o, b + o]), np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]))

    def path(s, m, P, r=.03, n=10):
        for a, b in zip(P[:-1], P[1:]): s.rod(m, a, b, r, n)
        for q in P[1:-1]: s.ball(m, q, r * 1.12)

    def ball(s, m, c, r, n=12, sq=1.):
        t = np.linspace(-math.pi / 2, math.pi / 2, n // 2 + 1)
        s.lathe(m, c[0], c[1], [(r * math.cos(k), c[2] + sq * r * math.sin(k)) for k in t], n)

    def sheet(s, m, P):
        """A grid of points (n, m, 3)."""
        n, k = P.shape[:2]; F = K.quads(n, k)
        s.add(m, P.reshape(-1, 3), np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]))

    # --- green things
    def leaves(s, c, r, n=260, size=.035, hue=None):
        c = np.asarray(c, float); r = np.broadcast_to(np.asarray(r, float), (3,))
        d = s.R.normal(size=(n, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True)
        p = c + d * r * s.R.uniform(.45, 1, (n, 1)) ** .5
        a = s.R.normal(size=(n, 3)); a /= np.linalg.norm(a, axis=1, keepdims=True)
        b = np.cross(a, d + .4 * s.R.normal(size=(n, 3))); b /= np.linalg.norm(b, axis=1, keepdims=True) + 1e-9
        z = s.R.uniform(.5, 1, (n, 1)) * size
        V = np.stack([p - a * z, p + b * z * .5, p + a * z, p - b * z * .5], 1).reshape(-1, 3)
        k = np.arange(n)[:, None] * 4
        hue = hue or s.pick('#4f6b2c', '#5c7434', '#3f5a2c', '#6b7a38')
        col = lin(hue) * (s.R.uniform(.55, 1.35, (n, 1)) * (0.55 + .6 * (d[:, 2:] * .5 + .5)))
        s.add('leaf', V, np.concatenate([k + [0, 1, 2], k + [0, 2, 3]]), np.repeat(col, 4, 0))

    def tree(s, x, y, z, high=.45, r=.2):
        s.rod('wood', (x, y, z), (x + s.rnd(-.03, .03), y, z + high * .7), .018)
        for _ in range(5): s.leaves((x + s.rnd(-.5, .5) * r, y + s.rnd(-.5, .5) * r, z + high * s.rnd(.65, 1)), r * s.rnd(.55, .75), 190)

    def ivy(s, x0, x1, y, z0, z1, n=900):
        """A creeper up a front: thick at its foot, thin fingers above."""
        w = s.R.uniform(0, 1, n); top = z0 + (z1 - z0) * (.35 + .65 * np.abs(np.sin(w * 7.3 + s.rnd(0, 6)) * np.cos(w * 3.1)))
        z = z0 + (top - z0) * s.R.uniform(0, 1, n) ** .8
        p = np.stack([x0 + w * (x1 - x0), y - s.R.uniform(.004, .035, n), z], -1)
        a = s.R.normal(size=(n, 3)) * [1, .35, 1]; a /= np.linalg.norm(a, axis=1, keepdims=True); b = np.cross(a, [0, 1., .3])
        k = np.arange(n)[:, None] * 4; g = .022
        s.add('leaf', np.stack([p - a * g, p + b * g * .7, p + a * g, p - b * g * .7], 1).reshape(-1, 3), np.concatenate([k + [0, 1, 2], k + [0, 2, 3]]), np.repeat(lin('#4d6a2b') * s.R.uniform(.5, 1.5, (n, 1)), 4, 0))

    # --- fronts
    def glass(s, x0, x1, y, z0, z1):
        """One pane with what's behind it: dark, sky in it, a blind half down, boarded, or lit."""
        g, blind, low, board = s.R.uniform(0, 1, 4)  # (always drawn, so a lot is the same building by day and at night)
        if s.strip and g < .55: return
        m = ('lit' if g < .32 else 'lit2') if s.night and g < .5 else 'g0' if g < .42 else 'g1' if g < .68 else 'g2' if g < .86 else 'g3'
        if m[0] == 'l': s.lits.append((x0, x1, y, z0, z1))
        s.quad(m, (x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1))
        if m[0] == 'g' and blind < .3: s.quad('g4', (x0, y - .003, z1 - (z1 - z0) * (.25 + .55 * low)), (x1, y - .003, z1 - (z1 - z0) * .5), (x1, y - .003, z1), (x0, y - .003, z1))
        if m == 'g3' and board < .4:
            for k in range(3): z = z0 + (z1 - z0) * (.2 + .3 * k); s.box('wood', x0 - .005, x1 + .005, y - .02, y - .01, z - .02, z + .02)

    def front(s, x0, x1, y, z0, nf, bays=None, m='wall', style=None, fh=FH):
        """A front of nf floors, windows set back in it. Plain fronts per look; `style`: 'plain', 'ribbon', 'modules', 'tall'."""
        L, d = s.look, .05
        style = style or dict(a='modules', b='plain', c='ribbon')[L]
        bays = bays or max(1, round((x1 - x0) / (.34 if style != 'ribbon' else .5)))
        bw = (x1 - x0) / bays
        for f in range(nf):
            z = z0 + f * fh
            a, b = (.22, .90) if style != 'tall' else (.10, .94)
            s.box(m, x0, x1, y, y + .09, z, z + a * fh); s.box(m, x0, x1, y, y + .09, z + b * fh, z + fh)
            for i in range(bays):
                u, v = x0 + i * bw, x0 + (i + 1) * bw
                pw = bw * (.17 if style in ('plain', 'modules') else .05 if style == 'ribbon' else .16)
                s.box(m if style != 'ribbon' else 'frame', u, u + pw, y + (0 if style != 'ribbon' else .015), y + .09, z + a * fh, z + b * fh)
                s.box(m if style != 'ribbon' else 'frame', v - pw, v, y + (0 if style != 'ribbon' else .015), y + .09, z + a * fh, z + b * fh)
                g0, g1, h0, h1 = u + pw, v - pw, z + a * fh, z + b * fh
                s.glass(g0, g1, y + d, h0, h1)
                fr = 'white' if L == 'a' else 'trim' if L == 'b' else 'frame'
                t = .011
                for q in ((g0, g0 + t, h0, h1), (g1 - t, g1, h0, h1), (g0, g1, h0, h0 + t), (g0, g1, h1 - t, h1), ((g0 + g1) / 2 - t / 2, (g0 + g1) / 2 + t / 2, h0, h1)): s.box(fr, q[0], q[1], y + d - .015, y + d, q[2], q[3])
                if L == 'b': s.box('trim', g0 - .02, g1 + .02, y - .022, y + .02, h0 - .022, h0); s.box('trim', g0 - .015, g1 + .015, y - .012, y + .02, h1, h1 + .035)
                if L == 'a': s.portal(u + .02, v - .02, y, z + .03, z + fh - .03)
            if L == 'c' and s.rnd() < .5: s.box('trim', x0 - .01, x1 + .01, y - .03, y, z - .012, z + .014)

    def portal(s, x0, x1, y, z0, z1):
        """A module's end standing out of the frame: a ring round its window, some with a coloured lip, some a balcony."""
        o = s.pick(.03, .05, .09); m = 'pop' if s.rnd() < .10 else 'pop2' if s.rnd() < .12 else 'trim'; t = .022
        for q in ((x0, x0 + t, z0, z1), (x1 - t, x1, z0, z1), (x0, x1, z0, z0 + t), (x0, x1, z1 - t, z1)): s.box(m, q[0], q[1], y - o, y + .01, q[2], q[3])
        if o > .06:
            s.box('glass2', x0 + t, x1 - t, y - o + .004, y - o + .01, z0 + t, z0 + .13)
            if s.rnd() < .5: s.leaves(((x0 + x1) / 2, y - .04, z0 + .07), (.07, .03, .05), 60, .022)

    def balcony(s, x0, x1, y, z, deep=.13):
        s.box('base' if s.look != 'b' else 'trim', x0, x1, y - deep, y, z - .02, z + .012)
        for x in np.arange(x0 + .006, x1, .035): s.rod('frame', (x, y - deep + .008, z), (x, y - deep + .008, z + .12), .0032, 4)
        s.rod('frame', (x0, y - deep + .008, z + .12), (x1, y - deep + .008, z + .12), .006); 
        for x in (x0 + .005, x1 - .005): s.rod('frame', (x, y - deep, z + .12), (x, y, z + .12), .005)
        g = s.rnd()
        if g < .35: s.leaves((s.rnd(x0 + .06, x1 - .06), y - deep * .6, z + .08), (.07, .04, .07), 80, .024)
        elif g < .55: s.quad(s.pick('cloth', 'cloth2', 'cloth3'), (x0 + .03, y - deep - .002, z - .06), (x0 + .16, y - deep - .002, z - .06), (x0 + .16, y - deep - .002, z + .125), (x0 + .03, y - deep - .002, z + .125))

    def escape(s, x0, x1, y, z0, nf, fh=FH):
        """An iron fire escape: a landing a floor and the flights between."""
        for f in range(1, nf):
            z = z0 + f * fh; s.balcony_iron(x0, x1, y, z)
            if f < nf - 1:
                a, b = (x0 + .05, x1 - .05) if f % 2 else (x1 - .05, x0 + .05)
                for o in (.03, .09): s.rod('frame', (a, y - o, z), (b, y - o, z + fh), .006)
                for t in np.linspace(.1, .9, 7): s.rod('frame', (a + (b - a) * t, y - .03, z + fh * t), (a + (b - a) * t, y - .09, z + fh * t), .005, 4)
        s.rod('frame', (x0 + .06, y - .1, z0 + .05), (x0 + .06, y - .1, z0 + fh), .006); s.rod('frame', (x0 + .12, y - .1, z0 + .05), (x0 + .12, y - .1, z0 + fh), .006)

    def balcony_iron(s, x0, x1, y, z, deep=.13):
        for o in np.arange(.01, deep, .02): s.rod('frame', (x0, y - o, z), (x1, y - o, z), .0045, 4)
        for h in (.06, .12): s.rod('frame', (x0, y - deep, z + h), (x1, y - deep, z + h), .0045, 4)
        for x in np.linspace(x0, x1, 6): s.rod('frame', (x, y - deep, z), (x, y - deep, z + .12), .004, 4)

    def sign(s, x0, x1, y, z0, z1, m='amber', back='dark'):
        """A sign in the Accord's script: strokes of light on a dark board."""
        s.box(back, x0, x1, y - .035, y, z0, z1)
        tall = z1 - z0 > x1 - x0; L, w = (z1 - z0, x1 - x0) if tall else (x1 - x0, z1 - z0); t, g = .1 * w, .62 * w
        for k in range(max(1, int(L / (g * 1.35)))):
            c = (k + .7) * g * 1.35
            if c + g / 2 > L: break
            for _ in range(3):
                a, b, vert = s.pick(-.3, 0, .3) * g, s.pick(-.28, 0, .28) * g, s.rnd() < .5
                l = s.pick(.35, .6) * g / 2
                P = (a - (t / 2 if vert else l), a + (t / 2 if vert else l), b - (l if vert else t / 2), b + (l if vert else t / 2))
                cx, cz = ((x0 + x1) / 2, z1 - c) if tall else (x0 + c, (z0 + z1) / 2)
                s.box(m, max(x0, cx + P[0]), min(x1, cx + P[1]), y - .042, y - .034, max(z0, cz + P[2]), min(z1, cz + P[3]))

    def shopfront(s, x0, x1, y, z0, high=.42, sign=True):
        """A glazed ground floor: tall panes, some shuttered, an awning, a sign."""
        n = max(2, round((x1 - x0) / .5)); bw = (x1 - x0) / n
        s.box('base', x0, x1, y, y + .09, z0, z0 + .07); s.box('wall2', x0, x1, y - .01, y + .09, z0 + high - .1, z0 + high)
        for i in range(n):
            u = x0 + i * bw; s.box('base' if s.look != 'c' else 'frame', u - .025, u + .025, y - .01, y + .09, z0, z0 + high)
            if s.rnd() < .28:
                for k in range(9): s.box('steel', u + .02, u + bw - .02, y + .02 + .006 * (k % 2), y + .05, z0 + .05 + k * .031, z0 + .05 + k * .031 + .028)
            else:
                s.glass(u + .02, u + bw - .02, y + .05, z0 + .06, z0 + high - .09); s.box('white' if s.look != 'c' else 'frame', u + bw * .5 - .008, u + bw * .5 + .008, y + .03, y + .05, z0 + .06, z0 + high - .1)
            if s.look != 'c' and s.rnd() < .75:
                m = s.pick('pop', 'pop2', 'cloth', 'cloth2', 'cloth3'); k = 10
                for j in range(k):
                    a, b = u + .03 + (bw - .06) * j / k, u + .03 + (bw - .06) * (j + 1) / k; c = m if j % 2 else 'white'
                    s.quad(c, (a, y - .2, z0 + high - .17), (b, y - .2, z0 + high - .17), (b, y, z0 + high - .04), (a, y, z0 + high - .04)); s.quad(c, (a, y - .2, z0 + high - .205), (b, y - .2, z0 + high - .205), (b, y - .2, z0 + high - .17), (a, y - .2, z0 + high - .17))
        if s.look == 'c': s.box('frame', x0, x1, y - .12, y, z0 + high - .05, z0 + high - .02); s.box('cyan', x0 + .02, x1 - .02, y - .125, y - .118, z0 + high - .045, z0 + high - .025)
        if sign: a = s.rnd(.1, .3) * (x1 - x0); s.sign(x0 + a, x0 + a + min(1., (x1 - x0) * .5), y - .01, z0 + high - .095, z0 + high + .04, s.pick('amber', 'cyan', 'red'))

    # --- tops
    def top(s, x0, x1, y0, y1, z, busy=1., m=None, garden=None, keep=(), rail=True):
        """A flat roof: its skin, the parapet, and what stands on it."""
        m = m or 'roof'; L = s.look; p, hi = (.045, .075) if L != 'c' else (.05, .06)
        s.box(m, x0 + .01, x1 - .01, y0 + .01, y1 - .01, z - .03, z)
        w = 'trim' if L != 'b' else 'wall'
        if rail:
            for q in ((x0, x1, y0, y0 + p), (x0, x1, y1 - p, y1), (x0, x0 + p, y0 + p, y1 - p), (x1 - p, x1, y0 + p, y1 - p)): s.box(w, *q, z - .03, z + hi)
            if L == 'b':
                for q in ((x0 - .012, x1 + .012, y0 - .014, y0 + p + .008), (x0 - .012, x1 + .012, y1 - p - .008, y1 + .012), (x0 - .012, x0 + p + .008, y0 + p + .008, y1 - p - .008), (x1 - p - .008, x1 + .012, y0 + p + .008, y1 - p - .008)): s.box('trim', *q, z + hi, z + hi + .018)
        s.used = [k for k in keep]
        A = (x1 - x0) * (y1 - y0)
        X = (x0 + p + .03, x1 - p - .03, y0 + p + .03, y1 - p - .03)
        if s.strip: return
        q = s.free((X[0], X[1], X[2], min(X[3], X[2] + .5)), .40, .22) or s.free(X, .36, .2)  # (kept clear: a sentry's post)
        s.posts.append((z, A, *((q[0] + .2, q[1] + .08) if q else ((x0 + x1) / 2, (y0 + y1) / 2))))
        garden = {'a': .35, 'b': .8, 'c': .12}[L] if garden is None else garden
        jobs = []
        if A > .9 and busy > .5: jobs += ['stair']
        if s.rnd() < garden: jobs += ['garden']
        jobs += ['solar'] * (int(A * .6) if L == 'a' else int(A * .12))
        jobs += ['bigfan'] * int(A * (.35 if L == 'c' else .08) + s.rnd(0, .5))
        jobs += ['tank'] * int(A * (.12 if L == 'a' else .25) + s.rnd(.2, .9))
        jobs += ['sky'] * int(A * (.22 if L != 'c' else .1) + .3)
        jobs += ['duct'] * int(A * (.35 if L == 'c' else .12) + s.rnd(0, .6))
        jobs += ['ac'] * int(A * .55 * busy + 1)
        jobs += ['pipe'] * int(A * (.5 if L == 'c' else .2))
        jobs += ['mast', 'dish', 'vent', 'vent', 'crate'] + ['vent'] * int(A * .4)
        if L == 'b': jobs += ['line', 'chairs']
        for j in jobs: getattr(s, 'r_' + j)(X, z)

    def free(s, X, w, h, tries=40):
        for _ in range(tries):
            if X[1] - X[0] < w or X[3] - X[2] < h: return None
            x, y = s.rnd(X[0], X[1] - w), s.rnd(X[2], X[3] - h)
            if all(x + w + .03 < u[0] or x > u[1] + .03 or y + h + .05 < u[2] or y > u[3] + .03 for u in s.used):
                s.used.append((x, x + w, y, y + h)); return x, y
        return None

    def r_stair(s, X, z):
        q = s.free((X[0], X[1], max(X[2], X[3] - .9), X[3]), .36, .34)
        if not q: return
        x, y = q; h = .30; m = 'wall2'
        s.box(m, x, x + .36, y, y + .34, z, z + h); s.box('trim', x - .02, x + .38, y - .03, y + .36, z + h, z + h + .02); s.box('pop2' if s.look != 'c' else 'pop', x + .11, x + .25, y - .006, y, z, z + .22); s.box('amber', x + .16, x + .20, y - .015, y - .004, z + .245, z + .26)

    def r_ac(s, X, z):
        k = s.pick(1., 1., 1.35); w, d, h = .2 * k, .18 * k, .13 * k; q = s.free(X, w, d)
        if not q: return
        x, y = q; b = 'white' if s.look != 'c' else 'trim'
        s.box('dark', x + .01, x + w - .01, y + .01, y + d - .01, z, z + .02); s.box(b, x, x + w, y, y + d, z + .02, z + h)
        for j in range(5): s.box('dark', x + .02, x + w - .02, y - .002, y + .002, z + .035 + j * h * .15, z + .035 + j * h * .15 + .009)
        s.fan(x + w / 2, y + d / 2, z + h, d * .40)

    def fan(s, x, y, z, r, blades=5):
        s.lathe('frame', x, y, [(r * .97, z), (r * 1.08, z), (r * 1.08, z + r * .28), (r * .95, z + r * .28), (r * .95, z + .002)]); s.cyl('dark', x, y, r * .96, z, z + .003); s.cyl('steel', x, y, r * .2, z, z + r * .2)
        o = s.rnd(0, 6)
        for k in range(blades):
            a = o + k * TAU / blades; c, v = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)])
            P = [np.array([x, y]) + c * r * i + v * r * j for i, j in ((.15, -.10), (.9, -.2), (.9, .2), (.15, .10))]
            s.quad('steel', *[(p[0], p[1], z + r * (.10 if i in (0, 1) else .2)) for i, p in enumerate(P)])
        for k in np.linspace(-.7, .7, 5): e = math.sqrt(1 - k * k) * r; s.rod('frame', (x + k * r, y - e, z + r * .29), (x + k * r, y + e, z + r * .29), .003, 4)

    def r_bigfan(s, X, z):
        r = s.pick(.2, .26, .3) if s.look == 'c' else .18; q = s.free(X, 2.3 * r, 2.3 * r)
        if not q: return
        x, y = q[0] + 1.15 * r, q[1] + 1.15 * r; s.box('trim', x - 1.13 * r, x + 1.13 * r, y - 1.13 * r, y + 1.13 * r, z, z + .07); s.fan(x, y, z + .07, r, 7)

    def r_tank(s, X, z):
        r = s.pick(.12, .15); q = s.free(X, 2.2 * r, 2.4 * r)
        if not q: return
        x, y = q[0] + 1.1 * r, q[1] + 1.2 * r; h = s.rnd(.2, .3); m = {'a': 'white', 'b': 'wood', 'c': 'steel'}[s.look]; b = z + .10
        for a in range(4): s.rod('frame', (x + .8 * r * math.cos(a * 1.571 + .78), y + .8 * r * math.sin(a * 1.571 + .78), z), (x + .8 * r * math.cos(a * 1.571 + .78), y + .8 * r * math.sin(a * 1.571 + .78), b), .012)
        s.cyl('frame', x, y, r * 1.05, b, b + .015); s.cyl(m, x, y, r, b, b + h)
        for k in (.15, .5, .85): s.lathe('frame' if s.look != 'a' else 'pop', x, y, [(r, b + h * k), (r + .007, b + h * k), (r + .007, b + h * k + .014), (r, b + h * k + .014)])
        s.lathe({'a': 'white', 'b': 'rust', 'c': 'steel'}[s.look], x, y, [(r * 1.08, b + h), (r * 1.05, b + h + .015), (r * .1, b + h + r * .55), (0, b + h + r * .57)])
        for o in (-.03, .03): s.rod('frame', (x + o, y - r - .015, z), (x + o, y - r - .015, b + h), .004, 4)
        for k in np.arange(z + .03, b + h, .035): s.rod('frame', (x - .03, y - r - .015, k), (x + .03, y - r - .015, k), .003, 4)

    def r_solar(s, X, z):
        n = s.pick(2, 3, 4); q = s.free(X, .2 * n, .26)
        if not q: return
        x, y = q
        for i in range(n):
            a = x + i * .2; s.quad('sun', (a + .008, y, z + .05), (a + .192, y, z + .05), (a + .192, y + .24, z + .13), (a + .008, y + .24, z + .13))
            for e in ((a + .004, y, .046, .24, .126), (a + .196, y, .046, .24, .126)): s.rod('steel', (e[0], e[1], z + e[2] + .004), (e[0], e[1] + e[3], z + e[4] + .004), .005, 4)
        for e in (0, .24): s.rod('steel', (x, y + e, z + .05 + e / 3), (x + .2 * n, y + e, z + .05 + e / 3), .005, 4)
        for i in range(n + 1): s.rod('frame', (x + .2 * i, y + .23, z), (x + .2 * i, y + .23, z + .12), .006, 4)

    def r_sky(s, X, z):
        w, d = s.pick(.3, .45, .6), .22; q = s.free(X, w, d)
        if not q: return
        x, y = q; e, h = .02, .05; s.box('trim', x, x + w, y, y + d, z, z + h)
        if s.look == 'a':
            for i in range(max(1, int(w / .2))): s.lathe('g2', x + .1 + i * .2, y + d / 2, [(.085, z + h), (.08, z + h + .03), (.05, z + h + .055), (0, z + h + .065)]); 
            return
        t = z + h + .08; g = 'lit' if s.night else 'g2'
        s.quad(g, (x + e, y + e, z + h), (x + w - e, y + e, z + h), (x + w - e, y + d / 2, t), (x + e, y + d / 2, t)); s.quad(g, (x + w - e, y + d - e, z + h), (x + e, y + d - e, z + h), (x + e, y + d / 2, t), (x + w - e, y + d / 2, t))
        for k in np.linspace(x + e, x + w - e, int(w / .075) + 1): s.rod('frame', (k, y + e, z + h), (k, y + d / 2, t), .005, 4); s.rod('frame', (k, y + d - e, z + h), (k, y + d / 2, t), .005, 4)
        s.rod('frame', (x + e, y + d / 2, t), (x + w - e, y + d / 2, t), .009)

    def r_duct(s, X, z):
        w = min(s.rnd(.5, 1.1), (X[1] - X[0]) * .8); q = s.free(X, w, .14)
        if not q: return
        x, y = q; s.box('steel', x, x + w, y + .02, y + .13, z + .05, z + .15)
        for k in np.arange(x + .02, x + w, .17): s.box('trim', k, k + .014, y + .012, y + .138, z + .042, z + .158); s.box('frame', k + .02, k + .035, y + .03, y + .12, z, z + .05)
        s.box('steel', x + w - .12, x + w, y + .02, y + .13, z, z + .15)

    def r_pipe(s, X, z):
        w = min(s.rnd(.4, 1.), (X[1] - X[0]) * .7); q = s.free(X, w, .12)
        if not q: return
        x, y = q; s.path(s.pick('rust', 'steel', 'pop'), [(x, y + .03, z), (x, y + .03, z + .05), (x + w, y + .03, z + .05), (x + w, y + .1, z + .05), (x + w, y + .1, z)], .015); s.path('steel', [(x + .05, y + .09, z), (x + .05, y + .09, z + .045), (x + w * .8, y + .09, z + .045), (x + w * .8, y + .09, z)], .011)

    def r_vent(s, X, z):
        q = s.free(X, .08, .08)
        if q: s.cyl('steel', q[0] + .04, q[1] + .04, .02, z, z + .09); s.lathe('steel', q[0] + .04, q[1] + .04, [(.036, z + .085), (.036, z + .10), (.01, z + .125), (0, z + .125)], 14)

    def r_crate(s, X, z):
        q = s.free(X, .16, .12)
        if q: s.box('wood', q[0], q[0] + .1, q[1], q[1] + .1, z, z + .08); s.box(s.pick('pop', 'pop2'), q[0] + .11, q[0] + .16, q[1] + .02, q[1] + .09, z, z + .05)

    def r_mast(s, X, z):
        q = s.free(X, .1, .1)
        if not q: return
        x, y, h = q[0] + .05, q[1] + .05, s.rnd(.35, .6); s.rod('steel', (x, y, z), (x, y, z + h), .007); s.rod('steel', (x - .06, y, z + h * .7), (x + .06, y, z + h * .7), .004); s.rod('steel', (x - .04, y, z + h * .85), (x + .04, y, z + h * .85), .004); s.ball('red', (x, y, z + h + .01), .013, 8)

    def r_dish(s, X, z):
        q = s.free(X, .16, .16)
        if not q: return
        x, y = q[0] + .08, q[1] + .08; s.rod('steel', (x, y, z), (x, y, z + .1), .01); s.lathe('white', x, y, [(.0, z + .10), (.04, z + .108), (.075, z + .135), (.079, z + .135), (.04, z + .10), (0, z + .092)], 20); s.rod('steel', (x, y, z + .1), (x, y, z + .165), .005)

    def r_garden(s, X, z):
        w, d = min(s.rnd(.5, .9), (X[1] - X[0]) * .7), min(.42, (X[3] - X[2]) * .5); q = s.free(X, w, d)
        if not q: return
        x, y = q; s.box('wood' if s.look != 'c' else 'trim', x, x + w, y, y + d, z, z + .08); s.box('soil', x + .02, x + w - .02, y + .02, y + d - .02, z + .07, z + .084)
        for _ in range(int(w * d * 34)): s.leaves((s.rnd(x + .05, x + w - .05), s.rnd(y + .05, y + d - .05), z + s.rnd(.1, .15)), (.08, .08, .06), 90, .028)
        if s.look != 'c' and d > .25: s.tree(x + s.rnd(.2, .8) * w, y + d * .55, z + .08, s.rnd(.35, .5), s.rnd(.13, .18))

    def r_line(s, X, z):
        w = min(.6, (X[1] - X[0]) * .8); q = s.free(X, w, .1)
        if not q: return
        x, y = q
        for e in (x, x + w): s.rod('wood', (e, y + .05, z), (e, y + .05, z + .2), .008)
        s.rod('frame', (x, y + .05, z + .19), (x + w, y + .05, z + .19), .003, 4)
        for i in range(int(w / .12)): a = x + .03 + i * .12; s.quad(s.pick('cloth', 'cloth2', 'cloth3'), (a, y + .05, z + s.rnd(.05, .1)), (a + .09, y + .05, z + .07), (a + .09, y + .05, z + .19), (a, y + .05, z + .19))

    def r_chairs(s, X, z):
        q = s.free(X, .3, .2)
        if not q: return
        x, y = q; s.cyl('wood', x + .15, y + .1, .055, z + .06, z + .072, 16); s.rod('frame', (x + .15, y + .1, z), (x + .15, y + .1, z + .06), .008)
        for o in (.0, .23): s.box('cloth2', x + o, x + o + .06, y + .07, y + .13, z + .03, z + .045); s.box('wood', x + (o if o == 0 else o + .055), x + (.008 if o == 0 else o + .063), y + .07, y + .13, z, z + .09)

    # --- blocks
    def block(s, x0, x1, y0, y1, z0, nf, m='wall', style=None, busy=1., fh=FH, roof='flat', bays=None, garden=None, keep=()):
        """A body with a front and a top. Where its top is."""
        z = z0 + nf * fh; s.mass.append((x0, x1, y0, y1, z0, nf, fh, m, style))
        s.box(m, x0 + .001, x1 - .001, y0 + .085, y1, z0, z - .035); s.front(x0, x1, y0, z0, nf, bays, m, style, fh)
        if roof == 'flat': s.top(x0, x1, y0, y1, z, busy, garden=garden, keep=keep)
        elif roof == 'mansard': s.mansard(x0, x1, y0, y1, z)
        elif roof == 'gable': s.gable(x0, x1, y0, y1, z)
        return z

    def cornice(s, x0, x1, y, z, m='trim'):
        for i, (o, h) in enumerate(((.02, .03), (.045, .025), (.07, .02))): b = z - .075 + sum((.03, .025, .02)[:i]); s.box(m, x0 - .01, x1 + .01, y - o, y + .05, b, b + h)
        for x in np.arange(x0 + .04, x1 - .02, .085): s.box(m, x, x + .03, y - .05, y, z - .115, z - .075)

    def mansard(s, x0, x1, y0, y1, z, m='roof2', high=.36, run=.22):
        """Steep slated sides with dormers, a flat above."""
        t = z + high
        s.quad(m, (x0, y0, z), (x1, y0, z), (x1, y0 + run, t), (x0, y0 + run, t)); s.quad(m, (x1, y1, z), (x0, y1, z), (x0, y1 - run, t), (x1, y1 - run, t)); s.box('wall', x0, x0 + .04, y0 + .02, y1, z - .02, t + .05); s.box('wall', x1 - .04, x1, y0 + .02, y1, z - .02, t + .05)
        s.box('trim', x0, x1, y0 + run - .02, y0 + run + .01, t - .01, t + .02)
        n = max(1, round((x1 - x0) / .5))
        for i in range(n):
            c = x0 + (i + .5) * (x1 - x0) / n; w = .085
            s.box('trim', c - w, c + w, y0 + .03, y0 + run, z + .05, z + .27); s.glass(c - w + .02, c + w - .02, y0 + .028, z + .08, z + .245); s.box('trim', c - .006, c + .006, y0 + .018, y0 + .03, z + .08, z + .245)
            s.quad('copper', (c - w - .02, y0 + .005, z + .265), (c, y0 + .005, z + .33), (c, y0 + run, z + .33), (c - w - .02, y0 + run, z + .265)); s.quad('copper', (c, y0 + .005, z + .33), (c + w + .02, y0 + .005, z + .265), (c + w + .02, y0 + run, z + .265), (c, y0 + run, z + .33))
            s.add('trim', [(c - w - .01, y0 + .015, z + .265), (c + w + .01, y0 + .015, z + .265), (c, y0 + .015, z + .325)], [[0, 1, 2]])
        s.top(x0 + .04, x1 - .04, y0 + run, y1 - run, t, .7)
        for e in (x0 + .02, x1 - .1):
            y = s.rnd(y0 + run + .1, y1 - run - .2); s.box('wall', e, e + .1, y, y + .2, t, t + .24); s.box('trim', e - .01, e + .11, y - .01, y + .21, t + .24, t + .26)
            for k in (.05, .15): s.cyl('rust', e + .05, y + k, .022, t + .26, t + .31, 12)

    def gable(s, x0, x1, y0, y1, z, m='roof2'):
        """A long slated roof, its ridge along the street, a hole and dormers in it."""
        c, t, o = (y0 + y1) / 2, z + (y1 - y0) * .24, .05
        s.quad(m, (x0, y0 - o, z - .02), (x1, y0 - o, z - .02), (x1, c, t), (x0, c, t)); s.quad(m, (x1, y1 + o, z - .02), (x0, y1 + o, z - .02), (x0, c, t), (x1, c, t)); s.add('wall', [(x0 + .01, y0, z), (x0 + .01, y1, z), (x0 + .01, c, t), (x1 - .01, y0, z), (x1 - .01, y1, z), (x1 - .01, c, t)], [[0, 1, 2], [3, 4, 5]])
        s.rod('copper', (x0, c, t), (x1, c, t), .022, 8); s.rod('copper', (x0, y0 - o - .01, z - .015), (x1, y0 - o - .01, z - .015), .02, 8)
        k = (t - z) / (c - y0)
        for i in range(max(1, int((x1 - x0) / .55))):
            x = x0 + .3 + i * .55; y = y0 + (c - y0) * s.rnd(.35, .55); h = z + (y - y0) * k + .012; g = 'lit' if s.night else 'g2'
            s.quad('frame', (x - .075, y - .015, h - .01 * k), (x + .075, y - .015, h - .01 * k), (x + .075, y + .165, h + .165 * k), (x - .075, y + .165, h + .165 * k)); s.quad(g, (x - .06, y, h + .006), (x + .06, y, h + .006), (x + .06, y + .15, h + .15 * k + .006), (x - .06, y + .15, h + .15 * k + .006))
        x = s.rnd(x0 + .1, x1 - .25); s.box('wall', x, x + .16, c - .05, c + .09, z, t + .16); s.box('trim', x - .012, x + .172, c - .062, c + .102, t + .16, t + .18)
        for e in (.04, .12): s.cyl('rust', x + e, c + .02, .024, t + .18, t + .24, 12)

    # --- the kinds
    def house(s):
        n = max(1, round(s.w)); w = s.w / n; g = .015
        for i in range(n):
            x0, x1 = i * w + g, (i + 1) * w - g; nf = s.pick(4, 5, 5, 6); wall = s.pick('wall', 'wall2'); y1 = s.h - .06
            if s.look == 'a':
                z = s.block(x0, x1, .1, y1, 0, nf, wall); s.box('pop' if i % 2 else 'pop2', x0 + .02, x0 + .055, .02, .1, 0, z + .16)
                s.box('g1', x0 + w * .4, x0 + w * .62, .085, .1, .02, .24)
            elif s.look == 'b':
                roof = s.pick('flat', 'mansard', 'gable') if s.h < 2.6 else s.pick('flat', 'mansard'); z = s.block(x0, x1, .1, y1, 0, nf - (roof != 'flat'), wall, roof=roof, bays=3)
                s.cornice(x0, x1, .1, z); s.box('trim', x0, x1, .085, .1, FH - .02, FH + .02)
                if s.rnd() < .6: s.escape(x0 + .3 * w, x0 + .92 * w, .1, 0, nf - (roof != 'flat'))
                else:
                    for f in range(1, nf - 1): s.balcony(x0 + .36 * w, x0 + .64 * w, .1, f * FH + .08, .1)
                s.box('trim', x0 + .06, x0 + .28, .03, .1, 0, .28); s.box(s.pick('pop', 'pop2'), x0 + .09, x0 + .25, .02, .035, .02, .24)
                for k in range(3): s.box('trim', x0 + .05, x0 + .29, .03 - .035 * (k + 1), .04, 0, .06 - .02 * k)
                if s.rnd() < .65: s.ivy(x0, x0 + w * s.rnd(.3, .6), .1, 0, z * s.rnd(.5, .95), 1500)
            else:
                nf = 4 + (s.v * 2 - 1 + i * 2 + (s.v == 3)) % 3
                if s.h > 2.6:  # a deep lot climbs toward its back
                    c = s.h * .55; s.block(x0 + .03, x1 - .03, c, y1, 0, nf + 1, 'wall2' if wall == 'wall' else 'wall', 'ribbon', busy=.8); y1 = c
                z = s.block(x0, x1, .1, y1, 0, nf, wall, 'ribbon')
                for f in range(1, nf):
                    if s.rnd() < .45: a = s.rnd(0, .5) * w; s.box(s.pick('wall2', 'trim', 'roof2'), x0 + a, x0 + a + .42 * w, -.02, .1, f * FH + .02, f * FH + FH - .02); s.glass(x0 + a + .05, x0 + a + .42 * w - .05, -.022, f * FH + .12, f * FH + FH - .08)
                s.path('rust', [(x1 - .06, .05, 0), (x1 - .06, .05, z + .1), (x1 - .06, .4, z + .1)], .022); s.path('steel', [(x1 - .12, .06, 0), (x1 - .12, .06, z + .06), (x1 - .12, .3, z + .06)], .014)
                if s.rnd() < .7: s.sign(x0 + .03, x0 + .13, .02, z * .35, z * .85, s.pick('amber', 'red', 'cyan'))
                s.box('pop2', x0 + .3, x0 + .46, .08, .1, 0, .25); s.box('amber', x0 + .32, x0 + .44, .05, .08, .27, .29)

    def shop(s):
        d = .5 if s.h > 1.5 else .3; y = .14; h0 = .44; g = .03
        s.box('wall2', g, s.w - g, y + .085, s.h - .06, 0, h0 - .035); s.shopfront(g, s.w - g, y, 0, h0)
        s.top(g, s.w - g, y, y + d + .05, h0, .5, garden=0 if s.look != 'b' else .5)
        nf = s.pick(2, 3) if s.look != 'c' else (4, 5, 3)[(s.v - 1) % 3]; s.mass.append((g, s.w - g, y, s.h - .06, 0, 1, h0, 'wall2', None)); roof = 'gable' if s.look == 'b' and s.rnd() < .5 and s.h < 2.6 else 'flat'; z = s.block(g, s.w - g, y + d, s.h - .06, h0, nf, 'wall', roof=roof)
        if s.look == 'b': s.cornice(g, s.w - g, y + d, z)
        if s.look == 'a': s.round_sign(s.w * .8, y + d - .06, h0 + .45)
        if s.look == 'c':
            s.sign(s.w * .1, s.w * .1 + .2, y + d - .02, h0 + .1, h0 + nf * FH, 'red'); 
            for x in np.arange(s.w * .3, s.w - .25, .32): s.box('trim', x, x + .2, y + d - .13, y + d, h0 + FH * 1.05, h0 + FH * 1.05 + .11); s.fan(x + .1, y + d - .065, h0 + FH * 1.05 + .11, .05)

    def round_sign(s, x, y, z):
        s.rod('trim', (x, y + .1, z - .4), (x, y + .1, z), .015); s.rod('trim', (x, y, z), (x, y + .1, z), .02); a = np.linspace(0, TAU, 33); P = [(x + .13 * math.cos(k), y, z + .13 * math.sin(k)) for k in a]
        s.add('pop', [(x, y - .001, z)] + P, [[0, i + 1, i + 2] for i in range(32)]); s.path('white', P, .012, 6)
        for o in (-.05, 0, .05): s.box('white', x + o - .012, x + o + .012, y - .012, y - .002, z - .06 + abs(o), z + .06 - abs(o) * .4)

    def flats(s):
        w, h, g = s.w, s.h, .04; f1, f2 = s.pick(6, 7), s.pick(9, 10); c = h * .55; st = 'plain' if s.look == 'b' else None
        z2 = s.block(w * .12, w * .88, c, h - .06, 0, f2, 'wall2', st, keep=[(w * .88 - .54, w * .88, c + .02, c + .54)]); z1 = s.block(g, w - g, .14, c, 0, f1, 'wall', st, busy=1.1)
        s.box('base', g - .01, w - g + .01, .1, .2, 0, .04)
        s.lift(w * .88 - .5, c + .1, z2)
        n = max(2, round(w / .8)); bw = (w - 2 * g) / n
        if s.look != 'a':
            for i in range(n):
                for f in range(1, f1):
                    if (i + (f if s.look == 'c' else 0)) % 2 == 0 or s.rnd() < .2: s.balcony(g + i * bw + .1, g + (i + 1) * bw - .1, .14, f * FH + .07, .15)
        if s.look == 'b':
            s.cornice(g, w - g, .14, z1); s.cornice(w * .12, w * .88, c, z2)
            for f in (1, 4): s.box('trim', g, w - g, .12, .14, f * FH - .02, f * FH + .015)
            s.ivy(g, w * .35, .14, 0, z1 * .8, 3000)
        if s.look == 'c':
            for x in (g + .05, w * .5, w - g - .1): s.box('trim', x, x + .06, .06, .14, 0, z1 + .05)
            s.box('cyan', w * .5 + .02, w * .5 + .04, .055, .06, .1, z1); s.path('rust', [(w - .25, .08, 0), (w - .25, .08, z1 + .1), (w - .25, .5, z1 + .1)], .03); s.sign(w * .3, w * .3 + .2, .1, z1 * .3, z1 * .75, 'red')
        if s.look == 'a':
            for x in (g, w - g - .06): s.box('pop2', x, x + .06, .0, .16, 0, z1 + .2)
        s.shopfront(w * .3, w * .7, .1, 0, .33, True)

    def lift(s, x, y, z):
        """The lift house, tallest."""
        h = .5; s.box('wall' if s.look != 'a' else 'pop2', x, x + .46, y, y + .4, z, z + h); s.box('trim', x - .02, x + .48, y - .02, y + .42, z + h, z + h + .025); s.box('cyan' if s.look == 'c' else 'g1', x + .2, x + .26, y - .008, y, z + .05, z + h - .05); s.fan(x + .23, y + .2, z + h + .025, .12); s.rod('steel', (x + .05, y + .35, z + h), (x + .05, y + .35, z + h + .6), .008); s.ball('red', (x + .05, y + .35, z + h + .61), .015, 8)

    def tower(s):
        w, h, g = s.w, s.h, .04; pz = .5; nf = s.pick(13, 14, 15)
        s.box('wall2', g, w - g, .2, h - .06, 0, pz - .035); s.shopfront(g, w - g, .12, 0, pz); s.mass.append((g, w - g, .12, h - .06, 0, 1, pz, 'wall2', None))
        X0, X1, Y0 = w * .10, w * .72, min(.8, h * .24); s.top(g, w - g, .12, h - .06, pz, .5, garden=1, keep=[(X0, X1, Y0 - .1, h), (w * .74, w - .1, h * .45 - .1, h)])
        st = 'tall' if s.look == 'b' else None
        n1 = nf * 2 // 3; s.block(w * .74, w - .1, h * .45, h - .1, pz, n1 // 2, 'wall2', st, busy=.6)
        if s.look == 'b':  # it steps in twice as it climbs, to a copper crown
            a, z = 0., pz
            for k, f in enumerate((nf // 2, nf // 4 + 1, 2)):
                a = .14 * k; last = k == 2
                z = s.block(X0 + a, X1 - a, Y0 + a, h - .1 - a, z, f, 'wall', 'tall', roof='none' if last else 'flat', busy=.2, garden=.6, keep=[(X0 + a + .1, X1 - a - .1, Y0 + a + .12, h)]); s.cornice(X0 + a, X1 - a, Y0 + a, z)
            x0, x1, y0, y1 = X0 + a, X1 - a, Y0 + a, h - .1 - a; cx, cy, t = (x0 + x1) / 2, (y0 + y1) / 2, z + .75
            for P in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))): s.quad('copper', (*P[0], z), (*P[1], z), (cx + (P[1][0] - cx) * .25, cy + (P[1][1] - cy) * .25, t), (cx + (P[0][0] - cx) * .25, cy + (P[0][1] - cy) * .25, t))
            s.box('trim', cx - .16, cx + .16, cy - .2, cy + .2, t - .02, t + .22); s.lathe('copper', cx, cy, [(.22, t + .22), (.17, t + .36), (.06, t + .46), (.012, t + .5), (.01, t + .95)]); s.ball('red', (cx, cy, t + .96), .016, 8)
        else:
            z = s.block(X0, X1, Y0, h - .1, pz, nf, 'wall', busy=.8, keep=[(w * .22, w * .22 + .9, Y0 + .3, Y0 + 1.2), (X1 - .6, X1, h - .72, h)])
            r = .36 if w > 2 else .25; s.pad(w * .22 + .45, Y0 + .75, z, r); s.lift(X1 - .55, h - .62, z); s.marks['mast'] = (X1 - .50, h - .27, z + 1.11)
            if s.look == 'c':
                for x in (X0 - .02, X1 - .08): s.box('trim', x, x + .1, Y0 - .08, Y0, pz, z + .12)
                s.box('cyan', X0 + .02, X0 + .04, Y0 - .085, Y0 - .08, pz + .1, z); s.sign(X1 - .36, X1 - .12, Y0 - .02, pz + 1.2, z - .8, 'red')
                for f in (4, 9): s.box('roof2', X0 - .05, X1 + .05, Y0 - .14, Y0 + .02, pz + f * FH - .03, pz + f * FH + .04); [s.rod('frame', (x, Y0 - .13, pz + f * FH + .04), (x, Y0 - .13, pz + f * FH + .14), .005, 4) for x in np.arange(X0, X1, .1)]; s.rod('frame', (X0 - .05, Y0 - .13, pz + f * FH + .14), (X1 + .05, Y0 - .13, pz + f * FH + .14), .007)
                s.path('rust', [(X1 + .04, Y0 + .1, pz), (X1 + .04, Y0 + .1, z * .8)], .035)
            else:
                for x in (X0 - .03, X1 - .03): s.box('trim', x, x + .06, Y0 - .1, Y0 + .02, pz, z + .2)
                s.box('pop', X0 + .05, X1 - .05, Y0 - .09, Y0 - .05, z - .05, z + .08)

    def pad(s, x, y, z, r):
        s.cyl('frame', x, y, r * 1.06, z + .02, z + .07, 40); s.cyl('roof2', x, y, r, z + .07, z + .078, 40)
        for a, b in ((.70, .78), (.93, .97)): s.lathe('pop' if s.look != 'b' else 'white', x, y, [(r * a, z + .079), (r * a, z + .082), (r * b, z + .082), (r * b, z + .079)], 40)
        s.box('white', x - r * .35, x + r * .35, y - r * .07, y + r * .07, z + .078, z + .083)
        for k in range(8): s.ball('amber', (x + r * math.cos(k * .785), y + r * math.sin(k * .785), z + .08), .012, 8)

    def school(s):
        w, h = s.w, s.h; dw, dl = min(1.2, h * .28), min(1.1, w * .24)
        s.box('base', .03, w - .03, .03, h - .03, 0, .02)
        z = s.block(.05, w - .05, h - dw, h - .05, 0, 3, 'wall', 'tall' if s.look == 'b' else None, busy=.8, roof='flat'); zl = s.block(.05, dl, .15, h - dw + .05, 0, 2, 'wall2', 'tall' if s.look == 'b' else None, busy=.9)
        if s.look == 'b':
            s.cornice(.05, w - .05, h - dw, z); s.ivy(w * .6, w - .05, h - dw, 0, z * .85, 2200)
            x = w * .5; s.box('wall', x - .22, x + .22, h - dw - .06, h - dw + .4, 0, z + .5); s.cornice(x - .22, x + .22, h - dw - .06, z + .5); s.lathe('copper', x, h - dw + .17, [(.32, z + .5), (.25, z + .72), (.1, z + .84), (.02, z + .9), (.01, z + 1.2)], 4); s.clock(x, h - dw - .07, z + .27)
        else:
            s.box('pop' if s.look == 'a' else 'pop2', dl - .1, dl + .28, h - dw - .12, h - dw + .3, 0, z + .45); s.clock(dl + .09, h - dw - .125, z + .2)
            s.lathe('white' if s.look == 'a' else 'steel', w - .55, h - dw / 2 - .02, [(.34, z), (.34, z + .08), (.32, z + .16), (.24, z + .30), (.12, z + .38), (0, z + .40)], 32); s.box('dark', w - .59, w - .51, h - dw / 2 - .33, h - dw / 2, z + .1, z + .37)
        x0, x1, y0, y1 = dl + .3, w - .25, .25, h - dw - .4; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; c = 'court'; s.m[c] = skin(c, {'a': '#a65a3c', 'b': '#3f6552', 'c': '#5a666c'}[s.look], .85, dust=('#77705f', .6), tone=.3)
        s.box(c, x0, x1, y0, y1, .02, .026); r = min(x1 - x0, y1 - y0) * .17
        for q in ((x0 + .06, x1 - .06, y0 + .06, y0 + .085), (x0 + .06, x1 - .06, y1 - .085, y1 - .06), (x0 + .06, x0 + .085, y0 + .06, y1 - .06), (x1 - .085, x1 - .06, y0 + .06, y1 - .06), (cx - .012, cx + .012, y0 + .06, y1 - .06)): s.box('white', *q, .026, .029)
        s.lathe('white', cx, cy, [(r, .027), (r, .030), (r + .024, .030), (r + .024, .027)], 40)
        for e, k in ((x0 + .1, 1), (x1 - .1, -1)): s.rod('steel', (e, cy, 0), (e, cy, .42), .014); s.box('white', e + k * .06 - .008, e + k * .06 + .008, cy - .11, cy + .11, .34, .5); a = np.linspace(0, TAU, 13); s.path('pop', [(e + k * .12 + .05 * math.cos(t), cy + .05 * math.sin(t), .37) for t in a], .006, 5)
        for x in np.arange(dl + .1, w - .02, .3): s.rod('frame', (x, .08, 0), (x, .08, .22), .008)
        for z_ in (.08, .15, .21): s.rod('frame', (dl + .1, .08, z_), (w - .06, .08, z_), .004, 4)
        for x in np.arange(dl + .35, w - .2, .7): s.tree(x, h - dw - .22, .02, s.rnd(.4, .6), s.rnd(.16, .22)) if s.look != 'c' or s.rnd() < .4 else None
        for _ in range(26): s.leaves((s.rnd(dl + .1, w - .1), s.pick(s.rnd(.06, .2), y1 + s.rnd(.02, .12)), .04), (.05, .05, .03), 30, .025)

    def clock(s, x, y, z, r=.12):
        a = np.linspace(0, TAU, 33); P = [(x + r * math.cos(k), y - .012, z + r * math.sin(k)) for k in a]; s.add('white', [(x, y - .012, z)] + P, [[0, i + 1, i + 2] for i in range(32)]); s.path('frame', P, .012, 6)
        s.rod('dark', (x, y - .02, z), (x + r * .5, y - .02, z + r * .2), .008); s.rod('dark', (x, y - .02, z), (x - r * .1, y - .02, z + r * .75), .006)

    def hall(s):
        w, h, g = s.w, s.h, .05; H = 1.05; yf = .55; cx = w / 2
        s.box('base', 0, w, .2, h, 0, .10)
        for k in range(5): s.box('trim', cx - w * .22, cx + w * .22, .2 - .045 * (k + 1), .2, 0, .10 - .02 * k)
        s.box('wall', g + .1, w - g - .1, yf + .1, h - .1, .1, H - .035); n = max(6, int(w / .38)); bw = (w - 2 * g - .1) / n
        for i in range(n):
            x = g + .05 + (i + .5) * bw; s.quad('g1' if not s.night else 'lit', (x - .1, yf + .095, .16), (x + .1, yf + .095, .16), (x + .1, yf + .095, H - .2), (x - .1, yf + .095, H - .2))
        for i in range(n + 1):
            x = g + .05 + i * bw
            if s.look == 'b': s.cyl('trim', x, .36, .05, .1, H - .14, 18); s.cyl('trim', x, .36, .07, .1, .14, 18); s.cyl('trim', x, .36, .07, H - .17, H - .13, 18)
            elif s.look == 'a': s.quad('trim', (x - .02, .30, .1), (x + .02, .30, .1), (x + .10, .30, H - .13), (x - .10, .30, H - .13)); s.box('trim', x - .03, x + .03, .30, .42, .1, H - .13)
            else: s.box('trim', x - .045, x + .045, .28, .44, .1, H - .1); s.box('cyan', x - .006, x + .006, .274, .28, .2, H - .25)
        s.box('trim', g - .02, w - g + .02, .24, yf + .2, H - .13, H - .035)
        y0 = yf - .25; ch = min(w * .34, 2.6); cd = min((h - y0) * .62, ch * 1.25); a, b = cx - ch / 2, cx + ch / 2; c0 = y0 + .35; c1 = c0 + cd
        wings = [q for q in ((g + .25, a - .3), (b + .3, w - g - .25)) if q[1] - q[0] >= .5]; ym = c0 + .1 + .5 * max(2, int((h - c0) / .5 * .55))
        s.top(g, w - g, .26, h - .08, H, .55, keep=[(a - .1, b + .1, c0 - .15, c1 + .1)] + [(*q, c0 + .05, ym - .25) for q in wings], garden=.4)
        for q in wings:  # long roof lights down both wings
            for y in np.arange(c0 + .1, ym - .4, .5): x, d = q[0], .2; s.box('trim', q[0], q[1], y, y + d, H, H + .05); s.quad('g2' if not s.night else 'lit', (q[0] + .02, y, H + .05), (q[1] - .02, y, H + .05), (q[1] - .02, y + d / 2, H + .13), (q[0] + .02, y + d / 2, H + .13)); s.quad('g2', (q[1] - .02, y + d, H + .05), (q[0] + .02, y + d, H + .05), (q[0] + .02, y + d / 2, H + .13), (q[1] - .02, y + d / 2, H + .13)); [s.rod('frame', (k, y, H + .05), (k, y + d / 2, H + .13), .005, 4) for k in np.arange(q[0] + .02, q[1], .1)]
        s.mass.append((g, w - g, .26, h - .08, 0, 3, H / 3, 'wall', None)); z = s.block(a, b, c0, c1, H, 2, 'wall', 'tall', roof='none', fh=.42); mx, my = cx, (c0 + c1) / 2
        if s.look == 'b':
            s.cornice(a, b, c0, z); R = min(ch, cd) * .40; s.box('roof', a, b, c0, c1, z - .02, z + .02); s.lathe('trim', mx, my, [(R * 1.05, z), (R * 1.05, z + .2), (R * 1.1, z + .2), (R * 1.1, z + .25), (R, z + .25)], 48); s.lathe('copper', mx, my, [(R * math.cos(t), z + .25 + R * .95 * math.sin(t)) for t in np.linspace(0, 1.42, 14)], 48); t = z + .25 + R * .94
            for k in range(16): f = k * TAU / 16; s.path('trim', [(mx + R * 1.005 * math.cos(u) * math.cos(f), my + R * 1.005 * math.cos(u) * math.sin(f), z + .25 + R * .955 * math.sin(u)) for u in np.linspace(0, 1.4, 9)], .012, 5)
            s.cyl('trim', mx, my, R * .2, t - .04, t + .2, 16); s.lathe('copper', mx, my, [(R * .25, t + .2), (R * .15, t + .34), (.012, t + .42), (.01, t + .8)], 20); s.clock(cx, c0 - .02, z - .2, .13)
        elif s.look == 'a':
            for i, k in enumerate(np.linspace(0, 1, 7)[:-1]): o = .06 * i; s.box('trim' if i % 2 == 0 else 'g2', a + o * 1.6, b - o * 1.6, c0 + o * 1.6, c1 - o * 1.6, z + .09 * i, z + .09 * (i + 1))
            s.pad(mx, my, z + .54, min(ch, cd) * .22); s.clock(cx, c0 - .11, z - .2, .14)
        else:
            s.box('roof2', a, b, c0, c1, z - .02, z + .05)
            for i in range(4): x = a + (i + .5) * ch / 4; s.box('trim', x - .09, x + .09, c0 - .06, c1 + .05, z, z + .22)
            s.fan(mx, my, z + .22, min(ch, cd) * .28, 9); s.box('cyan', a, b, c0 - .065, c0 - .058, z + .08, z + .11); s.clock(cx, c0 - .06, z - .2, .14)
        for x in (.25, w - .25): s.box('trim', x - .16, x + .16, .02, .2, 0, .12); s.leaves((x, .11, .18), (.15, .09, .09), 200, .03)

    def spire(s):
        w = s.w; c = w / 2; z = 0
        if s.look == 'b':
            for k, (o, f) in enumerate(((.04, 6), (.2, 5), (.36, 4))): z = s.block(o, w - o, .06 + o, s.h - .04 - o, z, f, 'wall', 'tall', roof='flat', busy=0, garden=.9 if k < 2 else 0, keep=[(o + .14, w - o - .14, .2 + o, 9)], bays=5 - k); s.cornice(o, w - o, .06 + o, z); [s.box('trim', x - .05, x + .05, .03 + o, .1 + o, z - f * FH, z + .16) for x in (o + .05, w - o - .05)]
            R = .5; s.lathe('trim', c, c, [(R, z), (R, z + .5), (R + .05, z + .5), (R + .05, z + .55), (R - .04, z + .55)], 8); [s.quad('lit' if s.night else 'g1', *[(c + (R + .004) * math.cos(a0) * k, c + (R + .004) * math.sin(a0) * k, h) for a0, h in ()]) for k in ()]; s.clock(c, c - R * .93, z + .28, .17); s.lathe('copper', c, c, [(R + .02, z + .55), (R * .8, z + .75), (R * .42, z + 1.25), (R * .2, z + 1.75), (.015, z + 2.3), (.01, z + 2.6)], 8); t = z + 2.6
        elif s.look == 'a':
            z = .5; s.box('wall2', .04, w - .04, .2, s.h - .04, 0, z - .035); s.shopfront(.04, w - .04, .1, 0, z, False); s.top(.04, w - .04, .1, s.h - .04, z, 0, garden=1, keep=[(.3, w - .3, .35, 9)])
            for f in range(17):  # rounded rings, turning a little as they climb
                r = .74 - .016 * f - .1 * (f > 11); b = z + f * FH
                s.lathe('g1' if not s.night else s.pick('lit', 'g1', 'lit2'), c, c + .06, [(r - .05, b), (r - .05, b + FH)], 40); s.lathe('trim' if f % 6 != 5 else 'pop', c, c + .06, [(r - .06, b + FH * .68), (r, b + FH * .70), (r + .03, b + FH * .78), (r + .03, b + FH * .93), (r, b + FH), (r - .08, b + FH)], 48)
                for k in range(14): a = k * TAU / 14 + f * .1; s.rod('white', (c + (r - .04) * math.cos(a), c + .06 + (r - .04) * math.sin(a), b), (c + (r - .04) * math.cos(a), c + .06 + (r - .04) * math.sin(a), b + FH * .7), .008, 4)
                s.cyl('roof', c, c + .06, r - .02, b + FH - .01, b + FH + .004, 40)
            z += 17 * FH; r = .36; s.cyl('roof', c, c + .06, .38, z - .01, z + .01, 40); s.pad(c, c + .06, z, .3); s.lathe('trim', c + .28, c + .3, [(.05, z), (.03, z + .7), (.008, z + 1.6)], 12); t = z + 1.6
        else:
            for k, (o, f) in enumerate(((.03, 5), (.16, 6), (.32, 4), (.5, 3))):
                b = z; z = s.block(o, w - o, .06 + o, s.h - .04 - o, z, f, 'wall' if k % 2 == 0 else 'wall2', 'ribbon', busy=.2, garden=0, keep=[(o + .12, w - o - .12, .2 + o, 9)] if k < 3 else ())
                for x in (o - .02, w - o - .06): s.box('trim', x, x + .08, .0 + o, .16 + o, b, z + .15); s.box('cyan', x + .03, x + .05, -.006 + o, .0 + o, b + .1, z + .08)
            s.sign(c - .12, c + .12, .2, 5.5 * FH, 10 * FH, 'red'); s.truss(c, c, z, 1.5); t = z + 1.5; s.marks['mast'], s.marks['beacon'] = (c, c, t + .02), (c, c, t - .5)
        s.ball('red', (c, c, t + .02), .03, 10) if s.look != 'a' else s.ball('red', (c + .28, c + .3, t + .02), .03, 10)
        s.lathe('amber', c, c + (.0 if s.look != 'a' else .06), [(.10, t - .55), (.10, t - .45)], 16) if s.look == 'c' else None

    def truss(s, x, y, z, high, a=.14):
        n = 7
        for i in range(n):
            p, q = a * (1 - i / n), a * (1 - (i + 1) / n); u, v = z + high * i / n, z + high * (i + 1) / n
            for k in range(4):
                e, f = (((-1, -1), (1, -1), (1, 1), (-1, 1))[j % 4] for j in (k, k + 1)); s.rod('pop', (x + e[0] * p, y + e[1] * p, u), (x + e[0] * q, y + e[1] * q, v), .012); s.rod('pop', (x + e[0] * p, y + e[1] * p, u), (x + f[0] * q, y + f[1] * q, v), .007); s.rod('pop', (x + e[0] * p, y + e[1] * p, u), (x + f[0] * p, y + f[1] * p, u), .007)

    def arcade(s):
        """A glazed roof over a street, the stalls under it. Built along x, turned for a street that runs away from the viewer."""
        turn = s.h > s.w; L, W = (s.h, s.w) if turn else (s.w, s.h); keep = (s.V, s.F); s.V, s.F = {}, {}; s.C, kc = {}, s.C
        R, base = W / 2 - .12, .55; lamps = 'amber'; a = np.linspace(0, math.pi, 17); fl = {'a': .55, 'b': .72, 'c': .34}[s.look]
        arch = lambda x, o=0.: [(x, W / 2 - (R + o) * math.cos(t), base + (R + o) * fl * math.sin(t)) for t in a]
        if s.look == 'c': arch = lambda x, o=0.: [(x, .12 - o, base), (x, .12 - o, base + .22), (x, W * .36, base + .40 + o), (x, W * .36, base + .56 + o), (x, W * .64, base + .56 + o), (x, W * .64, base + .40 + o), (x, W - .12 + o, base + .22), (x, W - .12 + o, base)]
        n = max(2, round(L / .5)); X = np.linspace(.06, L - .06, n + 1); rib = {'a': 'white', 'b': 'pop', 'c': 'frame'}[s.look]
        s.sheet('glass' if s.look != 'c' else 'glass2', np.array([arch(x) for x in np.linspace(.06, L - .06, 2)]))
        for i, x in enumerate(X):
            s.path(rib, arch(x, .012), .024 if s.look == 'a' else .017, 8)
            for y in (.12, W - .12): s.box('trim' if s.look == 'a' else rib, x - .025, x + .025, y - .025, y + .025, 0, base + .02)
            if s.look == 'b' and i < n:
                for y in (.12, W - .12): t = np.linspace(0, math.pi, 9); s.path(rib, [(x + (X[1] - X[0]) * (.5 - .5 * math.cos(k)), y, base - .16 + .14 * math.sin(k)) for k in t], .010, 5)
        P0, P1 = arch(.06, .008), arch(L - .06, .008)
        for k in range(0, len(P0), 1 if s.look == 'c' else 2): s.rod(rib, P0[k], P1[k], .010 if s.look != 'c' else .018)
        for x in np.arange(.06, L - .06, .167): s.path(rib, arch(x, .006), .005, 4)
        if s.look == 'b':
            t = base + R * fl; s.box('pop', .2, L - .2, W / 2 - .13, W / 2 + .13, t - .02, t + .07); s.quad('glass2', (.18, W / 2 - .17, t + .07), (L - .18, W / 2 - .17, t + .07), (L - .18, W / 2, t + .17), (.18, W / 2, t + .17)); s.quad('glass2', (L - .18, W / 2 + .17, t + .07), (.18, W / 2 + .17, t + .07), (.18, W / 2, t + .17), (L - .18, W / 2, t + .17)); s.rod('copper', (.18, W / 2, t + .17), (L - .18, W / 2, t + .17), .016)
            for x in np.arange(.2, L - .2, .12): s.rod('pop', (x, W / 2 - .17, t + .07), (x, W / 2, t + .17), .006, 4)
        if s.look == 'c':
            for x in np.arange(.5, L - .3, 1.1): s.fan(x, W / 2, base + .575, .16, 7); s.sign(x + .25, x + .75, .1, base + .02, base + .19, s.pick('red', 'cyan', 'amber'))
        s.V2 = 0
        s.box('base', .06, L - .06, .1, W - .1, 0, .012)
        for x in np.arange(.35, L - .5, .75):  # the stalls
            for y in (W * .30, W * .62):
                if s.rnd() < .2: continue
                m = s.pick('cloth', 'cloth2', 'cloth3', 'pop', 'pop2'); s.box('wood', x, x + .42, y, y + .2, 0, .13); 
                for e in (x, x + .42): s.rod('wood', (e, y, 0), (e, y, .32), .01); s.rod('wood', (e, y + .2, 0), (e, y + .2, .32), .01)
                for j in range(7): u = x - .03 + j * .069; s.quad(m if j % 2 else 'white', (u, y - .06, .29), (u + .069, y - .06, .29), (u + .069, y + .24, .36), (u, y + .24, .36))
            s.ball(lamps, (x + .6, W / 2, base + .05), .028, 10)
        if s.look != 'c':
            for x in (.3, L - .3): s.box('trim', x - .12, x + .12, W / 2 - .12, W / 2 + .12, 0, .1); s.tree(x, W / 2, .1, .4, .15)
        V, F, C = s.V, s.F, s.C; s.V, s.F = keep; s.C = kc
        for m in V:
            v = np.concatenate(V[m]); v = v if not turn else np.stack([v[:, 1], v[:, 0], v[:, 2]], -1); f = np.concatenate(F[m]); f = f[:, ::-1] if turn else f; s.add(m, v, f, np.concatenate(C[m]) if m in C else None)

    def car(s):
        """A dusty runabout across its tile, nose right."""
        x0, y0, L, W = .16, .30, .68, .34; v = s.v; body = 'body'
        col = {'a': ('#d8d3c6', '#c8622a', '#3f8488'), 'b': ('#7e2f28', '#3f5a48', '#b09a6a'), 'c': ('#4e565e', '#b98a2c', '#6c3a30')}[s.look][(v - 1) % 3]
        s.m[body] = skin(body, col, .35, .1, dust=('#8a8070', .75), streak=.3, edge=.4, spec=.6)
        T, n, m = np.linspace(0, 1, 34), 34, 28; A = np.arange(m) / m * TAU; se = lambda t, e: np.sign(t) * np.abs(t) ** (2 / e)
        def loft(mt, xs, wd, lo, hi, e=4.):
            P = np.stack([np.stack([0 * A + x0 + L * x, y0 + W / 2 + W / 2 * w * se(np.cos(A), e), (l + h) / 2 + (h - l) / 2 * se(np.sin(A), e)], -1) for x, w, l, h in zip(xs, wd, lo, hi)]); P = np.concatenate([P, P[:, :1]], 1); s.sheet(mt, P)
            for i in (0, -1): c = P[i].mean(0); s.add(mt, np.concatenate([[c], P[i]]), [[0, j + 1, j + 2] for j in range(m)])
        f = lambda *k: np.interp(T, *zip(*k))
        if s.look == 'a': loft(body, T, f((0, .75), (.08, .95), (.9, .95), (1, .7)), f((0, .07), (.1, .04), (.9, .04), (1, .07)), f((0, .15), (.1, .18), (.35, .19), (.8, .17), (1, .12)), 3.4); cab = (.12, .82, .29, .80, 2.8)
        elif s.look == 'b': loft(body, T, f((0, .8), (.04, .94), (.95, .94), (1, .82)), f((0, .07), (1, .07)), f((0, .15), (.05, .17), (.6, .175), (.94, .165), (1, .14)), 7.); cab = (.18, .66, .27, .82, 5.)
        else: loft(body, T, f((0, .92), (.6, 1.), (.88, .96), (1, .78)), f((0, .05), (1, .05)), f((0, .19), (.45, .19), (1, .09)), 9.); cab = (.08, .70, .27, .74, 7.)
        a, b, t, w, e = cab; U = a + (b - a) * T; lo = np.full(n, .14); k = np.interp(T, (0, .16, .30 if s.look != 'c' else .5, .74 if s.look != 'c' else .55, 1), (.17, t - .012, t, t, .175)); s.m['cabin'] = pane('cabin', '#16232b', .08); loft('cabin', U, np.interp(T, (0, .2, .8, 1), (w, w * .92, w * .92, w)), lo, k, e)
        q = (T > .2) & (T < (.72 if s.look != 'c' else .62)); loft(body, U[q], np.full(q.sum(), w * .86), np.full(q.sum(), t - .02), np.full(q.sum(), t + .008), 6.)
        at = lambda x, k: float(np.interp(x, U, k)); K0 = at
        for x in (np.linspace(a + (b - a) * .30, a + (b - a) * .64, 2) if s.look != 'c' else [a + (b - a) * .42]):  # pillars and doors
            wx = x0 + L * x; z1 = at(x, k) - .006
            s.rod(body, (wx, y0 + W * (1 - w * 1.0) / 2 - .002, .15), (wx, y0 + W * (1 - w * .90) / 2 + .012, z1 - .012), .007, 6)
            s.rod('dark', (wx, y0 + W * .03 - .003, .07), (wx, y0 + W * .035 - .003, .145), .0022, 4)
        for y in (.18, .82): s.rod('dark', (x0 + L * (b + .015), y0 + W * y, .1755 if s.look != 'c' else .15), (x0 + L * .95, y0 + W * (y * .9 + .05), .155 if s.look != 'c' else .115), .002, 4)
        s.box('frame', x0 + L - .02, x0 + L + .012, y0 + W * .16, y0 + W * .84, .055, .08); s.box('frame', x0 - .012, x0 + .015, y0 + W * .12, y0 + W * .88, .06, .085)
        for y in (y0 + W * .06, y0 + W * .94): s.box(body, x0 + L * (b - .08), x0 + L * (b - .045), y - .025, y + .025, .175, .2)
        for x in (.18, .80):
            for y, o in ((y0 + (.03 if s.look == 'c' else .008), 1), (y0 + W - (.03 if s.look == 'c' else .008), -1)):
                c = np.array([x0 + L * x, y, .062]); K_ = np.arange(20) / 20 * TAU; P = np.stack([c + [.062 * math.cos(g), 0, .062 * math.sin(g)] for g in K_]); Q = P + [0, .05 * o, 0]; F = K.quads(2, 20, True); s.add('dark', np.concatenate([P, Q]), np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])); s.add('dark', np.concatenate([[c], P]), [[0, i + 1, (i + 1) % 20 + 1] for i in range(20)]); s.add('steel', np.concatenate([[c - [0, .003 * o, 0]], c - [0, .003 * o, 0] + (P - c) * .55]), [[0, i + 1, (i + 1) % 20 + 1] for i in range(20)])
        for y in (y0 + W * .24, y0 + W * .76 - .05): s.box('lit2', x0 + L - .02, x0 + L + .004, y, y + .05, .09, .115); s.box('red', x0 - .004, x0 + .01, y, y + .045, .11, .13)
        s.box('dark', x0 + .1, x0 + L - .1, y0 + .06, y0 + W - .06, .02, .06)
        if s.look != 'a': s.box('frame', x0 + L * .22, x0 + L * .6, y0 + .07, y0 + .08, cab[2] + .006, cab[2] + .022); s.box('frame', x0 + L * .22, x0 + L * .6, y0 + W - .08, y0 + W - .07, cab[2] + .006, cab[2] + .022)
        for _ in range(5): s.leaves((x0 + s.rnd(0, L), y0 - .02, .02), (.04, .02, .025), 24, .02)

    def stripped(s, mass, step):
        """The lot being taken apart, from its standing blocks (`mass`). 1: the top floors off, panels out, scaffold and a net over the front, girders
        over the hole. 2: only the frame, and what fell."""
        s.strip = step; low = min(q[2] for q in mass); front = [q for q in mass if q[2] < low + .25]; tops = []
        for x0, x1, y0, y1, z0, nf, fh, m, style in mass:
            under = [q for q in tops if q[0] <= x0 + .02 and q[1] >= x1 - .02 and q[2] <= y0 + .1 and q[3] >= y1 - .1]
            if z0 > 0:  # (what stands on a block that has come down stands lower, or is gone)
                if not under or step == 2 and nf < 3: continue
                z0 = min(z0, max(q[4] for q in under))
            keep = max(1, math.ceil(nf * (.62 if step == 1 else .5))); z = z0 + keep * fh; tops.append((x0, x1, y0, y1, z))
            nx, ny = max(1, round((x1 - x0) / .62)), max(1, round((y1 - y0) / .7)); X, Y = np.linspace(x0 + .04, x1 - .04, nx + 1), np.linspace(y0 + .05, y1 - .05, ny + 1)
            if step == 1:
                s.front(x0, x1, y0, z0, keep, None, m, style, fh); s.box('dark', x0 + .03, x1 - .03, y0 + .10, y1 - .03, z0, z - fh * .75)
                for q in ((x0, x0 + .045, y0 + .09, y1), (x1 - .045, x1, y0 + .09, y1), (x0 + .045, x1 - .045, y1 - .05, y1)): s.box(m, *q, z0, z)
                for a in np.arange(x0 + .1, x1 - .05, .19): 
                    if s.rnd() < .8: s.box(s.pick('rust', 'rust', 'frame'), a, a + .035, y0 + .05, y1 - .03, z - .05, z - .015)
                for a in Y: s.box('frame', x0 + .02, x1 - .02, a - .03, a + .03, z - .09, z - .045)
                for i, a in enumerate(X):  # the floor above: its columns still up
                    for b in Y:
                        if s.rnd() < .7: k = s.rnd(.3, 1.) * fh; s.box('trim', a - .03, a + .03, b - .03, b + .03, z - .05, z + k); s.rod('rust', (a, b, z + k), (a + s.rnd(-.03, .03), b, z + k + .1), .006, 4)
                for _ in range(int((x1 - x0) * (y1 - y0) * 2)): a, b = s.rnd(x0 + .1, x1 - .3), s.rnd(y0 + .15, y1 - .2); s.box(s.pick('wood', 'steel', m), a, a + s.rnd(.1, .2), b, b + .06, z - .015, z + .01)
            else:
                for f in range(keep + 1):
                    u = z0 + f * fh
                    for i in range(nx):
                        for j in range(ny):
                            if f == 0 or s.rnd() < (.72 if f < keep else .42): s.box('base', X[i] - .03, X[i + 1] + .03, Y[j] - .03, Y[j + 1] + .03, u - .03, u)
                    if f:
                        for b in Y: s.box('trim', x0, x1, b - .025, b + .025, u - .075, u - .028)
                        for a in X: s.box('trim', a - .025, a + .025, y0 + .02, y1 - .02, u - .072, u - .029)
                for a in X:
                    for b in Y:
                        k = s.rnd(.05, .6) * fh; s.box('trim', a - .035, a + .035, b - .035, b + .035, z0, z + k)
                        for o in (-.015, .015): s.rod('rust', (a + o, b, z + k), (a + o + s.rnd(-.03, .03), b, z + k + s.rnd(.06, .16)), .005, 4)
        if step == 1:  # poles, decks, a green net over some of it, crates at the foot
            for x0, x1, y0, y1, z0, nf, fh, m, style in front:
                z = max(1, math.ceil(nf * .62)) * fh + z0; y = max(.012, y0 - .11); n = max(1, round((x1 - x0) / .5)); P = np.linspace(x0 + .02, x1 - .02, n + 1); lifts = np.arange(FH, z + .2, FH)
                for a in P: s.rod('pop', (a, y, 0), (a, y, z + .3), .011); s.rod('pop', (a, y0 - .01, 0), (a, y0 - .01, z + .3), .008)
                for u in lifts:
                    s.box('wood', x0, x1, y + .005, y0 - .005, u - .012, u); s.rod('pop', (x0, y, u + .12), (x1, y, u + .12), .007, 5); s.rod('pop', (x0, y, u - .015), (x1, y, u - .015), .009, 5)
                for i in range(n):
                    if s.rnd() < .5: k = int(s.R.integers(len(lifts))); u = lifts[k]; s.rod('pop', (P[i], y - .004, u - FH), (P[i + 1], y - .004, u), .007, 5)
                a, b = (x0, x0 + (x1 - x0) * s.rnd(.45, .7)) if s.rnd() < .5 else (x1 - (x1 - x0) * s.rnd(.45, .7), x1); t = np.linspace(0, 1, max(8, int((b - a) * 16))); v = np.linspace(0, 1, 12); zt, zb = z + .16, z * .22
                s.sheet('net', np.array([[(a + (b - a) * i, y - .012 - .012 * math.sin(i * 37 + j * 3), zb + (zt - zb) * j + .03 * math.sin(i * 21) * (j == 0)) for j in v] for i in t]))
        x0, x1, y0 = min(q[0] for q in front), max(q[1] for q in front), min(q[2] for q in front)
        if step == 2: s.box('base', x0 - .01, x1 + .01, y0, max(q[3] for q in front), 0, .02)
        for _ in range(int((x1 - x0) * (9 if step == 1 else 30))):  # rubble
            a, b, k = s.rnd(x0, x1), s.rnd(.015, y0 + .1) if s.rnd() < .5 or step == 1 else s.rnd(.05, s.h - .1), s.rnd(.02, .07); s.box(s.pick('base', 'wall', 'wall2', 'trim', 'rust'), a - k, a + k * s.rnd(.4, 1.), b, b + k, 0, k * s.rnd(.5, 1.3))
        for _ in range(max(1, int((x1 - x0) * 1.2))): a = s.rnd(x0 + .05, x1 - .25); s.box(s.pick('wood', 'pop', 'pop2'), a, a + .15, .012, .012 + min(.12, y0 + .05), 0, s.rnd(.09, .16))
        q = max(tops, key=lambda t: (t[1] - t[0]) * (t[3] - t[2])); s.posts = [(q[4], 1, (q[0] + q[1]) / 2, q[2] + .15)]

    def flush(s, x=0., y=0.):
        for m in s.V:
            V, F = np.concatenate(s.V[m]) + [x, y, 0], np.concatenate(s.F[m]); C = np.concatenate(s.C[m]) if m in s.C else None
            o = K.mesh(m, V, F, s.m[m], col=C, soft=m in ('body', 'cabin')); o.matrix_world = Matrix.Diagonal((1, 1 / SL, 1, 1))
        s.high = max(float((v[:, 1] + v[:, 2] * CL).max()) for q in s.V.values() for v in q)


def light(night):
    from mathutils import Vector
    def sun(d, e, c, a):
        L = bpy.data.lights.new('sun', 'SUN'); L.energy, L.color, L.angle = e, c, a; o = bpy.data.objects.new('sun', L); o.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o)
    if night: sun((-.8, .95, 2.), .30, (.6, .72, 1), .05); sun((-.4, -1., .8), .08, (.6, .75, 1.), 1.); K._world(dict(sun=(-1, .85, 1.75)), np.array([.05, .065, .12]))
    else: sun((-1., .62, 1.55), 3.6, (1, .95, .85), .02); sun((-.55, -1., .55), 2.1, (1, .96, .90), .8); K._world(dict(sun=(-1, .85, 1.75)), np.array([.55, .62, .74]))


def snap(px, py, wide, at, samples, over, bloom, raw=False):
    s = bpy.context.scene; r = s.render
    c = bpy.data.cameras.new('eye'); c.type, c.ortho_scale, c.clip_end, c.sensor_fit = 'ORTHO', wide, 200, 'HORIZONTAL'
    o = bpy.data.objects.new('eye', c); s.collection.objects.link(o); fwd, up = np.array([0, CL, -SL]), np.array([0, SL, CL])
    o.location, o.rotation_euler = tuple(np.array([at[0], 0, 0]) + up * at[1] - fwd * 60), (math.pi / 2 - LEAN, 0, 0); s.camera = o
    W, H = px * over, py * over; r.resolution_x, r.resolution_y = W, H; r.film_transparent = True; r.threads_mode, r.threads = 'FIXED', int(os.environ.get('THREADS', 3))
    r.image_settings.file_format, r.image_settings.color_mode, r.image_settings.color_depth = 'OPEN_EXR', 'RGBA', '32'
    y = s.cycles; y.samples, y.use_adaptive_sampling, y.max_bounces, y.diffuse_bounces, y.glossy_bounces, y.transparent_max_bounces, y.sample_clamp_indirect, y.use_denoising, y.denoiser = samples, False, 6, 3, 3, 16, 4, True, 'OPENIMAGEDENOISE'
    with tempfile.TemporaryDirectory() as d:
        r.filepath = d + '/a.exr'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(r.filepath); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'PREMUL'; A = np.empty(W * H * 4, np.float32); im.pixels.foreach_get(A)
    A = A.reshape(H, W, 4)[::-1].astype(float)
    if raw: return A
    a, c = np.clip(A[..., 3:], 0, 1), np.clip(A[..., :3], 0, 30)
    hot = np.clip(c - 1.2, 0, 3); k = W / wide / 100; g = sum(ndimage.gaussian_filter(hot, (q * k, q * k, 0)) * f for q, f in ((2.5, .5), (8, .35), (20, .25)))
    m = c.max(-1, keepdims=True); n = .74; c = c * np.where(m > n, (n + (1 - n) * (1 - np.exp(-(m - n) / (1 - n)))) / np.maximum(m, 1e-6), 1)
    e = eye(np.clip(c / np.maximum(a, 1e-3), 0, 1)); y = e.mean(-1, keepdims=True); e = np.clip(y + (e - y) * 1.08, 0, 1) * a; q = eye(np.clip(g * bloom, 0, 1))
    P = np.concatenate([1 - (1 - e) * (1 - q), np.maximum(a, q.max(-1, keepdims=True))], -1).reshape(py, over, px, over, 4).mean((1, 3)); b = ndimage.gaussian_filter(P[..., :3], (.9, .9, 0)); P[..., :3] = np.clip(P[..., :3] + .45 * (P[..., :3] - b) * (P[..., 3:] > .98), 0, P[..., 3:])
    return Image.fromarray((np.clip(np.concatenate([P[..., :3] / np.maximum(P[..., 3:], 1e-4), P[..., 3:]], -1), 0, 1) * 255 + .5).astype(np.uint8), 'RGBA')


SIZE = dict(street=(14, 12), house=(2, 2), shop=(3, 2), flats=(3, 3), tower=(3, 4), school=(5, 5), hall=(6, 5), spire=(2, 2), arcade=(4, 2), car=(1, 1))


def build(look, kind, w, h, v, night):
    q = Lot(look, w, h, v, night); q.v = v; getattr(q, kind)(); return q


def street(look, night):
    """A block of town: two rows and the road between, for judging a look as a whole. Its size in tiles."""
    rows = [('house', 2, 2, 1, .1, .7), ('shop', 3, 2, 2, 2.2, .7), ('arcade', 4, 2, 1, 5.4, .7), ('house', 2, 2, 3, 9.6, .7), ('shop', 2, 2, 5, 11.8, .7),
            ('flats', 3, 3, 1, .1, 5.9), ('tower', 3, 4, 2, 3.3, 5.9), ('hall', 5, 5, 1, 6.5, 5.9), ('spire', 2, 2, 1, 11.7, 5.9),
            ('car', 1, 1, 1, 1.3, 4.35), ('car', 1, 1, 2, 5.1, 4.9), ('car', 1, 1, 3, 9.4, 4.3), ('car', 1, 1, 2, 12.2, 4.9), ('car', 1, 1, 3, 3.2, -.3)]
    top = 0
    for kind, w, h, v, x, y in rows: q = build(look, kind, w, h, v, night); q.flush(x, y); top = max(top, q.high)
    g = Lot(look, 14, 14, 9, night); g.m |= dict(road=skin('road', '#3a3b3c', .95, dust=('#5a5548', .6), grime=.3), walk=skin('walk', '#87847a', .95, seams=(.25, .25), dust=GRIT), line=skin('line', '#b9b3a0', .9, dust=('#5a5548', .8)))
    for a, b in ((-2, .45), (3.9, 5.65)): g.box('road', -3, 18, a, b, -.05, -.02)
    for a, b in ((.45, 3.9), (5.65, 16)): g.box('walk', -3, 18, a, b, -.05, .0)
    for x in np.arange(-.2, 14, .8): g.box('line', x, x + .4, 4.76, 4.79, -.03, -.018)
    for x in np.arange(.9, 14, 2.6):  # lamps along the kerb, and what grows at it
        for y in (3.8, 5.75): g.rod('frame', (x, y, 0), (x, y, .75), .015); g.rod('frame', (x, y, .75), (x, y - .2, .78), .012); g.box('lit2' if night else 'white', x - .03, x + .03, y - .24, y - .13, .765, .78)
    for _ in range(70): g.leaves((g.rnd(0, 14), g.pick(.48, 3.86, 3.95, 5.62, 5.7) + g.rnd(-.03, .03), .02), (.07, .03, .03), 34, .022)
    g.flush(); return 14, 5.9 + top


if __name__ == '__main__':
    out, names, quick = sys.argv[1], [a for a in sys.argv[2:] if a != 'quick'], 'quick' in sys.argv
    os.makedirs(out, exist_ok=True)
    for name in names:
        t = time.time(); night = name.endswith('@night'); a, look = name.split('@')[0].rsplit('-', 1); kind, *r = a.split(':'); w, h = map(int, r[0].split('x')) if r else SIZE[kind]; v = int(r[1]) if len(r) > 1 else 1
        if kind == 'street':
            K.clean(); w, hi = street(look, night); light(night); ppt = 40 if quick else 80; hi = 13.; lo = -.3
            snap(round(w * ppt), round((hi - lo) * ppt), w, (w / 2, (lo + hi) / 2), 10 if quick else 10, 1 if quick else 2, .5).save(f'{out}/{name}.png'); print(name, round(time.time() - t, 1), 's', flush=True); continue
        K.clean(); q = build(look, kind, w, h, v, night); q.flush(); light(night)
        g = K.mesh('ground', [[-30, -30, 0], [40, -30, 0], [40, 40, 0], [-30, 40, 0]], [[0, 1, 2, 3]], skin('ground', '#77746c', .95, seams=(.5, .5), dust=('#5f5a4d', .6), grime=.9), soft=False)
        m = .35 if kind != 'car' else .05; wide, lo, hi = w + 2 * m, -m, q.high + .15; ppt = (110 if kind != 'car' else 420) if not quick else (100 if kind != 'car' else 300)
        px, py = round(wide * ppt), round((hi - lo) * ppt); snap(px, py, wide, (w / 2, (lo + hi) / 2), 12 if quick else 12, 1 if quick else 2, .5).save(f'{out}/{name.replace(":", "_")}.png'); print(name, px, py, round(time.time() - t, 1), 's', flush=True)

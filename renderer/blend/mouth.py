"""The way into a cave (js/caves-ui.js): a rock outcrop with an arched, dark mouth that faces the viewer, one for each kind of cave, open and
filled with rock (kinds: open, shut, foot, footshut, mask); and what it looks like from in the cave, the same mouth with daylight in it. Built and lit with kit.py (Blender's Cycles).

    python mouth.py <outDir> [name,name...] [quick]        SAMPLES=24 before it: fewer rays
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from PIL import Image
import kit as K
from kit import noise, TAU

SCALE, ANCHOR = 5.0, (0.5, 0.60) # (tiles across the picture; the middle of the entrance's tile in it)
ROCK = {'sandstone': '#a5794f', 'limestone': '#8f8e86', 'geode': '#5a5f70'}
EARTH = {'sandstone': '#7d5a3a', 'limestone': '#6d675a', 'geode': '#544b5c'}


def dark(name, colour, glow=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    o, e = t.nodes.new('ShaderNodeOutputMaterial'), t.nodes.new('ShaderNodeEmission')
    e.inputs[0].default_value = (*[float(v) for v in K.lin(colour)], 1)
    e.inputs[1].default_value = 1 if glow is None else glow
    t.links.new(e.outputs[0], o.inputs[0])
    return m


def arch(w, h, n=40, flat=2.4):
    """Points round a mouth w wide and h high, from its left foot over the top to its right."""
    a = np.linspace(math.pi, 0, n)
    c, s = np.cos(a), np.sin(a)
    return np.stack([w / 2 * np.sign(c) * np.abs(c) ** (2 / flat), h * np.abs(s) ** (2 / flat)], -1)


def bore(w, h, y0, y1, mat, seed=0, back=None):
    """The hole itself: rough walls going back into the rock, narrower and lower the farther in."""
    P, m = arch(w, h), 26
    V = []
    for i, f in enumerate(np.linspace(0, 1, m)):
        k = 1 - 0.28 * f
        q = P * k * (1 + 0.10 * noise(P[:, 0] * 3, P[:, 1] * 3, f * 5, seed=seed, octaves=3))[:, None]
        V.append(np.stack([q[:, 0], np.full(len(q), y0 + (y1 - y0) * f), q[:, 1] - 0.02], -1))
    K.mesh('bore', np.concatenate(V), K.quads(m, len(P))[:, ::-1], mat)
    e = V[-1]
    K.mesh('end', np.concatenate([e, [[0, y1, 0]]]), np.array([[i, i + 1, len(e)] for i in range(len(e) - 1)]), back or dark('black', '#050506'), soft=False)


def rocks(look, w, h, seed, tall=1.0, wide=1.0, deep=1.0, small=1.0):
    """The outcrop: big stones that make the arch, and the mass behind and beside it, lower toward its ends."""
    R, S = np.random.default_rng(seed), []
    P = arch(w, h, 11 if small >= 1 else 15)
    for i, (x, z) in enumerate(P): # (the arch)
        r = R.uniform(0.27, 0.36) * small
        out = np.array([x / (w / 2), z / h * 0.9])
        out /= np.linalg.norm(out) + 1e-6
        S.append((x + out[0] * r * 0.95, 0.30 + R.uniform(-0.06, 0.08), max(0.08, z + out[1] * r * 0.95), r))
    for _ in range(int(70 * wide)): # (the mass)
        x, y = R.uniform(-1.45, 1.45) * wide, R.uniform(0.35, 1.45 * deep)
        e = max(0.0, 1 - (abs(x) / (1.55 * wide)) ** 2.6) * (1 - 0.55 * ((y - 0.35) / (1.2 * deep)) ** 2)
        top = (h + 0.42) * tall * e * R.uniform(0.75, 1.05)
        r = R.uniform(0.24, 0.44)
        for z in np.arange(0.05, max(0.1, top - r * 0.6), 0.30):
            if abs(x) < w / 2 + r * 1.1 and z < h + r * 1.1 and y < 1.5:
                continue
            S.append((x, y, z, r))
        if abs(x) >= w / 2 + r or top > h + r:
            S.append((x, y, max(0.05, top - r * 0.4), r * R.uniform(0.7, 1)))
    for y in np.arange(0.55, 1.62 * max(deep, 0.95), 0.27): # (the roof over the hole and its back)
        for x in np.arange(-w / 2 - 0.1, w / 2 + 0.11, 0.30):
            q = 1 - (abs(x) / (w / 2 + 0.55)) ** 2.4
            S.append((x + R.uniform(-0.08, 0.08), y + R.uniform(-0.06, 0.06), h * (0.35 + 0.65 * q) * (1.0 - 0.10 * (y - 0.5)) + 0.20 + R.uniform(-0.05, 0.12) * tall, R.uniform(0.27, 0.38)))
    for z in np.arange(0.1, h + 0.1, 0.3):
        for x in np.arange(-w / 2, w / 2 + 0.01, 0.32):
            S.append((x, 1.72 * max(deep, 0.95), z * 0.85, 0.34))
    for x0 in (-1, 1): # (shoulders that come forward a little and fallen blocks)
        for k in range(4):
            r = R.uniform(0.10, 0.24) * (1 - 0.1 * k)
            S.append((x0 * (w / 2 + 0.22 + 0.24 * k), 0.16 - 0.10 * k + R.uniform(-0.06, 0.06), r * 0.4, r))
    return S


def crumbs(look, n, seed, w):
    where = lambda x, y: float(np.exp(-((x / 1.35) ** 4) - (((y - 0.1) / 0.75) ** 4)) * (0.15 if abs(x) < w * 0.42 else 1))
    return K.scatter(n, 3.6, 2.4, where, seed, 0.012, 0.075, 2.6)


def path(look, w, seed, length=1.0):
    """Worn earth in front of and in the mouth, thin at its edges."""
    n, m = 70, 90
    x, y = np.meshgrid(np.linspace(-1.5, 1.5, m), np.linspace(-1.25, 1.2, n))
    ed = np.hypot(x / (w * 0.62 + 0.10 * noise(x * 2, y * 2, seed=seed + 3)), np.where(y < 0.3, (y - 0.3) / (length + 0.12 * noise(x * 3, y * 3, seed=seed + 4)), (y - 0.3) * 0.2))
    z = 0.030 * (1 - ed) + 0.010 * noise(x * 7, y * 7, seed=seed, octaves=4)
    K.mesh('path', np.stack([x, y, np.where(ed < 1.15, z, -0.05)], -1).reshape(-1, 3), K.quads(n, m), K.stuff('earth', EARTH[look], 0.95, vary=0.35, grain=9, bump=0.01))


def scene(look, form, shut, inside=False, bare=False):
    seed = {'sandstone': 4, 'limestone': 9, 'geode': 15}[look]
    m = K.rubble('rock', ROCK[look], 15.0)
    for n in m.node_tree.nodes: # (finer cracks than the quarry's: at this size they would be lines)
        if n.type == 'MAP_RANGE' and abs(n.inputs[2].default_value - 0.030) < 1e-6:
            n.inputs[2].default_value, n.inputs[3].default_value = 0.022, 0.62
    if form == 'A': # a tall arch in an outcrop of big blocks
        w, h, S = 1.25, 1.55, None
        S = rocks(look, w, h, seed)
    elif form == 'B': # a wide low mouth under a long ledge
        w, h = 1.7, 1.05
        S = rocks(look, w, h, seed + 1, 1.0, 1.12, 0.85)
        R = np.random.default_rng(seed)
        S += [(x, 0.22 + R.uniform(-0.05, 0.05), h + 0.24 + 0.05 * math.sin(x * 3), 0.42) for x in np.arange(-1.05, 1.06, 0.42)]
    else: # a jagged split between two leaning crags
        w, h = 1.0, 1.9
        S = rocks(look, w, h, seed + 2, 0.9, 0.9, 0.9)
        S += [(-0.95, 0.45, 0.9, 0.62), (-0.80, 0.5, 1.7, 0.50), (0.98, 0.5, 0.75, 0.60), (0.82, 0.55, 1.45, 0.46), (0.20, 0.62, 2.35, 0.46)]
    K.quarry('crag', S, m, seed, 4)
    if inside:
        bore(w, h, 0.25, 1.35, m, seed, dark('day', '#fff3d6', 5.0))
        L = bpy.data.lights.new('in', 'AREA')
        L.energy, L.size, L.color = 26, 0.9, (1, 0.93, 0.8)
        o = bpy.data.objects.new('in', L)
        o.location, o.rotation_euler = (0, 1.1, h * 0.75), (math.radians(-68), 0, 0)
        bpy.context.scene.collection.objects.link(o)
    else:
        bore(w, h, 0.25, 1.5, m, seed)
    if bare: # (only what stands up)
        return
    path(look, w, seed, 0.42)
    K.quarry('crumbs', [(x, y, q * 0.3, q) for x, y, q in crumbs(look, 110, seed, w)], m, seed, 2, 0.7, 9)
    if look == 'geode':
        R = np.random.default_rng(3)
        g = K.stuff('crystal', '#63dbe2', 0.12, vary=0.1, spec=0.9, bump=0, glow=('#22c4d6', 0.5))
        for i in range(16):
            a = R.uniform(0.05, 0.95) * math.pi
            x, z, l = -math.cos(a) * (w / 2 + 0.16), math.sin(a) * (h + 0.14), R.uniform(0.18, 0.42)
            d = np.array([-math.cos(a) * 0.5, -1.0, math.sin(a) * 0.6 + 0.15]) + R.normal(0, 0.25, 3)
            d /= np.linalg.norm(d)
            p = np.array([x, 0.14, max(0.05, z)])
            K.tube(f'c{i}', [p, p + d * l * 0.75, p + d * l], [0.055, 0.05, 0.004], g, 6)
    if shut:
        R = np.random.default_rng(seed + 40)
        F = []
        for z in np.arange(0.08, h + 0.1, 0.26):
            k = 1 - 0.55 * (z / h)
            for x in np.arange(-w / 2 * k, w / 2 * k + 0.01, 0.30):
                F.append((x + R.uniform(-0.06, 0.06), 0.12 - 0.35 * (1 - z / h) + 0.25 * z / h + R.uniform(-0.05, 0.05), z, R.uniform(0.19, 0.29)))
        for _ in range(16):
            F.append((R.uniform(-w * 0.55, w * 0.55), R.uniform(-0.62, -0.15), 0.05, R.uniform(0.07, 0.17)))
        K.quarry('fill', F, m, seed + 5, 4)


def plug(look):
    """Rock filling an opening, seen from above: a low heap of broken stone, the big pieces in the middle."""
    seed = {'sandstone': 4, 'limestone': 9, 'geode': 15}[look]
    R, F = np.random.default_rng(seed), []
    for ring, n, r in ((0.0, 1, 0.40), (0.42, 6, 0.33), (0.80, 12, 0.27), (1.08, 17, 0.18), (1.28, 18, 0.09)):
        for k in range(n):
            a, q = TAU * (k + R.uniform(-0.3, 0.3)) / n, ring * R.uniform(0.9, 1.1)
            F.append((math.cos(a) * q, math.sin(a) * q, 0.34 * (1 - (q / 1.4) ** 2), r * R.uniform(0.8, 1.2)))
    K.quarry('plug', F, K.rubble('rock', ROCK[look], 15.0), seed, 4)
    path(look, 2.0, seed)


def one(name, out, px, samples):
    look, form, kind = name.split('-')
    K.clean()
    if form == 'plug':
        plug(look)
    else:
        scene(look, form, kind in ('shut', 'footshut'), kind in ('foot', 'footshut'), kind == 'mask')
    K.light('day', EARTH[look])
    K.eye_at(4.0 if form == 'plug' else SCALE, (0.5, 0.5) if form == 'plug' else ANCHOR)
    if kind == 'mask': # (white where the rock stands: the game lays it over robots behind it)
        f = bpy.data.objects['floor']
        f.is_shadow_catcher, f.is_holdout = False, True
        a = np.asarray(K._shoot(px, 16, True))[..., 3]
        im = Image.fromarray(np.dstack([np.full((*a.shape, 3), 255, np.uint8), (np.clip(a, 0, 1) * 255).astype(np.uint8)]), 'RGBA')
    else:
        im = K.shoot(px, samples, int(os.environ.get('OVER', 1 if px < 400 else 2)))
    im.save(os.path.join(out, name + '.png'))


if __name__ == '__main__':
    out, names = sys.argv[1], sys.argv[2].split(',')
    quick = 'quick' in sys.argv
    for n in names:
        one(n, out, 256 if quick else 512 if n.split('-')[1] == 'plug' else 640, int(os.environ.get('SAMPLES', 24 if quick else 64)))
        print(n, flush=True)

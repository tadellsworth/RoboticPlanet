"""The landmarks people made, as they lie there now (js/landmarks.js, LORE.md: the atlas): the three wrecks, the Pathfinder's hull, the
shafts of the Breach Fields, the welcome sign, the small empty houses and their street, and The Dam's walls (js/dam.js), whole and burst, and
the rim of the basin under their spillway, for each way they face. Built and lit with kit.py (Blender's Cycles; `pip install bpy`); the street is numpy alone.

    python made.py <outDir> [name,name...] [day,morning,evening,night] [quick]

writes <outDir>/<hour>/<name>.png, see-through, with exactly the canvas, scale and anchor js knows (FRAMES; art/art-manifest.js). `quick`:
a rough one, for looking; SAMPLES=9 before the command: fewer rays, for a busy machine. Then: python install_made.py <outDir> (WebP, into art/). One to four minutes a picture on three cores.
"""
import math
import os
import sys
import time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
import kit as K
from kit import Place, mix, noise, smooth, lin, SL, CL, TAU

# name: (tiles across, anchor, pixels, the biome it lies in)
FRAMES = {
    'wreck-survey': (4.9407, (0.5, 0.58), 512, 'volcanic'), 'wreck-kestrel': (4.9407, (0.5, 0.58), 512, 'swamp'),
    'wreck-halvard': (4.9407, (0.5, 0.58), 512, 'autumn'), 'hull': (7.9618, (0.5, 0.6), 768, 'desert'),
    'shaft': (1.6129, (0.5, 0.55), 256, 'alien'), 'sign': (1.8182, (0.5, 0.68), 256, 'jungle'),
}


def span(name):
    """How wide and deep the piece of ground is that the picture shows, and its middle (tiles on the ground)."""
    sc, an, _, _ = FRAMES[name]
    return sc, sc / SL, (0, (an[1] - 0.5) * sc / SL)


def lattice(name, a, b, wide, mat, bays=9, r=0.008):
    """A thin lattice mast from a to b."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    u = np.cross(d, [0.3, 1, 0.1])
    u /= np.linalg.norm(u)
    w = np.cross(d, u)
    c = [u * math.cos(q) + w * math.sin(q) for q in (0, TAU / 3, 2 * TAU / 3)]
    P = lambda t, k: a + (b - a) * t + c[k % 3] * wide * (1 - 0.45 * t)
    for k in range(3):
        K.tube(f'{name}{k}', [P(0, k), P(0.5, k), P(1, k)], r, mat, 5)
    for i in range(bays):
        for k in range(3):
            K.tube(f'{name}z{i}{k}', [P(i / bays, k), P((i + 0.5) / bays, k + 1), P((i + 1) / bays, k)], r * 0.7, mat, 4)


def dish(name, place, wide, deep, front, frame, seed=0, dent=0.05, feed=True):
    """A dish antenna looking along its own x: the bowl of twelve panels, its rim, the feed on three legs, the frame behind it."""
    n, m = 26, 73
    r, a = np.meshgrid(np.linspace(0.02, 1, n), np.linspace(0, TAU, m), indexing='ij')
    k = 1 + dent * noise(r * 2, np.cos(a) * 2, np.sin(a) * 2, seed=seed, octaves=2) * r
    x = deep * r ** 2 + 0.012 * np.abs(np.sin(a * 6)) ** 0.15 * r - 0.012
    P = np.stack([x * k, r * wide * np.cos(a) * k, r * wide * np.sin(a) * k], -1)
    K.mesh(name, place(P.reshape(-1, 3)), K.quads(n, m), front, uv=np.stack([r, a / TAU], -1).reshape(-1, 2))
    q = a[0]
    K.tube(name + 'rim', place(np.stack([np.full(m, deep), wide * np.cos(q), wide * np.sin(q)], -1) * k[-1][:, None]), 0.013, frame, 6)
    if feed:
        for t in (0.4, 0.4 + TAU / 3, 0.4 + 2 * TAU / 3):
            K.tube(name + 'leg', place([[deep * 0.8, wide * 0.9 * math.cos(t), wide * 0.9 * math.sin(t)], [deep + wide * 0.62, 0.02 * math.cos(t), 0.02 * math.sin(t)]]), 0.008, frame, 5)
        K.lathe(name + 'horn', [deep + wide * 0.52, deep + wide * 0.60, deep + wide * 0.76, deep + wide * 0.78], [0.045, 0.05, 0.035, 0.0], frame, place, 16)


# ------------------------------------------------------------------------------------------------- the Ninth Survey

def survey():
    """A slim Accord survey craft down in the ash: it slid in from the left and lies on its belly, its back broken open, one wing gone,
    ash drifted over its tail and its far side. Its dish and its mast still look at the sky."""
    ash = '#6f6964'
    E = K.Earth(*span('wreck-survey')[:2], 'volcanic', seed=4, colour='#413932', middle=span('wreck-survey')[2])
    steel, dark = K.stuff('steel', '#6d6e6e', 0.5, 0.75, rust=0.25, dust=(ash, 0.55)), K.stuff('dark', '#1b1a19', 0.8, 0.2, dust=(ash, 0.3))
    B = Place((-0.02, 0.16, 0.15), yaw=-9, pitch=-2.5, roll=7)
    L = 3.35

    def form(u):
        x = (u - 0.5) * L
        w = 0.35 * smooth(0, 0.30, u) ** 0.8 * (0.06 + 0.94 * np.clip(1 - (np.clip(u - 0.66, 0, 1) / 0.345) ** 2.2, 0, 1) ** 0.8) + 0.055 * (1 - smooth(0, 0.35, u)) + 0.012
        h = w * (0.92 + 0.25 * np.exp(-((u - 0.80) / 0.07) ** 2))
        return x, 0 * u, 0.06 * smooth(0.3, 0.0, u), w, h, 2.3

    def marks(alb, S, T, W):
        g = 2.1
        alb = mix(alb, lin('#5f6f80'), smooth(0.015, 0, np.abs(S - 2.38) - 0.07) * 0.9)
        alb = mix(alb, lin('#2d3338'), W('NINTH SURVEY', (1.62, 0.40), 0.125, gap=0.05) * 0.85)
        return mix(alb, lin('#15191c'), smooth(0.012, 0, np.maximum(np.abs(S - 2.80) - 0.13 + 0.5 * np.abs(T - g * 0.25), np.abs(T - g * 0.25) - 0.17)))  # (the cockpit's glass)
    m = K.skin(L, 2.1, seed=5, paint='#d2cfc4', panel=(0.31, 0.25), holes=[(0.92, 1.30, 0.62, 0.95), (1.72, 2.06, 0.62, 0.86), (0.05, 0.42, 0.05, 0.30), (0.62, 0.78, 0.30, 0.46)], wear=0.46, rust=0.16, dirt=0.7,
               grime='#332d29', marks=marks, dust=(ash, 0.62), ragged=0.09)
    P = K.hull('body', m, form, B, K.painted('skin', m), dent=0.055, curl=0.09, seed=5)
    K.ribs('ribs', form, B, np.linspace(0.05, 0.66, 17), steel, inner=0.92, stringers=12, run=(0.03, 0.68))
    # its wings: the far one whole, the near one snapped, the piece of it lying off to the lower left; a tail in a V
    wm = K.skin(1.6, 1.4, seed=9, paint='#bdbab0', panel=(0.24, 0.2), wear=0.62, rust=0.14, dirt=0.75, grime='#332d29', dust=(ash, 0.9), seams=0.35, line=0.005,
                marks=lambda a, S, T, W: mix(a, lin('#5f6f80'), smooth(0.01, 0, np.abs(S - 1.22) - 0.06)))
    wmat = K.painted('wingskin', wm, back=None)
    K.wing('wing-far', ((-0.38, 0.20), 0.18, 0.02), ((-0.70, -0.42), 1.34, 0.02), wmat, B, thick=0.13, dent=0.03, seed=2)
    K.wing('wing-near', ((-0.38, 0.20), -0.18, 0.0), ((-0.50, 0.02), -0.62, -0.07), wmat, B, thick=0.13, snap=0.22, dent=0.03, seed=3)
    torn = Place((-1.32, -0.95, 0.05), yaw=37, roll=6, pitch=2)
    K.wing('wing-off', ((-0.27, 0.21), 0.36, 0.0), ((-0.20, 0.05), -0.56, 0.05), wmat, torn, thick=0.13, dent=0.035, seed=4)
    for s in (1, -1):
        K.wing(f'tail{s}', ((-1.66, -1.26), 0.04 * s, 0.10), ((-1.78, -1.56), 0.42 * s, 0.42), wmat, B, thick=0.10, dent=0.02, seed=5)
    # the pods on its back, the dish on its yoke, the mast
    K.box('mount', (-0.88, 0, 0.35), (0.34, 0.26, 0.12), steel, B)
    d = Place(B([-0.90, 0.0, 0.68]), yaw=48, pitch=54)
    bowl = K.skin(0.6, 2.4, seed=12, paint='#d3d0c6', panel=(0.6, 0.2), wear=0.45, rust=0.18, dirt=0.6, grime='#4a443f')
    dish('dish', d, 0.47, 0.14, K.painted('bowl', bowl, 0.006, back=(0.12, 0.12, 0.115)), steel, seed=3, dent=0.07)
    for s in (1, -1):
        K.tube(f'yoke{s}', [B([-0.88, 0.10 * s, 0.40]), d([-0.03, 0.20 * s, -0.05])], 0.022, steel)
    lattice('mast', B([0.62, 0.02, 0.28]), B([0.58, 0.10, 1.40]), 0.05, steel, 10, 0.010)
    top = B([0.585, 0.095, 1.30])
    for i, w in enumerate((0.26, 0.21, 0.16)):
        K.tube(f'yagi{i}', [top + [-w, 0.05, -0.13 * i], top + [w, -0.05, -0.13 * i]], 0.010, steel, 5)
    K.tube('whip', [B([1.05, 0, 0.28]), B([0.96, 0.05, 0.75]), B([0.84, 0.12, 1.05])], 0.008, dark, 5)
    K.tube('boom', [B([1.62, 0, 0.0]), B([1.95, 0, 0.0])], 0.016, steel, 6)
    # the hatch in its near flank, the door down on the ash
    K.box('door-hole', (0.36, -0.335, 0.02), (0.30, 0.06, 0.32), K.stuff('black', '#060606', 1, bump=0, vary=0), B)
    for q in (0.20, 0.52):
        K.box('jamb', (q, -0.355, 0.02), (0.022, 0.05, 0.36), steel, B)
    dm = K.painted('doorskin', K.skin(0.5, 0.5, seed=31, paint='#aeaba2', panel=(0.25, 0.25), wear=0.75, rust=0.25, dirt=0.7, dust=(ash, 0.4)), back=None)
    K.plate('door', 0.29, 0.40, dm, Place((0.28, -0.60, 0.075), yaw=-12, roll=16), bend=0.012, ragged=0.03, seed=3, thick=0.025)
    # the ash: the track it slid in on, what it threw up, and what the wind has laid over it since
    r, t = E.furrow([(-2.75, 0.66), (-1.7, 0.42), (-0.6, 0.25), (0.6, 0.05)], 0.36, 0.13, berm=0.6)
    d0 = E.under(P, high=0.10)
    E.bank(d0, 0.12, 0.20, rough=0.6, reach=1.5)
    E.crumbs(0.8)
    wind = smooth(0.95, 0.0, d0) * smooth(-0.1, -1.3, E.x) * smooth(-0.35, 0.1, E.y) + 0.9 * smooth(0.6, 0.0, d0) * smooth(-0.1, 0.5, E.y) * smooth(1.9, 1.2, E.x)
    soft = 0.30 * wind * (0.75 + 0.45 * E.N(1.2, 2, 20))
    E.h = np.maximum(E.h, soft) + 0.006 * wind * np.sin((E.x * 0.8 + E.y * 0.5 + 0.1 * E.N(2, 3, 21)) * 60)
    E.own = np.maximum(E.own, wind)
    tp = torn(np.array([[0, y, 0] for y in np.linspace(-0.5, 0.35, 12)] + [[0.12, y, 0] for y in np.linspace(-0.4, 0.3, 9)]))
    E.bank(E.under(tp, high=None) - 0.08, 0.05, 0.08)
    E.tint(ash, 0.35 * smooth(0.03, 0.16, E.h) + 0.75 * wind)
    E.shade(smooth(0.0, -0.06, E.h), 0.6)
    E.shade(np.exp(-(np.maximum(E.under(P, high=0.2), 0) / 0.14) ** 2), 0.62)
    # (the ground burnt where it stopped)
    burn = np.clip(np.exp(-((E.x + 0.35) ** 2 / 0.9 + (E.y + 0.55) ** 2 / 0.16)) * (1.1 + 0.8 * E.N(2.4, 4, 25)), 0, 1)
    E.own = np.maximum(E.own, 0.85 * burn)
    E.shade(burn, 0.45)
    E.lay('ash')
    near = lambda x, y: float(np.exp(-((x + 0.2) ** 2 / 2.6 + (y - 0.0) ** 2 / 0.8)))
    K.stones('clods', K.scatter(170, 4.4, 2.8, near, 5, 0.010, 0.05), K.stuff('clod', '#3a322c', 0.95, dust=(ash, 0.35), bump=0.006), E.height, 5)
    R = np.random.default_rng(8)
    for i in range(22):
        a, q = R.uniform(0, TAU), R.uniform(0.7, 1.5)
        x, y = -0.5 + q * 1.15 * math.cos(a), -0.15 + q * 0.72 * math.sin(a)
        K.plate(f'bit{i}', R.uniform(0.05, 0.18), R.uniform(0.04, 0.12), dm if i % 3 else steel, Place((x, y, E.height(x, y) + 0.015), R.uniform(0, 360), R.uniform(-18, 18), R.uniform(-18, 18)), bend=0.03, seed=i, n=9, ragged=0.35)
    return '#413932'


# ------------------------------------------------------------------------------------------------- the Kestrel

def engine(name, place, r, long, skin, dark, steel, seed=0, dent=0.02):
    """A lift engine lying along x, its mouth at the left: the nacelle, the fan inside, the nozzle."""
    K.lathe(name, [0.055, 0.10, long * 0.45, long * 0.66, long * 0.74], [r * 1.0, r * 1.02, r * 1.03, r * 0.99, r * 0.93], skin, place, 44, dent=dent, seed=seed)
    K.lathe(name + 'lip', [0.10, 0.02, 0, 0.02, 0.058], [r * 0.80, r * 0.84, r * 0.92, r * 0.98, r * 1.0], steel, place, 44, dent=dent, seed=seed)
    K.lathe(name + 'noz', [long * 0.70, long * 0.745, long * 0.75, long * 0.88, long], [r * 0.95, r * 0.95, r * 0.80, r * 0.74, r * 0.56], steel, place, 44, dent=dent, seed=seed)
    K.box(name + 'spine', (long * 0.38, 0, r * 1.02), (long * 0.42, r * 0.34, r * 0.16), steel, place)
    K.lathe(name + 'in', [0.12, 0.13, 0.13], [r * 0.86, r * 0.5, 0.0], dark, place, 30)
    K.lathe(name + 'out', [long * 0.98, long * 0.86, long * 0.86], [r * 0.58, r * 0.40, 0.0], dark, place, 30)
    for i in range(11):
        a = TAU * i / 11
        c, s = math.cos(a), math.sin(a)
        q = np.array([[0.085, 0.10, 0.03], [0.115, 0.10, -0.03], [0.115, 0.92, -0.10], [0.085, 0.92, 0.10]])
        V = np.stack([q[:, 0], r * 0.84 * (q[:, 1] * c - q[:, 2] * s), r * 0.84 * (q[:, 1] * s + q[:, 2] * c)], -1)
        K.mesh(f'{name}f{i}', place(V), [[0, 1, 2, 3]], dark, soft=False)


def kestrel():
    """A boxy cargo lander that broke in two in the Blackwater mud: the fore part nose down to the left, the tail askew to the right,
    dark water standing in the track it tore and between them, moss on its back, reeds grown up round it and through it."""
    mud, moss = '#2b291a', '#4a5230'
    sp = span('wreck-kestrel')
    E = K.Earth(*sp[:2], 'swamp', seed=9, colour='#343724', middle=sp[2])
    steel = K.stuff('steel', '#5f5e58', 0.6, 0.6, rust=0.65, dust=(moss, 0.4))
    dark = K.stuff('dark', '#24231f', 0.7, 0.5, rust=0.3)
    A = Place((-0.86, 0.20, 0.20), yaw=9, pitch=-4.5, roll=6)
    C = Place((1.02, 0.12, 0.19), yaw=-13, pitch=5, roll=-9)
    La, Lc, G = 1.72, 1.50, 3.2

    def fore(u):
        x = (u - 0.5) * La
        k = np.clip(1 - (np.clip(0.36 - u, 0, 1) / 0.37) ** 2.1, 0.02, 1)
        h = 0.40 * (0.30 + 0.70 * k ** 0.9)
        return x, 0 * u, h - 0.40, 0.47 * (0.45 + 0.55 * k ** 0.55), h, 5.0 - 2.0 * smooth(0.3, 0.0, u)

    def aft(u):
        x = (u - 0.5) * Lc
        t = smooth(0.52, 1.0, u)
        return x, 0 * u, 0.16 * t, 0.47 * (1 - 0.30 * t), 0.40 * (1 - 0.52 * t), 5.0
    band = '#9a7434'

    def marks(alb, S, T, W):
        alb = mix(alb, lin(band), smooth(0.012, 0, np.abs(S - 1.30) - 0.055) * 0.9)
        return mix(alb, lin('#33322c'), W('KESTREL', (0.98, 0.80), 0.21, gap=0.08) * 0.85)
    look = dict(paint='#bdb69f', grime='#2e2a1b', dirt=0.85, rust=0.55, wear=0.38, panel=(0.34, 0.30), ragged=0.09, metalled=0.4)
    ma = K.skin(La, G, seed=21, marks=marks, holes=[(1.02, 1.24, 0.40, 0.58)], broken=(None, 1.62), dust=(moss, 0.80),
                glass=[(0.17, 0.31, 0.50, 0.66), (0.17, 0.31, 0.69, 0.785), (0.17, 0.31, 0.815, 0.91), (0.17, 0.31, 0.94, 1.10), (0.42, 0.54, 1.20, 1.31)], **look)
    PA = K.hull('fore', ma, fore, A, K.painted('fore', ma), dent=0.035, curl=0.10, seed=21)
    mc = K.skin(Lc, G, seed=25, holes=[(0.55, 0.95, 0.86, 1.10)], broken=(0.13, None), dust=(moss, 0.9), **look,
                marks=lambda a, S, T, W: mix(a, lin(band), np.maximum(smooth(0.012, 0, np.abs(S - 1.06) - 0.055), 0) * 0.9))
    PC = K.hull('aft', mc, aft, C, K.painted('aft', mc), dent=0.04, curl=0.10, seed=25)
    K.ribs('ra', fore, A, np.linspace(0.42, 1.035, 9), steel, inner=0.95, stringers=16, run=(0.5, 1.04), bent=0.02, seed=1)
    K.ribs('rc', aft, C, np.linspace(-0.05, 0.75, 11), steel, inner=0.95, stringers=16, run=(-0.06, 0.8), bent=0.02, seed=2)
    for P, x0, x1 in ((A, -0.2, 0.93), (C, -0.80, 0.4)): # (the hold's floor, and its far end in the dark)
        K.box('floor-in', ((x0 + x1) / 2, 0, -0.24), (x1 - x0, 0.84, 0.03), dark, P)
    K.box('bulk', (0.42, 0, 0), (0.02, 0.84, 0.66), dark, A)
    K.box('bulk', (-0.30, 0, 0), (0.02, 0.84, 0.66), dark, C)
    # four lift engines on stub wings: three still on, the last torn off and sunk in the mud
    ms = K.skin(0.7, 1.15, seed=33, paint='#a8a28e', grime='#2e2a1b', dirt=0.9, rust=0.65, wear=0.55, panel=(0.23, 0.29), dust=(moss, 0.75), metalled=0.4)
    nac = K.painted('nacelle', ms, back=(0.03, 0.03, 0.028))
    stub = K.painted('stub', K.skin(0.6, 1.0, seed=34, paint='#a8a28e', grime='#2e2a1b', dirt=0.9, rust=0.6, wear=0.5, panel=(0.2, 0.25), dust=(moss, 0.6)), back=None)
    for P, x, s, y in ((A, -0.16, 1, 0.72), (A, -0.20, -1, 0.70), (C, 0.10, 1, 0.70)):
        K.wing('stub', ((x - 0.20, x + 0.22), 0.44 * s, 0.10), ((x - 0.15, x + 0.17), y * s, 0.06), stub, P, thick=0.24, nu=16)
        engine(f'e{x}{s}', Place((x - 0.33, y * s, 0.05), yaw=2 * s, inside=P), 0.185, 0.70, nac, dark, steel, seed=int(10 * x) + s)
    K.wing('stub-torn', ((-0.10, 0.30), -0.44, 0.10), ((-0.02, 0.24), -0.60, 0.04), stub, C, thick=0.24, nu=16, snap=0.5)
    off = Place((1.02, -0.93, 0.07), yaw=-34, pitch=8, roll=60)
    engine('e-off', off, 0.185, 0.70, nac, dark, steel, seed=9, dent=0.08)
    # its two fins, one bent over
    for s, lean in ((1, 0.05), (-1, -0.34)):
        K.wing(f'fin{s}', ((0.22, 0.80), 0.30 * s, 0.26), ((0.55, 0.95), 0.30 * s + lean, 0.86), stub, C, thick=0.09, nu=24, dent=0.02, seed=6)
    # on its back: a hatch, an air scoop, handrails
    K.box('scoop', (0.42, 0.18, 0.41), (0.22, 0.16, 0.07), steel, A)
    K.lathe('cap', [0, 0.03, 0.035], [0.085, 0.08, 0.0], steel, Place((0.10, -0.16, 0.395), pitch=90, inside=A), 24)
    for y in (0.30, -0.33):
        K.tube('rail', A([[-0.1, y, 0.43], [0.2, y, 0.435], [0.6, y, 0.43]]), 0.010, steel, 5)
    # the hatch in its near flank, the door lying in the mud
    K.box('door-hole', (0.55, -0.462, -0.03), (0.32, 0.05, 0.46), K.stuff('black', '#050504', 1, bump=0, vary=0), A)
    for x in (0.375, 0.725):
        K.box('jamb', (x, -0.485, -0.03), (0.03, 0.05, 0.50), steel, A)
    K.box('lintel', (0.55, -0.485, 0.215), (0.38, 0.05, 0.03), steel, A)
    dm = K.painted('doorskin', K.skin(0.5, 0.6, seed=35, paint='#aea78f', grime='#2e2a1b', dirt=0.9, rust=0.6, wear=0.6, panel=(0.25, 0.3)), back=None)
    K.plate('door', 0.32, 0.50, dm, Place((-0.20, -0.72, 0.045), yaw=7, roll=11), bend=0.01, ragged=0.03, seed=3, thick=0.03)
    # what fell out: boxes, sheets of skin, wires
    crate = K.painted('crate', K.skin(0.4, 0.4, seed=36, paint='#6e6a4c', grime='#2e2a1b', dirt=0.9, rust=0.5, wear=0.5, panel=(0.2, 0.2)), back=None)
    for x, y, a, r in ((0.06, 0.30, 25, 8), (0.30, -0.62, -20, 14), (0.52, -0.95, 50, -10), (0.16, 0.02, 70, 20)):
        K.box('crate', (0, 0, 0.05), (0.22, 0.15, 0.14), steel if x > 0.4 else K.stuff('crate', '#6d6a50', 0.8, rust=0.45, dust=(moss, 0.35)), Place((x, y, 0.02), a, r, 6))
    R = np.random.default_rng(4)
    for i in range(6):
        p = A([0.86, R.uniform(-0.4, 0.4), R.uniform(-0.1, 0.38)])
        K.tube(f'wire{i}', [p, p + [R.uniform(0.05, 0.16), R.uniform(-0.1, 0.1), R.uniform(-0.05, 0.03)], p + [R.uniform(0.08, 0.25), R.uniform(-0.15, 0.1), -0.25]], 0.007, dark, 4)
    # the mud: the track, what was thrown up, water in it
    E.furrow([(2.6, 0.45), (1.7, 0.20), (0.6, -0.12), (-0.6, -0.16), (-1.5, -0.20)], 0.74, 0.15, berm=0.6)
    d = np.minimum(E.under(PA, high=0.12), E.under(PC, high=0.12))
    E.bank(d, 0.10, 0.17, rough=0.7, reach=1.5)
    op = off(np.stack([np.linspace(0, 0.66, 20), 0 * np.linspace(0, 1, 20), 0 * np.linspace(0, 1, 20)], -1))
    E.bank(E.under(op, high=None) - 0.14, 0.07, 0.09)
    pool = smooth(0.34, 0.10, np.abs(d - 0.24) + 0.14 * E.N(1.7, 3, 30)) * smooth(0.25, -0.1, E.y) * smooth(-1.7, -1.1, E.x)
    pool = np.maximum(pool, smooth(0.36, 0.2, np.hypot(E.x - 0.08, (E.y - 0.1) * 0.6) + 0.1 * E.N(2, 3, 32)))
    E.own = np.maximum(E.own, 1.6 * pool)
    E.h = mix(E.h, -0.13 + 0.02 * E.N(4, 3, 33), pool)
    E.crumbs(0.75)
    E.tint(mud, 0.95 * np.clip(E.own * 1.4, 0, 1))
    E.tint('#3a3f22', 0.9 * smooth(0.0, 0.7, E.N(2.2, 5, 31)) * smooth(-0.02, 0.05, E.h))
    E.shade(smooth(0.03, -0.05, E.h), 0.62)
    E.shade(np.exp(-(np.maximum(d, 0) / 0.12) ** 2), 0.6)
    E.rough = np.clip(0.9 - 0.62 * smooth(0.035, -0.03, E.h), 0.2, 1)
    E.lay('mud', spec=0.45, soft=0.42)
    E.water(-0.045, '#2e301d', 0.07, scum='#454d26')
    near = lambda x, y: float(np.exp(-(x ** 2 / 3.4 + y ** 2 / 0.9)))
    K.stones('clods', K.scatter(120, 4.4, 2.9, near, 5, 0.012, 0.05), K.stuff('clod', mud, 0.8, dust=(moss, 0.4), bump=0.006), E.height, 5, sink=0.5)
    for i in range(18):
        a, q = R.uniform(0, TAU), R.uniform(0.75, 1.35)
        x, y = 0.1 + q * 1.4 * math.cos(a), -0.05 + q * 0.85 * math.sin(a)
        K.plate(f'bit{i}', R.uniform(0.06, 0.20), R.uniform(0.05, 0.14), dm if i % 3 else steel, Place((x, y, E.height(x, y) + 0.015), R.uniform(0, 360), R.uniform(-16, 16), R.uniform(-16, 16)), bend=0.03, seed=i, n=9, ragged=0.35)
    # reeds in clumps: round it, in the break, up through the tail
    roots = []
    for x, y, n, w in ((-1.72, -0.35, 60, 0.20), (-1.30, 0.98, 70, 0.22), (-0.62, -0.62, 55, 0.13), (0.10, 0.62, 80, 0.20), (0.12, -0.28, 46, 0.12), (0.55, -0.72, 70, 0.18), (1.72, -0.42, 60, 0.18),
                       (1.62, 0.85, 80, 0.24), (0.62, 1.02, 60, 0.20), (-0.35, 0.95, 40, 0.15), (0.95, 0.15, 22, 0.08), (1.45, -1.05, 34, 0.14), (-1.05, -0.98, 30, 0.12), (-2.0, 0.35, 30, 0.13)):
        q = R.normal(0, w, (n, 2)) * [1.25, 0.8] + [x, y]
        roots += [tuple(p) for p in q]
    leaf = K.stuff('reed', '#808080', 0.6, attr=True, vary=0.15, bump=0)
    K.blades('reeds', roots, leaf, ['#5e6430', '#6f6f38', '#4a5428', '#85793f', '#3d4a26'], (0.22, 0.52), 0.013, 0.42, 3, E.height)
    return '#343724'


# ------------------------------------------------------------------------------------------------- the Halvard

def halvard():
    """A relay tender, nose-down among the red-gold trees: its nose dug in at the left, its tail and its fin up at the right, the long
    cargo bay on its back open and full of leaves, one door standing, the other thrown off; leaves banked all round it."""
    soil, leaves = '#3a2616', ['#7e3d22', '#94602f', '#6a3220', '#8a7038', '#553222', '#754a2b', '#5f2a1e', '#4c3020']
    sp = span('wreck-halvard')
    E = K.Earth(*sp[:2], 'autumn', seed=14, colour='#4e311a', middle=sp[2])
    steel = K.stuff('steel', '#66676a', 0.55, 0.7, rust=0.35, dust=('#5a4a34', 0.35))
    dark = K.stuff('dark', '#1c1b1a', 0.8, 0.3, rust=0.25)
    B = Place((0.05, 0.16, 0.27), yaw=10, pitch=9.5, roll=-5)
    L, G = 3.05, 2.45

    def form(u):
        x = (u - 0.5) * L
        k = np.clip(1 - (np.clip(0.30 - u, 0, 1) / 0.302) ** 2.0, 0.0, 1) ** 0.62
        t = smooth(0.80, 1.0, u)
        return x, 0 * u, -0.10 * (1 - k), 0.03 + 0.39 * k * (1 + 0.08 * t), 0.03 + 0.33 * k * (1 - 0.10 * t), 2.6

    def marks(alb, S, T, W):
        alb = mix(alb, lin('#3e4a52'), smooth(0.012, 0, np.abs(S - 0.86) - 0.045) * 0.85)
        alb = mix(alb, lin('#3e4a52'), smooth(0.012, 0, np.abs(S - 2.62) - 0.07) * 0.85)
        return mix(alb, lin('#2a3238'), W('HALVARD', (2.02, 1.03), 0.17, gap=0.10) * 0.85)
    look = dict(paint='#b3b9b8', grime='#33261a', dirt=0.85, rust=0.32, wear=0.42, metalled=0.4)
    bay = (0.98, 2.36, 0.30, 0.93)
    m = K.skin(L, G, seed=41, marks=marks, panel=(0.32, 0.28), cut=[bay], holes=[(1.55, 1.78, 1.05, 1.28), (0.30, 0.55, 0.88, 1.10), (2.62, 2.95, 0.55, 0.80)], ragged=0.08, dust=('#4f4a34', 0.45),
               glass=[(0.40, 0.56, 0.38, 0.48), (0.38, 0.55, 0.50, 0.605), (0.38, 0.55, 0.625, 0.73), (0.40, 0.56, 0.75, 0.85)], **look)
    P = K.hull('body', m, form, B, K.painted('skin', m), dent=0.03, curl=0.08, seed=41)
    X = lambda q: q - L / 2 # (tiles along the skin to x)
    # the bay: its frames, its walls, the heap of leaves in it
    K.ribs('ribs', form, B, np.linspace(bay[0] / L, bay[1] / L, 8), steel, inner=0.97, part=(0.36, 1.14), bent=0.01, seed=1)
    x0, x1 = X(bay[0]), X(bay[1])
    K.box('bay-end', (x0, 0, 0.0), (0.03, 0.72, 0.56), steel, B)
    K.box('bay-end', (x1, 0, 0.0), (0.03, 0.72, 0.56), steel, B)
    for s in (1, -1):
        K.tube('sill', B([[x0, 0.325 * s, 0.262], [x1, 0.325 * s, 0.262]]), 0.017, steel, 6)
    R = np.random.default_rng(12)
    gx, gy = np.meshgrid(np.linspace(x0, x1, 90), np.linspace(-0.36, 0.36, 44))
    heap = lambda x, y: 0.11 + 0.10 * noise(x * 2.0, y * 2.4, 3.0, seed=3, octaves=3) + 0.10 * smooth(0.0, 0.34, y) - 0.14 * smooth(0.0, 0.7, x - 0.05)
    K.mesh('heap', B(np.stack([gx, gy, heap(gx, gy)], -1).reshape(-1, 3)), K.quads(44, 90), K.stuff('mould', '#6b361c', 0.95, bump=0.02, vary=0.6))
    leaf = K.stuff('leaf', '#808080', 0.75, attr=True, vary=0.2, bump=0)
    q = np.stack([R.uniform(x0, x1, 2100), R.uniform(-0.34, 0.34, 2100)], -1)
    K.litter('in-bay', B(np.stack([q[:, 0], q[:, 1], heap(q[:, 0], q[:, 1])], -1)), leaf, ['#c0522a', '#d08a3a', '#a03c22', '#c7a048', '#8a4526', '#b06a34', '#93321e'], (0.015, 0.031), 5)
    # what it carried stands out of the leaves: a crate, and a relay's little dish lying on its side
    K.box('load', (0.30, 0.12, 0.13), (0.30, 0.24, 0.24), K.stuff('case', '#6a6e63', 0.7, 0.2, rust=0.3, dust=('#5a4a34', 0.4)), Place((0.05, 0.02, 0.02), 14, 6, 10, inside=B))
    bowl = K.painted('bowl', K.skin(0.5, 1.6, seed=52, paint='#c9c9c0', panel=(0.5, 0.2), wear=0.4, rust=0.3, dirt=0.7, grime='#33261a'), 0.006, back=(0.12, 0.12, 0.11))
    dish('relay', Place((-0.32, -0.02, 0.20), yaw=30, pitch=58, inside=B), 0.235, 0.075, bowl, steel, seed=7, dent=0.08)
    # its doors: the far one standing open, the near one thrown clear
    dm = K.painted('doorskin', K.skin(1.38, 0.5, seed=43, panel=(0.34, 0.42), seams=0.35, line=0.005, dust=('#4f4a34', 0.55), **look), back=None)

    def door(name, place, seed, long=1.36, bent=0.02):
        n, m_ = 50, 20
        a, b = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m_), indexing='ij')
        t = b * 0.42
        y, z = 0.42 * np.sin(t / 0.42), 0.42 * (1 - np.cos(t / 0.42))
        w = bent * (noise(a * 3, b * 1.5, seed=seed, octaves=3) + (3 * (a - 0.55) ** 2 if bent > 0.03 else 0))
        e_ = 1 + (0.10 * noise(b * 5, seed, octaves=3) if bent > 0.03 else 0)
        V = np.stack([(a * e_ - 0.5) * long, y, z + w], -1).reshape(-1, 3)
        U = np.stack([a, b], -1).reshape(-1, 2)
        F = K.quads(n, m_)
        rim = np.concatenate([np.arange(n) * m_, (n - 1) * m_ + np.arange(m_), np.arange(n)[::-1] * m_ + m_ - 1, np.arange(m_)[::-1]])
        e = np.stack([rim[:-1], rim[1:], rim[1:] + n * m_, rim[:-1] + n * m_], -1)
        K.mesh(name, place(np.concatenate([V, V + [0, 0, -0.022]])), np.concatenate([F, F[:, ::-1] + n * m_, e[e[:, 0] != e[:, 1]]]), dm, uv=np.concatenate([U, U]))
        for i in range(5):
            x = (-0.455 + 0.2275 * i) * long
            c = np.linspace(0.02, 0.98, 8) * 0.42
            K.tube(f'{name}r{i}', place(np.stack([np.full(8, x), 0.42 * np.sin(c / 0.42), 0.42 * (1 - np.cos(c / 0.42)) + 0.012 + bent * 3 * ((-0.045 + 0.2275 * i - 0.05) ** 2 if bent > 0.03 else 0)], -1)), 0.010, steel, 5)
    door('door-far', Place(((x0 + x1) / 2, 0.335, 0.265), roll=62, inside=B), 3)
    door('door-off', Place((1.05, -0.98, 0.05), yaw=-31, pitch=-3, roll=9), 4, 0.98, 0.07)
    # its wings, the near one's tip in the ground; the fin; the three bells
    wm = K.painted('wingskin', K.skin(1.2, 1.7, seed=44, panel=(0.24, 0.24), dust=('#4f4a34', 0.6), seams=0.4, line=0.006, **look), back=None)
    K.wing('wing-far', ((-0.05, 1.42), 0.30, -0.10), ((0.98, 1.40), 1.10, -0.06), wm, B, thick=0.075, dent=0.02, seed=5, snap=0.05)
    K.wing('wing-near', ((0.10, 1.42), -0.30, -0.10), ((1.00, 1.40), -0.86, -0.20), wm, B, thick=0.075, dent=0.02, seed=6, snap=0.08)
    fin = Place((0, 0, 0.22), roll=90, inside=B)
    K.wing('fin', ((0.72, 1.42), 0.0, 0.0), ((1.32, 1.66), 0.74, 0.0), wm, fin, thick=0.09, dent=0.015, seed=7)
    for y, z in ((0.17, -0.06), (-0.17, -0.06), (0, 0.17)):
        K.lathe('bell', [1.46, 1.50, 1.60, 1.72], [0.06, 0.07, 0.115, 0.145], K.stuff('bell', '#46403a', 0.6, 0.6, rust=0.5), Place((0, y, z), inside=B), 28)
    # the hatch in its near flank, its door down
    K.box('door-hole', (-0.02, -0.395, -0.05), (0.30, 0.05, 0.36), K.stuff('black', '#050504', 1, bump=0, vary=0), B)
    for x in (-0.18, 0.14):
        K.box('jamb', (x, -0.415, -0.05), (0.024, 0.05, 0.40), steel, B)
    K.box('lintel', (-0.02, -0.415, 0.145), (0.34, 0.05, 0.024), steel, B)
    K.plate('hatch', 0.29, 0.42, dm, Place((-0.12, -0.66, 0.05), yaw=12, roll=13), bend=0.012, ragged=0.03, seed=3, thick=0.025)
    lattice('mast', np.array([0.62, -0.62, 0.05]), np.array([1.75, -0.38, 0.12]), 0.04, steel, 9, 0.009)
    # the ground: the ditch its nose dug, the earth heaped before it, leaves blown against everything
    E.furrow([(1.3, 0.30), (0.4, 0.12), (-0.6, -0.08), (-1.35, -0.20)], 0.50, 0.14, berm=0.6)
    d = E.under(P, high=0.16)
    E.bank(d, 0.09, 0.16, rough=0.6, reach=1.5)
    nose = np.exp(-(((E.x + 1.72) / 0.30) ** 2 + ((E.y + 0.13) / 0.42) ** 2)) * (1 + 0.6 * E.N(2.6, 4, 40))
    E.h = np.maximum(E.h, 0.30 * nose)
    E.own = np.maximum(E.own, 1.4 * nose)
    E.crumbs(0.8)
    E.tint(soil, 0.85 * np.clip(E.own, 0, 1))
    drift = np.clip(smooth(0.60, 0.0, d + 0.22 * E.N(1.6, 3, 41)) + 0.7 * smooth(0.1, 0.9, E.N(1.3, 4, 42)) * smooth(1.6, 0.4, d) - 0.9 * nose, 0, 1)
    E.own = np.maximum(E.own, 0.9 * drift)
    E.h += 0.05 * drift
    E.tint('#4f3220', 0.6 * drift)
    E.shade(np.exp(-(np.maximum(d, 0) / 0.12) ** 2), 0.55)
    E.shade(smooth(0.0, -0.07, E.h), 0.65)
    E.lay('soil')
    # leaves: over the drifts, on its back and its wings, in the lee of what lies about
    P2 = R.uniform([-2.35, -1.5], [2.35, 1.45], (26000, 2))
    j = np.clip(((P2[:, 1] - E.y[0, 0]) / (E.y[1, 0] - E.y[0, 0])).astype(int), 0, E.m - 1)
    i = np.clip(((P2[:, 0] - E.x[0, 0]) / E.step).astype(int), 0, E.n - 1)
    keep = R.uniform(0, 1, len(P2)) < 0.50 * drift[j, i] * np.clip(0.55 + 0.9 * E.N(3.0, 3, 47)[j, i], 0.05, 1) * smooth(0.25, 0.6, E.a[j, i]) * (d[j, i] > 0) + 0.010 * smooth(2.2, 1.2, np.hypot(P2[:, 0] / 1.1, P2[:, 1] / 0.8))
    K.litter('drifts', [tuple(q) for q in P2[keep]], leaf, leaves, (0.012, 0.028), 6, E.height)
    on = []
    for k in range(420):
        u, v = R.uniform(0.10, 0.97), 0.25 + R.normal(0, 0.075)
        s_, t_ = u * L, (1 - v) % 1 * G
        if bay[0] < s_ < bay[1] and bay[2] < v * G < bay[3]:
            continue
        a, b = int(u * (P.shape[0] - 1)), int(v * (P.shape[1] - 1))
        if noise(np.array(u * 7.0), np.array(v * 9.0), seed=8) > 0.05:
            on.append(P[a, b])
    for k in range(130):
        c = R.uniform(0.3, 1) ** 0.6
        w = R.uniform(0.0, 0.75) ** 1.6
        on.append(B([-0.05 + 1.03 * w + (1.45 - 1.0 * w) * c * 0.9, 0.36 + 0.72 * w, -0.03]))
    K.litter('on-it', on, leaf, leaves, (0.013, 0.026), 7, up=0.012, tilt=15)
    near = lambda x, y: float(np.exp(-((x + 0.9) ** 2 / 1.6 + (y + 0.1) ** 2 / 0.8)))
    K.stones('clods', K.scatter(110, 4.2, 2.7, near, 5, 0.012, 0.05), K.stuff('clod', '#3b2718', 0.95, bump=0.006), E.height, 5)
    for i in range(16):
        a, q = R.uniform(0, TAU), R.uniform(0.8, 1.35)
        x, y = 0.2 + q * 1.35 * math.cos(a), -0.1 + q * 0.8 * math.sin(a)
        K.plate(f'bit{i}', R.uniform(0.06, 0.18), R.uniform(0.05, 0.13), dm if i % 3 else steel, Place((x, y, E.height(x, y) + 0.015), R.uniform(0, 360), R.uniform(-16, 16), R.uniform(-16, 16)), bend=0.03, seed=i, n=9, ragged=0.35)
    return '#4e311a'


# ------------------------------------------------------------------------------------------------- the Pathfinder's hull

def hull():
    """The joint lander that came five years before anyone: whole, shut down, and half under the sand. Its engines are at the left, all but
    buried; its nose at the right; sand has blown up its flanks and over its back. The stripe along it has faded to grey."""
    sand = '#93653f'
    sp = span('hull')
    E = K.Earth(*sp[:2], 'desert', n=1000, seed=24, colour='#8a5b3a', middle=sp[2])
    steel = K.stuff('steel', '#7b776f', 0.6, 0.6, rust=0.25, dust=(sand, 0.45))
    dark = K.stuff('dark', '#26231f', 0.8, 0.3, rust=0.2, dust=(sand, 0.4))
    B = Place((-0.04, 0.10, 0.20), yaw=-3.5, pitch=2.2, roll=3)
    L, G = 5.0, 4.4

    def form(u):
        x = (u - 0.5) * L
        k = np.clip(1 - (np.clip(u - 0.74, 0, 1) / 0.262) ** 2.3, 0, 1) ** 0.62
        r = 0.02 + 0.70 * k * (1 - 0.07 * smooth(0.10, 0.0, u))
        return x, 0 * u, -0.10 * (1 - k), r, r * 0.97, 2.25

    def marks(alb, S, T, W):
        old = np.clip(0.72 + 0.42 * noise(S * 1.7, T * 2.2, 5.0, seed=77, octaves=5), 0.25, 0.92)
        near = np.maximum(smooth(0.012, 0, np.abs(T - 1.68) - 0.12), smooth(0.012, 0, np.abs(T - 1.90) - 0.022))
        alb = mix(alb, lin('#5f6668'), near * smooth(0.25, 0.32, S) * smooth(4.55, 4.45, S) * old)
        far = np.maximum(smooth(0.012, 0, np.abs(T - 0.48) - 0.10), smooth(0.012, 0, np.abs(T - 0.30) - 0.022))
        alb = mix(alb, lin('#5f6668'), far * smooth(0.25, 0.32, S) * smooth(4.55, 4.45, S) * old)
        alb = mix(alb, lin('#3d4142'), W('PATHFINDER', (2.62, 1.36), 0.25, gap=0.16) * np.clip(old + 0.12, 0, 0.9))
        for q in (0.62, 3.62): # (worn walkways round its back)
            alb = mix(alb, lin('#9a958a'), smooth(0.01, 0, np.abs(S - q) - 0.05) * 0.5)
        return alb
    m = K.skin(L, G, ppt=200, seed=61, paint='#cdc4b1', panel=(0.42, 0.37), grime='#8a6240', dirt=0.55, rust=0.10, wear=0.30, metalled=0.35, seams=0.6, line=0.008, marks=marks, dust=(sand, 0.42),
               glass=[(4.30, 4.44, 0.62, 0.84), (4.32, 4.46, 0.87, 1.09), (4.32, 4.46, 1.12, 1.34), (4.30, 4.44, 1.37, 1.59)], cut=[(1.18, 1.52, 0.70, 0.98)])
    P = K.hull('body', m, form, B, K.painted('skin', m, 0.016), nu=260, nv=220, dent=0.012, seed=61)
    # its back: the long doors of the hold (shut), a spine of ducts, a docking ring, a hatch with its cover gone, handrails, an aerial bent over
    K.box('under-cut', (-1.15, 0.12, 0.52), (0.42, 0.40, 0.05), dark, B)
    for y in (-0.05, 0.02, 0.30):
        K.tube('duct-in', B([[-1.36, y, 0.58], [-1.10, y + 0.03, 0.60], [-0.94, y, 0.57]]), 0.022, steel, 6)
    K.lathe('ring', [0, 0.05, 0.055, 0.12, 0.12, 0.05], [0.26, 0.25, 0.225, 0.215, 0.175, 0.17], steel, Place((1.32, 0.02, 0.665), pitch=90, inside=B), 40)
    K.lathe('ring-in', [0.05, 0.055], [0.175, 0.0], dark, Place((1.32, 0.02, 0.665), pitch=90, inside=B), 30)
    for y in (0.33, -0.33):
        for x0, x1 in ((-0.55, 0.12), (0.18, 0.86)):
            K.tube('rail', B([[x0, y, 0.655], [x0 + 0.02, y, 0.70], [x1 - 0.02, y, 0.70], [x1, y, 0.655]]), 0.011, steel, 5)
    K.box('spine', (0.15, 0.0, 0.69), (1.35, 0.085, 0.05), K.stuff('spine', '#a69d8b', 0.7, 0.2, rust=0.12, dust=(sand, 0.5)), B)
    for x in (-0.72, -1.72):
        K.box('vent', (x, -0.10, 0.665), (0.20, 0.30, 0.05), steel, B)
    K.tube('aerial', [B([-1.95, 0.05, 0.62]), B([-1.98, 0.07, 0.95]), B([-1.80, 0.02, 1.16])], 0.013, steel, 5)
    lattice('mast', B([0.95, 0.20, 0.62]), B([0.62, 0.52, 1.05]), 0.045, steel, 6, 0.010)
    bowl = K.painted('bowl', K.skin(0.5, 1.6, seed=63, paint='#c3bba8', panel=(0.5, 0.2), wear=0.4, rust=0.2, dirt=0.5, grime='#7a5638', dust=(sand, 0.5)), 0.006, back=(0.14, 0.13, 0.12))
    dish('ear', Place(B([0.58, 0.56, 1.10]), yaw=60, pitch=30), 0.21, 0.06, bowl, steel, seed=9, dent=0.06)
    # the long fairings its legs fold into, the tail skirt, the bells
    side = K.painted('fairing', K.skin(2.0, 1.0, seed=64, paint='#bfb5a1', panel=(0.3, 0.3), grime='#7a5638', dirt=0.6, rust=0.15, wear=0.45, metalled=0.4, dust=(sand, 0.6)), back=None)
    for x0, long in ((-1.75, 0.95), (1.05, 0.85)):
        K.lathe('leg-pod', [0, 0.02, 0.14, long - 0.16, long - 0.02, long], [0.0, 0.05, 0.135, 0.135, 0.05, 0.0], side, Place((x0, -0.66, 0.06), inside=B), 28, dent=0.02)
        K.tube('leg', [B([x0 + long * 0.5, -0.74, 0.02]), B([x0 + long * 0.62, -1.02, -0.08])], 0.035, steel, 8)
        K.lathe('foot', [0, 0.03, 0.05], [0.17, 0.15, 0.03], steel, Place(B([x0 + long * 0.62, -1.06, -0.10]), pitch=80, roll=10), 26)
    K.lathe('skirt', [-2.72, -2.70, -2.46, -2.40], [0.70, 0.745, 0.73, 0.68], side, Place((0, 0, 0), inside=B), 60, dent=0.012)
    K.lathe('skirt-in', [-2.71, -2.60, -2.60], [0.70, 0.66, 0.0], dark, Place((0, 0, 0), inside=B), 50)
    bell = K.stuff('bell', '#4b443c', 0.55, 0.65, rust=0.4, dust=(sand, 0.35))
    for y, z in ((0.33, 0.28), (-0.33, 0.28), (0.33, -0.32), (-0.33, -0.32)):
        K.lathe('bell', [-2.55, -2.66, -2.82, -3.00], [0.07, 0.10, 0.19, 0.245], bell, Place((0, y, z), inside=B), 32)
        K.lathe('throat', [-2.70, -2.69], [0.115, 0.0], dark, Place((0, y, z), inside=B), 20)
    # the hatch of its seed vault, standing open, and the ramp down to the sand
    x = 0.12
    black = K.stuff('black', '#060504', 1, bump=0, vary=0)
    K.box('hatch-hole', (x, -0.62, 0.10), (0.56, 0.30, 0.56), black, B)
    for q in (x - 0.31, x + 0.31):
        K.box('jamb', (q, -0.67, 0.10), (0.06, 0.26, 0.66), side, B)
    K.box('lintel', (x, -0.67, 0.405), (0.68, 0.26, 0.05), side, B)
    ramp = K.painted('rampskin', K.skin(0.6, 0.8, seed=66, paint='#8f8778', panel=(0.6, 0.10), grime='#6b4a30', dirt=0.6, rust=0.3, wear=0.8, dust=(sand, 0.55)), back=None)
    foot = B([x, -0.78, -0.13])
    K.plate('ramp', 0.52, 0.74, ramp, Place(foot + [0.02, -0.34, -0.02], yaw=-3.5, roll=11), bend=0.004, ragged=0.01, seed=3, thick=0.04)
    # the sand: banked along it, up over its tail and its far side, a tongue across its back, scoured out in front of the nose
    d = E.under(P, high=None)
    low = E.under(P, high=0.10)
    way = np.exp(-((E.x - 0.14) / 0.42) ** 2) * smooth(-0.3, -0.7, E.y) # (kept clear before the hatch)
    lee = 0.55 + 0.45 * E.N(0.7, 3, 60)
    high = (0.26 + 0.34 * smooth(0.4, -2.6, E.x) + 0.10 * smooth(1.4, 2.4, E.x)) * np.clip(lee + 0.45, 0.35, 1.5) * (1 - 0.92 * way)
    wide = 0.42 + 0.25 * smooth(0.5, -2.5, E.x)
    E.h = high * np.exp(-(np.maximum(low, 0) / wide) ** 1.5)
    E.h -= 0.05 * np.exp(-((low - 0.10) / 0.09) ** 2) * smooth(1.2, 2.2, E.x)
    tail = np.exp(-(((E.x + 2.35) / 0.62) ** 2 + ((E.y - 0.32) / 0.75) ** 2)) * (1 + 0.25 * E.N(1.4, 3, 61))
    E.h = np.maximum(E.h, 0.86 * tail)
    over = np.exp(-(((E.x + 1.55 + 0.35 * (E.y - 0.2)) / 0.34) ** 2)) * smooth(-0.30, 0.45, E.y) * smooth(1.05, 0.55, E.y) * (1 + 0.3 * E.N(2.2, 3, 62))
    E.h = np.maximum(E.h, 0.90 * over * smooth(0.0, 0.5, over))
    E.own = np.clip(np.maximum(1.5 * np.exp(-(np.maximum(low, 0) / (0.70 + 0.16 * E.N(0.8, 3, 63))) ** 1.6), 1.6 * tail), 0, 1)
    turn = E.x * 0.45 + E.y * 1.0 + 0.10 * E.N(0.9, 3, 64)
    E.h += (0.010 * np.sin(turn * 52 + 2.2 * E.N(1.6, 3, 65)) * smooth(0.0, 0.25, E.own) + 0.030 * E.N(1.7, 4, 66) * E.own) * (1 - 0.5 * way)
    E.tint(sand, 0.65 * smooth(0.02, 0.30, E.h))
    E.shade(np.exp(-(np.maximum(low, 0) / 0.07) ** 2) * (E.y < 0), 0.72)
    E.lay('sand', relief=0.008, spec=0.15, soft=0.48, chance=0.25, border=0.07)
    # what lies about: stones, a few plates the wind took off it, dry grass where the garden's seed got out
    near = lambda x, y: float(np.exp(-((abs(x) - 1.2) ** 2 / 2.6 + (y + 0.3) ** 2 / 1.3)))
    K.stones('stones', K.scatter(110, 7.0, 3.8, near, 5, 0.014, 0.06), K.stuff('stone', '#6d4a31', 0.95, dust=(sand, 0.4), bump=0.006), E.height, 5)
    R = np.random.default_rng(21)
    for i in range(4):
        a = R.uniform(0, TAU)
        px, py = 0.2 + 2.6 * math.cos(a) * R.uniform(0.8, 1.15), -0.35 + 1.3 * math.sin(a) * R.uniform(0.9, 1.1)
        K.plate(f'bit{i}', R.uniform(0.14, 0.26), R.uniform(0.10, 0.18), ramp, Place((px, py, E.height(px, py) - 0.004), R.uniform(0, 360), R.uniform(-9, 9), R.uniform(-9, 9)), bend=0.03, seed=i, n=10, ragged=0.2)
    roots = []
    for gx, gy, n, w in ((-0.42, -1.02, 60, 0.11), (0.72, -1.06, 70, 0.13), (0.98, -1.28, 34, 0.08), (-0.75, -1.22, 26, 0.08), (2.05, -0.92, 40, 0.12), (1.55, -1.10, 22, 0.07), (0.50, -1.50, 16, 0.06), (2.62, 0.35, 26, 0.10), (-0.20, -1.45, 14, 0.06)):
        roots += [tuple(q) for q in R.normal(0, w, (n, 2)) * [1.2, 0.7] + [gx, gy]]
    K.blades('grass', roots, K.stuff('grass', '#808080', 0.7, attr=True, vary=0.15, bump=0), ['#8d8049', '#7a7442', '#a08d55', '#6a6a3a'], (0.10, 0.26), 0.010, 0.6, 3, E.height)
    return '#7e5234'


# ------------------------------------------------------------------------------------------------- the dam

# How each of its six ways is turned (degrees: where its valley lies), and how much of its height is hidden below the ground in front of it.
DAMS = {'s': (0, 0.0), 'n': (180, 0.80), 'e': (90, 0.42), 'w': (-90, 0.42), 'ne': (120, 0.30), 'nw': (-120, 0.30)}
# How far each reaches from its middle: past its tiles and into the crag at both ends (and longer the more it runs away from us, where a tile looks shorter).
REACH = {'s': 3.34, 'n': 3.34, 'e': 3.74, 'w': 3.74, 'ne': 3.30, 'nw': 3.30}


def dam(way, burst):
    """The Pathfinder's dam, Reservoir 4 (js/dam.js): six tiles of old poured concrete, a road on its crest, a spillway with three gates in its
    middle, a gatehouse, an intake tower on the lake's side. Its valley side slopes; seen from the lake only its crest stands out of the water.
    Both ends run ragged into the rock, under stone that has come down on them. The basin its water falls into is a picture of its own (`pool`).
    burst: two tiles of its middle gone, the ends broken ragged with their steel hanging out, blocks of it lying in the gap and down the valley."""
    yaw, sink = DAMS[way]
    H = 1.12
    B = Place((0, 0, -sink), yaw=yaw)
    X1 = REACH[way]
    y0, y1, ye, yt = 0.555, 0.565 - 0.44, 0.10, -0.52 # (the lake's edge, the crest's valley edge, where the slope starts, its toe)
    steel, rail = K.stuff('steel', '#5c5f5c', 0.6, 0.6, rust=0.45), K.stuff('rail', '#777870', 0.55, 0.6, rust=0.3)
    black = K.stuff('black', '#0a0a09', 1, bump=0, vary=0)
    raw = K.stuff('raw', '#a39c8c', 0.95, vary=0.45, grain=30, bump=0.02)
    rock, chunk = K.rubble('rock'), K.rubble('chunk', '#a29b8b', 12)
    cast = lambda name, c='#8d887a': K.stuff(name, c, 0.95, vary=0.42, grain=9, bump=0.010, dust=('#4c5038', 0.22)) # (small things poured of it)
    R = np.random.default_rng(5)

    def bite(k, y, z, seed):
        """How far a broken end stands out or in at (y, z): it goes in steps, block by block, as poured concrete does, with crumbled edges."""
        y, z = np.asarray(y, float), np.asarray(z, float)
        w = 0.07 * noise(y * 4, z * 4, seed=seed + 60 + k, octaves=2)
        i, j = np.floor((y + w) / 0.21).astype(int), np.floor((z + w) / 0.17).astype(int)
        return 0.13 * np.random.default_rng(seed + 7 * k).uniform(-1, 1, (32, 32))[i % 32, j % 32] + 0.05 * noise(y * 3, z * 3, seed=seed + 70 + k, octaves=3) + 0.018 * noise(y * 14, z * 14, seed=seed + 80 + k, octaves=2)

    def sweep(name, prof, x0, x1, maps, seed=0, torn=(0, 0), shift=0.0):
        """A piece of it from x0 to x1: the profile (y, z) carried along; torn: its left or right end broken."""
        P = np.asarray(prof, float)
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))])
        q = np.linspace(0, s[-1], 90)
        y, z = np.interp(q, s, P[:, 0]), np.interp(q, s, P[:, 1])
        n = max(30, int((x1 - x0) * 60))
        u = np.linspace(0, 1, n)[:, None]
        a, b = x0 + (bite(1, y, z, seed) if torn[0] else 0 * y), x1 + (bite(2, y, z, seed) if torn[1] else 0 * y)
        X = a + (b - a) * u
        V = np.stack([X, np.broadcast_to(y, X.shape), np.broadcast_to(z, X.shape) + 0.006 * noise(X * 2, y * 3 + z, seed=seed, octaves=3)], -1)
        U = np.stack([(X - x0 + shift) / maps['L'], np.broadcast_to(1 - q / maps['G'], X.shape)], -1)
        K.mesh(name, B(V.reshape(-1, 3)), K.quads(n, 90)[:, ::-1], K.painted(name, maps, 0.02, back=None), uv=U.reshape(-1, 2))
        # the broken end itself: a rough face from the crest down
        for k, on in enumerate(torn):
            if not on or not burst or abs(x0 if k == 0 else x1) > 2: # (its far ends are in the rock)
                continue
            g, m = 60, 60
            yy = np.linspace(y0 - 0.005, yt + 0.02, g)
            top = np.interp(-yy, -y[np.argsort(-y)], np.maximum.accumulate(z[np.argsort(-y)][::-1])[::-1])
            t = np.linspace(0, 1, m)
            Y, Z = np.broadcast_to(yy[:, None], (g, m)), top[:, None] * (1 - t[None])
            e = (x0 if k == 0 else x1) + bite(k + 1, Y, Z, seed) + (1 if k else -1) * (0.20 * t[None] ** 1.5 + 0.05 * noise(Y * 7, Z * 7, seed=seed + 5, octaves=4))
            F = K.quads(g, m)
            K.mesh(name + 'end', B(np.stack([e, Y, Z], -1).reshape(-1, 3)), F if k else F[:, ::-1], raw)
            for i in range(16): # (its steel)
                yy_ = R.uniform(yt + 0.1, y0 - 0.05)
                zz = R.uniform(0.15, 1.0) * float(np.interp(-yy_, -y[np.argsort(-y)], z[np.argsort(-y)]))
                d = 1 if k else -1
                x = (x1 if k else x0) - d * 0.04
                K.tube('bar', B([[x, yy_, zz], [x + d * 0.14, yy_ + R.uniform(-0.02, 0.02), zz], [x + d * R.uniform(0.22, 0.38), yy_ + R.uniform(-0.09, 0.09), zz - R.uniform(-0.05, 0.16)]]), 0.007, steel, 5)
            q = [] # (blocks of it still hanging on or fallen against it)
            for i in range(26):
                yy_ = R.uniform(yt, y0)
                h = float(np.interp(-yy_, -y[np.argsort(-y)], z[np.argsort(-y)]))
                zz, r = R.uniform(0, 1) ** 1.5 * h * 0.96, R.uniform(0.035, 0.10)
                q.append((*B([(x1 if k else x0) + (1 if k else -1) * (0.02 + 0.30 * (1 - zz / H) * R.uniform(0, 1)), yy_, zz]), r))
            K.quarry(name + 'hang', q, chunk, 31 + k)
    wing = [(y0, 0), (y0, H), (y1, H), (ye, H - 0.13), (yt, 0)]
    G = 3.2
    top = H / G # (where on the picture its crest begins)

    def signs(alb, S, T, W):
        alb = mix(alb, lin('#e6dfc8'), W('RESERVOIR 4', (X1 - 2.0, H + 0.44 + 0.36), 0.20, gap=0.10) * np.clip(0.62 + 0.45 * noise(S * 3, T * 3, seed=9, octaves=4), 0.22, 0.85))
        on = smooth(0.01, 0, np.abs(T - (H + 0.24)) - 0.14)
        alb = mix(alb, lin('#5f5b51'), 0.45 * on * np.clip(0.8 + 0.3 * noise(S * 2, T * 9, seed=10, octaves=4), 0, 1)) # (the road worn into the crest)
        return mix(alb, lin('#b9a24a'), 0.40 * smooth(0.006, 0, np.abs(T - (H + 0.24)) - 0.008) * ((S / 0.24) % 1 < 0.55) * smooth(-0.1, 0.5, noise(S * 4, T, seed=11, octaves=3)))
    cut = 1.02 if burst else 0.76
    L = K.concrete(X1 + 0.12, G, seed=71, base='#a8a293', stain=0.62, moss=0.32, foot=0.5, marks=signs, wear=0.5)
    Rr = K.concrete(X1 + 0.12, G, seed=75, base='#a8a293', stain=0.66, moss=0.36, foot=0.5, marks=lambda a, S, T, W: signs(a, S, T, lambda *q, **k: 0), wear=0.5)
    sweep('left', wing, -X1, -cut, L, 1, torn=(1, burst))
    sweep('right', wing, cut, X1, Rr, 2, torn=(burst, 1))
    par = K.painted('parapet', K.concrete(3.0, 0.4, seed=78, stain=0.7, moss=0.25, lift=0.4, bay=0.4, foot=0.02), 0.01, back=None)

    def wall(name, x0, x1, y, high=0.12, wide=0.055):
        n = max(2, int((x1 - x0) * 40))
        x = np.linspace(x0, x1, n)
        w = 0.004 * noise(x * 5, y * 9, seed=3, octaves=3)
        k = high * (1 - 0.5 * smooth(0.75, 1.1, noise(x * 3.3, y * 5 + 2, seed=4, octaves=3))) # (bitten here and there)
        pr = [(-wide / 2, 0 * x), (-wide / 2, k), (wide / 2, k), (wide / 2, 0 * x)]
        V = np.stack([np.stack([x, y + a + w, H - 0.005 + b], -1) for a, b in pr], 1)
        K.mesh(name, B(V.reshape(-1, 3)), K.quads(n, 4), par, uv=np.stack([np.repeat(x[:, None] / 3 % 1, 4, 1), np.broadcast_to([0, 0.35, 0.65, 1], (n, 4))], -1).reshape(-1, 2), soft=False)
        for q in (x0, x1):
            K.box('cap', (q, y, H + 0.055), (0.05, wide, 0.115), post, B)
    e, post = 0.10 if burst else 0.0, cast('post')
    for a, b in ((-X1 + 0.12, -cut - e), (cut + e, X1 - 0.12)):
        wall('par-lake', a, b, y0 - 0.03)
        wall('par-valley', a, b, y1 + 0.03)
    # the gatehouse on its crest, the lamps, the intake tower standing in the lake
    hut = cast('hut', '#928d80')
    K.box('hut', (1.62, 0.335, H + 0.15), (0.40, 0.27, 0.30), hut, B)
    K.box('hut-roof', (1.62, 0.335, H + 0.315), (0.46, 0.33, 0.035), hut, B)
    K.box('hut-hatch', (1.70, 0.36, H + 0.345), (0.12, 0.10, 0.03), steel, B)
    K.box('hut-door', (1.55, 0.195, H + 0.11), (0.10, 0.02, 0.20), black, B)
    K.box('hut-win', (1.72, 0.195, H + 0.18), (0.11, 0.02, 0.08), black, B)
    K.tube('mast', B([[1.47, 0.42, H + 0.33], [1.47, 0.42, H + 0.72]]), 0.008, rail, 5)
    for x in (-2.55, -1.55, 2.55):
        K.tube('lamp', B([[x, y0 - 0.03, H + 0.1], [x, y0 - 0.03, H + 0.42], [x, y0 - 0.10, H + 0.46], [x, y0 - 0.16, H + 0.455]]), 0.009, rail, 5)
        K.box('lamp-head', (x, y0 - 0.17, H + 0.45), (0.03, 0.06, 0.016), rail, B)
    tower = cast('tower', '#7f7a6c')
    K.box('intake', (-1.62, y0 + 0.13, 0.62), (0.40, 0.27, 1.36), tower, B)
    K.box('intake-top', (-1.62, y0 + 0.13, 1.315), (0.46, 0.32, 0.04), tower, B)
    K.lathe('wheel', [0, 0.012, 0.014], [0.075, 0.075, 0.0], steel, Place((-1.70, y0 + 0.14, 1.40), pitch=90, inside=B), 20)
    K.tube('stem', B([[-1.70, y0 + 0.14, 1.33], [-1.70, y0 + 0.14, 1.41]]), 0.012, steel, 6)
    K.box('hoist', (-1.52, y0 + 0.13, 1.365), (0.13, 0.12, 0.07), steel, B)
    for q in (-1.83, -1.41):
        K.tube('int-rail', B([[q, y0 + 0.01, 1.33], [q, y0 + 0.01, 1.45], [q, y0 + 0.26, 1.45], [q, y0 + 0.26, 1.33]]), 0.007, rail, 5)
    if not burst:
        # the spillway: a lower lip between four piers, three gates, the road carried over on a slab, the slick chute, the teeth at its foot
        lip = H - 0.34
        a = np.linspace(0, 1, 14)
        chute = [(y0, 0), (y0, lip - 0.05), (0.40, lip), (0.20, lip)] + [(0.20 - 0.70 * t, lip - (lip - 0.05) * t ** 1.45) for t in a[1:]] + [(-0.62, 0.035), (-0.80, 0.03)]
        c = K.concrete(1.52, 3.0, seed=85, stain=0.8, moss=0.42, foot=0.6, wet=(0.12, 1.40), lift=0.35, bay=0.5)
        sweep('chute', chute, -0.76, 0.76, c, 3)
        pier = cast('pier')
        K.box('lakewall', (0, y0 - 0.005, H / 2 - 0.01), (1.54, 0.03, H - 0.02), cast('lakeface', '#6d6a5e'), B)
        for x in (-0.76, -0.27, 0.27, 0.76):
            out = abs(x) > 0.5
            K.box('pier', (x, 0.20, H - 0.20), (0.085, 0.62 if not out else 0.70, 0.44), pier, B)
            if out: # (the walls down both sides of the chute)
                q = np.linspace(0, 1, 20)
                yy = 0.12 - 0.86 * q
                zz = (H - 0.10) * (1 - q ** 1.15) + 0.16 * q
                V = np.stack([np.stack([np.full(20, x + s * 0.035), yy, z], -1) for s, z in ((-1, 0 * q), (-1, zz), (1, zz), (1, 0 * q))], 1)
                K.mesh('guide', B(V.reshape(-1, 3)), K.quads(20, 4)[:, ::-1], pier, uv=np.stack([np.repeat(q[:, None], 4, 1), np.broadcast_to([0, 0.4, 0.6, 1], (20, 4))], -1).reshape(-1, 2), soft=False)
        gate = K.painted('gate', K.skin(0.5, 0.4, seed=88, paint='#59635c', panel=(0.16, 0.10), grime='#241f18', dirt=0.9, rust=0.75, wear=0.5), back=None)
        for x in (-0.515, 0, 0.515):
            K.box('gate', (x, 0.17, lip + 0.13), (0.46, 0.03, 0.30), gate, B)
            K.box('gate-rib', (x, 0.145, lip + 0.20), (0.46, 0.03, 0.022), steel, B)
            K.box('hoist', (x, 0.17, H + 0.05), (0.13, 0.10, 0.09), steel, B)
        K.box('deck', (0, 0.42, H - 0.03), (1.56, 0.29, 0.06), post, B)
        K.box('beam', (0, 0.17, H + 0.0), (1.56, 0.05, 0.045), steel, B)
        wall('par-mid', -0.76, 0.76, y0 - 0.03)
        for z in (0.07, 0.13):
            K.tube('handrail', B([[-0.76, 0.28, H + z], [0.76, 0.28, H + z]]), 0.007, rail, 5)
        for x in np.linspace(-0.70, 0.70, 8):
            K.box('tooth', (x, -0.70, 0.07), (0.085, 0.10, 0.11), pier, B)
    # what lies at its foot, in heaps with gaps between them and not in a row: fallen stone of every size, thrown together, biggest lowest
    front = way in ('s', 'e', 'w')

    def heap(x, y, wide, deep, high, n, seed, most=0.19, lean=None, near=None):
        """A spill of rock, its middle at x along the wall, y across it, `high` in the middle. lean(y): the slope it lies against. near: at the end toward us, beyond the wall."""
        Q, q = np.random.default_rng(seed), []
        for i in range(n):
            u, v = Q.normal(0, 0.42, 2)
            k = math.hypot(u, v)
            if k > 1:
                continue
            r = most * (0.16 + 0.84 * Q.uniform() ** 2.6) * (1.05 - 0.55 * k)
            px, py = x + u * wide, y + v * deep
            z = high * max(0.0, 1 - k * 1.15) * Q.uniform(0.45, 1) + 0.12 * r
            if lean is not None:
                z = max(z, lean(py) + 0.15 * r)
            if abs(px) + r < X1 + (0.14 if near is None else 0.30):
                q.append((*B([px, py, 0])[:2], z, r)) # (lying on the ground as we see it, whatever of the wall is below that)
        if q:
            K.quarry('heap', q, rock, seed)
    slope = lambda y: max(0.0, float(np.interp(y, [yt, ye], [H - 0.13, 0][::-1])) - sink)
    for g, sgn in enumerate((-1, 1)):
        x = sgn * (X1 - 0.12)
        q = [] # (and on its crest, where the road runs into the rock)
        for i in range(15):
            u, v, r = abs(R.normal(0, 0.17)), R.uniform(y1 - 0.06, y0 + 0.02), R.uniform(0.02, 0.13) * (0.7 if i > 5 else 1)
            q.append((*B([x + sgn * (0.06 - u), v, 0])[:2], H - sink + 0.25 * r, r * max(0.35, 1 - 1.6 * u)))
        K.quarry('fall', q, rock, 36 + g)
        if front: # (against its valley side, up to where the crag takes over)
            heap(x - sgn * 0.06, yt - 0.02, 0.40, 0.26, 0.24, 46, 40 + g, 0.20)
            heap(x + sgn * 0.02, yt + 0.26, 0.17, 0.42, 0.30, 34, 44 + g, 0.17, slope)
            heap(sgn * 1.95 + 0.2 * g, yt - 0.10, 0.52, 0.10, 0.06, 26, 48 + g, 0.12)
            heap(sgn * 1.12, yt - 0.10, 0.22, 0.12, 0.10, 22, 52 + g, 0.13)
        else:
            heap(x, yt + 0.55, 0.26, 0.42, 0.34, 30, 46 + g, 0.17, slope)
        if sgn * math.sin(math.radians(yaw)) < -0.1: # (the end that looks our way: stone right over it, so that nothing of it stands open)
            K.mesh('cap', B([[sgn * (X1 - 0.10), y, z] for y, z in wing]), [[0, i, i + 1] if sgn < 0 else [0, i + 1, i] for i in range(1, 4)], raw, soft=False)
            for i, (y, deep, high) in enumerate(((0.36, 0.34, 0.66), (0.02, 0.34, 0.56), (-0.32, 0.26, 0.26), (0.2, 0.55, 0.30))):
                heap(sgn * (X1 + (0.02 if i < 3 else 0.12)), y, 0.20, deep, high, 40, 70 + i, 0.21, None, True)
        if way != 's':
            heap(x, y0 + 0.10, 0.30, 0.24, 0.36, 40, 56 + g, 0.20, lambda y: 0.0)
    a = math.radians(yaw)
    here = lambda E: (E.x * math.cos(a) + E.y * math.sin(a), -E.x * math.sin(a) + E.y * math.cos(a)) # (along it, across it)
    if way != 's': # (tipped stone along the lake's side, down into the water, thick in places: the shore under a wall is never lawn)
        for i in range(11):
            x = -X1 + 0.35 + (2 * X1 - 0.7) * (i + R.uniform(0.2, 0.8)) / 11
            if burst and abs(x) < 1.25:
                continue
            heap(x, y0 + 0.13 + R.uniform(-0.02, 0.05), R.uniform(0.24, 0.42), R.uniform(0.13, 0.22), 0.05, int(R.uniform(14, 30)), 60 + i, R.uniform(0.10, 0.19))
    if burst:
        lie = lambda x, y: float(np.exp(-(max(abs(x) - 0.75, 0) / 0.35) ** 2 - ((y + 0.35) / 0.62) ** 2) * (0.35 + 0.65 * min(1, abs(x) / 0.9)))
        big = [(*B([x, y, 0])[:2], 0.22 * r, r) for x, y, r in K.scatter(38, 3.4, 3.4, lie, 11, 0.06, 0.20, 1.6, middle=(0, -0.4))]
        K.quarry('blocks', big, chunk, 12, flat=0.75)
        small = [(*B([x, y, 0])[:2], r) for x, y, r in K.scatter(330, 4.4, 4.0, lambda x, y: float(np.exp(-(x / 1.05) ** 2 - ((y + 0.55) / 0.85) ** 2)), 13, 0.012, 0.055, middle=(0, -0.5))]
        K.quarry('crumbs', [(x, y, 0.2 * r, r) for x, y, r in small], chunk, 14, 2)
        for i in range(9):
            x, y = R.uniform(-1.0, 1.0), R.uniform(-1.3, 0.3)
            a = R.uniform(0, TAU)
            K.tube('loose', B([[x, y, sink + 0.02], [x + 0.12 * math.cos(a), y + 0.12 * math.sin(a), sink + R.uniform(0.04, 0.14)], [x + 0.26 * math.cos(a + 0.4), y + 0.26 * math.sin(a + 0.4), sink + 0.03]]), 0.007, steel, 5)
    return '#5c5a48'


POOL = {w: -0.98 + 0.5 * g for w, (_, g) in DAMS.items()} # (how far out its middle lies)


def pool(way):
    """The basin under its spillway: a rim of thrown-up mud and broken stone, wet inside, with nothing where the water lies: the game lays the
    region's own water under it (js/dam.js, damPool), and none where the lake is lava."""
    yaw, sink = DAMS[way]
    yc = POOL[way]
    a, B, c = math.radians(yaw), Place((0, 0, 0), yaw=yaw), Place((0, 0, 0), yaw=yaw)([0, POOL[way], 0])
    E = K.Earth(3.6, 3.6, None, n=560, seed=91, colour='#4b463a', middle=(c[0], c[1]))
    X, Y = E.x * math.cos(a) + E.y * math.sin(a), -E.x * math.sin(a) + E.y * math.cos(a)
    q = np.hypot(X / 1.02, (Y - yc) / 0.40) + 0.20 * E.N(1.9, 4, 1)
    E.own = smooth(1.42, 1.02, q + 0.10 * E.N(4, 3, 2)) * smooth(0.62, 0.82, q)
    E.h = 0.07 * np.exp(-((q - 1.06) / 0.17) ** 2) * np.clip(0.8 + 0.8 * E.N(3, 3, 3), 0.1, 2) - 0.08 * smooth(0.95, 0.65, q)
    E.crumbs(0.9, 11)
    E.shade(smooth(1.10, 0.85, q), 0.5)
    E.lay('pool', soft=0.45, border=0.05)
    R, rock, s = np.random.default_rng(17), K.rubble('rock'), []
    for n, most, away in ((90, 0.045, 0.16), (46, 0.085, 0.10), (13, 0.15, 0.05)): # (thick on both sides, thin along its far edge, none before the chute)
        for i in range(n):
            t = R.uniform(0, TAU)
            k = 1.03 + abs(R.normal(0, away))
            x, y = 1.02 * k * math.cos(t), yc + 0.40 * k * math.sin(t)
            if R.uniform() > 0.25 + 0.75 * abs(math.cos(t)) ** 1.5 or (y > yc + 0.12 and abs(x) < 0.80):
                continue
            p = B([x, y, 0])
            r = most * R.uniform(0.45, 1)
            s.append((p[0], p[1], E.height(p[0], p[1]) + 0.2 * r, r))
    K.quarry('rim', s, rock, 24)
    return '#5c5a48'


# ------------------------------------------------------------------------------------------------- the shafts of the Breach Fields

def shaft(which):
    """A shaft straight down into the Hollow: the ground broken away in a ragged mouth, slabs of it heaved up round the edge, the rock's
    layers going down into the dark; two or three clumps of dull violet crystal on the lip, roots hanging over it, a crack or two running out from it. Three of them (`which`: 1, 2, 3)."""
    sp = (1.6129, 1.6129 / SL, (0, 0.05 * 1.6129 / SL))
    E = K.Earth(*sp[:2], 'alien', n=560, seed=80 + which, colour='#38284d', middle=sp[2], off=(0.2 * which, 0.35 * which))
    R = np.random.default_rng(90 + which)
    long, wide, turn = ((0.36, 0.30, 0.3), (0.33, 0.34, 1.2), (0.40, 0.27, -0.35))[which - 1]
    mid = np.array([0.0, 0.02])

    def edge(a, d=0.0):
        """How far the wall stands from the middle, at angle a, d deep."""
        c, q = np.cos(a), np.sin(a)
        r = 1 / np.sqrt((np.cos(a - turn) / long) ** 2 + (np.sin(a - turn) / wide) ** 2)
        big = 0.16 * noise(c * 1.7, q * 1.7, d * 1.6, seed=70 + which, octaves=3) + 0.07 * noise(c * 6, q * 6, d * 5, seed=71 + which, octaves=3)
        shelf = np.floor(d * 5.5 + 0.8 * noise(c * 1.3, q * 1.3, seed=72 + which, octaves=2)) / 5.5 # (the layers step in as it goes down)
        return r * (1 + big) * (1 - 0.13 * np.clip(shelf, -0.2, 2.5))
    n, m = 150, 170
    a, t = np.meshgrid(np.linspace(0, TAU, m), np.linspace(0, 1, n) ** 1.5, indexing='xy')
    d = 2.4 * t
    r = edge(a, d)
    wavy = d + 0.03 * noise(np.cos(a) * 2, np.sin(a) * 2, d, seed=8, octaves=3)
    layers = noise(a * 0, d * 0, wavy * 11, seed=5, octaves=2) # (pale beds and dark ones, that show from high up)
    col = mix(lin('#a795ab'), lin('#40334f'), smooth(-0.35, 0.40, layers + 0.35 * noise(np.cos(a) * 4, np.sin(a) * 4, d * 5, seed=6, octaves=4)))
    side = 0.75 + 1.05 * smooth(-0.35, 0.8, np.cos(a - 0.9)) # (the upper left sun reaches in on the right; the wall we see best)
    col = col * (1 + 0.35 * noise(np.cos(a) * 14, np.sin(a) * 14, d * 14, seed=7, octaves=3))[..., None] * (side * 1.9 * np.exp(-1.9 * d))[..., None]
    V = np.stack([mid[0] + r * np.cos(a), mid[1] + r * np.sin(a), 0.03 - d], -1)
    rock = K.stuff('rock', '#808080', 0.9, attr=True, vary=0.2, bump=0.010, grain=30)
    K.mesh('wall', V.reshape(-1, 3), K.quads(n, m), rock, col=np.clip(col.reshape(-1, 3), 0.002, 0.9), soft=False)
    # the ground round it: cracked, sunk toward the edge here, heaved there
    ea = np.arctan2(E.y - mid[1], E.x - mid[0])
    er = np.hypot(E.x - mid[0], E.y - mid[1])
    out = er - edge(ea)
    # (wide on one side, next to nothing on another: `lob`, how much of a rim there is in that direction)
    lob = np.clip(0.55 + 0.75 * np.cos(ea - (0.6, 3.6, 5.2)[which - 1]) + 0.55 * noise(np.cos(ea) * 1.6, np.sin(ea) * 1.6, seed=75 + which, octaves=3), 0.08, 1.5)
    run = np.zeros_like(out) # (cracks that run out into the ground)
    for g, long_ in (((0.35, 0.42), (2.5, 0.30)), ((3.75, 0.40),), ((5.35, 0.36), (1.9, 0.33)))[which - 1]:
        off = (ea - g + 0.30 * noise(er * 5, er * 0 + g, seed=77 + which, octaves=3) * smooth(0, 0.3, out) + math.pi) % TAU - math.pi
        run = np.maximum(run, smooth(1, 0.35, np.abs(off) * er / (0.004 + 0.022 * np.clip(1 - out / long_, 0, 1))) * (out < long_) * (np.abs(off) < 1))
    E.own = np.maximum(smooth(0.34 * lob, 0.08 * lob, out + 0.11 * E.N(2.6, 4, 1)), 0.9 * run)
    E.h = 0.085 * np.exp(-(np.maximum(out, 0) / (0.03 + 0.08 * lob)) ** 2) * np.clip(lob * (0.7 + 1.0 * E.N(1.8, 3, 2)), 0, 2) - 0.05 * run
    ring = 0.5 + 0.5 * np.sin((out + 0.05 * E.N(4, 3, 3)) * 46)
    crack = smooth(0.10, 0.02, ring) * smooth(0.26, 0.05, out) + smooth(0.05, 0.015, np.abs(E.N(3.4, 3, 4))) * smooth(0.30, 0.04, out) + run
    E.h -= 0.03 * np.clip(crack, 0, 1)
    E.crumbs(0.8, 13)
    E.tint('#645078', 0.60 * smooth(0.24, 0.02, out))
    E.shade(np.clip(crack, 0, 1), 0.45)
    E.lay('lip', soft=0.35)
    hole = out < 0.004
    x, y, al = K.FLOOR['but']
    K.FLOOR['but'] = (x, y, np.maximum(al, ndimage_grow(hole)))
    cut_hole('lip', E, hole)
    # slabs of it tilted up along the lip, and rubble
    slabs, much = [], lambda g: float(np.clip(0.55 + 0.75 * math.cos(g - (0.6, 3.6, 5.2)[which - 1]), 0.05, 1.3))
    for i in range(24):
        q = TAU * (i + R.uniform(-0.45, 0.45)) / 21
        if R.uniform() > 0.25 + much(q):
            continue
        r0 = float(edge(np.array(q))) + R.uniform(0.01, 0.09)
        slabs.append((mid[0] + r0 * math.cos(q), mid[1] + r0 * math.sin(q), R.uniform(0.03, 0.055) + 0.03 * much(q)))
    slab = K.stuff('slab', '#6b5b7d', 0.92, vary=0.55, bump=0.014, grain=30, dust=('#4f3d66', 0.4))
    K.stones('slabs', slabs, slab, E.height, 3 + which, flat=0.42, sink=0.45, rough=0.55, detail=3, soft=False)
    near = lambda x, y: float(np.exp(-((math.hypot(x, y - 0.02) - 0.44) / 0.10) ** 2))
    K.stones('rubble', K.scatter(110, 1.5, 1.4, near, 5 + which, 0.006, 0.026), slab, E.height, 6, sink=0.4, detail=2, soft=False)
    # the druse: a few clumps of dull points on the inner lip, no two of a size, a thin crust between them here and there
    pts, F, C, k = [], [], [], 0
    vio = [lin(c) for c in ('#7f6a9e', '#9282ae', '#5f4d7c', '#aa9dbd', '#7c7390')]
    clumps = (((0.75, 0.30, 1.0), (2.35, 0.17, 0.6), (5.7, 0.12, 0.7)), ((1.35, 0.26, 0.9), (4.3, 0.16, 0.75)), ((0.35, 0.20, 0.75), (1.9, 0.33, 1.0), (3.5, 0.10, 0.5)))[which - 1]
    for i in range(620):
        g, wide_, big_ = clumps[R.choice(len(clumps), p=np.array([c[1] for c in clumps]) / sum(c[1] for c in clumps))]
        off = R.normal(0, wide_)
        crust = i > 470
        q = R.uniform(0, TAU) if crust else g + off
        big = 0.45 if crust else big_ * math.exp(-(off / wide_) ** 2 / 2)
        z = 0.055 - abs(R.normal(0, 0.05 + 0.06 * big))
        r0 = float(edge(np.array(q), np.array(max(0.0, -z)))) + (R.uniform(0, 0.05) if z > 0.015 else 0.0)
        base = np.array([mid[0] + r0 * math.cos(q), mid[1] + r0 * math.sin(q), z])
        dr = np.array([-math.cos(q), -math.sin(q), 0]) * R.uniform(0.2, 1.0) + [0, 0, R.uniform(0.5, 1.2)] + R.normal(0, 0.25, 3)
        dr /= np.linalg.norm(dr)
        h = (0.018 + 0.085 * R.uniform() ** 2.2) * (0.35 + 0.8 * big)
        w = h * R.uniform(0.16, 0.28) + 0.002
        u = np.cross(dr, [0.3, 0.8, 0.2])
        u /= np.linalg.norm(u)
        v = np.cross(dr, u)
        ang = np.arange(5) * TAU / 5
        rr = u[None] * np.cos(ang)[:, None] + v[None] * np.sin(ang)[:, None]
        P = np.concatenate([base + rr * w, base + dr * h * 0.72 + rr * w * 0.9, (base + dr * h)[None]])
        f = [[j, (j + 1) % 5, 5 + (j + 1) % 5] for j in range(5)] + [[j, 5 + (j + 1) % 5, 5 + j] for j in range(5)] + [[5 + j, 5 + (j + 1) % 5, 10] for j in range(5)]
        pts.append(P)
        F.append(np.array(f) + k)
        C.append(np.repeat((vio[R.integers(5)] * R.uniform(0.6, 1.25))[None], 11, 0))
        k += 11
    dr = K.stuff('druse', '#808080', 0.62, attr=True, vary=0.4, bump=0, spec=0.22, glow=('#7560b8', 0.026) if K.HOUR == 'night' else None)
    K.mesh('druse', np.concatenate(pts), np.concatenate(F), dr, col=np.clip(np.concatenate(C), 0, 1), soft=False)
    # roots: out of the ground, over the lip, down
    root = K.stuff('root', '#4b2f49', 0.75, vary=0.4, bump=0.004)
    for i in range(6):
        q = R.uniform(0, TAU)
        r0 = float(edge(np.array(q)))
        w = R.uniform(-0.45, 0.45)
        line = []
        for j, (dr_, z) in enumerate(((0.30, -0.02), (0.18, 0.02), (0.07, 0.05), (-0.01, 0.045), (-0.035, -0.10), (-0.05, -0.30), (-0.05, -0.55))):
            g = q + w * (dr_ + 0.05) * 3 + R.normal(0, 0.05)
            px, py = mid[0] + (r0 + dr_) * math.cos(g), mid[1] + (r0 + dr_) * math.sin(g)
            line.append([px, py, (E.height(px, py) + 0.004 if dr_ > 0.02 else 0) + (z if dr_ < 0.1 else 0)])
        L_ = np.array(line)
        s_ = np.linspace(0, 1, 7)
        ss = np.linspace(0, 1, 30)
        K.tube(f'root{i}', np.stack([np.interp(ss, s_, L_[:, c]) for c in range(3)], -1), np.interp(ss, [0, 0.4, 1], [0.003, 0.010, 0.004]) * R.uniform(0.7, 1.3), root, 6)
    return '#38284d'


def ndimage_grow(M):
    from scipy import ndimage
    return ndimage.binary_dilation(M, iterations=6).astype(float)


def cut_hole(name, E, hole):
    """The laid earth `name` taken away where `hole` is."""
    import bpy
    import bmesh
    o = bpy.data.objects[name]
    h = hole.ravel()
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if h[v.index]], context='VERTS')
    bm.to_mesh(o.data)
    bm.free()


# ------------------------------------------------------------------------------------------------- the welcome sign, the small houses

def leaves_on(name, spots, colours, size=(0.018, 0.04), seed=0, height=None, up=0.004):
    return K.litter(name, spots, K.stuff(name + 'm', '#808080', 0.6, attr=True, vary=0.2, bump=0), colours, size, seed, height, up=up, tilt=50)


GREENS = ['#4c6a2a', '#5d7a34', '#3c5722', '#6d8440', '#48602c']


def sign(lit=False):
    """The first thing a passenger was to see: an enamelled board on two posts over a bed of flowers, WELCOME TO ITHACA; thirty years on the
    enamel is chipped, a creeper has one corner and the bed has gone to dry stalks and stones. lit: the same thing, all of it black but the light of
    its letters, worn and patchy, and its two lamps' faint wash on the board (lm-sign-glow)."""
    W, H = 1.24, 0.46
    tilt = Place((0.0, 0.06, 0.47), yaw=2, roll=-36) # (leaning back a little, so that it is read from above)
    ppt = 420
    words = lambda W_: W_('WELCOME TO ITHACA', (W / 2, 0.155), 0.069) + W_('PASSENGER TOWN', (W / 2, 0.315), 0.0645, gap=0.14)
    E = K.Earth(1.8182, 1.8182 / SL, None, n=500, seed=61, colour='#6d5f42', middle=(0, 0.18 * 1.8182 / SL))
    steel = K.stuff('steel', '#5b5f5a', 0.6, 0.6, rust=0.5)

    def face(alb, S, T, W_):
        alb = mix(alb, lin('#cfc7ad'), smooth(0.004, 0, np.abs(np.maximum(np.abs(S - W / 2) - W / 2, np.abs(T - H / 2) - H / 2) + 0.022) - 0.005) * 0.8)
        return mix(alb, lin('#fffaea'), np.clip(words(W_), 0, 1) * 0.97)
    m = K.skin(W, H, ppt=ppt, seed=62, paint='#7fb4bd', panel=(0.62, 0.50), marks=face, wear=0.34, rust=0.28, dirt=0.18, grime='#2c2a1c', top=0.0, seams=0.4, line=0.003, ragged=0.03, metalled=0.3)
    V = np.array([[-W / 2, -0.022, -H / 2], [W / 2, -0.022, -H / 2], [W / 2, -0.022, H / 2], [-W / 2, -0.022, H / 2]])
    K.mesh('face', tilt(V), [[0, 1, 2, 3]], K.painted('face', m, 0.006, back=None), uv=[[0, 0], [1, 0], [1, 1], [0, 1]], soft=False)
    K.box('back', (0, 0.0, 0), (W, 0.04, H), steel, tilt)
    for x, z, w, h in ((0, H / 2 + 0.012, W + 0.05, 0.028), (0, -H / 2 - 0.012, W + 0.05, 0.028), (-W / 2 - 0.012, 0, 0.028, H), (W / 2 + 0.012, 0, 0.028, H)):
        K.box('frame', (x, -0.01, z), (w, 0.065, h), steel, tilt)
    for x in (-0.46, 0.46):
        K.box('post', (x, 0.13, 0.14), (0.065, 0.065, 0.56), K.stuff('post', '#77735f', 0.9, vary=0.4, dust=('#4c5a2c', 0.4)))
        K.tube('lamp', [tilt([x, -0.02, H / 2]), tilt([x, -0.10, H / 2 + 0.07]), tilt([x, -0.17, H / 2 + 0.05])], 0.009, steel, 5)
        K.box('head', (x, -0.18, H / 2 + 0.04), (0.10, 0.035, 0.03), steel, tilt)
    if K.HOUR in ('evening', 'night') and not lit: # (its two lamps still come on)
        import bpy
        for x in (-0.46, 0.46):
            L = bpy.data.lights.new('lamp', 'POINT')
            L.energy, L.color, L.shadow_soft_size = {'evening': 0.35, 'night': 1.0}[K.HOUR], tuple(lin('#ffcf94')), 0.03
            o = bpy.data.objects.new('lamp', L)
            o.location = tilt([x, -0.20, H / 2 - 0.02])
            bpy.context.scene.collection.objects.link(o)
    # the bed: a ring of stones round it, dark soil, what still flowers, the grass that has come in
    q = np.hypot(E.x / 0.80, (E.y + 0.12) / 0.34)
    E.own = 0.62 * smooth(1.05, 0.45, q + 0.30 * E.N(3, 5, 1))
    E.h = 0.035 * smooth(1.0, 0.5, q)
    E.crumbs(0.8, 11)
    E.tint('#7a684a', 0.45 * smooth(0.95, 0.5, q + 0.2 * E.N(4, 3, 3)))
    E.lay('bed', soft=0.35)
    R = np.random.default_rng(9)
    ring = [(0.79 * math.cos(a) + R.normal(0, 0.012), -0.12 + 0.335 * math.sin(a) + R.normal(0, 0.010), R.uniform(0.022, 0.042)) for a in np.arange(0, TAU, 0.115) if noise(np.array(math.cos(a) * 2), np.array(math.sin(a) * 2), seed=19) > R.uniform(-0.45, 0.1)]
    ring += [(0.80 * r * math.cos(a), -0.12 + 0.34 * r * math.sin(a), R.uniform(0.008, 0.03)) for a, r in zip(R.uniform(0, TAU, 70), np.sqrt(R.uniform(0.1, 1.35, 70)))]
    K.stones('ring', ring, K.stuff('ring', '#8f8877', 0.95, vary=0.5, dust=('#6b6146', 0.35), bump=0.006), E.height, 4, sink=0.35, detail=2, soft=False)
    leaf = K.stuff('leaf', '#808080', 0.6, attr=True, vary=0.15, bump=0)
    roots = [(x, y) for x, y in R.uniform([-0.78, -0.44], [0.78, 0.14], (900, 2)) if noise(np.array(x * 5), np.array(y * 7), seed=12) > -0.55 + 1.15 * math.hypot(x / 0.76, (y + 0.12) / 0.32) ** 3 - 0.35 * R.uniform()][:300]
    K.blades('weeds', roots, leaf, ['#cdbf86', '#ddcd98', '#aca968', '#95a053', '#e6d8a8'], (0.06, 0.16), 0.009, 0.7, 3, E.height)
    # (the flowers small, dull and scattered: planted once in rows, seeding themselves since)
    fl, cols = [], ['#e2bd48', '#c4708e', '#ece6d0', '#d0743c']
    for x, y in roots[::5]:
        if noise(np.array(x * 4), np.array(y * 6 + 9), seed=15) > -0.05:
            fl += [(x + R.normal(0, 0.008), y + R.normal(0, 0.008), E.height(x, y) + R.uniform(0.10, 0.17)) for _ in range(3)]
    leaves_on('flowers', fl, cols, (0.015, 0.028), 5)
    # the creeper over its right corner
    vine = []
    for i in range(260):
        u, w_ = R.uniform(0, 1), R.uniform(0, 1)
        if w_ > (1 - u) ** 1.2 + 0.05:
            continue
        vine.append(tuple(tilt([W / 2 + 0.03 - 0.19 * u, -0.045 - R.uniform(0, 0.02), H / 2 + 0.03 - 0.46 * w_])))
    for i in range(90):
        vine.append((0.47 + R.normal(0, 0.05), 0.05 + R.normal(0, 0.03), R.uniform(0.04, 0.35)))
    leaves_on('vine', vine, GREENS, (0.018, 0.034), 6)
    if lit:
        import bpy
        black = K.stuff('black', '#000000', 1, bump=0, vary=0, spec=0)
        for o in bpy.data.objects:
            if o.type == 'MESH':
                o.data.materials.clear()
                o.data.materials.append(black)
        S, T = np.meshgrid((np.arange(int(W * ppt)) + 0.5) / ppt, (np.arange(int(H * ppt)) + 0.5) / ppt)
        old = np.clip(0.72 + 0.55 * noise(S * 4, T * 5, seed=44, octaves=4) + 0.25 * noise(S * 22, T * 22, seed=45, octaves=2), 0.12, 1)
        t = np.clip(words(lambda text, at, high, **k: K.words(S.shape, text, at, high, ppt, **k)), 0, 1)

        def plates(A, step, y, name, top=1.0): # (little plates that give the light, in eight strengths up to `top`)
            for lv in range(1, 9):
                ys, xs = np.nonzero(np.clip(np.round(A / top * 8), 0, 8) == lv)
                if len(xs):
                    c = np.array([[0, 0], [1, 0], [1, 1], [0, 1]]) * step / ppt
                    V = np.stack([xs[:, None] * step / ppt - W / 2 + c[None, :, 0], np.full((len(xs), 4), y), H / 2 - ys[:, None] * step / ppt - c[None, :, 1]], -1).reshape(-1, 3)
                    K.mesh(name, tilt(V), np.arange(len(V)).reshape(-1, 4)[:, ::-1], K.stuff('light', '#000000', 1, bump=0, vary=0, glow=('#ffffff', top * lv / 8)), soft=False)
        plates(t * old, 1, -0.0235, 'letters')
        wash = sum(np.exp(-((S - W / 2 - x) / 0.17) ** 2 - ((T - 0.02) / 0.20) ** 2) for x in (-0.46, 0.46)) * np.clip(0.85 + 0.5 * noise(S * 6, T * 6, seed=46, octaves=3), 0.3, 1.2)
        plates((0.15 * wash)[::3, ::3], 3, -0.0228, 'wash', 0.18)
        return '#000000'
    return '#6d5f42'


def house(which):
    """One of the small shelters put up for the first colonists, and never lived in: a prefab with a pitched roof, a porch, a flue; the paint
    gone chalky, sheets of the roof rusted or slipped, the glass dark, weeds to the sills. Three: a brick-red roof, a slate one, a green one."""
    E = K.Earth(1.7241, 1.7241 / SL, 'jungle', n=460, seed=100 + which, colour='#576a2d', middle=(0, 0.18 * 1.7241 / SL))
    R = np.random.default_rng(110 + which)
    roofc, wallc = (('#714437', '#b3a992'), ('#59626b', '#a9aca0'), ('#5c6748', '#b5ab8e'))[which - 1]
    B = Place((0, 0.02, 0), yaw=(3, -4, 2)[which - 1])
    X, Y, Z, top = 0.36, 0.30, 0.30, 0.56 # (half as wide, half as deep, its walls' height, its ridge)
    wm = lambda w, sd: K.painted(f'wall{sd}', K.skin(w, Z + 0.3, ppt=360, seed=120 + sd + 7 * which, paint=wallc, panel=(0.10, 0.9), wear=0.34, rust=0.10, dirt=0.85, grime='#3c3a24', top=0.0, seams=0.5, line=0.004, metalled=0.1), 0.006, back=None)

    def slab(name, P, mat, uv):
        K.mesh(name, B(np.array(P, float)), [list(range(len(P)))] if len(P) in (3, 4) else [[0, 1, 2, 3], [0, 3, 4, 4]], mat, uv=uv, soft=False)
    fr, sd = wm(2 * X, 1), wm(2 * Y, 2)
    h = Z / (Z + 0.3)
    slab('front', [[-X, -Y, 0], [X, -Y, 0], [X, -Y, Z], [-X, -Y, Z]], fr, [[0, 0], [1, 0], [1, h], [0, h]])
    slab('back', [[X, Y, 0], [-X, Y, 0], [-X, Y, Z], [X, Y, Z]], fr, [[0, 0], [1, 0], [1, h], [0, h]])
    for s in (-1, 1): # (the sides carry the gable: the ridge runs away from us)
        slab('side', [[s * X, -s * -Y, 0], [s * X, -s * Y, 0], [s * X, -s * Y, Z], [s * X, s * Y, Z]][:: 1 if s < 0 else -1], sd, [[0, 0], [1, 0], [1, h], [0, h]][:: 1 if s < 0 else -1])
    for s in (-1, 1):
        K.mesh('gable', B([[-X, s * Y, Z], [X, s * Y, Z], [0, s * Y, top]]), [[0, 1, 2]] if s < 0 else [[1, 0, 2]], fr, uv=[[0, h], [1, h], [0.5, 1]], soft=False)
    # the roof: ribbed sheets, one slipped, one gone on one of them
    long, over = 2 * Y + 0.16, 0.07
    slope = math.hypot(X + over, (top - Z) * (X + over) / X)
    gone = {1: [(0.42, 0.60, 0.05, 0.26)], 2: [], 3: [(0.10, 0.26, 0.20, 0.40)]}[which]
    for s in (-1, 1):
        rm = K.skin(long, slope, ppt=420, seed=130 + 3 * which + s, paint=roofc, panel=(0.19, 0.27), wear=0.46, rust=0.70, dirt=0.75, grime='#2f2b1c', top=0.0, soot=0.2, dust=('#4a5630', 0.42), ragged=0.03, metalled=0.3, seams=0.6, line=0.005, holes=gone if s > 0 else [])
        S = (np.arange(rm['hgt'].shape[1]) + 0.5) / 420
        rm['hgt'] = np.clip(0.35 * rm['hgt'] + 0.45 * (0.5 + 0.5 * np.sin(S * TAU / 0.036))[None], 0, 1) # (its ribs)
        n = 24
        u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n), indexing='ij')
        sag = -0.012 * np.sin(u * math.pi) * v + 0.006 * noise(u * 3, v * 3, seed=which * 5 + s, octaves=3)
        xx = s * v * (X + over)
        V = np.stack([xx, -long / 2 + u * long, top + 0.012 - (top - Z) * (X + over) / X * v + sag], -1).reshape(-1, 3)
        F = K.quads(n, n)
        K.mesh('roof', B(V), F if s < 0 else F[:, ::-1], K.painted(f'roof{s}', rm, 0.012, back=(0.05, 0.045, 0.04)), uv=np.stack([u, 1 - v], -1).reshape(-1, 2))
    steel = K.stuff('steel', '#6b6a62', 0.6, 0.5, rust=0.55)
    K.box('ridge', (0, 0, top + 0.016), (0.05, long + 0.01, 0.018), steel, B)
    K.box('under', (0, 0, 0.13), (2 * X - 0.02, 2 * Y - 0.02, 0.26), K.stuff('dark', '#100e0b', 1, bump=0, vary=0), B)
    K.lathe('flue', [0, 0.17], [0.028, 0.028], steel, Place((0.18, 0.12, Z + 0.10), pitch=90, inside=B), 18)
    K.box('cowl', (0.18, 0.12, Z + 0.285), (0.085, 0.085, 0.012), steel, B)
    # door, windows, the porch
    black, frame = K.stuff('glass', '#0d1112', 0.18, bump=0, vary=0, spec=0.7), K.stuff('frame', '#8f8872', 0.9, vary=0.4)
    dx = (-0.02, 0.10, -0.12)[which - 1]
    K.box('door', (dx, -Y - 0.004, 0.115), (0.13, 0.012, 0.23), K.stuff('hollow', '#080706', 1, bump=0, vary=0) if which != 2 else K.stuff('doorw', '#5a4634', 0.9, vary=0.5), B)
    if which != 2:
        K.box('leaf', (dx - 0.065, -Y - 0.055, 0.115), (0.012, 0.11, 0.22), K.stuff('doorw', '#5f4b38', 0.9, vary=0.5), Place((0, 0, 0), 0, inside=B))
    # (nobody has ever lived there; a lamp still comes on at dusk in some: the game lights the right-hand pane, js/landmarks.js, LM_PANES)
    xs = ((-0.24, 0.20), (-0.22, 0.27), (0.08, 0.26))[which - 1]
    for x in xs:
        K.box('pane', (x, -Y - 0.004, 0.185), (0.115, 0.010, 0.10), black, B)
        for a, b, c, d in ((0, 0.055, 0.135, 0.014), (0, -0.055, 0.135, 0.014), (-0.062, 0, 0.012, 0.11), (0.062, 0, 0.012, 0.11), (0, 0, 0.007, 0.10)):
            K.box('sash', (x + a, -Y - 0.010, 0.185 + b), (c, 0.014, d), frame, B)
    K.box('step', (dx, -Y - 0.10, 0.02), (0.24, 0.17, 0.05), K.stuff('step', '#87826f', 0.95, vary=0.4, dust=('#4c5a2c', 0.45)), B)
    porch = K.painted('porch', K.skin(0.36, 0.24, ppt=400, seed=150 + which, paint=roofc, panel=(0.12, 0.3), wear=0.5, rust=0.6, dirt=0.6, grime='#2f2b1c', top=0.0, metalled=0.3), 0.01, back=None)
    K.plate('porch', 0.34, 0.20, porch, Place(B([dx, -Y - 0.09, 0.285]), yaw=(3, -4, 2)[which - 1], roll=(16, 12, 24)[which - 1]), bend=0.008, ragged=0.03, seed=which, thick=0.012)
    for s in (-1, 1):
        K.tube('porch-post', B([[dx + 0.14 * s, -Y - 0.17, 0.0], [dx + 0.14 * s, -Y - 0.17, 0.25]]), 0.009, frame, 5)
    # the ground: worn at the step, weeds against the walls, a creeper up one corner
    d = np.maximum(np.abs(E.x) - X, np.abs(E.y - 0.02) - Y)
    E.own = smooth(0.24, 0.06, d + 0.12 * E.N(3, 4, 1))
    E.crumbs(0.6, 11)
    E.h = np.maximum(E.h, 0)
    E.tint('#4b4327', 0.6 * smooth(0.14, 0.0, d))
    E.lay('yard', soft=0.4)
    roots = []
    for x, y in R.uniform([-0.62, -0.58], [0.62, 0.50], (2600, 2)):
        q = max(abs(x) - X, abs(y - 0.02) - Y)
        if q > 0.012 and R.uniform() < 0.75 * math.exp(-(q / 0.075) ** 1.3) * (0.2 if abs(x - dx) < 0.14 and y < 0 else 1) * (1 if noise(np.array(x * 5), np.array(y * 5), seed=which) > -0.3 else 0.15):
            roots.append((x, y))
    K.blades('weeds', roots, K.stuff('weed', '#808080', 0.65, attr=True, vary=0.15, bump=0), GREENS + ['#8a8449'], (0.07, 0.19), 0.009, 0.5, 3, E.height)
    s = (1, -1, 1)[which - 1]
    vine = [tuple(B([s * (X - 0.22 * R.uniform() ** 1.6) + R.normal(0, 0.012), -Y - 0.02, R.uniform(0, 0.30) * R.uniform(0.4, 1)])) for _ in range(150)] \
        + [tuple(B([s * (X + 0.06 - 0.26 * q), -Y - 0.06 + 0.40 * R.uniform() ** 1.5, top + 0.02 - (top - Z) * (X + 0.06 - 0.26 * q) / X])) for q in R.uniform(0, 1, 120) ** 1.4]
    leaves_on('vine', vine, GREENS, (0.014, 0.028), 6 + which)
    return '#576a2d'


def town(small):
    """The ground of the first small houses' street, seen from straight above and laid flat (js lmGround grades it with the ground): thirty years of
    grass through the asphalt, slabs of the pavements heaved and lost, the paths to the doors half gone. The lawns are the game's own ground.
    small: the north side alone. Returns the picture (it has no blender in it)."""
    from scipy import ndimage
    n, Q = 1024, 1024 / 9
    x, y = np.meshgrid((np.arange(n) + 0.5) / Q - 4.5, (np.arange(n) + 0.5) / Q - 4.5)
    known = {}

    def N(f, o=4, k=0):
        if (f, o, k) not in known:
            known[f, o, k] = noise(x * f + 7, y * f + 3, 0.37 * k, seed=140 + k, octaves=o)
        return known[f, o, k]
    big, mid, fine = N(0.8, 4, 1), N(3, 4, 2), N(14, 4, 3)
    col, a, h = np.zeros((n, n, 3)), np.zeros((n, n)), np.zeros((n, n))

    def put(m, c, z):
        nonlocal col, a, h
        col, a, h = mix(col, c, m), np.maximum(a, m), h * (1 - m) + z * m
    # the lawns gone rough: only tufts of taller growth here and there, most of them along the road
    half = 3.4
    lawn = smooth(half + 0.1, half - 1.0, np.abs(y) + 0.8 * big) * smooth(4.4, 3.4, np.abs(x) + 0.7 * N(1.1, 3, 4)) * (y < 0.4 if small else 1)
    tuft = 0.5 + 0.5 * noise(x * 26, y * 13, seed=161, octaves=2)
    put(lawn * smooth(0.42, 0.95, 0.35 * big + 0.45 * mid + 0.6 * N(7, 3, 15) + 0.75 * smooth(1.5, 0.5, np.abs(y)) - 0.35) * smooth(0.30, 0.75, tuft + 0.2 * fine) * 0.42, lin('#4c6a2c') * (0.45 + 0.9 * tuft)[..., None], 0 * y)
    # the asphalt
    ends = smooth(0.30, 0.52, smooth(4.45, 3.25, np.abs(x) + 0.55 * N(1.7, 5, 5)) + 0.34 * N(6, 5, 16) + 0.12 * N(20, 3, 17)) * smooth(4.42, 4.30, np.abs(x) + 0.12 * N(6, 5, 16)) # (it goes to pieces over the last tile)
    road = smooth(0.375, 0.345, np.abs(y) + 0.05 * N(2.2, 5, 6)) * ends
    tar = lin('#6a675f') * (1 + 0.10 * big + 0.09 * mid + 0.07 * fine + 0.10 * N(45, 2, 7))[..., None]
    patch = smooth(0.02, 0, np.maximum(np.abs(x - 1.72) - 0.42, np.abs(y + 0.13) - 0.13) + 0.02 * mid) + smooth(0.02, 0, np.maximum(np.abs(x + 2.55) - 0.27, np.abs(y - 0.12) - 0.16) + 0.02 * mid)
    tar = mix(tar, lin('#4b4945') * (1 + 0.1 * fine)[..., None], np.clip(patch, 0, 1) * 0.8) # (mended once)
    dash = smooth(0.012, 0, np.abs(y) - 0.020) * smooth(0.02, 0, np.abs((x / 1.05 + 0.25) % 1 - 0.5) * 1.05 - 0.29)
    tar = mix(tar, lin('#b3a061'), dash * np.clip(0.62 + 0.9 * N(6, 5, 8), 0, 0.85)) # (its yellow line, worn)
    put(road, tar, 0.03 + 0.003 * big + 0.0010 * N(45, 2, 7))
    # the pavements and the paths: slabs, no two level, some gone
    def slabs(u, v, long, wide, seed, c='#8f8a7c', lose=0.12):
        """u along, v across from its middle"""
        i = np.floor(u / long).astype(int)
        R = np.random.default_rng(seed)
        T, Z, G = R.uniform(-1, 1, 64)[i % 64], R.uniform(0, 1, 64)[i % 64], R.uniform(0, 1, 64)[i % 64] < lose
        tip = (R.uniform(-1, 1, 64) ** 3 * 2.2)[i % 64] * (u / long - i - 0.5) + R.uniform(-1, 1, 64)[(i + 9) % 64] * v / wide * 0.6
        q = (R.uniform(-1, 1, 64) ** 3)[(i + 5) % 64] # (some have turned and slid a little out of line)
        u, v = u + 0.12 * q * v, v + 0.16 * q * (u - (i + 0.5) * long) + 0.022 * R.uniform(-1, 1, 64)[(i + 3) % 64]
        e = np.minimum(long / 2 - np.abs(u - (i + 0.5) * long), wide / 2 - np.abs(v)) # (how far in from its edge)
        m = smooth(0.004, 0.016, e - 0.018 * np.clip(N(5, 5, 9), 0, 1) - 0.05 * G)
        m = m * np.where(G, smooth(0.1, 0.5, N(4, 5, 10)), 1)
        put(m * ends, lin(c) * (1 + 0.10 * T + 0.12 * mid + 0.10 * fine + 0.08 * N(45, 2, 7))[..., None], 0.05 + 0.02 * Z + 0.02 * tip)
    side = (-1,) if small else (-1, 1)
    for s in (-1, 1):
        slabs(x + 9, y - s * 0.455, 0.36, 0.145, 3 + s, lose=0.24)
    for q in (-3, -1, 1, 3):
        for s in side:
            on = (np.abs(y) > 0.55) & (np.abs(y) < (1.52 if s < 0 else 1.42)) & (np.sign(y) == s)
            k = a.copy(), h.copy(), col.copy()
            slabs(np.abs(y) - 0.55 + 20, x - q - 0.03 * np.sin(y * 3 + q), 0.21, 0.17, 20 + q * 3 + s, '#868173', 0.16)
            a, h, col = np.where(on, a, k[0]), np.where(on, h, k[1]), np.where(on[..., None], col, k[2])
    # cracks, and the grass that has come up through everything
    web = np.abs(N(1.5, 5, 11) + 0.25 * N(6, 3, 12))
    web2 = np.abs(N(3.1, 4, 13) + 0.2 * N(11, 3, 14))
    crack = np.maximum(smooth(0.030, 0.008, web), 0.7 * smooth(0.026, 0.006, web2))
    gone = smooth(0.12, 0.30, crack * (0.45 + 0.55 * mid + 0.55 * big) + 0.55 * smooth(0.55, 1.1, big + 0.7 * mid + 0.3 * fine) + 0.30 * smooth(0.10, 0.0, np.abs(np.abs(y) - 0.366) + 0.05 * mid) * (mid + 0.6))
    built = np.maximum(road, (h > 0.045))
    gone = gone * built
    col = col * (1 - 0.62 * crack * (1 - gone) * built)[..., None]
    soil = smooth(0.0, 1.0, 0.7 * smooth(0.18, 0.36, np.abs(y)) + big * 0.8 + 0.5 * mid - 0.05) * road
    col = mix(col, lin('#5a5034') * (1 + 0.3 * fine)[..., None], 0.55 * soil * (np.abs(y) < 0.37)) # (earth blown in along the gutters)
    near = ndimage.gaussian_filter(gone, 4.5)
    col = col * (1 - 0.40 * np.clip(near * 1.6, 0, 1))[..., None]
    grass = smooth(0.15, 0.75, near + 0.35 * fine) * built # (tufts in the gaps, darker than the lawn, their tips light)
    blade = 0.5 + 0.5 * noise(x * 60 + 9 * mid, y * 26, seed=160, octaves=2)
    col = mix(col, lin('#3c5420') * (0.45 + 1.1 * blade)[..., None], grass)
    a = np.where(built > 0.02, a * (1 - 0.55 * gone), a)
    h = h + 0.022 * grass * blade - 0.010 * crack * (1 - gone) * built
    # the light: from the upper left, and every edge's little shadow to the lower right
    g = ndimage.gaussian_filter(h, 0.7) * Q
    lit = 1 + np.clip(1.1 * (np.gradient(g, axis=1) + np.gradient(g, axis=0)), -0.45, 0.35)
    fall = np.clip(ndimage.gaussian_filter(np.roll(np.roll(h, 3, 0), 3, 1), 1.6) - ndimage.gaussian_filter(h, 1), 0, 0.06) / 0.06
    col = col * (lit * (1 - 0.35 * fall))[..., None]
    shade = 0.40 * np.clip(ndimage.gaussian_filter(np.roll(np.roll((h > 0.045) * a, 4, 0), 4, 1), 2), 0, 1) # (and on the grass beside)
    A = np.maximum(a, shade * (1 - a))
    col = np.where((a > 0.02)[..., None], col * np.clip(a / np.maximum(A, 1e-3), 0, 1)[..., None], 0)
    A = np.where(np.minimum(4.5 - np.abs(x), 4.5 - np.abs(y)) < 0.02, 0, A)
    im = np.dstack([255 * K.eye(np.clip(col, 0, 1)), 255 * np.clip(A, 0, 1)]).round().astype(np.uint8)
    return Image.fromarray(im, 'RGBA')


PIECES = {'wreck-survey': survey, 'wreck-kestrel': kestrel, 'wreck-halvard': halvard, 'hull': hull}
for _k in (1, 2, 3):
    PIECES['shaft' + f'-{_k}' * (_k > 1)] = (lambda k: lambda: shaft(k))(_k)
    FRAMES['shaft' + f'-{_k}' * (_k > 1)] = FRAMES['shaft']
    PIECES[f'house-{_k}'] = (lambda k: lambda: house(k))(_k)
    FRAMES[f'house-{_k}'] = (1.7241, (0.5, 0.68), 256, 'jungle')
FLAT = {'town': lambda: town(False), 'town-s': lambda: town(True)} # (laid flat on the ground, by day only)
PIECES['sign'], PIECES['sign-glow'], FRAMES['sign-glow'] = sign, lambda: sign(True), FRAMES['sign']
for _w in DAMS:
    for _b in (0, 1):
        _n = f'dam-{_w}' + '-burst' * _b
        PIECES[_n] = (lambda w, b: lambda: dam(w, b))(_w, _b)
        FRAMES[_n] = (8, (0.5, 0.5), 768, None)
    PIECES[f'dam-pool-{_w}'] = (lambda w: lambda: pool(w))(_w)
    FRAMES[f'dam-pool-{_w}'] = (4, (0.5, 0.5), 288, None)
# the part of the picture that is kept (tiles from its middle: left, up, right, down)
CROP = {'dam-s': (-3.5, -1.5, 3.5, 1.75), 'dam-n': (-3.5, -1.75, 3.5, 1.5), 'dam-e': (-1.5, -4, 2.25, 3.5), 'dam-w': (-2.25, -4, 1.5, 3.5), 'dam-ne': (-3.25, -3, 3.25, 3.5), 'dam-nw': (-3.25, -3, 3.25, 3.5)}
CROP.update({'dam-pool-s': (-1.65, 0.30, 1.65, 1.55), 'dam-pool-n': (-1.65, -1.20, 1.65, 0.10), 'dam-pool-e': (0.10, -1.50, 1.50, 1.50), 'dam-pool-w': (-1.50, -1.50, -0.10, 1.50),
             'dam-pool-ne': (-0.60, -1.85, 2.0, 1.10), 'dam-pool-nw': (-2.0, -1.85, 0.60, 1.10)})


def main():
    out, names = sys.argv[1], (sys.argv[2].split(',') if len(sys.argv) > 2 else [*PIECES, *FLAT])
    hours = sys.argv[3].split(',') if len(sys.argv) > 3 and sys.argv[3] != 'quick' else ['day'] if 'quick' in sys.argv else list(K.HOURS)
    quick = 'quick' in sys.argv
    for n in names:
        if n in FLAT:
            os.makedirs(f'{out}/day', exist_ok=True)
            FLAT[n]().save(f'{out}/day/{n}.png')
            print(f'{n}: laid', flush=True)
            continue
        sc, an, px, _ = FRAMES[n]
        for h in hours:
            t = time.time()
            K.clean()
            K.HOUR = h
            ground = PIECES[n]()
            K.SOFT[0] = 4.5 if n.startswith(('house', 'sign')) and h in ('morning', 'evening') else 1.0
            K.light(h, ground or '#6a6050')
            K.eye_at(sc, an)
            t1 = time.time()
            part = CROP.get(n.replace('-burst', ''))
            K.PART[0] = part and [min(1, max(0, q / sc + 0.5 + (-0.01 if i < 2 else 0.01))) for i, q in enumerate(part)]
            im = K.shoot(px, int(os.environ.get('SAMPLES', 0)) or (14 if n.startswith('dam') else 24 if n.startswith('wreck') else 16), 1 if quick else 2)
            if n.replace('-burst', '') in CROP:
                k = px / sc
                a, b, c, d = CROP[n.replace('-burst', '')]
                im = im.crop(tuple(int(round(q * k + px / 2)) for q in (a, b, c, d)))
                way = n.split('-')[1]
                if way in DAMS:
                    A = np.array(im)
                    y, x = np.mgrid[0:A.shape[0], 0:A.shape[1]]
                    th = math.radians(DAMS[way][0])
                    v = np.abs(((x + 0.5) / k + a) * math.cos(th) - ((y + 0.5) / k + b) / SL * math.sin(th))
                    A[..., 3] = np.where(A[..., 3] < 236, A[..., 3] * smooth(REACH[way] + 0.10, REACH[way] - 0.30, v), A[..., 3]).astype(np.uint8) # (its shadow lets go at the ends, where crags stand)
                    im = Image.fromarray(A)
            if n.startswith(('house', 'shaft', 'sign')) and n != 'sign-glow' and h in ('morning', 'evening'): # (a low sun's shadow: violet, and gone before the picture ends)
                A = np.array(im, float)
                w = A.shape[1]
                u = (np.arange(w) + 0.5) / w
                shade = np.clip(1 - A[..., :3].max(-1) / 26, 0, 1) * (A[..., 3] < 236)
                A[..., 3] *= 1 - shade * (1 - (smooth(0.99, 0.77, u) if h == 'evening' else smooth(0.01, 0.23, u))[None])
                A[..., :3] += np.array([30, 14, 44]) * shade[..., None]
                im = Image.fromarray(np.clip(A, 0, 255).astype(np.uint8), 'RGBA')
            if n == 'sign-glow': # (light and nothing else, with a little halo round it)
                from scipy import ndimage
                A = np.array(im, float)
                L = A[..., :3].max(-1) / 255 * (A[..., 3] / 255)
                L = np.where(L > 0.03, L, 0)
                halo = np.maximum(L, 0.35 * ndimage.gaussian_filter(L, 2.5) + 0.30 * ndimage.gaussian_filter(L, 8))
                im = Image.fromarray(np.dstack([np.broadcast_to([255, 204, 132], A.shape[:2] + (3,)), 255 * np.clip(halo, 0, 1)]).astype(np.uint8), 'RGBA')
            os.makedirs(f'{out}/{h}', exist_ok=True)
            im.save(f'{out}/{h}/{n}.png')
            print(f'{n} {h}: built {t1 - t:.0f} s, shot {time.time() - t1:.0f} s', flush=True)


if __name__ == '__main__':
    main()

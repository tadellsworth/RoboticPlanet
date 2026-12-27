"""The space maps' neutral things (js/space.js, js/grave.js, js/orbital.js): stations, asteroids, wreckage, decks, the bridge controls.

    python space.py <outDir> <piece>-<look>[@0|@1] ... [quick]

piece: solar dock hulk ...; look: a b c; @0, @1: held, in that side's color."""
import math
import os
import sys
import time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as K
import spacekit as X
from kit import Place, mix, noise, smooth, lin, TAU

O = Place()
R0 = np.random.default_rng


class Look:
    """What a look is made of: its hull paint, metal, foil and lamps. held: a side's color, or None for a derelict."""
    def __init__(s, look, held):
        s.look, s.held = look, held
        s.old = held is None
        s.steel = K.stuff('steel', {'a': '#8d9094', 'b': '#50555b', 'c': '#a59a86'}[look], 0.42, 0.85, vary=.3, rust=.22 if s.old else 0)
        s.dark = K.stuff('dark', '#1d2024', 0.6, 0.5, vary=.4)
        s.black = K.stuff('black', '#0b0c0e', 0.75, 0.1)
        s.pale = K.stuff('pale', '#c9c6bc', 0.6, 0.05, vary=.22, rust=.12 if s.old else 0)
        s.accent = K.stuff('accent', {'a': '#c8642c', 'b': '#e0a21e', 'c': '#2f6f86'}[look], 0.55, 0.1, vary=.3, rust=.3 if s.old else 0.05)
        s.foil = X.foil('foil', '#d9a441' if look != 'b' else '#b87433')
        s.lit = X.glow('lit', held, 7) if held else X.glow('lit', '#ffb347', 5)
        s.strip = X.glow('strip', held, 4.5) if held else K.stuff('strip', '#2a2c2e', 0.5, 0.2)
        s.white = X.glow('white', '#fff1d8', 7) if held else X.glow('white', '#ffcf8a', 1.4)

    def hull(s, name, L, G, seed=0, paint=None, **k):
        P = {'a': '#d6d3c9', 'b': '#4c545d', 'c': '#d9cfb8'}[s.look]
        o = dict(paint=paint or P, panel=(0.23, 0.19), wear=.42 if s.old else .22, rust=.22 if s.old else .04, dirt=.55 if s.old else .25, grime='#3a352e', bare='#a2a5a8', seams=.75, line=.006, ppt=230)
        o.update(k)
        return K.painted(name, K.skin(L, G, seed=seed, **o), 0.012, back=(0.05, 0.05, 0.048))

    def once(s, name, *a, **k):
        if name not in s.__dict__.setdefault('kept', {}):
            s.kept[name] = s.hull(name, *a, **k)
        return s.kept[name]

    def cells(s, name, w, d, seed=0, **k):
        o = dict(dead=.10 if s.old else 0, seed=seed)
        o.update({'a': dict(base='#17356e'), 'b': dict(base='#2a2450', line='#c08a4a', cell=.13, back='#15100c', shine=.42), 'c': dict(base='#0f3d5c', line='#e0b860', cell=.09)}[s.look])
        o.update(k)
        return X.cells(name, w, d, **o)


# ------------------------------------------------------------------------------------------------- the solar array

def solar(q):
    if q.look == 'a':  # the long boom: eight blue wings on a lattice, a white drum in its middle
        X.truss('boom', (-1.42, 0, .06), (1.42, 0, .06), .17, q.steel, 16)
        X.can('core', .74, .235, q.hull('hull', .9, 1.5, 3), Place((0, 0, .10), yaw=90))
        X.bands('col', (-.27, -.05, .25), .235, q.steel, Place((0, 0, .10), yaw=90))
        X.bands('team', (.10,), .238, q.strip, Place((0, 0, .10), yaw=90), .05)
        X.can('node', .22, .17, q.foil, Place((0, 0, .36), pitch=90))
        i = 0
        for x in (-1.16, -.52, .52, 1.16):
            for s in (1, -1):
                i += 1
                torn = q.old and i in (4, 7)
                L = 1.02 if not torn else .60
                p = Place((x, s * (.14 + L / 2), .10), roll=(9 if not torn else 24 * s), yaw=(0 if not torn else 7))
                m = q.cells(f'c{i}', .50, L, seed=i, holes=[(.36, L - .02, .14), (.05, .5, .06)] if torn else ([(.12, .30, .055)] if q.old and i in (1, 6) else ()))
                X.panel(f'w{i}', .50, L, m, p, bend=.0 if not torn else .06, seed=i)
                K.tube(f'mast{i}', p([[0, -L / 2 - .1, -.02], [0, L / 2, -.02]]), .017, q.steel)
                K.tube(f'top{i}', p([[-.26, s * L / 2, 0], [.26, s * L / 2, 0]]), .014, q.pale)
                X.can(f'hub{i}', .16, .06, q.pale, Place((x, s * .13, .08), yaw=90), .02)
                if q.held:
                    X.balls(f'tl{i}', p([[0, s * L / 2, .03]]), .028, q.lit)
        for s in (1, -1):  # (radiators)
            X.panel(f'rad{s}', .20, .52, K.stuff(f'rad{s}', '#dcdad2', .5, vary=.12), Place((.24 * s, .0, .02), roll=0, yaw=0), n=6)
        K.lathe('dishb', [0, .02, .07], [0.005, .10, .17], q.pale, Place((-.10, -.34, .32), yaw=250, pitch=50))
        K.tube('dishp', [(-.05, -.18, .2), (-.09, -.31, .30)], .014, q.steel)
        X.greebles('g', 9, (.34, .5), [q.dark, q.pale, q.steel], Place((0, 0, .32)), 4, .03, .08, .05)
        X.balls('l', [(0, 0, .50), (1.45, 0, .08), (-1.45, 0, .08)], [.035, .022, .022], q.lit)
    elif q.look == 'b':  # a power works: one heavy frame, two great tilted banks, tanks and pipes between
        for s in (1, -1):
            p = Place((s * .86, 0, .12), pitch=s * -7)
            for i, y in enumerate((-.80, 0, .80)):
                torn = q.old and (s, i) == (1, 2)
                m = q.cells(f'c{s}{i}', 1.02, .72, seed=i + 5 * s + 9, holes=[(.80, .62, .30), (.30, .1, .08)] if torn else ([(.3, .4, .07)] if q.old and i == 0 else ()))
                X.panel(f'w{s}{i}', 1.02, .72, m, Place((0, y, .05), inside=p, roll=0 if not torn else 6), bend=0 if not torn else .07, seed=i, thick=.035)
                for e in (-.54, .54):
                    K.box(f'f{s}{i}{e}', (e, y, .04), (.05, .78, .09), q.dark, p)
            for y in (-1.2, -.4, .4, 1.2):
                K.box(f'fr{s}{y}', (0, y, .04), (1.13, .05, .10), q.dark if abs(y) < 1 else q.accent, p)
            for y in (-.55, .55):
                K.tube(f'arm{s}{y}', [(s * .12, y * .7, 0), (s * .5, y, .06)], .04, q.steel)
        X.slab('spine', (0, 0, .02), (.34, 2.5, .20), q.hull('sp', 1, 1, 6), None)
        X.can('core', .95, .26, q.hull('hull', 1.1, 1.6, 3), Place((0, 0, .20), yaw=90), .07)
        X.bands('col', (-.36, .0, .36), .26, q.accent, Place((0, 0, .20), yaw=90), .06, .02)
        X.bands('team', (-.18, .18), .262, q.strip, Place((0, 0, .20), yaw=90), .05)
        for y in (-.98, .98):
            X.balls(f'tank{y}', [(0, y, .22)], .19, q.pale, 4)
            K.lathe(f'tb{y}', [-.02, .02], [.2, .2], q.dark, Place((0, y, .22), pitch=90))
            K.tube(f'pipe{y}', [(.12, y * .8, .16), (.17, y * .62, .24), (.13, y * .45, .30)], .028, q.accent)
        X.greebles('g', 14, (.26, 1.9), [q.dark, q.steel, q.accent], Place((0, 0, .42)), 4, .03, .09, .06)
        X.balls('l', [(0, -.55, .47), (0, .55, .47), (1.42, 1.2, .02), (-1.42, -1.2, .05)], .032, q.lit)
    else:  # a flower: petals of teal and gold round a gilded bud
        n = 10
        for i in range(n):
            a = i / n * 360
            torn = q.old and i in (1, 6)
            if q.old and i == 7:
                continue
            p = Place((0, 0, .12), yaw=a, pitch=11 if not torn else -9)
            W, L = 70, 26
            u, v = np.meshgrid(np.linspace(0, 1, W), np.linspace(-1, 1, L), indexing='ij')
            half = .40 * np.sin(np.clip(u, 0, 1) ** .8 * math.pi * .86 + .20) ** .75
            ln = 1.10 if not torn else .62
            x, y = .30 + u * ln, v * half * (1 + (.16 * noise(u * 4, v * 4, seed=i) if torn else 0))
            z = .10 * u ** 2 - .05 * v * v + (.06 * noise(u * 3, v * 3, seed=i + 3) if torn else 0)
            m = q.cells(f'c{i}', 1.1, .8, seed=i, holes=[(.95, .3, .12), (.5, .62, .09)] if torn else ())
            K.mesh(f'pet{i}', p(np.stack([x, y, z], -1).reshape(-1, 3)), K.quads(W, L), m, uv=np.stack([u, .5 + v * half / .82], -1).reshape(-1, 2))
            for e in (-1, 1):
                k = 0 if e < 0 else L - 1
                K.tube(f'edge{i}{e}', p(np.stack([x[:, k], y[:, k], z[:, k]], -1)), .013, q.foil, 6)
            K.tube(f'rib{i}', p(np.stack([x[:, L // 2], y[:, L // 2], z[:, L // 2] + .012], -1)), .015, q.steel, 6)
            if q.held:
                X.balls(f'tip{i}', p([[.30 + ln, 0, .13]]), .026, q.lit)
        X.ring('collar', .34, .055, q.hull('col', 2.1, .35, 4), Place((0, 0, .14)))
        X.ring('teamr', .34, .018, q.strip, Place((0, 0, .20)))
        X.shell('bud', .27, q.foil, Place((0, 0, .22)), squash=.9)
        X.can('neck', .20, .13, q.hull('nk', .3, .9, 5), Place((0, 0, .50), pitch=90), .03)
        for i in range(6):
            K.tube(f'vein{i}', Place(yaw=i * 60)([[.27, 0, .22], [.21, 0, .39], [.11, 0, .46]]), .013, q.steel)
        K.tube('ant', [(0, 0, .55), (.02, .02, .95)], .010, q.steel)
        X.balls('l', [(0, 0, .62), (.02, .02, .96)], [.05, .024], q.lit)


# ------------------------------------------------------------------------------------------------- the dock

def dock(q):
    if q.look == 'a':  # the wheel: a panelled ring of modules, four spokes, four berths with clamps
        X.ring('wheel', 1.02, .15, q.hull('rh', 6.4, .95, 3), O, square=3.2)
        for i in range(12):
            a = i * 30 + 15
            p = Place(K.rot(a) @ np.array([1.02, 0, 0]), yaw=a + 90)
            X.bands(f'c{i}', (0,), .152, q.steel if i % 3 else q.foil, p, .05, .02)
        X.ring('team', .885, .016, q.strip, Place((0, 0, .10)))
        X.ring('team2', 1.10, .014, q.strip, Place((0, 0, .135)))
        X.can('hub', .42, .27, q.hull('hh', .5, 1.7, 5), Place((0, 0, .08), pitch=90), .06)
        X.can('hub2', .16, .17, q.foil, Place((0, 0, .34), pitch=90), .03)
        for i in range(4):
            a = 45 + i * 90
            p = Place(yaw=a)
            X.truss(f'sp{i}', p([.26, 0, .04]), p([.90, 0, 0]), .11, q.steel, 5, .012)
            K.tube(f'tun{i}', p([[.2, 0, .05], [.92, 0, .02]]), .045, q.pale, 16)
            gone = q.old and i == 3
            b = Place(p([1.36, 0, 0]), yaw=a, pitch=0) if not gone else Place(p([1.40, .10, -.05]), yaw=a + 28, roll=20)
            X.slab(f'bay{i}', (0, 0, -.03), (.34, .36, .09), q.hull(f'by{i}', .5, .5, 7 + i), b)
            for s in (1, -1):
                K.box(f'arm{i}{s}', (.03, .20 * s, .05), (.40, .05, .16), q.accent if not gone else q.dark, b)
                K.box(f'cl{i}{s}', (.20, .15 * s, .10), (.07, .10, .06), q.steel, b)
                X.balls(f'bl{i}{s}', b([[.24, .20 * s, .14]]), .024, q.lit if not q.old else (q.lit if i == 0 else q.black))
            X.greebles(f'bg{i}', 4, (.25, .24), [q.dark, q.steel], Place((0, 0, .015), inside=b), i, .03, .08, .04)
        X.greebles('hg', 8, (.3, .3), [q.dark, q.pale], Place((0, 0, .30)), 2, .03, .06, .05)
        X.balls('l', [(0, 0, .46)], .045, q.lit)
        K.lathe('dish', [0, .02, .06], [.005, .08, .14], q.pale, Place((.62, -.62, .30), yaw=300, pitch=55))
        K.tube('dp', [(.66, -.66, .1), (.63, -.63, .28)], .012, q.steel)
    elif q.look == 'b':  # a dry dock: an open cradle of heavy gantries over a lit berth
        H = q.hull('h', 1, 1, 3)
        for s in (1, -1):
            X.slab(f'rail{s}', (0, .82 * s, .06), (2.5, .30, .26), H, None)
            K.box(f'yel{s}', (0, .665 * s, .195), (2.3, .025, .03), q.accent)
            K.box(f'tm{s}', (0, .82 * s, .197), (2.0, .045, .02), q.strip)
            X.greebles(f'g{s}', 16, (2.3, .24), [q.dark, q.steel, q.accent], Place((0, .82 * s, .19)), 5 + s, .04, .12, .07)
            for x in (-.95, -.3, .35, 1.0):
                X.can(f'tk{s}{x}', .30, .085, q.pale if x != .35 else q.accent, Place((x, 1.03 * s, .05)), .03)
        for i, x in enumerate((-.98, -.05, .88)):
            broken = q.old and i == 2
            p = Place((x, 0, 0))
            for s in (1, -1):
                X.truss(f'leg{i}{s}', p([0, .80 * s, .18]), p([0, .74 * s, .60]), .14, q.steel, 3, .016)
            if not broken:
                X.truss(f'top{i}', p([0, -.80, .62]), p([0, .80, .62]), .16, q.accent, 9, .018, up=(1, 0, .2))
            else:
                X.truss(f'top{i}', p([0, -.80, .62]), p([.12, .15, .50]), .16, q.accent, 6, .018, up=(1, 0, .2), snap=1, seed=3)
            K.box(f'crab{i}', (0, (-.2, .3, -.45)[i], .56), (.22, .22, .12), q.dark, p)
            K.tube(f'hook{i}', p([[0, (-.2, .3, -.45)[i], .5], [0, (-.2, .3, -.45)[i], .22]]), .010, q.steel)
        X.slab('back', (-1.32, 0, .10), (.34, 1.75, .34), q.hull('bk', 1, 1, 8), None)
        X.slab('tower', (-1.34, .30, .42), (.26, .42, .34), q.hull('tw', .6, .6, 9), None)
        K.box('win', (-1.204, .30, .50), (.012, .36, .07), q.white)
        K.box('win2', (-1.34, .086, .50), (.18, .012, .06), q.white)
        for i in range(10):
            K.box(f'rung{i}', (-1.05 + i * .24, 0, -.06), (.045, 1.45, .05), q.dark)
        for y in (-.30, .30):
            K.tube(f'keel{y}', [(-1.15, y, -.05), (1.25, y, -.05)], .03, q.steel)
        X.balls('ll', [(-1.0 + i * .32, s * .60, .02) for i in range(7) for s in (1, -1) if not (q.old and (i * 2 + s) % 3)], .022, q.lit)
        X.balls('l', [(1.24, .82, .24), (1.24, -.82, .24), (-1.34, .30, .62)], .035, q.lit)
        K.tube('mast', [(-1.4, .4, .58), (-1.4, .4, 1.0)], .012, q.steel)
    else:  # a hex star: a gilded core, six pods on curved arms, thin rings between
        X.shell('core', .36, q.hull('ch', 2.2, 1.1, 3), Place((0, 0, .10)), squash=.72)
        X.ring('eq', .37, .04, q.foil, Place((0, 0, .10)))
        X.ring('crown', .20, .022, q.strip, Place((0, 0, .325)))
        X.shell('glass', .15, K.stuff('gl', '#0d2230', .08, .2, vary=0, spec=.8), Place((0, 0, .32)), squash=.7)
        for i in range(6):
            a = i * 60 + 30
            p = Place(yaw=a)
            gone = q.old and i == 4
            t = np.linspace(0, 1 if not gone else .55, 16)
            for s in (1, -1):
                K.tube(f'arm{i}{s}', p(np.stack([.34 + .72 * t, s * (.10 - .02 * t + .07 * np.sin(t * math.pi)), .06 + .06 * np.sin(t * math.pi)], -1)), .028, q.pale, 10)
            if gone:
                X.hang('loose', p([.75, 0, .1]), p([1.1, .2, -.1]), (0, .1, 0), .012, q.black)
                continue
            b = Place(p([1.18, 0, .06]), yaw=a)
            X.shell(f'pod{i}', .20, q.hull(f'ph{i}', 1.3, .65, 10 + i), b, squash=.75)
            X.ring(f'pr{i}', .205, .022, q.foil if i % 2 else q.accent, b)
            K.lathe(f'mouth{i}', [.12, .24, .24, .16], [.12, .13, .10, .09], q.steel, b, 32)
            K.lathe(f'mth{i}', [.165, .17], [.095, .0], q.white if not q.old or i == 0 else q.black, b, 32)
            X.ring(f'pt{i}', .09, .014, q.strip, Place((0, 0, .145), inside=b))
            X.balls(f'pl{i}', b([[0, 0, .165]]), .026, q.lit if not q.old or i in (0, 3) else q.black)
        X.ring('thin', .86, .022, q.foil, Place((0, 0, .02)), part=(0, 1) if not q.old else (.02, .70))
        X.ring('thin2', .92, .012, q.steel, Place((0, 0, .02)), part=(0, 1) if not q.old else (.0, .72))
        K.tube('ant', [(.05, .05, .4), (.09, .09, .85)], .010, q.steel)
        X.balls('l', [(.09, .09, .86), (0, 0, .43)], .03, q.lit)


# ------------------------------------------------------------------------------------------------- the wrecked station

def guts(q, name, x, place, r, seed, out=1):
    """What sticks out of a drum torn across at x: decks, pipes, bent ribs, hanging wire."""
    R = R0(seed)
    for i in range(3):
        z = (-.45 + .45 * i) * r
        w = 2 * math.sqrt(max(r * r - z * z, .01)) * .9
        K.plate(f'{name}d{i}', .34, w, q.dark, Place((x + out * R.uniform(-.06, .08), 0, z), inside=place), bend=.03, seed=seed + i, ragged=.5, thick=.02)
    for i in range(9):
        a, k = R.uniform(0, TAU), R.uniform(.3, .85) * r
        p = np.array([x - out * .1, k * math.cos(a), k * math.sin(a)])
        e = p + [out * R.uniform(.12, .38), *(R.normal(size=2) * .07)]
        K.tube(f'{name}p{i}', place([p, (p + e) / 2 + R.normal(size=3) * .015, e]), R.uniform(.010, .024), [q.accent, q.steel, q.foil][i % 3], 8)
    for i in range(3):
        a = R.uniform(0, TAU)
        X.hang(f'{name}h{i}', place([x, .6 * r * math.cos(a), .6 * r * math.sin(a)]), place([x + out * R.uniform(.25, .5), r * R.uniform(-1, 1), r * R.uniform(-.9, .4)]), (0, 0, -.12), .008, q.black, seed + i)


def half(q, name, L, r, place, seed, side, **k):
    """A drum torn open at one end (side 1: its right end)."""
    m = K.skin(L, TAU * r, seed=seed, broken=(None, L - .07) if side > 0 else (.07, None), **{**dict(paint={'a': '#d6d3c9', 'b': '#4c545d', 'c': '#d9cfb8'}[q.look], panel=(.22, .18), wear=.5, rust=.25, dirt=.6,
               grime='#3a352e', bare='#a2a5a8', seams=.75, line=.006, ragged=.10, ppt=230), **k})
    e = .10

    def form(u):
        x = (u - .5) * L
        t = u if side > 0 else 1 - u
        w = r * (smooth(-.02, e, t) ** .5 * .75 + .25) if q.look != 'c' else r * np.sqrt(np.clip(1 - np.clip(1 - t / .45, 0, 1) ** 2.2, .02, 1))
        return x, 0 * u, 0 * u, w, w, 2.0 if q.look != 'b' else 5.0
    K.hull(name, m, form, place, K.painted(name + 's', m, back=(.05, .05, .048)), nu=130, nv=120, dent=.015, curl=.10, seed=seed)
    K.ribs(name + 'r', form, place, np.linspace(.15, .93, 9) if side > 0 else np.linspace(.07, .85, 9), q.steel, inner=.95, wide=.022, deep=.03, stringers=9, run=(.2, .97) if side > 0 else (.03, .8), bent=.02, seed=seed)
    c = -side * (L / 2 - .02)
    X.can(name + 'e', .05, r * (.55 if q.look != 'c' else .22), q.steel, Place((c, 0, 0), inside=place), .02)


def debris(q, n, seed, spread, mats=None):
    R = R0(seed)
    for i in range(n):
        p = Place((R.normal() * spread[0], R.normal() * spread[1], R.uniform(-.25, .35)), *R.uniform(0, 360, 3))
        k = R.integers(3)
        s = R.uniform(.04, .16)
        m = (mats or [q.pale, q.steel, q.accent, q.dark])[i % 4]
        if k < 2:
            X.slab(f'db{i}', (0, 0, 0), (s * 1.3, s * .7, .018), m, p, .006)
        else:
            K.tube(f'db{i}', p([[-s, 0, 0], [0, .02, 0], [s, 0, 0]]), .009, q.steel, 6)


def hulk(q):
    if q.look == 'a':  # a white drum station snapped in two, one blue wing still on it
        l, r = Place((-.80, .10, .05), yaw=-8, roll=20), Place((.78, -.12, .05), yaw=11, roll=-15, pitch=4)
        half(q, 'L', 1.15, .36, l, 3, 1, marks=lambda a, S, T, W: mix(a, lin('#c8642c'), smooth(.01, 0, np.abs(S - .32) - .035) * .9))
        half(q, 'R', 1.10, .36, r, 7, -1)
        guts(q, 'gl', .50, l, .34, 3, 1)
        guts(q, 'gr', -.48, r, .34, 8, -1)
        X.bands('b', (-.30, .10), .362, q.steel, l, .04)
        X.bands('b2', (.02, .34), .362, q.foil, r, .06)
        p = Place((-.98, .80, .02), yaw=10, roll=14)
        X.panel('wing', .46, .80, q.cells('c', .46, .80, seed=4, holes=[(.40, .06, .12)]), p, seed=3)
        K.tube('wm', [l([-.25, .30, .05]), p([0, .38, 0])], .018, q.steel)
        p = Place((.95, -.86, .0), yaw=-14, roll=-20)
        X.panel('wing2', .46, .55, q.cells('c2', .46, .55, seed=9, holes=[(.10, .02, .2), (.4, .3, .06)]), p, bend=.05, seed=3)
        K.tube('wm2', [r([.15, -.30, .05]), p([0, .26, 0])], .018, q.steel)
        K.lathe('dish', [0, .02, .08], [.005, .12, .21], q.pale, Place(r([.32, .1, .46]), yaw=60, pitch=48))
        K.tube('dp', [r([.32, .1, .3]), r([.33, .1, .44])], .016, q.steel)
        X.greebles('g', 6, (.7, .2), [q.dark, q.pale], Place((-.1, 0, .345), inside=l), 3, .04, .1, .04)
        debris(q, 16, 5, (.55, .35))
        X.balls('l', [l([-.45, 0, .38])], .035, q.lit)
    elif q.look == 'b':  # a hauler's broken back: a dark box hull, its cargo cans floating out of it
        l, r = Place((-.86, .06, .05), yaw=5, roll=-8), Place((.86, -.04, .05), yaw=-9, roll=12)
        half(q, 'L', 1.05, .34, l, 3, 1, marks=lambda a, S, T, W: mix(a, lin('#e0a21e'), smooth(.01, 0, np.abs(S - .25) - .04) * .9))
        half(q, 'R', 1.05, .34, r, 9, -1)
        guts(q, 'gl', .46, l, .32, 3, 1)
        guts(q, 'gr', -.46, r, .32, 8, -1)
        if q.held: X.bands('tl', (.10,), .348, q.strip, l, .05); X.bands('tr', (.0,), .348, q.strip, r, .05)
        cans = ['#a8452c', '#3f6b7a', '#c79a2e', '#5d7046', '#8b8d8c', '#a8452c', '#3f6b7a']
        R = R0(6)
        for i, (x, y, z, a) in enumerate([(-.18, .05, .10, 12), (.12, -.20, .18, 70), (.06, .30, 0, -30), (-.35, -.52, .05, 40), (.42, .60, .1, 15), (-.10, .72, -.1, 80), (.20, -.70, 0, -12)]):
            p = Place((x, y, z), yaw=a, roll=R.uniform(-35, 35), pitch=R.uniform(-15, 15))
            m = K.stuff(f'can{i}', cans[i], .6, .2, vary=.3, rust=.3)
            K.box(f'can{i}', (0, 0, 0), (.36, .17, .17), m, p)
            for k in np.linspace(-.15, .15, 7):
                K.box(f'rb{i}{k:.2f}', (k, 0, 0), (.014, .185, .185), m, p)
            for e in (-.18, .18):
                K.box(f'ce{i}{e}', (e, 0, 0), (.02, .19, .19), q.dark, p)
        for s in (1, -1):
            X.can(f'eng{s}', .34, .13, q.hull(f'e{s}', .4, .8, 12), Place((-1.42, .06 + .2 * s, .08), yaw=5), .03)
            K.lathe(f'noz{s}', [0, .05, .16], [.06, .09, .14], q.black, Place((-1.58, .05 + .2 * s, .08), yaw=185))
        X.slab('bridge', (.30, 0, .36), (.34, .40, .18), q.hull('br', .6, .6, 15), r)
        K.box('bw', (.475, 0, .39), (.012, .34, .06), q.white, r)
        X.greebles('g', 10, (.6, .4), [q.dark, q.steel, q.accent], Place((-.1, 0, .33), inside=l), 3, .04, .12, .06)
        X.truss('jib', r([-.05, .1, .35]), r([-.40, .35, .62]), .09, q.accent, 6, .012, snap=1)
        debris(q, 18, 5, (.6, .4))
        X.balls('l', [r([.40, .2, .5])], .035, q.lit)
    else:  # a cracked globe on a broken stalk
        c = Place((.15, .05, .12), yaw=20, roll=-14)

        def gone(x, y, z):
            return (.62 * x - .35 * y + .62 * z + .20 * noise(x * 2.6, y * 2.6, z * 2.6, seed=4) > .60) | (noise(x * 3, y * 3, z * 3, seed=9) > 1.35)
        X.shell('globe', .74, q.hull('gh', 4.6, 2.3, 3, panel=(.30, .20), paint='#d9cfb8'), c, gone, 150, 300)
        X.shell('inner', .70, q.dark, c, lambda x, y, z: (.62 * x - .35 * y + .62 * z + .16 * noise(x * 3, y * 3, z * 3, seed=5) > .42), 90, 180)
        for i, z in enumerate((-.35, -.1, .15)):  # (its floors)
            r = math.sqrt(.68 ** 2 - z * z)
            t = np.linspace(0, TAU, 60)
            K.mesh(f'fl{i}', c(np.concatenate([np.stack([r * np.cos(t), r * np.sin(t), 0 * t + z], -1), [[0, 0, z]]])), np.stack([np.arange(59), np.arange(1, 60), np.full(59, 60)], -1), [q.pale, q.steel, q.accent][i], soft=False)
            X.greebles(f'fg{i}', 14, (.9, .9), [q.dark, q.accent, q.pale, q.foil], Place((.0, 0, z), inside=c), 20 + i, .05, .14, .12)
        for i in range(8):
            a = np.linspace(-.35 * math.pi, .5 * math.pi, 30)
            w = i / 8 * TAU
            K.tube(f'me{i}', c(np.stack([.735 * np.cos(a) * math.cos(w), .735 * np.cos(a) * math.sin(w), .735 * np.sin(a)], -1)), .013, q.steel, 6)
        X.ring('belt', .76, .045, q.foil, c, part=(.12, .86), square=3)
        X.ring('belt2', .80, .014, q.strip, c, part=(.15, .84))
        s = Place((-.98, .34, 0), yaw=160, roll=10)
        half(q, 'S', .80, .17, s, 8, -1)
        guts(q, 'gs', -.36, s, .16, 8, -1)
        X.can('tail', .16, .24, q.foil, Place((.44, 0, 0), inside=s), .04)
        for i in range(3):
            p = Place((-1.25, .42, 0), yaw=160 + 120 * i)
        p = Place((1.15, -.62, -.05), yaw=35, roll=25)
        K.plate('chunk', .55, .42, q.hull('ck', .6, .5, 30), p, bend=.16, seed=4, ragged=.35, thick=.03)
        debris(q, 20, 5, (.65, .42))
        X.balls('l', [c([-.2, -.3, .69])], .035, q.lit)


# ------------------------------------------------------------------------------------------------- asteroids (straight down: they turn as they drift)

def body(look, v, r=.9):
    """An asteroid's shape and colors: points, faces, colors, and where its hollows are."""
    V, F = X.ball(7)
    R = R0(100 * v + ord(look))
    N = V.copy()
    k = np.ones(len(V))
    hollow = np.zeros(len(V))
    if look == 'a':  # cratered, rounded, lopsided
        st = np.array([[1.12, .86, .8], [.96, 1.0, .8], [1.22, .70, .75]][v])
        k += .16 * noise(N[:, 0] * 1.1 + 9 * v, N[:, 1] * 1.1, N[:, 2] * 1.1, seed=v, octaves=2) + .05 * noise(*(N.T * 3.2), seed=v + 5, octaves=4)
        pit, rim = np.zeros(len(V)), np.zeros(len(V))
        for i in range(30):
            d = R.normal(size=3)
            d[2] = abs(d[2]) if i < 14 else d[2]
            d /= np.linalg.norm(d)
            w = R.uniform(.07, .16) if i > 4 else R.uniform(.22, .40)
            q = np.linalg.norm(N - d, axis=1) / w
            pit = np.minimum(pit * smooth(.7, 1.1, q), -.62 * w * np.clip(1 - q * q, 0, 1) ** .6)  # (a new crater wipes the ground it lands on)
            rim = np.maximum(rim * smooth(.7, 1.1, q), .17 * w * np.exp(-((q - 1.06) / .15) ** 2))
            hollow = np.maximum(hollow, smooth(1.0, .55, q))
        k += pit + rim
        c = mix(lin('#7d746c'), lin('#a39a8e'), smooth(-.5, 1, noise(*(N.T * 2), seed=v + 2)))
        c = mix(c, lin('#5a524c'), hollow * .55)
    elif look == 'b':  # a splinter of the same dark crag as the floating islands: struck flat, bedded, sharp
        st = np.array([[1.15, .72, .75], [.92, .95, .8], [1.16, .62, .7]][v])
        V = V * 1.3
        for i in range(17):
            d = R.normal(size=3)
            d /= np.linalg.norm(d)
            V = V - np.maximum(V @ d - R.uniform(.62, .92), 0)[:, None] * d
        bed = np.array([.35, .5, .75])
        q = V @ (bed / np.linalg.norm(bed))
        s = q * 5.5 + .5 * noise(*(V.T * 1.5), seed=v)
        k = 1 - .055 * smooth(.34, .5, np.abs(s % 1 - .5)) + .035 * noise(*(V.T * 4), seed=v + 3, octaves=5) - .04 * smooth(.5, 1.1, noise(*(V.T * 2.2), seed=v + 8))
        hollow = smooth(.30, .5, np.abs(s % 1 - .5))
        c = mix(lin('#4a4d54'), lin('#7f838a'), smooth(-.6, .8, noise(V[:, 0] * 2, V[:, 1] * 2, np.floor(s) * 3.7, seed=v)))
        c = mix(c, lin('#26282d'), hollow * .6)
    N = V if look == 'b' else N * k[:, None]
    P = (N * k[:, None] if look == 'b' else N) * st * r
    return P, F, np.asarray(c), hollow


def spots(P, F, n, seed, top=.0, apart=.22):
    """Places on the upper side of a rock, kept apart, with the way they face."""
    R = R0(seed)
    a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
    N = np.cross(b - a, c - a)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    if ((a * N).sum(1)).mean() < 0:
        N = -N
    out = []
    for i in R.permutation(len(F)):
        if N[i, 2] > top and all(np.linalg.norm(a[i] - p) > apart for p, _ in out):
            out.append((a[i], N[i]))
            if len(out) >= n:
                break
    return out


def rock(kind, v):
    def draw(q):
        look = q.look
        ore, oreB = K.stuff('ore', '#d9692a', .34, .55, vary=.5, grain=20, bump=.012), X.gem('oreB', '#ff8a2c', '#ffc27a', .55, .2)
        gem, gemB = X.gem('gem', '#6b34e8', '#c7a6ff', .42), X.gem('gemB', '#8f5bff', '#e6d6ff', .75)
        stone = X.stone_mat('stone', 7 if look != 'b' else 9)

        def clump(p, n, size, seed, m, m2, spread=.55):
            R = R0(seed)
            it, it2 = [], []
            for i in range(R.integers(5, 9)):
                d = n + R.normal(size=3) * spread
                L = size * R.uniform(.45, 1.1) * (1.35 if i == 0 else 1)
                (it if i % 3 else it2).append((p - n * .04 + R.normal(size=3) * size * .16, d if i else n + R.normal(size=3) * .15, L, L * R.uniform(.14, .22)))
            X.prisms(f'g{seed}', it, m, seed)
            X.prisms(f'h{seed}', it2, m2, seed + 1)
        if look != 'c':
            P, F, c, hollow = body(look, v)
            if kind == 'ore':
                w = noise(*(P.T * 1.7), seed=v + 20, octaves=3)
                e = np.abs(noise(*(P.T * 1.5), seed=v + 31, octaves=4))
                vein = smooth(.12, .045, e) * smooth(-.7, .1, w)
                c = c * .60
                c = mix(c, mix(lin('#e0702a'), lin('#ffa04a'), smooth(-.4, .8, noise(*(P.T * 9), seed=3))), vein)
                P = P * (1 + .035 * vein[:, None] * (1 + .8 * noise(*(P.T * 12), seed=5))[:, None])
            if kind == 'crystal':
                c = mix(c * .72, lin('#6a56a8'), (.40 * smooth(0, 1, noise(*(P.T * 1.6), seed=v + 4))))
            K.mesh('rock', P, F, stone, col=np.clip(c, 0, 1), soft=look == 'a')
            if kind == 'ore':
                S = spots(P, F, 9, v + 3, .1, .30)
                K.quarry('lumps', [(*(p + n * .01), R0(i).uniform(.07, .15)) for i, (p, n) in enumerate(S)], K.rubble('orr', '#d06a2c', 30), seed=v)
                for i, (p, n) in enumerate(S[:4]):
                    clump(p, n, .20, 40 + i, oreB, ore, .5)
            if kind == 'crystal':
                for i, (p, n) in enumerate(spots(P, F, 6, v + 3, .25, .42)):
                    clump(p, n, (.52, .44, .34, .30, .26, .22)[i], 60 + i + 10 * v, gem, gemB)
        else:  # a flock of rubble that holds together, its small stones never quite touching
            R = R0(50 + v)
            big = [(0, 0, 0, .44)] + [(*(np.array([math.cos(a), math.sin(a), R.uniform(-.5, .5)]) * [.60 + .1 * v, .50, .5] * R.uniform(.85, 1.1)), R.uniform(.17, .32)) for a in np.linspace(0, TAU, 7 + v)[:-1] + R.uniform(0, 1)]
            small = [(*(np.array([math.cos(a), math.sin(a), R.uniform(-.3, .3)]) * R.uniform(.55, 1.02)), R.uniform(.022, .085)) for a in R.uniform(0, TAU, 34)]
            col = {'plain': '#8b7f72', 'ore': '#5a4a42', 'crystal': '#6d6780'}[kind]
            K.quarry('big', big, K.rubble('rb', col, 13), seed=v, detail=5, cuts=16)
            K.quarry('small', small, K.rubble('rs', col, 20), seed=v + 1, detail=3)
            X.balls('dust', [(*(np.array([math.cos(a), math.sin(a), 0]) * R.uniform(.5, 1.05)),) for a in R.uniform(0, TAU, 60)], R.uniform(.006, .014, 60), K.stuff('dust', col, .9), 1)
            for i, b in enumerate(big):
                b = np.array(b)
                n = np.array([b[0] * .8, b[1] * .8, .75])
                n /= np.linalg.norm(n)
                if kind == 'crystal' and i < 6:
                    clump(b[:3] + n * b[3] * .72, n, b[3] * 1.05, 70 + i, gem, gemB, .45)
                if kind == 'ore' and i < 7:
                    K.quarry(f'o{i}', [(*(b[:3] + (n + R.normal(size=3) * .5) * b[3] * .72), b[3] * R.uniform(.25, .45)) for _ in range(4)], K.rubble(f'or{i}', '#dd6f2c', 30), seed=i, detail=3)
                    clump(b[:3] + n * b[3] * .7, n, b[3] * .55, 80 + i, oreB, ore)
    return draw


# ------------------------------------------------------------------------------------------------- The Graveyard's wreckage

def torn(q, name, w, d, place, seed=0, curve=0.0, paint=None, holes=0, thick=.025, mat=None):
    """A piece of hull plate, broken off along its seams: straight sides, one or two of them ragged, bent round x by `curve`."""
    R = R0(seed)
    n = 70
    s, u = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, n), indexing='ij')
    if mat is None:
        ppt = 230
        S, T = np.meshgrid((np.arange(int(w * ppt)) + .5) / ppt, (np.arange(int(d * ppt)) + .5) / ppt)
        o = dict(paint=paint or {'a': '#d6d3c9', 'b': '#4c545d', 'c': '#d9cfb8'}[q.look], panel=(.19, .16), wear=.5, rust=.28, dirt=.6, grime='#3a352e', bare='#a2a5a8', seams=.8, line=.006, ppt=ppt, ragged=.05, soot=.8)
        hs = [(x, x + R.uniform(.05, .13), y, y + R.uniform(.05, .13)) for x, y in zip(R.uniform(.1, .8, holes) * w, R.uniform(.1, .8, holes) * d)]
        m = K.skin(w, d, seed=seed, holes=hs, broken=(.05, w - .05), **o)
        jag = np.minimum(T, d - T) - .03 + .03 * noise(S * 8, T * 0 + seed, octaves=3) + .02 * np.sign(np.sin(S * 33 + seed))
        m['alpha'] = m['alpha'] * (jag > 0)
        k = max(1, 0)
        mat = K.painted(name, m, .012, back=(.045, .044, .042), wrap=False)
    x = s * w / 2
    if abs(curve) > 1e-3:
        r = d / curve
        y, z = r * np.sin(u * curve / 2), r * np.cos(u * curve / 2) - r
    else:
        y, z = u * d / 2, 0 * u
    z = z + .03 * noise(s * 1.4 + seed, u * 1.4, octaves=2) * (.3 + np.abs(s) ** 2) + .05 * np.clip(np.abs(s) - .7, 0, 1) * noise(u * 5, seed)
    U = np.stack([(s + 1) / 2, (u + 1) / 2], -1).reshape(-1, 2)
    K.mesh(name, place(np.stack([x, y, z], -1).reshape(-1, 3)), K.quads(n, n), mat, uv=U)
    for i, e in enumerate(np.linspace(-.8, .8, max(3, int(w / .13)))):  # (its frames, behind, some ends showing)
        k = int((e + 1) / 2 * (n - 1))
        P = np.stack([x[k], y[k] * (1 + .05 * ((i * 7) % 3 - .6)), z[k] - thick], -1)
        K.tube(f'{name}f{i}', place(P), .012, q.steel, 5)


def crates(q, name, spots_, cols, size=(.42, .24, .24), inside=None):
    for i, (x, y, z, a, tip) in enumerate(spots_):
        w = Place((x, y, z), yaw=a, roll=tip, inside=inside)
        m = K.stuff(f'{name}{i}', cols[i % len(cols)], .6, .2, vary=.35, rust=.3)
        a_, b_, c_ = size
        K.box(f'{name}{i}', (0, 0, 0), (a_, b_, c_), m, w)
        for k in np.linspace(-a_ * .4, a_ * .4, 8):
            K.box(f'{name}r{i}{k:.2f}', (k, 0, 0), (.016, b_ + .016, c_ + .016), m, w)
        for e in (-a_ / 2, a_ / 2):
            K.box(f'{name}e{i}{e}', (e, 0, 0), (.022, b_ + .025, c_ + .025), q.dark, w)


def bell(q, name, place, r=.40):
    K.lathe(name, np.array([0, .06, .18, .34, .46, .44, .30, .05]) * r / .4, np.array([.16, .19, .28, .37, .40, .385, .30, .10]) * r / .4, K.stuff(name, '#4a4038', .45, .85, vary=.5, rust=.2), place, 64)
    K.lathe(name + 't', [.05, .06], [.12 * r / .4, 0], K.stuff(name + 's', '#120d0a', .9), place)


def salvage(v):
    def draw(q):
        p = Place((0, 0, 0), yaw=[{'a': 6, 'b': -6, 'c': 14}, {'a': 5, 'b': 18, 'c': -8}][v][q.look])
        if v == 0 and q.look == 'a':  # an engine, torn out with the hull that was round it
            X.can('core', .75, .30, q.hull('ec', .9, 1.9, 4), Place((.08, 0, 0), inside=p), .05)
            X.bands('b', (-.18, .08, .30), .30, q.steel, p, .05, .025)
            bell(q, 'noz', Place((-.26, 0, 0), yaw=180, inside=p))
            for i in range(9):
                a = i / 9 * TAU
                K.tube(f'pp{i}', p([[.38, .34 * math.cos(a), .34 * math.sin(a)], [-.02, .36 * math.cos(a + .12), .36 * math.sin(a + .12)], [-.32, .24 * math.cos(a), .24 * math.sin(a)]]), .017, [q.accent, q.steel, q.foil][i % 3], 8)
            torn(q, 'sk0', .80, .46, Place((.16, .47, .02), roll=-38, yaw=4, inside=p), 3, .8)
            torn(q, 'sk1', .62, .40, Place((.22, -.47, .0), roll=40, yaw=-7, inside=p), 5, .8, holes=1)
            guts(q, 'g', .44, p, .28, 4, 1)
            X.greebles('gr', 6, (.4, .2), [q.dark, q.accent, q.steel], Place((.08, 0, .30), inside=p), 3, .04, .1, .06)
        elif v == 0 and q.look == 'b':  # a warship's engine block: a dark box, two bells, its armor hanging off
            X.slab('blk', (.12, 0, 0), (.78, .82, .44), q.hull('bk', 1, 1, 4), p, .05)
            for s in (1, -1):
                bell(q, f'nz{s}', Place((-.26, .21 * s, .02), yaw=180, inside=p), .24)
                K.tube(f'pi{s}', p([[.45, .30 * s, .24], [.2, .30 * s, .27], [-.1, .26 * s, .27], [-.24, .21 * s, .18]]), .035, q.accent, 10)
                X.can(f'tk{s}', .52, .09, q.steel, Place((.16, .50 * s, .05), inside=p), .03)
            for x in (-.12, .12, .36):
                X.slab(f'rb{x}', (x, 0, .02), (.06, .90, .50), q.dark, p, .02)
            X.greebles('gr', 14, (.6, .5), [q.dark, q.accent, q.steel], Place((.12, 0, .22), inside=p), 3, .04, .12, .08)
            guts(q, 'g', .50, p, .30, 4, 1)
            torn(q, 'sk0', .6, .36, Place((.30, -.68, .05), roll=24, yaw=-15, inside=p), 6, .2, holes=1)
        elif v == 0:  # four gilded fuel globes in a broken cage
            for i, (x, y) in enumerate([(-.24, .24), (.26, .22), (-.22, -.25), (.27, -.24)]):
                X.shell(f'gb{i}', .235, q.foil if i % 3 else q.hull('gh', 1.5, .75, 5), Place((x, y, 0), yaw=40 * i, inside=p), (lambda a, b, c: .7 * a + .7 * c + .3 * noise(a * 3, b * 3, c * 3, seed=2) > .72) if i == 1 else None)
                X.ring(f'gr{i}', .24, .018, q.steel, Place((x, y, 0), inside=p))
            for z in (.24, -.22):
                for y in (-.5, .5):
                    K.tube(f'bx{z}{y}', p([[-.52, y, z], [.45 + .15 * (y > 0), y, z], [.62, y * .9, z + .1]]), .024, q.accent, 8)
                for x in (-.5, .02, .52):
                    K.tube(f'by{z}{x}', p([[x, -.52, z], [x, .52, z]]), .024, q.steel, 8)
            for x in (-.5, .52):
                for y in (-.5, .5):
                    K.tube(f'bz{x}{y}', p([[x, y, -.24], [x, y, .26]]), .024, q.steel, 8)
            X.slab('mn', (0, 0, .26), (.26, .20, .10), q.hull('mf', 1, 1, 6), p, .02)
            for i in range(4):
                a = 45 + 90 * i
                K.tube(f'pp{i}', Place(yaw=a, inside=p)([[.08, 0, .27], [.2, 0, .30], [.32, 0, .22]]), .022, q.accent, 8)
            torn(q, 'sk0', .55, .42, Place((.55, -.62, -.05), roll=-20, yaw=25, inside=p), 6, .5, holes=1)
        elif q.look == 'a':  # a hold with its cargo strapped in, its deck and sides torn off
            torn(q, 'dk', 1.5, 1.0, Place((0, 0, -.16), inside=p), 2, 0, paint='#8b8a84', holes=2)
            torn(q, 'sd', 1.30, .50, Place((.03, .56, .02), roll=52, inside=p), 5, .5, holes=1)
            torn(q, 's2', .85, .42, Place((-.25, -.56, -.02), roll=-50, inside=p), 7, .5)
            crates(q, 'cn', [(-.38, .17, 0, 0, 0), (-.36, -.13, 0, 4, 0), (.10, .15, 0, -3, 0), (.12, -.16, 0, 2, 0), (.56, .06, .04, 24, 18)], ['#b4632f', '#c9c6bc', '#3f6b7a'], inside=p)
            for x in (-.30, .14):
                K.tube(f'st{x}', p([[x, -.34, -.1], [x, -.29, .13], [x, .30, .135], [x, .36, -.08]]), .012, q.accent)
        elif q.look == 'b':  # a gun turret blown off its ring, its barrels still in it
            X.can('ring', .12, .50, q.hull('rg', 1, 3.1, 4), Place((-.12, 0, -.12), pitch=90, inside=p), .03)
            for i in range(20):
                a = i / 20 * TAU
                K.box(f'th{i}', (0, 0, 0), (.05, .05, .08), q.steel, Place((-.12 + .50 * math.cos(a), .50 * math.sin(a), -.12), yaw=math.degrees(a), inside=p))
            X.slab('hs', (-.14, 0, .08), (.66, .62, .28), q.hull('hs', 1, 1, 6), p, .09)
            X.slab('ht', (-.20, 0, .24), (.42, .40, .10), q.hull('ht', 1, 1, 7), p, .04)
            for s in (1, -1):
                K.lathe(f'br{s}', [0, .05, .06, .30, .31, .72 - .24 * (s > 0), .73 - .24 * (s > 0), .80 - .24 * (s > 0)], [.075, .075, .062, .058, .045, .042, .058, .056], q.dark, Place((.18, .15 * s, .09), yaw=0 if s < 0 else 9, inside=p), 20)
            guts(q, 'g', -.42, p, .24, 4, -1)
            X.greebles('gr', 7, (.35, .4), [q.dark, q.accent, q.steel], Place((-.2, 0, .29), inside=p), 3, .03, .09, .05)
            for i in range(6):
                K.box(f'hz{i}', (.02 + .04 * i, -.27, .222), (.018, .05, .006), q.accent, p)
            torn(q, 'sk0', .52, .36, Place((-.42, .66, 0), roll=-18, yaw=20, inside=p), 6, .2, holes=1)
        else:  # a slice of a living ring: three rooms, their floors open to the sky
            R, r = .95, .30
            X.ring('wh', R, r, q.hull('wh', 2.6, 1.9, 4, holes=[(.5, 1.0, .25, .80), (1.5, 2.0, .3, .75)]), Place((-.10, -.95, 0), inside=p), part=(.13, .37), n=140, square=2.6)
            for i, u in enumerate((.135, .21, .29, .365)):
                a = u * TAU
                b = Place((-.10 + R * math.cos(a), -.95 + R * math.sin(a), 0), yaw=math.degrees(a) + 90, inside=p)
                K.lathe(f'cl{i}', [-.03, -.03, .03, .03], [r - .02, r + .02, r + .02, r - .02], q.foil if i % 2 else q.steel, b, 40)
            for i, u in enumerate((.17, .25, .33)):
                a = u * TAU
                b = Place((-.10 + R * math.cos(a), -.95 + R * math.sin(a), -.05), yaw=math.degrees(a) + 90, inside=p)
                X.greebles(f'rm{i}', 10, (.30, .30), [q.accent, q.dark, q.pale, q.foil], b, i, .04, .12, .16)
            K.tube('sp', p([[-.1, -.60, 0], [-.1, -.02, 0]]), .06, q.pale, 12)
            X.can('nd', .16, .13, q.foil, Place((-.1, -.62, 0), yaw=90, inside=p), .03)
        debris(q, 6, 9 + v, (.5, .45))
        X.balls('l', [p([-.35, -.25, .16]) if v else p([.30, .1, .36])], .035, q.lit)
    return draw


def junk(q):
    """A drifting cloud of broken pieces: each look's own scrap."""
    R = R0({'a': 12, 'b': 21, 'c': 33}[q.look])
    G = [(0, 0)]
    while len(G) < 15:  # (none on top of another)
        a, d = R.uniform(0, TAU), 1.15 * math.sqrt(R.uniform())
        c = (d * math.cos(a), d * math.sin(a))
        if min(math.hypot(c[0] - x, c[1] - y) for x, y in G) > .36:
            G.append(c)
    for i, (x, y) in enumerate(G):
        p = Place((x, y, R.uniform(-.3, .3)), R.uniform(0, 360), R.uniform(-45, 45), R.uniform(-45, 45))
        s = R.uniform(.26, .42)
        k = i % 5
        if k in (0, 3):
            torn(q, f'j{i}', s * 1.25, s, p, i + 1, {'a': .8, 'b': 0, 'c': 1.4}[q.look], holes=i % 2)
        elif k == 1:
            X.truss(f'j{i}', p([-s, 0, 0]), p([s, 0, 0]), .10, q.accent if q.look == 'b' else q.steel, 6, .012, snap=.5, seed=i)
        elif k == 2:
            if q.look == 'a':
                X.panel(f'j{i}', s * 1.3, s * .8, q.cells(f'jc{i}', .5, .3, seed=i, holes=[(.46, .03, .12)]), p, bend=.02, seed=i)
            elif q.look == 'b':
                crates(q, f'jc{i}', [(0, 0, 0, 0, 0)], ['#a8452c', '#c79a2e', '#3f6b7a'][i // 5:], (.36, .19, .19), p)
            else:
                X.shell(f'j{i}', s * .5, q.foil, p, lambda a, b, c: a + .4 * noise(a * 3, b * 3, c * 3, seed=i) > .25)
        else:
            X.can(f'j{i}', s, s * .28, [q.pale, q.accent, q.steel][i % 3], p, .02)
    debris(q, 16, 4, (.62, .55))
    X.balls('l', [(.1, .1, .1)], .025, q.lit)


def pile(v):
    """A heap of wreckage standing on a deck (one tile)."""
    def draw(q):
        R = R0(30 + v)
        if q.look == 'a':  # a piece of a white drum hull, stood on its broken edge, plates leaning on it
            p = Place((-.04, .10, .16), yaw=(12, -30, 60)[v], pitch=(10, -8, 6)[v], roll=20)
            half(q, 'dr', .62, .24, p, 5 + v, 1)
            guts(q, 'gg', .27, p, .22, 6 + v, 1)
            X.bands('b', (-.12,), .242, q.steel if v else q.foil, p, .05)
        elif q.look == 'b':  # girders and dark armor, cargo cans crushed under them
            crates(q, 'cn', [(-.20, .08, .10, 20 + 40 * v, 0), (.16, .18, .11, -35 + 30 * v, 8), (.05, .02, .27, 70 + 20 * v, -12)], (['#a8452c', '#c79a2e', '#3f6b7a', '#5d7046'] * 3)[v:], (.36, .19, .19))
            X.truss('t1', (-.42, -.22, .06), (.34, .26, .46), .11, q.accent, 7, .014, snap=.4, seed=v)
            X.truss('t2', (.42, -.10 + .1 * v, .06), (-.24, .30, .34), .10, q.steel, 6, .013, snap=.4, seed=v + 5)
        else:  # a cracked globe lying in its own shards
            n = np.array([[.5, -.4, .7], [-.6, -.3, .7], [.1, -.8, .6]][v])
            p = Place((0, .08, .20))
            X.shell('gb', .29, q.hull('gb', 1.8, .9, 5 + v), p, lambda a, b, c: a * n[0] + b * n[1] + c * n[2] + .18 * noise(a * 3, b * 3, c * 3, seed=v) > .45)
            X.shell('gi', .26, q.dark, p, lambda a, b, c: a * n[0] + b * n[1] + c * n[2] > .30)
            X.greebles('gf', 8, (.3, .3), [q.accent, q.foil, q.pale], Place((0, .08, .20)), v, .04, .1, .12)
            X.ring('be', .295, .022, q.foil, p, part=(.1, .8))
        for i in range(4):
            a = -.5 - i * .75 + v * .5
            p = Place((.30 * math.cos(a), .06 + .28 * math.sin(a), .07 + .03 * i), yaw=math.degrees(a) + R.uniform(50, 130), pitch=R.uniform(-15, 15), roll=R.uniform(10, 34) * R.choice([-1, 1]))
            torn(q, f'w{i}', R.uniform(.28, .42), R.uniform(.20, .28), p, 10 * v + i, .7 if q.look != 'b' else 0, holes=i % 2, thick=.02)
        for i in range(5):
            a = R.uniform(0, TAU)
            e = np.array([math.cos(a) * .44, math.sin(a) * .40, .05])
            K.tube(f'p{i}', [e * .1 + [0, 0, .2], e * .6 + [0, 0, .15 + R.uniform(-.05, .08)], e], R.uniform(.010, .018), [q.steel, q.foil, q.accent][i % 3], 7)
        K.quarry('bits', [(R.normal() * .22, R.normal() * .20, .02, R.uniform(.015, .04)) for _ in range(30)], K.rubble('bt', '#5a5b5c', 30), seed=v, detail=2)
        X.balls('l', [(.02, .05, .44)], .018, q.lit)
    return draw


def arb(q):
    """The Arbiter's relay: what everyone fights over. A great dish on a long broken body."""
    y0 = .05
    if q.look == 'a':
        p = Place((-.55, y0, .42))
        X.can('body', 2.3, .44, q.hull('ab', 2.4, 2.8, 4, marks=lambda a, S, T, W: mix(mix(a, lin('#c8642c'), smooth(.012, 0, np.abs(S - .5) - .05) * .9), lin('#33383d'), W('ARBITER', (1.35, .70), .20, gap=.08) * .85)), p, .10)
        X.bands('c', (-.95, -.4, .15, .7), .44, q.steel, p, .06, .03)
        X.bands('t', (-.68, .42), .445, q.strip, p, .05, .01)
        X.bands('f', (.95,), .43, q.foil, p, .16, .02)
        d = Place((1.25, y0, .95), yaw=-62, pitch=62)
        R = 1.0
    elif q.look == 'b':
        p = Place((-.6, y0, .40))
        X.slab('body', (0, 0, 0), (2.4, .92, .62), q.hull('ab', 1, 1, 4), p, .08)
        for x in (-.95, -.35, .25, .85):
            X.slab(f'rib{x}', (x, 0, 0), (.12, 1.06, .74), q.hull(f'rb{x}', 1, 1, 14), p, .04)
        for s in (1, -1):
            K.box(f't{s}', (0, .30 * s, .315), (2.1, .05, .02), q.strip, p)
            X.can(f'tk{s}', .9, .14, q.accent, Place((-.35, .62 * s, -.02), inside=p), .05)
        d = Place((1.25, y0, .98), yaw=-55, pitch=66)
        R = 1.05
    else:
        p = Place((-.6, y0, .55))
        X.shell('b0', .62, q.hull('ab', 3.8, 1.9, 4), Place((0, y0, .55)).__class__((-.45, y0, .52)), squash=.8)
        X.ring('eq', .63, .07, q.foil, Place((-.45, y0, .52)))
        X.ring('eqt', .69, .022, q.strip, Place((-.45, y0, .56)))
        X.can('tail', .9, .26, q.hull('tl', 1, 1.7, 6), Place((-1.30, y0, .45)), .05)
        X.bands('tb', (-.25, .1), .26, q.accent, Place((-1.30, y0, .45)), .07, .03)
        X.shell('gl', .24, K.stuff('gl', '#0d2230', .08, .2, vary=0, spec=.8), Place((-.45, y0, .93)), squash=.7)
        d = Place((1.10, y0, 1.0), yaw=-60, pitch=60)
        R = 1.05
    # the dish: panels, a torn gap in it while it is derelict, its feed on legs
    n, m = 40, 145
    r, a = np.meshgrid(np.linspace(.06, 1, n), np.linspace(0, TAU, m), indexing='ij')
    P = np.stack([.34 * R * r ** 2, r * R * np.cos(a), r * R * np.sin(a)], -1)
    pic = K.skin(1.2, 5.2, seed=8, paint={'a': '#dcdad2', 'b': '#8d8f8e', 'c': '#d9a94e'}[q.look], panel=(.24, .26), wear=.35, rust=.15, dirt=.45, grime='#3a352e', ppt=200, seams=.7, line=.007, metalled=.4,
                 holes=[(.45, 1.0, 1.1, 1.75), (.8, 1.2, 3.6, 3.9)] if q.old else ())
    K.mesh('dish', d(P.reshape(-1, 3)), K.quads(n, m), K.painted('dishm', pic, .010, back=(.10, .10, .10)), uv=np.stack([r, a / TAU], -1).reshape(-1, 2))
    q_ = np.linspace(0, TAU, 145)
    K.tube('rim', d(np.stack([np.full(145, .34 * R), R * np.cos(q_), R * np.sin(q_)], -1)), .032, q.steel, 8)
    K.tube('rimt', d(np.stack([np.full(145, .375 * R), .985 * R * np.cos(q_), .985 * R * np.sin(q_)], -1)), .012, q.strip, 6)
    for i in range(12):
        t = np.linspace(.08, 1, 12)
        w = i / 12 * TAU
        K.tube(f'br{i}', d(np.stack([.34 * R * t ** 2 - .03, t * R * math.cos(w), t * R * math.sin(w)], -1)), .018, q.steel, 6)
    for i in range(3):
        w = .5 + i * TAU / 3
        K.tube(f'lg{i}', d([[.27 * R, .85 * R * math.cos(w), .85 * R * math.sin(w)], [.86 * R, .05 * math.cos(w), .05 * math.sin(w)]]), .018, q.steel, 7)
    K.lathe('feed', [.74 * R, .80 * R, .95 * R, .98 * R], [.09, .10, .06, 0], q.foil, d, 24)
    X.balls('fl', [d([.72 * R, 0, 0])], .05, q.lit)
    X.can('yoke', .5, .20, q.dark, Place(d([-.12, 0, 0]) - [0, 0, .2], pitch=80), .04)
    for s in (1, -1):
        K.tube(f'yk{s}', [d([-.05, .3 * s, -.2]), (.75, y0 + .22 * s, .42)], .045, q.steel, 10)
    # legs, masts, sun wings, a cable or two
    for x in (-1.45, .35):
        for s in (1, -1):
            K.tube(f'lgx{x}{s}', [(x, y0 + .3 * s, .3), (x - .05, y0 + .85 * s, .03)], .04, q.steel, 8)
            X.can(f'ft{x}{s}', .05, .11, q.dark, Place((x - .05, y0 + .85 * s, .03), pitch=90), .015)
    for i, (x, s, L) in enumerate([(-1.35, 1, .8), (-1.35, -1, .8), (-.75, 1, .8), (-.75, -1, .46)]):
        torn = q.old and i == 3
        w = Place((x, y0 + s * (.72 + L / 2), .46), roll=(12 * s if not torn else 30 * s), yaw=0 if not torn else 9)
        X.panel(f'sw{i}', .46, L, q.cells(f'sc{i}', .46, L, seed=i, holes=[(.3, .02, .18)] if torn else ()), w, seed=i)
        K.tube(f'sm{i}', [(x, y0 + s * .4, .46), w([0, s * L / 2, -.02])], .02, q.steel)
    X.greebles('g', 22, (1.9, .5), [q.dark, q.steel, q.accent, q.pale], Place((-.55, y0, .84 if q.look == 'a' else .70)), 6, .04, .15, .09) if q.look != 'c' else None
    X.truss('mast', (-1.62, y0 + .1, .5), (-1.72, y0 + .15, 1.7), .11, q.accent if q.look == 'b' else q.steel, 9, .012)
    X.balls('l', [(-1.72, y0 + .15, 1.75), (.35, y0, .92), (-.3, y0 + .1, 1.06)], [.05, .03, .03], q.lit)
    for i in range(3):
        X.hang(f'h{i}', (-1.2 + .5 * i, y0 - .42, .3), (-1.35 + .6 * i, y0 - .95, .02), (0, 0, -.08), .016, q.black, i)


# ------------------------------------------------------------------------------------------------- decks (four tiles by four, straight down, laid edge to edge) and what stands on them

def deckskin(q, kind, n=4, ppt=192):
    """A deck's pictures. Tiles join: everything that crosses a border is worked out going round."""
    W = n * ppt
    S, T = np.meshgrid((np.arange(W) + .5) / ppt, (np.arange(W) + .5) / ppt)

    def N(f, k=0, o=4):  # (noise that repeats every n tiles)
        a, b = S / n * TAU, T / n * TAU
        r = f * n / TAU
        return noise(np.cos(a) * r + 3.1 * k, np.sin(a) * r + np.cos(b) * r * .97, np.sin(b) * r, seed=k, octaves=o)
    R = R0(7 if kind == 'orb' else 11)
    grave = kind == 'grave'
    base = {('orb', 'a'): '#5a6470', ('orb', 'b'): '#3a4048', ('orb', 'c'): '#7a7f84', ('grave', 'a'): '#8c867a', ('grave', 'b'): '#4a4947', ('grave', 'c'): '#83765f'}[kind, q.look]
    alb = np.broadcast_to(lin(base), S.shape + (3,)).copy()
    h = np.full(S.shape, .5)
    met = np.full(S.shape, .15)
    # plates of several sizes, cut out of the grid by chance
    own = -np.ones((n * 2, n * 2), int)
    P = []
    for j in range(n * 2):
        for i in range(n * 2):
            if own[j, i] >= 0:
                continue
            w, d = [(1, 1), (2, 1), (1, 2), (2, 2), (4, 2), (2, 4)][R.choice(6, p=[.08, .2, .17, .33, .12, .10])] if q.look != 'c' else [(2, 2), (2, 2), (4, 2)][R.integers(3)]
            while i + w > n * 2 or (own[j, i:i + w] >= 0).any():
                w -= 1
            d = min(d, n * 2 - j)
            while (own[j:j + d, i:i + w] >= 0).any():
                d -= 1
            own[j:j + d, i:i + w] = len(P)
            P.append((i / 2, j / 2, w / 2, d / 2))
    edge = np.full(S.shape, 9.0)
    for k, (x, y, w, d) in enumerate(P):
        m = (S >= x) & (S < x + w) & (T >= y) & (T < y + d)
        e = np.minimum(np.minimum(S - x, x + w - S), np.minimum(T - y, y + d - T))
        edge = np.where(m, e, edge)
        t = R.uniform(-1, 1)
        alb = np.where(m[..., None], alb * (1 + .13 * t), alb)
        kind_ = R.choice(5, p=[.60, .19, .12, .03, .06]) if min(w, d) >= .5 else 0
        u, v = (S - x) / w, (T - y) / d
        if kind_ == 1:  # (a tread plate)
            tr = np.maximum(smooth(.30, .18, np.abs(((S + T) * 13) % 1 - .5)) * (((S - T) * 6.5) % 1 > .5), smooth(.30, .18, np.abs(((S - T) * 13) % 1 - .5)) * (((S - T) * 6.5) % 1 <= .5)) * (e > .04)
            h = np.where(m, h + .16 * tr, h)
            alb = np.where(m[..., None], alb * (1 + .10 * tr[..., None]), alb)
        if kind_ == 2:  # (a grille, dark under its bars)
            g = (e > .07) * smooth(.22, .30, np.abs((T * 16) % 1 - .5))
            h = np.where(m, h - .45 * g, h)
            alb = np.where(m[..., None], mix(alb, lin('#0b0d10'), (.85 * g)), alb)
        if kind_ == 3:  # (a hatch: a round lid, its handles)
            r = np.hypot(S - x - w / 2, T - y - d / 2)
            rr = .17
            h = np.where(m, h + .25 * smooth(rr, rr - .015, r) - .35 * smooth(.012, 0, np.abs(r - rr - .012)), h)
            alb = np.where(m[..., None], mix(alb, lin({'a': '#c8642c', 'b': '#e0a21e', 'c': '#2f6f86'}[q.look]), .75 * smooth(.012, .004, np.abs(r - rr * .72) - .018)), alb)
            h = np.where(m, h - .3 * smooth(.02, .01, np.maximum(np.abs(S - x - w / 2) - .06, np.abs(T - y - d / 2) - .014)), h)
        if kind_ == 4:  # (sunk service ducts)
            du = smooth(.075, .055, np.abs(v - .5) * d) if w >= d else smooth(.075, .055, np.abs(u - .5) * w)
            h = np.where(m, h - .4 * du * (e > .03), h)
            ln = (T if w >= d else S)
            pc = lin({'a': '#7f8890', 'b': '#8a5a30', 'c': '#c9973a'}[q.look])
            alb = np.where(m[..., None], mix(alb, pc * (.5 + .8 * np.abs(np.sin(ln * 75)))[..., None], .8 * du * (e > .03)), alb)
    seam = smooth(.016, .006, edge)
    alb = mix(alb, lin('#0c0e11'), .80 * seam)
    h = h - .5 * seam + .10 * smooth(.035, .02, edge) * (1 - seam)
    bolt = smooth(.011, .006, np.hypot((S / .125 % 1 - .5) * .125, edge - .045)) + smooth(.011, .006, np.hypot((T / .125 % 1 - .5) * .125, edge - .045))
    h += .25 * np.clip(bolt, 0, 1)
    # paint: the walkway lines, worn
    acc = lin({'a': '#d98a3c', 'b': '#e0a21e', 'c': '#e8dcc0'}[q.look])
    line = smooth(.022, .014, np.abs(T - 1.5)) if q.look != 'b' else (np.abs(T - 1.5) < .05) * (((S + T) * 8) % 1 > .5)
    line = np.maximum(line, smooth(.022, .014, np.abs(S - 2.5)) * (T > 1.5) if q.look == 'c' else 0)
    worn = smooth(-.3, .5, N(4, 3) + (.2 if not grave else -.5))
    alb = mix(alb, acc, .8 * line * worn * (1 - seam))
    # wear, rust, soot, scorch
    chip = smooth(.0, .15, N(7, 4, 5) + .8 * smooth(.05, 0, edge) - (1.45 if not grave else 1.0))
    alb = mix(alb, lin('#8f9396'), .42 * chip)
    met = met + .6 * chip
    ru = smooth(.0, .5, N(2.2, 5, 5) + .5 * smooth(.05, 0, edge) - (1.25 if not grave else .55))
    alb = mix(alb, lin('#5f4030') * (1 + .3 * N(20, 6, 2))[..., None], ru * (.55 if grave else .4))
    alb = alb * (1 + .13 * N(1.2, 8, 3) + .09 * N(11, 9, 3))[..., None]
    if grave:
        alb = mix(alb, lin('#0d0c0b'), .80 * smooth(.45, 1.3, N(.9, 12, 5)))
        gash = np.zeros(S.shape)
        for i in range(4):
            x, y = (i % 2) * 2 + R.uniform(.5, 1.5), (i // 2) * 2 + R.uniform(.5, 1.5)
            an, r = np.arctan2(T - y, S - x), np.hypot(S - x, T - y)
            L = (.10, .27, .16, .07)[i]
            jag = L * (1 + .16 * noise(np.cos(an) * 1.6 + 5 * i, np.sin(an) * 1.6, seed=i, octaves=2) + .22 * np.abs(((an / TAU * (13 + i)) % 1) - .5) * (1 + .6 * np.sin(an * 3 + i)))
            gash = np.maximum(gash, smooth(.006, -.006, r - jag))
        halo = ndimage_blur(gash, ppt * .05)
        alb = mix(alb, lin('#0c0a09'), .75 * smooth(.05, .5, halo))
        alb = mix(alb, lin('#050506'), gash)
        h = h - .9 * gash + .3 * smooth(.2, .5, halo) * (1 - gash)
    return dict(alb=np.clip(alb, .002, .95), rough=np.clip(.62 + .12 * N(5, 15, 3) + .25 * ru - .2 * chip, .25, 1), metal=np.clip(met * (1 - ru), 0, 1), hgt=np.clip(h, 0, 1), alpha=np.ones(S.shape))


def ndimage_blur(a, s):
    from scipy import ndimage
    return ndimage.gaussian_filter(a.astype(float), s, mode='wrap')


def deck(kind):
    def draw(q):
        m = K.painted('dk', deckskin(q, kind), .055, back=None)
        V = np.array([[-4, -4, 0], [4, -4, 0], [4, 4, 0], [-4, 4, 0.]])
        K.mesh('deck', V, [[0, 1, 2, 3]], m, uv=[[-.5, -.5], [1.5, -.5], [1.5, 1.5], [-.5, 1.5]], soft=False)
    return draw


def span(q):
    """The drawbridge's deck: three tiles along, three across, straight down, joining along."""
    n = 96
    L = 3.0
    bars = {'a': '#6b7681', 'b': '#3b4147', 'c': '#8c8a80'}[q.look]
    flat = X.ball
    for k in (-1, 0, 1):
        o = k * L
        if q.look == 'a':  # ribbed plate, a center line, white kerbs with lamps
            for i in range(24):
                X.slab(f'r{k}{i}', (o - 1.5 + (i + .5) / 8, 0, 0), (.105, 2.62, .07), q.once('rb', 1, 1, 5, paint=bars), None, .02, off=i * .37)
            K.box(f'un{k}', (o, 0, -.06), (L, 2.7, .04), q.dark)
            for i in range(6):
                K.box(f'cl{k}{i}', (o - 1.25 + i * .5, 0, .038), (.30, .05, .008), q.accent)
        elif q.look == 'b':  # an open steel grating over girders, hazard edges
            for i in range(48):
                K.box(f'g{k}{i}', (o - 1.5 + (i + .5) / 16, 0, 0), (.018, 2.6, .05), q.steel)
            for y in np.linspace(-1.2, 1.2, 17):
                K.box(f'h{k}{y:.2f}', (o, y, .005), (L, .018, .05), q.steel)
            for y in (-1.0, -.33, .33, 1.0):
                K.box(f'gd{k}{y}', (o, y, -.12), (L, .12, .14), q.dark)
            for i in range(6):
                K.box(f'cg{k}{i}', (o - 1.25 + i * .5, 0, -.14), (.10, 2.5, .10), q.dark)
            for y in (-.60, .60):
                X.slab(f'tr{k}{y}', (o, y, .02), (L, .42, .05), q.once('trk', 1, 1, 6, paint='#565c62'), None, .01)
        else:  # broad plates, a glowing guide line down the middle
            for i in range(3):
                for j, y in enumerate((-.70, .70)):
                    X.slab(f'p{k}{i}{j}', (o - 1 + i, y, 0), (.97, 1.28, .08), q.once('pl', 1, 1, 5, paint=bars), None, .03, off=(i + 3 * j) * .31)
                K.box(f'gr{k}{i}', (o - 1 + i, 0, -.02), (1.0, .09, .03), q.dark)
                for y in (-.70, .70):
                    K.box(f'st{k}{i}{y}', (o - 1 + i, y, .042), (.5, .035, .006), q.accent)
            K.box(f'gl{k}', (o, 0, .0), (L, .03, .02), q.white)
        for s in (1, -1):
            X.slab(f'k{k}{s}', (o, 1.41 * s, .06), (L + .02, .17, .20), q.once('kb', 1, 1, 7, paint={'a': '#d6d3c9', 'b': '#33383e', 'c': '#d9cfb8'}[q.look]), None, .02)
            if q.look == 'b':
                for i in range(24):
                    K.box(f'hz{k}{s}{i}', (o - 1.47 + i * .125, 1.41 * s, .162), (.06, .13, .006), q.accent)
            for i in range(3):
                X.can(f'lh{k}{s}{i}', .05, .05, q.dark, Place((o - 1 + i, 1.41 * s, .18), pitch=90), .01)
                X.balls(f'll{k}{s}{i}', [(o - 1 + i, 1.41 * s, .215)], .026, q.white)




def control(q):
    """The bridge controls: a console on a pad, its lever thrown one way or the other."""
    H = q.hull('ct', 1, 1, 5)
    if q.look == 'a':  # a sloped desk with a big screen, the lever at its side
        X.slab('pad', (0, 0, .03), (1.0, .72, .06), q.hull('pd', 1, 1, 6, paint='#7a7f84'), None, .02)
        for i in range(8):
            for y in (-.33, .33):
                K.box(f'hz{i}{y}', (-.44 + i * .125, y, .062), (.06, .05, .006), q.accent)
        X.slab('foot', (-.05, .06, .20), (.62, .34, .30), H, None, .03)
        d = Place((-.05, -.03, .39), roll=32)
        X.slab('desk', (0, 0, 0), (.70, .40, .09), H, d, .02)
        K.box('scr', (-.08, .02, .048), (.40, .24, .012), X.glow('sc', q.held or '#ffd9a0', 2.6), d)
        for i in range(3):
            K.box(f'ln{i}', (-.12 + .02 * i, .09 - .06 * i, .056), (.26 - .05 * i, .014, .004), q.black, d)
        for i in range(6):
            X.balls(f'bt{i}', d([[.21 + .06 * (i % 2), .09 - .07 * (i // 2), .05]]), .018, [q.accent, q.lit, q.pale][i % 3])
        L = Place((.40, .0, .10))
        X.slab('lb', (0, 0, .07), (.15, .30, .18), q.dark, L, .02)
        K.tube('lv', L([[0, 0, .12], [0, -.13, .42]]), .024, q.steel, 10)
        X.balls('kn', L([[0, -.14, .45]]), .06, X.glow('kn', '#37d97a', 1.4), 3)
        K.tube('an', [(-.30, .20, .3), (-.30, .20, .85)], .010, q.steel)
        X.balls('l', [(-.30, .20, .87)], .035, q.lit)
    elif q.look == 'b':  # a hydraulic winch post: a drum, a big wheel, pipes
        X.slab('pad', (0, 0, .04), (1.0, .76, .08), q.hull('pd', 1, 1, 6, paint='#3a4046'), None, .02)
        X.can('drum', .46, .20, q.accent, Place((-.12, .06, .30)), .03)
        for i in range(9):
            K.lathe(f'cb{i}', [-.17 + i * .04, -.15 + i * .04, -.13 + i * .04], [.20, .215, .20], q.steel, Place((-.12, .06, .30)), 32)
        for x in (-.37, .13):
            X.slab(f'ck{x}', (x, .06, .26), (.07, .44, .44), H, None, .03)
        X.slab('box', (.33, .10, .28), (.22, .30, .44), H, None, .03)
        K.box('sc', (.33, -.055, .36), (.15, .012, .12), X.glow('sc', q.held or '#ffd9a0', 2.6))
        for i in range(3):
            X.balls(f'bt{i}', [(.27 + .06 * i, -.055, .24)], .018, [q.lit, q.accent, q.pale][i])
        K.tube('lv', [(.33, .10, .50), (.40, -.06, .74)], .024, q.steel, 10)
        X.balls('kn', [(.405, -.075, .77)], .06, X.glow('kn', '#37d97a', 1.4), 3)
        for s in (0, 1):
            K.tube(f'pp{s}', [(.22, .2 - .05 * s, .12 + .06 * s), (.0, .32, .12 + .06 * s), (-.42, .30, .12 + .06 * s), (-.46, .1, .12 + .06 * s)], .022, q.steel if s else q.accent, 8)
        X.balls('l', [(-.37, .06, .53)], .035, q.lit)
    else:  # a slim round pulpit under a floating ring
        X.can('pad', .06, .46, q.hull('pd', 1, 3, 6), Place((0, 0, .03), pitch=90), .02)
        X.ring('pr', .42, .016, q.strip if q.held else q.foil, Place((0, 0, .066)))
        X.can('post', .34, .17, H, Place((0, .04, .23), pitch=90), .03, r2=.12)
        X.ring('co', .13, .025, q.foil, Place((0, .04, .40)))
        d = Place((0, .0, .46), roll=26)
        X.can('top', .06, .29, H, Place((0, 0, 0), pitch=90, inside=d), .02)
        X.can('sc', .012, .22, X.glow('sc', q.held or '#ffd9a0', 2.2), Place((0, 0, .035), pitch=90, inside=d), .004)
        K.tube('sw', d([[-.12, -.1, .045], [0, .1, .045], [.13, -.03, .045]]), .008, q.black, 5)
        for s in (1, -1):
            K.tube(f'hb{s}', [(.30 * s, .06, .06), (.38 * s, .10, .35), (.30 * s, .12, .72)], .020, q.pale, 8)
        K.tube('hr', [(.30, .12, .72), (0, .24, .74), (-.30, .12, .72)], .022, q.foil, 8)
        X.balls('l', [(.30, .12, .74), (-.30, .12, .74)], .034, q.lit)
        K.tube('lv', d([[.33, 0, 0], [.40, -.05, .25]]), .022, q.steel, 10)
        X.balls('kn', d([[.405, -.055, .28]]), .055, X.glow('kn', '#37d97a', 1.4), 3)


def side(kind):
    """The hull under a deck's south edge: four tiles along by two down, seen from the front, joining along. (Built flat: y is up, z comes toward the eye.)"""
    def draw(q):
        grave = kind == 'grave'
        R = R0(9)
        W = 4.0
        for k in (-1, 0, 1):
            o = k * W
            paint = {'a': '#7f8a96', 'b': '#434a52', 'c': '#a29f96'}[q.look] if not grave else {'a': '#a59d8d', 'b': '#403f3e', 'c': '#8f836e'}[q.look]
            H = q.once('sh', 1, 1, 5, paint=paint, dirt=.8 if grave else .4, rust=.5 if grave else .1)
            T = q.once('st', 1, 1, 8, paint={'a': '#d6d3c9', 'b': '#2c3036', 'c': '#d9cfb8'}[q.look], dirt=.7 if grave else .3)
            X.slab(f'lip{k}', (o, .93, .10), (W + .02, .14, .22), T, None, .02)
            K.box(f'bk{k}', (o, 0, -.22), (W + .1, 2, .05), q.black)
            if q.look == 'a':  # plates between ribs, a row of windows
                for i in range(8):
                    x = o - 1.75 + i * .5
                    X.slab(f'rb{k}{i}', (x - .25, -.08, .03), (.07, 1.86, .16), T, None, .015, off=i * .2)
                    for j, (y, h) in enumerate(((.60, .44), (.06, .56), (-.56, .60))):
                        X.slab(f'pl{k}{i}{j}', (x, y, -.10), (.41, h - .03, .10), H, None, .015, off=.37 * i + j)
                    for e in (-.09, .09):
                        on = not grave and (i * 3 + (e > 0)) % 4 != 1
                        K.box(f'wn{k}{i}{e}', (x + e, .60, -.045), (.10, .08, .012), q.white if on else q.black)
                K.tube(f'pp{k}', [(o - W / 2, .32, .02), (o + W / 2, .32, .02)], .028, q.accent, 10)
            elif q.look == 'b':  # girders and machinery, tanks hung in the frame
                for i in range(4):
                    x = o - 1.5 + i
                    X.slab(f'co{k}{i}', (x - .5, -.08, .05), (.14, 1.86, .20), H, None, .02, off=i * .3)
                    X.truss(f'tr{k}{i}', (x - .43, .74, .0), (x + .43, .10, .0), .09, q.steel, 6, .013)
                    X.truss(f'ts{k}{i}', (x + .43, .74, -.05), (x - .43, .10, -.05), .09, q.steel, 6, .013)
                    if i % 2:
                        for s in (-.19, .19):
                            X.can(f'tk{k}{i}{s}', .62, .16, q.accent if s < 0 else q.pale, Place((x + s, -.42, .0), yaw=90), .05)
                    else:
                        X.slab(f'mc{k}{i}', (x, -.42, -.08), (.70, .60, .14), H, None, .02, off=i)
                        X.greebles(f'mg{k}{i}', 9, (.6, .5), [q.dark, q.steel, q.accent], Place((x, -.42, -.01)), i, .05, .14, .08)
                    K.box(f'wn{k}{i}', (x, .80, .06), (.5, .035, .012), q.white if not grave or i == 1 else q.black)
                for y in (.06, -.88):
                    X.slab(f'bm{k}{y}', (o, y, .02), (W + .02, .11, .16), H, None, .02)
            else:  # smooth curved shells with a gold belt and round ports
                for i in range(4):
                    x = o - 1.5 + i
                    u, v = np.meshgrid(np.linspace(-.48, .48, 20), np.linspace(-1, .84, 40), indexing='ij')
                    z = .10 * np.sqrt(np.clip(1 - (u / .5) ** 8, 0, 1)) - .28 * np.clip((.1 - v) / 1.1, 0, 1) ** 2 - .10
                    K.mesh(f'sl{k}{i}', np.stack([x + u, v, z], -1).reshape(-1, 3), K.quads(20, 40), H, uv=np.stack([u + i * .37, v], -1).reshape(-1, 2))
                    for e in (-.25, 0, .25):
                        X.ring(f'po{k}{i}{e}', .068, .018, q.foil if not grave else q.steel, Place((x + e, .56, .01)))
                        K.lathe(f'pg{k}{i}{e}', [0, .005], [.062, 0], q.white if (not grave and (i + e * 4) % 3 != 1) else q.black, Place((x + e, .56, .004), pitch=-90))
                K.box(f'be{k}', (o, .24, .0), (W, .07, .06), q.foil)
                K.box(f'bt{k}', (o, .16, .005), (W, .02, .04), q.accent)
            if grave:  # torn open here and there: a black hole, bent plate round it, pipes out of it
                for i in range(3):
                    x, y, r = o - 1.35 + i * 1.3 + (i == 1) * .25, (-.25, .15, -.50)[i], (.24, .17, .20)[i]
                    a = np.linspace(0, TAU, 40)
                    j = r * (1 + .22 * noise(np.cos(a) * 2 + i * 4, np.sin(a) * 2, seed=i) + .12 * (np.arange(40) % 3 == 0))
                    P = np.stack([x + j * np.cos(a), y + j * np.sin(a), np.full(40, .16)], -1)
                    K.mesh(f'ho{k}{i}', np.concatenate([P, [[x, y, .16]]]), np.stack([np.arange(39), np.arange(1, 40), np.full(39, 40)], -1), K.stuff('hole', '#050506', 1, 0) if (k, i) == (-1, 0) else __import__('bpy').data.materials['hole'], soft=False)
                    for m in range(3):
                        w = -.12 + .12 * m
                        K.tube(f'hp{k}{i}{m}', [(x + w * .7, y + .05, .17), (x + w, y - .1, .24), (x + w * 1.3, y - .26 - .05 * m, .20)], .016, [q.steel, q.accent, q.steel][m], 7)
    return draw


def hinge(q):
    """A bridge's hinge: three tiles long, up the picture; and its lamp post beside it."""
    H = q.hull('hh', 1, 1, 5, paint={'a': '#d6d3c9', 'b': '#33383e', 'c': '#d9cfb8'}[q.look])
    for i, y in enumerate((-1.15, 0, 1.15)):
        X.can(f'br{i}', .92 if i == 1 else .62, .17, H if q.look != 'b' else q.accent, Place((-.45, y, .1), yaw=90), .04)
    for i, y in enumerate((-.66, .66, -1.44, 1.44)):
        X.can(f'kn{i}', .26 if i < 2 else .1, .13, q.steel, Place((-.45, y, .1), yaw=90), .03)
    X.bands('fb', (-.30, .30), .17, q.foil if q.look != 'b' else q.dark, Place((-.45, 0, .1), yaw=90), .06, .02)
    for s in (1, -1):
        X.can(f'ram{s}', .42, .075, q.dark, Place((-.10, .95 * s, .1)), .02)
        K.lathe(f'rod{s}', [.1, .42], [.04, .04], q.steel, Place((-.10, .95 * s, .1)), 20)
        X.can(f'pin{s}', .14, .11, H, Place((.36, .95 * s, .12), pitch=90), .02)
    p = Place((1.0, 0, 0))  # (the lamp)
    X.slab('lb', (0, 0, .08), (.30, .30, .16), H, p, .03)
    X.can('lc', .10, .12, q.steel if q.look != 'c' else q.foil, Place((1.0, 0, .2), pitch=90), .02)
    X.balls('lamp', [(1.0, 0, .30)], .10, X.glow('lampg', '#59f0a0', 3.2), 3)


PIECES = {
    'oside': (side('orb'), 4, True), 'gside': (side('grave'), 4, True), 'hinge': (hinge, 3.4, True),
    'solar': (solar, 3.5, False), 'dock': (dock, 3.5, False), 'hulk': (hulk, 3.5, False),
    **{f'{k}{v + 1}': (rock(k, v), 2.7, True) for k in ('plain', 'ore', 'crystal') for v in range(3)},
    'salvage1': (salvage(0), 2.3, True), 'salvage2': (salvage(1), 2.3, True), 'junk': (junk, 2.9, True),
    **{f'pile{v + 1}': (pile(v), 1.35, False) for v in range(3)}, 'arb': (arb, 5.0, False),
    'gdeck': (deck('grave'), 4, True), 'odeck': (deck('orb'), 4, True), 'span': (span, 3, True), 'control': (control, 1.5, False)}


def main():
    out, quick = sys.argv[1], 'quick' in sys.argv
    os.makedirs(out, exist_ok=True)
    for name in [a for a in sys.argv[2:] if a != 'quick']:
        t = time.time()
        what, _, held = name.partition('@')
        piece, look = what.rsplit('-', 1)
        fn, wide, down = PIECES[piece]
        K.clean()
        fn(Look(look, X.TEAM.get(held)))
        X.void()
        X.camera(wide, down)
        X.snap(*((360, 12, 1) if quick else (512, 24, 2))).save(f'{out}/{name}.png')
        print(name, round(time.time() - t, 1), 's', flush=True)


if __name__ == '__main__':
    main()

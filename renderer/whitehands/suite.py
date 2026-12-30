# The White Hands' animation suite: every frame, by creature and action (renderer/b/murmur_dark.js a=, t=), and how the
# game times it. Used by render.py (makes the frames), and by apply.py (writes the same counts and times into the game).
# t: the moment of the animation each frame is; time: seconds a frame (one number, or one each); once: held on the last.
def loop(n): return [round(k / n, 4) for k in range(n)]
def span(n, a=0.0, b=1.0): return [round(a + (b - a) * k / (n - 1), 4) for k in range(n)]
def fine(d, over=0.08):
    """an action with a frame more between every two that are further than `over` seconds apart (so big a body must never jump)"""
    T = d['time'] if isinstance(d['time'], list) else [d['time']] * len(d['t']); t, q = [], []
    for k, (a, w) in enumerate(zip(d['t'], T)):
        two = w > over and k < len(T) - 1; t += [a, round((a + d['t'][k + 1]) / 2, 4)] if two else [a]; q += [round(w / 2, 4)] * 2 if two else [w]
    return {**d, 't': t, 'time': q}
LOOK = [0, 0.34, 0.42, 0.5, 0.58, 0.8, 0.88, 0.94]                       # idle: still, then the face comes up and tips over
IDLE = {'t': LOOK, 'time': [0.1, 0.09, 0.09, 0.12, 1.1, 0.12, 0.1, 0.1]}
HIT = {'t': [0, 0.15, 0.3, 0.44, 0.52, 0.62, 0.8], 'time': [0.08, 0.1, 0.16, 0.05, 0.07, 0.1, 0.12]}
SMASH = {'t': [0, 0.14, 0.28, 0.42, 0.52, 0.6, 0.78, 0.9], 'time': [0.08, 0.1, 0.12, 0.2, 0.05, 0.12, 0.12, 0.1]}
DIE = {'t': [0.15, 0.3, 0.48, 0.65, 0.82], 'time': 0.12, 'once': 1}
SUITE = {
    'scuttler': {'walk': {'t': loop(8)}, 'idle': IDLE, 'hit': HIT, 'die': DIE},
    'brute': {'walk': {'t': loop(8)}, 'idle': IDLE, 'hit': SMASH, 'die': DIE},
    'leech': {'walk': {'t': loop(8)}, 'idle': IDLE, 'hit': HIT, 'die': DIE, 'feed': {'t': loop(8), 'time': 0.15}},
    'spitter': {'walk': {'t': loop(8)}, 'idle': IDLE, 'hit': HIT, 'die': DIE,
                'spit': {'t': [0.1, 0.2, 0.3, 0.38, 0.5, 0.62, 0.8], 'time': [0.1, 0.1, 0.1, 0.12, 0.14, 0.2, 0.24]}},
    'sapper': {'walk': {'t': loop(8)}, 'idle': IDLE, 'hit': HIT, 'die': DIE, 'dig': {'t': loop(8), 'time': 0.09},
               'under': {'t': loop(6), 'time': 0.2}, 'up': {'t': span(10), 'time': 0.15, 'once': 1}},
    'harrow': {'walk': {'t': loop(24)},
               'idle': {'t': [0, 0.08, 0.16, 0.24, 0.3, 0.36, 0.42, 0.5, 0.58, 0.7, 0.84, 0.92], 'time': [0.45, 0.45, 0.45, 0.4, 0.3, 0.3, 0.4, 0.4, 1.3, 1.0, 0.5, 0.45]},
               'slam': {'t': [0, 0.08, 0.15, 0.24, 0.32, 0.39, 0.45, 0.54, 0.62, 0.66, 0.7, 0.76, 0.86, 1], 'time': [0.12, 0.13, 0.12, 0.09, 0.09, 0.09, 0.16, 0.2, 0.2, 0.04, 0.08, 0.1, 0.16, 0.22]},
               'bite': {'t': [0.06, 0.12, 0.24, 0.38, 0.48, 0.6, 0.76, 0.9], 'time': 0.0625},
               'hurt': {'t': [0.15, 0.35, 0.6, 0.85], 'time': 0.25},
               'die': {'t': [0.08, 0.18, 0.3, 0.42, 0.52, 0.62, 0.72, 0.85], 'time': 0.2375, 'once': 1},
               'up': {'t': span(12), 'time': 0.225, 'once': 1}},
}
for a in ('slam', 'die', 'up'): SUITE['harrow'][a] = fine(SUITE['harrow'][a])
SIZE = {'scuttler': 0.82, 'brute': 1.2, 'leech': 1.0, 'spitter': 0.95, 'sapper': 1.15, 'harrow': 5.4}  # the frame's width in tiles
STRIDE = {'scuttler': 0.42, 'brute': 0.44, 'leech': 0.37, 'spitter': 0.364, 'sapper': 0.43, 'harrow': 1.8}  # tiles a whole walking cycle covers
# the Lantern (renderer/b/murmur_bat.js): it came later, so apply.py doesn't know it. Its wingbeat is its walk.
LANTERN = {'walk': {'t': loop(16)}, 'down': {'t': [round(k / 7, 4) for k in range(1, 7)]}, 'feed': {'t': loop(12)}, 'fall': {'t': span(8, 0.1, 1.0)}}
def name(c, a, k): return f'{c}-f{k}' if a == 'walk' else f'{c}-fall-f0' if (c, a) == ('harrow', 'dead') else f'{c}-{a}-f{k}'
def frames():
    """(key, creature, action, t) for every frame, the dead ones too"""
    for c, A in SUITE.items():
        for a, d in A.items():
            for k, t in enumerate(d['t']): yield name(c, a, k), c, a, t
    yield 'murmur-dead-swarmer', 'scuttler', 'dead', 1
    yield 'murmur-dead-brute', 'brute', 'dead', 1
    for c in ('leech', 'spitter', 'sapper'): yield 'murmur-dead-' + c, c, 'dead', 1  # (new: today they all leave a Scuttler's body)
    yield 'harrow-fall-f0', 'harrow', 'dead', 1
    for a, d in LANTERN.items():
        for k, t in enumerate(d['t']): yield name('lantern', a, k), 'lantern', 'fly' if a == 'walk' else a, t
if __name__ == '__main__': print(len(list(frames())), 'frames')

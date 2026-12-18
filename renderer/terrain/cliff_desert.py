"""The Rust's small cliff face (the game's `cliff` key: 128x48, tiling left to right; each map tile shows a quarter of it,
stretched to the drop's height). Made like the other biomes' cliffs (renderer/terrain/terrain_savanna.py savanna_cliff).

  A  Banded sandstone: horizontal strata of rust, ochre and pale cream, undercut ledges, a sand cap.
  B  Mesa blocks: the desert's dark brown plateau rock in big jointed blocks, rubble at the foot, a sand cap.
  C  Fluted face: rust-ochre rock worn into vertical runnels, streaked with dark desert varnish, a sand cap.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from tex import *

SS = 4
Wc, Hc = 128 * SS, 48 * SS
ys, xs = np.mgrid[0:Hc, 0:Wc] / SS
yn = ys / 48.0


def over(col, rgb, a):
    a = np.clip(a, 0, 1)[..., None]
    return col * (1 - a) + np.asarray(rgb) * a


def pfbm(seed, f_lo, f_hi, beta=2.0, aniso=(1, 1)):
    return fbm(Wc, seed, f_lo, f_hi, beta=beta, aniso=aniso)[:Hc]


def sand_cap(col, seed, depth=5.0):
    mt = depth + 1.6 * pfbm(seed, 3, 24) + 2.2 * smoothstep(0.6, 1.6, pfbm(seed + 1, 6, 30, 1.5))
    capm = 1 - smoothstep(mt - 0.8, mt + 0.6, ys)
    sh = (1 - smoothstep(mt, mt + 3.0, ys)) * smoothstep(mt - 0.5, mt + 0.3, ys)
    col = over(col, hexrgb('#2a160c'), sh * 0.55)
    sand = mix(hexrgb('#a3744a'), hexrgb('#c79968'), smoothstep(-0.8, 1.2, pfbm(seed + 2, 10, 80, 1.2)))
    sand = sand * (1 - 0.3 * smoothstep(0, 1, ys / np.maximum(mt, 1)))[..., None]
    col = over(col, sand, capm)
    # a few trickles of sand down the face
    tr = smoothstep(1.2, 2.2, pfbm(seed + 3, 6, 40, 1.4, aniso=(1, 0.12))) * (1 - smoothstep(10, 30, ys))
    return over(col, hexrgb('#b8875a'), tr * 0.45)


def foot_dark(col, k=0.55):
    return col * (1 - k * smoothstep(0.4, 1.0, yn))[..., None]


def option_A():
    strata = pfbm(5101, 1, 10, 2.0, aniso=(1, 7))
    band = np.sin(ys * 0.62 + 2.0 * strata)
    b2 = np.sin(ys * 1.7 + 1.0 * strata + 1.3)
    base = mix(hexrgb('#7e4628'), hexrgb('#b9784a'), smoothstep(-0.7, 0.7, band))
    base = over(base, hexrgb('#d8b088'), smoothstep(0.75, 0.95, b2) * 0.5)
    base = over(base, hexrgb('#5c2e1a'), smoothstep(0.8, 0.98, -b2) * 0.45)
    base = base * (1 + 0.1 * pfbm(5102, 60, 256, 0.3))[..., None]
    # undercut ledges: where a hard band sits on a soft one, a lit lip and a shadow under it
    H = 0.5 * band + 0.25 * pfbm(5103, 20, 200, 0.8)
    Nn = normals_from_height(np.pad(H, ((0, Wc - Hc), (0, 0)), mode='wrap')[:Wc] * 6)[:Hc]
    lit = np.clip((Nn * light_dir(225, 35)).sum(-1), 0, 1) / light_dir(225, 35)[2]
    col = base * (0.6 + 0.4 * lit)[..., None]
    for y0, w in [(17, 1.2), (29, 1.0), (39, 0.9)]:
        yc = y0 + 1.6 * pfbm(5104 + y0, 2, 14)
        col = over(col, hexrgb('#2a140a'), np.exp(-((ys - yc - 1.2) / w) ** 2) * 0.7)
        col = over(col, hexrgb('#e4bc94'), np.exp(-((ys - yc + 0.6) / 0.7) ** 2) * 0.3)
    col = over(col, hexrgb('#3a1e10'), smoothstep(1.5, 2.2, pfbm(5105, 30, 160, 0.6)) * 0.45)  # pits
    col = foot_dark(col)
    return sand_cap(col, 5110)


def option_B():
    rng = np.random.default_rng(52)
    jx = np.cumsum(rng.uniform(18, 34, 5)); jx = np.concatenate([[0], jx / jx[-1] * 128])
    k = np.clip(np.searchsorted(jx, xs % 128, side='right') - 1, 0, len(jx) - 2)
    t = (xs % 128 - jx[k]) / (jx[k + 1] - jx[k])
    base = mix(hexrgb('#3e2c1e'), hexrgb('#62462e'), smoothstep(-1, 1.2, pfbm(5201, 3, 60, 1.6)))
    base = base * rng.uniform(0.85, 1.12, len(jx))[k][..., None]
    base = base * (1 + 0.12 * pfbm(5202, 60, 256, 0.3))[..., None]
    face = 0.62 + 0.4 * np.clip(np.cos((t - 0.3) * np.pi * 0.9), 0, 1) ** 0.6
    col = base * face[..., None]
    joint = 1 - smoothstep(0.0, 0.05, np.minimum(t, 1 - t) + 0.012 * pfbm(5203, 2, 20))
    part = np.zeros_like(xs); lip = np.zeros_like(xs)
    for c in range(len(jx) - 1):
        for yy in rng.uniform(14, 38, 2):
            yc = yy + 1.2 * np.sin(xs * 0.15 + c * 2)
            m = (k == c)
            part = np.maximum(part, m * np.exp(-((ys - yc) / 0.55) ** 2))
            lip = np.maximum(lip, m * np.exp(-((ys - yc + 1.2) / 0.8) ** 2))
    col = over(col, hexrgb('#a07a58'), lip * 0.3)
    col = over(col, hexrgb('#150c06'), np.maximum(joint, part) * 0.85)
    # rust stains running down from the joints
    col = over(col, hexrgb('#8a4422'), smoothstep(1.0, 2.0, pfbm(5204, 4, 40, 1.5, aniso=(1, 0.15))) * 0.3)
    col = foot_dark(col, 0.5)
    img = col
    # rubble at the foot
    img = over(img, hexrgb('#6a4c34'), smoothstep(0.82, 0.95, yn + 0.06 * pfbm(5205, 8, 60)) * smoothstep(0.6, 1.6, pfbm(5206, 20, 90, 1.0)) * 0.8)
    return sand_cap(img, 5210, 4.5)


def option_C():
    flute = pfbm(5301, 6, 60, 1.6, aniso=(1, 0.12))   # vertical runnels: long in y, varying in x
    base = mix(hexrgb('#8a4e2c'), hexrgb('#b8784a'), smoothstep(-1.2, 1.2, flute))
    base = base * (1 + 0.08 * pfbm(5302, 60, 256, 0.3))[..., None]
    H = flute + 0.3 * pfbm(5303, 20, 120, 1.0)
    # light across the flutes (from the left)
    gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * 2.4
    col = base * (0.85 - 0.25 * np.tanh(gx))[..., None]
    # desert varnish: dark glossy streaks from the top
    var = smoothstep(0.6, 1.6, pfbm(5304, 4, 30, 1.5, aniso=(1, 0.1))) * (0.5 + 0.5 * smoothstep(0.1, 0.9, yn))
    col = over(col, hexrgb('#2a1610'), var * 0.6)
    col = over(col, hexrgb('#e2b48a'), smoothstep(1.6, 2.3, pfbm(5305, 10, 80, 1.0, aniso=(1, 0.2))) * 0.3)
    col = foot_dark(col)
    return sand_cap(col, 5310)


if __name__ == '__main__':
    out = sys.argv[1]
    for o, fn in (('A', option_A), ('B', option_B), ('C', option_C)):
        img = downsample(fn(), SS)
        save_rgb(img, f'{out}/{o}/cliff.png')
        print(o, (np.clip(img, 0, 1).reshape(-1, 3).mean(0) * 255).round())

"""The dry floor of the Grey Sound's caves (js/ocean-deep-ui.js): 512 seamless over 4 x 4 tiles.

Pale stone, worn flat, that has been dry for ages: broad plates with fine cracks between them, dust and sand in the low
places, a little rust and the scuffs of feet and tracks. Lit as a work lamp shows it.

Run from renderer/:  PYTHONPATH=terrain python3 terrain/terrain_seadeep.py <out dir>
"""
import os
import sys
import numpy as np
from PIL import Image
from tex import *
from terrain_biomes import N, over, cast_shadow
from terrain_alien import jworley, disc_patch


def cave_floor():
    rng = np.random.default_rng(720)
    warp = (14 * fbm(N, 7201, 2, 14, beta=1.8), 14 * fbm(N, 7202, 2, 14, beta=1.8))
    F1, F2, ID = jworley(N, 6, 7203, jit=0.95, warp=warp)
    e = F2 - F1
    G1, G2, GD = jworley(N, 19, 7204, jit=0.95, warp=(5 * fbm(N, 7205, 6, 30, beta=1.6), 5 * fbm(N, 7206, 6, 30, beta=1.6)))
    g = G2 - G1
    # plates a little higher or lower than one another, their edges worn round
    lev = rng.uniform(0, 1, 36)[ID]
    H = 5.0 * (lev - 0.5) * smoothstep(0.0, 0.10, e) + 1.6 * smoothstep(0.0, 0.05, e) + 0.9 * (rng.uniform(0, 1, 361)[GD] - 0.5) * smoothstep(0, 0.12, g) + 1.5 * fbm(N, 7207, 3, 40, beta=1.9) + 0.30 * fbm(N, 7208, 40, 200, beta=1.0)
    H = blur_wrap(H, 1.0)
    Nn = normals_from_height(H * 0.85)
    tone = smoothstep(-1.7, 1.7, fbm(N, 7209, 2, 40, beta=1.8))
    col = mix(hexrgb('#6f685d'), hexrgb('#9b9382'), tone) * (0.88 + 0.22 * lev)[..., None]
    col = over(col, hexrgb('#8a6a4a'), smoothstep(0.9, 2.0, fbm(N, 7210, 2, 18, beta=2.0)) * 0.35)      # rust
    col = over(col, hexrgb('#565550'), smoothstep(0.7, 1.9, fbm(N, 7211, 3, 22, beta=2.0)) * 0.4)
    col = col * (0.42 + 0.62 * relief(Nn, 225, 47) * (0.55 + 0.45 * cast_shadow(H, 16, 40)))[..., None]
    col = over(col, hexrgb('#2a2620'), (1 - smoothstep(0.008, 0.035, e)) * 0.6)
    col = over(col, hexrgb('#3a352c'), (1 - smoothstep(0.01, 0.05, g)) * 0.22)
    # sand and dust in the low places and along the cracks
    low = smoothstep(0.3, 1.6, fbm(N, 7212, 3, 26, beta=1.8) + 0.8 * (1 - smoothstep(0.02, 0.16, e)))
    grit = hexrgb('#a59a83') * (0.86 + 0.10 * fbm(N, 7213, 90, 256, beta=0.3))[..., None]
    col = over(col, grit * (0.62 + 0.38 * relief(normals_from_height(0.8 * fbm(N, 7214, 14, 90, beta=1.5)), 225, 50))[..., None], low * 0.55)
    # scuffs: short pale scratches, most of them one way
    img = np.concatenate([col, np.ones((N, N, 1))], -1)
    for k in range(230):
        x, y = rng.uniform(0, N, 2)
        c = hexrgb(['#5b564c', '#b1a78f', '#7a7264', '#433f38'][rng.integers(4)]) * rng.uniform(0.85, 1.1)
        stamp(img, disc_patch(0.7 + 1.9 * rng.uniform() ** 3, c, hl=0.35, sh_op=0.45), x, y)
    return img[..., :3]


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'out/deep'
    os.makedirs(out, exist_ok=True)
    save_rgb(cave_floor(), f'{out}/cave-floor.png')
    print('cave-floor')

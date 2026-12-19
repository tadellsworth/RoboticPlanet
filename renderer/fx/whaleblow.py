"""The whale's blow (ART_GUIDE Batch 60): 8 frames of 128 x 192 in one strip, seen from above with the game's tilt, the
blowhole at the bottom centre (64, 180). A bushy two-lobed column rises, leans with the wind (to the right, as the
code's mist did) and drifts off as mist. Lit from the top-left, transparent.
  python3 fx/whaleblow.py <out_dir>   ->  <out_dir>/whale-blow.png (drawn by drawWhaleBlow, js/wildlife.js)"""
import os, sys, math
import numpy as np
from PIL import Image, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fxlib import Canvas, sheet, smooth

O = sys.argv[1] if len(sys.argv) > 1 else 'out/fx'; os.makedirs(O, exist_ok=True)
N, W, H, BX, BY = 8, 128, 192, 64, 180
rng = np.random.default_rng(41)
jit = [(rng.uniform(-1, 1), rng.uniform(-1, 1), int(rng.integers(0, 60))) for _ in range(40)]
frames = []
for f in range(N):
    t = f / (N - 1)
    cv = Canvas(W, H, 2)
    rise = float(smooth(0.0, 0.45, t + 0.08))
    top = 20 + 96 * rise                          # the column's height (px above the blowhole)
    dens = 0.95 * (1 - float(smooth(0.4, 1.02, t))) ** 1.3 + 0.04
    lean = 0.04 + 0.16 * t                          # the wind bends it over as it goes
    lift = 10 * float(smooth(0.5, 1.0, t))          # the last of it drifts up and away
    n = 10
    for i in range(n):
        u = (i + 0.5) / n
        h = top * u ** 0.85
        for side in (-1, 1):
            jx, jy, sd = jit[(i * 2 + (side > 0)) % len(jit)]
            x = BX + side * (3 + h * 0.11 * (0.55 + 0.5 * t)) + lean * h + jx * 2.5
            y = BY - h - lift + jy * 3
            r = 6 + h * 0.07 + 10 * t * (0.4 + u)
            d = dens * (0.45 + 0.75 * u) * (0.9 if side < 0 else 0.8)
            cv.puff(x, y, r, dens=d, albedo=(0.86, 0.92, 0.93), seed=sd, rot=t * 0.7 + u, soft=2.4, rough=0.16 + 0.08 * t)
    # the crown: the bushy head of the blow, where the two lobes meet and spread
    for k in range(5):
        jx, jy, sd = jit[30 + k]
        cv.puff(BX + lean * top + jx * (6 + 8 * t), BY - top - lift - 2 + jy * 5, 9 + 10 * t, dens=dens * 0.75, albedo=(0.9, 0.95, 0.96), seed=sd, rot=t, soft=2.4, rough=0.18)
    # the spray at the blowhole, early
    if t < 0.45:
        for k in range(4):
            jx, jy, sd = jit[35 + k]
            cv.puff(BX + jx * 7, BY - 3 + jy * 2, 6 + 4 * t, dens=0.6 * (1 - t / 0.45), albedo=(0.8, 0.88, 0.9), seed=sd, soft=2.2, rough=0.18)
    fr = cv.finish(bloom=(2, 4), bloomk=(0, 0)).astype(np.float32)
    # mist, not smoke: half the puffs' lit relief flattened toward the spray's own colour, and softened a pixel
    fr[..., :3] = fr[..., :3] * 0.5 + np.array([226, 238, 240], np.float32) * 0.5
    im = Image.fromarray(fr.clip(0, 255).astype(np.uint8), 'RGBA').convert('RGBa').filter(ImageFilter.GaussianBlur(1.1)).convert('RGBA')
    frames.append(np.asarray(im))
sheet(frames, N).save(os.path.join(O, 'whale-blow.png'))
print('whale-blow', N, 'frames', W, 'x', H)

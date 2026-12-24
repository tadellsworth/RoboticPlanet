"""The sea floor of the Grey Sound: ground (512 seamless over 4 x 4 tiles), its drifts and ripples (1024 seamless over
16 x 16 tiles, laid over the ground), rock (512), fertile ooze (512) and cliff (128 x 48, tiles left-right).

Ground: dark grey silt, fine and plain, with only grit and shell dust in it. Nothing in it is big enough to be seen
coming round again every four tiles; what the eye does see is in the drifts and in the bits scattered over it
(b/seabed.js).
Drifts: what the current makes of the silt: long soft banks, and fields of ripples that fade in and out. A grey picture,
mid grey where it changes nothing, laid over the ground with the "overlay" blend.
Rock: dark sea rock, grown over with crusts, sponges and tube worms, silt lying on its flat tops.
Fertile: rich dark ooze in soft banks, with young eelgrass and the holes of what lives in it.
The colours are plain daylight's, like every biome's: the game's own sea light makes them teal (js/ocean-bed-ui.js).

Run from renderer/:  PYTHONPATH=terrain python3 terrain/terrain_seafloor.py [ground drifts rock fertile cliff]
"""
import os
import sys
import numpy as np
from PIL import Image
from tex import *
from terrain_biomes import N, over, leaf_patch, cast_shadow, crag_height, ds_rgba
from terrain_alien import disc_patch, layered_face, jworley

OUT = os.environ.get('SEAFLOOR_OUT', 'out/art/biomes/seafloor')


# ============================================================================ GROUND

def seafloor_ground():
    rng = np.random.default_rng(601)
    # the silt: two close greys in small soft mottles, combed a little by the current (nothing broad: that is the
    # drifts' work)
    z = 0.7 * fbm(N, 6001, 7, 40, beta=1.7, aniso=(0.6, 1.3)) + 0.7 * fbm(N, 6002, 12, 70, beta=1.4)
    col = mix(hexrgb('#606563'), hexrgb('#757a73'), smoothstep(-1.7, 1.7, z))
    # its surface: soft worm-worked lumps, then grain by grain, every grain its own tone
    H = 1.0 * fbm(N, 6003, 10, 50, beta=1.8) + 0.35 * fbm(N, 6004, 40, 130, beta=1.1)
    F1, F2, ID = jworley(N, 150, 6020, warp=(1.5 * fbm(N, 6021, 30, 90, beta=1.0), 1.5 * fbm(N, 6022, 30, 90, beta=1.0)))
    tone = rng.uniform(-1, 1, 150 * 150)[ID]
    H += 0.34 * (0.6 - F1) * (1 + 0.5 * tone)
    lit = relief(normals_from_height(H), 225, 52)
    col = col * (0.62 + 0.38 * lit)[..., None] * (1 + 0.075 * tone)[..., None]
    col = col * (1 - 0.10 * (1 - smoothstep(0.02, 0.22, F2 - F1)))[..., None]
    # pits and grit: dark holes between the grains, pale shell dust, and a few warmer grains
    pit = rng.uniform(0, 1, 150 * 150)[ID]
    dot = 1 - smoothstep(0.30, 0.52, F1)
    col = over(col, hexrgb('#272d2d'), dot * (pit > 0.955) * 0.62)
    col = over(col, hexrgb('#b7bbb0'), dot * (pit < 0.028) * 0.62)
    col = over(col, hexrgb('#927d68'), dot * ((pit > 0.03) & (pit < 0.045)) * 0.55)
    img = np.concatenate([col, np.ones((N, N, 1))], -1)
    # small chips of shell and stone, evenly spread and all alike in weight, so none marks the repeat
    F = 13
    for a in range(F):
        for b in range(F):
            x, y = (a + rng.uniform(0.05, 0.95)) * N / F, (b + rng.uniform(0.05, 0.95)) * N / F
            c = hexrgb(['#a9aca2', '#454b4b', '#8f938b', '#3b4141', '#9c8d80'][rng.integers(5)]) * rng.uniform(0.85, 1.08)
            L = rng.uniform(1.5, 2.7)
            stamp(img, leaf_patch(L, L * rng.uniform(0.75, 1.0), rng.uniform(0, 3.1), c, c * 0.75, ss=4, shadow=(0.7, 0.8), sh_op=0.4), x, y)
    return img[..., :3]


# ============================================================================ DRIFTS (over 16 x 16 tiles)

def ripple_field(n, seed, waves, angle, spread, width):
    """Current ripples: noise kept to one wavelength and nearly one direction, which forks and joins as real ripples do.
    Returns its phase and its strength."""
    rng = np.random.default_rng(seed)
    k = np.fft.fftfreq(n) * n
    KX, KY = np.meshgrid(k, k)
    r = np.hypot(KX, KY)
    th = np.angle(np.exp(1j * (np.arctan2(KY, KX) - angle)))
    amp = np.exp(-((r - waves) / width) ** 2 - (th / spread) ** 2)      # (one side of the spectrum: the field comes out complex)
    f = np.fft.ifft2(amp * (rng.normal(size=(n, n)) + 1j * rng.normal(size=(n, n))))
    a = np.abs(f)
    return np.angle(f), a / (a.mean() + 1e-12)


def seafloor_drifts():
    n = 1024
    # the ripples: a steep side away from the current and a long one toward it, in broad fields that fade in and out
    ph, a = ripple_field(n, 6101, 16 / 0.40, np.pi / 2 - 0.22, 0.26, 6.5)
    ph2, a2 = ripple_field(n, 6102, 16 / 0.85, np.pi / 2 - 0.34, 0.24, 3.2)
    saw = lambda p: np.cos(p + 0.35 * np.sin(p))
    field = lambda s, lo, hi: smoothstep(lo, hi, fbm(n, s, 2, 8, beta=1.7))
    m1, m2 = field(6103, -1.0, 1.0), field(6104, -1.2, 0.9)
    H = 0.62 * saw(ph) * np.clip(a, 0.2, 1.4) * m1 + 1.35 * saw(ph2) * np.clip(a2, 0.2, 1.4) * m2
    # the banks: long low swells of silt lying across the current
    swell = fbm(n, 6105, 3, 14, beta=1.6, aniso=(0.6, 1.5), angle=0.22)
    H = blur_wrap(H, 1.3) + 3.0 * swell + 0.5 * fbm(n, 6106, 10, 50, beta=1.8)
    lit = relief(normals_from_height(H), 225, 46)
    # finer silt lies pale on the banks and in the lee of the ripples
    v = 0.5 + 0.60 * (lit - 1) + 0.018 * swell + 0.016 * saw(ph2) * m2 + 0.014 * fbm(n, 6108, 12, 60, beta=1.4)
    d = v - v.mean()
    return 0.5 + 0.17 * np.tanh(d / 0.20)                                # (soft: no single hollow stands out, so the repeat can't be seen)


# ============================================================================ ROCK

def seafloor_rock():
    rng = np.random.default_rng(630)
    # worn boulders of dark rock wedged together, their edges long rounded off, with cracks and borings
    H0, edge, r = crag_height(6301, n_blocks=17, amp=30)
    F1, F2, ID = jworley(N, 9, 6306, jit=0.95, warp=(9 * fbm(N, 6307, 3, 14, beta=1.8), 9 * fbm(N, 6308, 3, 14, beta=1.8)))
    e2 = F2 - F1
    dome = np.sqrt(np.clip(e2, 0, 0.55) / 0.55) * (12 + 9 * rng.uniform(0, 1, 81)[ID])
    H = 0.55 * blur_wrap(H0, 2.2) + dome + 1.0 * fbm(N, 6309, 14, 90, beta=1.6) + 0.35 * fbm(N, 6311, 60, 220, beta=0.9)
    Nn = normals_from_height(H * 0.85)
    shc = cast_shadow(H, 26, 40)
    shade = 0.20 + 1.05 * lambert(Nn, 225, 46) * (0.3 + 0.7 * shc)
    z = fbm(N, 6302, 3, 60, beta=1.8)
    base = mix(hexrgb('#3f4647'), hexrgb('#5c6462'), smoothstep(-1.3, 1.3, z)) * (0.86 + 0.28 * rng.uniform(0, 1, 81)[ID])[..., None]
    base = base * (1 + 0.07 * fbm(N, 6303, 60, 256, beta=0.6))[..., None]
    base = over(base, hexrgb('#1f2627'), smoothstep(1.9, 2.5, fbm(N, 6304, 90, 256, beta=0.2)) * 0.6)      # borings
    up = smoothstep(0.55, 0.95, Nn[..., 2])
    # what grows on it: thin crusts with paler edges, mauve, buff and grey-green, each in its own few places
    for s, c1, c2, lo in ((6310, '#5b4248', '#8a686e', 1.55), (6320, '#645b48', '#938868', 1.75), (6330, '#46594f', '#74907f', 1.45)):
        f = fbm(N, s, 4, 40, beta=1.9) + 0.16 * fbm(N, s + 1, 40, 160, beta=1.0)
        m = smoothstep(lo, lo + 0.10, f) * (0.3 + 0.7 * up)
        rim = smoothstep(lo, lo + 0.08, f) * (1 - smoothstep(lo + 0.12, lo + 0.34, f))
        tone = mix(hexrgb(c1), hexrgb(c2), np.clip(0.3 + 0.12 * fbm(N, s + 2, 60, 256, beta=0.4) + 0.5 * rim, 0, 1))
        base = over(base, tone, m * 0.75)
    col = base * shade[..., None]
    col = over(col, hexrgb('#080c0e'), (1 - smoothstep(0.02, 0.13, e2)) * 0.72)
    # silt settled on the flats
    flat = smoothstep(0.80, 0.97, blur_wrap(Nn[..., 2], 2.5)) * smoothstep(0.1, 1.0, fbm(N, 6340, 5, 40, beta=1.8))
    ds = hexrgb('#7b807a') * (0.5 + 0.5 * relief(normals_from_height(0.5 * blur_wrap(H, 2) + 0.5 * fbm(N, 6341, 30, 200, beta=1.0)), 225, 50) * (0.4 + 0.6 * shc))[..., None]
    col = over(col, ds, flat * 0.62)
    img = np.concatenate([col, np.ones((N, N, 1))], -1)
    # tube worms in small knots, barnacles, and a few round sponges
    for k in range(15):
        x, y = rng.uniform(0, N, 2)
        for _ in range(rng.integers(5, 14)):
            c = hexrgb(['#cfcbbd', '#b7b3a4', '#ddd6c6'][rng.integers(3)]) * rng.uniform(0.62, 0.9)
            stamp(img, disc_patch(rng.uniform(1.3, 2.5), c, ring=1.1, sh_op=0.5, shadow=(0.8, 1.0)), x + rng.normal(0, 7), y + rng.normal(0, 6))
    for k in range(20):
        x, y = rng.uniform(0, N, 2)
        c = hexrgb(['#a8653f', '#8c8a5a', '#8e5f77', '#b08a4e'][rng.integers(4)]) * rng.uniform(0.75, 1.0)
        for _ in range(rng.integers(1, 4)):
            stamp(img, disc_patch(rng.uniform(2.6, 5.4), c, hl=0.25, rim_dark=0.45, sh_op=0.55, shadow=(1.6, 1.9)), x + rng.normal(0, 7), y + rng.normal(0, 6))
    return img[..., :3]


# ============================================================================ FERTILE OOZE

def seafloor_fertile():
    """Rich ooze, grown over with eelgrass: warmer and greener than the silt but no darker (in the sea's light a dark brown
    was a black hole), without rows, and thin in places, so its edge fades into the silt."""
    rng = np.random.default_rng(640)
    lump = fbm(N, 6403, 8, 60, beta=1.6)
    patch = fbm(N, 6405, 2, 9, beta=1.8)
    F1, F2, ID = jworley(N, 70, 6420, warp=(3 * fbm(N, 6421, 12, 60, beta=1.2), 3 * fbm(N, 6422, 12, 60, beta=1.2)))
    H = 2.6 * lump + 1.1 * (0.6 - F1) + 0.5 * fbm(N, 6404, 60, 256, beta=0.8)
    lit = relief(normals_from_height(H), 225, 46)
    base = mix(hexrgb('#5a5a48'), hexrgb('#82816a'), smoothstep(-1.5, 1.6, lump + 0.5 * patch))
    base = over(base, hexrgb('#5f8763'), smoothstep(-0.6, 1.4, patch) * 0.6)                               # a green film
    base = base * (1 + 0.09 * fbm(N, 6406, 80, 256, beta=0.3))[..., None]
    col = base * (0.55 + 0.45 * lit)[..., None]
    col = over(col, hexrgb('#b9bda4'), smoothstep(2.4, 3.0, fbm(N, 6407, 100, 256, beta=0.1)) * 0.45)
    img = np.concatenate([col, np.ones((N, N, 1))], -1)
    # burrows: a small dark hole in a low cast
    for k in range(26):
        x, y = rng.uniform(0, N, 2)
        stamp(img, disc_patch(rng.uniform(3.0, 4.6), hexrgb('#7d785f') * rng.uniform(0.85, 1.05), hl=0.14, rim_dark=0.3, sh_op=0.45, shadow=(1.0, 1.2)), x, y)
        stamp(img, disc_patch(rng.uniform(1.0, 1.7), hexrgb('#14160f'), sh_op=0.0), x - 0.3, y - 0.3)
    # eelgrass in tufts of every size, thick in some places and thin in others, all bent one way by the water: from the top
    # of the picture down, so each lies over the one behind it
    F, spots = 21, []
    for a in range(F):
        for b in range(F):
            x, y = (a + rng.uniform(0, 1)) * N / F, (b + rng.uniform(0, 1)) * N / F
            th = patch[int(y) % N, int(x) % N]
            if rng.uniform(0, 1) < 0.50 + 0.36 * th:
                spots.append((y, x, th))
    for y, x, th in sorted(spots):
        big = rng.uniform(0.7, 1.15) + 0.14 * th
        shade = rng.uniform(0.8, 1.1)
        for k in range(int(rng.integers(8, 17) * big)):
            c = mix(hexrgb('#4c8a63'), hexrgb('#a5dc9a'), rng.uniform(0, 1) ** 1.3) * shade
            L = rng.uniform(14, 31) * big
            ang = -np.pi / 2 + 0.42 + rng.normal(0, 0.5)
            stamp(img, leaf_patch(L, rng.uniform(1.4, 2.3), ang, c, c * 1.3, ss=4, shadow=(1.4, 2.0), sh_op=0.5), x + rng.normal(0, 4.4 * big) + np.cos(ang) * L * 0.42, y + rng.normal(0, 2.2) + np.sin(ang) * L * 0.42)
    return img[..., :3]


# ============================================================================ CLIFF (128 x 48, tiles left-right)

def seafloor_cliff():
    ss = 4
    Wc, Hc = 128 * ss, 48 * ss
    rng = np.random.default_rng(650)
    ys, xs = np.mgrid[0:Hc, 0:Wc] / ss
    yn = ys / 48.0

    def pfbm(seed, f_lo, f_hi, beta=2.0, aniso=(1, 1)):
        return fbm(Wc, seed, f_lo, f_hi, beta=beta, aniso=aniso)[:Hc]
    col = layered_face(Wc, Hc, ss, rng, 6500, ['#3f4646', '#58605d', '#4a5251', '#353c3d', '#666c66'], joint_col='#0a0f10')
    if isinstance(col, tuple):
        col = col[0]
    col = np.asarray(col)[..., :3].copy()
    # crusts and growth hang under the ledges
    for s, c1, lo in ((6510, '#5b4248', 1.5), (6520, '#4f665a', 1.5), (6530, '#6e6550', 1.7)):
        f = pfbm(s, 4, 60, 1.5) + 0.3 * pfbm(s + 1, 40, 160, 1.0)
        col = over(col, hexrgb(c1) * (0.75 + 0.15 * pfbm(s + 2, 60, 240, 0.4))[..., None], smoothstep(lo, lo + 0.15, f) * 0.6)
    col = col * (1 - 0.62 * smoothstep(0.3, 1.0, yn))[..., None]
    # a soft lip of silt over the edge, running down in a few falls
    mt = 5 + 1.8 * pfbm(6540, 3, 24) + 6 * smoothstep(0.7, 1.7, pfbm(6541, 5, 26, 1.5))
    lip = mix(hexrgb('#8b9088'), hexrgb('#5b615d'), smoothstep(0, 1, ys / np.maximum(mt, 1))) * (1 + 0.05 * pfbm(6542, 60, 240, 0.4))[..., None]
    under = (1 - smoothstep(mt + 0.3, mt + 3.2, ys)) * smoothstep(mt - 0.6, mt + 0.3, ys)
    col = over(col, hexrgb('#0a0f10'), under * 0.5)
    col = over(col, lip, 1 - smoothstep(mt - 1.4, mt + 0.8, ys))
    return downsample(col, ss)


JOBS = {'ground': seafloor_ground, 'drifts': seafloor_drifts, 'rock': seafloor_rock, 'fertile': seafloor_fertile, 'cliff': seafloor_cliff}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for k in (sys.argv[1:] or JOBS):
        img = JOBS[k]()
        if img.ndim == 2:
            Image.fromarray((img * 255 + 0.5).astype(np.uint8), 'L').save(f'{OUT}/{k}.png')
        else:
            save_rgb(img, f'{OUT}/{k}.png')
        print(k, img.shape, 'mean', (np.clip(img, 0, 1).reshape(-1, img.shape[2] if img.ndim == 3 else 1).mean(0) * 255).round(1))

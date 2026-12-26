"""The pictures made.py makes, into the game's art as WebP:  python install_made.py <outDir> [name,name...]

    art/landmarks/lm-<name>.webp, art/tod/<hour>/landmarks/lm-<name>.webp, and lm-sign-glow.webp (its lettering's light alone, by day only)

Each keeps to about twice the bytes of the picture it took the place of (MOST, KB): the quality comes down till it does. Needs cwebp (Debian's `webp`).
A long shadow that would be cut by the picture's edge fades out before it, and the wide soft edge of the hull's sand is smoothed (SOFT), or
the few levels of alpha there is room for show as steps round it.
"""
import os
import subprocess
import sys
import numpy as np
from scipy import ndimage
from PIL import Image

ART = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'art')
MOST = {'hull': 36, 'wreck-survey': 28, 'wreck-kestrel': 34, 'wreck-halvard': 40, 'shaft': 12, 'sign': 7, 'house': 6, 'dam-pool': 7, 'dam': 28, 'town': 27}
SOFT = ('hull',) # (the wrecks lie among clods and reeds: hard edges, better left)


def let_go(png, soft):
    """The picture with nothing cut at its edges: shadow fades out over the last 8 percent, a pebble or leaf over the last 1.5."""
    A = np.array(Image.open(png).convert('RGBA'))
    a = A[..., 3].astype(float)
    h, w = a.shape
    y, x = np.mgrid[0:h, 0:w]
    for side, d in ((a[0], y), (a[-1], h - 1 - y), (a[:, 0], x), (a[:, -1], w - 1 - x)):
        if side.max() > 6:
            for much, which in ((0.08, a < 236), (0.015, a >= 236)):
                t = np.clip(d / (much * max(w, h)), 0, 1)
                a = np.where(which, a * t * t * (3 - 2 * t), a)
    if soft: # (whatever ends hard, a stalk or a sheet of metal, stays as it is)
        a = np.clip((a - 3) / 232, 0, 1) * 255
        b = ndimage.gaussian_filter(a, 3)
        hard = np.clip((ndimage.gaussian_filter(ndimage.maximum_filter(np.abs(a - b), 3), 1) - 14) / 20, 0, 1)
        a = a * hard + b * (1 - hard)
        a = np.where(a > 250, 255, np.where(a < 3, 0, a))
    A[..., 3] = np.round(a)
    to = png[:-4] + '.edge'
    Image.fromarray(A).save(to, 'PNG')
    return to


def save(png, to, most, soft):
    png = let_go(png, soft)
    for q in range(86, 28, -3): # (reeds and leaves are mostly edge: their alpha gives way first)
        subprocess.run(['cwebp', '-quiet', '-m', '6', '-pass', '6', '-sharp_yuv', '-q', str(q), '-alpha_q', str(71 if soft else 60 if q > 78 else 20 if q > 50 else 8), '-metadata', 'none', png, '-o', to], check=True)
        if os.path.getsize(to) <= most * 1024:
            break
    os.remove(png)
    return q, os.path.getsize(to)


def main():
    out, only = sys.argv[1], sys.argv[2].split(',') if len(sys.argv) > 2 else None
    total = 0
    for hour in ('day', 'morning', 'evening', 'night'):
        d = os.path.join(out, hour)
        for f in sorted(os.listdir(d)) if os.path.isdir(d) else []:
            n = f[:-4]
            if not f.endswith('.png') or (only and n not in only) or (n == 'sign-glow' and hour != 'day'): # (light needs one hour)
                continue
            to = os.path.join(ART, 'landmarks' if hour == 'day' else f'tod/{hour}/landmarks', f'lm-{n}.webp')
            q, size = save(os.path.join(d, f), to, next((v for k, v in MOST.items() if n.startswith(k)), 30), n.startswith(SOFT))
            total += size
            print(f'{hour:8} lm-{n}.webp  {size / 1024:.1f} KB at quality {q}')
    print(f'{total / 1024:.0f} KB in all')


if __name__ == '__main__':
    main()

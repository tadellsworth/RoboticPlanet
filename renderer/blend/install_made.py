"""The pictures made.py makes, into the game's art as WebP:  python install_made.py <outDir> [name,name...]

    art/landmarks/lm-<name>.webp, art/tod/<hour>/landmarks/lm-<name>.webp, and lm-sign-glow.webp (its lettering's light alone)

Each keeps to about twice the bytes of the picture it took the place of (MOST, KB): the quality comes down till it does. Needs cwebp (Debian's `webp`).
"""
import os
import subprocess
import sys

ART = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'art')
MOST = {'hull': 36, 'wreck-survey': 28, 'wreck-kestrel': 34, 'wreck-halvard': 40, 'shaft': 12, 'sign': 7, 'house': 6, 'dam': 26, 'town': 27}


def save(png, to, most):
    for q in range(86, 28, -3): # (reeds and leaves are mostly edge: their alpha gives way first)
        subprocess.run(['cwebp', '-quiet', '-m', '6', '-pass', '6', '-sharp_yuv', '-q', str(q), '-alpha_q', str(60 if q > 78 else 20 if q > 50 else 8), '-metadata', 'none', png, '-o', to], check=True)
        if os.path.getsize(to) <= most * 1024:
            break
    return q, os.path.getsize(to)


def main():
    out, only = sys.argv[1], sys.argv[2].split(',') if len(sys.argv) > 2 else None
    total = 0
    for hour in ('day', 'morning', 'evening', 'night'):
        d = os.path.join(out, hour)
        for f in sorted(os.listdir(d)) if os.path.isdir(d) else []:
            n = f[:-4]
            if not f.endswith('.png') or (only and n not in only):
                continue
            to = os.path.join(ART, 'landmarks' if hour == 'day' else f'tod/{hour}/landmarks', f'lm-{n}.webp')
            q, size = save(os.path.join(d, f), to, next((v for k, v in MOST.items() if n.startswith(k)), 30))
            total += size
            print(f'{hour:8} lm-{n}.webp  {size / 1024:.1f} KB at quality {q}')
    print(f'{total / 1024:.0f} KB in all')


if __name__ == '__main__':
    main()

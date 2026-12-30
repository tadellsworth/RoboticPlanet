#!/usr/bin/env python3
# usage (from renderer/): python3 whitehands/render.py [--only harrow-slam,scuttler] [--tods day,night] [--jobs 4]
# Renders the White Hands' frames (suite.py) and stages them in whitehands/art, laid out and named exactly as the game's
# art/ folder: bots/<key>.webp, tod/<time>/bots/<key>.webp and bots/<key>-glow.webp (the light alone, one gain a creature).
# The renders themselves stay in out/whitehands: a frame already there is not rendered again (delete it to redo it).
import os, subprocess, sys
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageFilter
H = os.path.dirname(os.path.abspath(__file__)); os.chdir(os.path.join(H, '..')); sys.path.insert(0, H)
from suite import frames
a = sys.argv[1:]; opt = lambda k, d: a[a.index(k) + 1] if k in a else d
ONLY = [x for x in opt('--only', '').split(',') if x]; TODS = opt('--tods', 'day,morning,evening,night').split(','); J = int(opt('--jobs', 4))
OUT, ART = 'out/whitehands', os.path.join(H, 'art'); os.makedirs(OUT, exist_ok=True)
F = [f for f in frames() if not ONLY or any(f[0].startswith(o) for o in ONLY)]
todo = []
for key, c, an, tt in F:  # (a frame at each time of day in turn: its body is built once, murmur_dark.js meshed)
    for t in TODS:
        n = key + ('' if t == 'day' else '--' + t)
        if not os.path.exists(f'{OUT}/{n}.png'): todo.append((n, f"murmur_dark:::{n}:v=mask&c={'bat&look=lantern&w=15.6' if c == 'lantern' else c}&a={an}&t={tt}&charge=0.3&det={1.25 if c in ('harrow', 'lantern') else 1.45}" + ('' if t == 'day' else f'&tod={t}')))
def batch(L):
    r = subprocess.run(['node', 'run.js', OUT, *[q for _, q in L]], capture_output=True, text=True)
    if 'ERROR' in r.stdout + r.stderr: print((r.stdout + r.stderr)[:2000], flush=True)
    subprocess.run(['python3', 'compose_any.py', OUT, *[n for n, _ in L], '--b1', '5', '--b2', '16', '--glow', '1.0'], check=True, capture_output=True)
    print(f'{len(L)} done, last {L[-1][0]}', flush=True)
with ThreadPoolExecutor(J) as ex: list(ex.map(batch, [todo[i:i + 12] for i in range(0, len(todo), 12)]))

def glow(path, px):  # the glow pass bloomed: a sharp core and two halos
    g = np.asarray(Image.open(path).convert('RGBA')).astype(np.float32) / 255; col = g[..., :3] * g[..., 3:4]; k = g.shape[0] / 1024
    im = Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)); b = [np.asarray(im.filter(ImageFilter.GaussianBlur(r * k))).astype(np.float32) / 255 for r in (5, 16)]
    v = 0.7 * col + b[0] + 0.9 * b[1]; q = v.shape[0] // px; return v.reshape(px, q, px, q, 3).mean(axis=(1, 3))
def save(im, rel, q):
    p = os.path.join(ART, rel); os.makedirs(os.path.dirname(p), exist_ok=True); im.save(p, 'WEBP', quality=q, method=6)
def stage(f):
    key, c, an, _ = f; px = 512 if c in ('harrow', 'lantern') else 256
    for t in TODS:
        p = f"{OUT}/{key}{'' if t == 'day' else '--' + t}.png"
        if not os.path.exists(p): continue
        im = Image.open(p).convert('RGBA')
        if key.startswith('murmur-dead'): w = round(im.width * 1.2 / 2) * 2; b = Image.new('RGBA', (w, w)); b.paste(im, ((w - im.width) // 2,) * 2); im = b  # (the game draws the dead 1.2 times the living one's frame)
        a = np.asarray(im).astype(np.float32); pm = Image.fromarray(np.concatenate([a[..., :3] * a[..., 3:] / 255, a[..., 3:]], -1).round().astype(np.uint8), 'RGBA').resize((px, px), Image.LANCZOS)
        a = np.asarray(pm).astype(np.float32); im = Image.fromarray(np.concatenate([np.clip(a[..., :3] * 255 / np.maximum(a[..., 3:], 1), 0, 255), a[..., 3:]], -1).round().astype(np.uint8), 'RGBA')
        save(im, ('' if t == 'day' else f'tod/{t}/') + f'bots/{key}.webp', 66 if c not in ('harrow', 'lantern') else 60)
    p = f'{OUT}/{key}--night.glow.png'
    return (key, c, glow(p, px)) if os.path.exists(p) and not key.startswith('murmur-dead') else None
if '--no-stage' not in a:
    with ThreadPoolExecutor(4) as ex: G = [g for g in ex.map(stage, F) if g]
    for c in {g[1] for g in G}:
        W = np.concatenate([g[2].max(-1).ravel() for g in G if g[1] == c and g[0].startswith(c + '-f') and not g[0].startswith(c + '-fall')] or [np.zeros(1)]); pk = np.percentile(W[W > 0.004], 99.7) if (W > 0.004).any() else 0
        if not pk: continue
        gain = min(14.0, 1 / pk); print(c, 'glow gain', round(float(gain), 2))
        for key, cc, v in G:
            if cc != c: continue
            v = np.clip(v * gain, 0, 1); al = v.max(-1, keepdims=True); rgb = np.where(al > 1e-3, v / np.maximum(al, 1e-3), 0)
            save(Image.fromarray((np.concatenate([rgb, al], -1) * 255 + 0.5).astype(np.uint8), 'RGBA'), f'bots/{key}-glow.webp', 65)

#!/usr/bin/env python3
"""Orbital platforms' bridge control box: a steel console on a plinth, its screen in its holder's colour, a lever at its right, a state lamp on a mast.

  nice -n 10 python3 renderer/terrain/space_box.py <out> [pixels a side, 256]

Writes <out>/obox.webp, obox-up.webp (nobody's), obox@0, @1, obox-up@0, @1 (the first two players') -> art/space/ under the same names.
256 x 256, 192 px a tile, 57 degree view like the buildings, the tile's middle at (0.5, 0.6145). A few solids (distance functions) met by a ray for
each point of the picture, three to a pixel each way: sun from the upper left, a shadow on the deck, the sky's light where it reaches. About 1 min each."""
import os, subprocess, sys
import numpy as np
from PIL import Image

E = np.radians(57); X = np.array([1.0, 0, 0]); D = np.array([0, -np.cos(E), -np.sin(E)]); U = np.array([0, -np.sin(E), np.cos(E)])
SUN = np.array([-0.60, -0.50, 0.80]); SUN /= np.linalg.norm(SUN)
SLOPE = np.radians(27); PN = np.array([0, np.sin(SLOPE), np.cos(SLOPE)]); PV = np.array([0, np.cos(SLOPE), -np.sin(SLOPE)]); PO = np.array([-0.035, -0.045, 0.345]) # the desk: its normal, down it, its middle
X, D, U, SUN, PN, PV, PO = (v.astype(np.float32) for v in (X, D, U, SUN, PN, PV, PO))
TEAM = {'': (0.80, 0.90, 1.0), '@0': (0.16, 0.80, 0.98), '@1': (1.0, 0.26, 0.28)}

def box(p, c, h, r=0.0):
    q = np.abs(p - np.array(c, np.float32)) - (np.array(h, np.float32) - np.float32(r)); return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
def rod(p, a, b, r):
    a, b = np.array(a, np.float32), np.array(b, np.float32); u = p - a; v = b - a; t = np.clip(u @ v / (v @ v), 0, 1); return np.linalg.norm(u - t[..., None] * v, axis=-1) - r
def desk(p):  # across the desk, down it, above it
    q = p - PO; return np.stack([q[..., 0], q @ PV, q @ PN], -1)

def parts(p, up):
    q = desk(p); L = []
    L.append((1, box(p, (0, 0.015, 0.03), (0.435, 0.335, 0.03), 0.010)))
    body = np.maximum(box(p, (-0.035, -0.055, 0.21), (0.335, 0.215, 0.20), 0.012), q[..., 2])
    body = np.maximum(body, -box(p, (-0.035, 0.175, 0.075), (0.29, 0.045, 0.055)))                      # room for the feet
    body = np.maximum(body, -box(q, (-0.03, -0.045, 0.0), (0.235, 0.105, 0.016), 0.006))                # the screen's well
    L.append((2, body))
    frame = np.maximum(box(q, (-0.03, -0.045, 0.002), (0.262, 0.130, 0.010), 0.006), -box(q, (-0.03, -0.045, 0.0), (0.236, 0.104, 0.05), 0.004)); L.append((3, frame))
    L.append((4, box(q, (-0.03, -0.045, -0.013), (0.235, 0.105, 0.004))))                                # the screen
    keys = np.full(p.shape[:-1], 9.0)
    for n in range(5): keys = np.minimum(keys, box(q, (-0.20 + n * 0.062, 0.128, 0.004), (0.022, 0.016, 0.010), 0.004))
    L.append((5, keys)); L.append((6, box(q, (0.135, 0.128, 0.004), (0.030, 0.018, 0.010), 0.005)))
    L.append((3, box(p, (-0.035, -0.255, 0.30), (0.345, 0.030, 0.17), 0.010)))                           # the hood behind
    L.append((2, box(p, (0.350, -0.055, 0.15), (0.048, 0.150, 0.12), 0.012)))                            # the lever's housing
    tip = (0.352, -0.165, 0.535) if up else (0.352, 0.165, 0.330)
    L.append((7, np.minimum(rod(p, (0.352, -0.045, 0.23), tip, 0.014), rod(p, (0.315, -0.045, 0.235), (0.389, -0.045, 0.235), 0.034))))
    L.append((8, rod(p, (tip[0] - 0.035, tip[1], tip[2]), (tip[0] + 0.035, tip[1], tip[2]), 0.030)))
    L.append((7, np.minimum(rod(p, (-0.385, -0.215, 0.03), (-0.385, -0.215, 0.45), 0.016), rod(p, (-0.385, -0.215, 0.09), (-0.385, -0.215, 0.10), 0.034))))
    L.append((9, rod(p, (-0.385, -0.215, 0.465), (-0.385, -0.215, 0.490), 0.027)))                       # the state lamp
    pipe = np.minimum(rod(p, (-0.40, -0.02, 0.075), (-0.40, 0.23, 0.075), 0.022), rod(p, (-0.40, -0.02, 0.075), (-0.33, -0.10, 0.16), 0.022)); L.append((10, pipe))
    b = np.full(p.shape[:-1], 9.0)
    for x in (-0.40, 0.40):
        for y in (0.315, -0.285): b = np.minimum(b, rod(p, (x, y, 0.055), (x, y, 0.062), 0.014))
    L.append((7, b)); return L
def dist(p, up): return np.min([d for _, d in parts(p, up)], 0)

G = np.random.default_rng(68).random((64, 64, 64)).astype(np.float32)
def noise(p, f):
    q = p * f + 20; i = np.floor(q).astype(int); t = q - i; t = t * t * (3 - 2 * t); out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): out = out + G[(i[..., 0] + a) % 64, (i[..., 1] + b) % 64, (i[..., 2] + c) % 64] * np.abs(1 - a - t[..., 0]) * np.abs(1 - b - t[..., 1]) * np.abs(1 - c - t[..., 2])
    return out
def step(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def normal(p, up, e):
    return (lambda n: n / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9))(np.stack([dist(p + v, up) - dist(p - v, up) for v in np.eye(3) * e], -1))
def shade(p, up, n=22):  # how much of the sun gets here (soft at its edge)
    t = np.full(len(p), 0.012); k = np.ones(len(p))
    for _ in range(n): d = dist(p + t[:, None] * SUN, up); k = np.minimum(k, 26 * d / t + 0.5); t += np.clip(d, 0.010, 0.08)
    return step(0, 1, np.clip(k, 0, 1))
def sky(p, n, up):
    a = 1.0
    for h, w in ((0.02, 1.0), (0.05, 0.75), (0.11, 0.55), (0.2, 0.35)): a = a - w * np.clip(h - dist(p + n * h, up), 0, 1) / h * 0.32
    return np.clip(a, 0.06, 1)

def screen(q, col):  # a bridge drawn on it: two banks, the span between, bars beside
    u, v = (q[:, 0] + 0.03) / 0.235, (q[:, 1] + 0.045) / 0.105; c = np.array(col); g = 0.20 + 0.06 * (1 - v)
    ink = lambda m: np.clip(m, 0, 1); line = lambda d, w: ink(1 - np.abs(d) / w); inb = lambda a, b, x: ((x > a) & (x < b)).astype(float)
    g = g + 0.05 * (np.modf((v + 2) * 9)[0] < 0.5) + 0.9 * line(np.maximum(np.abs(u + 0.66) - 0.17, np.abs(v) - 0.55), 0.05) + 0.9 * line(np.maximum(np.abs(u - 0.18) - 0.17, np.abs(v) - 0.55), 0.05)
    g = g + 0.95 * inb(-0.49, 0.01, u) * (line(v + 0.2, 0.10) + line(v - 0.2, 0.10)) + 0.55 * inb(-0.49, 0.01, u) * inb(-0.2, 0.2, v) * (np.modf((u + 2) * 9)[0] < 0.45)
    for k, w in enumerate((0.42, 0.26, 0.36, 0.18)): g = g + 0.8 * inb(0.47, 0.47 + w, u) * line(v + 0.55 - k * 0.36, 0.13)
    edge = np.clip(1 - np.maximum(np.abs(u), np.abs(v)) ** 8, 0, 1); g = np.clip(g, 0, 1.1) * (0.4 + 0.6 * edge); return g[:, None] * c * 1.25 + (np.clip(g - 0.75, 0, 1) ** 1.2)[:, None] * 0.7

def paint(side, up, team, S=3):
    n = side * S; y, x = (np.mgrid[0:n, 0:n] + 0.5) / n; K = 1 / 0.7504
    O = (x - 0.5)[..., None] * K * X - (y - 0.6145)[..., None] * K * U - 2 * D; O = O.reshape(-1, 3).astype(np.float32); t = np.full(len(O), 1.1, np.float32); q = O @ U; live = np.where((np.abs(O[:, 0]) < 0.45) & (np.abs(q - 0.10) < 0.52))[0]; rest = np.ones(len(O), bool); rest[live] = False # (nothing of the box lies outside)
    t[rest] = (O[rest, 2] / np.sin(E))
    for _ in range(70):
        p = O[live] + t[live][:, None] * D; d = np.minimum(dist(p, up), p[:, 2] / np.sin(E)); t[live] += d; live = live[d > 0.0008]
        if not len(live): break
    P = (O + t[:, None] * D).astype(np.float32); pz = P[:, 2]; rgb = np.zeros((len(O), 3)); al = np.zeros(len(O)); ground = pz < 0.002
    g = np.where(ground & (P[:, 0] > -0.5) & (P[:, 0] < 0.66) & (np.abs(P[:, 1]) < 0.62))[0]; sh = 1 - shade(P[g] + np.float32([0, 0, 0.002]), up, 30); oc = 1 - sky(P[g], np.array([0, 0, 1.0]), up); far = 1 - step(0.42, 0.64, np.maximum(np.abs(P[g, 0]), P[g, 1] * 1.25)); al[g] = np.clip(0.72 * sh * far + 0.75 * oc, 0, 0.82); rgb[g] = (0.018, 0.022, 0.035)
    h = np.where(~ground)[0]
    for a in np.array_split(h, max(1, len(h) // 60000)):
        p = P[a]; L = parts(p, up); m = np.array([k for k, _ in L])[np.argmin([d for _, d in L], 0)]; N = normal(p, up, 0.0012); W = normal(p, up, 0.012); edge = step(0.06, 0.45, 1 - (N * W).sum(-1))
        n1, n2, n3 = noise(p, 7), noise(p, 23), noise(p, 71); q = desk(p); top = N[:, 2] > 0.8; front = N[:, 1] > 0.8; col = np.zeros((len(a), 3)); lit = np.zeros((len(a), 3)); gl = np.full(len(a), 0.10)
        def put(k, c): col[m == k] = c if np.ndim(c) == 1 else c[m == k]
        paintc = np.array([0.150, 0.172, 0.205]); steel = np.array([0.36, 0.375, 0.40]); wear = np.clip(edge * step(0.32, 0.62, n2 * 0.6 + n1 * 0.4) * 1.1 + 0.7 * step(0.70, 0.78, n2 * 0.55 + n1 * 0.45), 0, 1)
        base = paintc * (0.62 + 0.70 * n1)[:, None] * (0.94 + 0.12 * n3)[:, None]
        put(2, base); put(3, base * 0.62); put(1, base * 0.78); put(7, steel * (0.75 + 0.4 * n2)[:, None]); put(10, np.array([0.085, 0.09, 0.10]) * (0.8 + 0.4 * n2)[:, None]); put(5, np.array([0.27, 0.285, 0.30])); put(6, np.array([0.46, 0.27, 0.05]))
        rim = np.maximum(np.abs(p[:, 0]) - 0.345, np.abs(p[:, 1] - 0.015) - 0.250) # the stripes: a band round the plinth's top, rubbed away where feet go
        band = (m == 1) & top & (rim > 0) & (rim < 0.066); st = step(0.46, 0.54, np.abs(np.modf((p[:, 0] + p[:, 1] + 4) * 7.5)[0] * 2 - 1)); hz = np.array([0.055, 0.055, 0.06]) + (np.array([0.46, 0.31, 0.045]) - 0.055) * st[:, None]; keep = 1 - step(0.50, 0.68, n2 * 0.5 + n1 * 0.5) * 0.85; col[band] = (hz * keep[:, None] + base * 0.7 * (1 - keep[:, None]))[band]
        w = np.isin(m, (1, 2, 3)); col[w] = (col * (1 - wear * 0.75)[:, None] + steel * (wear * 0.75)[:, None])[w]
        run = step(0.52, 0.8, noise(p * [1, 1, 0.12], 30)) * step(0.34, 0.05, p[:, 2]) * (~top); col[w] *= (1 - 0.45 * run)[w][:, None]
        slot = (m == 2) & front & (np.abs(p[:, 0] + 0.035) < 0.13) & (p[:, 2] > 0.16) & (p[:, 2] < 0.24); col[slot & (np.modf((p[:, 2]) * 46)[0] < 0.5)] *= 0.22
        seam = (m == 2) & front & (np.abs(np.abs(p[:, 0] + 0.035) - 0.19) < 0.004); col[seam] *= 0.3
        lampc = np.array([0.93, 0.95, 1.0]); put(8, np.array([0.60, 0.060, 0.050]) if up else np.array([0.085, 0.42, 0.17])); gl[m == 8] = 0.28; gl[np.isin(m, (7,))] = 0.35
        s = m == 4; col[s] = 0.02; lit[s] = screen(q[s], TEAM[team]); s = m == 9; col[s] = 0.5; lit[s] = lampc * 0.75
        S1 = shade(p + N * 0.004, up) * np.clip(N @ SUN, 0, 1); A = sky(p, N, up); H = SUN - D; H = H / np.linalg.norm(H); sp = np.clip(N @ H, 0, 1) ** 40 * S1
        near = np.exp(-np.maximum(0, np.linalg.norm((p - (PO + [-0.03, 0.0, 0.0])) / [1.6, 1, 1], axis=-1) - 0.08) / 0.10) * np.clip(0.3 + 0.7 * (N[:, 1] + N[:, 2]), 0, 1) * (m != 4) # (the screen's own light on what lies round it)
        c = col * (np.array([2.35, 2.25, 2.10]) * S1[:, None] + np.array([0.50, 0.56, 0.68]) * (A * (0.55 + 0.45 * N[:, 2]))[:, None] + np.array([0.13, 0.17, 0.24]) * (A * np.clip(N[:, 1], 0, 1))[:, None]) + (gl * sp)[:, None] * 0.8 + lit + (np.array(TEAM[team]) * 0.16) * near[:, None]
        rgb[a] = c; al[a] = 1
    rgb = np.clip(rgb, 0, None); rgb = rgb / (1 + 0.22 * rgb) * 1.12; srgb = np.clip(rgb, 0, 1) ** (1 / 1.9)
    pm = (srgb * al[:, None]).reshape(n, n, 3); al = al.reshape(n, n); f = lambda v: v.reshape(side, S, side, S, *v.shape[2:]).mean((1, 3)); pm, al = f(pm), f(al)
    return Image.fromarray(np.uint8(np.clip(np.dstack([pm / np.maximum(al, 1e-4)[..., None], al]), 0, 1) * 255 + 0.5), 'RGBA')

if __name__ == '__main__':
    out = sys.argv[1]; side = int(sys.argv[2]) if len(sys.argv) > 2 else 256; os.makedirs(out, exist_ok=True); only = sys.argv[3:]; S = 3
    for up in (0, 1):
        for team in TEAM:
            name = f'obox{"-up" if up else ""}{team}'
            if only and name not in only: continue
            im = paint(side, up, team, S); png = f'{out}/{name}.png'; im.save(png); subprocess.run(['cwebp', '-quiet', '-q', '90', '-alpha_q', '95', png, '-o', f'{out}/{name}.webp'], check=True); os.remove(png); print(name, os.path.getsize(f'{out}/{name}.webp'), flush=True)

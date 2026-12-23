# The planet's lines and places, for the game: js/contingency-globe.js (the territories' outlines and borders, smooth) and, in
# js/contingency-atlas.js, where each territory's marker stands (CONT_TERR's last two numbers) and which territory each spot belongs
# to (CONT_CELLS). The rest of that file (names, regions, land borders, sea crossings) is the rules' own and is never written here.
import os, json, math, re, numpy as np
from scipy import ndimage as nd
from PIL import Image
import planet as P, shape as SH, land as BL
from planet import Win
Q = 50   # (the outlines are kept in fiftieths of a degree)
def march(f):
    """Closed contours (f = 0, f > 0 inside) of a field whose border is negative, as lists of (x, y) in grid units."""
    Hh, Ww = f.shape
    segs = {}
    def eid(kind, j, i): return (kind, j, i)   # 'h': between (j,i),(j,i+1); 'v': between (j,i),(j+1,i)
    def pt(e):
        kind, j, i = e
        if kind == 'h': a, b = f[j, i], f[j, i + 1]; t = a / (a - b); return (i + t, j)
        a, b = f[j, i], f[j + 1, i]; t = a / (a - b); return (i, j + t)
    pos = f > 0
    js, is_ = np.nonzero((pos[:-1, :-1] != pos[:-1, 1:]) | (pos[:-1, :-1] != pos[1:, :-1]) | (pos[:-1, :-1] != pos[1:, 1:]))
    adj = {}
    def link(a, b):
        adj.setdefault(a, []).append(b); adj.setdefault(b, []).append(a)
    for j, i in zip(js.tolist(), is_.tolist()):
        c = (pos[j, i] << 0) | (pos[j, i + 1] << 1) | (pos[j + 1, i + 1] << 2) | (pos[j + 1, i] << 3)
        T_, R_, B_, L_ = eid('h', j, i), eid('v', j, i + 1), eid('h', j + 1, i), eid('v', j, i)
        if c in (1, 14): link(L_, T_)
        elif c in (2, 13): link(T_, R_)
        elif c in (4, 11): link(R_, B_)
        elif c in (8, 7): link(B_, L_)
        elif c in (3, 12): link(L_, R_)
        elif c in (6, 9): link(T_, B_)
        elif c in (5, 10):
            mid = (f[j, i] + f[j, i + 1] + f[j + 1, i] + f[j + 1, i + 1]) / 4
            if (c == 5) == (mid > 0): link(L_, B_); link(T_, R_)
            else: link(L_, T_); link(R_, B_)
    seen = set(); rings = []
    for start in adj:
        if start in seen: continue
        ring = [start]; seen.add(start); prev = None; cur = start
        while True:
            nx = [e for e in adj[cur] if e != prev and (e not in seen or (e == start and len(ring) > 2))]
            if not nx: break
            if nx[0] == start: break
            prev, cur = cur, nx[0]; seen.add(cur); ring.append(cur)
        rings.append([pt(e) for e in ring])
    return rings

def dp(pts, tol, closed):
    """Douglas-Peucker on (lon, lat) points."""
    a = np.array(pts, float)
    if closed and len(a) > 3:
        # split the ring at its farthest pair so both halves simplify well
        k = int(np.argmax(((a - a[0]) ** 2).sum(1)))
        return dp(pts[:k + 1], tol, False)[:-1] + dp(pts[k:] + [pts[0]], tol, False)[:-1]
    keep = np.zeros(len(a), bool); keep[0] = keep[-1] = True
    stack = [(0, len(a) - 1)]
    while stack:
        s, e = stack.pop()
        if e <= s + 1: continue
        p, q = a[s], a[e]; d = q - p; n = math.hypot(*d) or 1e-9
        dist = np.abs((a[s + 1:e, 0] - p[0]) * d[1] - (a[s + 1:e, 1] - p[1]) * d[0]) / n
        k = int(np.argmax(dist))
        if dist[k] > tol: keep[s + 1 + k] = True; stack += [(s, s + 1 + k), (s + 1 + k, e)]
    return [tuple(x) for x in a[keep]]

def code(pts):
    out = []; px = py = None
    for lo, la in pts:
        x, y = int(round(lo * Q)), int(round(la * Q))
        if px is None: out += [x, y]
        else:
            dx = x - px
            dx = (dx + 180 * Q) % (360 * Q) - 180 * Q   # (across the date line: the short way)
            out += [dx, y - py]
        px, py = x, y
    return out

def lines(W0=4096):
    """The planet's outlines (rings), borders, marker places and a 1024 x 512 map of the territories, from the land."""
    fn = os.path.join(P.OUT, 'lines.npy')
    if os.path.exists(fn) and os.path.getmtime(fn) > os.path.getmtime(os.path.join(P.OUT, 'land-%d.npz' % W0)): return np.load(fn, allow_pickle=True).item()
    D = BL.load(W0); w = Win.globe(1024); tid = np.asarray(Image.fromarray((D['tid'] + 1).astype(np.uint8)).resize((1024, 512), Image.NEAREST)).astype(int) - 1
    W, H = 1024, 512; pad = 128; s3 = lambda a: np.concatenate([a[:, -pad:], a, a[:, :pad]], 1); un = lambda a: a[:, pad:-pad]
    cap = (tid == 14) | (tid == 15); land = (tid >= 0) & ~cap
    d, ix = nd.distance_transform_edt(s3(~land), return_indices=True); ext = un(s3(tid)[ix[0], ix[1]]); inn = nd.distance_transform_edt(s3(land)); sdf = un(inn - d) * w.dl
    B = lambda a, r: nd.gaussian_filter(a.astype(np.float32), r / w.dl, mode=('nearest', 'wrap'))
    sdf = B(sdf, .35) + .30; ice = B(D['ice'][::W0 // 1024, ::W0 // 1024], 1.0)
    V = np.stack([B(ext == i, .30) for i in range(25)]); rings = [[] for _ in range(25)]; order = np.argsort(-V, 0)[:2]; dlat = dlon = w.dl
    allp = {}
    for k in P.LANDT:
        o = V.copy(); o[k] = -9; f = np.minimum(V[k] - o.max(0), sdf if k not in P.SHOALS else B(sdf, .6) + 1.0); f = np.minimum(f, -ice / 5); f[0] = f[-1] = -1
        m = tid == k; c = int(np.degrees(np.arctan2(w.Y[m].mean(), w.X[m].mean())) / dlon + W / 2); sh = W // 2 - c; fr = np.roll(f, sh, 1); fr[:, 0] = fr[:, -1] = -1
        for r in march(fr):
            if len(r) < 10: continue
            u = [((x - sh + .5) * dlon - 180, 90 - (y + .5) * dlat) for x, y in r]; ar = .5 * sum(u[i][0] * u[i - 1][1] - u[i - 1][0] * u[i][1] for i in range(len(u)))
            if abs(ar) < 5: continue
            rings[k].append(dp(u, .05, True))
    borders = []
    def at(lo, la): return min(H - 1, max(0, int((90 - la) / dlat))), int(((lo + 180) % 360) / dlon) % W
    for k in P.LANDT:
        for r in rings[k]:
            fl = []
            for lo, la in r:
                j, i = at(lo, la); a, b = order[0][j, i], order[1][j, i]; oth = b if a == k else a; fl.append((sdf[j, i] > .45 and ice[j, i] < -.3 and V[oth][j, i] > .3 and k < oth and k not in P.SHOALS and oth not in P.SHOALS, oth))
            N = len(r); run = []; st = next((i for i in range(N) if not fl[i][0]), 0)
            for q in range(1, N + 2):
                i = (st + q) % N
                if fl[i][0] and (not run or fl[run[-1]][1] == fl[i][1]): run.append(i)
                else:
                    if len(run) > 1: borders.append((1 if SH.REG[k] != SH.REG[fl[run[0]][1]] else 0, [r[a] for a in run], k, int(fl[run[0]][1])))
                    run = [i] if fl[i][0] else []
    for k, sg in ((14, 1), (15, -1)):
        pts = []
        for i in range(W):
            col = ice[:, i] if sg > 0 else ice[::-1, i]; q = int(np.nonzero(col <= 0)[0][0]); t = col[q - 1] / (col[q - 1] - col[q]); jj = q - 1 + t; pts.append((w.lon[i], sg * (90 - (jj + .5) * dlat)))
        pts = dp(pts + [(180 + dlon / 2, pts[0][1])], .06, False)[:-1]; rings[k].append(pts); run = []
        for lo, la in pts + [pts[0]]:
            j, i = at(lo, la)
            if run and abs(lo - run[-1][0]) > 180:
                if len(run) > 1: borders.append((2, run, k, -1))
                run = []
            if sdf[j, i] > .4: run.append((lo, la))
            else:
                if len(run) > 1: borders.append((2, run, k, -1))
                run = []
        if len(run) > 1: borders.append((2, run, k, -1))
    place = {}; tiles = {}
    sm = np.asarray(Image.fromarray((D['tid'] + 1).astype(np.uint8)).resize((200, 100), Image.NEAREST)).astype(int) - 1
    for k in range(25):
        m = tid == k
        if k in P.POLAR: place[k] = (-100, 80) if k == 14 else (40, -80)
        else:
            e = un(nd.distance_transform_edt(s3(m))) * w.dl; e = B(e, 1.5) if k in P.SHOALS else B(e, .5); c = np.array([w.X[m].mean(), w.Y[m].mean(), w.Z[m].mean()]); c /= np.linalg.norm(c)
            a = np.degrees(np.arccos(np.clip(w.X * c[0] + w.Y * c[1] + w.Z * c[2], -1, 1))); q = np.where(m, np.minimum(e, 7) - .22 * a, -99); j, i = np.unravel_index(np.argmax(q), q.shape); place[k] = (float(w.lon[i]), float(w.lat[j]))
        mm = np.pad(np.concatenate([sm == k] * 3, 1), 1); tiles[k] = (int((sm == k).sum()), float(nd.distance_transform_edt(mm).max()))
    out = dict(rings=rings, borders=borders, place=place, tiles=tiles, tid=tid); np.save(fn, out, allow_pickle=True); return out
def write_js():
    L = lines(); js = os.path.join(P.ROOT, 'js'); fn = os.path.join(js, 'contingency-atlas.js'); s = open(fn).read()
    head = """'use strict';
/*
 * Terrafall: the Contingency globe's territory outlines (js/contingency-ui.js). Made by tools/atlas/lines.py from the
 * planet's land: do not edit by hand. Points in 1/%d degree, the first [lon, lat] whole, the rest the steps from the one
 * before. CONT_RINGS[t]: territory t's closed outline(s) (the Hollow and Argos have none; the caps' go round their
 * pole). CONT_BORDERS: the borders on land, each once: [kind (0 territories, 1 regions, 2 the caps' edge), lon, lat,
 * steps...].
 */
""" % Q
    js_ = lambda x: json.dumps(x, separators=(',', ':'))
    open(os.path.join(js, 'contingency-globe.js'), 'w').write(head + 'const CONT_RINGS = ' + js_([[code(r) for r in rs] for rs in L['rings']] + [[], [], []]) + ';\nconst CONT_BORDERS = ' + js_([[k] + code(p) for k, p, *_ in L['borders']]) + ';\n')
    T = json.loads(re.search(r'const CONT_TERR = (.*);', s).group(1)); ix = {t[0]: i for i, t in enumerate(T)}
    for k, i in enumerate(SH.IDS): T[ix[i]][3:] = [round(v, 1) for v in L['place'][k]]
    T[ix['hollow']][3:] = T[ix['violet']][3:]                                  # (the Hollow lies beneath Violet Reach)
    AL = 'abcdefghijklmnopqrstuvwxyzAB'; sm = np.asarray(Image.fromarray((L['tid'] + 1).astype(np.uint8)).resize((256, 128), Image.NEAREST)).astype(int) - 1; rows = []
    for r in sm:                                                                # (each row run-length coded: a letter, then how many)
        t = ''; i = 0
        while i < 256:
            q = i
            while q < 256 and r[q] == r[i]: q += 1
            t += ('.' if r[i] < 0 else AL[ix[SH.IDS[r[i]]]]) + str(q - i); i = q
        rows.append(t)
    s = re.sub(r'const CONT_TERR = .*;', lambda m: 'const CONT_TERR = ' + json.dumps(T) + ';', s)
    s = re.sub(r'const CONT_CELLS = .*;', lambda m: 'const CONT_CELLS = { w: 256, h: 128, rows: ' + json.dumps(rows) + ' };', s)
    open(fn, 'w').write(s)

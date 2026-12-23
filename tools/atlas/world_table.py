# The Global War's planet as tiles (js/worldmap.js, README "Ithaca I and the Global War"): writes PLANET_SHAPE, the block
# between the two "world_table.py" lines of js/worldmap.js, from the atlas's own data (tools/atlas/data/, or the folder
# given): which territory each of the 200 x 100 tiles is, how high it stands, the rivers, and where the landmarks are.
# Nothing is placed by hand: a new shape of planet is new data and this run again (then PLANET.ver up by one, and
# node tools/world-map-test.js).
#   - The globe is cut open down the middle of the Long Sea, row by row, so no territory is on both sides of the map.
#   - The ice is trimmed to CAP rows at each pole; columns that are mostly sea are drawn narrower (SEA_W), so the land gets the tiles.
#   - Two continents keep apart by STRAIT tiles of water or more, but where the atlas joins them (the isthmus, ISTH wide).
#   - Each of the Shoals' islands is grown to ISLE tiles; the bar from an island to the shore the atlas joins it to is BAR (waded).
#   - Rivers: those of RIVER size or more, and any of BORDER or more that runs along a border.
# Usage: python3 tools/atlas/world_table.py [folder]
import json, os, sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
DATA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'data')
W, H, CAP, EDGE, STRAIT, ICE_GAP, ISTH, ISLE, ISLE_SEA, SEA_W, RIVER, BORDER = 200, 100, 6, 3, 10, 5, 3, 175, 3, 0.55, 80, 24
T = np.array(Image.open(os.path.join(DATA, 'territory.png')).convert('L')).astype(int); Z = np.array(Image.open(os.path.join(DATA, 'height.png')).convert('L')).astype(float)
P = json.load(open(os.path.join(DATA, 'places.json'))); RIV = json.load(open(os.path.join(DATA, 'rivers.json')))
h0, w0 = T.shape
CONT = {'rust': 0, 'green': 0, 'ember': 0, 'grass': 1, 'black': 1, 'cinder': 2, 'steam': 2, 'bloom': 2, 'shoals': 3}
ids = {t['id']: t['i'] for t in P['territories']}; reg = {t['i']: t['region'] for t in P['territories']}
links = [tuple(ids[x] for x in b['between']) for b in P['borders'] if all(x in ids for x in b['between'])]
ice = {i for i in reg if reg[i] == 'polar'}; cont = {i: CONT.get(reg[i], -1) for i in reg}
for i in ice:
    for a, b in links:
        o = b if a == i else a if b == i else None
        if o is not None and o not in ice: cont[i] = cont[o]
T = np.where(np.isin(T, list(reg)), T, 255)
look = np.full(256, -1); isl = np.zeros(256, bool)
for i in reg: look[i] = -2 if i in ice else cont[i]
C = look[T]
# Specks go under first (the Shoals' keys stay: they are grown below).
lab, n = nd.label(T != 255, np.ones((3, 3))); big = nd.sum(T != 255, lab, range(n + 1)) > 2600
T[(T != 255) & ~big[lab] & (C != 3)] = 255; C = look[T]
# Where it is cut open. Columns counted from the middle of the Narrows, so both sides of the Long Sea are one stretch.
x0 = int((44 + 180) / 360 * w0); Tr = np.roll(T, -x0, 1); Cr = np.roll(C, -x0, 1); cut = np.full(h0, np.nan); lo = np.zeros(h0); hi = np.full(h0, w0 - 1.0)
for y in range(h0):
    e = np.where(Cr[y, :w0 * 5 // 8] == 2)[0]; w = np.where(Cr[y, w0 // 5:] == 0)[0]
    if len(e): lo[y] = e.max()
    if len(w): hi[y] = w.min() + w0 // 5
    if len(e) and len(w): cut[y] = (lo[y] + hi[y]) / 2
ok = ~np.isnan(cut); cut = np.interp(np.arange(h0), np.where(ok)[0], cut[ok]); cut = nd.gaussian_filter1d(cut, 14, mode='nearest')
cut = np.clip(cut, lo + 3, np.maximum(lo + 3, hi - 3)); mid = np.median(cut)
# The rows: the ice trimmed, the rest over what is left.
icy = np.isin(T, list(ice)).mean(1) > 0.5; y0 = 0; y1 = h0 - 1
while icy[y0 + 1]: y0 += 1
while icy[y1 - 1]: y1 -= 1
px = h0 / H
def row(j): return y0 - (CAP - j) * px * 0.9 if j < CAP else y1 + (j - (H - CAP)) * px * 0.9 if j >= H - CAP else y0 + (j - CAP) / (H - 2 * CAP) * (y1 - y0)
def shear(u, y): # u: 0..1 across the map before the narrowing of the sea
    k = np.maximum(0, 1 - u / 0.27) + np.maximum(0, 1 - (1 - u) / 0.27); s = cut[np.clip(np.round(y).astype(int), 0, h0 - 1)] - mid
    return (mid + s * k + u * w0) % w0
# How wide each column is drawn: the land in it between 58 south and north.
U = (np.arange(w0) + 0.5) / w0; ys = np.arange(int(h0 * 0.18), int(h0 * 0.82), 4)
share = np.mean([Tr[y, shear(U, np.full(w0, y)).astype(int)] != 255 for y in ys], 0)
wt = SEA_W + (1 - SEA_W) * np.clip(nd.gaussian_filter1d(share, w0 / 90) / 0.45, 0, 1); cum = np.concatenate([[0], np.cumsum(wt)]); cum /= cum[-1]
def src(i, j): # tile coordinates (floats) -> atlas pixels
    y = np.clip(np.vectorize(row)(j), 0, h0 - 1); u = np.interp(i / W, cum, np.arange(w0 + 1) / w0); return (shear(u, y) + x0) % w0, y
# Each tile from 6 x 6 spots of the atlas: land by the most of it, the territory most of that land is.
K = 6; q = (np.arange(K) + 0.5) / K; I, J = np.meshgrid(np.arange(W), np.arange(H)); S = np.zeros((K * K, H, W), int); G = np.zeros((K * K, H, W))
for a in range(K):
    for b in range(K):
        sx, sy = src(I + q[a], J + q[b]); s = (np.clip(sy, 0, h0 - 1).astype(int), sx.astype(int) % w0); S[a * K + b] = T[s]; G[a * K + b] = np.where(T[s] != 255, np.clip(Z[s] - 128, 0, 127) / 127 * 1.6, 0)
cnt = np.stack([(S == i).sum(0) for i in sorted(reg)]); land = cnt.sum(0) > K * K * 0.5; terr = np.array(sorted(reg))[cnt.argmax(0)]; hgt = np.percentile(G, 80, 0)
near = nd.distance_transform_edt(cnt.sum(0) == 0, return_indices=True)[1]; terr = terr[near[0], near[1]]
cm = np.vectorize(lambda i: -2 if i in ice else cont[i])(terr); far = lambda m: nd.distance_transform_edt(~m) if m.any() else np.full((H, W), 999.0)
rng = np.random.RandomState(5150); wob = nd.gaussian_filter(rng.rand(H, W) - 0.5, 1.4); wob /= abs(wob).max()
land &= cm != 3
land[:, :EDGE] &= cm[:, :EDGE] == -2; land[:, W - EDGE:] &= cm[:, W - EDGE:] == -2
# The isthmus: across the middle of a border the atlas has between two continents, ISTH tiles either side of its line.
isth = np.zeros((H, W), bool)
for a, b in links:
    if a in ice or b in ice or cont[a] == cont[b] or 3 in (cont[a], cont[b]): continue
    A, B = land & (terr == a), land & (terr == b); da, db = far(A), far(B); m = da + db; m[~(m < m.min() + 1.5)] = 999; c = np.argwhere(m < 999).mean(0)
    pa, pb = [np.argwhere(M & (np.hypot(J - c[0], I - c[1]) < 13)).mean(0) for M in (A, B)]; d = (pb - pa) / np.linalg.norm(pb - pa)
    al = (J - c[0]) * d[0] + (I - c[1]) * d[1]; ac = abs((I - c[1]) * d[0] - (J - c[0]) * d[1]); isth |= (abs(al) <= STRAIT) & (ac <= ISTH + wob)
# The straits, and the water between the ice and a coast it doesn't join.
for a, b, wd in [(1, 2, STRAIT), (0, 1, STRAIT * 0.6)]:
    for k in range(24): # (a tile off the one side, then off the other, until they are far enough apart)
        A, B = [land & (cm == c) & ~isth for c in ((a, b) if k % 2 else (b, a))]; m = A & (far(B) < wd); land &= ~m
        if not m.any() and k > 1: break
        if k < 8: land |= m & (far(~land & ~m) > 1.01) # (only its shore, while there is time)
for i in ice:
    joined = {a if b == i else b for a, b in links if i in (a, b)}; other = land & (terr != i) & ~np.isin(terr, list(joined))
    land &= ~((terr == i) & (far(other) < ICE_GAP))
land |= isth
# The islands: the atlas's own keys, grown (nearest first, a little ragged) to ISLE tiles, clear of the coasts and each other.
isles = sorted(i for i in reg if cont[i] == 3); done = np.zeros((H, W), bool)
for i in isles:
    s = cnt[sorted(reg).index(i)]; m = s > K * K * 0.35; lb, k = nd.label(m); m = lb == 1 + int(np.argmax(nd.sum(m, lb, range(1, k + 1)))); c = np.argwhere(s > 0).mean(0)
    d = far(m) + np.hypot(J - c[0], I - c[1]) * 0.45 + wob * 3 + np.where((far(land) <= ISLE_SEA) | (far(done) <= ISLE_SEA) | (J < 9) | (J > H - 10), 999, 0)
    pick = np.zeros((H, W), bool); pick.ravel()[np.argsort(d, None, kind='stable')[:ISLE]] = True; pick &= d < 900; lb, k = nd.label(pick); pick = lb == 1 + int(np.argmax(nd.sum(pick, lb, range(1, k + 1))))
    terr[pick] = i; done |= pick; hgt[pick] = 0
terr[land & (cm == 3)] = -1
land |= done
# Specks and puddles; then each territory in one piece, the scraps their neighbour's.
def tidy(v, least):
    lb, k = nd.label(land == v)
    for q in range(1, k + 1):
        m = lb == q
        if m.sum() < least and not (not v and (m[0].any() or m[-1].any() or m[:, 0].any() or m[:, -1].any())): land[m] = not v
tidy(True, 26); tidy(False, 16)
near = nd.distance_transform_edt(~(land & (terr >= 0) & ~(isth & ~(cnt.sum(0) > K * K * 0.5))), return_indices=True)[1]; terr = terr[near[0], near[1]]
# (A border the atlas has that is lost at this size, four corners meeting: the two reach out to each other.)
touch = lambda a, b: int((nd.binary_dilation(land & (terr == a)) & land & (terr == b)).sum())
for a, b in links:
    if 3 in (cont[a], cont[b]) or touch(a, b) >= 3: continue
    A, B = np.argwhere(land & (terr == a)), np.argwhere(land & (terr == b)); D = np.hypot(A[:, None, 0] - B[None, :, 0], A[:, None, 1] - B[None, :, 1]); p, r = np.unravel_index(D.argmin(), D.shape); c = (A[p] + B[r]) / 2
    ma, mb = [M[np.hypot(*(M - c).T) < 14].mean(0) for M in (A, B)]; e = (mb - ma) / np.linalg.norm(mb - ma)
    al = (J - c[0]) * e[0] + (I - c[1]) * e[1]; ac = abs((I - c[1]) * e[0] - (J - c[0]) * e[1]); m = land & (ac <= 2.2) & (abs(al) <= D.min() / 2 + 2.5); terr[m] = np.where(al[m] < 0, a, b)
for _ in range(3):
    for i in reg:
        lb, k = nd.label(land & (terr == i)); sz = nd.sum(lb > 0, lb, range(1, k + 1))
        for q in range(1, k + 1):
            if q - 1 == int(np.argmax(sz)): continue
            m = lb == q; ring = nd.binary_dilation(m) & ~m & land & (terr != i)
            if ring.any(): v, c = np.unique(terr[ring], return_counts=True); terr[m] = v[c.argmax()]
near = nd.distance_transform_edt(~land, return_indices=True)[1]; terr = terr[near[0], near[1]]
# Bars: the shallows from an island to the shore the atlas joins it to, two tiles wide.
bar = np.zeros((H, W), bool)
for a, b in links:
    if (cont[a] == 3) == (cont[b] == 3): continue
    A, B = np.argwhere(land & (terr == a)), np.argwhere(land & (terr == b)); D = np.hypot(A[:, None, 0] - B[None, :, 0], A[:, None, 1] - B[None, :, 1]); p, r = np.unravel_index(D.argmin(), D.shape); p, r = A[p], B[r]
    for f in np.linspace(0, 1, 40):
        y, x = np.round(p + (r - p) * f).astype(int)
        for dy, dx in ((0, 0), (1, 0), (0, 1), (1, 1)):
            if not land[y + dy, x + dx]: bar[y + dy, x + dx] = True
# From an atlas spot to its tile: the nearest of all the tiles' own spots.
sx, sy = src(I + 0.5, J + 0.5)
def tile(lon, lat):
    x = (lon + 180) / 360 * w0; y = (90 - lat) / 180 * h0; dx = abs(sx - x); dx = np.minimum(dx, w0 - dx); k = int(np.argmin(dx ** 2 + (sy - y) ** 2)); return k % W, k // W
# The rivers, as chains of tiles joined by their sides, from where they are big enough to the sea or a bigger one.
wet = np.zeros((H, W), bool); edge = np.zeros((H, W), bool)
rb = {frozenset(ids[x] for x in b['between']) for b in P['borders'] if b['along'] == 'river'}
for y in range(H):
    for x in range(W):
        for dy, dx in ((0, 1), (1, 0)):
            if y + dy < H and x + dx < W and land[y, x] and land[y + dy, x + dx] and frozenset((terr[y, x], terr[y + dy, x + dx])) in rb: edge[y, x] = edge[y + dy, x + dx] = True
nearE = far(edge) < 2.3; out = []
for r in RIV:
    pts = [(tile(a, b), s) for a, b, s in r]; on = [s >= RIVER or (s >= BORDER and nearE[t[1], t[0]]) for t, s in pts]
    if not any(on): continue
    k = on.index(True); l = []
    for (x, y), s in pts[k:]:
        if l:
            a, b = l[-1]
            if abs(a - x) + abs(b - y) > 12: break
            while (a, b) != (x, y):
                if abs(x - a) >= abs(y - b): a += 1 if x > a else -1
                else: b += 1 if y > b else -1
                l.append((a, b))
        else: l.append((x, y))
    c = []
    for x, y in l:
        if not land[y, x] or wet[y, x]: c.append((x, y)); break
        if (x, y) not in c: c.append((x, y))
    body = [t for t in c if land[t[1], t[0]] and not wet[t[1], t[0]]]
    if len(body) < 7: continue
    # (Not beside another all the way: two arms a tile apart would be one broad one.)
    if sum(wet[max(0, y - 1):y + 2, max(0, x - 1):x + 2].any() for x, y in body) > len(body) * 0.25: continue
    for x, y in body: wet[y, x] = True
KIND = {'hull': 'hull', 'town': 'town', 'spire': 'spire', 'breach': 'breach', "the Long Falls": 'falls', 'the Stone Forest': 'stone', 'Glass Lake': 'lake', 'the Clock Geyser': 'geyser', 'wreck of the Kestrel': 'kestrel', 'wreck of the Ninth Survey': 'survey', 'wreck of the Halvard': 'halvard'}
marks = {}
for m in P['landmarks']:
    k = KIND.get(m['name']) or KIND.get(m['kind'])
    if k: marks[k] = [ids[m['territory']], *tile(*m['at'])]
posts = [ids[m['territory']] for m in P['landmarks'] if m['kind'] == 'post']
def rle(s):
    o, i = '', 0
    while i < len(s):
        n = 1
        while i + n < len(s) and s[i + n] == s[i]: n += 1
        o += s[i] + (str(n) if n > 1 else ''); i += n
    return o
A = 'abcdefghijklmnopqrstuvwxyz'
rows = [rle(''.join(A[terr[y, x]] if land[y, x] else '.' for x in range(W))) for y in range(H)]
high = [''.join(A[int(min(15, max(0, hgt[y, x]) * 10))] if land[y, x] else '.' for x in range(W)) for y in range(H)]
high = [rle(s) for s in high]
def runs(m): f = np.flatnonzero(m.ravel()); return ','.join(np.base_repr(int(d), 36).lower() for d in np.diff(np.concatenate([[0], f])))
js = 'const PLANET_SHAPE = {\n  terr: ' + json.dumps(rows, separators=(',', ':')) + ',\n  high: ' + json.dumps(high, separators=(',', ':')) + ",\n  river: '" + runs(wet) + "',\n  bar: '" + runs(bar) + "',\n  marks: " + json.dumps(marks) + ', posts: ' + json.dumps(posts) + ',\n};\n'
f = os.path.join(ROOT, 'js', 'worldmap.js'); s = open(f).read(); a, b = '// >>> world_table.py\n', '// <<< world_table.py\n'
i, j = s.index(a) + len(a), s.index(b); open(f, 'w').write(s[:i] + js + s[j:])
print('land', land.mean().round(3), 'rivers', int(wet.sum()), 'bar', int(bar.sum()), 'bytes', len(js)); print({t['id']: int((land & (terr == t['i'])).sum()) for t in P['territories']}); print(marks)
if os.environ.get('PIC'):
    col = {'rust': (196, 112, 70), 'green': (70, 110, 60), 'ember': (170, 90, 50), 'grass': (190, 170, 100), 'black': (80, 100, 60), 'polar': (235, 240, 245), 'cinder': (90, 72, 70), 'steam': (210, 180, 130), 'shoals': (200, 200, 130), 'bloom': (130, 80, 160)}
    im = np.zeros((H, W, 3), np.uint8); im[:] = (20, 50, 90)
    for y in range(H):
        for x in range(W):
            if land[y, x]:
                c = np.array(col[reg[terr[y, x]]], float) * (1 - 0.45 * min(1, hgt[y, x])) * (0.8 if (x + 1 < W and terr[y, x + 1] != terr[y, x]) or (y + 1 < H and terr[y + 1, x] != terr[y, x]) else 1); im[y, x] = c
            if wet[y, x]: im[y, x] = (60, 140, 220)
            if bar[y, x]: im[y, x] = (120, 200, 210)
    print('land borders missing:', [(P['territories'][a]['id'], P['territories'][b]['id']) for a, b in links if 3 not in (cont[a], cont[b]) and not (nd.binary_dilation(land & (terr == a)) & land & (terr == b)).any()], 'isthmus', [int((nd.binary_dilation(land & (terr == a)) & land & (terr == b)).sum()) for a, b in links if cont[a] != cont[b] and 3 not in (cont[a], cont[b])])
    for k, x, y in marks.values(): im[y, x] = (255, 0, 255)
    Image.fromarray(im).resize((W * 8, H * 8), 0).save(os.environ['PIC'])

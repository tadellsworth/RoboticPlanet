# Remakes Ithaca I: the planet of the Contingency globe, the main menu, the skies and the atlas (ART_GUIDE.md: The Contingency globe).
#   python3 tools/atlas/make.py land    the land: mountains, rivers, coasts, ice, borders   out/land-4096.npz        (10 minutes)
#   python3 tools/atlas/make.py paint   the picture                                          out/surface.png          (5 minutes)
#   python3 tools/atlas/make.py pack    art/globe/ (surface, clouds, night lights) and the menu's art/lore/ithaca-map.webp
#   python3 tools/atlas/make.py lines   js/contingency-globe.js, and the places in js/contingency-atlas.js
#   python3 tools/atlas/make.py data    tools/atlas/data/: the land as small files other tools read (the Global War map)
#   python3 tools/atlas/make.py atlas   the Lore guide's art/lore/atlas.webp and atlas-globe.webp (atlas.py)
#   python3 tools/atlas/make.py orbit   the Lore guide's art/lore/ithaca.webp, from the Ring map's own planet (after tools/ringsky/ringsky.py lore tools/atlas/out/orbit; not in all)
#   python3 tools/atlas/make.py thennow the Lore guide's art/lore/ithaca-then-now.webp, from art/globe/ (then_now.py; after pack, not in all)
#   python3 tools/atlas/make.py check   the land borders are the rules' own; every marker and landmark stands on its territory
#   python3 tools/atlas/make.py all     every step in turn
#   python3 tools/atlas/finer.py OUT    the same ground 2 to 8 times finer where the space maps show it (after land; ART_GUIDE.md: Ithaca I's finer ground)
# The shape is drawn in shape.py, the ground's colours in paint.py. Needs numpy, scipy, Pillow and gcc. Fixed seeds: the same planet each time.
import os, sys, json, re, numpy as np
from scipy import ndimage as nd
from PIL import Image
import planet as P, shape as SH
O = lambda f: os.path.join(P.OUT, f)
ART = os.path.join(P.ROOT, 'art')
def once(fn, make):
    if not os.path.exists(O(fn)): np.save(O(fn), make())
    return np.load(O(fn))
def land():
    import land as BL; BL.build(4096)
def paint():
    import paint as PA; a = PA.paint(4096); Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(O('surface.png'))
def pack():
    """The picture files. The surface's alpha is the land (224 sea to 255 land) for the sea's glint; the clouds and lights are grey."""
    import land as BL, sky as SK
    D = BL.load(4096); im = Image.open(O('surface.png')).convert('RGB'); lm = np.maximum(D['g'] > 0, D['ice'] > 0)
    for w, q in ((4096, 72), (2048, 66)):
        p = im if w == 4096 else im.resize((w, w // 2), Image.LANCZOS)
        a = Image.fromarray((224 + 31 * lm).astype(np.uint8)).resize((w, w // 2), Image.BILINEAR); p = p.copy(); p.putalpha(a)
        p.save(os.path.join(ART, 'globe', 'ithaca-%d.webp' % w), quality=q, method=6, alpha_quality=60)
    c = once('clouds.npy', lambda: SK.clouds(2048))
    c = Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)); c.convert('RGB').save(os.path.join(ART, 'globe', 'ithaca-clouds-2048.webp'), quality=30, method=6)     # (as drawn: the menu's planet)
    c.resize((1024, 512), Image.LANCZOS).convert('RGB').save(os.path.join(ART, 'globe', 'ithaca-clouds.webp'), quality=45, method=6)
    n = once('night.npy', lambda: SK.lights(D)).max(-1)
    N = n[:2048].reshape(1024, 2, 2048, 2); N = .5 * N.mean((1, 3)) + .5 * N.max((1, 3)); Image.fromarray((np.clip(N, 0, 1) * 255).astype(np.uint8)).convert('RGB').save(os.path.join(ART, 'globe', 'ithaca-night.webp'), quality=35, method=6)
    # the menu planet's face: small, its alpha the lights (255 none, 254 down to 225 ever brighter)
    s = np.asarray(im.resize((512, 256), Image.LANCZOS)); b = n.reshape(256, 8, 512, 8).mean((1, 3)); on = b == nd.maximum_filter(b, 3, mode=('nearest', 'wrap')); on &= b > np.sort(b[on])[-1300:][0]
    a = np.where(on, 254 - np.clip((b.argsort(None).argsort().reshape(b.shape) / b.size - .95) / .05 * 29, 0, 29), 255).astype(np.uint8)
    Image.fromarray(np.dstack([s, a]), 'RGBA').save(os.path.join(ART, 'lore', 'ithaca-map.webp'), quality=82, method=6, alpha_quality=100, exact=True)
    for f in ('globe/ithaca-2048.webp', 'globe/ithaca-4096.webp', 'globe/ithaca-clouds.webp', 'globe/ithaca-clouds-2048.webp', 'globe/ithaca-night.webp', 'lore/ithaca-map.webp'): print(f, os.path.getsize(os.path.join(ART, f)))
def lines():
    import lines as LI
    if os.path.exists(O('lines.npy')): os.remove(O('lines.npy'))
    LI.lines(); LI.write_js()
def data():
    """tools/atlas/data/: README.txt there says what each file holds."""
    import land as BL, lines as LI
    out = os.path.join(P.HERE, 'data'); os.makedirs(out, exist_ok=True); D = BL.load(4096); W, H = 2048, 1024
    t = D['tid'][::2, ::2]; h, g = (a.reshape(H, 2, W, 2).mean((1, 3)) for a in (D['h'], D['g']))
    Image.fromarray(np.where(t < 0, 255, t).astype(np.uint8)).save(out + '/territory.png', optimize=True)
    Image.fromarray(np.where(t < 0, np.clip(127 + g * 8, 0, 127), np.clip(128 + h / 1.6 * 127, 128, 255)).astype(np.uint8)).save(out + '/height.png', optimize=True)
    riv = []
    for r in D['R']:
        if r[-1, 2] < 12 or len(r) < 24: continue
        k = max(1, len(r) // 24); q = r[::k] if (len(r) - 1) % k == 0 else np.concatenate([r[::k], r[-1:]])
        riv.append([[round(float((a + 180) % 360 - 180), 2), round(float(b), 2), round(float(c), 1)] for a, b, c in q])
    riv.sort(key=lambda r: -r[-1][2]); json.dump(riv, open(out + '/rivers.json', 'w'), separators=(',', ':'))
    pl = LI.lines()['place']; w = np.cos(np.radians(90 - (np.arange(H) + .5) * 180 / H))[:, None] * np.ones((1, W)); S = SH.SHAPE
    json.dump(dict(
        territories=[dict(i=i, id=SH.IDS[i], name=SH.TERR[i], region=SH.REG[i], at=[round(v, 1) for v in pl[i]], share=round(float((w * (t == i)).sum() / w.sum()), 4)) for i in range(25)],
        regions=SH.REGNAME, landmarks=[dict(kind=k, name=n, at=[a, b], territory=i) for k, n, a, b, i in SH.LANDMARKS], seas=[dict(name=n, at=[a, b]) for n, a, b in SH.SEAS],
        borders=[dict(between=list(k), along={'m': 'mountains', 'r': 'river', '-': 'open'}[v[0]], height=v[1]) for k, v in SH.BORDERS.items()],
        crossings=[list(x) for x in SH.SEA], ranges=[[list(p) for p in c] for c in S["ranges"]],
        basin=dict(at=list(S['basin'][:2]), radius=S['basin'][2]), rift=[list(p) for p in S['rift']]), open(out + '/places.json', 'w'), indent=1)
    print(len(riv), 'rivers', {f: os.path.getsize(os.path.join(out, f)) for f in sorted(os.listdir(out))})
def check():
    """The rules' land borders are exactly the ones on the ground, and everything stands where it should."""
    import land as BL, lines as LI
    D = BL.load(4096); t = D['tid']; H, W = t.shape; js = open(os.path.join(P.ROOT, 'js', 'contingency-atlas.js')).read(); bad = 0
    get = lambda k: json.loads(re.search(r'const %s = (.*);' % k, js).group(1))
    rules = {tuple(sorted(x)) for x in get('CONT_LAND')} - {('lunar', 'silent')}; n = {}
    r, d = np.roll(t, -1, 1), t[1:]
    for a, b in ((t, r), (t[:-1], d)):
        m = (a >= 0) & (b >= 0) & (a != b); q, c = np.unique(np.stack([np.minimum(a[m], b[m]), np.maximum(a[m], b[m])]), axis=1, return_counts=True)
        for (x, y), z in zip(q.T, c): k = tuple(sorted((SH.IDS[x], SH.IDS[y]))); n[k] = n.get(k, 0) + int(z)
    for k in sorted(rules | set(n)):
        L = n.get(k, 0) * 360 / W; ok = (k in rules) == (L > .8); note = '' if ok else '  <-- ' + ('MISSING' if k in rules else 'not a land border in the rules')
        if not ok: print('%s - %s: %.1f degrees%s' % (*k, L, note)); bad += k in rules
    at = lambda lo, la: SH.IDS[t[int((90 - la) / 180 * H), int((lo + 180) / 360 * W) % W]] if t[int((90 - la) / 180 * H), int((lo + 180) / 360 * W) % W] >= 0 else 'sea'
    for i, nm, rg, lo, la in get('CONT_TERR')[:25]:
        if at(lo, la) != i: print(nm, 'marker stands on', at(lo, la)); bad += 1
    for k, nm, lo, la, i in SH.LANDMARKS:
        if at(lo, la) != i: print(nm, 'stands on', at(lo, la), 'not', i); bad += 1
    print(len(rules), 'land borders;', 'all good' if not bad else '%d wrong' % bad); return bad
def atlas():
    import atlas as AT; AT.draw()
def orbit():
    import atlas as AT; AT.orbit()
def thennow():
    import then_now as TN; TN.draw()
if __name__ == '__main__':
    for step in (['land', 'paint', 'pack', 'lines', 'data', 'atlas', 'check'] if sys.argv[1:] == ['all'] else sys.argv[1:]):
        print('--', step, flush=True)
        if globals()[step](): sys.exit(1)

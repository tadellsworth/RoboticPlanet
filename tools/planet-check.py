#!/usr/bin/env python3
# Is the planet behind the space maps Ithaca I, and is it sharp? Lays the atlas's own data (tools/atlas/data, art/globe) over each finished
# picture, from the view it was painted from, and says what a player could tell apart (ART_GUIDE.md: "Is it the true planet?").
#   python3 tools/planet-check.py                      the game's pictures: art/ring/ithaca-*.webp and ring-*.webp, art/orbital/orbit-*.webp
#   python3 tools/planet-check.py day orbit-day          only these
#   python3 tools/planet-check.py --ring DIR --orbital DIR     pictures (and their ring-art.js, orbital-art.js) somewhere else
#   --js FILE                                          another js/orbital.js to go with them (how much bigger it draws the picture)
#   --map FILE.png                                     also draws what it looked at: the regions' edges over each picture (FILE-day.png ...)
# Ends with PASS or FAIL (and exit code 1). It reads "view" in ring-art.js and orbital-art.js; pictures from before there was one are read
# with the views they were painted from. What each line asks is in the table LIMITS.
import sys, os, re, json, math, numpy as np
from PIL import Image
from scipy import ndimage as nd
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); sys.path.insert(0, os.path.join(ROOT, 'tools', 'atlas'))
import view as V
OLD_DISC = dict(lon=-136.8, lat=0, roll=18.33, tilt=-.32, open=.22, light=dict(day=[-.66, -.46, .50], evening=[-.86, -.36, -.30], night=[-.30, -.22, -.93], morning=[.84, .30, -.35]))
OLD_ORBIT = dict(lon=-108, lat=-32, heading=42, h=.32, pitch=55, fov=64, sun=dict(day=[-74, 17], dusk=[-38, -26], night=[-30, -74]))
LIMITS = dict(
    hue=28, weak=.50, strong=1.7, share=.55, dusk=.40,    # a region: its middle hue within this many degrees of the globe's, its strength between these times the globe's, and this share of its spots its own color
    apart=.55,                                  # the Rust and Greenreach: at least this much of the globe's own difference between them
    white=.085, ice=1.7, capshare=.010,         # the ice cap: this near white, this much brighter than the Rust in the same light, this much of the disc
    snow=1.22,                                  # the snow ranges: this much brighter than the ground beside them
    deep=.35, shoal=.45,                        # the deep sea and the shallows: at least this much of the globe's strength of color
    shallow=1.15,                               # the shallows: this much brighter than the deep
    off=1.5, fit=(.45, .35),                    # the coasts: at most this far off (px at a planet 420 px in radius; the orbit picture: at 2048 wide), and this good a fit (by day, in low light)
    stretch=1.10, grain=(.80, .70),             # drawn at most this much bigger than painted; the finest detail against the next finest (from afar, from close above)
    near=4.2, even=.8,                          # the ground up close (the lower half of the picture from orbit), where a player looks down on it: its finest detail at least this strong (0..255), and the Rust's this much of the greatest region's there
    slant=(22, 34), ringhue=25, ringwarm=.022,   # the Ring: how far its plane swings from the equator (the ringfall belt's 28 degrees); coral cream, this near and this strong
    towns=1.6,                                  # by night the towns stand out from the land beside them by this much
    light=dict(day=(50, 80, 168), evening=(8, 40, 125), morning=(8, 40, 125), night=(4, 24, 95), **{'orbit-day': (40, 66, 128), 'orbit-dusk': (8, 34, 90), 'orbit-morning': (8, 34, 90), 'orbit-night': (7, 22, 80)}))   # brightness 0..255 over the planet: the mean between the first two, the 99th percentile under the third
SCREENS = [(1440, 900, 2), (1920, 1080, 1), (2560, 1440, 1)]
bad = []
def say(ok, what): print(('   ok   ' if ok else '   BAD  ') + what); ok or bad.append(what); return ok
def lin(c): return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def lab(rgb):
    """OKLab of 0..1 screen color: L, and a/L, b/L (which don't change with how bright the light is)."""
    c = lin(np.clip(rgb, 0, 1)); m = np.cbrt(c @ np.array([[.4122214708, .2119034982, .0883024619], [.5363325363, .6806995451, .2817188376], [.0514459929, .1073969566, .6299787005]])); L = m @ [.2104542553, .7936177850, -.0040720468]
    a, b = m @ [1.9779984951, -2.4285922050, .4505937099], m @ [.0259040371, .7827717662, -.8086757660]; k = np.maximum(L, .02); return L, np.stack([a / k, b / k], -1)
ang = lambda v: math.degrees(math.atan2(v[1], v[0])); size = lambda v: float(np.hypot(*v)); turn = lambda a, b: abs((a - b + 180) % 360 - 180)
def js(fn, name): s = open(fn).read(); return json.loads(s.split('window.%s = ' % name, 1)[1].rstrip().rstrip(';'))
class Truth:
    """The globe's own picture and data, asked at any longitude and latitude."""
    def __init__(s):
        G = V.Ground(); s.G = G; s.reg, s.names, s.P = V.regions(); s.full = {k: v for k, v in s.P['regions'].items()}; c = nd.uniform_filter(np.asarray(Image.fromarray(G.globe['color']).resize((2048, 1024), Image.BOX)).astype(np.float32) / 255, (5, 5, 1), mode=('nearest', 'wrap', 'nearest'))
        L, ab = lab(c); s.calm = c; land = s.reg >= 0; pad = 64; wr = lambda a: np.concatenate([a[:, -pad:], a, a[:, :pad]], 1); d = lambda m: nd.distance_transform_edt(wr(m))[:, pad:-pad] * 360 / 2048
        s.inn = np.zeros(land.shape, np.float32)     # (degrees in from the edge of its region)
        for k in range(len(s.names)): m = s.reg == k; s.inn[m] = d(m)[m]
        s.sea = d(~land); s.white = (L > .72) & (size_(ab) < .07); s.L = L
        s.kind = np.full(land.shape, -1); core = land & (s.inn > 1.3) & (d(~s.white) > .5); s.kind[core] = s.reg[core]; cap = s.names.index('polar'); s.kind[(s.reg == cap) & (s.inn > 2) & s.white] = cap; s.kind[(s.reg == cap) & ~s.white] = -1
        s.snow = s.white & land & (s.reg != cap); near = d(~s.snow); s.beside = land & (s.reg != cap) & (near > 1.2) & (near < 4) & ~s.white
        s.deep = (s.sea > 4) & (L < .40); hue = np.degrees(np.arctan2(ab[..., 1], ab[..., 0])); s.shal = (~land) & (s.sea > .5) & (L > .46) & (np.abs((hue + 165 + 180) % 360 - 180) < 40)
    def at(s, a, lon, lat): H, W = a.shape[:2]; return a[np.clip(((90 - lat) / 180 * H).astype(int), 0, H - 1), (((lon + 180) / 360 * W).astype(int)) % W]
def size_(v): return np.hypot(v[..., 0], v[..., 1])
def med(ab, m): return np.median(ab[m], 0)
def check(name, im, lon, lat, facing, sun, T, scale, night):
    """The picture im (0..1, its alpha 1) at spots lon, lat (nan off the planet); sun: how squarely Corvane lights each (-1..1)."""
    on = ~np.isnan(facing); lo, la = np.nan_to_num(lon), np.nan_to_num(lat); f = np.nan_to_num(facing); y = (im @ [.299, .587, .114]) * 255; sm = np.stack([nd.uniform_filter(im[..., k], 3) for k in range(3)], -1); L, ab = lab(sm); g = T.at(T.calm, lo, la); gL, gab = lab(g)
    see = on & (f > .22); lit = see & (sun > (.12 if night else .25)); alb = np.where(sun > -.05, lin(np.clip(sm, 0, 1)) @ [.2126, .7152, .0722] / np.maximum((sun + .08) / 1.08, .05), 0); kind = np.where(on, T.at(T.kind, lo, la), -1); tot = max(1, on.sum()); lim = LIMITS; got = {}
    if not night:
        for k, n in enumerate(T.names):
            m = lit & (kind == k); share = m.sum() / tot; full = T.full[n]
            if n == 'polar': continue
            if share < .008 and not (n == 'grass' and name == 'day'): continue
            if n == 'grass' and name == 'day': m = see & (sun > .08) & (kind == k); share = m.sum() / tot     # (The Long Grass lies along the evening line: only its lit edge can show its gold)
            if m.sum() < 200: continue
            a, b = med(ab, m), med(gab, m); d = (ab[m] * b).sum(-1) / size(b) ** 2; e = size_(ab[m] - b * d[:, None]) / size(b); own = ((d > .4) & (e < .75 * np.maximum(d, .4))).mean(); got[n] = a, b
            say(turn(ang(a), ang(b)) <= lim['hue'] and (lim['dusk'] if n == 'grass' else lim['weak']) <= size(a) / size(b) <= lim['strong'] and own >= lim['share'], '%-15s %4.1f%% of the planet: hue %4.0f, on the globe %4.0f; strength %.2f of the globe\'s; %2.0f%% of it shows its own color' % (full, 100 * share, ang(a), ang(b), size(a) / size(b), 100 * own))
        if 'rust' in got and 'green' in got: a = size(got['rust'][0] - got['green'][0]) / size(got['rust'][1] - got['green'][1]); say(a >= lim['apart'], 'the Rust against Greenreach: %.2f of the globe\'s difference' % a)
        else: say(False, 'the Rust and Greenreach are not both in view')
        cap = lit & (kind == T.names.index('polar')); rust = lit & (kind == T.names.index('rust'))
        if T.capwanted: say(cap.sum() / tot >= lim['capshare'] and np.median(size_(ab[cap])) <= lim['white'] and np.median(alb[cap]) >= lim['ice'] * np.median(alb[rust]), 'the ice cap: %.1f%% of the planet%s' % (100 * cap.sum() / tot, '' if not cap.any() else ', color %.3f (white is 0), %.1f times as bright as the Rust in the same light' % (np.median(size_(ab[cap])), np.median(alb[cap]) / max(1e-6, np.median(alb[rust])))))
        s, b = lit & T.at(T.snow, lo, la), lit & T.at(T.beside, lo, la)
        if s.sum() > 40: v = np.median(alb[s]) / np.median(alb[b]); say(v >= lim['snow'], 'the snow ranges: %.2f times as bright as the ground beside them (on the globe %.2f)' % (v, np.median(lin(g[s]) @ [.2126, .7152, .0722]) / np.median(lin(g[b]) @ [.2126, .7152, .0722])))
        dp, sh = lit & T.at(T.deep, lo, la), lit & T.at(T.shal, lo, la)
        for m, n, q in ((dp, 'the deep sea', lim['deep']), (sh, 'the shallows', lim['shoal'])):
            if m.sum() > 60: a, b = med(ab, m), med(gab, m); say(turn(ang(a), ang(b)) <= 35 and size(a) >= q * size(b), '%s: hue %.0f, on the globe %.0f; strength %.2f of the globe\'s' % (n, ang(a), ang(b), size(a) / size(b)))
            else: say(False, n + ': not in view')
        if dp.sum() > 60 and sh.sum() > 60: v = np.median(alb[sh]) / np.median(alb[dp]); say(v >= lim['shallow'], 'the shallows against the deep: %.2f times as bright' % v)
    # do the coasts and ranges lie where they should: the picture against the globe laid under it, slid about
    m = nd.binary_erosion(see if night else lit, iterations=6)     # (in low light all the ground in view, the Ring's light shows it: the sunlit sliver alone is too little to go by)
    if m.sum() > 3000:
        s1, s2 = 1.6 * scale, 8 * scale; F = lambda a: nd.gaussian_filter(a, s1) - nd.gaussian_filter(a, s2); w = m.astype(np.float32); gp = np.nan_to_num(T.G.read('color', lo, la) / 255); pl, pab = lab(np.stack([nd.gaussian_filter(gp[..., k], s1) for k in range(3)], -1)); ql, qab = lab(np.stack([nd.gaussian_filter(im[..., k], s1) for k in range(3)], -1))
        A = [F(pl * w), F(pab[..., 0] * w), F(pab[..., 1] * w)]; B = [F(ql * w), F(qab[..., 0] * w), F(qab[..., 1] * w)]; r = max(1, int(round(scale))); R = 8
        best = (-9, 0, 0); mm = nd.binary_erosion(m, iterations=int(4 * scale)); yy, xx = np.nonzero(mm); keep = (yy > R * r) & (yy < im.shape[0] - R * r - 1) & (xx > R * r) & (xx < im.shape[1] - R * r - 1); yy, xx = yy[keep][::3], xx[keep][::3]
        for dy in range(-R, R + 1):
            for dx in range(-R, R + 1):
                c = np.mean([np.corrcoef(a[yy, xx], b[yy + dy * r, xx + dx * r])[0, 1] for a, b in zip(A, B)])
                if c > best[0]: best = (c, dx * r / scale, dy * r / scale)
        say(math.hypot(best[1], best[2]) <= lim['off'] and best[0] >= lim['fit'][night], 'coasts and ranges: %.1f px off (%.0f across, %.0f down), fit %.2f' % (math.hypot(best[1], best[2]), best[1], best[2], best[0]))
    if night:
        t = T.G.read('night', lo, la); land = T.at(T.reg, lo, la) >= 0; dark = see & (sun < -.02) & land; a, b = dark & (t > .45), dark & (t < .05)
        if a.sum() > 40: v = (y[a].mean() + 2) / (y[b].mean() + 2); say(v >= lim['towns'], 'the towns: %.1f times as bright as the land beside them' % v)
    lo_, hi_, top = lim['light'][name]; v = y[on & (f > .05)]; say(lo_ <= v.mean() <= hi_ and np.percentile(v, 99) <= top, 'brightness: mean %.0f (%d to %d), brightest hundredth %.0f (at most %d)' % (v.mean(), lo_, hi_, np.percentile(v, 99), top))
    if not night: G1, G2 = nd.gaussian_filter(y, .8), nd.gaussian_filter(y, 1.6); k = nd.binary_erosion(lit & (kind >= 0) & (f > .5), iterations=3); v = (y - G1)[k].std() / (G1 - G2)[k].std(); say(v >= lim['grain'][name[:3] == 'orb'], 'detail: the finest grain is %.2f of the next finest' % v)
def upclose(im, lon, lat, facing, T):
    """The lower half of the picture from orbit is right under the platforms: is there ground to look at, in every region of it? (Any picture is looked at 4096 wide, in squares of 64 px.)"""
    H, W = im.shape[:2]; k = 4096 / W; W, H = 4096, round(H * k); big = lambda a, how: np.asarray(Image.fromarray(a.astype(np.float32)).resize((W, H), how)); y = big((im @ [.299, .587, .114]) * 255, Image.BICUBIC); lon, lat, facing = (big(a, Image.NEAREST) for a in (lon, lat, facing)); d = y - nd.gaussian_filter(y, 2); r = np.where(np.isnan(facing), -1, T.at(T.reg, np.nan_to_num(lon), np.nan_to_num(lat))); got = {}
    for j in range(H // 2, H - 63, 64):
        for i in range(0, W - 63, 64):
            k = r[j:j + 64, i:i + 64]
            if k[0, 0] >= 0 and (k == k[0, 0]).all(): got.setdefault(T.names[k[0, 0]], []).append(d[j:j + 64, i:i + 64].std())
    v = {n: float(np.median(a)) for n, a in got.items() if len(a) >= 12}; top = max(v.values(), default=0)
    say('rust' in v and min(v.values()) >= LIMITS['near'] and v['rust'] >= LIMITS['even'] * top, 'the ground up close, strength of its finest detail: %s (at least %.1f, the Rust at least %.2f of the most)' % (', '.join('%s %.1f' % (T.full[n], a) for n, a in sorted(v.items())), LIMITS['near'], LIMITS['even']))
def ringcolor(im, m, what):
    m = m & (im[..., 3] > .35); v = (im[..., :3] @ [.299, .587, .114]); m &= v > np.percentile(v[m], 50) if m.sum() > 200 else m
    if m.sum() < 200: return say(False, what + ': not in view')
    L, ab = lab(im[..., :3]); a = med(ab, m); w = lab(np.array([[.96, .80, .66]]) ** (1 / 2.2))[1][0]; say(turn(ang(a), ang(w)) <= LIMITS['ringhue'] and size(a) >= LIMITS['ringwarm'], '%s: hue %.0f, strength %.3f (coral cream is %.0f, %.3f)' % (what, ang(a), size(a), ang(w), size(w)))
def normal(v): e = math.asin(v['open']); c, s = math.cos(v['tilt']), math.sin(v['tilt']); return np.array([-math.cos(e) * s, math.cos(e) * c, -math.sin(e)])
def outline(fn, im, lon, lat, facing, T, name):
    on = ~np.isnan(facing); r = np.where(on, T.at(T.reg, np.nan_to_num(lon), np.nan_to_num(lat)), -2); e = (r != np.roll(r, 1, 0)) | (r != np.roll(r, 1, 1)); o = im.copy(); o[e] = (1, 1, .2); Image.fromarray((o * 255).astype(np.uint8)).save(fn.replace('.png', '-%s.png' % name))
def main():
    a = sys.argv[1:]; opt = lambda n, d: (a.pop(a.index(n) + 1), a.remove(n))[0] if n in a else d; ring, orb, fig = opt('--ring', os.path.join(ROOT, 'art', 'ring')), opt('--orbital', os.path.join(ROOT, 'art', 'orbital')), opt('--map', None); oj = open(opt('--js', os.path.join(ROOT, 'js', 'orbital.js'))).read(); T = Truth(); rd = lambda f: np.asarray(Image.open(f).convert('RGBA')).astype(np.float32) / 255
    A = js(os.path.join(ring, 'ring-art.js'), 'RING_ART'); vw = A.get('view'); new = vw is not None; vw = vw or OLD_DISC; D = V.Disc(vw['lon'], vw['lat'], vw['roll']); say_ = lambda s: print('\n' + s)
    want = lambda n: not a or n in a or n.replace('ithaca-', '') in a
    if any(want('ithaca-' + t) for t in vw['light']):
        say_('The planet from afar: longitude %g, latitude %g in the middle, the pole %g degrees to the right%s' % (vw['lon'], vw['lat'], vw['roll'], '' if new else ' (no "view" in ring-art.js: the one before it)')); n = normal(vw); p = D.pole(); say(p[2] > .15, 'the north pole is %s' % ('on this side, %.2f of the way in' % p[2] if p[2] > .02 else 'on the edge or behind it')); s = math.degrees(math.acos(min(1, abs(float(n @ p))))); say(LIMITS['slant'][0] <= s <= LIMITS['slant'][1], 'the Ring swings %.0f degrees from the equator (the ringfall belt: 28)' % s)
        P = A['ithaca-day']; mx = max(min(max(A['layout']['wide']['planet'][2] * min(w, h), 90), 560) * d / P['r'] for w, h, d in SCREENS); say(mx <= LIMITS['stretch'], 'drawn at most %.2f times its painted size on the three screens' % mx)
    for t, L in vw['light'].items():
        n = 'ithaca-' + t
        if not want(n) or not os.path.exists(os.path.join(ring, n + '.webp')): continue
        im = rd(os.path.join(ring, n + '.webp')); q = A[n]; H, W = im.shape[:2]; y, x = np.mgrid[0:H, 0:W].astype(np.float64); x = (x + .5 - q['cx']) / q['r']; y = (y + .5 - q['cy']) / q['r']; lon, lat, z = D.ground(x, y); l = np.array(L) / np.linalg.norm(L); z0 = np.nan_to_num(z); sun = x * l[0] + y * l[1] + z0 * l[2]
        nn = normal(vw); tz = -(nn[0] * x + nn[1] * y) / nn[2]; rho = np.sqrt(x * x + y * y + tz * tz); band = (rho > 1.36) & (rho < 2.1)
        say_(n); T.capwanted = True; over = band & (tz > 0); f = np.where(over, np.nan, z); check(t, im[..., :3], lon, lat, f, np.where(np.isnan(z), -1, sun), T, q['r'] / 420, t != 'day')
        if t == 'day' and 'ring-' + t not in A and 'ring' not in A: b = x * l[0] + y * l[1] + tz * l[2]; ringcolor(im, band & np.isnan(z) & ~((b < 0) & (rho * rho - b * b < 1.1)), 'the Ring')
        if fig: outline(fig, im[..., :3], lon, lat, z, T, t)
    for n in ('ring-day', 'ring'):
        if n in A and want('ring-day' if n == 'ring' else n): say_(n); im = rd(os.path.join(ring, n + '.webp')); q = A[n]; H, W = im.shape[:2]; y, x = np.mgrid[0:H, 0:W].astype(np.float64); x = (x + .5 - q['cx']) / q['r']; y = (y + .5 - q['cy']) / q['r']; ringcolor(im, np.hypot(x, y) > 1.1, 'the Ring')
    O = js(os.path.join(orb, 'orbital-art.js'), 'ORBITAL_ART'); vo = O.get('view') or OLD_ORBIT; C = V.Orbit(vo['lon'], vo['lat'], vo['heading'], vo['h'], vo['pitch'], vo['fov'], O['w'] / O['h'])
    if any(want('orbit-' + t) for t in vo['sun']):
        cover = float(re.search(r'ORB_SKY = \{\s*cover: ([\d.]+)', oj).group(1)); say_('The planet below Orbital platforms: over longitude %g, latitude %g%s' % (vo['lon'], vo['lat'], '' if 'view' in O else ' (no "view" in orbital-art.js: the one before it)')); mx = max(max(w / O['w'], h / O['h']) * cover * d for w, h, d in SCREENS); say(mx <= LIMITS['stretch'], 'drawn at most %.2f times its painted size on the three screens' % mx)
        if 'ring' in vo: s = 90 - abs(vo['ring'][1]); say(LIMITS['slant'][0] <= s <= LIMITS['slant'][1], 'the Ring swings %.0f degrees from the equator' % s)
    if want('orbit-morning'): say('morning' in vo['sun'] and "'morning') { g.translate" not in oj, 'morning has a picture of its own (dusk\'s mirrored puts east where west is)')
    for t, (az, el) in vo['sun'].items():
        n = 'orbit-' + t
        if not want(n) or not os.path.exists(os.path.join(orb, n + '.webp')): continue
        im = rd(os.path.join(orb, n + '.webp'))[..., :3]; H, W = im.shape[:2]; y, x = np.mgrid[0:H, 0:W]; lon, lat, mu = C.ground((x + .5) / W, (y + .5) / H); az, el = math.radians(az), math.radians(el); l = math.cos(el) * (math.cos(az) * C.ahead + math.sin(az) * C.right) + math.sin(el) * C.up; sun = np.where(np.isnan(mu), -1, V.vec(np.nan_to_num(lon), np.nan_to_num(lat)) @ l); T.capwanted = False
        say_(n); check(n, im, lon, lat, mu, sun, T, W / 2048, t != 'day')
        if t == 'day': upclose(im, lon, lat, mu, T)
        if fig: outline(fig, im, lon, lat, mu, T, n)
    print('\n' + ('FAIL: %d of these are not as they should be' % len(bad) if bad else 'PASS')); sys.exit(1 if bad else 0)
if __name__ == '__main__': main()

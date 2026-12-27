# The atlas of Ithaca I (LORE.md: The atlas): draws the Lore guide's art/lore/atlas.webp (2400 x 1620: the whole planet flat, longitude
# -180 at the left, north up, with every region, territory, sea and landmark named, the ringfall belt, a legend and Argos) and
# art/lore/atlas-globe.webp (three sides of the globe). The planet itself is out/surface.png (paint.py), its lines lines.py's.
# orbit() puts the Lore guide's Ithaca I from orbit (art/lore/ithaca.webp, and its crop art/menu/campaign.webp) together from the Ring
# map's own sky, planet, star and moon in full daylight (out/orbit: GROUND=GROUND python3 tools/ringsky/ringsky.py lore tools/atlas/out/orbit, first).
# Usage: python3 tools/atlas/make.py atlas (or orbit)
import os, math, json, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import planet as P, shape as SH
from lines import lines
from sky import moon
W, H, TOP, BOT, SS = 2400, 1200, 90, 330, 2                      # (drawn at twice the size, then shrunk)
FONTS = '/usr/share/fonts/truetype/'
F = lambda s: ImageFont.truetype(FONTS + 'liberation/LiberationSerif-Italic.ttf', int(s * SS))
FR = lambda s: ImageFont.truetype(FONTS + 'liberation/LiberationSerif-Regular.ttf', int(s * SS))
FB = lambda s: ImageFont.truetype(FONTS + 'dejavu/DejaVuSerif-Bold.ttf', int(s * SS))
CREAM, DARK, HALO = (255, 249, 231, 255), (30, 42, 64, 255), (8, 10, 16)
# where each name is written (longitude, latitude of its middle)
REGION_AT = {'rust': (-131, 2), 'green': (-80, 43.5), 'ember': (-148, 69.5), 'grass': (-13, 11.5), 'black': (-9.5, -39), 'cinder': (92, -47.5), 'steam': (92, 28), 'shoals': (-61, -8), 'bloom': (150, -2.5)}
TERR_AT = {'pathfinder': (-120, 19), 'redwash': (-154, 24), 'dustgate': (-101, -19), 'ironbluff': (-149, -14), 'passenger': (-80, 24), 'tallpine': (-64, 53), 'stillwater': (-104, 48.5), 'goldleaf': (-160, 56),
  'foxford': (-124, 60.5), 'herdway': (-29, 26), 'ledger': (12, 30), 'windsweep': (-11, -6), 'delta': (-29, -30), 'heron': (8, -30), 'northcap': (-103, 77.5), 'southcap': (40, -79), 'ringfall': (80, -14.5),
  'ashfield': (121, -41.5), 'cinderrift': (54, -56.5), 'terraces': (111, 9), 'geyser': (76, 5), 'palmkeys': (-60, 5), 'lantern': (-58, -26.5), 'violet': (150, -27), 'bloomedge': (151, 21)}
COL = dict(uplink=(120, 230, 255), hull=(255, 226, 110), town=(255, 240, 200), post=(140, 255, 170), wreck=(255, 138, 118), spire=(214, 190, 255), breach=(233, 170, 255), place=(255, 255, 255))
LEFT = {'wreck of the Ninth Survey', 'Lantern Reef Uplink'}                           # (named on the left of their mark)
LEGEND = [('uplink', 'Uplink (relay tower to home)'), ('post', 'Trade Post (neutral)'), ('hull', "the Pathfinder's hull"), ('town', 'Passenger Town, the empty town'),
  ('wreck', 'wreck of a failed landing (a log to recover)'), ('spire', 'fallen Ring shard'), ('breach', 'breaches into the Hollow'), ('place', 'named place')]
beltlat = lambda lo: 28 * math.cos(math.radians(lo + 120))
class Sheet:
    """A picture being lettered: words and marks on a layer of their own, over the soft dark (or pale) glow each one throws."""
    def __init__(s, im): s.im = im.convert('RGBA'); s.ov = Image.new('RGBA', im.size); s.d = ImageDraw.Draw(s.ov); s.glow = {}
    def shade(s, col):
        if col not in s.glow: s.glow[col] = Image.new('L', s.im.size)
        return ImageDraw.Draw(s.glow[col])
    def text(s, x, y, t, f, fill=CREAM, sp=0, anchor='mm', halo=HALO, w=3.2):
        x, y = x * SS, y * SS; g = s.shade(halo); ws = [f.getlength(c) for c in t] if sp else [f.getlength(t)]; full = sum(ws) + sp * SS * (len(ws) - 1); x -= {'l': 0, 'm': full / 2, 'r': full}[anchor[0]]
        for c, k in zip(t if sp else [t], ws):
            g.text((x, y), c, font=f, fill=225, stroke_width=int(w * SS), stroke_fill=225, anchor='lm'); s.d.text((x, y), c, font=f, fill=fill, anchor='lm'); x += k + sp * SS
    def mark(s, x, y, k, r=8):
        x, y, r = x * SS, y * SS, r * SS; c = COL[k] + (255,); o = (10, 12, 18, 255); w = int(1.8 * SS); g = s.shade(HALO); g.ellipse([x - r * 1.7, y - r * 1.7, x + r * 1.7, y + r * 1.7], fill=150)
        if k == 'uplink': s.d.polygon([(x, y - 1.35 * r), (x + 1.1 * r, y), (x, y + 1.35 * r), (x - 1.1 * r, y)], fill=c, outline=o, width=w)
        elif k == 'wreck':
            for col, q in ((o, 4.6), (c, 2.6)):
                for m in (1, -1): s.d.line([x - r, y - m * r, x + r, y + m * r], fill=col, width=int(q * 1.5 * SS))
        elif k == 'post': s.d.rectangle([x - .9 * r, y - .9 * r, x + .9 * r, y + .9 * r], fill=c, outline=o, width=w)
        else: s.d.ellipse([x - r, y - r, x + r, y + r], fill=c, outline=o, width=w)
    def done(s, blur=2.6):
        for col, m in s.glow.items(): s.im = Image.alpha_composite(s.im, Image.merge('RGBA', [Image.new('L', s.im.size, v) for v in col] + [m.filter(ImageFilter.GaussianBlur(blur * SS)).point(lambda v: min(255, int(v * .92)))]))
        s.im = Image.alpha_composite(s.im, s.ov); return s.im
def borders(size, X, Y, L, w=1.):
    """The territories' thin lines and the regions' thicker ones, pale with a dark edge, on a layer of their own."""
    ov = Image.new('RGBA', size); d = ImageDraw.Draw(ov)
    for dark in (True, False):
        for kind, p, *_ in L['borders']:
            for off in (-360, 0, 360):
                q = [(X(a + off), Y(b)) for a, b in p]
                if max(x for x, _ in q) < 0 or min(x for x, _ in q) > size[0]: continue
                thick = (3.2 if kind == 1 else 1.7) * w
                d.line(q, fill=(16, 13, 16, 190) if dark else (255, 244, 220, 235 if kind == 1 else 170), width=max(1, int((thick + 2.6 * w if dark else thick) * SS)), joint='curve')
    return ov
def flat():
    px = lambda lo, la: ((lo + 180) / 360 * W, (90 - la) / 180 * H + TOP); L = lines()
    im = Image.new('RGB', (W * SS, (H + TOP + BOT) * SS), (18, 22, 29)); m = Image.open(os.path.join(P.OUT, 'surface.png')).convert('RGB').resize((W * SS, H * SS), Image.LANCZOS); im.paste(m, (0, TOP * SS))
    k = W * SS / 360; ov = borders((W * SS, H * SS), lambda a: (a + 180) * k, lambda b: (90 - b) * k, L); im = im.convert('RGBA'); im.alpha_composite(ov, (0, TOP * SS)); s = Sheet(im)
    # the ringfall belt, and the ring round what lies beneath the Bloom
    b = [px(lo, beltlat(lo)) for lo in np.arange(-180, 180.1, 1.5)]
    for i in range(0, len(b) - 2, 4): q = [(x * SS, y * SS) for x, y in b[i:i + 3]]; s.shade(HALO).line(q, fill=110, width=6 * SS); s.d.line(q, fill=(255, 210, 148, 225), width=int(2.6 * SS))
    s.text(*px(-178, beltlat(-178) - 4.2), 'ringfall belt', F(22), (255, 216, 158, 255), anchor='lm')
    x, y = px(146, -20.5); s.d.ellipse([(x - 92) * SS, (y - 62) * SS, (x + 92) * SS, (y + 62) * SS], outline=(240, 184, 255, 235), width=int(2.6 * SS)); s.text(x + 14, y + 80, 'the Hollow lies beneath', F(21), (243, 208, 255, 255))
    for n, lo, la in SH.SEAS: s.text(*px(lo, la), n, F(31), (178, 219, 232, 245), sp=7, halo=(6, 24, 44))
    for n, lo, la in (('THE POLAR CAPS', -28, 84), ('THE POLAR CAPS', 122, -85)): s.text(*px(lo, la), n, FB(27), DARK, sp=9, halo=(240, 246, 250))
    for r, at in REGION_AT.items(): s.text(*px(*at), SH.REGNAME[r], FB(28), (255, 240, 208, 255), sp=8, w=4)
    for i, t in enumerate(SH.IDS):
        ice = SH.REG[i] == 'polar'; s.text(*px(*TERR_AT[t]), SH.TERR[i], F(26), DARK if ice else CREAM, halo=(240, 246, 250) if ice else HALO)
    for kind, n, lo, la, t in SH.LANDMARKS:
        x, y = px(lo, la); left = n in LEFT; s.mark(x, y, kind); ice = SH.REG[SH.IX[t]] == 'polar'
        s.text(x + (-15 if left else 15), y, n, FR(20.5), (24, 74, 104, 255) if ice else COL[kind] + (255,), anchor='rm' if left else 'lm', halo=(240, 246, 250) if ice else HALO)
    # the header, the legend and Argos
    s.text(W / 2, 46, 'ITHACA I', FB(40), (255, 232, 196, 255), sp=14); s.text(20, 46, 'Pathfinder survey, revised T+31', F(24), (200, 190, 170, 255), anchor='lm'); s.text(W - 20, 46, 'Atlas of the four vanguards', F(24), (200, 190, 170, 255), anchor='rm')
    y0 = H + TOP + 30
    for i, (kind, n) in enumerate(LEGEND): x, y = 60 + i // 4 * 760, y0 + 40 + i % 4 * 52; s.mark(x, y, kind); s.text(x + 22, y, n, FR(24), anchor='lm')
    s.d.line([1560 * SS, (y0 + 20) * SS, 1560 * SS, (y0 + 240) * SS], fill=(90, 90, 90, 255), width=2 * SS)
    s.text(1000, y0 + 268, 'thin lines: Contingency territories · thick lines: regions · dashed: the ringfall belt (strike sites cluster under it)', F(20), (190, 185, 170, 255))
    ax, ay, R = W - 200, y0 + 146, 130; m = moon(R * 2 * SS); s.im.alpha_composite(m, ((ax - R) * SS, (ay - R) * SS))
    s.mark(ax - 42, ay - 34, 'uplink'); s.text(ax - 27, ay - 34, 'Lunar Relay', FR(20.5), COL['uplink'] + (255,), anchor='lm'); s.text(ax + 16, ay + 54, 'Silent Crater', F(22)); s.text(ax, y0 - 4, 'ARGOS, the moon', FB(23)); s.text(ax - R - 24, ay + R - 12, 'reached by orbit only · no Murmur', F(20), anchor='rm')
    return s.done().convert('RGB').resize((W, H + TOP + BOT), Image.LANCZOS)
def globes():
    """Three sides of the planet with its territories' lines, lit from the upper left."""
    N, w = 560, 4800; tex = Image.open(os.path.join(P.OUT, 'surface.png')).convert('RGBA').resize((w, w // 2), Image.LANCZOS); k = w / 360
    tex.alpha_composite(borders(tex.size, lambda a: (a + 180) * k, lambda b: (90 - b) * k, lines(), .9)); tex = np.asarray(tex.convert('RGB'), np.float32)
    n = N * SS; can = Image.new('RGB', ((N * 3 + 80) * SS, (N + 120) * SS), (8, 10, 16)); s = Sheet(can); out = np.asarray(can, np.float32).copy(); from scipy import ndimage as nd
    for q, (lo0, la0, name) in enumerate([(-125, 12, 'The Rust and Greenreach'), (-32, 2, 'The Warm Sea, the Shoals and the Long Grass'), (112, -12, 'Cinderlands and the Bloom')]):
        y, x = np.mgrid[0:n, 0:n]; u = (x + .5 - n / 2) / (n / 2 * .92); v = -(y + .5 - n / 2) / (n / 2 * .92); rr = u * u + v * v; rho = np.sqrt(rr); z = np.sqrt(np.clip(1 - rr, 0, 1)); a = math.radians(la0)
        Y = v * math.cos(a) + z * math.sin(a); Z = -v * math.sin(a) + z * math.cos(a); la = np.degrees(np.arcsin(np.clip(Y, -1, 1))); lo = (np.degrees(np.arctan2(u, Z)) + lo0 + 180) % 360
        c = np.stack([nd.map_coordinates(tex[..., i], [(90 - la) * k - .5, lo * k - .5], order=1, mode='grid-wrap') for i in range(3)], -1)
        nl = (u * -.44 + v * .48 + z * .76) / 1.0; lit = .16 + .95 * P.sstep(-.18, .55, nl) * (.55 + .45 * np.maximum(nl, 0)); fr = (1 - z) ** 2.6; air = np.array([.30, .55, 1.0]) * 255
        c = c * (lit * (1 - .35 * fr))[..., None] + air * (.5 * fr * np.clip(nl + .35, 0, 1))[..., None]; e = np.clip((1 - rho) * n / 2 * .92 + .5, 0, 1)[..., None]
        d = np.maximum(rho - 1, 0); g = (np.exp(-d / .012) * .6 + np.exp(-d / .04) * .2) * np.clip(.2 + 1.1 * (u * -.44 + v * .48) / np.maximum(rho, 1e-4), .04, 1.2)
        x0, y0 = (20 + q * (N + 20)) * SS, 20 * SS; o = out[y0:y0 + n, x0:x0 + n]; o[:] = np.clip((o + air * g[..., None]) * (1 - e) + c * e, 0, 255)
        s.text(20 + q * (N + 20) + N / 2, N + 60, name, F(30), (230, 220, 200, 255))
    s.im = Image.fromarray(out.astype(np.uint8)).convert('RGBA'); return s.done().convert('RGB').resize((N * 3 + 80, N + 120), Image.LANCZOS)
def draw():
    for im, f, q in ((flat(), 'atlas.webp', 78), (globes(), 'atlas-globe.webp', 84)):
        fn = os.path.join(P.ROOT, 'art', 'lore', f); im.save(fn, quality=q, method=6); print(f, im.size, os.path.getsize(fn))
def orbit():
    D = os.path.join(P.OUT, 'orbit'); assert os.path.exists(D), 'first: GROUND=GROUND python3 tools/ringsky/ringsky.py lore ' + D     # (the Ring map's own planet, in full daylight)
    A = lambda f: Image.open(os.path.join(D, f)).convert('RGBA'); w, h = 2560, 1440; X, Y = 1496, 744
    im = A('sky.webp').resize((w, w * 5 // 8), Image.LANCZOS).crop((0, 80, w, 80 + h)); s = A('corvane.webp').resize((1150, 1150), Image.LANCZOS); lay = Image.new('RGBA', (w, h), (0, 0, 0, 255)); lay.paste(s, (84 - 575, 110 - 575), s)
    im = Image.fromarray(np.clip(np.asarray(im, np.float32) + np.asarray(lay, np.float32) * [1, 1, 1, 0], 0, 255).astype(np.uint8), 'RGBA')
    f = Image.new('L', (w, h)); d = ImageDraw.Draw(f)           # (ringfall: a few pieces of the Ring coming down on the day side)
    for x, y, l in ((940, 250, 90), (1064, 196, 60), (1120, 268, 120), (1240, 214, 70), (1010, 356, 80)):
        for k in range(40): t = k / 40; d.line([x + l * .62 * t, y + l * t, x + l * .62 * (t + .03), y + l * (t + .03)], fill=int(235 * t ** 1.6), width=2 + (t > .8))
    im.paste((255, 226, 196), (0, 0), f.filter(ImageFilter.GaussianBlur(.9)))
    art = json.loads(open(os.path.join(D, 'ring-art.js')).read().split('window.RING_ART = ', 1)[1].rstrip().rstrip(';'))
    for n in ('ring-day', 'planet-day'):                        # (the Ring first, then the planet with the Ring's front over it; Ithaca I 420 px in radius)
        q = art[n]; k = 420 / q['r']; p = A(n + '.webp').resize((round(q['w'] * k), round(q['h'] * k)), Image.LANCZOS); im.alpha_composite(p, (round(X - q['cx'] * k), round(Y - q['cy'] * k)))
    m = A('argos-day.webp').resize((136, 136), Image.LANCZOS); im.alpha_composite(m, (2200, 76))
    im = im.convert('RGB').resize((1280, 720), Image.LANCZOS); c = im.crop((748 - 232, 372 - 232, 748 + 232, 372 + 232)).resize((160, 160), Image.LANCZOS)
    for o, f, q in ((im, 'lore/ithaca.webp', 86), (c, 'menu/campaign.webp', 84)): fn = os.path.join(P.ROOT, 'art', f); o.save(fn, quality=q, method=6); print(f, os.path.getsize(fn))

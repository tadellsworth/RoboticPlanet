"""Art sheets for each SAM option and the comparison sheets (A, B, C side by side with the game's Flak Gun, Pulse
Turret and Mortar Pit for scale), from out/<V>/art and the game's own art.
   python3 sheets.py"""
import os, json
from PIL import Image, ImageDraw, ImageFont
W = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.normpath(os.path.join(W, '..', 'out'))
GAME = os.path.normpath(os.path.join(W, '..', 'game', 'art'))
CAP = {'A': 4, 'B': 4, 'C': 2}
NAME = {'A': 'A  Box Battery', 'B': 'B  Cell Deck', 'C': 'C  Twin Rail'}
SAND, NIGHT = (201, 190, 168, 255), (38, 42, 52, 255)
try: F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 22); f2 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 16)
except Exception: F = f2 = ImageFont.load_default()
def im(p): return Image.open(p).convert('RGBA')
def stack(*ps):
    out = None
    for p in ps:
        if p is None or not os.path.exists(p): continue
        i = im(p); out = i if out is None else Image.alpha_composite(out, i)
    return out
def sam(V, team=0, rot=14, load=None, tod='day', down=False):
    a = f'{OUT}/{V}/art' + ('' if tod == 'day' else '/tod/night'); load = CAP[V] if load is None else load
    if V == 'B':
        base = f'{a}/buildings/sam-{"down-" if down else ""}{load}@{team}.png'
        if tod != 'day' and down: base = f'{OUT}/{V}/art/buildings/sam-down-{load}@{team}.png'
        return stack(base, f'{a}/buildings/sam-head-{rot}.png')
    base = f'{a}/buildings/sam{"-down" if down else ""}@{team}.png'
    return stack(base, f'{a}/buildings/sam-head-{rot}-{load}.png')
def game(t, rot=14, tod='day', team=0):
    a = GAME + ('/buildings' if tod == 'day' else '/tod/night/buildings')
    heads = {'flak': f'flak-head-{rot}.webp', 'turret': f'turret-head-{rot}@{team}.webp', 'mortar': f'mortar-head-{rot}.webp'}
    return stack(f'{a}/{t}@{team}.webp', f'{a}/{heads[t]}')
SCALE = {'flak': 1.3, 'turret': 1.4, 'mortar': 1.3, 'sam': 1.3}
def card(img, size, scale, bg, label=None, dark=False):
    """img (a 512 sprite drawn at `scale` tiles) on a cell `size` px wide; all cards share one tile size"""
    c = Image.new('RGBA', (size, size + 30), bg)
    if img is not None:
        px = int(size * scale / 1.4); i = img.resize((px, px), Image.LANCZOS)
        c.alpha_composite(i, ((size - px) // 2, size - px + int(px * 0.0)))
    if label: ImageDraw.Draw(c).text((8, size + 4), label, fill=(235, 235, 235) if dark else (40, 36, 30), font=f2)
    return c
def row(cards, bg):
    w = sum(c.width for c in cards); h = max(c.height for c in cards); r = Image.new('RGBA', (w, h), bg); x = 0
    for c in cards: r.alpha_composite(c, (x, 0)); x += c.width
    return r
def col(rows, bg, title=None, dark=False):
    w = max(r.width for r in rows); h = sum(r.height for r in rows) + (40 if title else 0); o = Image.new('RGBA', (w, h), bg); y = 0
    if title: ImageDraw.Draw(o).text((10, 8), title, fill=(235, 235, 235) if dark else (30, 26, 20), font=F); y = 40
    for r in rows: o.alpha_composite(r, (0, y)); y += r.height
    return o
os.makedirs(f'{OUT}/sheets', exist_ok=True)
paths = {}
# ---- one sheet per option
for V in 'ABC':
    cap = CAP[V]
    r1 = row([card(sam(V, 0), 360, 1.3, SAND, 'player (@0)'), card(sam(V, 1), 360, 1.3, SAND, 'rival (@1)'),
              card(sam(V, 0, down=True), 360, 1.3, SAND, 'damaged (sam-down)'), card(sam(V, 0, tod='night'), 360, 1.3, NIGHT, 'night', True),
              card(sam(V, 0, load=0), 360, 1.3, SAND, 'all rounds fired')], SAND)
    r2 = row([card(sam(V, 0, rot=r), 180, 1.3, SAND, f'dir {r}') for r in range(16)][:8], SAND)
    r3 = row([card(sam(V, 0, rot=r), 180, 1.3, SAND, f'dir {r}') for r in range(16)][8:], SAND)
    r4 = row([card(sam(V, 0, rot=4, load=k), 220, 1.3, SAND, f'{k} loaded') for k in range(cap, -1, -1)] +
             [card(sam(V, 0, rot=12, load=k), 220, 1.3, SAND, f'{k} loaded (back)') for k in (cap, 0)], SAND)
    eff = f'{OUT}/{V}/art/effects'
    mis = Image.new('RGBA', (1500, 300), (95, 112, 84, 255)); d = ImageDraw.Draw(mis)
    for i, n in enumerate(['sam-missile@0', 'sam-missile@1']):
        m = im(f'{eff}/{n}-256.png'); fl = im(f'{eff}/sam-missile-flame-256.png'); mis.alpha_composite(fl, (i * 260, 0)); mis.alpha_composite(m, (i * 260, 0)); d.text((i * 260 + 8, 250), n + ' in flight', fill=(240, 240, 240), font=f2)
    for j, n in enumerate(['sam-muzzle', 'sam-backblast']):
        s = im(f'{eff}/{n}.png').resize((6 * 80, 80), Image.LANCZOS); mis.alpha_composite(s, (540, 30 + j * 120)); d.text((540, 112 + j * 120), n + ' (6 frames)', fill=(240, 240, 240), font=f2)
    sh = col([r1, r2, r3, r4, mis], SAND, f'SAM Launcher option {NAME[V]}: base, damaged, night, 16 headings, rounds loaded, round in flight, launch flash')
    p = f'{OUT}/sheets/sheet-{V}.png'; sh.save(p); paths['sheet-' + V] = p
# ---- comparison: A, B, C next to the existing defences, day and night, at two sizes
for tod, bg, dark in (('day', SAND, False), ('night', NIGHT, True)):
    for size, tag in ((300, 'close'), (120, 'normal')):
        cards = [card(game('turret', tod=tod), size, SCALE['turret'], bg, 'Pulse Turret', dark), card(game('flak', tod=tod), size, SCALE['flak'], bg, 'Flak Gun', dark),
                 card(game('mortar', tod=tod), size, SCALE['mortar'], bg, 'Mortar Pit', dark)]
        cards += [card(sam(V, 0, tod=tod), size, 1.3, bg, 'SAM ' + V, dark) for V in 'ABC']
        if tod == 'day': cards += [card(sam(V, 1, rot=6), size, 1.3, bg, f'SAM {V} @1', dark) for V in 'ABC']
        sh = col([row(cards, bg)], bg, f'SAM options next to the defences ({tod}, {tag}: tile {int(size / 1.4 * 1.0)} px)', dark)
        p = f'{OUT}/sheets/compare-{tod}-{tag}.png'; sh.save(p); paths[f'compare-{tod}-{tag}'] = p
# A/B/C side by side: full, one fired, empty, damaged
cards = []
for V in 'ABC':
    cap = CAP[V]
    cards.append(row([card(sam(V, 0, rot=r, load=k), 260, 1.3, SAND, f'{V} {lab}') for r, k, lab in ((14, cap, 'loaded'), (2, cap - 1, 'one fired'), (6, 0, 'empty'))] +
                     [card(sam(V, 0, down=True), 260, 1.3, SAND, f'{V} damaged'), card(sam(V, 0, tod='night', rot=10), 260, 1.3, NIGHT, f'{V} night', True)], SAND))
sh = col(cards, SAND, 'SAM options A / B / C: loaded, one fired, empty, damaged, night'); p = f'{OUT}/sheets/compare-abc.png'; sh.save(p); paths['compare-abc'] = p
json.dump(paths, open(f'{W}/sheets.json', 'w'), indent=1)
print('\n'.join(paths.values()))

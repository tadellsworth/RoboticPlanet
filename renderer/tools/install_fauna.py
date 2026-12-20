"""Writes the wildlife sprites (ART_GUIDE Batch 60, style A "Rendered 3D") into the game's art folder as WebP, from the
512 px renders tools/render_fauna.sh makes, and the whale's blow from fx/whaleblow.py. Run from renderer/:
    python3 tools/install_fauna.py [<renders, default out/fauna>] [<game>/art]

  fauna/<kind>-<pose>.webp          one horizontal strip of square frames, facing right (east), no ground: top-down for
                                    fliers, the hinge-back and the ash beetle (the game turns them to the heading), side on
                                    for perched birds (the game flips them)
  fauna/<kind>-<pose>-shadow.webp   fliers: each frame's silhouette, black and softened about 1 px (the ground shadow)
  fauna/<kind>-<pose>-glow.webp     the hinge-back and the ash beetle: the seam's light alone (drawn 'lighter')
  fauna/whale-blow.webp             the blow: 8 frames of 128 x 192, the blowhole at the bottom centre

and prints the art/art-manifest.js lines (frames, scale = the frame's width in the kind's size s, anchor). The lines are
kept in the manifest by hand: species of one biome get the biome on the key (loaded with it: LAZY_BIOMES).
"""
import os, subprocess, sys
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REN = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'out', 'fauna')
ART = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, '..', 'art')
OUT = os.path.join(ART, 'fauna'); os.makedirs(OUT, exist_ok=True)

# kind-pose: frames, sheet px a frame, the frame's width in s (K.size * zoom: matched to the code's shapes), anchor,
# shadow strip, glow strip, the lazy biome on the key (or '')
SPEC = {
    'songbird-fly': (6, 64, 2.4, [0.5, 0.5], True, False, ''),
    'songbird-perch': (3, 48, 1.6, [0.5, 0.64], False, False, ''),
    'snowbird-fly': (6, 64, 2.4, [0.5, 0.5], True, False, 'polar'),
    'snowbird-perch': (3, 48, 1.6, [0.5, 0.64], False, False, 'polar'),
    'hawk-fly': (8, 144, 2.1, [0.5, 0.5], True, False, ''),
    'vulture-fly': (8, 176, 2.7, [0.5, 0.5], True, False, ''),
    'owl-fly': (6, 96, 2.33, [0.5, 0.5], True, False, 'jungle'),
    'snowyowl-fly': (6, 96, 2.42, [0.5, 0.5], True, False, 'polar'),
    'goose-fly': (6, 96, 2.2, [0.5, 0.5], True, False, 'autumn'),
    'hinge-walk': (8, 128, 1.35, [0.5, 0.5], False, True, ''),
    'beetle-walk': (8, 64, 1.4, [0.5, 0.5], False, True, 'volcanic'),
    # Batch 61 (b/fauna_kin.js, tools/render_fauna2.sh; scale = the frame's width in s, anchor from its centre and ground)
    'alligator-walk': (9, 160, 2.1, [0.587, 0.5], False, False, 'swamp'),
    'lizard-walk': (7, 56, 1.45, [0.631, 0.5], False, False, ''),
    'turtle-walk': (7, 64, 1.12, [0.473, 0.5], False, False, ''),
    'crab-walk': (7, 56, 1.15, [0.43, 0.5], False, False, 'tropical'),
    'crawler-walk': (7, 56, 1.3, [0.392, 0.5], False, False, 'hollow'),
    'fox-side': (14, 80, 1.55, [0.564, 0.702], False, False, ''),
    'arcticfox-side': (14, 80, 1.55, [0.564, 0.702], False, False, 'polar'),
    'hare-side': (7, 64, 1.5, [0.531, 0.732], False, False, ''),
    'snowhare-side': (7, 64, 1.5, [0.531, 0.732], False, False, 'polar'),
    'switchtail-side': (7, 96, 1.35, [0.626, 0.784], False, False, 'alien'),
    'goose-swim': (1, 64, 1.1, [0.5, 0.716], False, False, 'autumn'),
    'owl-perch': (3, 40, 0.9, [0.5, 0.865], False, False, 'jungle'),
    'snowyowl-perch': (3, 40, 0.9, [0.5, 0.865], False, False, 'polar'),
    'crow-perch': (3, 56, 1.9, [0.5, 0.65], False, False, 'volcanic'),
    'crow-fly': (8, 96, 2.0, [0.5, 0.5], True, False, ''),
    'raven-fly': (8, 112, 2.1, [0.5, 0.5], True, False, 'polar'),
    'bat-fly': (18, 72, 1.75, [0.574, 0.5], True, False, ''),
    'moth-fly': (4, 24, 1.5, [0.52, 0.5], False, False, 'volcanic'),
    'fish-leap': (1, 40, 1.2, [0.583, 0.5], False, False, ''),
    'deer-side': (14, 96, 1.35, [0.5, 0.838], False, False, ''),
    'bison-side': (14, 128, 1.4, [0.486, 0.761], False, False, 'springs'),
    'gnu-side': (14, 96, 1.4, [0.5, 0.787], False, False, 'savanna'),
    'gull-fly': (7, 112, 2.6, [0.5, 0.5], True, False, ''),
    'gull-perch': (1, 64, 2.1, [0.5, 0.65], False, False, ''),
    'dolphin-leap': (3, 96, 1.75, [0.569, 0.5], False, False, ''),
    'sailwing-fly': (6, 128, 2.1, [0.548, 0.5], True, False, 'alien'),
    'cavewing-fly': (6, 128, 2.1, [0.548, 0.5], True, False, 'hollow'),
    # Batch 63: the heron (b/fauna_heron.js): side on in the shallows (wade, strike, catch, take off), top-down in flight
    'heron-wade': (14, 168, 2.1, [0.405, 0.761], False, False, 'swamp'),
    'heron-fly': (6, 128, 2.4, [0.5, 0.5], True, False, 'swamp'),
}


# (Batch 61) white coats: the warm sun leaves them cream, which reads as tan on snow; the brightest tenth of the strip
# is balanced back to a cool white
WHITE = {'arcticfox-side', 'snowhare-side', 'snowyowl-perch', 'gull-fly', 'gull-perch'}


def whiten(strip):
    px = [p for p in strip.getdata() if p[3] == 255]
    if not px: return strip
    px.sort(key=lambda p: p[0] + p[1] + p[2]); hi = px[int(len(px) * 0.9)]
    k = [t / max(1, c) for c, t in zip(hi[:3], (238, 241, 244))]
    r, g, b, a = strip.split()
    return Image.merge('RGBA', [ch.point(lambda v, kk=kk: min(255, int(v * kk))) for ch, kk in zip((r, g, b), k)] + [a])


# (Batch 63) grey plumage: the warm sun leaves it a khaki grey; the strip's mid-tones are balanced back to the code's slate
COOL = {'heron-wade': (142, 152, 162), 'heron-fly': (142, 152, 162)}


def cool(strip, target):
    px = [p for p in strip.getdata() if p[3] == 255 and 60 < sum(p[:3]) / 3 < 200]
    if not px: return strip
    mean = [sum(p[i] for p in px) / len(px) for i in range(3)]
    lum, tl = sum(mean) / 3, sum(target) / 3
    k = [t / tl * lum / max(1, m) for m, t in zip(mean, target)]
    r, g, b, a = strip.split()
    return Image.merge('RGBA', [ch.point(lambda v, kk=kk: min(255, int(v * kk))) for ch, kk in zip((r, g, b), k)] + [a])


def shrink(im, px):
    return im.convert('RGBa').resize((px, px), Image.LANCZOS).convert('RGBA')


def save(im, name, q):
    p = os.path.join(OUT, name + '.webp'); im.save(p, quality=q, method=6); return os.path.getsize(p)


ONLY = os.environ.get('ONLY', '').split()   # (just these kind-poses, e.g. ONLY="crab-walk fox-side"; the blow is skipped)
lines, total = [], 0
for kp, (n, px, w, anchor, shadow, glow, biome) in SPEC.items():
    if ONLY and kp not in ONLY: continue
    kind, pose = kp.split('-')
    strip = Image.new('RGBA', (px * n, px), (0, 0, 0, 0)); sh = strip.copy(); gl = strip.copy()
    for f in range(n):
        base = os.path.join(REN, f'A-{kind}-{pose}-{f}')
        sm = shrink(Image.open(base + '.beauty.png'), px)
        strip.paste(sm, (f * px, 0))
        if shadow:
            a = sm.getchannel('A').filter(ImageFilter.GaussianBlur(px / 96))
            s = Image.new('RGBA', sm.size, (0, 0, 0, 0)); s.putalpha(a); sh.paste(s, (f * px, 0))
        if glow:
            # the glow pass is the light on black: kept as colour with its brightness for alpha, softened a little
            g = Image.open(base + '.glow.png').convert('RGB').resize((px, px), Image.LANCZOS)
            g = Image.blend(g, g.filter(ImageFilter.GaussianBlur(px / 50)), 0.5)   # the light, and a soft halo round it
            a = g.convert('L').point(lambda v: min(255, int(v * 3)))
            gi = g.convert('RGBA'); gi.putalpha(a)
            # un-premultiply so the colour stays warm where it is faint
            px_ = gi.load()
            for y in range(px):
                for x in range(px):
                    r, gg, b, al = px_[x, y]
                    if al: px_[x, y] = (min(255, r * 255 // max(al, 1)), min(255, gg * 255 // max(al, 1)), min(255, b * 255 // max(al, 1)), al)
            gl.paste(gi, (f * px, 0))
    suf = f'-{biome}' if biome else ''
    if kp in WHITE: strip = whiten(strip)
    if kp in COOL: strip = cool(strip, COOL[kp])
    total += save(strip, kp, 88)
    lines.append(f"  'fauna-{kp}{suf}': {{ src: 'fauna/{kp}.webp', frames: {n}, scale: {w}, anchor: {anchor} }},")
    if shadow:
        total += save(sh, kp + '-shadow', 80)
        lines.append(f"  'fauna-{kp}-shadow{suf}': {{ src: 'fauna/{kp}-shadow.webp', frames: {n}, scale: {w}, anchor: {anchor} }},")
    if glow:
        total += save(gl, kp + '-glow', 85)
        lines.append(f"  'fauna-{kp}-glow{suf}': {{ src: 'fauna/{kp}-glow.webp', frames: {n}, scale: {w}, anchor: {anchor} }},")

# the whale's blow, a 2D effect sheet
if ONLY: print('\n'.join(lines)); print(f'{total} bytes of webp in {OUT}'); sys.exit(0)
tmp = os.path.join(ROOT, 'out', 'fauna-fx')
subprocess.run([sys.executable, os.path.join(ROOT, 'fx', 'whaleblow.py'), tmp], check=True)
total += save(Image.open(os.path.join(tmp, 'whale-blow.png')).convert('RGBA'), 'whale-blow', 85)
lines.append("  'fauna-whale-blow': { src: 'fauna/whale-blow.webp', frames: 8 },")
print('\n'.join(lines))
print(f'{total} bytes of webp in {OUT}')

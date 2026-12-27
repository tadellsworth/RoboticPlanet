"""The owner's picks (Dec 27 2026) of the space maps' loose pieces, made for the game: stations B "Work Yard", asteroids B "Shard",
The Graveyard's B "Warship" (space.py's models), lit as everything else out there is (ART_GUIDE.md, "Space: the loose pieces").

    python space_game.py <work> <name> ...      then      python space_game.py <work> install

  mod-solar mod-dock mod-hulk grave-arb (and -held), grave-salvage-0/1 (and -tow), grave-junk, rock-tow-1..3
        <work>/<name>.npz: paint, form and shade, for space_lit.py's form files (js/space-lit.js lights them)
  rock-<plain|ore|crystal>-<1..3>       <work>/<name>.png: the rock at 16 turns, the light always from the upper left
  heap-<0..5>                           <work>/<name>.png: one heap of wreckage on a deck, with its shadow
Needs bpy, scipy and OpenEXR."""
import math
import os
import sys
import tempfile
import time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'terrain')]
from PIL import Image  # noqa: E402

ART = os.path.join(HERE, '..', '..', 'art')
SUN = np.array([-0.62, 0.58, 0.53])       # (as js/space-lit.js has it: across, up, out of the screen)
TEAMC = '#00ffff'                          # (a side's lamps, told apart from the others by it)
# name: model, tiles across its frame, straight down?, the picture's width, the band's height, held
F = {}
for k in ('solar', 'dock', 'hulk'):
    for h in ('', '-held'): F[f'mod-{k}{h}'] = (k, 3.5, False, 512, 512, bool(h))
for h in ('', '-held'): F['grave-arb' + h] = ('arb', 4.9, False, 704, 704, bool(h))
for v in (0, 1):
    F[f'grave-salvage-{v}'] = (f'salvage{v + 1}', 2.3, True, 320, 320, False)
    F[f'grave-salvage-{v}-tow'] = (f'salvage{v + 1}', 2.3 * 1.4 / 1.2, True, 384, 384, False)
F['grave-junk'] = ('junk', 2.7, True, 320, 320, False)
for v in (1, 2, 3): F[f'rock-tow-{v}'] = (f'plain{v}', 2.7 * 16 / 12, True, 320, 320, False)
EYE = {'rock': -1.22, 'salvage': -1.05}    # (where the Shuttle's cable takes hold: SPACE_LOOK.towAt, GRAVE_LOOK.towAt)


def passes(px, samples, denoise=True):
    """One render, its passes by name: (px, px, n) each."""
    import bpy
    import OpenEXR
    import kit as K
    s = bpy.context.scene
    r = s.render
    vl = bpy.context.view_layer
    vl.use_pass_normal = vl.use_pass_position = vl.use_pass_emit = True
    r.resolution_x = r.resolution_y = px
    r.film_transparent = True
    r.threads_mode, r.threads = 'FIXED', int(os.environ.get('THREADS', 3))
    r.image_settings.media_type = 'MULTI_LAYER_IMAGE'
    r.image_settings.file_format, r.image_settings.color_depth = 'OPEN_EXR_MULTILAYER', '32'
    c = s.cycles
    c.samples, c.use_adaptive_sampling, c.use_denoising = samples, False, denoise
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transparent_max_bounces, c.sample_clamp_indirect = 6, 3, 3, 24, 4
    if denoise: c.denoiser = 'OPENIMAGEDENOISE'
    with tempfile.TemporaryDirectory() as d:
        r.filepath = d + '/a.exr'
        bpy.ops.render.render(write_still=True)
        ch = {k: v for part in OpenEXR.File(d + '/a.exr', separate_channels=True).parts for k, v in part.channels.items()}
        def get(n, parts): return np.stack([next(v.pixels for k, v in ch.items() if k.endswith(f'{n}.{p}')) for p in parts], -1).astype(np.float32)
        return dict(rgba=get('Combined', 'RGBA'), n=get('Normal', 'XYZ'), p=get('Position', 'XYZ'), e=get('Emission', 'RGB'))


def flat_world(v):
    import bpy
    w = bpy.data.worlds.new('flat')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (v, v, v, 1)
    bpy.context.scene.world = w


def strap(name, x, objs, mat, r=.026, up=.02):
    """A strap pulled tight round what lies at x: the hull of its cross-section. Its two sides' points."""
    import kit as K
    from scipy.spatial import ConvexHull
    P = np.concatenate([np.array([o.matrix_world @ v.co for v in o.data.vertices]) for o in objs])
    P = P[np.abs(P[:, 0] - x) < .09][:, 1:]
    h = P[ConvexHull(P).vertices]
    c = h.mean(0)
    h = c + (h - c) * (1 + up / np.linalg.norm(h - c, axis=1, keepdims=True))
    h = np.concatenate([h, h[:1]])
    K.tube(name, np.column_stack([np.full(len(h), x), h]), r, mat, 8)
    return h[np.argmin(h[:, 0])], h[np.argmax(h[:, 0])], h[np.argmax(h[:, 1])]


def harness(q, objs, eye, at):
    """Two straps, a bridle to the tow eye ahead, an amber lamp where they meet."""
    import kit as K
    import spacekit as X
    P = np.concatenate([np.array([o.matrix_world @ v.co for v in o.data.vertices]) for o in objs])
    top = P[:, 2].max()
    E = np.array([eye, 0, min(top, .25)])
    lamps = []
    for i, x in enumerate(at):
        lo, hi, up = strap(f'strap{i}', x, objs, q.accent, .032)
        for s, p in ((-1, lo), (1, hi)):
            c = np.array([x, *p])
            K.box(f'buckle{i}{s}', tuple(c), (.11, .09, .12), q.dark)
            if i == 0:
                K.tube(f'br{s}', [E, (E + c) / 2 + [0, .02 * s, .02], c], .021, q.steel, 8)
                lamps.append(c + [0, 0, .09])
            else:
                K.tube(f'bk{s}', [np.array([at[0], *(lo0 if s < 0 else hi0)]), c], .016, q.steel, 8)
        lo0, hi0 = lo, hi
    K.tube('eye', E + np.stack([.07 * np.cos(np.linspace(0, 2 * np.pi, 17)), .07 * np.sin(np.linspace(0, 2 * np.pi, 17)), 0 * np.linspace(0, 1, 17)], -1), .022, q.accent, 8)
    X.balls('hl', [*lamps, E + [.10, 0, .05]], .030, q.lit)


def facts(name, work, quick=False):
    import bpy
    import kit as K
    import space as S
    import spacekit as X
    model, wide, down, out, band, held = F[name]
    over = 1 if quick else 2
    K.clean()
    q = S.Look('b', TEAMC if held else None)
    S.PIECES[model][0](q)
    objs = [o for o in bpy.data.objects if o.type == 'MESH']
    if name.startswith('rock-tow'):
        body = [o for o in objs if o.name.startswith('rock')]
        for o in objs: o.is_holdout = True
        harness(q, body, EYE['rock'], (-.42, .30))
    elif name.endswith('-tow'):
        big = [o for o in objs if o.name.startswith(('blk', 'rb') if '-0' in name else ('ring', 'hs'))]
        harness(q, big, EYE['salvage'], (-.06, .28) if '-0' in name else (-.42, .12))
    for m in bpy.data.materials:                      # (the lamps are only marked: the game lights them)
        for n in m.node_tree.nodes if m.node_tree else ():
            if n.bl_idname == 'ShaderNodeEmission': n.inputs[1].default_value = 0.02
    X.camera(wide, down, (-.12, 0, 0) if model == 'hulk' else (0, 0, 0))    # (its engines reach further left)
    flat_world(1.0)
    cam = np.array(bpy.context.scene.camera.rotation_euler.to_matrix())   # (columns: right, up, toward the eye)
    A = passes(out * over, 12 if quick else 28)
    a = np.clip(A['rgba'][..., 3], 0, 1)
    k = np.maximum(a, 1e-3)[..., None]
    N = A['n'] @ cam
    N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-3)
    E = A['e'] / .02
    team = np.clip(np.minimum(E[..., 1], E[..., 2]) - 2 * E[..., 0], 0, 1) if held else 0 * a
    lamp = np.clip(E.max(-1), 0, 1) * (1 - np.clip(team * 4, 0, 1))
    P = K.eye(np.clip(A['rgba'][..., :3] / k, 0, 1))
    P = np.where(lamp[..., None] > .3, K.eye(np.clip(E, 0, 1)), P)
    # what of the sun reaches each px (for what never turns): lit with shadows over lit without
    sh = 0 * a
    if not down:
        flat_world(0.0)
        w = bpy.data.materials.new('w')
        w.use_nodes = True
        b = w.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value = (.8, .8, .8, 1), 1
        bpy.context.view_layer.material_override = w
        X.lamp(cam @ SUN, 3, (1, 1, 1), 0.03)
        L = bpy.context.scene.collection.objects[-1].data
        two = []
        for on in (True, False):
            L.use_shadow = on
            two.append(passes(out * over, 12)['rgba'][..., 0])
        sh = np.where(two[1] > .03, np.clip(two[0] / np.maximum(two[1], .03), 0, 1), 0)
    z = A['p'][..., 2] / k[..., 0] if down else 0 * a
    np.savez_compressed(f'{work}/{name}.npz', a=a.astype(np.float16), P=P.astype(np.float16), N=N.astype(np.float16), z=z.astype(np.float16), team=team.astype(np.float16), lamp=lamp.astype(np.float16), sh=sh.astype(np.float16))


def roll(v):
    """Camera and light round the piece by v sixteenths, so in the picture the piece turns and the light stays."""
    import bpy
    import kit as K
    import spacekit as X
    from mathutils import Matrix
    for o in [o for o in bpy.data.objects if o.type in ('LIGHT', 'CAMERA')]: bpy.data.objects.remove(o)
    t = v * math.pi / 8
    M = np.array(Matrix.Rotation(t, 3, 'Z'))
    X.camera(2.7, True)
    c = bpy.context.scene.camera
    c.rotation_euler = (0, 0, t)
    X.lamp(M @ np.array([-.62, .58, .72]), 5.4, (1, .955, .88), .03)
    X.lamp(M @ np.array([.7, -.7, .4]), .30, (.55, .70, 1), .6)
    K._world(dict(sun=tuple(M @ np.array([-1.0, .9, 1.2]))), np.array([.9, 1.0, 1.15]) * .42)


def rock(name, work, quick=False):
    import kit as K
    import space as S
    import spacekit as X
    _, kind, v = name.split('-')
    K.clean()
    S.PIECES[kind + v][0](S.Look('b', None))
    n = 176
    sheet = Image.new('RGBA', (4 * n, 4 * n))
    for i in range(16) if not quick else (0, 5):
        roll(i)
        sheet.paste(X.snap(n, 20, 2, bloom=.45), (i % 4 * n, i // 4 * n))
    sheet.save(f'{work}/{name}.png')


def heap(name, work, quick=False):
    import bpy
    import kit as K
    import space as S
    import spacekit as X
    K.clean()
    S.pile(int(name[-1]))(S.Look('b', None))
    bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, 0))
    bpy.context.object.is_shadow_catcher = True
    X.lamp((-.62, .58, .8), 5.6, (1, .97, .92), .04)
    K._world(dict(sun=(-1.0, .9, 1.2)), np.array([1, 1.03, 1.1]) * .8)
    X.camera(1.85, False, (0, .05, .1))
    im = np.asarray(X.snap(240, 24, 2, bloom=.2)).astype(np.float32)
    im[..., 3] = np.clip((im[..., 3] - 26) * 255 / 229, 0, 255)    # (the sky's own faint shade over the whole deck is no part of it)
    Image.fromarray((im + .5).clip(0, 255).astype(np.uint8), 'RGBA').save(f'{work}/{name}.png')


def install(work):
    """The game's files, from the work folder."""
    import space_lit as sl
    import space_hf as hf
    import re
    from scipy import ndimage as ndi
    out, tall, total = f'{ART}/space', {}, 0
    ims = lambda p, a: Image.fromarray((np.dstack([np.clip(sl.fill_out(p, a), 0, 1), a]) * 255 + .5).astype(np.uint8), 'RGBA')
    def put(im, name, q=82):
        nonlocal total
        im.save(f'{out}/{name}.webp', quality=q, alpha_quality=90, method=6)
        total += os.path.getsize(f'{out}/{name}.webp')
    for name, (model, wide, down, W, band, held) in F.items():
        D = {k: v.astype(np.float32) for k, v in np.load(f'{work}/{name}.npz').items()}
        n = D['a'].shape[0]
        s = n // W
        a, on = D['a'], D['a'] > .02
        N = np.dstack([D['N'][..., 0], D['N'][..., 2], -D['N'][..., 1]])
        P = tone(name, D['P'])
        H = np.where(a > .5, D['z'], np.nan)
        lo = np.nanpercentile(H, .5) if down else 0
        H = np.where(np.isnan(H), -64, np.maximum(H, lo)) if down else np.zeros_like(a)
        c = dict(on=on, P=P, N=N, H=H, team=D['team'], lamp=D['lamp'], gloss=np.ones_like(a) * .4, sky=np.ones_like(a), unit=n / wide / 3)
        f = sl.form(c, scale=s)
        f['a'] = sl.half(a, s)
        if not down: f['shade'] = sl.half(D['sh'], s)
        if down: tall[name] = round(f['top'] / wide, 4)
        total += sl.write(f, out, name, q=86, qf=84)
        old = name.replace('-held', '')
        for m in (0, 1) if held else (None,):
            p, al = sl.lit(f, 0.0, m, 'day', unit=W / wide)
            put(ims(p, al).resize((384, 384) if W > 330 else (256, 256), Image.LANCZOS), re.sub(r'^rock-tow-\d$', '', old) + ('' if m is None else f'@{m}')) if not name.startswith('rock-tow') else None
    for kind in ('plain', 'ore', 'crystal'):
        for v in (1, 2, 3):
            im = Image.open(f'{work}/rock-{kind}-{v}.png')
            put(im, f'rock-{kind}-turn' if v == 1 else f'rock-{kind}-{v}-turn', 80)
            if v > 1: continue
            one = im.crop((0, 0, im.width // 4, im.height // 4))
            put(one, f'rock-{kind}')
            if kind != 'plain':                        # (for a page that can't light its own: the rock in its harness, in the harness's wider frame)
                w = one.width * 4 // 3
                t = Image.new('RGBA', (w, w))
                t.paste(one, ((w - one.width) // 2,) * 2)
                b = Image.open(f'{out}/rock-tow-1-paint.webp').convert('RGBA').resize((w, w), Image.LANCZOS)
                t.alpha_composite(b)
                put(t, f'rock-{kind}-tow')
    sheet = Image.new('RGBA', (720, 480))
    for i in range(6): sheet.paste(Image.open(f'{work}/heap-{i}.png'), (i % 3 * 240, i // 3 * 240))
    A = np.asarray(sheet).astype(np.float32) / 255
    A[..., :3] = np.clip(A[..., :3] * 1.28, 0, 1)
    put(Image.fromarray((A * 255 + .5).astype(np.uint8), 'RGBA'), 'grave-heap', 82)
    p = f'{HERE}/../../js/space-lit.js'
    js = open(p).read()
    m = re.search(r"tall: \{(.*?)\}", js)
    had = dict(re.findall(r"'?([\w-]+)'?: ([\d.]+)", m[1]))
    for k in list(had):
        if k.startswith(('mod-', 'grave-arb', 'rock-tow')): had.pop(k)
    had.update(tall)
    open(p, 'w').write(js[:m.start()] + 'tall: { ' + ', '.join(f"'{k}': {v}" if '-' in k else f'{k}: {v}' for k, v in had.items()) + ' }' + js[m.end():])
    print('total', total // 1024, 'KB')


def tone(name, P):
    """The paint a little livelier than its bare self, never so dark that it's lost in the void."""
    y = P.mean(-1, keepdims=True)
    P = y + (P - y) * 1.15
    return np.clip(P * 1.07 + 0.03, 0, 1)


if __name__ == '__main__':
    work = sys.argv[1]
    os.makedirs(work, exist_ok=True)
    names, quick = [a for a in sys.argv[2:] if a != 'quick'], 'quick' in sys.argv
    if names == ['install']: install(work); sys.exit()
    for name in names:
        t = time.time()
        (facts if name in F else heap if name.startswith('heap') else rock)(name, work, quick)
        print(name, round(time.time() - t, 1), 's', flush=True)

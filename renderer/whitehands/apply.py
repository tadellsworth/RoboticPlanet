#!/usr/bin/env python3
# usage: python3 renderer/whitehands/apply.py <a checkout of the game> [--dry]
# The swap: puts the White Hands in the Murmur's places. Copies the staged art (whitehands/art, the same names the game
# already loads, plus the new actions), adds the voices (js/murmur-voices.js, js/murmur-voices-game.js), and makes the edits
# below in the game's code. Every edit names the exact text it replaces and stops with nothing written if one no longer
# matches. The words (LORE.md, How to play and the rest) are not touched: SWAP-MAP.md lists them.
import json, os, re, shutil, sys
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
from suite import SUITE, SIZE, STRIDE, frames
G = os.path.abspath(sys.argv[1]); DRY = '--dry' in sys.argv; T = {}; bad = []
def rd(f): return T.setdefault(f, open(os.path.join(G, f), encoding='utf8').read())
def sub(f, a, b, why):
    s = rd(f)
    if s.count(a) != 1: bad.append(f'{f}: {why}: found {s.count(a)} times: {a[:80]!r}'); return
    T[f] = s.replace(a, b)
def between(f, a, z, b, why):
    s = rd(f); i = s.find(a); j = s.find(z, i + 1)
    if i < 0 or j < 0 or s.count(a) != 1: bad.append(f'{f}: {why}: its text has changed'); return
    T[f] = s[:i] + b + s[j:]
times = lambda d: d['time'] if isinstance(d['time'], list) else [d['time']] * len(d['t'])
R, A = 'js/render.js', 'js/audio.js'

# --- sizes, strides, timings (js/render.js)
SH = {'scuttler': [0.13, 0.06], 'spitter': [0.15, 0.07], 'leech': [0.2, 0.11], 'sapper': [0.19, 0.08], 'brute': [0.26, 0.14], 'harrow': [0.95, 0.48]}
WALK = {'scuttler': 20, 'spitter': 16, 'leech': 16, 'sapper': 14, 'brute': 13, 'harrow': 8}
for c in SUITE:
    n = len(SUITE[c]['walk']['t']); extra = ', blend: 1, light: 7.5, bar: 2' if c == 'harrow' else ''
    s = rd(R); i = s.index('const MURMUR_LOOK = {'); m = re.compile(rf'  {c}: \{{ size: .*').search(s, i)
    sub(R, m.group(0), f"  {c}: {{ size: {SIZE[c]}, sh: {json.dumps(SH[c])}, walk: {WALK[c]}, frames: {n}{extra} }},", c + "'s look")
    s = rd(R); i = s.index('const MURMUR_MOVE = {'); m = re.compile(rf'  {c}: \{{ smooth: .*').search(s, i); L = m.group(0)
    L2 = re.sub(r'stride: [\d.]+', f'stride: {STRIDE[c]}', L)
    for k, q in (('sway', 0.3), ('yaw', 0.3), ('bob', 0)): L2 = re.sub(rf'{k}: ([\d.]+)', lambda v: f'{k}: {round(float(v.group(1)) * q, 4):g}', L2)  # (their frames roll and dip by themselves)
    sub(R, L, L2, c + "'s walk")
def pose(c, a): d = SUITE[c][a]; return f"{{ key: '{a}', n: {len(d['t'])}, times: {json.dumps(times(d))}{', once: true' if d.get('once') else ''} }}"
between(R, 'const HARROW_POSES = {', '/**', f"const HARROW_POSES = {{\n  slam: {pose('harrow', 'slam')},\n  hurt: {pose('harrow', 'hurt')},\n  up: {pose('harrow', 'up')},\n}};\n", 'the Harrow\'s poses')
between(R, 'const MURMUR_POSES = {', '/** Which of its frames', f"const MURMUR_POSES = {{\n  feed: {pose('leech', 'feed')},\n  spit: {pose('spitter', 'spit')},\n  dig: {pose('sapper', 'dig')},\n  under: {pose('sapper', 'under')},\n  up: {pose('sapper', 'up')},\n}};\n" +
    "/** What they do between orders (no pose of the game's): stand and look up, strike, fall over. */\nconst MURMUR_ACTS = {\n" + ''.join(f"  {c}: {{ " + ', '.join(f'{a}: {pose(c, a)}' for a in ('idle', 'hit', 'die') if a in SUITE[c]) + ' },\n' for c in SUITE) + '};\n\n', 'their poses')
between(R, '/** Which of its frames', '/** How full of charge it is', '''/** Frame k of action P at t seconds into it, and how far it is into the next: [k, 0..1]. */
function murmurActFrame(P, t) {
  const all = P.all || (P.all = P.times.reduce((a, b) => a + b, 0));
  if (P.once && t >= all) return [P.n - 1, 0];
  let r = t % all, k = 0;
  while (k < P.n - 1 && r >= P.times[k]) r -= P.times[k++];
  return [k, clamp(r / P.times[k], 0, 1)];
}
/** Which of its frames a creature shows now: { key, k (the frame), pose (its MURMUR_POSES entry, if acting), next, mix (fading into the next) }. */
function murmurFrame(u) {
  const big = u.type === 'harrow', of = (P, t, pose) => {
    const [k, f] = murmurActFrame(P, t), key = `${u.type}-${P.key}-f${k}`, out = { key, k, pose };
    if (!ART[key]) return null;
    if (big && P.times[k] > 0.105 && (k < P.n - 1 || !P.once)) { out.next = `${u.type}-${P.key}-f${(k + 1) % P.n}`; out.mix = clamp((f - 0.35) / 0.65, 0, 1); } // (its slow moves melt from frame to frame; the fast ones stay sharp)
    return out;
  };
  const P = u.pose && ((big && HARROW_POSES[u.pose]) || MURMUR_POSES[u.pose]);
  if (P) { const o = of(P, typeof u.poseT === 'number' ? u.poseT : R.time + (u.id || 0) * 0.37, P); if (o) return o; }
  const L = MURMUR_LOOK[u.type] || MURMUR_LOOK.scuttler, n = L.frames || 4, B = murmurGait(u), A = MURMUR_ACTS[u.type] || {}, now = R.time;
  // Striking (while it fights where it stands), from the start of the swing.
  if (A.hit && u.fought && B.m < 0.3) { if (!(now - B.hit < 0.3)) B.hit0 = now; B.hit = now; }
  if (A.hit && now - B.hit < 0.2) { const o = of(A.hit, now - B.hit0, null); if (o) return o; }
  // Standing: still, and now and then its face comes up, straight at you (the Harrow, always moving a little).
  if (B.m > 0.05 || u.fought) B.still = now;
  else if (A.idle && now - (B.still ?? now - 1) > 0.4) {
    const id = u.id || 0, every = big ? 0 : 7 + 6 * hash2(id, 5, 11), t = big ? now + id * 1.7 : (now + id * 3.7) % every;
    if (!big && t < 0.2 && !(now - B.look < 1)) B.look = now; // (heard: murmurVoices)
    const o = of(A.idle, big || t < (A.idle.all || 1e9) ? t : 0, null); if (o) return o;
  }
  // Walking: the frame its stride has come to (murmurGait: by the distance walked), still or settling its feet when it stops.
  const g = (((B.ph % 1) + 1) % 1) * n, k = Math.floor(g) % n, out = { key: `${u.type}-f${k}`, k, pose: null };
  if (L.blend && g - Math.floor(g) > 0.02) { out.next = `${u.type}-f${(k + 1) % n}`; out.mix = g - Math.floor(g); }
  return out;
}

''', 'murmurFrame')
sub(R, "pulse = [1.25, 1.35, 0.55, 0.8][fr.k] || 1;", "pulse = [1, 1.1, 1.25, 1.35, 1.3, 0.5, 0.7][fr.k] || 1;", "the Spitter's light")
sub(R, "pulse = fr.k ? 1.5 : 1.15;", f"pulse = fr.k >= {next(k for k in range(99) if sum(times(SUITE['harrow']['slam'])[:k]) >= 1.199)} ? 1.5 : 1.15;", "the slam's light")
sub(R, "fr.key = 'harrow-bite-f0'; fr.next = null; }", f"const g = Math.min(0.999, fr.bite) * {len(SUITE['harrow']['bite']['t'])}, k = Math.floor(g); fr.key = `harrow-bite-f${{k}}`; fr.next = k < {len(SUITE['harrow']['bite']['t']) - 1} ? `harrow-bite-f${{k + 1}}` : null; fr.mix = g - k; }}", 'the bite')
sub(R, "if (u.riders > 0 && u.pose !== 'up') drawHarrowRiders(ctx, u, x, y, s * k, f - rot);", "// (those it carries are part of it: they're in its frames)", 'the riders')

# --- dying
sub(R, "drawMurmurBody(ctx, ox + d.x * z, oy + d.y * z, z, d.type, a, hash2(d.id, 3, 7) * Math.PI * 2);", "drawMurmurFallen(ctx, d, age, ox + d.x * z, oy + d.y * z, z, a);", 'the dead')
sub(R, "/**\n * The Harrow's marks on the ground (S.mur.craters", '''/** One of their dead: falling where it stood, the way it faced (MURMUR_ACTS die), then lying there. */
function drawMurmurFallen(ctx, d, age, x, y, z, a) {
  let M = R.mfell;
  if (!M || M.of !== S) M = R.mfell = { of: S, m: new Map() };
  let rot = M.m.get(d.id);
  if (rot === undefined) {
    rot = hash2(d.id, 3, 7) * Math.PI * 2;
    if (age < 1 && R.mbody && R.mbody.of === S) for (const [id, b] of R.mbody.m) { const e = b.type === d.type && getE(id); if (b.type === d.type && (!e || e.dead) && Math.abs(b.ux - d.x) < 0.6 && Math.abs(b.uy - d.y) < 0.6) { rot = b.h; break; } }
    if (M.m.size > 400) M.m.clear();
    M.m.set(d.id, rot);
  }
  const P = (MURMUR_ACTS[d.type] || {}).die, art = P && age < P.times.reduce((q, t) => q + t, 0) && ART[`${d.type}-die-f${murmurActFrame(P, Math.max(0, age))[0]}`];
  if (art) drawArt(ctx, art, x, y, z * MURMUR_LOOK[d.type].size, rot); else drawMurmurBody(ctx, x, y, z, d.type, a, rot);
}

/**
 * The Harrow's marks on the ground (S.mur.craters''', 'the dead falling')
sub(R, "const art = ART[type === 'brute' ? 'murmur-dead-brute' : 'murmur-dead-swarmer'];", "const own = ART[`murmur-dead-${type}`], art = own || ART['murmur-dead-swarmer'];", "each one's own body")
sub(R, "s * (type === 'brute' ? MURMUR_LOOK.brute.size : MURMUR_LOOK.scuttler.size) * 1.2, rot);", "s * (own ? MURMUR_LOOK[type] : MURMUR_LOOK.scuttler).size * 1.2, rot);", "each one's own size")
ND = len(SUITE['harrow']['die']['t'])
sub(R, "const f = clamp((age - D.shatter + 0.08) / 0.2, 0, 1), A = ART['harrow-die-f0'] || ART['harrow-hurt-f0'], B = ART['harrow-die-f1'] || ART['harrow-fall-f0'];", f"const g = clamp(age / D.thud, 0, 1) * {ND}, k0 = Math.min({ND - 1}, Math.floor(g)), f = Math.min(1, g - k0), kA = `harrow-die-f${{k0}}`, kB = k0 < {ND - 1} ? `harrow-die-f${{k0 + 1}}` : 'harrow-fall-f0', A = ART[kA], B = ART[kB];", "the Harrow's fall")
sub(R, "const ga2 = ART['harrow-die-f0-glow'], gb = ART['harrow-die-f1-glow'], n = fxNight();", "const ga2 = ART[kA + '-glow'], gb = ART[kB + '-glow'], n = fxNight();", "the Harrow's fall, its light")
sub(R, "if (ts > 0 && ts < 3.2) {", "if (ts > 0 && ts < 0) { // (it has no spires to shatter: see SWAP-MAP.md)", 'the spires')

# --- the keys (art/art-manifest.js, art/tod/tod-keys.js)
M = 'art/art-manifest.js'; F = lambda c: '{ ' + ', '.join(f"{'' if a != 'walk' else ''}{repr('') if a == 'walk' else a}: {len(d['t'])}" for a, d in SUITE[c].items()) + (', fall: 1' if c == 'harrow' else '') + ' }'
between(M, "const o = {}, F = { scuttler: { '': 4 }", "    for (const c in F) for (const p in F[c])", 'const o = {}, F = { ' + ',\n      '.join(f'{c}: {F(c)}' for c in SUITE) + ' };\n', 'the frames')
sub(M, "['murmur-dead-swarmer', 'murmur-dead-brute']", "['murmur-dead-swarmer', 'murmur-dead-brute', 'murmur-dead-leech', 'murmur-dead-spitter', 'murmur-dead-sapper']", 'the dead')
K = 'art/tod/tod-keys.js'; m = re.search(r'const MURMUR_TOD_KEYS = (\[.*?\]);', rd(K)); keep = [k for k in json.loads(m.group(1)) if not re.match(r'(scuttler|brute|leech|spitter|sapper|harrow|murmur-dead)-', k) or k in ('harrow-crater', 'harrow-cracks')]
sub(K, m.group(0), f'const MURMUR_TOD_KEYS = {json.dumps([f[0] for f in frames()] + keep)};', 'the re-lit keys')

# --- the voices (js/audio.js, index.html)
sub('index.html', '<script src="js/audio.js"></script>', '<script src="js/audio.js"></script>\n<script src="js/murmur-voices.js"></script>\n<script src="js/murmur-voices-game.js"></script>', 'the voices')
sub(A, "scuttler: 0.5, bite: 0.2, brute: 1.25, growl: 1.5, leech: 0.5, leechoff: 0.75, spit: 0.45, splat: 0.8, fizz: 0.7, dig: 1.25, under: 1.05, up: 1, breath: 6, death: 2.7 }", "scuttler: 0.5, bite: 0.4, brute: 1.5, growl: 1.7, leech: 0.9, leechoff: 1, spit: 0.75, splat: 0.95, fizz: 0.7, dig: 1.45, under: 1.3, up: 1.5, breath: 6, death: 2.6, look: 0.6, harrowcry: 1.4 }", 'how long they last')
for c, o, d in (('harrow', '', '0.35, 3.5'), ('harrowslam', '', '0.5, 1.2')): sub(A, f"    case '{c}':\n", f"    case '{c}':\n      if (typeof whSfx === 'function') {{ whSfx('{c}', D); duckMusic({d}); break; }}\n", c)
sub(A, "burst: 2.8 }, k = 1 / (spd || 1);\n", "burst: 2.8 }, k = 1 / (spd || 1);\n      if (typeof whSfx === 'function') { whSfx('harrowdown', D, { T: { shatter: T.shatter * k, thud: T.thud * k, burst: T.burst * k } }); duckMusic(0.4, T.burst * k + 1.5); break; }\n", 'harrowdown')
sub(A, "    if (!on) continue;\n    switch (u.type) {\n", "    if (!on) continue;\n    { const b = typeof R !== 'undefined' && R.mbody && R.mbody.m.get(u.id); if (b && R.time - b.look < 0.15 && gap('look', 5)) mvPlay('look', u.x, u.y, 1); } // (it has looked up at you)\n    switch (u.type) {\n", 'the look')
sub(A, "if (u.type === 'harrow') { if (e <= 0) r.saw = 1;", "if (u.type === 'harrow') { if (on && pose === 'slam' && was !== 'slam') mvPlay('harrowcry', u.x, u.y, 1); if (e <= 0) r.saw = 1;", 'the scream')
sub(R, "const done = () => { _murmurArt.state = 'in'; if (typeof todMurmurIn", "const done = () => { _murmurArt.state = 'in'; if (typeof whWarm === 'function') whWarm(); if (typeof todMurmurIn", 'making them ready')

n = [f for f in frames() for t in ('', 'tod/morning/', 'tod/evening/', 'tod/night/') if not os.path.exists(os.path.join(H, 'art', t, 'bots', f[0] + '.webp'))]
if n: print(f'{len(n)} pictures are not staged yet (whitehands/render.py), first {n[0][0]}')
if bad: sys.exit('Nothing written. These no longer match:\n  ' + '\n  '.join(bad))
print(f'{len(T)} files to edit: ' + ', '.join(T))
if DRY: sys.exit()
for f, s in T.items(): open(os.path.join(G, f), 'w', encoding='utf8').write(s)
for a, b in (('voices.js', 'murmur-voices.js'), ('game.js', 'murmur-voices-game.js')): shutil.copy(os.path.join(H, a), os.path.join(G, 'js', b))
shutil.copytree(os.path.join(H, 'art'), os.path.join(G, 'art'), dirs_exist_ok=True); print('done')

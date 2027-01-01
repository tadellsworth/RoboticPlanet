/*
 * The great cavern far under the caves (UC below; its name is UC.name, nowhere else): the rules, and how its ground is made.
 * What the player sees of it is in js/deep-look.js and js/deep-ui.js, which only read (the functions under "what the screen may ask").
 *
 * One a map with caves. Until a colony breaks through to it there is nothing of it in the grid: its ground is worked out from the
 * map's seed and size alone (ucLayout), so a game where nobody looks for it plays as before. A Tunneler in any cave hears it with a
 * Survey (S.uc is made then), and digs down for UC.digSecs. The first way down adds rows under the caves' own (ucGrow): UC.pad rows of
 * rock, then its ground. From there it is one more cave (S.ug.c, with deep: 1): hidden, warned of, built in and raided as they are.
 * The way down is a natural opening (S.tunnels: nat 1) from cave to cavern, deep: 1, len: UC.len tiles long.
 *
 * S.uc, absent until a Survey hears it:
 *   v         the layout's version (UC.v): a layout, once live, never changes; a new way of making them gets a new number
 *   n         how many colonies it was made for: with two or more, every way in has the same ground (ucLayout)
 *   x0, y0    the grid tile its layout's top left corner lies on
 *   heard     [colony]: 1 once a Survey of its own heard the hollow
 *   digs      { id, o: colony, u: its Tunneler (0 none), f: the cave tile, w: seconds dug, pd: steps of UC.digStep paid,
 *             st: 'dig', 'wait' (short of goods: why) or 'stop' }: one a colony (begun anew, from nothing, in another cave)
 *   open      1 once a dig broke through; cid its id in S.ug.c; nw how many ways down there are; due: a dig whose way opens next step
 *   stir      0 to 100: how far the Murmur down there are roused (with the Murmur off: the strain on the roof)
 *   least     absent, or what stir never sinks below until they have been roused once (a mission's)
 *   by        [colony]: how much its drills have done to rouse them since the last time
 *   ph, phT   'calm', 'loud' (from UC.loud up), 'hush' (they are roused: the hum stops and the ground shakes, then they come), 'wake' (they are up), 'rest'; the
 *             game time it ends (0: when it changes by itself)
 *   root      the vein of the layout they come along, foe the colony they come for, up: how many of each are still to come
 *   wakes     how often they were roused
 *   rocks     with the Murmur off: where rock is about to fall ({ x, y, at })
 *   cores     absent until a Harrow dies down there: its cores ({ id, x, y, u: the truck fetching it, 0 none, on: 1 aboard, o: the colony whose truck was last at it, -1 none }; coreN: how many there have been): the Earthshaker, below
 *   seen      [colony]: what it has seen of the ground, one bit for each block of UC.block by UC.block tiles, row by row, in whole numbers of 32 bits (ucSight).
 *             Only the small map and lists of deposits go by it: no rule does. A save from before there was one has none until its first half second
 */
const UC = {
  name: 'The Underway', // (the owner's name for it, Dec 23 2026: it stands here and nowhere else)
  v: 1,
  // The dig: seconds, and what each step of digStep seconds takes from storage. The way down: as long as a tunnel of len tiles.
  digSecs: 720, digStep: 30, fuel: 2, cement: 1, len: 24, pad: 8,
  hold: { crystal: 240, ore: 240, uranium: 60 }, // (what a tile holds, whatever the game's Resources setting: the owner, Dec 30 2026)
  ore: { most: 8, near: 17, apart: 9 }, oreSmall: { most: 16, near: 17, apart: 5 }, // (fields of twelve tiles, of four in a small cavern: ucOre, placed as the Titanium is)
  titan: { most: 10, amount: 120, near: 17, apart: 11 }, // (with Titanium on: groups of four tiles, this many on a big map (fewer on a small one), one by each way in first: ucTitan)
  // The meter, in points a minute: each drill at work adds `add`, and it falls by `fall` all the time (so `free` drills never rouse them).
  add: 1.5, fall: 3, free: 2, loud: 75, hush: 60, tremor: 10, last: 180, rest: 180, groan: 20,
  // Who comes, by the game's clock: [minute, Scuttlers, Brutes, Spitters], sliding between; on Quiet, `quiet` of that. They come up over `rise` seconds.
  waves: [[30, 20, 4, 0], [60, 36, 8, 3], [90, 55, 14, 6]], quiet: 0.6, rise: 8, mission: 0.7, // (`mission`: of that in a mission, and no Harrow)
  // The Harrow that comes up after them (the owner, Dec 31 2026), too big for any tunnel: its health by the clock as a share of a full-grown one's, [minute, share].
  harrow: [[30, 0.5], [90, 1]],
  mute: 6,     // seconds their charge crawls over a gun battered down to its last armor (it is silent until it is mended: ucMute)
  drills: ['tap', 'mine', 'quarry'],
  // What a colony has seen of it (S.uc.seen): how many tiles a robot, a building or the foot of its way down sees, a good way past its lamps, in blocks of so many tiles a side.
  sight: 9.2, block: 2,
};
/** Its name in the middle of a sentence. */
function ucThe() { return UC.name.replace(/^The /, 'the '); }

/* ------------------------------------------------------------------ its ground */

/** How big its layout is on a map W by H tiles: the widest that fits, 80 by 58 at most. */
function ucSize(W, H) { return { w: Math.min(80, W - 4), h: W < 28 ? 48 : Math.max(36, Math.min(58, W - 2)) }; }

/** A smooth line through the points P (each a list of numbers), n steps from one to the next. */
function ucCurve(P, n, closed) {
  const out = [], m = P.length, at = (k) => (closed ? P[(k + m) % m] : P[Math.max(0, Math.min(m - 1, k))]), r3 = (v) => Math.round(v * 1000) / 1000;
  for (let k = 0; k < (closed ? m : m - 1); k++) for (let q = 0; q < n; q++) {
    const t = q / n, a = at(k - 1), b = at(k), c = at(k + 1), d = at(k + 2);
    out.push(b.map((_, i) => r3(0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t * t * t))));
  }
  if (!closed) out.push(P[m - 1].map(r3));
  return out;
}
/** Is the point (x, y) inside the closed line p? */
function ucInside(p, x, y) {
  let on = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) on = !on;
  return on;
}
/**
 * Smooth noise over a layout w by h tiles, -0.5 to 0.5: nz(x, y, f, k), of grain f, the k-th of its kind. (As fbm of two octaves, but the
 * grid of random numbers under each is made once: with fbm that was most of the work of a layout.)
 */
function ucNoise(w, h, sd) {
  const made = [], oct = (f, k) => { const m = Math.ceil(w * f) + 2, a = new Float64Array(m * (Math.ceil(h * f) + 2)); for (let t = 0; t < a.length; t++) a[t] = hash2(t % m, (t / m) | 0, sd + k * 977); return { f, m, a }; };
  const at = (o, x, y) => { const X = x * o.f, Y = y * o.f, i = Math.floor(X), j = Math.floor(Y), u = smoothstep01(X - i), v = smoothstep01(Y - j), t = j * o.m + i, a = o.a; return (a[t] * (1 - u) + a[t + 1] * u) * (1 - v) + (a[t + o.m] * (1 - u) + a[t + o.m + 1] * u) * v; };
  return (x, y, f, k) => { const o = made[k] || (made[k] = [oct(f, k), oct(f * 2, k + 40)]); return (at(o[0], x, y) * 2 + at(o[1], x, y)) / 3 - 0.5; };
}
/** How far the point (x, y) is from the straight line between (ax, ay) and (bx, by). */
function ucOff(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? clamp(((x - ax) * dx + (y - ay) * dy) / l, 0, 1) : 0;
  return dhypot(x - ax - dx * t, y - ay - dy * t);
}

/**
 * The cavern under map `seed`, W by H tiles, for n colonies: the same for the same four numbers, on every device. In layout tiles, (0, 0)
 * its top left corner:
 *   w, h, rows    strings: '#' rock, '.' floor, '^' floor of the raised middle, '~' lake, 'x' chasm, 'o' pillar, 'M' the mound, 'C' Crystal,
 *                 'U' Uranium, 'p' floor with robot parts
 *   necks         [{ x, y }]: the tile each way down comes out on, one a colony (ucNeck)
 *   mound, rise, pillars, crystals, fields, parts, veins   (what js/deep-look.js draws)
 * All of the floor hangs together on foot, but for the far side of a chasm (and, where there's room, an island in a lake): the big Crystal
 * fields and the Uranium lie there, a short bridge away. With two colonies one half is the other turned round the mound; with three or four each
 * quarter is the same.
 */
function ucLayout(seed, W, H, n) { const run = ucLayoutRun(seed, W, H, n); for (;;) { const r = run.next(); if (r.done) return r.value; } }
/** The same, a little at a time: a step of the game makes one piece of it (ucWarm), so none has to make it all. */
function* ucLayoutRun(seed, W, H, n) {
  let best = null;
  const m = W < 28 ? Math.min(2, Math.max(1, n | 0)) : Math.max(1, Math.min(4, n | 0)); // (no room for four ways in on the narrowest maps: two share)
  for (let k = 0; k < 60; k++) {
    const L = yield* ucLayoutTry(seed, W, H, m, k), ok = !L.bad;
    delete L.bad;
    if (ok) return L;
    if (!best) best = L;
    yield;
  }
  return best;
}
function* ucLayoutTry(seed, W, H, n, go) {
  const { w, h } = ucSize(W, H), mx = w >> 1, my = h >> 1, cx = mx + 0.5, cy = my + 0.5, ax = mx - 3, ay = my - 4;
  const rng = makeRng(((seed ^ 0x3dee9) + go * 104729) >>> 0), sd = Math.floor(rng() * 1e6), sym = n === 1 ? 1 : n === 2 ? 2 : 4;
  const s = Math.sqrt(ax * ay) / 30, big = Math.min(1, (s / 0.83) * (s / 0.83)), tall = ay > ax, flip = rng() < 0.5 ? -1 : 1, up = sym === 1 && rng() < 0.5 ? -1 : 1;
  const G = new Array(w * h).fill('#'), id = (x, y) => y * w + x, on = (x, y) => x >= 0 && y >= 0 && x < w && y < h, get = (x, y) => (on(x, y) ? G[id(x, y)] : '#');
  const flr = (c) => c === '.' || c === '^' || c === 'C' || c === 'U' || c === 'p';
  // Where a tile's twins are (itself first), and the one of them its ground is worked out for.
  const twins = (x, y) => { const l = [[x, y]], add = (a, b) => { if (!l.some((q) => q[0] === a && q[1] === b)) l.push([a, b]); }; if (sym > 1) add(2 * mx - x, 2 * my - y); if (sym === 4) { add(2 * mx - x, y); add(x, 2 * my - y); } return l; };
  const first = (x, y) => (sym === 1 ? true : sym === 2 ? y > my || (y === my && x >= mx) : x >= mx && y >= my);
  const set = (x, y, c) => { for (const [a, b] of twins(x, y)) if (on(a, b)) G[id(a, b)] = c; };
  const each = (f) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (first(x, y)) f(x, y); };
  const nz = ucNoise(w, h, sd);
  const jit = (a) => (sym === 1 ? 1 + (rng() - 0.5) * 2 * a : 1);
  // --- What goes where, measured from the middle.
  const pt = (u, v) => ({ x: cx + u * ax, y: cy + v * ay });
  const base = (1 + 8 * s) * (sym === 4 ? 0.7 : 1), gap = 1.2 + 2.6 * s, necks = [], bases = [], pits = [], isles = [], ponds = [];
  const corner = (u, v) => { necks.push({ x: mx + u * (ax - 1), y: my + v * (ay - 1) }); bases.push(pt(u * 0.62, v * 0.6)); };
  const ends = sym === 4 ? [[-flip, 1], [flip, -1], [flip, 1], [-flip, -1]] : [[-flip, up], [flip, -up]];
  for (const [u, v] of ends) corner(u, v);
  if (sym === 4) {
    // Chasms across the middle of two walls, islands by the middle of the other two.
    const lo = tall ? ay : ax, r = Math.min(9 * s, lo * 0.61 - base - gap);
    for (const v of [1, -1]) pits.push({ ...(tall ? pt(v * 0.98, 0) : pt(0, v * 0.98)), r });
    if (s >= 0.6) for (const u of [1, -1]) isles.push({ ...(tall ? pt(0, u * 0.98) : pt(u * 0.98, 0)), r: 1.2 + 2.5 * s, g: 1 + 3.4 * s });
  } else {
    for (const v of [1, -1]) {
      const d = 0.74 * jit(0.05);
      pits.push({ ...pt(flip * v * d, up * v * d), r: (1 + 8.2 * s) * jit(0.1) });
      if (s >= 0.6) isles.push({ ...pt(flip * v * 0.05 * jit(1), up * v), r: (1.2 + 2.5 * s) * jit(0.12), g: 1 + 3.4 * s });
      if (sym === 2 || v === 1) ponds.push({ ...pt(-flip * v * 0.74 * jit(0.06), up * v * -0.04), rx: (1 + 6 * s) * jit(0.2), ry: (1 + 4 * s) * jit(0.2) });
    }
  }
  const md = s >= 0.6 ? [9, 7] : [7, 5], ring = s >= 0.6 ? 3 : 2, M = { x: mx - (md[0] >> 1), y: my - (md[1] >> 1), w: md[0], h: md[1], cx, cy };
  const inM = (x, y, e) => { const a = (x - cx) / (md[0] / 2 + 0.25 + e), b = (y - cy) / (md[1] / 2 + 0.25 + e); return a * a + b * b < 1; };
  // (how far each tile's middle is from the straight ways between the open ground by a way in and the middle (LN), from the way in to that ground
  // (NK) and from that ground (HM): asked over and over, so worked out once)
  const LN = new Float64Array(w * h), NK = new Float64Array(w * h), HM = new Float64Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 1e9, b = 1e9, c = 1e9;
    for (let k = 0; k < bases.length; k++) { const B = bases[k]; a = Math.min(a, ucOff(x + 0.5, y + 0.5, B.x, B.y, cx, cy)); b = Math.min(b, ucOff(x + 0.5, y + 0.5, necks[k].x + 0.5, necks[k].y + 0.5, B.x, B.y)); c = Math.min(c, dhypot(x + 0.5 - B.x, y + 0.5 - B.y)); }
    LN[y * w + x] = a; NK[y * w + x] = b; HM[y * w + x] = c;
  }
  const lane = (x, y) => LN[id(x, y)], neck = (x, y) => NK[id(x, y)], home = (x, y) => HM[id(x, y)];
  yield;
  // --- The floor: a wide boxy hollow with a ragged edge, and what must be open whatever the edge does.
  const inBox = (x, y) => x >= 3 && y >= 3 && x <= w - 4 && y <= h - 4 && 2 * mx - x >= 3 && 2 * my - y >= 3 && 2 * mx - x <= w - 4 && 2 * my - y <= h - 4;
  each((x, y) => {
    const X = x + 0.5, Y = y + 0.5, u = (X - cx) / ax, v = (Y - cy) / ay, q = Math.sqrt(Math.sqrt(u * u * u * u + v * v * v * v));
    if (!inBox(x, y)) return;
    // (where the map is small the hollow fills its box: the walls come in here and there all the same, but by a way in)
    if (big < 1 && Math.min(x - 3, y - 3, w - 4 - x, h - 4 - y, 2 * mx - x - 3, 2 * my - y - 3, w - 4 - 2 * mx + x, h - 4 - 2 * my + y) < nz(x, y, 0.21, 10) * 7 + 0.8 && !necks.some((o) => dhypot(x - o.x, y - o.y) < 2.9)) return;
    // (the noise is asked only where it can tell: it is most of the work)
    if (q < 0.66 || (q < 1.22 && q < 0.94 + nz(x, y, 0.09, 1) * 0.34 + nz(x, y, 0.3, 2) * 0.22)) { set(x, y, '.'); return; }
    const b = home(x, y), k = neck(x, y);
    if (inM(X, Y, ring) || lane(x, y) < 1.6 || (b < base * 0.92 + 1 && b < base * 0.92 + nz(x, y, 0.3, 3) * 2) || (k < 2.3 && k < 1.5 + nz(x, y, 0.35, 4) * 1.6) ||
      necks.some((o) => dhypot(x - o.x, y - o.y) < 2.3) || (q < 0.93 && pits.some((p) => dhypot(X - p.x, Y - p.y) < p.r * 0.8)) || isles.some((p) => dhypot(X - p.x, Y - p.y) < p.r + p.g * 0.5)) set(x, y, '.');
  });
  yield;
  for (let k = 0; k < 2; k++) {
    const ch = [];
    each((x, y) => {
      const c = (get(x - 1, y) !== '#') + (get(x + 1, y) !== '#') + (get(x, y - 1) !== '#') + (get(x, y + 1) !== '#');
      if (get(x, y) !== '#' && c < 2) ch.push([x, y, '#']); else if (get(x, y) === '#' && c > 2 && inBox(x, y)) ch.push([x, y, '.']);
    });
    for (const [x, y, c] of ch) set(x, y, c);
  }
  yield;
  // --- Lakes and chasms. (None on the way from a way in to the middle, nor on the open ground by it.)
  each((x, y) => {
    if (get(x, y) !== '.') return;
    const X = x + 0.5, Y = y + 0.5;
    if (inM(X, Y, ring - 0.4) || lane(x, y) < 1.7 || neck(x, y) < 2.2 || home(x, y) < base * 0.8) return;
    let shore = false;
    for (const p of pits) {
      let d = dhypot(X - p.x, Y - p.y);
      if (d < p.r - 2 || d > p.r + gap + 4.5) continue;
      d += nz(x, y, 0.16, 5) * 3 * Math.min(1, s);
      if (d > p.r && d < p.r + gap + nz(x, y, 0.2, 6) * 1.4) { set(x, y, 'x'); return; }
      shore = true;
    }
    for (const p of isles) { let d = dhypot(X - p.x, Y - p.y); if (d < p.r - 1 || d > p.r + p.g + 2) continue; d += nz(x, y, 0.2, 7) * 1.2; if (d > p.r && d < p.r + p.g + nz(x, y, 0.2, 8) * 2) { set(x, y, '~'); return; } }
    if (!shore) for (const p of ponds) { const a = (X - p.x) / p.rx, b = (Y - p.y) / p.ry, d = Math.sqrt(a * a + b * b); if (d < 1.45 && d < 1 + nz(x, y, 0.22, 9) * 0.9) { set(x, y, '~'); return; } } // (a strip of floor stays between a lake and a chasm)
  });
  each((x, y) => { if (inM(x + 0.5, y + 0.5, 0)) set(x, y, 'M'); });
  yield;
  // --- What hangs together: the main floor, the far sides. Crumbs of floor go; so do puddles.
  const parts4 = (is) => {
    const lab = new Int16Array(w * h).fill(-1), l = [];
    for (let t = 0; t < w * h; t++) if (is(G[t]) && lab[t] < 0) {
      const q = [t]; lab[t] = l.length;
      for (let a = 0; a < q.length; a++) { const x = q[a] % w, y = (q[a] / w) | 0; for (const [i, j] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (on(i, j) && lab[id(i, j)] < 0 && is(G[id(i, j)])) { lab[id(i, j)] = l.length; q.push(id(i, j)); } }
      l.push(q);
    }
    return { lab, l };
  };
  for (const [c, least] of [['~', 6], ['x', 5]]) for (const q of parts4((v) => v === c).l) if (q.length < least) for (const t of q) G[t] = '.';
  let F = parts4(flr), main = F.lab[id(necks[0].x, necks[0].y)], bad = 0;
  const spotOf = (p) => { let b = -1, bd = 1e9; for (let t = 0; t < w * h; t++) if (G[t] === '.' && F.lab[t] !== main && F.l[F.lab[t]].length >= 8) { const d = dhypot(t % w + 0.5 - p.x, ((t / w) | 0) + 0.5 - p.y); if (d < bd) { bd = d; b = t; } } return bd <= p.r ? F.lab[b] : -1; };
  const far = [...pits, ...isles].map(spotOf);
  if (far.some((c) => c < 0)) bad += 10;
  for (const q of necks) if (F.lab[id(q.x, q.y)] !== main) bad += 20;
  F.l.forEach((q, k) => {
    if (k === main || far.includes(k)) return;
    let wet = 0, dark = 0;
    for (const t of q) for (const v of [t - 1, t + 1, t - w, t + w]) { if (G[v] === '~') wet++; else if (G[v] === 'x') dark++; }
    for (const t of q) G[t] = wet + dark === 0 ? '#' : wet >= dark ? '~' : 'x';
  });
  F = parts4(flr); main = F.lab[id(necks[0].x, necks[0].y)];
  const farPit = pits.map(spotOf), farIsle = isles.map(spotOf);
  // (every far side a bridge away: open water or a chasm between, not rock)
  const wet = parts4((c) => c !== '#' && c !== 'M'); for (const c of [...farPit, ...farIsle]) if (c >= 0 && wet.lab[F.l[c][0]] !== wet.lab[id(necks[0].x, necks[0].y)]) bad += 5;
  yield;
  // --- The deposits.
  const fields = [], T = Math.round(82 * big), ur = 2 * Math.max(1, Math.round(8 * big));
  const near = Math.round((T * (sym === 4 ? 0.58 : 0.5)) / (sym === 4 ? 4 : 2)), rest = Math.round((T - near * (sym === 4 ? 4 : 2)) / 2);
  const field = (kind, x0, y0, c, m, sx, sy) => {
    const l = [];
    for (let t = 0; t < w * h; t++) if (G[t] === '.' && F.lab[t] === c) {
      const x = t % w, y = (t / w) | 0, X = x + 0.5, Y = y + 0.5;
      if (dhypot(X - x0, Y - y0) > 14 || neck(x, y) < 1.8 || lane(x, y) < 1.6 || necks.some((q) => dhypot(x - q.x, y - q.y) < 3.2)) continue;
      const [a, b] = twins(x, y).find((q) => first(q[0], q[1])) || [x, y];
      l.push([dhypot((X - x0) / sx, (Y - y0) / sy) + hash2(a, b, sd + 71) * 0.9, t]);
    }
    const q = l.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, m).map((v) => v[1]);
    if (q.length < m) bad += 5;
    for (const t of q) G[t] = kind === 'crystal' ? 'C' : 'U';
    const f = { kind, x: x0, y: y0, tiles: q.map((t) => [t % w, (t / w) | 0]) };
    fields.push(f);
    return f;
  };
  const twinField = (f, turn) => { const g = { kind: f.kind, x: turn(f.x - 0.5, f.y - 0.5)[0] + 0.5, y: turn(f.x - 0.5, f.y - 0.5)[1] + 0.5, tiles: f.tiles.map(([x, y]) => turn(x, y)) }; for (const [x, y] of g.tiles) { if (get(x, y) !== '.') bad += 5; if (on(x, y)) G[id(x, y)] = f.kind === 'crystal' ? 'C' : 'U'; } fields.push(g); return g; };
  const half = (x, y) => [2 * mx - x, 2 * my - y], acr = (x, y) => [2 * mx - x, y], dwn = (x, y) => [x, 2 * my - y];
  const nearAt = (k) => { // (beside the open ground of way in k, along one of its walls)
    const q = necks[k], u = Math.sign(q.x - mx), v = Math.sign(q.y - my), d = 5.5 + 6.5 * s, side = rng() < 0.5 ? 1 : 0;
    const a = side ? [q.x + 0.5 - u * d, q.y + 0.5 - v * (1 + 2 * s)] : [q.x + 0.5 - u * (1 + 2.5 * s), q.y + 0.5 - v * d];
    return field('crystal', a[0], a[1], main, near, side ? 1.5 : 1, side ? 1 : 1.5);
  };
  const f0 = nearAt(0);
  if (sym === 1) nearAt(1); else if (sym === 2) twinField(f0, half); else { twinField(f0, half); twinField(f0, acr); twinField(f0, dwn); }
  yield;
  const wall = (p, m) => { const dx = p.x - cx, dy = p.y - cy, l = dhypot(dx, dy) || 1; return [p.x + (dx / l) * m, p.y + (dy / l) * m]; };
  pits.forEach((p, k) => {
    if (sym !== 1 && k) return;
    const a = wall(p, 0.5), g = field('crystal', a[0], a[1], farPit[k], rest, 1.2, 1);
    let e = null;
    if (!isles.length) { const b = wall(p, -p.r * 0.5); e = field('uranium', b[0], b[1], farPit[k], ur / 2, 1.2, 1); }
    if (sym !== 1) { twinField(g, half); if (e) twinField(e, half); }
  });
  isles.forEach((p, k) => { if (sym !== 1 && k) return; const a = wall(p, -0.6), g = field('uranium', a[0], a[1], farIsle[k], ur / 2, 1.2, 1); if (sym !== 1) twinField(g, half); });
  // (a building and its road have room beside each field on a far side)
  for (const c of [...farPit, ...farIsle]) if (c < 0 || F.l[c].filter((t) => G[t] === '.').length < 5) bad += 3;
  yield;
  // --- The raised middle.
  const lift = s >= 0.8 ? 4.5 : s >= 0.6 ? 3.6 : 2.4, rp = [];
  for (let k = 0; k < 10; k++) { const a = (k / 10) * 2 * Math.PI, e = 1 + (rng() - 0.5) * 0.14; rp.push([cx + dcos(a) * (md[0] / 2 + lift) * e, cy + dsin(a) * (md[1] / 2 + lift) * e]); }
  const rise = ucCurve(rp, 8, true);
  for (let t = 0; t < w * h; t++) if (G[t] === '.' && F.lab[t] === main && ucInside(rise, t % w + 0.5, ((t / w) | 0) + 0.5)) G[t] = '^';
  // --- Robot parts in ruled rows, on open floor off to one side.
  const kinds = ['battery', 'wheel', 'plate', 'arm', 'chip', 'foot', 'cable'], D = { x0: 0, y0: 0, x1: 0, y1: 0, step: 0.8, rows: [], items: [] };
  for (let cut = 0; cut < 5 && !D.items.length; cut++) {
    const cols = Math.max(4, Math.round(Math.min(13, 5 + 9 * s)) - cut * 2), rows = Math.max(3, Math.round(Math.min(7, 2 + 6 * s)) - cut), tw = Math.ceil(cols * 0.8 + 0.2), th = Math.ceil(rows * 0.8 + 0.2), hx = cx + flip * ax * 0.52, hy = cy + up * ay * 0.22;
    let bx = -1, by = -1, bd = 1e9;
    for (let y = 3; y + th < h - 3; y++) for (let x = 3; x + tw < w - 3; x++) {
      const X = x + tw / 2, Y = y + th / 2, d = dhypot(X - hx, Y - hy);
      if (d >= bd || home(Math.floor(X), Math.floor(Y)) < base + 2) continue;
      let ok = true;
      for (let j = y; j < y + th && ok; j++) for (let i = x; i < x + tw && ok; i++) if (get(i, j) !== '.' || F.lab[id(i, j)] !== main || lane(i, j) < 1.6 || neck(i, j) < 2) ok = false;
      if (ok) { bd = d; bx = x; by = y; }
    }
    if (bx < 0) continue;
    D.x0 = bx; D.y0 = by + 0.1; D.x1 = bx + tw; D.y1 = Math.round((by + 0.1 + rows * 0.8 + 0.1) * 1000) / 1000;
    const gone = [[Math.floor(rng() * rows), Math.floor(rng() * cols)], [Math.floor(rng() * rows), Math.floor(rng() * cols)]];
    for (let r = 0; r < rows; r++) {
      const y = Math.round((by + 0.5 + r * 0.8) * 1000) / 1000;
      D.rows.push({ y, kind: kinds[r] });
      for (let c = 0; c < cols; c++) if (!gone.some((q) => q[0] === r && q[1] === c)) D.items.push({ x: Math.round((bx + 0.5 + c * 0.8) * 1000) / 1000, y, kind: kinds[r], a: kinds[r] === 'arm' ? -0.5 : 0 });
    }
    for (let j = by; j < by + th; j++) for (let i = bx; i < bx + tw; i++) G[id(i, j)] = 'p';
  }
  yield;
  // --- Pillars: on an exact lattice, 6 tiles apart both ways, centred on the mound's middle; a few that are not on it. Each stands clear on its own.
  const pillars = [], clear = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = get(x + i, y + j); if (c !== '.' && c !== '^') return false; } return F.lab[id(x, y)] === main && lane(x, y) > 1.6 && neck(x, y) > 2 && home(x, y) > base * 0.7 && !necks.some((q) => dhypot(x - q.x, y - q.y) < 4); };
  const put = (x, y, r, H2, lat) => { const l = twins(x, y).filter(([a, b]) => clear(a, b)); if (l.length < twins(x, y).length) return false; for (const [a, b] of l) { G[id(a, b)] = 'o'; pillars.push({ x: a + 0.5, y: b + 0.5, r, h: H2, lattice: lat }); } return true; };
  for (let j = -Math.ceil(ay / 6); j <= ay / 6; j++) for (let i = -Math.ceil(ax / 6); i <= ax / 6; i++) {
    const x = mx + 6 * i, y = my + 6 * j;
    if (on(x, y) && first(x, y) && hash2(i, j, sd + 5) < 0.78) put(x, y, 0.62, 4.2, 1);
  }
  for (let k = 0, m = 0; k < 80 && m < Math.max(1, Math.round((5 * s) / sym)); k++) {
    const x = 3 + Math.floor(rng() * (w - 6)), y = 3 + Math.floor(rng() * (h - 6));
    if ((x - mx) % 6 === 0 && (y - my) % 6 === 0) continue;
    if (put(x, y, 0.5 + Math.round(rng() * 20) / 100, 2.6 + Math.round(rng() * 8) / 10, 0)) m++;
  }
  yield;
  // --- The Bloom's roots, from the walls and the water to the mound: eight, and their branches.
  const mains = [], legs = [];
  const ray = (a) => { // (outward from the mound: where the floor ends)
    const c = dcos(a), q = dsin(a), e = 1 / Math.sqrt((c * c) / sq(ax) + (q * q) / sq(ay)), l0 = 1 / Math.sqrt(sq(c / (md[0] / 2 + 0.25)) + sq(q / (md[1] / 2 + 0.25)));
    let l = l0 + 1;
    for (; l < e * 1.5; l += 0.25) { const v = get(Math.floor(cx + c * l), Math.floor(cy + q * l)); if (v === '#' || v === '~' || v === 'x') return { l, v, c, q, l0 }; }
    return { l, v: '#', c, q, l0 };
  };
  const root = (a0) => {
    let a = a0, R = ray(a);
    for (const d of [0.12, -0.12, 0.24, -0.24, 0.34, -0.34]) { const q = ray(a0 + d); if (q.l > R.l + 2) { R = q; a = a0 + d; } }
    const L = R.l + (R.v === '#' ? 0.7 : R.v === '~' ? 1.4 : -0.3), m = L > 18 ? 5 : L > 10 ? 4 : 3, p = [];
    let wob = rng() < 0.5 ? 1 : -1;
    for (let k = 0; k <= m; k++) {
      const f = k / m, l = L + (R.l0 * 0.82 - L) * f, off = k === 0 || k === m ? 0 : wob * (0.6 + rng() * 1.5) * Math.min(1, L / 14); wob = -wob;
      p.push([cx + R.c * l - R.q * off, cy + R.q * l + R.c * off, Math.round((0.18 + f * f * 0.28 + 0.04 * rng()) * 100) / 100]);
    }
    return { from: R.v === '#' ? 'wall' : R.v === '~' ? 'lake' : 'chasm', p };
  };
  const twist = rng() * 0.3 - 0.15;
  for (let k = 0; k < 8; k++) {
    if (sym > 1 && k >= 4) { const o = mains[k - 4]; mains.push({ from: o.from, p: o.p.map(([x, y, q]) => [2 * cx - x, 2 * cy - y, q]) }); continue; }
    const a = (k * Math.PI) / 4 + twist + (rng() - 0.5) * 0.2, c = dcos(a) * ax, q = dsin(a) * ay;
    mains.push(root(datan2(q, c)));
  }
  mains.forEach((v, of) => {
    const N = v.p.length;
    for (let k = 1; k < N - 1; k++) {
      if (legs.length >= 13 || rng() < 0.3) continue;
      const [x, y] = v.p[k], dx = v.p[k][0] - v.p[k + 1][0], dy = v.p[k][1] - v.p[k + 1][1], l = dhypot(dx, dy) || 1, t = (rng() < 0.5 ? 1 : -1) * (0.7 + rng() * 0.5), c = dcos(t), q = dsin(t), ux = (dx * c - dy * q) / l, uy = (dy * c + dx * q) / l, e = (3 + rng() * 3) * Math.min(1, 0.5 + s / 2);
      const z = [[x, y, 0.18], [x + ux * e, y + uy * e, 0.13], [x + ux * e * 2 + uy * (rng() - 0.5) * 2, y + uy * e * 2 - ux * (rng() - 0.5) * 2, 0.06]];
      if (z.slice(1).every((o) => { const g = get(Math.floor(o[0]), Math.floor(o[1])); return g !== '#' && g !== 'M' && g !== 'o'; })) legs.push({ of, p: z });
    }
  });
  const veins = [...mains, ...legs].map((v) => ({ ...v, p: ucCurve(v.p, 10) }));
  yield;
  // --- Masses of Crystal hanging in the dark: over the chasms and the water, and one or two over open floor.
  const crystals = [], hang = (x, y, r) => { if (dhypot(x - cx, y - cy) < md[0] / 2 + r + 1.5 || necks.some((q) => dhypot(q.x - x, q.y - y) < r + 3) || crystals.some((c) => dhypot(c.x - x, c.y - y) < c.r + r + 2) || get(Math.floor(x), Math.floor(y)) === '#') return; const r2 = (v) => Math.round(v * 100) / 100; crystals.push({ x: r2(x), y: r2(y), r: r2(r), h: r2(1.1 + r * 0.5) }); };
  const z = Math.min(1, 0.3 + s * 0.7); // (fewer and smaller in a small one: they hide the floor under them)
  pits.forEach((p, k) => { const a = wall(p, -(p.r + gap / 2)); hang(a[0], a[1], (k ? 2.6 : 3.1) * z); });
  isles.forEach((p, k) => { const a = wall(p, -(p.r + p.g / 2)); hang(a[0], a[1], (k ? 2.3 : 2.7) * z); });
  ponds.forEach((p) => hang(p.x, p.y, 2.4 * z));
  for (let k = 0; k < 40 && crystals.length < Math.round(6 * s); k++) hang(3 + rng() * (w - 6), 3 + rng() * (h - 6), (1.6 + rng() * 0.8) * z);
  const rows = []; for (let y = 0; y < h; y++) rows.push(G.slice(y * w, y * w + w).join(''));
  return { v: UC.v, w, h, rows, sym, necks: necks.slice(0, n === 1 ? 1 : n === 2 ? 2 : 4), rise, mound: M, pillars, crystals, fields, parts: D, veins, bad: bad + (D.items.length ? 0 : 1) };
}

/** This game's layout (worked out once, from the map's seed), or null before anyone has heard the hollow. */
const _ucLay = { key: '', L: null, run: null, road: null };
function ucLayFor() { const q = S.uc, key = `${S.seed}:${S.W}:${ugTop()}:${q.n}:${q.v}`; if (_ucLay.key !== key) { _ucLay.key = key; _ucLay.L = null; _ucLay.road = null; _ucLay.run = ucLayoutRun(S.seed, S.W, ugTop(), q.n); } return _ucLay; }
function ucLay() { if (!S || !S.uc) return null; const C = ucLayFor(); while (!C.L) { const r = C.run.next(); if (r.done) { C.L = r.value; C.run = null; } } return C.L; }
/** One more piece of the layout, ahead of time (while a dig is under way). */
function ucWarm() { const C = ucLayFor(); if (C.L) return; const r = C.run.next(); if (r.done) { C.L = r.value; C.run = null; } }

/* ------------------------------------------------------------------ where things are */

/** The first of its rows in the grid (rock), once it is open; Infinity before. */
function ucTop() { return S.uc && S.uc.open ? S.uc.y0 - UC.pad : Infinity; }
/** Is row (or height) y down in its rows? */
function ucRow(y) { return !!S.uc && !!S.uc.open && y >= S.uc.y0 - UC.pad; }
/** Its entry in S.ug.c, or null. */
function ucCave() { return S && S.uc && S.uc.open ? S.ug.c[S.uc.cid - 1] || null : null; }
/** Is tile t in it (its pillars and the mound too)? */
function ucAt(t) { return !!S.uc && !!S.uc.open && t >= S.uc.y0 * S.W && S.cave[t] === 1; }
/** Is tile t rock nothing goes through: its walls, its pillars, the mound? */
function ucHard(t) { return !!S.uc && !!S.uc.open && t >= (S.uc.y0 - UC.pad) * S.W && S.terrain[t] === T_ROCK; }
/** Is tile t one of its pillars, or the mound? Nobody digs there. */
function ucKeep(t) { return !!S.uc && !!S.uc.open && t >= S.uc.y0 * S.W && S.terrain[t] === T_ROCK && S.cave[t] === 1; }
/** The ways down to it: natural openings from a cave ({ nat: 1, deep: 1, len, p: [cave tile, its own tile] }). */
function ucWays() { return S.tunnels ? S.tunnels.filter((T) => T.deep) : []; }
/** The colonies the ground is shared out between: all that play. */
function ucColonies() { return S.players.filter((P) => !P.absent); }
/** Everything a colony has standing in it. */
function ucHeld(p) { const y = ucTop(); return S.buildings.filter((b) => b.y >= y && !b.dead && b.owner >= 0 && !isWild(b.owner) && (p === undefined || b.owner === p)); }
/** Its drills: what the Murmur hear. (Of colony p, or everyone's.) */
function ucDrills(p) { return ucHeld(p).filter((b) => b.built && UC.drills.includes(b.type)); }
/** Is b a drill down there beaten to its last armor? It stands still, whatever its colony wants, until it is mended (then it goes on by itself). */
function ucBroken(b) { return b.armor <= 1 && b.built && !b.dead && UC.drills.includes(b.type) && ucRow(b.y); }
/** Is b a gun down there beaten to its last armor? It is silent until it is mended. */
function ucMute(b) { return b.armor <= 1 && !!b.built && !b.dead && ucRow(b.y) && ucGun(b); }
/** Is drill b at work: a Worker at it, or Machine Parts in his place (js/parts.js), not broken, and somewhere to put what it brings? */
function ucWorks(b) { return (!!b.staff || (b.mpT > 0 && typeof selfRun === 'function' && selfRun(b))) && !b.paused && !b.cut && !b.depleted && !b.gFull && !b.rest && b.armor > 1; }
/** What colony p has down there that wants mending: { l: its buildings, those that matter most first, cost: Cement for all of it, broken: how many are down to their last armor, still: its drills among those }. */
function ucHurt(p) {
  const R = { l: [], cost: 0, broken: 0, still: 0 }, rank = (b) => (UC.drills.includes(b.type) ? 0 : ucGun(b) ? 1 : 2);
  for (const b of ucHeld(p)) { if (!b.built) continue; if (b.armor <= 1) { R.broken++; if (ucBroken(b)) R.still++; } const c = repairCost(b); if (c > 0) { R.l.push(b); R.cost += c; } }
  R.l.sort((a, b) => rank(a) - rank(b) || a.id - b.id);
  return R;
}
/**
 * Is every Hauler colony p has down below (in the cavern or a cave), with no way from there to its Command Base? Its Workers carry goods by hand up there
 * then, as with no Hauler at all (dispatch, haulWhy): else the portal it lost would wait for good for materials nobody up there may carry. Only with the
 * cavern open: other games run as ever.
 */
function ucHaulersCut(p) {
  if (!S.uc || !S.uc.open) return false;
  const l = S.bots.filter((u) => !u.dead && u.owner === p && u.type === 'hauler' && !recycling(u)); if (!l.length || !l.every((u) => ugRow(u.y))) return false;
  const L = S.buildings.filter((b) => !b.dead && b.owner === p && b.type === 'lander'), home = L.flatMap((b) => buildingGroups(b)), z = (o) => S.zone[tIdx(Math.floor(o.x), Math.floor(o.y))];
  return !l.some((u) => (haulerStranded(u) ? L.some((b) => z(b) === z(u)) : botGroups(u).some((c) => home.includes(c)))); // (one off the road walks to it)
}
/** Has colony p anything down there, a building or a robot? */
function ucThere(p) { return ucHeld(p).length > 0 || S.bots.some((u) => u.owner === p && !u.dead && !u.deep && ucRow(u.y)); }

/** Has colony p been in: is anything of its down there, or has it seen more than the foot of its own way shows? (The screen's: a game loaded right after the break-through.) */
function ucBeenIn(p) {
  if (ucThere(p)) return true;
  const l = S.uc.seen && S.uc.seen[p]; if (!l) return false;
  const K = ucBlocks(S.W, ugTop()), at = (v, o) => Math.floor((v - o) / UC.block), feet = ucWays().filter((T) => T.by === p).map((T) => [at(T.p[1] % S.W, S.uc.x0), at((T.p[1] / S.W) | 0, S.uc.y0)]), r = sq(UC.sight / UC.block);
  for (let n = 0; n < K.w * K.h; n++) if ((l[n >> 5] >> (n & 31)) & 1 && feet.every(([a, b]) => dist2(n % K.w, (n / K.w) | 0, a, b) > r)) return true;
  return false;
}

/* ------------------------------------------------------------------ hearing it, and the dig */

/** What a colony's first robot in its first cave notices: the end of that message (ugBrokeIn, ugTick), '' if it isn't the first. Call it before the colony learns of cave c. */
function ucHumLine(p, c) {
  if (c.deep || (S.uc && S.uc.heard[p]) || S.ug.c.some((q) => q !== c && !q.deep && ugKnows(p, q) >= 3)) return '';
  return wildOn() ? ' There is a hum from below. Survey here with a Tunneler to find the source.' : ' There is a hollow space below. Survey here with a Tunneler to find it.';
}
/** S.uc, made with the first Survey that hears it (or by a mission's setup). */
function ucMake() {
  if (!S.uc) {
    const n = Math.max(1, Math.min(4, ucColonies().length)), z = ucSize(S.W, ugTop());
    S.uc = { v: UC.v, n, x0: (S.W - z.w) >> 1, y0: S.ug.rows + UC.pad, heard: S.players.map(() => 0), digs: [], open: 0, cid: 0, nw: 0, due: 0, stir: 0, by: S.players.map(() => 0), ph: 'calm', phT: 0, root: -1, foe: -1, up: null, wakes: 0, rocks: [] };
  }
  return S.uc;
}
/** A Survey in a cave is over: colony p has heard the hollow far below. */
function ucHeard(u) {
  const p = u.owner, x = Math.floor(u.x), y = Math.floor(u.y);
  ucMake();
  const again = S.uc.heard[p], c = ucCave(), d = ucDigBy(p), secs = ucDigSecs() - (d ? d.w : 0); // (d: a mission's, begun before)
  S.uc.heard[p] = 1;
  if (ucWays().some((T) => T.by === p)) postMsg(p, `Survey: only ${ucThe()} is under this cave. You have a way down already.`, x, y, 'info');
  else if (S.brock && !brockOver(ucIn(u))) postMsg(p, `Survey: ${ucThe()} is far below the middle of the map. Dig down to it from the middle cave or one next to it.`, x, y, 'info'); // (Blackrock)
  else if (again || (c && ugKnows(p, c) >= 3)) postMsg(p, `Survey: ${ucThe()} is far below here. Use Dig down (on the Tunneler's panel) to make your own way into it.`, x, y, 'good');
  else postMsg(p, `Survey: a huge cavern is far below this cave, too deep for a Bore. Dig down (on the Tunneler's panel) reaches it in ${secs < 90 ? `${Math.ceil(secs)} seconds` : `${Math.round(secs / 60)} minutes`}.`, x, y, 'good');
  if (isMe(p)) sfx('ucheard', u.x, u.y);
}

/** How long the way down takes to dig (seconds). */
function ucDigSecs() { return S.brock ? BROCK.down : UC.digSecs; }
/** Colony p's dig (S.uc.digs), or null. */
function ucDigBy(p) { return (S.uc && S.uc.digs.find((d) => d.o === p)) || null; }
/** Is tile t where someone digs down (someone other than colony `but`)? Nothing is built there, no ground moved, no Bore comes up. */
function ucDigAt(t, but) { return !!S.uc && S.uc.digs.some((d) => d.f === t && d.o !== but); }
/** Is tile t taken by a way down (either end of it) or a dig? No Bore comes up there. */
function ucHole(t) { const T = S.uc ? ugNatAt(t) : null; return !!(T && T.deep) || ucDigAt(t); }
/** Is tile t such a one, or right beside one? Nobody raises, lowers or banks the ground there: a way down stays open. */
function ucRim(t) { return !!S.uc && [t, t - 1, t + 1, t - S.W, t + S.W, t - S.W - 1, t - S.W + 1, t + S.W - 1, t + S.W + 1].some(ucHole); }
/** The cave robot u stands in (never the great one), or null. */
function ucIn(u) { const c = ugRow(u.y) ? ugCaveAt(tIdx(Math.floor(u.x), Math.floor(u.y))) : null; return c && !c.deep ? c : null; }
/**
 * Floor of the cavern across a lake or a chasm, where no robot of colony p can get to yet (tile t): may its road land there? Right beside a bridge or road of
 * its own, laid or planned (or `extra(u)`: in a sketch), yes: a bridge ends on the far side, not over the edge.
 */
function ucLanding(p, t, extra) {
  if (!ucAt(t) || S.terrain[t] !== T_GROUND || S.owner[t] >= 0) return false;
  for (const u of [t - 1, t + 1, t - S.W, t + S.W]) if (planBy(u, p) || (S.road[u] && (bridgeable(u) || wayOwner(u) === p)) || (extra && extra(u))) return true;
  return false;
}
/** Could colony p's way down start on cave tile t: open level floor, nothing on it, no other way in, nobody else digging there, no tunnel being cut to it? */
function ucDigOk(t, p) { return !tunEndWhy(t) && !ugNatAt(t) && !(S.plan && S.plan[t]) && !ucDigAt(t, p) && !(S.tunnels || []).some((T) => !T.nat && (T.p[0] === t || T.p[T.p.length - 1] === t)); }
/** The nearest tile to (x, y) in cave c, on ground of zone z, where colony p's dig can start (with room round it, and not right beside another way or dig, if there is any such); or -1. */
function ucDigNear(c, z, x, y, p) {
  const W = S.W; let best = -1, bd = Infinity;
  for (const t of ugTiles(c)) {
    if (S.zone[t] !== z || !ucDigOk(t, p)) continue;
    let n = 0, by = 0;
    for (const v of [t - 1, t + 1, t - W, t + W, t - W - 1, t - W + 1, t + W - 1, t + W + 1]) { if (S.terrain[v] === T_GROUND && !S.bAt[v]) n++; if (ugNatAt(v) || ucDigAt(v, p)) by = 1; }
    const d = dist2((t % W) + 0.5, ((t / W) | 0) + 0.5, x, y) + (n < 7 ? 40 : 0) + by * 60;
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}
/** That spot for Tunneler u, in the cave it stands in. */
function ucDigSpot(u) { const c = ucIn(u); return c ? ucDigNear(c, S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))], u.x, u.y, u.owner) : -1; }
/**
 * What it takes for Tunneler `uid` of colony p to dig down from where it is, for its button (only read): { why: '' or the reason it can't, fix: what to do
 * about it, cost, short: what storage lacks of that, secs, from: the tile, anew: percent of an older dig given up }. One begun before goes on, the rest of
 * it, in the cave it is in; in another cave it starts from nothing (what is dug is a hole in one floor, not in another).
 */
function ucDigPlan(p, uid) {
  const u = getE(uid), own = ucDigBy(p), here = u && !u.dead ? ucIn(u) : null, back = !!own && !!u && own.f >= 0 && ucDigOk(own.f, p) && S.zone[own.f] === botZone(u), moved = !!own && !!here && !back && own.w > 0 && ugCaveAt(own.f) !== here, d = moved ? null : own, left = d ? Math.max(0, ucDigSecs() / UC.digStep - d.pd) : ucDigSecs() / UC.digStep;
  const R = { why: '', fix: '', cost: { fuel: left * UC.fuel, cement: left * UC.cement }, short: {}, secs: Math.max(0, ucDigSecs() - (d ? d.w : 0)), from: -1, anew: moved ? Math.floor((100 * own.w) / ucDigSecs()) : 0 };
  const have = spendable(p); for (const g in R.cost) if ((have[g] || 0) < R.cost[g]) R.short[g] = R.cost[g] - Math.floor(have[g] || 0);
  const no = (why, fix) => { R.why = why; R.fix = fix || ''; return R; };
  if (!u || u.dead || u.owner !== p || !BOTS[u.type].tunneler) return no('That Tunneler is gone.');
  if (!S.ug) return no('No hollow ground lies under this map.');
  if (ucWays().some((T) => T.by === p)) return no('You have a way down already.');
  if (u.tnF || u.tnI) return no('It is underground: wait until it comes up.');
  if (!S.uc || !S.uc.heard[p]) return no(ucIn(u) ? 'Nothing found here yet: Survey first.' : 'Too deep from here: Survey down in a cave first.', ucIn(u) ? 'Survey (V)' : 'Drive it into a cave of yours, then Survey (V)');
  const at = own && own.u ? getE(own.u) : null;
  if (at && !at.dead && at.task && at.task.type === 'ucdig') return no(at === u ? 'It is digging already.' : 'Another Tunneler of yours is digging down.');
  if (back) { R.from = own.f; return R; } // (on with the one begun: from anywhere it can drive there)
  if (ucRow(u.y)) return no('There is nothing under this.');
  if (!ucIn(u)) return no('Too deep from here: dig down from a cave.', 'Drive it into a cave of yours');
  if (S.brock && !brockOver(ucIn(u))) return no('Too far from the middle: the Underway is under the middle cave.', 'Drive it into the middle cave or one next to it'); // (Blackrock)
  R.from = ucDigSpot(u);
  return R.from < 0 ? no('No open floor in reach here to dig down from.') : R;
}
/** Colony p sends its Tunneler to dig down (ORDERS.ucDig). '' or why not. */
function ucDigOrder(p, uid) {
  const P = ucDigPlan(p, uid);
  if (P.why) return P.why;
  const u = getE(uid), H = S.hubs ? hubOfBot(u) : null;
  if (H) hubOff(p, H.id); // (at work on a rail link: that is called off, or it would be sent straight back)
  let d = ucDigBy(p);
  if (!d) { d = { id: S.uc.digs.reduce((m, q) => Math.max(m, q.id), 0) + 1, o: p, u: 0, f: -1, w: 0, pd: 0, st: 'dig', why: '' }; S.uc.digs.push(d); }
  if (P.anew) { d.w = 0; d.pd = 0; } // (another cave: from the start)
  d.u = u.id; d.f = P.from; d.st = 'dig'; d.why = '';
  cancelTask(u);
  u.task = { type: 'ucdig', id: d.id }; u.path = null; u.post = null; u.vel = 0;
  return '';
}
/** Tunneler u stops digging down (boreStop, or it was given something else to do): the dig stays as deep as it is. */
function ucDigStop(d, why) { d.st = 'stop'; d.why = why || ''; d.u = 0; }
/** A Tunneler's dig: to the spot, then down, a step of UC.digStep seconds at a time, each paid from storage as it begins. */
function ucDigStep(u, t, dt) {
  const d = S.uc && S.uc.digs.find((q) => q.id === t.id && q.o === u.owner), W = S.W;
  u.drive = 0;
  if (!d || d.u !== u.id) { u.task = null; u.vel = 0; u.bStat = undefined; return; }
  const x = d.f % W, y = (d.f / W) | 0;
  // (on the tile and not driving is there: with nowhere to drive to, one stopped in a corner of it would set out for ever)
  if (dist2(u.x, u.y, x + 0.5, y + 0.5) > 0.36 && (u.path || botTile(u) !== d.f)) {
    u.bStat = 'On its way to the dig';
    if (!u.path) { if (t.went) t.went = 0; else if (goTo(u, x, y)) { t.went = 1; return; } u.task = null; u.vel = 0; u.bStat = undefined; ucDigStop(d, 'No way there'); postMsg(u.owner, 'Your Tunneler found no way to the dig.', x, y, 'bad'); return; }
    if (moveAlong(u, dt)) { u.path = null; t.went = 0; }
    return;
  }
  u.vel = 0; u.path = null; t.went = 0;
  if (d.w >= ucDigSecs()) { u.working = 1; return; } // (through: ucTick opens it)
  if (d.w >= d.pd * UC.digStep) {
    if (d.st === 'wait' && (S.tick + u.id) % 15) return;
    const cost = { fuel: UC.fuel, cement: UC.cement };
    if (!canPay(u.owner, cost)) {
      const why = `Short of ${missingGoods(u.owner, cost)}`;
      if (d.st !== 'wait') postMsg(u.owner, `The dig waits: storage is ${why.toLowerCase().replace(/fuel/, 'Fuel').replace(/cement/, 'Cement')}. It goes on by itself once there is some.`, x, y, 'warn');
      d.st = 'wait'; d.why = why; u.bStat = `Waiting: ${why}`;
      return;
    }
    for (const g in cost) takeGood(u.owner, g, cost[g]);
    d.pd++; d.st = 'dig'; d.why = '';
  }
  u.working = 1;
  if (Math.floor(d.w / 3) !== Math.floor((d.w + dt) / 3)) addFx('dust', u.x, u.y, { r: 0.5 });
  d.w = Math.min(ucDigSecs(), d.w + dt);
  u.bStat = `Digging down: ${Math.floor((100 * d.w) / ucDigSecs())}%`;
}

/* ------------------------------------------------------------------ opening it */

/** What a tile of the cavern holds of resource g. */
function ucAmount(g) { return S.brock && g === R_URANIUM ? BROCK.metal.deepUranium : clamp(Math.round(UC.hold[RES[g].key] * (g === R_CRYSTAL && modOn('crystal') ? MODS.crystal.keep : 1)), 1, 255); }
/** The first dig is through: its rows come under the caves' (rock, then its ground), and it is a cave like the others, that nobody knows yet. */
function ucGrow() {
  const q = S.uc, L = ucLay(), W = S.W, k = S.ug.k, was = S.ug.rows, rows = q.y0 + L.h, id = S.ug.c.length + 1;
  ugGrow(W * was, W * rows, { zone: -1, cave: 2 });
  S.ug.rows = rows;
  const C = { id, x: 0, y: 0, r: 0, n: 0, g: S.ug.c.reduce((m, c) => Math.max(m, c.g), 0) + 1, op: 1, nat: 1, deep: 1, kn: S.players.map(() => 0) }, terr = { '~': T_WATER, x: T_CHASM, o: T_ROCK, M: T_ROCK };
  const cr = ucAmount(R_CRYSTAL), ur = S.settings.nuke ? ucAmount(R_URANIUM) : 0, on = [];
  L.rows.forEach((row, y) => {
    for (let x = 0; x < L.w; x++) {
      const c = row[x]; if (c === '#') continue;
      const t = (q.y0 + y) * W + q.x0 + x;
      S.cave[t] = 1; S.terrain[t] = terr[c] ?? T_GROUND; on.push(x, y);
      if (c === 'C') { S.res[t] = R_CRYSTAL; S.amt[t] = cr; } else if (c === 'U' && ur) { S.res[t] = R_URANIUM; S.amt[t] = ur; }
      if (S.terrain[t] === T_GROUND) C.n++;
    }
  });
  // (its middle: open floor at the mound's foot)
  let bd = Infinity;
  for (let i = 0; i < on.length; i += 2) { const c = L.rows[on[i + 1]][on[i]], d = dist2(on[i] + 0.5, on[i + 1] + 0.5, L.mound.cx, L.mound.cy); if ((c === '.' || c === '^') && d < bd) { bd = d; C.x = q.x0 + on[i]; C.y = q.y0 + on[i + 1] - k; } }
  for (let i = 0; i < on.length; i += 2) C.r = Math.max(C.r, Math.ceil(Math.sqrt(dist2(q.x0 + on[i], q.y0 + on[i + 1] - k, C.x, C.y))));
  S.ug.c.push(C);
  q.open = 1; q.cid = id;
  ucTitan();
  ucOre();
}
/**
 * With Titanium on, the cavern has groups of it (the owner, Dec 29 2026): two by two tiles on open floor robots can walk to, beside the layout and
 * not part of it (a layout that is out never changes), the same for each colony (its turned twins). One is within reach of each way in, the rest
 * lie farther off, UC.titan.apart from one another. S.uc.ti: their tiles. A save whose cavern was open before there were any gets them where nothing
 * stands (deserializeGame).
 */
function ucTitan() {
  const q = S.uc; if (!q || !q.open || q.ti || !advOn()) return;
  const K = S.brock ? BROCK.metal.titan : UC.titan; // (Blackrock: far less of it)
  q.ti = ucGroups(K, S.brock ? [[0, 0], [1, 1]] : [[0, 0], [1, 0], [0, 1], [1, 1]], 2, R_TITANIUM, K.amount, 0x71a7, new Set());
}
/** Its Ore, in fields of twelve tiles laid the same way, clear of the Titanium. S.uc.or: their tiles. */
function ucOre() {
  const q = S.uc; if (!q || !q.open || q.or) return;
  const cells = []; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) if ((a % 3) || (b % 3)) cells.push([a, b]);
  const off = new Set(q.ti || []);
  q.or = ucGroups(UC.ore, cells, 4, R_ORE, ucAmount(R_ORE), 0x3c19, off);
  if (!q.or.length) q.or = ucGroups(UC.oreSmall, [[0, 0], [1, 0], [0, 1], [1, 1]], 2, R_ORE, ucAmount(R_ORE), 0x3c19, off); // (a small cavern has no room for those)
}
/** A save whose cavern was open before it was this rich: its Ore is laid, and the Crystal and Uranium still there hold what they do now. */
function ucEnrich() {
  const q = S.uc; if (!q || !q.open || q.or) return;
  for (let t = q.y0 * S.W; t < S.res.length; t++) if (S.res[t] === R_CRYSTAL || S.res[t] === R_URANIUM) S.amt[t] = Math.max(S.amt[t], ucAmount(S.res[t]));
  ucOre();
}
/** Lay groups of resource `type`, `amount` a tile, as K says (UC.titan, UC.ore): `cells` in a square of `n` tiles, off the tiles in `off`. Their tiles. */
function ucGroups(K, cells, n, type, amount, salt, off) {
  const q = S.uc, out = [], L = ucLay(), { w, h, sym } = L, W = S.W, mx = w >> 1, my = h >> 1, sd = (S.seed ^ salt) | 0, at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? '#' : L.rows[y][x]), T = (x, y) => (q.y0 + y) * W + q.x0 + x, c = (n - 1) / 2;
  const turns = [(x, y) => [x, y]]; if (sym > 1) turns.push((x, y) => [2 * mx - x, 2 * my - y]); if (sym === 4) turns.push((x, y) => [2 * mx - x, y], (x, y) => [x, 2 * my - y]);
  const free = (x, y) => { const t = T(x, y); return at(x, y) === '.' && S.terrain[t] === T_GROUND && !S.res[t] && !S.bAt[t] && !S.road[t] && !(S.rail && S.rail[t]) && !S.buildings.some((b) => !b.dead && b.y * W + b.x === t) && !(S.tunnels || []).some((v) => v.p[0] === t || v.p[1] === t); };
  const from = (x, y) => Math.min(...L.necks.map((n) => dhypot(x - n.x, y - n.y)));
  // (off the straight ways from each way in to the middle, so that nothing is walled off)
  const lane = (x, y) => Math.min(...L.necks.map((e) => ucOff(x + c + 0.5, y + c + 0.5, e.x + 0.5, e.y + 0.5, mx + 0.5, my + 0.5)));
  const foot = new Uint8Array(w * h), l0 = [L.necks[0].y * w + L.necks[0].x]; foot[l0[0]] = 1;
  for (let k = 0; k < l0.length; k++) { const x = l0[k] % w, y = (l0[k] / w) | 0; for (const [i, j] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if ('.^CUp'.includes(at(i, j)) && !foot[j * w + i]) { foot[j * w + i] = 1; l0.push(j * w + i); } }
  const list = [];
  for (let y = 3; y < h - n - 2; y++) for (let x = 3; x < w - n - 2; x++) {
    if (!foot[y * w + x]) continue;
    let ok = lane(x, y) >= n / 2 + 1.4 && from(x, y) >= 5;
    for (let b = -1; b <= n && ok; b++) for (let a = -1; a <= n && ok; a++) ok = !off.has(T(x + a, y + b)) && (a >= 0 && a < n && b >= 0 && b < n ? at(x + a, y + b) === '.' : '.^p'.includes(at(x + a, y + b))); // (open floor all round it)
    if (ok) list.push([x, y, from(x, y), hash2(x, y, sd)]);
  }
  const got = [], most = Math.max(turns.length, Math.round(K.most * Math.min(1, (w * h) / 4000)));
  for (const near of [1, 0]) for (const e of list.filter((v) => !near || v[2] <= K.near).sort((a, b) => a[3] - b[3] || a[1] - b[1] || a[0] - b[0])) {
    if (got.length >= (near ? turns.length : most)) break;
    const g = turns.map((f) => cells.map(([a, b]) => f(e[0] + a, e[1] + b))), mid = g.map((l) => [l.reduce((s, p) => s + p[0], 0) / l.length, l.reduce((s, p) => s + p[1], 0) / l.length]);
    if (!g.every((l) => l.every(([x, y]) => at(x, y) === '.' && !off.has(T(x, y))))) continue;
    if (mid.some((m, k) => [...got, ...mid.slice(0, k)].some((o) => dhypot(o[0] - m[0], o[1] - m[1]) < K.apart))) continue;
    for (const l of g) for (const [x, y] of l) if (free(x, y)) { const t = T(x, y); S.res[t] = type; S.amt[t] = amount; S.grow[t] = 1; if (S.decor) S.decor[t] = 0; out.push(t); }
    got.push(...mid);
  }
  return out;
}
/** The tile colony p's way down comes out on: by its own edge of the cavern (necks: the first colony's, the one opposite, then the two between), or as near as there is room. */
function ucNeck(p) {
  const q = S.uc, L = ucLay(), W = S.W, r = Math.max(0, ucColonies().findIndex((P) => P.id === p)), N = L.necks[r % L.necks.length], home = (q.y0 + N.y) * W + q.x0 + N.x, z = S.zone[home];
  const ok = (t) => ucAt(t) && ucDigOk(t) && S.zone[t] === z && !ucWays().some((T) => { const e = T.p[1]; return Math.abs((e % W) - (t % W)) <= 1 && Math.abs(((e / W) | 0) - ((t / W) | 0)) <= 1; });
  let best = home, bd = Infinity;
  for (let y = N.y - 14; y <= N.y + 14; y++) for (let x = N.x - 14; x <= N.x + 14; x++) { if (x < 0 || y < 0 || x >= L.w || y >= L.h) continue; const t = (q.y0 + y) * W + q.x0 + x, d = dist2(x, y, N.x, N.y); if (d < bd && ok(t)) { bd = d; best = t; } }
  return best;
}
/** Bare floor two tiles or so from tile f, on foot from there: where the Tunneler waits once the hole at f is open. Or -1. */
function ucAside(f) {
  const W = S.W, x = f % W, y = (f / W) | 0; let best = -1, bd = 26;
  for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) { const d = a * a + b * b, t = (y + b) * W + x + a; if (d < 4 || d >= bd || !inMap(x + a, y + b)) continue; if (S.terrain[t] === T_GROUND && !S.res[t] && !S.bAt[t] && !S.road[t] && S.zone[t] === S.zone[f] && !ugNatAt(t)) { bd = d; best = t; } }
  return best;
}
/** Dig d is through: its way down opens, a natural opening for good. (Not on a tile that has been taken since it was begun: right beside it then, or it waits.) */
function ucBreak(d) {
  const q = S.uc, c = ucCave(), p = d.o, first = !q.nw, W = S.W, u = d.u ? getE(d.u) : null;
  if (!ucDigOk(d.f, p)) { const C = ugCaveAt(d.f), t = C ? ucDigNear(C, u && !u.dead && ugCaveAt(tIdx(Math.floor(u.x), Math.floor(u.y))) === C ? botZone(u) : S.zone[d.f], (d.f % W) + 0.5, ((d.f / W) | 0) + 0.5, p) : -1; if (t < 0) return; d.f = t; }
  const e = ucNeck(p), x = d.f % W, y = (d.f / W) | 0;
  S.tunN = (S.tunN || 0) + 1;
  // (a new list, so whatever keeps the natural openings looks again: ugNatAt)
  S.tunnels = (S.tunnels || []).concat([{ id: S.tunN, o: -1, nat: 1, deep: 1, len: UC.len, by: p, p: [d.f, e], d: 2, acc: 0, fu: 0, a: 0, b: 0, op: 1, rd: 0, rl: 0, cv: null, u: 0, sp: 0, h: {} }]);
  q.nw++; q.digs = q.digs.filter((o) => o !== d);
  const dug = u && u.task && u.task.type === 'ucdig'; if (dug) { u.task = null; u.vel = 0; u.bStat = undefined; }
  ugLearn(p, c);
  clearDecor(d.f); clearDecor(e);
  tunChanged();
  if (dug) { const s = ucAside(d.f); if (s >= 0) u.task = { type: 'park', i: s % W, j: (s / W) | 0 }; } // (off the hole it stands on, as beside a tunnel's portal: tunStand)
  for (const P of ucColonies()) if (P.id !== p && foes(P.id, p) && ugHolds(P.id, c)) postMsg(P.id, `${playerName(p)} has dug a way down into ${ucThe()}, where you have a base!`, e % W, (e / W) | 0, 'bad');
  addFx('dustcloud', x + 0.5, y + 0.5, { r: 1.6 });
  if (isMe(p)) sfx('ucopen'); else sfx('ucopen', x + 0.5, y + 0.5);
  const S2 = S.players[p].stats; if (S2) S2.deepWays = (S2.deepWays || 0) + 1;
  postMsg(p, `${first ? `Your Tunneler broke through into a huge cavern: ${UC.name}.` : `Your Tunneler broke through into ${ucThe()}.`} Walk down, or lay road or track over both ends of the way. Keep guards at your base: robots down here can't get back in time to defend it. ${wildOn() ? `The Murmur are down there: ${UC.free} drills can work without risk, but more will wake them.` : `The roof is weak: ${UC.free} drills can work without risk, but more will make rock fall.`}`, e % W, (e / W) | 0, 'good');
}

/* ------------------------------------------------------------------ the hum: how far the Murmur are roused */

/** The compass point the root `k` of the layout runs out to from the mound ('west', 'north-east'...). */
function ucDir(k) {
  const L = ucLay(), v = L && L.veins[k]; if (!v) return '';
  const dx = v.p[0][0] - L.mound.cx, dy = v.p[0][1] - L.mound.cy, a = Math.abs(dx), b = Math.abs(dy);
  const ns = b > a * 0.414 ? (dy < 0 ? 'north' : 'south') : '', ew = a > b * 0.414 ? (dx < 0 ? 'west' : 'east') : '';
  return ns && ew ? `${ns}-${ew}` : ns || ew;
}
/** The root that passes nearest to colony p's drills (or whatever it has there). */
function ucRootFor(p) {
  const q = S.uc, L = ucLay(), own = ucDrills(p), l = own.length ? own : ucHeld(p);
  let x = L.necks[0].x, y = L.necks[0].y, best = 0, bd = Infinity;
  if (l.length) { x = 0; y = 0; for (const b of l) { x += b.x + 0.5 - q.x0; y += b.y + 0.5 - q.y0; } x /= l.length; y /= l.length; }
  L.veins.forEach((v, k) => { if (v.of !== undefined) return; for (const [a, b] of v.p) { const d = dist2(a, b, x, y); if (d < bd - 1e-9) { bd = d; best = k; } } });
  return best;
}
/** Along root k from the mound out, as far as it runs over open floor: grid tiles [x, y] some two and a half tiles apart. The first is by the mound. */
function ucRoad(k) {
  const L = ucLay(), C = _ucLay, q = S.uc;
  if (C.road && C.road.k === k) return C.road.l;
  const l = [], p = L.veins[k] ? L.veins[k].p : []; let lx = 0, ly = 0, any = false;
  for (let i = p.length - 1; i >= 0; i--) {
    const x = Math.floor(p[i][0]), y = Math.floor(p[i][1]), c = y >= 0 && y < L.h && x >= 0 && x < L.w ? L.rows[y][x] : '#';
    if (c === 'M' || c === 'o') continue;
    if (c === '#' || c === '~' || c === 'x') { if (any) break; continue; }
    if (any && dist2(p[i][0], p[i][1], lx, ly) < 6.25) continue;
    any = true; lx = p[i][0]; ly = p[i][1]; l.push([q.x0 + x, q.y0 + y]);
  }
  C.road = { k, l };
  return l;
}
/** How many Scuttlers, Brutes and Spitters come at game time t. */
function ucWave(t) {
  const w = UC.waves, m = clamp(t / 60, w[0][0], w[w.length - 1][0]); let k = 1;
  while (k < w.length - 1 && m > w[k][0]) k++;
  const a = w[k - 1], b = w[k], f = (m - a[0]) / (b[0] - a[0]), n = (murmurLevel() === 'quiet' ? UC.quiet : 1) * (S.mission ? UC.mission : 1);
  return [1, 2, 3].map((i) => Math.round((a[i] + (b[i] - a[i]) * f) * n));
}
/** Word to every colony with a building or a robot down there, or, where nobody has, to those with a way down. */
function ucTell(text, kind, x, y) {
  const l = ucColonies().filter((P) => ucThere(P.id)), to = l.length ? l : ucColonies().filter((P) => ucWays().some((T) => T.by === P.id));
  for (const P of to) { const b = ucDrills(P.id)[0] || ucHeld(P.id)[0] || S.bots.find((u) => u.owner === P.id && !u.dead && !u.deep && ucRow(u.y)), c = ucCave(); postMsg(P.id, text(P.id), x ?? (b ? Math.floor(b.x) : c.x), y ?? (b ? Math.floor(b.y) : c.y + S.ug.k), typeof kind === 'function' ? kind(P.id) : kind); }
  return to.map((P) => P.id);
}
/** The ground shook, so hard that everyone felt it: every colony knows where it is now, and the way in. */
function ucShake() {
  const c = ucCave(), T = ucWays()[0], W = S.W, fresh = ucColonies().filter((P) => ugKnows(P.id, c) < 3);
  for (const P of fresh) {
    c.kn[P.id] = 3;
    if (T) { const e = T.p[0], a = ugCaveAt(e); if (a) ugLearn(P.id, a); postMsg(P.id, `Someone has dug down into a huge cavern far under the caves: ${UC.name}. U shows the way in, down in the caves.`, e % W, (e / W) | 0, 'warn'); }
  }
  return fresh.length > 0;
}
/** Robot u is being destroyed: word of a Tunneler lost down in a cave, before anyone has found this. */
function ucLost(u) {
  if (!BOTS[u.type].tunneler || u.owner < 0 || !ugRow(u.y) || ucRow(u.y) || u.tnF || u.tnI) return;
  const d = ucDigBy(u.owner);
  postMsg(u.owner, `Your Tunneler was lost in ${ugCaveAt(tIdx(Math.floor(u.x), Math.floor(u.y))) ? 'a cave' : 'the caves'}${wildOn() && S.buildings.some((b) => !b.dead && isWild(b.owner) && ugRow(b.y) && dist2(b.x, b.y, u.x, u.y) < 400) ? ', to the Murmur nest there. Send warbots down to clear it before the next one' : ''}.${d && d.w > 0 ? ' Its progress is kept: another Tunneler can go on.' : ''}`, Math.floor(u.x), Math.floor(u.y), 'bad');
}
/** Drill b has just been beaten down to its last armor (by them, or `rock`): it stands still until it is mended (ucBroken). Its Worker stays in, out of their reach, until they are gone (ucTick); then it can mend. Word of the first one; the rest is told when it is over (ucLeft). */
function ucStill(b, rock) {
  if (!ucBroken(b)) return;
  if (BDEFS[b.type].staff && S.uc.ph !== 'wake') unstaff(b);
  b.working = false; b.chg = 0;
  if (!rock && !ucDrills(b.owner).some((o) => o !== b && ucBroken(o))) postMsg(b.owner, `They broke your ${BDEFS[b.type].name} in ${ucThe()}. It won't work until it is repaired.`, b.x, b.y, 'bad');
}
/** What is left broken of colony p's when it is over, and what to do about it: '' if nothing is. */
function ucLeft(p) {
  const H = ucHurt(p); if (!H.broken) return '';
  const n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
  return `${H.still === H.broken ? `${n(H.broken, 'drill')} of yours ${H.broken === 1 ? 'is' : 'are'} broken` : H.still ? `${n(H.still, 'drill')} of yours ${H.still === 1 ? 'is' : 'are'} broken and ${n(H.broken - H.still, 'more building')} badly damaged` : `${n(H.broken, 'building')} of yours ${H.broken === 1 ? 'is' : 'are'} broken`}.${H.cost ? ` Press Repair on the card: ${H.cost} Cement.` : ' Workers are on their way to repair them.'}`;
}

/** Its clock (tunTick, twice a second): the digs, then how loud the hum is and what comes of it. */
function ucTick() {
  const q = S.uc, dt = 0.5;
  // --- The digs. (A colony that has fallen leaves its hole to whoever wants it; one that is only down may yet be back.)
  if (q.digs.some((d) => S.players[d.o].out && !S.players[d.o].down)) q.digs = q.digs.filter((d) => !S.players[d.o].out || S.players[d.o].down);
  for (const d of q.digs) {
    const u = d.u ? getE(d.u) : null;
    if (d.st !== 'stop' && !(u && !u.dead && u.owner === d.o && u.task && u.task.type === 'ucdig' && u.task.id === d.id)) ucDigStop(d, !u || u.dead ? 'Its Tunneler was lost' : 'Stopped');
  }
  if (q.due) { const d = q.digs.find((o) => o.id === q.due); q.due = 0; if (d) ucBreak(d); }
  else {
    const d = q.digs.find((o) => o.w >= ucDigSecs());
    if (d) { if (!q.open) ucGrow(); q.due = d.id; } // (its way opens half a second later: two smaller jobs, not one big one)
    else if (q.digs.length) ucWarm();
  }
  if (!q.open) return;
  q.seen = ucSight(q.seen);
  if (q.ph !== 'hush' && q.ph !== 'wake') ucLetOut();
  // --- The hum.
  const work = ucDrills().filter(ucWorks), off = !wildOn(), T = S.time;
  if (q.ph === 'calm' || q.ph === 'loud') {
    for (const b of work) q.by[b.owner] += (UC.add * dt) / 60;
    q.stir = clamp(q.stir + ((work.length * UC.add - UC.fall) * dt) / 60, q.least || 0, 100);
    if (!q.stir) q.by.fill(0);
    if (q.ph === 'calm' && q.stir >= UC.loud) {
      q.ph = 'loud';
      ucTell(() => (off ? `Your drilling has put the roof of ${ucThe()} under heavy strain. Stop drills for a while, or rock will fall.` : `The hum in ${ucThe()} is loud now. The Murmur will attack soon. Stop drills for a while, or prepare to defend.`), 'warn');
    } else if (q.ph === 'loud' && q.stir < UC.loud - 5) q.ph = 'calm';
    if (q.stir >= 100) {
      q.foe = q.by.reduce((m, v, p) => (v > q.by[m] ? p : m), 0);
      q.root = off ? -1 : ucRootFor(q.foe);
      q.ph = 'hush'; q.phT = T + (off ? UC.groan : UC.hush); q.wakes++;
      if (off) {
        q.rocks = ucRocks(work, q.phT);
        ucTell(() => `Rock will fall from the roof of ${ucThe()} on the marked spots in ${UC.groan} seconds. Get your robots off them. Stop drills halves the damage to your drills.`, 'bad');
      } else ucTell((p) => `The hum in ${ucThe()} has stopped. ${p === q.foe ? 'Your' : `${playerName(q.foe)}'s`} drilling woke the Murmur. The ground is shaking: they attack along the ${ucDir(q.root)} root in ${UC.hush} seconds.`, 'bad');
      sfx(off ? 'ucgroan' : 'uchush');
    }
    return;
  }
  if (T < q.phT && q.ph !== 'wake') { if (q.ph === 'hush' && !off) ucTremor(UC.hush - (q.phT - T), dt); return; }
  if (q.ph === 'hush') {
    const told = ucShake() ? ` Every colony felt it and now knows of ${ucThe()}.` : '';
    if (off) {
      const whole = ucDrills().filter((b) => !ucBroken(b));
      for (const r of q.rocks) rockfall(r, true);
      for (const b of whole) if (ucBroken(b)) ucStill(b, true);
      q.rocks = [];
      ucTell((p) => { const l = ucLeft(p); return `Part of the roof of ${ucThe()} came down.${l ? ` ${l}` : ''}${told}`; }, (p) => (ucLeft(p) ? 'bad' : 'warn'));
      ucRest();
      return;
    }
    q.ph = 'wake'; q.phT = T + UC.last; q.up = ucWave(T);
    sfx('ucwake');
    ucTell(() => `The Murmur are attacking in ${ucThe()}. They come from the foot of the mound, along the ${ucDir(q.root)} root.${told}`, 'bad');
    return;
  }
  if (q.ph === 'wake') {
    if (q.up && T < q.phT) {
      const all = q.up[0] + q.up[1] + q.up[2];
      for (let n = Math.ceil(ucWave(T).reduce((a, b) => a + b, 0) / (UC.rise / dt)); n > 0 && ucSpawn(); n--);
      if (all > 0) return;
      q.up = null;
      ucHarrowUp();
    }
    // (With nothing of anyone's down there they don't hang round. What they broke they keep until their time is over, or until someone drives them off.)
    if (T < q.phT && !ucHeld().some((b) => !BDEFS[b.type].barrier) && !S.bots.some((u) => !u.dead && !u.deep && ucRow(u.y) && !u.inside)) q.phT = Math.min(q.phT, T + 6);
    if (T < q.phT && S.bots.some((u) => u.deep && !u.dead)) return;
    ucLetOut();
    ucTell((p) => { const l = ucLeft(p); const h = ucHarrow() ? `The other Murmur are gone from ${ucThe()}, but the Harrow is still there.` : `The Murmur are gone from ${ucThe()}.`; return `${h} ${l || 'The hum is low again.'}`; }, (p) => (ucLeft(p) ? 'bad' : 'good'));
    ucRest();
    return;
  }
  q.ph = 'calm'; q.phT = 0; // (rested)
}
/** The blocks its layout is seen in: so many across and down, their bits in n whole numbers. */
function ucBlocks(W, H) { const z = ucSize(W, H), w = Math.ceil(z.w / UC.block), h = Math.ceil(z.h / UC.block); return { w, h, n: Math.ceil((w * h) / 32) }; }
/**
 * What every colony has seen (S.uc.seen: `B`, or none so far) with what is in sight now added to it: all within UC.sight tiles of each of its robots, its
 * buildings that stand, and the foot of its way down. Whole numbers and order-free, so every device has the same. Allies' share is added in reading (ucSaw).
 */
function ucSight(B) {
  const q = S.uc, z = UC.block, K = ucBlocks(S.W, ugTop()), w = K.w, h = K.h, r = Math.floor(UC.sight / z), done = new Set(), out = B || S.players.map(() => new Array(K.n).fill(0)), half = [];
  for (let k = 0; k <= r; k++) half.push(Math.floor(Math.sqrt(sq(UC.sight / z) - k * k))); // (how far to either side it sees, k rows of blocks up or down)
  const eye = (p, x, y) => {
    const a = Math.floor((x - q.x0) / z), b = Math.floor((y - q.y0) / z), k = (b * w + a) * 64 + p, l = out[p];
    if (!l || a < 0 || a >= w || done.has(k)) return; done.add(k); // (many stand close together: each block is looked from once)
    for (let j = b < r ? 0 : b - r; j <= b + r && j < h; j++) {
      const s = half[j < b ? b - j : j - b], lo = j * w + (a < s ? 0 : a - s), n = j * w + (a + s < w ? a + s : w - 1) - lo + 1, m = (1 << n) - 1, o = lo & 31;
      l[lo >> 5] |= m << o; if (o + n > 32) l[(lo >> 5) + 1] |= m >>> (32 - o);
    }
  };
  for (const u of S.bots) if (!u.dead && !u.inside && u.y >= q.y0 && u.owner >= 0 && !isWild(u.owner)) eye(u.owner, u.x, u.y);
  for (const b of S.buildings) if (!b.dead && b.built && b.y >= q.y0 && b.owner >= 0 && !isWild(b.owner)) eye(b.owner, b.x, b.y);
  for (const T of ucWays()) eye(T.by, T.p[1] % S.W, (T.p[1] / S.W) | 0);
  return out;
}
/** Over: the meter is empty, and stands still for UC.rest seconds. */
function ucRest() { const q = S.uc; q.ph = 'rest'; q.phT = S.time + UC.rest; q.stir = 0; delete q.least; q.by.fill(0); q.root = -1; q.foe = -1; q.up = null; }

/* ------------------------------------------------------------------ the Murmur down there */

/** The floor tiles at the mound's foot, the nearest to root k first. */
function ucFoot(k) {
  const L = ucLay(), q = S.uc, R = ucRoad(k), a = R[0] || [q.x0 + L.necks[0].x, q.y0 + L.necks[0].y], M = L.mound, l = [];
  for (let y = M.y - 1; y <= M.y + M.h; y++) for (let x = M.x - 1; x <= M.x + M.w; x++) {
    const c = L.rows[y][x]; if (c === 'M' || c === 'o' || c === '#') continue;
    let by = false; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (L.rows[y + j][x + i] === 'M') by = true;
    const t = (q.y0 + y) * S.W + q.x0 + x;
    if (by && walkable(t) && !S.bAt[t]) l.push([dist2(q.x0 + x, q.y0 + y, a[0], a[1]), t]);
  }
  return l.sort((p, r) => p[0] - r[0] || p[1] - r[1]).map((v) => v[1]);
}
/** The next of them comes up out of the ground (S.uc.up: how many of each are still to come). False when none are left, or there is nowhere. */
function ucSpawn() {
  const q = S.uc, w = ucWave(S.time); let k = -1, most = 0;
  for (let i = 0; i < 3; i++) { const f = q.up[i] / Math.max(1, w[i]); if (q.up[i] > 0 && f > most) { most = f; k = i; } }
  if (k < 0) return false;
  const l = ucFoot(q.root).slice(0, 9); if (!l.length) { q.up = [0, 0, 0]; return false; }
  q.up[k]--;
  const n = q.up[0] + q.up[1] + q.up[2], t = l[n % l.length], u = addBot(wildOwner(), ['scuttler', 'brute', 'spitter'][k], t % S.W, (t / S.W) | 0);
  u.x += (hash2(u.id, 3, 5) - 0.5) * 0.5; u.y += (hash2(u.id, 4, 5) - 0.5) * 0.5;
  u.nest = 0; u.deep = 1; u.task = { type: 'uc', k: 0, b: 0, n: 0 };
  if (k === 2) { u.charge = 0.8; u.pose = 'walk'; u.poseT = 0; }
  addFx('dust', u.x, u.y, { r: 0.8 });
  return true;
}
/** While they are on their way up: every UC.tremor seconds the ground shakes, harder each time (`e`: seconds since the hum stopped). */
function ucTremor(e, dt) {
  const n = Math.floor(e / UC.tremor); if (n < 1 || n === Math.floor((e - dt) / UC.tremor)) return;
  const c = ucCave(), M = ucLay().mound, x = S.uc.x0 + M.cx, y = S.uc.y0 + M.cy;
  addFx('quake', c.x, c.y + S.ug.k, { life: 3 + n * 0.4, amp: 1 + n, deep: 1 });
  for (let k = 0; k < 4 + n; k++) { const a = hash2(k, n, S.seed) * 2 * Math.PI, r = M.w * 0.6 + hash2(n, k, S.seed) * 6; addFx('dust', x + dcos(a) * r, y + dsin(a) * r, { r: 0.8 + n * 0.12 }); }
  sfx('ucgroan');
}
/** The Workers shut in broken drills come out, unless the Harrow is near. */
function ucLetOut() {
  let h; for (const b of ucDrills()) if (b.staff && ucBroken(b)) { if (h === undefined) h = ucHarrow(); if (!h || dist2(h.x, h.y, b.x, b.y) > 100) unstaff(b); }
}
/** The Harrow that lives in the cavern now, or null. */
function ucHarrow() { return (S.uc && S.uc.open && S.bots.find((u) => !u.dead && u.task && u.task.type === 'harrow' && u.task.dp)) || null; }
/** The last of them, once the rest are up: a Harrow, at the mound's foot. Too big for any tunnel, it stays until it is killed (task.dp: harrowTick), so there is never a second. */
function ucHarrowUp() {
  const q = S.uc; if (S.mission || ucHarrow() || !S.players[q.foe]) return;
  const l = ucFoot(q.root); if (!l.length) return;
  const t = l[0], u = spawnHarrow(t % S.W, (t / S.W) | 0, q.foe, { deep: 1, quiet: 1 }); if (!u) return;
  const [a, b] = UC.harrow, f = clamp((S.time / 60 - a[0]) / (b[0] - a[0]), 0, 1);
  u.hp = u.maxHp = Math.round(BOTS.harrow.hp * (a[1] + (b[1] - a[1]) * f) * (murmurLevel() === 'quiet' ? UC.quiet : 1));
  ucTell(() => `A Harrow, the biggest of the Murmur, has come up in ${ucThe()}. It is too big for the tunnels, so it stays there until you kill it. Railgunners and Torches hurt it most.`, 'lost', Math.floor(u.x), Math.floor(u.y));
}
/** The ground the Harrow u can walk to from where it stands: 1 for each such tile, from the cavern's first row on. */
function ucHarrowGround(u) {
  const W = S.W, y0 = S.uc.y0, G = new Uint8Array(S.res.length - y0 * W), l = [tIdx(Math.floor(u.x), Math.floor(u.y))]; G[l[0] - y0 * W] = 1;
  for (let k = 0; k < l.length; k++) for (const d of [1, -1, W, -W]) { const t = l[k] + d, i = t - y0 * W; if (i < 0 || i >= G.length || G[i] || S.cave[t] !== 1 || !harrowGround(t) || !canStep(l[k], t)) continue; G[i] = 1; l.push(t); }
  return G;
}
/** Can it get at building b over ground G (ucHarrowGround)? */
function ucHarrowCan(b, G) {
  if (b.y < S.uc.y0) return false;
  const n = BDEFS[b.type].foot || 1, c = bCentre(b), r = (n + 1) / 2, o = S.uc.y0 * S.W;
  return [[r, 0], [-r, 0], [0, r], [0, -r]].some(([a, d]) => { const x = Math.floor(c.x + a), y = Math.floor(c.y + d); return inMap(x, y) && y >= S.uc.y0 && G[tIdx(x, y) - o] === 1; });
}
/** With nothing left standing to go for it walks round the cavern: the way to its next spot, a stretch along one of the roots. Null: it stands a while. */
function ucHarrowRoam(u) {
  const G = ucHarrowGround(u), o = S.uc.y0 * S.W, l = [], L = ucLay(), k = Math.floor(S.time);
  L.veins.forEach((v) => { if (v.of !== undefined) return; for (let i = 0; i < v.p.length; i += 4) { const x = S.uc.x0 + Math.floor(v.p[i][0]), y = S.uc.y0 + Math.floor(v.p[i][1]), t = tIdx(x, y); if (inMap(x, y) && G[t - o] && dist2(x, y, u.x, u.y) > 36) l.push(t); } });
  if (!l.length) return null;
  const t = l[Math.floor(hash2(u.id, k, S.seed) * l.length) % l.length];
  return harrowPath(Math.floor(u.x), Math.floor(u.y), t % S.W, (t / S.W) | 0);
}
/** Would creature u go for building b: a colony's, down here, not beaten yet? */
function ucWants(b) { return !b.dead && b.owner >= 0 && !isWild(b.owner) && b.y >= ucTop() && (!b.built || !!BDEFS[b.type].barrier || b.armor > 1); }
/** Is building b a gun? */
function ucGun(b) { const d = BDEFS[b.type]; return b.type === 'turret' || !!(d.mortar || d.minigun || d.flak || d.keep || d.bunker); }
/** What creature u goes for next: a Spitter the guns, the others the drills, then the guns, then the rest; the colony they came for before any other. */
function ucAim(u) {
  const sp = !!BOTS[u.type].spit, foe = S.uc.foe; let best = null, bd = Infinity;
  for (const b of S.buildings) {
    if (b.y < S.uc.y0 || !ucWants(b) || BDEFS[b.type].barrier || u.task.no === b.id) continue;
    const gun = ucGun(b), drill = UC.drills.includes(b.type), d = Math.sqrt(dist2(b.x + 0.5, b.y + 0.5, u.x, u.y)) + (sp ? (gun ? 0 : 14) : drill ? 0 : gun ? 5 : 14) + (b.owner === foe ? 0 : 12);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
/** One of them, one step (updateCritter): out along the root, then at what it came for. It never gives up; when the time is over it sinks back into the ground. */
function ucStep(u, dt) {
  const q = S.uc, bt = BOTS[u.type];
  if (!u.task || u.task.type !== 'uc') { u.task = { type: 'uc', k: 0, b: 0, n: 0 }; u.path = null; }
  const t = u.task;
  u.cd -= dt; u.scanT -= dt; u.moved = 0; u.fought = 0;
  if (bt.spit) { u.poseT = (u.poseT || 0) + dt; u.charge = Math.min(1, (u.charge || 0) + MURMUR.forms.spitter.regen * dt); }
  if (!q || q.ph !== 'wake') { u.path = null; u.fight = 0; t.sink = (t.sink || 0) + dt; if (t.sink > 1) { addFx('dust', u.x, u.y, { r: 0.8 }); despawnCritter(u); } return; }
  // A robot in its way (a Brute only bothers with one right by it; a Spitter with none).
  let foe = u.fight ? getE(u.fight) : null;
  if (foe && (foe.dead || foe.inside || aloft(foe) || dist2(foe.x, foe.y, u.x, u.y) > (bt.smash ? 5 : 30))) foe = null;
  if (!foe) {
    u.fight = 0;
    if (u.scanT <= 0) {
      u.scanT = 0.4;
      foe = bt.spit ? null : wildPrey(u.x, u.y, bt.smash ? 1.8 : 4.5, S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))], (v) => !aloft(v) && !(v.id === u.ignoreFoe && S.time < u.ignoreUntil));
      if (foe) u.fight = foe.id;
    }
  }
  if (foe) {
    if (dist(u.x, u.y, foe.x, foe.y) <= 0.75) { u.path = null; if (u.cd <= 0) critterBite(u, foe); }
    else if (!moveDirect(u, foe.x, foe.y, dt) && travel(u, Math.floor(foe.x), Math.floor(foe.y), dt) === null) { u.fight = 0; u.ignoreFoe = foe.id; u.ignoreUntil = S.time + 5; }
    return;
  }
  // What it came for.
  let g = t.b ? getE(t.b) : null;
  if (g && !ucWants(g)) g = null;
  t.n -= dt;
  if (!g && t.n <= 0) { t.n = 0.5; g = ucAim(u); if (!g && t.no) { t.no = 0; g = ucAim(u); } }
  t.b = g ? g.id : 0;
  const R = ucRoad(q.root), d2 = g ? dist2(u.x, u.y, g.x + 0.5, g.y + 0.5) : Infinity;
  if (t.k < R.length && d2 > 81) { // (still on its way out along the root)
    const [x, y] = R[t.k];
    if (dist2(u.x, u.y, x + 0.5, y + 0.5) < 2.3 || travel(u, x, y, dt) === null) { t.k++; u.path = null; }
    return;
  }
  if (!g) { u.path = null; return; }
  if (bt.spit && d2 <= sq(MURMUR.forms.spitter.range) && !(S.ug && ugRock(u.x, u.y, g.x + 0.5, g.y + 0.5))) {
    const F = MURMUR.forms.spitter;
    u.path = null; u.fx = g.x + 0.5; u.fy = g.y + 0.5; u.face = datan2(u.fy - u.y, u.fx - u.x); murmurPose(u, 'spit');
    if (u.cd <= 0 && u.charge >= F.cost) {
      u.cd = F.every; u.charge -= F.cost; u.fought = 1;
      addFx('spit', u.x, u.y, { tx: u.fx, ty: u.fy }); addFx('spitHit', u.fx, u.fy);
      const was = g.armor; murmurSpitHit(g); if (!g.dead) ucBeaten(g, was);
    }
    return;
  }
  if (!bt.spit && d2 <= 1.7) {
    u.path = null;
    if (u.cd <= 0) { const was = g.armor; critterBite(u, g); if (!g.dead) ucBeaten(g, was); }
    return;
  }
  if (bt.spit) murmurPose(u, 'walk');
  if (travel(u, g.x, g.y, dt) !== null) return;
  // Walled off: through the nearest Wall or Gate; with none, something else.
  u.path = null; t.n = 0.5;
  let w = null, bd = Infinity;
  if (!BDEFS[g.type].barrier) for (const b of S.buildings) if (b.y >= S.uc.y0 && !b.dead && BDEFS[b.type].barrier && b.owner >= 0) { const d = dist2(b.x + 0.5, b.y + 0.5, u.x, u.y); if (d < bd) { bd = d; w = b; } }
  if (w) t.b = w.id; else { t.no = g.id; t.b = 0; }
}
/** After a blow (its armor `was` this much before): a drill down to its last armor stops; a charge crawls over a gun (both until they are mended: ucBroken, ucMute). */
function ucBeaten(b, was) { if (b.armor > 1 || !b.built) return; if (UC.drills.includes(b.type)) { if (was > 1) ucStill(b); } else if (ucGun(b)) b.shortT = Math.max(b.shortT || 0, S.time + UC.mute); }

/* ------------------------------------------------------------------ with the Murmur off: the roof */

/** Where rock comes down at time `at`: on or right by each drill at work (one rock for drills close together), and in two places more. */
function ucRocks(work, at) {
  const q = S.uc, L = ucLay(), out = [], open = (x, y) => inMap(x, y) && ucAt(tIdx(x, y)) && S.terrain[tIdx(x, y)] === T_GROUND, f = (n, m) => hash2(n, m, S.seed ^ (q.wakes * 7919 + 31));
  for (const b of work) {
    if (out.some((r) => dist2(r.x, r.y, b.x, b.y) <= TREMOR.r * TREMOR.r)) continue;
    let x = b.x, y = b.y; for (let k = 0; k < 6; k++) { const i = b.x + Math.floor(f(b.id, k) * 3) - 1, j = b.y + Math.floor(f(k, b.id) * 3) - 1; if (open(i, j)) { x = i; y = j; break; } }
    out.push({ x, y, at });
  }
  for (let k = 0, n = 0; k < 40 && n < 2; k++) { const x = q.x0 + Math.floor(f(k, 901) * L.w), y = q.y0 + Math.floor(f(k, 907) * L.h); if (open(x, y) && !out.some((r) => r.x === x && r.y === y)) { out.push({ x, y, at }); n++; } }
  return out;
}

/* ------------------------------------------------------------------ what the screen may ask (they only read) */

/** Colony p stops (`on`) or starts all its drills there (ORDERS.ucHush). '' or why not. */
function ucHushOrder(p, on) {
  if (!S.uc || !S.uc.open) return `Nobody has a way down to ${ucThe()}.`;
  const l = ucDrills(p); if (!l.length) return `You have no drills in ${ucThe()}.`;
  for (const b of l) setPaused(b, !!on);
  return '';
}
/** Colony p's Outposts down there that no road joins to its base, nor to a Rail Station of its down there: the nearest to tile t first, twelve at most. */
function ucBare(p, t) {
  const l = ucHeld(p).filter((b) => b.type === 'outpost' && !onHomeNet(b)), W = S.W; if (!l.length) return l;
  const st = ucHeld(p).filter((b) => b.built && BDEFS[b.type].station && !BDEFS[b.type].terminal), d = (b) => dist2(b.x, b.y, t % W, (t / W) | 0);
  return l.filter((b) => !st.some((s) => roadLinked(s, b))).sort((a, b) => d(a) - d(b) || a.id - b.id).slice(0, 12);
}
/**
 * The road from the foot of way `id` (S.tunnels) up to colony p's own roads, as Lay road on a building down there would lay it, and on to the Outposts of its
 * down there that have none (ucBare): { why, list: the tiles, goods, pending: tiles of it planned already, up: the way up itself has its road, laid or planned,
 * posts: how many Outposts still want tiles of it }. An empty list with none pending: it runs through already.
 */
function ucRoadPlan(p, id) {
  const T = ucWays().find((o) => o.id === id), R = { why: '', list: [], goods: {}, pending: 0, up: false, posts: 0 }; if (!T) return { ...R, why: 'That way down is gone.' };
  const W = S.W, t = T.p[1], ask = roadAsk(), l = roadRouteTo(p, { id: 0, owner: p, type: 'outpost', built: true, x: t % W, y: (t / W) | 0 }, false, false, ask);
  if (!l) return { ...R, why: ucRoadWhy(p, T) };
  R.up = !l.length;
  const on = new Set(l), wait = new Set(l.planned), last = l[l.length - 1], ends = []; for (const b of ucBare(p, t)) {
    if (!ends.length && last !== t) on.delete(on.has(t) ? last : -1); // (the tile before the foot, where a road of its own would begin: this one goes on to the Outpost)
    const m = roadRouteTo(p, b, false, false, ask, (u) => u === t || on.has(u)); if (!m) { if (!ends.length && last !== undefined) on.add(last); continue; }
    ends.push(b); if (m.some((u) => !on.has(u))) R.posts++; for (const u of m) on.add(u); for (const u of m.planned) wait.add(u);
  }
  R.list = [...on]; R.pending = wait.size;
  for (const u of R.list) { const c = roadTileCost(u, p); for (const g in c) R.goods[g] = (R.goods[g] || 0) + c[g]; }
  return R;
}
/** Why no road of colony p's gets down to the foot of way T, and what to do about it: its tunnel into the cave the way starts in, as it is now. */
function ucRoadWhy(p, T) {
  const C = ugCaveAt(T.p[0]), mine = (S.tunnels || []).filter((o) => o.o === p && !o.nat && o.op && [o.p[0], o.p[o.p.length - 1]].some((t) => ugRow((t / S.W) | 0) && ugCaveAt(t) === C)), no = 'No road can reach it yet: ';
  if (!mine.length) return `${no}bore a tunnel into the cave above first, then lay road through it.`;
  if (mine.some((o) => tunOpen(o) && tunRoad(o))) return `${no}your tunnel has road, but it does not join your Command Base to the way down. Lay road from both portals. Build an Outpost where the ground is not yours.`;
  if (mine.some(tunOpen)) return `${no}lay road through your tunnel into the cave above first (click its portal).`;
  return mine.some((o) => !(o.cv && o.cv.length)) ? 'No road can reach it: a portal of your tunnel into the cave above is gone. Build a new Tunnel Portal on that closed end (Build, Move), then lay road through it.'
    : 'No road can reach it: your tunnel into the cave above has caved in. Click its portal to see how it is being cleared.';
}
/** ... and lays it (ORDERS.ucRoad): { laid, why }. */
function ucRoadOrder(p, id) {
  const P = ucRoadPlan(p, id); let laid = 0, why = P.why;
  for (const t of P.list) { why = buildRoad(p, t % S.W, (t / S.W) | 0); if (why) break; laid++; }
  return { laid, why };
}
/** Colony p has everything it has down there mended (ORDERS.ucMend), the drills first, as far as its Cement goes: { why, n: buildings, cost, left: still hurt for want of Cement }. */
function ucMendOrder(p) {
  const R = { why: '', n: 0, cost: 0, left: 0 };
  if (!S.uc || !S.uc.open) return { ...R, why: `Nobody has a way down to ${ucThe()}.` };
  const l = ucHurt(p).l; if (!l.length) return { ...R, why: `Nothing of yours in ${ucThe()} needs repairs.` };
  for (const b of l) { const c = repairCost(b), w = requestRepair(p, b); if (w) { R.left++; if (!R.why) R.why = w; } else { R.n++; R.cost += c; } }
  if (R.n) R.why = '';
  return R;
}
/** Colony p's dig: { pct, left: seconds, st, why }, or null. */
function ucDigOf(p) { const d = S && S.uc && S.uc.heard[p] ? ucDigBy(p) : null; return d ? { pct: Math.min(100, Math.floor((100 * d.w) / ucDigSecs())), left: Math.max(0, Math.ceil(ucDigSecs() - d.w)), st: d.st, why: d.why || '' } : null; }
/**
 * What colony p sees of it: { known: 0 no, 1 yes, off: the Murmur are off, stir, drills: at work, everyone's, mine: p's own standing there, free: how many never
 * wake them, eta: seconds until they wake at this pace (-1: never), stopped: all of p's are stopped, ph, left: seconds left of it (0: until something
 * changes), root, dir: where the root they take runs, foe, ways: the ways down, there: p has a building or a robot down there, held: buildings, rest: some of
 * its drills are stopped, broken, still, mend: how many of its buildings are down to their last armor, the drills among them, and the Cement to mend it all }.
 */
function ucView(p) {
  const q = S.uc, c = ucCave();
  if (!c || ugKnows(p, c) < 2) return { known: 0, off: !wildOn(), stir: 0, drills: 0, mine: 0, free: UC.free, eta: -1, stopped: false, ph: 'calm', left: 0, root: -1, dir: '', foe: -1, ways: 0, there: false, held: 0, rest: false, broken: 0, still: 0, mend: 0 };
  const l = ucDrills(), own = l.filter((b) => b.owner === p), H = ucHurt(p), n = l.filter(ucWorks).length, per = n * UC.add - UC.fall;
  return { known: 1, off: !wildOn(), stir: q.stir, drills: n, mine: own.length, free: UC.free, eta: per > 0 && (q.ph === 'calm' || q.ph === 'loud') ? Math.ceil(((100 - q.stir) / per) * 60) : -1, stopped: own.length > 0 && own.every((b) => b.paused), ph: q.ph, left: q.phT ? Math.max(0, q.phT - S.time) : 0, root: q.root, dir: q.root >= 0 ? ucDir(q.root) : '', foe: q.foe, ways: q.nw, there: ucThere(p), held: ucHeld(p).length, rest: own.some((b) => b.paused), broken: H.broken, still: H.still, mend: H.cost };
}
let _ucSeen = { of: null, tick: -1, l: null }; // (let go in tickForget, js/sim.js)
/** Has colony p, or an ally of its, seen tile t of the cavern? (Any tile that isn't the cavern's: yes.) */
function ucSaw(p, t) {
  const q = S.uc, x = t % S.W, y = (t / S.W) | 0; if (!q || !q.open || y < q.y0) return true;
  if (!q.seen && (_ucSeen.of !== q || _ucSeen.tick !== S.tick)) _ucSeen = { of: q, tick: S.tick, l: ucSight() }; // (an older save, its first half second: as it will be; for the screen alone, a rule asks for q.seen itself)
  const K = ucBlocks(S.W, ugTop()), a = Math.floor((x - q.x0) / UC.block), n = Math.floor((y - q.y0) / UC.block) * K.w + a; if (a < 0 || a >= K.w) return false;
  return (q.seen || _ucSeen.l).some((l, o) => ((l[n >> 5] >> (n & 31)) & 1) === 1 && !foes(p, o));
}
/** How loud colony p hears the hum, 0 to 1: faint through a cave's floor, 0 in the silence before they come. */
function ucHum(p) {
  if (!S || !S.ug || !wildOn()) return 0;
  const q = S.uc, c = ucCave();
  if (!c || ugKnows(p, c) < 3) return S.ug.c.some((o) => !o.deep && ugKnows(p, o) >= 3) ? (q && q.heard[p] ? 0.12 : 0.08) : 0;
  return q.ph === 'hush' || q.ph === 'wake' ? 0 : 0.15 + (0.85 * q.stir) / 100;
}

/* ------------------------------------------------------------------ saves and hashes */

/**
 * This file's code and numbers, as text: part of the game's version (gameVersion, js/net.js), so that devices whose
 * Underway differs refuse to pair. All of its functions, by name (those of js/deep-ui.js, ucx..., are screens only).
 */
function ucVersion() {
  const all = Object.getOwnPropertyNames(globalThis).filter((n) => /^uc[A-Z]/.test(n) && typeof globalThis[n] === 'function').sort();
  return all.map((n) => String(globalThis[n])).join('|') + JSON.stringify([UC, SHAKER, CORE_AI]) + [aiCore, aiCorePick, aiCoreBand, aiCoreWant, aiCoreHome, coreFetch, coreHaul, updateCoreWorks].map(String).join('|');
}
/** Its part of hashState. */
function ucHash(int, num) {
  const q = S.uc, ph = ['calm', 'loud', 'hush', 'wake', 'rest'];
  for (const v of [q.v, q.n, q.x0, q.y0, q.open, q.cid, q.nw, q.due, ph.indexOf(q.ph), q.root, q.foe, q.wakes, q.rocks.length, q.digs.length]) int(v);
  num(q.stir); num(q.phT); if (q.least) num(q.least);
  for (const v of q.heard) int(v);
  for (const v of q.by) num(v);
  for (const v of q.up || []) int(v);
  for (const l of q.seen || []) for (const v of l) int(v);
  for (const r of q.rocks) { int(r.x); int(r.y); num(r.at); }
  for (const d of q.digs) { int(d.id); int(d.o); int(d.u); int(d.f); num(d.w); int(d.pd); int(['dig', 'wait', 'stop'].indexOf(d.st)); }
  if (q.cores) { int(-105); int(q.coreN || 0); for (const c of q.cores) { int(c.id); num(c.x); num(c.y); int(c.u); int(c.on); int(c.o); } }
  for (const b of S.buildings) if (b.core || b.type === 'coreworks') { int(-110); int(b.id); int(b.core || 0); num(b.timer || 0); }
  for (const u of S.bots) if (u.deep && !u.dead && u.task) { int(u.id); int(u.task.k || 0); int(u.task.b || 0); }
}
/** Is what a save holds of it (o.uc, the great cave in o.ug.c, its ways, its creatures) what this game can run? (ugCheckSave) */
function ucCheckSave(o) {
  const q = o.uc, int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, fin = Number.isFinite, np = o.players.length, G = o.ug, deep = G.c.filter((c) => c.deep != null), W = o.W;
  const T = (Array.isArray(o.tunnels) ? o.tunnels : []).filter((v) => v && (v.deep != null || v.len != null)), B = (Array.isArray(o.bots) ? o.bots : []).filter((u) => u && (u.deep != null || (u.task && (u.task.type === 'uc' || u.task.type === 'ucdig'))));
  if (q == null) return !deep.length && !T.length && !B.length;
  if (typeof q !== 'object' || Array.isArray(q) || q.v !== UC.v || !int(q.n, 1, 4) || !int(q.open, 0, 1)) return false;
  const z = ucSize(W, o.H), top = q.y0 - UC.pad;
  if (q.x0 !== (W - z.w) >> 1 || !int(q.y0, o.H, 1200) || (q.open ? G.rows !== q.y0 + z.h : G.rows !== top)) return false;
  for (const k of ['heard', 'by']) if (!Array.isArray(q[k]) || q[k].length !== np || !q[k].every((v) => fin(v) && v >= 0)) return false;
  if (!['calm', 'loud', 'hush', 'wake', 'rest'].includes(q.ph) || !fin(q.phT) || !(fin(q.stir) && q.stir >= 0 && q.stir <= 100) || (q.least != null && !(fin(q.least) && q.least > 0 && q.least <= 100)) || !int(q.root, -1, 7) || !int(q.foe, -1, np - 1) || !int(q.wakes, 0, 1e6) || !int(q.nw, 0, 64) || !int(q.due, 0, 1e6)) return false;
  if ((q.ph === 'hush' || q.ph === 'wake') && !(q.root >= 0 || (q.ph === 'hush' && Array.isArray(q.rocks) && q.rocks.length))) return false;
  if (q.up != null && !(Array.isArray(q.up) && q.up.length === 3 && q.up.every((v) => int(v, 0, 1000)))) return false;
  if (q.ti != null && !(q.open && Array.isArray(q.ti) && q.ti.length <= 64 && q.ti.every((t) => int(t, W * q.y0, W * G.rows - 1)))) return false;
  if (q.or != null && !(q.open && Array.isArray(q.or) && q.or.length <= 256 && q.or.every((t) => int(t, W * q.y0, W * G.rows - 1)))) return false;
  if (q.seen != null && !(q.open && Array.isArray(q.seen) && q.seen.length === np && q.seen.every((l) => Array.isArray(l) && l.length === ucBlocks(W, o.H).n && l.every((v) => int(v, -2147483648, 2147483647))))) return false;
  if (!Array.isArray(q.rocks) || q.rocks.length > 500 || !q.rocks.every((r) => r && int(r.x, 1, W - 2) && int(r.y, q.y0, G.rows - 2) && fin(r.at))) return false;
  if (!Array.isArray(q.digs) || q.digs.length > np || !q.digs.every((d) => d && int(d.id, 1, 1e6) && int(d.o, 0, np - 1) && Number.isSafeInteger(d.u) && int(d.f, W * o.H, W * (q.open ? top : G.rows) - 1) && fin(d.w) && d.w >= 0 && d.w <= UC.digSecs && int(d.pd, 0, UC.digSecs / UC.digStep) && ['dig', 'wait', 'stop'].includes(d.st) && typeof d.why === 'string')) return false;
  if (q.cores != null && !(Array.isArray(q.cores) && q.cores.length <= SHAKER.cores && q.cores.every((c) => c && int(c.id, 1, 1e6) && fin(c.x) && fin(c.y) && c.x >= 0 && c.y >= 0 && c.x < W && c.y < G.rows && Number.isSafeInteger(c.u) && c.u >= 0 && int(c.on, 0, 1) && int(c.o, -1, np - 1)) && int(q.coreN, 0, 1e6))) return false;
  if ((Array.isArray(o.buildings) ? o.buildings : []).some((b) => b && b.core != null && !(b.type === 'coreworks' && (b.core === 0 || b.core === 1)))) return false;
  if (new Set(q.digs.map((d) => d.o)).size !== q.digs.length) return false;
  if (q.open ? !(deep.length === 1 && deep[0].deep === 1 && deep[0].id === q.cid) : deep.length || q.cid) return false;
  if (!T.every((v) => v.deep === 1 && v.nat === 1 && v.len === UC.len && q.open && int(v.by, 0, np - 1) && Array.isArray(v.p) && v.p.length === 2 && v.p.every(Number.isInteger) && v.p[0] >= W * o.H && v.p[0] < W * top && v.p[1] >= W * q.y0) || T.length !== q.nw) return false;
  return B.every((u) => (u.deep == null || (u.deep === 1 && q.open)) && (!u.task || (u.task.type === 'uc' ? u.deep === 1 && int(u.task.k, 0, 1e4) && Number.isSafeInteger(u.task.b) && fin(u.task.n) && (u.task.no == null || Number.isSafeInteger(u.task.no)) && (u.task.sink == null || fin(u.task.sink)) : u.task.type !== 'ucdig' || int(u.task.id, 1, 1e6))));
}

/* ------------------------------------------------------------------ the Harrow's core and the Earthshaker (the owner, Dec 31 2026)
 *
 * A Harrow killed in the Underway leaves its core where it fell (S.uc.cores: coreFall). A Freight Truck fetches it (coreFetch; task
 * { type: 'core', id, on: 1 with it aboard }: coreHaul), off the road where it must, and slower with it aboard. A truck lost, or sent elsewhere, leaves it where it was,
 * and anybody may take it. It goes to its owner's Core Works, or with none waiting, beside their Command Base; an empty Core Works fetches one that
 * lies on its owner's land by itself. With a core in (b.core), it takes SHAKER.parts, works for SHAKER.secs (b.timer), and an Earthshaker walks out.
 *
 * The Earthshaker (BOTS.earthshaker, SHAKER) is one of the giants (`jugg`: js/juggernaut.js, whose limits, turning, repairs and going home it shares), with
 * no gun: jugAct hands over to shkAct. Its state is the Ironback's u.j: h its heading, g s until its next blow, s0 s until its next slam, s1 s into
 * one (0: none), s2 1 once it has struck, s3 how many it has done, f what it last hit (id), gt when, b and bt a building it was told to break.
 */

/** Are there Harrows' cores to be had in this game: a way down open and the Murmur on, or one has been about already? */
function coreOpen() { return !!(S && S.uc && warOn() && ((S.uc.open && wildOn()) || S.uc.cores)); }
/** A core comes to lie at (x, y). True if it does. */
function coreFall(x, y) {
  const q = S.uc; if (!q) return false;
  const l = q.cores || (q.cores = []); if (l.length >= SHAKER.cores) return false;
  q.coreN = (q.coreN || 0) + 1;
  l.push({ id: q.coreN, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, u: 0, on: 0, o: -1 }); return true;
}
/** Core Works b goes, or is taken down: the core in it lies there. */
function coreSpill(b) { if (!b.core) return; const c = bCentre(b); b.core = 0; coreFall(c.x, c.y); }
function coreById(id) { return (S.uc && S.uc.cores && S.uc.cores.find((c) => c.id === id)) || null; }
/** Core c's truck, if one is still at it. */
function coreTruck(c) { const u = c.u ? getE(c.u) : null; return u && !u.dead && u.task && u.task.type === 'core' && u.task.id === c.id ? u : null; }
/** Player p's Core Works that waits for a core, one with none on its way first. */
function coreHall(p, but) {
  const l = S.buildings.filter((b) => !b.dead && b.built && b.owner === p && b.type === 'coreworks' && !b.core && !b.paused);
  return l.find((b) => !S.bots.some((u) => u !== but && !u.dead && u.task && u.task.type === 'core' && u.task.to === b.id)) || null;
}
/** May Freight Truck u go for a core now? '' or why not. */
function coreTruckWhy(u) {
  if (!u || u.dead || u.type !== 'truck') return 'Only a Freight Truck can carry it.';
  if (u.dropping || u.ride >= 0 || u.trr || recycling(u)) return 'That Freight Truck is busy.';
  if (cargoCount(u)) return 'That Freight Truck has goods aboard. Send one that is empty.';
  return '';
}
/** Player p sends truck uid (0: the nearest free one that can get there) for core id: { why } or { u }. */
function coreFetch(p, id, uid) {
  const c = coreById(id); if (!c) return { why: 'That core is gone.' };
  const now = coreTruck(c);
  if (now && now.owner === p && (c.on || !uid || uid === now.id)) return { why: c.on ? 'Your truck has it aboard already.' : 'A truck is on its way for it already.' };
  if (now && c.on) return { why: `${playerName(now.owner, true)} has it on a truck. Destroy the truck and it drops the core.` };
  let l;
  if (uid) { const u = getE(uid), why = u && u.owner === p ? coreTruckWhy(u) : 'That truck is gone.'; if (why) return { why }; l = [u]; }
  else {
    l = S.bots.filter((u) => !u.dead && u.owner === p && u.type === 'truck' && !coreTruckWhy(u) && !(u.task && u.task.type === 'core'));
    if (!l.length) return { why: S.bots.some((u) => !u.dead && u.owner === p && u.type === 'truck') ? 'All your Freight Trucks are busy. Try again in a moment, or select one and right-click the core.' : 'You need a Freight Truck: order one at a Bot Foundry.' };
    const cost = (u) => ugD(u.x, u.y, c.x, c.y) + (u.task && u.task.type !== 'home' ? 40 : 0) + ((u.bat ?? 100) < 40 ? 60 : 0);
    l = l.map((u) => [cost(u), u]).sort((a, b) => a[0] - b[0] || a[1].id - b[1].id).slice(0, 3).map((e) => e[1]);
  }
  for (const u of l) if (coreGo(u, c)) return { u: u.id };
  return { why: 'No way there for a Freight Truck.' };
}
/** Truck u sets off for core c. False: it can't get there (it goes on with what it did). */
function coreGo(u, c) {
  const was = u.task, path = u.path, pi = u.pi, goal = u.goal; u.task = { type: 'core', id: c.id, on: 0, to: 0 };
  const ok = goTo(u, Math.floor(c.x), Math.floor(c.y)), way = u.path, k = u.pi, g = u.goal;
  u.task = was; u.path = path; u.pi = pi; u.goal = goal; if (!ok) return false;
  if (u.owner >= 0 && c.u && c.u !== u.id) { const v = coreTruck(c); if (v && v.owner === u.owner) { v.task = null; v.path = null; } }
  cancelTask(u); exitBuilding(u); u.allyRun = 0; delete u.allyRun;
  u.task = { type: 'core', id: c.id, on: 0, to: 0 }; u.path = way; u.pi = k; u.goal = g; u.shyUntil = 0; c.u = u.id; c.o = u.owner; c.on = 0; return true;
}
/** With the core aboard: on to an empty Core Works, or the Command Base. False: no way. */
function coreHome(u, t) {
  const h = coreHall(u.owner, u), L = getE(S.players[u.owner].lander);
  for (const b of [h, L]) if (b && !b.dead && goTo(u, b.x, b.y)) { t.to = b.id; return true; }
  return false;
}
/** Truck u at it (updateWorker). */
function coreHaul(u, t, dt) {
  const c = coreById(t.id);
  if (!c || (c.u && c.u !== u.id && coreTruck(c) && (c.on || coreTruck(c).owner === u.owner))) { u.task = null; u.path = null; return; }
  if (!t.on) {
    c.u = c.u || u.id;
    if (dist2(u.x, u.y, c.x, c.y) <= 1.5 || !u.path) {
      if (dist2(u.x, u.y, c.x, c.y) > 6) { if (S.tick % 30 === u.id % 30 && !goTo(u, Math.floor(c.x), Math.floor(c.y))) { u.task = null; c.u = 0; postMsg(u.owner, 'Your truck can\'t get to the core.', Math.floor(c.x), Math.floor(c.y), 'warn'); } return; }
      u.path = null; u.vel = 0; t.on = 1; c.on = 1; c.u = u.id; c.o = u.owner;
      sfx('harrowslam', u.x, u.y);
      postMsg(u.owner, 'Your truck has the core aboard and is bringing it home. Guard it: if the truck is destroyed, anyone can take the core.', Math.floor(u.x), Math.floor(u.y), 'good');
      return;
    }
    if (moveAlong(u, dt)) u.path = null;
    return;
  }
  if (!u.under && !u.tnI) { c.x = Math.round(u.x * 100) / 100; c.y = Math.round(u.y * 100) / 100; }
  const b = t.to ? getE(t.to) : null;
  if (!b || b.dead || b.owner !== u.owner || (b.type === 'coreworks' && (b.core || !b.built)) || !u.path) {
    if (b && !b.dead && b.owner === u.owner && footDist(b, u.x, u.y) <= 1.6 && !(b.type === 'coreworks' && b.core)) { coreThere(u, t, c, b); return; }
    if (S.tick % 30 === u.id % 30 && !coreHome(u, t) && S.tick % 900 === u.id % 900) postMsg(u.owner, 'The truck with the core finds no way home. Lay a road or clear the way for it.', Math.floor(u.x), Math.floor(u.y), 'warn');
    return;
  }
  if (moveAlong(u, dt) || footDist(b, u.x, u.y) <= 1.2) coreThere(u, t, c, b);
}
/** It is there: into the Core Works, or on the ground by the Command Base. */
function coreThere(u, t, c, b) {
  u.task = null; u.path = null; c.u = 0; c.on = 0;
  if (b.type === 'coreworks') {
    b.core = 1; S.uc.cores.splice(S.uc.cores.indexOf(c), 1);
    postMsg(u.owner, `The core is in your Core Works. It needs ${SHAKER.parts.alloy} Alloy and ${SHAKER.parts.chip} Chips now.`, b.x, b.y, 'good');
    return;
  }
  const free = (i, j) => { const n = inMap(i, j) ? tIdx(i, j) : -1; return n >= 0 && !S.bAt[n] && !S.road[n] && !(S.rail && S.rail[n]) && !S.res[n] && walkable(n) && !S.uc.cores.some((o) => o !== c && dist2(o.x, o.y, i + 0.5, j + 0.5) < 1); };
  let best = null, bd = Infinity;
  for (let dj = -5; dj <= 5; dj++) for (let di = -5; di <= 5; di++) { const i = b.x + di, j = b.y + dj, d = dist2(i + 0.5, j + 0.5, u.x, u.y); if (d < bd && free(i, j)) { bd = d; best = [i + 0.5, j + 0.5]; } }
  if (best) { c.x = best[0]; c.y = best[1]; }
  postMsg(u.owner, S.buildings.some((o) => !o.dead && o.owner === u.owner && o.type === 'coreworks') ? 'The core is by your Command Base. Your Core Works fetches it when it is empty.' : 'The core is by your Command Base. Build a Core Works (Defend tab) to turn it into an Earthshaker.', Math.floor(c.x), Math.floor(c.y), 'good');
}
/** Each step with cores about: one whose truck is lost, or was sent elsewhere, lies where it was. */
function coreTick() {
  for (const c of S.uc.cores) {
    if (!c.u || coreTruck(c)) continue;
    const u = getE(c.u), p = c.o, on = c.on, alive = !!u && !u.dead; c.u = 0; c.on = 0;
    if (!on) continue;
    for (const P of S.players) {
      if (P.absent || P.out || isWild(P.id) || (P.id !== p && alive)) continue;
      postMsg(P.id, P.id !== p ? 'A truck has dropped a Harrow\'s core. Any Freight Truck can take it.' : alive ? 'Your truck put the core down. Click the core to send a truck for it.' : 'Your truck with the core is destroyed, and the core lies there. Send another one before a rival does.', Math.floor(c.x), Math.floor(c.y), P.id === p ? 'bad' : 'warn');
    }
  }
}

/**
 * Rivals and cores (Commander and up; the owner, Dec 31 2026). One that knows of a core goes for it (aiCore, every CORE_AI.every s): it sends a
 * band after a foe's truck that carries one, stands by the core where the truck fell, and sends a Freight Truck of its own for a core that lies
 * free; the band walks beside it. It knows what a person in its place would: a truck it can see (fog), a cave it knows, a core that was dropped
 * (everyone is told). It digs no way down and hunts no Harrow. With a core home it builds a Core Works (aiCoreWant: a plan entry, aiThink), gives it
 * its Alloy and Chips first while it isn't losing, and makes room under the robot limit; its Earthshaker marches as its Ironbacks do. Never in a mission.
 * P.cor: look when it last looked, r its band's flag, c the core that is for, t when it gives up, no when it may try again to send a truck, room when it last made room.
 */
const CORE_AI = { every: 2, near: 9, least: 4, most: 16, keep: 2, far: 24, ahead: 1.5, wait: 15, room: 20 };
function aiCoreOn(p) { return !!(S.uc && S.uc.cores) && !S.mission && warOn() && aiRides(p); }
/** Does rival p want a Core Works put up now? Once it has a core of its own at home, or on the way. */
function aiCoreWant(p, me) {
  if (!aiCoreOn(p) || me.some((b) => b.type === 'coreworks') || !me.some((b) => b.type === 'foundry' && b.built) || !aiLabCalm(p) || shkCount(p) >= SHAKER.most) return false;
  return S.uc.cores.some((c) => { const u = coreTruck(c); return u ? c.on && u.owner === p : aiCoreHome(p, c); });
}
/** Does core c lie on p's own land on the surface? Its Core Works sends for it by itself then. */
function aiCoreHome(p, c) { return !ugRow(Math.floor(c.y)) && S.owner[tIdx(Math.floor(c.x), Math.floor(c.y))] === p; }
/** The core rival p goes for: one on its own truck, else the nearest to its Command Base that it knows of, out of reach of its foes' guns. */
function aiCorePick(p, L) {
  let best = null, bd = Infinity;
  for (const c of S.uc.cores) {
    const u = coreTruck(c), t = tIdx(Math.floor(c.x), Math.floor(c.y));
    if (u && u.owner === p) return c;
    if (u && c.on && (!foes(u.owner, p) || isWild(u.owner) || u.under || u.tnI || !fogKnows(p, u))) continue;
    if (!(u && c.on) && aiCoreHome(p, c)) continue;
    if (ugHides(p, t) || gunCovers(p, t)) continue;
    const d = dist(c.x, c.y, L.x, L.y); if (d < bd) { bd = d; best = c; }
  }
  return best;
}
/** Rival p sends a band for core c: after truck u that has it, or to where it lies. Only one that can win there and still keep some at home. */
function aiCoreBand(p, c, u, A, L) {
  const P = S.players[p], i = Math.floor(c.x), j = Math.floor(c.y);
  if (P.stormOn || P.homeCall > S.time || P.homeFirst > S.time || !walkable(tIdx(i, j))) return;
  const need = Math.max(CORE_AI.least, Math.ceil(agFoesNear(p, c.x, c.y, CORE_AI.near) * 1.3) + 2);
  if (need > CORE_AI.most || rallyAvailable(p, i, j, true) < need + CORE_AI.keep) return;
  if (u) { // (a truck nearly home is let go: from its nearest fort a band must be there before that)
    const H = getE(S.players[u.owner].lander); let d = Infinity;
    for (const b of S.buildings) if (!b.dead && b.built && b.owner === p && BDEFS[b.type].mil && armedIn(b)) d = Math.min(d, dist(b.x, b.y, u.x, u.y));
    if (d > (H ? dist(H.x, H.y, u.x, u.y) : 0) * CORE_AI.ahead) return;
  }
  if (aiRouteHot(p, i, j)) return;
  const { sent, rally } = sendToRally(p, i, j, need, true, true);
  if (!sent) return;
  rally.core = c.id; if (u) rally.follow = u.id;
  A.r = rally.id; A.c = c.id; A.t = S.time + 60 + 3 * dist(i, j, L.x, L.y);
}
function aiCore(p, me, L, busy) {
  if (!aiCoreOn(p) || !L || L.dead) return;
  const P = S.players[p], A = P.cor || (P.cor = { look: -99, r: 0, c: 0, t: 0, no: 0, room: -99 });
  if (S.time - A.look < CORE_AI.every) return;
  A.look = S.time;
  for (const b of me) if (b.type === 'coreworks' && b.built && b.core) {
    if (aiLabCalm(p)) b.prio = 'high'; else delete b.prio;
    const over = botCount(p) + SHAKER.places - botCap(p);
    if (over > 0 && !(b.timer > 0) && shkCount(p) < SHAKER.most && S.time - A.room > CORE_AI.room && Object.keys(SHAKER.parts).every((g) => (b.stock[g] || 0) >= SHAKER.parts[g])) { A.room = S.time; recycleSpare(p, 'warbot', 0, over); }
  }
  let r = A.r ? rallyById(A.r) : null;
  const c = aiCorePick(p, L);
  if (A.r && (!r || !c || c.id !== A.c || S.time > A.t || !rallyMembers(A.r).length)) { if (r) recallRally(r.id); A.r = 0; r = null; }
  if (!c || busy) return;
  const u = coreTruck(c), i = Math.floor(c.x), j = Math.floor(c.y);
  if (u && u.owner !== p && c.on) { if (r) r.follow = u.id; else aiCoreBand(p, c, u, A, L); return; }
  if (r) { r.follow = 0; const at = u && c.on ? [Math.floor(u.x), Math.floor(u.y)] : [i, j]; if (walkable(tIdx(at[0], at[1]))) { r.x = at[0] + 0.5; r.y = at[1] + 0.5; } }
  if (u && u.owner === p) { if (!r && dist(c.x, c.y, L.x, L.y) > CORE_AI.far) aiCoreBand(p, c, null, A, L); return; }
  if (agFoesNear(p, c.x, c.y, CORE_AI.near)) { if (!r) aiCoreBand(p, c, null, A, L); return; }
  if (S.time >= (A.no || 0) && coreFetch(p, c.id, 0).why) A.no = S.time + CORE_AI.wait;
}

/** Player p's Earthshakers. */
function shkCount(p) { let n = 0; for (const u of S.bots) if (!u.dead && u.owner === p && BOTS[u.type].shaker) n++; return n; }
/** Why Core Works b, with its core and its parts in, can't start ('' if it can). */
function coreWait(b) {
  if (shkCount(b.owner) >= SHAKER.most) return 'You have an Earthshaker: one is the most a colony can have';
  if (S.buildings.some((o) => o !== b && !o.dead && o.owner === b.owner && o.type === 'coreworks' && o.timer > 0)) return 'Your other Core Works is building one';
  const over = botCount(b.owner) + SHAKER.places - botCap(b.owner);
  return over > 0 && !(b.timer > 0) ? `Waiting for room: an Earthshaker fills ${SHAKER.places} places under the robot limit (${over} too many robots)` : '';
}
/** Core Works b, each step (updateBuilding). */
function updateCoreWorks(b, dt) {
  if (!b.core) {
    b.timer = 0;
    const c = S.uc && S.uc.cores ? S.uc.cores.find((o) => { const u = coreTruck(o); return u && u.owner === b.owner; }) : null;
    b.status = c ? (c.on ? 'A truck is bringing a core' : 'A truck is on its way to a core') : 'Waiting for a Harrow\'s core';
    if (!c && S.uc && S.uc.cores && S.tick % 60 === b.id % 60 && coreHall(b.owner) === b) for (const o of S.uc.cores) if (!coreTruck(o) && !ugRow(o.y) && S.owner[tIdx(Math.floor(o.x), Math.floor(o.y))] === b.owner && !coreFetch(b.owner, o.id, 0).why) break;
    return;
  }
  const missing = Object.keys(SHAKER.parts).filter((g) => (b.stock[g] || 0) < SHAKER.parts[g]);
  if (missing.length) { b.status = 'Waiting for ' + missing.map((g) => `${SHAKER.parts[g] - Math.floor(b.stock[g] || 0)} ${GOOD[g].name}`).join(', '); b.timer = 0; return; }
  const why = coreWait(b); if (why) { b.status = why; return; }
  b.working = true; b.timer = (b.timer || 0) + dt;
  b.status = `Building an Earthshaker (${fmtSecs(Math.max(0, Math.ceil(SHAKER.secs - b.timer)))})`;
  if (b.timer < SHAKER.secs) return;
  for (const g in SHAKER.parts) { bump(b.stock, g, -SHAKER.parts[g]); usedGood(b.owner, g, SHAKER.parts[g]); }
  b.timer = 0; b.core = 0; b.status = '';
  const c = bCentre(b), u = addBot(b.owner, 'earthshaker', b.x, b.y);
  u.x = c.x; u.y = c.y + 0.3; u.face = 1.571; jugState(u).h = 1.571;
  addFx('ring', c.x, c.y, { color: '#8a4bff', r: 3, life: 1.6 }); sfx('harrowslam', c.x, c.y);
  const P = S.players[b.owner]; if (P && P.stats) P.stats.shakers = (P.stats.shakers || 0) + 1;
  postMsg(b.owner, 'Your Earthshaker is ready. Select it and give it orders like a warbot. It slams the ground by itself when enemies are close.', b.x, b.y, 'good');
  for (const Q of S.players) if (Q.id !== b.owner && !Q.absent && !Q.out && foes(Q.id, b.owner)) postMsg(Q.id, `${playerName(b.owner, true)} has built an Earthshaker. Railgunners, Torches, Mortar Pits and Missiles do the most damage to it.`, undefined, undefined, 'bad');
}

/** Earthshaker u's step before the common army code (jugAct). True: that was its whole turn. */
function shkAct(u, dt) {
  const j = jugState(u), K = SHAKER, L = K.slam, t = u.task;
  u.bat = 100; u.cd = 9; // (no gun: the common code never shoots for it)
  j.g = Math.max(0, j.g - dt * vetReload(u)); j.s0 = Math.max(0, j.s0 - dt);
  if (j.s1 > 0) {
    j.s1 += dt; u.vel = 0; u.moved = 0; u.fought = 1;
    if (!j.s2 && j.s1 >= L.rear) { j.s2 = 1; shkSlam(u, j); }
    if (j.s1 >= L.rear + L.after) { j.s1 = 0; j.s2 = 0; j.s0 = L.every; }
    return true;
  }
  const hush = jugHush(u);
  if (!hush && j.s0 <= 0 && S.tick % 5 === u.id % 5 && shkWorth(u, j)) { j.s1 = dt; j.s2 = 0; u.vel = 0; return true; }
  if (!hush && j.g <= 0 && (S.tick % 3 === u.id % 3)) shkHit(u, j);
  if (j.m && !(t && t.type === 'repair')) j.m = 0;
  if (t && t.type === 'repair') { jugMend(u, j, t, dt); return true; }
  if (t && ['garrison', 'topup', 'loot', 'board', 'refill'].includes(t.type)) { cancelTask(u); u.path = null; }
  const nx = u.path ? u.path[u.pi] : undefined;
  if (nx !== undefined && nx !== tIdx(Math.floor(u.x), Math.floor(u.y))) u.face = datan2(((nx / S.W) | 0) + 0.5 - u.y, (nx % S.W) + 0.5 - u.x);
  j.h = jugTurn(j.h, u.face, K.turn * dt);
  if (nx !== undefined && Math.abs(wrapAngle(u.face - j.h)) > K.stand) { u.vel = 0; return true; } // (it turns before it walks off another way)
  if (!u.task && !u.fight) { jugHome(u, j, dt); return true; }
  return false;
}
/** The middle of its slam, a little ahead of it. */
function shkAt(u, j) { const d = SHAKER.slam.ahead; return [u.x + dcos(j.h) * d, u.y + dsin(j.h) * d]; }
/** Is enemy building b one it breaks: not a Command Base or Keep beaten already, nor a megastructure knocked out? */
function shkFoeB(u, b) { return !b.dead && b.owner >= 0 && foes(b.owner, u.owner) && b.armor > 0.01 && !b.mDown && !b.under; }
/** The enemies its slam would hit: { bots, bs }. */
function shkNear(u, j) {
  const [x, y] = shkAt(u, j), r = SHAKER.slam.r, bots = [], bs = [];
  for (const v of S.bots) if (dist2(v.x, v.y, x, y) <= sq(r + botBodyR(v)) && jugCan(u, v)) bots.push(v);
  for (const b of S.buildings) { if (!shkFoeB(u, b)) continue; const c = bCentre(b), F = (BDEFS[b.type].foot || 1) / 2; if (dist2(c.x, c.y, x, y) <= sq(r + F)) bs.push(b); }
  return { bots, bs, x, y };
}
/** Is a slam worth it now? */
function shkWorth(u, j) {
  const N = shkNear(u, j), L = SHAKER.slam; let n = 0;
  for (const v of N.bots) n += BOTS[v.type].behemoth ? L.min : armedThreat(v) ? 1 : 0.5;
  return n >= L.min || N.bots.length + N.bs.filter((b) => !BDEFS[b.type].barrier).length >= L.any;
}
/** Its fists come down. */
function shkSlam(u, j) {
  const L = SHAKER.slam, { bots, bs, x, y } = shkNear(u, j);
  j.s3 = (j.s3 || 0) + 1; j.gt = Math.round(S.time * 1000) / 1000;
  for (const v of bots) {
    damageBot(v, L.dmg * (BOTS[v.type].behemoth ? SHAKER.harrow : 1));
    if (!v.dead && !BOTS[v.type].jugg && !BOTS[v.type].behemoth) { v.stunT = Math.round((S.time + L.stun) * 1000) / 1000; v.cd = Math.max(v.cd || 0, L.stun); v.path = null; }
  }
  for (const b of bs) if (!b.dead) { const d = BDEFS[b.type]; hitBuilding(b, d.barrier ? 999 : L.bld * (b.type === 'lander' || d.keep || d.mega ? L.hard : 1), u.owner, u); }
  const R0 = Math.ceil(L.r), ci = Math.floor(x), cj = Math.floor(y);
  for (let dj = -R0; dj <= R0; dj++) for (let di = -R0; di <= R0; di++) {
    if (!inMap(ci + di, cj + dj) || di * di + dj * dj > L.r * L.r) continue;
    const t = tIdx(ci + di, cj + dj);
    if (!S.bAt[t] && S.road[t] && !crossTile(t) && foes(wayOwner(t), u.owner)) wreckRoad(t, wayOwner(t), '');
  }
  addFx('shkcrack', x, y, { a: j.h, life: 30 });
  addFx('ring', x, y, { color: '#8a4bff', r: L.r + 0.4, life: 0.9 }); addFx('flash', x, y, { r: 1.3, life: 0.2 });
  for (let k = 0; k < 8; k++) { const a = k * 0.785 + hash2(u.id, k, S.tick) * 0.4; addFx('dust', x + dcos(a) * 1.9, y + dsin(a) * 1.9, { r: 1 }); }
  sfx('harrowslam', x, y);
}
/** Its fist: at the enemy robot nearest to it, else at the building it was told to break, else at any enemy building it passes. */
function shkHit(u, j) {
  const K = SHAKER; let v = null, bd = Infinity;
  for (const w of S.bots) { if (dist2(w.x, w.y, u.x, u.y) > sq(K.reach + HARROW.r) || !jugCan(u, w)) continue; const d = jugGap(u, w) + (w.id === u.fight ? -0.5 : 0); if (jugGap(u, w) <= K.reach && d < bd) { bd = d; v = w; } }
  const o = S.time - j.bt < 1 ? getE(j.b) : null, near = (b) => footDist(b, u.x, u.y) <= K.reach;
  let b = null;
  if (o && shkFoeB(u, o) && near(o)) b = o;
  else if (!v) for (const q of S.buildings) { if (!shkFoeB(u, q) || BDEFS[q.type].barrier || !near(q)) continue; const d = footDist(q, u.x, u.y) + (DEFENCE_TYPES.has(q.type) ? -3 : 0); if (d < bd) { bd = d; b = q; } }
  if (b && v && armedThreat(v) && !BDEFS[b.type].barrier) b = null;
  const e = b || v; if (!e) return;
  j.g = b && BDEFS[b.type].barrier ? K.wall : K.every; j.gt = Math.round(S.time * 1000) / 1000; j.f = e.id; u.fought = 1;
  const x = b ? bCentre(b).x : v.x, y = b ? bCentre(b).y : v.y;
  addFx('dust', (u.x + x * 2) / 3, (u.y + y * 2) / 3, { r: 0.8 }); addFx('spark', (u.x + x) / 2, (u.y + y) / 2, { color: '#a06bff' });
  if (isMe(u.owner) || isMe(e.owner)) sfx('hit', u.x, u.y);
  if (b) hitBuilding(b, BDEFS[b.type].barrier ? 999 : K.smash, u.owner, u); else damageBot(v, K.bite * (BOTS[v.type].behemoth ? K.harrow : 1), u.x, u.y);
}
/** One destroyed: its hull lies there a while (drawn only). */
function shkFell(u) {
  addFx('shkwreck', u.x, u.y, { a: u.j.h, life: 50 });
  for (let k = 0; k < 4; k++) addFx('boom', u.x + (hash2(u.id, k, 21) - 0.5) * 2, u.y + (hash2(u.id, k, 22) - 0.5) * 1.6, { r: 0.8, t: -0.2 * k });
  addFx('ring', u.x, u.y, { color: '#8a4bff', r: 3, life: 1.4 }); addFx('smoke', u.x, u.y, { r: 1.6, life: 4 });
  sfx('jugdown', u.x, u.y);
}

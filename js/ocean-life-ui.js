'use strict';
/*
 * The Gray Sound's animals (the owner's picks, Dec 2026; ART_GUIDE, The Gray Sound): shoals of small silver fish over the
 * open ground, lantern fish by the trenches and in the kelp, now and then one big slow old fish, and a few lantern sharks,
 * each with its line of green lights. Pictures from models (renderer/tools/render_life.sh, art/sea/life-…).
 *
 * To look at only: no rule involves them. What is here is read from S and never written to it, no part of the simulation
 * reads it, its random numbers are its own (lifeRnd), and two players of one game don't see the same fish. They notice only
 * what this screen shows: a shoal doesn't part for a robot you can't see (seaUnseen), so they never give anything away.
 *
 * - A shoal has a guide nobody sees, going from place to place. Each fish has its own spot about the guide and heads for it
 *   while keeping the guide's heading (a moment later the further back it is, so a turn runs through the shoal like a
 *   flash), keeping off its neighbours, and going round domes, rock, robots, their lamps, submarines, the squid and sharks.
 *   A blast, a torpedo or a dome breaking scatters them; they gather again within a few seconds. Those it catches die, with War
 *   scars on (js/ocean-scars-ui.js).
 * - A shark cruises: along a trench's edge, over open ground, a few times round a wreck. It leaves everyone alone.
 * - They swim over robots and buildings and round a dome's glass, never through it (lifeOut).
 * - Swimming: sixteen pictures of a stroke. The small fish show the nearest; the big ones are bent, thin strip by thin strip,
 *   to where their back is between two of them, and into their turns (lifeBody), so nothing jerks however close you look.
 * - Time: the game's, at the speed it is played (lifeTime): paused, they hang still.
 * - Cost: only shoals near the view swim fish by fish; the rest is one point each. None on the Saver Graphics step, more on
 *   High and Ultra (LIFE.step), as the animals of the other worlds (js/wildlife.js).
 */

const LIFE = {
  step: { saver: 0, auto: 1, high: 1.25, ultra: 1.5 },
  per: 430,           // tiles of map to a shoal, at Auto
  most: 26,           // shoals at most
  reefs: 28,          // schools on The Sunlit Reef, at Auto
  third: 3,           // one shoal in this many is of lantern fish
  // The two small fish: fish in a shoal (from, to), body (tiles), room round each (tiles), pace (tiles a second), strokes a second at that pace.
  kinds: {
    silver: { n: [28, 48], body: 0.27, room: 0.28, pace: 0.62, beat: 3.1, turn: 1.15, cold: false },
    lantern: { n: [13, 22], body: 0.29, room: 0.4, pace: 0.3, beat: 1.7, turn: 0.75, cold: true },
  },
  // The big ones: body and picture (tiles), pace, strokes a second, how fast they turn (radians a second), and their backs' curve (lifeBack).
  shark: { body: 1.6, pace: 0.52, beat: 0.46, turn: 0.32, wide: 1.906, high: 0.953, px: 256, tall: 128, from: 0.093, to: 0.907 },
  big: { body: 0.92, pace: 0.2, beat: 0.36, turn: 0.26, wide: 1.104, high: 1.104, px: 160, tall: 160, from: 0.083, to: 0.917 },
  tone: [0.5, 0.68, 0.86, 1], // how bright a small fish is, deep in the dark to full in a lamp's light (and last, a flash as it turns)
  sizes: [8, 12, 16, 24, 32, 48, 64], // pixels a small fish's picture is kept at
  fear: { torphit: 6, seabreak: 11, boom: 6, flash: 6, muzzle: 4, collapse: 7, quake: 9, crater: 8, tracer: 3.5, railshot: 5, chain: 4, arc: 3.5, flame: 4, pulsebeam: 5, pulsehit: 4, flak: 5, nuke: 30, domefall: 9, icefall: 9, icebreak: 4 }, // how far (tiles) what goes off is felt
  of: null, t: 0, rate: 0, last: 0, was: 0, seed: 1, k: -1, shoals: [], sharks: [], bigs: [], domes: [], things: [], subs: [], seen: new WeakSet(), land: null, landAt: -1, pics: new Map(), at: -1,
};

/** The next of the animals' own random numbers, 0 to 1 (never the game's). */
function lifeRnd() { let s = (LIFE.seed = (LIFE.seed + 0x6D2B79F5) | 0); s = Math.imul(s ^ (s >>> 15), s | 1); s ^= s + Math.imul(s ^ (s >>> 7), s | 61); return ((s ^ (s >>> 14)) >>> 0) / 4294967296; }
/** Angle a brought to -PI..PI. */
function lifeTurn(a) { return a - Math.PI * 2 * Math.round(a / (Math.PI * 2)); }

/* ------------------------------------------------------------------ the ground they know */

/**
 * What they keep off, tile by tile and blurred (rock, caves, the map's edge: `wall`), and where they like to be: the tiles
 * along a trench (`rim`), the dark places (`dark`: trenches, hiding kelp, the kelp fields). Looked at again now and then.
 */
function lifeLand() {
  const W = S.W, H = S.H, N = W * H, A = new Float32Array(N), B = new Float32Array(N), rim = [], dark = [];
  for (let t = 0; t < N; t++) {
    const i = t % W, j = (t / W) | 0, solid = (S.terrain[t] === T_ROCK && !(S.reef && coralWas(t))) || (S.cave && S.cave[t] > 0);
    A[t] = solid || i < 1 || j < 1 || i >= W - 1 || j >= H - 1 ? 1 : 0;
    if (S.terrain[t] === T_CHASM) dark.push(t);
    else if (!solid && i > 1 && j > 1 && i < W - 2 && j < H - 2 && (S.terrain[t - 1] === T_CHASM || S.terrain[t + 1] === T_CHASM || S.terrain[t - W] === T_CHASM || S.terrain[t + W] === T_CHASM)) rim.push(t);
    if (S.reef && !solid && i > 1 && j > 1 && i < W - 2 && j < H - 2 && reefShore(t)) rim.push(t); // (the sand beside the coral)
    if (S.res && S.res[t] === R_STALK) dark.push(t);
  }
  for (const L of S.ocean.hide || []) for (const t of typeof L === 'number' ? [L] : L) if (t >= 0 && t < N) dark.push(t);
  for (let q = 0; q < 2; q++) { // (blurred twice, so the push off a rock begins a good tile from it)
    const from = q ? B : A, to = q ? A : B;
    for (let t = 0; t < N; t++) {
      const i = t % W, j = (t / W) | 0; let s = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, y = j + b; s += x < 0 || y < 0 || x >= W || y >= H ? 1 : from[y * W + x]; }
      to[t] = s / 9;
    }
  }
  LIFE.land = { wall: A, rim, dark, W, H };
}

const _wall = [0, 0, 0];
/** How near rock or the map's edge (x, y) is (0..1), and which way is away from it: [v, ax, ay], one array used again. */
function lifeWall(x, y) {
  const { wall, W, H } = LIFE.land, u = clamp(x - 0.5, 0, W - 1.001), v = clamp(y - 0.5, 0, H - 1.001), i = u | 0, j = v | 0, p = u - i, q = v - j, t = j * W + i;
  const a = wall[t], b = wall[t + 1], c = wall[t + W], d = wall[t + W + 1];
  _wall[0] = (a * (1 - p) + b * p) * (1 - q) + (c * (1 - p) + d * p) * q;
  _wall[1] = -((b - a) * (1 - q) + (d - c) * q); _wall[2] = -((c - a) * (1 - p) + (d - b) * p);
  return _wall;
}

/** The domes as they stand on the screen: the glass is drawn as tall as it is wide, so what they go round is an oval a little up from its middle. */
function lifeDomes() {
  const L = LIFE.domes; L.length = 0;
  for (const b of S.buildings) {
    if (b.dead || !b.gl) continue;
    const u = (seaRing(b).r + SEA_LOOK.over) / SEA_LOOK.foot;
    L.push({ x: b.x + 0.5, y: b.y + 0.5 - 4.25 * u, rx: 34.5 * u, ry: 40.75 * u, warm: b.gl.up ? 1 : 0 });
  }
}

/** Keep o (x, y) out of every dome by `gap` tiles. (A dome raised over it: it is out in a moment.) */
function lifeOut(o, gap, dt) {
  for (const D of LIFE.domes) {
    const rx = D.rx + gap, ry = D.ry + gap, px = (o.x - D.x) / rx, py = (o.y - D.y) / ry, m = Math.sqrt(px * px + py * py);
    if (m >= 1) continue;
    const k = m < 0.01 ? 0 : 1 / m, deep = (1 - m) * rx, f = deep < 0.35 ? k : 1 + (k - 1) * Math.min(1, (dt * 4) / deep);
    o.x = D.x + px * f * rx; o.y = D.y + py * f * ry;
    if (m < 0.01) o.y += ry * 0.1;
  }
}

/**
 * The way to go at (x, y) heading (wx, wy), so as to pass the domes and the rock: changes _way. `gap`: how far off the glass
 * it means to stay; `reach`: how far off that it begins to turn.
 */
const _way = [0, 0];
function lifeRound(x, y, wx, wy, gap, reach) {
  for (const D of LIFE.domes) {
    const rx = D.rx + gap, ry = D.ry + gap; if (Math.abs(x - D.x) > rx + reach || Math.abs(y - D.y) > ry + reach) continue;
    const px = (x - D.x) / rx, py = (y - D.y) / ry, m = Math.sqrt(px * px + py * py);
    if (m > 1 + reach / rx || m < 0.02) continue;
    let nx = px / rx, ny = py / ry; const l = Math.hypot(nx, ny); nx /= l; ny /= l;
    const k = clamp((1 + reach / rx - m) / (reach / rx), 0, 1), into = wx * nx + wy * ny, sp = Math.hypot(wx, wy);
    if (into < 0) { // (heading in: along the glass instead, on the side it already leans to)
      const s = wx * -ny + wy * nx >= 0 ? 1 : -1;
      wx += (-into * nx - ny * s * -into) * k; wy += (-into * ny + nx * s * -into) * k;
    }
    if (m < 1) { wx += nx * sp * 1.2; wy += ny * sp * 1.2; }
  }
  const w = lifeWall(x, y);
  if (w[0] > 0.02) {
    const l = Math.hypot(w[1], w[2]);
    if (l > 1e-4) {
      const nx = w[1] / l, ny = w[2] / l, into = wx * nx + wy * ny, sp = Math.hypot(wx, wy), k = Math.min(1, w[0] * 4);
      if (into < 0) { const s = wx * -ny + wy * nx >= 0 ? 1 : -1; wx += (-into * nx - ny * s * -into) * k; wy += (-into * ny + nx * s * -into) * k; }
      wx += nx * sp * w[0] * 2.2; wy += ny * sp * w[0] * 2.2;
    }
  }
  _way[0] = wx; _way[1] = wy;
}

/** Is (x, y) open water, out of the domes and off the rock? */
function lifeOpen(x, y, gap = 0.6) {
  if (x < 1.5 || y < 1.5 || x > S.W - 1.5 || y > S.H - 1.5 || lifeWall(x, y)[0] > 0.12) return false;
  for (const D of LIFE.domes) if (((x - D.x) / (D.rx + gap)) ** 2 + ((y - D.y) / (D.ry + gap)) ** 2 < 1) return false;
  return true;
}

/* ------------------------------------------------------------------ who there is */

/** A new map, or another Graphics step: its animals. */
function lifeStart() {
  const L = LIFE, k = L.step[typeof gfxStep === 'function' ? gfxStep() : 'auto'] ?? 1;
  if (L.of !== S) { L.of = S; L.seed = (S.seed | 0) ^ 0x5EA; L.t = L.was = S.time; L.rate = 0; L.shoals = []; L.sharks = []; L.bigs = []; L.seen = new WeakSet(); for (const f of S.fx || []) L.seen.add(f); L.landAt = -1; }
  L.k = k;
  if (L.landAt < 0) { L.landAt = R.time; lifeLand(); lifeDomes(); }
  const area = S.W * S.H, n = Math.min(L.most, Math.round((area / L.per) * k)), want = { lantern: Math.round(n / L.third) }; want.silver = n - want.lantern; if (S.reef) Object.assign(want, { lantern: 0 }, reefSchools(Math.round(L.reefs * k))); // (The Sunlit Reef: js/ocean-reef-life-ui.js)
  for (const kind of Object.keys(want)) {
    let have = L.shoals.filter((G) => G.kind === kind).length;
    while (have < want[kind]) { L.shoals.push(lifeShoal(kind)); have++; }
    while (have > want[kind]) { L.shoals.splice(L.shoals.findIndex((G) => G.kind === kind), 1); have--; }
  }
  const sh = k && !S.reef ? clamp(Math.round(area / 2100), 2, 5) : 0, bg = k && !S.reef ? clamp(Math.round(area / 2600), 1, 4) : 0;
  while (L.sharks.length < sh) { const [x, y] = lifeSpot(null, 1.4); L.sharks.push({ x, y, a: lifeRnd() * 6.28, w: 0, v: L.shark.pace, ph: lifeRnd(), pace: 0.9 + 0.2 * lifeRnd(), side: lifeRnd() < 0.5 ? 1 : -1, does: '', to: null, till: 0, wreck: null, rest: 0 }); }
  L.sharks.length = Math.min(L.sharks.length, sh);
  while (L.bigs.length < bg) L.bigs.push(lifeOneBig(...lifeSpot(null, 0.8)));
  L.bigs.length = Math.min(L.bigs.length, bg); L.bigN = bg; L.bigBack = 0;
}
/** A big slow one at (x, y). */
function lifeOneBig(x, y) { return { x, y, a: lifeRnd() * 6.28, w: 0, v: LIFE.big.pace, ph: lifeRnd(), pace: 0.8 + 0.4 * lifeRnd(), to: null, till: 0, scare: 0 }; }

/** Somewhere open, at random (one of `from`'s tiles if given), away from the other shoals if it can be. */
function lifeSpot(from, gap) {
  let best = null, bs = -1e9;
  for (let q = 0; q < 24; q++) {
    let x, y;
    if (from && from.length) { const t = from[(lifeRnd() * from.length) | 0]; x = (t % S.W) + lifeRnd(); y = ((t / S.W) | 0) + lifeRnd(); } else { x = 2 + lifeRnd() * (S.W - 4); y = 2 + lifeRnd() * (S.H - 4); }
    let s = lifeOpen(x, y, gap) ? 0 : -50, near = 12;
    for (const G of LIFE.shoals) near = Math.min(near, Math.hypot(G.x - x, G.y - y));
    s += near + lifeRnd() * 3;
    if (s > bs) { bs = s; best = [x, y]; }
  }
  return best;
}

/** A shoal of `kind`: its guide, and each fish's spot about it, no two too close. */
function lifeShoal(kind) {
  const K = LIFE.kinds[kind], n = Math.round(K.n[0] + lifeRnd() * (K.n[1] - K.n[0])), [x, y] = lifeSpot(kind === 'lantern' ? LIFE.land.dark : null, 1);
  const b = Math.sqrt((n * K.room * K.room * 1.3) / Math.PI / 1.6), a = b * 1.7, bump = lifeRnd() * 6.283, fish = [];
  for (let k = 0; k < n; k++) {
    let best = null, bd = -1; const stray = lifeRnd() < 0.12; // (a few trail behind)
    for (let q = 0; q < 6; q++) {
      const h = lifeRnd() * 2 - 1, u = (stray ? -0.95 - 0.55 * Math.abs(h) : h) * a, wide = stray ? 0.5 : Math.sqrt(1 - h * h) * (0.78 + 0.3 * Math.sin(h * 3.1 + bump) + 0.16 * Math.sin(h * 7.3 + bump * 2)), v = (lifeRnd() * 2 - 1) * b * wide; let d = 9;
      for (const f of fish) d = Math.min(d, Math.hypot(f.u - u, f.s - v));
      if (d > bd) { bd = d; best = [u, v]; }
    }
    const d = lifeRnd();
    fish.push({ u: best[0], s: best[1], d, size: 0.84 + 0.3 * d + 0.06 * lifeRnd(), late: Math.round((a - best[0]) / a * 5 + lifeRnd() * 2), p: lifeRnd() * 6.28, q: 0.25 + 0.3 * lifeRnd(), x: 0, y: 0, a: 0, w: 0, v: 0, ph: lifeRnd(), scare: 0, wait: 0, fx: 0, fy: 0, glint: 0, lit: 0, low: kind === 'lantern' && d < 0.55 });
  }
  return { kind, K, x, y, hx: x, hy: y, a: lifeRnd() * 6.28, w: 0, v: K.pace, f: 0, span: a, fish, to: null, till: 0, awake: false, back: new Float32Array(40), bi: 0, bt: 0, flee: 0, fa: 0, things: [], roll: lifeRnd() * 100 };
}

/* ------------------------------------------------------------------ what they notice */

/** What moves near the view: { x, y, r (its size), far (how far off they mind it), k (how much), lamp } (robots you can see, submarines, the squid, torpedoes, sharks). */
function lifeThings(x0, y0, x1, y1) {
  const T = LIFE.things; T.length = 0;
  const add = (x, y, r, far, k, lamp) => { if (x > x0 && x < x1 && y > y0 && y < y1) T.push({ x, y, r, far, k, lamp }); };
  for (const u of S.bots) {
    if (u.dead || u.inside || u.under || u.dropping || u.x < x0 || u.x > x1 || u.y < y0 || u.y > y1 || seaUnseen(u)) continue;
    const D = BOTS[u.type], a = u.rface !== undefined ? u.rface : u.face || 0, c = Math.cos(a), s = Math.sin(a);
    if (D.sub) { const l = (SUB_LOOK.len[u.type] || 1.3) * 0.36; for (const q of [-1, 0, 1]) add(u.x + c * l * q, u.y - 0.3 * (u.alt || 0) + s * l * q, 0.3, 0.95, 1.5, 0); add(u.x + c * (l + 0.8), u.y - 0.3 * (u.alt || 0) + s * (l + 0.8), 0.15, 0.7, 0.8, 1); }
    else { add(u.x, u.y, 0.24, 0.62, 1, 0); add(u.x + c * 0.8, u.y + s * 0.8, 0.12, 0.6, 0.7, 1); } // (and the light its lamps throw ahead of it)
  }
  for (const q of (S.sea && S.sea.sq) || []) if (q.ph) add(q.x, q.y, 1.3, 1.8, 2, 0);
  for (const m of (S.sea && S.sea.tp) || []) { const k = clamp(m.t / m.dur, 0, 1); add(m.x0 + (m.x1 - m.x0) * k, m.y0 + (m.y1 - m.y0) * k, 0.1, 1.3, 3, 0); }
  for (const q of lifeHunters()) for (const l of [0.62, 0.2, -0.25]) add(q.x + Math.cos(q.a) * l, q.y + Math.sin(q.a) * l, 0.22, 1.5, 2, 0);
  for (const q of LIFE.bigs) add(q.x, q.y, 0.34, 0.4, 0.8, 0);
}

/** What went off since the last frame (S.fx): every fish in reach darts off, the nearest first, and its shoal turns away. */
function lifeHear() {
  for (const f of S.fx) {
    if (LIFE.seen.has(f) || f.t < 0) continue;
    LIFE.seen.add(f);
    const r = LIFE.fear[f.type], dies = seaKills(f);
    if (!r) continue;
    if (dies) seaDie(f.x, f.y, dies); // (War scars: js/ocean-scars-ui.js)
    if (S.ice) iceLifeHear(f.x, f.y, r);
    if (S.reef) reefLifeHear(f.x, f.y, r);
    for (const G of LIFE.shoals) {
      const d = Math.hypot(G.x - f.x, G.y - f.y);
      if (d > r + G.span + 1) continue;
      G.flee = Math.max(G.flee, 1.6 * clamp(1.3 - d / (r + 2), 0.3, 1)); G.fa = Math.atan2(G.y - f.y, G.x - f.x) + (lifeRnd() - 0.5) * 0.7; G.to = null;
      if (G.awake) for (const q of G.fish) lifeStartle(q, f.x, f.y, r);
    }
    for (const q of LIFE.bigs) if (Math.hypot(q.x - f.x, q.y - f.y) < r * 0.7) { q.scare = 2.5; q.to = null; q.fa = Math.atan2(q.y - f.y, q.x - f.x); }
  }
}
function lifeStartle(q, x, y, r) {
  const dx = q.x - x, dy = q.y - y, d = Math.hypot(dx, dy);
  if (d > r) return;
  const a = Math.atan2(dy, dx) + (lifeRnd() - 0.5) * 1.5, k = clamp(1.35 - d / r, 0.25, 1);
  q.wait = d * 0.05 + lifeRnd() * 0.08; q.next = k; q.fx = Math.cos(a); q.fy = Math.sin(a);
}

/* ------------------------------------------------------------------ how they move */

/** The sharks, and under the ice the seals (js/ocean-ice-life-ui.js). */
function lifeHunters() { if (S.reef) return REEF_LIFE.of === S ? REEF_LIFE.sharks : LIFE.sharks; return S.ice && ICE_LIFE.of === S ? LIFE.sharks.concat(ICE_LIFE.seals) : LIFE.sharks; }

/** The guide of shoal G goes on by dt: to the place it's making for, round what is in the way, and on to another. */
function lifeGuide(G, dt) {
  const K = G.K, t = LIFE.t;
  if (!G.to || t > G.till || Math.hypot(G.to[0] - G.x, G.to[1] - G.y) < 1.1) lifeNext(G);
  G.flee = Math.max(0, G.flee - dt * 0.6);
  let wx = G.to[0] - G.x, wy = G.to[1] - G.y; const l = Math.hypot(wx, wy) || 1; wx /= l; wy /= l;
  if (G.flee > 0.2) { wx = Math.cos(G.fa); wy = Math.sin(G.fa); }
  for (const o of lifeHunters()) { // (a wide way round a shark, or a seal)
    const dx = G.x - o.x, dy = G.y - o.y, d = Math.hypot(dx, dy);
    if (d < 4.5 && d > 0.01) { const k = (1 - d / 4.5) * 2.4; wx += (dx / d) * k; wy += (dy / d) * k; if (d < 2.6) G.flee = Math.max(G.flee, 0.5), G.fa = Math.atan2(dy, dx); }
  }
  lifeRound(G.x, G.y, wx, wy, 0.35 + G.span * 0.55, 1.6);
  const e = lifeTurn(Math.atan2(_way[1], _way[0]) - G.a), top = K.turn * (1 + G.flee * 1.5);
  G.w += (clamp(e * 2.2, -top, top) - G.w) * Math.min(1, dt * 4);
  G.a = lifeTurn(G.a + G.w * dt);
  const lazy = 0.78 + 0.34 * Math.sin(t * 0.23 + G.roll) + 0.16 * Math.sin(t * 0.61 + G.roll * 2.3); // (never one even pace)
  G.v += (K.pace * lazy * (1 + 1.5 * G.flee) - G.v) * Math.min(1, dt * (G.flee ? 5 : 1.2));
  G.x += Math.cos(G.a) * G.v * dt; G.y += Math.sin(G.a) * G.v * dt;
  lifeOut(G, 0.3, dt);
  G.x = clamp(G.x, 1, S.W - 1); G.y = clamp(G.y, 1, S.H - 1);
  G.f += lifeTurn(G.a - G.f) * Math.min(1, dt * 0.5); // (the shoal's shape comes round slowly: its fish turn where they are)
  G.bt += dt;
  while (G.bt >= 0.05) { G.bt -= 0.05; G.bi = (G.bi + 1) % 20; G.back[G.bi * 2] = Math.cos(G.a) * G.v; G.back[G.bi * 2 + 1] = Math.sin(G.a) * G.v; }
}

/** Where shoal G goes next: over open ground, by preference past something, ahead rather than back, and not off its own part of the map; lantern fish from one dark place to another. */
function lifeNext(G) {
  const dark = G.kind === 'lantern' && LIFE.land.dark.length ? LIFE.land.dark : null; let best = null, bs = -1e9;
  for (let q = 0; q < 26; q++) {
    let x, y;
    if (dark) { const t = dark[(lifeRnd() * dark.length) | 0]; x = (t % S.W) + lifeRnd(); y = ((t / S.W) | 0) + lifeRnd(); } else if (G.K.reef && lifeRnd() < 0.7) { const t = LIFE.land.rim[(lifeRnd() * LIFE.land.rim.length) | 0]; x = (t % S.W) + lifeRnd(); y = ((t / S.W) | 0) + lifeRnd(); } else { const a = lifeRnd() * 6.283, d = 4 + lifeRnd() * 9; x = G.x + Math.cos(a) * d; y = G.y + Math.sin(a) * d; }
    if (!lifeOpen(x, y, 0.9)) continue;
    const d = Math.hypot(x - G.x, y - G.y), home = Math.hypot(x - G.hx, y - G.hy);
    let s = lifeRnd() * 1.4 - Math.abs(lifeTurn(Math.atan2(y - G.y, x - G.x) - (G.flee > 0.2 ? G.fa : G.a))) * 0.45 - Math.max(0, home - 11) * 0.3 - (dark || G.K.reef ? d * 0.12 : 0) - (d < 2.5 ? 2 : 0);
    for (const o of LIFE.shoals) if (o !== G && Math.hypot(o.x - x, o.y - y) < 4.5) s -= 0.8;
    for (const D of LIFE.domes) if (Math.hypot(x - D.x, y - D.y) < D.ry + 3) s += 0.35;
    if (S.ash && scarDead(tIdx(x | 0, y | 0))) s -= 1.5; // (off the shelled ground)
    if (s > bs) { bs = s; best = [x, y]; }
  }
  G.to = best || [G.hx, G.hy]; G.till = LIFE.t + 14 + lifeRnd() * 14;
}

/** Shoal G comes into view: its fish where they would be. */
function lifeWake(G) {
  G.awake = true; G.f = G.a;
  for (let k = 0; k < 20; k++) { G.back[k * 2] = Math.cos(G.a) * G.v; G.back[k * 2 + 1] = Math.sin(G.a) * G.v; }
  const c = Math.cos(G.f), s = Math.sin(G.f);
  for (const q of G.fish) { q.x = G.x + c * q.u - s * q.s; q.y = G.y + s * q.u + c * q.s; q.a = G.a + (lifeRnd() - 0.5) * 0.2; q.w = 0; q.v = G.v; q.scare = q.wait = 0; lifeOut(q, 0.12, 9); }
}

/** The fish of shoal G go on by dt, each by itself. */
function lifeSwim(G, dt) {
  const K = G.K, F = G.fish, n = F.length, c = Math.cos(G.f), s = Math.sin(G.f), t = LIFE.t, near = K.room * 0.86, T = G.things, calm = 1 - Math.min(0.55, G.flee * 0.4);
  for (let i = 0; i < n; i++) {
    const q = F[i], h = ((G.bi - q.late + 40) % 20) * 2, u = q.u * calm + Math.sin(t * q.q + q.p) * 0.15, v = q.s * calm + Math.sin(t * q.q * 1.3 + q.p * 2) * 0.12 + 0.24 * Math.sin(q.u * 1.5 + t * 0.45 + G.roll); // (each drifts about its spot, and the whole shoal ripples)
    if (q.wait > 0 && (q.wait -= dt) <= 0) q.scare = Math.max(q.scare, q.next);
    q.scare = Math.max(0, q.scare - dt * 0.55);
    const ex = G.x + c * u - s * v - q.x, ey = G.y + s * u + c * v - q.y, el = Math.sqrt(ex * ex + ey * ey), hold = 1.25 * (1 - 0.85 * Math.min(1, q.scare * 1.6)) * (el > 1.6 ? 1.6 / el : 1);
    let wx = G.back[h] + ex * hold, wy = G.back[h + 1] + ey * hold, dart = 0;
    for (let j = 0; j < n; j++) { // (room for each)
      if (j === i) continue;
      const dx = q.x - F[j].x, dy = q.y - F[j].y, d2 = dx * dx + dy * dy;
      if (d2 < near * near && d2 > 1e-6) { const d = Math.sqrt(d2), k = ((1 - d / near) * K.pace * 1.5) / d; wx += dx * k; wy += dy * k; }
    }
    let lit = 0; const ca = Math.cos(q.a), sa = Math.sin(q.a);
    for (const o of T) { // (round what moves: off it, and along it on the side it's already on)
      const dx = q.x - o.x, dy = q.y - o.y, m = o.far + o.r + (o.lamp ? 0.2 : 0);
      if (dx > m || dx < -m || dy > m || dy < -m) continue;
      const d = Math.sqrt(dx * dx + dy * dy) - o.r;
      if (o.lamp && d < 0.75) lit = Math.max(lit, 1 - Math.max(0, d) / 0.75);
      if (d >= o.far) continue;
      const k = (1 - Math.max(0, d) / o.far) ** 1.5 * o.k, l = d + o.r + 1e-3, nx = dx / l, ny = dy / l, side = -sa * nx + ca * ny > 0 ? 1 : -1;
      wx += nx * k * 1.5; wy += ny * k * 1.5;
      if (ca * nx + sa * ny < 0) { wx += -sa * side * k * 0.8; wy += ca * side * k * 0.8; }
      dart = Math.max(dart, k);
    }
    if (q.scare > 0.05) { const k = 2.6 * q.scare; wx += q.fx * k; wy += q.fy * k; }
    lifeRound(q.x, q.y, wx, wy, 0.14, 0.7);
    wx = _way[0]; wy = _way[1];
    const wl = Math.sqrt(wx * wx + wy * wy), top = K.pace * (1.7 + Math.min(1.6, el * 0.9)) + dart * 1.1 + q.scare * 2.3 + G.flee * 0.8, e = lifeTurn(Math.atan2(wy, wx) - q.a), wm = 2.6 + dart * 5 + q.scare * 9 + G.flee * 2;
    const go = Math.min(1, wl / 0.16), aim = clamp(e * 5.5, -wm, wm) * go;
    q.w += (aim - q.w) * Math.min(1, dt * (11 + q.scare * 14));
    q.a = lifeTurn(q.a + q.w * dt);
    const sp = clamp(wl, 0.05, top) * Math.max(0.35, Math.cos(e));
    q.v += (sp - q.v) * Math.min(1, dt * (sp > q.v ? 3.4 + 8 * (dart + q.scare) : 2));
    q.x += Math.cos(q.a) * q.v * dt; q.y += Math.sin(q.a) * q.v * dt;
    lifeOut(q, 0.1, dt);
    q.ph = (q.ph + dt * K.beat * (0.45 + 0.62 * Math.min(2.4, q.v / K.pace) + Math.min(0.5, Math.abs(q.w) * 0.1))) % 1;
    q.glint += (Math.min(1, Math.max(0, Math.abs(q.w) - 0.9) * 0.55) - q.glint) * Math.min(1, dt * 9);
    q.lit += (lit - q.lit) * Math.min(1, dt * 6);
    if (K.reef) reefTurnOver(q, dt);
  }
}

/** A big one, o of LIFE[kind], swims on toward (tx, ty) (its way already round things): it only ever turns slowly and evenly. */
function lifeGlide(o, B, wx, wy, dt, hurry = 0) {
  const e = lifeTurn(Math.atan2(wy, wx) - o.a), top = B.turn * (1 + hurry);
  o.w += (clamp(e * 0.9, -top, top) - o.w) * Math.min(1, dt * (1.1 + hurry * 3));
  o.a = lifeTurn(o.a + o.w * dt);
  const v = B.pace * o.pace * (1 + hurry * 2.2) * (0.92 + 0.12 * Math.sin(LIFE.t * 0.31 + o.pace * 50));
  o.v += (v - o.v) * Math.min(1, dt * (0.7 + hurry * 4));
  o.x += Math.cos(o.a) * o.v * dt; o.y += Math.sin(o.a) * o.v * dt;
  o.ph = (o.ph + dt * B.beat * (0.35 + 0.65 * (o.v / (B.pace * o.pace)))) % 1;
}

/** Shark o decides where it's going (does: 'rim', 'round' a wreck, 'open'), and goes on by dt. */
function lifeShark(o, dt) {
  const L = LIFE, B = L.shark, t = L.t;
  if (!o.does || t > o.till) { // something else, then
    o.rest = Math.max(0, o.rest - 1);
    const wreck = o.rest ? null : lifeWreck(o), r = lifeRnd();
    if (wreck) { o.does = 'round'; o.wreck = wreck; o.till = t + 26 + lifeRnd() * 12; o.side = Math.sin(Math.atan2(wreck.y - o.y, wreck.x - o.x) - o.a) > 0 ? 1 : -1; o.rest = 3; }
    else if (r < 0.62 && L.land.rim.length) { o.does = 'rim'; o.till = t + 40 + lifeRnd() * 40; } else { o.does = 'open'; o.till = t + 18 + lifeRnd() * 16; }
    o.to = null;
  }
  let wx, wy;
  if (o.does === 'round') {
    const dx = o.x - o.wreck.x, dy = o.y - o.wreck.y, d = Math.hypot(dx, dy) || 0.01, nx = dx / d, ny = dy / d, want = 2.1, k = clamp((want - d) * 0.8, -1.6, 1);
    wx = -ny * o.side + nx * k; wy = nx * o.side + ny * k;
  } else {
    if (!o.to || Math.hypot(o.to[0] - o.x, o.to[1] - o.y) < 1.5) o.to = o.does === 'rim' ? lifeAlong(o) : null;
    if (!o.to) { let bs = -1e9; for (let q = 0; q < 20; q++) { const a = lifeRnd() * 6.283, d = 6 + lifeRnd() * 8, x = o.x + Math.cos(a) * d, y = o.y + Math.sin(a) * d; if (!lifeOpen(x, y, 1.2)) continue; let s = lifeRnd() - Math.abs(lifeTurn(a - o.a)) * 0.6; for (const p of L.sharks) if (p !== o && Math.hypot(p.x - x, p.y - y) < 9) s -= 1.5; if (s > bs) { bs = s; o.to = [x, y]; } } }
    if (!o.to) o.to = [S.W / 2, S.H / 2];
    wx = o.to[0] - o.x; wy = o.to[1] - o.y; const l = Math.hypot(wx, wy) || 1; wx /= l; wy /= l;
  }
  // (round submarines, and round each other)
  for (const u of LIFE.subs) { const dx = o.x - u.x, dy = o.y - u.y, d = Math.hypot(dx, dy); if (d < 3.2 && d > 0.01) { const k = (1 - d / 3.2) * 2.6; wx += (dx / d) * k; wy += (dy / d) * k; } }
  for (const p of L.sharks) if (p !== o) { const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy); if (d < 3 && d > 0.01) { const k = (1 - d / 3) * 1.8; wx += (dx / d) * k; wy += (dy / d) * k; } }
  lifeRound(o.x + Math.cos(o.a) * 0.6, o.y + Math.sin(o.a) * 0.6, wx, wy, 0.8, 3.4);
  lifeGlide(o, B, _way[0], _way[1], dt);
  lifeOut(o, 0.62, dt);
  o.x = clamp(o.x, 1, S.W - 1); o.y = clamp(o.y, 1, S.H - 1);
}

/** The next place along the trench's edge from shark o: a rim tile a few tiles off, ahead of it; null: none. */
function lifeAlong(o) {
  let best = null, bs = -1e9; const rim = LIFE.land.rim;
  for (const t of rim) {
    const x = (t % S.W) + 0.5, y = ((t / S.W) | 0) + 0.5, d = Math.hypot(x - o.x, y - o.y);
    if (d < 3 || (d > 6 && bs > -20) || !lifeOpen(x, y, 1)) continue;
    const s = d > 6 ? -20 - d : 1.5 * Math.cos(Math.atan2(y - o.y, x - o.x) - o.a) + d * 0.08 + lifeRnd() * 0.2;
    if (s > bs) { bs = s; best = [x, y]; }
  }
  return best;
}

/** A wreck near shark o that lies in the open (what the game has left on the ground: js/ambient.js); null: none. */
function lifeWreck(o) {
  let best = null, bd = 13;
  for (const e of (R.amb && R.amb.of === S && R.amb.ruins) || []) { const d = Math.hypot(e.x - o.x, e.y - o.y); if (d < bd && lifeOpen(e.x, e.y, 2)) { bd = d; best = { x: e.x, y: e.y }; } }
  return best;
}

/** The big slow fish o goes on by dt: from one bit of open ground to another, in no hurry. */
function lifeBig(o, dt) {
  o.scare = Math.max(0, o.scare - dt);
  if (!o.to || LIFE.t > o.till || Math.hypot(o.to[0] - o.x, o.to[1] - o.y) < 0.8) {
    let bs = -1e9; o.to = [o.x + Math.cos(o.a) * 3, o.y + Math.sin(o.a) * 3]; o.till = LIFE.t + 40;
    for (let q = 0; q < 14; q++) { const a = lifeRnd() * 6.283, d = 3 + lifeRnd() * 6, x = o.x + Math.cos(a) * d, y = o.y + Math.sin(a) * d; if (!lifeOpen(x, y, 0.8)) continue; const s = lifeRnd() - Math.abs(lifeTurn(a - (o.scare ? o.fa : o.a))) * 0.5; if (s > bs) { bs = s; o.to = [x, y]; } }
  }
  let wx = o.to[0] - o.x, wy = o.to[1] - o.y; const l = Math.hypot(wx, wy) || 1; wx /= l; wy /= l;
  lifeRound(o.x, o.y, wx, wy, 0.6, 1.8);
  lifeGlide(o, LIFE.big, _way[0], _way[1], dt, o.scare ? 1 : 0);
  lifeOut(o, 0.45, dt);
}

/** How much of the game's time has gone by since the last frame: none while it's paused, more at a faster speed (another player's game and a replay go by S.time, smoothed: it moves in steps). */
function lifeTime() {
  const L = LIFE, d = S.time - L.was, real = Math.min(0.1, R.dt || 0); L.was = S.time;
  const run = typeof UI !== 'undefined' && UI.inGame;
  if (run && (UI.paused || S.winner >= 0) && !(typeof RP !== 'undefined' && RP.on)) { L.rate = 0; return 0; }
  const own = !(run && ((typeof MP !== 'undefined' && MP.on) || (typeof RP !== 'undefined' && RP.on)));
  if (own) return Math.min(real * (run ? UI.speed : 1.5) * GAME_PACE, 0.34);
  if (d < 0 || d > 3) return 0;
  if (real > 0) L.rate += (d / real - L.rate) * Math.min(1, real * 3);
  return Math.min(0.34, L.rate < 0.03 ? 0 : L.rate * real);
}

/** Once a frame, before anything of it is drawn: everyone goes on by the time that has gone by. */
function lifeTick(v0, v1) {
  const L = LIFE;
  if (L.at === R.time && L.of === S) return;
  L.at = R.time;
  if (L.of !== S || L.k !== (L.step[typeof gfxStep === 'function' ? gfxStep() : 'auto'] ?? 1)) lifeStart();
  if (!L.k) { seaBonesNew(true); return; }
  if (R.time - L.landAt > 12 || R.time < L.landAt) { L.landAt = R.time; lifeLand(); }
  if (!(L.domeAt > R.time - 0.3 && L.domeAt <= R.time)) { L.domeAt = R.time; lifeDomes(); }
  let dt = lifeTime(); const m = 5.5;
  if (LESS_MOTION && LESS_MOTION.matches) dt *= 0.4;
  let some = false;
  for (const G of L.shoals) {
    const near = G.x > v0.x - m && G.x < v1.x + m && G.y > v0.y - m && G.y < v1.y + m;
    if (near && !G.awake) lifeWake(G); else if (!near) G.awake = false;
    some = some || near;
  }
  if (!dt) return;
  lifeHear(); seaBonesNew(); seaLifeBack(v0, v1);
  L.subs = S.bots.filter((u) => BOTS[u.type].sub && !u.dead && !u.inside && !seaUnseen(u));
  if (some) lifeThings(v0.x - m - 3, v0.y - m - 3, v1.x + m + 3, v1.y + m + 3); else L.things.length = 0;
  for (const G of L.shoals) if (G.awake) { const far = G.span + 2.8; G.things.length = 0; for (const o of L.things) if (Math.abs(o.x - G.x) < far && Math.abs(o.y - G.y) < far && G.things.length < 40) G.things.push(o); }
  const n = Math.min(5, Math.ceil(dt / 0.05)), h = dt / n;
  for (let q = 0; q < n; q++) {
    L.t += h;
    for (const G of L.shoals) { lifeGuide(G, h); if (G.awake) lifeSwim(G, h); }
    for (const o of L.sharks) lifeShark(o, h);
    for (const o of L.bigs) lifeBig(o, h);
    if (S.ice) iceLifeTick(h);
    if (S.reef) reefLifeTick(h);
  }
}

/* ------------------------------------------------------------------ their pictures */

/**
 * The small fish of `kind` at n pixels a picture: one canvas, sixteen pictures of a stroke across, and down it the fish as
 * bright as each of LIFE.tone, one flashing, and its soft shadow. Null till its art is in.
 */
function lifeSheet(kind, n) {
  const key = kind + n;
  let e = LIFE.pics.get(key);
  if (e) return e;
  const img = seaImg('life-' + kind), glow = LIFE.kinds[kind].cold ? seaImg('life-' + kind + '-light') : null;
  if (!img || (LIFE.kinds[kind].cold && !glow)) return null;
  const c = document.createElement('canvas'), g = c.getContext('2d'), rows = LIFE.tone.length + 2, w = n * 16, s = img.width / 4;
  c.width = w; c.height = n * rows; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  const strip = (pic) => { const q = document.createElement('canvas'), h = q.getContext('2d'); q.width = w; q.height = n; h.imageSmoothingQuality = 'high'; if (pic) for (let k = 0; k < 16; k++) h.drawImage(pic, (k & 3) * s, (k >> 2) * s, s, s, k * n, 0, n, n); return q; };
  const fish = strip(img), own = glow && strip(glow), row = strip(null), r = row.getContext('2d');
  for (let y = 0; y < rows; y++) {
    r.globalCompositeOperation = 'source-over'; r.clearRect(0, 0, w, n); r.drawImage(fish, 0, 0);
    if (y === rows - 1) { // its shadow: made small and drawn large again, so its edge is soft
      r.globalCompositeOperation = 'source-in'; r.fillStyle = 'rgb(2,8,12)'; r.fillRect(0, 0, w, n);
      const h = Math.max(4, Math.round(n / 4)), b = document.createElement('canvas'), q = b.getContext('2d'); b.width = h * 16; b.height = h; q.imageSmoothingQuality = 'high'; q.drawImage(row, 0, 0, w, n, 0, 0, h * 16, h);
      g.drawImage(b, 0, 0, h * 16, h, 0, y * n, w, n); continue;
    }
    const k = LIFE.tone[Math.min(y, LIFE.tone.length - 1)], v = [k * (0.86 + 0.14 * k), k * (0.96 + 0.04 * k), k].map((q) => Math.round(q * 255)); // (the dark is blue-green)
    r.globalCompositeOperation = 'multiply'; r.fillStyle = `rgb(${v})`; r.fillRect(0, 0, w, n);
    r.globalCompositeOperation = 'destination-in'; r.drawImage(fish, 0, 0);
    if (y === LIFE.tone.length) { r.globalCompositeOperation = 'source-atop'; r.fillStyle = 'rgba(226,246,250,0.42)'; r.fillRect(0, 0, w, n); }
    if (own) { r.globalCompositeOperation = 'lighter'; r.drawImage(own, 0, 0); }
    g.drawImage(row, 0, y * n);
  }
  e = { c, n, at: R.time };
  LIFE.pics.set(key, e);
  return e;
}

/** The soft round light about a lantern fish. */
function lifeHalo() {
  if (LIFE.halo) return LIFE.halo;
  const c = document.createElement('canvas'), g = c.getContext('2d'), q = g.createRadialGradient(24, 24, 0, 24, 24, 24);
  c.width = c.height = 48; q.addColorStop(0, 'rgba(70,214,178,0.5)'); q.addColorStop(0.35, 'rgba(48,170,150,0.2)'); q.addColorStop(1, 'rgba(30,120,120,0)'); g.fillStyle = q; g.fillRect(0, 0, 48, 48);
  return (LIFE.halo = c);
}

/** How far to the side of the way it's going a big one's back is, `u` of its body from its nose (0..1), at `ph` of its stroke (0..1), in bodies. Measured off its own pictures (renderer/tools/install_life.py): a wave with a growing swing. */
function lifeBack(kind, u, ph) {
  const W = window.SEA_ART['life-' + kind + '-back'], x = clamp(u, 0, 1) * (W[0].length - 1), i = Math.min(W[0].length - 2, x | 0), f = x - i, p = ph * Math.PI * 2;
  return (W[0][i] * (1 - f) + W[0][i + 1] * f) * Math.sin(p) + (W[1][i] * (1 - f) + W[1][i + 1] * f) * Math.cos(p);
}

/**
 * Big animal o of `kind` as it is this moment, in a canvas of its own, its head to the right: the two pictures of the
 * stroke on either side of where it is, each pushed strip by strip to where its back should be now, and bent into the
 * turn it's making, the second laid over the first as it comes nearer. Null till its art is in.
 */
function lifeBody(o, kind, z) {
  const B = LIFE[kind], img = seaImg('life-' + kind);
  if (!img || !window.SEA_ART['life-' + kind + '-back']) return null;
  const P = Math.min(B.px, Math.ceil(B.wide * z * (R.dpr || 1))), k = P / B.px, H = Math.ceil(B.tall * k * 1.3), c = o.c || (o.c = document.createElement('canvas'));
  const fine = P > 110 ? 72 : 48, ph = (Math.round(o.ph * fine) % fine) / fine, bend = Math.round(clamp(o.w / B.turn, -1.4, 1.4) * 24) / 24, key = `${P}:${ph}:${bend}`;
  if (o.key === key) return c; // (it moves on by a hair each time, some twenty or thirty times a second)
  o.key = key;
  const g = c.getContext('2d');
  if (c.width !== P || c.height !== H) { c.width = P; c.height = H; } else { g.globalAlpha = 1; g.clearRect(0, 0, P, H); }
  const at = ph * 16, a = Math.floor(at) % 16, f = clamp((at - Math.floor(at) - 0.25) * 2, 0, 1), st = Math.max(2, Math.round(P / 48)), long = (B.to - B.from) * P, top = (H - B.tall * k) / 2;
  g.imageSmoothingEnabled = true;
  for (let q = 0; q < 2; q++) { // (only the nearer one while it's near)
    if ((q ? f : 1 - f) < 0.01) continue;
    const fr = (a + q) % 16; g.globalAlpha = q && f < 1 ? f : 1;
    for (let x = 0; x < P; x += st) {
      const u = (B.to - (x + st / 2) / P) / (B.to - B.from), dy = (lifeBack(kind, u, ph) - lifeBack(kind, u, fr / 16) + bend * 0.085 * ((u - 0.38) ** 2 * 2.2 - 0.12)) * long;
      g.drawImage(img, (fr & 3) * B.px + x / k, (fr >> 2) * B.tall, st / k, B.tall, x, top + dy, st, B.tall * k);
    }
  }
  return c;
}

/** The soft shadows of `kind`, a big one's: its sixteen pictures, dark and small, in a row (made once). */
function lifeShade(kind) {
  const L = LIFE, B = L[kind], img = seaImg('life-' + kind);
  if (B.shade || !img) return B.shade;
  const w = Math.round(B.px / 7), h = Math.round(B.tall / 7), c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = (w + 2) * 16; c.height = h + 2; g.imageSmoothingQuality = 'high';
  for (let q = 0; q < 16; q++) g.drawImage(img, (q & 3) * B.px, (q >> 2) * B.tall, B.px, B.tall, q * (w + 2) + 1, 1, w, h);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgb(2,8,12)'; g.fillRect(0, 0, c.width, c.height);
  return (B.shade = { c, w: w + 2, h: h + 2, kx: (w + 2) / w, ky: (h + 2) / h });
}

/* ------------------------------------------------------------------ drawing them */

/**
 * The animals in view. pass 0: their shadows and the sharks' light, on the ground; 1: the lantern fish low among the kelp
 * (before its front leaves); 2: all the others, over the robots, the buildings and the domes.
 */
function drawLife(ctx, ox, oy, z, v0, v1, pass) {
  lifeTick(v0, v1);
  const L = LIFE;
  if (pass === 0) drawSeaBones(ctx, ox, oy, z, v0, v1);
  if (!L.k) return;
  if (pass !== 1) drawSeaDead(ctx, ox, oy, z, v0, v1, pass === 2);
  const dpr = R.dpr || 1, M = ctx.getTransform(), al = ctx.globalAlpha;
  if (z >= 9) {
    ctx.imageSmoothingEnabled = true;
    for (const G of L.shoals) {
      if (!G.awake || (pass === 1 && !G.K.cold)) continue;
      const cell = G.K.body * 1.2 * z, want = cell * 1.05 * dpr, n = L.sizes.find((q) => q >= want) || L.sizes[L.sizes.length - 1], P = lifeSheet(G.kind, n);
      if (!P) continue;
      if (pass === 0) { if (z < 30) continue; ctx.globalAlpha = al * 0.4; }
      const rows = L.tone.length, far = 0.15 + 0.9 * clamp((46 - z) / 22, 0, 1); // (brighter from far off, where each is only a few pixels)
      for (const q of G.fish) {
        if (q.x < v0.x - 0.5 || q.x > v1.x + 0.5 || q.y < v0.y - 0.6 || q.y > v1.y + 0.6 || (pass && (q.low ? 1 : 2) !== pass)) continue;
        const h = pass ? 0 : 0.07 + 0.09 * q.d, k = (cell * q.size) / n, cs = Math.cos(q.a) * k, sn = Math.sin(q.a) * k, x = ox + (q.x + h * 0.55) * z, y = oy + (q.y + h) * z;
        const lum = far + q.d * 1.5 + q.lit * 1.6 + (G.K.cold ? -0.3 : 0.25 * Math.sin(q.p * 9)), row = pass === 0 ? rows + 1 : S.reef ? rows - 1 : q.glint > 0.45 && !G.K.cold ? rows : clamp(Math.round(lum), 0, rows - 1);
        const v = G.K.reef ? (Math.abs(q.fl || 1) < 0.12 ? 0.12 : q.fl || 1) : 1; // (rolling over: reefTurnOver)
        ctx.setTransform(M.a * cs + M.c * sn, M.b * cs + M.d * sn, (M.c * cs - M.a * sn) * v, (M.d * cs - M.b * sn) * v, M.a * x + M.c * y + M.e, M.b * x + M.d * y + M.f);
        ctx.drawImage(P.c, ((q.ph * 16) & 15) * n, row * n, n, n, -n / 2, -n / 2, n, n);
      }
      if (pass && G.K.cold) { // (the cold light each throws round it)
        ctx.setTransform(M); ctx.globalCompositeOperation = 'lighter'; const g = lifeHalo(), r = z * 0.34;
        for (const q of G.fish) { if ((q.low ? 1 : 2) !== pass || q.x < v0.x - 0.5 || q.x > v1.x + 0.5 || q.y < v0.y - 0.5 || q.y > v1.y + 0.5) continue; ctx.globalAlpha = al * (0.5 + 0.2 * Math.sin(L.t * 1.3 + q.p)); ctx.drawImage(g, ox + q.x * z - r, oy + q.y * z - r, r * 2, r * 2); }
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = al;
      }
    }
    ctx.setTransform(M);
    ctx.globalAlpha = al;
  }
  if (pass === 1) return;
  if (S.ice) drawIceLife(ctx, ox, oy, z, v0, v1, pass);
  if (S.reef) drawReefLife(ctx, ox, oy, z, v0, v1, pass);
  for (const kind of ['big', 'shark']) for (const o of L[kind + 's']) {
    const B = L[kind], r = B.wide * 0.75;
    if (o.x < v0.x - r || o.x > v1.x + r || o.y < v0.y - r - 0.4 || o.y > v1.y + r) continue;
    if (pass === 0 && !lifeBody(o, kind, z)) { o.c = o.key = null; continue; }
    if (!o.c) continue;
    const w = B.wide * z, hh = (w * o.c.height) / o.c.width;
    ctx.save();
    if (pass === 0) {
      const far = kind === 'shark' ? [0.17, 0.3] : [0.13, 0.24], b = lifeShade(kind), at = o.ph * 16, f = at - Math.floor(at);
      ctx.translate(ox + (o.x + far[0]) * z, oy + (o.y + far[1]) * z); ctx.rotate(o.a); ctx.imageSmoothingEnabled = true;
      for (let q = 0; q < 2; q++) { ctx.globalAlpha = al * 0.55 * (q ? f : 1 - f); ctx.drawImage(b.c, ((Math.floor(at) + q) & 15) * b.w, 0, b.w, b.h, (-w / 2) * b.kx, (-w * B.tall * b.ky) / B.px / 2, w * b.kx, (w * B.tall * b.ky) / B.px); }
      const gl = kind === 'shark' && seaImg('life-shark-glow'); // (its lights on the silt)
      if (gl) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = al * (0.66 + 0.09 * Math.sin(L.t * 0.9 + o.pace * 40)); ctx.drawImage(gl, -w * 0.85, -w * 0.45, w * 1.7, w * 0.9); }
    } else {
      ctx.translate(ox + o.x * z, oy + o.y * z); ctx.rotate(o.a); ctx.imageSmoothingEnabled = true;
      ctx.drawImage(o.c, -w / 2, -hh / 2, w, hh);
    }
    ctx.restore();
  }
}

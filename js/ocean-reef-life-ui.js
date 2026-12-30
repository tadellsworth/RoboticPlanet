'use strict';
/*
 * The Sunlit Reef's own animals (ART_GUIDE, The Sunlit Reef: the sea life). Schools of bright fish swim as the shoals of
 * js/ocean-life-ui.js do (LIFE.kinds, below); here are the others. Pictures: renderer/blend/reef/life.py, life_game.py.
 *
 * To look at only, like those: read from S, never written to it, with random numbers of their own (lifeRnd). An explosion
 * near by sends them off.
 *
 * - The whale shark crosses the map once each high tide and is gone before the water drops. Manta rays come in pairs then.
 * - Dolphins swim beside your submarines for a while. Blacktip sharks patrol the gaps at low tide, the reefs at high.
 * - Turtles graze in the seagrass. An octopus sits by the coral and changes color when a robot passes.
 * - Pink jellyfish drift. Giant clams snap shut when someone comes near. Clownfish keep to their anemones.
 * - Crabs come out on the coral at low tide.
 */
const REEF_LIFE = {
  of: null, k: -1, whale: null, whaleAt: -1, mantas: [], dolphins: [], sharks: [], turtles: [], octos: [], jellies: [], clams: [], crabs: [], homes: [], none: null, away: 0,
  // How many at Auto: tiles of map to one.
  per: { sharks: 1150, turtles: 700, octos: 1150, jellies: 300, clams: 380, crabs: 300, homes: 420 },
  // The slow ones' pictures (thirty-two, eight by four; `n` 16: four by four): size in tiles across, height to width.
  pics: { turtle: { wide: 1.75, k: 1, n: 32 }, manta: { wide: 4.3, k: 0.9, n: 32 }, dolphin: { wide: 3.05, k: 0.5625, n: 32 }, octopus: { wide: 1.45, k: 1, n: 32 }, jelly2: { wide: 1.3, k: 1, n: 32 }, clam: { wide: 1.0, k: 1, n: 16 }, crab: { wide: 0.62, k: 1, n: 16 }, clown: { wide: 0.42, k: 1, n: 16 } },
  shy: ['rgba(238,222,186,0.72)', 'rgba(60,96,120,0.62)', 'rgba(250,250,244,0.6)', 'rgba(120,40,110,0.55)'], // an octopus's other colors
};
Object.assign(LIFE.kinds, {
  bluetang: { n: [12, 20], body: 0.42, room: 0.42, pace: 0.56, beat: 1.7, turn: 1, reef: true },
  yellowtang: { n: [14, 24], body: 0.38, room: 0.38, pace: 0.5, beat: 1.8, turn: 1, reef: true },
  anthias: { n: [24, 40], body: 0.29, room: 0.29, pace: 0.46, beat: 2.2, turn: 1.1, reef: true },
  parrot: { n: [4, 7], body: 0.62, room: 0.66, pace: 0.42, beat: 1.2, turn: 0.8, reef: true },
  angel: { n: [2, 5], body: 0.52, room: 0.58, pace: 0.34, beat: 1.1, turn: 0.8, reef: true },
});
// The big ones (lifeGlide, lifeBody). The turtle, manta and dolphin go the same way, but show their pictures as they are.
Object.assign(LIFE, {
  reefshark: { body: 2.2, pace: 0.55, beat: 0.42, turn: 0.4, wide: 3.17, px: 288, tall: 160, from: 0.097, to: 0.875 },
  whale: { body: 6, pace: 0.62, beat: 0.17, turn: 0.13, wide: 8.7, px: 512, tall: 288, from: 0.092, to: 0.881 },
  turtle: { pace: 0.3, beat: 0.22, turn: 0.35 }, manta: { pace: 0.6, beat: 0.2, turn: 0.25 }, dolphin: { pace: 0.95, beat: 0.62, turn: 0.75 },
});
/** Another map: nobody. */
function reefLifeDrop() { Object.assign(REEF_LIFE, { of: null, k: -1, whale: null, whaleAt: -1, mantas: [], dolphins: [], sharks: [], turtles: [], octos: [], jellies: [], clams: [], crabs: [], homes: [], none: null }); }
/** How many schools of each kind, of n (lifeStart). */
function reefSchools(n) { const k = (v) => Math.round(n * v); return { anthias: k(0.24), yellowtang: k(0.2), bluetang: k(0.2), parrot: k(0.13), angel: k(0.13), silver: k(0.1) }; }
/** Where they like to be (lifeLand): the sand beside the reefs. */
function reefShore(t) { return !coralWas(t) && (coralWas(t - 1) || coralWas(t + 1) || coralWas(t - S.W) || coralWas(t + S.W)); }

/** Somewhere of `from` (tiles; null: anywhere) that is open, the best of a few by `score`. */
function reefPick(from, gap, score) {
  let best = null, bs = -1e9;
  for (let q = 0; q < 18; q++) {
    let x, y; if (from && from.length) { const t = from[(lifeRnd() * from.length) | 0]; x = (t % S.W) + 0.2 + 0.6 * lifeRnd(); y = ((t / S.W) | 0) + 0.2 + 0.6 * lifeRnd(); } else { x = 2 + lifeRnd() * (S.W - 4); y = 2 + lifeRnd() * (S.H - 4); }
    if (!lifeOpen(x, y, gap)) continue;
    const s = score(x, y); if (s > bs) { bs = s; best = [x, y]; }
  }
  return best;
}
/** This map's animals, as many as the Graphics step has room for. */
function reefLifeStart(k) {
  const L = REEF_LIFE, new_ = L.of !== S; if (new_) { reefLifeDrop(); L.of = S; L.none = new Float32Array(LIFE.land.wall.length); }
  L.k = k; const area = S.W * S.H, rim = LIFE.land.rim, grass = LIFE.land.dark, R1 = lifeRnd;
  const one = (p, more) => ({ x: p[0], y: p[1], a: R1() * 6.28, w: 0, v: 0.2, ph: R1(), pace: 0.9 + 0.2 * R1(), size: 0.88 + 0.24 * R1(), to: null, till: 0, scare: 0, fa: 0, ...more });
  const fill = (name, from, gap, room, more) => { const A = L[name], n = Math.round((area / L.per[name]) * k); A.length = Math.min(A.length, n); while (A.length < n) { const p = reefPick(from, gap, (x, y) => Math.min(room, ...A.map((o) => Math.hypot(o.x - x, o.y - y))) + R1()); if (!p) break; A.push(one(p, more && more())); } };
  fill('sharks', rim, 1, 14); fill('turtles', grass, 0.6, 9, () => ({ graze: 10 + 20 * R1() })); fill('jellies', null, 0.8, 7);
  fill('octos', rim, 0.8, 12, () => ({ hue: 0, wear: 0 })); fill('clams', rim, 0.6, 8, () => ({ shut: 0, want: 0, size: 0.75 + 0.45 * R1() })); fill('crabs', rim, 0.5, 5, () => ({ go: 0, size: 0.8 + 0.4 * R1() }));
  fill('homes', rim, 0.6, 8, () => { const F = [], n = 2 + ((R1() * 3) | 0); for (let q = 0; q < n; q++) F.push({ p: R1() * 6.28, r: 0.2 + 0.2 * R1(), s: 0.8 + 0.4 * R1(), x: 0, y: 0, a: 0, ph: R1(), fl: 1 }); return { fish: F, hide: 0, size: 0.8 + 0.25 * R1() }; });
  const nd = k ? (k < 0.7 ? 2 : 3) : 0; L.dolphins.length = Math.min(L.dolphins.length, nd);
  if (L.dolphins.length < nd) { const p = reefPick(null, 1.5, () => R1()) || [S.W / 2, S.H / 2]; while (L.dolphins.length < nd) L.dolphins.push(one([p[0] + R1() * 2, p[1] + R1() * 2])); }
}

/** What went off at (x, y), felt `r` tiles off (lifeHear). */
function reefLifeHear(x, y, r) {
  const L = REEF_LIFE; if (L.of !== S) return;
  for (const A of [L.sharks, L.turtles, L.dolphins, L.mantas, L.octos, L.crabs, L.whale ? [L.whale] : []]) for (const o of A) if (Math.hypot(o.x - x, o.y - y) < r + 1) { o.scare = 3; o.fa = Math.atan2(o.y - y, o.x - x); o.to = null; o.graze = 0; }
  for (const o of L.clams) if (Math.hypot(o.x - x, o.y - y) < r) o.want = 7;
  for (const o of L.homes) if (Math.hypot(o.x - x, o.y - y) < r) o.hide = 6;
  if (L.dolphins.some((o) => o.scare > 2.9)) L.away = LIFE.t + 40;
}

/** o of LIFE[kind] swims on toward (tx, ty), round the domes (and, unless `free`, the rock and the map's edge). */
function reefGo(o, kind, tx, ty, gap, dt, hurry, free) {
  let wx = tx - o.x, wy = ty - o.y; const l = Math.hypot(wx, wy) || 1, land = LIFE.land, wall = land.wall; wx /= l; wy /= l;
  if (o.scare) { wx = Math.cos(o.fa); wy = Math.sin(o.fa); }
  if (free) land.wall = REEF_LIFE.none;
  lifeRound(o.x, o.y, wx, wy, gap, 2 + gap); lifeGlide(o, LIFE[kind], _way[0], _way[1], dt, o.scare ? Math.max(1, hurry) : hurry); lifeOut(o, gap * 0.75, dt);
  land.wall = wall;
}
/** Is o there, or has it been long enough on its way? */
function reefThere(o, d) { return !o.to || LIFE.t > o.till || Math.hypot(o.to[0] - o.x, o.to[1] - o.y) < d; }
/** The tiles off the map o is. */
function reefOut(o) { return Math.max(0, -o.x, -o.y, o.x - S.W, o.y - S.H); }
/** The nearest robot or submarine to be seen within r of o, or null. */
function reefNear(o, r) { let best = null, bd = r; for (const q of LIFE.things) { if (q.k > 2.5 || q.lamp) continue; const d = Math.hypot(q.x - o.x, q.y - o.y) - q.r; if (d < bd) { bd = d; best = q; } } return best; }
const reefAhead = (o, x, y) => Math.abs(lifeTurn(Math.atan2(y - o.y, x - o.x) - o.a));

/** Everyone goes on by dt (lifeTick). */
function reefLifeTick(dt) {
  const L = REEF_LIFE, t = LIFE.t, R1 = lifeRnd; if (L.of !== S || L.k !== LIFE.k) reefLifeStart(LIFE.k); if (!LIFE.k) return;
  const T = reefTide(), high = T.ph === 'high' && !T.warn, rim = LIFE.land.rim, all = [L.sharks, L.turtles, L.dolphins, L.mantas, L.octos, L.crabs];
  for (const A of all) for (const o of A) if (o.scare) o.scare = Math.max(0, o.scare - dt);
  // The whale shark: in over the top or the bottom of the map and out on the other side, once each high tide.
  const turn = Math.floor(S.time / 600);
  if (!L.whale && high && T.left > 100 && L.whaleAt !== turn) { L.whaleAt = turn; const up = R1() < 0.5, x = S.W * (0.2 + 0.6 * R1()); L.whale = { x, y: up ? S.H + 5 : -5, to: [S.W * (0.2 + 0.6 * R1()), up ? -9 : S.H + 9], a: up ? -1.57 : 1.57, w: 0, v: LIFE.whale.pace, ph: R1(), pace: 1, scare: 0, fa: 0 }; }
  if (L.whale) { const o = L.whale, up = o.to && o.to[1] < 0; o.scare = Math.max(0, o.scare - dt); if (!o.to) o.to = [clamp(o.x + Math.cos(o.a) * 20, 8, S.W - 8), Math.sin(o.a) < 0 ? -9 : S.H + 9]; reefGo(o, 'whale', o.to[0], o.to[1], 2, dt, T.ph === 'high' && !up && T.left < 20 ? 0.4 : 0, true); if (reefOut(o) > 5.5) L.whale = null; }
  // Manta rays, two by two.
  const pairs = LIFE.k < 0.7 ? 1 : 2;
  if (high && T.left > 60 && L.mantas.length < pairs * 2 && R1() < dt * 0.25) { const left = R1() < 0.5, y = S.H * (0.15 + 0.7 * R1()), lead = { x: left ? -3 : S.W + 3, y, a: left ? 0 : 3.14, w: 0, v: 0.6, ph: R1(), pace: 1, size: 1, to: null, till: 0, scare: 0, fa: 0, lead: null }; L.mantas.push(lead, { ...lead, y: y + 2.6, x: lead.x + (left ? -1.6 : 1.6), ph: R1(), pace: 1.04, size: 0.86, lead }); }
  for (const o of L.mantas) {
    if (!high) { if (!o.out) { o.out = true; o.to = [o.x < S.W / 2 ? -8 : S.W + 8, o.y + 6 * (R1() - 0.5)]; } if (!o.to) o.to = [Math.cos(o.a) < 0 ? -8 : S.W + 8, o.y]; }
    else if (o.lead) { const p = o.lead; o.to = [p.x + Math.cos(p.a) * 2 - Math.sin(p.a) * 2.7, p.y + Math.sin(p.a) * 2 + Math.cos(p.a) * 2.7]; }
    else if (reefThere(o, 2)) { o.to = reefPick(null, 2.4, (x, y) => R1() - reefAhead(o, x, y) * 0.7 - Math.max(0, 16 - Math.min(16, ...L.mantas.filter((p) => p !== o && p.lead !== o).map((p) => Math.hypot(p.x - x, p.y - y)))) * 0.15 - Math.max(0, 8 - Math.hypot(x - o.x, y - o.y)) * 0.2); o.till = t + 40; if (!o.to) o.to = [S.W / 2, S.H / 2]; }
    reefGo(o, 'manta', o.to[0], o.to[1], 1.8, dt, o.out ? 0.35 : o.lead && Math.hypot(o.to[0] - o.x, o.to[1] - o.y) > 3 ? 0.3 : 0, true);
  }
  L.mantas = L.mantas.filter((o) => !(o.out && reefOut(o) > 3.5));
  // Dolphins: beside a submarine of yours (or, watching, anyone's) for a while, then off by themselves.
  if (L.dolphins.length) {
    const D = L.dolphins[0]; let sub = L.sub && LIFE.subs.includes(L.sub) && t < L.subTill ? L.sub : null;
    if (L.sub && !sub) { L.sub = null; L.away = t + 25 + 25 * R1(); }
    if (!sub && t > L.away) { let bd = 16; for (const u of LIFE.subs) { const d = Math.hypot(u.x - D.x, u.y - D.y); if ((UI.watch || u.owner === ME) && d < bd) { bd = d; sub = u; } } if (sub) { L.sub = sub; L.subTill = t + 45 + 30 * R1(); } }
    L.dolphins.forEach((o, n) => {
      let hurry = 0;
      if (sub) { const a = sub.rface !== undefined ? sub.rface : sub.face || 0, side = n % 2 ? 1 : -1, still = !sub.path || !sub.path.length, turn_ = still ? t * 0.35 + n * 2.1 : 0, c = Math.cos(a + turn_), s = Math.sin(a + turn_), f = still ? 1.9 : 1.4 - n * 0.7, b = still ? 0 : side * 1.35; o.to = [sub.x + c * f - s * b, sub.y + s * f + c * b]; o.till = t + 1; const d = Math.hypot(o.to[0] - o.x, o.to[1] - o.y); hurry = clamp((d - 1) * 0.25, still ? 0 : -0.1, 0.8); }
      else if (n) { const p = D; o.to = [p.x - Math.cos(p.a) * 0.9 * n - Math.sin(p.a) * (n % 2 ? 1.1 : -1.1), p.y - Math.sin(p.a) * 0.9 * n + Math.cos(p.a) * (n % 2 ? 1.1 : -1.1)]; hurry = clamp((Math.hypot(o.to[0] - o.x, o.to[1] - o.y) - 0.8) * 0.25, -0.12, 0.6); }
      else if (reefThere(o, 1.6)) { o.to = reefPick(null, 1.6, (x, y) => R1() - reefAhead(o, x, y) * 0.6 - Math.max(0, 9 - Math.hypot(x - o.x, y - o.y)) * 0.2) || [S.W / 2, S.H / 2]; o.till = t + 30; }
      reefGo(o, 'dolphin', o.to[0], o.to[1], 1.1, dt, hurry); reefApart(o, L.dolphins, 1.1, dt);
    });
  }
  // Sharks: from gap to gap at low tide, along the reefs at high.
  const gaps = S.ocean.reef.gaps;
  for (const o of L.sharks) {
    if (reefThere(o, 1.3)) {
      const low = T.ph === 'low' || T.ph === 'rise', p = low && o.to && o.gap && R1() < 0.75 ? o.gap : low && gaps.length ? gaps.slice().sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y))[Math.min(gaps.length - 1, (R1() * 2.4) | 0)] : null;
      o.gap = p; if (p) { o.leg = (o.leg || 0) + 1; const s = o.leg % 2 ? 1 : -1, b = 2.6 + 1.6 * R1(); o.to = [p.x + 0.5 + p.dx * b * s + (R1() - 0.5), p.y + 0.5 + p.dy * b * s + (R1() - 0.5)]; } else o.to = reefPick(rim, 1, (x, y) => R1() - reefAhead(o, x, y) * 0.6 - Math.abs(Math.hypot(x - o.x, y - o.y) - 6) * 0.25);
      o.till = t + 26; if (!o.to) o.to = [o.x + Math.cos(o.a) * 4, o.y + Math.sin(o.a) * 4];
    }
    reefGo(o, 'reefshark', o.to[0], o.to[1], 1, dt, 0); reefApart(o, L.sharks, 2.4, dt);
  }
  // Turtles: a while in one patch of seagrass, hardly moving, then on to another.
  for (const o of L.turtles) {
    if (o.graze > 0) { o.graze -= dt; o.v += (0.04 - o.v) * Math.min(1, dt); o.w += (0.1 * Math.sin(t * 0.21 + o.pace * 60) - o.w) * Math.min(1, dt); o.a = lifeTurn(o.a + o.w * dt); o.x += Math.cos(o.a) * o.v * dt; o.y += Math.sin(o.a) * o.v * dt; o.ph = (o.ph + dt * 0.05) % 1; if (o.graze <= 0) o.to = null; continue; }
    if (reefThere(o, 0.7)) { if (o.to && !o.scare && LIFE.t <= o.till && o.at) { o.graze = 22 + 30 * R1(); o.at = false; continue; } o.to = reefPick(LIFE.land.dark, 0.6, (x, y) => { const d = Math.hypot(x - o.x, y - o.y); return R1() * 3 - reefAhead(o, x, y) * 0.5 - Math.abs(d - 9) * 0.15; }); o.at = !!o.to; o.till = t + 90; if (!o.to) o.to = [o.x + 3 * (R1() - 0.5), o.y + 3 * (R1() - 0.5)]; }
    reefGo(o, 'turtle', o.to[0], o.to[1], 0.8, dt, 0); reefApart(o, L.turtles, 1.2, dt);
  }
  // Octopuses: still by the coral; pale, dark, white or plum while somebody is near; now and then they crawl on.
  for (const o of L.octos) {
    const by = reefNear(o, 2.6); if ((by || o.scare) && !o.seen) { o.seen = true; o.wear = (o.wear + 1 + ((R1() * 3) | 0)) % 4; } if (!by && !o.scare && o.hue < 0.02) o.seen = false;
    o.hue += ((by || o.scare ? 1 : 0) - o.hue) * Math.min(1, dt * (by || o.scare ? 2.4 : 0.35));
    if (!o.to && (o.scare > 2.5 || R1() < dt / 45)) { o.to = reefPick(rim, 0.7, (x, y) => -Math.abs(Math.hypot(x - o.x, y - o.y) - 3) + R1()); o.till = t + 24; }
    if (o.to && reefThere(o, 0.25)) o.to = null;
    if (o.to) { const a = Math.atan2(o.to[1] - o.y, o.to[0] - o.x), e = lifeTurn(a - o.a); o.a = lifeTurn(o.a + clamp(e, -0.9, 0.9) * dt); o.v += ((o.scare ? 0.9 : 0.22) - o.v) * Math.min(1, dt * 2); o.x += Math.cos(a) * o.v * dt; o.y += Math.sin(a) * o.v * dt; } else o.v = 0;
    lifeOut(o, 0.6, dt); o.ph = (o.ph + dt * (0.09 + 0.3 * Math.min(1, o.v * 2))) % 1;
  }
  // Jellyfish: a push with each beat of the bell, then they glide.
  for (const o of L.jellies) {
    if (reefThere(o, 0.8)) { o.to = reefPick(null, 0.8, (x, y) => R1() - Math.abs(Math.hypot(x - o.x, y - o.y) - 4) * 0.3) || [o.x, o.y]; o.till = t + 80; }
    lifeRound(o.x, o.y, o.to[0] - o.x, o.to[1] - o.y, 0.6, 1.4); const e = lifeTurn(Math.atan2(_way[1], _way[0]) - o.a), push = Math.max(0, Math.sin(o.ph * 6.283));
    o.w += (clamp(e * 0.5, -0.22, 0.22) - o.w) * Math.min(1, dt * 0.8); o.a = lifeTurn(o.a + o.w * dt); o.v += (0.13 * o.pace * (0.35 + 2.1 * push) - o.v) * Math.min(1, dt * (push ? 2.6 : 0.8));
    o.x += Math.cos(o.a) * o.v * dt; o.y += Math.sin(o.a) * o.v * dt; o.ph = (o.ph + dt * 0.27 * o.pace) % 1; lifeOut(o, 0.6, dt);
  }
  // Clams: shut in a moment, open again slowly.
  for (const o of L.clams) { if (reefNear(o, 1.15)) o.want = Math.max(o.want, 4 + o.size * 2); o.want = Math.max(0, o.want - dt); const to = o.want ? 1 : 0.07 + 0.06 * Math.sin(t * 0.5 + o.pace * 70); o.shut += (to - o.shut) * Math.min(1, dt * (o.want ? 11 : 0.55)); }
  // Crabs: out at low tide, sideways a little way at a time.
  const out = T.lvl < 0.35; L.dry = clamp((L.dry || 0) + (out ? dt : -dt) * 0.4, 0, 1);
  if (L.dry > 0) for (const o of L.crabs) {
    o.go -= dt; if (o.go < -1.5 - 5 * o.pace * (o.scare ? 0 : 1) || (o.scare > 2.8 && o.go < 0)) { o.go = 0.5 + 0.9 * R1(); o.b = (R1() < 0.5 ? 1 : -1) * (1.57 + 0.5 * (R1() - 0.5)); }
    const v = o.go > 0 ? (o.scare ? 1 : 0.42) : 0; o.v += (v - o.v) * Math.min(1, dt * 9);
    if (o.v > 0.01) { const x = o.x + Math.cos(o.a + o.b) * o.v * dt, y = o.y + Math.sin(o.a + o.b) * o.v * dt; if (inMap(Math.floor(x), Math.floor(y)) && rimBy(x, y) && lifeOpen(x, y, 0.4)) { o.x = x; o.y = y; } else { o.go = 0; o.a = lifeTurn(o.a + dt * 3); } o.ph = (o.ph + dt * 2.2) % 1; }
  }
  // Clownfish: round and about their anemone, close in when anyone is near.
  for (const o of L.homes) { o.hide = Math.max(0, o.hide - dt); if (reefNear(o, 1.2)) o.hide = Math.max(o.hide, 2); const r = o.hide ? 0.25 : 1; o.in = (o.in === undefined ? 1 : o.in) + (r - (o.in === undefined ? 1 : o.in)) * Math.min(1, dt * (o.hide ? 5 : 0.8));
    for (const q of o.fish) { const p = t * 0.42 * q.s + q.p, x = Math.cos(p) * q.r * 1.7 * o.in + 0.06 * Math.sin(t * 1.7 + q.p), y = Math.sin(p * 1.6 + q.p) * q.r * o.in - 0.05, dx = x - q.x, dy = y - q.y; if (Math.hypot(dx, dy) > 0.001 * dt) q.a = lifeTurn(q.a + lifeTurn(Math.atan2(dy, dx) - q.a) * Math.min(1, dt * 4)); q.x = x; q.y = y; q.ph = (q.ph + dt * 1.8) % 1; reefTurnOver(q, dt); } }
}
/** Is there coral at or right beside (x, y)? */
function rimBy(x, y) { const t = tIdx(Math.floor(x), Math.floor(y)); return coralWas(t) || reefShore(t); }
/** Room between o and the others of its kind. */
function reefApart(o, A, d0, dt) { for (const p of A) if (p !== o) { const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy); if (d < d0 && d > 1e-3) { const k = ((1 - d / d0) * 0.5 * dt) / d; o.x += dx * k; o.y += dy * k; } } }
/** A fish is drawn lying a little on its side, its back up the screen: it rolls over when it turns to go the other way (q.fl: 1 to -1). */
function reefTurnOver(q, dt) { const c = Math.cos(q.a), to = q.fl === undefined ? (c < 0 ? -1 : 1) : Math.abs(c) < 0.18 ? Math.sign(q.to_ || q.fl || 1) : Math.sign(c); q.to_ = to; if (q.fl === undefined) q.fl = to; else q.fl += clamp(to - q.fl, -dt * 5, dt * 5); }

/* ------------------------------------------------------------------ drawing them */

/** A soft dark picture of `kind`'s nth frame, for its shadow (made once each). */
function reefShade(kind, n) {
  const P = REEF_LIFE.pics[kind], key = 'shade:' + kind + n; let c = LIFE.pics.get(key); if (c) return c;
  const im = seaImg('life-' + kind); if (!im) return null; const cols = P.n / 4, w = im.width / cols, h = im.height / 4, W = Math.max(10, Math.round(w / 6)), H = Math.max(8, Math.round(h / 6)), g = (c = document.createElement('canvas')).getContext('2d');
  c.width = W; c.height = H; g.imageSmoothingQuality = 'high'; g.drawImage(im, (n % cols) * w, ((n / cols) | 0) * h, w, h, 0, 0, W, H); g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgb(16,62,70)'; g.fillRect(0, 0, W, H); LIFE.pics.set(key, c); return c;
}
/** `kind` at (x, y) on the screen, its way a, `size` of its usual size, at `ph` of its stroke (0..1), between its two nearest pictures. `shade`: its shadow; `fl`: turned over; `tint`: another color over it, [color, how much]. */
function reefDraw(ctx, kind, x, y, a, size, ph, z, al, shade, fl = 1, tint = null) {
  const P = REEF_LIFE.pics[kind], im = seaImg('life-' + kind); if (!im || al < 0.02) return;
  const cols = P.n / 4, sw = im.width / cols, sh = im.height / 4, w = P.wide * size * z, h = w * P.k, at = ph * P.n, n = Math.floor(at) % P.n, f = at - Math.floor(at);
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); if (fl !== 1) ctx.scale(1, Math.abs(fl) < 0.12 ? 0.12 * (Math.sign(fl) || 1) : fl);
  ctx.imageSmoothingEnabled = true;
  if (shade) { const c = reefShade(kind, n - (n % 4)); if (c) { ctx.globalAlpha = al; ctx.drawImage(c, -w / 2, -h / 2, w, h); } }
  else if (tint && tint[1] > 0.02) {
    const c = REEF_LIFE.ink || (REEF_LIFE.ink = document.createElement('canvas')), g = c.getContext('2d'); c.width = sw; c.height = sh; g.drawImage(im, (n % cols) * sw, ((n / cols) | 0) * sh, sw, sh, 0, 0, sw, sh); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = tint[1]; g.fillStyle = tint[0]; g.fillRect(0, 0, sw, sh);
    ctx.globalAlpha = al; ctx.drawImage(c, -w / 2, -h / 2, w, h);
  } else for (let q = 0; q < 2; q++) { if (q && (f < 0.06 || w < 26)) break; const m = (n + q) % P.n; ctx.globalAlpha = q ? al * f : al; ctx.drawImage(im, (m % cols) * sw, ((m / cols) | 0) * sh, sw, sh, -w / 2, -h / 2, w, h); }
  ctx.restore();
}
/** They are drawn (drawLife): pass 0 shadows, and those that live on the sand; pass 2 over everything on it. */
function drawReefLife(ctx, ox, oy, z, v0, v1, pass) {
  const L = REEF_LIFE; if (L.of !== S || !LIFE.k || pass === 1 || z < 6) return;
  const al = ctx.globalAlpha, see = (o, r) => o.x > v0.x - r && o.x < v1.x + r && o.y > v0.y - r && o.y < v1.y + r, X = (o, d = 0) => ox + (o.x + d) * z, Y = (o, d = 0) => oy + (o.y + d) * z, T = LIFE.t;
  if (pass === 0) {
    if (z >= 10) {
      const an = seaImg('reef-bit-7'), B = an && window.SEA_ART['reef-bit-7'];
      for (const o of L.homes) if (see(o, 1)) { if (an) { const k = 1.05 * o.size * z, w = (B[2] - B[0]) * k, h = (B[3] - B[1]) * k; ctx.save(); ctx.translate(X(o), Y(o, 0.1)); ctx.globalAlpha = al * 0.35; ctx.fillStyle = 'rgb(16,62,70)'; ctx.beginPath(); ctx.ellipse(w * 0.08, h * 0.16, w * 0.46, h * 0.4, 0, 0, 7); ctx.fill(); ctx.globalAlpha = al; ctx.transform(1, 0, 0.07 * Math.sin(T * 0.8 + o.pace * 50), 1 + 0.03 * Math.sin(T * 0.6 + o.pace * 30), 0, 0); ctx.drawImage(an, -w / 2, -h / 2, w, h); ctx.restore(); }
        for (const q of o.fish) { const x = ox + (o.x + q.x) * z, y = oy + (o.y + q.y - 0.1) * z; reefDraw(ctx, 'clown', x + 0.05 * z, y + 0.09 * z, q.a, q.s, q.ph, z, al * 0.3, true, q.fl); reefDraw(ctx, 'clown', x, y, q.a, q.s, q.ph, z, al, false, q.fl); } }
      for (const o of L.clams) if (see(o, 1)) { reefDraw(ctx, 'clam', X(o, 0.06), Y(o, 0.1), 0.6 * Math.sin(o.pace * 90), o.size, 0, z, al * 0.4, true); reefDraw(ctx, 'clam', X(o), Y(o), 0.6 * Math.sin(o.pace * 90), o.size, 0.5 * clamp(o.shut, 0, 0.999), z, al, false); }
      for (const o of L.octos) if (see(o, 1)) { reefDraw(ctx, 'octopus', X(o, 0.06), Y(o, 0.1), o.a, o.size, o.ph, z, al * 0.38, true); reefDraw(ctx, 'octopus', X(o), Y(o), o.a, o.size, o.ph, z, al, false, 1, [L.shy[o.wear], Math.round(o.hue * 20) / 20]); }
      if (L.dry > 0) for (const o of L.crabs) if (see(o, 1)) { reefDraw(ctx, 'crab', X(o, 0.03), Y(o, 0.06), o.a, o.size, o.ph, z, al * 0.4 * L.dry, true); reefDraw(ctx, 'crab', X(o), Y(o), o.a, o.size, o.ph, z, al * L.dry, false); }
    }
  }
  const off = (o) => al * clamp(1 - reefOut(o) / 3, 0, 1), sh = pass === 0;
  for (const o of L.turtles) if (see(o, 1.6)) { const up = o.graze > 0 ? 0.35 : 1; o.up = o.up === undefined ? up : o.up + (up - o.up) * 0.02; reefDraw(ctx, 'turtle', X(o, sh ? 0.2 * o.up : 0), Y(o, sh ? 0.34 * o.up : 0), o.a, o.size, o.ph, z, sh ? al * 0.34 : al, sh); }
  for (const o of L.jellies) if (see(o, 1.4)) reefDraw(ctx, 'jelly2', X(o, sh ? 0.2 : 0), Y(o, sh ? 0.4 : 0), o.a, o.size * 0.85, o.ph, z, al * (sh ? 0.2 : 0.86), sh);
  const big = (kind, o) => {
    const B = LIFE[kind], r = B.wide * 0.75; if (!see(o, r)) { o.c = o.key = null; return; }
    if (sh ? !lifeBody(o, kind, z) : !o.c) return;
    const w = B.wide * z * (o.size || 1), hh = (w * o.c.height) / o.c.width, d = kind === 'whale' ? [0.5, 0.95] : [0.24, 0.42]; ctx.save(); ctx.imageSmoothingEnabled = true;
    if (sh) { const b = lifeShade(kind), at = o.ph * 16, f = at - Math.floor(at); ctx.translate(X(o, d[0]), Y(o, d[1])); ctx.rotate(o.a); for (let q = 0; q < 2; q++) { ctx.globalAlpha = off(o) * 0.36 * (q ? f : 1 - f); ctx.drawImage(b.c, ((Math.floor(at) + q) & 15) * b.w, 0, b.w, b.h, (-w / 2) * b.kx, (-w * B.tall * b.ky) / B.px / 2, w * b.kx, (w * B.tall * b.ky) / B.px); } }
    else { ctx.translate(X(o), Y(o)); ctx.rotate(o.a); ctx.globalAlpha = off(o); ctx.drawImage(o.c, -w / 2, -hh / 2, w, hh); }
    ctx.restore();
  };
  for (const o of L.sharks) big('reefshark', o);
  for (const o of L.dolphins) if (see(o, 2)) reefDraw(ctx, 'dolphin', X(o, sh ? 0.26 : 0), Y(o, sh ? 0.46 : 0), o.a, o.size, o.ph, z, sh ? al * 0.34 : al, sh);
  for (const o of L.mantas) if (see(o, 3)) reefDraw(ctx, 'manta', X(o, sh ? 0.42 : 0), Y(o, sh ? 0.8 : 0), o.a, o.size, o.ph, z, off(o) * (sh ? 0.34 : 1), sh);
  if (L.whale) big('whale', L.whale);
}

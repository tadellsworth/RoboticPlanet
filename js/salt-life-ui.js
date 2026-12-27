'use strict';
/*
 * The Salt Mirror's animals (the owner's picks, Dec 26 2026; ART_GUIDE, The Salt Mirror: the animals): salt flamingos and
 * salt shrimp. Pictures: renderer/tools/render_salt_life.sh. js/salt-ui.js draws them with the rest of the map (saltSky,
 * saltUnder, saltOver).
 *
 * To look at only: read from S, never written to it, with random numbers of their own (lifeRnd, js/ocean-life-ui.js).
 *
 * - The flamingos stand in the shallow water in flocks: they feed, look about, wade and sleep. When any robot comes within
 *   `near` tiles of one, hidden by the shimmer or not, the whole flock runs up into the air and makes for another of its
 *   places, one with no robot near. With none left it goes off the map, and comes back later. Fire and explosions do the same.
 * - The shrimp swim in the deep brine, and dart off when something goes off near by.
 */

const SALT_LIFE = {
  of: null, k: -1, t: 0, at: -1, look: 0, seen: new WeakSet(), places: [], flocks: [], birds: [], pools: [], shrimp: [], drops: [],
  step: { saver: 0, auto: 1, high: 1.25, ultra: 1.5 }, // how many, by the Graphics step (as LIFE.step)
  flock: 850, few: 5, most: 8, brine: 3.4, // tiles of map to a flock, how many birds in one, and tiles of brine to a shrimp
  near: 5, calm: 8, apart: 8, base: 12, // tiles: a robot this near sends them off; none this near where they come down; between two of their places; and from a Command Base
  room: [2.8, 1.7], // half the size of a place
  B: { unit: 0.17, walk: 0.27, fly: 2.8, turn: 2.3, high: 1.5 }, // a flamingo: a unit of its picture in tiles; tiles a second, wading and flying; how fast it turns, and how high it flies
  Q: { size: 1.075, pace: 0.34, dart: 2.1, turn: 2.6 }, // a shrimp's picture in tiles, how fast it swims and darts, and turns
  STAND: { look: 0, down: 6, feed: 15, walk: 23, wade: 35, rest: 46, turn: 54 }, // where each starts in life-stand (down and rest count from 1)
  fear: { boom: 7, flash: 6, muzzle: 5, tracer: 4, railshot: 6, chain: 5, arc: 4, flame: 5, collapse: 8, quake: 9, crater: 8, pulsebeam: 6, flak: 6, nuke: 40, saltbreak: 7, saltcrack: 3 }, // how far (tiles) what goes off is felt
  tone: [0.23, 0.26, 0.40], // a flying bird by night
};

/* ------------------------------------------------------------------ where they can be */

/** Is (x, y) shallow water with nothing in it, clear of the shore and the brine? */
function saltLifeWater(x, y) {
  const i = Math.floor(x), j = Math.floor(y); if (i < 1 || j < 1 || i > S.W - 2 || j > S.H - 2) return false;
  const t = tIdx(i, j), V = saltLay(); return saltOpen(t) && !S.res[t] && S.salt.hole[t] === undefined && V.at(V.firm, x, y) < -0.5 && V.at(V.eye, x, y) < -0.4;
}
/** Is a whole place round (x, y) like that? */
function saltLifeRoom(x, y) { const [a, b] = SALT_LIFE.room; for (let k = 0; k < 8; k++) if (!saltLifeWater(x + Math.cos(k * 0.7854) * a, y + Math.sin(k * 0.7854) * b)) return false; return saltLifeWater(x, y); }
/** Is any robot within r tiles of (x, y)? One that is hidden counts. */
function saltLifeBot(x, y, r) { for (const u of S.bots) if (!u.dead && !u.inside && !u.under && Math.abs(u.x - x) < r && dist2(u.x, u.y, x, y) < r * r) return u; return null; }
/** The flocks' places, the same on every screen: open, wet, away from the bases, each with its twin across the map. */
function saltLifePlaces() {
  const L = SALT_LIFE, W = S.W, H = S.H, N = W * H, V = saltLay(), out = [], all = [], homes = [[SALT.base[0] * W / 48, SALT.base[1] * H / 72]]; homes.push([W - homes[0][0], H - homes[0][1]]);
  for (let t = 0; t < N / 2; t++) { const x = (t % W) + 0.5, y = ((t / W) | 0) + 0.5; if (V.dry(x, y) < 0.4 && homes.every((h) => dist2(h[0], h[1], x, y) > L.base * L.base) && saltLifeRoom(x, y)) all.push([hash2(t, S.seed & 1023, 171), x, y]); }
  all.sort((a, b) => a[0] - b[0]);
  for (const [, x, y] of all) for (const p of [[x, y], [W - x, H - y]]) if (saltLifeRoom(p[0], p[1]) && out.every((q) => dist2(q[0], q[1], p[0], p[1]) > L.apart * L.apart)) out.push(p);
  return out;
}
/** The pools of deep brine: the tiles of each, well inside it. */
function saltLifePools() {
  const V = saltLay(), W = S.W, seen = new Set(), out = [], deep = (t) => S.salt.firm[t] === 2 && V.at(V.eye, (t % W) + 0.5, ((t / W) | 0) + 0.5) > 0.45;
  for (let t = 0; t < W * S.H; t++) { if (seen.has(t) || !deep(t)) continue; const p = [t]; seen.add(t); for (let k = 0; k < p.length; k++) for (const d of [1, -1, W, -W]) { const u = p[k] + d; if (!seen.has(u) && deep(u)) { seen.add(u); p.push(u); } } out.push(p); }
  return out;
}
/** Where bird o can stand in place p: clear of the others there. */
function saltBirdSpot(p, o, others) {
  const [a, b] = SALT_LIFE.room; let best = null, bs = -1;
  for (let q = 0; q < 24; q++) { const g = lifeRnd() * 6.283, r = Math.sqrt(lifeRnd()), x = p[0] + Math.cos(g) * r * a, y = p[1] + Math.sin(g) * r * b; if (!saltLifeWater(x, y)) continue; let d = 9; for (const c of others) if (c !== o) d = Math.min(d, Math.hypot(c.hx - x, (c.hy - y) * 1.7)); if (d > bs) { bs = d; best = [x, y]; } if (d > 1.15) break; }
  return best || [p[0], p[1]];
}

/** The animals of this map, as many as the Graphics step has room for. */
function saltLifeStart(k) {
  const L = SALT_LIFE; if (L.of !== S) { L.of = S; L.places = saltLifePlaces(); L.pools = saltLifePools(); L.flocks = []; L.birds = []; L.shrimp = []; L.drops = []; }
  L.k = k; const nf = k && L.places.length ? Math.min(Math.max(2, Math.round(S.W * S.H / L.flock * k)), Math.ceil(L.places.length * 0.6)) : 0;
  while (L.flocks.length < nf) {
    const n = L.flocks.length, F = { n, p: null, st: 'stand', x: 0, y: 0, a: 0, birds: [], away: null, till: 0, hops: 0, side: hash2(n, 3, S.seed & 1023) < 0.5 ? 1 : -1 }; F.p = saltFlockPlace(F, null) || L.places.find((p) => L.flocks.every((q) => q.p !== p)); if (!F.p) break; [F.x, F.y] = F.p; L.flocks.push(F);
    for (let q = 0, m = L.few + Math.floor(hash2(n, 5, S.seed & 1023) * (L.most - L.few + 1)); q < m; q++) {
      const o = { F, x: 0, y: 0, hx: -99, hy: -99, d: lifeRnd() < 0.72 ? F.side : -F.side, st: 'look', p: 0, v: 0, aim: 0, next: lifeRnd(), till: 1 + 6 * lifeRnd(), a: 0, s: 0, h: 0, size: 0.9 + 0.2 * lifeRnd(), pace: 0.88 + 0.24 * lifeRnd(), flee: -1, sd: lifeRnd() * 90, wing: lifeRnd() * 8, out: false };
      [o.x, o.y] = [o.hx, o.hy] = saltBirdSpot(F.p, o, F.birds); const r = lifeRnd(); if (r < 0.5) { o.st = 'feed'; o.till = 3 + 10 * lifeRnd(); } else if (r < 0.7) { o.st = 'rest'; o.p = 7; o.till = 10 + 40 * lifeRnd(); }
      F.birds.push(o); L.birds.push(o);
    }
  }
  if (L.flocks.length > nf) { L.flocks.length = nf; L.birds = L.birds.filter((o) => L.flocks.includes(o.F)); }
  L.pools.forEach((T, n) => { const want = Math.round(T.length / L.brine * k), has = L.shrimp.filter((o) => o.T === T); for (let q = has.length; q < want; q++) { const t = T[(lifeRnd() * T.length) | 0]; L.shrimp.push({ T, n, x: (t % S.W) + 0.5, y: ((t / S.W) | 0) + 0.5, a: lifeRnd() * 6.28, w: 0, v: 0.2, ph: lifeRnd(), size: 0.84 + 0.26 * lifeRnd(), to: null, till: 0, dart: 0 }); } if (has.length > want) { const cut = new Set(has.slice(want)); L.shrimp = L.shrimp.filter((o) => !cut.has(o)); } });
}

/* ------------------------------------------------------------------ the flocks */

/** A place for flock F to come down: no other flock's, no robot near it, not too far. (By numbers from the seed, so most screens agree.) */
function saltFlockPlace(F, from) {
  const L = SALT_LIFE; let best = null, bs = -1e9;
  L.places.forEach((p, n) => { if (p === F.p || L.flocks.some((q) => q !== F && q.p === p) || !saltLifeRoom(p[0], p[1]) || saltLifeBot(p[0], p[1], L.calm)) return; const d = from ? Math.hypot(p[0] - from[0], p[1] - from[1]) : 0, s = 9 * hash2(n, F.n * 31 + F.hops, S.seed & 1023) - Math.max(0, d - 12) * 0.5 - (from ? Math.max(0, 9 - d) * 2 : 0); if (s > bs) { bs = s; best = p; } });
  return best;
}
/** Something at (x, y) sends flock F up. */
function saltFlockScare(F, x, y) {
  const L = SALT_LIFE, was = F.st; let cx = 0, cy = 0; for (const o of F.birds) { cx += o.x / F.birds.length; cy += o.y / F.birds.length; }
  F.away = [x, y]; F.hops++;
  if (was === 'fly' || was === 'gone') return;
  F.st = 'fly'; F.up = L.t; F.x = cx; F.y = cy; F.side = Math.abs(cx - x) > 0.5 ? Math.sign(cx - x) : hash2(F.n, F.hops, 9) < 0.5 ? 1 : -1; F.a = F.side > 0 ? 0 : Math.PI;
  F.p = saltFlockPlace(F, [cx * 2 - x, cy * 2 - y]); F.leave = !F.p;
  let near = 1e9; for (const o of F.birds) near = Math.min(near, Math.hypot(o.x - x, o.y - y));
  for (const o of F.birds) { if (o.st === 'come') { o.st = 'fly'; continue; } if (o.st === 'fly') continue; o.flee = 0.12 * (Math.hypot(o.x - x, o.y - y) - near) + 0.4 * lifeRnd(); } // (the nearest first)
  if (typeof sfx === 'function') sfx('flamingos', cx, cy);
}
/** What has gone off since last time. */
function saltLifeHear() {
  const L = SALT_LIFE;
  for (const f of S.fx) {
    if (f.t < 0 || L.seen.has(f)) continue;
    L.seen.add(f); const r = L.fear[f.type]; if (!r) continue;
    for (const F of L.flocks) if (F.st !== 'fly' && F.st !== 'gone' && F.birds.some((o) => dist2(o.x, o.y, f.x, f.y) < r * r)) saltFlockScare(F, f.x, f.y);
    for (const o of L.shrimp) if (dist2(o.x, o.y, f.x, f.y) < r * r) { o.dart = Math.max(o.dart, 0.5 + 0.4 * lifeRnd()); o.to = null; o.fa = Math.atan2(o.y - f.y, o.x - f.x) + (lifeRnd() - 0.5); }
  }
}
/** Four times a second: robots near the flocks (hidden ones too), and near where they mean to come down. */
function saltLifeWatch() {
  const L = SALT_LIFE, n2 = L.near * L.near; if (L.flocks.length && typeof flamingoReady === 'function') flamingoReady(); // (their voices, made ahead: js/flamingo-voice.js)
  for (const F of L.flocks) {
    if (F.st === 'gone') continue;
    if (F.st === 'fly') { if (F.p && (saltLifeBot(F.p[0], F.p[1], L.near + 2) || !saltLifeRoom(F.p[0], F.p[1]))) { F.hops++; F.p = saltFlockPlace(F, [F.x, F.y]); F.leave = !F.p; } continue; }
    let hit = null;
    for (const u of S.bots) { if (u.dead || u.inside || u.under || Math.abs(u.x - F.x) > 12 || Math.abs(u.y - F.y) > 12) continue; if (F.birds.some((o) => dist2(o.x, o.y, u.x, u.y) < n2)) { hit = u; break; } }
    if (hit) saltFlockScare(F, hit.x, hit.y); else { const o = F.birds.find((q) => q.st !== 'come' && q.st !== 'land' && !saltLifeWater(q.x, q.y)); if (o) saltFlockScare(F, o.x + (lifeRnd() - 0.5), o.y + 0.5); } // (or something is being built there, or the salt has broken)
  }
}
/** The flock in the air: the one at its head goes on by dt, and the others keep to their places behind it. */
function saltFlock(F, dt) {
  const L = SALT_LIFE, B = L.B;
  if (F.st === 'gone') { // (off the map: back once there is a place)
    if (L.t < F.till) return; F.hops++; F.p = null; const p = saltFlockPlace(F, null); if (!p) { F.till = L.t + 6; return; }
    F.p = p; F.st = 'fly'; F.leave = false; F.away = null; F.up = L.t - 9; const s = p[0] < S.W / 2 ? 1 : -1; F.x = s > 0 ? -6 : S.W + 6; F.y = clamp(p[1] + 8 * (lifeRnd() - 0.5), 3, S.H - 3); F.a = s > 0 ? 0 : Math.PI;
    F.birds.forEach((o, n) => { [o.x, o.y] = saltSlot(F, n); o.a = F.a; o.s = B.fly; o.h = B.high; o.st = 'fly'; o.flee = -1; });
    return;
  }
  if (F.st === 'come') { if (F.birds.every((o) => o.st !== 'come' && o.st !== 'land')) { F.st = 'stand'; [F.x, F.y] = F.p; } return; }
  if (F.st !== 'fly') return;
  const age = L.t - F.up; if (age < 0.9) return;
  let g = F.a; if (F.away && age < 2.6) g = Math.atan2((F.y - F.away[1]) * 0.8, F.x - F.away[0] + F.side * 2); else if (F.p) g = Math.atan2(F.p[1] - F.y, F.p[0] - F.x); else if (F.leave) g = Math.atan2((F.y - S.H / 2) * 0.35, F.x < S.W / 2 ? -9 : 9);
  F.a = lifeTurn(F.a + clamp(lifeTurn(g - F.a) * 2, -1.15, 1.15) * dt); const v = B.fly * Math.min(1, 0.55 + 0.3 * (age - 0.9)); F.x += Math.cos(F.a) * v * dt; F.y += Math.sin(F.a) * v * dt;
  if (F.p && Math.hypot(F.p[0] - F.x, F.p[1] - F.y) < 6.5 && F.birds.every((o) => o.st === 'fly')) { // there: each to a spot of its own
    F.st = 'come'; F.side = F.p[0] >= F.x ? 1 : -1; for (const o of F.birds) o.hx = -99; for (const o of F.birds) { [o.hx, o.hy] = saltBirdSpot(F.p, o, F.birds); o.st = 'come'; o.p = 0; o.till = 0; o.d = F.side; }
  } else if (F.leave && !F.p) { const p = age > 3 && Math.floor(L.t) !== Math.floor(L.t - dt) ? saltFlockPlace(F, [F.x, F.y]) : null; if (p) { F.p = p; F.leave = false; } else if (F.birds.every((o) => o.st === 'fly' && saltLifeOut(o) > 3)) { F.st = 'gone'; F.till = L.t + 20 + 30 * lifeRnd(); } }
}
/** How far (x, y) of o is beyond the map's edge. */
function saltLifeOut(o) { return Math.max(0, -o.x, -o.y, o.x - S.W, o.y - S.H); }
/** Bird n's place in the flock's line: a V behind the first. */
function saltSlot(F, n) { const r = (n + 1) >> 1, s = n % 2 ? 1 : -1, b = -1.15 * r, w = s * 0.72 * r, t = SALT_LIFE.t; return [F.x + Math.cos(F.a) * b - Math.sin(F.a) * w + 0.12 * Math.sin(t * 0.9 + n * 2), F.y + Math.sin(F.a) * b + Math.cos(F.a) * w + 0.12 * Math.cos(t * 0.8 + n)]; }

/* ------------------------------------------------------------------ one bird */

/** What bird o, standing with its head up, does next. */
function saltBirdNext(o) {
  const r = lifeRnd();
  if (r < 0.56) { o.st = 'down'; o.p = 0; o.then = lifeRnd() < 0.45 ? 'wade' : 'feed'; o.till = 5 + 12 * lifeRnd(); }
  else if (r < 0.76) saltBirdGo(o, 'walk'); else if (r < 0.86) { o.st = 'rest'; o.p = 0; o.till = 25 + 45 * lifeRnd(); } else if (r < 0.94) { o.st = 'turn'; o.p = 0; o.then = 'look'; } else o.till = 2 + 4 * lifeRnd();
}
/** Bird o goes to another spot near by, on foot. False if there is none. */
function saltBirdGo(o, how) {
  const F = o.F, [a, b] = SALT_LIFE.room;
  for (let q = 0; q < 10; q++) {
    const d = q < 6 ? o.d : -o.d, l = 0.5 + 1.5 * lifeRnd(), g = (lifeRnd() - 0.5) * 0.9, x = o.x + d * Math.cos(g) * l, y = o.y + Math.sin(g) * l * 0.8; if (how === 'wade' && d !== o.d) break;
    if (((x - F.p[0]) / a) ** 2 + ((y - F.p[1]) / b) ** 2 > 1.15 || !saltLifeWater(x, y) || F.birds.some((c) => c !== o && (Math.hypot(c.hx - x, (c.hy - y) * 1.6) < 0.95 || saltBirdPast(o, x, y, c)))) continue;
    o.hx = x; o.hy = y; o.go = how; if (d !== o.d) { o.st = 'turn'; o.p = 0; o.then = how; } else { o.st = how; o.p = o.p % 12; } return true;
  }
  if (how === 'walk') o.till = 1 + 3 * lifeRnd(); return false;
}
/** Would bird o, going to (x, y), pass through c (where it stands, or where it is going)? */
function saltBirdPast(o, x, y, c) { const dx = x - o.x, dy = (y - o.y) * 1.6, n = dx * dx + dy * dy || 1; return [[c.x, c.y], [c.hx, c.hy]].some(([u, v]) => { const px = u - o.x, py = (v - o.y) * 1.6, k = clamp((px * dx + py * dy) / n, 0, 1); return k > 0 && Math.hypot(px - k * dx, py - k * dy) < 0.6; }); }
/** Bird o goes on by dt. */
function saltBird(o, dt, n) {
  const L = SALT_LIFE, B = L.B, F = o.F, hurry = o.flee >= 0 ? 3 : 1; if (F.st === 'gone') return;
  if (o.flee >= 0 && o.st !== 'land') { // off, once its turn comes: head up first, and round if it must be
    o.flee = Math.max(0, o.flee - dt);
    if (o.flee === 0) { if (o.st === 'down' || o.st === 'rest') { o.up = 1; } else if (o.st === 'feed' || o.st === 'wade') { o.st = 'down'; o.p = 8; o.up = 1; } else if (o.st === 'look' || o.st === 'walk') { if (o.d !== F.side) { o.st = 'turn'; o.p = 0; o.then = 'look'; } else { o.st = 'take'; o.p = 0; o.s = 0; o.flee = -1; const g = clamp(Math.atan2(o.y - F.away[1], Math.abs(o.x - F.away[0]) + 1), -0.38, 0.38) + 0.12 * (lifeRnd() - 0.5); o.a = o.d > 0 ? g : Math.PI - g; } } }
  }
  switch (o.st) {
    case 'look': { // its head turns from one side to the other
      o.till -= dt; o.next -= dt; if (o.next < 0) { o.aim = lifeRnd() < 0.4 ? 0 : (lifeRnd() * 2 - 1) * 3; o.next = 0.8 + 2.4 * lifeRnd(); }
      if (o.till < 0 && o.flee < 0) { o.aim = 0; if (Math.abs(o.v) < 0.5) saltBirdNext(o); } o.v += clamp(o.aim - o.v, -dt * 7, dt * 7); return; }
    case 'down': if (o.up) { o.p -= dt * 11 * hurry; if (o.p <= 0) { o.p = 0; o.up = 0; o.st = 'look'; o.v = 0; o.till = 1 + 4 * lifeRnd(); } } else { o.p += dt * 11; if (o.p >= 8) { o.p = 0; o.st = 'feed'; if (o.then === 'wade') saltBirdGo(o, 'wade'); } } return;
    case 'feed': o.till -= dt; o.p = (o.p + dt * 6.4 * o.pace) % 8; if (o.till < 0) { o.st = 'down'; o.p = 8; o.up = 1; } else if (o.then === 'wade' && lifeRnd() < dt * 0.25) saltBirdGo(o, 'wade'); return;
    case 'rest': if (o.up) { o.p -= dt * 9 * hurry; if (o.p <= 0) { o.p = 0; o.up = 0; o.st = 'look'; o.v = 0; o.till = 2 + 4 * lifeRnd(); } } else { o.p = Math.min(7, o.p + dt * 9); if (o.p >= 7 && (o.till -= dt) < 0) o.up = 1; } return;
    case 'turn': o.p += dt * 11 * Math.min(2, hurry); if (o.p >= 7) { o.d = -o.d; o.p = 0; o.v = 0; o.st = o.then === 'walk' && o.flee < 0 ? 'walk' : 'look'; o.till = 1 + 3 * lifeRnd(); } return;
    case 'walk': case 'wade': {
      const v = B.walk * o.pace * (o.st === 'wade' ? 0.62 : 1), dx = o.hx - o.x, dy = o.hy - o.y, l = Math.hypot(dx, dy); o.till -= dt; o.p = (o.p + dt * v / (1.935 * B.unit * o.size) * 12) % 12; // (its feet keep their places on the ground)
      if (l < v * dt + 0.02 || dx * o.d < 0) { o.hx = o.x; o.hy = o.y; if (o.st === 'wade') { o.st = 'feed'; o.p = 0; } else { o.st = 'look'; o.v = 0; o.till = 1 + 4 * lifeRnd(); } return; }
      o.x += dx / l * v * dt; o.y += dy / l * v * dt; return; }
    case 'take': { // running over the water into the air
      const was = o.p; o.p += dt * 15; const u = Math.min(1, o.p / 16); o.s = 2.7 * u * u * (3 - 2 * u); o.x += Math.cos(o.a) * o.s * dt; o.y += Math.sin(o.a) * o.s * dt; o.h = 0.45 * saltEase(8, 16, o.p); if (o.p < 11 && Math.floor(was / 2) !== Math.floor(o.p / 2)) saltSplash(o, 3);
      if (o.p >= 16) { o.st = 'fly'; o.wing = 0; o.p = 0; } return; }
    case 'land': {
      const was = o.p; o.p += dt * 12.5; const u = Math.min(1, o.p / 12), f = 1 - Math.pow(1 - u, 1.45); o.x = o.fx + (o.hx - o.fx) * f; o.y = o.fy + (o.hy - o.fy) * saltEase(0, 0.9, u); o.h = o.fh * (1 - saltEase(0, 0.42, u)); if (o.p > 4.6 && o.p < 10.5 && Math.floor(was / 1.5) !== Math.floor(o.p / 1.5)) saltSplash(o, 4);
      if (o.p >= 12) { o.x = o.hx; o.y = o.hy; o.h = 0; o.s = 0; o.st = 'look'; o.p = 0; o.v = 0; o.till = 2 + 5 * lifeRnd(); } return; }
  }
  // In the air: in the flock's line, or to its own spot, coming in from the side.
  let wx, wy, high = B.high + 0.22 * Math.sin(L.t * 0.7 + o.sd);
  if (o.st === 'come') {
    o.till += dt; const slack = 0.4 + 0.12 * o.till, far = 1.85 * o.d, g = o.p ? [o.hx - far, o.hy] : [o.hx - far * 2.4, o.hy - 0.15]; wx = g[0] - o.x; wy = g[1] - o.y; const l = Math.hypot(wx, wy); if (l < (o.p ? slack : slack + 0.4) || (o.p && wx * o.d < 0 && Math.abs(wy) < slack + 0.3)) { if (o.p) { o.st = 'land'; o.p = 0; o.fx = o.x; o.fy = o.y; o.fh = o.h; saltBirdFace(o); return; } o.p = 1; }
    if (o.till > 14) { o.fx = o.x; o.fy = o.y; o.fh = o.h; o.st = 'land'; o.p = 0; saltBirdFace(o); return; } // (it never found the way in)
    const k = B.fly * (o.p ? 0.95 : 1) / (l || 1); wx *= k; wy *= k; if (o.p) high = 0.55;
  } else { const [x, y] = saltSlot(F, n); wx = Math.cos(F.a) * B.fly + (x - o.x) * 0.95; wy = Math.sin(F.a) * B.fly + (y - o.y) * 0.95; }
  for (const c of F.birds) if (c !== o && c.h > 0.3) { const dx = o.x - c.x, dy = o.y - c.y, d = Math.hypot(dx, dy); if (d < 0.9 && d > 0.01) { const k = (0.9 - d) * 1.6 / d; wx += dx * k; wy += dy * k; } }
  const e = lifeTurn(Math.atan2(wy, wx) - o.a), v = clamp(Math.hypot(wx, wy), 1.9, 4.2) * (1 - 0.3 * Math.min(1, Math.abs(e))); o.a = lifeTurn(o.a + clamp(e * 3, -B.turn, B.turn) * dt); o.s += (v - o.s) * Math.min(1, dt * 2.5); o.x += Math.cos(o.a) * o.s * dt; o.y += Math.sin(o.a) * o.s * dt;
  o.h += clamp(high - o.h, -dt * 1.1, dt * 0.95); o.wing = (o.wing + dt * (12.5 + (high > o.h + 0.1 ? 2.5 : 0)) * o.pace) % 8;
}
/** It comes down going right or left, whichever is nearer to how it was flying. */
function saltBirdFace(o) { o.d = o.hx >= o.fx ? 1 : -1; o.flee = -1; }
/** Drops from its feet. */
function saltSplash(o, n) { const D = SALT_LIFE.drops; if (D.length < 160) for (let k = 0; k < n; k++) D.push({ x: o.x - o.d * 0.05 + (lifeRnd() - 0.5) * 0.2, y: o.y + (lifeRnd() - 0.5) * 0.1, vx: o.d * o.s * 0.25 + (lifeRnd() - 0.5) * 0.9, vy: (lifeRnd() - 0.5) * 0.45, h: 0.02, vh: 0.7 + 0.9 * lifeRnd(), r: 0.014 + 0.02 * lifeRnd() }); D.push({ x: o.x, y: o.y, ring: 0 }); }

/* ------------------------------------------------------------------ one shrimp */

/** Is (x, y) inside the brine, deep enough for a shrimp? */
function saltShrimpIn(x, y, d) { const V = saltLay(); return x > 0 && y > 0 && x < S.W && y < S.H && V.at(V.eye, x, y) > d; }
/** Shrimp o goes on by dt. */
function saltShrimp(o, dt) {
  const L = SALT_LIFE, Q = L.Q; o.dart = Math.max(0, o.dart - dt);
  if (!o.dart && (!o.to || L.t > o.till)) { let b = null, bs = -9; for (let q = 0; q < 6; q++) { const t = o.T[(lifeRnd() * o.T.length) | 0], x = (t % S.W) + 0.2 + 0.6 * lifeRnd(), y = ((t / S.W) | 0) + 0.2 + 0.6 * lifeRnd(), l = Math.hypot(x - o.x, y - o.y); let s = lifeRnd() - Math.abs(l - 1.6) * 0.5; for (const c of L.shrimp) if (c !== o && c.T === o.T) s -= Math.max(0, 1 - Math.hypot(c.x - x, c.y - y)); if (s > bs) { bs = s; b = [x, y]; } } o.to = b; o.till = L.t + 3 + 5 * lifeRnd(); }
  let wx = o.dart ? Math.cos(o.fa) : o.to[0] - o.x, wy = o.dart ? Math.sin(o.fa) : o.to[1] - o.y; const l = Math.hypot(wx, wy) || 1; wx /= l; wy /= l; if (!o.dart && l < 0.3) o.till = Math.min(o.till, L.t + 0.8 * lifeRnd());
  for (const c of L.shrimp) if (c !== o && c.T === o.T) { const dx = o.x - c.x, dy = o.y - c.y, d = Math.hypot(dx, dy); if (d < 0.95 && d > 0.01) { wx += dx / d * (0.95 - d) * 2.2; wy += dy / d * (0.95 - d) * 2.2; } }
  { const V = saltLay(), e = V.at(V.eye, o.x, o.y); if (e < 0.75) { const gx = V.at(V.eye, o.x + 0.25, o.y) - V.at(V.eye, o.x - 0.25, o.y), gy = V.at(V.eye, o.x, o.y + 0.25) - V.at(V.eye, o.x, o.y - 0.25), g = Math.hypot(gx, gy) || 1, k = (0.75 - e) * 4; wx += gx / g * k; wy += gy / g * k; } } // (back to deep water)
  const e = lifeTurn(Math.atan2(wy, wx) + 0.25 * Math.sin(L.t * 1.3 + o.size * 90) - o.a), top = Q.turn * (o.dart ? 2.6 : 1); o.w += (clamp(e * 3.5, -top, top) - o.w) * Math.min(1, dt * 6); o.a = lifeTurn(o.a + o.w * dt);
  const v = (o.dart ? Q.dart : Q.pace * (0.65 + 0.5 * Math.sin(L.t * 0.6 + o.size * 50))) * Math.max(0.25, 1 - Math.abs(e) * 0.6); o.v += (v - o.v) * Math.min(1, dt * (o.dart ? 7 : 1.8));
  const x = o.x + Math.cos(o.a) * o.v * dt, y = o.y + Math.sin(o.a) * o.v * dt; if (saltShrimpIn(x, y, 0.32) || saltShrimpIn(x, y, saltLay().at(saltLay().eye, o.x, o.y))) { o.x = x; o.y = y; } else { o.v *= 0.6; o.dart = Math.min(o.dart, 0.1); }
  o.ph = (o.ph + dt * (0.55 + 1.5 * o.v)) % 1;
}

/** Once a frame (saltSky). */
function saltLifeTick() {
  const L = SALT_LIFE, k = L.step[typeof gfxStep === 'function' ? gfxStep() : 'auto'] ?? 1; if (L.at === R.time && L.of === S) return;
  L.at = R.time; if (L.of !== S || L.k !== k) saltLifeStart(k); if (!k) return;
  if (natStill()) { for (const F of L.flocks) if (F.birds.some((o) => saltLifeBot(o.x, o.y, L.near))) saltFlockJump(F); return; } // (less motion: they are somewhere else at once)
  const dt = lifeTime(); if (!dt) return;
  saltLifeHear();
  for (let q = 0, n = Math.min(6, Math.ceil(dt / 0.05)), h = Math.min(dt, 0.6) / n; q < n; q++) saltLifeStep(h);
}
function saltLifeStep(h) {
  const L = SALT_LIFE; L.t += h; if (L.t > L.look) { L.look = L.t + 0.25; saltLifeWatch(); }
  for (const F of L.flocks) { saltFlock(F, h); F.birds.forEach((o, n) => saltBird(o, h, n)); }
  for (const o of L.shrimp) saltShrimp(o, h);
  if (L.drops.length) { for (const d of L.drops) if (d.ring !== undefined) d.ring += h * 1.4; else { d.x += d.vx * h; d.y += d.vy * h; d.h += d.vh * h; d.vh -= 5.2 * h; } L.drops = L.drops.filter((d) => (d.ring !== undefined ? d.ring < 1 : d.h > 0)); }
}
/** Flock F stands in another place at once. */
function saltFlockJump(F) { F.hops++; const p = saltFlockPlace(F, [F.x, F.y]); if (!p) return; F.p = p; [F.x, F.y] = p; F.st = 'stand'; for (const o of F.birds) o.hx = -99; for (const o of F.birds) { [o.x, o.y] = [o.hx, o.hy] = saltBirdSpot(p, o, F.birds); o.st = 'look'; o.h = o.v = o.p = 0; o.flee = -1; } }

/* ------------------------------------------------------------------ the pictures */

/** Cell n of sheet e (`across` cells to a row), w tiles wide, its top left at (x, y); d -1: turned the other way; up: upside down. */
function saltLifeCell(ctx, e, n, across, x, y, w, z, d, up) {
  const im = artMip(e, w * z * across * (R.drawScale || 1) * (R.dpr || 1)), c = im.width / across, s = w * z;
  if (d < 0 || up) { ctx.save(); ctx.translate(x + s / 2, y + s / 2); ctx.scale(d < 0 ? -1 : 1, up ? -1 : 1); ctx.drawImage(im, (n % across) * c, Math.floor(n / across) * c, c, c, -s / 2, -s / 2, s, s); ctx.restore(); } else ctx.drawImage(im, (n % across) * c, Math.floor(n / across) * c, c, c, x, y, s, s);
}
/** Which picture of life-stand bird o is, and which way round. */
function saltBirdPic(o) {
  const A = SALT_LIFE.STAND, p = Math.floor(o.p + 1e-6);
  if (o.st === 'down') return [p < 1 ? 3 : A.down + Math.min(8, p), o.d]; if (o.st === 'rest') return [p < 1 ? 3 : A.rest + Math.min(7, p), o.d];
  if (o.st === 'feed') return [A.feed + p % 8, o.d]; if (o.st === 'walk') return [A.walk + p % 12, o.d]; if (o.st === 'wade') return [A.wade + p % 12, o.d];
  if (o.st === 'turn') { const k = Math.min(6, p); return [A.turn + (k < 4 ? k : 6 - k), k < 4 ? o.d : -o.d]; }
  return [clamp(Math.round(3 + o.v), 0, 6), o.d];
}
/** How high over the water its middle is drawn, in tiles, in picture k of running up (0..15) or coming down (16..27); past those, flying. */
function saltBirdLift(k, u) { const el = k < 0 ? 0.8 : k < 16 ? 0.4 + 0.4 * saltEase(0.25, 1, k / 15) : 0.8 - 0.4 * saltEase(0, 0.75, (k - 16) / 11); return 3.4 * Math.cos(el) * u; }
/** Which way bird o flies on the screen: [the row of life-fly, turned the other way, how much to turn the picture by]. */
function saltBirdWay(a) { const d = Math.cos(a) < 0 ? -1 : 1, g = d > 0 ? lifeTurn(a) : lifeTurn(Math.PI - a), r = clamp(Math.round(g / 0.3927), -4, 4); return [r + 4, d, (g - r * 0.3927) * d]; }
/** How much of bird o belongs to the air: 0 on the water, 1 flying. */
function saltBirdAir(o) { return o.st === 'fly' || o.st === 'come' ? 1 : o.st === 'take' ? saltEase(5, 13, o.p) : o.st === 'land' ? 1 - saltEase(1, 6, o.p) : 0; }
/** Bird o: far, what the water shows of it; else itself. night: how much of it is in its night colors. */
function saltBirdDraw(ctx, o, ox, oy, z, far, night) {
  const u = SALT_LIFE.B.unit * o.size, x = ox + o.x * z, y = oy + o.y * z, al = ctx.globalAlpha, put = (name, fn) => { const e = saltPic(name); if (!e) return; if (far || night < 0.97) fn(e); if (night > 0.02 && !far) { ctx.globalAlpha = al * night; fn(saltLifeNight(name, e)); ctx.globalAlpha = al; } };
  if (o.st === 'fly' || o.st === 'come') {
    const [row, d, turn] = saltBirdWay(o.a), w = 10.8 * u * (1 + 0.05 * o.h), h = saltBirdLift(-1, u) + o.h, n = Math.floor(o.wing) & 7;
    put('life-fly', (e) => { ctx.save(); ctx.translate(x, y + (far ? h : -h) * z); if (Math.abs(turn) > 0.01) ctx.rotate(turn); saltLifeCell(ctx, e, (far ? 8 - row : row) * 8 + n, 8, -w / 2 * z, -w / 2 * z, w, z, d, far); ctx.restore(); }); // (what still water shows of it is the picture that goes the other way, upside down)
    return;
  }
  if (o.st === 'take' || o.st === 'land') { const k = o.st === 'take' ? Math.min(15, Math.floor(o.p)) : 16 + Math.min(11, Math.floor(o.p)), w = 10.8 * u, h = saltBirdLift(k, u) + o.h; put(far ? 'life-go-far' : 'life-go', (e) => saltLifeCell(ctx, e, k, 7, x - w / 2 * z, y + ((far ? h : -h) - w / 2) * z, w, z, o.d)); return; }
  const [n, d] = saltBirdPic(o), w = 8 * u; put(far ? 'life-stand-far' : 'life-stand', (e) => saltLifeCell(ctx, e, n, 10, x - w / 2 * z, y - (far ? 0.1004 : 0.8996) * w * z, w, z, d));
}
/** Sheet `name` in the colors of the night, half its size. */
function saltLifeNight(name, e) {
  const m = _saltArt.img.get('+' + name); if (m) return m;
  const c = saltCanvas(e.img.width / 2, e.img.height / 2), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(e.img, 0, 0, c.width, c.height); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${SALT_LIFE.tone.map((v) => Math.round(v * 255))})`; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(e.img, 0, 0, c.width, c.height);
  const o = { img: c, key: 'salt-' + name + '-night' }; _saltArt.img.set('+' + name, o); return o;
}
function saltLifeSee(o, ox, oy, z, m) { const x = ox + o.x * z, y = oy + o.y * z, r = m * z; return x > -r && y > -r && x < R.w + r && y < R.h + r; }
/** In the sky underneath (saltSky): what the water shows of the birds. */
function saltLifeSky(ctx, ox, oy, z) {
  saltLifeTick(); const L = SALT_LIFE; if (!L.k || z < 5) return;
  ctx.save(); for (const o of L.birds) if (o.F.st !== 'gone' && saltLifeSee(o, ox, oy, z, 4)) { ctx.globalAlpha = 0.74 * (1 - 0.3 * Math.min(1, o.h / 1.6)) * clamp(1 - saltLifeOut(o), 0, 1); if (ctx.globalAlpha > 0.02) saltBirdDraw(ctx, o, ox, oy, z, true, 0); } ctx.restore();
}
/** On the ground (saltUnder): the shrimp in the brine, the birds' shadows, and rings where they stand. */
function saltLifeLow(ctx, ox, oy, z) {
  const L = SALT_LIFE, T = L.t; if (L.of !== S || !L.k || z < 5) return; ctx.save();
  const im = saltPic('life-shrimp'), sh = saltPic('life-shrimp-shade');
  if (im && sh) for (const [e, dx, dy, al] of [[sh, 0.05, 0.075, 0.44], [im, 0, 0, 0.94]]) for (const o of L.shrimp) if (saltLifeSee(o, ox, oy, z, 1)) { const w = L.Q.size * o.size; ctx.save(); ctx.globalAlpha = al; ctx.translate(ox + (o.x + dx) * z, oy + (o.y + dy) * z); ctx.rotate(o.a); saltLifeCell(ctx, e, Math.floor(o.ph * 16) & 15, 4, -w / 2 * z, -w / 2 * z, w, z, 1); ctx.restore(); }
  const s = saltPic('life-shade'), sun = 1 - 0.7 * fxNight(); if (s) for (const o of L.birds) if (o.h > 0.02 && o.F.st !== 'gone' && saltLifeSee(o, ox, oy, z, 4)) { const w = 10.8 * L.B.unit * o.size; ctx.save(); ctx.globalAlpha = 0.2 * sun * Math.min(1, o.h * 2.5) * clamp(1 - saltLifeOut(o), 0, 1); ctx.translate(ox + (o.x + 0.55 * o.h) * z, oy + (o.y + 0.8 * o.h) * z); ctx.rotate(o.st === 'land' ? (o.d > 0 ? 0 : Math.PI) : o.a); saltLifeCell(ctx, s, Math.floor(o.st === 'take' ? o.p : o.wing) & 7, 4, -w / 2 * z, -w / 2 * z, w, z, 1); ctx.restore(); }
  if (z > 15) { // rings round their feet, and round the bill of one that feeds
    ctx.strokeStyle = 'rgb(246,250,253)'; const ring = (x, y, r, al) => { ctx.globalAlpha = al; ctx.lineWidth = Math.max(0.6, 0.022 * z); ctx.beginPath(); ctx.ellipse(ox + x * z, oy + y * z, r * z, r * 0.5 * z, 0, 0, 6.2832); ctx.stroke(); };
    for (const o of L.birds) { if (o.h > 0 || o.F.st === 'gone' || !saltLifeSee(o, ox, oy, z, 1)) continue; const go = o.st === 'walk' || o.st === 'wade' ? 1 : 0.4, eats = o.st === 'feed' || o.st === 'wade'; for (let k = 0; k < 2; k++) { const f = (T * (0.35 + 0.35 * go) + k * 0.5 + o.sd) % 1; ring(o.x, o.y, 0.08 + 0.3 * f, 0.42 * go * (1 - f) * Math.min(1, f * 6)); if (eats) { const q = (T * 0.8 + k * 0.5 + o.sd) % 1; ring(o.x + o.d * 0.3 * o.size, o.y + 0.02, 0.03 + 0.2 * q, 0.5 * (1 - q) * Math.min(1, q * 6)); } } }
    for (const d of L.drops) if (d.ring !== undefined) ring(d.x, d.y, 0.06 + 0.4 * d.ring, 0.55 * (1 - d.ring));
    ctx.fillStyle = 'rgb(250,253,255)'; ctx.globalAlpha = 0.85; for (const d of L.drops) if (d.ring === undefined) { const x = ox + d.x * z, y = oy + (d.y - d.h) * z, r = Math.max(0.6, d.r * z); ctx.beginPath(); ctx.ellipse(x, y, r * 0.8, r * 1.2, 0, 0, 6.2832); ctx.fill(); }
  }
  ctx.restore();
  L.order = L.birds.filter((o) => o.F.st !== 'gone' && saltBirdAir(o) < 1 && saltLifeSee(o, ox, oy, z, 2.5)).sort((a, b) => a.y - b.y); L.drawn = 0;
}
/** ...and the birds that stand in the water, down to y (between the rocks and cacti, each before what is behind it). */
function saltLifeBirds(ctx, ox, oy, z, y) {
  const L = SALT_LIFE; if (L.of !== S || !L.k || !L.order || z < 5) return; const al = ctx.globalAlpha;
  while (L.drawn < L.order.length && L.order[L.drawn].y < y) { const o = L.order[L.drawn++], air = saltBirdAir(o); ctx.globalAlpha = air > 0.5 ? 2 - 2 * air : 1; saltBirdDraw(ctx, o, ox, oy, z, false, 0); } ctx.globalAlpha = al;
}
/** Over the robots and the shimmer (saltOver): the birds in the air. */
function saltLifeOver(ctx, ox, oy, z) {
  const L = SALT_LIFE; if (L.of !== S || !L.k || z < 5) return; const n = typeof fxNight === 'function' ? clamp(fxNight(), 0, 1) : 0;
  ctx.save(); ctx.imageSmoothingEnabled = true; for (const o of L.birds.filter((q) => q.F.st !== 'gone' && saltBirdAir(q) > 0 && saltLifeSee(q, ox, oy, z, 4)).sort((a, b) => a.y - b.y)) { ctx.globalAlpha = Math.min(1, 2 * saltBirdAir(o)) * clamp(1 - saltLifeOut(o), 0, 1); if (ctx.globalAlpha > 0.02) saltBirdDraw(ctx, o, ox, oy, z, false, n); } ctx.restore();
}

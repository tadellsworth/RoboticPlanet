'use strict';
/*
 * The Geode's animals (the owner's picks, Dec 26 2026; ART_GUIDE, The Geode: the animals): silk moths and glass crabs.
 * Pictures: renderer/tools/render_geode_life.sh. js/geode-ui.js draws them with the crystals (geodeUnder, geodeOver).
 *
 * To look at only: read from S, never written to it, with random numbers of their own (lifeRnd, js/ocean-life-ui.js).
 *
 * - The moths gather in the beams, in small swarms, and flutter about there. A beam that goes out leaves them hanging a
 *   moment; then they make for the nearest light. They keep out of light that burns. Now and then one settles on a crystal.
 * - The crabs stand at the crystals and scrape up the dust, one claw at the floor and the other at the mouth, then go
 *   sideways to the next place. Where a crystal or a heap has blown up there's more to eat, so they make for that. They
 *   get out of a robot's way.
 * - An explosion or a fight near by sends both off.
 */

const GEM_LIFE = {
  of: null, k: -1, t: 0, at: -1, seen: new WeakSet(), swarms: [], moths: [], crabs: [], food: [], foodKey: '', lands: [], landKey: '',
  step: { saver: 0, auto: 1, high: 1.25, ultra: 1.5 }, // how many, by the Graphics step (as LIFE.step)
  moth: 150, crab: 270, // tiles of map to a moth, and to a crab, at Auto
  M: { size: 1.1, pace: 0.95, turn: 4.2, beat: 2.6, high: 0.36 }, // a moth's picture in tiles, how fast it flies (tiles a second), turns and beats its wings, how high it flies
  C: { size: 0.95, pace: 0.34, run: 1.35, turn: 3.4, step: 0.24, eat: 0.42 }, // a crab's: how fast it walks and runs, how far it goes in a loop of its legs, how fast it eats
  fear: { boom: 6, flash: 5, muzzle: 3, collapse: 7, quake: 9, crater: 8, tracer: 2.5, railshot: 5, chain: 4, arc: 3.5, flame: 4, pulsebeam: 5, pulsehit: 4, flak: 5, nuke: 30, gemblow: 7 }, // how far (tiles) what goes off is felt
};

/* ------------------------------------------------------------------ where they like to be */

/** The beams it's good to be in: lit, not sweeping round, and not burning. */
function gemLifeBeams() { const V = GEM_V; return (V.list || []).filter((b) => !b.hot && !b.sweep && b.s > 0.5 && Math.hypot(b.x1 - b.x, b.y1 - b.y) > 3); }
/** How far (x, y) is from beam b, and how far along it (0..1). */
function gemLifeOff(b, x, y) { const dx = b.x1 - b.x, dy = b.y1 - b.y, u = clamp(((x - b.x) * dx + (y - b.y) * dy) / (dx * dx + dy * dy || 1), 0, 1); return [Math.hypot(b.x + dx * u - x, b.y + dy * u - y), u]; }
/** How light it is at (x, y) for what flies there: 0.5 dark, 1 as its picture is, 1.2 in the middle of a beam. */
function gemLifeLit(x, y) {
  let l = 0.52; for (const b of GEM_V.list || []) l += 0.7 * b.s * Math.exp(-((gemLifeOff(b, x, y)[0] / 1.4) ** 2));
  for (const g of S.geode.gems) if (g[3] === 'src') l += 0.25 * Math.exp(-(dist2(g[0], g[1], x, y) / 30));
  return Math.min(1.2, l);
}
/** Is (x, y) ground a crab can stand on? Not rock, a building, or light that burns. */
function gemLifeOpen(x, y) { const i = Math.floor(x), j = Math.floor(y); if (!inMap(i, j)) return false; const t = tIdx(i, j); return S.terrain[t] === T_GROUND && !S.bAt[t] && gem().num[t] < 2; }
/** Would a crab at (x, y) stand behind a crystal's points? (It is drawn over them.) */
function gemLifeBehind(x, y) { return gemStanding().some((q) => { const k = q[1][0]; if (k === 'b' && q[1][1] === 'i') return false; const h = (k === 'r' ? 3.4 : 1.9) * q[4], w = (k === 'r' ? 1.4 : 1.3) * q[4] + 0.2; return Math.abs(x - q[2]) < w && y < q[3] - 0.2 && y > q[3] - h; }) || S.geode.gems.some((g) => (g[3] === 'turn' || g[3] === 'heart') && Math.abs(x - g[0]) < 1.4 && y < g[1] && y > g[1] - (g[3] === 'heart' ? 4.4 : 2.6)); }
/** Places to eat: [x, y, r (how far from there it stands), how good]. The heaps, what has blown up, and Crystal in the ground; and the points at the foot of the walls. */
function gemLifeFood() {
  const L = GEM_LIFE, G = S.geode, key = G.n + '|' + G.open.join(''); if (L.foodKey === key && L.foodAt <= L.t && L.t - L.foodAt < 40) return;
  const news = L.foodKey !== '' && L.foodKey !== key, had = L.best || []; L.foodKey = key; L.foodAt = L.t; const F = L.food = [];
  G.burst.forEach(([x, y], h) => F.push([x, y + 0.2, 1.45, G.open[h] ? 5 : 2]));
  G.gems.forEach(([x, y], k) => { if (G.gone[k]) F.push([x, y + 0.2, 1.3, 7]); });
  L.best = F.filter((f) => f[3] >= 5); // (blown up)
  if (news) for (const f of L.best) if (!had.some((h) => h[0] === f[0] && h[1] === f[1])) // the three nearest leave what they eat for it, a little after
    for (const o of L.crabs.filter((c) => Math.hypot(c.x - f[0], c.y - f[1]) < 16).sort((a, b) => Math.hypot(a.x - f[0], a.y - f[1]) - Math.hypot(b.x - f[0], b.y - f[1])).slice(0, 3)) { o.go = f; o.again = 0; o.wait = Math.min(o.wait, 5 + 5 * lifeRnd()); }
  const lit = [...S.res.keys()].filter((t) => S.res[t] === R_CRYSTAL); for (let q = 0; q < 26 && lit.length; q++) { const t = lit[(lifeRnd() * lit.length) | 0]; F.push([(t % S.W) + 0.5, ((t / S.W) | 0) + 0.6, 0.62, 2]); }
  const B = gemStanding().filter((q) => q[1][0] === 'b' && q[1][1] === 'i'); for (let q = 0; q < 40 && B.length; q++) { const b = B[(lifeRnd() * B.length) | 0]; F.push([b[2], b[3], 0.6, 1.4]); }
}
/** Crystals a moth can settle on, near a beam: [x, y]. */
function gemLifeLands(beams) {
  const L = GEM_LIFE, key = S.geode.n + '|' + S.geode.open.join(''); if (L.landKey === key) return; L.landKey = key;
  L.lands = gemStanding().filter((q) => (q[1][0] === 'r' || q[1][0] === 'b') && beams.some((b) => gemLifeOff(b, q[2], q[3])[0] < 3.4)).map((q) => (q[1][0] === 'r' ? [q[2], q[3] - 1.5 * q[4]] : q[1][1] === 'i' ? [q[2], q[3] - 0.12] : [q[2], q[3] - 0.9])).filter((p) => gemOut2(p[0], p[1]) < 1.6);
}
/** Somewhere in the light for a swarm, by preference near (x, y) and away from the other swarms. */
function gemLifeSpot(beams, W, near) {
  let best = null, bs = -1e9;
  for (let q = 0; q < 14; q++) {
    let r = lifeRnd() * beams.reduce((n, b) => n + Math.hypot(b.x1 - b.x, b.y1 - b.y), 0), b = beams[0]; for (const o of beams) { b = o; r -= Math.hypot(o.x1 - o.x, o.y1 - o.y); if (r < 0) break; }
    const u = 0.12 + 0.76 * lifeRnd(), x = b.x + (b.x1 - b.x) * u, y = b.y + (b.y1 - b.y) * u, d = Math.hypot(x - W.x, y - W.y);
    let s = lifeRnd() * 2 - (near ? d * 0.5 : Math.max(0, d - 9) * 0.3); for (const o of GEM_LIFE.swarms) if (o !== W) s -= 3 * Math.max(0, 1 - Math.hypot(o.x - x, o.y - y) / 5);
    if (s > bs) { bs = s; best = [x, y, (b.x1 - b.x), (b.y1 - b.y)]; }
  }
  return best;
}

/** The animals of this map, as many as the Graphics step has room for. */
function gemLifeStart(k) {
  const L = GEM_LIFE, area = S.W * S.H; if (L.of !== S) { L.of = S; L.swarms = []; L.moths = []; L.crabs = []; L.best = []; L.foodKey = L.landKey = ''; } L.k = k;
  const nm = Math.round((area / L.moth) * k), nc = Math.round((area / L.crab) * k), beams = gemLifeBeams(); gemLifeFood();
  while (L.moths.length < nm && beams.length) { // (three to six together)
    const W = { x: S.W * lifeRnd(), y: S.H * lifeRnd(), dx: 1, dy: 0, till: 0, dark: 0 }, p = gemLifeSpot(beams, W); L.swarms.push(W); [W.x, W.y] = p; const l = Math.hypot(p[2], p[3]); W.dx = p[2] / l; W.dy = p[3] / l; W.till = L.t + 30 + 50 * lifeRnd();
    for (let q = 0, n = 3 + ((lifeRnd() * 4) | 0); q < n && L.moths.length < nm; q++) { const o = { W, x: 0, y: 0, a: lifeRnd() * 6.28, w: 0, v: 0.4, ph: lifeRnd(), pace: 0.85 + 0.3 * lifeRnd(), size: 0.86 + 0.24 * lifeRnd(), to: null, till: 0, h: 1, land: null, sit: 0, next: 8 + 50 * lifeRnd(), scare: 0, fa: 0, sd: lifeRnd() * 90 }; gemMothAim(o); o.x = o.to[0]; o.y = o.to[1]; L.moths.push(o); }
  }
  L.moths.length = Math.min(L.moths.length, nm); L.swarms = L.swarms.filter((W) => L.moths.some((o) => o.W === W));
  for (let q = 0; q < 200 && L.crabs.length < nc; q++) { const o = { x: S.W * lifeRnd(), y: S.H * lifeRnd(), a: 0, v: 0, ph: lifeRnd(), eat: lifeRnd(), size: 0.84 + 0.26 * lifeRnd(), at: null, to: null, wait: 0, stuck: 0, scare: 0, fa: 0, side: lifeRnd() < 0.5 ? 1 : -1, mix: 1, go: null, via: null, spot: null }; if (!gemCrabAim(o, true)) continue; [o.x, o.y] = o.to; o.a = Math.atan2(o.at[1] - o.y, o.at[0] - o.x); o.to = null; o.wait = 2 + 14 * lifeRnd(); L.crabs.push(o); }
  L.crabs.length = Math.min(L.crabs.length, nc);
}

/* ------------------------------------------------------------------ how they move */

/** What has gone off since last time sends them off. */
function gemLifeHear() {
  const L = GEM_LIFE;
  for (const f of S.fx) {
    if (f.t < 0 || L.seen.has(f)) continue;
    L.seen.add(f); const r = L.fear[f.type]; if (!r) continue;
    for (const o of L.moths) { const d = Math.hypot(o.x - f.x, o.y - f.y); if (d < r) { o.scare = Math.max(o.scare, 1.2 + 1.6 * (1 - d / r)); o.fa = Math.atan2(o.y - f.y, o.x - f.x) + (lifeRnd() - 0.5); o.sit = 0; o.land = null; o.to = null; } }
    for (const o of L.crabs) { const d = Math.hypot(o.x - f.x, o.y - f.y); if (d < r) { o.scare = Math.max(o.scare, 1.4 + 1.8 * (1 - d / r)); o.fa = Math.atan2(o.y - f.y, o.x - f.x) + (lifeRnd() - 0.5) * 0.8; if (o.via && o.via.length) o.go = o.at; o.to = null; o.wait = 0; } }
  }
}
/** Another place in its swarm's light for moth o to make for. */
function gemMothAim(o) { const W = o.W, u = (lifeRnd() + lifeRnd() - 1) * 2.6, v = (lifeRnd() + lifeRnd() - 1) * 1.25; o.to = [W.x + W.dx * u - W.dy * v, W.y + W.dy * u + W.dx * v]; o.till = GEM_LIFE.t + 1.2 + 2.6 * lifeRnd(); }
/** The swarms: each stays in its light a while, then goes on along it, or to another beam. */
function gemSwarms(dt, beams) {
  const L = GEM_LIFE;
  for (const W of L.swarms) {
    const lit = beams.some((b) => gemLifeOff(b, W.x, W.y)[0] < 0.9); W.dark = lit ? 0 : W.dark + dt;
    if (!beams.length || (lit ? L.t < W.till : W.dark < 1.6)) continue;
    const p = gemLifeSpot(beams, W, !lit), l = Math.hypot(p[2], p[3]); W.x = p[0]; W.y = p[1]; W.dx = p[2] / l; W.dy = p[3] / l; W.dark = 0; W.till = L.t + 35 + 55 * lifeRnd();
    for (const o of L.moths) if (o.W === W) { o.till = L.t + 1.4 * lifeRnd(); if (o.sit > 0 && !lit) o.sit = Math.min(o.sit, 1 + 5 * lifeRnd()); }
  }
}
/** Moth o goes on by dt. */
function gemMoth(o, dt) {
  const L = GEM_LIFE, M = L.M; o.scare = Math.max(0, o.scare - dt); o.next -= dt;
  if (o.sit > 0) { // settled: its wings open and close slowly
    o.sit -= dt; o.v = 0; o.h = Math.max(0, o.h - dt * 1.6); o.x += (o.land[0] - o.x) * Math.min(1, dt * 4); o.y += (o.land[1] - o.y) * Math.min(1, dt * 4);
    if (o.sit <= 0) { o.land = null; o.next = 25 + 60 * lifeRnd(); gemMothAim(o); o.ph = 0; }
    return;
  }
  if (o.next < 0 && !o.scare && !o.W.dark) { o.next = 12 + 20 * lifeRnd(); const c = L.lands.filter((p) => Math.hypot(p[0] - o.x, p[1] - o.y) < 4.5 && !L.moths.some((q) => q !== o && q.land && Math.hypot(q.land[0] - p[0], q.land[1] - p[1]) < 0.8)); if (c.length) { o.land = c[(lifeRnd() * c.length) | 0]; o.next = 9; } }
  else if (o.land && o.next < 0) o.land = null; // (it never got there)
  if (!o.land && (!o.to || L.t > o.till)) gemMothAim(o);
  const p = o.land || o.to; let wx = p[0] - o.x, wy = p[1] - o.y; const l = Math.hypot(wx, wy) || 1;
  if (o.land && l < 0.22) { o.sit = 6 + 16 * lifeRnd(); return; }
  wx /= l; wy /= l; if (o.scare) { wx = Math.cos(o.fa); wy = Math.sin(o.fa); } else if (!o.land && l < 0.5) o.till = 0;
  for (const q of L.moths) if (q !== o) { const dx = o.x - q.x, dy = o.y - q.y, d2 = dx * dx + dy * dy; if (d2 < 1 && d2 > 1e-4) { const d = Math.sqrt(d2), k = (1 - d) * 1.5; wx += (dx / d) * k; wy += (dy / d) * k; } }
  for (const b of GEM_V.list || []) if (b.hot && b.s > 0.3) { const [d, u] = gemLifeOff(b, o.x, o.y); if (d < 2.2) { const x = b.x + (b.x1 - b.x) * u, y = b.y + (b.y1 - b.y) * u, k = (1 - d / 2.2) * 3; wx += ((o.x - x) / (d || 1)) * k; wy += ((o.y - y) / (d || 1)) * k; } }
  const jig = o.land ? 0.3 : 0.75, t = L.t * o.pace + o.sd, e = lifeTurn(Math.atan2(wy, wx) + jig * (Math.sin(t * 2.3) + 0.8 * Math.sin(t * 3.7 + 1.3)) * 0.7 - o.a); // (it never flies straight)
  o.w += (clamp(e * 4, -M.turn, M.turn) - o.w) * Math.min(1, dt * 7); o.a = lifeTurn(o.a + o.w * dt);
  const far = Math.min(1, l / 3), v = M.pace * o.pace * (o.scare ? 1.9 : (o.land && l < 1 ? 0.55 : 0.55 + 0.75 * far)) * (1 - 0.35 * Math.min(1, Math.abs(e)));
  o.v += (v - o.v) * Math.min(1, dt * 3.5); o.x += Math.cos(o.a) * o.v * dt; o.y += Math.sin(o.a) * o.v * dt; o.x = clamp(o.x, 1, S.W - 1); o.y = clamp(o.y, 1, S.H - 1);
  o.h += ((o.land ? clamp(l, 0.15, 1) : 1 + 0.25 * Math.sin(t * 1.9)) - o.h) * Math.min(1, dt * 3); o.ph = (o.ph + dt * M.beat * o.pace * (0.8 + 0.5 * o.v + (o.scare ? 0.6 : 0))) % 1;
}
/** Another place to eat for crab o: beside what it's at (now and then), or at something else near. any: anywhere on the map. */
function gemCrabAim(o, any) {
  const L = GEM_LIFE; let best = null, bs = -1e9;
  if (o.go && !any) { const f = o.go; for (let q = 0, tried = 0; q < 40 && tried < 6; q++) { const g = lifeRnd() * 6.283, x = f[0] + Math.cos(g) * f[2], y = f[1] + Math.sin(g) * f[2] * 0.9; if (!gemLifeOpen(x, y) || gemLifeBehind(x, y) || L.crabs.some((c) => c !== o && (Math.hypot(c.x - x, c.y - y) < 1.1 - q * 0.01 || (c.spot && Math.hypot(c.spot[0] - x, c.spot[1] - y) < 1.1 - q * 0.01)))) continue; const w = gemCrabRoute(o, x, y); tried++; if (!w) continue; o.at = f; o.go = null; o.spot = [x, y]; o.to = w.shift(); o.via = w; o.stuck = 0; return true; } o.go = null; }
  for (let q = 0; q < 16; q++) {
    const same = o.at && !any && q < 6, f = same ? o.at : L.food[(lifeRnd() * L.food.length) | 0]; if (!f) break;
    const g = same ? Math.atan2(o.y - f[1], o.x - f[0]) + (lifeRnd() < 0.5 ? -1 : 1) * (0.35 + 0.5 * lifeRnd()) : lifeRnd() * 6.283, x = f[0] + Math.cos(g) * f[2], y = f[1] + Math.sin(g) * f[2] * 0.9; if (!gemLifeOpen(x, y) || gemLifeBehind(x, y) || L.crabs.some((c) => c !== o && (Math.hypot(c.x - x, c.y - y) < 0.85 || (c.spot && Math.hypot(c.spot[0] - x, c.spot[1] - y) < 0.85)))) continue;
    const d = Math.hypot(x - o.x, y - o.y); if (!any && (d > 9 || !gemCrabWay(o.x, o.y, x, y))) continue;
    let s = f[3] * 0.5 + 1.6 * lifeRnd() - (any ? 0 : d * 0.28) + (same ? 0.5 : 0); for (const c of L.crabs) if (c !== o) { for (const e of [[c.x, c.y], c.spot]) { const m = e ? Math.hypot(e[0] - x, e[1] - y) : 9; if (m < 1.3) s -= 4 * (1.3 - m); } }
    for (const u of S.bots) if (!u.dead && !u.inside && !u.under && Math.abs(u.x - x) < 1.6 && Math.abs(u.y - y) < 1.6) s -= 3;
    if (s > bs) { bs = s; best = [f, x, y]; }
  }
  if (!best) return false;
  o.at = best[0]; o.to = [best[1], best[2]]; o.spot = [...o.to]; o.via = null; o.stuck = 0; return true;
}
/** Crab o's way round what stands between it and (x, y), up to 44 tiles: [[x, y] ...], or null. */
function gemCrabRoute(o, x, y) {
  if (gemCrabWay(o.x, o.y, x, y)) return [[x, y]];
  const W = S.W, from = tIdx(Math.floor(o.x), Math.floor(o.y)), to = tIdx(Math.floor(x), Math.floor(y)), back = new Map([[from, -1]]); let ring = [from];
  for (let n = 0; n < 44 && ring.length && !back.has(to); n++) { const next = []; for (const t of ring) for (const d of [1, -1, W, -W]) { const u = t + d; if (back.has(u) || !gemLifeOpen((u % W) + 0.5, ((u / W) | 0) + 0.5)) continue; back.set(u, t); next.push(u); } ring = next; }
  if (!back.has(to)) return null;
  const all = [[x, y]]; for (let t = back.get(to); t > 0 && t !== from; t = back.get(t)) all.unshift([(t % W) + 0.5, ((t / W) | 0) + 0.5]);
  const out = []; let at = [o.x, o.y]; for (let k = 0; k < all.length;) { let m = all.length - 1; while (m > k && !gemCrabWay(at[0], at[1], all[m][0], all[m][1])) m--; out.push(all[m]); at = all[m]; k = m + 1; } // (straight on as far as it can)
  return out;
}
/** Can a crab go straight from one place to the other? */
function gemCrabWay(x0, y0, x1, y1) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.08); for (let k = 1; k <= n; k++) if (!gemLifeOpen(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n)) return false; return true; }
/** Crab o goes on by dt. It walks sideways: its head is square to the way it goes. */
function gemCrab(o, dt) {
  const L = GEM_LIFE, C = L.C; o.scare = Math.max(0, o.scare - dt);
  for (const u of S.bots) { if (u.dead || u.inside || u.under || Math.abs(u.x - o.x) > 1.1 || Math.abs(u.y - o.y) > 1.1) continue; const d = Math.hypot(u.x - o.x, u.y - o.y); if (d < 0.95) { o.scare = Math.max(o.scare, 0.5); o.fa = Math.atan2(o.y - u.y, o.x - u.x); o.to = null; o.wait = 0; } }
  if (!gemLifeOpen(o.x, o.y)) { // (built on, or the light has turned on it: out by the nearest way)
    let b = null; for (let r = 0.4; r < 4 && !b; r += 0.4) for (let q = 0; q < 12 && !b; q++) { const x = o.x + Math.cos(q * 0.5236) * r, y = o.y + Math.sin(q * 0.5236) * r; if (gemLifeOpen(x, y)) b = [x, y]; }
    if (b) { const d = Math.hypot(b[0] - o.x, b[1] - o.y) || 1; o.x += (b[0] - o.x) / d * C.run * dt; o.y += (b[1] - o.y) / d * C.run * dt; o.ph = (o.ph + dt * 4) % 1; o.mix = Math.min(1, o.mix + dt * 6); } else gemCrabAim(o, true) && ([o.x, o.y] = o.to);
    return;
  }
  if (o.wait > 0 && !o.scare) { // at its food: it faces that and eats
    o.wait -= dt; o.v += (0 - o.v) * Math.min(1, dt * 8); const e = lifeTurn(Math.atan2(o.at[1] - o.y, o.at[0] - o.x) - o.a), w = clamp(e * 3, -C.turn, C.turn) * 0.6; o.a = lifeTurn(o.a + w * dt);
    if (Math.abs(e) > 0.12) o.ph = (o.ph + dt * Math.abs(w) * 0.7) % 1; else { o.mix = Math.max(0, o.mix - dt * 5); o.eat = (o.eat + dt * C.eat * (0.8 + 0.4 * Math.sin(L.t * 0.31 + o.size * 60))) % 1; }
    return;
  }
  if (!o.scare && !o.to && !gemCrabAim(o)) { o.wait = o.at ? 3 + 4 * lifeRnd() : 0; if (!o.at) gemCrabAim(o, true); return; }
  o.mix = Math.min(1, o.mix + dt * 6);
  let g = o.scare ? o.fa : Math.atan2(o.to[1] - o.y, o.to[0] - o.x); const l = o.scare ? 9 : Math.hypot(o.to[0] - o.x, o.to[1] - o.y);
  if (l < 0.07) { if (o.via && o.via.length) { o.to = o.via.shift(); o.stuck = 0; return; } o.to = null; o.wait = 9 + 20 * lifeRnd(); return; }
  for (const k of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6]) { const c = Math.cos(g + k * o.side), s = Math.sin(g + k * o.side), m = Math.min(l, 0.5); if (gemLifeOpen(o.x + c * m, o.y + s * m)) { g += k * o.side; if (k) o.stuck += dt; break; } }
  if (o.stuck > 2.5) { if (o.via && !o.again) { o.go = o.at; o.again = 1; } o.to = null; o.stuck = 0; o.side = -o.side; return; }
  const a = [g + Math.PI / 2, g - Math.PI / 2].sort((p, q) => Math.abs(lifeTurn(p - o.a)) - Math.abs(lifeTurn(q - o.a)))[0], e = lifeTurn(a - o.a), way = Math.sin(o.a - g) > 0 ? 1 : -1; // (way 1: to its left, as its pictures go)
  o.a = lifeTurn(o.a + clamp(e * 6, -C.turn, C.turn) * dt); const v = (o.scare ? C.run : C.pace * Math.min(1, 0.35 + l * 2)) * Math.max(0.15, 1 - Math.abs(e) * 1.3); o.v += (v - o.v) * Math.min(1, dt * 7);
  const x = o.x + Math.cos(g) * o.v * dt, y = o.y + Math.sin(g) * o.v * dt; if (gemLifeOpen(x, y)) { o.x = x; o.y = y; } else o.stuck += dt;
  o.ph = (((o.ph + way * (o.v * dt) / (C.step * o.size)) % 1) + 1) % 1;
}
/** Once a frame (geodeUnder, after gemFrame). */
function gemLifeTick() {
  const L = GEM_LIFE, k = L.step[typeof gfxStep === 'function' ? gfxStep() : 'auto'] ?? 1; if (L.at === R.time && L.of === S) return;
  L.at = R.time; if (L.of !== S || L.k !== k) gemLifeStart(k); if (!k || natStill()) return;
  const dt = lifeTime(); if (!dt) return;
  const beams = gemLifeBeams(); gemLifeHear(); gemLifeFood(); gemLifeLands(beams);
  for (let q = 0, n = Math.min(5, Math.ceil(dt / 0.05)), h = dt / n; q < n; q++) { L.t += h; gemSwarms(h, beams); for (const o of L.moths) gemMoth(o, h); for (const o of L.crabs) gemCrab(o, h); }
}

/* ------------------------------------------------------------------ the pictures */

/** Picture `at` (0..1 of its loop) of sheet `name`, w tiles across, in the middle of where ctx stands. */
function gemLifeCell(ctx, name, at, w, z) {
  const e = gemPic('life-' + name); if (!e) return; const n = Math.floor(at * 16) & 15, im = artMip(e, w * z * 4 * (R.drawScale || 1) * (R.dpr || 1)), c = im.width / 4;
  ctx.drawImage(im, (n & 3) * c, (n >> 2) * c, c, c, -w / 2 * z, -w / 2 * z, w * z, w * z);
}
/** The moths' sheet in the light it's in: `n` 0 (dark), 5 (as it is) to 7 (the beam's light on it). */
function gemMothPic(n) {
  const e = gemPic('life-moth'); if (!e || n === 5) return e;
  const m = _gemArt.img.get('+moth' + n); if (m) return m;
  const c = gemCanvas(e.img.width, e.img.height), g = c.getContext('2d'); g.drawImage(e.img, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = n > 5 ? `rgba(255,240,200,${(n - 5) * 0.13})` : `rgba(44,30,66,${((5 - n) * 0.115).toFixed(3)})`; g.fillRect(0, 0, c.width, c.height);
  const o = { img: c, key: 'geode-moth-' + n }; _gemArt.img.set('+moth' + n, o); return o;
}
/** Under the robots: the crabs, and the shadows of both. */
function gemLifeUnder(ctx, ox, oy, z, v0, v1) {
  gemLifeTick(); const L = GEM_LIFE, al = ctx.globalAlpha; if (!L.k || z < 7) return;
  const see = (o) => o.x > v0.x - 1 && o.x < v1.x + 1 && o.y > v0.y - 1.4 && o.y < v1.y + 1.4;
  for (const o of L.crabs) if (see(o)) for (const [dx, dy, sh] of [[0.05, 0.075, '-shade'], [0, 0, '']]) { // (while it turns from walking to eating, both)
    const w = L.C.size * o.size; ctx.save(); ctx.translate(ox + (o.x + dx) * z, oy + (o.y + dy) * z); ctx.rotate(o.a); const k = sh ? 0.62 : 1;
    if (o.mix < 1) { ctx.globalAlpha = al * k; gemLifeCell(ctx, 'eat' + sh, o.eat, w, z); } if (o.mix > 0) { ctx.globalAlpha = al * k * o.mix; gemLifeCell(ctx, 'walk' + sh, o.ph, w, z); }
    ctx.restore();
  }
  for (const o of L.moths) if (see(o)) { ctx.save(); ctx.translate(ox + (o.x + 0.08 + 0.2 * o.h) * z, oy + (o.y + 0.08 + 0.12 * o.h) * z); ctx.rotate(o.a); ctx.globalAlpha = al * (0.5 - 0.16 * Math.min(1, o.h)); gemLifeCell(ctx, 'moth-shade', gemMothAt(o), L.M.size * o.size, z); ctx.restore(); }
  ctx.globalAlpha = al;
}
/** Where moth o is in its wing beat: settled, the wings only open a little and close. */
function gemMothAt(o) { return o.sit > 0 && o.h < 0.3 ? 0.17 * (0.5 - 0.5 * Math.cos(GEM_LIFE.t * 1.5 + o.sd)) : o.ph; }
/** In the light's own picture (geodeOver): a little round each crab where the floor is dark, so its glass shows. */
function gemLifeGlow(g, X, Y, Z, inV) { const L = GEM_LIFE; if (L.of === S && L.k) for (const o of L.crabs) if (inV(o.x, o.y, 1)) gemPut(g, '236,226,244', X(o.x), Y(o.y), 0.95 * Z, 0.36 * clamp((1.05 - gemLifeLit(o.x, o.y)) / 0.5, 0.1, 1)); }
/** Over the light: the moths. */
function gemLifeOver(ctx, ox, oy, z, inV) {
  const L = GEM_LIFE, M = L.M; if (L.of !== S || !L.k || z < 7) return;
  ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.globalAlpha = 1;
  for (const o of L.moths) {
    if (!inV(o.x, o.y, 1)) continue; const e = gemMothPic(Math.round((gemLifeLit(o.x, o.y) - 0.5) * 10)); if (!e) break;
    const w = M.size * o.size * (1 + 0.06 * o.h), n = Math.floor(gemMothAt(o) * 16) & 15, im = artMip(e, w * z * 4 * (R.drawScale || 1) * (R.dpr || 1)), c = im.width / 4; ctx.save(); ctx.translate(ox + o.x * z, oy + (o.y - M.high * o.h * 0.6) * z); ctx.rotate(o.a); ctx.drawImage(im, (n & 3) * c, (n >> 2) * c, c, c, -w / 2 * z, -w / 2 * z, w * z, w * z); ctx.restore();
  }
  ctx.restore();
}

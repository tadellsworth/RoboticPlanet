// The Sunlit Reef (js/ocean-reef.js), with the real game code and no browser. Run: node tools/ocean-reef-test.js [part] [share, as 0/3]
// Parts (all of them when none is named):
//   map    both halves the same, what can be walked to, the gaps, the seagrass
//   tide   the clock, the warnings, the current through the gaps
//   subs   round the reefs at low tide, over them at high tide, stuck, leaving on the warning, turrets and torpedoes
//   coral  breaking it with Pikes and Torches, building on it, growing back
//   rivals raids by the tide, guards in the gaps, a way of its own, turrets at the gaps
//   mission  the mission The Sunlit Reef, played through on each level
//   saves  saves and the multiplayer check
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'caves', 'hubs', 'deep'];
const src = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const HELP = `
const OCEAN_SHAPE = SHAPE_PRESETS.findIndex((p) => p.reef), start = (more) => { begin(more); secs(0.2); }, begin = (more) => newGame({ shape: OCEAN_SHAPE, seed: 11, size: 1, rich: 2, mode: 'versus', players: 2, victory: 'capture', difficulty: 'normal', upgrades: 'full', humans: [0, 1], ...more });
const secs = (s) => { for (let k = 0; k < Math.round(s / SIM_STEP); k++) simStep(SIM_STEP); };
const near4 = (t) => { const i = t % S.W; return [i > 0 ? t - 1 : -1, i < S.W - 1 ? t + 1 : -1, t - S.W, t + S.W].filter((u) => u >= 0 && u < S.W * S.H); };
const flood = (s, ok) => { const seen = new Set([s]), q = [s]; for (let h = 0; h < q.length; h++) for (const u of near4(q[h])) if (!seen.has(u) && ok(u)) { seen.add(u); q.push(u); } return seen; };
const base = (p) => getE(S.players[p].lander), xyOf = (t) => [t % S.W, (t / S.W) | 0], at = (b) => tIdx(b.x, b.y);
/** Goods in player p's Command Base. */
const stock = (p, o) => { const L = base(p); for (const g in o) L.stock[g] = o[g]; };
/** A finished 'type' of player p's under dome d (or on the first tile \`ok\` takes). */
const put = (p, type, d, ok) => { for (let t = 0; t < S.W * S.H; t++) { if (ok ? !ok(t) : seaDome(t) !== d) continue; const [i, j] = xyOf(t), r = canPlace(p, type, i, j, true); if (r.ok) return addBuilding(p, type, i, j, true); } return null; };
/** n armed robots of a kind of player p's, about tile t. */
const troop = (p, kind, n, t) => { const [i, j] = xyOf(t), out = []; for (let k = 0; k < n; k++) { const u = addBot(p, kind, i + 0.3 + (k % 4) * 0.13, j + 0.3 + ((k / 4) | 0) * 0.13); u.bat = 100; if (isArmy(u)) { u.ammo = botMag(kind, p); if (botTank(kind, p)) u.gel = botTank(kind, p).cap; } out.push(u); } return out; };
/** Player p has no army (its garrison can't answer). */
const noArmy = (p) => { for (const u of S.bots.slice()) if (u.owner === p && isArmy(u)) { exitBuilding(u); killBot(u); } };
/** The open tile nearest one n tiles in front of building b, toward the middle of the map. */
const front = (b, n) => nearestTile(tIdx(b.x, b.y + (b.y < S.H / 2 ? n : -n)), (t) => walkable(t) && !S.bAt[t] && !S.road[t]);
/** A Pressure Dome of player p's, up, on the first spot that will take one within r tiles of its base; every rule asked. */
const dome = (p, r = 14) => { const L = base(p); stock(p, { stone: 60 }); let best = -1, bd = Infinity; for (let t = 0; t < S.W * S.H; t++) { const [i, j] = xyOf(t), d = dist2(i, j, L.x, L.y); if (d < bd && d < r * r && canPlace(p, 'pdome', i, j).ok) { bd = d; best = t; } } if (best < 0) return null; const [i, j] = xyOf(best), b = addBuilding(p, 'pdome', i, j, true); seaUp(b); computeTerritory(); return b; };
const spot = (p, type, x, y) => { let best = null, bd = Infinity; for (let t = 0; t < S.W * S.H; t++) { const [i, j] = xyOf(t), d = dist2(i, j, x, y); if (d < bd && canPlace(p, type, i, j, true).ok) { bd = d; best = [i, j]; } } return best && addBuilding(p, type, ...best, true); };
/** n subs of a kind of player p's, fuelled and loaded, in pens by its base. */
const subs = (p, kind, n) => { const L = base(p), s = L.y < S.H / 2 ? 1 : -1, out = []; for (let pen = null; out.length < n;) { if (out.length % 2 === 0) { pen = spot(p, 'subpen', L.x, L.y + s * 7); pen.stock = { fuel: 20, ammo: 24 }; } const u = addBot(p, kind, pen.x + 1, pen.y + 1); u.home = pen.id; u.inside = pen.id; u.bat = 100; if (kind === 'pike') u.torp = 6; out.push(u); } return out; };
const go = (us, e) => ORDERS.command(us[0].owner, us.map((u) => u.id), { b: e.id }), till = (ok, s) => { const t = S.time + s; while (S.time < t && !ok()) simStep(SIM_STEP); return !!ok(); };
const parts = (ok) => { const out = [], seen = new Set(); for (let t = 0; t < S.W * S.H; t++) if (ok(t) && !seen.has(t)) { const c = flood(t, ok); for (const u of c) seen.add(u); out.push([...c]); } return out; };
`;
/** A fresh copy of the game. */
const world = () => { const c = { console, sfx: () => {} }; vm.createContext(c); vm.runInContext(src + HELP, c); return (code) => vm.runInContext(`(() => {${code}})()`, c); };
let fails = 0, checks = 0;
const ok = (yes, what) => { checks++; if (!yes) { fails++; console.log('  FAIL ' + what); } };
const share = (process.argv[3] || '0/1').split('/').map(Number); let turn = 0;
/** Is this check one of this run's share? ("0/3", "1/3", "2/3": a long part run as three at once.) */
const mine = () => turn++ % share[1] === share[0];
const only = process.argv[2], part = (name, fn) => { if (only && only !== name) return; const t = Date.now(); fn(); console.log(`${name}: done in ${((Date.now() - t) / 1000).toFixed(1)} s`); };

const checksOf = (extra = '') => { const run = world(); return (code, what) => { if (!mine()) return; let r; try { r = run(`const bad = [], say = (yes, what) => { if (!yes) bad.push(what); }; ${extra} ${code}; return bad.join('; ');`); } catch (e) { r = 'threw ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' | '); } ok(r === '', `${what}: ${r}`); }; };


/** Submarine u out in open water at (x, y). */
const LIB = `const out = (u, x, y) => { u.inside = 0; u.x = x; u.y = y; u.alt = 1; u.vel = 0; u.bat = 100; u.sf = { ph: 'hold', tx: x, ty: y }; u.task = { type: 'hold', x, y }; return u; };
  const to = (s) => { S.time = s; S.reef.ph = reefTide().ph; S.reef.wn = 1; }; /* (the tide at time s, its warning given) */
  const at2 = (x, y) => [x * S.W / 72, y * S.H / 48];`;

part('map', () => {
  const is = checksOf(LIB);
  for (const [size, seeds] of [[1, [1, 7, 11, 21, 37, 42, 99, 1234]], [2, [5, 11, 21]], [3, [5]]]) for (const seed of seeds) is(`
    start({ size: ${size}, seed: ${seed} }); const N = S.W * S.H, mir = (t) => N - 1 - t, L = S.players.map((P) => getE(P.lander)), b0 = at(L[0]), b1 = at(L[1]), R = S.ocean.reef;
    say(b1 === mir(b0), 'bases are no twins'); if (${size} === 1) say(S.W === 72 && S.H === 48, S.W + ' x ' + S.H);
    for (let t = 0; t < N; t++) if (['terrain', 'res', 'amt', 'fert', 'elev', 'cave'].some((k) => S[k][t] !== S[k][mir(t)]) || seaAt(t) !== seaAt(mir(t))) { say(false, 'halves differ at ' + t); break; }
    const walk = flood(b0, (t) => walkable(t) || S.bAt[t]); say(walk.has(b1), 'the bases are not joined on foot'); say(S.terrain.every((v, t) => v === T_ROCK || walk.has(t)), 'a pocket');
    say(R.wall.length > N * 0.11 && R.wall.length < N * 0.3, 'coral ' + (R.wall.length / N).toFixed(2)); say(R.gaps.length === 4 && R.gaps.every((g) => !reefAt(g.x, g.y)), 'gaps');
    // Without the two gaps, no way out of the base's side.
    const shut = (t) => R.gaps.some((g) => dist2(t % S.W + 0.5, ((t / S.W) | 0) + 0.5, g.x, g.y) < sq(g.r * 0.95)), one = flood(b0, (t) => (walkable(t) || S.bAt[t]) && !shut(t)); say(!one.has(b1), 'a third way through the reef');
    say(S.ocean.hide.length === 12 && S.ocean.hide.every((l) => l.length >= 5 && l.every((t) => walk.has(t))), 'seagrass ' + S.ocean.hide.map((l) => l.length));
    for (const [k, n] of [[R_ORE, 24], [R_CRYSTAL, 20], [R_OIL, 14], [R_STALK, 24], [R_BOULDER, 20]]) say(S.res.filter((v) => v === k).length >= n, 'only ' + S.res.filter((v) => v === k).length + ' of ' + k);
    say(!S.cave.some(Boolean) && !S.ocean.vents.length && !S.terrain.includes(T_CHASM), 'caves, vents or trenches');`, `The Sunlit Reef, size ${size}, seed ${seed}`);
  is(`start(); const t = S.ocean.reef.wall[30], [i, j] = xyOf(t); say(!canPlace(0, 'wall', i, j, true).ok, 'a Wall on coral'); say(/coral reef/.test(seaKeepWhy(t)), seaKeepWhy(t)); say(seaOff('viaduct') && seaOff('thermal') && !seaOff('subpen') && !seaOff('pdome'), 'what is off');`, 'nothing is built on a reef');
});

part('tide', () => {
  const is = checksOf(LIB);
  is(`start(); const F = (t) => reefTide(t); for (const [t, ph, left] of [[0, 'low', 400], [399, 'low', 1], [400, 'rise', 20], [420, 'high', 140], [559, 'high', 1], [560, 'fall', 20], [580, 'low', 210], [789, 'low', 1], [790, 'rise', 20], [810, 'high', 140], [970, 'low', 210]]) { const T = F(t); say(T.ph === ph && Math.abs(T.left - left) < 1e-6, t + ': ' + T.ph + ' ' + T.left); }
    say(!F(369).warn && F(371).warn && !F(529).warn && F(531).warn && F(410).lvl === 0.5 && F(570).lvl === 0.5, 'warnings and levels');`, 'the clock');
  is(`start(); to(365); S.reef.wn = 0; S.msgs.length = 0; secs(80); const m = S.msgs.map((q) => q.text || q.msg || JSON.stringify(q)).join('|'); say(/tide rises in 30/.test(m), 'no warning: ' + m); say(/High tide/.test(m), 'no word'); secs(140); const m2 = S.msgs.map((q) => q.text || JSON.stringify(q)).join('|'); say(/tide falls in 30/.test(m2) && /Low tide/.test(m2), 'the fall: ' + m2);`, 'the warnings');
  is(`start(); noArmy(0); noArmy(1); to(399); const [u] = subs(0, 'pike', 1), g = S.ocean.reef.gaps[0]; out(u, g.x, g.y); u.quiet = 1; const x = u.x; secs(4); say(Math.abs(u.x - x) > 1 && Math.sign(u.x - x) === g.dx, 'no current in: ' + (u.x - x)); to(561); out(u, g.x, g.y); u.quiet = S.time; secs(4); say(Math.sign(u.x - g.x) === -g.dx, 'no current out'); to(600); out(u, g.x, g.y); u.quiet = S.time; secs(4); say(Math.abs(u.x - g.x) < 0.01, 'a current at low tide');`, 'the current through the gaps');
});

part('subs', () => {
  const is = checksOf(LIB);
  // Low tide: from the base to the middle, never over coral; high tide: straight over.
  is(`start(); noArmy(0); noArmy(1); for (const seed of [0]) { const [u] = subs(0, 'pike', 1), [x0, y0] = at2(16, 24), [x1, y1] = at2(25.2, 24); to(100); out(u, x0, y0); orderGunships(0, [u.id], 'hold', 0, x1, y1); let over = 0, far = 0, px = u.x, py = u.y; for (let k = 0; k < 60 / SIM_STEP && dist2(u.x, u.y, x1, y1) > 0.3; k++) { simStep(SIM_STEP); if (reefAt(u.x, u.y)) over++; far += dist(px, py, u.x, u.y); px = u.x; py = u.y; }
    say(!over, 'over coral at low tide: ' + over); say(dist2(u.x, u.y, x1, y1) < 0.5, 'never got there: ' + [u.x, u.y]); const low = far; to(430); out(u, x0, y0); orderGunships(0, [u.id], 'hold', 0, x1, y1); far = 0; px = u.x; py = u.y; till(() => { far += dist(px, py, u.x, u.y); px = u.x; py = u.y; return dist2(u.x, u.y, x1, y1) < 0.3; }, 60); say(far < low - 3 && far < 11, 'high ' + far + ', low ' + low); }`, 'round at low tide, over at high tide');
  is(`start(); noArmy(0); noArmy(1); const P = subs(0, 'pike', 4), T = S.ocean.reef.wall[60], [i, j] = xyOf(T); to(100); P.forEach((u, k) => out(u, ...at2(12 + k * 1.5, 26))); orderGunships(0, P.map((u) => u.id), 'hold', 0, i + 0.5, j + 0.5); secs(50); say(P.every((u) => !reefAt(u.x, u.y) && !u.rs), 'stuck at low tide on their own');`, 'sent onto a reef at low tide, they wait beside it');
  is(`start(); noArmy(0); noArmy(1); const [u] = subs(0, 'pike', 1), [x0, y0] = at2(16, 24), [x1, y1] = at2(29, 27.2); to(574); out(u, x0, y0); orderGunships(0, [u.id], 'hold', 0, x1, y1); secs(8); say(!reefAt(u.x, u.y) && !u.rs, 'set out over a reef too late');`, 'none starts over a reef too late');
  is(`start(); noArmy(0); noArmy(1); const [u, v] = subs(0, 'pike', 2), T = S.ocean.reef.wall.find((t) => { const [i, j] = xyOf(t); return [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => inMap(i + a, j + b) && reefWallAt(tIdx(i + a, j + b))) && i > 8 && j > 8 && j < 40; }), [i, j] = xyOf(T); to(528); S.reef.wn = 0; out(u, i + 0.5, j + 0.5); out(v, i + 0.5, j + 1.4); secs(4); say(!reefAt(u.task.x, u.task.y), 'not told to leave'); u.task.x = u.x = 5; u.sf.tx = 5; u.y = u.task.y = u.sf.ty = 40; orderGunships(0, [v.id], 'hold', 0, i + 0.5, j + 0.5); secs(52);
    say(!reefAt(u.x, u.y) && !u.rs, 'the first did not leave'); say(v.rs && reefAt(v.x, v.y), 'the second left'); const x = v.x, f = v.bat; orderGunships(0, [v.id], 'hold', 0, 5, 5); secs(20); say(v.x === x && v.bat === f && v.alt < 0.3, 'moved, burned or up: ' + [v.x - x, v.bat - f, v.alt]); say(!aloft(v), 'robots can\\'t shoot it');
    const w = nearestTile(T, (t) => walkable(t) && !S.bAt[t]), W = troop(1, 'warbot', 3, w), hp = v.hp; secs(12); say(v.dead || v.hp < hp, 'warbots leave it alone'); if (!v.dead) { for (const q of W) killBot(q); to(809); secs(12); say(!v.rs && !reefAt(v.x, v.y), 'not off at high tide'); }`, 'leaving on the warning, and stuck');
  // Torpedo Turrets and Pikes: nothing through a reef at low tide.
  is(`start(); noArmy(0); noArmy(1); const [u] = subs(1, 'pike', 1); S.owner.fill(0); const A = S.ocean.reef.wall.filter((t) => { const [i, j] = xyOf(t); return i > 6 && i < S.W / 2 - 4 && j > 22 && j < 30 && i < 26; }), i0 = Math.min(...A.map((t) => t % S.W)), y = Math.round(26 * S.H / 48), row = A.filter((t) => ((t / S.W) | 0) === y).map((t) => t % S.W), a = Math.min(...row), z = Math.max(...row), T = addBuilding(0, 'torpturret', a - 1, y, true); T.stock.ammo = 5; to(100); out(u, z + 1.6, y + 0.5); const hp = u.hp; secs(10); say(dist(T.x, T.y, u.x, u.y) < BDEFS.torpturret.range, 'too far to tell ' + (z - a)); say(u.hp === hp && u.torp === 6, 'through the reef: ' + [u.hp, u.torp]); to(425); out(u, z + 1.6, y + 0.5); secs(10); say(u.dead || u.hp < hp, 'not over it at high tide');`, 'no torpedo goes through a reef at low tide');
  is(`start(); noArmy(0); noArmy(1); const us = subs(1, 'pike', 3), L = base(0), m = spot(0, 'mine', L.x + 6, L.y - 6) || spot(0, 'turret', L.x + 7, L.y); to(60); say(m, 'no target'); us.forEach((u, k) => out(u, ...at2(36, 11 + k))); go(us, m); let over = 0; till(() => { if (us.some((u) => !u.dead && reefAt(u.x, u.y))) over++; return m.dead; }, 90); say(m.dead && !over, 'the attack: ' + [m.dead, over, us.map((u) => [u.x.toFixed(1), u.y.toFixed(1), u.torp, u.sf && u.sf.ph])].join(' '));`, 'an attack through the gap at low tide');
  is(`start(); noArmy(0); const [c] = subs(0, 'cargosub', 1), pen = getE(c.home), O = spot(0, 'outpost', ...at2(31, 30)); say(O && pen, 'no outpost'); to(60); c.mission = { kind: 'supply', to: O.id, x: O.x, y: O.y, phase: 'load', since: S.time - 60, load: { ammo: 2 } }; c.cargo = { ammo: 2 }; let over = 0; say(till(() => { if (c.sf && reefAt(c.x, c.y)) over++; return O.stock.ammo > 0 || !c.mission; }, 120), 'never delivered'); say(!over, 'over coral');`, 'a Cargo Sub finds its way at low tide');
});

part('coral', () => {
  const is = checksOf(LIB);
  is(`start(); noArmy(0); noArmy(1); const us = subs(0, 'pike', 4), [, y] = at2(0, 27), row = S.ocean.reef.wall.filter((t) => ((t / S.W) | 0) === Math.round(y) && t % S.W < 25 && t % S.W > 15), n = row.length; to(60); us.forEach((u, k) => out(u, ...at2(17, 24 + k))); const r = ORDERS.reefShot(0, us.map((u) => u.id), row[1] % S.W, (row[1] / S.W) | 0); say(r.n === 4, r.why); secs(70); const left = row.filter(reefWallAt).length, a = Math.min(...row.map((t) => t % S.W)), z = Math.max(...row.map((t) => t % S.W)); say(n <= 6 && !left, left + ' of ' + n + ' left'); if (!left) say(reefFree(a - 1, (row[0] / S.W | 0) + 0.5, z + 2, (row[0] / S.W | 0) + 0.5, 0.3), 'no way for a submarine'); say(S.zone[row[0]] === S.zone[at(base(0))], 'no way for robots');
    const [i, j] = xyOf(row[0]); S.owner[row[0]] = 0; say(/grows back/.test(canPlace(0, 'wall', i, j, true).reason || ''), 'built on broken coral'); us.forEach((u, k) => out(u, 5 + k, 5)); const w = troop(0, 'warbot', 1, row[1])[0]; w.task = { type: 'hold', x: w.x, y: w.y }; const T0 = S.time; for (const k in S.reef.dug) S.reef.dug[k] = S.time; w.x = row[1] % S.W + 0.5; w.y = (row[1] / S.W | 0) + 0.5; till(() => reefWallAt(row[row.length - 1]), 3); say(!reefWallAt(row[1]) && reefWallAt(row[row.length - 1]), 'grown onto a robot, or not at all ' + JSON.stringify([w.x, w.y, xyOf(row[1])])); killBot(w); secs(3); say(reefWallAt(row[1]) && !Object.keys(S.reef.dug).length, 'not back: ' + JSON.stringify([S.time, S.reef.dug, S.bots.filter((u) => !u.dead && !u.inside).map((u) => [u.type, u.x, u.y])]));`, 'four Pikes open a channel, and it grows back');
  is(`start(); noArmy(0); noArmy(1); const [, y] = at2(0, 26), row = S.ocean.reef.wall.filter((t) => ((t / S.W) | 0) === Math.round(y) && t % S.W < 25 && t % S.W > 15), t = row[0], s = nearestTile(t - 2, (q) => walkable(q) && !S.bAt[q]), U = troop(0, 'torch', 2, s); const r = ORDERS.reefShot(0, U.map((u) => u.id), t % S.W, (t / S.W) | 0); say(r.n === 2, r.why); secs(8 * row.length + 50); say(row.every((q) => !reefWallAt(q)), row.filter(reefWallAt).length + ' of ' + row.length + ' left after ' + (8 * row.length + 10) + ' s ' + JSON.stringify(U.map((u) => [u.x, u.y, u.gel, u.task, u.dead])));`, 'Torches break a way through');
  is(`start(); const t = S.ocean.reef.wall[40], [i, j] = xyOf(t); for (let k = 0; k < 3; k++) reefBlast(i + 0.5, j + 0.5, 0.4); say(reefWallAt(t), 'broke early'); reefBlast(i + 0.5, j + 0.5, 0.4); say(!reefWallAt(t) && S.reef.dug[t] > 470, 'held'); const w = addBot(0, 'warbot', 12.5, 20.5); say(ORDERS.reefShot(0, [w.id], ...xyOf(S.ocean.reef.wall[60])).n === 0, 'a warbot breaks coral');`, 'explosions, and who can');
  is(`start(); noArmy(0); noArmy(1); const L = S.ocean.hide[4], t = L[(L.length / 2) | 0], [i, j] = xyOf(t), u = addBot(0, 'warbot', i + 0.5, j + 0.5); u.bat = 100; ORDERS.command(0, [u.id], { i, j }); secs(9); say(seaHid(u), 'not hidden in the seagrass ' + JSON.stringify([u.x, u.y, i, j, u.kh, u.khT, S.time, u.vel, u.task])); say(/seagrass/.test(seaWords(seaMissWhy(u))), seaMissWhy(u));`, 'seagrass hides a robot');
});

part('rivals', () => {
  const is = checksOf(LIB + `const riv = (lv, min) => { start({ difficulty: lv, humans: [0] }); S.war = true; S.time = min * 60; S.reef.ph = reefTide().ph; S.reef.wn = 1; for (const G of S.players) G.seaNext = 0; };
    const rich = (p, o = {}) => stock(p, { cement: 60, stone: 60, alloy: 40, chip: 40, crystal: 40, fiber: 40, fuel: 40, ammo: 40, ...o });
    const pens = (n) => { computeTerritory(); return subs(1, 'pike', n); };`);
  is(`riv('hard', 14); to(600); const us = pens(3), L = base(0); spot(0, 'mine', L.x + 6, L.y - 5); let over = 0, seen = 0; till(() => { seaAi(1, playerBuildings(1), base(1), aiLevel(1)); if (S.players[1].seaRaid) seen = S.players[1].seaRaid.hi ? 2 : 1; for (const u of us) if (reefStuck(u)) over++; return S.time > 990; }, 400); say(seen, 'no raid'); say(!over, 'stuck');`, 'a raid, and none left on a reef');
  is(`riv('hard', 14); to(800); const us = pens(3), L = base(0); for (const g of S.ocean.reef.gaps.slice(0, 2)) { const b = spot(0, 'torpturret', g.x, g.y); if (b) b.stock.ammo = 4; } S.players[1].seaWait = S.time - 99; let R = null; till(() => { if (!R) seaAi(1, playerBuildings(1), base(1), aiLevel(1)); R = S.players[1].seaRaid; return R; }, 30); say(R && R.hi, 'not for the high tide: ' + JSON.stringify([R, S.time, us.map((u) => [!!u.sf, u.task, pikeReady(u, getE(u.home))]), seaRaidPick(1, base(1), 3, true), S.players[1].seaNext])); if (R) { let go = 0; secs(1); till(() => { seaAi(1, playerBuildings(1), base(1), aiLevel(1)); if (R.ph === 'go' && !go) go = reefTide().ph; return go; }, 90); say(go === 'high', 'went in at ' + go); }`, 'gaps guarded: it comes at high tide');
  is(`riv('hard', 14); to(590); const us = pens(3); subs(0, 'pike', 1); S.players[1].seaNext = 1e9; for (let k = 0; k < 40; k++) { seaAi(1, playerBuildings(1), base(1), aiLevel(1)); secs(1); } const G = us.filter((u) => u.gd); say(G.length === 2 && G.every((u) => u.quiet && !reefAt(u.x, u.y)), 'on guard: ' + JSON.stringify(us.map((u) => [u.gd, u.quiet, u.x, u.y, u.sf && u.sf.ph]))); to(770); for (let k = 0; k < 50; k++) { seaAi(1, playerBuildings(1), base(1), aiLevel(1)); secs(1); } say(us.every((u) => !u.gd && !u.sf), 'still out');`, 'Pikes lie in its gaps, and go home before high tide');
  is(`riv('hard', 14); to(600); rich(1); noArmy(1); troop(1, 'warbot', 12, front(base(1), 5)); troop(1, 'torch', 2, front(base(1), 5)); S.players[1].seaNext = 1e9; S.players[1].iceNext = 0; seaBreach(1, base(1)); say(!S.bots.some((u) => u.task && u.task.reef), 'with the gaps open'); S.players[1].iceNext = 0; S.owner.fill(0); for (const g of S.ocean.reef.gaps.slice(0, 2)) say(spot(0, 'turret', g.x + g.dx * 4, g.y), 'no turret'); say(reefGuarded(1), 'not guarded'); seaBreach(1, base(1)); const c = S.bots.filter((u) => u.owner === 1 && u.task && u.task.reef); say(c.length === 2, c.length + ' at it'); if (c.length) { const l = c[0].task.line.slice(); say(l.length <= 5, 'long'); say(till(() => l.every((t) => !reefWallAt(t)), 240), 'never open: ' + l.filter(reefWallAt).length + ' ' + JSON.stringify(c.map((u) => [u.dead, u.x, u.y]))); }`, 'both gaps guarded: a way of its own');
  is(`riv('hard', 14); rich(1); const us = subs(0, 'pike', 2); us.forEach((u) => { u.task = null; }); for (let k = 0; k < 2; k++) { const q = aiFindSpot(1, 'torpturret', base(1)); say(q, 'no spot'); if (q) addBuilding(1, 'torpturret', q.x, q.y, true); } const T = S.buildings.filter((b) => b.owner === 1 && b.type === 'torpturret'), d = T.map((b) => Math.min(...S.ocean.reef.gaps.slice(2).map((g) => dist(b.x, b.y, g.x, g.y)))); say(Math.min(...d) < 7, 'none at a gap: ' + d);`, 'a turret at a gap');
  for (const [lv, seed] of [['normal', 5], ['hard', 21]]) is(`start({ humans: [], autoplay: true, difficulty: '${lv}', seed: ${seed} }); const went = {}; let stuck = 0; for (let k = 0; S.time < 500; k++) { secs(6); for (const u of S.bots) if (u.rs) stuck++; } const n = S.players.map((P) => S.buildings.filter((b) => !b.dead && b.built && b.owner === P.id).length); say(n.every((c) => c > 12), 'they hardly build: ' + n);`, 'two rivals at ${lv} build up'.replace('${lv}', lv));
});

part('mission', () => {
  const is = checksOf(`globalThis.UI = { sel: [] }; globalThis.document = { getElementById: () => null };
    const missionAt = (d) => { const k = MISSIONS.findIndex((m) => m.id === 'sunlitreef'); newGame(missionOptions(k, d)); return MISSIONS[k]; };
    const met = (M, n) => goalState(M.goals[n], S.mission.diff).done;`);
  for (let d = 0; d < 5; d++) is(`const M = missionAt(${d}), P = S.bots.filter((u) => u.owner === 0 && u.type === 'pike'), u = P.find((v) => !v.inside), D = getE(S.mission.depot);
    say(P.length === 2 && u && reefAt(u.x, u.y), 'no Pike on the reef'); say(D && D.type === 'depot' && D.owner === 1, 'no Depot'); say(S.bots.filter((v) => v.owner === 0 && v.type === 'torch').length === 2, 'no Torches'); say([0, 1, 2, 3].every((n) => !met(M, n)), 'met at the start: ' + [0, 1, 2, 3].filter((n) => met(M, n)));
    for (const g of M.goals) { g.now && g.now(S); g.focus && g.focus(S); }
    secs(4); say(u.rs === 1, 'not stuck'); const pen = S.buildings.find((b) => b.owner === 0 && b.type === 'subpen'); ORDERS.command(0, [u.id], { b: pen.id }); secs(20); say(!met(M, 0), 'off before the tide'); say(till(() => met(M, 0), 110), 'still on it'); say(reefOver(), 'at low tide');
    const L = base(0), W = S.ocean.reef.wall.filter((t) => reefWallAt(t) && reefLine(t, L.x, L.y).length >= 3).sort((x, y) => dist2(...xyOf(x), L.x, L.y) - dist2(...xyOf(y), L.x, L.y))[0], tc = S.bots.filter((v) => v.owner === 0 && v.type === 'torch'); const q = ORDERS.reefShot(0, tc.map((v) => v.id), ...xyOf(W)); say(q.n === 2, q.why); say(till(() => met(M, 1), 150), 'broke ' + Object.keys(S.reef.dug).length + ' ' + JSON.stringify(tc.map((v) => v.task)));
    const v = P.filter((x) => !x.dead); ORDERS.gunships(0, v.map((x) => x.id), 'attack', D.id, 0, 0); say(till(() => met(M, 2), 320), 'the Depot stands: ' + D.armor + ' ' + JSON.stringify(v.map((x) => [x.torp, x.dead, x.inside, x.x | 0, x.y | 0])));`, `The Sunlit Reef on level ${d}`);
});

part('saves', () => {
  const is = checksOf(LIB);
  is(`start(); noArmy(0); const us = subs(0, 'pike', 2), T = S.ocean.reef.wall[60], [i, j] = xyOf(T); to(520); S.reef.wn = 0; us.forEach((u, k) => out(u, ...at2(15, 24 + k))); ORDERS.reefShot(0, [us[0].id], i, j); orderGunships(0, [us[1].id], 'hold', 0, ...at2(30, 24)); reefBlast(i + 0.5, j + 0.5, 0.4); secs(9); const txt = serializeGame(), h0 = hashState(); secs(90); const h1 = hashState(); deserializeGame(txt); say(hashState() === h0, 'the check differs right after loading'); secs(90); say(hashState() === h1, 'the check differs 90 s after loading');`, 'saved, loaded and played on the same');
  for (const [what, code] of [['no reefs', 'delete o.reef'], ['a wall off the map', 'o.ocean.reef.wall[0] = 99999'], ['a strange tide', "o.reef.ph = 'up'"], ['a tile of no number', "o.reef.dug = { x: 5 }"], ['endless damage', 'o.reef.hurt = { 5: 1e9 }']]) is(`start(); secs(1); const o = JSON.parse(serializeGame()), g = o.S || o.state || o; { const o = g; ${code}; } let threw = false; try { deserializeGame(JSON.stringify(o)); } catch (e) { threw = true; } say(threw, 'it loaded');`, 'a bad save: ' + what);
});

console.log(`${checks - fails} of ${checks} passed`);
process.exit(fails ? 1 : 0);

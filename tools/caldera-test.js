// Emerald Caldera (js/caldera.js), with the real game code and no browser. Run: node tools/caldera-test.js [part] [share, as 0/3]
// Parts (all of them when none is named):
//   map     every quarter the same, what can be walked to, what may be built where
//   surge   the warning, the lava, what burns, who gets away, what it leaves
//   rim     the vents, the Thermal Plant, the mist
//   mission the mission Emerald Caldera, played through at every level
//   saves   saves and the multiplayer check
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'caves', 'hubs', 'deep'];
const src = files.filter((f) => fs.existsSync(path.join(__dirname, '..', 'js', f + '.js'))).map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const HELP = `
const SHAPE = SHAPE_PRESETS.findIndex((p) => p.caldera), start = (more) => { newGame({ shape: SHAPE, seed: 11, size: 1, rich: 2, mode: 'versus', players: 2, victory: 'capture', difficulty: 'normal', upgrades: 'full', humans: [0, 1], ...more }); };
const secs = (s) => { for (let k = 0; k < Math.round(s / SIM_STEP); k++) simStep(SIM_STEP); };
const till = (ok, s) => { for (let k = Math.ceil(s / SIM_STEP); k > 0 && !ok(); k--) simStep(SIM_STEP); return !!ok(); };
const near4 = (t) => { const i = t % S.W; return [i > 0 ? t - 1 : -1, i < S.W - 1 ? t + 1 : -1, t - S.W, t + S.W].filter((u) => u >= 0 && u < S.W * S.H); };
const flood = (s, ok) => { const seen = new Set([s]), q = [s]; for (let h = 0; h < q.length; h++) for (const u of near4(q[h])) if (!seen.has(u) && ok(u)) { seen.add(u); q.push(u); } return seen; };
const base = (p) => getE(S.players[p].lander), xyOf = (t) => [t % S.W, (t / S.W) | 0], at = (b) => tIdx(Math.floor(b.x), Math.floor(b.y));
const stock = (p, o) => { const L = base(p); for (const g in o) L.stock[g] = o[g]; };
/** One robot of a kind of player p's at (x, y), full and with nothing to do. */
const one = (p, kind, x, y) => { const u = addBot(p, kind, Math.floor(x), Math.floor(y)); u.x = x; u.y = y; u.bat = 100; u.task = null; u.path = null; if (isArmy(u)) { u.ammo = botMag(kind, p); if (botTank(kind, p)) u.gel = botTank(kind, p).cap; } return u; };
const empty = () => { for (const u of S.bots.slice()) { exitBuilding(u); killBot(u, true); } };
const G = () => S.cald, still = (u) => { u.task = { type: 'stand' }; return u; };
const mid = (t) => [(t % S.W) + 0.5, ((t / S.W) | 0) + 0.5];
/** Stand a working building of player p's on tile t. */
const put = (p, type, t) => { S.owner.fill(p); const b = addBuilding(p, type, t % S.W, (t / S.W) | 0, true); return b; };
/** Walk robot u to tile t by itself. */
const walk = (u, t, s = 60) => { u.task = { type: 'move', i: t % S.W, j: (t / S.W) | 0 }; };
`;
/** A fresh copy of the game. */
const world = () => { const c = { console, sfx: () => {} }; vm.createContext(c); vm.runInContext(src + HELP, c); return (code) => vm.runInContext(`(() => {${code}})()`, c); };
let fails = 0, checks = 0;
const ok = (yes, what) => { checks++; if (!yes) { fails++; console.log('  FAIL ' + what); } };
const share = (process.argv[3] || '0/1').split('/').map(Number); let turn = 0;
/** Is this check one of this run's share? */
const mine = () => turn++ % share[1] === share[0];
const only = process.argv[2], part = (name, fn) => { if (only && only !== name) return; const t = Date.now(); fn(); console.log(`${name}: done in ${((Date.now() - t) / 1000).toFixed(1)} s`); };
const run = world();
/** A check: its code says what is wrong (say), nothing if all is well. */
const is = (code, what) => { if (!mine()) return; let r; try { r = run(`const bad = [], say = (yes, what) => { if (!yes) bad.push(what); }; ${code}; return bad.join('; ');`); } catch (e) { r = 'threw ' + (e.stack || e).toString().split('\n').slice(0, 4).join(' | '); } ok(!r, `${what}: ${r}`); };

part('map', () => {
  for (const [size, players, seeds] of [[1, 2, [1, 5, 11, 23]], [2, 2, [7, 42, 99]], [1, 3, [3, 8]], [2, 4, [5, 77, 1234]], [3, 4, [9]], [4, 2, [21]]]) for (const seed of seeds) is(`
    start({ size: ${size}, seed: ${seed}, players: ${players}, nuke: true }); const W = S.W, N = W * S.H, C = G(), r4 = (t) => (t % W) * W + (W - 1 - ((t / W) | 0)), b0 = at(base(0));
    say(S.settings.biome === 'emerald', S.settings.biome);
    for (let t = 0; t < N; t++) if (C.kind[t] !== C.kind[r4(t)] || S.terrain[t] !== S.terrain[r4(t)] || S.elev[t] !== S.elev[r4(t)] || S.ramp[t] !== S.ramp[r4(t)]) { say(false, 'quarters differ at ' + xyOf(t)); break; }
    const walk = flood(b0, (t) => walkable(t) || S.bAt[t]); { const q = [b0], seen = new Set(q); for (let h = 0; h < q.length; h++) for (const u of near4(q[h])) if (!seen.has(u) && (walkable(u) || S.bAt[u]) && canStep(q[h], u)) { seen.add(u); q.push(u); }
      let un = 0, lost = 0; for (let t = 0; t < N; t++) { if (S.terrain[t] === T_GROUND && !seen.has(t)) un++; if (S.res[t] && !seen.has(t)) lost++; } say(un <= 12, un + ' ground tiles out of reach'); say(!lost, lost + ' deposits out of reach');
      for (let p = 0; p < ${players}; p++) say(seen.has(at(base(p))), 'base ' + p + ' cut off'); for (const v of C.vents) say(seen.has(v) && S.elev[v] === 2, 'vent out of reach'); }
    for (const P of S.posts) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) say(!C.flow[tIdx(P.x + a, P.y + b)], 'a Trade Post in the way of the lava at ' + [P.x, P.y]);
    say(C.vents.length === 12, C.vents.length + ' vents'); say(C.falls.length === 4, C.falls.length + ' waterfalls');
    for (let a = 0; a < 4; a++) { const l = cald().arm[a]; say(l.length > 60, 'arm ' + a + ' has ' + l.length); say(l.some((t) => S.res[t] === R_ORE) && l.some((t) => S.res[t] === R_CRYSTAL), 'nothing lies on arm ' + a); for (const t of l) if (S.bAt[t]) say(false, 'a building in the way of the lava'); }
    for (const g of [R_ORE, R_CRYSTAL, R_STALK, R_BOULDER, R_OIL, R_URANIUM]) say(S.res.some((r) => r === g), 'no ' + g);
    const rock = C.kind.findIndex((k, t) => k === CALD_K.rock); say(!canRoad(rock % W, (rock / W) | 0, 0), 'a road through the mountain');
  `, `size ${size}, ${players} players, seed ${seed}`);
});

part('surge', () => {
  is(`start({ seed: 7, size: 2 }); const C = G(); secs(CALD.first - CALD.warn - 1); say(C.ph === 'calm', C.ph); secs(2); say(C.ph === 'warn', C.ph);
    const k = C.tube, arm = cald().arm[k], mid1 = arm.find((t) => caldAlong(t) === Math.round(C.mouth / 2) && walkable(t)), w = one(0, 'worker', ...mid(mid1)), army = one(0, 'warbot', ...mid(mid1)); still(army);
    const t0 = arm.find((t) => caldAlong(t) === C.mouth + 5); S.road[t0] = 1; S.pave[t0] = 1; const other = cald().arm[1 - k][3];
    secs(CALD.warn - 1); say(!caldDue(tIdx(Math.floor(w.x), Math.floor(w.y))), 'the Worker did not get out'); say(C.ph === 'warn', C.ph);
    secs(3); say(C.ph === 'flow', C.ph); secs(C.len / CALD.speed + 2); say(C.ph === 'hold', C.ph + ' ' + C.f + ' of ' + C.len); say(army.dead, 'the Bulwark lived'); say(!w.dead, 'the Worker died'); say(!S.road[t0], 'the road lived');
    say(arm.every((t) => S.terrain[t] === T_CHASM && !S.res[t]), 'not all of it is lava'); say(walkable(other), 'the other tube is shut'); secs(CALD.hold + C.len / CALD.cools + 4); say(C.ph === 'calm' && C.tube === 1 - k, C.ph);
    say(arm.every((t) => S.terrain[t] === T_GROUND), 'not all of it has cooled'); const n = (r) => arm.filter((t) => S.res[t] === r).length; say(n(R_ORE) >= 5 && n(R_CRYSTAL) >= 5, 'left ' + n(R_ORE) + ' ' + n(R_CRYSTAL)); say((S.loot || []).some((l) => C.flow[tIdx(l.x, l.y)]), 'no crates');
    say(C.at - S.time >= CALD.gap[0] - 12 && C.at - S.time <= CALD.gap[1], 'next in ' + (C.at - S.time)); say(canPlace(0, 'turret', arm[5] % S.W, (arm[5] / S.W) | 0, true).ok === false, 'a turret in the tube');
  `, 'one surge from start to end');
});

part('rim', () => {
  is(`start({ seed: 7, size: 2 }); const C = G(), v = C.vents[0], [i, j] = xyOf(v); S.owner.fill(0); const w = canPlace(0, 'thermal', i, j, true); say(w.ok, 'on a vent: ' + w.reason); say(!canPlace(0, 'turret', i, j, true).ok, 'a turret on a vent'); say(!canPlace(0, 'thermal', i + 6, j + 14, true).ok, 'off a vent');
    const b = put(0, 'thermal', v), u = one(0, 'worker', i + 0.5, j + 0.5); secs(40); say((b.stock.fuel || 0) > 0 || (S.players[0].made && S.players[0].made.fuel > 0), 'no Fuel: ' + b.status); say(b.kh === 1, 'it shows'); { const n = b.stock.fuel; secs(20); say(b.stock.fuel === n + 2, 'not 6 Fuel a minute: ' + n + ' to ' + b.stock.fuel); secs(90); say(b.stock.fuel === CALD.fuel.holds, 'store'); } 
    const e = one(1, 'warbot', i + 1.5, j + 0.5); still(e); secs(0.5); say(b.kh === 0, 'a foe beside it does not see it');
  `, 'a Thermal Plant');
  is(`start(); say(BDEFS.thermal.out, 'no output here'); const was = JSON.stringify(BDEFS); newGame({ shape: 0, seed: 3, size: 1, mode: 'versus', players: 2, humans: [0, 1] }); say(!BDEFS.thermal.out, 'an output on another map'); say(JSON.stringify(BDEFS) === was, 'the numbers differ from map to map');`, 'elsewhere a Thermal Plant is as it was');
});

part('mission', () => {
  for (let d = 0; d < 5; d++) is(`globalThis.UI = { sel: [] }; const k0 = MISSIONS.findIndex((m) => m.id === 'caldera'), Q = MISSIONS[k0]; newGame(missionOptions(k0, ${d}));
    const M = S.mission, met = (n) => goalState(Q.goals[n], M.diff).done, wb = S.bots.filter((u) => u.owner === 0 && u.type === 'warbot'), L = base(0), all = [0, 1, 2, 3], go = (t) => ORDERS.command(0, wb.filter((u) => !u.dead).map((u) => u.id), { i: t % S.W, j: (t / S.W) | 0 });
    secs(2); say(wb.length >= 8, 'warbots'); say(all.every((n) => !met(n)), 'met at the start: ' + all.filter(met)); for (const g of Q.goals) { g.now && g.now(S); g.focus && g.focus(S); g.count(S.players[0], S); }
    go(M.in); say(till(() => met(0), 120), 'not through the tube: ' + caldThrough(S)); secs(3); go(tIdx(L.x + 1, L.y - 5)); say(till(() => G().ph === 'flow', 80), 'no surge'); say(wb.filter((u) => !u.dead).length >= 6, 'warbots lost');
    say(till(() => met(1), 200), 'the surge never ends: ' + G().ph); const site = (type) => { S.owner.fill(0); for (let t = 0; t < S.W * S.H; t++) { if (!canPlace(0, type, ...xyOf(t), true).ok) continue; if (type === 'thermal' || cald().arm[M.arm].some((q) => S.res[q] === R_ORE && dist2(...xyOf(q), ...xyOf(t)) <= 9)) return t; } return -1; };
    const m = site('mine'); say(m >= 0, 'no place for a mine'); addBuilding(0, 'mine', ...xyOf(m), true); secs(1.2); say(met(2), 'the mine does not count'); const v = site('thermal'); say(v >= 0, 'no vent'); addBuilding(0, 'thermal', ...xyOf(v), true); say(till(() => met(3), 90), 'no Fuel'); say(till(() => M.result === 'won', 5), 'not won: ' + M.result + ' ' + all.map(met));`, `the mission on level ${d}`);
});

part('saves', () => {
  is(`start({ seed: 7, size: 2 }); const C0 = CALD.first; for (const s of [C0 - 10, C0 + 8, C0 + 45]) { secs(s - S.time); const h = hashState(), good = serializeGame(); deserializeGame(good); say(JSON.stringify(hashState()) === JSON.stringify(h), 'another game after a load, ' + G().ph); say(!!BDEFS.thermal.out, 'no Fuel after a load'); const was = JSON.stringify(hashState()); secs(20); const a = JSON.stringify(hashState()); deserializeGame(good); secs(20); say(JSON.stringify(hashState()) === a, 'parts after a load, ' + G().ph); }
    const good = serializeGame(), no = (what, fn) => { const o = JSON.parse(good); fn(o); let threw = false; try { deserializeGame(JSON.stringify(o)); } catch (e) { threw = true; } say(threw, what + ' was let in'); }; no('a bad phase', (o) => { o.cald.ph = 'x'; }); no('a short map', (o) => { o.cald.kind = [1]; }); no('a bad vent', (o) => { o.cald.vents = [-5]; });`, 'saved and loaded before, in and after a surge');
  is(`start({ seed: 7, size: 2 }); secs(CALD.first + 6); const s = saveGame ? 1 : 1; const h = hashState(); say(typeof h !== 'undefined', 'no hash');`, 'hash in a surge');
});

console.log(fails ? `${fails} of ${checks} checks failed.` : `All ${checks} checks passed.`);
process.exit(fails ? 1 : 0);

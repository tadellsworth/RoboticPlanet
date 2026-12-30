// Stormhold (js/stormhold.js), with the real game code and no browser. Run: node tools/stormhold-test.js [part] [share, as 0/3]
// Parts (all of them when none is named):
//   map     the platforms, the seabed, both sides the same, what may be built where
//   deck    building, raising and joining decks; deposits brought up
//   wave    giant waves, sea walls, Take Cover
//   legs    shooting legs away, tipping, mending, falling
//   sky     lightning, Lightning Rods, calm spells, slow aircraft
//   rivals  what a rival makes of it all (js/stormhold-ai.js)
//   mission the mission Stormhold, played through at every level
//   saves   saves and the multiplayer check
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'caves', 'hubs', 'deep'];
const src = files.filter((f) => fs.existsSync(path.join(__dirname, '..', 'js', f + '.js'))).map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const HELP = `
const SHAPE = SHAPE_PRESETS.findIndex((p) => p.stilts), start = (more) => { newGame({ shape: SHAPE, seed: 11, size: 1, rich: 2, mode: 'versus', players: 2, victory: 'capture', difficulty: 'normal', upgrades: 'full', humans: [0, 1], ...more }); };
const secs = (s) => { for (let k = 0; k < Math.round(s / SIM_STEP); k++) simStep(SIM_STEP); };
const till = (ok, s) => { for (let k = Math.ceil(s / SIM_STEP); k > 0 && !ok(); k--) simStep(SIM_STEP); return !!ok(); };
const near4 = (t) => { const i = t % S.W; return [i > 0 ? t - 1 : -1, i < S.W - 1 ? t + 1 : -1, t - S.W, t + S.W].filter((u) => u >= 0 && u < S.W * S.H); };
const flood = (s, ok) => { const seen = new Set([s]), q = [s]; for (let h = 0; h < q.length; h++) for (const u of near4(q[h])) if (!seen.has(u) && ok(u)) { seen.add(u); q.push(u); } return seen; };
const base = (p) => getE(S.players[p].lander), xyOf = (t) => [t % S.W, (t / S.W) | 0], at = (b) => tIdx(Math.floor(b.x), Math.floor(b.y));
const stock = (p, o) => { const L = base(p); for (const g in o) L.stock[g] = o[g]; };
/** One robot of a kind of player p's at (x, y), full and with nothing to do. */
const one = (p, kind, x, y) => { const u = addBot(p, kind, Math.floor(x), Math.floor(y)); u.x = x; u.y = y; u.bat = 100; u.task = null; u.path = null; if (isArmy(u)) { u.ammo = botMag(kind, p); if (botTank(kind, p)) u.gel = botTank(kind, p).cap; } return u; };
const empty = () => { for (const u of S.bots.slice()) { exitBuilding(u); killBot(u, true); } };
const G = () => S.stilt, still = (u) => { u.task = { type: 'stand' }; return u; };
const mid = (t) => [(t % S.W) + 0.5, ((t / S.W) | 0) + 0.5];
/** Stand a working building of player p's on tile t. */
const put = (p, type, t) => { S.owner.fill(p); const b = addBuilding(p, type, t % S.W, (t / S.W) | 0, true); return b; };
/** The cell of player p's home platform's middle; the cell \`dx, dy\` from its corner. */
const home = (p) => stiltCell(at(base(p))), by = (dx, dy, p = 0) => home(p) - 1 - G().cw + dx + dy * G().cw;
const rich = (p = 0) => stock(p, { cement: 400, alloy: 200, chip: 60, fiber: 100, stone: 100, ammo: 60, fuel: 60 });
const J = STILT_JOB, quietSky = () => { G().wv.at = 1e8; G().bolt.at = 1e8; G().calm.at = 1e8; };
/** A road from tile t to player 0's base, laid at once. */
const lane = (t) => { const g = at(base(0)), prev = new Map([[t, -1]]), q = [t]; for (let h = 0; h < q.length && !prev.has(g); h++) for (const u of near4(q[h])) if (!prev.has(u) && S.terrain[u] === T_GROUND && !S.res[u] && (!S.bAt[u] || u === g)) { prev.set(u, q[h]); q.push(u); } for (let u = prev.get(g); u !== undefined && u !== t && u >= 0; u = prev.get(u)) setRoad(u % S.W, (u / S.W) | 0, true, 0); };
/** Decks put down at once. */
const deck = (c, k, p = 0) => { stiltSet(c, k, p); return c; };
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
const is = (code, what) => { if (!mine()) return; let r; try { r = run(`const bad = [], say = (yes, what) => { if (!yes) bad.push(what); }; ${code}; return bad.join('; ');`); } catch (e) { r = 'threw ' + (e.stack || e).toString().split('\n').slice(0, 9).join(' | '); } ok(!r, `${what}: ${r}`); };


part('map', () => {
  for (const n of [2, 3, 4]) for (const seed of [1, 7, 23]) is(`
    start({ players: ${n}, seed: ${seed}, humans: [0, 1, 2, 3].slice(0, ${n}) }); const W = S.W, H = S.H, N = W * H;
    say(W === (${n} > 2 ? 88 : 72) && H === (${n} > 2 ? 72 : 48), W + ' by ' + H); say(S.settings.biome === 'storm', S.settings.biome); say(S.players.length === ${n}, S.players.length + ' players');
    for (let t = 0; t < N; t++) { if ((S.terrain[t] === T_GROUND) !== (G().k[stiltCell(t)] > 0)) { say(false, 'ground and cells differ'); break; } const o = N - 1 - t; if (S.terrain[t] !== S.terrain[o] || String(G().bed[t]) !== String(G().bed[o])) { say(false, 'halves differ at ' + xyOf(t)); break; } }
    for (const P of S.players) { const c = home(P.id); say(G().k[c] === 3 && G().o[c] === P.id, 'home ' + P.id); for (const [kind, dx, dy] of STILT.fields) { const q = by(${n} > 2 && (P.id === 1 || P.id === 2) ? 2 - dx : ${n} === 2 && P.id ? 2 - dx : dx, (${n} > 2 ? P.id > 1 : P.id) ? 2 - dy : dy, P.id); say(!G().k[q] && stiltTiles(q).some((t) => G().bed[t]), 'no ' + kind + ' by home ' + P.id); } say(base(P.id).stock.cement >= 80, 'stock'); }
    say(G().old.length === (${n} > 2 ? 5 : 3), G().old.length + ' old platforms'); for (const c of G().old) say([c, c + 1, c + G().cw, c + G().cw + 1].every((q) => G().k[q] === 4), 'old at ' + c);
    say(S.loot.length === G().old.length && S.loot.every((l) => l.goods.alloy === 18 && l.goods.chip === 10), 'salvage'); for (const t in G().bed) if (S.res[t]) say(false, 'deposit up already'); secs(3); say(S.settings.victory !== 'uplinks' && !S.posts.length, 'posts');
  `, `${n} players, seed ${seed}`);
  is(`start({ size: 4, caves: true, murmur: 'high' }); say(S.W === 72 && !S.ug && !S.event, 'other weather or caves'); S.owner.fill(0); const c = by(3, 1), [i, j] = stiltAt(c); say(/build a deck/.test(canPlace(0, 'depot', i, j).reason), canPlace(0, 'depot', i, j).reason); const b = base(0);
    say(canPlace(0, 'depot', b.x + 3, b.y).ok, 'no Depot at home: ' + canPlace(0, 'depot', b.x + 3, b.y).reason); say(canPlace(0, 'rod', b.x + 3, b.y).ok, 'no rod: ' + canPlace(0, 'rod', b.x + 3, b.y).reason); say(!canPlace(0, 'deck', b.x + 3, b.y).ok, 'a deck as a building'); for (const t of ['wpump', 'composter', 'terminal', 'reservoir', 'pdome', 'launchpad']) say(!canPlace(0, t, b.x + 3, b.y).ok, t);
    const h = stiltAt(by(2, 1)); say(/low deck/.test(canPlace(0, 'port', h[0] + 3, h[1]).reason), 'a Port at home: ' + canPlace(0, 'port', h[0] + 3, h[1]).reason);`, 'What may be built');
  is(`start({ shape: 0 }); say(!S.stilt && spaceHidden('rod') && spaceHidden('deck'), 'elsewhere'); say(ORDERS.deck(0, 1, 1) !== '', 'a deck elsewhere');`, 'Not on another map');
});

part('deck', () => {
  is(`start(); quietSky(); rich(); const c = by(3, 1), had = base(0).stock.cement; say(ORDERS.deck(0, c, J.LOW) === '', 'refused: ' + stiltWhy(0, c, J.LOW)); say(base(0).stock.cement === had - 12, 'paid ' + (had - base(0).stock.cement)); say(/already building/.test(ORDERS.deck(0, c, J.HIGH)), 'twice');
    const t0 = S.time; say(till(() => G().k[c] === 1, 90), 'never built: ' + JSON.stringify(stiltJob(c) && [stiltJob(c).progress, stiltJob(c).builder])); say(S.time - t0 > 18 && S.time - t0 < 45, 'took ' + (S.time - t0)); const T = stiltTiles(c); say(T.every((t) => S.terrain[t] === T_GROUND && !S.bAt[t] && S.owner[t] === 0), 'tiles'); say(T.filter((t) => S.res[t] === R_ORE).length === 9, 'ore up'); say(!T.some((t) => G().bed[t]), 'still on the seabed');
    const m = T.find((t) => !S.res[t]), r = placeSite(0, 'mine', m % S.W, (m / S.W) | 0); say(r.ok, 'no mine: ' + r.reason); lane(m); say(till(() => r.building.built, 90), 'mine not built'); say(till(() => (r.building.stock.ore || 0) > 0, 120), 'no ore dug: ' + r.building.status);
    say(ORDERS.deck(0, c, J.HIGH) === '', 'no raising: ' + stiltWhy(0, c, J.HIGH)); say(stiltJob(c).cost.cement === 8 && stiltJob(c).cost.alloy === 4, 'raise costs ' + JSON.stringify(stiltJob(c).cost)); say(till(() => G().k[c] === 2, 120), 'never raised'); say(!r.building.dead && G().leg[c] === 80, 'legs ' + G().leg[c]);`, 'A deck built, mined and raised');
  is(`start(); quietSky(); rich(); say(/touch one of yours/.test(ORDERS.deck(0, by(5, 1), 1)), ORDERS.deck(0, by(5, 1), 1)); say(ORDERS.deck(0, by(4, 1), 1) !== '', 'two out'); deck(by(3, 1), 2); say(ORDERS.deck(0, by(4, 1), J.HIGH) === '', stiltWhy(0, by(4, 1), 2)); say(till(() => G().k[by(4, 1)] === 2, 120), 'raised one out'); say(/already/.test(ORDERS.deck(0, by(1, 1), 1)), 'at home'); say(/lowered/.test(ORDERS.deck(0, by(4, 1), 1)), 'lowered'); say(ORDERS.deck(1, by(5, 1), 1) !== '', 'the rival off my deck'); say(ORDERS.deck(0, -4, 1) !== '' && ORDERS.deck(0, 9999, 1) !== '', 'off the map');`, 'Where decks may go');
  is(`start(); quietSky(); stock(0, { cement: 3, alloy: 0 }); say(ORDERS.deck(0, by(3, 1), 1) === '', 'refused'); secs(30); say(!G().k[by(3, 1)], 'free'); stock(0, { cement: 20, alloy: 5 }); say(till(() => G().k[by(3, 1)] === 1, 90), 'not after the goods came'); const b0 = base(0).stock.cement; ORDERS.deck(0, by(1, -1), 1); const s = stiltJob(by(1, -1)); ORDERS.demolish(0, s.id); say(!stiltJob(by(1, -1)), 'not cancelled'); say(ORDERS.deck(0, by(1, -1), 1) === '', 'again');`, 'Goods short, and called off');
  is(`start(); quietSky(); rich(); const o = G().old.slice().sort((a, b) => dist(...stiltMid(a), base(0).x, base(0).y) - dist(...stiltMid(b), base(0).x, base(0).y))[0]; const W = G().cw; let x = o % W, y = Math.floor(o / W); const hx = home(0) % W, hy = Math.floor(home(0) / W); for (let i = hx + 2; i < x; i++) deck(hy * W + i, 1); for (let j = Math.min(hy, y); j <= Math.max(hy, y); j++) if (!G().k[j * W + x]) deck(j * W + x, 1); const side = [0, 1, 2, 3].map((d) => stiltNext(o, d)).find((q) => q >= 0 && !G().k[q] && ![0, 1, 2, 3].some((d) => G().k[stiltNext(q, d)] && G().k[stiltNext(q, d)] < 4)); say(side >= 0, 'no side'); say(/hold the abandoned/.test(ORDERS.deck(0, side, 1)), ORDERS.deck(0, side, 1)); still(one(0, 'warbot', ...stiltMid(o))); say(stiltHeld(o) === 0, 'not held'); say(ORDERS.deck(0, side, 1) === '', stiltWhy(0, side, 1)); still(one(1, 'warbot', stiltMid(o)[0] + 1, stiltMid(o)[1])); say(stiltHeld(o) === -1, 'held with a foe on it');`, 'Off an abandoned platform');
  is(`start(); quietSky(); rich(); deck(by(3, 1), 1); const c = by(3, 1); const h = one(0, 'agribot', base(0).x, base(0).y); enterBuilding(h, base(0)); const T = stiltTiles(by(1, 1)), t = tIdx(...stiltAt(by(0, 2))), r = placeSite(0, 'farm', t % S.W, (t / S.W) | 0); say(r.ok, r.reason); lane(t); say(till(() => r.building.built, 90), 'no farm'); say(till(() => (r.building.stock.fuel || 0) > 0, 400), 'no crop: ' + r.building.status);`, 'A Bio Farm on a deck');
  is(`start(); quietSky(); rich(); const c = deck(by(1, 3), 1), [i, j] = stiltAt(c), free = stiltTiles(c).find((t) => !S.res[t] && ((t / S.W) | 0) === j + 3); say(free !== undefined, 'no room'); const r = placeSite(0, 'port', free % S.W, (free / S.W) | 0); say(r.ok, 'no Port: ' + r.reason);`, 'A Port on a low deck');
});

part('wave', () => {
  const W = `const wave = (d) => { const w = G().wv; w.dir = d; w.at = S.time + 2; w.said = 0; w.done = 0; };`;
  is(`start(); empty(); ${W} const c = deck(by(3, 1), 1), q = deck(by(4, 1), 1), [x, y] = stiltMid(c), u = still(one(0, 'warbot', x, y)); const b = put(0, 'depot', stiltTiles(q)[0]); const v = still(one(0, 'warbot', base(0).x + 3.5, base(0).y + 0.5)), a0 = b.armor, h0 = u.hp; wave(3); secs(1); say(G().wv.said === 1, 'no warning'); say(stiltWet(u) && !stiltWet(v), 'who is wet'); secs(16);
    say(!u.dead && u.x > x + 2.4 && u.x < x + 4.6, 'pushed to ' + u.x + ' from ' + x); say(Math.abs(u.hp - (h0 - u.maxHp / 3)) < 0.6, 'health ' + u.hp + ' of ' + h0); say(b.armor === a0 - 3, 'armor ' + b.armor + ' of ' + a0); say(v.hp === v.maxHp, 'at home too'); say(!G().wv.said && G().wv.at > S.time + 150, 'no next one');`, 'A wave on low decks');
  is(`start(); empty(); ${W} const c = deck(by(3, 1), 1), [x, y] = stiltMid(c), u = still(one(0, 'worker', x + 1, y)); const r = deck(by(1, -1), 2), v = still(one(0, 'worker', ...stiltMid(r))); wave(3); secs(16); say(u.dead, 'not washed over the edge'); say(!v.dead && v.hp === v.maxHp, 'on a raised deck'); say(S.players[0].stats.waveLost === 1, 'not counted');`, 'Over the edge');
  is(`start(); empty(); rich(); quietSky(); ${W} const L = [3, 4, 5, 6].map((k) => deck(by(k, 2), 1)); say(/open water/.test(ORDERS.deck(0, L[0], J.WALL + 1)), 'inside: ' + stiltWhy(0, L[0], J.WALL + 1)); for (let k = 0; k < 3; k++) { exitBuilding(one(0, 'worker', base(0).x + 2, base(0).y)); } say(ORDERS.deck(0, L[3], J.WALL + 1) === '', stiltWhy(0, L[3], J.WALL + 1)); say(till(() => G().wl[L[3]] === 2, 90), 'no wall'); say(stiltDry(L[3], 1) && stiltDry(L[2], 1) && stiltDry(L[1], 1) && !stiltDry(L[0], 1) && !stiltDry(L[3], 0), 'who it keeps dry');
    const us = L.map((c) => still(one(0, 'warbot', ...stiltMid(c)))); wave(1); secs(18); say(us.slice(1).every((u) => u.hp === u.maxHp) && us[0].hp < us[0].maxHp, 'health ' + us.map((u) => u.hp)); say(ORDERS.deck(0, by(7, 2), 1) === '', stiltWhy(0, by(7, 2), 1)); say(till(() => G().k[by(7, 2)] === 1, 90) && G().wl[L[3]] === 0, 'the wall still stands');`, 'Sea walls');
  is(`start(); empty(); ${W} const c = deck(by(3, 1), 1), us = [0, 1, 2].map((k) => one(0, k ? 'worker' : 'warbot', stiltMid(c)[0], stiltMid(c)[1] - 1 + k)); say(ORDERS.takeCover(0).n === 0, 'with no wave'); G().wv.dir = 1; G().wv.at = S.time + 30; secs(0.2); const r = ORDERS.takeCover(0); say(r.n === 3, 'sent ' + r.n + ' ' + r.why); secs(12); say(us.every((u) => u.inside || !stiltWet(u)), 'still wet: ' + us.map((u) => [u.type, u.x, u.y, u.task && u.task.type])); secs(26); say(us.every((u) => !u.dead && u.hp === u.maxHp), 'hurt');`, 'Take Cover');
  is(`start(); empty(); ${W} const [x, y] = stiltMid(by(6, 1)), s = still(one(0, 'cargoship', x, y)); s.task = null; const h = s.hp; wave(0); for (let k = 0; k < 400; k++) { s.x = x; s.y = y; s.path = null; s.task = null; simStep(SIM_STEP); } say(s.hp === h - 6, 'ship ' + s.hp + ' of ' + h);`, 'Ships at sea');
});

part('legs', () => {
  is(`start(); empty(); quietSky(); const c = deck(by(-1, 1, 1), 1, 1), b = put(1, 'depot', stiltTiles(c)[5]), w = still(one(1, 'warbot', ...stiltMid(c))); computeTerritory(); const [x, y] = stiltMid(c); let sx = -1, sy; for (let r = 5; r < 7 && sx < 0; r += 0.5) for (let a = 0; a < 6.28 && sx < 0; a += 0.2) { const i = x + r * Math.cos(a), j = y + r * Math.sin(a); if (inMap(Math.floor(i), Math.floor(j)) && S.terrain[tIdx(Math.floor(i), Math.floor(j))] === T_WATER) { sx = i; sy = j; } } const D = one(0, 'destroyer', sx, sy); D.mag = 30; D.hp = D.maxHp = 9999; say(ORDERS.deckLegs(0, [D.id], c).n === 1, ORDERS.deckLegs(0, [D.id], c).why); const t0 = S.time; say(till(() => stiltTilt(c), 60), 'legs ' + G().leg[c] + ' ' + D.task.type); const took = S.time - t0; say(took > 18 && took < 32, 'took ' + took); say(!b.dead, 'gone at once'); stock(1, { cement: 0 }); secs(9); say(G().k[c] === 1, 'fell early'); secs(2); say(G().k[c] === 0 && b.dead && w.dead, 'did not fall'); say(stiltTiles(c).every((t) => S.terrain[t] === T_WATER && !S.res[t]), 'not water'); say(stiltTiles(c).filter((t) => G().bed[t]).length === 9, 'the ore did not go back'); say(S.players[0].stats.deckCut === 1 && S.players[1].stats.deckLost === 1, 'not counted');`, 'A Destroyer cuts a deck down');
  is(`start(); quietSky(); rich(); const c = deck(by(3, 1), 1); stiltHurt(c, 30, 1); say(G().leg[c] === 10, 'legs'); secs(5); say(!stiltJob(c), 'mended under fire'); say(till(() => G().leg[c] === 40, 60), 'never mended'); stiltHurt(c, 99, 1); say(stiltTilt(c) && stiltJob(c, J.MEND), 'no repair'); const w = one(0, 'worker', ...stiltMid(c)); say(till(() => !stiltTilt(c), 12) && G().k[c] === 1, 'not saved'); say(G().leg[c] === 20, 'legs ' + G().leg[c]); say(!stiltHurt(home(0), 99, 1), 'home');`, 'Workers mend legs');
  is(`start(); empty(); quietSky(); rich(); const a = deck(by(3, 1), 1), c = deck(by(4, 1), 1), T = stiltTiles(c); for (const t of T.slice(4, 8)) setRoad(t % S.W, (t / S.W) | 0, true, 0); const f = still(one(0, 'warbot', ...stiltMid(a))); stiltHurt(c, 99, 1); base(0).stock.cement = 0; secs(11); say(G().k[c] === 0 && G().k[a] === 1 && !f.dead, 'the wrong one'); say(!T.some((t) => S.road[t]), 'roads hang in the air'); say(ORDERS.deck(0, c, 1) === '', 'not again: ' + stiltWhy(0, c, 1));`, 'Neighbors stay');
  is(`start(); empty(); quietSky(); const c = deck(by(-1, 1, 1), 1, 1), [x, y] = stiltMid(c); let t = -1; for (let q = 0; q < G().k.length && t < 0; q++) { const d = dist(...stiltMid(q), x, y); if (!G().k[q] && d > 5 && d < 8) t = q; } deck(t, 2, 0); const m = put(0, 'mortar', stiltTiles(t)[5]); m.stock.ammo = 40; computeTerritory(); say(ORDERS.deckLegs(0, [m.id], c).n === 1, ORDERS.deckLegs(0, [m.id], c).why); stock(1, { cement: 0 }); say(till(() => stiltTilt(c), 90), 'legs ' + G().leg[c] + ' ' + m.status); stiltBomb(x, y, 0);`, 'A Mortar Pit cuts a deck down');
  is(`start(); empty(); quietSky(); rich(); const c = deck(by(3, 1, 1), 1, 1); const d = deck(by(-1, 1, 1), 1, 1); const b = put(1, 'depot', stiltTiles(d)[5]); computeTerritory(); const q = deck(by(2, -1), 1), t = stiltTiles(q)[5]; computeTerritory(); say(placeSite(0, 'subpen', t % S.W, (t / S.W) | 0).ok, 'no pen: ' + canPlace(0, 'subpen', t % S.W, (t / S.W) | 0).reason); say(!spaceBotOff('pike') && spaceBotOff('cargosub') && spaceBotOff('gunship'), 'which craft'); const pen = getE(S.bAt[t]); pen.built = true; pen.buildT = 0; Object.assign(pen.stock, { fuel: 30, ammo: 20 }); const u = [0, 1].map(() => { const v = one(0, 'pike', pen.x + 1, pen.y + 1); v.home = pen.id; v.torp = 6; v.bat = 100; enterBuilding(v, pen); return v; }); const r = ORDERS.deckLegs(0, u.map((v) => v.id), d); say(r.n === 2, r.why); stock(1, { cement: 0 }); say(till(() => stiltTilt(d), 90), 'legs ' + G().leg[d] + ' ' + JSON.stringify([u[0].task, u[0].sf, u[0].torp, u[0].x, u[0].y])); secs(11); say(b.dead, 'still up'); say(till(() => u.every((v) => v.inside === pen.id && v.torp === 6), 120), 'not back and loaded: ' + JSON.stringify([u[0].inside, u[0].torp, u[0].sf])); const a = hashState(), txt = serializeGame(); deserializeGame(txt); say(hashState() === a, 'a load changes it');`, 'Pikes cut a deck down');
  is(`start(); empty(); quietSky(); rich(); const c = deck(by(-1, 1, 1), 1, 1); computeTerritory(); const [x, y] = stiltMid(c); addSay = 0; const m0 = G().leg[c]; bombImpact({ owner: 0, x1: x, y1: y, x0: x, y0: y, t: 1, dur: 1 }); say(G().leg[c] < m0, 'a bomb does nothing to the legs');`, 'Bombs hurt legs');
});

part('sky', () => {
  is(`start(); empty(); quietSky(); const b = put(0, 'smelter', stiltTiles(by(2, 0))[0]); let hit = null; for (let k = 0; k < 20; k++) { const h = stiltStrike(); if (h.owner === 0) hit = h; } say(hit === b, 'hit ' + (hit && hit.type)); say(b.zapT > S.time && stiltIdle(b), 'still on'); secs(1); say(/Struck/.test(b.status), b.status); secs(20); say(!stiltIdle(b), 'still off'); const r = put(0, 'rod', stiltTiles(by(2, 0))[7]); hit = null; delete b.zapT; secs(0.1); for (let k = 0; k < 20; k++) stiltStrike(); say(!b.zapT && r.rodT > S.time, 'the rod missed it'); say(stiltSpeed(b) === 4 / 3 && stiltSpeed(base(0)) === 1, 'no surge'); secs(41); say(stiltSpeed(b) === 1, 'for good');`, 'Lightning and rods');
  is(`start(); G().wv.at = 1e8; secs(60); let n = G().bolt.n; say(n === 0, 'early'); secs(300); n = G().bolt.n; say(n >= 4 && n <= 9, n + ' strikes in six minutes'); G().calm.at = S.time + 25; secs(10); say(G().calm.said === 1, 'no notice'); say(stiltAir() === 0.5, 'air'); secs(20); say(stiltCalm() && stiltAir() === 1, 'not calm'); n = G().bolt.n; secs(80); say(G().bolt.n === n, 'lightning in a calm'); secs(10); say(!stiltCalm() && G().calm.at > S.time + 300, 'calm goes on'); G().wv.at = G().calm.at + 20; G().wv.said = 0; secs(400); say(!stiltCalm() || !G().wv.said, 'a wave in a calm');`, 'Calm spells');
});

part('rivals', () => {
  for (const lv of ['normal', 'sovereign']) is(`start({ humans: [0], difficulty: '${lv}', seed: 5 }); secs(200); const k = G().k.filter((v, c) => v && G().o[c] === 1 && v < 3).length, B = (t) => S.buildings.filter((b) => !b.dead && b.built && b.owner === 1 && b.type === t).length; say(k >= 5, k + ' decks after 200 s'); say(B('mine') && B('smelter') && B('kiln'), 'no mine, Smelter or Cement Works'); G().wv.at = S.time + 41; G().wv.said = 0; secs(38); say((S.players[1].stats.waveCover || 0) > 0, 'no cover');`, 'A rival grows, ' + lv);
  is(`start({ humans: [0], difficulty: 'hard' }); quietSky(); secs(5); const a = deck(by(3, 1), 1), b = deck(by(4, 1), 1), c = deck(by(1, -1), 1); put(0, 'depot', stiltTiles(b)[5]); put(0, 'smelter', stiltTiles(b)[9]); computeTerritory(); say(stiltAiWorth(0, a) > stiltAiWorth(0, c) && stiltAiWorth(0, c) === 0, 'worth'); const [x, y] = stiltMid(by(5, 3)), D = one(1, 'destroyer', x, y); D.mag = 20; stiltAiCut(1, []); say(D.task && D.task.type === 'nlegs' && (D.task.c === b || D.task.c === a), 'sent at ' + JSON.stringify(D.task));`, 'It cuts what costs the most');
  is(`const go = () => { start({ humans: [0], difficulty: 'hard' }); secs(150); return hashState(); }; say(go() === go(), 'two of the same game part');`, 'The same game twice');
});

part('mission', () => {
  for (let d = 0; d < 5; d++) is(`globalThis.UI = { sel: [] }; const k0 = MISSIONS.findIndex((m) => m.id === 'stormhold'), Q = MISSIONS[k0]; newGame(missionOptions(k0, ${d}));
    const M = S.mission, met = (n) => goalState(Q.goals[n], M.diff).done, all = [0, 1, 2, 3], bots = (k) => S.bots.filter((u) => u.owner === 0 && !u.dead && u.type === k);
    secs(2); say(bots('warbot').length >= 6 && bots('destroyer').length === 2, 'army ' + bots('warbot').length + ' ' + bots('destroyer').length); say(all.every((n) => !met(n)), 'met at the start: ' + all.filter(met)); say(M.deckMark && M.deckMark[0] === M.ore, 'no mark');
    for (const t of ['smelter', 'fab', 'kiln', 'charger']) say(S.buildings.some((b) => b.owner === 0 && b.type === t && b.built), 'no ' + t);
    for (const g of Q.goals) { g.now && g.now(S); g.focus && g.focus(S); g.count && g.count(S.players[0], S); }
    say(ORDERS.deck(0, M.ore, J.LOW) === '', 'deck: ' + ORDERS.deck(0, M.ore, J.LOW)); say(till(() => met(0), 120), 'no deck');
    say(!G().wv.said, 'the wave came early'); const sm = S.buildings.find((b) => b.owner === 0 && b.type === 'smelter'), s = nearestTile(tIdx(sm.x, sm.y), (t) => canPlace(0, 'rod', t % S.W, (t / S.W) | 0).ok); applyOrder(0, 'place', ['rod', s % S.W, (s / S.W) | 0]); lane(s); say(till(() => met(1), 240), 'no rod: ' + JSON.stringify(S.buildings.filter((b) => b.type === 'rod').map((b) => [b.x, b.y, b.built, b.status])));
    say(till(() => G().wv.said, 12), 'no wave'); const r = ORDERS.takeCover(0); say(r.n >= 6, 'cover ' + r.n + ' ' + r.why); say(till(() => met(2) || (!G().wv.said && !M.wave), 90) && met(2), 'robots were hit: ' + S.players[0].stats.waveHit);
    for (let n = 0; n < 3 && !met(3); n++) { secs(1.2); say(!!M.deckMark, 'nothing marked'); if (!M.deckMark) break; const c = M.deckMark[0], q = ORDERS.deckLegs(0, bots('destroyer').map((u) => u.id), c); say(q.n >= 1, q.why); say(till(() => !G().k[c], 200), 'the deck stands: ' + G().leg[c] + ' ' + JSON.stringify(bots('destroyer').map((u) => [u.x | 0, u.y | 0, u.task, u.mag]))); }
    say(till(() => M.result === 'won', 5), 'not won: ' + M.result + ' ' + all.map(met));`, `the mission on level ${d}`);
});

part('saves', () => {
  is(`start(); rich(); ORDERS.deck(0, by(3, 1), 1); secs(12); deck(by(1, -1), 1); stiltHurt(by(1, -1), 99, 1); G().wv.at = S.time + 10; secs(2); const a = hashState(), txt = serializeGame(); deserializeGame(txt); say(hashState() === a, 'a load changes the game'); secs(30); const b = hashState(); deserializeGame(txt); secs(30); say(hashState() === b, 'and goes on otherwise'); say(!G().k[by(1, -1)] || G().k[by(1, -1)] === 1, 'cells'); const o = JSON.parse(txt), st = o.S || o.state || o;
    for (const f of [(q) => { q.k[0] = 9; }, (q) => { q.leg.pop(); }, (q) => { q.wv.dir = 7; }, (q) => { q.tilt = [[1]]; }, (q) => { delete q.bed; }]) { const c = JSON.parse(txt), q = (c.S || c.state || c).stilt; f(q); let bad = 0; try { deserializeGame(JSON.stringify(c)); } catch (e) { bad = 1; } say(bad, 'a broken save loads: ' + f); }`, 'Saves');
});

console.log(`${checks - fails} of ${checks} checks passed`);
process.exit(fails ? 1 : 0);

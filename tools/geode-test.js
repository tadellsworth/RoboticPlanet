// The Geode (js/geode.js), with the real game code and no browser. Run: node tools/geode-test.js [part] [share, as 0/3]
// Parts (all of them when none is named):
//   map     both halves the same, what can be walked to, where the light starts
//   light   where the light goes: turning, the Heart, what stops it
//   beam    in one beam: faster work, batteries, what is left alone
//   burn    where two meet: robots, buildings, who walks out
//   turn    the order Turn Crystal
//   blow    heaps and crystals shot at, blasts one after another, growing back
//   saves   saves and the multiplayer check
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'caves', 'hubs', 'deep'];
const src = files.filter((f) => fs.existsSync(path.join(__dirname, '..', 'js', f + '.js'))).map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const HELP = `
const SHAPE = SHAPE_PRESETS.findIndex((p) => p.geode), start = (more) => { newGame({ shape: SHAPE, seed: 11, size: 1, rich: 2, mode: 'versus', players: 2, victory: 'capture', difficulty: 'normal', upgrades: 'full', humans: [0, 1], ...more }); };
const secs = (s) => { for (let k = 0; k < Math.round(s / SIM_STEP); k++) simStep(SIM_STEP); };
const till = (ok, s) => { for (let k = Math.ceil(s / SIM_STEP); k > 0 && !ok(); k--) simStep(SIM_STEP); return !!ok(); };
const near4 = (t) => { const i = t % S.W; return [i > 0 ? t - 1 : -1, i < S.W - 1 ? t + 1 : -1, t - S.W, t + S.W].filter((u) => u >= 0 && u < S.W * S.H); };
const flood = (s, ok) => { const seen = new Set([s]), q = [s]; for (let h = 0; h < q.length; h++) for (const u of near4(q[h])) if (!seen.has(u) && ok(u)) { seen.add(u); q.push(u); } return seen; };
const base = (p) => getE(S.players[p].lander), xyOf = (t) => [t % S.W, (t / S.W) | 0], at = (b) => tIdx(Math.floor(b.x), Math.floor(b.y));
const stock = (p, o) => { const L = base(p); for (const g in o) L.stock[g] = o[g]; };
/** One robot of a kind of player p's at (x, y), full and with nothing to do. */
const one = (p, kind, x, y) => { const u = addBot(p, kind, Math.floor(x), Math.floor(y)); u.x = x; u.y = y; u.bat = 100; u.task = null; u.path = null; if (isArmy(u)) { u.ammo = botMag(kind, p); if (botTank(kind, p)) u.gel = botTank(kind, p).cap; } return u; };
const empty = () => { for (const u of S.bots.slice()) { exitBuilding(u); killBot(u, true); } };
const G = () => S.geode, still = (u) => { u.task = { type: 'stand' }; return u; };
/** Point crystal k the way a, as if a robot had turned it. */
const aim = (k, a) => { G().a[k] = a; G().n++; };
/** Tiles with so many cracks' light, \`ok\` open ground with nothing on them, nearest (x, y) first. */
const lit = (n, x, y, ok = () => true) => { const out = []; for (let t = 0; t < S.W * S.H; t++) if (gemAt(t) === n && walkable(t) && !S.bAt[t] && !S.res[t] && ok(t)) out.push(t); return out.sort((a, b) => dist2(a % S.W, (a / S.W) | 0, x, y) - dist2(b % S.W, (b / S.W) | 0, x, y) || a - b); };
const mid = (t) => [(t % S.W) + 0.5, ((t / S.W) | 0) + 0.5];
/** Stand a working building of player p's on tile t. */
const put = (p, type, t) => { S.owner.fill(p); const b = addBuilding(p, type, t % S.W, (t / S.W) | 0, true); return b; };
/** Two beams that meet beside player 0's Command Base: the Heart points at crystal 1's row. */
const HEART = 12, cross = () => { aim(HEART, 2); return lit(2, 24, 45); };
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
  for (const [size, seeds] of [[1, [1, 5, 7, 11, 23, 42, 99, 1234]], [2, [5, 11, 21, 77]]]) for (const seed of seeds) is(`
    start({ size: ${size}, seed: ${seed} }); const N = S.W * S.H, mir = (t) => N - 1 - t, b0 = at(base(0)), b1 = at(base(1)), D = gem();
    say(b1 === mir(b0), 'bases are no twins'); say(S.settings.biome === 'geode', S.settings.biome); say(G().gems.length === 13 && G().burst.length === 12, 'crystals');
    for (let t = 0; t < N; t++) if (['terrain', 'res', 'amt', 'fert', 'elev'].some((k) => S[k][t] !== S[k][mir(t)]) || D.num[t] !== D.num[mir(t)]) { say(false, 'halves differ at ' + xyOf(t)); break; }
    const walk = flood(b0, (t) => walkable(t) || S.bAt[t]); say(walk.has(b1), 'the bases are not joined on foot'); let lost = 0, un = 0, spare = 0, room = 0;
    for (let t = 0; t < N; t++) { if (S.res[t] && !walk.has(t)) lost++; if (S.terrain[t] === T_GROUND && !walk.has(t)) un++; if (D.num[t] > 1) spare++; if (D.num[t] === 1 && walk.has(t) && !S.res[t] && canPlace(0, 'depot', t % S.W, (t / S.W) | 0, true).ok) room++; }
    say(!lost, lost + ' deposits out of reach'); say(!un, un + ' tiles out of reach'); say(!spare, 'light burns at the start: ' + spare); say(room > 25, 'room to build in the light at home: ' + room);
    for (const g of [R_ORE, R_CRYSTAL, R_STALK, R_BOULDER, R_OIL]) say(S.res.some((r) => r === g), 'no ' + g); say(S.fert.some((v) => v), 'no Soil');
    for (let k = 0; k < 3; k++) say(D.beams.some((b) => b.from === k) && D.beams.some((b) => b.from === k + 6), 'crystal ' + k + ' has no light at the start'); say(gemSpot(0, base(0).x, base(0).y) >= 0 && [0, 1, 2, 12].every((k) => gemStand(k, base(0).x, base(0).y) >= 0), 'a crystal no robot can reach');`, `The Geode, size ${size}, seed ${seed}`);
  is(`start({ size: 4 }); say(S.settings.size === 2, 'plays at size ' + S.settings.size); start({ size: 0 }); say(S.settings.size === 1, 'and at ' + S.settings.size); start({ victory: 'uplinks', events: true, caves: true, nuke: true, movingNight: true, murmur: 'active' }); say(!S.events && !S.settings.nuke && !S.victory && !S.uplinks?.length && !S.posts?.length, 'things from the sky');
    for (const [type, no] of [['airfield', 1], ['missile', 1], ['terminal', 1], ['flak', 1], ['mine', 0], ['smelter', 0], ['depot', 0], ['farm', 0], ['turret', 0], ['mortar', 0], ['factory', 0]]) if (BDEFS[type]) say(!!spaceOff(type) === !!no, type + ': ' + spaceOff(type));
    const [x, y] = G().gems[0], t = tIdx(Math.floor(x), Math.floor(y)); say(/crystal/.test(canPlace(0, 'wall', t % S.W, (t / S.W) | 0, true).reason || ''), 'a Wall in a crystal'); say(!canRoad(0, t % S.W, (t / S.W) | 0), 'a road through a crystal');`, 'What the closed roof rules out');
});

part('light', () => {
  is(`start(); const D = gem(), b = (k) => gem().beams.find((q) => q.from === k); say(b(4).to === 0 && b(0).to === 3 && b(3).to === 1 && b(1).to === 2 && b(5).to === 12 && b(11).to === 12, 'the way at the start'); say(!b(12), 'the Heart points at the roof');
    aim(12, 2); say(b(12) && gemCount(b(12).on) === 2, 'the Heart passes on two lights'); say(lit(2, 24, 44).length > 10, 'and they burn'); aim(12, -1); say(!lit(2, 0, 0).length, 'burning with the Heart at the roof');
    aim(0, 6); say(!b(3) && !b(1) && !b(2), 'light past a crystal turned away'); aim(0, 0); say(b(2), 'and back');`, 'Where the light goes');
  is(`start(); const D0 = gem().num.slice(), hit = []; for (let k = 0; k < 6; k++) hit.push(G().burst.findIndex((_, h) => h === k)); let changed = 0; for (let k = 0; k < 3; k++) for (let a = 0; a < 8; a++) { const beams = gemLight(k, a); if (beams.some((b) => b.from === k && b.a === a)) changed++; } say(changed >= 20, 'the look ahead ' + changed); say(D0.every((v, t) => v === gem().num[t]), 'looking ahead changed the light');`, 'Looking ahead');
  is(`start(); empty(); const b = gem().beams.find((q) => q.from === 0), t = lit(1, (b.x + b.x1) / 2, b.y)[0]; const w = put(0, 'wall', t); G().n++; say(gem().beams.find((q) => q.from === 0).to === b.to, 'a building stops the light'); const far = gem().beams.find((q) => q.from === 0), i = Math.floor((far.x + far.x1) / 2); for (let j = -1; j < 2; j++) S.terrain[tIdx(i, Math.floor(far.y) + j)] = T_ROCK; G().n++; say(gem().beams.find((q) => q.from === 0).x1 < i + 0.5, 'rock does not stop it');`, 'What stops the light');
});

part('beam', () => {
  is(`const go = (n) => { start(); const b = put(0, 'smelter', lit(n, 22, 56, (q) => near4(q).every((v) => !S.bAt[v] && walkable(v)))[0]); let on = 0, done = 0, was = 0; for (let k = 0; k < 2400; k++) { b.stock.ore = b.stock.fiber = 20; b.stock.alloy = 0; const w = getE(b.staff); if (w) w.bat = 100; simStep(SIM_STEP); const now = b.timer || 0; if (w && w.inside === b.id && now > was) { on++; done += now - was; } was = now; } return on > 300 ? done / on : 0; }; const a = go(0), c = go(1); say(a > 0 && Math.abs(c / a - 1.5) < 0.05, 'out of it ' + a + ', in it ' + c);`, 'A Smelter in the light');
  is(`const go = (n) => { start(); empty(); const foe = (() => { for (const t of lit(n, 24, 56)) { const [x, y] = mid(t); const o = nearestTile(t, (v) => v !== t && walkable(v) && !S.bAt[v] && dist(...mid(v), x, y) > 2.6 && gemAt(v) === 0); if (o >= 0 && dist(...mid(o), x, y) < 4) return [t, o]; } })(), b = put(0, 'turret', foe[0]), u = still(one(1, 'bulwark', ...mid(foe[1]))); b.stock = b.stock || {}; b.stock.ammo = 99; b.ammo = 99; u.hp = 9999; let shots = 0, cd = 0; for (let k = 0; k < 900; k++) { u.hp = 9999; u.shield = 0; simStep(SIM_STEP); if ((b.cd || 0) > cd + 0.05) shots++; cd = b.cd || 0; b.stock.ammo = 99; b.ammo = 99; } return shots; }; const a = go(0), c = go(1); say(a > 5 && Math.abs(c / a - 1.5) < 0.12, 'shots out of it ' + a + ', in it ' + c);`, 'A Pulse Turret in the light');
  is(`start(); empty(); const [t] = lit(1, 24, 56), u = still(one(0, 'warbot', ...mid(t))), e = still(one(1, 'worker', ...mid(lit(1, 24, 56)[3]))), o = still(one(0, 'warbot', ...mid(lit(0, 24, 58)[0]))); u.bat = e.bat = o.bat = 40; e.x = mid(t)[0] + 0.2; secs(3); say(u.bat > 55, 'a Warbot in the light: ' + u.bat); say(o.bat <= 40, 'one out of it: ' + o.bat); say(u.hp === BOTS.warbot.hp || u.hp === maxHp(u), 'one light hurts');`, 'Batteries in the light');
  is(`start(); const a = lit(1, 24, 56)[0], b = lit(0, 24, 56)[0]; for (const t of [a, b]) { S.res[t] = R_CROP; S.grow[t] = 0.1; S.owner[t] = 0; } growStalks(5); const r = (S.grow[a] - 0.1) / (S.grow[b] - 0.1); say(Math.abs(r - 1.5) < 0.05, 'crops ' + r);`, 'Crops in the light');
});

part('burn', () => {
  is(`start(); empty(); const [t] = cross(); say(t !== undefined, 'nowhere burns'); const res = {}; for (const [kind, s] of [['worker', 2], ['warbot', 4], ['bulwark', 10]]) { const u = still(one(1, kind, ...mid(t))), t0 = S.time; if (u.shield !== undefined) u.shield = 0; if (!isArmy(u)) { let dead = false; for (let k = 0; k < 90 && !u.dead; k++) { u.x = mid(t)[0]; u.y = mid(t)[1]; u.task = null; u.path = null; simStep(SIM_STEP); } } else till(() => u.dead, 20); say(u.dead && Math.abs(S.time - t0 - s) < s * 0.35 + 0.3, kind + ' gone after ' + (S.time - t0)); }`, 'What burning does to robots');
  is(`start(); empty(); const ts = cross(), t = ts[0], b = put(0, 'depot', t), q = ts.find((v) => dist(...mid(v), ...mid(t)) > 3), m = put(0, 'bunker', q), f = put(1, 'depot', ts.find((v) => !S.bAt[v] && dist(...mid(v), ...mid(t)) > 3 && dist(...mid(v), ...mid(q)) > 2)); const a = b.armor; secs(2); say(Math.abs(a - b.armor - 6) < 1.1, 'a Depot lost ' + (a - b.armor)); secs(60); say(b.dead && f.dead, 'they stand after a minute'); say(!m.dead && m.armor === 1, 'a Bunker ' + m.armor); say(S.msgs.some((x) => /burned down your/.test(x.text)), 'no word of it'); const L = base(0); const was = L.armor; const n = gem().num; for (let v = 0; v < n.length; v++) n[v] = 2; secs(3); say(L.armor === was, 'a Command Base burned');`, 'What burning does to buildings');
  is(`start(); empty(); const [t] = cross(), idle = one(1, 'warbot', ...mid(t)), told = still(one(1, 'warbot', ...mid(cross()[5]))), wk = one(0, 'worker', ...mid(cross().filter((q) => near4(q).some((v) => walkable(v) && gemAt(v) < 2))[9])); secs(3); say(!idle.dead && gemAt(at(idle)) < 2, 'an idle Warbot stays'); say(gemAt(at(told)) > 1, 'one told to stand walked off'); say(!wk.dead && gemAt(at(wk)) < 2, 'a Worker stays'); say(!canPlace(0, 'depot', t % S.W, (t / S.W) | 0, true).ok && /burn/.test(canPlace(0, 'depot', t % S.W, (t / S.W) | 0, true).reason), 'a building where it burns');`, 'Who walks out of it');
  is(`start(); empty(); cross(); const go = (v) => nearestTile(v, (t) => walkable(t) && !S.bAt[t] && !S.res[t]), from = go(tIdx(16, 45)), to = go(tIdx(28, 45)), hot = (p) => p.filter((v) => gemAt(v) > 1).length, u = one(0, 'warbot', 16.5, 45.5); say(walkable(from) && walkable(to), 'the check has no ground'); const p = findPath(...xyOf(from), ...xyOf(to), u.owner, routeOpts(u)); say(p && hot(p) <= 5, 'a Warbot goes along the light: ' + (p && hot(p))); aim(0, 6); const q = findPath(...xyOf(from), ...xyOf(to), u.owner, routeOpts(u)); say(q && q.length < 40, 'the way with no light ' + (q && q.length));
    const w = one(0, 'worker', 20.5, 45.5); aim(0, 0); w.task = { type: 'home', bld: 0 }; w.path = [tIdx(21, 45), tIdx(22, 45), tIdx(23, 45), tIdx(24, 45), tIdx(25, 45), tIdx(26, 45), tIdx(27, 45)]; w.pi = 0; secs(4); say(!w.dead && gemAt(at(w)) < 2, 'a Worker walks into it');`, 'The way round, and a Worker that waits');
});

part('turn', () => {
  is(`start(); empty(); const g = G().gems[1], w = one(0, 'worker', g[0] - 4, g[1] + 0.2), b = one(0, 'warbot', g[0] - 6, g[1] + 0.2), h = one(0, 'hauler', g[0] - 3, g[1] + 0.2); let r = ORDERS.gemTurn(0, [h.id], 1, 6); say(!r.n && /Only Workers and Warbots/.test(r.why), r.why); r = ORDERS.gemTurn(0, [h.id, b.id, w.id], 1, 6); say(r.n === 1, r.why); say(w.task && w.task.gem === 'turn', 'the nearest does not go');
    const s0 = S.time; say(till(() => w.task && w.task.on, 20), 'never starts'); const s1 = S.time; say(G().a[1] === 4, 'turned before it is done'); say(till(() => G().a[1] === 6, 12), 'never turned'); say(Math.abs(S.time - s1 - 8) < 0.3, 'took ' + (S.time - s1)); say(!w.task || w.task.type !== 'tideburn', 'goes on'); say(gem().beams.find((q) => q.from === 1).a === 6, 'the light did not follow'); say(S.players[0].stats.gemTurns === 1, 'not counted');`, 'A Worker turns a crystal');
  is(`start(); empty(); const g = G().gems[1], u = one(1, 'warbot', g[0] - 3, g[1] + 0.2); const r = ORDERS.gemTurn(1, [u.id], 1, 2); say(r.n === 1, r.why); till(() => u.task && u.task.on, 20); say(S.msgs.some((m) => m.p === 0 || /An enemy is turning your crystal/.test(m.text)), 'no warning'); secs(5); killBot(u); secs(6); say(G().a[1] === 4, 'turned by a robot that was destroyed');
    const v = one(1, 'warbot', g[0] - 3, g[1] + 0.2); ORDERS.gemTurn(1, [v.id], 1, 2); say(till(() => G().a[1] === 2, 25), 'an enemy cannot turn it'); say(S.msgs.some((m) => /An enemy turned your crystal/.test(m.text)), 'no word');`, 'An enemy Warbot turns it, or is destroyed first');
  is(`start(); empty(); const u = one(0, 'warbot', 24, 41); let r = ORDERS.gemTurn(0, [u.id], 12, 2); say(r.n === 1, r.why); say(till(() => u.task && u.task.on, 20), 'never starts'); const t0 = S.time; say(S.msgs.filter((m) => /turning the Heart/.test(m.text)).length >= 1, 'no warning'); secs(38); say(G().a[12] === -1, 'too soon'); say(till(() => G().a[12] === 2, 5), 'not after 40 s: ' + (S.time - t0));
    r = ORDERS.gemTurn(0, [u.id], 12, -1); say(r.n === 1, 'back to the roof: ' + r.why); for (const [k, a, w] of [[12, 2, /points that way/], [3, 0, /set in the rock/], [4, 0, /set in the rock/], [1, 9, /eight ways/], [1, -1, /eight ways/], [44, 0, /no big crystal/]]) { r = ORDERS.gemTurn(0, [u.id], k, a); say(!r.n && w.test(r.why), k + ',' + a + ': ' + r.why); }`, 'The Heart, and what cannot be turned');
  is(`start(); const r = ORDERS.gemTurn(0, [], 0, 6); say(r.n === 1, r.why); say(till(() => G().a[0] === 6, 60), 'no Worker did it');`, 'A free Worker from the Command Base');
});

part('blow', () => {
  is(`start(); empty(); const [x, y] = G().burst[0], us = [0, 1, 2, 3].map((k) => one(0, 'warbot', x + 0.3 * k, y + 7)); let r = ORDERS.gemShoot(0, us.map((u) => u.id), 100); say(r.n === 4, r.why); const hp0 = us.map((u) => u.hp); say(till(() => G().open[0], 40), 'never blew up'); secs(1); say(us.every((u, k) => !u.dead && u.hp === hp0[k]), 'the blast reached those who shot'); const t = tIdx(Math.floor(x), Math.floor(y)); say(walkable(t), 'no gap'); say(S.loot.some((l) => l.goods.crystal === 20), 'no Crystal'); say(!us[0].task || us[0].task.type !== 'tideburn', 'still shooting'); r = ORDERS.gemShoot(0, us.map((u) => u.id), 100); say(!r.n, 'shot twice'); secs(260); say(G().open[0], 'a heap grew back');`, 'Warbots shoot a heap');
  is(`start(); empty(); const [x, y] = G().burst[4], c = still(one(0, 'warbot', x + 1.6, y + 2)), f = still(one(0, 'warbot', x, y + 4.4)); gemHurt(104, 39, 0); secs(1); say(!G().open[4], 'too soon'); gemHurt(104, 1, 0); secs(0.2); say(G().open[4] && c.dead && !f.dead, 'blast ' + G().open[4] + c.dead + f.dead); say(S.msgs.some((m) => /Exploding crystal destroyed 1 robot/.test(m.text)), 'no word');`, 'What a blast does');
  is(`start(); empty(); G().burst[1][0] = G().burst[0][0] + 3.6; G().burst[1][1] = G().burst[0][1]; gemFuse(100, 0, 0); secs(0.2); say(G().open[0] && !G().open[1], 'both at once'); secs(0.5); say(G().open[1], 'the next one did not go');`, 'One sets off the next');
  is(`start(); empty(); const [x, y] = G().gems[1], t = tIdx(Math.floor(x), Math.floor(y)); aim(1, 6); gemHurt(1, 150, 1); secs(0.2); say(G().gone[1] > 0 && walkable(t), 'it stands'); const D = gem(); say(!D.beams.some((b) => b.from === 1), 'it passes light on'); const b3 = D.beams.find((b) => b.from === 3); say(b3 && b3.to !== 1, 'the light does not run on'); say(!canPlace(0, 'wall', t % S.W, (t / S.W) | 0, true).ok, 'a building where it grows'); say(!ORDERS.gemTurn(0, [], 1, 2).n, 'turned while gone');
    const u = still(one(0, 'warbot', ...mid(t))); secs(200); say(G().gone[1] > 0, 'back too soon'); secs(42); say(!G().gone[1] && !walkable(t) && G().a[1] === 6, 'not back as it was'); say(!u.dead && walkable(at(u)), 'a robot inside it'); say(gem().beams.some((b) => b.from === 1), 'no light from it');`, 'A big crystal blows up and grows back');
  is(`start(); empty(); say(!ORDERS.gemShoot(0, [one(0, 'warbot', 24, 42).id], 12).n, 'the Heart can be shot'); say(!gemBreaks(3) && !gemBreaks(4) && gemBreaks(0), 'what breaks'); const [x, y] = G().burst[2], h = G().hhp[2]; scarBlast(x + 1, y, 1, { by: 1 }); say(G().hhp[2] < h, 'a blast beside a heap does nothing'); const m = one(0, 'torch', x, y + 6), r = ORDERS.gemShoot(0, [m.id], 102); say(!r.n && /guns/.test(r.why), r.why);`, 'What breaks, and what sets it off');
  is(`start(); empty(); const [x, y] = G().burst[4]; let b = null; S.owner.fill(0); for (let t = 0; t < S.W * S.H && !b; t++) { const [i, j] = mid(t), d = dist(i, j, x, y); if (d > 5 && d < 7 && canPlace(0, 'mortar', t % S.W, (t / S.W) | 0, true).ok) b = put(0, 'mortar', t); } say(b, 'no spot'); b.stock.ammo = 20; const r = ORDERS.gemShoot(0, [b.id], 104); say(r.n === 1, r.why); say(till(() => G().open[4], 40), 'never blew up: ' + G().hhp[4]); secs(10); say(b.iceT === undefined, 'goes on shooting'); const q = ORDERS.gemShoot(0, [b.id], 107); say(!q.n && /range|Too close/.test(q.why), q.why);`, 'A Mortar Pit shoots a heap');
});

part('saves', () => {
  is(`start(); aim(1, 6); gemHurt(0, 150, 0); secs(2); const [x, y] = G().burst[2], us = [one(0, 'warbot', x, y + 6), one(0, 'worker', 20, 58)]; ORDERS.gemShoot(0, [us[0].id], 102); ORDERS.gemTurn(0, [us[1].id], 2, 2); secs(3); const txt = serializeGame(), h0 = hashState(); const run = () => { for (let k = 0; k < 600; k++) simStep(SIM_STEP); return hashState(); }; const a = run(); deserializeGame(txt); say(hashState() === h0, 'loaded, it is another game'); const b = run(); say(a === b, 'played on, they part');`, 'A save in the middle of it');
  is(`start(); const good = serializeGame(); const no = (what, fn) => { const o = JSON.parse(good); fn(o); let threw = false; try { deserializeGame(JSON.stringify(o)); } catch (e) { threw = true; } say(threw, what + ' was let in'); }; no('no Geode', (o) => { delete o.geode; }); no('a crystal that points nowhere', (o) => { o.geode.a[0] = 11; }); no('a short list', (o) => { o.geode.hp.pop(); }); no('a crystal off the map', (o) => { o.geode.gems[0][0] = 900; }); no('a wrong blast', (o) => { o.geode.due = [[77, 1, 0]]; }); no('health past full', (o) => { o.geode.hhp[0] = 1e6; }); no('another map', (o) => { o.settings.shape = 0; }); deserializeGame(good);`, 'Broken saves');
  is(`const go = () => { start({ humans: [0], difficulty: 'hard' }); secs(120); return hashState(); }; say(go() === go(), 'two of the same game part');`, 'The same game twice');
});

console.log(fails ? `${fails} of ${checks} checks failed.` : `All ${checks} checks passed.`);
process.exit(fails ? 1 : 0);

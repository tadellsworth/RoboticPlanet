// Under the Ice (js/ocean-ice.js), with the real game code and no browser. Run: node tools/ocean-ice-test.js [part] [share, as 0/3]
// Parts (all of them when none is named):
//   map    both halves the same, the plates, the lead, what can be walked to
//   fall   how many explosions, the warning, what falling ice does, the hole, daylight, who walks out from under it
//   walls  explosions and Torches opening the ice walls
//   shoot  Pikes and Mortar Pits told to shoot the ice
//   saves  saves and the multiplayer check
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'caves', 'hubs', 'deep'];
const src = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const HELP = `
const OCEAN_SHAPE = SHAPE_PRESETS.findIndex((p) => p.ice), start = (more) => { begin(more); secs(0.2); }, begin = (more) => newGame({ shape: OCEAN_SHAPE, seed: 11, size: 1, rich: 2, mode: 'versus', players: 2, victory: 'capture', difficulty: 'normal', upgrades: 'full', humans: [0, 1], ...more });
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
/** The plate over open floor, of thickness th, nearest building b, with no dome, wall or cave of any kind near it; its middle tile. */
const plateBy = (b, th, ok) => { let best = 0, bd = Infinity; for (let k = 1; k < S.ice.th.length; k++) { if (S.ocean.ice.thick[k] !== th) continue; const L = iceTiles(k), c = iceMid(k), t = tIdx(Math.floor(c.x), Math.floor(c.y)); if (L.length < 12 || !L.includes(t) || L.some((q) => seaWall(q) || S.cave[q] || S.bAt[q] || !walkable(q)) || (ok && !ok(k, t))) continue; const d = dist2(c.x, c.y, b.x, b.y); if (d < bd) { bd = d; best = k; } } return best; };
const midOf = (k) => { const c = iceMid(k); return tIdx(Math.floor(c.x), Math.floor(c.y)); };
const boom = (t, n = 1, by = -1) => { const [i, j] = xyOf(t); for (let q = 0; q < n; q++) iceBlast(i + 0.5, j + 0.5, 0.4, by); };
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

part('map', () => {
  const is = checksOf();
  for (const [size, seeds] of [[1, [1, 7, 11, 21, 37, 42, 99, 1234]], [2, [5, 11, 21, 77]]]) for (const seed of seeds) is(`
    start({ size: ${size}, seed: ${seed} }); const N = S.W * S.H, mir = (t) => N - 1 - t, O = S.ocean.ice, L = S.players.map((P) => getE(P.lander)), b0 = at(L[0]), b1 = at(L[1]);
    say(b1 === mir(b0), 'bases are no twins');
    for (let t = 0; t < N; t++) if (['terrain', 'res', 'amt', 'fert', 'elev', 'cave'].some((k) => S[k][t] !== S[k][mir(t)]) || seaAt(t) !== seaAt(mir(t)) || O.thick[O.plate[t]] !== O.thick[O.plate[mir(t)]] || iceWallAt(t) !== iceWallAt(mir(t))) { say(false, 'halves differ at ' + t); break; }
    say(O.lead.length > S.W && O.lead.every((t) => O.plate[t] === 0) && O.plate.filter((k) => !k).length === O.lead.length, 'the lead');
    const n = iceTiles(1).length && O.thick.slice(1).map((v, k) => iceTiles(k + 1).length); say(Math.min(...n) >= 9 && Math.max(...n) <= 48, 'plates of ' + Math.min(...n) + ' to ' + Math.max(...n));
    say([1, 2, 3].every((v) => O.thick.includes(v)), 'all three kinds'); say(O.thick[O.plate[b0]] === 3, 'thick over a base');
    const walk = flood(b0, (t) => walkable(t) || S.bAt[t]); say(walk.has(b1), 'the bases are not joined on foot');
    say(S.ocean.hide.every((l) => l.length >= 9 && l.every((t) => walk.has(t) && !iceDay(t))), 'hiding kelp in daylight, or out of reach: ' + S.ocean.hide.map((l) => l.length + ',' + l.filter((t) => !walk.has(t)).length + ',' + l.filter(iceDay).length).join(' ')); say(S.ocean.vents.length === 2 && !S.ocean.br.length, 'vents');
    const C = parts((t) => S.cave[t] === 1); say(C.length >= 2 && C.every((c) => walk.has(c[0])), 'caves ' + C.length);
    say(S.terrain.every((v) => v !== T_CHASM), 'a trench');`, `Under the Ice, size ${size}, seed ${seed}`);
  is(`start(); const t = [...S.ocean.ice.wall][20], [i, j] = xyOf(t); say(!canPlace(0, 'wall', i, j, true).ok, 'a Wall in the ice'); say(/ice wall/.test(seaKeepWhy(t)), seaKeepWhy(t));`, 'nothing is built in an ice wall');
});

part('fall', () => {
  const is = checksOf();
  is(`start(); for (const [th, n] of [[1, 6], [2, 12], [3, 24]]) { const k = plateBy(base(0), th), t = midOf(k); boom(t, n - 1); say(S.ice.st[k] === 0 && S.ice.cr[k] === n - 1, th + ' fell early'); boom(t); say(S.ice.st[k] === 1, th + ' holds after ' + n); secs(4.8); say(S.ice.st[k] === 1, 'fell at once'); secs(0.4); say(S.ice.st[k] === 2 && S.ice.falls > 0, 'never fell'); }`, 'how many explosions bring a plate down, and five seconds till it falls');
  is(`start(); const k = plateBy(base(0), 2), t = midOf(k); boom(t, 5); secs(19); say(S.ice.cr[k] === 5, 'closed early'); secs(2); say(S.ice.cr[k] === 4, 'no crack closed: ' + S.ice.cr[k]); secs(10); boom(t); say(S.ice.cr[k] === 5, 'x'); secs(19); say(S.ice.cr[k] === 5, 'closing while it is hit'); secs(110); say(S.ice.cr[k] === 0 && S.ice.t[k] === 0, 'never whole again: ' + S.ice.cr[k]);`, 'cracks close one every 20 seconds after the last blast');
  is(`start(); noArmy(0); noArmy(1); const k = plateBy(base(0), 2), t = midOf(k), [i, j] = xyOf(t), us = [['worker', 0], ['hauler', 0], ['warbot', 0], ['torch', 1], ['bulwark', 1]].map(([kind]) => { const u = addBot(0, kind, i + 0.5, j + 0.5); u.bat = 100; u.task = isArmy(u) ? { type: 'hold', x: i, y: j } : null; return u; });
    boom(t, 12, 1); S.ice.t[k] = S.time; secs(0.1); say(us.slice(0, 3).every((u) => u.dead), 'alive: ' + us.slice(0, 3).filter((u) => !u.dead).map((u) => u.type)); say(us.slice(3).every((u) => !u.dead && u.hp < u.maxHp), 'dead: ' + us.slice(3).filter((u) => u.dead).map((u) => u.type)); say(S.players[1].stats.iceFalls === 1, 'not counted'); say(S.msgs.some((m) => /Falling ice destroyed 3 robots/.test(m.text || m.msg || JSON.stringify(m))), 'not told');`, 'what falling ice does to robots');
  is(`start(); S.owner.fill(0); for (const [type, lives] of [['farm', 0], ['mortar', 0], ['torpturret', 1], ['bunker', 1], ['outpost', 1]]) { const k = plateBy(base(0), 2, (q) => S.ice.st[q] === 0), [i, j] = xyOf(midOf(k)), r = canPlace(0, type, i, j, true), b = addBuilding(0, type, i, j, true); boom(midOf(k), 12, 1); secs(5.2); say(!b.dead === !!lives, type + (b.dead ? ' destroyed' : ' stands')); }`, 'what falling ice does to buildings');
  is(`start(); const d = base(0), k = S.ocean.ice.plate[at(d)], s = put(0, 'smelter', d), a = s.armor; S.ice.st[k] = 1; S.ice.t[k] = S.time; secs(0.1); say(d.gl.up && d.gl.hp <= 160 - 26 && d.gl.hp >= 79, 'glass at ' + d.gl.hp); say(!s.dead && s.armor === a, 'hurt under the glass');`, 'whole glass takes it for everything beneath');
  is(`start(); noArmy(0); noArmy(1); const [u] = subs(0, 'pike', 1), [v] = subs(0, 'cargosub', 1), k = plateBy(base(0), 2), [i, j] = xyOf(midOf(k)); for (const w of [u, v]) { w.inside = 0; w.x = i + 0.5; w.y = j + 0.5; w.alt = 1; w.sf = { ph: 'hold', tx: w.x, ty: w.y }; } u.task = { type: 'hold', x: u.x, y: u.y }; S.ice.st[k] = 1; S.ice.t[k] = S.time; simStep(SIM_STEP); say(u.dead && !v.dead, 'Pike ' + u.hp + ', Cargo Sub ' + v.hp);`, 'submarines under it');
  is(`start(); const t = [...S.cave.keys()].find((q) => S.cave[q] === 1 && S.ocean.ice.plate[q]), k = S.ocean.ice.plate[t], [i, j] = xyOf(t), u = addBot(0, 'worker', i + 0.5, j + 0.5); boom(t, 30); say(S.ice.cr[k] === 0 && !S.ice.st[k], 'cracked through the rock'); S.ice.st[k] = 1; S.ice.t[k] = S.time; simStep(SIM_STEP); say(!u.dead && u.hp === u.maxHp, 'hurt in a cave'); say(!iceDay(t) && !iceSlab(t), 'daylight in a cave');`, 'rock keeps it off a sea cave');
  // The hole.
  is(`start(); const k = plateBy(base(0), 2), t = midOf(k), [i, j] = xyOf(t); boom(t, 12); secs(5.2); say(iceDay(t) && iceSlab(t) && /Broken ice/.test(seaKeepWhy(t)), 'no broken ice'); const u = addBot(0, 'worker', i + 0.5, j + 0.5); say(iceSlow(u) === 0.5, 'not slowed'); boom(t, 40); say(S.ice.st[k] === 2 && S.ice.falls === 1, 'fell twice'); secs(90); say(!iceSlab(t) && !seaKeepWhy(t) && iceSlow(u) === 1, 'never melts'); secs(144); say(S.ice.st[k] === 2, 'froze early'); secs(6.5); say(S.ice.st[k] === 0 && S.ice.th[k] === 1, 'never froze over'); boom(t, 6); say(S.ice.st[k] === 1, 'not thin');`, 'the broken ice melts in 90 seconds, the hole freezes over in 4 minutes, thin');
  is(`start(); const k = plateBy(base(0), 2), L = iceTiles(k), t = midOf(k), far = midOf(plateBy(base(1), 2)); for (const q of [t, far]) { S.res[q] = R_STALK; S.grow[q] = 0; S.amt[q] = 5; } S.ice.st[k] = 2; S.ice.t[k] = S.time + 200; secs(20); say(Math.abs(S.grow[t] / S.grow[far] - 2) < 0.05, 'kelp at ' + S.grow[t] + ' and ' + S.grow[far]);`, 'kelp grows twice as fast in daylight');
  is(`start(); const t = S.ocean.hide[0][4], [i, j] = xyOf(t), u = addBot(0, 'warbot', i + 0.5, j + 0.5); say(hideOn(u), 'never hidden'); S.ice.st[S.ocean.ice.plate[t]] = 2; say(!hideOn(u), 'hidden in daylight');`, 'hiding kelp hides nothing in daylight');
  // Out from under it.
  is(`start({ humans: [0] }); noArmy(0); noArmy(1); const k = plateBy(base(0), 2), t = midOf(k), [i, j] = xyOf(t), mk = (p, kind, task) => { const u = addBot(p, kind, i + 0.5, j + 0.5); u.bat = 100; u.ammo = 9; u.task = task; return u; }, idle = mk(0, 'warbot', null), told = mk(0, 'warbot', { type: 'hold', x: i, y: j }), ai = mk(1, 'warbot', { type: 'hold', x: i, y: j }), w = mk(0, 'worker', null), us = [idle, told, ai, w]; for (const u of us) u.cd = 99;
    boom(t, 12); secs(4.6); const under = (u) => iceUnder(u, k); say(!under(idle), 'an idle one stays'); say(under(told), 'one with orders walks off'); say(!under(ai), 'a rival\\'s stays'); say(!under(w), 'a Worker stays'); secs(1); say(!idle.task && ai.task && ai.task.type === 'hold', 'then: ' + JSON.stringify([idle.task, ai.task]));`, 'robots with nothing to do walk out by themselves');
  is(`start({ humans: [], autoplay: true, difficulty: 'hard' }); secs(240); const ks = S.ice.st.map((_, k) => k).filter((k) => k && iceTiles(k).some((t) => S.bots.some((u) => !u.dead && iceUnder(u, k) && !BOTS[u.type].sub && tIdx(Math.floor(u.x), Math.floor(u.y)) === t))); let hit = 0, n = 0; for (const k of ks.slice(0, 12)) { const w = S.bots.filter((u) => iceUnder(u, k) && !BOTS[u.type].sub); S.ice.cr[k] = 23; S.ice.th[k] = 3; boom(iceTiles(k).find((t) => !seaGlass(t)) ?? 0); if (S.ice.st[k] !== 1) continue; secs(4.9); n += w.length; hit += w.filter((u) => !u.dead && iceUnder(u, k)).length; } say(n > 3 && hit <= n * 0.25, hit + ' of ' + n + ' still under it');`, 'a rival\'s robots get out in time');
});

part('walls', () => {
  const is = checksOf();
  is(`start(); const W = S.ocean.ice.wall.slice(), t = W.find((q) => near4(q).some((u) => walkable(u))), a = near4(t).find((u) => walkable(u)), n = () => W.filter(iceWallAt).length, was = n(); boom(a); say(n() === was - 1, 'opened ' + (was - n())); boom(midOf(plateBy(base(0), 2, (k) => !iceTiles(k).some((u) => near4(u).some(iceWallAt)))), 3); say(n() === was - 1, 'from far off'); const d = S.ice.dug[0]; say(walkable(d) && !seaKeepWhy(d) && S.zone[d] === S.zone[a], 'no way through'); secs(300); say(walkable(d), 'grew back');`, 'an explosion clears the nearest tile of a wall beside it');
  is(`start(); noArmy(0); noArmy(1); const b = base(0); let t = -1, bd = 1e9; for (const q of S.ocean.ice.wall) { const d = dist2(...xyOf(q), b.x, b.y); if (d < bd && iceLine(q, b.x, b.y).length === 3) { bd = d; t = q; } } const [i, j] = xyOf(t), L = iceLine(t, b.x, b.y), w = troop(0, 'torch', 1, front(b, 6))[0]; say(L.length >= 2 && L.length <= 6, 'a wall ' + L.length + ' thick'); const r = ORDERS.iceCut(0, [w.id], i, j); say(r.n === 1, r.why); say(till(() => S.ice.dug.length > 0, 60), 'never through one tile'); const t0 = S.time, n = S.ice.dug.length; say(till(() => S.ice.dug.length > n, 12), 'stopped'); say(S.time - t0 > 3.9 && S.time - t0 < 6.5, 'a tile in ' + (S.time - t0).toFixed(1) + ' s'); say(till(() => L.every((q) => walkable(q)), 90), 'never through: ' + L.filter((q) => !walkable(q)).length + ' left, ' + JSON.stringify(w.task)); secs(2); say(!w.task || w.task.type === 'garrison', 'then ' + JSON.stringify(w.task));
    say(ORDERS.iceCut(0, [w.id], b.x, b.y).n === 0 && ORDERS.iceCut(1, [w.id], i, j).n === 0, 'taken anywhere, by anyone');`, 'a Torch cuts a way through, four seconds a tile');
});

part('shoot', () => {
  const is = checksOf();
  is(`start(); noArmy(0); noArmy(1); const [u] = subs(0, 'pike', 1), k = plateBy(base(1), 2), [i, j] = xyOf(midOf(k)); const r = ORDERS.iceShot(0, [u.id], i, j); say(r.n === 1, r.why); say(till(() => S.ice.st[k] === 1, 90), 'held at ' + S.ice.cr[k] + ', ' + JSON.stringify([u.task, u.torp, u.sf])); say(!iceUnder(u, k), 'under it itself'); say(u.torp === 0, 'torpedoes left ' + u.torp); secs(8); say(!u.dead && u.hp === u.maxHp && S.ice.st[k] === 2, 'hit itself'); say(till(() => u.torp === 6, 90), 'never home');`, 'one Pike\'s six torpedoes bring an ordinary plate down');
  is(`start(); noArmy(0); noArmy(1); const us = subs(0, 'pike', 2), k = S.ocean.ice.plate[at(base(1))], [i, j] = xyOf(at(base(1))); S.ice.cr[k] = 0; const r = ORDERS.iceShot(0, us.map((u) => u.id), i, j); say(r.n === 2, r.why); say(till(() => S.ice.st[k] === 1, 90), 'held at ' + S.ice.cr[k]); secs(6); const g = base(1).gl; say(g.up && g.hp < 160 && g.hp >= 79, 'glass at ' + g.hp); say(us.every((u) => !u.dead), 'lost a Pike');`, 'two Pikes bring down the thick ice over a base');
  is(`start(); noArmy(0); noArmy(1); const [u] = subs(0, 'pike', 1), k = plateBy(base(1), 1), [i, j] = xyOf(midOf(k)); ORDERS.iceShot(0, [u.id], i, j); say(till(() => S.ice.st[k] === 1, 90), 'held'); say(u.torp === 3, 'left ' + u.torp); secs(3); say(u.task && u.task.type === 'hold', JSON.stringify(u.task)); say(ORDERS.iceShot(0, [u.id], i, j).n === 0, 'again at the same'); say(/fall/.test(iceShotWhy(midOf(k))), iceShotWhy(midOf(k)));`, 'thin ice in three, and it hangs there');
  is(`start(); noArmy(0); noArmy(1); const [u] = subs(0, 'pike', 1), t = S.ocean.ice.wall.find((q) => { const L = iceLine(q, 0, 0); return L.length === 3; }), [i, j] = xyOf(t), L = iceLine(t, 0, 0); ORDERS.iceShot(0, [u.id], i, j); say(till(() => L.every((q) => walkable(q)), 90), 'left ' + L.filter((q) => !walkable(q)).length + ' of ' + L.length); say(u.torp === 3, 'with ' + u.torp + ' left'); secs(2); say(u.task && u.task.type === 'hold', JSON.stringify(u.task));`, 'a Pike shoots a way through a wall');
  is(`start(); noArmy(0); noArmy(1); S.owner.fill(0); const k = plateBy(base(0), 2), [i, j] = xyOf(midOf(k)), b = spot(0, 'mortar', i, j + 6); b.stock.ammo = 4; S.owner.fill(0); const r = ORDERS.iceShot(0, [b.id], i, j); say(r.n === 1, r.why); say(till(() => S.ice.st[k] === 1, 60), 'held at ' + S.ice.cr[k] + ' ' + b.status); say(S.ice.by[k] === 0, 'by ' + S.ice.by[k]); secs(8); say(b.iceT === undefined, 'still at it'); say(/Too close/.test(ORDERS.iceShot(0, [b.id], b.x, b.y + 1).why) || S.ocean.ice.plate[tIdx(b.x, b.y + 1)] === k, 'too close: ' + ORDERS.iceShot(0, [b.id], b.x, b.y + 1).why); say(ORDERS.iceShot(1, [b.id], i, j).n === 0, 'by its enemy');`, 'a Mortar Pit shoots the ice');
  is(`start(); noArmy(0); noArmy(1); const us = subs(0, 'pike', 1), k = plateBy(base(1), 2), [i, j] = xyOf(midOf(k)), b = addBuilding(1, 'depot', i, j, true); go(us, b); till(() => b.dead || us[0].rl, 60); secs(1); say(S.ice.cr[k] >= 1 && S.ice.cr[k] <= 7, 'cracks ' + S.ice.cr[k]);`, 'torpedoes at something under it count once each');
});

part('saves', () => {
  const is = checksOf();
  is(`start({ humans: [], autoplay: true }); noArmy(0); const us = subs(0, 'pike', 2), k = plateBy(base(1), 2), [i, j] = xyOf(midOf(k)), w = troop(0, 'torch', 1, front(base(0), 6))[0], t = S.ocean.ice.wall[5]; ORDERS.iceShot(0, us.map((u) => u.id), i, j); ORDERS.iceCut(0, [w.id], ...xyOf(t)); boom(midOf(plateBy(base(0), 1)), 6); boom(midOf(plateBy(base(0), 2)), 5);
    for (const s of [2, 9, 6, 30, 100]) { secs(s); const j1 = serializeGame(), h = hashState() >>> 0; secs(7); const h2 = hashState() >>> 0; deserializeGame(j1); say(hashState() >>> 0 === h, 'opens as another at ' + S.time.toFixed(0)); secs(7); say(hashState() >>> 0 === h2, 'plays on as another at ' + S.time.toFixed(0)); } say(S.ice.falls > 0, 'nothing fell');`, 'a save plays on the same');
  is(`start(); const j = serializeGame(); let n = 0; for (const f of [(o) => { delete o.ice; }, (o) => { o.ice.cr.pop(); }, (o) => { o.ice.st[3] = 7; }, (o) => { o.ice.dug = [1e9]; }, (o) => { o.ocean.ice.plate[0] = 9999; }, (o) => { delete o.ocean.ice; }, (o) => { o.ice.by[2] = 5; }, (o) => { o.ice.cut = { x: 1 }; }, (o) => { o.settings.shape = SHAPE_PRESETS.findIndex((p) => p.ocean); }]) { n++; const o = JSON.parse(j); f(o); try { deserializeGame(JSON.stringify(o)); say(false, 'opened broken save ' + n); } catch (e) { say(e.message === 'Unsupported save', n + ': ' + e.message); } }`, 'a broken save is turned away');
  is(`const go2 = () => { start({ humans: [], autoplay: true, difficulty: 'hard', seed: 5 }); let h = 0; for (let k = 0; k < 8; k++) { secs(30); h = (h * 31 + (hashState() >>> 0)) >>> 0; } return h; }; const a = go2(); say(go2() === a, 'two games of the same seed differ');`, 'the same game twice');
});

console.log(fails ? `${fails} of ${checks} FAILED` : `ALL ${checks} PASSED`);
process.exit(fails ? 1 : 0);

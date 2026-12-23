// The Grey Sound, war on the ocean floor (js/ocean.js), with the real game code and no browser. Run: node tools/ocean-test.js [part]
// Parts (all of them when none is named):
//   map    both halves the same, the trenches and their bridges, the sea caves, vents and hiding kelp, the fields, what can't be built, saves
//   domes  what breaks the glass and what it stops, the flood, raising and mending, where things go, taking one down, saves
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'caves', 'hubs'];
const src = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const HELP = `
const OCEAN_SHAPE = SHAPE_PRESETS.findIndex((p) => p.ocean), start = (more) => newGame({ shape: OCEAN_SHAPE, seed: 11, size: 1, rich: 2, mode: 'versus', players: 2, victory: 'capture', difficulty: 'normal', upgrades: 'full', humans: [0, 1], ...more });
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
const parts = (ok) => { const out = [], seen = new Set(); for (let t = 0; t < S.W * S.H; t++) if (ok(t) && !seen.has(t)) { const c = flood(t, ok); for (const u of c) seen.add(u); out.push([...c]); } return out; };
`;
/** A fresh copy of the game. */
const world = () => { const c = { console, sfx: () => {} }; vm.createContext(c); vm.runInContext(src + HELP, c); return (code) => vm.runInContext(`(() => {${code}})()`, c); };
let fails = 0, checks = 0;
const ok = (yes, what) => { checks++; if (!yes) { fails++; console.log('  FAIL ' + what); } };
const only = process.argv[2], part = (name, fn) => { if (only && only !== name) return; const t = Date.now(); fn(); console.log(`${name}: done in ${((Date.now() - t) / 1000).toFixed(1)} s`); };

part('map', () => {
  const run = world();
  const bad = run(`
    const bad = [], say = (yes, what) => { if (!yes) bad.push(what); };
    for (const [size, seeds] of [[1, [1, 7, 11, 21, 37, 42, 99, 1234]], [2, [5, 11, 21, 77]], [3, [11, 21]], [4, [11]], [5, [11]]]) for (const seed of seeds) {
      start({ size, seed });
      const N = S.W * S.H, at = SIZE_PRESETS[size].name + ' ' + seed + ': ', mir = (t) => N - 1 - t, L = S.players.map((P) => getE(P.lander)), b0 = tIdx(L[0].x, L[0].y), b1 = tIdx(L[1].x, L[1].y);
      say(b1 === mir(b0), at + 'bases are twins');
      for (let t = 0; t < N; t++) for (const k of ['terrain', 'res', 'amt', 'fert', 'elev', 'cave']) if (S[k][t] !== S[k][mir(t)]) { say(false, at + k + ' differs at ' + t); t = N; break; }
      for (let t = 0; t < N; t++) if (seaAt(t) !== seaAt(mir(t))) { say(false, at + 'the floor\\'s own things differ at ' + t); break; }
      // The trenches: two, edge to edge; with the bridges taken away the three grounds are apart, and one bridge is enough to join them.
      const T = parts((t) => S.terrain[t] === T_CHASM || seaBridge(t));
      say(T.length === 2 && T.every((c) => c.some((t) => t % S.W === 0) && c.some((t) => t % S.W === S.W - 1)), at + 'two trenches from edge to edge (' + T.length + ')');
      const land = parts((t) => S.terrain[t] === T_GROUND && !seaBridge(t)).filter((c) => c.length > 60);
      say(land.length === 3, at + 'three grounds (' + land.length + ')');
      say(S.ocean.br.length === 4 && S.ocean.br.every((l) => { const xs = new Set(l.map((t) => t % S.W)), g = flood(l[0], (t) => l.includes(t)); return g.size === l.length && land.filter((c) => { const s = new Set(c); return l.some((t) => near4(t).some((u) => s.has(u))); }).length === 2; }), at + 'four bridges, each from ground to ground');
      say(S.ocean.br.map((l) => new Set(l.map((t) => t % S.W)).size).join() === '5,5,3,3', at + 'bridges 5 and 3 wide');
      say(S.ocean.br.every((l) => l.every((t) => S.road[t] && S.wown[t] === -1 && S.terrain[t] === T_GROUND)), at + 'every bridge carries a road, no one\\'s');
      for (const l of S.ocean.br) { const x = l[0] % S.W, n = l.filter((t) => t % S.W === x).length; say(n >= 5 && n <= 9, at + 'a bridge ' + n + ' long'); }
      // On foot from one base to the other, and into every cave.
      const walk = flood(b0, (t) => walkable(t) || S.bAt[t]);
      say(walk.has(b1), at + 'the bases are joined on foot');
      const C = parts((t) => S.cave[t] === 1);
      say(C.length === 3 && C.every((c) => walk.has(c[0])), at + 'three sea caves, all walked into');
      say(C.every((c) => c.every((t) => !S.res[t] && !S.fert[t])), at + 'nothing lies in a cave');
      if (size === 1) say(Math.abs(C.map((c) => c.length).sort((a, b) => a - b)[0] - 17) <= 6 && Math.max(...C.map((c) => c.length)) >= 50, at + 'cave floors ' + C.map((c) => c.length));
      say(S.ocean.vents.length === 2 && S.ocean.hide.length === 4 && S.ocean.hide.every((l) => l.length >= 9), at + 'two vents and four patches (' + S.ocean.hide.map((l) => l.length) + ')');
      say(S.ocean.hide.every((l) => l.every((t) => walkable(t) && walk.has(t))), at + 'the patches are walked into');
      for (const v of S.ocean.vents) say(near4(v).some((u) => canPlaceBare('thermal', u)), at + 'a Thermal Plant fits beside a vent');
      // The fields: Ore, Crystal, Stone, kelp and oil on a colony's own shelf, more Ore on the Middle Ground than on a shelf.
      const mine = new Set(land.find((c) => c.includes(b0))), has = (r, set) => { let n = 0; for (let t = 0; t < N; t++) if (S.res[t] === r && set(t)) n += S.amt[t]; return n; };
      for (const r of [R_ORE, R_CRYSTAL, R_BOULDER, R_STALK, R_OIL]) say(has(r, (t) => mine.has(t)) > 0, at + 'no ' + RES[r].name + ' on the shelf');
      const theirs = new Set([...mine].map(mir));
      say(has(R_ORE, (t) => !mine.has(t) && !theirs.has(t)) > has(R_ORE, (t) => mine.has(t)), at + 'more Ore on the Middle Ground');
      for (let t = 0; t < N; t++) if (S.res[t] && dist2(t % S.W, (t / S.W) | 0, L[0].x, L[0].y) <= 25) { say(false, at + 'a deposit where the dome\\'s floor is'); break; }
      say(!S.posts.length && !S.uplinks && !S.wildlife && !S.events && !S.ug && !S.settings.nuke && !S.settings.mega && S.settings.biome === 'seafloor', at + 'nothing of the surface');
      say(alwaysNightMap(), at + 'always dark');
    }
    return bad;
    function canPlaceBare(type, t) { const [i, j] = [t % S.W, (t / S.W) | 0], o = S.owner[t]; S.owner[t] = 0; const r = canPlace(0, type, i, j); S.owner[t] = o; return r.ok; }
  `);
  ok(!bad.length, bad.slice(0, 12).join('\n       '));

  // Offered nowhere while it is being built, and small sizes play as Medium.
  ok(run(`const P = SHAPE_PRESETS[OCEAN_SHAPE]; return liveShape(OCEAN_SHAPE) === OCEAN_SHAPE && shapeLive(OCEAN_SHAPE) === !P.hidden && maxPlayers(OCEAN_SHAPE) === 2;`), 'the map type');
  ok(run(`start({ size: 0 }); return S.settings.size === 1;`), 'Small plays as Medium');
  ok(run(`const out = []; for (const victory of ['uplinks', 'territories', 'domination']) { start({ victory, nuke: true, mega: true, events: true, movingNight: true, localStorms: true, murmur: 'active', caves: true, mods: ['dust', 'fuel'] }); out.push(S.victory || 'capture', S.wildlife ? 1 : 0, S.ug ? 1 : 0, S.mn ? 1 : 0, (S.settings.mods || []).join()); } return out.join() === 'capture,0,0,0,fuel,capture,0,0,0,fuel,domination,0,0,0,fuel';`), 'what a setup may ask for');
  ok(run(`start({ mode: 'colony' }); secs(20); return S.players[1].absent && !S.players[0].out;`), 'a Colony game');

  // The bridges can't be broken, taken up, built on, tracked or piped; nothing crosses a trench but a Viaduct; nothing cuts a cave.
  ok(run(`start(); const bad = [], b = S.ocean.br[0], xy = (t) => [t % S.W, (t / S.W) | 0]; S.owner.fill(0);
    for (const t of b) { wreckRoad(t, 0); removeRoad(0, ...xy(t)); if (!S.road[t]) bad.push('road gone'); if (canPlace(0, 'wall', ...xy(t)).ok || canPlace(0, 'gate', ...xy(t)).ok || canPlace(0, 'outpost', ...xy(t)).ok) bad.push('built on a bridge'); if (canRoad(0, ...xy(t))) bad.push('a road laid on a bridge'); if (!railBlocked(0, t)) bad.push('track on a bridge'); if (!pipeBlocked(0, t)) bad.push('pipe on a bridge'); }
    for (let t = 0; t < S.W * S.H; t++) { const c = S.terrain[t] === T_CHASM; if (c && (canRoad(0, ...xy(t)) || bridgeable(t) || !voidTile(t))) { bad.push('a road over a trench'); break; } if (S.cave[t] === 2 && (canRoad(0, ...xy(t)) || !railBlocked(0, t))) { bad.push('a tunnel into a cave'); break; } if (seaAt(t) === SEA_HIDE && (canPlace(0, 'depot', ...xy(t)).ok || canRoad(0, ...xy(t)))) { bad.push('built in hiding kelp'); break; } }
    return bad.length ? bad.join() : 1;`) === 1, 'the bridges, trenches, cave rock and hiding kelp are left alone');
  ok(run(`start(); computeTerritory(); for (let t = 0; t < S.W * S.H; t++) if (S.terrain[t] === T_CHASM && S.owner[t] >= 0) return 0; return 1;`), 'a trench is no one\'s land');
  // A Viaduct from rim to rim.
  ok(run(`start(); S.owner.fill(0); for (let t = 0; t < S.W * S.H; t++) if (S.terrain[t] === T_CHASM) S.owner[t] = -1;
    let x = Math.round(S.W * 0.5), y = S.H - 1; while (S.terrain[tIdx(x, y)] !== T_CHASM) y--; const y0 = y + 1; while (S.terrain[tIdx(x, y)] === T_CHASM) y--;
    const w = viaductBlocked(0, x, y0, x, y), c = viaductCost(x, y0, x, y, 0); return w || (c.cement >= 15 && c.cement <= 27 ? '' : JSON.stringify(c));`) === '', 'a Viaduct spans a trench');

  // What works on the ocean floor.
  const on = run(`start(); const off = [], here = []; for (const k in BDEFS) (worldBan(k) ? off : here).push(k); return JSON.stringify({ off, here, bots: Object.keys(BOTS).filter((k) => spaceBotOff(k)) });`), O = JSON.parse(on);
  for (const k of ['airfield', 'mast', 'flak', 'coastal', 'port', 'munitions', 'silo', 'reactor', 'nukesilo', 'ropeway', 'magterm', 'magpylon', 'mdriver', 'catcher', 'terminal', 'launchpad', 'pdturret', 'dome', 'lance', 'saphead', 'earthwork', 'composter', 'sluice']) ok(O.off.includes(k), k + ' is off the ocean floor');
  for (const k of ['harvester', 'quarry', 'mine', 'tap', 'grower', 'smelter', 'fab', 'foundry', 'outpost', 'turret', 'bunker', 'disruptor', 'mortar', 'minigun', 'keep', 'barracks', 'kiln', 'tarworks', 'roadworks', 'armory', 'generator', 'charger', 'farm', 'pump', 'refinery', 'fueltank', 'thermal', 'repair', 'works', 'wall', 'gate', 'viaduct', 'lab', 'station', 'depot']) ok(O.here.includes(k), k + ' is on the ocean floor');
  for (const k of ['bomber', 'cargoplane', 'airship', 'cargoship', 'ferry', 'destroyer', 'shuttle', 'gunship', 'grader', 'tunneler', 'magpod']) ok(O.bots.includes(k), k + ' is off the ocean floor');
  for (const k of ['worker', 'hauler', 'agribot', 'paver', 'truck', 'tanker', 'roadtrain', 'freight', 'crawler', 'carrier', 'warbot', 'torch', 'arccaster', 'railgunner', 'bulwark', 'skirmisher']) ok(!O.bots.includes(k), k + ' is on the ocean floor');
  ok(run(`start(); S.owner.fill(0); const c = [...S.cave.keys()].filter((t) => S.cave[t] === 1 && !near4(t).some((u) => S.cave[u] === 2)), at = (k) => c.some((t) => canPlace(0, k, t % S.W, (t / S.W) | 0).ok); return !at('turret') && !at('bunker') && !at('keep') && !at('mortar') && !at('farm') && at('smelter') && at('depot') && at('wall') && at('barracks') && at('repair');`), 'no guns or farms in a sea cave, factories and Walls yes');

  // Saves: played on from a save to the same hash, and a damaged one refused.
  ok(run(`start({ humans: [], autoplay: true }); secs(60); const j = serializeGame(), a = hashState() >>> 0; secs(20); const b = hashState() >>> 0; deserializeGame(j); const c = hashState() >>> 0; secs(20); const d = hashState() >>> 0; return a === c && b === d && S.ocean && seaBridge(S.ocean.br[0][0]) && S.cave.some((v) => v === 1);`), 'a save plays on the same');
  ok(run(`start(); const j = serializeGame(), broken = (f) => { const o = JSON.parse(j); f(o); try { deserializeGame(JSON.stringify(o)); return false; } catch (e) { return e.message === 'Unsupported save'; } };
    return broken((o) => { o.ocean.br[0][0] = -4; }) && broken((o) => { o.ocean.vents = 'x'; }) && broken((o) => { o.ocean.hide = [[1.5]]; }) && broken((o) => { delete o.cave; }) && broken((o) => { o.settings.shape = 0; });`), 'a damaged save is refused');
});

part('domes', () => {
  const run = world(), is = (code, what, want = '') => { const r = run(`const bad = [], say = (yes, what) => { if (!yes) bad.push(what); }; ${code}; return bad.join('; ');`); ok(r === want, `${what}: ${r}`); };

  is(`start(); for (const p of [0, 1]) { const L = base(p); say(L.gl && L.gl.up && L.gl.hp === 160, 'whole, strength 160'); let n = 0; for (let t = 0; t < S.W * S.H; t++) if (seaGlass(t) === L) { n++; const [i, j] = xyOf(t); say(dist2(i, j, L.x, L.y) <= 16 && S.terrain[t] === T_GROUND, 'open floor under it'); } say(n === 49, n + ' tiles under it'); }`, 'a Command Base starts with a dome');

  // What breaks one in one attack: the page's numbers, to the robot.
  for (const [kind, n, up, on] of [['warbot', 7, 1, 'lander'], ['warbot', 8, 0, 'lander'], ['torch', 2, 1, 'lander'], ['torch', 3, 0, 'lander'], ['warbot', 5, 1, 'pdome'], ['warbot', 6, 0, 'pdome'], ['torch', 1, 1, 'pdome'], ['torch', 2, 0, 'pdome']])
    is(`start(); noArmy(1); const d = '${on}' === 'pdome' ? dome(1) : base(1); if (!d) return 'no spot'; for (const u of S.bots) if (u.owner === 1) u.hp = 1e6;
      const us = troop(0, '${kind}', ${n}, front(d, 7)); orderAttack(0, us.map((u) => u.id), d); let in0 = 0; const t0 = S.time;
      while (S.time < t0 + 40 && d.gl.up) { simStep(SIM_STEP); if (d.gl.up) for (const u of us) if (!u.dead && !u.inside && seaIn(u) === d) in0++; }
      say(d.gl.up === ${up}, d.gl.up ? 'held at ' + d.gl.hp : 'broke'); say(!in0, 'one got in while it was whole'); say(d.armor === armorMax(d), 'the building under it was hurt');`, `${n} of ${kind} on a ${on}'s dome`);
  is(`start(); noArmy(1); const d = base(1), us = troop(0, 'warbot', 8, front(d, 7)), r = squadBreach(us, d.x, d.y, false), q = squadBreach(us.slice(1), d.x, d.y, false); say(r.need === r.shots && r.shots === 80, 'eight: ' + r.need + ' of ' + r.shots); say(q.need > q.shots, 'seven: ' + q.need + ' of ' + q.shots);`, 'the order\'s own sum says who gets through');

  // Whole glass: no one of a foe's walks in, no shot goes through, either way; the owner comes and goes.
  is(`start(); noArmy(1); const d = base(1), w = troop(0, 'worker', 1, front(d, 7))[0]; say(!goTo(w, d.x + 2, d.y), 'a foe\\'s Worker finds a way in'); const o = troop(1, 'worker', 1, front(d, 7))[0]; say(goTo(o, d.x + 2, d.y), 'its own Worker finds none');`, 'the way in');
  is(`start(); noArmy(1); const d = base(1), t = front(d, 5), [x, y] = xyOf(t), i1 = tIdx(d.x, d.y + (y > d.y ? 3 : -3)), mine = troop(1, 'warbot', 1, i1)[0], foe = troop(0, 'warbot', 1, t)[0]; mine.task = { type: 'stand', i: i1 % S.W, j: (i1 / S.W) | 0 }; foe.task = { type: 'stand', i: x, j: y };
    say(dist2(mine.x, mine.y, foe.x, foe.y) < 6, 'near enough'); say(!nearestEnemyBot(0, foe.x, foe.y, 5) && !armyInRange(mine, foe), 'one is a target'); const h = [mine.hp, foe.hp]; damageBot(mine, 3, foe.x, foe.y); secs(4); say(mine.hp === h[0], 'hurt inside'); say(foe.hp === h[1], 'hurt from inside'); say(d.gl.hp === 160, 'the glass was hit');`, 'a warbot each side of the glass');
  is(`start(); noArmy(1); const d = base(1), t = front(d, 6), [x, y] = xyOf(t); S.owner[t] = 0; for (const k of ['turret', 'minigun', 'mortar', 'disruptor']) { const g = addBuilding(0, k, x, y, true); g.stock = { crystal: 9, ammo: 9, fuel: 9 }; const v = troop(1, 'warbot', 1, tIdx(d.x, d.y + (y > d.y ? 2 : -2)))[0]; v.task = { type: 'stand', i: Math.floor(v.x), j: Math.floor(v.y) }; const h = v.hp; secs(8); say(v.hp === h && v.bat > 90, k + ' hurt one inside'); dangerSweep(); if (gunReach(g)) say(gunCovers(1, t), k + ': no danger outside'); say(!gunCovers(1, at(d)), k + ': danger under glass'); killBot(v); destroyBuilding(g); }
    `, 'guns outside');
  is(`start(); const d = base(0), foe = troop(1, 'warbot', 3, front(d, 5)); for (const u of foe) { u.ammo = 0; u.task = { type: 'stand', i: Math.floor(u.x), j: Math.floor(u.y) }; } const g = S.bots.filter((u) => u.owner === 0 && u.type === 'warbot' && u.inside === d.id); for (const u of g) { u.ammo = 10; } d.hold = 1; const h = foe.map((u) => u.hp).join(); secs(5); say(foe.map((u) => u.hp).join() === h, 'shot from its hatches through whole glass'); seaBreak(d, 1); for (const u of foe) u.y = d.y + (u.y > d.y ? 3.6 : -2.6); secs(5); say(foe.some((u) => u.dead || u.hp < BOTS.warbot.hp), 'its hatches never fired once broken');`, 'the Command Base\'s own hatches');
  is(`start(); const d = base(1), [x, y] = xyOf(tIdx(d.x + 2, d.y)); for (const k of ['torch', 'worker', 'warbot']) { const u = troop(0, k, 1, tIdx(x, y))[0]; secs(0.3); say(u.dead || !seaIn(u), k + ' left inside'); }`, 'a foe that turns up inside is put out');
  is(`start(); noArmy(1); const d = base(1), k = put(1, 'smelter', d), t = front(d, 5), [x, y] = xyOf(t), v = troop(1, 'worker', 1, tIdx(d.x, d.y + (y > d.y ? 3 : -3)))[0], h = v.hp, a = k.armor, H = d.armor; fuelBlast(x + 0.5, y + 0.5, 'tanker', 1, 0); say(d.gl.hp < 160 && d.gl.up, 'the glass took none of it'); say(v.hp === h && k.armor === a && d.armor === H, 'it went through'); const g = d.gl.hp; fuelBlast(v.x, v.y, 'tanker', 1, 1); say(d.gl.hp === g, 'a blast inside hurt the glass'); say(v.dead || v.hp < h, 'and no one');`, 'a fuel blast');

  // The flood.
  is(`start(); noArmy(1); const d = base(1), kinds = [...SEA_DRY], F = {}; S.owner.fill(1); for (const k of kinds.slice(0, 7)) { F[k] = put(1, k, d); if (F[k]) F[k].stock = { ore: 2, crude: 1, stone: 2 }; } const dep = put(1, 'depot', d), rep = put(1, 'repair', d); say(Object.values(F).every(Boolean) && dep && rep, 'all placed');
    const c = [...S.cave.keys()].find((t) => S.cave[t] === 1 && canPlace(1, 'smelter', ...xyOf(t), true).ok), cave = addBuilding(1, 'smelter', ...xyOf(c), true); F.smelter.keepStaff = 1; secs(25); const w = F.smelter.staff; setPaused(F.kiln, true); const goods = JSON.stringify(F.fab.stock), old = Object.values(F).map((b) => b.armor);
    seaHurt(d, 1000, 0); say(!d.gl.up && d.gl.hp === 0, 'broken');
    Object.values(F).forEach((b, i) => { say(b.sunk && b.paused && !b.staff && !b.dead, b.type + ' runs on'); say(Math.abs(b.armor - (old[i] - armorMax(b) / 2)) < 0.01 && b.armor >= 1, b.type + ' armor ' + b.armor + ' of ' + old[i]); setPaused(b, false); say(b.paused, b.type + ' switched on again'); });
    say(!dep.sunk && !rep.sunk && !cave.sunk && !cave.paused && !d.paused, 'what doesn\\'t need air flooded'); say(w >= 1 && !S.bots.some((u) => u.inside === F.smelter.id), 'its Worker is still in'); say(JSON.stringify(F.fab.stock) === goods, 'goods lost'); secs(3); say(/^Flooded/.test(F.smelter.status), F.smelter.status); say(!movable(F.smelter), 'movable'); say(!colonyCounts()[1].fd === !!F.foundry, 'a flooded Foundry counts');
    say(!S.missiles.length, ''); const n = S.players[1].stats.built; secs(20); say(Object.values(F).every((b) => !b.working && b.sunk), 'one works on');
    // Raised for Stone by a Worker, then mended, all at once and free.
    stock(1, { stone: 7, cement: 0 }); say(/8 Stone/.test(seaGlassWork(1, d, true)), 'raised with 7'); stock(1, { stone: 9 }); say(/raise the dome/i.test(seaMendAll(1, d)), 'mended under broken glass'); say(/flooded/i.test(requestRepair(1, F.fab)), 'a repair under broken glass');
    const foe = troop(0, 'warbot', 1, tIdx(d.x + 2, d.y + 2))[0]; foe.ammo = 0; foe.task = { type: 'stand', i: d.x + 2, j: d.y + 2 }; say(/clear them out/.test(ORDERS.seaGlass(1, d.id, true)), 'raised over a foe'); killBot(foe);
    say(ORDERS.seaGlass(1, d.id, true) === '' && base(1).stock.stone === 1, 'not raised for 8'); say(seaGlassWork(1, d, true) !== '', 'raised twice'); const t0 = S.time; while (!d.gl.up && S.time < t0 + 60) secs(0.5); say(d.gl.up && d.gl.hp === 160 && S.time - t0 >= 14, 'up after ' + (S.time - t0)); say(Object.values(F).every((b) => b.sunk), 'mended by itself');
    const all = ORDERS.seaMendAll(1, d.id); say(all === 7, 'to mend: ' + all); say(seaMendAll(1, d) !== 7, 'twice'); const t1 = S.time; while (Object.values(F).some((b) => b.sunk) && S.time < t1 + 120) secs(0.5); say(Object.values(F).every((b) => !b.sunk), 'never all mended'); Object.values(F).forEach((b, i) => say(Math.abs(b.armor - old[i]) < 0.01, b.type + ' armor back')); say(F.kiln.paused && !F.smelter.paused && !F.fab.paused, 'what was paused stays so, the rest runs'); secs(15); say(F.smelter.staff > 0, 'no Worker back in');`, 'broken, flooded, raised, mended');
  is(`start(); noArmy(1); const d = base(1), k = put(1, 'smelter', d); seaBreak(d, 0); stock(1, { stone: 8 }); seaGlassWork(1, d, true); secs(3); const foe = troop(0, 'warbot', 1, tIdx(d.x + 2, d.y + 2))[0]; foe.hp = 1e6; foe.ammo = 0; foe.task = { type: 'stand', i: d.x + 2, j: d.y + 2 }; secs(40); say(!d.gl.up, 'it went up over a foe'); killBot(foe); secs(60); say(d.gl.up, 'never after it left');`, 'a foe walks in while it is raised');
  is(`start(); noArmy(1); const d = base(1), k = put(1, 'smelter', d); k.stock = { ore: 2, fiber: 2 }; seaBreak(d, 0); say(k.sunk, 'flooded'); const us = troop(0, 'warbot', 3, front(d, 6)); orderAttack(0, us.map((u) => u.id), k); secs(40); say(k.dead, 'robots finish a flooded factory');`, 'what robots do to it');

  // Mending while it stands: Cement, 1 for 10 strength, by a Worker; a repair of the building beside it is its own.
  is(`start(); noArmy(1); const d = base(1); stock(1, { cement: 50 }); seaHurt(d, 65, 0); say(seaMendCost(d) === 7, 'costs ' + seaMendCost(d)); d.armor -= 12; const rc = repairCost(d); say(ORDERS.seaGlass(1, d.id, false) === '' && d.stock.cement === 43, 'cement ' + d.stock.cement); say(repairCost(d) === rc, 'the armor\\'s price moved'); say(ORDERS.repair(1, d.id) === '' && d.stock.cement === 43 - rc, 'and its own repair'); say(seaMendCost(d) === 0, 'paid for twice'); seaHurt(d, 20, 0); say(seaMendCost(d) === 2, 'a new crack: ' + seaMendCost(d)); const h = d.gl.hp, t0 = S.time; while (seaPend(d) > 0 && S.time < t0 + 90) secs(0.5); say(Math.abs(d.gl.hp - (h + 65)) < 0.5, 'mended ' + (d.gl.hp - h)); secs(20); say(d.armor === armorMax(d) && d.fixLeft === 0, 'armor ' + d.armor); say(d.gl.hp < 160, 'mended free');
    stock(1, { cement: 50 }); seaGlassWork(1, d, false); const f = seaPend(d); d.armor -= 6; requestRepair(1, d); seaBreak(d, 0); say(Math.abs(d.fixLeft - 6) < 0.01 && !d.gl.fix && f > 0, 'the armor\\'s repair outlives the glass: ' + d.fixLeft);`, 'mending');

  // A Pressure Dome: its rules, its price, its time; two never touch.
  is(`start(); stock(0, { stone: 15 }); S.owner.fill(0); let poor = 0; for (let t = 0; t < S.W * S.H; t++) { const r = canPlace(0, 'pdome', ...xyOf(t)); if (r.ok) say(false, 'planned with 15 Stone'); if (/Not enough Stone/.test(r.reason)) poor++; } say(poor > 40, 'no reason given: ' + poor); stock(0, { stone: 16 }); const why = (t, k = 'pdome') => canPlace(0, k, ...xyOf(t)).reason, all = []; for (let t = 0; t < S.W * S.H; t++) all.push(why(t)); for (const re of [/glass can't overlap/, /open floor/, /natural bridge/, /hiding kelp/, /sea cave|open floor/, /edge of the map/]) say(all.some((w) => re.test(w)), 'never refused for ' + re);
    for (let t = 0; t < S.W * S.H; t++) if (!all[t]) { seaDisc(t, 3.2, (u) => { say(S.terrain[u] === T_GROUND && !seaDome(u) && S.cave[u] !== 1, 'open floor and no other dome'); }); seaDisc(t, 4.2, (u) => say(![SEA_BRIDGE, SEA_HIDE].includes(seaAt(u)), 'clear of bridges and kelp')); if (bad.length) break; }
    const free = all.map((w, t) => (w ? -1 : t)).filter((t) => t >= 0); say(free.length > 40, free.length + ' spots'); const t = free[0], [i, j] = xyOf(t), near = tIdx(i + 1, j);
    const g = addBuilding(0, 'turret', i + 1, j, true); say(/Pulse Turret would be under/.test(why(t)), 'over a gun: ' + why(t)); destroyBuilding(g); S.owner.fill(0); S.rail[near] = 1; say(/over track/.test(why(t)), 'over track: ' + why(t)); S.rail[near] = 0; const e = addBuilding(1, 'depot', i + 1, j, true); S.owner.fill(0); say(/rival's building/.test(why(t)), 'over a rival\\'s: ' + why(t)); destroyBuilding(e);`, 'where a Pressure Dome goes');
  is(`start(); stock(0, { stone: 40, cement: 40 }); const L = base(0); let t = -1; for (let u = 0; u < S.W * S.H && t < 0; u++) if (canPlace(0, 'pdome', ...xyOf(u)).ok) t = u; const [i, j] = xyOf(t), r = placeSite(0, 'pdome', i, j), b = r.building; say(r.ok && L.stock.stone === 24, 'paid 16: ' + L.stock.stone); say(/dome/.test(canPlace(0, 'smelter', i + 1, j).reason) && !canPlace(0, 'turret', i + 1, j).ok && canPlace(0, 'depot', i + 1, j).ok, 'a site\\'s own ring'); say(/dome/.test(canPlace(0, 'pdome', i, j + 6 < S.H - 4 ? j + 6 : j - 6).reason), 'two overlap');
    const foe = troop(1, 'warbot', 1, tIdx(i + 2, j))[0]; foe.ammo = 0; foe.hp = 1e6; foe.task = { type: 'stand', i: i + 2, j }; secs(40); say(!b.built && b.progress === 0 && /enemy/i.test(b.status), 'built round a foe ' + b.status); killBot(foe); const t0 = S.time; while (!b.built && S.time < t0 + 120) secs(0.5); say(b.built && b.gl.up && b.gl.hp === 120, 'up'); say(S.time - t0 >= 24, 'in ' + (S.time - t0)); say(canPlace(0, 'smelter', i + 1, j).ok && canPlace(0, 'foundry', i + 1, j).ok, 'a factory under it'); secs(1); say(b.status === 'Glass: 120 of 120', b.status);`, 'putting one up');
  is(`start(); S.owner.fill(0); const out = (k, ok) => { let any = false; for (let t = 0; t < S.W * S.H && !any; t++) if (!seaDome(t) && S.cave[t] !== 1 && canPlace(0, k, ...xyOf(t), true).ok) any = true; return any === ok; }, inn = (k, ok) => { let any = false; for (let t = 0; t < S.W * S.H && !any; t++) if (seaDome(t) === base(0) && canPlace(0, k, ...xyOf(t), true).ok) any = true; return any === ok; };
    for (const k of SEA_DRY) say(out(k, false) && inn(k, true), k + ' stands in the open or not under glass'); for (const k of ['depot', 'fueltank', 'charger', 'repair', 'roadworks', 'barracks', 'outpost', 'grower', 'farm']) say(out(k, true), k + ' won\\'t stand outside'); for (const k of ['depot', 'charger', 'repair']) say(inn(k, true), k + ' won\\'t stand inside'); for (const k of ['turret', 'minigun', 'mortar', 'disruptor', 'bunker', 'keep', 'wall', 'gate', 'station']) say(inn(k, false) && out(k, true), k + ' under glass, or not outside');
    const d = base(0), t = tIdx(d.x + 3, d.y); say(/under a dome/.test(railBlocked(0, t)), 'track under it: ' + railBlocked(0, t)); say(canRoad(0, d.x + 3, d.y) || S.road[t], 'no road under it'); say(!pipeBlocked(0, t), 'no pipe under it'); say(!drizzleOk(t), 'Ring drizzle on it'); seaBreak(d, 1); say(inn('smelter', false), 'a factory under broken glass');`, 'what goes under glass');
  is(`start(); const o = S; newGame({ shape: 0, seed: 3, size: 1, rich: 2, mode: 'versus', players: 2, difficulty: 'normal', humans: [0, 1] }); say(spaceHidden('pdome') && /ocean floor/.test(worldBan('pdome', 99)), 'offered on dry land'); say(!S.buildings.some((b) => b.gl), 'glass on dry land');`, 'only on the ocean floor');

  // Gone for good: dismantled, or its Airlock destroyed.
  is(`start(); noArmy(0); const b = dome(0); S.owner.fill(0); const k = put(0, 'smelter', b), s0 = S.scrap ? S.scrap.length : 0; say(b && k, 'placed'); say(!movable(b), 'the Airlock moves'); const c = demolish(b); say(b.dead && k.sunk && !sumValues(c.cost), 'floods, and nothing comes back'); say(!seaDome(at(k)), 'its ring is gone'); const n = S.buildings.length; stock(0, { stone: 16 }); const r = canPlace(0, 'pdome', b.x, b.y); say(r.ok, r.reason); const e = addBuilding(0, 'pdome', b.x, b.y, true); seaUp(e); say(seaMendAll(0, e) === 1, 'mended under the new one'); secs(40); say(!k.sunk && !k.dead, 'never mended');`, 'taking one down');
  is(`start(); noArmy(1); const b = dome(1), us = troop(0, 'warbot', 12, front(b, 6)); orderAttack(0, us.map((u) => u.id), b); for (let k = 0; k < 90 && !b.dead; k++) { secs(1); for (const u of us) u.ammo = 10; } say(b.dead, 'the Airlock still stands'); say(S.players[1].out === undefined || !S.players[1].out, '');`, 'its Airlock destroyed');
  is(`start(); noArmy(1); const d = base(1), k = put(1, 'smelter', d); const us = troop(0, 'warbot', 12, front(d, 6)); orderAttack(0, us.map((u) => u.id), d); for (let q = 0; q < 200 && S.winner < 0 && d.owner === 1; q++) { secs(1); for (const u of us) u.ammo = 10; } say(d.owner === 0 || S.winner === 0, 'never taken'); if (d.owner === 0) { say(!d.gl.up && !d.gl.fix, 'its glass'); say(!k.dead ? k.paused === !!k.sunk : true, 'a flooded factory that changed hands runs'); }`, 'a Command Base taken');


  // What the first review found.
  is(`start(); noArmy(0); noArmy(1); const d = base(0), t = front(d, 6), [x, y] = xyOf(t), g = addBuilding(1, 'depot', x, y, true), a = g.armor, us = troop(0, 'railgunner', 2, tIdx(d.x, d.y + (y > d.y ? 3 : -3))).concat(troop(0, 'warbot', 2, tIdx(d.x + 1, d.y + (y > d.y ? 3 : -3)))); g.stock = {};
    orderStand(0, us); secs(12); say(us.every((u) => seaIn(u) === d) && g.armor === a, 'shot out of whole glass: ' + g.armor); orderAttack(0, us.map((u) => u.id), g); secs(12); say(g.dead || g.armor < a, 'never walks out to it'); say(d.gl.hp === 160, 'its own glass hurt');`, 'no shot leaves whole glass at a building');
  is(`start(); noArmy(1); const d = base(1), s = d.y < S.H / 2 ? 1 : -1, tiles = []; for (let k = 1; k <= 7; k++) { const t = tIdx(d.x, d.y + s * k); if (S.bAt[t]) continue; S.res[t] = 0; S.terrain[t] = T_GROUND; setRoad(d.x, d.y + s * k, true, 1); tiles.push(t); } const us = troop(0, 'warbot', 4, front(d, 9)); orderMove(0, us.map((u) => u.id), d.x, d.y + s * 5); secs(60); say(tiles.filter((t) => seaGlass(t)).every((t) => S.road[t]), 'a road under whole glass torn up'); say(tiles.some((t) => !S.road[t]), 'nothing torn up outside: ' + tiles.map((t) => S.road[t]));`, 'raiders leave what lies under whole glass');
  is(`start(); noArmy(1); const d = base(1), [x, y] = [d.x + 2, d.y], us = troop(0, 'warbot', 4, front(d, 7)); S.loot.push({ id: S.nextId++, x, y, goods: { alloy: 5 }, claimed: 0 }); say(!us.some((u) => lootNear(u, 12)) && !flagPile(us[0], { x: d.x + 0.5, y: d.y + 0.5 }), 'a crate under glass is worth a trip');
    const w = troop(1, 'worker', 1, tIdx(x, y))[0]; w.task = { type: 'stand' }; say(huntNext({ owner: 0, x: w.x, y: w.y }) !== w, 'hunts one under glass'); seaBreak(d, 0); say(us.some((u) => lootNear(u, 12)) || !lootHome(us[0]), 'nor once it is broken'); say(huntNext({ owner: 0, x: w.x, y: w.y }), 'nor hunts');`, 'crates and quarry under a foe\'s glass');
  is(`start(); noArmy(1); const d = base(1), t = tIdx(d.x + 3, d.y), b = addBuilding(0, 'depot', ...xyOf(front(d, 6)), true); S.owner[t] = -1; say(!nodeOpen(b, t), 'a deposit under glass is open'); S.fert[t] = 1; S.res[t] = 0; say(/whole glass/.test(scorchTileWhy(t, 0)), 'soil under glass burns: ' + scorchTileWhy(t, 0)); say(!/whole glass/.test(scorchTileWhy(t, 1)), 'its own is safe from itself');
    say(!canRoad(0, d.x + 3, d.y) && /rival/.test(pipeBlocked(0, t)), 'a road or pipe planned there'); seaBreak(d, 0); S.owner[t] = -1; say(nodeOpen(b, t) || hotFor(0, t), 'shut once broken');`, 'gathering, burning and paving under a foe\'s glass');
  is(`start(); noArmy(0); noArmy(1); const d = base(1), y = d.y, L = [d.x - 6, d.x + 6].map((x) => [x, y]); S.owner.fill(-1); for (let i = d.x - 6; i <= d.x + 6; i++) { const t = tIdx(i, y); if (S.bAt[t]) { const b = getE(S.bAt[t]); if (b !== d) destroyBuilding(b, false, true); else continue; } S.res[t] = 0; S.terrain[t] = T_GROUND; setRoad(i, y, true, 0); }
    const at = (p) => roadLikeFor(tIdx(d.x + 3, y), p); say(!at(0) && at(1), 'foe Haulers are linked through it'); const v = S.roadVer; seaBreak(d, 0); say(S.roadVer !== v && at(0), 'still shut once broken');`, 'a road through a foe\'s dome');
  is(`start(); noArmy(1); const d = base(1), k = put(1, 'smelter', d); let to = null; for (let t = 0; t < S.W * S.H && !to; t++) if (seaGlass(t) === d && canPlace(1, 'smelter', ...xyOf(t), true).ok) to = xyOf(t); startMove(1, k, ...to); const site = getE(k.moving); say(site, 'not moving'); k.armor -= 4; k.fixLeft = 3; const a = k.armor; seaBreak(d, 0);
    say(!k.moving && site.dead && k.sunk === 1, 'it moves on'); seaUp(d); say(seaMendAll(1, d) === 1, 'mended'); for (let q = 0; q < 120 && k.sunk; q++) secs(0.5); say(!k.paused && Math.abs(k.armor - a - 3) < 0.01, 'armor ' + k.armor + ' from ' + a);`, 'a factory that was moving, or under repair, when it flooded');
  is(`start(); const d = base(0); stock(0, { cement: 3 }); seaHurt(d, 25, 1); d.res = { cement: 3 }; say(!canPay(0, { cement: 1 }), 'the claimed Cement is spare'); say(/takes 3 Cement/.test(ORDERS.seaGlass(0, d.id, false)), 'mended with claimed Cement'); d.res = {}; say(ORDERS.seaGlass(0, d.id, false) === '', 'not mended for 3');`, 'mending is never free');
  is(`start(); noArmy(1); const d = base(1), f = put(1, 'foundry', d), k = put(1, 'fab', d), w = S.bots.find((u) => u.owner === 1 && u.type === 'worker'); seaBreak(d, 0); say(!recycleFoundry(w), 'a flooded Foundry takes robots apart'); say(/Flooded/i.test(callWorker(1, k).why), callWorker(1, k).why);`, 'a flooded factory takes no one');
  is(`start({ humans: [], autoplay: true }); noArmy(1); const d = base(1), k = put(1, 'smelter', d); seaBreak(d, 0); captureBuilding(k, 0); say(k.dead && k.sunk, 'wrecked'); const j = serializeGame(), h = hashState() >>> 0; deserializeGame(j); say(hashState() >>> 0 === h, 'opens as another');`, 'a save on the tick a flooded factory falls');

  // Saves, in the middle of all of it.
  is(`for (const [aft, more] of [[0, 9], [6, 12], [25, 30]]) { start({ humans: [], autoplay: true }); secs(20); const d = base(0), k = put(0, 'smelter', d); stock(0, { stone: 30, cement: 40 }); seaHurt(d, 70, 1); seaGlassWork(0, d, false); seaBreak(d, 1); seaGlassWork(0, d, true); secs(aft); if (d.gl.up) seaMendAll(0, d); const j = serializeGame(), a = hashState() >>> 0; secs(more); const b = hashState() >>> 0, f = d.gl.up; deserializeGame(j); say(hashState() >>> 0 === a, 'another hash on opening'); secs(more); say(hashState() >>> 0 === b, 'another game after ' + aft); }`, 'a save plays on the same');
  is(`start(); const d = base(0), k = put(0, 'smelter', d); seaBreak(d, 1); const j = serializeGame(), broken = (f, what) => { const o = JSON.parse(j); f(o, o.buildings.find((b) => b.id === d.id), o.buildings.find((b) => b.id === k.id)); try { deserializeGame(JSON.stringify(o)); say(false, what); } catch (e) { say(e.message === 'Unsupported save', what + ': ' + e.message); } };
    broken((o, b) => { delete b.gl; }, 'no glass'); broken((o, b) => { b.gl.hp = 9; }, 'broken with strength'); broken((o, b) => { b.gl.up = 1; }, 'whole with none'); broken((o, b) => { b.gl.up = 1; b.gl.hp = 999; }, 'too strong'); broken((o, b) => { b.gl.fix = -1; }, 'less than no work'); broken((o, b, f) => { f.sunk = 7; }, 'flooded how'); broken((o, b, f) => { f.paused = false; }, 'flooded and running'); broken((o, b, f) => { f.sunkA = 'x'; }, 'armor lost'); broken((o, b) => { b.sunk = 1; b.sunkA = 1; b.paused = true; }, 'a flooded Command Base');`, 'a damaged save is refused');
});

console.log(`${fails ? 'FAIL' : 'PASS'} ${checks - fails} of ${checks} checks`);
process.exit(fails ? 1 : 0);

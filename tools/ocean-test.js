// The Grey Sound, war on the ocean floor (js/ocean.js), with the real game code and no browser. Run: node tools/ocean-test.js [part]
// Parts (all of them when none is named):
//   map    both halves the same, the trenches and their bridges, the sea caves, vents and hiding kelp, the fields, what can't be built, saves
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'caves', 'hubs'];
const src = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const HELP = `
const OCEAN_SHAPE = SHAPE_PRESETS.findIndex((p) => p.ocean), start = (more) => newGame({ shape: OCEAN_SHAPE, seed: 11, size: 1, rich: 2, mode: 'versus', players: 2, victory: 'capture', difficulty: 'normal', upgrades: 'full', humans: [0, 1], ...more });
const secs = (s) => { for (let k = 0; k < Math.round(s / SIM_STEP); k++) simStep(SIM_STEP); };
const near4 = (t) => { const i = t % S.W; return [i > 0 ? t - 1 : -1, i < S.W - 1 ? t + 1 : -1, t - S.W, t + S.W].filter((u) => u >= 0 && u < S.W * S.H); };
const flood = (s, ok) => { const seen = new Set([s]), q = [s]; for (let h = 0; h < q.length; h++) for (const u of near4(q[h])) if (!seen.has(u) && ok(u)) { seen.add(u); q.push(u); } return seen; };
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

console.log(`${fails ? 'FAIL' : 'PASS'} ${checks - fails} of ${checks} checks`);
process.exit(fails ? 1 : 0);

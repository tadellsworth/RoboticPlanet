// Saves with caves under the map (js/caves.js), on every map type that has them and with every way to win: started with all
// that Custom Game has switched on, played for some seconds with a colony's robots down in a cave, saved, loaded, and played on
// from both to the same hash. (A layer or list that covers the surface only must not be checked against every row: the
// Territories' share-out was, and no Global War with caves would have loaded. Dec 23 2026.)
// Run: node tools/caves-saves-test.js [seconds of game before the save]
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'caves', 'deep'];
const c = { console, sfx: () => {} }; vm.createContext(c);
vm.runInContext(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), c);
const SECS = +(process.argv[2] || 8);
let fails = 0, games = 0;
const bad = [], one = (shape, more) => {
  const r = JSON.parse(vm.runInContext(`JSON.stringify((() => {
    const o = ${JSON.stringify(more)}, SH = SHAPE_PRESETS[${shape}], n = Math.max(o.players || 2, minPlayers(${shape}));
    newGame({ shape: ${shape}, seed: 5, size: Math.max(SH.minSize || 0, 2), rough: Math.max((SH.minLevels || 1) - 1, 2), rich: 2, mode: 'versus', difficulty: 'hard', murmur: 'active', nuke: true, mega: true, events: true, movingNight: true, localStorms: true, caves: true, ...o, players: n });
    if (!S.ug || !S.ug.c.length) return { none: true, name: SH.name };
    const C = S.ug.c[0], t = ugTiles(C).filter((q) => S.terrain[q] === T_GROUND && !S.bAt[q])[0];
    C.kn[0] = 3; for (const type of ['worker', 'warbot']) addBot(0, type, t % S.W, (t / S.W) | 0);
    const step = (s) => { for (let k = 0; k < s * 30; k++) simStep(SIM_STEP); }, h = () => hashState() >>> 0;
    step(${SECS});
    const j = serializeGame(), a0 = h(); step(3); const a1 = h();
    let err = '', b0 = 0, b1 = 0; try { deserializeGame(j); b0 = h(); step(3); b1 = h(); } catch (e) { err = e.message; }
    return { name: SH.name, vic: S.victory, terr: !!S.terr, err, same: !err && a0 === b0 && a1 === b1 };
  })())`, c));
  if (r.none) return r;
  games++; if (!r.same) { fails++; bad.push(`${r.name} ${JSON.stringify(more)} ${r.err || 'plays on differently'}`); }
  return r;
};
const shapes = JSON.parse(vm.runInContext('JSON.stringify(SHAPE_PRESETS.map((s, k) => k).filter((k) => !SHAPE_PRESETS[k].removed && liveShape(k) === k && ugOffered(k)))', c));
const none = []; let terr = 0;
for (const k of shapes) for (const victory of ['capture', 'territories']) { const r = one(k, { victory }); if (r.none) none.push(r.name); else if (r.terr) terr++; }
for (const more of [{ victory: 'domination' }, { victory: 'uplinks' }, { victory: 'capture', upWin: true }, { mode: 'colony' }, { players: 3 }, { players: 4, teams: true, size: 3 }, { biome2: 'alien', biome: 'jungle' }]) one(0, more);
console.log(`${fails ? 'FAIL' : 'PASS'} ${games} games with caves on ${shapes.length} map types, ${terr} of them Territories: each save loads and plays on the same${none.length ? ` (no caves came out on ${[...new Set(none)].join(', ')})` : ''}`);
for (const b of bad) console.log('  ' + b);
process.exit(fails ? 1 : 0);

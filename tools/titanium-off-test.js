// With Titanium off (advOn in js/world.js, a game setting nobody gets unless they turn it on), nothing may change: the
// same seeds, played by the code of `main` from before there was any Titanium and by the code in js/ now, side by side,
// have the same fingerprint (hashState) all the way and the same save to the last byte.
//
// Every map type in turn, its size, biome, number of colonies and settings going round with it; then Unlimited resources
// (the player's colony, run by the computer here), Colony, Horde, the Global War as its button starts it (Territories,
// moving night, storms, events, landing sites picked and not), and a full game against a rival until somebody wins.
// The fingerprint is compared at every step for the first 10 seconds, then once a second; at the end the saves are.
//
// Run: node tools/titanium-off-test.js                 (short, some minutes: every map as it is made and its first 4 s,
//                                                       and seven games of a minute and a half)
//      node tools/titanium-off-test.js long [part=1/3] (10 minutes on each map and one whole game: a few hours; in parts)
//      node tools/titanium-off-test.js "Lakes" min=10  (one map type, or whichever have the word in their name)
//      base=4ae612f6 (default) is the commit compared with. Once a newer main is merged in, name that one: its own changes
//      would differ too.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2), arg = (k, d) => { const a = args.find((x) => x.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; };
const words = args.filter((a) => !a.includes('='));
const LONG = words.includes('long'), WORD = words.filter((a) => a !== 'long').join(' ').toLowerCase();
const BASE = arg('base', '4ae612f6'), [PART, OF] = arg('part', '1/1').split('/').map(Number);
const MIN = +arg('min', LONG || WORD ? 10 : 1 / 15);

const FILES = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'caves', 'hubs', 'titanium', 'plate', 'parts',
  'missions', 'orders', 'scenarios', 'landmarks', 'city', 'walker', 'dam'];
const NEW = ['titanium', 'plate', 'parts', 'juggernaut', 'ocean-ice', 'ocean-reef', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai']; // (not there before)
const script = (name, read) => new vm.Script(FILES.map(read).join('\n'), { filename: name });
const OLD = script('main.js', (f) => { try { return execFileSync('git', ['show', `${BASE}:js/${f}.js`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { if (NEW.includes(f)) return ''; throw e; } });
const NOW = script('now.js', (f) => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'));
const mk = (s) => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  s.runInContext(c);
  return c;
};
const old = mk(OLD), now = mk(NOW);
const run = (c, code) => vm.runInContext(`(() => { ${code} })()`, c);

let fails = 0, n = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

/** Plays one game twice, `mins` minutes or to its end, and compares. `after`: code run in both once it is set up. */
function game(name, opts, mins, after = '') {
  const t0 = Date.now(), start = `newGame(${JSON.stringify(opts)}); ${after}`;
  run(old, start); run(now, start);
  if (!run(now, 'return typeof advOn === "function" && !advOn() && !("advanced" in S.settings);')) { check(name, false, 'Titanium is on, or marked in the settings'); return; }
  const h = (c) => run(c, 'return hashState() >>> 0;');
  if (h(old) !== h(now)) { check(name, false, 'the new map differs'); return; }
  const T = Math.round(mins * 60 * 30), step = (c, k) => run(c, `for (let i = 0; i < ${k} && S.winner < 0; i++) simStep(SIM_STEP); return S.tick;`);
  for (let t = 0; t < T;) {
    const k = Math.min(t < 300 ? 1 : 30, T - t), a = step(old, k), b = step(now, k);
    t += k;
    if (a !== b || h(old) !== h(now)) { check(name, false, `the fingerprints differ by step ${b} (${(b / 30).toFixed(1)} s)`); return; }
    if (run(now, 'return S.winner;') >= 0) break;
  }
  const same = run(old, 'return serializeGame();') === run(now, 'return serializeGame();');
  const end = run(now, 'return [S.time, S.winner, S.buildings.length, S.bots.length, S.W + "x" + S.H];');
  n++;
  check(`${name}: ${end[4]}, ${(end[0] / 60).toFixed(1)} min, ${end[2]} buildings, ${end[3]} robots${end[1] >= 0 ? `, colony ${end[1]} won` : ''} (${((Date.now() - t0) / 1000).toFixed(0)} s)`, same, 'the saves differ');
}

const maps = JSON.parse(run(now, 'return JSON.stringify(SHAPE_PRESETS.map((p, k) => ({ k, name: p.name, removed: !!p.removed, world: !!p.world, min: minPlayers(k), max: maxPlayers(k), size: p.minSize || 0 })));'));
const had = JSON.parse(run(old, 'return JSON.stringify(SHAPE_PRESETS.map((p) => p.name));'));
const jobs = [];
maps.forEach((m, i) => {
  if (m.removed || !had.includes(m.name)) return; // (a map the old code hasn't got has nothing to be compared with)
  // (their size and the number of colonies in turn; the whole planet is one size)
  const players = m.max > m.min ? m.min + (i % (m.max - m.min + 1)) : m.min, size = Math.max(m.size, LONG ? i % 4 : i % 2);
  jobs.push([`${m.name}, ${players} colonies, ${['Small', 'Medium', 'Large', 'Huge', 'Immense', 'Planetary'][size]}`, {
    shape: m.k, size, seed: 41 + i * 7, players, humans: [], mode: 'versus', difficulty: ['normal', 'hard', 'warlord'][i % 3], biome: i % 5,
    murmur: ['off', 'quiet', 'active'][i % 3], nuke: i % 2 === 0, mega: i % 3 !== 1, events: i % 4 === 1, upgrades: ['off', 'eco', 'full'][i % 3], teams: players === 4 && i % 2 === 0,
  }, m.world && LONG ? Math.min(MIN, 5) : MIN]);
});
const own = 'S.players[0].ai = true;'; // (the player's colony, run by the computer)
const mins = LONG ? 10 : 1.5;
jobs.push(['Unlimited resources', { shape: 0, seed: 5, players: 2, humans: [0], mode: 'versus', difficulty: 'hard', unlimited: true, nuke: true, mega: true, upgrades: 'full', murmur: 'off' }, mins, own]);
jobs.push(['Colony', { shape: 0, seed: 9, players: 1, humans: [0], mode: 'colony', upgrades: 'eco', murmur: 'active' }, mins, own]);
jobs.push(['Horde', { shape: 1, seed: 3, players: 1, humans: [0], mode: 'horde', murmur: 'active' }, mins, own]);
const world = maps.find((m) => m.world);
for (const v of LONG ? [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6] : [0, 1, -3, 6]) jobs.push([`The Global War, ${v ? `landing sites ${v}` : 'landing sites not picked'}`, { shape: world.k, size: 5, seed: 60 + v, players: 2, humans: [], mode: 'versus', difficulty: 'warlord', murmur: 'off', victory: 'territories',
  supply: true, movingNight: true, localStorms: true, events: true, nuke: true, mega: true, caves: true, ...(v ? { landing: v } : {}) }, mins]);
if (LONG) jobs.push(['A whole game against a rival', { shape: 0, seed: 23, players: 2, humans: [], mode: 'versus', difficulty: 'warlord', upgrades: 'full', nuke: true, mega: true, murmur: 'quiet' }, 60]);
jobs.forEach(([name, opts, m, after], i) => { if (i % OF === PART - 1 && (!WORD || name.toLowerCase().includes(WORD))) game(name, opts, m, after); });

if (!n && !fails) { console.log('No map with "' + WORD + '" in its name.'); process.exit(1); }
console.log(fails ? `${fails} FAILED` : `ALL PASSED: ${n} games the same as ${BASE}`);
process.exit(fails ? 1 : 0);

// Flood season (FLOOD in js/defs.js, fsTick and friends in js/sim.js), the owner's spec of Dec 12 2026: its clock from
// the seed (from 14 minutes, every 15 to 20), only with Planetary events and its own switch on a map with rivers or lakes
// (The Dam too, not the sea maps), the minute's warning, 90 seconds of low ground flooded up to 2 tiles in, the same for
// every colony (half speed, roads and track shut, fords closed, no building there, no damage to buildings), the Bio Farms
// by the water faster for 5 minutes after, and a save that loads with the same hash and plays on in step.
// Run: node tools/flood-season-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const modules = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'scenarios', 'landmarks', 'city', 'walker', 'dam'];
const script = new vm.Script(modules.map((m) => fs.readFileSync(path.join(ROOT, 'js', m + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  script.runInContext(c);
  vm.runInContext('globalThis.runFor = (s) => { const T = S.time + s; while (S.time < T && S.winner < 0) simStep(SIM_STEP); };', c);
  return c;
};
const run = (c, code) => vm.runInContext(`(() => { ${code} })()`, c);
const J = (c, code) => JSON.parse(run(c, `return JSON.stringify((() => { ${code} })());`));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const shapeOf = (c, name) => run(c, `return SHAPE_PRESETS.findIndex((p) => p.name === ${JSON.stringify(name)});`);
const START = (c, map, seed, extra = '') => `newGame({ shape: ${shapeOf(c, map)}, seed: ${seed}, players: 2, mode: 'versus', difficulty: 'normal', events: true, murmur: 'off'${extra} });`;

// 1. The clock, and the maps it comes on.
{
  const a = mk(), b = mk(), c = mk();
  run(a, START(a, 'River delta', 11)); run(b, START(b, 'River delta', 11)); run(c, START(c, 'River delta', 12));
  const t = (x) => J(x, 'return [S.fs.next, fsGap(1), fsGap(2), fsGap(3)];');
  const ta = t(a), tb = t(b), tc = t(c);
  check('timing: the same seed, the same clock', JSON.stringify(ta) === JSON.stringify(tb));
  check('timing: the first from 14 minutes', [ta[0], tc[0]].every((v) => v >= 840 && v <= 900), [ta[0], tc[0]]);
  check('timing: gaps of 15 to 20 minutes', [...ta.slice(1), ...tc.slice(1)].every((g) => g >= 900 && g <= 1200), [ta, tc]);
  const on = {};
  for (const m of ['River delta', 'Lakes', 'The Dam', 'Grand Canyon', 'Islands', 'Tidal flats', 'The Ring', 'The Hollow']) { const x = mk(); run(x, START(x, m, 5)); on[m] = run(x, 'return !!S.fs;'); }
  check('on river and lake maps (The Dam too), not the sea maps, open space or the Hollow',
    on['River delta'] && on.Lakes && on['The Dam'] && on['Grand Canyon'] && !on.Islands && !on['Tidal flats'] && !on['The Ring'] && !on['The Hollow'], on);
  const off = mk(); run(off, START(off, 'River delta', 11, ', floodSeason: false'));
  check('off with its switch off', !run(off, 'return !!S.fs;'));
}

// 2. The flood: the warning, its ground (the same for both colonies), its rules, the farms after.
for (const map of ['River delta', 'The Dam', 'Lakes']) {
  const c = mk();
  run(c, START(c, map, 21) + 'S.players[1].ai = false; runFor(30); S.fs.next = S.time + 61; runFor(2);');
  const w = J(c, 'return { t0: S.fs.t0 - S.time, msg: S.msgs.some((m) => /The water is rising/.test(m.text) && Number.isFinite(m.x)), n: S.fs.tiles.length };');
  check(`${map}: the warning a minute ahead, with a place to jump to`, w.msg && w.t0 >= 57 && w.t0 <= 61 && w.n > 0, w);
  run(c, 'runFor(S.fs.t0 - S.time + 1);');
  const r = J(c, `const W = S.W, H = S.H, T = new Set(S.fs.tiles);
    // (the same for every colony: the half turn of each flooded tile is flooded too, on a map made by the half turn)
    let twin = 0; for (const t of T) if (T.has(W * H - 1 - t)) twin++;
    let far = 0; for (const t of T) { let near = false; const x = t % W, y = (t / W) | 0; for (let j = y - 2; j <= y + 2; j++) for (let i = x - 2; i <= x + 2; i++) if (inMap(i, j) && S.terrain[tIdx(i, j)] === T_WATER) near = true; if (!near) far++; }
    const fords = []; for (let t = 0; t < W * H; t++) if (S.ford && S.ford[t] === 1 && S.terrain[t] === T_WATER) fords.push(t);
    const road = S.fs.tiles.find((t) => S.road[t] && !S.bAt[t]), free = S.fs.tiles.find((t) => !S.bAt[t] && !S.road[t] && !S.res[t]);
    return { on: S.fs.on, n: T.size, twin, far, fords: fords.length, fordShut: fords.every((t) => !walkable(t)), road: road === undefined ? null : roadLike(road),
      build: free === undefined ? null : canPlace(0, 'smelter', free % W, (free / W) | 0).ok, free,
      msg: S.msgs.some((m) => /over its banks/.test(m.text)) };`);
  check(`${map}: low ground beside the water flooded, up to 2 tiles in`, r.on === 1 && r.n > 0 && r.far === 0 && r.msg, r);
  check(`${map}: the same for every colony (mirrored)`, r.twin >= r.n * 0.95, r);
  check(`${map}: fords closed, roads by the water shut, nothing built there`, r.fordShut && r.road !== true && r.build === false, r);
  // A Worker on a flooded tile wades at half speed.
  const slow = J(c, `const t = S.fs.tiles[Math.floor(S.fs.tiles.length / 2)]; const u = addBot(0, 'worker', t % S.W, (t / S.W) | 0); u.x = (t % S.W) + 0.5; u.y = ((t / S.W) | 0) + 0.5;
    const a = fsSlow(u); u.dead = true; return a;`);
  check(`${map}: robots wade at half speed`, slow === 0.5, slow);
  const armor = J(c, 'return S.buildings.filter((b) => !b.dead).map((b) => b.armor);');
  run(c, 'runFor(S.fs.t1 - S.time + 1);');
  const after = J(c, `return { on: S.fs.on, boost: S.fs.boost - S.time, msg: S.msgs.some((m) => /gone down/.test(m.text)), armor: S.buildings.filter((b) => !b.dead).map((b) => b.armor),
    fords: (() => { for (let t = 0; t < S.W * S.H; t++) if (S.ford && S.ford[t] === 1 && S.terrain[t] === T_WATER && !walkable(t)) return false; return true; })() };`);
  check(`${map}: buildings took no damage`, JSON.stringify(armor) === JSON.stringify(after.armor.slice(0, armor.length)));
  check(`${map}: 90 s on, the water goes down and the fords open`, after.on === 0 && after.msg && after.fords, after);
  check(`${map}: Bio Farms by the water 25% faster for 5 minutes`, after.boost > 295 && after.boost <= 300 &&
    run(c, `for (let t = 0; t < S.W * S.H; t++) if (S.terrain[t] === T_GROUND && fsCrop(t) === 1.25) return true; return false;`), after);
}

// 3. A save: the same hash on load, and in step through the flood.
{
  const a = mk();
  run(a, `newGame({ shape: ${shapeOf(a, 'River delta')}, seed: 41, players: 2, mode: 'versus', difficulty: 'normal', events: true, murmur: 'off', humans: [] }); runFor(300); S.fs.next = S.time + 61; runFor(70);`);
  const json = run(a, 'return serializeGame();');
  const b = mk(); b.SAVE = json; run(b, 'deserializeGame(SAVE);');
  check('save: the same hash on load (in the flood)', run(a, 'return hashState();') === run(b, 'return hashState();'));
  run(a, 'runFor(120);'); run(b, 'runFor(120);');
  check('save: in step through the flood and after', run(a, 'return hashState();') === run(b, 'return hashState();'));
  const old = mk(); old.SAVE = (() => { const o = JSON.parse(json); delete o.fs; return JSON.stringify(o); })();
  run(old, 'deserializeGame(SAVE); runFor(30);');
  check('an older save without it loads and plays', run(old, 'return S.time > 0 && !S.fs;'));
  const bad = mk(); bad.SAVE = (() => { const o = JSON.parse(json); o.fs.tiles = ['x']; return JSON.stringify(o); })();
  let threw = false; try { run(bad, 'checkSave(JSON.parse(SAVE));'); } catch (e) { threw = true; }
  check('a damaged one is refused', threw);
}

console.log(fails ? `${fails} FAILED` : 'All passed');
process.exit(fails ? 1 : 0);

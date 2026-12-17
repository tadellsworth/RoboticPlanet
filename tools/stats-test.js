// Lifetime stats (js/stats.js): the counting (each game once, a game left then finished, a save loaded again) and the
// merge of two devices' stats (as signing in and syncing does: nothing lost, nothing counted twice).
// Usage: node tools/stats-test.js
'use strict';
const assert = require('assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');

const store = {};
const localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
let now = 1e12, perf = 0;
const ctx = vm.createContext({
  console, localStorage, Math, JSON, Object, Array, Number, String, Date: { now: () => now },
  performance: { now: () => perf }, document: { visibilityState: 'visible' }, window: { addEventListener() {} },
  $: (id) => (id === 'screen-over' ? { hidden: true } : null),
  UI: { inGame: true, paused: false, watch: false }, RP: { on: false }, MP: { on: false }, ME: 0, S: null,
  DIFFICULTY: { easy: {}, medium: {}, normal: {}, hard: {}, warlord: {} }, SHAPE_PRESETS: [{ name: 'Standard' }, { name: 'Rift' }],
  foes: (p, q) => p !== q, allies: () => false,
});
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'stats.js'), 'utf8'), ctx);
// The bits of js/goals.js the stats lean on: a game's entry, found again for a loaded save (metaStart's rule).
vm.runInContext(`
  const META = { for: null, game: null, games: [], gamesDirty: false };
  function metaGames() { return META.games; }
  function metaFlush() {}
  function metaStart() {
    META.for = S;
    let g = null;
    if (S.time > 5) g = META.games.filter((e) => e.seed === S.seed && e.mode === S.mode && (e.t || 0) <= S.time + 120).sort((a, b) => b.born - a.born)[0] || null;
    if (!g) { g = { k: S.seed + ':' + Date.now(), seed: S.seed, born: Date.now(), mode: S.mode, t: S.time, f: {} }; META.games.unshift(g); }
    META.game = g;
  }
`, ctx);
const run = (code) => vm.runInContext(code, ctx);
const game = (o = {}) => ({ seed: 7, mode: 'versus', difficulty: 'hard', time: 0, winner: -1, settings: { shape: 1 }, log: [],
  players: [{ id: 0, ai: false, stats: { bots: 4, startBots: 4, built: 0 } }, { id: 1, ai: true, stats: {} }], ...o });
const play = (secs, fn) => { for (let i = 0; i < secs; i++) { perf += 1000; ctx.S.time += 1; if (fn) fn(i); run('statsTick()'); } };
const totals = () => run(`statsSum(JSON.parse(localStorage.getItem(STATS_KEY)))`);

// 1. A Versus game: time, robots and buildings counted as they come, the win once (playing on, then losing, is still a win).
ctx.S = game();
play(600, (i) => { if (i % 60 === 0) { ctx.S.players[0].stats.bots++; ctx.S.players[0].stats.built += 2; } });
ctx.UI.paused = true; play(300); ctx.UI.paused = false; // (paused: no time)
ctx.S.log.push({ k: 'out', p: 1, q: 0, how: 'capture' });
ctx.S.winner = 0;
run('statsGameOver()'); run('statsGameOver()');
ctx.S.winner = 1; run('statsGameOver()');
run('statsLeave()');
let T = totals();
assert.equal(T.g['vs:hard'].w, 1); assert.equal(T.played, 1); assert.equal(T.lost, 0);
assert.equal(T.bots, 10); assert.equal(T.blds, 20); assert.equal(T.hq, 1);
assert.ok(Math.abs(T.ms / 1000 - 600) <= 1, 'paused time not counted: ' + T.ms);
assert.equal(T.fast.t, 900); assert.equal(T.fast.map, 'Rift'); assert.equal(T.fav.map, 'Rift');

// 2. A game left mid-way counts as left; loaded again (Continue) and lost, it moves to lost: still one game, no robots twice.
ctx.S = game({ seed: 9 });
play(120, (i) => { if (i === 10) ctx.S.players[0].stats.bots += 3; });
const saved = JSON.parse(JSON.stringify(ctx.S));
run('statsLeave()');
T = totals();
assert.equal(T.g['vs:hard'].q, 1); assert.equal(T.played, 2); assert.equal(T.bots, 13);
ctx.S = saved; // (the Autosave, loaded)
play(60);
ctx.S.winner = 1; run('statsGameOver()'); run('statsLeave()');
T = totals();
assert.equal(T.g['vs:hard'].q, 0); assert.equal(T.g['vs:hard'].l, 1); assert.equal(T.played, 2); assert.equal(T.bots, 13);
assert.equal(T.maps.Rift, 2, 'the game left and finished is one game on its map');

// 3. A game left within its first game minute isn't a game (its time still counts); a replay counts nothing.
ctx.S = game({ seed: 11 }); play(30); run('statsLeave()');
assert.equal(totals().played, 2);
ctx.RP.on = true; ctx.S = game({ seed: 12 }); const ms = totals().ms; play(100); ctx.S.winner = 0; run('statsGameOver()'); run('statsLeave()'); ctx.RP.on = false;
assert.equal(totals().played, 2); assert.equal(totals().ms, ms);

// 4. Modes: a mission won, Colony left, multiplayer against a person, co-op (a shared colony).
ctx.S = game({ seed: 13, mission: { id: 'm1', result: 'won' } }); play(70); ctx.S.winner = 0; run('statsGameOver()'); run('statsLeave()');
ctx.S = game({ seed: 14, mode: 'colony' }); play(90); run('statsLeave()');
ctx.MP.on = true;
ctx.S = game({ seed: 15 }); ctx.S.players[1].ai = false; play(80); ctx.S.winner = 1; run('statsGameOver()'); run('statsLeave()');
ctx.S = game({ seed: 16, crew: [{ c: 0 }, { c: 0 }] }); play(80); ctx.S.winner = 0; run('statsGameOver()'); run('statsLeave()');
ctx.MP.on = false;
T = totals();
assert.equal(T.missions, 1); assert.equal(T.g.colony.q, 1); assert.equal(T.g.mp.l, 1); assert.equal(T.g.coop.w, 1); assert.equal(T.played, 6);
assert.ok(T.pm.colony > 0 && T.pm.mp > 0);

// 5. Two devices merge: each keeps its own counts (the further copy of each wins), so merging again changes nothing.
const mine = JSON.parse(store['terrafall.stats']);
const other = { v: 1, dev: { phone: { seq: 3, ms: 3600e3, pm: { 'vs:easy': 3600e3 }, g: { 'vs:easy': { w: 2, l: 1, d: 0, q: 0 } }, bots: 50, blds: 9, hq: 2, maps: { Standard: 3 }, long: { t: 5000, map: 'Standard', mode: 'vs:easy' }, fast: { t: 700, map: 'Standard', mode: 'vs:easy' } } } };
const m1 = run(`statsMerge(${JSON.stringify(mine)}, ${JSON.stringify(other)})`);
const m2 = run(`statsMerge(${JSON.stringify(m1)}, ${JSON.stringify(m1)})`);
const m3 = run(`statsMerge(${JSON.stringify(other)}, ${JSON.stringify(m2)})`);
const S1 = run(`statsSum(${JSON.stringify(m1)})`), S3 = run(`statsSum(${JSON.stringify(m3)})`);
assert.deepEqual(S3, S1, 'merging again counts nothing twice');
assert.equal(S1.played, 9); assert.equal(S1.bots, T.bots + 50); assert.equal(S1.fast.t, 700); assert.equal(S1.long.t, 5000); assert.equal(S1.devices, 2);
// The same device further on (a higher seq) replaces its older copy, in either order.
const later = JSON.parse(JSON.stringify(other)); later.dev.phone.seq = 4; later.dev.phone.g['vs:easy'].w = 3;
assert.equal(run(`statsSum(statsMerge(${JSON.stringify(m1)}, ${JSON.stringify(later)}))`).won, S1.won + 1);
assert.equal(run(`statsSum(statsMerge(${JSON.stringify(later)}, ${JSON.stringify(m1)}))`).won, S1.won + 1);
// Rubbish in either side is ignored.
assert.equal(run(`statsSum(statsMerge('nope', ${JSON.stringify(other)}))`).played, 3);
// A game left on one device and finished on another: the sum still comes right (left -1 on the second).
const ra = run(`(() => { const r = statsBlank(), s = {}; statsResult(r, s, 'q', { mode: 'vs:normal', t: 100, map: 'Standard' }); r.seq = 1; return { r, s }; })()`);
const rb = run(`((s) => { const r = statsBlank(); statsResult(r, s, 'w', { mode: 'vs:normal', t: 900, map: 'Standard' }); r.seq = 1; return r; })(${JSON.stringify(ra.s)})`);
const both = run(`statsSum({ v: 1, dev: { a: ${JSON.stringify(ra.r)}, b: ${JSON.stringify(rb)} } })`);
assert.equal(both.played, 1); assert.equal(both.won, 1); assert.equal(both.left, 0); assert.equal(both.maps.Standard, 1);

console.log('stats-test: counting and merging OK');

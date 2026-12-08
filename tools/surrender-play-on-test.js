// Headless check of a rival's surrender followed by Keep playing (the owner's ask, Dec 8 2026): a computer rival whose
// surrender ends the game leaves its colony standing (nothing handed over, not out), the game is won (S.winner, endHow
// 'surrender'); played on (S.endless, as keepPlaying sets it) the rival keeps thinking, building and making robots. A
// surrender that doesn't end the game (three colonies) still hands everything over as before. Same game twice: same hash.
// Run: node tools/surrender-play-on-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c); vm.runInContext(source, c); return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const step = (s) => `for (let k = 0; k < ${Math.round(s * 30)}; k++) simStep(SIM_STEP);`;
const two = `newGame({ seed: 3, mode: 'versus', players: 2, size: 1, murmur: 'off', events: false }); ${step(240)}
  const mine = () => S.buildings.filter((b) => !b.dead && b.owner === 1).length;
  const b0 = mine(), made0 = S.players[1].madeBots || 0;
  surrender(1, 0);
  const after = { winner: S.winner, how: S.endHow, out: !!S.players[1].out, b: mine(), b0, mineTook: S.buildings.filter((b) => !b.dead && b.owner === 0).length };
  S.endless = true; S.winner = -1; S.endHow = null; // (Keep playing: keepPlaying in js/ui.js)
  const blt0 = S.players[1].stats.built || 0, bots0 = S.bots.filter((u) => !u.dead && u.owner === 1).length;
  ${step(240)}
  return { after, played: { built: (S.players[1].stats.built || 0) - blt0, bots0, bots: S.bots.filter((u) => !u.dead && u.owner === 1).length, out: !!S.players[1].out, winner: S.winner }, h: hashState() };`;
{
  const r = run(mk(), two);
  check(`a surrender that ends the game: won (${r.after.how}), the rival is not out and keeps its ${r.after.b} buildings`, r.after.winner === 0 && r.after.how === 'surrender' && !r.after.out && r.after.b === r.after.b0 && r.after.b > 0, r.after);
  check(`played on: the rival plays on (built ${r.played.built} more, ${r.played.bots0} → ${r.played.bots} robots), nobody has won`, r.played.built > 0 && !r.played.out && r.played.winner < 0, r.played);
  const r2 = run(mk(), two);
  check('same game twice: same hash', r.h === r2.h, { a: r.h, b: r2.h });
}
{
  const r = run(mk(), `newGame({ seed: 3, mode: 'versus', players: 3, size: 1, murmur: 'off', events: false }); ${step(120)}
    surrender(2, 0);
    return { winner: S.winner, out: !!S.players[2].out, left: S.buildings.filter((b) => !b.dead && b.owner === 2).length };`);
  check('three colonies: a surrender that leaves a rival standing hands everything over as before', r.winner < 0 && r.out && r.left === 0, r);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

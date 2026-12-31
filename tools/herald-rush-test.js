// The Herald's rush at Warlord (AI_SHARP_STYLE, aiRush in js/ai.js; Dec 31 2026), with the real game code:
//  1. At Warlord it has 20 fighting robots and more by 5:00 with 20 civilians or fewer, twice a Steward's army and near it,
//     no raid before its storm, and by then a storm of the enemy Command Base is on its way.
//  2. No rush at Commander or Sovereign, on a long walk (Long haul), in an Uplinks game, in a mission, with three colonies, or for another doctrine.
//  3. The same game twice plays the same, and one saved in the middle of the rush plays on the same (hashState).
// Run: node tools/herald-rush-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => { const c = { console, sfx: () => {} }; vm.createContext(c); vm.runInContext(source, c); return c; };
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })() ?? null)`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const start = (o = {}) => { const c = mk(); run(c, `newGame(${JSON.stringify({ seed: 21, mode: 'versus', difficulty: 'warlord', style: 'rusher', size: 3, rough: 2, rich: 3, shape: 2, players: 2, events: false, murmur: 'off', humans: [0], ...o })}); return 1;`); return c; };
const play = (c, to) => run(c, `const o = { storm: null, raid: null };
  while (S.time < ${to}) { simStep(SIM_STEP); const P = S.players[1]; if (o.storm === null && P.stormOn) o.storm = [Math.round(S.time), P.stormOn.n, P.stormOn.base === S.players[0].lander]; if (o.raid === null && P.raid) o.raid = Math.round(S.time); }
  const mine = S.bots.filter((u) => !u.dead && u.owner === 1); o.army = mine.filter(isArmy).length; o.civ = mine.length - o.army; o.hash = hashState(); return o;`);

const h = start(), a = play(h, 300), b = play(start({ style: 'balanced' }), 300);
check('by 5:00 at least 20 fighting robots, and at most 20 others', a.army >= 20 && a.civ <= 20, a);
check('half as many again as a Steward and more', a.army >= b.army * 1.5, [a, b]);
check('a storm of the enemy Command Base by then, with 16 or more, and no raid before it', a.storm && a.storm[1] >= 16 && a.storm[2] && (a.raid === null || a.raid > a.storm[0]), a);

const rush = (o, more = '') => run(start(o), `${more} aiThink(1); return [!!aiRush(1), aiRushWait(1), S.players[1].style, S.victory];`);
check('a rush at Warlord', rush({})[0]);
check('none at Sovereign', !rush({ difficulty: 'sovereign' })[0]);
check('none on a long walk', !rush({ shape: 1 })[0]);
check('none at Commander', !rush({ difficulty: 'hard' })[0]);
check('none in Uplinks', !rush({}, "S.victory = 'uplinks';")[0]);
check('none in a mission', !rush({}, 'S.mission = 1;')[0]);
check('none with three colonies', (() => { const c = start({ players: 3, shape: 10 }); const r = run(c, 'aiThink(1); return [nColonies(), !!aiRush(1)];'); return r[0] === 3 && !r[1]; })());
check('none for the other doctrines', ['balanced', 'turtle', 'raider', 'tycoon'].every((style) => !rush({ style })[0]));

const c = start(); play(c, 150);
const text = vm.runInContext('serializeGame()', c), d = mk();
vm.runInContext('deserializeGame(' + JSON.stringify(text) + ')', d);
const e = play(d, 300);
check('the same game twice, the second saved and loaded at 2:30: the same at 5:00', e.hash === a.hash, [a.hash, e.hash]);
console.log(fails ? fails + ' failed' : 'All passed'); process.exit(fails ? 1 : 0);

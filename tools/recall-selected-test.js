// Headless checks for C with warbots selected (the owner's ask of Dec 6 2026): only the selected warbots come home.
//  1. Six warbots on a Hold ground flag: recallBots on two of them calls back those two; the other four stay on the flag,
//     and the flag stays up.
//  2. Recall all still calls back all of them.
//  3. Someone else's warbots, a Worker and a warbot already home are left alone (count 0).
//  4. The same game twice, with the order, gives the same hash (lockstep).
// Run: node tools/recall-selected-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source, c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

const SETUP = `newGame({ seed: 11, mode: 'versus', size: 1, rough: 0, rich: 3, events: false, murmur: 'off' });
  S.players[1].aiT = 1e9;
  const charged = () => { for (const u of S.bots) u.bat = 100; };
  const step = (secs) => { for (let k = 0; k < 30 * secs; k++) { if (k % 30 === 0) charged(); simStep(SIM_STEP); } };
  const L = getE(S.players[0].lander);
  const us = []; for (let k = 0; k < 6; k++) { const u = addBot(0, 'warbot', L.x, L.y); enterBuilding(u, L); us.push(u); }
  for (const u of us) { u.ammo = 10; }
  const fx = Math.floor(L.x) + 10, fy = Math.floor(L.y);
  const r = applyOrder(0, 'rally', [fx, fy, 6]);
  step(20);
  const onFlag = () => us.filter((u) => !u.dead && u.task && u.task.type === 'hold').length;
  Object.assign(globalThis, { step, L, us, onFlag, fx, fy });
`;

{
  const c = mk();
  const res = run(c, `${SETUP}
    const before = onFlag();
    const flagsBefore = S.rallies.filter((r) => r.owner === 0).length;
    const n = applyOrder(0, 'recallBots', [[us[0].id, us[1].id]]);
    const after = onFlag();
    const home = [us[0], us[1]].every((u) => !u.task || u.task.type !== 'hold');
    const flagsAfter = S.rallies.filter((r) => r.owner === 0).length;
    step(30);
    const stillOn = onFlag();
    const nAll = applyOrder(0, 'recallAll', []);
    return { before, n, after, home, flagsBefore, flagsAfter, stillOn, nAll, onAfterAll: onFlag(), stat: S.players[0].stats.recalledSel };`);
  check('six warbots reach the flag', res.before === 6, res);
  check('recallBots calls back just the two selected', res.n === 2 && res.home && res.after === 4, res);
  check('the flag stays up for the rest', res.flagsBefore === 1 && res.flagsAfter === 1 && res.stillOn === 4, res);
  check('the mission stat counts them', res.stat === 2, res);
  check('Recall all still brings the rest home', res.nAll >= 4 && res.onAfterAll === 0, res);
}
{
  const c = mk();
  const res = run(c, `${SETUP}
    const L1 = getE(S.players[1].lander), foe = addBot(1, 'warbot', L1.x, L1.y);
    const w = S.bots.find((u) => u.owner === 0 && u.type === 'worker');
    const nFoe = applyOrder(0, 'recallBots', [[foe.id]]);
    const nW = applyOrder(0, 'recallBots', [[w.id]]);
    const home = addBot(0, 'warbot', L.x, L.y); enterBuilding(home, L);
    const nHome = applyOrder(0, 'recallBots', [[home.id]]);
    const nBad = applyOrder(0, 'recallBots', ['junk']);
    return { nFoe, nW, nHome, nBad, on: onFlag() };`);
  check("others' warbots, Workers, warbots at home and junk are left alone", res.nFoe === 0 && res.nW === 0 && res.nHome === 0 && res.nBad === undefined && res.on === 6, res);
}
{
  const play = () => { const c = mk(); return run(c, `${SETUP} applyOrder(0, 'recallBots', [[us[2].id]]); step(30); return hashState();`); };
  const a = play(), b = play();
  check('the same game twice gives the same hash', a === b, [a, b]);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

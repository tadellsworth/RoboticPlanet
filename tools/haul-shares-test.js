// Too few Haulers to go round, on a sprawling map (the owner's ask, Dec 10 2026: "home and bases near home are never left
// with no Haulers while far bases hold theirs"; haulShares in sim.js). A road runs north from the Command Base past four
// Depots, 14, 28, 42 and 56 tiles out, each set to keep 2 Haulers (8 wanted), with a Fuel Station by each and a Smelter
// by the Base that only Haulers can feed (no trucks). With the real code:
//  1. Six Haulers: two stay home, the four others go one to each base; the Smelter at home is fed and makes Alloy.
//  2. A save from before (all six based at the two farthest bases, home and the near bases with none): the far bases let
//     theirs go and it settles the same way, home fed.
//  3. Two Haulers lost (four left): two stay home, the two nearest bases keep one each, the far two have none.
//  4. Six more made (ten): two stay home and every base has its 2.
//  5. Same game twice: same hash; a save mid-way plays on to the same hash.
// Run: node tools/haul-shares-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Uint16Array, Float32Array, Float64Array, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source, c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + '  ' + JSON.stringify(x)); if (!ok) fails++; };

const OUT = [14, 28, 42, 56];
const FIELD = `
  newGame({ seed: 5, mode: 'colony', size: 4, rough: 0, rich: 2, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  const L0 = getE(S.players[0].lander), E = S.elev[tIdx(L0.x, L0.y)];
  const X0 = Math.max(1, L0.x - 6), X1 = Math.min(S.W - 2, L0.x + 6), Y1 = L0.y + 2, Y0 = L0.y - 60;
  if (Y0 < 1) throw new Error('field off the map ' + L0.y);
  for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) {
    const t = tIdx(i, j), inF = i >= X0 && i <= X1 && j >= Y0 && j <= Y1;
    if (inF) { if (S.bAt[t]) { const b = getE(S.bAt[t]); if (b && b !== L0) destroyBuilding(b, false, true); } S.terrain[t] = T_GROUND; S.elev[t] = E; S.res[t] = 0; S.road[t] = 0; S.ramp[t] = 0; }
    else if (i === X0 - 1 || i === X1 + 1 || j === Y0 - 1 || j === Y1 + 1) S.elev[t] = E + 3;
  }
  for (let j = Y0; j <= Y1; j++) for (let i = X0; i <= X1; i++) S.owner[tIdx(i, j)] = 0;
  for (const u of S.bots) if (u.owner === 0) u.dead = true;
  S.bots = S.bots.filter((u) => !u.dead);
  for (const b of S.buildings) if (b.owner === 0 && b !== L0 && !b.dead) destroyBuilding(b, false, true);
  S.players[0].wf = null;
  for (let j = L0.y - 58; j <= L0.y + 1; j++) setRoad(L0.x + 1, j, true, 0);
  S.roadVer = (S.roadVer || 0) + 1;
  computeZones();
  L0.stock.ore = 300; L0.stock.fiber = 300; L0.stock.fuel = 50;
  const SM = addBuilding(0, 'smelter', L0.x + 2, L0.y - 1, true);
  const FS = [addBuilding(0, 'charger', L0.x + 2, L0.y + 1, true)];
  const DS = ${JSON.stringify(OUT)}.map((d) => { const D = addBuilding(0, 'depot', L0.x + 2, L0.y - d, true); FS.push(addBuilding(0, 'charger', L0.x + 2, L0.y - d + 2, true)); return D; });
  const fill = () => { for (const f of FS) { f.stock.fuel = 4; f.energy = 100; } };
  fill();
  const bot = (type, x, y) => { const u = addBot(0, type, x, y); u.x = x + 0.5; u.y = y + 0.5; u.bat = 100; return u; };
  bot('worker', L0.x, L0.y - 1); bot('worker', L0.x - 1, L0.y - 1);
  globalThis.hauler = () => bot('hauler', L0.x + 1, L0.y);
  for (const D of DS) applyOrder(0, 'keepHl', [D.id, 2]);
  const steps = (s) => { for (let k = 0; k < s * 30; k++) { simStep(SIM_STEP); fill(); } };
  const hls = () => S.bots.filter((u) => !u.dead && u.owner === 0 && u.type === 'hauler');
  const based = () => DS.map((D) => hls().filter((u) => u.base === D.id).length);
  const home = () => hls().filter((u) => !u.base).length;
  const at = () => DS.map((D) => hls().filter((u) => u.base === D.id && Math.hypot(u.x - D.x - 0.5, u.y - D.y - 0.5) <= 13).length);
  const alloy = () => (SM.stock.alloy || 0) + (L0.stock.alloy || 0);
  Object.assign(globalThis, { L0, SM, DS, steps, hls, based, home, at, alloy });
`;

{
  const c = mk();
  const r = run(c, `${FIELD}
    for (let k = 0; k < 6; k++) hauler();
    const a0 = alloy();
    steps(150);
    const r1 = { based: based(), home: home(), at: at(), alloy: alloy() - a0, why: stallWhy(SM) };
    // 3. two lost
    const two = hls().filter((u) => !u.base).concat(hls()).slice(0, 2);
    for (const u of two) killBot(u, true);
    steps(60);
    const r3 = { based: based(), home: home(), n: hls().length };
    // 4. six more
    for (let k = 0; k < 6; k++) hauler();
    steps(150);
    const r4 = { based: based(), home: home(), at: at(), n: hls().length };
    return { r1, r3, r4, h: hashState() };
  `);
  check(`1. six Haulers: two stay home, one at each of the four bases (${r.r1.based}, home ${r.r1.home})`, r.r1.home === 2 && r.r1.based.join() === '1,1,1,1' && r.r1.at.join() === '1,1,1,1', r.r1);
  check(`   ... and the Smelter at home is fed (${r.r1.alloy} Alloy in 2.5 min)`, r.r1.alloy >= 9, r.r1);
  check(`3. four left: two home, the two nearest bases one each, the far two none (${r.r3.based}, home ${r.r3.home})`, r.r3.n === 4 && r.r3.home === 2 && r.r3.based.join() === '1,1,0,0', r.r3);
  check(`4. ten: two home, every base its 2 (${r.r4.based}, home ${r.r4.home})`, r.r4.n === 10 && r.r4.home === 2 && r.r4.based.join() === '2,2,2,2' && r.r4.at.join() === '2,2,2,2', r.r4);
  const r2 = run(mk(), `${FIELD}
    for (let k = 0; k < 6; k++) hauler();
    steps(150);
    return { h: hashState() };`);
  const r1b = run(mk(), `${FIELD}
    for (let k = 0; k < 6; k++) hauler();
    steps(150);
    return { h: hashState() };`);
  check('5. same game twice: same hash', r2.h === r1b.h, { a: r2.h, b: r1b.h });
}
{
  // 2. As a game saved before: all six based at the two farthest bases.
  const r = run(mk(), `${FIELD}
    for (let k = 0; k < 6; k++) { const u = hauler(); u.base = DS[2 + (k % 2)].id; u.x = L0.x + 1.5; u.y = DS[2 + (k % 2)].y + 0.5; }
    const b0 = based(), a0 = alloy();
    steps(150);
    const saved = serializeGame();
    steps(30);
    const h1 = hashState();
    deserializeGame(saved);
    steps(30);
    return { b0, based: based(), home: home(), at: at(), alloy: alloy() - a0, h1, h2: hashState() };
  `);
  check(`2. all six based far out at first (${r.b0}): it settles to two home and one a base (${r.based}, home ${r.home}), home fed (${r.alloy} Alloy)`, r.b0.join() === '0,0,3,3' && r.home === 2 && r.based.join() === '1,1,1,1' && r.alloy >= 6, r);
  check('5. a save mid-way plays on to the same hash', r.h1 === r.h2, { a: r.h1, b: r.h2 });
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

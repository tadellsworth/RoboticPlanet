// Every Hauler based out along the line, and a factory by the Command Base (the owner's report, Dec 10 2026: "my main
// Command Base had tons of Ore and Fiber, the Smelters were right next door, but nothing was being made"). In their
// game all six Haulers were based at Depots and Rail Stations farther out (Haulers based here), the Rail Station by
// the Base asked for 4 but got none, and a based Hauler takes jobs only near its base (baseLets). The idle Freight
// Trucks at the Base, which take a short run when no Hauler is free (dispatch), still left it, because idle Haulers
// (based far off, of no use there) counted as free. On a flat field, with the real code:
//  1. The only Hauler based at a Depot 40 tiles out, a Freight Truck at the Base: the Smelter beside the Base gets its Ore
//     and Fiber (by truck) and makes Alloy, and its Alloy goes into storage.
//  2. The based Hauler stays at its Depot meanwhile. (With more Haulers, some now always stay home: haulShares,
//     tools/haul-shares-test.js. A lone one can still be based out, and a save from before can have them all out.)
//  3. With one unbased Hauler at home as well, the Hauler serves the Smelter as before.
//  4. Same game twice: same hash.
// Run: node tools/based-haulers-home-test.js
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

// Flat ground from the Command Base 44 tiles north, everything of player 0's cleared but the Command Base; a road
// north beside it to a Depot 40 tiles out; a Smelter by the Base on the road, two Workers; `hl` Haulers based at the
// Depot, `home` unbased ones at the Base, one Freight Truck at the Base. The Base has plenty of Ore and Fiber.
const FIELD = (hl, home) => `
  newGame({ seed: 5, mode: 'colony', size: 3, rough: 0, rich: 2, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  const L0 = getE(S.players[0].lander), E = S.elev[tIdx(L0.x, L0.y)];
  const X0 = Math.max(1, L0.x - 8), X1 = Math.min(S.W - 2, L0.x + 8), Y1 = L0.y + 2, Y0 = L0.y - 46;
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
  for (let j = L0.y - 40; j <= L0.y + 1; j++) setRoad(L0.x + 1, j, true, 0);
  S.roadVer = (S.roadVer || 0) + 1;
  computeZones();
  L0.stock.ore = 300; L0.stock.fiber = 300; L0.stock.fuel = 50;
  const D = addBuilding(0, 'depot', L0.x + 2, L0.y - 40, true);
  const SM = addBuilding(0, 'smelter', L0.x + 2, L0.y - 1, true);
  const FS = addBuilding(0, 'charger', L0.x + 2, L0.y + 1, true), FD = addBuilding(0, 'charger', L0.x + 2, L0.y - 38, true);
  for (const f of [FS, FD]) { f.stock.fuel = 4; f.energy = 100; }
  const bot = (type, x, y) => { const u = addBot(0, type, x, y); u.x = x + 0.5; u.y = y + 0.5; u.bat = 100; return u; };
  bot('worker', L0.x, L0.y - 1); bot('worker', L0.x - 1, L0.y - 1); // (one runs the Smelter, one is kept free to build)
  const hls = [];
  for (let k = 0; k < ${hl}; k++) hls.push(bot('hauler', L0.x + 1, D.y));
  applyOrder(0, 'keepHl', [D.id, ${hl}]);
  for (let k = 0; k < 30; k++) simStep(SIM_STEP); // (the Depot's Haulers based there first)
  const homeHl = [];
  for (let k = 0; k < ${home}; k++) homeHl.push(bot('hauler', L0.x + 1, L0.y));
  const TK = bot('truck', L0.x + 1, L0.y);
  const step = () => { simStep(SIM_STEP); for (const f of [FS, FD]) { f.stock.fuel = 4; f.energy = 100; } };
  const steps = (s, until) => { for (let k = 0; k < s * 30; k++) { step(); if (until && until()) return Math.round(S.time); } return -1; };
  const near = (u, b, r) => Math.hypot(u.x - b.x - 0.5, u.y - b.y - 0.5) <= r;
  Object.assign(globalThis, { L0, D, SM, hls, homeHl, TK, steps, near });
`;

const TRACK = `
  let made = 0, truckRuns = 0, hlRuns = 0, alloyIn = 0, last = 0;
  const t0 = S.time, a0 = L0.stock.alloy || 0;
  for (let k = 0; k < 120; k++) {
    steps(1);
    const a = SM.stock.alloy || 0; if (a > last) made += a - last; last = a;
    if (TK.task && TK.task.type === 'haul' && TK.task.dst === SM.id) truckRuns = 1;
    if (homeHl.some((u) => u.task && u.task.type === 'haul' && u.task.dst === SM.id)) hlRuns = 1;
  }
  alloyIn = (L0.stock.alloy || 0) - a0;
`;

{
  const c = mk();
  const r = run(c, `
    ${FIELD(1, 0)}
    ${TRACK}
    return { made, truckRuns, alloyIn, smelter: SM.stock, why: stallWhy(SM), based: hls.filter((u) => u.base === D.id).length, atDepot: hls.filter((u) => near(u, D, 14)).length, h: hashState() };
  `);
  check(`1. every Hauler based at a far Depot: the Smelter by the Base is still fed (by the idle truck) and makes Alloy (${r.made + r.alloyIn} in 2 min)`, r.truckRuns === 1 && r.made + r.alloyIn >= 6, r);
  check(`   ... and its Alloy goes to storage (${r.alloyIn})`, r.alloyIn >= 3, r);
  check(`2. the based Hauler stays at its Depot (${r.atDepot} of ${r.based})`, r.based === 1 && r.atDepot === 1, r);
  const r2 = run(mk(), `${FIELD(1, 0)} ${TRACK} return { h: hashState() };`);
  check('4. same game twice: same hash', r2.h === r.h, { a: r.h, b: r2.h });
}
{
  const r = run(mk(), `
    ${FIELD(1, 1)}
    ${TRACK}
    return { made, truckRuns, hlRuns, alloyIn };
  `);
  check(`3. with a Hauler at home too, the Hauler serves the Smelter`, r.hlRuns === 1 && r.made + r.alloyIn >= 6, r);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

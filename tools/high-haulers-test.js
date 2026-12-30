// A far factory set to High gets Haulers as well as Freight Trucks once it runs low (`urgent` in dispatch, js/sim.js; Dec 24 2026).
// With a truck about, one Hauler on its way with 2 Ore used to keep all the others off a far Smelter that stood waiting.
//  1. A Smelter 40 tiles out that shares one truck with three more far factories: on High it makes at least a fifth more Alloy.
//  2. Three far Smelters on High make more, and the factories beside the Command Base keep three quarters of what they made
//     (half the Haulers go at most: without that limit they made half).
//  3. A Reactor's box holds 3 Uranium, full after one Hauler: that far, on High, its Uranium still comes by the truckload.
//  4. Titanium on: a Plate Mill's box of 4 Titanium and a Machine Shop's take two Haulers, so that far, on High, they make more.
// Run: node tools/high-haulers-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'titanium', 'plate', 'parts', 'juggernaut', 'missions', 'orders'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// A flat strip of the colony's own land with one straight road, everything in store at the Command Base.
const play = (plants, minutes = 8, titanium = false) => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source, c);
  return JSON.parse(vm.runInContext(`JSON.stringify((() => {
    newGame({ seed: 5, mode: 'colony', size: 3, rough: 0, rich: 2, events: false, murmur: 'off' });
    for (const P of S.players) P.aiT = 1e9;
    const L0 = getE(S.players[0].lander), E = S.elev[tIdx(L0.x, L0.y)];
    const X0 = Math.max(1, L0.x - 8), X1 = Math.min(S.W - 2, L0.x + 8), Y1 = L0.y + 2, Y0 = L0.y - 46;
    for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) {
      const t = tIdx(i, j);
      if (i >= X0 && i <= X1 && j >= Y0 && j <= Y1) {
        if (S.bAt[t]) { const b = getE(S.bAt[t]); if (b && b !== L0) destroyBuilding(b, false, true); }
        S.terrain[t] = T_GROUND; S.elev[t] = E; S.res[t] = 0; S.road[t] = 0; S.ramp[t] = 0; S.owner[t] = 0;
      } else if (i === X0 - 1 || i === X1 + 1 || j === Y0 - 1 || j === Y1 + 1) S.elev[t] = E + 3;
    }
    for (const u of S.bots) if (u.owner === 0) u.dead = true;
    S.bots = S.bots.filter((u) => !u.dead);
    for (const b of S.buildings) if (b.owner === 0 && b !== L0 && !b.dead) destroyBuilding(b, false, true);
    S.players[0].wf = null; S.nuke = 1;
    for (let j = L0.y - 42; j <= L0.y + 1; j++) setRoad(L0.x + 1, j, true, 0);
    S.roadVer = (S.roadVer || 0) + 1; computeZones();
    L0.stock = { ore: 300, fiber: 300, alloy: 300, chip: 100, cement: 200, stone: 200, fuel: 100, uranium: 60, crystal: 100 };
    if (${titanium}) { S.settings.advanced = true; S.players[0].mpOff = 1; L0.stock.titanium = 300; } // (every building keeps its Worker)
    const chargers = [1, -20, -38].map((j) => addBuilding(0, 'charger', L0.x + 2, L0.y + j, true));
    const bot = (type, x, y) => { const u = addBot(0, type, x, y); u.x = x + 0.5; u.y = y + 0.5; u.bat = 100; return u; };
    bot('worker', L0.x, L0.y - 1);
    for (let k = 0; k < 6; k++) bot('hauler', L0.x + 1, L0.y);
    bot('truck', L0.x + 1, L0.y - 1);
    const bs = ${JSON.stringify(plants)}.map(([type, dy, prio]) => {
      const b = addBuilding(0, type, L0.x + 2, L0.y + dy, true);
      if (prio) b.prio = prio;
      b.limit = -1; bot('worker', b.x, b.y);
      return b;
    });
    const out = { made: bs.map(() => 0), big: 0 };
    let was = null;
    for (let k = 0; k < 30 * 60 * ${minutes}; k++) {
      simStep(SIM_STEP);
      for (const f of chargers) { f.stock.fuel = 4; f.energy = 100; }
      bs.forEach((b, i) => { for (const g in BDEFS[b.type].out) if (b.stock[g] > 0) { out.made[i] += b.stock[g]; b.stock[g] = 0; } });
      for (const u of S.bots) {
        if (u.dead || u.type !== 'truck' || u.owner !== 0 || !u.task || u.task.type !== 'haul' || u.task === was || u.task.n < 4) continue;
        const d = getE(u.task.dst);
        if (d === bs[0]) { was = u.task; out.big++; }
      }
    }
    return out;
  })())`, c));
};
const total = (r, a, z) => r.made.slice(a, z).reduce((n, m) => n + m, 0);

const far = [['smelter', -36, ''], ['smelter', -34, ''], ['fab', -32, '']];
const normal = play([['smelter', -40, ''], ...far]), high = play([['smelter', -40, 'high'], ...far]);
check('a far Smelter on High makes at least a fifth more Alloy', normal.made[0] > 0 && high.made[0] >= 1.2 * normal.made[0], { normal, high });
const three = (prio) => play([['smelter', -40, prio], ['smelter', -37, prio], ['smelter', -34, prio], ['kiln', -3, ''], ['fab', -5, ''], ['fab', -7, '']]);
const n3 = three(''), h3 = three('high');
check('three far Smelters on High make more Alloy', total(h3, 0, 3) > 1.05 * total(n3, 0, 3), { n3, h3 });
check('the factories by the Command Base keep three quarters of their output', total(h3, 3) >= 0.75 * total(n3, 3), { n3, h3 });
const reactor = play([['reactor', -40, 'high'], ['smelter', -36, ''], ['smelter', -34, '']]);
check('a far Reactor on High still gets its Uranium by the truckload', reactor.big >= 2 && reactor.made[0] > 0, reactor);
const ti = (type, prio) => play([[type, -40, prio], ...far], 10, true).made[0], plate = ['', 'high'].map((h) => ti('platemill', h)), parts = ['', 'high'].map((h) => ti('machineshop', h));
check('a far Plate Mill and a far Machine Shop on High make more', plate[0] > 0 && plate[1] > plate[0] && parts[0] > 0 && parts[1] > parts[0], { plate, parts });
console.log(JSON.stringify({ normal, high, n3, h3, reactor, plate, parts }));
console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);

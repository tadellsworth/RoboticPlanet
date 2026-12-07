// Headless checks for the Trains panel's orders (Shift+U; ORDERS.trains, the owner's ask of Dec 6 2026): one order
// for several Freight Trains at once, run train by train through each train's own panel order, with the real game code
// on a flat strip with a line between two Rail Stations and five trains parked in the west one.
//  1. Several at once: storage for three Streamliner refits, five trains ticked, one of them armored: four take it,
//     paid train by train (18 Alloy, 18 Chips; the fifth goes on order owed its goods), the armored one refuses in its
//     own panel's words (remove its armor first).
//  2. The same as the single orders: the same trains given trainStream one by one end on the same hash.
//  3. Checking changes nothing: trainActWhy (the panel's faded buttons and counts) for every train and action leaves
//     the hash as it was, and says what the order would.
//  4. The yard fits them at the station; a removal for all five: three take it, two have none, half back each.
//  5. Odd input: a train twice counts once; a rival's train, a Worker and a made-up id are refused; an unknown
//     action does nothing.
//  6. Lockstep: the whole run played twice gives the same hash, and a save mid-refit loads and plays on to it.
// Run: node tools/trains-panel-test.js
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

// A flat strip held by colony 0, a 40-tile line down column 6 with a Rail Station at each end and five Freight Trains
// in the north one (Ts, oldest first; the second armored). Storage: only the Command Base's, 18 Alloy and 18 Chips
// (three Streamliner refits) and 20 Cement.
const SETUP = `const LEN = 40;
  newGame({ seed: 5, mode: 'versus', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  for (const u of S.bots) if (BOTS[u.type].rail || BOTS[u.type].tanker) u.dead = true;
  for (let j = 1; j <= 50; j++) for (let i = 1; i <= 18; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; S.road[t] = 0; }
  computeZones && computeZones();
  for (let j = 4; j <= 3 + LEN; j++) setRail(tIdx(6, j), true, 0);
  const A = addBuilding(0, 'station', 6, 3, true), B = addBuilding(0, 'station', 6, 4 + LEN, true);
  const Ts = [];
  for (let k = 0; k < 5; k++) { const T = addBot(0, 'freight', A.x, A.y + 1); T.bat = 100; enterBuilding(T, A); Ts.push(T); }
  Ts[1].armored = 1; Ts[1].maxHp += TRAIN_ARMOR.hp; Ts[1].hp = Ts[1].maxHp;
  for (const b of S.buildings) if (b.owner === 0 && b.stock) for (const g of ['alloy', 'chip', 'cement']) b.stock[g] = 0;
  const L = getE(S.players[0].lander); L.stock.alloy = 18; L.stock.chip = 18; L.stock.cement = 20;
  const step = (secs) => { for (let k = 0; k < Math.round(secs * 30); k++) simStep(SIM_STEP); };
  const ids = Ts.map((u) => u.id);
  Object.assign(globalThis, { A, B, Ts, L, step, ids });
`;

// ---- 1. Several at once
const BULK = `${SETUP}
  const g0 = playerGoods(0), r = applyOrder(0, 'trains', [ids, 'stream', '']), g1 = playerGoods(0);
`;
{
  const r = run(mk(), `${BULK}
    return { r, paid: [g0.alloy - g1.alloy, g0.chip - g1.chip], orders: Ts.map((u) => !!u.streamOrder), owe: Ts.map((u) => u.streamOrder && u.streamOrder.owe ? costText(u.streamOrder.owe) : ''), ids, stat: S.players[0].stats.trainsAll || 0 };
  `);
  const why = new Map(r.r.why);
  check(`several at once: 4 of 5 take the Streamliner refit (${r.r.n}), paid train by train: 18 Alloy and 18 Chips`, r.r.n === 4 && r.paid[0] === 18 && r.paid[1] === 18 && JSON.stringify(r.orders) === '[true,false,true,true,true]', r);
  check(`several at once: the armored one refuses in its own panel's words ("${why.get(r.ids[1])}")`, /remove its armor first/.test(why.get(r.ids[1]) || '') && !/take .* off/.test(why.get(r.ids[1]) || ''), r.r.why);
  check(`several at once: the one storage ran out for goes on order, owed ${r.owe[4]}`, !why.has(r.ids[4]) && r.r.why.length === 1 && r.owe[4] && /6 Alloy/.test(r.owe[4]) && r.owe.slice(0, 4).every((w) => !w), r);
  check('several at once: the order counts for the Trains panel goal (stats.trainsAll)', r.stat === 1, r);
}

// ---- 2. The same as the single orders
{
  const bulk = run(mk(), `${BULK} step(20); return { h: hashState() };`);
  const one = run(mk(), `${SETUP} const why = ids.map((id) => applyOrder(0, 'trainStream', [id])); S.players[0].stats.trainsAll = 1; step(20); return { h: hashState(), why };`);
  check('same as the single orders: trainStream given to each train in turn ends on the same hash', bulk.h === one.h, { bulk: bulk.h, one: one.h, why: one.why });
}

// ---- 3. Checking changes nothing
{
  const r = run(mk(), `${SETUP}
    const h0 = hashState(), acts = [['stream', ''], ['armor', ''], ['car', 'troop'], ['car', 'tank'], ['strip', 'stream'], ['strip', 'armor'], ['strip', 'troop'], ['strip', 'tank']];
    const dry = Ts.map((u) => acts.map(([w, k]) => trainActWhy(0, u, w, k)));
    const h1 = hashState(), g = playerGoods(0);
    const real = applyOrder(0, 'trains', [[ids[1]], 'stream', '']).why[0][1], strip = applyOrder(0, 'trains', [[ids[0]], 'strip', 'armor']).why[0][1];
    return { same: h0 === h1, alloy: g.alloy, dry, real, strip };
  `);
  check('checking changes nothing: trainActWhy for every train and action leaves the hash and storage as they were', r.same && r.alloy === 18, r);
  check('checking says what the order says: the armored train\'s refit, a removal of armor it hasn\'t got', r.dry[1][0] === r.real && r.dry[0][5] === r.strip && r.dry[0][0] === '' && r.dry[1][5] === '', r);
}

// ---- 3b. A greyed-out button's reason: a train with both cars can't be a Streamliner, and says why (the line shown
// under the button on its panel and in the Trains panel is trainActWhy: the order's own refusal, nothing paid).
{
  const r = run(mk(), `${SETUP}
    Ts[0].cars = { troop: 1, tank: 1 };
    const g0 = playerGoods(0), dry = { stream: trainActWhy(0, Ts[0], 'stream'), armor: trainActWhy(0, Ts[1], 'armor'), car: trainActWhy(0, Ts[0], 'car', 'troop'), tank: trainActWhy(0, Ts[2], 'car', 'tank') };
    const g1 = playerGoods(0);
    const real = { stream: applyOrder(0, 'trainStream', [ids[0]]), armor: applyOrder(0, 'trainArmor', [ids[1]]), car: applyOrder(0, 'trainCar', [ids[0], 'troop']) };
    return { dry, real, same: g0.alloy === g1.alloy && g0.cement === g1.cement, paid: 20 - playerGoods(0).cement };
  `);
  check(`a greyed-out reason: with both cars, no Streamliner ("${r.dry.stream}")`, r.dry.stream === r.real.stream && /^Remove one of its cars first: a Streamliner takes one car at most\.$/.test(r.dry.stream), r);
  check('a greyed-out reason: armor and car refusals are the orders\' own words; checking pays nothing, an allowed car checks blank', r.dry.armor === r.real.armor && r.dry.car === r.real.car && r.dry.armor !== '' && r.dry.car !== '' && r.dry.tank === '' && r.same && r.paid === 0, r);
  check('a greyed-out reason: no refusal says "take ... off"', Object.values(r.dry).concat(Object.values(r.real)).every((w) => !/take .*off|taking .*off/i.test(w)), r);
}

// ---- 4. Fitted at the station, then removed for all five
{
  const r = run(mk(), `${BULK}
    step(14);
    const fitted = Ts.map((u) => !!u.stream), carry = Ts.map((u) => botCarry(u));
    const h0 = playerGoods(0), off = applyOrder(0, 'trains', [ids, 'strip', 'stream']), strip = Ts.map((u) => !!u.strip);
    step(10);
    const h1 = playerGoods(0);
    return { o4: !!Ts[4].streamOrder, fitted, carry, off, strip, after: Ts.map((u) => !!u.stream), back: [h1.alloy - h0.alloy, h1.chip - h0.chip], carry2: Ts.map((u) => botCarry(u)) };
  `);
  check(`fitted: the yard refits the three paid for at the station (${r.carry.join(', ')} goods); the one owed goods isn't`, JSON.stringify(r.fitted) === '[true,false,true,true,false]' && r.carry[0] === 28 && r.carry[1] === 56 && r.carry[4] === 56, r);
  check(`removed: a removal for all five, 3 take it, the order still owed is called off, 1 has none (${(r.off.why[0] || [])[1]})`, r.off.n === 4 && r.off.why.length === 1 && r.off.why.every(([, w]) => w === 'It has no such upgrade.') && JSON.stringify(r.strip) === '[true,false,true,true,false]' && !r.o4, r);
  check(`removed: at the station, half back for each (${r.back.join(' Alloy, ')} Chips), four wagons again`, !r.after.some(Boolean) && r.back[0] === 9 && r.back[1] === 9 && r.carry2.every((n) => n === 56), r);
}

// ---- 5. Odd input
{
  const r = run(mk(), `${SETUP}
    L.stock.cement = 40; L.stock.alloy = 40;
    const foe = addBot(1, 'freight', B.x, B.y - 1), w = S.bots.find((u) => !u.dead && u.owner === 0 && u.type === 'worker');
    const twice = applyOrder(0, 'trains', [[ids[0], ids[0], foe.id, w.id, 999999], 'car', 'tank']);
    const none = applyOrder(0, 'trains', [ids, 'paint', '']), bad = applyOrder(0, 'trains', ['x', 'stream', '']), car = applyOrder(0, 'trains', [[ids[2]], 'car', 'caboose']);
    return { twice, cars: Ts.map((u) => !!u.carOrder), foeOrder: !!foe.carOrder, none, bad, car, cement: playerGoods(0).cement };
  `);
  check('odd input: a train listed twice is ordered once (4 Cement paid); a rival\'s train, a Worker and a made-up id are refused', r.twice.n === 1 && r.twice.why.length === 3 && r.twice.why.every(([, w]) => w === 'That train is gone.') && !r.foeOrder && r.cement === 36 && JSON.stringify(r.cars) === '[true,false,false,false,false]', r);
  check('odd input: an unknown action or a list that isn\'t one does nothing; an unknown car is refused', r.none.n === 0 && !r.none.why.length && r.bad.n === 0 && r.car.why[0][1] === 'No such car.', r);
}

// ---- 6. Lockstep and saves
{
  const mid = `${BULK} applyOrder(0, 'trainStrip', [ids[4], 'stream']); L.stock.alloy = (L.stock.alloy || 0) + 30; L.stock.chip = (L.stock.chip || 0) + 20; L.stock.crystal = (L.stock.crystal || 0) + 9; applyOrder(0, 'trains', [ids, 'armor', '']); step(6);`;
  const a = run(mk(), `${mid} const save = serializeGame(); step(20); return { h: hashState(), save, armored: Ts.map((u) => !!u.armored) };`);
  const twin = run(mk(), `${mid} step(20); return { h: hashState() };`);
  check(`lockstep: the run played twice gives the same hash (armored: ${a.armored.join(', ')})`, a.h === twin.h && JSON.stringify(a.armored) === '[false,true,false,false,true]', { a: a.h, twin: twin.h, armored: a.armored });
  const b = run(mk(), `newGame({ seed: 1, mode: 'colony', size: 0 }); deserializeGame(${JSON.stringify(a.save)});
    for (let k = 0; k < 20 * 30; k++) simStep(SIM_STEP); return { h: hashState() };`);
  check('saves: saved mid-refit and loaded, it plays on to the same hash', a.h === b.h, { a: a.h, b: b.h });
}

console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

// Headless checks for train upgrades ordered before the goods are there (the owner, Dec 7 2026): an upgrade with
// storage short of its cost goes on order anyway; what storage has goes in at once and the rest is owed, paid as goods
// come in (settlePlans, kind 'u'); the train keeps working until it's paid for, then the yard fits it.
//  1. Ordered with empty storage: on order, all of it owed, nothing paid, the train doesn't head for the yard.
//  2. Part of it there: that part paid at once, the rest owed.
//  3. Goods come in: paid in turn, then fitted at the Rail Station as before.
//  4. A plan older than the order is paid first (a good it waits for isn't spent on the train).
//  5. Called off before it's fitted: everything paid goes back to storage, the queue entry goes.
//  6. Lockstep and saves: played twice gives the same hash; saved while owed, loaded, plays on to it.
// Run: node tools/train-upgrade-owe-test.js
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

// A flat strip, a 40-tile line with a Rail Station at each end, one Freight Train in the north one. No Alloy, Chips or
// Crystal anywhere in storage.
const SETUP = `const LEN = 40;
  newGame({ seed: 5, mode: 'versus', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  for (const u of S.bots) if (BOTS[u.type].rail || BOTS[u.type].tanker) u.dead = true;
  for (let j = 1; j <= 50; j++) for (let i = 1; i <= 18; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; S.road[t] = 0; }
  computeZones && computeZones();
  for (let j = 4; j <= 3 + LEN; j++) setRail(tIdx(6, j), true, 0);
  const A = addBuilding(0, 'station', 6, 3, true), B = addBuilding(0, 'station', 6, 4 + LEN, true);
  const T = addBot(0, 'freight', A.x, A.y + 1); T.bat = 100; enterBuilding(T, A);
  for (const b of S.buildings) if (b.owner === 0 && b.stock) for (const g of ['alloy', 'chip', 'crystal', 'cement']) b.stock[g] = 0;
  const L = getE(S.players[0].lander);
  const step = (secs) => { for (let k = 0; k < Math.round(secs * 30); k++) simStep(SIM_STEP); };
  const g = (k) => playerGoods(0)[k] || 0;
  Object.assign(globalThis, { A, B, T, L, step, g });
`;

// ---- 1. Ordered with empty storage
{
  const r = run(mk(), `${SETUP}
    const dry = trainActWhy(0, T, 'armor'), why = applyOrder(0, 'trainArmor', [T.id]);
    const q = S.planQ.filter((it) => it[0] === 'u').length;
    step(3);
    return { dry, why, owe: T.armorOrder && T.armorOrder.owe, q, refit: trainRefit(T), armored: !!T.armored, waits: plansWaiting(0).trainUps || 0 };
  `);
  check('empty storage: the order is taken (no "Not enough in storage")', r.dry === '' && r.why === '', r);
  check(`empty storage: all of it owed (${JSON.stringify(r.owe)}), one queue entry, counted as waiting`, r.owe && r.owe.alloy === 6 && r.owe.chip === 3 && r.owe.crystal === 3 && r.q === 1 && r.waits === 1, r);
  check('empty storage: the train is not sent to the yard while it owes goods', !r.refit && !r.armored, r);
}

// ---- 2. Part of it there
{
  const r = run(mk(), `${SETUP}
    L.stock.alloy = 4; L.stock.chip = 3;
    applyOrder(0, 'trainArmor', [T.id]);
    return { owe: T.armorOrder.owe, alloy: g('alloy'), chip: g('chip') };
  `);
  check(`part there: paid at once (4 Alloy, 3 Chips), the rest owed (${JSON.stringify(r.owe)})`, r.alloy === 0 && r.chip === 0 && r.owe.alloy === 2 && !r.owe.chip && r.owe.crystal === 3, r);
}

// ---- 3. Goods come in: paid, then fitted
{
  const r = run(mk(), `${SETUP}
    applyOrder(0, 'trainCar', [T.id, 'troop']);
    step(2);
    const before = { owe: !!T.carOrder.owe, refit: trainRefit(T) };
    L.stock.alloy = 10; L.stock.chip = 10;
    step(2);
    const paid = { owe: T.carOrder ? T.carOrder.owe || null : 'gone', alloy: g('alloy'), chip: g('chip'), q: S.planQ.filter((it) => it[0] === 'u').length };
    step(20);
    return { before, paid, cars: T.cars || null };
  `);
  check('goods come in: owed while storage is empty', r.before.owe && !r.before.refit, r);
  check(`goods come in: paid within 2s (${r.paid.alloy} Alloy, ${r.paid.chip} Chips left), off the queue`, r.paid.owe === null && r.paid.alloy === 4 && r.paid.chip === 6 && r.paid.q === 0, r);
  check('goods come in: the yard couples the Troop Car on as before', r.cars && r.cars.troop === 1, r);
}

// ---- 4. An older plan is paid first
{
  const r = run(mk(), `${SETUP}
    L.stock.cement = 0;
    // A Tank Car (Alloy and Cement) after a wall site waiting for Cement: the Cement goes to the older plan first.
    const site = addBuilding(0, 'wall', 12, 20, false); queuePlan('b', site.id, 0);
    applyOrder(0, 'trainCar', [T.id, 'tank']);
    L.stock.alloy = 10; L.stock.cement = 1;
    step(2);
    return { owe: T.carOrder.owe, siteHas: site.stock.cement || 0, need: (BDEFS.wall.cost.cement || 0) };
  `);
  check(`older plan first: the wall site gets the Cement (${r.siteHas}), the car still owes it (${JSON.stringify(r.owe)})`, r.siteHas === 1 && r.owe && r.owe.cement === 4 && !r.owe.alloy, r);
}

// ---- 5. Called off
{
  const r = run(mk(), `${SETUP}
    L.stock.alloy = 4; L.stock.chip = 2;
    applyOrder(0, 'trainStream', [T.id]);
    const owe = { ...T.streamOrder.owe }, dry = trainActWhy(0, T, 'strip', 'stream');
    const why = applyOrder(0, 'trainStrip', [T.id, 'stream']);
    step(2);
    return { owe, dry, why, order: !!T.streamOrder, stream: !!T.stream, alloy: g('alloy'), chip: g('chip'), q: S.planQ.filter((it) => it[0] === 'u').length };
  `);
  check(`called off: allowed (owed ${JSON.stringify(r.owe)}), the order goes, nothing fitted`, r.dry === '' && r.why === '' && !r.order && !r.stream, r);
  check(`called off: all that was paid back (${r.alloy} Alloy, ${r.chip} Chips), off the queue`, r.alloy === 4 && r.chip === 2 && r.q === 0, r);
}

// ---- 6. Lockstep and saves
{
  const mid = `${SETUP} L.stock.alloy = 3; applyOrder(0, 'trainArmor', [T.id]); step(3);`;
  const a = run(mk(), `${mid} const save = serializeGame(); L.stock.alloy = 9; L.stock.chip = 9; L.stock.crystal = 9; step(25); return { h: hashState(), save, armored: !!T.armored };`);
  const twin = run(mk(), `${mid} L.stock.alloy = 9; L.stock.chip = 9; L.stock.crystal = 9; step(25); return { h: hashState() };`);
  check(`lockstep: played twice, the same hash (armored: ${a.armored})`, a.h === twin.h && a.armored, { a: a.h, twin: twin.h });
  const b = run(mk(), `newGame({ seed: 1, mode: 'colony', size: 0 }); deserializeGame(${JSON.stringify(a.save)});
    const T = S.bots.find((u) => !u.dead && u.owner === 0 && BOTS[u.type].rail), L = getE(S.players[0].lander);
    const owed = T.armorOrder && T.armorOrder.owe ? { ...T.armorOrder.owe } : null;
    L.stock.alloy = 9; L.stock.chip = 9; L.stock.crystal = 9;
    for (let k = 0; k < 25 * 30; k++) simStep(SIM_STEP); return { h: hashState(), owed };`);
  check(`saves: saved while owed (${JSON.stringify(b.owed)}), loaded, plays on to the same hash`, a.h === b.h && b.owed && b.owed.alloy === 3, { a: a.h, b: b.h, owed: b.owed });
}

console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

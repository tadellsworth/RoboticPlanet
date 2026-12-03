// Containers, phase 1 (CONTAINER in defs.js; docs/containers-design.md): yards on Depots, Rail Stations and the Command
// Base, boxes of 8 goods of one kind, handling time for Freight Trucks, Road Trains and Freight Trains. With the real
// game code on a flat strip, two stores 50 tiles apart joined by asphalt or track:
//  1. The yard: refused on a building that can't take one and when storage is short; paid from storage at once, working
//     CONTAINER.build s later; one to a building.
//  2. Boxes: a load from a yard goes in boxes of one good (the last a part box), as many as the vehicle takes (Freight
//     Truck 1, Road Train 4 = 32 goods, Freight Train 7; Cargo tech 1, 5, 8); a mixed load leaves out a kind with no box.
//  3. Handling: loose goods take CONTAINER.loose s a good at each end, boxes CONTAINER.lift s each at a yard, boxes at an
//     end with no yard are unpacked at the loose rate; Haulers stay instant.
//  4. The win: a Freight Train and a Road Train shuttling between two yards turn round about 2-3 times faster at each
//     end than between two plain ends, and carry more a minute; one yard alone gives part of it; no yard still works.
//  5. Lockstep: a save made while a train is loading boxes loads and plays on to the same hash; two runs of the same
//     game hash the same; a save with no container fields (an older save) loads and plays.
// Run: node tools/containers-test.js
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

// A strip of flat ground down the map's west edge, colony 0's: store A at the top, store B `D` tiles south, joined by
// asphalt ('road') or track ('rail'); one vehicle of type `veh` in A. A keeps 400 Alloy; B asks for 60 (a supply order)
// and whatever reaches B is taken away at once, so the vehicle shuttles flat out. Yards on A and/or B as asked.
const LINE = (mode, veh, ya, yb, D = 50) => `
  newGame({ seed: 5, mode: 'colony', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
  const L0 = getE(S.players[0].lander), E = S.elev[tIdx(L0.x, L0.y)];
  for (const u of S.bots) if (u.owner === 0) u.dead = true;
  S.bots = S.bots.filter((u) => !u.dead);
  const x = 3, Y0 = 3, Y1 = Y0 + ${D};
  for (let j = Y0 - 2; j <= Y1 + 2; j++) for (let i = x - 2; i <= x + 3; i++) {
    const t = tIdx(i, j);
    if (S.bAt[t]) { const b = getE(S.bAt[t]); if (b && b !== L0) destroyBuilding(b, false, true); }
    S.terrain[t] = T_GROUND; S.elev[t] = E; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; S.road[t] = 0;
  }
  const rail = '${mode}' === 'rail', kind = rail ? 'station' : 'depot';
  for (let j = Y0; j <= Y1; j++) { const t = tIdx(x, j); if (rail) setRail(t, true, 0); else { S.road[t] = 1; S.pave[t] = 2; } }
  const A = addBuilding(0, kind, x + 1, Y0, true), B = addBuilding(0, kind, x + 1, Y1, true);
  const V = addBot(0, '${veh}', A.x, A.y); V.bat = 100; enterBuilding(V, A);
  computeZones();
  if (${ya ? 1 : 0}) { A.cy = 1; A.cyAt = 0; }
  if (${yb ? 1 : 0}) { B.cy = 1; B.cyAt = 0; }
  A.stock.alloy = 400; B.keep = { alloy: 60 };
  const M = { got: 0, trips: 0, hold: { src: [], dst: [] }, cur: null };
  const step = () => {
    simStep(SIM_STEP);
    A.stock.alloy = 400;
    for (const f of S.bots) if (f.owner === 0) { f.bat = 100; f.fuel = 100; }
    const b = Math.floor(B.stock.alloy || 0); if (b > 0) { M.got += b; M.trips++; } B.stock.alloy = 0;
    // Each stop's handling time: from when it starts (task.hT set) to when it ends.
    const t = V.task, h = t && t.hT !== undefined ? t.hAt : null;
    if (h && !M.cur) M.cur = { at: h, t0: S.time };
    if (M.cur && h !== M.cur.at) { M.hold[M.cur.at].push(S.time - M.cur.t0); M.cur = h ? { at: h, t0: S.time } : null; }
  };
  const steps = (s, until) => { for (let k = 0; k < Math.round(s * 30); k++) { step(); if (until && until()) return true; } return false; };
  Object.assign(globalThis, { A, B, V, M, step, steps });
`;
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

// ---- 1. The yard order.
{
  const r = run(mk(), `
    ${LINE('road', 'truck', false, false)}
    const H = addBuilding(0, 'harvester', 8, 10, true);
    const out = {};
    out.harvester = applyOrder(0, 'yardAdd', [H.id]);
    for (const b of S.buildings) if (b.owner === 0 && !b.dead) { b.stock.cement = 0; b.stock.alloy = 0; }
    out.short = applyOrder(0, 'yardAdd', [B.id]);
    A.stock.cement = 10; A.stock.alloy = 5;
    const before = playerGoods(0);
    out.ok = applyOrder(0, 'yardAdd', [B.id]);
    const after = playerGoods(0);
    out.paid = { cement: before.cement - after.cement, alloy: before.alloy - after.alloy };
    out.again = applyOrder(0, 'yardAdd', [B.id]);
    out.onAtOnce = yardOn(B);
    S.time += CONTAINER.build - 1; out.onEarly = yardOn(B);
    S.time += 1.01; out.onLater = yardOn(B);
    A.stock.cement = 10; A.stock.alloy = 5;
    out.lander = applyOrder(0, 'yardAdd', [S.players[0].lander]);
    out.rival = applyOrder(1, 'yardAdd', [A.id]);
    return out;
  `);
  check('1. yard: refused on a Harvester, on a rival\'s building and when short; costs 4 Cement and 3 Alloy from storage; working after CONTAINER.build s; one to a building; the Command Base takes one',
    /Only a Depot/.test(r.harvester) && /Not enough/.test(r.short) && r.ok === '' && r.paid.cement === 4 && r.paid.alloy === 3 && /already/.test(r.again) &&
    !r.onAtOnce && !r.onEarly && r.onLater && r.lander === '' && r.rival !== '', r);
}

// ---- 2. Boxes: capacity, part boxes, one good to a box.
{
  const r = run(mk(), `
    ${LINE('road', 'roadtrain', true, true)}
    const out = { slots: {}, cargo: {} };
    for (const t of ['truck', 'roadtrain', 'freight']) { const u = addBot(0, t, A.x, A.y); out.slots[t] = boxSlots(u); u.dead = true; }
    S.players[0].tech = Object.assign({}, S.players[0].tech, { cargo: 1 });
    for (const t of ['truck', 'roadtrain', 'freight']) { const u = addBot(0, t, A.x, A.y); out.cargo[t] = boxSlots(u); u.dead = true; }
    S.players[0].tech = Object.assign({}, S.players[0].tech); delete S.players[0].tech.cargo;
    S.bots = S.bots.filter((u) => !u.dead);
    delete B.keep;
    // A mixed load of five goods, 6 of each, from a yard: four boxes, so one kind stays behind.
    Object.assign(A.stock, { cement: 50, stone: 50, fiber: 50, chip: 50 });
    assignHaul(V, A, B, 'alloy', 6, { cement: 6, stone: 6, fiber: 6, chip: 6 });
    out.mixKinds = 1 + Object.keys(V.task.mix || {}).length; out.boxedTask = V.task.box;
    // A 13 Alloy load: a full box and a part box.
    assignHaul(V, A, B, 'alloy', 13);
    steps(10, () => V.task && V.task.hT !== undefined);
    out.bx13 = V.bx; out.n13 = V.carryN;
    // A full load: 32 (four boxes) from a yard.
    assignHaul(V, A, B, 'alloy', 40);
    out.full = V.task.n;
    // And loose, from a store with no yard: 30.
    A.cy = 0;
    assignHaul(V, A, B, 'alloy', 40);
    out.loose = V.task.n; out.looseBox = V.task.box || 0;
    return out;
  `);
  check('2a. boxes a vehicle takes: Freight Truck 1, Road Train 4, Freight Train 7; with the Cargo tech 1, 5, 8',
    r.slots.truck === 1 && r.slots.roadtrain === 4 && r.slots.freight === 7 && r.cargo.truck === 1 && r.cargo.roadtrain === 5 && r.cargo.freight === 8, r);
  check('2b. one good to a box: a Road Train\'s mixed load of five kinds from a yard takes four', r.mixKinds === 4 && r.boxedTask === 1, r);
  check('2c. 13 of a good is a full box and a part box; a Road Train from a yard takes 32 (four boxes), loose 30', r.bx13 === 2 && r.n13 === 13 && r.full === 32 && r.loose === 30 && r.looseBox === 0, r);
}

// ---- 3. Handling times at each end; Haulers instant.
const hold = (mode, veh, ya, yb) => run(mk(), `
  ${LINE(mode, veh, ya, yb)}
  steps(200);
  return { src: M.hold.src.slice(1), dst: M.hold.dst.slice(1), n: M.got / Math.max(1, M.trips) };
`);
{
  const C = run(mk(), 'return CONTAINER;');
  const ft00 = hold('rail', 'freight', false, false), ft11 = hold('rail', 'freight', true, true), ft10 = hold('rail', 'freight', true, false);
  const near = (a, b) => Math.abs(a - b) < 0.1;
  check(`3a. a Freight Train loose: ${(56 * C.loose).toFixed(2)} s to load and to unload 56 goods`, near(avg(ft00.src), 56 * C.loose) && near(avg(ft00.dst), 56 * C.loose), { src: avg(ft00.src), dst: avg(ft00.dst) });
  check(`3b. between yards: 7 boxes craned on and off, ${(7 * C.lift).toFixed(2)} s each end`, near(avg(ft11.src), 7 * C.lift) && near(avg(ft11.dst), 7 * C.lift), { src: avg(ft11.src), dst: avg(ft11.dst) });
  check('3c. boxes to an end with no yard: craned on, unpacked by hand at the loose rate', near(avg(ft10.src), 7 * C.lift) && near(avg(ft10.dst), 56 * C.loose), { src: avg(ft10.src), dst: avg(ft10.dst) });
  const h = run(mk(), `
    ${LINE('road', 'hauler', true, true, 12)}
    let held = false;
    steps(60, () => { if (V.task && V.task.hT !== undefined) held = true; return false; });
    return { held, got: M.got };
  `);
  check('3d. Haulers stay instant, even at a yard', !h.held && h.got > 0, h);
}

// ---- 4. The win: turnaround and goods a minute, both ends, one end, none.
const shuttle = (mode, veh, ya, yb) => run(mk(), `
  ${LINE(mode, veh, ya, yb)}
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  steps(60); M.got = 0; M.trips = 0; M.hold = { src: [], dst: [] }; const t0 = S.time;
  steps(600);
  const m = (S.time - t0) / 60;
  return { gpm: +(M.got / m).toFixed(1), turn: +(avg(M.hold.src) + avg(M.hold.dst)).toFixed(2), round: +((S.time - t0) / Math.max(1, M.trips)).toFixed(1) };
`);
for (const [mode, veh, name] of [['rail', 'freight', 'Freight Train'], ['road', 'roadtrain', 'Road Train']]) {
  const s00 = shuttle(mode, veh, false, false), s10 = shuttle(mode, veh, true, false), s01 = shuttle(mode, veh, false, true), s11 = shuttle(mode, veh, true, true);
  const ratio = s00.turn / s11.turn;
  console.log(`     ${name}, 50 tiles: plain ${JSON.stringify(s00)}, yard at the pickup ${JSON.stringify(s10)}, at the drop ${JSON.stringify(s01)}, both ${JSON.stringify(s11)}; turnaround ${ratio.toFixed(2)}x`);
  check(`4. ${name}: two yards turn it round 2-3x faster than two plain ends and carry more a minute; one yard gives part of it; none still runs`,
    ratio >= 2 && ratio <= 3.2 && s11.gpm > s00.gpm && s10.gpm >= s00.gpm && s01.gpm >= s00.gpm && s11.gpm >= Math.max(s10.gpm, s01.gpm) && s00.gpm > 0, { s00, s10, s01, s11, ratio });
}

// ---- 5. Lockstep: a save mid-load, a twin run, an older save.
{
  const r = run(mk(), `
    ${LINE('rail', 'freight', true, true)}
    steps(120, () => V.task && V.task.hT !== undefined && V.task.hAt === 'src');
    const mid = { hT: V.task.hT, bx: V.bx };
    const saved = serializeGame();
    deserializeGame(saved);
    const V2 = S.bots.find((u) => u.type === 'freight');
    return { mid, back: { hT: V2.task && V2.task.hT, bx: V2.bx }, save: saved };
  `);
  // The save, loaded in fresh games and played on bare for a minute: the same hash each time, and through a second save.
  const twin = (save, resave) => { const k = mk(); k.SAVE = save; return run(k, `deserializeGame(SAVE); ${resave ? 'deserializeGame(serializeGame());' : ''} for (let i = 0; i < 1800; i++) simStep(SIM_STEP); return hashState() >>> 0;`); };
  const h1 = twin(r.save), h2 = twin(r.save), h3 = twin(r.save, true);
  delete r.save;
  // ...and the same as the game played straight on from that moment.
  const st = run(mk(), `
    ${LINE('rail', 'freight', true, true)}
    steps(120, () => V.task && V.task.hT !== undefined && V.task.hAt === 'src');
    const save = serializeGame();
    for (let i = 0; i < 1800; i++) simStep(SIM_STEP);
    return { save, h: hashState() >>> 0 };
  `);
  const h0 = st.h, h4 = twin(st.save);
  check('5a. a save made while a Freight Train is craning boxes on keeps its boxes and its time left', r.back.bx === r.mid.bx && r.back.hT === r.mid.hT && r.mid.bx === 7, r);
  check('5b. that save loads and plays on to the same hash as the game played straight on, twice over, and through a second save', h1 === h2 && h1 === h3 && h0 === h4, { h0, h4, h1, h2, h3 });
  const twins = [mk(), mk()].map((k) => run(k, `${LINE('road', 'roadtrain', true, false)} steps(240); return hashState() >>> 0;`));
  check('5c. two runs of the same game with yards hash the same', twins[0] === twins[1], twins);
  // An older save: no yards, no boxes, no handling fields, a Road Train mid-trip.
  const old = run(mk(), `
    ${LINE('road', 'roadtrain', false, false)}
    steps(20, () => V.task && V.task.phase === 'toDst' && V.task.hT === undefined && !V.inside);
    const o = JSON.parse(serializeGame());
    for (const u of o.bots) { delete u.bx; if (u.task) { delete u.task.hT; delete u.task.hAt; delete u.task.box; } }
    for (const b of o.buildings) { delete b.cy; delete b.cyAt; }
    return JSON.stringify(o);
  `);
  const k4 = mk(); k4.SAVE = old;
  const o = run(k4, `deserializeGame(SAVE); const B = S.buildings.filter((b) => b.type === 'depot' && b.owner === 0).sort((a, b) => b.y - a.y)[0]; let got = 0; for (let i = 0; i < 1800; i++) { simStep(SIM_STEP); const n = Math.floor(B.stock.alloy || 0); got += n; B.stock.alloy = 0; } return { got };`);
  check('5d. an older save (no container fields) loads and its Road Train delivers', o.got > 0, o);
}

console.log(fails ? `${fails} FAILED` : 'All passed');
process.exit(fails ? 1 : 0);

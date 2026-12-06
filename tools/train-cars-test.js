// Headless checks for the Freight Train's two cars (the owner's design of Dec 1 2026; TRAIN_CARS), with the real game
// code on a flat strip with a 77-tile line between two Rail Stations:
//  1. Fitting: a car is paid for at once and fitted at a station; each takes a goods wagon's place (56, 42, 28); one of
//     each to a train.
//  2. Workers ride: a Worker sent to a site at the far end walks to the near station, rides the Troop Car and walks on,
//     and gets there well before one walking all the way; the train goes back to its runs.
//  3. The army rides: an Army Group of 24 sent to the far end boards the train by itself and gets there sooner than the
//     same group walking; with "Ride carriers" off it walks.
//  4. Safety: with an enemy gun over the far station the train is not taken; enemy warbots turning up on the line ahead
//     mid-ride: the train stops and lets them out, nobody lost.
//  5. The risk: a train destroyed with riders aboard takes them with it (counted).
//  6. The Tank Car: a far station a Tank Car serves keeps Fuel for the Fuel Station beside it, the train brings it from
//     the home station (no Tanker), and the Fuel Station is filled from it.
//  7. A loaded Tank Car blows up when destroyed (BLAST.tankcar), and a loaded Tanker beside the line goes up after it.
//  8. Saves and lockstep: a game saved mid-ride loads and plays on to the same hash; an old save with no cars loads.
//  9. The rival fits a Troop Car on its line, then a Tank Car where the far station's buildings burn Fuel.
// Run: node tools/train-cars-test.js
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

// A flat strip (columns 1..18, rows 1..83 of a Huge map) held by colony 0, a line down column 6 from row 4 to 80 with a
// Rail Station at each end, and one Freight Train (with `cars`) parked in the west one.
const STRIP = (o = {}) => `const LEN = ${o.len || 77};
  newGame({ seed: 5, mode: '${o.mode || 'versus'}', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  for (const u of S.bots) if (BOTS[u.type].rail || BOTS[u.type].tanker) u.dead = true;
  for (let j = 1; j <= 83; j++) for (let i = 1; i <= 18; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; S.road[t] = 0; }
  computeZones && computeZones();
  for (let j = 4; j <= 3 + LEN; j++) setRail(tIdx(6, j), true, 0);
  const A = addBuilding(0, 'station', 6, 3, true), B = addBuilding(0, 'station', 6, 4 + LEN, true);
  const T = addBot(0, 'freight', A.x, A.y + 1); T.bat = 100; enterBuilding(T, A);
  ${o.cars ? `T.cars = ${JSON.stringify(o.cars)};` : ''}
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { for (const u of S.bots) if (BOTS[u.type].army) u.bat = 100; simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  Object.assign(globalThis, { A, B, T, step });
`;

// ---- 1. Fitting
{
  const r = run(mk(), `${STRIP()}
    const L = getE(S.players[0].lander); L.stock.alloy += 40; L.stock.chip += 20; L.stock.cement += 20;
    const before = botCarry(T), a0 = playerGoods(0).alloy;
    const why = applyOrder(0, 'trainCar', [T.id, 'troop']);
    const paid = a0 - playerGoods(0).alloy, twice = applyOrder(0, 'trainCar', [T.id, 'tank']);
    step(13);
    const one = botCarry(T), troop = !!(T.cars && T.cars.troop);
    const why2 = applyOrder(0, 'trainCar', [T.id, 'tank']);
    step(13);
    const again = applyOrder(0, 'trainCar', [T.id, 'troop']);
    return { before, why, paid, twice, one, troop, why2, both: botCarry(T), tank: !!(T.cars && T.cars.tank), again, slots: boxSlots(T) };
  `);
  check('fitting: a Troop Car is paid at once and fitted at the station; 56 → 42 goods', r.why === '' && r.paid === 6 && r.troop && r.before === 56 && r.one === 42, r);
  check('fitting: one car on order at a time; a Tank Car too → 28 goods; one of each to a train', r.twice !== '' && r.why2 === '' && r.tank && r.both === 28 && r.again !== '', r);
}

// ---- 2. Workers ride
{
  const job = (cars) => run(mk(), `${STRIP({ cars, mode: 'colony' })}
    const s = addBuilding(0, 'depot', 10, 77, false), w = addBot(0, 'worker', 8.5, 7.5); w.bat = 100;
    goTo(w, s.x, s.y); w.task = { type: 'build', site: s.id, phase: 'go' };
    let rode = 0, t = -1, trr = 0;
    step(200, () => { if (w.trr) trr = 1; if (w.ferryWait && w.ferryWait.car) rode = 1; if (dist2(w.x, w.y, s.x + 0.5, s.y + 0.5) <= 4) { t = S.time; return true; } });
    step(3);
    return { rode, trr, t: Math.round(t), task: T.task && T.task.type, rides: (S.trides || []).length, wk: S.players[0].stats.trWk || 0 };
  `);
  const ride = job({ troop: 1 }), walk = job(null);
  check(`workers: a Worker sent to a site 70 tiles off takes the train (${ride.t} s against ${walk.t} s walking)`, ride.rode && ride.wk === 1 && ride.t > 0 && walk.t > 0 && ride.t < walk.t * 0.7, { ride, walk });
  check('workers: the ride is over once they are off; the train is free again', ride.rides === 0 && ride.task !== 'pass', ride);
}

// ---- 3. The army rides
{
  const go = (cars, walk) => run(mk(), `${STRIP({ cars })}
    const us = []; for (let k = 0; k < 24; k++) us.push(addBot(0, 'warbot', 9.5 + (k % 6), 8.5 + Math.floor(k / 6)));
    const gid = agNew(0, us.map((u) => u.id)), g = agById(gid);
    ${walk ? "applyOrder(0, 'agRide', [gid, 0]);" : ''}
    step(3);
    applyOrder(0, 'agOrder', [gid, 'defend', [[11, 76]], 6]);
    const t0 = S.time; let most = 0, t = -1;
    step(240, () => { const r = rallyById(g.flag), m = agMembers(g); if (!r || Math.abs(r.x - 11.5) > 0.6 || Math.abs(r.y - 76.5) > 0.6) return false; most = Math.max(most, m.filter((u) => u.ferryWait && u.ferryWait.car).length);
      if (m.filter((u) => !u.ferryWait && dist2(u.x, u.y, r.x, r.y) <= 36).length >= 0.9 * m.length) { t = S.time - t0; return true; } });
    return { most, t: Math.round(t), rides: S.players[0].stats.trRides || 0, army: S.players[0].stats.trArmy || 0, alive: us.filter((u) => !u.dead).length };
  `);
  const ride = go({ troop: 1 }), walk = go(null), off = go({ troop: 1 }, true);
  check(`army: a group of 24 sent 70 tiles boards the train by itself (${ride.most} aboard) and gets there sooner (${ride.t} s against ${walk.t} s)`, ride.most >= 20 && ride.t > 0 && walk.t > 0 && ride.t < walk.t * 0.85 && ride.alive === 24, { ride, walk });
  check('army: with "Ride carriers" off it walks', off.rides === 0 && off.most === 0, off);
}

// ---- 4. Safety
{
  const gun = run(mk(), `${STRIP({ cars: { troop: 1 } })}
    const tur = addBuilding(1, 'turret', 9, 80, true); tur.stock.crystal = 40; updateDanger();
    const s = addBuilding(0, 'depot', 10, 77, false), w = addBot(0, 'worker', 8.5, 7.5); w.bat = 100;
    goTo(w, s.x, s.y); w.task = { type: 'build', site: s.id, phase: 'go' };
    let rode = 0; step(20, () => { if (w.trr) rode = 1; });
    return { rode, rides: S.players[0].stats.trRides || 0 };
  `);
  check('safety: with an enemy gun over the far station, no ride is offered', gun.rode === 0 && gun.rides === 0, gun);
  const foes = run(mk(), `${STRIP({ cars: { troop: 1 } })}
    const us = []; for (let k = 0; k < 12; k++) us.push(addBot(0, 'warbot', 9.5 + (k % 6), 8.5 + Math.floor(k / 6)));
    const gid = agNew(0, us.map((u) => u.id)); step(3);
    applyOrder(0, 'agOrder', [gid, 'defend', [[11, 76]], 6]);
    let sent = 0;
    step(120, () => { if (!sent && T.task && T.task.type === 'pass' && ferryAboard(T).length && T.path && (T.pi || 0) + 16 < T.path.length) { const t = T.path[T.pi + 16]; for (let k = 0; k < 6; k++) { const v = addBot(1, 'warbot', (t % S.W) + 2.5, ((t / S.W) | 0) + 0.5); v.task = { type: 'park', x: (t % S.W) + 2, y: (t / S.W) | 0 }; } sent = S.time; }
      return sent && S.time - sent > 5; });
    const P = S.players[0].stats;
    return { sent: !!sent, short: P.trShort || 0, lost: P.trLostRiders || 0, aboard: ferryAboard(T).length, trainAlive: !T.dead };
  `);
  check('safety: enemy warbots on the line ahead mid-ride: the train stops and lets them out, nobody lost', foes.sent && foes.short >= 1 && foes.lost === 0 && foes.aboard === 0 && foes.trainAlive, foes);
}

// ---- 5. The risk
{
  const r = run(mk(), `${STRIP({ cars: { troop: 1 } })}
    const us = []; for (let k = 0; k < 12; k++) us.push(addBot(0, 'warbot', 9.5 + (k % 6), 8.5 + Math.floor(k / 6)));
    const gid = agNew(0, us.map((u) => u.id)); step(3);
    applyOrder(0, 'agOrder', [gid, 'defend', [[11, 76]], 6]);
    let boom = 0;
    step(120, () => { if (!boom && ferryAboard(T).length >= 8 && !T.inside) { boom = ferryAboard(T).length; killBot(T); return true; } });
    step(1);
    const P = S.players[0].stats;
    return { boom, lostR: P.trLostRiders || 0, dead: us.filter((u) => u.dead).length, rides: (S.trides || []).length, trr: us.filter((u) => !u.dead && u.trr).length };
  `);
  check(`risk: a train destroyed with ${r.boom} aboard takes them with it`, r.boom >= 8 && r.lostR === r.boom && r.dead === r.boom && r.rides === 0 && r.trr === 0, r);
}

// ---- 6. The Tank Car
{
  const fuel = (cars) => run(mk(), `${STRIP({ cars, mode: 'colony' })}
    const L = getE(S.players[0].lander), home = dist2(A.x, A.y, L.x, L.y) <= dist2(B.x, B.y, L.x, L.y) ? A : B, far = home === A ? B : A;
    if (home !== A) { exitBuilding(T); enterBuilding(T, B); }
    home.stock.fuel = 60;
    const fs = addBuilding(0, 'charger', far.x + 1, far.y, true); fs.stock.fuel = 0;
    let tankers = 0;
    step(150, () => { for (const u of S.bots) if (!u.dead && BOTS[u.type].tanker) tankers++; });
    return { keep: (far.auto && far.auto.fuel) || 0, farFuel: far.stock.fuel || 0, fsFuel: fs.stock.fuel || 0, moved: S.players[0].stats.tankMoved || 0, tankers };
  `);
  const r = fuel({ tank: 1 }), none = fuel(null);
  check(`tank car: the far station keeps Fuel for the Fuel Station beside it (${r.keep}), the train brings it (${r.moved} moved), and the Fuel Station fills (${r.fsFuel})`, r.keep > 0 && r.moved >= 4 && r.fsFuel >= 1 && r.tankers === 0, r);
  check('tank car: without one, the line carries no Fuel', none.keep === 0 && none.moved === 0, none);
}

// ---- 7. A loaded Tank Car blows up
{
  const r = run(mk(), `${STRIP({ cars: { tank: 1 } })}
    exitBuilding(T); T.x = 6.5; T.y = 40.5; T.carry = 'fuel'; T.carryN = 24;
    const v = addBot(0, 'tanker', 7, 40); v.carry = 'fuel'; v.carryN = 10;
    const w = addBot(0, 'worker', 6, 41); const hp0 = w.hp;
    killBot(T);
    const blowing = v.blowAt > 0;
    step(2);
    return { blowing, tankerDead: v.dead, hurt: w.dead || w.hp < hp0, fx: S.fx.some((f) => f.type === 'fuelblast' || f.type === 'blast') };
  `);
  check('tank car: destroyed with Fuel aboard it blows up, and a loaded Tanker beside it goes up after', r.blowing && r.tankerDead && r.hurt, r);
}

// ---- 8. Saves and lockstep
{
  const mid = `${STRIP({ cars: { troop: 1, tank: 1 } })}
    const us = []; for (let k = 0; k < 16; k++) us.push(addBot(0, 'warbot', 9.5 + (k % 6), 8.5 + Math.floor(k / 6)));
    const gid = agNew(0, us.map((u) => u.id)); step(3);
    applyOrder(0, 'agOrder', [gid, 'defend', [[11, 76]], 6]);
    step(90, () => ferryAboard(T).length >= 8 && !T.inside);
  `;
  const a = run(mk(), `${mid} const save = serializeGame(), riding = ferryAboard(T).length; step(30); return { h: hashState(), save, riding };`);
  const twin = run(mk(), `${mid} step(30); return { h: hashState() };`);
  check('lockstep: the same ride played twice gives the same hash', twin.h === a.h, { a: a.h, twin: twin.h });
  const b = run(mk(), `newGame({ seed: 1, mode: 'colony', size: 0 }); deserializeGame(${JSON.stringify(a.save)});
    const T = S.bots.find((u) => BOTS[u.type].rail && u.cars), riding = T ? ferryAboard(T).length : -1;
    for (let k = 0; k < 30 * 30; k++) { for (const u of S.bots) if (BOTS[u.type].army) u.bat = 100; simStep(SIM_STEP); } return { h: hashState(), riding };`);
  check(`saves: a game saved mid-ride (${a.riding} aboard) and loaded plays on exactly as the original`, a.riding >= 8 && b.riding === a.riding && a.h === b.h, { a: a.h, b: b.h, ra: a.riding, rb: b.riding });
  const o = JSON.parse(a.save);
  delete o.trides;
  for (const u of o.bots) { delete u.cars; delete u.carOrder; delete u.trr; if (u.task && u.task.type === 'pass') u.task = null; if (u.ferryWait && u.ferryWait.car) { u.ferryWait = null; u.inside = 0; } delete u.aboard; }
  const e = run(mk(), `newGame({ seed: 1, mode: 'colony', size: 0 }); let ok = true;
    try { deserializeGame(${JSON.stringify(JSON.stringify(o))}); for (let i = 0; i < 300; i++) simStep(SIM_STEP); } catch (err) { ok = String(err); } return { ok };`);
  check('saves: an old save with no cars loads and plays', e.ok === true, e);
}

// ---- 9. The rival fits both cars on its line
{
  const r = run(mk(), `${STRIP({ mode: 'versus' })}
    const P = S.players[0], L = getE(P.lander);
    P.ai = true; S.difficulty = 'hard';
    const line = []; for (let j = 4; j <= 80; j++) line.push(tIdx(6, j));
    P.rail = { a: A.id, b: B.id, line, t0: 0, loops: 0, dbl: 0 };
    L.stock.alloy += 60; L.stock.chip += 30; L.stock.cement += 40;
    railPlan(0);
    aiTrainCars(0, L); const none = T.carOrder ? T.carOrder.k : ''; P.carT = 0;
    // (a Worker's far job, as if a Troop Car were coming: the ride would pay, counted)
    for (let k = 0; k < 3; k++) { const w = addBot(0, 'worker', 8.5, 7.5 + k); const s = addBuilding(0, 'depot', 10, 77 - k * 2, false); P.trWouldT = 0; railRideOffer(0, [w], s.x, s.y, 0, 1); }
    const far = B.home === B.id ? A : B; addBuilding(0, 'charger', far.x + 1, far.y, true); addBuilding(0, 'charger', far.x - 1, far.y, true);
    aiTrainCars(0, L); const first = T.carOrder && T.carOrder.k;
    step(14); P.carT = 0; aiTrainCars(0, L);
    const second = T.carOrder && T.carOrder.k; step(14);
    return { none, would: P.trWould || 0, first, second, cars: T.cars || null };
  `);
  check('the rival: no Troop Car until rides would have paid; then it fits one, then a Tank Car where the far station\'s buildings burn Fuel', r.none === '' && r.would >= 3 && r.first === 'troop' && r.second === 'tank' && r.cars && r.cars.troop && r.cars.tank, r);
}

// ---- 10. The Streamliner: fitting
{
  const r = run(mk(), `${STRIP()}
    const L = getE(S.players[0].lander); L.stock.alloy += 60; L.stock.chip += 40; L.stock.crystal += 10; L.stock.cement += 20;
    const a0 = playerGoods(0).alloy, c0 = playerGoods(0).chip;
    const why = applyOrder(0, 'trainStream', [T.id]);
    const paid = [a0 - playerGoods(0).alloy, c0 - playerGoods(0).chip], again = applyOrder(0, 'trainStream', [T.id]);
    step(13);
    const goods = botCarry(T), hp = [T.hp, T.maxHp], stream = !!T.stream;
    const armor = applyOrder(0, 'trainArmor', [T.id]);
    const troop = applyOrder(0, 'trainCar', [T.id, 'troop']); step(13);
    const tank = applyOrder(0, 'trainCar', [T.id, 'tank']);
    return { why, paid, again, goods, hp, stream, armor, troop, tank, withCar: botCarry(T) };
  `);
  check('streamliner: paid at once (6 Alloy, 6 Chips), refitted at the station: 28 goods, 20 of 20 hit points', r.why === '' && r.paid[0] === 6 && r.paid[1] === 6 && r.again !== '' && r.stream && r.goods === 28 && r.hp[0] === 20 && r.hp[1] === 20, r);
  check('streamliner: no armor; a Troop Car (14 goods), then no second car', r.armor !== '' && r.troop === '' && r.withCar === 14 && r.tank !== '', r);
}

// ---- 11. The Streamliner: speed
{
  const go = (stream, ramp) => run(mk(), `${STRIP()}
    if (${ramp}) for (let j = 30; j <= 50; j++) S.ramp[tIdx(6, j)] = 1;
    ${stream ? 'T.stream = 1; T.maxHp = T.hp = 20;' : ''}
    goTo(T, B.x, B.y); T.task = { type: 'home', bld: B.id };
    let top = 0, t = -1; const t0 = S.time;
    step(60, () => { top = Math.max(top, T.vel || 0); if (T.y > 75) { t = S.time - t0; return true; } });
    return { top: Math.round(top * 100) / 100, t: Math.round(t * 10) / 10 };
  `);
  const plain = go(false, false), fast = go(true, false), fastRamp = go(true, true);
  check(`streamliner: top speed ${fast.top} tiles/s against ${plain.top} (about twice), under a Maglev Pod's; 72 tiles in ${fast.t} s against ${plain.t} s`, fast.top > plain.top * 1.85 && fast.top < 12.24 && fast.t < plain.t * 0.6, { plain, fast });
  check(`streamliner: a Ramp still slows it (${fastRamp.t} s with 20 tiles of Ramp)`, fastRamp.t > fast.t + 1, { fast, fastRamp });
}

// ---- 12. Shorter rides with a Streamliner
{
  const go = (cars, stream) => run(mk(), `${STRIP({ cars, len: 40 })}
    ${stream ? 'T.stream = 1; T.maxHp = T.hp = 20;' : ''}
    const us = []; for (let k = 0; k < 12; k++) us.push(addBot(0, 'warbot', 8.5 + (k % 3), 5.5 + Math.floor(k / 3)));
    const gid = agNew(0, us.map((u) => u.id)), g = agById(gid); step(3);
    applyOrder(0, 'agOrder', [gid, 'defend', [[9, 44]], 4]);
    const t0 = S.time; let rode = 0, t = -1;
    step(150, () => { const r = rallyById(g.flag), m = agMembers(g); if (m.some((u) => u.ferryWait && u.ferryWait.car)) rode = 1; if (!r || Math.abs(r.y - 44.5) > 0.6) return false;
      if (m.filter((u) => !u.ferryWait && dist2(u.x, u.y, r.x, r.y) <= 25).length >= 0.9 * m.length) { t = S.time - t0; return true; } });
    return { rode, t: Math.round(t), alive: us.filter((u) => !u.dead).length };
  `);
  const fast = go({ troop: 1 }, true), plain = go({ troop: 1 }, false), walk = go(null, false);
  check(`shorter rides: a group of 12 sent 40 tiles rides a Streamliner (${fast.t} s against ${walk.t} s walking)`, fast.rode && fast.t > 0 && walk.t > 0 && fast.t < walk.t * 0.7 && fast.alive === 12, { fast, walk });
  check(`shorter rides: a plain train's Troop Car isn't worth it there: they walk (${plain.t} s)`, !plain.rode && plain.t > 0, plain);
}

// ---- 13. Removing upgrades
{
  const r = run(mk(), `${STRIP()}
    const L = getE(S.players[0].lander); L.stock.alloy += 60; L.stock.chip += 40; L.stock.crystal += 10;
    T.stream = 1; T.maxHp = T.hp = 20; T.cars = { troop: 1 };
    const a0 = playerGoods(0).alloy, c0 = playerGoods(0).chip;
    const why = applyOrder(0, 'trainStrip', [T.id, 'stream']), busy = applyOrder(0, 'trainStrip', [T.id, 'troop']), none = applyOrder(0, 'trainStrip', [T.id, 'tank']);
    step(9);
    const back = [playerGoods(0).alloy - a0, playerGoods(0).chip - c0], goods = botCarry(T), hp = [T.hp, T.maxHp], stream = !!T.stream;
    applyOrder(0, 'trainStrip', [T.id, 'troop']); step(9);
    const plain = botCarry(T), cars = T.cars || null;
    applyOrder(0, 'trainArmor', [T.id]); step(13); const armored = !!T.armored, ahp = T.maxHp;
    const a1 = playerGoods(0).alloy; applyOrder(0, 'trainStrip', [T.id, 'armor']); step(9);
    return { why, busy, none, back, goods, hp, stream, plain, cars, armored, ahp, armorOff: !T.armored, hpOff: T.maxHp, armorBack: playerGoods(0).alloy - a1 };
  `);
  check('remove: the Streamliner refit is removed at the station, 3 Alloy and 3 Chips back: 42 goods (its Troop Car stays), 30 hit points', r.why === '' && r.busy !== '' && r.none !== '' && !r.stream && r.back[0] === 3 && r.back[1] === 3 && r.goods === 42 && r.hp[1] === 30 && r.hp[0] === 30, r);
  check('remove: then its Troop Car (56 goods), then armor fitted and removed again (3 Alloy back)', r.plain === 56 && r.cars === null && r.armored && r.ahp === 70 && r.armorOff && r.hpOff === 30 && r.armorBack === 3, r);
}

// ---- 14. Saves, lockstep and the rival
{
  const mid = `${STRIP({ cars: { troop: 1 } })}
    T.stream = 1; T.maxHp = T.hp = 20;
    const us = []; for (let k = 0; k < 16; k++) us.push(addBot(0, 'warbot', 9.5 + (k % 6), 8.5 + Math.floor(k / 6)));
    const gid = agNew(0, us.map((u) => u.id)); step(3);
    applyOrder(0, 'agOrder', [gid, 'defend', [[11, 76]], 6]);
    step(90, () => ferryAboard(T).length >= 8 && !T.inside && T.vel > 5);
    applyOrder(0, 'trainStrip', [T.id, 'stream']);
  `;
  const a = run(mk(), `${mid} const save = serializeGame(), v = T.vel; step(30); return { h: hashState(), save, v, stream: !!T.stream };`);
  const twin = run(mk(), `${mid} step(30); return { h: hashState() };`);
  check(`lockstep: a Streamliner ride (at ${Math.round(a.v * 10) / 10} tiles/s) with its refit being removed, played twice, gives the same hash`, twin.h === a.h && a.v > 5, { a: a.h, twin: twin.h });
  const b = run(mk(), `newGame({ seed: 1, mode: 'colony', size: 0 }); deserializeGame(${JSON.stringify(a.save)});
    for (let k = 0; k < 30 * 30; k++) { for (const u of S.bots) if (BOTS[u.type].army) u.bat = 100; simStep(SIM_STEP); } const T = S.bots.find((u) => BOTS[u.type].rail); return { h: hashState(), stream: !!T.stream };`);
  check(`saves: saved on the move and loaded, it plays on exactly as the original (refit off at the far station: ${!a.stream})`, a.h === b.h && !a.stream && !b.stream, { a: a.h, b: b.h });
  const o = JSON.parse(a.save);
  for (const u of o.bots) { delete u.stream; delete u.streamOrder; delete u.strip; }
  for (const P of o.players) delete P.trWouldS;
  const e = run(mk(), `newGame({ seed: 1, mode: 'colony', size: 0 }); let ok = true;
    try { deserializeGame(${JSON.stringify(JSON.stringify(o))}); for (let i = 0; i < 300; i++) simStep(SIM_STEP); } catch (err) { ok = String(err); } return { ok };`);
  check('saves: an old save with no Streamliner loads and plays', e.ok === true, e);
  const ai = run(mk(), `${STRIP({ mode: 'versus' })}
    const P = S.players[0], L = getE(P.lander);
    P.ai = true; S.difficulty = 'hard';
    const line = []; for (let j = 4; j <= 80; j++) line.push(tIdx(6, j));
    P.rail = { a: A.id, b: B.id, line, t0: 0, loops: 0, dbl: 0 };
    L.stock.alloy += 60; L.stock.chip += 40;
    railPlan(0);
    P.trWould = 0; P.trWouldS = 3;
    aiTrainCars(0, L); const first = T.streamOrder ? 'stream' : T.carOrder ? T.carOrder.k : '';
    step(14); P.carT = 0; aiTrainCars(0, L); const second = T.carOrder ? T.carOrder.k : ''; step(14);
    return { first, second, stream: !!T.stream, cars: T.cars || null, goods: botCarry(T) };
  `);
  check('the rival: where rides would pay only at a Streamliner\'s speed, it refits a train, then gives it the Troop Car', ai.first === 'stream' && ai.second === 'troop' && ai.stream && ai.cars && ai.cars.troop && ai.goods === 14, ai);
}

console.log(fails ? `${fails} check(s) failed` : 'All train car checks passed');
process.exit(fails ? 1 : 0);

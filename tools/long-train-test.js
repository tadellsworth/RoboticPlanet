// Headless checks for the Long Train (the owner's ask of Dec 9 2026; TRAIN_LONG, sim.js "Long Train"), with the real
// game code on a flat strip:
//  1. Ordering: paid at once (or owed), fitted at a Rail Station; twice the goods, boxes, Troop Car seats, Tank Car hold
//     and Track Layer hopper; not with the Streamliner (either way round); removed at a station for half back.
//  2. Running: a Long Train with two plain trains over single track with passing loops, a Signal and a level crossing
//     a truck keeps crossing, for eight minutes: everyone keeps arriving, no wagon is ever run into, no collision, and
//     the Long Train's wagons hold its 6 tiles of track.
//  3. Lockstep and saves: the same game twice runs to the same hash; saved mid-fit and mid-run, two loads play on alike.
// Run: node tools/long-train-test.js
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

const STRIP = `
  newGame({ seed: 5, mode: 'colony', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
  for (const u of S.bots) if (BOTS[u.type].rail) u.dead = true;
  for (let j = 2; j <= 20; j++) for (let i = 1; i <= 58; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; S.road[t] = 0; }
  const line = (x0, x1, j) => { for (let i = x0; i <= x1; i++) setRail(tIdx(i, j), true, 0); };
  const station = (i, j) => addBuilding(0, 'station', i, j, true);
  const train = (st) => { const u = addBot(0, 'freight', st.x, st.y + 1); u.bat = 100; enterBuilding(u, st); return u; };
  const send = (u, st) => { u.task = { type: 'home', bld: st.id }; return goTo(u, st.x, st.y); };
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const rich = () => { const L = getE(S.players[0].lander); for (const g of ['alloy', 'chip', 'crystal', 'cement']) L.stock[g] = 200; };
  Object.assign(globalThis, { line, station, train, send, step, rich });
`;

// ---- 1. Ordering, capacity, exclusivity, removing
{
  const r = run(mk(), `${STRIP}
    const y = 6; line(3, 45, y); const A = station(3, y - 1); rich();
    const T = train(A), carry0 = botCarry(T), box0 = boxSlots(T), g0 = playerGoods(0);
    const why = applyOrder(0, 'trainLong', [T.id]), g1 = playerGoods(0);
    const paid = { alloy: g0.alloy - g1.alloy, chip: g0.chip - g1.chip, crystal: g0.crystal - g1.crystal, cement: g0.cement - g1.cement };
    const sOn = applyOrder(0, 'trainStream', [T.id]);
    step(TRAIN_LONG.fit + 1);
    const carry1 = botCarry(T), box1 = boxSlots(T), long = !!T.long;
    T.cars = { troop: 1, tank: 1, layer: 1 };
    const cars = { carry: botCarry(T), seats: trainSeats(T), tank: trainTank(T), hop: trainHopper(T).cement };
    delete T.cars;
    const armor = applyOrder(0, 'trainArmor', [T.id]);
    step(TRAIN_ARMOR.fit + 1);
    const g2 = playerGoods(0), strip = applyOrder(0, 'trainStrip', [T.id, 'long']);
    step(TRAIN_STRIP.t + 1);
    const g3 = playerGoods(0), back = g3.alloy - g2.alloy;
    const S2 = train(A); S2.stream = 1;
    const sLong = applyOrder(0, 'trainLong', [S2.id]);
    const bulk = applyOrder(0, 'trains', [[T.id, S2.id], 'long', '']);
    return { why, paid, sOn, carry0, carry1, box0, box1, long, cars, armor, armored: !!T.armored, strip, gone: !T.long, carry2: botCarry(T), back, sLong, bulk };
  `);
  check(`order: paid at once (${JSON.stringify(r.paid)}), fitted at the station; ${r.carry0} → ${r.carry1} goods, ${r.box0} → ${r.box1} boxes`, r.why === '' && r.paid.alloy === 12 && r.paid.cement === 10 && r.long && r.carry1 === 2 * r.carry0 && r.box1 === 2 * r.box0, r);
  check(`cars coupled double: ${r.cars.seats} seats, Tank Car ${r.cars.tank}, hopper ${r.cars.hop} Cement, ${r.cars.carry} goods beside them`, r.cars.seats === 48 && r.cars.tank === 48 && r.cars.hop === 60 && r.cars.carry === 28, r.cars);
  check('exclusive with the Streamliner both ways; armor is fine', r.sOn !== '' && r.sLong !== '' && r.armor === '' && r.armored && r.bulk.n === 1 && r.bulk.why.length === 1, r);
  check('removed at a station: back to 56 goods, half the Alloy back', r.strip === '' && r.gone && r.carry2 === r.carry0 && r.back === 6, r);
}

// ---- 2. Running with plain trains: loops, a Signal, a level crossing
const RUN = (mins, saveAt) => `${STRIP}
  const y = 6; line(3, 56, y); line(16, 25, y + 1); line(36, 45, y + 1);
  for (let j = 2; j <= 16; j++) setRoad(30, j, true, 0);
  S.sig[tIdx(50, y)] = 0; S.sigVer++;
  computeZones();
  const sts = [station(3, y - 1), station(30, y - 2), station(56, y - 1)];
  const trains = [train(sts[0]), train(sts[2]), train(sts[1])];
  trains[0].long = 1;
  const tk = addBot(0, 'truck', 30, 3); tk.bat = 100;
  let seed = 7, trips = 0, longTrips = 0, hit = 0, maxTail = 0, red = 0, json = null;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const to = new Map(), last = new Map();
  for (let k = 0; k < 30 * 60 * ${mins}; k++) {
    for (const u of trains) {
      if (u.task) continue;
      if (to.has(u.id) && u.inside === to.get(u.id)) { trips++; if (u.long) longTrips++; last.set(u.id, S.time); }
      let st; do { st = sts[Math.floor(rnd() * sts.length)]; } while (u.inside === st.id);
      to.set(u.id, st.id);
      if (!send(u, st)) u.task = null;
    }
    if (!tk.path && !tk.dead) { tk.task = { type: 'cover' }; goTo(tk, 30, tk.y < 8 ? 15 : 3); }
    simStep(SIM_STEP);
    if (railRed(tIdx(30, y))) red++;
    const L = trains[0]; maxTail = Math.max(maxTail, (L.rtail || []).length);
    for (const a of trains) for (const b of trains) if (a !== b && !a.inside && !b.inside && [botTile(a)].concat(a.rtail || []).includes(botTile(b))) hit++;
    if (${saveAt || 0} && k === ${saveAt || 0}) json = serializeGame();
  }
  return { trips, longTrips, hit, maxTail, red, rhits: S.railHits || 0, dead: trains.filter((u) => u.dead).length + (tk.dead ? 1 : 0),
    lastAll: Math.min(...trains.map((u) => last.get(u.id) || 0)), end: S.time, hash: hashState(), json };
`;
{
  const r = run(mk(), RUN(8));
  check(`running: ${r.trips} trips in 8 minutes (${r.longTrips} by the Long Train), every train keeps arriving`, r.trips >= 20 && r.longTrips >= 5 && r.lastAll > r.end - 150, r);
  check(`running: its wagons hold ${r.maxTail} tiles; no train ever on another's wagons, no collision at the crossing, nobody lost`, r.maxTail === 6 && !r.hit && !r.rhits && !r.dead && r.red > 0, r);
  const r2 = run(mk(), RUN(8));
  check('lockstep: the same game twice ends on the same hash', r.hash === r2.hash, [r.hash, r2.hash]);
}

// ---- 3. Saves: mid-fit and mid-run
{
  const fit = run(mk(), `${STRIP}
    const y = 6; line(3, 45, y); const A = station(3, y - 1), B = station(45, y - 1); rich();
    const T = train(A); applyOrder(0, 'trainLong', [T.id]); step(5);
    return { json: serializeGame(), t: T.longOrder && T.longOrder.t };
  `);
  const mid = run(mk(), RUN(2, 30 * 70));
  for (const [name, json] of [['mid-fit', fit.json], ['mid-run', mid.json]]) {
    const load = () => run(mk(), `deserializeGame(${JSON.stringify(json)});
      const hs = []; for (let q = 0; q < 30 * 60; q++) { simStep(SIM_STEP); if (q % 150 === 0) hs.push(hashState()); }
      const L = S.bots.find((u) => BOTS[u.type].rail && (u.long || u.longOrder));
      return { hs, long: !!(L && L.long) };`);
    const a = load(), b = load();
    check(`save ${name}: it loads, the Long Train ${name === 'mid-fit' ? 'is fitted after' : 'runs on'}, and two loads play on to the same hashes`, a.long && JSON.stringify(a.hs) === JSON.stringify(b.hs), { a: a.hs.slice(-2), b: b.hs.slice(-2), long: a.long });
  }
  // An old save (no Long Train anywhere) loads as before.
  const old = run(mk(), `const o = JSON.parse(${JSON.stringify(mid.json)}); for (const u of o.bots) { delete u.long; delete u.longOrder; } deserializeGame(JSON.stringify(o)); return { ok: S.bots.some((u) => BOTS[u.type].rail && !u.long) };`);
  check('an old save with no Long Train loads', old.ok, old);
}

console.log(fails ? `\n${fails} FAILED` : '\nAll passed.');
process.exit(fails ? 1 : 0);

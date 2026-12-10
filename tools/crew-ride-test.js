#!/usr/bin/env node
// Agribots, Pavers and Graders ride (the owner's ask, Dec 10 2026: "Make sure Graders, Agribots and Pavers can ride
// train cars also, as well as Airships"; CREW_RIDE in js/sim.js), headless with the real game code:
//  1. By Troop Car, on a flat strip with a 77-tile line between two Rail Stations: an Agribot sent to staff a Bio Farm
//     at the far end, a Paver of a Roadworks at the near end going out to lay a planned road at the far end, and a Grader
//     put by hand on a Raise site at the far end (orderGrader) each walk to the near station, ride, get off at the far
//     station and do the job, sooner than the same robot walking all the way (no Troop Car).
//  2. Seats: an Agribot one, a Paver two, a Grader four (trideSeat); seven Graders offered one ride: six board (24 seats).
//  3. By Airship: two Mooring Masts either side of a sea with its only way round far off; each of the three, sent to a
//     job across it, flies (its route takes the line), gets off at the far Mast and does the job; a Grader takes four of
//     the Airship's six seats (so never two Graders on one trip).
//  4. Saves and fingerprints: a game saved with a rider aboard the train, and one saved with a rider aboard the Airship
//     in flight, load and play on to the same fingerprint (hashState) as the game they were saved from.
//  5. Two devices over the lockstep, giving a Grader its job by hand while a Troop Car is on the line: in step all through.
// Run: node tools/crew-ride-test.js
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'lockstep'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n') +
  '\n;globalThis.__api = { newGame, simStep, getS: () => S, hashState, serializeGame, deserializeGame, MP, mpStart, mpIn, mpFrame, getME: () => ME, getE };';
const mk = (send) => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, performance, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source, c);
  if (send) c.__api.send = send;
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const want = (k) => !process.env.ONLY || process.env.ONLY === k; // (ONLY=train|seats|air|save|lock: just that part)
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// A flat strip (columns 1..18, rows 1..83 of a Huge map) held by colony 0, a line down column 6 from row 4 to 80 with a
// Rail Station at each end and one Freight Train (with a Troop Car if `troop`) in the north one; colony 0's own robots
// gone (no Worker takes the jobs), goods in its Command Base.
const STRIP = (troop) => `
  newGame({ seed: 5, mode: 'colony', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  for (const u of S.bots) if (u.owner === 0 || BOTS[u.type].rail) u.dead = true;
  S.bots = S.bots.filter((u) => !u.dead);
  for (let j = 1; j <= 83; j++) for (let i = 1; i <= 18; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; S.road[t] = 0; }
  computeZones();
  for (let j = 4; j <= 80; j++) setRail(tIdx(6, j), true, 0);
  const A = addBuilding(0, 'station', 6, 3, true), B = addBuilding(0, 'station', 6, 81, true);
  const T = addBot(0, 'freight', A.x, A.y + 1); T.bat = 100; enterBuilding(T, A);
  ${troop ? 'T.cars = { troop: 1 };' : ''}
  const L = getE(S.players[0].lander); for (const g of ['cement', 'alloy', 'fiber', 'stone', 'asphalt']) L.stock[g] = (L.stock[g] || 0) + 200;
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  Object.assign(globalThis, { A, B, T, L, step });
`;
// One robot of `kind` on its job at the far end. Returns when it's there and at work (t), whether it rode, the seat count.
const JOB = {
  agribot: `const u = addBot(0, 'agribot', 9.5, 7.5); u.bat = 100;
    for (let j = 74; j <= 80; j++) for (let i = 9; i <= 15; i++) S.fert[tIdx(i, j)] = 1;
    const F = addBuilding(0, 'farm', 12, 77, true); assignStaff(u, F);
    const done = () => u.inside === F.id || (u.task && u.task.type === 'staff' && u.task.bld === F.id && u.task.phase !== 'go');`,
  paver: `const u = addBot(0, 'paver', 9.5, 7.5); u.bat = 100;
    const R = addBuilding(0, 'roadworks', 10, 5, true); R.stock.asphalt = 10;
    for (let i = 9; i <= 12; i++) setRoad(i, 78, true, 0);
    S.roadVer = (S.roadVer || 0) + 1; computeZones();
    const plan = [13, 14, 15].map((i) => tIdx(i, 78)), why = applyOrder(0, 'paths', [{ add: plan }]);
    assignStaff(u, R);
    const done = () => S.road[plan[0]] > 0;`,
  grader: `const u = addBot(0, 'grader', 9.5, 7.5); u.bat = 100;
    const st = tIdx(12, 77); applyOrder(0, 'terraform', ['raise', [st], 0]);
    const G = S.buildings.find((x) => !x.dead && x.tf && x.x === 12 && x.y === 77); Object.assign(G.stock, siteCost(G));
    const why = applyOrder(0, 'grader', [[u.id], { site: G.id }]);
    const done = () => G.built || G.progress > 0;`,
};
const trainJob = (kind, troop, extra) => `${STRIP(troop)}
  ${JOB[kind]}
  let rode = 0, trr = 0, t = -1, bat = 100;
  globalThis.U = u;
  step(${troop ? 400 : 700}, () => { if (u.trr) trr = 1; if (u.ferryWait && u.ferryWait.car) rode = 1; if (done()) { t = S.time; return true; } });
  ${extra || ''}
  return { rode, trr, t: Math.round(t), seat: trideSeat(u), crew: S.players[0].stats.trCrew || 0, rides: (S.trides || []).length, bat: Math.round(u.bat), dead: !!u.dead };`;

// ---- 1. By Troop Car
const seats = { agribot: 1, paver: 2, grader: 4 };
for (const kind of want('train') ? ['agribot', 'paver', 'grader'] : []) {
  const ride = run(mk(), trainJob(kind, true)), walk = run(mk(), trainJob(kind, false));
  check(`train: a${kind === 'agribot' ? 'n' : ''} ${kind} sent to its job 70 tiles off rides the Troop Car and is at work in ${ride.t} s (walking: ${walk.t < 0 ? 'not there in 700 s' : walk.t + ' s'})`,
    ride.rode && ride.crew === 1 && ride.t > 0 && (walk.t < 0 || ride.t < walk.t * 0.8) && !ride.dead, { ride, walk });
  check(`train: a${kind === 'agribot' ? 'n' : ''} ${kind} takes ${seats[kind]} seat${seats[kind] > 1 ? 's' : ''}; the ride is over once it is off`, ride.seat === seats[kind] && ride.rides === 0, ride);
}

// ---- 2. Seven Graders offered one ride: six board (four seats each, 24 seats).
if (want('seats')) {
  const r = run(mk(), `${STRIP(true)}
    const us = []; for (let k = 0; k < 7; k++) { const g = addBot(0, 'grader', 9.5 + (k % 4), 7.5 + Math.floor(k / 4)); g.bat = 100; g.task = { type: 'gpark', i: 12, j: 77 }; us.push(g); }
    const n = railRideOffer(0, us, 12, 77, 0, 1);
    step(120, () => ferryAboard(T).length >= 6 && T.task && T.task.type === 'pass' && !T.inside);
    return { n, aboard: ferryAboard(T).length, seatsUsed: trideSeats(ferryAboard(T)), cap: trainSeats(T) };`);
  check(`seats: seven Graders offered one Troop Car ride: ${r.n} taken on, ${r.aboard} aboard (${r.seatsUsed} of ${r.cap} seats)`, r.n === 6 && r.aboard === 6 && r.seatsUsed === 24, r);
}

// ---- 3. By Airship: a sea across the map, its only way round at the east edge; Masts either side near the west edge.
const SEA = `
  newGame({ seed: 5, mode: 'colony', size: 3, rough: 0, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  for (const u of S.bots) if (u.owner === 0) u.dead = true;
  S.bots = S.bots.filter((u) => !u.dead);
  const L = getE(S.players[0].lander), lx = Math.floor(L.x), ly = Math.floor(L.y);
  const sy = ly + 14 < S.H - 30 ? ly + 14 : ly - 16, dir = sy > ly ? 1 : -1; // (the sea's row, the far side's way)
  for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; }
  for (let i = 0; i < S.W - 3; i++) for (let k = 0; k < 3; k++) { const t = tIdx(i, sy + k); if (!S.bAt[t]) S.terrain[t] = T_WATER; }
  computeZones();
  for (const g of ['cement', 'alloy', 'fiber', 'stone', 'asphalt', 'fuel']) L.stock[g] = (L.stock[g] || 0) + 200;
  const HM = addBuilding(0, 'mast', lx + 3, sy - dir * 3, true), FM = addBuilding(0, 'mast', lx + 3, sy + dir * 13, true);
  HM.stock.fuel = 8; FM.stock.fuel = 8;
  const linkWhy = setMastLine(0, HM, FM);
  const AS = addBot(0, 'airship', HM.x + 0.5, HM.y + 0.5); AS.home = HM.id; AS.bat = 100; enterBuilding(AS, HM); airChanged();
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { HM.stock.fuel = 8; FM.stock.fuel = 8; simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  globalThis.TRIPS = []; const arrive = shipArrive;
  globalThis.shipArrive = function (u, m) { TRIPS.push({ seats: trideSeats(ferryAboard(u)), kinds: ferryAboard(u).map((v) => v.type) }); return arrive(u, m); };
  const fx = lx + 6, fy = sy + dir * 16; // (the job's tile, past the far Mast)
  Object.assign(globalThis, { L, HM, FM, AS, step, fx, fy, sy, dir, lx, ly, linkWhy });
`;
const AIRJOB = {
  agribot: `const u = addBot(0, 'agribot', HM.x + 0.5, HM.y - dir * 2 + 0.5); u.bat = 100;
    for (let j = fy - 3; j <= fy + 3; j++) for (let i = fx - 3; i <= fx + 3; i++) if (inMap(i, j)) S.fert[tIdx(i, j)] = 1;
    const F = addBuilding(0, 'farm', fx, fy, true); const ok = assignStaff(u, F);
    const done = () => u.inside === F.id || (u.task && u.task.type === 'staff' && u.task.bld === F.id && u.task.phase !== 'go');`,
  paver: `const u = addBot(0, 'paver', HM.x + 0.5, HM.y - dir * 2 + 0.5); u.bat = 100;
    const R = addBuilding(0, 'roadworks', HM.x + 3, HM.y - dir * 2, true); R.stock.asphalt = 10;
    for (let i = fx - 3; i <= fx; i++) setRoad(i, fy, true, 0);
    S.roadVer = (S.roadVer || 0) + 1; computeZones();
    const plan = [1, 2, 3].map((k) => tIdx(fx + k, fy)); applyOrder(0, 'paths', [{ add: plan }]);
    const ok = assignStaff(u, R);
    const done = () => S.road[plan[0]] > 0;`,
  grader: `const u = addBot(0, 'grader', HM.x + 0.5, HM.y - dir * 2 + 0.5); u.bat = 100;
    applyOrder(0, 'terraform', ['raise', [tIdx(fx, fy)], 0]);
    const G = S.buildings.find((x) => !x.dead && x.tf && x.x === fx && x.y === fy); Object.assign(G.stock, siteCost(G));
    const ok = !!G && applyOrder(0, 'grader', [[u.id], { site: G.id }]);
    const done = () => G.built || G.progress > 0;`,
};
const airJob = (kind) => `${SEA}
  ${AIRJOB[kind]}
  let flew = 0, t = -1;
  const P = findPath(Math.floor(u.x), Math.floor(u.y), fx, fy, 0, routeOpts(u)), viaAir = !!P && P.some((k, n) => n && airLink(P[n - 1]) === k);
  const walkP = findPath(Math.floor(u.x), Math.floor(u.y), fx, fy, 0, { ...routeOpts(u), noAir: true });
  step(400, () => { if (u.ferryWait && u.ferryWait.air && u.ferryWait.ferry) { flew = 1; } if (done()) { t = S.time; return true; } });
  step(20);
  return { linkWhy, ok, viaAir, pathLen: P ? P.length : -1, walkLen: walkP ? walkP.length : -1, flew, t: Math.round(t), seats: Math.max(0, ...TRIPS.map((q) => q.seats)), dead: !!u.dead };`;
for (const kind of want('air') ? ['agribot', 'paver', 'grader'] : []) {
  const r = run(mk(), airJob(kind));
  check(`airship: a${kind === 'agribot' ? 'n' : ''} ${kind} sent across the sea takes the Airship line (route ${r.pathLen} tiles against ${r.walkLen} round), flies and is at work in ${r.t} s`,
    !r.linkWhy && r.ok && r.viaAir && r.flew && r.t > 0 && !r.dead && r.walkLen > r.pathLen, r);
  check(`airship: it takes ${seats[kind]} of the Airship's six seats (most on a trip: ${r.seats})`, r.seats === seats[kind], r);
}
// Two Graders sent across at once: never both on one trip (4 + 4 > 6 seats).
if (want('air')) {
  const r = run(mk(), `${SEA}
    applyOrder(0, 'terraform', ['raise', [tIdx(fx, fy), tIdx(fx + 2, fy)], 0]);
    const Gs = S.buildings.filter((x) => !x.dead && x.tf); for (const G of Gs) Object.assign(G.stock, siteCost(G));
    const us = Gs.map((G, k) => { const u = addBot(0, 'grader', HM.x + 0.5 + k, HM.y - dir * 2 + 0.5); u.bat = 100; applyOrder(0, 'grader', [[u.id], { site: G.id }]); return u; });
    step(500, () => Gs.every((G) => G.built || G.progress > 0));
    return { n: Gs.length, worked: Gs.filter((G) => G.built || G.progress > 0).length, trips: TRIPS.filter((q) => q.kinds.includes('grader')).map((q) => q.kinds.filter((k) => k === 'grader').length) };`);
  check(`airship: two Graders sent across go one to a trip (${JSON.stringify(r.trips)}) and both get to work`, r.n === 2 && r.worked === 2 && r.trips.length >= 2 && r.trips.every((n) => n === 1), r);
}

// ---- 4b. Saved with a Grader aboard the Airship in flight: loads and plays on to the same fingerprint as the game it was saved from.
if (want('save')) {
  const a = run(mk(), `${SEA} ${AIRJOB.grader}
    let snap = null; step(300, () => { if (!snap && u.ferryWait && u.ferryWait.ferry && AS.flight) snap = serializeGame(); return !!snap; });
    step(60); return { snap, h: hashState() };`);
  check('save: a game saved with a Grader aboard the Airship in flight was made', !!a.snap, {});
  if (a.snap) {
    const b = run(mk(), `deserializeGame(${JSON.stringify(a.snap)}); const ms = S.buildings.filter((b) => !b.dead && b.type === 'mast');
      for (let k = 0; k < 60 * 30; k++) { for (const m of ms) m.stock.fuel = 8; simStep(SIM_STEP); } return hashState();`);
    check('save: it loads and plays on to the same fingerprint as the game it was saved from', b === a.h, { a: a.h, b });
  }
}
// ---- 4a. Saved with a rider aboard the train: same fingerprint after loading, both ways.
if (want('save')) {
  const mid = `${trainJob('grader', true, '')}`.replace(/step\(400, \(\) => \{[^\n]*\n/, `let snap = null; step(400, () => { if (!snap && U.ferryWait && U.ferryWait.car && T.task && T.task.type === 'pass' && !T.inside) { snap = serializeGame(); return true; } });\n`)
    .replace(/return \{ rode[^\n]*/, 'step(60); return { snap, h: hashState() };');
  const a = run(mk(), mid);
  check('save: a game saved with a Grader aboard the Troop Car was made', !!a.snap, {});
  if (a.snap) {
    const b = run(mk(), `deserializeGame(${JSON.stringify(a.snap)}); for (let k = 0; k < 60 * 30; k++) simStep(SIM_STEP); return { h: hashState(), rides: (S.trides || []).length };`);
    check('save: it loads and plays on to the same fingerprint as the game it was saved from', b.h === a.h, { a: a.h, b: b.h });
  }
}

// ---- 5. Two devices over the lockstep: a Grader given its job by hand while a Troop Car is on the line.
if (want('lock')) {
  const pre = mk();
  run(pre, `${STRIP(true)}
    globalThis.G = addBot(0, 'grader', 9.5, 7.5); G.bat = 100;
    applyOrder(0, 'terraform', ['raise', [tIdx(12, 77)], 0]);
    const site = S.buildings.find((x) => !x.dead && x.tf); Object.assign(site.stock, siteCost(site));
    globalThis.SITE = site; step(2); return 0;`);
  const snap = run(pre, 'return serializeGame();');
  const ids = run(pre, 'return [G.id, SITE.id];');
  const log = [], devs = [];
  let seq = 0;
  const send = (msg) => { log.push({ ...JSON.parse(JSON.stringify(msg)), seq: ++seq }); };
  const deliver = () => { while (log.length) { const m = log.shift(); for (const d of devs) d.__api.mpIn(JSON.parse(JSON.stringify(m))); } };
  for (const k of [0, 1]) {
    const d = mk(send);
    d.__api.deserializeGame(snap);
    d.__api.mpStart({ me: k, humans: [0, 1], send });
    devs.push(d);
  }
  const prints = [new Map(), new Map()];
  let ordered = false;
  for (let n = 0; n < 30 * 260; n++) {
    for (const d of devs) d.__api.mpFrame(1 / 30 / 0.85);
    deliver();
    if (!ordered && n === 60 && devs[0].__api.MP.on) { devs[0].__api.MP.order('grader', [[ids[0]], { site: ids[1] }]); ordered = true; }
    devs.forEach((d, k) => { const t = d.__api.getS().tick; if (t % 30 === 0 && !prints[k].has(t)) prints[k].set(t, d.__api.hashState()); });
  }
  let checks = 0, bad = 0;
  for (const [t, h] of prints[1]) { if (!prints[0].has(t)) continue; checks++; if (prints[0].get(t) !== h) bad++; }
  const r = devs.map((d) => run(d, `const g = getE(${ids[0]}), s = getE(${ids[1]}); return { crew: S.players[0].stats.trCrew || 0, work: !s || s.built || s.progress > 0 };`));
  check(`lockstep: two devices, the Grader sent by hand rides the train (${r[0].crew}) and works the site (${r[0].work}); ${checks} fingerprints compared, ${bad} differing`,
    r[0].crew === 1 && r[0].work && r[1].crew === 1 && r[1].work && checks > 100 && bad === 0 && devs.every((d) => d.__api.MP.desyncs === 0), { r, checks, bad, desyncs: devs.map((d) => d.__api.MP.desyncs) });
}

console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

// A forward base planted by rail (the owner's design, Dec 9 2026), with the real game code on a flat strip of a Huge map
// with a line down column 6 between Rail Stations A (row 3) and B (row 81):
//  1. Haulers based at a station ("Haulers based here", ORDERS.keepHl, crewDepots): two drive out to B and wait in it;
//     they carry the goods for a site by B and leave a site by A alone; a lost one is replaced; 0 frees them; the panel's
//     words warn of no Fuel Station near; a save mid-way loads to the same hash, and one saying 9 is rejected.
//  2. Riding the Troop Car: a Hauler based at B, its roads not joined to B's, rides the train out (two seats) and
//     carries there; a Worker and Hauler on a long run take the train when it's quicker.
//  3. The Track Layer car: fitted like a Troop Car; "Lay track" runs the train to the end of its line and lays the
//     planned track ahead tile by tile, paying Cement and Alloy from what it carries, reloading at home when short; it
//     stops at a Ramp; same game twice, same hash; a save mid-lay loads to the same hash.
//  4. Deploy a station: the train builds a Rail Station at the end of what it laid, from what it carries.
//  5. End to end: track laid into empty ground, a station deployed, a Worker and Hauler based there ride up and work.
//  6. Ramps and bridges: a planned line up a one-level cliff (its Ramp planned by the drag) and over a water gap is laid
//     end to end by the Track Layer alone (no Worker on the map, nothing from storage at the far end); same game twice,
//     same hash; a save mid-Ramp loads to the same hash.
//  7. Freight Trucks and Tankers: based at a station (keepHl with a kind, 0 to 2), a Freight Truck whose roads don't reach
//     it rides the Troop Car out (four seats) and carries there; a Road Train never boards; same game twice, same hash; a
//     save mid-ride loads to the same hash, and one with 3 based is rejected.
//  8. Along on a freight run: a site by B, its goods sent by the train, Workers by A: with no road between, one rides the
//     train's Troop Car along with the goods (held at A for it) and gets there far sooner than on foot; with a road all
//     the way it walks (the ride isn't quicker by TROOP's rule); a site near A is walked to; same game twice, same hash.
// Run: node tools/rail-forward-test.js [stage...]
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
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const only = process.argv.slice(2);
const want = (n) => !only.length || only.includes(String(n));

// The strip: columns 1..18, rows 1..83, held by colony 0 (every other bot and building of its gone but the Command
// Base, far off); a line down column 6 from row 4 to row 3 + LEN with a Rail Station A at its head (6, 3), and (o.b) B
// at its foot. Roads: o.roads 'both' a road down column 10 joining A's and B's, 'split' a stub by each, none else.
const STRIP = (o = {}) => `const LEN = ${o.len || 77};
  newGame({ seed: 5, mode: 'colony', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
  const L0 = getE(S.players[0].lander);
  for (const u of S.bots) if (u.owner === 0) u.dead = true;
  S.bots = S.bots.filter((u) => !u.dead);
  for (const b of S.buildings.slice()) if (b.owner === 0 && b !== L0 && !b.dead) destroyBuilding(b, false, true);
  for (let j = 1; j <= 83; j++) for (let i = 1; i <= 18; i++) { const t = tIdx(i, j); if (S.bAt[t]) { const b = getE(S.bAt[t]); if (b && b !== L0) destroyBuilding(b, false, true); } S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; S.road[t] = 0; }
  computeZones();
  S.players[0].wf = null;
  const LAID = ${o.laid != null ? o.laid : 'LEN'};
  for (let j = 4; j <= 3 + LAID; j++) setRail(tIdx(6, j), true, 0);
  const A = addBuilding(0, 'station', 6, 3, true), B = ${o.b === false ? 'null' : "addBuilding(0, 'station', 6, 4 + LEN, true)"};
  const road = (i, j0, j1) => { for (let j = j0; j <= j1; j++) setRoad(i, j, true, 0); };
  ${o.roads === 'both' ? 'road(7, 3, 3); road(8, 3, 3); road(9, 3, 3); road(10, 2, 82); road(7, 81, 81); road(8, 81, 81); road(9, 81, 81);' : ''}
  ${o.roads === 'split' ? 'road(7, 3, 3); road(8, 3, 3); road(9, 3, 3); road(10, 2, 12); road(7, 81, 81); road(8, 81, 81); road(9, 81, 81); road(10, 70, 82);' : ''}
  const T = ${o.train === false ? 'null' : "addBot(0, 'freight', A.x, A.y + 1)"};
  if (T) { T.bat = 100; enterBuilding(T, A); ${o.cars ? `T.cars = ${JSON.stringify(o.cars)};` : ''} }
  const FA = addBuilding(0, 'charger', 11, 4, true), FB = ${o.chargeB === false ? 'null' : "addBuilding(0, 'charger', 11, 79, true)"};
  const fill = () => { for (const f of [FA, FB]) if (f && !f.dead) { f.stock.fuel = 4; f.energy = 100; } };
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { fill(); simStep(SIM_STEP); if (fn && fn()) return Math.round(S.time); } return -1; };
  const bot = (type, x, y) => { const u = addBot(0, type, x, y); u.x = x + 0.5; u.y = y + 0.5; u.bat = 100; return u; };
  const near = (u, b, r) => Math.hypot(u.x - b.x - 0.5, u.y - b.y - 0.5) <= r;
  Object.assign(globalThis, { L0, A, B, T, FA, FB, step, bot, near, road, LEN });
`;

// ---- 1. Haulers based at a station
if (want(1)) {
  const r = run(mk(), `${STRIP({ roads: 'both', train: false })}
    const hs = []; for (let k = 0; k < 4; k++) hs.push(bot('hauler', 10, 4 + k));
    const based = () => S.bots.filter((u) => !u.dead && u.owner === 0 && u.base === B.id && u.type === 'hauler');
    const ok = applyOrder(0, 'keepHl', [B.id, 2]), cap = (applyOrder(0, 'keepHl', [B.id, 9]), B.keepHl);
    applyOrder(0, 'keepHl', [B.id, 2]);
    const t1 = step(150, () => based().length === 2 && based().every((u) => u.inside === B.id));
    const r1 = { ok, cap, t1, n: based().length };
    // A site by B (its goods in B) and one by A (its goods in A): the based ones carry by B only.
    B.stock.cement = (B.stock.cement || 0) + 30; B.stock.alloy = (B.stock.alloy || 0) + 30;
    A.stock.cement = (A.stock.cement || 0) + 30; A.stock.alloy = (A.stock.alloy || 0) + 30;
    const sb = addBuilding(0, 'depot', 11, 75, false), sa = addBuilding(0, 'depot', 11, 9, false);
    let farDst = 0, nearB = 0;
    step(120, () => {
      for (const u of based()) { const t = u.task; if (t && t.type === 'haul') { if (t.dst === sa.id || t.src === A.id) farDst++; if (t.dst === sb.id) nearB = 1; } }
      return false;
    });
    const r2 = { nearB, farDst, sbInc: sumValues(sb.stock) + (sb.built ? 99 : 0), allNear: based().every((u) => near(u, B, 13)) };
    // the save
    const saved = serializeGame();
    step(10); const h1 = hashState();
    deserializeGame(saved); step(10); const h2 = hashState();
    const o = JSON.parse(saved); o.buildings.find((x) => x.id === B.id).keepHl = 9;
    let rejected = false; try { checkSave(o); } catch (e) { rejected = true; }
    // a lost one replaced, then 0 frees them
    const lost = based()[0]; if (!lost) return { r1, r2, same: h1 === h2, rejected };
    killBot(lost);
    const t3 = step(150, () => based().length === 2);
    applyOrder(0, 'keepHl', [B.id, 0]); step(2);
    return { r1, r2, same: h1 === h2, rejected, t3, freed: based().length, keep: getE(B.id).keepHl ?? 0 };
  `);
  check('haulers: the order caps at 4; two drive out and wait in the far station', r.r1.ok && r.r1.cap === 4 && r.r1.t1 > 0 && r.r1.n === 2, r.r1);
  check('haulers: the based ones carry for the site by their station, never home', r.r2.nearB && !r.r2.farDst && r.r2.allNear, r.r2);
  check('haulers: a save mid-way loads to the same hash; one with 9 based is rejected', r.same && r.rejected, r);
  check('haulers: a lost one is replaced; 0 frees them', r.t3 > 0 && r.freed === 0 && !r.keep, r);
  const w = run(mk(), `${STRIP({ roads: 'both', train: false, chargeB: false })}
    applyOrder(0, 'keepHl', [B.id, 1]);
    return { ch: !!depotCharger(B, HAUL_BASE.reach), home: haulHome(B), dep: haulHome({ type: 'depot' }), lab: haulHome({ type: 'lab' }) };
  `);
  check('haulers: no Fuel Station near is noticed (the panel warns); Depots and stations only', !w.ch && w.home && w.dep && !w.lab, w);
}

// ---- 2. Riding the Troop Car
if (want(2)) {
  const r = run(mk(), `${STRIP({ roads: 'split', cars: { troop: 1 } })}
    const h = bot('hauler', 10, 10), keep = bot('hauler', 10, 4);
    const dry = haulerOut(h, B, true);
    applyOrder(0, 'keepHl', [B.id, 1]);
    let rode = 0, seats = 0;
    const t = step(150, () => { if (h.ferryWait && h.ferryWait.car) { rode = 1; seats = trideSeats(ferryAboard(T)); } return rode && h.inside === B.id; });
    // it works there: goods in B for a site by it
    B.stock.cement = (B.stock.cement || 0) + 30; B.stock.alloy = (B.stock.alloy || 0) + 30;
    const sb = addBuilding(0, 'depot', 11, 75, false);
    let carried = 0;
    step(90, () => { const q = h.task; if (q && q.type === 'haul' && q.dst === sb.id && q.phase === 'toDst') carried = 1; return carried; });
    const saved = serializeGame();
    step(5); const h1 = hashState(); deserializeGame(saved); step(5); const h2 = hashState();
    return { dry, rode, seats, t, inB: h.inside === B.id, based: h.base === B.id, carried, stats: S.players[0].stats.trHl || 0, same: h1 === h2, other: !keep.base, task: T.task && T.task.type };
  `);
  check('ride: a Hauler based at a station its roads don\'t reach rides the Troop Car out (two seats) and lives there', r.dry && r.rode && r.seats === 2 && r.t > 0 && r.based, r);
  check('ride: on arrival it carries on that area\'s roads; the train goes back to its runs', r.carried && r.stats === 1 && r.task !== 'pass', r);
  check('ride: a save after the ride loads to the same hash', r.same, r);
  const mid = run(mk(), `${STRIP({ roads: 'split', cars: { troop: 1 } })}
    const h = bot('hauler', 10, 10);
    applyOrder(0, 'keepHl', [B.id, 1]);
    step(60, () => h.ferryWait && h.ferryWait.car && T.y > 20);
    const saved = serializeGame(), aboard = !!h.ferryWait;
    step(8); const h1 = hashState(); deserializeGame(saved); step(8); const h2 = hashState();
    return { aboard, same: h1 === h2 };
  `);
  check('ride: a save made with the Hauler aboard loads to the same hash', mid.aboard && mid.same, mid);
  const seat = run(mk(), `${STRIP({ roads: 'both', cars: { troop: 1 } })}
    const hs = []; for (let k = 0; k < 13; k++) hs.push(bot('hauler', 10, 4 + k));
    return { one: trideSeat(hs[0]), w: trideSeat(bot('worker', 9, 9)), all: trideSeats(hs.map((u) => u.id)), rider: trainRider(hs[0]), full: (() => { hs[1].carry = 'alloy'; hs[1].carryN = 1; return trainRider(hs[1]); })() };
  `);
  check('ride: a Hauler takes two seats, a Worker one; one with goods aboard doesn\'t ride', seat.one === 2 && seat.w === 1 && seat.all === 26 && seat.rider && !seat.full, seat);
  const quick = (cars) => run(mk(), `${STRIP({ roads: 'both', cars })}
    const h = bot('hauler', 10, 6);
    applyOrder(0, 'keepHl', [B.id, 1]);
    let rode = 0;
    const t = step(200, () => { if (h.ferryWait && h.ferryWait.car) rode = 1; return h.inside === B.id; });
    return { rode, t };
  `);
  const qa = quick({ troop: 1 }), qb = quick(null);
  check(`ride: with a road all the way and driving no slower, it drives (${qa.t} s, ${qb.t} s with no train)`, !qa.rode && qa.t > 0 && qb.t > 0 && qa.t <= qb.t + 1, { qa, qb });
}

// ---- 3. The Track Layer
if (want(3)) {
  const fit = run(mk(), `${STRIP({ b: false, laid: 40 })}
    L0.stock.alloy = (L0.stock.alloy || 0) + 40; L0.stock.cement = (L0.stock.cement || 0) + 40;
    const why = applyOrder(0, 'trainCar', [T.id, 'layer']);
    step(14);
    return { why, layer: !!(T.cars && T.cars.layer), carry: botCarry(T), again: applyOrder(0, 'trainCar', [T.id, 'layer']), noPlan: applyOrder(0, 'trainLay', [T.id, 1]) };
  `);
  check('layer: a Track Layer is paid for and coupled on at a station; it takes a wagon\'s place (42 goods)', fit.why === '' && fit.layer && fit.carry === 42 && fit.again !== '', fit);
  check('layer: Lay track with nothing planned on from its line says so', /Plan track/.test(fit.noPlan), fit);
  const LAY = `${STRIP({ b: false, laid: 40, cars: { layer: 1 } })}
    L0.stock.cement = 200; L0.stock.alloy = 60;
    for (let j = 44; j <= 69; j++) queueRail(0, tIdx(6, j));
    const away = queueRail(0, tIdx(14, 30)); // (a plan not joined to the line: storage pays it as ever)
    step(1);
    const claimed = layerPlans(0).size, laidNow = S.rail[tIdx(6, 44)], other = S.rail[tIdx(14, 30)];
    const c0 = playerGoods(0).cement;
  `;
  const r = run(mk(), `${LAY}
    let loads = 0, ph = '';
    const t = step(200, () => { const q = T.task; if (q && q.type === 'lay' && q.ph === 'load' && ph !== 'load') loads++; ph = q && q.type === 'lay' ? q.ph : ''; return S.rail[tIdx(6, 69)]; });
    step(40);
    let all = true; for (let j = 44; j <= 69; j++) if (!S.rail[tIdx(6, j)]) all = false;
    return { claimed, laidNow, other, t, all, loads, laid: S.players[0].stats.laid || 0, task: T.task && T.task.type, hop: T.hop, used: Math.round(c0 - playerGoods(0).cement), inside: T.inside === A.id };
  `);
  check('layer: track planned on from its line is left for it (storage pays a plan elsewhere as ever)', r.claimed === 26 && !r.laidNow && r.other, r);
  check(`layer: it drives to the end and lays the 26 tiles one by one (done at ${r.t} s), reloading at its station once`, r.all && r.laid === 26 && r.t > 26 * 1.5 && r.loads >= 1, r);
  check('layer: done, it goes back to its station; the Cement it used came from storage through its hopper', r.task !== 'lay' && r.inside && r.used >= 39, r);
  const h = (code) => run(mk(), `${LAY} ${code}`);
  const a = h('step(30); return hashState();'), b = h('step(30); return hashState();');
  check('layer: the same game twice comes out the same', a === b, { a, b });
  const sv = h(`step(20); const sv = serializeGame(), mid = T.task && T.task.type; step(10); const h1 = hashState(); deserializeGame(sv); step(10); return { mid, same: h1 === hashState() };`);
  check('layer: a save mid-lay loads to the same hash', sv.mid === 'lay' && sv.same, sv);
  const off = h(`applyOrder(0, 'trainLay', [T.id, 0]); step(2); return { off: T.layOff, laid: !!S.rail[tIdx(6, 50)], task: T.task && T.task.type };`);
  check('layer: Stop laying leaves the plans to storage again', off.off === 1 && off.laid && off.task !== 'lay', off);
  const strip = h(`step(25); for (let j = 44; j <= 69; j++) if (!S.rail[tIdx(6, j)]) dropWayPlan('railPlan', tIdx(6, j), 0); applyOrder(0, 'trainStrip', [T.id, 'layer']); const c1 = playerGoods(0).cement, hop = Math.floor((T.hop && T.hop.cement) || 0); step(60); return { gone: !(T.cars && T.cars.layer), hop, back: Math.round(playerGoods(0).cement - c1) };`);
  check('layer: removed, what was in its hopper goes back to storage', strip.gone && strip.back >= strip.hop - 1, strip);
}

// ---- 4. Deploy a station
if (want(4)) {
  const DEP = `${STRIP({ b: false, laid: 40, cars: { layer: 1 } })}
    L0.stock.cement = 200; L0.stock.alloy = 60;
    for (let j = 44; j <= 55; j++) queueRail(0, tIdx(6, j));
    step(80, () => S.rail[tIdx(6, 55)] && T.task && T.task.ph === 'home');
    const no = applyOrder(0, 'trainDeploy', [T.id, 14, 30]), why = applyOrder(0, 'trainDeploy', [T.id, 6, 55]);
  `;
  const r = run(mk(), `${DEP}
    const t = step(80, () => { const s = getE(S.bAt[tIdx(6, 56)]); return s && s.built; });
    const s = getE(S.bAt[tIdx(6, 56)]);
    step(3);
    return { no, why, t, type: s && s.type, plat: s ? railPlatforms(s.x, s.y).length : 0, linked: s ? railLinked(A, s) : false, deployed: S.players[0].stats.deployed || 0, task: T.task && T.task.type, deploy: s && s.deploy, unlinked: s ? !!s.unlinked : null };
  `);
  check('deploy: off its line is refused; at the end of what it laid it puts up a Rail Station straight on past the track', /isn't joined|beside/.test(r.no) && r.why === '' && r.t > 0 && r.type === 'station' && r.plat === 1, r);
  check('deploy: the station joins the line, built by the train alone (no Worker on the map)', r.linked && r.deployed === 1 && !r.deploy, r);
  check('deploy: no road to it, but on a railway joined to home: supplied by rail, not "No road to storage"', r.unlinked === false, r);
  const sv = run(mk(), `${DEP}
    step(6, () => T.task && T.task.site); const sv = serializeGame(), mid = !!(T.task && T.task.site);
    step(8); const h1 = hashState(); deserializeGame(sv); step(8);
    return { mid, same: h1 === hashState() };
  `);
  check('deploy: a save mid-build loads to the same hash', sv.mid && sv.same, sv);
}

// ---- 5. End to end: a forward base planted by rail
if (want(5)) {
  const r = run(mk(), `${STRIP({ b: false, laid: 40, cars: { layer: 1, troop: 1 }, chargeB: false })}
    L0.stock.cement = 300; L0.stock.alloy = 80;
    road(7, 3, 3); road(8, 3, 3); road(9, 3, 3); road(10, 3, 12);
    const w = bot('worker', 9, 5), h = bot('hauler', 10, 8);
    // 1. track planned 30 tiles on into empty ground; the Track Layer lays it
    for (let j = 44; j <= 70; j++) queueRail(0, tIdx(6, j));
    const tLaid = step(200, () => S.rail[tIdx(6, 70)]);
    // 2. it puts up a station at the end
    const why = applyOrder(0, 'trainDeploy', [T.id, 6, 70]);
    const tSt = step(80, () => { const s = getE(S.bAt[tIdx(6, 71)]); return s && s.built; });
    const N = getE(S.bAt[tIdx(6, 71)]);
    if (!N) return { tLaid, why, tSt };
    // 3. a Worker and a Hauler based there ride up by Troop Car
    let wRode = 0, hRode = 0;
    const watch = () => { if (w.ferryWait && w.ferryWait.car) wRode = 1; if (h.ferryWait && h.ferryWait.car) hRode = 1; };
    applyOrder(0, 'keepHl', [N.id, 1]);
    step(120, () => { watch(); return h.base === N.id && near(h, N, 3) && !h.ferryWait && T.inside === A.id; });
    applyOrder(0, 'keepWk', [N.id, 1]);
    const tUp = step(200, () => { watch(); return w.base === N.id && near(w, N, 3) && !w.ferryWait; });
    // 4. they work there: road planned by the station, a site off it; its goods in the station
    for (const [i, j] of [[7, 71], [8, 71], [9, 71], [10, 71], [10, 72], [10, 73], [10, 74]]) buildRoad(0, i, j, true);
    const FN = addBuilding(0, 'charger', 11, 70, true); FN.stock.fuel = 4; FN.energy = 100;
    N.stock.cement = (N.stock.cement || 0) + 30; N.stock.alloy = (N.stock.alloy || 0) + 20; N.stock.fiber = (N.stock.fiber || 0) + 20;
    let site = null, carried = 0, builtBy = 0;
    const tWork = step(500, () => {
      if (!site && S.road[tIdx(10, 74)] && S.road[tIdx(7, 71)]) site = addBuilding(0, 'depot', 11, 73, false);
      if (site) { const q = h.task; if (q && q.type === 'haul' && q.dst === site.id && q.src === N.id) carried = 1; if (site.builder === w.id) builtBy = 1; }
      FN.stock.fuel = 4; return site && site.built;
    });
    return { tLaid, why, tSt, tUp, wRode, hRode, roads: !!S.road[tIdx(10, 74)], tWork, carried, builtBy, wBase: w.base === N.id, hBase: h.base === N.id, dbg: site && { st: site.stock, cost: siteCost(site), p: site.progress, wt: w.task, ht: h.task, wb: w.bat, hb: h.bat, unl: site.unlinked, N: N.stock, hx: [h.x, h.y] } };
  `);
  check(`end to end: a Track Layer lays 27 tiles into empty ground (${r.tLaid} s) and puts up a station there (${r.tSt} s)`, r.tLaid > 0 && r.why === '' && r.tSt > 0, r);
  check(`end to end: a Worker and a Hauler based there ride up by Troop Car (${r.tUp} s)`, r.tUp > 0 && r.wRode && r.hRode, r);
  check(`end to end: the Worker lays the road and builds a Depot there, the Hauler carries its goods from the station (${r.tWork} s)`, r.roads && r.tWork > 0 && r.carried && r.builtBy && r.wBase && r.hBase, r);
}

// ---- 6. Ramps and bridges
if (want(6)) {
  const RB = `${STRIP({ b: false, laid: 40, cars: { layer: 1 } })}
    for (let j = 50; j <= 83; j++) for (let i = 1; i <= 18; i++) S.elev[tIdx(i, j)] = 1; // (a one-level cliff between rows 49 and 50)
    for (let j = 58; j <= 60; j++) for (let i = 1; i <= 18; i++) S.terrain[tIdx(i, j)] = T_WATER; // (a water gap, three tiles)
    computeZones();
    L0.stock.cement = 200; L0.stock.alloy = 60; L0.stock.fiber = 20;
    const f0 = playerGoods(0).fiber;
    const rampT = tIdx(6, 49), rail = []; for (let j = 44; j <= 66; j++) rail.push(tIdx(6, j));
    const res = applyOrder(0, 'paths', [{ ramps: [rampT], rail }]);
    const site = getE(S.bAt[rampT]);
    step(2);
    const early = { stock: site ? sumValues(site.stock) : -1, claimed: site ? layerRamp(site) : false, bridge: layerClaims(0, tIdx(6, 59)) };
  `;
  const r = run(mk(), `${RB}
    let rampPh = 0;
    const t = step(300, () => { if (T.task && T.task.ph === 'ramp') rampPh = 1; return S.rail[tIdx(6, 66)]; });
    step(40);
    let all = true; for (let j = 44; j <= 66; j++) if (!S.rail[tIdx(6, j)]) all = false;
    return { res: res.ramps, early, t, rampPh, all, ramp: S.ramp[rampT], ramps: S.players[0].stats.ramps || 0, bots: S.bots.filter((u) => !u.dead && u.owner === 0 && u !== T).length, fiber: Math.round(f0 - playerGoods(0).fiber), task: T.task && T.task.type, inside: T.inside === A.id, laid: S.players[0].stats.laid || 0, water: S.terrain[tIdx(6, 59)] === T_WATER };
  `);
  check('ramps: the Ramp and the bridge on track planned on from its line are left for it (storage pays nothing in)', r.res === 1 && r.early.stock === 0 && r.early.claimed && r.early.bridge, r);
  check(`ramps: the Track Layer alone builds the Ramp and lays on over the cliff and the water to the end (${r.t} s)`, r.t > 0 && r.rampPh && r.all && r.ramp === 1 && r.ramps === 1 && r.bots === 0 && r.water, r);
  check('ramps: the Ramp\'s Fiber came through its hopper; done, it goes back to its station', r.fiber === 1 && r.task !== 'lay' && r.inside, r);
  const h = (code) => run(mk(), `${RB} ${code}`);
  const a = h('step(60); return hashState();'), b = h('step(60); return hashState();');
  check('ramps: the same game twice comes out the same', a === b, { a, b });
  const sv = h(`step(120, () => T.task && T.task.ph === 'ramp' && site.progress > 0.2); const mid = T.task && T.task.ph, p = site.progress, sv = serializeGame(); step(8); const h1 = hashState(); deserializeGame(sv); step(8); return { mid, p, same: h1 === hashState() };`);
  check('ramps: a save mid-Ramp loads to the same hash', sv.mid === 'ramp' && sv.p > 0.2 && sv.same, sv);
  const away = h(`const far = applyOrder(0, 'paths', [{ ramps: [tIdx(14, 49)] }]), s2 = getE(S.bAt[tIdx(14, 49)]); step(3); return { far: far.ramps, claimed: layerRamp(s2), stock: sumValues(s2.stock) };`);
  check('ramps: a Ramp not on its plans is paid from storage as ever', away.far === 1 && !away.claimed && away.stock === 4, away);
}

// ---- 7. Freight Trucks and Tankers based at a station, riding the Troop Car
if (want(7)) {
  const TK = `${STRIP({ roads: 'split', cars: { troop: 1 } })}
    const k = bot('truck', 10, 10); k.bat = 100;
    const dry = haulerOut(k, B, true);
    const ok = applyOrder(0, 'keepHl', [B.id, 9, 'truck']), cap = B.keepTk, bad = applyOrder(0, 'keepHl', [B.id, 1, 'worker']);
    applyOrder(0, 'keepHl', [B.id, 1, 'truck']);
  `;
  const r = run(mk(), `${TK}
    let rode = 0, seats = 0;
    const t = step(150, () => { if (k.ferryWait && k.ferryWait.car) { rode = 1; seats = trideSeats(ferryAboard(T)); } return rode && k.inside === B.id; });
    B.stock.cement = (B.stock.cement || 0) + 40; B.stock.alloy = (B.stock.alloy || 0) + 40;
    const sb = addBuilding(0, 'depot', 11, 75, false);
    let carried = 0;
    step(120, () => { const q = k.task; if (q && q.type === 'haul' && q.dst === sb.id && q.phase === 'toDst') carried = 1; return carried; });
    return { dry, ok, cap, bad, rode, seats, t, based: k.base === B.id, carried, stats: S.players[0].stats.trTkRode || 0, reach: baseReach(k) };
  `);
  check('trucks: the order caps at 2 and takes only a road bot\'s kind', r.ok && r.cap === 2 && !r.bad && r.reach === 20, r);
  check(`trucks: a Freight Truck based at a station its roads don't reach rides the Troop Car out (four seats, ${r.t} s)`, r.dry && r.rode && r.seats === 4 && r.t > 0 && r.based && r.stats === 1, r);
  check('trucks: there it carries on that area\'s roads', r.carried, r);
  const seat = run(mk(), `${STRIP({ roads: 'both', cars: { troop: 1 } })}
    const k = bot('truck', 10, 5), n = bot('tanker', 10, 6), rt = bot('roadtrain', 10, 7);
    return { k: trideSeat(k), n: trideSeat(n), kr: trainRider(k), nr: trainRider(n), rt: trainRider(rt), full: (() => { k.carry = 'alloy'; k.carryN = 1; return trainRider(k); })(),
      six: trideSeats([k, n, bot('hauler', 10, 8), bot('worker', 9, 9)]), rtBase: roadBase(rt) };
  `);
  check('trucks: a Freight Truck or Tanker takes four seats; a Road Train never boards nor is based; one loaded doesn\'t ride', seat.k === 4 && seat.n === 4 && seat.kr && seat.nr && !seat.rt && !seat.full && seat.six === 11 && !seat.rtBase, seat);
  const h = (code) => run(mk(), `${TK} ${code}`);
  const a = h('step(50); return hashState();'), b = h('step(50); return hashState();');
  check('trucks: the same game twice comes out the same', a === b, { a, b });
  const sv = h(`step(80, () => k.ferryWait && k.ferryWait.car && T.y > 20); const aboard = !!k.ferryWait, saved = serializeGame(); step(8); const h1 = hashState(); deserializeGame(saved); step(8);
    const o = JSON.parse(saved); o.buildings.find((x) => x.id === B.id).keepTk = 3; let rejected = false; try { checkSave(o); } catch (e) { rejected = true; }
    return { aboard, same: h1 === hashState(), rejected };`);
  check('trucks: a save made with the truck aboard loads to the same hash; one with 3 based is rejected', sv.aboard && sv.same && sv.rejected, sv);
}

if (want(8)) {
  const go = (roads, sx, sy, secs) => `${STRIP({ roads, cars: { troop: 1 } })}
    const ws = []; for (let k = 0; k < 4; k++) { const w = addBot(0, 'worker', A.x + 4, A.y + 1); w.bat = 100; ws.push(w); }
    A.stock.cement = 60; A.stock.fiber = 30; A.stock.stone = 30; A.stock.alloy = 20;
    const site = addBuilding(0, 'smelter', ${sx}, ${sy}, false); queuePlan('b', site.id, 0);
    let rode = 0, hl = 0, first = -1;
    step(${secs}, () => { if ((S.trides || []).some((R) => R.hl)) hl = 1; for (const w of ws) if (w.ferryWait && w.ferryWait.car) rode = 1; if (first < 0 && ws.some((w) => dist2(w.x, w.y, site.x, site.y) < 9)) first = Math.round(S.time); return first >= 0; });
    return { rode, hl, first, wk: S.players[0].stats.trWk || 0, h: hashState() };`;
  const sp = run(mk(), go('split', 13, 77, 200));
  check(`freight ride: no road between, a Worker rides along with the goods and is there in ${sp.first} s (walking: ~125 s)`, sp.rode && sp.hl && sp.wk >= 1 && sp.first > 0 && sp.first <= 50, sp);
  const bo = run(mk(), go('both', 13, 77, 200));
  check(`freight ride: a road all the way, it walks (${bo.first} s; the ride isn't quicker)`, !bo.rode && bo.first > 0 && bo.first <= 40, bo);
  const sh = run(mk(), go('split', 13, 20, 120));
  check(`freight ride: a site near A is walked to (${sh.first} s)`, !sh.rode && !sh.hl && sh.first > 0, sh);
  const again = run(mk(), go('split', 13, 77, 200));
  check('freight ride: the same game twice comes out the same', again.h === sp.h, { a: sp.h, b: again.h });
}

if (fails) { console.log(`\n${fails} FAILED`); process.exit(1); }
console.log('\nall passed');

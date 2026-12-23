// Headless checks for the Troop Carrier (the owner's design of Dec 1 2026), each with the real game code:
//  1. A far order rides: an Army Group of 24 sent 75 tiles along a road boards the Barracks' carriers on its own, rides
//     and gets there sooner than the same group walking; the carriers come home and park; none is lost.
//  2. A near order walks: the same group sent 15 tiles doesn't ride; nor does a far one with "Ride carriers" off.
//  3. Safety, guns: with an enemy Pulse Turret beside the road short of the flag, the carriers let the group out short
//     of its reach (and its pad) and never drive into it; none is lost.
//  4. Safety, warbots: enemy warbots turning up on the road ahead mid-ride: the convoy lets them out short and drives home.
//  5. The risk: a carrier destroyed with riders aboard takes them with it (counted).
//  6. Saves and lockstep: the same ride played twice hashes the same; a game saved mid-ride and loaded plays on exactly as
//     the original (the same hash); an old save with no rides loads.
//  7. The rival: at Commander a far march rides, and it orders carriers at its Barracks; at Settler neither.
//  8. By hand: robots picked and a right-click on a carrier board it; driven somewhere, they get out and hold there.
//  9. Workers: a Worker sent to a far site rides a carrier when that's quicker (and gets there sooner than walking); a
//     short trip walks; Take Workers aboard (and Workers in a right-click's selection) board by hand, and driven
//     somewhere they get out free for work; the same ride twice hashes the same, and a game saved mid-ride loads to it.
// 10. The player's orders come first: a carrier on a ride of its own accord goes home, or elsewhere, when told to, with those
//     aboard (an Army Group's get out and walk on); Let them out here; Fill with warbots, from the Barracks it is parked at;
//     told where to go while they climb aboard, it sets off once they are; saved and loaded mid-way, the same hash.
// Run: node tools/troop-carrier-test.js [section numbers]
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
const only = process.argv.slice(2).map(Number), on = (n) => !only.length || only.includes(n); // (given numbers: just those sections)
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// A Long haul (Huge) game, the rival frozen unless `think`: a road (pave: 1 concrete, 2 asphalt) from colony p's base `far`
// tiles toward the other's; a Barracks with three carriers by its base; `n` robots of the mix by the base in a group.
const setup = (o) => `
  const lh = SHAPE_PRESETS.findIndex((q) => q.name === 'Long haul');
  newGame({ seed: ${o.seed || 5}, mode: 'versus', size: 3, shape: lh, rough: 0, rich: 3, events: false, murmur: 'off', difficulty: '${o.diff || 'normal'}' });
  ${o.think ? '' : 'S.players[1].aiT = 1e9; S.players[0].aiT = 1e9;'}
  const p = ${o.p || 0}, L = getE(S.players[p].lander), E = getE(S.players[1 - p].lander);
  const d = dist(L.x, L.y, E.x, E.y), far = ${o.far || 75};
  const sp = agSpot(Math.round(L.x + (E.x - L.x) * far / d), Math.round(L.y + (E.y - L.y) * far / d));
  const route = findPath(L.x + 2, L.y + 2, sp[0], sp[1], undefined, {});
  ${o.bare ? '' : `for (const t of route) if (!S.bAt[t] && walkable(t)) { S.road[t] = 1; S.pave[t] = ${o.pave || 1}; }`}
  S.roadVer = (S.roadVer || 0) + 1;
  const bar = preBuild(p, 'barracks', L.x + 3, L.y + 3, { road: true });
  const cars = []; for (let k = 0; k < ${o.cars ?? 3}; k++) { const c = addBot(p, 'carrier', bar.x, bar.y); c.home = bar.id; enterBuilding(c, bar); cars.push(c); }
  const us = []; for (let k = 0; k < ${o.n || 24}; k++) us.push(addBot(p, ${o.mix ? "k % 4 === 3 ? 'bulwark' : 'warbot'" : "'warbot'"}, L.x + 0.5, L.y + 2.5));
  const full = () => { for (const u of S.bots) if (BOTS[u.type].army) u.bat = 100; };
  const step = (n) => { for (let k = 0; k < n; k++) { full(); simStep(SIM_STEP); } };
  Object.assign(globalThis, { p, L, E, sp, route, bar, cars, us, full, step });
`;
// A group of them ordered to Defend area at `at` (default: the far end); `walk`: "Ride carriers" off. Steps until 90%
// of the group stands within 6 tiles of the flag, or `most` s. Records whether anyone rode, the carriers' closest
// approach to `watch` (a building), and the lowest health of a carrier.
const march = (o) => `
  const gid = agNew(p, us.map((u) => u.id)), g = agById(gid);
  ${o.walk ? "applyOrder(p, 'agRide', [gid, 0]);" : ''}
  step(30 * 3);
  const at = ${o.at || 'sp'};
  applyOrder(p, 'agOrder', [gid, 'defend', [at], 6]);
  const t0 = S.time, watch = ${o.watch || 'null'};
  let rode = 0, arrived = -1, near = 99, rides = 0, shortWhy = null, drop = null;
  for (let k = 0; k < 30 * ${o.most || 240}; k++) {
    step(1);
    for (const R of S.rides || []) { if (R.owner === p && !drop) drop = [R.dx, R.dy]; if (R.why) shortWhy = R.why; }
    const r = rallyById(g.flag), m = agMembers(g);
    rode = Math.max(rode, m.filter((u) => u.ferryWait && u.ferryWait.car).length);
    if (watch) for (const c of cars) if (!c.dead && !c.inside) near = Math.min(near, Math.sqrt(dist2(c.x, c.y, watch.x + 0.5, watch.y + 0.5)));
    ${o.during || ''}
    if (Math.abs(r.x - (at[0] + 0.5)) > 0.1 || Math.abs(r.y - (at[1] + 0.5)) > 0.1) continue;
    if (arrived < 0 && m.filter((u) => !u.ferryWait && dist2(u.x, u.y, r.x, r.y) <= 36).length >= 0.9 * m.length) { arrived = S.time - t0; ${o.stop === false ? '' : 'break;'} }
  }
  const P = S.players[p].stats;
  globalThis.res = { arrived: Math.round(arrived), rode, rides: P.rides || 0, short: P.tcShort || 0, lost: P.tcLost || 0, riders: P.tcRiders || 0, shortWhy, drop, near: Math.round(near * 10) / 10,
    alive: us.filter((u) => !u.dead).length, carsAlive: cars.filter((c) => !c.dead).length, route: route.length };
  ${o.tail || 'return res;'}
`;

// ---- 1 and 2. A far order rides, a near one walks
if (on(1) || on(2)) {
  const ride = run(mk(), setup({}) + march({}));
  const walk = run(mk(), setup({}) + march({ walk: true }));
  check(`far: a group of 24 sent ${ride.route} tiles boards the carriers by itself and rides (${ride.rode} aboard at once)`, ride.rides >= 1 && ride.rode >= 20, ride);
  check(`far: riding gets it there sooner than walking (${ride.arrived} s against ${walk.arrived} s)`, ride.arrived > 0 && walk.arrived > 0 && ride.arrived < walk.arrived * 0.85, { ride, walk });
  check('far: with "Ride carriers" off it walks', walk.rides === 0 && walk.rode === 0, walk);
  const mix = run(mk(), setup({ mix: true }) + march({}));
  const mixWalk = run(mk(), setup({ mix: true }) + march({ walk: true }));
  check(`far, a mixed group (Bulwarks set the walking pace): ${mix.arrived} s riding against ${mixWalk.arrived} s walking`, mix.rides >= 1 && mix.arrived > 0 && mix.arrived < mixWalk.arrived * 0.8, { mix, mixWalk });
  const home = run(mk(), setup({}) + march({ tail: 'step(30 * 60); return { parked: cars.filter((c) => !c.dead && c.inside === bar.id).length, trips: cars.filter((c) => c.trip).length, rides: (S.rides || []).length };' }));
  check('far: the carriers come home and park in the bay afterwards', home.parked === 3 && home.trips === 0 && home.rides === 0, home);
  check('far: no carrier lost, nobody lost', ride.lost === 0 && ride.riders === 0 && ride.alive === 24, ride);
  const near = run(mk(), setup({ far: 15 }) + march({ most: 90 }));
  check('near: sent 15 tiles, it walks', near.rides === 0 && near.rode === 0 && near.arrived > 0, near);
}

// ---- 3. Safety: an enemy gun by the road short of the flag
if (on(3)) {
  const gun = `
    const k0 = Math.round(route.length * 0.86), g0 = route[k0];
    let tur = null;
    for (const [di, dj] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2], [1, 0], [0, 1]]) {
      const i = (g0 % S.W) + di, j = ((g0 / S.W) | 0) + dj;
      if (inMap(i, j) && S.terrain[tIdx(i, j)] === T_GROUND && !S.bAt[tIdx(i, j)] && !S.road[tIdx(i, j)]) { tur = addBuilding(1 - p, 'turret', i, j, true); break; }
    }
    tur.stock.crystal = 40; tur.shots = 10;
    updateDanger();
    globalThis.tur = tur;
  `;
  const r = run(mk(), setup({ far: 100 }) + gun + march({ watch: 'tur', stop: false, most: 120, tail: 'return { ...res, reach: gunReach(tur), dropToGun: drop ? Math.round(Math.sqrt(dist2(drop[0] + 0.5, drop[1] + 0.5, tur.x + 0.5, tur.y + 0.5)) * 10) / 10 : null };' }));
  check(`guns: the drop is outside the turret's reach and its pad (${r.dropToGun} tiles from it, reach ${r.reach})`, r.rides >= 1 && r.dropToGun > r.reach + 1, r);
  check(`guns: no carrier came within its reach (closest ${r.near} tiles), none lost`, r.near > r.reach && r.lost === 0 && r.carsAlive === 3, r);
}

// ---- 4. Safety: enemy warbots turn up on the road ahead mid-ride
if (on(4)) {
  const foes = `
    if (!globalThis.sent) { const R = (S.rides || []).find((q) => q.owner === p && q.ph === 'go'); const c = R && getE(R.cs[0]);
      if (c && c.path && c.pi + 18 < c.path.length) { const t = c.path[c.pi + 18]; for (let k = 0; k < 6; k++) { const v = addBot(1 - p, 'warbot', (t % S.W) + 0.5, ((t / S.W) | 0) + 0.5); v.task = { type: 'park', x: t % S.W, y: (t / S.W) | 0 }; } globalThis.sent = S.time; } }
  `;
  const r = run(mk(), setup({}) + march({ during: foes, stop: false, most: 90, tail: 'return { ...res, sent: globalThis.sent || 0 };' }));
  check(`warbots: enemies on the road ahead mid-ride: the convoy lets them out short and none is lost`, r.sent > 0 && r.short >= 1 && r.lost === 0 && r.riders === 0, r);
}

// ---- 5. The risk: a carrier destroyed with riders aboard
if (on(5)) {
  const r = run(mk(), setup({}) + march({ during: `if (!globalThis.boom) { const c = cars.find((v) => !v.dead && v.aboard && v.aboard.length >= 6 && !v.inside); if (c) { globalThis.boom = c.aboard.length; killBot(c); } }`, most: 60, stop: false, tail: 'return { ...res, boom: globalThis.boom || 0 };' }));
  check(`risk: a carrier destroyed with ${r.boom} aboard takes them with it (lost ${r.riders}, ${24 - r.alive} dead)`, r.boom >= 6 && r.riders === r.boom && 24 - r.alive === r.boom && r.lost === 1, r);
}

// ---- 6. Saves and lockstep
if (on(6)) {
  const mid = setup({}) + `
    const gid = agNew(p, us.map((u) => u.id));
    step(30 * 3);
    applyOrder(p, 'agOrder', [gid, 'defend', [sp], 6]);
    for (let k = 0; k < 30 * 60 && !((S.rides || []).some((R) => R.ph === 'go') && S.bots.some((u) => u.ferryWait && u.ferryWait.car)); k++) step(1);
  `;
  const a = run(mk(), `${mid} const save = serializeGame(), riding = S.bots.filter((u) => u.ferryWait && u.ferryWait.car).length; step(30 * 40); return { h: hashState(), save, riding };`);
  const twin = run(mk(), `${mid} step(30 * 40); return { h: hashState() };`);
  check('lockstep: the same ride played twice gives the same hash', twin.h === a.h, { a: a.h, twin: twin.h });
  const b = run(mk(), `newGame({ seed: 1, mode: 'colony', size: 0 }); deserializeGame(${JSON.stringify(a.save)});
    const riding = S.bots.filter((u) => u.ferryWait && u.ferryWait.car).length;
    for (let k = 0; k < 30 * 40; k++) { for (const u of S.bots) if (BOTS[u.type].army) u.bat = 100; simStep(SIM_STEP); } return { h: hashState(), riding };`);
  check(`saves: a game saved mid-ride (${a.riding} aboard) and loaded plays on exactly as the original`, a.riding >= 8 && b.riding === a.riding && a.h === b.h, { a: a.h, b: b.h, ra: a.riding, rb: b.riding });
  const o = JSON.parse(a.save);
  delete o.rides;
  for (const u of o.bots) { delete u.trip; delete u.tripAt; delete u.tripGo; delete u.rode; if (u.ferryWait && u.ferryWait.car) { u.ferryWait = null; u.inside = 0; } if (u.task && u.task.type === 'carry') u.task = null; if (u.aboard) delete u.aboard; }
  const e = run(mk(), `newGame({ seed: 1, mode: 'colony', size: 0 }); let ok = true;
    try { deserializeGame(${JSON.stringify(JSON.stringify(o))}); for (let i = 0; i < 300; i++) simStep(SIM_STEP); } catch (err) { ok = String(err); } return { ok };`);
  check('saves: an old save with no rides loads and plays', e.ok === true, e);
}

// ---- 7. The rival
if (on(7)) {
  const ai = (diff) => setup({ p: 1, diff, think: false, cars: 2, n: 12 }) + `
    S.players[1].ai = true;
    for (const u of us) { u.x = L.x + 0.5; u.y = L.y + 0.5; enterBuilding(u, L); }
    step(30);
    const res = sendToRally(1, sp[0], sp[1], 12, true);
    const rode = (S.rides || []).filter((R) => R.owner === 1).length;
    // its orders at a Barracks with no carriers
    for (const c of cars) killBot(c, true);
    S.time = Math.max(S.time, AI_DEFENCE_AT + 1);
    const me = playerBuildings(1), counts = {}; for (const b of me) counts[b.type] = (counts[b.type] || 0) + 1;
    S.players[1].tcT = 0;
    aiCarriers(1, aiLevel(1), me, counts);
    return { sent: res.sent, rode, ordered: (bar.yard && bar.yard.carrier) || 0 };
  `;
  const hard = run(mk(), ai('hard')), easy = run(mk(), ai('easy'));
  check(`rival, Commander: its far march rides (${hard.rode} ride) and, with the parts to spare, it orders a carrier at its Barracks`, hard.sent >= 10 && hard.rode >= 1 && hard.ordered === 1, hard);
  check('rival, Settler: it walks and orders none', easy.rode === 0 && easy.ordered === 0, easy);
}

// ---- 8. By hand
if (on(8)) {
  const r = run(mk(), setup({}) + `
    step(30);
    const c = cars[0], few = us.slice(0, 6);
    applyOrder(p, 'tcDrive', [c.id, L.x + 1, L.y + 6]);
    step(30 * 8);
    const res = applyOrder(p, 'command', [few.map((u) => u.id), { carrier: c.id }]);
    step(30 * 20);
    const aboard = (c.aboard || []).length;
    const why = applyOrder(p, 'tcDrive', [c.id, sp[0], sp[1]]);
    step(30 * 60);
    const out = few.filter((u) => !u.dead && !u.ferryWait && dist2(u.x, u.y, sp[0] + 0.5, sp[1] + 0.5) < 16 && u.task && u.task.type === 'hold').length;
    return { n: res && res.n, aboard, why, out, home: c.inside === bar.id || !!(c.path && c.goal === tIdx(bar.x, bar.y)) };
  `);
  check(`by hand: picked robots board a carrier (${r.aboard}), and driven there they get out and hold there; it goes home`, r.n === 6 && r.aboard === 6 && r.why === '' && r.out === 6 && r.home, r);
}

// ---- 9. Workers
if (on(9)) {
  // A Worker sent to build a Depot `far` tiles off across open ground, no road (cars: the carriers in the bay).
  const wk = (o) => setup({ n: 1, far: o.far, cars: o.cars, bare: true }) + `
    for (const u of S.bots) if (u.type === 'worker' && u.owner === p && u !== globalThis.w) u.bat = 100;
    const s = addBuilding(p, 'depot', sp[0], sp[1], false), w = addBot(p, 'worker', L.x + 0.5, L.y + 2.5); w.bat = 100;
    step(30);
    goTo(w, s.x, s.y); w.task = { type: 'build', site: s.id, phase: 'go' };
    const t0 = S.time;
    let tcr = 0, rode = 0, t = -1, save = null, riding = 0, kept = 0;
    for (let k = 0; k < 30 * ${o.most || 300}; k++) {
      w.bat = 100; step(1);
      if (w.tcr) tcr = 1;
      if (w.ferryWait && w.ferryWait.car && BOTS[getE(w.ferryWait.ferry).type].troop) { rode = 1; if (w.task && w.task.type === 'build' && w.task.site === s.id) kept = 1; if (${o.save ? 1 : 0} && !save && (S.rides || []).some((R) => R.ph === 'go')) { save = serializeGame(); riding = 1; } }
      if (dist2(w.x, w.y, s.x + 0.5, s.y + 0.5) <= 4 && !w.ferryWait) { t = S.time - t0; break; }
    }
    step(30 * 5);
    return { tcr, rode, kept, t: Math.round(t), wk: S.players[p].stats.tcWk || 0, now: w.tcr || 0, lost: S.players[p].stats.tcLost || 0, rides: (S.rides || []).length, h: hashState(), save, riding };
  `;
  const ride = run(mk(), wk({ far: 75 })), walk = run(mk(), wk({ far: 75, cars: 0 }));
  check(`workers: a Worker sent to a site 75 tiles off across open ground rides a carrier (${ride.t} s against ${walk.t} s walking)`, ride.tcr && ride.rode && ride.wk === 1 && ride.t > 0 && walk.t > 0 && ride.t < walk.t * 0.85, { ride, walk });
  check('workers: it keeps its job aboard and, let out, walks on to the site; the ride is over, nothing lost', ride.kept && ride.t > 0 && !ride.now && ride.rides === 0 && ride.lost === 0, ride);
  const near = run(mk(), wk({ far: 15, most: 120 }));
  check('workers: a short trip (15 tiles) walks', !near.tcr && !near.rode && near.t > 0, near);
  const twin = run(mk(), wk({ far: 75 }));
  check('workers: the same ride played twice gives the same hash', twin.h === ride.h, { a: ride.h, b: twin.h });
  // Saved mid-ride and loaded: plays on exactly as the original.
  const steps = `for (let k = 0; k < 30 * 30; k++) { for (const u of S.bots) if (BOTS[u.type].army || u.type === 'worker') u.bat = 100; simStep(SIM_STEP); } return { h: hashState(), on: S.bots.filter((u) => u.type === 'worker' && u.tcr).length };`;
  const a = run(mk(), wk({ far: 75 }).replace(/for \(let k = 0; k < 30 \* 300[\s\S]*$/, `
    for (let k = 0; k < 30 * 120 && !(w.ferryWait && w.ferryWait.car && (S.rides || []).some((R) => R.ph === 'go')); k++) { w.bat = 100; step(1); }
    const sv = serializeGame(), aboard = w.ferryWait && w.ferryWait.car ? 1 : 0; const r = (() => { ${steps} })(); return { ...r, save: sv, aboard };`));
  const b = run(mk(), `newGame({ seed: 1, mode: 'colony', size: 0 }); deserializeGame(${JSON.stringify(a.save)}); const aboard = S.bots.filter((u) => u.type === 'worker' && u.tcr && u.ferryWait).length; const r = (() => { ${steps} })(); return { ...r, aboard };`);
  check(`workers: a game saved with a Worker aboard a carrier (${b.aboard}) loads and plays on exactly as the original`, a.aboard === 1 && b.aboard === 1 && a.h === b.h, { a: { h: a.h, aboard: a.aboard }, b });
  // By hand: Take Workers aboard, then driven up the road; and a Worker in a right-click's selection.
  const hand = run(mk(), setup({ n: 1 }) + `
    const ws = []; for (let k = 0; k < 3; k++) { const w = addBot(p, 'worker', L.x + 0.5 + k, L.y + 3.5); w.bat = 100; ws.push(w); }
    const wb = () => { for (const u of S.bots) if (u.type === 'worker') u.bat = 100; };
    step(30);
    const c = cars[0], c2 = cars[2], fc = cars[1];
    applyOrder(p, 'tcDrive', [c.id, L.x + 1, L.y + 6]); const s2 = agSpot(L.x + 3, L.y + 4); const d2 = applyOrder(p, 'tcDrive', [c2.id, s2[0], s2[1]]);
    for (let k = 0; k < 30 * 8; k++) { wb(); step(1); }
    // a Worker given in a right-click's selection (ORDERS.command on a carrier)
    const r2 = applyOrder(p, 'command', [[ws[2].id], { carrier: c2.id }]);
    // Take Workers aboard: those near it; none for a carrier far from any
    exitBuilding(fc); fc.x = sp[0] + 0.5; fc.y = sp[1] + 0.5; fc.task = { type: 'wait' };
    const none = applyOrder(p, 'tcWorkers', [fc.id]);
    const n = applyOrder(p, 'tcWorkers', [c.id]);
    for (let k = 0; k < 30 * 20; k++) { wb(); step(1); }
    const w2 = !!(ws[2].ferryWait && ws[2].ferryWait.ferry === c2.id);
    const mine = S.bots.filter((u) => u.type === 'worker' && u.ferryWait && u.ferryWait.ferry === c.id);
    const aboard = mine.length, why = applyOrder(p, 'tcDrive', [c.id, sp[0], sp[1]]);
    let out = -1;
    for (let k = 0; k < 30 * 90 && out < 0; k++) { wb(); step(1); if (mine.every((u) => !u.ferryWait)) out = mine.filter((u) => !u.dead && !u.tcr && !u.task && dist2(u.x, u.y, sp[0] + 0.5, sp[1] + 0.5) < 25).length; }
    return { none, n, aboard, why, out, r2: r2 && r2.n, w2, d2, hand: S.players[p].stats.tcWk || 0 };
  `);
  check(`by hand, Workers: Take Workers aboard boards those near the carrier (${hand.aboard}), not a far carrier's; driven there they get out free`, hand.n >= 3 && hand.aboard === hand.n && typeof hand.none === 'string' && hand.why === '' && hand.out === hand.aboard, hand);
  check('by hand, Workers: a Worker in a right-click\'s selection climbs aboard too', hand.r2 === 1 && hand.w2, hand);
}

// ---- 10. The player's orders come first
if (on(10)) {
  // Twelve warbots right-clicked onto far ground ride of their own accord; stops with the convoy under way.
  const ride = (o = {}) => setup({ n: 12, ...o }) + `
    S.players[p].ai = false;
    step(30);
    const sent = applyOrder(p, 'command', [us.map((u) => u.id), { i: sp[0], j: sp[1] }]);
    const riding = () => (S.rides || []).find((R) => R.ph === 'go' && !R.man);
    for (let k = 0; k < 30 * 60 && !riding(); k++) step(1);
    step(30 * 8);
    const R0 = riding(), c = R0 && getE(R0.cs[0]), other = R0 && getE(R0.cs[1]), mine = c ? ferryAboard(c).slice() : [];
    const near = (u, x, y, d) => dist2(u.x, u.y, x + 0.5, y + 0.5) <= d * d;
  `;
  const home = run(mk(), ride() + `
    const auto = !!R0 && !R0.man && R0.cs.length === 2, n = mine.length, others = other ? ferryAboard(other).length : 0;
    const why = applyOrder(p, 'tcHome', [c.id]), says = carrierDoing(c), on2 = ferryAboard(c).length;
    const bad = []; let sv = '';
    for (let k = 0; k < 30 * 60 && c.inside !== bar.id; k++) { step(1); if (k === 60) sv = serializeGame(); for (const u of mine) if (!u.ferryWait && !u.inside && !near(u, bar.x, bar.y, 6)) bad.push(u.id); }
    step(30 * 6);
    return { auto, n, others, why, says, on2, bad: bad.length, parked: c.inside === bar.id, in: mine.filter((u) => u.inside === bar.id).length, inc: bar.garInc || 0, went: us.filter((u) => !mine.includes(u) && near(u, sp[0], sp[1], 8)).length, h: hashState(), sv, t: S.tick };
  `);
  check(`first: sent home on a ride of its own, it turns back with its ${home.n} aboard, and they go into the Barracks`, home.auto && home.n >= 4 && home.why === '' && home.on2 === home.n && /home/.test(home.says) && home.parked && home.in === home.n && !home.bad && home.inc === 0, { ...home, sv: 0 });
  const back = run(mk(), `newGame({ seed: 1, mode: 'colony', size: 0 }); deserializeGame(${JSON.stringify(home.sv)}); while (S.tick < ${home.t}) { for (const u of S.bots) if (BOTS[u.type].army) u.bat = 100; simStep(SIM_STEP); } return { h: hashState() };`);
  check('first: saved on its way home and loaded, it plays on exactly as the original', back.h === home.h, { a: home.h, b: back.h });
  check('first: the rest of the convoy drives on, and its riders get there', home.others >= 1 && run(mk(), ride() + `applyOrder(p, 'tcHome', [c.id]); const rest = ferryAboard(other).slice(); step(30 * 75); return { ok: rest.length > 0 && rest.every((u) => !u.dead && near(u, sp[0], sp[1], 9)) };`).ok, home.others);
  const bay = run(mk(), setup({ n: 12 }) + `
    S.players[p].ai = false;
    for (const u of us) { exitBuilding(u); u.task = null; enterBuilding(u, bar); u.post = bar.id; }
    applyOrder(p, 'command', [us.map((u) => u.id), { i: sp[0], j: sp[1] }]);
    let c = null; for (let k = 0; k < 30 * 60 && !c; k++) { step(1); c = cars.find((q) => q.trip && q.inside === bar.id && ferryAboard(q).length && rideById(q.trip).cs.length > 1); }
    if (!c) return { none: 1 };
    const R = rideById(c.trip), rest = R.cs.filter((id) => id !== c.id).length, why = applyOrder(p, 'tcHome', [c.id]);
    step(2);
    return { why, rest, on: S.rides.includes(R) ? R.cs.length : 0, off: ferryAboard(c).length };
  `);
  check('first: one carrier of a convoy still loading in the bay sent home: the others go on', bay.none || (bay.why === '' && bay.rest >= 1 && bay.on === bay.rest && bay.off === 0), bay);
  const drive = run(mk(), ride() + `
    const at = agSpot(L.x + 6, L.y + 10), why = applyOrder(p, 'tcDrive', [c.id, at[0], at[1]]);
    step(30 * 45);
    return { n: mine.length, why, held: mine.filter((u) => u.task && u.task.type === 'hold' && near(u, at[0], at[1], 5)).length };
  `);
  check('first: driven somewhere else mid-ride, it goes there and they get out and hold', drive.why === '' && drive.n >= 4 && drive.held === drive.n, drive);
  const out = run(mk(), ride() + `
    const none = applyOrder(p, 'tcOut', [cars.find((q) => q.inside === bar.id).id]), x = c.x, y = c.y, why = applyOrder(p, 'tcOut', [c.id]);
    const off = mine.filter((u) => !u.ferryWait && !u.inside && dist2(u.x, u.y, x, y) <= 25).length;
    step(30 * 120);
    return { none, why, n: mine.length, off, there: mine.filter((u) => near(u, sp[0], sp[1], 9)).length, parked: c.inside === bar.id };
  `);
  check('first: Let them out here lets them out on the spot; they walk on to where they were going, it goes home', typeof out.none === 'string' && out.none && out.why === '' && out.off === out.n && out.there === out.n && out.parked, out);
  // An Army Group's: they get out and walk on to their flag; the group is not paused.
  const grp = run(mk(), setup({ n: 12 }) + `
    S.players[p].ai = false;
    const gid = agNew(p, us.map((u) => u.id)), g = agById(gid);
    step(30 * 3);
    applyOrder(p, 'agOrder', [gid, 'defend', [sp], 6]);
    for (let k = 0; k < 30 * 60 && !(S.rides || []).some((R) => R.ph === 'go'); k++) step(1);
    step(30 * 8);
    const R0 = S.rides.find((R) => R.ph === 'go'), c = getE(R0.cs[0]), mine = ferryAboard(c).slice();
    const why = applyOrder(p, 'tcHome', [c.id]), off = mine.filter((u) => !u.ferryWait).length, paused = !!g.paused;
    step(30 * 110);
    return { g: R0.g === gid, n: mine.length, why, off, paused, parked: c.inside === bar.id, there: mine.filter((u) => dist2(u.x, u.y, sp[0] + 0.5, sp[1] + 0.5) <= 100).length };
  `);
  check("first: an Army Group's ride: they get out and walk on to their flag, the group's order stands, it goes home", grp.g && grp.n >= 4 && grp.why === '' && grp.off === grp.n && !grp.paused && grp.parked && grp.there === grp.n, grp);
  // Fill with warbots, parked at its Barracks: ten in it (two hurt), others about.
  const fill = (then) => setup({ n: 14, cars: 2 }) + `
    S.players[p].ai = false;
    const inn = us.slice(0, 10), rest = us.slice(10);
    for (const u of inn) { exitBuilding(u); u.task = null; enterBuilding(u, bar); u.post = bar.id; u.ammo = botMag(u.type, p); }
    for (const u of rest) { exitBuilding(u); u.x = bar.x + 3.5; u.y = bar.y + 0.5; u.task = null; }
    inn[0].hp = inn[1].hp = 1;
    const c = cars[0], r = applyOrder(p, 'tcArmy', [c.id]);
    ${then}
  `;
  const f1 = run(mk(), fill(`
    const go = applyOrder(p, 'tcDrive', [c.id, sp[0], sp[1]]); // (at once: they are still climbing aboard)
    step(30 * 3);
    const aboard = ferryAboard(c).slice(), left = bar.garrison.length;
    const again = applyOrder(p, 'tcArmy', [c.id]);
    step(30 * 70);
    return { r, go, n: aboard.length, own: aboard.every((u) => inn.includes(u)), hurt: aboard.filter((u) => u === inn[0] || u === inn[1]).length, left, again, held: aboard.filter((u) => u.task && u.task.type === 'hold' && dist2(u.x, u.y, sp[0] + 0.5, sp[1] + 0.5) <= 25).length, parked: c.inside === bar.id || c.goal === tIdx(bar.x, bar.y) };
  `));
  check(`fill: parked at its Barracks it takes ${f1.n} of the ones in it, the fit ones, and told where to go meanwhile, sets off once they are aboard`, f1.r === 8 && f1.go === '' && f1.n === 8 && f1.own && f1.hurt === 0 && f1.left === 2 && typeof f1.again === 'string' && f1.held === 8 && f1.parked, f1);
  const f2 = run(mk(), fill(`
    step(30 * 3);
    const n = ferryAboard(c).length, waits = c.inside === bar.id && carrierDoing(c), why = applyOrder(p, 'tcOut', [c.id]);
    step(30 * 4);
    return { n, waits, why, back: inn.filter((u) => u.inside === bar.id).length, trip: c.trip, rides: S.rides.length };
  `));
  check('fill: loaded in the bay it waits for your order; let out there, they are back in the Barracks', f2.n === 8 && /right-click/.test(f2.waits) && f2.why === '' && f2.back === 10 && !f2.trip && !f2.rides, f2);
  const f3 = run(mk(), fill(`
    step(30 * 3);
    const n = ferryAboard(c).length; destroyBuilding(bar);
    step(30 * 5);
    const w = applyOrder(p, 'tcHome', [c.id]), dr = applyOrder(p, 'tcDrive', [c.id, sp[0], sp[1]]);
    step(30 * 80);
    return { n, w, d: dr, alive: us.filter((u) => !u.dead).length, there: us.filter((u) => dist2(u.x, u.y, sp[0] + 0.5, sp[1] + 0.5) <= 25).length };
  `));
  check('fill: its Barracks destroyed under it, those aboard are safe with it and it still takes orders', f3.n === 8 && typeof f3.w === 'string' && f3.w && f3.d === '' && f3.there === 8, f3);
  const f4 = run(mk(), setup({ n: 6, cars: 1 }) + `
    S.players[p].ai = false;
    for (const u of us) { exitBuilding(u); u.task = null; enterBuilding(u, bar); }
    for (const u of S.bots.slice()) if (BOTS[u.type].army && u.owner === p && !us.includes(u)) killBot(u, true); // (the Command Base's own: it would take those)
    const gid = agNew(p, us.map((u) => u.id)); for (const u of us) { if (u.inside !== bar.id) { exitBuilding(u); enterBuilding(u, bar); } u.task = null; }
    const no = applyOrder(p, 'tcArmy', [cars[0].id]);
    agDisband(agById(gid)); for (const u of us) { exitBuilding(u); u.task = null; u.x = bar.x + 4.5; u.y = bar.y + 0.5; }
    const near2 = applyOrder(p, 'tcArmy', [cars[0].id]);
    for (const u of S.bots.slice()) if (BOTS[u.type].army && u.owner === p) killBot(u, true);
    return { no, near2, none: applyOrder(p, 'tcArmy', [cars[0].id]) };
  `);
  check("fill: never robots of an army (it says so); with none in the Barracks, those standing near it; with none at all, why not", /all in armies/.test(f4.no) && f4.near2 === 6 && /No warbots/.test(f4.none), f4);
}

console.log(fails ? `${fails} check(s) failed` : 'troop carrier: all checks passed');
process.exit(fails ? 1 : 0);

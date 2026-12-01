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
// Run: node tools/troop-carrier-test.js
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
  for (const t of route) if (!S.bAt[t] && walkable(t)) { S.road[t] = 1; S.pave[t] = ${o.pave || 1}; }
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
{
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
{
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
{
  const foes = `
    if (!globalThis.sent) { const R = (S.rides || []).find((q) => q.owner === p && q.ph === 'go'); const c = R && getE(R.cs[0]);
      if (c && c.path && c.pi + 18 < c.path.length) { const t = c.path[c.pi + 18]; for (let k = 0; k < 6; k++) { const v = addBot(1 - p, 'warbot', (t % S.W) + 0.5, ((t / S.W) | 0) + 0.5); v.task = { type: 'park', x: t % S.W, y: (t / S.W) | 0 }; } globalThis.sent = S.time; } }
  `;
  const r = run(mk(), setup({}) + march({ during: foes, stop: false, most: 90, tail: 'return { ...res, sent: globalThis.sent || 0 };' }));
  check(`warbots: enemies on the road ahead mid-ride: the convoy lets them out short and none is lost`, r.sent > 0 && r.short >= 1 && r.lost === 0 && r.riders === 0, r);
}

// ---- 5. The risk: a carrier destroyed with riders aboard
{
  const r = run(mk(), setup({}) + march({ during: `if (!globalThis.boom) { const c = cars.find((v) => !v.dead && v.aboard && v.aboard.length >= 6 && !v.inside); if (c) { globalThis.boom = c.aboard.length; killBot(c); } }`, most: 60, stop: false, tail: 'return { ...res, boom: globalThis.boom || 0 };' }));
  check(`risk: a carrier destroyed with ${r.boom} aboard takes them with it (lost ${r.riders}, ${24 - r.alive} dead)`, r.boom >= 6 && r.riders === r.boom && 24 - r.alive === r.boom && r.lost === 1, r);
}

// ---- 6. Saves and lockstep
{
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
{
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
{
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

console.log(fails ? `${fails} check(s) failed` : 'troop carrier: all checks passed');
process.exit(fails ? 1 : 0);

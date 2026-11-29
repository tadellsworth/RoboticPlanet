// Workers choose jobs by the walk, not the straight line (the owner, Nov 29 2026): dispatch's walkPick.
// A flat field with a long ridge down the middle (two levels up: nobody climbs it), a Fuel Station with Fuel on the
// east side. With the real game code:
//  1. One site just east of the ridge, a Worker just west of it (4 tiles in a straight line, ~45 tiles' walk round the
//     ridge's end) and one 10 tiles east: the east one (the short walk) builds it.
//  2. A shorter ridge. One Worker at 60% charge, two sites: the first (older) one just over the ridge from it, the other a short walk
//     on its own side. It takes the short walk first (it hasn't the charge for the long one and back), charges, then
//     builds the other with the charge to walk back, and never runs flat (below BATTERY.critical) on the way.
//  3. The walk itself: walkTimes round the ridge is the long way, and a road makes it quicker.
//  4. Lockstep: the same game played twice gives the same hash; a save made mid-job loads and plays on the same.
// Run: node tools/walk-dispatch-test.js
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

// The field: 44 x 50 tiles of flat ground north of the Command Base, the ridge at column RX from `top` rows above the
// row CY the tests work on down to the bottom (its north end the only way round), a Fuel Station east of it (at `fx`,
// `fy` from (RX, CY)). Player 0's own robots: only those a test adds.
const FIELD = (top = 33, fx = 6, fy = 4) => `
  newGame({ seed: 5, mode: 'colony', size: 2, rough: 0, rich: 2, events: false, murmur: 'off' });
  const L0 = getE(S.players[0].lander);
  const X0 = 3, Y0 = 3, FW = 44, FH = 50, E = S.elev[tIdx(L0.x, L0.y)];
  for (let j = Y0; j < Y0 + FH; j++) for (let i = X0; i < X0 + FW; i++) {
    if (!inMap(i, j)) throw new Error('field off the map');
    const t = tIdx(i, j);
    if (S.bAt[t]) { const b = getE(S.bAt[t]); if (b && b !== L0) destroyBuilding(b, false, true); }
    S.terrain[t] = T_GROUND; S.elev[t] = E; S.res[t] = 0; S.road[t] = 0; S.ramp[t] = 0;
  }
  const RX = X0 + 14, CY = Y0 + 36;
  for (let j = CY - ${top}; j < Y0 + FH; j++) { const t = tIdx(RX, j); S.elev[t] = E + 2; }
  // (the field's own edges walled off too: the only way round is the ridge's north end)
  for (let j = Y0; j < Y0 + FH; j++) for (const i of [X0, X0 + FW - 1]) S.elev[tIdx(i, j)] = E + 2;
  for (let i = X0; i < X0 + FW; i++) S.elev[tIdx(i, Y0 + FH - 1)] = E + 2;
  computeZones();
  for (const u of S.bots) if (u.owner === 0) u.dead = true;
  S.bots = S.bots.filter((u) => !u.dead);
  for (const b of S.buildings) if (b.owner === 0 && b !== L0 && !b.dead) destroyBuilding(b, false, true);
  const fuel = addBuilding(0, 'charger', RX + ${fx}, CY + ${fy}, true);
  fuel.stock.fuel = 4; fuel.energy = 100;
  const site = (x, y) => { const s = addBuilding(0, 'harvester', x, y, false); const c = siteCost(s); for (const g in c) s.stock[g] = c[g]; return s; };
  const worker = (x, y, bat) => { const u = addBot(0, 'worker', x, y); u.x = x + 0.5; u.y = y + 0.5; u.bat = bat; return u; };
  const lowest = new Map();
  const step = () => { simStep(SIM_STEP); fuel.stock.fuel = 4; for (const u of S.bots) if (u.owner === 0 && u.type === 'worker') lowest.set(u.id, Math.min(lowest.get(u.id) ?? 100, u.bat)); };
  Object.assign(globalThis, { L0, X0, Y0, RX, CY, E, fuel, site, worker, lowest, step });
`;

// ---- 1. Two Workers, one site: the short walk goes.
{
  const r = run(mk(), `
    ${FIELD()}
    const s = site(RX + 2, CY);
    const west = worker(RX - 2, CY, 70), east = worker(RX + 12, CY, 70);
    const walk = (u) => { let w = -1; walkTimes(tIdx(s.x, s.y), 0, 1e9, 1e9, (t, sec) => { if (t === tIdx(Math.floor(u.x), Math.floor(u.y))) { w = sec; return true; } return false; }); return w; };
    const walks = typeof walkTimes === 'function' ? { west: Math.round(walk(west)), east: Math.round(walk(east)) } : null;
    let by = 0;
    for (let k = 0; k < 30 * 20 && !by; k++) { step(); if (s.builder) by = s.builder; }
    let done = -1;
    for (let k = 0; k < 30 * 300 && done < 0; k++) { step(); if (s.built) done = Math.round(S.time); }
    const low = Math.round(Math.min(...lowest.values()));
    return { by: by === east.id ? 'east' : by === west.id ? 'west' : by, done, lowest: low, line: { west: 4, east: 10 }, walk: walks };
  `);
  check('two Workers, one site: the one a short walk away builds it, not the one nearer in a straight line over the ridge', r.by === 'east' && r.walk.west > 3 * r.walk.east && r.done > 0 && r.lowest >= 12, r);
}

// ---- 2. One Worker at 60%, two sites: the short walk first, the long one on a fresh charge, never flat.
{
  const r = run(mk(), `
    ${FIELD(14, 3, -6)}
    const far = site(RX - 3, CY); // (older: first in the queue; 5 tiles from the Worker in a straight line, ~33 tiles' walk)
    const near = site(RX + 12, CY - 2);
    const u = worker(RX + 2, CY, 60);
    let first = 0, farDone = -1, nearDone = -1, charged = false;
    for (let k = 0; k < 30 * 600 && farDone < 0; k++) {
      step();
      if (!first && u.task && u.task.type === 'build') first = u.task.site;
      if (u.task && u.task.type === 'charge') charged = true;
      if (nearDone < 0 && near.built) nearDone = Math.round(S.time);
      if (farDone < 0 && far.built) farDone = Math.round(S.time);
    }
    return { first: first === near.id ? 'near' : first === far.id ? 'far' : first, nearDone, farDone, charged, lowest: Math.round(lowest.get(u.id)), critical: BATTERY.critical };
  `);
  check('one Worker at 60%: it builds the short walk first, then the far site on a fresh charge', r.first === 'near' && r.nearDone > 0 && r.farDone > r.nearDone && r.charged, r);
  check('...and never runs flat on the way', r.lowest >= r.critical, r);
}

// ---- 3. The walk itself.
{
  const r = run(mk(), `
    ${FIELD()}
    const a = tIdx(RX - 2, CY), b = tIdx(RX + 2, CY);
    const time = () => { let w = -1; walkTimes(b, 0, 1e9, 1e9, (t, s) => { if (t === a) { w = s; return true; } return false; }); return w; };
    const off = time();
    // A road round the ridge's end: quicker.
    for (let j = Y0 + 1; j <= CY; j++) { setRoad(RX - 2, j, true, 0); setRoad(RX + 2, j, true, 0); }
    for (let i = RX - 2; i <= RX + 2; i++) setRoad(i, Y0 + 1, true, 0);
    const road = time();
    return { off: Math.round(off), road: Math.round(road), line: 4 / (WORKER_SPEED * OFFROAD_SLOW) };
  `);
  check('walkTimes: round the ridge is the long way (seconds), and a road round it is quicker', r.off > 8 * r.line && r.road > 0 && r.road < r.off / 2, r);
}

// ---- 4. Lockstep: twice the same; a save mid-job plays on the same.
{
  const play = (saveAt) => run(mk(), `
    ${FIELD()}
    site(RX - 3, CY); site(RX + 12, CY - 2); site(RX + 8, CY + 8);
    worker(RX + 2, CY, 60); worker(RX - 6, CY - 4, 80);
    for (let k = 0; k < 30 * 40; k++) step();
    ${saveAt ? `const json = serializeGame(); deserializeGame(json); globalThis.fuel = S.buildings.find((b) => b.type === 'charger' && b.owner === 0);` : ''}
    const backs = S.bots.filter((u) => u.task && u.task.back).length;
    for (let k = 0; k < 30 * 120; k++) { simStep(SIM_STEP); fuel.stock.fuel = 4; }
    return { hash: hashState(), backs };
  `);
  const a = play(false), b = play(false), c = play(true);
  check('lockstep: the same game twice gives the same hash', a.hash === b.hash, { a: a.hash, b: b.hash });
  check('lockstep: a save made mid-job loads and plays on the same', a.hash === c.hash, { a: a.hash, c: c.hash, backs: a.backs });
}

if (fails) { console.log(`walk-dispatch-test: ${fails} failed`); process.exit(1); }
console.log('walk-dispatch-test: ok');

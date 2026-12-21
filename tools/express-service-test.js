// Headless checks for the Express lane's service path and its Ramps (Dec 21 2026): on a corridor with an Express pair
// and no ordinary road, Workers and Haulers go along the lanes' service path (onShoulder) at Asphalt speed, far quicker
// than over the open ground; Freight Trucks along the lane are not slowed by them (they're out of its traffic); a Ramp
// planned for a lane out past build reach (RAMP_PLAN) carries the lane up it once built (b.xd, completeRamp); the same
// run twice ends alike (hashState). Run: node tools/express-service-test.js
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => { const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, Int16Array, sfx: () => {} }; vm.createContext(c); vm.runInContext(source, c); return c; };
const run = (c, code) => vm.runInContext(`(() => { ${code} })()`, c);
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// A flat strip 60 tiles long north of the base: an Express pair (row y0 east, y0 - 1 west), and with `road` an ordinary road beside it.
const SETUP = (lanes) => `
  newGame({ seed: 4, mode: 'colony', size: 5, rough: 0 });
  const L = getE(S.players[0].lander);
  const x0 = Math.min(L.x + 4, S.W - 70), y0 = Math.max(4, L.y - 12), e = S.elev[tIdx(L.x, L.y)];
  for (const b of S.buildings) if (!b.dead && b !== L && b.x >= x0 - 3 && b.x <= x0 + 63 && Math.abs(b.y - y0) <= 4) { b.dead = true; S.bAt[tIdx(b.x, b.y)] = 0; }
  for (let j = y0 - 3; j <= y0 + 3; j++) for (let i = x0 - 2; i <= x0 + 62; i++) { const t = tIdx(i, j); S.terrain[t] = T_GROUND; S.elev[t] = e; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.road[t] = 0; S.pave[t] = 0; }
  if (${lanes}) for (let i = x0; i <= x0 + 59; i++) { setRoad(i, y0, true, 0); setRoad(i, y0 - 1, true, 0); setRoadDir(i, y0, 2); setRoadDir(i, y0 - 1, 4); setPave(i, y0, 3); setPave(i, y0 - 1, 3); S.paveMark[tIdx(i, y0)] = 2; S.paveMark[tIdx(i, y0 - 1)] = 2; }
  computeZones(); computeTerritory(); S.roadVer++; S.topPaveCache = 0;
  for (const u of S.bots) if (!u.dead && u.owner === 0 && !u.inside) u.dead = true;
  Object.assign(globalThis, { x0, y0 });
`;
// Bot of `type` from (x0, y0) 50 tiles east, with `walkers` Workers and Haulers on the lanes meanwhile.
function trip(lanes, type, walkers = 0) {
  const c = mk();
  run(c, SETUP(lanes));
  return JSON.parse(run(c, `
    const put = (type, x, y) => { const u = addBot(0, type, x + 0.5, y + 0.5); u.x = x + 0.5; u.y = y + 0.5; u.task = null; return u; };
    const u = put('${type}', x0, y0), ws = [];
    for (let k = 0; k < ${walkers}; k++) { const w = put(k % 2 ? 'hauler' : 'worker', x0 + 3 + k * 3, y0 - (k % 2)); goTo(w, k % 3 ? x0 + 58 : x0, y0 - (k % 2)); ws.push(w); }
    if (!goTo(u, x0 + 50, y0)) return JSON.stringify({ fail: true });
    const p = u.path.slice();
    let time = 0, shoulder = 0;
    for (let k = 0; k < 30 * 300 && u.path; k++) {
      countTraffic();
      for (const b of [u].concat(ws)) if (b.path) { b.bat = 100; moveAlong(b, SIM_STEP); }
      time += SIM_STEP;
      shoulder = Math.max(shoulder, ws.filter((w) => onShoulder(BOTS[w.type], tIdx(Math.floor(w.x), Math.floor(w.y)))).length);
    }
    return JSON.stringify({ time: Math.round(time * 10) / 10, onLane: p.filter((t) => S.pave[t] === 3).length, arrived: !u.path, shoulder, hash: hashState() });
  `));
}
for (const type of ['worker', 'hauler']) {
  const lane = trip(true, type), open = trip(false, type);
  check(`a ${type} goes along the Express pair's service path (${lane.onLane} lane tiles, ${lane.time} s against ${open.time} s over open ground)`, lane.arrived && lane.onLane >= 45 && lane.time * 3 < open.time, { lane, open });
}
const alone = trip(true, 'truck'), busy = trip(true, 'truck', 12), again = trip(true, 'truck', 12);
check(`a Freight Truck along the lane takes as long with ${busy.shoulder} Workers and Haulers on its service path (${busy.time} s) as alone (${alone.time} s)`, busy.arrived && alone.arrived && busy.shoulder >= 8 && Math.abs(busy.time - alone.time) < 0.2, { alone, busy });
check('the same run twice ends alike', busy.hash === again.hash, { a: busy.hash, b: again.hash });

// A lane climbing a one-level cliff over a pair of Ramps, out past build reach: planned by the paths order, built, the lane runs on up them.
{
  const c = mk();
  run(c, SETUP(false));
  const r = JSON.parse(run(c, `
    // a cliff across the strip 40 tiles out: the east part one level up
    for (let j = y0 - 3; j <= y0 + 2; j++) for (let i = x0 + 40; i <= x0 + 62; i++) S.elev[tIdx(i, j)] += 1;
    S.ramp[tIdx(x0 + 55, y0 + 2)] = 1; // (a slope down from it far along: one area, the bots reach it)
    computeZones();
    const L = getE(S.players[0].lander);
    for (const g of ['cement', 'fiber', 'alloy']) bump(L.stock, g, 400);
    const add = [], express = [];
    for (let i = x0 + 30; i <= x0 + 50; i++) { const a = tIdx(i, y0), b = tIdx(i, y0 - 1); express.push([a, 2], [b, 4]); if (i !== x0 + 40) add.push(a, b); }
    const ramps = [tIdx(x0 + 40, y0), tIdx(x0 + 40, y0 - 1)];
    const far = !inReach(0, ramps[0]);
    const o = applyOrder(0, 'paths', [{ add, ramps, express }]);
    const sites = ramps.map((t) => getE(S.bAt[t])).filter((b) => b && b.type === 'ramp');
    const xd = sites.map((b) => b.xd);
    for (let k = 0; k < 2; k++) for (let t = 0; t < S.W * S.H; t++) if (planBy(t, 0) && !S.road[t] && !S.bAt[t]) layRoad(t, 0);
    for (const b of sites) completeRamp(b);
    for (let t = 0; t < S.W * S.H; t++) if (S.road[t] && S.paveMark[t] === 2) setPave(t % S.W, (t / S.W) | 0, 3);
    computeZones(); S.roadVer++; S.topPaveCache = 0;
    const u = addBot(0, 'truck', x0 + 30.5, y0 + 0.5); u.x = x0 + 30.5; u.y = y0 + 0.5; u.task = null;
    const went = goTo(u, x0 + 50, y0), p = u.path ? u.path.slice() : [];
    for (let k = 0; k < 30 * 60 && u.path; k++) { countTraffic(); u.bat = 100; moveAlong(u, SIM_STEP); }
    return JSON.stringify({ went, far, ramps: o.ramps, xd, lanes: ramps.map((t) => [S.road[t], S.pave[t], S.ramp[t]]), along: p.length && p.every((t) => S.pave[t] === 3), arrived: !u.path });
  `));
  check('a pair of Ramps planned for a lane out past build reach go down with the lane\'s road (RAMP_PLAN)', r.far && r.ramps === 2 && r.xd.join() === '2,4', r);
  check('built, the lane runs on up them, one-way and surfaced, and a truck drives it end to end on the lane', r.lanes[0].join() === '2,3,1' && r.lanes[1].join() === '4,3,1' && r.along && r.arrived, r);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

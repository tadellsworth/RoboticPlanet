// Headless checks for army robots sent home by hand taking a Troop Car train (the owner's ask of Dec 7 2026: troops
// called back from far out walked past trains with Troop Cars). The real game code, on a flat strip with a 77-tile
// line between two Rail Stations (as train-cars-test.js), the train in the east one, a Barracks by the west one:
//  1. C with warbots selected (recallBots), far out by the east station: they ride the train home to their post, and get
//     there well before the same warbots walking (no Troop Car).
//  2. Recall all: the same, by train.
//  3. Not far (a flag 14 tiles off): they walk, no ride.
//  4. A right-click on the far garrison (station them there) and a plain right-click move far down the line ride too.
//  5. The same game twice, with the order, gives the same hash (lockstep).
//  6. The trip estimate counts the waits behind other trains (railWait): on the idle single line it adds nothing; with
//     two other Freight Trains out on it, one standing at a red signal, the ride from A to B is estimated longer.
// Run: node tools/recall-ride-test.js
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

// The strip; a Barracks (K) by the west station; N warbots posted to it, standing on a flag at (fx, fy).
const STRIP = (o = {}) => `const LEN = 77;
  newGame({ seed: 5, mode: 'versus', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  for (const u of S.bots) if (BOTS[u.type].rail || BOTS[u.type].tanker) u.dead = true;
  for (let j = 1; j <= 83; j++) for (let i = 1; i <= 18; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; S.road[t] = 0; }
  computeZones && computeZones();
  for (let j = 4; j <= 3 + LEN; j++) setRail(tIdx(6, j), true, 0);
  const A = addBuilding(0, 'station', 6, 3, true), B = addBuilding(0, 'station', 6, 4 + LEN, true);
  const T = addBot(0, 'freight', B.x, B.y - 1); T.bat = 100; enterBuilding(T, B); // (in the east station, by the warbots)
  ${o.cars === false ? '' : 'T.cars = { troop: 1 };'}
  const K = addBuilding(0, 'barracks', 11, 5, true);
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { for (const u of S.bots) if (BOTS[u.type].army) u.bat = 100; simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const fx = ${o.fx || 11}, fy = ${o.fy || 76};
  const us = []; for (let k = 0; k < ${o.n || 10}; k++) { const u = addBot(0, 'warbot', fx - 2.5 + (k % 5), fy - 1.5 + Math.floor(k / 5)); u.post = K.id; u.ammo = 10; us.push(u); }
  applyOrder(0, 'command', [us.map((u) => u.id), { i: fx, j: fy }]);
  step(4);
  const ids = us.map((u) => u.id);
  // Until most are home (in K, or at (hx, hy)): how long, and the most aboard the train at once.
  const home = (secs, at) => { const t0 = S.time; let most = 0, rode = 0, t = -1;
    step(secs, () => { const n = us.filter((u) => u.ferryWait && u.ferryWait.car).length; most = Math.max(most, n); if (us.some((u) => u.trr)) rode = 1;
      if (us.filter((u) => !u.dead && (at ? !u.ferryWait && dist2(u.x, u.y, at[0] + 0.5, at[1] + 0.5) <= 36 : u.inside === K.id)).length >= 0.9 * us.length) { t = S.time - t0; return true; } });
    return { most, rode, t: Math.round(t), alive: us.filter((u) => !u.dead).length, rides: S.players[0].stats.trRides || 0 }; };
  Object.assign(globalThis, { A, B, T, K, step, us, ids, home });
`;

// ---- 1. C on the selection
{
  const go = (cars) => run(mk(), `${STRIP({ cars })} const n = applyOrder(0, 'recallBots', [ids]); return { n, ...home(240) };`);
  const ride = go(true), walk = go(false);
  check(`C on 10 warbots 70 tiles out: they ride the train home (${ride.most} aboard, ${ride.t} s against ${walk.t} s walking)`, ride.n === 10 && ride.most >= 8 && ride.t > 0 && walk.t > 0 && ride.t < walk.t * 0.85 && ride.alive === 10, { ride, walk });
  check('without a Troop Car they walk', walk.rode === 0 && walk.most === 0, walk);
}
// ---- 2. Recall all
{
  const r = run(mk(), `${STRIP()} const n = applyOrder(0, 'recallAll', []); return { n, ...home(240) };`);
  check(`Recall all: they ride the train home too (${r.most} aboard, ${r.t} s)`, r.n >= 10 && r.most >= 8 && r.t > 0 && r.rides === 1, r);
}
// ---- 3. Not far: they walk
{
  const r = run(mk(), `${STRIP({ fx: 12, fy: 19 })} applyOrder(0, 'recallBots', [ids]); const a = applyOrder(0, 'recallAll', []); return { a, ...home(60) };`);
  check(`14 tiles from home: they walk (${r.t} s), no ride`, r.rode === 0 && r.rides === 0 && r.t > 0, r);
}
// ---- 4. A right-click on a far garrison, and a plain move far
{
  const st = run(mk(), `${STRIP({ fx: 11, fy: 76 })}
    applyOrder(0, 'command', [ids, { i: 11, j: 9 }]); // (back up by the west station first: a plain move ~67 tiles)
    const mv = home(200, [11, 9]);
    step(46); // (a robot that just rode waits TROOP.again s before the next ride)
    const O = addBuilding(0, 'outpost', 11, 78, true);
    const r = applyOrder(0, 'command', [ids, { b: O.id }]);
    const t0 = S.time; let most = 0, t = -1;
    step(240, () => { most = Math.max(most, us.filter((u) => u.ferryWait && u.ferryWait.car).length); if (us.filter((u) => u.inside === O.id).length >= 9) { t = S.time - t0; return true; } });
    return { mv, r, most, t: Math.round(t), rides: S.players[0].stats.trRides || 0 };`);
  check(`a plain right-click move 67 tiles up the line rides the train (${st.mv.most} aboard, ${st.mv.t} s)`, st.mv.most >= 8 && st.mv.t > 0, st);
  check(`a right-click on a far garrison rides the train there (${st.most} aboard, ${st.t} s)`, st.r && st.r.kind === 'station' && st.most >= 8 && st.t > 0 && st.rides === 2, st);
}
// ---- 5. Lockstep
{
  const play = () => run(mk(), `${STRIP()} applyOrder(0, 'recallBots', [ids]); step(60); return hashState();`);
  const a = play(), b = play();
  check('the same game twice gives the same hash', a === b, [a, b]);
}
// ---- 6. Waits behind other trains
{
  const r = run(mk(), `${STRIP()}
    const L = railRoute({ owner: 0, inside: A.id, x: A.x + 0.5, y: A.y + 0.5 }, B.x, B.y), tl = railTime(L, trainSpeed(T));
    const idle = railWait(L, T, [A, B], tl);
    const u = addBot(0, 'freight', 6, 30), v = addBot(0, 'freight', 6, 50); v.rwaitT = 12;
    S.tick++; // (a new tick: the trains on the track looked at again)
    const busy = railWait(L, T, [A, B], tl), self = railWait(L, u, null, tl);
    return { n: L.length, tl: Math.round(tl), idle, busy, self };`);
  check(`the idle line's estimate is unchanged (+${r.idle} s on ${r.tl} s), a busy one's longer (+${r.busy} s)`, r.n > 70 && r.idle === 0 && r.busy >= 2 * 6 + 12 && r.self < r.busy, r);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

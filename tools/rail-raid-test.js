// Headless checks for rail raids (the owner's call, Dec 5 2026; railRaidable, wreckRail, aiRailMend, aiRailSpots), with
// the real game code on a flat strip with a 77-tile line between two Rail Stations (as tools/train-cars-test.js):
//  1. Raiders at a raid flag by the track tear it up, a tile at a time, junction first; the owner is told; a rail bridge
//     is too solid.
//  2. Trains: a Freight Train and a Streamliner running at a fresh gap stop on the track short of it (nothing derails,
//     nothing is destroyed), and run on once the track is re-laid.
//  3. A Troop Car ride cut off ahead: the train stops, its riders get out, nobody is lost.
//  4. The rival re-lays its own torn-up track once the raiders have gone (not under their noses).
//  5. The rival's raids pick the enemy's track where it hurts: a line with trains, a junction by a station.
//  6. Saves and lockstep: a game saved after a rail raid loads and plays on to the same hash.
// Run: node tools/rail-raid-test.js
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

// The strip (columns 1..18, rows 1..83 of a Huge map) held by colony 0, a line down column 6 from row 4 to 80, a Rail
// Station at each end, and one Freight Train in the west one. raid(x, y, n): n of colony 1's warbots holding a raid flag there.
const STRIP = (o = {}) => `
  newGame({ seed: 5, mode: 'versus', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  for (const u of S.bots) if (BOTS[u.type].rail || BOTS[u.type].tanker) u.dead = true;
  for (let j = 1; j <= 83; j++) for (let i = 1; i <= 18; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; S.road[t] = 0; }
  computeZones && computeZones();
  for (let j = 4; j <= 80; j++) setRail(tIdx(6, j), true, 0);
  const A = addBuilding(0, 'station', 6, 3, true), B = addBuilding(0, 'station', 6, 81, true);
  const T = addBot(0, 'freight', A.x, A.y + 1); T.bat = 100; enterBuilding(T, A);
  ${o.cars ? `T.cars = ${JSON.stringify(o.cars)};` : ''}
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { for (const u of S.bots) if (BOTS[u.type].army) u.bat = 100; simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const raid = (x, y, n) => { const r = { id: S.nextId++, owner: 1, x: x + 0.5, y: y + 0.5, raid: true }; S.rallies.push(r); const us = [];
    for (let k = 0; k < n; k++) { const u = addBot(1, 'warbot', x + 0.5 + (k % 2), y + 0.5 + ((k / 2) | 0)); u.bat = 100; u.task = { type: 'hold', rally: r.id, slot: k }; us.push(u); } return { r, us }; };
  const msgs = () => (S.msgs || S.log || []).map((m) => m.text || m.msg || '').join(' | ');
  Object.assign(globalThis, { A, B, T, step, raid, msgs });
`;

// ---- 1. Raiders tear up the track
{
  const r = run(mk(), `${STRIP()}
    setRail(tIdx(7, 40), true, 0); setRail(tIdx(8, 40), true, 0); // (a branch: a junction at (6, 40))
    for (let j = 60; j <= 62; j++) S.terrain[tIdx(6, j)] = T_WATER; // (a rail bridge)
    const jn = railBlocks().junc[tIdx(6, 40)];
    const { us } = raid(7, 41, 3);
    let first = -1; const t0 = S.time;
    step(60, () => { if (first < 0 && !S.rail[tIdx(6, 40)]) first = Math.round(S.time - t0); return !S.rail[tIdx(6, 40)] && !S.rail[tIdx(6, 41)]; });
    const cut = []; for (let j = 37; j <= 43; j++) if (!S.rail[tIdx(6, j)]) cut.push(j);
    const b = raid(8, 61, 3); step(40);
    const P = S.players[0];
    return { jn: !!jn, first, cut, bridge: [60, 61, 62].every((j) => !!S.rail[tIdx(6, j)]), stat: P.stats.railCut || 0, said: P.lastRailRaidMsg > 0, alive: us.filter((u) => !u.dead).length };
  `);
  check(`raid: raiders by the track tear it up, the junction first (in ${r.first} s), then on; the owner is told (${r.stat} tiles)`, r.jn && r.first > 0 && r.cut.includes(40) && r.cut.length >= 2 && r.stat >= 2 && r.said, r);
  check('raid: a rail bridge is too solid to tear up', r.bridge, r);
}

// ---- 2. Trains stop short of a fresh gap and run on once it is re-laid
{
  const go = (stream) => run(mk(), `${STRIP()}
    ${stream ? 'T.stream = 1; T.maxHp = T.hp = 20;' : ''}
    goTo(T, B.x, B.y); T.task = { type: 'home', bld: B.id };
    let cutAt = -1, v = 0;
    step(30, () => { if (T.y > 22 && cutAt < 0) { v = T.vel; cutAt = 40; wreckRail(tIdx(6, 40), 0, 'Raiders are tearing up your railway'); return true; } });
    let maxY = 0, off = 0, still = 0;
    step(8, () => { maxY = Math.max(maxY, T.y); if (!T.inside && !onTrack(T)) off++; if (!T.vel) still = 1; });
    const stopped = { y: Math.round(maxY * 10) / 10, still, off, dead: !!T.dead, hp: T.hp, max: T.maxHp };
    setRail(tIdx(6, 40), true, 0);
    step(2); if (!T.task) { goTo(T, B.x, B.y); T.task = { type: 'home', bld: B.id }; }
    let there = 0; step(40, () => { if (T.inside === B.id || T.y > 78) { there = 1; return true; } });
    return { v: Math.round(v * 10) / 10, stopped, there };
  `);
  for (const [name, r] of [['Freight Train', go(false)], ['Streamliner', go(true)]]) {
    check(`trains: a ${name} running at ${r.v} tiles/s at a fresh gap stops on the track short of it (got to row ${r.stopped.y} of 40), unhurt`, r.stopped.y < 40 && r.stopped.still && !r.stopped.off && !r.stopped.dead && r.stopped.hp === r.stopped.max, r);
    check(`trains: the ${name} runs on once the track is re-laid`, r.there === 1, r);
  }
}

// ---- 3. A Troop Car ride cut off ahead
{
  const r = run(mk(), `${STRIP({ cars: { troop: 1 } })}
    const us = []; for (let k = 0; k < 12; k++) us.push(addBot(0, 'warbot', 9.5 + (k % 6), 8.5 + Math.floor(k / 6)));
    const gid = agNew(0, us.map((u) => u.id)); step(3);
    applyOrder(0, 'agOrder', [gid, 'defend', [[11, 76]], 6]);
    let aboard = 0;
    step(120, () => { if (ferryAboard(T).length >= 8 && !T.inside && T.y > 15) { aboard = ferryAboard(T).length; wreckRail(tIdx(6, 50), 0, 'Raiders'); return true; } });
    step(10);
    const P = S.players[0].stats;
    return { aboard, now: ferryAboard(T).length, lost: P.trLostRiders || 0, alive: us.filter((u) => !u.dead).length, out: us.filter((u) => !u.dead && !u.ferryWait && !u.inside).length, trainAlive: !T.dead, rides: (S.trides || []).length };
  `);
  check(`riders: a ride (${r.aboard} aboard) cut off ahead: the train stops, they get out (${r.out} of 12), nobody lost`, r.aboard >= 8 && r.now === 0 && r.lost === 0 && r.alive === 12 && r.out === 12 && r.trainAlive && r.rides === 0, r);
}

// ---- 4. The rival re-lays its own track
{
  const r = run(mk(), `${STRIP()}
    const P = S.players[0], L = getE(P.lander); P.ai = true; S.difficulty = 'hard';
    L.stock.cement += 40; L.stock.alloy += 20;
    const { us } = raid(8, 40, 2);
    step(40, () => !S.rail[tIdx(6, 40)]);
    const cut = (P.railCut || []).slice();
    aiRailMend(0); const under = !!S.rail[tIdx(6, 40)] || wayPlanBy('railPlan', tIdx(6, 40), 0);
    for (const u of us) killBot(u); step(1);
    aiRailMend(0); step(2);
    return { cut, under: !!under, back: !!S.rail[tIdx(6, 40)], left: (P.railCut || []).length, mend: P.stats.railMend || 0 };
  `);
  check(`rival: its torn-up track (${r.cut.length} tiles) is re-laid once the raiders are gone, not under their noses`, r.cut.length >= 1 && !r.under && r.back && r.left === 0 && r.mend >= 1, r);
}

// ---- 5. The rival's raids pick track where it hurts
{
  const r = run(mk(), `${STRIP()}
    setRail(tIdx(7, 8), true, 0); setRail(tIdx(8, 8), true, 0); setRail(tIdx(7, 50), true, 0); setRail(tIdx(8, 50), true, 0);
    exitBuilding(T); T.x = 6.5; T.y = 30.5;
    const sp = aiRailSpots(1, 0, []);
    const top = sp.slice().sort((a, b) => b.s - a.s)[0];
    T.dead = true; const none = aiRailSpots(1, 0, []).length;
    return { n: sp.length, top: top && [top.t % S.W, (top.t / S.W) | 0], s: top && Math.round(top.s), none };
  `);
  check(`rival raids: track by a station with a junction ranks first (${JSON.stringify(r.top)}); a line no train runs is left be`, r.n > 0 && r.top && r.top[0] === 6 && r.top[1] === 8 && r.none === 0, r);
}

// ---- 6. Saves and lockstep
{
  const mid = `${STRIP()}
    const P = S.players[0]; P.ai = true;
    goTo(T, B.x, B.y); T.task = { type: 'home', bld: B.id };
    raid(8, 40, 2); step(30, () => !S.rail[tIdx(6, 40)]);
  `;
  const a = run(mk(), `${mid} const save = serializeGame(), cut = (P.railCut || []).length; step(20); return { h: hashState(), save, cut };`);
  const twin = run(mk(), `${mid} step(20); return { h: hashState() };`);
  const b = run(mk(), `newGame({ seed: 1, mode: 'colony', size: 0 }); deserializeGame(${JSON.stringify(a.save)}); for (let k = 0; k < 20 * 30; k++) { for (const u of S.bots) if (BOTS[u.type].army) u.bat = 100; simStep(SIM_STEP); } return { h: hashState() };`);
  check(`lockstep: a rail raid played twice gives the same hash; saved after the cut (${a.cut} to re-lay) and loaded, it plays on the same`, a.cut >= 1 && twin.h === a.h && b.h === a.h, { a: a.h, twin: twin.h, b: b.h });
}

console.log(fails ? `${fails} check(s) failed` : 'All rail raid checks passed');
process.exit(fails ? 1 : 0);

#!/usr/bin/env node
// A train never runs over the riders it just let out (the owner's report, Dec 10 2026: "When I moved some warbots via
// train just now it deployed them onto the track, then turned around and went back and ran over some of them").
// Headless, with the real game code, on a flat strip with a 77-tile line between two Rail Stations:
//  1. An Army Group of 24 rides the Troop Car to a flag right beside the far station; once they're off, the train goes
//     back up the line through them: nobody is run over, and no warbot keeps a guard post on the track (offTrackSpot).
//  2. Its own colony's robot standing on the track ahead (parked there): the train brakes for it, then nudges it aside
//     off the track (railShove) and goes on; it lives. An enemy warbot parked on the track is run over as before (railHit).
//  3. Same game twice: same fingerprint.
// Run: node tools/rail-riders-safe-test.js
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c); vm.runInContext(source, c); return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

const STRIP = `
  newGame({ seed: 5, mode: 'versus', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  for (const u of S.bots) if (BOTS[u.type].rail || BOTS[u.type].tanker) u.dead = true;
  for (let j = 1; j <= 83; j++) for (let i = 1; i <= 18; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; S.road[t] = 0; }
  computeZones();
  for (let j = 4; j <= 80; j++) setRail(tIdx(6, j), true, 0);
  const A = addBuilding(0, 'station', 6, 3, true), B = addBuilding(0, 'station', 6, 81, true);
  const T = addBot(0, 'freight', A.x, A.y + 1); T.bat = 100; enterBuilding(T, A); T.cars = { troop: 1 };
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { for (const u of S.bots) if (BOTS[u.type].army) u.bat = 100; simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const back = (to) => { T.task = null; if (goTo(T, to.x, to.y)) T.task = { type: 'home', bld: to.id }; };
`;
const RIDE = `${STRIP}
  const us = []; for (let k = 0; k < 24; k++) us.push(addBot(0, 'warbot', 9.5 + (k % 6), 8.5 + Math.floor(k / 6)));
  const gid = agNew(0, us.map((u) => u.id)); step(3);
  applyOrder(0, 'agOrder', [gid, 'defend', [[7, 76]], 6]);
  let rode = 0, off = -1, sent = 0, h0 = S.railHits || 0;
  step(300, () => {
    if (ferryAboard(T).length) rode = Math.max(rode, ferryAboard(T).length);
    if (rode && !ferryAboard(T).length && off < 0) off = S.time;
    if (off >= 0 && !sent && S.time - off > 3) { sent = 1; back(A); }
    return sent && T.inside === A.id;
  });
  step(20);
  const posts = us.filter((u) => !u.dead && !u.path && S.rail[botTile(u)]).length;
  return { rode, home: T.inside === A.id, alive: us.filter((u) => !u.dead).length, hits: (S.railHits || 0) - h0, posts, h: hashState() };`;
{
  const r = run(mk(), RIDE);
  check(`riders: ${r.rode} warbots ride to a flag by the far station; the train goes back up the line through them: ${r.hits} run over, ${r.alive} of 24 alive`, r.rode >= 20 && r.home && r.hits === 0 && r.alive === 24, r);
  check(`riders: no warbot keeps its guard post on the track (${r.posts})`, r.posts === 0, r);
  const r2 = run(mk(), RIDE);
  check('same game twice: same fingerprint', r2.h === r.h, { a: r.h, b: r2.h });
}
{
  const r = run(mk(), `${STRIP}
    const mine = addBot(0, 'worker', 6.5, 40.5); // (held there till it is nudged: it stands on the track)
    const foe = addBot(1, 'warbot', 6.5, 60.5); foe.task = { type: 'park', x: 6, y: 60 };
    const h0 = S.railHits || 0; back(B);
    let held = 0; step(240, () => { if (!S.railShoves) { mine.x = 6.5; mine.y = 40.5; mine.path = null; mine.task = null; mine.vel = 0; } if (!T.inside && T.vel < 0.05 && Math.abs(T.y - 40) < 4) held = 1; return T.inside === B.id; });
    return { there: T.inside === B.id, held, mine: !mine.dead, mineOff: !S.rail[botTile(mine)], shoves: S.railShoves || 0, foe: !foe.dead, hits: (S.railHits || 0) - h0 };`);
  check(`own robot on the track: the train brakes for it (${r.held}), nudges it aside (${r.shoves}) and gets through; it lives, off the track`, r.there && r.held && r.mine && r.mineOff && r.shoves >= 1, r);
  check('an enemy warbot parked on the track is still run over', !r.foe && r.hits === 1, r);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

#!/usr/bin/env node
// The Terrain routes view (js/routes.js, Shift+R), headless. Ground: a way on foot from your Command Base to a tile
// you point at, over the terrain as it stands (a plain search over walkable ground and existing Ramps): found where
// there is one, none across a cliff with no Ramp, and up an existing Ramp. Aircraft and Ships: their routes and back
// doors as before. Nothing in the game changes (hashState). Run: node tools/routes-test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const files = ['util.js', 'defs.js', 'world.js', 'path.js', 'sim.js', 'ai.js', 'missions.js', 'orders.js', 'routes.js'];
const ctx = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array };
ctx.sfx = () => {};
vm.createContext(ctx);
vm.runInContext(files.map((f) => fs.readFileSync(path.join(root, 'js', f), 'utf8')).join('\n') +
  '\n;globalThis.__ = { newGame, getS: () => S, rtWalk, rtAnalyse, addBuilding, computeZones, hashState, walkable, canStep, tIdx, getE, SHAPE_PRESETS, T_GROUND, T_ROCK };', ctx);
const A = ctx.__;
let fails = 0;
const check = (name, ok, info) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || info === undefined ? '' : '  ' + JSON.stringify(info))); };
const shape = (name) => A.SHAPE_PRESETS.findIndex((p) => p.name === name);
const xy = (S, t) => [t % S.W, (t / S.W) | 0];
// A walk: each step to an orthogonal neighbour the terrain lets a ground robot step to.
const isWalk = (S, p) => p.every((t, k) => {
  if (!k) return true;
  const [a, b] = xy(S, p[k - 1]), [c, e] = xy(S, t);
  return Math.abs(a - c) + Math.abs(b - e) === 1 && A.walkable(t) && A.canStep(p[k - 1], t);
});

// A flat test field round your Command Base: level 1 ground, and a level 3 plateau to the east past a cliff.
A.newGame({ seed: 9, difficulty: 'normal', mode: 'versus', size: 1, rough: 0, shape: 0 });
let S = A.getS();
const L = A.getE(S.players[0].lander), base = A.tIdx(L.x, L.y);
const cliffX = L.x + 8;
for (let j = L.y - 12; j <= L.y + 12; j++) for (let i = L.x - 12; i <= L.x + 24; i++) {
  if (i < 0 || j < 0 || i >= S.W || j >= S.H) continue;
  const t = A.tIdx(i, j);
  S.terrain[t] = A.T_GROUND; S.elev[t] = i >= cliffX ? 2 : 1; S.ramp[t] = 0; S.road[t] = 0; S.res[t] = 0; if (S.ford) S.ford[t] = 0;
}
// a ring of rock round the field, so no way round the cliff
for (let j = L.y - 13; j <= L.y + 13; j++) for (let i = L.x - 13; i <= L.x + 25; i++) {
  if (i < 0 || j < 0 || i >= S.W || j >= S.H) continue;
  if (j === L.y - 13 || j === L.y + 13 || i === L.x - 13 || i === L.x + 25) S.terrain[A.tIdx(i, j)] = A.T_ROCK;
}
A.computeZones();
const near = A.tIdx(L.x + 4, L.y + 5), top = A.tIdx(L.x + 14, L.y);

// 1. A route found on open ground, from your base to the tile, step by step.
let d = A.rtWalk(0, near);
check('a way on foot is found to a tile on the same ground', !!d.path, d.note);
check('it runs from your Command Base to the tile', d.path && d.path[0] === base && d.path[d.path.length - 1] === near);
check('it is a walk, tile by tile, on walkable ground', d.path && isWalk(S, d.path));

// 2. No route up a cliff with no Ramp (nothing added or assumed).
d = A.rtWalk(0, top);
check('no way up a cliff with no Ramp', d.path === null && d.goal === top);

// 3. With an existing Ramp in the cliff, the route takes it.
const rampT = A.tIdx(cliffX - 1, L.y + 6);
S.ramp[rampT] = 1;
d = A.rtWalk(0, top);
check('with a Ramp, the way is found', !!d.path);
check('...and it climbs by that Ramp', d.path && d.path.includes(rampT) && isWalk(S, d.path) && d.path.every((t, k) => !k || Math.abs(S.elev[t] - S.elev[d.path[k - 1]]) <= 1));

{
  const h1 = A.hashState();
  A.rtWalk(0, top); A.rtWalk(0, near); A.rtWalk(0, A.tIdx(L.x - 12, L.y - 12));
  check('nothing in the game changed (hashState)', A.hashState() === h1);
}

// 4. Buildings are ignored: a Wall across the way changes nothing.
const wallT = d.path ? d.path[Math.floor(d.path.length / 2)] : -1;
if (wallT >= 0) A.addBuilding(0, 'wall', ...xy(S, wallT), true);
check('buildings are ignored (a Wall on the way)', !!A.rtWalk(0, top).path);
check('no target: no route, nothing worked out', A.rtWalk(0, -1).path === null);

// 5. Timed on a big cliffy map.
A.newGame({ seed: 5, difficulty: 'normal', mode: 'versus', size: 4, shape: shape('Plateaus') });
S = A.getS();
{
  const E = A.getE(S.players[1].lander), t0 = Date.now();
  for (let k = 0; k < 5; k++) d = A.rtWalk(0, A.tIdx(E.x, E.y));
  console.log(`     (Plateaus ${S.W}x${S.H}: ${((Date.now() - t0) / 5).toFixed(1)} ms a walk here, headless; found: ${!!d.path})`);
  check('Plateaus: a way to the rival\'s base, if any, is a walk', !d.path || isWalk(S, d.path));
}

// 6. Aircraft: everything open, a straight line; a Flak Gun in reach of the way in covers it. Ships: no Port, no route.
{
  const freeNear = (t, r) => {
    const [x, y] = xy(S, t);
    for (let rr = 0; rr <= r; rr++) for (let j = y - rr; j <= y + rr; j++) for (let i = x - rr; i <= x + rr; i++) {
      if (i < 0 || j < 0 || i >= S.W || j >= S.H) continue;
      const u = j * S.W + i;
      if (S.terrain[u] === A.T_GROUND && !S.bAt[u] && !S.road[u] && !S.res[u] && S.owner[u] === 0) return u;
    }
    return -1;
  };
  const da = A.rtAnalyse(0, 'air'), ra = da.routes[0];
  check('Aircraft: a straight route from the rival\'s base, flagged where it comes in', !!ra && ra.state === 'open' && S.owner[ra.entry] === 0);
  if (ra) {
    const f = A.addBuilding(0, 'flak', ...xy(S, freeNear(ra.entry, 3)), true);
    f.stock.ammo = 4;
    const db = A.rtAnalyse(0, 'air');
    check('a Flak Gun covering it clears the warning', db.routes.every((r) => r.state === 'held'), db.routes.map((r) => r.why));
  }
  const ds = A.rtAnalyse(0, 'sea');
  check('Ships: no rival Port, no sea route (and it says so)', ds.routes.length === 0 && /Port/.test(ds.note));
}

console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);

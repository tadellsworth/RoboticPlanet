#!/usr/bin/env node
// Road and rail tunnels on no-one's land (the owner, Dec 7 2026): outside your land road and track go over open ground,
// and now through rock too, as tunnels, from your land, your road or track, or open ground your bots reach; never on a
// rival's land. The scene: a band of rock on no-one's land beside open ground player 0's bots reach. A road tunnel and
// a rail tunnel go in (as the Build button sends them, ORDERS.paths, even sketched from the far end in), Route to finds
// its way through the rock, and the same rock on a rival's land stays shut. Run: node tools/tunnel-noones-test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const src = files.map((f) => fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8')).join('\n');
const ctx = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
vm.createContext(ctx);
vm.runInContext(src, ctx);
const run = (code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, ctx));
let fails = 0;
const check = (name, ok, info) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || info === undefined ? '' : '  ' + JSON.stringify(info))); };

const r = run(`
  newGame({ seed: 5, mode: 'versus', size: 3, rough: 1, rich: 3 });
  S.players[1].aiT = 1e9;
  const L0 = getE(S.players[0].lander), L1 = getE(S.players[1].lander);
  // A row of 9 open, level, empty tiles on no-one's land that player 0's bots reach: 3 stay open ground (the way in),
  // the next 4 become rock (the tunnel), the last 2 open ground beyond.
  const ok = (t) => S.owner[t] < 0 && S.terrain[t] === T_GROUND && !S.res[t] && !S.bAt[t] && !S.road[t] && !S.rail[t] && reachZone(0, t);
  let row = null;
  for (let t = 0; t < S.W * S.H && !row; t++) {
    const i = t % S.W, j = (t / S.W) | 0;
    if (i + 9 >= S.W || j < 3 || j > S.H - 4 || Math.hypot(i - L0.x, j - L0.y) > 30 || Math.hypot(i - L1.x, j - L1.y) < 30) continue;
    const ts = [];
    for (let k = 0; k < 9; k++) { const u = t + k; if (!ok(u) || S.elev[u] !== S.elev[t] || !ok(u - S.W) || !ok(u + S.W)) break; ts.push(u); }
    if (ts.length === 9) row = ts;
  }
  if (!row) return { none: true };
  const rock = row.slice(3, 7);
  for (const t of rock) { S.terrain[t] = T_ROCK; S.terrain[t - S.W] = T_ROCK; S.terrain[t + S.W] = T_ROCK; }
  computeZones();
  const out = {};
  out.canFirst = canRoad(0, rock[0] % S.W, (rock[0] / S.W) | 0);
  out.canDeep = canRoad(0, rock[2] % S.W, (rock[2] / S.W) | 0); // (rock all round it: not yet)
  out.railFirst = railBlocked(0, rock[0]);
  out.railDeep = railBlocked(0, rock[2]);
  // Route to through the rock: from open ground before it into the middle of the rock (the middle row), before anything is planned.
  const rt = pathRoute(0, 'road', [row[1]], rock[2]);
  out.route = rt.tiles ? { n: rt.tiles.length, through: rt.tiles[rt.tiles.length - 1] === rock[2] && rt.tiles.filter((t) => S.terrain[t] === T_ROCK).length >= 2 } : { why: rt.why };
  const rtr = pathRoute(0, 'rail', [row[1]], rock[2]);
  out.railRoute = rtr.tiles ? { n: rtr.tiles.length, through: rtr.tiles[rtr.tiles.length - 1] === rock[2] && rtr.tiles.filter((t) => S.terrain[t] === T_ROCK).length >= 2 } : { why: rtr.why };
  // Plenty of goods, so the plans are paid.
  const st = nearestStoreTo(0, L0.x, L0.y); for (const g of ['cement', 'alloy']) st.stock[g] = 200;
  // A road tunnel, sketched from the far end in (the order retries the deep tiles).
  const add = [rock[3], rock[2], rock[1], rock[0]].map((t) => t - S.W);
  const res = applyOrder(0, 'paths', [{ add }]);
  out.road = { laid: res.laid, why: res.why, planned: add.every((t) => planBy(t, 0)) };
  // A rail tunnel, in order, on the row below.
  const rail = rock.map((t) => t + S.W);
  const rr = applyOrder(0, 'paths', [{ rail }]);
  out.rail = { rails: rr.rails, why: rr.railWhy, planned: rail.every((t) => wayPlanBy('railPlan', t, 0) || S.rail[t]) };
  // The same rock on a rival's land: no tunnel.
  for (const t of rock) S.owner[t] = 1;
  out.rival = { road: canRoad(0, rock[0] % S.W, (rock[0] / S.W) | 0), rail: railBlocked(0, rock[0]) };
  return out;
`);
if (r.none) { console.log('FAIL no scene'); process.exit(1); }
check('a road tunnel can start beside open ground on no-one\'s land', r.canFirst === true, r);
check('a tunnel tile with only rock round it waits for its neighbour', r.canDeep === false, r);
check('a rail tunnel can start there too', r.railFirst === '', r);
check('deep rock refuses track with a reason', /tunnel/.test(r.railDeep), r);
check('a road tunnel sketched from the far end goes in', r.road.laid === 4 && !r.road.why && r.road.planned, r.road);
check('a rail tunnel goes in', r.rail.rails === 4 && !r.rail.why && r.rail.planned, r.rail);
check('Route to (road) goes through the rock', r.route.through === true, r.route);
check('Route to (rail) goes through the rock', r.railRoute.through === true, r.railRoute);
check('no tunnel on a rival\'s land', r.rival.road === false && /rival/.test(r.rival.rail), r.rival);
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);

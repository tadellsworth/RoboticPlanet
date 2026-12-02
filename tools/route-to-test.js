#!/usr/bin/env node
// Route to (Paths → Roads, Bridges or Rail, Z), headless: the owner's report of Dec 2 2026, "the Route To tool has told
// me a couple times that a path exists that goes right off a cliff". On cliffy maps (Plateaus, Three Mesas, Canyon
// maze, the Horde's Long haul) many random routes are asked for, from the road network (and from a spot, for track),
// to open ground and to buildings; each found route is built as a tap plans it (a Ramp at each one-level cliff it
// climbs, where routeWorks and a drag's dragCliff both put it, the same tiles the preview now draws) and then walked
// step by step as robots and trains step (canStep, railStep, a Viaduct's two ends): every route must be walkable, and
// one that ends beside a building must end on a side robots can step into it from (not at the foot of its cliff). Then
// one route with Ramps is planned through the Build button's order (ORDERS.paths), built by Workers, and a Hauler finds
// its way along it. Run: node tools/route-to-test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const src = files.map((f) => fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8')).join('\n');
// The drag's own Ramp chooser (dragCliff in js/ui.js), taken as it is, with a stub plan: it must pick what the preview shows.
const uiSrc = fs.readFileSync(path.join(root, 'js', 'ui.js'), 'utf8');
const m = uiSrc.match(/function dragCliff\([^]*?\n}\n/);
if (!m) throw new Error('no dragCliff in js/ui.js');
const ctx = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
vm.createContext(ctx);
vm.runInContext(src + '\n;var UI = { draft: { ramps: new Set() } };\nfunction draftOp(stroke, t, op) { if (op === \'ramp\') { UI.draft.ramps.add(t); stroke.push({ t, op }); } }\n' + m[0], ctx);
const run = (code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, ctx));
let fails = 0;
const check = (name, ok, info) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || info === undefined ? '' : '  ' + JSON.stringify(info))); };

// 1. Random routes, built as planned, walked.
const QUERY = `
  const out = { q: 0, found: 0, ramps: 0, bad: [], prevDiff: 0, toB: 0 };
  const adj = (p, t) => Math.abs(p % S.W - t % S.W) + Math.abs(((p / S.W) | 0) - ((t / S.W) | 0)) === 1;
  const L = getE(S.players[0].lander);
  let rng = SEED * 7919 + 17;
  const rnd = () => (rng = (rng * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  // A few Depots of player 0's on cliff edges (open ground beside a one-level cliff), to route to.
  const edge = [];
  for (let t = 0; t < S.W * S.H; t++) {
    const i = t % S.W, j = (t / S.W) | 0;
    if (Math.hypot(i - L.x, j - L.y) > 18 || S.terrain[t] !== T_GROUND || S.res[t] || S.bAt[t] || S.road[t] || S.ramp[t]) continue;
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => (inMap(i + a, j + b) ? tIdx(i + a, j + b) : -1)).filter((u) => u >= 0 && S.terrain[u] === T_GROUND);
    if (nb.some((u) => Math.abs(S.elev[u] - S.elev[t]) === 1 && !canStep(t, u)) && nb.some((u) => S.elev[u] === S.elev[t] && !S.bAt[u])) edge.push(t);
  }
  const depots = [];
  for (let k = 0; k < 8 && edge.length; k++) {
    const t = edge.splice(Math.floor(rnd() * edge.length), 1)[0];
    if ([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([a, b]) => S.bAt[t + a + b * S.W])) continue;
    const b = addBuilding(0, 'depot', t % S.W, (t / S.W) | 0, true);
    if (b) depots.push(t);
  }
  computeZones();
  for (const kind of ['road', 'rail']) {
    const rail = kind === 'rail';
    const seeds = [];
    if (rail) seeds.push(tIdx(L.x + 2, L.y + 2));
    else for (let t = 0; t < S.W * S.H; t++) if (S.road[t] && wayOwner(t) === 0) seeds.push(t);
    const T = routeTree(0, kind, seeds, null);
    if (T.why) continue;
    for (let k = 0; k < Q; k++) {
      let goal;
      if (k % 3 === 2 && depots.length) { goal = depots[k % depots.length]; out.toB++; }
      else goal = tIdx(Math.max(0, Math.min(S.W - 1, L.x + Math.round((rnd() * 2 - 1) * 24))), Math.max(0, Math.min(S.H - 1, L.y + Math.round((rnd() * 2 - 1) * 24))));
      out.q++;
      const r = routeFromTree(T, goal, seeds.length);
      if (!r.tiles) continue;
      out.found++;
      const tiles = r.tiles, w = routeWorks(0, kind, tiles, null);
      // The drag's chooser over the same steps picks the same Ramps (the plan a tap makes is what the preview draws).
      UI.draft.ramps = new Set(); const stroke = [];
      for (let q = 1; q < tiles.length; q++) if (adj(tiles[q - 1], tiles[q])) dragCliff(stroke, tiles[q - 1], tiles[q]);
      if (stroke.map((s) => s.t).join() !== w.ramps.join()) out.prevDiff++;
      out.ramps += w.ramps.length;
      const bad = w.steep.map((t) => ['no Ramp can climb here', t]);
      const road0 = S.road.slice(), ramp0 = S.ramp.slice(), rail0 = S.rail.slice();
      for (const t of tiles) { if (rail) { if (!S.bAt[t]) S.rail[t] = 1; } else if (!roadLike(t)) S.road[t] = 1; }
      for (const t of w.ramps) { S.ramp[t] = 1; if (!rail) S.road[t] = 1; }
      for (let q = 1; q < tiles.length; q++) {
        const p = tiles[q - 1], t = tiles[q];
        const ok = !adj(p, t) ? viaLink(p) === t : rail && !S.bAt[p] && !S.bAt[t] ? railStep(p, t) : canStep(p, t);
        if (!ok) bad.push(['a step off a cliff', p, t, S.elev[p], S.elev[t]]);
      }
      if (T.blocks(goal)) { const e = tiles[tiles.length - 1]; if (!canStep(e, goal) && !stepPlan(e, goal)) bad.push(['ends below or above the building', e, goal, S.elev[e], S.elev[goal]]); }
      S.road.set(road0); S.ramp.set(ramp0); S.rail.set(rail0);
      if (bad.length) out.bad.push({ kind, goal: [goal % S.W, (goal / S.W) | 0], why: bad[0][0], at: [bad[0][1] % S.W, (bad[0][1] / S.W) | 0] });
    }
  }
  return out;`;
const shape = (name) => `SHAPE_PRESETS.findIndex((p) => p.name === '${name}')`;
const games = [
  ['Plateaus', 1], ['Plateaus', 2], ['Three Mesas', 1], ['Canyon maze', 3], ['Grand Canyon', 1],
  ['Horde (Long haul)', 1], ['Horde (Long haul)', 2],
];
let tot = { q: 0, found: 0, ramps: 0, bad: 0, prevDiff: 0, toB: 0 };
const t0 = Date.now();
for (const [name, seed] of games) {
  const start = name.startsWith('Horde')
    ? `newGame({ seed: ${seed}, difficulty: 'normal', horde: { level: 'normal', goal: 'endless' } });`
    : `newGame({ seed: ${seed}, difficulty: 'normal', mode: 'versus', size: 2, rough: 3, shape: ${shape(name)} });`;
  const o = run(`${start} S.players[0].ai = false; const SEED = ${seed}, Q = 45; ${QUERY}`);
  tot.q += o.q; tot.found += o.found; tot.ramps += o.ramps; tot.bad += o.bad.length; tot.prevDiff += o.prevDiff; tot.toB += o.toB;
  check(`${name} #${seed}: ${o.found} of ${o.q} routes found (${o.ramps} Ramps), every one walkable once built`, o.bad.length === 0, o.bad.slice(0, 3));
}
check(`the preview's Ramps are the ones a tap plans (${tot.found} routes)`, tot.prevDiff === 0, tot.prevDiff);
check('the routes climb cliffs (Ramps planned) and reach buildings', tot.ramps > 20 && tot.toB > 10, tot);
console.log(`     (${tot.found} routes, ${tot.ramps} Ramps, ${tot.bad} not walkable, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);

// 2. A building on a cliff top, every way up blocked but the foot: Route to says no, rather than a road to the foot.
const lone = run(`newGame({ seed: 1, difficulty: 'normal', mode: 'versus', size: 2, rough: 3, shape: ${shape('Plateaus')} });
  S.players[0].ai = false;
  const L = getE(S.players[0].lander);
  // A spot beside the start (no-one's ground is fine), lift it a level above everything round it: a pillar.
  let t = -1;
  for (let d = 4; d < 12 && t < 0; d++) for (const [a, b] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
    const u = tIdx(L.x + a, L.y + b);
    if (t < 0 && S.terrain[u] === T_GROUND && !S.res[u] && !S.bAt[u] && !S.road[u] && !S.ramp[u] && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([x, y]) => S.terrain[u + x + y * S.W] === T_GROUND && !S.ramp[u + x + y * S.W] && S.elev[u + x + y * S.W] === S.elev[u] && !S.bAt[u + x + y * S.W])) t = u;
  }
  if (t < 0) return { none: true };
  S.elev[t] += 1;
  addBuilding(0, 'depot', t % S.W, (t / S.W) | 0, true);
  computeZones();
  const seeds = []; for (let u = 0; u < S.W * S.H; u++) if (S.road[u] && wayOwner(u) === 0) seeds.push(u);
  const r = pathRoute(0, 'road', seeds, t);
  return { tiles: r.tiles ? r.tiles.length : 0, why: r.why || '' };`);
check('a building up a cliff on every side: no route claimed to the foot of it', !lone.none && !lone.tiles && /cliff/.test(lone.why), lone);

// 3. End to end: a route with Ramps goes in as the Build button sends it (ORDERS.paths), Workers build it, a Hauler
// drives along it.
const e2e = run(`newGame({ seed: 2, difficulty: 'normal', mode: 'versus', size: 2, rough: 3, shape: ${shape('Plateaus')} });
  S.players[0].ai = false; S.players[1].aiT = 1e9;
  const L = getE(S.players[0].lander);
  L.stock.cement = 400; L.stock.alloy = 200; L.stock.stone = 200;
  const seeds = []; for (let u = 0; u < S.W * S.H; u++) if (S.road[u] && wayOwner(u) === 0) seeds.push(u);
  const T = routeTree(0, 'road', seeds, null);
  // The nearest open tile (ours or no-one's) whose route climbs at least one cliff.
  let best = null;
  for (let u = 0; u < S.W * S.H; u++) {
    if (S.owner[u] > 0 || S.terrain[u] !== T_GROUND || S.bAt[u] || S.road[u] || S.res[u]) continue;
    const r = routeFromTree(T, u, seeds.length);
    if (!r.tiles || r.tiles.length > 24) continue;
    const w = routeWorks(0, 'road', r.tiles, null);
    if (w.ramps.length && !w.cross.length && (!best || r.tiles.length < best.tiles.length)) best = { tiles: r.tiles, ramps: w.ramps };
  }
  if (!best) return { none: true };
  const add = best.tiles.filter((t) => !roadLike(t) && !best.ramps.includes(t));
  const res = applyOrder(0, 'paths', [{ ramps: best.ramps, add }]);
  const done = () => best.tiles.every((t) => S.road[t]) && best.ramps.every((t) => S.ramp[t]);
  for (let k = 0; k < 30 * 600 && !done(); k++) { if (k % 30 === 0) { for (const u of S.bots) u.bat = 100; L.stock.cement = 400; L.stock.alloy = 200; } simStep(SIM_STEP); }
  const a = best.tiles[0], b = best.tiles[best.tiles.length - 1];
  const p = findPath(a % S.W, (a / S.W) | 0, b % S.W, (b / S.W) | 0, null, { roadOnly: true });
  return { built: done(), ramps: best.ramps.length, res: { laid: res.laid, ramps: res.ramps, why: res.why, rampWhy: res.rampWhy }, path: !!(p && p.length) };`);
check('end to end: a route with a Ramp is built by Workers and a Hauler drives it', !e2e.none && e2e.built && e2e.path, e2e);

// 4. Lay track to… (a Rail Station's panel): the panel's own trackBetween (js/ui.js) plans track from one station to
// another, starting and ending beside each on a side a train can use; built through the Build button's order
// (ORDERS.paths) by Workers, a Freight Train's route (railRoute) runs from one station's platform to the other's.
const tb = uiSrc.match(/function railStationOf\([^]*?\n}\n/), tb2 = uiSrc.match(/function trackBetween\([^]*?\n}\n/);
if (!tb || !tb2) throw new Error('no trackBetween in js/ui.js');
vm.runInContext('function routeHave() { return null; }\n' + tb[0] + tb2[0], ctx);
const track = run(`newGame({ seed: 2, difficulty: 'normal', mode: 'versus', size: 2, rough: 3, shape: ${shape('Plateaus')} });
  S.players[0].ai = false; S.players[1].aiT = 1e9;
  const L = getE(S.players[0].lander);
  L.stock.cement = 600; L.stock.alloy = 300; L.stock.stone = 200;
  const spot = (lo, hi, ok) => { for (let d = lo; d <= hi; d++) for (let a = -d; a <= d; a++) for (const [i, j] of [[L.x + a, L.y - d], [L.x + a, L.y + d], [L.x - d, L.y + a], [L.x + d, L.y + a]]) if (inMap(i, j) && canPlace(0, 'station', i, j).ok && ok(i, j)) return [i, j]; return null; };
  const sa = spot(3, 6, () => true);
  if (!sa) return { none: 'A' };
  const A = addBuilding(0, 'station', sa[0], sa[1], true);
  computeZones();
  // The far station: the nearest spot 10 or more tiles out whose route from A climbs a cliff (a Ramp), else any route.
  let B = null, r = null, w = null, plain = null;
  spot(10, 20, (i, j) => {
    const b = addBuilding(0, 'station', i, j, true);
    if (!b) return false;
    const q = trackBetween(A, b), qw = q.tiles ? routeWorks(0, 'rail', q.tiles, null) : null;
    if (q.tiles && qw.ramps.length && !qw.cross.length) { B = b; r = q; w = qw; return true; }
    if (q.tiles && !plain && !qw.cross.length) plain = [i, j];
    destroyBuilding(b, false, true);
    return false;
  });
  if (!B && plain) { B = addBuilding(0, 'station', plain[0], plain[1], true); r = trackBetween(A, B); w = routeWorks(0, 'rail', r.tiles, null); }
  if (!B) return { none: 'B' };
  const tiles = r.tiles, first = tiles[0], last = tiles[tiles.length - 1];
  const besideA = stepPlan(first, tIdx(A.x, A.y)) || stepPlan(tIdx(A.x, A.y), first), besideB = stepPlan(last, tIdx(B.x, B.y)) || stepPlan(tIdx(B.x, B.y), last);
  const self = trackBetween(A, A).why || '';
  const rail = tiles.slice(); // (as a tap plans it: track on every tile, a Ramp under it at each cliff)
  const res = applyOrder(0, 'paths', [{ ramps: w.ramps, rail }]);
  const done = () => tiles.every((t) => S.rail[t]) && w.ramps.every((t) => S.ramp[t]);
  for (let k = 0; k < 30 * 900 && !done(); k++) { if (k % 30 === 0) { for (const u of S.bots) u.bat = 100; L.stock.cement = 600; L.stock.alloy = 300; } simStep(SIM_STEP); }
  const path = railRoute({ owner: 0, inside: A.id, x: A.x + 0.5, y: A.y + 0.5 }, B.x, B.y, null, null);
  // A station up a two-level cliff on every side: no route, and it says why.
  const sc = spot(6, 14, (i, j) => [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => inMap(i + a, j + b) && S.terrain[tIdx(i + a, j + b)] === T_GROUND && !S.ramp[tIdx(i + a, j + b)] && !S.bAt[tIdx(i + a, j + b)]));
  let lone = { why: '' };
  if (sc) { S.elev[tIdx(sc[0], sc[1])] += 2; const C = addBuilding(0, 'station', sc[0], sc[1], true); computeZones(); lone = C ? trackBetween(A, C) : { why: 'no C' }; }
  const left = tiles.filter((t) => !S.rail[t]).map((t) => [t % S.W, (t / S.W) | 0, !!S.ramp[t], w.ramps.includes(t), S.res[t], S.railPlan[t], S.bAt[t]]);
  return { left, n: tiles.length, ramps: w.ramps.length, besideA, besideB, self, res: { rails: res.rails, ramps: res.ramps, railWhy: res.railWhy, rampWhy: res.rampWhy }, built: done(), linked: railLinked(A, B), path: path ? path.length : 0, lone: lone.why || '', loneTiles: !!lone.tiles };`);
check('Lay track to: a route from one Rail Station to another, starting and ending beside each', !track.none && track.n > 5 && track.besideA && track.besideB, track);
check('Lay track to: built through the Build order by Workers (Ramps too), the stations are joined and a train can run it', track.built && track.linked && track.path > 0, track);
check('Lay track to: the same station, or one no track can reach, says why', /starts from/.test(track.self) && !track.loneTiles && /cliff|reach/.test(track.lone), { self: track.self, lone: track.lone });

console.log(fails ? `\n${fails} FAILED` : '\nAll passed.');
process.exit(fails ? 1 : 0);

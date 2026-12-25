// The road searches answer right (js/world.js roadReach, routeFrom; Dec 24 2026: they pass over most tiles without asking
// the dear questions of them). Checked against what a cheapest way is, not against another search: in a colony some minutes
// old, on several maps, no tile's cost can be bettered from a tile beside it, and each has one beside it that it comes from.
// Run: node tools/road-reach-test.js
const fs = require('node:fs');
const path = require('node:path');
const source = ['util', 'defs', 'worldmap', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'caves'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
for (const [map, seed, players] of [['Standard', 7, 2], ['Rift', 3, 2], ['Lakes', 5, 2], ['Crossroads', 9, 4]]) {
  const run = new Function('sfx', source + '\nreturn (code) => eval(code);')(() => {});
  const s = JSON.parse(run(`JSON.stringify((() => {
    newGame({ shape: SHAPE_PRESETS.findIndex((x) => x.name === '${map}'), seed: ${seed}, size: 2, rough: 3, players: ${players}, humans: [], mode: 'versus', difficulty: 'hard', murmur: 'off' });
    for (let k = 0; k < 3 * 1800; k++) simStep(SIM_STEP);
    const W = S.W, N = W * mapRows(), bad = []; let tiles = 0, routes = 0, routed = 0;
    const beside = (t) => [t % W ? t - 1 : -1, t % W < W - 1 ? t + 1 : -1, t - W, t + W].filter((u) => u >= 0 && u < N);
    for (let p = 0; p < S.players.length; p++) {
      const open = (t) => passTile(t, p) || canRoad(p, t % W, (t / W) | 0) || (!S.bAt[t] && S.road[t]), step = (a, b) => (roadLikeFor(a, p) && roadLikeFor(b, p) ? canStep(a, b) : stepPlan(a, b));
      const g = roadGoals(p, null), net = roadNet(p), seed = (t) => (net.comp[t] >= 0 && g.nets.has(net.comp[t])) || g.next[t];
      for (const limit of [8, 40, Infinity]) {
        const c = roadReach(p, limit);
        for (let t = 0; t < N; t++) {
          let least = seed(t) ? roadWeight(t, p) : Infinity;
          if (open(t)) for (const u of beside(t)) if (c[u] <= limit && step(u, t)) least = Math.min(least, c[u] + roadWeight(t, p));
          if (c[t] <= limit || least <= limit) { tiles++; if (Math.abs(c[t] - least) > 1e-9) bad.push([p, limit, t, c[t], least]); }
        }
      }
      // A route found on from another (routeFrom) is the one that a search of its own gives.
      const seeds = []; for (let t = 0; t < S.W * S.H; t++) if (seed(t)) seeds.push(t);
      for (const kind of ['road', 'rail']) {
        const F = routeFrom(p, kind, seeds);
        for (let k = 0; k < 12; k++) {
          const goal = Math.floor(hash2(k, p, S.seed) * S.W * S.H), a = pathRoute(p, kind, seeds, goal, undefined, F), b = pathRoute(p, kind, seeds, goal);
          routes++; if (a.tiles) routed++; if (JSON.stringify(a) !== JSON.stringify(b)) bad.push([p, kind, goal]);
          if (a.tiles && a.tiles.some((t, q) => q && kind === 'road' && !roadLikeFor(t, p) && !canRoad(p, t % W, (t / W) | 0, (u) => u === a.tiles[q - 1]) && !bridgeable(t) && !S.bAt[t])) bad.push([p, kind, goal, 'through']);
        }
      }
    }
    return { n: S.players.length, tiles, routes, routed, bad: bad.slice(0, 5) };
  })())`));
  check(`${map}, ${s.n} colonies after 3 minutes: ${s.tiles} tiles' road costs are right, and ${s.routes} routes (${s.routed} with a way) the same found one after another`, !s.bad.length && s.tiles > 500 && s.routed > 5, s);
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exitCode = fails ? 1 : 0;

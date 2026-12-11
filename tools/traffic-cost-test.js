// Headless checks for what traffic costs (TDELAY, trafficCost in js/sim.js): road robots' time lost to traffic is
// counted per road tile and per colony, in the simulation, the same on every device. An AI-vs-AI game plays 6 minutes;
// then the busiest unlit junction of player 0 is forked: one copy gets a traffic light there (by the Junctions order),
// the other not, and after 2.5 more minutes the copy with the light has lost less time there (its crawl gone). The same
// game played twice hashes the same, delay and all; a save loads to the same hash and plays on the same. The traffic
// advisor speaks once for the worst spot and then keeps quiet for TDELAY.every seconds (cut to a minute here).
// The rival's one-way roads (aiOneWay): a pair of colony 1's stretches side by side and a ring round a block are found
// (roadStretch, roadPairOf, aiOneWayRing) and set one way by roadDir orders.
// Run: node tools/traffic-cost-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'].map((m) => fs.readFileSync(path.join(ROOT, 'js', m + '.js'), 'utf8')).join('\n');
const script = new vm.Script(source, { filename: 'terrafall.js' });
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  script.runInContext(c);
  return c;
};
const run = (c, code) => vm.runInContext(`(() => { ${code} })()`, c);
const to = (c, min) => run(c, `const T = Math.round(${min} * 60 / SIM_STEP); while (S.tick < T && S.winner < 0) simStep(SIM_STEP); return S.tick;`);
const load = (json) => { const c = mk(); c.SAVE = json; run(c, 'deserializeGame(SAVE); S.watch = true; delete globalThis.SAVE;'); return c; };
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

const NEW = `newGame({ shape: 0, seed: 4242, size: 1, rough: 1, players: 2, humans: [], mode: 'versus', difficulty: 'hard', style: 'balanced', events: false, murmur: 'off', victory: 'capture' }); S.watch = true;`;
const a = mk(), b = mk();
run(a, NEW); run(b, NEW);
to(a, 6); to(b, 6);
const ha = run(a, 'return hashState() >>> 0;'), hb = run(b, 'return hashState() >>> 0;');
check('the same game twice hashes the same, delay and all', ha === hb, [ha, hb]);
const sum = run(a, 'return S.tdelSum;'), tot = run(a, 'return [0, 1].map((p) => trafficTotals(p));');
check('road time lost to traffic is counted', sum > 0 && tot[0].lost > 0 && tot[0].lost < 1, { sum, tot });
check('Haulers\' trips are timed', tot[0].trip > 2 && tot[0].trip < 300, tot);
console.log('  player 0 loses', (100 * tot[0].lost).toFixed(1) + '% of road time; Hauler trip', tot[0].trip.toFixed(1) + ' s');

// The save: loads to the same hash, and plays on the same.
const json = run(a, 'return serializeGame();');
const c = load(json);
check('a save loads to the same hash', (run(c, 'return hashState() >>> 0;')) === ha);
to(a, 6.5); to(c, 6.5);
check('the loaded game plays on the same', run(a, 'return hashState() >>> 0;') === run(c, 'return hashState() >>> 0;'));
check('a save from before (no delay kept) loads at 0', (() => { const o = JSON.parse(json); delete o.tdel; delete o.tdelSum; for (const P of o.players) { delete P.trf; delete P.tAdv; } const d = load(JSON.stringify(o)); to(d, 6.6); return run(d, 'return S.tdel.length === S.W * S.H * 4;'); })());

// The busiest unlit junction of player 0's (a 4-way one where there is one: the Junctions order puts a light there).
const J = run(a, `const net = roadNet(); let best = -1, bv = 0;
  for (let t = 0; t < S.W * S.H; t++) if (net.junc[t] && !S.lights[t] && !S.over[t] && wayOwner(t) === 0 && tdelRate(t) > bv) { bv = tdelRate(t); best = t; }
  return best;`);
check('player 0 has an unlit junction losing time', J >= 0, J);
const fork = run(a, 'return serializeGame();');
const lit = load(fork), dark = load(fork);
const before = run(dark, `return [tdelRate(${J}), tdelRate(${J}, 1), tdelSpot(${J})];`);
const r = run(lit, `return ORDERS.junction(0, ${J} % S.W, (${J} / S.W) | 0);`); // (the rival pays up front when it can)
run(lit, `if (!S.lights[${J}]) { cancelJunPlan(${J}); S.lights[${J}] = { owner: 0, ph: 0, tm: 0, clr: 0 }; }`);
check('the light is up', run(lit, `return !!S.lights[${J}];`), r);
to(lit, 9); to(dark, 9);
const L = run(lit, `return [tdelRate(${J}), tdelRate(${J}, 1), tdelSpot(${J})];`), D = run(dark, `return [tdelRate(${J}), tdelRate(${J}, 1), tdelSpot(${J})];`);
console.log(`  junction ${J}: at 6.5 min ${before[0].toFixed(1)} s/min (crawl ${before[1].toFixed(1)}); at 9 min unlit ${D[0].toFixed(1)} s/min (crawl ${D[1].toFixed(1)}), spot ${D[2].toFixed(1)}; with a light ${L[0].toFixed(1)} s/min (crawl ${L[1].toFixed(1)}), spot ${L[2].toFixed(1)}`);
check('a light takes away the junction crawl', L[1] < D[1] * 0.5, { L, D });
check('a light makes the junction cost less', L[0] < D[0], { L, D });

// The advisor: player 0 a person (its rival still plays it, the test's stand-in for one); the worst spot gets one
// message, then quiet for TDELAY.every seconds.
const adv = load(fork);
const msgs = run(adv, `S.players[0].ai = false; TDELAY.advise = 1; TDELAY.every = 60; const out = []; const T = S.tick + Math.round(100 / SIM_STEP);
  while (S.tick < T) { simStep(SIM_STEP); for (const m of S.msgs) if (/costs your robots/.test(m.text)) out.push([+S.time.toFixed(1), m.x, m.y, m.text]); S.msgs.length = 0; }
  return out;`);
check('the advisor speaks for the worst spot', msgs.length >= 1 && /^The (junction|road) /.test(msgs[0][3]), msgs);
check('then keeps quiet for a while', msgs.length <= 2 && (msgs.length < 2 || msgs[1][0] - msgs[0][0] >= 60), msgs.map((m) => m[0]));
if (msgs[0]) console.log('  ' + msgs[0][3]);
const quiet = load(fork);
check('no word under the threshold', run(quiet, `S.players[0].ai = false; TDELAY.advise = 1e6; const T = S.tick + 600; let n = 0; while (S.tick < T) { simStep(SIM_STEP); n += S.msgs.filter((m) => /costs your robots/.test(m.text)).length; S.msgs.length = 0; } return n === 0;`));

// The rival's one-way roads (aiOneWay in js/ai.js; roadStretch and roadPairOf in js/world.js, the road panel's own):
// colony 1's road laid round a block 8 by 1 on open ground, two straight stretches side by side joined at both ends.
const ow = load(fork);
const OW = run(ow, `let x0 = -1, y0 = -1;
  for (let j = 4; j < S.H - 8 && x0 < 0; j++) for (let i = 4; i < S.W - 12 && x0 < 0; i++) {
    let free = true;
    for (let dj = -1; dj <= 3 && free; dj++) for (let di = -1; di <= 8 && free; di++) { const t = tIdx(i + di, j + dj); if (S.road[t] || S.bAt[t] || (S.rail && S.rail[t])) free = false; }
    if (free) { x0 = i; y0 = j; }
  }
  for (let i = x0; i <= x0 + 7; i++) { setRoad(i, y0, true, 1); setRoad(i, y0 + 2, true, 1); }
  setRoad(x0, y0 + 1, true, 1); setRoad(x0 + 7, y0 + 1, true, 1);
  const st = roadStretch(tIdx(x0 + 3, y0), 1), pr = roadPairOf(st, 1), sb = pr && roadStretch(pr[0], 1);
  const ring = aiOneWayRing(1, x0 + 3, y0 + 1);
  for (const t of st.tiles.concat(sb ? sb.tiles : [])) S.tdel[t * 4 + 3] = S.tdel[t * 4] = 3000; // (oncoming loss, by hand)
  const best = aiOneWayBest(1, []);
  if (best) best.tiles.forEach((u, k) => applyOrder(1, 'roadDir', [u % S.W, (u / S.W) | 0, best.dirs[k]]));
  return { x0, y0, st: st.tiles.length, axis: st.axis, pair: pr ? pr.length : 0, other: roadStretch(tIdx(x0 + 3, y0), 0).tiles.length, loop: sb ? aiOneWayLoop(st, sb) : false,
    ring: ring ? ring.tiles.length : 0, top: ring ? ring.dirs[ring.tiles.indexOf(tIdx(x0 + 3, y0))] : 0, bottom: ring ? ring.dirs[ring.tiles.indexOf(tIdx(x0 + 3, y0 + 2))] : 0,
    kind: best && best.kind, a: S.road[tIdx(x0 + 3, y0)], b: S.road[tIdx(x0 + 3, y0 + 2)], ends: S.road[tIdx(x0, y0 + 1)], again: !!aiOneWayBest(1, []) };`);
check('roadStretch and roadPairOf find colony 1\'s two stretches side by side, joined at both ends', OW.x0 >= 0 && OW.st === 6 && OW.axis === 0 && OW.pair === 6 && OW.loop, OW);
check('the stretch stops at another colony\'s road', OW.other === 1, OW);
check('the ring round the block is found, clockwise', OW.ring === 18 && OW.top === 2 && OW.bottom === 4, OW);
check('the rival sets the pair one way each by roadDir orders, the joins left two-way', OW.kind === 'pair' && OW.a === 2 && OW.b === 4 && OW.ends === 1, OW);
check('and never picks a road already one-way', !OW.again, OW);

console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);

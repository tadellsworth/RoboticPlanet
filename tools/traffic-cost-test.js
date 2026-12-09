// Headless checks for what traffic costs (TDELAY, trafficCost in js/sim.js): road robots' time lost to traffic is
// counted per road tile and per colony, in the simulation, the same on every device. An AI-vs-AI game plays 6 minutes;
// then the busiest unlit junction of player 0 is forked: one copy gets a traffic light there (by the Junctions order),
// the other not, and after 2.5 more minutes the copy with the light has lost less time there (its crawl gone). The same
// game played twice hashes the same, delay and all; a save loads to the same hash and plays on the same. The traffic
// advisor speaks once for the worst spot and then keeps quiet for TDELAY.every seconds (cut to a minute here).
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

// Routes weigh traffic (TROUTE): on a cleared patch, a trunk road (row 0) and a parallel road three rows down, joined
// at both ends. A road vehicle goes along the trunk while it is free; with eleven unlit cross streets on it, round by the
// parallel road; with lights on them, along the trunk again; with hold-ups measured on the trunk (S.tcg), round. Army
// routes don't weigh traffic.
const lab = mk();
run(lab, NEW.replace('size: 1', 'size: 3')); // (room for the patch)
const way = run(lab, `const W = S.W, H = S.H;
  let ox = -1, oy = -1;
  for (let y = 8; y < H - 20 && ox < 0; y += 4) for (let x = 8; x < W - 40 && ox < 0; x += 4) {
    let ok = true; for (let j = -2; j < 7 && ok; j++) for (let i = -2; i < 30 && ok; i++) if (S.bAt[(y + j) * W + x + i]) ok = false;
    if (ok) { ox = x; oy = y; }
  }
  if (ox < 0) return null;
  for (let j = -2; j < 7; j++) for (let i = -2; i < 30; i++) { const t = (oy + j) * W + ox + i; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.res[t] = 0; S.road[t] = 0; S.ramp[t] = 0; if (S.rail) S.rail[t] = 0; }
  const lay = (i, j) => { const t = (oy + j) * W + ox + i; S.road[t] = 1; S.pave[t] = 1; };
  for (let i = 0; i < 26; i++) { lay(i, 0); lay(i, 3); }
  lay(0, 1); lay(0, 2); lay(25, 1); lay(25, 2);
  S.roadVer++;
  const LAB = { cross: [3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23].map((i) => (oy * W) + ox + i) };
  const via = () => { const p = findPath(ox, oy, ox + 25, oy, undefined, { who: 0, traffic: true, roadOnly: true }); return p ? (p.some((t) => ((t / W) | 0) === oy + 3) ? 'round' : 'trunk') : null; };
  const out = [via()];
  for (const t of LAB.cross) { S.road[t - W] = 1; S.pave[t - W] = 1; S.road[t + W] = 1; S.pave[t + W] = 1; } // (cross streets: a stub each side, so 4-way)
  S.roadVer++;
  out.push(via());
  out.push((() => { const p = findPath(ox, oy, ox + 25, oy, undefined, { who: 0, roadOnly: true }); return p && !p.some((t) => ((t / W) | 0) === oy + 3) ? 'trunk' : 'round'; })());
  for (const t of LAB.cross) S.lights[t] = { owner: 0, ph: 0, tm: 0, clr: 0 };
  out.push(via());
  S.tcg = new Uint8Array(W * H); for (let i = 1; i < 25; i++) S.tcg[oy * W + ox + i] = 32; // (hold-ups: half the time on the trunk lost)
  out.push(via());
  return { out, c0: LAB.cross[0] };`);
check('road routes weigh junctions and hold-ups: free trunk, round 11 unlit crossings, army straight on, lit trunk, round a held-up trunk', way && JSON.stringify(way.out) === '["trunk","round","trunk","trunk","round"]', way);

// The congestion cost from measured hold-ups: none on a quiet tile, more where more of the time is lost, half the old kept.
const tc = run(lab, `const t = ${way ? way.c0 : 0}, N = S.W * S.H; S.tcg = null; countTraffic(); S.heat.fill(0); S.tdel.fill(0); const D = S.tdel;
  S.heat[t] = 20; D[t * 4] = 20 / 60 * TDELAY.fade * 1000 * 0.5; // (half the time lost, the steady state)
  S.heat[t + 1] = 20; D[(t + 1) * 4] = 20 / 60 * TDELAY.fade * 1000 * 0.5; D[(t + 1) * 4 + 1] = D[(t + 1) * 4]; // (all of it the crawl: left out)
  S.heat[t + 2] = 1; D[(t + 2) * 4] = 1e6; // (hardly any traffic: left out)
  trafficRoute(); const a = [S.tcg[t], S.tcg[t + 1], S.tcg[t + 2]]; trafficRoute(); return a.concat(S.tcg[t]);`);
check('the congestion cost: f / (1 - f) of the going, crawl and thin traffic left out, smoothed', JSON.stringify(tc) === '[16,0,0,24]', tc);

// In play: from the fork, a copy that routes without weighing traffic, against one that does; 4 minutes on, the
// colony that weighs it loses no more of its road time (its vehicles round the junctions and hold-ups).
const on = load(fork), off = load(fork);
run(off, 'TROUTE.crawl = 0; trafficRoute = () => {};');
to(on, 10.5); to(off, 10.5);
const lo = run(on, 'return [0, 1].map((p) => trafficTotals(p).lost);'), lf = run(off, 'return [0, 1].map((p) => trafficTotals(p).lost);');
console.log(`  road time lost at 10.5 min: weighing traffic ${lo.map((v) => (100 * v).toFixed(1) + '%').join(', ')}; not ${lf.map((v) => (100 * v).toFixed(1) + '%').join(', ')}`);
check('weighing traffic loses less road time', lo[0] + lo[1] < lf[0] + lf[1], { lo, lf });
check('the route costs are kept in a save', (() => { const j = run(on, 'return serializeGame();'); const d = load(j); return run(d, 'return hashState() >>> 0;') === run(on, 'return hashState() >>> 0;') && run(d, 'return S.tcg ? S.tcg.join() : null;') === run(on, 'return S.tcg ? S.tcg.join() : null;'); })());

console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);

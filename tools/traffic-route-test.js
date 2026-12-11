// Headless checks for routes that weigh traffic (TROUTE, trafficRoute in js/sim.js, findPath's opts.traffic). On a
// cleared patch: a trunk road and a parallel road three rows down, joined at both ends (a detour 6 tiles longer). A
// Hauler sent along goes by the trunk while it is free; once hold-ups are measured on the trunk (S.tdel, as traffic
// counts them) and the slow timer has worked them into route costs (S.tcg), it goes round by the parallel road; once
// the trunk clears, it comes back to it. Unlit junctions cost their crawl, lit ones not; the army doesn't weigh traffic.
// The costs are kept in a save and in hashState.
// Run: node tools/traffic-route-test.js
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
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

const c = mk();
run(c, `newGame({ shape: 0, seed: 4242, size: 3, rough: 1, players: 2, humans: [], mode: 'versus', difficulty: 'hard', style: 'balanced', events: false, murmur: 'off', victory: 'capture' });
  S.watch = true; for (const P of S.players) P.ai = false;
  const W = S.W, H = S.H;
  let ox = -1, oy = -1;
  for (let y = 8; y < H - 20 && ox < 0; y += 4) for (let x = 8; x < W - 40 && ox < 0; x += 4) {
    let ok = true; for (let j = -2; j < 7 && ok; j++) for (let i = -2; i < 30 && ok; i++) if (S.bAt[(y + j) * W + x + i]) ok = false;
    if (ok) { ox = x; oy = y; }
  }
  for (let j = -2; j < 7; j++) for (let i = -2; i < 30; i++) { const t = (oy + j) * W + ox + i; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.res[t] = 0; S.owner[t] = -1; S.road[t] = 0; S.ramp[t] = 0; if (S.rail) S.rail[t] = 0; }
  const lay = (i, j) => { const t = (oy + j) * W + ox + i; S.road[t] = 1; S.pave[t] = 1; };
  for (let i = 0; i < 26; i++) { lay(i, 0); lay(i, 3); }
  lay(0, 1); lay(0, 2); lay(25, 1); lay(25, 2);
  S.roadVer++;
  globalThis.LAB = { ox, oy, trunk: Array.from({ length: 24 }, (_, i) => oy * W + ox + 1 + i) };
  // A Hauler at the trunk's west end, sent to its east end: 'trunk' or 'round' (by the parallel road).
  globalThis.via = (army) => { const u = addBot(0, army ? 'warbot' : 'hauler', ox + 0.5, oy + 0.5); const ok = goTo(u, ox + 25, oy); const p = ok ? u.path.slice() : null; u.dead = true; S.bots = S.bots.filter((b) => b !== u); return p ? (p.some((t) => ((t / W) | 0) === oy + 3) ? 'round' : 'trunk') : null; };
  // Traffic as trafficCost measures it on the trunk: half the time there lost to hold-ups (queues, waits), 20 bot-seconds a minute.
  globalThis.jam = (f) => { for (const t of LAB.trunk) { S.heat[t] = 20; S.tdel[t * 4] = Math.round(20 / 60 * TDELAY.fade * 1000 * f); S.tdel[t * 4 + 1] = 0; } };
  // Seconds of play, the slow timer firing as it comes round (TROUTE.every), the measure held steady.
  globalThis.play = (s, f) => { const T = S.tick + Math.round(s / SIM_STEP); while (S.tick < T) { jam(f); simStep(SIM_STEP); } };
  countTraffic();`);
check('a free trunk: the Hauler goes straight along it', run(c, 'return via();') === 'trunk');
run(c, 'play(TROUTE.every + 1, 0.5);');
const cost = run(c, 'return S.tcg ? S.tcg[LAB.trunk[5]] : 0;');
check('the slow timer turns the trunk\'s hold-ups into a route cost', cost > 0, cost);
check('the trunk jammed: the Hauler takes the free detour', run(c, 'return via();') === 'round');
check('the army doesn\'t weigh traffic: a Warbot keeps to the trunk', run(c, 'return via(true);') === 'trunk');
// The save keeps the costs: it loads to the same hash and the same costs.
const json = run(c, 'return serializeGame();');
const d = mk(); d.SAVE = json; run(d, 'deserializeGame(SAVE); delete globalThis.SAVE;');
check('the route costs are kept in a save and in hashState', run(d, 'return hashState() >>> 0;') === run(c, 'return hashState() >>> 0;') && run(d, 'return S.tcg.join();') === run(c, 'return S.tcg.join();'));
check('hashState sees the route costs', run(c, 'const h = hashState() >>> 0; const s = S.tcgSum; S.tcgSum++; const h2 = hashState() >>> 0; S.tcgSum = s; return h !== h2;'));
// The jam clears: within a few turns of the timer the cost fades away and the Hauler is back on the trunk.
let back = -1;
for (let k = 1; k <= 6 && back < 0; k++) { run(c, 'play(TROUTE.every, 0);'); if (run(c, 'return via();') === 'trunk') back = k; }
check('the trunk clear again: the Hauler comes back to it within a few refreshes', back > 0 && back <= 3, back);
run(c, 'play(TROUTE.every * 6, 0);');
check('a cleared road\'s cost fades to nothing', run(c, 'return LAB.trunk.every((t) => !S.tcg[t]);'));
// Unlit junctions: eleven cross streets on the trunk send the Hauler round; lit, it is back on the trunk.
const jn = run(c, `const W = S.W, cross = [3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23].map((i) => LAB.oy * W + LAB.ox + i);
  for (const t of cross) { S.road[t - W] = 1; S.pave[t - W] = 1; S.road[t + W] = 1; S.pave[t + W] = 1; }
  S.roadVer++;
  const a = via(), army = via(true);
  for (const t of cross) S.lights[t] = { owner: 0, ph: 0, tm: 0, clr: 0 };
  return [a, army, via()];`);
check('eleven unlit crossings: round; the army straight on; lit: back on the trunk', JSON.stringify(jn) === '["round","trunk","trunk"]', jn);

console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);

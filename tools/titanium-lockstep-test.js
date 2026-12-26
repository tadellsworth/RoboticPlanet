#!/usr/bin/env node
// Titanium over the lockstep, headless: two devices (each a whole game with js/lockstep.js) play one Versus game through a
// stand-in for the relay, every message to both, numbered, in one order (as tools/workforce-lockstep-test.js). Each person has a
// colony on Titanium (tools/titanium-colony.js) and keeps giving orders: the switch on one building, the switch on the whole
// colony, High on the Mill and on the Shop, stock limits, a supply order for Plate at a Depot, the army sent out and back, robots
// into a Barracks, a building on Machine Parts paused and moved, Spare Workers recycled. Halfway the second device reloads: a fresh one asks
// for the game, takes the host's and plays on. Every whole second both games' fingerprints must be the same, and neither device may see a mismatch.
// And two builds that place Titanium differently are two versions of the game.
// Usage: node tools/titanium-lockstep-test.js [minutes]
'use strict';
const { game, run, vm } = require('./titanium-colony.js');
const minutes = +(process.argv[2] || 7), T0 = Date.now();

const get = (c, x) => vm.runInContext(x, c);
function device(send) {
  const c = game(), at = get(c, '({ MP, mpStart, mpJoin, mpIn, mpFrame, tick: () => S.tick, hash: () => hashState(), load: (s) => deserializeGame(s) })');
  at.c = c; at.send = send;
  return at;
}
const pre = game();
const both = run(pre, `tiGame(5, 1); const cs = [tiColony(0, false), tiColony(1, true)];
  for (const p of [0, 1]) { const L = getE(S.players[p].lander), d = tiPut(p, 'depot', L.x + 4, L.y, 6), k = tiPut(p, 'barracks', L.x, L.y + 4, 7); cs[p].depot = d.id; cs[p].bar = k.id; bump(L.stock, 'mparts', 6); bump(L.stock, 'plate', 6); bump(L.stock, 'titanium', 6); tiStock(p, 60); }
  tiGo(60); return { cs, save: serializeGame() };`);

const log = [], devs = [];
let seq = 0;
const send = (m) => { log.push({ ...JSON.parse(JSON.stringify(m)), seq: ++seq }); };
const deliver = () => { while (log.length) { const m = log.shift(); for (const d of devs) if (d.live) d.mpIn(JSON.parse(JSON.stringify(m))); } };
for (const k of [0, 1]) {
  const d = device(send);
  d.load(both.save);
  d.mpStart({ me: k, humans: [0, 1], send });
  d.live = true;
  devs.push(d);
}

/** Each person's next order, by turns; `r` runs code in that person's own game (it only reads). */
const turns = [
  (o, r) => ['selfRun', [o.runs[2], false]],
  (o, r) => ['prio', [o.shop, 'high']],
  (o, r) => ['keep', [o.depot, 'plate', 6]],
  (o, r) => ['selfRun', [o.runs[2], true]],
  (o, r) => ['command', [r(`agMembers(agById(${o.g})).map((u) => u.id)`), r(`({ i: getE(${o.depot}).x + 3, j: getE(${o.depot}).y + 3 })`)]],
  (o, r) => ['selfRunAll', [false]],
  (o, r) => ['prio', [o.mill, 'high']],
  (o, r) => ['command', [r(`agMembers(agById(${o.g})).slice(0, 6).map((u) => u.id)`), { b: o.bar }]],
  (o, r) => ['selfRunAll', [true]],
  (o, r) => ['limit', [o.mill, 5]],
  (o, r) => ['pause', [o.runs[0], true]],
  (o, r) => ['moveBuilding', r(`(() => { const b = S.buildings.find((e) => !e.dead && e.id === ${o.runs[3]}); for (let d = 2; b && d < 7; d++) for (const [x, y] of [[d, 0], [-d, 0], [0, d], [0, -d]]) if (canPlace(b.owner, b.type, b.x + x, b.y + y).ok) return [b.id, b.x + x, b.y + y]; return [0, 0, 0]; })()`)],
  (o, r) => ['prio', [o.mill, 'normal']],
  (o, r) => ['pause', [o.runs[0], false]],
  (o, r) => ['limit', [o.mill, 5]],
  (o, r) => ['recycleSpare', []],
];
const prints = [new Map(), new Map()], used = {}, seen = { run: 0, plated: 0, away: 0, off: 0 };
let checks = 0, bad = 0, reloaded = -1, orders = 0, back = -1;
const t0 = devs[0].tick(), ticks = minutes * 60 * 30, min = (t) => ((t - t0) / 1800).toFixed(2);
for (let step = 0; step < ticks * 1.6 && devs[0].tick() - t0 < ticks; step++) {
  for (const d of devs) if (d.live) d.mpFrame(1 / 30 / 0.85);
  deliver();
  if (step % 150 === 60) {
    for (let k = 0; k < 2; k++) {
      const d = devs[k];
      if (!d.live || !d.MP.on || d.MP.paused || (d.fresh && back < 0)) continue;
      const [name, args] = turns[(orders >> 1) % turns.length](both.cs[k], (code) => run(d.c, `return ${code};`));
      if (name === 'recycleSpare' && used[name] >= 2) { orders++; continue; } // (once each: not every Worker they have)
      d.MP.order(name, args);
      used[name] = (used[name] || 0) + 1;
      orders++;
    }
    const q = run(devs[0].c, 'return { run: Math.max(partsRunning(0), partsRunning(1)), plated: S.bots.filter((u) => !u.dead && u.pl > 0).length, away: S.bots.filter((u) => u.task && u.task.plate).length, off: S.players.filter((P) => P.mpOff).length };');
    for (const g in seen) seen[g] = Math.max(seen[g], q[g]);
  }
  // Halfway the second device reloads (a fresh page asks for the game).
  if (reloaded < 0 && devs[0].tick() - t0 > ticks / 2) {
    reloaded = devs[0].tick();
    devs[1].live = false;
    const d = device(send);
    d.mpJoin({ me: 1, send, speed: 1 });
    d.live = true; d.fresh = true;
    devs[1] = d; prints[1] = new Map();
    console.log(`  ${min(reloaded)} min: device 2 reloads`);
  }
  if (devs[1].fresh && devs[1].MP.on && back < 0 && !devs[1].MP.ctl.get(1).slice(-1)[0].ai) { back = devs[0].tick(); console.log(`  ${min(back)} min: device 2 is back`); }
  for (let k = 0; k < 2; k++) {
    const d = devs[k];
    if (!d.live || !d.MP.on) continue;
    const t = d.tick();
    if (k === 1 && d.fresh && t <= d.MP.snapTurn * 3) continue;
    if (t % 30 === 0 && !prints[k].has(t)) prints[k].set(t, d.hash());
  }
  // (what they had before the reload is compared as it comes: the second device's list starts afresh)
  for (const [t, h] of prints[1]) if (prints[0].has(t)) { checks++; if (prints[0].get(t) !== h) { if (!bad++) console.log(`  first MISMATCH at ${min(t)} min`); } prints[1].delete(t); prints[0].delete(t); }
}
const end = devs.map((d) => run(d.c, 'return S.players.slice(0, 2).map((P) => ({ made: [P.made.titanium, P.made.plate, P.made.mparts], parts: P.used.mparts || 0, off: P.mpOff || 0, runs: partsRunning(P.id), got: S.buildings.filter((b) => b.owner === P.id && b.tiGot).map((b) => [b.type, b.tiGot]) }));'));
let fails = 0;
const check = (ok, what, x) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${x === undefined ? '' : `  (${JSON.stringify(x)})`}`); if (!ok) fails++; };
check(checks > minutes * 60 * 0.8 && bad === 0, 'every second the same fingerprint on both devices', { compared: checks, differing: bad });
check(devs.every((d) => !d.MP.desyncs), 'neither device saw a mismatch', devs.map((d) => d.MP.desyncs));
check(back > 0, 'the one that reloaded came back and played on');
check(['selfRun', 'selfRunAll', 'prio', 'keep', 'limit', 'pause', 'moveBuilding', 'command', 'recycleSpare'].every((k) => used[k] >= 2), `${orders} orders from both, both switches among them`, used);
check(seen.run >= 2 && seen.plated >= 4 && seen.away >= 1 && seen.off >= 1, 'buildings on Machine Parts, robots in Plate and off for it, a colony switched off', seen);
check(JSON.stringify(end[0]) === JSON.stringify(end[1]), 'and the two games end alike', end[0]);
// Two builds that put the Titanium elsewhere are two versions of the game: the lobby says so and doesn't start (gameVersion, js/net.js).
{
  const c = game();
  vm.runInContext(require('node:fs').readFileSync(require('node:path').join(__dirname, '../js/net.js'), 'utf8'), Object.assign(c, { URLSearchParams, WebSocket: function () {}, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {} }), { filename: 'net.js' });
  const v = (code) => get(c, `${code}; NET.ver = ''; gameVersion()`), now = v('');
  const other = { 'tiWorld (Global War)': v('var was = tiWorld; tiWorld = (G) => []'), 'tiMid (the other maps)': v('tiWorld = was; was = tiMid; tiMid = (G, own) => []'), 'a number of TITANIUM': v('tiMid = was; TITANIUM.world.walk++') };
  check(Object.values(other).every((x) => x !== now) && v('TITANIUM.world.walk--') === now, 'a build that places Titanium by another rule or number is another version', { now, ...other });
}
console.log(fails ? `titanium lockstep: ${fails} FAILED (${Math.round((Date.now() - T0) / 1000)} s)` : `titanium lockstep: OK (${Math.round((Date.now() - T0) / 1000)} s)`);
process.exit(fails ? 1 : 0);

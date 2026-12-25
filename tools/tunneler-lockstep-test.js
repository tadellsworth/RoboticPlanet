#!/usr/bin/env node
// The Tunneler over the lockstep (TUNNEL), headless, on the harness of tools/workforce-lockstep-test.js: two devices (each a whole game: js/sim.js and the rest, with
// js/lockstep.js) play one Versus game through a stand-in for the relay (every message to every device, numbered, in one
// order). The game is a computer colonies' game played a while first, then each device's person takes a colony and
// keeps changing its Workforce settings (and orders a Grader and Terraform jobs, Break Ramp among them): presets, their own order, Back to Auto, rows' minimums, caps and pins, Keep
// staffed, Rebalance now. Halfway the second device reloads: a fresh one asks for the game, takes the host's snapshot
// (the settings in it) and plays on. Every whole second the two games' fingerprints (hashState) must match, and neither
// device may see a mismatch (MP.desyncs).
// Usage: node tools/workforce-lockstep-test.js [minutes]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const files = ['util.js', 'defs.js', 'world.js', 'path.js', 'sim.js', 'ai.js', 'missions.js', 'orders.js', 'lockstep.js'];
const src = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8')).join('\n') +
  '\n;globalThis.__api = { newGame, simStep, getS: () => S, hashState, serializeGame, deserializeGame, MP, mpStart, mpJoin, mpIn, mpFrame, getME: () => ME, wfRowOf, WF_KEYS, tfWhere, tIdx, getE, rampBreakJob, addBot, boreWhy, tunEndWhy };';
const minutes = +(process.argv[2] || 6);

function device(send) {
  const ctx = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Uint16Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, performance };
  ctx.sfx = () => {};
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const api = ctx.__api;
  api.send = send;
  return api;
}

// The game: computer colonies for ten minutes, so each has an economy to staff. A Large map, so that neither has taken
// the other's Command Base by then or in the minutes the people play on (on the Medium default a computer colony can
// capture its rival's at about ten minutes, and a game that is over stands still: simStep does nothing once there is a winner).
const pre = device(() => {});
pre.newGame({ seed: 5150, size: 2, difficulty: 'normal', autoplay: true, mode: 'versus' });
const over = (when) => { if (pre.getS().winner < 0) return; console.log(`the game was over ${when} (colony ${pre.getS().winner + 1} won at ${(pre.getS().time / 60).toFixed(1)} min): pick another seed or map\nworkforce lockstep: FAILED`); process.exit(1); };
while (pre.getS().time < 600 && pre.getS().winner < 0) pre.simStep(1 / 30);
over('before the people took their colonies');
// (colonies 0 and 1 are the people's from here: their computer stops running them, as in a game they started)
for (const P of pre.getS().players.slice(0, 2)) { P.ai = false; delete P.triage; }
while (pre.getS().time < 620 && pre.getS().winner < 0) pre.simStep(1 / 30);
over('as the people took their colonies');
// Each person gets a Tunneler by their Command Base, and Fuel for it.
for (const p of [0, 1]) { const S = pre.getS(), L = pre.getE(S.players[p].lander); pre.addBot(p, 'tunneler', L.x + 0.5, L.y + 2.5); L.stock.fuel = (L.stock.fuel || 0) + 40; L.stock.cement = (L.stock.cement || 0) + 40; }
const snap = pre.serializeGame();

const log = [], devs = [];
let seq = 0;
const send = (msg) => { log.push({ ...JSON.parse(JSON.stringify(msg)), seq: ++seq }); };
const deliver = () => { while (log.length) { const m = log.shift(); for (const d of devs) if (d.live) d.mpIn(JSON.parse(JSON.stringify(m))); } };
for (const k of [0, 1]) {
  const d = device(send);
  d.deserializeGame(snap);
  d.mpStart({ me: k, humans: [0, 1], send });
  d.live = true;
  devs.push(d);
}
console.log(`map ${devs[0].getS().W}x${devs[0].getS().H}, from ${(devs[0].getS().time / 60).toFixed(1)} min`);

// Each person's orders, in turn: a Bore from by their base (a straight run of 8 tiles), warbots sent through the tunnel
// once it is open, road laid through it, the Tunneler driven aside; then round again (a second Bore).
function boreRoute(d, col) {
  const S = d.getS(), L = d.getE(S.players[col].lander), u = S.bots.find((v) => !v.dead && v.owner === col && v.type === 'tunneler');
  if (!u) return [0, []];
  for (let r = 3; r < 14; r++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const sx = L.x + dx * r + dy * 2, sy = L.y + dy * r + dx * 2, list = [];
    for (let k = 0; k <= 8; k++) { const i = sx + dx * k, j = sy + dy * k; if (i < 0 || j < 0 || i >= S.W || j >= S.H) break; list.push(d.tIdx(i, j)); }
    if (list.length === 9 && !d.boreWhy(col, u, list)) return [u.id, list];
  }
  return [u.id, []];
}
const tun = (d, col) => (d.getS().tunnels || []).filter((T) => T.o === col);
const changes = [
  (d, col) => ['bore', boreRoute(d, col)],
  (d, col) => { const T = tun(d, col)[0], S = d.getS(), ws = S.bots.filter((u) => !u.dead && u.owner === col && u.type === 'warbot').slice(0, 4).map((u) => u.id); const e = T ? T.p[T.p.length - 1] : 0; return ['command', [ws, { i: e % S.W, j: (e / S.W) | 0 }]]; },
  (d, col) => { const T = tun(d, col)[0]; return ['tunLay', [T ? T.a : 0, 'road']]; },
  (d, col) => { const T = tun(d, col)[0], S = d.getS(), ws = S.bots.filter((u) => !u.dead && u.owner === col && u.type === 'warbot').slice(0, 4).map((u) => u.id); const e = T ? T.p[0] : 0; return ['command', [ws, { i: e % S.W, j: ((e / S.W) | 0) + 1 }]]; },
];
const prints = [new Map(), new Map()];
let checks = 0, bad = 0, reloaded = -1, orders = 0, rejoined = false;
const t0 = devs[0].getS().tick, ticks = minutes * 60 * 30;
for (let step = 0; step < ticks * 1.6 && devs[0].getS().tick - t0 < ticks; step++) {
  for (const d of devs) if (d.live) d.mpFrame(1 / 30 / 0.85);
  deliver();
  if (step % 2700 === 60) {
    for (let k = 0; k < devs.length; k++) {
      const d = devs[k];
      if (!d.live || !d.MP.on || d.MP.paused || d.fresh && !rejoined) continue;
      // (No tunnel yet: the Bore again, as a person would. The first may be called off: a grove grew back on its exit as the Tunneler drove up.)
      const turn = Math.min(changes.length - 1, orders / 2 | 0), [name, args] = changes[tun(d, d.getME()).length ? turn : 0](d, d.getME());
      d.MP.order(name, args);
      orders++;
    }
  }
  // Halfway: the second device reloads (a fresh page asks for the game).
  if (reloaded < 0 && devs[0].getS().tick - t0 > ticks / 2) {
    reloaded = devs[0].getS().tick;
    devs[1].live = false;
    const d = device(send);
    d.mpJoin({ me: 1, send, speed: 1 });
    d.live = true; d.fresh = true;
    devs[1] = d; prints[1] = new Map();
    console.log(`  t=${(devs[0].getS().time / 60).toFixed(2)}m: device 2 reloads (colony 0's settings ${JSON.stringify(devs[0].getS().players[0].wf || {})})`);
  }
  if (devs[1].fresh && devs[1].MP.on && !rejoined && !devs[1].MP.ctl.get(1).slice(-1)[0].ai) { rejoined = true; console.log(`  t=${(devs[0].getS().time / 60).toFixed(2)}m: device 2 is back`); }
  for (let k = 0; k < devs.length; k++) {
    const d = devs[k];
    if (!d.live || !d.MP.on) continue;
    const t = d.getS().tick;
    if (k === 1 && d.fresh && t <= d.MP.snapTurn * 3) continue;
    if (t % 30 === 0 && !prints[k].has(t)) prints[k].set(t, d.hashState());
  }
}
for (const [t, h] of prints[1]) {
  if (!prints[0].has(t)) continue;
  checks++;
  if (prints[0].get(t) !== h) { bad++; if (bad < 4) console.log(`  MISMATCH at tick ${t}: ${prints[0].get(t)} vs ${h}`); }
}
const S = devs[0].getS();
const desyncs = devs.map((d) => d.MP.desyncs);
const T = S.tunnels || [];
console.log(`  ran to ${(S.time / 60).toFixed(1)}m, ${orders} orders; tunnels ${JSON.stringify(T.map((x) => ({ o: x.o, d: x.d, n: x.p.length, op: x.op, rd: x.rd })))}; robots through ${S.bots.filter((u) => u.tnI).length} now`);
console.log(`  fingerprints compared ${checks}, differing ${bad}; desyncs seen by the devices ${desyncs.join('/')}`);
const ok = T.length >= 2 && T.some((x) => x.op) && bad === 0 && desyncs.every((x) => x === 0) && rejoined && checks > 60;
console.log(ok ? 'tunneler lockstep: OK' : 'tunneler lockstep: FAILED');
if (!ok) process.exitCode = 1;

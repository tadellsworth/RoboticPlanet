#!/usr/bin/env node
// The Boosts menu's Terrain painter (ORDERS.paint, paintTerrain in js/sim.js; the interface is js/painter.js), headless:
//  1. each tool on tiles near the Command Base: rock (a robot standing there steps off, never left inside rock), clear
//     rock, raise and lower a level (within 0 to TERRA.top), add and delete a Ramp, every deposit kind and Remove
//     deposit; nothing under a building; the zones, territory and road version worked out again; the game is helped.
//  2. a save after painting hashes the same loaded on a fresh device, and both play on a minute in step;
//  3. two devices over the lockstep (js/lockstep.js, a stand-in relay), each sending paint orders every few seconds, as
//     only a changed page would (the painter is for a game of your own: ORDER_STATE in js/orders.js): nothing is painted,
//     the fingerprints (hashState) match all the way and neither device sees a desync.
// Usage: node tools/paint-test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const files = ['util.js', 'defs.js', 'world.js', 'path.js', 'sim.js', 'ai.js', 'missions.js', 'orders.js', 'lockstep.js'];
const src = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8')).join('\n') +
  '\n;globalThis.__api = { newGame, simStep, getS: () => S, hashState, serializeGame, deserializeGame, applyOrder, MP, mpStart, mpIn, mpFrame, tIdx, getE, walkable, paintWhy, addBot, T_GROUND, T_ROCK, R_ORE, R_URANIUM, TERRA, PAINT, PAINT_RES };';
function device(send) {
  const ctx = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Uint16Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, performance };
  ctx.sfx = () => {};
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const api = ctx.__api;
  api.send = send;
  return api;
}
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// Open ground near colony col's Command Base, none of it under a building: a square of side n, its top-left tile.
function openSquare(d, col, n) {
  const S = d.getS(), L = d.getE(S.players[col].lander);
  for (let r = 4; r < 30; r++) for (let j = L.y - r; j <= L.y + r; j++) for (let i = L.x - r; i <= L.x + r; i++) {
    let ok = i >= 1 && j >= 1 && i + n < S.W - 1 && j + n < S.H - 1;
    for (let y = j; ok && y < j + n; y++) for (let x = i; ok && x < i + n; x++) { const t = d.tIdx(x, y); ok = S.terrain[t] === d.T_GROUND && !S.ramp[t] && !S.res[t] && !d.paintWhy(t, 'rock') && S.elev[t] === S.elev[d.tIdx(i, j)] && S.elev[t] < d.TERRA.top; }
    if (ok) return { i, j };
  }
  return null;
}
const sq = (d, at, n) => { const out = []; for (let y = at.j; y < at.j + n; y++) for (let x = at.i; x < at.i + n; x++) out.push(d.tIdx(x, y)); return out; };

/* ---------------------------------------------------------------- 1. the tools */
const a = device(() => {});
a.newGame({ seed: 4242, autoplay: true, mode: 'versus', difficulty: 'normal' });
while (a.getS().time < 60) a.simStep(1 / 30);
{
  const S = a.getS(), at = openSquare(a, 0, 3), tiles = sq(a, at, 3), mid = tiles[4];
  check('open ground found near the base', !!at);
  const u = a.addBot(0, 'worker', at.i + 1, at.j + 1);
  const zv = S.zone, rv = S.roadVer;
  let r = a.applyOrder(0, 'paint', ['rock', tiles]);
  check('Rock on 9 tiles', r.n === 9 && tiles.every((t) => S.terrain[t] === a.T_ROCK), r);
  check('the robot on it stepped off onto open ground', a.walkable(a.tIdx(Math.floor(u.x), Math.floor(u.y))) && !tiles.includes(a.tIdx(Math.floor(u.x), Math.floor(u.y))));
  check('no robot left inside rock', S.bots.every((q) => q.dead || q.inside || q.dropping || q.under || S.terrain[a.tIdx(Math.floor(q.x), Math.floor(q.y))] !== a.T_ROCK || S.road[a.tIdx(Math.floor(q.x), Math.floor(q.y))]));
  check('zones and the road version worked out again', S.zone !== zv && S.roadVer > rv);
  check('the changed tiles are marked (hashed and saved)', tiles.every((t) => S.tfTiles[t] === 1));
  r = a.applyOrder(0, 'paint', ['clear', tiles]);
  check('Clear rock', r.n === 9 && tiles.every((t) => S.terrain[t] === a.T_GROUND), r);
  const e0 = S.elev[mid];
  r = a.applyOrder(0, 'paint', ['raise', [mid]]);
  check('Raise a level', r.n === 1 && S.elev[mid] === e0 + 1);
  const side = tiles[1];
  r = a.applyOrder(0, 'paint', ['ramp', [side]]);
  check('Add Ramp beside the step', r.n === 1 && S.ramp[side] === 1, r);
  r = a.applyOrder(0, 'paint', ['unramp', [side]]);
  check('Delete Ramp', r.n === 1 && !S.ramp[side]);
  a.applyOrder(0, 'paint', ['ramp', [side]]);
  r = a.applyOrder(0, 'paint', ['lower', [mid]]);
  check('Lower a level, and the Ramp leading nowhere goes', r.n === 1 && S.elev[mid] === e0 && !S.ramp[side]);
  for (let k = 0; k <= e0; k++) a.applyOrder(0, 'paint', ['lower', [mid]]);
  check('never below level 0', S.elev[mid] === 0);
  for (let k = 0; k < 9; k++) a.applyOrder(0, 'paint', ['raise', [mid]]);
  check('never above TERRA.top', S.elev[mid] === a.TERRA.top);
  r = a.applyOrder(0, 'paint', ['titanium', [tiles[0]]]);
  check('deposit: no Titanium in a game with Titanium off', r.n === 0 && !S.res[tiles[0]], r);
  for (const k of Object.keys(a.PAINT_RES)) {
    if (k === 'titanium') S.settings.advanced = true; // (its own switch in Custom Game)
    r = a.applyOrder(0, 'paint', [k, [tiles[0]]]);
    check(`deposit: ${k}`, r.n === 1 && S.res[tiles[0]] === a.PAINT_RES[k] && S.amt[tiles[0]] > 0, r);
  }
  delete S.settings.advanced;
  r = a.applyOrder(0, 'paint', ['unres', [tiles[0]]]);
  check('Remove deposit', r.n === 1 && !S.res[tiles[0]] && !S.amt[tiles[0]]);
  const L = a.getE(S.players[0].lander), lt = a.tIdx(L.x, L.y), was = [S.terrain[lt], S.elev[lt]];
  r = a.applyOrder(0, 'paint', ['rock', [lt]]);
  const r2 = a.applyOrder(0, 'paint', ['raise', [lt]]);
  check('nothing under a building', r.n === 0 && r2.n === 0 && S.terrain[lt] === was[0] && S.elev[lt] === was[1] && /building/.test(r.why), r);
  check('an unknown tool does nothing', a.applyOrder(0, 'paint', ['lava', tiles]).n === 0);
  check('the game counts as helped', S.painted > 0);
  const t0 = S.time;
  while (a.getS().time < t0 + 30) a.simStep(1 / 30);
  check('the game plays on after painting', a.getS().time >= t0 + 30);
}

/* ---------------------------------------------------------------- 2. save and load */
{
  const json = a.serializeGame(), h = a.hashState() >>> 0;
  const b = device(() => {});
  b.deserializeGame(json);
  check('the painted game hashes the same loaded on another device', (b.hashState() >>> 0) === h);
  for (let k = 0; k < 1800; k++) { a.simStep(1 / 30); b.simStep(1 / 30); }
  check('and both play on a minute in step', (a.hashState() >>> 0) === (b.hashState() >>> 0));
}

/* ---------------------------------------------------------------- 3. over the lockstep */
{
  const pre = device(() => {});
  pre.newGame({ seed: 777, size: 2, autoplay: true, mode: 'versus', difficulty: 'normal' });
  while (pre.getS().time < 90) pre.simStep(1 / 30);
  for (const P of pre.getS().players.slice(0, 2)) { P.ai = false; delete P.triage; }
  const snap = pre.serializeGame();
  const log = [], devs = [];
  const send = (msg) => log.push(JSON.parse(JSON.stringify(msg)));
  const deliver = () => { while (log.length) { const m = log.shift(); for (const d of devs) d.mpIn(JSON.parse(JSON.stringify(m))); } };
  for (const k of [0, 1]) { const d = device(send); d.deserializeGame(snap); d.mpStart({ me: k, humans: [0, 1], send }); devs.push(d); }
  const tools = ['rock', 'raise', 'ore', 'lower', 'clear', 'crystal', 'oil', 'unres', 'raise', 'ramp', 'unramp', 'boulder', 'stalk'];
  const prints = [new Map(), new Map()];
  let orders = 0;
  const t0 = devs[0].getS().tick, ticks = 2 * 60 * 30;
  for (let step = 0; step < ticks * 1.6 && devs[0].getS().tick - t0 < ticks; step++) {
    for (const d of devs) d.mpFrame(1 / 30 / 0.85);
    deliver();
    if (step % 90 === 45) for (let k = 0; k < 2; k++) {
      const d = devs[k], at = openSquare(d, k, 3);
      if (!at) continue;
      const tool = tools[(orders >> 1) % tools.length];
      d.MP.order('paint', [tool, sq(d, at, tool === 'ramp' || tool === 'unramp' ? 3 : 2)]);
      orders++;
    }
    for (let k = 0; k < 2; k++) { const t = devs[k].getS().tick; if (t % 30 === 0 && !prints[k].has(t)) prints[k].set(t, devs[k].hashState()); }
  }
  let checks = 0, bad = 0;
  for (const [t, h] of prints[1]) if (prints[0].has(t)) { checks++; if (prints[0].get(t) !== h) bad++; }
  const S0 = devs[0].getS();
  check(`lockstep: ${orders} paint orders, ${checks} fingerprints compared, ${bad} differ`, orders >= 40 && checks > 60 && bad === 0);
  check('lockstep: no desync seen by either device', devs.every((d) => d.MP.desyncs === 0), devs.map((d) => d.MP.desyncs));
  check('lockstep: nobody can paint there', devs.every((d) => !d.getS().painted), S0.painted);
}
console.log(fails ? `paint test: ${fails} FAILED` : 'paint test: OK');
if (fails) process.exitCode = 1;

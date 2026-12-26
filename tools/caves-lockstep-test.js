#!/usr/bin/env node
// Caves under the map (js/caves.js) over the lockstep and in replays, headless. Two devices (each a whole game with
// js/lockstep.js) play one Versus game with caves through a stand-in for the relay: each person's Tunneler surveys, bores
// into the cave it finds, warbots go down, road is laid through and in the cave, a mine is built there, and one goes for
// the other's. Halfway the second device reloads and takes the host's snapshot. Every whole second the two fingerprints
// (hashState) must match. Then the same sort of game recorded (js/replay.js) and played back, from the start and from its
// checkpoints, one of them taken while there is traffic in the caves.
// Usage: node tools/caves-lockstep-test.js [minutes, default 8, at least 4: the mine below is ordered after three]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories', 'skies', 'caves', 'deep', 'lockstep', 'replay'];
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n') +
  `\n;globalThis.__api = { newGame, simStep, getS: () => S, hashState, serializeGame, deserializeGame, MP, mpStart, mpJoin, mpIn, mpFrame, getME: () => ME, tIdx, getE, addBot, boreWhy, ugTiles, ugCaveAt, ugKnows, tunEndWhy, ugFold };`, { filename: 'terrafall.js' });
const minutes = Math.max(4, +(process.argv[2] || 8));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
function device(send) {
  const ctx = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Promise, Date, Uint8Array, Uint16Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, DataView, performance,
    TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream, sfx: () => {} };
  vm.createContext(ctx);
  script.runInContext(ctx);
  ctx.__api.send = send; ctx.__api.ctx = ctx;
  return ctx.__api;
}

// The game: two people's colonies side by side, a cave near each, a Tunneler and warbots by each Command Base.
const pre = device(() => {});
let S = null;
for (let seed = 1; seed < 60; seed++) {
  pre.newGame({ seed, size: 2, difficulty: 'easy', autoplay: true, mode: 'versus', caves: true, murmur: 'off', shape: 0 });
  S = pre.getS();
  if ([0, 1].every((p) => { const L = pre.getE(S.players[p].lander); return S.ug.c.some((c) => !c.nat && Math.hypot(c.x - L.x, c.y - L.y) - c.r < 11); })) break;
}
for (const P of S.players.slice(0, 2)) { P.ai = false; delete P.triage; }
for (const p of [0, 1]) {
  const L = pre.getE(S.players[p].lander);
  pre.addBot(p, 'tunneler', L.x + 0.5, L.y + 2.5);
  for (let k = 0; k < 8; k++) pre.addBot(p, 'warbot', L.x - 2.5 + k, L.y + 3.5);
  Object.assign(L.stock, { fuel: 300, cement: 200, alloy: 200, ammo: 60 });
}
const snap = pre.serializeGame();
console.log(`seed ${S.seed}, map ${S.W}x${S.H} and the caves' rows to ${S.ug.rows}, ${S.ug.c.length} caves`);

/** What colony `col` orders next, by how far it has got: [name, args] or null. */
function next(d, col) {
  const S = d.getS(), L = d.getE(S.players[col].lander), u = S.bots.find((v) => !v.dead && v.owner === col && v.type === 'tunneler'), W = S.W;
  const T = (S.tunnels || []).find((q) => q.o === col), known = S.ug.c.filter((c) => d.ugKnows(col, c) && !c.nat);
  const army = S.bots.filter((v) => !v.dead && v.owner === col && v.type === 'warbot').map((v) => v.id);
  if (!T && u && !u.task && !u.tnF) {
    if (!known.length) return ['survey', [u.id]];
    // (a straight run from open ground beside the cave nearest home down onto its rough middle)
    for (const c of known.sort((a, b) => Math.hypot(a.x - L.x, a.y - L.y) - Math.hypot(b.x - L.x, b.y - L.y))) for (let r = 2; r < 26; r++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const list = [];
      for (let k = r; k >= 0; k--) { const i = c.x + a * k, j = c.y + b * k; if (i < 1 || j < 1 || i >= W - 1 || j >= S.H - 1) break; list.push(d.tIdx(i, j)); }
      if (list.length !== r + 1) continue;
      list[r] += S.ug.k * W;
      if (!d.boreWhy(col, u, list)) return ['bore', [u.id, list]];
    }
    return null;
  }
  if (!T || !T.op) return null;
  const e = T.p[T.p.length - 1], c = d.ugCaveAt(e), foe = (S.tunnels || []).find((q) => q.o !== col && q.op), n = d.told[col] = (d.told[col] || 0) + 1;
  if (n === 1) return ['tunLay', [T.b, 'road']];
  if (n === 2) return ['command', [army, { i: e % W, j: (e / W) | 0 }]];
  if (n === 3) { const t = d.ugTiles(c).find((q) => S.terrain[q] === 0 && !S.res[q] && !S.bAt[q] && [1, -1, W, -W].some((o) => S.res[q + o])); return ['place', ['mine', t % W, (t / W) | 0]]; }
  if (n === 4 || n === 5) { const l = d.ugTiles(c).filter((q) => S.terrain[q] === 0 && !S.res[q] && !S.bAt[q] && !S.road[q] && Math.abs((q % W) - (e % W)) + Math.abs(((q / W) | 0) - ((e / W) | 0)) <= n); return ['road', [l]]; }
  if (n >= 7 && foe && n % 2) { const f = foe.p[foe.p.length - 1]; return ['command', [army, { i: f % W, j: (f / W) | 0 }]]; }
  return ['command', [army.slice(0, 3), { i: L.x, j: L.y + 2 }]];
}

// 1. Two devices, the second reloading halfway.
const log = [], devs = [];
let seq = 0;
const send = (msg) => { log.push({ ...JSON.parse(JSON.stringify(msg)), seq: ++seq }); };
const deliver = () => { while (log.length) { const m = log.shift(); for (const d of devs) if (d.live) d.mpIn(JSON.parse(JSON.stringify(m))); } };
for (const k of [0, 1]) { const d = device(send); d.deserializeGame(snap); d.mpStart({ me: k, humans: [0, 1], send }); d.live = true; d.told = {}; devs.push(d); }
const prints = [new Map(), new Map()], t0 = devs[0].getS().tick, ticks = minutes * 1800;
let reloaded = false, rejoined = false, checks = 0, bad = 0, orders = 0, down = 0;
for (let step = 0; step < ticks * 1.6 && devs[0].getS().tick - t0 < ticks; step++) {
  for (const d of devs) if (d.live) d.mpFrame(1 / 30 / 0.85);
  deliver();
  if (step % 450 === 60) for (const d of devs) {
    if (!d.live || !d.MP.on || d.MP.paused || (d.fresh && !rejoined)) continue;
    const o = next(d, d.getME());
    if (o) { d.MP.order(o[0], o[1]); orders++; }
  }
  if (!reloaded && devs[0].getS().tick - t0 > ticks / 2) {
    reloaded = true; devs[1].live = false;
    const d = device(send); d.told = devs[1].told; d.mpJoin({ me: 1, send, speed: 1 }); d.live = true; d.fresh = true; devs[1] = d; prints[1] = new Map();
  }
  if (devs[1].fresh && devs[1].MP.on && !rejoined && !devs[1].MP.ctl.get(1).slice(-1)[0].ai) rejoined = true;
  devs.forEach((d, k) => {
    if (!d.live || !d.MP.on) return;
    const t = d.getS().tick;
    if (k === 1 && d.fresh && t <= d.MP.snapTurn * 3) return;
    if (t % 30 === 0 && !prints[k].has(t)) prints[k].set(t, d.hashState());
  });
  if (step % 30 === 0) down = Math.max(down, devs[0].getS().bots.filter((u) => !u.dead && u.y >= S.H).length);
}
for (const [t, h] of prints[1]) if (prints[0].has(t)) { checks++; if (prints[0].get(t) !== h) { bad++; if (bad < 4) console.log(`  MISMATCH at tick ${t}`); } }
S = devs[0].getS();
const open = (S.tunnels || []).filter((T) => T.op && T.o >= 0 && !T.nat), mines = S.buildings.filter((b) => !b.dead && b.y >= S.H && b.type === 'mine').length;
console.log(`  ran to ${(S.time / 60).toFixed(1)} min, ${orders} orders: ${open.length} tunnels into caves, ${mines} mines down there, at most ${down} robots below at once; who knows what ${JSON.stringify(S.ug.c.map((c) => c.kn.join('')))}`);
check('both colonies are into their caves, with robots and a mine down there', open.length >= 2 && down >= 4 && mines >= 1);
check(`two devices, one of them reloaded halfway: ${checks} fingerprints the same`, bad === 0 && checks > 60 && rejoined && devs.every((d) => d.MP.desyncs === 0), { checks, bad, rejoined, desyncs: devs.map((d) => d.MP.desyncs) });

// 2. A recording, played back.
(async () => {
  const run = (d, code) => vm.runInContext(`(() => { ${code} })()`, d.ctx), runA = (d, code) => vm.runInContext(`(async () => { ${code} })()`, d.ctx);
  const A = device(() => {}); A.told = {};
  A.deserializeGame(snap);
  A.ctx.next = (col) => next(A, col);
  run(A, `recStart({ from: 'save' }); while (S.tick < ${t0 + 7 * 1800} && S.winner < 0) { if (S.tick % 300 === 60 && REC.on && !REC.pend) for (const p of [0, 1]) { const o = next(p); if (o) { recNote(p, o[0], o[1]); applyOrder(p, o[0], o[1]); } } playStep(); } REC.r.endTick = S.tick;`);
  const end = run(A, 'return { tick: S.tick, h: hashState() >>> 0, cps: REC.r.cps.length, below: S.bots.filter((u) => !u.dead && u.y >= S.H).length, orders: REC.r.orders.length };');
  const bytes = await runA(A, 'return Array.from(await recEncode(REC.r));');
  const B = device(() => {}); B.ctx.BYTES = new Uint8Array(bytes);
  const back = await runA(B, 'globalThis.REC1 = await recDecode(BYTES); const o = await rpRun(REC1); return { ...o, h: hashState() >>> 0 };');
  check(`a recording with caves (${end.orders} orders, ${end.below} robots below at its end, ${(bytes.length / 1024).toFixed(0)} KB) plays back in sync`, back.desync === -1 && back.tick === end.tick && back.h === end.h && end.below > 0, { back, end });
  for (let k = 0; k < end.cps; k++) {
    const o = await runA(B, `const o = await rpRun(REC1, Infinity, REC1.cps[${k}]); return { ...o, h: hashState() >>> 0 };`);
    check(`and from checkpoint ${k + 1}`, o.desync === -1 && o.h === end.h, o);
  }
  console.log(fails ? `${fails} FAILED` : 'caves lockstep: OK');
  process.exit(fails ? 1 : 0);
})();

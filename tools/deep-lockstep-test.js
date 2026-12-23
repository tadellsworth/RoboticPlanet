#!/usr/bin/env node
// The great cavern under the caves (js/deep.js) over the lockstep and in replays, headless. Two devices (each a whole game with
// js/lockstep.js) play one Versus game through a stand-in for the relay: each person's Tunneler surveys a cave and digs down, bases go
// up by the ways in, their drills wake the Murmur, one stops its drills and starts them again. One of the two devices keeps LOOKING (every
// function the screen may call, for both colonies and all sorts of robots), the other never does. Halfway the second device reloads and
// takes the host's snapshot. Every whole second the two fingerprints (hashState) must match. Then the same sort of game recorded
// (js/replay.js) and played back, from the start and from its checkpoints.
// Usage: node tools/deep-lockstep-test.js [minutes, default 6]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories', 'skies', 'caves', 'hubs', 'deep', 'lockstep', 'replay'];
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n') +
  '\n;globalThis.__api = { newGame, simStep, getS: () => S, hashState, serializeGame, deserializeGame, MP, mpStart, mpJoin, mpIn, mpFrame, getME: () => ME, tIdx, getE, addBot, addBuilding };', { filename: 'terrafall.js' });
const minutes = +(process.argv[2] || 6);
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const HELP = `
  var XY = (t) => [t % S.W, (t / S.W) | 0];
  var spots = (C) => ugTiles(C).filter((t) => !tunEndWhy(t));
  var way = (p) => ucWays().find((w) => w.by === p);
  var drills = (p) => S.buildings.filter((b) => !b.dead && b.owner === p && b.type === 'tap' && ucRow(b.y));
  // What colony p orders next, by how far it has got: [name, args] or null.
  var next = (p) => {
    const u = S.bots.find((v) => !v.dead && v.owner === p && v.type === 'tunneler'), n = told[p] = (told[p] || 0) + 1;
    if (!S.uc || !S.uc.heard[p]) return u && !u.task ? ['survey', [u.id]] : null;
    if (!way(p)) return u && !(u.task && u.task.type === 'ucdig') ? (n % 5 === 4 ? ['boreStop', [u.id]] : ['ucDig', [u.id]]) : null;
    const W = S.W, e = way(p).p[1], z = S.zone[e], [ex, ey] = XY(e), army = S.bots.filter((v) => !v.dead && v.owner === p && v.type === 'warbot' && !v.deep).map((v) => v.id);
    const cr = []; for (let t = S.uc.y0 * W; t < S.ug.rows * W; t++) if (S.res[t] === R_CRYSTAL && S.zone[t] === z) cr.push(t);
    const c = cr.sort((a, b) => dist2(...XY(a), ex, ey) - dist2(...XY(b), ex, ey))[0], [cx, cy] = XY(c);
    if (n % 7 === 3) return ['command', [army, { i: ex + 1, j: ey }]];
    if (n % 11 === 5 && drills(p).length > 3) return ['ucHush', [!drills(p)[0].paused]];
    if (drills(p).length < 8) { let best = null, bd = 1e9; for (let j = cy - 6; j <= cy + 6; j++) for (let i = cx - 6; i <= cx + 6; i++) if (inMap(i, j) && ucAt(tIdx(i, j)) && canPlace(p, 'tap', i, j).ok) { const d = dist2(i, j, cx, cy); if (d < bd) { bd = d; best = [i, j]; } } if (best) return ['place', ['tap', ...best]]; }
    return ['command', [army, { i: cx, j: cy }]];
  };
  // Everything the screen may ask, for both colonies.
  var look = () => { let n = 0; for (const p of [0, 1]) { ucView(p); ucHum(p); ucDigOf(p); for (const u of S.bots) if (!u.dead && u.type === 'tunneler') { ucDigPlan(u.owner, u.id); ucDigPlan(1 - u.owner, u.id); n++; } } ucLay(); ucCave(); if (S.uc && S.uc.open) { for (let t = S.uc.y0 * S.W; t < S.ug.rows * S.W; t += 13) { ucAt(t); ucHard(t); ucKeep(t); canPlace(0, 'tap', ...XY(t)); } ucWays(); } return n; };
  var told = {};
`;
function device(send) {
  const ctx = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Promise, Date, Uint8Array, Uint16Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, DataView, performance,
    TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream, sfx: () => {} };
  vm.createContext(ctx); script.runInContext(ctx); vm.runInContext(HELP, ctx);
  ctx.__api.ctx = ctx; ctx.__api.run = (code) => vm.runInContext(`(() => { ${code} })()`, ctx); ctx.__api.runA = (code) => vm.runInContext(`(async () => { ${code} })()`, ctx);
  return ctx.__api;
}

// The game: two people's colonies, a Tunneler, Workers and warbots of each down in a cave, and goods for the dig.
const pre = device(() => {});
pre.newGame({ seed: 11, size: 2, difficulty: 'easy', autoplay: true, mode: 'versus', caves: true, murmur: 'active', nuke: true, shape: 0 });
let S = pre.getS();
for (const P of S.players.slice(0, 2)) { P.ai = false; delete P.triage; }
pre.run(`S.time = 40 * 60; for (const p of [0, 1]) {
  const L = getE(S.players[p].lander), C = S.ug.c.filter((c) => !c.deep)[p], l = spots(C);
  addBot(p, 'tunneler', ...XY(l[0])); for (let k = 0; k < 6; k++) addBot(p, 'warbot', ...XY(l[1 + k])); for (let k = 0; k < 9; k++) addBot(p, 'worker', ...XY(l[8 + k % 4]));
  Object.assign(L.stock, { fuel: 300, cement: 300, alloy: 300, stone: 200, chip: 40, crystal: 40 }); ugLearn(p, C);
}`);
// (the dig takes 12 minutes: all but its last quarter minute is done on every device alike, once it is under way)
const snap = pre.serializeGame();
const hurry = (d) => d.run('if (S.uc) for (const q of S.uc.digs) if (q.w > 6 && q.w < UC.digSecs - 20) { q.w = UC.digSecs - 15; q.pd = UC.digSecs / UC.digStep; } if (S.uc && S.uc.open) { for (const p of [0, 1]) for (const b of drills(p)) if (!b.built) { b.built = true; b.prog = 1; } }');
console.log(`map ${S.W}x${S.H}, ${S.ug.c.length} caves`);

const log = [], devs = []; let seq = 0;
const send = (msg) => { log.push({ ...JSON.parse(JSON.stringify(msg)), seq: ++seq }); };
const deliver = () => { while (log.length) { const m = log.shift(); for (const d of devs) if (d.live) d.mpIn(JSON.parse(JSON.stringify(m))); } };
for (const k of [0, 1]) { const d = device(send); d.deserializeGame(snap); d.mpStart({ me: k, humans: [0, 1], send }); d.live = true; devs.push(d); }
const prints = [new Map(), new Map()], t0 = devs[0].getS().tick, ticks = minutes * 1800, seen = new Set();
const phs = new Set();
let reloaded = false, rejoined = false, checks = 0, bad = 0, orders = 0, looks = 0, down = 0;
/** One device's own steps are its own: what the test hurries along, it does at the same tick on each. */
const hooked = (d) => d.run('const was = simStep; simStep = (dt) => { was(dt); if (S.tick % 150 === 0 && globalThis.HURRY) HURRY(); };');
for (const d of devs) { d.ctx.HURRY = () => hurry(d); hooked(d); }
for (let step = 0; step < ticks * 1.6 && devs[0].getS().tick - t0 < ticks; step++) {
  for (const d of devs) if (d.live) d.mpFrame(1 / 30 / 0.85);
  deliver();
  if (step % 150 === 60) for (const d of devs) {
    if (!d.live || !d.MP.on || d.MP.paused || (d.fresh && !rejoined)) continue;
    const o = d.run(`return next(${d.getME()});`); if (o) { d.MP.order(o[0], JSON.parse(JSON.stringify(o[1]))); orders++; }
  }
  if (step % 7 === 3 && devs[0].MP.on) { devs[0].run('look()'); looks++; }
  if (!reloaded && devs[0].getS().tick - t0 > ticks * 0.6) {
    reloaded = true; devs[1].live = false;
    const d = device(send); d.ctx.told = devs[1].ctx.told; d.mpJoin({ me: 1, send, speed: 1 }); d.live = true; d.fresh = true; d.ctx.HURRY = () => hurry(d); hooked(d); devs[1] = d; prints[1] = new Map();
  }
  if (devs[1].fresh && devs[1].MP.on && !rejoined && !devs[1].MP.ctl.get(1).slice(-1)[0].ai) rejoined = true;
  devs.forEach((d, k) => {
    if (!d.live || !d.MP.on) return;
    const t = d.getS().tick;
    if (k === 1 && d.fresh && t <= d.MP.snapTurn * 3) return;
    if (t % 30 === 0 && !prints[k].has(t)) { prints[k].set(t, d.hashState()); if (k === 1 && !d.fresh) seen.add(t); if (k === 0 && prints[1].has(t)) cmp(t); if (k === 1 && prints[0].has(t)) cmp(t); }
  });
  if (step % 30 === 0) { const q = devs[0].getS(); if (q.uc) { phs.add(q.uc.ph); down = Math.max(down, q.bots.filter((u) => u.deep && !u.dead).length); } }
}
function cmp(t) { checks++; if (prints[0].get(t) !== prints[1].get(t)) { bad++; if (bad < 4) console.log(`  MISMATCH at tick ${t}, ${devs[0].getS().uc ? devs[0].getS().uc.ph : '-'}`); } }
S = devs[0].getS();
const q = S.uc, works = [0, 1].map((p) => devs[0].run(`return drills(${p}).length;`));
console.log(`  ran to ${(S.time / 60).toFixed(1)} min, ${orders} orders, ${looks} looks: ${q ? q.nw : 0} ways down, drills ${works.join(' and ')}, woken ${q ? q.wakes : 0} times, at most ${down} of them up at once, phases ${[...phs].join(' ')}`);
check('both colonies dug down, have drills there, and woke them', q && q.nw === 2 && works.every((n) => n >= 2) && q.wakes >= 1 && down > 0, { q: q && [q.nw, q.wakes, q.stir], works, down });
check(`two devices, one looking all the time, one reloaded on the way: ${checks} fingerprints the same`, bad === 0 && checks > minutes * 40 && rejoined && devs.every((d) => d.MP.desyncs === 0), { checks, bad, rejoined, desyncs: devs.map((d) => d.MP.desyncs) });

(async () => {
  const A = device(() => {}); A.deserializeGame(snap); A.run('globalThis.told = {};');
  // (a recording holds orders alone: here the dig is hurried before it starts, in the game the recording is made from)
  A.run(`for (const p of [0, 1]) { const u = S.bots.find((v) => v.owner === p && v.type === 'tunneler'); applyOrder(p, 'survey', [u.id]); } for (let k = 0; k < 480; k++) simStep(SIM_STEP); for (const p of [0, 1]) { const u = S.bots.find((v) => v.owner === p && v.type === 'tunneler'); applyOrder(p, 'ucDig', [u.id]); } for (let k = 0; k < 60; k++) simStep(SIM_STEP); for (const q of S.uc.digs) { q.w = UC.digSecs - 20; q.pd = UC.digSecs / UC.digStep; }`);
  A.run(`const t0 = S.tick; recStart({ from: 'save' }); while (S.tick < t0 + 6 * 1800 && S.winner < 0) { if (S.tick % 150 === 60 && REC.on && !REC.pend) for (const p of [0, 1]) { const o = next(p); if (o) { recNote(p, o[0], o[1]); applyOrder(p, o[0], o[1]); } } playStep(); if (S.uc.ph === 'calm' && S.uc.stir > 1 && S.tick % 9 === 0) ucView(0); }`);
  const end = A.run('return { tick: S.tick, h: hashState() >>> 0, cps: REC.r.cps.length, orders: REC.r.orders.length, ways: S.uc.nw, stir: S.uc.stir, there: S.buildings.filter((b) => !b.dead && ucRow(b.y)).length };');
  const bytes = await A.runA('return Array.from(await recEncode(REC.r));'), B = device(() => {}); B.ctx.BYTES = new Uint8Array(bytes);
  const back = await B.runA('globalThis.REC1 = await recDecode(BYTES); const o = await rpRun(REC1); return { ...o, h: hashState() >>> 0 };');
  check(`a recording of it (${end.orders} orders, ${end.ways} ways down, ${end.there} buildings there at its end, ${(bytes.length / 1024).toFixed(0)} KB) plays back in sync`, back.desync === -1 && back.tick === end.tick && back.h === end.h && end.ways === 2 && end.there > 1, { back, end });
  for (let k = 0; k < end.cps; k++) { const o = await B.runA(`const o = await rpRun(REC1, Infinity, REC1.cps[${k}]); return { ...o, h: hashState() >>> 0 };`); check(`and from checkpoint ${k + 1}`, o.desync === -1 && o.h === end.h, o); }
  console.log(fails ? `${fails} FAILED` : 'deep lockstep: OK');
  process.exit(fails ? 1 : 0);
})();

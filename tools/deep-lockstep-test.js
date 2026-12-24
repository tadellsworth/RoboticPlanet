#!/usr/bin/env node
// The great cavern under the caves (js/deep.js) over the lockstep and in replays, headless. Two devices (each a whole game with
// js/lockstep.js) play one Versus game through a stand-in for the relay. One of them keeps LOOKING (every function the screen may call, for
// both colonies and all sorts of robots), the other never does; every whole second the two fingerprints (hashState) must match. In pieces,
// each from a save of its own, a minute or two of game:
//   dig      one person surveys and starts to dig, stops and goes on; the other's dig breaks through and a base goes up below
//   wake     both have a base there: the hum stops, they come and go, drills are stopped and started
//   reload   the second device reloads while they are up, and takes the host's snapshot
//   rocks    the Murmur off: the roof groans, and falls
//   replay   dig and wake again, recorded (js/replay.js) and played back from the start and from each checkpoint (replay-dig, replay-wake: one of them)
// Usage: node tools/deep-lockstep-test.js [pieces, all without]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories', 'skies', 'caves', 'hubs', 'deep', 'lockstep', 'replay'];
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n').replace('REC_CP_EVERY = 3600', 'REC_CP_EVERY = 900') + // (a recording's checkpoints every 30 s, so a short one has some)
  '\n;globalThis.__api = { newGame, simStep, getS: () => S, hashState, serializeGame, deserializeGame, MP, mpStart, mpJoin, mpIn, mpFrame, getME: () => ME, tIdx, getE, addBot, addBuilding };', { filename: 'terrafall.js' });
const only = process.argv.slice(2), want = (n) => !only.length || only.includes(n);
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
    if (!way(p)) return !u ? null : !(u.task && u.task.type === 'ucdig') ? ['ucDig', [u.id]] : n % 6 === 5 && ucDigBy(p).w < UC.digSecs - 60 ? ['boreStop', [u.id]] : null; // (now and then it stops, and goes on)
    const W = S.W, e = way(p).p[1], z = S.zone[e], [ex, ey] = XY(e), army = S.bots.filter((v) => !v.dead && v.owner === p && v.type === 'warbot' && !v.deep).map((v) => v.id);
    const cr = []; for (let t = S.uc.y0 * W; t < S.ug.rows * W; t++) if (S.res[t] === R_CRYSTAL && S.zone[t] === z) cr.push(t);
    const c = cr.sort((a, b) => dist2(...XY(a), ex, ey) - dist2(...XY(b), ex, ey))[0], [cx, cy] = XY(c);
    if (n % 7 === 3) return ['command', [army, { i: ex + 1, j: ey }]];
    if (n % 11 === 5 && drills(p).length > 3) return ['ucHush', [!drills(p)[0].paused]];
    const post = S.buildings.some((b) => !b.dead && b.owner === p && b.type === 'outpost' && ucRow(b.y)), what = post ? 'tap' : 'outpost';
    if (drills(p).length < 8) { const [ox, oy] = post ? [cx, cy] : [(ex + cx) >> 1, (ey + cy) >> 1]; let best = null, bd = 1e9; for (let j = oy - 6; j <= oy + 6; j++) for (let i = ox - 6; i <= ox + 6; i++) if (inMap(i, j) && ucAt(tIdx(i, j)) && canPlace(p, what, i, j).ok) { const d = dist2(i, j, ox, oy); if (d < bd) { bd = d; best = [i, j]; } } if (best) return ['place', [what, ...best]]; }
    return ['command', [army, { i: cx, j: cy }]];
  };
  // Everything the screen may ask, for both colonies.
  var look = () => { let n = 0; for (const p of [0, 1]) { ucView(p); ucHum(p); ucDigOf(p); for (const u of S.bots) if (!u.dead && u.type === 'tunneler') { ucDigPlan(u.owner, u.id); ucDigPlan(1 - u.owner, u.id); n++; } } ucLay(); ucCave(); if (S.uc && S.uc.open) { for (let t = S.uc.y0 * S.W; t < S.ug.rows * S.W; t += 13) { ucAt(t); ucHard(t); ucKeep(t); ucSaw(0, t); ucSaw(1, t); canPlace(0, 'tap', ...XY(t)); } ucWays(); } return n; };
  var told = {};
`;
function device() {
  const ctx = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Promise, Date, Uint8Array, Uint16Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, DataView, performance,
    TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream, sfx: () => {} };
  vm.createContext(ctx); script.runInContext(ctx); vm.runInContext(HELP, ctx);
  ctx.__api.ctx = ctx; ctx.__api.run = (code) => vm.runInContext(`(() => { ${code} })()`, ctx); ctx.__api.runA = (code) => vm.runInContext(`(async () => { ${code} })()`, ctx);
  return ctx.__api;
}

// A save to start a piece from: two people's colonies, a Tunneler, Workers and warbots of each down in a cave, goods for the dig, and what `code` does.
function prepare(more, code) {
  const d = device();
  d.newGame({ seed: 11, size: 2, difficulty: 'easy', autoplay: true, mode: 'versus', caves: true, murmur: 'active', nuke: true, shape: 0, ...more });
  for (const P of d.getS().players.slice(0, 2)) { P.ai = false; delete P.triage; }
  d.run(`S.time = 40 * 60; for (const p of [0, 1]) {
    const L = getE(S.players[p].lander), C = S.ug.c.filter((c) => !c.deep)[p], l = spots(C);
    addBot(p, 'tunneler', ...XY(l[0])); for (let k = 0; k < 4; k++) addBot(p, 'warbot', ...XY(l[1 + k])); for (let k = 0; k < 5; k++) addBot(p, 'worker', ...XY(l[8 + k % 4]));
    Object.assign(L.stock, { fuel: 300, cement: 300, alloy: 300, stone: 200, chip: 40, crystal: 40 }); ugLearn(p, C);
  }
  const step = (secs, fn) => { for (let k = 0; k < secs * 30; k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const tun = (p) => S.bots.find((v) => !v.dead && v.owner === p && v.type === 'tunneler').id;
  // (p's dig, all but its last \`left\` seconds)
  const dig = (p, left) => { applyOrder(p, 'survey', [tun(p)]); step(17); applyOrder(p, 'ucDig', [tun(p)]); step(3); const q = ucDigBy(p); q.w = UC.digSecs - left; q.pd = UC.digSecs / UC.digStep - Math.floor(left / UC.digStep); };
  // (n Crystal Taps of p at the Crystal nearest its way in, a Worker each, a turret and its warbots by them)
  const base = (p, n) => {
    const W = S.W, e = way(p).p[1], z = S.zone[e], [ex, ey] = XY(e), near = (x, y) => (a, b) => dist2(...XY(a), x, y) - dist2(...XY(b), x, y) || a - b, cr = [], fl = [];
    for (let t = S.uc.y0 * W; t < S.ug.rows * W; t++) if (S.zone[t] === z) { if (S.res[t] === R_CRYSTAL) cr.push(t); }
    const [cx, cy] = XY(cr.sort(near(ex, ey))[0]), free = () => { const l = []; for (let t = S.uc.y0 * W; t < S.ug.rows * W; t++) if (t !== e && ucAt(t) && S.zone[t] === z && !tunEndWhy(t)) l.push(t); return l.sort(near(cx, cy))[0]; };
    addBuilding(p, 'outpost', ...XY(free()), true); computeTerritory();
    for (let k = 0; k < n; k++) { addBuilding(p, 'tap', ...XY(free()), true); addBot(p, 'worker', ...XY(free())); }
    const g = addBuilding(p, 'turret', ...XY(free()), true); g.shots = 10; for (let k = 0; k < 6; k++) addBot(p, 'warbot', ...XY(free())); computeTerritory();
  };
  ${code}`);
  return d.serializeGame();
}
const SETUP = {
  dig: () => prepare({}, 'const at = spots(S.ug.c.filter((c) => !c.deep)[1]); addBuilding(1, "outpost", ...XY(at[at.length >> 1]), true); computeTerritory(); dig(1, 14);'), // (an Outpost in the cave: ground it holds, so it may build on below)
  wake: () => prepare({}, 'dig(0, 1); dig(1, 1); step(40, () => S.uc.nw === 2); base(0, 3); base(1, 6); step(12); S.uc.stir = 99.9; S.uc.by[1] = 9;'),
  reload: () => prepare({}, 'dig(0, 1); dig(1, 1); step(40, () => S.uc.nw === 2); base(0, 3); base(1, 6); step(12); S.time = 90 * 60; S.uc.stir = 99.9; S.uc.by[1] = 9; step(33);'),
  rocks: () => prepare({ murmur: 'off' }, 'dig(0, 1); dig(1, 1); step(40, () => S.uc.nw === 2); base(0, 3); base(1, 6); step(12); S.uc.stir = 99.9; S.uc.by[1] = 9;'),
};
const snaps = {}, snapOf = (k) => snaps[k] || (snaps[k] = SETUP[k]());

/** One piece on two devices, `secs` of game; at `reload` seconds the second device starts afresh and takes the host's snapshot. */
function duel(name, secs, reload) {
  const snap = snapOf(name), log = [], devs = []; let seq = 0;
  const send = (msg) => { log.push({ ...JSON.parse(JSON.stringify(msg)), seq: ++seq }); };
  const deliver = () => { while (log.length) { const m = log.shift(); for (const d of devs) if (d.live) d.mpIn(JSON.parse(JSON.stringify(m))); } };
  for (const k of [0, 1]) { const d = device(); d.deserializeGame(snap); d.mpStart({ me: k, humans: [0, 1], send }); d.live = true; devs.push(d); }
  const prints = [new Map(), new Map()], t0 = devs[0].getS().tick, ticks = secs * 30, o = { checks: 0, bad: 0, orders: 0, names: {}, looks: 0, up: 0, phs: new Set(), rejoined: !reload };
  const cmp = (t) => { if (!prints[0].has(t) || !prints[1].has(t)) return; o.checks++; if (prints[0].get(t) !== prints[1].get(t)) { o.bad++; if (o.bad < 4) console.log(`  MISMATCH at tick ${t}, ${devs[0].getS().uc ? devs[0].getS().uc.ph : '-'}`); } };
  for (let step = 0; step < ticks * 2 && devs[0].getS().tick - t0 < ticks; step++) {
    for (const d of devs) if (d.live) d.mpFrame(1 / 30 / 0.85);
    deliver();
    if (step % 90 === 30) for (const d of devs) {
      if (!d.live || !d.MP.on || d.MP.paused || (d.fresh && !o.rejoined)) continue;
      const q = d.run(`return next(${d.getME()});`); if (q) { d.MP.order(q[0], JSON.parse(JSON.stringify(q[1]))); o.orders++; o.names[q[0]] = (o.names[q[0]] || 0) + 1; }
    }
    if (step % 7 === 3 && devs[0].MP.on) { devs[0].run('look()'); o.looks++; }
    if (reload && !devs[1].fresh && devs[0].getS().tick - t0 > reload * 30) {
      devs[1].live = false; const d = device(); d.ctx.told = devs[1].ctx.told; d.mpJoin({ me: 1, send, speed: 1 }); d.live = true; d.fresh = true; devs[1] = d; prints[1] = new Map();
    }
    if (devs[1].fresh && devs[1].MP.on && !o.rejoined && !devs[1].MP.ctl.get(1).slice(-1)[0].ai) { o.rejoined = true; o.back = devs[1].getS().uc.ph; }
    devs.forEach((d, k) => {
      if (!d.live || !d.MP.on) return;
      const t = d.getS().tick;
      if (k === 1 && d.fresh && t <= d.MP.snapTurn * 3) return;
      if (t % 30 === 0 && !prints[k].has(t)) { prints[k].set(t, d.hashState()); cmp(t); }
    });
    if (step % 15 === 0) { const q = devs[0].getS(); if (q.uc) { o.phs.add(q.uc.ph); o.up = Math.max(o.up, q.bots.filter((u) => u.deep && !u.dead).length); } }
  }
  const S = devs[0].getS();
  o.desyncs = devs.reduce((n, d) => n + d.MP.desyncs, 0); o.phs = [...o.phs].join(' '); o.ways = S.uc.nw; o.drills = [0, 1].map((p) => devs[0].run(`return drills(${p}).length;`)); o.posts = S.buildings.filter((b) => !b.dead && b.type === 'outpost' && b.y >= S.uc.y0).length; o.heard = [...S.uc.heard]; o.wakes = S.uc.wakes;
  console.log(`  ${name}: ${JSON.stringify(o)}`);
  return o;
}
const alike = (o, secs) => o.bad === 0 && o.checks >= secs * 0.6 && o.rejoined && o.desyncs === 0;

(async () => {
  if (want('dig')) { const o = duel('dig', 70); check(`dig: two devices, one looking ${o.looks} times: ${o.checks} fingerprints the same`, alike(o, 70), o); check('one person surveyed and dug, the other broke through and built there', o.heard[0] && o.heard[1] && o.names.survey && o.names.ucDig > 1 && o.names.boreStop && o.ways === 1 && o.posts > 0, o); }
  if (want('wake')) { const o = duel('wake', 60); check(`wake: ${o.checks} fingerprints the same`, alike(o, 60), o); check('they came and went, and drills were stopped or started by order', /hush/.test(o.phs) && /wake/.test(o.phs) && o.up > 5 && o.wakes === 1 && o.names.ucHush > 0, o); }
  if (want('reload')) { const o = duel('reload', 32, 6); check(`reload: ${o.checks} fingerprints the same after the second device came back`, alike(o, 20), o); check('it came back while they were up', o.back === 'wake' && o.up > 5, o); }
  if (want('rocks')) { const o = duel('rocks', 45); check(`rocks: ${o.checks} fingerprints the same`, alike(o, 45), o); check('the roof groaned and fell', /hush/.test(o.phs) && /rest/.test(o.phs) && !/wake/.test(o.phs) && o.up === 0, o); }
  if (!only.length || only.some((a) => /^replay/.test(a))) for (const [name, secs] of [['dig', 45], ['wake', 32]].filter(([k]) => !only.some((a) => /^replay-/.test(a)) || only.includes(`replay-${k}`))) {
    const A = device(); A.deserializeGame(snapOf(name));
    A.run(`const t0 = S.tick; recStart({ from: 'save' }); while (S.tick < t0 + ${secs} * 30 && S.winner < 0) { if (S.tick % 90 === 30 && REC.on && !REC.pend) for (const p of [0, 1]) { const o = next(p); if (o) { recNote(p, o[0], o[1]); applyOrder(p, o[0], o[1]); } } playStep(); if (S.tick % 9 === 0) look(); }`);
    const end = A.run('return { tick: S.tick, h: hashState() >>> 0, cps: REC.r.cps.length, orders: REC.r.orders.length, ways: S.uc.nw, ph: S.uc.ph };');
    const bytes = await A.runA('return Array.from(await recEncode(REC.r));'), B = device(); B.ctx.BYTES = new Uint8Array(bytes);
    const back = await B.runA('globalThis.REC1 = await recDecode(BYTES); const o = await rpRun(REC1); return { ...o, h: hashState() >>> 0 };');
    check(`a recording of ${name} (${end.orders} orders, ${(bytes.length / 1024).toFixed(0)} KB, ending in "${end.ph}") plays back in sync`, back.desync === -1 && back.tick === end.tick && back.h === end.h && end.orders > 3 && end.cps > 0, { back, end });
    for (let k = 0; k < end.cps; k++) { const o = await B.runA(`const o = await rpRun(REC1, Infinity, REC1.cps[${k}]); return { ...o, h: hashState() >>> 0 };`); check(`and from checkpoint ${k + 1}`, o.desync === -1 && o.h === end.h, o); }
  }
  console.log(fails ? `${fails} FAILED` : 'deep lockstep: OK');
  process.exit(fails ? 1 : 0);
})();

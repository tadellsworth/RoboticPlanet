#!/usr/bin/env node
// Research over the lockstep, headless (the Upgrades setting, docs/upgrades-plan.md phase 1). Two devices (each a whole
// game: js/sim.js and the rest, with js/lockstep.js) play one Versus game with Upgrades on Lab only, through a stand-in
// for the relay (every message to every device, numbered, in one order). The computer colonies play a while first; then
// each device's person takes a colony with a Research Lab and keeps ordering research (and now and then Cancel).
//  1. Every whole second the two games' fingerprints (hashState) match, and neither device sees a mismatch (MP.desyncs).
//  2. Saved mid-research, the game loads to the same fingerprint and plays on in step with the one it was saved from.
//  3. Research state is in the fingerprint: a copy whose research differs (progress, or which upgrade) hashes differently.
//  4. Halfway the second device reloads: a fresh one takes the host's snapshot (research under way in it) and plays on.
//  5. The rival researches: a computer-vs-computer Versus game with the Lab on has its Labs and upgrades; with it off, none.
// Usage: node tools/research-lockstep-test.js [minutes]   (about 8 minutes; SKIP_RIVAL=1 leaves out 5, about 2)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const files = ['util.js', 'defs.js', 'world.js', 'path.js', 'sim.js', 'ai.js', 'missions.js', 'orders.js', 'lockstep.js'];
const src = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8')).join('\n') +
  '\n;globalThis.__api = { newGame, simStep, getS: () => S, hashState, serializeGame, deserializeGame, MP, mpStart, mpJoin, mpIn, mpFrame, getME: () => ME, getE, addBuilding, aiFindSpot, labOn, TECH_ORDER };';
const minutes = +(process.argv[2] || 3);
let fails = 0;
const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails++; };

function device(send) {
  const ctx = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Uint16Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, performance };
  ctx.sfx = () => {};
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const api = ctx.__api;
  api.send = send;
  return api;
}
const step = (d, secs) => { const S = d.getS(), end = S.time + secs; while (S.time < end && S.winner < 0) d.simStep(1 / 30); };

// The game: computer colonies for eight minutes on a Large map, Upgrades on Lab only; then the people take colonies 0
// and 1, each with a Research Lab put down by its Command Base and goods to research with.
const pre = device(() => {});
pre.newGame({ seed: 5150, size: 2, difficulty: 'normal', autoplay: true, mode: 'versus', upgrades: 'lab' });
check(pre.labOn(), 'Versus with Upgrades: Lab only has the Lab');
step(pre, 480);
if (pre.getS().winner >= 0) { console.log('the game was over too soon: pick another seed\nresearch lockstep: FAILED'); process.exit(1); }
for (const P of pre.getS().players.slice(0, 2)) {
  P.ai = false; delete P.triage; P.research = null; P.labNeed = null;
  const L = pre.getE(P.lander);
  if (!pre.getS().buildings.some((b) => !b.dead && b.owner === P.id && b.type === 'lab' && b.built)) {
    const spot = pre.aiFindSpot(P.id, 'lab', L);
    pre.addBuilding(P.id, 'lab', spot.x, spot.y, true);
  }
  for (const g of ['chip', 'crystal', 'alloy']) L.stock[g] = (L.stock[g] || 0) + 60;
}
step(pre, 5);
const snap = pre.serializeGame();

// 2 and 3: saved mid-research, loaded, and a copy with other research.
{
  const a = device(() => {}), b = device(() => {});
  a.deserializeGame(snap);
  const S = a.getS();
  S.players[0].research = { key: 'cargo', t: 17.25 };
  const mid = a.serializeGame();
  b.deserializeGame(mid);
  check(a.hashState() === b.hashState(), 'a save made mid-research loads to the same fingerprint');
  step(a, 20); step(b, 20);
  check(a.hashState() === b.hashState() && b.getS().players[0].research && b.getS().players[0].research.t > 17.25, 'and plays on in step, the research going on');
  const c = device(() => {});
  c.deserializeGame(mid);
  const h0 = c.hashState();
  c.getS().players[0].research.t += 0.5;
  check(c.hashState() !== h0, 'research progress that differs changes the fingerprint');
  c.getS().players[0].research.t -= 0.5; c.getS().players[0].research.key = 'cells';
  check(c.hashState() !== h0, 'research of another upgrade changes the fingerprint');
  c.getS().players[0].research = null;
  check(c.hashState() !== h0, 'no research under way changes the fingerprint');
}

// 1 and 4: two devices in lockstep, ordering research.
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
const prints = [new Map(), new Map()];
let checks = 0, bad = 0, reloaded = false, rejoined = false, orders = 0, cancels = 0, midSnap = false;
const t0 = devs[0].getS().tick, ticks = minutes * 60 * 30;
for (let n = 0; n < ticks * 1.6 && devs[0].getS().tick - t0 < ticks; n++) {
  for (const d of devs) if (d.live) d.mpFrame(1 / 30 / 0.85);
  deliver();
  if (n % 90 === 45) {
    for (const d of devs) {
      if (!d.live || !d.MP.on || d.MP.paused || (d.fresh && !rejoined)) continue;
      const me = d.getME(), P = d.getS().players[me];
      if (P.research && !d.cancelled && orders >= 8) { d.MP.order('cancelResearch', []); d.cancelled = true; cancels++; } // (one Cancel each, its cost back)
      else if (!P.research) { const k = d.TECH_ORDER.find((t) => !(P.tech && P.tech[t])); if (k) d.MP.order('research', [k]); }
      orders++;
    }
  }
  if (!reloaded && devs[0].getS().tick - t0 > ticks / 2) {
    reloaded = true;
    midSnap = devs[0].getS().players.slice(0, 2).some((P) => P.research);
    devs[1].live = false;
    const d = device(send);
    d.mpJoin({ me: 1, send, speed: 1 });
    d.live = true; d.fresh = true;
    devs[1] = d; prints[1] = new Map();
  }
  if (devs[1].fresh && devs[1].MP.on && !rejoined && !devs[1].MP.ctl.get(1).slice(-1)[0].ai) rejoined = true;
  for (let k = 0; k < devs.length; k++) {
    const d = devs[k];
    if (!d.live || !d.MP.on) continue;
    const t = d.getS().tick;
    if (k === 1 && d.fresh && t <= d.MP.snapTurn * 3) continue;
    if (t % 30 === 0 && !prints[k].has(t)) prints[k].set(t, d.hashState());
  }
}
for (const [t, h] of prints[1]) { if (!prints[0].has(t)) continue; checks++; if (prints[0].get(t) !== h) bad++; }
const S = devs[0].getS(), S1 = devs[1].getS();
const techs = (s) => JSON.stringify(s.players.slice(0, 2).map((P) => P.tech || {}));
console.log(`  ran to ${(S.time / 60).toFixed(1)} min: ${orders} research orders (${cancels} Cancel); researched ${S.players.slice(0, 2).map((P) => Object.keys(P.tech || {}).join('+') || '-').join(' / ')}`);
check(S.winner < 0, 'the game is still on');
check(bad === 0 && checks > 60, `fingerprints compared ${checks}, differing ${bad}`);
check(devs.every((d) => d.MP.desyncs === 0), `no device saw a mismatch (${devs.map((d) => d.MP.desyncs).join('/')})`);
check(rejoined && midSnap, 'the second device reloaded with research under way and is back');
check(techs(S) === techs(S1) && S.players.slice(0, 2).every((P) => P.tech && Object.keys(P.tech).length), 'both colonies researched, the same on both devices');

// 5: the rival researches with the Lab on, and not with it off.
for (const upgrades of process.env.SKIP_RIVAL ? [] : ['lab', 'off', 'full']) {
  let d;
  for (const seed of [7, 23, 41]) { // (a game won before its time is up tells nothing: another planet)
    d = device(() => {});
    d.newGame({ seed, size: 3, difficulty: 'hard', autoplay: true, mode: 'versus', upgrades });
    step(d, 1260);
    if (d.getS().winner < 0) break;
  }
  const s = d.getS(), labs = s.buildings.filter((b) => !b.dead && b.type === 'lab').length;
  const did = s.players.filter((P) => P.research || (P.tech && Object.keys(P.tech).length));
  console.log(`  rival game, Upgrades ${upgrades}: ${(s.time / 60).toFixed(1)} min, ${labs} Labs, ${s.players.map((P) => `${P.style}: ${Object.keys(P.tech || {}).join('+') || '-'}${P.research ? ` (${P.research.key} under way)` : ''}`).join(', ')}`);
  if (upgrades === 'lab') check(labs > 0 && did.length > 0, 'with the Lab on the computer builds Labs and researches');
  else if (upgrades === 'off') check(labs === 0 && did.length === 0, 'with Upgrades off: no Lab and no research');
  else {
    // (phase 4: on Full the computer also puts up a Refit Works and refits by its doctrine, AI_REFIT)
    const works = s.buildings.filter((b) => !b.dead && b.type === 'works').length, fit = s.players.filter((P) => P.refit || (P.refits && Object.keys(P.refits).length));
    console.log(`  rival game, Upgrades full: ${works} Refit Works, ${s.players.map((P) => `${P.style}: ${Object.entries(P.refits || {}).map(([k, n]) => k + ' ' + n).join('+') || '-'}${P.refit ? ` (${P.refit.key} under way)` : ''}`).join(', ')}`);
    check(labs > 0 && did.length > 0 && works > 0 && fit.length > 0, 'with Upgrades on Full the computer researches, builds a Refit Works and refits');
  }
}
console.log(fails ? 'research lockstep: FAILED' : 'research lockstep: OK');
if (fails) process.exitCode = 1;

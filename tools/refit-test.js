#!/usr/bin/env node
// The Refit Works and the army's Mk tiers (the Upgrades setting on Full; docs/upgrades-plan.md phase 2), headless.
//  1. The Works is in a game only with Upgrades on Full (not Lab only, not Off), and a rival never builds one.
//  2. A refit is paid at the start, refunded in full on Cancel; a staffed Works finishes it; a second Works is faster.
//  3. Each tier's stat takes effect, on robots already out and on new ones: health, magazine, fire rate, hits on
//     buildings (Warbot), shield, regen and its time down (Bulwark), tank, cone, hits on forts and its blast (Torch),
//     health and dash (Skirmisher), capacitors, Crystal and jumps (Arc Caster), charge, reload and reach (Railgunner).
//  4. Saves and the sync check: a save mid-refit loads to the same fingerprint and plays on in step; refits that
//     differ change the fingerprint; checkSave turns down a refit past the last tier; a save from before has none.
//  5. Two devices in lockstep order refits (one Cancel each) and stay in step, and end with the same refits.
// Usage: node tools/refit-test.js   (about 2 minutes; SKIP_LOCKSTEP=1 leaves out 5)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const files = ['util.js', 'defs.js', 'world.js', 'path.js', 'sim.js', 'ai.js', 'missions.js', 'orders.js', 'lockstep.js'];
const src = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8')).join('\n') +
  '\n;globalThis.__api = { newGame, simStep, getS: () => S, hashState, serializeGame, deserializeGame, checkSave, MP, mpStart, mpJoin, mpIn, mpFrame, getME: () => ME, getE, addBuilding, addBot, ' +
  'aiFindSpot, refitOn, labOn, canPlace, applyOrder, REFITS, REFIT_ORDER, BOTS, BULWARK, TORCH, SKIRM, ARC, RAIL, WARBOT_HIT, botMag, botTank, refitVal, refitLv, botRange, gunCd, gunBld, ' +
  'shieldFail, bulwarkTick, arcFire, railFire, fuelBlast, damageBot, finishRefit, spendable };';
let fails = 0;
const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails++; };

function device(send) {
  const ctx = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Uint16Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, performance };
  ctx.sfx = () => {};
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const api = ctx.__api;
  api.send = send || (() => {});
  return api;
}
const step = (d, secs) => { const S = d.getS(), end = S.time + secs; while (S.time < end && S.winner < 0) d.simStep(1 / 30); };
const near = (a, b) => Math.abs(a - b) < 1e-9;

// 1. Which games have it.
for (const [upgrades, want] of [['full', true], ['lab', false], ['off', false]]) {
  const d = device();
  d.newGame({ seed: 5150, size: 1, difficulty: 'normal', autoplay: true, mode: 'versus', upgrades });
  const L = d.getE(d.getS().players[0].lander), spot = d.aiFindSpot(0, 'works', L);
  const ok = spot && d.canPlace(0, 'works', spot.x, spot.y).ok;
  check(d.refitOn() === want && !!ok === want, `Upgrades ${upgrades}: the Refit Works ${want ? 'can' : 'can\'t'} be built`);
}

// A game with Upgrades on Full, eight minutes of computer play; then colony 0 is a person's, with goods to refit with.
const pre = device();
pre.newGame({ seed: 5150, size: 2, difficulty: 'normal', autoplay: true, mode: 'versus', upgrades: 'full' });
step(pre, 480);
check(pre.getS().winner < 0, 'the game is still on after eight minutes');
check(!pre.getS().buildings.some((b) => b.type === 'works') && pre.getS().players.every((P) => !P.refit && !P.refits), 'no rival has built a Refit Works or refitted');
const S = pre.getS(), P0 = S.players[0], L0 = pre.getE(P0.lander);
for (const P of S.players.slice(0, 2)) { P.ai = false; delete P.triage; P.research = null; P.labNeed = null; }
for (const P of S.players.slice(0, 2)) { const L = pre.getE(P.lander); for (const g of ['chip', 'crystal', 'alloy']) L.stock[g] = (L.stock[g] || 0) + 80; }
const have = (g) => pre.spendable(0)[g] || 0;

// 2. Cost, Cancel, a staffed Works, and a second one.
check(pre.applyOrder(0, 'refit', ['warbot']) === 'Build a Refit Works first.', 'no refit without a Refit Works');
const spot = pre.aiFindSpot(0, 'works', L0), w1 = pre.addBuilding(0, 'works', spot.x, spot.y, true);
const before = { chip: have('chip'), alloy: have('alloy'), crystal: have('crystal') }, cost = pre.REFITS.warbot.mk[0].cost;
check(pre.applyOrder(0, 'refit', ['warbot']) === '' && P0.refit && P0.refit.key === 'warbot', 'a refit starts with a Refit Works');
check(Object.keys(cost).every((g) => near(have(g), before[g] - cost[g])), 'its cost is paid at the start');
check(/Already refitting/.test(pre.applyOrder(0, 'refit', ['torch'])), 'one refit at a time');
pre.applyOrder(0, 'cancelRefit', []);
check(!P0.refit && Object.keys(before).every((g) => near(have(g), before[g])), 'Cancel gives all of it back');
check(pre.applyOrder(0, 'refit', ['nonsense']) === 'Unknown refit.' && pre.applyOrder(0, 'refit', ['__proto__']) === 'Unknown refit.', 'an unknown refit is turned down');
const progress = (secs) => { pre.applyOrder(0, 'refit', ['bulwark']); step(pre, secs); const t = P0.refit ? P0.refit.t : Infinity; pre.applyOrder(0, 'cancelRefit', []); return t; };
const one = progress(30);
check(one > 5, `a Worker goes into the Works and refits (${one.toFixed(1)} s of work in 30 s)`);
const spot2 = pre.aiFindSpot(0, 'works', L0), w2 = pre.addBuilding(0, 'works', spot2.x, spot2.y, true);
const two = progress(30);
check(two > one * 1.5 && two < Infinity, `a second Works refits faster (${two.toFixed(1)} s of work in 30 s, against ${one.toFixed(1)})`);
pre.applyOrder(0, 'refit', ['warbot']);
step(pre, 90);
check(pre.refitLv(0, 'warbot') === 1 && !P0.refit, 'the refit finishes: Warbots Mk II');
void w1; void w2;

// 3. Each stat, on a robot already out and on a new one (refits set straight, as a finished refit leaves them).
const t = device();
t.newGame({ seed: 77, size: 1, difficulty: 'normal', mode: 'versus', upgrades: 'full' });
const T = t.getS(), Lt = t.getE(T.players[0].lander), bx = Lt.x + 3, by = Lt.y + 3;
const lv = (k, n) => { (T.players[0].refits = T.players[0].refits || {})[k] = n; };
const tierUp = (k) => { T.players[0].refit = { key: k, t: 0 }; t.finishRefit(0, Lt); };
// Warbot
const wb = t.addBot(0, 'warbot', bx, by);
check(wb.maxHp === 12 && t.botMag('warbot', 0) === 10 && near(t.gunCd(wb, 0.9), 0.9) && t.gunBld(wb) === 1, 'a stock Warbot: 12 health, 10 shots, fires every 0.9 s');
wb.hp = 6; tierUp('warbot');
check(wb.maxHp === 15 && wb.hp === 9 && t.addBot(0, 'warbot', bx, by).maxHp === 15, 'Warbot Mk II: health 15, for the one out (+3) and a new one');
tierUp('warbot');
check(t.botMag('warbot', 0) === 15 && t.addBot(0, 'warbot', bx, by).ammo === 15 && near(t.gunCd(wb, 0.9), 0.9 / 1.15), 'Warbot Mk III: 15 shots, fires 15% faster');
check(t.gunBld(wb) === 1, 'Warbot Mk III does not yet hit buildings harder');
tierUp('warbot');
check(t.gunBld(wb) === 1.25 && t.botMag('warbot', 1) === 10, 'Warbot Mk IV: hits buildings 25% harder; the other colony\'s are stock');
check(t.applyOrder(0, 'refit', ['warbot']) === 'Warbots are refitted all the way.', 'no tier past the Mk IV');
// Bulwark
const bw = t.addBot(0, 'bulwark', bx, by);
check(bw.sh === 40, 'a stock Bulwark: shield 40');
tierUp('bulwark');
bw.sh = 10; bw.shHit = -99; t.bulwarkTick(bw, 1);
check(near(bw.sh, 16) && t.addBot(0, 'bulwark', bx, by).sh === 55, 'Bulwark Mk II: recharges 6 a second, a new one has 55');
bw.sh = 54; t.bulwarkTick(bw, 1);
check(near(bw.sh, 55), 'Bulwark Mk II: its shield fills to 55');
t.shieldFail(bw);
check(near(bw.shDown - T.time, 8), 'Bulwark Mk II: down 8 s once worn down');
tierUp('bulwark');
t.shieldFail(bw);
check(near(bw.shDown - T.time, 5), 'Bulwark Mk III: down 5 s');
// Torch
check(t.botTank('torch', 0).cap === 12, 'a stock Torch: 12 s of fire');
tierUp('torch');
check(t.botTank('torch', 0).cap === 16 && t.addBot(0, 'torch', bx, by).gel === 16, 'Torch Mk II: a 16 s tank');
check(near(t.refitVal(0, 'torch', 'cone'), t.TORCH.cone), 'Torch Mk II: its flame is as wide as before');
tierUp('torch');
check(t.refitVal(0, 'torch', 'cone') > t.TORCH.cone && near(t.refitVal(0, 'torch', 'fort'), t.TORCH.fort * 1.2) && t.refitVal(0, 'torch', 'blast') < 1, 'Torch Mk III: a wider flame, 20% more against forts, a smaller blast');
// Skirmisher
tierUp('skirmisher');
check(t.addBot(0, 'skirmisher', bx, by).maxHp === 11, 'Skirmisher Mk II: health 11');
tierUp('skirmisher');
check(t.refitVal(0, 'skirmisher', 'dash') === 4.5 && t.refitVal(1, 'skirmisher', 'dash') === t.SKIRM.dashEvery, 'Skirmisher Mk III: dashes every 4.5 s');
// Arc Caster: a bolt into a pack of five foes hits one and jumps to three (stock) or four (Mk III)
const arcHits = () => {
  T.bots.filter((u) => u.owner === 1 && u.type === 'warbot').forEach((u) => { u.dead = true; });
  const foes = [0, 1, 2, 3, 4].map((k) => { const v = t.addBot(1, 'warbot', bx + 1, by); v.x = bx + 1.5 + k * 0.6; v.y = by + 0.5; v.hp = v.maxHp = 100; return v; });
  const a = t.addBot(0, 'arccaster', bx, by); a.gel = 10;
  t.arcFire(a, foes[0], 1);
  const n = foes.filter((v) => v.hp < 100).length;
  a.dead = true; foes.forEach((v) => { v.dead = true; });
  return n;
};
const arc0 = arcHits();
tierUp('arccaster');
check(t.botTank('arccaster', 0).cap === 14 && t.botTank('arccaster', 0).per === 7 && t.addBot(0, 'arccaster', bx, by).gel === 14, 'Arc Caster Mk II: 14 bolts, 7 a Crystal');
tierUp('arccaster');
const arc2 = arcHits();
check(arc0 === 4 && arc2 === 5, `Arc Caster Mk III: a bolt hits ${arc2} packed robots (stock: ${arc0})`);
// Railgunner
const rg = t.addBot(0, 'railgunner', bx, by);
t.railFire(rg, bx + 3, by, 1);
check(rg.cd === 5 && t.botRange(rg) === 5 && t.refitVal(0, 'railgunner', 'charge') === 0.8, 'a stock Railgunner: charge 0.8 s, reload 5 s, reach 5');
tierUp('railgunner');
check(t.refitVal(0, 'railgunner', 'charge') === 0.6, 'Railgunner Mk II: charges in 0.6 s');
tierUp('railgunner');
t.railFire(rg, bx + 3, by, 1);
check(rg.cd === 4 && t.botRange(rg) === 5.5, 'Railgunner Mk III: reloads in 4 s, reaches 5.5');
void lv;

// 4. Saves and the sync check.
{
  const a = device(), b = device();
  a.deserializeGame(pre.serializeGame());
  const A = a.getS();
  A.players[0].refit = { key: 'torch', t: 21.5 };
  const mid = a.serializeGame();
  b.deserializeGame(mid);
  check(a.hashState() === b.hashState(), 'a save made mid-refit loads to the same fingerprint');
  step(a, 15); step(b, 15);
  check(a.hashState() === b.hashState() && b.getS().players[0].refit && b.getS().players[0].refit.t > 21.5, 'and plays on in step, the refit going on');
  const c = device(); c.deserializeGame(mid);
  const h0 = c.hashState(), C = c.getS().players[0];
  C.refit.t += 0.5; check(c.hashState() !== h0, 'refit progress that differs changes the fingerprint'); C.refit.t -= 0.5;
  C.refit.key = 'bulwark'; check(c.hashState() !== h0, 'a refit of another kind changes the fingerprint'); C.refit.key = 'torch';
  C.refits.warbot = 2; check(c.hashState() !== h0, 'tiers done that differ change the fingerprint'); C.refits.warbot = 1;
  check(c.hashState() === h0, 'and put back, it matches again');
  const o = JSON.parse(mid);
  const bad = (f) => { const x = JSON.parse(mid); f(x); try { a.checkSave(x); return false; } catch (e) { return true; } };
  check(!bad(() => {}), 'checkSave lets the save through');
  check(bad((x) => { x.players[0].refits.warbot = 9; }) && bad((x) => { x.players[0].refits.nope = 1; }) && bad((x) => { x.players[0].refit = { key: 'torch', t: -1 }; }), 'checkSave turns down refits that cannot be');
  check(bad((x) => { x.players[0].refits.warbot = 3; x.players[0].refit = { key: 'warbot', t: 0 }; }), 'checkSave turns down a refit past the last tier');
  delete o.players[0].refits; delete o.players[0].refit;
  const old = device(); old.deserializeGame(JSON.stringify(o));
  check(old.refitLv(0, 'warbot') === 0 && old.getS().players[0].refit == null, 'a save without refits loads with none');
}

// 5. Two devices in lockstep, ordering refits.
if (!process.env.SKIP_LOCKSTEP) {
  const snap = pre.serializeGame();
  const log = [], devs = [];
  let seq = 0;
  const send = (msg) => { log.push({ ...JSON.parse(JSON.stringify(msg)), seq: ++seq }); };
  const deliver = () => { while (log.length) { const m = log.shift(); for (const d of devs) d.mpIn(JSON.parse(JSON.stringify(m))); } };
  for (const k of [0, 1]) {
    const d = device(send);
    d.deserializeGame(snap);
    const P = d.getS().players[1], L = d.getE(P.lander);
    if (!d.getS().buildings.some((b) => !b.dead && b.owner === 1 && b.type === 'works')) { const sp = d.aiFindSpot(1, 'works', L); d.addBuilding(1, 'works', sp.x, sp.y, true); }
    d.mpStart({ me: k, humans: [0, 1], send });
    devs.push(d);
  }
  const prints = [new Map(), new Map()];
  let orders = 0, cancels = 0;
  const t0 = devs[0].getS().tick, ticks = 3 * 60 * 30;
  for (let n = 0; n < ticks * 1.6 && devs[0].getS().tick - t0 < ticks; n++) {
    for (const d of devs) d.mpFrame(1 / 30 / 0.85);
    deliver();
    if (n % 90 === 45) for (const d of devs) {
      if (!d.MP.on || d.MP.paused) continue;
      const me = d.getME(), P = d.getS().players[me];
      if (P.refit && !d.cancelled && orders >= 6) { d.MP.order('cancelRefit', []); d.cancelled = true; cancels++; }
      else if (!P.refit) { const k = d.REFIT_ORDER.find((x) => d.refitLv(me, x) < d.REFITS[x].mk.length); if (k) d.MP.order('refit', [k]); }
      orders++;
    }
    for (let k = 0; k < 2; k++) { const d = devs[k], tk = d.getS().tick; if (d.MP.on && tk % 30 === 0 && !prints[k].has(tk)) prints[k].set(tk, d.hashState()); }
  }
  let checks = 0, differ = 0;
  for (const [tk, h] of prints[1]) { if (!prints[0].has(tk)) continue; checks++; if (prints[0].get(tk) !== h) differ++; }
  const refits = (d) => JSON.stringify(d.getS().players.slice(0, 2).map((P) => P.refits || {}));
  console.log(`  lockstep: ${orders} orders (${cancels} Cancel), refits ${refits(devs[0])}`);
  check(differ === 0 && checks > 60, `fingerprints compared ${checks}, differing ${differ}`);
  check(devs.every((d) => d.MP.desyncs === 0), 'no device saw a mismatch');
  check(refits(devs[0]) === refits(devs[1]) && devs[0].getS().players.slice(0, 2).every((P) => P.refits && Object.values(P.refits).some((v) => v > 0)), 'both colonies refitted, the same on both devices');
}

console.log(fails ? 'refits: FAILED' : 'refits: OK');
if (fails) process.exitCode = 1;

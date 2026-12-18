#!/usr/bin/env node
// The Refit Works and its Mk tiers (the Upgrades setting on Full; docs/upgrades-plan.md phases 2 and 3), headless.
//  1. The Works is in a game only with Upgrades on Full (not Lab only, not Off), and a rival never builds one.
//  2. A refit is paid at the start, refunded in full on Cancel; a staffed Works finishes it; a second Works is faster.
//  3. Each tier's stat takes effect, on robots already out and on new ones: health, magazine, fire rate, hits on
//     buildings (Warbot), shield, regen and its time down (Bulwark), tank, cone, hits on forts and its blast (Torch),
//     health and dash (Skirmisher), capacitors, Crystal and jumps (Arc Caster), charge, reload and reach (Railgunner).
//  3b. The colony's kinds (phase 3): Workers (health, pace off roads), Haulers (health, pace on roads), trucks (road wear,
//     health, a Tanker's blast), Freight Trains (upgrade cost and fitting time, speeding up and braking), aircraft (Fuel,
//     health, bombs on buildings), ships (Fuel, health, a Ferry's seats) and defences (reach, Sentry Optics for Pulse
//     Turrets, armor for those standing and new ones, repair to the new full).
//  3c. Sentry Optics with the Works on: the Lab no longer offers it, a save that has it loads with Defences Mk II, the
//     rival's doctrine skips it (Warden too) and goes on; with the Lab only it stays the Lab's.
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
  'shieldFail, bulwarkTick, arcFire, railFire, fuelBlast, damageBot, finishRefit, spendable, moveAlong, wearRoad, trainUpCost, trainFit, trainBt, orderTrainArmor, fitTrainArmor, ' +
  'ferrySeats, fuelBurn, flightFuel, bombImpact, turretRange, auraRange, shotsPer, armorMax, repairCost, startResearch, labTechs, tech, aiResearch, refitHp, refitTiers, AI_LAB, BDEFS, BOMBER, ' +
  'T_GROUND, WEAR_TRUCK, WEAR_TRAIN, TRAIN_ARMOR, FERRY_SEATS, killBot: (u) => damageBot(u, 1e6) };';
let fails = 0;
const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails++; };

function device(send) {
  const ctx = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Uint16Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, performance };
  ctx.sfx = () => {};
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const api = ctx.__api;
  api.ctx = ctx;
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
// (On Normal the rival puts up its own Works by then, phase 4: AI_REFIT. This game is on Easy, where it never refits.)
const pre = device();
pre.newGame({ seed: 5150, size: 2, difficulty: 'easy', autoplay: true, mode: 'versus', upgrades: 'full' });
step(pre, 480);
check(pre.getS().winner < 0, 'the game is still on after eight minutes');
check(!pre.getS().buildings.some((b) => b.type === 'works') && pre.getS().players.every((P) => !P.refit && !P.refits), 'no rival on Easy has built a Refit Works or refitted');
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
pre.addBot(0, 'worker', L0.x + 0.5, L0.y + 1.5); // (its own Worker: the colony's are all busy after the autoplay, and the workforce frees one only after ~15 s)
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

// 3b. The colony's kinds (phase 3), each on what is already out and what comes after.
{
  const W = T.W, L = Lt;
  // A straight run of open ground (or of road, laid here for the test) to time a robot over.
  const runAt = () => {
    for (let y = 2; y < T.H - 2; y++) for (let x = 2; x < W - 12; x++) {
      let ok = true;
      for (let k = 0; k < 10 && ok; k++) { const q = y * W + x + k; ok = T.terrain[q] === t.T_GROUND && !T.bAt[q] && !T.road[q] && !T.res[q] && !(T.ramp && T.ramp[q]) && !(T.rail && T.rail[q]) && !(T.ford && T.ford[q]); }
      // (clear of every rival's Command Base too: one with armed robots inside fires from its hatches, and a robot keeps out of its reach)
      if (ok && Math.abs(x - L.x) + Math.abs(y - L.y) > 8 && T.players.every((P, p) => p === 0 || !P.lander || Math.hypot(Math.max(x - t.getE(P.lander).x, 0, t.getE(P.lander).x - x - 9), y - t.getE(P.lander).y) > 8)) return { x, y };
    }
    return null;
  };
  const run = runAt();
  const pace = (u, road) => {
    const tiles = [];
    for (let k = 0; k < 10; k++) { const q = run.y * W + run.x + k; tiles.push(q); if (road) { T.road[q] = 1; T.pave[q] = 1; } }
    u.x = run.x + 0.5; u.y = run.y + 0.5; u.path = tiles.slice(1); u.pi = 0; u.vel = 0; u.bat = 100; u.task = null; u.rv = -1;
    for (let k = 0; k < 60; k++) t.moveAlong(u, 1 / 30);
    const d = u.x - (run.x + 0.5);
    if (road) for (const q of tiles) { T.road[q] = 0; T.pave[q] = 0; }
    u.path = null;
    return d;
  };
  check(!!run, 'a run of open ground to time robots over');
  // Workers
  const wk = t.addBot(0, 'worker', bx, by);
  const off0 = pace(wk, false);
  check(wk.maxHp === 5, 'a stock Worker: health 5');
  wk.hp = 3; tierUp('worker');
  check(wk.maxHp === 8 && wk.hp === 6 && t.addBot(0, 'worker', bx, by).maxHp === 8, 'Workers Mk II: health 8, for the one out (+3) and a new one');
  const off1 = pace(wk, false);
  tierUp('worker');
  const off2 = pace(wk, false);
  check(near(off1, off0) && off2 / off0 > 1.2 && off2 / off0 < 1.3, `Workers Mk III: a quarter faster off roads (${off0.toFixed(2)} → ${off2.toFixed(2)} tiles in 2 s; Mk II ${off1.toFixed(2)})`);
  // Haulers
  const hl = t.addBot(0, 'hauler', bx, by);
  const rd0 = pace(hl, true);
  tierUp('hauler');
  check(hl.maxHp === 8 && t.addBot(0, 'hauler', bx, by).maxHp === 8, 'Haulers Mk II: health 8');
  tierUp('hauler');
  const rd2 = pace(hl, true);
  check(rd2 / rd0 > 1.07 && rd2 / rd0 < 1.13, `Haulers Mk III: 10% faster on roads (${rd0.toFixed(2)} → ${rd2.toFixed(2)} tiles in 2 s)`);
  // Trucks
  const tk = t.addBot(0, 'truck', bx, by), tn = t.addBot(0, 'tanker', bx, by), q0 = run.y * W + run.x;
  const wear = (u) => { T.road[q0] = 1; T.pave[q0] = 2; T.wear[q0] = 0; t.wearRoad(q0, u); const w = T.wear[q0]; T.road[q0] = 0; T.pave[q0] = 0; T.wear[q0] = 0; return w; };
  check(wear(tk) === t.WEAR_TRUCK && wear(tn) === t.WEAR_TRUCK && tk.maxHp === 8, 'a stock Freight Truck and Tanker: wear 3 a tile, health 8');
  const rt = t.addBot(0, 'roadtrain', bx, by);
  check(wear(rt) === t.WEAR_TRAIN && rt.maxHp === 14, 'a stock Road Train: wear 8 a tile, health 14');
  tierUp('truck');
  check(wear(rt) === 5, `Trucks Mk II: a Road Train wears a third less (${wear(rt)} a tile)`);
  check(wear(tk) === 2 && wear(tn) === 2 && wear(t.addBot(1, 'truck', bx, by)) === t.WEAR_TRUCK, 'Trucks Mk II: Freight Trucks and Tankers wear 2 a tile (the other colony\'s 3)');
  tk.hp = 4; tierUp('truck');
  check(rt.maxHp === 21, `Trucks Mk III: a Road Train's health 14 → ${rt.maxHp}`);
  check(tk.maxHp === 12 && tk.hp === 8 && tn.maxHp === 12 && t.addBot(0, 'tanker', bx, by).maxHp === 12, 'Trucks Mk III: armored cabs, health 12 for those out and new ones');
  const blasts = [];
  const real = t.ctx.fuelBlast;
  t.ctx.fuelBlast = (x, y, kind, full) => { blasts.push(full); };
  for (const p of [1, 0]) { const v = t.addBot(p, 'tanker', bx + 2, by + 2); v.carry = 'fuel'; v.carryN = 10; t.killBot(v); }
  t.ctx.fuelBlast = real;
  check(blasts.length === 2 && near(blasts[0], 1) && near(blasts[1], 0.6), `Trucks Mk III: a full Tanker's blast ${blasts[1]} of a stock one's ${blasts[0]}`);
  // Freight Trains
  const ft = t.addBot(0, 'freight', bx, by), st = t.addBuilding(0, 'station', bx + 4, by + 4, true);
  const sum = (c) => Object.values(c).reduce((a, n) => a + n, 0);
  check(t.trainFit('armor', 0) === t.TRAIN_ARMOR.fit && sum(t.trainUpCost('armor', 0)) === sum(t.TRAIN_ARMOR.cost), 'stock trains: armor costs and takes as it did');
  const acc0 = t.trainBt(ft).accel;
  tierUp('train');
  const cut = t.trainUpCost('armor', 0);
  check(t.trainFit('armor', 0) === t.TRAIN_ARMOR.fit / 2 && sum(cut) < sum(t.TRAIN_ARMOR.cost) && sum(cut) >= sum(t.TRAIN_ARMOR.cost) * 0.7 && sum(t.trainUpCost('armor', 1)) === sum(t.TRAIN_ARMOR.cost),
    `Freight Trains Mk II: armor fitted in ${t.trainFit('armor', 0)} s, for ${JSON.stringify(cut)} (stock ${JSON.stringify(t.TRAIN_ARMOR.cost)})`);
  const pay0 = { ...t.spendable(0) };
  check(t.orderTrainArmor(0, ft) === '' && Object.keys(cut).every((g) => near(pay0[g] - (t.spendable(0)[g] || 0), cut[g])), 'Freight Trains Mk II: an armor order takes the lower cost from storage');
  ft.inside = st.id;
  for (let k = 0; k < 7 && ft.armorOrder; k++) t.fitTrainArmor(ft, 1);
  check(ft.armored === 1, 'Freight Trains Mk II: the yard fits the armor in half the time');
  ft.inside = 0;
  tierUp('train');
  check(near(t.trainBt(ft).accel, acc0 * 1.2) && near(t.trainBt(ft).brake, t.BOTS.freight.brake * 1.2) && t.trainBt(ft).speed === t.BOTS.freight.speed, 'Freight Trains Mk III: speed up and brake 20% quicker, same top speed');
  ft.long = 1;
  check(near(t.trainBt(ft).accel, acc0 * 0.8 * 1.2), 'Freight Trains Mk III: a Long Train too');
  delete ft.long;
  // Aircraft
  const bm = t.addBot(0, 'bomber', bx, by), cp = t.addBot(0, 'cargoplane', bx, by), ff0 = t.flightFuel(cp, 20);
  check(t.fuelBurn(bm) === 1 && bm.maxHp === 16, 'a stock Vulcan Bomber: full burn, health 16');
  tierUp('air');
  check(near(t.fuelBurn(cp), 0.8) && near(t.flightFuel(cp, 20), ff0 * 0.8) && t.fuelBurn(t.addBot(1, 'cargoplane', bx, by)) === 1, 'Aircraft Mk II: 20% less Fuel (the other colony\'s burn as before)');
  const foeWall = () => { const w = t.addBuilding(1, 'wall', bx + 7, by + 7, true); return w; };
  const bombed = () => { const w = foeWall(), a0 = w.armor; t.bombImpact({ x1: w.x + 0.5, y1: w.y + 0.5, owner: 0, target: w.id }); w.dead = true; T.bAt[w.y * W + w.x] = 0; return a0 - w.armor; };
  const bomb0 = bombed();
  tierUp('air');
  const bomb2 = bombed();
  check(bm.maxHp === 20 && cp.maxHp === 30 && t.addBot(0, 'airship', bx, by).maxHp === 50, 'Aircraft Mk III: a quarter more health (Bomber 20, Cargo Plane 30, Airship 50)');
  check(near(bomb0, t.BOMBER.damage) && near(bomb2, t.BOMBER.damage * 1.25), `Aircraft Mk III: a bomb knocks ${bomb2} off a building (stock ${bomb0})`);
  // Ships
  const cs = t.addBot(0, 'cargoship', bx, by), fy = t.addBot(0, 'ferry', bx, by);
  check(t.fuelBurn(cs) === 1 && t.ferrySeats(fy) === t.FERRY_SEATS, 'stock ships: full burn, a Ferry seats 6');
  tierUp('ship');
  check(near(t.fuelBurn(cs), 0.75) && t.ferrySeats(fy) === t.FERRY_SEATS, 'Ships Mk II: 25% less Fuel');
  tierUp('ship');
  check(cs.maxHp === 39 && fy.maxHp === 34 && t.addBot(0, 'tankship', bx, by).maxHp === 34 && t.ferrySeats(fy) === 8, 'Ships Mk III: 30% more health (Container Ship 39, Ferry and Tanker Ship 34), a Ferry seats 8');
  // Defences
  const place = (type, dx) => t.addBuilding(0, type, bx + dx, by - 6, true);
  const tu = place('turret', 0), mg = place('minigun', 1), mo = place('mortar', 2), fl = place('flak', 3), wl = place('wall', 4), dq = place('disruptor', 5);
  const r0 = { tu: t.turretRange(tu), mg: t.auraRange(mg), mo: t.auraRange(mo), fl: t.auraRange(fl), dq: t.auraRange(dq) };
  check(r0.tu === 5 && r0.mg === 0 && t.shotsPer(tu) === 4 && wl.armor === 40, 'stock defences: Pulse Turret reach 5 and 4 shots a Crystal, no extra reach, a Wall 40');
  tierUp('defence');
  check(t.turretRange(tu) === 6.5 && t.shotsPer(tu) === 6 && t.tech(0, 'sentry'), 'Defences Mk II: a Pulse Turret reaches 6.5 with 6 shots a Crystal (Sentry Optics)');
  check(t.auraRange(mg) === 0.5 && t.auraRange(mo) === 0.5 && t.auraRange(fl) === 0.5 && t.auraRange(dq) === 0, 'Defences Mk II: Minigun Nests, Mortar Pits and Flak Guns reach half a tile further (not a Disruptor)');
  wl.armor = 30;
  tierUp('defence');
  const wl2 = place('wall', 6), gt = place('gate', 7);
  check(wl.armor === 40 && t.armorMax(wl) === 50 && wl2.armor === 50 && gt.armor === 40 && near(tu.armor, 25), 'Defences Mk III: Walls 50, Gates 40, a quarter more for each defence (one standing gains 10, a new Wall has 50)');
  check(t.repairCost(wl) === 1 && t.armorMax(t.addBuilding(1, 'wall', bx + 8, by - 6, true)) === 40 && t.armorMax(place('depot', 9)) === t.BDEFS.depot.armor, 'Defences Mk III: a Wall at 40 is repaired (to 50); the other colony\'s and other buildings as before');
  check(t.refitTiers(wl) === 2 && t.refitTiers(wk) === 2 && t.refitTiers(t.addBot(0, 'grader', bx, by)) === 0 && t.refitTiers(t.addBot(1, 'warbot', bx, by)) === 0, 'the marks drawn: two for a Mk III, none for a kind that has no refit or is stock');
}

// 3c. Sentry Optics with the Works on (Defences Mk II), and with the Lab only (the Lab's still).
{
  const g = device();
  g.newGame({ seed: 77, size: 1, difficulty: 'normal', mode: 'versus', upgrades: 'full' });
  const G = g.getS(), L = g.getE(G.players[0].lander);
  check(!g.labTechs().includes('sentry') && g.labTechs().length === 6, 'Upgrades Full: the Lab offers six upgrades, not Sentry Optics');
  g.addBuilding(0, 'lab', L.x + 4, L.y - 4, true);
  for (const k of ['chip', 'crystal', 'alloy']) L.stock[k] = (L.stock[k] || 0) + 60;
  check(/Refit Works/.test(g.startResearch(0, 'sentry')) && !G.players[0].research, 'Upgrades Full: Sentry Optics can\'t be researched at the Lab');
  // a save made with Sentry Optics researched (before it moved), loaded with the Works on
  G.players[0].tech = { sentry: true, cargo: true };
  const old = device(); old.deserializeGame(g.serializeGame());
  check(old.refitLv(0, 'defence') === 1 && old.tech(0, 'sentry') && old.refitLv(1, 'defence') === 0, 'a save with Sentry Optics loads with Defences Mk II (and the other colony without)');
  const hs = old.hashState(), again = device(); again.deserializeGame(old.serializeGame());
  check(again.hashState() === hs && again.refitLv(0, 'defence') === 1, 'and saved again, it loads the same');
  // the rival's doctrine: the Warden's list starts with Sentry Optics; on Full it skips it and researches the next
  const P1 = G.players[1], L1 = g.getE(P1.lander);
  g.addBuilding(1, 'lab', L1.x + 4, L1.y - 4, true);
  for (const k of ['chip', 'crystal', 'alloy', 'cement']) L1.stock[k] = (L1.stock[k] || 0) + 80;
  P1.ai = true; P1.style = 'turtle'; P1.labT = 0; G.time = Math.max(G.time, g.AI_LAB.from + 1);
  check(g.AI_LAB.order.turtle[0] === 'sentry', 'the Warden\'s list starts with Sentry Optics');
  let err = '';
  try { g.aiResearch(1, G.buildings.filter((b) => !b.dead && b.owner === 1)); } catch (e) { err = e.message; }
  check(!err && P1.research && P1.research.key === g.AI_LAB.order.turtle[1], `Upgrades Full: the Warden skips it and researches ${P1.research ? P1.research.key : err || 'nothing'}`);
  // with the Lab only, it is still the Lab's
  const h = device();
  h.newGame({ seed: 77, size: 1, difficulty: 'normal', mode: 'versus', upgrades: 'lab' });
  const H = h.getS(), Lh = h.getE(H.players[0].lander);
  h.addBuilding(0, 'lab', Lh.x + 4, Lh.y - 4, true);
  for (const k of ['chip', 'crystal', 'alloy']) Lh.stock[k] = (Lh.stock[k] || 0) + 60;
  check(h.labTechs().includes('sentry') && h.startResearch(0, 'sentry') === '', 'Upgrades Lab only: Sentry Optics is the Lab\'s, as before');
  H.players[0].tech = { sentry: true }; H.players[0].research = null;
  const o2 = device(); o2.deserializeGame(h.serializeGame());
  check(o2.refitLv(0, 'defence') === 0 && o2.getS().players[0].refits == null && o2.tech(0, 'sentry'), 'Upgrades Lab only: a save with it loads unchanged (no refits)');
}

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

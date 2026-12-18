#!/usr/bin/env node
// The Mandate Array (MANDATE, BDEFS.mandate): a lock onto a computer colony takes MANDATE.lock s with power and upkeep,
// runs back while jammed or starved and slower for the target's Disruptor Towers; taken, the colony is its holder's ally
// (foes, teamOf), its army is handed over (and what its Foundry makes after), and the upkeep (Crystal and Chips from
// storage, growing the longer it holds) is drained; out of upkeep for MANDATE.starve s, or the Array destroyed, it breaks
// free: its robots go back to it and turn on the holder, and no Array can take it for MANDATE.immune s. A person's
// colony keeps its robots and slips the hold by standing armed robots at the Array. Every rival held for MANDATE.settle
// s wins. Saves mid-lock and mid-hold load to the same fingerprint and play on in step.
// Usage: node tools/mandate-test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const files = ['util.js', 'defs.js', 'world.js', 'path.js', 'sim.js', 'ai.js', 'missions.js', 'orders.js'];
const src = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8')).join('\n');
let fails = 0;
const check = (ok, what, x) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${ok || x === undefined ? '' : '  ' + JSON.stringify(x)}`); if (!ok) fails++; };
function device() {
  const ctx = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Uint16Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, performance, sfx: () => {} };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  ctx.VERBOSE = VERBOSE;
  return ctx;
}
globalThis.VERBOSE = process.argv.includes('-v');
const run = (c, code) => vm.runInContext(`(() => { ${code} })()`, c);

// Colonies thinking for themselves (the targets need their armies), colony 0's Array built beside its base with two
// fuelled Generators and the goods for its upkeep.
const SETUP = (players, seed) => `
  newGame({ seed: ${seed}, mode: 'versus', players: ${players}, size: 1, murmur: 'off', mega: true, events: false, humans: [], difficulty: 'normal' });
  S.players[0].ai = false; // (colony 0 is a person's: nothing of its own spends the goods the Array's upkeep comes from)
  const L = getE(S.players[0].lander);
  for (let j = L.y - 9; j <= L.y + 9; j++) for (let i = L.x - 9; i <= L.x + 9; i++) {
    if (!inMap(i, j)) continue; const t = tIdx(i, j); if (S.bAt[t]) continue;
    S.terrain[t] = T_GROUND; S.elev[t] = S.elev[tIdx(L.x, L.y)]; S.res[t] = R_NONE; S.amt[t] = 0; S.ramp[t] = 0; if (S.decor) S.decor[t] = 0;
  }
  terrainChanged(); computeTerritory();
  const A = addBuilding(0, 'mandate', L.x - 7, L.y + 3, true);
  const G = [addBuilding(0, 'generator', L.x - 3, L.y + 3, true), addBuilding(0, 'generator', L.x - 3, L.y + 5, true)];
  globalThis.A = A; globalThis.G = G; globalThis.L = L;
  globalThis.feed = () => { for (const g of G) { g.stock.fuel = 10; g.energy = Math.max(g.energy || 0, 5); } };
  globalThis.step = (secs, until) => { const t0 = S.time; let k = 0; while (S.time < t0 + secs && S.winner < 0 && !(until && until())) { if (k++ % 30 === 0) feed(); simStep(SIM_STEP); } return S.time - t0; };
  globalThis.stock = (n) => { L.stock.crystal = n; L.stock.chip = n; };
  globalThis.army = (p, n) => { const B = getE(S.players[p].lander); for (let k = 0; k < n; k++) addBot(p, 'warbot', B.x + 0.5 + (k % 3), B.y + 2.5 + Math.floor(k / 3)); };
  globalThis.PR = (m) => { if (globalThis.VERBOSE) console.log('   ', m, Math.round(S.time)); };
  SURRENDER.after = 1e9; for (const k in DIFFICULTY) DIFFICULTY[k].grace = 1e9; // (no rival gives up or marches mid-test)
  feed(); stock(400);
`;

console.log('Mandate Array: a lock on a computer colony, the hold, its upkeep, breaking free');
{
  const c = device();
  const r = JSON.parse(run(c, SETUP(3, 21) + `
    const out = {};
    S.time = 600; out.early = /opens/i.test(mandateAim(A, 1));
    MANDATE.at = 0; // (open at once: the rivals still early in their game)
    aiMandateFoe = () => null; // (colony 1 doesn't march in to jam it: aiJamGup; the test jams it by hand)
    army(1, 6); step(5);
    out.armyB4 = S.bots.filter((u) => !u.dead && u.owner === 1 && isArmy(u)).length;
    out.why = applyOrder(0, 'mandateAim', [A.id, 1]);
    PR('out.aimed = ');
    out.aimed = A.mnTo === 1;
    // jammed: an enemy warbot at the Array runs its lock back
    step(30); const t30 = A.mnT;
    const w = addBot(1, 'warbot', A.x - 1.5, A.y + 1.5); w.ammo = 20;
    step(2); out.jam = A.mnJam === 2 && A.mnT < t30 + 0.5; killBot(w, true); step(1);
    const crB4 = spendable(0).crystal;
    step(MANDATE.lock + 20, () => (A.mnHold ?? -1) >= 0);
    out.held = A.mnHold === 1 && hjHeld(1, 0); if (!out.held) out.st = A.status;
    PR('out.allies =');
    out.allies = !foes(0, 1) && !foes(1, 0) && teamOf(1) === teamOf(0);
    out.crPaid = crB4 - spendable(0).crystal;
    out.armyOurs = S.bots.filter((u) => !u.dead && u.hjFrom === 1 && u.owner === 0).length;
    out.armyTheirs = S.bots.filter((u) => !u.dead && u.owner === 1 && isArmy(u)).length;
    out.cmd = applyOrder(0, 'command', [S.bots.filter((u) => u.hjFrom === 1).map((u) => u.id), { i: L.x, j: L.y + 2 }]);
    // its Foundry's next warbots come to us too
    step(120);
    PR('out.newOurs ');
    out.newOurs = S.bots.filter((u) => !u.dead && u.hjFrom === 1).length;
    out.drain = JSON.stringify(mandateDrain(0));
    // the hold's upkeep grows with time
    const r0 = mandateRate(A).crystal; A.mnH = MANDATE.growEvery * 2 + 1; out.grow = mandateRate(A).crystal > r0;
    // a save mid-hold loads to the same fingerprint
    out.hash = hashState() >>> 0; out.save = serializeGame();
    // starved: the hold breaks after MANDATE.starve s
    MANDATE_COST.hold.crystal = 1e4; // (more than any storage holds)
    step(MANDATE.starve + 5, () => !hjHeld(1));
    PR('out.freed =');
    out.freed = !hjHeld(1) && foes(0, 1);
    out.back = S.bots.filter((u) => !u.dead && u.hjFrom !== undefined).length === 0;
    out.immune = /broken free/.test(mandateWhyNot(A, 1));
    return JSON.stringify(out);
  `));
  check(r.early, 'not before it opens');
  check(r.why === '' && r.aimed, 'the panel locks onto a rival colony', r.why);
  check(r.jam === true, 'an enemy warbot at it jams it, its lock running back', r.jam);
  check(r.held, 'the lock takes the colony', r.st);
  check(r.allies, 'the held colony is its holder\'s ally both ways');
  check(r.crPaid > 0, 'the lock\'s upkeep comes out of storage', r.crPaid);
  check(r.armyOurs > 0 && r.armyTheirs === 0, 'its army is handed over', [r.armyOurs, r.armyTheirs, r.armyB4]);
  check(r.cmd && r.cmd.n > 0, 'the holder commands it like its own', r.cmd);
  check(r.newOurs >= r.armyOurs, 'what its Foundry makes after comes too', [r.newOurs, r.armyOurs]);
  check(/crystal/.test(r.drain) && /chip/.test(r.drain), 'the drain shows for the economy panel', r.drain);
  check(r.grow, 'the hold costs more the longer it is held');
  check(r.freed && r.back, 'out of upkeep it breaks free, its robots going back', [r.freed, r.back]);
  check(r.immune, 'and no Array can take it again at once');
  // the save, loaded elsewhere
  const d = device();
  d.SAVE = r.save;
  const h2 = run(d, 'deserializeGame(SAVE); return hashState() >>> 0;');
  check(h2 === r.hash, 'a save mid-hold loads to the same fingerprint', [h2, r.hash]);
}

console.log('Destroyed, the hold breaks; Disruptor Towers slow the lock; every rival held wins');
{
  const c = device();
  const r = JSON.parse(run(c, SETUP(2, 33) + `
    const out = {};
    MANDATE.at = 0;
    const T = getE(S.players[1].lander);
    out.sp0 = mandateSpeed(1);
    const D = [addBuilding(1, 'disruptor', T.x - 2, T.y - 3, true), addBuilding(1, 'disruptor', T.x + 3, T.y - 3, true)];
    out.sp2 = mandateSpeed(1);
    for (const d of D) destroyBuilding(d);
    mandateAim(A, 1);
    step(MANDATE.lock + 20, () => (A.mnHold ?? -1) >= 0);
    out.held = hjHeld(1, 0);
    step(MANDATE.settle + 5, () => S.winner >= 0);
    out.win = S.winner === 0 && S.endHow === 'mandate';
    return JSON.stringify(out);
  `));
  check(r.sp0 === 1 && Math.abs(r.sp2 - (1 - 2 * 0.15)) < 1e-9, 'Disruptor Towers by the target base slow the lock', [r.sp0, r.sp2]);
  check(r.held && r.win, 'holding every rival for the settle time wins', r);
  const c2 = device();
  const r2 = JSON.parse(run(c2, SETUP(3, 8) + `
    const out = {};
    MANDATE.at = 0; step(30);
    mandateAim(A, 1);
    const mid = []; step(60); mid.push(hashState() >>> 0); const save = serializeGame();
    step(MANDATE.lock, () => (A.mnHold ?? -1) >= 0);
    out.held = hjHeld(1, 0);
    out.mine = S.bots.filter((u) => u.hjFrom === 1).map((u) => u.id);
    destroyBuilding(A);
    step(2);
    out.free = !hjHeld(1) && foes(0, 1);
    out.backTo1 = out.mine.every((id) => { const u = getE(id); return !u || u.dead || u.owner === 1; });
    out.noWin = S.winner < 0;
    out.save = save; out.mid = mid[0];
    return JSON.stringify(out);
  `));
  check(r2.held && r2.free && r2.backTo1, 'the Array destroyed, the colony breaks free with its army', r2);
  check(r2.noWin, 'one rival held of two is no win');
  const d = device(); d.SAVE = r2.save;
  check(run(d, 'deserializeGame(SAVE); return hashState() >>> 0;') === r2.mid, 'a save mid-lock loads to the same fingerprint');
}

console.log('A person\'s colony: forced onto the holder\'s side, keeps its robots, slips the hold at the Array');
{
  const c = device();
  const r = JSON.parse(run(c, SETUP(3, 12) + `
    const out = {};
    S.players[2].ai = false;
    MANDATE.at = 0; step(60);
    mandateAim(A, 2);
    step(MANDATE.lock + 20, () => (A.mnHold ?? -1) >= 0);
    out.held = hjHeld(2, 0) && !foes(0, 2);
    out.kept = S.bots.filter((u) => u.hjFrom === 2).length === 0;
    // no Mandate win while the only other held one is a person's: colony 1 is still a rival anyway
    const w = addBot(2, 'warbot', A.x + 1.5, A.y + 3.6); w.ammo = 20; w.task = { type: 'stand', i: Math.floor(w.x), j: Math.floor(w.y) };
    step(MANDATE.slip + 5, () => !hjHeld(2));
    out.slipped = !hjHeld(2);
    return JSON.stringify(out);
  `));
  check(r.held, 'a person\'s colony is held');
  check(r.kept, 'and keeps its own robots');
  check(r.slipped, 'its armed robots at the Array slip the hold');
}
console.log('Played on past a win (Keep playing): it still locks, holds and is paid for; no second win');
{
  const c = device();
  const r = JSON.parse(run(c, SETUP(2, 33) + `
    const out = {};
    MANDATE.at = 0; step(5);
    S.endless = true; S.winner = -1; S.endHow = null; // (as keepPlaying leaves it)
    simStep(SIM_STEP); out.status = A.status;
    out.why = applyOrder(0, 'mandateAim', [A.id, 1]);
    step(MANDATE.lock + 20, () => (A.mnHold ?? -1) >= 0);
    out.held = hjHeld(1, 0);
    const cr = spendable(0).crystal; step(120); out.paid = spendable(0).crystal < cr;
    step(MANDATE.settle + 20);
    out.noWin = S.winner < 0 && hjHeld(1, 0);
    // a Generator lost: the panel says what's missing
    mandateStop(A); destroyBuilding(G[1]); step(2);
    out.short = mandateGensShort(A); out.status2 = A.status;
    return JSON.stringify(out);
  `));
  check(!/won/i.test(r.status) && /ready/i.test(r.status), 'after a win its status is Ready, not "already won"', r.status);
  check(r.why === '' && r.held, 'it locks on and holds after a win', r);
  check(r.paid, 'and its upkeep is paid as ever');
  check(r.noWin, 'the Mandate win does not fire again');
  check(r.short === 'Needs 1 more Generator with Fuel within ' + 4 + ' tiles' && /Needs 1 more Generator/.test(r.status2), 'short of power it says how many Generators are missing', [r.short, r.status2]);
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);

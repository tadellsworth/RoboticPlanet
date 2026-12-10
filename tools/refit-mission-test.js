#!/usr/bin/env node
// The Refit Works' mission goal (Upgrades phase 5: Standing Orders, refit: true), headless and played through:
//  1. Standing Orders has the Works (refitOn) though Upgrades is not on Full; the other missions don't; the rival never
//     puts one up there.
//  2. At Settler, Colonist and Warlord the Works is placed from the starting goods, built, staffed, and the Warbots'
//     Mk II paid and fitted from what the mission gives: both goals met, and every Warbot has the new health.
//  3. A save made mid-refit loads with the Works still in the game (S.mission.refit) and the goal still counting; one
//     made before the mission had the Works (no refit flag) loads with it on.
// Usage: node tools/refit-mission-test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const src = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Uint16Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, performance, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(src, c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`(() => JSON.stringify((() => { ${code} })()))()`, c));
let fails = 0;
const check = (ok, what, x) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : '  ' + JSON.stringify(x)}`); if (!ok) fails++; };

// 1. Which missions have it.
{
  const c = mk();
  const r = run(c, `
    const on = [];
    for (let k = 0; k < MISSIONS.length; k++) { if (!MISSIONS[k].refit) continue; newGame(missionOptions(k, 2)); on.push([MISSIONS[k].id, refitOn(), S.settings.upgrades || '']); }
    const off = [];
    for (const id of ['livefire', 'supply', 'motorpool', 'research']) { newGame(missionOptions(MISSIONS.findIndex((m) => m.id === id), 2)); if (refitOn()) off.push(id); }
    return { on, off };
  `);
  check(r.on.length === 1 && r.on[0][0] === 'standing' && r.on[0][1] && r.on[0][2] !== 'full', 'only Standing Orders has the Refit Works, without Upgrades on Full', r.on);
  check(r.off.length === 0, 'other missions (war and Lab ones) have no Works', r.off);
}

// 2. Played through at three levels.
for (const diff of [0, 2, 4]) {
  const c = mk();
  const r = run(c, `
    const k = MISSIONS.findIndex((m) => m.id === 'standing'), def = MISSIONS[k];
    newGame(missionOptions(k, ${diff}));
    const gi = def.goals.findIndex((g) => g.type === 'works'), ri = def.goals.findIndex((g) => g.kind === 'refitted');
    const step = (secs, done) => { const end = S.time + secs; while (S.time < end && S.winner < 0 && !(done && done())) simStep(SIM_STEP); };
    const L = getE(S.players[0].lander), P = S.players[0];
    const before = missionStates(S.mission).map((s) => s.done);
    const spot = aiFindSpot(0, 'works', L);
    const placed = spot ? applyOrder(0, 'place', ['works', spot.x, spot.y]) : 'no spot';
    const works = () => S.buildings.find((b) => !b.dead && b.owner === 0 && b.type === 'works');
    step(240, () => works() && works().built);
    const built = !!(works() && works().built), builtGoal = missionStates(S.mission)[gi].done, tBuilt = Math.round(S.time);
    const hp0 = S.bots.filter((u) => !u.dead && u.owner === 0 && u.type === 'warbot').map((u) => u.maxHp);
    const why = applyOrder(0, 'refit', ['warbot']);
    // a save mid-refit: the Works still there on loading, the goal still to do
    step(20);
    const save = serializeGame();
    deserializeGame(save);
    const midOn = refitOn(), midRefit = !!S.players[0].refit, midGoal = missionStates(S.mission)[ri].done;
    // a save from before the mission had the Works (no refit flag) loads with it
    const old = JSON.parse(save); delete old.mission.refit; deserializeGame(JSON.stringify(old));
    const oldOn = refitOn();
    deserializeGame(save);
    step(200, () => refitLv(0, 'warbot') >= 1);
    const hp1 = S.bots.filter((u) => !u.dead && u.owner === 0 && u.type === 'warbot').map((u) => u.maxHp);
    const st = missionStates(S.mission);
    const rivalWorks = S.buildings.some((b) => !b.dead && b.owner !== 0 && b.type === 'works') || S.players.some((Q) => Q.id !== 0 && (Q.refit || Q.refits));
    return { before: [before[gi], before[ri]], placed, built, builtGoal, tBuilt, why, midOn, midRefit, midGoal, oldOn, lv: refitLv(0, 'warbot'), refitGoal: st[ri].done, builtStill: st[gi].done,
      hp0: [...new Set(hp0)], hp1: [...new Set(hp1)], n: hp1.length, rivalWorks, t: Math.round(S.time), text: def.goals[ri].text };
  `);
  const lv = ['Settler', '', 'Colonist', '', 'Warlord'][diff];
  check(!r.before[0] && !r.before[1], `${lv}: both Works goals open at the start`, r.before);
  check(r.placed && r.placed.ok && r.built && r.builtGoal, `${lv}: the Works placed from the starting goods and built (${r.tBuilt} s): "Build a Refit Works" met`, r);
  check(r.why === '', `${lv}: the Warbots' Mk II paid from what the mission gives`, r.why);
  check(r.midOn && r.midRefit && !r.midGoal, `${lv}: a save mid-refit loads with the Works on and the refit under way, the goal not yet met`, r);
  check(r.oldOn, `${lv}: a save of it from before it had the Works loads with the Works on`);
  check(r.lv === 1 && r.refitGoal && r.builtStill, `${lv}: "${r.text}" met (at ${r.t} s)`, r);
  check(r.n > 0 && r.hp0.join() === '12' && r.hp1.join() === '15', `${lv}: all ${r.n} Warbots went from health 12 to 15`, [r.hp0, r.hp1]);
  check(!r.rivalWorks, `${lv}: the rival put up no Works and refitted nothing`);
}

console.log(fails ? `${fails} failed` : 'All passed.');
process.exit(fails ? 1 : 0);

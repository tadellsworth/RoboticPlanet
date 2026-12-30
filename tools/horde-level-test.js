#!/usr/bin/env node
// Horde's Waves level changed during a game (hordeRelevel, js/orders.js): the next wave's size, the countdown, records
// off, Warlord and a Fixed goal both ways, saves with a full Maw, and what is refused. node tools/horde-level-test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Uint16Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, performance, sfx: () => {} };
vm.createContext(ctx);
let src = ['util.js', 'defs.js', 'world.js', 'path.js', 'sim.js', 'ai.js', 'missions.js', 'orders.js'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8')).join('\n');
src += '\n;globalThis.A = { newGame, simStep, S: () => S, hordeWaveSize, hordeGap, hordeEndless, hordeMixed, serializeGame, checkSave, applyOrder, hashState, addBuilding, addBot };';
vm.runInContext(src, ctx);
const A = ctx.A, fails = [], ok = (c, what) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) fails.push(what); };
const start = (level, goal, more) => { A.newGame({ seed: 4242, difficulty: level, horde: { level, goal }, unlimited: true, ...more }); A.S().players[0].ai = false; return A.S().horde; };
const run = (s) => { for (let k = 0; k < s * 30; k++) A.simStep(1 / 30); }, set = (lv) => A.applyOrder(0, 'rivalDifficulty', [lv]);
const clear = () => { const S = A.S(); S.horde.q.length = 0; delete S.horde.over; for (const u of S.bots) if (u.hw) u.dead = true; S.bots = S.bots.filter((u) => !u.dead); };
const queued = (n) => A.S().horde.q.filter((e) => e.n === n).length + A.S().bots.filter((u) => !u.dead && u.hw === n).length;
const saved = () => { try { A.checkSave(JSON.parse(A.serializeGame())); return true; } catch (e) { return false; } };

let H = start('normal', 'fixed'); run(1);
const at = H.at, h0 = A.hashState();
ok(set('hard') === true && H.lv === 'hard' && H.at === at, 'Colonist to Commander; the countdown running stays');
ok(A.hashState() !== h0, 'the change is in the hash');
ok(A.hordeMixed() && set('easy') && set('normal') && !A.hordeMixed() && set('hard') && A.hordeMixed(), 'changed: no records; back before the next wave: they count again');
ok(set('sovereign') === false && set('nope') !== true && H.lv === 'hard', 'no Sovereign waves');
H.n = 11; H.at = A.S().time + 0.5; run(1.5);
ok(H.n === 12 && queued(12) === A.hordeWaveSize(12, 'hard', 1), 'the next wave is a Commander wave');
const q = queued(12); set('easy');
ok(queued(12) === q, 'a wave already out stays');
ok(Math.abs(H.at - A.S().time - A.hordeGap(13, 'hard')) < 2, 'its countdown stays');
set('normal'); ok(A.hordeMixed() && saved(), 'back to the first level after a wave: still no records, and it saves');

H = start('normal', 'fixed'); run(1); H.n = 19; H.at = A.S().time + 0.5; run(1.5);
H.at = A.S().time - 100; set('warlord'); run(2);
ok(H.n === 20 && H.at - A.S().time > 30 && A.hordeEndless(), 'Warlord during the last wave: Endless, with a full countdown to the next');
clear(); run(1.2); ok(A.S().winner < 0 && H.cleared === 20, 'clearing wave 20 on Warlord does not end it');
set('normal'); ok(A.hordeEndless(), 'back to Colonist past wave 20: still Endless, so waves keep coming');
H.at = A.S().time + 0.5; run(1.5); ok(H.n === 21, 'wave 21 comes');

H = start('normal', 'fixed'); run(1); set('warlord'); set('normal'); ok(!A.hordeEndless(), 'Warlord and back before wave 20: Fixed again');
H.n = 19; H.at = A.S().time + 0.5; run(1.5); clear(); run(1.2);
ok(H.won === 'waves' && A.S().winner === 0 && set('hard') === false, 'and wave 20 wins; no change after the end');

H = start('warlord', 'endless'); run(1); H.n = 34; H.at = A.S().time + 0.5; run(1.5);
const many = H.q.length; set('easy'); ok(many > 400 && saved(), `Warlord to Settler with ${many} waiting in the Maw: the save is good`);

// Horde's Murmur never fall back or scatter (murmurThreat, murmurScatter), however strong the defence.
H = start('normal', 'endless', { unlimited: false }); run(1);
{
  const S = A.S(), L = S.buildings.find((b) => b.type === 'lander' && b.owner === 0); let met = 0, back = 0;
  for (let k = -3; k <= 3; k++) { A.addBuilding(0, 'turret', L.x + k * 2, L.y - 7, true); for (let j = 0; j < 2; j++) A.addBot(0, 'warbot', L.x + k, L.y - 8 - j); }
  H.n = 5; H.at = S.time + 0.5;
  for (let k = 0; k < 400 * 30 && S.winner < 0; k++) { A.simStep(1 / 30); for (const u of S.bots) if (u.hw && u.task) { if (u.task.thr) met++; if (u.task.scat) back++; } }
  ok(met > 0 && back === 0, `a wave at guns and warbots fights and never falls back (${met} ticks fighting, ${back} falling back)`);
}

// No Disruptor Towers in Horde: they do nothing to the Murmur.
{
  const place = (type) => { const L = A.S().buildings.find((b) => b.type === 'lander' && b.owner === 0); for (let y = -7; y < 8; y++) for (let x = -7; x < 8; x++) { const g = A.applyOrder(0, 'place', [type, L.x + x, L.y + y]); if (g && g.ok) return 'ok'; if (g && /Murmur/.test(g.reason)) return g.reason; } return 'nowhere'; };
  start('normal', 'fixed'); const no = place('disruptor'); ok(/Horde/.test(no) && place('turret') === 'ok', `Horde: no Disruptor Tower ("${no}"), a Pulse Turret as before`);
  const L = A.S().buildings.find((b) => b.type === 'lander' && b.owner === 0); A.addBuilding(0, 'disruptor', L.x + 5, L.y - 5, true); run(5);
  ok(saved() && A.S().buildings.some((b) => b.type === 'disruptor' && !b.dead), 'one from an older save stays, and the game still saves');
  A.newGame({ seed: 7, difficulty: 'normal', unlimited: true }); ok(place('disruptor') === 'ok', 'Versus: a Disruptor Tower as before');
}
A.newGame({ seed: 7, difficulty: 'normal' }); ok(set('hard') === true && A.S().difficulty === 'hard' && !A.S().horde, 'Versus: the rivals, as before');
console.log(fails.length ? `${fails.length} FAILED` : 'horde-level-test: all passed'); process.exitCode = fails.length ? 1 : 0;

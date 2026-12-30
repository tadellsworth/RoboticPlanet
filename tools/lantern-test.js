#!/usr/bin/env node
// The Lantern (LANTERN, lanternTick in js/sim.js), headless: which waves have them at each level, the warning ahead, the
// flight to a Generator and the draining, what can hit it and when, and how long one, two and three Flak Guns take.
// Usage: node tools/lantern-test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const files = ['util.js', 'defs.js', 'world.js', 'path.js', 'sim.js', 'ai.js', 'missions.js', 'orders.js'];
const ctx = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Uint16Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, performance };
ctx.sfx = () => {};
vm.createContext(ctx);
const src = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8')).join('\n') +
  '\n;globalThis.G = { newGame, simStep, S: () => S, hordeWave, hordeLanterns, hordeWaveText, hordeNewKinds, hordeLaunch, addBuilding, addBot, computeZones, computeTerritory, lanternSpawn, nearestEnemyBot, damageBot, aloft, flakable, murmurCutOn, hashState, serializeGame, loadGame: typeof loadGame === "function" ? loadGame : null, checkSave: typeof checkSave === "function" ? checkSave : null, LANTERN, BOTS, HORDE };';
vm.runInContext(src, ctx);
const G = ctx.G, L3 = G.LANTERN;
let bad = 0;
const ok = (c, what) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) bad++; };
const run = (secs, each) => { for (let k = 0; k < Math.round(secs * 30); k++) { G.simStep(1 / 30); if (each && each()) return true; } return false; };

// ---- the waves
const at = (lv, to) => { const o = []; for (let n = 1; n <= to; n++) { const c = G.hordeWave(n, lv, 1).lantern; if (c) o.push(`${n}x${c}`); } return o.join(' '); };
for (const lv of ['easy', 'medium', 'normal']) ok(at(lv, 60) === '', `none at ${lv}`);
ok(at('hard', 20) === '11x1 14x1 17x2 20x2', `Commander: ${at('hard', 20)}`);
ok(at('warlord', 24) === '9x1 12x1 15x2 18x2 21x2 24x2', `Warlord: ${at('warlord', 24)}`);
let most = 0; for (let n = 1; n <= 300; n++) for (const m of [1, 1.3, 1.6, 1.8]) most = Math.max(most, G.hordeWave(n, 'warlord', m).lantern || 0);
ok(most === 2, `never more than two in 300 Warlord waves, any number of players (${most})`);

// ---- a game with a colony's power and guns set down by hand; no waves of its own
function game(o = {}) {
  G.newGame({ seed: 4242, difficulty: 'normal', horde: { level: o.level || 'hard', goal: 'fixed', pair: !!o.pair }, unlimited: true });
  const S = G.S(), L = S.buildings.find((b) => b.type === 'lander' && b.owner === 0);
  S.horde.at = S.time + 1e6;
  const put = (type, x, y) => { for (let r = 0; r < 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const i = x + dx, j = y + dy, t = j * S.W + i; if (i < 1 || j < 1 || i >= S.W - 1 || j >= S.H - 1 || S.terrain[t] !== 0 || S.bAt[t] || S.res[t] || S.ramp[t]) continue; const b = G.addBuilding(0, type, i, j, true); if (b) { b.stock.ammo = 60; b.stock.fuel = 4; b.stock.crystal = 40; return b; } } return null; };
  for (const b of S.buildings) if (b.owner === 0 && (b.type === 'charger' || b.type === 'generator')) b.dead = true;
  return { S, L, put, maw: S.buildings.find((b) => b.type === 'maw'), lan: () => S.bots.find((u) => !u.dead && u.type === 'lantern'), done: () => { G.computeZones(); G.computeTerritory(); } };
}
const msgs = (S, re) => (S.log || []).concat(S.msgs || []).concat(S.messages || []).some((m) => re.test(m.text || m.msg || ''));

{ // the warning, three waves ahead, once
  const g = game(); g.S.horde.n = 7; run(1.2); ok(!g.S.horde.lan, 'no warning four waves ahead');
  g.S.horde.n = 8; run(1.2); ok(g.S.horde.lan === 11, 'warned of wave 11 once wave 8 is out');
  ok(/1 Lantern/.test(G.hordeWaveText(11)) && G.hordeNewKinds(11).includes('Lanterns') && !G.hordeNewKinds(14).includes('Lanterns'), 'wave 11 names it as new, wave 14 does not');
  const e = game({ level: 'normal' }); e.S.horde.n = 18; run(1.2); ok(!e.S.horde.lan, 'no warning on Colonist');
}
{ // no Flak Guns: over the Walls, drains one after the other, then the Command Base
  const g = game(), { S, L } = g, dir = Math.sign(g.maw.y - L.y), a = g.put('generator', L.x + 5, L.y), b = g.put('charger', L.x - 5, L.y);
  for (let x = 1; x < S.W - 1; x++) g.put('wall', x, L.y + dir * 10);
  const guns = [g.put('turret', a.x + 2, a.y), g.put('minigun', a.x - 2, a.y), g.put('mortar', a.x, a.y + 3)]; g.done();
  for (const u of S.bots) if (u.owner === 0) u.dead = true;
  G.lanternSpawn(g.maw, 0, 11); const u = g.lan();
  const t0 = S.time; let hi = 0;
  run(200, () => { hi = Math.max(hi, u.alt); return u.task.ph === 'feed'; });
  ok(u.task.ph === 'feed' && hi > 0.99, `flies to the colony's power in ${(S.time - t0).toFixed(0)} s (${Math.round(Math.abs(g.maw.y - L.y))} tiles)`);
  const first = u.task.b; run(1); ok(G.murmurCutOn(first === a.id ? a : b), 'the power there is out');
  ok(!G.nearestEnemyBot(0, u.x, u.y, 5, true, false, false), 'no gun can pick it while it drains');
  ok(G.nearestEnemyBot(0, u.x, u.y, 5, true, false, true) === u, 'a warbot can');
  const t1 = S.time; run(60, () => u.task.b && u.task.b !== first && u.task.ph === 'feed'); ok(u.task.b !== first && u.task.ph === 'feed', `on to the next, ${(S.time - t1).toFixed(0)} s later`);
  run(3); ok(u.hp === u.maxHp, 'a Pulse Turret, a Minigun Nest and a Mortar Pit did nothing to it');
  run(60, () => u.task.b === L.id && u.task.ph === 'feed'); ok(u.task.b === L.id && u.task.ph === 'feed', 'then the Command Base');
  const ar = L.armor, t2 = S.time; ok(ar > 29, 'which is whole till then'); run(300, () => S.winner >= 0); ok(S.winner >= 0, `left alone, it takes the base in ${(S.time - t2).toFixed(0)} s (armor ${L.armor.toFixed(1)}, ${ar.toFixed(1)} before)`);
}
{ // robots: out of reach in the air, in reach while it drains
  const g = game(), { S, L } = g, a = g.put('generator', L.x + 5, L.y); g.done(); void a;
  for (const u of S.bots) if (u.owner === 0) u.dead = true;
  const u = G.lanternSpawn(g.maw, 0, 11); run(20); ok(G.aloft(u) && !G.nearestEnemyBot(0, u.x, u.y, 5, true, false, true), 'in the air no robot can pick it');
  const hp = u.hp; G.damageBot(u, 50); ok(u.hp === hp, 'and nothing but flak hurts it');
  run(200, () => u.task.ph === 'feed');
  for (let k = 0; k < 6; k++) { const w = G.addBot(0, 'warbot', Math.floor(u.x) - 3 + k, Math.floor(u.y) + 2); w.ammo = 99; }
  const t = S.time; run(40, () => u.dead); ok(u.hp < hp, `six warbots beside it: ${u.dead ? `down in ${(S.time - t).toFixed(0)} s` : `${Math.round(u.hp)} of ${u.maxHp} left when it took off or after 40 s`}`);
}
for (const n of [1, 2, 3, 4]) { // Flak Guns by the Generator it goes for
  const g = game(), { S, L } = g, a = g.put('generator', L.x + 5, L.y); for (let k = 0; k < n; k++) g.put('flak', a.x + [2, -2, 0, 0][k], a.y + [0, 0, 2, -2][k]); g.done();
  for (const u of S.bots) if (u.owner === 0) u.dead = true;
  const u = G.lanternSpawn(g.maw, 0, 11); let t0 = 0, fed = 0;
  run(260, () => { if (u.hp < u.maxHp && !t0) t0 = S.time; if (u.task && u.task.ph === 'feed') fed += 1 / 30; return u.dead; });
  ok(u.dead && S.mur.lans.length === 1 && S.mur.slain.lantern === 1, `${n} Flak Gun${n > 1 ? 's' : ''}: down in ${(S.time - t0).toFixed(1)} s from the first hit, after draining ${fed.toFixed(1)} s`);
}
{ // side by side: one for each colony, from the first
  const g = game({ pair: true }), H = g.S.horde; H.n = 10; H.q.length = 0; G.hordeLaunch(11);
  const q = H.q.filter((e) => e.t === 'lantern'); ok(q.length === 2 && H.laneP[q[0].l] !== H.laneP[q[1].l], `co-op side by side: ${q.length}, one for each colony`);
  H.q = q; run(3); ok(g.S.bots.filter((u) => !u.dead && u.type === 'lantern').map((u) => u.task.p).sort().join() === '0,1', 'each bound for its own');
}
{ // a save in the middle of it
  const g = game(); G.lanternSpawn(g.maw, 0, 11); run(10);
  try { const s = JSON.parse(G.serializeGame()); if (G.checkSave) G.checkSave(s); ok(true, 'a save with a Lantern in the air passes its check'); } catch (e) { ok(false, 'save check: ' + e.message); }
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exitCode = bad ? 1 : 0;

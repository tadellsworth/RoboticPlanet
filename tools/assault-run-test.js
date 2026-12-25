#!/usr/bin/env node
// Headless checks for the armored train's assault run (the owner's design of Dec 7 2026; ASSAULT, sim.js "Assault
// run"), with the real game code on a flat strip: a line down column 6 from row 4 to 80, a Rail Station of colony 0's at
// the top, the track from row 41 down laid by colony 1 (an enemy's track joined to the line), an enemy Pulse Turret over
// it at row 60 and an enemy Depot by it at row 70.
//  1. Refusals: a plain train, armor or a Troop Car missing, a Streamliner, no riders, not track, track not joined.
//  2. The run: the selected warbots walk to the station and board; the train drives past the turret's reach (a normal
//     route refuses it) onto the enemy's track and stops at the drop; riders fire from the windows on the way, out to
//     4 tiles like a Keep's gun slots.
//  3. The drop: everyone out within about 4 s, sent at the enemy Depot (an Army attack order).
//  4. Backing out: quiet for 15 s it goes home to its station and the run ends; hurt below 40% it backs out at once.
//  5. A cut track: torn up ahead mid-run, it lets them out at the end of the track and backs out.
//  6. Saves and lockstep: saved mid-run, loaded, it plays on to the same hash; two identical runs, the same hash.
//  7. A Commander on the march sends its own armored train on a run into its foe's base, with warbots near its station.
// Run: node tools/assault-run-test.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source, c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

const STRIP = (o = {}) => `
  newGame({ seed: 5, mode: 'versus', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  for (const u of S.bots) if (BOTS[u.type].rail || BOTS[u.type].tanker) u.dead = true;
  for (let j = 1; j <= 83; j++) for (let i = 1; i <= 18; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.road[t] = 0; }
  computeZones();
  for (let j = 4; j <= 80; j++) setRail(tIdx(6, j), true, j <= 40 ? 0 : 1);
  const A = addBuilding(0, 'station', 6, 3, true);
  const D = addBuilding(1, 'depot', 14, 70, true);
  const G = ${o.turret === false ? 'null' : "addBuilding(1, 'turret', 8, 60, true)"}; if (G) { G.shots = 50; G.stock.crystal = 10; }
  const T = addBot(0, 'freight', A.x, A.y + 1); T.bat = 100; enterBuilding(T, A);
  ${o.plain ? '' : 'T.armored = 1; T.maxHp += TRAIN_ARMOR.hp; T.hp = T.maxHp; T.cars = { troop: 1 };'}
  const us = []; for (let k = 0; k < 6; k++) { const u = addBot(0, 'warbot', 9.5 + (k % 3), 6.5 + Math.floor(k / 3)); u.bat = 100; u.ammo = botMag(u.type); us.push(u); }
  const land = () => { for (let j = 1; j <= 83; j++) for (let i = 1; i <= 18; i++) S.owner[tIdx(i, j)] = j <= 40 ? 0 : 1; S.territoryVer++; };
  land();
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { for (const u of S.bots) if (BOTS[u.type].army) u.bat = 100; simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  Object.assign(globalThis, { A, D, G, T, us, step, land });
`;

// ---- 1. Refusals
{
  const r = run(mk(), `${STRIP({ plain: true })}
    const ids = us.map((u) => u.id), go = () => applyOrder(0, 'trainAssault', [T.id, 6, 70, ids]);
    const out = { plain: trainActWhy(0, T, 'assault'), plainOrder: go() };
    T.armored = 1; out.noCar = trainActWhy(0, T, 'assault');
    T.armored = 0; T.cars = { troop: 1 }; out.noArmor = trainActWhy(0, T, 'assault');
    T.stream = 1; out.stream = trainActWhy(0, T, 'assault'); T.stream = 0;
    T.armored = 1; out.ok = trainActWhy(0, T, 'assault');
    out.none = applyOrder(0, 'trainAssault', [T.id, 6, 70, []]);
    out.off = applyOrder(0, 'trainAssault', [T.id, 12, 20, ids]);
    setRail(tIdx(12, 20), true, 0); out.apart = applyOrder(0, 'trainAssault', [T.id, 12, 20, ids]);
    out.task = T.task && T.task.type;
    return out;
  `);
  check('refusal: a plain train needs armor and a Troop Car (the button and the order say the same)', r.plain === 'Needs armor and a Troop Car first.' && r.plainOrder === r.plain, r);
  check('refusal: armor without a Troop Car, a Troop Car without armor', r.noCar === 'Needs a Troop Car first.' && r.noArmor === 'Needs armor first.', r);
  check('refusal: a Streamliner can\'t make one', /Streamliner/.test(r.stream), r);
  check('refusal: armored with a Troop Car it can', r.ok === '', r);
  check('refusal: no riders selected and none aboard', /Select the warbots/.test(r.none), r);
  check('refusal: the drop must be track, joined to its line', /track tile/.test(r.off) && /joined/.test(r.apart) && !r.task, r);
}

// ---- 2-4. The run, the drop, backing out when it's quiet
const RUN = `${STRIP()}
  const ids = us.map((u) => u.id);
  gameMoves(true); // (a fresh danger map, as within a step or an order: see dangerMap)
  const safe = !!railRoute(T, 6, 70), raw = !!railRoute(T, 6, 70, undefined, null);
  gameMoves(false);
  const why = applyOrder(0, 'trainAssault', [T.id, 6, 70, ids]);
  const seen = {}; let most = 0, onFoe = 0;
  step(90, () => { const t = T.task; if (t && t.type === 'assault') { seen[t.ph] = seen[t.ph] || S.time; if (t.ph === 'run' && S.owner[tIdx(Math.floor(T.x), Math.floor(T.y))] === 1) onFoe = 1; } most = Math.max(most, ferryAboard(T).length); return seen.drop; });
`;
{
  const r = run(mk(), `${RUN}
    const at = [Math.floor(T.x), Math.floor(T.y)], ammo0 = us.reduce((n, u) => n + (u.ammo || 0), 0);
    step(6, () => !ferryAboard(T).length);
    const dropT = S.time - seen.drop, out = us.filter((u) => !u.dead && !u.ferryWait).length, atk = us.filter((u) => !u.dead && u.task && u.task.type === 'attack' && u.task.target === D.id).length;
    // (the Depot is 8 tiles off the drop: nothing within 6, so after 15 s quiet it backs out)
    let held = 0, back = 0, home = 0;
    step(120, () => { const t = T.task; if (t && t.ph === 'hold') held = 1; if (t && t.ph === 'back' && !back) back = S.time; if (!t && T.inside === A.id) { home = S.time; return true; } });
    return { safe, raw, why, seen, most, onFoe, at, dropT, out, atk, held, back, home, hp: T.hp, maxHp: T.maxHp, task: T.task && T.task.type, msgs: S.msgs.filter((m) => m.owner === 0).map((m) => m.text).slice(-6) };
  `);
  check('run: a normal route stops short of the enemy turret; the assault route goes through', !r.safe && r.raw && r.why === '', r);
  check('run: the selected warbots board at its station first', r.seen.gather >= 0 && r.most === 6, r);
  check('run: it drives onto the enemy\'s track and stops at the drop', r.onFoe === 1 && r.seen.drop > 0 && r.at[0] === 6 && r.at[1] === 70, r);
  check(`drop: all six out in ${r.dropT.toFixed(1)} s, sent at the enemy Depot`, r.out === 6 && r.dropT <= 4.6 && r.atk >= 4, r);
  check('backing out: it holds, then, quiet, backs out home and goes back to freight', r.held && r.back > 0 && r.home > r.back && !r.task, r);
}
// Riders fire from the windows: two enemy warbots beside the line, in range of the coach as it passes.
{
  const r = run(mk(), `${STRIP({ turret: false })}
    const e1 = addBot(1, 'warbot', 7.6, 52.5), e2 = addBot(1, 'warbot', 7.6, 53.5);
    for (const e of [e1, e2]) { e.bat = 100; e.task = { type: 'hold', x: 7.6, y: e.y }; }
    applyOrder(0, 'trainAssault', [T.id, 6, 70, us.map((u) => u.id)]);
    step(40, () => { e1.x = 7.6; e1.y = 52.5; e2.x = 7.6; e2.y = 53.5; return T.task && T.task.ph === 'run' && T.y > 45; });
    const a0 = us.reduce((n, u) => n + (u.ammo || 0), 0), h0 = e1.hp + e2.hp, aboard = ferryAboard(T).length;
    const pin = () => { e1.x = 7.6; e1.y = 52.5; e2.x = 7.6; e2.y = 53.5; e1.path = e2.path = null; };
    step(8, () => { pin(); return T.task && T.task.ph !== 'run'; });
    return { aboard, used: a0 - us.reduce((n, u) => n + (u.ammo || 0), 0), hurt: h0 - ((e1.dead ? 0 : e1.hp) + (e2.dead ? 0 : e2.hp)) };
  `);
  check(`run: riders fire from the windows on the way (${r.used} Ammo, ${r.hurt} damage)`, r.aboard === 6 && r.used > 0 && r.hurt > 0, r);
}
// Window fire reaches 4 tiles, like a Keep's gun slots: an enemy warbot 3.5 tiles off the coach is hit, one 5 tiles off is not.
{
  const r = run(mk(), `${STRIP({ turret: false })}
    // (kept off at the far end until the run is under way, then held level with the Troop Car as it passes)
    const e1 = addBot(1, 'warbot', 16, 82), e2 = addBot(1, 'warbot', 17, 82);
    for (const e of [e1, e2]) { e.bat = 100; e.task = { type: 'hold', x: e.x, y: e.y }; }
    const pin = () => { const run = T.task && T.task.ph === 'run', [cx, cy] = assaultCoach(T); e1.x = run ? cx + 3.5 : 16; e1.y = run ? cy : 82; e2.x = run ? cx - 5 : 17; e2.y = run ? cy : 82; e1.path = e2.path = null; };
    applyOrder(0, 'trainAssault', [T.id, 6, 70, us.map((u) => u.id)]);
    step(40, () => { pin(); return T.task && T.task.ph === 'run'; });
    const h1 = e1.hp, h2 = e2.hp, aboard = ferryAboard(T).length, a0 = us.reduce((n, u) => n + (u.ammo || 0), 0);
    step(3, () => { pin(); return T.task && T.task.ph !== 'run'; });
    return { aboard, range: KEEP.fire, used: a0 - us.reduce((n, u) => n + (u.ammo || 0), 0), hurt1: e1.dead ? h1 : h1 - e1.hp, hurt2: e2.dead ? h2 : h2 - e2.hp };
  `);
  check(`run: window fire reaches ${r.range} tiles like a Keep's slots: hit at 3.5 tiles (${r.used} Ammo, ${r.hurt1} damage), not at 5 (${r.hurt2})`, r.aboard === 6 && r.range === 4 && r.used > 0 && r.hurt1 > 0 && r.hurt2 === 0, r);
}
// Hurt below 40% at the drop: it backs out at once.
{
  const r = run(mk(), `${RUN}
    step(6, () => !ferryAboard(T).length);
    step(1);
    const ph0 = T.task && T.task.ph;
    T.hp = T.maxHp * 0.3; step(1);
    return { ph0, ph: T.task && T.task.ph };
  `);
  check('backing out: hurt below 40% while it holds, it backs out', r.ph0 === 'hold' && r.ph === 'back', r);
}

// ---- 5. A cut track
{
  const r = run(mk(), `${STRIP()}
    applyOrder(0, 'trainAssault', [T.id, 6, 70, us.map((u) => u.id)]);
    step(60, () => T.task && T.task.ph === 'run' && T.y > 15);
    const y0 = T.y;
    wreckRail(tIdx(6, 40), 0, '');
    let drop = null;
    step(30, () => { if (T.task && T.task.ph === 'drop' && !drop) drop = [Math.floor(T.x), Math.floor(T.y)]; return T.task && (T.task.ph === 'hold' || T.task.ph === 'back'); });
    const out = us.filter((u) => !u.dead && !u.ferryWait).length, cut = !!(T.task && T.task.cut);
    let home = 0;
    step(120, () => { if (!T.task && T.inside === A.id) { home = 1; return true; } });
    return { y0, drop, out, cut, home };
  `);
  check('cut track: it carries on to the end of the track and lets them out there', r.drop && r.drop[1] === 39 && r.cut && r.out === 6, r);
  check('cut track: then it backs out home', r.home === 1, r);
}

// ---- 6. Saves and lockstep
{
  const mid = `${STRIP()} applyOrder(0, 'trainAssault', [T.id, 6, 70, us.map((u) => u.id)]); step(80, () => T.task && T.task.ph === 'run' && T.y > 30);`;
  const a = run(mk(), `${mid} const save = serializeGame(), ph = T.task && T.task.ph, n = ferryAboard(T).length; step(20); return { h: hashState(), save, ph, n };`);
  const twin = run(mk(), `${mid} step(20); return { h: hashState() };`);
  check('lockstep: the same run played twice gives the same hash', twin.h === a.h, { a: a.h, twin: twin.h });
  const b = run(mk(), `newGame({ seed: 1, mode: 'colony', size: 0 }); deserializeGame(${JSON.stringify(a.save)});
    const T = S.bots.find((u) => BOTS[u.type].rail && u.armored), ph = T && T.task && T.task.ph, n = T ? ferryAboard(T).length : -1;
    for (let k = 0; k < 20 * 30; k++) { for (const u of S.bots) if (BOTS[u.type].army) u.bat = 100; simStep(SIM_STEP); } return { h: hashState(), ph, n };`);
  check(`saves: saved mid-run (${a.n} aboard, '${a.ph}') and loaded, it plays on exactly as the original`, a.ph === 'run' && a.n === 6 && b.ph === 'run' && b.n === 6 && a.h === b.h, { a: a.h, b: b.h, pa: a.ph, pb: b.ph });
}

// ---- 7. A Commander's assault run beside its march
{
  const r = run(mk(), `${STRIP({ turret: false })}
    const P1 = S.players[1]; P1.ai = true; S.difficulty = 'hard';
    const B = addBuilding(1, 'station', 6, 81, true), R = addBot(1, 'freight', B.x, B.y - 1); R.bat = 100; enterBuilding(R, B);
    R.armored = 1; R.maxHp += TRAIN_ARMOR.hp; R.hp = R.maxHp; R.cars = { troop: 1 };
    const ws = []; for (let k = 0; k < 5; k++) { const w = addBot(1, 'warbot', 9.5 + (k % 3), 78.5 - Math.floor(k / 3)); w.bat = 100; ws.push(w); }
    const tg = addBuilding(0, 'depot', 9, 12, true); land();
    P1.march = 1; P1.siegeAt = { x: tg.x, y: tg.y, until: S.time + 100 };
    const cmd = aiRides(1);
    aiAssault(1);
    const t = R.task;
    return { cmd, task: t && t.type, ph: t && t.ph, x: t && t.x, y: t && t.y, riders: t ? t.us.length : 0, n: P1.stats.aiAssault || 0 };
  `);
  check(`rival: a Commander on the march sends its armored train on a run into the foe's base (drop ${r.x},${r.y}, ${r.riders} riders)`, r.cmd && r.task === 'assault' && r.ph === 'gather' && r.x === 6 && Math.abs(r.y - 12) <= 8 && r.riders >= 3 && r.n === 1, r);
}

console.log(fails ? `${fails} failed` : 'All assault run checks passed');
process.exit(fails ? 1 : 0);

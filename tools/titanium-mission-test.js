#!/usr/bin/env node
// The mission "Titanium" (js/missions.js, MISSIONS_HELD: built, not shown until the owner says yes), headless:
//  1. Nothing lists, counts or finds it till it is shown; shown, it comes right after Motor Pool, and the others keep their
//     order. A save of it opens on a page that doesn't show it.
//  2. Its land: two deposits of Titanium that no Ore is near, on the rival's land till its Outpost falls;
//     both buildings open from the start.
//  3. Played through at Settler, Colonist and Warlord by the hints' steps: the Outpost attacked with every warbot, two Mines
//     and a road, the Plate Mill, the Machine Shop, then left alone. Every goal is met and the mission won.
// Usage: node tools/titanium-mission-test.js [land]   ("land": only 1 and 2, a few seconds; all of it, a minute or two on an idle machine, longer on a busy one)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'titanium', 'plate', 'parts', 'missions', 'orders'];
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

// 1. Not shown, then shown.
{
  const r = run(mk(), `
    const ids = () => MISSIONS.map((m) => m.id), was = ids();
    const none = showHeld('nothing of the kind'), same = ids().join() === was.join();
    const k = showHeld('titanium'), again = showHeld('titanium'), now = ids();
    newGame(missionOptions(k, 2));
    const save = serializeGame();
    MISSIONS.splice(k, 1);
    deserializeGame(save);
    return { was: was.includes('titanium'), none, same, k, again, before: now[k - 1], chapter: MISSIONS[k - 1].chapter === missionDef(S.mission).chapter, rest: now.filter((id) => id !== 'titanium').join() === was.join(), opens: missionDef(S.mission).id };
  `);
  check(!r.was && r.none === -1 && r.same, 'not among the Missions', r);
  check(r.k > 0 && r.again === r.k && r.before === 'motorpool' && r.chapter && r.rest, 'shown: once, right after Motor Pool, the others as they were', r);
  check(r.opens === 'titanium', 'a save of it opens where it is not shown', r);
}

// 2. Its land.
for (const diff of [0, 2, 4]) {
  const r = run(mk(), `
    newGame(missionOptions(showHeld('titanium'), ${diff}));
    const L = getE(S.players[0].lander), ti = [], ore = [];
    for (let t = 0; t < S.W * S.H; t++) { if (S.res[t] === R_TITANIUM) ti.push(t); if (S.res[t] === R_ORE) ore.push(t); }
    const near = Math.min(...ti.map((t) => Math.min(...ore.map((o) => dist(t % S.W, (t / S.W) | 0, o % S.W, (o / S.W) | 0)))));
    const post = S.buildings.find((b) => b.owner === 1 && b.type === 'outpost');
    return { ti: ti.map((t) => [t % S.W, (t / S.W) | 0, S.amt[t], S.owner[t], S.terrain[t] === T_GROUND]), near, ask: TITANIUM.ore, amount: TITANIUM.mid.amount, far: ti.map((t) => Math.round(dist(L.x, L.y, t % S.W, (t / S.W) | 0))),
      guards: post ? post.garrison.length : -1, wb: S.bots.filter((u) => u.owner === 0 && isArmy(u)).length, on: advOn(), open: [advBlocked('platemill'), advBlocked('machineshop')], states: missionStates(S.mission).map((s) => s.done), texts: missionStates(S.mission).map((s) => s.text) };
  `);
  const lv = ['Settler', '', 'Colonist', '', 'Warlord'][diff];
  check(r.ti.length === 2 && r.ti.every((t) => t[2] === r.amount && t[4]) && r.near > r.ask, `${lv}: two deposits of ${r.amount}, ${r.far.join(' and ')} tiles from home, no Ore within ${r.ask}`, r);
  check(r.ti.every((t) => t[3] === 1) && r.guards > 0 && r.wb >= 8, `${lv}: on the rival's land, its Outpost's ${r.guards} guards against ${r.wb} warbots`, r);
  check(r.on && r.open.every((w) => !w), `${lv}: Titanium is on, and both its buildings open from the start`, r);
  check(r.states.length === 6 && r.states.every((d) => !d), `${lv}: every goal still to do: ${r.texts.join(', ')}`, r.states);
}

// 3. Played through.
if (!process.argv.includes('land')) for (const diff of [0, 2, 4]) {
  const r = run(mk(), `
    newGame(missionOptions(showHeld('titanium'), ${diff}));
    const P = S.players[0], L = getE(P.lander), at = {}, why = [];
    const step = (secs, done) => { const end = S.time + secs; while (S.time < end && S.winner < 0 && !(done && done())) { simStep(SIM_STEP); if (!(S.tick % 30)) note(); } };
    const note = () => missionStates(S.mission).forEach((s, i) => { if (s.done && at[i] === undefined) at[i] = Math.round(S.time); });
    const did = (i) => () => missionStates(S.mission)[i].done;
    const ti = [];
    for (let t = 0; t < S.W * S.H; t++) if (S.res[t] === R_TITANIUM) ti.push(t);
    // (The two factories first, as the goods are there; then the Outpost, with every warbot.)
    const put = (type, x, y, r) => {
      for (let d = 0; d <= r; d++) for (let j = y - d; j <= y + d; j++) for (let i = x - d; i <= x + d; i++) {
        if (Math.max(Math.abs(i - x), Math.abs(j - y)) !== d || !inMap(i, j) || !canPlace(0, type, i, j).ok) continue;
        const o = applyOrder(0, 'place', [type, i, j]);
        if (!o.ok) { why.push(type + ': ' + o.reason); return null; }
        const b = S.buildings.find((e) => !e.dead && e.type === type && e.x === i && e.y === j), l = applyOrder(0, 'layRoad', [b.id]);
        if (l.why) why.push(type + ' road: ' + l.why);
        return b;
      }
      why.push(type + ': nowhere'); return null;
    };
    for (const type of ['platemill', 'machineshop']) { const s = aiFindSpot(0, type, L); if (s) put(type, s.x, s.y, 3); else why.push(type + ': no spot'); }
    const post = S.buildings.find((b) => b.owner === 1 && b.type === 'outpost'), army = S.bots.filter((u) => !u.dead && u.owner === 0 && isArmy(u)).map((u) => u.id);
    applyOrder(0, 'command', [army, { b: post.id }]);
    step(300, did(0));
    for (const t of ti) put('mine', t % S.W, ((t / S.W) | 0) + 1, 3);
    step(420, did(1));
    applyOrder(0, 'command', [S.bots.filter((u) => !u.dead && u.owner === 0 && isArmy(u)).map((u) => u.id), { i: L.x, j: L.y + 3 }]);
    step(900, did(3));
    // (As the last hint says: the Machine Shop on High, for a second batch.)
    const shop = S.buildings.find((b) => !b.dead && b.owner === 0 && b.type === 'machineshop');
    if (shop) applyOrder(0, 'prio', [shop.id, 'high']);
    step(1500);
    const st = missionStates(S.mission);
    return { why, at, done: st.map((s) => s.done), have: st.map((s) => s.text + ': ' + s.have + '/' + s.need), result: S.mission.result, t: Math.round(S.time), army: S.bots.filter((u) => !u.dead && u.owner === 0 && isArmy(u)).length };
  `);
  const lv = ['Settler', '', 'Colonist', '', 'Warlord'][diff], m = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  check(!r.why.length, `${lv}: both factories and two Mines placed, with roads`, r.why);
  check(r.result === 'won', `${lv}: won at ${m(r.t)} (${r.have.map((h, i) => `${h.split(':')[0]} ${r.at[i] === undefined ? 'NOT' : m(r.at[i])}`).join(', ')})`, r);
}

console.log(fails ? `${fails} failed` : 'All passed.');
process.exit(fails ? 1 : 0);

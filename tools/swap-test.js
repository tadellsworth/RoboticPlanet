#!/usr/bin/env node
// Swapping two buildings: a move onto another of your own buildings (startSwap in js/sim.js). A Worker goes to each, both
// keep working, and when both are ready they trade places, with their goods, settings, armor, garrison and rally post.
// Free, two sites of the six; it can be canceled from either; one destroyed or dismantled calls it off; refusals say why;
// a save in the middle loads to the same fingerprint and plays on in step.
// Usage: node tools/swap-test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'lockstep'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
let fails = 0;
const check = (ok, what, x) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${ok || x === undefined ? '' : '  ' + JSON.stringify(x)}`); if (!ok) fails++; };
const run = (c, code) => { const r = vm.runInContext(`JSON.stringify((() => { ${code} })() ?? null)`, c); return JSON.parse(r); };
const HELP = `
  globalThis.L = getE(S.players[0].lander);
  globalThis.step = (secs, until) => { const t0 = S.time; let k = 0; while (S.time < t0 + secs && !(until && until())) { if (k++ % 30 === 0) for (const u of S.bots) u.bat = 100; simStep(SIM_STEP); } return Math.round(S.time - t0); };
  globalThis.at = (x, y) => { const b = getE(S.bAt[tIdx(L.x + x, L.y + y)]); return b && !b.dead ? b.type : ''; };
  globalThis.on = (x, y) => getE(S.bAt[tIdx(L.x + x, L.y + y)]);
  globalThis.move = (b, c) => applyOrder(0, 'moveBuilding', [b.id, c.x, c.y]);
  globalThis.goods = () => { const o = {}; for (const b of S.buildings) if (!b.dead && b.owner === 0) for (const g in b.stock) o[g] = (o[g] || 0) + Math.round(b.stock[g]); for (const g in o) if (!o[g]) delete o[g]; return JSON.stringify(Object.entries(o).sort()); };
`;
const game = (extra) => {
  const c = { console, sfx: () => {}, performance }; vm.createContext(c); vm.runInContext(src, c);
  run(c, `
    newGame({ seed: 41, mode: 'versus', players: 2, size: 1, murmur: 'off', mega: true, events: false });
    for (const P of S.players) P.ai = false;
    ${HELP}
    for (let j = L.y - 14; j <= L.y + 14; j++) for (let i = L.x - 14; i <= L.x + 14; i++) {
      if (!inMap(i, j)) continue; const t = tIdx(i, j); S.elev[t] = 1; if (S.bAt[t]) continue;
      S.terrain[t] = T_GROUND; S.res[t] = R_NONE; S.amt[t] = 0; S.road[t] = 0; S.ramp[t] = 0; if (S.ford) S.ford[t] = 0;
    }
    terrainChanged();
    addBuilding(0, 'outpost', L.x, L.y + (L.y > S.H / 2 ? -7 : 7), true); computeTerritory(); computeZones();
    globalThis.put = (type, x, y) => addBuilding(0, type, L.x + x, L.y + y, true);
    globalThis.kiln = put('kiln', -3, 3); globalThis.barr = put('barracks', 3, 3); globalThis.depot = put('depot', -3, -3);
    for (let k = 0; k < 4; k++) addBot(0, 'worker', L.x, L.y + 1);
    ${extra || ''}`);
  return c;
};

console.log('Two buildings trade places');
{
  const c = game(`
    kiln.stock.cement = 5; kiln.prio = 1; kiln.armor -= 2; kiln.cost = { fiber: 3 };
    globalThis.war = addBot(0, 'warbot', barr.x, barr.y); enterBuilding(war, barr); war.post = barr.id; S.players[0].rallyPost = barr.id;`);
  const r = run(c, `
    kiln.paused = true; barr.paused = barr.paused;
    const g0 = goods(), arm = kiln.armor, n0 = S.buildings.filter((b) => !b.dead).length, spare = siteCount(0);
    const o = move(kiln, barr), sites = siteCount(0) - spare, both = [kiln.moving === barr.id, barr.moving === kiln.id];
    const early = step(3), still = [at(-3, 3), at(3, 3), kiln.built, barr.built, war.inside === barr.id];
    let hands = 0; const t = step(200, () => { if (kiln.fixer && barr.fixer) hands = 1; return kiln.dead; });
    const k = on(3, 3), b = on(-3, 3), g1 = goods(); step(25, () => war.inside === b.id);
    return { o, sites, both, still, hands, t, now: [at(-3, 3), at(3, 3)], dead: [kiln.dead, barr.dead], armor: k.armor === arm, paused: k.paused, prio: k.prio, cement: k.stock.cement, cost: k.cost,
      war: [war.inside === b.id, war.post === b.id, b.garrison.length, S.players[0].rallyPost === b.id], same: g1 === g0, n: S.buildings.filter((e) => !e.dead).length === n0,
      left: [k.moving || 0, b.moving || 0, k.sw === undefined, b.sw === undefined, siteCount(0) === spare], idle: S.bots.filter((u) => u.task && u.task.type === 'fix').length, swaps: S.players[0].stats.swaps };`);
  check(r.o.ok && r.both[0] && r.both[1] && r.sites === 2, 'a move onto your other building starts a swap: two sites of the six', r);
  check(r.still.join() === 'kiln,barracks,true,true,true', 'both stand and work meanwhile', r.still);
  check(r.hands && r.now.join() === 'barracks,kiln' && r.dead[0] && r.dead[1] && r.n, `a Worker at each, and after ${r.t} s they have traded places`, r);
  check(r.armor && r.paused && r.prio === 1 && r.cement === 5 && r.cost.fiber === 3 && r.same, 'goods, armor, settings and cost go along; nothing is spent', r);
  check(r.war.join() === 'true,true,1,true', 'the garrison and the rally post go along', r.war);
  check(r.left.join() === '0,0,true,true,true' && !r.idle && r.swaps === 1, 'nothing is left over', r);
  check(run(c, `const a = on(3, 3), b = on(-3, 3), o = move(a, b); step(200, () => a.dead); return [o.ok, at(-3, 3), at(3, 3)];`).join() === 'true,kiln,barracks', 'and back again');
}

console.log('Called off');
{
  const r = run(game(), `
    const out = {};
    move(kiln, barr); step(5); applyOrder(0, 'cancelMove', [barr.id]);
    out.cancel = [kiln.moving || 0, barr.moving || 0, kiln.sw === undefined, barr.sw === undefined, at(-3, 3), at(3, 3)]; step(30); out.free = S.bots.filter((u) => u.task && u.task.type === 'fix').length;
    move(kiln, barr); step(4); destroyBuilding(barr, true); step(30); out.lost = [kiln.dead ? 1 : 0, kiln.moving || 0, kiln.sw === undefined, at(-3, 3), at(3, 3)];
    move(kiln, depot); step(4); applyOrder(0, 'demolish', [depot.id]); step(30); out.gone = [kiln.dead ? 1 : 0, kiln.moving || 0, at(-3, 3), at(-3, -3)];
    return out;`);
  check(r.cancel.join() === '0,0,true,true,kiln,barracks' && !r.free, 'Cancel, from the other building: both stay', r);
  check(r.lost.join() === '0,0,true,kiln,', 'one destroyed: the other stays', r.lost);
  check(r.gone.join() === '0,0,kiln,', 'one dismantled: the other stays', r.gone);
}

console.log('Refused, with the reason');
{
  const r = run(game(), `
    const k2 = put('kiln', 5, -2), q = put('quarry', -7, 0), site = addBuilding(0, 'smelter', L.x + 6, L.y, false), ob = S.buildings.find((b) => b.type === 'outpost' && b.owner === 0);
    for (let i = -10; i <= -8; i++) S.res[tIdx(L.x + i, L.y)] = R_BOULDER, S.amt[tIdx(L.x + i, L.y)] = 9;
    S.res[tIdx(L.x - 9, L.y + 1)] = R_NONE;
    const h = hashState(), say = (a, b) => { const o = move(a, b); return o.ok ? 'OK' : o.reason; };
    const out = { same: say(kiln, k2), post: say(kiln, ob), base: say(kiln, L), site: say(kiln, site), far: say(q, k2), far2: say(k2, q), foe: say(kiln, getE(S.players[1].lander)) };
    out.clean = hashState() === h && at(-3, 3) === 'kiln' && at(5, -2) === 'kiln';
    move(kiln, barr); out.busy = say(depot, barr);
    return out;`);
  console.log('      ' + Object.entries(r).map(([k, v]) => `${k}: ${v}`).join('\n      '));
  check(['same', 'post', 'base', 'site', 'far', 'far2', 'foe', 'busy'].every((k) => typeof r[k] === 'string' && r[k] !== 'OK' && r[k].length > 10), 'the same kind, an Outpost, the Command Base, a site, a Quarry far from stone, a rival\'s and one on the move');
  check(r.clean, 'a refusal changes nothing');
}

console.log('A save in the middle');
{
  const a = game(); run(a, 'move(kiln, barr); step(6);');
  const text = vm.runInContext('serializeGame()', a);
  const b = { console, sfx: () => {}, performance }; vm.createContext(b); vm.runInContext(src, b); b.TEXT = text;
  const ok = vm.runInContext('deserializeGame(TEXT) !== false', b);
  vm.runInContext('checkSave(JSON.parse(TEXT))', b); const h = (c) => vm.runInContext('hashState()', c);
  check(ok && h(a) === h(b), 'loads to the same fingerprint', [ok, h(a), h(b)]);
  const play = `for (let k = 0; k < 6000; k++) { if (k % 30 === 0) for (const u of S.bots) u.bat = 100; simStep(SIM_STEP); } return [hashState(), S.buildings.filter((e) => !e.dead && e.sw != null).length, S.players[0].stats.swaps];`;
  const x = run(a, play), y = run(b, play);
  check(x.join() === y.join() && x[1] === 0 && x[2] === 1, 'and plays on in step to the end of the swap', [x, y]);
  const d = game(); run(d, 'move(kiln, barr);'); const h0 = h(d); run(d, 'kiln.sw -= 1;');
  check(h(d) !== h0, 'the swap is in the fingerprint');
}
console.log(fails ? `${fails} FAILED` : 'All passed'); process.exit(fails ? 1 : 0);

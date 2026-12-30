#!/usr/bin/env node
// Machine Parts (js/parts.js), headless, on a small flat field of its own with the Titanium switch on. The Parts are
// handed out here (no Titanium is dug, no Machine Shop runs): this is about what they do once there are some.
//  1. Twelve at most, however many could use them; never the Bot Foundry; each holds what the plan says it may.
//  2. A factory on them makes what one with a Worker makes; its Worker is free for other work.
//  3. The colony's own order of the line: High priority, then Keep staffed, then the rest; Low priority last.
//  4. They come by Hauler: a Machine Shop, a Rail Station or a Mass Driver touching the building hands none over, and there's no 10%.
//  5. The Workforce panel's rows: a building on Parts is filled for "At least" and isn't counted for "At most".
//  6. Recycle spare Workers: the freed ones are offered, all but one for every four buildings that run by themselves.
//  7. The Parts run out: a Worker is there within a minute, and the colony is told once.
//  8. Switched off for a building, for the colony, on again: the Parts and the time left come out right.
//  9. Paused, at its stock limit: the clock stops, the Parts stay.
// 10. A mine on them digs what a Worker digs from the same ground; its spot is let go when the mine is lost.
// 11. Moved: Parts, time and switch go with it. Taken with its colony: they are the new owner's. Wrecked: the waiting ones lie there in crates.
// 12. An enemy gun over it: it stands still, but for Work under fire.
// 13. A save made in the middle of a dig, of a Part and of a move loads to the same game, and it plays on the same.
// 14. A computer's colony uses none; a broken save is refused; with the switch off nothing of it exists.
// 15. Whether it stands at its stock limit is counted twice a second for each building, not in every step (that slowed a
//     big game by half of what Titanium may cost it), yet at once when it matters; the answer kept is in the save and the
//     fingerprint, and a screen that asks changes nothing.
// 16. What a colony has of every good is counted in one walk over the game (with Titanium on), the same as one by one,
//     and a building or robot that is done with Parts or Plate keeps the field, empty (deleting it slows every later use).
// Usage: node tools/parts-test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'titanium', 'plate', 'parts', 'juggernaut'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const script = new vm.Script(source);
const T0 = Date.now();
let fails = 0;
const check = (ok, what, x) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${x === undefined ? '' : `  (${typeof x === 'string' ? x : JSON.stringify(x)})`}`); if (!ok) fails++; };

/** A game of its own on the field: flat open ground of player 0's round its Command Base, a road up the middle, nothing else of its own there. */
function field(adv = true) {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Uint16Array, Float32Array, Float64Array, sfx: () => {} };
  vm.createContext(c);
  script.runInContext(c);
  vm.runInContext(`
    newGame({ seed: 5, mode: 'colony', size: 3, rough: 0, rich: 2, events: false, murmur: 'off'${adv ? ', advanced: true' : ''} });
    var L = getE(S.players[0].lander), P = S.players[0], E0 = S.elev[tIdx(L.x, L.y)];
    var X0 = Math.max(1, L.x - 9), X1 = Math.min(S.W - 2, L.x + 9), Y1 = L.y + 2, Y0 = L.y - 26;
    if (Y0 < 1) throw new Error('field off the map ' + L.y);
    for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) {
      const t = tIdx(i, j), inF = i >= X0 && i <= X1 && j >= Y0 && j <= Y1;
      if (inF) { if (S.bAt[t]) { const b = getE(S.bAt[t]); if (b && b !== L) destroyBuilding(b, false, true); } S.terrain[t] = T_GROUND; S.elev[t] = E0; S.res[t] = 0; S.amt[t] = 0; S.road[t] = 0; S.ramp[t] = 0; }
      else if (i === X0 - 1 || i === X1 + 1 || j === Y0 - 1 || j === Y1 + 1) S.elev[t] = E0 + 3;
    }
    for (let j = Y0; j <= Y1; j++) for (let i = X0; i <= X1; i++) S.owner[tIdx(i, j)] = 0;
    computeZones();
    for (const u of S.bots) if (u.owner === 0) u.dead = true;
    S.bots = S.bots.filter((u) => !u.dead);
    for (const b of S.buildings) if (b.owner === 0 && b !== L && !b.dead) destroyBuilding(b, false, true);
    P.wf = null; P.stats.lost = 0;
    addBuilding(0, 'outpost', L.x, L.y - 14, true); // (its land, all the way up)
    for (let j = L.y - 1; j >= Y0 + 1; j--) if (!S.bAt[tIdx(L.x, j)]) setRoad(L.x, j, true, 0);
    computeTerritory(); computeZones();
    for (const g in L.stock) L.stock[g] = 0;
    var FED = [];   // (factories kept at work: their inputs topped up and their output taken away, once a second)
    var OUT = {};   // (what was taken away, by building)
    /** A finished building by the road: side -1 (west) or 1 (east), k tiles up. */
    var put = (type, side, k) => { const b = addBuilding(0, type, L.x + side, L.y - 2 - k, true); if (BDEFS[type].inp && Object.keys(BDEFS[type].inp).length && !BDEFS[type].bots) { b.limit = -1; FED.push(b); } return b; };
    var bot = (type, n) => { const out = []; for (let k = 0; k < n; k++) { const u = addBot(0, type, L.x, L.y - 1); u.bat = 100; out.push(u); } return out; };
    var step = () => {
      if (S.tick % 30 === 7) {
        for (const u of S.bots) if (u.owner === 0) u.bat = 100;
        for (const b of FED) if (!b.dead) { for (const g in BDEFS[b.type].inp) b.stock[g] = Math.max(b.stock[g] || 0, 6); for (const g in BDEFS[b.type].make) { OUT[b.id] = (OUT[b.id] || 0) + (b.stock[g] || 0) - (b.res[g] || 0); b.stock[g] = b.res[g] || 0; } }
      }
      simStep(SIM_STEP);
    };
    var go = (s, f) => { for (let k = 0; k < Math.round(s * 30); k++) { step(); if (f && f()) return k / 30; } return -1; };
    var give = (n) => { L.stock.mparts = (L.stock.mparts || 0) + n; };
    var mine = () => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.built);
    var count = () => { let n = P0(L.stock.mparts); for (const b of mine()) if (b !== L) n += P0(b.stock.mparts); for (const u of S.bots) if (!u.dead && u.owner === 0 && u.carry === 'mparts') n += u.carryN || 1; return n; };
    var P0 = (n) => n || 0;
    var in_ = (b) => { const u = getE(b.staff); return !!(u && u.inside === b.id); };
    var said = (re) => (S.msgs || []).filter((m) => re.test(m.text)).length;
  `, c);
  return c;
}
const run = (c, code) => { const r = vm.runInContext(`JSON.stringify((() => { ${code} })())`, c); return r === undefined ? undefined : JSON.parse(r); };
const setup = (c, code) => { vm.runInContext(code, c); return c; }; // (its variables stay)
const part = (n, what) => console.log(`${n}. ${what}`);

{
  part(1, 'Twelve at most, never the Bot Foundry');
  const c = field();
  const r = run(c, `
    const bs = []; for (let k = 0; k < 8; k++) { bs.push(put(k % 2 ? 'kiln' : 'fab', -1, k * 1)); bs.push(put(k % 2 ? 'smelter' : 'kiln', 1, k)); }
    const f = put('foundry', -1, 9), lab = put('lab', 1, 9); f.mode = 'warbot';
    bot('worker', 22); bot('hauler', 6); give(60);
    let most = 0, holds = 0, bad = 0;
    go(240, () => { most = Math.max(most, partsPlaces(0)); for (const b of mine()) if (b !== L) { if ((b.stock.mparts || 0) + (b.inc.mparts || 0) > PARTS.spare) holds++; if ((b.type === 'foundry' || b.type === 'lab') && (b.mpOn !== undefined || b.stock.mparts || b.inc.mparts)) bad++; } });
    return { most, places: partsPlaces(0), running: partsRunning(0), holds, bad, staffed: bs.filter((b) => b.staff || b.staffInc).length, foundry: !!f.staff, lab: !!lab.built, idle: S.bots.filter((u) => u.owner === 0 && u.type === 'worker' && isIdleWorker(u)).length };`);
  check(r.most === 12 && r.places === 12 && r.running === 12, '16 factories, 60 Parts: twelve run by themselves, never more', r);
  check(r.holds === 0, 'none is sent more than two at a time');
  check(r.bad === 0 && r.foundry, 'the Bot Foundry gets none, and has its Worker');
  check(r.staffed === 4, 'the other four have a Worker each, the twelve have none', r.staffed);

  const sw = run(c, `
    const ks = mine().filter(partsKind), out = ks.filter((b) => b.mpOn === undefined), [a, b] = out;
    a.prio = 'high'; go(3); const first = a.mpOn !== undefined, n = partsPlaces(0);
    const s = ks.find((x) => x.mpOn !== undefined && x !== a && x.type === 'kiln'); FED.splice(FED.indexOf(s), 1); s.stock.stone = 0; s.timer = 0;
    const t = go(120, () => s.mpOn === undefined);
    const r = { first, n, t: Math.round(t), n2: partsPlaces(0) };
    s.stock.stone = 6; FED.push(s); go(5); return r;`);
  check(sw.first && sw.n === 12, 'all twelve taken: one set to High priority gets the place of the last in line', sw);
  check(sw.t > 0 && sw.n2 === 12, 'and one that has waited a minute for its goods gives its place to the next');

  part(2, 'It makes what a Worker makes; first come the ones the player puts first');
  const q = run(c, `
    const ks = mine().filter((b) => b.type === 'fab' || b.type === 'kiln' || b.type === 'smelter');
    // (what each makes: every good put into it that it makes itself)
    const made = {}, real = bump, of = new Map(ks.map((b) => [b.stock, b]));
    bump = (o, g, n) => { const b = of.get(o); if (b && n > 0 && BDEFS[b.type].make[g]) made[b.id] = (made[b.id] || 0) + n; return real(o, g, n); };
    go(240); bump = real;
    const by = {}; for (const b of ks) { const k = b.type + (selfRun(b) ? ' self' : in_(b) ? ' worker' : ' none'); (by[k] = by[k] || []).push(made[b.id]); }
    return by;`);
  let same = 0, seen = 0; // (no more than a batch apart)
  for (const t of ['fab', 'kiln', 'smelter']) if (q[t + ' self'] && q[t + ' worker']) { seen++; if (q[t + ' self'].every((n) => q[t + ' worker'].every((m) => Math.abs(n - m) <= 2))) same++; }
  check(seen > 0 && same === seen && !Object.keys(q).some((k) => / none/.test(k)), 'made in four minutes, on Parts and with a Worker', q);
}

{
  part(3, 'Who is first in line');
  const c = field();
  const r = run(c, `
    const bs = []; for (let k = 0; k < 6; k++) { bs.push(put('kiln', -1, k)); bs.push(put('kiln', 1, k)); }
    bs[11].prio = 'high'; bs[10].keepStaff = 1; bs[0].prio = 'low';
    bot('worker', 16); bot('hauler', 5); go(40); give(6);
    go(50); const a = bs.map((b, i) => (b.mpOn !== undefined ? i : -1)).filter((i) => i >= 0);
    give(40); go(120); const n = partsPlaces(0), low = bs[0].mpOn !== undefined;
    return { a, n, low };`);
  check(r.a.includes(11) && r.a.includes(10) && !r.a.includes(0) && r.a.length === 2, 'six Parts: the High priority one and the one kept staffed get them (four stay in store)', r);
  check(r.n === 12 && r.low, 'with Parts for all, the Low priority one has them too');
}

{
  part(4, 'By Hauler only: no conveyor, no 10%');
  const c = field();
  const r = run(c, `
    const shop = put('machineshop', -1, 0), k1 = put('kiln', -1, 1); FED.splice(FED.indexOf(shop), 1);
    const st = put('station', 1, 4), k2 = put('kiln', 1, 5);
    shop.paused = true; shop.stock.mparts = 8; st.stock.mparts = 6; st.order = { mparts: 6 };
    let fed = 0, moved = 0, was = 0;
    go(60, () => { if (k1.fedT !== undefined || k2.fedT !== undefined) fed++; moved = Math.max(moved, (k1.stock.mparts || 0) + (k2.stock.mparts || 0)); });
    bot('worker', 4); bot('hauler', 2);
    go(60, () => { if (k1.fedT !== undefined || k2.fedT !== undefined) fed++; });
    return { fed, moved, places: [k1.mpOn !== undefined, k2.mpOn !== undefined], run: [selfRun(k1), selfRun(k2)] };`);
  check(r.moved === 0 && r.fed === 0, 'a Machine Shop and a Rail Station beside a kiln hand nothing over by conveyor', r);
  check(r.run[0], 'a Hauler brings them, from the Machine Shop too');
}

{
  part('5, 6', 'The Workforce rows, and recycling');
  const c = field();
  const r = run(c, `
    const ks = [put('kiln', -1, 0), put('kiln', 1, 0), put('kiln', -1, 1), put('kiln', 1, 1)], sm = [put('smelter', -1, 3), put('smelter', 1, 3)];
    for (const b of sm) b.mpOff = 1;
    for (const b of ks.slice(3)) b.mpOff = 1;
    bot('worker', 6); bot('hauler', 3); give(20); go(70);
    const row = wfRowOf('kiln'), self = partsRows(0)[row];
    applyOrder(0, 'wfRow', [row, 'min', 3]);
    const min0 = wfSetup(0).rows[row].min, reb = wfRebalance(0, true);
    applyOrder(0, 'wfRow', [row, 'min', 0]); applyOrder(0, 'wfRow', [row, 'cap', 1]);
    go(30); const staffed = ks.filter((b) => b.staff).length, still = partsRows(0)[row];
    applyOrder(0, 'wfRow', [row, 'cap', -1]);
    return { self, min0, reb, staffed, still, counts: wfCounts(0)[row] };`);
  check(r.self === 3 && r.min0 === 0, 'At least 3 with three on Parts: filled, no Worker is moved for it', r);
  check(r.staffed === 1 && r.still === 3, 'At most 1 with three on Parts: the fourth keeps its Worker');
  const q = run(c, `
    put('foundry', 1, 6);
    const w0 = workersWanted(0), n0 = S.bots.filter((u) => !u.dead && u.type === 'worker').length;
    const staffed = mine().filter((b) => BDEFS[b.type].staff).length;
    bot('worker', 8);
    const kept = MIN_FREE_WORKERS + RECYCLE_KEEP, spare = spareBots(0, 'worker', w0);
    for (const b of S.buildings) if (b.mpT > 0) b.mpT = 5000; // (no more to come for a while)
    applyOrder(0, 'recycleSpare', ['worker']); go(150);
    return { w0, staffed, kept, over: spare.over, left: S.bots.filter((u) => !u.dead && u.type === 'worker').length, reserve: partsReserve(0) };`);
  check(q.w0 === q.staffed - 3 + 1 + q.kept, `wanted: one a building but the three on Parts, one in reserve for those, ${q.kept} free`, q);
  check(q.left === q.w0, 'Recycle spare Workers leaves exactly those');
  const m = run(c, `const cap = botCap; bot('worker', 5); const a = said(/Recycle them/); go(11); const b = said(/Recycle them/); botCap = (p) => botCount(p); go(22); botCap = cap; return [a, b, said(/Recycle them/), S.msgs.filter((m) => /Recycle them/.test(m.text)).map((m) => m.text)[0]];`);
  check(m[0] === 0 && m[1] === 0 && m[2] === 1, 'at the robot limit with Workers to spare the player is told, once', m);
}

{
  part(7, 'The Parts run out');
  const c = field();
  const r = run(c, `
    const ks = [put('kiln', -1, 0), put('kiln', 1, 0), put('smelter', -1, 2), put('fab', 1, 2)];
    bot('worker', 7); bot('hauler', 3); go(20); give(8); go(60);
    const n = partsRunning(0); L.stock.mparts = 0; // (each has two, and there are no more)
    let gap = {}, worst = 0, called = {};
    go(660, () => { for (const b of ks) { if (!selfRun(b) && !in_(b)) { gap[b.id] = (gap[b.id] || 0) + 1 / 30; worst = Math.max(worst, gap[b.id]); } else gap[b.id] = 0; if (b.mpT > 0 && b.staff + b.staffInc && !called[b.id]) called[b.id] = Math.round(b.mpT); } });
    return { n, worst: Math.round(worst * 10) / 10, called: Object.values(called), left: count(), staffed: ks.filter(in_).length, used: P.used && P.used.mparts, said: said(/run out/) };`);
  check(r.n >= 3, 'they run on Parts first', r);
  check(r.worst <= 60, `the longest any stood with nobody: ${r.worst} s`);
  check(r.called.every((s) => s <= 60 && s > 30), 'the Worker is called in the last minute', r.called);
  const kp = run(c, `
    const ks = mine().filter((b) => partsKind(b)); for (const u of S.bots) if (u.type === 'worker') removeBot(u);
    const [a, b] = ks; b.keepStaff = 1; for (const x of ks) { x.mpOff = x === a || x === b ? 0 : 1; if (x.mpOff) x.paused = true; }
    delete a.mpOff; delete b.mpOff; for (const x of [a, b]) { x.mpOn = S.time; x.mpT = 90; }
    const w = bot('worker', 1)[0]; go(20); const early = !!(a.staff || b.staff || a.staffInc || b.staffInc); go(60);
    return { early, a: !!a.staff, b: !!b.staff };`);
  check(!kp.early && kp.b && !kp.a, 'one Worker free for two of them: the one kept staffed gets him, in its last minute', kp);
  check(r.staffed === 4 && r.left === 0, 'every one has its Worker back');
  check(r.said === 1, 'the colony is told once', r.said);
}

{
  part('8, 9', 'The switches, the clock');
  const c = field();
  const r = run(c, `
    const a = put('kiln', -1, 0), b = put('kiln', 1, 0), d = put('kiln', -1, 2); d.limit = 3;
    FED.splice(FED.indexOf(d), 1); d.stock.stone = 6;
    bot('worker', 6); bot('hauler', 3); give(12); go(50);
    const all = count(), T = {};
    T.on = [selfRun(a), selfRun(b), selfRun(d), in_(a)];
    const left = a.mpT, in0 = a.stock.mparts, no = applyOrder(0, 'selfRun', [a.id, false]);
    go(30);
    T.off = { no, self: selfRun(a), same: Math.abs(a.mpT - left) < 0.1, here: a.stock.mparts || 0, in0, worker: in_(a), same2: count() === all };
    const no2 = applyOrder(0, 'selfRun', [a.id, true]); go(40);
    T.back = { no2, self: selfRun(a), t: Math.round(left - a.mpT), worker: !!a.staff, all: count() };
    const was = b.mpT; applyOrder(0, 'pause', [b.id, true]); go(20);
    T.pause = { same: Math.abs(b.mpT - was) < 0.1, here: b.stock.mparts || 0, place: b.mpOn !== undefined };
    go(50); const lost = b.mpOn === undefined; applyOrder(0, 'pause', [b.id, false]); go(1);
    T.unpause = { lost, self: selfRun(b), worker: b.staff + b.staffInc, here: b.stock.mparts || 0 };
    L.stock.cement = 9; go(25); const lt = d.mpT; go(20);
    T.limit = { same: d.mpT === lt, here: d.stock.mparts || 0, worker: d.staff, status: d.status };
    d.limit = 900; go(20); T.room = { self: selfRun(d), ran: Math.round(lt - d.mpT), made: d.working };
    const before = count(); applyOrder(0, 'selfRunAll', [false]); go(45);
    T.allOff = { self: mine().filter(selfRun).length, workers: [a, b, d].filter(in_).length, inside: [a, b, d].reduce((n, x) => n + (x.stock.mparts || 0), 0), kept: count() === before };
    applyOrder(0, 'selfRunAll', [true]); go(40); T.allOn = mine().filter(selfRun).length;
    T.bad = [applyOrder(0, 'selfRun', [L.id, false]), L.mpOff];
    return T;`);
  check(r.on[0] && r.on[1] && r.on[2] && !r.on[3], 'three on Parts', r.on);
  check(r.off.no === false && !r.off.self && r.off.same && r.off.here === 0 && r.off.worker && r.off.same2, 'off for one: its waiting Parts go back to storage, the time left stays, its Worker comes', r.off);
  check(r.back.no2 === true && r.back.self && !r.back.worker && r.back.t > 20 && r.back.t < 41, 'on again: it goes on with the time it had', r.back);
  check(r.pause.same && r.pause.here === 1 && r.pause.place, 'paused: the clock stops, the Part stays inside', r.pause);
  check(r.unpause.lost && r.unpause.self && !r.unpause.worker && r.unpause.here === 1, 'paused for over a minute it gives up its place, and has it back when it runs again', r.unpause);
  check(r.limit.same && r.limit.here === 1 && !r.limit.worker, 'at its stock limit: the clock stops, the Part stays, no Worker is sent', r.limit);
  check(r.room.self && r.room.ran > 15, 'and it goes on once there is room', r.room);
  check(r.allOff.self === 0 && r.allOff.workers === 3 && r.allOff.inside === 0 && r.allOff.kept && r.allOn === 3, 'off for the colony and on again', { off: r.allOff, on: r.allOn });
  check(r.bad[0] === false && !r.bad[1], 'a building that can\'t run on them has no such switch');
}

/** Two mines on the same ground, each with its own patch of Ore the same way off, `k` tiles up. */
const MINES = `
  var patch = (x, y, n, a) => { for (let i = 0; i < n; i++) { const t = tIdx(x, y - i); S.res[t] = R_ORE; S.amt[t] = a; } };
  var m1 = put('mine', -1, 3), m2 = put('mine', 1, 3);
  patch(m1.x - 3, m1.y + 1, 3, 200); patch(m2.x + 3, m2.y + 1, 3, 200);
  m1.stock.ore = m2.stock.ore = 0; delete m1.dryMsg;
  var haulOre = () => { for (const m of [m1, m2]) if (m.stock.ore >= 3) { OUT[m.id] = (OUT[m.id] || 0) + m.stock.ore; m.stock.ore = m.res.ore || 0; } };`;
{
  part(10, 'A mine on Machine Parts');
  const c = setup(field(), MINES);
  const r = run(c, `
    bot('worker', 5); bot('hauler', 2); m2.mpOff = 1; give(12); go(60, haulOre);
    OUT = {}; const ph = {}, dug0 = [m1, m2].map((m) => S.stats && 0);
    const amt = (m, s) => { let n = 0; for (let i = 0; i < 3; i++) n += S.amt[tIdx(m.x + s * 3, m.y + 1 - i)]; return n; };
    const a1 = amt(m1, -1), a2 = amt(m2, 1); let both = 0;
    go(480, () => { haulOre(); if (m1.mpDig) ph[m1.mpDig.phase] = 1; if (m1.staff || m1.staffInc) both++; });
    return { self: selfRun(m1), worker: in_(m2) || !!m2.staff, dug: [a1 - amt(m1, -1), a2 - amt(m2, 1)], ph: Object.keys(ph).length, both, status: m1.status, busy: [m1.useT / m1.upT, m2.useT / m2.upT].map((x) => Math.round(x * 100)) };`);
  check(r.self && r.worker && r.both === 0, 'one on Parts with no Worker, one with its Worker', r);
  check(r.dug[0] > 60 && Math.abs(r.dug[0] - r.dug[1]) / r.dug[1] < 0.06, `Ore dug in eight minutes: ${r.dug[0]} on Parts, ${r.dug[1]} by the Worker`);
  const q = run(c, `
    go(60, () => m1.mpDig && m1.mpDig.phase === 'work');
    const t = m1.mpDig.node, held = S.resRes[t]; m1.mpT = 200; m1.stock.mparts = 2;
    destroyBuilding(m1);
    const cr = (S.loot || []).reduce((n, x) => n + (x.goods.mparts || 0), 0);
    return { held, after: S.resRes[t], cr, dig: !!m1.mpDig, place: m1.mpOn };`);
  check(q.held === 1 && q.after === 0 && !q.dig, 'wrecked in the middle of a dig: its spot is let go', q);
  check(q.cr >= 1, 'the waiting Parts lie there in crates', q.cr);
}
{
  part(10, 'Off in the middle of a dig, and its last Part');
  const c = setup(field(), MINES);
  const r = run(c, `
    bot('worker', 5); bot('hauler', 2); m2.mpOff = 1; give(2 + 4); go(60, haulOre);
    go(60, () => m1.mpDig && m1.mpDig.phase === 'work');
    const t = m1.mpDig.node; applyOrder(0, 'selfRun', [m1.id, false]); const s0 = m1.stock.ore || 0;
    const end = go(60, () => !m1.mpDig); const got = (m1.stock.ore || 0) - s0;
    go(30); const w = in_(m1) || !!m1.staff; applyOrder(0, 'selfRun', [m1.id, true]); go(30, haulOre);
    L.stock.mparts = 0; m1.stock.mparts = 0; m1.mpT = 70; let none = 0, two = 0;
    go(140, () => { haulOre(); L.stock.mparts = 0; if (!selfRun(m1) && !m1.staff && !m1.mpDig) none++; const u = getE(m1.staff); if (m1.mpDig && m1.mpDig.phase !== 'in' && u && !u.inside) two++; });
    let resv = 0; for (let k = 0; k < S.resRes.length; k++) if (S.resRes[k]) resv++;
    return { end, got, res: S.resRes[t], w, none: none / 30, two, left: m1.mpT || 0, worker: !!m1.staff, resv };`);
  check(r.end >= 0 && r.got === 2 && r.w, 'switched off in the middle of a dig: the trip is finished, what it dug is in, and its Worker takes over', r);
  check(r.none <= 60 && r.two === 0 && r.worker && !r.left, `its last Part used up: ${r.none} s with nobody, never the two of them out at once`);
  check(r.resv <= 2, 'no spot stays taken', r.resv);
}

/** A kiln on Parts, on its way to a new place. */
const MOVE = `
  var k1 = put('kiln', -1, 0), k2 = put('kiln', 1, 0);
  bot('worker', 6); bot('hauler', 3); give(16); go(50, typeof haulOre === 'function' ? haulOre : undefined);
  var mv = applyOrder(0, 'moveBuilding', [k1.id, L.x - 1, L.y - 12]);`;
{
  part(11, 'Moved');
  const c = setup(field(), MOVE);
  const r = run(c, `
    k1.mpOff = 1; k1.mpT = 170; const nb = getE(k1.moving); const all = count();
    const s = go(120, () => nb.built);
    const p0 = { t: Math.round(nb.mpT), off: nb.mpOff, here: nb.stock.mparts || 0, all: count(), was: all, gone: k1.dead };
    applyOrder(0, 'selfRun', [nb.id, true]); go(3); p0.self = selfRun(nb);
    applyOrder(0, 'moveBuilding', [k2.id, L.x + 1, L.y - 12]); const nb2 = getE(k2.moving);
    let t0 = 0, h0 = 0; go(120, () => { if (nb2.built) return true; t0 = k2.mpT; h0 = k2.stock.mparts || 0; });
    p0.two = { t: Math.abs(nb2.mpT - t0) < 1, self: selfRun(nb2), here: (nb2.stock.mparts || 0) === h0, place: nb2.mpOn !== undefined, w: nb2.staff + nb2.staffInc };
    return p0;`);
  check(r.gone && r.off === 1 && r.t === 170 && r.all === r.was && r.self, 'a building switched off: its switch and the time left move with it', r);
  check(r.two.t && r.two.self && r.two.here && r.two.place && !r.two.w, 'one running: it runs on at the new place, with its Parts', r.two);
}
{
  // Its colony falls and its buildings pass to the one who took it (eliminate): a game with a rival, whose Quarry and
  // Cement Works run on Machine Parts here as a person's would.
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Uint16Array, Float32Array, Float64Array, sfx: () => {} };
  vm.createContext(c); script.runInContext(c);
  const r = run(c, `
    newGame({ seed: 25, mode: 'versus', players: 2, humans: [0], murmur: 'off', events: false, advanced: true });
    const P = S.players[1], L = getE(P.lander), at = (type) => { for (let d = 2; d < 14; d++) for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (canPlace(1, type, L.x + i, L.y + j).ok) return addBuilding(1, type, L.x + i, L.y + j, true); };
    const q = at('quarry'), k = at('kiln'); if (!q || !k) return { none: [!!q, !!k] };
    P.ai = false; for (const b of [q, k]) { b.mpOn = S.time; b.mpT = 200; b.stock.mparts = 2; }
    let i = 0; for (; i < 1800 && !(q.mpDig && q.mpDig.node >= 0); i++) simStep(SIM_STEP);
    const n = q.mpDig ? q.mpDig.node : -1, was = n >= 0 && !!S.resRes[n], t = [q.mpT, k.mpT];
    eliminate(1, 0);
    return { was, dig: !!q.mpDig, spot: n >= 0 ? S.resRes[n] : -1, owner: [q.owner, k.owner], place: [q.mpOn, k.mpOn], left: [q.mpT === t[0], k.mpT === t[1]], n: [q.stock.mparts, k.stock.mparts] };`);
  check(r.was && !r.dig && r.spot === 0 && r.owner[0] === 0 && r.owner[1] === 0 && r.place[0] === null && r.place[1] === null && r.left[0] && r.left[1] && r.n[0] === 2 && r.n[1] === 2, 'taken with the whole colony: its spot let go, its place with it, the Parts and the time left are the new owner\'s', r);
}
{
  part(12, 'An enemy gun over it');
  const c = setup(field(), MINES);
  const r = run(c, `
    const k = put('kiln', 1, 0); bot('worker', 6); bot('hauler', 3); give(12); go(70, haulOre);
    const T = { on: [selfRun(k), selfRun(m1)] };
    const real = gunCovers; gunCovers = () => true; // (as if one stood there)
    const a = k.mpT, b = m1.mpT; go(20, haulOre);
    T.still = [Math.abs(a - k.mpT) < 0.1, Math.abs(b - m1.mpT) < 0.1, k.working, !!m1.mpDig, k.staff + k.staffInc + m1.staff + m1.staffInc]; T.say = [k.status, m1.status];
    applyOrder(0, 'ufAll', [true]); go(20, haulOre); T.brave = [Math.round(a - k.mpT), k.working];
    applyOrder(0, 'ufAll', [false]); go(5); gunCovers = real; go(20, haulOre); T.after = [k.working, !!m1.mpDig, selfRun(k)];
    return T;`);
  check(r.on[0] && r.on[1] && r.still[0] && r.still[1] && !r.still[2] && !r.still[3] && !r.still[4], 'it stands still, clock and all, and no Worker is sent', r);
  check(r.brave[0] >= 18 && r.brave[1] && r.after[0] && r.after[1] && r.after[2], 'Work under fire has it run on; it goes on once the gun is gone');
}
{
  part(13, 'Saves');
  const c = setup(field(), MINES + MOVE);
  const s = run(c, `
    go(90, () => { haulOre(); return m1.mpDig && m1.mpDig.phase === 'work' && m2.mpDig && m2.mpDig.phase === 'toNode' && k1.moving && k2.mpT > 0; });
    return { at: [m1.mpDig && m1.mpDig.phase, m2.mpDig && m2.mpDig.phase, !!k1.moving, Math.round(k2.mpT)], save: serializeGame(), h: hashState() };`);
  check(s.at[0] === 'work' && s.at[1] === 'toNode' && s.at[2] && s.at[3] > 0, 'a moment in the middle of a dig, a trip, a move and a Part', s.at);
  const d = field();
  const load = (x, save) => { x.SAVE = save; return run(x, 'deserializeGame(SAVE); L = getE(S.players[0].lander); P = S.players[0]; FED = []; return hashState();'); };
  check(load(d, s.save) === s.h, 'it loads to the same game', s.h);
  const after = 'go(1); const hs = []; for (let i = 0; i < 6; i++) { FED = []; go(15); hs.push(hashState()); } return { hs, run: partsRunning(0) };';
  const e = field(); load(e, run(d, 'return serializeGame();'));
  const x1 = run(d, after), x2 = run(e, after);
  run(c, 'FED = [];'); const x0 = run(c, after);
  check(JSON.stringify(x1) === JSON.stringify(x2) && JSON.stringify(x0) === JSON.stringify(x1), 'and plays on the same for a minute and a half, from the save and from the game it was made in', [x0.hs[5], x1.hs[5], x2.hs[5]]);
  const refuse = (f) => { const o = JSON.parse(s.save); f(o); try { load(field(), JSON.stringify(o)); return false; } catch (err) { return /save/i.test(err.message); } };
  const mb = (o) => o.buildings.find((b) => b.mpDig), bad = {
    'a Part longer than there is': (o) => { mb(o).mpT = 1e6; }, 'a place that is no time': (o) => { mb(o).mpOn = 'x'; }, 'a place in the Command Base': (o) => { o.buildings.find((b) => b.type === 'lander').mpOn = 5; },
    'a dig off the map': (o) => { mb(o).mpDig.node = 1e9; }, 'a dig of an unknown kind': (o) => { mb(o).mpDig.phase = 'fly'; }, 'an unknown good dug': (o) => { mb(o).mpDig.good = 'constructor'; }, 'a switch that is none': (o) => { o.players[0].mpOff = 7; } };
  const let_ = Object.keys(bad).filter((k) => !refuse(bad[k]));
  check(!let_.length, 'broken ones are refused', let_.length ? let_ : Object.keys(bad).length);
}
{
  part(14, 'A computer\'s colony, and the switch off');
  const c = field();
  const r = run(c, `const ks = [put('kiln', -1, 0), put('kiln', 1, 0)]; bot('worker', 4); bot('hauler', 3); give(12); P.ai = true; P.aiT = 1e9; go(60); return { places: partsPlaces(0), in: ks.filter((b) => b.stock.mparts).length, workers: ks.filter((b) => b.staff).length };`);
  check(r.places === 0 && r.in === 0 && r.workers === 2, 'a computer\'s colony uses none', r);
  const o = field(false);
  const q = run(o, `const ks = [put('kiln', -1, 0), put('kiln', 1, 0)]; bot('worker', 4); bot('hauler', 3); give(12); go(60); const no = [applyOrder(0, 'selfRun', [ks[0].id, false]), applyOrder(0, 'selfRunAll', [false])]; return { no, left: L.stock.mparts, any: S.buildings.some((b) => Object.keys(b).some((k) => /^mp/.test(k))), P: Object.keys(P).filter((k) => /^mp[A-Z]/.test(k)) };`);
  // A save with more of them than there are places (the number may be lowered one day): the last in line give theirs up.
  const m = run(field(), `for (let k = 0; k < 15; k++) { const b = put('kiln', k % 2 ? 1 : -1, k >> 1); b.mpOn = S.time; b.mpT = 200; b.stock.mparts = 2; } const n = partsPlaces(0); go(3); return [n, partsPlaces(0), PARTS.most];`);
  check(m[0] === 15 && m[1] === m[2], 'more places taken than there are (a save from when there were more): the last give theirs up', m);
  const u = [true, false].map((on) => run(field(on), `unlimitedTopUp(0); return ['ore', 'titanium', 'plate', 'mparts'].map((g) => L.stock[g] || 0);`));
  check(JSON.stringify(u) === '[[500,500,0,0],[500,0,0,0]]', 'Unlimited resources stock Titanium with it on, never Plate or Machine Parts, and nothing new with it off', u);
  check(q.left === 12 && !q.any && !q.P.length && q.no[0] === false && q.no[1] === false, 'with Titanium off nothing of it happens', q);
}
{
  part(15, 'At its stock limit: looked at twice a second');
  // Eight Cement Works on Parts, out of Stone, each with a limit: the state that asked in every step.
  const idle = `
    const ks = []; for (let k = 0; k < 8; k++) { const b = put('kiln', k % 2 ? 1 : -1, (k >> 1) * 2); b.limit = 50; b.mpOn = S.time; b.mpT = 200 + k; b.stock.mparts = 1; ks.push(b); }
    FED = []; L.stock.cement = 20; bot('worker', 2); go(2);`;
  const c = field();
  const r = run(c, idle + `
    let n = 0, on = 0; const lt = limitTotal, pt = partsTick;
    limitTotal = (...a) => { if (on) n++; return lt(...a); };
    partsTick = (...a) => { on++; try { return pt(...a); } finally { on--; } };
    go(10); limitTotal = lt; partsTick = pt;
    const T = { asked: n, most: 8 * 2 * 10 + 8, run: partsRunning(0) }, k = ks[3], ticks = (f) => { let i = 0; while (!f() && i < 90) { step(); i++; } return i; };
    // The colony's store passes the limit, and falls below it again: the clock stops and goes on within half a second.
    const clock = () => { const t = k.mpT; step(); return k.mpT < t; };
    L.stock.cement = 80; T.stop = ticks(() => !clock()); go(5); T.stays = !clock();
    L.stock.cement = 20; T.go = ticks(clock);
    // By the player's order: in the very next step.
    L.stock.cement = 47; go(1); while ((S.tick + k.id) % 15 !== 1) step();
    applyOrder(0, 'limit', [k.id, -5]); T.order = ticks(() => !clock()); while ((S.tick + k.id) % 15 !== 1) step();
    applyOrder(0, 'limit', [k.id, 5]); T.again = ticks(clock);
    // A round begun is finished, whatever is in store; with it over the clock stops in the next step.
    k.stock.stone = 6; for (let i = 0; i < 90 && !(k.timer > 1); i++) step();
    L.stock.cement = 80; T.busy = [k.timer > 0, clock(), k.mpFull === undefined]; for (let i = 0; i < 1800 && k.timer > 0; i++) step(); T.over = ticks(() => !clock());
    return T;`);
  check(r.run === 8 && r.asked > 0 && r.asked <= r.most, `eight that wait for Stone, ten seconds: the store counted ${r.asked} times for them (in every step: 2400)`, r.asked);
  check(r.stop <= 15 && r.stays && r.go <= 15, 'the store passes the limit and falls below it: the clock stops and goes on within half a second', [r.stop, r.go]);
  check(r.order === 0 && r.again === 0, 'the player sets the limit: at once', [r.order, r.again]);
  check(r.busy.every(Boolean) && r.over === 0, 'a round begun is finished; with it over it stops at once', [r.busy, r.over]);
  // About to begin a Part, or on its last: looked at again first, so none is begun at the limit.
  const b = run(field(), `
    const k = put('kiln', -1, 0); k.limit = 50; FED = []; k.mpOn = S.time; L.stock.cement = 20; k.mpT = 100; go(1); for (let i = 0; i < 15 && (S.tick + k.id) % 15 !== 0; i++) step();
    const was = k.mpFull; delete k.mpT; k.stock.mparts = 1; L.stock.cement = 80; step(); const one = [k.mpT ?? null, k.stock.mparts];
    L.stock.cement = 20; k.mpT = 100; for (let i = 0; i < 30 || (S.tick + k.id) % 15 !== 0; i++) step();
    k.mpT = 1 / 60; L.stock.cement = 80; step();
    return { was, one, two: [k.mpT, k.stock.mparts] };`);
  check(b.was === 0 && b.one[0] === null && b.one[1] === 1 && b.two[0] === 1 / 60 && b.two[1] === 1, 'none is begun, and none used up, at the limit: that is looked at first', b);
  // The answer kept is part of the game: in the save, in the fingerprint, the same for whoever loads it; asking changes nothing.
  const d = field(), s = run(d, idle + `L.stock.cement = 80; go(3.2); const h = hashState(), k = ks[2], v = k.mpFull;
    for (const b of ks) { noHand(b); partsStill(b); partsRests(b); partsHere(b); partsRow(b); } partsRunning(0); const read = hashState() === h && ks.every((b) => b.mpFull === v);
    k.mpFull = 1 - v; const seen = hashState() !== h; k.mpFull = v;
    delete k.mpFull; partsStill(k); noHand(k); const none = k.mpFull === undefined; k.mpFull = v;
    return { v, read, seen, none, save: serializeGame(), h: hashState() };`);
  check(s.v === 1 && s.read && s.none, 'a screen that asks changes nothing', [s.v, s.read, s.none]);
  check(s.seen, 'the fingerprint tells one answer from the other');
  const e = field(); e.SAVE = s.save;
  const same = run(e, `deserializeGame(SAVE); L = getE(S.players[0].lander); P = S.players[0]; FED = []; return hashState();`) === s.h;
  const each = `L.stock.cement = 20; const hs = []; for (let i = 0; i < 60; i++) { step(); hs.push(hashState()); } return hs;`;
  const h1 = run(d, each), h2 = run(e, each);
  check(same && JSON.stringify(h1) === JSON.stringify(h2), 'a save made half way between two looks loads to the same game and goes on step for step', [same, h1.findIndex((h, i) => h !== h2[i])]);
  const o = JSON.parse(s.save), f = field(); o.buildings.find((q) => q.mpFull !== undefined).mpFull = 7; f.SAVE = JSON.stringify(o);
  let let_ = true; try { run(f, 'deserializeGame(SAVE);'); } catch (err) { let_ = !/save/i.test(err.message); }
  check(!let_, 'an answer that is none is refused');
}
{
  part(16, 'What the colony has, counted in one walk');
  const r = run(field(), `
    const k = put('kiln', -1, 0), m = put('kiln', 1, 0), shop = put('machineshop', -1, 3), mill = put('platemill', 1, 3), hs = bot('hauler', 4), a = S.players.length - 1;
    const far = addBuilding(a, 'depot', L.x - 5, L.y - 20, true); far.owner = a; far.stock.titanium = 11;
    L.stock.titanium = 7; L.stock.plate = 3; L.stock.mparts = 2.5; shop.stock.mparts = 4; shop.stock.titanium = 2; mill.stock.plate = 5; mill.stock.titanium = 3;
    k.stock.mparts = 2; k.loot = { mparts: 1 }; m.stock.mparts = 2; // (one left over in the first; the other's are its own)
    const to = (u, dst, x) => { u.task = { type: 'haul', src: shop.id, dst: dst.id, good: x.carry, n: 1, phase: 'toDst', path: [] }; Object.assign(u, x); };
    to(hs[0], L, { carry: 'mparts', carryN: 3 }); to(hs[1], L, { carry: 'cement', carryN: 2, mix: { plate: 2, titanium: 1 } }); to(hs[2], k, { carry: 'mparts', carryN: 1 }); to(hs[3], L, { carry: 'ore', carryN: 2 });
    const one = goodTotal; let by1 = 0; goodTotal = (p, g) => { by1++; return one(p, g); };
    const got = []; let same = true;
    tickForget(); for (const Q of S.players) for (const g of [...ADV_GOODS, 'cement', 'ore']) { const n = tickTotal(Q.id, g); if (Q.id === 0 || (Q.id === a && g === 'titanium')) got.push(n); if (n !== one(Q.id, g)) same = false; }
    goodTotal = one; return { got, same, by1, two: a > 0 };`);
  const g0 = r.got.slice(0, 5);
  check(r.same && JSON.stringify(g0) === '[8,10,10.5,2,2]', 'in store, made and waiting, left over and on the way, for every player: as counted one by one', r.got);
  check(r.by1 === 0, 'and never one by one', r.by1);
  const q = run(field(), `
    const k = put('kiln', -1, 0); FED = []; give(3); k.mpOn = S.time; k.mpT = 0.5; k.mpAsk = 1; k.mpOff = 1; partsStep(SIM_STEP); // (switched off: its place is gone)
    const left = ['mpOn', 'mpT', 'mpAsk'].map((f) => f in k); delete k.mpOff;
    applyOrder(0, 'selfRun', [k.id, false]); applyOrder(0, 'selfRun', [k.id, true]); left.push('mpOff' in k && !k.mpOff);
    const u = bot('warbot', 1)[0]; u.pl = 2; plateHit(u, 5); left.push('pl' in u && u.pl === undefined);
    return { left, on: k.mpOn ?? null, save: /"mpOn"|"pl":/.test(JSON.stringify([k, u])) };`);
  check(q.left.every(Boolean) && q.on === null && !q.save, 'done with it, the field stays and is empty, and the save has none', q);
}
console.log(`${fails ? `${fails} FAILED` : 'All good'} (${Math.round((Date.now() - T0) / 1000)} s)`);
process.exit(fails ? 1 : 0);

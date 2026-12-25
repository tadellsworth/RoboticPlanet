#!/usr/bin/env node
// Titanium from the ground to the robots and the machines, headless: everything real and at once on an ordinary map
// (tools/titanium-colony.js). plate-test.js and parts-test.js hand the goods out; here a Mine digs them.
//  1. One Mine on the colony's own deposit feeds a Plate Mill and a Machine Shop: Plate on an army, buildings with no Worker.
//     Not a unit of Titanium or Plate is lost or made of nothing, counted every second.
//  2. The two factories share what one Mine gives, whichever was built first; High on one puts it first.
//  3. Workers come free while the army plates itself, and the army stands where it stood.
//  4. A rival's border over the deposit stops the Mine, on Machine Parts too, and says so rather than "dismantle it"; gone, it digs on.
//  5. A save made in the middle of it all (a drill at work, a Part half used, robots off for Plate, Titanium on the road, a
//     building moving) loads in a fresh game to the same fingerprint, and both go on the same for four minutes.
//  6. An Ore Mine digs two goods and has most often one of them in reach: only that is on its conveyors, and only the Mines at a
//     deposit count where the game says why Titanium is short (js/insight.js, js/economy.js).
//  7. A person's colony is told the moment the two factories open; nobody is with the switch off, nor a computer.
//  8. A rival's robots on the way to a post pass its Plate first; not when it is far out of the way, when the post is under
//     fire or when the army is called home. The last one in a post stays there.
// Usage: node tools/titanium-join-test.js
'use strict';
const fs = require('fs'), path = require('path');
const { game, run, vm } = require('./titanium-colony.js');
const T0 = Date.now();
let fails = 0;
const check = (ok, what, x) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${x === undefined ? '' : `  (${typeof x === 'string' ? x : JSON.stringify(x)})`}`); if (!ok) fails++; };

const PLAY = `
  /** s seconds of play with the rest of the colony's goods topped up; the books checked every second. */
  globalThis.play = (s, each) => tiGo(s, () => {
    if (S.tick % 30) { if (each) each(); return; }
    tiStock(0, 20);
    const P = S.players[0], m = P.made || {}, d = P.used || {}, dug = G0 - tiGround();
    if ((m.titanium || 0) !== dug || dug !== (d.titanium || 0) + tiAll(0, 'titanium')) BOOKS.ti++;
    if ((m.plate || 0) !== (d.plate || 0) + tiAll(0, 'plate')) BOOKS.pl++;
    BOOKS.n++;
    if (each) each();
  });
  globalThis.start = (shopFirst) => { tiGame(5, 1); globalThis.o = tiColony(0, shopFirst); globalThis.G0 = tiGround(); globalThis.BOOKS = { n: 0, ti: 0, pl: 0 }; };
  globalThis.army = () => agMembers(agById(o.g));
  globalThis.free = () => S.bots.filter((u) => !u.dead && u.owner === 0 && u.type === 'worker' && !(u.task && u.task.type === 'staff')).length;`;

const c = game();
run(c, PLAY);

console.log('1. from the ground to the robots and the machines');
{
  const r = run(c, `start(false); const out = { worn: 0, away: 0, run: 0 }; const f0 = (play(20), free()), W = S.bots.filter((u) => u.owner === 0 && u.type === 'worker').length;
    const made0 = {};
    play(600, () => {
      const us = army(), k = us.filter((u) => u.pl > 0).length; out.worn = Math.max(out.worn, k);
      out.away = Math.max(out.away, us.filter((u) => u.task && u.task.type === 'refill').length);
      out.run = Math.max(out.run, partsRunning(0));
      for (const b of S.buildings) if (b.owner === 0 && selfRun(b) && !b.staff) (made0[b.type] = made0[b.type] || [b.id, 0])[1]++;
      if (S.tick % 5400 === 0) for (const u of us) if (u.pl) plateHit(u, 99); // (shot off, as in a fight)
    });
    const g = agById(o.g), P = S.players[0];
    return { ...out, books: BOOKS, dug: G0 - tiGround(), plate: P.made.plate, parts: P.made.mparts, partsUsed: P.used.mparts || 0, kinds: Object.entries(made0).map(([t, e]) => [t, Math.round(e[1] / 30)]), f0, f1: free(), W0: W, W: S.bots.filter((u) => !u.dead && u.owner === 0 && u.type === 'worker').length,
      home: army().filter((u) => dist2(u.x, u.y, g.home.x + 0.5, g.home.y + 0.5) < 49).length, n: army().length, got: [getE(o.mill).tiGot, getE(o.shop).tiGot] };`);
  check(r.dug >= 16 && r.plate >= 9 && r.parts >= 6, 'one Mine digs, the Mill rolls Plate, the Shop makes Machine Parts', { dug: r.dug, plate: r.plate, parts: r.parts });
  check(r.worn >= 6, 'the army puts it on by itself', `${r.worn} of ${r.n} at once`);
  check(r.run >= 2 && r.kinds.length >= 2, 'buildings run with nobody in them', r.kinds);
  check(r.books.n > 500 && r.books.ti === 0, `Titanium: what was dug is what was used and what there is (${r.books.n} counts)`, r.books);
  check(r.books.pl === 0, 'Plate: what was made is what was put on and what there is');
  console.log('3. Workers come free while the army plates itself');
  check(r.f1 >= r.f0 + 2 && r.W === r.W0, 'no Worker more or fewer, and more of them free', { free: [r.f0, r.f1], workers: r.W });
  check(r.away >= 1 && r.away <= 6 && r.home >= r.n - 6, 'the army kept half at its post at least, and stands there still', { away: r.away, home: r.home, of: r.n });
  console.log('2. sharing');
  check(Math.min(...r.got) >= 0.65 * Math.max(...r.got), 'the Mill built first: much the same for both', r.got);
}
{
  const r = run(c, `start(true); play(600, () => { if (S.tick % 3600 === 0) for (const u of army()) if (u.pl) plateHit(u, 99); });
    const M = getE(o.mill), H = getE(o.shop), a = [M.tiGot, H.tiGot], books = { ...BOOKS };
    applyOrder(0, 'prio', [o.mill, 'high']); const t0 = S.time; let wrong = 0, n = 0;
    play(300, () => { for (const u of S.bots) { const t = u.task; if (!t || t.type !== 'haul' || t.good !== 'titanium' || t.t0 < t0 || t.seen) continue; t.seen = 1; if (t.dst === o.mill) n++; if (t.dst === o.shop && (M.stock.titanium || 0) + (M.inc.titanium || 0) < 2 && !atLimit(M)) wrong++; } for (const u of army()) if (u.pl) plateHit(u, 99); });
    for (const u of S.bots) if (u.task) delete u.task.seen;
    return { a, b: [M.tiGot, H.tiGot], n, wrong, books };`);
  check(Math.min(...r.a) >= 0.65 * Math.max(...r.a), 'the Shop built first: the same', r.a);
  check(r.wrong === 0 && r.b[0] - r.a[0] > r.b[1] - r.a[1], 'High on the Mill: it comes first', { sent: r.n, before: r.a, after: r.b });
  check(r.books.ti === 0 && r.books.pl === 0, 'the books are right here too', r.books);
}

console.log('4. a rival\'s border over the deposit');
for (const parts of [false, true]) {
  const r = run(c, `const m = getE(o.mine), T = tiReach(m.x, m.y).ts[0], L = getE(S.players[0].lander), P = S.players[0]; P.msgs = P.msgs || [];
    applyOrder(0, 'prio', [o.mill, 'normal']); applyOrder(0, 'selfRunAll', [${parts}]); play(5);
    if (${parts}) { m.stock.mparts = 0; m.prio = 'high'; bump(L.stock, 'mparts', 12); play(100); }
    const self = selfRun(m), msgs = []; const pm = postMsg; postMsg = (p, s, ...x) => { if (p === 0) msgs.push(s); return pm(p, s, ...x); };
    const dug = P.made.titanium, seen = new Set(); let after = 0;
    m.dryMsg = 0; m.born = -99;
    const shut = () => { S.owner[T] = 1; };
    tiGo(260, () => { shut(); if (S.tick % 30 === 0) { tiStock(0, 20); seen.add(m.status); } if (S.time) after = P.made.titanium; });
    const w = m.status, sh = tiShut(m), why = stallWhy(m), dep = m.depleted, staff = m.staff || 0;
    const a = P.made.titanium; computeTerritory(); play(240); postMsg = pm;
    return { self, dug: after - dug, w, sh, why, dep, staff, msgs: msgs.filter((s) => /Mine|Titanium/.test(s)), on: P.made.titanium - a, now: m.status, dism: [...seen].filter((s) => /dismantle/.test(s)) };`);
  const who = parts ? 'on Machine Parts' : 'with a Worker';
  if (parts) check(r.self, 'the Mine runs on Machine Parts');
  check(r.dug <= 2 && /rival's border/.test(r.w + r.sh), `${who}: it stops, and says whose ground it is`, { status: r.w, dug: r.dug });
  check(!r.dism.length && !r.msgs.some((s) => /ismantle/.test(s)), `${who}: nothing tells you to dismantle it`, r.msgs);
  check(r.on >= 2, `${who}: the border gone, it digs on`, { dug: r.on, status: r.now });
}

console.log('5. saved in the middle of it all');
{
  const r = run(c, `start(false); play(420); const L = getE(S.players[0].lander);
    bump(L.stock, 'mparts', 14); bump(L.stock, 'plate', 8); const m = getE(o.mine); m.prio = 'high'; play(60);
    let was = null, at = 0;
    const now = () => ({ drill: !!(m.mpDig && m.mpDig.phase === 'work'), part: S.buildings.some((b) => b.owner === 0 && b.mpT > 40 && b.mpT < 260), off: army().filter((u) => u.task && u.task.plate).length, road: S.bots.filter((u) => !u.dead && u.task && u.task.type === 'haul' && u.task.good === 'titanium').length, mill: S.buildings.some((b) => b.id === o.mill && b.status && /^Working/.test(b.status)) });
    const kiln = getE(o.runs[3]);
    for (let k = 0; k < 400 && !at; k++) {
      if (k % 20 === 0) for (const u of army()) if (u.pl) plateHit(u, 99);
      if (k % 20 === 0 && (L.stock.plate || 0) < 4) bump(L.stock, 'plate', 6);
      tiGo(1); tiStock(0, 20); const q = now();
      if (q.drill && q.part && q.off && q.road) at = 1, was = q;
    }
    const d = [[3, 0], [-3, 0], [0, 3], [0, -3], [4, 2], [-4, 2], [4, -3], [-4, -3], [5, 0], [-5, 0]].map(([a, b]) => applyOrder(0, 'moveBuilding', [kiln.id, kiln.x + a, kiln.y + b])).find((q) => q && q.ok);
    globalThis.SAVE = serializeGame(); const h = [hashState() >>> 0];
    for (let k = 0; k < 24; k++) { tiGo(10); h.push(hashState() >>> 0); }
    return { at, was, moved: !!d, h, save: SAVE, end: [partsRunning(0), plateCount(army())], got: [getE(o.mill).tiGot, getE(o.shop).tiGot] };`);
  check(r.at === 1 && r.moved, 'all of it at one moment, and a building ordered to move', r.was);
  const d = game(); d.SAVE = r.save;
  const q = run(d, `deserializeGame(SAVE); const h = [hashState() >>> 0]; for (let k = 0; k < 24; k++) { tiGo(10); h.push(hashState() >>> 0); } return h;`);
  const first = r.h.findIndex((v, k) => v !== q[k]);
  check(first < 0 && new Set(q).size === q.length, 'loaded in a fresh game it is the same game, and stays so for four minutes', first < 0 ? `${q.length} fingerprints` : `differs from ${first * 10} s on`);
  const back = run(c, 'const a = JSON.parse(SAVE); let bad = 0; for (const v of [-1, "4", 1e12]) { const o2 = JSON.parse(SAVE); o2.buildings.find((b) => b.tiGot !== undefined).tiGot = v; try { deserializeGame(JSON.stringify(o2)); } catch (e) { bad++; } } return bad;');
  check(back === 3, 'a save with nonsense for a factory\'s share is refused', `${back} of 3`);
}

console.log('6. what a Mine has in reach');
{
  const e = game();
  Object.assign(e, { window: e, document: { getElementById: () => null, createElement: () => ({}) }, setInterval: () => 0, setTimeout: () => 0 });
  for (const f of ['workforce', 'insight', 'economy']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8'), e, { filename: f + '.js' });
  const r = run(e, `tiGame(5, 1); globalThis.UI = { menu: {} }; ME = 0; const L = getE(S.players[0].lander), o = {};
    const ore = []; for (let t = 0; t < S.W * S.H; t++) if (S.res[t] === R_ORE) ore.push([t % S.W, Math.floor(t / S.W)]);
    ore.sort((a, b) => dist2(a[0], a[1], L.x, L.y) - dist2(b[0], b[1], L.x, L.y));
    const by = (type, b) => { for (const [i, j] of FEED_NB) { const t = tIdx(b.x + i, b.y + j); if (inMap(b.x + i, b.y + j) && walkable(t) && !S.bAt[t] && !S.res[t] && !S.road[t]) { const q = addBuilding(0, type, b.x + i, b.y + j, true); computeZones(); return q; } } throw new Error('no room beside it'); };
    const m1 = addBuilding(0, 'mine', ...ore.map(([x, y]) => [[x, y + 2], [x, y - 2], [x + 2, y], [x - 2, y]].find(([i, j]) => canPlace(0, 'mine', i, j).ok && FEED_NB.every(([a, b]) => walkable(tIdx(i + a, j + b)) && !S.bAt[tIdx(i + a, j + b)]))).find((q) => q), true), mill = by('platemill', m1), goods = (l) => l.map((q) => q.goods.join('+')).join(',');
    o.none = [goods(feedTargets(m1)), feedersOf(mill).length, goods(feedPreview(0, 'platemill', mill.x, mill.y))];
    const words = (g, b) => { const c = goodWhy(g, b, 0, new Set([g]), 'it'); return c ? c.text : ''; };
    o.short = words('titanium', mill); o.chain = ecChain(ecWork(), 'titanium').join(' <- '); o.made0 = ecWork().gd.titanium.makers.length;
    by('smelter', m1); o.ore = goods(feedTargets(m1)); // (Ore goes on as ever)
    const sp = tiSpots().sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y))[0], sx = Math.floor(sp.x), sy = Math.floor(sp.y);
    for (let j = sy - 7; j <= sy + 7; j++) for (let i = sx - 7; i <= sx + 7; i++) if (inMap(i, j)) S.owner[tIdx(i, j)] = 0;
    tiPut(0, 'outpost', sx, sy, 5); const m2 = tiPut(0, 'mine', sx, sy, 4), mill2 = by('platemill', m2);
    o.some = [goods(feedTargets(m2)), feedersOf(mill2).length]; const D = ecWork(); o.made = [D.gd.titanium.makers.map((b) => b.id === m2.id), D.gd.ore.makers.map((b) => b.id === m1.id)];
    for (let t = 0; t < S.W * S.H; t++) if (S.res[t] === R_ORE && dist2(t % S.W, Math.floor(t / S.W), m1.x, m1.y) < 40) S.amt[t] = 0; m1.stock.ore = 0;
    o.dry = [goods(feedTargets(m1)), ecWork().gd.ore.makers.length]; return o;`);
  check(JSON.stringify(r.none) === '["",0,""]', 'an Ore Mine with no Titanium in reach passes none to the Plate Mill beside it, nor says so when you place one', r.none);
  check(r.ore === 'ore' && r.some[0] === 'titanium' && r.some[1] === 1, 'Ore to a Smelter, and Titanium from a Mine at the deposit, go by conveyor', [r.ore, r.some]);
  check(/you have no Ore Mine beside Titanium/.test(r.short) && /no Ore Mine beside Titanium/.test(r.chain) && r.made0 === 0, 'short of it with only ordinary Mines, you are told to put one beside Titanium', [r.short, r.chain]);
  check(JSON.stringify(r.made) === '[[true],[true]]' && r.dry[0] === 'ore' && r.dry[1] === 1, 'each Mine is counted for what it digs; one whose Ore ran out still for Ore', [r.made, r.dry]);
  // (its Worker sent off for a rival's border over all it could dig; the border gone, it stays flagged for up to two seconds more)
  const w = run(e, `const m = S.buildings.find((b) => b.type === 'mine' && tiReach(b.x, b.y).ts.length), own = (p) => { for (let t = 0; t < S.W * S.H; t++) if (dist2(t % S.W, Math.floor(t / S.W), m.x, m.y) < 50) S.owner[t] = p; };
    const say = () => { const c = makerWhy(m, 0, new Set()); return [c ? c.text : '', !!(c && c.ok)]; }; m.depleted = true; own(1); const shut = say(); own(0); return [shut, say()];`);
  check(/Titanium in reach of your Ore Mine lies inside a rival's border/.test(w[0][0]) && !w[0][1] && /goes back to work in a moment/.test(w[1][0]) && w[1][1], 'a panel says the Titanium lies inside a rival\'s border while it does, and no longer', w);
}

console.log('7. the factories open');
{
  const f = game(), go = (set, code) => run(f, `newGame({ seed: 5, size: 1, shape: 0, players: 2, difficulty: 'normal', humans: ${set}, mode: 'versus', murmur: 'off', caves: false, ${code} }); S.players[1].ai = null; ME = 0; S.time = ADV.at - 1; S.tick = Math.round(S.time * 30); S.msgs = []; tiGo(3); const m = S.msgs.filter((q) => /can be built now/.test(q.text)); return [m.length, m[0] ? m[0].text : ''];`);
  const on = go('[0, 1]', 'advanced: true'), off = go('[0, 1]', '');
  check(on[0] === 1 && /Plate Mill and the Machine Shop/.test(on[1]) && off[0] === 0, 'said once, at 12:00, and only with the switch on', [on, off]);
}

console.log('8. a rival\'s robots pass its Plate on the way to a post');
{
  const c8 = game();
  run(c8, `
    /** A rival (it plans nothing itself here) with 8 Plate in its Command Base and an Outpost toward the foe: n robots on the way there, 'from' tiles out (or in it: 'in'), for s seconds. 'fire': the post is being shot at. 'home': the army is called home. */
    globalThis.scene = (o) => {
      newGame({ seed: 5, size: 1, shape: 0, players: 2, difficulty: 'hard', humans: [], mode: 'versus', murmur: 'off', wildlife: 'off', caves: false, nuke: false, mega: false, advanced: true });
      S.time = ADV.at + 1; S.tick = Math.round(S.time * 30);
      for (const Q of S.players) Q.aiT = 1e9;
      const P = S.players[1], L = getE(P.lander), F = getE(S.players[0].lander), k = 1 / dist(L.x, L.y, F.x, F.y), at = (d) => [Math.round(L.x + (F.x - L.x) * k * d), Math.round(L.y + (F.y - L.y) * k * d)];
      for (const u of S.bots) if (u.owner === 1 && isArmy(u)) u.dead = true;
      const post = tiPut(1, 'outpost', ...at(14), 5);
      L.stock.plate = 8; P.ti = { t: -1, look: S.time, id: 0, site: 0, n: 0, wait: 0, fit: 0 };
      if (o.home) P.homeCall = S.time + 999;
      const w = at(o.from), us = [];
      for (let n = 0; n < o.n; n++) { const u = addBot(1, 'warbot', w[0] + 0.5, w[1] + 0.5); if (o.in) enterBuilding(u, post); else { u.task = { type: 'garrison', bld: post.id }; post.garInc++; } us.push(u); }
      const first = new Map(); let went = new Set(), left = 0;
      tiGo(o.s, () => {
        if (o.fire) post.lastHit = S.time;
        if (S.tick % 30 === 0) aiPlateUp(1);
        for (const u of us) { if (u.task && u.task.plate && !first.has(u.id)) went.add(u.id); if (u.inside && !first.has(u.id)) first.set(u.id, u.pl > 0 ? 1 : 0); }
        if (o.in && !post.garrison.length) left++;
      });
      return { n: us.length, arrived: first.size, plated: [...first.values()].reduce((a, b) => a + b, 0), went: went.size, left, garInc: S.buildings.filter((b) => b.owner === 1 && b.garInc > 0).length, inside: us.filter((u) => u.inside).length, d: Math.round(dist(L.x, L.y, post.x, post.y)) };
    };`);
  const on = (o) => run(c8, `return scene(${JSON.stringify(o)});`);
  const a = on({ n: 6, from: 2, s: 60 });
  check(a.arrived === 6 && a.plated === 6 && a.inside === 6 && a.garInc === 0, 'six new robots, Plate in the Command Base: each is plated by the time it is in a garrison, and no place is kept for one that isn\'t coming', a);
  const far = on({ n: 4, from: 9, s: 40 }), fire = on({ n: 4, from: 2, fire: true, s: 40 }), home = on({ n: 4, from: 2, home: true, s: 40 });
  check(far.went === 0 && far.arrived === 4, 'more than 12 tiles out of the way: they go straight to the post', far);
  check(fire.went === 0 && home.went === 0, 'and so they do while the post is under fire, or the army is called home', [fire, home]);
  const one = on({ n: 1, from: 14, in: true, s: 40 });
  check(one.left === 0, 'the last one in a post stays', one);
}

console.log(fails ? `${fails} FAILED (${Math.round((Date.now() - T0) / 1000)} s)` : `All passed (${Math.round((Date.now() - T0) / 1000)} s).`);
process.exit(fails ? 1 : 0);

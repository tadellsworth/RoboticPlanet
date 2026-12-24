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
// Usage: node tools/titanium-join-test.js
'use strict';
const { game, run } = require('./titanium-colony.js');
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

console.log(fails ? `${fails} FAILED (${Math.round((Date.now() - T0) / 1000)} s)` : `All passed (${Math.round((Date.now() - T0) / 1000)} s).`);
process.exit(fails ? 1 : 0);

#!/usr/bin/env node
// A screen only reads, headless: what a page shows between two steps never changes the game on that device alone.
//
// Every device of a multiplayer game (and a replay) takes the same steps and the same orders. Between them each draws its
// own screen, when it can and as often as it can, and the screen asks the game's own functions: is this Worker free, does
// a gun reach here, what does that Roadworks need, may an Outpost go here. A function that keeps its answer for later, or
// tidies something up as it goes, may do so only while the game itself moves (DANGER.on: dangerMap in js/sim.js). Until
// Dec 23 2026 eleven did it for the screen too, and the games of two people could part.
//
// Two copies of one game, then: the same steps and orders in both. In copy A everything the screens ask is asked between
// the steps, and between one order and the next; in copy B nothing ever is. Their fingerprints (hashState) and the record
// of dangerous ground (S.dng) must stay alike to the end. And the questions by themselves, asked at last in B, must leave S as it was.
//  1. A Versus game with the computer playing, and orders of many sorts in both.
//  2. A Territories game with supply lines, the computer playing.
//  3. The moments where the screen used to settle something: a goal of a co-op scenario met for less than a second; a
//     garrison lost and taken back; a road marked as an Express lane; roads turned one-way beside a junction; an Airfield
//     drawn before it has its runway; a colony that falls while its commander's request is up; an old save's Foundry.
//
// Usage: node tools/screens-read-only-test.js [--js DIR] [--only versus,territories,goals,posts,express,oneway,runway,flag,parts]
//   (about a minute; --js DIR: the js/ in DIR, another version of the game)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const arg = (k, d) => { const a = process.argv.indexOf('--' + k); return a < 0 ? d : process.argv[a + 1]; };
const JS = path.resolve(arg('js', path.join(__dirname, '..', 'js'))), ONLY = (arg('only', '') || '').split(',').filter(Boolean);
const FILES = ['util', 'defs', 'worldmap', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'scenarios', 'landmarks', 'city', 'walker', 'dam', 'territories', 'skies', 'caves', 'hubs'].filter((f) => fs.existsSync(path.join(JS, f + '.js')));
const script = new vm.Script(FILES.map((f) => fs.readFileSync(path.join(JS, f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });

/* What the screens ask, for the person at colony `me` (and of the others, where a panel of theirs asks). Each with who asks it. */
const SCREEN = `
globalThis.askAll = (me, n) => {
  const L = getE(S.players[me].lander), W = S.W, mine = S.buildings.filter((b) => !b.dead && b.owner === me), us = S.bots.filter((u) => !u.dead && u.owner === me);
  const some = (list, k) => list.filter((x, i) => (i + n) % k === 0);
  for (const u of us) if (BOTS[u.type].worker || u.type === 'worker') isIdleWorker(u);                          // the count of free Workers (updateHUD)
  for (const u of us) if (isArmy(u) && !u.grp) postOf(u);                                                      // the Reserve's card (agReserve), a robot's panel
  for (const b of some(S.buildings, 7)) if (!b.dead && b.owner >= 0 && S.players[b.owner]) { underGuns(b); foesAt(b); } // a building's panel
  if (L) gunOver(me, L.x + (n % 9) - 4, L.y + 3);
  for (const b of mine) { if (BDEFS[b.type].roadworks || (n + b.id) % 5 === 0) needsOf(b); if (b.built && limitGood(b) && (n + b.id) % 5 === 0) limitTotal(me, limitGood(b)); } // the shortage check (starveAlertTick, every 2 s), why a maker stands still
  for (const b of S.buildings) if (!b.dead && BDEFS[b.type].airfield) runwayEnds(b);                             // drawing an Airfield
  for (const b of mine) if (BDEFS[b.type].bots) for (const k of ['worker', 'hauler', 'warbot']) foundryParts(b, k); // a Foundry's panel
  for (const u of S.bots) if (!u.dead && u.aboard) ferryAboard(u);                                              // drawing a Troop Car, a carrier's panel
  topPave();                                                                                                   // the note on Express lanes' service path (expressFootLine)
  const net = roadNet(); roadNet(me); for (let t = n % 5; t < W * S.H; t += 5) if (S.road[t]) isJunction(t);     // the Paths overlay, a road's panel
  for (const b of some(mine, 3)) { buildingNets(b); if (L) roadLinked(L, b); }                                   // the count of cut-off sites (cutOffUnplanned)
  if (L) for (const [k, type] of ['depot', 'outpost', 'turret', 'airfield'].entries()) canPlace(me, type, L.x + ((n * 3 + k * 5) % 17) - 8, L.y + ((n * 5 + k * 7) % 15) - 7); // a building held over the map
  for (const g of S.agroups || []) if (g.owner === me && g.ord && g.ord.rq) cmdAskWords(g);                       // a commander's request (refreshAgCards)
  if (S.scen) scenGoals();                                                                                      // the Goal card
  if (S.terr) {                                                                                                 // the territories' names, a mast's panel
    for (const m of some(S.terr.m, 3)) if (L) ttySpot(me, m, L.x, L.y);
    if (S.terr.sup) for (const s of supSides()) supGraph(s);
  }
  layerPlans(me); carsNow(); cityList(); netGroups(); planAll(me); if (n % 4 === 0) { reachMap(me); buildZones(me); } // (kept for the tick: panels of trains, the build menu)
};
// S as text, but for what only screens read (messages, effects, tiles to redraw)
globalThis.stateText = () => JSON.stringify(S, (k, v) => (k === 'msgs' || k === 'fx' || k === 'dirtyTiles' ? undefined : ArrayBuffer.isView(v) ? Array.from(v).join() : v instanceof Map || v instanceof Set ? undefined : v));
globalThis.at = (r0, r1, ok, p = 0) => { const L = getE(S.players[p].lander); for (let r = r0; r < r1; r++) for (let j = L.y - r; j <= L.y + r; j++) for (let i = L.x - r; i <= L.x + r; i++) if (Math.max(Math.abs(i - L.x), Math.abs(j - L.y)) === r && inMap(i, j) && ok(i, j)) return [i, j]; return null; };
globalThis.bare = (i, j) => { const t = tIdx(i, j); return S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t] && !S.road[t] && !S.ramp[t] && S.elev[t] === S.elev[tIdx(getE(S.players[0].lander).x, getE(S.players[0].lander).y)]; };
`;
const mk = () => {
  const c = { console: { log() {}, warn() {}, error() {} }, Math, JSON, Map, Set, WeakMap, WeakSet, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx() {} };
  vm.createContext(c); script.runInContext(c); vm.runInContext(SCREEN, c);
  return c;
};
const A = mk(), B = mk();
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })() ?? null)`, c));
/** The same in both copies; what copy A answers. */
const both = (code) => { const a = run(A, code); run(B, code); return a; };
const print = 'return [hashState() >>> 0, JSON.stringify(S.dng || null)];';
const alike = () => { const a = run(A, print), b = run(B, print); return a[0] !== b[0] ? 'fingerprints' : a[1] !== b[1] ? 'records of dangerous ground' : ''; };

let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + (typeof x === 'string' ? x : JSON.stringify(x)))); if (!ok) fails++; };
const part = (name, f) => { if (ONLY.length && !ONLY.includes(name)) return; const t = Date.now(); try { f(); } catch (e) { check(`${name}: ran`, false, String(e && e.stack || e).slice(0, 500)); } if (process.env.TIMES) console.log(`  (${name}: ${((Date.now() - t) / 1000).toFixed(1)} s)`); };

/** `secs` seconds of play: in A the screen asks after the steps (at odd moments, as a page's frames fall), B never does. `orders`: code run in both now and then, asked around in A. */
function playOn(secs, orders) {
  for (let s = 0; s < secs; s++) {
    run(A, `for (let k = 0; k < 30 && S.winner < 0; k++) { simStep(SIM_STEP); if ((S.tick * 7) % 11 < 3) askAll(S.tick % 3 === 0 ? 1 : 0, S.tick); }`);
    run(B, 'for (let k = 0; k < 30 && S.winner < 0; k++) simStep(SIM_STEP);');
    if (orders && s % 3 === 2) { run(A, `askAll(0, ${s}); ${orders(s, true)}`); run(B, orders(s, false)); }
    const d = alike();
    if (d) return `their ${d} part after ${s + 1} s`;
  }
  return '';
}
/** What the questions by themselves change in S (the fields' names): asked in copy B, at the end, where nothing ever was. */
const changed = () => run(B, `const top = (t) => { const o = JSON.parse(t), r = {}; for (const k in o) r[k] = JSON.stringify(o[k]); return r; }, was = top(stateText()); for (let n = 0; n < 6; n++) { askAll(0, n); askAll(1, n); } const now = top(stateText()); return Object.keys({ ...was, ...now }).filter((k) => was[k] !== now[k]);`);

/* ------------------------------------------------------------------ 1 and 2: whole games */

// Orders for both colonies, a few at a time, picked by a number of their own (not the game's): in A the screen asks between them.
const ORDERS = (s, asks) => `
  let q = ${s * 7919 + 17}; const rnd = () => (q = (q * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, pick = (l) => l[(rnd() * l.length) | 0];
  for (let k = 0; k < 5; k++) {
    const p = k % 2, L = getE(S.players[p].lander); if (!L || S.winner >= 0) continue;
    const mine = S.buildings.filter((b) => !b.dead && b.owner === p), roads = []; for (let t = 0; t < S.W * S.H; t++) if (S.road[t] && wayOwner(t) === p) roads.push(t);
    const b = pick(mine), i = b.x + ((rnd() * 13) | 0) - 6, j = b.y + ((rnd() * 13) | 0) - 6, t = roads.length ? pick(roads) : 0, dir = 2 + ((rnd() * 4) | 0), army = S.bots.filter((u) => !u.dead && u.owner === p && isArmy(u) && rnd() < 0.3).map((u) => u.id);
    const o = pick([['place', [pick(['depot', 'outpost', 'turret', 'smelter', 'roadworks', 'wall']), i, j]], ['paths', [{ add: [tIdx(clamp(i, 1, S.W - 2), clamp(j, 1, S.H - 2))] }]], ['paths', [{ express: roads.filter(() => rnd() < 0.1).map((a) => [a, dir]) }]], ['paths', [{ del: roads.filter(() => rnd() < 0.02) }]],
      ['roadDir', [t % S.W, (t / S.W) | 0, dir]], ['roadDir', [(t % S.W) + 1, (t / S.W) | 0, dir]], ['demolish', [b.type === 'lander' ? 0 : b.id]], ['command', [army, { i, j }]], ['recallAll', []], ['station', [b.id, 2]], ['limit', [b.id, 5]], ['keep', [b.id, 'alloy', 5]], ['trade', []], ['prio', [b.id, 'high']], ['foundryOrder', [b.id, 'worker', 1]]]);
    applyOrder(p, o[0], o[1]);
    ${asks ? 'askAll(p, k);' : ''}
  }`;

part('versus', () => {
  both(`newGame({ shape: 0, size: 1, seed: 4211, players: 2, humans: [], mode: 'versus', difficulty: 'hard', murmur: 'active' });`);
  const why = playOn(+arg('secs', 150), ORDERS), end = run(A, 'return [Math.round(S.time), S.buildings.filter((b) => !b.dead).length, S.bots.filter((u) => !u.dead).length];');
  check(`Versus, the computer playing and orders of 15 sorts: alike to the end (${end[0]} s, ${end[1]} buildings, ${end[2]} robots)`, !why, why);
  const w = changed(); check('  and the questions by themselves change nothing in the game', !w.length, 'they change S.' + w.join(', S.'));
});
part('territories', () => {
  both(`newGame({ shape: 0, size: 1, seed: 77, players: 2, humans: [], mode: 'versus', difficulty: 'hard', murmur: 'off', victory: 'territories', supply: true });`);
  const has = run(A, 'return [!!S.terr, S.terr && S.terr.m.length, !!(S.terr && S.terr.sup)];');
  const why = playOn(+arg('secs', 150) * 0.6 | 0);
  check(`Territories (${has[1]} masts, supply lines): alike to the end`, has[0] && has[2] && !why, why || has);
  const w = changed(); check('  and the questions by themselves change nothing in the game', !w.length, 'they change S.' + w.join(', S.'));
});

/* ------------------------------------------------------------------ 3: the moments */

/** Both copies made ready (`set`), the screen's question in A alone (`ask`), then the orders or events in both (`then`): what each has after, and how they go on. */
function moment(name, label, set, ask, then, secs = 4) {
  part(name, () => {
    const ready = both(set);
    if (!ready || alike()) { check(label, false, ready ? 'the copies differed before' : 'could not be set up'); return; }
    run(A, ask);
    const a = run(A, then), b = run(B, then);
    let why = JSON.stringify(a) !== JSON.stringify(b) ? `with the screen ${JSON.stringify(a)}, without ${JSON.stringify(b)}` : '';
    for (let s = 0; s < secs * 5 && !why; s++) { both('for (let k = 0; k < 6; k++) simStep(SIM_STEP);'); const d = alike(); if (d) why = `their ${d} part ${((s + 1) / 5).toFixed(1)} s later`; }
    check(`${label} ${JSON.stringify(b)}`, !why, why);
  });
}
const plain = (more = '') => `newGame({ shape: 0, size: 1, seed: 11, players: 3, humans: [0, 1, 2], mode: 'versus', difficulty: 'normal', murmur: 'off' }); const L = getE(S.players[0].lander); for (let k = 0; k < 30; k++) simStep(SIM_STEP); ${more}`;

moment('goals', 'A scenario\'s goal met between two of the game\'s looks, and undone: it counts nowhere',
  `newGame({ scen: { id: 'relief' }, humans: [0, 1], difficulty: 'normal' }); for (let k = 0; k < 54; k++) simStep(SIM_STEP);
   const g = () => scenGoals().find((q) => q.key === '0guns'), was = JSON.stringify(S.scen.got); globalThis.up = []; for (let r = 2; r < 12; r++) { const s = at(r, r + 1, (i, j) => canPlace(0, 'turret', i, j).ok); if (s && scenGuns(0) < scenNeed(scenDef().seats[0].goals.find((q) => q.key === 'guns'))) { up.push(addBuilding(0, 'turret', s[0], s[1], true).id); r--; } } return up.length > 0 && was === '{}';`,
  'scenGoals();', 'destroyBuilding(getE(up[up.length - 1]), true); return Object.keys(S.scen.got);');
moment('goals', '  and one still met at the game\'s look counts, and says so, on both',
  `newGame({ scen: { id: 'relief' }, humans: [0, 1], difficulty: 'normal' }); for (let k = 0; k < 54; k++) simStep(SIM_STEP); const need = scenNeed(scenDef().seats[0].goals.find((q) => q.key === 'guns')); for (let r = 2; r < 12; r++) { const s = at(r, r + 1, (i, j) => canPlace(0, 'turret', i, j).ok); if (s && scenGuns(0) < need) { addBuilding(0, 'turret', s[0], s[1], true); r--; } } return scenGuns(0) >= need;`,
  'scenGoals();', `for (let k = 0; k < 60; k++) simStep(SIM_STEP); return [Object.keys(S.scen.got), S.msgs.filter((m) => /Done\\.$/.test(m.text || m.t || '')).length];`);

moment('posts', 'Robots stationed at an Outpost that is lost and taken back: they belong there again, or not, alike',
  plain(`const s = at(5, 12, (i, j) => canPlace(0, 'outpost', i, j).ok); if (!s) return 0; const O = addBuilding(0, 'outpost', s[0], s[1], true); computeTerritory(); globalThis.OP = O.id; globalThis.US = [];
   for (let k = 0; k < 4; k++) { const u = addBot(0, 'warbot', L.x + 2, L.y + 2); u.post = O.id; enterBuilding(u, L); US.push(u.id); } simStep(SIM_STEP); captureBuilding(O, 1); for (let k = 0; k < 4; k++) simStep(SIM_STEP); return US.every((id) => getE(id) && !getE(id).dead);`),
  'for (const id of US) postOf(getE(id));', 'const was = US.map((id) => getE(id).post === OP); captureBuilding(getE(OP), 0); return [was, postedAt(getE(OP))];', 12);

moment('express', 'A road marked as an Express lane just after the screen asked what the Roadworks needs: its Alloy sets off at the same moment on both',
  plain(`const M = getE(S.players[1].lander), s = at(3, 10, (i, j) => canPlace(1, 'roadworks', i, j).ok, 1); if (!s) return 0; const R = addBuilding(1, 'roadworks', s[0], s[1], true); globalThis.RW = R.id; M.stock.alloy = 60; R.stock.asphalt = 3; for (const t of roadRouteTo(1, R) || []) setRoad(t % S.W, (t / S.W) | 0, true, 1);
   for (let k = 0; k < 3; k++) { const u = addBot(1, 'hauler', M.x, M.y); u.bat = 100; } globalThis.RD = []; for (let t = 0; t < S.W * S.H; t++) if (S.road[t] && wayOwner(t) === 1 && !S.bAt[t]) RD.push(t); while (S.tick % 32 !== 1) { simStep(SIM_STEP); R.stock.asphalt = 3; } return RD.length > 1;`),
  'needsOf(getE(RW));', `applyOrder(1, 'paths', [{ express: RD.map((t) => [t, 2]) }]); for (const t of RD) if (S.paveMark[t] !== 2) { setRoadDir(t % S.W, (t / S.W) | 0, 2); setPaveMark(1, t % S.W, (t / S.W) | 0, true, 3); } for (let k = 0; k < 12; k++) simStep(SIM_STEP); return [RD.filter((t) => S.paveMark[t] === 2).length > 0, getE(RW).inc.alloy || 0];`);

moment('oneway', 'Two roads side by side turned one-way after the screen showed the junctions: no junction there on both',
  plain(`let q = null; q = at(4, 14, (i, j) => { for (let b = 0; b < 4; b++) for (let a = 0; a < 2; a++) if (!inMap(i + a, j + b) || !bare(i + a, j + b)) return false; return true; }); if (!q) return 0; for (let b = 0; b < 4; b++) for (let a = 0; a < 2; a++) setRoad(q[0] + a, q[1] + b, true, 0); globalThis.Q = q; return true;`),
  'isJunction(tIdx(Q[0], Q[1] + 1));', `for (let b = 0; b < 4; b++) { applyOrder(0, 'roadDir', [Q[0], Q[1] + b, 3]); applyOrder(0, 'roadDir', [Q[0] + 1, Q[1] + b, 5]); } DANGER.on = true; const r = [1, 2].map((b) => isJunction(tIdx(Q[0], Q[1] + b))); DANGER.on = false; return r;`);

moment('runway', 'An Airfield drawn before the game gave it a runway: what may be built beside it is the same on both',
  plain(`let d = null; const s = at(4, 14, (i, j) => bare(i, j) && S.owner[tIdx(i, j)] === 0 && (d = runwayDir(0, i, j))); if (!s) return 0; const F = addBuilding(0, 'airfield', s[0], s[1], true); globalThis.AF = [F.id, d]; return !F.rwy;`),
  'runwayEnds(getE(AF[0]));', `const F = getE(AF[0]), r = applyOrder(0, 'place', ['depot', F.x + AF[1].dx * 2, F.y + AF[1].dy * 2]); return [!!(r && r.ok)];`);
moment('runway', '  and one put out ready-made as a mission starts has it from the start',
  `newGame({ shape: 0, size: 1, seed: 11, players: 2, humans: [0], mode: 'versus', difficulty: 'normal', murmur: 'off', setup() { const L = getE(S.players[0].lander); globalThis.PB = preBuild(0, 'airfield', L.x, L.y, {}); if (PB) delete PB.rwy; } }); return !!PB;`,
  'runwayEnds(PB);', 'return [!!PB.rwy];');

moment('flag', 'A colony that surrenders while its commander asks for more: the next robot\'s number is the same on both',
  plain(`const ids = []; for (let k = 0; k < 4; k++) ids.push(addBot(0, 'warbot', L.x + 2, L.y + 2).id); const E = getE(S.players[1].lander), id = applyOrder(0, 'cmdSet', [0, ids, 'push', [[E.x, E.y]], E.id, 1]), g = agById(id); if (!g) return 0;
   while (S.tick % 10 !== 8) simStep(SIM_STEP); globalThis.G = g; g.ord.rq = { id: S.tick, k: 'more', n: 3, a: 4, b: 9, t: S.time }; delete g.ord.m; applyOrder(0, 'surrender', []); return S.winner < 0 && S.agroups.includes(g);`),
  'cmdAskWords(G);', 'return [S.nextId, S.rallies.length];');

moment('parts', 'An older save\'s Foundry, its parts not yet put down to a kind of robot, looked at: they go to the same robot on both',
  plain(`const s = at(3, 12, (i, j) => canPlace(0, 'foundry', i, j).ok); if (!s) return 0; const F = addBuilding(0, 'foundry', s[0], s[1], true); F.orders = { worker: 1 }; F.parts = 1; delete F.partsBy; globalThis.FO = F.id; return nextBotKind(F) === 'worker';`),
  `foundryParts(getE(FO), 'worker');`, `const F = getE(FO); F.orders = { hauler: 1 }; DANGER.on = true; const r = ['worker', 'hauler'].map((k) => foundryParts(F, k)); DANGER.on = false; return r;`, 1);

console.log(fails ? `\nscreens only read: ${fails} FAILED` : '\nscreens only read: all passed');
process.exit(fails ? 1 : 0);

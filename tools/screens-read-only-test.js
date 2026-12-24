#!/usr/bin/env node
// A screen only reads, headless: what a page shows between two steps never changes the game on that device alone.
//
// Every device of a multiplayer game (and a replay) takes the same steps and the same orders. Between them each draws its
// own screen, when it can and as often as it can, and the screen asks the game's own functions: is this Worker free, does
// a gun reach here, what does that Roadworks need, may an Outpost go here. A function that keeps its answer for later, or
// tidies something up as it goes, may do so only while the game itself moves (DANGER.on: dangerMap in js/sim.js). Until
// Dec 23 2026 a dozen did it for the screen too, and the games of two people could part.
//
// Two copies of one game, then: the same steps and orders in both. In copy A everything the screens ask is asked between
// the steps, and between one order and the next; in copy B nothing ever is. Their fingerprints (hashState) and the record
// of dangerous ground (S.dng) must stay alike to the end. And the questions by themselves, asked at last in B, must leave S as it was.
//  1. A Versus game with the computer playing, and orders of many sorts in both.
//  2. A Territories game with supply lines, the computer playing; a map with caves, where both link them by rail (cave hubs);
//     two people's armies under commanders; the ocean floor's domes; a Contingency battle between two people.
//  3. The moments where the screen used to settle something: a goal of a co-op scenario met for less than a second; a
//     garrison lost and taken back; a road marked as an Express lane; roads turned one-way beside a junction; an Airfield
//     drawn before it has its runway; a colony that falls while its commander's request is up; an old save's Foundry; a
//     blast ring just clear as the nuclear warning is drawn; two orders in one turn, the second about what the first
//     changed, with a look between turns. And that every answer kept for a tick is on the list the screen has its own of
//     (TICK_KEPT), that a panel says at every moment when an enemy gun covers its building, and that a new game that
//     fails lets go of the switch.
//
// Usage: node tools/screens-read-only-test.js [--js DIR] [--only versus,territories,caves,armies,ocean,battle,goals,posts,express,oneway,runway,flag,parts,evac,turn,kept,gunline,throws]
//   (a few minutes; --js DIR: the js/ in DIR, another version of the game)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const arg = (k, d) => { const a = process.argv.indexOf('--' + k); return a < 0 ? d : process.argv[a + 1]; };
const JS = path.resolve(arg('js', path.join(__dirname, '..', 'js'))), ONLY = (arg('only', '') || '').split(',').filter(Boolean);
const FILES = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'scenarios', 'landmarks', 'city', 'walker', 'dam', 'territories', 'skies', 'caves', 'hubs', 'contingency-orders', 'contingency', 'contingency-battle', 'contingency-units', 'insight'].filter((f) => fs.existsSync(path.join(JS, f + '.js')));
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
  const net = roadNet(), N = W * mapRows(); roadNet(me); for (let t = n % 5; t < N; t += 5) if (S.road[t]) isJunction(t); // the Paths overlay, a road's panel
  for (const b of some(mine, 3)) { buildingNets(b); if (L) roadLinked(L, b); }                                   // the count of cut-off sites (cutOffUnplanned)
  if (L) for (const [k, type] of ['depot', 'outpost', 'turret', 'airfield'].entries()) canPlace(me, type, L.x + ((n * 3 + k * 5) % 17) - 8, L.y + ((n * 5 + k * 7) % 15) - 7); // a building held over the map
  for (const g of S.agroups || []) if (g.owner === me && g.ord && g.ord.rq) cmdAskWords(g);                       // a commander's request (refreshAgCards)
  for (const b of some(mine, 4)) if (b.built) { ME = me; whyNow(b); whyIdle(b); whyShort(b); ME = 0; }             // why a maker stands still, the box on its panel (refreshWhy)
  evacZones(me); for (const m of nukesThreatening(me)) evacuating(me, m);                                       // the nuclear warning's card
  for (const u of us) if (BOTS[u.type].troop) carrierArmy(u);                                                   // a Troop Carrier's panel, Fill with warbots
  if (L) { rallySources(me, L.x + (n % 11) - 5, L.y + 4); const foe = S.buildings[n % S.buildings.length]; if (foe && !foe.dead && foes(me, foe.owner)) attackSources(me, foe); } // a flag or a target held over the map
  for (const T of S.tunnels || []) for (const t of [T.p[0], T.p[T.p.length - 1]]) { tunAt(t); tunAt(t, me); tunOpen(T); tunRail(T); boreResumable(me, t); } // tunnels, a portal's panel
  if (S.ug) askCaves(me, n);
  if (L && (S.agroups || []).length) askArmies(me, n);
  if (S.ocean) { for (const b of some(S.buildings, 3)) if (!b.dead) { seaHold(b); seaOver(b); seaPend(b); if (b.gl) { seaMendCost(b); seaFlooded(b); seaFoeIn(b); } } if (L) for (const [k, type] of ['pdome', 'smelter'].entries()) canPlace(me, type, L.x + ((n * 3 + k) % 21) - 10, L.y + ((n * 5 + k) % 21) - 10); } // a dome's glass drawn, its panel, a flooded factory's (js/ocean-ui.js)
  if (S.contingency && typeof contUnitOf === 'function') for (const k of CONT_UNIT_KEYS) { botBanned(me, k); contUnitWhy(me, k); const u = contUnitLive(me, k); if (u) contUnitBand(u); contSpSee(me); } // a callsign's own unit: its button, its block on a Foundry's panel, its own panel
  if (S.scen) scenGoals();                                                                                      // the Goal card
  if (S.terr) {                                                                                                 // the territories' names, a mast's panel
    for (const m of some(S.terr.m, 3)) if (L) ttySpot(me, m, L.x, L.y);
    for (const m of some(S.terr.m, 3)) { ttyPostOf(me, m); ttyFoeAt(me, m); if (m.o === me) { const t = ttyPostSpot(me, m); if (t >= 0) { ttyPost(me, t); ttyOversea(me, t); canPlace(me, 'outpost', t % W, (t / W) | 0); } } } // Build an Outpost here (refreshTerrPost), its ring
    if (S.terr.sup) for (const s of supSides()) supGraph(s);
  }
  layerPlans(me); carsNow(); cityList(); netGroups(); planAll(me); if (n % 4 === 0) { reachMap(me); buildZones(me); } // (kept for the tick: panels of trains, the build menu)
};
// The caves' view, a cave's panel, a rail link being chosen and built, a Tunneler's course (js/caves-ui.js, js/hubs-ui.js, js/tunnel.js)
globalThis.askCaves = (me, n) => {
  const L = getE(S.players[me].lander), W = S.W, C = S.ug.c[n % S.ug.c.length], t = (C.y + S.ug.k) * W + C.x, sts = S.buildings.filter((b) => hubStationOf(me, b) && b.built), from = L ? tIdx(L.x, L.y) : -1;
  ugPatch(C); ugTiles(C); ugKnows(me, C); ugHolds(me, C); ugHides(me, t); ugCaveAt(t); ugNatAt(t); hubMakers(me, C);
  for (const b of sts) { railComps(b); hubLevel(tIdx(b.x, b.y)); } hubsOf(me);
  for (const u of S.bots) if (!u.dead && u.owner === me && BOTS[u.type].tunneler && L) { hubOfBot(u); boreWhy(me, u, [tIdx(L.x + 3, L.y + 3), t - S.ug.k * W, t]); }
  for (const type of ['mine', 'depot', 'station']) canPlace(me, type, C.x + (n % 5) - 2, C.y + S.ug.k + (n % 3) - 1);
  if (n % 3 === 0 && L) { const st = sts.length ? sts[n % sts.length] : null; hubEnd(me, from, true); hubPlan(me, st ? tIdx(st.x, st.y) : from + 3 * W + 3, t); if (st) hubPlan(me, tIdx(st.x, st.y), from + 3 * W + 3); }
};
// The armies' cards, their orders drawn on the map, and an order being given: a line or a front under the mouse, the way a push would take, worked out over many frames (js/armies.js, js/warmap.js wmPlan)
globalThis.PUSH = [null, null];
globalThis.askArmies = (me, n) => {
  const L = getE(S.players[me].lander), F = getE(S.players[1 - me].lander), gs = agList(me), cx = clamp((L.x + F.x) / 2 + (n % 9) - 4, 6, S.W - 7) | 0, cy = clamp((L.y + F.y) / 2 + (n % 7) - 3, 6, S.H - 7) | 0, g = gs.length ? gs[n % gs.length] : null;
  for (const q of gs) { cmdMiddle(agMembers(q)); agHomeXY(q); if (cmdOn(q)) { cmdMates(q, true); cmdGunMore(q.ord); } }
  if (n % 2) cmdFit(me, [[cx - 5, cy], [cx + 5, cy + (n % 5) - 2]], 8, n % 4 > 1 ? 'adv' : 'line', g ? g.id : 0); else cmdFrontAt(me, n % 4 ? cx : L.x + (n % 9) - 4, n % 4 ? cy : L.y + (n % 7) - 3, 8, g ? g.id : 0);
  cmdWays();
  if (g && !PUSH[me]) { const us = agMembers(g).filter((u) => !u.grpNew && !BOTS[u.type].gunship); if (us.length) PUSH[me] = cmdPushSteps({ id: g.id, owner: me, ord: { k: 'cmd', goal: 'push', pts: [[F.x, F.y]], tb: n % 2 ? F.id : 0, st: n % 3, ph: '' } }, us, g.flag ? agOnFlag(us, { id: g.flag }) : us.filter(agFree)); }
  if (PUSH[me] && PUSH[me].next().done) PUSH[me] = null;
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

// Caves under the map, both colonies with a Tunneler, goods and caves they know: links by rail ordered, called off, a bore, a Survey, mines and stations down there, a Troop Carrier filled and emptied.
const CAVE_ORDERS = (s, asks) => `{
  let q = ${s * 6151 + 5}; const rnd = () => (q = (q * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, pick = (l) => l[(rnd() * l.length) | 0], W = S.W;
  for (let k = 0; k < 4; k++) {
    const p = k % 2, L = getE(S.players[p].lander); if (!L || S.winner >= 0) continue;
    if (${s} % 30 === 2) { const G = { fuel: 300, cement: 500, alloy: 300, chip: 60 }; for (const g in G) L.stock[g] = Math.max(L.stock[g] || 0, G[g]); }
    const known = S.ug.c.filter((c) => ugKnows(p, c) > 0), C = pick(known), mid = (C.y + S.ug.k) * W + C.x, sts = S.buildings.filter((b) => hubStationOf(p, b)), st = sts.length && rnd() < 0.5 ? pick(sts) : null, T = S.bots.find((u) => !u.dead && u.owner === p && u.type === 'tunneler'), car = S.bots.find((u) => !u.dead && u.owner === p && BOTS[u.type].troop);
    const spot = ugTiles(C)[(rnd() * ugTiles(C).length) | 0], mine = (S.hubs || []).filter((h) => h.o === p), e = pick(S.tunnels && S.tunnels.length ? S.tunnels : [{ p: [0] }]).p[0];
    const link = [st ? tIdx(st.x, st.y) : tIdx(L.x + 3, L.y + 3), mid], busy = ${s} > 6 && rnd() < 0.9; // (its Tunneler is mostly left to what it digs)
    const o = pick([['hubLink', mine.length > 2 ? [0, 0] : link], ['hubLink', mine.length > 1 ? [0, 0] : link], ['place', [pick(['mine', 'depot', 'station', 'turret']), spot % W, (spot / W) | 0]], ['survey', [T && !busy ? T.id : 0]], ['bore', [T && !busy ? T.id : 0, [e]]], ['tcArmy', [car ? car.id : 0]], ['tcOut', [car ? car.id : 0]], ...(rnd() < 0.15 && mine.length ? [['hubOff', [mine[0].id]]] : [])]);
    applyOrder(p, o[0], o[1]);
    ${asks ? 'askAll(p, k * 3);' : ''}
  } }
  ${ORDERS(s, asks)}`;
part('caves', () => {
  both(`newGame({ shape: 0, size: 2, seed: 11, rich: 2, players: 2, humans: [], mode: 'versus', difficulty: 'hard', murmur: 'off', caves: true });
    for (const p of [0, 1]) { const L = getE(S.players[p].lander); Object.assign(L.stock, { fuel: 300, cement: 700, alloy: 400, chip: 80, fiber: 200, stone: 60 }); addBot(p, 'tunneler', L.x + 1, L.y + 2); addBot(p, 'carrier', L.x + 2, L.y + 2); for (let k = 0; k < 6; k++) addBot(p, k < 4 ? 'worker' : 'warbot', L.x + 1, L.y + 2);
      for (const c of S.ug.c.slice().sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y)).slice(0, 4)) c.kn[p] = Math.max(c.kn[p], 2); }`);
  const why = playOn(+arg('secs', 150) * 2, CAVE_ORDERS), end = run(A, 'return [Math.round(S.time), S.ug.c.length, S.ug.c.filter((c) => c.op).length, (S.tunnels || []).filter((T) => !T.nat && T.op).length, S.buildings.filter((b) => !b.dead && b.type === "station").length, S.players.reduce((n, P) => n + (P.stats.hubs || 0), 0)];');
  check(`Caves under the map, links by rail ordered by both: alike to the end (${end[0]} s; ${end[2]} of ${end[1]} caves open, ${end[3]} tunnels, ${end[4]} Rail Stations, ${end[5]} links built)`, !why && end[3] > 0, why || end);
  const w = changed(); check('  and the questions by themselves change nothing in the game', !w.length, 'they change S.' + w.join(', S.'));
});
// Two people's armies with commanders between their bases: lines held and pushed to, fronts, attacks, raids, requests answered, armies disbanded and joined.
const ARMY_ORDERS = (s, asks) => `{
  let q = ${s * 4649 + 11}; const rnd = () => (q = (q * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, pick = (l) => l[(rnd() * l.length) | 0], C = [0, 1].map((p) => getE(S.players[p].lander));
  for (let k = 0; k < 4; k++) {
    const p = k % 2, L = C[p], F = C[1 - p]; if (!L || !F || S.winner >= 0) continue;
    if (${s} % 30 === 2) for (let n = 0; n < 5; n++) addBot(p, n ? 'warbot' : 'railgunner', L.x + 2, L.y + 2);
    const gs = agList(p), g = gs.length ? pick(gs) : null, f = 0.35 + rnd() * 0.3, x = clamp(L.x + (F.x - L.x) * f + rnd() * 12 - 6, 3, S.W - 4) | 0, y = clamp(L.y + (F.y - L.y) * f + rnd() * 8 - 4, 3, S.H - 4) | 0, line = [[clamp(x - 6, 2, S.W - 3), y], [clamp(x + 6, 2, S.W - 3), clamp(y + ((rnd() * 6) | 0) - 3, 2, S.H - 3)]], to = pick(S.buildings.filter((b) => !b.dead && b.owner === 1 - p));
    const ids = S.bots.filter((u) => !u.dead && u.owner === p && isArmy(u) && !u.grp && rnd() < 0.7).map((u) => u.id), gid = g && (gs.length > 2 || rnd() < 0.5) ? g.id : 0, set = (goal, pts, tb) => ['cmdSet', [gid, gid ? [] : ids, goal, pts, tb || 0, (rnd() * 3) | 0]];
    const o = pick([set('line', line), set('line', line), set('adv', line), set('adv', line), set('front', [[x, y]]), set('front', [[x, y]]), set('push', [[to.x, to.y]], to.id), set('harass', [[to.x, to.y]], to.id), ['cmdStyle', [g ? g.id : 0, (rnd() * 3) | 0]], ['cmdSend', [g ? g.id : 0, g && g.ord.rq ? g.ord.rq.id : 0]], ['agOrder', [g ? g.id : 0, 'defend', [[x, y]], 6]], ...(rnd() < 0.2 ? [['agDisband', [g ? g.id : 0]]] : [])]);
    const r = applyOrder(p, o[0], o[1]); if (o[0] === 'cmdSet' && typeof r === 'number') (globalThis.TOOK = globalThis.TOOK || {})[o[1][2]] = 1;
    ${asks ? 'askAll(p, k * 5 + ' + s + ');' : ''}
  } }`;
part('armies', () => {
  both(`newGame({ shape: 0, size: 1, seed: 311, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', upgrades: 'off' });
    for (const p of [0, 1]) { const L = getE(S.players[p].lander), F = getE(S.players[1 - p].lander); Object.assign(L.stock, { ammo: 200, alloy: 200, fuel: 100 }); for (let k = 0; k < 26; k++) addBot(p, k % 6 === 5 ? 'railgunner' : k % 6 === 4 ? 'bulwark' : 'warbot', L.x + Math.sign(F.x - L.x) * 3, L.y + Math.sign(F.y - L.y) * 3); }`);
  const why = playOn(+arg('secs', 150), ARMY_ORDERS), end = run(A, 'return [Math.round(S.time), Object.keys(globalThis.TOOK || {}).sort().join(), S.agroups.length, S.bots.filter((u) => !u.dead && isArmy(u)).length, S.agroups.filter((g) => cmdOn(g) && g.ord.ln).length];');
  check(`Two people's armies under commanders (${end[1]}): alike to the end (${end[0]} s, ${end[2]} armies, ${end[4]} on a line, ${end[3]} robots)`, !why && ['adv', 'front', 'harass', 'line', 'push'].every((g) => end[1].includes(g)), why || end);
  const w = changed(); check('  and the questions by themselves change nothing in the game', !w.length, 'they change S.' + w.join(', S.'));
});
// The ocean floor (a map still hidden): domes and a factory under each, armies who break the glass; mended, raised again, the flooded factories mended, one taken down.
const SEA_ORDERS = (s, asks) => `{
  let q = ${s * 3571 + 23}; const rnd = () => (q = (q * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, pick = (l) => l[(rnd() * l.length) | 0];
  for (let k = 0; k < 4; k++) {
    const p = k % 2, L = getE(S.players[p].lander); if (!L || S.winner >= 0) continue;
    if (${s} % 15 === 2) { Object.assign(L.stock, { stone: 120, cement: 120, alloy: 60 }); for (let n = 0; n < 4; n++) addBot(p, 'warbot', L.x + 1, L.y + 2); }
    const G = S.buildings.filter((b) => !b.dead && b.gl), mine = G.filter((b) => b.owner === p), foe = G.filter((b) => b.owner !== p), d = mine.length ? pick(mine) : L, e = foe.length ? pick(foe) : L, sunk = S.buildings.filter((b) => !b.dead && b.sunk && b.owner === p), army = S.bots.filter((u) => !u.dead && u.owner === p && isArmy(u) && rnd() < 0.6).map((u) => u.id), i = d.x + ((rnd() * 9) | 0) - 4, j = d.y + ((rnd() * 9) | 0) - 4;
    const o = pick([['command', [army, { i: e.x, j: e.y }]], ['command', [army, { i: e.x, j: e.y }]], ['command', [army, { i, j }]], ['seaGlass', [d.id, false]], ['seaGlass', [d.id, true]], ['seaMendAll', [d.id]], ['repair', [sunk.length ? sunk[0].id : d.id]], ['place', [pick(['smelter', 'kiln', 'depot']), i, j]], ['place', ['pdome', L.x + ((rnd() * 25) | 0) - 12, L.y + ((rnd() * 25) | 0) - 12]], ...(rnd() < 0.1 && d !== L ? [['demolish', [d.id]]] : [])]);
    applyOrder(p, o[0], o[1]);
    ${asks ? 'askAll(p, k + ' + s + ');' : ''}
    globalThis.SEEN = globalThis.SEEN || {}; if (S.buildings.some((b) => !b.dead && b.sunk)) SEEN.flood = 1; if (G.some((b) => !b.gl.up)) SEEN.broken = 1; if (SEEN.broken && G.length && G.every((b) => b.gl.up)) SEEN.whole = 1;
  } }`;
part('ocean', () => {
  const has = both(`const k = SHAPE_PRESETS.findIndex((s) => s.ocean); if (k < 0) return 'no such map'; newGame({ shape: k, seed: 11, size: 1, rich: 2, mode: 'versus', players: 2, victory: 'capture', difficulty: 'normal', upgrades: 'full', humans: [0, 1] });
    for (const p of [0, 1]) { const L = getE(S.players[p].lander), F = getE(S.players[1 - p].lander); L.stock.stone = 200; const put = (type, ok) => { let b = -1, bd = Infinity; for (let t = 0; t < S.W * S.H; t++) { const d = dist2(t % S.W, (t / S.W) | 0, L.x, L.y); if (d < bd && ok(t) && canPlace(p, type, t % S.W, (t / S.W) | 0, true).ok) { bd = d; b = t; } } return b < 0 ? null : addBuilding(p, type, b % S.W, (b / S.W) | 0, true); };
      const D = put('pdome', () => true); if (!D) return 'no dome'; if (!D.gl) seaUp(D); if (!put('smelter', (t) => seaDome(t) === D) || !put('kiln', (t) => seaDome(t) === L)) return 'no factory';
      const t = nearestTile(tIdx(D.x, D.y), (u) => walkable(u) && !S.bAt[u] && !seaDome(u)); for (let k = 0; k < 14; k++) addBot(1 - p, 'warbot', (t % S.W) + 0.2 + (k % 4) * 0.2, ((t / S.W) | 0) + 0.2 + ((k / 4) | 0) * 0.2); } return '';`);
  if (has) { check('The ocean floor: set up', false, has); return; }
  const why = playOn(+arg('secs', 150), SEA_ORDERS), end = run(A, 'return [Math.round(S.time), S.buildings.filter((b) => !b.dead && b.gl).length, Object.keys(globalThis.SEEN || {}).join()];');
  check(`The ocean floor, domes broken, flooded and mended: alike to the end (${end[0]} s, ${end[1]} domes; seen: ${end[2]})`, !why && end[2].includes('flood') && end[2].includes('broken'), why || end);
  const w = changed(); check('  and the questions by themselves change nothing in the game', !w.length, 'they change S.' + w.join(', S.'));
});
part('battle', () => {
  if (!fs.existsSync(path.join(JS, 'contingency-units.js'))) return;
  both(`const run = contNewRun({ seed: 11, callsign: 1, difficulty: 'hard' }), t = CONT_MAP.ix.redwash, side = run.sides.findIndex((s) => s.cs === 3); run.groups = [{ id: 1, side: 0, at: t, stars: 2, xp: 0 }, { id: 2, side, at: t, stars: 2, xp: 0 }]; Object.assign(run.t[t], { owner: side, fort: 1, murmur: 0, res: null });
    newGame({ ...contBattleOptions(run, contNewBattle(run, t, 'assault', [0, side], side, { 0: [1], [side]: [2] }, {}), 2) }); for (const P of S.players) P.ai = !P.absent;
    for (const p of [0, 1]) { const L = getE(S.players[p].lander); addBot(p, contUnitOf(p), L.x + 1, L.y + 2); for (let k = 0; k < 5; k++) addBot(p, 'warbot', L.x + 2, L.y + 2); }`);
  const why = playOn(+arg('secs', 150) * 0.6 | 0, ORDERS), end = run(A, 'return [Math.round(S.time), S.bots.filter((u) => !u.dead && BOTS[u.type].special).length, S.bots.length];');
  check(`A Contingency battle between two people, each with its callsign's own unit: alike to the end (${end[0]} s, ${end[2]} robots)`, !why, why);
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

moment('evac', 'A blast ring cleared of robots, its time just up as the nuclear warning\'s card is drawn: the list is put right by the game alone',
  plain('S.evac = { 0: [{ x: L.x, y: L.y, r: 5, until: S.time - 0.01 }] }; return true;'),
  'evacZones(0); evacuating(0, { x1: L0().x, y1: L0().y });'.replace(/L0\(\)/g, 'getE(S.players[0].lander)'), 'return S.evac[0].length;', 1);

moment('turn', 'Two orders in one turn, an Outpost on an island demolished and a Depot placed on its ground, after the screen looked for a place there: allowed or not, alike',
  plain(`const q = at(10, 24, (i, j) => { for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) if (!inMap(i + a, j + b) || S.bAt[tIdx(i + a, j + b)] || S.road[tIdx(i + a, j + b)]) return false; return true; }); if (!q) return 0;
   for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) { const t = tIdx(q[0] + a, q[1] + b); S.terrain[t] = Math.max(Math.abs(a), Math.abs(b)) === 4 ? T_WATER : T_GROUND; S.elev[t] = S.ramp[t] = S.res[t] = 0; } terrainChanged(); computeZones();
   const O = addBuilding(0, 'outpost', q[0] - 2, q[1] - 2, true); for (let a = -2; a <= 2; a++) setRoad(q[0] + a, q[1], true, 0); computeTerritory(); globalThis.TT = [O.id, q[0] + 1, q[1] + 1]; const ok = canPlace(0, 'depot', TT[1], TT[2]).ok; simStep(SIM_STEP); return ok;`),
  "canPlace(0, 'depot', TT[1], TT[2]);", "applyOrder(0, 'demolish', [TT[0]]); const r = applyOrder(0, 'place', ['depot', TT[1], TT[2]]); return [!!(r && r.ok), S.buildings.length];");
part('kept', () => {
  // Every answer kept for a tick is on the list of those the screen has its own of (TICK_KEPT): RS, the trains' step, and _xm, kept a second, look after themselves.
  const names = new Set(), src = FILES.map((f) => fs.readFileSync(path.join(JS, f + '.js'), 'utf8')).join('\n');
  const own = (n) => new RegExp(`^(let|const) (.*, )?${n.replace('$', '\\$')} = `, 'm').test(src);
  for (const m of src.matchAll(/(?<![\w.$])([\w$]+)(?:\.\w+)? [!=]== S\.tick\b/g)) if (own(m[1])) names.add(m[1]);
  for (const m of src.matchAll(/const key = S\.tick \+[^\n]*\n[^\n]*?(?<![\w.$])([\w$]+)\.key !== key/g)) if (own(m[1])) names.add(m[1]);
  const listed = run(A, 'return typeof TICK_KEPT === "undefined" ? "" : TICK_KEPT.map((k) => k[1].toString()).join("\\n");'), out = [...names].filter((n) => n !== 'RS' && !new RegExp(`(^|[^\\w$])${n.replace('$', '\\$')} = `).test(listed));
  check(`The ${names.size} answers kept for one tick are the game's own, not the screen's`, names.size > 20 && !out.length, 'not on the list: ' + out.join(', '));
});

// Where nothing is out of step but the screen itself, or the switch: a building's panel under an enemy gun, and a game that can't be laid out.
part('gunline', () => {
  if (!fs.existsSync(path.join(JS, 'insight.js'))) return;
  const ready = both(plain(`let f = null, g = null; { const s = at(4, 16, (i, j) => canPlace(0, 'smelter', i, j).ok); if (!s) return 0; f = addBuilding(0, 'smelter', s[0], s[1], true); }
    for (let r = 2; r < 5 && !g; r++) for (let j = -r; j <= r && !g; j++) for (let i = -r; i <= r && !g; i++) { const x = f.x + i, y = f.y + j; if (inMap(x, y) && !S.bAt[tIdx(x, y)] && S.terrain[tIdx(x, y)] === T_GROUND) g = addBuilding(1, 'turret', x, y, true); }
    globalThis.GL = [f.id, g.id]; return !!g;`));
  const step = `const [f, g] = GL.map(getE); f.armor = g.armor = 99; g.stock.crystal = 9; simStep(SIM_STEP); f.unlinked = f.working = f.cut = false; for (const o in BDEFS.smelter.out) f.stock[o] = 20; f.status = 'Output full';`;
  const said = run(A, `const o = {}; for (let k = 0; k < 150; k++) { ${step} const w = whyNow(f); if (k >= 15) { const t = w ? w.text : 'nothing'; o[t] = (o[t] || 0) + 1; } } return o;`);
  run(B, `for (let k = 0; k < 150; k++) { ${step} }`);
  const l = Object.keys(said);
  check('A full Smelter under an enemy gun: its panel says so at every step of 5 s', ready && l.length === 1 && /covers it/.test(l[0]), said);
  check('  and the two games are still alike', !alike(), alike());
});
part('throws', () => {
  const r = both(`let threw = false; try { newGame({ shape: 0, size: 1, seed: 11, players: 2, humans: [0], mode: 'versus', murmur: 'off', setup() { throw new Error('no such mission'); } }); } catch (e) { threw = true; } const a = DANGER.on; ${plain('').replace('const L', 'const L1')} return [threw, a, DANGER.on];`);
  check('A new game that fails half way lets go of the switch, so a screen after it only reads', r[0] && !r[1] && !r[2], r);
});

console.log(fails ? `\nscreens only read: ${fails} FAILED` : '\nscreens only read: all passed');
process.exit(fails ? 1 : 0);

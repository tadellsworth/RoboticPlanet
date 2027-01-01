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
//  1. A Versus game with the computer playing, and orders of many sorts in both; and again (and the caves of 2) with one device that
//     keeps coming back into it, from the save it is sent.
//  2. A Territories game with supply lines, the computer playing; a map with caves, where both link them by rail (cave hubs);
//     the Underway (js/deep.js), one digging down to it, both with a base, a road and commanders there, the Murmur up;
//     the same with its minimap drawn, FIND on it, its panel and the armies' orders on it (deepmap: the page's own files for
//     them, on a canvas that only counts), where what a colony has seen (S.uc.seen) is written by the game's steps alone;
//     two people's armies under commanders, some pushes along a path drawn for them; the ocean floor's domes, and its
//     submarines with the computer playing; a Contingency battle between two people.
//  3. The moments where the screen used to settle something: a goal of a co-op scenario met for less than a second; a
//     garrison lost and taken back; a road marked as an Express lane; roads turned one-way beside a junction; an Airfield
//     drawn before it has its runway; a colony that falls while its commander's request is up; an old save's Foundry; a
//     blast ring just clear as the nuclear warning is drawn; two orders in one turn, the second about what the first
//     changed, with a look between turns. Some of them also with a device that has just come back into the game (a lane
//     marked, roads turned one-way, a sea lane whose water was filled in, two orders in one turn). And that every answer kept for
//     a tick is let go before an order and before the screen asks (tickForget), that what a road costs is asked without a
//     trace, that a panel says at every moment when an enemy gun covers its building, that a new game that fails lets go
//     of the switch, and that a drawing which turns a robot for a moment turns it back even if it fails half way.
//
// Usage: node tools/screens-read-only-test.js [--js DIR] [--only versus,back,territories,caves,deep,deepmap,armies,ocean,subs,battle,goals,posts,express,oneway,lanes,runway,flag,parts,evac,turn,kept,credit,gunline,veins,throws,turned]
//   (a few minutes; --js DIR: the js/ in DIR, another version of the game)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const arg = (k, d) => { const a = process.argv.indexOf('--' + k); return a < 0 ? d : process.argv[a + 1]; };
const JS = path.resolve(arg('js', path.join(__dirname, '..', 'js'))), ONLY = (arg('only', '') || '').split(',').filter(Boolean);
const FILES = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'scenarios', 'landmarks', 'city', 'walker', 'dam', 'territories', 'skies', 'caves', 'hubs', 'deep', 'contingency-orders', 'contingency', 'contingency-battle', 'contingency-units', 'insight'].filter((f) => fs.existsSync(path.join(JS, f + '.js')));
const js = (f) => fs.readFileSync(path.join(JS, f + '.js'), 'utf8'), script = new vm.Script(FILES.map(js).join('\n'), { filename: 'terrafall.js' });

/* What the screens ask, for the person at colony `me` (and of the others, where a panel of theirs asks). Each with who asks it. */
const SCREEN = `
// What the colonies have seen of the Underway (S.uc.seen, for the minimap) is the game's to write: while a screen asks, every write to it is counted (SEENW).
globalThis.SEENW = 0;
globalThis.askAll = (me, n) => {
  const q = S.uc && S.uc.open ? S.uc : null, was = q && q.seen, trap = { set: () => { SEENW++; return true; }, deleteProperty: () => { SEENW++; return true; } }, held = was && new Proxy(was.map((l) => new Proxy(l, trap)), trap);
  if (was) q.seen = held;
  try { askEach(me, n); } finally { if (q && q.seen !== held) SEENW++; if (was) q.seen = was; else if (q) delete q.seen; }
};
globalThis.askEach = (me, n) => {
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
  if (S.uc && typeof ucView === 'function') askDeep(me, n);
  if (L && (S.agroups || []).length) askArmies(me, n);
  if (S.ocean) { for (const b of some(S.buildings, 3)) if (!b.dead) { seaHold(b); seaOver(b); seaPend(b); if (b.gl) { seaMendCost(b); seaFlooded(b); seaFoeIn(b); } } if (L) for (const [k, type] of ['pdome', 'smelter'].entries()) canPlace(me, type, L.x + ((n * 3 + k) % 21) - 10, L.y + ((n * 5 + k) % 21) - 10); } // a dome's glass drawn, its panel, a flooded factory's (js/ocean-ui.js)
  if (S.ocean && typeof torpWhy === 'function') askSubs(me, n);
  canAffordRoad(me, { cement: 1 }); for (const b of some(mine, 9)) if (needsRoad(b)) { const r = roadRouteTo(me, b); if (r && r.goods) canAffordRoad(me, r.goods); } // No road to storage, on a building's panel (refreshRoadLink)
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
// The Underway: its card and the hum, its panel, a Tunneler's, Lay road, a building held there, and there too an army's cards, fronts, lines and paths under the mouse (js/deep-ui.js, js/deep-look.js, js/warmap.js)
globalThis.askDeep = (me, n) => {
  const c = ucCave(), W = S.W; ucView(me); ucHum(me); ucDigOf(me); ucDigPlan(me, 0); ucHurt(me); ucDrills(); ucColonies(); ucWarm();
  for (const u of S.bots) if (!u.dead && u.owner === me && BOTS[u.type].tunneler) { ucDigPlan(me, u.id); ucDigSpot(u); }
  if (!c) return;
  if (typeof ucSaw === 'function') { for (let t = S.uc.y0 * W + n % 3; t < S.ug.rows * W; t += 3) ucSaw(me, t); ucSight(); if (typeof askMap === 'function') askMap(me, n); } // what it has seen, for the minimap, FIND and the panel
  ucLay(); const l = ugTiles(c), t = l[(n * 131) % l.length], x = t % W, y = (t / W) | 0, gs = agList(me), g = gs.length ? gs[n % gs.length] : null, w = ucWays();
  for (const T of w) { if (n % 3 === 0) ucRoadPlan(me, T.id); hubLevel(T.p[1]); }
  const L = getE(S.players[me].lander); if (L && n % 5 === 0) hubPlan(me, tIdx(L.x + 3, L.y + 3), t); // Link by rail to it: where its station would go
  for (const type of ['tap', 'outpost', 'turret', 'minelayer']) if (BDEFS[type]) canPlace(me, type, x, y);
  cmdNowhere(x, y); cmdAway(x, y, 5, 5); cmdLevel(y); rallySources(me, x, y);
  if (n % 2) cmdFrontAt(me, x, y, 8, g ? g.id : 0); else cmdFit(me, [[x, y], [clamp(x + (n % 9) - 4, 1, W - 2), clamp(y + 6, 1, mapRows() - 2)]], 8, n % 4 ? 'adv' : 'line', g ? g.id : 0);
  if (g && w.length && n % 4 === 1) { const us = agMembers(g), T = w[n % w.length], dr = [[T.p[0] % W, (T.p[0] / W) | 0], [T.p[1] % W, (T.p[1] / W) | 0], [x, y]]; cmdDrawnOk(dr); cmdDrawnLen(dr); if (us.length) { const q = cmdPushSteps({ id: g.id, owner: me, ord: { k: 'cmd', goal: 'push', pts: [[x, y]], tb: 0, st: n % 3, ph: '', ...(n % 3 ? { dr } : {}) } }, us, g.flag ? agOnFlag(us, { id: g.flag }) : us.filter(agFree)); for (let k = 0; k < 40 && !q.next().done; k++); } }
};
// The submarines, their pens, the Torpedo Turrets, the kelp and the giant squid (js/ocean-subs-ui.js, js/ocean-hide-ui.js, js/ocean-squid-ui.js)
globalThis.askSubs = (me, n) => {
  const L = getE(S.players[me].lander), foe = S.buildings.filter((b, i) => !b.dead && foes(me, b.owner) && (i + n) % 5 === 0);
  for (const b of S.buildings) if (!b.dead && b.built && b.owner === me && b.type === 'subpen') { padCraft(b); padKeep(b); subPenSay(b); } else if (!b.dead && b.type === 'torpturret') torpMark(b.owner, b.x + 0.5, b.y + 0.5, BDEFS.torpturret.range);
  for (const u of S.bots) if (!u.dead && BOTS[u.type].sub) { subUp(u); squidOn(u); squidHas(u); if (u.owner === me && u.type === 'pike') { pikeReady(u, getE(u.home)); for (const e of foe) { torpWhy(e); torpAim(e, u.x, u.y); } } }
  for (const u of S.bots) if (!u.dead && (u.id + n) % 3 === 0) { hideOn(u); seaHid(u); seaMiss(u); if (u.owner !== me && !BOTS[u.type].wild) torpWhy(u); }
  trenchAt(L ? L.x : 5, L ? L.y : 5); seaCurrent(n % S.W);
  if (L) for (const [k, type] of ['subpen', 'torpturret'].entries()) canPlace(me, type, L.x + ((n * 3 + k * 5) % 21) - 10, L.y + ((n * 5 + k * 7) % 21) - 10);
};
// The armies' cards, their orders drawn on the map, and an order being given: a line or a front under the mouse, the way a push would take, worked out over many frames (js/armies.js, js/warmap.js wmPlan)
globalThis.PUSH = [null, null];
// A path drawn from L to F, bowed out to one side
globalThis.PATH = (L, F, n) => { const dr = [], w = ((n % 5) - 2) * 4, dx = F.x - L.x, dy = F.y - L.y, d = Math.max(1, dist(L.x, L.y, F.x, F.y)); for (let k = 1; k < 9; k++) { const f = k / 9, b = Math.sin(f * Math.PI) * w; dr.push([clamp(Math.round(L.x + dx * f - dy / d * b), 1, S.W - 2), clamp(Math.round(L.y + dy * f + dx / d * b), 1, S.H - 2)]); } return dr; };
globalThis.askArmies = (me, n) => {
  const L = getE(S.players[me].lander), F = getE(S.players[1 - me].lander), gs = agList(me), cx = clamp((L.x + F.x) / 2 + (n % 9) - 4, 6, S.W - 7) | 0, cy = clamp((L.y + F.y) / 2 + (n % 7) - 3, 6, S.H - 7) | 0, g = gs.length ? gs[n % gs.length] : null;
  for (const q of gs) { cmdMiddle(agMembers(q)); agHomeXY(q); if (cmdOn(q)) { cmdMates(q, true); cmdGunMore(q.ord); } }
  if (n % 2) cmdFit(me, [[cx - 5, cy], [cx + 5, cy + (n % 5) - 2]], 8, n % 4 > 1 ? 'adv' : 'line', g ? g.id : 0); else cmdFrontAt(me, n % 4 ? cx : L.x + (n % 9) - 4, n % 4 ? cy : L.y + (n % 7) - 3, 8, g ? g.id : 0);
  cmdWays();
  if (g && !PUSH[me]) { const us = agMembers(g).filter((u) => !u.grpNew && !BOTS[u.type].gunship); if (us.length) PUSH[me] = cmdPushSteps({ id: g.id, owner: me, ord: { k: 'cmd', goal: 'push', pts: [[F.x, F.y]], tb: n % 2 ? F.id : 0, st: n % 3, ph: '', ...(n % 3 === 1 && CMD.drawn ? { dr: PATH(L, F, n) } : {}) } }, us, g.flag ? agOnFlag(us, { id: g.flag }) : us.filter(agFree)); }
  if (g && n % 6 === 0 && CMD.drawn) { const dr = PATH(L, F, n), t = { id: g.id, owner: me, ord: { k: 'cmd', goal: 'push', pts: [[F.x, F.y]], tb: F.id, st: 0, ph: '', dr } }, us = agMembers(g), c = us.length ? cmdMiddle(us) : null; cmdDrawnOk(dr); cmdDrawnLen(dr); if (c) for (const v of cmdDrawnSteps(t, [c.x | 0, c.y | 0], cmdAim(t), S.zone[tIdx(c.x | 0, c.y | 0)], dangerMap(me), { who: me, breach: true, noAir: true, noFerry: true, noRope: true })) if (v) break; } // the path as it is drawn (wmPathNow)
  if (PUSH[me] && PUSH[me].next().done) PUSH[me] = null;
};
// S as text, but for what only screens read (messages, effects, tiles to redraw)
globalThis.stateText = () => JSON.stringify(S, (k, v) => (k === 'msgs' || k === 'fx' || k === 'dirtyTiles' ? undefined : ArrayBuffer.isView(v) ? Array.from(v).join() : v instanceof Map || v instanceof Set ? undefined : v));
globalThis.at = (r0, r1, ok, p = 0) => { const L = getE(S.players[p].lander); for (let r = r0; r < r1; r++) for (let j = L.y - r; j <= L.y + r; j++) for (let i = L.x - r; i <= L.x + r; i++) if (Math.max(Math.abs(i - L.x), Math.abs(j - L.y)) === r && inMap(i, j) && ok(i, j)) return [i, j]; return null; };
globalThis.bare = (i, j) => { const t = tIdx(i, j); return S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t] && !S.road[t] && !S.ramp[t] && S.elev[t] === S.elev[tIdx(getE(S.players[0].lander).x, getE(S.players[0].lander).y)]; };
`;
/*
 * The minimap over the Underway as a page draws it, for the person at colony `me`: its ground cut to what they have seen, what stands and walks there, the armies' orders, FIND (each kind in turn, the
 * field under the mouse, its picker's counts), a click on it, the cavern's panel. MAPN: how often it was drawn, how many tiles were shown and how many weren't, the fields FIND lit, the orders on it.
 */
const MAP_FILES = ['caves-ui', 'hubs-ui', 'deep-look', 'deep-ui', 'reshl', 'fronts', 'armies', 'warmap'].filter((f) => fs.existsSync(path.join(JS, f + '.js')));
const MAP_PAGE = `
globalThis.MAPN = { maps: 0, seen: 0, dark: 0, finds: 0, orders: 0, sheets: 0, ink: 0 };
globalThis.PEN = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'createImageData' ? (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) : k === 'measureText' ? () => ({ width: 10 }) : ['fill', 'stroke', 'fillRect', 'drawImage'].includes(k) ? () => { MAPN.ink++; } : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document = { createElement: () => ({ width: 1, height: 1, getContext: () => PEN }), getElementById: () => null, querySelector: () => null };
globalThis.Path2D = class { moveTo() {} lineTo() {} quadraticCurveTo() {} bezierCurveTo() {} arc() {} ellipse() {} closePath() {} addPath() {} rect() {} };
globalThis.performance = { now: () => 0 };
var MM = { on: true, w: 156, h: 236, canvas: { width: 312, height: 472 } }, R = { w: 1600, h: 900, dpr: 1, time: 0, dt: 0.03, ug: true, cam: { x: 0, y: 0, z: 24 }, hover: -1, mouse: { x: 0, y: 0 } }, UI = { inGame: true, sel: [], selSet: new Set(), watch: false, sheet: null };
var MM_WARBOT = ['#fff', '#fff', '#fff', '#fff'], LESS_MOTION = null;
globalThis.renderBiomeAt = () => 'desert'; globalThis.ugArt = () => null; globalThis.HTML = {}; globalThis.esc = String; globalThis.agColor = () => '#fff'; globalThis.$ = (id) => ({ id }); globalThis.liveHtml = (el, h) => { HTML[el.id] = h; return false; }; globalThis.dpReset = () => {};
globalThis.askMap = (me, n) => {
  if (!S.uc || !S.uc.open || ugKnows(me, ucCave()) < 2) return;
  const W = S.W; ME = me; UI.ucQ = null; R.time += 0.4; RHL.data = null;
  if (!DL.D || DL.D.of !== S.ug || !DL.D.c) { dlSet(ucLay(), S.uc.x0, S.uc.y0, ucCave()); for (const q of dlShape(DL.D)); }
  R.cam.x = S.uc.x0 + 20; R.cam.y = S.uc.y0 + 20; if (!dlAt()) throw new Error('the view is not over the cavern');
  RHL.on = ['', 'crystal', 'uranium'][n % 3]; wmTick(24); ucMinimap(PEN); MAPN.maps++; MAPN.orders += agList(me).filter((g) => WM.g.get(g.id) && WM.g.get(g.id).geo).length;
  for (let t = S.uc.y0 * W; t < S.ug.rows * W; t++) if (S.cave[t] === 1) MAPN[ucxSaw(t) ? 'seen' : 'dark']++;
  if (RHL.on) { const D = rhlData(); for (const F of D.fields) { MAPN.finds++; rhlMiniField(F.x, F.y); } rhlTotals(); } RHL.on = ''; ucxMiniAt((n % 7) / 7, (n % 5) / 5);
  ucxSheet(ucCave()); if (/Deposits seen/.test(HTML['sh-cave'])) MAPN.sheets++;
  ME = 0;
};
`;
const mapScript = MAP_FILES.length === 8 && fs.existsSync(path.join(JS, 'render.js')) ? new vm.Script(MAP_PAGE + (/^const MM_COLORS = \{[\s\S]*?^\};$/m.exec(js('render')) || [''])[0] + MAP_FILES.map(js).join('\n'), { filename: 'terrafall-page.js' }) : null;
const mk = (map) => {
  const c = { console: { log() {}, warn() {}, error() {} }, Math, JSON, Map, Set, WeakMap, WeakSet, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx() {} };
  vm.createContext(c); script.runInContext(c); vm.runInContext(SCREEN, c); if (map) { mapScript.runInContext(c); vm.runInContext("ugArt = () => null; dpReset = () => {};", c); } // (no pictures: only what is worked out from the game)
  return c;
};
let A = mk(), B = mk();
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })() ?? null)`, c));
/** The same in both copies; what copy A answers. */
const both = (code) => { const a = run(A, code); run(B, code); return a; };
const print = 'return [hashState() >>> 0, JSON.stringify(S.dng || null)];';
const alike = () => { const a = run(A, print), b = run(B, print); return a[0] !== b[0] ? 'fingerprints' : a[1] !== b[1] ? 'records of dangerous ground' : ''; };

let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + (typeof x === 'string' ? x : JSON.stringify(x)))); if (!ok) fails++; };
const part = (name, f) => { if (ONLY.length && !ONLY.includes(name)) return; const t = Date.now(); try { f(); } catch (e) { check(`${name}: ran`, false, String(e && e.stack || e).slice(0, 500)); } if (process.env.TIMES) console.log(`  (${name}: ${((Date.now() - t) / 1000).toFixed(1)} s)`); };

const REJOIN = 'deserializeGame(serializeGame());'; // (copy A is the device that has just come back into the game: sent it at a whole second, before that turn's orders)
/** `secs` seconds of play: in A the screen asks after the steps (at odd moments, as a page's frames fall), B never does. `orders`: code run in both now and then, asked around in A. `back`: A loads the game from its own save every 6 s, before a turn's orders. */
function playOn(secs, orders, back) {
  for (let s = 0; s < secs; s++) {
    run(A, `for (let k = 0; k < 30 && S.winner < 0; k++) { simStep(SIM_STEP); if ((S.tick * 7) % 11 < 3) askAll(S.tick % 3 === 0 ? 1 : 0, S.tick); }`);
    run(B, 'for (let k = 0; k < 30 && S.winner < 0; k++) simStep(SIM_STEP);');
    if (back && s % 6 === 2) run(A, REJOIN);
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
part('back', () => {
  both(`newGame({ shape: 0, size: 1, seed: 4211, players: 2, humans: [], mode: 'versus', difficulty: 'hard', murmur: 'active' });`);
  const why = playOn(+arg('secs', 150), ORDERS, true);
  check('The same game, one device coming back into it every 6 s (it has nothing but the save): alike to the end', !why, why);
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
const CAVES = `newGame({ shape: 0, size: 2, seed: 11, rich: 2, players: 2, humans: [], mode: 'versus', difficulty: 'hard', murmur: 'off', caves: true });
    for (const p of [0, 1]) { const L = getE(S.players[p].lander); Object.assign(L.stock, { fuel: 300, cement: 700, alloy: 400, chip: 80, fiber: 200, stone: 60 }); addBot(p, 'tunneler', L.x + 1, L.y + 2); addBot(p, 'carrier', L.x + 2, L.y + 2); for (let k = 0; k < 6; k++) addBot(p, k < 4 ? 'worker' : 'warbot', L.x + 1, L.y + 2);
      for (const c of S.ug.c.slice().sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y)).slice(0, 4)) c.kn[p] = Math.max(c.kn[p], 2); }`;
part('caves', () => {
  both(CAVES);
  const why = playOn(+arg('secs', 150) * 2, CAVE_ORDERS), end = run(A, 'return [Math.round(S.time), S.ug.c.length, S.ug.c.filter((c) => c.op).length, (S.tunnels || []).filter((T) => !T.nat && T.op).length, S.buildings.filter((b) => !b.dead && b.type === "station").length, S.players.reduce((n, P) => n + (P.stats.hubs || 0), 0)];');
  check(`Caves under the map, links by rail ordered by both: alike to the end (${end[0]} s; ${end[2]} of ${end[1]} caves open, ${end[3]} tunnels, ${end[4]} Rail Stations, ${end[5]} links built)`, !why && end[3] > 0, why || end);
  const w = changed(); check('  and the questions by themselves change nothing in the game', !w.length, 'they change S.' + w.join(', S.'));
});
part('back', () => {
  both(CAVES);
  const why = playOn(+arg('secs', 150) * 2, CAVE_ORDERS, true);
  check('  and the caves, their tunnels, Ramps, roads and railways, one device coming back every 6 s: alike to the end', !why, why);
});
// The Underway: both know every cave; the first has a way down, with drills, a turret, warbots and an Outpost at its foot, the second digs through as they play; armies with commanders down there and on the surface.
const DEEP = `newGame({ shape: 0, size: 2, seed: 13, rich: 2, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'active', events: false, upgrades: 'off', caves: true });
    const XY = (t) => [t % S.W, (t / S.W) | 0], step = (n, f) => { for (let k = 0; k < n * 30; k++) { simStep(SIM_STEP); if (f && f()) return true; } return false; }, used = new Set(); for (const c of S.ug.c) c.kn = c.kn.map(() => 3);
    const tun = [0, 1].map((p) => { const L = getE(S.players[p].lander); Object.assign(L.stock, { fuel: 300, cement: 700, alloy: 400, chip: 80, ammo: 300, stone: 60 }); const c = S.ug.c.filter((q) => !q.deep && q.nat && !used.has(q)).sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y))[0]; used.add(c); return addBot(p, 'tunneler', ...XY(ugTiles(c).find((t) => !tunEndWhy(t)))); });
    for (const p of [0, 1]) applyOrder(p, 'survey', [tun[p].id]); step(17); for (const p of [0, 1]) { const r = applyOrder(p, 'ucDig', [tun[p].id]); if (r && r.why) return 'no dig: ' + r.why; } step(3);
    for (const [p, left] of [[0, 1], [1, 40]]) { const d = ucDigBy(p); if (!d) return 'no dig of ' + p; d.w = UC.digSecs - left; d.pd = UC.digSecs / UC.digStep - Math.floor(left / UC.digStep); }
    if (!step(20, () => ucWays().length)) return 'no way down';
    const e = ucWays()[0].p[1], z = S.zone[e], [ex, ey] = XY(e), near = (a, b) => dist2(...XY(a), ex, ey) - dist2(...XY(b), ex, ey) || a - b, free = () => ugTiles(ucCave()).filter((t) => t !== e && ucAt(t) && S.zone[t] === z && !tunEndWhy(t)).sort(near)[0], cr = ugTiles(ucCave()).filter((t) => S.res[t] === R_CRYSTAL && S.zone[t] === z && !S.bAt[t]).sort(near);
    addBuilding(0, 'outpost', ...XY(free()), true).stock.ammo = 200; computeTerritory(); for (const t of cr.slice(0, 4)) { addBuilding(0, 'tap', ...XY(t), true); addBot(0, 'worker', ...XY(free())); } addBuilding(0, 'turret', ...XY(free()), true).shots = 10; for (let k = 0; k < 14; k++) addBot(0, k % 5 === 4 ? 'railgunner' : 'warbot', ...XY(free()));
    for (const p of [0, 1]) { const L = getE(S.players[p].lander); for (let k = 0; k < 10; k++) addBot(p, k < 2 ? 'worker' : 'warbot', L.x + 2, L.y + 2); } computeTerritory(); return '';`;
const DEEP_ORDERS = (s, asks) => `{
  let q = ${s * 5237 + 7}; const rnd = () => (q = (q * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, pick = (l) => l[(rnd() * l.length) | 0], XY = (t) => [t % S.W, (t / S.W) | 0], G = globalThis.DEEP = globalThis.DEEP || {};
  if (${s} === 59) { S.uc.by[0] = 99; S.uc.stir = S.uc.least = 100; S.uc.ph = 'loud'; }
  G[S.uc.ph] = 1; if (ucWays().length > 1) G.both = 1;
  for (let k = 0; k < 4; k++) {
    const p = k % 2, L = getE(S.players[p].lander); if (!L || S.winner >= 0) continue;
    if (${s} % 30 === 2) for (const g of ['fuel', 'cement', 'alloy']) L.stock[g] = Math.max(L.stock[g] || 0, 300);
    const l = ugTiles(ucCave()), e = pick(ucWays()), a = XY(pick(l)), b = [clamp(a[0] + 7, 1, S.W - 2), clamp(a[1] + 3, 1, mapRows() - 2)], gs = agList(p), g = gs.length ? pick(gs) : null, ids = S.bots.filter((u) => !u.dead && u.owner === p && isArmy(u) && !u.grp && rnd() < 0.7).map((u) => u.id), gid = g && (gs.length > 2 || rnd() < 0.5) ? g.id : 0;
    const set = (goal, pts, dr) => ['cmdSet', [gid, gid ? [] : ids, goal, pts, 0, (rnd() * 3) | 0, ...(dr ? [dr] : [])]], T = S.bots.find((u) => !u.dead && u.owner === p && u.type === 'tunneler');
    const o = pick([set('line', [a, b]), set('adv', [a, b]), set('front', [a]), set('push', [a]), set('push', [a], [XY(e.p[0]), XY(e.p[1]), a]), set('push', [a], [XY(e.p[0]), XY(e.p[1]), a]), ['command', [ids, { i: a[0], j: a[1] }]], ['ucHush', [rnd() < 0.3]], ['ucMend', []], ['ucRoad', [e.id]], ['ucRoad', [e.id]], ['place', [pick(['tap', 'outpost', 'turret']), ...a]], ['ucDig', [T ? T.id : 0]]]);
    const r = applyOrder(p, o[0], o[1]); if (o[0] === 'cmdSet' ? typeof r === 'number' : o[0] === 'ucRoad' ? r.laid : o[0] === 'place' && r.ok) G[o[0] === 'cmdSet' ? o[1][2] + (o[1][6] ? ' along a path' : '') : o[0]] = 1;
    ${asks ? 'askAll(p, k * 5 + ' + s + ');' : ''}
  } }`;
for (const back of [false, true]) part(back ? 'back' : 'deep', () => {
  if (!fs.existsSync(path.join(JS, 'deep.js'))) return;
  const no = both(DEEP); if (no) { check('The Underway: set up', false, no); return; }
  const why = playOn(+arg('secs', 150), DEEP_ORDERS, back), end = run(A, 'return [Math.round(S.time), Object.keys(globalThis.DEEP || {}).sort().join(", "), S.agroups.length, S.bots.filter((u) => !u.dead && ugTier(u.y) === 2).length];');
  if (back) { check('  and the Underway, one device coming back every 6 s: alike to the end', !why, why); return; }
  check(`The Underway, dug to, held and fought for under commanders (${end[1]}): alike to the end (${end[0]} s, ${end[2]} armies, ${end[3]} robots down there)`, !why && ['both', 'hush', 'wake', 'push', 'push along a path', 'ucRoad'].every((g) => end[1].split(', ').includes(g)), why || end);
  const w = changed(); check('  and the questions by themselves change nothing in the game', !w.length, 'they change S.' + w.join(', S.'));
  check('  and none writes to what the colonies have seen of it', run(A, 'return SEENW;') === 0 && run(B, 'return SEENW;') === 0, `${run(A, 'return SEENW;')} writes`);
});
// The same again with its minimap on the screen all the time. First as an older save gives it: nothing noted of what was seen, and a look before the first step must not note it.
part('deepmap', () => {
  if (!mapScript || !/function ucSaw/.test(js('deep'))) return;
  const keep = [A, B]; A = mk(true); B = mk(true);
  try {
    const no = both(DEEP); if (no) { check('The Underway\'s minimap: set up', false, no); return; }
    both('delete S.uc.seen; return 0;'); const first = run(A, 'for (let n = 0; n < 6; n++) { askAll(0, n); askAll(1, n); } return [SEENW === 0 && !("seen" in S.uc), MAPN.maps, MAPN.seen];');
    check('The Underway from a save that says nothing of what was seen: the minimap shows what is in sight, and the look notes nothing', first[0] && first[1] > 0 && first[2] > 0 && !alike(), first);
    const count = 'return S.uc.seen.slice(0, 2).map((l) => l.reduce((n, v) => { for (; v; v &= v - 1) n++; return n; }, 0));', at0 = (run(A, 'simStep(SIM_STEP); while (!S.uc.seen) simStep(SIM_STEP); return S.tick;'), run(B, 'simStep(SIM_STEP); while (!S.uc.seen) simStep(SIM_STEP); return S.tick;'), run(A, count));
    const why = playOn(+arg('secs', 150), DEEP_ORDERS), M = run(A, 'return MAPN;'), at1 = run(A, count), at2 = run(B, count);
    check(`its minimap, FIND and panel drawn ${M.maps} times (${M.finds} fields lit, ${M.orders} orders of armies on it): alike to the end, what each colony has seen (${at0.join(' and ')} blocks, then ${at1.join(' and ')}) too`, !why && at1.join() === at2.join() && at1.every((v, k) => v > at0[k]) && M.maps > 500 && M.finds > 100 && M.orders > 100 && M.sheets > 100 && M.dark > 0 && M.ink > 1000, why || { M, at0, at1, at2 });
    const n0 = run(B, 'return MAPN.maps;'), w = changed(); check('  and the questions by themselves change nothing in the game', !w.length && n0 === 0 && run(B, 'return MAPN.maps;') > 0, 'they change S.' + w.join(', S.'));
    check('  and no look at it writes to what has been seen', run(A, 'return SEENW;') === 0 && run(B, 'return SEENW;') === 0, `${run(A, 'return SEENW;')} writes`);
  } finally { [A, B] = keep; }
});
// Two people's armies with commanders between their bases: lines held and pushed to, fronts, attacks, raids, requests answered, armies disbanded and joined.
const ARMY_ORDERS = (s, asks) => `{
  let q = ${s * 4649 + 11}; const rnd = () => (q = (q * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, pick = (l) => l[(rnd() * l.length) | 0], C = [0, 1].map((p) => getE(S.players[p].lander));
  for (let k = 0; k < 4; k++) {
    const p = k % 2, L = C[p], F = C[1 - p]; if (!L || !F || S.winner >= 0) continue;
    if (${s} % 30 === 2) for (let n = 0; n < 5; n++) addBot(p, n ? 'warbot' : 'railgunner', L.x + 2, L.y + 2);
    const gs = agList(p), g = gs.length ? pick(gs) : null, f = 0.35 + rnd() * 0.3, x = clamp(L.x + (F.x - L.x) * f + rnd() * 12 - 6, 3, S.W - 4) | 0, y = clamp(L.y + (F.y - L.y) * f + rnd() * 8 - 4, 3, S.H - 4) | 0, line = [[clamp(x - 6, 2, S.W - 3), y], [clamp(x + 6, 2, S.W - 3), clamp(y + ((rnd() * 6) | 0) - 3, 2, S.H - 3)]], to = pick(S.buildings.filter((b) => !b.dead && b.owner === 1 - p));
    const ids = S.bots.filter((u) => !u.dead && u.owner === p && isArmy(u) && !u.grp && rnd() < 0.7).map((u) => u.id), gid = g && (gs.length > 2 || rnd() < 0.5) ? g.id : 0, set = (goal, pts, tb, dr) => ['cmdSet', [gid, gid ? [] : ids, goal, pts, tb || 0, (rnd() * 3) | 0, ...(dr ? [dr] : [])]], way = CMD.drawn && rnd() < 0.6 ? PATH(L, F, (rnd() * 5) | 0) : null;
    const o = pick([set('line', line), set('line', line), set('adv', line), set('adv', line), set('front', [[x, y]]), set('front', [[x, y]]), set('push', [[to.x, to.y]], to.id, way), set('harass', [[to.x, to.y]], to.id), ['cmdStyle', [g ? g.id : 0, (rnd() * 3) | 0]], ['cmdSend', [g ? g.id : 0, g && g.ord.rq ? g.ord.rq.id : 0]], ['agOrder', [g ? g.id : 0, 'defend', [[x, y]], 6]], ...(rnd() < 0.2 ? [['agDisband', [g ? g.id : 0]]] : [])]);
    const r = applyOrder(p, o[0], o[1]); if (o[0] === 'cmdSet' && typeof r === 'number') (globalThis.TOOK = globalThis.TOOK || {})[o[1][2] + (o[1][6] ? ' along a path' : '')] = 1;
    ${asks ? 'askAll(p, k * 5 + ' + s + ');' : ''}
  } }`;
part('armies', () => {
  both(`newGame({ shape: 0, size: 1, seed: 311, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', upgrades: 'off' });
    for (const p of [0, 1]) { const L = getE(S.players[p].lander), F = getE(S.players[1 - p].lander); Object.assign(L.stock, { ammo: 200, alloy: 200, fuel: 100 }); for (let k = 0; k < 26; k++) addBot(p, k % 6 === 5 ? 'railgunner' : k % 6 === 4 ? 'bulwark' : 'warbot', L.x + Math.sign(F.x - L.x) * 3, L.y + Math.sign(F.y - L.y) * 3); }`);
  const why = playOn(+arg('secs', 150), ARMY_ORDERS), end = run(A, 'return [Math.round(S.time), Object.keys(globalThis.TOOK || {}).sort().join(), S.agroups.length, S.bots.filter((u) => !u.dead && isArmy(u)).length, S.agroups.filter((g) => cmdOn(g) && g.ord.ln).length];');
  check(`Two people's armies under commanders (${end[1]}): alike to the end (${end[0]} s, ${end[2]} armies, ${end[4]} on a line, ${end[3]} robots)`, !why && ['adv', 'front', 'harass', 'line', 'push'].every((g) => end[1].includes(g)), why || end);
  const w = changed(); check('  and the questions by themselves change nothing in the game', !w.length, 'they change S.' + w.join(', S.'));
});
// The ocean floor (The Gray Sound): domes and a factory under each, armies who break the glass; mended, raised again, the flooded factories mended, one taken down.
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
// The Gray Sound with the computer playing both sides (its subs, its pens, its Torpedo Turrets, the giant squid), and orders to the submarines besides: out to attack, to hold, home, engines off and on.
const SUB_ORDERS = (s, asks) => `{
  let q = ${s * 2749 + 31}; const rnd = () => (q = (q * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, pick = (l) => l[(rnd() * l.length) | 0];
  for (let k = 0; k < 4; k++) {
    const p = k % 2, L = getE(S.players[p].lander), F = getE(S.players[1 - p].lander); if (!L || !F || S.winner >= 0) continue;
    if (${s} % 30 === 2) for (const b of S.buildings) if (!b.dead && b.owner === p && b.type === 'subpen') b.stock = { fuel: 20, ammo: 24 };
    const subs = S.bots.filter((u) => !u.dead && u.owner === p && BOTS[u.type].sub), pikes = subs.filter((u) => u.type === 'pike' && rnd() < 0.7).map((u) => u.id), foe = S.buildings.filter((b) => !b.dead && b.owner === 1 - p), e = pick(foe), v = S.bots.find((u) => !u.dead && u.owner === 1 - p && BOTS[u.type].sub && !u.inside), i = clamp(((L.x + F.x) / 2 + rnd() * 20 - 10) | 0, 1, S.W - 2), j = clamp(((L.y + F.y) / 2 + rnd() * 16 - 8) | 0, 1, S.H - 2);
    const o = pick([['gunships', [pikes, 'attack', e.id]], ['gunships', [pikes, 'attack', e.id]], ['gunships', [pikes, 'hunt', v ? v.id : 0]], ['gunships', [pikes, 'hold', 0, i, j]], ['gunships', [pikes, 'home', 0]], ['subQuiet', [subs.map((u) => u.id), true]], ['subQuiet', [subs.map((u) => u.id), false]], ['place', [pick(['subpen', 'torpturret', 'depot']), L.x + ((rnd() * 25) | 0) - 12, L.y + ((rnd() * 25) | 0) - 12]]]);
    const r = applyOrder(p, o[0], o[1]); globalThis.SUBS = globalThis.SUBS || {}; if (r && (o[0] !== 'place' || r.ok)) SUBS[o[0] === 'gunships' ? o[1][1] : o[0] === 'place' ? 'place' : o[1][1] ? 'quiet' : 'under way'] = 1; if (S.sea && S.sea.tp.length) SUBS.torpedoes = 1; if (S.sea && S.sea.sq && S.sea.sq.some((a) => a.ph === 'hold')) SUBS.squid = 1;
    ${asks ? 'askAll(p, k * 3 + ' + s + ');' : ''}
  } }`;
part('subs', () => {
  if (!fs.existsSync(path.join(JS, 'ocean-subs.js'))) return;
  const has = both(`const k = SHAPE_PRESETS.findIndex((s) => s.ocean); newGame({ shape: k, seed: 5, size: 1, rich: 2, mode: 'versus', players: 2, victory: 'capture', difficulty: 'hard', upgrades: 'full', humans: [] });
    for (const p of [0, 1]) { const L = getE(S.players[p].lander); Object.assign(L.stock, { stone: 200, alloy: 120, chip: 60, cement: 120, ammo: 40 }); const put = (type) => { let b = -1, bd = Infinity; for (let t = 0; t < S.W * S.H; t++) { const d = dist2(t % S.W, (t / S.W) | 0, L.x, L.y); if (d < bd && canPlace(p, type, t % S.W, (t / S.W) | 0, true).ok) { bd = d; b = t; } } return b < 0 ? null : addBuilding(p, type, b % S.W, (b / S.W) | 0, true); };
      const T = put('torpturret'); if (!T) return 'no Torpedo Turret'; T.stock = { ammo: 6 };
      for (let n = 0; n < 2; n++) { const pen = put('subpen'); if (!pen) return 'no Sub Pen'; pen.stock = { fuel: 20, ammo: 24 }; for (const kind of n ? ['pike', 'cargosub'] : ['pike', 'pike']) { const u = addBot(p, kind, pen.x + 1, pen.y + 1); u.home = pen.id; u.inside = pen.id; u.bat = 100; if (kind === 'pike') u.torp = 6; } } } return '';`);
  if (has) { check('The Gray Sound: set up', false, has); return; }
  const why = playOn(+arg('secs', 150), SUB_ORDERS), end = run(A, 'return [Math.round(S.time), S.bots.filter((u) => !u.dead && BOTS[u.type].sub).length, Object.keys(globalThis.SUBS || {}).sort().join(", ")];');
  check(`The Gray Sound, the computer playing and orders to the submarines (${end[2]}): alike to the end (${end[0]} s, ${end[1]} submarines)`, !why && ['attack', 'hold', 'quiet', 'torpedoes'].every((g) => end[2].includes(g)), why || end);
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

moment('express', '  and one marked in the second before a device comes back into the game: the same',
  plain(`const M = getE(S.players[1].lander), s = at(3, 10, (i, j) => canPlace(1, 'roadworks', i, j).ok, 1); if (!s) return 0; const R = addBuilding(1, 'roadworks', s[0], s[1], true); globalThis.RW = R.id; M.stock.alloy = 60; R.stock.asphalt = 3; for (const t of roadRouteTo(1, R) || []) setRoad(t % S.W, (t / S.W) | 0, true, 1);
   for (let k = 0; k < 3; k++) { const u = addBot(1, 'hauler', M.x, M.y); u.bat = 100; } const RD = []; for (let t = 0; t < S.W * S.H; t++) if (S.road[t] && wayOwner(t) === 1 && !S.bAt[t]) RD.push(t); const go = () => { simStep(SIM_STEP); R.stock.asphalt = 3; }; while (S.tick < 98) go(); // (its Roadworks are looked at at 98 and 122, and it comes back at 120)
   for (const t of RD) { setRoadDir(t % S.W, (t / S.W) | 0, 2); setPaveMark(1, t % S.W, (t / S.W) | 0, true, 3); } while (S.tick % 30) go(); return RD.length > 1 && !R.inc.alloy;`),
  REJOIN, 'for (let k = 0; k < 12; k++) simStep(SIM_STEP); return getE(RW).inc.alloy || 0;');

moment('oneway', 'Two roads side by side turned one-way after the screen showed the junctions: no junction there on both',
  plain(`let q = null; q = at(4, 14, (i, j) => { for (let b = 0; b < 4; b++) for (let a = 0; a < 2; a++) if (!inMap(i + a, j + b) || !bare(i + a, j + b)) return false; return true; }); if (!q) return 0; for (let b = 0; b < 4; b++) for (let a = 0; a < 2; a++) setRoad(q[0] + a, q[1] + b, true, 0); globalThis.Q = q; return true;`),
  'isJunction(tIdx(Q[0], Q[1] + 1));', `for (let b = 0; b < 4; b++) { applyOrder(0, 'roadDir', [Q[0], Q[1] + b, 3]); applyOrder(0, 'roadDir', [Q[0] + 1, Q[1] + b, 5]); } DANGER.on = true; const r = [1, 2].map((b) => isJunction(tIdx(Q[0], Q[1] + b))); DANGER.on = false; return r;`);
moment('oneway', '  and robots drive on them the same on a device that comes back into the game after that, before any other road is laid',
  plain(`const q = at(4, 14, (i, j) => { for (let b = 0; b < 8; b++) for (let a = 0; a < 2; a++) if (!inMap(i + a, j + b) || !bare(i + a, j + b)) return false; return true; }); if (!q) return 0; for (let b = 0; b < 8; b++) for (let a = 0; a < 2; a++) setRoad(q[0] + a, q[1] + b, true, 0); globalThis.Q = q;
   for (let k = 0; k < 8; k++) addBot(0, 'warbot', q[0] + (k % 2), q[1] + k).bat = 100; globalThis.drive = () => { for (const u of S.bots) if (!u.dead && u.type === 'warbot' && u.owner === 0) applyOrder(0, 'command', [[u.id], { i: Q[0] + (u.id & 1), j: Q[1] + ((u.id * 3 + S.tick / 30 * 5) % 8 | 0) }]); for (let k = 0; k < 30; k++) simStep(SIM_STEP); };
   for (let k = 0; k < 3; k++) drive(); for (let b = 0; b < 8; b++) { applyOrder(0, 'roadDir', [q[0], q[1] + b, 3]); applyOrder(0, 'roadDir', [q[0] + 1, q[1] + b, 5]); } while (S.tick % 30) simStep(SIM_STEP); return true;`),
  REJOIN, 'const us = S.bots.filter((u) => u.type === "warbot" && u.owner === 0).map((u) => [getE(u.id), u.y]); for (let k = 0; k < 6; k++) drive(); return [us.filter(([u, y]) => Math.abs(u.y - y) > 0.5).length > 3, hashState() >>> 0];');

moment('lanes', 'A sea lane in Territories, the water on its way filled in since the game first found it: the same way on a device that comes back into the game',
  `const k = SHAPE_PRESETS.findIndex((s) => s.name === 'Islands'); newGame({ shape: k, seed: 3, size: 1, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', victory: 'territories' }); const spots = []; for (let t = 0; t < S.W * S.H; t++) if (S.terrain[t] === T_GROUND && !S.bAt[t] && portDocks(t % S.W, (t / S.W) | 0).length) spots.push(t);
   const net = seaNet().comp, c = (t) => net[portDocks(t % S.W, (t / S.W) | 0)[0]], a = spots[0], b = spots.filter((t) => c(t) === c(a)).pop(); if (!b || b === a) return 0; const P = [a, b].map((t) => addBuilding(0, 'port', t % S.W, (t / S.W) | 0, true)); globalThis.PP = P.map((q) => q.id);
   DANGER.on = true; const r = supRoute(P[0], P[1]); DANGER.on = false; if (!r || r.length < 7) return 0; const t = r[r.length >> 1]; S.terrain[t] = T_GROUND; terrainChanged(); while (S.tick % 30 || !S.tick) simStep(SIM_STEP); return true;`,
  REJOIN, 'DANGER.on = true; const r = supRoute(getE(PP[0]), getE(PP[1])); DANGER.on = false; return [r && r.length, r && r.every((t) => S.terrain[t] === T_WATER), r && r.reduce((h, t) => (h * 31 + t) | 0, 7)];');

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

const ISLAND = plain(`const q = at(10, 24, (i, j) => { for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) if (!inMap(i + a, j + b) || S.bAt[tIdx(i + a, j + b)] || S.road[tIdx(i + a, j + b)]) return false; return true; }); if (!q) return 0;
   for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) { const t = tIdx(q[0] + a, q[1] + b); S.terrain[t] = Math.max(Math.abs(a), Math.abs(b)) === 4 ? T_WATER : T_GROUND; S.elev[t] = S.ramp[t] = S.res[t] = 0; } terrainChanged(); computeZones();
   const O = addBuilding(0, 'outpost', q[0] - 2, q[1] - 2, true); for (let a = -2; a <= 2; a++) setRoad(q[0] + a, q[1], true, 0); computeTerritory(); globalThis.TT = [O.id, q[0] + 1, q[1] + 1]; const ok = canPlace(0, 'depot', TT[1], TT[2]).ok; simStep(SIM_STEP); return ok;`);
const TURN = "applyOrder(0, 'demolish', [TT[0]]); const r = applyOrder(0, 'place', ['depot', TT[1], TT[2]]); return [!!(r && r.ok), S.buildings.length];";
moment('turn', 'Two orders in one turn, an Outpost on an island demolished and a Depot placed on its ground, after the screen looked for a place there: allowed or not, alike',
  ISLAND, "canPlace(0, 'depot', TT[1], TT[2]);", TURN);
moment('turn', '  and where the game itself had looked there in its last step, but one device has just come back into the game and keeps nothing from it',
  ISLAND, "if (typeof gameMoves === 'function') gameMoves(true); else DANGER.on = true; canPlace(0, 'depot', TT[1], TT[2]); if (typeof gameMoves === 'function') gameMoves(false); else DANGER.on = false;", TURN);
part('kept', () => {
  // Every answer kept for a tick is let go each time the game begins to move or rests (tickForget): RS, the trains' step, looks after itself (and S.xm, kept a second, is in the game).
  const names = new Set(), src = FILES.map((f) => fs.readFileSync(path.join(JS, f + '.js'), 'utf8')).join('\n');
  const own = (n) => new RegExp(`^(let|const) (.*, )?${n.replace('$', '\\$')} = `, 'm').test(src);
  for (const m of src.matchAll(/(?<![\w.$])([\w$]+)(?:\.\w+)? [!=]== S\.tick\b/g)) if (own(m[1])) names.add(m[1]);
  for (const m of src.matchAll(/const key = S\.tick \+[^\n]*\n[^\n]*?(?<![\w.$])([\w$]+)\.key !== key/g)) if (own(m[1])) names.add(m[1]);
  const listed = run(A, 'return typeof tickForget === "function" ? tickForget.toString() : "";'), out = [...names].filter((n) => n !== 'RS' && !new RegExp(`(^|[^\\w$])${n.replace('$', '\\$')}(\\.(tick|t|key))? = `).test(listed));
  check(`The ${names.size} answers kept for one tick are let go before an order, and before the screen asks`, names.size > 20 && !out.length, 'not let go: ' + out.join(', '));
});
part('credit', () => {
  run(B, plain());
  const w = run(B, 'const was = stateText(); canAffordRoad(0, { cement: 1 }); canAffordRoad(1, { cement: 1 }); return was === stateText();');
  check('What a road costs, asked before a colony has paid for any: nothing is written', w);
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
// The same for the veins alone: an enemy gun over the last vein in an Ore Mine's reach, but not over the mine. Its Smelter's panel (whyIdle, as the screen asks it) names the gun, and lets it go within half a second once the gun is gone, however long the mine still says that no ore is left.
part('veins', () => {
  if (!fs.existsSync(path.join(JS, 'insight.js'))) return;
  const ready = both(plain(`const free = (x, y) => inMap(x, y) && !S.bAt[tIdx(x, y)] && S.terrain[tIdx(x, y)] === T_GROUND, s = at(4, 16, (i, j) => canPlace(0, 'smelter', i, j).ok); if (!s) return 0;
    const f = addBuilding(0, 'smelter', s[0], s[1], true), z = S.zone[tIdx(f.x, f.y)], m = at(4, 20, (i, j) => free(i, j) && dist2(i, j, f.x, f.y) > 9 && free(i + 4, j) && free(i + 8, j) && S.zone[tIdx(i, j)] === z && S.zone[tIdx(i + 4, j)] === z && dist2(i + 8, j, f.x, f.y) > 64); if (!m) return 0;
    for (const b of S.buildings) if (b.owner === 0 && b.type === 'mine') b.dead = true;
    const M = addBuilding(0, 'mine', m[0], m[1], true), v = tIdx(M.x + 4, M.y); for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) if (inMap(M.x + i, M.y + j) && S.res[tIdx(M.x + i, M.y + j)] === R_ORE) S.amt[tIdx(M.x + i, M.y + j)] = 0;
    S.res[v] = R_ORE; S.amt[v] = 500; S.grow[v] = 1; const g = addBuilding(1, 'turret', M.x + 8, M.y, true); globalThis.VN = [f.id, M.id, g.id]; return 1;`));
  const step = `const [f, m, g] = VN.map(getE), P = S.players[0]; f.armor = m.armor = 99; if (g && !g.dead) { g.armor = 99; g.stock.crystal = 9; } simStep(SIM_STEP); f.stock.ore = 0; for (const b of S.buildings) if (b.owner === 0) b.stock.ore = 0; f.unlinked = f.cut = m.unlinked = m.cut = false; f.status = 'Waiting for Ore'; m.status = 'No ore left in reach'; m.depleted = false; f.staff = f.staff || 1; m.staff = m.staff || 1;`;
  const ask = (n) => run(A, `const o = []; for (let k = 0; k < ${n}; k++) { ${step} const w = whyIdle(f); o.push(w ? w.text : ''); } return o;`), rest = (n) => run(B, `for (let k = 0; k < ${n}; k++) { ${step} }`);
  const on = ask(90); rest(90); both('destroyBuilding(getE(VN[2])); return 1;'); const off = ask(90); rest(90);
  const gun = (t) => /enemy guns cover the ore veins/.test(t), late = off.map(gun).lastIndexOf(true) + 1;
  check('An enemy gun over the last vein in reach: the panel says so, and no longer than half a second after the gun is gone', ready && on.slice(15).every(gun) && late <= 15, { on: [...new Set(on)], late, off: [...new Set(off)] });
  check('  and the two games are still alike', !alike(), alike());
});
part('throws', () => {
  const r = both(`let threw = false; try { newGame({ shape: 0, size: 1, seed: 11, players: 2, humans: [0], mode: 'versus', murmur: 'off', setup() { throw new Error('no such mission'); } }); } catch (e) { threw = true; } const a = DANGER.on; ${plain('').replace('const L', 'const L1')} return [threw, a, DANGER.on];`);
  check('A new game that fails half way lets go of the switch, so a screen after it only reads', r[0] && !r[1] && !r[2], r);
});

part('turned', () => {
  // A drawing that sets something of a robot's or a building's for a moment (its smoothed heading) puts it back in a `finally`: one that failed half way left it changed on that device alone.
  const bad = [];
  for (const f of fs.readdirSync(JS).filter((q) => q.endsWith('.js') && !FILES.includes(q.slice(0, -3)))) {
    const L = fs.readFileSync(path.join(JS, f), 'utf8').split('\n');
    L.forEach((l, i) => {
      for (const m of l.matchAll(/(?:const|let|,) *(\w+) = ([ubev]\.\w+)(?=[,;])/g)) {
        const seg = L.slice(i, i + 30).join('\n').slice(m.index + m[0].length), x = m[2].replace('.', '\\.'), back = seg.search(new RegExp(`(?<![\\w.])${x} = ${m[1]}\\b`));
        if (back > 0 && new RegExp(`(?<![\\w.])${x} = `).test(seg.slice(0, back)) && !seg.slice(0, back).includes('finally')) bad.push(`${f}:${i + 1} ${m[2]}`);
      }
    });
  }
  check('A drawing that changes a robot for a moment changes it back even if it fails half way', !bad.length, bad.join(', '));
});

console.log(fails ? `\nscreens only read: ${fails} FAILED` : '\nscreens only read: all passed');
process.exit(fails ? 1 : 0);

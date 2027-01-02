#!/usr/bin/env node
// Every order another player can send (ORDERS in js/orders.js), with every kind of wrong value, headless with the real game.
// In a public game a stranger's page may send anything at all, and every page carries it out: so an order may stop no page,
// spoil no save, and touch nothing that isn't its sender's.
//
// Two copies of one game (two pages, each with its own person at the screen), given the same orders from both sides, in ten
// kinds of game: a Versus with a computer ally and everything built, Global War, caves under the map, a sea map, The Void
// Fleet, one with Titanium, a Contingency battle between two people, Under the Ice, the Giant Forest, the great cavern under the caves with a base of each in it. First every order as an honest page sends it (HONEST: that table must
// name every order there is), then each of its values in turn replaced by every wrong one (WRONG): somebody else's building
// or robot, an id that isn't there, a dead one, "__proto__", NaN, a fraction, a list, an object, nothing, far too much...
//  1. Nothing throws: no step of the game, and no order inside its handler either (one that throws half way is half done).
//  2. The two copies stay alike (hashState), and the game still saves and loads to the same fingerprint.
//  3. After each order everybody else's things are as they were (their buildings, robots, colony), and the ground too.
//  4. An honest order is never refused by the checks (ORDER_ARGS), and every order there is has its line in them.
//  5. The Bot Foundry given a robot kind that doesn't exist (`fmode`), which stopped every page: it goes on building.
//  6. A factory supplied by air from an Airfield, Launch Pad or Sub Pen that holds the same good (`air`), which did too.
//  7. The room a turn has (orderCost): nobody's flood of heavy orders is carried out whole, an honest page's turn is (`flood`).
//  8. Orders that aren't even orders (`odd`): a name that is an object, 200,000 arguments. Every page goes on, and alike.
//     The same of the packets orders come in (`packets`): a turn "x", a delay of -1,000,000.
//  9. Robots posted at a number nothing has had yet (`post`), which the next robot built gets.
// 10. Army names (`names`): each one a game can hold loads again, and is the same in every browser.
// 11. The whole map asked for as building sites (`sites`): MAX_OPEN at once, and no slower for it.
// 12. An Express lane marked in the second the game is paused in, and a device that comes back then (`pause`): both play on alike.
//
// Usage: node tools/orders-fuzz-test.js [--js DIR] [--only versus,world,caves,sea,void,titan,battle,ice,reef,forest,geode,salt,storm,deep,rock,fmode,air,flood,odd,packets,post,names,sites,pause] [--share N] [--slow]
//   (about 3 minutes; --js DIR: the js/ in DIR, another version of the game; --share N: each game does one wrong value in N,
//   another one in each game: 6, so that the six games do them all between them; 1: every game does all; --slow: a save after
//   every order, to say which one spoils it; --log: how far it is, and what the orders cost)
'use strict';
const fs = require('fs'), path = require('path');
const arg = (k, d) => { const a = process.argv.indexOf('--' + k); return a < 0 ? d : process.argv[a + 1]; };
const JS = path.resolve(arg('js', path.join(__dirname, '..', 'js'))), ONLY = (arg('only', '') || '').split(',').filter(Boolean), SHARE = +arg('share', 6), SLOW = process.argv.includes('--slow');
const FILES = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'titanium', 'plate', 'parts', 'juggernaut', 'ai', 'missions', 'orders', 'scenarios', 'landmarks', 'city', 'walker', 'dam', 'territories', 'skies', 'caves', 'blackrock', 'bombtruck', 'hubs', 'deep', 'contingency-orders', 'contingency', 'contingency-battle', 'contingency-units', 'insight', 'lockstep'].filter((f) => fs.existsSync(path.join(JS, f + '.js')));

/* In each copy: the setting up, what an honest page sends, the wrong values, and the look at everybody else's things. */
const LIB = `
let Q = 1, MY = 0, PEOPLE = [0, 1], DEAD = 0, LAST = null, GROUND = null, HONEST;
const TIMES = {};
const rnd = () => (Q = (Q * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const pick = (l) => l[(rnd() * l.length) | 0];
// Everything a colony can have, by its base: a building of every kind that goes there, a robot of every kind.
const stuff = (p, kinds) => {
  const L = getE(S.players[p].lander);
  Object.assign(L.stock, { cement: 900, alloy: 900, chip: 400, fuel: 600, ammo: 300, crystal: 200, ore: 200, stone: 300, fiber: 300, asphalt: 200 });
  for (const type of [...BUILD_MENU, 'outpost', 'mdriver', 'mast', 'port', 'barracks', 'wall', 'wall', 'gate', 'ramp', 'terminal', 'station']) { const b = preBuild(p, type, L.x, L.y, { reach: 34 }); if (b) { for (const g in BDEFS[type].inp || {}) b.stock[g] = 6; if (type === 'silo') b.stock.warhead = 3; if (type === 'nukesilo') b.armed = 1; if (BDEFS[type].airfield) b.stock.fuel = 20; } }
  const at = (f) => S.buildings.find((b) => !b.dead && b.owner === p && f(BDEFS[b.type], b)), put = (k, h) => { const u = addBot(p, k, h.x + 1, h.y + 1); u.bat = 100; u.home = h.id; enterBuilding(u, h); return u; };
  for (const k of kinds || Object.keys(BOTS)) {
    const T = BOTS[k]; if (T.wild || T.special || k === 'magpod') continue;
    const h = T.airship ? at((d) => d.mast) : T.air ? at((d) => d.airfield) : T.sub ? at((d, b) => b.type === 'subpen') : T.craft ? at((d, b) => b.type === 'launchpad') : T.sea ? at((d) => d.port) : T.rail ? at((d) => d.station && !d.terminal) : L;
    if (!h || (T.craft && (T.sub ? !S.ocean : !(S.space || spaceMap()))) || k === 'flagship') continue;
    if (h !== L) put(k, h); else for (let n = 0; n < (T.army ? 2 : 1); n++) addBot(p, k, L.x + 1 + (n % 2), L.y + 2).bat = 100;
  }
  for (let t = 0; t < S.W * S.H; t++) if (S.terrain[t] === T_GROUND && S.owner[t] === p && !S.bAt[t] && !S.res[t] && (t % S.W + 2 * ((t / S.W) | 0)) % 5 === 0) setRoad(t % S.W, (t / S.W) | 0, true, p);
};
// The great cavern far under the caves (js/deep.js), open: each has a cave with a paved tunnel down to it and a Tunneler there; the first's dig is through, and both have an Outpost, drills and a gun down in it. The hum is loud, so they wake while the orders go on.
const deepen = () => {
  const W = S.W, XY = (t) => [t % W, (t / W) | 0], by = (x, y) => (a, b) => dist2(...XY(a), x, y) - dist2(...XY(b), x, y) || a - b, T = [];
  for (const [k, p] of PEOPLE.entries()) {
    const L = getE(S.players[p].lander), C = S.ug.c.filter((c) => !c.deep)[k], l = ugTiles(C).filter((t) => !tunEndWhy(t)), u = l.slice().sort((a, b) => by(L.x, L.y)(ugFold(a), ugFold(b)))[0], [x, y] = XY(ugFold(u)); let [i, j] = [x, y];
    const s = Array.from({ length: W * S.H }, (e, t) => t).filter((t) => !tunEndWhy(t) && !S.bAt[t] && S.zone[t] === S.zone[tIdx(L.x + 1, L.y + 2)] && dist2(...XY(t), x, y) > 9).sort(by(x, y))[0], p0 = [u];
    while (tIdx(i, j) !== s) { i += Math.sign((s % W) - i); j += Math.sign(((s / W) | 0) - j); p0.unshift(tIdx(i, j)); }
    const a = addBuilding(p, 'portal', ...XY(s), true), b = addBuilding(p, 'portal', ...XY(u), true); S.tunN = (S.tunN || 0) + 1; a.tun = b.tun = S.tunN; a.end = 0; b.end = 1;
    S.tunnels = (S.tunnels || []).concat([{ id: S.tunN, o: p, p: p0, d: p0.length, acc: 0, fu: 0, a: a.id, b: b.id, op: 1, rd: p0.length - 2, rl: 0, cv: null, u: 0, sp: 0, h: {} }]); C.op = 1; ugLearn(p, C); tunChanged(); computeTerritory();
    T[k] = addBot(p, 'tunneler', ...XY(l.sort(by(...XY(u))).find((t) => t !== u && dist2(...XY(t), ...XY(u)) > 8))); T[k].bat = 100; ucHeard(T[k]); ucDigOrder(p, T[k].id); step(90);
  }
  const d = ucDigBy(PEOPLE[0]); d.w = UC.digSecs; d.pd = UC.digSecs / UC.digStep; step(60);
  const w = ucWays()[0], [ex, ey] = XY(w.p[1]), free = () => ugTiles(ucCave()).filter((t) => S.zone[t] === S.zone[w.p[1]] && !tunEndWhy(t) && !S.bAt[t] && !ugNatAt(t)).sort(by(ex, ey));
  for (const p of PEOPLE) { ugLearn(p, ucCave()); for (const type of ['outpost', 'tap', 'tap', 'tap', 'turret']) { const l = free(), b = addBuilding(p, type, ...XY(l[Math.min(l.length - 1, p === PEOPLE[0] ? 6 : 40)]), true); b.armor = 2; if (type === 'outpost') computeTerritory(); else if (type === 'tap') addBot(p, 'worker', ...XY(free()[0])).bat = 100; } }
  // (road from the first one's own roads to its tunnel, and from there to the way down: Lay road has only the rest to do)
  const T0 = S.tunnels.find((o) => o.o === PEOPLE[0] && !o.nat), L0 = getE(S.players[PEOPLE[0]].lander), q0 = PEOPLE[0], pave = (l) => { for (const t of l) if (!S.road[t] && !S.bAt[t]) { S.res[t] = 0; S.amt[t] = 0; S.road[t] = 1; S.pave[t] = 1; S.wown[t] = q0; } };
  const way = (a, done) => { // (over ground, up and down by the Ramps, from tile a to the first that will do; through as few buildings as can be, and those go)
    const from = new Map([[a, -1]]); let q = [a], late = []; while (q.length || late.length) { if (!q.length) { q = late; late = []; } const t = q.shift(); if (done(t)) { const l = []; for (let k = t; k >= 0; k = from.get(k)) l.push(k); return l; }
      for (const d of [1, -1, W, -W]) { const n = t + d; if (n < 0 || from.has(n) || Math.abs((n % W) - (t % W)) > 1 || !walkable(n) || !canStep(t, n)) continue; from.set(n, t); (S.bAt[n] && !done(n) ? late : q).push(n); } } return []; };
  const net = roadNet(q0).comp, home = new Set(buildingNets(L0)), up = way(T0.p[0], (t) => home.has(net[t]) && S.road[t] > 0); for (const t of up) if (S.bAt[t] && t !== T0.p[0]) destroyBuilding(getE(S.bAt[t]));
  pave(up); pave(way(T0.p[T0.p.length - 1], (t) => t === w.p[0])); S.roadVer = (S.roadVer || 0) + 1; S.planVer = (S.planVer || 0) + 1;
  S.uc.stir = 90; computeTerritory();
};
const top_ = () => { // (goods and robots again, so that orders keep finding something to do; every Foundry about to finish a robot)
  for (const P of S.players) { if (P.out || isWild(P.id)) continue; const L = getE(P.lander); if (!L || L.dead) continue; L.hp = 1; L.armor = armorMax(L); for (const g of ['cement', 'alloy', 'chip', 'fuel', 'ammo', 'fiber', 'stone', 'crystal']) L.stock[g] = Math.max(L.stock[g] || 0, 200); const n = S.bots.reduce((m, u) => m + (!u.dead && u.owner === P.id && isArmy(u) && !BOTS[u.type].special), 0); for (let k = n; k < 10; k++) addBot(P.id, k % 5 ? 'warbot' : 'railgunner', L.x + 1, L.y + 2).bat = 100; }
  for (const b of S.buildings) if (!b.dead && b.type === 'foundry') { for (const g in BDEFS.foundry.inp) b.stock[g] = 6; if (b.timer > 0) b.timer = Math.max(b.timer, BDEFS.foundry.work - 0.1); }
  if (typeof ucHeld === 'function' && S.uc && S.uc.open) for (const b of ucHeld()) if (b.built && b.armor > 2 && !b.fixLeft) b.armor = 2; // (something to mend)
};
/* What an honest page sends: order name: its arguments, for player p, picked from what is there now. */
{
  const mine = (p) => S.buildings.filter((b) => !b.dead && b.owner === p), bots = (p) => S.bots.filter((u) => !u.dead && u.owner === p), idOf = (l) => (l.length ? pick(l).id : 0), foe = (p) => S.players.find((P) => !P.out && !P.absent && !isWild(P.id) && foes(P.id, p)) || S.players[1 - p];
  const B = (p, f) => idOf(mine(p).filter((b) => !f || f(BDEFS[b.type], b))) || idOf(mine(p)), U = (p, f) => idOf(bots(p).filter((u) => f(BOTS[u.type], u))) || idOf(bots(p)), US = (p, f, n = 4) => { const l = bots(p).filter((u) => (f ? f(BOTS[u.type], u) : isArmy(u))), k = (rnd() * l.length) | 0; return l.slice(k).concat(l.slice(0, k)).slice(0, n).map((u) => u.id); };
  const TREE = (p) => { if (!S.forest) return 0; const L = getE(S.players[p].lander), l = S.forest.trees.map((t, k) => [L ? dist2(t[0], t[1], L.x, L.y) : 0, k]).filter(([, k]) => !S.forest.st[k]).sort((a, b) => a[0] - b[0]); return l.length ? l[(rnd() * Math.min(8, l.length)) | 0][1] : 0; }, LOGT = () => (S.forest ? +(pick(Object.keys(S.forest.log)) || 0) : 0);
  const EB = (p) => idOf(S.buildings.filter((b) => !b.dead && b.owner >= 0 && foes(b.owner, p))), EU = (p) => idOf(S.bots.filter((u) => !u.dead && u.owner >= 0 && foes(u.owner, p)));
  const at = (p, r = 14) => { const L = getE(S.players[p].lander) || { x: S.W >> 1, y: S.H >> 1 }; return [clamp(L.x + ((rnd() * 2 - 1) * r | 0), 0, S.W - 1), clamp(L.y + ((rnd() * 2 - 1) * r | 0), 0, S.H - 1)]; };
  const T = (p, r) => { const [i, j] = at(p, r); return tIdx(i, j); }, road = (p) => { const l = []; for (let t = 0; t < S.W * S.H; t++) if (S.road[t] && wayOwner(t) === p) l.push(t); return l.length ? pick(l) : T(p); }, xy = (t) => [t % S.W, (t / S.W) | 0];
  const line = (p, n) => { const [i, j] = at(p), l = []; for (let k = 0; k < n; k++) if (inMap(i + k, j)) l.push(tIdx(i + k, j)); return l; }, G = (p) => { const l = agList(p); return l.length ? pick(l).id : 0; }, C = (p) => { const l = agList(p).filter(cmdOn); return l.length ? pick(l).id : G(p); }, on = () => rnd() < 0.5;
  const F = (p) => { const E = getE(foe(p).lander) || { x: S.W >> 1, y: S.H >> 1 }; return [E.x, E.y]; }, station = (d) => d.station && !d.terminal, freight = (d) => d.rail, ferry = (d) => d.ferry;
  HONEST = {
    theater: (p) => { const a = [EB(p), (rnd() * 3) | 0, agList(p).map((g) => g.id)]; return S.players[p].staff && S.players[p].staff.t && S.players[p].staff.t.on && on() ? [...a, true] : a; }, staff: () => { const k = pick(['m', 'a', 's', 't']), w = pick(['on', 'aims', 'keep', 'back', 'open', 'hard']); return [k, w, w === 'aims' ? (rnd() * 256) | 0 : w === 'keep' ? (rnd() * 5) | 0 : rnd() < 0.8 ? 1 : 0]; }, staffSea: (p) => [pick(Object.keys(STAFF_SEA)), ...F(p)], staffNuke: () => [rnd() < 0.5],
    bombRoad: (p) => [U(p, (d) => d.bomber), ...xy(road(foe(p).id))],
    wear: () => [pick(["", ...Object.keys(SKINS)])], rivalDifficulty: () => [pick(Object.keys(DIFFICULTY))], lampColor: () => [pick(Object.keys(LAMP_COLORS))], contQuit: () => [], contCard: (p) => [(rnd() * 3) | 0, ...F(p)], lend: (p) => [idOf(S.players.filter((P) => P.id !== p)), on()], surrender: () => [],
    prio: (p) => [B(p), pick(['low', 'normal', 'high'])], smode: (p) => [B(p, (d) => d.store), pick(['normal', 'fill', 'empty'])], accept: (p) => [B(p, (d) => d.store), pick(['ore', 'ammo', 'chip'])], pmode: (p) => [B(p, (d) => d.roadworks), pick(['marked', 'all'])], autoSupply: (p) => [B(p, station), on()], keep: (p) => [B(p, (d) => d.store), 'ammo', pick([5, -5])], ammoKeep: (p) => [S.players[p].lander, 6], cap: (p) => [B(p, (d) => d.store), 'ore', pick([1, -1])],
    fmode: (p) => [B(p, (d) => d.bots), pick(['off', 'alt', 'worker'])], omode: (p) => [B(p, (d) => d.bots), pick(['turns', 'first'])], pause: (p) => [B(p, (d) => d.inp), on()], selfRun: (p) => [B(p, (d, b) => partsKind(b)), on()], selfRunAll: () => [on()], cancelMove: (p) => [B(p, (d, b) => b.moving)], pack: (p) => [B(p, (d) => d.mobile)], gate: (p) => [B(p, (d, b) => b.type === 'wall'), on()],
    mdAim: (p) => [B(p, (d) => d.mdriver), B(p, (d, b) => b.type === 'catcher')], mdKit: (p) => [B(p, (d) => d.mdriver), ...at(p, 20)], mdSend: (p) => [B(p, (d) => d.mdriver), 'alloy', on()], mdAuto: (p) => [B(p, (d) => d.mdriver)], mdReserve: (p) => [B(p, (d) => d.mdriver), 'alloy', 5], ferryLine: (p) => [B(p, (d) => d.port), B(p, (d) => d.port)],
    magLine: (p) => [B(p, (d) => d.magterm), ...at(p), ...(on() ? [null, null, [at(p)]] : on() ? at(p) : [])], magRebend: (p) => [B(p, (d) => d.magterm), B(p, (d) => d.magterm), [at(p)]], mastLine: (p) => [B(p, (d) => d.mast), B(p, (d) => d.mast)], airSupply: (p) => [B(p), on()], pipeToRefinery: (p) => [B(p, (d) => d.pump)], pipeToFuel: (p) => [B(p, fuelUser)],
    gprio: (p) => [B(p, (d) => d.mil), pick(['low', 'normal', 'high'])], keepW: (p) => [B(p, (d) => d.mil), pick([null, 0, 4])], keepWAll: () => [3], focus: (p) => [[B(p, canFocus), B(p, canFocus)], pick([0, EU(p), EB(p)])], hold: (p) => [B(p, (d) => d.mil), on()], sortie: (p) => [B(p, (d) => d.mil)], callWorker: (p) => [B(p)],
    keepWk: (p) => [B(p, (d, b) => crewHome(b)), 2], keepHl: (p) => [B(p, (d, b) => haulHome(b)), 2, ...pick([[], ['truck'], ['tanker'], ['hauler']])], uf: (p) => [B(p), on()], ufAll: () => [on()], ufCrates: () => [on()], keepStaff: (p) => [B(p, (d) => d.staff), on()],
    wfOrder: () => [pick([null, WF_ROWS.map((r) => r.k || r.key).filter(Boolean).reverse()])], wfPreset: () => [pick(Object.keys(WF_PRESETS))], wfRow: () => [pick(Object.keys(WF_ROW)), ...pick([['min', 2], ['cap', 3], ['cap', -1], ['pin', true]])], wfRebalance: () => [],
    rallyPost: (p) => [B(p, (d) => d.mil)], unstation: (p) => [B(p, (d) => d.mil)], station: (p) => [B(p, (d) => d.mil), pick([-1, 3])], limit: (p) => [B(p, (d) => d.make), pick([5, -5, 0])], demolish: (p) => [B(p, (d, b) => b.type === 'wall' || !b.built)], repair: (p) => [B(p)], seaGlass: (p) => [B(p, (d) => d.glass), on()], seaMendAll: (p) => [B(p, (d) => d.glass)], layRoad: (p) => [B(p)],
    yard: (p) => { const b = getE(B(p, (d) => d.yard)); return [b ? b.id : 0, b && BDEFS[b.type].yard ? pick(BDEFS[b.type].yard) : 'ferry', pick([1, 0])]; }, foundryOrder: (p) => [B(p, (d) => d.bots), pick(FOUNDRY_ORDER.filter((k) => !BOTS[k].special && !BOTS[k].sea && !BOTS[k].rail && !BOTS[k].air)), pick([1, 5, 0])], foundryMove: (p) => [B(p, (d) => d.bots), 'warbot', pick([1, -1]), FOUNDRY_ORDER.slice(0, 9)],
    trade: () => [], research: () => [pick(TECH_ORDER)], cancelResearch: () => [], refit: () => [pick(Object.keys(REFITS))], cancelRefit: () => [], evac: () => [],
    place: (p) => { const type = pick(BUILD_MENU); return [type, ...at(p), ...(BDEFS[type].lift ? [3] : BDEFS[type].mdriver ? ['ns'] : [])]; }, moveBuilding: (p) => [B(p, (d) => !d.wild), ...at(p), ...pick([[], ['ew']])], link: (p) => { const [i, j] = at(p); return [pick(['viaduct', 'ropeway']), i, j, clamp(i + 5, 0, S.W - 1), j]; },
    paths: (p) => [{ del: [road(p)], railDel: line(p, 2), ramps: [T(p)], walls: [[T(p), 'wall'], [T(p), 'gate']], add: line(p, 6), express: line(p, 5).map((t) => [t, 2]), rail: line(p, 6), pipeDel: line(p, 1), pipe: line(p, 4), clear: line(p, 5), clearDel: line(p, 2) }],
    terraform: (p) => [pick(TF_TOOLS), line(p, 4), 1], sluice: (p) => [B(p, (d) => d.sluice), on()], sap: (p) => [B(p, (d, b) => b.type === 'saphead'), line(p, 5)], bore: (p) => [U(p, (d) => d.tunneler), line(p, 7), on()], tunRun: () => [S.tunnels && S.tunnels.length ? pick(S.tunnels).id : 1, pick(['road', 'rail'])], survey: (p) => [U(p, (d) => d.tunneler)], boreStop: (p) => [U(p, (d) => d.tunneler)], hubLink: (p) => [T(p), S.ug ? (S.ug.c[0].y + S.ug.k) * S.W + S.ug.c[0].x : T(p)], hubOff: () => [S.hubs && S.hubs.length ? S.hubs[0].id : 1], hubPause: () => [S.hubs && S.hubs.length ? S.hubs[0].id : 1, on()], tunCancel: () => [S.tunnels && S.tunnels.length ? pick(S.tunnels).id : 1], tunBack: (p) => [U(p, (d) => d.tunneler)], tunLay: (p) => [B(p, (d) => d.portal), pick(['road', 'rail'])],
    breach: (p) => [U(p, (d) => d.tunneler)], detonate: (p) => [U(p, (d) => d.btruck)],
    ucDig: (p) => [U(p, (d) => d.tunneler)], ucHush: () => [pick([1, 0])], ucRoad: () => [idOf((S.tunnels || []).filter((w) => w.deep)) || 1], ucMend: () => [], coreFetch: (p) => [idOf((S.uc && S.uc.cores) || []) || 1, on() ? U(p, (d) => d.truck) : 0],
    roadCrew: () => [pick(ROAD_CREWS)], paveMark: (p) => [...xy(road(p)), on()], roadDir: (p) => [...xy(road(p)), 1 + ((rnd() * 5) | 0)], railSignal: (p) => at(p), junction: (p) => xy(road(p)),
    command: (p) => [on() ? US(p) : US(p, (d) => !d.sea && !d.air, 7), pick([() => ({ i: at(p)[0], j: at(p)[1] }), () => ({ i: F(p)[0], j: F(p)[1], queue: 1 }), () => ({ b: EB(p) }), () => ({ b: B(p, (d) => d.mil) }), () => ({ foe: EU(p) }), () => ({ b: B(p, (d) => d.repair), front: 1 }), () => ({ ew: 1, i: at(p)[0], j: at(p)[1] }), () => ({ ferry: U(p, ferry) }), () => ({ carrier: U(p, (d) => d.troop) }), () => ({ i: at(p)[0], j: at(p)[1], flag: 1 })])()],
    undoCommand: (p) => [US(p).map((id) => pick([[id, 'in', B(p, (d) => d.mil), 0, 0], [id, 'attack', EB(p), 0, B(p, (d) => d.mil)], [id, 'hold', ...at(p), null], [id, 'stand', ...at(p), { i: at(p)[0], j: at(p)[1] }], [id, 'free', 0, 0, null]]))],
    tow: (p) => [U(p, (d) => d.craft), S.space && S.space.rocks.length ? S.space.rocks[0].id : 1], squad: (p) => [U(p, (d) => d.craft), ...at(p, 20), pick([null, US(p)]), pick(['warbot', 'worker', null]), 4], capital: (p) => { const k = pick(['attack', 'hunt', 'hold', 'move', 'home']); return [US(p, (d) => d.capital || d.flagship), k, k === 'hunt' ? EU(p) : EB(p), ...at(p, 20)]; }, fyard: (p) => [U(p, (d) => d.flagship), pick(CAPITAL.flagship.yard), 1], wing: (p) => [US(p, (d) => d.gunship), pick([0, U(p, (d) => d.flagship)])],
    gunships: (p) => { const k = pick(['attack', 'hunt', 'hold', 'home']); return [US(p, (d) => d.gunship), k, k === 'hunt' ? EU(p) : EB(p), ...at(p, 20)]; }, outpost: (p) => [U(p, (d) => d.craft), ...at(p, 25)], craftHome: (p) => [U(p, (d) => d.craft)], subQuiet: (p) => [US(p, (d) => d.sub), on()],
    reefShot: (p) => { const t = S.reef ? pick(S.ocean.reef.wall) : 0; return [US(p, (d) => d.sub || d.flame), t % S.W, (t / S.W) | 0]; },
    iceShot: (p) => { const t = S.ice ? pick(rnd() < 0.3 ? S.ocean.ice.wall : iceTiles(1 + ((rnd() * (S.ice.st.length - 1)) | 0))) : 0; return [US(p, (d) => d.gunship), t % S.W, (t / S.W) | 0]; }, iceCut: (p) => { const t = S.ice ? pick(S.ocean.ice.wall) : 0; return [US(p, (d) => d.flame), t % S.W, (t / S.W) | 0]; },
    treeCut: (p) => [US(p, (d) => d.flame), TREE(p), (rnd() * 64) | 0], treeBurn: (p) => [US(p, (d) => d.flame), TREE(p)], trunkCut: (p) => [US(p, (d) => d.flame), LOGT()], trunkClear: () => [LOGT()],
    gemTurn: (p) => [rnd() < 0.2 ? [] : US(p, (d) => !d.sea && !d.air), S.geode ? pick([0, 1, 2, 6, 7, 8, 12, 12, 3]) : 0, ((rnd() * 9) | 0) - 1], gemShoot: (p) => { const m = pick(mine(p).filter((q) => BDEFS[q.type].mortar)); return [[...US(p, (d) => d.army), ...(m ? [m.id] : [])], S.geode ? pick([100, 101, 102, 103, 104, 105, 0, 1, 2, 6]) : 0]; },
    saltSpread: (p) => [rnd() < 0.2 ? [] : US(p, (d) => d.army), ...((t) => [t % S.W, (t / S.W) | 0])((rnd() * S.W * S.H) | 0)], saltFollow: (p) => { const q = S.salt && S.salt.tr.length && rnd() < 0.8 ? pick(S.salt.tr) : [0, 0, 0, 640, 640, 640, 640]; return [US(p, (d) => d.army), q[0] % S.W, (q[0] / S.W) | 0]; },
    saltBreak: (p) => { const m = pick(mine(p).filter((q) => BDEFS[q.type].mortar)); return [[...US(p, (d) => d.army), ...(m ? [m.id] : [])], m && rnd() < 0.5 ? m.y * S.W + m.x + pick([5, -5, 6 * S.W, -6 * S.W]) : (rnd() * S.W * S.H) | 0]; },
    deck: (p) => [S.stilt && rnd() < 0.9 ? pick(S.stilt.k.map((k, c) => c).filter((c) => [0, 1, 2, 3].some((d) => stiltNext(c, d) >= 0 && stiltOwn(stiltNext(c, d)) === p))) : (rnd() * 300) | 0, 1 + ((rnd() * 8) | 0)], takeCover: () => [],
    deckLegs: (p) => { const m = pick(mine(p).filter((q) => BDEFS[q.type].mortar)); return [[...US(p, (d) => d.ship || d.sub), ...(m ? [m.id] : [])], S.stilt ? pick(S.stilt.k.map((k, c) => c).filter((c) => S.stilt.k[c])) : 0]; },
    treeShoot: (p) => { const b = pick(mine(p).filter((q) => BDEFS[q.type].mortar)); return [b ? [b.id] : [], b && S.forest ? S.forest.trees.map((t, k) => [dist2(t[0], t[1], b.x + 1, b.y + 1), k]).sort((a, c) => a[0] - c[0])[(rnd() * 3) | 0][1] : 0]; },
    navy: (p) => { const k = pick(['move', 'hold', 'attack', 'escort', 'patrol', 'home']); return [US(p, (d) => d.destroyer), k, k === 'escort' ? U(p, (d) => d.sea) : pick([EB(p), EU(p)]), ...at(p, 25)]; },
    sail: (p) => [U(p, ferry), ...at(p, 25)], ferryBack: (p) => [U(p, ferry)], sailOut: (p) => [U(p, ferry)], embark: (p) => [U(p, ferry)], disembark: (p) => [U(p, ferry)], foundPort: (p) => [U(p, ferry), ...at(p, 30)], landing: (p) => [U(p, ferry), ...at(p, 30), 4], airdrop: (p) => { const m = on(); return [U(p, (d) => (m ? d.airship : d.air && !d.airship)), m ? 'mast' : pick(['outpost', 'warbot', 'worker']), ...at(p, 25)]; }, mastDropOff: (p) => [U(p, (d) => d.airship)],
    strike: (p) => [U(p, (d) => d.bomber), pick([EB(p), EU(p)]), ...pick([[], F(p)])], napalm: (p) => [U(p, (d) => d.bomber), ...F(p)], strikeCancel: (p) => [U(p, (d) => d.bomber)], scorch: (p) => [US(p, (d) => d.flame), ...at(p)], tideburn: (p) => [US(p, (d) => d.flame), ...at(p)], park: (p) => [US(p, (d) => !d.army), ...at(p)], grader: (p) => [US(p, (d) => d.grader), pick([{ i: at(p)[0], j: at(p)[1] }, { site: B(p, (d, b) => !b.built) }, { auto: 1 }])],
    baseMove: (p) => at(p, 14), baseSet: () => [], basePack: () => [], baseDrive: (p) => at(p, 14),
    crawl: (p) => [U(p, (d) => d.crawler), ...at(p)], deploy: (p) => [U(p, (d) => d.crawler)], yardAdd: (p) => [B(p, station)], trainArmor: (p) => [U(p, freight)], trainStream: (p) => [U(p, freight)], trainLong: (p) => [U(p, freight)], trainStrip: (p) => [U(p, freight), pick(TRAIN_UP_KS)], trainAssault: (p) => [U(p, freight), ...F(p), US(p)], trainAssaultOff: (p) => [U(p, freight)], trainCar: (p) => [U(p, freight), pick(CAR_KINDS)], trainDeploy: (p) => [U(p, freight), ...at(p, 20)], trainLay: (p) => [U(p, freight), on()], trains: (p) => { const w = pick(['stream', 'long', 'armor', 'car', 'strip', 'lay']); return [US(p, freight, 9), w, w === 'car' ? 'troop' : w === 'strip' ? 'armor' : w === 'lay' ? true : '']; },
    allyCmd: (p) => pick([() => [-1, 'attack', ...F(p), EB(p)], () => [-1, 'defend', ...at(p)], () => [2, 'goods', 'alloy'], () => [2, 'help'], () => [-1, 'hold'], () => [-1, 'cancel']])(), sendAttack: (p) => [EB(p), 3, ...pick([[], [true]])], fireMissile: (p) => [EB(p)], missileAt: (p) => [B(p, (d) => d.missile), ...F(p)], nukeAt: (p) => [B(p, (d) => d.nukeSilo), ...F(p)],
    lanceAim: (p) => [B(p, (d) => d.lance), ...F(p)], lanceReactor: (p) => [B(p, (d) => d.lance), on()], lanceStop: (p) => [B(p, (d) => d.lance)], liftCall: (p) => [B(p, (d) => d.lift), pick(Object.keys(LIFT.drops))], liftSend: (p) => [B(p, (d) => d.lift), 'alloy', on()], liftReserve: (p) => [B(p, (d) => d.lift), 'alloy', 5], liftDir: (p) => [B(p, (d) => d.lift), 4], gupBegin: (p) => [B(p, (d) => d.gup)], gupStop: (p) => [B(p, (d) => d.gup)], mandateAim: (p) => [B(p, (d) => d.mandate), foe(p).id], mandateStop: (p) => [B(p, (d) => d.mandate)],
    sunderAim: (p) => [B(p, (d) => d.sunder), ...F(p), pick(['deep', 'quake'])], sunderReactor: (p) => [B(p, (d) => d.sunder), on()], sunderStop: (p) => [B(p, (d) => d.sunder)], atmosStorm: (p) => [B(p, (d) => d.atmos), ...F(p)], atmosStormOff: (p) => [B(p, (d) => d.atmos)], levelAim: (p) => [B(p, (d) => d.lvl), T(p, 9)], levelRidge: (p) => [B(p, (d) => d.lvl), line(p, 5)], levelStop: (p) => [B(p, (d) => d.lvl)],
    rally: (p) => [...at(p, 20), pick([-1, 3])], hunt: (p) => [EU(p), 3], assault: (p) => [EB(p), pick([-1, 3])], recallRally: (p) => { const r = S.rallies.find((q) => q.owner === p); return [r ? r.id : 0]; }, recallAll: () => [], stand: (p) => [US(p)], recallBots: (p) => [US(p)], recycle: (p) => [pick([US(p, null, 1), idOf(bots(p))])], unrecycle: (p) => [U(p, (d, u) => u.recycleTo)], recycleSpare: () => [], callBack: (p) => [EB(p)],
    townStrip: () => [S.town && S.town.length ? S.town[0].id : 1, on()], damOrder: () => [0, pick(['wreck', 'mend']), on()], megaWreck: (p) => [idOf(S.buildings.filter((b) => !b.dead && BDEFS[b.type].mega && b.owner >= 0 && foes(b.owner, p))) || EB(p), on()], undoSite: (p) => [B(p, (d, b) => !b.built)], paint: (p) => [pick(PAINT.tools), line(p, 5)], bridgeSet: () => [0, on()],
    tradeRoute: (p) => [B(p, (d) => d.terminal), ...pick([['alloy', 'crystal'], [null, null]])], tradeEscort: (p) => [B(p, (d) => d.terminal), on()], scenSend: () => ['alloy'], scenDig: () => [], scenReserve: () => ['warbot'], shipLine: (p) => [U(p, (d) => d.airship), pick([0, B(p, (d) => d.mast)])],
    agNew: (p) => [US(p, null, 3)], agAdd: (p) => [G(p), US(p, null, 2)], agLeave: (p) => [US(p, null, 2)], agName: (p) => [G(p), pick(['Red Lances', ''])], agSize: (p) => [G(p), 12], agPrio: (p) => [G(p), pick([1, -1])], agHome: (p) => [G(p), ...pick([[B(p, (d) => d.mil)], [0, ...at(p)]])], agOrder: (p) => pick([() => [G(p), 'hold', []], () => [G(p), 'defend', [at(p)], 6], () => [G(p), 'patrol', [at(p), at(p)]], () => [G(p), 'attack', [F(p)]], () => [G(p), 'follow', [], 0, G(p)], () => [G(p), 'raid', [F(p)], 8, 0, 1]])(),
    cmdSet: (p) => pick([() => [0, US(p), 'push', [F(p)], EB(p), 1], () => [G(p), [], 'line', [at(p), at(p)], 0, -1], () => [0, US(p), 'front', [at(p)], 0, 2], () => [G(p), US(p, null, 2), 'adv', [at(p, 20), at(p, 20)], 0, 0], () => [C(p), [], 'harass', [F(p)], 0, 1], () => [C(p), [], 'area', [at(p), at(p, 12), at(p, 12)].slice(0, pick([2, 3])), 0, 1], () => [C(p), [], 'fall', [at(p), at(p)], 0, 1], () => [C(p), [], 'escort', [at(p)], 0, 1], () => [0, US(p), 'push', [F(p)], 0, 1, [at(p), at(p, 20)]]])(), cmdSend: (p) => [C(p), 1], cmdIgnore: (p) => [C(p), 1], cmdStyle: (p) => [C(p), (rnd() * 3) | 0], cmdShare: (p) => [C(p), 40], cmdDismiss: (p) => [C(p)],
    agBeh: (p) => [G(p), ...pick([[25, null, null], [null, 1, null], [null, null, pick(['agg', 'def', 'hold'])]])], agRide: (p) => [G(p), pick([1, 0])], agReinf: (p) => [G(p), pick([1, 0])], agRaidRep: (p) => [G(p), pick([1, 0])], agResume: (p) => [G(p)], agBack: (p) => [G(p)], agDisband: (p) => [G(p)], tcDrive: (p) => [U(p, (d) => d.troop), ...at(p)], tcWorkers: (p) => [U(p, (d) => d.troop)], tcArmy: (p) => [U(p, (d) => d.troop)], tcOut: (p) => [U(p, (d) => d.troop)], tcHome: (p) => [U(p, (d) => d.troop)],
  };
}
/* The wrong values, for player p. */
const WRONG = [
  ['another\\'s building', (p) => { const l = S.buildings.filter((b) => !b.dead && b.owner >= 0 && b.owner !== p); return l.length ? pick(l).id : 0; }], ['another\\'s robot', (p) => { const l = S.bots.filter((u) => !u.dead && u.owner >= 0 && u.owner !== p); return l.length ? pick(l).id : 0; }],
  ['a building of its own', (p) => { const l = S.buildings.filter((b) => !b.dead && b.owner === p); return l.length ? pick(l).id : 0; }], ['a robot of its own', (p) => { const l = S.bots.filter((u) => !u.dead && u.owner === p); return l.length ? pick(l).id : 0; }], ['a dead one', () => DEAD], ['an id not there', () => 99999999],
  ['an id nothing has yet', () => S.nextId + 2], ['0', () => 0], ['-1', () => -1], ['a fraction', () => 7.5], ['NaN', () => NaN], ['Infinity', () => Infinity], ['a huge number', () => 1e300], ['2^31', () => 2147483648], ['no text', () => ''], ['a word', () => 'x'], ['a number as text', () => '7'], ['__proto__', () => '__proto__'], ['constructor', () => 'constructor'], ['length', () => 'length'], ['markup', () => '<b>"'], ['a long text', () => 'abc '.repeat(5000)],
  ['an empty list', () => []], ['a list in a list', () => [[]]], ['a list of nothings', () => [null, null, null]], ['a long list', (p) => { const id = WRONG[2][1](p); return Array.from({ length: 4000 }, (e, k) => (k & 1 ? k : id)); }], ['an object', () => ({ i: 'x', length: 9 })], ['an object with a __proto__', () => JSON.parse('{"__proto__":{"i":3,"queue":1},"b":{},"i":[4],"j":null}')], ['null', () => null], ['nothing', () => undefined], ['true', () => true], ['false', () => false],
];
/* Everything in the honest arguments a wrong value can go in place of: the arguments, and what is in their lists and objects (the first two of a list). */
const slots = (args) => { const out = []; const go = (v, path, d) => { if (path.length) out.push(path); if (d > 3 || !v || typeof v !== 'object') return; for (const k of Array.isArray(v) ? [...v.keys()].slice(0, d ? 2 : 9) : Object.keys(v)) go(v[k], [...path, k], d + 1); }; go(args, [], 0); return out; };
const spoil = (args, path, v) => { const a = JSON.parse(JSON.stringify(args)); let o = a; for (const k of path.slice(0, -1)) o = o[k]; o[path[path.length - 1]] = v; return a; };
/* Everybody else's things, and the ground, as text: what no order of p's may change there and then. */
const others = (p) => JSON.stringify([S.buildings, S.bots].map((l) => l.filter((e) => !e.dead && e.owner >= 0 && e.owner !== p && !allies(e.owner, p)))) + JSON.stringify(S.players.filter((P) => P.id !== p && !allies(P.id, p)).map((P) => ({ ...P, stats: 0 }))) + (S.uc ? JSON.stringify(S.uc.digs.filter((d) => d.o !== p)) : '');
// (but for the moment a robot was last near danger: worked out for every robot whenever the game moves)
const dull = (s) => s.replace(/,?"dg(T|X|Y|Vx|Vy)":[^,}]*/g, '');
// (whoever builds first on a tile two colonies planned has it: the other's plan is called off, and what it cost comes back to it, PLAN_X. That is all that may come)
let BACK = 0, BY = -1;
{ const f = refundRoad; refundRoad = (o, ...a) => { if (o !== BY) BACK++; return f(o, ...a); }; }
const paidBack = (s) => dull(s).replace(/"(roadCredit|stock)":\{[^}]*\}/g, '');
const whole = () => JSON.stringify([S.buildings, S.bots, S.players, S.agroups, S.rallies, S.sig, S.tunnels, S.junPlan, S.missiles]) + [S.road, S.plan, S.railPlan, S.pipePlan, S.rail, S.clr, S.paveMark].map(sumOf).join();
const sumOf = (a) => { let h = 7; if (a) for (let k = 0; k < a.length; k++) h = (h * 31 + a[k]) | 0; return h; };
const ground = () => [S.terrain, S.elev, S.res].map(sumOf).join();
// (orders whose very point is somebody else's: giving up, an enemy megastructure marked for demolition, the host's level for the computer colonies)
const MEANT = { surrender: 1, megaWreck: 1, rivalDifficulty: 1 };
/* One order, sent as the wire brings it (or, raw, as a page of its own runs it), and what came of it: '' or what is wrong. */
const sent = (p, name, args, raw) => {
  settlePlans(); // (what others have planned and can pay for by now is paid with anybody's next order: not this one's doing)
  const a = raw ? args : JSON.parse(JSON.stringify(args)), look = !MY && !MEANT[name]; // (looked at in the first copy alone: it is slow)
  const o = look ? LAST && LAST[0] === p && LAST[1] === S.tick ? LAST[2] : others(p) : '', g = MY ? '' : GROUND === null ? ground() : GROUND;
  WARN.length = 0; BACK = 0; BY = p;
  const t0 = performance.now(); applyOrder(p, name, a, p); BY = -1; const dt = performance.now() - t0; const T = TIMES[name] || (TIMES[name] = [0, 0, 0]); T[0]++; T[1] += dt; T[2] = Math.max(T[2], dt);
  if (WARN.length) { LAST = GROUND = null; return 'threw inside: ' + WARN[0]; }
  const o2 = look ? others(p) : ''; LAST = look ? [p, S.tick, o2] : null; const g2 = GROUND = MY ? '' : ground();
  const plain = BACK ? paidBack : dull;
  if (o !== o2 && plain(o) !== plain(o2)) { let k = 0; while (o[k] === o2[k]) k++; return 'changed somebody else\\'s: ' + o.slice(Math.max(0, k - 60), k + 40) + ' -> ' + o2.slice(Math.max(0, k - 20), k + 40); }
  return g !== g2 && name !== 'tunCancel' ? 'changed the ground there and then' : ''; // (Cancel on a shaft robots can't walk yet drops it at once)
};
const step = (n) => { LAST = GROUND = null; for (let k = 0; k < n; k++) simStep(SIM_STEP); };
const say = (v) => { const s = JSON.stringify(v, (k, x) => (x === undefined ? 'undefined' : typeof x === 'number' && !Number.isFinite(x) ? String(x) : x)) || String(v); return s.length > 160 ? s.slice(0, 160) + '...' : s; };
`;

const GAMES = {
  versus: [`newGame({ shape: 0, size: 1, seed: 4211, players: 4, teams: true, humans: [0, 2], mode: 'versus', difficulty: 'normal', murmur: 'active', upgrades: 'full', nuke: true, mega: true, victory: 'capture' }); PEOPLE = [0, 2];`],
  world: [`newGame({ shape: SHAPE_PRESETS.findIndex((s) => s.world), seed: 5, size: 1, rough: 2, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'active', events: true, nuke: true, mega: true, victory: 'territories', supply: true, upgrades: 'full' });`],
  caves: [`newGame({ shape: 0, size: 2, seed: 11, rich: 2, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', moveBase: true, caves: true, upgrades: 'full' });`, `for (const p of PEOPLE) { const L = getE(S.players[p].lander); for (const c of S.ug.c) c.kn[p] = Math.max(c.kn[p], 2); }`],
  sea: [`newGame({ seed: 21, mode: 'versus', events: false, murmur: 'off', size: 2, players: 2, humans: [0, 1], upgrades: 'full', shape: SHAPE_PRESETS.findIndex((p) => p.name === 'Long Haul: Seas') });`],
  void: [`newGame({ seed: 5, mode: 'versus', shape: SHAPE_PRESETS.findIndex((s) => s.vfleet), size: 1, players: 2, humans: [0, 1], upgrades: 'full' });`],
  titan: [`newGame({ shape: 0, size: 2, seed: 17, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', upgrades: 'full', advanced: true });`,
    `S.time = ADV.at + 5; for (const p of PEOPLE) Object.assign(getE(S.players[p].lander).stock, { titanium: 60, plate: 30, mparts: 30 });`],
  battle: [`const run = contNewRun({ seed: 11, callsign: 1, difficulty: 'hard' }), t = CONT_MAP.ix.redwash, side = run.sides.findIndex((s) => s.cs === 3); run.groups = [{ id: 1, side: 0, at: t, stars: 2, xp: 0 }, { id: 2, side, at: t, stars: 2, xp: 0 }]; Object.assign(run.t[t], { owner: side, fort: 1, murmur: 0, res: null });
    newGame({ ...contBattleOptions(run, contNewBattle(run, t, 'assault', [0, side], side, { 0: [1], [side]: [2] }, {}), 2) }); for (const P of S.players) P.ai = false;`, `for (const p of PEOPLE) { const L = getE(S.players[p].lander); addBot(p, contUnitOf(p), L.x + 1, L.y + 2); }`],
  ice: [`newGame({ shape: SHAPE_PRESETS.findIndex((s) => s.ice), size: 1, seed: 11, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', upgrades: 'full' });`,
    `for (const p of PEOPLE) { const L = getE(S.players[p].lander); for (let k = 0; k < 2; k++) { addBot(p, 'torch', L.x, L.y).bat = 100; const u = addBot(p, 'pike', L.x + 1, L.y + 1); u.bat = 100; u.torp = 6; } preBuild(p, 'subpen', L.x, L.y, { reach: 20 }); preBuild(p, 'mortar', L.x, L.y, { reach: 20 }); } for (const b of S.buildings) if (BDEFS[b.type].glass && !b.gl) seaUp(b);`],
  reef: [`newGame({ shape: SHAPE_PRESETS.findIndex((s) => s.reef), size: 1, seed: 11, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', upgrades: 'full' });`,
    `for (const p of PEOPLE) { const L = getE(S.players[p].lander); for (let k = 0; k < 2; k++) { addBot(p, 'torch', L.x, L.y).bat = 100; const u = addBot(p, 'pike', L.x + 1, L.y + 1); u.bat = 100; u.torp = 6; } preBuild(p, 'subpen', L.x, L.y, { reach: 20 }); preBuild(p, 'mortar', L.x, L.y, { reach: 20 }); } for (const b of S.buildings) if (BDEFS[b.type].glass && !b.gl) seaUp(b);`],
  forest: [`newGame({ shape: SHAPE_PRESETS.findIndex((s) => s.forest), size: 1, seed: 11, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', upgrades: 'full' });`,
    `for (const p of PEOPLE) { const L = getE(S.players[p].lander); for (let k = 0; k < 4; k++) { const u = addBot(p, 'torch', L.x, L.y); u.bat = 100; u.fuel = 100; } preBuild(p, 'mortar', L.x, L.y, { reach: 20 }); } [3, 8, 15].forEach((k) => { woodFell(k, 0.4 + k, 0); }); step(100);`],
  geode: [`newGame({ shape: SHAPE_PRESETS.findIndex((s) => s.geode), size: 1, seed: 11, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', upgrades: 'full' });`,
    `for (const p of PEOPLE) { const L = getE(S.players[p].lander); for (let k = 0; k < 4; k++) { const u = addBot(p, 'warbot', L.x, L.y); u.bat = 100; u.ammo = botMag('warbot', p); } preBuild(p, 'mortar', L.x, L.y, { reach: 20 }); } S.geode.a[12] = 2; S.geode.n++; gemFuse(106, 0, 0); step(100);`],
  salt: [`newGame({ shape: SHAPE_PRESETS.findIndex((s) => s.salt), size: 1, seed: 11, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', upgrades: 'full' });`,
    `for (const p of PEOPLE) { const L = getE(S.players[p].lander); for (let k = 0; k < 6; k++) { const u = addBot(p, 'warbot', L.x, L.y); u.bat = 100; u.ammo = botMag('warbot', p); } preBuild(p, 'mortar', L.x, L.y, { reach: 20 }); } saltBreak([20, 24, 28].map((x) => 30 * S.W + x)); for (const [p, y] of [[0, 28], [1, 43]]) { const u = addBot(p, 'hauler', 20, y); for (let k = 0; k < 8; k++) { u.x = 20.5 + k; u.y = y + 0.5; saltWalkTick(); } } step(100);`],
  storm: [`newGame({ shape: SHAPE_PRESETS.findIndex((s) => s.stilts), size: 1, seed: 11, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', upgrades: 'full' });`,
    `for (const p of PEOPLE) { const L = getE(S.players[p].lander), h = stiltOf(L.x, L.y), s = L.y < S.H / 2 ? 1 : -1; for (const n of [2, 3]) stiltSet(h + s * n * S.stilt.cw, 1, p); for (let k = 0; k < 6; k++) { const u = addBot(p, 'warbot', L.x, L.y); u.bat = 100; u.ammo = botMag('warbot', p); } Object.assign(L.stock, { cement: 90, alloy: 60 }); preBuild(p, 'mortar', L.x, L.y, { reach: 20 }); preBuild(p, 'port', L.x, L.y, { reach: 20 }); const [x, y] = stiltMid(h + s * 4 * S.stilt.cw); const d = addBot(p, 'destroyer', x, y); d.fuel = 100; d.ammo = 20; } S.stilt.wv.at = S.time + 20; step(100);`],
  deep: [`newGame({ shape: 0, size: 2, seed: 11, rich: 2, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'active', caves: true, upgrades: 'full', nuke: true });`, 'deepen();'],
  // (Blackrock: a Tunneler near the end of its dig, for the breaching charge, and Warhead Haulers)
  rock: [`newGame({ shape: SHAPE_PRESETS.findIndex((s) => s.rock), size: 1, seed: 11, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', upgrades: 'full', nuke: true });`,
    `for (const p of PEOPLE) { const L = getE(S.players[p].lander), W = S.W, tn = S.bots.find((u) => u.owner === p && u.type === 'tunneler'); Object.assign(L.stock, { fuel: 200, ammo: 60 }); for (let k = 0; k < 3; k++) addBot(p, 'bombtruck', L.x, L.y);
      const C = S.ug.c.filter((c) => !S.brock.homes.includes(c.id)).sort((a, b) => dist2(a.x, a.y + S.ug.k, L.x, L.y) - dist2(b.x, b.y + S.ug.k, L.x, L.y))[1], gx = C.x, gy = C.y + S.ug.k; C.kn[p] = 1;
      const from = ugTiles(S.ug.c[S.brock.homes[p] - 1]).filter((t) => !tunEndWhy(t) && S.zone[t] === botZone(tn)).sort((a, b) => dist2(a % W, (a / W) | 0, gx, gy) - dist2(b % W, (b / W) | 0, gx, gy))[0], rt = [from]; let x = from % W, y = (from / W) | 0;
      while (x !== gx || y !== gy) { if (x !== gx) x += Math.sign(gx - x); else y += Math.sign(gy - y); rt.push(tIdx(x, y)); } for (let q = 1; q < rt.length - 1; q++) rt[q] = ugFold(rt[q]);
      applyOrder(p, 'bore', [tn.id, rt, 0]); }
    for (let k = 0; k < 30 * 900 && !S.bots.some((u) => !u.dead && u.owner === 0 && u.type === 'tunneler' && !brockBreachWhy(0, u)); k++) simStep(SIM_STEP);`],
};

// (a copy is one big function's insides: three times as quick as a vm context, whose globals are slow)
const make = new Function('sfx', 'console', 'WARN', `'use strict';\n${FILES.map((f) => fs.readFileSync(path.join(JS, f + '.js'), 'utf8')).join('\n')}\n${LIB}\nreturn (code) => eval('(() => { ' + code + ' })()');\n//# sourceURL=terrafall.js`);
/* Orders that find nothing to do but in one kind of game: every wrong value there. */
const HOME = {};
const HOME_OF = (game) => Object.keys(HOME).filter((name) => HOME[name] === game);
for (const [game, list] of Object.entries({ void: 'tow squad capital fyard wing gunships outpost craftHome', sea: 'sail ferryBack sailOut embark disembark foundPort landing navy ferryLine', caves: 'bore survey boreStop hubLink hubPause hubOff tunBack tunLay tunRun tunCancel', deep: 'ucDig ucHush ucRoad ucMend', battle: 'contCard contQuit', ice: 'iceShot iceCut seaGlass seaMendAll subQuiet', reef: 'reefShot', forest: 'treeCut treeBurn trunkCut treeShoot trunkClear', geode: 'gemTurn gemShoot', salt: 'saltSpread saltFollow saltBreak', storm: 'deck takeCover deckLegs', rock: 'breach detonate' })) for (const name of list.split(' ')) HOME[name] = game;
const JOIN = 'ME = PEOPLE[MY]; MP.on = true; MP.humans = PEOPLE.slice(); MP.ctl = new Map();'; // (each copy is one person's page in a multiplayer game)
const mk = (me) => { const warn = [], c = make(() => {}, { log() {}, error() {}, warn(...a) { warn.push(a.join(' ')); } }, warn); c(`MY = ${me};`); return c; };
const run = (c, code) => { const r = c(code); return r === undefined ? null : JSON.parse(JSON.stringify(r)); };
let fails = 0;
const check = (name, ok, info) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || info === undefined || info === '' ? '' : '\n       ' + (Array.isArray(info) ? info.join('\n       ') : String(info)))); };

const T0 = Date.now(), LOG = process.argv.includes('--log') ? (...a) => console.error(((Date.now() - T0) / 1000).toFixed(1), ...a) : () => {};
LOG.on = process.argv.includes('--log');
let sentAll = 0;
const refused = new Set(), did = new Set();
for (const [game, [start, more]] of Object.entries(GAMES)) {
  if (ONLY.length && !ONLY.includes(game)) continue;
  const A = mk(0), B = mk(1), C = mk(0), t0 = Date.now();
  const both = (code) => { const a = run(A, code), b = run(B, code); return [a, b]; };
  const bad = [], note = (s) => { if (bad.length < 12) bad.push(s); };
  try {
    run(A, `${start} ${JOIN} for (const P of S.players) P.aiT = 1e9; for (const p of PEOPLE) stuff(p); ${more || ''} const V = addBot(PEOPLE[0], 'worker', 5, 5); killBot(V); DEAD = V.id; step(60);`);
    run(B, `${start.includes('PEOPLE = ') ? start.slice(start.indexOf('PEOPLE = ')) : ''} DEAD = ${run(A, 'return DEAD;')}; deserializeGame(${JSON.stringify(run(A, 'return serializeGame();'))}); ${JOIN}`);
  } catch (e) { check(`${game}: set up`, false, e.stack.split('\n').slice(0, 4)); continue; }
  LOG(game, 'set up');
  const saves = () => { // (the game as it stands: alike on both, and it saves and loads to the same fingerprint)
    let a, b; try { [a, b] = both('return hashState() >>> 0;'); } catch (e) { return 'its fingerprint can\'t be taken: ' + e.message; }
    if (a !== b) return 'the two pages differ';
    let why = '';
    try { const text = run(A, 'return serializeGame();'); why = run(C, `try { deserializeGame(${JSON.stringify(text)}); return hashState() >>> 0; } catch (e) { return "the save won't load: " + e.message; }`); } catch (e) { return 'the game won\'t save: ' + e.message; }
    return why === a ? '' : typeof why === 'string' ? why : 'the save loads to another fingerprint';
  };
  /** Orders in both copies: what an order is comes from the game as it stands and the seeded numbers, the same in both. */
  const give = (code) => { let r; try { r = both(code); } catch (e) { note(`an order: ${e.message} ${(e.stack || '').split('\n')[1] || ''}`); return null; } return r[0]; };
  const go = (n, what) => { try { both(`top_(); step(${n});`); return true; } catch (e) { note(`a step of the game threw after ${what}: ${e.message} ${(e.stack || '').split('\n').slice(1, 4).map((s) => s.trim()).join(' < ')}`); return false; } };
  const names = run(A, 'return Object.keys(ORDERS);'), missing = names.filter((n) => !run(A, `return !!HONEST["${n}"];`));
  if (game === 'versus') check(`every order there is has its line here (${names.length})`, !missing.length, missing.join(', '));
  let ok = true, n = 0;
  // Every order as an honest page sends it, both sides (in the first game twice over), the game going on between.
  for (let r = 0; r < (game === 'versus' ? 2 : 1) && ok; r++) for (const name of names) {
    if (name === 'surrender' || missing.includes(name)) continue;
    const why = give(`Q = ${r * 7919 + n * 31 + 1}; const h0 = ${r} || MY ? 0 : whole(), out = []; for (const p of PEOPLE) { const a = HONEST["${name}"](p); if ("${name}" !== 'paint' && typeof orderFits === 'function' && !orderFits(p, "${name}", JSON.parse(JSON.stringify(a)))) out.push('refused ' + say(a)); const w = sent(p, "${name}", a); if (w) out.push(w + ' ' + say(a)); } return [out, !!h0 && whole() !== h0];`);
    n += 2;
    if (why) { if (why[1]) did.add(name); for (const w of why[0]) { if (w.startsWith('refused')) refused.add(`${name}: ${w}`); else note(`${name} (honest): ${w}`); } }
    if (SLOW) { const w = saves(); if (w) { note(`after ${name} (honest): ${w}`); ok = false; break; } }
    if (n % 40 === 0 && !(ok = go(10, 'honest orders'))) break;
  }
  if (ok) { const w = saves(); if (w) note(`after the honest orders: ${w}`); }
  LOG(game, 'honest orders done', n);
  if (game === 'deep' && names.includes('ucDig')) { const l = HOME_OF('deep').filter((name) => !did.has(name)); check('deep: each order of the great cavern did something there', !l.length, l.join(', ')); }
  // Then each value of each spoiled, by every wrong one.
  const W = run(A, 'return WRONG.length;'), cases = [];
  for (const name of names) if (!missing.includes(name) && name !== 'surrender') { const k = Math.max(1, ...[1, 2, 3, 4, 5, 6].map((s) => run(A, `Q = ${s * 977}; return slots(HONEST["${name}"](PEOPLE[0])).length;`))); for (let s = 0; s < k; s++) for (let w = 0; w < W; w++) cases.push([name, s, w]); }
  let k = 0, q = 12345;
  for (let i = cases.length - 1; i > 0; i--) { q = (q * 1103515245 + 12345) & 0x7fffffff; const j = q % (i + 1); [cases[i], cases[j]] = [cases[j], cases[i]]; }
  LOG(game, cases.length, 'cases');
  const nth = Object.keys(GAMES).indexOf(game), list = cases.filter(([name, s, w]) => (HOME[name] ? HOME[name] === game : (names.indexOf(name) + s * W + w) % SHARE === nth % SHARE)), size = 120;
  for (; k < list.length && ok; k += size) {
    const part = list.slice(k, k + size), last = `orders ${k} to ${k + part.length} (${[...new Set(part.map((c) => c[0]))].join(', ')})`;
    // (all of a part from one side, the other side's next; every fourth part as a page's own values, not the wire's)
    const batch = SLOW ? part.map((c) => [c]) : [part];
    for (const cs of batch) {
      const why = give(`const p = PEOPLE[${(k / size) % 2}], out = []; for (const [name, s, w] of ${JSON.stringify(cs)}) { Q = s * 1009 + w * 9176 + ${k} + 1; const a = HONEST[name](p), at = slots(a), path = at[s % Math.max(1, at.length)]; const v = WRONG[w][1](p), b = path ? spoil(a, path, v) : [v]; const r = sent(p, name, b, ${(k / size) % 4 === 3}); if (r) out.push(name + ' with ' + WRONG[w][0] + ' at [' + (path || [0]).join('.') + '] ' + say(b) + ': ' + r); } return out;`);
      n += cs.length;
      if (why) for (const w of why) note(w);
      if (SLOW) { const w = saves(); if (w) { note(`after ${cs[0][0]}, value ${cs[0][1]}, ${run(A, `return WRONG[${cs[0][2]}][0];`)}: ${w}`); ok = false; break; } }
    }
    if (!(ok = ok && go(6, last))) break;
    if (run(A, 'return S.winner;') >= 0) { note('the game was won: ' + last); break; }
    if ((k / size) % 5 === 4) { const w = saves(); if (w) { note(`after ${last}: ${w}`); break; } }
  }
  if (ok && !bad.length) { go(300, 'the last orders'); const w = saves(); if (w) note(`at the end: ${w}`); }
  if (LOG.on) LOG(game, 'slowest orders (times, ms each, most):', Object.entries(run(A, 'return TIMES;')).sort((a, b) => b[1][1] - a[1][1]).slice(0, 14).map(([k, t]) => `${k} ${t[0]} ${(t[1] / t[0]).toFixed(1)} ${t[2].toFixed(0)}`).join(', '));
  sentAll += n;
  check(`${game}: ${n} orders from both sides, right and wrong ones: nothing threw, nobody else's things changed, the pages alike, the game saved and loaded alike (${((Date.now() - t0) / 1000).toFixed(0)} s)`, !bad.length && n > 0, bad);
}
if (sentAll) {
  // Every order has its line in the checks, and none refuses what an honest page sends.
  const lines = run(mk(0), "return typeof ORDER_ARGS === 'undefined' ? null : [Object.keys(ORDERS).filter((n) => !ownKey(ORDER_ARGS, n)), Object.keys(ORDER_ARGS).filter((n) => !ownKey(ORDERS, n))];");
  check('every order has its line in ORDER_ARGS, and no line is of an order there isn\'t', !!lines && !lines[0].length && !lines[1].length, lines ? lines.join(' / ') : 'no ORDER_ARGS');
  const more = lines ? run(mk(0), 'return Object.keys(ORDERS).filter((n) => ORDERS[n].length - 1 > ORDER_ARGS[n].split(" ").filter(Boolean).length);') : [];
  check('no order reads an argument its line has no word for (it wouldn\'t get it: orderArgs)', !more.length, more.join(', '));
  check('no order an honest page sends is refused', !refused.size, [...refused].slice(0, 12));
}

/* The Bot Foundry told to build a robot kind there is none of: it stopped every page as soon as the Foundry was done with its robot. */
if (!ONLY.length || ONLY.includes('fmode')) {
  const A = mk(0); let why = '';
  try {
    why = run(A, `newGame({ shape: 0, size: 0, seed: 3, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off' }); ${JOIN}
      const L = getE(S.players[1].lander), F = preBuild(1, 'foundry', L.x, L.y, { reach: 20 }), G = preBuild(1, 'minigun', L.x, L.y, { reach: 20 }); for (let n = 0; n < 6; n++) addBot(1, 'worker', F.x, F.y + 1).bat = 100; step(300);
      for (const bad of ['nosuch', '__proto__', 'constructor', 'nest', 'scuttler', 5, {}, ['worker'], null, true, NaN]) {
        applyOrder(1, 'fmode', [F.id, bad], 1); for (const k of ['prio', 'smode', 'pmode', 'gprio', 'omode']) for (const b of [F, G, L]) applyOrder(1, k, [b.id, bad], 1);
        for (let k = 0; k < 60; k++) { if (k === 30) applyOrder(1, 'foundryOrder', [F.id, 'warbot', 1], 1); for (const g in BDEFS.foundry.inp) F.stock[g] = 6; if (k % 20 === 0) F.timer = BDEFS.foundry.work; simStep(SIM_STEP); hashState(); }
        checkSave(JSON.parse(serializeGame()));
      }
      return S.players[1].madeBots && sumValues(S.players[1].madeBots) > 8 ? '' : 'it built nothing: ' + F.status;`);
  } catch (e) { why = `${e.message} ${(e.stack || '').split('\n').slice(1, 3).map((l) => l.trim()).join(' < ')}`; }
  check('a robot kind that doesn\'t exist, for the Bot Foundry (and every other panel word that doesn\'t): the game goes on', !why, why);
}

const said = (e) => `${e.message} ${(e.stack || '').split('\n').slice(1, 3).map((l) => l.trim()).join(' < ')}`;
const PLAIN = `newGame({ shape: 0, size: 1, seed: 8, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off' });`;

/* A factory off the roads, supplied by air from a place that holds its good itself: what each has to keep asked for the other's, round and round. */
if (!ONLY.length || ONLY.includes('air')) {
  const from = [['an Airfield', PLAIN, 'airfield', 'cargoplane', 'armory', 'ammo'], ['a Launch Pad', GAMES.void[0], 'launchpad', 'shuttle', 'armory', 'ammo'], ['a Launch Pad (Fuel)', GAMES.void[0], 'launchpad', 'shuttle', 'refinery', 'fuel'],
    ['a Sub Pen', `newGame({ seed: 5, mode: 'versus', shape: SHAPE_PRESETS.findIndex((s) => s.ocean), size: 1, players: 2, humans: [0, 1] });`, 'subpen', 'cargosub', 'armory', 'ammo']];
  const bad = [];
  for (const [name, start, pad, craft, plant, good] of from) {
    let why = '';
    try {
      why = run(mk(0), `${start} ${JOIN} const L = getE(S.players[1].lander), A = preBuild(1, '${pad}', L.x, L.y, { reach: 30 }), M = preBuild(1, '${plant}', L.x + 3, L.y, { reach: 34 }); A.stock.fuel = 20; A.stock.${good} = 12;
        const u = addBot(1, '${craft}', A.x, A.y); u.home = A.id; enterBuilding(u, A); applyOrder(1, 'airSupply', [M.id, true], 1); step(300); return M.airSupply && airBaseNear(1, M.x, M.y) === A && stockLimit(M) < Infinity ? '' : 'it is not supplied by air';`);
    } catch (e) { why = said(e); }
    if (why) bad.push(`${name}: ${why}`);
  }
  check('a factory with a stock limit, supplied by air from an Airfield, Launch Pad or Sub Pen that holds the same good: the game goes on', !bad.length, bad);
}

/* Titanium's goods and buildings in a game without it: refused; with it, not. */
if (!ONLY.length || ONLY.includes('titan')) {
  const got = (more) => run(mk(0), `newGame({ shape: 0, size: 1, seed: 8, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off'${more} }); ${JOIN} S.time = ADV.at + 5; const L = getE(S.players[1].lander), F = preBuild(1, 'foundry', L.x, L.y, { reach: 20 });
    return [...ADV_GOODS.map((g) => (applyOrder(1, 'keep', [L.id, g, 5], 1), !!(L.keep && L.keep[g]))), applyOrder(1, 'selfRun', [F.id, true], 1) || false, applyOrder(1, 'selfRunAll', [true], 1) || false];`).join();
  const off = got(''), on = got(', advanced: true');
  check('without Titanium in the game, orders for its goods do nothing; with it they do', off === 'false,false,false,false,false' && /^true,true,true,.*true$/.test(on), `${off} / ${on}`);
}

/* Two pages and a stand-in for the relay: `code` runs on both once the game is laid out. What is put in `extra` (JSON text) goes along in page 1's next packet, whatever it is; `odd` makes page 1's packets what it sends (a list of them). */
const duo = (start, code = '', odd = null) => {
  const D = [mk(0), mk(1)], wire = [], extra = []; let seq = 0;
  for (const [k, d] of D.entries()) { d(`${start} ${code} ME = ${k};`); d(`return (send) => mpStart({ me: ${k}, humans: [0, 1], send });`)((m) => wire.push(JSON.stringify(m))); }
  const go = (frames) => {
    for (let f = 0; f < frames; f++) {
      for (const d of D) d('mpFrame(1 / 30);');
      while (wire.length) {
        if (odd && wire[0].startsWith('{"t":"turn","p":1,') && !wire[0].endsWith(' ')) wire.splice(0, 1, ...odd(JSON.parse(wire[0])).map((m) => JSON.stringify(m) + ' ')); // (the space: done)
        let text = wire.shift().trim().slice(0, -1) + `,"seq":${++seq}}`;
        if (extra.length && text.startsWith('{"t":"turn","p":1,')) text = text.replace(/"o":\[(?=(.)?)/, (m, next) => m + extra.shift() + (next === ']' ? '' : ','));
        for (const d of D) d('return (t) => mpIn(JSON.parse(t));')(text);
      }
    }
  };
  const both = (c) => D.map((d) => run(d, c));
  /** '' if both play on, alike (`ticks` on from `from`) */
  const alike = (from, ticks) => { const [a, b] = both('return [S.tick, hashState() >>> 0, MP.desyncs, typeof mpBroken === "function" ? mpBroken() : ""];'); return a[0] < from + ticks ? `stopped at tick ${a[0]}` : a.join() !== b.join() ? `the pages differ: ${a} / ${b}` : a[2] || a[3] ? `out of step: ${a}` : ''; };
  return { D, go, both, alike, wire, extra };
};

/* Orders that are no orders at all, as they come over the wire (JSON). */
if (!ONLY.length || ONLY.includes('odd')) {
  const bad = [], many = '0' + ',0'.repeat(2e5 - 1), us = 'S.bots.filter((u) => !u.dead && u.owner === 1 && isArmy(u)).map((u) => u.id)', L = 'getE(S.players[1].lander)';
  const odd = [['a name that is an object', '[{"toString":1},[],1]'], ['a name that is a list', '[["stand"],[[]],1]'], ['a name that is nothing', '[null,[],1]'], ['a name that is a number', '[7,[],1]'], ['a name every object has', '["hasOwnProperty",["x"],1]'], ['no order', '7'], ['nothing', 'null'], ['an empty one', '[]'],
    ['arguments that are none', '["stand",{"length":1e9},1]'], ['a list in a list, 5,000 deep', `["stand",[${'['.repeat(5000)}${']'.repeat(5000)}],1]`], ['200,000 arguments for undoCommand', `["undoCommand",[[],${many}],1]`], ['200,000 for paint', `["paint",["x",[],${many}],1]`], ['200,000 for command', null]];
  for (const [what, order] of odd) {
    let why = '';
    try {
      const P = duo(PLAIN, `for (let k = 0; k < 3; k++) addBot(1, 'warbot', ${L}.x + 1, ${L}.y + 2).bat = 100;`);
      P.go(40); const at = run(P.D[0], 'return S.tick;');
      P.extra.push(order || `["command",[${JSON.stringify(run(P.D[1], `return ${us};`))},${JSON.stringify(run(P.D[1], `return { i: ${L}.x + 4, j: ${L}.y + 4 };`))},${many}],1]`); P.go(60);
      why = P.extra.length ? 'not sent' : P.alike(at, 45);
      if (!why && !order && !run(P.D[0], 'return S.bots.some((u) => !u.dead && u.owner === 1 && u.task && u.task.type === "hold");')) why = 'not carried out, though it is an order for all its length';
      P.go(30); why = why || P.alike(at, 75);
    } catch (e) { why = said(e); }
    if (why) bad.push(`${what}: ${why}`);
  }
  check(`what isn't an order at all (${odd.length} kinds): both pages play on, alike`, !bad.length, bad);
}

/* Packets no honest page sends, around orders that are fine. */
if (!ONLY.length || ONLY.includes('packets')) {
  const bad = [], more = (o) => (m) => [m, { ...m, ...o }], all = (o) => (m) => [{ ...m, ...o }];
  for (const [what, odd] of [['one more for turn "x"', more({ turn: 'x' })], ['for no turn', more({ turn: null })], ['for turn 7.5', more({ turn: 7.5 })], ['for turn -5', more({ turn: -5 })], ['for turn 1e12', more({ turn: 1e12 })],
    ['a delay of -1,000,000', all({ d: -1e6 })], ['a delay of "x"', all({ d: 'x' })], ['a delay of 1e9', all({ d: 1e9 })], ['fingerprints of turns far ahead', (m) => [{ ...m, h: [1e12 + m.turn, 1] }]], ['a fingerprint that is none', all({ h: 'x' })], ['orders that are no list', all({ o: { length: 9 } })]]) {
    let why = '';
    try {
      const P = duo(PLAIN, '', odd); P.go(300); why = P.alike(100, 20);
      const [behind, kept] = run(P.D[0], 'return [mpBehind(), MP.hashes.size];'); // (it would run faster to catch up with someone who is nowhere; one fingerprint a second waits for the other's)
      if (!why && (behind !== 0 || kept > 12)) why = `the honest page thinks it is ${behind} turns behind, and keeps ${kept} fingerprints`;
    } catch (e) { why = said(e); }
    if (why) bad.push(`${what}: ${why}`);
  }
  check('packets no honest page sends (the turn, the delay, the fingerprint): the other plays on as before', !bad.length, bad);
}

/* Robots told they were posted at a number nothing has yet: the next robots out of the Foundry get it. */
if (!ONLY.length || ONLY.includes('post')) {
  let why = '';
  try {
    why = run(mk(0), `${PLAIN} ${JOIN} for (const P of S.players) P.aiT = 1e9; const L = getE(S.players[1].lander), F = preBuild(1, 'foundry', L.x, L.y, { reach: 20 }), O = preBuild(1, 'outpost', L.x, L.y, { reach: 20 }); for (let k = 0; k < 6; k++) addBot(1, 'warbot', L.x + 1, L.y + 2).bat = 100;
      const on = (n) => { for (let k = 0; k < n; k++) { for (const g in BDEFS.foundry.inp) F.stock[g] = 6; simStep(SIM_STEP); } }; on(30);
      const us = S.bots.filter((u) => !u.dead && u.owner === 1 && isArmy(u)).map((u) => u.id); let t = null; for (let r = 4; r < 9 && !t; r++) for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (!t && inMap(L.x + a * r, L.y + b * r) && walkable(tIdx(L.x + a * r, L.y + b * r))) t = [L.x + a * r, L.y + b * r];
      applyOrder(1, 'command', [us, { i: t[0], j: t[1] }], 1); on(150); const next = S.nextId;
      applyOrder(1, 'undoCommand', [us.map((id, k) => [id, 'stand', ...t, S.nextId + k])], 1); applyOrder(1, 'foundryOrder', [F.id, 'warbot', 9], 1); on(1200); applyOrder(1, 'recallBots', [us], 1); on(300);
      if (S.nextId < next + 3) return 'nothing was built';
      // (an honest undo: back to the garrison they were posted at, though it has fallen since)
      applyOrder(1, 'command', [us, { i: t[0], j: t[1] }], 1); on(60); const id = O.id; destroyBuilding(O); on(30); return applyOrder(1, 'undoCommand', [us.map((u) => [u, 'stand', ...t, id])], 1) === us.length ? (on(120), WARN.join()) : 'an honest undo was refused';`);
  } catch (e) { why = said(e); }
  check('robots posted at a number nothing has had yet, and more robots built: the game goes on; an honest undo after the garrison fell is carried out', !why, why);
}

/* The names an army may be given: a game with any of them loads. */
if (!ONLY.length || ONLY.includes('names')) {
  let why = '';
  // (what comes of it, where it matters: '1st' is what an army is called with nothing left of its name)
  const names = [['Red Lances', 'Red Lances'], ['Northern Lances II', 'Northern Lances'], ['L\u00e9gion \u2161'], ['\u5317\u8ecd'], ['\u0421\u0435\u0432\u0435\u0440'], ['<b>x</b>', 'bxb'], ['   ', '1st'], ['\u202e\u0000\n', '1st'], ['a' + '\u{20BB7}'.repeat(8), 'a' + '\u{20BB7}'.repeat(7)],
    [' '.repeat(16) + 'x', 'x'], ['abc '.repeat(9), 'abc abc abc abc'], ['\ud842', '1st'], ['\udfb7x', 'x'], ['\u{1F600}'.repeat(9), '1st'], ["O'Neil & co. #1!", "O'Neil & co. #1!"], ['x'.repeat(15) + '\u3000yz', 'x'.repeat(15) + 'y']];
  try {
    why = run(mk(0), `${PLAIN} ${JOIN} step(30); const id = applyOrder(1, 'agNew', [S.bots.filter((u) => u.owner === 1 && isArmy(u)).map((u) => u.id)], 1), out = [];
      for (const [s, want] of ${JSON.stringify(names)}) {
        const got = applyOrder(1, 'agName', [id, s], 1), again = agCleanName(got);
        if (got !== (want || s)) out.push(say(s) + ' became ' + say(got)); if (again !== got) out.push(say(got) + ' cleaned again is ' + say(again));
        try { checkSave(JSON.parse(serializeGame())); } catch (e) { out.push('with ' + say(got) + ': ' + e.message); }
      }
      if ((agCleanName.toString() + (typeof AG_NAME_NOT === 'undefined' ? '' : AG_NAME_NOT.source)).includes(String.fromCharCode(92) + 'p{')) out.push('the browser is asked what a letter is, and they differ');
      return out.join('; ');`);
  } catch (e) { why = said(e); }
  check('army names: cut to length and cleaned once and for all, the same in every browser, and a game with any of them loads', !why, why);
}

/* The whole map asked for as Earthworks, Walls and Ramps: MAX_OPEN at once, all one after another as they are built, and only in multiplayer. */
if (!ONLY.length || ONLY.includes('sites')) {
  let why = '';
  try {
    const r = run(mk(0), `newGame({ shape: 0, size: 2, seed: 8, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off' }); for (const P of S.players) P.ai = false; step(3); const T = []; for (let t = 0; t < S.W * S.H; t++) T.push(t); const n0 = S.buildings.length, out = [], open = () => S.buildings.filter((b) => !b.dead && b.owner === 1 && !b.built).length;
      const L = getE(S.players[1].lander); T.sort((a, b) => dist2(a % S.W, (a / S.W) | 0, L.x, L.y) - dist2(b % S.W, (b / S.W) | 0, L.x, L.y));
      const flood = (f) => { let told = ''; for (let k = 0; k < T.length; k += 48) { const r = f(T.slice(k, k + 48)), w = (r && (r.why || r.wallWhy)) || ''; if (/multiplayer/.test(w)) told = w; } return [open(), told]; }, clear = () => { for (const b of S.buildings) if (!b.dead && b.owner === 1 && !b.built) destroyBuilding(b); step(30); };
      const kinds = [(l) => applyOrder(1, 'terraform', ['raise', l, 1], 1), (l) => applyOrder(1, 'paths', [{ walls: l.map((t) => [t, 'wall']) }], 1), (l) => { for (const t of l) { const r = applyOrder(1, 'place', ['wall', t % S.W, (t / S.W) | 0], 1); if (!r.ok && /multiplayer/.test(r.reason)) return { why: r.reason }; } }];
      out.push(flood(kinds[0])); clear(); ${JOIN} for (const f of kinds) { out.push(flood(f)); clear(); }
      // (a plan whose first tile can't take a Wall, and which then runs into the limit: the limit is what is said)
      flood(kinds[1]); const W2 = S.buildings.filter((b) => !b.dead && b.owner === 1 && !b.built).slice(0, 2).map((b) => (destroyBuilding(b), tIdx(b.x, b.y))), off = T.find((t) => S.terrain[t] === T_WATER), one = applyOrder(1, 'paths', [{ walls: [off, ...W2].map((t) => [t, 'wall']) }], 1).wallWhy;
      flood(kinds[1]); destroyBuilding(S.buildings.find((b) => !b.dead && b.owner === 1 && !b.built));
      const last = applyOrder(1, 'paths', [{ walls: [off, ...T.slice(0, 2500)].map((t) => [t, 'wall']) }], 1).wallWhy;
      return [out, typeof MAX_OPEN === 'undefined' ? 0 : MAX_OPEN, one, last];`);
    const [[alone, ...rest], most, one, last] = r;
    if (alone[0] <= most || !most) why = `in a game of your own: ${alone[0]}`; // (no limit there)
    else if (rest.some(([n, w]) => n > most || n < most - 60 || !w)) why = 'sites, and what was said of the limit: ' + JSON.stringify(rest);
    else if (!one || /multiplayer/.test(one) || !/multiplayer/.test(last)) why = 'a plan with a tile that can\'t take a Wall says: ' + one + ' and, at the limit: ' + last;
  } catch (e) { why = said(e); }
  check('the whole map asked for as Earthworks or Walls: only so many wait to be built at once in multiplayer, and the order says so', !why, why);
}

/* Page 1 marks an Express lane; the game is paused in the same second, and page 1 loads again and asks for the game. */
if (!ONLY.length || ONLY.includes('pause')) {
  const bad = [];
  for (const at of [609, 615, 621, 627]) {
    let why = '';
    try {
      const { D, go, wire } = duo(PLAIN, `{ const L = getE(S.players[1].lander); L.stock.alloy = 50; L.stock.cement = 90; L.stock.asphalt = 0; preBuild(1, 'roadworks', L.x, L.y, { road: true }); for (let n = 0; n < 4; n++) { const u = addBot(1, 'hauler', L.x + 1, L.y + 1); u.bat = 100; u.home = L.id; enterBuilding(u, L); } }`), A = D[0], tick = () => run(A, 'return S.tick;');
      let sent = false; for (let k = 0; k < 900 && tick() < at; k++) {
        if (!sent && run(D[1], 'return S.tick + 3 * (MP.d + 1);') >= at - 3) { sent = true; D[1](`const l = []; for (let t = 0; t < S.W * S.H; t++) if (S.road[t] && wayOwner(t) === 1) l.push([t, 2]); MP.order('paths', [{ express: l.slice(0, 6) }]);`); }
        go(1);
      }
      wire.length = 0; A(`mpIn({ t: 'pause', on: true, p: 0, seq: 1e6 }); mpIn({ t: 'want', p: 1, seq: 1e6 + 1 });`);
      const snap = wire.map((t) => JSON.parse(t)).find((m) => m.t === 'snap'), n = run(A, 'let n = 0; for (let t = 0; t < S.W * S.H; t++) if (S.paveMark[t] === 2) n++; return n;');
      if (!snap || !snap.paused) why = 'the game was not sent'; else if (n !== 6) why = `${n} tiles marked`;
      else {
        const B = mk(1); B('return (t) => { deserializeGame(t); ME = 1; };')(snap.data);
        for (let k = 0; k < 60 && !why; k++) { const [a, b] = [A, B].map((d) => run(d, 'simStep(SIM_STEP); return hashState() >>> 0;')); if (a !== b) why = `parted ${k + 1} steps after`; }
      }
    } catch (e) { why = said(e); }
    if (why) bad.push(`at tick ${at}: ${why}`);
  }
  check('an Express lane marked in the second the game is paused in: a device that comes back then plays on as the others do', !bad.length, bad);
}

/* What a turn has room for: two pages and a stand-in for the relay. One floods; the other is honest, and has given a lot of orders at once (in a pause, say). */
if (!ONLY.length || ONLY.includes('flood')) {
  const D = [mk(0), mk(1)], wire = [];
  for (const [k, d] of D.entries()) d(`newGame({ shape: 0, size: 2, seed: 8, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off' });
    for (const p of [0, 1]) { const L = getE(S.players[p].lander); for (let n = 0; n < 40; n++) addBot(p, 'warbot', L.x + 1, L.y + 2).bat = 100; } ME = ${k}; WARN.did = [0, 0]; WARN.most = 0; WARN.got = [];`);
  const send = (m) => wire.push(JSON.stringify(m)); let seq = 0;
  for (const [k, d] of D.entries()) d('return (send) => { mpStart({ me: ' + k + ', humans: [0, 1], send }); MP.onOrder = (p, c, name, args) => { WARN.did[p]++; if (p === 0) WARN.got.push(args[1]); }; };')(send);
  const army = '((p) => S.bots.filter((u) => !u.dead && u.owner === p && isArmy(u)).map((u) => u.id))';
  let why = '';
  try {
    // (page 1, honest: 300 orders at once, from armies sent about to 200 tiles of road marked; each is answered, in the order given)
    D[0](`WARN.back = []; const ids = ${army}(0); for (let n = 0; n < 300; n++) { const L = getE(S.players[0].lander), a = n % 3 ? ['roadDir', [L.x, n, 1]] : ['command', [ids.slice(n % 9).concat(ids.slice(0, n % 9)).slice(n / 9), { i: L.x + n % 7, j: L.y + 4 }]]; MP.order(a[0], a[1], () => WARN.back.push(n)); }`);
    for (let f = 0; f < 60 * 30; f++) {
      for (const [k, d] of D.entries()) {
        // (page 2, not honest: thousands of heavy orders in each packet, whatever room there is)
        if (k === 1) d(`const ids = ${army}(1), L = getE(S.players[0].lander); MP.q = []; for (let n = 0; n < 400; n++) MP.q.push(['command', [ids, { i: L.x + n % 9, j: L.y + 3 }], n]); if (!WARN.pace) { WARN.pace = 1; mpPace = () => []; }`);
        d('const a = WARN.did[1]; mpFrame(1 / 30); WARN.most = Math.max(WARN.most, WARN.did[1] - a);');
      }
      while (wire.length) { const text = JSON.stringify({ ...JSON.parse(wire.shift()), seq: ++seq }); for (const d of D) d(`mpIn(${text});`); }
      // (then clicks with all of its robots, ten a second for ten seconds: the last is carried out within a second)
      if (f % 3 === 0) D[0](`if (S.tick > 900 && WARN.back.length === 300 && (WARN.click = (WARN.click || 0) + 1) <= 100) { WARN.at = S.tick; WARN.done = 0; const n = WARN.click; MP.order('command', [${army}(0), { i: n % S.W, j: 5 }], () => { if (n === 100) WARN.done = S.tick; }); }`);
      if (f % 60 === 59 && run(D[0], 'return WARN.click > 150;')) break;
    }
    const [a, b] = D.map((d) => run(d, `const at = S.tick; return { t: at, did: WARN.did, most: WARN.most, back: WARN.back, click: [WARN.click, WARN.at, WARN.done], des: MP.desyncs, room: ORDER_WORK, cost: orderCost('command', [${army}(1), {}]) };`));
    LOG('flood', JSON.stringify([{ ...a, back: a.back.length }, b]));
    // (the game's state still in the browser's quick form, with everything worked off: deleting a thing from it makes every step slower)
    D[0]('for (let k = 0; k < 40; k++) if (S.spent) mpWorkOff();'); require('v8').setFlagsFromString('--allow-natives-syntax'); const quick = new Function('o', 'return %HasFastProperties(o);')(D[0]('return S;'));
    const can = (a.room.room + a.room.turn * (a.t / 3)) / a.cost + 1; // (all there was room for till now)
    if (!quick) why = 'the game\'s state is in the slow form (something was deleted from S)';
    else if (a.did[1] !== b.did[1] || a.did[0] !== b.did[0] || a.des || b.des) why = 'the pages differ: ' + JSON.stringify([a.did, b.did, a.des, b.des]);
    else if (a.did[1] > can) why = `the flood's orders carried out: ${a.did[1]}, room for ${can | 0}`;
    else if (!a.click[2] || a.click[2] - a.click[1] > 45) why = 'the last of a hundred clicks (how many, given at, carried out at): ' + a.click;
    else if (a.back.length !== 300 || a.back.some((n, k) => n !== k)) why = `the honest page's orders answered: ${a.back.length} of 300`;
  } catch (e) { why = `${e.message} ${(e.stack || '').split('\n').slice(1, 3).map((l) => l.trim()).join(' < ')}`; }
  check('a flood of heavy orders is carried out only as far as there is room, on both pages alike; an honest page\'s 300 at once all are', !why, why);
}
console.log(`     ${sentAll} orders in ${((Date.now() - T0) / 1000).toFixed(0)} s; ${did.size} kinds of order did something as an honest page sends them`);
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

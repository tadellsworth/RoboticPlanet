// Headless checks of the Tunneler and its tunnels (TUNNEL in js/defs.js; the block in js/sim.js), on flat ground cut in
// two by a wall of rock (column 14), with the real game code:
//  1. Digging: the Tunneler drives to the entrance, puts up the entrance portal, cuts 20 s a tile through soil and 35 s
//     through rock or under water, 1 Fuel a tile (it waits without), spoil as Stone at the entrance; at the end it breaks
//     through and the exit portal opens.
//  2. Through it: a Warbot crosses by the tunnel (the only way), out of sight and untouchable inside; a rival's can't.
//  3. Road and rail inside: Workers lay them (paid when ordered); a Hauler drives through once there is road (not
//     before), and a Freight Train runs from a station on one side to one on the other through it.
//  4. Its own layer: a surface road over the tunnel stays a road of its own (it doesn't join it, no way down there).
//  5. A portal shot down seals that end (no way through); a new Tunnel Portal built there opens it again.
//  6. A Cave in, or a Missile landing on it, caves a stretch in: a robot inside it is lost, the tunnel shut; a Tunneler
//     bores it out again from a portal.
//  7. Drilling heard: a rival with a building within 6 tiles of the face is told (a rough mark), once in a while; one
//     further off is not.
//  8. The Sap Head is gone from the build menu; an old game with a sap still digs and breaks out after a save and load.
//  9. Saves mid-dig and mid-ride load and play on to the same hash; the same game twice comes out the same.
// Run: node tools/tunneler-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const script = new vm.Script(source, { filename: 'terrafall.js' });
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, WeakMap, sfx: () => {} };
  vm.createContext(c);
  script.runInContext(c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const { TUNNEL } = run(mk(), 'return { TUNNEL };');

// Flat ground (columns 1..48, rows 1..83 of a Huge map) held by colony 0, no rival thinking, a wall of rock down column
// 14; the route: row 30 from (10, 30) to (18, 30), under water at (16, 30) and the rock at (14, 30).
const FLAT = `
  newGame({ seed: 5, mode: 'versus', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  for (const u of S.bots) if (BOTS[u.type].rail || BOTS[u.type].tanker) u.dead = true;
  for (let j = 1; j <= 83; j++) for (let i = 1; i <= 48; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = i === 14 ? T_ROCK : T_GROUND; S.elev[t] = i === 14 ? 4 : 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; S.road[t] = 0; }
  for (let j = 0; j < S.H; j++) { const t = tIdx(14, j); if (S.bAt[t]) destroyBuilding(getE(S.bAt[t]), false, true); S.terrain[t] = T_ROCK; S.elev[t] = 4; S.road[t] = 0; if (S.rail) S.rail[t] = 0; }
  S.terrain[tIdx(16, 30)] = T_WATER;
  terrainChanged();
  const L = getE(S.players[0].lander); Object.assign(L.stock, { fuel: 60, cement: 200, alloy: 100, chip: 40 });
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const route = []; for (let i = 10; i <= 18; i++) route.push(tIdx(i, 30));
  const tun = () => S.tunnels && S.tunnels[0];
  globalThis.FX = { route };
`;

// ---- 1. Digging
const c1 = mk();
const dig = run(c1, `${FLAT}
  const tn = addBot(0, 'tunneler', 7, 30);
  const bad = applyOrder(0, 'bore', [tn.id, [tIdx(10, 30), tIdx(12, 30)]]).why, diagOk = boreWhy(0, tn, [tIdx(10, 30), tIdx(11, 31), tIdx(12, 32)]);
  const r = applyOrder(0, 'bore', [tn.id, route]).why;
  const fuel0 = L.stock.fuel;
  const when = [];
  let portalAt = -1;
  step(400, () => { const T = tun(); if (T && portalAt < 0 && T.a) portalAt = S.time; if (T && when.length < T.d - 1) when.push(S.time); return T && T.op; });
  const T = tun(), A = getE(T.a), B = getE(T.b);
  const per = when.map((t, k) => k ? Math.round(t - when[k - 1]) : null).slice(1);
  globalThis.FX.tn = tn.id;
  return { bad, diagOk, r, per, fuel: fuel0 - L.stock.fuel, tiles: T.p.length - 1, A: A && [A.x, A.y, A.type, A.owner, A.end], B: B && [B.x, B.y, B.type, B.end], spoil: A && A.stock.stone,
    under: !!tn.under, at: [Math.floor(tn.x), Math.floor(tn.y)], task: tn.task, portalAt, open: tunOpen(T) };
`);
check('a route holds together a tile at a time (diagonal steps too), and has a tile underground at least', /at least one tile/.test(dig.bad) && dig.diagOk === '' && dig.r === '', dig);
check('it drives to the entrance and puts up the entrance portal there', dig.A && dig.A[0] === 10 && dig.A[1] === 30 && dig.A[2] === 'portal' && dig.A[3] === 0 && dig.A[4] === 0 && dig.portalAt > 0, dig);
// tiles 2..8 (index): (12) soil, (13) soil, (14) rock, (15) soil, (16) water, (17) soil, (18) soil
check(`it cuts ${TUNNEL.soil} s a tile through soil, ${TUNNEL.rock} s through rock and under water`, JSON.stringify(dig.per) === JSON.stringify([20, 20, 35, 20, 35, 20, 20]), dig.per);
check('1 Fuel a tile, and the spoil comes out as Stone at the entrance', dig.fuel === dig.tiles && dig.spoil === dig.tiles, dig);
check('at the end it breaks through: the exit portal opens and the Tunneler comes up beside it (not on it)', dig.B && dig.B[0] === 18 && dig.B[1] === 30 && dig.B[3] === 1 && dig.open && !dig.under && Math.abs(dig.at[0] - 18) <= 1 && Math.abs(dig.at[1] - 30) <= 1 && !(dig.at[0] === 18 && dig.at[1] === 30) && !dig.task, dig);

const noFuel = run(mk(), `${FLAT}
  L.stock.fuel = 0; for (const b of S.buildings) if (b.stock.fuel) b.stock.fuel = 0;
  const tn = addBot(0, 'tunneler', 7, 30);
  applyOrder(0, 'bore', [tn.id, route]);
  step(120);
  return { d: tun().d, stat: tn.bStat };
`);
check('with no Fuel it waits at the face', noFuel.d === 1 && /Out of Fuel/.test(noFuel.stat), noFuel);

// ---- 2. Through it
const thru = run(c1, `
  const { route } = FX, T = S.tunnels[0];
  const w = addBot(0, 'warbot', 9, 32); w.ammo = 50;
  const p = findPath(9, 32, 20, 32, undefined, routeOpts(w));
  const via = !!p && p.includes(tIdx(10, 30)) && p.includes(tIdx(18, 30));
  applyOrder(0, 'command', [[w.id], { i: 20, j: 32 }]);
  let hidden = false, hit = 0;
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const arrived = step(120, () => { if (w.tnI) { hidden = true; const hp = w.hp; damageBot(w, 5, w.x + 1, w.y); hit += hp - w.hp; } return Math.floor(w.x) === 20 && Math.floor(w.y) === 32; });
  const r = addBot(1, 'warbot', 20, 33), rp = findPath(20, 33, 9, 33, undefined, routeOpts(r));
  return { via, arrived, hidden, hit, rival: rp, zone: S.zone[tIdx(9, 32)] === S.zone[tIdx(20, 32)] };
`);
check('a Warbot crosses by the tunnel (the only way across the rock), out of sight and untouchable inside', thru.via && thru.arrived && thru.hidden && thru.hit === 0 && thru.zone, thru);
check('a rival\\\'s robot finds no way through it', thru.rival === null, thru);

// ---- 3 and 4. Road and rail inside; a surface road over it of its own
const lined = run(c1, `
  const T = S.tunnels[0], A = getE(T.a), B = getE(T.b);
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  // roads up to each portal (south of them), a surface road over the tunnel at column 12
  for (let j = 31; j <= 36; j++) { setRoad(10, j, true, 0); setRoad(18, j, true, 0); }
  for (let j = 25; j <= 35; j++) setRoad(12, j, true, 0);
  const ro = (x0, y0, x1, y1) => findPath(x0, y0, x1, y1, undefined, { roadOnly: true, who: 0 });
  const before = ro(10, 36, 18, 36);
  const cement0 = L().stock.cement;
  function L() { return getE(S.players[0].lander); }
  const w = addBot(0, 'worker', 9, 31);
  const why = applyOrder(0, 'tunLay', [A.id, 'road']).why, again = applyOrder(0, 'tunLay', [A.id, 'rail']).why;
  const laid = step(200, () => tunRoad(T));
  const after = ro(10, 36, 18, 36);
  const h = addBot(0, 'hauler', 10, 35);
  h.task = { type: 'cover' }; goTo(h, 18, 35);
  let rode = false;
  const there = step(120, () => { if (h.tnI) rode = true; return Math.floor(h.x) === 18 && Math.floor(h.y) === 35; });
  // the surface road at column 12: a road of its own over the tunnel
  const net = roadNet(0), over = net.comp[tIdx(12, 30)], portalRoad = net.comp[tIdx(10, 33)];
  const along = ro(12, 25, 12, 35), down = ro(12, 30, 18, 33);
  return { why, again, laid, rd: T.rd, paid: cement0 - L().stock.cement, before, after: !!after && after.includes(tIdx(18, 30)), rode, there, joined: over === portalRoad, along: !!along && along.every((t) => t % S.W === 12), down };
`);
check('road through it is paid for when ordered (one kind at a time), and Workers lay it', lined.why === '' && /already laying/.test(lined.again) && lined.laid && lined.paid > 0, lined);
check('a Hauler can\\\'t take a tunnel with no road, and drives through once there is road', lined.before === null && lined.after && lined.rode && lined.there, lined);
check('a surface road over the tunnel stays its own: it doesn\\\'t join the road through it, and leads nowhere down there', !lined.joined && lined.along && lined.down === null, lined);

const train = run(c1, `
  const T = S.tunnels[0], A = getE(T.a), B = getE(T.b);
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  // stations west and east, track up to the portals (north side: the roads are to the south)
  for (let i = 4; i <= 9; i++) setRail(tIdx(i, 30), true, 0);
  for (let i = 19; i <= 26; i++) setRail(tIdx(i, 30), true, 0);
  const SA = addBuilding(0, 'station', 4, 29, true), SB = addBuilding(0, 'station', 26, 29, true);
  const before = railLinked(SA, SB);
  applyOrder(0, 'tunLay', [A.id, 'rail']);
  addBot(0, 'worker', 9, 31);
  step(200, () => tunRail(T));
  const linked = railLinked(SA, SB);
  const u = addBot(0, 'freight', SA.x, SA.y + 1); u.bat = 100; enterBuilding(u, SA);
  u.task = { type: 'home', bld: SB.id }; const sent = goTo(u, SB.x, SB.y);
  let hidden = false, hit = 0;
  const there = step(120, () => { if (u.tnR) { hidden = true; const hp = u.hp; damageBot(u, 5); hit += hp - u.hp; } return u.inside === SB.id || (!u.path && Math.abs(u.x - 26.5) < 2); });
  return { before, rl: T.rl, linked, sent, there, hidden, hit };
`);
check('track laid through it joins the lines at both portals: a Freight Train runs station to station through it, unseen and untouchable inside', !train.before && train.linked && train.sent && train.there && train.hidden && train.hit === 0, train);

// ---- 5. A portal shot down seals that end; a new one opens it again
const seal = run(c1, `
  const T = S.tunnels[0], B = getE(T.b);
  B.lastHitBy = 1; destroyBuilding(B, true);
  const sealed = !tunOpen(T) && tunLink(tIdx(10, 30), 0) === -1 && findPath(9, 33, 20, 33, undefined, { who: 0 }) === null;
  const elsewhere = canPlace(0, 'portal', 20, 40).ok, notMine = canPlace(1, 'portal', 18, 30).ok, ok = canPlace(0, 'portal', 18, 30).ok;
  const r = placeSite(0, 'portal', 18, 30); completeBuilding(r.building);
  return { sealed, elsewhere, notMine, ok, open: tunOpen(T), via: !!findPath(9, 33, 20, 33, undefined, { who: 0 }), msg: S.msgs.some((m) => /portal of yours was lost/.test(m.text)), shot: S.players[1].stats.portalsShot };
`);
check('a portal shot down seals its end: no way through, its owner is told', seal.sealed && seal.msg && seal.shot === 1, seal);
check('a Tunnel Portal goes only on a sealed end of your own tunnel, and opens it again', !seal.elsewhere && !seal.notMine && seal.ok && seal.open && seal.via, seal);

// ---- 6. A Cave in, or a Missile, caves a stretch in: robots inside are lost; bored out again
const cave = run(c1, `
  const T = S.tunnels[0];
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const send = () => { const w = addBot(0, 'warbot', 9, 33); w.ammo = 50; applyOrder(0, 'command', [[w.id], { i: 20, j: 33 }]); step(60, () => w.tnI && tunRiderIdx(w) >= 3); return w; };
  const w1 = send(), at1 = tunRiderIdx(w1);
  t4CaveIn(1, T.p[Math.round(at1)]);
  const lost1 = w1.dead, shut = !tunOpen(T) && !!T.cv;
  // bored out again: Bore, then click its portal
  const tn = getE(FX.tn); // (it came up at the exit: it bores the cave-in out from that end)
  const resume = applyOrder(0, 'bore', [tn.id, [T.p[T.p.length - 1]]]).why;
  step(400, () => tunOpen(T));
  const reopened = tunOpen(T);
  const w2 = send(), at2 = tunRiderIdx(w2), t2 = T.p[Math.round(at2)];
  missileImpact({ x1: (t2 % S.W) + 0.5, y1: ((t2 / S.W) | 0) + 0.5, owner: 1, target: 0 });
  return { at1, lost1, shut, resume, reopened, lost2: w2.dead, shut2: !tunOpen(T), caved: S.players[1].stats.tunCaved, msg: S.msgs.some((m) => /caved in/.test(m.text)) };
`);
check('a Cave in over the tunnel caves a stretch in: the Warbot inside it is lost and the tunnel is shut', cave.lost1 && cave.shut && cave.msg, cave);
check('the Tunneler bores it out again from its portal, and it opens', cave.resume === '' && cave.reopened, cave);
check('a Missile landing on it caves it in too, with a robot inside', cave.lost2 && cave.shut2 && cave.caved === 2, cave);

// ---- 7. Drilling heard
const hear = run(mk(), `${FLAT}
  // a rival's Depot 5 tiles from the route's tile (16, 30), another 9 tiles off anything on it
  const near = addBuilding(1, 'depot', 16, 35, true), far = addBuilding(1, 'depot', 30, 40, true);
  const near2 = addBuilding(2 < S.players.length ? 2 : 1, 'depot', 40, 60, true);
  const tn = addBot(0, 'tunneler', 7, 30);
  applyOrder(0, 'bore', [tn.id, route]);
  const heard = [];
  step(400, () => { if (S.drills) for (const d of S.drills) if (!heard.includes(d)) heard.push(d); const T = tun(); return T && T.op; });
  return { heard: heard.map((d) => [d.x, d.y, d.p, Math.round(d.t)]), msgs: S.players[1].stats.drills, mine: S.msgs.some((m) => /Drilling/.test(m.text)), why: boreWhy(0, tn, route), task: tn.task };
`);
check('a rival with a building within 6 tiles of the face hears drilling, with a rough mark near it, now and then (not every tile)',
  hear.heard.length >= 1 && hear.heard.length <= 3 && hear.heard.every((d) => d[2] === 1 && Math.abs(d[0] - 15.5) <= 5 && Math.abs(d[1] - 30.5) <= 4) && hear.msgs === hear.heard.length && !hear.mine, hear);
check('drilling heard keeps to its range: the first mark only once the face is within 6 tiles', hear.heard.length && hear.heard[0][0] >= 10 - 3, hear);

// ---- 8. The Sap Head
const sapMenu = run(mk(), 'return { menu: BUILD_MENU.includes("saphead"), groups: BUILD_GROUPS.some((g) => g.types.includes("saphead")), tunneler: FOUNDRY_ORDER.includes("tunneler"), portal: BUILD_MENU.includes("portal") };');
check('the Sap Head is gone from the build menu; the Tunneler is on the Bot Foundry\'s list, the Tunnel Portal in the menu', !sapMenu.menu && !sapMenu.groups && sapMenu.tunneler && sapMenu.portal, sapMenu);
const cS = mk(), cS2 = mk();
const sapSave = run(cS, `${FLAT}
  const h = addBuilding(0, 'saphead', 9, 40, true);
  const r = []; for (let i = 10; i <= 13; i++) r.push(tIdx(i, 40));
  const why = applyOrder(0, 'sap', [h.id, r]).why;
  step(10);
  globalThis.SAVE = serializeGame();
  return { why, dug: h.sap.dug };
`);
const sapLoaded = run(cS2, `const o = JSON.parse(${JSON.stringify(vm.runInContext('SAVE', cS))}); checkSave(o); deserializeGame(${JSON.stringify(vm.runInContext('SAVE', cS))});
  for (let k = 0; k < 30 * 60; k++) simStep(SIM_STEP);
  const h = S.buildings.find((b) => b.type === 'saphead'); return { dug: h.sap.dug, exit: !!sapExitOf(h) };`);
check('an old game with a Sap Head digging loads and plays on: its sap breaks out', sapSave.why === '' && sapLoaded.exit, { sapSave, sapLoaded });

// ---- 9. Saves mid-dig and mid-ride, and the same game twice
const MID = `${FLAT}
  const tn = addBot(0, 'tunneler', 7, 30);
  applyOrder(0, 'bore', [tn.id, route]);
  addBuilding(1, 'depot', 16, 35, true);
  step(260);
  const w = addBot(0, 'warbot', 9, 32);
  applyOrder(0, 'command', [[w.id], { i: 20, j: 32 }]);
  step(30, () => w.tnI);
  globalThis.MIDW = w.id;
`;
const cA = mk(), cB = mk(), cL = mk();
const mid = run(cA, `${MID} globalThis.SAVE = serializeGame(); return { d: tun().d, op: tun().op, ride: !!getE(MIDW).tnI, h: hashState() >>> 0 };`);
const twin = run(cB, `${MID} return { h: hashState() >>> 0 };`);
const saveTxt = vm.runInContext('SAVE', cA);
const loaded = run(cL, `const o = JSON.parse(${JSON.stringify(saveTxt)}); checkSave(o); deserializeGame(${JSON.stringify(saveTxt)}); return { h: hashState() >>> 0 };`);
const on = (c) => run(c, 'for (let k = 0; k < 30 * 90; k++) simStep(SIM_STEP); return { h: hashState() >>> 0, op: S.tunnels[0].op, t: S.time };');
const onA = on(cA), onL = on(cL);
check('the same game twice comes to the same hash', mid.h === twin.h, { mid, twin });
check('a save made mid-dig with a robot inside loads to the same hash and plays on the same', mid.ride && loaded.h === mid.h && onA.h === onL.h, { mid, loaded, onA, onL });

console.log(fails ? `\n${fails} check(s) failed` : '\nAll tunneler checks passed');
process.exit(fails ? 1 : 0);

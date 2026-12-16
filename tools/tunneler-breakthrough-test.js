// Headless checks of what comes after a Tunneler breaks through (TUNNEL; js/sim.js), with the real game code, on flat
// ground cut in two by a wall of rock (column 14) with the land east of it a rival's (colony 1), a loaded Mortar Pit of
// theirs 6 tiles from where the tunnel comes up:
//  1. Breaking through on enemy land, the Tunneler doesn't sit there: it drives back through the tunnel (underground,
//     not over the rock) to the entrance, and comes out whole on its own side.
//  2. After breakthrough it takes orders as any vehicle: a right-click (ORDERS.command) sends it through the tunnel to
//     the far side, and Back through tunnel (ORDERS.tunBack) brings it back; a robot routes through the tunnel too.
//  3. Lay road: paid at once (or refused with the reason when short), a Worker is sent at once (it's taken with the
//     building sites, not after all the hauling) to the entrance, not the exit on enemy land; it lays the road tile by
//     tile; when done its owner is told, and a Hauler drives through.
//  4. Lay rail: a Freight Train runs station to station through it (both sides the colony's own here).
//  5. The same game twice comes to the same hash; a save made while the Tunneler drives back loads to the same hash.
// Run: node tools/tunneler-breakthrough-test.js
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

// The map: columns 1..48, rows 1..83 flat; the rock down column 14; east of it colony `east`'s land. The route: row 30
// from (10, 30) to (18, 30).
const FLAT = (east) => `
  newGame({ seed: 5, mode: 'versus', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  for (const u of S.bots) if (BOTS[u.type].rail || BOTS[u.type].tanker) u.dead = true;
  for (let j = 1; j <= 83; j++) for (let i = 1; i <= 48; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = i === 14 ? T_ROCK : T_GROUND; S.elev[t] = i === 14 ? 4 : 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = i > 14 ? ${east} : 0; S.road[t] = 0; }
  for (let j = 0; j < S.H; j++) { const t = tIdx(14, j); if (S.bAt[t]) destroyBuilding(getE(S.bAt[t]), false, true); S.terrain[t] = T_ROCK; S.elev[t] = 4; S.road[t] = 0; if (S.rail) S.rail[t] = 0; }
  terrainChanged();
  const L = getE(S.players[0].lander); Object.assign(L.stock, { fuel: 60, cement: 200, alloy: 100, chip: 40 });
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const route = []; for (let i = 10; i <= 18; i++) route.push(tIdx(i, 30));
  const tun = () => S.tunnels && S.tunnels[0];
`;
const ENEMY = `${FLAT(1)}
  const fort = addBuilding(1, 'outpost', 22, 27, true), mortar = addBuilding(1, 'mortar', 24, 31, true); mortar.stock.ammo = 4;
  computeTerritory();
  const foeLand = S.owner[tIdx(18, 30)] === 1;
  const tn = addBot(0, 'tunneler', 7, 30);
  applyOrder(0, 'bore', [tn.id, route]);
  step(400, () => tun() && tun().op);
`;

// ---- 1. Breaking through on enemy land
const c1 = mk();
const back = run(c1, `${ENEMY}
  const T = tun(), up = [Math.floor(tn.x), Math.floor(tn.y)], task = tn.task && tn.task.type, msg = S.msgs.some((m) => /came up in enemy land/.test(m.text));
  let rode = false, overRock = false;
  const home = step(120, () => { if (tn.tnI) rode = true; else if (!tn.under && tn.x > 13 && tn.x < 15) overRock = true; return !tn.task && tn.x < 14; });
  return { foeLand, open: tunOpen(T), up, task, msg, rode, overRock, home, at: [tn.x, tn.y], hp: tn.hp, dead: !!tn.dead, max: BOTS.tunneler.hp };
`);
check('it breaks through on enemy land, comes up beside the exit portal and sets off back at once (told so)', back.foeLand && back.open && Math.abs(back.up[0] - 18) <= 1 && Math.abs(back.up[1] - 30) <= 1 && back.task === 'park' && back.msg, back);
check('it drives back through the tunnel, underground, not over the rock', back.rode && !back.overRock, back);
check('it comes out on its own side, whole, and waits there', back.home && !back.dead && back.at[0] < 12 && back.hp > back.max / 2, back);

// ---- 2. Orders after breakthrough
const orders = run(c1, `
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const tn = S.bots.find((u) => !u.dead && u.type === 'tunneler');
  const sel = selectable(0, [tn.id]).length;
  const r = applyOrder(0, 'command', [[tn.id], { i: 20, j: 26 }]);
  let rode = false;
  const there = step(120, () => { if (tn.tnI) rode = true; return Math.floor(tn.x) === 20 && Math.floor(tn.y) === 26; });
  const far = applyOrder(0, 'tunBack', [tn.id]);
  let rode2 = false;
  const backAgain = step(120, () => { if (tn.tnI) rode2 = true; return !tn.task && tn.x < 14; });
  // far from any tunnel: Back through tunnel says why
  applyOrder(0, 'park', [[tn.id], 6, 50]); step(120, () => !tn.task);
  const none = applyOrder(0, 'tunBack', [tn.id]).why;
  const w = addBot(0, 'warbot', 9, 33); w.ammo = 50;
  applyOrder(0, 'command', [[w.id], { i: 20, j: 34 }]);
  let wr = false;
  const wThere = step(120, () => { if (w.tnI) wr = true; return Math.floor(w.x) === 20 && Math.floor(w.y) === 34; });
  return { sel, r, rode, there, far, rode2, backAgain, none, wr, wThere };
`);
check('the Tunneler can be picked, and a right-click sends it through the tunnel to the far side', orders.sel === 1 && orders.r.nr === 1 && orders.rode && orders.there, orders);
check('Back through tunnel brings it back through; far from a tunnel it says why', orders.far.why === '' && orders.rode2 && orders.backAgain && /No open tunnel/.test(orders.none), orders);
check('a Warbot routes through the tunnel', orders.wr && orders.wThere, orders);

// ---- 3. Lay road, with goods waiting to be carried
const c3 = mk();
const road = run(c3, `${ENEMY}
  step(120, () => !tn.task && tn.x < 14);
  const T = tun(), A = getE(T.a);
  // (the Command Base stands east of the rock here, on the rival's side: a Worker of ours on the west side too)
  addBot(0, 'worker', 8, 36);
  const cem = L.stock.cement;
  L.stock.cement = 0; const poor = applyOrder(0, 'tunLay', [A.id, 'road']).why; L.stock.cement = cem;
  const why = applyOrder(0, 'tunLay', [A.id, 'road']).why, paid = cem - L.stock.cement;
  let sent = -1, at = 0, mid = null;
  const went = step(30, () => { const w = T.lw && getE(T.lw); if (w && w.task && w.task.type === 'tunlay') { sent = S.time; at = getE(w.task.at).end; return true; } return false; });
  step(200, () => { if (!mid && T.rd >= 3) mid = { rd: T.rd, lay: T.lay }; return tunRoad(T); });
  const done = tunRoad(T), msg = S.msgs.some((m) => /Road laid all through your tunnel/.test(m.text));
  for (let j = 31; j <= 36; j++) { setRoad(10, j, true, 0); }
  for (let j = 31; j <= 36; j++) setRoad(18, j, true, 0);
  const h = addBot(0, 'hauler', 10, 35);
  h.task = { type: 'cover' }; const sentH = goTo(h, 18, 35);
  let rode = false;
  const there = step(120, () => { if (h.tnI) rode = true; return Math.floor(h.x) === 18 && Math.floor(h.y) === 35; });
  return { poor, why, paid, went, sent, at, mid, done, msg, sentH, rode, there, inside: T.rd + ' of ' + tunIn(T) };
`);
check('Lay road short of Cement says what it costs and what\'s short; with it, it is paid at once', /takes .*short of/.test(road.poor) && road.why === '' && road.paid > 0, road);
check('a Worker is sent at once, to the entrance (not the exit on enemy land)', road.went && road.at === 0, road);
check('it lays the road tile by tile, and its owner is told when it runs all through', road.mid && road.mid.lay === 'road' && road.done && road.msg, road);
check('a Hauler drives through once there is road', road.sentH && road.rode && road.there, road);

// ---- 4. Lay rail: trains run through (both sides the colony's own)
const train = run(mk(), `${FLAT(0)}
  const tn = addBot(0, 'tunneler', 7, 30);
  applyOrder(0, 'bore', [tn.id, route]);
  step(400, () => tun() && tun().op);
  const T = tun(), A = getE(T.a);
  for (let i = 4; i <= 9; i++) setRail(tIdx(i, 30), true, 0);
  for (let i = 19; i <= 26; i++) setRail(tIdx(i, 30), true, 0);
  const SA = addBuilding(0, 'station', 4, 29, true), SB = addBuilding(0, 'station', 26, 29, true);
  const before = railLinked(SA, SB);
  const why = applyOrder(0, 'tunLay', [A.id, 'rail']).why;
  step(200, () => tunRail(T));
  const linked = railLinked(SA, SB);
  const u = addBot(0, 'freight', SA.x, SA.y + 1); u.bat = 100; enterBuilding(u, SA);
  u.task = { type: 'home', bld: SB.id }; const sent = goTo(u, SB.x, SB.y);
  let under = false;
  const there = step(120, () => { if (u.tnR) under = true; return u.inside === SB.id || (!u.path && Math.abs(u.x - 26.5) < 2); });
  return { before, why, rl: T.rl, linked, sent, under, there };
`);
check('Lay rail: track laid through joins the lines, and a Freight Train runs through it', !train.before && train.why === '' && train.linked && train.sent && train.under && train.there, train);

// ---- 5. Determinism
const MID = `${ENEMY} step(8); globalThis.TNID = tn.id;`;
const cA = mk(), cB = mk(), cL = mk();
const mid = run(cA, `${MID} globalThis.SAVE = serializeGame(); const u = getE(TNID); return { task: u.task && u.task.type, h: hashState() >>> 0 };`);
const twin = run(cB, `${MID} return { h: hashState() >>> 0 };`);
const saveTxt = vm.runInContext('SAVE', cA);
const loaded = run(cL, `const o = JSON.parse(${JSON.stringify(saveTxt)}); checkSave(o); deserializeGame(${JSON.stringify(saveTxt)}); return { h: hashState() >>> 0 };`);
const on = (c) => run(c, 'for (let k = 0; k < 30 * 60; k++) simStep(SIM_STEP); return { h: hashState() >>> 0 };');
const onA = on(cA), onL = on(cL);
check('the same game twice comes to the same hash', mid.h === twin.h, { mid, twin });
check('a save made while it drives back loads to the same hash and plays on the same', mid.task === 'park' && loaded.h === mid.h && onA.h === onL.h, { mid, loaded, onA, onL });

console.log(fails ? `\n${fails} check(s) failed` : '\nAll breakthrough checks passed');
process.exit(fails ? 1 : 0);

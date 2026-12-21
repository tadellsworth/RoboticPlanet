// The relentless rival (Commander and Warlord: AI_RELENT in js/ai.js), on the owner's own Long haul save from minute 37
// (tools/fixtures/long-haul-warlord-min37.json.gz): the Warlord rival (colony 2) squeezed into the top of the map, no
// Ore in its land or within its Workers' walk, no Bot Foundry, and a Deep Core site holding 40 Alloy and 4 Chips.
//  1. War first and the restart: the Deep Core site is taken down at once and its Alloy and Chips come back to store
//     (enough for a Bot Foundry), and no megastructure site is started while it starves.
//  2. Breakout: given the warbots for it, it marches on a fort of the player's whose ring reaches its own land (never an
//     island in the player's land), on the way to the Ore.
//  3. Sally: three enemy warbots standing by its Command Base are met by a band of its own; thirty are not.
//  4. Surrender (checkSurrender, fightsOn): beaten, a Warlord with a Bot Foundry and an army fights on (a Colonist gives
//     up); with its army gone and nothing to make more, or its Foundry gone and nothing to build one from, it gives up.
//  5. Fuel (AI_FUEL): its stations and stores emptied, short of Fuel a minute, it puts up a Fuel maker, its Trade
//     Terminal brings Fuel.
//  6. Fuel crews first (crewFirst): short of Fuel, its Fuel Station charges a farm's Agribot before a Worker; not short,
//     or the player's, they share.
//  7. Lean on Fuel (AI_FUEL.lean): short for minutes with no Fuel maker going up, it recycles spare Workers and Haulers
//     at a Bot Foundry (only those) and makes no more.
//  8. A deadly road (AI_TRADE_LOSS): two convoys lost within ten minutes, its Terminal stands its route down for ten.
// node tools/ai-relentless-test.js
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { gunzipSync } = require('node:zlib');
const path = require('node:path');

const modules = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'];
const code = modules.map((name) => readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8')).join('\n');
const save = JSON.parse(gunzipSync(readFileSync(path.join(__dirname, 'fixtures', 'long-haul-warlord-min37.json.gz'))).toString('utf8')).game;
const run = (body) => new Function('sfx', 'SAVE', code + '\n' + body)(() => {}, save);
const setup = `
  deserializeGame(SAVE);
  const R = 1, P = S.players[R], L = getE(P.lander);
  S.players[0].passive = true;
  for (const q of S.posts || []) q.hold = R; // (the rival holds the Trade Posts, as its Terminal was trading in the save: aiPostHold stays home)
  const steps = (s) => { const end = S.tick + Math.round(s / SIM_STEP); while (S.tick < end && S.winner < 0) simStep(SIM_STEP); };
  // Armed warbots into the rival's garrisons, nearest its Command Base first (as if its Foundry had made them).
  const arm = (n) => {
    const gs = S.buildings.filter((b) => !b.dead && b.owner === R && b.built && BDEFS[b.type].mil && !BDEFS[b.type].bunker)
      .sort((a, c) => dist2(a.x, a.y, L.x, L.y) - dist2(c.x, c.y, L.x, L.y));
    for (const b of gs) while (n > 0 && b.garrison.length < BDEFS[b.type].garrison) { enterBuilding(addBot(R, 'warbot', b.x, b.y), b); n--; }
  };
`;

// 1) War first, and the restart.
const A = run(setup + `
  const deep = S.buildings.find((b) => !b.dead && b.owner === R && BDEFS[b.type].deepcore && !b.built);
  const held = { alloy: deep.stock.alloy || 0, chip: deep.stock.chip || 0 };
  const foundry0 = S.buildings.some((b) => !b.dead && b.owner === R && b.type === 'foundry');
  let best = { alloy: 0, chip: 0 }, megaSite = 0, starvedOre = false;
  for (let k = 0; k < 120; k++) {
    steps(1);
    if (P.starved === R_ORE) starvedOre = true;
    const g = playerGoods(R);
    best = { alloy: Math.max(best.alloy, g.alloy || 0), chip: Math.max(best.chip, g.chip || 0) };
    megaSite = Math.max(megaSite, S.buildings.filter((b) => !b.dead && b.owner === R && BDEFS[b.type].mega && !b.built).length);
  }
  return { held, foundry0, gone: deep.dead, best, megaSite, starved: starvedOre ? R_ORE : P.starved };
`);
assert.ok(A.held.alloy >= 30 && A.held.chip >= 2, 'the save has the Deep Core site holding Alloy and Chips: ' + JSON.stringify(A.held));
assert.equal(A.foundry0, false, 'the save has no Bot Foundry');
assert.ok(A.gone, 'the Deep Core site is taken down');
assert.ok(A.best.alloy >= 3 && A.best.chip >= 1, 'its Alloy and Chips come back to store: ' + JSON.stringify(A.best));
assert.equal(A.megaSite, 0, 'no megastructure site while it starves');
// (seen starved of Ore in those two minutes, not necessarily at their last second: whether it still counts as starved
// then turns on an Alloy or two in store, AI_RELENT.alloy, which the Flak Gun's price, Dec 21 2026, moved by one)
assert.equal(A.starved, 3, 'starved of Ore (R_ORE)');

// 2) Breakout, with the warbots for it, the player's field army gone (in the save it stands at the one gateway out of the
//    rival's land, the Outpost at (19, 23): 38 warbots' fight, more than it has, so it waits). The Ore lies 30 rows on
//    past that Outpost: it goes for the gateway first.
const B = run(setup + `
  arm(24);
  for (const u of S.bots) if (!u.dead && u.owner === 0 && isArmy(u) && !u.inside) { u.dead = true; u.hp = 0; }
  P.breakT = 0;
  let go = null;
  for (let k = 0; k < 90 && !go; k++) { steps(1); if (P.breakout && P.breakout.sent) go = P.breakout; }
  if (!go) return { go: null, army: aiArmyOf(R) };
  const t = getE(go.id), r = BDEFS[t.type].terr;
  let touches = false, ore = 0;
  for (let j = t.y - r - 3; j <= t.y + r + 3; j++) for (let i = t.x - r - 3; i <= t.x + r + 3; i++)
    if (inMap(i, j) && dist2(i, j, t.x, t.y) <= (r + 3) * (r + 3) && S.owner[tIdx(i, j)] === R) touches = true;
  return { go: { type: t.type, x: t.x, y: t.y, owner: t.owner, sent: go.sent }, touches, march: !!rallyById(P.march) };
`);
assert.ok(B.go, 'it marches out: ' + JSON.stringify(B));
assert.equal(B.go.owner, 0, "on a fort of the player's");
assert.ok(B.touches, 'one whose ring reaches its own land: ' + JSON.stringify(B.go));
assert.ok(B.march, 'as a march');

// 3) Sally: three enemy warbots at its gates are met; thirty are not. (The save's field army, parked at the gateway within
//    8 tiles of its core, taken out of it first: against that it rightly sits tight.)
const sally = (n) => run(setup + `
  arm(10);
  for (const u of S.bots) if (!u.dead && u.owner === 0 && isArmy(u) && !u.inside) { u.dead = true; u.hp = 0; } // (the save's own field army out of it)
  S.time = Math.max(S.time, AI_RELENT.from);
  let spot = null;
  for (let r = 6; r < 12 && !spot; r++) for (let dj = -r; dj <= r && !spot; dj++) for (let di = -r; di <= r && !spot; di++) {
    const i = L.x + di, j = L.y + dj;
    if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === homeZone(R) && Math.abs(Math.hypot(di, dj) - 7) < 0.6) spot = { i, j };
  }
  const band = [];
  for (let k = 0; k < ${n}; k++) { const u = addBot(0, 'warbot', spot.i, spot.j); u.task = { type: 'hold', rally: 0 }; band.push(u); }
  P.sallyT = 0;
  let sent = 0;
  for (let k = 0; k < 20 && !sent; k++) { steps(0.5); if (P.sally) sent = P.sally.n; }
  return { sent, spot };
`);
const S3 = sally(3), S30 = sally(30);
assert.ok(S3.sent >= 3, 'three at its gates: a sally goes out ' + JSON.stringify(S3));
assert.equal(S30.sent, 0, 'thirty: none');

// 4) Surrender. The player's side made overwhelming (60 more warbots), the rival given a Bot Foundry and 3 more warbots,
//    its peak set high: beaten by the rule's measure. checkSurrender is called once a second in play; here 60 times.
const give = (how) => run(setup + `
  ${how.diff ? `S.difficulty = '${how.diff}';` : ''}
  let spot = null;
  for (let r = 2; r < 14 && !spot; r++) for (let dj = -r; dj <= r && !spot; dj++) for (let di = -r; di <= r && !spot; di++) if (canPlace(R, 'foundry', L.x + di, L.y + dj, true).ok) spot = [L.x + di, L.y + dj];
  if (${!how.noFoundry}) addBuilding(R, 'foundry', spot[0], spot[1], true);
  arm(3);
  for (let k = 0; k < 60; k++) addBot(0, 'warbot', getE(S.players[0].lander).x, getE(S.players[0].lander).y);
  if (${!!how.noArmy}) for (const u of S.bots) if (!u.dead && u.owner === R && isArmy(u)) { u.dead = true; u.hp = 0; }
  if (${!!how.broke}) for (const b of S.buildings) if (b.owner === R) for (const g of ['alloy', 'chip', 'cement']) { b.stock[g] = 0; b.inc[g] = 0; }
  P.rateLog = [{ t: S.time, made: { ...(P.made || {}) }, used: { ...(P.used || {}) } }]; // (nothing being made)
  P.peakB = 1000;
  for (let k = 0; k < 60 && !P.out && S.winner < 0; k++) checkSurrender();
  // (Gave up: out, or, its surrender winning the game for the player, the game won with its colony left standing for
  // Keep playing: surrenderEnds.)
  return { out: !!P.out || (S.winner === 0 && S.endHow === 'surrender'), n: colonyCounts()[R] };
`);
const fight = give({}), colonist = give({ diff: 'normal' }), noArmy = give({ noArmy: true, broke: true }), noFoundry = give({ noFoundry: true, broke: true });
assert.equal(fight.out, false, 'a Warlord with a Foundry and an army fights on: ' + JSON.stringify(fight));
assert.equal(colonist.out, true, 'a Colonist gives up as before: ' + JSON.stringify(colonist));
assert.equal(noArmy.out, true, 'its army gone and nothing to make more: it gives up ' + JSON.stringify(noArmy));
assert.equal(noFoundry.out, true, 'its Foundry gone and nothing to build one from: it gives up ' + JSON.stringify(noFoundry));

// 5) Fuel. Every drop of its Fuel emptied out, short of it for over a minute: within a minute it starts a Fuel maker
//    (a Bio Farm or an Oil Pump), and a Trade Terminal of its brings Fuel.
const F = run(setup + `
  for (const b of S.buildings) if (b.owner === R) { b.stock.fuel = 0; b.inc.fuel = 0; b.energy = 0; }
  const makers = () => S.buildings.filter((b) => !b.dead && b.owner === R && (b.type === 'farm' || b.type === 'pump' || b.type === 'refinery')).length;
  const before = makers();
  S.time = Math.max(S.time, AI_FUEL.from + 1);
  P.fuelShortAt = S.time - AI_FUEL.short - 1;
  let short = false;
  for (let k = 0; k < 60 && makers() === before; k++) { steps(1); short = short || !!P.fuelShort; }
  const after = makers();
  // (the Trade Terminal: one docked by hand, Alloy to send)
  const L0 = getE(P.lander);
  L0.stock.alloy = (L0.stock.alloy || 0) + 60;
  const me = () => S.buildings.filter((b) => !b.dead && b.owner === R);
  const t = addBuilding(R, 'terminal', 2, 2, true);
  P.fuelShort = true; P.fuelDry = false; P.crLow = false; P.oreLow = false;
  aiTrade(R, me());
  const route = t.route && t.route.get;
  return { before, after, short, route };
`);
assert.ok(F.short, 'short of Fuel: ' + JSON.stringify(F));
assert.ok(F.after > F.before, 'a Fuel maker goes up: ' + JSON.stringify(F));
assert.equal(F.route, 'fuel', 'its Terminal brings Fuel: ' + JSON.stringify(F));

// 6) Fuel crews first: short of Fuel, its Fuel Station charges a Bio Farm's Agribot before a Worker (both inside, the
//    last of its charge left); not short, or the player's, the Worker first in line charges as before.
const C = run(setup + `
  const st = S.buildings.find((b) => !b.dead && b.owner === R && b.built && b.type === 'charger');
  const farm = S.buildings.find((b) => !b.dead && b.owner === R && b.built && b.type === 'farm') || addBuilding(R, 'farm', st.x + 2, st.y, true);
  const share = (owner, short) => {
    const P2 = S.players[owner];
    P2.fuelShort = short;
    const ch = addBuilding(owner, 'charger', st.x, st.y + 30, true);
    ch.stock.fuel = 0; ch.energy = 20;
    const f = owner === R ? farm : addBuilding(owner, 'farm', st.x + 2, st.y + 30, true);
    const w = addBot(owner, 'worker', ch.x, ch.y), a = addBot(owner, 'agribot', ch.x, ch.y); // (the Worker first in line)
    enterBuilding(a, ch); enterBuilding(w, ch);
    a.task = { type: 'staff', bld: f.id, phase: 'charging', charger: ch.id }; w.task = { type: 'charge', bld: ch.id };
    a.bat = 10; w.bat = 10;
    countCharging(); workerBattery(w, 0.5); workerBattery(a, 0.5);
    const r = [+(a.bat - 10).toFixed(2), +(w.bat - 10).toFixed(2)];
    for (const u of [a, w]) killBot(u, true);
    destroyBuilding(ch, false, true);
    return r;
  };
  return { short: share(R, true), not: share(R, false), player: share(0, true) };
`);
assert.ok(C.short[0] > 0 && C.short[1] === 0, 'short of Fuel: the Agribot charges first: ' + JSON.stringify(C));
assert.ok(C.not[1] > 0, 'not short: the Worker charges too: ' + JSON.stringify(C));
assert.ok(C.player[1] > 0, 'the player\'s as before: ' + JSON.stringify(C));

// 7) Lean on Fuel (AI_FUEL.lean): short of it for minutes with no Fuel maker going up, it recycles its spare Workers and
//    Haulers at its Bot Foundry (no other kind) and makes no more.
const N = run(setup + `
  let foundry = null;
  for (let r = 3; r < 14 && !foundry; r++) for (let dy = -r; dy <= r && !foundry; dy++) for (let dx = -r; dx <= r && !foundry; dx++)
    if (canPlace(R, 'foundry', L.x + dx, L.y + dy).ok) foundry = addBuilding(R, 'foundry', L.x + dx, L.y + dy, true);
  for (let k = 0; k < 10; k++) addBot(R, 'worker', L.x + 1, L.y + 1);
  const count = (t) => S.bots.filter((u) => !u.dead && u.owner === R && u.type === t && !recycling(u)).length;
  const w0 = count('worker'), h0 = count('hauler');
  const empty = () => { for (const b of S.buildings) if (b.owner === R && b.type !== 'foundry') { b.stock.fuel = 0; b.inc.fuel = 0; b.energy = 0; } };
  // (no Fuel maker site may go up: soil and seeps out of the question)
  for (const b of S.buildings) if (b.owner === R && !b.built && ['farm', 'pump', 'refinery'].includes(b.type)) destroyBuilding(b, false, true);
  const noMaker = () => { for (const b of S.buildings) if (!b.dead && b.owner === R && !b.built && ['farm', 'pump', 'refinery'].includes(b.type)) destroyBuilding(b, false, true); };
  S.time = Math.max(S.time, AI_FUEL.from + 1);
  P.fuelShortAt = S.time - AI_FUEL.short - AI_FUEL.lean - 1;
  let lean = false, sent = 0;
  const kinds = new Set();
  for (let k = 0; k < 90; k++) {
    empty(); noMaker(); steps(1);
    lean = lean || P.fuelLeanAt !== undefined;
    const away = S.bots.filter((u) => !u.dead && u.owner === R && recycling(u));
    for (const u of away) kinds.add(u.type);
    sent = Math.max(sent, away.length);
  }
  const orders = foundry && foundry.orders ? { ...foundry.orders } : null;
  return { foundry: !!foundry, lean, w0, h0, w1: count('worker'), h1: count('hauler'), sent, kinds: [...kinds].sort(), mode: foundry && foundry.mode, orders };
`);
assert.ok(N.foundry && N.lean, 'lean on Fuel: ' + JSON.stringify(N));
assert.ok(N.sent > 0 && N.w1 + N.h1 < N.w0 + N.h0, 'spare Workers and Haulers recycled: ' + JSON.stringify(N));
assert.ok(N.mode !== 'worker' && !(N.orders && N.orders.hauler > 0), 'no more made: ' + JSON.stringify(N));
assert.ok(N.kinds.every((k) => k === 'worker' || k === 'hauler'), 'Workers and Haulers only, never its warbots: ' + JSON.stringify(N));

// 8) A deadly road (AI_TRADE_LOSS): two convoys lost within ten minutes, its Terminal's route stands down for ten
//    minutes; then it trades again.
const D = run(setup + `
  const L0 = getE(P.lander);
  L0.stock.alloy = (L0.stock.alloy || 0) + 60;
  const me = () => S.buildings.filter((b) => !b.dead && b.owner === R);
  const t = addBuilding(R, 'terminal', 2, 2, true);
  P.fuelShort = true; P.fuelDry = false; P.crLow = false; P.oreLow = false;
  aiTrade(R, me());
  const before = !!t.route;
  t.lostN = 1; aiTrade(R, me());
  const one = !!t.route;
  S.time += 200; t.lostN = 2; aiTrade(R, me());
  const two = !!t.route;
  S.time += AI_TRADE_LOSS.down + 1; t.aiPick = -999; aiTrade(R, me());
  return { before, one, two, after: !!t.route };
`);
assert.deepEqual(D, { before: true, one: true, two: false, after: true }, 'a deadly road stands down, then trades again: ' + JSON.stringify(D));

console.log('ai-relentless-test: ok', JSON.stringify({ restart: A.best, breakout: B.go, sally: [S3.sent, S30.sent], surrender: [fight.out, colonist.out, noArmy.out, noFoundry.out], fuel: F, crews: C, lean: N, road: D }));

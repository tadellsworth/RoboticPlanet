// The relentless rival (Commander and Warlord: AI_RELENT in js/ai.js), on the owner's own Long haul save from minute 37
// (tools/fixtures/long-haul-warlord-min37.json.gz): the Warlord rival (colony 2) squeezed into the top of the map, no
// Ore in its land or within its Workers' walk, no Bot Foundry, and a Deep Core site holding 40 Alloy and 4 Chips.
//  1. War first and the restart: the Deep Core site is taken down at once and its Alloy and Chips come back to store
//     (enough for a Bot Foundry), and no megastructure site is started while it starves.
//  2. Breakout: given the warbots for it, it marches on a fort of the player's whose ring reaches its own land (never an
//     island in the player's land), on the way to the Ore.
//  3. Sally: three enemy warbots standing by its Command Base are met by a band of its own; thirty are not.
//  4. Pulling back: a march outnumbered at its flag is called home.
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
  let best = { alloy: 0, chip: 0 }, megaSite = 0;
  for (let k = 0; k < 120; k++) {
    steps(1);
    const g = playerGoods(R);
    best = { alloy: Math.max(best.alloy, g.alloy || 0), chip: Math.max(best.chip, g.chip || 0) };
    megaSite = Math.max(megaSite, S.buildings.filter((b) => !b.dead && b.owner === R && BDEFS[b.type].mega && !b.built).length);
  }
  return { held, foundry0, gone: deep.dead, best, megaSite, starved: P.starved };
`);
assert.ok(A.held.alloy >= 30 && A.held.chip >= 2, 'the save has the Deep Core site holding Alloy and Chips: ' + JSON.stringify(A.held));
assert.equal(A.foundry0, false, 'the save has no Bot Foundry');
assert.ok(A.gone, 'the Deep Core site is taken down');
assert.ok(A.best.alloy >= 3 && A.best.chip >= 1, 'its Alloy and Chips come back to store: ' + JSON.stringify(A.best));
assert.equal(A.megaSite, 0, 'no megastructure site while it starves');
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

// 4) A march outnumbered at its flag comes home.
const D = run(setup + `
  arm(10);
  S.time = Math.max(S.time, AI_RELENT.from);
  const t = S.buildings.filter((b) => !b.dead && b.owner === 0 && b.built && landFort(BDEFS[b.type])).sort((a, c) => dist2(a.x, a.y, L.x, L.y) - dist2(c.x, c.y, L.x, L.y))[0];
  const at = aiFlagBy(R, t);
  const { rally } = sendToRally(R, at.i, at.j, 4, true, true);
  P.march = rally.id; P.lastMarch = S.time;
  for (const u of rallyMembers(rally.id)) { u.x = at.i + 0.5; u.y = at.j + 0.5; u.path = null; }
  const losing0 = aiLosing(R, rally);
  for (let k = 0; k < 12; k++) { const u = addBot(0, 'warbot', at.i, at.j); u.task = { type: 'hold', rally: 0 }; }
  const losing1 = aiLosing(R, rally);
  steps(3);
  return { losing0, losing1, home: !rallyById(rally.id) && P.march === 0 };
`);
assert.equal(D.losing1, true, 'twelve against four at the flag: losing');
assert.ok(D.home, 'and called home');

console.log('ai-relentless-test: ok', JSON.stringify({ restart: A.best, breakout: B.go, sally: [S3.sent, S30.sent], pullBack: D }));

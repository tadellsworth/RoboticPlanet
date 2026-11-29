// A squeezed rival keeps its Workers where they can walk on a charge (the owner's Long haul game, Warlord, Nov 28 2026).
// The fixture is the owner's own save from minute 37 of that game (tools/fixtures/long-haul-warlord-min37.json.gz): the
// rival (colony 2) holds the top of the map; the player holds nearly all the rest. Before the fix it put an Outpost
// 150 tiles' walk away in the player's half every minute, kept road plans 50 to 80 rows deep, and three Outpost sites
// down a long road by the player's land sat for ten minutes with two Fiber "on the way" that never came.
//  1. For four minutes (the player idle), no site it places is more than 60 tiles' walk (a real path) from its Command
//     Base, Fuel Stations, Outposts and stores, and none lies deep in the player's half.
//  2. Its road plans deep in the player's half are called off within a minute.
//  3. A site nothing reaches for five minutes, though the goods it lacks lie in store, is given up even with goods
//     "on the way" (aiHotSites).
// node tools/ai-overreach-test.js
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { gunzipSync } = require('node:zlib');
const path = require('node:path');

const modules = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'];
const code = modules.map((name) => readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8')).join('\n');
const save = JSON.parse(gunzipSync(readFileSync(path.join(__dirname, 'fixtures', 'long-haul-warlord-min37.json.gz'))).toString('utf8')).game;

const run = (body) => new Function('sfx', 'SAVE', code + '\n' + body)(() => {}, save);

// 1) and 2): four minutes on from the save, the player idle.
const A = run(`
  deserializeGame(SAVE);
  const R = 1;
  const homes = () => S.buildings.filter((b) => !b.dead && b.owner === R && b.built && (BDEFS[b.type].charger || BDEFS[b.type].store || b.type === 'lander' || b.type === 'outpost' || b.type === 'keep'));
  const walk = (x, y) => {
    let best = Infinity;
    for (const b of homes()) { if (dist(b.x, b.y, x, y) >= best) continue; const p = findPath(b.x, b.y, x, y, R, { who: R }); if (p && p.length < best) best = p.length; }
    return best;
  };
  const sites = [];
  const place = placeSite;
  placeSite = function (owner, type, i, j, ...rest) {
    const r = place(owner, type, i, j, ...rest);
    if (owner === R && r && r.ok && type !== 'ramp') sites.push({ at: +(S.time / 60).toFixed(2), type, x: i, y: j, walk: walk(i, j) });
    return r;
  };
  const deepPlans = () => { let n = 0; for (let t = 0; t < S.W * S.H; t++) if (((t / S.W) | 0) > 45 && planBy(t, R)) n++; return n; };
  const plans0 = deepPlans();
  S.players[0].passive = true;
  const end = S.tick + Math.round(240 / SIM_STEP), oneMin = S.tick + Math.round(60 / SIM_STEP);
  let plans1 = -1;
  while (S.tick < end) { simStep(SIM_STEP); if (S.tick === oneMin) plans1 = deepPlans(); }
  return { sites, plans0, plans1 };
`);
const far = A.sites.filter((s) => s.walk > 60 || s.y > 45);
assert.ok(A.sites.length > 0, 'the rival kept building');
assert.deepEqual(far, [], 'no site more than 60 tiles\' walk from home, nor deep in the player\'s half: ' + JSON.stringify(far));
assert.ok(A.plans0 > 0, 'the save has the rival\'s deep road plans');
assert.equal(A.plans1, 0, 'its road plans deep in the player\'s half are called off within a minute');

// 3) A site whose goods never arrive, though they lie in store.
const B = run(`
  deserializeGame(SAVE);
  const R = 1, P = S.players[R], L = getE(P.lander);
  let at = null;
  for (let r = 2; r < 9 && !at; r++) for (let y = L.y - r; y <= L.y + r && !at; y++) for (let x = L.x - r; x <= L.x + r && !at; x++)
    if (inMap(x, y) && S.owner[tIdx(x, y)] === R && canPlace(R, 'depot', x, y, true).ok) at = { x, y };
  const b = placeSite(R, 'depot', at.x, at.y).building;
  const have = playerGoods(R);
  const enough = Object.keys(siteCost(b)).every((g) => have[g] >= siteCost(b)[g]);
  let gone = -1;
  for (let k = 0; k < 140 && gone < 0; k++) {
    S.time += 3;
    b.inc.fiber = 1; // (always some on the way, never arriving)
    aiHotSites(R, S.buildings.filter((e) => !e.dead && e.owner === R));
    if (b.dead) gone = k * 3;
  }
  return { enough, gone, cost: siteCost(b) };
`);
assert.ok(B.enough, 'the goods it lacks lie in store');
assert.ok(B.gone >= 290 && B.gone <= 330, 'a site nothing reaches for five minutes is given up, goods "on the way" or not: ' + JSON.stringify(B));

console.log('ai-overreach-test: ok', JSON.stringify({ sites: A.sites.length, plans: [A.plans0, A.plans1], idleGone: B.gone }));

// A Warlord doesn't put its ordinary Mines by Uranium from minute 15 on (aiUranium sees to that), and a Mine with nothing it may dig is taken down.
// In a full game of Dec 24 2026 two colonies had seven and nine Mines round a single Uranium vein each, dug no Ore for 25
// minutes with 2,100 Ore on the map, and made no robots for the last 40 (see aiSearchSpot's uran).
//  1. From minute 15 Uranium alone is no spot for a Warlord's Mine; before that it is.
//  2. A Mine with no Ore in reach, and only Uranium on a foe's land, is taken down then; one that can dig its Uranium stays.
// node tools/mine-uranium-test.js
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { gunzipSync } = require('node:zlib');
const path = require('node:path');

const modules = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'];
const code = modules.map((name) => readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8')).join('\n');
const save = JSON.parse(gunzipSync(readFileSync(path.join(__dirname, 'fixtures', 'long-haul-warlord-min37.json.gz'))).toString('utf8')).game;
const out = new Function('sfx', 'SAVE', code + `
  deserializeGame(SAVE);
  S.players[0].passive = true;
  const R = 1, P = S.players[R], L = getE(P.lander), r = BDEFS.mine.radius, out = { nukes: nukeOn() };
  // No Ore and no Uranium anywhere, and no Mine: then one Uranium vein in the middle of the rival's own land.
  for (const b of S.buildings) if (b.type === 'mine' && b.owner === R) demolish(b);
  for (let t = 0; t < S.W * S.H; t++) if (S.res[t] === R_ORE || S.res[t] === R_URANIUM) { S.res[t] = 0; S.amt[t] = 0; }
  P.avoid = [];
  const inOwn = (x, y) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (!inMap(x + i, y + j) || S.owner[tIdx(x + i, y + j)] !== R) return false; return true; };
  let v = null, m = null;
  const now = S.time; S.time = 600; // (minute 10, for the search alone)
  for (let d = 4; d < 22 && !m; d++) for (let y = L.y - d; y <= L.y + d && !m; y++) for (let x = L.x - d; x <= L.x + d && !m; x++) {
    if (!inMap(x, y) || S.bAt[tIdx(x, y)] || S.res[tIdx(x, y)] || !walkable(tIdx(x, y)) || !inOwn(x, y) || hotFor(R, tIdx(x, y)) || S.zone[tIdx(x, y)] !== S.zone[tIdx(L.x, L.y)]) continue;
    S.res[tIdx(x, y)] = R_URANIUM; S.amt[tIdx(x, y)] = 3;
    m = aiSearchSpot(R, 'mine', L);
    if (m) v = [x, y]; else { S.res[tIdx(x, y)] = 0; S.amt[tIdx(x, y)] = 0; }
  }
  out.vein = v; out.plain = !!m;
  const vt = tIdx(v[0], v[1]);
  S.time = now; out.late = now; out.dry = aiSearchSpot(R, 'mine', L);
  const s = placeSite(R, 'mine', m.x, m.y); out.placed = s.ok;
  const b = s.building; completeBuilding(b); b.born = S.time - 120;
  for (const q of S.buildings) if (q.owner === R && q.stock && q.stock.ore) q.stock.ore = 0;
  let f = null; // (Ore counts as running dry only with a Bot Foundry, and the save's rival has none)
  for (let d = 3; d < 22 && !f; d++) for (let y = L.y - d; y <= L.y + d && !f; y++) for (let x = L.x - d; x <= L.x + d && !f; x++)
    if (inMap(x, y) && canPlace(R, 'foundry', x, y, true).ok) { const q = placeSite(R, 'foundry', x, y); if (q.ok) { f = q.building; completeBuilding(f); } }
  out.foundry = !!f;
  aiThink(R); out.low = P.oreLow; out.keeps = !b.dead;
  S.owner[vt] = 0; aiThink(R); out.gone = !!b.dead;
  return out;
`)(() => {}, save);
assert.ok(out.nukes, 'the save has Uranium in play');
assert.ok(out.plain, 'Uranium on its own land is a spot for a Mine at minute 10');
assert.ok(out.late >= 900, 'the save is past minute 15');
assert.equal(out.dry, null, 'not from minute 15 on');
assert.ok(out.foundry, 'a Bot Foundry went up');
assert.ok(out.low, 'its Ore runs dry in the save, with none on the map');
assert.ok(out.keeps, 'a Mine at Uranium it may dig stays');
assert.ok(out.gone, 'one whose Uranium is a foe\'s, with no Ore in reach, is taken down');
console.log('mine-uranium-test: ok ' + JSON.stringify({ vein: out.vein }));

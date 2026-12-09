// Headless check (the owner's ask, Dec 9 2026): a cut-off base served by an Airship line counts as connected. A Mooring
// Mast whose far Mast is joined to home by road, with an Airship on the line, is not "No road to storage", nor is a
// building joined to it by road out there; with no Airship on the line, both are. Same game twice: same hash.
// Run: node tools/air-supplied-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c); vm.runInContext(source, c); return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const scene = (ship) => `
  newGame({ seed: 5, mode: 'colony', size: 3, rough: 0, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  const L = getE(S.players[0].lander), lx = Math.floor(L.x), ly = Math.floor(L.y);
  // Flat open ground all round; a far patch 40 tiles off with no road to home.
  for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; }
  computeZones && computeZones();
  const near = preBuild(0, 'mast', lx + 3, ly + 3, { road: true }); near.built = true;
  const fy = ly + 40 < S.H - 4 ? ly + 40 : ly - 40;
  const far = addBuilding(0, 'mast', lx, fy, true);
  const farm = addBuilding(0, 'smelter', lx + 4, fy, true);
  for (let i = lx + 1; i <= lx + 3; i++) setRoad(i, fy, true, 0);
  near.line = far.id; far.line = near.id;
  if (${ship}) { const a = addBot(0, 'airship', near.x + 0.5, near.y + 0.5); a.home = near.id; }
  S.roadVer = (S.roadVer || 0) + 1; airChanged && airChanged();
  for (let k = 0; k < 90; k++) simStep(SIM_STEP);
  return { near: !!near.unlinked, far: !!far.unlinked, farm: !!farm.unlinked, roads: [lx+1,lx+2,lx+3].map((i) => S.road[tIdx(i, fy)]), h: hashState() };`;
{
  const r = run(mk(), scene(true));
  check(`an Airship on the line: the far Mast is connected (unlinked ${r.far})`, r.far === false, r);
  check(`an Airship on the line: a building joined to the far Mast by road is connected (unlinked ${r.farm})`, r.farm === false, r);
  const r2 = run(mk(), scene(true));
  check('same game twice: same hash', r.h === r2.h, { a: r.h, b: r2.h });
}
{
  const r = run(mk(), scene(false));
  check(`no Airship on the line: the far Mast and the building by it have no road to storage`, r.far === true && r.farm === true, r);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

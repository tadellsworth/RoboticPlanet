// Headless check (the owner's ask, Dec 9 2026): a cut-off base served by an Airship line counts as connected. A Mooring
// Mast whose far Mast is joined to home by road, with an Airship on the line, is not "No road to storage", nor is a
// building joined to it by road out there; with no Airship on the line, both are. Same game twice: same hash.
// Also (Dec 24 2026): an Ammo Plant with a stock limit, supplied by air from an Airfield that holds Ammo itself. Each asked
// the other what it has to keep, round and round, and the game stopped ("Maximum call stack size exceeded"). The same with
// a Launch Pad (a Shuttle, space maps) and a Sub Pen (a Cargo Sub, the ocean floor), Ammo or Fuel.
// Run: node tools/air-supplied-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const files = ['util', 'defs', 'world', 'path', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'sim', 'ai', 'missions', 'orders'];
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
{
  const game = `
    newGame({ seed: 5, mode: 'colony', size: 3, rough: 0, events: false, murmur: 'off' });
    for (const P of S.players) P.aiT = 1e9;
    const L = getE(S.players[0].lander), lx = Math.floor(L.x), ly = Math.floor(L.y);
    for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; }
    computeZones && computeZones();
    const field = addBuilding(0, 'airfield', lx + 8, ly + 6, true), fy = ly + 40 < S.H - 4 ? ly + 40 : ly - 40;
    const plane = addBot(0, 'cargoplane', field.x, field.y); plane.home = field.id;
    const works = addBuilding(0, 'armory', lx, fy, true);
    field.stock.ammo = 12; field.stock.fuel = 40; works.limit = 24; works.airSupply = true;
    airChanged && airChanged();
    let err = '', most = 0;
    try { for (let k = 0; k < 120; k++) { simStep(SIM_STEP); most = Math.max(most, limitTotal(0, 'ammo')); } } catch (e) { err = String(e.message || e); }
    return { base: !!airBaseNear(0, works.x, works.y), sup: !!works.airSupply, err, most, have: tickTotal(0, 'ammo'), h: err ? 0 : hashState() };`;
  const r = run(mk(), game), r2 = run(mk(), game);
  check('a factory with a stock limit, supplied by air from an Airfield that holds the same good: the game goes on', !r.err && r.base && r.sup, r);
  check('and it comes out the same twice', r.h === r2.h, { a: r.h, b: r2.h });
}
for (const [name, shape, pad, craft, fac, good] of [
  ['an Ammo Plant and a Launch Pad with Ammo', '(s) => s.vfleet', 'launchpad', 'shuttle', 'armory', 'ammo'],
  ['a Refinery and a Launch Pad with Fuel', '(s) => s.vfleet', 'launchpad', 'shuttle', 'refinery', 'fuel'],
  ['an Ammo Plant and a Sub Pen with Ammo', '(s) => s.ocean', 'subpen', 'cargosub', 'armory', 'ammo'],
]) {
  const r = run(mk(), `
    newGame({ seed: 5, mode: 'versus', shape: SHAPE_PRESETS.findIndex(${shape}), size: 1, players: 2, humans: [0, 1], murmur: 'off' });
    const L = getE(S.players[1].lander), A = preBuild(1, '${pad}', L.x, L.y, { reach: 30 }), M = preBuild(1, '${fac}', L.x + 3, L.y, { reach: 34 });
    if (!A || !M) return { placed: false };
    A.stock.${good} = 12; A.stock.fuel = Math.max(A.stock.fuel || 0, 8);
    const u = addBot(1, '${craft}', A.x, A.y); u.home = A.id; u.inside = A.id;
    let err = '';
    try { applyOrder(1, 'airSupply', [M.id, true], 1); for (let k = 0; k < 200; k++) simStep(SIM_STEP); } catch (e) { err = String(e.message || e); }
    return { placed: true, base: (airBaseNear(1, M.x, M.y) || {}).type, sup: !!M.airSupply, limit: stockLimit(M), err };`);
  check(`${name}, supplied from it, with a stock limit: the game goes on`, r.placed && !r.err && r.base === pad && r.sup && r.limit > 0, r);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

// Headless checks of the grow lamps (LAMP in js/defs.js; js/world.js), on a map with caves, every order by the command path:
//  1. Where they go: in a cave, not on the surface, and not on a map with no caves. No Bio Farm in the dark.
//  2. A Farm Lamp makes farm ground out to 4 tiles, a Bio Farm goes up in its light and makes Fuel from it.
//  3. A Grove Lamp's Agribot plants stalks, and a Harvester brings in Fiber.
//  4. A Farm Lamp gone takes its ground with it, but not what a second one reaches.
//  5. A save halfway plays on to the same hash.
// Run: node tools/lamps-test.js
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const T = fs.readFileSync(path.join(__dirname, 'caves-test.js'), 'utf8'), files = eval(/const files = (\[[^\]]*\](?:\.\w+\([^\n]*\))?);/.exec(T)[1]);
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const mk = () => { const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c); return c; };
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const HELP = `
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const at = (type) => S.buildings.filter((b) => !b.dead && b.type === type), lit = () => { let n = 0; for (let t = S.W * S.H; t < S.fert.length; t++) n += S.fert[t]; return n; };
  const free = (x, y) => S.terrain[tIdx(x, y)] === T_GROUND && !S.res[tIdx(x, y)] && !S.bAt[tIdx(x, y)] && !S.road[tIdx(x, y)];
`;
const c = mk();
const a = run(c, `${HELP}
  newGame({ mode: 'colony', shape: 0, seed: 11, size: 2, rough: 1, rich: 2, murmur: 'off', caves: true });
  const L = getE(S.players[0].lander), Q = [];
  // the widest open floor of any cave, cleared of what lies on it
  let best = null;
  for (const q of S.ug.c) { let n = 0; const qy = (q.y | 0) + S.ug.k; lampEach(q.x | 0, qy, (t) => { if (S.terrain[t] === T_GROUND) n++; }); if (!best || n > best.n) best = { n, x: q.x | 0, y: qy }; }
  const { x, y } = best; lampEach(x, y, (t) => { S.res[t] = 0; S.amt[t] = 0; }); S.res[tIdx(x, y)] = 0; S.terrain[tIdx(x, y)] = T_GROUND; computeZones();
  addBuilding(0, 'outpost', x + 1, y + 3, true); for (let k = 0; k < 40; k++) simStep(SIM_STEP);
  const why = { farm: canPlace(0, 'farm', x, y).reason, grower: canPlace(0, 'grower', x, y).reason, lamp: canPlace(0, 'farmlamp', x, y).reason, up: canPlace(0, 'farmlamp', L.x + 3, L.y).reason, nursery: worldBan('nursery', tIdx(x, y)) };
  const F = addBuilding(0, 'farmlamp', x, y, true); step(75);
  globalThis.P = { x, y, F: F.id };
  const n = lit(), room = lampSoil(F), far = (() => { let m = 0; for (let t = S.W * S.H; t < S.fert.length; t++) if (S.fert[t]) m = Math.max(m, dist2(t % S.W, (t / S.W) | 0, x, y)); return m; })();
  return { why, n, room, far, status: F.status, surf: lampWhy('farmlamp', 5) };`);
check('a Bio Farm and a Grove Planter have no light in a cave, and the lamps go there alone', /Farm Lamp/.test(a.why.farm) && /Grove Lamp/.test(a.why.grower) && a.why.lamp === '' && /cave/.test(a.why.up) && /light/.test(a.why.nursery), a);
check('a Farm Lamp turns all the open ground in its light into farm ground, and no more', a.n > 12 && a.room[0] === a.n && a.room[1] === 0 && a.far <= 16.3 && /^Lighting/.test(a.status), a);
const b = run(c, `${HELP}
  const { x, y } = P; let spot = null;
  lampEach(x, y, (t, d) => { const i = t % S.W, j = (t / S.W) | 0; if (!spot && d >= 3 && canPlace(0, 'farm', i, j).ok) spot = [i, j]; });
  if (!spot) return { spot };
  const B = addBuilding(0, 'farm', spot[0], spot[1], true); addBot(0, 'agribot', spot[0], spot[1] + 1);
  let fuel = 0; step(420, () => { fuel = Math.max(fuel, B.stock.fuel || 0); return fuel >= 3; });
  return { spot, fuel, status: B.status, dry: !!B.depleted, crops: reachableRes(B.x, B.y, 3, R_CROP) };`);
check('a Bio Farm in its light grows Fuel', !!b.spot && b.fuel >= 3 && !b.dry, b);
const g = run(c, `${HELP}
  const { x, y } = P; const F = getE(P.F), farm = at('farm')[0]; destroyBuilding(farm);
  const before = lit(); const F2 = addBuilding(0, 'farmlamp', x + 3, y, true); step(40); const two = lit();
  destroyBuilding(F); const one = lit(), [n2] = lampSoil(F2); destroyBuilding(F2); const none = lit();
  lampEach(x, y, (t) => { S.res[t] = 0; S.amt[t] = 0; });
  const G = addBuilding(0, 'grovelamp', x, y, true); addBot(0, 'agribot', x, y + 1); step(150);
  const planted = reachableRes(x, y, 4, R_STALK), status = G.status;
  const H = addBuilding(0, 'harvester', x - 2, y, true); addBot(0, 'worker', x - 2, y + 1);
  let fiber = 0; step(300, () => { fiber = Math.max(fiber, H.stock.fiber || 0); return fiber >= 3; });
  return { before, two, one, n2, none, planted, status, fiber, hs: H.status };`);
check('a Farm Lamp gone takes its farm ground with it, but for what another one lights', g.two >= g.before && g.one > 0 && g.one < g.two && g.none === 0, g);
check('a Grove Lamp\'s Agribot plants stalks in the cave, and a Harvester cuts Fiber from them', g.planted >= 3 && g.fiber >= 3, g);
const s = run(c, `${HELP} const { x, y } = P; addBuilding(0, 'farmlamp', x + 3, y, true); step(9); globalThis.SAVE = serializeGame(); step(60); return { h: hashState() >>> 0, n: lit() };`);
const c2 = mk(); c2.SAVE = c.SAVE ?? vm.runInContext('SAVE', c);
const s2 = run(c2, `${HELP} deserializeGame(SAVE); step(60); return { h: hashState() >>> 0, n: lit() };`);
check('a save halfway plays on to the same hash', s.h === s2.h && s.n > 5 && s.n === s2.n, { s, s2 });
const o = run(mk(), `newGame({ seed: 5, mode: 'colony', size: 1 }); const L = getE(S.players[0].lander); return { why: canPlace(0, 'grovelamp', L.x + 3, L.y).reason };`);
check('none on a map with no caves', /none under this map/.test(o.why), o);
const keys = fs.readFileSync(path.join(__dirname, '..', 'art', 'tod', 'tod-keys.js'), 'utf8');
check('their night pictures are listed (without that they stand dark)', ['grovelamp', 'farmlamp'].every((t) => [0, 1].every((k) => keys.includes(`"${t}@${k}"`))));
process.exit(fails ? 1 : 0);

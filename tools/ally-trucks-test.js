// Headless checks for supply runs by truck from a computer ally (ai.js allyRuns; the Ally panel's Ask for goods). A 2v2
// team game, you (player 0) with computer ally 1; everyone else asleep, so only what the test does happens.
//  1. A road joins the two Command Bases: asked for Cement, the ally takes it out of its stock at once, its Freight
//     Truck drives it over the road to your Command Base and unloads, and goes home empty.
//  2. The same, with the truck destroyed on the way: nothing arrives, the load lies in crates, and you hear of it.
//  3. No road: the goods go by air (the old way, slower), and the ally says so and that a road would join you.
//  3b. A road but no vehicle: it waits for one, then sends it by air.
//  4. Save and load in the middle of a run: the loaded game hashes the same and plays on in lockstep.
// Run: node tools/ally-trucks-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const script = new vm.Script(source, { filename: 'terrafall.js' });
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  script.runInContext(c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c) ?? 'null');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// The scene: everyone asleep; the ally has 200 Cement and one Freight Truck in its Command Base; with `road`, a road
// from its Command Base to yours (along a walking route between them).
const SCENE = (road) => `newGame({ seed: 4, shape: 0, players: 4, teams: true, humans: [0], mode: 'versus', murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  globalThis.until = (fn, secs) => { for (let k = 0; k < 30 * secs && !fn(); k++) { if (k % 30 === 0) for (const u of S.bots) u.bat = 100; simStep(SIM_STEP); } return fn(); };
  const L0 = getE(S.players[0].lander), L1 = getE(S.players[1].lander);
  for (const u of S.bots) if (u.owner === 1 && BOTS[u.type].haul) { u.dead = true; S.byId.delete(u.id); }
  S.bots = S.bots.filter((u) => !u.dead);
  for (const b of S.buildings) if (b.owner === 1 && BDEFS[b.type].store) for (const g in b.stock) b.stock[g] = 0;
  L1.stock.cement = 200;
  const v = addBot(1, 'truck', L1.x, L1.y); enterBuilding(v, L1);
  globalThis.VAN = v.id;
  if (${road}) {
    const p = findPath(L1.x, L1.y, L0.x, L0.y, undefined, {});
    let prev = tIdx(L1.x, L1.y);
    for (const t of p) {
      const a = prev % S.W, b = (prev / S.W) | 0, i = t % S.W, j = (t / S.W) | 0;
      // (a diagonal step: a road needs the corner too, one that a truck can step onto from both sides)
      if (a !== i && b !== j) for (const k of [tIdx(i, b), tIdx(a, j)]) if (!S.bAt[k] && walkable(k) && canStep(prev, k) && canStep(k, t)) { setRoad(k % S.W, (k / S.W) | 0, true, 0); break; }
      if (!S.bAt[t]) setRoad(i, j, true, 0);
      prev = t;
    }
    globalThis.ROADLEN = p.length;
  }
  globalThis.CEM0 = L0.stock.cement || 0;
  return { d: Math.round(dist(L0.x, L0.y, L1.x, L1.y)), teams: S.teams, ally: allies(0, 1) };`;
const ask = `return ORDERS.allyCmd(0, 1, 'goods', 'cement');`;
const state = `const L0 = getE(S.players[0].lander), L1 = getE(S.players[1].lander), v = getE(VAN);
  return { mine: (L0.stock.cement || 0) - CEM0, his: L1.stock.cement || 0, runs: (S.allyRuns || []).map((R) => ({ left: R.left, got: R.got, lost: R.lost, vs: R.vs.length })),
    air: (S.allyShips || []).length, van: v && !v.dead ? { task: v.task && v.task.type, phase: v.task && v.task.phase, carry: v.carryN || 0, run: v.allyRun || 0, x: Math.floor(v.x), y: Math.floor(v.y) } : null,
    msgs: S.msgs.filter((m) => m.p === 0 || m.p === undefined).map((m) => m.text).slice(-6) };`;

// 1. By road.
{
  const c = mk();
  const sc = run(c, SCENE(true));
  check('a 2v2 team game, player 1 my ally', sc.ally && sc.teams[1] === sc.teams[0], sc);
  const r = run(c, ask);
  check('the ally takes the order', r.n === 1, r);
  let s = run(c, state);
  check('the ally\'s stock is taken at once (30% of 185, at most 40)', s.his === 160, s);
  check('a run by truck, nothing by air', s.runs.length === 1 && s.air === 0 && s.runs[0].vs === 1, s);
  check('the ally says it is loading its trucks', s.msgs.some((m) => /loading on our trucks/.test(m)), s.msgs);
  run(c, `until(() => { const v = getE(VAN); return v.task && v.task.phase === 'toDst' && !v.inside; }, 60); return 0;`);
  s = run(c, state);
  check('the truck leaves loaded with eight', s.van && s.van.phase === 'toDst' && s.van.carry === 8, s.van);
  const ok = run(c, `return until(() => !(S.allyRuns || []).length, 900);`);
  s = run(c, state);
  check('all 40 Cement arrive at my Command Base, by truck', ok && s.mine === 40, s);
  check('arrival messages', s.msgs.some((m) => /arrived at your Command Base/.test(m)), s.msgs);
  run(c, `until(() => { const v = getE(VAN); return v.inside === S.players[1].lander; }, 300); return 0;`);
  s = run(c, state);
  check('the empty truck drives home', s.van && !s.van.run && s.van.carry === 0 && run(c, `return getE(VAN).inside === S.players[1].lander;`), s.van);
}

// 2. The truck destroyed on the way: nothing arrives.
{
  const c = mk();
  run(c, SCENE(true));
  run(c, ask);
  run(c, `until(() => { const v = getE(VAN), L0 = getE(S.players[0].lander); return v.task && v.task.phase === 'toDst' && !v.inside && dist(v.x, v.y, L0.x, L0.y) < dist(L0.x, L0.y, getE(S.players[1].lander).x, getE(S.players[1].lander).y) / 2; }, 200); return 0;`);
  run(c, `const v = getE(VAN); globalThis.AT = [Math.floor(v.x), Math.floor(v.y)]; damageBot(v, 999); return 0;`);
  run(c, `until(() => false, 3); return 0;`);
  const s = run(c, state);
  check('the truck is gone', !s.van, s.van);
  check('nothing arrived', s.mine === 0, s);
  check('the run counts the load lost, none got', s.runs.length === 1 && s.runs[0].lost === 8 && s.runs[0].got === 0, s.runs);
  check('I hear the truck was lost', s.msgs.some((m) => /truck with 8 cement for you was lost on the road/.test(m)), s.msgs);
  const crates = run(c, `return (S.loot || []).filter((l) => l.x === AT[0] && l.y === AT[1]).map((l) => l.goods.cement || 0);`);
  check('its load lies in crates where it fell', crates.length === 1 && crates[0] === 8, crates);
}

// 3. No road: by air, and the ally says why.
{
  const c = mk();
  run(c, SCENE(false));
  const r = run(c, ask);
  const s = run(c, state);
  check('no road: by air', r.n === 1 && s.air === 1 && !s.runs.length && s.his === 160, s);
  check('the ally says so, and that a road would do', s.msgs.some((m) => /No road between our bases: .*by air.*slower\. Join our roads for truck deliveries\./.test(m)), s.msgs);
  const ok = run(c, `return until(() => !(S.allyShips || []).length, 200);`);
  check('it lands', ok && run(c, state).mine === 40, run(c, state));
}

// 3b. A road but no vehicle at all (and no Bot Foundry to make one): it says so, then sends it by air, never silently.
{
  const c = mk();
  run(c, SCENE(true));
  run(c, `const v = getE(VAN); v.dead = true; S.byId.delete(v.id); S.bots = S.bots.filter((u) => !u.dead); for (const b of S.buildings) if (b.owner === 1 && BDEFS[b.type].bots) b.orders = {}; return 0;`);
  run(c, ask);
  let s = run(c, state);
  check('no truck free: the ally says it waits for one', s.runs.length === 1 && s.msgs.some((m) => /no truck free yet/.test(m)), s);
  run(c, `until(() => !(S.allyRuns || []).length, 120); return 0;`);
  s = run(c, state);
  check('none comes: the rest goes by air, and it says so', s.air === 1 && s.msgs.some((m) => /No truck free: 40 cement sent by air/.test(m)), s);
}

// 4. Save and load in the middle of a run.
{
  const a = mk();
  run(a, SCENE(true));
  run(a, ask);
  run(a, `until(() => { const v = getE(VAN); return v.task && v.task.phase === 'toDst' && !v.inside; }, 60); until(() => false, 4); while (S.tick % 15 === 0) simStep(SIM_STEP); return 0;`);
  const json = vm.runInContext('serializeGame()', a);
  const h0 = run(a, 'return hashState() >>> 0;');
  const b = mk();
  b.SAVE = json;
  run(b, `deserializeGame(SAVE); globalThis.VAN = ${run(a, 'return VAN;')}; globalThis.CEM0 = ${run(a, 'return CEM0;')}; return 0;`);
  const h1 = run(b, 'return hashState() >>> 0;');
  check('mid-run save loads with the same hash', h0 === h1, { h0, h1 });
  check('the run is in the save', run(b, 'return (S.allyRuns || []).length;') === 1 && run(b, 'return getE(VAN).allyRun > 0;'));
  let same = true;
  for (let k = 0; k < 20 && same; k++) {
    const step = 'for (let i = 0; i < 90; i++) simStep(SIM_STEP); return hashState() >>> 0;';
    const x = run(a, step), y = run(b, step);
    if (x !== y) { same = false; check('lockstep after load', false, { k, x, y }); }
  }
  if (same) check('both play on in lockstep for a minute', true);
}

console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);

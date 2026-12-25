// A carrier too low for every job that waits goes and fills up by itself (CARRY_FILL, carrierWaits, js/sim.js; Dec 24 2026).
// A job asks 30 charge and half a point a tile of the way to its pickup. An idle Tanker with 46 left, 50 tiles from the
// Command Base that held all the Fuel, was refused every run, and at 45 or more it never went to fill up: it stood for
// good, and with it the colony's only Fuel. The same for every carrier, each played here with the real game code:
//  1. a Tanker, Freight Truck, Road Train and Hauler left low at a far Depot fill up and do the job that waits;
//  2. one parked where there is Fuel fills up on the spot; a full one 150 tiles off takes the job; one with nowhere to
//     fill up goes as it is (as before);
//  3. across a ferry line, down in a cave, and a Container Ship between two Ports;
//  4. nobody walks back and forth, a job that another carrier takes sends nobody, and a second low carrier stays put
//     while the first is on its way;
//  5. enemies on its only road: it doesn't walk to and fro until it is flat or shot (one low Hauler set off 78 times in ten
//     minutes past a Murmur nest; Dec 25 2026, fillBarred): it stays put with what it has, takes a station this side of
//     them if there is one, and goes once they have left;
//  6. its waits survive a save, and the same game played twice hashes the same.
// Run: node tools/carrier-fill-test.js [root=DIR]
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = (process.argv.find((a) => a.startsWith('root=')) || 'root=' + path.join(__dirname, '..')).slice(5);
const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'caves'].map((f) => fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8')).join('\n');
const script = new vm.Script(source);
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  script.runInContext(c);
  return c;
};
// A bare strip of the colony's own land with one straight road north from the Command Base, `len` tiles long, and nobody about.
const STRIP = (len, size) => `
  newGame({ seed: 5, mode: '${size === 5 ? 'versus' : 'colony'}', size: ${size}, rough: 0, rich: 2, events: false, murmur: 'off', nuke: false, mega: false });
  for (const P of S.players) P.aiT = 1e9;
  const L0 = getE(S.players[0].lander), E = S.elev[tIdx(L0.x, L0.y)], len = ${len}, foe = S.players[1] && !S.players[1].absent && getE(S.players[1].lander);
  for (const b of S.buildings) if (b !== L0 && b !== foe && !b.dead) destroyBuilding(b, false, true);
  S.bots = []; S.loot = []; S.wrecks = []; S.posts = []; S.uplinks = [];
  const X0 = L0.x - 3, X1 = L0.x + 6;
  for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) {
    const t = tIdx(i, j);
    if (foe && Math.abs(i - foe.x) < 9 && Math.abs(j - foe.y) < 9 && (i < X0 || i > X1)) continue;
    S.terrain[t] = T_GROUND; S.elev[t] = E; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.road[t] = 0;
  }
  const RX = L0.x + 1;
  for (let j = L0.y - len; j <= L0.y + 1; j++) setRoad(RX, j, true, 0);
  S.roadVer = (S.roadVer || 0) + 1; computeZones();
  const put = (type, dy, stock = {}) => { const b = addBuilding(0, type, RX + 1, L0.y + dy, true); b.stock = Object.assign({}, stock); return b; };
  const bot = (type, b, bat) => { const u = addBot(0, type, b.x, b.y); u.x = b.x + 0.5; u.y = b.y + 0.5; u.inside = b.id; u.bat = bat; return u; };
  L0.stock = { alloy: 200, chip: 100, cement: 200, stone: 200, fuel: 60 };
  // (How often each robot set off to fill up or charge, and when: seen from outside, each step.)
  const trips = new Map(), seen = new Map();
  const play = (secs, each) => { for (let k = 0; k < 30 * secs; k++) { simStep(SIM_STEP); for (const u of S.bots) { const t = u.task && (u.task.type === 'refuel' || u.task.type === 'charge') ? u.task : null; if (t && seen.get(u.id) !== t) trips.set(u.id, (trips.get(u.id) || 0) + 1); seen.set(u.id, t); } if (each && each()) return S.time; } return -1; };
`;
const run = (setup, code) => { const c = mk(); return JSON.parse(vm.runInContext(`JSON.stringify((() => { ${setup} ${code} })())`, c)); };

// ---- 1. each kind, left low at a Depot 50 tiles out, with the job's goods and the Fuel at the Command Base
{
  const r = run(STRIP(52, 4), `
    const dep = put('depot', -50), dry = put('charger', -46);
    const u = bot('tanker', dep, 46);
    const w = bot('worker', L0, 100), hau = bot('hauler', L0, 100);
    const at = play(240, () => (dry.stock.fuel || 0) + (dry.energy || 0) > 0);
    return { at, bat: u.bat, trips: trips.get(u.id) || 0, fuel: L0.stock.fuel };
  `);
  check('Tanker: with 46 left, 50 tiles from the only Fuel, it fills up and brings the dry Fuel Station its Fuel', r.at > 0 && r.trips === 1, r);
}
for (const [type, order, name] of [['truck', 20, 'Freight Truck'], ['roadtrain', 60, 'Road Train']]) {
  const r = run(STRIP(52, 4), `
    const dep = put('depot', -50, { fuel: 0 }), mid = put('depot', -46);
    const u = bot('${type}', dep, 50);
    bot('worker', L0, 100); bot('hauler', L0, 100);
    S.players[0].noHaulers = false;
    applyOrder(0, 'keep', [mid.id, 'cement', ${order}]);
    let brought = 0;
    const at = play(360, () => { for (const v of S.bots) if (v !== u && v.task && v.task.type === 'haul') brought = 1; return (mid.stock.cement || 0) >= ${Math.min(order, type === 'truck' ? 8 : 30)}; });
    return { at, bat: u.bat, trips: trips.get(u.id) || 0, cement: mid.stock.cement || 0, brought };
  `);
  check(name + ': with 50 left, 50 tiles from the Fuel and the goods, it fills up and brings the supply order', r.at > 0 && r.trips === 1, r);
}
{
  const r = run(STRIP(52, 4), `
    const dep = put('depot', -50), site = put('depot', -20), cs = put('charger', -28, { fuel: 6 });
    const u = bot('hauler', dep, 52);
    bot('worker', L0, 100);
    applyOrder(0, 'keep', [site.id, 'cement', 5]);
    const at = play(300, () => (site.stock.cement || 0) >= 2);
    return { at, bat: u.bat, trips: trips.get(u.id) || 0 };
  `);
  check('Hauler: with 52 left, 50 tiles from the goods and no charger beside it, it charges and brings them', r.at > 0 && r.trips === 1, r);
}

// ---- 2. parked by Fuel; a full one a long way off; nowhere to fill up
{
  const r = run(STRIP(52, 4), `
    const dep = put('depot', -50, { fuel: 3 }), out = put('depot', -46), u = bot('truck', dep, 50);
    bot('worker', L0, 100); bot('hauler', L0, 100);
    applyOrder(0, 'keep', [out.id, 'cement', 20]);
    const at = play(240, () => (out.stock.cement || 0) >= 8);
    return { at, trips: trips.get(u.id) || 0, dep: dep.stock.fuel };
  `);
  check('Freight Truck: parked where there is Fuel, it fills up on the spot and goes', r.at > 0 && r.trips === 0 && r.dep === 2, r);
}
for (const [type, order] of [['tanker', 0], ['truck', 20], ['roadtrain', 60]]) {
  const r = run(STRIP(152, 5), `
    const dep = put('depot', -150), mid = put('depot', -120), dry = put('charger', -140);
    const u = bot('${type}', dep, 100);
    bot('worker', L0, 100); bot('hauler', L0, 100);
    if (${order}) applyOrder(0, 'keep', [mid.id, 'cement', ${order}]);
    const at = play(420, () => ${order} ? (mid.stock.cement || 0) >= 8 : (dry.stock.fuel || 0) + (dry.energy || 0) > 0);
    return { at, bat: u.bat, trips: trips.get(u.id) || 0 };
  `);
  check(`${type}: full, 150 tiles from the job's goods, it goes all the same`, r.at > 0, r);
}
{
  const r = run(STRIP(52, 4), `
    const dep = put('depot', -50), out = put('depot', -46), u = bot('truck', dep, 40);
    L0.stock.fuel = 0; bot('worker', L0, 100); bot('hauler', L0, 100);
    applyOrder(0, 'keep', [out.id, 'cement', 20]);
    const at = play(300, () => (out.stock.cement || 0) >= 8);
    return { at, trips: trips.get(u.id) || 0 };
  `);
  check('no Fuel anywhere: a truck with 40 left goes as it is', r.at > 0 && r.trips === 0, r);
}

// ---- 3. across a ferry line, down in a cave, a ship
{
  const r = run(STRIP(60, 4), `
    S.settings.shape = SHAPE_PRESETS.findIndex((x) => x.naval);
    for (let j = L0.y - 34; j <= L0.y - 28; j++) for (let i = 0; i < S.W; i++) { const t = tIdx(i, j); S.terrain[t] = T_WATER; S.elev[t] = 0; S.road[t] = 0; }
    S.roadVer++; computeZones();
    const a = put('port', -27), b = put('port', -35); setRoad(RX, L0.y - 27, true, 0); setRoad(RX, L0.y - 35, true, 0); S.roadVer++;
    const f = addBot(0, 'ferry', a.x + 0.5, a.y - 1); f.x = a.x + 0.5; f.y = a.y - 0.5; f.home = a.id; f.bat = 100;
    a.stock.fuel = 0; const line = setFerryLine(a, b);
    const dep = put('depot', -58), dry = put('charger', -54), u = bot('tanker', dep, 46);
    bot('worker', L0, 100); bot('hauler', L0, 100);
    const at = play(420, () => { f.bat = 100; return (dry.stock.fuel || 0) + (dry.energy || 0) > 0; });
    return { line, at, bat: u.bat, trips: trips.get(u.id) || 0, zone: [S.zone[tIdx(RX, L0.y)], S.zone[tIdx(RX, L0.y - 50)]] };
  `);
  check('across the water: a Tanker takes the ferry home, fills up and brings the Fuel back over', r.line === '' && r.at > 0 && r.trips === 1, r);
}
{
  const r = run(STRIP(110, 5), `
    S.settings.shape = SHAPE_PRESETS.findIndex((x) => x.naval);
    for (let j = 1; j < S.H - 1; j++) for (let i = RX + 3; i <= RX + 9; i++) { const t = tIdx(i, j); S.terrain[t] = T_WATER; S.elev[t] = 0; S.res[t] = 0; }
    S.roadVer++; computeZones();
    const at0 = (dy) => { const b = addBuilding(0, 'port', RX + 2, L0.y + dy, true); b.stock = {}; return b; };
    const a = at0(-1), b = at0(-100);
    a.stock = { cement: 60, fuel: 20 };
    const u = addBot(0, 'cargoship', b.x + 1.5, b.y + 0.5); u.x = b.x + 0.5; u.y = b.y + 0.5; u.inside = b.id; u.bat = 74;
    bot('worker', L0, 100); bot('hauler', L0, 100);
    applyOrder(0, 'keep', [b.id, 'cement', 30]);
    const at = play(420, () => (b.stock.cement || 0) >= 8);
    return { at, bat: u.bat, trips: trips.get(u.id) || 0 };
  `);
  check('a Container Ship with 74 left, 99 tiles from the only Port with Fuel, fills up there and brings the goods', r.at > 0 && r.trips === 1, r);
}
{
  const r = run('', `
    newGame({ shape: 0, seed: 11, size: 4, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', caves: true });
    for (const P of S.players) P.aiT = 1e9;
    const L0 = getE(S.players[0].lander), T = S.tunnels.find((q) => q.nat), [a, b] = T.p, c = ugCaveAt(b), XY = (t) => [t % S.W, (t / S.W) | 0];
    S.bots = [];
    L0.stock = { fuel: 60, cement: 100, alloy: 100, chip: 20 };
    const floor = ugTiles(c).filter((t) => S.terrain[t] === T_GROUND && t !== b).sort((p, q) => dist2(...XY(q), ...XY(b)) - dist2(...XY(p), ...XY(b)));
    const goal = floor[0];
    for (const t of ugTiles(c)) { S.res[t] = 0; S.amt[t] = 0; }
    const road = (t) => { S.res[t] = 0; setRoad(...XY(t), true, 0); };
    for (let t = 0; t < S.W * S.H; t++) if (!S.bAt[t]) { S.terrain[t] = T_GROUND; S.elev[t] = S.elev[a]; S.ramp[t] = 0; S.res[t] = 0; } else S.elev[t] = S.elev[a]; // (the surface flat, so a road runs straight over it)
    // (Road the shortest way over the ground, side by side.)
    const lay = (x0, y0, x1, y1) => {
      const from = new Map([[tIdx(x0, y0), -1]]), q = [tIdx(x0, y0)], end = tIdx(x1, y1);
      for (let n = 0; n < q.length && !from.has(end); n++) for (const v of [q[n] - 1, q[n] + 1, q[n] - S.W, q[n] + S.W]) if (S.terrain[v] === T_GROUND && !S.bAt[v] && !from.has(v)) { from.set(v, q[n]); q.push(v); }
      if (!from.has(end)) return 0;
      let n = 0; for (let t = end; t >= 0; t = from.get(t)) { if (!S.bAt[t]) road(t); n++; }
      return n;
    };
    const n1 = lay(L0.x, L0.y, ...XY(a)), n2 = lay(...XY(b), ...XY(goal));
    T.rd = T.p.length; road(a); road(b);
    S.roadVer = (S.roadVer || 0) + 1; S.tunVer = (S.tunVer || 0) + 1; computeZones();
    const by = (t) => { const [x, y] = XY(t); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = tIdx(x + dx, y + dy); if (S.terrain[v] === T_GROUND && !S.road[v] && !S.bAt[v] && !S.ramp[v]) return [x + dx, y + dy]; } return null; };
    const at = by(goal) || by(floor[2]), dep = at && addBuilding(0, 'depot', at[0], at[1], true);
    const at2 = floor.map(by).find((q) => q && !S.bAt[tIdx(...q)]), dry = at2 && addBuilding(0, 'charger', at2[0], at2[1], true);
    if (!dep || !dry) return { dep: !!dep, dry: !!dry };
    dep.stock = {}; dry.stock = {}; dry.energy = 0;
    const d = ugD(dep.x, dep.y, L0.x, L0.y);
    const u = addBot(0, 'tanker', dep.x, dep.y); u.x = dep.x + 0.5; u.y = dep.y + 0.5; u.inside = dep.id; u.bat = Math.min(29.9 + 0.5 * d, 80);
    const w = addBot(0, 'worker', L0.x, L0.y), h = addBot(0, 'hauler', L0.x, L0.y); w.inside = h.inside = L0.id;
    let trips = 0, was = null, on = -1;
    for (let k = 0; k < 30 * 420 && on < 0; k++) { simStep(SIM_STEP); const t = u.task && u.task.type === 'refuel' ? u.task : null; if (t && t !== was) trips++; was = t; if ((dry.stock.fuel || 0) + (dry.energy || 0) > 0) on = S.time; }
    return { n1, n2, d, linked: roadLinked(dep, L0), on, trips, bat: u.bat, row: ugRow(dep.y) };
  `);
  check('down in a cave: a Tanker drives up, fills up at the Command Base and brings the Fuel down', r.row && r.linked && r.on > 0 && r.trips === 1, r);
}

// ---- 4. no walking back and forth, and nobody goes for a job someone else takes
{
  const r = run(STRIP(52, 4), `
    const dep = put('depot', -50), site = put('depot', -20), cs = put('charger', -28, { fuel: 6 });
    const us = [bot('hauler', dep, 46), bot('hauler', dep, 50), bot('hauler', dep, 54)];
    bot('worker', L0, 100);
    applyOrder(0, 'keep', [site.id, 'cement', 5]); // (two trips)
    let first = -1, most = 0;
    const at = play(300, () => { const off = us.filter((u) => u.task && u.task.type === 'charge').length; if (off && first < 0) first = S.time; most = Math.max(most, off); return (site.stock.cement || 0) >= 5; });
    play(300);
    return { first, at, most, trips: us.map((u) => trips.get(u.id) || 0) };
  `);
  check('three low Haulers and one order: one goes to charge at a time, no more of them than the order needs', r.first >= 7.5 && r.first < 12 && r.at > 0 && r.most === 1 && r.trips.reduce((a, b) => a + b, 0) <= 2, r);
}
{
  const r = run(STRIP(52, 4), `
    const dep = put('depot', -50), dry = put('charger', -4), u = bot('tanker', dep, 46), v = bot('tanker', L0, 100);
    bot('worker', L0, 100); bot('hauler', L0, 100);
    play(600, () => { if (S.tick % 900 === 0) { dry.stock.fuel = 0; dry.energy = 0; } return false; });
    return { low: trips.get(u.id) || 0, near: trips.get(v.id) || 0, bat: u.bat };
  `);
  check('a low Tanker stays put while another does the jobs', r.low === 0 && r.bat === 46, r);
}
{
  const r = run(STRIP(52, 4), `
    // (Jobs that come and go: an order given for 4 s of every 20, for 10 minutes. Never asked for long enough, it stays.)
    const dep = put('depot', -50), site = put('depot', -46), cs = put('charger', -25, { fuel: 60 });
    const u = bot('hauler', dep, 50); bot('worker', L0, 100);
    play(600, () => { const on = S.time % 20 < 4; site.keep = on ? { cement: 5 } : undefined; return false; });
    return { trips: trips.get(u.id) || 0, bat: u.bat };
  `);
  check('a Hauler too low for jobs that come and go does not walk back and forth', r.trips === 0, r);
}

// ---- 5. enemies on the way (four warbots that never move stand on the road half way, until S.time gone)
const FOES = `
  let fs = [];
  const hold = (gone) => {
    if (!fs.length && S.time < gone) for (let k = 0; k < 4; k++) fs.push(addBot(1, 'warbot', RX, L0.y - 25));
    if (S.time >= gone) { for (const f of fs) f.dead = true; S.bots = S.bots.filter((v) => !v.dead); fs = []; }
    for (const f of fs) { f.x = RX + 0.5; f.y = L0.y - 24.5; f.bat = 100; f.ammo = 3; f.hp = f.maxHp; f.path = null; f.task = null; }
  };
`;
for (const [type, bat] of [['hauler', 52], ['hauler', 28], ['truck', 50], ['truck', 40], ['hauler', 100]]) {
  const r = run(STRIP(52, 5) + FOES, `
    const dep = put('depot', -50), mid = put('depot', -46), cs = put('charger', -2, { fuel: 6 }), u = bot('${type}', dep, ${bat});
    bot('worker', L0, 100); applyOrder(0, 'keep', [mid.id, 'cement', 8]);
    let left = -1;
    play(600, () => { hold(600); if (${bat} < 100 || left < 0) left = u.bat; return u.dead; });
    const was = { dead: !!u.dead, bat: u.bat, trips: trips.get(u.id) || 0 }, at = u.dead ? -1 : play(420, () => { hold(600); cs.stock.fuel = 6; return (mid.stock.cement || 0) >= 2; });
    return { ...was, at };
  `);
  check(`${type} with ${bat} left, enemy warbots on its only road for ten minutes: it goes to fill up twice at most, keeps what it has, and does the job once they have gone`, !r.dead && r.trips <= 2 && r.bat > 10 && r.at > 600, r);
}
{
  const r = run(STRIP(52, 5) + FOES, `
    const dep = put('depot', -32), cs = put('charger', -16, { fuel: 6 }), far = put('charger', -51, { fuel: 6 }), u = bot('hauler', dep, 28);
    u.fillN = 1; u.fillT = 0; // (turned back once on its way to the nearer one)
    const near = findCharger(u).id === cs.id;
    const at = play(60, () => { hold(999); return u.inside === far.id; });
    return { near, at, bat: u.bat };
  `);
  check('enemies on the way to the nearest Fuel Station: it takes the one on its own side', r.near && r.at > 0, r);
}

// ---- 6. saves, and the same game twice
{
  const r = run(STRIP(52, 5) + FOES, `
    const dep = put('depot', -50), cs = put('charger', -2, { fuel: 6 }); bot('hauler', dep, 28); bot('worker', L0, 100);
    play(60, () => { hold(999); return false; });
    const waiting = S.bots.some((u) => u.fillN > 0 && u.fillT > 0), s1 = serializeGame(), h1 = hashState();
    for (let k = 0; k < 1800; k++) simStep(SIM_STEP); const h2 = hashState();
    checkSave(JSON.parse(s1)); deserializeGame(s1); const a1 = hashState() === h1; for (let k = 0; k < 1800; k++) simStep(SIM_STEP);
    return { waiting, a1, a2: hashState() === h2 };
  `);
  check('saved while enemies bar its way: it loads and plays on the same', r.waiting && r.a1 && r.a2, r);
}
{
  const start = STRIP(52, 4) + `const dep = put('depot', -50), dry = put('charger', -46); bot('tanker', dep, 46); bot('worker', L0, 100); bot('hauler', L0, 100);`;
  const r = run(start, `
    play(5);
    const waiting = S.bots.some((u) => u.lowT !== undefined), s1 = serializeGame(), h1 = hashState();
    play(20); const s2 = serializeGame(), h2 = hashState(), off = S.bots.some((u) => u.task && u.task.job);
    play(100); const h3 = hashState();
    checkSave(JSON.parse(s1)); checkSave(JSON.parse(s2));
    deserializeGame(s1); const a1 = hashState() === h1; for (let k = 0; k < 600; k++) simStep(SIM_STEP); const a2 = hashState() === h2; for (let k = 0; k < 3000; k++) simStep(SIM_STEP); const a3 = hashState() === h3;
    deserializeGame(s2); const b2 = hashState() === h2; for (let k = 0; k < 3000; k++) simStep(SIM_STEP); const b3 = hashState() === h3;
    return { waiting, off, a1, a2, a3, b2, b3, h3 };
  `);
  check('saved while it waits, and on its way to fill up: it loads and plays on the same', r.waiting && r.off && r.a1 && r.a2 && r.a3 && r.b2 && r.b3, r);
  const again = run(start, 'play(125); return hashState();');
  check('the same game played twice hashes the same', again === r.h3, { again, was: r.h3 });
}
console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);

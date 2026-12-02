// Work under fire (the owner, Dec 2 2026, in Horde: "there needs to be a way to force a worker to collect goods or build
// or repair stuff even when enemies are around"), and Collect crates under fire ("the murmur drop lots of nice goods but
// I can't ever get them in the fire zone"): braveB, braveCrates, ufDown in sim.js, aiUnderFire in ai.js.
// On a flat field (Versus, the rival's warbot held in place 3.5 tiles from the job: close enough that robots keep clear,
// out of its reach), with the real game code:
//  1. A Pulse Turret site with its goods in: not built without the override; built with Work under fire on it (U).
//  2. A paid repair: not done without; done with it on.
//  3. A site with no goods: Haulers don't bring them without; they do with it on (from the Command Base, by road).
//  4. Workers sheltering in storage from enemies outside come out for a Work under fire job.
//  5. Work under fire: everywhere (Workforce panel) works a site with no setting of its own; off again, they keep clear.
//  6. Crates by the enemy: not fetched; with Collect crates under fire, Haulers fetch them; warbots on a flag grab them
//     mid-fight (up to half the squad).
//  7. Robots lost working under fire: one message a minute at most, however many.
//  8. Lockstep: a save made mid-way (override on) loads and plays on with the same hash; an old save (no fields) loads.
//  9. The rival (Commander and up): its Command Base under attack is put up for repair and worked under fire; a Settler's
//     never is; the setting clears once the enemy has gone.
// Run: node tools/under-fire-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Uint16Array, Float32Array, Float64Array, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source, c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + '  ' + JSON.stringify(x)); if (!ok) fails++; };

// The field: flat ground 30 tiles north of player 0's Command Base, all of it player 0's, a road up the middle; nothing
// else of player 0's; `n` Workers and `h` Haulers at home; the rival's warbot F held at (fx, fy) (reset every step).
const FIELD = (n, h, diff = 'normal') => `
  newGame({ seed: 7, mode: 'versus', players: 2, humans: [0], difficulty: '${diff}', size: 3, rough: 0, rich: 2, events: false, murmur: 'off' });
  const L0 = getE(S.players[0].lander), E = S.elev[tIdx(L0.x, L0.y)];
  const X0 = Math.max(1, L0.x - 8), X1 = Math.min(S.W - 2, L0.x + 8), Y1 = L0.y + 2, Y0 = L0.y - 32;
  if (Y0 < 1) throw new Error('field off the map ' + L0.y);
  for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) {
    const t = tIdx(i, j), inF = i >= X0 && i <= X1 && j >= Y0 && j <= Y1;
    if (inF) { if (S.bAt[t]) { const b = getE(S.bAt[t]); if (b && b !== L0) destroyBuilding(b, false, true); } S.terrain[t] = T_GROUND; S.elev[t] = E; S.res[t] = 0; S.road[t] = 0; S.ramp[t] = 0; }
    else if (i === X0 - 1 || i === X1 + 1 || j === Y0 - 1 || j === Y1 + 1) S.elev[t] = E + 3;
  }
  for (let j = Y0; j <= Y1; j++) for (let i = X0; i <= X1; i++) S.owner[tIdx(i, j)] = 0;
  computeZones();
  for (const u of S.bots) if (u.owner === 0) u.dead = true;
  S.bots = S.bots.filter((u) => !u.dead);
  for (const b of S.buildings) if (b.owner === 0 && b !== L0 && !b.dead) destroyBuilding(b, false, true);
  S.players[1].ai = false; S.players[1].out = true; // (the rival stands still: only its warbot F matters)
  for (let j = L0.y - 30; j < L0.y; j++) setRoad(L0.x, j, true, 0);
  computeZones();
  const worker = (x, y) => { const u = addBot(0, 'worker', x, y); u.x = x + 0.5; u.y = y + 0.5; u.bat = 100; return u; };
  const hauler = (x, y) => { const u = addBot(0, 'hauler', x, y); u.x = x + 0.5; u.y = y + 0.5; u.bat = 100; return u; };
  for (let k = 0; k < ${n}; k++) worker(L0.x - 3 + (k % 3), L0.y - 2 - Math.floor(k / 3));
  for (let k = 0; k < ${h}; k++) hauler(L0.x, L0.y - 1 - k);
  L0.stock.cement = 200; L0.stock.alloy = 50; L0.stock.crystal = 50; L0.stock.fuel = 50;
  const fx = L0.x + 4, fy = L0.y - 25;
  const F = addBot(1, 'warbot', fx, fy); F.ammo = 99;
  const hold = () => { if (!F.dead) { F.x = fx + 0.5; F.y = fy + 0.5; F.hp = F.maxHp || F.hp; F.task = null; F.path = null; F.fight = 0; F.cd = 9; } };
  const step = () => { hold(); simStep(SIM_STEP); for (const u of S.bots) if (!u.dead && u.owner === 0) u.bat = Math.max(u.bat ?? 100, 60); };
  const steps = (s, until) => { for (let k = 0; k < s * 30; k++) { step(); if (until && until()) return Math.round(S.time * 10) / 10; } return -1; };
  const site = (type, x, y, goods) => { const s = addBuilding(0, type, x, y, false); if (goods) { const c = siteCost(s); for (const g in c) s.stock[g] = c[g]; } setRoad(x - 1, y, true, 0); for (let i = x - 1; i > L0.x; i--) setRoad(i, y, true, 0); computeZones(); return s; };
  Object.assign(globalThis, { L0, F, fx, fy, step, steps, site, worker, hauler });
`;

// 1. A site by the enemy.
for (const uf of [false, true]) {
  const c = mk();
  const r = run(c, FIELD(6, 2) + `
    const s = site('turret', fx - 3, fy, true);
    steps(2);
    const near = shunned(s);
    if (${uf}) applyOrder(0, 'uf', [s.id, true]);
    const t = steps(90, () => s.built);
    return { near, t, built: !!s.built, prog: Math.round((s.progress || 0) * 100), lost: S.players[0].stats.lost };`);
  if (!uf) check('1. a site 3 tiles from an enemy warbot is shunned and not built without Work under fire', r.near && !r.built && r.prog === 0, r);
  else check('1. ...and built with Work under fire on it', r.built, r);
}

// 2. A repair by the enemy.
for (const uf of [false, true]) {
  const c = mk();
  const r = run(c, FIELD(6, 2) + `
    const d = addBuilding(0, 'depot', fx - 3, fy, true); setRoad(fx - 4, fy, true, 0); for (let i = fx - 4; i > L0.x; i--) setRoad(i, fy, true, 0); computeZones();
    d.armor = BDEFS.depot.armor * 0.3;
    requestRepair(0, d);
    if (${uf}) applyOrder(0, 'uf', [d.id, true]);
    const t = steps(90, () => !(d.fixLeft > 0));
    return { t, armor: Math.round(d.armor), full: BDEFS.depot.armor, fixLeft: Math.round(d.fixLeft || 0) };`);
  if (!uf) check('2. a paid repair by the enemy is not done without Work under fire', r.fixLeft > 0 && r.armor < r.full * 0.5, r);
  else check('2. ...and done with it on', !(r.fixLeft > 0), r);
}

// 3. Haulers bring a site's goods.
for (const uf of [false, true]) {
  const c = mk();
  const r = run(c, FIELD(6, 3) + `
    const s = site('turret', fx - 3, fy, false);
    if (${uf}) applyOrder(0, 'uf', [s.id, true]);
    steps(120, () => s.built);
    return { stock: s.stock, built: !!s.built, cost: siteCost(s) };`);
  const got = Object.values(r.stock).reduce((a, b) => a + b, 0);
  if (!uf) check('3. Haulers don\'t bring a site by the enemy its goods without Work under fire', got === 0, { got, ...r });
  else check('3. ...and do with it on (and it is built)', r.built, { got, ...r }); // (its goods are built in)
}

// 4. Workers sheltering in storage come out for it.
{
  const c = mk();
  const r = run(c, FIELD(0, 2) + `
    const d = addBuilding(0, 'depot', fx - 2, fy + 2, true); setRoad(fx - 3, fy + 2, true, 0); for (let i = fx - 3; i > L0.x; i--) setRoad(i, fy + 2, true, 0); computeZones();
    const ws = [0, 1, 2].map(() => { const u = worker(d.x, d.y); enterBuilding(u, d); return u; });
    const s = site('turret', fx - 3, fy - 1, true);
    steps(6);
    const before = { inside: ws.filter((u) => u.inside === d.id).length, idle: ws.filter((u) => isIdleWorker(u)).length, prog: s.progress || 0 };
    applyOrder(0, 'uf', [s.id, true]);
    const t = steps(60, () => s.built);
    return { before, t, built: !!s.built };`);
  check('4. Workers sheltering in a Depot by the enemy stay in, then come out for a Work under fire site', r.before.inside === 3 && r.before.idle === 0 && r.before.prog === 0 && r.built, r);
}

// 5. Everywhere.
{
  const c = mk();
  const r = run(c, FIELD(6, 2) + `
    const s = site('turret', fx - 3, fy, true);
    applyOrder(0, 'ufAll', [true]);
    const t = steps(90, () => s.built);
    applyOrder(0, 'ufAll', [false]);
    const s2 = site('turret', fx - 3, fy + 2, true);
    steps(40);
    return { t, built: !!s.built, uf: !!S.players[0].uf, s2: Math.round((s2.progress || 0) * 100), shun: shunned(s2) };`);
  check('5. Work under fire: everywhere builds a site with no setting of its own; off again, the next one waits', r.built && !r.uf && r.s2 === 0 && r.shun, r);
}

// 6. Crates.
for (const on of [false, true]) {
  const c = mk();
  const r = run(c, FIELD(4, 3) + `
    addLoot(L0.x + 1, fy, { alloy: 6 }); // (by the road, 3 tiles from the enemy)
    const l = S.loot[S.loot.length - 1];
    if (${on}) applyOrder(0, 'ufCrates', [true]);
    steps(90, () => lootLeft(l) <= 0);
    return { left: lootLeft(l) };`);
  if (!on) check('6. crates by the enemy are left without Collect crates under fire', r.left === 6, r);
  else check('6. ...and fetched with it on', r.left < 6, r);
}
// ...and warbots on a flag grab them mid-fight (the enemy warbot here fights back: not held still).
for (const on of [false, true]) {
  const c = mk();
  const r = run(c, `
    newGame({ seed: 7, mode: 'versus', players: 2, humans: [0], size: 3, rough: 0, rich: 2, events: false, murmur: 'off' });
    S.players[1].ai = false; S.players[1].out = true;
    const L0 = getE(S.players[0].lander);
    let spot = null;
    for (let d = 6; d < 14 && !spot; d++) for (const [i, j] of [[L0.x + d, L0.y], [L0.x - d, L0.y], [L0.x, L0.y + d], [L0.x, L0.y - d]]) if (!spot && inMap(i, j) && S.zone[tIdx(i, j)] === S.zone[tIdx(L0.x, L0.y)] && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)]) spot = [i, j];
    const [x, y] = spot;
    addLoot(x, y, { alloy: 8 });
    const l = S.loot[S.loot.length - 1];
    const mine = [];
    for (let k = 0; k < 4; k++) { const u = addBot(0, 'warbot', x, y); u.ammo = 99; u.hp = u.maxHp = 9999; mine.push(u.id); }
    applyOrder(0, 'command', [mine, { i: x, j: y }]);
    if (${on}) applyOrder(0, 'ufCrates', [true]);
    const foeAt = () => { const f = addBot(1, 'warbot', x + 2, y + 2); f.ammo = 99; f.hp = f.maxHp = 9999; return f; };
    const f1 = foeAt();
    let most = 0;
    for (let k = 0; k < 60 * 30; k++) { f1.x = Math.min(f1.x, x + 2.5); f1.hp = 9999; simStep(SIM_STEP); most = Math.max(most, S.bots.filter((u) => mine.includes(u.id) && u.task && u.task.type === 'loot').length); }
    return { left: lootLeft(l), most, looted: S.players[0].stats.looted || 0 };`);
  if (!on) check('6. warbots on a flag leave crates while they fight', r.left === 8, r);
  else check('6. ...and with it on, up to half of them carry crates home mid-fight', r.left < 8 && r.most <= 2, r);
}

// 7. Deaths don't spam: Workers sent into a fight that kills them, one message a minute.
{
  const c = mk();
  const r = run(c, FIELD(9, 0) + `
    S.players[0].msgCount = 0;
    const s = site('turret', fx - 1, fy, true);
    applyOrder(0, 'uf', [s.id, true]);
    const n0 = S.msgs ? S.msgs.length : 0;
    // (the enemy warbot fights back here: not held still, but kept alive)
    for (let k = 0; k < 120 * 30; k++) { F.hp = 9999; F.ammo = 99; F.x = fx + 0.5; F.y = fy + 0.5; simStep(SIM_STEP); }
    const msgs = (S.msgs || []).slice(n0).filter((m) => /lost working under fire/.test(m.text || m.t || m.msg || ''));
    return { lost: S.players[0].ufLost || 0, msgs: msgs.length };`);
  check('7. robots lost under fire: at most one message a minute (2 in 2 minutes)', r.msgs <= 2 && (r.lost === 0 || r.msgs >= 1), r);
}

// 8. Lockstep and old saves.
{
  const c = mk();
  const r = run(c, `
    newGame({ seed: 7, mode: 'versus', players: 2, humans: [0], difficulty: 'hard', size: 3, events: false, murmur: 'off' });
    for (let k = 0; k < 4 * 60 * 30; k++) simStep(SIM_STEP);
    const ob = S.buildings.find((x) => !x.dead && x.owner === 0 && x.type !== 'lander');
    if (ob) applyOrder(0, 'uf', [ob.id, true]);
    applyOrder(0, 'ufCrates', [true]); applyOrder(0, 'ufAll', [true]);
    // (one of the rival's buildings set by it, as aiUnderFire does)
    const rb = S.buildings.find((x) => !x.dead && x.owner === 1 && x.type !== 'lander'); if (rb) { rb.uf = 1; rb.aiUf = 1; }
    S.players[0].ufLost = 2;
    for (let k = 0; k < 300; k++) simStep(SIM_STEP);
    const saved = serializeGame();
    checkSave(JSON.parse(saved));
    for (let k = 0; k < 900; k++) simStep(SIM_STEP);
    const a = hashState();
    deserializeGame(saved);
    for (let k = 0; k < 900; k++) simStep(SIM_STEP);
    const b = hashState();
    const old = JSON.parse(saved);
    for (const bb of old.buildings) { delete bb.uf; delete bb.aiUf; }
    for (const P of old.players) { delete P.uf; delete P.ufc; delete P.ufLost; delete P.ufN; delete P.ufMsgAt; }
    let oldOk = true; try { checkSave(old); deserializeGame(JSON.stringify(old)); for (let k = 0; k < 60; k++) simStep(SIM_STEP); } catch (e) { oldOk = String(e); }
    return { a, b, oldOk };`);
  check('8. a save with Work under fire on plays on with the same hash', r.a === r.b, r);
  void 0;
  check('8. an older save (none of it) still loads', r.oldOk === true, r);
}

// 9. The rival.
for (const diff of ['hard', 'easy']) {
  const c = mk();
  const r = run(c, `
    newGame({ seed: 11, mode: 'versus', players: 2, humans: [0], autoplay: true, difficulty: '${diff}', events: false, murmur: 'off' });
    const P1 = S.players[1], L1 = getE(P1.lander);
    for (let k = 0; k < 6 * 60 * 30; k++) simStep(SIM_STEP); // (its colony gets going)
    L1.stock.cement = (L1.stock.cement || 0) + 60;
    const ws = S.bots.filter((u) => !u.dead && u.owner === 1 && u.type === 'worker').length;
    L1.armor = BDEFS.lander.armor * 0.4; L1.lastHit = S.time;
    const foes = [];
    for (let k = 0; k < 3; k++) { const f = addBot(0, 'warbot', L1.x + 5, L1.y + 1 + k); f.ammo = 0; foes.push(f); } // (unarmed: near, harmless)
    // (armed ones are what robots keep clear of: give them a round, but keep them from shooting)
    for (const f of foes) f.ammo = 99;
    let seen = false, fixed = false;
    for (let k = 0; k < 90 * 30; k++) { for (const f of foes) { f.x = L1.x + 5.5; f.cd = 9; f.task = null; f.path = null; f.fight = 0; f.hp = 9999; } simStep(SIM_STEP); if (L1.uf && L1.aiUf) seen = true; if (L1.armor >= BDEFS.lander.armor * 0.95) fixed = true; }
    for (const f of foes) { f.dead = true; } S.bots = S.bots.filter((u) => !u.dead);
    for (let k = 0; k < 30 * 30; k++) simStep(SIM_STEP);
    return { ws, seen, fixed, after: !!L1.uf, n: P1.stats.aiUf || 0 };`);
  if (diff === 'hard') check('9. a Commander rival works its Command Base\'s repair under fire, and clears it after', r.seen && r.fixed && !r.after, r);
  else check('9. a Settler rival never does', !r.seen && !r.n, r);
}

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exitCode = fails ? 1 : 0;

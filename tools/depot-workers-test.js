// Workers based at a Depot ("Keep N Workers here", the owner's ask, Dec 1 2026: crewDepots in sim.js). On a big flat
// field with the Command Base at one end and a Depot 40 tiles out at the other, with the real game code:
//  1. N = 3: three Workers walk out and are based there, waiting in it.
//  2. A site by the Depot and one by home: a based one builds the near one; the one at home is built by an unbased one.
//  3. Every other Worker gone: a Normal site at home is left alone (the based ones don't trek back); set to High it is
//     urgent and nobody else could do it, so one based Worker goes, builds it and walks back to its Depot.
//  4. A based Worker lost: the nearest free Worker walks out to take its place.
//  5. N lowered to 1: two go back to the pool.
//  6. A based Worker low on charge charges at the Fuel Station by the Depot, not the one at home.
//  7. Lockstep: a save made mid-way loads and plays on with the same hash.
//  8. The rival (Commander and up) sets it on a far Depot; a Settler rival never does.
//  9. A Rail Station keeps one (the owner's ask, Dec 7 2026): the order caps at 1, a Maglev Terminal takes none, one
//     Worker walks out and waits there, it charges by the station, a save round-trip keeps it (and one saying 2 is
//     rejected), and losing the station frees it.
// Run: node tools/depot-workers-test.js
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

// The field: flat ground from the Command Base 44 tiles north, everything of player 0's cleared but the Command Base;
// a Depot (D) 40 tiles out, a Fuel Station by it (FD) and one by home (FH), both kept full; `n` Workers at home.
const FIELD = (n) => `
  newGame({ seed: 5, mode: 'colony', size: 3, rough: 0, rich: 2, events: false, murmur: 'off' });
  const L0 = getE(S.players[0].lander), E = S.elev[tIdx(L0.x, L0.y)];
  const X0 = Math.max(1, L0.x - 8), X1 = Math.min(S.W - 2, L0.x + 8), Y1 = L0.y + 2, Y0 = L0.y - 46;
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
  S.players[0].wf = null;
  const D = addBuilding(0, 'depot', L0.x, L0.y - 40, true);
  const FD = addBuilding(0, 'charger', L0.x + 3, L0.y - 41, true), FH = addBuilding(0, 'charger', L0.x + 3, L0.y - 2, true);
  for (const f of [FD, FH]) { f.stock.fuel = 4; f.energy = 100; }
  const site = (x, y) => { const s = addBuilding(0, 'harvester', x, y, false); const c = siteCost(s); for (const g in c) s.stock[g] = c[g]; return s; };
  const worker = (x, y) => { const u = addBot(0, 'worker', x, y); u.x = x + 0.5; u.y = y + 0.5; u.bat = 100; return u; };
  const ws = [];
  for (let k = 0; k < ${n}; k++) ws.push(worker(L0.x - 2 + (k % 5), L0.y - 2 - Math.floor(k / 5)));
  const step = () => { simStep(SIM_STEP); for (const f of [FD, FH]) { f.stock.fuel = 4; f.energy = 100; } };
  const steps = (s, until) => { for (let k = 0; k < s * 30; k++) { step(); if (until && until()) return Math.round(S.time); } return -1; };
  const based = () => S.bots.filter((u) => !u.dead && u.owner === 0 && u.base === D.id);
  const near = (u, b, r) => Math.hypot(u.x - b.x - 0.5, u.y - b.y - 0.5) <= r;
  Object.assign(globalThis, { L0, D, FD, FH, site, worker, ws, step, steps, based, near });
`;

// ---- 1-5: walking out, near jobs first, a far job at home, a lost one replaced, N lowered.
{
  const r = run(mk(), `
    ${FIELD(7)}
    applyOrder(0, 'keepWk', [D.id, 3]);
    const out = steps(180, () => based().length === 3 && based().every((u) => u.inside === D.id));
    const r1 = { out, based: based().length, inD: based().filter((u) => u.inside === D.id).length };
    // 2. a site by the Depot, one by home
    const sd = site(D.x + 4, D.y + 2), sh = site(L0.x - 4, L0.y - 4);
    let farBy = 0, homeBy = 0;
    steps(90, () => { if (sd.builder) farBy = sd.builder; if (sh.builder) homeBy = sh.builder; return sd.built && sh.built; });
    const r2 = { far: sd.built, home: sh.built, farBy: based().some((u) => u.id === farBy), homeBy: !based().some((u) => u.id === homeBy) && homeBy > 0, based: based().length, allNear: based().every((u) => near(u, D, ${16 + 1})) };
    // 3. every unbased Worker gone; a Normal site at home is left; set High, one based goes and comes back
    for (const u of S.bots) if (u.owner === 0 && u.type === 'worker' && !u.base) u.dead = true;
    S.bots = S.bots.filter((u) => !u.dead);
    const s3 = site(L0.x - 4, L0.y - 8);
    steps(40);
    const r3 = { normalBuilt: s3.built, prog: s3.progress, stayed: based().every((u) => near(u, D, 17)) };
    s3.prio = 'high';
    r3.highBuiltAt = steps(200, () => s3.built);
    r3.back = steps(300, () => based().every((u) => u.inside === D.id));
    r3.stillBased = based().length;
    // 4. a based one lost: a new one (from home) walks out
    const fresh = [worker(L0.x - 1, L0.y - 2), worker(L0.x, L0.y - 2)];
    const lost = based()[0]; lost.dead = true; S.bots = S.bots.filter((u) => !u.dead);
    const r4 = { at: steps(120, () => based().length === 3 && based().every((u) => u.inside === D.id)), based: based().length, newOne: based().some((u) => fresh.includes(u)) };
    // 5. lowered to 1
    applyOrder(0, 'keepWk', [D.id, 1]);
    steps(2);
    const r5 = { based: based().length };
    applyOrder(0, 'keepWk', [D.id, 0]);
    steps(2);
    r5.zero = based().length;
    return { r1, r2, r3, r4, r5 };
  `);
  check('1. N = 3: three Workers walk out to the Depot and wait in it', r.r1.based === 3 && r.r1.inD === 3, r.r1);
  check('2. near jobs: a based Worker builds the site by the Depot, and the site at home gets built too, the based ones staying near the Depot', r.r2.far && r.r2.home && r.r2.farBy && r.r2.homeBy && r.r2.allNear, r.r2);
  check('3. a Normal site at home with only based Workers left: nobody treks back for it', !r.r3.normalBuilt && r.r3.prog === 0 && r.r3.stayed, r.r3);
  check('3b. set High (urgent, and nobody else could do it): one based Worker builds it and walks back to its Depot', r.r3.highBuiltAt > 0 && r.r3.back > 0 && r.r3.stillBased === 3, r.r3);
  check('4. a based Worker lost: the nearest free Worker walks out to take its place', r.r4.at > 0 && r.r4.newOne, r.r4);
  check('5. N lowered to 1: two go back to the pool; 0: all of them', r.r5.based === 1 && r.r5.zero === 0, r.r5);
}

// ---- 6. Charging near the Depot.
{
  const r = run(mk(), `
    ${FIELD(5)}
    applyOrder(0, 'keepWk', [D.id, 2]);
    steps(180, () => based().length === 2 && based().every((u) => u.inside === D.id));
    const u = based()[0];
    u.bat = 25;
    let at = 0;
    steps(60, () => { if (u.task && u.task.type === 'charge') at = u.task.bld; return u.inside === FD.id || u.inside === FH.id; });
    const where = u.inside === FD.id ? 'depot' : u.inside === FH.id ? 'home' : at === FD.id ? 'depot (on its way)' : at === FH.id ? 'home (on its way)' : 'none';
    return { where, bat: Math.round(u.bat), dist: Math.round(Math.hypot(u.x - D.x, u.y - D.y)) };
  `);
  check('6. a based Worker low on charge charges at the Fuel Station by its Depot, not the one at home', r.where.startsWith('depot'), r);
}

// ---- 7. Lockstep: save mid-way, load, play on: same hash.
{
  const c = mk();
  const r = run(c, `
    ${FIELD(6)}
    applyOrder(0, 'keepWk', [D.id, 3]);
    site(D.x + 5, D.y + 3); site(L0.x - 5, L0.y - 6);
    steps(25);
    const saved = serializeGame();
    steps(40);
    const a = hashState(), based1 = based().length;
    deserializeGame(saved);
    steps(40);
    const b = hashState();
    return { a, b, based1, keep: getE(S.buildings.find((x) => x.type === 'depot' && x.owner === 0).id).keepWk };
  `);
  check('7. a save made with Workers walking out loads and plays on to the same hash', r.a === r.b && r.based1 === 3 && r.keep === 3, r);
}

// ---- 8. The rival: Commander and up base Workers at a far Depot with work round it; a Settler never does.
{
  const r = run(mk(), `
    ${FIELD(9)}
    const me = () => S.buildings.filter((b) => !b.dead && b.owner === 0);
    const out = {};
    for (const d of ['easy', 'normal', 'hard', 'warlord']) {
      S.difficulty = d; delete D.keepWk; delete D.aiCrew;
      aiDepotCrew(0, me(), L0);
      out[d + 'Idle'] = D.keepWk || 0; // (no work round it yet)
    }
    const s1 = site(D.x + 4, D.y + 2);
    for (const d of ['easy', 'normal', 'hard', 'warlord']) {
      S.difficulty = d; delete D.keepWk; delete D.aiCrew;
      aiDepotCrew(0, me(), L0);
      out[d] = D.keepWk || 0;
    }
    site(D.x - 4, D.y + 2); site(D.x + 5, D.y - 3);
    aiDepotCrew(0, me(), L0);
    out.busy = D.keepWk || 0;
    for (const s of S.buildings.filter((b) => b.owner === 0 && !b.built)) destroyBuilding(s, false, true);
    for (const b of me()) if (b !== D && b !== L0 && Math.hypot(b.x - D.x, b.y - D.y) < 17) destroyBuilding(b, false, true);
    aiDepotCrew(0, me(), L0);
    out.none = D.keepWk || 0;
    // A player's own number is left alone.
    applyOrder(0, 'keepWk', [D.id, 5]);
    site(D.x + 4, D.y + 2);
    aiDepotCrew(0, me(), L0);
    out.players = D.keepWk;
    return out;
  `);
  check('8. the rival: Commander and Warlord base 2 at a far Depot with work round it (3 with three sites), none with no work; Settler and Colonist never; a player\'s number left alone',
    r.easy === 0 && r.normal === 0 && r.hard === 2 && r.warlord === 2 && r.hardIdle === 0 && r.busy === 3 && r.none === 0 && r.players === 5, r);
}

// ---- 9. A Rail Station keeps one Worker.
{
  const r = run(mk(), `
    ${FIELD(5)}
    const st = addBuilding(0, 'station', L0.x - 4, L0.y - 38, true);
    const mt = addBuilding(0, 'magterm', L0.x - 4, L0.y - 20, true);
    const atS = () => S.bots.filter((u) => !u.dead && u.owner === 0 && u.base === st.id && baseOf(u));
    const out = {};
    out.forged = applyOrder(0, 'keepWk', [st.id, 5]); out.cap = st.keepWk;
    out.term = applyOrder(0, 'keepWk', [mt.id, 1]); out.termKeep = mt.keepWk || 0;
    out.walkAt = steps(180, () => atS().length === 1 && atS()[0].inside === st.id);
    out.based = atS().length; out.charger = !!depotCharger(st);
    // low on charge: the Fuel Station by the station, not the one at home
    const u = atS()[0]; u.bat = 25; let at = 0;
    steps(60, () => { if (u.task && u.task.type === 'charge') at = u.task.bld; return u.inside === FD.id || u.inside === FH.id; });
    out.charged = u.inside === FD.id || at === FD.id;
    // a save round-trip: same hash; one saying 2 at a station is rejected
    const saved = serializeGame();
    steps(20); const a = hashState();
    deserializeGame(saved); steps(20); const b = hashState();
    const st2 = S.buildings.find((x) => x.type === 'station' && x.owner === 0);
    out.same = a === b; out.keepLoaded = st2.keepWk; out.basedLoaded = S.bots.filter((w) => !w.dead && w.base === st2.id && baseOf(w)).length;
    const o = JSON.parse(saved); o.buildings.find((x) => x.type === 'station' && x.owner === 0).keepWk = 2;
    try { checkSave(o); out.rejected = false; } catch (e) { out.rejected = true; }
    // the station lost: its Worker is freed
    const w = S.bots.find((x) => !x.dead && x.base === st2.id);
    destroyBuilding(st2, false, true); steps(2);
    out.freed = !!w && !w.dead && !w.base;
    return out;
  `);
  check('9a. a Rail Station: the order caps at 1 (a forged 5 keeps 1); a Maglev Terminal takes none', r.forged && r.cap === 1 && !r.term && r.termKeep === 0, r);
  check('9b. one Worker walks out and waits in the station, and charges at the Fuel Station by it', r.walkAt > 0 && r.based === 1 && r.charger && r.charged, r);
  check('9c. a save round-trip keeps it, to the same hash; a save with 2 at a station is rejected', r.same && r.keepLoaded === 1 && r.basedLoaded === 1 && r.rejected, r);
  check('9d. the station lost: its Worker is freed', r.freed, r);
}

console.log(fails ? `${fails} FAILED` : 'All passed');
process.exit(fails ? 1 : 0);

// Headless checks of track through a Rail Station (the owner's ask of Dec 7 2026: "let track run through a station, the
// way roads run through an Outpost"; railThru, world.js). With the real game code on flat ground:
//  1. Corner: track meeting a station from its north and from its east is one network through it (two before it's
//     built, two again once it's gone); a station with track on one side only stays a plain station beside the line.
//  2. Mid-line: a line broken by a station halfway is one line; a train from one end station to the other drives
//     across the middle station's tile, one sent to the middle station stops there, and two trains running opposite
//     ways on the single line both get through (one waits out of the way: never two on one tile).
//  3. Lockstep: the same game twice comes to the same hash; a game saved while a train is on the station's tile loads
//     and plays on to the same hash as the one that wasn't saved.
//  4. The owner's save (Long haul, minute 70: station #299 had track on its north and east, the far stations on one
//     piece and the home station with all three trains on the other): one network after loading, and the trains go to
//     work. Only with RAIL_SAVE=<path to its save.json>; skipped otherwise.
// Run: node tools/rail-through-test.js   (RAIL_SAVE=/path/save.json for check 4)
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const script = new vm.Script(source, { filename: 'terrafall.js' });
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  script.runInContext(c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// Flat ground (columns 1..48, rows 1..83 of a Huge map) held by colony 0, no rival moving, no trains.
const FLAT = `
  newGame({ seed: 5, mode: 'versus', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  for (const u of S.bots) if (BOTS[u.type].rail || BOTS[u.type].tanker) u.dead = true;
  for (let j = 1; j <= 83; j++) for (let i = 1; i <= 48; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; S.road[t] = 0; }
  computeZones();
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const comp = (i, j) => railNet().comp[tIdx(i, j)];
`;

// ---- 1. Corner
{
  const r = run(mk(), `${FLAT}
    for (let j = 5; j <= 19; j++) setRail(tIdx(10, j), true, 0);   // down from the north to (10, 19)
    for (let i = 11; i <= 40; i++) setRail(tIdx(i, 20), true, 0);  // east from (11, 20)
    const A = addBuilding(0, 'station', 10, 4, true), B = addBuilding(0, 'station', 41, 20, true);
    const apart = comp(10, 5) !== comp(11, 20);
    const M = addBuilding(0, 'station', 10, 20, false);
    const site = comp(10, 5) !== comp(11, 20); // (a construction site: not yet)
    completeBuilding(M);
    const one = comp(10, 5) === comp(11, 20) && comp(10, 20) === comp(10, 5) && railLinked(A, B) && railThru(tIdx(10, 20));
    const nb = railNbrs(tIdx(10, 20)).sort((a, b) => a - b), want = [tIdx(10, 19), tIdx(11, 20)].sort((a, b) => a - b);
    const noRail = !S.rail[tIdx(10, 20)];
    // A station with track on one side only is beside the line, as ever.
    const C = addBuilding(0, 'station', 20, 21, true);
    const beside = !railThru(tIdx(20, 21)) && railComps(C).length === 1 && railComps(C)[0] === comp(20, 20);
    destroyBuilding(M);
    const again = comp(10, 5) !== comp(11, 20) && !railThru(tIdx(10, 20));
    return { apart, site, one, nbOk: JSON.stringify(nb) === JSON.stringify(want), noRail, beside, again };
  `);
  check('corner: two pieces of track apart before the station', r.apart && r.site, r);
  check('corner: track meeting a built station from north and east is one network through its tile (no track laid there)', r.one && r.nbOk && r.noRail, r);
  check('corner: a station with track on one side only stays beside the line', r.beside, r);
  check('corner: the station gone, the two pieces are apart again', r.again, r);
}

// ---- 2. Mid-line: a line down column 6, rows 4..80, broken at row 42 by a Rail Station; a station at each end.
const LINE = `${FLAT}
  for (let j = 4; j <= 80; j++) if (j !== 42) setRail(tIdx(6, j), true, 0);
  const A = addBuilding(0, 'station', 6, 3, true), B = addBuilding(0, 'station', 6, 81, true), M = addBuilding(0, 'station', 6, 42, true);
  const MT = tIdx(6, 42);
  const train = (st) => { const u = addBot(0, 'freight', st.x, st.y + 1); u.bat = 100; enterBuilding(u, st); return u; };
  const send = (u, st) => { u.task = { type: 'home', bld: st.id }; return goTo(u, st.x, st.y); };
`;
{
  const r = run(mk(), `${LINE}
    const one = comp(6, 4) === comp(6, 80) && railLinked(A, B);
    const T = train(A);
    let over = false;
    const sent = send(T, B);
    const done = step(240, () => { if (!T.inside && botTile(T) === MT) over = true; return T.inside === B.id; });
    // One sent to the middle station stops there.
    const sent2 = send(T, M);
    const mid = step(180, () => T.inside === M.id);
    return { one, sent, done, over, sent2, mid, t: Math.round(S.time) };
  `);
  check('mid-line: a line broken by a station is one line', r.one, r);
  check('mid-line: a train from one end to the other drives across the middle station\'s tile', r.sent && r.done && r.over, r);
  check('mid-line: a train sent to the middle station stops there', r.sent2 && r.mid, r);
}
{
  const r = run(mk(), `${LINE}
    const T1 = train(A), T2 = train(B);
    let both = 0, clash = 0, maxT = 0;
    const goal = new Map([[T1, B], [T2, A]]), trips = new Map([[T1, 0], [T2, 0]]);
    step(600, () => {
      for (const u of [T1, T2]) {
        if (u.task) continue;
        const g = goal.get(u);
        if (u.inside === g.id) { trips.set(u, trips.get(u) + 1); goal.set(u, g === A ? B : A); }
        else send(u, goal.get(u));
      }
      if (!T1.inside && !T2.inside && botTile(T1) === botTile(T2)) clash++;
      return trips.get(T1) >= 2 && trips.get(T2) >= 2;
    });
    return { t1: trips.get(T1), t2: trips.get(T2), clash, hits: S.railHits || 0, dead: [T1, T2].filter((u) => u.dead).length };
  `);
  check('mid-line: two trains running opposite ways on the single line both get through, never on one tile', r.t1 >= 2 && r.t2 >= 2 && !r.clash && !r.dead, r);
}

// ---- 3. Lockstep
{
  const pass = `${LINE}
    const T = train(A); send(T, B);
    step(240, () => !T.inside && botTile(T) === MT);
  `;
  const a = run(mk(), `${pass} const on = !T.inside && botTile(T) === MT, save = serializeGame(); step(40); return { h: hashState(), on, save };`);
  const b = run(mk(), `${pass} step(40); return { h: hashState() };`);
  const c = run(mk(), `newGame({ seed: 1, mode: 'colony', size: 0 }); deserializeGame(${JSON.stringify(a.save)});
    for (let k = 0; k < 40 * 30; k++) simStep(SIM_STEP); return { h: hashState() };`);
  check('lockstep: the same game twice comes to the same hash', a.h === b.h, { a: a.h, b: b.h });
  check('lockstep: saved with a train on the station\'s tile, the game loads and plays on to the same hash', a.on && c.h === a.h, { on: a.on, a: a.h, c: c.h });
}

// ---- 4. The owner's save
const SAVE = process.env.RAIL_SAVE;
if (SAVE && fs.existsSync(SAVE)) {
  const c = mk();
  c.SAVE = JSON.parse(fs.readFileSync(SAVE, 'utf8')).game;
  vm.runInContext('deserializeGame(SAVE); delete globalThis.SAVE;', c);
  const r = run(c, `
    const st = [299, 321, 352, 800].map(getE), comps = st.map((b) => railComps(b));
    const one = new Set(comps.flat()).size === 1;
    const work = {};
    const g0 = st.map((b) => b.stock.crystal || 0);
    for (let k = 0; k < 5 * 60 * 30; k++) { simStep(SIM_STEP); if (k % 30 === 0) for (const u of S.bots) if (!u.dead && u.owner === 0 && BOTS[u.type].rail && u.task) work[u.id] = (work[u.id] || 0) + 1; }
    return { one, comps, work, perMin: st.map((b) => { const s = lineStats(b); return s ? +s.perMin.toFixed(1) : null; }) };
  `);
  console.log("  owner's save:", JSON.stringify(r));
  check('owner\'s save: one network through station #299 after loading', r.one, r);
  check('owner\'s save: all three trains go to work within five minutes', Object.keys(r.work).length >= 3 && Object.values(r.work).every((s) => s >= 30), r);
} else console.log('SKIP owner\'s save (set RAIL_SAVE to its save.json)');

console.log(fails ? `${fails} check(s) failed` : 'all passed');
process.exit(fails ? 1 : 0);

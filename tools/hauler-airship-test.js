// Do Haulers ride Airships? (the owner's ask, Dec 10 2026: "make sure"). On a flat field, a Depot 40 tiles north of the
// Command Base is joined to home by one long road round the east and back from the north (about 130 tiles), and by an Airship line between a
// Mooring Mast by the Base and one by the Depot. With the real code:
//  1. A Hauler sent from the Base to the Depot (assignHaul) takes the Airship: it waits at the home Mast, flies across,
//     and delivers, far sooner than the road would take it.
//  2. With no Airship on the line, the same run goes by road all the way, and takes longer.
//  3. By dispatch: the Depot's supply order of Ore is filled by a Hauler that rides the Airship.
//  4. Same game twice: same hash.
// Run: node tools/hauler-airship-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c); vm.runInContext(source, c); return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// The field: everything flat and open; player 0's own buildings and bots cleared but the Command Base. A road east 30
// tiles, north 55, west 30 and south 15 to the Depot; Masts by the Base and by the Depot, linked, an Airship on the line (`ship`).
const SETUP = (ship) => `{
  globalThis.step = (sec, until) => { const n = Math.round(sec / SIM_STEP); for (let k = 0; k < n; k++) { simStep(SIM_STEP); if (until && k % 10 === 0 && until()) return true; } return !until; };
  newGame({ seed: 5, mode: 'colony', size: 4, rough: 0, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  const L = getE(S.players[0].lander), lx = Math.floor(L.x), ly = Math.floor(L.y);
  for (const b of S.buildings.slice()) if (b.owner === 0 && b !== L && !b.dead) destroyBuilding(b, false, true);
  for (const u of S.bots) if (u.owner === 0) u.dead = true;
  S.bots = S.bots.filter((u) => !u.dead);
  for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.road[t] = 0; }
  for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) S.owner[tIdx(i, j)] = 0;
  L.stock.ore = 200; L.stock.fuel = 50;
  const E = Math.min(S.W - 3, lx + 30), N = ly - 40;
  if (N < 3) throw new Error('field off the map ' + ly);
  // The long road: from the Base east, north, then west to the Depot.
  for (let i = lx + 1; i <= E; i++) setRoad(i, ly, true, 0);
  for (let j = N - 15; j <= ly; j++) setRoad(E, j, true, 0);
  for (let i = lx; i <= E; i++) setRoad(i, N - 15, true, 0);
  for (let j = N - 15; j < N; j++) setRoad(lx, j, true, 0);
  const D = addBuilding(0, 'depot', lx, N, true);
  // A Mast beside each end, on the road (a stub off it), linked.
  const HM = preBuild(0, 'mast', lx + 3, ly + 1, { road: true }), FM = preBuild(0, 'mast', lx + 1, N - 3, { road: true });
  setRoad(lx + 3, ly, true, 0);
  HM.stock.fuel = 8; FM.stock.fuel = 8;
  const why = setMastLine(0, HM, FM);
  if (${ship}) { const SH = addBot(0, 'airship', HM.x + 0.5, HM.y + 0.5); enterBuilding(SH, HM); SH.bat = 100; SH.home = HM.id; }
  S.roadVer = (S.roadVer || 0) + 1; computeZones(); airChanged();
  const H = addBot(0, 'hauler', lx + 0.5, ly + 0.5); enterBuilding(H, L); H.bat = 100;
  globalThis.W = { L, D, HM, FM, H, why };
}`;

const TRIP = `
  const { L, D, H } = W;
  let rode = 0, t0 = S.time, done = -1, maxY = 0;
  const ok = assignHaul(H, L, D, 'ore', 2);
  for (let k = 0; k < 400 && done < 0; k++) {
    step(1);
    if (H.ferryWait && H.ferryWait.air) rode = 1;
    if (H.x > maxY) maxY = H.x;
    if ((D.stock.ore || 0) >= 2) done = Math.round(S.time - t0);
  }
  return { why: W.why, ok: !!ok, rode, done, eastmost: Math.round(maxY - L.x), lines: airLines().size, h: hashState() };`;

const a = run(mk(), `${SETUP(true)} ${TRIP}`);
check(`1. a Hauler from the Base to the Depot rides the Airship (rode ${a.rode}, delivered in ${a.done} s, went at most ${a.eastmost} tiles east)`, !a.why && a.ok && a.rode === 1 && a.done > 0 && a.eastmost < 10, a);
const b = run(mk(), `${SETUP(false)} ${TRIP}`);
check(`2. with no Airship on the line it drives the long road (delivered in ${b.done} s, ${b.eastmost} tiles east), slower than by air (${a.done} s)`, b.rode === 0 && b.done > a.done && b.eastmost >= 25, b);
const d = run(mk(), `${SETUP(true)}
  const { D, H } = W;
  applyOrder(0, 'keep', [D.id, 'ore', 4]);
  let rode = 0, done = -1, t0 = S.time;
  for (let k = 0; k < 400 && done < 0; k++) { step(1); if (H.ferryWait && H.ferryWait.air) rode = 1; if ((D.stock.ore || 0) >= 2) done = Math.round(S.time - t0); }
  return { keep: D.keep, rode, done, ore: D.stock.ore || 0 };`);
check(`3. a supply order at the Depot is filled by a Hauler that rides the Airship (rode ${d.rode}, first Ore in ${d.done} s)`, d.rode === 1 && d.done > 0, d);
const a2 = run(mk(), `${SETUP(true)} ${TRIP}`);
check('4. same game twice: same hash', a2.h === a.h, { a: a.h, b: a2.h });
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

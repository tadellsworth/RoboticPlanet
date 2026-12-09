// Headless check (the owner's ask, Dec 9 2026): a far base made and kept by air, end to end, with the real code. A
// Cargo Plane drops a Drop Outpost 76 tiles from the Command Base (no road) and two Workers beside it; they build a
// Mooring Mast there from what the plane brings; it is linked to a Mast at home and an Airship from the Airfield's
// hangar takes the line; a Missile Silo and a Generator go up out there. Then the plane is lost: the Airship keeps the
// base going like a railway in the sky: Missiles and Fuel (at most AIRSHIP.tank Fuel and Crude a trip) for the Silo,
// the Generators and the Drop Outpost's charger; a Worker sent to a new site out there rides; Workers based at the
// Drop Outpost and Haulers based at the far Mast (two seats each) go out by air. Same game twice: same hash; a save
// made with Haulers aboard loads to the same game.
// Run: node tools/air-base-test.js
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

const HELP = `
  globalThis.step = (sec, until) => { const n = Math.round(sec / SIM_STEP); for (let k = 0; k < n; k++) { simStep(SIM_STEP); if (until && k % 10 === 0 && until()) return true; } return !until; };
  globalThis.B = (t, not) => S.buildings.find((b) => !b.dead && b.owner === 0 && b.type === t && b !== not);`;
const SETUP = `${HELP}
  newGame({ seed: 5, mode: 'colony', size: 4, rough: 0, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  const L = getE(S.players[0].lander), lx = Math.floor(L.x), ly = Math.floor(L.y);
  for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; }
  computeZones();
  for (const g of ['cement', 'alloy', 'chip', 'fuel', 'ammo', 'warhead', 'stone']) L.stock[g] = (L.stock[g] || 0) + 200;
  const AF = preBuild(0, 'airfield', lx + 4, ly - 22, { road: true }); AF.stock.fuel = 12;
  const PL = addBot(0, 'cargoplane', AF.x, AF.y); PL.home = AF.id; enterBuilding(PL, AF); PL.bat = 100;
  const HM = preBuild(0, 'mast', lx, ly + 5, { road: true }); HM.stock.fuel = 8;
  for (let i = HM.x - 3; i <= HM.x + 3; i++) setRoad(i, HM.y + 1, true, 0);
  for (const u of S.bots) if (u.owner === 0) u.bat = 100;
  const FX = lx, FY = ly - 76, T = {};
  // 1. The Drop Outpost, then two Workers.
  T.dropWhy = orderAirdrop(0, PL, 'outpost', FX, FY); const t1 = S.time;
  step(200, () => B('dropost')); const DO = B('dropost'); T.drop = DO ? Math.round(S.time - t1) : -1;
  step(120, () => PL.inside === AF.id && !PL.mission);
  T.wkWhy = orderAirdrop(0, PL, 'worker', DO.x + 2, DO.y + 2, 2); const t2 = S.time;
  const far = () => S.bots.filter((u) => u.type === 'worker' && !u.dead && Math.abs(u.y - FY) < 8 && !u.dropping && !u.inside);
  step(300, () => far().length >= 2); T.wk = far().length >= 2 ? Math.round(S.time - t2) : -1;
  // 2. The far Mast, supplied by the plane, built by them.
  const r = placeSite(0, 'mast', DO.x + 3, DO.y, null, false), FM = B('mast', HM); T.mastAir = !!(FM && FM.airSupply); const t3 = S.time;
  step(600, () => FM.built); T.mast = FM.built ? Math.round(S.time - t3) : -1;
  // 3. Linked, and an Airship from the hangar.
  T.linkWhy = setMastLine(0, HM, FM); AF.yard = { airship: 1 }; const t4 = S.time;
  step(600, () => S.bots.some((u) => !u.dead && u.type === 'airship' && u.inside)); T.ship = S.bots.some((u) => !u.dead && u.type === 'airship' && u.inside) ? Math.round(S.time - t4) : -1;
  // 4. A Missile Silo and a Generator out there (in the Outpost's land), and a road past the far Mast.
  placeSite(0, 'silo', DO.x - 2, DO.y + 2, null, false); placeSite(0, 'generator', DO.x, DO.y - 3, null, false);
  for (let y = -3; y <= 3; y++) setRoad(DO.x + 1, DO.y + y, true, 0);
  setRoad(DO.x + 2, DO.y, true, 0); S.roadVer = (S.roadVer || 0) + 1; computeZones();
  const SI = B('silo'), GE = B('generator'); const t5 = S.time;
  step(900, () => SI.built && GE.built && (SI.stock.warhead || 0) >= 2); T.silo = SI.built && GE.built ? Math.round(S.time - t5) : -1;
  globalThis.W = { DO, FM, HM, SI, GE, PL, AF, FY, T };
  globalThis.TRIPS = []; const arrive = shipArrive;
  globalThis.shipArrive = function (u, m) { TRIPS.push({ t: Math.round(S.time), to: m === FM ? 'far' : 'home', cargo: Object.assign({}, u.cargo || {}), seats: trideSeats(ferryAboard(u)), hl: ferryAboard(u).filter((v) => v.type === 'hauler').length }); return arrive(u, m); };`;

const CUT = `
  killBot(W.PL, true); for (const u of S.bots) if (!u.dead && u.type === 'worker' && Math.abs(u.y - W.FY) < 10) killBot(u, true);
  W.SI.stock.warhead = 0; W.GE.stock.fuel = 0; W.DO.stock.fuel = 0; W.FM.stock = {}; W.FM.inc = {};`;

const c1 = mk();
const r1 = run(c1, `${SETUP} return W.T;`);
check(`the Drop Outpost is down in ${r1.drop} s`, !r1.dropWhy && r1.drop >= 0 && r1.drop < 90, r1);
check(`two Workers parachuted in beside it in ${r1.wk} s`, !r1.wkWhy && r1.wk >= 0 && r1.wk < 120, r1);
check(`the far Mast's site is supplied by air and built in ${r1.mast} s`, r1.mastAir && r1.mast >= 0 && r1.mast < 400, r1);
check(`linked; the Airship from the hangar takes the line in ${r1.ship} s`, !r1.linkWhy && r1.ship >= 0, r1);
check(`the Missile Silo (with 2 Missiles) and the Generator out there are up in ${r1.silo} s`, r1.silo >= 0, r1);
const r2 = run(c1, `${CUT}
  const { DO, FM, SI, GE } = W, t0 = S.time;
  // A new site out there, no Workers left there: one rides out (to carry its goods from the Mast by hand, and build it).
  placeSite(0, 'generator', DO.x + 2, DO.y - 3, null, false); const G2 = B('generator', GE);
  let rode = 0;
  for (let k = 0; k < 60 && !G2.built; k++) { step(5); if (S.bots.some((u) => !u.dead && u.owner === 0 && u.type === 'worker' && u.ferryWait && u.ferryWait.air)) rode = 1; }
  const site = G2.built ? Math.round(S.time - t0) : -1;
  step(400, () => (SI.stock.warhead || 0) >= 2 && (GE.stock.fuel || 0) >= 3 && (DO.stock.fuel || 0) >= 3);
  const fuelTrips = TRIPS.filter((q) => q.to === 'far' && q.cargo.fuel);
  return { rode, site, si: SI.stock.warhead || 0, ge: GE.stock.fuel || 0, dof: DO.stock.fuel || 0, fuelMax: Math.max(0, ...TRIPS.map((q) => (q.cargo.fuel || 0) + (q.cargo.crude || 0))), fuelTrips: fuelTrips.length, tank: AIRSHIP.tank };`);
check(`with no Workers out there, one from home rides out to carry and build a new site (built in ${r2.site} s)`, r2.rode && r2.site >= 0 && r2.site < 300, r2);
check(`with the plane lost the Airship keeps the Silo in Missiles (${r2.si})`, r2.si >= 2, r2);
check(`... and Fuel flies: the Generator (${r2.ge}) and the Drop Outpost's charger (${r2.dof}) are kept`, r2.ge >= 3 && r2.dof >= 3 && r2.fuelTrips > 0, r2);
check(`... at most AIRSHIP.tank (${r2.tank}) Fuel and Crude a trip (most ${r2.fuelMax})`, r2.fuelMax > 0 && r2.fuelMax <= r2.tank, r2);
const CREW = `
  ORDERS.keepWk(0, W.DO.id, 1); ORDERS.keepHl(0, W.FM.id, 2);
  let save = null, aboardSaved = 0;
  for (let k = 0; k < 120; k++) { step(2); const ab = S.bots.filter((u) => !u.dead && u.type === 'hauler' && u.base === W.FM.id && u.ferryWait && u.ferryWait.ferry); if (!save && ab.length && (S.bots.find((s) => s.id === ab[0].ferryWait.ferry) || {}).flight) { save = serializeGame(); aboardSaved = ab.length; break; } }`;
const r3 = run(c1, `${CREW}
  const h0 = save ? null : 0; step(200);
  const out = (u) => Math.abs(u.y - W.FY) < 10;
  const hl = S.bots.filter((u) => !u.dead && u.type === 'hauler' && u.base === W.FM.id), wk = S.bots.filter((u) => !u.dead && u.type === 'worker' && u.base === W.DO.id);
  return { hl: hl.length, hlOut: hl.filter(out).length, wkOut: wk.filter(out).length, maxSeats: Math.max(0, ...TRIPS.map((q) => q.seats)), hlRode: Math.max(0, ...TRIPS.map((q) => q.hl)), save, aboardSaved, h: hashState() };`);
check(`two Haulers based at the far Mast ride out by Airship (${r3.hlOut} of ${r3.hl} out there, ${r3.hlRode} on one trip)`, r3.hl === 2 && r3.hlOut === 2 && r3.hlRode >= 1, { ...r3, save: !!r3.save });
check(`a Worker based at the Drop Outpost goes out by air (${r3.wkOut})`, r3.wkOut === 1, { ...r3, save: !!r3.save });
check(`a Hauler takes two of the Airship's six seats (most seats used on a trip: ${r3.maxSeats})`, r3.maxSeats <= 6 && r3.maxSeats >= 2, { ...r3, save: !!r3.save });
// Same game twice: same hash.
const c2 = mk();
run(c2, `${SETUP} return 0;`);
run(c2, `${CUT} const { DO, GE } = W; placeSite(0, 'generator', DO.x + 2, DO.y - 3, null, false); const G2 = B('generator', GE); for (let k = 0; k < 60 && !G2.built; k++) step(5); step(400, () => (W.SI.stock.warhead || 0) >= 2 && (W.GE.stock.fuel || 0) >= 3 && (W.DO.stock.fuel || 0) >= 3); return 0;`);
const h2 = run(c2, `${CREW} step(200); return hashState();`);
check('same game twice: same hash', h2 === r3.h, { a: r3.h, b: h2 });
// A save made with Haulers aboard, in flight: it loads to the same game.
check(`a save was made with ${r3.aboardSaved} Hauler(s) aboard in flight`, !!r3.save && r3.aboardSaved > 0, { aboard: r3.aboardSaved });
if (r3.save) {
  const a = run(mk(), `${HELP} newGame({ seed: 1, mode: 'colony', size: 0 }); deserializeGame(${JSON.stringify(r3.save)}); step(200); return hashState();`);
  check('the save loads and plays on to the same hash', a === r3.h, { a, b: r3.h });
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

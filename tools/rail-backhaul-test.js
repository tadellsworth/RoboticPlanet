// Headless checks for rail logistics on a line with trucks and Tankers beside it (the owner's Long haul save of Dec 6
// 2026, minute 70: rail carried 19 goods a minute while trucks and Tankers drove 19 loads home along the track). With
// the real game code on a flat strip north of the Command Base: a 65-tile line from the home station A by the Command
// Base to the far station B, a station M half way, a road beside the track the whole way, and a Freight Train.
//  1. Backhaul: a truck that has just delivered to a far station a train serves leaves its spare goods for the train
//     (lineTakesHome), and takes them home with no train on the line; played out, a truck brings cement to B and the
//     ore waiting there goes home by train, not by road.
//  2. Tankers: one at a far station leaves its Crude for the train only on a line a Tank Car serves.
//  3. The hose (STATION_PIPE): on a Tank Car line, an Oil Pump two tiles from B hands its Crude to B with no Tanker
//     sent; on a line without one a Tanker comes for it.
//  4. No churn: B, just moved with the Alloy for the Ammo Plant beside it and no stock list for it yet, keeps it: what A
//     and M stock automatically never comes from the farther station; and a station that finishes plans its line's stock
//     at once (railPlan).
//  5. Line traffic: trucks to a station with its train parked read as trucks at work on it, not as its trains busy
//     (lineStats busy / road / sig).
//  6. Saves: a game saved mid-way loads and plays on to the same hash as its twin; a save whose line records have no
//     train or truck counts (older) loads and plays.
// Run: node tools/rail-backhaul-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source, c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// The strip: colony 0's Command Base at (30, 77); track up column 33 from row 76 to 12, the home station A at its foot
// (33, 77), the far station B at its head (33, 11), M beside it half way (34, 45); a road up column 32 joined to the
// Command Base. One Freight Train (with `cars`) parked in A. No trucks, Tankers or Haulers but those a check adds.
// Every haul assigned is logged in HAULS.
const STRIP = (o = {}) => `
  newGame({ seed: 5, mode: 'colony', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  for (const u of S.bots) if (u.owner === 0 && (BOTS[u.type].truck || u.type === 'hauler')) u.dead = true;
  const L = getE(S.players[0].lander);
  for (let j = 6; j <= 81; j++) for (let i = 28; i <= 40; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; S.road[t] = 0; S.rail[t] = 0; }
  computeZones();
  for (let j = 12; j <= 76; j++) setRail(tIdx(33, j), true, 0);
  for (let j = 8; j <= 78; j++) setRoad(32, j, true, 0);
  setRoad(31, 77, true, 0);
  computeZones();
  const A = addBuilding(0, 'station', 33, 77, true), B = addBuilding(0, 'station', 33, 11, true), M = addBuilding(0, 'station', 34, 45, true);
  const T = addBot(0, 'freight', A.x, A.y - 1); enterBuilding(T, A);
  ${o.cars ? `T.cars = ${JSON.stringify(o.cars)};` : ''}
  S.railVer = (S.railVer || 0) + 1;
  const HAULS = [];
  const assign0 = assignHaul;
  assignHaul = function (u, src, dst, g, n, extra) {
    const ok = assign0(u, src, dst, g, n, extra);
    if (ok && u.task) HAULS.push({ v: u.type, src: src.id, dst: dst.id, g, n: u.task.n, mix: u.task.mix ? Object.assign({}, u.task.mix) : null, t: Math.round(S.time) });
    return ok;
  };
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const plan = () => { S.players[0].railT = undefined; railPlan(0); };
  Object.assign(globalThis, { L, A, B, M, T, step, plan, HAULS });
  plan();
`;

// ---- 1. Backhaul by truck
{
  const rule = run(mk(), `${STRIP()}
    B.stock.ore = 8;
    const v = addBot(0, 'truck', B.x - 0.5, B.y + 0.5);
    const served = { far: farStation(B), takes: lineTakesHome(B, false), took: backhaul(v, B), task: !!v.task };
    v.task = null; T.dead = true; S.players[0].railSeen = {}; plan();
    const none = { far: farStation(B), takes: lineTakesHome(B, false), took: backhaul(v, B), dst: v.task && v.task.dst === L.id };
    return { served, none };
  `);
  check('backhaul: a truck at a far station a train serves leaves its spare ore for the train', rule.served.far && rule.served.takes && !rule.served.took && !rule.served.task, rule);
  check('backhaul: with no train on the line the truck takes it home by road', !rule.none.takes && rule.none.took && rule.none.dst, rule);
  // (B's ore comes in a little at a time, as from a Mine beside it: the train waits for a load, RAIL_MIN_LOAD.)
  const play = run(mk(), `${STRIP()}
    L.stock.cement = (L.stock.cement || 0) + 20; B.stock.ore = 9; B.keep = { cement: 6 };
    const v = addBot(0, 'truck', L.x + 1.5, L.y + 0.5);
    const a0 = (A.stock.ore || 0) + (L.stock.ore || 0);
    let next = 0;
    step(150, () => { if (S.time >= next) { next = S.time + 4; bump(B.stock, 'ore', 1); } });
    const road = HAULS.filter((h) => h.v === 'truck' && h.src === B.id), rail = HAULS.filter((h) => h.v === 'freight' && h.src === B.id);
    const ore = (h) => (h.g === 'ore' ? h.n : 0) + ((h.mix && h.mix.ore) || 0);
    return { toB: HAULS.filter((h) => h.v === 'truck' && h.dst === B.id).length, road: road.length, rail: rail.reduce((a, h) => a + ore(h), 0), cement: B.stock.cement || 0 };
  `);
  check(`backhaul, played out: a truck brings B its Cement and drives home empty; B's ore goes home by train (${play.rail} ore)`, play.toB >= 1 && play.cement >= 1 && play.road === 0 && play.rail >= 10, play);
}

// ---- 2. Tankers
{
  const tank = (cars) => run(mk(), `${STRIP({ cars })}
    step(1); plan();
    B.stock.crude = 8;
    const v = addBot(0, 'tanker', B.x - 0.5, B.y + 0.5);
    return { tl: tankLine(B), takes: lineTakesHome(B, true), took: backhaul(v, B) };
  `);
  const withCar = tank({ tank: 1 }), without = tank(null);
  check('tankers: on a Tank Car line a Tanker at the far station leaves its Crude for the train', withCar.tl && withCar.takes && !withCar.took, withCar);
  check('tankers: on a line with no Tank Car the Tanker takes the Crude home by road', !without.tl && !without.takes && without.took, without);
}

// ---- 3. The hose
{
  const hose = (cars) => run(mk(), `${STRIP({ cars })}
    const p = addBuilding(0, 'pump', 31, 9, true); p.stock.crude = 6;
    const v = addBot(0, 'tanker', L.x + 1.5, L.y + 0.5);
    step(1); plan();
    const ps = pipeStation(p);
    step(12);
    return { ps: ps ? ps.id : 0, B: B.id, inB: B.stock.crude || 0, left: p.stock.crude || 0, tanker: HAULS.filter((h) => h.v === 'tanker' && h.src === p.id).length };
  `);
  const on = hose({ tank: 1 }), off = hose(null);
  check(`hose: on a Tank Car line B takes the Crude of a pump two tiles off (${on.inB} in B) with no Tanker sent`, on.ps === on.B && on.inB >= 5 && on.tanker === 0, on);
  check('hose: on a line without a Tank Car there is none, and a Tanker comes for the Crude', off.ps === 0 && off.tanker >= 1, off);
}

// ---- 4. No churn back up the line; a finished station plans its line at once
{
  const r = run(mk(), `${STRIP()}
    addBuilding(0, 'armory', 35, 45, true); addBuilding(0, 'armory', 34, 10, true);
    plan();
    const want = [(M.auto && M.auto.alloy) || 0, (B.auto && B.auto.alloy) || 0];
    // B has just been moved here with its Alloy: no stock list yet, and the next plan 2 s off.
    B.stock.alloy = 30; B.auto = null; S.players[0].railT = S.time;
    step(1.5);
    const back = HAULS.filter((h) => h.src === B.id);
    step(60);
    const site = addBuilding(0, 'station', 34, 30, false);
    step(1);
    S.players[0].railT = S.time; // (just planned: the next plan is 2 s off)
    completeBuilding(site);
    const asked = S.players[0].railT === undefined;
    step(0.5);
    return { want, back: back.length, Malloy: M.stock.alloy || 0, asked, home: site.home === A.id };
  `);
  check(`no churn: A and M stock Alloy for B's and M's Ammo Plants (${r.want}), but none is taken from B, just moved, before its list is planned`, r.want[0] > 0 && r.want[1] > 0 && r.back === 0, r);
  check('no churn: a station that finishes plans its line\'s stock at once', r.asked && r.home, r);
}

// ---- 5. Line traffic
{
  const r = run(mk(), `${STRIP()}
    for (const u of S.bots) if (u.type === 'worker') u.dead = true;
    A.autoOff = true; M.autoOff = true; B.autoOff = true;
    L.stock.cement = (L.stock.cement || 0) + 200;
    const vs = []; for (let k = 0; k < 2; k++) vs.push(addBot(0, 'truck', L.x + 1.5, L.y + 0.5 + k));
    step(100, () => { for (const v of vs) if (!v.task && !v.dead) assignHaul(v, L, M, 'cement', 6); });
    const s = lineStats(M);
    return { road: s && s.road, busy: s && s.busy, trains: HAULS.filter((h) => h.v === 'freight').length, trucks: HAULS.filter((h) => h.v === 'truck' && h.dst === M.id).length };
  `);
  check(`line traffic: trucks to a station read as trucks at work (${Math.round(r.road * 100)}%), its idle train not busy (${Math.round(r.busy * 100)}%)`, r.trucks >= 1 && r.road > 0.2 && r.busy < 0.1, r);
}

// ---- 6. Saves
{
  const mid = `${STRIP({ cars: { tank: 1 } })}
    const p = addBuilding(0, 'pump', 35, 9, true); p.stock.crude = 6;
    B.stock.ore = 14; L.stock.cement = (L.stock.cement || 0) + 20; B.keep = { cement: 6 };
    addBot(0, 'truck', L.x + 1.5, L.y + 0.5); addBot(0, 'tanker', L.x + 1.5, L.y + 1.5);
    step(70);
  `;
  const a = run(mk(), `${mid} const save = serializeGame(); step(40); return { h: hashState(), save, rec: !!(M.ln || A.ln) };`);
  const twin = run(mk(), `${mid} step(40); return { h: hashState() };`);
  check('lockstep: the same game played twice gives the same hash', twin.h === a.h, { a: a.h, twin: twin.h });
  const b = run(mk(), `newGame({ seed: 1, mode: 'colony', size: 0 }); deserializeGame(${JSON.stringify(a.save)});
    for (let k = 0; k < 40 * 30; k++) simStep(SIM_STEP); return { h: hashState() };`);
  check('saves: a game saved mid-way and loaded plays on exactly as the original', a.h === b.h, { a: a.h, b: b.h });
  const o = JSON.parse(a.save);
  let had = 0;
  for (const x of o.buildings) if (x.ln) { had++; delete x.ln.c; delete x.ln.t; delete x.ln.s; delete x.ln.v; }
  const e = run(mk(), `newGame({ seed: 1, mode: 'colony', size: 0 }); let ok = true, st = null;
    try { deserializeGame(${JSON.stringify(JSON.stringify(o))}); for (let i = 0; i < 90 * 30; i++) simStep(SIM_STEP); st = S.buildings.filter((b) => !b.dead && b.ln).map((b) => lineStats(b)); } catch (err) { ok = String(err); }
    return { ok, n: st && st.length, finite: st && st.every((s) => Number.isFinite(s.busy) && Number.isFinite(s.road) && Number.isFinite(s.sig)) };`);
  check(`saves: an older save whose ${had} line records count no trains or trucks loads and plays`, a.rec && had > 0 && e.ok === true && e.n > 0 && e.finite, e);
}

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);

// Headless checks for the naval war's first units (the owner's design, Nov 28 2026: sim.js "Warships"), with the real
// game code, on Long Haul: Seas (seed 21, Large), both colonies held still (no rival thinking) and our ships put on the water by hand:
//  1. A Destroyer holding its spot sinks an enemy Container Ship in reach (and a Ferry), firing only within its 7 tiles.
//  2. A Coastal Battery beats a lone Destroyer sent to attack it (it outranges it: the ship is sunk, the battery stands).
//  3. Three Destroyers sent at a Coastal Battery take it; two take it too, with a ship lost or badly hurt.
//  4. The laser: an enemy Missile flying past within reach is shot down (it never lands), and a Vulcan Bomber on a strike
//     at a Container Ship beside a Destroyer is burned (hurt or shot down) by it.
//  5. Escort: a Destroyer told to escort a Container Ship under way keeps close to it, and goes after an enemy ship that
//     comes near it (and sinks it).
//  6. Orders: move, hold, patrol (both ends reached), and home (it ties up at a Port and rearms from its Ammo); a save
//     with Destroyers, a Battery and shells in flight loads and hashes the same.
// Run: node tools/naval-war-test.js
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

// Islands, seed 21: rivals frozen; helpers to find open sea and a shore over it.
const SETUP = `
  newGame({ seed: 21, mode: 'versus', events: false, murmur: 'off', size: 2, shape: SHAPE_PRESETS.findIndex((p) => p.name === 'Long Haul: Seas') });
  for (const P of S.players) P.aiT = 1e9;
  S.players[0].ai = false;
  const comp = seaNet().comp;
  const open = (i, j, r) => { for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { if (!inMap(i + di, j + dj) || S.terrain[tIdx(i + di, j + dj)] !== T_WATER) return false; } return true; };
  // Open sea: a water tile with clear water r tiles round it, nearest the middle of the map.
  const sea = (r) => { let best = null, bd = Infinity; for (let j = r; j < S.H - r; j++) for (let i = r; i < S.W - r; i++) { if (!open(i, j, r)) continue; const d = dist2(i, j, S.W / 2, S.H / 2); if (d < bd) { bd = d; best = { i, j }; } } return best; };
  // A shore tile (ground beside open water) with open sea far tiles out from it, in a straight line of water.
  const shore = (far) => {
    for (let j = 2; j < S.H - 2; j++) for (let i = 2; i < S.W - 2; i++) {
      const t = tIdx(i, j);
      if (S.terrain[t] !== T_GROUND || S.bAt[t] || S.res[t] || !portDocks(i, j).length) continue;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let ok = true;
        for (let k = 1; k <= far + 3 && ok; k++) { const a = i + di * k, b = j + dj * k; ok = inMap(a, b) && open(a, b, 1) || (k === 1 && inMap(a, b) && S.terrain[tIdx(a, b)] === T_WATER); }
        if (ok) return { i, j, di, dj };
      }
    }
    return null;
  };
  const ship = (p, type, i, j) => { const u = addBot(p, type, i + 0.5, j + 0.5); u.bat = 100; return u; };
  const step = (sec, stop) => { for (let k = 0; k < Math.round(sec / SIM_STEP); k++) { simStep(SIM_STEP); if (stop && stop()) return true; } return false; };
  Object.assign(globalThis, { sea, shore, ship, step, open });
`;

// ---- 1. A Destroyer sinks a Container Ship and a Ferry in reach; nothing past its 7 tiles.
{
  const r = run(mk(), `${SETUP}
    const c = sea(8); if (!c) return { sea: false };
    const d = ship(0, 'destroyer', c.i, c.j); orderNavy(0, [d.id], 'hold');
    const far = ship(1, 'cargoship', c.i + 8, c.j + 4), cs = ship(1, 'cargoship', c.i + 5, c.j), fy = ship(1, 'ferry', c.i, c.j - 5);
    let t1 = -1;
    step(40, () => { if (cs.dead && t1 < 0) t1 = S.time; return cs.dead && fy.dead; });
    return { cs: cs.dead, fy: fy.dead, t1: Math.round(t1), far: far.dead, farHp: far.hp, mag: dMag(d), sunk: S.players[0].stats.sunk || 0 };
  `);
  check('a Destroyer sinks an enemy Container Ship and Ferry in reach', r.cs && r.fy && r.sunk === 2, r);
  check('it doesn\'t hit a ship 9 tiles off (outside its 7)', !r.far && r.farHp === 30, r);
  check('a Container Ship goes down in about 10 s', r.t1 > 0 && r.t1 < 16, r);
}

// ---- 2 and 3. Destroyers against a Coastal Battery.
for (const n of [1, 2, 3]) {
  const r = run(mk(), `${SETUP}
    const s = shore(14); if (!s) return { shore: false };
    const b = addBuilding(1, 'coastal', s.i, s.j, true); b.stock.ammo = 12;
    S.owner[tIdx(s.i, s.j)] = 1;
    const ds = [];
    for (let k = 0; k < ${n}; k++) { const i = s.i + s.di * 14 + (s.dj ? k - 1 : 0), j = s.j + s.dj * 14 + (s.di ? k - 1 : 0); ds.push(ship(0, 'destroyer', i, j)); }
    orderNavy(0, ds.map((u) => u.id), 'attack', b.id);
    step(120, () => b.dead || ds.every((u) => u.dead));
    return { n: ${n}, battery: !b.dead, armor: Math.round(b.armor), lost: ds.filter((u) => u.dead).length, hp: ds.map((u) => (u.dead ? 0 : Math.round(u.hp))), t: Math.round(S.time) };
  `);
  if (n === 1) check('a Coastal Battery beats a lone Destroyer', r.battery && r.lost === 1 && r.armor > 20, r);
  if (n === 2) check('two Destroyers take a Coastal Battery, with a ship lost or badly hurt', !r.battery && (r.lost >= 1 || Math.min(...r.hp) < 30), r);
  if (n === 3) check('three Destroyers take a Coastal Battery', !r.battery && r.lost < 3, r);
  console.log('   ', JSON.stringify(r));
}

// ---- 4. The laser: a Missile shot down; a bomber burned on its run.
{
  const r = run(mk(), `${SETUP}
    const c = sea(8); if (!c) return { sea: false };
    const d = ship(0, 'destroyer', c.i, c.j); orderNavy(0, [d.id], 'hold');
    const m = { owner: 1, from: 0, target: 0, t: 0, dur: 3, x0: c.i - 10, y0: c.j + 0.5, x1: c.i + 12, y1: c.j + 0.5 };
    S.missiles.push(m);
    step(4);
    return { gone: !S.missiles.includes(m), landed: m.t >= m.dur, zapped: S.players[0].stats.zapped || 0 };
  `);
  check('the laser shoots down an enemy Missile flying past', r.gone && !r.landed && r.zapped === 1, r);
}
{
  const r = run(mk(), `${SETUP}
    const c = sea(8); if (!c) return { sea: false };
    const d = ship(0, 'destroyer', c.i, c.j); orderNavy(0, [d.id], 'hold');
    const cs = ship(0, 'cargoship', c.i + 2, c.j);
    // An enemy Airfield (put down on the nearest ground of colony 1's) with a bomber, Ammo and Fuel: a strike at the ship.
    const L1 = getE(S.players[1].lander);
    let af = null;
    for (let rr = 2; rr < 30 && !af; rr++) for (let j = L1.y - rr; j <= L1.y + rr && !af; j++) for (let i = L1.x - rr; i <= L1.x + rr && !af; i++) if (inMap(i, j) && canPlace(1, 'airfield', i, j).ok) af = addBuilding(1, 'airfield', i, j, true);
    if (!af) return { af: false };
    af.stock = { ammo: 12, fuel: 12 };
    const u = addBot(1, 'bomber', af.x, af.y); u.home = af.id; u.inside = af.id; u.bat = 100;
    const why = orderStrike(1, u, cs);
    if (why) return { why };
    let near = 0, minD = 99;
    step(150, () => { if (!u.dead && u.flight) { const dd = dist(u.x, u.y, d.x, d.y); minD = Math.min(minD, dd); } return u.dead || (u.hp < u.maxHp && !u.flight); });
    return { hp: u.dead ? 0 : u.hp, max: u.maxHp, dead: u.dead, lased: S.players[0].stats.lased || 0, minD: Math.round(minD * 10) / 10, cs: cs.dead ? 0 : Math.round(cs.hp) };
  `);
  check('the laser shoots down a Vulcan Bomber striking a ship beside the Destroyer', !r.why && r.lased > 0 && r.dead, r);
  console.log('   ', JSON.stringify(r));
}

// ---- 5. Escort: keeps close to its ship under way, and goes after an enemy ship that comes near.
{
  const r = run(mk(), `${SETUP}
    const c = sea(8); if (!c) return { sea: false };
    const cs = ship(0, 'cargoship', c.i - 7, c.j), d = ship(0, 'destroyer', c.i - 8, c.j + 2);
    orderNavy(0, [d.id], 'escort', cs.id);
    goTo(cs, c.i + 7, c.j);
    let far = 0;
    step(10, () => { far = Math.max(far, dist(d.x, d.y, cs.x, cs.y)); return false; });
    const close = dist(d.x, d.y, cs.x, cs.y);
    const foe = ship(1, 'cargoship', Math.floor(cs.x) + 4, Math.floor(cs.y) + 4);
    step(30, () => foe.dead);
    return { close: Math.round(close * 10) / 10, far: Math.round(far * 10) / 10, foe: foe.dead, task: d.task && d.task.type };
  `);
  check('an escorting Destroyer keeps close to its ship under way', r.close <= 4.5, r);
  check('it goes after an enemy ship near its charge, and sinks it', r.foe && r.task === 'escort', r);
}

// ---- 6. Orders and a save.
{
  const r = run(mk(), `${SETUP}
    const c = sea(8); if (!c) return { sea: false };
    const d = ship(0, 'destroyer', c.i, c.j);
    const out = {};
    out.move = orderNavy(0, [d.id], 'move', 0, c.i + 6, c.j);
    step(8);
    out.moved = dist(d.x, d.y, c.i + 6.5, c.j + 0.5) < 1.5 && d.task.type === 'nhold';
    out.patrol = orderNavy(0, [d.id], 'patrol', 0, c.i - 4, c.j);
    let ends = 0, last = d.task.leg;
    step(30, () => { if (d.task.leg !== last) { ends++; last = d.task.leg; } return false; });
    out.ends = ends;
    // A Port of ours on the nearest shore that reaches this sea: home, tie up, rearm.
    const s = shore(3);
    const port = s && addBuilding(0, 'port', s.i, s.j, true);
    if (port) { port.stock.ammo = 3; port.stock.fuel = 4; }
    d.mag = 2;
    out.home = orderNavy(0, [d.id], 'home');
    step(120, () => d.inside === (port && port.id) && dMag(d) >= 12);
    out.inPort = !!port && d.inside === port.id; out.mag = dMag(d);
    // Battery and shells in flight, then a save.
    const b = s && addBuilding(1, 'coastal', s.i + (s.dj ? 3 : 0), s.j + (s.di ? 3 : 0), true);
    const e = ship(1, 'destroyer', c.i + 3, c.j);
    orderNavy(0, [d.id], 'attack', e.id);
    step(20, () => S.missiles.some((m) => m.nshell && m.t > 0.1));
    out.shells = S.missiles.filter((m) => m.nshell).length;
    const h0 = hashState() >>> 0, json = serializeGame();
    deserializeGame(json);
    out.same = (hashState() >>> 0) === h0;
    return out;
  `);
  check('move: it sails there and holds', r.move === 1 && r.moved, r);
  check('patrol: it sails both ends of its beat', r.patrol === 1 && r.ends >= 2, r);
  check('home: it ties up at a Port and rearms from its Ammo', r.home === 1 && r.inPort && r.mag >= 12, r);
  check('a save with warships and shells in flight hashes the same loaded', r.same && r.shells > 0, r);
}

// ---- 7. A Port holds its Destroyers' Ammo and Fuel (no other delivery takes it), a shipyard its Destroyer's Fuel, and a
// Destroyer waiting in an empty Port has its Ammo asked for first; one in with 70 to 80 Fuel fills up and goes.
{
  const r = run(mk(), `${SETUP}
    const s = shore(3); if (!s) return { shore: false };
    const port = addBuilding(0, 'port', s.i, s.j, true);
    port.stock.ammo = 6; port.stock.fuel = 6;
    const out = { before: [freeSupply(port, 'ammo'), freeSupply(port, 'fuel')], pf: PORT_FUEL, hop: YARD.hopper, pa: DESTROYER.portAmmo };
    const d = ship(0, 'destroyer', s.i + s.di * 3, s.j + s.dj * 3);
    S.tick++;
    out.held = [freeSupply(port, 'ammo'), freeSupply(port, 'fuel'), keepSupply(port, 'ammo')];
    orderAtYard(port, 'destroyer', 1);
    out.yard = supplyOf(port, 'fuel');
    port.stock.ammo = 0; d.mag = 0; enterBuilding(d, port); d.task = { type: 'nhome' };
    out.dry = portShipsDry(port);
    // Tied up with 75 Fuel (over the 70 where ships fill up by themselves, under its 80 to be ready): it fills up and goes.
    port.stock.ammo = 8; port.stock.fuel = 4; d.mag = DESTROYER.mag; d.hp = d.maxHp; d.bat = 75;
    d.task = { type: 'nhome', re: { type: 'nhold', i: s.i + s.di * 4, j: s.j + s.dj * 4 } };
    step(5);
    out.fuelGo = !!d.task && d.task.type === "nhold" && d.bat > 90 && port.stock.fuel === 3;
    return out;
  `);
  check('a Port holds 4 Ammo and its Fuel for its Destroyers, none before it has any', r.before && r.before[0] === 6 && r.before[1] === 6 && r.held[0] === 6 - r.pa && r.held[1] === 6 - r.pf && r.held[2] === 6 - r.pa, r);
  check('a shipyard with a Destroyer on order holds a round\'s Fuel', r.yard === 6 - r.hop, r);
  check('a Destroyer waiting in a Port with no Ammo makes its Ammo urgent', r.dry === true, r);
  check('a Destroyer tied up with 70 to 80 Fuel fills up and takes up its order', r.fuelGo === true, r);
}

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);

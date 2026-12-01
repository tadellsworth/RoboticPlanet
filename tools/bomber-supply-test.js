// Headless checks for a Vulcan Bomber's supplies (the owner's bomber audit of Nov 29 2026), with the real game code:
//  1. A long supply run of Fuel never waits for a Freight Truck (it can't carry Fuel): an Airfield exactly 12 tiles from
//     the Command Base (80 Fuel there), holding 1 Fuel or none, gets the rest by Hauler with a Freight Truck about too,
//     and its bomber takes off promptly; with a Tanker the Tanker brings it. (Standard map, seed 25: the audit's cases.)
//  2. Solid goods still wait for the truck on a long run: a Depot 12 tiles out with some Cement gets no Hauler while a
//     Freight Truck can make the trip.
//  3. The same for the other buildings that keep Fuel: a Fuel Tank and a Generator far out get Fuel by Hauler.
//  4. The launch check the interface picks a bomber by (sortieShort) is what the sim takes off by, and the Ammo the
//     Command Base keeps for its guards (none unless you set Keep Ammo here, Dec 1 2026) is named when a bomber waits
//     for Ammo (ammoReserveNote).
//  5. (Dec 1 2026) A pipeline joined to an Airfield fills it from the Command Base, with no Tanker or Hauler.
//  6. What an Airfield keeps for its planes (planeHeld) stays there: no Tanker carries it off to a dry Fuel Station.
//  7. A Tanker brings a waiting bomber's Fuel before a Depot's supply order; a stock limit doesn't count the Ammo the
//     Command Base keeps for its guards (Keep Ammo here) or an Airfield for its bombers (limitTotal).
//  8. The bomber's waiting text says what its Fuel waits on: pipe, a Tanker on its way, every Tanker busy, none, none in storage.
// Run: node tools/bomber-supply-test.js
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

// A Standard Versus game, seed 25, both colonies held still (no rival thinking), and our fleet: Haulers only, plus `extra`.
const SETUP = (extra) => `
  newGame({ seed: 25, mode: 'versus', events: false, murmur: 'off' });
  S.players[1].aiT = 1e9;
  const charged = () => { for (const u of S.bots) if (!BOTS[u.type].air) u.bat = 100; };
  const L0 = getE(S.players[0].lander);
  for (const u of S.bots) if (u.owner === 0 && (BOTS[u.type].truck || BOTS[u.type].rail)) u.dead = true;
  S.bots = S.bots.filter((u) => !u.dead);
  // A building of type at exactly 12 tiles (across plus down) from the Command Base, joined to it by road.
  const far = (type, d = 12) => {
    for (let r = 0; r <= d; r++) for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const i = L0.x + sx * r, j = L0.y + sy * (d - r);
      if (!inMap(i, j) || !canPlace(0, type, i, j).ok) continue;
      const b = addBuilding(0, type, i, j, true), route = roadRouteTo(0, b);
      if (!route) { destroyBuilding(b, false, true); continue; }
      for (const t of route) setRoad(t % S.W, (t / S.W) | 0, true, 0);
      return b;
    }
    return null;
  };
  const add = (type) => addBot(0, type, L0.x + 1, L0.y + 1);
  for (const t of ${JSON.stringify(extra)}) add(t);
  Object.assign(globalThis, { charged, L0, far, add });
`;

// ---- 1. The audit's four Fuel cases: the bomber must take off promptly in each.
for (const [fuel, extra] of [[1, []], [1, ['truck']], [1, ['truck', 'tanker']], [0, ['truck']]]) {
  const r = run(mk(), `
    ${SETUP(extra)}
    const af = far('airfield');
    if (!af) return { af: false };
    for (const g in L0.stock) if (g !== 'ammo') L0.stock[g] = 0;
    L0.stock.fuel = 80;
    af.stock = { ammo: 6, fuel: ${fuel} };
    const u = addBot(0, 'bomber', af.x, af.y); u.home = af.id; u.inside = af.id; u.bat = 100;
    const tg = S.buildings.filter((b) => !b.dead && b.owner === 1 && b.built).sort((a, b) => dist2(a.x, a.y, af.x, af.y) - dist2(b.x, b.y, af.x, af.y)).find((b) => !strikeBlocked(0, u, b));
    if (!tg) return { target: false };
    const why = orderStrike(0, u, tg);
    if (why) return { why };
    let off = -1, byTanker = false;
    for (let k = 0; k < 30 * 120 && off < 0; k++) {
      if (k % 30 === 0) charged();
      simStep(SIM_STEP);
      for (const v of S.bots) if (v.owner === 0 && v.type === 'tanker' && v.task && v.task.good === 'fuel') byTanker = true;
      if (u.flight || (u.mission && u.mission.phase !== 'load')) off = S.time;
    }
    return { off, byTanker, d: Math.abs(af.x - L0.x) + Math.abs(af.y - L0.y), fuel: af.stock.fuel || 0, inc: af.inc.fuel || 0, base: L0.stock.fuel };
  `);
  const who = extra.length ? 'Haulers, ' + extra.map((t) => (t === 'truck' ? 'a Freight Truck' : 'a Tanker')).join(' and ') : 'Haulers only';
  check(`Fuel ${fuel} at an Airfield ${r.d} tiles out, ${who}: the bomber takes off within 60 s (${r.off >= 0 ? r.off.toFixed(1) + ' s' : 'never'})`, r.d === 12 && r.off >= 0 && r.off < 60, r);
  if (extra.includes('tanker')) check('  and a Tanker on the route still brings the Fuel', r.byTanker, r);
}

// ---- 2. Solid goods on a long supply run still wait for the Freight Truck (and it brings them).
{
  const r = run(mk(), `
    ${SETUP(['truck'])}
    const d = far('depot');
    if (!d) return { depot: false };
    L0.stock.cement = 60;
    d.stock = { cement: 2 };
    applyOrder(0, 'keep', [d.id, 'cement', 20]);
    let hauler = false, truck = false;
    for (let k = 0; k < 30 * 90; k++) {
      if (k % 30 === 0) charged();
      simStep(SIM_STEP);
      for (const v of S.bots) if (v.owner === 0 && v.task && v.task.type === 'haul' && v.task.dst === d.id && v.task.good === 'cement') { if (v.type === 'hauler') hauler = true; if (v.type === 'truck') truck = true; }
    }
    return { hauler, truck, cement: d.stock.cement || 0 };
  `);
  check('Cement on a 12-tile supply run waits for the Freight Truck, not Haulers', !r.hauler && r.truck, r);
}

// ---- 3. The other buildings that keep Fuel, far out, with a Freight Truck about: Fuel comes by Hauler.
for (const type of ['fueltank', 'generator', 'charger']) {
  const r = run(mk(), `
    ${SETUP(['truck'])}
    const b = far('${type}');
    if (!b) return { placed: false };
    for (const g in L0.stock) if (g !== 'ammo') L0.stock[g] = 0;
    L0.stock.fuel = 80;
    b.stock = { fuel: 1 };
    if (BDEFS[b.type].store) applyOrder(0, 'keep', [b.id, 'fuel', 8]);
    const t0 = b.stock.fuel;
    let got = -1;
    for (let k = 0; k < 30 * 120 && got < 0; k++) {
      if (k % 30 === 0) charged();
      simStep(SIM_STEP);
      if ((b.stock.fuel || 0) > t0 + 1) got = S.time;
    }
    return { got, fuel: b.stock.fuel || 0, keep: !!BDEFS[b.type].store };
  `);
  check(`a far ${type} holding 1 Fuel gets more by Hauler with a Freight Truck about (${r.got >= 0 ? r.got.toFixed(1) + ' s' : 'never'})`, r.got >= 0 && r.got < 90, r);
}

// ---- 4. The launch check, and the Command Base's own Ammo named.
{
  const r = run(mk(), `
    ${SETUP([])}
    const af = far('airfield');
    for (const g in L0.stock) L0.stock[g] = 0;
    L0.stock.ammo = 10; L0.stock.fuel = 40;
    af.stock = { ammo: 0, fuel: 20 };
    const u = addBot(0, 'bomber', af.x, af.y); u.home = af.id; u.inside = af.id; u.bat = 100;
    const x = af.x + 6.5, y = af.y + 0.5;
    const none = ammoReserveNote(0, af), held0 = ammoHeld(L0, 'ammo'); // (none kept by default since Dec 1 2026)
    applyOrder(0, 'keep', [L0.id, 'ammo', 10]); // (Keep Ammo here: 10)
    const short0 = sortieShort(u, af, x, y, false), nap0 = sortieShort(u, af, x, y, true), note0 = ammoReserveNote(0, af);
    L0.stock.ammo = 16;
    const note1 = ammoReserveNote(0, af);
    af.stock = { ammo: 6, fuel: 3 };
    const ok = sortieShort(u, af, x, y, false);
    af.stock = { ammo: 6, fuel: 2 };
    const fuelShort = sortieShort(u, af, x, y, false);
    return { short0, nap0, note0, note1, ok, fuelShort, reserve: ammoHeld(L0, 'ammo'), none, held0 };
  `);
  check('sortieShort: an empty Airfield is short a bomb\'s 6 Ammo, napalm needs none', r.short0.ammo === 6 && r.short0.fuel === 0 && r.nap0.ammo === 0 && r.nap0.fuel === 0, r);
  check('sortieShort: 6 Ammo and 3 Fuel launch a full-tanked bomber; 2 Fuel is 1 short', !r.ok.ammo && !r.ok.fuel && r.fuelShort.fuel === 1, r);
  check('a Command Base holds no Ammo for its guards by default, and the waiting text names none', r.held0 === 0 && r.none === '', r);
  check(`with Keep Ammo here at 10 the waiting text names the Command Base's ${r.reserve} Ammo for its guards, and not once it has Ammo to spare`, /Command Base keeps 10 for its guards, its Keep Ammo here order/.test(r.note0) && r.note1 === '', r);
}

// ---- 5. (Dec 1 2026, the owner's Versus save: bombers waited minutes with a pipeline joined to their Airfield.)
// A pipeline joined to an Airfield fills it from storage: no Tanker, no Hauler needed.
{
  const r = run(mk(), `
    ${SETUP([])}
    for (const u of S.bots) if (u.owner === 0 && BOTS[u.type].haul) u.dead = true;
    S.bots = S.bots.filter((u) => !u.dead);
    const af = far('airfield');
    for (const g in L0.stock) if (g !== 'ammo') L0.stock[g] = 0;
    L0.stock.fuel = 80; L0.stock.cement = 200; L0.stock.alloy = 50;
    af.stock = { ammo: 6, fuel: 0 };
    const u = addBot(0, 'bomber', af.x, af.y); u.home = af.id; u.inside = af.id; u.bat = 100;
    const pr = pipeToFuel(0, af);
    if (pr.why) return { why: pr.why };
    pipeUp(0, pr.tiles);
    const laid = pr.tiles.every((t) => S.pipe[t] === 1);
    const why = orderNapalm(0, u, af.x + 6, af.y);
    if (why) return { why };
    let off = -1, pipe = false;
    for (let k = 0; k < 30 * 60 && off < 0; k++) {
      if (k % 30 === 0) charged();
      simStep(SIM_STEP);
      if (af.fuelByPipe) pipe = true;
      if (u.flight) off = S.time;
    }
    return { laid, off, pipe, user: fuelUser(BDEFS.airfield), fuel: af.stock.fuel || 0, base: L0.stock.fuel };
  `);
  check(`an Airfield is a Fuel user on a pipeline (Pipe Fuel to it), and its pipe is laid`, r.user && r.laid, r);
  check(`  piped from the Command Base, no Haulers or Tankers, its napalm bomber takes off within 20 s (${r.off >= 0 ? r.off.toFixed(1) + ' s' : 'never'})`, r.pipe && r.off >= 0 && r.off < 20, r);
}

// ---- 6. What an Airfield keeps for its planes stays there: a Tanker doesn't carry it off to a dry Fuel Station.
{
  const r = run(mk(), `
    ${SETUP(['tanker'])}
    const af = far('airfield', 8), fs = far('charger', 10);
    for (const g in L0.stock) if (g !== 'ammo') L0.stock[g] = 0;
    af.stock = { ammo: 6, fuel: 12 }; fs.stock = {};
    const u = addBot(0, 'bomber', af.x, af.y); u.home = af.id; u.inside = af.id; u.bat = 100;
    let took = false;
    for (let k = 0; k < 30 * 60; k++) {
      if (k % 30 === 0) charged();
      simStep(SIM_STEP);
      for (const v of S.bots) if (v.owner === 0 && v.task && v.task.type === 'haul' && v.task.src === af.id) took = true;
    }
    return { took, fuel: af.stock.fuel || 0, ammo: af.stock.ammo || 0, held: planeHeld(af, 'fuel'), heldA: planeHeld(af, 'ammo') };
  `);
  check('an Airfield\'s 12 Fuel and a bomber\'s Ammo are held for its planes: nothing is hauled out of it to a dry Fuel Station', !r.took && r.fuel === 12 && r.ammo === 6 && r.held === 12 && r.heldA === 6, r);
}

// ---- 7. A Tanker brings an Airfield a waiting bomber's Fuel ahead of the colony's supply orders; and the stock limit.
{
  const r = run(mk(), `
    ${SETUP(['tanker'])}
    for (const u of S.bots) if (u.owner === 0 && BOTS[u.type].haul && !BOTS[u.type].tanker) u.dead = true;
    S.bots = S.bots.filter((u) => !u.dead);
    const af = far('airfield'), dep = far('depot', 9);
    for (const g in L0.stock) if (g !== 'ammo') L0.stock[g] = 0;
    L0.stock.fuel = 40;
    af.stock = { ammo: 6, fuel: 0 };
    applyOrder(0, 'keep', [dep.id, 'fuel', 30]);
    const u = addBot(0, 'bomber', af.x, af.y); u.home = af.id; u.inside = af.id; u.bat = 100;
    orderNapalm(0, u, af.x + 6, af.y);
    let off = -1, first = null;
    for (let k = 0; k < 30 * 120 && off < 0; k++) {
      if (k % 30 === 0) charged();
      simStep(SIM_STEP);
      for (const v of S.bots) if (!first && v.owner === 0 && v.type === 'tanker' && v.task && v.task.good === 'fuel') first = v.task.dst === af.id ? 'airfield' : 'depot';
      if (u.flight) off = S.time;
    }
    // The stock limit leaves out the Command Base's Ammo for its guards and the Airfield's for its bombers.
    L0.stock.ammo = 10; af.stock.ammo = 6;
    S.tick++;
    const tot0 = tickTotal(0, 'ammo'), lim0 = limitTotal(0, 'ammo');
    applyOrder(0, 'keep', [L0.id, 'ammo', 10]);
    S.tick++;
    const tot = tickTotal(0, 'ammo'), lim = limitTotal(0, 'ammo');
    return { off, first, tot, lim, tot0, lim0 };
  `);
  check(`a Tanker goes to the Airfield with a bomber waiting first, before a Depot's supply order (${r.first}), and it takes off within 60 s (${r.off >= 0 ? r.off.toFixed(1) + ' s' : 'never'})`, r.first === 'airfield' && r.off >= 0 && r.off < 60, r);
  check('a stock limit doesn\'t count an Airfield\'s Ammo for its bombers, and counts the Command Base\'s (none kept)', r.tot0 - r.lim0 === 6, r);
  check('  nor the Command Base\'s once it keeps 10 for its guards (Keep Ammo here)', r.tot - r.lim === 16, r);
}

// ---- 8. The bomber's waiting text says what the Fuel waits on (the panel's airFuelWhy, from js/ui.js).
{
  const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  const fn = ui.match(/\nfunction airFuelWhy\([\s\S]*?\n}\n/)[0];
  const c = mk();
  vm.runInContext(fn, c);
  const r = run(c, `
    ${SETUP([])}
    const af = far('airfield');
    for (const g in L0.stock) L0.stock[g] = 0;
    af.stock = { fuel: 2 };
    const out = {};
    out.none = airFuelWhy(af, 6);
    L0.stock.fuel = 20;
    out.noTanker = airFuelWhy(af, 6);
    const t = addBot(0, 'tanker', L0.x, L0.y + 1); t.task = { type: 'haul', src: L0.id, dst: 0, good: 'fuel', phase: 'toSrc' };
    out.busy = airFuelWhy(af, 6);
    af.inc.fuel = 4;
    out.coming = airFuelWhy(af, 6);
    af.inc.fuel = 0; af.fuelByPipe = true;
    out.pipe = airFuelWhy(af, 6);
    return out;
  `);
  check('waiting text: "2 of 6" and no Fuel in storage', /Fuel at its Airfield: 2 of 6: no Fuel in storage/.test(r.none), r.none);
  check('waiting text: no Tanker to bring it', /no Tanker to bring it/.test(r.noTanker), r.noTanker);
  check('waiting text: every Tanker busy', /every Tanker is busy/.test(r.busy), r.busy);
  check('waiting text: a Tanker is bringing 4', /a Tanker is bringing 4/.test(r.coming), r.coming);
  check('waiting text: coming by pipe', /coming by pipe/.test(r.pipe), r.pipe);
}

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);

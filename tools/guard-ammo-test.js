// Headless checks for the Command Base's guards' Ammo (the owner, Dec 1 2026: "command bases don't need to stockpile
// ammo at all unless I choose to hold ammo there"; landerAmmoKeep, guardsLow, guardsShort in js/sim.js):
//  1. A new Versus game: your Command Base holds no Ammo back and asks for none while its guards are loaded; the
//     rival's keeps 10 for its guards (its Keep Ammo here, set from the start).
//  2. With none kept, a Depot's Ammo supply order may take the Command Base's Ammo.
//  3. Keep Ammo here (the keep order on the Command Base): Haulers bring it, and a Depot's supply order no longer takes it.
//  4. Guards inside run dry with no Ammo at the Command Base: it is brought before anything else (ahead of a factory's
//     inputs and a supply order), and they reload.
//  5. An old save (a Command Base with no order) loads, and holds none; a rival's gets its 10 back when it next thinks.
// Run: node tools/guard-ammo-test.js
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

const SETUP = `
  newGame({ seed: 25, mode: 'versus', events: false, murmur: 'off' });
  S.players[1].aiT = 1e9;
  const L0 = getE(S.players[0].lander), L1 = getE(S.players[1].lander);
  const charged = () => { for (const u of S.bots) if (!BOTS[u.type].air) u.bat = 100; };
  const far = (type, d = 8) => {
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
  const guards = () => L0.garrison.map(getE).filter((u) => u && !u.dead && !BOTS[u.type].shield && !botTank(u.type));
  Object.assign(globalThis, { L0, L1, charged, far, guards });
`;

// ---- 1. None held by default; the rival's 10.
{
  const r = run(mk(), `
    ${SETUP}
    L0.stock.ammo = 3;
    const need = needsOf(L0).find((x) => x[0] === 'ammo');
    return { held: ammoHeld(L0, 'ammo'), need: need ? need[1] : 0, guards: guards().length, rival: ammoHeld(L1, 'ammo'), rivalKeep: L1.keep && L1.keep.ammo };
  `);
  check(`your Command Base holds no Ammo for its ${r.guards} guards and asks for none while they are loaded`, r.held === 0 && r.need <= 0 && r.guards > 0, r);
  check('the rival\'s Command Base keeps 10 for its guards (its Keep Ammo here)', r.rival === 10 && r.rivalKeep === 10, r);
}

// ---- 2 and 3. A Depot's supply order takes the Command Base's Ammo, unless Keep Ammo here holds it.
for (const keep of [0, 10]) {
  const r = run(mk(), `
    ${SETUP}
    const d = far('depot', 9);
    for (const g in L0.stock) if (g !== 'cement') L0.stock[g] = 0;
    L0.stock.ammo = 10;
    if (${keep}) applyOrder(0, 'keep', [L0.id, 'ammo', ${keep}]);
    applyOrder(0, 'keep', [d.id, 'ammo', 10]);
    for (let k = 0; k < 30 * 60; k++) { if (k % 30 === 0) charged(); simStep(SIM_STEP); }
    return { base: L0.stock.ammo || 0, depot: d.stock.ammo || 0, held: ammoHeld(L0, 'ammo') };
  `);
  if (!keep) check(`with none kept, a Depot's supply order of 10 Ammo takes the Command Base's (${r.base} left, the Depot ${r.depot})`, r.depot === 10 && r.base === 0, r);
  else check(`with Keep Ammo here at 10, the Command Base keeps its 10 (${r.base}) and the Depot gets none (${r.depot})`, r.base === 10 && r.depot === 0 && r.held === 10, r);
}

// ---- 3b. Keep Ammo here fills from other storage.
{
  const r = run(mk(), `
    ${SETUP}
    const d = far('depot', 9);
    L0.stock.ammo = 0; d.stock.ammo = 20;
    applyOrder(0, 'keep', [L0.id, 'ammo', 15]);
    let at = -1;
    for (let k = 0; k < 30 * 120 && at < 0; k++) { if (k % 30 === 0) charged(); simStep(SIM_STEP); if ((L0.stock.ammo || 0) >= 15) at = S.time; }
    return { at, base: L0.stock.ammo || 0, depot: d.stock.ammo || 0 };
  `);
  check(`Keep Ammo here at 15: Haulers bring it from a Depot (in ${r.at >= 0 ? r.at.toFixed(0) + ' s' : 'never'})`, r.at >= 0 && r.at < 90, r);
}

// ---- 4. Guards run dry with none at the Command Base: Ammo comes first, and they reload.
{
  const r = run(mk(), `
    ${SETUP}
    const d = far('depot', 9), sm = far('smelter', 6);
    for (const g in L0.stock) if (g !== 'cement') L0.stock[g] = 0;
    d.stock.ammo = 20; d.stock.ore = 40;
    applyOrder(0, 'keep', [far('depot', 12).id, 'ammo', 10]); // (a supply order that wants Ammo too)
    const gs = guards();
    for (const u of gs) { u.ammo = 0; u.ammoCr = 0; }
    const short0 = guardsShort(L0), want0 = landerAmmoWant(L0);
    let first = null, at = -1;
    for (let k = 0; k < 30 * 90 && at < 0; k++) {
      if (k % 30 === 0) charged();
      simStep(SIM_STEP);
      for (const v of S.bots) if (!first && v.owner === 0 && v.task && v.task.type === 'haul') first = getE(v.task.dst).type + ':' + v.task.good;
      if (gs.every((u) => (u.ammo || 0) > 0)) at = S.time;
    }
    return { guards: gs.length, short0, want0, first, at, short1: guardsShort(L0) };
  `);
  check(`${r.guards} guards out of Ammo with none at the Command Base: it asks for ${r.want0}, urgently`, r.short0 && r.want0 === Math.min(10, 2 * r.guards), r);
  check(`  the first Hauler trip brings it Ammo (${r.first}), and every guard has reloaded (in ${r.at >= 0 ? r.at.toFixed(0) + ' s' : 'never'})`, r.first === 'lander:ammo' && r.at >= 0 && r.at < 60 && !r.short1, r);
}

// ---- 5. An old save: a Command Base with no order holds none; the rival's comes back to 10 when it next thinks.
{
  const r = run(mk(), `
    ${SETUP}
    const save = JSON.parse(serializeGame());
    for (const b of save.buildings || []) if (b.type === 'lander') delete b.keep;
    deserializeGame(JSON.stringify(save));
    const A = getE(S.players[0].lander), B = getE(S.players[1].lander);
    const before = [ammoHeld(A, 'ammo'), ammoHeld(B, 'ammo')];
    S.players[1].aiT = 0;
    for (let k = 0; k < 30 * 20; k++) simStep(SIM_STEP);
    return { before, after: [ammoHeld(A, 'ammo'), ammoHeld(B, 'ammo')], found: (save.buildings || []).length };
  `);
  check(`an old save loads: your Command Base holds ${r.before && r.before[0]}, the rival's ${r.before && r.before[1]} until it next thinks, then ${r.after && r.after[1]}`, r.found > 0 && r.before[0] === 0 && r.before[1] === 0 && r.after[0] === 0 && r.after[1] === 10, r);
}

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);

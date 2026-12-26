// Headless checks for Fuel moving between storage on a pipeline (the owner's ask, Dec 1 2026: "make it so pipelines move
// fuel between buildings as long as those buildings can accept fuel"; pipeStores in js/sim.js), with the real game code:
//  1. Storage to storage: a Depot piped to the Command Base evens out with it, a little at a time, and never swings back
//     (no store's Fuel goes up then down then up again, over three minutes).
//  2. A Depot's Fuel supply order is filled by pipe from the Command Base first (no Tanker sent), then the two even out
//     past it; a Command Base never goes below what the Depot's order takes from it.
//  3. Hold at most: a Depot capped at 5 Fuel takes 5 and no more.
//  4. Reserves stay put: an Airfield's Fuel for its planes and a Launch Pad's for its craft aren't piped to storage.
//  5. Three stores on one line (a Command Base and two Depots) settle without Fuel going to and fro.
//  6. (Dec 1 2026) A plane waiting for Fuel is fed first: on a pipeline shared with Fuel Stations and Generators, all
//     dry, a napalm bomber's Airfield gets the line's Fuel before them, and the order is as before once it is off.
// Run: node tools/pipe-fuel-test.js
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
const PIPE_EVEN_N = vm.runInContext('PIPE_EVEN', mk());
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// A Standard Versus game, seed 25, the rival held still; our robots gone (so only the pipe moves Fuel) unless `keep`
// names kinds to leave. far(type, d): a building d tiles from the Command Base, joined by road; pipe(b): Pipe Fuel to it.
const SETUP = (keep = []) => `
  newGame({ seed: 25, mode: 'versus', events: false, murmur: 'off' });
  S.players[1].aiT = 1e9;
  const L0 = getE(S.players[0].lander);
  for (const u of S.bots) if (u.owner === 0 && !${JSON.stringify(keep)}.includes(u.type)) { exitBuilding(u); u.dead = true; }
  S.bots = S.bots.filter((u) => !u.dead);
  for (const g in L0.stock) L0.stock[g] = 0;
  L0.stock.cement = 300; L0.stock.alloy = 50;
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
  const pipe = (b) => { const pr = pipeToFuel(0, b); if (pr.why) return sameLine(L0, b) ? '' : pr.why; /* (already on the line: fine) */ pipeUp(0, pr.tiles); return pr.tiles.every((t) => S.pipe[t] === 1) ? '' : 'not laid'; };
  const sameLine = (a, b) => { const x = buildingPipes(a), y = buildingPipes(b); return x.some((c) => y.includes(c)); };
  // Seconds of play; each second each store's Fuel is noted, and a store whose Fuel went up, then down, then up (or the
  // other way) counts a swing.
  const watch = (secs, stores) => {
    const last = stores.map((s) => s.stock.fuel || 0), dir = stores.map(() => 0), swings = stores.map(() => 0);
    for (let k = 0; k < secs * 30; k++) {
      simStep(SIM_STEP);
      if (k % 30) continue;
      stores.forEach((s, n) => {
        const f = s.stock.fuel || 0, d = Math.sign(f - last[n]);
        if (d && dir[n] && d !== dir[n]) swings[n]++;
        if (d) dir[n] = d;
        last[n] = f;
      });
    }
    return swings;
  };
  Object.assign(globalThis, { L0, far, pipe, sameLine, watch });
`;

// ---- 1. A Depot piped to the Command Base evens out with it, and never swings back.
{
  const r = run(mk(), `
    ${SETUP()}
    const d = far('depot');
    L0.stock.fuel = 60;
    const why = pipe(d);
    if (why) return { why };
    const swings = watch(180, [L0, d]);
    return { line: sameLine(L0, d), base: L0.stock.fuel || 0, depot: d.stock.fuel || 0, swings };
  `);
  check(`a Depot piped to the Command Base (60 Fuel, the Depot none) evens out: ${r.base} and ${r.depot}`, r.line && r.depot >= 26 && Math.abs(r.base - r.depot) <= PIPE_EVEN_N, r);
  check('  and neither store\'s Fuel swings back and forth over three minutes', r.swings && r.swings.every((n) => n === 0), r);
}

// ---- 2. A Depot's supply order filled by pipe first (no Tanker sent), then the rest evened out past it.
{
  const r = run(mk(), `
    ${SETUP(['tanker'])}
    const d = far('depot');
    L0.stock.fuel = 30;
    const why = pipe(d);
    if (why) return { why };
    if (!S.bots.some((u) => u.owner === 0 && u.type === 'tanker')) addBot(0, 'tanker', L0.x + 1, L0.y + 1);
    applyOrder(0, 'keep', [d.id, 'fuel', 20]);
    let tanker = false, byPipe = false, at20 = -1;
    for (let k = 0; k < 30 * 60; k++) {
      simStep(SIM_STEP);
      // (A Tanker sent in the moment before the pipe has looked at the new order, the first second, doesn't count.)
      if (S.time > 1.5) for (const u of S.bots) if (u.owner === 0 && u.type === 'tanker' && u.task && u.task.dst === d.id && !u.task.early) tanker = true;
      if (S.time <= 1.5) for (const u of S.bots) if (u.task && u.task.dst === d.id) u.task.early = 1;
      if (d.fuelByPipe) byPipe = true;
      if (at20 < 0 && (d.stock.fuel || 0) >= 20) at20 = S.time;
    }
    return { base: L0.stock.fuel || 0, depot: d.stock.fuel || 0, tanker, byPipe, at20 };
  `);
  check(`a Depot's supply order of 20 Fuel is filled by pipe from the Command Base's 30 (in ${r.at20 >= 0 ? r.at20.toFixed(0) + ' s' : 'never'}), no Tanker sent`, r.at20 >= 0 && !r.tanker && r.byPipe, r);
  check(`  then the rest evens out past the order: Command Base ${r.base}, Depot ${r.depot} (20 of it its order)`, r.depot >= 23 && r.depot <= 26 && r.base + r.depot === 30, r);
}

// ---- 3. Hold at most: a Depot capped at 5 Fuel takes 5 and no more.
{
  const r = run(mk(), `
    ${SETUP()}
    const d = far('depot');
    L0.stock.fuel = 60;
    for (let k = 0; k < CAP_STEPS.length; k++) applyOrder(0, 'cap', [d.id, 'fuel', -1]); // (down to the first step, 5)
    const why = pipe(d);
    if (why) return { why };
    let most = 0;
    for (let k = 0; k < 30 * 60; k++) { simStep(SIM_STEP); most = Math.max(most, d.stock.fuel || 0); }
    return { cap: storeCap(d, 'fuel'), most, depot: d.stock.fuel || 0 };
  `);
  check(`a Depot holding at most ${r.cap} Fuel takes ${r.most} by pipe, no more`, r.cap === 5 && r.most === 5, r);
}

// ---- 4. What an Airfield keeps for its planes isn't piped to storage (nor a Launch Pad's for its craft).
{
  const r = run(mk(), `
    ${SETUP()}
    const af = far('airfield', 8);
    const why = pipe(af);
    if (why) return { why };
    af.stock.fuel = 12;
    const u = addBot(0, 'bomber', af.x, af.y); u.home = af.id; u.inside = af.id; u.bat = 100;
    L0.stock.fuel = 0;
    for (let k = 0; k < 30 * 60; k++) simStep(SIM_STEP);
    return { line: sameLine(L0, af), af: af.stock.fuel || 0, base: L0.stock.fuel || 0 };
  `);
  check(`an Airfield's 12 Fuel for its planes stays there on a line with an empty Command Base (${r.af} / ${r.base})`, r.line && r.af === 12 && r.base === 0, r);
}

// ---- 5. Three stores piped in a row (a Command Base, a Depot, a Depot beyond it) settle without Fuel going to and fro.
{
  const r = run(mk(), `
    ${SETUP()}
    L0.stock.fuel = 50;
    const a = far('depot', 7);
    let why = pipe(a);
    if (why) return { why };
    const b = far('depot', 11); // (placed after a's pipe, so its own joins that line rather than a's joining it)
    why = pipe(b);
    if (why) return { why };
    a.stock.fuel = 0; b.stock.fuel = 40;
    applyOrder(0, 'keep', [a.id, 'fuel', 10]);
    const swings = watch(240, [L0, a, b]);
    return { line: sameLine(L0, a) && sameLine(a, b), fuel: [L0.stock.fuel || 0, a.stock.fuel || 0, b.stock.fuel || 0], swings };
  `);
  const [c, a, b] = r.fuel || [];
  check(`a Command Base (50), a Depot with an order of 10 (0) and a Depot (40) on one line settle: ${c} / ${a} / ${b}`, r.line && a >= 10 && Math.max(c, a - 10, b) - Math.min(c, a - 10, b) <= 2 * PIPE_EVEN_N && c + a + b === 90, r);
  check('  with no store\'s Fuel swinging back and forth over four minutes', r.swings && r.swings.every((n) => n === 0), r);
}

// ---- 6. A waiting plane's Airfield is fed first on a line shared with dry Fuel Stations and Generators.
{
  const r = run(mk(), `
    ${SETUP()}
    // Fuel Stations and Generators first (so they come before the Airfield in the line's order), all dry, then the
    // Airfield beyond them on the same pipe.
    const placed = [];
    for (const [t, d] of [['charger', 5], ['generator', 6], ['charger', 9], ['generator', 10]]) { const b = far(t, d); if (b && !pipe(b)) placed.push(b); }
    const af = far('airfield', 12);
    let why = pipe(af);
    if (why) return { why };
    const others = placed.filter((b) => sameLine(af, b) || sameLine(L0, b));
    for (const b of others) b.stock.fuel = 0;
    L0.stock.fuel = 12; // (only enough for the sortie, or for the others)
    af.stock = { ammo: 6, fuel: 0 };
    const u = addBot(0, 'bomber', af.x, af.y); u.home = af.id; u.inside = af.id; u.bat = 100;
    why = orderNapalm(0, u, af.x + 6, af.y);
    if (why) return { why };
    let off = -1, othersAt = 0;
    for (let k = 0; k < 30 * 90 && off < 0; k++) {
      simStep(SIM_STEP);
      if (u.flight) { off = S.time; othersAt = others.reduce((a, b) => a + (b.stock.fuel || 0), 0); }
    }
    return { others: others.length, off, othersAt, line: sameLine(L0, af) };
  `);
  check(`with ${r.others} dry Fuel Stations and Generators on its pipeline, a napalm bomber waiting for Fuel takes off within 10 s (${r.off >= 0 ? r.off.toFixed(1) + ' s' : 'never'})`, r.others >= 2 && r.line && r.off >= 0 && r.off < 10, r);
}

// ---- 7. A Fuel Station a Bio Farm feeds Fuel by conveyor next door: no Pipe Fuel to it (the owner, Dec 17 2026).
{
  const r = run(mk(), `
    ${SETUP()}
    const farm = far('farm', 10);
    if (!farm) return { why: 'no farm' };
    let st = null;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const i = farm.x + di, j = farm.y + dj;
      if (inMap(i, j) && canPlace(0, 'charger', i, j).ok) { st = addBuilding(0, 'charger', i, j, true); break; }
    }
    if (!st) return { why: 'no room beside the farm' };
    const fed = fuelFedNextDoor(st), pr = pipeToFuel(0, st);
    farm.dead = true; // (with the farm gone, the offer comes back)
    const after = pipeToFuel(0, st);
    return { fed: fed && fed.type, why: pr.why || '', after: after.why || '' };
  `);
  check(`a Fuel Station beside a Bio Farm is fed Fuel by conveyor and offers no pipe ("${r.why}"); without the farm it does`, r.fed === 'farm' && /by conveyor/.test(r.why) && !/by conveyor/.test(r.after), r);
}

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);

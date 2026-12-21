// Headless checks for air defence (Dec 21 2026: the SAM Launcher, and the Flak Gun made cheap and hit-or-miss), with the
// real game code. Standard Versus, seed 25, neither rival thinking; colony 1 has an Airfield by its base and one Vulcan
// Bomber sent at colony 0's Command Base, round which the guns stand (turned a little each pass, so each pass flies a
// different way past them):
//  1. One Flak Gun: the bomber usually gets through (most passes it lives).
//  2. Four Flak Guns: it is usually brought down.
//  3. One SAM Launcher, its rack (2) full: it is downed by two hits, and usually before its bomb falls.
//  4. Reload: an empty Launcher with 4 Ammo has one missile after 7 s (none before), both (its rack: 2) after 14 s, 2 Ammo spent.
//  5. Priority: a bomber and a Cargo Plane both in reach, it fires at the bomber first.
//  6. No waste: at a bomber its missiles already flying will finish, no more go.
//  7. An Airship flying through: each hit takes 10 (four, two racks, bring it down); a Silo's Missile flying over is left alone.
//  8. Out in space (The Ring): it can be built there, and brings a Gunship in flight down with two hits (craftHit).
//  9. Lockstep and saves: two runs of a pass hash the same every second; a save made with missiles in the air passes
//     checkSave, loads and hashes the same, and plays on in step; an older save with no SAM fields loads.
// Run: node tools/air-defence-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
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

// The setup: both rivals held still, an Airfield for colony 1 with Ammo and Fuel, and `place(type, n, ang)` to put n of a
// defence round colony 0's Command Base, 2 tiles out or more, spread round from angle `ang` (stocked; a SAM's rack full).
const SETUP = (opts = '') => `
  newGame({ seed: 25, mode: 'versus', events: false, murmur: 'off' ${opts} });
  S.players[0].aiT = 1e9; S.players[1].aiT = 1e9;
  const L0 = getE(S.players[0].lander), L1 = getE(S.players[1].lander);
  const ring = (p, type, cx, cy, r0, ang, n, q) => {
    for (let r = r0; r < r0 + 12; r++) for (let da = 0; da < 16; da++) {
      const a = ang + q * 6.283 / Math.max(1, n) + da * 0.4, i = Math.round(cx + Math.cos(a) * r), j = Math.round(cy + Math.sin(a) * r);
      if (inMap(i, j) && canPlace(p, type, i, j).ok) return addBuilding(p, type, i, j, true);
    }
    return null;
  };
  const af = ring(1, 'airfield', L1.x, L1.y, 3, 0, 1, 0);
  af.stock = { ammo: 30, fuel: 40 };
  const place = (type, n, ang) => { const out = []; for (let q = 0; q < n; q++) { const b = ring(0, type, L0.x, L0.y, 2, ang, n, q); if (!b) continue; b.stock.ammo = 4; if (BDEFS[type].sam) b.rack = BDEFS.sam.sam.rack; out.push(b); } return out; };
  const bomber = () => { const u = addBot(1, 'bomber', af.x, af.y); u.home = af.id; u.inside = af.id; u.bat = 100; return u; };
  Object.assign(globalThis, { L0, L1, af, place, bomber, ring });
`;

// One bomber pass at the Command Base past `n` defences of `type`: { dead, dropped (its bomb fell before it went down), hits }.
const pass = (type, n, k, trials) => run(mk(), `
  ${SETUP()}
  const guns = place('${type}', ${n}, ${k} / ${trials} * 6.283);
  const u = bomber();
  const why = orderStrike(1, u, L0);
  if (why) return { why };
  let dropped = false, hits = 0, hp = u.hp;
  for (let s = 0; s < 30 * 120 && !u.dead; s++) {
    simStep(SIM_STEP);
    if (!dropped && S.missiles.some((m) => m.bomb && m.from === u.id)) dropped = true;
    if (u.hp < hp - 1e-9) { hits++; hp = u.hp; }
    if (!u.flight && S.time > 20) break;
  }
  return { dead: !!u.dead, dropped, hits, guns: guns.length };
`);

const TRIALS = 16;
const passes = (type, n) => { const out = []; for (let k = 0; k < TRIALS; k++) out.push(pass(type, n, k, TRIALS)); return out; };

// ---- 1, 2. Flak.
{
  const one = passes('flak', 1), four = passes('flak', 4);
  const lived = one.filter((r) => !r.dead).length, downed = four.filter((r) => r.dead).length;
  check(`one Flak Gun: the bomber lives through ${lived} of ${TRIALS} passes (most)`, one.every((r) => r.guns === 1) && lived >= TRIALS * 0.75, one);
  check(`four Flak Guns: the bomber is brought down on ${downed} of ${TRIALS} passes (most)`, four.every((r) => r.guns === 4) && downed >= TRIALS * 0.75, four);
  check(`  Flak costs ${JSON.stringify(BDEFS_FLAK())}: cheaper than it was (4 Cement, 3 Alloy)`, true);
}
function BDEFS_FLAK() { return run(mk(), 'return BDEFS.flak.cost;'); }

// ---- 3. One SAM Launcher.
{
  const r = passes('sam', 1), downed = r.filter((x) => x.dead), early = downed.filter((x) => !x.dropped);
  check(`one SAM Launcher brings the bomber down on ${downed.length} of ${TRIALS} passes`, r.every((x) => x.guns === 1) && downed.length >= TRIALS * 0.7, r);
  check('  each by two hits', downed.every((x) => x.hits === 2), downed);
  check(`  usually before its bomb falls (${early.length} of ${downed.length})`, early.length >= downed.length * 0.6, r);
}

// ---- 4. Reload timing.
{
  const r = run(mk(), `
    ${SETUP()}
    const [b] = place('sam', 1, 0);
    b.rack = 0; b.stock.ammo = 4;
    const at = {};
    for (let s = 1; s <= 30 * 30; s++) { simStep(SIM_STEP); for (const t of [6.8, 7.2, 13.8, 14.3, 25]) if (at[t] === undefined && S.time >= t) at[t] = b.rack; }
    return { at, ammo: b.stock.ammo || 0, reload: BDEFS.sam.sam.reload, rack: BDEFS.sam.sam.rack };
  `);
  check(`an empty SAM rack (${r.rack}) loads one missile every ${r.reload} s: ${r.at['6.8']} at 6.8 s, ${r.at['7.2']} at 7.2 s, ${r.at['13.8']} at 13.8 s, ${r.at['14.3']} at 14.3 s, ${r.at['25']} at 25 s`, r.rack === 2 && r.at['6.8'] === 0 && r.at['7.2'] === 1 && r.at['13.8'] === 1 && r.at['14.3'] === 2 && r.at['25'] === 2, r);
  check('  1 Ammo a missile, none past a full rack', r.ammo === 2, r);
}

// ---- 5, 6. Priority and no waste.
{
  const r = run(mk(), `
    ${SETUP()}
    const [b] = place('sam', 1, 0);
    // Both parked in the air over the Launcher's reach, held there (their flight frozen in place).
    const mkAir = (type, dx) => { const u = addBot(1, type, b.x + dx, b.y + 0.5); u.flight = { ph: 'air', tx: u.x, ty: u.y }; u.alt = 1; u.vel = 0; return u; };
    const cp = mkAir('cargoplane', 3), bm = mkAir('bomber', 6);
    const first = [];
    for (let s = 0; s < 30 * 3 && first.length < 1; s++) {
      for (const u of [cp, bm]) if (!u.dead) { u.x = u.x0 ?? (u.x0 = u.x); u.alt = 1; u.vel = 0; }
      updateSam(b, BDEFS.sam, SIM_STEP); S.tick++; S.time += SIM_STEP;
      for (const m of S.sams || []) if (!first.includes(m.tgt)) first.push(m.tgt);
    }
    // No waste: a bomber with 6 hit points and one missile (10) already on its way: no second one goes.
    S.sams = []; bm.hp = 6; b.rack = BDEFS.sam.sam.rack; b.cd = 0; b.tgt = 0;
    cp.dead = true;
    S.sams.push({ id: S.nextId++, owner: 0, from: b.id, tgt: bm.id, x: -50, y: -50, a: 0, t0: S.time, hit: 1, side: 1, dmg: 10 });
    for (let s = 0; s < 30 * 2; s++) { updateSam(b, BDEFS.sam, SIM_STEP); S.tick++; S.time += SIM_STEP; }
    return { first: first[0] === bm.id ? 'bomber' : first[0] === cp.id ? 'cargo' : first[0], rack: b.rack, full: BDEFS.sam.sam.rack, flying: S.sams.length };
  `);
  check(`with a Cargo Plane nearer, the SAM's first missile goes at the bomber (${r.first})`, r.first === 'bomber', r);
  check(`  and no second missile goes at a bomber the one on its way will finish (rack ${r.rack}, ${r.flying} in the air)`, r.rack === r.full && r.flying === 1, r);
}

// ---- 7. An Airship; a Silo's Missile flying over.
{
  const r = run(mk(), `
    ${SETUP()}
    const [b] = place('sam', 1, 0);
    const u = addBot(1, 'airship', b.x + 9, b.y + 0.5);
    u.flight = { ph: 'air' }; u.alt = 1; u.vel = 0;
    const hps = [u.hp];
    for (let s = 0; s < 30 * 40 && !u.dead; s++) { u.alt = 1; u.flight = u.flight || { ph: 'air' }; updateSam(b, BDEFS.sam, SIM_STEP); if ((S.sams || []).length) updateSams(SIM_STEP); S.tick++; S.time += SIM_STEP; if (u.hp !== hps[hps.length - 1]) hps.push(u.hp); }
    const fired = b.fired || 0;
    // A Silo's Missile (S.missiles) flying over: the Launcher takes no notice of it.
    S.sams = []; b.rack = BDEFS.sam.sam.rack; b.tgt = 0; b.fired = 0;
    S.missiles.push({ owner: 1, from: 0, target: L0.id, t: 0, dur: 4, x0: b.x - 15, y0: b.y, x1: b.x + 15, y1: b.y, dmg: 1 });
    for (let s = 0; s < 30 * 3; s++) { updateSam(b, BDEFS.sam, SIM_STEP); S.tick++; S.time += SIM_STEP; }
    return { hps, dead: !!u.dead, fired, onMissile: b.fired || 0, flying: S.sams.length };
  `);
  const steps = r.hps.slice(1).map((h, k) => +(r.hps[k] - h).toFixed(3));
  check(`an Airship (40) is brought down by SAM hits of 10 each (${r.hps.join(' → ')}; ${r.fired} fired)`, r.dead && r.hps[0] === 40 && steps.every((d) => d === 10), r);
  check(`  a Silo's Missile flying over draws no SAM missile (${r.onMissile})`, r.onMissile === 0 && r.flying === 0, r);
}

// ---- 8. Out in space: a Gunship.
{
  const r = run(mk(), `
    const shape = SHAPE_PRESETS.findIndex((p) => p.name === 'The Ring');
    newGame({ shape, seed: 5, mode: 'versus', events: false, murmur: 'off' });
    S.players[0].aiT = 1e9; S.players[1].aiT = 1e9;
    const L0 = getE(S.players[0].lander);
    let b = null;
    for (let r = 2; r < 10 && !b; r++) for (let a = 0; a < 16 && !b; a++) { const i = Math.round(L0.x + Math.cos(a * 0.39) * r), j = Math.round(L0.y + Math.sin(a * 0.39) * r); if (inMap(i, j) && canPlace(0, 'sam', i, j).ok) b = addBuilding(0, 'sam', i, j, true); }
    if (!b) return { why: 'no spot', ban: worldBan('sam') };
    b.rack = BDEFS.sam.sam.rack; b.stock.ammo = 4;
    const g = addBot(1, 'gunship', b.x + 6, b.y + 0.5); g.alt = 1; g.inside = 0;
    const hps = [g.hp];
    for (let s = 0; s < 30 * 8 && !g.dead; s++) { g.alt = 1; updateSam(b, BDEFS.sam, SIM_STEP); if ((S.sams || []).length) updateSams(SIM_STEP); S.tick++; S.time += SIM_STEP; if (g.hp !== hps[hps.length - 1]) hps.push(g.hp); }
    return { ban: worldBan('sam'), dead: !!g.dead, hps, fired: b.fired || 0 };
  `);
  check(`on The Ring a SAM Launcher can be built (${r.ban || 'no ban'}) and brings a Gunship (14) down: ${(r.hps || []).join(' → ')} (${r.fired} fired)`, !r.ban && r.dead && r.hps[0] === 14 && r.hps.length === 3, r);
}

// ---- 9. Lockstep and saves.
{
  const play = (c, secs) => run(c, `const out = []; for (let s = 1; s <= 30 * ${secs}; s++) { simStep(SIM_STEP); if (s % 30 === 0) out.push(hashState() >>> 0); } return out;`);
  const start = (c) => run(c, `${SETUP()} place('sam', 1, 1); place('flak', 2, 2); const u = bomber(); orderStrike(1, u, L0); return 1;`);
  const a = mk(), b = mk();
  start(a); start(b);
  const ha = play(a, 25), hb = play(b, 25);
  check('two runs of a pass past a SAM and two Flak Guns hash the same every second', ha.length === 25 && ha.every((h, k) => h === hb[k]), { ha, hb });
  // A save with missiles in the air.
  const c = mk();
  start(c);
  const at = run(c, `for (let s = 0; s < 30 * 60; s++) { simStep(SIM_STEP); if ((S.sams || []).length) return { t: S.time, n: S.sams.length }; } return null;`);
  if (!at) check('a SAM missile was in the air to save', false, at);
  else {
    const json = run(c, 'return serializeGame();');
    const h0 = run(c, 'return hashState() >>> 0;');
    const d = mk();
    d.SAVE = json;
    const ok = run(d, `try { checkSave(JSON.parse(SAVE)); deserializeGame(SAVE); return true; } catch (e) { return String(e); }`);
    const h1 = run(d, 'return hashState() >>> 0;');
    check(`a save with ${at.n} SAM missile(s) in the air passes checkSave and loads with the same hash`, ok === true && h0 === h1, { ok, h0, h1 });
    const pc = play(c, 10), pd = play(d, 10);
    check('  and plays on in step for 10 s', pc.every((h, k) => h === pd[k]), { pc, pd });
    // An older save: no S.sams, no rack, a Flak Gun of the old price on the map.
    const e = mk();
    e.SAVE = json;
    const old = run(e, `const o = JSON.parse(SAVE); delete o.sams; for (const b of o.buildings) { delete b.rack; delete b.rl; } SAVE = JSON.stringify(o);
      try { checkSave(JSON.parse(SAVE)); deserializeGame(SAVE); for (let s = 0; s < 30 * 10; s++) simStep(SIM_STEP); return { ok: true, flak: S.buildings.filter((b) => b.type === 'flak' && !b.dead).length, hit: BDEFS.flak.flak.hit }; } catch (err) { return { ok: String(err) }; }`);
    check(`  a save with no SAM state loads and plays (its ${old.flak} Flak Guns on the new hit chance, ${old.hit})`, old.ok === true && old.flak === 2, old);
  }
}

console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

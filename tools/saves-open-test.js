// Saved games that would not open (the owner, Dec 23 2026: "Unsupported save"). The check a save goes through on its way in
// (checkSave, js/world.js) refused eight states the game itself gets into, so a game saved then was lost. With the real game
// code, each is reached the way play reaches it, saved, loaded, and must play on exactly as the original (the same hash):
//  1. A full Leech on its way home: its task is called 'carry' (murmurCarry), as a Troop Carrier rider's is, and has no ride in
//     it. (Refused from Dec 1 2026.) The check on real riders stays as strict as it was.
//  2. A Grader sent so far from its Fuel Station that the way back takes more than a full charge.
//  3. The same warbots told again and again to board a Troop Carrier while they walk to it: once each on its list.
//  4. A commander told to take and keep more than five territories.
//  5. A Harass commander sending more than 40 robots as one pack.
//  6. A Murmur nest whose tunnels an Atmosphere Engine has withered, at nightfall.
//  7. Terraforming on ground of level 5 and 6, on Sky islands, and Flatten taking a lone pillar there down more than four
//     levels in one job.
//  8. A cave under a big map that reaches more than 60 tiles from its middle (that whole game could not be opened, ever).
//  9. (Dec 26 2026) A damaged save: a flag's first target (rally.first, a gun a rival's band breaks first) is a robot. It opened
//     and stopped at its first step.
//  Saves already made in those states open too.
// Run: node tools/saves-open-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'caves', 'hubs', 'deep', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => { const c = { console, sfx: () => {} }; vm.createContext(c); vm.runInContext(source, c); return c; };
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })() ?? null)`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

const load = (save, more) => run(mk(), `try { deserializeGame(${JSON.stringify(save)}); } catch (e) { return { err: e.message }; } ${more || 'return { ok: true };'}`);
/** Save the game in context c, play it and the loaded save `n` steps on: do they agree? */
const same = (c, n = 200) => {
  const save = run(c, 'return serializeGame();'), h = run(c, `for (let k = 0; k < ${n}; k++) simStep(SIM_STEP); return hashState();`), b = load(save, `for (let k = 0; k < ${n}; k++) simStep(SIM_STEP); return { h: hashState() };`);
  return { ok: b.h === h, err: b.err };
};

// ---- 1. A Leech latched on to a Generator of player 0's, 12 tiles from its nest, all but full.
const c = mk();
const a = run(c, `
  newGame({ seed: 7, mode: 'versus', difficulty: 'normal', style: 'balanced', size: 2, rough: 0, rich: 3, players: 2, events: false, murmur: 'active', humans: [0] }, 0);
  for (const P of S.players) P.aiT = 1e9;
  const nest = S.buildings.find((b) => !b.dead && b.type === 'nest'); if (!nest) return { why: 'no nest' };
  const near = (x, y, r) => { let b = null, bd = 1e9; for (let j = 2; j < S.H - 2; j++) for (let i = 2; i < S.W - 2; i++) { const d = dist2(i, j, x, y); if (d >= r * r && d < bd && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && !S.res[tIdx(i, j)] && S.zone[tIdx(i, j)] === S.zone[tIdx(nest.x, nest.y)]) { bd = d; b = { i, j }; } } return b; };
  const g = near(nest.x, nest.y, 12), gen = addBuilding(0, 'generator', g.i, g.j, true);
  const pl = { id: 1, rx: gen.x, ry: gen.y, tx: gen.x, ty: gen.y, cut: [] }, cut = [1, gen.id, gen.x, gen.y, 0];
  const u = murmurSpawnForm('leech', nest, nest, pl); u.x = gen.x + 1.5; u.y = gen.y + 0.5; u.charge = 0.999;
  murmurFeed(u, u.task, 0.1, pl, cut);
  const born = nest.born, save = serializeGame(), task = { ...u.task }; for (let k = 0; k < 900; k++) simStep(SIM_STEP);
  return { task, save, h: hashState(), id: u.id, home: !getE(u.id) || getE(u.id).dead, grew: born - nest.born };`);
check('a full Leech turns for home on a task with no ride in it', !!a.task && a.task.type === 'carry' && a.task.ride === undefined, a.why || a.task);
const b = load(a.save, `for (let k = 0; k < 900; k++) simStep(SIM_STEP); return { h: hashState() };`);
check('a game saved then opens again, and plays on exactly as the original', b.h === a.h, { a: a.h, b });
check('the Leech gets home, and its nest grows sooner for it', a.home && a.grew > 0, { home: a.home, grew: a.grew });

// The check on a Troop Carrier's rider stays as strict as it was.
const change = (f) => { const o = JSON.parse(a.save); f(o, o.bots.find((u) => u.id === a.id), o.bots.find((u) => u.owner === 0 && u.type === 'worker')); return JSON.stringify(o); };
const ok = load(change((o, l, w) => { w.task = null; })), W = (task) => load(change((o, l, w) => { w.task = task; })).err, L = (task) => load(change((o, l) => { l.task = task; })).err;
check('a rider with no ride, a ride that is no number, or something odd to go back to: refused', ok.ok && [W({ type: 'carry' }), W({ type: 'carry', night: 1 }), W({ type: 'carry', ride: 'x', keep: null }), W({ type: 'carry', ride: 5, keep: 3 })].every((e) => e === 'Unsupported save') && !W({ type: 'carry', ride: 5, keep: null }), [ok, W({ type: 'carry' }), W({ type: 'carry', ride: 5, keep: null })]);
check('a Leech with a ride: refused', [L({ type: 'carry', ride: 5 }), L({ type: 'carry', night: 1, keep: { type: 'hold' } })].every((e) => e === 'Unsupported save') && !L({ type: 'carry', night: 1 }), L({ type: 'carry', ride: 5 }));

const NEAR = `const near = (x, y, ok) => { let b = null, bd = 1e9; for (let j = 2; j < S.H - 2; j++) for (let i = 2; i < S.W - 2; i++) { const t = tIdx(i, j), d = dist2(i, j, x, y); if (d < bd && walkable(t) && !S.bAt[t] && !S.res[t] && !S.ramp[t] && ok(i, j, t)) { bd = d; b = { i, j, t }; } } return b; };`;
const GAME = (o) => `newGame(${JSON.stringify({ seed: 11, mode: 'versus', difficulty: 'normal', style: 'balanced', size: 2, rough: 0, rich: 3, players: 2, events: false, murmur: 'off', humans: [0], ...o })}, 0); for (const P of S.players) P.aiT = 1e9; ${NEAR}`;
const set = (save, f) => { const o = JSON.parse(save); f(o); return JSON.stringify(o); };

// ---- 2. A Grader a long way from its (dry) Fuel Station
{
  const c = mk();
  const r = run(c, `${GAME({ size: 5 })}
    const L = getE(S.players[0].lander), f = near(L.x + 4, L.y, () => true), ch = addBuilding(0, 'charger', f.i, f.j, true); ch.energy = 0;
    for (const b of S.buildings) if (b.owner === 0 && b.stock) b.stock.fuel = 0;
    const s = near(L.x < S.W / 2 ? S.W - 6 : 5, L.y < S.H / 2 ? S.H - 12 : 12, (i, j, t) => S.owner[t] < 0), g = near(s.i + 4, s.j, (i, j, t) => S.zone[t] === S.zone[s.t]), u = addBot(0, 'grader', g.i, g.j);
    computeZones(); const put = tfPlace(0, 'trench', [s.t]);
    for (let k = 0; k < 400 && !(u.task && u.task.back != null); k++) simStep(SIM_STEP);
    return { put: put.placed, back: u.task && u.task.back, need: graderBack(u, getE(S.bAt[s.t])), id: u.id, save: serializeGame() };`);
  const old = load(set(r.save, (o) => { o.bots.find((u) => u.id === r.id).task.back = Math.ceil(r.need); }));
  check('a Grader sent so far that the way back takes more than a charge: the game opens again, and plays on the same', r.put && r.need > 100 && r.back === 100 && same(c).ok, { ...r, save: 0 });
  check('... and so does one saved before', !!old.ok, old);
}
// ---- 3. Called to a Troop Carrier again and again
{
  const c = mk();
  const r = run(c, `${GAME()}
    const L = getE(S.players[0].lander), f = near(L.x + 5, L.y, () => true), b = addBuilding(0, 'barracks', f.i, f.j, true); b.stock.fuel = 20; computeZones();
    const q = near(L.x - 3, L.y - 6, (i, j, t) => S.zone[t] === S.zone[f.t]), c = addBot(0, 'carrier', q.i, q.j); c.home = b.id; c.bat = 100;
    const g = near(q.i - 9, q.j - 9, (i, j, t) => S.zone[t] === S.zone[f.t]), ids = []; for (let k = 0; k < 8; k++) { const u = addBot(0, 'warbot', g.i, g.j); u.ammo = 5; ids.push(u.id); }
    for (let k = 0; k < 30; k++) simStep(SIM_STEP);
    let most = 0; for (let n = 0; n < 25; n++) { ORDERS.command(0, ids, { carrier: c.id }); for (let k = 0; k < 5; k++) simStep(SIM_STEP); most = Math.max(most, S.rides[0] ? S.rides[0].us.length : 0); }
    return { most, save: serializeGame(), on: S.rides.length };`);
  const old = load(set(r.save, (o) => { const R = o.rides[0]; while (R.us.length < 400) R.us.push(R.us[0]); }));
  check('eight warbots called to a Troop Carrier 25 times are eight on its list; the game opens again and plays on the same', r.most === 8 && r.on === 1 && same(c).ok, { ...r, save: 0 });
  check('... and so does one saved before, with them on it many times over', !!old.ok, old);
}
// ---- 4. A commander with more than five territories to keep
for (const n of [6, 10]) {
  const c = mk();
  const r = run(c, `${GAME({ shape: 0, seed: 5, rough: 1, victory: 'territories' })}
    const L = getE(S.players[0].lander), us = []; for (let k = 0; k < 4; k++) us.push(addBot(0, 'warbot', L.x + 2 + k, L.y + 3).id);
    const id = applyOrder(0, 'cmdSet', [0, us, 'terr', S.terr.m.slice(0, ${n}).map((m) => [m.x, m.y]), 0, 1]); for (let k = 0; k < 60; k++) simStep(SIM_STEP); const g = agById(id); return { n: g && g.ord.pts.length };`);
  check(`a commander told to take and keep ${n} territories: the game opens again and plays on the same`, r.n === n && same(c).ok, r);
}
// ---- 5. A Harass commander's whole band as one pack
{
  const c = mk();
  const r = run(c, `${GAME({ size: 1 })}
    const L = getE(S.players[0].lander), E = getE(S.players[1].lander), us = []; for (let k = 0; k < 45; k++) { const g = near(L.x + 3, L.y + 3, () => true), u = addBot(0, 'warbot', g.i, g.j); u.ammo = WARBOT_AMMO; u.bat = 100; us.push(u); }
    const m = near(E.x + 6, E.y, () => true); addBuilding(1, 'mine', m.i, m.j, true); computeZones();
    const id = applyOrder(0, 'cmdSet', [0, us.map((u) => u.id), 'harass', [[m.i, m.j]], 0, 1]), g = agById(id); if (!g) return { id };
    const prey = cmdPrey; cmdPrey = (g, team, from, but) => (team.length < 45 ? null : prey(g, team, from, but)); // (too well guarded for a pack: all of them)
    let most = 0; for (let k = 0; k < 2400 && most < 41; k++) { simStep(SIM_STEP); for (const p of g.ord.pk || []) most = Math.max(most, p.us.length); } cmdPrey = prey;
    return { most };`);
  check('a Harass commander with 45 robots out as one pack: the game opens again and plays on the same', r.most > 40 && same(c).ok, r);
}
// ---- 6. A nest with no tunnels left, at nightfall
{
  const c = mk();
  const r = run(c, `${GAME({ seed: 5, size: 1, rough: 1, murmur: 'active' })}
    for (let k = 0; k < 60; k++) simStep(SIM_STEP); const N = S.buildings.find((b) => !b.dead && b.type === 'nest'), s = near(N.x, N.y, (i, j) => dist2(i, j, N.x, N.y) >= 36), A = addBuilding(0, 'atmos', s.i, s.j, true);
    A.aeStage = 4; A.aeT = ATMOS.stages[3]; A.aeP = ATMOS.r[3]; atmosWither(A, Infinity); const k = S.mur.nests.indexOf(N.id) + 1; let left = 0; for (const v of S.tun) if (v === k) left++;
    murmurNightfall(2); return { left, id: N.id, br: N.br, goals: murmurGoals(N, 3).length, save: serializeGame() };`);
  const old = load(set(r.save, (o) => { o.buildings.find((b) => b.id === r.id).br = [{ h: -1, g: 500, k: 4 }]; }), 'for (let k = 0; k < 300; k++) simStep(SIM_STEP); return { ok: true };');
  check('a nest whose tunnels an Atmosphere Engine withered digs none at nightfall; the game opens again and plays on the same', r.left === 0 && r.goals > 0 && r.br.length === 0 && same(c).ok, { ...r, save: 0 });
  check('... and so does one saved before', !!old.ok, old);
}
// ---- 7. Terraforming on the high ground of Sky islands
{
  const SKY = run(mk(), `return SHAPE_PRESETS.findIndex((p) => p.name === 'Sky islands');`);
  const c = mk();
  const r = run(c, `${GAME({ size: 1, rough: 2, rich: 1, shape: SKY })}
    const L = getE(S.players[0].lander), high = [], out = []; for (let t = 0; t < S.elev.length; t++) if (S.terrain[t] === T_GROUND && S.elev[t] >= 5) high.push([dist2(t % S.W, (t / S.W) | 0, L.x, L.y), t]); high.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const tool of ['soil', 'bank', 'trench', 'teeth']) for (const [, t] of high) { const r = applyOrder(0, 'terraform', [tool, [t]]); if (r && r.placed) { out.push([tool, getE(S.bAt[t]).tf.to]); break; } }
    let top = 0; for (const e of S.elev) top = Math.max(top, e); return { out, top, high: TERRA.high };`);
  check('Terraform jobs on level 5 ground on Sky islands: the game opens again and plays on the same', r.out.length >= 3 && r.out.every((e) => e[1] >= 5) && r.top <= r.high && same(c).ok, r);
}
{
  const SKY = run(mk(), `return SHAPE_PRESETS.findIndex((p) => p.name === 'Sky islands');`);
  const c = mk();
  const r = run(c, `${GAME({ seed: 20, size: 1, rough: 2, rich: 1, shape: SKY })}
    const free = (t) => S.terrain[t] === T_GROUND && !S.res[t] && !S.bAt[t] && !S.ramp[t], low = (t) => free(t) && S.elev[t] <= 1;
    for (let t = 0; t < S.elev.length; t++) {
      if (!free(t) || S.elev[t] < 5 || !tfSides(t).every((u) => S.terrain[u] !== T_GROUND || S.elev[u] <= 1) || !tfSides(t).some(low)) continue;
      const v = tfSides(t).find(low), o = []; for (let u = 0; u < S.elev.length; u++) if (low(u) && S.zone[u] === S.zone[v] && !tfSides(t).includes(u)) o.push([dist2(u % S.W, (u / S.W) | 0, t % S.W, (t / S.W) | 0), u]);
      o.sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (!o.length) continue;
      addBuilding(0, 'outpost', o[0][1] % S.W, (o[0][1] / S.W) | 0, true); simStep(SIM_STEP); // (a foothold on the canyon floor)
      const r = applyOrder(0, 'terraform', ['flatten', [t], S.elev[v]]); return { r, from: S.elev[t], tf: r && r.placed ? getE(S.bAt[t]).tf : null };
    }
    return { why: 'no pillar' };`);
  check('... and so does Flatten on a lone pillar there, more than four levels in one job', !!r.tf && r.tf.n > 4 && same(c).ok, r);
}

// ---- 8. A very wide cave
{
  const c = mk();
  const r = run(c, `${GAME({ seed: 42, shape: 35, size: 4, biome: 'desert', biome2: 'polar', caves: true, victory: 'territories' })}
    return { ug: !!S.ug, far: S.ug ? Math.max(...S.ug.c.map((q) => q.r)) : 0, name: SHAPE_PRESETS[35].name, size: [S.W, S.H] };`);
  check('a cave that reaches more than 60 tiles: the game opens again and plays on the same', r.far > 60 && same(c, 60).ok, r);
}

// ---- 9. A flag whose first target is a robot
{
  const c = mk();
  const r = run(c, `${GAME({ players: 2 })}
    const L = getE(S.players[1].lander), E = getE(S.players[0].lander), r = { id: S.nextId++, owner: 1, x: E.x + 2.5, y: E.y + 1.5, first: E.id, sweep: 1 }; S.rallies.push(r);
    for (let k = 0; k < 4; k++) { const u = addBot(1, 'warbot', E.x + 1, E.y + 1); u.ammo = 6; u.task = { type: 'hold', rally: r.id, slot: k }; }
    return { base: E.id, bot: S.bots.find((u) => u.owner === 0).id, kind: S.bots.find((u) => u.owner === 0).type };`);
  const good = run(c, 'return serializeGame();'), bad = run(c, `S.rallies[S.rallies.length - 1].first = ${r.bot}; return serializeGame();`);
  const after = 'const f = S.rallies.map((r) => r.first || 0); for (let k = 0; k < 120; k++) simStep(SIM_STEP); return { ok: true, f };';
  let a, b; try { a = load(good, after); } catch (e) { a = { err: e.message }; } try { b = load(bad, after); } catch (e) { b = { err: e.message }; }
  check('a damaged save, a flag\'s first target a robot: it opens and plays on', b.ok && b.f.every((x) => x !== r.bot), b);
  check('... and a flag set at a building keeps it', a.ok && a.f.includes(r.base), a);
}

console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);

#!/usr/bin/env node
// Co-op scenarios over the lockstep, headless (js/scenarios.js): the host's start settings (as mpScenSettings and
// mpHostStart send them round, through JSON) carry the scenario, and every device makes its game from them with the
// lobby's own mpGameOpts (js/mpui.js). Two devices then play it, each its own seat (place 0 and place 1), through a
// stand-in for the relay, each giving its own orders (MP.order) as a player would. Partway, the second device reloads and
// takes the host's snapshot. Every whole second the fingerprints (hashState) must match, with no desyncs (MP.desyncs).
//  - Supply line: Home lays a road to the forward Depot and gives it supply orders (Ammo, Fuel); the Front puts up a
//    Minigun Nest. Goods must reach the front (S.scen.sent), and its rations hold. Then, the same tick on every device,
//    every goal is marked met: both devices see the win (winner 0, result 'won').
//  - Supply line, starved: the front's stores and Home's are emptied; both devices see the front fall (result 'lost',
//    why 'starved', the rival the winner) within the level's limit.
//  - Relief column: the Relief orders warbots at its Bot Foundry, the Holdfast a Pulse Turret; the first wave of the
//    Murmur comes at the Holdfast (not the Relief), and the Holdfast may not build a Bot Foundry (scenBan).
//  - Trade Post convoys: both start a trade route at their Terminal; runs are made (P.trade.sold), then every goal is
//    marked met and both see the win.
//  - Breaking the fortress: the rival's Walls and Gates stand round its base with its guns inside; the Battery puts up a
//    Missile Silo site.
//  - The Uplink race: the Uplinks victory is on with three Uplinks; the Signal puts up an Outpost site; the Uplinks are
//    held as land says (S.upHeld) on every device alike.
//  - Builder and guard: the Great Uplink win is on, and the Builder puts down the dish's site.
//  - Two fronts: four colonies, two rivals; each seat calls from the shared reserve (a call too soon after its last is
//    refused), and the reserve is the same on both devices.
//  - Holdout together: one colony run by both (S.crew, places 0 and 2); the Engineer may place a Quarry but not a
//    turret, the Warden a turret but not a Quarry (scenPlaceBan); the waves come.
//  - Argos landing: the Rim sends Fuel and the Mare Crystal by cargo hop (ORDERS.scenSend), one sent again too soon
//    (refused), one still in flight when device 2 reloads; they land with the partner (S.scen.tx), the map is split (no
//    Crystal in the Rim's south, no Ore or oil in the Mare's north), then every goal is marked met and both see the win.
//  - Argos landing, run dry: both Command Bases' Fuel is emptied; both devices see a base shut down (result 'lost', why
//    'starved', the rival the winner) within the level's limit.
//  - Pathfinder salvage: the Digger sends its Graders to the dig (ORDERS.scenDig), the Screen (no Graders) is refused,
//    and nothing may be built on the hull (scenBan); the Graders dig the first section (S.scen.dig[0].w goes down), the
//    device 2 reloading partway; the section is then forced nearly done the same tick on every device: it is dug out, its
//    crates lie beside it (S.loot) and its Graders move on to the next site; then every goal is marked met and both see the win.
//  - Pathfinder salvage, buried: the deadline (SCEN_DIG.by) set to a minute on every device; both see the dig buried
//    (result 'lost', why 'time', the rival the winner) just past it.
// Usage: node tools/coop-scenarios-test.js [supply|starve|relief|convoys|fortress|uplinks|builder|fronts|holdout|argos|argosdry|salvage|salvagedust]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
const files = ['util.js', 'defs.js', 'world.js', 'path.js', 'sim.js', 'ai.js', 'missions.js', 'orders.js', 'lockstep.js', 'scenarios.js'];
const grab = (src, head) => { const a = src.indexOf(head); if (a < 0) throw new Error('not found: ' + head); return src.slice(a, src.indexOf('\n}\n', a) + 3); };
const ui = read('ui.js'), mpui = read('mpui.js');
const lobby = ui.split('\n').find((l) => l.startsWith('const docKeyOf')) + '\n' + grab(mpui, 'function mpGameOpts(');
const src = files.map(read).join('\n') + '\n' + lobby +
  '\n;globalThis.__api = { newGame, simStep, getS: () => S, hashState, MP, mpStart, mpJoin, mpIn, mpFrame, getME: () => ME, mpGameOpts, scenGoals, canPlace, getE, SCENARIOS, SCEN_SUPPLY, SCEN_ARGOS, SCEN_DIG, mPick, run: (c) => eval(c) };' +
  '\n;{ const step0 = simStep; simStep = function (dt) { step0(dt); if (globalThis.__hook) globalThis.__hook(); }; }';

let HOOK = null;
function device() {
  const ctx = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Uint16Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, performance };
  ctx.sfx = () => {};
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const api = ctx.__api;
  ctx.__hook = () => { if (HOOK) HOOK(api); };
  return api;
}

/** A free tile for a `type` of player p's near its Command Base (the same answer on every device: the game is the same). */
function spotFor(g, p, type) {
  const S = g.getS(), L = g.getE(S.players[p].lander);
  for (let r = 2; r < 12; r++) for (let j = L.y - r; j <= L.y + r; j++) for (let i = L.x - r; i <= L.x + r; i++) if (g.canPlace(p, type, i, j).ok) return [i, j];
  return null;
}

function run(kind) {
  const id = kind === 'starve' ? 'supply' : kind === 'argosdry' ? 'argos' : kind === 'salvagedust' ? 'salvage' : kind, log = [], devs = [];
  let seq = 0;
  const send = (msg) => { log.push({ ...JSON.parse(JSON.stringify(msg)), seq: ++seq }); };
  const deliver = () => { while (log.length) { const m = log.shift(); for (const d of devs) if (d.live) d.mpIn(JSON.parse(JSON.stringify(m))); } };
  const probe = device(), def = probe.SCENARIOS[id];
  // The start's settings, as the host sends them for a scenario (mpScenSettings + mpHostStart), through JSON.
  const settings = JSON.parse(JSON.stringify({
    mode: def.mode, coop: [], scen: { id, swap: false }, seed: def.seed, diff: 'normal', size: def.size, rough: def.rough, rich: def.rich, shape: def.shape, biome: def.biome,
    players: def.players, style: 0, styles: [0, 0, 0, 0], nuke: false, mega: true, upWin: false, events: false, victory: 'capture', murmur: def.murmur, scars: 'off', teams: false, teamOf: null, mods: [],
  }));
  // (one shared colony, def.crew: place 0 runs it, the partner is seated after the colonies, place 2, as shared colony co-op does)
  const crew = !!def.crew, me = crew ? [0, 2] : [0, 1], humans = crew ? [0] : [0, 1], opts = probe.mpGameOpts(settings, humans);
  for (const k of [0, 1]) {
    const d = device();
    d.newGame(opts);
    if (crew) d.run(`S.crew = [{ n: 'Ada', c: 0 }, null, { n: 'Bo', c: 0 }]`); else d.getS().players[k].name = ['Ada', 'Bo'][k];
    d.mpStart({ me: me[k], humans: me.slice(), send });
    d.live = true;
    devs.push(d);
  }
  const S0 = devs[0].getS();
  console.log(`${kind}: ${def.name}, map ${S0.W}x${S0.H}, ${S0.mode}, ${S0.players.length} players, teams ${JSON.stringify(S0.teams)}, device 2 runs place ${devs[1].getME()}`);
  const T = { supply: { reload: 60, win: 200, end: 210 }, starve: { reload: 40, empty: 20, end: 30 + probe.mPick(probe.SCEN_SUPPLY.starve, 2) + 2 * probe.SCEN_SUPPLY.ration.every }, relief: { reload: 60, end: 280 }, builder: { reload: 50, end: 150 }, fronts: { reload: 50, end: 150 }, holdout: { reload: 50, end: 200 }, convoys: { reload: 60, win: 300, end: 310 }, fortress: { reload: 50, end: 150 }, uplinks: { reload: 50, end: 150 }, argos: { reload: 50, win: 150, end: 160 }, argosdry: { reload: 40, empty: 20, end: 30 + probe.mPick(probe.SCEN_ARGOS.starve, 2) + 2 * probe.SCEN_ARGOS.ration.every }, salvage: { reload: 70, dig: 150, win: 190, end: 200 }, salvagedust: { reload: 30, end: 90 } }[kind], at = (s) => Math.round(s * 30);
  // The forced moments (the same tick on every device, as a script would): every goal met; the front's stores emptied.
  HOOK = (g) => {
    const S = g.getS();
    if (T.win && S.tick === at(T.win)) for (const x of g.scenGoals()) S.scen.got[x.key] = 1;
    if (kind === 'salvage' && S.tick === at(T.dig)) S.scen.dig[0].w = Math.min(S.scen.dig[0].w, 1); // (the first section all but dug: it comes out next second)
    if (kind === 'salvagedust') g.run('SCEN_DIG.by[2] = 1'); // (a minute to dig, on every device, the reloaded one too)
    if (T.empty && S.tick >= at(T.empty) && S.tick % 30 === 0) for (const b of S.buildings) if (!b.dead && (b.owner === 0 || b.owner === 1) && (b.type === 'lander' || b.type === 'depot' || b.type === 'station')) { b.stock.ammo = 0; b.stock.fuel = 0; }
  };
  // Each player's own orders, given on their own device (MP.order): the script of a game.
  const orders = [];
  const once = (t, k, fn) => orders.push({ t, k, fn, done: false });
  let banWhy = '';
  if (kind === 'supply') {
    once(5, 1, (g) => { const S = g.getS(), D = S.buildings.find((b) => b.type === 'depot' && b.owner === 1); g.MP.order('layRoad', [D.id]); g.MP.order('keep', [D.id, 'ammo', 20]); g.MP.order('keep', [D.id, 'fuel', 20]); });
    once(8, 0, (g) => { const at = spotFor(g, 0, 'minigun'); if (at) g.MP.order('place', ['minigun', at[0], at[1]]); });
  } else if (kind === 'relief') {
    once(5, 1, (g) => { const S = g.getS(), F = S.buildings.find((b) => b.type === 'foundry' && b.owner === 1); g.MP.order('foundryOrder', [F.id, 'warbot', 6]); });
    once(8, 0, (g) => { const at = spotFor(g, 0, 'turret'); if (at) g.MP.order('place', ['turret', at[0], at[1]]); const L = g.getE(g.getS().players[0].lander); banWhy = g.canPlace(0, 'foundry', L.x + 3, L.y + 3).reason || ''; });
  }
  else if (kind === 'convoys') {
    for (const k of [0, 1]) once(5 + k, k, (g) => { const T = g.getS().buildings.find((b) => b.owner === k && b.type === 'terminal'); g.MP.order('tradeRoute', [T.id, 'cement', 'alloy']); if (k === 0) g.MP.order('tradeEscort', [T.id, true]); });
  } else if (kind === 'fortress') {
    once(8, 1, (g) => { const at = spotFor(g, 1, 'silo'); if (at) g.MP.order('place', ['silo', at[0], at[1]]); });
  } else if (kind === 'builder') {
    once(8, 0, (g) => { const at = spotFor(g, 0, 'gup'); if (at) g.MP.order('place', ['gup', at[0], at[1]]); });
  } else if (kind === 'fronts') {
    once(6, 1, (g) => g.MP.order('scenReserve', ['warbot']));
    once(7, 0, (g) => g.MP.order('scenReserve', ['bulwark']));
    once(9, 1, (g) => g.MP.order('scenReserve', ['warbot'])); // (too soon after the last: refused)
  } else if (kind === 'holdout') {
    // (the Engineer, place 0, may place a Quarry but not a turret; the Warden, place 2, a turret but not a Quarry)
    once(6, 0, (g) => { for (const t of ['turret', 'quarry']) { const at = spotFor(g, 0, t); if (at) g.MP.order('place', [t, at[0], at[1]]); } });
    once(12, 1, (g) => { for (const t of ['quarry', 'turret']) { const at = spotFor(g, 0, t); if (at) g.MP.order('place', [t, at[0], at[1]]); } });
  } else if (kind === 'argos') {
    once(6, 0, (g) => g.MP.order('scenSend', ['fuel']));
    once(7, 1, (g) => g.MP.order('scenSend', ['crystal']));
    once(10, 0, (g) => g.MP.order('scenSend', ['fuel'])); // (too soon after the last: refused)
    once(30, 0, (g) => g.MP.order('scenSend', ['fuel'])); // (in flight when device 2 reloads at 50 s, landing at 70)
  } else if (kind === 'salvage') {
    once(5, 0, (g) => g.MP.order('scenDig', []));
    once(6, 1, (g) => { g.MP.order('scenDig', []); const h = g.getS().scen.hull; banWhy = g.canPlace(1, 'turret', h.x + 1, h.y + 1).reason || ''; }); // (the Screen has no Graders: refused)
  } else if (kind === 'uplinks') {
    once(8, 0, (g) => { const at = spotFor(g, 0, 'outpost'); if (at) g.MP.order('place', ['outpost', at[0], at[1]]); });
  }
  const prints = [new Map(), new Map()];
  let checks = 0, bad = 0, reloaded = false, rejoined = false, sentMid = 0, hungerMax = 0, digMid = 0;
  for (let step = 0; step < at(T.end) * 1.6 && devs[0].getS().time < T.end; step++) {
    for (const d of devs) if (d.live) d.mpFrame(1 / 30 / 0.85);
    deliver();
    const S = devs[0].getS();
    for (const o of orders) if (!o.done && devs[o.k].getS().time >= o.t && devs[o.k].MP.on) { o.done = true; o.fn(devs[o.k]); }
    if (S.scen.id === 'salvage' && S.time < (T.dig || 0) - 1 && S.scen.dig[0]) digMid = S.scen.dig[0].w;
    if (S.scen.id === 'supply' && S.time < (T.win || 1e9)) { sentMid = S.scen.sent || 0; hungerMax = Math.max(hungerMax, S.scen.hunger || 0); }
    if (!reloaded && S.time >= T.reload) {
      reloaded = true;
      devs[1].live = false;
      const d = device();
      d.mpJoin({ me: me[1], send, speed: 1 });
      d.live = true; d.fresh = true;
      devs[1] = d; prints[1] = new Map();
    }
    if (devs[1].fresh && devs[1].MP.on && !rejoined) rejoined = true;
    for (let k = 0; k < devs.length; k++) {
      const d = devs[k];
      if (!d.live || !d.MP.on) continue;
      const t = d.getS().tick;
      if (k === 1 && d.fresh && t <= d.MP.snapTurn * 3) continue;
      if (t % 30 === 0 && !prints[k].has(t)) prints[k].set(t, d.hashState());
    }
  }
  for (let n = 0; n < 900 && devs[1].getS().tick < devs[0].getS().tick; n++) { devs[1].mpFrame(1 / 30 / 0.85); deliver(); }
  for (const [t, h] of prints[1]) {
    if (!prints[0].has(t)) continue;
    checks++;
    if (prints[0].get(t) !== h) { bad++; if (bad < 4) console.log(`  MISMATCH at tick ${t}`); }
  }
  const out = devs.map((d) => { const S = d.getS(); return { winner: S.winner, how: S.endHow, result: S.scen.result || '', why: S.scen.why || '', me: d.getME(), desyncs: d.MP.desyncs, time: Math.round(S.time), sent: S.scen.sent || 0, wave: S.horde ? S.horde.n : 0, made: (S.players[1].madeBots || {}).warbot || 0 }; });
  console.log(`  devices: ${out.map((o) => `place ${o.me}: winner ${o.winner} ${o.how || ''} ${o.result} ${o.why} at ${o.time} s, desyncs ${o.desyncs}`).join(' | ')}`);
  console.log(`  fingerprints compared ${checks}, differing ${bad}; device 2 reloaded and rejoined: ${rejoined}`);
  const same = bad === 0 && checks > 20 && rejoined && out.every((o, k) => o.desyncs === 0 && o.me === (crew ? 0 : k));
  let ok = same;
  if (kind === 'supply') {
    const S = devs[0].getS(), F = devs[0].getE(S.players[0].lander), guns = S.buildings.filter((b) => !b.dead && b.owner === 0 && b.type === 'minigun').length;
    console.log(`  goods sent up the line before the win ${sentMid}, the front's worst hunger ${hungerMax} s, its Minigun Nests ${guns}, Ammo ${Math.floor(F.stock.ammo || 0)}`);
    ok = ok && sentMid > 0 && hungerMax === 0 && guns >= 3 && out.every((o) => o.winner === 0 && o.result === 'won');
  } else if (kind === 'argos') {
    const tx = devs.map((d) => JSON.stringify(d.getS().scen.tx)), S = devs[0].getS(), band = (y) => (y < S.H * 0.4 ? 'n' : y >= S.H * 0.6 ? 's' : 'm');
    const has = {};
    for (let t = 0; t < S.W * S.H; t++) if (S.res[t] && S.amt[t] > 0) has[band((t / S.W) | 0) + S.res[t]] = 1;
    const split = !has.s4 && !has.n3 && !has.n6 && !!has.s3 && !!has.n4; // (R_ORE 3, R_CRYSTAL 4, R_OIL 6)
    console.log(`  goods landed ${tx[0]} on device 1, ${tx[1]} on device 2; in flight ${S.scen.ship.length}; the map split: ${split} (${Object.keys(has).sort().join(' ')})`);
    ok = ok && tx[0] === tx[1] && S.scen.tx[0].fuel === 20 && S.scen.tx[1].crystal === 10 && split && out.every((o) => o.winner === 0 && o.result === 'won');
  } else if (kind === 'salvage') {
    const dig = devs.map((d) => JSON.stringify(d.getS().scen.dig)), S = devs[0].getS(), D = S.scen.dig, s0 = D[0], K = probe.SCEN_DIG;
    const pile = (S.loot || []).some((l) => Math.abs(l.x - s0.x) <= 2 && Math.abs(l.y - s0.y) <= 2), gr = S.bots.filter((u) => !u.dead && u.owner === 0 && u.type === 'grader');
    const onNext = gr.filter((u) => u.gPost && Math.abs(u.gPost.i - D[1].x) <= 1 && Math.abs(u.gPost.j - D[1].y) <= 1).length;
    console.log(`  the first section's work left before it was forced ${digMid} of ${K.sec}; the dig ${dig[0]} on device 1, the same on device 2: ${dig[0] === dig[1]}; its crates: ${pile}; Graders posted at the next site ${onNext} of ${gr.length}; building on the hull: "${banWhy}"`);
    ok = ok && dig[0] === dig[1] && digMid > 0 && digMid < K.sec && s0.w === 0 && pile && onNext >= 1 && /dig/.test(banWhy) && out.every((o) => o.winner === 0 && o.result === 'won');
  } else if (kind === 'salvagedust') {
    ok = ok && out.every((o) => o.result === 'lost' && o.why === 'time' && o.winner === def.rival && o.time >= 60 && o.time <= 62);
  } else if (kind === 'argosdry') {
    const lim = probe.mPick(probe.SCEN_ARGOS.starve, 2);
    ok = ok && out.every((o) => o.result === 'lost' && o.why === 'starved' && o.winner === def.rival && o.time <= T.empty + lim + 2 * probe.SCEN_ARGOS.ration.every + 2);
  } else if (kind === 'starve') {
    const lim = probe.mPick(probe.SCEN_SUPPLY.starve, 2);
    ok = ok && out.every((o) => o.result === 'lost' && o.why === 'starved' && o.winner === def.rival && o.time <= T.empty + lim + 2 * probe.SCEN_SUPPLY.ration.every + 2);
  } else if (kind === 'convoys') {
    const S = devs[0].getS(), runs = [0, 1].map((p) => (S.players[p].trade && S.players[p].trade.sold) || 0);
    console.log(`  trade runs ${runs.join(' and ')} before the win`);
    ok = ok && runs[0] + runs[1] >= 1 && out.every((o) => o.winner === 0 && o.result === 'won');
  } else if (kind === 'fortress') {
    const S = devs[0].getS(), n = (t) => S.buildings.filter((b) => !b.dead && b.owner === 2 && b.type === t).length;
    const silo = S.buildings.some((b) => !b.dead && b.owner === 1 && b.type === 'silo');
    console.log(`  the fortress: ${n('wall')} Walls, ${n('gate')} Gates, ${n('mortar')} Mortar Pits, ${n('flak')} Flak, ${n('turret')} Pulse Turrets (guns at the start ${S.scen.guns0}); the Battery's Silo: ${silo}`);
    ok = ok && n('wall') >= 20 && n('gate') >= 2 && S.scen.guns0 >= 6 && silo && out.every((o) => o.winner < 0);
  } else if (kind === 'builder') {
    const S = devs[0].getS(), dish = S.buildings.some((b) => !b.dead && b.owner === 0 && b.type === 'gup');
    console.log(`  Great Uplink win on ${!!S.settings.upWin}; the Builder's Great Uplink site: ${dish}`);
    ok = ok && S.settings.upWin && dish && out.every((o) => o.winner < 0);
  } else if (kind === 'fronts') {
    const res = devs.map((d) => JSON.stringify(d.getS().scen.res)), S = devs[0].getS();
    const def0 = probe.SCENARIOS.fronts, full = { warbot: probe.mPick(def0.reserve.warbot, 2), bulwark: probe.mPick(def0.reserve.bulwark, 2) };
    console.log(`  four colonies (teams ${JSON.stringify(S.teams)}), the reserve ${res[0]} of ${JSON.stringify(full)} on device 1, ${res[1]} on device 2`);
    ok = ok && S.players.length === 4 && res[0] === res[1] && S.scen.res.warbot === full.warbot - 2 && S.scen.res.bulwark === full.bulwark - 2 && out.every((o) => o.winner < 0);
  } else if (kind === 'holdout') {
    const S = devs[0].getS(), by = (q, t) => S.buildings.filter((b) => !b.dead && b.type === t && b.by === q).length;
    console.log(`  one colony run by two (crew ${JSON.stringify(S.crew.map((c) => c && c.n))}); the Engineer's sites: Quarry ${by(0, 'quarry')}, turret ${by(0, 'turret')}; the Warden's: Quarry ${by(2, 'quarry')}, turret ${by(2, 'turret')}; waves ${S.horde.n}`);
    ok = ok && by(0, 'quarry') >= 1 && by(0, 'turret') === 0 && by(2, 'quarry') === 0 && by(2, 'turret') >= 1 && S.horde.n >= 1 && out.every((o) => o.winner < 0);
  } else if (kind === 'uplinks') {
    const S = devs[0].getS(), post = S.buildings.some((b) => !b.dead && b.owner === 0 && b.type === 'outpost');
    console.log(`  Uplinks ${S.uplinks.length} (victory ${S.victory}), held ${JSON.stringify(S.upHeld)}; the Signal's Outpost: ${post}`);
    ok = ok && S.victory === 'uplinks' && S.uplinks.length === 3 && Array.isArray(S.upHeld) && post && out.every((o) => o.winner < 0);
  } else {
    const S = devs[0].getS(), hit = S.bots.filter((u) => !u.dead && u.hw && u.task && u.task.p === 1).length, turrets = S.buildings.filter((b) => !b.dead && b.owner === 0 && b.type === 'turret').length;
    console.log(`  waves sent ${S.horde.n}, cleared ${S.horde.cleared}, Murmur sent at the Relief ${hit}, the Relief's warbots built ${out[0].made}, the Holdfast's Pulse Turrets ${turrets}; a Bot Foundry for the Holdfast: "${banWhy}"`);
    ok = ok && S.horde.n >= 1 && hit === 0 && out[0].made >= 1 && turrets >= 3 && /no factory/.test(banWhy) && out.every((o) => o.winner < 0);
  }
  console.log(`  ${ok ? 'OK' : 'FAILED'}`);
  return ok;
}

const only = process.argv[2];
let ok = true;
{ // (every goal's hint: at most 110 visible characters, as the Missions' are; every goal has a button to light)
  const d = device();
  for (const id of d.run('SCEN_ORDER')) {
    const def = d.SCENARIOS[id];
    for (const g of [def.shared, ...def.seats.flatMap((x) => x.goals)]) {
      const n = g.hint.replace(/<[^>]+>/g, '').length;
      if (n > 110 || !g.ui) { ok = false; console.log(`FAILED ${id} ${g.key}: hint ${n} characters, ui ${g.ui || 'none'}`); }
    }
  }
}
for (const kind of ['supply', 'starve', 'relief', 'convoys', 'fortress', 'uplinks', 'builder', 'fronts', 'holdout', 'argos', 'argosdry', 'salvage', 'salvagedust']) if (!only || only === kind) ok = run(kind) && ok;
if (!ok) process.exitCode = 1;

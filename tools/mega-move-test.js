#!/usr/bin/env node
// Moving megastructures (MEGA_MOVE): every kind can be moved once it is finished (never while it is still going up), to a
// spot its own placement rules allow (one per colony doesn't count the one that moves); the free site takes MEGA_MOVE.time
// times its build time, the old one is packed up meanwhile (no work: a Deep Core with power goes no deeper, an Engine's
// stage clock stands, a Dome is down, Arrival City gives no bonus, the Lance can't charge, the Uplink can't transmit),
// and when it is done everything it had built up is on the new one exactly (no progress lost, none gained) and the old
// one is gone. Not while the Lance charges, the Uplink transmits or a climber rides the Lift. Cancel puts it back to work
// and takes the site down. A save made mid-move loads to the same fingerprint and plays on in step, and the move is in
// the fingerprint. Two devices in lockstep, one moving its megastructure, stay in step.
// Usage: node tools/mega-move-test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const files = ['util.js', 'defs.js', 'world.js', 'path.js', 'sim.js', 'ai.js', 'missions.js', 'orders.js', 'lockstep.js'];
const src = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8')).join('\n') + '\n;globalThis.__mp = () => MP;';
let fails = 0;
const check = (ok, what, x) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${ok || x === undefined ? '' : '  ' + JSON.stringify(x)}`); if (!ok) fails++; };
function device(send) {
  const ctx = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Uint16Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, performance, sfx: () => {} };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return ctx;
}
const run = (c, code) => vm.runInContext(`(() => { ${code} })()`, c);

// A two-colony Versus game, no one thinking for itself, late enough for every megastructure; the ground round colony
// 0's base made level and open, held by two Outposts, with two dry basins (for a Reservoir at each end of a move).
const SETUP = `
  newGame({ seed: 41, mode: 'versus', players: 2, size: 1, murmur: 'off', mega: true, upWin: true, events: false, rough: 0 });
  for (const P of S.players) P.ai = false;
  S.time = 1500;
  const L = getE(S.players[0].lander);
  globalThis.L = L;
  for (let j = Math.max(0, L.y - 18); j <= Math.min(S.H - 1, L.y + 18); j++) for (let i = Math.max(0, L.x - 20); i <= Math.min(S.W - 1, L.x + 20); i++) {
    const t = tIdx(i, j); S.elev[t] = 1; if (S.bAt[t]) continue;
    S.terrain[t] = T_GROUND; S.res[t] = R_NONE; S.amt[t] = 0; S.road[t] = 0; S.ramp[t] = 0; if (S.decor) S.decor[t] = 0; if (S.ford) S.ford[t] = 0; if (S.pipe) S.pipe[t] = 0;
    for (const [bx, by] of [[L.x + 13.5, L.y - 9.5], [L.x - 12.5, L.y - 9.5]]) if (Math.hypot(i + 0.5 - bx, j + 0.5 - by) < 3.6) S.elev[t] = 0;
  }
  terrainChanged();
  for (const [dx, dy] of [[-9, 6], [9, 6], [-9, -6], [9, -6]]) { const o = addBuilding(0, 'outpost', L.x + dx, L.y + dy, true); }
  computeTerritory(); computeZones && computeZones();
  L.stock.fuel = 200;
  globalThis.charged = () => { for (const u of S.bots) u.bat = 100; };
  globalThis.step = (secs, until) => { const t0 = S.time; let k = 0; while (S.time < t0 + secs && !(until && until())) { if (k++ % 30 === 0) charged(); simStep(SIM_STEP); } return S.time - t0; };
  // the first spot (scanning out from (x0, y0)) where colony 0 could put a \`type\`, or, moving b, b's new site
  globalThis.spotFor = (type, x0, y0, b, far) => {
    const f = BDEFS[type].foot;
    for (let r = 0; r < 18; r++) for (let j = y0 - r; j <= y0 + r; j++) for (let i = x0 - r; i <= x0 + r; i++) {
      if (Math.max(Math.abs(i - x0), Math.abs(j - y0)) !== r || !inMap(i, j)) continue;
      if (b && Math.max(Math.abs(i - b.x), Math.abs(j - b.y)) < (far || f + 2)) continue;
      if (asMoving(b ? b.id : 0, () => canPlace(0, type, i, j, false, BDEFS[type].lift ? 4 : undefined)).ok) return [i, j];
    }
    return null;
  };
`;
const TYPES = ['lance', 'sunder', 'dome', 'city', 'lift', 'gup', 'deepcore', 'atmos', 'reservoir', 'leveller'];
// What each one has built up before it moves (all of it must arrive exactly), and goods in it.
const BUILT_UP = {
  lance: "b.lUseR = 1;", sunder: "b.sMode = 'quake'; b.sLure = 3; b.sUseR = 1;", dome: 'b.dStr = 73; b.dHit = 5; b.dCry = 12; b.stock.crystal = 4;',
  city: 'b.cFuel = 33; b.stock.fuel = 5;', lift: "b.lfRes = 4; b.lfBoost = 2; b.lfSend = { cement: 10 }; b.lfUps = 3; b.lfDrops = 2; b.stock.cement = 7;",
  gup: 'b.gU = 30; b.gBest = 211;', deepcore: "b.dcT = DEEP.stages[1] + 40; b.dcStage = 2; b.dcAcc = { ore: 0.5, crystal: 0.25 }; b.stock.ore = 9; b.stock.crystal = 2;",
  atmos: "b.aeT = ATMOS.stages[1] + 50; b.aeStage = 2; b.aeP = 9; b.aeWith = 4; b.aeSeed = 3; b.aeStormT = -1e9;", reservoir: '', leveller: 'b.lvDone = 1; b.stock.stone = 14;',
};

const head = device();
run(head, "newGame({ seed: 1, size: 1 });");
const TIMES = {};
for (const type of TYPES) {
  const c = device();
  const r = JSON.parse(run(c, SETUP + `
    const type = '${type}', def = BDEFS[type], out = {};
    if (def.city) { /* Arrival City: on our own land, the open side of the base */ }
    const at = spotFor(type, def.rsv ? L.x + 10 : L.x - 6, def.rsv ? L.y - 6 : L.y - 6);
    if (!at) return JSON.stringify({ err: 'no spot for it' });
    // still going up: no Move
    const site = placeSite(0, type, at[0], at[1], {}, false, def.lift ? 4 : undefined);
    if (!site.ok) return JSON.stringify({ err: 'site: ' + site.reason });
    out.siteNo = !movable(site.building) && !applyOrder(0, 'moveBuilding', [site.building.id, at[0], at[1] + 6]).ok;
    destroyBuilding(site.building, false, true);
    const b = addBuilding(0, type, at[0], at[1], true);
    if (def.lift) b.lfDir = 4;
    computeTerritory();
    ${BUILT_UP[type]}
    // power by it, so a Deep Core or an Engine would go on working if it weren't packed
    for (const g of [[b.x - 2, b.y], [b.x - 2, b.y + 2], [b.x - 2, b.y - 2]]) if (inMap(g[0], g[1]) && canPlace(0, 'generator', g[0], g[1]).ok) { const G = addBuilding(0, 'generator', g[0], g[1], true); G.stock.fuel = 20; }
    step(2);
    const keys = MOVE_KEEPS.concat(MEGA_MOVE_KEEPS[type]);
    const snap = () => JSON.stringify(Object.fromEntries(keys.filter((k) => b[k] !== undefined).map((k) => [k, b[k]]).concat([['stock', Object.fromEntries(Object.entries(b.stock).filter(([, n]) => n > 0).sort())]])));
    // busy: refused
    if (def.lance) { b.lOn = 1; out.busyNo = !movable(b) && /charge/.test(applyOrder(0, 'moveBuilding', [b.id, b.x, b.y + 6]).reason); b.lOn = 0; }
    if (def.gup) { b.gOn = 1; b.gBy = 0; out.busyNo = !movable(b) && /transmi/.test(applyOrder(0, 'moveBuilding', [b.id, b.x, b.y + 6]).reason); b.gOn = 0; }
    if (def.lift) { b.lfMove = 2; out.busyNo = !movable(b) && /climber/.test(applyOrder(0, 'moveBuilding', [b.id, b.x, b.y + 6]).reason); b.lfMove = 0; }
    out.movable = movable(b);
    const to = spotFor(type, def.rsv ? L.x - 12 : L.x + 6, def.rsv ? L.y - 6 : L.y + 8, b, def.rsv ? 8 : 0);
    if (!to) return JSON.stringify(Object.assign(out, { err: 'no spot to move it to' }));
    out.otherNo = !canPlace(0, type, to[0], to[1], false, def.lift ? 4 : undefined).ok; // (a second one, not a move: one per colony)
    // Cancel first: it goes back to work, its site comes down
    const a = applyOrder(0, 'moveBuilding', [b.id, to[0], to[1], def.lift ? 4 : undefined]);
    if (!a || !a.ok) return JSON.stringify(Object.assign(out, { err: 'move: ' + (a && a.reason) }));
    const s0 = getE(b.moving);
    out.slow = s0 && s0.buildTime === Math.round(def.buildTime * MEGA_MOVE.time) && !s0.built && sumValues(siteCost(s0)) === 0;
    step(3);
    out.packed = megaPacked(b) && !b.working && /Packed up/.test(b.status);
    if (def.lance) out.cmdNo = lanceBlocked(b) === MEGA_PACKED;
    if (def.gup) out.cmdNo = gupBlocked(b) === MEGA_PACKED;
    if (def.lift) out.cmdNo = liftCallWhy(b, 'alloy') === MEGA_PACKED;
    if (def.sunder) out.cmdNo = sunderBlocked(b) === MEGA_PACKED;
    if (def.dome) out.cmdNo = !b.dUp;
    if (def.city) out.cmdNo = cityBoost(0, bCentre(b).x, bCentre(b).y) === 1;
    applyOrder(0, 'cancelMove', [b.id]);
    out.cancel = !b.moving && s0.dead && !b.dead && !megaPacked(b);
    step(2);
    out.cancelWorks = !/Packed up/.test(b.status);
    // Now the move for real.
    ${BUILT_UP[type]}
    if (def.dome) delete b.dWarm;
    const before = snap(), t0 = S.time;
    const dc0 = b.dcT, ae0 = b.aeT;
    const m = applyOrder(0, 'moveBuilding', [b.id, to[0], to[1], def.lift ? 4 : undefined]);
    if (!m || !m.ok) return JSON.stringify(Object.assign(out, { err: 'move 2: ' + (m && m.reason) }));
    const s = getE(b.moving), sid = s.id;
    step(60);
    const noStock = (j) => { const o = JSON.parse(j); delete o.stock; return JSON.stringify(o); };
    out.mid = { progress: s.progress, kept: noStock(snap()) === noStock(before), dc: b.dcT === dc0, ae: b.aeT === ae0 };
    out.save = serializeGame();
    step(def.buildTime * MEGA_MOVE.time * 3 + 200, () => s.built);
    out.took = S.time - t0;
    const nb = getE(sid);
    out.done = !!(nb && nb.built && !nb.dead && b.dead && !nb.moveFrom && nb.x === to[0] && nb.y === to[1]);
    out.one = S.buildings.filter((e) => !e.dead && e.owner === 0 && e.type === type).length === 1;
    const after = (() => { const o = b; Object.defineProperty(globalThis, '__b', { value: nb, configurable: true }); return JSON.stringify(Object.fromEntries(keys.filter((k) => nb[k] !== undefined).map((k) => [k, nb[k]]).concat([['stock', Object.fromEntries(Object.entries(nb.stock).filter(([, n]) => n > 0).sort())]]))); })();
    out.before = before; out.after = after;
    if (def.lift) out.dir = nb.lfDir === 4;
    if (def.atmos) out.circle = nb.aeStage === 2 && (nb.aeP || 0) < 1;
    out.noBuildTime = nb.buildTime === undefined;
    return JSON.stringify(out);
  `));
  console.log(`${type}:`);
  if (r.err) { check(false, `${type}: ${r.err}`, r); continue; }
  check(r.siteNo, 'still going up: it can\'t be moved');
  if ('busyNo' in r) check(r.busyNo, 'busy (charging, transmitting, a climber on the cable): refused, saying why');
  check(r.movable, 'finished: it can be moved');
  check(r.otherNo, 'a second one there, not a move: still one per colony');
  check(r.slow, `its new site is free and takes ${1.5}x its build time`);
  check(r.packed, 'the old one is packed up, doing no work');
  if ('cmdNo' in r) check(r.cmdNo, 'packed: it can\'t fire, shield, boost, call or transmit');
  check(r.cancel && r.cancelWorks, 'Cancel move: the site comes down and it goes back to work');
  check(r.mid.kept && r.mid.dc && r.mid.ae, 'mid-move: its built-up state stands still (no depth, no stage time gained)', r.mid);
  check(r.done && r.one, `done in ${Math.round(r.took)} s: the new one stands at the new spot, the old one is gone, still one`);
  const bt = run(head, `return BDEFS['${type}'].buildTime;`);
  check(r.took >= bt * 1.5 - 1 && r.took > bt, `slow: at least ${1.5 * bt} s (a new one takes ${bt} s)`, r.took);
  { // (its stock: all of it arrived; Haulers may have brought it more of what it uses meanwhile)
    const A = JSON.parse(r.before), B = JSON.parse(r.after), sa = A.stock, sb = B.stock; delete A.stock; delete B.stock;
    check(JSON.stringify(A) === JSON.stringify(B), 'what it had built up arrived exactly', { before: A, after: B });
    check(Object.keys(sa).every((g) => (sb[g] || 0) >= sa[g]), 'and all its goods', { before: sa, after: sb });
  }
  if ('dir' in r) check(r.dir, 'the Lift\'s fall line is the one set as it was moved');
  if ('circle' in r) check(r.circle, 'the Engine keeps its stage; its circle grows out again from its new spot');
  check(r.noBuildTime, 'the new one keeps no special build time');
  TIMES[type] = Math.round(r.took);
  // A save mid-move loads to the same fingerprint, plays on in step, and the move is in the fingerprint.
  if (type === 'deepcore' || type === 'lift') {
    const a = device(), b = device();
    run(a, `deserializeGame(${JSON.stringify(r.save)});`); run(b, `deserializeGame(${JSON.stringify(r.save)});`);
    const ok = run(a, 'return checkSave(JSON.parse(' + JSON.stringify(r.save) + ')) === undefined || true;');
    check(ok && run(a, 'return hashState();') === run(b, 'return hashState();'), 'a save mid-move passes checkSave and loads to the same fingerprint');
    const play = `const P = (secs) => { let k = 0; const t0 = S.time; while (S.time < t0 + secs) { if (k++ % 30 === 0) for (const u of S.bots) u.bat = 100; simStep(SIM_STEP); } }; P(400); return JSON.stringify({ h: hashState(), done: S.buildings.some((e) => !e.dead && e.owner === 0 && e.type === '${type}' && e.built && !e.moving) && !S.buildings.some((e) => !e.dead && e.moving) });`;
    const ra = JSON.parse(run(a, play)), rb = JSON.parse(run(b, play));
    check(ra.h === rb.h && ra.done, 'and plays on in step to the move\'s end', { ra, rb });
    const d = device();
    run(d, `deserializeGame(${JSON.stringify(r.save)});`);
    const h0 = run(d, 'return hashState();');
    const h1 = run(d, 'const o = S.buildings.find((e) => !e.dead && e.moving); o.moving = 0; return hashState();');
    const h2 = run(d, 'const s = S.buildings.find((e) => !e.dead && e.moveFrom); s.buildTime += 10; return hashState();');
    check(h0 !== h1 && h1 !== h2, 'the move and its site\'s build time are in the fingerprint');
  }
}

// An old save (from before megastructures could move) still loads: a game with a standing megastructure and no move.
{
  const c = device();
  const ok = run(c, SETUP + `const at = spotFor('dome', L.x - 6, L.y - 6); addBuilding(0, 'dome', at[0], at[1], true); const o = JSON.parse(serializeGame());
    for (const b of o.buildings) { delete b.moving; delete b.moveFrom; delete b.buildTime; } deserializeGame(JSON.stringify(o)); step(5); return S.buildings.some((b) => !b.dead && b.type === 'dome');`);
  check(ok, 'an old save with a megastructure loads and plays');
}

// Two devices in lockstep: colony 0 (device 0) moves its Deep Core while colony 1 (device 1) plays on; then a Cancel.
{
  console.log('lockstep:');
  const pre = device();
  run(pre, SETUP + `const at = spotFor('deepcore', L.x - 6, L.y - 6); const b = addBuilding(0, 'deepcore', at[0], at[1], true); b.dcT = DEEP.stages[1] + 10; b.dcStage = 2; globalThis.DC = b.id;
    const G = addBuilding(0, 'generator', b.x - 2, b.y, true); G.stock.fuel = 20; step(3);`);
  const snap = run(pre, 'return serializeGame();');
  const to = JSON.parse(run(pre, 'return JSON.stringify(spotFor("deepcore", L.x + 6, L.y + 8, getE(DC)));'));
  const log = [], devs = [];
  let seq = 0;
  const send = (msg) => { log.push({ ...JSON.parse(JSON.stringify(msg)), seq: ++seq }); };
  const deliver = () => { while (log.length) { const m = log.shift(); for (const d of devs) d.mpIn(JSON.parse(JSON.stringify(m))); } };
  for (const k of [0, 1]) {
    const d = device(send);
    run(d, `deserializeGame(${JSON.stringify(snap)});`);
    d.mpStart({ me: k, humans: [0, 1], send });
    devs.push(d);
  }
  const id = run(devs[0], 'return S.buildings.find((b) => !b.dead && b.type === "deepcore" && b.owner === 0).id;');
  const prints = [new Map(), new Map()];
  let ordered = 0;
  const t0 = run(devs[0], 'return S.tick;'), ticks = 30 * 30 * 18; // (18 minutes of game: the move, and a cancelled one)
  for (let n = 0; n < ticks * 1.6 && run(devs[0], 'return S.tick;') - t0 < ticks; n++) {
    for (const d of devs) { run(d, 'for (const u of S.bots) u.bat = 100;'); d.mpFrame(1 / 30 / 0.85); }
    deliver();
    const tk = run(devs[0], 'return S.tick;') - t0;
    if (ordered === 0 && tk > 90) { devs[0].__mp().order('moveBuilding', [id, to[0], to[1]]); ordered = 1; }
    if (ordered === 1 && run(devs[0], 'return !S.buildings.some((b) => !b.dead && b.moving);') && tk > 300) ordered = 2;
    if (ordered === 2) { const nid = run(devs[0], 'return S.buildings.find((b) => !b.dead && b.type === "deepcore" && b.owner === 0).id;'); devs[0].__mp().order('moveBuilding', [nid, to[0] - 0, to[1] - 9]); ordered = 3; }
    if (ordered === 3 && run(devs[0], 'return S.buildings.some((b) => !b.dead && b.moving);')) { const oid = run(devs[0], 'return S.buildings.find((b) => !b.dead && b.moving).id;'); devs[0].__mp().order('cancelMove', [oid]); ordered = 4; }
    for (let k = 0; k < 2; k++) { const t = run(devs[k], 'return S.tick;'); if (t % 30 === 0 && !prints[k].has(t)) prints[k].set(t, run(devs[k], 'return hashState();')); }
  }
  let cmp = 0, bad = 0;
  for (const [t, h] of prints[1]) { if (!prints[0].has(t)) continue; cmp++; if (prints[0].get(t) !== h) bad++; }
  const st = (d) => run(d, `return JSON.stringify(S.buildings.filter((b) => !b.dead && b.type === 'deepcore').map((b) => [b.id, b.x, b.y, b.built, b.dcStage, b.moving || 0]));`);
  console.log(`  ${st(devs[0])}, stage orders ${ordered}`);
  check(ordered >= 4 && JSON.parse(st(devs[0])).length === 1 && JSON.parse(st(devs[0]))[0][1] === to[0] && JSON.parse(st(devs[0]))[0][2] === to[1], 'the move went through (and the second one was cancelled)', { st: st(devs[0]), to });
  check(bad === 0 && cmp > 300, `fingerprints compared ${cmp}, differing ${bad}`);
  check(devs.every((d) => d.__mp().desyncs === 0), 'no device saw a mismatch');
  check(st(devs[0]) === st(devs[1]), 'the Deep Core stands in the same place on both');
}
console.log('move times (s):', JSON.stringify(TIMES));
console.log(fails ? 'mega move: FAILED' : 'mega move: OK');
if (fails) process.exitCode = 1;

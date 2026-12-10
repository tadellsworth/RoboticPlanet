#!/usr/bin/env node
// Graders by hand (GRADER_HAND in js/sim.js, ORDERS.grader): a Grader sent to a spot drives there and waits, and the
// automatic pick (graderDispatch) leaves it be even with a site ready beside it; one put on a site works it (taking over
// from the automatic Grader on it), and is back on the automatic pick once it's done; Back to automatic does the same at
// once; one low on charge charges before it sets off for its job; the orders are checked (another colony's Grader, a
// building that's no site); the new state is in the save (checkSave) and the fingerprint (hashState); and two devices
// giving these orders over the lockstep stay in step. Run: node tools/grader-hand-test.js
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'lockstep'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n') +
  '\n;globalThis.__api = { newGame, simStep, getS: () => S, hashState, serializeGame, deserializeGame, MP, mpStart, mpIn, mpFrame, getME: () => ME, getE };';
const mk = (send) => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, performance, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source, c);
  if (send) c.__api.send = send;
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// A colony with a Fuel Station by its Command Base, two Graders and only Workers else; helpers in the context.
const SETUP = `
  newGame({ seed: 5, mode: 'colony', size: 1, rough: 2 });
  const L = getE(S.players[0].lander); L.stock.stone = 400; L.stock.fuel = 60;
  for (const u of S.bots) if (u.owner === 0 && u.type !== 'worker') u.dead = true;
  let fsb = null;
  for (let d = 2; d < 6 && !fsb; d++) for (let j = L.y - d; j <= L.y + d && !fsb; j++) for (let i = L.x - d; i <= L.x + d && !fsb; i++) if (canPlace(0, 'charger', i, j).ok) fsb = addBuilding(0, 'charger', i, j, true);
  globalThis.FSB = fsb;
  globalThis.G1 = addBot(0, 'grader', fsb.x + 0.5, fsb.y + 1.5);
  globalThis.G2 = addBot(0, 'grader', fsb.x + 1.5, fsb.y + 1.5);
  // A free tile of open ground d0..d1 tiles from the Fuel Station, not in 'used'.
  globalThis.spot = (d0, d1, used, raise) => {
    for (let r = d0; r <= d1; r++) for (let a = 0; a < 64; a++) {
      const i = Math.round(FSB.x + r * Math.cos(a * Math.PI / 32)), j = Math.round(FSB.y + r * Math.sin(a * Math.PI / 32));
      if (!inMap(i, j)) continue;
      const t = tIdx(i, j);
      if ((used || []).includes(t) || S.terrain[t] !== T_GROUND || S.bAt[t] || S.road[t] || !walkable(t)) continue;
      if (raise && (S.owner[t] !== 0 || tfJob(0, 'raise', t).why)) continue;
      return t;
    }
    return -1;
  };
  // A Raise site at tile t, its Stone in (ready for a Grader).
  globalThis.site = (t) => { applyOrder(0, 'terraform', ['raise', [t], 0]); const b = S.buildings.find((x) => !x.dead && x.tf && x.x === t % S.W && x.y === ((t / S.W) | 0)); Object.assign(b.stock, siteCost(b)); return b; };
  globalThis.go = (secs, f) => { const end = S.time + secs; while (S.time < end) { FSB.stock.fuel = 6; simStep(SIM_STEP); if (f && f()) return true; } return false; };
`;

const c = mk();
const r = run(c, SETUP + `
  const out = {};
  // 1. Sent to a spot: it drives there and waits; a site ready right by it is left to the other Grader, and with that one gone, to no one.
  const p1 = spot(7, 10, []);
  out.park = applyOrder(0, 'grader', [[G1.id], { i: p1 % S.W, j: (p1 / S.W) | 0 }]);
  go(40);
  out.atPost = dist2(G1.x, G1.y, (p1 % S.W) + 0.5, ((p1 / S.W) | 0) + 0.5) < 1.2 && !G1.inside;
  out.gPost = !!G1.gPost;
  G2.dead = true;
  const t2 = spot(2, 4, [p1], true);
  const near = site(t2 >= 0 ? t2 : spot(3, 6, [p1], true));
  out.nearD = Math.sqrt(dist2(near.x, near.y, G1.x, G1.y));
  go(40);
  out.leftAlone = near.progress === 0 && !near.builder && !(G1.task && G1.task.type === 'build');
  out.stillThere = dist2(G1.x, G1.y, (p1 % S.W) + 0.5, ((p1 / S.W) | 0) + 0.5) < 1.2;
  // 2. Put on that site by hand: it works it, and once it's built it's back on the automatic pick.
  out.job = applyOrder(0, 'grader', [[G1.id], { site: near.id }]);
  out.jobSet = G1.gJob === near.id && !G1.gPost;
  let by = 0;
  go(200, () => { if (near.builder) by = near.builder; return near.built || near.dead; });
  out.built = !!(near.built || near.dead); out.by = by === G1.id; go(0.5); out.jobCleared = !G1.gJob && !G1.gPost; // (at the next dispatch)
  const t3 = spot(4, 8, [p1, tIdx(near.x, near.y)], true);
  const auto = site(t3);
  out.autoTook = go(60, () => auto.builder === G1.id);
  go(200, () => auto.built || auto.dead);
  // 3. Back to automatic: a parked Grader takes jobs again.
  applyOrder(0, 'grader', [[G1.id], { i: p1 % S.W, j: (p1 / S.W) | 0 }]);
  go(30);
  out.parked2 = !!G1.gPost;
  out.auto = applyOrder(0, 'grader', [[G1.id], { auto: 1 }]);
  out.released = !G1.gPost && !G1.gJob;
  const t4 = spot(3, 8, [p1, tIdx(near.x, near.y), tIdx(auto.x, auto.y)], true);
  const s4 = site(t4);
  out.releasedTook = go(60, () => s4.builder === G1.id);
  go(200, () => s4.built || s4.dead);
  // 4. Taking over: an automatic Grader at work on a site, another sent there by hand takes it from it.
  const G3 = addBot(0, 'grader', FSB.x + 0.5, FSB.y + 1.5);
  applyOrder(0, 'grader', [[G1.id], { i: p1 % S.W, j: (p1 / S.W) | 0 }]);
  const t5 = spot(3, 8, [p1, tIdx(near.x, near.y), tIdx(auto.x, auto.y), tIdx(s4.x, s4.y)], true);
  const s5 = site(t5);
  out.g3Took = go(60, () => s5.builder === G3.id);
  applyOrder(0, 'grader', [[G1.id], { site: s5.id }]);
  out.overrode = go(20, () => s5.builder === G1.id) && !(G3.task && G3.task.type === 'build' && G3.task.site === s5.id);
  // (the automatic one doesn't take it back while G1 is on it)
  let back = false;
  go(200, () => { if (s5.builder === G3.id) back = true; return s5.built || s5.dead; });
  out.noTakeBack = !back && !!(s5.built || s5.dead);
  // 5. Low on charge: it charges first, then sets off.
  G3.dead = true;
  const t6 = spot(6, 10, [p1, tIdx(near.x, near.y), tIdx(auto.x, auto.y), tIdx(s4.x, s4.y), tIdx(s5.x, s5.y)], true);
  const s6 = site(t6);
  G1.bat = BATTERY.low - 5;
  applyOrder(0, 'grader', [[G1.id], { site: s6.id }]);
  let charged = false, minBat = 100;
  go(300, () => { if (G1.task && G1.task.type === 'charge') charged = true; minBat = Math.min(minBat, G1.bat); return s6.built || s6.dead; });
  out.charged = charged; out.s6built = !!(s6.built || s6.dead); out.minBat = minBat;
  // 6. Orders are checked.
  const foe = addBot(1, 'grader', FSB.x + 0.5, FSB.y + 2.5);
  out.foeOrder = applyOrder(0, 'grader', [[foe.id], { i: p1 % S.W, j: (p1 / S.W) | 0 }]);
  out.foeUntouched = !foe.gPost;
  out.notSite = applyOrder(0, 'grader', [[G1.id], { site: FSB.id }]);
  out.water = (() => { for (let t = 0; t < S.W * S.H; t++) if (!walkable(t)) return applyOrder(0, 'grader', [[G1.id], { i: t % S.W, j: (t / S.W) | 0 }]); return null; })();
  out.warbotSel = selectable(0, [G1.id]).length === 1;
  return out;
`);
check('a Grader sent to a spot drives there and waits', r.park && r.park.n === 1 && r.atPost && r.gPost, r);
check('a site ready beside it is left alone (no automatic job for a Grader under your orders)', r.leftAlone && r.stillThere && r.nearD < 8, r);
check('put on a site by hand, it works it', r.job && r.job.kind === 'job' && r.jobSet && r.built && r.by, r);
check('with that site done it is back on the automatic pick (and takes the next one itself)', r.jobCleared && r.autoTook, r);
check('Back to automatic: a parked Grader picks its own jobs again', r.parked2 && r.auto && r.auto.n === 1 && r.released && r.releasedTook, r);
check('sent to a site an automatic Grader is at, it takes over, and the other doesn\'t take it back', r.g3Took && r.overrode && r.noTakeBack, r);
check('low on charge, it charges before setting off for its job, and does it', r.charged && r.s6built && r.minBat > 0, r);
check('another colony\'s Grader takes no orders from you', r.foeOrder && !r.foeOrder.n && r.foeUntouched, r);
check('a building that is no site, or water, is refused with a reason', r.notSite && r.notSite.why && r.water && r.water.why, r);
check('a Grader can be selected', r.warbotSel, r);

// ---- save and load, the fingerprint
{
  const a = mk();
  run(a, SETUP + `
    const p1 = spot(7, 10, []);
    applyOrder(0, 'grader', [[G1.id], { i: p1 % S.W, j: (p1 / S.W) | 0 }]);
    go(3);
    const t2 = spot(5, 9, [p1], true), s = site(t2);
    applyOrder(0, 'grader', [[G2.id], { site: s.id }]);
    go(2);
    return 0;`);
  const snap = run(a, 'return serializeGame();');
  const st = run(a, 'return { post: G1.gPost, task: G1.task && G1.task.type, job: G2.gJob };');
  check('mid-drive and mid-job state to save: a spot, its drive, a site', !!st.post && st.task === 'gpark' && st.job > 0, st);
  const b = mk();
  run(b, `deserializeGame(${JSON.stringify(snap)}); return 0;`);
  const ha = run(a, 'return hashState();'), hb = run(b, 'return hashState();');
  check('the save loads to the same fingerprint', ha === hb, { ha, hb });
  const step = 'const end = S.time + 30; while (S.time < end) simStep(SIM_STEP); return hashState();';
  const ha2 = run(a, step), hb2 = run(b, step);
  check('and plays on in step', ha2 === hb2, { ha2, hb2 });
  const loaded = run(b, 'const g = S.bots.filter((u) => !u.dead && u.owner === 0 && BOTS[u.type].grader); return g.map((u) => [!!u.gPost, u.gJob || 0]);');
  check('the loaded Graders keep their orders', loaded.some(([p]) => p), loaded);
  const h0 = run(b, 'return hashState();');
  const h1 = run(b, 'const g = S.bots.find((u) => !u.dead && u.gPost); g.gPost.i++; const h = hashState(); g.gPost.i--; return h;');
  const h2 = run(b, 'const g = S.bots.find((u) => !u.dead && u.owner === 0 && BOTS[u.type].grader && !u.gJob && !u.gPost) || S.bots.find((u) => !u.dead && u.owner === 0 && BOTS[u.type].grader); const was = g.gJob; g.gJob = 999999; const h = hashState(); if (was) g.gJob = was; else delete g.gJob; return h;');
  check('a Grader\'s spot and its site are in the fingerprint', h1 !== h0 && h2 !== h0 && run(b, 'return hashState();') === h0, { h0, h1, h2 });
  const bad = (edit) => { const o = JSON.parse(snap); const g = o.bots.find((u) => u.type === 'grader' && u.owner === 0); edit(g, o); try { run(mk(), `deserializeGame(${JSON.stringify(JSON.stringify(o))}); return 0;`); return false; } catch (e) { return true; } };
  check('a save with a Grader spot off the map, a bad site id or a spot on another robot is refused',
    bad((g, o) => { g.gPost = { i: o.W + 3, j: 0 }; }) && bad((g) => { g.gJob = 'x'; }) && bad((g, o) => { const w = o.bots.find((u) => u.type === 'worker'); w.gPost = { i: 1, j: 1 }; }), null);
}

// ---- two devices over the lockstep, giving Grader orders
{
  const log = [], devs = [];
  let seq = 0;
  const send = (msg) => { log.push({ ...JSON.parse(JSON.stringify(msg)), seq: ++seq }); };
  const deliver = () => { while (log.length) { const m = log.shift(); for (const d of devs) d.__api.mpIn(JSON.parse(JSON.stringify(m))); } };
  const pre = mk();
  run(pre, `
    newGame({ seed: 5150, size: 1, difficulty: 'normal', autoplay: true, mode: 'versus' });
    const end = S.time + 120; while (S.time < end) simStep(SIM_STEP);
    for (const P of S.players.slice(0, 2)) {
      const L = getE(P.lander); L.stock.stone = (L.stock.stone || 0) + 200; L.stock.fuel = (L.stock.fuel || 0) + 40;
      let fsb = S.buildings.find((b) => !b.dead && b.owner === P.id && b.built && BDEFS[b.type].charger);
      for (let d = 2; d < 7 && !fsb; d++) for (let j = L.y - d; j <= L.y + d && !fsb; j++) for (let i = L.x - d; i <= L.x + d && !fsb; i++) if (canPlace(P.id, 'charger', i, j).ok) fsb = addBuilding(P.id, 'charger', i, j, true);
      addBot(P.id, 'grader', L.x + 0.5, L.y + 2.5); addBot(P.id, 'grader', L.x + 1.5, L.y + 2.5);
    }
    return 0;`);
  const snap = run(pre, 'return serializeGame();');
  for (const k of [0, 1]) {
    const d = mk(send);
    run(d, `deserializeGame(${JSON.stringify(snap)}); return 0;`);
    d.__api.mpStart({ me: k, humans: [0, 1], send: d.__api.send });
    devs.push(d);
  }
  const ticks = 150 * 30;
  let checks = 0, bad = 0, orders = 0;
  const prints = [new Map(), new Map()];
  const seen = { post: 0, job: 0, work: 0 };
  for (let n = 0; n < ticks * 1.6 && checks < 150; n++) {
    if (n % 30 === 0) { const f = run(devs[0], 'const g = S.bots.filter((u) => !u.dead && BOTS[u.type].grader && u.owner < 2); return [g.some((u) => u.gPost), g.some((u) => u.gJob), g.some((u) => u.gJob && u.task && u.task.type === "build" && u.task.site === u.gJob)];'); seen.post += f[0]; seen.job += f[1]; seen.work += f[2]; }
    for (const d of devs) d.__api.mpFrame(1 / 30 / 0.85);
    deliver();
    if (n % 120 === 60) for (const d of devs) {
      if (!d.__api.MP.on || d.__api.MP.paused) continue;
      // Each person, in turn: a Grader to a spot near home, a Raise planned and a Grader put on it, Back to automatic.
      const o = run(d, `
        const me = ME, P = S.players[me], L = getE(P.lander), gs = S.bots.filter((u) => !u.dead && u.owner === me && BOTS[u.type].grader).sort((a, b) => a.id - b.id);
        if (!gs.length) return null;
        const k = ((S.tick / 120) | 0) % 3, g = gs[(S.tick / 360 | 0) % gs.length];
        if (k === 0) { for (let r = 4; r < 9; r++) for (let a = 0; a < 16; a++) { const i = Math.round(L.x + r * Math.cos(a * 0.4)), j = Math.round(L.y + r * Math.sin(a * 0.4)); if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)]) return ['grader', [[g.id], { i, j }]]; } return null; }
        if (k === 1) { const s = S.buildings.find((b) => !b.dead && b.owner === me && b.tf && !b.built); if (s) return ['grader', [[g.id], { site: s.id }]];
          for (let r = 3; r < 9; r++) for (let a = 0; a < 16; a++) { const i = Math.round(L.x + r * Math.cos(a * 0.4)), j = Math.round(L.y + r * Math.sin(a * 0.4)); if (inMap(i, j) && S.owner[tIdx(i, j)] === me && !tfJob(me, 'raise', tIdx(i, j)).why) return ['terraform', ['raise', [tIdx(i, j)], 0]]; } return null; }
        return ['grader', [[g.id], { auto: 1 }]];`);
      if (o) { d.__api.MP.order(o[0], o[1]); orders++; }
    }
    for (let k = 0; k < 2; k++) {
      const d = devs[k], t = d.__api.getS().tick;
      if (t % 30 === 0 && !prints[k].has(t)) prints[k].set(t, d.__api.hashState());
    }
    checks = [...prints[1].keys()].filter((t) => prints[0].has(t)).length;
  }
  for (const [t, h] of prints[1]) { if (prints[0].has(t) && prints[0].get(t) !== h) bad++; }
  check(`two devices giving Grader orders stay in step (${checks} seconds compared, ${orders} orders)`, checks >= 60 && bad === 0 && orders >= 20 && devs.every((d) => !d.__api.MP.desyncs), { checks, bad, orders, desyncs: devs.map((d) => d.__api.MP.desyncs) });
  check('and the orders took: Graders waiting on spots, and at work on sites given by hand', seen.post > 5 && seen.job > 5 && seen.work > 0, seen);
}

console.log(fails ? `\ngrader-hand: ${fails} FAILED` : '\ngrader-hand: all passed');
process.exit(fails ? 1 : 0);

// Headless checks for rail signals, double track and level crossings (the owner's ask of Nov 29 2026), with the real
// game code on a flat test strip:
//  1. Double track by dragging: track laid beside track runs on its own and joins it only at its ends (a passing loop);
//     a line crossing a line still crosses it; a branch running into a double track joins both lines.
//  2. Blocking: one train to a section; a train leaving a station waits in it while another is on the line ahead, and
//     the two never run into each other.
//  3. Head-on: two trains meeting on a single line sort themselves out (one backs into a station and lets the other by),
//     and both arrive.
//  4. A passing loop: two trains coming towards each other pass in it, side by side, neither giving way.
//  5. Signals: a Signal splits a section (Paths → Signals: ORDERS.railSignal, paid and refunded), and with Signals on
//     double track, four trains carry about what they did when trains passed through each other.
//  6. A level crossing turns red (and its barriers down) while a train comes, and a truck on the road waits for it.
//  7. Collisions: what's on the track is wrecked, and the train takes damage by its size (less armoured); a Road Train
//     or Crawler stops it a moment.
//  8. No deadlock: many trains on random runs between three stations over single track with loops and over the double
//     track the rival lays (aiRailLoop), for ten minutes: every train keeps arriving, none stuck.
// 10. The rival builds a line to its far cluster, runs trains on it and lays passing loops when they wait.
//  9. Save and load: a game saved with trains claiming sections and one standing aside loads and plays on to the same
//     hash as the game played straight through; an older save (no Signals, no rail state) loads.
// Run: node tools/rail-signals-test.js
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

// A flat strip of open ground (rows 2..20, the whole width of a Huge map) held by colony 0, and helpers.
const STRIP = (mode = 'colony') => `
  newGame({ seed: 5, mode: '${mode}', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
  if (S.players[1]) S.players[1].aiT = 1e9;
  for (const u of S.bots) if (BOTS[u.type].rail) u.dead = true;
  for (let j = 2; j <= 20; j++) for (let i = 1; i <= 58; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; S.road[t] = 0; }
  const line = (x0, x1, j) => { for (let i = x0; i <= x1; i++) setRail(tIdx(i, j), true, 0); };
  const station = (i, j) => addBuilding(0, 'station', i, j, true);
  const train = (st) => { const u = addBot(0, 'freight', st.x, st.y + 1); u.bat = 100; enterBuilding(u, st); return u; };
  const onLine = (i, j) => { const u = addBot(0, 'freight', i, j); u.bat = 100; return u; };
  const send = (u, st) => { u.task = { type: 'home', bld: st.id }; return goTo(u, st.x, st.y); };
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const gap = (a, b) => (a.inside || b.inside || a.dead || b.dead ? 99 : Math.sqrt(dist2(a.x, a.y, b.x, b.y)));
  Object.assign(globalThis, { line, station, train, onLine, send, step, gap });
`;

// ---- 1. Double track by dragging
{
  const r = run(mk(), `${STRIP()}
    const y = 6;
    line(5, 30, y); line(10, 20, y + 1); // (a line, and a loop beside it)
    line(25, 25, 3); line(25, 25, 4); line(25, 25, 5); line(25, 25, 7); line(25, 25, 8); // (a line crossing it from north to south)
    line(25, 25, 9);
    line(40, 52, 12); line(40, 52, 13); line(46, 46, 14); line(46, 46, 15); // (a double track, and a branch off it)
    const n = (i, j) => railNbrs(tIdx(i, j)).map((t) => [t % S.W, (t / S.W) | 0]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return { mid: n(15, y + 1), end: n(10, y + 1), main: n(15, y), cross: n(25, y), branch: n(46, 13), dbl: n(46, 12) };
  `);
  check('double track: a line dragged beside a line runs on its own (no join in the middle)', JSON.stringify(r.mid) === JSON.stringify([[14, 7], [16, 7]]) && JSON.stringify(r.main) === JSON.stringify([[14, 6], [16, 6]]), r);
  check('double track: the loop joins the line at its ends', JSON.stringify(r.end) === JSON.stringify([[10, 6], [11, 7]]), r);
  check('double track: a line crossing a single line still crosses it', r.cross.length === 4, r);
  check('double track: a branch running into a double track joins both lines there (a crossover where it meets them)', JSON.stringify(r.branch) === JSON.stringify([[45, 13], [46, 12], [46, 14], [47, 13]]) && JSON.stringify(r.dbl) === JSON.stringify([[45, 12], [46, 13], [47, 12]]), r);
}

// ---- 2. Blocking
{
  const r = run(mk(), `${STRIP()}
    const y = 6; line(3, 45, y);
    const A = station(3, y - 1), B = station(45, y - 1);
    const t1 = onLine(8, y), t2 = train(A);
    send(t1, B); send(t2, B);
    let waitedIn = 0, min = 99;
    step(40, () => { if (t2.inside && t2.path) waitedIn += SIM_STEP; min = Math.min(min, gap(t1, t2)); return !t1.task && !t2.task; });
    return { waitedIn, min, t1: !t1.task, t2: !t2.task, B: [t1.inside === B.id, t2.inside === B.id] };
  `);
  check('blocking: the train behind waits in its station while the line ahead is taken', r.waitedIn > 3, r);
  check('blocking: both arrive, and never run into each other', r.t1 && r.t2 && r.B[0] && r.B[1] && r.min > 2.5, r);
}

// ---- 3. Head-on on a single line
{
  const r = run(mk(), `${STRIP()}
    const y = 6; line(3, 45, y);
    const A = station(3, y - 1), B = station(45, y - 1);
    const t1 = onLine(10, y), t2 = onLine(38, y);
    send(t1, B); send(t2, A);
    let gave = 0, min = 99, done = -1;
    step(120, () => { if (t1.rev || t2.rev) gave = 1; min = Math.min(min, gap(t1, t2)); if (!t1.task && !t2.task) { done = S.time; return true; } return false; });
    return { gave, min, done, at: [t1.inside === B.id, t2.inside === A.id] };
  `);
  check('head-on: one train gives way (backs into a station) and both get where they were going', r.gave && r.done > 0 && r.at[0] && r.at[1], r);
  check('head-on: they stop short of each other', r.min >= 1.9, r);
}

// ---- 4. A passing loop
{
  const r = run(mk(), `${STRIP()}
    const y = 6; line(3, 45, y); line(20, 27, y + 1);
    const A = station(3, y - 1), B = station(45, y - 1);
    const t1 = onLine(8, y), t2 = onLine(40, y);
    send(t1, B); send(t2, A);
    let gave = 0, side = 0, min = 99, done = -1;
    step(60, () => {
      if (t1.rev || t2.rev) gave = 1;
      const g = gap(t1, t2); min = Math.min(min, g);
      if (g < 1.6 && Math.abs(t1.y - t2.y) > 0.9) side = 1; // (side by side, a line each)
      if (!t1.task && !t2.task) { done = S.time; return true; } return false;
    });
    return { gave, side, min, done };
  `);
  check('passing loop: the trains pass in it, side by side, and neither gives way', !r.gave && r.side && r.done > 0 && r.done < 25, r);
  check('passing loop: each keeps to its right-hand line', r.min >= 0.95, r);
}

// ---- 5. Signals
{
  const r = run(mk(), `${STRIP()}
    const y = 6; line(3, 45, y);
    station(3, y - 1); station(45, y - 1);
    const t = tIdx(24, y), L = getE(S.players[0].lander);
    for (const g in L.stock) L.stock[g] = 0;
    L.stock.alloy = 5;
    const b0 = railBlocks().blk[tIdx(23, y)] === railBlocks().blk[tIdx(24, y)];
    const put = applyOrder(0, 'railSignal', [24, y]);
    const b1 = railBlocks().blk[tIdx(23, y)] !== railBlocks().blk[tIdx(24, y)];
    const paid = 5 - (playerGoods(0).alloy || 0);
    const bad = applyOrder(0, 'railSignal', [24, y + 3]);
    const down = applyOrder(0, 'railSignal', [24, y]);
    return { b0, put, b1, paid, bad, down, back: playerGoods(0).alloy, b2: railBlocks().blk[tIdx(23, y)] === railBlocks().blk[tIdx(24, y)] };
  `);
  check('Signals: one splits the section it stands on, for its Alloy', r.b0 && r.put.on && !r.put.why && r.b1 && r.paid === 1, r);
  check('Signals: only on track; taken down, the section is one again and the Alloy is back', !!r.bad.why && r.down.on === false && r.b2 && r.back === 5, r);
}
const SHUTTLE = (layout, n, mins, nst = 2) => `${STRIP()}
  const y = 6; line(3, 56, y);
  if ('${layout}' === 'loops') { line(18, 25, y + 1); line(36, 43, y + 1); }
  if ('${layout}' === 'dsig') { line(5, 54, y + 1); for (let x = 14; x < 54; x += 10) { S.sig[tIdx(x, y)] = 0; S.sig[tIdx(x + 1, y + 1)] = 0; } S.sigVer++; }
  const sts = ${nst} === 3 ? [station(3, y - 1), station(30, y - 1), station(56, y - 1)] : [station(3, y - 1), station(56, y - 1)];
  if ('${layout}' === 'ai') { // (the rival's double track, laid by aiRailLoop beside its line)
    S.players[0].ai = true;
    const L0 = { line: [], loops: 0 }; for (let i = 4; i <= 55; i++) L0.line.push(tIdx(i, y));
    getE(S.players[0].lander).stock.cement = 999; getE(S.players[0].lander).stock.alloy = 999;
    aiRailLoop(0, L0, true); settlePlans();
    for (const t of L0.sigs || []) toggleSignal(0, t);
    S.players[0].ai = false;
  }
  const trains = [];
  for (let k = 0; k < ${n}; k++) trains.push(train(sts[k % sts.length]));
  let seed = 7, trips = 0, min = 99, gave = 0;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const to = new Map(), last = new Map();
  for (let k = 0; k < 30 * 60 * ${mins}; k++) {
    for (const u of trains) {
      if (u.task) continue;
      if (to.has(u.id) && u.inside === to.get(u.id)) { trips++; last.set(u.id, S.time); }
      let st; do { st = sts[Math.floor(rnd() * sts.length)]; } while (u.inside === st.id);
      to.set(u.id, st.id);
      if (!send(u, st)) u.task = null;
    }
    simStep(SIM_STEP);
    for (const u of trains) if (u.rev && !u.revSeen) { gave++; u.revSeen = 1; } else if (!u.rev) u.revSeen = 0;
    for (let a = 0; a < trains.length; a++) for (let b = a + 1; b < trains.length; b++) min = Math.min(min, gap(trains[a], trains[b]));
  }
  return { trips, perMin: trips / ${mins}, min, gave, lastAll: Math.min(...trains.map((u) => last.get(u.id) || 0)), end: S.time, dead: trains.filter((u) => u.dead).length,
    sigs: Object.keys(S.sig).length, rail: S.rail.reduce((n, v) => n + (v ? 1 : 0), 0) };
`;
{
  const r = run(mk(), SHUTTLE('dsig', 4, 6));
  check('Signals: four trains on double track with Signals run about 13 trips a minute (14 when trains ran through each other)', r.perMin >= 11 && r.min >= 0.9, r);
}

// ---- 6. A level crossing
{
  const r = run(mk(), `${STRIP()}
    const y = 10; line(3, 56, y);
    for (let j = 3; j <= 18; j++) setRoad(30, j, true, 0);
    computeZones();
    const A = station(3, y - 1), B = station(56, y - 1);
    const tr = onLine(6, y); send(tr, B);
    const tk = addBot(0, 'truck', 30, 4); tk.bat = 100;
    let red = 0, green0 = !railRed(tIdx(30, y)), waited = 0, go = false;
    step(25, () => {
      if (!go && S.time >= 3) { go = true; tk.task = { type: 'cover' }; goTo(tk, 30, 17); }
      if (railRed(tIdx(30, y))) red++;
      if (go && tk.path && Math.abs(tk.y - (y + 0.5)) < 2 && (tk.vel || 0) < 0.05) waited += SIM_STEP;
      return false;
    });
    return { green0, red, waited, truck: !tk.dead && Math.abs(tk.y - 17.5) < 0.1, after: !railRed(tIdx(30, y)), hits: S.railHits || 0, tr: tr.inside === B.id };
  `);
  check('level crossing: green, red while the train comes through, green again', r.green0 && r.red > 30 && r.after, r);
  check('level crossing: the truck waits at red and crosses after, untouched', r.waited > 0.5 && r.truck && !r.hits && r.tr, r);
}

// ---- 7. Collisions
{
  const out = {};
  for (const kind of ['worker', 'warbot', 'truck', 'roadtrain', 'crawler']) for (const arm of [0, 1]) {
    out[kind + arm] = run(mk(), `${STRIP()}
      const y = 10; line(3, 56, y);
      const B = station(56, y - 1);
      const tr = onLine(6, y); if (${arm}) { tr.armored = 1; tr.maxHp += TRAIN_ARMOR.hp; tr.hp += TRAIN_ARMOR.hp; }
      send(tr, B);
      const v = addBot(1, '${kind}', 30, y); v.bat = 100; // (an enemy's, out of Ammo: a train spares its own colony's, railFriend, see tools/rail-riders-safe-test.js)
      const hp0 = tr.hp; let stop = 0;
      step(28, () => { if (!v.dead) { v.x = 30.5; v.y = y + 0.5; v.path = null; v.task = null; v.idleT = 0; v.ammo = 0; } if (tr.rstop > S.time) stop = 1; return false; });
      return { wrecked: !!v.dead, took: Math.round((hp0 - tr.hp) * 100) / 100, stop, hits: S.railHits || 0, arrived: tr.inside === B.id };
    `);
  }
  const H = { worker: 1.5, warbot: 4, truck: 9, roadtrain: 16, crawler: 16 };
  for (const kind in H) {
    const a = out[kind + 0], b = out[kind + 1];
    check(`collision: an enemy ${kind} on the track is wrecked, the train takes ${H[kind]} (${Math.round(H[kind] * 0.6 * 100) / 100} armoured)${kind === 'roadtrain' || kind === 'crawler' ? ' and stops' : ''}`,
      a.wrecked && b.wrecked && a.took === H[kind] && Math.abs(b.took - H[kind] * 0.6) < 1e-9 && a.hits === 1 && a.arrived && !!a.stop === (kind === 'roadtrain' || kind === 'crawler'), { a, b });
  }
}

// ---- 8. No deadlock
for (const [layout, n, nst] of [['loops', 4, 3], ['loops', 6, 2], ['ai', 6, 2], ['single', 3, 3]]) {
  const r = run(mk(), SHUTTLE(layout, n, 10, nst));
  check(`no deadlock: ${n} trains, ${layout === 'ai' ? 'the rival\'s double track' : layout === 'loops' ? 'two passing loops' : 'single track'}, ${nst} stations, 10 minutes: every train keeps arriving`,
    r.trips >= 25 && r.lastAll > r.end - 150 && !r.dead && r.min >= 0.55 && (layout !== 'ai' || r.sigs >= 6), r);
}

// ---- 9. Save and load
{
  const c = mk();
  const r = run(c, `${STRIP()}
    const y = 6; line(3, 45, y);
    const A = station(3, y - 1), B = station(45, y - 1);
    S.sig[tIdx(30, y)] = 0; S.sigVer++;
    const ts = [onLine(10, y), onLine(38, y), train(A), train(B)];
    send(ts[0], B); send(ts[1], A); send(ts[2], B); send(ts[3], A);
    let k = 0;
    while (k < 30 * 60 && !(S.bots.some((u) => u.rev) && S.bots.some((u) => u.resv && u.resv.length))) { simStep(SIM_STEP); k++; }
    const pick = () => S.bots.filter((u) => BOTS[u.type].rail).map((u) => [u.id, u.resv || null, u.rtail || null, u.rev || null, u.rwait || 0]);
    return { json: serializeGame(), rail: pick(), rev: S.bots.some((u) => u.rev), resv: S.bots.some((u) => u.resv) };
  `);
  // (Two loads of the save, each in a fresh game, play on alike; the trains' sections, wagons and standing aside come
  // back as they were. That a loaded game hashes and plays on as the one it was saved from, trains and all, is
  // tools/save-hash-test.js: this strip's ground is set by hand, its walkable areas not worked out again.)
  const load = () => run(mk(), `deserializeGame(${JSON.stringify(r.json)});
    const rail = S.bots.filter((u) => BOTS[u.type].rail).map((u) => [u.id, u.resv || null, u.rtail || null, u.rev || null, u.rwait || 0]);
    const hs = []; for (let q = 0; q < 30 * 60; q++) { simStep(SIM_STEP); if (q % 150 === 0) hs.push(hashState()); }
    return { rail, hs, done: S.bots.filter((u) => BOTS[u.type].rail && !u.task).length };`);
  const a = load(), b = load();
  check('save and load: saved mid-run (trains claiming sections, one standing aside), the trains\' rail state comes back as it was', r.rev && r.resv && JSON.stringify(a.rail) === JSON.stringify(r.rail), { rev: r.rev, resv: r.resv });
  check('save and load: two loads of it play on to the same hashes, and every train arrives', JSON.stringify(a.hs) === JSON.stringify(b.hs) && a.done === 4, { a: a.hs, b: b.hs, done: a.done });
  // An older save: no Signals, no rail state on the trains: it loads, gets its automatic signals and runs.
  const r3 = run(mk(), `
    const o = JSON.parse(${JSON.stringify(r.json)});
    delete o.sig; delete o.sigVer; delete o.railHits;
    for (const u of o.bots) { delete u.resv; delete u.rtail; delete u.rwait; delete u.rwaitT; delete u.rev; delete u.rstop; }
    deserializeGame(JSON.stringify(o));
    const ts = S.bots.filter((u) => BOTS[u.type].rail);
    for (let q = 0; q < 30 * 90; q++) simStep(SIM_STEP);
    return { n: ts.length, sig: !!S.sig && typeof S.sig === 'object', done: ts.filter((u) => !u.task).length };
  `);
  check('save and load: an older save (no Signals, no rail state) loads, gets its automatic signals and runs', r3.n === 4 && r3.sig && r3.done === 4, r3);
}

// ---- 10. The rival's railway (aiRail): a far working cluster and goods to spare, and it lays a line, runs trains on it
// and, when they wait at red, lays passing loops beside it.
{
  const r = run(mk(), `
    newGame({ seed: 5, mode: 'colony', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
    const P = S.players[0], L = getE(P.lander), fy = L.y - 14, fx = L.x - 18;
    for (let j = fy - 4; j <= L.y + 3; j++) for (let i = fx - 4; i <= L.x + 3; i++) {
      if (!inMap(i, j)) continue; const t = tIdx(i, j); if (S.bAt[t]) continue;
      S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; S.decor[t] = 0;
    }
    for (let i = L.x - 6; i <= L.x - 1; i++) setRoad(i, L.y + 1, true, 0);
    computeZones();
    const D = addBuilding(0, 'depot', fx, fy, true);
    for (const [a, b] of [[2, 1], [-2, 1], [2, -1]]) addBuilding(0, 'kiln', fx + a, fy + b, true);
    for (const g of ['cement', 'alloy', 'chip']) L.stock[g] = 400;
    S.time = AI_RAIL.from + 40;
    const think = () => { P.lastRail = -999; aiRail(0, playerBuildings(0), L); };
    think();
    if (!P.rail) return { line: 0 };
    const line = P.rail.line.length, a = getE(P.rail.a), b = getE(P.rail.b), touches = Math.max(Math.abs(b.x - D.x), Math.abs(b.y - D.y)) <= 1;
    for (const st of [a, b]) { st.progress = 1; completeBuilding(st); st.stock.alloy = 20; st.stock.chip = 20; } // (built at once: the test is the line)
    for (let k = 0; k < 30 * 140; k++) { simStep(SIM_STEP); if (k % 300 === 0) think(); }
    const laid = P.rail.line.every((t) => S.rail[t]), trains = S.bots.filter((u) => !u.dead && u.owner === 0 && BOTS[u.type].rail).length;
    const goods = b.ln ? b.ln.g.reduce((x, y) => x + y, 0) : 0;
    // Its trains wait a lot at red: a passing loop, then another.
    for (let n = 0; n < 2; n++) { P.railWait = (P.railWait || 0) + 9999; P.rail.wt = S.time - 60; think(); for (let k = 0; k < 30 * 10; k++) simStep(SIM_STEP); }
    let beside = 0; for (const t of P.rail.line) for (const d of [1, -1, S.W, -S.W]) if (S.rail[t + d] && railBeside(t, t + d)) beside++;
    const before = S.railHits || 0;
    for (let k = 0; k < 30 * 120; k++) { simStep(SIM_STEP); if (k % 300 === 0) think(); }
    const stuck = S.bots.filter((u) => !u.dead && BOTS[u.type].rail && !u.inside && (u.rwaitT || 0) > 30).length;
    return { line, touches, laid, trains, goods, loops: P.rail.loops, beside, stuck, goods2: b.ln ? b.ln.g.reduce((x, y) => x + y, 0) : 0, hits: (S.railHits || 0) - before };
  `);
  check('the rival lays a line to its far cluster (a station touching its far Depot) and runs Freight Trains on it', r.line > 15 && r.touches && r.laid && r.trains >= 2 && r.goods > 0, r);
  check('the rival lays passing loops beside its line when its trains wait at red; none is left stuck', r.loops === 2 && r.beside >= 8 && !r.stuck && !r.hits, r);
}

console.log(fails ? `${fails} FAILED` : 'All rail signal checks passed.');
process.exit(fails ? 1 : 0);

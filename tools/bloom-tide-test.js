// The Bloom tide (BLOOM_TIDE in js/defs.js, tideTick and friends in js/sim.js), the owner's spec of Dec 12 2026:
// its clock from the seed, the same patches for every colony on open ground of their own land, roads and track closed,
// building blocked, half speed across it, spreading to 5x5 at most, fading after 15 minutes, a Torch and a Harvester
// clearing it (the Harvester for Fiber), an Atmosphere Engine's circle at Rain kept clear, and a save that loads with
// the same hash and plays on in step. Run: node tools/bloom-tide-test.js   (about a minute)
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const modules = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'scenarios', 'landmarks', 'city', 'walker', 'dam'];
const script = new vm.Script(modules.map((m) => fs.readFileSync(path.join(ROOT, 'js', m + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  script.runInContext(c);
  return c;
};
const run = (c, code) => vm.runInContext(`(() => { ${code} })()`, c);
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const START = (seed, extra = '') => `newGame({ shape: 0, seed: ${seed}, players: 2, mode: 'versus', difficulty: 'normal', biome: 'alien', events: true, murmur: 'off'${extra} });`;
// (helpers in the game's own context: a patch laid by hand, time run on)
const HELP = `
  globalThis.mkPatch = (o, x, y, r, force) => {
    const tiles = [];
    for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++) { const t = tIdx(i, j); if (force || tideTileOk(t)) tiles.push(t); }
    const P = { id: S.bt.id++, o, x, y, r, t0: S.time, cut: 0, tiles };
    S.bt.ps.push(P); tideChanged(new Set(tiles));
    return P;
  };
  globalThis.runFor = (s) => { const T = S.time + s; while (S.time < T && S.winner < 0) simStep(SIM_STEP); };
  globalThis.openSpot = (x0, y0, r, min) => {
    for (let d = min || 3; d < 40; d++) for (let j = y0 - d; j <= y0 + d; j++) for (let i = x0 - d; i <= x0 + d; i++) {
      if (Math.max(Math.abs(i - x0), Math.abs(j - y0)) !== d) continue;
      let ok = true;
      for (let b = j - r - 1; b <= j + r + 1 && ok; b++) for (let a = i - r - 1; a <= i + r + 1 && ok; a++) ok = inMap(a, b) && tideTileOk(tIdx(a, b)) && !S.road[tIdx(a, b)] && S.zone[tIdx(a, b)] === S.zone[tIdx(x0, y0)];
      if (ok) return [i, j];
    }
    return null;
  };
`;

// 1. The clock: from the seed, the same on every device; the first at about 12 minutes, then every 10 to 15.
{
  const a = mk(), b = mk(), c = mk();
  run(a, START(11)); run(b, START(11)); run(c, START(12));
  const ta = JSON.parse(run(a, 'return JSON.stringify([S.bt.next, tideGap(1), tideGap(2), tideGap(3)]);'));
  const tb = JSON.parse(run(b, 'return JSON.stringify([S.bt.next, tideGap(1), tideGap(2), tideGap(3)]);'));
  const tc = JSON.parse(run(c, 'return JSON.stringify([S.bt.next, tideGap(1), tideGap(2), tideGap(3)]);'));
  check('tide timing: the same seed, the same clock', JSON.stringify(ta) === JSON.stringify(tb), [ta, tb]);
  check('tide timing: the first at about 12 minutes (690-750 s)', ta[0] >= 690 && ta[0] <= 750 && tc[0] >= 690 && tc[0] <= 750, [ta[0], tc[0]]);
  check('tide timing: gaps of 10 to 15 minutes', [...ta.slice(1), ...tc.slice(1)].every((g) => g >= 600 && g <= 900), [ta, tc]);
  check('tide timing: another seed, another clock', JSON.stringify(ta) !== JSON.stringify(tc), [ta, tc]);
  const off = mk(); run(off, START(11, ', bloomTide: false'));
  const desert = mk(); run(desert, `newGame({ shape: 0, seed: 11, players: 2, mode: 'versus', biome: 'desert', events: true, murmur: 'off' });`);
  const noEv = mk(); run(noEv, `newGame({ shape: 0, seed: 11, players: 2, mode: 'versus', biome: 'alien', murmur: 'off' });`);
  check('only on the Bloom, with Planetary events and the Bloom tide on', !run(off, 'return !!S.bt;') && !run(desert, 'return !!S.bt;') && !run(noEv, 'return !!S.bt;'));
  // The warning a minute ahead, then the tide.
  run(a, HELP + 'S.bt.next = S.time + 62; runFor(3);');
  check('the warning a minute ahead', run(a, 'return S.bt.warned === 1 && S.bt.n === 0 && S.msgs.some((m) => /The Bloom is rising/.test(m.text));'));
  run(a, 'runFor(61);');
  const r = JSON.parse(run(a, `return JSON.stringify({ n: S.bt.n, next: S.bt.next, t: S.time, per: [0, 1].map((p) => S.bt.ps.filter((P) => P.o === p).map((P) => P.tiles.length)),
    onB: S.bt.ps.some((P) => P.tiles.some((t) => S.bAt[t])), land: S.bt.ps.every((P) => P.tiles.every((t) => S.owner[t] === P.o)),
    msg: S.msgs.some((m) => /The Bloom tide is in/.test(m.text) && Number.isFinite(m.x)) });`));
  check('the tide came, and the next is 10-15 minutes on', r.n === 1 && r.next - r.t >= 595 && r.next - r.t <= 900, r);
  check('equal patches per colony (3 or 4, 3x3 each)', r.per[0].length === r.per[1].length && r.per[0].length >= 3 && r.per[0].length <= 4 && [...r.per[0], ...r.per[1]].every((n) => n === 9), r.per);
  check('no patch on a building, all on the colony\'s own land', !r.onB && r.land, r);
  check('a message on the tide, with a place to jump to', r.msg);
}

// 2. Roads, track, building, walking speed, spreading and fading, on a patch laid by hand.
{
  const c = mk();
  run(c, START(21) + HELP);
  // A road tile out from the Command Base, with a patch over it.
  const road = JSON.parse(run(c, `const L = getE(S.players[0].lander);
    let best = -1, bd = Infinity;
    for (let t = 0; t < S.W * S.H; t++) if (S.road[t] && !S.bAt[t]) { const d = dist2(t % S.W, (t / S.W) | 0, L.x, L.y); if (d > 9 && d < bd) { bd = d; best = t; } }
    if (best < 0) return 'null';
    const i = best % S.W, j = (best / S.W) | 0;
    const before = roadLike(best);
    mkPatch(0, i, j, 1, true);
    globalThis.ROADT = best;
    return JSON.stringify({ t: best, i, j, before, after: roadLike(best), net: roadNet().comp ? 1 : 0 });`));
  check('roads blocked: a road under the tide is closed to traffic', road && road.before === true && road.after === false, road);
  // Track: two track tiles side by side join, and don't under the tide.
  const rail = JSON.parse(run(c, `const L = getE(S.players[0].lander), sp = openSpot(L.x, L.y, 1, 6);
    const a = tIdx(sp[0], sp[1]), b = tIdx(sp[0] + 1, sp[1]);
    S.rail[a] = 1; S.rail[b] = 1; S.railVer = (S.railVer || 0) + 1;
    const before = railStep(a, b);
    mkPatch(0, sp[0], sp[1], 0, true);
    const after = railStep(a, b);
    S.rail[a] = 0; S.rail[b] = 0; S.railVer++;
    return JSON.stringify({ before, after });`));
  check('rail blocked: track under the tide is closed', rail.before === true && rail.after === false, rail);
  // Building on it.
  const bld = JSON.parse(run(c, `const L = getE(S.players[0].lander), sp = openSpot(L.x, L.y, 1, 4);
    const free = canPlace(0, 'harvester', sp[0], sp[1]);
    const P = mkPatch(0, sp[0], sp[1], 1);
    const on = canPlace(0, 'harvester', sp[0], sp[1]);
    globalThis.SP = sp; globalThis.PID = P.id;
    return JSON.stringify({ free: free.ok || free.reason, on: on.ok, why: on.reason });`));
  check('building blocked on a patch', bld.on === false && /Bloom tide/.test(bld.why), bld);
  // Half speed for a robot on foot on it.
  const sp = JSON.parse(run(c, `const u = addBot(0, 'worker', SP[0] + 0.5, SP[1] + 0.5), v = addBot(0, 'worker', SP[0] + 8.5, SP[1] + 0.5);
    const off = tideAt(tIdx(SP[0] + 8, SP[1])) ? -1 : speedMul(v);
    const r = JSON.stringify({ on: speedMul(u), off, slow: tideSlow(u) });
    u.dead = true; v.dead = true;
    return r;`));
  check('half-speed walking across a patch', sp.slow === 0.5 && Math.abs(sp.on / sp.off - 0.5) < 1e-9, sp);
  // Spreading: a ring after 2 minutes, never past 5x5, never onto a building.
  const g = JSON.parse(run(c, `const P = S.bt.ps.find((q) => q.id === PID), n0 = P.tiles.length;
    runFor(125); const n1 = P.tiles.length, r1 = P.r;
    runFor(250); const n2 = P.tiles.length, r2 = P.r;
    return JSON.stringify({ n0, n1, r1, n2, r2, box: P.tiles.every((t) => Math.abs(t % S.W - P.x) <= 2 && Math.abs(((t / S.W) | 0) - P.y) <= 2), onB: P.tiles.some((t) => S.bAt[t]) });`));
  check('spread to 5x5 at most, never onto a building', g.n0 === 9 && g.r1 === 2 && g.n1 > 9 && g.n1 <= 25 && g.r2 === 2 && g.n2 <= 25 && g.box && !g.onB, g);
  // Fading 15 minutes after it came.
  const f = JSON.parse(run(c, `const P = S.bt.ps.find((q) => q.id === PID), t0 = P.t0;
    P.t0 = S.time - 895; runFor(3); const still = S.bt.ps.some((q) => q.id === PID);
    runFor(4); const gone = !S.bt.ps.some((q) => q.id === PID);
    return JSON.stringify({ still, gone, t0 });`));
  check('fade at 15 minutes', f.still && f.gone, f);
  // Over a road or track it fades sooner: those tiles 5 minutes after it came, the rest still there.
  const rf = JSON.parse(run(c, `for (const P of S.bt.ps.slice()) { P.tiles = []; } runFor(1);
    const P = mkPatch(0, ROADT % S.W, (ROADT / S.W) | 0, 1, true), n = P.tiles.length, road = P.tiles.filter((t) => S.road[t]).length;
    P.t0 = S.time - 296; runFor(2); const shut = !!tideAt(ROADT) && !roadLike(ROADT);
    runFor(4); const open = !tideAt(ROADT) && roadLike(ROADT), left = S.bt.ps.includes(P) ? P.tiles.length : 0;
    return JSON.stringify({ n, road, shut, open, left, onRoad: P.tiles.filter((t) => S.road[t]).length });`));
  check('over a road: those tiles fade at 5 minutes, the rest stays', rf.shut && rf.open && rf.road > 0 && rf.left > 0 && rf.onRoad === 0, rf);
}

// 3. Clearing: a Torch burns a patch; a Harvester cuts one for Fiber; an Engine's circle at Rain keeps it clear.
{
  const c = mk();
  run(c, START(31) + HELP);
  const tr = JSON.parse(run(c, `const L = getE(S.players[0].lander), sp = openSpot(L.x, L.y, 1, 5);
    const P = mkPatch(0, sp[0], sp[1], 1), u = addBot(0, 'torch', L.x + 0.5, L.y + 1.5);
    const r = orderTideBurn(0, [u.id], sp[0], sp[1]);
    const t0 = S.time; runFor(40);
    return JSON.stringify({ n: r.n, why: r.why, left: (S.bt.ps.find((q) => q.id === P.id) || { tiles: [] }).tiles.length, cut: S.players[0].stats.tideCut || 0, patches: S.players[0].stats.tidePatches || 0, task: u.task && u.task.type });`));
  check('Torch clears a patch', tr.n === 1 && tr.left === 0 && tr.cut >= 1 && tr.patches === 1, tr);
  // A Harvester, staffed by the colony's own Workers, with a patch in its reach.
  const hv = JSON.parse(run(c, `const L = getE(S.players[0].lander);
    const h = preBuild(0, 'harvester', L.x + 4, L.y + 4, { road: true });
    if (!h) return '"no spot"';
    let sp = null;
    for (let d = 2; d <= 4 && !sp; d++) for (let j = h.y - d; j <= h.y + d && !sp; j++) for (let i = h.x - d; i <= h.x + d && !sp; i++) {
      let ok = true;
      for (let b = j - 1; b <= j + 1 && ok; b++) for (let a = i - 1; a <= i + 1 && ok; a++) ok = inMap(a, b) && tideTileOk(tIdx(a, b)) && dist2(a, b, h.x, h.y) <= 25 && S.owner[tIdx(a, b)] === 0;
      if (ok) sp = [i, j];
    }
    if (!sp) return '"no patch spot"';
    const P = mkPatch(0, sp[0], sp[1], 1);
    const cut0 = S.players[0].stats.tideCut || 0, fib = () => (S.players[0].made && S.players[0].made.fiber) || 0;
    const f0 = fib();
    runFor(90);
    return JSON.stringify({ left: (S.bt.ps.find((q) => q.id === P.id) || { tiles: [] }).tiles.length, cut: (S.players[0].stats.tideCut || 0) - cut0, fiber: fib() - f0, staffed: !!h.staff, status: h.status });`));
  check('Harvester clears and gains Fiber (2 a tile)', hv.cut >= 2 && hv.fiber >= 2 * hv.cut && hv.left < 9, hv);
  // An Engine at Rain: no patch lands in its circle, and one there withers.
  const ae = JSON.parse(run(c, `const L = getE(S.players[0].lander);
    for (const b of S.buildings) if (!b.dead && b.owner === 0 && b.type === 'harvester') b.paused = true;
    const sp = openSpot(L.x, L.y, 1, 6), P = mkPatch(0, sp[0], sp[1], 1);
    const e = addBuilding(0, 'atmos', sp[0] - 3, sp[1] - 3, true);
    e.aeStage = 2; e.aeP = ATMOS.r[1]; e.aeT = ATMOS.stages[1]; e.working = true;
    simStep(SIM_STEP);
    const c0 = bCentre(e), inside = P.tiles.every((t) => atmosAt((t % S.W) + 0.5, ((t / S.W) | 0) + 0.5) >= 2);
    runFor(12);
    const left = (S.bt.ps.find((q) => q.id === P.id) || { tiles: [] }).tiles.length;
    S.bt.next = S.time + 1; runFor(3);
    const R = ATMOS.r[1], landed = S.bt.ps.filter((q) => q.t0 >= S.time - 3).some((q) => q.tiles.some((t) => dist2((t % S.W) + 0.5, ((t / S.W) | 0) + 0.5, c0.x, c0.y) <= R * R));
    return JSON.stringify({ inside, left, landed, rose: S.bt.n });`));
  check('Engine circle stays clear (withers what is there, nothing lands there)', ae.inside && ae.left === 0 && !ae.landed && ae.rose >= 1, ae);
}

// 4. A save in the middle of a tide loads with the same hash and plays on in step; an older save without one loads.
{
  const a = mk();
  run(a, START(41) + HELP + `S.bt.next = S.time + 2; runFor(30);`);
  const json = run(a, 'return serializeGame();');
  const h0 = run(a, 'return hashState() >>> 0;');
  const b = mk(); b.SAVE = json; run(b, 'deserializeGame(SAVE); delete globalThis.SAVE;');
  check('save/reload keeps the same hash', run(b, 'return hashState() >>> 0;') === h0 && run(b, 'return S.bt.ps.length;') > 0, [h0, run(b, 'return hashState() >>> 0;')]);
  run(a, 'globalThis.runFor = (s) => { const T = S.time + s; while (S.time < T && S.winner < 0) simStep(SIM_STEP); }; runFor(150);');
  run(b, 'globalThis.runFor = (s) => { const T = S.time + s; while (S.time < T && S.winner < 0) simStep(SIM_STEP); }; runFor(150);');
  check('the loaded game plays on in step (150 s, through the spreading)', run(a, 'return hashState() >>> 0;') === run(b, 'return hashState() >>> 0;'));
  const o = JSON.parse(json); delete o.bt;
  const old = mk(); old.SAVE = JSON.stringify(o);
  let ok = true; try { run(old, 'deserializeGame(SAVE); simStep(SIM_STEP);'); } catch (e) { ok = false; }
  check('an old save (no tide) loads and plays', ok && !run(old, 'return !!S.bt;'));
  const bad = JSON.parse(json); bad.bt.ps[0].tiles.push(-5);
  const v = mk(); v.SAVE = JSON.stringify(bad);
  let threw = false; try { run(v, 'deserializeGame(SAVE);'); } catch (e) { threw = true; }
  check('checkSave refuses a damaged tide', threw);
}

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);

// Headless checks for Graders (BOTS.grader, BATTERY.graderMove/graderWork, graderDispatch in js/sim.js): a free Grader
// near a Ramp site (Paths -> Ramps) with its goods in builds it, faster than a Worker, and a Worker still does when no
// Grader is free; a rival's Grader takes no Ramp; the work-rate scenario (a Fuel Station 15 tiles from a raised line of 8,
// a dug channel and a broken Ramp, and the same with a 5x5 flatten) done in about the time it should take, the Grader
// never driving most of the time nor setting off for a job it can't do and get back from on its charge; and the same game
// played twice coming out the same. Run: node tools/grader-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source, c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// ---- Ramps: a Grader nearby builds one; with none, a Worker does
const rampSrc = (grader, ai) => `
  newGame({ seed: 5, mode: 'colony', size: 1, rough: 2 });
  const L = getE(S.players[0].lander); L.stock.fuel = 40;
  ${ai ? 'S.players[0].ai = true;' : ''}
  let fsb = null;
  for (let d = 2; d < 6 && !fsb; d++) for (let j = L.y - d; j <= L.y + d && !fsb; j++) for (let i = L.x - d; i <= L.x + d && !fsb; i++) if (canPlace(0, 'charger', i, j).ok) fsb = addBuilding(0, 'charger', i, j, true);
  let rp = -1;
  for (let k = 0; k < S.W * S.H && rp < 0; k++) { const i = k % S.W, j = (k / S.W) | 0; if (dist2(i, j, fsb.x, fsb.y) < 100 && canPlace(0, 'ramp', i, j).ok) rp = k; }
  const g = ${grader ? "addBot(0, 'grader', fsb.x + 0.5, fsb.y + 1.5)" : 'null'};
  applyOrder(0, 'place', ['ramp', rp % S.W, (rp / S.W) | 0]);
  const site = getE(S.bAt[rp]);
  Object.assign(site.stock, siteCost(site));
  let by = null, t0 = -1, t1 = -1;
  for (let k = 0; k < 30 * 400 && !S.ramp[rp]; k++) {
    fsb.stock.fuel = 4; simStep(SIM_STEP);
    if (!by && site.builder) by = getE(site.builder).type;
    if (t0 < 0 && site.progress > 0) t0 = S.time;
  }
  return { rp, by, built: !!S.ramp[rp], ramp: S.ramp[rp], work: +(S.time - t0).toFixed(1) };
`;
const rg = run(mk(), rampSrc(true)), rw = run(mk(), rampSrc(false)), ra = run(mk(), rampSrc(true, true));
check('a free Grader near a Ramp site with its goods in takes it and builds it (the Ramp is there)', rg.by === 'grader' && rg.built && rg.ramp === 1, rg);
check('with no Grader, a Worker builds the Ramp as before', rw.by === 'worker' && rw.built && rw.ramp === 1, rw);
check('a Grader builds a Ramp faster than a Worker (BOTS.grader.rate)', rg.work < rw.work, { grader: rg.work, worker: rw.work });
check('a rival\'s Grader takes no Ramp: its Workers build it', ra.by === 'worker' && ra.built, ra);

// ---- the work-rate scenario (tools: the audit the tuning was measured with)
const scen = (flatten) => `
  const NOFLAT = ${!flatten};
  newGame({ seed: 5, mode: 'colony', size: 1, rough: 2 });
  const L = getE(S.players[0].lander); L.stock.stone = 400; L.stock.fuel = 40; L.stock.cement = 40; L.stock.fiber = 20;
  for (const u of S.bots) if (u.owner === 0 && u.type !== 'worker') u.dead = true;
  let fsb = null;
  for (let d = 2; d < 6 && !fsb; d++) for (let j = L.y - d; j <= L.y + d && !fsb; j++) for (let i = L.x - d; i <= L.x + d && !fsb; i++) if (canPlace(0, 'charger', i, j).ok) fsb = addBuilding(0, 'charger', i, j, true);
  const FX = fsb.x, FY = fsb.y;
  for (let a = 0; a < 8; a++) { const i = Math.round(FX + 13 * Math.cos(a * Math.PI / 4)), j = Math.round(FY + 13 * Math.sin(a * Math.PI / 4)); for (let d = 0; d < 3; d++) if (canPlace(0, 'outpost', i + d, j).ok) { addBuilding(0, 'outpost', i + d, j, true); break; } }
  computeTerritory();
  const near = (t, a, b) => { const d = Math.hypot(t % S.W - FX, ((t / S.W) | 0) - FY); return d >= a && d <= b; };
  const jobs = [];
  // flatten 5x5
  let flat = null;
  for (let t = 0; t < S.W * S.H && !flat; t++) {
    if (!near(t, 13, 17)) continue;
    const i = t % S.W, j = (t / S.W) | 0, rect = [];
    for (let y = j; y < j + 5; y++) for (let x = i; x < i + 5; x++) rect.push(tIdx(x, y));
    const e = S.elev[t]; let lv = 0, ok = true;
    for (const q of rect) { if (!inMap(q % S.W, (q / S.W) | 0) || S.terrain[q] !== T_GROUND || S.bAt[q] || S.road[q] || S.owner[q] !== 0) { ok = false; break; } lv += Math.abs(S.elev[q] - e); }
    if (ok && lv >= 6 && lv <= 14) flat = { rect, e, lv };
  }
  const used = new Set(flat ? flat.rect : []);
  // raise line of 8
  let line = null;
  for (let t = 0; t < S.W * S.H && !line; t++) {
    if (!near(t, 13, 17)) continue;
    const ts = []; for (let k = 0; k < 8; k++) ts.push(t + k);
    if (ts.every((q) => (q % S.W) >= (t % S.W) && !used.has(q) && !used.has(q - S.W) && !used.has(q + S.W) && S.terrain[q] === T_GROUND && !S.bAt[q] && !S.road[q] && S.owner[q] === 0 && S.elev[q] === S.elev[t] && S.elev[q] < 3 && !tfJob(0, 'raise', q).why)) line = ts;
  }
  for (const q of line || []) used.add(q);
  // ramp to break: build one in Paths ~15 away, then break it
  let rb = -1, rp = -1;
  for (let k = 0; k < S.W * S.H; k++) { const i = k % S.W, j = (k / S.W) | 0; if (near(k, 12, 18) && !used.has(k) && canPlace(0, 'ramp', i, j).ok) { if (rb < 0) rb = k; else if (rp < 0 && Math.hypot(i - rb % S.W, j - ((rb / S.W) | 0)) > 3) rp = k; } }
  const rbB = addBuilding(0, 'ramp', rb % S.W, (rb / S.W) | 0, false); completeRamp(rbB);
  // channel: shore tiles diggable, nearest distance to 15
  let ch = [];
  { let best = -1, bd = 1e9;
    for (let t = 0; t < S.W * S.H; t++) { if (S.terrain[t] !== T_GROUND || S.owner[t] !== 0 || used.has(t)) continue; const r = tfJob(0, 'dig', t); if (r.why) continue; const d = Math.abs(Math.hypot(t % S.W - FX, ((t / S.W) | 0) - FY) - 15); if (d < bd) { bd = d; best = t; } }
    if (best >= 0) { // walk away from water to grow a line of 10
      ch = [best]; let cur = best;
      for (let k = 0; k < 9; k++) { const n = tfSides(cur).find((q) => !ch.includes(q) && S.terrain[q] === T_GROUND && S.elev[q] === S.elev[best] && !S.bAt[q] && !S.road[q] && !used.has(q) && S.owner[q] === 0 && tfSides(q).every((z) => S.terrain[z] !== T_WATER || tfSides(cur).includes(z) || z === cur)); if (n === undefined) break; ch.push(n); cur = n; }
    } }
  const g = addBot(0, 'grader', FX + 0.5, FY + 1.5);
  const P = S.players[0];
  const r1 = flat && !NOFLAT ? applyOrder(0, 'terraform', ['flatten', flat.rect, flat.e]) : null;
  const r2 = applyOrder(0, 'terraform', ['raise', line]);
  const r3 = applyOrder(0, 'terraform', ['dig', ch]);
  const r4 = applyOrder(0, 'terraform', ['unramp', [rb]]);
  let rampSite = null;
  if (false) { applyOrder(0, 'place', ['ramp', rp % S.W, (rp / S.W) | 0]); rampSite = getE(S.bAt[rp]); }
  const sites = () => S.buildings.filter((b) => !b.dead && !b.built && (b.tf || (rampSite && b === rampSite))).length;
  const n0 = sites();
  const st = { charge: 0, work: 0, drive: 0, idle: 0 }, dr = { work: 0, drive: 0 }, trips = { n: 0 };
  let last = g.bat, lastTask = null, t0 = S.time, rampBy = null;
  for (let k = 0; k < 30 * 3600 && sites(); k++) {
    fsb.stock.fuel = 4; L.stock.stone = Math.max(L.stock.stone, 100);
    simStep(SIM_STEP);
    if (rampSite && !rampBy && rampSite.builder) rampBy = getE(rampSite.builder)?.type;
    const dt = SIM_STEP, in_ = g.inside && getE(g.inside), dB = last - g.bat; last = g.bat;
    const s = in_ && BDEFS[in_.type].charger ? 'charge' : g.busy ? 'work' : g.moved ? 'drive' : 'idle';
    st[s] += dt; if (dr[s] !== undefined && dB > 0) dr[s] += dB;
    const tt = g.task && g.task.type; if (tt === 'charge' && lastTask !== 'charge') trips.n++; lastTask = tt;
  }

  const T = S.time - t0;
  return { n0, left: sites(), minutes: +(T / 60).toFixed(2), share: Object.fromEntries(Object.entries(st).map(([k, v]) => [k, Math.round(100 * v / T)])), trips: trips.n, h: hashState() >>> 0 };
`;
const a = run(mk(), scen(false)), b = run(mk(), scen(true));
// (Before the Grader's tuning: 29.9 minutes for the first, 82% of it driving, and the second never done: the Grader set
// off for a site cut off behind its own work, turned back flat, and did it again for ever.)
check('a raised line of 8, a dug channel and a broken Ramp 15 tiles out: done in under 14 minutes, driving under 70% of it', a.n0 >= 10 && a.left === 0 && a.minutes < 14 && a.share.drive < 70, a);
check('with a 5x5 flatten as well: all done (no endless trips), in under 25 minutes', b.n0 >= 17 && b.left === 0 && b.minutes < 25, b);
const a2 = run(mk(), scen(false));
check('determinism: the same game played twice gives the same hash', a.h === a2.h, { h1: a.h, h2: a2.h });

console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);

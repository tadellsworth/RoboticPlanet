// Headless checks for Break Ramp (Terraform tool 'unramp': rampBreakJob, rampBreak in js/sim.js; aiRampMend and
// aiRampBreak in js/ai.js): a Grader digs out a Ramp of the map's and one built in Paths (its road goes with it), the
// step back to a cliff, routes, the road network and the areas worked out again, a robot on it stepping off and the
// Stone it yields; an enemy's Ramp in the enemy's land (the plan off the building layer and kept in the foe's land, a
// sortie under fire, the enemy's track torn up with it), the refusals (no Ramp, your own track on it, an ally's);
// the rival whose Ramp it was planning a new one there once it's calm; a save made mid-job loading and playing on the
// same; the same plan played twice coming out the same. Run: node tools/break-ramp-test.js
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

const HELP = `
  const charged = () => { for (const u of S.bots) if (u.type === 'grader') u.bat = 100; };
  const until = (fn, secs) => { for (let k = 0; k < 30 * secs && !fn(); k++) { if (k % 30 === 0) charged(); simStep(SIM_STEP); } return fn(); };
  const sites = () => S.buildings.filter((b) => !b.dead && b.tf && !b.built).length;
  // The Ramps of the map nearest (x, y) that player p could break now, with the tile up or down their step.
  const rampsNear = (p, x, y, ok) => { const out = []; for (let t = 0; t < S.W * S.H; t++) if (S.ramp[t] && !rampBreakJob(p, t).why && (!ok || ok(t))) out.push(t);
    return out.sort((a, b) => dist2(a % S.W, (a / S.W) | 0, x, y) - dist2(b % S.W, (b / S.W) | 0, x, y) || a - b); };
  const stepOf = (t) => tfSides(t).find((u) => S.terrain[u] === T_GROUND && Math.abs(S.elev[u] - S.elev[t]) === 1 && canStep(t, u));
  const len = (a, b) => { const r = findPath(a % S.W, (a / S.W) | 0, b % S.W, (b / S.W) | 0); return r ? r.length : -1; };
  // A free tile beside t on t's own level (where a Grader stands to work it).
  const beside = (t) => tfSides(t).find((u) => S.terrain[u] === T_GROUND && S.elev[u] === S.elev[t] && !S.bAt[u] && walkable(u));
  Object.assign(globalThis, { until, sites, rampsNear, stepOf, len, beside, charged });
`;

// ---- a map's Ramp and one built in Paths, dug out by your Grader
const own = run(mk(), `
  newGame({ seed: 5, mode: 'colony', size: 1, rough: 2 });
  ${HELP}
  const L = getE(S.players[0].lander); L.stock.stone = 50;
  const t = rampsNear(0, L.x, L.y)[0], u = stepOf(t);
  const before = { step: canStep(t, u), len: len(u, t), zone: S.zone[u] === S.zone[t] };
  // A road laid over it, and a robot standing on it.
  setRoad(t % S.W, (t / S.W) | 0, true, 0);
  const rv0 = S.roadVer, net0 = roadNet(0).comp[t];
  const w = addBot(0, 'worker', t % S.W + 0.5, ((t / S.W) | 0) + 0.5);
  w.task = { type: 'park', i: t % S.W, j: (t / S.W) | 0 };
  const g = addBot(0, 'grader', L.x, L.y + 2);
  const r = applyOrder(0, 'terraform', ['unramp', [t]]);
  const site = rampBreakAt(t), offMap = S.bAt[t] === 0, uf = !!(site && site.uf);
  // While it's planned the Ramp is still a way up.
  const open = canStep(t, u);
  until(() => !sites(), 240);
  const after = { ramp: S.ramp[t], road: S.road[t], step: canStep(t, u), len: len(u, t), tf: S.tfTiles[t], rv: S.roadVer > rv0, net: roadNet(0).comp[t] };
  const off = tIdx(Math.floor(w.x), Math.floor(w.y)) !== t || !w.task || w.task.type !== 'park';
  const crate = (S.loot || []).reduce((n, l) => n + (l.goods.stone || 0), 0);
  // A Ramp built in Paths (a road climbing the cliff), broken the same way.
  let rb = -1;
  for (let k = 0; k < S.W * S.H && rb < 0; k++) { const i = k % S.W, j = (k / S.W) | 0; if (dist2(i, j, L.x, L.y) < 400 && canPlace(0, 'ramp', i, j).ok) rb = k; }
  const b = addBuilding(0, 'ramp', rb % S.W, (rb / S.W) | 0, false); completeRamp(b);
  const built = { ramp: S.ramp[rb], road: S.road[rb] };
  const r2 = applyOrder(0, 'terraform', ['unramp', [rb]]);
  until(() => !sites(), 240);
  return { t, u, before, r, offMap, uf, open, after, off, crate, made: S.players[0].stats.tfunramp, rb, built, r2, after2: { ramp: S.ramp[rb], road: S.road[rb], pave: S.pave[rb], wown: S.wown[rb] },
    noRamp: rampBreakJob(0, tIdx(L.x, L.y + 3)).why };
`);
check('a Ramp of the map: planned off the building layer (still a way up while it waits), no sortie on your own', own.r.placed === 1 && own.offMap && !own.uf && own.open && own.before.step, own);
check('dug out: the step is a cliff again, the road on it gone, the ground marked for the save hash (S.tfTiles)', !own.after.ramp && !own.after.road && !own.after.step && own.after.tf === 1, own.after);
check('routes worked out again: the way up from the foot is longer or gone; the road network changed (roadVer, the tile off it)', (own.after.len === -1 || own.after.len > own.before.len) && own.after.rv && own.after.net < 0 && own.net0 !== null, { before: own.before, after: own.after });
check('a robot standing on it stepped off, and the dug earth came out as 2 Stone (TERRA.dug)', own.off && own.crate === 2 && own.made >= 1, own);
check('a Ramp built in Paths (a road tile) breaks the same way, its road with it', own.built.ramp === 1 && own.built.road === 1 && own.r2.placed === 1 && !own.after2.ramp && !own.after2.road && own.after2.pave === 0 && own.after2.wown === -1, own);
check('refused where there is no Ramp', /only a Ramp/.test(own.noRamp), own.noRamp);

// ---- an enemy's Ramp, in the enemy's land
const enemySrc = `
  newGame({ seed: 5, mode: 'versus', size: 1, difficulty: 'normal' });
  ${HELP}
  for (const P of S.players) P.ai = false;
  const L1 = getE(S.players[1].lander);
  globalThis.T = rampsNear(0, L1.x, L1.y, (q) => S.owner[q] === 1)[0];
`;
const en = run(mk(), `
  ${enemySrc}
  const t = T; if (t === undefined) return { none: true };
  const u = stepOf(t);
  setRoad(t % S.W, (t / S.W) | 0, true, 1); setRail(t, true, 1);
  const g = addBot(0, 'grader', beside(t) % S.W + 0.5, ((beside(t) / S.W) | 0) + 0.5);
  const r = applyOrder(0, 'terraform', ['unramp', [t]]);
  const site = rampBreakAt(t);
  computeTerritory(); // (the land it stands in is the foe's: the plan isn't lost to it)
  const kept = !!site && !site.dead, uf = !!(site && site.uf), offMap = S.bAt[t] === 0;
  // The enemy sees the plan: it's drawn for everyone (an Earthworks site of colony 0's on the list).
  const rv = S.railVer;
  until(() => !sites(), 240);
  return { t, u, r, kept, uf, offMap, ramp: S.ramp[t], road: S.road[t], rail: S.rail[t], step: canStep(t, u), railV: S.railVer > rv, msgs: S.msgs.filter((m) => m.p === 1).map((m) => m.text).slice(-3) };
`);
if (en.none) check('versus seed 5: a Ramp in the enemy\'s land to break', false, en);
else {
  check('an enemy\'s Ramp in its land can be planned: off the building layer, kept in the foe\'s land, a sortie (works under fire)', en.r.placed === 1 && en.kept && en.uf && en.offMap, en);
  check('dug out by your Grader: a cliff again, the enemy\'s road and track on it torn up', !en.ramp && !en.road && !en.rail && !en.step && en.railV, en);
}

const ref = run(mk(), `
  ${enemySrc}
  const L0 = getE(S.players[0].lander);
  const m = rampsNear(0, L0.x, L0.y)[0];
  setRail(m, true, 0);
  const track = rampBreakJob(0, m).why;
  S.teams = S.players.map(() => 0); // (all one team: the enemy's Ramp is an ally's now)
  const ally = rampBreakJob(0, T).why;
  return { track, ally };
`);
check('refused: your own track over it (take it up first), an ally\'s Ramp', /track runs over this Ramp/.test(ref.track) && /ally/.test(ref.ally), ref);

// ---- the rival whose Ramp it was plans a new one once it's calm
const mend = run(mk(), `
  ${enemySrc}
  const t = T; if (t === undefined) return { none: true };
  S.players[1].ai = true;
  const st = getE(S.players[1].lander); st.stock.cement = (st.stock.cement || 0) + 20; st.stock.fiber = (st.stock.fiber || 0) + 10;
  rampBreak(t, 0);
  const lost = (S.players[1].rampLost || []).map((r) => r.t);
  const step = [t, ...tfSides(t)];
  let planned = false, back = false;
  for (let k = 0; k < 30 * 200 && !back; k++) {
    simStep(SIM_STEP);
    if (!planned) planned = step.some((v) => { const b = S.bAt[v] ? getE(S.bAt[v]) : null; return b && b.type === 'ramp' && b.owner === 1; });
    back = !!S.ramp[t] || tfSides(t).some((v) => S.ramp[v] && Math.abs(S.elev[v] - S.elev[t]) === 1 && canStep(t, v)); // (a way up the step again)
  }
  for (let k = 0; k < 30 * (RAMP_MEND.every + 2); k++) simStep(SIM_STEP); // (its list looked at again: the Ramp is back)
  return { lost, planned, back, mended: S.players[1].stats.rampMend || 0, left: S.players[1].rampLost || null };
`);
if (!mend.none) check('a rival whose Ramp was dug out plans a new one there (P.rampLost, aiRampMend), and its Workers build it', mend.lost.length >= 1 && mend.planned && mend.back && mend.mended >= 1 && !mend.left, mend);

// ---- the rival breaks a Ramp an enemy army is routed over (Commander): its sortie, escort and Grader
const brk = run(mk(), `
  newGame({ seed: 5, mode: 'versus', size: 1, difficulty: 'hard' });
  ${HELP}
  S.players[0].ai = false;
  const L1 = getE(S.players[1].lander), L0 = getE(S.players[0].lander);
  // A Ramp near its base, on the way from the enemy's base to its own (the one the enemy's army will be routed over).
  const way = findPath(L0.x, L0.y + 2, L1.x, L1.y + 2) || [];
  const on = way.filter((q) => S.ramp[q] && dist2(q % S.W, (q / S.W) | 0, L1.x, L1.y) <= 22 * 22 && !(S.owner[q] >= 0 && S.owner[q] !== 1));
  if (!on.length) return { none: true, way: way.length };
  const t = on[on.length - 1];
  for (const g of S.bots.filter((u) => u.owner === 1 && isArmy(u))) g.dead = true;
  // Its own: a Grader, warbots to spare, goods; the enemy: eight warbots marching at its base, more than 7 tiles from the Ramp.
  addBot(1, 'grader', L1.x + 1, L1.y + 2);
  for (let k = 0; k < 6; k++) { const w = addBot(1, 'warbot', L1.x + (k % 3), L1.y + 3); goGarrison(w); }
  const idx = way.indexOf(t), from = way[Math.max(0, idx - 12)];
  const E = []; for (let k = 0; k < 8; k++) E.push(addBot(0, 'warbot', from % S.W + 0.5, ((from / S.W) | 0) + 0.5));
  for (const u of E) u.path = way.slice(Math.max(0, idx - 12)), u.pi = 0;
  S.time = Math.max(S.time, AI_UNRAMP.from + 1);
  S.players[1].unrampT = 0; aiRampBreak(1, L1);
  const J = S.players[1].unramp, site = J && getE(J.id);
  return { t, J: J || null, site: !!site && site.tf.k === 'unramp' && site.uf === 1, esc: !!(J && J.rid && rallyById(J.rid)) };
`);
if (!brk.none) check('Commander: an enemy army routed over a Ramp near its base, it plans to break it (its Grader, work under fire, an escort)', !!brk.J && brk.J.t === brk.t && brk.site && brk.esc, brk);
else console.log('(no Ramp on the way between the bases on versus seed 5: the rival\'s break not checked here)', JSON.stringify(brk));

// ---- save and load mid-job; the same plan twice
const midSrc = `
  newGame({ seed: 5, mode: 'colony', size: 1, rough: 2 });
  ${HELP}
  const L = getE(S.players[0].lander);
  const t = rampsNear(0, L.x, L.y)[0];
  addBot(0, 'grader', beside(t) % S.W + 0.5, ((beside(t) / S.W) | 0) + 0.5);
  applyOrder(0, 'terraform', ['unramp', [t]]);
  until(() => S.buildings.some((b) => b.tf && b.progress > 0.3), 200);
  globalThis.T = t;
`;
const cA = mk(), cB = mk();
const mid = run(cA, `${midSrc} globalThis.SAVE = serializeGame(); return { busy: S.buildings.filter((b) => b.tf && !b.dead && b.progress > 0).length, t: S.time };`);
cB.SAVE = vm.runInContext('SAVE', cA);
const loaded = run(cB, `checkSave(JSON.parse(SAVE)); deserializeGame(SAVE); ${HELP} const s = S.buildings.find((b) => !b.dead && b.tf && b.tf.k === 'unramp'); return { sites: sites(), offMap: !!s && S.bAt[tIdx(s.x, s.y)] === 0, t: S.time };`);
const after = (c, t) => run(c, `until(() => false, 120); return { h: hashState() >>> 0, sites: sites(), ramp: S.ramp[${t}] };`);
const t0 = vm.runInContext('T', cA), hA = after(cA, t0), hB = after(cB, t0);
check('a save made mid-job passes checkSave and loads with its plan (still off the building layer)', mid.busy >= 1 && loaded.sites >= 1 && loaded.offMap && loaded.t === mid.t, { mid, loaded });
check('the loaded game plays on exactly as the one it came from (same hash), the Ramp dug out', hA.h === hB.h && hA.sites === 0 && hA.ramp === 0, { hA, hB });
const twin = () => run(mk(), `${midSrc} until(() => false, 120); return hashState() >>> 0;`);
const h1 = twin(), h2 = twin();
check('determinism: the same plan played twice gives the same hash', h1 === h2, { h1, h2 });

console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);

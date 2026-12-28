// Headless checks for Clear road (Terraform tool 'unroad': roadClearJob in js/sim.js): a Grader tears up an enemy's road
// and track on no one's land and on the enemy's own (off the building layer, under fire), and an old road nobody owns; the
// refusals (your own, an ally's, a bridge, bare ground); a Ramp under the road stays; Terraform names the tool while the
// road is in its way, and works there once it's gone; a save made mid-job plays on the same. Run: node tools/clear-road-test.js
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

const setup = `
  newGame({ seed: 5, mode: 'versus', size: 1, difficulty: 'normal' });
  ${HELP}
  for (const P of S.players) P.ai = false;
  const L0 = getE(S.players[0].lander), L1 = getE(S.players[1].lander), z = S.zone[tIdx(L0.x, L0.y + 2)];
  const open = (t) => S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t] && !S.ramp[t] && !S.road[t] && !S.rail[t] && S.zone[t] === z && walkable(t);
  // Three open level tiles in a row on land held by who (-1: no one), nearest lander L.
  const row = (who, L) => { let best = -1, bd = 1e9; for (let t = 0; t < S.W * S.H - 3; t++) { if (t % S.W > S.W - 4) continue; const d = dist2(t % S.W, (t / S.W) | 0, L.x, L.y); if (d < bd && [0, 1, 2].every((k) => open(t + k) && S.owner[t + k] === who && S.elev[t + k] === S.elev[t]) && tfSides(t + 1).every(open)) { bd = d; best = t; } } return [best, best + 1, best + 2]; };
  const lay = (ts, o) => { for (const t of ts) setRoad(t % S.W, (t / S.W) | 0, true, o); };
  const near = (t) => { const b = beside(t); return addBot(0, 'grader', b % S.W + 0.5, ((b / S.W) | 0) + 0.5); };
`;
const a = run(mk(), `${setup}
  const N = row(-1, L0), E = row(1, L0);
  lay(N, 1); lay(E, 1); setRail(N[1], true, 1);
  const block = tfJob(0, 'raise', N[0]).why;
  near(N[0]);
  const r = applyOrder(0, 'terraform', ['unroad', N]), site = roadClearAt(N[0]);
  const st = { off: S.bAt[N[0]] === 0, uf: !!site && !!site.uf, still: S.road[N[0]], again: roadClearJob(0, N[0]).why };
  const at = S.time; until(() => !sites(), 200);
  const secs = S.time - at, gone = N.map((t) => S.road[t] + S.rail[t]), then = tfJob(0, 'raise', N[0]);
  near(E[0]);
  const r2 = applyOrder(0, 'terraform', ['unroad', E]); computeTerritory();
  const kept = sites(); until(() => !sites(), 200);
  return { N, E, block, r, st, secs, gone, then, r2, kept, gone2: E.map((t) => S.road[t]), n: S.players[0].stats.tfunroad, told: S.players[1].lastRaidMsg > 0 };`);
check('Raise over an enemy\'s road is refused and names Clear road', /Clear road \(J\)/.test(a.block), a.block);
check('planned on no one\'s land: off the building layer, under fire, the road open till it\'s done, not twice', a.r.placed === 3 && a.st.off && a.st.uf && a.st.still === 1 && /Already/.test(a.st.again), a);
check(`the road and the enemy's track are gone (3 tiles in ${Math.round(a.secs)} s), and Raise works there`, a.gone.every((x) => !x) && !a.then.why, a);
check('on the enemy\'s own land too: the plan isn\'t lost to it, the road is gone, the enemy is told', a.r2.placed === 3 && a.kept === 3 && a.gone2.every((x) => !x) && a.n === 6 && a.told, a);

const b = run(mk(), `${setup}
  const N = row(-1, L0); lay([N[0]], 0); lay([N[1]], 1); lay([N[2]], -1);
  const own = roadClearJob(0, N[0]).why, old = roadClearJob(0, N[2]), bare = roadClearJob(0, tIdx(L0.x, L0.y + 3)).why;
  let w = -1; for (let t = 0; t < S.W * S.H && w < 0; t++) if (S.terrain[t] === T_WATER && tfSides(t).some(open)) w = t;
  if (w >= 0) setRoad(w % S.W, (w / S.W) | 0, true, 1);
  const bridge = w < 0 ? 'bridge' : roadClearJob(0, w).why;
  const rt = rampsNear(0, L0.x, L0.y)[0]; setRoad(rt % S.W, (rt / S.W) | 0, true, 1);
  near(rt); applyOrder(0, 'terraform', ['unroad', [rt]]); until(() => !sites(), 200);
  const slope = [S.ramp[rt], S.road[rt]];
  S.teams = S.players.map(() => 0);
  return { own, old, bare, bridge, slope, ally: roadClearJob(0, N[1]).why };`);
check('refused: your own road, an ally\'s, a bridge, bare ground; an old road nobody owns is fine', /your own/.test(b.own) && /ally/.test(b.ally) && /bridge/.test(b.bridge) && /only road/.test(b.bare) && !b.old.why, b);
check('a Ramp under a cleared road stays a Ramp', b.slope[0] === 1 && !b.slope[1], b.slope);

const k = run(mk(), `${setup}
  const N = row(-1, L0), Q = S.players[1]; lay(N, 1);
  const pl = tfSides(N[0]).filter(open); pl.forEach((t, k) => addWayPlan('plan', t, 1, k % 2)); const all = () => pl.filter((t) => planBy(t, 1));
  const n0 = all().length; Q.ai = false; near(N[0]); applyOrder(0, 'terraform', ['unroad', [N[0]]]); until(() => S.buildings.some((q) => q.tf && q.progress > 0.9), 200); Q.ai = true; const at = S.time;
  while (sites()) simStep(SIM_STEP);
  const c = (t, p) => canRoad(p, t % S.W, (t / S.W) | 0), held = [c(N[0], 1), c(N[0], 0)], n1 = all().length;
  S.owner[N[0]] = 1; const own = c(N[0], 1); S.owner[N[0]] = -1; Q.ai = false; S.time += 301;
  return { n0, n1, held, own, later: c(N[0], 1), saved: JSON.parse(serializeGame()).players ? 1 : 0 };`);
check('a computer rival leaves the spot alone for 5 minutes (its plans there called off), its own land aside; you may build there', k.n0 >= 1 && k.n1 === 0 && !k.held[0] && k.held[1] && k.own && k.later, k);

const mid = `${setup} const N = row(-1, L0); lay(N, 1); near(N[0]); applyOrder(0, 'terraform', ['unroad', N]); until(() => S.buildings.some((q) => q.tf && q.progress > 0.3), 200);`;
const cA = mk(), cB = mk();
run(cA, `${mid} globalThis.SAVE = serializeGame(); return 1;`);
cB.SAVE = vm.runInContext('SAVE', cA);
const ld = run(cB, `checkSave(JSON.parse(SAVE)); deserializeGame(SAVE); ${HELP} const s = S.buildings.find((q) => !q.dead && q.tf); return { n: sites(), off: S.bAt[tIdx(s.x, s.y)] === 0 };`);
const end = (c) => run(c, 'until(() => false, 60); return { h: hashState() >>> 0, n: sites() };');
const hA = end(cA), hB = end(cB);
check('a save made mid-job loads with its plan and plays on the same', ld.n >= 1 && ld.off && hA.h === hB.h && hA.n === 0, { ld, hA, hB });

console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);

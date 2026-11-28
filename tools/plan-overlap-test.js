// Headless checks for the owner's rule of Nov 28 2026: a plan never blocks another colony (PLAN_X in js/world.js). A
// rival plans road over open ground; player 0 can still plan road on those tiles (both plans stand side by side) and
// put a building on one of them (the rival's plan there is called off and refunded); once player 0's Workers pave the
// tiles the road is player 0's and the rival's plans there are gone, its goods back in storage, no Worker of its left
// stuck. A rival whose planned road is cut by a building plans again round it and its site still gets its road. Both
// sides go through ORDERS (lockstep): a save made with two plans on a tile loads and plays on exactly, and the same
// game played twice gives the same hash. Run: node tools/plan-overlap-test.js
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

// A Versus game with the rival asleep (only what the test does for it happens). Batteries stay topped up.
const HELP = `
  const charged = () => { for (const u of S.bots) u.bat = 100; };
  const until = (fn, secs, each) => { for (let k = 0; k < 30 * secs && !fn(); k++) { if (k % 30 === 0) { charged(); if (each) each(); } simStep(SIM_STEP); } return fn(); };
  const L0 = getE(S.players[0].lander), L1 = getE(S.players[1].lander);
  const cem = (p) => (playerGoods(p).cement || 0) + ((S.players[p].roadCredit || {}).cement || 0);
  // Open ground of no-one's that both colonies' bots can reach and both could plan road on.
  const free = (t) => t >= 0 && t < S.W * S.H && S.owner[t] < 0 && S.terrain[t] === T_GROUND && !S.res[t] && !S.bAt[t] && !S.road[t] && !S.plan[t] && !S.ramp[t] &&
    canRoad(0, t % S.W, (t / S.W) | 0) && canRoad(1, t % S.W, (t / S.W) | 0);
  // A straight east-west run of n such tiles on one level, as near player 0's Command Base as there is.
  const run = (n) => {
    let best = null, bd = Infinity;
    for (let t = 0; t < S.W * S.H; t++) {
      const i = t % S.W, j = (t / S.W) | 0, d = Math.abs(i - L0.x) + Math.abs(j - L0.y);
      if (d >= bd || i + n > S.W) continue;
      const ts = [];
      for (let k = 0; k < n; k++) { const u = t + k; if (!free(u) || S.elev[u] !== S.elev[t]) break; ts.push(u); }
      if (ts.length === n) { best = ts; bd = d; }
    }
    return best;
  };
  Object.assign(globalThis, { charged, until, L0, L1, cem, free, run });
`;
const versus = (seed) => `newGame({ seed: ${seed}, mode: 'versus', size: 1, rough: 1, rich: 3 });
  S.players[1].aiT = 1e9; // (the rival thinks no more)
  ${HELP}
  L0.stock.cement = 300; L0.stock.alloy = 100; L1.stock.cement = 300; L1.stock.alloy = 100;`;

// ---- the rival plans first; player 0 plans the same tiles, builds on one, and paves the rest
const A = run(mk(), `
  ${versus(31)}
  const X = run(6);
  if (!X) return { X };
  const c0 = cem(1);
  const r1 = applyOrder(1, 'paths', [{ add: X }]);
  const rivalPaid = c0 - cem(1);
  const r0 = applyOrder(0, 'paths', [{ add: X.slice(0, 5) }]);
  const both = X.slice(0, 5).every((t) => planBy(t, 0) && planBy(t, 1)), firstRival = X.every((t) => S.plan[t] === 2);
  const lists = { mine: X.slice(0, 5).every((t) => planAll(0).includes(t)), theirs: X.every((t) => planAll(1).includes(t)) };
  // A Wall of player 0's on the sixth tile, planned by the rival only: it goes up, and the rival's plan there is called off.
  const y = X[5], why = canPlace(0, 'wall', y % S.W, (y / S.W) | 0).reason;
  const w = applyOrder(0, 'place', ['wall', y % S.W, (y / S.W) | 0]);
  const yGone = !planBy(y, 1) && !S.plan[y];
  // Player 0's Workers pave the five (the rival's Workers are kept off them: they never walk out, the rival is asleep and
  // far, but nothing here depends on that).
  const done = until(() => X.slice(0, 5).every((t) => S.road[t]), 400);
  const owners = X.slice(0, 5).map((t) => wayOwner(t));
  const gone = X.slice(0, 5).every((t) => !planBy(t, 1) && !planBy(t, 0)) && !(S.planX && X.some((t) => S.planX[t])) && !(S.oweX && X.some((t) => S.oweX[t]));
  until(() => false, 2); // (a Worker that was on its way to a tile just paved finds other work)
  const stuck = S.bots.filter((u) => !u.dead && u.task && u.task.type === 'pave' && X.includes(u.task.tile)).map((u) => [u.owner, u.task.tile, u.task.phase]);
  const waiting = plansWaiting(1).tiles;
  return { X, r1, r0, rivalPaid, both, firstRival, lists, why, w, yGone, done, owners, gone, stuck, waiting, back: cem(1) - c0, hash: hashState() >>> 0 };
`);
check('a run of open ground of no-one\'s that both colonies could plan road on', !!A.X, A);
check('the rival plans six road tiles there (an order, paid from its storage)', A.r1 && A.r1.laid === 6 && A.firstRival && A.rivalPaid > 0, A);
check('player 0 can plan road on five of the rival\'s planned tiles: both plans stand side by side', A.r0.laid === 5 && !A.r0.why && A.both && A.lists.mine && A.lists.theirs, A);
check('a building of player 0\'s can go on a tile only the rival planned (no "A road is planned here")', !A.why && A.w.ok, A);
check('the rival\'s plan under that building is called off', A.yGone, A);
check('player 0\'s Workers pave the five tiles: the road is player 0\'s', A.done && A.owners.every((o) => o === 0), A);
check('every other plan on those tiles is gone, nothing left in the sparse layers, no Worker stuck on them', A.gone && !A.stuck.length && A.waiting === 0, A);
check('the rival had all its Cement for the six tiles back', Math.abs(A.back) < 1e-6, A);

// ---- the same tile planned by both, the rival's Workers pave it first: it is the rival's, player 0's plan refunded
const B = run(mk(), `
  ${versus(31)}
  const X = run(2);
  applyOrder(0, 'paths', [{ add: X }]);
  const c0 = cem(0);
  applyOrder(1, 'paths', [{ add: X }]);
  const firstMine = S.plan[X[0]] === 1 && planBy(X[0], 1);
  layRoad(X[0], 1); // (as a Worker of the rival's finishes it)
  const own = wayOwner(X[0]), mineGone = !planBy(X[0], 0), back = cem(0) - c0;
  // Calling off your own plan on a tile the rival planned too leaves the rival's standing (it moves up to first).
  applyOrder(0, 'paths', [{ del: [X[1]] }]);
  const theirsStays = S.plan[X[1]] === 2 && !planBy(X[1], 0) && !(S.planX && S.planX[X[1]]);
  return { firstMine, own, mineGone, back, theirsStays, cost: roadCost().cement };
`);
check('whoever paves first has the tile: the rival\'s road, player 0\'s plan there gone', B.firstMine && B.own === 1 && B.mineGone, B);
check('player 0\'s Cement for that tile comes back', Math.abs(B.back - B.cost) < 1e-6, B);
check('calling off your own plan leaves the rival\'s plan on the same tile standing', B.theirsStays, B);

// ---- the rival re-plans: its road to a site is cut by a building; it plans round it and the site still gets its road
const C = run(mk(), `
  ${versus(31)}
  // A rival Depot site out on no-one's ground beyond its border, its road planned as the rival plans one (aiRoads).
  // (the nearest such tile at least 5 tiles from the rival's land, so its road runs over no-one's ground)
  const own1 = []; for (let t = 0; t < S.W * S.H; t++) if (S.owner[t] === 1) own1.push(t);
  const far = (t) => own1.every((u) => Math.abs((u % S.W) - (t % S.W)) + Math.abs(((u / S.W) | 0) - ((t / S.W) | 0)) >= 5);
  let site = null, bd = Infinity, at = -1;
  for (let t = 0; t < S.W * S.H; t++) {
    const i = t % S.W, j = (t / S.W) | 0, d = Math.abs(i - L1.x) + Math.abs(j - L1.y);
    if (d >= bd || !free(t) || !canPlace(1, 'depot', i, j).ok || !far(t)) continue;
    bd = d; at = t;
  }
  if (at >= 0) { const s = placeSite(1, 'depot', at % S.W, (at / S.W) | 0); if (s.ok) site = s.building; }
  if (!site) return { site: null };
  const mine = () => S.buildings.filter((b) => !b.dead && b.owner === 1);
  aiRoads(1, mine());
  const route = planAll(1).slice();
  // Player 0 puts a Wall on one of those planned tiles out on no-one's ground (not beside the site).
  let cut = -1;
  for (const t of route) {
    if (S.owner[t] >= 0 || Math.abs((t % S.W) - site.x) + Math.abs(((t / S.W) | 0) - site.y) < 2) continue;
    if (applyOrder(0, 'place', ['wall', t % S.W, (t / S.W) | 0]).ok) { cut = t; break; }
  }
  const dropped = cut >= 0 && !planBy(cut, 1);
  // The rival thinks about its roads now and then (only aiRoads: the rest of it sleeps), its Workers pave.
  const linked = until(() => onHomeNet(site), 600, () => aiRoads(1, mine()));
  const around = !S.road[cut] && S.bAt[cut] && getE(S.bAt[cut]).owner === 0;
  return { site: !!site, route: route.length, cut, dropped, linked, around, alive: !site.dead, hash: hashState() >>> 0 };
`);
check('a rival Depot site off its border, its road planned', C.site && C.route > 0, C);
check('a Wall of player 0\'s on one of the rival\'s planned tiles calls that tile\'s plan off', C.cut >= 0 && C.dropped, C);
check('the rival plans its road again round the Wall and the site gets its road (no stall)', C.linked && C.alive && C.around, C);

// ---- lockstep: a save with two plans on the same tiles loads and plays on exactly; the same game twice, the same hash
const midSrc = `
  ${versus(31)}
  const X = run(6);
  applyOrder(1, 'paths', [{ add: X }]);
  applyOrder(0, 'paths', [{ add: X.slice(0, 5) }]);
  until(() => false, 3);
`;
const cA = mk(), cB = mk();
const mid = run(cA, `${midSrc} globalThis.SAVE = serializeGame(); return { x: S.planX ? Array.from(S.planX).filter(Boolean).length : 0, t: S.time };`);
cB.SAVE = vm.runInContext('SAVE', cA);
const loaded = run(cB, `checkSave(JSON.parse(SAVE)); deserializeGame(SAVE); ${HELP} return { x: S.planX ? Array.from(S.planX).filter(Boolean).length : 0, t: S.time };`);
const after = (c) => run(c, `until(() => false, 200); return { h: hashState() >>> 0, x: S.planX ? Array.from(S.planX).filter(Boolean).length : 0 };`);
const hA = after(cA), hB = after(cB);
check('a save made with two plans on a tile passes checkSave and loads with both', mid.x === 5 && loaded.x === mid.x && loaded.t === mid.t, { mid, loaded });
check('the loaded game plays on exactly as the one it came from (same hash), the shared tiles settled', hA.h === hB.h && hA.x === 0, { hA, hB });
const twin = () => run(mk(), `${midSrc} until(() => false, 120); return hashState() >>> 0;`);
const h1 = twin(), h2 = twin();
check('determinism: the same plans played twice give the same hash', h1 === h2, { h1, h2 });

console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);

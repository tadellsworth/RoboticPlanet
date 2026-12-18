// Headless checks for the owner's bug of Nov 29 2026: "I can't add pavement to a road between two areas I control
// because the enemy controls that road even though I took all their outposts around." A rival's road only holds you
// back while the rival holds the ground under it (roadClaimable in js/world.js): one on land you hold, or an enemy's out
// on no-one's land, you may mark for asphalt (or as an Express lane), and the mark makes it yours. One on the rival's
// own land stays theirs. The scene: a rival road runs between two rival Outposts; player 0 captures both, so the road's
// ends lie in player 0's two new patches of land and its middle in no-man's land, still the rival's. Player 0 marks the
// middle (an order, as the Paths tool sends it), it becomes player 0's, and a Roadworks of player 0's paves it to
// asphalt. A road inside the rival's own land can't be marked or upgraded. The rival retaking an Outpost takes back the
// road in its ring, not the road player 0 marked out in no-man's land. Save/load and the hash carry who owns each road.
// Run: node tools/road-owner-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
// The Paths tool's own checks (paveMarkable, paveTakes in js/ui.js), taken as they are: the UI's preview of a mark.
const uiSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
const grab = (name) => { const m = uiSrc.match(new RegExp(`function ${name}\\([^]*?\\n}\\n`)); if (!m) throw new Error('no ' + name + ' in js/ui.js'); return m[0]; };
const uiBits = grab('paveMarkable') + grab('paveTakes');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source + '\n' + uiBits, c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// A Versus game with the rival asleep (only what the test does for it happens). Batteries stay topped up.
const SCENE = (seed) => `newGame({ seed: ${seed}, mode: 'versus', size: 3, rough: 1, rich: 3 });
  S.players[1].aiT = 1e9; // (the rival thinks no more)
  const charged = () => { for (const u of S.bots) u.bat = 100; };
  const until = (fn, secs) => { for (let k = 0; k < 30 * secs && !fn(); k++) { if (k % 30 === 0) charged(); simStep(SIM_STEP); } return fn(); };
  const L0 = getE(S.players[0].lander), L1 = getE(S.players[1].lander);
  const N = 26;
  // Open ground of no-one's, far enough from both bases that two Outposts' rings there touch neither.
  const far = (t) => { const i = t % S.W, j = (t / S.W) | 0; return Math.hypot(i - L0.x, j - L0.y) > 20 && Math.hypot(i - L1.x, j - L1.y) > 20; };
  const free = (t) => t >= 0 && t < S.W * S.H && S.owner[t] < 0 && S.terrain[t] === T_GROUND && !S.res[t] && !S.bAt[t] && !S.road[t] && !S.plan[t] && !S.ramp[t] && far(t);
  // A straight east-west run of N such tiles on one level, with room for an Outpost two tiles south of each end
  // (and the Roadworks one tile north of the first).
  let X = null;
  for (let t = 0; t < S.W * S.H && !X; t++) {
    const i = t % S.W, j = (t / S.W) | 0;
    if (i + N > S.W - 1 || j < 2 || j > S.H - 4) continue;
    const ts = [];
    for (let k = 0; k < N; k++) { const u = t + k; if (!free(u) || S.elev[u] !== S.elev[t]) break; ts.push(u); }
    if (ts.length === N && free(ts[3] + 2 * S.W) && free(ts[N - 4] + 2 * S.W) && free(ts[3] - S.W) && S.elev[ts[3] - S.W] === S.elev[t]) X = ts;
  }
  globalThis.X = X;
  if (X) {
    for (const t of X) setRoad(t % S.W, (t / S.W) | 0, true, 1); // (the rival's road)
    const a = X[3] + 2 * S.W, b = X[N - 4] + 2 * S.W;
    globalThis.OA = addBuilding(1, 'outpost', a % S.W, (a / S.W) | 0, true);
    globalThis.OB = addBuilding(1, 'outpost', b % S.W, (b / S.W) | 0, true);
    computeTerritory();
  }
  Object.assign(globalThis, { charged, until, L0, L1 });`;

// ---- the owner's case: player 0 takes both Outposts; the road between its two patches is still the rival's
const A = run(mk(), `
  ${SCENE(5)}
  if (!X) return { X };
  const rivalHeld = X.every((t) => S.owner[t] === 1 || S.owner[t] < 0) && X.some((t) => S.owner[t] === 1);
  captureBuilding(OA, 0); captureBuilding(OB, 0);
  const own = X.map((t) => S.owner[t]), way = X.map((t) => wayOwner(t));
  const mid = X.filter((t) => S.owner[t] < 0), firstMid = X.findIndex((t) => S.owner[t] < 0), lastMid = X.length - 1 - [...X].reverse().findIndex((t) => S.owner[t] < 0);
  const patches = firstMid > 0 && lastMid < X.length - 1 && S.owner[X[firstMid - 1]] === 0 && S.owner[X[lastMid + 1]] === 0;
  const stillRival = mid.length > 0 && mid.every((t) => wayOwner(t) === 1);
  const ringsOurs = X.filter((t) => S.owner[t] === 0).every((t) => wayOwner(t) === 0);
  // The Paths tool (Pave) as the player sees it: each middle tile can be marked, and marking it takes it.
  const preview = mid.every((t) => paveMarkable(t) && paveTakes(t)) && mid.every((t) => !paveMarkable(t, false));
  // The orders a drag along the road sends.
  for (const t of mid) applyOrder(0, 'paveMark', [t % S.W, (t / S.W) | 0, true]);
  const mine = mid.every((t) => wayOwner(t) === 0 && S.paveMark[t] === 1);
  // A Roadworks of player 0's on its first patch, two Pavers and Asphalt to lay.
  const rw = X[3] - S.W, R = addBuilding(0, 'roadworks', rw % S.W, (rw / S.W) | 0, true);
  R.stock.asphalt = 40;
  for (let k = 0; k < 2; k++) addBot(0, 'paver', L0.x + 0.5, L0.y + 1.5);
  for (const t of X.filter((u) => S.owner[u] === 0)) applyOrder(0, 'paveMark', [t % S.W, (t / S.W) | 0, true]);
  const paved = until(() => mid.every((t) => S.pave[t] === 2), 900);
  return { X: X.length, rivalHeld, own, way, nMid: mid.length, patches, stillRival, ringsOurs, preview, mine, paved,
    pave: mid.map((t) => S.pave[t]), owners: mid.map((t) => wayOwner(t)), stock: R.stock.asphalt, hash: hashState() >>> 0 };
`);
check('a straight run of no-one\'s ground for the rival\'s road, between two rival Outposts', !!A.X && A.rivalHeld, A);
check('after both Outposts are taken, the road\'s ends lie in two patches of player 0\'s land, its middle in no-man\'s land', A.patches && A.nMid > 0, A);
check('the road inside player 0\'s new rings is player 0\'s; the middle is still the rival\'s (the owner\'s case)', A.ringsOurs && A.stillRival, A);
check('the Paths preview lets player 0 mark the middle for asphalt, and says marking takes it (no "isn\'t yours")', A.preview, A);
check('a mark order makes the middle player 0\'s, marked for asphalt', A.mine, A);
check('player 0\'s Roadworks paves the middle to asphalt, and it stays player 0\'s', A.paved && A.owners.every((o) => o === 0), A);

// ---- a road inside the rival's own land stays the rival's: no mark, no Express lane
const B = run(mk(), `
  ${SCENE(5)}
  if (!X) return { X };
  // A rival road beside its Command Base, on its own land.
  let t = -1;
  for (const [di, dj] of [[0, 2], [2, 0], [0, -2], [-2, 0], [1, 2], [2, 1]]) {
    const u = tIdx(L1.x + di, L1.y + dj);
    if (S.owner[u] === 1 && S.terrain[u] === T_GROUND && !S.bAt[u] && !S.res[u]) { t = u; break; }
  }
  if (t < 0) return { t };
  if (!S.road[t]) setRoad(t % S.W, (t / S.W) | 0, true, 1);
  const preview = !paveMarkable(t) && !paveTakes(t) && !roadClaimable(0, t);
  applyOrder(0, 'paveMark', [t % S.W, (t / S.W) | 0, true]);
  const r = applyOrder(0, 'paths', [{ express: [[t, 2]] }]);
  return { t, preview, owner: wayOwner(t), mark: S.paveMark[t], dir: S.road[t], lanes: r && r.lanes };
`);
check('a rival road on its own land: the preview refuses it', B.t >= 0 && B.preview, B);
check('a rival road on its own land: neither a mark nor an Express lane order touches it', B.owner === 1 && !B.mark && B.dir === 1 && !B.lanes, B);

// ---- the rival retakes an Outpost: the road in that ring is its again, the road marked in no-man's land stays player 0's
const C = run(mk(), `
  ${SCENE(5)}
  if (!X) return { X };
  captureBuilding(OA, 0); captureBuilding(OB, 0);
  const mid = X.filter((t) => S.owner[t] < 0);
  for (const t of mid) applyOrder(0, 'paveMark', [t % S.W, (t / S.W) | 0, true]);
  captureBuilding(OB, 1);
  const ring = X.filter((t) => S.owner[t] === 1), midNow = mid.filter((t) => S.owner[t] < 0);
  return { ring: ring.length, ringBack: ring.every((t) => wayOwner(t) === 1), ringLocked: ring.every((t) => !paveMarkable(t) && !roadClaimable(0, t)),
    midMine: midNow.length > 0 && midNow.every((t) => wayOwner(t) === 0 && S.paveMark[t] === 1), rivalCanTake: midNow.every((t) => roadClaimable(1, t)) };
`);
check('the rival retaking an Outpost takes back the road in its ring, which player 0 can no longer mark', C.ring > 0 && C.ringBack && C.ringLocked, C);
check('the road player 0 marked out in no-man\'s land stays player 0\'s (the same rule lets the rival take it by marking it)', C.midMine && C.rivalCanTake, C);

if (!run(mk(), `${SCENE(5)} return !!X;`)) { console.log('FAIL no scene: the map has no clear run for the test (pick another seed)'); process.exit(1); }
// ---- lockstep: a save made after the road changed hands loads with its owners and plays on exactly
const midSrc = `
  ${SCENE(5)}
  captureBuilding(OA, 0); captureBuilding(OB, 0);
  for (const t of X.filter((u) => S.owner[u] < 0)) applyOrder(0, 'paveMark', [t % S.W, (t / S.W) | 0, true]);
  until(() => false, 3);
`;
const cA = mk(), cB = mk();
const saved = run(cA, `${midSrc} globalThis.SAVE = serializeGame(); return { w: X.map((t) => wayOwner(t)), t: S.time };`);
cB.SAVE = vm.runInContext('SAVE', cA);
const loaded = run(cB, `checkSave(JSON.parse(SAVE)); deserializeGame(SAVE); globalThis.until = (fn, secs) => { for (let k = 0; k < 30 * secs && !fn(); k++) { if (k % 30 === 0) for (const u of S.bots) u.bat = 100; simStep(SIM_STEP); } return fn(); };
  return { t: S.time, h: hashState() >>> 0 };`);
const savedH = run(cA, 'return hashState() >>> 0;');
check('a save made after the road changed hands loads with the same owners (same hash)', loaded.t === saved.t && loaded.h === savedH, { saved, loaded, savedH });
const after = (c) => run(c, 'until(() => false, 120); return hashState() >>> 0;');
const hA = after(cA), hB = after(cB);
check('the loaded game plays on exactly as the one it came from', hA === hB, { hA, hB });
// The hash covers who owns a road: the same game with one road tile's owner changed hashes differently.
const diff = run(mk(), `${midSrc} const h = hashState() >>> 0; const t = X.find((u) => wayOwner(u) === 0); S.wown[t] = 1; return { h, h2: hashState() >>> 0 };`);
check('the hash covers who owns each road', diff.h !== diff.h2, diff);
const twin = () => run(mk(), `${midSrc} until(() => false, 60); return hashState() >>> 0;`);
const h1 = twin(), h2 = twin();
check('determinism: the same game played twice gives the same hash', h1 === h2, { h1, h2 });

console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);

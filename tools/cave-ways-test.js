// Headless checks of the ways into the caves and what may stand there (the owner, Dec 29 2026):
//  1. A Grader's Cave in fills a natural opening with rock, from above or from in the cave; nothing gets through, and anyone's Grader digs it out.
//  2. A caved-in tunnel to a cave is dug out by a rival's Grader. The way down to the Underway is never shut.
//  3. The last way in to a Command Base may be filled: no shaft opens by itself, and a rival plays on.
//  4. The Shield Dome, Arrival City, the Deep Core, the Great Uplink and the Mandate Array go in a cave; the rest don't.
//  5. A Seam Drill finds seams under a cave's floor. 6. The Underway has groups of Titanium, alike for both colonies, only with Titanium on.
// Run: node tools/cave-ways-test.js [part]
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = fs.readFileSync(path.join(__dirname, 'base-move-test.js'), 'utf8').match(/const files = \[([^\]]*)\]/)[1].match(/'([^']+)'/g).map((f) => f.slice(1, -1)).concat('titanium', 'plate', 'parts');
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const ctx = { console, sfx: () => {} }; ctx.performance = performance; vm.createContext(ctx); script.runInContext(ctx);
let fails = 0; const only = +process.argv[2] || 0, want = (k) => !only || only === k;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const HELP = `
  const mkGame = (o) => newGame({ shape: 0, seed: 11, size: 2, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', wildlife: false, caves: true, advanced: true, moveBase: true, ...o });
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const quiet = () => { for (const P of S.players) P.aiT = 1e9; };
  const nat = () => { for (let seed = 1; seed < 60; seed++) { mkGame({ seed }); const T = (S.tunnels || []).find((v) => v.nat && !v.deep); if (T) return T; } return null; };
  const beside = (t, n = 1) => { const x = t % S.W, y = (t / S.W) | 0; for (let r = 1; r <= 4; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const u = (y + b) * S.W + x + a; if (walkable(u) && S.zone[u] === S.zone[t] && !S.bAt[u] && !ugNatAt(u) && !S.res[u] && --n <= 0) return u; } return -1; };
  const put = (p, type, t) => { const u = addBot(p, type, t % S.W, (t / S.W) | 0); u.bat = 100; return u; };
  const h = () => hashState();
  const reload = () => { const a = h(), j = serializeGame(); deserializeGame(j); return a === h(); };
`;
const run = (code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${HELP} ${code} })())`, ctx));

if (want(1)) {
  for (const below of [0, 1]) {
    const r = run(`const T = nat(); quiet(); const [a, b] = [T.p[0], T.p[1]], me = ${below} ? b : a, foe = ${below} ? a : b, C = ugOfTunnel(T);
      C.kn[0] = C.kn[1] = 3; put(0, 'grader', beside(me)); const w0 = put(1, 'warbot', beside(foe)), way = () => !!findPath(a % S.W, (a / S.W) | 0, C.x, C.y + S.ug.k, undefined, routeOpts(w0)), was = way(); w0.dead = true;
      const t = beside(me, 2), r1 = applyOrder(0, 'terraform', ['cave', [t]]), dup = tfJob(0, 'cave', t).why, keep = tunOpen(T);
      const ok = step(200, () => T.plug), shut = !tunOpen(T) && !way() && ugOpening(a) === -1 && S.zone[a] !== S.zone[b], stood = reload(), T2 = S.tunnels.find((v) => v.id === T.id);
      put(1, 'grader', beside(foe)); const r2 = applyOrder(1, 'terraform', ['cave', [beside(foe, 2)]]), ok2 = step(200, () => !T2.plug), open = tunOpen(T2) && S.zone[a] === S.zone[b];
      return { r1, dup, keep, was, ok, shut, stood, r2, ok2, open, two: reload(), st: [S.players[0].stats.wayShut, S.players[1].stats.wayDug] };`);
    check(`a natural opening filled ${below ? 'from in the cave' : 'from above'}, saved, and dug out by a rival from the other side`, r.r1.placed === 1 && /Already/.test(r.dup) && r.keep && r.was && r.ok && r.shut && r.stood && r.r2.placed === 1 && r.ok2 && r.open && r.two && r.st.join() === '1,1', r);
  }
}
if (want(2)) {
  const r = run(`const T0 = nat(); quiet(); const [a, b] = T0.p; S.tunnels = S.tunnels.filter((v) => v !== T0);
    const A = addBuilding(0, 'portal', a % S.W, (a / S.W) | 0, true), B = addBuilding(0, 'portal', b % S.W, (b / S.W) | 0, true); S.tunN = (S.tunN || 0) + 1; A.tun = B.tun = S.tunN; A.end = 0; B.end = 1;
    S.tunnels = S.tunnels.concat([{ id: S.tunN, o: 0, p: [a, b], d: 2, acc: 0, fu: 0, a: A.id, b: B.id, op: 1, rd: 0, rl: 0, cv: [[0, 1]], u: 0, sp: 0, h: {} }]); const T = S.tunnels[S.tunnels.length - 1]; computeTerritory(); tunChanged();
    const shut = !tunOpen(T); put(1, 'grader', beside(a)); const r1 = applyOrder(1, 'terraform', ['cave', [beside(a, 2)]]), ok = step(200, () => !T.cv);
    T.deep = 1; T.nat = 1; const deep = caveWayAt(a); return { shut, r1, ok, open: tunOpen(T), deep };`);
  check('a caved-in tunnel to a cave dug out by a rival\'s Grader; the way down to the Underway is no such entrance', r.shut && r.r1.placed === 1 && r.ok && r.open && r.deep === null, r);
}
if (want(3)) {
  const r = run(`let q = null, T = null; for (let seed = 1; seed < 40 && !q; seed++) { mkGame({ seed, players: 2 }); const L = getE(S.players[0].lander); for (const v of S.tunnels || []) if (!q && v.nat && !v.deep && !(T = null)) for (const t of ugTiles(ugCaveAt(v.p[1]))) { const [x, y] = [t % S.W, (t / S.W) | 0]; if (baseSpot(0, x, y, L.x, L.y).t === t) { q = { x, y }; T = v; break; } } }
    S.players[0].aiT = 1e9; const why = applyOrder(0, 'baseMove', [q.x, q.y]); step(900, () => !S.mcb); const B = getE(S.players[0].lander);
    const down = ugRow(B.y), last = baseLastWay(0, T); put(0, 'grader', beside(T.p[1])); const o = applyOrder(0, 'terraform', ['cave', [beside(T.p[1], 2)]]), ok = step(200, () => T.plug), n = S.tunnels.length; const t0 = S.time; let slow = 0; for (let k = 0; k < 9000; k++) { const a = performance.now(); simStep(SIM_STEP); slow = Math.max(slow, performance.now() - a); }
    return { why, down, last, o, ok, ways: baseWays(B), same: S.tunnels.length === n && !!T.plug, slow: Math.round(slow), out: S.players.map((P) => !!P.out), foe: S.bots.filter((u) => !u.dead && u.owner === 1).length };`);
  check('the last way in to a Command Base filled: it stays shut, nobody is out, the rival plays on for 5 minutes', r.down && r.ok && !r.ways && r.same && !r.out.some(Boolean) && r.foe > 5, r);
  console.log(`  (slowest step ${r.slow} ms)`);
}
if (want(4)) {
  const r = run(`mkGame({ size: 3, nuke: true, mega: true }); quiet(); const out = {}; for (const C of S.ug.c) for (const t of ugTiles(C)) S.owner[t] = 0; S.time = 1e5; tunChanged();
    for (const k in BDEFS) if (BDEFS[k].mega || BDEFS[k].foot) { let n = 0, w = {}; for (const C of S.ug.c) for (const t of ugTiles(C)) { const c = caveBan(k, t); if (!c) n++; else w[c] = 1; } out[k] = [n, Object.keys(w)[0] || '', BDEFS[k].name]; } return out;`);
  const yes = Object.values(r).filter((v) => v[0]).map((v) => v[2]).sort(), no = Object.values(r).filter((v) => !v[0]).map((v) => v[2]).sort();
  console.log('  in caves: ' + yes.join(', ') + '; only above: ' + no.join(', '));
  check('the right megastructures go in caves', ['Shield Dome', 'Arrival City', 'Deep Core', 'Great Uplink', 'Mandate Array'].every((n) => yes.includes(n)) && ['Orbital Lift', 'Atmosphere Engine', 'Lance of Corvane', 'Sundering Ray'].every((n) => no.includes(n)), r);
}
if (want(5)) {
  const r = run(`mkGame({}); quiet(); const surf = JSON.stringify((mkGame({ caves: false }), t3SeamsMake())); mkGame({}); quiet(); const all = t3SeamsMake(), n = all.filter((s) => s.y < S.H), cave = all.filter((s) => s.y >= S.H), same = JSON.stringify(n) === surf;
    const s = cave[0], t = beside(s.t[0], 3), b = addBuilding(0, 'seamdrill', t % S.W, (t / S.W) | 0, true); b.svR = 4; seamSurvey(b); const w = seamOf(b);
    return { same, n: n.length, cave: cave.length, caves: S.ug.c.length, with: S.ug.c.filter((C) => cave.some((q) => ugCaveAt(q.t[0]) === C)).length, floor: cave.every((q) => q.t.every((u) => S.cave[u] === 1 && S.terrain[u] === T_GROUND)), found: !!w && w.y >= S.H, saved: reload() };`);
  console.log(`  ${r.n} seams above, ${r.cave} in ${r.with} of ${r.caves} caves`);
  check('a Seam Drill finds seams in a cave; those above are where they were', r.same && r.cave > 0 && r.with >= r.caves / 2 && r.floor && r.found && r.saved, r);
}
if (want(6)) {
  const rows = [];
  for (const [size, players] of [[1, 2], [2, 2], [3, 2], [5, 2], [5, 4], [4, 1]]) rows.push(run(`mkGame({ size: ${size}, seed: ${30 + size}, players: ${players} }); quiet();
    if (!S.uc) ucMake(); while (!S.uc.open) { ucLay(); ucGrow(); computeZones(); } const L = ucLay(), q = S.uc, ti = q.ti, W = S.W, mx = L.w >> 1, my = L.h >> 1, set = new Set(ti);
    const twin = (t) => (q.y0 + 2 * my - (((t / W) | 0) - q.y0)) * W + q.x0 + 2 * mx - ((t % W) - q.x0), near = L.necks.map((n) => Math.min(...ti.map((t) => Math.hypot((t % W) - q.x0 - n.x, ((t / W) | 0) - q.y0 - n.y))));
    const walk = L.necks.every((n) => S.zone[(q.y0 + n.y) * W + q.x0 + n.x] === S.zone[(q.y0 + L.necks[0].y) * W + q.x0 + L.necks[0].x]);
    return { size: ${size}, players: ${players}, n: ti.length, on: ti.every((t) => S.res[t] === R_TITANIUM && S.amt[t] === 240 && S.terrain[t] === T_GROUND), even: L.sym === 1 || ti.every((t) => set.has(twin(t))), near: near.map(Math.round), walk, saved: reload() };`));
  for (const r of rows) console.log('  ' + JSON.stringify(r));
  check('the Underway has groups of four Titanium, one near each way in, alike for each colony', rows.every((r) => r.n >= 4 && r.n % 4 === 0 && r.on && r.even && r.walk && r.saved), rows);
  const off = run(`mkGame({ advanced: false }); quiet(); if (!S.uc) ucMake(); ucLay(); ucGrow(); computeZones(); const o = { ti: S.uc.ti || null, n: Array.from(S.res).filter((r) => r === R_TITANIUM).length };
    mkGame({}); if (!S.uc) ucMake(); ucLay(); ucGrow(); computeZones(); const L = S.uc.ti.slice(); for (const t of L) { S.res[t] = 0; S.amt[t] = 0; } delete S.uc.ti; deserializeGame(serializeGame()); o.back = JSON.stringify(S.uc.ti) === JSON.stringify(L) && L.every((t) => S.res[t] === R_TITANIUM); return o;`);
  check('none without Titanium on; a save whose cavern was open already gets it', !off.ti && off.n === 0 && off.back, off);
}
console.log(fails ? `${fails} FAILED` : 'All passed');
process.exit(fails ? 1 : 0);

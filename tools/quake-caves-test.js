// Headless checks of the Sundering Ray's Quake below ground (quakeBelow in js/caves.js; the owner, Dec 31 2026):
//  1. Aimed at a cave from below or above, the roof falls in at the middle of the circle: robots there are lost, buildings crack but stand,
//     nothing gets across; saved and loaded alike; a Grader's Cave in digs it out, with the deposits as they were.
//  2. Dug tunnels in the circle cave in, a natural opening is filled, the Underway is out of reach.
//  3. On a map without caves a tunnel in the circle caves in too.
// Run: node tools/quake-caves-test.js [part]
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


const LAND = `const land = (t) => { S.sunderSeq = (S.sunderSeq || 0) + 1; const x = t % S.W + 0.5, y = ugFlat((t / S.W) | 0) + 0.5; S.sunders = (S.sunders || []).concat([{ id: S.sunderSeq, o: 0, b: 1, m: 'quake', x0: x, y0: y, x1: x, y1: y, t: S.time, at: S.time + 0.1, f: 0, done: 0 }]); step(1); };`;
if (want(1)) {
  const r = run(`mkGame({ seed: 11 }); quiet(); ${LAND} const C = S.ug.c.slice().sort((a, b) => b.r - a.r)[0]; C.kn[0] = C.kn[1] = 3; const W = S.W, at = (C.y + S.ug.k) * W + C.x, T = ugTiles(C), open = () => T.filter((t) => S.terrain[t] === T_GROUND).length;
    const mid = (t) => dist2(t % W, (t / W) | 0, C.x, C.y + S.ug.k), near = T.filter((t) => S.terrain[t] === T_GROUND && !S.res[t] && !S.bAt[t]).sort((a, b) => mid(a) - mid(b)), rim = near.filter((t) => mid(t) > 20);
    const dep = addBuilding(1, 'depot', near[1] % W, (near[1] / W) | 0, true), a0 = dep.armor, hit = put(1, 'warbot', near[4]), far = put(1, 'warbot', rim[rim.length - 1]); put(0, 'grader', rim[0]); computeTerritory(); computeZones();
    const lay = T.map((t) => [S.terrain[t], S.res[t], S.amt[t], S.elev[t]].join()), n0 = open();
    const ray = addBuilding(0, 'sunder', 4, 4, true), c = bCentre(ray), aim = (j) => { let s = ''; const X = Math.floor(c.x) + 6; for (const y of [j]) s = sunderAimBlocked(ray, X, y, 'quake'); return s; };
    const o = { aim: [aim(Math.floor(c.y)), aim(Math.floor(c.y) + S.ug.k), S.ug.rows < mapRows() ? aim(S.ug.rows + 1) : 'Too deep'] };
    land(at); const F = S.falls && S.falls[0]; o.fell = F && F.c.length; o.n = [n0, open()]; o.lost = hit.dead; o.far = !far.dead; o.dep = [dep.dead || false, +(dep.armor / a0).toFixed(2), dep.crack]; o.same = reload();
    for (const u of S.bots) if (u.owner === 1) u.dead = true; if (!S.bots.some((u) => !u.dead && u.type === 'grader')) put(0, 'grader', rim[0]); const F2 = S.falls[0], side = rim.concat(near).find((t) => S.terrain[t] === T_GROUND && !S.bAt[t] && F2.c.some(([q]) => Math.abs(q % W - t % W) <= 1 && Math.abs(((q / W) | 0) - ((t / W) | 0)) <= 1) && S.zone[t] === S.zone[rim[0]]);
    o.job = applyOrder(0, 'terraform', ['cave', [side]]); o.dug = step(240, () => !S.falls.length); o.back = T.filter((t, k) => [S.terrain[t], S.res[t], S.amt[t], S.elev[t]].join() !== lay[k]).length; o.again = reload(); return o;`);
  check('a Quake over a cave: its roof falls in, a robot under it is lost, one away from it is not, a building cracks and stands', r.fell > 8 && r.n[1] === r.n[0] - r.fell && r.lost && r.far && !r.dep[0] && r.dep[1] === 0.6 && r.dep[2] === 1 && r.same, r);
  check('aimed from below as from above, never at the Underway', r.aim[0] === '' && r.aim[1] === '' && /Too deep/.test(r.aim[2]), r.aim);
  check("a Grader's Cave in beside the rock digs it all out, the deposits as they were", r.job.placed === 1 && r.dug && r.back === 0 && r.again, r);
}
if (want(2)) {
  const r = run(`const N = nat(); quiet(); ${LAND} const C = ugOfTunnel(N), o = {}; land(N.p[0]); o.plug = !!N.plug; o.foot = S.terrain[N.p[1]] === T_GROUND;
    mkGame({ seed: 11 }); quiet(); const D = S.ug.c.find((c) => !c.nat), W = S.W; D.kn[0] = 3; const L = getE(S.players[0].lander); L.stock.fuel = 99; let s = -1, b = 1e9; for (let t = 0; t < W * S.H; t++) { const d = dist2(t % W, (t / W) | 0, D.x, D.y); if (d > (D.r + 5) ** 2 && d < b && !tunEndWhy(t) && !foes(S.owner[t] < 0 ? 0 : S.owner[t], 0)) { b = d; s = t; } }
    const u = put(0, 'tunneler', s), l = [s]; let x = s % W, y = (s / W) | 0; while (x !== D.x || y !== D.y) { x += Math.sign(D.x - x); y += Math.sign(D.y - y); l.push(tIdx(x, y)); } o.why = applyOrder(0, 'bore', [u.id, l]).why; o.open = step(1500, () => S.tunnels.some((t) => t.o === 0 && t.op)); const T = S.tunnels.find((t) => t.o === 0), k = 3; step(12); const w = put(1, 'warbot', wkFloor(T, k)); o.in = wkOn(tIdx(w.x | 0, w.y | 0));
    land(T.p[k]); o.cv = T.cv; o.lost = w.dead; o.shut = !tunOpen(T); o.same = reload(); return o;`);
  check('a natural opening in the circle is filled, and its foot stays clear', r.plug && r.foot, r);
  check('a dug tunnel in the circle caves in, robots in it lost', r.why === '' && r.open && r.cv && r.lost && r.shut && r.same, r);
}
if (want(3)) {
  const r = run(`mkGame({ seed: 11, caves: false }); quiet(); ${LAND} const W = S.W, L = getE(S.players[0].lander), p = []; for (let k = 0; k < 9; k++) p.push(tIdx(L.x + 6 + k, L.y)); S.tunN = 1; S.tunnels = [{ id: 1, o: 1, p, d: 9, acc: 0, fu: 0, a: 0, b: 0, op: 1, rd: 0, rl: 0, cv: null, u: 0, sp: 0, h: {} }]; land(p[4]); return { cv: S.tunnels[0].cv, falls: S.falls || null, same: reload() };`);
  check('without caves a tunnel in the circle caves in as well', r.cv && r.cv.length === 1 && !r.falls && r.same, r);
}
console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed'); process.exit(fails ? 1 : 0);

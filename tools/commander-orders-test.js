// Three things a commander can do (js/sim.js cmdSize, cmdFallen, cmdRoad, cmdEscort; Dec 31 2026), on bare ground: the strength check counts what stands at a target, but only what is seen, and says how
// many to send; Fall back to a line goes back, shoots on the way and then holds the line; Escort finds the road, guards it from both sides and comes back to it. Every order saved, loaded and played on
// the same; saves with nonsense in them refused. Run: node tools/commander-orders-test.js   (about 20 seconds)
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const at = (f) => path.join(__dirname, f), files = eval(/const files = (\[.*?\]);/.exec(fs.readFileSync(at('staff-test.js'), 'utf8'))[1]);
const script = new vm.Script(files.map((f) => fs.readFileSync(at('../js/' + f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const HELP = eval('`' + /const HELP = `([\s\S]*?)`;/.exec(fs.readFileSync(at('commander-regroup-test.js'), 'utf8'))[1] + '`'); // (the same bare ground)
const run = (code) => { const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c); return JSON.parse(vm.runInContext(`JSON.stringify((() => { ${HELP}
  const bad = (f) => { const j = JSON.parse(serializeGame()); const o = (j.agroups || j.S && j.S.agroups || []).find((g) => g.ord.k === 'cmd').ord; f(o); try { deserializeGame(JSON.stringify(j)); return false; } catch (e) { return true; } };
  ${code} })())`, c)); };
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

{ // The strength check.
  const r = run(`const us = put(0, 10, 24, 20), en = put(1, 8, 24, 13); for (const x of [21, 27]) { const t = addBuilding(1, 'turret', x, 15, true); t.stock.ammo = 60; t.shots = 4; } ready(); const a = h(), z = cmdSize(0, D.x, D.y, D, us), same = a === h(); put(1, 4, 24, 40); const z2 = cmdSize(0, D.x, D.y, D, us); return { z, same, z2 };`);
  check('it counts the guns and robots by the target, not those far off, and changes nothing', r.z.guns === 2 && r.z.foes === 8 && r.z2.foes === 8 && r.same, r);
  check('it says to send more than stand there, and that ten are too few', r.z.n > 10 && Math.abs(r.z.want - r.z.p * 1.3) < 1e-6 && r.z.mine < r.z.want, r);
}
{ // Fall back to a line.
  const r = run(`const us = put(0, 14, 24, 24).concat(put(0, 3, 24, 23, 'bulwark')), id = O('agNew', us.map((u) => u.id)), en = put(1, 12, 24, 14); for (const u of us) u.hp = u.maxHp * 0.8; const e = applyOrder(1, 'agNew', [en.map((u) => u.id)]); applyOrder(1, 'agOrder', [e, 'attack', [[24, 50]]]); sec(3);
    const o = { why: O('cmdSet', id, [], 'fall', [[10, 44], [38, 44]], 0, 1) }; let g = agById(id); o.goal = g.ord.goal; o.ph = g.ord.ph; const am = us.map((u) => u.ammo); sec(8); o.say = g.ord.say; o.shot = us.filter((u, k) => !u.dead && u.ammo < am[k]).length; o.y = cmdMiddle(live(us)).y; o.same = again(); g = agById(id);
    o.bad = [bad((d) => { d.gd = ['x']; }), bad((d) => { d.fb = 7; }), bad((d) => { d.ph = 'post'; })]; o.held = sec(80, () => g.ord.ph === 'line'); const l = agMembers(g).filter((u) => !u.dead); o.left = l.length; o.end = l.filter((u) => u.y > 41).length; sec(3); o.later = g.ord.goal; return o;`);
  check('the army goes back and shoots at those who follow', typeof r.why === 'number' && r.goal === 'line' && r.ph === 'fall' && r.say === 'fall' && r.y > 27 && r.shot > 2, r);
  check('there, it holds the line', r.held && r.left > 5 && r.end >= r.left * 0.5 && r.later === 'line', r);
  check('saved and loaded on the way it plays on the same; nonsense is refused', r.same && r.bad.every(Boolean), r);
}
{ // Escort.
  const ROAD = `for (let i = 3; i < 45; i++) { setRoad(i, 36, true); } ready(); for (let i = 3; i < 45; i++) S.wown[tIdx(i, 36)] = 0; const road = () => { let n = 0; for (let i = 3; i < 45; i++) if (S.road[tIdx(i, 36)]) n++; return n; };`;
  const f = run(`${ROAD} const c = h(), a = cmdRoad([[4, 36], [43, 37]]), b = cmdRoad([[24, 34]]), no = cmdRoad([[24, 25]]); setRoad(20, 36, false); setRoad(21, 36, false); const cut = cmdRoad([[4, 36], [43, 36]]); return { a: [a.len, a.why], b: [b.len, b.why], no: no.why, cut: cut.why };`);
  check('it finds the road between two clicks, a stretch around one, and says when there is none or it is cut', f.a[0] === 40 && !f.a[1] && f.b[0] >= 28 && f.b[0] <= 31 && /No road or track there/.test(f.no) && /joins/.test(f.cut), f);
  const r = run(`${ROAD} const us = put(0, 14, 24, 40), id = O('agNew', us.map((u) => u.id)), o = { why: O('cmdSet', id, [], 'escort', [[4, 36], [43, 36]], 0, 1) }; sec(30); let g = agById(id); o.say = g.ord.say; const xs = live(us).map((u) => u.x); o.wide = Math.max(...xs) - Math.min(...xs); o.off = Math.max(...live(us).map((u) => Math.abs(u.y - 36)));
    o.same = again(); g = agById(id); o.bad = [bad((d) => { d.rt = 'x'; }), bad((d) => { d.rt = [[-5, 2]]; }), bad((d) => { delete d.rt; })]; o.foe = 0;
    for (const [x, y] of [[12, 14], [36, 56]]) { const e = put(1, 4, x, y), q = applyOrder(1, 'agNew', [e.map((u) => u.id)]); applyOrder(1, 'agOrder', [q, 'raid', [[x, 35]]]); let met = 0; sec(80, () => { if (g.ord.say === 'meet') met = 1; }); o['met' + y] = met; o.foe += e.filter((u) => !u.dead).length; }
    o.road = road(); o.left = agMembers(g).filter((u) => !u.dead).length; return o;`);
  const e = run(`${ROAD} const us = put(0, 3, 24, 38), id = O('agNew', us.map((u) => u.id)); O('cmdSet', id, [], 'escort', [[24, 36]], 0, 1); sec(5); for (const u of us) killBot(u); sec(5); const g = agById(id); if (!g) return { gone: 1 }; const a = [g.ord.ph, g.ord.say]; for (let i = 3; i < 45; i++) setRoad(i, 36, false); sec(15); const same = again(), n = put(0, 4, 24, 40); O('agAdd', id, n.map((u) => u.id)); sec(10); return { a, same, ph: agById(id) && agById(id).ord.ph };`);
  check('an army that loses all its robots, and the road torn up: it still saves and loads', e.gone || (e.a[0] === 'post' && e.a[1] === 'none' && e.same), e);
  check('the army spreads out along the road', typeof r.why === 'number' && r.say === 'post' && r.wide > 14 && r.off < 8, r);
  check('raiders from either side are met, and the road stays', r.met14 && r.met56 && r.road >= 40 && r.left >= 10 && r.foe <= 3, r);
  check('saved and loaded it plays on the same; nonsense is refused', r.same && r.bad.every(Boolean), r);
}
{ // Defend an area.
  const f = run(`const c = h(), a = cmdAreaFit(0, [[24, 36], [32, 36]]), sq = cmdAreaFit(0, [[10, 30], [30, 30], [30, 40], [10, 40]]), L = cmdAreaFit(0, [[10, 30], [30, 30], [30, 34], [14, 34], [14, 44], [10, 44]]), small = cmdAreaFit(0, [[24, 36], [25, 36]]), big = cmdAreaFit(0, [[2, 2], [46, 2], [46, 46], [2, 46]]), A = cmdAreaOf([[10, 30], [30, 30], [30, 34], [14, 34], [14, 44], [10, 44]]); return { a, sq, L, small: small.why, big: big.why, in: A.off(12.5, 40.5), out: A.off(24.5, 40.5), same: c === h() };`);
  check('a circle and a drawn shape have the ground inside them, and too small or too big is refused', !f.a.why && f.a.n > 190 && f.a.n < 240 && f.sq.n > 215 && f.sq.n <= 231 && f.L.n < 170 && /too small/.test(f.small) && /too big/.test(f.big) && f.in === 0 && f.out > 20 && f.same, f);
  for (const [name, pts] of [['a circle', [[24, 36], [34, 36]]], ['a drawn shape', [[8, 28], [40, 28], [40, 34], [16, 34], [16, 46], [8, 46]]]]) {
    const r = run(`const us = put(0, 16, 24, 40), P = ${JSON.stringify(pts)}, id = O('agNew', us.map((u) => u.id)), o = { why: O('cmdSet', id, [], 'area', P, 0, 1) }; sec(40); let g = agById(id); const A = cmdAreaOf(P); o.say = g.ord.say; const l = live(us); o.in = l.filter((u) => A.off(u.x, u.y) < 1).length; const xs = l.map((u) => u.x), ys = l.map((u) => u.y); o.wide = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      o.same = again(); g = agById(id); o.bad = [bad((d) => { d.pts = [[1, 2]]; }), bad((d) => { d.ph = 'strike'; }), bad((d) => { d.rt = [[1, 1]]; })];
      const far = put(1, 3, 24, 12); for (const u of far) u.task = { type: 'stand', i: Math.floor(u.x), j: Math.floor(u.y), target: 0 }; sec(20); o.stay = live(us).every((u) => A.off(u.x, u.y) < 9); for (const u of far) killBot(u);
      o.foe = 0; o.met = 0; for (const [x, y] of [[12, 14], [36, 20]]) { const e = put(1, 5, x, y), q = applyOrder(1, 'agNew', [e.map((u) => u.id)]); applyOrder(1, 'agOrder', [q, 'attack', [P[0]]]); let met = 0; sec(80, () => { if (g.ord.say === 'meet') met = 1; }); o.met += met; o.foe += e.filter((u) => !u.dead).length; }
      sec(30); const m = agMembers(g).filter((u) => !u.dead); o.left = m.length; o.back = m.filter((u) => A.off(u.x, u.y) < 1).length; return o;`);
    check(`${name}: the army spreads out inside it and doesn't chase those far off`, typeof r.why === 'number' && r.say === 'post' && r.in >= 14 && r.wide > 9 && r.stay, r);
    check(`${name}: attackers are met and beaten, then the army goes back to its places`, r.met === 2 && r.foe === 0 && r.left >= 11 && r.back >= r.left - 3, r);
    check(`${name}: saved and loaded it plays on the same; nonsense is refused`, r.same && r.bad.every(Boolean), r);
  }
  const z = run(`const us = put(0, 3, 24, 38), id = O('agNew', us.map((u) => u.id)); O('cmdSet', id, [], 'area', [[24, 36], [30, 36]], 0, 1); sec(5); for (const u of us) killBot(u); sec(5); const g = agById(id); if (!g) return { gone: 1 }; const a = g.ord.say, same = again(), n = put(0, 4, 24, 44); O('agAdd', id, n.map((u) => u.id)); sec(25); return { a, same, say: agById(id) && agById(id).ord.say };`);
  check('an army that loses all its robots still saves and loads, and new ones take over', z.gone || (z.a === 'none' && z.same && z.say === 'post'), z);
}
console.log(fails ? `\ncommander-orders-test: ${fails} FAILED` : '\ncommander-orders-test: all passed');
process.exit(fails ? 1 : 0);

// Armies ordered a long way over a big map (js/sim.js: armyOrderRoute, cmdWaySteps, ROUTE_GO; js/path.js leastSteps; Dec 24
// 2026). 60 robots sent across a Planetary map each looked for a way of their own, twice: 330 ms in the order, 120 to 220
// in the step after it. Checked here with the real game code, and no clocks:
//  1. who can get there: the answer for each robot is the one a search of its own gives, whatever the ground;
//  2. leastSteps never says more tiles than a way has, and the way a commander takes is the one that trying them all in turn gives;
//  3. two armies of 30 across the largest maps: how many tiles are looked round in the order and in any step after it, and that
//     nobody sets off more than half a second later for it;
//  4. the same game twice, and one loaded in the middle of their setting off, stays the same to the last bit.
// Run: node tools/army-far-order-test.js
const fs = require('node:fs');
const path = require('node:path');
const files = ['util', 'defs', 'worldmap', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'caves'];
// (In a function of its own rather than a vm context, where every look at a global is slow: these are thousands of searches.)
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const mk = () => new Function('sfx', source + '\nreturn (code) => eval(code);')(() => {});
const run = (c, code) => JSON.parse(c(`JSON.stringify((() => {${code}})())`));
const NEW = (map, size, seed) => `
  newGame({ shape: SHAPE_PRESETS.findIndex((x) => x.name === '${map}'), seed: ${seed}, size: ${size}, rough: 3, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'easy', murmur: 'off' });
  let r0 = 4711; const R = (n) => { r0 = (r0 * 1103515245 + 12345) % 2147483648; return Math.floor((r0 / 2147483648) * n); };
  const spot = (z) => { for (let n = 0; n < 5000; n++) { const i = 1 + R(S.W - 2), j = 1 + R(S.H - 2), t = tIdx(i, j); if (walkable(t) && !S.bAt[t] && (z === undefined || S.zone[t] === z)) return [i, j]; } return null; };
  const near = (x, y, n) => { const l = []; for (let r = 3; r < 18 && l.length < n; r++) for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++) if (Math.max(Math.abs(i - x), Math.abs(j - y)) === r && inMap(i, j) && l.length < n && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)]) l.push([i, j]); return l; };
  const L = getE(S.players[0].lander), E = getE(S.players[1].lander), KINDS = ['warbot', 'warbot', 'bulwark', 'railgunner', 'torch'];
  const army = (n, x = L.x, y = L.y) => near(x, y, n).map(([i, j], k) => { const u = addBot(0, KINDS[k % KINDS.length], i, j); u.bat = 100; return u; });
`;
for (const [map, size, seed] of [['Standard', 3, 7], ['Rift', 2, 3], ['Islands', 2, 5], ['Plateaus', 3, 9], ['Volcano', 2, 4], ['Lakes', 2, 6]]) {
  // Robots strewn all over it (both sides of its water, on its heights), enemy Walls and buildings about, sent to 12 places.
  const s = run(mk(), `${NEW(map, size, seed)}
    for (let k = 0; k < 40; k++) { const q = spot(); if (!S.res[tIdx(...q)]) addBuilding(k % 2, k % 3 ? 'wall' : 'depot', q[0], q[1], true); }
    const us = []; for (let k = 0; k < 30; k++) { const q = spot(); us.push(addBot(0, KINDS[k % KINDS.length], q[0], q[1])); }
    let same = 0, yes = 0, no = 0, own = 0, shared = 0; const bad = [];
    for (let k = 0; k < 12; k++) {
      const [i, j] = k % 4 === 3 ? [E.x, E.y] : spot(), known = { us, ways: [], shut: [] }; S.tick++;
      const n0 = _pf.sum, a = us.map((u) => armyOrderRoute(u, i, j, false, known)), n1 = _pf.sum; S.tick++;
      const b = us.map((u) => armyOrderRoute(u, i, j, false)); shared += n1 - n0; own += _pf.sum - n1;
      a.forEach((v, q) => { if (v) yes++; else no++; if (v === b[q]) same++; else bad.push([us[q].id, i, j, v]); });
    }
    return { same, yes, no, own, shared, bad: bad.slice(0, 5) };`);
  check(`${map}: 30 robots strewn about, sent to 12 places: each one's yes or no is that of a search of its own (${s.yes} yes, ${s.no} no; ${Math.round((100 * s.shared) / s.own)}% of the tiles looked round)`, !s.bad.length && s.yes > 20, s);
}
for (const [map, size, seed] of [['Standard', 4, 3], ['Plateaus', 3, 5], ['Long haul', 3, 8]]) {
  const s = run(mk(), `${NEW(map, size, seed)}
    const us = army(12), po = { who: 0, breach: true, offMul: WARBOT_OFFROAD, noAir: true, noFerry: true, noRope: true };
    const v1 = spot(S.zone[tIdx(L.x, L.y)]); let over = 0, met = 0, tight = 0; const bad = [];
    for (let k = 0; k < 60; k++) {
      const a = spot(), gs = [spot(), spot(), spot()], n = leastSteps(tIdx(...a), gs.map((q) => tIdx(...q)), 0);
      for (const q of gs) { const p = findPath(a[0], a[1], q[0], q[1], undefined, po), m = n.get(tIdx(...q)); if (!p) continue; met++; if (m === undefined || m > p.length) { over++; bad.push([a, q, m, p.length]); } else if (m > p.length * 0.9) tight++; }
    }
    // A commander's way in, with the bounds as they are and with none (every way tried in turn), guns about the target.
    let same = 0, ways = 0, saved = 0, all = 0; const real = leastSteps, other = [];
    for (let k = 0; k < 14; k++) {
      const T = spot(S.zone[tIdx(L.x, L.y)]), f = spot(S.zone[tIdx(L.x, L.y)]);
      for (let q = 0; q < 3; q++) { const w = near(T[0], T[1], 40)[R(40)]; if (w && !S.res[tIdx(...w)]) { const b = addBuilding(1, 'turret', w[0], w[1], true); b.stock = { ammo: 9 }; b.crew = 1; } }
      const g = { id: 0, owner: 0, ord: { k: 'cmd', goal: 'push', pts: [T], tb: 0, st: 1, ph: '' } }; S.tick++;
      const n0 = _pf.sum, a = JSON.stringify(cmdWayIn(g, us, f)), n1 = _pf.sum;
      leastSteps = (st, gs) => new Map(gs.map((t) => [t, -1e6]));
      const b = JSON.stringify(cmdWayIn(g, us, f)); leastSteps = real; saved += n1 - n0; all += _pf.sum - n1;
      if (a !== 'null') ways++; if (a === b) same++; else other.push([T, f, a, b]);
    }
    return { met, over, tight, ways, same, saved, all, bad: bad.slice(0, 4), other: other.slice(0, 2) };`);
  check(`${map}: leastSteps never says more than the way has (${s.met} ways, ${s.tight} within a tenth of it)`, !s.over && s.met > 60, s);
  check(`${map}: a commander's way in is the one that trying them all in turn gives (${s.ways} ways, ${Math.round((100 * s.saved) / s.all)}% of the tiles looked round)`, s.same === 14 && s.ways > 6, s);
}
for (const [map, size] of [['Long haul', 5], ['Standard', 5], ['Standard', 4]]) {
  const s = run(mk(), `${NEW(map, size, 7)}
    const step = () => { const n = _pf.sum; simStep(SIM_STEP); return _pf.sum - n; };
    const us = army(60); for (let k = 0; k < 30; k++) step();
    applyOrder(0, 'agNew', [us.slice(0, 30).map((u) => u.id)]); applyOrder(0, 'agNew', [us.slice(30).map((u) => u.id)]); for (let k = 0; k < 30; k++) step();
    const save = serializeGame(), one = (() => { const p = findPath(L.x + 1, L.y + 1, E.x, E.y, undefined, { who: 0, offMul: WARBOT_OFFROAD, breach: true }); return p ? _pf.work : 0; })();
    const play = (cut) => {
      deserializeGame(save); const from = new Map(S.bots.map((u) => [u.id, [u.x, u.y]])), ids = S.bots.filter((u) => u.owner === 0 && isArmy(u)).map((u) => u.id), n = _pf.sum;
      const r = applyOrder(0, 'command', [ids, { b: S.players[1].lander }]), order = _pf.sum - n, at = {}; let most = 0; const hash = [];
      for (let k = 0; k < 90; k++) { if (cut === k) deserializeGame(serializeGame()); most = Math.max(most, step()); hash.push(hashState()); for (const id of ids) { const u = getE(id), f = from.get(id); if (at[id] === undefined && dist2(u.x, u.y, f[0], f[1]) > 0.04) at[id] = k; } }
      return { n: r.n, order, most, at, hash: hash.join() };
    };
    const a = play(-1), b = play(-1), c = play(3); ROUTE_WORK.step = Infinity; const d = play(-1); // (d: all of them looking at once, as it was)
    const late = Object.keys(d.at).map((id) => (a.at[id] ?? 999) - d.at[id]);
    return { tiles: S.W * S.H, one, n: a.n, order: a.order, most: a.most, was: d.most, off: late.length, late: Math.max(...late), twice: a.hash === b.hash, cut: a.hash === c.hash };`);
  check(`${map}, ${s.tiles} tiles: ${s.n} robots sent across it: the order looks round ${(s.order / s.one).toFixed(1)} ways' worth, no step after it more than ${(s.most / s.one).toFixed(1)} (${(s.was / s.one).toFixed(1)} with all of them at once)`, s.n >= 55 && s.order <= 8 * s.one && s.most <= 40000 + 4 * s.one && s.most < s.was * 0.6, s);
  check(`${map}: ${s.off} of them are off within 3 s, none more than ${s.late} steps later for it`, s.off > 40 && s.late <= 15, s);
  check(`${map}: the same game twice, and from a save as they set off, is the same to the last bit`, s.twice && s.cut, s);
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exitCode = fails ? 1 : 0;

// Headless checks for lines that read the ground (js/sim.js "Lines that read the ground": cmdFit, cmdFrontAt, and the
// commander's goals 'line', "Defend a line", and 'front', "Defend a front"), with the real game code and every order
// through the command path (applyOrder):
//  1. The fit, on ground painted for it: a lake, lava, a cliff with a ramp, crags with a pass, a river with a ford and a
//     bridge, our own walls, open ground; what is refused and why; it changes nothing, and reads the same drawn either way.
//  2. The fit on real maps (lakes, cliffs, lava, rivers, a sea map, Ithaca I): closed parts really can't be crossed, open ones can,
//     the parts hang together, and it never strays far from what was drawn.
//  3. Where robots stand: none along closed ground, round the near end of a way in, long guns behind, off roads and sites.
//  4. An attack at one way in: enough go there, never all, and they go back. Enemies who only stand about draw nobody off it.
//  5. Defend a front: on the border, facing the enemy; it moves when the land is won, not at once, not in a fight, not away
//     to nothing when the border breaks; with no border there, across the way between the bases; on Territories maps.
//  6. Several armies on a line: side by side in the order they stand, no gap and none doubled; one leaving, falling back or
//     disbanded, the others close up; one without a robot left leaves its stretch to the others till it gets new ones.
//  7. Saves: loaded in either phase the game goes on the same; old ones with a line go on; broken ones are refused. A way in that
//     closes (a wrecked bridge, the thaw) and more robots after it, places at the edge of the map, six armies of 40, none left: the game opens.
//  8. A game where nobody has a commander (armies attack, raid and defend on their own orders) is the very same game as before the lines (not a push or a raid by a
//     commander: those pick and tell their way otherwise since; how many of an army fell, `dl`, is left out, it is new) (against commit OLD: main just before the armies were joined to it. Another change to the
//     rules or to the computer colonies makes it differ too: put OLD at the last commit before the commanders' lines changed.)
//  9. The same game twice, and two devices over the lockstep, one reloading, agree at every fingerprint.
// 10. On real maps a line faces the side the enemy comes from (the line shut: he and we reach it from two sides), whichever way it was drawn.
// Run: node tools/commander-front-test.js [section,section...]   (about three minutes)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..'), OLD = 'e449f825', only = process.argv[2] ? process.argv[2].split(',').map(Number) : null, want = (n) => !only || only.includes(n);
const js = (f) => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), FILES = ['util', 'defs', 'contingency-atlas', 'worldmap', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories', 'replay', 'lockstep'];
const script = new vm.Script(FILES.map(js).join('\n') + `;(${help.toString()})();`, { filename: 'terrafall.js' });
const mk = (s = script) => { const c = { console, Promise, TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream, sfx: () => {}, performance: { now: () => 0 } }; vm.createContext(c); s.runInContext(c); return c; };
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })() ?? null)`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 1500))); if (!ok) fails++; };

/* (runs inside the game's own scope) */
function help() {
  /** Bare ground, 50 by 70 (our base at the bottom, theirs at the top), no robots; paint(i, j, kind): 'water', 'rock', 'high', 'ramp', 'ford', 'bridge'. */
  globalThis.flat = (seed = 4) => {
    newGame({ shape: 0, seed, size: 2, rough: 0, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, upgrades: 'off' });
    for (const u of S.bots) u.dead = true; S.bots = []; for (const b of S.buildings) b.garrison = [];
    for (let t = 0; t < S.W * S.H; t++) { S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; if (!S.bAt[t]) S.road[t] = 0; if (S.ford) S.ford[t] = 0; }
    if (!S.ford) S.ford = new Uint8Array(S.W * S.H);
    globalThis.L = getE(S.players[0].lander); globalThis.E = getE(S.players[1].lander); ready();
  };
  globalThis.ready = () => { computeZones(); computeTerritory(); };
  globalThis.paint = (i0, j0, i1, j1, kind) => { for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (!inMap(i, j)) continue; const t = tIdx(i, j); if (kind === 'water') S.terrain[t] = T_WATER; else if (kind === 'rock') S.terrain[t] = T_ROCK; else if (kind === 'high') S.elev[t] = 1; else if (kind === 'ramp') { S.ramp[t] = 1; } else if (kind === 'ford') S.ford[t] = 1; else if (kind === 'bridge') S.road[t] = 1; else if (kind === 'ground') { S.terrain[t] = T_GROUND; S.elev[t] = 0; } } };
  globalThis.put = (p, n, x, y, type) => { const out = []; for (let k = 0; k < 400 && out.length < n; k++) { const a = k * 2.399, r = 0.8 + 0.42 * Math.sqrt(k), i = Math.floor(x + dcos(a) * r), j = Math.floor(y + dsin(a) * r); if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)]) out.push(addBot(p, Array.isArray(type) ? type[out.length % type.length] : type || 'warbot', i, j)); } return out; };
  globalThis.ids = (us) => us.map((u) => u.id);
  globalThis.sec = (s, f) => { const e = S.tick + Math.round(s * 30); while (S.tick < e && S.winner < 0) { simStep(SIM_STEP); if (f && f()) return true; } return false; };
  globalThis.ord = (name, ...a) => applyOrder(0, name, a);
  globalThis.hash = () => hashState() >>> 0;
  globalThis.live = (us) => us.filter((u) => !u.dead);
  globalThis.mid = (p) => { let x = 0, y = 0; for (const q of p.pts) { x += q[0] / p.pts.length; y += q[1] / p.pts.length; } return [x, y]; };
  /** How far (x, y), a place on the map, is from fitted parts P. */
  globalThis.off = (P, x, y) => { let d = 1e9; for (const p of P) for (let k = 0; k + 1 < p.pts.length; k++) d = Math.min(d, cmdSegDist2(x, y, p.pts[k][0] + 0.5, p.pts[k][1] + 0.5, p.pts[k + 1][0] + 0.5, p.pts[k + 1][1] + 0.5)); return Math.sqrt(d); };
  globalThis.MIX = ['warbot', 'warbot', 'bulwark', 'warbot', 'railgunner', 'warbot', 'skirmisher', 'warbot', 'arccaster', 'torch'];
  /** Is fitted line L (o.ln) sound: every step of it what its part says (and nothing open left out)? '' or what is wrong. */
  globalThis.sound = (L) => {
    const st = cmdSteps(cmdWays().m, L.c), part = (k) => L.p.some((p) => k >= p[0] && k < p[1]); let bad = '';
    const step = (a, b) => a >= 0 && b >= 0 && (walkable(a) || (S.tidal && S.tidal[a])) && (walkable(b) || (S.tidal && S.tidal[b])) && canStep(a, b);
    let x = L.c[0], y = L.c[1];
    st.forEach((s, k) => { if (s.open && !part(k)) bad = 'open outside its parts'; if (!(s.x1 >= 0 && s.y1 >= 0 && s.x1 <= S.W && s.y1 <= S.H)) bad = 'off the map'; if (s.x0 !== x || s.y0 !== y) bad = 'torn'; x = s.x1; y = s.y1;
      if (!s.open && s.x0 === s.x1 && !part(k)) { const i = s.x0, j = Math.min(s.y0, s.y1); if (i > 0 && i < S.W && step(tIdx(i - 1, j), tIdx(i, j)) && !(S.tidal)) bad = 'a way through closed ground'; } if (!s.open && s.y0 === s.y1 && !part(k)) { const j = s.y0, i = Math.min(s.x0, s.x1); if (j > 0 && j < S.H && step(tIdx(i, j - 1), tIdx(i, j)) && !(S.tidal)) bad = 'a way through closed ground'; } });
    return bad;
  };
}

// 1. The fit, on painted ground. (Our base is at the bottom: the enemy comes from above.)
if (want(1)) {
  const c = mk();
  let r = run(c, `flat(); const o = { L: [L.x, L.y], E: [E.x, E.y] }; const h0 = hash(); o.F = cmdFit(0, [[10, 35], [40, 36]], 20); o.back = cmdFit(0, [[40, 36], [10, 35]], 20); o.same = hash() === h0; o.shape = Object.keys(o.F).sort().join(); return o;`);
  check('open ground: one open stretch, where it was drawn', r.F.why === '' && r.F.parts.length === 1 && r.F.parts[0].open && r.F.parts[0].pts.every((p) => p[1] > 33.4 && p[1] < 37) && r.F.gates.length === 0 && Math.abs(r.F.all - 30) < 3, r.F);
  check('drawn from the other end it is the same line', JSON.stringify(r.F) === JSON.stringify(r.back), [r.F, r.back]);
  check('it gives what others build on (pts, parts, gates, all, open, why), and changes nothing', r.shape === 'all,gates,open,parts,pts,why' && r.same, r.shape);

  r = run(c, `flat(); return [1, 2, 3, 4].flatMap((k) => [k, S.H - 1 - k]).map((y) => { const F = cmdFit(0, [[y > 35 ? 4 : 13, y], [y > 35 ? 18 : 37, y]], 14, 'line', 0); return [y, F.why, Math.round(F.open)]; });`);
  check('close to the edge of the map: along it, never round the outside of it', r.every((q) => !q[1] && q[2] >= 9), r);
  r = run(mk(), `newGame({ shape: 36, seed: 7, size: 2, rough: 1, players: 2, humans: [0, 1], mode: 'versus', murmur: 'off', events: false }); let t = -1; for (let k = S.W * S.H - 1; k > S.W * S.H / 2 && t < 0; k--) if (S.ford && S.ford[k] && S.terrain[k] === T_WATER) t = k; if (t < 0) return { no: 1 };
    const x = t % S.W, y = (t / S.W) | 0, P = [[Math.max(1, x - 9), y], [Math.min(S.W - 2, x + 9), y]], see = () => { const F = cmdFit(0, P, 14, 'line', 0); return [F.why, Math.round(F.open), F.gates.length]; }, o = { summer: see() }; if (S.sn) { S.sn.next = S.time + 1; sec(20); o.winter = see(); S.sn.next = S.time + 1; sec(20); o.thaw = see(); } return o;`);
  check('the Hard Crossing: a river is closed but for its ford, open once it is frozen, and closed again after the thaw', !r.no && !r.summer[0] && r.summer[1] <= 4 && r.summer[2] >= 1 && r.winter[1] >= 12 && r.thaw[1] <= 4, r);

  for (const lava of [0, 1]) {
    r = run(c, `flat(); if (${lava}) S.lava = 1; paint(18, 30, 30, 40, 'water'); ready(); const o = {}; o.F = cmdFit(0, [[8, 35], [42, 35]], 20); o.in = cmdFit(0, [[20, 33], [28, 38]], 20).why; delete S.lava; return o;`);
    const op = r.F.parts.filter((p) => p.open), cl = r.F.parts.filter((p) => !p.open);
    check(`${lava ? 'lava' : 'a lake'}: two stretches with it between them`, op.length === 2 && cl.length === 1 && Math.abs(op[0].pts[op[0].pts.length - 1][0] - 17.5) < 0.1 && Math.abs(op[1].pts[0][0] - 30.5) < 0.1 && r.F.open < 25 && r.F.all > 32, r.F);
    check('...and nothing to hold in the middle of it', /No robot can cross there/.test(r.in), r.in);
  }

  r = run(c, `flat(); paint(0, 36, 49, 69, 'high'); paint(24, 36, 25, 36, 'ramp'); ready(); return { F: cmdFit(0, [[14, 33], [36, 39]], 20) };`);
  check('a cliff with a ramp: along its edge, closed but for the ramp, a way in 2 wide', r.F.gates.length === 1 && Math.abs(r.F.gates[0][0] - 24.5) < 1.1 && Math.abs(r.F.gates[0][1] - 35.9) < 1.2 && r.F.gates[0][2] <= 3 && r.F.open <= 3, r.F);

  r = run(c, `flat(); paint(0, 38, 49, 40, 'rock'); paint(23, 38, 25, 40, 'ground'); ready(); return { F: cmdFit(0, [[13, 35], [37, 36]], 20) };`);
  check('crags with a pass, drawn a few tiles in front of them: at our end of the pass', r.F.gates.length === 1 && Math.abs(r.F.gates[0][0] - 24) < 0.6 && r.F.gates[0][1] >= 38 && r.F.gates[0][1] <= 41 && r.F.gates[0][2] === 3 && r.F.open === 3, r.F);

  r = run(c, `flat(); paint(0, 34, 49, 36, 'water'); paint(15, 34, 16, 36, 'ford'); paint(33, 34, 33, 36, 'bridge'); ready(); return { F: cmdFit(0, [[8, 35], [41, 35]], 20) };`);
  check('a river with a ford and a bridge: two ways in, held at our end of them, not on them', r.F.gates.length === 2 && r.F.gates.every((g) => g[1] >= 36 && g[1] <= 37) && Math.abs(r.F.gates[0][0] - 15.5) < 0.6 && Math.abs(r.F.gates[1][0] - 33) < 0.6 && r.F.gates[0][2] <= 3.5 && r.F.gates[1][2] <= 2.5, r.F);

  r = run(c, `flat(); for (let i = 12; i <= 36; i++) addBuilding(0, 'wall', i, 37, true); ready(); const o = { F: cmdFit(0, [[10, 34], [38, 35]], 20) }; o.on = o.F.pts.filter((p) => p[0] > 13 && p[0] < 35).every((p) => p[1] >= 36 && p[1] <= 38);
    const run = o.F.parts.flatMap((p) => p.pts); o.at = [15, 20, 25, 30].map((x) => { for (let k = 0; k + 1 < run.length; k++) { const a = run[k], b = run[k + 1]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return 0; }); return o;`);
  check('our own Walls close by: along them', r.at.every((y) => y >= 36 && y <= 38), r);

  r = run(c, `flat(); const W = (pts) => cmdFit(0, pts, 10).why; paint(0, 30, 49, 31, 'water'); ready(); return [W([[5, 40]]), W([[5, 40], [6, 40]]), W([[1, 40], [48, 40], [1, 42], [48, 44]]), W([[5, 40], [40, 41]]), W('x'), W([[5, 40], ['a', {}]]), W([[1e9, 2], [3, 4]]), cmdFit(9, [[1, 2], [3, 4]], 1).why, cmdFit(0, [[3, 45], [46, 45], [46, 52], [3, 52], [3, 60]], 9).why];`);
  const cl = run(c, `flat(); paint(0, 40, 49, 69, 'high'); paint(3, 40, 4, 40, 'ramp'); ready(); return cmdFit(0, [[15, 36], [35, 36]], 10);`);
  check('open ground a few tiles before a cliff that is closed all along: held where it was drawn', cl.why === '' && cl.open > 15 && cl.pts.every((p) => p[1] > 33 && p[1] < 38.5), cl);
  const al = run(mk(), `newGame({ shape: 0, seed: 4, size: 2, rough: 1, players: 4, humans: [0, 1], teams: [0, 0, 1, 1], mode: 'versus', murmur: 'off', events: false }); const at = (p) => getE(S.players[p].lander), us = put(0, 8, at(0).x, at(0).y - 5), b = at(1), e = at(2), go = (goal, t) => ord('cmdSet', 0, ids(us), goal, [[t.x, t.y]], t.id, 1); return { ally: allies(0, 1), no: [go('push', b), go('harass', b), go('push', at(0))], n: agList(0).length, yes: typeof go('push', e) };`);
  check('told to push at an ally\'s base, or its own, or to raid it: refused', al.ally && al.no.every((w) => /not an enemy/.test(w)) && al.n === 0 && al.yes === 'number', al);
  check('refused, with the reason: one point, too short, too long, nonsense', /2 points/.test(r[0]) && /longer/.test(r[1]) && /too long/.test(r[2]) && r[3] === '' && r.slice(4, 8).every((w) => w), r);
}

// 2. The fit on real maps.
if (want(2)) {
  for (const [name, set] of [['lakes', { shape: 11 }], ['cliffs and ramps', { shape: 5 }], ['lava', { shape: 14 }], ['rivers with fords', { shape: 13 }], ['a sea map', { shape: 3 }], ['tidal flats', { shape: 12 }], ['Ithaca I', { shape: 38 }]]) {
    const r = run(mk(), `let n = 0, far = 0, ends = 0, none = 0, held = 0; const bad = {}, whys = {};
      for (const seed of ${name === 'Ithaca I' ? '[1]' : '[3, 8, 21]'}) { newGame({ ${name === 'Ithaca I' ? 'victory: \'territories\', ' : ''}...${JSON.stringify(set)}, seed, size: ${name === 'Ithaca I' ? 5 : 3}, rough: 1, players: 2, humans: [0, 1], mode: 'versus', murmur: 'off', events: false });
        for (let k = 0; k < ${name === 'Ithaca I' ? 120 : 60}; k++) { const q = (e) => hash2(seed, k * 7 + e, 71), a = q(0) * 6.28, l = 6 + q(1) * 9, x = 2 + q(2) * (S.W - 4), y = 2 + q(3) * (S.H - 4), P = [[-1, 0], [0, (q(4) - 0.5) * 6], [1, 0]].map(([s, w]) => [clamp(Math.round(x + dcos(a) * l * s - dsin(a) * w), 0, S.W - 1), clamp(Math.round(y + dsin(a) * l * s + dcos(a) * w), 0, S.H - 1)]);
          const F = cmdFit(0, P, 20); n++; if (F.why) { none++; whys[F.why] = (whys[F.why] || 0) + 1; continue; } held++;
          const L = cmdFitLine(0, P.map(agPt)), w = sound(L); if (w) bad[w] = [seed, P];
          for (let i = 0; i + 1 < F.parts.length; i++) { const u = F.parts[i].pts, v = F.parts[i + 1].pts[0], z = u[u.length - 1]; if (z[0] !== v[0] || z[1] !== v[1]) ends++; if (F.parts[i].open === F.parts[i + 1].open) ends++; }
          const D = [{ pts: P }]; for (const p of F.pts) far = Math.max(far, off(D, p[0] + 0.5, p[1] + 0.5)); } }
      return { n, held, none, far, ends, bad, whys, size: [S.W, S.H] };`);
    check(`${name} (${r.size.join(' x ')}): ${r.held} of ${r.n} rough lines fitted; closed parts are closed, the parts hang together, never more than ${r.far.toFixed(1)} tiles off`, r.held >= r.n * 0.2 && !Object.keys(r.bad).length && r.ends === 0 && r.far <= 9.5, r);
  }
}

// 3 and 4. Where they stand; an attack at one of two ways in.
if (want(3)) {
  const c = mk();
  let r = run(c, `flat(); paint(0, 38, 49, 40, 'rock'); paint(12, 38, 14, 40, 'ground'); paint(34, 38, 36, 40, 'ground'); ready(); const O = addBuilding(0, 'outpost', 24, 50, true); O.stock.ammo = 400; for (let j = 41; j < 50; j++) { S.road[tIdx(13, j)] = 1; } ready();
    const us = put(0, 20, 24, 46, MIX), id = ord('cmdSet', 0, ids(us), 'line', [[6, 37], [42, 37]], 0, 1), g = agById(id), o = { fit0: g.ord.fit, say0: agDoing(g) }; sec(45);
    o.doing = agDoing(g); o.gates = g.ord.fit.gates; const at = (u) => { let k = 0; o.gates.forEach((q, i) => { if (dist2(u.x, u.y, q[0] + 0.5, q[1] + 0.5) < dist2(u.x, u.y, o.gates[k][0] + 0.5, o.gates[k][1] + 0.5)) k = i; }); return k; };
    o.near = us.map((u) => [at(u), Math.round(dist(u.x, u.y, o.gates[at(u)][0] + 0.5, o.gates[at(u)][1] + 0.5) * 10) / 10, u.type, u.y > 41, S.road[tIdx(Math.floor(u.task.cx), Math.floor(u.task.cy))], S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))] >= 0]); o.place = Math.max(...us.map((u) => dist(u.x, u.y, u.task.cx, u.task.cy)));
    // (an attack through the left one)
    const en = put(1, 7, 13, 24), eg = applyOrder(1, 'agNew', [ids(en)]); applyOrder(1, 'agOrder', [eg, 'attack', [[24, 47]]]); let most = 0, left = 99, met = ''; const past = new Set();
    o.dead = sec(120, () => { if (/Fighting off/.test(agDoing(g))) { met = agDoing(g); most = Math.max(most, us.filter((u) => u.task && u.task.go).length); left = Math.min(left, us.filter((u) => !u.dead && u.x > 28 && u.y > 40).length); } for (const u of live(en)) if (u.y > 44) past.add(u.id); return !live(en).length; });
    o.met = met; o.most = most; o.left = left; o.past = past.size; o.stood = !O.dead && O.owner === 0; o.lost = us.length - live(us).length; o.hi = g.ord.hi; sec(40); o.after = agDoing(g); o.off = live(us).map((u) => u.task && u.task.cx !== undefined ? dist(u.x, u.y, u.task.cx, u.task.cy) : 0).filter((d) => d > 1).length; o.w = g.ord.ln.p; return o;`);
  const by = [0, 1].map((k) => r.near.filter((q) => q[0] === k && q[1] < 4.5).length);
  check('two passes in the crags: a way in each, known the moment it is ordered', r.fit0 && r.fit0.gates.length === 2 && r.gates.length === 2, r);
  check(`robots at both (${by.join(' and ')} of 20), all on our side, none on the road, the rest between them`, by[0] >= 5 && by[1] >= 5 && by[0] + by[1] >= 15 && by[0] + by[1] < 20 && r.near.every((q) => q[3] && !q[4] && q[1] < 13) && r.place < 1.2, r);
  const lg = r.near.filter((q) => q[2] === 'railgunner' && q[1] < 4.5), sh = r.near.filter((q) => q[2] === 'bulwark');
  check('Bulwarks nearest the way in, Railgunners behind', sh.every((q) => q[1] < 1.9) && lg.every((q) => q[1] > 2.1), { sh, lg });
  check(`an attack through one: ${r.most} go to meet it, never all, the other is not left empty (${r.left})`, r.dead && /^Fighting off an attack/.test(r.met) && r.most >= 10 && r.most < 20 && r.left >= 1, r);
  check(`it is stopped at the pass (${r.past} of 7 got a few tiles past it; ${r.lost} of ours lost); they go back to their places`, r.past <= 2 && r.stood && r.lost <= 3 && r.after === 'Holding the line' && r.off <= 4, r);
  check('it remembers where the attack came', r.hi && r.hi.length === 1 && Math.abs(r.hi[0][0] - 13) <= 2, r.hi);
  // (enemies who only stand about off the open end of a line draw nobody off it; once they come round it they are met on their way)
  r = run(mk(), `flat(); const O = addBuilding(0, 'outpost', 20, 50, true); O.stock.ammo = 400; ready(); const us = put(0, 14, 17, 44, MIX), id = ord('cmdSet', 0, ids(us), 'line', [[10, 40], [24, 40]], 0, 1), g = agById(id), o = { far: [], met: [] }; sec(30);
    const off = () => Math.max(...live(us).map((u) => Math.max(0, 10 - u.x, u.x - 25, 38 - u.y, u.y - 46)));
    for (const [x, y] of [[36, 47], [37, 36]]) { const en = put(1, 8, x, y), eg = applyOrder(1, 'agNew', [ids(en)]); let m = 0; sec(30, () => { m = Math.max(m, off()); return false; }); o.far.push(Math.round(m * 10) / 10);
      applyOrder(1, 'agOrder', [eg, 'attack', [[20, 51]]]); o.met.push([sec(90, () => !live(en).length), live(us).length, O.dead ? 0 : 1, live(en).length]); for (const u of live(en)) u.dead = true; S.bots = S.bots.filter((u) => !u.dead); for (const u of live(us)) u.hp = u.maxHp; sec(25); }
    return o;`);
  check(`enemies standing off the end of a line draw nobody off it (${r.far.join(' and ')} tiles); coming round it they are met`, r.far.every((d) => d <= 2) && r.met.every((m) => m[0] && m[2]), r);
}

// 5. Defend a front.
if (want(5)) {
  const c = mk();
  let r = run(c, `flat(); const O = addBuilding(0, 'outpost', 24, 44, true); O.stock.ammo = 400; ready(); const h0 = hash(), o = { far: cmdFrontAt(0, 24, 40, 12) }; o.same = hash() === h0;
    o.on = o.far.parts.flatMap((p) => p.pts).map((p) => { let d = 9; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const a = Math.floor(p[0] + 0.5) + i, b = Math.floor(p[1] + 0.5) + j; if (inMap(a, b) && S.owner[tIdx(a, b)] === 0) d = Math.min(d, Math.sqrt(i * i + j * j)); } return d; });
    o.few = cmdFrontAt(0, 24, 40, 4).open; o.many = cmdFrontAt(0, 24, 40, 24).open; o.back = cmdFrontAt(0, 24, 68, 12); o.none = [cmdFrontAt(0, -3, 5, 9), cmdFrontAt(7, 5, 5, 9)];
    const us = put(0, 14, 24, 46, MIX), id = ord('cmdSet', 0, ids(us), 'front', [[24, 38]], 0, 1), g = agById(id); o.fit0 = !!g.ord.fit; sec(30); o.doing = agDoing(g); o.goal = CMD_GOALS.front.name; o.y0 = mid(g.ord.fit.parts[0])[1]; o.stand = us.map((u) => off(g.ord.fit.parts, u.x, u.y));
    const c0 = g.ord.ln.c.join(); sec(40); o.calm = g.ord.ln.c.join() === c0;
    // (land won in front of it: it moves up, but not at once)
    const N = addBuilding(0, 'outpost', 24, 36, true); N.stock.ammo = 100; ready(); const t0 = S.time; let moves = 0, last = c0; sec(60, () => { const c = g.ord.ln.c.join(); if (c !== last) { moves++; last = c; if (moves === 1) o.when = S.time - t0; } }); o.moves = moves; o.y1 = mid(g.ord.fit.parts.find((p) => p.open))[1]; sec(20); o.up = us.map((u) => off(g.ord.fit.parts, u.x, u.y));
    // (lost again while they fight: it stays till it is quiet)
    const en = put(1, 3, 24, 22), eg = applyOrder(1, 'agNew', [ids(en)]); applyOrder(1, 'agOrder', [eg, 'attack', [[24, 40]]]); sec(40, () => /Fighting off/.test(agDoing(g))); N.dead = true; S.bAt[tIdx(N.x, N.y)] = 0; S.buildings = S.buildings.filter((b) => b !== N); ready(); const c2 = g.ord.ln.c.join(); let moved = false; sec(200, () => { if (/Fighting off/.test(agDoing(g)) && g.ord.ln.c.join() !== c2) moved = true; return !live(en).length; }); o.fight = moved; sec(60); o.y2 = mid(g.ord.fit.parts.find((p) => p.open))[1];
    // (no border left at all: it stays where it stands)
    const c3 = g.ord.ln.c.join(); O.dead = true; S.bAt[tIdx(O.x, O.y)] = 0; S.buildings = S.buildings.filter((b) => b !== O); ready(); sec(60); o.gone = [g.ord.ln.c.join() === c3, mid(g.ord.fit.parts.find((p) => p.open))[1], agDoing(g)]; return o;`);
  check('the front near a click: along the border, on the enemy\'s side of it', r.far && r.far.why === '' && r.far.parts.length > 0 && r.on.every((d) => d < 3) && r.far.pts.every((p) => p[1] < 44) && r.same, r);
  check(`as long as they can hold: ${r.few} tiles for 4 robots, ${r.many} for 24`, r.few < r.many && r.few >= 6 && r.few < 14, r);
  check('off the map, or nobody\'s: null', r.none.every((x) => x === null), r.none);
  check('ordered: "Defend a front", they stand along it, and it says so', r.fit0 && r.goal === 'Defend a front' && r.doing === 'Holding the front' && r.stand.filter((d) => d < 2.2).length >= 11, r);
  check('with the border as it was it does not stir', r.calm, r.calm);
  check(`land won: it moves up, once, after a while (${Math.round(r.when)} s), and they with it`, r.moves >= 1 && r.moves <= 2 && r.when > 9 && r.when < 45 && r.y1 < r.y0 - 4 && r.up.filter((d) => d < 2.6).length >= 10, r);
  check('land lost in a fight: it keeps its line till the fight is over, then goes back', !r.fight && Math.abs(r.y2 - r.y0) < 3, [r.fight, r.y0, r.y1, r.y2]);
  check('the border gone: it stays where it stands', r.gone[0] && r.gone[2] === 'Holding the front', r.gone);

  r = run(c, `flat(); paint(0, 34, 49, 36, 'water'); paint(20, 34, 21, 36, 'ground'); ready(); const F = cmdFrontAt(0, 21, 33, 10), G = cmdFrontAt(0, 24, 30, 10); paint(20, 34, 21, 36, 'water'); ready(); return { F, G, shut: cmdFrontAt(0, 21, 33, 10), no: ord('cmdSet', 0, ids(put(0, 4, 24, 50)), 'front', [[21, 33]], 0, 1) };`);
  check('no border there yet: across the way he must come, at its narrowest', r.F && r.F.gates.length === 1 && r.F.gates[0][2] === 2 && Math.abs(r.F.gates[0][0] - 20.5) < 0.6, r);
  check('no way there on foot for him: no front, and the order says so', r.shut === null && /no enemy robot can come/.test(r.no), r);
  r = run(c, `flat(); return { F: cmdFrontAt(0, E.x, E.y + 2, 10), no: ord('cmdSet', 0, ids(put(0, 4, 24, 50)), 'front', [[E.x, E.y + 2]], 0, 1) };`);
  check('at the enemy\'s own base: no front of ours, and the order says why', r.F === null && /enemy's land/.test(r.no), r);

  r = run(mk(), `newGame({ shape: 0, seed: 12, size: 4, rough: 1, players: 2, humans: [0, 1], mode: 'versus', murmur: 'off', events: false, victory: 'territories' }); if (!S.terr) return { no: 1 }; const L = getE(S.players[0].lander), E = getE(S.players[1].lander), M = S.terr.m.slice().sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y));
    for (const m of S.terr.m) m.o = m.h = -1; for (const m of M.slice(0, 3)) { m.o = 0; } const map = ttyMap(), own = (t) => { const m = S.terr.m[map[t]]; return !!m && m.o === 0; }, m = M[2]; let best = null, bd = 1e9;
    for (let t = 0; t < S.W * S.H; t++) if (own(t) && t % S.W > 0 && !own(t - S.W) && cmdFar(0)[t] < 65535 && cmdFar(0)[t] < bd) { bd = cmdFar(0)[t]; best = t; }
    if (best === null) return { no: 2 }; const F = cmdFrontAt(0, best % S.W, (best / S.W) | 0, 14); if (!F) return { no: 3 }; const edge = F.parts.filter((p) => p.open).flatMap((p) => p.pts).map((p) => { let d = 99; for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) { const a = Math.round(p[0]) + i, b = Math.round(p[1]) + j; if (!inMap(a, b)) continue; const t = tIdx(a, b); if (own(t) && ((a > 0 && !own(t - 1)) || (b > 0 && !own(t - S.W)) || (a < S.W - 1 && !own(t + 1)) || (b < S.H - 1 && !own(t + S.W)))) d = Math.min(d, Math.sqrt(i * i + j * j)); } return d; });
    const at = [best % S.W, (best / S.W) | 0], z = agSpot(at[0], at[1] + 2) || at, us = put(0, 10, z[0], z[1]), id = ord('cmdSet', 0, ids(us), 'front', [at], 0, 1); if (typeof id !== 'number') return { no: id }; const g = agById(id), a = g.ord.ln.c.join(); sec(12); const T = S.terr.m.filter((q) => q.o !== 0).sort((p, q) => dist2(p.x, p.y, at[0], at[1]) - dist2(q.x, q.y, at[0], at[1]))[0]; T.o = T.h = 0; let when = 0; const t0 = S.time; sec(60, () => { if (g.ord.ln.c.join() !== a) { when = S.time - t0; return true; } }); return { edge, when, held: S.terr.m.filter((q) => q.o === 0).length };`);
  check('Territories: along the edge of the territories held, and it goes along when one is taken', !r.no && r.edge.length > 0 && r.edge.every((d) => d <= 7.5) && r.when >= 0, r);
}

// 6. Several armies on one line.
if (want(6)) {
  const r = run(mk(), `flat(); const O = addBuilding(0, 'outpost', 24, 48, true); O.stock.ammo = 900; ready(); const A = put(0, 12, 12, 42), B = put(0, 6, 36, 42), C = put(0, 9, 24, 43), P = [[6, 38], [42, 38]], o = { at: {} };
    const give = (us, p) => ord('cmdSet', 0, ids(us), 'line', p || P, 0, 1), a = agById(give(A)), b = agById(give(B, [[41, 39], [7, 37]])), q = agById(give(C, [[8, 38], [25, 37], [40, 39]])); 
    const see = () => [a, b, q].filter((g) => agById(g.id) && cmdOn(g) && g.ord.rr && g.ord.goal === 'line').map((g) => [g.n, g.ord.rr[0], g.ord.rr[1], g.ord.fit.parts[0].pts[0][0], g.ord.fit.parts[g.ord.fit.parts.length - 1].pts.slice(-1)[0][0], agMembers(g).length]).sort((x, y) => x[1] - y[1]);
    sec(40); o.three = see(); o.lk = new Set([a, b, q].map((g) => g.ord.lk)).size; o.gap = (() => { const x = [...A, ...B, ...C].map((u) => u.x).sort((p, z) => p - z); let m = 0; for (let k = 1; k < x.length; k++) m = Math.max(m, x[k] - x[k - 1]); return [m, x[0], x[x.length - 1]]; })(); o.mix = [Math.max(...A.map((u) => u.x)), Math.min(...C.map((u) => u.x)), Math.max(...C.map((u) => u.x)), Math.min(...B.map((u) => u.x))];
    ord('cmdSet', q.id, [], 'push', [[24, 12]], 0, 0); sec(5); o.left = see(); ord('cmdSet', q.id, [], 'line', P, 0, 1); sec(12); o.again = see();
    q.ord.ph = 'back'; q.ord.m = [24, 50]; q.ord.t = S.time + 60; sec(5); o.back = see().filter((x) => x[0] !== q.n); q.ord.t = S.time - 20; sec(30); o.home = [q.ord.ph, see()]; 
    ord('agDisband', a.id); sec(5); o.gone = see(); ord('command', ids(B), { i: 40, j: 46 }); sec(5); o.taken = [b.paused, see().filter((x) => x[0] !== b.n)]; ord('agResume', b.id); sec(10); o.res = see(); return o;`);
  const tiles = (l) => l.length > 0 && l[0][1] === 0 && l[l.length - 1][2] === 1 && l.every((x, k) => !k || (Math.abs(x[1] - l[k - 1][2]) < 1e-6 && Math.abs(x[3] - l[k - 1][4]) < 1.1));
  check('three armies on one line: one line, a stretch each, side by side in the order they stand', r.lk === 1 && r.three.length === 3 && r.three.map((x) => x[0]).join() === '1,3,2' && tiles(r.three), r);
  check('each stretch by its size (12, 9 and 6 robots), no gap between their robots and none mixed in', Math.abs(r.three[0][2] - 12 / 27) < 0.05 && Math.abs(r.three[1][2] - 21 / 27) < 0.05 && r.gap[0] < 3.2 && r.gap[1] < 9 && r.gap[2] > 39 && r.mix[0] < r.mix[1] + 0.8 && r.mix[2] < r.mix[3] + 0.8, r);
  check('one given another goal: the others close up; back on it, it has its place again', r.left.length === 2 && tiles(r.left) && r.again.length === 3 && tiles(r.again), r);
  check('one falling back: the same; and when it comes again', tiles(r.back) && r.back.length === 2 && r.home[0] === 'line' && tiles(r.home[1]) && r.home[1].length === 3, r);
  check('one disbanded, one taken over by hand (and given back)', tiles(r.gone) && r.gone.length === 2 && !!r.taken[0] && tiles(r.taken[1]) && r.taken[1].length === 1 && tiles(r.res) && r.res.length === 2, r);
  const f = run(mk(), `flat(); const O = addBuilding(0, 'outpost', 24, 44, true); O.stock.ammo = 900; ready(); const A = put(0, 8, 20, 44), B = put(0, 8, 28, 44), a = agById(ord('cmdSet', 0, ids(A), 'front', [[22, 38]], 0, 1)), n0 = cmdShow(a.ord.ln).open, b = agById(ord('cmdSet', 0, ids(B), 'front', [[27, 39]], 0, 1)); sec(25); return { lk: a.ord.lk === b.ord.lk, same: JSON.stringify(a.ord.ln) === JSON.stringify(b.ord.ln), n0, n1: cmdShow(a.ord.ln).open, r: [a.ord.rr, b.ord.rr] };`);
  check(`two armies on one front share it, and hold more of it (${f.n0.toFixed(0)} tiles, then ${f.n1.toFixed(0)})`, f.lk && f.same && f.n1 > f.n0 + 3 && Math.abs(f.r[0][1] - f.r[1][0]) < 1e-6, f);
  const w = run(mk(), `flat(); const O = addBuilding(0, 'outpost', 24, 44, true); O.stock.ammo = 900; ready(); const A = put(0, 10, 20, 44), B = put(0, 10, 28, 44), a = agById(ord('cmdSet', 0, ids(A), 'front', [[20, 30]], 0, 1)), b = agById(ord('cmdSet', 0, ids(B), 'front', [[31, 29]], 0, 1)); sec(30); const x = (u) => u.x, L = [a, b].sort((p, q) => p.ord.rr[0] - q.ord.rr[0]).map((g) => agMembers(g).map(x)); return { lk: a.ord.lk === b.ord.lk, r: [a.ord.rr, b.ord.rr].sort((p, q) => p[0] - q[0]), x: [Math.max(...L[0]), Math.min(...L[1])] };`);
  check('told to defend it from two places well in front of the border: still one front, nobody doubled', w.lk && w.r[0][0] === 0 && Math.abs(w.r[0][1] - w.r[1][0]) < 1e-6 && w.r[1][1] === 1 && w.x[0] < w.x[1] + 0.8, w);
}

// 6b. Whatever took each there: a line, a front and a push to a line on the same ground are one line.
if (want(6)) {
  const r = run(mk(), `flat(); const O = addBuilding(0, 'outpost', 24, 46, true); O.stock.ammo = 900; ready(); const A = put(0, 10, 14, 44), B = put(0, 10, 30, 46), P = [[8, 38], [38, 38]], a = agById(ord('cmdSet', 0, ids(A), 'line', P, 0, 1)); sec(5);
    const b = agById(ord('cmdSet', 0, ids(B), 'adv', P, 0, 1)), F = cmdFit(0, P, 10, 'line', b.id); sec(70); const L = [a, b].sort((p, q) => p.ord.rr[0] - q.ord.rr[0]), at = [...A, ...B].map((u) => [u.task.cx, u.task.cy]); let same = 0; for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++) if (dist2(at[i][0], at[i][1], at[j][0], at[j][1]) < 0.04) same++;
    return { why: F.with, a: a.id, lk: a.ord.lk === b.ord.lk, ph: b.ord.ph, rr: L.map((g) => g.ord.rr), same };`);
  check('one army defends a line, another pushes to it: they share it, and no two robots have one place', r.why === r.a && r.lk && r.ph === 'line' && r.rr[0][0] === 0 && Math.abs(r.rr[0][1] - r.rr[1][0]) < 1e-6 && r.rr[1][1] === 1 && r.same === 0, r);
  const l = run(mk(), `flat(); ready(); const A = put(0, 12, 18, 50), B = put(0, 12, 32, 50); ord('cmdSet', 0, ids(A), 'line', [[10, 38], [30, 38]], 0, 1); sec(2); const Q = [[16, 38], [37, 38]], F = cmdFit(0, Q, 12, 'line', 0), end = Math.max(...F.parts.flatMap((p) => p.pts).map((p) => p[0])); ord('cmdSet', 0, ids(B), 'line', Q, 0, 1); sec(45); const x = live(A.concat(B)).map((u) => u.x); return { end, x: [Math.min(...x), Math.max(...x)] };`);
  check('a second line that goes on past the first makes it longer: shown before the click, and held to its end', l.end > 35.5 && l.x[0] < 12.5 && l.x[1] > 34, l);
  const w = run(mk(), `flat(); paint(0, 36, 49, 38, 'water'); paint(23, 36, 25, 38, 'ford'); ready(); const A = put(0, 14, 24, 46, MIX), g = agById(ord('cmdSet', 0, ids(A), 'line', [[10, 37], [38, 37]], 0, 1)); sec(40); return { wet: live(A).filter((u) => S.terrain[tIdx(Math.floor(u.x), Math.floor(u.y))] === T_WATER).length, over: live(A).filter((u) => u.y < 37).length, near: live(A).filter((u) => dist(u.x, u.y, 24.5, 39) < 6).length };`);
  check('at a ford: on our own bank by it, nobody in the water', w.wet === 0 && w.over === 0 && w.near >= 12, w);
}

// 6c. One of two armies on a line without a robot left: the line is the other's, shared out once; and shared again once when new robots come.
if (want(6)) for (const [goal, P] of [['line', [[14, 44], [34, 44]]], ['front', [[24, 46]]], ['adv', [[14, 40], [34, 40]]]]) {
  const r = run(mk(), `flat(); L.stock.ammo = 900; const P = ${JSON.stringify(P)}, a = agById(ord('cmdSet', 0, ids(put(0, 10, 20, 52, MIX)), '${goal}', P, 0, 1)), B = put(0, 8, 29, 52, MIX), b = agById(ord('cmdSet', 0, ids(B), '${goal}', P, 0, 1)), o = {}; sec(40); let last = '';
    const turns = (s) => { let n = 0; last = JSON.stringify([a.ord.rr, b.ord.rr]); sec(s, () => { const v = JSON.stringify([a.ord.rr, b.ord.rr]); if (v !== last) { n++; last = v; } return false; }); return n; }; const both = () => [a, b].map((g) => g.ord.rr).sort((p, q) => p[0] - q[0]);
    o.two = both(); for (const u of B) if (!u.dead) killBot(u, true); o.lost = turns(30); o.one = a.ord.rr; ord('agAdd', b.id, ids(put(0, 8, 29, 50, MIX))); o.back = turns(60); o.again = both(); return o;`);
  const side = (l) => l[0][0] === 0 && l[1][1] === 1 && l[0][1] === l[1][0] && l[0][1] > 0.3 && l[0][1] < 0.7;
  check(`${goal}: an army with nobody left leaves the line to the other at once and for good (${r.lost} change${r.lost === 1 ? '' : 's'} in 30 s), and has its stretch again with new robots`, side(r.two) && r.lost === 1 && r.one[0] === 0 && r.one[1] === 1 && r.back >= 1 && r.back <= 4 && side(r.again), r);
}

// 7. Saves.
if (want(7)) {
  const r = run(mk(), `flat(); paint(0, 38, 49, 40, 'rock'); paint(12, 38, 14, 40, 'ground'); paint(34, 38, 36, 40, 'ground'); ready(); const O = addBuilding(0, 'outpost', 24, 50, true); O.stock.ammo = 400; ready(); const us = put(0, 14, 24, 46, MIX), two = put(0, 6, 30, 46), id = ord('cmdSet', 0, ids(us), 'line', [[6, 37], [42, 37]], 0, 0), G = () => agById(id), id2 = ord('cmdSet', 0, ids(two), 'front', [[24, 44]], 0, 1); const o = { bad: {}, on: {} };
    const twin = (name, s) => { const save = serializeGame(), h = hash(); sec(s); const a = hash(); deserializeGame(save); const same = hash() === h; sec(s); o.on[name] = [same, a === hash()]; };
    sec(30); twin('line', 25); const en = put(1, 9, 13, 26), eg = applyOrder(1, 'agNew', [ids(en)]); applyOrder(1, 'agOrder', [eg, 'attack', [[24, 47]]]); sec(40, () => /Fighting off/.test(agDoing(G()))); twin('fight', 20);
    const e2 = put(1, 34, 13, 30), g2 = applyOrder(1, 'agNew', [ids(e2)]); applyOrder(1, 'agOrder', [g2, 'attack', [[24, 47]]]); sec(90, () => G().ord.ph === 'back'); o.ph = G().ord.ph; twin('back', 15);
    const save = serializeGame(); const x0 = JSON.parse(save), k = x0.agroups.findIndex((g) => g.id === id);
    const tryIt = (n, f) => { const x = JSON.parse(save); f(x.agroups[k].ord, x); let ok = true; try { deserializeGame(JSON.stringify(x)); } catch { ok = false; } o.bad[n] = ok; };
    tryIt('fine', () => {}); tryIt('ln', (d) => { d.ln = {}; }); tryIt('c', (d) => { d.ln.c[2] = 'xyz'; }); tryIt('off', (d) => { d.ln.c[0] = 5000; }); tryIt('run', (d) => { d.ln.c[2] = 'a'.repeat(90); }); tryIt('p', (d) => { d.ln.p = []; }); tryIt('p2', (d) => { d.ln.p[0][1] = 9999; }); tryIt('w', (d) => { d.ln.p[0][2] = 'x'; }); tryIt('rr', (d) => { d.rr = [0.5, 0.2]; }); tryIt('mb', (d) => { d.mb = 'drop'; }); tryIt('hi', (d) => { d.hi = [[1]]; }); tryIt('fit', (d) => { d.fit = 5; }); tryIt('fitp', (d) => { d.fit.parts = [{}]; }); tryIt('gate', (d) => { d.fit.gates = [['a', 1, 2]]; }); tryIt('lk', (d) => { d.lk = 'x'; }); tryIt('nx', (d) => { d.nx = 7; }); tryIt('fa', (d) => { d.fa = [1e9, 2]; }); tryIt('other', (d) => { d.goal = 'push'; d.pts = [[5, 5]]; d.ph = 'gather'; });
    // (a save from before: only the line drawn)
    const old = JSON.parse(save); for (const g of old.agroups) { const d = g.ord; if (d.goal === 'front') { d.goal = 'line'; d.pts = [[10, 44], [38, 44]]; } for (const q of ['lk', 'ln', 'rr', 'fit', 'mb', 'hi', 'nx', 'lkT', 'fa']) delete d[q]; d.ph = 'line'; } for (const u of old.bots) if (u.task) delete u.task.gt; deserializeGame(JSON.stringify(old)); sec(8); o.old = agList(0).map((g) => [g.ord.goal, !!g.ord.fit, g.ord.ph, agDoing(g)]); return o;`);
  check('loaded while holding, in a fight and falling back, the game goes on the same', r.ph === 'back' && Object.values(r.on).every((x) => x[0] && x[1]), r);
  const { fine, ...broken } = r.bad;
  check(`a save with a line loads; ${Object.keys(broken).length} broken ones are refused`, fine && Object.values(broken).every((x) => !x), r.bad);
  check('a save from before (only the points drawn) goes on, on the ground as it is', r.old.length === 2 && r.old.every((x) => x[1]), r.old);
}

// 7b. Saves in every state the ground and the fighting bring an army to: each reached as play does, opened again, and played on the same.
if (want(7)) {
  // `see(s)`: play s seconds, the save tried every one of them: '' or when it was refused. `on(s)`: saved, then s seconds more, and the saved game as long: the same?
  const SEE = `globalThis.opens = () => { const save = serializeGame(), h = hash(), was = S; let r = ''; try { deserializeGame(save); if (hash() !== h) r = 'another game'; } catch (e) { r = e.message; } S = was; return r; };
    globalThis.see = (s) => { let r = ''; sec(s, () => { if (S.tick % 30 === 0 && !r) { const w = opens(); if (w) r = w + ' at ' + S.tick; } return !!r; }); return r; };
    globalThis.on = (s) => { const save = serializeGame(); sec(s); const a = hash(), was = S; try { deserializeGame(save); } catch (e) { S = was; return e.message; } sec(s); const b = hash(); S = was; return a === b ? '' : 'plays on otherwise'; };
    globalThis.zero = () => S.agroups.filter((g) => [g.ord.fit, g.ord.to].some((f) => f && f.gates.some((q) => !(q[2] > 0)))).length;`;
  for (const [goal, pts] of [['line', [[16, 36], [32, 36]]], ['front', [[24, 40]]], ['adv', [[16, 36], [32, 36]]]]) {
    const r = run(mk(), `${SEE} flat(); L.stock.ammo = 900; paint(0, 34, S.W - 1, 37, 'water'); paint(24, 34, 24, 37, 'bridge'); for (let j = 34; j <= 37; j++) S.wown[tIdx(24, j)] = 0; ready(); const id = ord('cmdSet', 0, ids(put(0, 10, 24, 50, MIX)), '${goal}', ${JSON.stringify(pts)}, 0, 1), g = agById(id), o = {}; if (!g) return { id };
      o.whole = see(30); o.gates = [g.ord.ph, g.ord.fit.gates.length]; setRoad(24, 37, false); computeZones(); o.wrecked = see(6); ord('agAdd', id, ids(put(0, 6, 24, 54, 'warbot'))); o.more = see(25); o.fit = g.ord.fit; o.zero = zero(); o.on = on(6);
      const old = JSON.parse(serializeGame()); for (const q of old.agroups) for (const f of [q.ord.fit, q.ord.to]) if (f) f.gates = [[24, 37.5, 0]]; try { deserializeGame(JSON.stringify(old)); o.old = ''; } catch (e) { o.old = e.message; } sec(3); return o;`);
    check(`${goal}: the bridge at its one way in wrecked, then more robots: the game opens at every second of it, and plays on the same`, r.gates && r.gates[0] === 'line' && r.gates[1] === 1 && [r.whole, r.wrecked, r.more, r.on].every((w) => w === ''), r);
    check('... the way that closed shows closed; a game saved with a way 0 wide opens', r.fit && !r.fit.gates.length && r.fit.parts.every((p) => !p.open) && r.zero === 0 && r.old === '', r);
  }
  let r = run(mk(), `${SEE} newGame({ shape: 36, rough: 2, seed: 3, size: 2, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, upgrades: 'off' }); const L = getE(S.players[0].lander), o = { n: 0, shut: 0, bad: [] }; L.stock.ammo = 900; S.sn.next = 1; sec(3); const C = [];
    for (let y = 6; y < S.H - 6 && C.length < 60; y += 4) for (let x = 6; x < S.W - 6; x += 3) for (const [dx, dy] of [[5, 0], [0, 5]]) { const P = [[x - dx, y - dy], [x + dx, y + dy]]; let near = false; for (let q = -2; q <= 2 && !near; q++) for (let p = -2; p <= 2; p++) if (inMap(x + p, y + q) && S.tidal[tIdx(x + p, y + q)]) { near = true; break; } if (!near) continue; const F = cmdFit(0, P, 10, 'line', 0); if (F.why || !F.gates.length) continue; C.push([P, cmdFitLine(0, P.map(agPt))]); }
    S.sn.next = S.time + 1; sec(4); const lost = C.filter(([P, l]) => { const st = cmdSteps(cmdWays().m, l.c); return l.p.some((p) => st.slice(p[0], p[1]).every((s) => !s.open)); }); o.lost = lost.length; // (those with a way in the thaw closes)
    for (const [P] of lost.filter((e, k) => k % Math.ceil(lost.length / 4) === 0)) { if (!S.sn.w) { S.sn.next = S.time + 1; sec(4); } const id = ord('cmdSet', 0, ids(put(0, 10, L.x, L.y - 4, MIX)), 'line', P, 0, 1), g = agById(id); if (!g) continue; o.n++; let w = see(6); S.sn.next = S.time + 1; w = w || see(5); ord('agAdd', id, ids(put(0, 6, L.x, L.y - 4, 'warbot'))); w = w || see(6); if (zero()) w = w || 'a way 0 wide'; if (g.ord.ln.p.length > g.ord.fit.parts.filter((p) => p.open).length) o.shut++; if (w) o.bad.push([P, w]); ord('agDisband', id); } o.on = on(5); return o;`);
  check(`the Hard Crossing: ${r.n} lines with a way in over the ice (of ${r.lost}), which thaws, then more robots: the game opens at every second of it`, r.n >= 3 && r.shut >= 1 && !r.bad.length && r.on === '', r);

  r = run(mk(), `${SEE} flat(); L.stock.ammo = 900; const o = {}, us = put(0, 8, 24, 40, MIX), id = ord('cmdSet', 0, ids(us), 'adv', [[14, 30], [34, 30]], 0, 1), g = agById(id), d = g.ord; sec(6);
    for (const u of us) u.task = { type: 'hold', rally: g.flag, slot: 0 }; cmdPlaces(us, -1.2, 30, Math.PI); o.west = opens(); cmdPlaces(us, S.W + 1.4, S.H + 2, 0); o.south = opens(); o.at = us.every((u) => u.task.cx >= 0 && u.task.cx < S.W && u.task.cy >= 0 && u.task.cy < S.H); // (a fight at the edge of the map: they stop short of an enemy, a few tiles back from him)
    d.lanes = [[[S.W - 1, S.H - 2], [S.W - 1, S.H - 12]]]; d.lw = [1]; d.tm = [us.map((u) => u.id)]; d.rem = 10; d.rr = [0, 0.4]; const line = cmdAdvLine; cmdAdvLine = () => null; cmdAdvFront(g, 6, 8); d.lanes[0].reverse(); o.edge = opens(); cmdAdvFront(g, 9, 8); cmdAdvLine = line; o.edge2 = opens(); o.plain = [d.ln === undefined, d.fit.parts.length, d.fit.parts[0].pts]; // (its way along the edge of the map, and no line the ground takes; it had held one before)
    return o;`);
  check('at the very edge of the map: robots\' places and the front an army goes forward on stay on it, and the game opens', [r.west, r.south, r.edge, r.edge2].every((w) => w === '') && r.at && r.plain[0], r);
  r = run(mk(), `${SEE} flat(); L.stock.ammo = 900; paint(17, 30, 31, 44, 'water'); paint(18, 31, 30, 43, 'ground'); ready(); const us = put(0, 9, 24, 38, 'warbot'), id = ord('cmdSet', 0, ids(us), 'adv', [[20, 36], [28, 36]], 0, 2), g = agById(id), d = g.ord; sec(20); const o = { ph: d.ph };
    const T = [[24, 38], [24, 38]]; d.ph = 'adv'; d.lanes = [T]; d.lw = [1]; d.tm = [us.map((u) => u.id)]; d.rem = 0; d.as = 'in'; d.th = [24, 34]; o.fight = opens(); const plan = cmdAdvPlan; cmdAdvPlan = () => false; cmdAdvBack(g, agFlag(g), us, 'back', 9, 20); o.back = opens(); sec(3); o.noway = opens(); cmdAdvPlan = plan; sec(3); o.after = opens(); return o;`);
  check('driven off on the very spot it set out from, with nowhere to go back to: the game opens', [r.fight, r.back, r.noway, r.after].every((w) => w === ''), r);
  r = run(mk(), `${SEE} flat(); L.stock.ammo = 900; const o = {}, P = [[8, 40], [40, 40]]; for (let k = 0; k < 6; k++) ord('cmdSet', 0, ids(put(0, 40, 10 + (k % 3) * 14, 46 + (k > 2 ? 8 : 0), MIX)), 'line', P, 0, 1); o.n = agList(0).map((g) => agMembers(g).length); o.over = ord('agAdd', agList(0)[0].id, ids(put(0, 9, 24, 62, 'warbot'))); o.six = see(12); o.one = new Set(agList(0).map((g) => g.ord.lk)).size; o.on = on(4); for (const g of agList(0).slice(0, 5)) for (const u of agMembers(g)) killBot(u, true); o.dead = see(5); for (const u of agMembers(agList(0)[5])) killBot(u, true); o.all = see(5); o.on2 = on(4); return o;`);
  check('six armies of 40 on one line, then all of them dead: the game opens, and plays on the same', r.n.length === 6 && r.n.every((n) => n === 40) && r.one === 1 && [r.six, r.on, r.dead, r.all, r.on2].every((w) => w === ''), r);
}

(async () => {
  // 8. Without a line given, the very same game as before.
  if (want(8)) {
    let was = null; try { was = new vm.Script(FILES.map((f) => { try { return execFileSync('git', ['show', `${OLD}:js/${f}.js`], { cwd: ROOT, maxBuffer: 1 << 28, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { if (f === 'util') throw e; return ''; } }).join('\n') + `;(${help.toString()})();`, { filename: 'before.js' }); } catch { console.log(`SKIP the same game as before: commit ${OLD} is not here`); }
    if (was) for (const [name, set] of [['the Murmur, events, a computer rival', 'mode: \'versus\', difficulty: \'normal\', players: 2, humans: [0], size: 2'], ['four colonies, two people', 'mode: \'versus\', difficulty: \'hard\', players: 4, humans: [0, 1], size: 3, murmur: \'off\'']]) {
      const code = `newGame({ seed: 77, shape: 0, ${set} }); const L = getE(S.players[0].lander), E = getE(S.players[1].lander); L.stock.ammo = 60; const us = []; for (let k = 0; k < 24; k++) { const s = agSpot(L.x + 3 + (k % 5), L.y + 3 + ((k / 5) | 0), 3); if (s) us.push(addBot(0, MIX[k % 10], s[0], s[1])); } const h = [], hh = () => { const D = (S.agroups || []).map((g) => [g, g.dl]); for (const [g] of D) delete g.dl; const x = hash(); for (const [g, d] of D) if (d) g.dl = d; return x; }, raid = agSpot(E.x + 8, E.y) || [L.x, L.y]; const own = (us, k, p) => { const g = ord('agNew', ids(us)); ord('agOrder', g, k, [p], 0, 0, 1); }; 
        while (S.tick < 9000 && S.winner < 0) { const t = S.tick, G = agList(0), m = agSpot(Math.round((L.x + E.x) / 2), Math.round((L.y + E.y) / 2)) || [L.x, L.y]; if (t === 60) own(us.slice(0, 10), 'attack', m); if (t === 120) own(us.slice(10, 18), 'raid', raid); if (t === 150) { const g = ord('agNew', ids(us.slice(18))); ord('agOrder', g, 'defend', [[L.x + 6, L.y]], 8); } if (t === 3000 && G[1]) ord('agOrder', G[1].id, 'attack', [m], 0); simStep(SIM_STEP); if (S.tick % 150 === 0) h.push(hh()); } return { h, cs: S.agroups.length };`;
      const a = run(mk(was), code), b = run(mk(), 'CARRY_FILL.full = CARRY_FILL.far = -1; ' + code); let k = 0; // (without the carriers' rule that came since: carrierWaits)
      while (k < a.h.length && a.h[k] === b.h[k]) k++;
      check(`nobody has a commander: the same game as before at all ${a.h.length} fingerprints (${name})`, a.h.length > 30 && k === a.h.length && b.h.length === k && b.cs === 3, { k, a: a.h.length, b: b.h.length, cs: b.cs });
    }
  }
  // 9. Twice the same; the lockstep.
  if (want(9)) {
    const SETUP = `newGame({ seed: 91, shape: 11, size: 2, players: 2, humans: [0, 1], mode: 'versus', murmur: 'off' }); for (const p of [0, 1]) { const L = getE(S.players[p].lander); L.stock.ammo = 80; for (let k = 0; k < 26; k++) { const s = agSpot(L.x + 3 + (k % 5), L.y + (p ? 3 : -3) + ((k / 5) | 0), 3); if (s) addBot(p, MIX[k % 10], s[0], s[1]); } }`;
    const ORD = `globalThis.orders = (p, k) => { const L = getE(S.players[p].lander), E = getE(S.players[1 - p].lander), us = S.bots.filter((u) => !u.dead && u.owner === p && isArmy(u) && !u.grp).map((u) => u.id), G = agList(p), at = (f) => [Math.round(L.x + (E.x - L.x) * f), Math.round(L.y + (E.y - L.y) * f)], y = at(0.3)[1];
      return [['cmdSet', [0, us.slice(0, 9), 'line', [[4, y], [S.W - 5, y + 1]], 0, 1]], ['cmdSet', [0, us.slice(0, 9), p ? 'line' : 'front', p ? [[6, y], [S.W - 6, y]] : [at(0.2)], 0, 1]], G[0] && ['cmdStyle', [G[0].id, 2]], ['cmdSet', [0, us.slice(0, 12), 'push', [at(0.6)], 0, 2]], G[1] && ['cmdSet', [G[1].id, [], 'front', [at(0.25)], 0, 1]], G[2] && ['cmdSet', [G[2].id, [], 'line', [[4, y], [S.W - 5, y + 1]], 0, 1]], G[0] && ['cmdDismiss', [G[0].id]]][k] || null; };`;
    const game = `${SETUP} ${ORD} const h = []; let k = 0; while (S.tick < 6600 && S.winner < 0) { if (S.tick % 900 === 60) { for (const p of [0, 1]) { const o = orders(p, k); if (o) applyOrder(p, o[0], o[1]); } k++; } simStep(SIM_STEP); if (S.tick % 150 === 0) h.push(hash()); } return { h, on: agList(0).concat(agList(1)).filter(cmdOn).map((g) => g.ord.goal) };`;
    const A = run(mk(), game), B = run(mk(), game);
    check(`the same game twice: the same at all ${A.h.length} fingerprints`, A.h.join() === B.h.join() && A.h.length > 30, [A.on, B.on]);
    const pre = mk(); vm.runInContext(SETUP, pre);
    const snap = vm.runInContext('serializeGame()', pre), log = [], devs = []; let seq = 0;
    const api = (send) => { const x = mk(); x.sendUp = send; vm.runInContext(ORD, x); const a = vm.runInContext('({ MP, mpStart, mpJoin, mpIn, mpFrame, deserializeGame, getS: () => S, hash: () => hashState() >>> 0, orders, lines: () => (S.agroups || []).filter((g) => cmdOn(g) && g.ord.ln).length })', x); return a; };
    const send = (m) => log.push({ ...JSON.parse(JSON.stringify(m)), seq: ++seq });
    for (const k of [0, 1]) { const x = api(send); x.deserializeGame(snap); x.mpStart({ me: k, humans: [0, 1], send }); x.live = true; devs.push(x); }
    const prints = [new Map(), new Map()], ticks = 4 * 60 * 30, n = [0, 0]; let reloaded = false, rejoined = false, lines = 0;
    for (let step = 0; step < ticks * 1.6 && devs[0].getS().tick < ticks && devs[0].getS().winner < 0; step++) {
      for (const x of devs) if (x.live) x.mpFrame(1 / 30 / 0.85);
      while (log.length) { const m = log.shift(); for (const x of devs) if (x.live) x.mpIn(JSON.parse(JSON.stringify(m))); }
      if (step % 900 === 60) devs.forEach((x, k) => { if (!x.live || !x.MP.on || x.MP.paused || (x.fresh && !rejoined)) return; const o = x.orders(k, n[k]++); if (o) x.MP.order(o[0], o[1]); });
      if (!reloaded && devs[0].getS().tick > ticks / 2) { reloaded = true; const x = api(send); x.mpJoin({ me: 1, send, speed: 1 }); x.live = true; x.fresh = true; devs[1] = x; prints[1] = new Map(); }
      if (devs[1].fresh && devs[1].MP.on && !rejoined && !devs[1].MP.ctl.get(1).slice(-1)[0].ai) rejoined = true;
      devs.forEach((x, k) => { if (!x.live || !x.MP.on) return; const t = x.getS().tick; if (k === 1 && x.fresh && t <= x.MP.snapTurn * 3) return; if (t % 30 === 0 && !prints[k].has(t)) prints[k].set(t, x.hash()); });
      lines = Math.max(lines, devs[0].lines());
    }
    let same = 0, bad = 0; for (const [t, h] of prints[1]) if (prints[0].has(t)) { if (prints[0].get(t) === h) same++; else bad++; }
    check(`two devices over the lockstep, ${lines} commanders on lines, one reloading: ${same} fingerprints the same`, bad === 0 && same > 40 && lines >= 3 && rejoined && devs.every((x) => x.MP.desyncs === 0), { same, bad, lines, rejoined, des: devs.map((x) => x.MP.desyncs) });
  }
  // 10. Real maps: a line drawn across the way between the two bases has the enemy on the side he comes from, whichever way it was drawn.
  if (want(10)) {
    for (const [seed, size, lines] of [[9, 2, [[[23, 49], [20, 31]], [[27, 32], [30, 23]], [[24, 24], [18, 43]], [[14, 45], [11, 22]]]], [13, 2, [[[36, 54], [24, 34]]]], [11, 2, [[[30, 30], [40, 15]], [[28, 34], [42, 12]]]], [7, 2, null]]) {
      const r = run(mk(), `newGame({ shape: 0, seed: ${seed}, size: ${size}, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, upgrades: 'off' }); computeZones(); computeTerritory();
        const A = getE(S.players[0].lander), B = getE(S.players[1].lander), dx = B.x - A.x, dy = B.y - A.y, d = Math.sqrt(dx * dx + dy * dy), given = ${JSON.stringify(lines)}, L = given || [];
        if (!given) for (let k = 0; k < 24; k++) { const f = 0.2 + (k % 6) * 0.11, l = 5 + (k % 4) * 2, s = ((k * 7) % 5 - 2) * 3, t = ((k % 3) - 1) * 0.35, x = A.x + dx * f - (dy / d) * s, y = A.y + dy * f + (dx / d) * s, ux = -dy / d + t * dx / d, uy = dx / d + t * dy / d; L.push([[x - ux * l, y - uy * l], [x + ux * l, y + uy * l]].map((p) => p.map(Math.floor))); }
        let n = 0; const bad = [];
        for (const P of L) for (const Q of [P, P.slice().reverse()]) {
          if (Q.some((p) => p[0] < 1 || p[1] < 1 || p[0] >= S.W - 1 || p[1] >= S.H - 1)) continue; const F = cmdFitLine(0, Q.map(agPt)); if (typeof F === 'string') continue;
          const m = cmdWays().m, st = cmdSteps(m, F.c), was = cmdShut(m, st), E = cmdFlood(m, cmdFrom(0).map((t) => [t, 0])), H = cmdFlood(m, [[tIdx(A.x, A.y), 0]]); cmdOpen(m, was); // (the line shut: which side does he reach first, and we)
          let v = 0, h = 0, len = 0; for (const s of st) if (s.open) { v += s.l * clamp(E[s.h] - E[s.e], -40, 40); h += s.l * clamp(H[s.e] - H[s.h], -40, 40); len += s.l; }
          if (v / len > 8 && h / len > 8) n++; else if (v / len < -8 && h / len < -8) { n++; bad.push(Q); }
        }
        return { n, bad };`);
      check(`map ${seed}: ${r.n} lines with him clearly on one side and us on the other all face him`, r.n >= (lines ? 2 * lines.length : 10) && !r.bad.length, r);
    }
  }
  console.log(fails ? `\ncommander-front-test: ${fails} FAILED` : '\ncommander-front-test: all passed');
  process.exit(fails ? 1 : 0);
})();

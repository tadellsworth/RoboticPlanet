// Headless checks of who knows of a cave, the warnings, and rivals attacking one (UG in js/defs.js; js/caves.js, aiCaveSpots in
// js/ai.js), on a generated Standard map with the real game code:
//  1. Traffic through a cave's portal teaches nobody who has nothing near it, however much of it there is.
//  2. A robot near the way in, while there is traffic, does; so does hearing the drilling once it breaks in.
//  3. What is in a cave a colony doesn't know is out of its orders' reach.
//  4. The warnings: armed foes by an unguarded way in, armed foes inside; not again within UG.warn seconds.
//  5. A rival that knows of a foe's cave raids it, in force where a gun covers it; the same rival in the same game that doesn't know never goes near it.
// Run: node tools/caves-rivals-test.js
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories', 'skies', 'caves', 'deep'];
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const mk = () => { const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c); return c; };
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// A game with player 0's nearest cave opened, a road through its tunnel and across its floor, an Ore Mine and a Depot down there.
const NEW = `
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const XY = (t) => [t % S.W, (t / S.W) | 0], said = (re) => S.msgs.filter((m) => re.test(m.text || '')).length;
  const mkGame = (more) => {
    newGame({ shape: 0, seed: 11, size: 2, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'hard', murmur: 'off', caves: true, ...more });
    const L = getE(S.players[0].lander), W = S.W, N = W * S.H;
    const C = S.ug.c.slice().sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y))[0];
    const fl = ugTiles(C).filter((t) => !tunEndWhy(t)).sort((a, b) => dist2(...XY(ugFold(a)), L.x, L.y) - dist2(...XY(ugFold(b)), L.x, L.y)), u = fl[0], f = ugFold(u);
    let s = -1, bd = 1e9;
    for (let t = 0; t < N; t++) if (!tunEndWhy(t) && S.zone[t] === S.zone[tIdx(L.x + 1, L.y + 2)] && S.owner[t] < 0) { const d = dist2(...XY(t), ...XY(f)); if (d > 9 && d < bd) { bd = d; s = t; } }
    const p = [s]; let [x, y] = XY(s); const [gx, gy] = XY(f);
    while (x !== gx || y !== gy) { x += Math.sign(gx - x); y += Math.sign(gy - y); p.push(y * W + x); }
    p[p.length - 1] = u;
    S.tunnels = S.tunnels || []; S.tunN = (S.tunN || 0) + 1;
    const T = { id: S.tunN, o: 0, p, d: p.length, acc: 0, fu: 0, a: 0, b: 0, op: 1, rd: p.length - 2, rl: 0, cv: null, u: 0, sp: 0, h: {} };
    const a = addBuilding(0, 'portal', s % W, (s / W) | 0, true), b = addBuilding(0, 'portal', u % W, (u / W) | 0, true);
    a.tun = b.tun = T.id; a.end = 0; b.end = 1; T.a = a.id; T.b = b.id; S.tunnels.push(T); C.op = 1; C.kn[0] = 3;
    tunChanged();
    const ore = ugTiles(C).filter((t) => S.res[t] === R_ORE), free = fl.filter((t) => !S.bAt[t]);
    const m = free.find((t) => ore.some((o) => dist2(...XY(o), ...XY(t)) <= 4)) ?? free[5];
    const mine = addBuilding(0, 'mine', ...XY(m), true), dep = addBuilding(0, 'depot', ...XY(free.filter((t) => t !== m)[8]), true);
    for (const t of fl.slice(1, 14)) if (!S.bAt[t] && !S.res[t]) setRoad(t % W, (t / W) | 0, true, 0);
    G = { C, T, W, N, L, s, u, mine: mine.id, dep: dep.id, a: a.id, b: b.id };
    return G;
  };
  // Warbots of mine up and down the tunnel, so there is traffic at both ends.
  const traffic = (n) => { const [x, y] = XY(tunStand(G.T, 0)), us = []; for (let k = 0; k < n; k++) us.push(addBot(0, 'warbot', x, y)); for (const P of S.players) P.aiT = 1e9; G.us = us; G.down = false; G.turn = 0; G.trips = 0; };
  const shuttle = () => { if (S.time >= G.turn) { G.turn = S.time + 12; G.down = !G.down; const ids = G.us.filter((u) => !u.dead).map((u) => u.id), [i, j] = XY(tunStand(G.T, G.down ? 1 : 0)); applyOrder(0, 'command', [ids, { i, j }]); } if (G.us.some((u) => u.tnI && !u.dead)) G.trips++; return false; };
`;

// ---- 1, 2. Traffic, and who sees it
const c1 = mk();
vm.runInContext('var G = null;', c1);
const s1 = run(c1, `${NEW}
  mkGame({ humans: [0, 1] }); traffic(3);
  const kn0 = G.C.kn.slice();
  const [sx, sy] = XY(G.s), far = S.buildings.concat(S.bots).filter((e) => e.owner === 1 && !e.dead).every((e) => dist2(e.x, e.y, sx, sy) > UG.see * UG.see);
  step(150, shuttle);
  const trips = G.trips, kn1 = G.C.kn.slice();
  // (theirs: a target in there can't be aimed at, a flag can't be put there)
  const mine = getE(G.mine), hid = ugHides(1, tIdx(mine.x, mine.y)), src = attackSources(1, mine, false, 'every').length + rallySources(1, mine.x, mine.y, 'all', false).length;
  // One of theirs comes to stand 10 tiles from the way in.
  const spot = []; for (let t = 0; t < G.N; t++) { const [x, y] = XY(t), d = dist2(x, y, sx, sy); if (d > 81 && d < 121 && walkable(t) && !S.bAt[t]) spot.push(t); }
  const w = addBot(1, 'warbot', ...XY(spot[0])); applyOrder(1, 'command', [[w.id], { i: w.x | 0, j: w.y | 0 }]);
  const saw = step(40, () => { shuttle(); return G.C.kn[1] === 3; });
  return { kn0, far, trips, kn1, hid, src, saw, kn2: G.C.kn.slice(), hid2: ugHides(1, tIdx(mine.x, mine.y)) };
`);
check('two and a half minutes of traffic teach nobody who has nothing near it', s1.kn0[1] === 0 && s1.far && s1.trips > 600 && s1.kn1[1] === 0, s1);
check('what is in there is out of the reach of its orders until then', s1.hid && s1.src === 0 && !s1.hid2, s1);
check('one robot ten tiles from the way in sees the traffic: it knows the cave', s1.saw && s1.kn2[1] === 3, s1);
const s2 = run(c1, `${NEW}
  mkGame({ humans: [0, 1] }); for (const P of S.players) P.aiT = 1e9;
  const o = S.ug.c.find((c) => c !== G.C && !c.op), W = S.W, f = ugFold(ugTiles(o).filter((t) => !tunEndWhy(t))[0]);
  // (they hear a bore to another cave from a building near its face; it breaks in a while later, with nothing of theirs near its ends)
  const T = { id: ++S.tunN, o: 0, p: [G.s, G.s + 1, f + S.ug.k * W], d: 1, acc: 0, fu: 0, a: 0, b: 0, op: 0, rd: 0, rl: 0, cv: null, u: 0, sp: 0, h: { 1: S.time } };
  T.a = addBuilding(0, 'portal', G.s % W, (G.s / W) | 0, true).id; getE(T.a).tun = T.id; // (a dig with no portal is dropped: tunSweep)
  S.tunnels.push(T); step(5); const before = o.kn[1];
  T.op = 1; T.d = 3; step(2);
  return { before, after: o.kn[1], me: o.kn[0] };
`);
check('hearing the drilling does too, once it breaks in', s2.before === 0 && s2.after === 3, s2);

// ---- 4. The warnings
const s4 = run(c1, `${NEW}
  mkGame({ humans: [0, 1] }); for (const P of S.players) P.aiT = 1e9; step(2);
  const [x, y] = XY(tunStand(G.T, 0));
  const foes1 = [addBot(1, 'warbot', x, y), addBot(1, 'warbot', x, y)]; for (const u of foes1) u.post = null;
  step(3); const gate = said(/by the way into your cave, and nothing of yours guards it/), msg = S.msgs.map((m) => m.text).filter((t) => /way into/.test(t))[0];
  step(20); const again = said(/by the way into your cave/);
  G.C.al = {}; const g = addBot(0, 'warbot', x, y); g.post = null; g.hp = g.maxHp = 1e6; g.ammo = 0; step(3); const guarded = said(/by the way into your cave/);
  g.dead = true; G.C.al = {};
  const [i, j] = XY(tunStand(G.T, 1)); for (const u of foes1) { u.x = i + 0.5; u.y = j + 0.5; u.path = null; u.task = null; u.fight = 0; }
  step(3); const inn = said(/inside your cave!/), m2 = S.msgs.map((m) => m.text).filter((t) => /inside your cave/.test(t))[0];
  const hit = step(60, () => { for (const u of foes1) u.ammo = 5; const M = getE(G.mine); if (!M || M.dead) return true; if (S.tick % 90 === 0 && !foes1[0].fight) applyOrder(1, 'command', [foes1.map((u) => u.id), { i: M.x, j: M.y, b: M.id }]); return said(/attacking your .* in the cave!/) > 0; });
  return { gate, msg, again, guarded, inn, m2, hit, m3: S.msgs.map((m) => m.text).filter((t) => /in the cave/.test(t))[0] };
`);
check('armed foes by an unguarded way in: a warning, not again within a minute, and none with a warbot there', s4.gate === 1 && s4.again === 1 && s4.guarded === 1, s4);
check('armed foes inside: a warning; and what they attack is said to be in the cave', s4.inn === 1 && s4.hit && !!s4.m3, s4);

// ---- 5. A rival raids the cave it knows of
const raid = (know, gun) => { const c = mk(); vm.runInContext('var G = null;', c); return run(c, `${NEW}
  mkGame({ humans: [0], difficulty: 'hard' });
  const E = getE(S.players[1].lander), base = getE(G.L.id);
  Object.assign(E.stock, { ammo: 60, alloy: 40, cement: 60 });
  for (let k = 0; k < 14; k++) { const u = addBot(1, 'warbot', E.x + 1 + (k % 4), E.y + 2); u.ammo = 5; }
  for (let k = 0; k < 6; k++) addBot(0, 'worker', G.L.x + 1, G.L.y + 2);
  G.C.kn[1] = ${know ? 3 : 0};
  // (with \`gun\`: a loaded turret among the buildings down there, which reaches all of the cave, and their warbots in their garrison)
  if (${gun ? 1 : 0}) { const M = getE(G.mine), t = ugTiles(G.C).filter((q) => canPlace(0, 'turret', ...XY(q)).ok).sort((a, b) => dist2(...XY(a), M.x, M.y) - dist2(...XY(b), M.x, M.y))[0]; const b = addBuilding(0, 'turret', ...XY(t), true); b.stock.ammo = 12; G.gun = b.id; for (const u of S.bots) if (u.owner === 1 && u.type === 'warbot') goGarrison(u); }
  S.time = Math.max(S.time, 420);
  S.players[1].aiT = 0; // (no traffic to see: what it knows is as set)
  let inAt = 0, most = 0, at0 = S.time, sent = 0, force = 0;
  step(420, () => { for (const id of [G.a, G.b, G.L.id]) { const b = getE(id); if (b && !b.dead) b.armor = BDEFS[b.type].armor; }
    const n = S.bots.filter((u) => !u.dead && u.owner === 1 && ugRow(u.y)).length; most = Math.max(most, n); if (n && !inAt) inAt = S.time - at0; if (S.players[1].caveRaid && !sent) { sent = 1; force = S.players[1].march ? S.players[1].marchN : 0; }
    const M = getE(G.mine), D = getE(G.dep); return inAt > 0 && S.time - at0 > inAt + 90; });
  const M = getE(G.mine), D = getE(G.dep), road = ugTiles(G.C).filter((t) => S.road[t]).length;
  return { force, gun: G.gun ? !getE(G.gun) || getE(G.gun).dead ? 'fell' : 'stands' : '', inAt: Math.round(inAt), most, sent, kn: G.C.kn[1], road, mine: M && !M.dead ? M.armor : 0, dep: D && !D.dead ? D.armor : 0, warned: said(/inside your cave!/), secs: Math.round(S.time - at0) };
`); };
const r1 = raid(true), r0 = raid(false), r2 = raid(true, true);
check('a rival that knows of my cave raids it, and I am warned', r1.sent && r1.inAt > 0 && r1.most > 0 && r1.warned > 0, r1);
check('the same rival, not knowing of it, never goes in', !r0.sent && r0.inAt === 0 && r0.kn === 0, r0);
check('with a gun over all of it, it comes in force: more of them than a raid', r2.sent && r2.force > 3 && r2.inAt > 0 && r2.mine + r2.dep < r0.mine + r0.dep, r2);
console.log(JSON.stringify({ knows: r1, doesnt: r0, guarded: r2 }));

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exitCode = fails ? 1 : 0;

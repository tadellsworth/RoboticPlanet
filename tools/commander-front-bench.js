// The bench for lines that read the ground (js/sim.js "Lines that read the ground"): the same army told to hold the same
// drawn line, by the game as it was before (`old`, a commit: robots spread evenly along the line as drawn) and as it is now
// (`new`), on ground of six kinds, each seed a map of its own:
//    open      open ground, nothing to lean on          pass      Chokepoint maps: crags with a way through
//    cliffs    Plateaus: cliffs and ramps               lakes     Lakes: water with necks of land between
//    river     River delta: fords                       lava      Volcano: lava and cliffs
// The line is drawn as a person would, across the way between the two bases with a straight stroke 18 to 24 tiles long, a
// little askew and a little off. Behind it stand an Outpost with Ammo, a Repair Station, two Mines and a Depot. Four waves of
// raiders, 45, 60, 70 and 85% of our army, 100 seconds apart, each from another place on the enemy's side some 24 tiles off by
// the way they walk, are ordered to attack the Depot, and take whatever way there is shortest. (Only lines count that do part
// the places they come from from the Depot, and buildings that shut nobody in.) Nobody builds and no computer
// thinks: only the holding differs. A line a kind of ground: how often the Depot still stood at the end (460 seconds at most; an
// army wiped out counts as lost), how often all five buildings did, what our army lost (in Foundry parts, of how many), and what it destroyed.
//   CMD_TRY='CMD.hold.ring=1.3' node tools/commander-front-bench.js ... tries other numbers (on the new side only).
//   node tools/commander-front-bench.js [seeds=6] [from=1] [only=open,lakes] [arm=new] [old=14f35271] [jobs=2] [hard=1] [n=16] [verbose] [json=file]
//        [plans=file] (where the lines were drawn: read from there, or written there, so that later runs fight over the same ones)
//   node tools/commander-front-bench.js trace lakes 3 new
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { fork, execFileSync } = require('node:child_process');

const KINDS = { open: 0, pass: 2, cliffs: 5, lakes: 11, river: 13, lava: 14 };
const FILES = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'], root = path.join(__dirname, '..');
const scripts = {};
function game(arm, old) {
  if (!scripts[arm]) scripts[arm] = new vm.Script(FILES.map((n) => (arm === 'old' ? execFileSync('git', ['show', `${old}:js/${n}.js`], { cwd: root, maxBuffer: 1 << 28, encoding: 'utf8' }) : fs.readFileSync(path.join(root, 'js', n + '.js'), 'utf8'))).join('\n') + `;(${bench.toString()})();`, { filename: `terrafall-${arm}.js` });
  const c = { console, sfx: () => {}, process };
  vm.createContext(c);
  scripts[arm].runInContext(c);
  if (arm === 'new' && process.env.CMD_TRY) vm.runInContext(process.env.CMD_TRY, c);
  return c;
}

/* (runs inside the game's own scope) */
function bench() {
  // (nobody here but army robots: the map of dangers for Workers and Haulers, a third of the time a step takes, is left empty)
  updateDanger = () => { const N = S.W * S.H; if (DANGER.s !== S) DANGER.maps = S.players.map(() => new Uint8Array(N)); DANGER.s = S; DANGER.t = S.time; DANGER.epoch = Math.floor(S.tick / 15); DANGER.guns = S.players.map(() => []); DANGER.foes = 0; }; // eslint-disable-line
  const start = (shape, seed) => {
    newGame({ shape, seed: seed * 7 + 3, size: 3, rough: shape ? 1 : 0, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, upgrades: 'off' });
    for (const u of S.bots) u.dead = true;
    S.bots = []; for (const b of S.buildings) b.garrison = [];
    return [getE(S.players[0].lander), getE(S.players[1].lander)];
  };
  /** Where it is fought, worked out by the new code and used by both: { line, dep, out, rep, mines, from: [4 places] }, or null. */
  globalThis.plan = (kind, shape, seed) => {
    const [A, B] = start(shape, seed), rng = (k) => hash2(seed, k, 613), W = S.W;
    const beside = (b) => agSpot(b.x, b.y, 1), a = beside(A), b = beside(B), P = findPath(a[0], a[1], b[0], b[1], undefined, { who: 0, noAir: true, noFerry: true, noRope: true });
    if (!P) return null;
    const zone = S.zone[tIdx(a[0], a[1])], spot = (x, y) => { const s = agSpot(clamp(Math.round(x), 1, W - 2), clamp(Math.round(y), 1, S.H - 2)); return s && S.zone[tIdx(s[0], s[1])] === zone ? s : null; };
    // (a building stands where there is ground all round it, so it shuts nobody in)
    const lot = (x, y) => { let o = null, bd = 36; for (let j = Math.floor(y) - 5; j <= y + 5; j++) for (let i = Math.floor(x) - 5; i <= x + 5; i++) { const d = dist2(i, j, x, y); if (d >= bd || i < 2 || j < 2 || i > W - 3 || j > S.H - 3 || S.zone[tIdx(i, j)] !== zone || S.bAt[tIdx(i, j)]) continue; let ok = true; for (let q = 0; q < 9 && ok; q++) { const t = tIdx(i + (q % 3) - 1, j + Math.floor(q / 3) - 1); ok = walkable(t) && S.elev[t] === S.elev[tIdx(i, j)] && !(S.ramp[t] === 1); } if (ok) { bd = d; o = [i, j]; } } return o; };
    for (let k = 0; k < 40; k++) {
      const f = 0.3 + 0.2 * rng(k * 5), c = Math.floor(P.length * f); if (c < 18 || c + 20 > P.length) continue;
      const at = (q) => { const t = P[clamp(q, 0, P.length - 1)]; return [t % W, (t / W) | 0]; }, m = at(c), p = at(c - 7), q = at(c + 7), l = Math.max(1, dist(p[0], p[1], q[0], q[1])), an = datan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2 + (rng(k * 5 + 1) - 0.5) * 0.5, h = 9 + 3 * rng(k * 5 + 2), sl = (rng(k * 5 + 3) - 0.5) * 6;
      if (l < 6) continue;
      const line = [spot(m[0] + dcos(an) * (h + sl), m[1] + dsin(an) * (h + sl)), spot(m[0] - dcos(an) * (h - sl), m[1] - dsin(an) * (h - sl))];
      if (!line[0] || !line[1] || dist(line[0][0], line[0][1], line[1][0], line[1][1]) < 14) continue;
      const F = cmdFit(0, line, 16); if (F.why || !F.parts.length) continue;
      const shut = 1 - F.open / F.all; if (kind === 'open' ? shut > 0.12 || F.gates.length : shut < 0.25 && !F.gates.length) continue;
      const dep = lot(...at(c - 9)), out = lot(...at(c - 13)), rep = dep && lot(dep[0] + 2, dep[1] + 2); if (!dep || !out || !rep) continue;
      const mines = [lot(dep[0] + dcos(an) * 5, dep[1] + dsin(an) * 5), lot(dep[0] - dcos(an) * 5, dep[1] - dsin(an) * 5)]; if (!mines[0] || !mines[1]) continue;
      if (new Set([dep, out, rep, ...mines].map(String)).size < 5) continue;
      // Where the waves start: 22 to 26 tiles from the Depot's side of the line by the way they walk, nearer the enemy's base than ours.
      const d = cmdFlood(cmdWays().m, [[tIdx(m[0], m[1]), 0]]), e = cmdFar(0), hm = cmdFar(0, true), all = [];
      for (let t = 0; t < d.length; t++) if (d[t] >= 110 && d[t] <= 135 && e[t] < hm[t] && d[t] < hm[t] - hm[tIdx(m[0], m[1])] + 40 && !S.bAt[t] && S.elev[t] >= 0) all.push(t);
      if (all.length < 12) continue;
      const from = [0, 1, 2, 3].map((w) => { const t = all[Math.floor(rng(900 + w) * all.length)]; return [t % W, (t / W) | 0]; });
      // (a line that parts them from it: the Depot on one side of it, all the waves on the other, by the way they walk)
      const G = cmdLay(0, cmdFitLine(0, line.map(agPt)), true), on = (p) => G.in[tIdx(p[0], p[1])] < G.out[tIdx(p[0], p[1])]; if (from.some((p) => on(p) === on(dep))) continue;
      return { kind, shape, seed, line, dep, out, rep, mines, from, fit: { all: F.all, open: F.open, gates: F.gates.length } };
    }
    return null;
  };
  const MIX = [Array(14).fill('warbot'), [...Array(9).fill('warbot'), 'bulwark', 'bulwark', 'railgunner', 'railgunner', 'skirmisher'], [...Array(8).fill('warbot'), 'bulwark', 'arccaster', 'arccaster', 'railgunner', 'skirmisher', 'skirmisher', 'torch'], [...Array(10).fill('warbot'), 'bulwark', 'torch', 'torch', 'arccaster']];
  const parts = (u) => BOTS[typeof u === 'string' ? u : u.type].parts || 1;
  globalThis.play = (M, n, hard, trace) => {
    start(M.shape, M.seed);
    const put = (type, p, stock) => { const s = agSpot(p[0], p[1]) || p, b = addBuilding(0, type, s[0], s[1], true); Object.assign(b.stock, stock || {}); return b; };
    const army = (p, list, x, y) => { const s0 = agSpot(x, y) || [x, y], z = S.zone[tIdx(s0[0], s0[1])], out = []; let k = 0; for (const type of list) for (let q = 0; q < 80; q++, k++) { const a = k * 2.399, r = 0.6 + 0.42 * Math.sqrt(k), i = Math.floor(x + 0.5 + dcos(a) * r), j = Math.floor(y + 0.5 + dsin(a) * r); if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === z) { out.push(addBot(p, type, i, j)); k++; break; } } return out; };
    const fill = (mix, want) => { const o = []; let v = 0; for (let k = 0; v < want - 0.5; k++) { const t = mix[(k * 5) % mix.length]; o.push(t); v += parts(t); } return o; };
    const dep = put('depot', M.dep, { cement: 20, fuel: 100, crystal: 100 }), O = put('outpost', M.out, { ammo: 400 }), all = [dep, O, put('repair', M.rep, { alloy: 200 }), ...M.mines.map((p) => put('mine', p))];
    computeZones(); computeTerritory();
    const list = Array.from({ length: n }, (_, k) => MIX[M.seed % 4][(k * 5) % MIX[M.seed % 4].length]), us = army(0, list, M.dep[0], M.dep[1]), had = us.reduce((a, u) => a + parts(u), 0);
    const gid = applyOrder(0, 'agNew', [us.map((u) => u.id)]), g = agById(gid); g.home = { b: O.id }; g.size = AGROUP.maxSize;
    const why = applyOrder(0, 'cmdSet', [gid, [], 'line', M.line, 0, 1]); if (typeof why === 'string') return { err: why };
    const T0 = S.time, foe = new Map(); let next = 30, w = 0, says = '';
    while (S.time - T0 < 460) {
      if (S.time - T0 >= next && w < 4) {
        const en = army(1, fill(MIX[(M.seed + w) % 4], had * [0.45, 0.6, 0.7, 0.85][w] * hard), M.from[w][0], M.from[w][1]), id = applyOrder(1, 'agNew', [en.map((u) => u.id)]);
        if (typeof id === 'number') applyOrder(1, 'agOrder', [id, 'attack', [agSpot(dep.x, dep.y, 1)]]); for (const u of en) foe.set(u.id, parts(u));
        w++; next += 100;
      }
      simStep(SIM_STEP);
      if (S.tick % 90 === 0 && ((w === 4 && S.time - T0 > next - 95 && !S.bots.some((u) => !u.dead && u.owner === 1 && isArmy(u))) || !us.some((u) => !u.dead) || (dep.dead && w === 4))) break; // (it is decided)
      if (trace && S.tick % 30 === 0) { const s = agDoing(g); if (s !== says) { says = s; console.log(`  ${Math.round(S.time - T0)}s ${s}  [${agMembers(g).length} ours, ${S.bots.filter((u) => !u.dead && u.owner === 1 && isArmy(u)).length} theirs, Depot ${dep.dead ? 'gone' : Math.round(dep.armor)}]`); } }
    }
    const down = (b) => b.dead || b.owner !== 0; let lost = 0, kill = 0;
    for (const u of us) if (getE(u.id) === undefined || getE(u.id) === null || u.dead) lost += parts(u); for (const [id, v] of foe) { const u = getE(id); if (!u || u.dead) kill += v; }
    const wiped = !us.some((u) => !u.dead); // (nobody left to hold it: the rest of them walk in)
    return { held: wiped || down(dep) ? 0 : 1, whole: wiped || all.some(down) ? 0 : 1, lost, had, kill, came: [...foe.values()].reduce((a, v) => a + v, 0) };
  };
}

const plan = (kind, seed) => JSON.parse(JSON.stringify(game('new').plan(kind, KINDS[kind], seed)));
if (process.send && process.argv[2] === 'worker') {
  process.on('message', (m) => { if (!m) process.exit(0); const [kind, seed, arm, old, n, hard, known] = m, M = known || plan(kind, seed); process.send({ m: m.slice(0, 6), M, r: M ? { ...game(arm, old).play(M, n, hard), fit: M.fit } : null }); });
} else if (process.argv[2] === 'trace') {
  const [, , , kind, seed, arm] = process.argv, M = plan(kind, +seed); console.log(JSON.stringify(M)); console.log(game(arm || 'new', '14f35271').play(M, 16, 1, true));
} else {
  const opt = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.split('='); return [k, v === undefined ? true : v]; }));
  const seeds = +(opt.seeds || 6), first = +(opt.from || 1), only = opt.only ? String(opt.only).split(',') : Object.keys(KINDS), arms = opt.arm ? [opt.arm] : ['old', 'new'], old = opt.old || '14f35271', jobs = [], out = new Map(), plans = opt.plans && fs.existsSync(opt.plans) ? JSON.parse(fs.readFileSync(opt.plans, 'utf8')) : {};
  for (const s of only) for (let k = first; k < first + seeds; k++) for (const a of arms) jobs.push([s, k, a, old, +(opt.n || 16), +(opt.hard || 1), plans[s + k] || null]);
  const total = jobs.length; let done = 0;
  const finish = () => {
    const pad = (s, n) => String(s).padStart(n);
    console.log(`${'ground'.padEnd(9)}${'line'.padEnd(6)}${pad('games', 6)}${pad('Depot stood', 13)}${pad('all stood', 11)}${pad('lost', 8)}${pad('of', 7)}${pad('killed', 8)}${pad('of', 7)}`);
    for (const s of only) for (const a of arms) {
      const rs = (out.get(s + a) || []).filter((r) => r && !r.err); if (!rs.length) continue;
      const av = (f) => (rs.reduce((n, r) => n + f(r), 0) / rs.length).toFixed(1);
      console.log(`${s.padEnd(9)}${a.padEnd(6)}${pad(rs.length, 6)}${pad(rs.filter((r) => r.held).length, 13)}${pad(rs.filter((r) => r.whole).length, 11)}${pad(av((r) => r.lost), 8)}${pad(av((r) => r.had), 7)}${pad(av((r) => r.kill), 8)}${pad(av((r) => r.came), 7)}`);
    }
    if (opt.plans) fs.writeFileSync(String(opt.plans), JSON.stringify(plans));
    if (opt.json) fs.writeFileSync(String(opt.json), JSON.stringify([...out]));
  };
  for (let w = 0; w < Math.min(+(opt.jobs || 2), jobs.length); w++) {
    const p = fork(__filename, ['worker']);
    const give = () => { const j = jobs.shift(); if (j) p.send(j); else p.send(null); };
    p.on('message', ({ m, M, r }) => { if (opt.plans) plans[m[0] + m[1]] = M; const k = m[0] + m[2]; if (!out.has(k)) out.set(k, []); out.get(k).push(r && { ...r, seed: m[1] }); if (opt.verbose || (r && r.err)) console.log(m.slice(0, 3).join(' '), JSON.stringify(r)); if (++done === total) finish(); give(); });
    give();
  }
}

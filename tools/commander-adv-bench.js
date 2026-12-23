// The bench for "Push to a line" (js/sim.js, the commander's goal 'adv'): the same army, from the same place, at a line a
// few tiles beyond a front the enemy holds, told to
//    adv      Push to a line, that line
//    line     Hold a line, the same line (what a player could do before)
//    attack   an Army Group's plain Attack, at the middle of that line
// The enemy's front is held by a commander of his own (Hold a line, Balanced), across the way between the two bases, some 12 tiles before his
// Outpost with Ammo and his Repair Station; ours stands about 24 tiles before it, with an Outpost and a Repair Station of its own behind it.
// Three strengths: ours 0.7, 1 and 1.4 times his (in Foundry parts), of the same kinds. Grounds as in commander-front-bench.js. Nobody builds
// and no computer thinks. A row: in how many games the line was reached (3 of our robots and a third of those left, or more, within 6 tiles of it, and
// few of his left by it, for 20 seconds on end), was still ours at the end (15 minutes at most; none of his by it, or a quarter of us), when it was
// reached, and what each side lost of what it had, in parts.
//   CMD_TRY='CMD.adv.form=5' node tools/commander-adv-bench.js ... tries other numbers.
//   node tools/commander-adv-bench.js [seeds=6] [from=1] [only=open,lakes,cliffs] [arms=adv,line,attack] [at=0.7,1,1.4] [jobs=2] [n=16] [st=1] [secs=900] [plans=file] [json=file] [verbose]
//   node tools/commander-adv-bench.js trace lakes 3 adv 1 [style] [2, 3, 4: more of it]
//   node tools/commander-adv-bench.js plans file 1 20 open,lakes,cliffs    where each seed is fought ('none': no fitting place there)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { fork } = require('node:child_process');

const KINDS = { open: 0, pass: 2, cliffs: 5, lakes: 11, river: 13, lava: 14 };
const root = path.join(__dirname, '..');
let script = null;
function game() {
  if (!script) script = new vm.Script(['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'].map((n) => fs.readFileSync(path.join(root, 'js', n + '.js'), 'utf8')).join('\n') + `;(${bench.toString()})();`, { filename: 'terrafall.js' });
  const c = { console, sfx: () => {}, process };
  vm.createContext(c);
  script.runInContext(c);
  if (process.env.CMD_TRY) vm.runInContext(process.env.CMD_TRY, c);
  return c;
}

/* (runs inside the game's own scope) */
function bench() {
  const start = (shape, seed) => {
    newGame({ shape, seed: seed * 7 + 3, size: 3, rough: shape ? 1 : 0, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, upgrades: 'off' });
    for (const u of S.bots) u.dead = true;
    S.bots = []; for (const b of S.buildings) b.garrison = [];
    return [getE(S.players[0].lander), getE(S.players[1].lander)];
  };
  /** Where it is fought: { his (the line he holds), to (the line to reach), from (where our army stands), out, rep (ours), eout, erep (his) }, or null. */
  globalThis.plan = (kind, shape, seed) => {
    const [A, B] = start(shape, seed), rng = (k) => hash2(seed, k, 719), W = S.W;
    const beside = (b) => agSpot(b.x, b.y, 1), a = beside(A), b = beside(B), P = findPath(a[0], a[1], b[0], b[1], undefined, { who: 0, noAir: true, noFerry: true, noRope: true });
    if (!P) return null;
    const zone = S.zone[tIdx(a[0], a[1])], spot = (x, y) => { const s = agSpot(clamp(Math.round(x), 1, W - 2), clamp(Math.round(y), 1, S.H - 2)); return s && S.zone[tIdx(s[0], s[1])] === zone ? s : null; };
    const lot = (x, y) => { let o = null, bd = 36; for (let j = Math.floor(y) - 5; j <= y + 5; j++) for (let i = Math.floor(x) - 5; i <= x + 5; i++) { const d = dist2(i, j, x, y); if (d >= bd || i < 2 || j < 2 || i > W - 3 || j > S.H - 3 || S.zone[tIdx(i, j)] !== zone || S.bAt[tIdx(i, j)]) continue; let ok = true; for (let q = 0; q < 9 && ok; q++) { const t = tIdx(i + (q % 3) - 1, j + Math.floor(q / 3) - 1); ok = walkable(t) && S.elev[t] === S.elev[tIdx(i, j)] && !(S.ramp[t] === 1); } if (ok) { bd = d; o = [i, j]; } } return o; };
    for (let k = 0; k < 60; k++) {
      const c = Math.floor(P.length * (0.4 + 0.25 * rng(k * 7))), at = (q) => { const t = P[clamp(q, 0, P.length - 1)]; return [t % W, (t / W) | 0]; }; if (c < 34 || c + 22 > P.length) continue;
      const line = (c, z) => { const m = at(c), p = at(c - 6), q = at(c + 6); if (dist(p[0], p[1], q[0], q[1]) < 5) return null; const an = datan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2 + (rng(z) - 0.5) * 0.4, h = 8 + 3 * rng(z + 1), l = [spot(m[0] + dcos(an) * h, m[1] + dsin(an) * h), spot(m[0] - dcos(an) * h, m[1] - dsin(an) * h)]; return l[0] && l[1] && dist(...l[0], ...l[1]) >= 12 ? l : null; };
      const his = line(c, k * 7 + 1), to = line(c + 6 + Math.floor(3 * rng(k * 7 + 3)), k * 7 + 4); if (!his || !to) continue;
      const F = cmdFit(1, his, 16), T = cmdFit(0, to, 16); if (F.why || T.why || !F.parts.length || !T.parts.length) continue;
      const shut = 1 - F.open / F.all; if (kind === 'open' ? shut > 0.12 || F.gates.length : shut < 0.25 && !F.gates.length) continue;
      const from = at(c - 24), out = lot(...at(c - 28)), rep = out && lot(out[0] + 2, out[1] + 2), eout = lot(...at(c + 15)), erep = eout && lot(eout[0] + 2, eout[1] + 2); if (!out || !rep || !eout || !erep || new Set([out, rep, eout, erep].map(String)).size < 4) continue;
      // (his line does part the two armies, and the line to reach is behind it)
      const G = cmdLay(1, cmdFitLine(1, his.map(agPt)), true), on = (p) => { const s = agSpot(p[0], p[1]); return G.in[tIdx(s[0], s[1])] < G.out[tIdx(s[0], s[1])]; }; if (!on(at(c + 8)) || !on(eout)) continue; if (on(at(c - 8)) || dist(...from, ...at(c)) < 14) continue;
      return { kind, shape, seed, his, to, from, out, rep, eout, erep, fit: { all: F.all, open: F.open, gates: F.gates.length } };
    }
    return null;
  };
  const MIX = [Array(14).fill('warbot'), [...Array(9).fill('warbot'), 'bulwark', 'bulwark', 'railgunner', 'railgunner', 'skirmisher'], [...Array(8).fill('warbot'), 'bulwark', 'arccaster', 'arccaster', 'railgunner', 'skirmisher', 'skirmisher', 'torch'], [...Array(10).fill('warbot'), 'bulwark', 'torch', 'torch', 'arccaster']];
  const parts = (u) => BOTS[typeof u === 'string' ? u : u.type].parts || 1;
  /** The fight drawn in letters, once a second while they are near each other: ours in capitals (B Bulwark, R Railgunner, A Arc Caster, S Skirmisher, T Torch, W Warbot), his small, # no way. */
  const show = (A, B, g, t) => {
    let c = null, bd = 81; for (const u of A) for (const v of B) { const d = dist2(u.x, u.y, v.x, v.y); if (d < bd) { bd = d; c = [(u.x + v.x) / 2, (u.y + v.y) / 2]; } } if (!c) return;
    const k = 2, W2 = 34, H2 = 22, x0 = Math.floor(c[0]) - W2 / 2, y0 = Math.floor(c[1]) - H2 / 2, G = Array.from({ length: H2 * 1 }, (_, j) => Array.from({ length: W2 * k }, (_, i) => { const x = x0 + Math.floor(i / k), y = y0 + j; return !inMap(x, y) || !walkable(tIdx(x, y)) ? '#' : S.bAt[tIdx(x, y)] ? '+' : ' '; }));
    for (const [l, up] of [[B, 0], [A, 1]]) for (const u of l) { const i = Math.floor((u.x - x0) * k), j = Math.floor(u.y - y0); if (i < 0 || j < 0 || i >= W2 * k || j >= H2) continue; const ch = BOTS[u.type].shield ? 'b' : BOTS[u.type].railgun ? 'r' : BOTS[u.type].arc ? 'a' : BOTS[u.type].flank ? 's' : BOTS[u.type].flame ? 't' : 'w'; let q = i; while (q < W2 * k - 1 && /[a-zA-Z]/.test(G[j][q])) q++; G[j][q] = up ? ch.toUpperCase() : ch; }
    console.log(`--- ${t}s ${g.ord.ph} ${g.ord.as || ''}`); console.log(G.map((l) => '|' + l.join('') + '|').join('\n'));
  };
  globalThis.play = (M, arm, ratio, n, st, trace, secs = 900) => {
    start(M.shape, M.seed);
    const put = (p, type, at, stock) => { const s = agSpot(at[0], at[1]) || at, b = addBuilding(p, type, s[0], s[1], true); Object.assign(b.stock, stock || {}); return b; };
    const army = (p, list, x, y) => { const s0 = agSpot(x, y) || [x, y], z = S.zone[tIdx(s0[0], s0[1])], out = []; let k = 0; for (const type of list) for (let q = 0; q < 80; q++, k++) { const a = k * 2.399, r = 0.6 + 0.42 * Math.sqrt(k), i = Math.floor(x + 0.5 + dcos(a) * r), j = Math.floor(y + 0.5 + dsin(a) * r); if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === z) { out.push(addBot(p, type, i, j)); k++; break; } } return out; };
    const fill = (mix, want) => { const o = []; let v = 0; for (let k = 0; v < want - 0.5; k++) { const t = mix[(k * 11) % mix.length]; o.push(t); v += parts(t); } return o; };
    const O = put(0, 'outpost', M.out, { ammo: 400, fuel: 100 }), E = put(1, 'outpost', M.eout, { ammo: 400, fuel: 100 }); put(0, 'repair', M.rep, { alloy: 200 }); put(1, 'repair', M.erep, { alloy: 200 });
    computeZones(); computeTerritory();
    const mix = MIX[M.seed % 4], theirs = Array.from({ length: n }, (_, k) => mix[(k * 11) % mix.length]), had2 = theirs.reduce((a, t) => a + parts(t), 0), mid = [Math.round((M.his[0][0] + M.his[1][0]) / 2), Math.round((M.his[0][1] + M.his[1][1]) / 2)];
    const en = army(1, theirs, ...M.eout), eid = applyOrder(1, 'agNew', [en.map((u) => u.id)]); agById(eid).home = { b: E.id }; agById(eid).size = AGROUP.maxSize;
    const e1 = applyOrder(1, 'cmdSet', [eid, [], 'line', M.his, 0, 1]); if (typeof e1 === 'string') return { err: 'his: ' + e1 };
    const us = army(0, fill(mix, had2 * ratio), ...M.from), had = us.reduce((a, u) => a + parts(u), 0), gid = applyOrder(0, 'agNew', [us.map((u) => u.id)]), g = agById(gid); g.home = { b: O.id }; g.size = AGROUP.maxSize;
    for (let k = 0; k < 40 * 30; k++) simStep(SIM_STEP); // (he takes his places first)
    const D = cmdLay(0, cmdFitLine(0, M.to.map(agPt))), c = D.st[cmdStepOf(D, 0.5)], T0 = S.time;
    const why = arm === 'attack' ? applyOrder(0, 'agOrder', [gid, 'attack', [agSpot(Math.floor((c.x0 + c.x1) / 2), Math.floor((c.y0 + c.y1) / 2))]]) : applyOrder(0, 'cmdSet', [gid, [], arm, M.to, 0, st]); if (typeof why === 'string' && why) return { err: why };
    let since = -1, reached = 0, says = '', held = false;
    const live = (p) => S.bots.filter((u) => !u.dead && u.owner === p && isArmy(u)), by = (u) => { const t = tIdx(clamp(Math.floor(u.x), 0, S.W - 1), clamp(Math.floor(u.y), 0, S.H - 1)); return Math.min(D.in[t], D.out[t]); };
    while (S.time - T0 < secs) {
      simStep(SIM_STEP);
      if (S.tick % 30) continue;
      const A = live(0), B = live(1), a = A.filter((u) => !u.inside && by(u) <= 30), b = B.filter((u) => !u.inside && by(u) <= 50); held = a.length >= Math.max(3, A.length / 3) && cmdStrength(b) < cmdStrength(a) * 0.25;
      if (held) { if (since < 0) since = S.time; if (!reached && S.time - since >= 20) reached = Math.round(since - T0); } else since = -1;
      if (trace) { const s = agDoing(g), t = Math.round(S.time - T0); if (s !== says || t % 20 === 0) { says = s; const m = A.length ? cmdMiddle(A) : { x: 0, y: 0 }; console.log(`  ${t}s ${s}  [ours ${A.length} (${cmdStrength(A).toFixed(1)}) at ${m.x.toFixed(0)},${m.y.toFixed(0)}, ${a.length} at the line; his ${B.length} (${cmdStrength(B).toFixed(1)})]${trace > 1 && g.ord.goal === 'adv' ? ` ph ${g.ord.ph} as ${g.ord.as || '-'} rem ${g.ord.rem} more ${g.ord.more} ways ${(g.ord.lanes || []).length} th ${g.ord.th}` : ''}`); } }
      if (trace > 2) show(A, B, g, Math.round(S.time - T0));
      if (trace > 3 && S.tick % 600 === 0) console.log(A.map((u) => `${u.id}${u.type.slice(0, 3)} ${u.x.toFixed(0)},${u.y.toFixed(0)} hp${Math.round((u.hp / u.maxHp) * 100)} am${Math.round(agAmmoFrac(u) * 100)} b${Math.round(u.bat ?? 100)} ${u.task ? u.task.type + '/' + (u.task.phase || '') + (u.task.cx !== undefined ? '>' + Math.round(u.task.cx) + ',' + Math.round(u.task.cy) : '') : '-'} ${u.resume ? 'r:' + u.resume.type : ''}`).join('\n'));
      if (!A.length || (!B.length && reached) || (reached && S.time - T0 - reached > 200)) break;
    }
    const left = (l) => l.reduce((s, u) => s + (u.dead || !getE(u.id) ? 0 : parts(u)), 0);
    const A = live(0), B = live(1).filter((u) => !u.inside && by(u) <= 50);
    return { got: reached ? 1 : 0, held: reached && cmdStrength(B) < cmdStrength(A) * 0.25 ? 1 : 0, t: reached, lost: had - left(us), had, kill: had2 - left(en), had2, end: Math.round(S.time - T0) };
  };
}

const plan = (kind, seed) => JSON.parse(JSON.stringify(game().plan(kind, KINDS[kind], seed)));
if (process.send && process.argv[2] === 'worker') {
  process.on('message', (m) => { if (!m) process.exit(0); const [kind, seed, arm, ratio, n, st, known, secs] = m, M = known || plan(kind, seed); process.send({ m: m.slice(0, 4), M, r: M ? game().play(M, arm, ratio, n, st, 0, secs) : null }); });
} else if (process.argv[2] === 'plans') { // (plans file from to kinds: where each would be fought, for plans=)
  const [, , , file, from, to, kinds] = process.argv, o = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  for (const k of kinds.split(',')) for (let q = +from; q <= +to; q++) if (!((k + q) in o)) { o[k + q] = plan(k, q); console.log(k, q, o[k + q] ? 'yes' : 'none'); }
  fs.writeFileSync(file, JSON.stringify(o));
} else if (process.argv[2] === 'trace') {
  const [, , , kind, seed, arm, ratio, st, deep] = process.argv, M = plan(kind, +seed); console.log(JSON.stringify(M)); if (M) console.log(game().play(M, arm || 'adv', +(ratio || 1), 16, +(st || 1), +deep || 1, +(process.env.SECS || 900)));
} else {
  const opt = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.split('='); return [k, v === undefined ? true : v]; }));
  const seeds = +(opt.seeds || 6), first = +(opt.from || 1), only = String(opt.only || 'open,lakes,cliffs').split(','), arms = String(opt.arms || 'adv,line,attack').split(','), at = String(opt.at || '0.7,1,1.4').split(',').map(Number), jobs = [], out = new Map(), plans = opt.plans && fs.existsSync(opt.plans) ? JSON.parse(fs.readFileSync(opt.plans, 'utf8')) : {};
  const list = {}; for (const s of only) { list[s] = []; for (let k = first; list[s].length < seeds && k < first + seeds * 6; k++) { if (!((s + k) in plans)) plans[s + k] = plan(s, k); if (plans[s + k]) list[s].push(k); } } // (the first so many with a place for it)
  for (let i = 0; i < seeds; i++) for (const s of only) for (const k of list[s].slice(i, i + 1)) for (const q of at) for (const a of arms) jobs.push([s, k, a, q, +(opt.n || 16), +(opt.st || 1), plans[s + k] || null, +(opt.secs || 900)]);
  const total = jobs.length; let done = 0;
  const finish = () => {
    const pad = (s, n) => String(s).padStart(n);
    const row = (name, q, a, rs) => { if (!rs.length) return; const av = (f, l = rs) => (l.length ? (l.reduce((n, r) => n + f(r), 0) / l.length).toFixed(1) : '-'), g = rs.filter((r) => r.got); console.log(`${name.padEnd(8)}${pad(q, 5)}  ${a.padEnd(7)}${pad(rs.length, 6)}${pad(g.length, 9)}${pad(rs.filter((r) => r.held).length, 9)}${pad(av((r) => r.t, g), 9)}${pad(av((r) => r.lost), 8)}${pad(av((r) => r.had), 7)}${pad(av((r) => r.kill), 8)}${pad(av((r) => r.had2), 7)}`); };
    console.log(`ground  ours   order   games  reached  at end  seconds    lost     of  killed     of`);
    for (const s of only) for (const q of at) for (const a of arms) row(s, q, a, (out.get(s + q + a) || []).filter((r) => r && !r.err));
    if (only.length > 1) for (const q of at) for (const a of arms) row('all', q, a, only.flatMap((s) => out.get(s + q + a) || []).filter((r) => r && !r.err));
    if (opt.plans) fs.writeFileSync(String(opt.plans), JSON.stringify(plans));
    if (opt.json) fs.writeFileSync(String(opt.json), JSON.stringify([...out]));
  };
  for (let w = 0; w < Math.min(+(opt.jobs || 2), jobs.length); w++) {
    const p = fork(__filename, ['worker']);
    const give = () => p.send(jobs.shift() || null);
    p.on('message', ({ m, r }) => { const k = m[0] + m[3] + m[2]; if (!out.has(k)) out.set(k, []); out.get(k).push(r && { ...r, seed: m[1] }); if (opt.verbose || (r && r.err)) console.log(m.join(' '), JSON.stringify(r)); if (++done === total) finish(); give(); });
    give();
  }
}

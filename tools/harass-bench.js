// The harass bench (Dec 2026): a commander on Harass against a plain Raid order, with the same army on the same map.
// A computer game is played for 12 minutes first (once a seed, kept in the system's temp folder), so there is a real
// colony to raid: mines, Smelters, Depots, roads with Haulers on them, and its guns. Then our colony gets a fresh army of
// 12 (8 Warbots, and by seed 4 more of them or Skirmishers, or two slow ones), an Outpost with Ammo and a Repair Station,
// and has 10 minutes. Nobody reinforces us. The set-ups:
//    open    no enemy army and no guns: undefended roads and mines
//    some    its guns, and an army two thirds of ours in three groups that defend three of its sites
//    react   the computer plays on, with an army as strong as ours at the start: it comes after raiders, and makes more
//    strong  the same with half as many again
// The Raid order gets the best circle there is (its widest, over the most it could wreck), on Repeat. Counted: what the
// enemy lost (robots in Foundry parts, buildings and roads at a part to four goods), and what we did.
//   node tools/harass-bench.js [seeds=6] [from=1] [only=open,some,react,strong] [arms=raid,cmd] [style=1] [jobs=2] [verbose]
//   node tools/harass-bench.js trace <set-up> <seed> [arm] [style]
//   CMD_TRY='CMD.harass.pack=5' tries other numbers.
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm'), { fork } = require('node:child_process');
const root = path.join(__dirname, '..');
let script = null;
function game() {
  script = script || new vm.Script(['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'].map((n) => fs.readFileSync(path.join(root, 'js', n + '.js'), 'utf8')).join('\n') + `;(${bench.toString()})();`, { filename: 'terrafall.js' });
  const c = { console, sfx: () => {}, process, performance }; vm.createContext(c); script.runInContext(c);
  if (process.env.CMD_TRY) vm.runInContext(process.env.CMD_TRY, c);
  return c;
}

/* (runs inside the game's own scope) */
function bench() {
  globalThis.before = (seed) => {
    newGame({ shape: 0, seed: seed * 13 + 5, size: 3, rough: 1, players: 2, humans: [0], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, victory: 'capture', upgrades: 'off' });
    S.players[0].ai = true;
    for (const n of ['aiMarch', 'aiPush', 'aiAssault', 'aiRaid', 'aiCounterRaid']) { const f = globalThis[n]; globalThis[n] = (...a) => (globalThis.PEACE ? undefined : f(...a)); }
    globalThis.PEACE = 1; for (let t = 0; t < 12 * 1800 && S.winner < 0; t++) simStep(SIM_STEP); globalThis.PEACE = 0;
    S.players[0].ai = false;
    return serializeGame();
  };
  globalThis.play = (json, setup, seed, arm, style, trace) => {
    deserializeGame(json);
    const parts = (u) => BOTS[u.type].parts || 1, L0 = getE(S.players[0].lander), L1 = getE(S.players[1].lander), cost = (b) => { let n = 0; for (const k in BDEFS[b.type].cost) n += BDEFS[b.type].cost[k]; return n / 4; };
    const zone = S.zone[tIdx(L0.x, L0.y) + 1] || S.zone[tIdx(L0.x + 1, L0.y)];
    const wipe = (p) => { for (const u of S.bots) if (u.owner === p && isArmy(u)) { u.dead = true; const b = u.inside ? getE(u.inside) : null; if (b && b.garrison) b.garrison = b.garrison.filter((id) => id !== u.id); } };
    const army = (p, list, x, y) => { const out = []; let k = 0; for (const type of list) for (let tries = 0; tries < 200; tries++, k++) {
      const a = k * 2.399, r = 1.5 + 0.42 * Math.sqrt(k), i = Math.floor(x + dcos(a) * r), j = Math.floor(y + dsin(a) * r);
      if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === zone) { out.push(addBot(p, type, i, j)); k++; break; } } return out; };
    const mine = [...Array(8).fill('warbot'), ...[['warbot', 'warbot', 'warbot', 'warbot'], ['skirmisher', 'skirmisher', 'skirmisher', 'skirmisher'], ['warbot', 'skirmisher', 'bulwark', 'railgunner'], ['skirmisher', 'skirmisher', 'torch', 'arccaster']][seed % 4]];
    const have = mine.reduce((n, k) => n + (BOTS[k].parts || 1), 0);
    wipe(0); if (setup === 'open' || setup === 'some') wipe(1);
    S.bots = S.bots.filter((u) => !u.dead);
    if (setup === 'open') for (const b of S.buildings.slice()) if (b.owner === 1 && gunReach(b) > 0) destroyBuilding(b);
    // Our base: an Outpost with Ammo and a Repair Station, on the enemy's side of our Command Base.
    const put = (type, x, y, stock) => { for (let rr = 0; rr <= 6; rr++) for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== rr) continue; const i = Math.round(x) + di, j = Math.round(y) + dj, t = inMap(i, j) ? tIdx(i, j) : -1;
      if (t < 0 || !walkable(t) || S.bAt[t] || S.road[t] || S.zone[t] !== zone) continue; const b = addBuilding(0, type, i, j, true); Object.assign(b.stock, stock); return b; } return null; };
    const D = dist(L0.x, L0.y, L1.x, L1.y), hx = L0.x + ((L1.x - L0.x) * 9) / D, hy = L0.y + ((L1.y - L0.y) * 9) / D;
    const O = put('outpost', hx, hy, { ammo: 400 }); put('repair', hx + 2, hy + 1, { alloy: 200 }); put('depot', hx - 2, hy + 1, { fuel: 100, crystal: 100 });
    if (setup === 'some') {
      const sites = S.buildings.filter((b) => b.owner === 1 && !b.dead && agRaidValue(b)).sort((a, b) => a.id - b.id), n = Math.round((have * 2) / 3 / 3);
      for (let k = 0; k < 3 && sites.length; k++) { const b = sites[Math.floor(((k + 0.5) * sites.length) / 3)], us = army(1, Array(n).fill('warbot'), b.x + 0.5, b.y + 0.5), id = agNew(1, us.map((u) => u.id)); if (typeof id === 'number') agSetOrder(agById(id), 'defend', [agSpot(b.x, b.y)], 8); }
      S.players[1].ai = false;
    } else if (setup === 'open') S.players[1].ai = false;
    else { let n = S.bots.filter((u) => u.owner === 1 && isArmy(u)).reduce((a, u) => a + parts(u), 0); const want = have * (setup === 'strong' ? 1.5 : 1); if (n < want) army(1, Array(Math.round(want - n)).fill('warbot'), L1.x + 0.5, L1.y + 0.5); }
    computeZones(); computeTerritory();
    const us = army(0, mine, hx, hy), gid = applyOrder(0, 'agNew', [us.map((u) => u.id)]), g = agById(gid); g.home = { b: O.id };
    let r, at = null, bv = -1;
    { const list = S.buildings.filter((b) => b.owner === 1 && !b.dead && agRaidValue(b) && !gunCovers(0, tIdx(b.x, b.y)));
      for (const c of list) { let v = 0; for (const b of list) if (dist2(b.x, b.y, c.x, c.y) <= 100) v += agRaidValue(b); if (v > bv) { bv = v; at = agSpot(c.x, c.y) || at; } } }
    if (!at) at = agSpot(L1.x, L1.y, 2);
    if (arm === 'raid') r = applyOrder(0, 'agOrder', [gid, 'raid', [at], 10, 0, 1]);
    else if (arm === 'area') r = applyOrder(0, 'cmdSet', [gid, [], 'harass', [at], 0, style]); // (the same ground, a circle of CMD.harass.rad)
    else r = applyOrder(0, 'cmdSet', [gid, [], 'harass', [[L1.x, L1.y]], L1.id, style]);
    if (typeof r === 'string' && r) return { err: r };
    const was = new Map(), own = new Map(us.map((u) => [u.id, parts(u)])), foe = new Map(), bld = new Map(), road = new Uint8Array(S.W * S.H), out = { lost: 0, army: 0, civ: 0, blds: 0, road: 0, had: have };
    const look = () => {
      for (const [id, v] of own) { const u = getE(id); if (!u || u.dead) { own.delete(id); out.lost += v; if (trace) { const w = was.get(id) || {}; console.log(`    lost a ${w.type} at ${w.x | 0},${w.y | 0} (camp ${g.ord.m}) ${w.how}; near: ${S.bots.filter((x) => !x.dead && x.owner === 1 && isArmy(x) && !x.inside && dist2(x.x, x.y, w.x, w.y) < 64).map((x) => `${x.type}${x.vet || ''}:${Math.round(x.hp)}/${x.maxHp} ${cmdPow(x).toFixed(1)}`)} foes, guns ${cmdGunsAt(0, w.x, w.y, 0.5).map((b) => b.type)}`); } }
        else if (trace) was.set(id, { type: u.type, x: u.x, y: u.y, how: `${((g.ord.pk || []).find((p) => p.us.includes(id)) || { ph: 'no pack' }).ph} ${u.task ? u.task.type + (u.task.phase || '') : ''} fight ${u.fight ? 1 : 0} march ${u.march > S.time ? 1 : 0} hp ${Math.round(u.hp)}` }); }
      const now = new Set(); for (const u of S.bots) if (u.owner === 1 && !u.dead) { now.add(u.id); if (!foe.has(u.id)) foe.set(u.id, [parts(u), isArmy(u)]); }
      for (const [id, [v, a]] of foe) if (!now.has(id)) { foe.delete(id); if (a) out.army += v; else out.civ += v; }
      const nb = new Set(); for (const b of S.buildings) if (b.owner === 1 && !b.dead) { nb.add(b.id); if (b.built && !bld.has(b.id)) bld.set(b.id, cost(b)); }
      for (const [id, v] of bld) if (!nb.has(id)) { bld.delete(id); out.blds += v; }
      for (let t = 0; t < road.length; t++) { const is = (S.road[t] || S.rail[t]) && wayOwner(t) === 1 ? 1 : S.pipe[t] === 2 ? 1 : 0; if (road[t] && !is) out.road += 0.25; road[t] = is; }
    };
    look(); const T0 = S.time; let says = '', ticks = 0, ms = 0;
    while (S.time - T0 < 600 && S.winner < 0) {
      const q = performance.now(); simStep(SIM_STEP); ms += performance.now() - q; ticks++;
      if (S.tick % 30 === 0) { look(); if (trace) { const s = agDoing(g); if (s !== says) { says = s; const a = agMembers(g); console.log(`  ${Math.round(S.time - T0)}s ${s}  [${a.length} left, health ${(a.reduce((n, u) => n + u.hp / u.maxHp, 0) / Math.max(1, a.length)).toFixed(2)}, packs ${(g.ord.pk || []).map((p) => p.us.length + p.ph).join(' ')}; lost ${out.lost}, theirs ${out.army} army ${out.civ} others ${out.blds} blds ${out.road} road]`); } } }
      if (!own.size) break;
    }
    look();
    for (const k in out) out[k] = Math.round(out[k] * 100) / 100;
    return { ...out, t: Math.round(S.time - T0), won: S.winner, ms: +(ms / ticks).toFixed(2), n: arm === 'raid' ? g.ord.n : g.ord.n };
  };
}

const SETS = ['open', 'some', 'react', 'strong'];
const keep = path.join(os.tmpdir(), 'terrafall-harass'), world = (c, seed) => { const f = path.join(keep, `s${seed}.json`); try { return fs.readFileSync(f, 'utf8'); } catch { /* (not made yet) */ } const j = c.before(seed); fs.mkdirSync(keep, { recursive: true }); fs.writeFileSync(f + process.pid, j); fs.renameSync(f + process.pid, f); return j; };
if (process.send && process.argv[2] === 'worker') process.on('message', (m) => { if (!m) process.exit(0); const j = world(game(), m[1]); process.send({ m, r: game().play(j, ...m) }); });
else if (process.argv[2] === 'trace') { const [, , , setup, seed, arm, style] = process.argv, j = world(game(), +seed); console.log(game().play(j, setup, +seed, arm || 'cmd', +(style ?? 1), true)); }
else {
  const opt = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.split('='); return [k, v === undefined ? true : v]; }));
  const seeds = +(opt.seeds || 6), first = +(opt.from || 1), only = opt.only ? String(opt.only).split(',') : SETS, arms = String(opt.arms || 'raid,cmd').split(','), style = +(opt.style ?? 1), jobs = [], out = new Map();
  for (let k = first; k < first + seeds; k++) for (const s of only) for (const a of arms) jobs.push([s, k, a, style]);
  const total = jobs.length; let done = 0; const pad = (s, n) => String(s).padStart(n);
  const finish = () => {
    console.log(`${'set-up'.padEnd(9)}${'orders'.padEnd(11)}${['games', 'lost', 'of', 'army', 'others', 'blds', 'roads', 'wrecked', 'per loss', 'raids'].map((x) => pad(x, 9)).join('')}`);
    for (const s of only) for (const a of arms) {
      const rs = (out.get(s + a) || []).filter((r) => r && !r.err); if (!rs.length) continue;
      const av = (f) => rs.reduce((n, r) => n + f(r), 0) / rs.length, w = av((r) => r.army + r.civ + r.blds + r.road), l = av((r) => r.lost);
      console.log(`${s.padEnd(9)}${({ raid: 'Raid', cmd: 'commander', area: 'cmd, area' })[a].padEnd(11)}${[rs.length, l.toFixed(1), av((r) => r.had).toFixed(1), av((r) => r.army).toFixed(1), av((r) => r.civ).toFixed(1), av((r) => r.blds).toFixed(1), av((r) => r.road).toFixed(1), w.toFixed(1), (w / Math.max(0.5, l)).toFixed(1), av((r) => r.n || 0).toFixed(1)].map((x) => pad(x, 9)).join('')}`);
    }
  };
  for (let w = 0; w < Math.min(+(opt.jobs || 2), jobs.length); w++) {
    const p = fork(__filename, ['worker']), give = () => { const j = jobs.shift(); p.send(j || null); };
    p.on('message', ({ m, r }) => { const k = m[0] + m[2]; if (!out.has(k)) out.set(k, []); out.get(k).push(r); if (opt.verbose || (r && r.err)) console.log(m.join(' '), JSON.stringify(r)); if (++done === total) finish(); give(); });
    give();
  }
}

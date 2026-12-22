// The commander bench (Dec 2026): is a commander (js/sim.js "Commanders") better than the plain Army Group orders it
// replaces? The same army, on the same ground, at the same target, under (a) a plain group order and (b) a commander.
//
//  Push, against a group's Attack order on the same spot (10 minutes at most):
//    outpost   an undefended Outpost
//    line      an Outpost behind an arc of guns facing the way the army comes (Pulse Turrets, Minigun Nests), open behind
//    equal     an Outpost held by a field army as big as ours (an Army Group on Hold there)
//    larger    the same, half as big again as ours; both sides of the bench get two new Warbots a minute
//    fort      a fortified base: an Outpost with four guns round it (a manned Bunker one of them) and a quarter of our army
//    siege     a stronger one: seven guns, a Mortar Pit among them, and a third of our army; two new Warbots a minute for us
//  Hold, against a group on Defend area (its widest circle, on the middle of the line) and one on Hold there: a line 16
//  tiles long with a Depot and two Mines behind it, and four waves of raiders that come at
//  a different part of it every 100 s, on an Attack order through the line to the Depot:
//    hold      waves of 40, 50, 60 and 70% of our army     holdbig   of 60, 80, 95 and 110%
//  Requests, the commander's being ignored against being sent what it asks for (only=askpush,askfort,askhold): larger,
//  siege and holdbig again with no new robots, 6 more in the Reserve at the Command Base and 8 in a quiet group there.
//  What was sent counts among the army ('of'), so ignoring them starts with the smaller one.
//
// Every robot is placed by the bench and nobody builds: only the fighting differs. One line a set-up: games won (Push:
// the target taken or wrecked; Hold: the Depot still standing), the army's losses (in Foundry parts), what it destroyed
// (robots' parts, and buildings at their cost), and how long it took.
//   CMD_TRY='CMD.gap=0.8' node tools/commander-bench.js ... tries other numbers.
//   node tools/commander-bench.js [seeds=12] [only=line,fort] [style=1] [jobs=4] [verbose]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { fork } = require('node:child_process');

const PUSH = ['outpost', 'line', 'equal', 'larger', 'fort', 'siege'], HOLD = ['hold', 'holdbig'], ASK = ['askpush', 'askfort', 'askhold'];
const root = path.join(__dirname, '..');
let script = null;
function game() {
  script = script || new vm.Script(['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'].map((n) => fs.readFileSync(path.join(root, 'js', n + '.js'), 'utf8')).join('\n') + `;(${bench.toString()})();`, { filename: 'terrafall.js' });
  const c = { console, sfx: () => {}, process };
  vm.createContext(c);
  script.runInContext(c);
  if (process.env.CMD_TRY) vm.runInContext(process.env.CMD_TRY, c); // (try other numbers: CMD_TRY='CMD.step.hp=0;CMD.gap=0.8')
  return c;
}

/* (runs inside the game's own scope) */
function bench() {
  globalThis.play = (setup, seed, arm, style, trace) => {
    const ask = setup.startsWith('ask'); if (ask) setup = { askpush: 'larger', askfort: 'siege', askhold: 'holdbig' }[setup];
    newGame({ shape: 0, seed: seed * 7 + 3, size: 3, rough: 1, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, upgrades: 'off' });
    const rng = (k) => hash2(seed, k, 991);
    for (const u of S.bots) u.dead = true;
    S.bots = [];
    for (const b of S.buildings) b.garrison = [];
    const L0 = getE(S.players[0].lander), L1 = getE(S.players[1].lander);
    const zone = S.zone[tIdx(L0.x, L0.y) + 1] || S.zone[tIdx(L0.x + 1, L0.y)];
    const open = (i, j, r) => { let n = 0, a = 0; for (let y = j - r; y <= j + r; y++) for (let x = i - r; x <= i + r; x++) { a++; if (inMap(x, y) && walkable(tIdx(x, y)) && !S.bAt[tIdx(x, y)] && S.zone[tIdx(x, y)] === S.zone[tIdx(i, j)]) n++; } return n / a; };
    // The target T, on open ground out in the middle; our base F 17 tiles off it on our side.
    let T = null, F = null;
    for (let k = 0; k < 4000 && !T; k++) {
      const i = 12 + Math.floor(rng(k * 2) * (S.W - 24)), j = 12 + Math.floor(rng(k * 2 + 1) * (S.H - 24));
      if (!walkable(tIdx(i, j)) || S.zone[tIdx(i, j)] !== zone || S.elev[tIdx(i, j)] !== 0 || open(i, j, 7) < (k < 2500 ? 0.86 : 0.7)) continue;
      if (dist(i, j, L0.x, L0.y) < 14 || dist(i, j, L1.x, L1.y) < 14) continue;
      const a = datan2(L0.y - j, L0.x - i);
      for (const da of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) {
        const x = Math.round(i + dcos(a + da) * 17), y = Math.round(j + dsin(a + da) * 17);
        if (inMap(x, y) && x > 4 && y > 4 && x < S.W - 5 && y < S.H - 5 && walkable(tIdx(x, y)) && S.zone[tIdx(x, y)] === zone && open(x, y, 3) > 0.8 && !S.bAt[tIdx(x, y)] && findPath(x, y, i, j, undefined, { who: 0 })) { F = [x, y]; T = [i, j]; break; }
      }
    }
    if (!T) return null;
    const put = (p, type, x, y, stock) => {
      for (let rr = 0; rr <= 3; rr++) for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== rr) continue;
        const i = x + di, j = y + dj;
        if (!inMap(i, j) || !walkable(tIdx(i, j)) || S.bAt[tIdx(i, j)] || S.zone[tIdx(i, j)] !== zone) continue;
        const b = addBuilding(p, type, i, j, true);
        Object.assign(b.stock, stock || {});
        return b;
      }
      return null;
    };
    const parts = (u) => BOTS[u.type].parts || 1;
    const army = (p, list, x, y) => { const out = []; let k = 0; for (const type of list) for (let tries = 0; tries < 60; tries++, k++) {
      const a = k * 2.399, r = 0.7 + 0.42 * Math.sqrt(k), i = Math.floor(x + dcos(a) * r), j = Math.floor(y + dsin(a) * r);
      if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === zone) { out.push(addBot(p, type, i, j)); k++; break; } } return out; };
    const MIX = [Array(14).fill('warbot'), [...Array(9).fill('warbot'), 'bulwark', 'bulwark', 'railgunner', 'railgunner', 'skirmisher'], [...Array(8).fill('warbot'), 'bulwark', 'arccaster', 'arccaster', 'railgunner', 'skirmisher', 'skirmisher', 'torch'], [...Array(10).fill('warbot'), 'bulwark', 'torch', 'torch', 'arccaster']];
    const mine = MIX[seed % 4], scale = (list, f) => { const n = Math.round(list.length * f), o = []; for (let k = 0; k < n; k++) o.push(list[Math.floor((k * list.length) / n) % list.length]); return f > 1 ? Array.from({ length: n }, (_, k) => list[k % list.length]) : o; };
    // Our side: an Outpost with Ammo, a Repair Station and a Depot with Fuel and Crystal.
    const O = put(0, 'outpost', F[0], F[1], { ammo: 400 });
    put(0, 'repair', F[0] + 2, F[1] + 1, { alloy: 200 }); put(0, 'depot', F[0] - 2, F[1] + 1, { fuel: 100, crystal: 100 });
    const ang = datan2(F[1] - T[1], F[0] - T[0]);
    const isHold = setup.startsWith('hold');
    let target = null; const guns = [];
    const gun = (type, a, r, n) => { const b = put(1, type, Math.round(T[0] + dcos(a) * r), Math.round(T[1] + dsin(a) * r), type === 'turret' ? { crystal: 60 } : { ammo: 60 }); if (b) { guns.push(b); if (type === 'turret') b.shots = 4; if (type === 'bunker') for (let k = 0; k < 2; k++) enterBuilding(addBot(1, 'warbot', b.x, b.y), b); } return b; };
    let theirs = [];
    if (!isHold) {
      target = put(1, 'outpost', T[0], T[1], { ammo: 300 });
      if (setup === 'line') { gun('turret', ang - 0.55, 4); gun('turret', ang + 0.55, 4); gun('minigun', ang, 4.5); gun('minigun', ang - 1.05, 4); gun('minigun', ang + 1.05, 4); gun('turret', ang, 2.5); }
      if (setup === 'fort') { gun('turret', ang + rng(77), 3.5); gun('turret', ang + 2.6 + rng(77), 3.5); gun('bunker', ang + 0.5 - rng(77), 4.2); gun('minigun', ang - 0.6, 4.5); }
      if (setup === 'siege') { for (let k = 0; k < 3; k++) gun('turret', ang + k * 2.09 + rng(77), 3.5); gun('bunker', ang + 0.4, 4.2); gun('bunker', ang + 0.4 + 2.6, 4.2); gun('minigun', ang - 0.6, 4.5); gun('mortar', ang + 3.14, 2.5); }
      const f = { equal: 1, larger: 1.5, fort: 0.25, siege: 0.34 }[setup];
      if (f) { theirs = army(1, scale(mine, f), T[0] + 0.5 + dcos(ang) * 2.5, T[1] + 0.5 + dsin(ang) * 2.5); const id = agNew(1, theirs.map((u) => u.id)); const g = agById(id); g.home = { b: target.id }; agSetOrder(g, 'hold', []); }
    }
    computeZones(); computeTerritory();
    let us, line = null, depot = null;
    const side = [-dsin(ang), dcos(ang)];
    if (isHold) {
      // The line across the way in, through a point 7 tiles out from F toward T, 16 tiles long; the Depot by F.
      const mx = F[0] - dcos(ang) * 7, my = F[1] - dsin(ang) * 7;
      const ok = (x, y) => { const s = agSpot(clamp(Math.round(x), 1, S.W - 2), clamp(Math.round(y), 1, S.H - 2)); return s && S.zone[tIdx(s[0], s[1])] === zone ? s : null; };
      line = [-8, 0, 8].map((d) => ok(mx + side[0] * d, my + side[1] * d));
      if (line.some((p) => !p)) return null;
      depot = put(0, 'depot', F[0] - Math.round(side[0] * 3), F[1] - Math.round(side[1] * 3), { cement: 20 });
      put(0, 'mine', F[0] + Math.round(side[0] * 6), F[1] + Math.round(side[1] * 6)); put(0, 'mine', F[0] - Math.round(side[0] * 6), F[1] - Math.round(side[1] * 6));
      computeTerritory();
      us = army(0, mine, line[1][0] + 0.5 + dcos(ang) * 2, line[1][1] + 0.5 + dsin(ang) * 2);
    } else us = army(0, mine, F[0] + 0.5 - dcos(ang) * 3, F[1] + 0.5 - dsin(ang) * 3);
    const wasArmy = new Set(us.map((u) => u.id));
    const gid = applyOrder(0, 'agNew', [us.map((u) => u.id)]), g = agById(gid);
    g.home = { b: O.id }; g.size = AGROUP.maxSize;
    let r;
    if (isHold) {
      if (arm === 'cmd' || ask) r = applyOrder(0, 'cmdSet', [gid, [], 'line', line, 0, style]);
      else if (arm === 'defend') r = applyOrder(0, 'agOrder', [gid, 'defend', [line[1]], 10]);
      else { applyOrder(0, 'agHome', [gid, 0, line[1][0], line[1][1]]); r = applyOrder(0, 'agOrder', [gid, 'hold', []]); }
    } else r = arm === 'cmd' || ask ? applyOrder(0, 'cmdSet', [gid, [], 'push', [T], target.id, style]) : applyOrder(0, 'agOrder', [gid, 'attack', [agSpot(target.x, target.y, 1)]]);
    if (typeof r === 'string' && r) return { err: r };
    if (ask) { // (what could be sent: the Reserve and a quiet group, both at home)
      army(0, Array(6).fill('warbot'), L0.x + 3.5, L0.y + 3.5);
      const q = applyOrder(0, 'agNew', [army(0, [...Array(5).fill('warbot'), 'skirmisher', 'railgunner', 'railgunner'], L0.x + 3.5, L0.y - 2.5).map((u) => u.id)]); applyOrder(0, 'agOrder', [q, 'hold', []]);
    }
    let asked = 0, sent = 0, lastRq = 0;
    const all = new Map(), own = new Map(us.map((u) => [u.id, parts(u)]));
    const note = () => { for (const u of S.bots) if (u.owner === 1 && isArmy(u) && !all.has(u.id)) all.set(u.id, parts(u)); };
    const cost = (b) => { let n = 0; for (const k in BDEFS[b.type].cost) n += BDEFS[b.type].cost[k]; return n / 4; }; // (4 goods to a part: about what a round of parts takes to make)
    const blds = S.buildings.filter((b) => b.owner === 1 && b !== L1).map((b) => [b.id, cost(b)]);
    const homeB = S.buildings.filter((b) => b.owner === 0 && b !== L0).map((b) => [b.id, cost(b)]);
    note();
    const T0 = S.time, cap = isHold ? 460 : 600, waves = [];
    let won = 0, t = 0, says = [], next = 5, wn = 0, spawnT = 0;
    while (S.time - T0 < cap) {
      if (isHold && S.time - T0 >= next && wn < 4) {
        // A wave: from 14 tiles out in front of the line, at one end, the middle or the other, bound for the Depot.
        const f = (setup === 'holdbig' ? [0.6, 0.8, 0.95, 1.1] : [0.4, 0.5, 0.6, 0.7])[wn], at = Math.floor(rng(500 + wn) * 3) - 1;
        const px = line[1][0] - dcos(ang) * 14 + side[0] * at * 11, py = line[1][1] - dsin(ang) * 14 + side[1] * at * 11;
        const s = (() => { for (let q = 0; q < 14; q++) { const x = clamp(Math.round(px + dcos(ang) * q), 2, S.W - 3), y = clamp(Math.round(py + dsin(ang) * q), 2, S.H - 3), v = agSpot(x, y); if (v && S.zone[tIdx(v[0], v[1])] === zone) return v; } return null; })();
        if (s) { const mix = MIX[(seed + wn) % 4], pt = (l) => l.reduce((n, k) => n + (BOTS[k].parts || 1), 0), w = army(1, scale(mix, (f * pt(mine)) / pt(mix)), s[0] + 0.5, s[1] + 0.5), id = agNew(1, w.map((u) => u.id)); if (typeof id === 'number') { const G = agById(id), th = line[at + 1]; agSetOrder(G, 'attack', [agSpot(th[0], th[1]), agSpot(depot.x, depot.y, 1)]); waves.push(id); } note(); }
        wn++; next += 100;
      }
      if (!ask && (setup === 'larger' || setup === 'siege') && S.time - T0 - spawnT >= 30) { spawnT += 30; const u = addBot(0, 'warbot', F[0] + 1, F[1]); u.grp = gid; u.grpNew = 1; own.set(u.id, 1); u.task = null; }
      if (ask && g.ord.rq && g.ord.rq.id !== lastRq) {
        lastRq = g.ord.rq.id; asked++; if (trace) { const w = cmdAskWords(g); console.log(`  ${Math.round(S.time - T0)}s ASKS: ${w.say} ${w.ask} [${w.send}]`); }
        const n = arm === 'send' ? applyOrder(0, 'cmdSend', [gid, lastRq]) : 0;
        if (n > 0) { sent += n; for (const u of agMembers(g)) if (!own.has(u.id)) own.set(u.id, parts(u)); } else applyOrder(0, 'cmdIgnore', [gid, lastRq]);
      }
      simStep(SIM_STEP);
      t = S.time - T0;
      if (trace && S.tick % 60 === 0) { const s = agDoing(g); if (says[says.length - 1] !== s) { says.push(s); const a = agMembers(g); console.log(`  ${Math.round(t)}s ${s}  [${a.length} left, ${S.bots.filter((u) => !u.dead && u.owner === 1 && isArmy(u)).length} foes, ${guns.filter((b) => !b.dead).length} guns]`); } }
      if (trace && process.env.WHERE && S.tick % 60 === 0) { const [a, b] = process.env.WHERE.split(',').map(Number); if (t >= a && t <= b) console.log(Math.round(t), 'tg', g.ord.tg, 'pd', g.ord.pd, 'aim', T, agMembers(g).map((u) => `${u.type.slice(0, 2)}${u.id}(${u.x.toFixed(1)},${u.y.toFixed(1)} hp${Math.round(u.hp)} go${u.task && u.task.go || 0} ${u.task ? u.task.type + (u.task.phase || '') : '-'}${u.fight ? ' f' + u.fight : ''}${u.path ? ' p' + u.path.length : ''})`).join(' ')); }
      if (!isHold && (target.dead || target.owner === 0)) { won = 1; break; }
      if (!isHold && S.tick % 30 === 0 && !S.bots.some((u) => !u.dead && own.has(u.id)) && (ask || (setup !== 'larger' && setup !== 'siege'))) break;
    }
    if (isHold) won = !depot.dead && depot.owner === 0 ? 1 : 0;
    const lostOf = (m) => { let n = 0; for (const [id, v] of m) { const u = getE(id); if (!u || u.dead) n += v; } return n; };
    const bl = (list, p) => { let n = 0; for (const [id, v] of list) { const b = getE(id); if (!b || b.dead || b.owner !== p) n += v; } return n; };
    return { won, lost: lostOf(own), had: [...own.values()].reduce((a, b) => a + b, 0), kill: lostOf(all), blds: Math.round(bl(blds, 1)), homeLost: Math.round(bl(homeB, 0)), t: Math.round(t), left: agById(gid) ? agMembers(g).length : 0, asked, sent };
  };
}

const arms = (s) => (ASK.includes(s) ? ['ignore', 'send'] : HOLD.includes(s) ? ['defend', 'hold', 'cmd'] : ['plain', 'cmd']);
if (process.send && process.argv[2] === 'worker') {
  process.on('message', (m) => { if (!m) process.exit(0); const c = game(); process.send({ m, r: c.play(...m) }); });
} else if (process.argv[2] === 'trace') {
  const [, , , setup, seed, arm, style] = process.argv; console.log(game().play(setup, +seed, arm || 'cmd', +(style ?? 1), true));
} else {
  const opt = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.split('='); return [k, v === undefined ? true : v]; }));
  const seeds = +(opt.seeds || 12), only = opt.only ? String(opt.only).split(',') : [...PUSH, ...HOLD], style = +(opt.style ?? 1), jobs = [], out = new Map(), first = +(opt.from || 1);
  for (const s of only) for (let k = first; k < first + seeds; k++) for (const a of arms(s)) if (!opt.arm || opt.arm === a) jobs.push([s, k, a, style]);
  const total = jobs.length; let done = 0;
  const finish = () => {
    const pad = (s, n) => String(s).padStart(n);
    console.log(`${'set-up'.padEnd(9)}${'orders'.padEnd(11)}${pad('games', 6)}${pad('won', 6)}${pad('lost', 8)}${pad('of', 7)}${pad('killed', 8)}${pad('blds', 6)}${pad('own blds', 10)}${pad('kill/loss', 11)}${pad('secs', 6)}`);
    for (const s of only) for (const a of arms(s)) {
      const rs = (out.get(s + a) || []).filter((r) => r && !r.err); if (!rs.length) continue;
      const av = (f) => rs.reduce((n, r) => n + f(r), 0) / rs.length, k = av((r) => r.kill + r.blds), l = av((r) => r.lost + r.homeLost);
      console.log(`${s.padEnd(9)}${({ plain: 'Attack', defend: 'Defend', hold: 'Hold', cmd: 'commander', ignore: 'ignored', send: 'sent' })[a].padEnd(11)}${pad(rs.length, 6)}${pad(rs.filter((r) => r.won).length, 6)}${pad(av((r) => r.lost).toFixed(1), 8)}${pad(av((r) => r.had).toFixed(1), 7)}${pad(av((r) => r.kill).toFixed(1), 8)}${pad(av((r) => r.blds).toFixed(1), 6)}${pad(av((r) => r.homeLost).toFixed(1), 10)}${pad((k / Math.max(0.5, l)).toFixed(2), 11)}${pad(Math.round(av((r) => r.t)), 6)}${ASK.includes(s) ? `   asked ${av((r) => r.asked).toFixed(1)}, sent ${av((r) => r.sent).toFixed(1)}` : ''}`);
    }
    if (opt.json) fs.writeFileSync(String(opt.json), JSON.stringify([...out]));
  };
  for (let w = 0; w < Math.min(+(opt.jobs || 4), jobs.length); w++) {
    const p = fork(__filename, ['worker']);
    const give = () => { const j = jobs.shift(); if (j) p.send(j); else p.send(null); };
    p.on('message', ({ m, r }) => { const k = m[0] + m[2]; if (!out.has(k)) out.set(k, []); out.get(k).push(r && { ...r, seed: m[1] }); if (opt.verbose || (r && r.err)) console.log(m.join(' '), JSON.stringify(r)); if (++done === total) finish(); give(); });
    give();
  }
}

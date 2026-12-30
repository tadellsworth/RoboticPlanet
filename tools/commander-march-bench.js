// The march bench (Dec 30 2026, the owner: "not having robots sit around or take too long to form up", "won't walk my army into obvious mortar pit traps",
// "Bulwarks in front, rail guns in back"). A mixed army of 24, half of it at an Outpost and the rest scattered up to 12 tiles round it, is sent by a
// commander (Push) at an Outpost 30 to 42 tiles off. How the time goes, what it walks into and how it is ordered are measured, not only who wins.
//   open   nothing in the way           pits   two or three Mortar Pits (one with a turret) on the straight way there
//   late   two Mortar Pits go up on its way once it has set off
//   meet   an army two thirds as strong comes at it halfway
//   fort   the target has two Mortar Pits, three guns and a third of our army
// go: seconds until it sets off; secs: until the target falls; walk: what the straight walk takes at the slowest robot's pace; idle: how much of the time before
// setting off its robots stood about (robot-seconds each); pit: robot-seconds in reach of a Mortar Pit before the attack on the target or a gun begins;
// hurt: health lost by then; lost: strength lost of had (Foundry parts); bulw+, rail-: for the first 4 seconds with enemies within 8 tiles, how much nearer them (tiles) Bulwarks are than Warbots, and Warbots than Railgunners; m.: how far ahead on the march.
//   node tools/commander-march-bench.js [seeds=8] [from=1] [only=open,pits] [style=1] [jobs=4] [root=<another copy>] [verbose]       trace <setup> <seed> [style]       check
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { fork } = require('node:child_process');
const ALL = ['open', 'pits', 'late', 'meet', 'fort'], root = process.env.MARCH_ROOT || path.join(__dirname, '..');
let script = null;
function game() {
  script = script || new vm.Script(['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'].map((n) => fs.readFileSync(path.join(root, 'js', n + '.js'), 'utf8')).join('\n') + `;(${bench.toString()})();`);
  const c = { console, sfx: () => {}, process }; vm.createContext(c); script.runInContext(c);
  if (process.env.CMD_TRY) vm.runInContext(process.env.CMD_TRY, c);
  return c;
}
/* (runs inside the game's own scope) */
function bench() {
  globalThis.play = (setup, seed, style, trace) => {
    newGame({ shape: 0, seed: seed * 7 + 3, size: 3, rough: 1, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, upgrades: 'off' });
    const rng = (k) => hash2(seed, k, 771);
    for (const u of S.bots) u.dead = true; S.bots = []; for (const b of S.buildings) b.garrison = [];
    const L0 = getE(S.players[0].lander), L1 = getE(S.players[1].lander), zone = S.zone[tIdx(L0.x, L0.y) + 1] || S.zone[tIdx(L0.x + 1, L0.y)];
    const free = (i, j) => inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === zone;
    const open = (i, j, r) => { let n = 0, a = 0; for (let y = j - r; y <= j + r; y++) for (let x = i - r; x <= i + r; x++) { a++; if (free(x, y)) n++; } return n / a; };
    let T = null, F = null, P = null;
    for (let k = 0; k < 9000 && !T; k++) {
      const i = 8 + Math.floor(rng(k * 4) * (S.W - 16)), j = 8 + Math.floor(rng(k * 4 + 1) * (S.H - 16)), x = 8 + Math.floor(rng(k * 4 + 2) * (S.W - 16)), y = 8 + Math.floor(rng(k * 4 + 3) * (S.H - 16)), d = dist(i, j, x, y);
      if (d < 30 || d > 42 || open(i, j, 4) < 0.75 || open(x, y, 3) < 0.75 || !free(i, j) || !free(x, y) || dist(i, j, L0.x, L0.y) < 14 || dist(i, j, L1.x, L1.y) < 16 || dist(x, y, L1.x, L1.y) < 16) continue;
      const p = findPath(x, y, i, j, undefined, { who: 0 }); if (p && p.length < d * 1.6) { T = [i, j]; F = [x, y]; P = p; }
    }
    if (!T) return null;
    const put = (p, type, x, y, stock) => { for (let rr = 0; rr <= 3; rr++) for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== rr || !free(x + di, y + dj)) continue; const b = addBuilding(p, type, x + di, y + dj, true); Object.assign(b.stock, stock || {}); if (type === 'turret') b.shots = 4; return b; } return null; };
    const army = (p, list, x, y, spread) => { const out = []; let k = 0; for (const type of list) for (let tries = 0; tries < 90; tries++, k++) { const a = k * 2.399, r = 0.7 + spread * Math.sqrt(k), i = Math.floor(x + dcos(a) * r), j = Math.floor(y + dsin(a) * r); if (free(i, j)) { const u = addBot(p, type, i, j); u.ammo = u.ammo ?? 10; out.push(u); k++; break; } } return out; };
    const MIX = ['warbot', 'railgunner', 'warbot', 'bulwark', 'warbot', 'warbot', 'arccaster', 'warbot', 'skirmisher', 'warbot', 'railgunner', 'warbot'], mine = [...MIX, ...MIX], pow = (us) => us.reduce((n, u) => n + (BOTS[u.type].parts || 1), 0);
    const O = put(0, 'outpost', F[0], F[1], { ammo: 400 }); put(0, 'repair', F[0] + 2, F[1] + 1, { alloy: 200 }); put(0, 'depot', F[0] - 2, F[1] + 1, { fuel: 100, crystal: 100 });
    const target = put(1, 'outpost', T[0], T[1], { ammo: 300 }), at = (f) => { const t = P[Math.floor((P.length - 1) * f)]; return [t % S.W, (t / S.W) | 0]; };
    const pits = [], pit = (x, y) => { const b = put(1, 'mortar', x, y, { ammo: 60 }); if (b) pits.push(b); return b; };
    const ang = datan2(F[1] - T[1], F[0] - T[0]);
    if (setup === 'pits') { const m = at(0.5), s = rng(5) < 0.5 ? 1 : -1; pit(m[0], m[1]); pit(Math.round(m[0] - dsin(ang) * 3 * s), Math.round(m[1] + dcos(ang) * 3 * s)); if (seed % 2) pit(Math.round(m[0] + dsin(ang) * 3 * s), Math.round(m[1] - dcos(ang) * 3 * s)); put(1, 'turret', m[0], m[1], { crystal: 60 }); }
    let foes1 = [];
    const guard = (list, x, y) => { foes1 = army(1, list, x, y, 0.42); const id = agNew(1, foes1.map((u) => u.id)), g = agById(id); g.home = { b: target.id }; return g; };
    if (setup === 'fort') { pit(Math.round(T[0] - dcos(ang) * 2.5), Math.round(T[1] - dsin(ang) * 2.5)); pit(Math.round(T[0] - dsin(ang) * 3), Math.round(T[1] + dcos(ang) * 3)); for (const [a, r, t] of [[-0.6, 3.5, 'turret'], [0.6, 3.5, 'turret'], [0, 4.5, 'minigun']]) put(1, t, Math.round(T[0] + dcos(ang + a) * r), Math.round(T[1] + dsin(ang + a) * r), { crystal: 60, ammo: 60 }); agSetOrder(guard(MIX.slice(0, 8), T[0] + 0.5 + dcos(ang) * 2, T[1] + 0.5 + dsin(ang) * 2), 'hold', []); }
    if (setup === 'meet') { const g = guard(mine.slice(0, 16), T[0] + 0.5, T[1] + 0.5); agSetOrder(g, 'attack', [at(0.35)]); }
    computeZones(); computeTerritory();
    const us = [...army(0, mine.slice(0, 12), F[0] + 0.5, F[1] + 0.5, 0.42), ...army(0, mine.slice(12), F[0] + 0.5, F[1] + 0.5, 3)], own = us.map((u) => u.id), had = pow(us), maxHp = us.reduce((n, u) => n + u.maxHp, 0);
    const gid = applyOrder(0, 'agNew', [own]), g = agById(gid); g.home = { b: O.id }; g.size = AGROUP.maxSize;
    const r = applyOrder(0, 'cmdSet', [gid, [], 'push', [T], target.id, style]); if (typeof r === 'string' && r) return { err: r };
    const T0 = S.time, walk = P.length / (WARBOT_SPEED * 0.7); let go = 0, idle = 0, inPit = 0, hurt = 0, hp = maxHp, ord = [0, 0, 0], won = 0, says = '', trips = 0, was = '', late = 0, walked = 0, met = 0, mar = [0, 0, 0];
    const near = (u) => { let d = 99; for (const v of S.bots) if (!v.dead && !v.inside && v.owner === 1) d = Math.min(d, dist(u.x, u.y, v.x, v.y)); for (const b of S.buildings) if (!b.dead && b.owner === 1 && gunReach(b)) d = Math.min(d, dist(u.x, u.y, b.x + 0.5, b.y + 0.5)); return d; };
    while (S.time - T0 < 420) {
      simStep(SIM_STEP); const o = g.ord, t = S.time - T0, live = us.filter((u) => !u.dead); if (!live.length) break;
      if (o.ph === 'go' && was !== 'go') { trips++; if (!go) go = t; } if (o.ph === 'strike' && !go) go = t; was = o.ph;
      const h = live.reduce((n, u) => n + u.hp, 0);
      if (o.ph !== 'strike' && o.ph !== 'keep' && h < hp) hurt += hp - h; hp = h;
      if (setup === 'late' && go && !late && t > go + 2) { late = 1; const c = cmdMiddle(live), w = P.filter((q) => { const d = dist(c.x, c.y, q % S.W, (q / S.W) | 0); return d > 12.5 && dist(T[0], T[1], q % S.W, (q / S.W) | 0) < dist(T[0], T[1], c.x, c.y); })[0]; if (w) { pit(w % S.W, (w / S.W) | 0); pit((w % S.W) + 2, ((w / S.W) | 0) + 1); } }
      if (S.tick % 5 === 0) {
        const dt = 5 * SIM_STEP;
        if (!go) for (const u of live) { if (dist2(u.x, u.y, u.lx0 ?? 0, u.ly0 ?? 0) < 0.0004) idle += dt; u.lx0 = u.x; u.ly0 = u.y; }
        if (o.ph !== 'strike' && o.ph !== 'keep') for (const u of live) if (pits.some((b) => { const d = dist2(u.x, u.y, b.x + 0.5, b.y + 0.5); return !b.dead && d <= 100 && d >= 9; })) inPit += dt;
        const c = cmdMiddle(live); if ((o.ph === 'go' || o.ph === 'strike') && near(c) < 8) { const av = (k) => { const l = live.filter((u) => u.type === k).map(near); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : null; }, b = av('bulwark'), w = av('warbot'), q = av('railgunner'); if (!met) met = t; if (t - met < 4 && b !== null && w !== null && q !== null) { ord[0]++; ord[1] += w - b; ord[2] += q - w; } }
        else if (o.ph === 'go' && o.way && o.wi > 0 && !met) { const p = o.way[o.wi], d = Math.max(0.1, dist(p[0], p[1], c.x, c.y)), dx = (p[0] - c.x) / d, dy = (p[1] - c.y) / d, av = (k) => { const l = live.filter((u) => u.type === k).map((u) => (u.x - c.x) * dx + (u.y - c.y) * dy).sort((x, y) => x - y); return l.length ? l[l.length >> 1] : null; }, b = av('bulwark'), w = av('warbot'), q = av('railgunner'); if (d > 1.5 && b !== null && w !== null && q !== null) { mar[0]++; mar[1] += b - w; mar[2] += w - q; } }
      }
      if (trace && S.tick % 10 === 0) { const s = o.ph + ' ' + agDoing(g); if (s !== says) { says = s; const c = cmdMiddle(live); console.log(`  ${Math.round(t)}s ${s} [${live.length}, hp ${Math.round((hp / maxHp) * 100)}%] ${c.x.toFixed(0)},${c.y.toFixed(0)} sub ${o.sub || 0} way ${JSON.stringify(o.way || 0)}`); } }
      if (target.dead || target.owner === 0) { won = 1; break; }
    }
    const lost = had - pow(us.filter((u) => !u.dead));
    if (trace) console.log('F', F, 'T', T, 'pits', pits.map((b) => [b.x, b.y, b.dead ? 'x' : '']).join(' | '));
    return { won, go: go || 420, secs: S.time - T0, walk, idle: idle / us.length, pit: inPit / us.length, hurt: (hurt / maxHp) * 100, lost, had, trips, b: ord[0] ? ord[1] / ord[0] : null, r: ord[0] ? ord[2] / ord[0] : null, mb: mar[0] ? mar[1] / mar[0] : null, mr: mar[0] ? mar[2] / mar[0] : null };
  };
}
if (process.send && process.argv[2] === 'worker') process.on('message', (m) => { if (!m) process.exit(0); const c = game(); process.send({ m, r: c.play(...m) }); });
else if (process.argv[2] === 'check') { // (the few that must stay so, on four maps: about 20 seconds)
  const c = game(), run = (s, seeds) => seeds.map((k) => c.play(s, k, 1)), av = (l, f) => l.reduce((n, r) => n + f(r), 0) / l.length; let bad = 0;
  const say = (ok, what, v) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}  (${v})`); };
  const o = run('open', [1, 2, 13, 14]), l = run('late', [1, 2, 3, 4]), m = run('meet', [1, 2, 3, 4]);
  say(o.every((r) => r.won), 'an undefended Outpost falls, also from a spot shut in by its own buildings (13)', o.map((r) => r.won)); say(av(o, (r) => r.go) < 9, 'they set off without standing about', av(o, (r) => r.go).toFixed(1) + ' s');
  say(av(l, (r) => r.lost) < 6 && av(l, (r) => r.pit) < 6, 'Mortar Pits that go up on the way: not walked into', `lost ${av(l, (r) => r.lost).toFixed(1)} of 38, ${av(l, (r) => r.pit).toFixed(1)} s in their reach`);
  say(av([...o, ...m], (r) => r.mb) > 0.5 && av([...o, ...m], (r) => r.mr) > 0.3, 'on the march Bulwarks lead and Railgunners come last', `${av([...o, ...m], (r) => r.mb).toFixed(2)} and ${av([...o, ...m], (r) => r.mr).toFixed(2)} tiles`);
  console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
} else if (process.argv[2] === 'trace') console.log(game().play(process.argv[3], +process.argv[4], +(process.argv[5] ?? 1), true));
else {
  const opt = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.split('='); return [k, v === undefined ? true : v]; })), only = opt.only ? String(opt.only).split(',') : ALL, first = +(opt.from || 1), jobs = [], out = {};
  for (let k = first; k < first + +(opt.seeds || 8); k++) for (const s of only) jobs.push([s, k, +(opt.style ?? 1)]);
  let left = jobs.length;
  const done = () => { const K = ['go', 'secs', 'walk', 'idle', 'pit', 'hurt', 'lost', 'had', 'trips', 'b', 'r', 'mb', 'mr']; console.log('setup   won   ' + ['go', 'secs', 'walk', 'idle', 'pit', 'hurt%', 'lost', 'had', 'trips', 'bulw+', 'rail-', 'm.bulw', 'm.rail'].map((s) => s.padStart(7)).join(''));
    for (const s of only) { const l = (out[s] || []).filter((r) => r && !r.err); console.log(s.padEnd(6) + `${l.filter((r) => r.won).length}/${l.length}`.padStart(6) + '  ' + K.map((k) => { const v = l.map((r) => r[k]).filter((x) => x !== null); return (v.reduce((a, b) => a + b, 0) / Math.max(1, v.length)).toFixed(['b', 'r', 'mb', 'mr'].includes(k) ? 2 : 1).padStart(7); }).join('')); } };
  for (let w = 0; w < Math.min(+(opt.jobs || 4), jobs.length); w++) { const p = fork(__filename, ['worker'], { env: { ...process.env, ...(opt.root ? { MARCH_ROOT: path.resolve(String(opt.root)) } : {}) } }), give = () => p.send(jobs.shift() || null); p.on('message', ({ m, r }) => { (out[m[0]] = out[m[0]] || []).push(r); if (opt.verbose || (r && r.err)) console.log(m.join(' '), JSON.stringify(r, (k, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v))); if (!--left) done(); give(); }); give(); }
}

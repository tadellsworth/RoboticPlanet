// Headless checks for Territories (js/territories.js), with the real game code and every order through the command path:
//  1. Layout: every map type that has them, 2 to 4 colonies: enough masts, on open ground, the land all somebody's, the same
//     for each colony; none on the maps that have none (Capture), and none in a game with another Victory.
//  2. Capture: 60 s alone by a mast; an enemy there stops it; nobody there and it runs back; retaken; unarmed robots don't count.
//  3. The winning clock: not before its time, runs at the share, runs back below it, wins at the end; Command Bases still win.
//  4. Teams count together; a colony that is out leaves its masts to its ally, or to no one. The bonus.
//  5. Nothing is built on a mast or right beside it.
//  6. A computer colony takes free ones, takes back one it lost, breaks a winning clock, and beats a colony that never leaves home.
//  7. Saves: mid-capture and mid-clock the game goes on the same; broken ones are refused; one without any loads.
//  8. The commander goal "Take and keep territory".
//  8b. Supply lines: the chain, a break, the warning, half-speed reload, no pay, it stops counting, linked again; the home
//     territory lost; a sea lane, its blockade and its clearing (and a sea storm over it); an Airship line; teams; switched off; saves; the rival.
//  8c. An Outpost at a held mast: where it may go and where not, that it goes up without a road, that every mast has room for one, across
//     the water by Ferry, in teams, saves (in the middle of the crossing; from before the rule), and a rival that does the same.
//  9. The same game twice, a replay of it, and two devices over the lockstep, one reloading, agree at every fingerprint.
// Run: node tools/territories-test.js   (about two minutes)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const js = (f) => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8');
const script = new vm.Script(['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'caves', 'blackrock', 'bombtruck', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'replay', 'lockstep'].map(js).join('\n') + `;(${help.toString()})();`, { filename: 'terrafall.js' });
const mk = () => {
  const c = { console, Promise, TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream, sfx: () => {}, performance: { now: () => 0 } };
  vm.createContext(c);
  script.runInContext(c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })() ?? null)`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

/* (runs inside the game's own scope) */
function help() {
  globalThis.hash = () => hashState() >>> 0;
  /** A quiet game of people's colonies, its robots gone. */
  globalThis.field = (o = {}) => {
    const n = o.players || 2;
    newGame({ shape: 0, seed: 5, size: 2, rough: 1, players: n, humans: [0, 1, 2, 3].slice(0, n), mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, upgrades: 'off', victory: 'territories', ...o });
    for (const u of S.bots) u.dead = true;
    S.bots = []; for (const b of S.buildings) b.garrison = [];
  };
  globalThis.sec = (n, f) => { for (let k = 0; k < n * 30; k++) { simStep(SIM_STEP); if (f && f()) return true; } return !f; };
  globalThis.ids = (l) => l.map((u) => u.id);
  /** n robots of p standing by mast m. */
  globalThis.put = (p, n, m, type = 'warbot') => { const out = []; for (let r = 1; r < 4 && out.length < n; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { if (out.length >= n || Math.max(Math.abs(di), Math.abs(dj)) !== r || dist(0, 0, di, dj) > TERR.reach - 0.8) continue; const t = inMap(m.x + di, m.y + dj) ? tIdx(m.x + di, m.y + dj) : -1; if (t < 0 || !walkable(t) || S.bAt[t]) continue; const u = addBot(p, type, m.x + di, m.y + dj); u.task = { type: 'stand', i: m.x + di, j: m.y + dj, target: null }; out.push(u); } return out; };
  globalThis.kill = (l) => { for (const u of l) u.dead = true; S.bots = S.bots.filter((u) => !u.dead); };
  globalThis.freeOne = () => S.terr.m.find((m) => m.o < 0);
  globalThis.give = (p, n) => { let k = S.terr.m.filter((m) => m.o === p).length; for (const m of S.terr.m) if (k < n && m.h < 0 && m.o !== p) { m.o = p; k++; } return k; };
}

{ // 1. Layout.
  const r = run(mk(), `const bad = [], none = []; let n = 0;
    SHAPE_PRESETS.forEach((SH, shape) => { if (SH.removed) return; for (let pl = 2; pl <= maxPlayers(shape); pl++) { if (snapPlayers(shape, pl) !== pl) continue;
      newGame({ shape, seed: 40 + shape, size: 2, players: pl, mode: 'versus', difficulty: 'normal', murmur: 'off', victory: 'territories' });
      if (noTerrWhy(shape)) { none.push([SH.name, !S.terr && S.victory !== 'territories']); continue; }
      if (!S.terr) { bad.push([SH.name, pl, 'none']); continue; }
      n++; const T = S.terr, a = ttyMap(), own = S.players.map((P) => T.m.filter((m) => m.o === P.id && m.h === P.id).length), got = new Set(a);
      if (T.m.length < TERR.min || got.size !== T.m.length || Math.max(...a) >= T.m.length) bad.push([SH.name, pl, T.m.length, got.size]);
      if (own.some((k) => k !== 1)) bad.push([SH.name, pl, 'homes', own]);
      if (T.m.some((m) => { const t = tIdx(m.x, m.y); return S.terrain[t] !== T_GROUND || S.bAt[t] || S.res[t] || a[t] !== m.id - 1; })) bad.push([SH.name, pl, 'ground']);
      const need = ttyNeed(); if (need <= T.m.length / 2 || need > T.m.length) bad.push([SH.name, pl, 'need', need]);
    } });
    newGame({ shape: 0, seed: 5, size: 2, players: 2, mode: 'versus', difficulty: 'normal', victory: 'capture' }); const other = [!!S.terr, S.players.some((P) => P.tty)];
    return { bad, none, n, other };`);
  check(`${r.n} maps laid out: enough masts, all the land somebody's, a home each`, r.n > 40 && !r.bad.length, r.bad.slice(0, 8));
  check(`the ${new Set(r.none.map((q) => q[0])).size} map types without territories are won by Capture`, r.none.length > 3 && r.none.every((q) => q[1]), r.none);
  check('a game with another Victory has none of it', !r.other[0] && !r.other[1], r.other);
}

{ // 2. Capture.
  const r = run(mk(), `const o = {}; field(); const m = freeOne(); let a = put(0, 2, m);
    sec(30); o.half = [m.by, m.c]; sec(29); o.not = m.o; sec(2); o.took = [m.o, m.by, m.c, S.players[0].stats.terr];
    kill(a); sec(5); o.stays = m.o;
    let b = put(1, 2, m); sec(20); o.back = [m.o, m.by, Math.round(m.c)]; a = put(0, 1, m); for (const u of [...a, ...b]) { u.x = m.x + 0.5; u.y = m.y + 1.5; } sec(0.6); const c0 = m.c; let w = 0, up = 0, c1 = m.c; sec(15, () => { for (const u of [...a, ...b]) u.hp = u.maxHp; if (m.w) { w++; if (m.c > c1) up++; } c1 = m.c; return false; }); o.con = [w, up, m.o];
    kill(a); kill(b); sec(10); o.fade = [m.c < c0 && m.c > 0, m.w]; sec(30); o.gone = [m.c, m.by];
    b = put(1, 2, m); sec(62); o.re = m.o; kill(b);
    const f = freeOne(), u = put(0, 1, f)[0]; u.ammo = 0; u.shots = 0; o.armed = botArmed(u); if (!o.armed) { sec(20); o.dry = f.c; } kill([u]);
    addBot(0, 'worker', f.x + 1, f.y); sec(5); o.worker = f.c; return o;`);
  check('60 seconds alone by it takes it, and it stays', r.half[0] === 0 && Math.abs(r.half[1] - 30) < 2 && r.not === -1 && r.took[0] === 0 && r.took[1] === -1 && r.took[2] === 0 && r.took[3] === 1 && r.stays === 0, r);
  check('an enemy there too stops the clock', r.back[0] === 0 && r.back[1] === 1 && r.con[0] > 120 && r.con[1] === 0 && r.con[2] === 0, [r.back, r.con]);
  check('nobody there: it runs back to nothing', r.fade[0] && r.fade[1] === 0 && r.gone[0] === 0 && r.gone[1] === -1, [r.fade, r.gone]);
  check('retaken by the other side', r.re === 1, r.re);
  check('robots out of ammo and Workers don\'t count', !(r.dry > 0) && r.worker === 0, r);
}

{ // 3. The winning clock.
  const r = run(mk(), `const o = {}; field(); const need = ttyNeed(); o.need = [need, S.terr.m.length]; o.gave = give(0, need); sec(3); o.early = [S.terr.clk[0], S.terr.lead];
    S.time = TERR.online; sec(100); o.run = [S.terr.clk[0], S.terr.lead]; const x = S.terr.m.find((m) => m.o === 0 && m.h < 0); x.o = -1; sec(40); o.back = [S.terr.clk[0], S.terr.lead];
    x.o = 0; const c = S.terr.clk[0]; o.msgs = S.msgs.filter((q) => /clock|more to win/.test(q.text)).length; sec(TERR.hold - c - 3); o.near = S.winner; sec(6); o.end = [S.winner, S.endHow]; o.warn = S.msgs.filter((q) => /more to win/.test(q.text)).length;
    field(); give(1, ttyNeed()); S.time = TERR.online; S.msgs.length = 0; sec(TERR.hold + 3); o.foe = [S.winner, S.endHow, S.msgs.filter((q) => /wins? in/.test(q.text)).map((q) => q.kind + (q.x >= 0 && q.x !== undefined ? '+' : '-'))];
    field(); S.players[1].surr = 0; const L = getE(S.players[1].lander); if (typeof eliminate === 'function') eliminate(1, 0); sec(3); o.cap = [S.winner, S.endHow || 'capture']; return o;`);
  check(`the clock runs at ${r.need[0]} of ${r.need[1]}, from ten minutes in`, r.early[0] === 0 && r.early[1] === -1 && r.run[0] >= 98 && r.run[1] === 0, r);
  check('below that it runs back, a quarter as fast', r.back[1] === -1 && Math.abs(r.run[0] - r.back[0] - 10) <= 1, [r.run, r.back]);
  check('at the full hold in all it wins', r.near === -1 && r.end[0] === 0 && r.end[1] === 'territories', [r.near, r.end]);
  check('an enemy\'s clock: a warning as it starts and four before the end, each with a Go', r.foe[0] === 1 && r.foe[1] === 'territories' && r.foe[2].length === 5 && r.foe[2].every((q) => q === 'bad+'), r.foe);
  check('the Command Base still wins', r.cap[0] === 0 && r.cap[1] !== 'territories', r.cap);
}

{ // 4. Teams, a colony out, the bonus. 5. Building.
  const r = run(mk(), `const o = {}; field({ players: 4, shape: 21, teams: true }); o.on = [!!S.terr, S.victory, S.teams]; const need = ttyNeed(); let k = 0; for (const m of S.terr.m) if (m.h < 0 && k + 2 < need) { m.o = k % 2; k++; } o.held = [ttyHeld(), need];
    S.time = TERR.online; sec(20); o.lead = [S.terr.lead, S.terr.clk[0]]; const m = S.terr.m.find((q) => q.o === 3), a = put(2, 2, m); sec(5); o.ally = m.c; kill(a);
    const mine = S.terr.m.filter((q) => q.o === 1).length, m0 = S.terr.m.filter((q) => q.o === 0).length; S.players[1].out = true; sec(2); o.out = [mine, S.terr.m.filter((q) => q.o === 1).length, S.terr.m.filter((q) => q.o === 0).length - m0];
    S.terr.clk[0] = TERR.hold - 2; sec(4); o.win = [S.winner, S.endHow];
    field({ players: 3, shape: 0 }); if (S.players.length > 2) { const n = S.terr.m.find((q) => q.o === 2); S.players[2].out = true; sec(2); o.ffa = n.o; } else o.ffa = -1;
    field(); give(0, 5); const L = getE(S.players[0].lander), al = L.stock.alloy || 0; S.terr.pay = TERR.pay.every - 2; sec(4); o.pay = [(L.stock.alloy || 0) - al, S.terr.pay < 5];
    const q = S.terr.m.find((x) => x.o === 0 && x.h === 0); computeTerritory(); o.build = []; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) o.build.push(canPlace(0, 'bunker', q.x + di, q.y + dj) === '' || canPlace(0, 'bunker', q.x + di, q.y + dj) === true); o.b0 = canPlace(0, 'bunker', q.x + 1, q.y); return o;`);
  check('two against two: allowed, and a team\'s territories count together', r.on[0] && r.on[1] === 'territories' && r.held[0][0] === r.held[1] && r.lead[0] === 0 && r.lead[1] >= 18, r);
  check('an ally by a mast takes nothing from its ally', r.ally === 0, r.ally);
  check('a colony out leaves its territories to its ally, or to no one', r.out[0] > 0 && r.out[1] === 0 && r.out[2] === r.out[0] && r.ffa === -1, [r.out, r.ffa]);
  check('the team wins together', (r.win[0] === 0 || r.win[0] === 1) && r.win[1] === 'territories', r.win);
  check('five territories pay five Alloy every two minutes', r.pay[0] === 5 && r.pay[1], r.pay);
  check('nothing can be built on a mast or right beside it', r.build.every((x) => !x), [r.build, r.b0]);
}

{ // 6. Computer colonies.
  const r = run(mk(), `const o = {}; newGame({ shape: 0, seed: 8, size: 1, players: 2, humans: [0], mode: 'versus', difficulty: 'normal', murmur: 'off', victory: 'territories' }); const held = () => S.terr.m.filter((m) => m.o === 1).length;
    o.n = S.terr.m.length; o.need = ttyNeed(); sec(60 * 9); o.at9 = held();
    sec(60 * 40, () => S.winner >= 0); o.end = [S.winner, S.endHow || 'capture', Math.round(S.time / 60)]; return o;`);
  check(`a computer colony takes the free ones by nine minutes in (${r.at9} of ${r.n})`, r.at9 >= 4, r);
  check(`a colony that never leaves home loses (${r.end.join(', ')} min)`, r.end[0] === 1, r.end);
  const q = run(mk(), `const o = {}; newGame({ shape: 0, seed: 11, size: 1, players: 2, humans: [0], mode: 'versus', difficulty: 'normal', murmur: 'off', victory: 'territories' }); sec(60 * 11);
    for (const m of S.terr.m) if (m.h !== 1) m.o = 0; S.terr.clk[0] = 60; sec(2); o.lead = S.terr.lead; o.broke = sec(400, () => S.terr.lead !== 0 || S.winner >= 0); o.win = S.winner; o.left = TERR.hold - S.terr.clk[0]; return o;`);
  check(`it breaks an enemy's winning clock (${q.left} s before the end)`, q.lead === 0 && q.broke && q.win !== 0, q);
}

{ // 6b. Its reach: built-up ground and one territory further, no runners across the map, no swapping.
  const r = run(mk(), `const o = { far: [], n: 0 }; newGame({ shape: 0, seed: 3, size: 2, players: 2, humans: [], mode: 'versus', difficulty: 'hard', murmur: 'off', victory: 'territories' });
    const built = (p) => ttyZones(p, supLand()).b.reduce((a, v) => a + v, 0), _t = ttyAi, _s = sendToRally; let on = 0; o.b0 = [built(0), built(1)];
    ttyAi = function (p, l) { on = 1; try { _t(p, l); } finally { on = 0; } };
    sendToRally = function (p, i, j, ...a) { const q = _s(p, i, j, ...a); if (on && q.sent) { o.n++; const m = S.terr.m.reduce((b, c) => (dist2(c.x, c.y, i, j) < dist2(b.x, b.y, i, j) ? c : b)); if (!ttyZones(p, supLand()).r[m.id - 1] && !(S.terr.lead >= 0 && S.terr.lead !== teamOf(p))) o.far.push([p, m.id, q.sent, Math.round(S.time)]); } return q; };
    sec(720, () => S.winner >= 0); ttyAi = _t; sendToRally = _s; o.b1 = [built(0), built(1)]; o.held = ttyHeld(); return o;`);
  check(`colonies grow outward: built up ${r.b0} territories, then ${r.b1} by twelve minutes, ${r.n} bands sent and none past the next one`, r.n > 3 && !r.far.length && r.b0.every((v) => v === 1) && r.b1.every((v) => v >= 3), r);
  // (A territory next to its home, taken from it a moment ago. Seven robots free: left alone for now; four minutes on, with more, answered by a force.)
  const q = run(mk(), `const o = {}; field({ humans: [0], difficulty: 'hard' }); S.time = 900; S.tick = 27000; const L = getE(S.players[1].lander), Z = ttyZones(1, supLand()), M = S.terr.m; for (const m of M) if (m.o < 0) m.o = 1;
    const l = M.find((m) => m.h < 0 && Z.r[m.id - 1] && S.zone[tIdx(m.x, m.y)] === S.zone[tIdx(L.x, L.y)]), h = M.find((m) => m.h === 1); for (const m of M) if (m !== l && m.o === 1 && m.h < 0 && m.id % 2) m.o = 0; ttyTaken(l, 0); L.stock.ammo = 400; for (const u of put(1, 7, h)) u.task = null; put(0, 1, l); put(0, 12, M.find((m) => m.h === 0));
    const go = () => (S.players[1].tty ? S.players[1].tty.b : []).some((b) => b.m === l.id); o.early = sec(200, go); for (const u of put(1, 8, h)) u.task = null; o.late = sec(300, go); const b = S.players[1].tty.b.find((x) => x.m === l.id); o.sent = b && rallyById(b.rid) ? rallyMembers(b.rid).length : 0; o.id = l.id; return o;`);
  check('one just taken from it: no few robots straight back; later, a force that can hold it', q && !q.early && q.late && q.sent >= 5, q);
  const w = run(mk(), `const o = {}; field({ humans: [0], difficulty: 'hard' }); S.time = 900; S.tick = 27000; const L = getE(S.players[1].lander), Z = ttyZones(1, supLand()), M = S.terr.m; for (const m of M) if (m.o < 0) m.o = 1;
    const l = M.find((m) => m.h < 0 && Z.r[m.id - 1] && S.zone[tIdx(m.x, m.y)] === S.zone[tIdx(L.x, L.y)]), h = M.find((m) => m.h === 1); L.stock.ammo = 400; for (const u of put(1, 3, h)) u.task = null; put(0, 12, M.find((m) => m.h === 0)); sec(90, () => rallyAvailable(1, l.x, l.y, true) >= 2);
    const r = sendToRally(1, ...(() => { const s = ttySpot(1, l, L.x, L.y); return [s % S.W, (s / S.W) | 0]; })(), 2, true, true); o.sent = r.sent; const A = S.players[1].tty || (S.players[1].tty = { b: [], at: 0, no: {}, hit: -999, sea: -999 }); A.b.push({ m: l.id, rid: r.rally.id, t: S.time, q: 0, k: 'guard' });
    o.before = A.b.some((b) => b.m === l.id); ttyTaken(l, 0); sec(9); o.after = S.players[1].tty.b.some((b) => b.m === l.id); return o;`);
  check('a small guard that comes too late leaves it, and does not take it back', w && w.sent > 0 && w.before && !w.after, w);
}

{ // 7. Saves.
  const r = run(mk(), `const o = { bad: {} }; field({ humans: [0] }); const m = freeOne(); give(1, ttyNeed()); S.time = TERR.online; const f = S.terr.m.find((q) => q.o !== 0 && q.h < 0); put(0, 3, f); sec(25); o.mid = [f.by, f.c, S.terr.lead, S.terr.clk[1]];
    const save = serializeGame(), go = () => { const h = []; for (let k = 0; k < 12; k++) { sec(10); h.push(hash()); } return h.join(); }, h0 = hash(), a = go(); deserializeGame(save); o.h = h0 === hash(); o.same = go() === a; o.map = ttyMap().length === S.W * S.H;
    const tryIt = (n, fn) => { const x = JSON.parse(save); fn(x.terr, x); let ok = true; try { deserializeGame(JSON.stringify(x)); } catch { ok = false; } o.bad[n] = ok; };
    tryIt('fine', () => {}); tryIt('noM', (t) => { delete t.m; }); tryIt('off', (t) => { t.m[0].x = 9999; }); tryIt('who', (t) => { t.m[0].o = 9; }); tryIt('c', (t) => { t.m[0].c = 'x'; }); tryIt('map', (t) => { t.map.pop(); }); tryIt('mapK', (t) => { t.map[1] = 77; }); tryIt('sum', (t) => { t.map[0] += 1; });
    tryIt('clk', (t) => { t.clk = [1]; }); tryIt('clkX', (t) => { t.clk[0] = null; }); tryIt('lead', (t) => { t.lead = 1.5; }); tryIt('tty', (t, x) => { x.players[1].tty = { b: [{ m: 99, rid: 1, t: 0 }] }; }); tryIt('id', (t) => { t.m[0].id = 4; });
    newGame({ shape: 0, seed: 5, size: 1, players: 2, mode: 'versus', difficulty: 'normal' }); const old = serializeGame(); deserializeGame(old); o.old = !S.terr; return o;`);
  const { fine, ...broken } = r.bad;
  check('saved in the middle of a capture and a winning clock, the game goes on the same', r.mid[0] === 0 && r.mid[1] > 10 && r.mid[2] === 1 && r.h && r.same && r.map, r);
  check(`${Object.keys(broken).length} broken saves are refused, one without territories loads`, fine && Object.values(broken).every((x) => !x) && r.old, r.bad);
}

{ // 7b. The mission that teaches it (Survey Lines): the winning clock waits for its other goals.
  const r = run(mk(), `const k = MISSIONS.findIndex((m) => m.id === 'masts'), o = {}; newGame({ ...missionOptions(k, 0), humans: [0] }); o.start = [S.victory, S.terr.m.length, ttyNeed()];
    S.time = Math.max(TERR.online, NIGHT_TO + 10); /* (its night at the Command Base behind it: that goal is met) */ S.tick = Math.round(S.time / SIM_STEP); for (const m of S.terr.m) if (m.h !== 1) m.o = 0; S.terr.clk[0] = TERR.hold - 3; sec(6); checkMission(); o.wait = [S.winner, S.terr.clk[0], TERR.hold - 1];
    applyOrder(0, 'cmdSet', [0, ids(put(0, 4, S.terr.m.find((m) => m.h === 0))), 'terr', [[S.terr.m[2].x, S.terr.m[2].y]], 0, 1]);
    { const t = ttyPostSpot(0, S.terr.m.find((m) => m.o === 0 && m.h < 0)); addBuilding(0, 'outpost', t % S.W, (t / S.W) | 0, true); } sec(4); finishMission(); o.end = [S.winner, S.endHow, S.mission.result]; return o;`);
  check('the mission: its clock waits a second short while a goal is open, then wins it', r.start.join() === 'territories,10,6' && r.wait[0] === -1 && r.wait[1] === r.wait[2] && r.end.join() === '0,territories,won', r);
}

{ // 7c. ...and its supply goal: the rival starts with a chain of three, and taking the link the hint names cuts the far one off.
  const r = run(mk(), `const k = MISSIONS.findIndex((m) => m.id === 'masts'), g = MISSIONS[k].goals.findIndex((q) => q.kind === 'terrcut'), o = {}; newGame({ ...missionOptions(k, 0), humans: [0, 1] }); sec(2);
    const l = S.terr.m.find((m) => ttyName(m) === 'Station Ground'), f = S.terr.m.find((m) => ttyName(m) === 'Wren Landing'); o.start = [l.o, f.o, supState(f), f.up === l.id, missionStates(S.mission)[g].done]; ttyTaken(l, 0); sec(25); o.soon = missionStates(S.mission)[g].done; sec(8); o.then = missionStates(S.mission)[g].done; return o;`);
  check('...its supply goal: taking Station Ground puts Wren Landing out of supply', r.start.join() === '1,1,0,true,false' && !r.soon && r.then, r);
}

{ // 8. A commander: Take and keep territory.
  const r = run(mk(), `const o = { bad: {} }; field({ humans: [0, 1] }); const L = getE(S.players[0].lander); L.stock.ammo = 300; o.w = [];
    const home = S.terr.m.find((m) => m.h === 0), us = put(0, 14, home), l = S.terr.m.filter((m) => m.h < 0).sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y)).slice(0, 3), ord = (...a) => applyOrder(0, 'cmdSet', a);
    put(1, 3, l[2]); o.no = [ord(0, ids(us), 'terr', [], 0, 1), (S.agroups || []).length]; const id = ord(0, ids(us), 'terr', l.map((m) => [m.x + 1, m.y]).concat([[l[0].x, l[0].y + 1]]), 0, 1), G = () => agById(id); o.pts = G().ord.pts.length;
    o.all = sec(420, () => { const w = agDoing(G()).split(' ')[0]; if (!o.w.includes(w)) o.w.push(w); return l.every((m) => m.o === 0); }); o.at = Math.round(S.time); sec(8); o.say = agDoing(G()); o.gs = G().ord.gs.map((q) => q.length - 1);
    const save = serializeGame(), h0 = hash(), go = () => { const h = []; for (let k = 0; k < 8; k++) { sec(10); h.push(hash()); } return h.join(); }, a = go(); deserializeGame(save); o.same = hash() === h0 && go() === a;
    const tryIt = (n, f) => { const x = JSON.parse(save); f(x.agroups[0].ord, x); let ok = true; try { deserializeGame(JSON.stringify(x)); } catch { ok = false; } o.bad[n] = ok; };
    tryIt('fine', () => {}); tryIt('gs', (d) => { d.gs = [['x']]; }); tryIt('gsM', (d) => { d.gs = [[99, 1]]; }); tryIt('pts', (d) => { d.pts = [[1, 1]]; }); tryIt('none', (d, x) => { delete x.terr; }); deserializeGame(save);
    const g = G(), m = S.terr.m[g.ord.gs[0][0] - 1]; kill(S.bots.filter((u) => g.ord.gs[0].includes(u.id))); m.o = 1; o.back = sec(200, () => m.o === 0); o.left = agMembers(G()).length;
    applyOrder(0, 'cmdDismiss', [id]); sec(2); o.gone = [G().ord.k, agMembers(G()).some((u) => u.task && u.task.cx !== undefined)];
    newGame({ shape: 0, seed: 5, size: 1, players: 2, humans: [0], mode: 'versus', difficulty: 'normal' }); const M = S.bots.filter((u) => u.owner === 0 && isArmy(u)); o.other = ord(0, ids(M), 'terr', [[20, 20]], 0, 1); return o;`);
  const { fine, ...broken } = r.bad;
  check(`the commander takes three territories, one held by the enemy, by ${r.at} s`, r.pts === 3 && r.all && r.w.includes('Taking'), r);
  check('...leaves guards at each and says so', r.gs.length === 3 && r.gs.every((n) => n >= 1 && n <= 2) && /Holding all 3/.test(r.say), [r.gs, r.say]);
  check('...takes back one it loses', r.back && r.left >= 10, [r.back, r.left]);
  check('nothing picked, or a game without territories: refused', typeof r.no[0] === 'string' && r.no[1] === 0 && /no territories/.test(r.other), [r.no, r.other]);
  check('dismissed: an ordinary group, nothing left of it', r.gone[0] === 'hold' && !r.gone[1], r.gone);
  check(`its save goes on the same; ${Object.keys(broken).length} broken ones are refused`, r.same && fine && Object.values(broken).every((x) => !x), [r.same, r.bad]);
}

// The territories shared out so that the winding chain of p's hangs on one link: { link, rest (behind it), at (index) }.
const LINE = `globalThis.line = (p = 0) => { const M = S.terr.m, L = supLand(), n = M.length, c = [M.find((m) => m.h === p).id - 1];
    const go = () => { if (c.length > 4) return true; const i = c[c.length - 1]; for (let j = 0; j < n; j++) if (L[i * n + j] && !c.includes(j) && M[j].h < 0 && !c.slice(0, -1).some((k) => L[k * n + j])) { c.push(j); if (go()) return true; c.pop(); } return false; };
    if (!go()) return null; for (const m of M) { if (m.h < 0) { m.o = -1; supNew(m); } } for (const i of c) M[i].o = p; sec(2); return c.map((i) => M[i]); };`;
{ // 8b. Supply lines.
  const r = run(mk(), `${LINE} const o = {}; field({ shape: 1, seed: 2, supply: true, humans: [0, 1] }); const c = line(); if (!c) return null; o.up = c.map((m) => m.up); o.ids = c.map((m) => m.id); o.on = c.map(supState);
    const [home, a, l, b, e] = c, say = () => S.msgs.map((m) => m.text), al = () => playerGoods(0).alloy || 0; o.loss = supLoss(supGraph(0), l.id - 1).map((i) => i + 1).sort().join() === [b.id, e.id].sort().join(); o.gain = supGain(supGraph(1), l.id - 1).on;
    const u = put(0, 1, e)[0]; o.r0 = supRate(u); u.hp = 40; S.msgs = []; ttyTaken(l, 1); sec(3); o.m1 = say(); o.w1 = [supState(b), supState(e), supState(a), supRate(u)]; o.n1 = ttyCounts()[0];
    sec(30); o.w2 = [supState(b), supState(e), supRate(u)]; o.why = supBecause(e.wy); o.m2 = say().slice(o.m1.length); o.n2 = ttyCounts()[0]; const a0 = al(); sec(TERR.pay.every + 5); o.pay = al() - a0; o.hp = u.hp >= 40;
    o.w3 = [supState(b), supState(e)]; o.n3 = [ttyCounts()[0], ttyHeld()[0]]; o.m3 = say().slice(o.m1.length + o.m2.length); ttyTaken(l, 0); sec(2); o.w4 = c.map(supState); o.n4 = ttyCounts()[0]; o.m4 = say().slice(-1); o.r4 = supRate(u); o.name = [ttyName(l), ttyName(b), ttyName(e)]; return o;`);
  check('supply lines: a chain back to the Command Base is supplied, each through the one before it', r && r.up.join() === [-1, ...r.ids.slice(0, 4)].join() && r.on.every((x) => x === 0) && r.loss, r);
  check('a link lost: one message warns of all it puts out; nothing changes for 30 s', r.m1.length === 1 && /in 30 seconds/.test(r.m1[0]) && r.name.every((n) => r.m1[0].includes(n)) && r.w1.join() === '1,1,0,1' && r.n1 === 4, r);
  check('...then out of supply: half-speed reload there, one message with why, still counting', r.w2.join() === '2,2,0.5' && r.m2.length === 1 && r.why === `${r.name[0]} was lost` && r.m2[0].includes(r.why) && r.n2 === 4 && r.r0 === 1, r);
  check('...2 minutes on, it stops counting, with no pay and no harm to the robots', r.w3.join() === '3,3' && r.n3.join() === '2,4' && r.m3.length === 1 && r.hp, r);
  check('taken back: supplied, counting and at full speed at once, in one message', r.w4.every((x) => x === 0) && r.n4 === 5 && /^Back in supply/.test(r.m4[0]) && r.r4 === 1, r);

  const f = run(mk(), `${LINE} const o = {}; const shots = (out) => { field({ shape: 1, seed: 2, supply: true, humans: [0, 1] }); const c = line(), e = c[3]; if (out) { ttyTaken(c[2], 1); sec(34); } const u = put(0, 1, e)[0], v = put(1, 1, e)[0]; let n = 0, w = 0; v.hp = v.maxHp = 1e6; u.hp = u.maxHp = 1e6; v.ammo = 0; sec(30, () => { u.ammo = 9; if (u.cd > w + 0.01) n++; w = u.cd; return false; }); return n; }; o.full = shots(false); o.half = shots(true);
    field({ shape: 1, seed: 2, supply: true, humans: [0, 1] }); const c = line(); ttyTaken(c[2], 1); sec(40); let paid = 0; const L = getE(S.players[0].lander), g = () => playerGoods(0).alloy || 0, h0 = g(); sec(TERR.pay.every + 1); o.paid = g() - h0; o.sup = ttyHeld()[0] - 2; return o;`);
  check(`a warbot out of supply fires about half as often (${f.half} shots in 30 s against ${f.full}); only the supplied territories pay`, f.full > 8 && f.half > f.full * 0.4 && f.half < f.full * 0.62 && f.paid === f.sup, f);

  const h = run(mk(), `${LINE} const o = {}; field({ shape: 1, seed: 2, supply: true, humans: [0, 1] }); const c = line(); S.terr.m[c[0].id - 1].o = 1; supNew(c[0]); sec(40); o.on = c.slice(1).map(supState); o.held = ttyCounts()[0]; o.first = c[1].up === c[0].id;
    field({ shape: 1, seed: 2, supply: true, humans: [0, 1] }); const d = line(); S.terr.m.find((m) => m.o < 0).o = 0; const far = S.terr.m.filter((m) => m.o === 0 && !d.includes(m))[0]; sec(35); o.isle = supGraph(0).d[far.id - 1] < Infinity ? 'linked' : supState(far) + ':' + far.wy[0];
    field({ shape: 1, seed: 2, humans: [0, 1] }); o.off = [S.settings.supply, S.terr.sup, supOn()]; const e = line(); ttyTaken(e[2], 1); S.msgs = []; sec(200); o.offN = [ttyCounts()[0], S.msgs.length, e[3].s]; return o;`);
  check('the enemy on the home territory while the Command Base stands: the rest stays supplied', h.on.every((x) => x === 0) && h.held === 4 && h.first, h);
  check('switched off: no supply at all, everything held counts', !h.off[0] && !h.off[1] && !h.off[2] && h.offN[0] === 4 && !h.offN[2], h);

  const w = run(mk(), `const o = {}; field({ supply: true, humans: [0, 1], shape: 3, seed: 9, size: 2 }); const M = S.terr.m, map = ttyMap(), hz = homeZone(0);
    const shore = (m, home) => { let b = null, bd = 1e9; for (let t = 0; t < S.W * S.H; t++) { const i = t % S.W, j = (t / S.W) | 0; if (S.terrain[t] !== T_GROUND || S.bAt[t] || S.res[t] || S.ramp[t] || (home ? S.zone[t] !== hz : map[t] !== m.id - 1 || S.zone[t] !== S.zone[tIdx(m.x, m.y)]) || !portDocks(i, j).length) continue; const d = dist2(i, j, m.x, m.y); if (d < bd) { bd = d; b = { x: i, y: j }; } } return b; };
    let at = null; for (const m of M) { if (m.h >= 0 || S.zone[tIdx(m.x, m.y)] === hz) continue; const a = shore(m, false), b = a && shore(a, true); if (b && seaLinked(a, b) && dist(a.x, a.y, b.x, b.y) > 9) { at = { m, a, b }; break; } } if (!at) return null;
    for (const m of M) if (m.h !== 1 && S.zone[tIdx(m.x, m.y)] === hz) m.o = 0; const m = at.m; m.o = 0; S.msgs = []; sec(33); o.none = [supState(m), m.wy[0], S.msgs.map((q) => q.text)];
    addBuilding(0, 'port', at.b.x, at.b.y, true); const far = addBuilding(0, 'port', at.a.x, at.a.y, true); computeTerritory(); computeZones(); sec(2); o.sea = [supState(m), m.uk]; const l = supLanesOf(0)[0], t = l.r[l.r.length >> 1], x = t % S.W, y = (t / S.W) | 0;
    { const H = S.buildings.find((q) => q.type === 'port' && q !== far), F = addBot(0, 'ferry', H.x, H.y); F.inside = H.id; H.stock.cement = 12; const k0 = supplyOf(H, 'cement'); F.landing = { x: 0, y: 0, phase: 'gather', since: S.time, n: 0, found: true, loaded: false }; o.kit = [k0, supplyOf(H, 'cement')]; F.dead = true; S.bots = S.bots.filter((q) => q !== F); }
    const ship = (p, i, j) => { const u = addBot(p, 'destroyer', i, j); u.inside = 0; u.mag = 0; u.dryT = 1e9; u.task = { type: 'nhold', i: Math.floor(i), j: Math.floor(j) }; return u; }; sec(50); const d = ship(1, x, y); sec(5); o.soon = supState(m); S.msgs = []; sec(38); o.cut = [supState(m), m.wy[0], S.terr.sup.b.length, S.msgs.map((q) => q.text)];
    const v = ship(0, d.x + 0.6, d.y); sec(2); o.met = [supState(m), S.terr.sup.b.length]; kill([v]); sec(12); o.again = [supState(m), S.terr.sup.b.length]; S.ls = { next: 1e9, n: 0, seq: 1, cov: [0, 0], last: [], list: [{ id: 1, k: 'sea', x: d.x, y: d.y, vx: 0, vy: 0, r: 5, t0: S.time - 20, t1: S.time + 20, told: [] }] }; sec(3); o.storm = [stormAt(tIdx(Math.floor(d.x), Math.floor(d.y))), supState(m), S.terr.sup.b.length]; sec(30); o.calm = [supState(m), S.terr.sup.b.length]; delete S.ls; kill([d]); sec(2); o.sunk = supState(m); far.dead = true; S.buildings = S.buildings.filter((q) => q !== far); sec(3); o.port = [supState(m), m.wy && m.wy[0]]; return o;`);
  check('a territory across the water has no line home: the warning, then out of supply', w && w.none[0] === 2 && w.none[1] === 6 && /no supply line to your Command Base/.test(w.none[2][0]), w);
  check('a Port at each end: a sea lane supplies it', w.sea.join() === '0,2', w);
  check('a Port loading a kit to found another holds on to it', w.kit.join() === '12,0', w.kit);
  check('an enemy Destroyer in the lane blocks it after 8 s; 30 s later it is out of supply, and says why', w.soon === 0 && w.cut[0] === 2 && w.cut[1] === 2 && w.cut[2] === 1 && w.cut[3].length === 2 && w.cut[3].every((t) => /an enemy Destroyer blocks the sea lane/i.test(t)), w);
  check('one of ours beside it, or sinking it, opens the lane at once; a Port lost closes it', w.met.join() === '0,0' && w.again.join() === '1,1' && w.sunk === 0 && w.port.join() === '1,3', w);

  check('a sea storm over the Destroyer lifts the blockade (Local storms); when it is over, the lane is blocked again', w.storm.join() === 'sea,0,0' && w.calm.join() === '1,1', { storm: w.storm, calm: w.calm });

  const g = run(mk(), `${LINE} const o = {}; field({ shape: 1, seed: 2, supply: true, humans: [0, 1] }); const c = line(), e = c[4], h = c[0], L = getE(S.players[0].lander); ttyTaken(c[2], 1); c[3].o = -1; supNew(c[3]); sec(3); o.w = supState(e);
    const near = (m) => { for (let r = 2; r < 8; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const x = m.x + di, y = m.y + dj; if (inMap(x, y) && ttyMap()[tIdx(x, y)] === m.id - 1 && walkable(tIdx(x, y)) && !S.bAt[tIdx(x, y)] && !S.res[tIdx(x, y)]) return [x, y]; } return null; };
    const A = addBuilding(0, 'mast', ...near(h), true), B = addBuilding(0, 'mast', ...near(e), true); A.line = B.id; B.line = A.id; o.lines = [...airLines()].length; const u = addBot(0, 'airship', A.x, A.y); u.inside = A.id; u.home = A.id; sec(2); o.lines2 = [...airLines()].length; o.air = [supState(e), e.uk]; S.buildings = S.buildings.filter((q) => q !== B); B.dead = true; sec(2); o.gone = [supState(e), e.wy && e.wy[0]]; return o;`);
  check('an Airship line between two Mooring Masts supplies it; the line gone, it warns again', g.w >= 1 && g.air.join() === '0,3' && g.gone.join() === '1,4', g);

  const t = run(mk(), `const o = {}; field({ supply: true, players: 4, teams: true, shape: 21, seed: 6, humans: [0, 1, 2, 3] }); const M = S.terr.m, side = teamOf(0), ally = S.players.find((P) => P.id !== 0 && teamOf(P.id) === side).id, G = supGraph(side); o.src = G.src.length;
    let k = 0; for (const m of M) if (m.h < 0) { m.o = k++ % 2 ? ally : 0; } sec(2); o.on = M.filter((m) => m.o === 0 || m.o === ally).map(supState); o.cnt = ttyCounts(); S.players[ally].out = false; const F = supSolve(supGraph(side)); o.all = F.d.every ? [...F.d].filter((d) => d === Infinity).length : -1; return o;`);
  check('in Teams an ally\'s territories and Command Bases carry the line too', t.src === 2 && t.on.length > 4 && t.on.every((x) => x === 0), t);

  const v = run(mk(), `${LINE} const o = { bad: {} }; field({ shape: 1, seed: 2, supply: true, humans: [0, 1] }); const c = line(); ttyTaken(c[2], 1); sec(12); o.mid = [c[3].s, supState(c[3])]; const save = serializeGame(), go = () => { const h = []; for (let k = 0; k < 20; k++) { sec(10); h.push(hash()); } return h.join() + ttyCounts(); }, h0 = hash(), a = go(); deserializeGame(save); o.h = h0 === hash(); o.same = go() === a;
    const tryIt = (n, fn) => { const x = JSON.parse(save); fn(x.terr, x); let ok = true; try { deserializeGame(JSON.stringify(x)); } catch { ok = false; } o.bad[n] = ok; }, k = c[3].id - 1;
    tryIt('fine', () => {}); tryIt('s', (q) => { q.m[k].s = 'x'; }); tryIt('up', (q) => { q.m[k].up = 99; }); tryIt('uk', (q) => { q.m[k].uk = 9; }); tryIt('wy', (q) => { q.m[k].wy = [1, 99, 0, 0, 0]; }); tryIt('wyN', (q) => { q.m[k].wy = [44]; }); tryIt('b', (q) => { q.sup.b = [[1]]; }); tryIt('sup', (q) => { q.sup = 5; }); tryIt('set', (q, x) => { x.settings.supply = 'yes'; });
    field(); const old = serializeGame(); deserializeGame(old); o.old = S.terr && !S.terr.sup; return o;`);
  const { fine, ...broken } = v.bad;
  check(`saved in the middle of a warning, it goes on the same; ${Object.keys(broken).length} broken saves are refused; one from before it plays as switched off`, v.mid[0] > 8 && v.mid[1] === 1 && v.h && v.same && fine && Object.values(broken).every((x) => !x) && v.old, v);

  const q = run(mk(), `${LINE} const o = {}; field({ shape: 1, seed: 2, supply: true, humans: [0], difficulty: 'hard' }); const c = line(); if (!c) return null; const M = S.terr.m; c[4].o = 0; for (const m of M) if (m.o < 0) m.o = 1; S.time = 900; S.tick = 27000; for (const m of c) put(0, m.h < 0 ? 1 : 8, m); for (const u of put(1, 18, M.find((m) => m.h === 1))) u.task = null;
    // (It has built next to one of them that others hang on: an Outpost of its own in the territory beside it.)
    const L0 = supLand(), n = M.length, G = supGraph(0), hz = S.zone[tIdx(M.find((m) => m.h === 1).x, M.find((m) => m.h === 1).y)], by = M.find((m) => m.o === 1 && S.zone[tIdx(m.x, m.y)] === hz && c.some((k) => L0[(k.id - 1) * n + m.id - 1] && supLoss(G, k.id - 1).length)); o.by = by && by.id; if (by) { let at = null; for (let r = 2; r < 8 && !at; r++) for (let dj = -r; dj <= r && !at; dj++) for (let di = -r; di <= r && !at; di++) { const x = by.x + di, y = by.y + dj; if (inMap(x, y) && ttyMap()[tIdx(x, y)] === by.id - 1 && walkable(tIdx(x, y)) && !S.bAt[tIdx(x, y)] && !S.res[tIdx(x, y)]) at = [x, y]; } addBuilding(1, 'outpost', at[0], at[1], true); }
    const L = getE(S.players[1].lander); L.stock.ammo = 300; const first = sec(420, () => (S.players[1].tty && S.players[1].tty.b.some((b) => b.k === 'hit'))); const b = first && S.players[1].tty.b.find((x) => x.k === 'hit'); o.hit = b && b.m; o.loss = b ? supLoss(supGraph(0), b.m - 1).length : -1; o.lk = S.players[1].tty.lk; o.chain = c.map((m) => m.id); return o;`);
  check('a computer colony strikes a territory that others hang on', q && q.loss >= 1, q);
}

{ // 8c. An Outpost at a held mast.
  const HELP = `const stock = (p) => { const L = getE(S.players[p].lander); Object.assign(L.stock, { cement: 60, fiber: 40, alloy: 40, fuel: 60 }); return L; };
    const crewAt = (p, n) => { const L = getE(S.players[p].lander); for (let r = 2; r < 7 && n > 0; r++) for (let di = -r; di <= r && n > 0; di++) { const x = L.x + di, y = L.y + r, t = tIdx(x, y); if (inMap(x, y) && walkable(t) && !S.bAt[t] && S.zone[t] === S.zone[tIdx(L.x, L.y)]) { addBot(p, 'worker', x + 0.5, y + 0.5); n--; } } };
    const spots = (p, m, type) => { let n = 0, far = 0; for (let j = m.y - 9; j <= m.y + 9; j++) for (let i = m.x - 9; i <= m.x + 9; i++) if (inMap(i, j) && canPlace(p, type || 'outpost', i, j).ok) { n++; far = Math.max(far, Math.sqrt(dist2(i, j, m.x, m.y))); } return [n, far]; };
    const farOne = (L) => S.terr.m.filter((q) => q.o < 0 && dist(q.x, q.y, L.x, L.y) > 24).sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y))[0];
    const over = () => { // Ithaca I: a Port and a Ferry at home, the nearest mast across the water
      newGame({ shape: SHAPE_PRESETS.findIndex((s) => s.world), seed: 2, size: 5, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, victory: 'territories', supply: true });
      const L = stock(0), Z = walkZones(), hz = Z[tIdx(L.x, L.y)]; let P = null, bd = 1e9;
      for (let j = 2; j < S.H - 2; j++) for (let i = 2; i < S.W - 2; i++) { const t = tIdx(i, j), d = dist2(i, j, L.x, L.y); if (d < bd && Z[t] === hz && S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t] && portDocks(i, j).length) { bd = d; P = [i, j]; } }
      const port = addBuilding(0, 'port', P[0], P[1], true); computeTerritory(); computeZones(); const F = addBot(0, 'ferry', port.x, port.y); F.inside = port.id; F.home = port.id;
      const m = S.terr.m.filter((q) => walkZones()[tIdx(q.x, q.y)] !== walkZones()[tIdx(L.x, L.y)] && q.h < 0).sort((x, y) => dist2(x.x, x.y, port.x, port.y) - dist2(y.x, y.y, port.x, port.y))[0]; m.o = 0; return { L, port, F, m }; };`;
  const a = run(mk(), `${HELP} const o = {}; field(); const L = stock(0), m = farOne(L); o.free = spots(0, m)[0]; m.o = 1; o.theirs = spots(0, m)[0]; m.o = 0; o.held = spots(0, m); o.other = spots(0, m, 'depot')[0] + spots(0, m, 'turret')[0]; o.beside = canPlace(0, 'outpost', m.x + 1, m.y).ok;
    const e = put(1, 1, m); o.foe = spots(0, m)[0]; kill(e); delete S.terr.post; o.before = spots(0, m)[0]; S.terr.post = 1;
    crewAt(0, 3); const t = ttyPostSpot(0, m), c0 = L.stock.cement, f0 = L.stock.fiber, res = applyOrder(0, 'place', ['outpost', t % S.W, (t / S.W) | 0]), b = getE(res.id); o.paid = [c0 - L.stock.cement, f0 - L.stock.fiber];
    o.up = sec(180, () => b.built); o.land = S.owner[tIdx(m.x, m.y)] === 0; ttyTaken(m, 1); sec(5); o.stays = !b.dead && b.built && b.owner === 0; return o;`);
  check(`an Outpost within ${a.held[1]} tiles of a mast you hold, no other building, not beside it, not at a free or an enemy's one, not with an enemy there, not in an older game`, a.free === 0 && a.theirs === 0 && a.held[0] > 20 && a.held[1] <= 6 && a.held[1] > 5 && a.other === 0 && !a.beside && a.foe === 0 && a.before === 0, a);
  check('it is paid from storage, Workers walk out and build it with no road, the mast stands in its land, and it stays when the mast is lost', a.paid.join() === '4,2' && a.up && a.land && a.stays, a);
  const n = run(mk(), `const bad = []; let n = 0, few = 999; SHAPE_PRESETS.forEach((SH, shape) => { if (SH.removed || noTerrWhy(shape)) return; newGame({ shape, seed: 3 + shape, size: 2, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', victory: 'territories' }); if (!S.terr) return;
    for (const m of S.terr.m) { if (m.h === 1) continue; const w = m.o; m.o = 0; n++; let k = 0; for (let j = m.y - 6; j <= m.y + 6; j++) for (let i = m.x - 6; i <= m.x + 6; i++) if (inMap(i, j) && ttyPost(0, tIdx(i, j)) && canPlace(0, 'outpost', i, j).ok) k++; few = Math.min(few, k); if (k < 5 || ttyPostSpot(0, m) < 0) bad.push([SH.name, ttyName(m), k]); m.o = w; } }); return { n, few, bad };`);
  check(`every mast on every map has room for one, across the water too (${n.n} masts, ${n.few} tiles at the tightest)`, n.n > 200 && !n.bad.length, n);
  const w = run(mk(), `${HELP} const o = {}; const { F, port, m } = over(), t = ttyPostSpot(0, m); o.sea = ttyOversea(0, t); const res = applyOrder(0, 'place', ['outpost', t % S.W, (t / S.W) | 0]); const id = res.id; sec(8); o.crew = F.landing && F.landing.crew === id; sec(240, () => F.landing && F.landing.phase === 'sail'); o.sail = !!F.landing; sec(3);
    const save = serializeGame(), go = () => { const h = []; for (let k = 0; k < 12; k++) { sec(10); h.push(hash()); } return h; }; const h1 = go(); o.up = getE(id).built; o.t = Math.round(S.time); sec(90); o.home = F.inside === port.id; deserializeGame(save); const h2 = go(); o.same = h1.join() === h2.join(); o.up2 = getE(id).built;
    o.bad = 0; for (const f of [(x) => { x.buildings[0].fw = 'constructor'; }, (x) => { x.buildings[0].fw = 7; }, (x) => { x.bots.find((u) => u.landing).landing.crew = 'x'; }, (x) => { x.bots.find((u) => u.landing).landing.crew = -1; }]) { const x = JSON.parse(save); f(x); try { deserializeGame(JSON.stringify(x)); } catch { o.bad++; } }
    { const q = over(), t = ttyPostSpot(0, q.m), r = applyOrder(0, 'place', ['outpost', t % S.W, (t / S.W) | 0]); sec(240, () => q.F.landing && q.F.landing.phase === 'sail'); destroyBuilding(getE(r.id)); const at = S.bots.filter((u) => u.owner === 0 && u.type === 'worker').length; sec(150); o.back = q.F.inside === q.port.id && !q.F.landing && S.bots.filter((u) => u.owner === 0 && u.type === 'worker' && S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))] === S.zone[tIdx(q.L.x, q.L.y)]).length === at; }
    { const q = over(); q.F.dead = true; S.bots = S.bots.filter((u) => !u.dead); const t = ttyPostSpot(0, q.m), r = applyOrder(0, 'place', ['outpost', t % S.W, (t / S.W) | 0]); sec(12); const b = getE(r.id); o.none = b.status; { const z = S.zone[t], h = homeZone(0); for (let u = 0; u < S.zone.length; u++) if (S.zone[u] === z) S.zone[u] = h; } /* (as any ferry line joins them) */ const sweep = () => { delete S.players[0].farSweepT; aiFarSweep(0, [b]); return !b.dead; }; o.kept = sweep(); b.fromStore = false; o.swept = !sweep(); }
    { const q = over(), Z = walkZones(), z = Z[tIdx(q.m.x, q.m.y)]; let P = null, bd = 1e9; // (a ferry line to that shore: the two are one ground then, and the only charger is at home)
      for (let j = 2; j < S.H - 2; j++) for (let i = 2; i < S.W - 2; i++) { const t = tIdx(i, j), d = Math.abs(dist(i, j, q.m.x, q.m.y) - 9); if (d < bd && Z[t] === z && S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t] && portDocks(i, j).length) { bd = d; P = [i, j]; } }
      let c = null; for (let r = 2; r < 8 && !c; r++) for (let dy = -r; dy <= r && !c; dy++) for (let dx = -r; dx <= r && !c; dx++) { const x = q.L.x + dx, y = q.L.y + dy, u = tIdx(x, y); if (S.terrain[u] === T_GROUND && !S.bAt[u] && !S.res[u] && !S.road[u] && Z[u] === Z[tIdx(q.L.x, q.L.y)]) c = addBuilding(0, 'charger', x, y, true); } c.stock.fuel = 4; c.energy = 100;
      const p2 = addBuilding(0, 'port', P[0], P[1], true); setFerryLine(q.port, p2); computeTerritory(); computeZones(); sec(5); const t = ttyPostSpot(0, q.m); o.joined = S.zone[t] === homeZone(0); const b = getE(applyOrder(0, 'place', ['outpost', t % S.W, (t / S.W) | 0]).id); sec(150, () => b.built); o.lined = b.built; o.linedT = Math.round(S.time); // (a second Ferry trip would take longer)
      const far = S.bots.filter((u) => u.owner === 0 && u.type === 'worker' && Z[tIdx(Math.floor(u.x), Math.floor(u.y))] === z); b.armor = 6; requestRepair(0, b); sec(90, () => !(b.fixLeft > 0)); o.mended = b.armor === armorMax(b) && !(b.fixLeft > 0);
      sec(20); for (const u of far) u.bat = 14; b.armor = 6; requestRepair(0, b); o.low = 100; sec(260, () => { for (const u of far) o.low = Math.min(o.low, u.bat); return far.every((u) => u.bat > 90); }); o.charged = far.length > 0 && far.every((u) => !u.dead && u.bat > 90); } return o;`);
  check(`across the water a Ferry takes Workers over by itself and it goes up (${w.t} s); saved in the middle of the crossing it plays on the same`, w.sea && w.crew && w.sail && w.up && w.up2 && w.home && w.same && w.bad === 4, w);
  check(`with a ferry line to that shore too, and the only charger a sea away, they build it (${w.linedT} s) and mend it; low, they take the ferry home and charge`, w.joined && w.lined && w.mended && w.charged, w);
  check('called off while they sail, they come home again; with no Ferry the site says so; a rival does not call it off as too far to walk to', w.back && /Ferry/.test(w.none) && w.kept && w.swept, w);
  const v = run(mk(), `${HELP} const o = {}; field({ players: 4, teams: true, shape: 21, seed: 6 }); const L = stock(0), ally = S.players.find((P) => P.id !== 0 && teamOf(P.id) === teamOf(0)).id, m = farOne(L); m.o = ally; o.ally = spots(0, m)[0]; m.o = S.players.find((P) => teamOf(P.id) !== teamOf(0)).id; o.foe = spots(0, m)[0];
    field(); const x = JSON.parse(serializeGame()); o.fine = true; try { deserializeGame(JSON.stringify(x)); } catch { o.fine = false; } x.terr.post = 7; o.bad = false; try { deserializeGame(JSON.stringify(x)); } catch { o.bad = true; } delete x.terr.post; deserializeGame(JSON.stringify(x)); S.terr.m.forEach((q) => { q.o = 0; }); o.old = spots(0, farOneAll())[0]; function farOneAll() { const L = getE(S.players[0].lander); return S.terr.m.slice().sort((a, b) => dist2(b.x, b.y, L.x, L.y) - dist2(a.x, a.y, L.x, L.y))[0]; } return o;`);
  check('in Teams an ally\'s mast does too; a save from before the rule plays without it, a broken one is refused', v.ally > 5 && v.foe === 0 && v.fine && v.bad && v.old === 0, v);
}

(async () => {
  // 9. Twice the same, a replay, and the lockstep.
  const c = mk(), SETUP = `newGame({ seed: 77, shape: 0, size: 1, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', victory: 'territories', supply: true });
    const L = getE(S.players[0].lander); L.stock.ammo = 60; for (let k = 0; k < 16; k++) { let s = null; for (let r = 2; r < 9 && !s; r++) { const t = tIdx(L.x + 3 + (k % 4), L.y + r); if (walkable(t) && !S.bAt[t] && S.zone[t] === S.zone[tIdx(L.x, L.y)]) s = [L.x + 3 + (k % 4), L.y + r]; } if (s) addBot(0, 'warbot', s[0], s[1]); }`;
  const GIVE = `globalThis.giveOrders = (send) => { const t = S.tick; if (t % 900 === 60) { const n = (t / 900) | 0, f = S.terr.m.filter((m) => m.o !== 0), m = f[n % f.length], L = getE(S.players[0].lander), s = m ? ttySpot(0, m, L.x, L.y) : -1; if (s >= 0) send('rally', [s % S.W, (s / S.W) | 0, 3]); } };`;
  const A = run(c, `${SETUP} ${GIVE} recStart({ from: 'new' }); const h = []; while (S.tick < 14400 && S.winner < 0) { if (!REC.pend) giveOrders((n, a) => { recNote(0, n, a); applyOrder(0, n, a); }); playStep(); if (S.tick % 300 === 0) h.push(hash()); } REC.r.endTick = S.tick; h.push(hash()); return { h, tick: S.tick, orders: REC.r.orders.length, held: ttyHeld() };`);
  const B = run(mk(), `${SETUP} ${GIVE} const h = []; while (S.tick < 14400 && S.winner < 0) { giveOrders((n, a) => applyOrder(0, n, a)); simStep(SIM_STEP); if (S.tick % 300 === 0) h.push(hash()); } h.push(hash()); return { h };`);
  check(`the same game twice: the same at every fingerprint (${A.h.length}; held ${A.held.join(' and ')})`, A.h.join() === B.h.join() && A.h.length > 10 && A.held[0] > 1, [A.h.length, B.h.length, A.held]);
  const bytes = await vm.runInContext('(async () => Array.from(await recEncode(REC.r)))()', c), d = mk(); d.BYTES = new Uint8Array(bytes);
  const back = await vm.runInContext('(async () => { const o = await rpRun(await recDecode(BYTES)); return { desync: o.desync, tick: o.tick, h: hashState() >>> 0 }; })()', d);
  check(`a replay of it (${A.orders} orders) is in sync to the end`, back.desync === -1 && back.tick === A.tick && back.h === A.h[A.h.length - 1], { back, A: [A.tick, A.h[A.h.length - 1]] });

  const pre = mk();
  vm.runInContext(`newGame({ seed: 91, shape: 0, size: 1, players: 2, humans: [0, 1], mode: 'versus', murmur: 'off', victory: 'territories', supply: true });
    for (const p of [0, 1]) for (const m of S.terr.m.filter((q) => q.h === p)) put(p, 14, m);`, pre);
  const snap = vm.runInContext('serializeGame()', pre), log = [], devs = []; let seq = 0;
  const api = (send) => { const x = mk(); x.sendUp = send; const a = vm.runInContext(`({ MP, mpStart, mpJoin, mpIn, mpFrame, deserializeGame, getS: () => S, hash: () => hashState() >>> 0,
    orders: (p, k) => { const L = getE(S.players[p].lander), f = S.terr.m.filter((m) => m.o !== p).sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y)), m = f[k % 4], s = m ? ttySpot(p, m, L.x, L.y) : -1; return s >= 0 ? ['rally', [s % S.W, (s / S.W) | 0, 3]] : null; } })`, x); return a; };
  const send = (m) => log.push({ ...JSON.parse(JSON.stringify(m)), seq: ++seq });
  for (const k of [0, 1]) { const x = api(send); x.deserializeGame(snap); x.mpStart({ me: k, humans: [0, 1], send }); x.live = true; devs.push(x); }
  const prints = [new Map(), new Map()], ticks = 5 * 60 * 30; let n = [0, 0], reloaded = false, rejoined = false;
  for (let step = 0; step < ticks * 1.6 && devs[0].getS().tick < ticks && devs[0].getS().winner < 0; step++) {
    for (const x of devs) if (x.live) x.mpFrame(1 / 30 / 0.85);
    while (log.length) { const m = log.shift(); for (const x of devs) if (x.live) x.mpIn(JSON.parse(JSON.stringify(m))); }
    if (step % 900 === 60) devs.forEach((x, k) => { if (!x.live || !x.MP.on || x.MP.paused || (x.fresh && !rejoined)) return; const o = x.orders(k, n[k]++); if (o) x.MP.order(o[0], o[1]); });
    if (!reloaded && devs[0].getS().tick > ticks / 2) { reloaded = true; const x = api(send); x.mpJoin({ me: 1, send, speed: 1 }); x.live = true; x.fresh = true; devs[1] = x; prints[1] = new Map(); }
    if (devs[1].fresh && devs[1].MP.on && !rejoined && !devs[1].MP.ctl.get(1).slice(-1)[0].ai) rejoined = true;
    devs.forEach((x, k) => { if (!x.live || !x.MP.on) return; const t = x.getS().tick; if (k === 1 && x.fresh && t <= x.MP.snapTurn * 3) return; if (t % 30 === 0 && !prints[k].has(t)) prints[k].set(t, x.hash()); });
  }
  const took = devs[0].getS().terr.m.filter((m) => m.o >= 0 && m.h < 0).length;
  let same = 0, bad = 0; for (const [t, h] of prints[1]) if (prints[0].has(t)) { if (prints[0].get(t) === h) same++; else bad++; }
  check(`two devices over the lockstep, one reloading, ${took} territories taken: ${same} fingerprints the same`, bad === 0 && same > 40 && took >= 2 && rejoined && devs.every((x) => x.MP.desyncs === 0), { same, bad, took, rejoined, des: devs.map((x) => x.MP.desyncs) });

  console.log(fails ? `\nterritories-test: ${fails} FAILED` : '\nterritories-test: all passed');
  process.exit(fails ? 1 : 0);
})();

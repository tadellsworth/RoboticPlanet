// Headless checks of the Moveable Command Base (settings.moveBase; BASE_MOVE in js/sim.js), with the real game code and every
// order through the command path. Run: node tools/base-move-test.js
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories', 'caves', 'hubs', 'deep'];
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const mk = () => { const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c); return c; };
const run = (code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${NEW} ${code} })())`, mk()));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const NEW = `
  const mkGame = (more) => { newGame({ shape: 0, seed: 11, size: 2, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', caves: true, moveBase: true, ...more }); };
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const quiet = () => { for (const P of S.players) P.aiT = 1e9; };
  const h = () => hashState() >>> 0, XY = (t) => [t % S.W, (t / S.W) | 0], base = (p) => getE(S.players[p].lander), mv = (p, i, j) => applyOrder(p, 'baseMove', [i, j]);
  // A tile about d from (x, y) where p's base can go.
  const spot = (p, d) => { const L = base(p); for (let r = d; r < d + 12; r++) for (let a = 0; a < 40; a++) { const x = Math.round(L.x + r * Math.cos(a * 0.157)), y = Math.round(L.y + r * Math.sin(a * 0.157)); if (!inMap(x, y) || y >= S.H) continue; const s = baseSpot(p, x, y, L.x, L.y); if (s.t === tIdx(x, y)) return [x, y]; } return null; };
  // A cave with a natural opening, joined to p's base, and a place in it.
  const cave = (p) => { const L = base(p); for (const T of S.tunnels || []) if (T.nat && !T.deep) for (const t of ugTiles(ugCaveAt(T.p[1]))) { const [x, y] = XY(t), s = baseSpot(p, x, y, L.x, L.y); if (s.t === t) return { t, T, x, y }; } return null; };
  const natSeed = (more) => { for (let seed = 1; seed < 40; seed++) { mkGame({ seed, ...more }); const c = cave(0); if (c) return { seed, c }; } return null; };
`;

// 1. Off unless asked for.
const off = run(`mkGame({ moveBase: undefined }); quiet(); const L = base(0); const why = mv(0, L.x + 8, L.y); const a = h();
  mkGame({ mode: 'colony' }); const col = S.settings.moveBase; mkGame({ shape: SHAPE_PRESETS.findIndex((s) => s.ocean) }); const sea = S.settings.moveBase; return { why, set: 'moveBase' in S.settings, col, sea };`);
check('off unless it is picked, and never in Colony or under the sea', /don't move/.test(off.why) && !off.col && !off.sea, off);

// 2. A move on the surface, with a save on the way.
const m = run(`mkGame(); quiet(); const L = base(0), id = L.id, was = [L.x, L.y]; step(2); L.stock.alloy = 33; const w = addBot(0, 'warbot', L.x, L.y); enterBuilding(w, L);
  const to = spot(0, 14), why = mv(0, to[0], to[1]), out = !w.inside && !w.dead, gone = !S.buildings.includes(L) && !S.bAt[tIdx(was[0], was[1])], again = mv(1, 0, 0) ;
  const land0 = S.owner[tIdx(was[0], was[1] + 6)];
  step(3); const pk = S.mcb[0].k; step(9); const dr = S.mcb[0].k, u = getE(S.mcb[0].u);
  const seen = []; const over = [[0, 0], [1.5, 0]]; let bad = 0; let t0 = S.time;
  step(5); const j = serializeGame(), a0 = h(); step(6); const a1 = h(); deserializeGame(j); const b0 = h(); step(6); const b1 = h();
  const ok = step(400, () => !S.mcb), B = base(0);
  return { why, out, gone, land0, pk, dr, ok, secs: S.time - t0, at: [B.x, B.y], to, id: B.id === id, alloy: B.stock.alloy, built: B.built, inB: S.buildings.filter((b) => b.id === id).length, bAt: S.bAt[tIdx(B.x, B.y)] === id, own: S.owner[tIdx(B.x, B.y)], armor: B.armor, trucks: S.bots.filter((q) => q.type === 'basetruck' && !q.dead).length, twice: mv(0, was[0], was[1]), same: a0 === b0 && a1 === b1, winner: S.winner };`);
check('it packs up, drives and sets up where it was sent, the same building with its goods', m.why === '' && m.out && m.gone && m.pk === 'pack' && m.dr === 'drive' && m.ok && m.at.join() === m.to.join() && m.id && m.alloy >= 33 && m.built && m.inB === 1 && m.bAt && m.own === 0 && m.armor > 29 && !m.trucks, m);
check('its old land is given up as it leaves', m.land0 !== 0, m);
check('once a game', /already moved once/.test(m.twice), m);
check('a save on the way loads and plays on the same', m.same, m);

// Packed up where it stands and driven by hand: it waits there, sets up only when told, and a save keeps it.
const d = run(`mkGame(); quiet(); const L = base(0), was = [L.x, L.y]; const early = applyOrder(0, 'baseDrive', [L.x + 5, L.y]), why = applyOrder(0, 'basePack', []); step(12); const u = getE(S.mcb[0].u);
  const stood = S.mcb[0].k === 'drive' && Math.floor(u.x) === was[0] && Math.floor(u.y) === was[1];
  const to = spot(0, 9), go = applyOrder(0, 'baseDrive', to); step(3); const j = serializeGame(), a0 = h(); step(6); const a1 = h(); deserializeGame(j); const b0 = h(); step(6); const b1 = h();
  const got = step(200, () => S.mcb[0].w === 2), v = getE(S.mcb[0].u), at = [Math.floor(v.x), Math.floor(v.y)]; step(30); const waits = S.mcb && S.mcb[0].k === 'drive' && Math.floor(v.x) === at[0] && Math.floor(v.y) === at[1];
  const off = applyOrder(0, 'baseDrive', [-3, 0]), foe = applyOrder(1, 'baseDrive', to), next = spot(0, 5), s = mv(0, next[0], next[1]), ok = step(300, () => !S.mcb);
  return { early, why, stood, to, go, same: a0 === b0 && a1 === b1, got, at, waits, off, foe, s, ok, end: [base(0).x, base(0).y], next };`);
check('packed up where it stands, it waits for orders', /isn't on the move/.test(d.early) && d.why === '' && d.stood, d);
check('driven by hand it goes there and waits, and sets up only where it is told to', d.go === '' && d.got && d.at.join() === d.to.join() && d.waits && d.off && /isn't on the move/.test(d.foe) && d.s === '' && d.ok && d.end.join() === d.next.join() && d.same, d);

// 3. The truck lost: the colony is out, the rival has won.
const l = run(`mkGame(); quiet(); const to = spot(0, 14); mv(0, to[0], to[1]); step(12); const u = getE(S.mcb[0].u), L = base(0);
  const foe = addBot(1, 'warbot', Math.floor(u.x) + 1, Math.floor(u.y)); const hp = u.hp; hitBuilding(L, 5, 1, foe); const took = hp - u.hp, by = S.mcb[0].by;
  damageFrom(1, u, 999); step(1); return { took, by, out: S.players[0].out, winner: S.winner, how: S.endHow, mcb: !!S.mcb, L: !!base(0) };`);
check('a shot at the base on the move lands on its truck; the truck destroyed, the game is lost', l.took > 0 && l.by === 1 && l.out && l.winner === 1 && l.how === 'truck' && !l.mcb && !l.L, l);
const f = run(`mkGame(); quiet(); const L = base(0), to = spot(0, 14), foe = addBot(1, 'warbot', L.x + 1, L.y); hitBuilding(L, 2, 1, foe); return { why: mv(0, to[0], to[1]) };`);
check('it can\'t pack up under attack', /under attack/.test(f.why), f);

// 4. Down a natural opening into a cave.
const c = run(`const F = natSeed(); if (!F) return { none: 1 }; quiet(); const L = base(0); const why = mv(0, F.c.x, F.c.y), t0 = S.time; const ok = step(900, () => !S.mcb), B = base(0);
  return { seed: F.seed, why, ok, secs: S.time - t0, y: B.y, H: S.H, at: tIdx(B.x, B.y) === F.c.t, ways: ugRow(B.y) && baseWays(B), own: S.owner[tIdx(B.x, B.y)] };`);
check('it drives down a natural opening and sets up in the cave', !c.none && c.why === '' && c.ok && c.y >= c.H && c.at && c.ways && c.own === 0, c);

// 5. By a tunnel of its own; the last way in can't be taken down, and shot down it stays an open shaft.
const t = run(`let F = null; for (let seed = 11; seed < 30 && !F; seed++) { mkGame({ seed }); quiet(); const L = base(0);
    const Cs = S.ug.c.filter((c) => !c.nat && !c.deep).sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y));
    for (const C of Cs) { const ends = ugTiles(C).filter((q) => !tunEndWhy(q)); let bd = 1e9, b = null;
      for (const e of ends) { const [ex, ey] = XY(e); for (let d = 3; d < 16; d++) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = ex + i * d, y = ey - S.ug.k + j * d; if (!inMap(x, y) || y < 1 || y >= S.H - 1) continue; const q = tIdx(x, y); if (S.bAt[q] || tunEndWhy(q) || S.zone[q] !== S.zone[tIdx(L.x, L.y)]) continue; if (d < bd) { bd = d; const p = []; for (let k = 0; k < d; k++) p.push(tIdx(x - i * k, y - j * k)); p.push(e); b = p; } } }
      if (b) { F = { seed, C, p: b }; break; } } }
  if (!F) return { none: 1 };
  const [ax, ay] = XY(F.p[0]), [bx, by] = XY(F.p[F.p.length - 1]);
  const A = addBuilding(0, 'portal', ax, ay, true), B = addBuilding(0, 'portal', bx, by, true); S.tunN = (S.tunN || 0) + 1;
  S.tunnels = (S.tunnels || []).concat([{ id: S.tunN, o: 0, p: F.p, d: F.p.length, acc: 0, fu: 0, a: A.id, b: B.id, op: 1, rd: 0, rl: 0, cv: null, u: 0, sp: 0, h: {} }]);
  A.tun = B.tun = S.tunN; A.end = 0; B.end = 1; F.C.op = 1; tunChanged();
  const L = base(0); let q = null; for (const t of ugTiles(F.C)) { const s = baseSpot(0, t % S.W, (t / S.W) | 0, L.x, L.y); if (s.t === t) { q = t; break; } }
  if (!q) return { noroom: 1 };
  const why = mv(0, q % S.W, (q / S.W) | 0); let rode = false; const ok = step(900, () => { const u = S.mcb && getE(S.mcb[0].u); if (u && u.tnI) rode = true; return !S.mcb; });
  const T = tunById(A.tun), last = baseLastWay(0, T), dem = applyOrder(0, 'demolish', [A.id]), stands = !A.dead;
  const at = [base(0).y >= S.H, tIdx(base(0).x, base(0).y) === q];
  destroyBuilding(A, true); const shut = !baseWays(base(0)); step(3); const T2 = S.tunnels.find((x) => x.id === S.tunN);
  const j = serializeGame(), a0 = h(); step(3); const a1 = h(); let err = '', b0, b1; try { deserializeGame(j); b0 = h(); step(3); b1 = h(); } catch (e) { err = e.message; }
  const w = addBot(1, 'warbot', ax, ay); const way = !!findPath(ax, ay, base(0).x, base(0).y, undefined, routeOpts(w));
  return { why, ok, rode, at, last, dem, stands, shut, nat: T2 && T2.nat, ways: baseWays(base(0)), way, err, same: a0 === b0 && a1 === b1 };`);
check('it drives through a tunnel into a cave', t.why === '' && t.ok && t.at && t.at[0] && t.at[1], t);
check('its owner can\'t take down the last way in', t.last && !t.dem && t.stands, t);
check('the last way in shot down, its shaft stays open to everyone, saved and loaded too', t.shut && t.nat === 1 && t.ways && t.way && !t.err && t.same, t);
// The mission On the Move: from the first order to its last goal; a set-up on the surface doesn't use the move up. And a landing in a cave tells the rivals of it.
const ms = run(`newGame(missionOptions(MISSIONS.findIndex((m) => m.id === 'onthemove'), 2)); const G = MISSIONS[S.mission.k].goals, n = (k) => G[k].count(S.players[0], S), on = baseMoveOn(), a = [n(0), n(1), n(2)];
  const L = base(0), up = spot(0, 5); const w0 = mv(0, ...up); step(120, () => !S.mcb); const again = basePackWhy(0); let c = null; step(20);
  c = cave(0); const w1 = c ? mv(0, c.x, c.y) : 'no cave'; const sent = n(0), ok = step(600, () => !S.mcb), C = ugCaveAt(tIdx(base(0).x, base(0).y));
  const ore = S.ug ? ugTiles(C).filter((t) => S.res[t] === R_ORE).length : 0;
  const T = S.tunnels.find((v) => v.nat && ugCaveAt(v.p[1]) === C), f0 = n(5), tf = T && applyOrder(0, 'terraform', ['cave', [T.p[0]]]), fill = !!T && step(400, () => T.plug) && n(5) - f0;
  return { on, a, w0, again, w1, sent, ok, b: n(1), twice: basePackWhy(0), over: !!S.winner && S.winner > 0, ore, fill, tf };`);
check('the mission On the Move can be done', ms.on && !ms.a.some(Boolean) && ms.w0 === '' && ms.again === '' && ms.w1 === '' && ms.sent === 1 && ms.ok && ms.b === 1 && /already/.test(ms.twice) && ms.ore > 0 && ms.fill === 1, ms);
const kn = run(`const F = natSeed(); quiet(); mv(0, F.c.x, F.c.y); step(900, () => !S.mcb); const C = ugCaveAt(tIdx(base(0).x, base(0).y)); return { kn: C && C.kn[1] };`);
check('the rivals know the cave a Command Base went into', kn.kn === 3, kn);

console.log(fails ? `${fails} FAILED` : 'All passed');
process.exit(fails ? 1 : 0);

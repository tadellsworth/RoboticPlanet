// Headless checks of Blackrock (js/blackrock.js), with the real game code and orders through the command path:
//  1. The map: no surface, every colony sealed in its own cavern, the same caves for each at the same distances, rock between all.
//  2. Two, three and four colonies land with a Tunneler and a Grove Lamp; what each cave holds changes with the seed.
//  3. What needs a sky can't be built; nothing of the surface (posts, weather) is there.
//  4. A colony surveys, digs into a cave and breaks in; the home it dug from is still sealed from its rival's.
//  5. Two runs come out the same, and a save loads and plays on to the same state.
// Run: node tools/blackrock-test.js
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = fs.readFileSync(path.join(__dirname, 'caves-test.js'), 'utf8').match(/const files = \[([^\]]+)\]/)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1));
if (!files.includes('blackrock')) files.splice(files.indexOf('caves') + 1, 0, 'blackrock', 'bombtruck');
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const mk = () => { const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c); return c; };
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x).slice(0, 1500))); if (!ok) fails++; };
const NEW = `
  const SHAPE = SHAPE_PRESETS.findIndex((P) => P.rock);
  const mkGame = (players, seed, more) => newGame({ shape: SHAPE, seed: seed || 11, players, mode: 'versus', difficulty: 'normal', murmur: 'off', nuke: true, ...more });
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const quiet = () => { for (const P of S.players) P.aiT = 1e9; };
  const near = (p) => { const L = getE(S.players[p].lander); return S.ug.c.map((c) => { const m = c.id === S.brock.mid; return +Math.sqrt(dist2(m ? (S.W - 1) / 2 : c.x, m ? (S.H - 1) / 2 : c.y, L.x, L.y - S.ug.k)).toFixed(1); }).sort((a, b) => a - b).join(); };
  const holds = (c) => { const n = {}; for (const t of ugTiles(c)) if (S.res[t]) n[S.res[t]] = (n[S.res[t]] || 0) + 1; return n; };
`;
{ // The setup screen's picture (brockLaid, js/blackrock-ui.js) shows the home caverns the game lays, and no other cave.
  const c = mk(); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js/blackrock-ui.js'), 'utf8'), c);
  const g = run(c, `${NEW}
    const bad = [];
    for (const np of [2, 3, 4]) for (const seed of [7, 66946]) {
      mkGame(np, seed);
      const was = S, W = S.W, H = S.H, k = S.ug.k, m = generateMap(S.seed, W, H, S.settings); m.W = W; m.H = H;
      const ys = m.bases.map((b) => b.y).join(), L = brockLaid(m, { seed: S.seed, st: S.settings }), at = ugMap().at, home = new Set(S.brock.homes);
      if (S !== was || m.bases.map((b) => b.y).join() !== ys || m.terrain.some((t) => t !== T_ROCK)) bad.push([np, seed, 'changed the game or the map']);
      let floor = 0, off = 0, res = 0, ro = 0;
      for (let t = 0; t < W * H; t++) { const u = t + k * W, real = S.cave[u] === 1 && home.has(at[u]), shown = L.terrain[t] !== T_ROCK; if (real) floor++; if (real !== shown) off++; if (L.res[t]) { res++; if (S.res[u] !== L.res[t]) ro++; } }
      if (!floor || off || !res || ro) bad.push([np, seed, { floor, off, res, ro }]);
    }
    return bad;`);
  check('the setup screen shows the home caverns as the game lays them, and no other cave', !g.length, g);
}
const c1 = mk();
for (const np of [2, 3, 4]) {
  const g = run(c1, `${NEW}
    const bad = [], deals = new Set();
    for (const seed of [1, 7, 11, 42, 99]) {
      mkGame(${np}, seed);
      const W = S.W, N = W * S.H, M = W * S.ug.rows, no = (w, x) => bad.push([seed, w, x]);
      for (let t = 0; t < N; t++) if (S.terrain[t] !== T_ROCK) { no('surface'); break; }
      const long = Object.keys(S).filter((k) => ArrayBuffer.isView(S[k]) && S[k].length !== M && S[k].length !== M * 4);
      if (long.length) no('layers', long);
      const want = ${np} === 2 ? 17 : 37; if (S.ug.c.length !== want) no('caves', S.ug.c.length);
      const at = ugMap().at, owner = new Map();
      for (const c of S.ug.c) { const T = ugTiles(c); if (T.length < 14) no('small', [c.id, T.length]); if (T.length !== c.n) no('joined', [c.id, T.length, c.n]); }
      for (let t = N; t < M; t++) if (S.cave[t] === 1) for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const u = t + dj * W + di; if (S.cave[u] === 1 && at[u] !== at[t]) { no('thin', [at[t], at[u]]); dj = 9; break; } }
      const far = S.players.map((P) => near(P.id)); if (new Set(far).size !== 1) no('uneven', far);
      const z = new Set(S.players.map((P) => { const L = getE(P.lander); return S.zone[tIdx(L.x, L.y)]; })); if (z.size !== S.players.length) no('not sealed');
      for (const P of S.players) {
        const L = getE(P.lander), h = S.ug.c[S.brock.homes[P.id] - 1], H = holds(h), bots = (type) => S.bots.filter((u) => u.owner === P.id && u.type === type && !u.dead);
        if (!ugTiles(h).includes(tIdx(L.x, L.y))) no('home', P.id);
        if ((H[R_ORE] || 0) < 12 || (H[R_CRYSTAL] || 0) < 10 || (H[R_BOULDER] || 0) < 6) no('fields', H);
        if (bots('tunneler').length !== 1 || !walkable(tIdx(Math.floor(bots('tunneler')[0].x), Math.floor(bots('tunneler')[0].y)))) no('tunneler', P.id);
        const lamp = S.buildings.find((b) => b.owner === P.id && b.type === 'grovelamp'); if (!lamp || S.terrain[tIdx(lamp.x, lamp.y)] !== T_GROUND || S.res[tIdx(lamp.x, lamp.y)]) no('lamp', P.id);
        let open = 0; if (lamp) lampEach(lamp.x, lamp.y, (t) => { if (S.terrain[t] === T_GROUND && !S.res[t] && !S.bAt[t]) open++; }); if (open < 14) no('lamp room', open);
        const oil = S.ug.c.filter((c) => holds(c)[R_OIL]).map((c) => Math.sqrt(dist2(c.x, c.y, L.x, L.y - S.ug.k))); if (!oil.length || Math.min(...oil) > 24) no('oil', oil);
      }
      if (!holds(S.ug.c[S.brock.mid - 1])[R_URANIUM]) no('middle');
      if ((S.posts || []).length || S.events || S.ls || S.mn) no('sky');
      const river = S.ug.c.filter((c) => ugTiles(c).some((t) => S.terrain[t] === T_WATER)), grove = S.ug.c.filter((c) => holds(c)[R_STALK]);
      if (river.length !== S.brock.homes.length) no('rivers', river.length); if (grove.length !== 2 * S.brock.homes.length) no('groves', grove.length);
      for (const c of river) { const zs = {}; for (const t of ugTiles(c)) if (S.terrain[t] === T_GROUND) zs[S.zone[t]] = (zs[S.zone[t]] || 0) + 1; if (Object.values(zs).filter((n) => n >= 4).length !== 2) no('banks', zs); }
      deals.add(S.ug.c.map((c) => Object.keys(holds(c)).join('')).join());
    }
    return { bad, deals: deals.size, W: S.W, H: S.H, n: S.players.length };
  `);
  check(`${np} colonies: sealed homes in solid rock, the same caves for each, with fields, a Tunneler, a lamp and oil near`, g.bad.length === 0 && g.n === np, g);
  check(`${np} colonies: what the caves hold changes with the seed`, g.deals >= 3, g);
}
const off = run(c1, `${NEW} mkGame(2); const t = tIdx(getE(S.players[0].lander).x + 2, getE(S.players[0].lander).y + 2);
  const why = {}; for (const k in BDEFS) { const w = worldBan(k, t); if (w) why[k] = w; } return { why, dom: (updateDomination(), S.dom) }; `);
check('no aircraft, Missiles or ships; the Sundering Ray, Smelters and lamps can be built', ['airfield', 'flak', 'munitions'].every((k) => off.why[k]) && !['smelter', 'grovelamp', 'mine', 'foundry', 'barracks', 'outpost'].some((k) => off.why[k]), off.why);
check('the land for Domination is the caves', off.dom.ground > 400 && off.dom.land[0] > 20 && off.dom.land[0] === off.dom.land[1], off.dom);

const PLAY = `${NEW}
  mkGame(2, 11); quiet();
  const L = getE(S.players[0].lander), tn = S.bots.find((u) => u.owner === 0 && u.type === 'tunneler');
  const why = applyOrder(0, 'survey', [tn.id]).why; step(UG.survey + 2);
  const seen = S.ug.c.filter((c) => c.id !== S.brock.homes[0] && ugKnows(0, c) > 0).sort((a, b) => dist2(a.x, a.y + S.ug.k, tn.x, tn.y) - dist2(b.x, b.y + S.ug.k, tn.x, tn.y)), C = seen[0];
`;
const p1 = mk(), a1 = run(p1, `${PLAY}
  if (!C) return { why, none: 1, msgs: S.msgs.map((m) => m.text).slice(-4) };
  const P = ugPatch(C), W = S.W, home = S.ug.c[S.brock.homes[0] - 1], goal = [Math.floor(P.x), Math.floor(P.y) + S.ug.k];
  const from = ugTiles(home).filter((t) => !tunEndWhy(t) && S.zone[t] === botZone(tn)).sort((a, b) => dist2(a % W, (a / W) | 0, goal[0], goal[1]) - dist2(b % W, (b / W) | 0, goal[0], goal[1]))[0];
  const rt = [from]; let x = from % W, y = (from / W) | 0; while (x !== goal[0] || y !== goal[1]) { if (x !== goal[0]) x += Math.sign(goal[0] - x); else y += Math.sign(goal[1] - y); rt.push(tIdx(x, y)); }
  for (let q = 1; q < rt.length - 1; q++) rt[q] = ugFold(rt[q]); // (between its ends a route is told by the surface's rows)
  const r = applyOrder(0, 'bore', [tn.id, rt]).why, t0 = S.time;
  const inn = step(rt.length * 50 + 120, () => C.op === 1), secs = S.time - t0;
  const z = (p) => { const Q = getE(S.players[p].lander); return S.zone[tIdx(Q.x, Q.y)]; };
  const w = S.bots.find((u) => u.owner === 0 && u.type === 'warbot');
  return { why, r, inn, secs, len: rt.length, joined: S.zone[(C.y + S.ug.k) * W + C.x] === z(0), sealed: z(0) !== z(1), stat: tn.bStat, h: hashState() };
`);
check('a survey finds a cave, and a tunnel dug to it breaks in and joins it to the home; the rival is still sealed off', a1.inn && a1.joined && a1.sealed && !a1.why && !a1.r, a1);
const sv = run(p1, `const j = serializeGame(), h0 = hashState(), on = () => { for (let k = 0; k < 900; k++) simStep(SIM_STEP); return hashState(); }, h1 = on(); deserializeGame(j); const r0 = hashState(), r1 = on(); let bad = ''; for (const f of [(o) => { delete o.brock; }, (o) => { o.brock.homes = [1]; }, (o) => { o.brock.mid = 999; }]) { const o = JSON.parse(j); f(o); try { deserializeGame(JSON.stringify(o)); bad += 'x'; } catch (e) { /* refused */ } } return { same: h0 === r0, on: h1 === r1, bad, size: j.length };`);
// ---- its own numbers, and the way down
const dn = run(p1, `${NEW}
  mkGame(2, 11); quiet(); const L = getE(S.players[0].lander), tn = S.bots.find((u) => u.owner === 0 && u.type === 'tunneler'), W = S.W;
  Object.assign(L.stock, { fuel: 300, cement: 300 });
  const seen = []; applyOrder(0, 'survey', [tn.id]); step(UG.survey + 1);
  for (const c of S.ug.c) if (ugKnows(0, c) === 1) seen.push(+(Math.sqrt(dist2(c.x, c.y, L.x, L.y - S.ug.k)) - c.r).toFixed(1));
  const over = S.ug.c.filter(brockOver).length, home = ucDigPlan(0, tn.id).why;
  const M = S.ug.c[S.brock.mid - 1], t = ugTiles(M).find((q) => ucDigOk(q, 0)); tn.x = t % W + 0.5; tn.y = ((t / W) | 0) + 0.5; tn.task = null; tn.path = null;
  const why = applyOrder(0, 'ucDig', [tn.id]).why, t0 = S.time, open = step(400, () => ucWays().length > 0);
  return { seen, over, home, why, open, secs: Math.round(S.time - t0), rock: tunDigTime(0), msgs: S.msgs.map((m) => m.text).slice(-5) };
`);
check('digging takes 12 s a tile, a Survey reaches 25 tiles, and the way down takes 5 minutes from the middle cave but not from home', dn.rock === 12 && dn.seen.length >= 3 && Math.max(...dn.seen) <= 25 && Math.max(...dn.seen) > 15 && dn.over >= 3 && /middle/.test(dn.home) && !dn.why && dn.open && dn.secs >= 300 && dn.secs < 330, dn);
// ---- groves grow back; the Murmur's caves
const gr = run(p1, `${NEW}
  mkGame(2, 11); quiet(); const t = S.brock.grove[0], c = ugCaveAt(t); const all = S.brock.grove.filter((q) => ugCaveAt(q) === c); for (const q of all) S.amt[q] = 1;
  const at = ugTiles(c).filter((q) => S.terrain[q] === T_GROUND && !S.res[q] && S.zone[q] === S.zone[t]).sort((p, q) => dist2(p % S.W, (p / S.W) | 0, t % S.W, (t / S.W) | 0) - dist2(q % S.W, (q / S.W) | 0, t % S.W, (t / S.W) | 0));
  addBuilding(0, 'harvester', at[0] % S.W, (at[0] / S.W) | 0, true); addBot(0, 'worker', at[1] % S.W + 0.5, ((at[1] / S.W) | 0) + 0.5);
  const cut = step(120, () => all.some((q) => S.grow[q] < 1)), q0 = all.find((q) => S.grow[q] < 1), a = [S.res[q0], S.amt[q0]]; for (const b of S.buildings) if (b.type === 'harvester') destroyBuilding(b, false, true); const s0 = S.time; return { cut, a, ripe: step(900, () => S.grow[q0] >= 1), secs: S.time - s0, type: S.res[q0] === R_STALK && S.amt[q0] > 1 };
`);
check('a mushroom grove that is cut grows back where it stood', gr.cut && gr.ripe && gr.type, gr);
const mu = [2, 3, 4].map((np) => run(p1, `${NEW}
  const bad = []; let n = 0, all = 0;
  for (const seed of [1, 7, 11, 42]) {
    mkGame(${np}, seed, { murmur: 'active' });
    const N = S.buildings.filter((b) => !b.dead && b.type === 'nest'), d = S.players.filter((P) => getE(P.lander)).map((P) => { const L = getE(P.lander); return N.map((b) => +Math.sqrt(dist2(b.x, b.y, L.x, L.y)).toFixed(1)).filter((v, i) => ugCaveAt(tIdx(N[i].x, N[i].y)).id !== S.brock.mid).sort((a, b) => a - b); });
    if (new Set(d.map((l) => l.join())).size !== 1) bad.push(['uneven', d]); if (d[0].some((v) => v < 24)) bad.push(['near', d[0]]);
    n += N.length; all += S.ug.c.length - S.brock.homes.length;
  }
  const known = S.ug.c.every((c) => c.kn.length === S.players.length);
  quiet(); step(240); const j = serializeGame(), h0 = hashState(); let same = false; try { deserializeGame(j); same = hashState() === h0; } catch (e) { bad.push(String(e)); } const st = S.bots.filter((u) => !u.dead && u.owner === wildOwner() && !ugCaveAt(tIdx(Math.floor(u.x), Math.floor(u.y)))).length;
  return { bad, known, same, share: n / all, stray: st, top: S.bots.filter((u) => u.y < S.H).length };
`));
check('with the Murmur on, about one cave in five has a nest, the same for each colony, none near a home, and nothing comes out of the rock', mu.every((m) => !m.bad.length && m.known && m.same && m.share > 0.15 && m.share < 0.27 && !m.stray && !m.top), mu);
const p2 = mk(), a2 = run(p2, `${PLAY} return hashState();`), p3 = mk(), a3 = run(p3, `${PLAY} return hashState();`);
check('the same game twice comes out the same', a2 === a3, [a2, a3]);
check('a save loads to the same state and plays on the same; a broken one is refused', sv.same && sv.on && !sv.bad, sv);
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);

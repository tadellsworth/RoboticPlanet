// Passenger Town, the atlas's landmark (js/landmarks.js: LM_TOWN), with the real game code and no browser:
//  1. Its shape: 17 solid tiles (6 in the compact one), and a way a tile wide or more along the avenue, down the side street and round the square.
//  2. On Ithaca I over the seeds: the same layout from the same seed; its ground clear of every other landmark, river, Trade Post and
//     road, all of it on one level and reached; nothing is built there, nor a mast raised. No planet is without it, and most have the whole of it.
//     Where the land was cleared for it (worldTownRoom), against the same planet left as it lay: only by the town, a little, no water, no ford, no
//     deposit but the town's own ground, and every base, Trade Post and nest where it was.
//  3. Warbots drive through it: along the avenue and the tram line, down the side street and round the square, without leaving the town.
//  4. A game saved before it was rebuilt (eight one-tile houses, or the compact one's four) loads, keeps its houses, and is told by its tiles.
//  5. A Contingency battle at Passenger Town has it and runs.
// Run: node tools/landmark-town-test.js [seeds]   (about a minute)
'use strict';
const fs = require('node:fs'), path = require('node:path');
const js = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8');
const src = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'contingency-orders', 'contingency', 'contingency-battle', 'contingency-units'].map(js).join('\n');
const mk = () => new Function('sfx', src + '\nreturn (code) => eval(code);')(() => {});
const seeds = +process.argv[2] || 8;
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 900))); if (!ok) fails++; };
const G = mk(), G2 = mk();
const world = (seed, humans = '[]') => `newGame({ shape: SHAPE_PRESETS.findIndex((s) => s.world), seed: ${seed}, size: 1, rough: 2, players: 2, humans: ${humans}, mode: 'versus', difficulty: 'normal', murmur: 'active', events: true, nuke: true, mega: true, victory: 'territories', supply: true });`;
const get = (g, code) => JSON.parse(g(`(() => { ${code} })()`));

{ // 1. The shape.
  const r = get(G, `return JSON.stringify([0, 1].map((s) => { const sh = lmShape('town', s ? 4 : 0, s), k = (x, y) => x + ',' + y, solid = new Set(sh.solid.map((p) => k(...p))), open = sh.area.filter((p) => !solid.has(k(...p))), seen = new Set([k(0, 0)]), q = [[0, 0]];
    for (const [x, y] of q) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = k(x + a, y + b); if (!seen.has(n) && open.some((p) => k(...p) === n)) { seen.add(n); q.push([x + a, y + b]); } }
    const free = (x0, x1, y0, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (solid.has(k(x, y))) return false; return true; };
    return { solid: sh.solid.length, distinct: solid.size, area: sh.area.length, inside: sh.solid.every((p) => sh.area.some((q) => k(...q) === k(...p))), joined: seen.size === open.length, avenue: free(-4, 4, -1, -1), side: free(0, 0, s ? -2 : -3, 0), edges: free(-4, -4, s ? -2 : -3, s ? 0 : 3) && free(4, 4, s ? -2 : -3, s ? 0 : 3), square: s || (free(-1, -1, 0, 3) && free(1, 1, 1, 3) && free(-4, 4, 3, 3)) }; }));`);
  check('the town: 17 solid tiles on 9 by 7', r[0].solid === 17 && r[0].distinct === 17 && r[0].area === 63 && r[0].inside, r[0]);
  check('the compact one: 6 on 9 by 3', r[1].solid === 6 && r[1].distinct === 6 && r[1].area === 27 && r[1].inside, r[1]);
  check('avenue, side street, square and edges open, every open tile joined to the rest', r.every((s) => s.joined && s.avenue && s.side && s.edges && s.square), r);
}

const at = {}; // (a seed with the full one, and one with the compact)
{ // 2. On Ithaca I.
  const bad = [], n = { full: 0, compact: 0, none: 0 };
  const Q = `const A = worldLayout(), L = S.landmarks.find((l) => l.id === 'town'); if (!L) return 'null';
    const own = new Set(L.area), open = L.area.filter((t) => !L.solid.includes(t)), Z = lmReach([open[0]])[0].seen, terr = A.list.findIndex((t) => t.id === 'passenger');
    return JSON.stringify({ x: L.x, y: L.y, v: L.v, solid: L.solid, area: L.area, old: lmTownOld(L),
      over: S.landmarks.filter((l) => l !== L && [...l.solid, ...l.area, ...l.water, ...l.rock].some((t) => own.has(t))).map((l) => l.id),
      blocked: open.filter((t) => S.terrain[t] !== T_GROUND).length, rock: L.solid.filter((t) => S.terrain[t] === T_GROUND).length, cut: open.filter((t) => !Z[t]).length,
      levels: new Set(L.area.map((t) => S.elev[t])).size, used: L.area.filter((t) => S.road[t] || postAt(t) || uplinkAt(t) || S.bAt[t]).length,
      builds: L.area.filter((t) => canRoad(0, t % S.W, (t / S.W) | 0) || !/Passenger Town/.test(canPlace(0, 'outpost', t % S.W, (t / S.W) | 0).reason || '')).length,
      mast: S.terr.m.filter((m) => own.has(m.t != null ? m.t : tIdx(m.x, m.y))).length });`;
  for (let seed = 1; seed <= seeds; seed++) {
    G(world(seed)); const a = G(`(() => { ${Q} })()`), r = JSON.parse(a); G2(world(seed)); const b = G2(`(() => { ${Q} })()`);
    if (a !== b) bad.push([seed, 'not the same twice']);
    if (!r) { n.none++; continue; }
    const small = !!(r.v & 4); n[small ? 'compact' : 'full']++; if (at[small ? 'compact' : 'full'] == null) at[small ? 'compact' : 'full'] = seed;
    if (r.solid.length !== (small ? 6 : 17) || r.old) bad.push([seed, 'layout', r.solid.length]);
    for (const k of ['blocked', 'rock', 'cut', 'used', 'builds', 'mast']) if (r[k]) bad.push([seed, k, r[k]]);
    if (r.over.length || r.levels !== 1) bad.push([seed, r.over, r.levels]);
  }
  check(`Ithaca I, ${seeds} seeds (${n.full} with the town, ${n.compact} with the compact one, ${n.none} without room for it): the same from the seed, clear of everything, open and joined`, !bad.length && !n.none && n.full >= seeds * 0.6, bad);

  const off = [], moved = [];
  const M = `const L = S.landmarks.find((l) => l.id === 'town'), at = (l) => l.map((b) => [b.x, b.y]);
    return JSON.stringify({ L: L && [L.x, L.y], area: L ? L.area : [], rest: S.landmarks.filter((l) => l !== L).flatMap((l) => [...l.solid, ...l.area, ...l.water, ...l.rock]), ter: [...S.terrain], elev: [...S.elev], ramp: [...S.ramp], ford: [...S.ford], res: [...S.res], bases: at(S.players.map((P) => getE(P.lander)).filter(Boolean)), posts: at(S.posts), nests: at(S.buildings.filter((b) => BDEFS[b.type].wild)), W: S.W });`;
  for (let seed = 1; seed <= seeds; seed++) {
    G2('WORLD_TOWN.most = [-1, -1]'); G(world(seed)); G2(world(seed));
    const a = get(G2, M), b = get(G, M), own = new Set([...a.area, ...b.area]), rest = new Set([...a.rest, ...b.rest]); let n = 0;
    for (let t = 0; t < a.ter.length; t++) {
      if (rest.has(t)) continue; // (the Long Falls find more room on a planet or two, with the compact town gone from beside them)
      if (a.ford[t] !== b.ford[t] || ((a.ter[t] === 1) !== (b.ter[t] === 1))) off.push([seed, t, 'water']);
      const rock = b.area.includes(t) ? a.ter[t] !== 0 : a.ter[t] !== b.ter[t]; // (its buildings are rock under the art)
      if (a.area.includes(t) || (!rock && a.elev[t] === b.elev[t] && a.ramp[t] === b.ramp[t])) continue;
      n++;
      if (Math.max(Math.abs((t % a.W) - b.L[0]), Math.abs(((t / a.W) | 0) - b.L[1])) > 9) off.push([seed, t, 'far from it']);
      if (!own.has(t) && a.res[t] && !b.res[t]) off.push([seed, t, 'a deposit gone']);
    }
    for (const k of ['bases', 'posts', 'nests']) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) off.push([seed, k]);
    if (n > 50) off.push([seed, 'moved', n]);
    if (n) moved.push(n);
  }
  G2('WORLD_TOWN.most = [26, 14]');
  check(`the land cleared for it on ${moved.length} of them (${moved.join(', ')} tiles): by the town only, no water, ford, deposit, base, Trade Post or nest touched`, !off.length, off);
}

for (const kind of ['full', 'compact']) { // 3. Robots through it.
  if (at[kind] == null) { console.log(`SKIP robots through the ${kind} one: no seed has it`); continue; }
  G(world(at[kind], '[0]'));
  const r = get(G, `const L = S.landmarks.find((l) => l.id === 'town'), small = L.v & 4, solid = new Set(L.solid), out = [], y0 = small ? -2 : -3;
    // (a warbot sent from one place to another by a right-click: along the avenue both ways, the side street, the tram line, round the square)
    const legs = [[[-4, -1], [4, -1]], [[4, -1], [-4, -1]], [[0, y0], [0, 0]], [[-4, 0], [4, 0]], ...(small ? [] : [[[0, -3], [-1, 3]], [[-4, 3], [4, 0]], [[-1, 0], [1, 2]]])];
    const run = legs.map(([a, b]) => { const u = addBot(0, 'warbot', L.x + a[0], L.y + a[1]); return { a, b, u, x: L.x + b[0], y: L.y + b[1], on: 0, s: 0, off: 0 }; });
    for (const l of run) l.res = applyOrder(0, 'command', [[l.u.id], { i: l.x, j: l.y }]);
    for (let k = 0; k < 1200 && run.some((l) => !l.s); k++) { simStep(SIM_STEP); for (const l of run) { const t = tIdx(Math.floor(l.u.x), Math.floor(l.u.y)); if (solid.has(t)) l.on++; if (!l.s) { l.off = Math.max(l.off, Math.abs(l.u.x - L.x - 0.5), Math.abs(l.u.y - L.y - 0.5)); if (Math.hypot(l.u.x - l.x - 0.5, l.u.y - l.y - 0.5) < 1.3) l.s = +(k / 30).toFixed(1) || 0.1; } } }
    return JSON.stringify(run.map((l) => ({ leg: [l.a, l.b], s: l.s, on: l.on, off: +l.off.toFixed(1), res: l.res, dead: l.u.dead, at: [+(l.u.x - L.x).toFixed(1), +(l.u.y - L.y).toFixed(1)] })));`);
  check(`robots drive the ${kind} one: ${r.map((l) => l.s + ' s').join(', ')}`, r.every((l) => l.s && !l.on && l.off < 6), r);
}

{ // 4. A game from before.
  const seed = at.full ?? at.compact; G(world(seed));
  const r = get(G, `const L = S.landmarks.find((l) => l.id === 'town'), small = L.v & 4, were = [];
    for (const t of L.solid) S.terrain[t] = T_GROUND; // (as the old code laid it: houses in one or two rows)
    for (const y of small ? [-2] : [-2, 2]) for (const x of [-3, -1, 1, 3]) were.push(tIdx(L.x + x, L.y + y)); L.solid = were; for (const t of were) S.terrain[t] = T_ROCK; computeZones();
    const save = serializeGame(), h = hashState(); newGame({ shape: 0, seed: 1, size: 1, players: 2, humans: [] }); deserializeGame(save); const M = S.landmarks.find((l) => l.id === 'town'), h2 = hashState();
    const items = []; lmItems(items, () => true); const part = items.filter((e) => e.L === M).map((e) => e.part); for (let k = 0; k < 300; k++) simStep(SIM_STEP);
    return JSON.stringify({ same: h === h2, solid: M.solid.join() === were.join(), old: lmTownOld(M), houses: part.filter((p) => p === 'house').length, blocks: part.filter((p) => p === 'block').length, n: were.length });`);
  check('a save from before keeps its houses', r.same && r.solid && r.old && r.houses === r.n && !r.blocks, r);
}

{ // 5. Contingency.
  const r = get(G, `const out = []; for (let seed = 11; seed < 15; seed++) { const run = contNewRun({ seed, callsign: 0, difficulty: 'normal', events: false }), t = CONT_MAP.ix.passenger, a = run.groups.find((g) => g.side === 0), d = run.groups.find((g) => g.side === 1); a.at = d.at = t; run.t[t].owner = 1;
    const b = contNewBattle(run, t, 'assault', [0, 1], 1, { 0: [a.id], 1: [d.id] }, {}); newGame(contBattleOptions(run, b)); const L = S.landmarks.find((l) => l.id === 'town'); for (let k = 0; k < 900; k++) simStep(SIM_STEP); out.push([seed, L ? L.solid.length : 0, S.bots.length, S.tick]); } return JSON.stringify(out);`);
  check('a Contingency battle at Passenger Town has it and runs', r.every((q) => (q[1] === 17 || q[1] === 6) && q[2] > 0 && q[3] === 900), r);
}
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);

// Ithaca I, the Global War's map (js/worldmap.js), with the real game code and no browser:
//  1. The shape, against the atlas (js/contingency-atlas.js): 25 territories, each mostly where the atlas puts it from its neighbours,
//     every land border the atlas has (the Shoals are islands here, whoever they touch there) and no other between continents, and every sea crossing wide enough to be one.
//  2. Over 20 seeds: homes on different continents, as fair as they are chosen to be; the same starting fields within reach of
//     both; every resource on every continent; masts on open ground a robot can walk to; land for a Port; the seed changes the
//     ground and never the coasts.
//  3. The rules: a Port and a crossing from every continent, no nests on a home, 15 of 25 for 10 minutes, 120 robots a colony.
//  4. The same game twice, and from a save half way, is the same game; a save from another shape of the planet still loads.
//  5. The landing sites to pick from (WORLD_STARTS): each pair, either way round, on its own two territories, neither in the dark; kept in a save;
//     a game without one as ever. (How even they are: tools/world-starts.js.)
// After a change to the atlas (tools/atlas), this is what says whether the planet still works as a battlefield.
// Run: node tools/world-map-test.js [seeds] [report=1]   (about two minutes)
'use strict';
const fs = require('node:fs'), path = require('node:path');
const js = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8');
const src = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'].map(js).join('\n');
const mk = () => new Function('sfx', src + '\nreturn (code) => eval(code);')(() => {});
const seeds = +process.argv[2] || 20, report = process.argv.includes('report=1');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 900))); if (!ok) fails++; };
const G = mk();
G(`globalThis.__start = (seed, o) => newGame({ shape: SHAPE_PRESETS.findIndex((s) => s.world), seed, size: 1, rough: 2, players: 2, humans: [], mode: 'versus', difficulty: 'normal', murmur: 'active', events: true, nuke: true, mega: true, victory: 'territories', supply: true, ...o });`);

{ // 1. The shape.
  const r = JSON.parse(G(`(() => {
    const A = worldLayout(), at = new Map(A.list.map((t, n) => [t.id, n])), N = A.N, W = A.W, touch = new Set(), bad = { small: [], split: [], land: [], extra: [], sea: [], place: [] };
    for (let t = 0; t < N; t++) if (A.land[t]) A.nb(t, (u) => { if (A.land[u] && A.terr[u] !== A.terr[t]) touch.add(Math.min(A.terr[t], A.terr[u]) + ',' + Math.max(A.terr[t], A.terr[u])); });
    const joined = (a, b) => touch.has(Math.min(a, b) + ',' + Math.max(a, b));
    A.list.forEach((t, n) => {
      if (t.n < (t.cont === 3 ? 90 : 170)) bad.small.push([t.id, t.n]);
      // (in one piece, but for scraps along a coast)
      const seen = new Uint8Array(N); let best = 0;
      for (let s = 0; s < N; s++) { if (!A.land[s] || A.terr[s] !== n || seen[s]) continue; const q = [s]; seen[s] = 1; for (let h = 0; h < q.length; h++) A.nb(q[h], (u) => { if (A.land[u] && A.terr[u] === n && !seen[u]) { seen[u] = 1; q.push(u); } }); best = Math.max(best, q.length); }
      if (best < t.n * 0.9) bad.split.push([t.id, best, t.n]);
    });
    for (const [a, b] of CONT_LAND) if (at.has(a) && at.has(b) && A.list[at.get(a)].cont < 3 && A.list[at.get(b)].cont < 3 && !joined(at.get(a), at.get(b))) bad.land.push([a, b]);
    for (const e of touch) { const [a, b] = e.split(',').map((k) => A.list[k]); if (a.cont !== b.cont && !CONT_LAND.some(([x, y]) => (x === a.id && y === b.id) || (x === b.id && y === a.id))) bad.extra.push([a.id, b.id]); }
    // (east and west, north and south of each other as on the globe, for territories well apart, the ends of the map apart)
    for (const a of A.list) for (const b of A.list) { if (a.k >= b.k || a.ice || b.ice) continue; const A0 = CONT_TERR[a.k], B0 = CONT_TERR[b.k], dl = B0[3] - A0[3], dt = B0[4] - A0[4];
      if (Math.abs(dl) > 25 && Math.abs(dl) < 330 && Math.sign(b.x - a.x) !== Math.sign(dl)) bad.place.push([a.id, b.id, 'east-west']);
      if (Math.abs(dt) > 25 && Math.sign(a.y - b.y) !== Math.sign(dt)) bad.place.push([a.id, b.id, 'north-south']); }
    // (the narrowest water between two continents the atlas keeps apart)
    let gap = 99;
    const far = [0, 1, 2].map((c) => A.far((t) => A.land[t] && A.list[A.terr[t]].cont === c && !A.list[A.terr[t]].ice));
    for (let t = 0; t < N; t++) if (!A.land[t]) for (const [a, b] of [[1, 2], [0, 2]]) gap = Math.min(gap, (far[a][t] + far[b][t]) / 3);
    let land = 0; for (let t = 0; t < N; t++) land += A.land[t];
    return JSON.stringify({ n: A.list.length, want: CONT_TERR.length - 3, W, H: A.H, land: land / N, bad, gap, pairs: A.pairs.map((p) => [A.list[p.a].id, A.list[p.b].id, +p.off.toFixed(1), p.coast.map((x) => +x.toFixed(1)), p.first.map((x) => +x.toFixed(1)), p.mid.map((x) => +x.toFixed(1)), p.grow]), names: A.list.map((t) => [t.id, t.n]) });
  })()`));
  check(`the atlas's ${r.want} surface territories, on ${r.W} by ${r.H} tiles (${Math.round(r.land * 100)}% land)`, r.n === r.want && r.W === 200 && r.H === 100 && r.land > 0.5 && r.land < 0.72, r);
  check('every one big enough and in one piece', !r.bad.small.length && !r.bad.split.length, r.bad);
  check("the atlas's land borders are borders here, and no others join two continents", !r.bad.land.length && !r.bad.extra.length, r.bad);
  check('each lies from the others as on the globe', !r.bad.place.length, r.bad.place);
  check(`a voyage between the continents (${r.gap.toFixed(1)} tiles of water at the narrowest)`, r.gap >= 8, r.gap);
  check('six fair pairs of homes', r.pairs.length >= 4 && r.pairs.every((p) => p[2] - 3 * Math.abs(p[6][0] - p[6][1]) < 30 && Math.min(...p[6]) >= 7 && Math.abs(p[6][0] - p[6][1]) <= 2 && Math.abs(p[3][0] - p[3][1]) <= 4 && Math.abs(p[4][0] - p[4][1]) <= 6), r.pairs);
  if (report) { console.log('  land tiles: ' + r.names.map((x) => x.join(' ')).join(', ')); for (const p of r.pairs) console.log(`  ${p[0]} and ${p[1]}: unevenness ${p[2]}, to the coast ${p[3]}, to its first three territories ${p[4]}, to the middle ground ${p[5]}, territories to walk to ${p[6]}`); }
}

{ // 2. Twenty planets.
  const bad = [], homes = new Set(), rows = []; let coast = '';
  for (let seed = 1; seed <= seeds; seed++) {
    const r = JSON.parse(G(`(() => { __start(${seed}); const A = worldLayout(), N = A.N, out = [], T = S.terr, L = S.players.filter((P) => !P.absent && !P.wild).map((P) => getE(P.lander)), hn = S.world.home.map((k) => A.list.findIndex((t) => t.k === k));
      if (!T || T.m.length !== A.list.length) return JSON.stringify({ out: ['territories ' + (T && T.m.length)] });
      if (A.list[hn[0]].cont === A.list[hn[1]].cont) out.push('one continent');
      const walk = L.map((b) => walkFrom({ x: b.x, y: b.y }, true)), any = worldWalk();
      for (const m of T.m) { const t = tIdx(m.x, m.y); if (S.terrain[t] !== T_GROUND || S.bAt[t] || S.res[t]) out.push('mast on ' + ttyName(m)); if (ttyMap()[t] !== m.id - 1) out.push('mast outside ' + ttyName(m)); if (!any[t]) out.push('mast shut in ' + ttyName(m)); if (S.res[t] || S.ramp[t]) out.push('mast ground'); }
      // Each home walks to every other territory of its continent and over every land border the atlas has; the two are never joined by land.
      L.forEach((b, p) => { for (const [n, t] of A.list.entries()) if (!t.ice && t.cont === A.list[hn[p]].cont && !walk[p][tIdx(T.m[n].x, T.m[n].y)]) out.push('no way from ' + A.list[hn[p]].id + ' to ' + t.id); if (walk[p][tIdx(L[1 - p].x, L[1 - p].y)]) out.push('the homes are joined'); let w = 0; for (const [n, t] of A.list.entries()) if (walk[p][tIdx(T.m[n].x, T.m[n].y)]) { w++; } if (w < PLANET.home.grow) out.push(A.list[hn[p]].id + ' walks to ' + w); });
      for (const [a, b] of CONT_LAND) { const x = A.idx.get(a), y = A.idx.get(b); if (x === undefined || y === undefined) continue; const m = walkFrom(T.m[x], true); if (!m[tIdx(T.m[y].x, T.m[y].y)]) out.push('no way over the border ' + a + ' ' + b); }
      // The fields within 16 and within 30 tiles of each Command Base, on its continent.
      const near = L.map((b) => [16, 30].map((d) => { const n = {}; for (let t = 0; t < N; t++) if (S.res[t] && A.list[A.terr[t]].cont === A.list[A.terr[tIdx(b.x, b.y)]].cont && dist2(t % S.W, (t / S.W) | 0, b.x, b.y) <= d * d) n[S.res[t]] = (n[S.res[t]] || 0) + 1; n.soil = 0; for (let t = 0; t < N; t++) if (S.fert[t] && dist2(t % S.W, (t / S.W) | 0, b.x, b.y) <= d * d) n.soil++; return n; }));
      for (const k of [R_STALK, R_BOULDER, R_ORE, R_CRYSTAL, R_OIL, 'soil']) { const [a, b] = near.map((q) => q[0][k] || 0); if (!a || !b || Math.min(a, b) < Math.max(a, b) * 0.4) out.push('starting ' + (RES[k] ? RES[k].name : k) + ' ' + a + ' and ' + b); }
      for (const k of [R_STALK, R_BOULDER, R_ORE, R_CRYSTAL]) { const [a, b] = near.map((q) => q[1][k] || 0); if (Math.min(a, b) < Math.max(a, b) * 0.65) out.push('within 30 tiles ' + RES[k].name + ' ' + a + ' and ' + b); }
      const ur = L.map((b) => { let n = 0; for (let t = 0; t < N; t++) if (S.res[t] === R_URANIUM && dist2(t % S.W, (t / S.W) | 0, b.x, b.y) <= 45 * 45) n++; return n; }); if (Math.abs(ur[0] - ur[1]) > 3 || Math.min(...ur) < 2) out.push('Uranium ' + ur);
      // Every resource on every continent.
      const C = [{}, {}, {}, {}]; for (let t = 0; t < N; t++) if (S.res[t]) { const c = A.list[A.terr[t]].cont; C[c][S.res[t]] = (C[c][S.res[t]] || 0) + 1; }
      for (const c of [0, 1, 2]) for (const k of [R_STALK, R_BOULDER, R_ORE, R_CRYSTAL, R_OIL]) if ((C[c][k] || 0) < (k === R_OIL ? 4 : 18)) out.push('continent ' + c + ' has ' + (C[c][k] || 0) + ' ' + RES[k].name);
      // A Port's place on each home's own coast that robots walk to, and on every territory by the sea.
      const docks = A.list.map(() => 0); for (let t = 0; t < N; t++) if (S.terrain[t] === T_GROUND && any[t] && !S.ramp[t] && !S.res[t] && portDocks(t % S.W, (t / S.W) | 0).length) docks[A.terr[t]]++;
      A.list.forEach((t, n) => { let sea = 0; for (let u = 0; u < N; u++) if (A.land[u] && A.terr[u] === n && A.shore[u] <= 3) sea++; if (sea >= 12 && docks[n] < (hn.includes(n) ? 4 : 2)) out.push('no Port land in ' + t.id + ' (' + docks[n] + ')'); });
      const nest = S.buildings.filter((b) => !b.dead && isNestB(b)); for (const b of nest) if (L.some((q) => dist2(q.x, q.y, b.x, b.y) < 18 * 18)) out.push('a nest by a home');
      let h = 0; for (let t = 0; t < N; t++) h = (h * 31 + (S.terrain[t] === T_WATER && S.region[t] & WORLD_SEA ? 1 : 0)) | 0;
      return JSON.stringify({ out, home: hn.map((n) => A.list[n].id), sea: h, near: near.map((q) => q[1]), nests: nest.length, posts: S.posts.length, lm: (S.landmarks || []).length, ur });
    })()`));
    if (r.out.length) bad.push([seed, r.home, r.out]);
    if (r.home) homes.add(r.home.slice().sort().join(' '));
    coast = coast || String(r.sea); if (String(r.sea) !== coast) bad.push([seed, 'the coasts moved']);
    rows.push([seed, r]);
  }
  check(`${seeds} planets: homes apart and fair, masts on open ground in reach, every resource, land for Ports, the same coasts`, !bad.length, bad);
  check(`the seed picks among the pairs (${homes.size} of them in ${seeds})`, homes.size >= Math.min(4, seeds / 3), [...homes]);
  if (report) for (const [s, r] of rows) console.log(`  seed ${s}: ${(r.home || []).join(' and ')}; ${r.nests} nests, ${r.posts} Trade Posts, ${r.lm} landmarks, Uranium ${r.ur}; within 30 tiles ${JSON.stringify(r.near)}`);
}

{ // 3. The rules.
  const r = JSON.parse(G(`(() => { __start(3); const st = S.settings; return JSON.stringify({ need: ttyNeed(), of: S.terr.m.length, hold: TERR.hold, vic: S.victory, naval: navalMap(), biomes: new Set(Array.from({ length: S.W * S.H }, (_, t) => biomeAt(t))).size, v: st.worldV, world: S.world.v, posts: S.posts.length,
    names: S.terr.m.map((m) => ttyName(m)).slice(0, 3), solo: (__start(3, { mode: 'colony' }), !!S.region && !S.terr), cap: (__start(3, { victory: 'capture' }), S.victory || 'capture'), up: (__start(3, { victory: 'uplinks' }), S.uplinks.length) }); })()`));
  check('15 of 25 for 10 minutes; every region its own biome; ships sail; three Trade Posts', r.need === 15 && r.of === 25 && r.hold === 600 && r.vic === 'territories' && r.naval && r.biomes === 10 && r.v === r.world && r.posts === 3, r);
  const b = JSON.parse(G(`(() => { const r = {}; __start(3); r.here = [botCap(0), botCap(1), aiCivCap(1)]; __start(3, { difficulty: 'sovereign' }); r.sov = botCap(1); __start(3, { mode: 'colony' }); r.colony = botCap(0); __start(3, { shape: 0 }); r.std = [botCap(0), aiCivCap(1)]; return JSON.stringify(r); })()`));
  check('120 robots a colony here, the rival\'s 30 more its army\'s; 90 on any other map, 150 in Colony', String(b.here) === '120,120,45' && b.sov === 120 + 50 && b.colony === 150 && String(b.std) === '90,45', b);
  check('it plays as Colony, Capture and Uplinks too', r.solo && r.cap === 'capture' && r.up === 3, r);
}

{ // 4. The same game, and a save.
  const code = (n) => `(() => { for (let k = 0; k < ${n}; k++) simStep(SIM_STEP); return hashState() >>> 0; })()`;
  G('__start(5)'); G(code(5400)); const save = G('serializeGame()'), a = G(code(2700));
  const B = mk(); B(`newGame({ shape: SHAPE_PRESETS.findIndex((s) => s.world), seed: 5, size: 1, rough: 2, players: 2, humans: [], mode: 'versus', difficulty: 'normal', murmur: 'active', events: true, nuke: true, mega: true, victory: 'territories', supply: true })`); B(code(5400));
  check('the same game twice', B('hashState() >>> 0') !== undefined && B(code(2700)) === a);
  // (A planet whose atlas has changed since: upside down, for one.)
  const C = mk(); C(`PLANET.ver = 2; PLANET_SHAPE.terr = PLANET_SHAPE.terr.slice().reverse(); PLANET_SHAPE.high = PLANET_SHAPE.high.slice().reverse(); 0`); globalThis.__save = save;
  C('deserializeGame(globalThis.__save)');
  check('a save half way goes on the same, on a planet that has been redrawn since', C(code(2700)) === a);
  const bad = JSON.parse(G(`(() => { const no = []; for (const f of [(o) => { delete o.region; }, (o) => { o.world.home = [0]; }, (o) => { o.world = null; }, (o) => { o.region = Array.isArray(o.region) ? o.region.slice(1) : 'x'; }]) { const o = JSON.parse(globalThis.__save); f(o); try { deserializeGame(JSON.stringify(o)); no.push(f.toString().slice(0, 60)); } catch (e) { /* refused */ } } return JSON.stringify(no); })()`));
  check('broken ones are refused', !bad.length, bad);
  console.log(`  a save three minutes in: ${(save.length / 1024).toFixed(0)} KB`);
}

{ // 5. The landing sites.
  const r = JSON.parse(G(`(() => {
    const A = worldLayout(), bad = [], dark = [], seen = new Set(), first = [];
    for (let v = -WORLD_STARTS.length; v <= WORLD_STARTS.length; v++) {
      if (!v) continue;
      __start(40 + v, { landing: v, movingNight: true, localStorms: true });
      const D = WORLD_STARTS[Math.abs(v) - 1], want = v > 0 ? [D.a[0], D.b[0]] : [D.b[0], D.a[0]], L = S.players.slice(0, 2).map((P) => getE(P.lander)), on = L.map((b) => { const t = A.list[A.terr[tIdx(b.x, b.y)]]; return t && t.id; }), home = S.world.home.map((k) => CONT_TERR[k][0]);
      if (String(on) !== String(want) || String(home) !== String(want) || S.settings.landing !== v || !S.terr || S.terr.m.length !== 25) bad.push([v, want, on, home]);
      const n = [0, 1].map((p) => { for (let t = 0; t < 720; t += 3) { S.time = t; if (darkAt(L[p].x, L[p].y)) return t; } return 720; }); S.time = 0;
      if (Math.min(...n) < 180 || Math.max(...n) < 490 || Math.max(...n) > 500) dark.push([v, n]);
      seen.add(home.slice().sort().join()); if (v > 0) first.push(D.name + ' ' + n.map((t) => (t / 60).toFixed(1)).join(' and '));
    }
    // (Without one, or with a value that isn't one: the planet's own pair, and nothing in the settings; no other map takes one.)
    __start(5); const own = hashState() >>> 0, none = !('landing' in S.settings), odd = [0, 7, -7, 1.5, '2', null].every((v) => { __start(5, { landing: v }); return !('landing' in S.settings) && hashState() >>> 0 === own; });
    __start(5, { shape: 0 }); const o0 = hashState() >>> 0; __start(5, { shape: 0, landing: 3 }); const other = !('landing' in S.settings) && hashState() >>> 0 === o0;
    __start(5, { landing: -4 }); const s = serializeGame(), h = hashState() >>> 0; __start(5); deserializeGame(s); const kept = S.settings.landing === -4 && hashState() >>> 0 === h;
    const no = [0, 7, 1.5, '3', null, {}].filter((v) => { const o = JSON.parse(s); o.settings.landing = v; try { deserializeGame(JSON.stringify(o)); return true; } catch (e) { return false; } });
    return JSON.stringify({ bad, dark, n: seen.size, of: WORLD_STARTS.length, none, odd, other, kept, no, first });
  })()`));
  check(`${r.of} pairs of landing sites, either way round, each on its own two territories`, !r.bad.length && r.n === r.of && r.of === 6, r);
  check(`neither lands in the dark (first night, minutes: ${r.first.join('; ')})`, !r.dark.length, r.dark);
  check('a game without one, and any other map, as ever; kept in a save; broken ones refused', r.none && r.odd && r.other && r.kept && !r.no.length, r);
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);

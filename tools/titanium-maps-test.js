// Titanium on the map (js/titanium.js), with the switch on.
//
// The maps: every map type, size and number of players, several seeds each. Every colony has a spot of its own (one tile
// of 80) and the middle has its sets (TITANIUM.mid: two tiles of 80 each, one spot for each side); they lie on open
// ground off everything that may not be built on or beside; an Ore Mine fits within 4 tiles and an Outpost within 6;
// a colony walks to its own on foot and no other is as near; the one the briefing card names is the nearest on foot; the walks to the middle ones are as even as the map lets
// them be; and nothing else on the map has moved: the same game with the switch off is the same but for those tiles.
// The Global War, all of Ithaca I, where nothing is alike: its six pairs of landing sites, both ways round. Each colony walks
// to a spot of its own, 20 tiles or more, the two walks within 15% of each other; two to four more are for the taking,
// between the homes or over the sea, and together lean to neither side; the computer takes the right one for its own, then and
// once roads, bridges or ferries join all the land; the same seed has the same; and a game saved from before there was any opens without.
// Then, on one map, that they last: no building, road, track, pylon, clearing, Terraform job, Leveller, Reservoir or
// flood takes one. Then the digging: Titanium before Ore, one Mine to a deposit, rest at 40, a rival's border.
//
// Run: node tools/titanium-maps-test.js              (short, some minutes: every type and number of players, one seed, two sizes)
//      node tools/titanium-maps-test.js long [part=1/4]   (every size, 10 seeds: hours; in parts)
//      node tools/titanium-maps-test.js "Lakes" [seeds=10] [sizes=0,1,2,3,4,5]   (one type) | rules (the last two only)
//      node tools/titanium-maps-test.js "global war" [seeds=12]   (the Global War only)
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2), arg = (k, d) => { const a = args.find((x) => x.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; };
const words = args.filter((a) => !a.includes('=')), LONG = words.includes('long'), RULES = words.includes('rules');
const WORD = words.filter((a) => a !== 'long' && a !== 'rules').join(' ').toLowerCase();
const [PART, OF] = arg('part', '1/1').split('/').map(Number);
const SEEDS = +arg('seeds', LONG ? 10 : WORD ? 3 : 1), SIZES = arg('sizes', '') ? arg('sizes', '').split(',').map(Number) : LONG || WORD ? [0, 1, 2, 3, 4, 5] : null;

const FILES = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'caves', 'deep', 'blackrock', 'bombtruck', 'hubs', 'titanium', 'plate', 'parts',
  'missions', 'orders', 'scenarios', 'landmarks', 'city', 'walker', 'dam'];
const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
vm.createContext(c);
new vm.Script(FILES.map((f) => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'game.js' }).runInContext(c);
const run = (code) => vm.runInContext(`(() => { ${code} })()`, c);

let fails = 0, passes = 0;
const check = (name, ok, x) => { if (!ok || x === true) console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined || x === true ? '' : '  ' + JSON.stringify(x))); if (ok) passes++; else fails++; };

// What the page never has: how far every tile is on foot from tile t0 (a plain search, not the game's own nor tiField), the rest of the map as text.
run(`
globalThis.footFrom = (t0) => {
  const W = S.W, H = S.H, d = new Float64Array(W * H).fill(Infinity), q = new Map([[0, [t0]]]);
  d[t0] = 0;
  const go = (u) => walkable(u) || !!(S.tidal && S.tidal[u] && !frostMap(S.settings));
  for (let k = 0, left = 1; left > 0; k++) {
    const L = q.get(k); if (!L) continue; q.delete(k);
    for (const t of L) {
      left--; if (d[t] < k) continue;
      const i = t % W, j = (t / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const x = i + di, y = j + dj;
        if ((!di && !dj) || x < 0 || y < 0 || x >= W || y >= H) continue;
        const u = y * W + x;
        if (!go(u) || !canStep(t, u)) continue;
        if (di && dj && !(go(t + di) && go(t + dj * W) && canStep(t, t + di) && canStep(t, t + dj * W))) continue;
        const n = k + (di && dj ? 14 : 10);
        if (n < d[u]) { d[u] = n; if (!q.has(n)) q.set(n, []); q.get(n).push(u); left++; }
      }
    }
  }
  return d.map((v) => v / 10);
};
globalThis.landers = () => S.players.filter((p) => !p.wild && getE(p.lander)).map((p) => ({ p: p.id, b: getE(p.lander) }));
globalThis.fits = (type, t, r, p) => { // could colony p put one up within r tiles of t, were the land its own and the goods there?
  const W = S.W, i0 = t % W, j0 = (t / W) | 0, was = S.owner.slice(), z = buildZones; let n = 0;
  buildZones = (q) => { const o = z(q); o.add(S.zone[t]); return o; }; // (an island: once its robots have crossed)
  for (let j = j0 - r - 4; j <= j0 + r + 4; j++) for (let i = i0 - r - 4; i <= i0 + r + 4; i++) if (inMap(i, j)) S.owner[j * W + i] = p;
  for (let j = j0 - r; j <= j0 + r && !n; j++) for (let i = i0 - r; i <= i0 + r && !n; i++) if (inMap(i, j) && dist2(i, j, i0, j0) <= r * r && canPlace(p, type, i, j, true).ok && (type !== 'mine' || tiReach(i, j).ts.includes(t))) n++;
  S.owner.set(was); buildZones = z; return n;
};
globalThis.tileBad = (t, who, bad) => { // what is wrong with the ground of a deposit's tile, and how near the nearest Ore is
  const W = S.W, i = t % W, j = (t / W) | 0; let ore = 99;
  const why = S.amt[t] !== 80 ? 'not 80' : S.terrain[t] !== T_GROUND ? 'not on ground' : S.bAt[t] ? 'under a building' : S.ramp[t] ? 'on a slope' : S.road[t] || (S.rail && S.rail[t]) ? 'on a road' : S.fert[t] ? 'on fertile soil'
    : S.lava && S.lava[t] ? 'on lava' : S.tidal && S.tidal[t] ? 'on a tidal flat' : postAt(t) || padAt(i + 0.5, j + 0.5) ? 'on a post\\'s ground' : uplinkAt(t) ? 'on an Uplink' : orbTile(t) ? 'on a drawbridge' : S.dam && damAt(t) ? 'on the dam'
    : S.town && townRuinAt(t) ? 'on a ruin' : S.walker && walkerYard(i, j) ? 'on the yard' : S.landmarks && lmWhy(t) ? 'on a landmark' : (S.scrap || []).some((q) => q && Math.floor(q.x) === i && Math.floor(q.y) === j && q.n > 0) ? '' : '';
  if (why) bad.push([i, j, why]);
  for (const p of S.posts || []) if (Math.max(Math.abs(p.x - i), Math.abs(p.y - j)) <= TRADE_POST.pad + 1) bad.push([i, j, 'beside a Trade Post']);
  for (const u of S.uplinks || []) if (Math.max(Math.abs(u.x - i), Math.abs(u.y - j)) <= 1) bad.push([i, j, 'beside an Uplink']);
  for (const b of S.buildings) if (!b.dead && isNestB(b) && Math.max(Math.abs(b.x - i), Math.abs(b.y - j)) <= WILD.clear) bad.push([i, j, 'beside a nest']);
  for (let dj = -4; dj <= 4; dj++) for (let di = -4; di <= 4; di++) if (inMap(i + di, j + dj) && S.res[tIdx(i + di, j + dj)] === R_ORE) ore = Math.min(ore, dist(0, 0, di, dj));
  if (!fits('mine', t, 4, who)) bad.push([i, j, 'no Mine fits']);
  if (!fits('outpost', t, 6, who)) bad.push([i, j, 'no Outpost fits']);
  return ore;
};
globalThis.moved = () => { // what differs in this game with those tiles bare again and the switch off, beside the one that never had it (OFF)
  const a = JSON.parse(OFF), T = tiSpots().flatMap((s) => s.ts), dif = [];
  for (const t of T) { S.res[t] = 0; S.amt[t] = 0; }
  delete S.settings.advanced;
  const b = JSON.parse(serializeGame());
  for (const k in OFF_L) if (S[k].length !== OFF_L[k].length || S[k].some((v, t) => v !== OFF_L[k][t] && !T.includes(t))) dif.push(k);
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!(k in OFF_L) && JSON.stringify(a[k]) !== JSON.stringify(b[k])) dif.push(k);
  return dif;
};`);

const TYPES = JSON.parse(run(`return JSON.stringify(SHAPE_PRESETS.map((P, k) => ({ k, name: P.name, fits: [2, 3, 4].filter((n) => playersFit(k, n)), live: shapeLive(k) && !advWhyNot(k), world: !!P.world, rock: !!P.rock, noTeams: !!P.noTeams, minSize: P.minSize || 0, td: !!P.teamDefault, quad: !!P.quad })));`)).filter((m) => !m.rock) /* (Blackrock: each starts sealed in, so no walk to measure; its Titanium is the same for each side) */
  .filter((m) => m.live && !m.world && (!WORD || m.name.toLowerCase().includes(WORD)));
const sum = { maps: 0, sets: 0, want: 0, even: 0, to35: 0, more: 0, ore: [0, 0, 0], short: [], lean: [] };

function map(m, n, z, s) {
  const opts = { mode: 'versus', shape: m.k, size: z, seed: s * 7919 + z * 31 + n, players: n, humans: [], rich: [2, 0, 1][s % 3], rough: 1, murmur: ['active', 'off', 'quiet'][s % 3],
    victory: ['capture', 'uplinks', 'territories'][s % 3], teams: n === 4 && (m.td || s % 2 === 0) && !m.noTeams, caves: s % 2 === 1 };
  const name = `${m.name}, ${['Small', 'Medium', 'Large', 'Huge', 'Immense', 'Planetary'][z]}, ${n} players, seed ${opts.seed}`;
  const off = run(`newGame(${JSON.stringify(opts)}); globalThis.OFF = serializeGame(); globalThis.OFF_L = { amt: S.amt.slice(), decor: S.decor.slice(), grow: S.grow.slice() }; return S.res.indexOf(R_TITANIUM);`);
  check(name + ': none with the switch off', off < 0);
  const r = JSON.parse(run(`newGame(${JSON.stringify({ ...opts, advanced: true })});
    const W = S.W, L = landers(), out = { n: L.length, bad: [], own: [], mid: [], foes: L.map((q) => L.map((o) => foes(q.p, o.p))), caves: !!S.caves, v12: vs12Map(S.settings), fort: fortMap(S.settings), size: S.settings.size };
    const D = L.map((q) => footFrom(tIdx(q.b.x, q.b.y)));
    const joined = L.every((q, a) => L.every((o, b) => a === b || Math.min(...[-2, -1, 0, 1, 2].map((k) => D[a][tIdx(o.b.x + k, o.b.y - 2)])) < Infinity));
    out.joined = joined;
    for (const s of tiSpots()) {
      if (S.cald && s.ts.some((t) => S.cald.flow[t])) continue; // (what the lava leaves on Emerald Caldera, until the next surge)
      const v = { x: s.x, y: s.y, k: s.ts.length, n: s.n, w: D.map((d) => Math.min(...s.ts.map((t) => d[t]))) };
      let ore = 99;
      const who = L[v.w.indexOf(Math.min(...v.w))].p;
      for (const t of s.ts) ore = Math.min(ore, tileBad(t, who, out.bad));
      v.ore = ore;
      (s.ts.length === 1 ? out.own : out.mid).push(v);
    }
    // (the one the briefing card names, for each colony as if it were the player's: how far it is on foot, and how far the nearest is)
    out.named = L.map((q, a) => { const far = (s) => Math.min(...s.ts.map((t) => D[a][t])); return [far(tiNearest(q.b)), Math.min(...tiSpots().filter((s) => !S.cald || !S.cald.flow[s.ts[0]]).map(far))]; });
    out.dif = moved();
    return JSON.stringify(out, (k, v) => (v === Infinity ? 1e9 : v));`));
  const want = [0, 1, 1, 2, 2, 3][z], per = r.fort ? Math.max(2, r.n - 1) : r.n;
  sum.maps++;
  check(name + ': every colony has a spot of its own, one tile', r.own.length === r.n, { own: r.own.length, colonies: r.n });
  check(name + ': all on open ground, off everything, room for a Mine and an Outpost', !r.bad.length, r.bad.slice(0, 4));
  check(name + ': nothing else has moved', !r.dif.length, r.dif);
  check(name + ': the briefing card names the nearest on foot', r.named.every(([a, b]) => b > 1e8 || a <= b + 0.01), r.named);
  // Whose is whose (one each, the least walking in all): on foot, and no foe is as near.
  let near = null, least = Infinity;
  const deal = (q, got, w) => { if (w >= least) return; if (q === r.n) { least = w; near = got.slice(); return; } for (const v of r.own) if (!got.includes(v)) deal(q + 1, [...got, v], w + Math.min(v.w[q], 1e6)); };
  if (r.n === r.own.length) deal(0, [], 0);
  if (near) {
    const foot = near.every((v, q) => v.w[q] < 1e8 && r.own.every((o) => o.w[q] >= v.w[q] * 0.85 || near.some((x, k) => x === o && !r.foes[q][k])));
    check(name + ': each walks to its own on foot, one each', foot, near.map((v) => v.w));
    const d = near.map((v, q) => v.w[q]), foe = near.map((v, q) => Math.min(...v.w.filter((_, k) => r.foes[q][k])));
    check(name + ': 9 steps or more from home, and well nearer to its owner than to anyone', d.every((v) => v >= 8.5) && d.every((v, q) => foe[q] >= v * 1.15), { d, foe });
    if (!r.v12 && !r.fort && !r.caves) check(name + ': as far for one colony as for another', Math.max(...d) - Math.min(...d) <= Math.max(3, Math.max(...d) * 0.12), d);
  }
  // The middle ones.
  const sets = r.mid.length / per;
  const room = m.name === 'The Void Fleet' ? Math.min(want, 1) : want; // (three small rocks between the home stations: room for one set, on any size)
  sum.want += room; sum.sets += Math.min(room, sets);
  if (sets < want) sum.short.push(`${name}: ${r.mid.length} of ${want * per} middle spots`);
  check(name + ': middle spots of two tiles, no more than its sets', r.mid.every((v) => v.k === 2 && v.n === 160) && r.mid.length <= want * per, r.mid.map((v) => v.k));
  if (r.joined && !r.caves) for (const v of r.mid) {
    const w = v.w.map((x, q) => [x, q]).sort((a, b) => a[0] - b[0]), o = w.find((x) => r.foes[w[0][1]][x[1]]), e = o ? o[0] / w[0][0] - 1 : 9;
    if (e <= 0.145) sum.even++; else if (e <= 0.4) sum.to35++; else { sum.more++; sum.lean.push(`${name}: ${(e * 100).toFixed(0)}% further for one side`); }
    check(name + ': a middle spot is in reach on foot of two sides', e < 1.3, v.w);
  }
  for (const v of [...r.own, ...r.mid]) sum.ore[v.ore >= 5 || v.ore === 99 ? 0 : v.ore >= 3 ? 1 : 2]++;
}

/** The Global War: landing sites `v` (WORLD_STARTS, 1 to 6, negative the other way round; 0: the seed's own pair), seed `s`. */
const WORLD = +run('return SHAPE_PRESETS.findIndex((P) => P.world);'), walks = [];
function war(v, s) {
  const opts = { mode: 'versus', shape: WORLD, size: 5, seed: s * 7919 + 3, players: 2, humans: [], rich: 2, rough: 2, difficulty: 'warlord', murmur: ['off', 'quiet', 'active'][s % 3], victory: ['territories', 'territories', 'capture'][s % 3],
    supply: true, movingNight: true, localStorms: true, events: true, nuke: true, mega: true, caves: s % 2 === 1, ...(v ? { landing: v } : {}) };
  const name = `The Global War, ${v ? `landing sites ${v}` : 'the seed\'s own landing sites'}, seed ${opts.seed}`;
  run(`newGame(${JSON.stringify(opts)}); globalThis.OFF = serializeGame(); globalThis.OFF_L = { amt: S.amt.slice(), decor: S.decor.slice(), grow: S.grow.slice() };`);
  check(name + ': none with the switch off', run('return !advOn() && S.res.indexOf(R_TITANIUM) < 0;'));
  const r = JSON.parse(run(`newGame(${JSON.stringify({ ...opts, advanced: true })});
    if (!advOn()) return JSON.stringify({ off: true });
    const L = landers(), A = worldLayout(), at = (t) => A.list[A.terr[t]], home = L.map((q) => tIdx(q.b.x, q.b.y)), D = home.map(footFrom), out = { bad: [], own: [], more: [] };
    const doors = [-2, -1, 0, 1, 2]; out.way = Math.min(...doors.map((k) => D[0][tIdx(L[1].b.x + k, L[1].b.y - 2)]));
    for (const s of tiSpots()) {
      const t = s.ts[0], who = s.ts.some((u) => D[1][u] < D[0][u]) ? 1 : 0, v = { x: s.x, y: s.y, ts: s.ts, n: s.n, w: D.map((d) => Math.min(...s.ts.map((u) => d[u]))) };
      let ore = 99; for (const u of s.ts) ore = Math.min(ore, tileBad(u, who, out.bad));
      v.ore = ore; v.sea = home.map((h) => worldTravel(A, h)[t]); v.abroad = !home.some((h) => at(h).cont === at(t).cont); v.line = L.map((q) => dist(q.b.x, q.b.y, s.x, s.y));
      for (const m of S.terr ? S.terr.m : []) for (const u of s.ts) if (Math.max(Math.abs(m.x - u % S.W), Math.abs(m.y - ((u / S.W) | 0))) <= 2) out.bad.push([s.x, s.y, 'on a mast\\'s ground']);
      if (at(t).ice) out.bad.push([s.x, s.y, 'on the ice']);
      (s.ts.length === 1 ? out.own : out.more).push(v);
    }
    out.ai = L.map((q) => aiTiSpot(q.p, q.b)); const Z = S.zone; S.zone = new Z.constructor(Z.length).fill(1); out.aiAll = L.map((q) => aiTiSpot(q.p, q.b)); S.zone = Z; out.named = L.map((q) => tiNearest(q.b).ts[0]);
    const all = () => JSON.stringify(tiSpots().map((s) => [s.ts, s.n])), a = all(), h = hashState() >>> 0;
    newGame(${JSON.stringify({ ...opts, advanced: true })}); out.same = all() === a && hashState() >>> 0 === h;
    const o = serializeGame(); deserializeGame(o); out.kept = advOn() && all() === a && hashState() >>> 0 === h;
    newGame(${JSON.stringify({ ...opts, advanced: true })}); out.dif = moved();
    return JSON.stringify(out, (k, v) => (v === Infinity ? 1e9 : v));`));
  if (r.off) { check(name + ': Titanium with the switch on', false); return; }
  const near = [0, 1].map((p) => r.own.find((x) => x.w[p] < x.w[1 - p]));
  check(name + ': two spots of one tile, one nearer to each colony', r.own.length === 2 && near.every((x) => x && x.n === 80), r.own);
  if (near.every(Boolean)) {
    const w = near.map((x, p) => x.w[p]), off = Math.max(...w) / Math.min(...w) - 1;
    walks.push({ v, off, w });
    check(name + ': each walks to its own, 20 tiles or more, and it is no crossing of the planet', w.every((d) => d >= 19.9 && d < 50), w);
    check(name + ': the two walks are within 15% of each other', off <= 0.15, w);
    check(name + ': its rival has a third as far again to walk, if it can', near.every((x, p) => x.w[1 - p] >= w[p] * 1.33), near.map((x) => x.w));
    check(name + ': a computer colony takes its own for its own', r.ai.every((t, p) => near[p].ts.includes(t)), r.ai);
    check(name + ': and still does once roads, bridges or ferries join all the land', r.aiAll.every((t, p) => near[p].ts.includes(t)), r.aiAll);
    check(name + ': the briefing names its own', r.named.every((t, p) => near[p].ts.includes(t)), r.named);
  }
  check(name + ': two to four more, two tiles each', r.more.length >= 2 && r.more.length <= 4 && r.more.every((x) => x.ts.length === 2 && x.n === 160), r.more);
  check(name + ': those lie between the homes, or on a continent that is home to neither', r.more.every((x) => x.abroad || (r.way < 1e8 && Math.max(...x.w) <= Math.min(...x.w) * 1.4)), r.more.map((x) => [x.x, x.y, x.w]));
  const far = r.more.filter((x) => x.abroad), lean = far.reduce((n, x) => n + x.sea[0] - x.sea[1], 0) / Math.max(1, far.length);
  check(name + ': the ones over the sea lean to neither side together', Math.abs(lean) <= 5, far.map((x) => x.sea));
  const all = [...r.own, ...r.more], close = Math.min(...all.flatMap((a, i) => all.slice(0, i).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
  check(name + ': well apart, and far from both bases', close >= 12 && all.every((x) => Math.min(...x.line) >= 15), { close, line: all.map((x) => x.line) });
  check(name + ': all on open ground, off everything, room for a Mine and an Outpost', !r.bad.length, r.bad.slice(0, 4));
  check(name + ': nothing else has moved', !r.dif.length, r.dif);
  check(name + ': the same seed has the same, and so has a save', r.same && r.kept, [r.same, r.kept]);
}
const WAR = !RULES && PART === OF && (!WORD || 'the global war, ithaca i'.includes(WORD));
if (WAR) {
  const f0 = fails;
  for (let s = 1; s <= SEEDS; s++) for (const v of [1, 2, 3, 4, 5, 6]) { war(v, s); war(-v, s); }
  for (let s = 1; s <= Math.max(2, SEEDS); s++) war(0, s);
  // (Two planets where the Delta's colony, once a road went over the channel, took the rich spot on Palm Keys for its own, up to Dec 25 2026.)
  for (const s of [12, 17]) if (s > SEEDS) { war(3, s); war(-3, s); }
  // To oneself (Colony): one's own, and as many to go for. And a game from before there was any: no switch in its settings.
  const alone = JSON.parse(run(`newGame({ mode: 'colony', shape: ${WORLD}, size: 5, seed: 12, players: 1, humans: [0], landing: 3, advanced: true }); const L = getE(S.players[0].lander), D = footFrom(tIdx(L.x, L.y)); return JSON.stringify([advOn(), tiSpots().map((s) => s.ts.length).sort(), Math.min(...tiSpots().map((s) => D[s.ts[0]]))]);`));
  check('Ithaca I to oneself (Colony) has them too, one a walk away', alone[0] && alone[1].length >= 4 && alone[1][0] === 1 && alone[2] >= 19.9 && alone[2] < 50, alone);
  const older = JSON.parse(run(`newGame({ mode: 'versus', shape: ${WORLD}, size: 5, seed: 12, players: 2, humans: [0], landing: 3, victory: 'territories' }); for (let k = 0; k < 60; k++) simStep(SIM_STEP); const o = serializeGame(); let ok = true; try { checkSave(JSON.parse(o)); } catch (e) { ok = String(e); } deserializeGame(o); for (let k = 0; k < 60; k++) simStep(SIM_STEP); return JSON.stringify([ok, advOn(), 'advanced' in S.settings, S.res.indexOf(R_TITANIUM)]);`));
  check('a Global War saved without it opens, and has none', older[0] === true && !older[1] && !older[2] && older[3] < 0, older);
  if (fails === f0) console.log(`PASS The Global War: six pairs of landing sites, both ways round, ${SEEDS} seed${SEEDS > 1 ? 's' : ''}`);
  if (walks.length) console.log(`  Walks to one's own: ${Math.min(...walks.flatMap((x) => x.w)).toFixed(1)} to ${Math.max(...walks.flatMap((x) => x.w)).toFixed(1)}, off by ${(walks.reduce((n, x) => n + x.off, 0) / walks.length * 100).toFixed(1)}% on average, ${(Math.max(...walks.map((x) => x.off)) * 100).toFixed(1)}% at most, in ${walks.length} games.`);
}
if (!RULES && TYPES.length) {
  let k = 0;
  for (const m of TYPES) for (const n of m.fits) for (const z of SIZES || [[0, 3], [1, 4], [2, 5]][(m.k + n) % 3]) {
    if (z < m.minSize || (z === 5 && n > 2)) continue;
    if (k++ % OF !== PART - 1) continue;
    const f0 = fails;
    for (let s = 1; s <= SEEDS; s++) map(m, n, z, SIZES ? s : s + k);
    if (fails === f0) console.log(`PASS ${m.name}, ${['Small', 'Medium', 'Large', 'Huge', 'Immense', 'Planetary'][z]}, ${n} players: ${SEEDS} seed${SEEDS > 1 ? 's' : ''}`);
  }
  const mids = sum.even + sum.to35 + sum.more, all = sum.ore[0] + sum.ore[1] + sum.ore[2];
  console.log(`\n${sum.maps} maps. Middle sets: ${sum.sets} of ${sum.want}. Middle spots walked to: ${sum.even} of ${mids} within an eighth of even, ${sum.to35} within two fifths, ${sum.more} beyond.`);
  console.log(`Ore: ${sum.ore[0]} of ${all} spots have none within 5 tiles, ${sum.ore[1]} have some at 3 to 5, ${sum.ore[2]} nearer.`);
  for (const x of [...sum.short, ...sum.lean]) console.log('  ' + x);
  // (Rounded up to whole ones, for a run of a few maps.)
  check('at least 97 of 100 middle sets are there', sum.want - sum.sets <= Math.ceil(sum.want * 0.03), `${sum.sets} of ${sum.want}`);
  check('at least 9 of 10 middle spots within two fifths of even', sum.more <= Math.ceil(mids * 0.1), sum.more);
}

/* ------------------------------------------------------------------ they last, and the digging */

if (!WORD || RULES) {
  run(`newGame({ mode: 'versus', shape: 0, size: 1, seed: 77, players: 2, humans: [0, 1], advanced: true, murmur: 'off', refit: 'full', upgrades: 'full' }); S.time = 2000; S.tick = 60000;
    const L = getE(S.players[0].lander), W = S.W;
    for (const g in GOOD) if (!['titanium', 'plate', 'mparts'].includes(g)) L.stock[g] = (L.stock[g] || 0) + 200;
    globalThis.OWN = tiSpots().filter((s) => s.ts.length === 1).sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y))[0].ts[0];
    globalThis.MID = tiSpots().find((s) => s.ts.length === 2).ts;
    globalThis.land = (t, r, p) => { const i0 = t % S.W, j0 = (t / S.W) | 0; for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) if (inMap(i, j)) S.owner[tIdx(i, j)] = p; };
    land(OWN, 9, 0);`);
  const there = () => run('return S.res[OWN] === R_TITANIUM && S.amt[OWN] === 80;');
  const keep = run('return TI_KEEP;');
  const open = JSON.parse(run(`const x = OWN % S.W, y = (OWN / S.W) | 0; return JSON.stringify(Object.keys(BDEFS).filter((k) => BDEFS[k].cost && canPlace(0, k, x, y, true).ok && !(BDEFS[k].foot > 1)));`));
  check('no building goes on a deposit', !open.length, open);
  check('... nor one of more tiles over it', run(`const x = OWN % S.W, y = (OWN / S.W) | 0, bad = []; for (const k in BDEFS) { const F = BDEFS[k].foot; if (!(F > 1) || !BDEFS[k].cost) continue; for (let b = 0; b < F; b++) for (let a = 0; a < F; a++) if (canPlace(0, k, x - a, y - b, true).ok) bad.push(k); } return bad.join();`) === '');
  const roads = JSON.parse(run(`const x = OWN % S.W, y = (OWN / S.W) | 0; return JSON.stringify(ORDERS.paths(0, { add: [OWN] }));`));
  check('no road: "' + keep + '"', roads.laid === 0 && roads.why === keep && there() && !run('return S.plan[OWN];'), roads);
  const rail = JSON.parse(run('return JSON.stringify(ORDERS.paths(0, { rail: [OWN] }));'));
  check('no track', rail.rails === 0 && rail.railWhy === keep && there() && !run('return (S.railPlan && S.railPlan[OWN]) || (S.clr && S.clr[OWN]);'), rail);
  const clear = JSON.parse(run('return JSON.stringify(ORDERS.paths(0, { clear: [OWN] }));'));
  check('Clear leaves it alone', clear.cleared === 0 && clear.clearWhy === keep && there(), clear);
  check('no pylon stands on it, nor clears it', run('const w = magSpotWhy(0, OWN, 0); magClearSpot(OWN); layRoad.length; return w;').includes('Titanium') && there());
  const tf = JSON.parse(run(`const out = []; for (const k of TF_TOOLS) { const r = tfPlace(0, k, [OWN], 2); if (S.buildings.some((b) => !b.dead && b.tf && tIdx(b.x, b.y) === OWN)) out.push(k); } return JSON.stringify([out, tfWhere(0, OWN)]);`));
  check('no Terraform job', !tf[0].length && tf[1] === keep && there(), tf);
  check('a Leveller leaves its tile standing, and no ridge goes up on it', run(`const b = { x: OWN % S.W + 3, y: (OWN / S.W) | 0, owner: 0 }; S.elev[OWN]++; const c = lvlCuttable(b, OWN); S.elev[OWN]--; return !c && !!t5Blocked(OWN);`) && there());
  // A basin of 30 low tiles with a deposit in it, then without.
  const rsv = JSON.parse(run(`const W = S.W, F = BDEFS.reservoir.foot; let at = null;
    for (let j = 3; j < S.H - 14 && !at; j++) for (let i = 3; i < W - 14 && !at; i++) { let ok = true; for (let b = -1; b <= 9 && ok; b++) for (let a = -1; a <= 9 && ok; a++) { const t = tIdx(i + a, j + b); if (S.bAt[t] || S.res[t] === R_TITANIUM || S.road[t] || postAt(t) || padAt(i + a + 0.5, j + b + 0.5) || uplinkAt(t)) ok = false; } if (ok) at = [i, j]; }
    if (!at) return JSON.stringify(null);
    const [i, j] = at; for (let b = -1; b <= 9; b++) for (let a = -1; a <= 9; a++) { const t = tIdx(i + a, j + b); S.elev[t] = 2; S.terrain[t] = T_GROUND; S.res[t] = 0; S.amt[t] = 0; S.ramp[t] = 0; S.owner[t] = 0; } for (let b = 0; b < 5; b++) for (let a = F; a < F + 6; a++) S.elev[tIdx(i + a, j + b)] = 1;
    const t = tIdx(i + F + 2, j + 2), dry = rsvBasin(0, i, j); S.res[t] = R_TITANIUM; S.amt[t] = 80; const w = rsvBasin(0, i, j); S.res[t] = 0; S.amt[t] = 0;
    return JSON.stringify([dry.why || dry.ts.length, w.why || '']);`));
  check('no Reservoir over one (the same basin without it is fine)', rsv && typeof rsv[0] === 'number' && /Titanium deposit/.test(rsv[1]), rsv);
  check('a flood washes over it', run('sluiceReach({ owner: 0, x: 1, y: 1, fl: { rs: S.time } }, [OWN]); return true;') && there());
  check('the painter has it only with the switch on', run('const a = S.settings.advanced; delete S.settings.advanced; const r = paintTerrain("titanium", [OWN + 1]); S.settings.advanced = a; return r.n === 0;'));

  // The digging. Two Mines on the one deposit; then plenty in store; then a rival's border.
  const mines = JSON.parse(run(`const x = OWN % S.W, y = (OWN / S.W) | 0, at = []; land(OWN, 9, 0);
    for (let j = y - 4; j <= y + 4; j++) for (let i = x - 4; i <= x + 4; i++) if (at.length < 2 && inMap(i, j) && canPlace(0, 'mine', i, j, true).ok && tiReach(i, j).ts.length && !reachableRes(i, j, 4, R_ORE) && !at.some((q) => Math.abs(q[0] - i) + Math.abs(q[1] - j) < 2)) at.push([i, j]);
    globalThis.MINES = at.map(([i, j]) => addBuilding(0, 'mine', i, j, true).id); return JSON.stringify(at);`));
  check('two Mines stand by it, no Ore in reach', mines.length === 2, mines);
  const play = (s, each = '') => run(`const seen = new Set(), L = getE(S.players[0].lander); for (let k = 0; k < ${s} * 30; k++) { simStep(SIM_STEP); land(OWN, 9, globalThis.WHO || 0); ${each} for (const id of MINES) { const b = getE(id); if (b) seen.add((b.status || '') + (b.staff ? '' : ' (nobody)')); } } return [...seen].join(' | ');`);
  let said = play(200, 'for (const id of MINES) { const b = getE(id); if (b && b.stock.titanium >= 6) b.stock.titanium = 0; }');
  check('one Mine digs it', /Gathering Titanium/.test(said) && run('return S.amt[OWN] < 80;'), said);
  check('the other says "Another Mine is digging this Titanium."', /Another Mine is digging this Titanium\./.test(said) && !/No ore|left in reach/i.test(said), said);
  run('const L = getE(S.players[0].lander); bump(L.stock, "titanium", 60);');
  play(60);
  const at0 = run('return S.amt[OWN];'), s2 = play(60), at1 = run('return S.amt[OWN];');
  check('with 40 in store they rest and leave it in the ground', at0 === at1 && /Resting: you have \d+ Titanium/.test(s2 + run('return MINES.map((id) => stallWhy(getE(id))).join();').replace('plenty of', '60')), { at0, at1, s2 });
  run('const L = getE(S.players[0].lander); L.stock.titanium = 0; for (const id of MINES) getE(id).stock.titanium = 0;');
  said = play(150, 'L.stock.titanium = 0;');
  check('below 40 they dig again', run('return S.amt[OWN];') < at1 && /Gathering Titanium/.test(said), said);
  run('globalThis.WHO = 1; for (const id of MINES) getE(id).stock.titanium = 0;'); play(60);
  const b0 = run('return S.amt[OWN];'), s3 = run(`const seen = new Set(); for (let k = 0; k < 1200; k++) { simStep(SIM_STEP); land(OWN, 9, 0); S.owner[OWN] = 1; for (const id of MINES) { const b = getE(id); if (b) seen.add(b.status || ''); } } return [...seen].join(' | ');`);
  check('inside a rival\'s border your Mines stop', b0 === run('return S.amt[OWN];') && /rival's border|left in reach/.test(s3), s3);
  // Ore beside it: Titanium first, Ore while it rests.
  run(`globalThis.WHO = 0; land(OWN, 9, 0); const b = getE(MINES[0]), t = [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]].map(([a, c]) => tIdx(b.x + a, b.y + c)).find((t) => S.terrain[t] === T_GROUND && !S.res[t] && !S.bAt[t] && !S.road[t] && canStep(tIdx(b.x, b.y), t));
    S.res[t] = R_ORE; S.amt[t] = 200; destroyBuilding(getE(MINES[1]), true); MINES = [MINES[0]]; b.stock = {}; bump(getE(S.players[0].lander).stock, 'titanium', 60);`);
  play(60); said = play(60, 'const m = getE(MINES[0]); if (m) m.stock.ore = 0;');
  check('while Titanium rests, the Ore in reach is dug', /Gathering Ore/.test(said) && !/Gathering Titanium/.test(said), said);
  said = play(120, 'L.stock.titanium = 0; const m = getE(MINES[0]); if (m) m.stock.titanium = 0;');
  check('and Titanium first once it is wanted', /Gathering Titanium/.test(said), said);
  // Dug out.
  run('S.amt[OWN] = 1;');
  said = play(90, 'L.stock.titanium = 0; const m = getE(MINES[0]); if (m) m.stock.titanium = 0;');
  check('dug out, it is gone for good', run('return S.res[OWN] === 0 && !tiSpots().some((s) => s.ts.includes(OWN));'), said);
  // A save in the middle of it.
  const same = run(`const o = serializeGame(), h = () => hashState() >>> 0; for (let k = 0; k < 600; k++) simStep(SIM_STEP); const a = h(); deserializeGame(o); for (let k = 0; k < 600; k++) simStep(SIM_STEP); return a === h();`);
  check('saved and loaded, the game goes on the same', same);
}

console.log(fails ? `${fails} FAILED, ${passes} passed` : `ALL PASSED (${passes})`);
process.exit(fails ? 1 : 0);

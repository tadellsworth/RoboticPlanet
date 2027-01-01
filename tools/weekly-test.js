// The Weekly Planet (js/weekly.js) and what the Daily Planet is picked from (js/polish3.js), with the real game code, headless:
//  1. The week: from Monday 00:00 UTC to the next, by its Monday.
//  2. Nothing that has begun changes: the planets of the weeks and days written down here are still the same (PINNED), and are
//     the same with a map type, a biome, a doctrine and a new plan or pool for later added to the game.
//  3. The next weeks (60, or the number given), each: a setup Custom Game offers, started and played for some seconds; the
//     game has what the card says; the starts are sound; there is a way from your base to every rival's; the rivals build.
//     All shown in a table, so odd or repeated ones can be spotted.
//  4. Results: a try, a win and the best time, counted once and for the week the game was started in; not with the rivals
//     turned down or Boosts; what is left of the week, in words; a week's game saved and loaded still knows its week.
// Run: node tools/weekly-test.js [weeks] [seconds of game each] [first Monday]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const WEEKS = +(process.argv[2] || 60), SECS = +(process.argv[3] || 20), FIRST = process.argv[4] || '2026-12-21';
const js = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8');
const store = {};
const ctx = { console, Promise, TextEncoder, TextDecoder, sfx: () => {}, audioUnlock: () => {}, performance: { now: () => 0 }, document: undefined,
  localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } } };
vm.createContext(ctx);
const modules = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'polish3', 'weekly'];
vm.runInContext(modules.map(js).join('\n') + `
;var MP = { on: false }, UI = {}, BOX = null, ASSIST = false;
function scarsPref() { return 'full'; }
function metaAssisted() { return ASSIST; }
function esc(s) { return String(s); }
function $(id) { return id === 'o-meta' ? BOX : null; }
(${inGame})();`, ctx);
const T = ctx.T;
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

/* (runs inside the game's own scope) */
function inGame() {
  const hash = (o) => dailyHash(JSON.stringify(o));
  const DAY = 864e5, later = (w, n) => new Date(Date.parse(w) + n * DAY).toISOString().slice(0, 10);
  /** The areas you can walk ('walk'), walk at low tide ('tide'), or reach with roads over water and through rock ('road'). */
  function areas(kind) {
    const W = S.W, N = W * S.H, z = new Int32Array(N).fill(-1);
    const ok = (t) => kind === 'walk' ? walkable(t) : kind === 'tide' ? walkable(t) || !!(S.tidal && S.tidal[t]) : S.terrain[t] !== T_CHASM || S.road[t] > 0;
    const step = (a, b) => kind === 'walk' ? canStep(a, b) : kind === 'tide' ? (S.tidal && (S.tidal[a] || S.tidal[b]) ? true : canStep(a, b)) : stepPlan(a, b);
    for (let t = 0, n = 0; t < N; t++) {
      if (!ok(t) || z[t] >= 0) continue;
      const q = [t]; z[t] = n;
      for (let h = 0; h < q.length; h++) { const a = q[h], i = a % W; for (const b of [i > 0 ? a - 1 : -1, i < W - 1 ? a + 1 : -1, a - W, a + W]) if (b >= 0 && b < N && z[b] < 0 && ok(b) && step(a, b)) { z[b] = n; q.push(b); } }
      n++;
    }
    return z;
  }
  /** Do Viaducts and Ropeways, from area to area of z, join tiles a and b? */
  function spans(z, a, b) {
    const W = S.W, R = Math.max(VIA_MAX, ROPE_MAX), edge = [], up = new Map();
    const root = (v) => { while (up.has(v)) v = up.get(v); return v; };
    for (let t = 0; t < z.length; t++) if (z[t] >= 0 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => { const x = t % W + i, y = ((t / W) | 0) + j; return inMap(x, y) && z[tIdx(x, y)] !== z[t]; })) edge.push(t);
    const grid = new Map(), cell = (t) => [((t % W) / R) | 0, (((t / W) | 0) / R) | 0];
    for (const t of edge) { const k = cell(t).join(); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(t); }
    for (const t of edge) { const [gi, gj] = cell(t); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const u of grid.get(`${gi + i},${gj + j}`) || []) {
      if (z[u] === z[t] || dist2(t % W, (t / W) | 0, u % W, (u / W) | 0) > R * R) continue;
      const x = root(z[t]), y = root(z[u]); if (x !== y) up.set(x, y);
    } }
    return root(z[a]) === root(z[b]);
  }
  /** Why Custom Game wouldn't offer setup o ([] if it would). */
  function offered(o) {
    const SH = SHAPE_PRESETS[o.shape], bad = [];
    if (!shapeLive(liveShape(o.shape))) bad.push('no such map type');
    if (!playersFit(o.shape, o.players)) bad.push(`${o.players} colonies`);
    if (shapeSize(o.shape, mapSizeForPlayers(o.size, o.players)) !== o.size) bad.push('size');
    if (o.rough + 1 < (SH.minLevels || 1)) bad.push('too flat');
    if (planetBiome(o) && !biomeAllowed(o.biome, o.shape)) bad.push(`biome ${o.biome}`);
    if ((o.movingNight || o.localStorms) && !skiesOffered(o.shape, o.size)) bad.push('skies');
    if (o.victory === 'territories' && noTerrWhy(o.shape)) bad.push('territories');
    if (!DIFFICULTY[o.difficulty] || !VICTORY[o.victory]) bad.push('level or victory');
    if (modList(o.mods, 'versus').length !== o.mods.length) bad.push('modifiers');
    if (new Set(o.styles).size !== 3 || o.styles.some((s) => !PERSONALITIES[s])) bad.push('doctrines');
    return bad;
  }
  globalThis.T = {
    weekOf, weekOk, weeklyLeft, later, hashW: (w) => hash(weeklySetup(w)), hashD: (d) => hash(dailySetup(d)), nice: weeklyNice,
    from: () => WEEKLY_PLANS.map((p) => p.from), weeks: () => WEEKLY_PLANS[WEEKLY_PLANS.length - 1].weeks.length,
    /** Map types a Daily could be on that no pool of it has, by name (for whoever adds one). */
    out: () => { const p = DAILY_POOLS[DAILY_POOLS.length - 1]; return SHAPE_PRESETS.map((s, k) => k).filter((k) => shapeLive(k) && minPlayers(k) <= 3 && !SHAPE_PRESETS[k].teamDefault && !SHAPE_PRESETS[k].twin && !SHAPE_PRESETS[k].noRandom && !p.shapes.includes(k)).map((k) => SHAPE_PRESETS[k].name)
      .concat(BIOME_ORDER.filter((b) => !p.biomes.includes(b)).map((b) => BIOMES[b].name)); },
    /** The game grows: a map type, a biome, a doctrine, and new lists for later. */
    grow() {
      const back = [SHAPE_PRESETS.length, BIOME_ORDER.length, PERSONALITY_ORDER.length, WEEKLY_PLANS.length, DAILY_POOLS.length];
      SHAPE_PRESETS.push({ ...SHAPE_PRESETS[0], name: 'New map' }); BIOME_ORDER.push('newbiome'); PERSONALITY_ORDER.push('newdoc');
      WEEKLY_PLANS.push({ v: 99, from: '2039-01-03', weeks: [{ map: 0, size: 2, n: 2, biomes: ['desert'] }] }); DAILY_POOLS.push({ from: '2039-01-03', shapes: [0], biomes: ['desert'], docs: ['turtle', 'raider', 'rusher'] });
      return () => [SHAPE_PRESETS, BIOME_ORDER, PERSONALITY_ORDER, WEEKLY_PLANS, DAILY_POOLS].forEach((a, i) => { a.length = back[i]; });
    },
    /** Week w, looked at, started and played for `secs` seconds. */
    play(w, secs) {
      const o = weeklySetup(w), r = { w, bad: offered(o), map: weeklyMap(o), size: SIZE_PRESETS[o.size].name, biome: planetBiome(o) ? BIOMES[planetBiome(o)].name : '(its own)', who: weeklyRivals(o), twists: weeklyTwists(o), docs: o.styles.slice(0, o.players - 1), key: '', ways: [] };
      r.key = [r.map, r.who, ...r.twists].join('|'); r.sov = o.difficulty === 'sovereign'; r.n = o.players;
      const t0 = Date.now(); newGame(o); r.gen = Date.now() - t0;
      const P = S.players.filter((p) => !p.absent); // (the Murmur is a side too, an absent one)
      const st = S.settings, is = (what, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) r.bad.push(`${what}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`); };
      is('map', st.shape, liveShape(o.shape)); is('size', st.size, o.size); is('colonies', P.length, o.players); is('level', S.difficulty, o.difficulty); is('victory', S.victory || 'capture', o.victory);
      is('night', !!S.mn, o.movingNight); is('storms', !!S.ls, o.localStorms); is('modifiers', st.mods || [], o.mods); is('territories', !!S.terr, o.victory === 'territories');
      is('allied', S.teams ? S.teams.slice(0, o.players).join() : '', /allied/.test(r.who) ? '0,1,1' : ''); is('yours', P.map((p) => p.ai), P.map((p, k) => k > 0)); if (planetBiome(o)) is('biome', st.biome, o.biome);
      if (o.victory === 'uplinks' && (S.uplinks || []).length < 1) r.bad.push('no Uplinks');
      // The starts, and the way from yours to each rival's.
      const L = P.map((p) => getE(p.lander)), walk = areas('walk'), tide = S.tidal ? areas('tide') : walk, road = areas('road'), at = L.map((l) => tIdx(l.x, l.y));
      const how = (b) => walk[at[0]] === walk[b] ? 'on foot' : tide[at[0]] === tide[b] ? 'at low tide' : road[at[0]] === road[b] ? 'bridges' : spans(walk, at[0], b) ? 'spans' : spans(road, at[0], b) ? 'bridges and spans' : 'by air';
      r.ways = L.slice(1).map((l, k) => how(at[k + 1]));
      const near = { Ore: 0, Crystal: 0, Stone: 0, Fiber: 0 }, kind = { [R_ORE]: 'Ore', [R_CRYSTAL]: 'Crystal', [R_BOULDER]: 'Stone', [R_STALK]: 'Fiber', [R_VEIN]: 'Fiber' };
      for (let t = 0; t < S.res.length; t++) { const k = kind[S.res[t]], x = t % S.W, y = (t / S.W) | 0; if (k && dist2(x, y, L[0].x, L[0].y) <= 24 * 24 && [t, t - 1, t + 1, t - S.W, t + S.W].some((u) => u >= 0 && u < walk.length && walk[u] === walk[at[0]])) near[k]++; }
      r.near = near; if (near.Ore < 4 || near.Crystal < 3) r.bad.push('too little by the base: ' + JSON.stringify(near));
      let spots = 0; for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) if (inMap(L[0].x + i, L[0].y + j) && canPlace(0, 'depot', L[0].x + i, L[0].y + j).ok) spots++;
      r.spots = spots; if (spots < 25) r.bad.push(`room for only ${spots} Depots`);
      const had = S.buildings.length, bots = S.bots.length;
      for (let k = 0; k < secs * 30; k++) simStep(SIM_STEP);
      if (S.winner >= 0 || L.some((l) => l.dead)) r.bad.push('over already');
      r.built = P.slice(1).map((p) => S.buildings.filter((b) => b.owner === p.id && !b.dead && b.id !== p.lander).length);
      r.grew = S.buildings.length > had || S.bots.length > bots || P.slice(1).some((p) => p.stats.built > 0);
      if (r.built.some((n) => !n)) r.bad.push('a rival has put nothing down');
      // Its save loads, and still knows its week.
      S.weekly = w;
      const h = hashState(), t = S.time; deserializeGame(serializeGame()); if (S.weekly !== w || S.time !== t || hashState() !== h) r.bad.push('its save is not the same game, or has lost the week');
      return r;
    },
    /** A game of week w ends: won or not, at time t; what the end screen says, and the week's record. */
    end(w, won, t, { diffLow, assist, mp } = {}) {
      S = { weekly: w, time: t, difficulty: weeklySetup(w).difficulty, diffLow }; ASSIST = !!assist; MP.on = !!mp; UI.lastGame = { s: S };
      let html = ''; BOX = { hidden: true, insertAdjacentHTML: (a, h) => { html += h; } };
      weeklyOver(won); weeklyOver(won); // (twice: playing on past the win, and winning again, counts nothing more)
      return { says: html.replace(/<[^>]*>/g, ''), rec: weeklyRecords()[w] || null };
    },
    badSave(v) { try { checkSave({ ...JSON.parse(serializeGame()), weekly: v }); return false; } catch (e) { return true; } },
  };
}

/* 1. The week. */
const at = (s) => T.weekOf(Date.parse(s));
check('a week is Monday 00:00 UTC to the next', at('2026-12-20T23:59:59.999Z') === '2026-12-14' && at('2026-12-21T00:00:00Z') === '2026-12-21' && at('2026-12-27T23:59:59.999Z') === '2026-12-21' && at('2026-12-28T00:00:00Z') === '2026-12-28' && at('2027-01-01T12:00:00Z') === '2026-12-28' && at('2028-02-29T12:00:00Z') === '2028-02-28');
check('only a Monday is a week', T.weekOk('2026-12-21') && !['2026-12-22', '2026-13-01', '', null, 7, '2026-12-21x', '<b>', {}].some((x) => T.weekOk(x)));
check('every plan starts on a Monday, in order', T.from().every((f, k, a) => T.weekOk(f) && (!k || a[k - 1] < f)), T.from());
const left = (s, short) => T.weeklyLeft('2026-12-21', short, Date.parse(s));
check('what is left, in words', left('2026-12-21T00:00:00Z') === '7 days left' && left('2026-12-23T04:00:00Z') === '4 days left' && left('2026-12-26T12:00:00Z') === '1 day left' && left('2026-12-27T05:30:00Z', true) === '18 h left' && left('2026-12-27T22:30:00Z') === '1 hour left' && left('2026-12-27T23:20:00Z', true) === '40 min left' && left('2026-12-27T23:59:50Z') === '1 minute left' && left('2026-12-28T00:00:00Z') === 'over',
  ['2026-12-21T00:00:00Z', '2026-12-23T04:00:00Z', '2026-12-26T12:00:00Z', '2026-12-27T05:30:00Z', '2026-12-27T22:30:00Z', '2026-12-27T23:20:00Z', '2026-12-27T23:59:50Z'].map((s) => left(s)));

/* 2. Nothing that has begun changes. (Add weeks and days here as they come; never change one that has begun.) */
const PINNED = {
  weeks: { '2026-12-21': 4252876295, '2026-12-28': 1040537786, '2027-01-04': 1295868167, '2027-01-11': 2384639701, '2027-01-18': 2739653319, '2027-02-15': 2734589426, '2027-07-19': 790363655 },
  days: { '2026-12-01': 260107384, '2026-12-22': 1417442751, '2026-12-23': 3199503373, '2026-12-24': 1961637831, '2026-12-25': 669728238, '2026-12-31': 3950415938,
    '2027-01-01': 1489495441, '2027-02-28': 2140901301, '2027-07-04': 2242269453, '2027-12-24': 951649036 },
};
const pins = () => [...Object.entries(PINNED.weeks).filter(([w, h]) => T.hashW(w) !== h), ...Object.entries(PINNED.days).filter(([d, h]) => T.hashD(d) !== h)].map(([k]) => k);
check(`the ${Object.keys(PINNED.weeks).length} weeks and ${Object.keys(PINNED.days).length} days written down are the planets they were`, !pins().length, pins());
const mon = (k) => T.later(FIRST, 7 * k), before = [];
for (let k = 0; k < 200; k++) before.push(T.hashW(mon(k)), T.hashD(T.later(FIRST, k)));
const undo = T.grow(), moved = [];
for (let k = 0; k < 200; k++) if (T.hashW(mon(k)) !== before[2 * k] || T.hashD(T.later(FIRST, k)) !== before[2 * k + 1]) moved.push(k);
undo();
check('a new map type, biome, doctrine, plan and pool change none of the next 200 weeks and days', !moved.length, moved);
if (T.out().length) console.log(`note: in the game, but not in what the Daily Planet is picked from (DAILY_POOLS): ${T.out().join(', ')}`);

/* 3. The next weeks. */
const rows = [], pad = (s, n) => String(s).slice(0, n).padEnd(n);
console.log(`\n${pad('week', 11)}${pad('map', 21)}${pad('size', 8)}${pad('biome', 16)}${pad('against you', 23)}${pad('twists', 38)}${pad('doctrines', 25)}${pad('way there', 24)}${pad('Ore/Cry/Stone/Fib', 18)}${pad('room', 5)}built`);
for (let k = 0; k < WEEKS; k++) {
  let r;
  try { r = T.play(mon(k), SECS); } catch (e) { r = { w: mon(k), bad: ['stopped: ' + e.stack.split('\n').slice(0, 3).join(' | ')], twists: [], docs: [], ways: [], near: {}, built: [] }; }
  rows.push(r);
  console.log(pad(r.w, 11) + pad(r.map, 21) + pad(r.size, 8) + pad(r.biome, 16) + pad(r.who, 23) + pad(r.twists.join(', '), 38) + pad(r.docs.join(' '), 25) + pad([...new Set(r.ways)].join(', '), 24) + pad(Object.values(r.near).join('/'), 18) + pad(r.spots, 5) + r.built.join('/') + (r.bad.length ? '   <<< ' + r.bad.join('; ') : ''));
}
console.log('');
check(`${WEEKS} weeks: each a setup Custom Game offers, started, sound, its rivals building`, rows.every((r) => !r.bad.length), rows.filter((r) => r.bad.length).map((r) => r.w));
const AIR = ['The Void Fleet']; // (its two sides are joined by nothing but flight, by design: every colony there has the means)
check('a way over the ground (or its bridges) to every rival, on every map but those built for flight', rows.every((r) => !r.ways.includes('by air') || AIR.includes(r.map)), rows.filter((r) => r.ways.includes('by air')).map((r) => `${r.w} ${r.map}`));
const N = T.weeks(), first = rows.slice(0, N);
check('no two weeks of a round are the same planet', new Set(first.map((r) => r.key)).size === first.length, first.map((r) => r.key).filter((x, k, a) => a.indexOf(x) !== k));
check('never the same map type two weeks running', rows.every((r, k) => !k || r.map !== rows[k - 1].map));
const sov = rows.map((r, k) => (r.sov ? k : -1)).filter((k) => k >= 0);
check('Sovereign now and then: not the first week, never within six weeks of another, always named with its bonuses', sov[0] !== 0 && sov.every((k, i) => !i || k - sov[i - 1] > 6) && rows.every((r) => !r.sov || /^Sovereign \(\+bonuses\)$/.test(r.who)), sov.map((k) => rows[k].w));
check('one or two twists each: more rivals, a level above Warlord, or those named', rows.every((r) => { const n = r.twists.length + (r.n > 2) + (r.sov ? 1 : 0); return n >= 1 && n <= 2; }), rows.filter((r) => { const n = (r.twists || []).length + (r.n > 2) + (r.sov ? 1 : 0); return n < 1 || n > 2; }).map((r) => `${r.w} ${r.key}`));

/* 4. Results. */
const now = T.weekOf(), old = T.later(now, -7);
check("a broken save's week is refused", T.badSave('<b>') && T.badSave(5) && !T.badSave(now) && !T.badSave(undefined));
let e = T.end(now, false, 900);
check('a loss is a try, counted once', e.rec.tries === 1 && e.rec.best === null && /lost \(1 try\)\. Rematch plays it again\. .* left\.$/.test(e.says), e);
e = T.end(now, true, 3000.7); check('the first win is the best time', e.rec.tries === 2 && e.rec.wins === 1 && e.rec.best === 3000 && /won in 50:00: your time this week/.test(e.says), e);
e = T.end(now, true, 3600); check('a slower win leaves it', e.rec.best === 3000 && e.rec.wins === 2 && /won in 60:00; your best is 50:00/.test(e.says), e);
e = T.end(now, true, 2400); check('a faster one beats it', e.rec.best === 2400 && e.rec.tries === 4 && /a new best, 40:00 \(was 50:00\)/.test(e.says), e);
e = T.end(now, true, 60, { diffLow: 'normal' }); check('rivals turned down: said, not counted', e.rec.tries === 4 && e.rec.best === 2400 && /set to the lower level Colonist, so this game isn't counted/.test(e.says), e);
e = T.end(now, true, 60, { assist: true }); check('Boosts: said, not counted', e.rec.tries === 4 && /isn't counted/.test(e.says), e);
e = T.end(now, true, 60, { mp: true }); check('nothing in multiplayer', e.rec.tries === 4 && !e.says, e);
e = T.end(old, true, 5000); check("last week's game, won this week, counts for last week", e.rec.best === 5000 && e.says.includes(`Weekly Planet of ${T.nice(old)} won`) && !/left/.test(e.says) && JSON.parse(store['terrafall.weekly'])[now].best === 2400, e);

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exitCode = fails ? 1 : 0;

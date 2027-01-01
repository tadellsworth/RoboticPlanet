#!/usr/bin/env node
// Headless checks of cave hubs (js/hubs.js): caves linked by rail with one order, on generated maps with the real game code.
//  1. A cave linked to the surface from nothing: the plan and its price, the order, the first train, Ore dug down there arriving above.
//  2. That cave linked to another, underground all the way: the second cave's Ore arrives at the first and goes on up. Bombs don't reach the tunnel between.
//  3. What each refusal says, and the button with it.
//  4. Calling off: at the start, in the middle of the dig and once stations are up; what was paid comes back, a shaft not through yet is gone, the rest of what stands stays.
//  5. Things lost on the way: the Tunneler, a portal on the surface, a portal down in the cave; and goods running out.
//  6. Through a natural opening: track down it, whose it is, a train through it, and cut when the track at the hole is shot.
//  7. Supply lines through caves (Territories): on, cut by a lost portal and by a cave-in, mended; a natural opening counts only by its rule.
//  8. Saves in the middle of a link go on to the same hash; a bad one is refused.
//  9. Two devices in step, one of them reloading.
// 10. A recording played back.
// 11. A game without caves: the same hash with js/hubs.js loaded or not (and as an older copy of js/: HUBS_BASE=<its folder>).
// 12. Looking only (a plan on one device's screen, no order): the game goes on the same as on a device that didn't look, enemy guns and warbots about.
// 13. One Freight Train to a line: wherever it is just then (down a tunnel, at a station), no plan asks for another.
// 14. A rival in the cave: the plan says so, and a link whose far cave it takes waits with that as the reason; Stop on the Tunneler calls its link off.
// Run: node tools/cave-hubs-test.js [sections, all without]      (the lot takes a few minutes: 1 2, 3 4 5, 6 7, 8 9, 10 11, 12 13 14 split it)
// HUBS_JS=<a folder>: the game's code from there instead of js/ (an older copy, to see a check fail on it).
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

const CORE = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories', 'skies', 'caves'];
const load = (files, dir = process.env.HUBS_JS || path.join(__dirname, '..', 'js')) => new vm.Script(files.map((f) => fs.readFileSync(path.join(dir, f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const script = load([...CORE, 'hubs', 'deep']);
const mk = (s = script) => { const c = { console, sfx: () => {}, performance, TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream }; vm.createContext(c); s.runInContext(c); return c; };
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${NEW} ${code} })())`, c));
const only = process.argv.slice(2).map(Number).filter((n) => n > 0), want = (n) => !only.length || only.includes(n);
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

const NEW = `
  const mkGame = (caves, more) => newGame({ shape: 0, seed: 11, size: 2, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', caves, ...more });
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const quiet = () => { for (const P of S.players) P.aiT = 1e9; };
  const said = (p, re) => S.msgs.some((m) => re.test(m.text || ''));
  const XY = (t) => [t % S.W, (t / S.W) | 0];
  const L = () => getE(S.players[0].lander);
  const mid = (C) => (C.y + S.ug.k) * S.W + C.x;
  const near = () => tIdx(L().x + 3, L().y + 3);
  // A colony with what a link takes: goods, a Tunneler, Workers; its cave (and another) surveyed to the outline.
  const start = (know, goods) => {
    mkGame(true); quiet();
    Object.assign(L().stock, goods || { fuel: 300, cement: 700, alloy: 400, chip: 80, fiber: 200, stone: 60 });
    addBot(0, 'tunneler', L().x + 1, L().y + 2); for (let k = 0; k < 8; k++) addBot(0, 'worker', L().x + 1, L().y + 2);
    for (const c of know || []) S.ug.c[c - 1].kn[0] = 2;
  };
  const link = (a, b, secs = 900) => { const r = applyOrder(0, 'hubLink', [a, b]); return r.why ? { why: r.why } : { why: '', id: r.id, done: step(secs, () => !S.hubs), t: Math.round(S.time) }; };
  const stations = () => S.buildings.filter((b) => !b.dead && b.type === 'station' && b.owner === 0);
  const inCave = (c) => stations().find((b) => b.y >= S.H && ugCaveAt(tIdx(b.x, b.y)) === c);
  // A mine as near the station as one fits, joined to it by road where it isn't right beside it.
  const mineBy = (st, c) => {
    const at = ugTiles(c).map(XY).filter(([x, y]) => canPlace(0, 'mine', x, y).ok).sort((a, b) => dist2(a[0], a[1], st.x, st.y) - dist2(b[0], b[1], st.x, st.y) || tIdx(...a) - tIdx(...b))[0];
    if (!at) return null;
    applyOrder(0, 'place', ['mine', ...at]);
    const b = getE(S.bAt[tIdx(...at)]);
    return { b, d: Math.max(Math.abs(b.x - st.x), Math.abs(b.y - st.y)), road: applyOrder(0, 'layRoad', [b.id]) };
  };
`;
const FIRST = 3, SECOND = 5; // (seed 11's caves 3 and 5: near the base, both sealed)

/* ---- 1 and 2 */
if (want(1) || want(2)) {
  const c = mk();
  const a = run(c, `
    start([${FIRST}]);
    const C = S.ug.c[${FIRST - 1}], h0 = hashState(), s0 = serializeGame(), P = hubPlan(0, near(), mid(C)), same = hashState() === h0 && serializeGame() === s0;
    const all = (g) => S.buildings.filter((b) => !b.dead && b.owner === 0).reduce((n, b) => n + (b.stock[g] || 0), 0) + S.bots.filter((u) => !u.dead && u.owner === 0).reduce((n, u) => n + ((u.cargo && u.cargo[g]) || (u.carry && u.carry.g === g && u.carry.n) || 0), 0);
    const g0 = {}, g1 = {}; for (const g in P.cost) g0[g] = all(g);
    const r = link(near(), mid(C));
    for (const g in P.cost) g1[g] = g0[g] - all(g);
    const st = stations(), below = inCave(C), up = st.find((b) => b.y < S.H), T = S.tunnels[S.tunnels.length - 1];
    const stood = P.stations.every((t) => S.bAt[t] && getE(S.bAt[t]).type === 'station'), laid = P.track.every((t) => S.rail[t] > 0);
    const m = mineBy(below, C), t1 = S.time, ore = step(400, () => (up.stock.ore || 0) >= 2), dt = Math.round(S.time - t1);
    globalThis.G1 = serializeGame();
    return { same, P, r, g1, stood, laid, track: P.track.length, rail: tunRail(T), len: T.p.length, m: m && [m.d, m.road], ore, dt, home: below.home === up.id, said: said(0, /linked to the surface by rail/), hubs: S.hubs, big: S.hubN };
  `);
  const P = a.P;
  if (want(1)) {
    check('the plan of a link between the surface and a cave: tunnel, two stations, track, train and price', !P.why && P.via === 'bore' && P.bore.length >= 3 && P.stations.length === 2 && P.track.length > 0 && P.train === 1 && P.cost.fuel === P.bore.length - 1 && P.cost.cement > 12 && P.cost.chip === 5 && !P.miss.length && P.secs > 60, P);
    check('looking at it changes nothing in the game', a.same);
    check(`one order later it stands: stations, track, a lined tunnel and a train (${a.r.t} s; the plan said ${P.secs})`, !a.r.why && a.r.done && a.stood && a.laid && a.rail && a.said && a.hubs === null, a);
    check('what it took is what the plan said', Object.keys(P.cost).every((g) => Math.abs(a.g1[g] - P.cost[g]) <= Math.max(3, P.cost[g] * 0.12)), { said: P.cost, took: a.g1 });
    check(`Ore dug in the cave arrives above by train (${a.dt} s after its mine was ordered)`, a.ore && a.home, a);
  }
  if (want(2)) {
    const b = run(c, `
      deserializeGame(G1); quiet();
      const C = S.ug.c[${FIRST - 1}], D = S.ug.c[${SECOND - 1}], st = inCave(C), up = stations().find((q) => q.y < S.H);
      D.kn[0] = 1;
      const rough = hubPlan(0, tIdx(st.x, st.y), mid(D)); D.kn[0] = 2;
      const P = hubPlan(0, tIdx(st.x, st.y), mid(D));
      const r = link(tIdx(st.x, st.y), mid(D)), st2 = inCave(D), T = S.tunnels[S.tunnels.length - 1];
      if (!st2) return { P, r };
      const on = railLinked(st, st2) && railLinked(st2, up), m = mineBy(st2, D);
      // (cave 1's own mine stops, so what comes is the second cave's)
      for (const q of S.buildings) if (q.type === 'mine' && ugCaveAt(tIdx(q.x, q.y)) === C) q.off = true;
      const n0 = goodTotal(0, 'ore'), e0 = up.stock.ore || 0; let left = 0;
      const ore = step(600, () => { left = Math.max(left, st2.stock.ore || 0); return left > 0 && (up.stock.ore || 0) > e0 + 1; });
      const f = ugFold(T.p[1]), cv = () => (T.cv || []).length;
      tunBlast((f % S.W) + 0.5, ((f / S.W) | 0) + 0.5, 1, 'missile'); const sky = cv();
      const cc = tunUnderTile(f, 1).length;
      return { why: rough.why, about: rough.about, roughCost: rough.cost, P, r, deep: tunDeep(T), on, home: st2.home === up.id, m: m && [m.d, m.road], ore, left, sky, cc, carried: [st.stock.ore || 0, st2.stock.ore || 0, up.stock.ore] };
    `);
    check('a cave only surveyed can be linked to: the plan says its price is a guess', !b.why && b.about === 1 && b.roughCost.fuel > 0, b);
    check('two caves linked under the map: the tunnel runs from cave to cave', !b.r.why && b.r.done && b.P.from.id > 0 && b.P.stations.length === 1 && b.P.train === 0 && b.deep && b.on, b);
    check('the second cave\'s Ore comes up to the surface through the first, by train', b.ore && b.home, b);
    check('no Missile or bomb reaches a tunnel from cave to cave; a Cave in still does', b.sky === 0 && b.cc > 0, b);
  }
}

/* ---- 3. Refusals */
if (want(3)) {
  const r = run(mk(), `
    start([${FIRST}]);
    const C = S.ug.c[${FIRST - 1}], D = S.ug.c[${SECOND - 1}], W = S.W, o = {}, say = (a, b) => { const q = applyOrder(0, 'hubLink', [a, b]); return [q.why, q.fix && (q.fix.type || q.fix.to), q.id]; };
    const foe = getE(S.players[1].lander), n0 = near();
    o.out = say(n0, W * mapRows() + 5);
    o.rock = say(n0, mid(D));
    o.rival = say(n0, tIdx(foe.x + 1, foe.y));
    o.land = say(n0, (() => { for (let t = 0; t < W * S.H; t++) if (S.owner[t] < 0 && S.terrain[t] === T_GROUND) return t; })());
    o.from = say(mid(C), n0);
    o.up = say(n0, tIdx(L().x - 3, L().y + 3));
    const u = S.bots.find((v) => v.type === 'tunneler' && v.owner === 0);
    u.dead = true; S.bots = S.bots.filter((v) => v !== u);
    o.none = say(n0, mid(C)); o.priced = hubPlan(0, n0, mid(C)).cost;
    preBuild(0, 'foundry', L().x + 4, L().y - 4, {}); o.shop = say(n0, mid(C));
    const v = addBot(0, 'tunneler', L().x + 1, L().y + 2);
    for (const g in L().stock) L().stock[g] = 0; L().stock.fuel = 3;
    o.poor = hubPlan(0, n0, mid(C)).miss.map((m) => m.k + ': ' + m.text); o.poorWhy = hubPlan(0, n0, mid(C)).why;
    Object.assign(L().stock, { fuel: 300, cement: 700, alloy: 400, chip: 80 });
    o.ok = say(n0, mid(C)); o.twice = say(n0, mid(C)); o.busy = hubPlan(0, n0, mid(C) + 1).why;
    S.ug.c[0].kn[0] = 2; o.miss = hubPlan(0, n0, mid(S.ug.c[0])).miss.map((m) => m.k);
    const done = step(900, () => !S.hubs); o.done = done; o.again = say(n0, mid(C)); o.same = say(tIdx(inCave(C).x, inCave(C).y), mid(C) + 2 * W);
    o.bad = [applyOrder(0, 'hubLink', [5, 5]).why, applyOrder(0, 'hubOff', [99]).why]; o.odd = [applyOrder(0, 'hubLink', ['x', null]), applyOrder(0, 'hubLink', [])].filter(Boolean).length; // (ORDER_ARGS)
    mkGame(false); o.flat = applyOrder(0, 'hubLink', [near(), 5]).why;
    return o;
  `);
  console.log('  ' + JSON.stringify(r));
  check('outside the map, solid rock, a rival\'s land, nobody\'s land: each says so', /Outside/.test(r.out[0]) && /solid rock/.test(r.rock[0]) && /Survey/.test(r.rock[0]) && r.rock[1] === 'bot' && /Another colony/.test(r.rival[0]) && /land you hold/.test(r.land[0]), r);
  check('it starts from what you hold, and both ends on the surface are for Paths', /Start from|hold nothing/.test(r.from[0]) && /both ends are on the surface/i.test(r.up[0]), r);
  check('no Tunneler: it says so, with the button to build one, and still names the price', /no Tunneler/.test(r.none[0]) && r.none[1] === 'foundry' && r.shop[1] === 'bld' && r.priced.cement > 0, r);
  check('short of goods: it says of what, and may be ordered all the same', !r.poorWhy && r.poor.length === 1 && /^goods: Short of .*Cement/.test(r.poor[0]), r.poor);
  check('the same link twice, or once it stands: it says so; a busy Tunneler is only a wait', !r.ok[0] && r.ok[2] > 0 && /already/.test(r.twice[0]) && r.miss.includes('busy') && r.done && /linked by rail already/.test(r.again[0]) && /same cave/.test(r.same[0]), r);
  check('nonsense orders and a map without caves: a plain no', r.bad.every((w) => w && typeof w === 'string') && !r.odd && /no caves/.test(r.flat), r);
}

/* ---- 4. Calling off */
if (want(4)) {
  const c = mk();
  const r = run(c, `
    start([${FIRST}]);
    const C = S.ug.c[${FIRST - 1}], n0 = near(), sum = () => ['fuel', 'cement', 'alloy', 'chip'].map((g) => Math.round(goodTotal(0, g))), o = {};
    const g0 = sum(), q = applyOrder(0, 'hubLink', [n0, mid(C)]); step(3);
    o.first = applyOrder(0, 'hubOff', [q.id]).why; step(20);
    const u = S.bots.find((v) => v.type === 'tunneler' && v.owner === 0);
    o.early = [S.hubs, (S.tunnels || []).length, u.task && u.task.type === 'bore', stations().length, S.railPlan && S.railPlan.some((v) => v), sum(), g0];
    const q2 = applyOrder(0, 'hubLink', [n0, mid(C)]);
    step(400, () => S.tunnels && S.tunnels.length && S.tunnels[0].d >= 3 && !S.tunnels[0].op);
    let T = S.tunnels[0]; o.dug = [T.d, T.op, T.p.length]; o.id = q2.id;
    o.mid = applyOrder(0, 'hubOff', [q2.id]).why; step(30);
    const own = S.tunnels.filter((v) => !v.nat); o.stays = [own.length, own[0] === T, T.op, T.st, tunOpen(T), T.p.length]; o.all = S.tunnels.map((v) => [v.id, v.nat, v.o, v.p]);
    o.after = [S.hubs, u.tnF || 0, u.dead, S.tunnels.length, !!tunPortal(T.a), stations().filter((b) => !b.built).length, S.railPlan && S.railPlan.some((v) => v)];
    const P = hubPlan(0, n0, mid(C)); o.goon = [P.why, P.via, P.bore.length > 2];
    const r3 = applyOrder(0, 'hubLink', [n0, mid(C)]); step(900, () => (T = S.tunnels[0]) && T.op && stations().length && stations().every((b) => b.built) && stations().length === 2);
    o.late = [applyOrder(0, 'hubOff', [r3.id]).why, S.hubs, T.op, stations().length, said(0, /called off/)];
    const r4 = link(n0, mid(C)); o.end = [r4.why, r4.done];
    return o;
  `);
  check('called off at once: nothing is left of it and nothing was spent', r.first === '' && r.early[0] === null && !r.early[1] && !r.early[2] && !r.early[3] && !r.early[4] && r.early[5].every((v, k) => Math.abs(v - r.early[6][k]) <= 2), r);
  check('called off part way through the dig: the Tunneler comes up, sites and plans go, what is dug stays open as a dead end with its portal', r.mid === '' && r.after[0] === null && !r.after[1] && !r.after[2] && r.stays[0] === 1 && r.stays[1] && r.stays[2] === 1 && r.stays[3] === 1 && r.stays[4] && r.stays[5] === r.dug[0] && r.after[4] && !r.after[5] && !r.after[6], r);
  check('ordered again, it digs anew to the end', r.goon[0] === '' && r.goon[1] === 'bore' && r.goon[2] && r.late[0] === '' && r.late[2] && r.late[3] === 2 && r.late[4] && r.end[1], r);
}

/* ---- 5. Things lost on the way */
if (want(5)) {
  const r = run(mk(), `
    const o = {};
    start([${FIRST}]);
    const C = S.ug.c[${FIRST - 1}], n0 = near();
    applyOrder(0, 'hubLink', [n0, mid(C)]);
    step(400, () => S.tunnels && S.tunnels.length && S.tunnels[0].d >= 3 && !S.tunnels[0].op);
    const T = S.tunnels[0], u = S.bots.find((v) => v.type === 'tunneler' && v.owner === 0);
    const d0 = T.d; killBot(u); step(15); const H = hubsOf(0)[0];
    o.lost = [d0, H && H.wait, H && H.fix && H.fix.type, said(0, /Your rail link waits: you have no Tunneler/)];
    addBot(0, 'tunneler', L().x + 1, L().y + 2);
    o.took = step(400, () => T.op); o.told = hubsOf(0).map((h) => h.wait);
    // The portal up here goes, then its floor caves in down by the cave (there is no portal there).
    step(4); destroyBuilding(tunPortal(T.a), 1); step(2); const n1 = !!tunPortal(T.a);
    o.top = [n1, step(300, () => tunOpen(T))];
    const lay = T.rl; tunCaveIn(T, T.p.length - 2, 0, 'a Cave in'); step(2); const n2 = tunOpen(T); let how = '';
    o.low = [n2, step(500, () => { const h = hubsOf(0)[0]; if (h) how = h.text; return tunOpen(T); }), how, lay];
    // Out of goods for a while.
    const keep = Object.assign({}, L().stock); for (const g in L().stock) L().stock[g] = 0; L().stock.fuel = 40;
    step(60); const h2 = hubsOf(0)[0]; o.dry = h2 ? [h2.wait, h2.text] : null;
    Object.assign(L().stock, keep, { cement: 300, alloy: 200, chip: 40 });
    o.end = step(900, () => !S.hubs); o.on = inCave(C) && railLinked(inCave(C), stations().find((b) => b.y < S.H));
    // Broken once it runs: the same order mends it.
    destroyBuilding(tunPortal(T.a), 1); step(5); const P = hubPlan(0, n0, mid(C)); o.fix = [P.why, P.via, P.mend.length, P.stations.length, P.track.length, P.parts.map((q) => q.what)];
    const f = link(n0, mid(C)); o.mended = [f.why, f.done, tunOpen(T)];
    return o;
  `);
  console.log('  ' + JSON.stringify(r));
  check('its Tunneler lost: the link waits and says so; a new one goes on with the same bore', r.lost[1] && /no Tunneler/.test(r.lost[1]) && r.lost[2] === 'foundry' && r.lost[3] && r.took, r);
  check('a portal lost up here, then a cave-in down by the cave: the portal is put up again, the tunnel dug out', r.top[0] === false && r.top[1] && r.low[0] === false && r.low[1], r);
  check('out of goods: it says of what, and finishes when they come in', r.dry && /short of/.test(r.dry[0]) && r.end && r.on, r);
  check('a finished link that is broken: the plan is the repair alone, and the same order mends it', r.fix[0] === '' && r.fix[1] === 'tunnel' && r.fix[2] === 1 && r.fix[3] === 0 && r.fix[4] === 0 && r.mended[1] && r.mended[2], r);
}

/* ---- 6. Through a natural opening */
if (want(6)) {
  const r = run(mk(), `
    const o = {};
    mkGame(true, { size: 4, seed: 3 }); quiet();
    Object.assign(L().stock, { fuel: 300, cement: 700, alloy: 400, chip: 80, fiber: 200, stone: 60 }); for (let k = 0; k < 8; k++) addBot(0, 'worker', L().x + 1, L().y + 2);
    const T = S.tunnels.filter((q) => q.nat).sort((a, b) => dist2(...XY(a.p[0]), L().x, L().y) - dist2(...XY(b.p[0]), L().x, L().y))[0], [a, b] = T.p, C = ugCaveAt(b), n0 = near();
    o.before = [natRail(T), tunRail(T)];
    const P = hubPlan(0, n0, b); o.plan = [P.why, P.via, P.tun === T.id, P.bore.length, P.cost.fuel || 0, P.ends[0] === a, P.ends[1] === b, P.track.includes(a) && P.track.includes(b), P.miss.length]; // (no Tunneler, and none asked for)
    const r1 = link(n0, b, 600); o.link = r1; o.after = [natRail(T), natRail(T) === 0 && wayOwner(a) === 0 && wayOwner(b) === 0];
    const below = inCave(C), up = stations().find((q) => q.y < S.H), m = mineBy(below, C);
    // The train goes down the hole and back: seen on both sides of it, never on the ground between.
    let hole = 0, deep = 0; const seen = () => { const u = S.bots.find((v) => !v.dead && v.type === 'freight' && v.owner === 0); if (u && !u.inside) { if (ugRow(u.y)) deep++; else hole++; } };
    o.ore = step(500, () => { seen(); return (up.stock.ore || 0) >= 2; }); o.seen = [hole > 0, deep > 0];
    globalThis.G6 = serializeGame();
    // Shot at the hole: foes stand by it, and the next train through is hit.
    const u = S.bots.find((v) => v.type === 'freight' && v.owner === 0), h0 = u.hp;
    for (let k = 0; k < 6; k++) { const w = addBot(1, 'warbot', (a % S.W) + 1 + (k % 3), ((a / S.W) | 0) + (k > 2 ? 1 : 0)); w.task = { type: 'stand', i: Math.floor(w.x), j: Math.floor(w.y) }; }
    let hit = null; step(500, () => { if (u.dead || u.hp < h0) { hit = [Math.round(ugD(u.x, u.y, a % S.W, (a / S.W) | 0)), !!u.under]; return true; } return false; }); o.hit = hit;
    // Its track at the hole torn up: the line is cut there, and linking the two again lays just that.
    deserializeGame(G6); quiet(); const T2 = S.tunnels.find((q) => q.id === T.id), s1 = stations().find((q) => q.y < S.H), s2 = stations().find((q) => q.y >= S.H);
    S.rail[a] = 0; S.railVer = (S.railVer || 0) + 1; o.cut = [natRail(T2), railLinked(s1, s2)];
    const Q = hubPlan(0, tIdx(s1.x, s1.y), tIdx(s2.x, s2.y)); o.mend = [Q.why, Q.via, Q.track.length, Q.stations.length, Q.parts.map((q) => q.what)];
    // Another colony's track on one of its ends: not a line of mine.
    S.rail[a] = 1; const w0 = natRail(T2); S.wayBy = S.wayBy || null; o.whose = w0;
    // A rival that knows the cave goes for the track and the station in it.
    s2.garrison = s2.garrison || []; const kn0 = aiCaveSpots(1, []).length; ugCaveAt(b).kn[1] = 3; const sp = aiCaveSpots(1, []);
    o.raid = [kn0, sp.some((q) => S.rail[q.t] > 0), sp.some((q) => Math.max(Math.abs((q.t % S.W) - s2.x), Math.abs(((q.t / S.W) | 0) - s2.y)) <= 1)];
    return o;
  `);
  console.log('  ' + JSON.stringify(r));
  check('a cave with a natural opening: the plan runs the track down it, and takes no Tunneler and no Fuel', r.plan[0] === '' && r.plan[1] === 'opening' && r.plan[2] && !r.plan[3] && !r.plan[4] && r.plan[5] && r.plan[6] && r.plan[7] && !r.plan[8], r.plan);
  check('one order lays it; the track in the opening is mine by the track at its two ends', r.before[0] === -1 && !r.before[1] && r.link.done && r.after[1], r);
  check('the cave\'s Ore comes up through it by train', r.ore && r.seen[0] && r.seen[1], r);
  check('a train there is shot at by the hole, as at any tunnel end', r.hit && r.hit[0] <= 12 && !r.hit[1], r.hit);
  check('track gone at the hole cuts the line; the same link again lays only what is missing', r.cut[0] === -1 && !r.cut[1] && r.mend[0] === '' && r.mend[1] === 'opening' && r.mend[2] === 1 && r.mend[3] === 0, r);
  check('a rival that knows the cave goes for its track and its station; one that doesn\'t, for neither', r.raid[0] === 0 && r.raid[1] && r.raid[2], r.raid);
}

/* ---- 7. Supply lines through caves */
if (want(7)) {
  const FIELD = `
    const field = (more) => { newGame({ shape: 0, seed: 11, size: 2, rough: 1, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, upgrades: 'off', victory: 'territories', supply: true, caves: true, ...more }); for (const u of S.bots) u.dead = true; S.bots = []; for (const b of S.buildings) b.garrison = []; };
    const only = (l) => { for (const m of S.terr.m) if (m.h < 0) { m.o = -1; supNew(m); } for (const i of l) S.terr.m[i].o = 0; };
    // A tunnel of p's from tile a to tile b, open, as a Tunneler would leave it.
    const dig = (p, a, b) => { const r = hubRun(a, b); if (!r) return null; S.tunnels = S.tunnels || []; S.tunN = (S.tunN || 0) + 1; const T = { id: S.tunN, o: p, p: r.list, d: r.list.length, acc: 0, fu: 0, a: 0, b: 0, op: 1, rd: 0, rl: 0, cv: null, u: 0, sp: 0, h: {} }; S.tunnels.push(T); for (const k of [0, 1]) door(T, k); return T; };
    const door = (T, k) => { const t = T.p[k ? T.p.length - 1 : 0], e = addBuilding(T.o, 'portal', t % S.W, (t / S.W) | 0, true); e.tun = T.id; e.end = k; if (k) T.b = e.id; else T.a = e.id; tunChanged(); return e; };
    const spot = (i, C) => { const map = ttyMap(); let best = -1, bd = Infinity; for (let t = 0; t < S.W * S.H; t++) if (map[t] === i && !tunEndWhy(t) && !S.bAt[t]) { const d = dist2(t % S.W, (t / S.W) | 0, C.x, C.y); if (d < bd) { bd = d; best = t; } } return best; };
    const floor = (C, n) => ugTiles(C).filter((t) => !tunEndWhy(t) && !S.bAt[t] && !S.res[t])[n];
  `;
  const r = run(mk(), FIELD + `
    const o = {}; field(); const M = S.terr.m, n = M.length, home = M.findIndex((m) => m.h === 0), Lb = supLand();
    // A territory with no border on home's, both held, nothing between: only a way through a cave joins them.
    const far = M.findIndex((m, i) => m.h < 0 && !Lb[home * n + i]); only([home, far]); sec(3); o.alone = supState(M[far]);
    const C = S.ug.c.slice().sort((a, b) => dist2(a.x, a.y, M[home].x, M[home].y) - dist2(b.x, b.y, M[home].x, M[home].y))[0];
    const tiles = ugTiles(C).filter((t) => !tunEndWhy(t) && !S.bAt[t] && !S.res[t]), T1 = dig(0, spot(home, C), tiles[2]), T2 = dig(0, tiles[tiles.length - 3], spot(far, C));
    const G = supGraph(0), at = (t) => [t % S.W, (t / S.W) | 0], len = dist(M[home].x, M[home].y, ...at(T1.p[0])) + tunLen(T1) + dist(...at(T1.p[T1.p.length - 1]), ...at(T2.p[0])) + tunLen(T2) + dist(...at(T2.p[T2.p.length - 1]), M[far].x, M[far].y);
    o.w = [G.w[home * n + far], len, G.k[home * n + far], G.ug.map((q) => [q.i, q.j, q.way.length])]; sec(3);
    o.on = [supState(M[far]), M[far].s, M[far].uk, M[far].up === M[home].id || M[far].up === -1];
    // The far portal goes; then it is back; then the bore caves in, and is cleared.
    const gone = getE(T2.b); destroyBuilding(gone, 1, true); sec(3); o.warn = supState(M[far]); sec(32); o.cut = [supState(M[far]), M[far].wy && M[far].wy[0], supBecause(M[far].wy), M[far].wy[3] === gone.x && M[far].wy[4] === gone.y];
    door(T2, 1); sec(3); o.back = [supState(M[far]), M[far].uk];
    tunCaveIn(T1, 2, 1, 'grader'); o.cv = T1.cv && T1.cv.length; sec(34); o.fell = [supState(M[far]), M[far].wy && M[far].wy[0]]; T1.cv = null; tunChanged(); sec(3); o.clear = supState(M[far]);
    // A save with it loads and goes on the same.
    const sv = serializeGame(), h = hashState(); sec(8); const h1 = hashState(); deserializeGame(sv); o.save = [hashState() === h]; sec(8); o.save.push(hashState() === h1);
    // The other side's tunnels are no way of mine.
    for (const T of S.tunnels) if (!T.nat) { T.o = 1; for (const id of [T.a, T.b]) getE(id).owner = 1; } o.theirs = supGraph(0).ug.length; o.ours = supGraph(1).ug.length;
    return o;
  `.replace(/\bsec\(/g, 'step('));
  console.log('  ' + JSON.stringify(r));
  check('two territories apart on the surface, joined through a cave: supplied, at the length of the way', r.alone > 0 && Math.abs(r.w[0] - r.w[1]) < 1e-6 && r.w[2] === 4 && r.w[3].length === 1 && r.w[3][0][2] === 4 && r.on[0] === 0 && r.on[2] === 4 && r.on[3], r);
  check('a portal lost cuts it: a warning, then out of supply, and it says why and where', r.warn === 1 && r.cut[0] === 2 && r.cut[1] === 8 && /way through the caves/.test(r.cut[2]) && r.cut[3], r);
  check('the portal back, it is supplied again; a cave-in cuts it the same, and cleared it runs', r.back[0] === 0 && r.back[1] === 4 && r.cv > 0 && r.fell[0] === 2 && r.fell[1] === 8 && r.clear === 0, r);
  check('a save in the middle goes on the same; another side\'s tunnels count for that side only', r.save.every(Boolean) && r.theirs === 0, r);
  const q = run(mk(), FIELD + `
    const o = {}; field({ size: 4, seed: 3 }); const M = S.terr.m, n = M.length, home = M.findIndex((m) => m.h === 0), map = ttyMap(), T = S.tunnels.filter((t) => t.nat).find((t) => map[t.p[0]] !== home), [a, b] = T.p, C = ugCaveAt(b), there = map[a];
    only([home, there]); const t0 = floor(C, 0) === b ? floor(C, 1) : floor(C, 0), D = dig(0, spot(home, C), t0), ways = (s = 0) => { let k = 0; supCaves((p) => p >= 0 && teamOf(p) === s, (i, j) => { if ((i === home && j === there) || (i === there && j === home)) k = 1; }); return k; }, own = S.owner[b];
    // (a portal claims the ground round it: look at the rule with the ground at the lower end nobody's first)
    S.owner[b] = -1; o.none = ways(); S.owner[b] = 0; o.mine = ways(); S.owner[b] = 1; o.foe = ways(); o.foes = ways(1);
    setRoad(a % S.W, (a / S.W) | 0, true, 0); o.half = ways(); setRoad(b % S.W, (b / S.W) | 0, true, 0); o.road = ways(); setRoad(a % S.W, (a / S.W) | 0, false); setRoad(b % S.W, (b / S.W) | 0, false); o.noroad = ways();
    S.owner[b] = -1; for (const t of [a, b]) { setRail(t, true, 0); } o.rail = [ways(), natRail(T)];
    return o;
  `);
  console.log('  ' + JSON.stringify(q));
  check('a natural opening counts while I hold the ground at its foot, or have road or track through it; not else, and not with a rival there', q.none === 0 && q.mine === 1 && q.foe === 0 && q.half === 0 && q.road === 1 && q.noroad === 0 && q.rail[0] === 1, q);
}

/* ---- 7, on. A link planned in Territories comes up where its supply line runs */
if (want(7)) {
  const r = run(mk(), `
    newGame({ shape: 0, seed: 17, size: 2, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', caves: true, victory: 'territories', supply: true, biome: 'desert' }); quiet();
    const A = L(), M = S.terr.m, map = ttyMap(), C = S.ug.c[4], far = 2, F = M[far]; Object.assign(A.stock, { fuel: 300, cement: 900, alloy: 500, chip: 90 }); addBot(0, 'tunneler', A.x + 1, A.y + 2); C.kn[0] = 3; F.o = 0;
    const P = hubPlan(0, near(), mid(C)), st = P.stations.find((t) => t >= S.W * S.H); addBuilding(0, 'station', ...XY(st), true);
    let at = null; for (let y = F.y - 9; y < F.y + 9; y++) for (let x = F.x - 9; x < F.x + 9; x++) { const t = inMap(x, y) ? tIdx(x, y) : -1; if (t >= 0 && map[t] === far && S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t]) { const d = dist2(x, y, F.x, F.y); if (!at || d < at[0]) at = [d, x, y]; } }
    addBuilding(0, 'outpost', at[1], at[2], true); computeTerritory();
    const sp = []; for (let t = 0; t < S.W * S.H; t++) if (map[t] === far && !S.bAt[t] && S.owner[t] === 0) sp.push([dist2(...XY(t), F.x, F.y), t]); sp.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const go = () => { let n = 0, own = 0; for (const [, t] of sp.slice(0, 24)) { const P = hubPlan(0, st, t); if (P.why) continue; n++; if (P.ends.every((q) => q >= S.W * S.H || map[q] === far)) own++; } return [n, own]; };
    const held = go(); F.o = -1; const not = go(); return { held, not };`);
  check('a link to land on a territory you hold comes up on that territory, so that its supply line runs', r.held[0] > 10 && r.held[1] === r.held[0], r);
}

/* ---- 8. Saves in the middle */
if (want(8)) {
  const a = mk(), r = run(a, `
    start([${FIRST}]); const C = S.ug.c[${FIRST - 1}], o = { at: [], said: [] }; globalThis.SV = [];
    applyOrder(0, 'hubLink', [near(), mid(C)]);
    const keep = () => { SV.push(serializeGame()); o.at.push(Math.round(S.time)); o.said.push(hubsOf(0).map((h) => h.text)[0]); };
    step(10); keep(); step(300, () => S.tunnels && S.tunnels[0] && S.tunnels[0].d >= 3); keep(); step(300, () => S.tunnels[0].op && S.tunnels[0].lay); step(2); keep(); step(300, () => S.hubs && S.hubs[0].tr); step(1); keep();
    step(60); o.tick = S.tick; o.h = hashState(); o.hubs = S.hubs; o.txt = SV; return o;
  `);
  const b = mk(); b.SV = r.txt;
  const q = run(b, `
    const o = { h: [], bad: [] };
    for (const s of SV) { deserializeGame(s); const again = JSON.stringify(JSON.parse(serializeGame()).hubs) === JSON.stringify(JSON.parse(s).hubs); while (S.tick < ${r.tick}) simStep(SIM_STEP); o.h.push([again, hashState()]); }
    const g = JSON.parse(SV[1]), H = g.hubs[0], spoil = [() => { g.hubs = [{}]; }, () => { g.hubs = 5; }, () => { g.hubs = [H, null]; }, () => { g.hubs = [{ ...H, o: 9 }]; }, () => { g.hubs = [{ ...H, e: [H.e[0]] }]; }, () => { g.hubs = [{ ...H, r: [-4, 5, 6] }]; }, () => { g.hubs = [{ ...H, w: 99 }]; }, () => { g.hubs = [{ ...H, e: [H.e[0], { ...H.e[1], c: 77 }] }]; }, () => { g.hubs = [{ ...H, e: [H.e[0], { ...H.e[1], q: ['<b>'] }] }]; }, () => { g.hubN = 0; g.hubs = [H]; }];
    for (const f of spoil) { f(); let no = false; try { deserializeGame(JSON.stringify(g)); } catch (e) { no = true; } o.bad.push(no); g.hubN = 1; }
    g.hubs = [H]; let ok = true; try { deserializeGame(JSON.stringify(g)); } catch (e) { ok = false; } o.good = ok;
    return o;
  `);
  check(`saved at ${r.at.join(', ')} s (${[...new Set(r.said)].join('; ')}), each goes on to the same game`, r.hubs === null && q.h.every(([same, h]) => same && h === r.h), { r: { ...r, txt: 0 }, q });
  check(`${q.bad.length} broken saves are refused, a sound one isn't`, q.bad.every(Boolean) && q.good, q);
  // The same while the Tunneler puts a lost portal up again.
  const c = run(a, `
    const T = S.tunnels.filter((x) => x.o === 0 && x.op)[0], P = getE(T.a), o = {}; destroyBuilding(P, 1);
    const l = applyOrder(0, 'bore', [S.bots.find((w) => !w.dead && w.owner === 0 && w.type === 'tunneler').id, [T.p[0]]]); o.why = l.why;
    const u = () => S.bots.find((w) => !w.dead && w.owner === 0 && w.task && w.task.type === 'bore' && w.task.pd);
    o.at = step(200, () => !!u()); step(2); o.w = u() && u().task.w; o.txt = serializeGame(); o.h0 = hashState(); const w = u(); if (w) { w.task.w += 0.5; o.h1 = hashState(); w.task.w -= 0.5; } step(40); o.up = tunOpen(T); o.tick = S.tick; o.h = hashState(); return o;
  `);
  b.SV = [c.txt];
  const v = run(b, `
    const o = {}; deserializeGame(SV[0]); while (S.tick < ${c.tick}) simStep(SIM_STEP); o.h = hashState(); o.bad = [];
    for (const f of [{ at: 1, tn: 999 }, { up: 7 }, { pd: 'x' }, { w: 'x' }]) { const g = JSON.parse(SV[0]), t = g.bots.find((w) => w.task && w.task.type === 'bore').task; Object.assign(t, f); let no = false; try { deserializeGame(JSON.stringify(g)); } catch (e) { no = true; } o.bad.push(no); }
    return o;
  `);
  check('saved while a lost portal goes up again: the same game, and broken saves of that are refused', c.why === '' && c.at && c.w > 0 && c.h1 !== c.h0 && c.up && v.h === c.h && v.bad.every(Boolean), { c: { ...c, txt: 0 }, v });
}

/* ---- 9 and 10. Two devices in step, and a recording */
const lockstep = async () => {
  const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories', 'skies', 'caves', 'hubs', 'deep', 'lockstep', 'replay'];
  const all = load(files), dev = () => { const c = mk(all); vm.runInContext(NEW, c); return c; }, ev = (c, code) => vm.runInContext(code, c);
  const pre = dev();
  ev(pre, `newGame({ seed: 11, size: 2, difficulty: 'easy', autoplay: true, mode: 'versus', caves: true, murmur: 'off', shape: 0, rough: 1 }); for (const P of S.players.slice(0, 2)) { P.ai = false; delete P.triage; }
    for (const p of [0, 1]) { const b = getE(S.players[p].lander); addBot(p, 'tunneler', b.x + 0.5, b.y + 2.5); for (let k = 0; k < 6; k++) addBot(p, 'worker', b.x - 2 + k, b.y + 3.5); Object.assign(b.stock, { fuel: 300, cement: 600, alloy: 300, chip: 80 }); for (const c of S.ug.c) c.kn[p] = Math.max(c.kn[p], 2); }`);
  const snap = ev(pre, 'serializeGame()');
  // What colony p orders, by the tick: a link to the cave nearest it; called off and ordered again; then one on from that cave to the next.
  const NEXT = `globalThis.nextOrder = (p, k) => { const b = getE(S.players[p].lander), W = S.W, cs = S.ug.c.slice().sort((x, y) => dist2(x.x, x.y, b.x, b.y) - dist2(y.x, y.y, b.x, b.y) || x.id - y.id), at = (c) => (c.y + S.ug.k) * W + c.x, n0 = tIdx(b.x + 3, b.y + (b.y > S.H / 2 ? 3 : -3)), mine = (S.hubs || []).filter((H) => H.o === p);
    if (k === 0) return ['hubLink', [n0, at(cs[0])]];
    if (k === 1 + p) return mine.length ? ['hubOff', [mine[0].id]] : null;
    if (k === 3) return ['hubLink', [n0, at(cs[0])]];
    if (k > 8 && !mine.length) { const s = S.buildings.find((q) => !q.dead && q.owner === p && q.type === 'station' && q.y >= S.H); return s && k % 2 ? ['hubLink', [tIdx(s.x, s.y), at(cs[1])]] : null; }
    return null; };`;
  if (want(9)) {
  const log = [], devs = [];
  let seq = 0;
  const send = (msg) => { log.push({ ...JSON.parse(JSON.stringify(msg)), seq: ++seq }); };
  const deliver = () => { while (log.length) { const m = JSON.stringify(log.shift()); for (const d of devs) if (d.live) { d.c.IN = m; ev(d.c, 'mpIn(JSON.parse(IN))'); } } };
  const open = (k) => { const c = dev(); c.SEND = send; ev(c, NEXT); return { c, k, live: true }; };
  for (const k of [0, 1]) { const d = open(k); d.c.SNAP = snap; ev(d.c, `deserializeGame(SNAP); mpStart({ me: ${k}, humans: [0, 1], send: SEND });`); devs.push(d); }
  const prints = [new Map(), new Map()], tick = (d) => ev(d.c, 'S.tick'), t0 = tick(devs[0]), ticks = 7 * 1800;
  let reloaded = false, rejoined = false, orders = 0;
  const told = [0, 0];
  for (let n = 0; n < ticks * 1.6 && tick(devs[0]) - t0 < ticks; n++) {
    for (const d of devs) if (d.live) ev(d.c, 'mpFrame(1 / 30 / 0.85)');
    deliver();
    if (n % 600 === 60) for (const d of devs) {
      if (!d.live || !ev(d.c, 'MP.on && !MP.paused') || (d.fresh && !rejoined)) continue;
      const o = ev(d.c, `JSON.stringify(nextOrder(${d.k}, ${told[d.k]++}))`);
      if (o && o !== 'null') { d.c.ORD = o; ev(d.c, '{ const o = JSON.parse(ORD); MP.order(o[0], o[1]); }'); orders++; }
    }
    if (!reloaded && tick(devs[0]) - t0 > ticks * 0.3) { reloaded = true; devs[1].live = false; const d = open(1); d.fresh = true; ev(d.c, 'mpJoin({ me: 1, send: SEND, speed: 1 });'); devs[1] = d; prints[1] = new Map(); }
    if (devs[1].fresh && !rejoined && ev(devs[1].c, 'MP.on && !MP.ctl.get(1).slice(-1)[0].ai')) rejoined = true;
    devs.forEach((d, k) => { if (!ev(d.c, `MP.on && S.tick % 30 === 0${k === 1 && d.fresh ? ' && S.tick > MP.snapTurn * 3' : ''}`)) return; const t = tick(d); if (!prints[k].has(t)) prints[k].set(t, ev(d.c, 'hashState()')); });
  }
  let checks = 0, bad = 0;
  for (const [t, h] of prints[1]) if (prints[0].has(t)) { checks++; if (prints[0].get(t) !== h) { bad++; if (bad < 4) console.log(`  MISMATCH at tick ${t}`); } }
  const st = JSON.parse(ev(devs[0].c, `JSON.stringify({ below: S.buildings.filter((b) => !b.dead && b.built && b.type === 'station' && b.y >= S.H).map((b) => b.owner), hubs: S.hubs && S.hubs.length, n: S.hubN, trains: S.bots.filter((u) => u.type === 'freight').length, off: 0 })`));
  console.log('  ' + JSON.stringify({ orders, checks, bad, rejoined, ...st }));
  check(`two devices, one of them reloaded in the middle of a link: ${checks} fingerprints the same`, bad === 0 && checks > 60 && rejoined && devs.every((d) => ev(d.c, 'MP.desyncs') === 0), { bad, checks });
  check('by then both colonies have trains into a cave of theirs', st.n >= 4 && [0, 1].every((p) => st.below.includes(p)) && st.trains >= 2, st);
  }
  if (!want(10)) return;
  const A = dev(); A.SNAP = snap; ev(A, NEXT);
  ev(A, `deserializeGame(SNAP); recStart({ from: 'save' }); { let k = [0, 0]; const t0 = S.tick; while (S.tick < t0 + 5 * 1800) { if (S.tick % 600 === 60 && REC.on && !REC.pend) for (const p of [0, 1]) { const o = nextOrder(p, k[p]++); if (o) { recNote(p, o[0], o[1]); applyOrder(p, o[0], o[1]); } } playStep(); } REC.r.endTick = S.tick; }`);
  const end = JSON.parse(ev(A, 'JSON.stringify({ tick: S.tick, h: hashState() >>> 0, orders: REC.r.orders.length, below: S.buildings.filter((b) => b.type === "station" && b.y >= S.H).length })'));
  const bytes = await ev(A, '(async () => Array.from(await recEncode(REC.r)))()');
  const B = dev(); B.BYTES = Uint8Array.from(bytes);
  const back = await ev(B, '(async () => { const r = await recDecode(new Uint8Array(BYTES)); const o = await rpRun(r); return { desync: o.desync, tick: o.tick, h: hashState() >>> 0 }; })()');
  check(`a recording with links in it (${end.orders} orders) plays back to the same game`, back.desync === -1 && back.tick === end.tick && back.h === end.h && end.below > 0, { back: { ...back }, end });
};

/* ---- 12. Looking only */
if (want(12)) {
  const setup = `
    mkGame(true, { seed: 5, difficulty: 'hard', autoplay: true }); Object.assign(L().stock, { fuel: 300, cement: 700, alloy: 400, chip: 80, fiber: 200, stone: 60 });
    addBot(0, 'tunneler', L().x + 1, L().y + 2); for (const c of S.ug.c) c.kn[0] = 2;
    for (let k = 0; k < 30; k++) { addBot(0, 'worker', L().x + 1, L().y + 2); addBot(0, 'hauler', L().x + 1, L().y + 2); }
    globalThis.waves = () => { if (S.bots.filter((b) => !b.dead && b.owner === 1 && b.wave).length < 24) for (let k = 0; k < 12; k++) { const u = addBot(1, 'warbot', L().x - 14 + k, L().y - 12); if (u) u.wave = 1; }
      let i = 0; for (const u of S.bots) if (!u.dead && u.owner === 1 && u.wave) { i++; const a = S.tick / 300 + i * 1.7; goTo(u, clamp(Math.round(L().x + 9 * Math.cos(a)), 1, S.W - 2), clamp(Math.round(L().y + 9 * Math.sin(a)), 1, S.H - 2)); } };
    return hashState();`;
  const A = mk(), B = mk(), h0 = run(A, setup), h1 = run(B, setup);
  let looks = 0, apart = h0 === h1 ? 0 : -1, plans = 0;
  for (let s = 0; s < 40 && !apart; s++) {
    // (A looks whenever the danger map is out of date, before anything in the game has asked for it: the worst moment there is)
    const a = run(A, `let n = 0, ok = 0; if (${s} % 4 === 0) waves(); for (let k = 0; k < 30; k++) { simStep(SIM_STEP); if (DANGER.epoch !== Math.floor(S.tick / 15) || k === 7) { const D = S.ug.c[n % S.ug.c.length]; if (!hubPlan(0, near(), mid(D)).why) ok++; hubsOf(0); n++; } } return [n, ok, hashState(), JSON.stringify(S.dng)];`);
    const b = run(B, `if (${s} % 4 === 0) waves(); for (let k = 0; k < 30; k++) simStep(SIM_STEP); return [hashState(), JSON.stringify(S.dng)];`);
    looks += a[0]; plans += a[1]; if (a[2] !== b[0] || a[3] !== b[1]) apart = s + 1;
  }
  check(`${looks} plans looked at on one device and on the other none, warbots about: the same game after 40 s`, !apart && looks > 60 && plans > 40, { looks, plans, apart });
}

/* ---- 13. One train to a line */
if (want(13)) {
  const r = run(mk(), `
    start([${FIRST}, ${SECOND}], { fuel: 300, cement: 900, alloy: 500, chip: 90, fiber: 200, stone: 60 });
    const C = S.ug.c[${FIRST - 1}], D = S.ug.c[${SECOND - 1}], trains = () => S.bots.filter((u) => !u.dead && u.owner === 0 && u.type === 'freight').length, o = { asks: 0, more: 0, deep: 0, at: 0, off: 0 };
    const q1 = applyOrder(0, 'hubLink', [near(), mid(C)]); step(600, () => S.hubs && S.hubs[0].tr); const st0 = inCave(C), tr = hubPlan(0, tIdx(st0.x, st0.y), mid(D)); o.ordered = [tr.why, tr.train]; // (its train still on order)
    step(300, () => !S.hubs); const st = inCave(C); o.first = [q1.why, S.hubs, trains()];
    for (const t of ugTiles(C)) { const [x, y] = XY(t); if (o.at < 2 && dist(x, y, st.x, st.y) < 6 && canPlace(0, 'mine', x, y).ok) { const m = addBuilding(0, 'mine', x, y, true); applyOrder(0, 'layRoad', [m.id]); o.at++; } } o.at = 0;
    for (let k = 0; k < 240; k++) {
      step(1); st.stock.ore = Math.max(st.stock.ore || 0, 12); for (const u of S.bots) if (u.owner === 0) u.bat = 100;
      const u = S.bots.find((v) => !v.dead && v.owner === 0 && v.type === 'freight'); if (u.tnR) o.deep++; else if (!trainComps(u).length) o.off++; else if (u.inside) o.at++;
      const P = hubPlan(0, tIdx(st.x, st.y), mid(D)); o.asks++; if (P.why || P.train) o.more++;
    }
    const r2 = link(tIdx(st.x, st.y), mid(D)); o.second = [r2.why, r2.done, trains()];
    return o;
  `);
  check(`the one train of a line is found wherever it is (${r.deep} times down the tunnel, ${r.off} between tracks): ${r.asks} plans, none asks for another`, r.first[1] === null && r.first[2] === 1 && !r.more && r.deep > 3 && r.ordered[0] === '' && r.ordered[1] === 0, r);
  check('and the next link on that line builds none', r.second[0] === '' && r.second[1] && r.second[2] === 1, r);
}

/* ---- 14. A rival in the cave, and Stop on the Tunneler */
if (want(14)) {
  const r = run(mk(), `
    const o = {}, W = S && S.W;
    start([${FIRST}, ${SECOND}]); const C = S.ug.c[${FIRST - 1}], n0 = near(), u = () => S.bots.find((v) => !v.dead && v.type === 'tunneler' && v.owner === 0);
    // Two links and one Tunneler: the second hasn't begun, and says nothing else.
    const q = applyOrder(0, 'hubLink', [n0, mid(C)]), q2 = applyOrder(0, 'hubLink', [n0, mid(S.ug.c[${SECOND - 1}])]); step(12); const l = hubsOf(0); o.two = l.map((h) => [h.text, h.wait]);
    applyOrder(0, 'hubOff', [q2.id]);
    // The far cave's ground taken by another colony while the bore runs.
    step(400, () => S.tunnels && S.tunnels.length && S.tunnels[0].d >= 2); o.of = hubOfBot(u()) && hubOfBot(u()).id === q.id;
    const e = S.tunnels[0].p[S.tunnels[0].p.length - 1], at0 = ugTiles(C).filter((t) => !tunEndWhy(t) && !S.bAt[t]).sort((x, y) => dist2(...XY(x), ...XY(e)) - dist2(...XY(y), ...XY(e)))[8], fort = addBuilding(1, 'outpost', ...XY(at0), true); fort.garrison = []; computeTerritory();
    step(200, () => { const h = hubsOf(0)[0]; return h && /another colony/.test(h.wait); }); o.taken = hubsOf(0).map((h) => h.wait)[0]; step(6); o.said = said(0, /waits: another colony holds the ground/);
    destroyBuilding(fort, 0); computeTerritory(); o.free = step(900, () => !S.hubs) && !!inCave(C);
    // It has a turret in the cave: known, the plan says so; not known, it says nothing.
    const D = S.ug.c[${SECOND - 1}], at = ugTiles(D).filter((t) => !tunEndWhy(t))[4], b = addBuilding(1, 'turret', ...XY(at), true); b.shots = 5; step(1);
    const hid = hubPlan(0, n0, mid(D)); D.kn[0] = 3; const P = hubPlan(0, n0, mid(D)); o.guns = [hid.miss.some((m) => m.k === 'rival'), P.why, (P.miss.find((m) => m.k === 'rival') || {}).text];
    for (const t of ugTiles(D)) S.owner[t] = 1; o.full = hubPlan(0, n0, mid(D)).why || hubPlan(0, n0, ugTiles(D)[0]).why; computeTerritory(); destroyBuilding(b, 0);
    // Stop on the Tunneler: the link is called off, and it stays where it is.
    D.kn[0] = 2; for (const t of ugTiles(D)) S.owner[t] = -1; const q3 = applyOrder(0, 'hubLink', [n0, mid(D)]); o.q3 = q3.why; step(8); o.busy = !!u().task; o.stop = applyOrder(0, 'boreStop', [u().id]); step(6); o.after = [S.hubs, !!(u().task && u().task.type === 'bore'), said(0, /Rail link called off/)];
    return o;
  `);
  console.log('  ' + JSON.stringify(r));
  check('two links and one Tunneler: the one that waits says it hasn\'t begun, not that the Tunneler is on its way', r.two.length === 2 && !r.two[0][1] && /^Not begun/.test(r.two[1][0]) && /busy/.test(r.two[1][1]), r.two);
  check('the far cave taken by another colony: the link waits with that as the reason, and goes on once the ground is free', r.of && /another colony holds the ground/.test(r.taken || '') && r.said && r.free, r);
  check('the plan tells of guns in a cave you know, and of none in one you haven\'t been in', r.guns[0] === false && /has guns in Cave/.test(r.guns[2] || '') && /Another colony/.test(r.full), r);
  check('Stop on a Tunneler at work on a link calls the link off, and it stays stopped', r.q3 === '' && r.busy && r.stop && r.after[0] === null && !r.after[1] && r.after[2], r);
}

/* ---- 11. A game without caves */
const flat = () => {
  const play = (s) => run(mk(s), `
    const o = [];
    mkGame(false); for (let k = 0; k < 4; k++) { step(12); o.push(hashState()); }
    applyOrder(0, 'hubLink', [near(), 5]); applyOrder(0, 'hubOff', [1]); step(4); o.push(hashState(), S.hubs === undefined && S.hubN === undefined && !serializeGame().includes('"hubs"'));
    return o;
  `);
  const now = play(script), without = play(load(CORE)), was = process.env.HUBS_BASE ? play(load(CORE, process.env.HUBS_BASE)) : null;
  check(`a game without caves has nothing of it, and hashes the same with js/hubs.js or without${was ? ', and as in the older copy' : ''}`, now[5] === true && now.join() === without.join() && (!was || was.join() === now.join()), { now, without, was });
};

(async () => {
  if (want(11)) flat();
  if (want(9) || want(10)) await lockstep();
  console.log(fails ? `${fails} FAILED` : 'cave hubs: OK');
  process.exit(fails ? 1 : 0);
})();

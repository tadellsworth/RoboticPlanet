// Headless checks for armies, their lines and pushes on a map with caves under it (js/caves.js), for a callsign's special unit
// in an army (js/contingency-units.js) and for robots riding a Troop Carrier, with the real game code:
//  1. The fronts (js/fronts.js): robots down in a cave are in a place of their own ("Cave 1"), and on no front above them.
//  2. A line on the surface: an enemy in the cave under it isn't at it; one that comes up behind the front is met there.
//  3. A line in a cave: the army goes down by the opening and holds it there, every place in the cave.
//  4. Push to a line in a cave: down by the opening; and back up to a line on the surface.
//  5. A push on the surface doesn't go through a cave, though it would be shorter; where there is no other way, it does.
//  6. Saved on the way down and loaded, the game goes on the same.
//  7. A special unit: no place in the line and not counted in it, but in the army, and it follows. Robots riding: where their carrier is.
//  8. Push at a spot in a cave, and at a rival's building there; Harass: a pack goes for one there.
//  9. The rock between the surface and the caves is off the map: no order goes there, and pointing at it does no harm.
// 10. A push along a drawn path: over the surface to the opening and on through the cave; drawn in the cave alone; a cave you don't know, refused.
// 11. A save (tools/fixtures/lake-and-guns.json.gz) of an army east of a lake, a path drawn round the south of it to an Outpost, guns on the north bank: the path to its end, never back for those.
// Run: node tools/commander-caves-test.js [section,section...]   (about a minute and a half)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { gunzipSync } = require('node:zlib');

const ROOT = path.join(__dirname, '..'), only = process.argv[2] ? process.argv[2].split(',').map(Number) : null, want = (n) => !only || only.includes(n);
const js = (f) => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8');
const FILES = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'territories', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'skies', 'caves', 'deep', 'contingency-atlas', 'contingency-orders', 'contingency', 'contingency-battle', 'contingency-units'];
const STUBS = `
  var UI = { inGame: true, sel: [], selSet: new Set(), watch: false }, R = { w: 1600, h: 1000, cam: { x: 0, y: 0, z: 20 } };
  function selectBots(ids) { UI.sel = ids.slice(); UI.selSet = new Set(UI.sel); }
  function toast() {} function centerOn() {}
  function screenToWorld(sx, sy) { return { x: sx, y: sy }; }
`;
const script = new vm.Script(FILES.map(js).join('\n') + STUBS + js('fronts') + `;(${help.toString()})();`, { filename: 'terrafall.js' });
const mk = () => { const c = { console, Promise, TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream, sfx: () => {}, performance: { now: () => 0 } }; vm.createContext(c); script.runInContext(c); return c; };
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })() ?? null)`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 1500))); if (!ok) fails++; };

/* (runs inside the game's own scope) */
function help() {
  /** Bare ground, 50 by 70, our base at the bottom, theirs at the top, no robots; under it the caves of that map: cave 1 (its middle C) with a natural opening O (surface tile, cave tile) near our side. */
  globalThis.flat = (seed = 13) => {
    newGame({ shape: 0, seed, size: 2, rough: 0, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, upgrades: 'off', caves: true });
    for (const u of S.bots) u.dead = true; S.bots = []; for (const b of S.buildings) b.garrison = [];
    for (let t = 0; t < S.W * S.H; t++) { S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; if (!S.bAt[t]) S.road[t] = 0; if (S.ford) S.ford[t] = 0; }
    globalThis.L = getE(S.players[0].lander); globalThis.k = S.ug.k; globalThis.C = S.ug.c.find((c) => c.nat && c.y > 35); globalThis.O = S.tunnels.find((T) => T.nat && ugCaveAt(T.p[1]) === C).p; for (const c of S.ug.c) c.kn = [3, 3]; ready();
  };
  globalThis.ready = () => { computeZones(); computeTerritory(); };
  globalThis.paint = (i0, j0, i1, j1, kind) => { for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (!inMap(i, j)) continue; const t = tIdx(i, j); S.terrain[t] = kind === 'rock' ? T_ROCK : kind === 'water' ? T_WATER : T_GROUND; } };
  globalThis.put = (p, n, x, y, type) => { const out = []; for (let q = 0; q < 900 && out.length < n; q++) { const a = q * 2.399, r = 0.8 + 0.42 * Math.sqrt(q), i = Math.floor(x + dcos(a) * r), j = Math.floor(y + dsin(a) * r); if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)]) out.push(addBot(p, Array.isArray(type) ? type[out.length % type.length] : type || 'warbot', i, j)); } return out; };
  globalThis.MIX = ['warbot', 'warbot', 'bulwark', 'warbot', 'railgunner', 'warbot'];
  globalThis.ids = (us) => us.map((u) => u.id);
  globalThis.sec = (s, f) => { const e = S.tick + Math.round(s * 30); while (S.tick < e && S.winner < 0) { simStep(SIM_STEP); if (f && f()) return true; } return false; };
  globalThis.give = (goal, us, pts, st = 1, gid = 0) => applyOrder(0, 'cmdSet', [gid, gid ? [] : ids(us), goal, pts, 0, st]);
  globalThis.low = (us) => us.filter((u) => !u.dead && ugRow(u.y)).length;
  globalThis.supply = (x, y) => { const Q = addBuilding(0, 'outpost', x, y, true); Q.stock.ammo = 900; Q.stock.fuel = 200; ready(); return Q; };
  /** How far (x, y) is from fitted parts P. */
  globalThis.off = (P, x, y) => { let d = 1e9; for (const p of P) for (let q = 0; q + 1 < p.pts.length; q++) d = Math.min(d, cmdSegDist2(x, y, p.pts[q][0] + 0.5, p.pts[q][1] + 0.5, p.pts[q + 1][0] + 0.5, p.pts[q + 1][1] + 0.5)); return Math.sqrt(d); };
}

// 1. The fronts.
if (want(1)) {
  const r = run(mk(), `flat(); const up = put(0, 7, 14, 30), n0 = (frontsCompute(0), FR.list.map((f) => [frontName(f), f.ids.length, Math.round(f.cx), Math.round(f.cy)]));
    const down = put(0, 5, C.x, C.y + k); frontsCompute(0); const o = { n0, list: FR.list.map((f) => [f.kind, frontName(f), f.ids.length, Math.round(f.cx), Math.round(f.cy), f.n]), C: [C.id, C.x, C.y + k], ofDown: down.map((u) => FR.of.get(u.id)), on: FR.list.map(frontOn) };
    const f = FR.list.find((q) => q.kind === 'cave'); o.id = f && f.id; o.view = [frontInView(C.x - 5, C.y + k - 5, C.x + 5, C.y + k + 5), frontInView(20, S.ug.rows - 3, 22, S.ug.rows - 2)]; o.merge = frontMerge(FR.list[0].id, f.id) || frontPin(f.id, true);
    o.auto = (frontReinfTarget(0) || {}).kind; f.reinf = 'here'; frontsCompute(0); o.here = (frontReinfTarget(0) || {}).kind; o.id2 = FR.list.find((q) => q.kind === 'cave').id; o.named = (frontRename(o.id2, 'The Deep Hole'), frontsCompute(0), frontName(frontById(o.id2)));
    for (const u of down) { u.x = O[0] % S.W + 0.5; u.y = ((O[0] / S.W) | 0) + 0.5; } frontsCompute(0); o.after = FR.list.map((q) => q.kind); return o;`);
  const c = r.list.find((f) => f[0] === 'cave');
  check(`robots down in a cave are a place of their own ("${c && c[1]}"), in the cave`, c && c[1] === `Cave ${r.C[0]}` && c[2] === 5 && Math.abs(c[3] - r.C[1]) < 4 && Math.abs(c[4] - r.C[2]) < 4 && r.ofDown.every((id) => id === r.id) && r.on.includes(`in Cave ${r.C[0]}`), r);
  check('the front on the surface is as it was without them: its name, its robots, its middle', JSON.stringify(r.list.filter((f) => f[0] !== 'cave').map((f) => f.slice(1, 5))) === JSON.stringify(r.n0), r);
  check('looking into the caves, theirs is the place in view; it does not merge or pin', r.view[0] === r.id && r.view[1] === r.id && r.merge === false, r.view);
  check('new robots are not sent down by themselves, only when told to; it keeps its number and a name of your own; empty, it goes', r.auto !== 'cave' && r.here === 'cave' && r.id2 === r.id && r.named.startsWith('The Deep') && !r.after.includes('cave'), r);
}

// 2. A line on the surface, over a cave.
if (want(2)) {
  const r = run(mk(), `flat(); supply(24, 60); const y = C.y - 4, us = put(0, 14, C.x - 4, y + 6, MIX), g = agById(give('line', us, [[C.x - 14, y], [C.x + 6, y]])), o = { say: g.ord.say };
    sec(40); o.off = us.filter((u) => !u.dead).map((u) => off(g.ord.fit.parts, u.x, u.y)); o.rows = g.ord.fit.parts.flatMap((p) => p.pts.map((q) => q[1]));
    const deep = put(1, 4, C.x, C.y + k, 'warbot'); for (const u of deep) { u.task = { type: 'stand', i: Math.floor(u.x), j: Math.floor(u.y) }; } o.busy = []; sec(20, () => { if (S.tick % 30 === 0) o.busy.push(us.filter((u) => u.fight || ugRow(u.y)).length); }); o.say1 = g.ord.say; o.alive = deep.filter((u) => !u.dead).length;
    for (const u of deep) u.dead = true; const at = [O[0] % S.W, (O[0] / S.W) | 0], F = put(1, 3, at[0], at[1] + 1); o.t = sec(60, () => F.every((u) => u.dead)); o.left = us.filter((u) => !u.dead).length; o.low = low(us); return o;`);
  check('it stands on the surface, along its line', r.off.length === 14 && r.off.filter((d) => d < 5).length >= 12 && r.rows.every((v) => v < 70), r);
  check('four of the enemy in the cave under it: nobody fights or goes down', r.busy.every((v) => v === 0) && r.alive === 4, r);
  check('three that have come up by the opening behind it are beaten there', r.t === true && r.left >= 11 && r.low === 0, r);
}

// 3. A line in a cave.
if (want(3)) {
  const r = run(mk(), `flat(); supply(24, 60); const us = put(0, 10, C.x - 8, C.y + 6, MIX), y = C.y + k, id = give('line', us, [[C.x - 4, y], [C.x + 5, y]]), g = agById(id), o = { id, k, top: S.ug.k }; if (!g) return o;
    o.fit = g.ord.fit.parts.map((p) => [p.open, p.pts]); sec(75); o.low = low(us); o.off = us.map((u) => off(g.ord.fit.parts, u.x, u.y)); o.say = agDoing(g); o.known = g.ord.st;
    frontsCompute(0); o.place = [...new Set(us.map((u) => (frontById(FR.of.get(u.id)) || { kind: 'home' }).kind))];
    const foe = put(1, 3, C.x, C.y + k - 6); o.beat = sec(50, () => foe.every((u) => u.dead)); o.left = us.filter((u) => !u.dead).length;
    const mix = give('line', put(0, 4, 10, 60), [[C.x - 4, y], [C.x + 4, C.y]]), m = agById(mix); o.mix = m ? m.ord.fit.parts.flatMap((p) => p.pts.map((q) => q[1])) : mix; return o;`);
  check('the line is in the cave', typeof r.id === 'number' && r.fit.every((p) => p[1].every((q) => q[1] >= r.top)), r);
  check('all ten go down by the opening and hold it there', r.low === 10 && r.off.filter((d) => d < 5).length >= 8, r);
  check('they are in that cave\'s place, not on a front', r.place.length === 1 && r.place[0] === 'cave', r.place);
  check('an enemy in the cave is beaten', r.beat === true && r.left >= 8, r);
  check('a line begun in the cave and clicked on above it stays in the cave', Array.isArray(r.mix) && r.mix.every((v) => v >= r.top), r.mix);
}

// 4. A push down into a cave, and back up.
if (want(4)) {
  const r = run(mk(), `flat(); supply(24, 60); const us = put(0, 12, C.x - 10, C.y + 7, MIX), y = C.y + k, g = agById(give('adv', us, [[C.x - 4, y - 2], [C.x + 5, y - 2]])), o = { top: S.ug.k }; if (!g) return o; sec(2);
    o.lane = g.ord.lanes.map((l) => [l[0], l[l.length - 1]]); o.n = g.ord.lanes.length; o.climb = g.ord.lanes.every((l) => l.some((p, q) => q && !ugSame(p[1], l[q - 1][1]) && tIdx(p[0], p[1]) === O[1] && tIdx(l[q - 1][0], l[q - 1][1]) === O[0])); o.len = cmdWayLen(g.ord.lanes[0]);
    o.say = agDoing(g); o.t = sec(200, () => g.ord.ph === 'line'); o.ph = g.ord.ph; sec(15); o.low = low(us); o.off = us.map((u) => off(g.ord.fit.parts, u.x, u.y));
    give('adv', [], [[C.x - 14, 34], [C.x, 34]], 1, g.id); sec(2); o.up0 = g.ord.lanes.length; o.t2 = sec(220, () => g.ord.ph === 'line'); sec(12); o.low2 = low(us); o.off2 = us.map((u) => off(g.ord.fit.parts, u.x, u.y)); o.end = agDoing(g); return o;`);
  check('one way down, by the opening, its length what is walked', r.n === 1 && r.climb && r.len < 60, r);
  check(`they get there and hold it ("${r.end}")`, r.t === true && r.low === 12 && r.off.filter((d) => d < 5).length >= 10, r);
  check('and back up to a line on the surface', r.t2 === true && r.low2 === 0 && r.off2.filter((d) => d < 5).length >= 10, r);
}

// 5. Through a cave only where there is no other way.
if (want(5)) {
  // (a wall right across the surface, with a gap far to the west; a second opening of the cave beyond the wall)
  const r = run(mk(), `const o = {}; for (const gap of [1, 0]) { flat(); supply(C.x, 62); const f = ugTiles(C).filter((t) => S.cave[t] === 1 && walkable(t)).sort((a, b) => a - b)[2], up = f - k * S.W, wy = ((up / S.W) | 0) + 3; S.tunN++; S.tunnels.push({ id: S.tunN, o: -1, nat: 1, p: [up, f], d: 2, acc: 0, fu: 0, a: 0, b: 0, op: 1, rd: 0, rl: 0, cv: null, u: 0, sp: 0, h: {} }); S.tunnels = S.tunnels.slice(); tunChanged();
    paint(0, wy, S.W - 1, wy + 1, 'rock'); if (gap) paint(3, wy, 6, wy + 1, 'ground'); ready(); const us = put(0, 10, C.x - 6, wy + 9, MIX), g = agById(give('adv', us, [[C.x - 8, wy - 8], [C.x + 5, wy - 8]])); if (!g) { o['no' + gap] = 1; continue; } sec(2);
    const q = o['g' + gap] = { climbs: g.ord.lanes.map((l) => l.filter((p) => ugRow(p[1])).length), n: g.ord.lanes.length, wy, O: O.map((t) => [t % S.W, (t / S.W) | 0]) }; let down = 0; q.t = sec(260, () => { down = Math.max(down, low(us)); return g.ord.ph === 'line'; }); q.down = down; sec(15); q.over = us.filter((u) => !u.dead && u.y < wy).length; } return o;`);
  const a = r.g1 || {}, b = r.g0 || {};
  check('with a gap in the wall: round by it, nobody in the cave', a.climbs && a.climbs.every((n) => n === 0) && a.t === true && a.down === 0 && a.over === 10, r);
  check('with none: one way, through the cave, and all of them over', b.n === 1 && b.climbs[0] > 0 && b.t === true && b.over === 10, r);
}

// 6. Saved on the way down.
if (want(6)) {
  const r = run(mk(), `flat(); supply(24, 60); const us = put(0, 12, C.x - 10, C.y + 7, MIX), y = C.y + k, g = agById(give('adv', us, [[C.x - 4, y - 2], [C.x + 5, y - 2]])), o = { h: [] }; o.on = sec(120, () => low(us) > 2 && low(us) < 10);
    const s = serializeGame(), h = []; for (let q = 0; q < 8; q++) { sec(5); h.push(hashState() >>> 0); } o.a = h; deserializeGame(s); const h2 = []; for (let q = 0; q < 8; q++) { sec(5); h2.push(hashState() >>> 0); } o.b = h2; return o;`);
  check('saved with half of them down, loaded, it goes on the very same', r.on === true && JSON.stringify(r.a) === JSON.stringify(r.b), r);
}

// 7. A special unit, and robots riding.
if (want(7)) {
  const r = run(mk(), `const run = contNewRun({ seed: 11, callsign: 1, difficulty: 'normal' }), t = CONT_MAP.ix.redwash, side = run.sides.findIndex((s) => s.cs === 0);
    run.groups = [{ id: 1, side: 0, at: t, stars: 2, xp: 0 }, { id: 2, side, at: t, stars: 2, xp: 0 }]; Object.assign(run.t[t], { owner: side, fort: 0, murmur: 0, res: null }); newGame({ ...contBattleOptions(run, contNewBattle(run, t, 'assault', [0, side], side, { 0: [1], [side]: [2] }, {})) }); for (const P of S.players) P.ai = false;
    for (const u of S.bots) { u.inside = 0; killBot(u, true); } S.bots = S.bots.filter((u) => !u.dead); S.critters = []; S.contingency.waves = S.contingency.waves.map(() => 0);
    const A = getE(S.players[0].lander), B = getE(S.players[1].lander), n = dist(A.x, A.y, B.x, B.y), at = (d) => [A.x + (B.x - A.x) * d / n, A.y + (B.y - A.y) * d / n];
    for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) { const t = tIdx(i, j); if (dist2(i, j, A.x, A.y) < 900) { S.elev[t] = 0; S.ramp[t] = 0; if (!S.bAt[t]) { S.terrain[t] = T_GROUND; S.res[t] = 0; S.amt[t] = 0; S.road[t] = 0; } } } ready();
    const [x, y] = at(9), us = put(0, 8, x, y), q = put(0, 1, x, y, 'crucible')[0], [lx, ly] = at(16), nx = (B.y - A.y) / n, ny = -(B.x - A.x) / n, P = [[Math.round(lx - nx * 7), Math.round(ly - ny * 7)], [Math.round(lx + nx * 7), Math.round(ly + ny * 7)]];
    const g = agById(give('line', us.concat(q), P)), o = { men: cmdMen(g), all: agMembers(g).length }; o.max = 0; sec(45, () => { if (q.task && q.task.type === 'hold' && q.task.cx !== undefined) o.max++; }); o.task = q.task; o.alive = !q.dead; o.grp = q.grp === g.id;
    o.off = us.map((u) => off(g.ord.fit.parts, u.x, u.y)); o.sp = off(g.ord.fit.parts, q.x, q.y); o.back = dist(q.x, q.y, A.x, A.y) < Math.max(...us.map((u) => dist(u.x, u.y, A.x, A.y)));
    // (robots riding: they are where their carrier is, not where they got on, nor at its garage)
    const V = us[0], W = addBot(0, 'carrier', Math.round(at(3)[0]), Math.round(at(3)[1])); o.type = W && W.type; W.aboard = [V.id]; V.inside = A.id; V.ferryWait = { ferry: W.id, car: 1 }; o.ride = agWhere(V); o.want = [W.x, W.y]; V.ferryWait = null; o.home = agWhere(V); o.wantHome = [A.x + 0.5, A.y + 0.5]; return o;`);
  check('a special unit is in the army but counted in no line, and has no place there', r.all === 9 && r.men === 8 && r.max === 0 && r.grp && r.alive, r);
  check('the others hold the line; it keeps near, behind them', r.off.filter((d) => d < 5).length >= 7 && r.sp < 16 && r.back, r);
  check('a robot riding a Troop Carrier is where that is; one in a building, there', JSON.stringify(r.ride) === JSON.stringify(r.want) && JSON.stringify(r.home) === JSON.stringify(r.wantHome), r);
}

// 8. Push at a target in a cave, and Harass.
if (want(8)) {
  const r = run(mk(), `const o = {}; flat(); supply(24, 60); let us = put(0, 10, C.x - 8, C.y + 6, MIX), g = agById(give('push', us, [[C.x, C.y + k]])); o.t = sec(150, () => g.ord.ph === 'keep'); sec(10); o.say = agDoing(g); o.low = low(us); o.d = us.map((u) => dist(u.x, u.y, C.x, C.y + k));
    for (const goal of ['push', 'harass']) { flat(); supply(24, 60); const D = addBuilding(1, 'depot', C.x, C.y + k - 1, true); ready(); us = put(0, 10, C.x - 8, C.y + 6, MIX); g = agById(give(goal, us, [[D.x, D.y, D.id]])); const q = o[goal] = { ok: !!g }; if (g) { let m = 0; q.t = sec(240, () => { m = Math.max(m, low(us)); return !getE(D.id) || getE(D.id).owner !== 1; }); q.low = m; q.say = agDoing(g); q.left = us.filter((u) => !u.dead).length; } } return o;`);
  check('told to take a spot in the cave, they go down and hold it', r.t === true && r.low === 10 && r.d.filter((d) => d < 7).length >= 8, r);
  check('a rival\'s Depot down there is pushed at and falls', r.push.t === true && r.push.low >= 5 && r.push.left >= 9, r);
  check('and raided by a Harass commander', r.harass.t === true && r.harass.low >= 2, r);
}

// 9. The rock between the surface and the caves: rows of the grid, but no place on the map.
if (want(9)) {
  const r = run(mk(), `flat(); supply(24, 60); const us = put(0, 8, L.x, L.y - 5, MIX), o = { rows: [S.H, k, S.ug.rows], err: [], in: 0, edge: 0, words: [] }; for (let y = S.H - 2; y < S.ug.rows; y += y > S.H + 8 && y < k - 3 ? 5 : 1) for (const x of [0, 10, 25, S.W - 1]) { try { const F = cmdFrontAt(0, x, y, 10, 0); if (y < S.H) { if (F) o.edge++; } else if (y < k && F) o.in++; cmdFit(0, [[x, y], [Math.min(S.W - 1, x + 9), y]], 10, 'line', 0); } catch (e) { o.err.push([x, y, e.message]); } }
    for (const y of [S.H, S.H + 3, k - 1]) for (const [goal, p] of [['front', [[10, y]]], ['line', [[10, y], [20, y]]], ['line', [[10, S.H - 3], [20, y]]], ['adv', [[10, y], [20, y]]], ['push', [[10, y]]], ['harass', [[10, y]]]]) o.words.push(give(goal, us, p)); o.n = S.agroups.length; return o;`);
  check(`a front, a line, a push or a raid in the rock between the surface and the caves (rows ${r.rows[0]} to ${r.rows[1] - 1}): refused with words, nothing thrown`, !r.err.length && r.in === 0 && r.words.every((w) => w === 'That is off the map.') && r.n === 0, r);
}

// 10. The path you drew, down into a cave.
if (want(10)) {
  const r = run(mk(), `const o = {}, flatXY = (t) => [t % S.W, (t / S.W) | 0], draw = (us, pts, T, tb = 0) => applyOrder(0, 'cmdSet', [0, ids(us), 'push', [T], tb, 1, pts]);
    const near = (w, p, r = 3) => w.some((q) => ugSame(q[1], p[1]) && dist(q[0], q[1], p[0], p[1]) <= r);
    const go = (pts, T) => { const us = put(0, 10, 24, 56, MIX); ready(); sec(1); const id = draw(us, pts, T), g = agById(id); if (!g) return { id }; const q = { m: g.ord.m, way: g.ord.way, dw: g.ord.dw, at: [] }; const s0 = serializeGame(), h = hashState() >>> 0; sec(5); const a = hashState() >>> 0; deserializeGame(s0); q.same = h === hashState() >>> 0; sec(5); q.same = q.same && a === hashState() >>> 0; const G = agById(id); q.t = sec(260, () => { if (G.ord.ph === 'go' && S.tick % 30 === 0) { const m = cmdMiddle(agMembers(G)); q.at.push([Math.round(m.x), Math.round(m.y)]); } return G.ord.done; }); q.low = low(agMembers(G)); q.n = agMembers(G).length; q.dw2 = G.ord.dw; return q; };
    flat(); supply(24, 60); const top = flatXY(O[0]), bot = flatXY(O[1]), T = [C.x, C.y + k]; o.pts = { top, bot, T }; const side = [top[0] > 25 ? 12 : S.W - 12, top[1] - 4];
    o.side = side; o.both = go([[24, 55], side, top, bot, T], T); o.both.by = [near(o.both.at.concat(o.both.way), side, 4), near(o.both.way, T, 14), o.both.way.filter((p) => ugRow(p[1])).length];
    flat(); supply(24, 60); o.cave = go([bot, T], T);
    flat(); for (const c of S.ug.c) c.kn = [0, 0]; ready(); o.dark = go([bot, T], [24, 20]);
    return o;`);
  check('over the surface by the side it was drawn, down the opening, and on through the cave', r.both.dw === 1 && r.both.by[0] && r.both.by[2] >= 1 && r.both.t === true && r.both.low >= 8 && r.both.dw2 === 1, r);
  check('drawn in the cave alone: they come to it from above', r.cave.dw === 1 && r.cave.t === true && r.cave.low >= 8, r.cave);
  check('saved on it and loaded, the same', r.both.same && r.cave.same, r);
  check('through a cave you do not know: refused with words', typeof r.dark.id === 'string' && /do not know that cave/.test(r.dark.id), r.dark);
}

// 11. The path you drew round a lake, guns on the far bank.
if (want(11)) {
  const r = run(Object.assign(mk(), { TXT: gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures', 'lake-and-guns.json.gz'))).toString() }), `deserializeGame(TXT); S.players[1].aiT = 1e9; const g = agList(0)[0], us = agMembers(g), E = S.buildings.find((b) => b.owner === 1 && b.type === 'outpost' && !b.dead && b.x === 10), o = { n: us.length, at: [] },
    P = [[26, 33], [20, 34], [20, 35], [18, 35], [18, 36], [16, 36], [16, 37], [12, 37], [10, 33], [10, 29]], off = (x, y) => { let d = 1e9; for (let k = 1; k < P.length; k++) d = Math.min(d, cmdSegDist2(x, y, P[k - 1][0] + 0.5, P[k - 1][1] + 0.5, P[k][0] + 0.5, P[k][1] + 0.5)); return Math.sqrt(d); };
    o.id = applyOrder(0, 'cmdSet', [g.id, [], 'push', [[10, 29]], E.id, 2, P]); o.way = g.ord.way; o.sub = g.ord.sub;
    sec(40, () => { const q = g.ord; if (S.tick % 30 === 0 && (q.ph === 'go' || q.ph === 'strike')) { const m = cmdMiddle(us.filter((u) => !u.dead && !u.inside && u.task && u.task.go)); if (m.x > 0) o.at.push([Math.round(m.x * 10) / 10, Math.round(m.y * 10) / 10, q.ph]); } return q.ph === 'back' || E.dead || E.owner === 0; });
    o.off = Math.max(...o.at.map((p) => off(p[0], p[1]))); return o;`);
  check('round the south of the lake to its end, though the guns by the target are over the lake', r.n === 20 && typeof r.id === 'number' && r.off <= 4 && r.at.some((p) => p[0] < 14.5 && p[1] > 35), r);
}

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);

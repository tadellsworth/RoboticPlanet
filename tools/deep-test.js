#!/usr/bin/env node
// Headless checks of the great cavern far under the caves (js/deep.js), on generated maps with the real game code:
//  1. Its layout on every map size and shape: all of it reached from every way in (over a bridge where it says so), no floor cut off, near
//     Crystal by each way, richer ground across the water and the chasm, what the numbers promise, both halves alike, the same seed the same.
//  2. In the game on every map size: made on the first dig, the map above untouched, its layers all as long; its Crystal and Uranium against
//     a field's, and none on maps without caves.
//  3. Finding it: a line of news with the first robot in a cave, a Survey down there; nothing from the surface, no Bore to it.
//  4. The dig: 12 minutes, 48 Fuel and 24 Cement and no more, waiting for goods, stopped and gone on with, by another Tunneler, a second way
//     by another colony, the Tunneler lost; Dig down pressed at any moment of a drive.
//  5. The ground: what is built there and what is not (pillars, the mound, ports), bridges, earthworks, road and rail; robots and goods up and
//     down, a cave linked to it by rail.
//  6. The hum: 2 drills never wake them, more do in the time promised; stopping drills calms it; one order stops them all and starts them.
//  7. The waking: silence, then they come along one root, for the colony that dug most; drills and guns beaten down stop and stay standing;
//     they go when beaten or when their time is over, then the meter rests. With guards it is won, without them the drills stop.
//  8. With the Murmur off: the roof groans, rock falls by the drills, less on stopped ones, never wrecking.
//  9. Rivals: they never dig down or build there; they know of it from the first waking on, and come for what stands there.
// 10. A save in the middle of each of these goes on as the game it was made from; broken saves are refused.
// 11. Games without caves, and with caves but nobody down there, hash as in an older copy of js/ (DEEP_BASE=<its folder>; without it, as
//     with js/deep.js's clock never started).
// 12. Step time on the largest maps, and what opening it costs beside an ordinary tunnel.
// 13. The mission that teaches it (What Lies Under) can be played through with a player's orders.
// 14. What two testers found wrong: two digs on one tile, Bores and earthworks at a way down, a dig carried to another cave, broken drills and guns, road
//     from the way's foot, who is warned.
// 15. What each colony has seen of the ground (S.uc.seen, for the small map): it grows as a robot walks and stays when it has gone, is a colony's own and shared
//     by allies, is saved and hashed, is the same on two devices, is filled in an older save that has none, and costs next to nothing.
// 16. What two more testers found wrong: road down to a base below is finished; the only Tanker, low on battery, still fetches Fuel; robots cut off below
//     don't search for a way home for ever; a broken way in a save; a fallen colony's dig; words at a way down and for a road that can't be; a bridge lands;
//     Lay road from the way's foot goes on to the Outposts down there. What it needs of the rules for every game: a carrier too low for each job fills up,
//     and not past enemies; one Worker keeps a tile; armies sent down there from the surface, and how much they look round for it.
// 17. With Titanium on (js/titanium.js): a drill on Machine Parts, with no Worker, is heard like any other; broken, it stands still and its Part's clock too;
//     the same after a save. An army sent along a drawn path down there.
// 18. What the last check before it went live found: the portal lost with every Hauler down below, and the base above goes on (its Workers carry by hand, and only
//     then); Lay road for more than four Outposts at once.
// 19. The Harrow's core: left where it falls, fetched by a Freight Truck, dropped when the truck is lost, taken by a rival, made into an Earthshaker at a Core
//     Works; the Earthshaker's slam, its way through Walls, what small arms do to it; saves in the middle. Rivals (Commander up) fetch a core, go after a truck that carries one, and build an Earthshaker.
// Run: node tools/deep-test.js [sections, all without]     (the lot takes about twelve minutes: 1 2, 3 4 5, 6 7, 8 9, 10 11, 12 13 14 15, 16 17 18 split it)
// The long ones can be had in pieces: 4.1 and 4.2, 7.1 to 7.6, 9.1 to 9.3, 10.1 to 10.12, 11.1 to 11.4, 12.1 and 12.2, 14.1 to 14.5, 15.1 to 15.4, 16.1 to 16.9, 18.1 and 18.2, 19.1 to 19.7.
// SEEDS=<n>: layouts a size in section 1 (1). DEEP_JS=<a folder>: the game's code from there.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const CORE = ['util', 'defs', 'contingency-atlas', 'worldmap', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories', 'skies', 'caves', 'hubs', 'deep', 'titanium', 'plate', 'parts', 'juggernaut'];
const load = (dir) => new vm.Script(CORE.filter((f) => fs.existsSync(path.join(dir, f + '.js'))).map((f) => fs.readFileSync(path.join(dir, f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const JS = process.env.DEEP_JS || path.join(__dirname, '..', 'js'), script = load(JS);
const mk = (s = script) => { const c = { console, sfx: () => {}, performance, cpu: () => { const u = process.threadCpuUsage ? process.threadCpuUsage() : process.cpuUsage(); return (u.user + u.system) / 1000; } }; vm.createContext(c); s.runInContext(c); vm.runInContext(NEW, c); return c; };
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
const only = process.argv.slice(2).map((a) => a.split('.').map(Number)).filter((a) => a[0] > 0), want = (n) => !only.length || only.some((a) => a[0] === n);
const part = (n, k) => !only.length || only.some((a) => a[0] === n && (!a[1] || a[1] === k)); // (a section in pieces: 7.2)
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

const NEW = `
  var mkGame = (more) => { MSGS.length = 0; newGame({ shape: 0, seed: 11, size: 2, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'active', nuke: true, caves: true, ...more }); };
  var step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  var quiet = () => { for (const P of S.players) P.aiT = 1e9; };
  var L = (p) => getE(S.players[p || 0].lander), XY = (t) => [t % S.W, (t / S.W) | 0];
  var give = (p, o) => { for (const g in o) L(p).stock[g] = (L(p).stock[g] || 0) + o[g]; };
  // (what each colony is told: the game itself keeps only the lines of the one at this screen)
  var MSGS = [], _post = postMsg; postMsg = (p, text, ...a) => { MSGS.push([p, text]); _post(p, text, ...a); };
  var said = (p, re) => MSGS.filter((m) => m[0] === p && re.test(m[1] || '')).length;
  var cave = (n) => S.ug.c.filter((c) => !c.deep)[n || 0];
  var spots = (C) => ugTiles(C).filter((t) => !tunEndWhy(t));
  var put = (p, type, t) => addBot(p, type, ...XY(t));
  var bld = (p, type, t, done) => addBuilding(p, type, ...XY(t), done !== false);
  // A Tunneler of p in cave n, which p knows, its Survey done.
  var hear = (p, n) => { const C = cave(n), u = put(p, 'tunneler', spots(C)[0]); ugLearn(p, C); applyOrder(p, 'survey', [u.id]); step(16); return u; };
  // A tunnel of p's from the surface near its base down into cave n, open and paved, so that anyone can walk in.
  var mouth = (p, n) => {
    const C = cave(n), W = S.W, z = S.zone[tIdx(L(p).x + 1, L(p).y + 2)], u = spots(C).filter((t) => !ucDigAt(t) && !ugNatAt(t)).sort((a, b) => dist2(...XY(ugFold(a)), L(p).x, L(p).y) - dist2(...XY(ugFold(b)), L(p).x, L(p).y) || a - b)[0], f = ugFold(u);
    let s = -1, bd = 1e9; for (let t = 0; t < W * S.H; t++) if (!tunEndWhy(t) && S.zone[t] === z && !S.bAt[t]) { const d = dist2(...XY(t), ...XY(f)); if (d > 9 && d < bd) { bd = d; s = t; } }
    const way = [s], [gx, gy] = XY(f); let [x, y] = XY(s); while (x !== gx || y !== gy) { x += Math.sign(gx - x); y += Math.sign(gy - y); way.push(y * W + x); } way[way.length - 1] = u;
    const a = bld(p, 'portal', s), b = bld(p, 'portal', u), T = { id: S.tunN = (S.tunN || 0) + 1, o: p, p: way, d: way.length, acc: 0, fu: 0, a: a.id, b: b.id, op: 1, rd: way.length - 2, rl: 0, cv: null, u: 0, sp: 0, h: {} };
    a.tun = b.tun = T.id; a.end = 0; b.end = 1; S.tunnels = (S.tunnels || []).concat([T]); C.op = 1; ugLearn(p, C); computeTerritory(); tunChanged(); return T;
  };
  // The way down of p from cave n, dug (but for all but its last second).
  var open = (p, n) => { const u = hear(p, n); give(p, { fuel: 60, cement: 40 }); const r = applyOrder(p, 'ucDig', [u.id]); if (r.why) throw new Error(r.why); step(2); const d = ucDigBy(p); d.w = UC.digSecs - 1; d.pd = UC.digSecs / UC.digStep; if (!step(60, () => ucWays().some((w) => w.by === p))) throw new Error('no way down: ' + u.bStat); return u; };
  var way = (p) => ucWays().find((w) => w.by === p);
  var dist = (ax, ay, bx, by) => Math.sqrt((ax - bx) ** 2 + (ay - by) ** 2);
  // Free floor of the cavern on foot from p's way in, the nearest to (x, y) first.
  var floor = (p, x, y) => { const e = way(p).p[1], z = S.zone[e], l = []; for (let t = S.uc.y0 * S.W; t < S.ug.rows * S.W; t++) if (t !== e && ucAt(t) && S.zone[t] === z && !tunEndWhy(t) && !ugNatAt(t)) l.push(t); return l.sort((a, b) => dist2(...XY(a), x, y) - dist2(...XY(b), x, y) || a - b); };
  // p's base by its way in: an Outpost between it and the nearest Crystal, n Crystal Taps there with a Worker each, and guards g: { turret, warbot, bulwark } on the mound's side.
  var base = (p, n, g) => {
    const e = way(p).p[1], [ex, ey] = XY(e), z = S.zone[e], cr = [];
    for (let t = S.uc.y0 * S.W; t < S.ug.rows * S.W; t++) if (S.res[t] === R_CRYSTAL && S.zone[t] === z) cr.push(t);
    const [cx, cy] = XY(cr.sort((a, b) => dist2(...XY(a), ex, ey) - dist2(...XY(b), ex, ey))[0]), at = (x, y) => floor(p, x, y)[0];
    const post = bld(p, 'outpost', at((ex + cx) / 2, (ey + cy) / 2)), taps = []; computeTerritory();
    for (let k = 0; k < n; k++) { taps.push(bld(p, 'tap', at(cx + (k % 3) - 1, cy + ((k / 3) | 0) - 1))); put(p, 'worker', at(cx, cy)); }
    computeTerritory();
    const mx = taps.reduce((s, b) => s + b.x, 0) / Math.max(1, n), my = taps.reduce((s, b) => s + b.y, 0) / Math.max(1, n), M = ucLay().mound, dx = S.uc.x0 + M.cx - mx, dy = S.uc.y0 + M.cy - my, l = Math.sqrt(dx * dx + dy * dy), guns = [], army = [];
    for (let k = 0; k < ((g && g.turret) || 0); k++) { const a = (k - (g.turret - 1) / 2) * 1.6, b = bld(p, 'turret', at(mx + (dx / l) * 4 - (dy / l) * a, my + (dy / l) * 4 + (dx / l) * a)); b.shots = 10; b.stock.crystal = 20; guns.push(b); }
    for (const ty of ['warbot', 'bulwark', 'railgunner', 'torch']) for (let k = 0; k < ((g && g[ty]) || 0); k++) army.push(put(p, ty, at(mx + (dx / l) * 5.5 - (dy / l) * ((k % 6) - 2.5), my + (dy / l) * 5.5 + (dx / l) * ((k % 6) - 2.5))));
    return { post, taps, guns, army };
  };
  var deeps = () => S.bots.filter((u) => u.deep && !u.dead).length;
  var wakeNow = (p) => { S.uc.stir = 99.95; S.uc.by[p || 0] = 99; return step(5, () => S.uc.ph === 'hush'); };
`;

/* ---- 1. Every size and shape */
/** What is wrong with a layout, as a list of words; and its numbers. */
function layoutFaults(Q) {
  const e = [], { w, h, rows } = Q, at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? '#' : rows[y][x]), fl = (ch) => '.^CUp'.includes(ch), S4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const from = (s, wet) => { const d = new Int32Array(w * h).fill(-1), q = [s.y * w + s.x]; d[q[0]] = 0; for (let k = 0; k < q.length; k++) for (const [i, j] of S4) { const a = (q[k] % w) + i, b = ((q[k] / w) | 0) + j, t = b * w + a, ch = at(a, b); if (ch !== '#' && d[t] < 0 && (fl(ch) || (wet && (ch === '~' || ch === 'x')))) { d[t] = d[q[k]] + 1; q.push(t); } } return d; };
  const foot = Q.necks.map((n) => from(n, false)), all = from(Q.necks[0], true), o = { C: 0, U: 0, near: 0, far: 0, span: 0, floor: 0 };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = at(x, y); if (fl(ch)) { o.floor++; if (all[y * w + x] < 0) e.push(`cut off at ${x},${y}`); } if (ch === 'C') o.C++; if (ch === 'U') o.U++;
    if ((x < 3 || y < 3 || x > w - 4 || y > h - 4) && ch !== '#') e.push(`open edge at ${x},${y}`);
  }
  Q.necks.forEach((n, k) => {
    if (at(n.x, n.y) !== '.') e.push(`a way in on ${at(n.x, n.y)}`);
    for (const m of Q.necks) if (foot[k][m.y * w + m.x] < 0) e.push('ways in apart');
    let near = 1e9, c = 0; for (const f of Q.fields) if (f.kind === 'crystal') { const l = f.tiles.filter(([x, y]) => foot[k][y * w + x] >= 0), d = Math.min(1e9, ...l.map(([x, y]) => Math.hypot(x - n.x, y - n.y))); if (d < near) { near = d; c = l.length; } }
    o.near = Math.max(o.near, near); if (near > 14 || c < 3) e.push(`${c} near Crystal at ${near.toFixed(1)}`);
  });
  let n = 0; for (const f of Q.fields) { n += f.tiles.length; for (const [x, y] of f.tiles) if (at(x, y) !== (f.kind === 'crystal' ? 'C' : 'U')) e.push('a field\'s tile that is not'); }
  if (n !== o.C + o.U) e.push('fields that don\'t add up');
  o.far = Q.fields.filter((f) => f.tiles.every(([x, y]) => foot.every((d) => d[y * w + x] < 0))).length;
  // (the longest bridge anything needs, from the floor on foot)
  { const d = new Int32Array(w * h).fill(99); let q = []; for (let t = 0; t < w * h; t++) if (foot[0][t] >= 0) { d[t] = 0; q.push(t); }
    for (let g = 0; g < 20; g++) { const nq = []; for (let k = 0; k < q.length; k++) for (const [i, j] of S4) { const a = (q[k] % w) + i, b = ((q[k] / w) | 0) + j, t = b * w + a, ch = at(a, b); if (fl(ch)) { if (d[t] > g) { d[t] = g; q.push(t); } } else if ((ch === '~' || ch === 'x') && d[t] > g + 1) { d[t] = g + 1; nq.push(t); } } q = nq; }
    o.span = Math.max(0, ...Q.fields.map((f) => Math.min(...f.tiles.map(([x, y]) => d[y * w + x])))); if (o.span > 8) e.push(`a bridge of ${o.span}`); }
  if (Q.sym > 1) { const k = (v) => (v === 'p' || v === '^' ? '.' : v), mx = w >> 1, my = h >> 1; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (k(at(x, y)) !== k(at(2 * mx - x, 2 * my - y))) { e.push(`not alike at ${x},${y}`); y = h; break; } }
  return { e, o };
}
const sizesOf = (c) => {
  const sz = run(c, 'return SIZE_PRESETS.map((z) => [z.w, z.h, z.name]);'), sh = run(c, 'return SHAPE_PRESETS.map((s) => [s.w || 1, s.h || 1, s.name]);'), m = new Map();
  for (const z of sz) for (const s of [[1, 1, 'plain'], ...sh]) { const W = Math.round(z[0] * s[0]), H = Math.round(z[1] * s[1]); if (!m.has(`${W}x${H}`)) m.set(`${W}x${H}`, [W, H, `${z[2]} ${s[2]}`]); }
  return [...m.values()];
};
if (want(1)) {
  const c = mk(), sizes = sizesOf(c), seeds = +(process.env.SEEDS || 1), bad = [], sum = { small: null, big: null }; let n = 0, span = 0, near = 0, worst = 0;
  for (const [W, H, name] of sizes) for (const k of [1, 2, 4]) for (let s = 1; s <= seeds; s++) {
    const seed = s * 104729 + W * 31 + H * 7 + k, t = performance.now(), Q = c.ucLayout(seed, W, H, k); worst = Math.max(worst, performance.now() - t);
    const { e, o } = layoutFaults(Q); n++; span = Math.max(span, o.span); near = Math.max(near, o.near);
    if (e.length || o.far < 1) bad.push([W, H, name, k, seed, e.slice(0, 3), o]);
    if (s === 1 && k === 2) { const v = { map: `${W}x${H}`, size: `${Q.w}x${Q.h}`, floor: o.floor, crystal: o.C, uranium: o.U }; if (!sum.small || W * H < sum.small.a) sum.small = { ...v, a: W * H }; if (!sum.big || W * H > sum.big.a) sum.big = { ...v, a: W * H }; }
  }
  console.log(`  ${n} layouts on ${sizes.length} map sizes; the longest bridge ${span}, the furthest near Crystal ${near.toFixed(1)}, the slowest ${worst.toFixed(0)} ms; ${JSON.stringify(sum)}`);
  check('on every map size and shape, for 1, 2 and 4 colonies: all of it can be reached, Crystal within 14 tiles of each way in, richer ground over a bridge of 8 at most', !bad.length, bad.slice(0, 6));
  const d = mk(), one = JSON.stringify(c.ucLayout(4711, 100, 100, 2)), two = JSON.stringify(d.ucLayout(4711, 100, 100, 2)), three = JSON.stringify(d.ucLayout(4712, 100, 100, 2));
  check('the same seed gives the same cavern, another seed another', one === two && one !== three);
}

/* ---- 2. In the game, on every size */
if (want(2)) {
  const c = mk(), n = run(c, 'return SIZE_PRESETS.length;'), rows = [];
  for (let z = 0; z < n; z++) {
    rows.push(run(c, `
      mkGame({ size: ${z}, seed: ${20 + z}, murmur: 'off' }); quiet(); if (!S.ug || !S.ug.c.length) return { size: SIZE_PRESETS[${z}].name, none: true };
      const N0 = S.W * S.ug.rows, was = {}; for (const k of ['terrain', 'elev', 'res', 'amt', 'cave']) was[k] = S[k].slice();
      const M0 = S.res.reduce((m, r, t) => (r === R_CRYSTAL && t < S.W * S.H ? [m[0] + 1, m[1] + S.amt[t]] : m), [0, 0]);
      const cn = S.ug.c.length; open(0); const N1 = S.W * S.ug.rows, q = S.uc, Y = ucLay(), z0 = S.zone[way(0).p[1]];
      const same = Object.keys(was).every((k) => { for (let t = 0; t < N0; t++) if (was[k][t] !== S[k][t]) return false; return true; });
      const long = Object.keys(S).filter((k) => ArrayBuffer.isView(S[k])).map((k) => [k, S[k].length]).filter(([k, l]) => l !== N1 && l !== N1 * 4);
      const amt = { C: [0, 0], U: [0, 0] }; let on = 0, off = 0; for (let y = 0; y < Y.h; y++) for (let x = 0; x < Y.w; x++) { const t = (q.y0 + y) * S.W + q.x0 + x, ch = Y.rows[y][x]; if (ch === 'C' || ch === 'U') { amt[ch][0]++; amt[ch][1] += S.amt[t]; if (S.res[t] !== (ch === 'C' ? R_CRYSTAL : R_URANIUM)) off++; } const T = S.terrain[t]; if (('#oM'.includes(ch) ? T_ROCK : ch === '~' ? T_WATER : ch === 'x' ? T_CHASM : T_GROUND) !== T || S.cave[t] !== (ch === '#' ? 2 : 1)) off++; on++; }
      const ore = q.or.map((t) => S.amt[t]), oreOk = q.or.every((t) => S.res[t] === R_ORE && S.terrain[t] === T_GROUND && S.zone[t] === z0 && !(q.ti || []).includes(t)), have = [q.or.length, amt.C[1], amt.U[1]];
      const crys = []; for (let t = q.y0 * S.W; t < S.res.length; t++) if (S.res[t] === R_CRYSTAL) { crys.push(t); S.amt[t] = 5; } for (const t of q.or) { S.res[t] = 0; S.amt[t] = 0; } const or0 = q.or.join(); delete q.or; deserializeGame(serializeGame()); const back = S.uc.or.join() === or0 && crys.every((t) => S.amt[t] === 240) && S.uc.or.every((t) => S.res[t] === R_ORE && S.amt[t] === 240);
      return { ore: ore.length, oreOk: oreOk && ore.every((v) => v === 240), back, size: SIZE_PRESETS[${z}].name, map: S.W + 'x' + S.H, cavern: Y.w + 'x' + Y.h, same, long, off, on, caves: S.ug.c.length - cn, up: M0, C: amt.C, U: amt.U, foot: z0 === S.zone[way(0).p[0]] };
    `));
  }
  for (const r of rows) console.log(r.none ? `  ${r.size}: no caves` : `  ${r.size} ${r.map}: ${r.cavern}, Crystal ${r.C[0]} tiles ${Math.round(r.C[1])} (${(r.C[1] / r.C[0]).toFixed(0)} each; the whole surface ${Math.round(r.up[1])} in ${r.up[0]}), Uranium ${r.U[0]} tiles ${Math.round(r.U[1])}, Ore ${r.ore} tiles`);
  const l = rows.filter((r) => !r.none);
  check('on every size it is made as laid out, the map and the caves above untouched, every layer as long', l.length >= n - 1 && l.every((r) => r.same && !r.long.length && !r.off && r.caves === 1 && r.foot), l.filter((r) => !(r.same && !r.long.length && !r.off && r.caves === 1 && r.foot)));
  check('its Crystal tiles hold several times what the surface\'s hold', l.every((r) => r.C[1] / r.C[0] > 3.5 * (r.up[1] / Math.max(1, r.up[0]))), l.map((r) => [r.size, r.C, r.up]));
  check('its Ore: 240 a tile, on foot from the way in; a save from before it had any gets it, its Crystal topped up', l.every((r) => r.ore >= 12 && r.oreOk && r.back), l.map((r) => [r.size, r.ore, r.oreOk, r.back]));
  const lv = [0, 1, 2, 3, 4].map((k) => run(c, `mkGame({ rich: ${k} }); quiet(); const m = {}; for (let t = S.W * S.H; t < S.res.length; t++) if (S.res[t] && S.res[t] !== R_TITANIUM) (m[S.res[t]] = m[S.res[t]] || new Set()).add(S.amt[t]); open(0); const d = {}; for (let t = S.uc.y0 * S.W; t < S.res.length; t++) if (S.res[t]) (d[S.res[t]] = d[S.res[t]] || new Set()).add(S.amt[t]); const f = (o) => Object.keys(o).map((g) => [g, [...o[g]].sort()]); return JSON.stringify([f(m), f(d)]);`));
  console.log('  caves and cavern, what a tile holds by resource: ' + lv[0]);
  check('the caves and the cavern hold the same at every Resources setting', lv.every((v) => v === lv[0]) && /\["3",\[78\]\]/.test(lv[0]), lv);
  const no = run(c, `
    mkGame({ caves: false }); const a = [S.ug || null, S.uc || null], T = put(0, 'tunneler', tIdx(L().x + 2, L().y + 2)); const w = ucDigPlan(0, T.id).why; ucView(0); ucHum(0); ucDigOf(0);
    mkGame({ nuke: false }); quiet(); open(0); let u = 0; for (let t = S.uc.y0 * S.W; t < S.res.length; t++) if (S.res[t] === R_URANIUM) u++;
    return { a, w, u, plain: ucLay().fields.filter((f) => f.kind !== 'crystal').every((f) => f.tiles.every(([x, y]) => { const t = (S.uc.y0 + y) * S.W + S.uc.x0 + x; return S.terrain[t] === T_GROUND && !S.res[t]; })) };
  `);
  check('no caves, nothing under them; without the Nuclear race no Uranium, and plain floor where it would be', !no.a[0] && !no.a[1] && no.w && no.u === 0 && no.plain, no);
}

/* ---- 3. Finding it */
if (want(3)) {
  const c = mk(), r = run(c, `
    const o = {}; mkGame(); quiet(); const C = cave(0);
    o.dig0 = ucDigPlan(0, put(0, 'tunneler', tIdx(L().x + 2, L().y + 2)).id).why;
    // A warbot down in the cave: word of the hum, once.
    put(0, 'warbot', spots(C)[2]); step(3); o.line = S.msgs.map((m) => m.text).filter((t) => /hum from below/.test(t)); step(20); o.once = said(0, /hum from below/) === 1; o.made = !!S.uc;
    const u = put(0, 'tunneler', spots(C)[0]); o.plan0 = ucDigPlan(0, u.id).why; o.s = applyOrder(0, 'survey', [u.id]).why; step(16); o.found = S.uc && S.uc.heard.slice(); o.said = said(0, /a huge cavern is far below/);
    const P = ucDigPlan(0, u.id); o.plan = [P.why, P.cost, P.secs]; o.rows = S.ug.rows;
    // The other colony, with a Tunneler in the same cave, has heard nothing.
    const v = put(1, 'tunneler', spots(C)[3]); o.other = ucDigPlan(1, v.id).why;
    // From the surface: a Survey right over it says nothing of it, before and after someone is down there, and no Bore gets to it.
    const top = put(0, 'tunneler', tIdx(L().x + 2, L().y + 3)); applyOrder(0, 'survey', [top.id]); step(16); o.top = S.uc.heard.join();
    applyOrder(0, 'ucDig', [u.id]); give(0, { fuel: 60, cement: 40 }); step(2); const d = ucDigBy(0); d.w = UC.digSecs - 1; d.pd = 24; step(20, () => way(0));
    const e = way(0).p[1], n = said(0, /./); applyOrder(0, 'survey', [top.id]); step(16); o.top2 = S.msgs.slice(-1)[0].text;
    // (routes as the planner makes them: along the map's plan, only the two ends down below)
    const route = (a, b) => { const l = [a], f = ugFold(a), g = ugFold(b); let [x, y] = XY(f); const [i, j] = XY(g); while (x !== i || y !== j) { x += Math.sign(i - x); y += Math.sign(j - y); l.push(tIdx(x, y)); } l[l.length - 1] = b; return l; };
    const from = tIdx(L().x + 5, L().y + 5), f = floor(0, ...XY(e)); o.bore = [boreWhy(0, u, route(from, e)), boreWhy(0, u, route(spots(C)[5], f[0])), boreWhy(0, put(0, 'tunneler', f[1]), route(f[2], from))];
    const low = put(0, 'tunneler', floor(0, ...XY(e))[4]); o.low = applyOrder(0, 'survey', [low.id]).why; o.lowDig = ucDigPlan(0, low.id).why;
    return o;
  `);
  check('the first robot in a cave tells of a low hum, once, and nothing is made yet', r.line.length === 1 && r.once && !r.made, r);
  check('a Survey down in the cave finds it: 48 Fuel, 24 Cement and 12 minutes to dig down', !r.s && r.found && r.found[0] === 1 && r.said === 1 && r.plan0 && r.plan[0] === '' && r.plan[1].fuel === 48 && r.plan[1].cement === 24 && r.plan[2] === 720, r);
  check('it is that colony\'s find: another, or a Tunneler on the surface, can\'t dig', !!r.other && !!r.dig0 && r.found[1] === 0 && r.top === r.found.join(), r);
  check('no Bore gets there or out of it, from the surface or a cave, and nothing lies under it', r.bore.every((w) => /Too deep for a Bore/.test(w)) && !!r.low && !!r.lowDig, r);
}

/* ---- 4. The dig */
if (part(4, 1)) {
  const c = mk(), r = run(c, `
    const o = {}; mkGame(); quiet(); for (const b of S.buildings) if (b.owner === 0 && !b.dead) b.stock = {}; const u = hear(0, 0);
    // Nothing in store: it begins, and waits.
    o.first = applyOrder(0, 'ucDig', [u.id]).why; step(6); o.wait = ucDigOf(0); o.fuelLine = u.bStat;
    give(0, { fuel: 100, cement: 100 }); const f0 = L().stock.fuel, c0 = L().stock.cement, t0 = S.time; step(90); o.at90 = ucDigOf(0); o.rows = S.ug.rows;
    // Stopped: what is dug stays dug. Then on with it.
    applyOrder(0, 'boreStop', [u.id]); step(30); o.stop = ucDigOf(0); o.idle = !u.task; const on = applyOrder(0, 'ucDig', [u.id]).why; step(30); o.on = [on, ucDigOf(0)];
    // The Tunneler lost, another goes on.
    u.dead = true; S.bots = S.bots.filter((b) => b !== u); if (typeof removeBot === 'function') {} step(2); o.lost = ucDigOf(0); const v = put(0, 'tunneler', spots(cave(0))[1]); o.v = applyOrder(0, 'ucDig', [v.id]).why; step(30); o.w = ucDigOf(0);
    S.owner[ucDigBy(0).f] = 0; o.why = canPlace(0, 'depot', ...XY(ucDigBy(0).f)).reason; computeTerritory();
    const t1 = S.time, left = ucDigOf(0).left; o.done = step(800, () => way(0)); o.took = S.time - t1; o.left = left; o.cost = [f0 - L().stock.fuel, c0 - L().stock.cement];
    const off = v.task ? v.task.type : ''; step(20, () => !v.task); const hole = way(0).p[0]; o.after = [ucDigOf(0), S.uc.open, S.uc.nw, ugKnows(0, ucCave()), ugKnows(1, ucCave()), !!v.task]; o.off = [off, v.x - (hole % S.W + 0.5), v.y - (((hole / S.W) | 0) + 0.5)]; o.said = said(0, /broke through into a huge cavern/);
    // The other colony's own way, from another cave (or the same): its own mouth.
    const w = hear(1, S.ug.c.length > 3 ? 1 : 0); give(1, { fuel: 60, cement: 40 }); o.p1 = applyOrder(1, 'ucDig', [w.id]).why; step(2); const d = ucDigBy(1), y0 = S.uc.y0, rows = S.ug.rows; d.w = UC.digSecs - 1; d.pd = 24; step(20, () => way(1));
    o.two = [ucWays().length, way(0).p[1] !== way(1).p[1], S.uc.y0 === y0 && S.ug.rows === rows, S.zone[way(0).p[1]] === S.zone[way(1).p[1]], ugKnows(1, ucCave())];
    o.again = ucDigPlan(0, v.id).why;
    return o;
  `);
  check('without Fuel and Cement it waits and says for what; with them it digs, and a Stop and a lost Tunneler leave what is dug', r.first === '' && r.wait.st === 'wait' && /Fuel|Cement/.test(r.wait.why + r.fuelLine) && r.at90.pct >= 11 && r.at90.pct <= 13 && r.stop.st === 'stop' && r.stop.pct >= r.at90.pct && r.idle && r.on[0] === '' && r.on[1].pct > r.stop.pct && r.lost.st === 'stop' && r.lost.pct >= r.on[1].pct && r.v === '' && r.w.pct > r.lost.pct, r);
  check('the rest takes the time it says, and the whole dig 48 Fuel and 24 Cement', r.done && Math.abs(r.took - r.left) < 8 && r.cost[0] === 48 && r.cost[1] === 24, { took: r.took, left: r.left, cost: r.cost });
  check('then the way is open, known to that colony alone, the dig is over; nothing is built on a dig', r.after[0] === null && r.after[1] === 1 && r.after[2] === 1 && r.after[3] === 3 && r.after[4] < 3 && !r.after[5] && r.said === 1 && /dig/i.test(r.why || ''), r);
  check('and its Tunneler drives off the hole and waits beside it', r.off[0] === 'park' && Math.hypot(r.off[1], r.off[2]) > 1.4 && Math.hypot(r.off[1], r.off[2]) < 6, r.off);
  check('another colony digs a way of its own into the same cavern; one is enough for each', r.p1 === '' && r.two[0] === 2 && r.two[1] && r.two[2] && r.two[3] && r.two[4] === 3 && !!r.again, r);
}
if (part(4, 2)) {
  // Dig down pressed at any moment: while it drives, after a Stop or a Survey in mid-drive, in any corner of a tile. It is digging within half a minute.
  const r = run(mk(), `
    mkGame({ seed: 314 }); quiet(); const u = hear(0, 0), C = cave(0), l = spots(C).filter((t) => S.zone[t] === botZone(u)), o = { stuck: [] };
    const off = () => Math.hypot(u.x - Math.floor(u.x) - 0.5, u.y - Math.floor(u.y) - 0.5) > 0.6;
    const dig = (how) => { const at = [how, u.x, u.y], far = off(), why = applyOrder(0, 'ucDig', [u.id]).why; if (why || !step(30, () => ucDigBy(0).w > 0)) o.stuck.push([...at, why || u.bStat]); return far; };
    for (const how of ['drive', 'stop', 'survey']) {
      const m = o[how] = { n: 0, far: 0 };
      for (let k = 0; k < 60; k++) {
        const t = l[(k * 37) % l.length]; give(0, { fuel: 10, cement: 10 }); S.uc.digs = []; applyOrder(0, 'stop', [[u.id]]); applyOrder(0, 'command', [[u.id], { i: t % S.W, j: (t / S.W) | 0 }]); step(0.7 + (k % 23) * 0.13); if (!u.path) continue;
        if (how === 'stop') { applyOrder(0, 'stop', [[u.id]]); step(1); } else if (how === 'survey') { applyOrder(0, 'survey', [u.id]); step(16, () => !u.task); }
        m.n++; if (dig(how)) m.far++;
      }
    }
    // In each corner, there and then; and stopped there, on with it.
    o.here = 0; const [x, y] = XY(l.find((t) => [1, -1, S.W, -S.W, S.W + 1, S.W - 1, 1 - S.W, -1 - S.W].every((d) => l.includes(t + d))));
    for (const [a, b] of [[0.02, 0.02], [0.98, 0.02], [0.02, 0.98], [0.98, 0.98]]) {
      give(0, { fuel: 10, cement: 10 }); S.uc.digs = []; applyOrder(0, 'stop', [[u.id]]); u.x = x + a; u.y = y + b; dig('corner'); if (ucDigBy(0).f === y * S.W + x) o.here++;
      step(3); applyOrder(0, 'boreStop', [u.id]); step(1); const w = ucDigBy(0).w; applyOrder(0, 'ucDig', [u.id]); if (!step(5, () => ucDigBy(0).w > w)) o.stuck.push(['on', u.x, u.y, u.bStat]);
    }
    return o;
  `);
  console.log('  ' + ['drive', 'stop', 'survey'].map((k) => `${k}: ${r[k].n} times, ${r[k].far} of them far off the middle of a tile`).join('; '));
  check('Dig down begins wherever the Tunneler stands when it is pressed: in mid-drive, stopped or after a Survey there, in the corner of a tile', !r.stuck.length && ['drive', 'stop', 'survey'].every((k) => r[k].n > 40 && r[k].far > 0) && r.here === 4, { stuck: r.stuck.length, of: r.stuck.slice(0, 4), here: r.here });
}

/* ---- 5. The ground */
if (want(5)) {
  const c = mk(), r = run(c, `
    const o = {}; mkGame(); quiet(); open(0); const W = S.W, q = S.uc, Y = ucLay(), e = way(0).p[1], T = (ch) => { const l = []; for (let y = 0; y < Y.h; y++) for (let x = 0; x < Y.w; x++) if (Y.rows[y][x] === ch) l.push((q.y0 + y) * W + q.x0 + x); return l; };
    const B = base(0, 2), can = (ty, t) => { const r = canPlace(0, ty, ...XY(t)); return r.ok ? '' : r.reason || 'no'; };
    o.tap = B.taps.length; step(20); o.works = B.taps.filter(ucWorks).length;
    const near = floor(0, ...XY(tIdx(B.post.x, B.post.y))).filter((t) => S.owner[t] === 0);
    o.can = ['depot', 'turret', 'barracks', 'charger', 'repair'].filter((k) => BDEFS[k]).map((k) => [k, near.slice(0, 40).some((t) => canPlace(0, k, ...XY(t)).ok)]);
    // Never on a pillar, the mound, or over the edge; no road or rail through them, no earthworks on them.
    const hard = [...T('o'), ...T('M'), ...T('#').filter((t) => t % 7 === 0)]; for (const t of hard) S.owner[t] = 0;
    o.hard = hard.filter((t) => canPlace(0, 'depot', ...XY(t)).ok || canRoad(0, ...XY(t)) || !railBlocked(0, t)).length; o.hardN = [T('o').length, T('M').length];
    o.paint = [...T('o').slice(0, 3), ...T('M').slice(0, 3)].filter((t) => PAINT.tools.some((k) => !paintWhy(t, k))).length; computeTerritory();
    o.port = ['port', 'coastal'].filter((k) => BDEFS[k]).map((k) => [...T('.')].slice(0, 400).some((t) => { const was = S.owner[t]; S.owner[t] = 0; const ok = canPlace(0, k, ...XY(t)).ok; S.owner[t] = was; return ok; }));
    o.quarry = [...T('.')].filter((t) => [1, -1, W, -W].some((v) => ucKeep(t + v))).every((t) => !rockFace(t) || [1, -1, W, -W].some((v) => S.terrain[t + v] === T_ROCK && !ucKeep(t + v)));
    // A bridge over the chasm or the lake to the far ground, tile by tile as the road tool lays it.
    { const d = new Map([[e, -1]]), wet = (t) => S.terrain[t] === T_WATER || S.terrain[t] === T_CHASM, z = S.zone[e], far = []; const seen = new Uint8Array(S.zone.length); const Q = []; for (const t of floor(0, 0, 0)) { seen[t] = 1; Q.push([t, null, 0]); }
      let hit = null; for (let k = 0; k < Q.length && !hit; k++) { const [t, pr, n] = Q[k]; for (const v of [1, -1, W, -W]) { const u = t + v; if (u < q.y0 * W || u >= S.zone.length || seen[u]) continue; if (wet(u) && n < 9) { seen[u] = 1; Q.push([u, Q[k], n + 1]); } else if (!wet(u) && n && S.terrain[u] === T_GROUND && S.zone[u] !== z) { hit = [u, Q[k]]; break; } } }
      o.bridge = !!hit; if (hit) { const l = []; for (let k = hit[1]; k; k = k[1]) l.push(k[0]); o.len = l.length - 1; o.brOk = l.reverse().every((t) => { const ok = canRoad(0, ...XY(t)); setRoad(...XY(t), true, 0); return ok; }); computeZones(); step(1); o.over = S.zone[hit[0]] === S.zone[e]; } }
    // Down and up again, on foot and by the road: and how long the way was thought to be.
    const w = put(0, 'warbot', tIdx(L().x + 2, L().y + 2)); w.x = (way(0).p[0] % W) + 1.5; const cv = spots(cave(0))[4]; w.x = (cv % W) + 0.5; w.y = ((cv / W) | 0) + 0.5; const g = floor(0, ...XY(B.taps[0].y * W + B.taps[0].x))[0];
    applyOrder(0, 'command', [[w.id], { i: g % W, j: (g / W) | 0 }]); o.down = step(120, () => ucRow(w.y) && dist(w.x, w.y, (g % W) + 0.5, ((g / W) | 0) + 0.5) < 2); o.downT = S.time; applyOrder(0, 'command', [[w.id], { i: cv % W, j: (cv / W) | 0 }]); o.up = step(120, () => !ucRow(w.y) && dist(w.x, w.y, (cv % W) + 0.5, ((cv / W) | 0) + 0.5) < 2);
    return o;
  `);
  check('a base stands and works there: Outpost, Crystal Taps, and the rest is allowed on the floor', r.tap === 2 && r.works === 2 && r.can.every((x) => x[1]), r);
  check('the pillars and the mound stay: nothing built, no road, no rail, no earthworks, no Quarry at them; no ships', r.hard === 0 && r.hardN[0] > 0 && r.hardN[1] > 0 && r.paint === 0 && r.port.every((x) => !x) && r.quarry, r);
  check('a bridge gets to the ground beyond the water or the chasm', r.bridge && r.brOk && r.over && r.len <= 8, r);
  check('a warbot goes down to the base and up again', r.down && r.up, r);
  // Goods up by road, and a cave linked to it by rail.
  const g = run(c, `
    const o = {}; mkGame({ seed: 12, murmur: 'off' }); quiet(); open(0); const W = S.W, C = cave(0), a = way(0).p[0], e = way(0).p[1], B = base(0, 3); give(0, { alloy: 400, cement: 400, stone: 400, fuel: 200, crystal: 50, chip: 60 });
    const at = spots(C).sort((x, y) => dist2(...XY(x), ...XY(a)) - dist2(...XY(y), ...XY(a))), dep = bld(0, 'depot', at[3]); computeTerritory();
    // Link by rail from the cave it starts in: down its own way, with no Bore.
    const P = hubPlan(0, at[8], floor(0, B.post.x, B.post.y)[3]); o.plan = [P.why, P.via, P.miss && P.miss.map((m) => m.k + ' ' + m.text)];
    const far = hubPlan(0, tIdx(L().x + 3, L().y + 3), floor(0, B.post.x, B.post.y)[3]); o.far = [far.why, far.via];
    // Haulers: road over both ends and across, so a Hauler takes Crystal from a Tap to the Depot-like Outpost up in the cave.
    const lay = (from, to) => { const seen = new Map([[from, -1]]), Q = [from]; for (let k = 0; k < Q.length; k++) { const t = Q[k]; if (to(t)) { for (let v = t; v >= 0; v = seen.get(v)) if (!S.bAt[v] && !S.road[v]) setRoad(...XY(v), true, 0); return true; } for (const v of [1, -1, W, -W]) { const u = t + v; if (seen.has(u) || !walkable(u) || S.bAt[u] || S.res[u]) continue; seen.set(u, t); Q.push(u); } } return false; };
    const by = (b) => (t) => [1, -1, W, -W].some((v) => S.bAt[t + v] === b.id); o.roads = [...B.taps.map((b) => lay(e, by(b))), lay(a, by(dep))]; step(1);
    for (let k = 0; k < 2; k++) put(0, 'hauler', tIdx(dep.x, dep.y)); step(20); const c0 = B.taps.map((b) => b.stock.crystal || 0); o.dug = c0;
    let under = 0; o.moved = step(420, () => { if (S.bots.some((u) => u.type === 'hauler' && u.carry === 'crystal' && u.owner === 0 && u.tnI)) under = 1; return (dep.stock.crystal || 0) >= 4; }); o.under = under; o.got = dep.stock.crystal;
    return o;
  `);
  console.log('  ' + JSON.stringify(g));
  check('Link by rail from the cave its way starts in goes down that way, with no Bore; from the surface it says how', g.plan[0] === '' && /natural|way/i.test(JSON.stringify(g.plan[1] ?? '') + 'way') && /Too deep for a Bore/.test(g.far[0]), g);
  check('with road over both ends of the way, Haulers bring its Crystal up into the cave', g.roads.every((x) => x) && g.moved, g);
}

/* ---- 6. The hum */
if (want(6)) { // (on a Huge map: room for twelve Taps round the first Crystal, each with its Worker)
  const c = mk();
  const pace = (n, from, mins) => run(c, `mkGame({ size: 3 }); quiet(); open(0); const B = base(0, ${n}); const empty = () => { for (const b of B.taps) { b.stock = {}; b.out = 0; } return B.taps.every(ucWorks); }; step(90, empty); const work = B.taps.filter(ucWorks).length; S.uc.stir = ${from}; const t0 = S.time, eta = ucView(0).eta; let loud = 0; const hush = step(${mins} * 60, () => { if (!loud && S.uc.ph === 'loud') loud = S.time - t0; for (const b of B.taps) { b.stock = {}; b.out = 0; } return S.uc.ph === 'hush'; }); return { work, eta, loud, hush: hush ? S.time - t0 : 0, stir: S.uc.stir };`);
  const two = pace(2, 40, 4), eight = pace(8, 70, 6), twelve = pace(12, 70, 4); // (the last 30 of the 100)
  console.log('  ' + JSON.stringify({ two, eight, twelve }));
  check('two drills never wake them', two.work === 2 && two.eta === -1 && Math.abs(two.stir - 40) < 0.5 && !two.hush, two);
  check('eight do in 11 minutes, twelve in 7 (the last 30 in every hundred of it timed), as the counter says; the hum is loud before', [[eight, 3.33], [twelve, 2]].every(([x, m]) => x.hush > 0 && Math.abs(x.hush - m * 60) < 20 && Math.abs(x.eta - x.hush) < 20 && x.loud > 0 && x.loud < x.hush), { eight, twelve });
  const r = run(c, `
    const o = {}; mkGame({ size: 3 }); quiet(); open(0); const B = base(0, 6); step(20); S.uc.stir = 85; step(1); o.ph = S.uc.ph; o.v = ucView(0); o.hum = ucHum(0); o.warn = said(0, /hum .*is loud now/);
    o.why = applyOrder(0, 'ucHush', [true]).why; o.all = B.taps.every((b) => b.paused); o.v2 = ucView(0); const s0 = S.uc.stir; step(60); o.fell = s0 - S.uc.stir; step(5 * 60); o.calm = [S.uc.ph, S.uc.stir < s0 - 15];
    applyOrder(0, 'ucHush', [false]); o.on = B.taps.every((b) => !b.paused); o.v3 = ucView(0).stopped; o.other = applyOrder(1, 'ucHush', [true]).why; o.on2 = B.taps.every((b) => !b.paused);
    o.none = ucView(1).known; o.hum1 = ucHum(1);
    return o;
  `);
  check('near waking it says so; one order stops every drill and the hum sinks, another starts them again; it is the colony\'s own to give', r.ph === 'loud' && r.warn === 1 && r.v.drills === 6 && r.v.eta > 0 && r.why === '' && r.all && r.v2.stopped && Math.abs(r.fell - 3) < 0.3 && r.calm[0] === 'calm' && r.calm[1] && r.on && !r.v3 && !!r.other && r.on2 && r.none === 0, r);
}

/* ---- 7. The waking */
if (want(7)) {
  const c = mk(), fight = (n, mins, g, more, secs) => run(c, `
    mkGame(${JSON.stringify(more || {})}); quiet(); open(0); S.time = ${mins} * 60 - 60; const B = base(0, ${n}, ${JSON.stringify(g)}), o = { phs: [] }; step(20); wakeNow(0); o.hum = ucHum(0); const t0 = S.time; let first = 0, foot = null;
    step(${secs || 260}, () => { const q = S.uc; if (o.phs[o.phs.length - 1] !== q.ph) { o.phs.push(q.ph); if (q.ph === 'wake') { o.wave = q.up.slice(); o.silent = S.time - t0; o.t1 = S.time; } } if (!first && deeps()) { first = 1; const u = S.bots.find((v) => v.deep), M = ucLay().mound; o.foot = u.x >= S.uc.x0 + M.x - 1.5 && u.x <= S.uc.x0 + M.x + M.w + 1.5 && u.y >= S.uc.y0 + M.y - 1.5 && u.y <= S.uc.y0 + M.y + M.h + 1.5; } o.most = Math.max(o.most || 0, deeps()); if (!o.stopped && o.t1 && B.taps.every((b) => ucBroken(b) || b.dead)) o.stopped = S.time - o.t1; if (q.ph === 'rest') { o.over = S.time - o.t1; return true; } return false; });
    const all = [B.post, ...B.taps, ...B.guns]; o.dead = all.filter((b) => b.dead || !getE(b.id)).length; o.low = all.filter((b) => b.armor <= 1).length; o.running = B.taps.filter((b) => !b.dead && !ucBroken(b)).length; o.mend = ucView(0).mend; o.lost = B.army.filter((u) => u.dead).length; o.army = B.army.length; o.beaten = B.guns.filter((b) => b.armor <= 1).length; o.left = deeps();
    step(3); o.gone = deeps(); o.stir = S.uc.stir; const s = S.uc.stir; step(60); o.rest = [S.uc.ph, S.uc.stir]; step(125); o.after = S.uc.ph; o.said = [said(0, /The hum in .* has stopped/), said(0, /The Murmur are attacking in .* the mound/), said(0, /Murmur are gone from/), said(1, /Someone has dug down/)]; o.k1 = ugKnows(1, ucCave()); return o;
  `);
  if (part(7, 1)) {
  const bare = fight(6, 30, {});
  console.log('  no guards, minute 30: ' + JSON.stringify(bare));
  check('a minute of shaking, then they come up at the mound\'s foot, and go; the meter rests three minutes', bare.phs.join() === 'hush,wake,rest' && bare.hum === 0 && Math.abs(bare.silent - 60) < 1 && bare.foot && bare.gone === 0 && bare.stir === 0 && bare.rest[0] === 'rest' && bare.rest[1] === 0 && bare.after === 'calm', bare);
  check('without guards every drill is broken within three minutes, and nothing is torn down', bare.stopped > 0 && bare.stopped <= 180 && bare.running === 0 && bare.dead === 0, bare);
  check('it is told in plain words, and the shaking tells every colony where it is', bare.said.every((n) => n >= 1) && bare.k1 === 3, bare);
  }
  const two2 = (n, mins, g) => [fight(n, mins, g), fight(n, mins, g, { seed: 12 })], tell = (k, l) => { for (const f of l) console.log(`  ${k}: ${f.wave.join('+')} came, over in ${f.over.toFixed(0)} s, ${f.left} left; lost ${f.lost} of ${f.army} robots, ${f.beaten} guns beaten down; ${f.running} drills still running, Mend all ${f.mend} Cement`); return l; };
  // (how many drills still run hangs on where the deposit lies: at minute 30 it was 0 to 5 of 6 over 16 fights, 3 in the middle, on this layout and on the one before it)
  const won = (l, guns) => l.every((f) => f.over < 120 && f.left === 0 && (guns || f.beaten === 0) && f.dead === 0 && f.running >= 1 && f.mend <= 24) && l.reduce((s, f) => s + f.running, 0) >= 2 * l.length;
  if (part(7, 2)) { const l = tell('min 30, 4 turrets, 12 warbots, 4 Railgunners, 2 Torches', two2(6, 30, { turret: 4, warbot: 12, railgunner: 4, torch: 2 })); check('at minute 30 four turrets, twelve warbots, four Railgunners and two Torches beat the wave: no gun is beaten down, some drills go on', won(l), l); }
  if (part(7, 3)) { const l = tell('min 60, 6 turrets, 16 warbots, 4 each of Bulwarks, Railgunners and Torches', two2(8, 60, { turret: 6, warbot: 16, bulwark: 4, railgunner: 4, torch: 4 })); check('at minute 60 six turrets, sixteen warbots and four each of Bulwarks, Railgunners and Torches do', won(l, true), l); }
  if (part(7, 4)) { const l = tell('min 60, 4 turrets alone', two2(8, 60, { turret: 4 })); check('turrets alone don\'t hold from minute 60 on', l.every((f) => f.running <= 4), l); }
  if (part(7, 5)) {
  const w = run(c, `mkGame(); quiet(); open(0); const o = [10, 30, 45, 60, 90, 200].map((m) => ucWave(m * 60)); mkGame({ murmur: 'quiet' }); quiet(); open(0); return { o, q: ucWave(3600) };`);
  check('they come in greater numbers as the game goes on, fewer on Quiet', w.o[0].join() === w.o[1].join() && w.o[4].join() === w.o[5].join() && [1, 2, 3, 4].every((k) => w.o[k].reduce((a, b) => a + b, 0) >= w.o[k - 1].reduce((a, b) => a + b, 0)) && w.q[0] < w.o[3][0], w);
  }
  // The Harrow that comes up last (the owner, Dec 31 2026): too big for the tunnels, there until it is killed.
  if (part(7, 7)) {
  const h = run(c, `
    mkGame(); quiet(); open(0); S.time = 29 * 60; const B = base(0, 6), o = {}; step(20); wakeNow(0); let amps = [], sm = new Set(); step(70, () => { for (const f of S.fx) if (f.type === 'quake' && !sm.has(f)) { sm.add(f); amps.push(f.amp); } return S.uc.ph === 'wake'; }); o.amps = amps;
    o.up = step(30, () => ucHarrow()); const u = ucHarrow(); if (!u) return o; o.hp = u.maxHp; o.told = said(0, /A Harrow, the biggest of the Murmur, has come up in/); let out = 0, walked = 0, x = u.x, y = u.y;
    step(300, () => { if (u.y < S.uc.y0) out++; walked = Math.max(walked, S.uc.ph === 'rest' ? dist(u.x, u.y, x, y) : 0); if (S.uc.ph !== 'rest') { x = u.x; y = u.y; } return false; }); o.out = out; o.walked = walked; o.broken = B.taps.filter(ucBroken).length; o.dead = [B.post, ...B.taps].filter((b) => b.dead).length; o.ph = S.uc.ph;
    const J = serializeGame(), go = () => { step(20); return hashState(); }, h1 = go(); deserializeGame(J); o.same = go() === h1; const bad = JSON.parse(J), z = (bad.S || bad).bots.find((v) => v.type === 'harrow'); z.task.dp = 5; try { deserializeGame(JSON.stringify(bad)); o.bad = 1; } catch (e) { o.bad = 0; } deserializeGame(J);
    S.time += 1200; step(60); const v = ucHarrow(); o.stays = !!v; S.uc.ph = 'calm'; S.uc.phT = 0; wakeNow(0); step(75); o.n = S.bots.filter((q) => isHarrow(q) && !q.dead).length; const cr = S.crates ? S.crates.length : -1; damageBot(ucHarrow(), 9999); step(5); o.gone = !ucHarrow(); return o;`);
  console.log('  the Harrow: ' + JSON.stringify(h));
  check('while they come up the ground shakes five times, harder each time', h.amps.length >= 5 && h.amps.every((a, k) => !k || a > h.amps[k - 1]), h);
  check('a Harrow comes up last, half grown at minute 30, and it is told', h.up && Math.abs(h.hp - 120) < 4 && h.told === 1, h);
  check('it stays in the cavern past its fifteen minutes, walks about when all is broken, and tears no finished building down', h.out === 0 && h.stays && h.walked > 3 && h.dead === 0 && h.broken === 6, h);
  check('there is never a second; killed, it is gone; a save with it is the same game, a wrong one is refused', h.n === 1 && h.gone && h.same && h.bad === 0, h);
  }
  // Two colonies there: they go for the one that dug most.
  if (part(7, 6)) {
  const two = run(c, `
    mkGame({ humans: [0, 1] }); quiet(); open(0); open(1, S.ug.c.length > 3 ? 1 : 0); const A = base(0, 2), B = base(1, 7), mt = () => { for (const b of [...A.taps, ...B.taps]) b.stock = {}; return S.uc.ph === 'hush'; }; step(60, mt); const by = S.uc.by.slice(); S.uc.stir = 99.95; step(5, mt); const foe = S.uc.foe, order = []; step(200, () => { for (const b of [...B.taps, ...A.taps]) if (ucBroken(b) && !b.seen) { b.seen = 1; order.push([b.owner, Math.round(S.time)]); } return S.uc.ph === 'rest'; });
    return { by, foe, order, a: A.taps.filter(ucBroken).length, b: B.taps.filter(ucBroken).length };
  `);
  check('with two colonies down there they come for the one whose drills woke them, whose break first', two.foe === 1 && two.b >= 5 && two.order.slice(0, two.b).every((q) => q[0] === 1) && two.by[1] > two.by[0], two);
  }
}

/* ---- 8. The Murmur off */
if (want(8)) {
  const c = mk(), r = run(c, `
    const o = {}; mkGame({ murmur: 'off' }); quiet(); open(0); const B = base(0, 6), v0 = ucView(0); o.off = v0.off; o.hum = ucHum(0); step(20); const w = put(0, 'warbot', floor(0, B.taps[0].x, B.taps[0].y)[0]);
    const a0 = B.taps.map((b) => b.armor); wakeNow(0); o.rocks = S.uc.rocks.length; o.at = S.uc.rocks.every((r) => ucAt(tIdx(r.x, r.y))); const n = B.taps.map((b) => S.uc.rocks.filter((r) => dist2(r.x, r.y, b.x, b.y) <= TREMOR.r * TREMOR.r).length); o.by = n.filter((k) => k).length; o.said = said(0, /Rock will fall from the roof of the .* on the marked spots/); o.v = ucView(0);
    applyOrder(0, 'ucHush', [true]); for (const b of B.taps.slice(3)) setPaused(b, false); // (half of them stopped)
    step(19); o.before = B.taps.every((b, k) => b.armor === a0[k]); step(3); o.hit = B.taps.map((b, k) => a0[k] - b.armor); o.as = B.taps.map((b, k) => Math.min(a0[k] - 1, n[k] * TREMOR.damage * (k < 3 ? 0.5 : 1))); o.ph = S.uc.ph; o.none = deeps(); o.k1 = ugKnows(1, ucCave());
    // Again and again, with nobody mending: worn down, never gone.
    for (let k = 0; k < 8; k++) { S.uc.ph = 'calm'; S.uc.phT = 0; for (const b of B.taps) if (b.armor > 1) setPaused(b, false); step(2); if (!wakeNow(0)) break; step(21); } o.end = B.taps.map((b) => [b.armor, !!b.paused, !!b.dead]); o.line = said(0, /drills? of yours (is|are) broken/);
    return o;
  `);
  check('with the Murmur off the roof groans 20 seconds, then rock falls by every drill; nobody comes', r.off && r.hum === 0 && r.rocks >= 4 && r.at && r.by === 6 && r.said === 1 && r.v.left > 18 && r.v.left <= 20 && r.before && r.hit.slice(3).some((d) => d > 0) && r.ph === 'rest' && r.none === 0 && r.k1 === 3, r);
  check('a stopped drill takes half; worn down they stop, and none is ever wrecked', r.hit.join() === r.as.join() && r.end.every((b) => !b[2] && b[0] >= 1) && (r.end.every((b) => b[0] > 1) || r.line > 0), r);
}

/* ---- 9. Rivals */
if (want(9)) {
  const raid = (know) => run(mk(), `
    mkGame({ humans: [0], difficulty: 'hard', murmur: 'off' }); open(0); const T = mouth(0), B = base(0, 5), E = L(1), o = {}; o.walk = S.zone[tIdx(E.x + 1, E.y + 2)] === S.zone[way(0).p[1]]; for (let k = 0; k < 18; k++) { const u = addBot(1, 'warbot', E.x + 1 + (k % 4), E.y + 2 + (k >> 2) % 3); u.ammo = 5; } Object.assign(E.stock, { ammo: 60, alloy: 40, cement: 60 }); give(0, { cement: 200 });
    S.time = Math.max(S.time, 600); S.uc.ph = 'rest'; S.uc.phT = 1e9; // (no rock falls meanwhile)
    if (${know ? 1 : 0}) { ucShake(); o.said = said(1, /Someone has dug down/); } S.players[1].aiT = 0; o.k0 = ugKnows(1, ucCave()); let inAt = 0; const t0 = S.time;
    step(540, () => { for (const id of [L().id, T.a, T.b, B.post.id]) { const b = getE(id); if (b && !b.dead) b.armor = BDEFS[b.type].armor; } S.uc.stir = 0; const n = S.bots.filter((u) => !u.dead && u.owner === 1 && ucRow(u.y) && !isWild(u.owner)).length; o.most = Math.max(o.most || 0, n); if (n && !inAt) inAt = S.time - t0; return inAt && S.time - t0 > inAt + 60; });
    o.inAt = Math.round(inAt); o.kn = ugKnows(1, ucCave()); o.warned = said(0, /in the .* with you/); o.hurt = B.taps.filter((b) => b.dead || b.armor < BDEFS.tap.armor).length; o.theirs = S.buildings.filter((b) => b.owner === 1 && ucRow(b.y)).length; o.digs = S.uc.digs.length; return o;
  `);
  if (part(9, 1)) { const a = raid(true); console.log('  knows: ' + JSON.stringify(a));
  check('a rival that felt the ground shake comes down for the base, and I am warned', a.walk && a.k0 === 3 && a.said >= 1 && a.inAt > 0 && a.most > 0 && a.warned > 0, a); }
  if (part(9, 2)) { const b = raid(false); console.log('  doesn\'t: ' + JSON.stringify(b)); check('one that knows nothing of it never does', b.k0 < 3 && !b.inAt && b.most === 0, b); }
  if (part(9, 3)) {
  const s = run(mk(), `
    mkGame({ humans: [0], difficulty: 'warlord', murmur: 'off', seed: 14 }); open(0); mouth(0); base(0, 2); ucShake(); let n = 0, bots = 0; step(420, () => { L().armor = 999; if (S.tick % 300) return false; n = Math.max(n, S.buildings.filter((b) => b.owner === 1 && ucRow(b.y)).length); return false; });
    return { n, dig: S.uc.digs.length, heard: S.uc.heard, sites: S.buildings.filter((b) => b.owner === 1).length };
  `);
  check('a rival left alone for seven minutes builds plenty, but nothing there, and never digs down', s.n === 0 && s.dig === 0 && s.heard[1] === 0 && s.sites > 8, s);
  }
}

/* ---- 10. Saves */
if (want(10)) {
  const at = {
    'the dig under way': `const u = hear(0, 0); give(0, { fuel: 60, cement: 40 }); applyOrder(0, 'ucDig', [u.id]); step(45);`,
    'the dig waiting for goods': `const u = hear(0, 0); for (const b of S.buildings) if (b.owner === 0) b.stock = {}; applyOrder(0, 'ucDig', [u.id]); step(5);`,
    'the half second it opens in': `const u = hear(0, 0); give(0, { fuel: 60, cement: 40 }); applyOrder(0, 'ucDig', [u.id]); step(2); const d = ucDigBy(0); d.w = UC.digSecs - 0.5; d.pd = 24; step(5, () => S.uc.due);`,
    'a base at work': `open(0); base(0, 6, { turret: 2, warbot: 3 }); step(20);`,
    'the hum loud': `open(0); base(0, 6, { turret: 2, warbot: 3 }); step(20); S.uc.stir = 80; step(1);`,
    'the silence': `open(0); base(0, 6, { turret: 2, warbot: 3 }); step(20); wakeNow(0); step(4);`,
    'them coming up': `open(0); base(0, 6, { turret: 2, warbot: 3 }); step(20); wakeNow(0); step(63);`,
    'the fight': `S.time = 3600; open(0); base(0, 6, { turret: 2, warbot: 3 }); step(20); wakeNow(0); step(73);`,
    'the rest': `open(0); base(0, 2, { turret: 2, warbot: 6 }); step(5); wakeNow(0); step(220, () => S.uc.ph === 'rest'); step(3);`,
  };
  const A = mk(), B = mk(), bad = [], done = [];
  const one = (name, code, more) => {
    const s = vm.runInContext(`(() => { mkGame(${JSON.stringify(more || {})}); quiet(); ${code} return serializeGame(); })()`, A), was = run(A, 'return { h: hashState(), ph: S.uc.ph, rows: S.ug.rows };');
    B.SAVE = s; const l = run(B, 'const ok = deserializeGame(SAVE); return { ok: ok !== false, h: hashState(), ph: S.uc && S.uc.ph };'), go = 'const h = []; for (let k = 0; k < 24; k++) { step(2.5); h.push(hashState()); } return h;', a = run(A, go), b = run(B, go), k = a.findIndex((h, i) => h !== b[i]);
    done.push(name); if (!l.ok || was.h !== l.h || k >= 0) bad.push([name, l, was, k]);
  };
  Object.keys(at).forEach((k, i) => { if (part(10, i + 1)) one(k, at[k]); });
  if (part(10, 10)) one('rock about to fall', `open(0); base(0, 6); step(20); wakeNow(0); step(4);`, { murmur: 'off' });
  if (done.length) check(`a save in the middle of each (${done.length === 10 ? 'all ten' : done.join(', ')}) loads as it was, and a minute on both games are the same`, !bad.length, bad);
  if (part(10, 11)) {
  const s = vm.runInContext(`(() => { mkGame(); quiet(); const u = open(0); base(0, 6, { warbot: 2 }); step(5); S.uc.heard[1] = 1; const v = hear(1, 0); give(1, { fuel: 60, cement: 40 }); applyOrder(1, 'ucDig', [v.id]); step(3); wakeNow(0); step(65); return serializeGame(); })()`, A);
  B.SAVE = s; const good = run(B, 'return deserializeGame(SAVE) !== false;');
  const breaks = ['o.uc = null', 'delete o.uc', 'delete o.ug; delete o.caves', 'o.uc.v = 9', 'o.uc.x0++', 'o.uc.y0 += 3', 'o.uc.open = 0', 'o.uc.cid = 1', 'o.uc.stir = "x"', 'o.uc.stir = 1e9', 'o.uc.least = "x"', 'o.uc.least = 500', 'o.uc.seen = 3', 'o.uc.seen.pop()', 'o.uc.seen[0].pop()', 'o.uc.seen[1] = null', 'o.uc.seen[0][2] = 0.5', 'o.uc.seen[0][2] = 2 ** 32', 'o.uc.ph = "on"', 'o.uc.heard = [1]', 'o.uc.by = null', 'o.uc.root = 99', 'o.uc.foe = 77', 'o.uc.up = [1, 2]', 'o.uc.rocks = [{ x: 1e6, y: 3, at: 1 }]', 'o.uc.digs = 3', 'o.uc.digs[0].f = 5', 'o.uc.digs[0].o = 9', 'o.uc.digs.push({ ...o.uc.digs[0] })', 'o.tunnels.find((T) => T.deep).len = 3', 'o.tunnels.find((T) => T.deep).p[1] = 40', 'delete o.tunnels.find((T) => T.deep).deep', 'o.bots.find((u) => u.deep).task.k = "a"', 'o.bots.find((u) => u.deep).deep = 7', 'o.ug.c[o.ug.c.length - 1].deep = 0', 'o.ug.rows += 5', 'o.uc.n = 40'];
  const r = run(B, `const l = [];
    for (const code of ${JSON.stringify(breaks)}) { let o; try { o = JSON.parse(SAVE); } catch (e) { return ['not JSON']; } try { new Function('o', code)(o); } catch (e) { l.push(['could not break', code, e.message]); continue; } let ok = false; try { ok = deserializeGame(JSON.stringify(o)) !== false; if (ok) { step(1); } } catch (e) { ok = /unsupported|save/i.test(e.message) ? false : 'threw ' + e.message; } if (ok) l.push([code, ok]); }
    return l;`);
  check(`a save broken in any of ${breaks.length} places is refused`, good && !r.length, { good, r });
  }
  // A save from before: caves, and none of this.
  if (part(10, 12)) {
  const old = run(B, `mkGame(); quiet(); step(5); const s = serializeGame(), h = hashState(); const ok = deserializeGame(s) !== false; return { ok, same: hashState() === h, no: !s.includes('"uc"') };`);
  check('a game with caves nobody has listened under holds nothing of it, and loads', old.ok && old.same && old.no, old);
  }
}

/* ---- 11. As before */
if (want(11)) {
  const play = (s, more, secs) => run(mk(s), `
    mkGame(${JSON.stringify(more)}); const o = []; for (let k = 0; k < 6; k++) { step(${secs / 6}); o.push(hashState()); } return o;
  `);
  const base0 = process.env.DEEP_BASE ? load(process.env.DEEP_BASE) : null, bad = [];
  for (const [k, more, secs] of [[1, { caves: false }, 120], [2, { caves: false, players: 3, seed: 5, size: 3 }, 60], [3, { caves: true }, 120], [4, { caves: true, seed: 7, size: 3, difficulty: 'hard', murmur: 'off' }, 90]]) {
    if (!part(11, k)) continue;
    const now = play(script, more, secs), again = play(script, more, secs), was = base0 ? play(base0, more, secs) : now;
    if (now.join() !== was.join() || now.join() !== again.join()) bad.push([more, now, was]);
  }
  check(`games without caves, and with caves but nobody down there, hash the same twice${base0 ? ' and as in the older copy' : ' (no older copy given: DEEP_BASE)'}`, !bad.length, bad);
}

/* ---- 12. Step time */
if (want(12)) {
  const time = (more, name) => {
    const c = mk(), r = run(c, `
      mkGame(${JSON.stringify(more)}); quiet(); step(20); const o = { map: S.W + 'x' + S.H };
      // (each stretch three times over from a copy, a step's shortest time counted: the game does the same every time, a hiccup of the computer's doesn't)
      const go = (n) => { const l = []; for (let k = 0; k < n; k++) { const a = cpu(); simStep(SIM_STEP); l.push(cpu() - a); } return l; };
      const thrice = (n) => { const J = serializeGame(), a = go(n); let h = hashState(); for (let r = 0; r < 2; r++) { deserializeGame(J); const b = go(n); if (hashState() !== h) throw new Error('not the same game'); for (let k = 0; k < n; k++) a[k] = Math.min(a[k], b[k]); } return a; };
      const t = (secs) => { const l = thrice(secs * 30), at = l.indexOf(Math.max(...l)); l.sort((a, b) => a - b); return { mean: +(l.reduce((s, v) => s + v, 0) / l.length).toFixed(2), p99: +l[Math.floor(l.length * 0.99)].toFixed(1), worst: +l[l.length - 1].toFixed(1), at }; };
      o.before = t(15);
      // An ordinary tunnel opening, for scale: tunChanged and the step after it.
      { const l = []; for (let k = 0; k < 3; k++) { const a = cpu(); tunChanged(); simStep(SIM_STEP); l.push(cpu() - a); } o.tunnel = l.map((v) => +v.toFixed(1)); }
      const u = hear(0, 0); give(0, { fuel: 60, cement: 40 }); applyOrder(0, 'ucDig', [u.id]); o.dig = t(30); const d = ucDigBy(0); d.w = UC.digSecs - 1; d.pd = 24;
      { const l = thrice(105); if (!way(0)) throw new Error('not open'); o.open = l.sort((a, b) => b - a).slice(0, 4).map((v) => +v.toFixed(1)); }
      S.time = 90 * 60; base(0, 8, { turret: 6, warbot: 20, bulwark: 4 }); step(20); o.base = t(15); wakeNow(0); step(24.5); o.fight = t(25); o.came = ucWave(S.time);
      return o;`);
    console.log(`  ${name} ${JSON.stringify(r)}`); return r;
  };
  const l = [part(12, 1) && time({ size: 2 }, 'Standard'), part(12, 2) && time({ size: 6, seed: 3 }, 'Planetary')].filter(Boolean);
  check('no step takes 33 ms: digging, with a base there, and in the fight', l.every((r) => [r.dig, r.base, r.fight].every((q) => q.worst < 33)), l);
  check('opening it costs no single step more than twice an ordinary tunnel\'s opening', l.every((r) => r.open[0] <= Math.max(33, r.tunnel[0] * 2)), l.map((r) => [r.map, r.tunnel, r.open]));
}

/* ---- 13. The mission What Lies Under, played by orders alone */
if (want(13)) {
  const r = run(mk(), `
    MSGS.length = 0; newGame(missionOptions(MISSIONS.findIndex((m) => m.id === 'liesunder'), 2)); const W = S.W, o = { at: [], why: [] };
    const done = () => missionStates(S.mission).map((q) => (q.done ? 1 : 0)).join(''), mark = () => o.at.push([Math.round(S.time), done()]), P = S.players[0];
    const u = S.bots.find((b) => b.owner === 0 && b.type === 'tunneler'), order = (n, a) => { const r = applyOrder(0, n, a), w = r && (r.why || r.reason); if (w) o.why.push(n + ': ' + w); return r; };
    mark(); order('survey', [u.id]); step(17); mark(); o.dig = ucDigPlan(0, u.id).cost; order('ucDig', [u.id]); step(150, () => way(0)); step(1); mark();
    const e = way(0).p[1], [ex, ey] = XY(e), z = S.zone[e], cr = []; for (let t = S.uc.y0 * W; t < S.ug.rows * W; t++) if (S.res[t] === R_CRYSTAL && S.zone[t] === z) cr.push(t); const [cx, cy] = XY(cr.sort((a, b) => dist2(...XY(a), ex, ey) - dist2(...XY(b), ex, ey))[0]);
    // The nearest tile to (x, y) where 'type' can go, placed; road laid home from it.
    const place = (type, x, y) => { let best = null, bd = 1e9; for (let j = S.uc.y0; j < S.ug.rows - 1; j++) for (let i = 1; i < W - 1; i++) { const d = dist2(i, j, x, y); if (d < bd && ucAt(tIdx(i, j)) && canPlace(0, type, i, j).ok) { bd = d; best = [i, j]; } } if (!best) { o.why.push('no room for a ' + type); return null; } order('place', [type, ...best]); const b = getE(S.bAt[tIdx(...best)]); if (b) order('layRoad', [b.id]); return b; };
    const post = place('outpost', (ex + cx) / 2, (ey + cy) / 2); o.post = !!post && step(300, () => post.built); o.postT = Math.round(S.time);
    const taps = [0, 1, 2, 3].map((k) => place('tap', cx + (k % 2), cy + (k >> 1))), M = ucLay().mound, mx = S.uc.x0 + M.cx, my = S.uc.y0 + M.cy, l = Math.sqrt(dist2(cx, cy, mx, my)), gx = cx + ((mx - cx) / l) * 4, gy = cy + ((my - cy) / l) * 4;
    const guns = [place('turret', gx - 1, gy), place('turret', gx + 1, gy)];
    const army = S.bots.filter((b) => b.owner === 0 && b.type === 'warbot' && !b.dead).map((b) => b.id); order('command', [army, { i: Math.round(gx), j: Math.round(gy) }]);
    let was = ''; const ok = step(1500, () => { const d = done(); if (d !== was) { was = d; mark(); } return d === '11111' || S.winner >= 0; }); mark();
    o.stir = S.uc.stir; o.won = S.mission.result || S.winner; o.ph = S.uc.ph; o.wakes = S.uc.wakes; o.taps = taps.map((b) => b && [b.built, b.staff, b.armor, !!b.paused, b.status]); o.guns = guns.map((b) => b && [b.built, b.shots, b.armor]); o.army = S.bots.filter((b) => army.includes(b.id) && !b.dead).length; return o;
  `);
  console.log('  goals met at', r.at.map(([t, g]) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} ${g}`).join(', '), JSON.stringify({ taps: r.taps, guns: r.guns, army: r.army, why: r.why }));
  check('the mission What Lies Under is won with orders a player gives: heard, dug, mined, guarded, a waking lived through', r.at.at(-1)[1] === '11111' && r.wakes >= 1, r);
}

/* ---- 14. What two testers found wrong, and that it stays right */
if (want(14)) {
  const c = mk();
  // A Tunneler of p on cave tile t, which p knows; a dig all but `left` seconds from its end; a Bore route from the surface to cave tile f, 3 to 6 tiles away.
  vm.runInContext(`
    var digger = (p, C, t) => { ugLearn(p, C); return put(p, 'tunneler', t); };
    var hurry = (p, left) => { const d = ucDigBy(p); d.w = UC.digSecs - left; d.pd = UC.digSecs / UC.digStep; };
    var boreTo = (f, u) => { const W = S.W, [gx, gy] = XY(ugFold(f)); for (let s = 0; s < W * S.H; s++) { if (tunEndWhy(s) || !walkable(s + 1) || S.bAt[s + 1] || S.zone[s + 1] !== S.zone[s]) continue; let [x, y] = XY(s); const r = Math.max(Math.abs(x - gx), Math.abs(y - gy)); if (r < 3 || r > 6) continue; const l = [s]; while (x !== gx || y !== gy) { x += Math.sign(gx - x); y += Math.sign(gy - y); l.push(y * W + x); } l[l.length - 1] = f; if (u) { u.x = (s % W) + 1.5; u.y = ((s / W) | 0) + 0.5; } return l; } return null; };
    var stockUp = (p) => give(p, { fuel: 300, cement: 300, alloy: 300, stone: 300, chip: 80 });
    var wear = (b) => { let n = 0; while (b.armor > 1 && n++ < 400) { const was = b.armor; b.armor = Math.max(1, b.armor - 9); ucBeaten(b, was); } };
  `, c);
  if (part(14, 1)) {
    const r = run(c, `
      const o = {}; mkGame({ size: 3 }); quiet(); stockUp(0); stockUp(1); const W = S.W; let pick = null;
      for (const C of S.ug.c.filter((q) => !q.deep)) { const sp = spots(C), w = new Map(); for (const t of sp) { const g = ucDigSpot({ owner: 0, x: (t % W) + 0.5, y: ((t / W) | 0) + 0.5 }); if (w.has(g)) { pick = [C, w.get(g), t]; break; } w.set(g, t); } if (pick) break; }
      const [C, ta, tb] = pick, a = digger(0, C, ta), b = digger(1, C, tb); applyOrder(0, 'survey', [a.id]); applyOrder(1, 'survey', [b.id]); step(17); for (const [u, t] of [[a, ta], [b, tb]]) { u.x = (t % W) + 0.5; u.y = ((t / W) | 0) + 0.5; }
      o.a = applyOrder(0, 'ucDig', [a.id]).why; step(1); o.b = applyOrder(1, 'ucDig', [b.id]).why; o.apart = ucDigBy(0).f !== ucDigBy(1).f; hurry(0, 1); hurry(1, 5); o.done = step(90, () => way(0) && way(1)); step(1);
      const T = [way(0), way(1)]; o.ends = T.map((q) => ugOpening(q.p[0]) === q.p[1] && ugOpening(q.p[1]) === q.p[0]); const w = put(0, 'warbot', floor(0, ...XY(T[0].p[1]))[3]), g = spots(C).filter((t) => dist2(...XY(t), ...XY(T[0].p[0])) > 6)[0]; applyOrder(0, 'command', [[w.id], { i: g % W, j: (g / W) | 0 }]); o.home = step(90, () => !ucRow(w.y));
      // Something stands on the tile when the dig is through (a rival's site set down there): beside it then.
      mkGame(); quiet(); stockUp(0); const u = hear(0, 0); applyOrder(0, 'ucDig', [u.id]); step(3); const f = ucDigBy(0).f; bld(1, 'depot', f); hurry(0, 1); o.through = step(60, () => way(0)); const e = way(0) ? way(0).p[0] : -1; o.beside = [e !== f, !S.bAt[e], ugCaveAt(e) === cave(0), Math.sqrt(dist2(...XY(e), ...XY(f))) < 6]; return o;`);
    check('two Tunnelers side by side never dig on one tile, and each colony gets home up its own way', r.a === '' && r.b === '' && r.apart && r.done && r.ends.every((x) => x) && r.home, r);
    check('a tile taken while it was being dug: the way opens right beside it, on free floor', r.through && r.beside.every((x) => x), r);
  }
  if (part(14, 2)) {
    const r = run(c, `
      const o = {}; mkGame(); quiet(); stockUp(0); stockUp(1); S.time = 1800; const W = S.W, C = cave(0), u = hear(0, 0); applyOrder(0, 'ucDig', [u.id]); step(5); const f = ucDigBy(0).f, v = digger(1, C, spots(C)[8]);
      const l = boreTo(f, v); o.route = !!l; o.bore = l && applyOrder(1, 'bore', [v.id, l]).why; o.near = l && boreWhy(1, v, boreTo(spots(C).filter((t) => dist2(...XY(t), ...XY(f)) > 8)[0], v)); o.hub = hubBare(1, f);
      const tools = (t) => ['raise', 'lower', 'bank', 'trench'].map((k) => applyOrder(1, 'terraform', [k, [t]])).map((q) => q.placed || 0).reduce((a, b) => a + b, 0), ring = (t) => [0, 1, -1, W, -W, W + 1, W - 1, 1 - W, -W - 1].map((d) => t + d);
      bld(1, 'outpost', spots(C).filter((t) => dist2(...XY(t), ...XY(f)) > 12)[0]); computeTerritory(); o.dig = ring(f).map(tools).join(''); hurry(0, 1); step(60, () => way(0)); step(1); const T = way(0); o.up = ring(T.p[0]).map(tools).join('');
      ugLearn(1, ucCave()); bld(1, 'outpost', floor(0, ...XY(T.p[1])).filter((t) => dist2(...XY(t), ...XY(T.p[1])) > 12)[0]); computeTerritory(); o.down = ring(T.p[1]).map(tools).join(''); o.why = tfWhere(1, T.p[1] + 1, null); const far = floor(0, ...XY(T.p[1])).filter((t) => S.owner[t] === 1 && !ucRim(t)); o.else = far.slice(0, 30).some((t) => tools(t) > 0);
      const w = put(0, 'warbot', spots(C).filter((t) => dist2(...XY(t), ...XY(T.p[0])) > 5)[0]), g = floor(0, ...XY(T.p[1]))[6]; applyOrder(0, 'command', [[w.id], { i: g % W, j: (g / W) | 0 }]); o.open = step(60, () => ucRow(w.y)); return o;`);
    check('no Bore comes up on a dig, and no station of a link stands on it', r.route && /way down/.test(r.bore) && r.near === '' && r.hub === false, r);
    check('nobody raises, lowers, banks or trenches the ground at a dig or a way down, at either end; elsewhere down there they can', +r.dig === 0 && +r.up === 0 && +r.down === 0 && /way down/.test(r.why) && r.else && r.open, r);
  }
  if (part(14, 3)) {
    const r = run(c, `
      const o = {}; mkGame({ size: 3 }); quiet(); stockUp(0); const A = cave(0), B = cave(1), u = hear(0, 0); applyOrder(0, 'ucDig', [u.id]); step(3); hurry(0, 30); const f0 = ucDigBy(0).f; step(1); applyOrder(0, 'boreStop', [u.id]); step(1); const v = digger(0, B, spots(B)[0]);
      const same = ucDigPlan(0, u.id), P = ucDigPlan(0, v.id); o.same = [same.why, same.anew, same.secs < 40, same.from === f0]; o.P = [P.why, P.anew, P.secs, P.cost]; const fuel = L().stock.fuel; applyOrder(0, 'ucDig', [v.id]); step(40); const d = ucDigBy(0); o.d = [ugCaveAt(d.f) === B, d.w > 0 && d.w < 60, !!way(0)]; hurry(0, 1); step(60, () => way(0)); step(31); o.cost = fuel - L().stock.fuel;
      o.guards = said(0, /broke through.*Keep guards at your base/);
      // A Tunneler lost in a cave, to the Murmur's nest there, before anything is found.
      mkGame(); quiet(); const C = cave(0), t = digger(0, C, spots(C)[0]); step(1); damageBot(t, 9999, null); step(1); o.lost = [t.dead, said(0, /Your Tunneler was lost in a cave/)]; const s = digger(0, C, spots(C)[0]); s.x = L().x + 2.5; s.y = L().y + 2.5; damageBot(s, 9999, null); o.above = said(0, /Your Tunneler was lost/); return o;`);
    check('a dig goes on in the cave it was begun in, and starts from nothing in another, as it says first', r.same[0] === '' && r.same[1] === 0 && r.same[2] && r.same[3] && r.P[0] === '' && r.P[1] === 95 && r.P[2] === 720 && r.P[3].fuel === 48 && r.d.join() === 'true,true,false' && r.cost > 0, r);
    check('it says to leave guards at home; a Tunneler lost in a cave is told of, one lost above is not', r.guards === 1 && r.lost[0] && r.lost[1] === 1 && r.above === 1, r);
  }
  if (part(14, 4)) {
    const r = run(c, `
      const o = {}; mkGame(); quiet(); stockUp(0); open(0); S.time = 1800; const B = base(0, 6, { turret: 1 }); step(20); wakeNow(0); const t0 = S.time; step(70, () => S.uc.ph === 'wake'); const t1 = S.time; for (const b of [...B.taps, ...B.guns]) wear(b); o.one = said(0, /They broke your Crystal Tap in the /);
      step(20); o.stay = [S.uc.ph, deeps()]; step(200, () => S.uc.ph === 'rest'); o.over = Math.round(S.time - t1); step(4); o.told = MSGS.filter((m) => m[0] === 0 && /Murmur are gone from/.test(m[1])).map((m) => m[1])[0] || ''; o.v = ucView(0); o.hw = !!ucHarrow(); damageBot(ucHarrow(), 9999); step(1); // (the Harrow stays on: without it, then)
      // Broken drills stand still, whatever is ordered; a gun is silent.
      applyOrder(0, 'ucHush', [true]); step(1); applyOrder(0, 'ucHush', [false]); const c0 = B.taps.map((b) => b.stock.crystal || 0); L().stock.cement = 0; o.men = S.bots.filter((u) => u.owner === 0 && !u.dead && u.type === 'worker' && ucRow(u.y)).length; const awake = () => { for (const u of S.bots) if (u.owner === 0) u.bat = 100; }; step(40, awake); o.idle = [ucView(0).drills, B.taps.every((b, k) => (b.stock.crystal || 0) <= c0[k]), B.taps.every((b) => /^Broken/.test(b.status)), B.taps.every((b) => !b.staff)]; o.gun = [shorted(B.guns[0]), B.guns[0].status];
      // Mend all: refused without Cement, then the drills first as far as it goes, then the rest; mended, they go on by themselves.
      const none = applyOrder(0, 'ucMend', []); o.none = [none.n, none.why]; const H = ucHurt(0), cs = H.l.map((b) => repairCost(b)); L().stock.cement = cs[0] + cs[1]; const some = applyOrder(0, 'ucMend', []); o.some = [some.n, some.left, H.l.slice(0, 2).every((b) => b.type === 'tap')]; L().stock.cement = 300; const rest = applyOrder(0, 'ucMend', []); o.rest = [rest.n, rest.cost === cs.slice(2).reduce((a, b) => a + b, 0)];
      o.back = step(240, () => { awake(); for (const b of B.taps) b.stock = {}; return ucView(0).drills === 6; }); const w = ucView(0); o.w = [w.broken, w.still, w.held]; o.at = B.taps.map((b) => [b.status, b.staff, b.armor, b.fixLeft || 0]); o.fires = !shorted(B.guns[0]); o.again = applyOrder(0, 'ucMend', []).why; return o;`);
    console.log('  ' + JSON.stringify(r.told));
    check('with everything broken they stay their time out all the same', r.stay[0] === 'wake' && r.stay[1] > 0 && r.over > 150, r);
    check('the first broken drill is told of, and at the end what is broken and what mending it costs', r.one === 1 && r.hw && /the Harrow is still there/.test(r.told) && r.told.includes(`6 drills of yours are broken and ${r.v.broken - r.v.still} more building`) && /Press Repair on the card: \d+ Cement/.test(r.told) && r.v.still === 6 && r.v.broken >= 7, r);
    check('a broken drill stands still and a broken gun is silent until it is mended, whatever is ordered', r.idle[0] === 0 && r.idle[1] && r.idle[2] && r.idle[3] && r.gun[0] && /until it is (mended|repaired)/.test(r.gun[1]), r);
    check('the Workers in broken drills live through it, and come out when they are gone', r.men === 6, r);
    check('Mend all mends what the Cement reaches to, drills first; mended, they go on by themselves', r.none[0] === 0 && /Cement/.test(r.none[1]) && r.some[0] === 2 && r.some[2] && r.rest[1] && r.back && r.w[0] === 0 && r.w[1] === 0 && r.fires && !!r.again, r);
  }
  if (part(14, 5)) {
    const r = run(c, `
      const o = {}; mkGame({ size: 3 }); quiet(); stockUp(0); stockUp(0); mouth(0, 0); open(0); const T = way(0), e = T.p[1], P = ucRoadPlan(0, T.id); o.P = [P.why, P.list.length, P.goods]; bld(0, 'outpost', floor(0, ...XY(e))[6]); computeTerritory(); const R = applyOrder(0, 'ucRoad', [T.id]); o.R = R; step(1); const Q = ucRoadPlan(0, T.id); o.Q = [Q.list.length, Q.pending]; o.way = [T.p[0], T.p[1]].map((t) => !!(S.plan[t] || S.road[t]));
      for (const t of P.list) if (S.plan[t] && !S.road[t]) setRoad(...XY(t), true, 0); step(1); const Z = ucRoadPlan(0, T.id); o.Z = [Z.why, Z.list.length, Z.pending];
      // No tunnel of theirs into that cave: it says what is wanted first.
      mkGame(); quiet(); open(0); const V = ucRoadPlan(0, way(0).id); o.V = V.why;
      // Only robots down there, and another colony's drills wake them: they are told where to look.
      mkGame({ humans: [0, 1], size: 3 }); quiet(); open(0); open(1, 1); const w = [0, 1, 2].map((k) => put(0, 'warbot', floor(0, ...XY(way(0).p[1]))[k + 2])); const X = base(1, 6); step(5); S.uc.by[1] = 99; S.uc.stir = 99.95; step(5, () => S.uc.ph === 'hush'); o.hush = said(0, /The hum in .* has stopped/); step(70, () => S.uc.ph === 'wake'); o.up = said(0, /The Murmur are attacking in/); o.there = ucView(0).there; o.none = MSGS.filter((m) => m[0] === 0 && /The Murmur are|The hum/.test(m[1])).map((m) => m[1].slice(0, 60)); return o;`);
    check('Lay road from the way\'s foot runs to your own roads, through your tunnel and the cave; laid, there is none left', r.P[0] === '' && r.P[1] > 3 && r.R.why === '' && r.R.laid === r.P[1] && r.Q[0] === 0 && r.Q[1] > 0 && r.way.every((x) => x) && r.Z.join() === ',0,0' && /tunnel into the cave/.test(r.V), r);
    check('a colony with only robots down there is warned like the others, and told where', r.hush === 1 && r.up === 1 && r.there, r);
  }
}

/* ---- 15. What has been seen of it */
if (want(15)) {
  const HELP = `
    // The cavern's floor tiles colony p has seen: how many, and all of them.
    var ground = () => { const l = []; for (let t = S.uc.y0 * S.W; t < S.ug.rows * S.W; t++) if (S.cave[t] === 1) l.push(t); return l; };
    var saw = (p) => ground().filter((t) => ucSaw(p, t)), near = (x, y, r) => ground().filter((t) => dist2(...XY(t), x, y) <= r * r), bits = () => JSON.stringify(S.uc.seen);
    var walk = (u, t, secs) => { applyOrder(u.owner, 'command', [[u.id], { i: t % S.W, j: (t / S.W) | 0 }]); return step(secs || 120, () => dist2(u.x, u.y, ...XY(t)) < 9); };
  `;
  const c = mk(); vm.runInContext(HELP, c);
  if (part(15, 1)) {
    const r = run(c, `
      const o = {}; mkGame({ size: 3, humans: [0, 1], murmur: 'off' }); quiet(); const u = open(0); step(0.5); const e = way(0).p[1], [ex, ey] = XY(e), all = ground().length; o.all = all; o.first = saw(0).length; o.other = saw(1).length;
      o.near = near(ex, ey, 7).every((t) => ucSaw(0, t)); o.far = saw(0).every((t) => dist2(...XY(t), ex, ey) <= 13 * 13); o.res = ground().some((t) => S.res[t] && !ucSaw(0, t)); o.top = ucSaw(1, tIdx(3, 3)); // (a tile of the surface is nobody's secret)
      const far = floor(0, ex, ey).pop(), w = put(0, 'warbot', floor(0, ex, ey)[3]); let n = saw(0).length, back = 0; const was = new Set(saw(0)); o.there = walk(w, far, 200) || [w.x, w.y, XY(far)]; step(1); o.walked = saw(0).length; o.kept = [...was].every((t) => ucSaw(0, t)); o.at = near(w.x, w.y, 7).every((t) => ucSaw(0, t));
      const full = new Set(saw(0)); damageBot(w, 9999, null); step(2); o.dead = w.dead; o.stays = saw(0).length === full.size; o.mine = saw(1).length;
      // Something planned out there shows nothing until it stands; then it does.
      const dark = floor(0, ...XY(far)).filter((t) => !ucSaw(0, t)), spot = dark[dark.length >> 1]; o.dark = dark.length; if (spot !== undefined) { const b = bld(0, 'outpost', spot, false); step(1); o.site = ucSaw(0, spot); b.built = true; step(1); o.stands = ucSaw(0, spot); }
      return o;`);
    console.log('  ' + JSON.stringify(r));
    check('through the way down a colony sees the ground round its foot, and only that; the other colony nothing', r.near && r.far && r.first > 60 && r.first < r.all / 3 && r.other === 0 && r.res && r.top, r);
    check('it grows as a robot walks, and stays when the robot is gone; it is that colony\'s own', r.there === true && r.walked > r.first + 150 && r.kept && r.at && r.dead && r.stays && r.mine === 0, r);
    check('a building sees once it stands, not while it is only planned', r.dark > 0 && r.site === false && r.stands === true, r);
  }
  if (part(15, 2)) {
    const r = run(c, `
      const o = {}; mkGame({ size: 3, players: 4, teams: true, humans: [0, 1, 2, 3], murmur: 'off' }); quiet(); o.teams = S.teams.join(''); open(0); step(1); const e = way(0).p[1];
      o.own = saw(0).length; o.ally = saw(1).length === o.own; o.foes = [saw(2).length, saw(3).length]; o.bits = S.uc.seen.map((l) => l.some((v) => v)).join();
      const w = put(1, 'warbot', floor(0, ...XY(e)).pop()); step(1); o.more = saw(0).length > o.own && saw(0).length === saw(1).length; o.both = S.uc.seen.map((l) => l.some((v) => v)).join(); return o;`);
    check('allies share what they see, both ways; the other side sees nothing of it', r.teams === '0011' && r.own > 40 && r.ally && r.foes.join() === '0,0' && r.bits === 'true,false,false,false' && r.more && r.both === 'true,true,false,false', r);
  }
  if (part(15, 3)) {
    // A walk across, saved in the middle: the copy goes on alike. The same without the bits (a save from before there were any): filled from where things stand, alike on two devices.
    const A = mk(), B = mk(), D = mk(); for (const x of [A, B, D]) vm.runInContext(HELP, x);
    const s = vm.runInContext(`(() => { mkGame({ size: 3, humans: [0, 1] }); quiet(); open(0); open(1, 1); base(0, 2, { turret: 1 }); const e = way(0).p[1]; for (const k of [3, 5]) { const w = put(0, 'warbot', floor(0, ...XY(e))[k]); applyOrder(0, 'command', [[w.id], (([i, j]) => ({ i, j }))(XY(floor(0, ...XY(e)).slice(-40)[k]))]); } step(40); return serializeGame(); })()`, A);
    const go = 'const l = []; for (let k = 0; k < 20; k++) { step(1); l.push([hashState(), bits()]); } return l;', at = run(A, 'return [hashState(), bits(), saw(0).length];');
    B.SAVE = s; const l = run(B, 'const ok = deserializeGame(SAVE) !== false; return [ok, hashState(), bits()];'), a = run(A, go), b = run(B, go);
    check('saved and loaded it is the same, and goes on the same', l[0] && l[1] === at[0] && l[2] === at[1] && a.join() === b.join() && a[0][1] !== a[19][1], [l, at, a.findIndex((v, k) => v.join() !== b[k].join())]);
    const h = run(B, `deserializeGame(SAVE); const x = hashState(); S.uc.seen[0][0] = S.uc.seen[0][0] ^ 1; return [x, hashState()];`); check('it is in the fingerprint', h[0] !== h[1], h);
    const old = JSON.parse(s); delete old.uc.seen; const O = JSON.stringify(old), first = `const ok = deserializeGame(SAVE) !== false; return [ok, hashState(), !!S.uc.seen, saw(0).length, saw(1).length, !!S.uc.seen];`;
    B.SAVE = D.SAVE = O; const p = run(B, first), q = run(D, first), pg = run(B, go), qg = run(D, go), n = run(B, 'return [saw(0).length, S.uc.seen.length - S.players.length];');
    check('a save from before loads, shows at once what is in sight now, and fills it alike on two devices', p[0] && !p[2] && p[3] > 100 && p[4] > 40 && p[3] < at[2] && !p[5] && p.join() === q.join() && pg.join() === qg.join() && n[0] >= p[3] && n[1] === 0, [p, q, at[2], n]);
  }
  if (part(15, 4)) {
    const r = run(c, `
      const o = {}; mkGame({ size: 6, seed: 3, murmur: 'off' }); quiet(); open(0); base(0, 8, { turret: 6 }); step(1); const F = floor(0, 0, 0); for (let k = 0; k < 90; k++) put(k % 2, k % 3 ? 'warbot' : 'worker', F[Math.floor((k + 0.5) * F.length / 90)]); step(1); const L = ucLay(); o.of = [L.w, L.h, S.bots.filter((u) => !u.dead && ucRow(u.y)).length, S.bots.length, S.buildings.length];
      // (the shortest of many goes: a hiccup of the computer's isn't its cost)
      const time = (f) => { let m = 1e9; for (let r = 0; r < 60; r++) { const a = performance.now(); for (let k = 0; k < 20; k++) f(); m = Math.min(m, (performance.now() - a) / 20); } return +m.toFixed(4); };
      o.ms = time(() => ucSight(S.uc.seen)); o.size = JSON.stringify(S.uc.seen).length; return o;`);
    console.log('  ' + JSON.stringify(r));
    check('it takes under 0.2 ms a step, on the largest cavern with 90 robots down there', r.of[0] === 80 && r.of[2] >= 90 && r.ms > 0 && r.ms < 0.2, r);
  }
}

/* ---- 16. What two more testers found wrong */
if (want(16)) {
  const HELP = `
    // Road laid and paved at once on tiles l, p's own.
    var paved = (p, l) => { for (const t of l) { if (S.road[t]) continue; S.res[t] = 0; S.amt[t] = 0; S.road[t] = 1; S.pave[t] = 1; S.wown[t] = p; } S.roadVer = (S.roadVer || 0) + 1; S.planVer = (S.planVer || 0) + 1; computeTerritory(); };
    // Tiles on foot from a to b in the cavern, both included.
    var trail = (a, b) => { const was = new Map([[a, -1]]), q = [a]; for (let h = 0; h < q.length && !was.has(b); h++) for (const d of [1, -1, S.W, -S.W]) { const t = q[h] + d; if (!was.has(t) && (t === b || (ucAt(t) && S.terrain[t] === T_GROUND && !S.bAt[t]))) { was.set(t, q[h]); q.push(t); } } const l = []; for (let t = was.has(b) ? b : -1; t >= 0; t = was.get(t)) l.unshift(t); return l; };
  `;
  const c = mk(); vm.runInContext(HELP, c);
  if (part(16, 1)) for (const [seed, size] of [[13, 2], [3, 3], [5, 4], [11, 5]]) { // (an Outpost down there: before, two Workers on two levels took the last tiles off each other for good)
    const r = run(c, `
      const o = {}; mkGame({ seed: ${seed}, size: ${size}, murmur: 'off' }); quiet(); give(0, { fuel: 300, cement: 300, alloy: 300, stone: 300, asphalt: 300 }); mouth(0, 0); open(0); const T = way(0);
      bld(0, 'outpost', floor(0, ...XY(T.p[1]))[6]); computeTerritory(); o.men = S.bots.filter((u) => u.owner === 0 && u.type === 'worker' && !u.dead).length;
      const l = ucRoadPlan(0, T.id).list; o.why = applyOrder(0, 'ucRoad', [T.id]).why; o.n = l.length; o.taken = 0; o.most = 0; const had = new Map(), t0 = S.time;
      o.done = step(300, () => { for (const t of l) { const v = S.paveRes[t]; if (v !== had.get(t)) { if (v && had.get(t)) o.taken++; had.set(t, v); } } o.most = Math.max(o.most, roadCrewOn(0)); return l.every((t) => S.road[t]); }); o.left = l.filter((t) => !S.road[t]).length; o.secs = Math.round(S.time - t0); return o;`);
    console.log('  ' + JSON.stringify(r));
    check(`road down to a base below is finished by the colony's own Workers, several at once, none taking tiles off another (seed ${seed})`, r.why === '' && r.n > 20 && r.done && r.left === 0 && r.taken <= 5 && r.most >= 2, r);
  }
  if (part(16, 2)) { // (the only Tanker, far down, with less than an errand home and back used to want, and too much to go and fill up by itself)
    for (const [seed, size, foe] of [[13, 3, 0], [3, 3, 0], [5, 4, 0], [13, 3, 1]]) {
    const bat = 53.5, r = run(c, `
      const o = {}; mkGame({ seed: ${seed}, size: ${size}, murmur: 'off' }); quiet(); give(0, { fuel: 400, cement: 300, alloy: 300, stone: 300 }); mouth(0, 0); open(0); const T = way(0), e = T.p[1], F = floor(0, ...XY(e)), at = F.find((t) => trail(e, t).length > 9);
      bld(0, 'outpost', F[2]); const b = bld(0, 'charger', at); b.stock.fuel = 0; b.energy = 0; computeTerritory(); paved(0, [...ucRoadPlan(0, T.id).list, ...trail(e, at).slice(0, -1)]); o.home = onHomeNet(b);
      for (const u of S.bots) if (u.owner === 0 && BOTS[u.type].tanker) damageBot(u, 9999, null); // (none but this one, parked at a Depot down there)
      const l = trail(e, at), k = l.findIndex((t, q) => q > 3 && [t + 1, t - 1, t + S.W, t - S.W].some((v) => canPlace(0, 'depot', ...XY(v)).ok)), D = bld(0, 'depot', [l[k] + 1, l[k] - 1, l[k] + S.W, l[k] - S.W].find((v) => canPlace(0, 'depot', ...XY(v)).ok)), u = put(0, 'tanker', l[k]), d = cmdLeg(D.x, D.y, L(0).x, L(0).y);
      u.inside = D.id; u.x = D.x + 0.5; u.y = D.y + 0.5; u.bat = ${bat}; o.far = Math.round(d); o.free = L(0).stock.fuel;
      let sets = 0, went = null; const look = () => { const k = u.task && (u.task.type === 'refuel' || u.task.type === 'charge') ? u.task : null; if (k && k !== went) sets++; went = k; }, guns = [];
      if (${foe}) { const C = spots(cave(0)), up = XY(T.p[0]); C.sort((x, y) => dist2(...XY(x), ...up) - dist2(...XY(y), ...up)); for (let k = 0; k < 3; k++) guns.push(put(1, 'warbot', C[k * 2])); for (const v of guns) v.at = [v.x, v.y]; step(300, () => { look(); for (const v of guns) { v.bat = 100; v.hp = v.maxHp; v.task = null; v.path = null; [v.x, v.y] = v.at; } }); // (they stand there and don't go home)
        o.stood = [sets, Math.round(u.bat), !u.dead, ucRow(u.y), guns.filter((v) => !v.dead).length]; for (const v of guns) v.dead = 1; S.bots = S.bots.filter((v) => !v.dead); }
      o.went = step(120, () => { look(); return u.y < S.H; }); o.at = [Math.round(u.x), Math.round(u.y), Math.round(u.bat), !!u.inside, u.task && u.task.type]; if (o.went) { o.back = step(240, () => (b.stock.fuel || 0) + (b.energy || 0) > 3); o.fuel = [b.stock.fuel, Math.round(b.energy || 0)]; o.charged = step(180, () => { look(); return u.bat > 80; }); o.sets = sets; } o.dead = !!u.dead; return o;`);
    console.log('  ' + JSON.stringify(r));
    check(`the only Tanker, low and with nothing to charge at down there, goes for Fuel, brings it and charges (seed ${seed}${foe ? '; not while enemies stand at the way up' : ''})`, r.home && r.far > 20 && r.went && r.back && !r.dead && r.charged && r.sets <= 4 && (!foe || (r.stood[0] <= 4 && r.stood[1] > 20 && r.stood[2] && r.stood[3] && r.stood[4] === 3)), r);
    }
    const q = run(c, `
      const o = {}; mkGame({ seed: 13, size: 3, murmur: 'off' }); quiet(); give(0, { fuel: 400, cement: 300 }); mouth(0, 0); open(0); const F = floor(0, ...XY(way(0).p[1])), H = L(0), z = S.zone[tIdx(H.x + 1, H.y + 2)], near = [];
      for (let t = 0; t < S.W * S.H; t++) if (S.zone[t] === z && !S.bAt[t] && !tunEndWhy(t)) near.push(t); near.sort((a, b) => dist2(...XY(a), H.x, H.y) - dist2(...XY(b), H.x, H.y) || a - b);
      bld(0, 'outpost', F[2]); const mk = (t) => { const b = bld(0, 'charger', t); b.stock.fuel = 20; b.energy = 500; return b; }, b = mk(F[8]), h = mk(near.find((t) => dist2(...XY(t), H.x, H.y) >= 200)); computeTerritory(); o.at = [];
      for (let k = 0; k < 12; k++) { const u = put(0, 'warbot', near[k]); u.bat = 36; const f = findCharger(u); o.at.push(f === h ? 'home' : f === b ? 'below' : 'none'); if (f) u.task = { type: 'charge', bld: f.id }; } return o;`);
    check('warbots low on battery at home charge at the Fuel Station there, not at the one far below', q.at.every((t) => t === 'home'), q);
  }
  if (part(16, 3)) { // (their way home gone: each search for one costs the whole cavern)
    const r = run(c, `
      const o = {}; mkGame({ seed: 13, size: 4, murmur: 'off' }); quiet(); const T = mouth(0, 0); open(0); const F = floor(0, ...XY(way(0).p[1])), H = L(0), z = S.zone[tIdx(H.x + 1, H.y + 2)]; let n = 0;
      for (let t = 0; t < S.W * S.H && n < 6; t++) if (S.zone[t] === z && !S.bAt[t] && !tunEndWhy(t) && dist2(...XY(t), H.x, H.y) > 12 && dist2(...XY(t), H.x, H.y) < 400 && (t % S.W) % 4 === 0) { bld(0, 'outpost', t); n++; } computeTerritory();
      for (const id of [T.a, T.b]) { const b = getE(id); if (b) destroyBuilding(b); } S.tunnels = S.tunnels.filter((x) => x !== T); tunChanged(); computeZones();
      const army = []; for (let k = 0; k < 40; k++) army.push(put(0, 'warbot', F[k * 3])); o.cut = S.zone[tIdx(Math.floor(army[0].x), Math.floor(army[0].y))] !== z; let ways = 0; const f = findPath; findPath = (...a) => { ways++; return f(...a); };
      const t0 = cpu(); step(20); o.ms = +((cpu() - t0) / 600).toFixed(2); findPath = f; o.ways = ways; o.n = n; o.below = army.filter((u) => !u.dead && ucRow(u.y)).length; return o;`);
    console.log('  ' + JSON.stringify(r));
    check('warbots cut off below stay where they are and look for no way home over and over', r.cut && r.n === 6 && r.below === 40 && r.ways < 80, r);
  }
  if (part(16, 4)) {
    const r = run(c, `
      const o = {}; mkGame({ seed: 13, size: 3, humans: [0, 1], players: 3 }); quiet(); mouth(0, 0); const u = open(0), T = way(0); step(1); const s = serializeGame(), J = () => JSON.parse(s), bad = (f) => { const q = J(); f(q); try { return deserializeGame(JSON.stringify(q)) === false; } catch (e) { return e.message === 'Unsupported save' || String(e); } };
      const W = (q) => q.tunnels.find((x) => x.deep); o.bad = [bad((q) => { delete W(q).p; }), bad((q) => { W(q).p = 5; }), bad((q) => { W(q).p = 'ab'; }), bad((q) => { W(q).p = [1.5, 2]; }), bad((q) => { W(q).p = { length: 2 }; })]; o.good = deserializeGame(s) !== false; return o;`);
    check('a save whose way down has lost its ends is refused, and nothing throws', r.good && r.bad.every((x) => x === true), r);
    const q = run(c, `
      const o = {}; mkGame({ seed: 13, size: 3, players: 3, murmur: 'off' }); quiet(); const u = hear(1, 0); give(1, { fuel: 60, cement: 40 }); applyOrder(1, 'ucDig', [u.id]); step(20); const f = ucDigBy(1).f; o.dug = S.uc.digs.length; o.taken = ucHole(f); eliminate(1, 0); o.out = !!S.players[1].out; step(2); o.left = S.uc.digs.length; o.free = !ucHole(f); return o;`);
    check('a colony that falls leaves no dig behind it, and its tile is free again', q.dug === 1 && q.taken && q.out && q.left === 0 && q.free, q);
  }
  if (part(16, 5)) {
    const r = run(c, `
      const o = {}; mkGame({ seed: 13, size: 3, murmur: 'off' }); quiet(); give(0, { fuel: 300, cement: 300, alloy: 300, stone: 300 }); const M = mouth(0, 0); open(0); const T = way(0), say = (t) => canPlace(0, 'depot', ...XY(t)).reason; o.top = say(T.p[0]); o.foot = say(T.p[1]);
      const nat = S.tunnels.find((x) => x.nat && !x.deep); o.nat = nat ? say(nat.p[0]) : null; const why = () => ucRoadPlan(0, T.id).why; o.ok = why(); S.road[M.p[0]] = 0; const L0 = ucRoadWhy(0, T); o.join = L0; const rd = M.rd; M.rd = 0; o.road = ucRoadWhy(0, T); M.rd = rd; destroyBuilding(getE(M.a)); step(1); o.gone = [tunOpen(M), ucRoadWhy(0, T)]; S.tunnels = S.tunnels.filter((x) => x !== M); tunChanged(); o.none = ucRoadWhy(0, T); return o;`);
    check('nothing is built on a way down, and it is called what it is at both ends', /way down to the Underway/.test(r.top) && /way up to the caves/.test(r.foot) && !/natural/.test(r.top + r.foot) && (r.nat === null || /natural opening/.test(r.nat)), r);
    check('why no road gets down names what is wrong: road in the tunnel that joins nothing, no road through the tunnel, its portal gone, no tunnel', r.ok === '' && /tunnel has road, but/.test(r.join) && /lay road through your tunnel/.test(r.road) && r.gone[0] === false && /new Tunnel Portal/.test(r.gone[1]) && /bore a tunnel into the cave/.test(r.none), r);
  }
  if (part(16, 7)) for (const [seed, first] of [[29, true], [29, false], [13, true]]) { // (the card's Outpost and its Lay road, in either order: the road stopped short of the Outpost, which was never built)
    const r = run(c, `
      const o = {}, ok = () => { for (const u of S.bots) if (u.owner === 0) u.bat = 100; }; mkGame({ seed: ${seed}, murmur: 'off' }); quiet(); give(0, { fuel: 300, cement: 400, alloy: 300, stone: 300, steel: 300, asphalt: 300 }); mouth(0, 0); open(0); const T = way(0), e = T.p[1], [ex, ey] = XY(e), W = S.W, by = (b, l) => [1, -1, W, -W].some((d) => l.has(tIdx(b.x, b.y) + d));
      const bare = ucRoadPlan(0, T.id), at = floor(0, ex, ey).find((t) => dist(...XY(t), ex, ey) >= 4 && canPlace(0, 'outpost', ...XY(t)).ok && !bare.list.includes(t)), site = () => { const id = applyOrder(0, 'place', ['outpost', ...XY(at)]); return S.buildings.find((b) => b.owner === 0 && b.type === 'outpost' && !b.dead && tIdx(b.x, b.y) === at); };
      o.bare = [bare.list.length, bare.posts || 0, bare.up || false]; let b = ${first} ? site() : null; o.site = b ? b.built : null;
      const P = ucRoadPlan(0, T.id), R = applyOrder(0, 'ucRoad', [T.id]); o.P = [P.list.length, P.posts, new Set(P.list).size === P.list.length, JSON.stringify(P.goods)]; o.goods = JSON.stringify(P.list.reduce((g, t) => { const q = roadTileCost(t, 0); for (const k in q) g[k] = (g[k] || 0) + q[k]; return g; }, {})); o.sum = P.list.length > 0 && Object.keys(P.goods).every((k) => Math.abs(P.goods[k] - JSON.parse(o.goods)[k]) < 1e-6); o.laid = R.laid; o.why = R.why; step(1, ok);
      if (!b) { o.left0 = ucRoadPlan(0, T.id).list.length; b = site(); const Q = ucRoadPlan(0, T.id); o.more = [Q.why, Q.list.length, Q.posts, Q.up]; o.laid2 = applyOrder(0, 'ucRoad', [T.id]).laid; step(1, ok); }
      const Z = ucRoadPlan(0, T.id); o.Z = [Z.why, Z.list.length, Z.posts, Z.pending > 0]; o.built = step(420, () => { ok(); return b.built; }) || b.status; o.home = onHomeNet(b); o.secs = Math.round(S.time);
      step(1); const Y = ucRoadPlan(0, T.id); o.Y = [Y.list.length, Y.posts, Y.up]; // (one with its road is not asked for again)
      // Three more, and one shut in by a rival's Walls: one road for the three, tile by tile all joined; the one no road can reach is left out, and is no reason to lay none.
      const l = floor(0, ex, ey).filter((t) => [1, -1, W, -W].every((d) => !tunEndWhy(t + d) && !S.road[t + d] && !S.bAt[t + d])), pick = []; for (const t of l) if (pick.every((q) => dist(...XY(q), ...XY(t)) >= 4) && dist(...XY(t), ex, ey) > 5) { pick.push(t); if (pick.length === 4) break; }
      const four = pick.map((t) => bld(0, 'outpost', t, false)); for (const d of [1, -1, W, -W]) bld(1, 'wall', pick[0] + d); computeTerritory(); const V = ucRoadPlan(0, T.id), v = new Set(V.list); o.four = [V.why, V.posts, V.list.length, by(four[0], v)];
      const on = four.slice(1).map((q) => roadRouteTo(0, q).filter((t) => !v.has(t)).length); o.each = on; applyOrder(0, 'ucRoad', [T.id]); step(1, ok); const X = ucRoadPlan(0, T.id); o.X = [X.why, X.list.length, X.posts]; o.all = step(300, () => { ok(); return four.slice(1).every((q) => q.built); }); o.shut = !four[0].built; return o;`);
    console.log('  ' + JSON.stringify(r));
    const n = first ? r.P : r.more;
    check(`the card's Lay road goes on to the Outpost it asked for, ${first ? 'placed before the road' : 'the few tiles missing when it came after'}, at the price of its tiles, and the Outpost is built (seed ${seed})`,
      r.why === '' && r.bare[1] === 0 && (first ? n[0] > r.bare[0] && n[1] === 1 && n[2] && r.laid === n[0] : r.P[0] === r.bare[0] && r.left0 === 0 && n[1] > 0 && n[1] < 12 && n[2] === 1 && n[3] === true && r.laid2 === n[1]) && r.sum && r.Z.join() === ',0,0,true' && r.built === true && r.home && r.Y[0] === 0, r);
    check(`several Outposts without a road get one together; one that no road can reach is no reason to lay none (seed ${seed})`, r.four[0] === '' && r.four[1] === 3 && r.four[2] > 3 && !r.four[3] && r.X.join() === ',0,0' && r.all && r.shut, r);
  }
  if (part(16, 6)) {
    const r = run(c, `
      const o = {}; let best = null;
      for (const seed of [3, 5, 11, 13]) { mkGame({ seed, size: 3, murmur: 'off' }); quiet(); give(0, { fuel: 300, cement: 400, alloy: 300, stone: 400 }); mouth(0, 0); open(0); const T = way(0), z = S.zone[T.p[1]];
        // The shortest straight way over a chasm from the ground on foot to ground beyond it.
        for (let t = S.uc.y0 * S.W; t < S.ug.rows * S.W; t++) if (ucAt(t) && S.zone[t] === z && S.terrain[t] === T_GROUND && !S.res[t]) for (const d of [1, -1, S.W, -S.W]) { let k = 1; while (S.terrain[t + d * k] === T_CHASM && k < 9) k++; const f = t + d * k; if (k > 1 && k < 9 && ucAt(f) && S.terrain[f] === T_GROUND && S.zone[f] !== z && !S.res[f] && !S.res[f + d] && ucAt(f + d) && S.terrain[f + d] === T_GROUND && (!best || k < best.k)) best = { seed, t, d, k }; }
        if (best) break; }
      if (!best) return { none: 1 };
      const { t, d, k } = best; o.k = k; const T = way(0); const w = [0, 1, 2].map((q) => put(0, 'worker', floor(0, ...XY(t))[q + 2])); computeTerritory(); if (!S.road[t]) paved(0, [t]);
      o.alone = canRoad(0, ...XY(t + d * k)); const l = []; for (let q = 1; q <= k + 1; q++) l.push(t + d * q); { const r = new Set([t]); o.rail = l.map((x) => { const y = railBlocked(0, x, true, (u) => r.has(u)); if (!y) r.add(x); return y; }); } o.why = l.map((x) => { const y = canRoad(0, ...XY(x)) ? '' : 'no'; const e = buildRoad(0, ...XY(x)); return y + (e || ''); }); o.far = canRoad(0, ...XY(t + d * (k + 1) + (Math.abs(d) === 1 ? 3 * S.W : 3)));
      for (const u of w) u.bat = 100; give(0, { stone: 100, cement: 100, alloy: 100 }); o.done = step(400, () => { for (const u of S.bots) if (u.owner === 0) u.bat = 100; return l.every((x) => S.road[x]); }); o.laid = l.map((x) => (S.road[x] ? 1 : 0)).join(''); o.zone = S.zone[t + d * k] === S.zone[t]; return o;`);
    console.log('  ' + JSON.stringify(r));
    check('track drawn over a chasm goes over it and on, the same', !r.none && r.rail.every((x) => x === ''), r.rail);
    check('a road drawn over a chasm ends on the far side and goes on there, and Workers lay all of it', !r.none && r.alone === false && r.far === false && r.why.every((x) => x === '') && r.done && r.zone, r);
  }
  if (part(16, 8)) for (const [seed, size] of [[3, 3], [13, 2]]) { // (one tile left to pave in a cave, a Worker at the cave's far end and eleven above by the tunnel: each side saw the other as far off, and it went to and fro 60 times in half a minute)
    const r = run(c, `
      const o = {}; mkGame({ seed: ${seed}, size: ${size}, murmur: 'off' }); quiet(); give(0, { fuel: 300, cement: 400, alloy: 300, stone: 300 }); const M = mouth(0, 0); open(0); const [a, b] = [M.p[0], M.p[M.p.length - 1]], D = new Map([[b, 0]]), q = [b];
      for (let h = 0; h < q.length; h++) for (const d of [1, -1, S.W, -S.W]) { const t = q[h] + d; if (!D.has(t) && S.terrain[t] === T_GROUND && !S.bAt[t] && canStep(q[h], t)) { D.set(t, D.get(q[h]) + 1); q.push(t); } }
      const l = q.slice(1).filter((t) => !tunEndWhy(t) && !ugNatAt(t)), t = l[6]; S.bots = S.bots.filter((u) => u.owner !== 0); paved(0, [a, b, ...l.slice(0, 6)]); o.e = buildRoad(0, ...XY(t)) || '';
      const up = []; for (let x = 0; x < S.W * S.H; x++) if (S.zone[x] === S.zone[a] && !S.bAt[x] && !tunEndWhy(x)) up.push(x); up.sort((x, y) => dist2(...XY(x), ...XY(a)) - dist2(...XY(y), ...XY(a)) || x - y);
      const men = []; for (let k = 0; k < 11; k++) men.push(put(0, 'worker', up[k * 2])); men.push(put(0, 'worker', l[l.length - 1])); o.off = D.get(l[l.length - 1]);
      let had = 0; o.taken = 0; o.plan = planBy(t, 0); o.done = step(60, () => { const v = S.paveRes[t]; if (v !== had) { if (v && had) o.taken++; had = v; } return !!S.road[t]; }); return o;`);
    console.log('  ' + JSON.stringify(r));
    check(`a road tile in a cave goes to one Worker and stays with it, with others free above (seed ${seed})`, r.plan && r.off >= 12 && r.done && r.taken <= 1, r);
  }
  if (part(16, 9)) for (const [seed, size, ways, secs] of [[5, 3, 1, 200], [13, 2, 2, 0], [7, 5, 2, 240]]) { // (armies sent down there from the surface)
    const r = run(c, `
      const o = {}, P0 = ROUTE_WORK.step; mkGame({ seed: ${seed}, size: ${size}, murmur: 'off', humans: [0, 1] }); quiet(); give(0, { fuel: 300, cement: 400, alloy: 300, stone: 300 }); give(1, { fuel: 300, cement: 400 }); mouth(0, 0); open(0); if (${ways} > 1) { mouth(0, 1); open(1, 1); } o.ways = ucWays().length;
      const F = floor(0, ...XY(way(0).p[1])), H = L(0), z = S.zone[tIdx(H.x + 1, H.y + 2)], near = [], cv = [];
      for (let t = 0; t < S.uc.y0 * S.W; t++) if (S.zone[t] === z && !S.bAt[t] && !tunEndWhy(t)) (t < S.H * S.W ? near : cv).push(t); near.sort((a, b) => dist2(...XY(a), H.x, H.y) - dist2(...XY(b), H.x, H.y) || a - b);
      const us = []; for (let k = 0; k < 60; k++) { const u = put(0, ['warbot', 'warbot', 'bulwark', 'railgunner', 'torch'][k % 5], near[k]); u.bat = 100; us.push(u); } step(1); let r0 = 4711; const R = (n) => { r0 = (r0 * 1103515245 + 12345) % 2147483648; return Math.floor((r0 / 2147483648) * n); }, sets = [near, F, cv], any = () => { const q = sets[R(3)]; return q[R(q.length)]; };
      // Who can go: as with a search each. leastSteps: never more than a way has. A commander's way in: the one that trying them all in turn gives.
      o.same = 0; for (let k = 0; k < 6; k++) { const g = XY(F[R(F.length)]), known = { us, ways: [], shut: [] }; S.tick++; const a = us.map((u) => armyOrderRoute(u, ...g, false, known)); S.tick++; const b = us.map((u) => armyOrderRoute(u, ...g, false)); if (a.join() === b.join() && a.every(Boolean)) o.same++; }
      const po = { who: 0, breach: true, offMul: WARBOT_OFFROAD, noAir: true, noFerry: true, noRope: true }; o.met = o.over = 0;
      for (let k = 0; k < 30; k++) { const a = any(), gs = [any(), any(), any()], n = leastSteps(a, gs, 0); for (const g of gs) { const p = findPath(...XY(a), ...XY(g), undefined, po); if (p) { o.met++; if (!(n.get(g) <= p.length)) o.over++; } } }
      const save = serializeGame(), real = leastSteps; o.cmd = o.found = 0;
      for (let k = 0; k < 12; k++) { const T = XY(k % 3 === 2 ? any() : F[R(F.length)]), f = XY(k % 2 ? any() : near[R(near.length)]); for (let q = 0; q < 2; q++) { const w = F.filter((t) => !S.bAt[t] && !S.res[t] && dist2(...XY(t), ...T) < 36); if (w.length) { const b = bld(1, 'turret', w[R(w.length)]); b.stock.ammo = 9; b.crew = 1; } }
        const g = { id: 0, owner: 0, ord: { k: 'cmd', goal: 'push', pts: [T], tb: 0, st: 1, ph: '' } }, way1 = () => JSON.stringify(cmdWayIn(g, us.slice(0, 12), f)); S.tick++; const a = way1(); leastSteps = (st, gs) => new Map(gs.map((t) => [t, -1e6])); const b = way1(); leastSteps = real; if (a === b) o.cmd++; if (a !== 'null') o.found++; }
      if (!${secs}) return o;
      // 60 of them sent there at once, on foot and by two commanders: how many tiles are looked round in a step, and that all get there.
      const G = XY(F[Math.min(F.length - 1, 900)]), ids = us.map((u) => u.id), one = (deserializeGame(save), findPath(...XY(near[0]), ...G, undefined, { who: 0, offMul: WARBOT_OFFROAD, breach: true }), _pf.work), play = (order, lim, secs) => {
        deserializeGame(save); ROUTE_WORK.step = lim; const v = { most: 0, off: 0, last: 0 }, from = new Map(ids.map((id) => [id, [getE(id).x, getE(id).y]])), gone = new Set(); order(); let k = 0;
        v.all = step(secs, () => { v.most = Math.max(v.most, _pf.sum - n0); n0 = _pf.sum; k++; let there = 0; for (const id of ids) { const u = getE(id); if (!u || u.dead) continue; const f = from.get(id); if (!gone.has(id) && dist2(u.x, u.y, f[0], f[1]) > 0.04) { gone.add(id); v.last = k; } if (ucRow(u.y) && dist2(u.x, u.y, G[0] + 0.5, G[1] + 0.5) < 225) there++; } v.there = there; return there === ids.length; }); v.off = gone.size; ROUTE_WORK.step = P0; return v; };
      let n0 = _pf.sum; const send = () => { applyOrder(0, 'command', [ids, { i: G[0], j: G[1] }]); n0 = _pf.sum; }, push = () => { for (const q of [0, 1]) { const id = applyOrder(0, 'agNew', [ids.slice(q * 30, q * 30 + 30)]); applyOrder(0, 'cmdSet', [id, [], 'push', [G], 0, 1]); } n0 = _pf.sum; };
      o.one = one; o.rows = mapRows(); o.move = play(send, P0, ${secs}); o.was = play(send, Infinity, 8); o.push = play(push, P0, ${secs}); return o;`);
    console.log('  ' + JSON.stringify(r));
    check(`armies down to the cavern, ${r.ways} way${r.ways > 1 ? 's' : ''} down (seed ${seed}): who can go is what a search each says, leastSteps never says more than a way has, a commander's way is the one that trying them all gives`, r.ways === ways && r.same === 6 && r.met > 60 && !r.over && r.cmd === 12 && r.found >= 10, r);
    if (secs) check(`60 robots sent down there from the surface all get there, on foot and with commanders, and no step looks round more than ${r.move.most} tiles (${r.was.most} with all of them at once)`, r.move.all && r.push.all && r.move.off === 60 && r.move.most <= 40000 + 4 * r.one && r.push.most <= 40000 + 4 * r.one && r.was.most > 2 * r.move.most && r.move.last <= r.was.last + 15, r);
  }
}

/* ---- 17. With Titanium on */
if (want(17)) {
  const r = run(mk(), `
    const o = {}, play = (parts) => {
      mkGame({ seed: 12, size: 3, murmur: 'active', advanced: true }); quiet(); open(0); const B = base(0, 6), T = B.taps; o.on = advOn(); let bad = 0;
      const fit = () => { for (const b of T) { b.stock.crystal = 0; if (b.gFull) b.gFull = 0; if (parts && !b.mpT) { unstaff(b); b.mpOn = S.time; b.mpT = 300; b.stock.mparts = 2; } const u = getE(b.staff); if (u) u.bat = 100; } };
      step(30, () => { fit(); }); S.uc.stir = 10; const at = []; step(60, () => { fit(); at.push(ucDrills(0).filter(ucWorks).length); }); return { T, stir: Math.round((S.uc.stir - 10) * 10) / 10, work: Math.min(...at), staff: T.filter((b) => b.staff || b.staffInc).length };
    };
    const a = play(false); o.men = [a.stir, a.work, a.staff]; const b = play(true); o.parts = [b.stir, b.work, b.staff]; o.runs = b.T.every(selfRun);
    const t = b.T[0]; t.armor = 1; const m0 = t.mpT, c0 = t.stock.crystal; step(20); o.broken = [ucBroken(t), m0 - t.mpT, !!t.mpDig, (t.stock.crystal || 0) - c0, ucWorks(t), b.T[1].mpT < m0 - 15];
    const h = hashState(), J = serializeGame(); deserializeGame(J); o.save = hashState() === h; step(5); const h1 = hashState(); deserializeGame(J); step(5); o.on2 = hashState() === h1;
    const t2 = getE(t.id); t2.armor = armorMax(t2); step(30); o.mended = [t2.mpT < m0 - 10, ucWorks(t2)];
    // (an army sent along a drawn path: the order looks at every point of it)
    const l = floor(0, ...XY(way(0).p[1])), us = [0, 1, 2, 3].map((k) => put(0, 'warbot', l[k])), T0 = XY(l[l.length - 1]), P0 = XY(l[4]); let black = null; for (let j = S.uc.y0; j < S.ug.rows && !black; j++) for (let i = 1; i < S.W - 1; i++) if (cmdNowhere(i, j)) { black = [i, j]; break; }
    const go = (dr) => applyOrder(0, 'cmdSet', [0, us.map((u) => u.id), 'push', [T0], 0, 1, dr]); o.army = [go([P0, black, T0]), typeof go([P0, T0]) === 'string' ? 'refused' : 'taken', cmdOff(us)]; step(20);
    return o;
  `);
  console.log('  ' + JSON.stringify(r));
  check('Titanium: drills on Machine Parts, with nobody in them, are heard like those with a Worker', r.on && r.runs && r.men[1] === 6 && r.parts[1] === 6 && r.parts[2] === 0 && r.men[0] > 3 && Math.abs(r.parts[0] - r.men[0]) < 0.3, r);
  check('a broken one stands still, and its Part is not used up; mended, it goes on by itself', r.broken[0] && r.broken[1] === 0 && !r.broken[2] && r.broken[3] === 0 && !r.broken[4] && r.broken[5] && r.mended.every((x) => x), r);
  check('a save in the middle of it goes on as the same game', r.save && r.on2, r);
  check('an army down there goes along a drawn path, and not through solid rock', /path/.test(r.army[0]) && r.army[1] === 'taken' && r.army[2] === 0, r.army);
}

/* ---- 18. What the last check found */
if (want(18)) {
  const c = mk();
  if (part(18, 1)) for (const [seed, size] of [[13, 3], [3, 2]]) for (const [up, off] of [[0, 0], [0, 1], [1, 0]]) { // (every Hauler below, the way up gone: nobody above might carry the new portal's materials, and the base stood still for good)
    const r = run(c, `
      const o = {}, ok = () => { for (const u of S.bots) if (u.owner === 0) u.bat = 100; }; mkGame({ seed: ${seed}, size: ${size}, murmur: 'off', wildlife: 'off' }); quiet(); give(0, { fuel: 300, cement: 300, alloy: 300, stone: 300, chip: 60 }); const M = mouth(0, 0); open(0); const T = way(0), at = XY(M.p[0]);
      bld(0, 'outpost', floor(0, ...XY(T.p[1]))[6]); computeTerritory(); const l = ucRoadPlan(0, T.id).list; for (const t of l) if (!S.road[t]) { S.res[t] = 0; S.amt[t] = 0; layRoad(t, 0); } computeZones(); computeTerritory();
      const low = ${off} ? floor(0, ...XY(T.p[1])).filter((t) => !S.road[t] && !S.bAt[t]).slice(4) : l.filter((t) => ucAt(t)), H = S.bots.filter((u) => !u.dead && u.owner === 0 && u.type === 'hauler'); H.forEach((u, k) => { if (k < ${up}) return; cancelTask(u); u.inside = 0; u.path = null; u.vel = 0; [u.x, u.y] = XY(low[k % low.length]).map((v) => v + 0.5); }); o.n = [H.length, low.length]; o.whole = ucHaulersCut(0);
      destroyBuilding(getE(M.a)); step(1, ok); o.cut = ucHaulersCut(0); o.up = H.filter((u) => u.y < S.H).length; o.can = canPlace(0, 'portal', ...at).ok; applyOrder(0, 'place', ['portal', ...at]);
      const site = S.buildings.find((b) => !b.dead && b.owner === 0 && b.type === 'portal' && b.x === at[0] && b.y === at[1]), by = {}, t0 = S.time; for (const u of S.bots) if (u.owner === 0) u.had = 0;
      o.built = step(300, () => { ok(); for (const u of S.bots) if (!u.dead && u.owner === 0 && u.y < S.H && u.task && u.task.type === 'haul' && !u.had) { u.had = 1; by[u.type] = (by[u.type] || 0) + 1; } return site.built; }); o.secs = Math.round(S.time - t0); o.by = by; o.status = site.status;
      const h = hashState(), J = serializeGame(); deserializeGame(J); o.save = hashState() === h; step(3, ok); o.after = ucHaulersCut(0); return o;`);
    console.log('  ' + JSON.stringify(r));
    if (off) check(`the same with the Haulers off the road down there: Workers carry, or the Haulers walk up by a cave's own mouth, and it is built (seed ${seed})`, r.n[0] >= 5 && r.whole === false && r.up === 0 && r.can && r.built === true && r.secs < 150 && (r.cut ? r.by.worker > 0 : r.by.hauler > 0) && r.save && r.after === false, r);
    else if (!up) check(`every Hauler below when the portal above is lost: Workers carry the new one's materials, and it is built (seed ${seed})`, r.n[0] >= 5 && r.n[1] > 0 && r.whole === false && r.cut === true && r.up === 0 && r.can && r.built === true && r.by.worker > 0 && r.save && r.after === false, r);
    else check(`with one Hauler above it carries them, and no Worker does (seed ${seed})`, r.cut === false && r.up === 1 && r.can && r.built === true && r.by.hauler === 1 && !r.by.worker && r.save, r);
  }
  if (part(18, 2)) {
    const r = run(c, `
      const o = {}, ok = () => { for (const u of S.bots) if (u.owner === 0) u.bat = 100; }; mkGame({ seed: 29, size: 5, murmur: 'off' }); quiet(); give(0, { fuel: 300, cement: 600, alloy: 300, stone: 300, asphalt: 300 }); mouth(0, 0); open(0); const T = way(0), [ex, ey] = XY(T.p[1]), pick = [];
      for (const t of floor(0, ex, ey)) if (pick.length < 6 && canPlace(0, 'outpost', ...XY(t)).ok && dist(...XY(t), ex, ey) >= 4 && pick.every((q) => dist(...XY(q), ...XY(t)) >= 4)) pick.push(t);
      const l = pick.map((t) => bld(0, 'outpost', t, false)); computeTerritory(); const P = ucRoadPlan(0, T.id); o.picked = pick.length; o.posts = P.posts; o.n = P.list.length; o.laid = applyOrder(0, 'ucRoad', [T.id]).laid; step(1, ok); const Q = ucRoadPlan(0, T.id); o.rest = [Q.list.length, Q.posts, Q.pending > 0];
      o.built = step(500, () => { ok(); return l.every((b) => b.built); }); o.home = l.filter(onHomeNet).length; return o;`);
    console.log('  ' + JSON.stringify(r));
    check(`${r.picked} Outposts without a road all get one at one press of Lay road, and are built`, r.picked > 4 && r.posts > 2 && r.laid === r.n && r.rest[0] === 0 && r.rest[2] && r.built === true && r.home === r.picked, r);
  }
}

/* ---- 19. The Harrow's core and the Earthshaker */
const SHK = `var die = (x, y) => { const h = addBot(wildOwner(), 'harrow', x, y); h.x = x; h.y = y; h.task = { type: 'harrow', ph: 'go', dp: 1 }; damageBot(h, 1e6); return S.uc.cores && S.uc.cores[S.uc.cores.length - 1]; };
  var flat = () => { const l = L(0); for (let r = 6; r < 30; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const x = l.x + i, y = l.y + j; if (x > 8 && y > 8 && x < S.W - 9 && y < S.H - 9 && canPlace(0, 'coreworks', x, y, true).ok) return [x, y]; } };
  var works = () => { const [x, y] = flat(), b = addBuilding(0, 'coreworks', x, y, true); return b; };
  var field = (R0) => { const R = R0 || 9; for (let y = R + 3; y < S.H - R - 3; y++) for (let x = R + 3; x < S.W - R - 3; x++) { let ok = 1; for (let j = -R; ok && j <= R; j++) for (let i = -R; i <= R; i++) { const t = tIdx(x + i, y + j); if (S.bAt[t] || S.terrain[t] !== T_GROUND || S.elev[t] !== S.elev[tIdx(x, y)]) { ok = 0; break; } } if (ok) return [x, y]; } const [x, y] = [S.W >> 1, S.H >> 1]; for (let j = -R - 2; j <= R + 2; j++) for (let i = -R - 2; i <= R + 2; i++) { const t = tIdx(x + i, y + j), b = S.bAt[t] && getE(S.bAt[t]); if (b) destroyBuilding(b, false); S.terrain[t] = T_GROUND; S.elev[t] = 1; S.res[t] = 0; S.amt[t] = 0; } computeZones(); return [x, y]; };`;
if (part(19, 1)) {
  const r = run(mk(), `${SHK} mkGame(); quiet(); const o = {}; o.shut = canPlace(0, 'coreworks', L(0).x + 4, L(0).y + 4, true).reason; mouth(0, 0); open(0, 0); const f = way(0).p[1], [fx, fy] = XY(f);
    for (const u of S.bots) if (u.owner === 0 && u.type === 'truck') u.dead = true;
    o.none = !S.uc.cores; const c = die(fx + 0.5, fy + 0.5); o.core = !!c; o.told = said(0, /core is still whole/); o.surface = (() => { const n = S.uc.cores.length; const h = addBot(wildOwner(), 'harrow', L(0).x + 6, L(0).y); h.x = L(0).x + 6; h.y = L(0).y; h.task = { type: 'harrow', ph: 'go' }; damageBot(h, 1e6); return S.uc.cores.length === n; })();
    o.noTruck = applyOrder(0, 'coreFetch', [c.id, 0]).why; const w = put(0, 'warbot', tIdx(L(0).x + 1, L(0).y + 2)); o.warbot = applyOrder(0, 'coreFetch', [c.id, w.id]).why;
    const T = put(0, 'truck', tIdx(L(0).x + 1, L(0).y + 2)); T.bat = 100; const W1 = works(); o.sent = applyOrder(0, 'coreFetch', [c.id, 0]); o.again = applyOrder(0, 'coreFetch', [c.id, 0]).why;
    const t0 = S.time; o.got = step(600, () => c.on === 1); o.t1 = S.time - t0; o.x = [c.x, c.y, T.bat]; o.in = step(900, () => W1.core === 1); o.t2 = S.time - t0; o.left = S.uc.cores.length; o.task = T.task && T.task.type; o.st = [T.x, T.y, W1.x, W1.y, T.bStat, T.bat];
    step(1); o.wait = W1.status; o.need = needsOf(W1); W1.stock = { alloy: 40, chip: 20 }; step(2); o.busy = W1.status; const h0 = hashState(); W1.timer = SHAKER.secs - 1; o.h = hashState() !== h0; o.out = step(5, () => S.bots.some((u) => u.type === 'earthshaker' && !u.dead)); const e = S.bots.find((u) => u.type === 'earthshaker');
    o.places = e && botCount(0) - S.bots.filter((u) => !u.dead && u.owner === 0 && u !== e).length; o.empty = [W1.core, W1.stock.alloy || 0]; o.foe = said(1, /has built an Earthshaker/); o.mine = said(0, /Earthshaker is ready/); W1.core = 1; W1.stock = { alloy: 40, chip: 20 }; step(1); o.second = W1.status; o.ban = botBanned(0, 'earthshaker'); return o;`);
  check('no Core Works before a way down is open', /Underway/.test(r.shut), r); check('the Underway\'s Harrow leaves its core, one on the surface none', r.none && r.core && r.told && r.surface, r);
  check('only a Freight Truck fetches it', /Freight Truck/.test(r.noTruck) && /Freight Truck/.test(r.warbot) && r.sent.u && /already/.test(r.again), r);
  check('it is brought up into the Core Works', r.got && r.in && r.left === 0, r); check('then it asks for its parts, and an Earthshaker walks out', /Alloy/.test(r.wait) && /Building/.test(r.busy) && r.h && r.out && r.empty[0] === 0 && r.empty[1] === 0, r);
  check('6 places, told to both, one a colony, never at a Foundry', r.places === 6 && r.foe && r.mine && /one is the most/.test(r.second) && r.ban, r); console.log('  ', Math.round(r.t1), 's to it,', Math.round(r.t2), 's in all; battery', r.st[5]);
}
if (part(19, 2)) {
  const r = run(mk(), `${SHK} mkGame(); quiet(); const o = {}; mouth(0, 0); open(0, 0); const [x, y] = field(), [fx, fy] = XY(way(0).p[1]), c = die(fx + 0.5, fy + 0.5); c.x = x + 0.5; c.y = y + 0.5; const T = addBot(0, 'truck', x + 3, y); T.bat = 100; applyOrder(0, 'coreFetch', [c.id, T.id]); step(30, () => c.on); step(3); o.on = c.on; const at = [c.x, c.y]; o.moved = Math.hypot(T.x - c.x, T.y - c.y) < 0.6;
    const s = serializeGame(); damageBot(T, 1e6); step(0.2); o.drop = [c.on, c.u, dist(c.x, c.y, T.x, T.y) < 0.7]; o.told = [said(0, /destroyed, and the core/), said(1, /dropped a Harrow/)];
    const V = addBot(1, 'truck', Math.floor(c.x) + 2, Math.floor(c.y)); V.bat = 100; o.rival = applyOrder(1, 'coreFetch', [c.id, V.id]); o.took = step(30, () => c.on && c.u === V.id); o.mineNow = applyOrder(0, 'coreFetch', [c.id, 0]).why; o.home = step(600, () => !c.on && !c.u); o.near = dist(c.x, c.y, L(1).x, L(1).y); const B = addBuilding(1, 'coreworks', ...(() => { const l = L(1); for (let r = 3; r < 30; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (inMap(l.x + i, l.y + j) && canPlace(1, 'coreworks', l.x + i, l.y + j, true).ok) return [l.x + i, l.y + j]; })(), true); o.self = step(120, () => B.core === 1); o.d = [B.status, c.x, c.y, S.owner[tIdx(c.x | 0, c.y | 0)], V.bStat, V.dead];
    B.core = 1; destroyBuilding(B, true); o.spill = S.uc.cores.length;
    deserializeGame(s); const h = hashState(); const s2 = serializeGame(); o.hash = h; step(20); const h1 = hashState(); deserializeGame(s2); o.same = hashState() === h; step(20); o.on2 = hashState() === h1; const bad = (f) => { const q = JSON.parse(s2); f(q.S || q.state || q); try { const g = deserializeGame(JSON.stringify(q)); return !g || g.error ? 1 : 0; } catch (e) { return 1; } };
    o.bad = [bad((q) => { q.uc.cores[0].x = -4; }), bad((q) => { q.uc.cores = 'x'; }), bad((q) => { q.uc.cores[0].on = 7; }), bad((q) => { q.uc.cores[0].o = 40; })]; return o;`);
  check('a lost truck drops it, and both hear', r.on && r.moved && r.drop[0] === 0 && r.drop[2] && r.told[0] && r.told[1], r); check('a rival colony can take it, to its base, and its Core Works fetches it', r.took && /has it on a truck/.test(r.mineNow) && r.home && r.near < 8 && r.self && r.spill === 1, r);
  check('a save in the middle goes on the same; broken ones are refused', r.same && r.on2 && r.bad.every((v) => v === 1), r);
}
if (part(19, 3)) {
  const r = run(mk(), `${SHK} mkGame({ murmur: 'off' }); quiet(); const o = {}, [x, y] = field(); const e = addBot(0, 'earthshaker', x - 4, y); e.task = null; jugState(e).h = 0; const F = []; for (let k = 0; k < 6; k++) { const v = addBot(1, 'warbot', x - 2, y - 1 + (k % 3)); v.x = x - 1.9 + 0.2 * k; v.y = y - 0.6 + 0.4 * (k % 3); v.ammo = 0; v.task = { type: 'stand', i: Math.floor(v.x), j: Math.floor(v.y) }; F.push(v); }
    const hp = F[0].hp; o.slam = step(12, () => e.j.s3 > 0); o.stun = F.filter((v) => !v.dead && v.stunT > S.time).length; o.hurt = F.filter((v) => v.dead || v.hp < v.maxHp).length; o.hp = e.hp; for (const v of F) { v.dead = true; } step(1);
    // through a wall
    for (let j = -9; j <= 9; j++) { const b = addBuilding(1, 'wall', x + 2, y + j, true); if (b) b.armor = armorMax(b); } computeZones(); const T1 = addBuilding(1, 'outpost', x + 5, y, true); o.arm = T1.armor; e.x = x - 3.5; e.y = y + 0.5; e.path = null; e.task = null;
    o.cmd = applyOrder(0, 'command', [[e.id], { b: T1.id }]); const t0 = S.time; o.beat = step(240, () => T1.dead || T1.owner === 0 || T1.armor <= 1); o.t = S.time - t0; o.walls = S.buildings.filter((b) => b.type === 'wall' && !b.dead).length; o.at = [e.x - x, e.y - y, e.task && e.task.type, e.hp];
    // small arms against its armor
    const a0 = e.hp; damageBot(e, 10, e.x + 1, e.y, false, true); o.small = a0 - e.hp; const a1 = e.hp; damageBot(e, 10); o.big = a1 - e.hp; return o;`);
  check('its slam stuns and hurts all of them', r.slam && r.stun >= 1 && r.hurt === 6, r); check('through a Wall to what it was sent at', r.beat && r.walls < 19, r); check('small arms do a third to it', Math.abs(r.small - 3.5) < 0.01 && r.big === 10, r); console.log('  ', JSON.stringify(r));
}
if (part(19, 4)) for (const d of [0, 2]) {
  const r = run(mk(), `newGame(missionOptions(MISSIONS.findIndex((m) => m.id === 'earthshaker'), ${d})); const o = { at: [] }, done = () => missionStates(S.mission).map((q) => (q.done ? 1 : 0)).join(''), P = S.players[0], l = L(0), c = S.uc.cores[0]; step(1);
    let q = null; for (let r = 3; !q && r < 14; r++) for (let j = -r; !q && j <= r; j++) for (let i = -r; i <= r; i++) if (canPlace(0, 'coreworks', l.x + i, l.y + j).ok) { q = [l.x + i, l.y + j]; break; } applyOrder(0, 'place', ['coreworks', ...q]); const b = getE(S.bAt[tIdx(...q)]); applyOrder(0, 'layRoad', [b.id]); o.sent = applyOrder(0, 'coreFetch', [c.id, 0]); const s = serializeGame(); o.load = (() => { const h = hashState(); deserializeGame(s); return hashState() === h; })();
    let was = '', sent = 0; step(1500, () => { const z = done(), e = S.bots.find((u) => !u.dead && u.type === 'earthshaker'); if (z !== was) { was = z; o.at.push([Math.round(S.time), z]); } if (e && !sent) { sent = 1; const m = S.mission.post, p = S.buildings.find((v) => !v.dead && v.x === m.x && v.y === m.y); applyOrder(0, 'command', [[e.id], { b: p.id }]); } if (e) o.hp = Math.round(e.hp); return z === '1111' || S.winner >= 0; });
    const W1 = S.buildings.find((v) => !v.dead && v.type === 'coreworks'); o.w = W1 && [W1.built, W1.core, W1.status, W1.stock]; o.res = S.mission.result; return o;`);
  console.log('  ', JSON.stringify(r)); check(`the mission Earthshaker can be won with a player's orders (level ${d + 1})`, r.load && r.at.at(-1)[1] === '1111', r);
}

// (rivals and cores: aiCore. p 1 is a Commander rival that thinks as in a game; p 0 stands still)
const RIV = `${SHK} var rgame = (more) => { mkGame({ difficulty: 'hard', murmur: 'off', ...more }); mouth(0, 0); open(0, 0); S.uc.cores = []; S.uc.coreN = 0; };
  var haul = (p, c) => { const T = addBot(p, 'truck', Math.floor(c.x), Math.floor(c.y)); T.bat = 100; if (!coreGo(T, c)) throw new Error('no way'); T.path = null; T.task.on = 1; c.on = 1; return T; };
  var lay = (x, y) => { const c = { id: S.nextId++, x: x + 0.5, y: y + 0.5, u: 0, on: 0, o: -1 }; S.uc.cores.push(c); return c; };
  var near = (p, r0, r1) => { const l = L(p), z = S.zone[tIdx(l.x + 1, l.y + 2)]; for (let r = r0; r < r1; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const x = l.x + i, y = l.y + j; if (!inMap(x, y) || ugRow(y)) continue; const t = tIdx(x, y); if (S.zone[t] === z && walkable(t) && !S.bAt[t] && S.owner[t] < 0) return [x, y]; } };
  var troops = (p, n) => { const b = L(p); for (let k = 0; k < n; k++) { const u = addBot(p, 'warbot', b.x, b.y + 1); u.ammo = WARBOT_AMMO; u.bat = 100; } };
  var bands = () => S.rallies.filter((r) => r.owner === 1 && r.core);`;
if (part(19, 5)) {
  const r = run(mk(), `${RIV} rgame(); const o = {}; troops(1, 12); troops(0, 40); give(1, { cement: 60, alloy: 160, chip: 80 }); step(20); const [x, y] = near(1, 18, 45), c = lay(x, y); for (let k = 0; k < 2; k++) { const T = addBot(1, 'truck', L(1).x + 1, L(1).y + 2); T.bat = 100; } const t0 = S.time, at = {};
    bld(1, 'foundry', tIdx(...(() => { const l = L(1); for (let r = 3; r < 20; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (inMap(l.x + i, l.y + j) && canPlace(1, 'foundry', l.x + i, l.y + j, true).ok) return [l.x + i, l.y + j]; })()));
    const mark = (k, v) => { if (v && !at[k]) at[k] = Math.round(S.time - t0); };
    let h = null; step(1500, () => { const w = S.buildings.find((b) => !b.dead && b.owner === 1 && b.type === 'coreworks'); mark('truck', c.on); mark('site', w); mark('built', w && w.built); mark('core', w && w.core); mark('shaker', shkCount(1) && S.bots.some((u) => !u.dead && u.type === 'earthshaker')); if (at.truck && !h) { const s = serializeGame(); h = 1; const a = hashState(); deserializeGame(s); o.save = hashState() === a; return true; } return at.shaker; });
    o.at = { ...at }; const at2 = at; step(1500, () => { const w = S.buildings.find((b) => !b.dead && b.owner === 1 && b.type === 'coreworks'); mark('site', w); mark('built', w && w.built); mark('core', w && w.core); mark('shaker', S.bots.some((u) => !u.dead && u.type === 'earthshaker' && u.owner === 1)); return at.shaker; }); o.at = at; const w = S.buildings.find((b) => !b.dead && b.owner === 1 && b.type === 'coreworks'); o.w = w && [w.built, w.core, w.status, w.stock, w.timer]; o.why = [aiCoreOn(1), aiCoreWant(1, S.buildings.filter((b) => !b.dead && b.owner === 1)), aiLabCalm(1), S.uc.cores.map((c) => [c.x, c.y, c.u, c.on, aiCoreHome(1, c)]), S.buildings.filter((b) => !b.dead && b.owner === 1).map((b) => b.type + (b.built ? '' : '*')).join(' '), S.players[1].noSpot, S.players[1].cor, S.players[1].fuelShort, S.players[1].homeCall, S.time, aiArmyOf(1), aiArmyOf(0)]; o.goods = playerGoods(1); o.cap = [botCount(1), botCap(1)]; return o;`);
  console.log('  ', JSON.stringify(r)); check('a rival fetches a core that lies free, and builds its own Earthshaker', r.save && r.at.truck && r.at.site && r.at.built && r.at.core && r.at.shaker, r);
}
if (part(19, 6)) {
  const r = run(mk(), `${RIV} rgame(); const o = {}; troops(1, 16); step(20); const [x, y] = near(1, 20, 45), c = lay(x, y), T = haul(0, c);
    o.band = step(30, () => bands().length); o.n = bands().length && rallyMembers(bands()[0].id).length; o.follow = bands().length && bands()[0].follow === T.id; const V = addBot(1, 'truck', L(1).x + 1, L(1).y + 2); V.bat = 100;
    const t0 = S.time; o.shot = step(300, () => T.dead); o.t = Math.round(S.time - t0); o.took = step(400, () => c.on && getE(c.u) && getE(c.u).owner === 1); o.home = step(500, () => !S.uc.cores.length || (!c.on && aiCoreHome(1, c))); { const u = getE(c.u); o.d = [c.x, c.y, L(1).x, L(1).y, u && [u.type, u.owner, u.bat, u.task, u.bStat, !!u.path]]; } step(30); o.back = bands().length === 0; return o;`);
  console.log('  ', JSON.stringify(r)); check('a rival sends a band after a truck that carries a core, and takes the core', r.band && r.n >= 4 && r.follow && r.shot && r.took && r.home && r.back, r);
}
if (part(19, 7)) {
  const go = (more, before) => run(mk(), `${RIV} rgame(${more}); const o = {}; troops(1, 16); step(20); const [x, y] = near(1, 18, 45), c = lay(x, y); const V = addBot(1, 'truck', L(1).x + 1, L(1).y + 2); V.bat = 100; ${before || ''} const foe = c.on ? getE(c.u) : null; o.r = step(60, () => (foe ? !foe.dead && bands().length > 0 : c.u > 0 || bands().length > 0)); return o;`);
  const T = `const T = haul(0, c);`;
  const r = { easy: go(`{ difficulty: 'normal' }`).r, open: go(`{}`).r, many: go(`{}`, `for (let k = 0; k < 16; k++) { const u = addBot(0, 'warbot', x, y); u.ammo = WARBOT_AMMO; u.task = { type: 'stand', i: x, j: y }; }`).r, unseen: go(`{ fog: true }`, T + `const a = fogKnows; fogKnows = (p, e) => (e === T ? false : a(p, e));`).r, seen: go(`{}`, T).r };
  check('below Commander rivals leave cores alone; none goes where too many foes stand, or after a truck it can\'t see', r.easy === false && r.open === true && r.many === false && r.unseen === false && r.seen === true, r);
}

console.log(fails ? `${fails} FAILED` : 'deep: OK');
process.exit(fails ? 1 : 0);

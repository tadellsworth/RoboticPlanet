// Headless checks of Caves under the map (UG in js/defs.js; js/caves.js), on a generated Standard map with the real game
// code and every order through the command path:
//  1. The grid: the same surface with caves or without, the caves' rows below it, 48 tiles at least between the levels.
//  2. Finding and opening one: a Survey shows a rough patch, a Bore into it shows the outline and breaks in at real floor.
//  3. Working in it: a road through the tunnel and in the cave, an Ore Mine that digs and whose Ore is hauled out.
//     Track goes in too, and a Freight Train runs from a station above to one in the cave.
//  4. Fighting in it: robots of both sides walk in by the portals and fight there; none on the other level shoots or claims.
//  5. A portal shot down seals the cave; a rival knows nothing of it but what it saw, heard or walked into.
//  6. A natural opening: anyone walks down it.
//  7. A Troop Carrier drives down into a cave and lets its riders out there; sent home by hand from inside, it brings them back up.
//  8. The mission that teaches them (Hollow Ground) can be played through, goal by goal.
//  9. Saves with caves load and play on to the same hash; the same game twice comes out the same; no caves unless asked.
// 10. A Worker paving in a cave reckons its way back to a charger above. 11. A road tile there stays with the Worker who has it.
// Run: node tools/caves-test.js
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories', 'caves', 'hubs', 'deep'];
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const mk = () => { const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c); return c; };
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

const NEW = `
  const mkGame = (caves, more) => newGame({ shape: 0, seed: 11, size: 2, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', caves, ...more });
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const quiet = () => { for (const P of S.players) P.aiT = 1e9; };
  const said = (p, re) => S.msgs.some((m) => re.test(m.text || ''));
  const XY = (t) => [t % S.W, (t / S.W) | 0];
`;

// ---- 1. The grid
const g = run(mk(), `${NEW}
  mkGame(false);
  const N = S.W * S.H, keys = ['terrain', 'elev', 'ramp', 'res', 'amt', 'road', 'owner', 'decor', 'fert'], a = {};
  for (const k of keys) a[k] = Array.from(S[k]).join();
  const plain = !S.ug && !S.cave && S.terrain.length === N && mapRows() === S.H, bots = S.bots.length;
  mkGame(true);
  const diff = keys.filter((k) => Array.from(S[k].subarray(0, N)).join() !== a[k]);
  let gap = 1e9, rock = true, inside = 0;
  for (const c of S.ug.c) for (const t of ugTiles(c)) { gap = Math.min(gap, ((t / S.W) | 0) - (S.H - 1)); inside++; }
  for (let t = N; t < S.W * S.ug.rows; t++) if (S.cave[t] !== 1 && S.terrain[t] !== T_ROCK) rock = false;
  const long = Object.keys(S).filter((k) => ArrayBuffer.isView(S[k]) && S[k].length !== S.W * S.ug.rows && S[k].length !== S.W * S.ug.rows * 4);
  const near = S.players.map((P) => { const L = getE(P.lander); return S.ug.c.map((c) => dist2(c.x, c.y, L.x, L.y)).sort((x, y) => x - y).map((d) => +Math.sqrt(d).toFixed(2)).join(); });
  const dig = S.ug.c.map((c) => Math.min(...S.ug.c.filter((d) => d !== c && d.g === c.g).map((d) => Math.sqrt(dist2(c.x, c.y, d.x, d.y)) - c.r - d.r)));
  return { plain, diff, gap, rock, inside, long, near, n: S.ug.c.length, bots: [bots, S.bots.length], fields: S.ug.c.every((c) => ugTiles(c).some((t) => S.res[t] === R_ORE) && ugTiles(c).some((t) => S.res[t] === R_CRYSTAL)), dig };
`);
check('no caves unless they are asked for, and the grid is as it always was', g.plain, g);
check('with them, the surface is tile for tile the same', g.diff.length === 0 && g.bots[0] === g.bots[1], g);
check('the caves are rows below it, solid rock between, at least 48 tiles from the surface everywhere', g.gap >= 48 && g.rock && g.inside > 100 && g.long.length === 0, g);
check('each colony has the same caves at the same distances, with Ore and Crystal in every one', g.near[0] === g.near[1] && g.n >= 4 && g.fields, g);

// ---- 2. Survey, Bore, in
const c2 = mk();
const s2 = run(c2, `${NEW}
  mkGame(true, { }); quiet();
  const L = getE(S.players[0].lander), R = getE(S.players[1].lander);
  Object.assign(L.stock, { fuel: 200, cement: 300, alloy: 200, chip: 60, fiber: 200, stone: 60, ammo: 60, asphalt: 60 });
  const C = S.ug.c.slice().sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y))[0];
  const tn = addBot(0, 'tunneler', L.x + 1, L.y + 2);
  // The entrance: the nearest open tile to the cave that the Tunneler can drive to, 5 tiles or more from its middle.
  const W = S.W, spots = [];
  for (let y = 1; y < S.H - 1; y++) for (let x = 1; x < W - 1; x++) { const t = tIdx(x, y), d = Math.sqrt(dist2(x, y, C.x, C.y)); if (d > C.r + 3 && !tunEndWhy(t) && S.zone[t] === botZone(tn) && dist2(x, y, L.x, L.y) > 16 && (S.owner[t] < 0 || S.owner[t] === 0)) spots.push([d, t]); }
  spots.sort((a, b) => a[0] - b[0]);
  const s = spots[0][1], line = (a, b) => { const o = [a]; let [x, y] = XY(a); const [gx, gy] = XY(b); while (x !== gx || y !== gy) { x += Math.sign(gx - x); y += Math.sign(gy - y); o.push(tIdx(x, y)); } return o; };
  const blind = line(s, tIdx(C.x, C.y)); blind[blind.length - 1] += S.ug.k * W;
  const before = applyOrder(0, 'bore', [tn.id, blind]).why;
  const why = applyOrder(0, 'survey', [tn.id]).why, kn0 = ugKnows(0, C);
  step(UG.survey + 1);
  const kn1 = ugKnows(0, C), P = ugPatch(C), off = Math.sqrt(dist2(P.x, P.y, C.x + 0.5, C.y + 0.5));
  // (at the patch, by its middle, not the cave's own)
  const aim = tIdx(clamp(Math.floor(P.x), 1, W - 2), clamp(Math.floor(P.y), 1, S.H - 2)), rt = line(s, aim); rt[rt.length - 1] += S.ug.k * W;
  const r = applyOrder(0, 'bore', [tn.id, rt]).why;
  let knAt2 = 0;
  const t0 = S.time;
  const T = () => (S.tunnels || []).find((q) => q.o === 0);
  const done = step(900, () => { if (!knAt2 && ugKnows(0, C) >= 2 && T() && !T().op) knAt2 = T().d; return T() && T().op; });
  const X = T() && T().p[T().p.length - 1];
  Object.assign(globalThis, { FX: { C: C.id, tn: tn.id, T: T() && T().id, X } });
  return { before, why, kn0, kn1, off, r, knAt2, done, secs: Math.round(S.time - t0), tiles: T() && T().p.length, floor: X >= S.H * W && ugCaveAt(X) === C, kn: C.kn, op: C.op, b: T() && T().b, tnRow: ugRow(tn.y), sameZone: S.zone[X] === S.zone[tIdx(L.x, L.y)] || S.zone[X] === botZone(tn), msgs: S.msgs.map((m) => m.text).slice(-6) };
`);
check('a Bore down into rock you know nothing of is refused', /Survey first/.test(s2.before), s2);
check('a Survey finds the cave: a rough patch, near it and not exact', s2.why === '' && s2.kn0 === 0 && s2.kn1 === 1 && s2.off <= 3, s2);
check('a Bore at the patch shows the outline when near and breaks in on open floor, with no portal there', s2.r === '' && s2.knAt2 > 0 && s2.done && s2.floor && s2.op === 1 && s2.kn[0] === 3 && !s2.b && s2.tnRow, s2);
check('the cave is joined to the surface by that tunnel only; the rival knows nothing of it', s2.sameZone && s2.kn[1] === 0, s2);

// ---- 3. Working in it
const s3 = run(c2, `${NEW}
  const C = S.ug.c[FX.C - 1], T = S.tunnels.find((q) => q.id === FX.T), L = getE(S.players[0].lander), W = S.W, A = getE(T.a), B = { x: T.p[T.p.length - 1] % S.W, y: (T.p[T.p.length - 1] / S.W) | 0 };
  const lay = applyOrder(0, 'tunLay', [T.a, 'road']).why;
  // A mine beside the ore and road from it to where the tunnel opens into the cave; road from the Command Base to the portal above.
  const ore = ugTiles(C).filter((t) => S.res[t] === R_ORE), best = ugTiles(C).filter((t) => canPlace(0, 'mine', t % W, (t / W) | 0).ok).map((t) => [ore.filter((o) => dist2(o % W, (o / W) | 0, t % W, (t / W) | 0) <= 16).length * 4 - dist(t % W, (t / W) | 0, B.x, B.y), t]).sort((a, b) => b[0] - a[0])[0];
  const mineAt = XY(best[1]), pl = applyOrder(0, 'place', ['mine', mineAt[0], mineAt[1]]);
  const flood = (from, to) => { // (open tiles a road can go on, from beside one building to beside the other)
    const prev = new Map([[from, -1]]), q = [from];
    for (let h = 0; h < q.length; h++) { const a = q[h]; for (const d of [1, -1, W, -W]) { const u = a + d; if (prev.has(u)) continue; if (u === to) { const o = []; let x = a; while (x !== from && x !== -1) { o.push(x); x = prev.get(x); } return o; } if (S.bAt[u] || !canStep(a, u) || !(S.road[u] || canRoad(0, u % W, (u / W) | 0))) continue; prev.set(u, a); q.push(u); } }
    return null;
  };
  const inside = flood(tIdx(B.x, B.y), best[1]), above = flood(tIdx(L.x, L.y), tIdx(A.x, A.y));
  const rd = applyOrder(0, 'paths', [{ add: [...(inside || []), ...(above || [])], kind: 1 }]);
  const m = () => getE(S.bAt[best[1]]), inCave0 = ugTiles(C).filter((t) => S.res[t] === R_ORE).reduce((n, t) => n + S.amt[t], 0);
  let built = 0, mined = 0, hauled = 0, haulIn = 0;
  step(900, () => {
    const b = m();
    if (b && b.built && !built) built = Math.round(S.time);
    for (const u of S.bots) if (!u.dead && u.owner === 0 && u.carry === 'ore' && u.task && u.task.src === (b && b.id)) { if (ugRow(u.y)) haulIn = 1; else if (haulIn && !u.under) hauled = Math.round(S.time); }
    return hauled && b.stock.ore !== undefined;
  });
  const left = ugTiles(C).filter((t) => S.res[t] === R_ORE).reduce((n, t) => n + S.amt[t], 0);
  FX.mine = m() && m().id;
  // (whose land: the mine's own small ring, in the cave alone; the surface right over it is as it was)
  const own = ugTiles(C).filter((t) => S.owner[t] === 0).length, over = ugTiles(C).filter((t) => S.owner[ugFold(t)] === 0).length;
  return { lay, pl: pl && (pl.reason || pl.ok), mineAt, inside: inside && inside.length, above: above && above.length, rd, built, dug: inCave0 - left, hauled, road: tunRoad(T), own, over, st: m() && m().status, staff: m() && m().staff };
`);
check('road goes through the tunnel and in the cave, and a mine is built there', s3.lay === '' && s3.pl === true && s3.rd.why === '' && s3.built > 0 && s3.road, s3);
check('the mine digs the cave\'s Ore, and Haulers fetch it out through the tunnel', s3.dug > 0 && s3.hauled > 0, s3);
check('the ground it holds is the cave\'s, not the surface\'s above it', s3.own > 0 && s3.over === 0, s3);

// ---- 3b. Track in it (on a copy of the game: what follows goes on without it)
const c3 = mk();
vm.runInContext(`globalThis.SAVED = ${JSON.stringify(vm.runInContext('serializeGame()', c2))}; globalThis.FX = ${JSON.stringify(vm.runInContext('FX', c2))};`, c3);
const s3b = run(c3, `${NEW}
  deserializeGame(SAVED); quiet();
  const C = S.ug.c[FX.C - 1], T = S.tunnels.find((q) => q.id === FX.T), W = S.W, A = getE(T.a), B = { x: T.p[T.p.length - 1] % S.W, y: (T.p[T.p.length - 1] / S.W) | 0 }, L = getE(S.players[0].lander);
  Object.assign(L.stock, { cement: 300, alloy: 200, chip: 60, stone: 80 });
  // A Rail Station near each portal, on that portal's level, and track from it to the portal.
  const bare = (t) => !railBlocked(0, t) && !S.road[t] && !S.bAt[t];
  const line = (from, to) => { const prev = new Map([[from, -1]]), q = [from]; for (let h = 0; h < q.length; h++) for (const d of [1, -1, W, -W]) { const u = q[h] + d; if (prev.has(u)) continue; if (to(u)) { const o = []; let x = q[h]; while (x !== from && x !== -1) { o.push(x); x = prev.get(x); } return [u, o]; } if (bare(u) && q.length < 4000) { prev.set(u, q[h]); q.push(u); } } return null; };
  const put = (P) => {
    const deep = ugRow(P.y), spots = [];
    for (let y = P.y - 9; y <= P.y + 9; y++) for (let x = P.x - 9; x <= P.x + 9; x++) if (inMap(x, y) && ugRow(y) === deep && dist2(x, y, P.x, P.y) >= 9 && canPlace(0, 'station', x, y).ok) spots.push([dist2(x, y, P.x, P.y), x, y]);
    spots.sort((a, b) => a[0] - b[0]);
    for (const [, x, y] of spots.slice(0, 60)) { const st = tIdx(x, y), r = line(tIdx(P.x, P.y), (u) => u === st); if (r && r[1].length > 1) return { x, y, way: r[1] }; }
    return null;
  };
  const a = put(A), b = put(B);
  if (!a || !b) return { a, b };
  const pa = applyOrder(0, 'place', ['station', a.x, a.y]), pb = applyOrder(0, 'place', ['station', b.x, b.y]);
  const lay = applyOrder(0, 'paths', [{ rail: [...a.way, ...b.way] }]);
  const inside = applyOrder(0, 'tunLay', [T.a, 'rail']).why;
  const at = (q) => getE(S.bAt[tIdx(q.x, q.y)]);
  for (let k = 0; k < 6; k++) addBot(0, 'worker', L.x + 1, L.y + 2);
  const roads = [a, b].map((q) => applyOrder(0, 'layRoad', [at(q).id]));
  const done = step(1200, () => at(a) && at(a).built && at(b) && at(b).built && tunRail(T) && railLinked(at(a), at(b)));
  const u = addBot(0, 'freight', a.x, a.y + 1); u.bat = 100; enterBuilding(u, at(a));
  u.task = { type: 'home', bld: at(b).id };
  const sent = goTo(u, b.x, b.y);
  let hid = false;
  const there = step(240, () => { if (S.cave[tIdx(Math.floor(u.x), Math.floor(u.y))] === 3) hid = true; return u.inside === at(b).id; });
  return { roads, pa: pa && (pa.reason || pa.ok), pb: pb && (pb.reason || pb.ok), lay, inside, done, rl: T.rl, rail: tunRail(T), stations: [at(a) && at(a).built, at(b) && at(b).built], sent, there, hid, u: [u.x, u.y, u.inside, u.dead], a: [a.x, a.y, a.way.length], b: [b.x, b.y, b.way.length] };
`);
check('a Rail Station and track go in the cave, and a Freight Train runs down to it through the tunnel', s3b.done && s3b.sent && s3b.there && s3b.hid, s3b);

// ---- 4. Fighting in it
const s4 = run(c2, `${NEW}
  const C = S.ug.c[FX.C - 1], T = S.tunnels.find((q) => q.id === FX.T), W = S.W, A = getE(T.a), B = { x: T.p[T.p.length - 1] % S.W, y: (T.p[T.p.length - 1] / S.W) | 0 };
  const free = ugTiles(C).filter((t) => S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t]).sort((a, b) => dist2(...XY(b), B.x, B.y) - dist2(...XY(a), B.x, B.y));
  // One of mine and one of theirs start on the surface by the portal, their Warbot a way off, and go where they are sent: into the cave.
  const st = tunStand(T, 0), [sx, sy] = XY(st), mine = addBot(0, 'warbot', sx, sy);
  // (one more of theirs right over the cave: neither level's robots see or shoot the other's)
  const [gx, gy] = XY(free[0]);
  const go = applyOrder(0, 'command', [[mine.id], { i: gx, j: gy }]);
  const inTime = step(120, () => ugRow(mine.y) && !mine.under && dist2(mine.x, mine.y, gx + 0.5, gy + 0.5) < 9);
  const over = []; { const f = ugFold(tIdx(gx, gy)); for (let r = 0; r < 6 && !over.length; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const u = f + dj * W + di; if (!over.length && S.terrain[u] === T_GROUND && !S.bAt[u]) over.push(u); } }
  const above = addBot(1, 'warbot', ...XY(over[0])); above.post = null;
  const hp0 = mine.hp;
  step(15);
  const apart = mine.hp === hp0 && above.hp === above.maxHp && !above.dead;
  above.dead = true;
  const foe = addBot(1, 'warbot', sx, sy), foe2 = addBot(1, 'warbot', sx, sy);
  const go2 = applyOrder(1, 'command', [[foe.id, foe2.id], { i: gx, j: gy }]);
  let foeIn = 0, foeUnder = 0, hit = 0, dead = 0;
  step(180, () => {
    if (S.cave[tIdx(Math.floor(foe.x), Math.floor(foe.y))] === 3) foeUnder = 1; // (the tunnel's own floor)
    if (ugRow(foe.y) && ugCaveAt(tIdx(Math.floor(foe.x), Math.floor(foe.y))) === C) foeIn = 1;
    if (foeIn && (foe.hp < foe.maxHp || foe2.hp < foe2.maxHp)) hit |= 1;
    if (mine.hp < hp0) hit |= 2;
    dead = (mine.dead ? 1 : 0) + (foe.dead ? 1 : 0) + (foe2.dead ? 1 : 0);
    return hit === 3 && dead;
  });
  return { go, inTime, apart, go2, foeIn, foeUnder, hit, dead, kn: C.kn, mine: [mine.x, mine.y, mine.hp, mine.dead], foe: [foe.x, foe.y, foe.hp, foe.dead], B: [B.x, B.y] };
`);
check('a robot of mine sent into the cave walks in through the portal', s4.inTime, s4);
check('robots right above each other, one on each level, neither see nor shoot each other', s4.apart, s4);
check('the enemy\'s robots walk in through my portal, and both sides shoot and fall there', s4.foeIn && s4.foeUnder && s4.hit === 3 && s4.dead > 0, s4);
check('having been inside, the rival knows the cave', s4.kn[1] === 3, s4);

// ---- 5. Sealed
const s5 = run(c2, `${NEW}
  const C = S.ug.c[FX.C - 1], T = S.tunnels.find((q) => q.id === FX.T), A = getE(T.a), L = getE(S.players[0].lander), out = tIdx(L.x, L.y);
  const joined = S.zone[FX.X] === S.zone[out];
  for (const u of S.bots) if (u.owner === 1 && ugRow(u.y)) u.dead = true;
  destroyBuilding(A, true); step(1);
  const shut = !tunOpen(T) && S.zone[FX.X] !== S.zone[out];
  return { joined, shut };
`);
check('its portal shot down, the cave is sealed', s5.joined && s5.shut, s5);

// ---- 7. Saves, twice the same
const s7 = run(c2, `${NEW}
  const h = () => hashState() >>> 0;
  const j = serializeGame(), h0 = h(); step(20); const h1 = h();
  deserializeGame(j); const r0 = h(); step(20); const r1 = h();
  let bad = '';
  const o = JSON.parse(j); o.ug.rows += 3; try { deserializeGame(JSON.stringify(o)); bad += 'rows '; } catch (e) { /* refused */ }
  const o2 = JSON.parse(j); delete o2.ug; try { deserializeGame(JSON.stringify(o2)); bad += 'none '; } catch (e) { /* refused */ }
  const o3 = JSON.parse(j); o3.ugl.terrain[0] += 1; try { deserializeGame(JSON.stringify(o3)); bad += 'runs '; } catch (e) { /* refused */ }
  const o4 = JSON.parse(j); o4.ugl.nothing = [1, 0]; try { deserializeGame(JSON.stringify(o4)); bad += 'layer '; } catch (e) { /* refused */ }
  const o5 = JSON.parse(j); delete o5.ugl; try { deserializeGame(JSON.stringify(o5)); bad += 'no-runs '; } catch (e) { /* refused */ }
  return { same: h0 === r0, on: h1 === r1, bad, kb: Math.round(j.length / 1024) };
`);
check('a save with caves loads to the same game and plays on the same; one with the wrong rows is refused', s7.same && s7.on && !s7.bad, s7);
const s7b = run(mk(), `${NEW}
  mkGame(true, { size: 5, humans: [] }); step(1); const h = hashState() >>> 0; deserializeGame(serializeGame()); return { rows: S.ug && S.ug.rows, same: (hashState() >>> 0) === h };
`);
check('a Planetary map with caves saves and loads too', s7b.rows > 300 && s7b.same, s7b);
const twice = [0, 1].map(() => run(mk(), `${NEW}
  mkGame(true, { size: 3, humans: [], victory: 'capture', upgrades: 'full' }); const o = []; for (let k = 0; k < 4; k++) { step(30); o.push(hashState() >>> 0); } return o;
`));
check('the same game with caves twice: the same hashes', JSON.stringify(twice[0]) === JSON.stringify(twice[1]), twice);

// ---- 6. A natural opening
const s6 = run(mk(), `${NEW}
  mkGame(true, { size: 4 }); quiet();
  const T = S.tunnels.find((q) => q.nat), [a, b] = T.p, [x, y] = XY(a), [i, j] = XY(b), c = ugCaveAt(b);
  const out = [0, 1].map((p) => { const L = getE(S.players[p].lander); return S.zone[a] === S.zone[tIdx(L.x + 2, L.y + 2)]; });
  const u = addBot(1, 'warbot', x + 1, y); step(0.1);
  const go = ugTiles(c).filter((t) => S.terrain[t] === T_GROUND && !S.res[t] && t !== b).sort((p, q) => dist2(...XY(q), i, j) - dist2(...XY(p), i, j))[0];
  const kn = c.kn.slice(), res = applyOrder(1, 'command', [[u.id], { i: go % S.W, j: (go / S.W) | 0 }]);
  const inn = step(120, () => ugRow(u.y) && dist2(u.x, u.y, (go % S.W) + 0.5, ((go / S.W) | 0) + 0.5) < 2);
  const back = applyOrder(1, 'command', [[u.id], { i: x + 1, j: y }]), up = step(120, () => !ugRow(u.y));
  const ban = (S.owner[a] = 0, canPlace(0, 'outpost', x, y).reason);
  return { n: S.tunnels.filter((q) => q.nat).length, zones: S.zone[a] === S.zone[b], kn, res, inn, up, knows: c.kn.slice(), ban, fold: ugFold(b) === a };
`);
check('a natural opening, right above its cave: anyone walks down it and back up', s6.fold && s6.zones && s6.inn && s6.up, s6);
check('both see its outline from the start, and know it all once inside; nothing is built on it', s6.kn.every((v) => v === 2) && s6.knows[1] === 3 && s6.knows[0] === 2 && /natural opening/i.test(s6.ban), s6);

// ---- 7. A Troop Carrier in a cave
const s8 = run(mk(), `${NEW}
  mkGame(true, { size: 4 }); quiet();
  const T = S.tunnels.find((q) => q.nat), [a, b] = T.p, c = ugCaveAt(b), L = getE(S.players[0].lander), bar = preBuild(0, 'barracks', L.x + 3, L.y + 3, { road: true });
  const car = addBot(0, 'carrier', bar.x, bar.y); car.home = bar.id; enterBuilding(car, bar);
  const us = []; for (let k = 0; k < 6; k++) { const u = addBot(0, 'warbot', bar.x, bar.y); u.home = bar.id; enterBuilding(u, bar); us.push(u); }
  const full = () => { for (const u of S.bots) if (BOTS[u.type].army) u.bat = 100; return false; };
  const load = (at) => { const n = applyOrder(0, 'tcArmy', [car.id]); step(at, () => full() || (ferryAboard(car).length >= 6 && car.trip && rideById(car.trip).ph === 'man')); return [n, ferryAboard(car).length]; };
  const [i, j] = XY(ugTiles(c).filter((t) => S.terrain[t] === T_GROUND && !S.res[t] && !S.road[t] && t !== b).sort((p, q) => dist2(...XY(q), ...XY(b)) - dist2(...XY(p), ...XY(b)))[0]);
  const on = load(60), dr = applyOrder(0, 'tcDrive', [car.id, i, j]);
  step(400, () => full() || (ugRow(car.y) && !ferryAboard(car).length));
  const out = [ugRow(car.y), us.filter((u) => !u.inside && ugRow(u.y)).length];
  // They climb back aboard down there; it is sent home from inside, with them.
  const car2 = getE(car.id), g2 = applyOrder(0, 'tcDrive', [car.id, i, j]); step(120, () => full() || (ugRow(car.y) && dist2(car.x, car.y, i + 0.5, j + 0.5) < 4));
  const on2 = applyOrder(0, 'tcArmy', [car.id]); step(60, () => full() || ferryAboard(car).length >= 6);
  const n2 = ferryAboard(car).length, below = ugRow(car.y), home = applyOrder(0, 'tcHome', [car.id]);
  let was = 0; const got = step(400, () => { full(); if (ferryAboard(car).length === n2 && !ugRow(car.y)) was = 1; return car.inside === bar.id && !ferryAboard(car).length; }); step(20, full); // (they get out there and walk in)
  return { on, dr, out, g2, on2, n2, below, home, was, got, inBar: us.filter((u) => u.inside === bar.id).length, dead: us.filter((u) => u.dead).length, msgs: S.msgs.slice(-3).map((m) => m.text) };
`);
check('a Troop Carrier drives down into the cave and lets its riders out there', s8.on[1] === 6 && s8.dr === '' && s8.out[0] && s8.out[1] === 6, s8);
check('sent home from inside, it brings them back up with it, into its Barracks', s8.below && s8.n2 === 6 && s8.home === '' && s8.was && s8.got && s8.inBar === 6 && !s8.dead, s8);

// ---- 8. The mission Hollow Ground
const s9 = run(mk(), `${NEW}
  newGame(missionOptions(MISSIONS.findIndex((m) => m.id === 'hollowground'), 2));
  const done = () => missionStates(S.mission).map((q) => (q.done ? 1 : 0)).join(''), at = [], mark = () => at.push([Math.round(S.time), done()]);
  const u = S.bots.find((b) => b.type === 'tunneler'), W = S.W, L = getE(S.players[0].lander);
  mark(); applyOrder(0, 'survey', [u.id]); step(20); mark();
  const c = S.ug.c.find((q) => q.kn[0] === 1), P = c && ugPatch(c), px = Math.floor(P.x), py = Math.floor(P.y);
  let r = 'no way in';
  for (let n = Math.ceil(P.r) + 1; n < 16 && r; n++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const l = []; for (let k = n; k >= 0; k--) l.push([px + a * k, py + b * k]);
    if (!r || l.some(([i, j]) => i < 1 || j < 1 || i >= W - 1 || j >= S.H - 1)) continue;
    const t = l.map(([i, j]) => tIdx(i, j)); t[t.length - 1] += S.ug.k * W;
    if (!boreWhy(0, u, t)) r = applyOrder(0, 'bore', [u.id, t]);
  }
  step(900, () => c.op && S.tunnels.some((q) => q.o === 0 && q.op)); mark();
  const T = S.tunnels.find((q) => q.o === 0), lay = applyOrder(0, 'tunLay', [T.a, 'road']); step(300, () => tunRoad(T)); step(2); mark();
  const e = T.p[T.p.length - 1], spots = ugTiles(c).filter((t) => S.terrain[t] === T_GROUND && !S.res[t] && !S.bAt[t] && [1, -1, W, -W].some((o) => S.res[t + o] === R_ORE)).sort((p, q) => dist2(...XY(p), ...XY(e)) - dist2(...XY(q), ...XY(e)));
  let pl = null, m = null; for (const t of spots) { pl = applyOrder(0, 'place', ['mine', ...XY(t)]); m = S.buildings.find((b) => !b.dead && b.type === 'mine' && ugRow(b.y)); if (m) break; }
  const rr = m && roadRouteTo(0, m), route = rr ? [rr.length, rr.filter((t) => ugRow((t / W) | 0)).length] : null, lr = m && applyOrder(0, 'layRoad', [m.id]); // (one click: road in the cave, and from the entrance home)
  step(300, () => m && m.built); step(2); mark();
  const base = tIdx(L.x + 3, L.y + 3), H = hubPlan(0, base, S.ug.k * W + c.y * W + c.x), had = { ...L.stock }, hl = applyOrder(0, 'hubLink', [base, S.ug.k * W + c.y * W + c.x]); step(1500, () => !S.hubs); step(2); mark(); // (Link by rail, with what is left of the kit)
  return { at, r, lay, route, lr, hl, had, cost: H.cost, via: H.via, miss: H.miss, hubs: S.hubs && hubsOf(0), linked: m && onHomeNet(m), m: !!m, built: m && m.built, cave: c.n, won: S.mission.result };
`);
check('the mission Hollow Ground: found, bored into, paved, mined and linked by rail, each goal met in turn', s9.at.map((a) => a[1]).join(' ') === '00000 10000 11000 11100 11110 11111', s9);
check('Lay road on the mine lays all of its way home: in the cave, and from the tunnel\'s entrance to the base', s9.route && s9.route[1] >= 0 && s9.route[0] > s9.route[1] && s9.linked, s9);
console.log('  goals met at', s9.at.map(([t, g]) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} ${g}`).join(', '), s9.won || '');

// ---- 10. A Worker paving in a cave reckons its way back to a charger above as it is, not by the grid (paveShort)
const s10 = run(mk(), `${NEW}
  mkGame(true, { size: 4 }); quiet();
  const T = S.tunnels.find((q) => q.nat), [a, b] = T.p, [x, y] = XY(a), c = ugCaveAt(b), L = getE(S.players[0].lander);
  S.bots = S.bots.filter((u) => u.owner !== 0 || u.type !== 'worker');
  L.stock = { cement: 60, stone: 60 };
  // The Fuel Station by the opening on the surface; nothing to charge at down there.
  let at = null;
  for (let r = 2; r < 7 && !at; r++) for (let j = y - r; j <= y + r && !at; j++) for (let i = x - r; i <= x + r && !at; i++) { const t = tIdx(i, j); if (inMap(i, j) && S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t] && !S.ramp[t] && S.zone[t] === S.zone[a]) at = [i, j]; }
  const fs = addBuilding(0, 'charger', at[0], at[1], true); fs.stock = { fuel: 6 }; fs.energy = 100;
  const spots = ugTiles(c).filter((t) => S.terrain[t] === T_GROUND && !S.res[t] && !S.road[t] && t !== b && S.zone[t] === S.zone[b]).sort((p, q) => dist2(...XY(q), ...XY(b)) - dist2(...XY(p), ...XY(b)));
  const t = spots[0], [i, j] = XY(t), u = addBot(0, 'worker', i, j);
  computeZones(); S.players[0].canCharge = true;
  const short = [];
  for (const bat of [30, 40, 50, 60, 70, 80]) { u.bat = bat; u.path = null; if (paveShort(u, t, t)) short.push(bat); }
  // What it takes, played: the paving, and the walk up to the Fuel Station.
  u.bat = 94; const from = u.bat; setPlan(t, 0); u.task = { type: 'pave', tile: t, phase: 'work', prog: 0 }; S.paveRes[t] = u.id;
  let low = 100; const paved = step(60, () => !!S.road[t]); cancelTask(u); goCharge(u);
  const back = step(120, () => { low = Math.min(low, u.bat); return u.inside === fs.id; });
  return { short, used: from - low, paved, back, d: dist(at[0], at[1], i, j), ug: ugD(at[0], at[1], i, j) };
`);
check('paving in a cave with 40 left, a Fuel Station right above: near enough to walk back, so it paves and does not go to charge first', !s10.short.includes(40) && s10.back && 40 - s10.used > 12, s10);

// ---- 11. One tile left to pave in a cave, a Worker at the cave's far end and eleven above by the opening: each side saw the
// other as far off, and the tile went to and fro between them, up to 60 times in half a minute.
for (const seed of [3, 2]) {
  const r = run(mk(), `${NEW}
    mkGame(true, { size: 4, seed: ${seed} }); quiet();
    const T = S.tunnels.find((q) => q.nat), [a, b] = T.p, D = new Map([[b, 0]]), q = [b], L = getE(S.players[0].lander); Object.assign(L.stock, { cement: 300, stone: 300 });
    for (let h = 0; h < q.length; h++) for (const d of [1, -1, S.W, -S.W]) { const t = q[h] + d; if (!D.has(t) && ugRow((t / S.W) | 0) && S.terrain[t] === T_GROUND && !S.bAt[t] && canStep(q[h], t)) { D.set(t, D.get(q[h]) + 1); q.push(t); } }
    const l = q.slice(1).filter((t) => !tunEndWhy(t)), t = l[6], far = l[l.length - 1];
    S.bots = S.bots.filter((u) => u.owner !== 0);
    for (const x of [a, b, ...l.slice(0, 6)]) { if (S.road[x]) continue; S.res[x] = 0; S.amt[x] = 0; S.road[x] = 1; S.pave[x] = 1; S.wown[x] = 0; } // (road down to it, laid already)
    S.roadVer = (S.roadVer || 0) + 1; S.planVer = (S.planVer || 0) + 1; computeTerritory();
    const why = buildRoad(0, ...XY(t)) || '';
    const up = []; for (let x = 0; x < S.W * S.H; x++) if (S.zone[x] === S.zone[a] && !S.bAt[x] && !tunEndWhy(x)) up.push(x); up.sort((x, y) => dist2(...XY(x), ...XY(a)) - dist2(...XY(y), ...XY(a)) || x - y);
    for (let k = 0; k < 11; k++) addBot(0, 'worker', ...XY(up[k * 2])); addBot(0, 'worker', ...XY(far));
    let had = 0, taken = 0; const plan = planBy(t, 0), t0 = S.time;
    const done = step(60, () => { const v = S.paveRes[t]; if (v !== had) { if (v && had) taken++; had = v; } return !!S.road[t]; });
    return { why, plan, off: D.get(far), done, taken, secs: Math.round(S.time - t0) };
  `);
  check(`a road tile in a cave goes to one Worker and stays with it, with others free above (seed ${seed})`, r.plan && r.off >= 12 && r.done && r.taken <= 1, r);
  console.log('  ' + JSON.stringify(r));
}

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exitCode = fails ? 1 : 0;

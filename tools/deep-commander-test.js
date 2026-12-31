// Headless checks for armies and their commanders down in the Underway (js/deep.js with "Armies and commanders" in js/sim.js), with the real game code:
//  1. Levels: which of the three a height is on; how far it is down there (by the way, 24 tiles long); the middle of an army that is on two of them; what is refused, and in which words.
//  2. Push at a spot there, from the base on the surface: down through the cave and the way, every robot, and it keeps the place.
//  3. Push along a path drawn from the cave down the way and on past a bend: it goes by the path, both ends of the way are on it.
//  4. Hold a line there: it faces the mound, the Murmur come up and are met on it; a raid on the base up on the surface meanwhile is not taken for one on the line.
//  5. Hold here: the front of the land you hold there looks at the mound.
//  6. Push to a line there: from the cave, and from the way's foot.
//  7. Saved halfway down with such orders, the game loads and goes on the same.
//  8. Games with caves where nobody has gone down: every answer of the changed rules is the old one.
//  9. On the largest map, two armies of 30 there, one on a line, one pushing by a drawn path, and the Murmur up: no step of the walk or the fight takes 33 ms, and
//     the one in which a whole army looks for its way at once no longer than the same order takes on the surface.
// Run: node tools/deep-commander-test.js [section,section...]
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const FILES = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'territories', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'skies', 'caves', 'hubs', 'deep'];
const js = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8');
const STUBS = `
  var UI = { inGame: true, sel: [], selSet: new Set(), watch: false, agPick: { pts: [] } }, R = { w: 1600, h: 1000, cam: { x: 0, y: 0, z: 20 } };
  function selectBots(ids) { UI.sel = ids.slice(); UI.selSet = new Set(UI.sel); }
  function toast() {} function centerOn() {}
`;
const script = new vm.Script(FILES.map(js).join('\n') + STUBS + js('fronts') + `;(${help.toString()})();`, { filename: 'terrafall.js' });
const mk = () => { const c = { console, Promise, TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream, sfx: () => {}, performance: { now: () => 0 }, cpu: () => { const u = process.threadCpuUsage ? process.threadCpuUsage() : process.cpuUsage(); return (u.user + u.system) / 1000; } }; vm.createContext(c); script.runInContext(c); return c; };
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })() ?? null)`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 1500))); if (!ok) fails++; };
const only = (process.argv[2] || '').split(',').map(Number).filter((n) => n > 0), want = (n) => !only.length || only.includes(n);

/* (runs inside the game's own scope) */
function help() {
  globalThis.XY = (t) => [t % S.W, (t / S.W) | 0];
  globalThis.ready = () => { computeZones(); computeTerritory(); };
  /** Bare ground with caves under it, our base and theirs, no robots; a cave C with an opening O to it from the surface, and our way down D from it to the great cavern. murmur: as in the New Game screen. */
  globalThis.deep = (murmur = 'active', o = {}) => {
    newGame({ shape: 0, seed: 13, size: 2, rough: 0, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur, events: false, upgrades: 'off', caves: true, ...o });
    for (const u of S.bots) u.dead = true; S.bots = []; for (const b of S.buildings) b.garrison = [];
    for (let t = 0; t < S.W * S.H; t++) { S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; if (!S.bAt[t]) S.road[t] = 0; if (S.ford) S.ford[t] = 0; }
    for (const b of S.buildings) if (isNestB(b)) { b.dead = true; } S.buildings = S.buildings.filter((b) => !b.dead); S.bAt.fill(0); for (const b of S.buildings) S.bAt[tIdx(b.x, b.y)] = b.id;
    globalThis.L = getE(S.players[0].lander); globalThis.k = S.ug.k; ready();
    globalThis.C = S.ug.c.filter((c) => !c.deep && c.nat).sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y))[0]; globalThis.O = S.tunnels.find((T) => T.nat && ugCaveAt(T.p[1]) === C).p; for (const c of S.ug.c) c.kn = S.players.map(() => 3);
  };
  globalThis.dig = () => {
    const t = ugTiles(C).filter((q) => !tunEndWhy(q))[0], u = addBot(0, 'tunneler', ...XY(t)); applyOrder(0, 'survey', [u.id]); sec(16);
    L.stock.fuel = 200; L.stock.cement = 200; const r = applyOrder(0, 'ucDig', [u.id]); if (r.why) throw new Error(r.why); sec(2);
    const d = ucDigBy(0); d.w = UC.digSecs - 1; d.pd = UC.digSecs / UC.digStep; if (!sec(90, () => ucWays().length)) throw new Error('no way down: ' + u.bStat);
    globalThis.D = ucWays()[0]; globalThis.A = XY(D.p[0]); globalThis.B = XY(D.p[1]); globalThis.M = ucLay().mound; globalThis.G = { x: S.uc.x0 + M.cx, y: S.uc.y0 + M.cy }; u.dead = true; S.bots = S.bots.filter((q) => !q.dead);
  };
  /** The way from the way's foot to the mound's, tile by tile. */
  globalThis.road = () => findPath(B[0], B[1], ...XY(ucFoot(0).sort((a, b) => dist2(...XY(a), ...B) - dist2(...XY(b), ...B) || a - b)[0]), undefined, { who: 0, noAir: true, noFerry: true, noRope: true });
  globalThis.put = (p, n, x, y, type) => { const out = [], z = S.zone[tIdx(Math.floor(x), Math.floor(y))]; for (let q = 0; q < 900 && out.length < n; q++) { const a = q * 2.399, r = 0.8 + 0.42 * Math.sqrt(q), i = Math.floor(x + dcos(a) * r), j = Math.floor(y + dsin(a) * r); if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === z && ugSame(j, y)) out.push(addBot(p, Array.isArray(type) ? type[out.length % type.length] : type || 'warbot', i, j)); } return out; };
  globalThis.MIX = ['warbot', 'warbot', 'bulwark', 'warbot', 'railgunner', 'warbot'];
  globalThis.ids = (us) => us.map((u) => u.id);
  globalThis.sec = (s, f) => { const e = S.tick + Math.round(s * 30); while (S.tick < e && S.winner < 0) { simStep(SIM_STEP); if (f && f()) return true; } return false; };
  globalThis.give = (goal, us, pts, st = 1, gid = 0, dr) => applyOrder(0, 'cmdSet', dr ? [gid, gid ? [] : ids(us), goal, pts, 0, st, dr] : [gid, gid ? [] : ids(us), goal, pts, 0, st]);
  globalThis.at = (us) => us.filter((u) => !u.dead).reduce((n, u) => { n[ugTier(u.y)]++; return n; }, [0, 0, 0]);
  globalThis.supply = (x, y) => { const Q = addBuilding(0, 'outpost', x, y, true); Q.stock.ammo = 900; Q.stock.fuel = 200; ready(); return Q; };
  /** The place their army is at, as its card and the lines under the cards name it (js/fronts.js). */
  globalThis.armyPlaceOf = (us) => { frontsCompute(0); const f = frontById(FR.of.get(us[0].id)); return f ? [frontWord(f), frontThe(f), frontOn(f)].join(' | ') : ''; };
}

if (process.env.PROBE) { console.log(JSON.stringify(run(mk(), fs.readFileSync(process.env.PROBE, 'utf8')), null, 1)); process.exit(0); }

// 1. Levels, distances, refusals.
if (want(1)) {
  const r = run(mk(), `deep(); const o = { before: [ugTier(0), ugTier(S.H - 1), ugTier(S.H), ugTier(S.ug.rows - 1)], rock0: [S.H - 1, S.H, S.ug.k - 1, S.ug.k].map(cmdRock) };
    dig(); const y0 = S.uc.y0, W = S.W; o.after = [ugTier(S.H - 1), ugTier(S.ug.k), ugTier(y0 - UC.pad - 1), ugTier(y0), ugTier(S.ug.rows - 1)]; o.rock = [S.H - 1, S.H, S.ug.k, y0 - UC.pad - 1, y0 - UC.pad, y0 - 1, y0].map(cmdRock);
    const a = tIdx(...A), b = tIdx(...B), c = tIdx(B[0], B[1]); o.way = cmdPlanDist(a, b); o.back = cmdPlanDist(b, a); o.len = tunLen(D);
    const e = XY(road()[9]), home = tIdx(L.x, L.y); o.far = cmdPlanDist(home, tIdx(...e)); o.parts = dist(L.x, L.y, A[0], ugFlat(A[1])) + tunLen(D) + dist(B[0], B[1], ...e); o.raw = dist(L.x, L.y, ...e);
    o.cave = [cmdPlanDist(home, a), dist(L.x, L.y, A[0], ugFlat(A[1]))]; o.toward = [cmdToward(L.x, L.y, ...e), cmdToward(e[0], e[1], L.x, L.y), cmdToward(e[0], e[1], ...B)]; o.A = A; o.B = B;
    // (the middle: where the most of them are, one spot on one level)
    const Q = XY(O[1]), low = put(0, 5, B[0], B[1]), mid = put(0, 3, A[0], A[1]), up = put(0, 4, L.x + 3, L.y); let m = cmdMiddle([...up, ...mid, ...low]); o.mid = [ugTier(m.y)]; m = cmdMiddle([...up, ...mid]); o.mid.push(ugTier(m.y)); m = cmdMiddle([...mid, ...low.slice(0, 2)]); o.mid.push(ugTier(m.y));
    // (what is refused)
    const us = [...low], no = (goal, pts, dr) => { const r = give(goal, us, pts, 1, 0, dr); return typeof r === 'string' ? r : 'TAKEN'; }, X = S.uc.x0, lay = ucLay(), T = e; let black = null; for (let j = y0 + 1; j < S.ug.rows - 1 && !black; j++) for (let i = X; i < X + lay.w; i++) if (cmdNowhere(i, j)) { black = [i, j]; break; } o.black = black;
    o.no = { black: no('push', [black]), rockAbove: no('push', [[B[0], y0 - 3]]), rockUp: no('push', [[B[0], S.H + 3]]), line: no('line', [black, T]), adv: no('adv', [T, black]), path: no('push', [T], [B, black, T]) };
    const F = cmdFit(0, [Q, T], 12, 'line'); o.fold = F.parts ? [...new Set(F.parts.flatMap((p) => p.pts.map((q) => ugTier(q[1]))))] : F.why; o.ok = no('push', [T]); return o;`);
  check('three levels: the surface, the caves, the great cavern once it is open; the rock between them', JSON.stringify([r.before, r.after, r.rock0, r.rock]) === '[[0,0,1,1],[0,1,1,2,2],[false,true,true,false],[false,true,false,false,true,true,false]]', [r.before, r.after, r.rock0, r.rock]);
  check('from one end of the way to the other it is as long as the way: 24 tiles', r.len === 24 && r.way === 24 && r.back === 24, r);
  check('from home into the cavern: to the way, along it and on, not as the rows of the grid lie', Math.abs(r.far - r.parts) < 1e-9 && r.far !== r.raw, [r.far, r.parts, r.raw]);
  check('between the surface and a cave as ever', r.cave[0] === r.cave[1], r.cave);
  check('on its way there one goes for the near end of the way', JSON.stringify(r.toward[0]) === JSON.stringify(r.A.map((v) => v + 0.5)) && JSON.stringify(r.toward[1]) === JSON.stringify(r.B.map((v) => v + 0.5)) && JSON.stringify(r.toward[2]) === JSON.stringify(r.B), r);
  check('an army on several levels is where most of it is', JSON.stringify(r.mid) === '[2,0,1]', r.mid);
  check('the black round the cavern and the rock over it are refused in words, for a spot, a line and a path', [r.no.black, r.no.rockAbove, r.no.line, r.no.adv].every((s) => /rock/.test(s) || /off the map/.test(s)) && r.no.black === 'That is solid rock. Pick ground in the Underway.' && /path/.test(r.no.path), r.no);
  check('a line given on two levels (the screen refuses it) is folded onto the one it starts on, never drawn across both', JSON.stringify(r.fold) === '[1]' || typeof r.fold === 'string', r.fold);
  check('a spot on the floor is taken', r.ok === 'TAKEN', r.ok);
}

// 2. Push at a spot there, from the base on the surface.
if (want(2)) {
  const r = run(mk(), `deep(); dig(); const P = road(), us = put(0, 14, L.x + 3, L.y, MIX), T = XY(P[Math.min(P.length - 1, 14)]), id = give('push', us, [T]), g = agById(id); if (!g) return { id }; const o = { way: g.ord.way, A, B, T, m: g.ord.m, h: 0 }; let gone = 0;
    o.on = sec(420, () => { gone = Math.max(gone, at(us)[1]); return g.ord.ph === 'keep' && at(us)[2] === 14; }); o.t = Math.round(S.time); o.at = at(us); o.d = Math.max(...us.map((u) => dist(u.x, u.y, T[0], T[1]))); o.gone = gone; sec(60); o.after = at(us); o.ph = g.ord.ph; o.place = armyPlaceOf(us); return o;`);
  check('Push at a spot down there: from the base through the cave and down the way, all 14, and they keep the place', r.on === true && r.after && r.after[2] === 14 && r.ph === 'keep' && r.d < 12, r);
  check('its way goes by both ends of the way down', r.way && [r.A, r.B].every((e) => r.way.some((p) => Math.hypot(p[0] - e[0], p[1] - e[1]) <= 4)), r);
  check('the place its card says is the cavern by its name', r.place === 'The Underway | the Underway | in the Underway', r.place);
}

// 3. A path drawn from the cave, down the way and on.
if (want(3)) {
  const r = run(mk(), `deep(); dig(); const P = road(), Q = XY(O[1]), us = put(0, 14, Q[0], Q[1] + 1, MIX), T = XY(P[Math.min(P.length - 1, 13)]), half = [Math.round((Q[0] + A[0]) / 2), Math.round((Q[1] + A[1]) / 2)];
    // (on from the way's foot by a bend well off the short way)
    const at0 = P.map(XY); let bend = null, bd = 0; for (const t of ugTiles(ucCave())) { if (S.zone[t] !== S.zone[tIdx(...B)] || !walkable(t)) continue; const p = XY(t), off = Math.min(...at0.map((q) => dist(q[0], q[1], p[0], p[1]))); if (off > 5 && off < 9 && dist(p[0], p[1], ...B) < 16 && off > bd) { bd = off; bend = p; } }
    const dr = [Q, half, A, B, bend, T].filter(Boolean), id = give('push', us, [T], 1, 0, dr), g = agById(id); if (!g) return { id, dr }; const o = { dr, bend, len: cmdDrawnLen(dr), dw: g.ord.dw, way: g.ord.way, A, B }; let near = 99;
    o.on = sec(420, () => { for (const u of us) if (!u.dead) near = Math.min(near, dist(u.x, u.y, bend[0], bend[1])); return g.ord.ph === 'keep' && at(us)[2] === 14; }); o.near = near; o.t = Math.round(S.time); o.at = at(us); o.done = g.ord.dw; return o;`);
  check('a path drawn from the cave down the way and round a bend: taken as drawn, and its length counts the way', r.dw === 1 && r.len > 24, r);
  check('they go by it: past the bend, to its end, all of them', r.on === true && r.near < 3, r);
}

// 4. A line held there, the Murmur coming up, a raid on the base meanwhile.
if (want(4)) {
  const r = run(mk(), `deep(); dig(); const P = road(), m = XY(P[P.length >> 1]), dx = G.x - m[0], dy = G.y - m[1], l = Math.hypot(dx, dy), p = (s) => [Math.round(m[0] - (dy / l) * s), Math.round(m[1] + (dx / l) * s)];
    supply(B[0] + 2, B[1]); const us = put(0, 18, B[0], B[1], MIX), id = give('line', us, [p(-7), p(7)]), g = agById(id); if (!g) return { id }; const st = cmdSteps(cmdWays().m, g.ord.ln.c), md = st[st.length >> 1], o = { fit: g.ord.fit.parts.length, faces: (md.nx * (G.x - md.x0) + md.ny * (G.y - md.y0)) < 0 };
    sec(60); const Z = us.filter((u) => u.task && u.task.cx != null).length; o.place = Z; const off = () => { const l = us.filter((u) => !u.dead).map((u) => Math.min(...st.map((s) => dist(u.x, u.y, s.x0, s.y0)))); return l.filter((d) => d < 6).length; }; o.on = off();
    // (drills to wake them, and the base raided at the same moment)
    const tap = []; for (const t of ugTiles(ucCave()).filter((q) => S.res[q] === R_CRYSTAL && !S.bAt[q]).sort((a, b) => dist2(...XY(a), ...B) - dist2(...XY(b), ...B)).slice(0, 4)) { const b = addBuilding(0, 'tap', ...XY(t), true); tap.push(b); } ready();
    S.uc.by[0] = 99; S.uc.stir = S.uc.least = 100; S.uc.ph = 'loud'; o.hush = sec(5, () => S.uc.ph === 'hush'); delete S.uc.least; o.ph0 = S.uc.ph; if (!o.hush) return o;
    const foes = put(1, 8, L.x, L.y - 9); for (const u of foes) u.ammo = 50; o.wake = sec(70, () => S.uc.ph === 'wake'); const n0 = S.bots.filter((u) => u.deep && !u.dead).length; let most = n0, up = 0, say = new Set(), low = 99;
    o.over = sec(200, () => { most = Math.max(most, S.bots.filter((u) => u.deep && !u.dead).length); up = Math.max(up, at(us)[0] + at(us)[1]); say.add(g.ord.say); low = Math.min(low, at(us)[2]); return S.uc.ph === 'rest'; });
    o.most = most; o.up = up; o.say = [...say]; o.left = at(us); o.low = low; o.goal = g.ord.goal; o.home = L.dead ? 'lost' : Math.round(L.armor); sec(30); o.on2 = off(); o.alive = us.filter((u) => !u.dead).length; return o;`);
  check('a line held between the way and the mound faces the mound', r.faces === true, r);
  check('they stand along it', r.on >= 15, r);
  check('the hum stops, the Murmur come up, and are beaten there', r.hush === true && r.wake === true && r.over === true && r.most >= 10 && r.left[2] >= 9, r);
  check('the base raided on the surface meanwhile: nobody leaves the line for it, nor when it is over', r.up === 0 && r.goal === 'line' && r.on2 >= r.alive - 3, r);
}

// 5. Hold here: the front of what you hold there.
if (want(5)) {
  const r = run(mk(), `deep(); dig(); const Q = supply(B[0] + 1, B[1] + 1); const own = ugTiles(ucCave()).filter((t) => S.owner[t] === 0), edge = own.sort((a, b) => dist2(...XY(a), G.x, G.y) - dist2(...XY(b), G.x, G.y))[0], F = cmdFrontAt(0, ...XY(edge), 14), o = { own: own.length, why: F && F.why, parts: F && F.parts && F.parts.length }; if (!F || F.why || !F.parts) return o;
    o.tier = [...new Set(F.parts.flatMap((p) => p.pts.map((q) => ugTier(q[1]))))]; const us = put(0, 14, B[0], B[1], MIX), id = give('front', us, [XY(edge)]), g = agById(id); if (!g) return { ...o, id }; const st = cmdSteps(cmdWays().m, g.ord.ln.c), md = st[st.length >> 1]; o.faces = (md.nx * (G.x - md.x0) + md.ny * (G.y - md.y0)) < 0; sec(60); o.at = at(us); o.ph = g.ord.ph; o.say = g.ord.say; o.on = us.filter((u) => Math.min(...st.map((s) => dist(u.x, u.y, s.x0, s.y0))) < 7).length; return o;`);
  check('Defend a front: the edge of the land you hold down there, all of it in the cavern, facing the mound', r.tier && JSON.stringify(r.tier) === '[2]' && r.faces === true, r);
  check('the army stands on it', r.on >= 11 && r.at[2] === 14, r);
}

// 6. Push to a line there.
if (want(6)) for (const from of ['the cave', "the way's foot"]) {
  const r = run(mk(), `deep(); dig(); const P = road(), Q = XY(O[1]), m = XY(P[Math.round(P.length * 0.6)]), dx = G.x - m[0], dy = G.y - m[1], l = Math.hypot(dx, dy), p = (s) => [Math.round(m[0] - (dy / l) * s), Math.round(m[1] + (dx / l) * s)], us = ${from === 'the cave' ? 'put(0, 14, Q[0], Q[1] + 1, MIX)' : 'put(0, 14, B[0], B[1], MIX)'}, id = give('adv', us, [p(-5), p(5)]), g = agById(id); if (!g) return { id, p: [p(-5), p(5)] };
    const o = { to: g.ord.to && g.ord.to.parts.length }; o.on = sec(420, () => g.ord.dn && at(us)[2] === 14); o.t = Math.round(S.time); o.at = at(us); o.ph = g.ord.ph; sec(30); const st = cmdSteps(cmdWays().m, g.ord.ln.c); o.near = us.filter((u) => !u.dead && Math.min(...st.map((s) => dist(u.x, u.y, s.x0, s.y0))) < 7).length; return o;`);
  check(`Push to a line there from ${from}: they come to it, all of them, and hold it`, r.on === true && r.near >= 11, r);
}

// 7. Saves.
if (want(7)) {
  const goals = { push: `const id = give('push', us, [T], 1, 0, [Q, A, B, T])`, line: `const id = give('line', us, [p(-6), p(6)])`, adv: `const id = give('adv', us, [p(-5), p(5)])` };
  for (const [goal, code] of Object.entries(goals)) {
    const r = run(mk(), `deep(); dig(); const P = road(), Q = XY(O[1]), T = XY(P[Math.min(P.length - 1, 13)]), m = XY(P[Math.round(P.length * 0.6)]), dx = G.x - m[0], dy = G.y - m[1], l = Math.hypot(dx, dy), p = (s) => [Math.round(m[0] - (dy / l) * s), Math.round(m[1] + (dx / l) * s)], us = put(0, 12, Q[0], Q[1] + 1, MIX); ${code}; const o = {}; if (typeof id !== 'number') return { id };
      o.on = sec(200, () => at(us)[2] >= 3 && at(us)[2] < 10); const s = serializeGame(), h = []; for (let q = 0; q < 6; q++) { sec(5); h.push(hashState() >>> 0); } o.ok = deserializeGame(s) !== false; const h2 = []; for (let q = 0; q < 6; q++) { sec(5); h2.push(hashState() >>> 0); } o.same = h.join() === h2.join(); o.ord = S.agroups[0].ord.goal; return o;`);
    check(`saved with some of them down there and some not (${goal}): it loads and goes on the very same`, r.on === true && r.ok && r.same, r);
  }
}

// 8. Nobody has gone down: the rules as they were.
if (want(8)) {
  const r = run(mk(), `deep(); const W = S.W, o = { bad: [] }, N = W * mapRows(), flat = (y) => (y >= S.H ? Math.min(y - S.ug.k, S.H - 1) : y); let s = 7; const rnd = (n) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s % n; };
    for (let q = 0; q < 4000; q++) { const a = rnd(N), b = rnd(N), ay = (a / W) | 0, by = (b / W) | 0; if (cmdPlanDist(a, b) !== dist(a % W, flat(ay), b % W, flat(by))) o.bad.push(['dist', a, b]); if (ugSame(ay, by) !== (ay >= S.H) === (by >= S.H)) { if ((ay >= S.H) === (by >= S.H) !== ugSame(ay, by)) o.bad.push(['same', ay, by]); } if (cmdRock(ay) !== (ay >= S.H && ay < S.ug.k)) o.bad.push(['rock', ay]); if (cmdNowhere(a % W, ay) !== cmdRock(ay)) o.bad.push(['off', a]); if (cmdLevel(ay).join() !== (ay <= S.H ? [0, S.H] : [S.ug.k, S.ug.rows]).join()) o.bad.push(['level', ay]); }
    o.bad = o.bad.slice(0, 5); o.uc = !!S.uc; return o;`);
  check('a game with caves where nobody has gone down: levels, distances and rock as they were', r.bad.length === 0 && !r.uc, r);
}

// 9. What it costs.
if (want(9)) {
  const T9 = `// (each stretch three times over from a copy, a step's shortest time counted: the game does the same every time, a hiccup of the computer's doesn't)
    const go = (n) => { const l = []; for (let k = 0; k < n; k++) { const t = cpu(); simStep(SIM_STEP); l.push(cpu() - t); } return l; };
    const t = (secs) => { const n = secs * 30, J = serializeGame(), x = go(n), h = hashState(); for (let r = 0; r < 2; r++) { deserializeGame(J); const y = go(n); if (hashState() !== h) throw new Error('not the same game'); for (let k = 0; k < n; k++) x[k] = Math.min(x[k], y[k]); } const at = x.indexOf(Math.max(...x)); x.sort((q, w) => q - w); return { mean: +(x.reduce((s, v) => s + v, 0) / n).toFixed(2), p99: +x[Math.floor(n * 0.99)].toFixed(1), worst: +x[n - 1].toFixed(1), at }; };`;
  const r = run(mk(), `deep('active', { size: 6, seed: 3 }); dig(); const o = { map: S.W + 'x' + S.H, rows: S.ug.rows }, P = road(), m = XY(P[P.length >> 1]), dx = G.x - m[0], dy = G.y - m[1], l = Math.hypot(dx, dy), p = (s) => [Math.round(m[0] - (dy / l) * s), Math.round(m[1] + (dx / l) * s)];
    supply(B[0] + 2, B[1]); const a = put(0, 30, B[0], B[1], MIX), b = put(0, 30, ...XY(O[1]), MIX), T = XY(P[Math.floor(P.length * 0.8)]), path = findPath(...XY(O[1]), ...A, undefined, { who: 0 }), dr = [XY(path[path.length >> 1]), A, B, m, T].filter((q) => !cmdNowhere(...q)); sec(3);
    ${T9}
    o.before = t(10); { const c0 = cpu(); o.ids = [give('line', a, [p(-9), p(9)])]; const c1 = cpu(); o.ids.push(give('push', b, [T], 1, 0, dr)); o.orders = [c1 - c0, cpu() - c1].map((v) => +v.toFixed(1)); }
    o.set = t(20); o.walk = t(40); const J = S; for (const t of ugTiles(ucCave()).filter((q) => S.res[q] === R_CRYSTAL && !S.bAt[q]).sort((x, y) => dist2(...XY(x), ...B) - dist2(...XY(y), ...B)).slice(0, 4)) addBuilding(0, 'tap', ...XY(t), true); ready();
    S.uc.by[0] = 99; S.uc.stir = S.uc.least = 100; S.uc.ph = 'loud'; o.hush = sec(5, () => S.uc.ph === 'hush'); delete S.uc.least; o.wake = sec(70, () => S.uc.ph === 'wake'); o.fight = t(30); o.foes = S.bots.filter((u) => u.deep && !u.dead).length; o.armies = S.agroups.map((g) => [g.ord.goal, g.ord.ph, agMembers(g).length]); return o;`);
  // (the same two orders on the surface of that map, for scale)
  const up = run(mk(), `deep('active', { size: 6, seed: 3 }); const e = getE(S.players[1].lander), w = (f) => [Math.round(L.x + (e.x - L.x) * f), Math.round(L.y + (e.y - L.y) * f)], dl = dist(L.x, L.y, e.x, e.y), m = w(0.3), p = (s) => [Math.round(m[0] - ((e.y - L.y) / dl) * s), Math.round(m[1] + ((e.x - L.x) / dl) * s)], o = {};
    const a = put(0, 30, L.x + 4, L.y + 4, MIX), b = put(0, 30, L.x - 4, L.y - 4, MIX); sec(3); ${T9} t(5); o.ids = [give('line', a, [p(-9), p(9)]), give('push', b, [w(0.5)], 1, 0, [w(0.2), m, w(0.5)])]; o.set = t(20); return o;`);
  console.log('  ' + JSON.stringify(r)); console.log('  on the surface ' + JSON.stringify(up));
  check('two armies of 30 with commanders in the Underway of the largest map, and the Murmur up: no step of the walk or the fight takes 33 ms', r.wake === true && r.ids.every((q) => typeof q === 'number') && [r.walk, r.fight].every((q) => q.worst < 33), r);
  check('the step in which they all look for their way takes no longer than on the surface', up.ids.every((q) => typeof q === 'number') && r.set.worst <= Math.max(33, up.set.worst), [r.set, up.set]);
}

console.log(fails ? `${fails} FAILED` : 'All passed');
process.exit(fails ? 1 : 0);

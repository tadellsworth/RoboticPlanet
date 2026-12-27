// Headless checks for "Push to a line" (js/sim.js "Push to a line: a front that goes forward", the commander's goal 'adv'), with
// the real game code and every order through the command path (applyOrder):
//  1. The order: what it is called and says, what it keeps for others to draw (fit, to, lanes, ph), what is refused and why.
//  2. Nobody in the way: forward in steps, side by side, Bulwarks in front and long guns behind; there it holds, as a line held does.
//  3. The ways: round a lake or through a ridge by each way it can fill, out on the far side together; none for a few
//     robots alone; two narrow ways rather than one twice; no way there: it says so.
//  4. In the way: robots beaten, a Bunker wrecked, an Outpost taken; far too strong: it stands off, asks, and goes when more have come.
//  5. Beaten: back a step or two, not home; mended, it goes again from there. Taken and lost: the same.
//  6. Several armies told to push to one line: a stretch and ways of its own each, level with each other; one leaves, the others close up.
//  7. Paused, taken over by hand, another goal, another style, dismissed, nobody left and new ones come.
//  8. Saves: loaded in every phase the game goes on the same; broken ones are refused.
//  9. A game where nobody has a commander is the very same game as before the push to a line (against commit OLD: people only, as the computer
//     colonies have changed since; armies on their own orders only, as commanders read the ground and pick their ways otherwise since; how many of an
//     army fell, `dl`, is left out, it is new).
// 10. The same game twice, and two devices over the lockstep, one reloading, agree at every fingerprint.
// 11. What it costs: the thinking of six such commanders, a step at a time (processor time, so that a busy machine counts for little).
// Run: node tools/commander-adv-test.js [section,section...]   (about ten minutes)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..'), OLD = 'e449f825', only = process.argv[2] ? process.argv[2].split(',').map(Number) : null, want = (n) => !only || only.includes(n);
const js = (f) => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), FILES = ['util', 'defs', 'contingency-atlas', 'worldmap', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories', 'replay', 'lockstep'];
const script = new vm.Script(FILES.map(js).join('\n') + `;(${help.toString()})();`, { filename: 'terrafall.js' });
const mk = (s = script) => { const c = { console, Promise, TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream, sfx: () => {}, performance: { now: () => 0 } }; vm.createContext(c); s.runInContext(c); return c; };
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })() ?? null)`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 1500))); if (!ok) fails++; };

/* (runs inside the game's own scope) */
function help() {
  /** Bare ground, 50 by 70 (our base at the bottom, theirs at the top), no robots; paint(i, j, kind): 'water', 'rock', 'high', 'ramp', 'ford', 'bridge'. */
  globalThis.flat = (seed = 4) => {
    newGame({ shape: 0, seed, size: 2, rough: 0, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, upgrades: 'off' });
    for (const u of S.bots) u.dead = true; S.bots = []; for (const b of S.buildings) b.garrison = [];
    for (let t = 0; t < S.W * S.H; t++) { S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; if (!S.bAt[t]) S.road[t] = 0; if (S.ford) S.ford[t] = 0; }
    if (!S.ford) S.ford = new Uint8Array(S.W * S.H);
    globalThis.L = getE(S.players[0].lander); globalThis.E = getE(S.players[1].lander); ready();
  };
  globalThis.ready = () => { computeZones(); computeTerritory(); };
  globalThis.paint = (i0, j0, i1, j1, kind) => { for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (!inMap(i, j)) continue; const t = tIdx(i, j); if (kind === 'water') S.terrain[t] = T_WATER; else if (kind === 'rock') S.terrain[t] = T_ROCK; else if (kind === 'high') S.elev[t] = 1; else if (kind === 'ramp') { S.ramp[t] = 1; } else if (kind === 'ford') S.ford[t] = 1; else if (kind === 'bridge') S.road[t] = 1; else if (kind === 'ground') { S.terrain[t] = T_GROUND; S.elev[t] = 0; } } };
  globalThis.put = (p, n, x, y, type) => { const out = []; for (let k = 0; k < 400 && out.length < n; k++) { const a = k * 2.399, r = 0.8 + 0.42 * Math.sqrt(k), i = Math.floor(x + dcos(a) * r), j = Math.floor(y + dsin(a) * r); if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)]) out.push(addBot(p, Array.isArray(type) ? type[out.length % type.length] : type || 'warbot', i, j)); } return out; };
  globalThis.ids = (us) => us.map((u) => u.id);
  globalThis.sec = (s, f) => { const e = S.tick + Math.round(s * 30); while (S.tick < e && S.winner < 0) { simStep(SIM_STEP); if (f && f()) return true; } return false; };
  globalThis.ord = (name, ...a) => applyOrder(0, name, a);
  globalThis.hash = () => hashState() >>> 0;
  globalThis.live = (us) => us.filter((u) => !u.dead);
  globalThis.mid = (p) => { let x = 0, y = 0; for (const q of p.pts) { x += q[0] / p.pts.length; y += q[1] / p.pts.length; } return [x, y]; };
  /** How far (x, y), a place on the map, is from fitted parts P. */
  globalThis.off = (P, x, y) => { let d = 1e9; for (const p of P) for (let k = 0; k + 1 < p.pts.length; k++) d = Math.min(d, cmdSegDist2(x, y, p.pts[k][0] + 0.5, p.pts[k][1] + 0.5, p.pts[k + 1][0] + 0.5, p.pts[k + 1][1] + 0.5)); return Math.sqrt(d); };
  globalThis.MIX = ['warbot', 'warbot', 'bulwark', 'warbot', 'railgunner', 'warbot', 'skirmisher', 'warbot', 'arccaster', 'torch'];
  globalThis.give = (us, pts, st = 1, gid = 0) => ord('cmdSet', gid, gid ? [] : ids(us), 'adv', pts, 0, st);
  /** How far robots us have come: tiles from the enemy's edge of the map to each (they push up the map), sorted. */
  globalThis.ys = (us) => live(us).filter((u) => !u.inside).map((u) => u.y).sort((a, b) => a - b);
  globalThis.supply = (x, y) => { const O = addBuilding(0, 'outpost', x, y, true); O.stock.ammo = 900; O.stock.fuel = 200; const R = addBuilding(0, 'repair', x + 3, y, true); R.stock.alloy = 300; ready(); return O; };
}

// 1. The order.
if (want(1)) {
  const r = run(mk(), `flat(); supply(24, 60); const us = put(0, 14, 24, 54, MIX), o = {}, n0 = agList(0).length; o.bad = [[[[10, 30]]], [[]], [[[10, 30], [1e9, 2]]], [[[10, 30], [10, 30]]]].map((a) => give(us, a[0])); o.odd = [null, [[10, 'x'], [12, 30]]].filter((a) => give(us, a)).length; o.left = agList(0).length === n0; const id = give(us, [[14, 30], [36, 30]]), g = agById(id); sec(3); const d = g.ord;
    o.id = id; o.name = CMD_GOALS.adv.name; o.keys = [Array.isArray(d.pts) && d.pts.length, Object.keys(d.fit).sort().join(), Object.keys(d.to).sort().join(), d.lanes.length, d.ph]; o.to = d.to.parts.flatMap((p) => p.pts); o.fit = d.fit.parts.flatMap((p) => p.pts); o.lane = [d.lanes[0][0], d.lanes[0][d.lanes[0].length - 1]]; o.doing = agDoing(g); o.says = Object.keys(CMD_SAYS).length; o.json = JSON.stringify(JSON.parse(JSON.stringify(d))) === JSON.stringify(d); o.place = [us[0].task.cx !== undefined];
    paint(0, 34, 49, 35, 'water'); ready(); o.no = give(put(0, 5, 10, 54), [[14, 28], [36, 28]]); return o;`);
  check('called "Push to a line"; one point, none, off the map, no length: refused, not points at all: nothing done (ORDER_ARGS), and nothing is left of it', r.name === 'Push to a line' && r.bad.every((x) => typeof x === 'string' && x.length > 8) && !r.odd && r.left, [r.bad, r.odd]);
  check('it keeps what others draw: pts, fit, to, lanes, ph', typeof r.id === 'number' && r.keys[0] === 2 && r.keys[1] === 'gates,parts' && r.keys[2] === 'gates,parts' && r.keys[3] >= 1 && ['gather', 'adv'].includes(r.keys[4]) && r.json, r.keys);
  check('the line to reach is where it was drawn, the front is by the army, and its ways go from the one to the other', r.to.every((p) => p[1] > 28 && p[1] < 32) && r.fit.every((p) => p[1] > 38) && r.lane[0][1] > 48 && Math.abs(r.lane[1][1] - 31) < 3, r);
  check(`it says what it does ("${r.doing}")`, /^(Gathering|Pushing forward: \d+ tiles to go)/.test(r.doing), r.doing);
  check(`no way there on foot: ${typeof r.no === 'string' ? `refused ("${r.no}")` : 'it says so'}`, typeof r.no === 'string' ? r.no.length > 8 : true, r.no);
}

// 2. Nobody in the way.
if (want(2)) {
  const r = run(mk(), `flat(); supply(24, 62); const us = put(0, 18, 24, 56, MIX), o = { steps: [], halts: [], places: [], wide: 0 }, g = agById(give(us, [[14, 26], [36, 26]])); let rem = 1e9, t0 = S.time;
    sec(170, () => { const d = g.ord; if (d.ph === 'adv' && d.rem !== rem) { if (rem < 1e9) { const y = ys(us), f = us.filter((u) => u.type === 'bulwark').map((u) => u.y), b = us.filter((u) => u.type === 'railgunner' || u.type === 'arccaster').map((u) => u.y), m = us.filter((u) => u.type === 'warbot').map((u) => u.y), av = (l) => l.reduce((a, v) => a + v, 0) / l.length; o.halts.push([y[Math.floor(y.length * 0.9)] - y[Math.floor(y.length * 0.1)], av(f), av(m), av(b)]); o.places.push(o.next); } o.next = null; rem = d.rem; o.steps.push(d.rem); } if (!o.next && d.ph === 'adv' && us.every((u) => u.task && u.task.cy !== undefined)) { const av = (f) => { const l = us.filter(f).map((u) => u.task.cy); return l.reduce((a, v) => a + v, 0) / l.length; }; o.next = [av((u) => u.type === 'bulwark'), av((u) => u.type === 'warbot'), av((u) => u.type === 'railgunner' || u.type === 'arccaster')]; } return d.ph === 'line'; });
    o.t = S.time - t0; o.ph = g.ord.ph; sec(12); o.doing = agDoing(g); o.off = us.map((u) => off(g.ord.fit.parts, u.x, u.y)); o.x = us.map((u) => u.x).sort((a, b) => a - b); o.to = JSON.stringify(g.ord.to) === JSON.stringify(g.ord.fit); o.lanes = g.ord.lanes.length; o.side = us.every((u) => u.y > 24.5); const en = put(1, 4, 24, 12), eg = applyOrder(1, 'agNew', [ids(en)]); applyOrder(1, 'agOrder', [eg, 'attack', [[24, 34]]]); let met = 0; sec(60, () => { if (/Fighting off/.test(agDoing(g))) met++; return !live(en).length; }); sec(15); o.met = [met, live(en).length, live(us).length, g.ord.ph, us.filter((u) => !u.dead && off(g.ord.fit.parts, u.x, u.y) < 3.4).length]; return o;`);
  check(`forward in ${r.steps.length} steps (${r.steps.join(', ')} tiles to go), there after ${Math.round(r.t)} s`, r.ph === 'line' && r.steps.length >= 3 && r.steps.every((v, k) => !k || v < r.steps[k - 1]) && r.t < 150, r);
  const h = r.halts.slice(1);
  check('at each halt it is a front: no deeper than 6 tiles when it goes on, Bulwarks up with the Warbots (their places before them), long guns behind', h.length > 0 && h.every((x) => x[0] < 6 && x[1] < x[2] + 0.8 && x[3] > x[2] + 0.5) && r.places.slice(1).every((x) => x && x[0] <= x[1] + 0.05 && x[2] > x[1] + 0.3), [r.halts, r.places]);
  check('there it holds the line, spread along it, on our side of it', /holding it/.test(r.doing) && r.to && r.lanes === 0 && r.off.filter((d) => d < 3).length >= 16 && r.x[17] - r.x[0] > 14 && r.side, r);
  check('an attack on it is met as on any line held, and they go back to their places', r.met[0] > 0 && r.met[1] === 0 && r.met[2] >= 15 && r.met[3] === 'line' && r.met[4] >= 13, r.met);
}

// 3. The ways.
if (want(3)) {
  const far = `const o = { by: [0, 0], deep: [] }, g = agById(give(us, P)); sec(4); o.lanes = g.ord.lanes.map((l) => l.map((q) => q.join()).join(' ')); o.n = (g.ord.tm || []).map((l) => l.length); const side = new Map(), t0 = S.time; let first = 0, last = 0; sec(260, () => { for (const u of live(us)) if (!side.has(u.id) && u.y < Y) { side.set(u.id, u.x < 24 ? 0 : 1); if (!first) first = S.time; if (side.size === Math.ceil(us.length * 0.85)) last = S.time; } const y = ys(us).filter((v) => v < Y - 0.5); return g.ord.ph === 'line'; }); for (const v of side.values()) o.by[v]++; o.t = [first - t0, last - first, S.time - t0]; o.ph = g.ord.ph; o.doing = agDoing(g); return o;`;
  let r = run(mk(), `flat(); paint(12, 32, 36, 42, 'water'); ready(); supply(24, 62); const us = put(0, 20, 24, 54, MIX), P = [[10, 20], [38, 20]], Y = 31; ${far}`);
  check(`a lake in between: round both ends of it (${r.by.join(' and ')} robots), and out on the far side together (the last of them ${Math.round(r.t[1])} s after the first)`, r.ph === 'line' && r.lanes.length >= 2 && Math.min(...r.by) >= 6 && r.t[1] < 25, r);
  r = run(mk(), `flat(); paint(0, 34, 49, 37, 'rock'); paint(20, 34, 25, 37, 'ground'); paint(40, 34, 40, 37, 'ground'); ready(); supply(24, 62); const us = put(0, 9, 24, 54, MIX), P = [[14, 22], [34, 22]], Y = 33; ${far}`);
  check('nine robots, a wide pass and a side door: all by the pass', r.ph === 'line' && r.lanes.length === 1 && r.by[0] + r.by[1] >= 8, r);
  r = run(mk(), `flat(); paint(0, 34, 49, 37, 'rock'); paint(14, 34, 15, 37, 'ground'); paint(33, 34, 34, 37, 'ground'); ready(); supply(24, 62); const us = put(0, 20, 24, 54, MIX), P = [[12, 22], [36, 22]], Y = 33; ${far}`);
  check(`a ridge with two narrow passes: some through each (${r.by.join(' and ')}), none fewer than 4`, r.ph === 'line' && r.lanes.length >= 2 && Math.min(...r.by) >= 4, r);
  r = run(mk(), `flat(); paint(0, 34, 49, 37, 'water'); paint(24, 34, 24, 37, 'bridge'); ready(); supply(24, 62); const us = put(0, 14, 24, 54, MIX), P = [[14, 22], [36, 22]], Y = 33; ${far}`);
  check('over a bridge, one after another, and a front again beyond it', r.ph === 'line' && r.by[0] + r.by[1] >= 12, r);
  r = run(mk(), `flat(); paint(0, 20, 49, 22, 'rock'); paint(8, 20, 9, 22, 'ground'); paint(30, 20, 33, 22, 'ground'); ready(); supply(24, 62); const us = put(0, 8, 24, 54, MIX), P = [[3, 24], [46, 24]], g = agById(give(us, P)), o = { wide: 0, lanes: 0 }; sec(200, () => { if (g.ord.ph === 'adv') { const x = live(us).map((u) => u.x).sort((a, b) => a - b); o.wide = Math.max(o.wide, x[x.length - 2] - x[1]); o.lanes = Math.max(o.lanes, g.ord.lanes.length); } return g.ord.ph === 'line'; }); sec(25); o.ph = g.ord.ph; o.big = us.filter((u) => u.x > 27 && u.x < 37).length; o.x = us.map((u) => Math.round(u.x)); return o;`);
  check(`a line over the whole map (43 tiles), eight robots: together all the way (${r.wide.toFixed(1)} tiles across at most), and at the line most of them (${r.big}) by the wide pass`, r.ph === 'line' && r.lanes === 1 && r.wide < 11 && r.big >= 4, r);
}

// 4. What stands in its way.
if (want(4)) {
  let r = run(mk(), `flat(); supply(24, 62); const us = put(0, 18, 24, 54, MIX), en = put(1, 8, 24, 36), eg = applyOrder(1, 'agNew', [ids(en)]); applyOrder(1, 'cmdSet', [eg, [], 'line', [[16, 38], [32, 38]], 0, 1]); const T = addBuilding(1, 'bunker', 28, 31, true); T.stock.ammo = 60; for (let k = 0; k < 3; k++) { const u = addBot(1, 'warbot', T.x, T.y); u.inside = T.id; u.task = null; T.garrison.push(u.id); } const X = addBuilding(1, 'outpost', 24, 30, true); X.stock.ammo = 100; ready(); const g = agById(give(us, [[14, 25], [36, 25]])), o = { says: [] }; sec(420, () => { const s = agDoing(g).replace(/[0-9]+/g, '#'); if (o.says[o.says.length - 1] !== s) o.says.push(s); return g.ord.ph === 'line'; }); o.t = S.time; o.ph = g.ord.ph; o.en = live(en).length; o.gun = !T.dead && T.owner; o.post = X.dead ? 'wrecked' : X.owner; o.us = live(us).length; return o;`);
  check(`eight of them, a manned Bunker and an Outpost in the way: beaten, ${r.gun === 0 ? 'taken' : 'wrecked'}, ${r.post === 0 ? 'taken' : r.post}; ${r.us} of 18 left, ${Math.round(r.t)} s`, r.ph === 'line' && r.en === 0 && r.gun !== 1 && r.post !== 1 && r.us >= 11, r);
  r = run(mk(), `flat(); supply(24, 62); const us = put(0, 9, 24, 54, MIX), en = put(1, 24, 24, 32, MIX), eg = applyOrder(1, 'agNew', [ids(en)]); applyOrder(1, 'cmdSet', [eg, [], 'line', [[14, 34], [34, 34]], 0, 1]); addBuilding(1, 'outpost', 24, 26, true).stock.ammo = 900; ready(); const g = agById(give(us, [[14, 25], [36, 25]])), o = {}; sec(150); o.us = live(us).length; o.ph = g.ord.ph; o.doing = agDoing(g); o.y = ys(us)[4]; o.rq = !!(g.ord.rq || g.ord.ax && g.ord.ax.k); const more = put(0, 26, 24, 57, MIX); ord('cmdSet', g.id, ids(more), 'adv', [[14, 25], [36, 25]], 0, 1); sec(420, () => g.ord.ph === 'line'); o.end = [g.ord.ph, live(us.concat(more)).length, live(en).length, agDoing(g)]; return o;`);
  check(`far too many of them: it stands off (${r.us} of 9 left after two and a half minutes) and says so ("${r.doing}")`, r.us >= 8 && /more robots/.test(r.doing) && r.y < 54, r);
  check('26 more, and it goes, and takes it', r.end[0] === 'line' && r.end[1] >= 12, r.end);
}

// 5. Beaten back.
if (want(5)) {
  const r = run(mk(), `flat(); const O = supply(24, 64); const us = put(0, 16, 24, 58, MIX), g = agById(give(us, [[14, 22], [36, 22]])), o = { at: [] }; sec(200, () => g.ord.ph === 'adv' && g.ord.rem < 14); const y0 = ys(us)[8]; const en = put(1, 26, 24, 26, MIX), eg = applyOrder(1, 'agNew', [ids(en)]); applyOrder(1, 'agOrder', [eg, 'attack', [[24, 44]]]); sec(90, () => g.ord.ph === 'back'); o.ph = g.ord.ph; o.said = agDoing(g); o.left = live(us).length; o.m = g.ord.m; o.fit = g.ord.fit.parts.length; o.rem = g.ord.rem; o.y0 = y0; for (const u of en) u.dead = true; S.bots = S.bots.filter((u) => !u.dead); for (const u of live(us)) u.hp = Math.max(1, Math.round(u.maxHp * 0.4)); sec(6); o.held = [g.ord.ph, agDoing(g)]; let low = 0; sec(300, () => { low = Math.max(low, ys(us)[0]); return g.ord.ph === 'line'; }); o.low = low; o.end = [g.ord.ph, live(us).length, S.time];
    // (there, and driven off it)
    const e2 = put(1, 34, 24, 9, MIX), g2 = applyOrder(1, 'agNew', [ids(e2)]); applyOrder(1, 'agOrder', [g2, 'attack', [[24, 40]]]); sec(120, () => g.ord.ph === 'back'); o.off = [g.ord.ph, g.ord.rem, g.ord.m, g.ord.lanes.length, live(us).length]; return o;`);
  check(`outnumbered on the way: back (${r.left} of 16 left), to a line it can hold, not home`, r.ph === 'back' && r.left >= 6 && r.fit >= 1 && r.m && r.m[1] > r.y0 && r.m[1] < 58 && /Falling back|retreat/i.test(r.said), r);
  check('mended, it goes again from there, and gets there', r.held[0] === 'back' && r.end[0] === 'line' && r.end[1] >= r.left - 1, r);
  check('driven off the line it had: back to a line behind it, its ways known again', r.off[0] === 'back' && r.off[1] > 5 && r.off[3] >= 1 && r.off[4] >= 3, r.off);
}

// 6. Several armies, one line.
if (want(6)) {
  const r = run(mk(), `flat(); supply(24, 64); const A = put(0, 12, 12, 56, MIX), B = put(0, 6, 38, 60, MIX), C = put(0, 9, 25, 52, MIX), P = [[5, 26], [44, 26]], o = { gap: 0, lens: [] }, a = agById(give(A, P)), b = agById(give(B, [[43, 27], [6, 25]])), q = agById(give(C, [[6, 26], [25, 25], [42, 27]])), all = [a, b, q]; const see = () => all.filter((g) => agById(g.id) && cmdOn(g) && g.ord.goal === 'adv').map((g) => [g.n, g.ord.ra[0], g.ord.ra[1]]).sort((x, y) => x[1] - y[1]);
    sec(5); o.lk = new Set(all.map((g) => g.ord.lk)).size; o.three = see(); o.lanes = all.map((g) => g.ord.lanes.map((l) => l[l.length - 1][0])); o.to = all.map((g) => { const x = g.ord.to.parts.flatMap((p) => p.pts.map((e) => e[0])); return [Math.min(...x), Math.max(...x)]; }); let t0 = S.time; const got = new Map(); sec(240, () => { const on = all.filter((g) => g.ord.ph === 'adv' && !g.ord.as); if (on.length === 3) { if (!o.since) o.since = S.time; if (S.time - o.since < 12) return false; const v = on.map((g) => { const y = ys(agMembers(g)); return y[Math.floor(y.length / 2)]; }); o.lens.push(Math.round((Math.max(...v) - Math.min(...v)) * 10) / 10); } for (const g of all) if (g.ord.ph === 'line' && !got.has(g.id)) got.set(g.id, S.time); return got.size === 3; }); o.got = [...got.values()]; sec(15); o.rr = all.map((g) => [g.n, ...g.ord.rr]).sort((x, y) => x[1] - y[1]); o.x = all.map((g) => { const x = agMembers(g).map((u) => u.x).sort((c, d) => c - d); return [x[0], x[x.length - 1]]; }); o.ph = all.map((g) => g.ord.ph);
    ord('agDisband', q.id); sec(6); o.gone = [a, b].map((g) => [g.n, ...g.ord.rr]).sort((x, y) => x[1] - y[1]); return o;`);
  const tiles = (l) => l[0][1] === 0 && l[l.length - 1][2] === 1 && l.every((x, k) => !k || Math.abs(x[1] - l[k - 1][2]) < 1e-6);
  check('three armies told to push to one line: one line, a stretch each, in the order they stand, by size', r.lk === 1 && r.three.map((x) => x[0]).join() === '1,3,2' && tiles(r.three) && Math.abs(r.three[0][2] - 12 / 27) < 0.05, r);
  check('the ways of each lead to its own stretch', r.lanes.every((l, k) => l.length >= 1 && l.every((x) => x > r.to[k][0] - 2 && x < r.to[k][1] + 2)), [r.lanes, r.to]);
  const mid = r.lens.slice().sort((a, b) => a - b);
  check(`they go forward level: ${mid[Math.floor(mid.length / 2)]} tiles between the first and the last of them as a rule, ${mid[Math.floor(mid.length * 0.9)]} at worst (one second in ten)`, mid.length > 10 && mid[Math.floor(mid.length / 2)] < 6.5 && mid[Math.floor(mid.length * 0.9)] < 9, mid);
  check(`there within ${Math.round(Math.max(...r.got) - Math.min(...r.got))} s of each other, side by side on it, none doubled`, r.got.length === 3 && Math.max(...r.got) - Math.min(...r.got) < 40 && tiles(r.rr) && r.x[0][1] < r.x[2][0] + 1 && r.x[2][1] < r.x[1][0] + 1, r);
  check('one disbanded: the others close up', tiles(r.gone), r.gone);
  const s = run(mk(), `flat(); supply(24, 64); const A = put(0, 10, 14, 56), B = put(0, 10, 34, 56), P = [[8, 26], [40, 26]], a = agById(give(A, P)), b = agById(give(B, P)); sec(30); ord('cmdSet', b.id, [], 'push', [[40, 50]], 0, 1); sec(6); const one = [a.ord.ra, a.ord.lanes.length, Math.max(...a.ord.to.parts.flatMap((p) => p.pts.map((q) => q[0])))]; ord('cmdSet', b.id, [], 'adv', P, 0, 1); sec(6); return { one, two: [a.ord.ra, b.ord.ra], same: a.ord.lk === b.ord.lk };`);
  check('one told to do something else: the other takes all of it; back on it, they share it again', s.one[0][0] === 0 && s.one[0][1] === 1 && s.one[2] > 36 && s.same && s.two[0][1] < 1 && Math.abs(s.two[0][1] - s.two[1][0]) < 1e-6, s);
}

// 7. Paused, changed, dismissed.
if (want(7)) {
  const r = run(mk(), `flat(); const O = supply(24, 64); const us = put(0, 14, 24, 56, MIX), P = [[14, 24], [36, 24]], g = agById(give(us, P)), o = {}; sec(14); const rem = g.ord.rem; ord('command', ids(us), { i: 10, j: 50 }); sec(1); o.hand = [g.paused, agDoing(g)]; sec(14); o.still = [g.paused, g.ord.rem === rem, ys(us)[0] > 45]; ord('agResume', g.id); sec(8); o.on = [g.paused, g.ord.ph, g.ord.lanes.length, agDoing(g)]; ord('cmdStyle', g.id, 2); o.st = g.ord.st; sec(10); ord('cmdSet', g.id, [], 'line', [[14, 44], [36, 44]], 0, 1); sec(4); o.line = [g.ord.goal, g.ord.lanes === undefined, g.ord.dn === undefined, g.ord.to === undefined, agDoing(g)]; ord('cmdSet', g.id, [], 'adv', P, 0, 1); sec(6); o.back = [g.ord.goal, g.ord.ph, g.ord.lanes.length]; ord('cmdSet', g.id, [], 'adv', [[14, 34], [36, 34]], 0, 1); sec(3); o.moved = g.ord.to.parts.flatMap((p) => p.pts).every((p) => p[1] > 31); 
    for (const u of us) u.dead = true; S.bots = S.bots.filter((u) => !u.dead); sec(4); o.none = [g.ord.ph, g.ord.lanes.length, typeof agDoing(g)]; const more = put(0, 8, 24, 58); ord('cmdSet', g.id, ids(more), 'adv', [[14, 34], [36, 34]], 0, 1); sec(120, () => g.ord.ph === 'line'); o.more = g.ord.ph; ord('cmdDismiss', g.id); sec(2); o.gone = [cmdOn(g), g.ord.k, g.ord.lanes === undefined]; return o;`);
  check('taken over by hand it waits where they were sent; "carry on", and it goes on from there', !!r.hand[0] && !!r.still[0] && r.still[1] && !r.on[0] && r.on[1] !== '' && r.on[2] >= 1, r);
  check('told to defend a line instead, and to push again: nothing is left of the one in the other', r.st === 2 && r.line[0] === 'line' && r.line[1] && r.line[2] && r.line[3] && r.back[0] === 'adv' && r.back[2] >= 1 && r.moved, r);
  check('nobody left: it waits; new robots, and it gets there', r.none[1] === 0 && r.more === 'line', [r.none, r.more]);
  check('dismissed: an ordinary group again, nothing left of it', !r.gone[0] && r.gone[1] === 'hold' && r.gone[2], r.gone);
}

// 8. Saves.
if (want(8)) {
  const r = run(mk(), `flat(); paint(16, 34, 32, 40, 'water'); ready(); supply(24, 64); const us = put(0, 18, 24, 56, MIX), two = put(0, 8, 34, 56), P = [[8, 26], [40, 26]], id = give(us, P), id2 = give(two, P), G = () => agById(id), o = { bad: {}, on: {} };
    const twin = (name, s) => { const save = serializeGame(), h = hash(), ph = G().ord.ph + (G().ord.as || ''); sec(s); const a = hash(); deserializeGame(save); const same = hash() === h; sec(s); o.on[name] = [same, a === hash(), ph]; deserializeGame(save); };
    twin('new', 6); sec(1.5); twin('gather', 10); sec(25, () => G().ord.ph === 'adv'); sec(4); twin('adv', 20); const en = put(1, 12, 12, 30, MIX), eg = applyOrder(1, 'agNew', [ids(en)]); applyOrder(1, 'cmdSet', [eg, [], 'line', [[6, 32], [18, 32]], 0, 1]); sec(150, () => G().ord.as === 'f'); twin('f', 10); const saveF = serializeGame(); sec(60, () => G().ord.as === 'in'); twin('in', 15);
    const e2 = put(1, 40, 14, 30, MIX), g2 = applyOrder(1, 'agNew', [ids(e2)]); applyOrder(1, 'agOrder', [g2, 'attack', [[14, 50]]]); sec(90, () => G().ord.ph === 'back'); twin('back', 15);
    for (const u of S.bots) if (u.owner === 1) u.dead = true; S.bots = S.bots.filter((u) => !u.dead); sec(300, () => G().ord.ph === 'line'); twin('line', 15);
    const x0 = JSON.parse(saveF), k = x0.agroups.findIndex((g) => g.id === id), tryIt = (n, f) => { const x = JSON.parse(saveF); f(x.agroups[k].ord, x); let ok = true; try { deserializeGame(JSON.stringify(x)); } catch { ok = false; } o.bad[n] = ok; };
    tryIt('fine', () => {}); tryIt('dn', (d) => { d.dn = {}; }); tryIt('dnc', (d) => { d.dn.c[2] = 'xyz'; }); tryIt('nodn', (d) => { delete d.dn; }); tryIt('to', (d) => { d.to = 7; }); tryIt('ra', (d) => { d.ra = [0.9, 0.1]; }); tryIt('nora', (d) => { delete d.ra; }); tryIt('mq', (d) => { d.mq = 'drop'; }); tryIt('lanes', (d) => { d.lanes = 5; }); tryIt('lane', (d) => { d.lanes[0][0] = [1e9, 2]; }); tryIt('lane2', (d) => { d.lanes[0] = []; }); tryIt('many', (d) => { d.lanes = Array(40).fill(d.lanes[0]); }); tryIt('lw', (d) => { d.lw = [2]; }); tryIt('lw2', (d) => { d.lw = []; }); tryIt('tm', (d) => { d.tm = [['x']]; }); tryIt('rem', (d) => { d.rem = -4; }); tryIt('remx', (d) => { d.rem = 'x'; }); tryIt('norem', (d) => { delete d.rem; }); tryIt('as', (d) => { d.as = 'zz'; }); tryIt('th', (d) => { d.th = null; }); tryIt('a', (d) => { delete d.a; }); tryIt('kx', (d) => { d.kx = 0.5; }); tryIt('ph', (d) => { d.ph = 'strike'; }); tryIt('ln', (d) => { d.ln = [1]; }); tryIt('fit', (d) => { d.fit.parts = [{}]; }); tryIt('more', (d) => { d.more = 'x'; }); tryIt('m', (d) => { d.m = [1.5, 'x']; }); tryIt('st1', (d) => { d.st1 = 1e9; }); tryIt('wait', (d) => { d.wait = 'x'; }); tryIt('long', (d) => { d.long = 5; }); tryIt('line', (d) => { d.goal = 'line'; d.ph = 'line'; }); tryIt('other', (d) => { d.goal = 'push'; d.pts = [[5, 5]]; d.ph = 'gather'; }); return o;`);
  check('loaded in every phase (told, gathering, under way, closing up, in a fight, falling back, holding), the game goes on the same', Object.values(r.on).every((x) => x[0] && x[1]) && r.on.f[2] === 'advf' && r.on.in[2] === 'advin' && r.on.back[2] === 'back' && r.on.line[2] === 'line', r.on);
  const { fine, ...broken } = r.bad;
  check(`a save with a push under way loads; ${Object.keys(broken).length} broken ones are refused`, fine && Object.values(broken).every((x) => !x), Object.entries(r.bad).filter(([k, v]) => v && k !== 'fine'));
}

(async () => {
  // 9. Without one, the very same game as before.
  if (want(9)) {
    let was = null; try { was = new vm.Script(FILES.map((f) => { try { return execFileSync('git', ['show', `${OLD}:js/${f}.js`], { cwd: ROOT, maxBuffer: 1 << 28, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { if (f === 'util') throw e; return ''; } }).join('\n') + `;(${help.toString()})();`, { filename: 'before.js' }); } catch { console.log(`SKIP the same game as before: commit ${OLD} is not here`); }
    if (was) for (const [name, set] of [['two people, the Murmur, events', 'mode: \'versus\', players: 2, humans: [0, 1], size: 2'], ['four people, lakes', 'mode: \'versus\', players: 4, humans: [0, 1, 2, 3], size: 3, murmur: \'off\', shape: 11']]) {
      const code = `newGame({ seed: 77, shape: 0, ${set} }); const L = getE(S.players[0].lander), E = getE(S.players[1].lander); L.stock.ammo = 60; const us = []; for (let k = 0; k < 30; k++) { const s = agSpot(L.x + 3 + (k % 5), L.y + 3 + ((k / 5) | 0), 3); if (s) us.push(addBot(0, MIX[k % 10], s[0], s[1])); } const h = [], hh = () => { const D = (S.agroups || []).map((g) => [g, g.dl]); for (const [g] of D) delete g.dl; const x = hash(); for (const [g, d] of D) if (d) g.dl = d; return x; }, raid = agSpot(E.x + 8, E.y) || [L.x, L.y]; const own = (us, k, p) => { const g = ord('agNew', ids(us)); ord('agOrder', g, k, [p], 0, 0, 1); }; 
        while (S.tick < 9000 && S.winner < 0) { const t = S.tick, G = agList(0), at = (f) => agSpot(Math.round(L.x + (E.x - L.x) * f), Math.round(L.y + (E.y - L.y) * f)) || [L.x, L.y], m = at(0.5); if (t === 60) own(us.slice(0, 10), 'attack', m); if (t === 120) own(us.slice(10, 18), 'raid', raid); if (t === 150) own(us.slice(18, 24), 'attack', at(0.3)); if (t === 180) own(us.slice(24), 'defend', at(0.2)); if (t === 3000 && G[1]) ord('agOrder', G[1].id, 'attack', [m], 0); simStep(SIM_STEP); if (S.tick % 150 === 0) h.push(hh()); } return { h, cs: S.agroups.map((g) => g.ord.k) };`;
      const a = run(mk(was), code), b = run(mk(), 'CARRY_FILL.full = CARRY_FILL.far = -1; ' + code); let k = 0; // (without the carriers' rule that came since: carrierWaits)
      while (k < a.h.length && a.h[k] === b.h[k]) k++;
      check(`nobody has a commander: the same game as before at all ${a.h.length} fingerprints (${name}; ${[...new Set(b.cs)].join(', ')})`, a.h.length > 30 && k === a.h.length && b.h.length === k && b.cs.length > 1, { k, a: a.h.length, b: b.h.length, cs: b.cs });
    }
  }
  // 10. Twice the same; the lockstep.
  if (want(10)) {
    const SETUP = `newGame({ seed: 91, shape: 11, size: 2, players: 2, humans: [0, 1], mode: 'versus', murmur: 'off' }); for (const p of [0, 1]) { const L = getE(S.players[p].lander); L.stock.ammo = 80; for (let k = 0; k < 26; k++) { const s = agSpot(L.x + 3 + (k % 5), L.y + (p ? 3 : -3) + ((k / 5) | 0), 3); if (s) addBot(p, MIX[k % 10], s[0], s[1]); } }`;
    const ORD = `globalThis.orders = (p, k) => { const L = getE(S.players[p].lander), E = getE(S.players[1 - p].lander), us = S.bots.filter((u) => !u.dead && u.owner === p && isArmy(u) && !u.grp).map((u) => u.id), G = agList(p), at = (f) => [Math.round(L.x + (E.x - L.x) * f), Math.round(L.y + (E.y - L.y) * f)], y = at(p ? 0.45 : 0.6)[1], P = [[8, y], [S.W - 9, y + 1]];
      return [['cmdSet', [0, us.slice(0, 11), 'adv', P, 0, 1]], ['cmdSet', [0, us.slice(0, 9), p ? 'line' : 'adv', P, 0, 2]], G[0] && ['cmdStyle', [G[0].id, 2]], ['cmdSet', [0, us.slice(0, 12), 'adv', P, 0, 1]], G[1] && ['cmdSet', [G[1].id, [], 'adv', [[10, y - 4], [S.W - 11, y - 3]], 0, 1]], G[2] && ['cmdSet', [G[2].id, [], 'line', P, 0, 1]], G[0] && ['cmdDismiss', [G[0].id]]][k] || null; };`;
    const game = `${SETUP} ${ORD} const h = []; let k = 0; while (S.tick < 6600 && S.winner < 0) { if (S.tick % 900 === 60) { for (const p of [0, 1]) { const o = orders(p, k); if (o) applyOrder(p, o[0], o[1]); } k++; } simStep(SIM_STEP); if (S.tick % 150 === 0) h.push(hash()); } return { h, on: agList(0).concat(agList(1)).filter(cmdOn).map((g) => g.ord.goal) };`;
    const A = run(mk(), game), B = run(mk(), game);
    check(`the same game twice: the same at all ${A.h.length} fingerprints`, A.h.join() === B.h.join() && A.h.length > 30, [A.on, B.on]);
    const pre = mk(); vm.runInContext(SETUP, pre);
    const snap = vm.runInContext('serializeGame()', pre), log = [], devs = []; let seq = 0;
    const api = (send) => { const x = mk(); x.sendUp = send; vm.runInContext(ORD, x); const a = vm.runInContext('({ MP, mpStart, mpJoin, mpIn, mpFrame, deserializeGame, getS: () => S, hash: () => hashState() >>> 0, orders, lines: () => (S.agroups || []).filter((g) => cmdOn(g) && g.ord.goal === \'adv\' && g.ord.dn).length })', x); return a; };
    const send = (m) => log.push({ ...JSON.parse(JSON.stringify(m)), seq: ++seq });
    for (const k of [0, 1]) { const x = api(send); x.deserializeGame(snap); x.mpStart({ me: k, humans: [0, 1], send }); x.live = true; devs.push(x); }
    const prints = [new Map(), new Map()], ticks = 4 * 60 * 30, n = [0, 0]; let reloaded = false, rejoined = false, lines = 0;
    for (let step = 0; step < ticks * 1.6 && devs[0].getS().tick < ticks && devs[0].getS().winner < 0; step++) {
      for (const x of devs) if (x.live) x.mpFrame(1 / 30 / 0.85);
      while (log.length) { const m = log.shift(); for (const x of devs) if (x.live) x.mpIn(JSON.parse(JSON.stringify(m))); }
      if (step % 900 === 60) devs.forEach((x, k) => { if (!x.live || !x.MP.on || x.MP.paused || (x.fresh && !rejoined)) return; const o = x.orders(k, n[k]++); if (o) x.MP.order(o[0], o[1]); });
      if (!reloaded && devs[0].getS().tick > ticks / 2) { reloaded = true; const x = api(send); x.mpJoin({ me: 1, send, speed: 1 }); x.live = true; x.fresh = true; devs[1] = x; prints[1] = new Map(); }
      if (devs[1].fresh && devs[1].MP.on && !rejoined && !devs[1].MP.ctl.get(1).slice(-1)[0].ai) rejoined = true;
      devs.forEach((x, k) => { if (!x.live || !x.MP.on) return; const t = x.getS().tick; if (k === 1 && x.fresh && t <= x.MP.snapTurn * 3) return; if (t % 30 === 0 && !prints[k].has(t)) prints[k].set(t, x.hash()); });
      lines = Math.max(lines, devs[0].lines());
    }
    let same = 0, bad = 0; for (const [t, h] of prints[1]) if (prints[0].has(t)) { if (prints[0].get(t) === h) same++; else bad++; }
    check(`two devices over the lockstep, ${lines} commanders pushing, one reloading: ${same} fingerprints the same`, bad === 0 && same > 40 && lines >= 2 && rejoined && devs.every((x) => x.MP.desyncs === 0), { same, bad, lines, rejoined, des: devs.map((x) => x.MP.desyncs) });
  }
  // 11. What it costs.
  if (want(11)) {
    const play = (goal) => { const c = mk(); vm.runInContext('globalThis.now = () => 0;', c); c.now = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; }; return run(c, `newGame({ shape: 11, seed: 24, size: 4, rough: 1, players: 2, humans: [0, 1], mode: 'versus', murmur: 'off', events: false }); const L = getE(S.players[0].lander), E = getE(S.players[1].lander), o = { why: [] }; for (const [p, B] of [[0, L], [1, E]]) { B.stock.ammo = 900; for (let k = 0; k < 6; k++) { const at = agSpot(B.x + (k % 3) * 5 - 5, B.y + (p ? 5 : -5) + ((k / 3) | 0) * 3); if (!at) continue; const us = put(p, 20, at[0], at[1], MIX), y = Math.round(L.y + (E.y - L.y) * (p ? 0.4 : 0.6)); const f = (x) => clamp(x, 3, S.W - 4), w = applyOrder(p, 'cmdSet', [0, ids(us), p ? 'line' : '${goal}', [[f(L.x - 22), y], [f(L.x + 22), y]], 0, 1]); if (typeof w === 'string') o.why.push(w); } }
      const T = [], think = CMD_GOALS.${goal}.think; let ms = 0, n = 0, worst = 0; CMD_GOALS.${goal}.think = (...a) => { const t = now(), r = think(...a), d = now() - t; ms += d; n++; worst = Math.max(worst, d); return r; }; while (S.tick < 6000 && S.winner < 0) { const t = now(); simStep(SIM_STEP); T.push(now() - t); } T.sort((a, b) => a - b); o.on = agList(0).filter((g) => cmdOn(g)).map((g) => g.ord.ph); o.step = [T[T.length >> 1], T[Math.floor(T.length * 0.99)], T[T.length - 1]].map((v) => Math.round(v * 10) / 10); o.think = [Math.round((ms / Math.max(1, n)) * 100) / 100, Math.round(worst * 10) / 10, n]; return o;`); };
    const say = (n, r) => console.log(`  ${n}: a step ${r.step[0]} ms as a rule, ${r.step[1]} ms one in a hundred, ${r.step[2]} ms at worst; the thinking of one commander ${r.think[0]} ms a second, ${r.think[1]} ms at worst (${r.think[2]} times)`);
    const was = play('line'), r = play('adv'); say('all twelve holding lines', was); say('six of them pushing to one', r);
    check('six armies pushing to one line on a big map with lakes, 240 robots: each thinks in less than 25 ms as a rule, and a step costs little more than with all of them holding lines', r.on.length >= 5 && r.think[0] < 25 && r.step[0] < was.step[0] * 2 + 5, [was, r]);
  }
  console.log(fails ? `\ncommander-adv-test: ${fails} FAILED` : '\ncommander-adv-test: all passed');
  process.exit(fails ? 1 : 0);
})();

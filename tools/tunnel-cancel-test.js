// Pausing and canceling a dig, no half-dug leftovers, and enemy digs heard (js/sim.js: tunPaused, tunCancel, tunCollapse,
// tunSweep, tunHeard; js/hubs.js: hubPause, hubOff). In flat ground on a map without caves, and rail links on one with them.
//  1. Pause at the face keeps the shaft, and Bore on its entrance goes on where it was. Stopped before the portal is up, nothing is left.
//  2. Cancel: the shaft, its portal and its record go, the Stone at the portal goes to storage; the ground can be built on. Only by its owner.
//  3. The Tunneler lost, or its entrance dismantled: no ghost, no ruin. An older save's ghosts are dropped too.
//  4. An open tunnel collapses on request, never with a robot inside; its last portal dismantled takes it along.
//  5. A person hears a dig 10 tiles off as one mark that follows the face; a Cave in on it stops the dig; a Cave in by the exit
//     portal brings that down as well. Saves carry the mark.
//  6. A rail link paused and gone on with; called off half way, what is dug of its tunnel stays open; its tunnel canceled, the link is off.
// Usage: node tools/tunnel-cancel-test.js   (about 40 seconds)
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories', 'skies', 'caves', 'hubs', 'deep'];
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const mk = () => { const c = { console, sfx: () => {}, performance, TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream }; vm.createContext(c); script.runInContext(c); return c; };
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const run = (code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, mk()));
const FLAT = `
  newGame({ seed: 5, mode: 'versus', size: 3, rough: 0, rich: 3, events: false, murmur: 'off', caves: 0 });
  for (const P of S.players) P.aiT = 1e9;
  for (let j = 1; j < 84; j++) for (let i = 1; i < 60; i++) { const t = tIdx(i, j); if (S.bAt[t]) { const b = getE(S.bAt[t]); if (b && b.type !== 'lander') destroyBuilding(b, false, true); } S.res[t] = 0; S.amt[t] = 0; S.road[t] = 0; S.terrain[t] = T_GROUND; S.elev[t] = 1; S.ramp[t] = 0; if (S.owner[t] !== 0) S.owner[t] = 0; }
  terrainChanged(); computeZones();
  const L = getE(S.players[0].lander); Object.assign(L.stock, { fuel: 200, cement: 200, alloy: 200, stone: 0 });
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const route = []; for (let i = 30; i <= 38; i++) route.push(tIdx(i, 60));
  const tun = () => (S.tunnels || []).find((T) => T.o === 0), digger = () => addBot(0, 'tunneler', 28.5, 60.5), said = (re) => S.msgs.some((m) => re.test(m.text)), ends = () => S.buildings.filter((b) => !b.dead && b.type === 'portal').length;
  const dig = (u, d) => { const w = applyOrder(0, 'bore', [u.id, route]).why; step(300, () => tun() && (d ? tun().d >= d : tun().op)); return w; };
`;
const a = run(`${FLAT} const o = {}, u = digger();
  applyOrder(0, 'bore', [u.id, route]); step(60, () => u.task && u.task.ph === 1); step(1); o.ghost = [S.tunnels.length, tun().a]; applyOrder(0, 'boreStop', [u.id]); step(3); o.none = [(S.tunnels || []).length, ends()];
  o.why = dig(u, 4); const T = tun(), id = T.id; applyOrder(0, 'boreStop', [u.id]); o.p = [tunPaused(T), T.d, u.tnF, u.under, tunShutOf(0).length]; step(30); o.still = [tun() === T, T.d, ends()];
  o.on = applyOrder(0, 'bore', [u.id, [route[0]]]).why; step(8); o.busy = [tunPaused(T), tunShutOf(0).length]; o.through = step(300, () => T.op) && tunOpen(T) && T.id === id; return o;`);
check('stopped before its entrance portal is up, nothing is left of a dig', a.ghost[0] === 1 && a.ghost[1] === 0 && a.none[0] === 0 && a.none[1] === 0, a);
check('Pause brings the Tunneler up and keeps the shaft; Bore on the entrance goes on where it was and breaks through', a.p[0] && a.p[1] >= 4 && !a.p[2] && !a.p[3] && a.p[4] === 1 && a.still[0] && a.still[1] === a.p[1] && a.still[2] === 1 && a.on === '' && !a.busy[0] && a.busy[1] === 0 && a.through, a);
const b = run(`${FLAT} const o = {}, u = digger(); dig(u, 5); const T = tun(), s0 = goodTotal(0, 'stone'), e = getE(T.a), heap = e.stock.stone;
  o.foe = applyOrder(1, 'tunCancel', [T.id]).why; o.bad = applyOrder(0, 'tunCancel', [999]).why; o.kept = !!tunById(T.id);
  o.why = applyOrder(0, 'tunCancel', [T.id]).why; o.gone = [S.tunnels.length, ends(), S.bAt[route[0]], !!u.task, u.tnF, !!u.dead]; o.stone = [heap, s0, L.stock.stone]; o.place = tunEndWhy(route[0]) === ''; o.zone = S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))] === S.zone[tIdx(L.x + 1, L.y + 2)];
  step(5); o.again = dig(u); o.op = tun().op; globalThis.SAVE = serializeGame(); const j = JSON.parse(SAVE); checkSave(j); return o;`);
check('Cancel removes the shaft, its portal and its record; the Tunneler comes up, the Stone goes to storage, the ground is free', b.why === '' && b.gone.join() === '0,0,0,false,0,false' && b.stone[0] >= 4 && b.stone[2] === b.stone[0] && b.place && b.zone, b);
check('only its owner can, and only one that is there', /gone/.test(b.foe) && /gone/.test(b.bad) && b.kept, b);
check('the same route can be dug again after it', b.again === '' && b.op === 1, b);
const c = run(`${FLAT} const o = {}; let u = digger(); applyOrder(0, 'bore', [u.id, route]); step(60, () => u.task && u.task.ph === 1); killBot(u); step(3); o.dead1 = S.tunnels.length;
  u = digger(); dig(u, 4); const T = tun(); killBot(u); step(3); o.dead2 = [S.tunnels.length, tunPaused(T), tunShutOf(0).length]; const n = S.msgs.length;
  o.dem = !!applyOrder(0, 'demolish', [T.a]); o.after = [S.tunnels.length, ends()]; o.said = said(/portal of yours was lost/);
  S.tunN++; S.tunnels.push({ id: S.tunN, o: 0, p: route.slice(), d: 1, acc: 0, fu: 0, a: 0, b: 0, op: 0, rd: 0, rl: 0, cv: null, u: 777777, sp: 0, h: {} }); const sv = serializeGame(); checkSave(JSON.parse(sv)); deserializeGame(sv); o.old = S.tunnels.length; for (let k = 0; k < 60; k++) simStep(SIM_STEP); o.swept = S.tunnels.length;
  return o;`);
check('its Tunneler lost: before the portal nothing is left, later the shaft waits as a paused dig', c.dead1 === 0 && c.dead2[0] === 1 && c.dead2[1] && c.dead2[2] === 1, c);
check('the entrance of a dig dismantled: all of it is gone, with no word of a lost portal', c.dem && c.after[0] === 0 && c.after[1] === 0 && !c.said, c);
check('a ghost in an older save is dropped once it loads', c.old === 1 && c.swept === 0, c);
const d = run(`${FLAT} const o = {}, u = digger(); dig(u); let T = tun(); step(20); const w = addBot(0, 'warbot', 28.5, 61.5); w.tnI = T.id; w.tnS = S.time; w.tnT = S.time + 20; w.tnK = 0; w.under = 1;
  o.inside = applyOrder(0, 'tunCancel', [T.id]).why; step(25); o.out = [w.tnI, applyOrder(0, 'tunCancel', [T.id]).why, S.tunnels.length, ends(), w.dead];
  dig(u); T = tun(); step(5); applyOrder(0, 'demolish', [T.a]); o.one = [S.tunnels.length, ends(), tunShutOf(0).length]; applyOrder(0, 'demolish', [T.b]); o.two = [S.tunnels.length, ends()]; return o;`);
check('an open tunnel collapses on request, not with a robot inside', /inside/.test(d.inside) && !d.out[0] && d.out[1] === '' && d.out[2] === 0 && d.out[3] === 0 && !d.out[4], d);
check('one portal dismantled closes it, the second takes the tunnel along', d.one.join() === '1,1,1' && d.two.join() === '0,0', d);
const e = run(`${FLAT} const o = {}; S.players[1].ai = false; const near = addBuilding(1, 'depot', 38, 68, true), u = digger(); // (9 tiles off the middle of it)
  for (let j = 58; j < 75; j++) for (let i = 34; i < 45; i++) S.owner[tIdx(i, j)] = 1; for (const t of route) S.owner[t] = 0;
  const seen = []; applyOrder(0, 'bore', [u.id, route]); step(260, () => { for (const r of S.drills || []) if (!seen.includes(r)) seen.push(r); return tun() && tun().d >= 7; });
  const r = seen[0]; o.marks = seen.length; o.n = r && r.l.length; o.at = r && [r.x, r.y, r.p]; o.near = !!r && tIdx(Math.floor(r.x), Math.floor(r.y)) === tun().p[tun().d - 1]; o.told = S.msgs.filter((m) => /digging a tunnel near you/.test(m.text)).length + ',' + S.players[1].stats.drills; const h = hashState(); const sv = serializeGame(); checkSave(JSON.parse(sv)); o.save = JSON.parse(sv).drills[0].l.length;
  const J = tfJob(1, 'cave', tIdx(36, 61)); o.job = J.k || J.why; tunCaveAt(1, tIdx(37, 61)); o.hit = [u.dead, !!tun().cv]; return o;`);
check('a person hears it within 10 tiles as one mark that follows the face, with the tiles heard, told once', e.marks === 1 && e.n >= 3 && e.near && e.at[2] === 1 && /,1$/.test(e.told) && e.save === e.n, e);
check('a Cave in on the line kills the Tunneler at the face and caves the shaft in', e.job === 'cave' && e.hit[0] && e.hit[1], e);
const f = run(`${FLAT} const o = {}, u = digger(); dig(u); const T = tun(), B = getE(T.b); step(20);
  for (let j = 56; j < 65; j++) for (let i = 36; i < 45; i++) S.owner[tIdx(i, j)] = 1;
  o.k = []; for (let j = 59; j <= 61; j++) for (let i = 37; i <= 39; i++) { const J = tfJob(1, 'cave', tIdx(i, j)); if (J.k) o.k.push([i, j]); }
  const g = addBot(1, 'grader', 42.5, 60.5); g.bat = 100; o.r = applyOrder(1, 'terraform', ['cave', [tIdx(39, 60)], 0]); o.done = step(120, () => B.dead); o.shut = [!tunOpen(T), !!T.cv, S.players[1].stats.tunCaved, S.players[1].stats.portalsShot];
  for (let j = 56; j < 65; j++) for (let i = 36; i < 45; i++) S.owner[tIdx(i, j)] = 0; return o;`);
check('a Grader\'s Cave in right beside an enemy exit, the far side too, brings the portal down and shuts the tunnel', f.k.length === 8 && f.r.placed === 1 && f.done && f.shut[0] && f.shut[1] && f.shut[2] === 1 && f.shut[3] === 1, f);
const g = run(`newGame({ shape: 0, seed: 11, size: 2, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', caves: true }); for (const P of S.players) P.aiT = 1e9;
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; }, L = getE(S.players[0].lander), o = {};
  Object.assign(L.stock, { fuel: 300, cement: 700, alloy: 400, chip: 80, fiber: 200, stone: 60 }); let u = null; addBot(0, 'tunneler', L.x + 1, L.y + 2); for (let k = 0; k < 8; k++) addBot(0, 'worker', L.x + 1, L.y + 2);
  const C = S.ug.c.filter((c) => !c.op && !c.deep).sort((p, q) => dist2(p.x, p.y, L.x, L.y) - dist2(q.x, q.y, L.x, L.y))[0]; C.kn[0] = 2; const mid = (C.y + S.ug.k) * S.W + C.x, link = () => { const r = applyOrder(0, 'hubLink', [tIdx(L.x + 3, L.y + 3), mid]); return r.why || r.id; };
  const mine = () => (S.tunnels || []).filter((T) => T.o === 0), cut = (d) => step(400, () => { const T = mine()[0]; u = T && T.u ? getE(T.u) : null; return !!u && T.d >= d && !!u.tnF; });
  let id = link(); o.id = id; if (typeof id !== 'number') return o; o.cut = cut(1); const T = mine()[0]; o.p = applyOrder(0, 'hubPause', [id, true]).why; const d0 = T.d; o.up = !u.tnF && !u.task; step(60); o.still = [T.d === d0, S.hubs.length, hubsOf(0)[0].text, !u.task]; const sv = serializeGame(); checkSave(JSON.parse(sv));
  o.foe = applyOrder(1, 'hubPause', [id, false]).why; o.r = applyOrder(0, 'hubPause', [id, false]).why; o.on = step(200, () => T.u && getE(T.u).tnF && T.acc > 0); // (it is a short dig: 3 tiles)
  u = getE(T.u); T.d = 2; wkSync(); o.off = applyOrder(0, 'hubOff', [id]).why; o.gone = [mine().length, S.hubs, !!u.task, mine().filter(tunOpen).length]; step(20); for (const T of mine()) tunCancel(0, T.id, 1);
  id = link(); o.id2 = id; o.cut2 = cut(1); o.c = applyOrder(0, 'tunCancel', [mine()[0].id]).why; step(20); o.gone2 = [mine().filter((T) => !T.op).length, S.hubs, !!u.task]; return o;`);
check('a rail link paused: its Tunneler comes up and nothing goes on; resumed, it digs on', typeof g.id === 'number' && g.cut && g.p === '' && g.up && g.still[0] && g.still[1] === 1 && g.still[2] === 'Paused' && g.still[3] && g.foe && g.r === '' && g.on, g);
check('called off half way, what is dug of its tunnel stays open', g.off === '' && g.gone[0] === 1 && g.gone[1] === null && !g.gone[2] && g.gone[3] === 1, g);
check('its shaft canceled, the link is off and does not dig again', typeof g.id2 === 'number' && g.cut2 && g.c === '' && g.gone2[0] === 0 && g.gone2[1] === null && !g.gone2[2], g);
console.log(fails ? `\n${fails} check(s) failed` : '\nAll tunnel cancel checks passed');
process.exit(fails ? 1 : 0);

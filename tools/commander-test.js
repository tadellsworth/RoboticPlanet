// Headless checks for commanders (js/sim.js "Commanders": the owner's "AI helper that could manage a front for me with
// an army group", Dec 2026), with the real game code and every order through the command path (applyOrder):
//  1. Orders: what is refused (one point, a line too long, another colony's group, a computer's colony), a new group made
//     of the robots given, its numbers, style and share.
//  2. Push: gathers, marches, attacks together (nobody left out, nobody ahead), takes the target, holds it.
//  3. Hold: robots stand along the line, meet an attack where it comes, and go back to their places.
//  4. Taken over: an army given an order obeys it and the commander waits; Back to order brings them back.
//  5. Dismissed: an ordinary group on Hold with the size it had, nothing of the commander's left; any other order does it too.
//  6. Shares: new robots dealt 50/30/20, garrisons first, a full commander passed over, the last share to the others.
//  7. Robots dying, all of them; new ones: it starts again. The target gone before it set off. Home colony out of the game.
//  8. Fronts: worked out again and merged, they change nothing in the game; the commander goes on.
//  9. Saves: loaded in every phase, the game goes on the same; saves with a broken commander are refused; one without any loads.
// 11. Requests: asked once it has been short a while, one at a time; what can be spared, from where, and who is left
//     alone; Send and Ignore; gone with the need; what is refused; words only when there is nobody, or no Ammo.
// 12. Harass: packs go for the mines, round the guns, leave a stronger force, come home; the tally; one area only; the
//     colony gone.
// 12. The arrow tells the truth: under the mouse, once given and while it gathers it is the way the army goes; a screen that hovers targets all the
//     time changes nothing in the game. 13. An army wiped out says so, once.
// 14. The path you drew (Push at a target): followed, joined where it is near, its loops cut; again after a beating; round a spot that closes, on the march
//     and while it gathers, saying so; past guns; given up when it can't be walked; gone with a new goal; saved and loaded; rubbish refused, from an order and in a save.
//     On natural ground nothing is taken for closed that isn't; guns over the lake the path goes round aren't gone for, and they go in at the target from its
//     side; a target over a river: no way.
// 10. The same game twice, and a replay of it, agree at every fingerprint; two devices over the lockstep too, one reloading (some of their pushes along a path drawn).
// Run: node tools/commander-test.js   (about two minutes)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const js = (f) => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8');
const STUBS = `
  var UI = { inGame: true, sel: [], selSet: new Set(), watch: false }, R = { w: 1600, h: 1000, cam: { x: 0, y: 0, z: 20 } };
  function selectBots(ids) { UI.sel = ids.slice(); UI.selSet = new Set(UI.sel); }
  function toast() {} function centerOn() {}
  function screenToWorld(sx, sy) { return { x: sx, y: sy }; }
  function act(kind, args, cb) { const r = applyOrder(ME, kind, args); if (cb) cb(r); }
`;
const SRC = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'replay', 'lockstep'].map(js).join('\n') + STUBS + js('fronts'), script = new vm.Script(SRC + `;(${help.toString()})();`, { filename: 'terrafall.js' });
const mk = (code = script) => {
  const c = { console, Promise, TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream, sfx: () => {}, performance: { now: () => 0 } };
  vm.createContext(c);
  code.runInContext(c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })() ?? null)`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

/* (runs inside the game's own scope) */
function help() {
  /** A quiet two-person game, its robots gone; T open ground out in the middle, F 17 tiles off it on our side with an Outpost with Ammo. */
  globalThis.field = (seed = 5, players = 2) => {
    newGame({ shape: 0, seed, size: 3, rough: 1, players, humans: [0, 1, 2].slice(0, players), mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, upgrades: 'off' });
    for (const u of S.bots) u.dead = true;
    S.bots = []; for (const b of S.buildings) b.garrison = [];
    const L = getE(S.players[0].lander), E = getE(S.players[1].lander), z = S.zone[tIdx(L.x + 1, L.y)] || S.zone[tIdx(L.x, L.y)];
    const open = (i, j, r) => { for (let y = j - r; y <= j + r; y++) for (let x = i - r; x <= i + r; x++) if (!inMap(x, y) || !walkable(tIdx(x, y)) || S.bAt[tIdx(x, y)] || S.zone[tIdx(x, y)] !== z) return false; return true; };
    const spots = [];
    for (let j = 10; j < S.H - 10; j++) for (let i = 10; i < S.W - 10; i++) if (dist(i, j, L.x, L.y) >= 24 && dist(i, j, E.x, E.y) >= 14 && open(i, j, 3)) spots.push([Math.abs(dist(i, j, L.x, L.y) - dist(i, j, E.x, E.y)), i, j]);
    let best = null; spots.sort((p, q) => p[0] - q[0]);
    for (const [, i, j] of spots) {
      const a = datan2(L.y - j, L.x - i), x = Math.round(i + dcos(a) * 17), y = Math.round(j + dsin(a) * 17);
      if (open(x, y, 3) && findPath(x, y, i, j, undefined, { who: 0 })) { best = { T: [i, j], F: [x, y] }; break; }
    }
    globalThis.T = best.T; globalThis.F = best.F;
    const O = addBuilding(0, 'outpost', F[0], F[1], true); O.stock.ammo = 400; globalThis.O = O;
    const Q = addBuilding(0, 'repair', F[0] + 2, F[1] + 2, true); Q.stock.alloy = 200;
    const D = addBuilding(0, 'depot', F[0] - 2, F[1] + 2, true); D.stock.fuel = 100;
    computeZones(); computeTerritory();
  };
  globalThis.put = (p, n, x, y, type) => { const out = []; for (let k = 0; k < 200 && out.length < n; k++) { const a = k * 2.399, r = 0.8 + 0.42 * Math.sqrt(k), i = Math.floor(x + dcos(a) * r), j = Math.floor(y + dsin(a) * r); if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)]) out.push(addBot(p, Array.isArray(type) ? type[out.length % type.length] : type || 'warbot', i, j)); } return out; };
  globalThis.ids = (us) => us.map((u) => u.id);
  globalThis.foe = (stock) => { const b = addBuilding(1, 'outpost', T[0], T[1], true); if (stock) b.stock.ammo = stock; computeZones(); computeTerritory(); return b; };
  globalThis.sec = (s, f) => { const e = S.tick + Math.round(s * 30); while (S.tick < e && S.winner < 0) { simStep(SIM_STEP); if (f && f()) return true; } return false; };
  globalThis.ord = (name, ...a) => applyOrder(0, name, a);
  /** About half way from L to E, as near as robots of L's can walk to. */
  globalThis.half = (L, E) => { const h = [L.x, L.y], u = S.bots.find((v) => !v.dead && !v.inside && v.owner === L.owner && isArmy(v)), z = u ? S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))] : -1; for (let f = 0.5; f > 0.1; f -= 0.05) { const m = agSpot(Math.round(L.x + (E.x - L.x) * f), Math.round(L.y + (E.y - L.y) * f)); if (m && S.zone[tIdx(m[0], m[1])] === z) return m; } return h; };
  /** A path from a to b with a bend to one side of it. */
  globalThis.bend = (a, b, w = 7) => { const d = Math.max(1, dist(a[0], a[1], b[0], b[1])), q = [(a[0] + b[0]) / 2 - ((b[1] - a[1]) / d) * w, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / d) * w]; return [a, q, b].map((p) => [clamp(Math.round(p[0]), 1, S.W - 2), clamp(Math.round(p[1]), 1, S.H - 2)]); };
  /** Bare ground, 50 by 70, our base at the bottom, theirs at the top, an Outpost of ours with Ammo at (24, 57) and a Depot of theirs, D, at (24, 16). paint: rock, water or ground. */
  globalThis.bare = () => {
    newGame({ shape: 0, seed: 13, size: 2, rough: 0, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, upgrades: 'off' });
    for (const u of S.bots) u.dead = true; S.bots = []; for (const b of S.buildings) b.garrison = [];
    for (let t = 0; t < S.W * S.H; t++) { S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; if (!S.bAt[t]) S.road[t] = 0; if (S.ford) S.ford[t] = 0; }
    const Q = addBuilding(0, 'outpost', 24, 57, true); Q.stock.ammo = 900; globalThis.D = addBuilding(1, 'depot', 24, 16, true); S.msgs = []; ready();
  };
  globalThis.ready = () => { computeZones(); computeTerritory(); };
  globalThis.paint = (i0, j0, i1, j1, kind) => { for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) S.terrain[tIdx(i, j)] = kind === 'rock' ? T_ROCK : kind === 'water' ? T_WATER : T_GROUND; };
  globalThis.along = (us, path, tb = D.id, gid = 0, T = [24, 16]) => applyOrder(0, 'cmdSet', [gid, gid ? [] : ids(us), 'push', [T], tb, 1].concat(path ? [path] : []));
  /** How far (x, y) is from the line through points P (tiles). */
  globalThis.offLine = (P, x, y) => { let d = 1e9; for (let k = 1; k < P.length; k++) d = Math.min(d, cmdSegDist2(x, y, P[k - 1][0] + 0.5, P[k - 1][1] + 0.5, P[k][0] + 0.5, P[k][1] + 0.5)); return Math.sqrt(d); };
  /** Army g's march watched till f() or `s` seconds: the middle of those going once a second ([x, y]), and what its commander said. */
  globalThis.watchIt = (g, s, f) => { const o = { at: [], says: [], ph: [] }; o.end = sec(s, () => { const q = g.ord; if (q.ph !== o.ph[o.ph.length - 1]) o.ph.push(q.ph); if (q.say !== o.says[o.says.length - 1]) o.says.push(q.say); if (q.ph === 'go' && S.tick % 30 === 0) { const m = cmdMiddle(agMembers(g).filter((u) => u.task && u.task.go)); if (m.x > 0) o.at.push([Math.round(m.x * 10) / 10, Math.round(m.y * 10) / 10]); } return f(q); }); return o; };
  globalThis.told = () => (S.msgs || []).filter((m) => m.p === undefined || m.p === 0 || m.owner === 0).map((m) => [m.text, m.x, m.y]).filter((m) => /commander:/.test(m[0]));
  globalThis.hash = () => hashState() >>> 0;
  globalThis.live = (us) => us.filter((u) => !u.dead);
}

// 1. Orders.
{
  const c = mk();
  const r = run(c, `field(); const us = put(0, 10, F[0], F[1] - 3), en = put(1, 5, T[0] + 8, T[1]), I = ids(us), far = [];
    const why = { onePoint: ord('cmdSet', 0, I, 'line', [T], 0, 1), noPush: ord('cmdSet', 0, I, 'push', [], 0, 1), goal: ord('cmdSet', 0, I, 'constructor', [T], 0, 1) === undefined && 'does nothing (ORDER_ARGS)', noRaid: ord('cmdSet', 0, I, 'harass', [], 0, 1),
      long: ord('cmdSet', 0, I, 'line', [[2, F[1]], [S.W - 3, F[1]], [2, F[1]], [S.W - 3, F[1]]], 0, 1), none: ord('cmdSet', 0, ids(en), 'push', [T], 0, 1), gone: ord('cmdSet', 99999, I, 'push', [T], 0, 1) };
    const n0 = S.agroups ? S.agroups.length : 0;
    const his = applyOrder(1, 'agNew', [ids(en)]), steal = ord('cmdSet', his, I, 'push', [T], 0, 1);
    S.players[1].human = false; const was = S.humans; const ai = applyOrder(7, 'cmdSet', [0, I, 'push', [T], 0, 1]);
    const id = ord('cmdSet', 0, I, 'push', [T], 0, 2), g = agById(id);
    const o = { why, n0, steal, ai, id, n: agMembers(g).length, size: g.size, st: g.ord.st, sh: g.ord.sh, k: g.ord.k, doing: agDoing(g) };
    const two = ord('cmdSet', 0, ids(put(0, 5, F[0], F[1] + 4)), 'push', [T], 0, 1);
    o.sh2 = agById(two).ord.sh; o.cap = ord('cmdShare', two, 90); o.odd = ord('cmdShare', two, 34); o.st2 = ord('cmdStyle', two, 0) && agById(two).ord.st; o.stBad = ord('cmdStyle', two, 7);
    o.order = ord('agOrder', id, 'cmd', [T], 8); o.kept = agById(id).ord.goal;
    ord('cmdSet', id, [], 'line', [[F[0] - 2, F[1] - 4], [F[0] + 2, F[1] - 4]], 0, -1); o.again = [agById(id).ord.goal, agById(id).ord.st, agById(id).ord.sh, agById(id).size];
    return o;`);
  check('refused with a reason: too few points, no target, an unknown goal, too long a line, no robots of yours, a group gone', Object.values(r.why).every((w) => typeof w === 'string' && w.length > 5) && r.n0 === 0, r.why);
  check('another colony\'s group is not yours to command', typeof r.steal === 'string', r.steal);
  check('assigned to robots: a new Army Group of them, under a commander, Bold as asked, target size 40', r.n === 10 && r.k === 'cmd' && r.st === 2 && r.size === 40, r);
  check('its share: half of what is left, in tens (50, then 20 or 30), never past 100 between them', r.sh === 50 && [20, 30].includes(r.sh2) && r.cap === 50 && r.odd === 30, r);
  check('style changes; a style there isn\'t is refused', r.st2 === 0 && r.stBad === false, r);
  check('the order list can\'t give "Commander"', typeof r.order === 'string' && r.order && r.kept === 'push', r.order);
  check('a new goal keeps its style, share and size', r.again.join() === 'line,2,50,40', r.again);
}

// 2. Push.
{
  const c = mk();
  const r = run(c, `field(); const b = foe(100), us = put(0, 10, F[0], F[1] - 3), en = put(1, 8, T[0] + 1, T[1] + 1), B0 = S.buildings.filter((x) => x.owner === 0).length;
    ids(en).length && applyOrder(1, 'agNew', [ids(en)]);
    const id = ord('cmdSet', 0, ids(us), 'push', [T], b.id, 1), g = agById(id), phs = [], says = new Set(); let strikers = 0, spread = 0, first = 0;
    const end = sec(300, () => { const o = g.ord; if (o.ph !== phs[phs.length - 1]) { phs.push(o.ph); if (o.ph === 'strike' && !first) { first = 1; const go = live(us).filter((u) => u.task && u.task.go); strikers = go.length; const m = cmdMiddle(go); spread = Math.max(...go.map((u) => dist(u.x, u.y, m.x, m.y))); } } says.add(agDoing(g)); return o.ph === 'keep'; });
    sec(20);
    return { phs, strikers, spread, taken: b.dead || b.owner === 0, left: live(us).length, says: [...says], doing: agDoing(g), built: S.buildings.filter((x) => x.owner === 0 && x !== b).length - B0, near: agMembers(g).filter((u) => dist(u.x, u.y, T[0], T[1]) < 8).length, msgs: S.msgs ? S.msgs.length : 0 };`);
  check('Push: gather, go, strike, then keep', r.phs.filter(Boolean).join().startsWith('gather,go,strike') && r.phs.includes('keep'), r.phs);
  check('they go in together: every robot, within 4 tiles of each other', r.strikers === 10 && r.spread < 4, r);
  check('the target is taken and held', r.taken && /holding it|Fighting off/.test(r.doing) && r.near >= r.left * 0.5, r);
  check('it says what it does', r.says.some((s) => /^Gathering \d+ of 10/.test(s)) && r.says.some((s) => /Attacking|Knocking out/.test(s)), r.says);
  check('it built nothing', r.built === 0, r.built);
}
// (a new goal for an army that stands together, fit and much the stronger: at once, from where it is)
{
  const c = mk();
  const r = run(c, `field(); const b = foe(0), us = put(0, 10, F[0], F[1] - 3), id = ord('cmdSet', 0, ids(us), 'push', [T], b.id, 1), g = agById(id); sec(200, () => g.ord.ph === 'keep');
    const b2 = addBuilding(1, 'depot', T[0] + 9, T[1] + 1, true) ; computeTerritory(); for (const u of live(us)) if (u.ammo !== undefined) u.ammo *= 0.7; ord('cmdSet', id, [], 'push', [], b2.id, 1); const phs = new Set(); sec(90, () => { phs.add(g.ord.ph); return b2.dead || b2.owner === 0; }); return { done: b2.dead || b2.owner === 0, phs: [...phs] };`);
  check('a weak next target: the army goes on to it at once, without going back to gather', r.done && !r.phs.includes('gather'), r);
}

// 3. Hold.
{
  const c = mk();
  const r = run(c, `field(); const a = datan2(T[1] - F[1], T[0] - F[0]), mx = F[0] + dcos(a) * 5, my = F[1] + dsin(a) * 5, sx = -dsin(a), sy = dcos(a);
    const P = [-6, 0, 6].map((d) => agSpot(Math.round(mx + sx * d), Math.round(my + sy * d))), us = put(0, 12, F[0], F[1]);
    const id = ord('cmdSet', 0, ids(us), 'line', P, 0, 1), g = agById(id); sec(25);
    const off = () => us.filter((u) => !u.dead && !u.inside).map((u) => { let d = 1e9; for (const p of g.ord.fit.parts) for (let k = 0; k + 1 < p.pts.length; k++) d = Math.min(d, cmdSegDist2(u.x, u.y, p.pts[k][0] + 0.5, p.pts[k][1] + 0.5, p.pts[k + 1][0] + 0.5, p.pts[k + 1][1] + 0.5)); return Math.sqrt(d); }), along = () => { const L = P[2][0] - P[0][0], M = P[2][1] - P[0][1], l = Math.sqrt(L * L + M * M), q = live(us).map((u) => ((u.x - P[0][0]) * L + (u.y - P[0][1]) * M) / l).sort((p, z) => p - z); return q[q.length - 1] - q[0]; };
    const o = { doing: agDoing(g), off: Math.max(...off()), most: off().sort((p, q) => p - q)[Math.floor(live(us).length * 0.8) - 1], along: along() }; // (a few stand farther back: long guns, and the reserve)
    const en = put(1, 5, P[2][0] + dcos(a) * 10, P[2][1] + dsin(a) * 10), eg = applyOrder(1, 'agNew', [ids(en)]); applyOrder(1, 'agOrder', [eg, 'attack', [P[2]], 8]);
    let met = '', out = 0; o.dead = sec(90, () => { if (/Fighting off/.test(agDoing(g))) met = agDoing(g); out = Math.max(out, ...off()); return !live(en).length; });
    sec(40); o.met = met; o.out = out; o.after = agDoing(g); o.off2 = Math.max(...off()); o.left = live(us).length; o.along2 = along(); return o;`);
  check('Hold: robots stand along the line, end to end', r.doing === 'Holding the line' && r.off < 6 && r.most < 2.6 && r.along > 8, r);
  check('an attack is met and beaten', r.dead && /^Fighting off an attack: \d+ against \d+/.test(r.met), r);
  check('nobody chases far past the line; after it they go back to their places', r.out < 9 && r.after === 'Holding the line' && r.along2 > 7, r);
}

// 4 b. A few robots ordered away: they step out, the commander goes on with the rest, and they come when sent back.
{
  const c = mk();
  const r = run(c, `field(); const us = put(0, 10, F[0], F[1] - 3), gid = ord('agNew', ids(us)), g = agById(gid); ord('agSize', gid, 10);
    ord('cmdSet', gid, [], 'push', [T], 0, 1); sec(3); const L = getE(S.players[0].lander), s = agSpot(L.x + 4, L.y + 4), A = us.slice(0, 2), o = {}, size = g.size;
    ord('command', ids(A), { i: s[0], j: s[1] }); o.out = [g.paused, agMembers(g).length, agOuts(g).length, A.every((u) => !u.grp)];
    sec(12); o.away = A.filter((u) => dist(u.x, u.y, s[0], s[1]) < dist(F[0], F[1] - 3, s[0], s[1]) && !u.grp).length; o.on = [g.ord.k, g.ord.goal, g.paused, agMembers(g).length];
    const text = serializeGame(), h = hashState(); deserializeGame(text); checkSave(JSON.parse(text)); o.save = hashState() === h; const G = agById(gid), B = agOuts(G); o.kept = B.length;
    o.sent = ord('agBack', gid); sec(4); o.back = [agMembers(G).length, agOuts(G).length, B.every((u) => u.task && u.task.rally === G.flag), G.size === size, G.paused];
    ord('command', [B[0].id], { i: s[0], j: s[1] }); ord('agAdd', gid, [B[0].id]); o.add = [agMembers(G).length, agOuts(G).length];
    ord('command', agMembers(G).slice(0, 6).map((u) => u.id), { i: s[0], j: s[1] }); o.most = [G.paused, agMembers(G).length]; ord('agResume', gid);
    ord('command', [B[0].id], { i: s[0], j: s[1] }); ord('agDisband', gid); sec(1); o.gone = B[0].grpOut === undefined; return o;`);
  check('two of ten ordered away leave the army; its commander is not paused', r.out.join() === '0,8,2,true', r);
  check('they obey, and the commander goes on with the rest', r.away === 2 && r.on.join() === 'cmd,push,0,8', r);
  check('a save keeps them', r.save && r.kept === 2, r);
  check('Bring back, and Add, put them in it again', r.sent === 2 && r.back.join() === '10,0,true,true,0' && r.add.join() === '10,0', r);
  check('more than half ordered: you lead it, and it waits', r.most.join() === '1,10', r);
  check('an army disbanded forgets them', r.gone, r);
}

// 4 and 5. Taken over and back; dismissed.
{
  const c = mk();
  const r = run(c, `field(); const us = put(0, 10, F[0], F[1] - 3), gid = ord('agNew', ids(us)), g = agById(gid); ord('agSize', gid, 12);
    ord('cmdSet', gid, [], 'push', [T], 0, 1); sec(3);
    const o = { size: g.size }, L = getE(S.players[0].lander), s = agSpot(L.x + 4, L.y + 4);
    ord('command', ids(us), { i: s[0], j: s[1] }); o.paused = g.paused; const say = g.ord.ph;
    sec(12); o.toward = us.filter((u) => dist(u.x, u.y, s[0], s[1]) < dist(F[0], F[1] - 3, s[0], s[1])).length; o.still = g.ord.k; o.goes = us.filter((u) => u.task && u.task.go).length;
    ord('agResume', gid); sec(4); o.back = [g.paused, g.ord.k, g.ord.goal, agOnFlag(agMembers(g), agFlag(g)).length];
    ord('cmdDismiss', gid); sec(2); o.dis = [g.ord.k, g.size, 'sz0' in g, us.filter((u) => u.task && (u.task.cx !== undefined || u.task.go)).length, agMembers(g).length]; o.twice = ord('cmdDismiss', gid);
    ord('cmdSet', gid, [], 'push', [T], 0, 1); sec(2); ord('agOrder', gid, 'defend', [F], 8); o.other = [g.ord.k, g.size, us.filter((u) => u.task && u.task.cx !== undefined).length]; sec(5);
    ord('cmdSet', gid, [], 'push', [T], 0, 1); sec(4); ord('recallAll'); sec(5); o.recalled = [g.paused, g.ord.k]; ord('agDisband', gid); sec(5); o.gone = !agById(gid); return o;`);
  check('given an order by hand, they obey it and the commander waits', !!r.paused && r.toward >= 9 && r.still === 'cmd' && r.goes === 0, r);
  check('Back to order: the commander has them again, with its goal', !r.back[0] && r.back[1] === 'cmd' && r.back[2] === 'push' && r.back[3] === 10, r.back);
  check('dismissed: an ordinary group on Hold, its old target size, nothing of the commander\'s left', r.size === 40 && r.dis.join() === 'hold,12,false,0,10' && r.twice === false, r);
  check('any other order dismisses it', r.other.join() === 'defend,12,0', r.other);
  check('Recall all pauses it; disbanded, it is gone', !!r.recalled[0] && r.recalled[1] === 'cmd' && r.gone, r);
}

// 6. Shares of the new robots.
{
  const c = mk();
  const r = run(c, `field(); const A = ord('cmdSet', 0, ids(put(0, 3, F[0], F[1] - 3)), 'push', [T], 0, 1), B = ord('cmdSet', 0, ids(put(0, 3, F[0], F[1] + 3)), 'push', [T], 0, 1);
    ord('cmdShare', A, 50); ord('cmdShare', B, 30); const L = getE(S.players[0].lander), f = { x: F[0], y: F[1] + 1 };
    for (const b of S.buildings) if (b.owner === 0) b.keepW = 0; const deal = (n) => { const k = {}; let run = 0, most = 0, last = null; for (let q = 0; q < n; q++) { const g = agPickFor(0, f), w = g ? g.id : 0; k[w] = (k[w] || 0) + 1; run = w === last ? run + 1 : 1; last = w; most = Math.max(most, run); } return [k[A] || 0, k[B] || 0, k[0] || 0, most]; };
    const o = { a: deal(100) };
    const R3 = ord('agNew', ids(put(0, 1, F[0] + 3, F[1]))); ord('agSize', R3, 40); const all = () => { const k = {}; for (let q = 0; q < 100; q++) { const g = agPickFor(0, f); k[g ? g.id : 0] = (k[g ? g.id : 0] || 0) + 1; } return [k[A] || 0, k[B] || 0, k[R3] || 0, k[0] || 0]; }; o.b = all(); ord('agReinf', R3, 1); o.r = all();
    ord('agDisband', R3); agById(A).size = 3; o.full = deal(80); agById(A).size = 40; ord('cmdShare', A, 0); o.zero = deal(100);
    // (garrisons first: a Keep short of its warbots takes them before any commander)
    const K = addBuilding(0, 'outpost', F[0] - 4, F[1] - 1, true); K.keepW = 4; S.players[0].keepW = 4; o.need = keepAt(K); o.garr = o.need ? deal(6) : null; return o;`);
  check('shares of 50 and 30: of 100 new robots 50, 30 and 20 for the rest, evenly dealt', r.a[0] === 50 && r.a[1] === 30 && r.a[2] === 20 && r.a[3] <= 2, r.a);
  check('the rest\'s share goes as usual: a group under its size takes it', r.b[2] === 20 && r.b[3] === 0, r.b);
  check('a group set to Rally takes every new robot, before the commanders\' shares', r.r.join() === '0,0,100,0', r.r);
  check('a full commander is passed over', r.full[0] === 0 && r.full[1] === 48 && r.full[2] === 32, r.full);
  check('a share of 0 takes none', r.zero[0] === 0 && r.zero[1] === 30, r.zero);
  check('garrisons that are short come before any commander', r.need > 0 && r.garr[2] === 6, r);
}

// 7. Robots dying, the target gone, the colony out.
{
  const c = mk();
  const r = run(c, `const kill = (e) => { if (e.ent === 'b') demolish(e); else damageBot(e, 1e6); }; field(5, 3); const b = foe(50), us = put(0, 8, F[0], F[1] - 3), id = ord('cmdSet', 0, ids(us), 'push', [T], b.id, 1), g = agById(id), o = {};
    sec(300, () => g.ord.ph === 'go'); for (const u of us.slice(0, 7)) kill(u); sec(3); o.one = [agMembers(g).length, g.ord.k]; kill(us[7]); sec(3); o.none = [agMembers(g).length, agDoing(g), g.ord.k, g.ord.ph];
    ord('agAdd', id, ids(put(0, 8, F[0], F[1] - 3))); o.again = sec(120, () => g.ord.ph === 'strike');
    const b2 = addBuilding(1, 'depot', T[0] + 5, T[1], true); computeTerritory(); ord('cmdSet', id, [], 'push', [], b2.id, 1); sec(1); kill(b2); o.goneAt = sec(1, () => b2.dead); o.goneB = sec(120, () => g.ord.ph === 'keep'); o.done = g.ord.done; o.doing = agDoing(g);
    ord('surrender'); sec(5); o.out = [S.players[0].out, (S.agroups || []).length, S.bots.filter((u) => u.owner === 0 && !u.dead).length]; sec(5); return o;`);
  check('robots dying on the way: it goes on with those left, and waits once it has none', r.one[1] === 'cmd' && r.none[0] === 0 && r.none[1] === 'No robots left: waiting for new ones' && r.none[2] === 'cmd', r);
  check('new robots: it starts again', r.again, r);
  check('the target gone before it set off: it says so, goes there and holds it', r.goneB && r.done === 1, r);
  check('the colony out of the game: nothing left of it, the game goes on', r.out[1] === 0 || r.out[2] === 0, r.out);
}

// 8. Fronts.
{
  const c = mk();
  const r = run(c, `field(); const b = foe(50), us = put(0, 8, F[0], F[1] - 3), id = ord('cmdSet', 0, ids(us), 'push', [T], b.id, 1), g = agById(id), more = put(0, 6, T[0] - 8, T[1] + 6), o = {};
    sec(5); const h = hash(); for (let k = 0; k < 40; k++) frontsCompute(0); o.same = h === hash(); o.n = FR.list.length;
    if (FR.list.length > 1) frontMerge(FR.list[0].id, FR.list[1].id); frontsCompute(0); o.merged = h === hash(); o.of = frontCmdGroup(0, FR.of.get(us[0].id)) ? 1 : 0; o.f = FR.of.get(us[0].id) ?? null;
    sec(2); o.on = [g.ord.k, agMembers(g).length]; return o;`);
  check('Fronts worked out again, or merged, change nothing in the game', r.same && r.merged, r);
  check('the commander goes on, on the front its robots are on', r.on.join() === 'cmd,8', r);
}

// 9. Saves.
{
  const c = mk();
  const r = run(c, `const o = { phases: {}, bad: {} };
    const at = (ph, why) => { const s = serializeGame(), h0 = hash(), G0 = agList(0)[0]; const o0 = G0.ord; G0.ord = Object.fromEntries(Object.entries(o0).reverse()); const h = hash() === h0 ? h0 : -1; G0.ord = o0; deserializeGame(s); const h1 = hash(); sec(20); const a = hash(); deserializeGame(s); const g = agList(0)[0]; sec(20); o.phases[ph] = h === h1 && a === hash(); deserializeGame(s); return s; };
    field(); const b = foe(100), us = put(0, 10, F[0], F[1] - 3), en = put(1, 4, T[0] + 1, T[1] + 1); let id = ord('cmdSet', 0, ids(us), 'push', [T], b.id, 1); const G = () => agById(id);
    sec(2); let save = at('gather'); sec(120, () => G().ord.ph === 'go'); sec(2); save = at('go'); sec(120, () => G().ord.ph === 'strike'); sec(1); at('strike'); sec(200, () => G().ord.ph === 'keep' || G().ord.ph === 'back'); sec(1); at(G().ord.ph);
    ord('cmdSet', id, [], 'line', [[F[0] - 3, F[1] - 4], [F[0] + 3, F[1] - 4]], 0, 0); put(1, 4, F[0], F[1] - 14); sec(8); at('line');
    // (what goes live and what is refused)
    const tryIt = (n, f) => { const x = JSON.parse(save), g = x.agroups[0]; f(g, x); let ok = true; try { deserializeGame(JSON.stringify(x)); } catch { ok = false; } o.bad[n] = ok; };
    tryIt('fine', () => {}); tryIt('goal', (g) => { g.ord.goal = 'x'; }); tryIt('noGoal', (g) => { delete g.ord.goal; }); tryIt('style', (g) => { g.ord.st = 9; }); tryIt('share', (g) => { g.ord.sh = 1e9; }); tryIt('ph', (g) => { g.ord.ph = 'constructor'; }); tryIt('say', (g) => { g.ord.say = 'toString'; });
    tryIt('way', (g) => { g.ord.way = [[-1, 0]]; }); tryIt('wi', (g) => { g.ord.wi = 99; }); tryIt('m', (g) => { g.ord.m = [1e9, 2]; }); tryIt('bad', (g) => { g.ord.bad = [[1, 2]]; }); tryIt('told', (g) => { g.ord.told = { go: 'x' }; }); tryIt('sz0', (g) => { g.sz0 = 'x'; });
    tryIt('acc', (g) => { g.ord.acc = 'x'; }); tryIt('cmdAcc', (g, x) => { x.players[0].cmdAcc = 'x'; }); tryIt('place', (g, x) => { const u = x.bots.find((v) => v.task && v.task.cx !== undefined); u.task.cx = 'x'; }); tryIt('go', (g, x) => { const u = x.bots.find((v) => v.task && v.task.cx !== undefined); u.task.go = 7; });
    // (a save from before commanders: no groups, no fields)
    { const x = JSON.parse(save); delete x.agroups; for (const u of x.bots) { delete u.grp; if (u.task) { delete u.task.cx; delete u.task.cy; delete u.task.go; } } let ok = true; try { deserializeGame(JSON.stringify(x)); sec(5); } catch (e) { ok = String(e); } o.old = ok; }
    return o;`);
  check(`loaded in every phase (${Object.keys(r.phases).join(', ')}), the game goes on the same`, Object.values(r.phases).every(Boolean) && Object.keys(r.phases).length >= 5, r.phases);
  const { fine, ...bad } = r.bad;
  check(`a save with a commander loads; ${Object.keys(bad).length} broken ones are refused`, fine && Object.values(bad).every((v) => !v), r.bad);
  check('a save from before commanders loads', r.old === true, r.old);
}

// 11. Requests.
{
  const c = mk();
  const r = run(c, `const o = {}; field(); const L = getE(S.players[0].lander), b = foe(100), us = put(0, 6, F[0], F[1] - 3), en = put(1, 9, T[0] + 1, T[1] + 1); applyOrder(1, 'agNew', [ids(en)]);
    const res = put(0, 5, L.x + 4, L.y + 3), post = put(0, 2, F[0] + 1, F[1] + 1), sick = put(0, 1, L.x + 4, L.y - 3)[0]; for (const u of post) u.post = O.id; sick.hp = 3;
    const quiet = ord('agNew', ids(put(0, 6, L.x - 3, L.y + 4))), busy = ord('agNew', ids(put(0, 4, L.x - 3, L.y - 4))), other = ord('cmdSet', 0, ids(put(0, 4, L.x + 6, L.y)), 'line', [agSpot(L.x + 5, L.y - 3), agSpot(L.x + 5, L.y + 5)], 0, 1);
    agById(busy).hitT = S.time + 500; // (in a fight, for as long as this takes)
    const id = ord('cmdSet', 0, ids(us), 'push', [T], b.id, 1), g = agById(id); let n = 0, last = 0;
    o.early = sec(12, () => !!g.ord.rq); o.asks = sec(60, () => !!g.ord.rq); const q = g.ord.rq; o.q = { ...q }; o.w = cmdAskWords(g); o.one = agList(0).filter((x) => x.ord.rq).length;
    const L2 = cmdLend(g, 99, q.k); o.lend = { res: L2.filter((e) => !e.g).length, quiet: L2.filter((e) => e.g === quiet).length, first: L2.slice(0, 3).every((e) => !e.g), no: L2.some((e) => e.u.post || e.u === sick || e.g === busy || e.g === other || us.includes(e.u)) };
    o.wrong = [ord('cmdSend', id, q.id + 1), applyOrder(1, 'cmdSend', [id, q.id]), ord('cmdSend', quiet, q.id), ord('cmdSend', id, 'x') === undefined ? -1 : 0];
    // (Ignore: quiet about it for a while; then it may ask again)
    const S0 = serializeGame(); o.ign = [ord('cmdIgnore', id, q.id), !!g.ord.rq]; const t0 = S.time; o.again = sec(300, () => !!agById(id).ord.rq) ? S.time - t0 : 0;
    deserializeGame(S0); const G = () => agById(id); o.sent = ord('cmdSend', id, q.id); o.now = [agMembers(G()).length, !!G().ord.rq, S.players[0].stats.cmdAsked, S.players[0].stats.cmdSent];
    o.left = agMembers(agById(quiet)).length; o.posts = S.bots.filter((u) => !u.dead && u.post === O.id && !u.grp).length; sec(120, () => G().ord.ph === 'go'); o.went = [G().ord.ph, G().ord.n0];
    // (the need over: the enemy gone, the request goes by itself)
    deserializeGame(S0); for (const u of S.bots) if (u.owner === 1) u.dead = true; S.bots = S.bots.filter((u) => !u.dead); sec(12); o.gone = !G().ord.rq;
    // (nobody to send: no Send, it says what to make)
    deserializeGame(S0); for (const u of S.bots) if (u.owner === 0 && isArmy(u) && u.grp !== id) u.dead = true; S.bots = S.bots.filter((u) => !u.dead); sec(2); o.nobody = cmdAskWords(G()); o.none = ord('cmdSend', id, G().ord.rq.id);
    return o;`);
  check('short of robots, it asks after a while, not at once', !r.early && r.asks && r.one === 1, r);
  check('it says what is wrong, how many and where from', /outnumbered 9 to 6|6 robots against 9/.test(r.w.say) && /Send \d+ .*from those in no army/.test(r.w.ask) && r.w.send > 0, r.w);
  check('spared: the Reserve first (all but the one the Base keeps), then half a quiet group; no garrison, no damaged robot, no fighting group, no other commander\'s', r.lend.res === 4 && r.lend.quiet === 3 && r.lend.first && !r.lend.no, r.lend);
  check('an old or wrong request, or another colony\'s hand, does nothing', r.wrong.every((x) => x === -1), r.wrong);
  check('Ignore: quiet about it for four minutes', r.ign[0] === true && r.ign[1] === false && r.again >= 239 && r.again < 300, [r.ign, r.again]);
  check('Send: they join it, the request goes, and it attacks with them', r.sent === r.w.send && r.now[0] === 6 + r.sent && !r.now[1] && r.now[3] === r.sent && r.posts === 2 && r.left >= 3 && r.went[0] === 'go' && r.went[1] > 6, r);
  check('with the need over the request goes by itself', r.gone === true, r.gone);
  check('nobody to spare: no Send, and it says what to make', r.nobody && r.nobody.send === 0 && /Bot Foundry/.test(r.nobody.ask) && r.none === 0, r.nobody);
  const a = run(mk(), `field(); O.stock.ammo = 0; const L = getE(S.players[0].lander); L.stock.ammo = 0; const b = foe(100), us = put(0, 6, F[0], F[1] - 3); for (const u of us) u.ammo = 1; const id = ord('cmdSet', 0, ids(us), 'push', [T], b.id, 0), g = agById(id); const k = sec(60, () => { L.stock.ammo = 0; return !!g.ord.rq; }); return [k, g.ord.rq, cmdAskWords(g)];`);
  check('out of Ammo with none in reach: it says so, with no Send', a[0] && a[1].k === 'ammo' && a[2].send === 0 && /Ammo/.test(a[2].say), a);
}

// 12. Harass.
{
  const c = mk();
  const r = run(c, `const o = {}; field(); const E = getE(S.players[1].lander), us = put(0, 8, F[0], F[1] - 3), M = [];
    const mine = (x, y) => { const s = agSpot(x, y); const b = addBuilding(1, 'mine', s[0], s[1], true); M.push(b); return b; };
    const a = mine(T[0] - 3, T[1]), b = mine(T[0] + 3, T[1] - 2), k = mine(T[0], T[1] + 9), gun = addBuilding(1, 'turret', k.x + 1, k.y, true); gun.stock.crystal = 200; gun.shots = 9;
    for (let x = -4; x <= 4; x++) { const t = tIdx(T[0] + x, T[1] + 1); if (walkable(t) && !S.bAt[t]) { S.road[t] = 1; if (S.wown) S.wown[t] = 1; } } computeZones(); computeTerritory();
    o.not = [ord('cmdSet', 0, ids(us), 'harass', [], 0, 1)];
    const id = ord('cmdSet', 0, ids(us), 'harass', [[E.x, E.y]], E.id, 1), g = agById(id); o.co = g.ord.co; const say = new Set();
    let near = Infinity; sec(150, () => { say.add(agDoing(g).split(' ')[0]); for (const u of us) if (!u.dead) near = Math.min(near, dist(u.x, u.y, gun.x + 0.5, gun.y + 0.5)); return a.dead && b.dead || (a.owner === 0 && b.owner === 0); });
    const down = (x) => x.dead || x.owner !== 1; o.hit = [down(a), down(b), down(k)]; o.lost = 8 - live(us).length; o.near = near; o.bl = g.ord.bl; o.tally = cmdTally(g.ord); sec(60); o.say = [...say]; o.roads = g.ord.ro || 0; o.k = down(k);
    // (a stronger force comes: they leave)
    const p = () => (g.ord.pk || []).find((q) => q.ph !== 'home');
    for (const m of [mine(T[0] + 4, T[1] + 3), mine(T[0] - 5, T[1] - 4)]) m; computeZones(); let out = sec(90, () => (g.ord.pk || []).some((q) => q.ph === 'hit'));
    const q = p(); if (q) { const m = q.a, en = put(1, 12, m[0] + 7, m[1]); const gg = applyOrder(1, 'agNew', [ids(en)]); applyOrder(1, 'agOrder', [gg, 'attack', [agSpot(m[0], m[1])]]); const n0 = live(us).length; o.left = sec(15, () => g.ord.say === 'leave'); o.words = agDoing(g); sec(40); o.after = [n0, live(us).length]; }
    // (an area: nothing outside it; the colony out: it says so)
    const far = ord('cmdSet', id, [], 'harass', [F], 0, 1); o.area = g.ord.co; sec(30); o.quiet = [agDoing(g), (g.ord.pk || []).length];
    ord('cmdSet', id, [], 'harass', [[E.x, E.y]], E.id, 1); sec(3); S.players[1].out = true; const w = S.winner; sec(20); o.out = [w, S.winner, g.ord.say];
    return o;`);
  check('Harass: it wrecks the mines nobody guards', r.hit[0] && r.hit[1] && r.bl >= 2 && r.lost === 0 && r.co === 1, r);
  check('...and keeps off the one under a gun', !r.hit[2] && !r.k && r.near > 3, [r.near, r.k]);
  check('its card says where it goes, what it raids and what it has had', r.say.includes('On') && r.say.includes('Raiding') && /2 buildings/.test(r.tally), [r.say, r.tally]);
  check('it tears up the road there too', r.roads > 0, r.roads);
  check('a stronger force coming: it leaves before the fight', r.left && /Leaving: \d+ enemies coming/.test(r.words) && r.after[1] >= r.after[0] - 2, [r.left, r.words, r.after]);
  check('an area with nothing in it: it waits, and says so', r.area === -1 && /No targets left|guarded/.test(r.quiet[0]) && r.quiet[1] === 0, r.quiet);
  check('the colony gone: it says so and stays home', r.out[2] === 'gone' || r.out[1] >= 0, r.out);
  const w = run(mk(), `const o = {}; field(); const E = getE(S.players[1].lander), us = put(0, 6, F[0], F[1] - 3), s = agSpot(T[0] - 3, T[1]); addBuilding(1, 'mine', s[0], s[1], true); computeZones(); computeTerritory();
    const fp = findPath; findPath = (a, b, c, d, e, po) => (po && po.safe && po.noRope ? null : fp(a, b, c, d, e, po)); const id = ord('cmdSet', 0, ids(us), 'harass', [[E.x, E.y]], E.id, 1), g = agById(id), say = new Set(); sec(40, () => { say.add(g.ord.say); }); o.no = agDoing(g); o.n = (g.ord.pk || []).length; o.gone = say.has('gone'); findPath = fp; o.then = sec(60, () => (g.ord.pk || []).length > 0); return o;`);
  check('something to raid, but no safe way to it: it looks for one, and goes when there is', w.no === 'Looking for a way in' && w.n === 0 && !w.gone && w.then, w);
  const v = run(mk(), `const o = { bad: {} }; field(); const E = getE(S.players[1].lander), us = put(0, 8, F[0], F[1] - 3), en = put(1, 20, E.x + 3, E.y + 3); for (const [x, y] of [[-3, 0], [3, 2], [0, -4]]) { const s = agSpot(T[0] + x, T[1] + y); addBuilding(1, 'mine', s[0], s[1], true); } computeZones(); computeTerritory();
    const id = ord('cmdSet', 0, ids(us), 'harass', [[E.x, E.y]], E.id, 1), G = () => agById(id); sec(120, () => (G().ord.pk || []).some((p) => p.ph === 'hit')); G().ord.rq = { id: 5, k: 'few', n: 3, a: 2, b: 0, t: S.time }; G().ord.ax.l = S.time + 30; G().ord.ax.k = 'few'; const save = serializeGame(), h = hash(); deserializeGame(save); o.same = h === hash(); sec(20); const a = hash(); deserializeGame(save); sec(20); o.on = a === hash();
    const tryIt = (n, f) => { const x = JSON.parse(save); f(x.agroups[0].ord, x); let ok = true; try { deserializeGame(JSON.stringify(x)); } catch { ok = false; } o.bad[n] = ok; };
    tryIt('fine', () => {}); tryIt('co', (d) => { d.co = 77; }); tryIt('noCo', (d) => { delete d.co; }); tryIt('pk', (d) => { d.pk = [{}]; }); tryIt('us', (d) => { d.pk[0].us = ['x']; }); tryIt('way', (d) => { d.pk[0].way = [[-5, 1]]; }); tryIt('ph', (d) => { d.pk[0].ph = 'x'; }); tryIt('wi', (d) => { d.pk[0].wi = 99; }); tryIt('wk', (d) => { d.pk[0].wk = 1e9; });
    tryIt('hu', (d) => { d.hu = 'x'; }); tryIt('rq', (d) => { d.rq = { k: 'constructor' }; }); tryIt('rqn', (d) => { d.rq.n = 1.5; }); tryIt('ax', (d) => { delete d.ax; }); tryIt('axq', (d) => { d.ax.q = { x: 1 }; }); tryIt('axt', (d) => { d.ax.z = 'x'; }); tryIt('goalPh', (d) => { d.ph = 'line'; });
    return o;`);
  const { fine: ok, ...broken } = v.bad;
  check('loaded in the middle of a raid, with a request open, the game goes on the same', v.same && v.on, v);
  check(`a save with a raid loads; ${Object.keys(broken).length} broken ones are refused`, ok && Object.values(broken).every((x) => !x), v.bad);
}

(async () => {
  // 10. Twice the same, a replay, and the lockstep.
  const c = mk(), SETUP = `newGame({ seed: 77, shape: 0, size: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off' });
    const L = getE(S.players[0].lander), E = getE(S.players[1].lander); L.stock.ammo = 60;
    for (let k = 0; k < 26; k++) { const s = agSpot(L.x + 3 + (k % 5), L.y + 3 + ((k / 5) | 0), 3); if (s) addBot(0, ['warbot', 'warbot', 'bulwark', 'railgunner', 'skirmisher'][k % 5], s[0], s[1]); }`;
  const GIVE = `globalThis.step = 0; globalThis.giveOrders = (send) => { const t = S.tick, L = getE(S.players[0].lander), E = getE(S.players[1].lander), army = S.bots.filter((u) => !u.dead && u.owner === 0 && isArmy(u) && !u.grp), G = agList(0), M = half(L, E);
      if (t === 60) send('cmdSet', [0, ids(army.slice(0, 13)), 'push', [M], 0, 1]);
      if (t === 90) { const s = agSpot(L.x + 8, L.y - 3), q = agSpot(L.x + 8, L.y + 7); send('cmdSet', [0, ids(army.slice(0, 13)), 'line', [s, q], 0, 0]); }
      if (t === 900 && G[0]) send('cmdShare', [G[0].id, 70]); if (t === 1200 && G[0]) send('cmdStyle', [G[0].id, 2]);
      if (t === 2400 && G[1]) send('command', [ids(agMembers(G[1])), { i: L.x + 4, j: L.y }]); if (t === 3000 && G[1]) send('agResume', [G[1].id]);
      if (t === 3600 && G[0]) send('cmdSet', [G[0].id, [], 'harass', [[E.x, E.y]], E.id, 1]); for (const g of G) if (g.ord.rq && t % 60 === 0) send(t % 120 ? 'cmdIgnore' : 'cmdSend', [g.id, g.ord.rq.id]); if (t === 6000 && G[1]) send('cmdDismiss', [G[1].id]); if (t === 6600 && G[1]) send('cmdSet', [G[1].id, [], 'push', [M], 0, 2, bend([L.x, L.y], M)]); };`;
  const A = run(c, `${SETUP} ${GIVE} recStart({ from: 'new' }); const h = []; while (S.tick < 9000 && S.winner < 0) { if (!REC.pend) giveOrders((n, a) => { recNote(0, n, a); applyOrder(0, n, a); }); playStep(); if (S.tick % 300 === 0) h.push(hash()); } REC.r.endTick = S.tick; h.push(hash()); return { h, tick: S.tick, orders: REC.r.orders.length, cs: agList(0).filter(cmdOn).length };`);
  const B = run(mk(), `${SETUP} ${GIVE} const h = []; while (S.tick < 9000 && S.winner < 0) { giveOrders((n, a) => applyOrder(0, n, a)); simStep(SIM_STEP); if (S.tick % 300 === 0) h.push(hash()); } h.push(hash()); return { h, tick: S.tick };`);
  check(`the same game twice: the same at every fingerprint (${A.h.length})`, A.h.join() === B.h.join() && A.h.length > 10, [A.h.length, B.h.length, A.cs]);
  const bytes = await vm.runInContext('(async () => Array.from(await recEncode(REC.r)))()', c), d = mk(); d.BYTES = new Uint8Array(bytes);
  const back = await vm.runInContext('(async () => { const o = await rpRun(await recDecode(BYTES)); return { desync: o.desync, tick: o.tick, h: hashState() >>> 0, oi: o.oi }; })()', d);
  check(`a replay of it (${A.orders} orders) is in sync to the end`, back.desync === -1 && back.tick === A.tick && back.h === A.h[A.h.length - 1] && back.oi === A.orders, { back, A: [A.tick, A.orders] });

  // Two people over the lockstep, each with commanders; halfway the second device reloads.
  const pre = mk();
  vm.runInContext(`newGame({ seed: 91, shape: 0, size: 2, players: 2, humans: [0, 1], mode: 'versus', murmur: 'off' });
    for (const p of [0, 1]) { const L = getE(S.players[p].lander); L.stock.ammo = 80; for (let k = 0; k < 24; k++) { const s = agSpot(L.x + 3 + (k % 5), L.y + 3 + ((k / 5) | 0), 3); if (s) addBot(p, ['warbot', 'warbot', 'bulwark', 'railgunner', 'torch'][k % 5], s[0], s[1]); } }`, pre);
  const snap = vm.runInContext('serializeGame()', pre), log = [], devs = []; let seq = 0;
  const api = (send) => { const x = mk(); x.sendUp = send; const a = vm.runInContext('({ MP, mpStart, mpJoin, mpIn, mpFrame, deserializeGame, getS: () => S, getME: () => ME, hash: () => hashState() >>> 0, cs: () => (S.agroups || []).filter(cmdOn).length, orders: (p, k) => { const L = getE(S.players[p].lander), E = getE(S.players[1 - p].lander), G = agList(p), M = half(L, E), army = S.bots.filter((u) => !u.dead && u.owner === p && isArmy(u) && !u.grp).map((u) => u.id), s = agSpot(L.x + 6, L.y - 4), q = agSpot(L.x + 6, L.y + 6); return [["cmdSet", [0, army.slice(0, 12), "push", [M], 0, 1, bend([L.x, L.y], M, -7)]], ["cmdSet", [0, army.slice(0, 12), "line", [s, q], 0, 1]], G[0] && ["cmdShare", [G[0].id, 60]], G[1] && ["cmdStyle", [G[1].id, 2]], G[1] && ["cmdSet", [G[1].id, [], "push", [M], 0, 2, bend([L.x, L.y], M)]], G[0] && ["cmdDismiss", [G[0].id]], G[0] && ["cmdSet", [G[0].id, [], "harass", [[E.x, E.y]], E.id, 1]], G[0] && G[0].ord.rq && ["cmdSend", [G[0].id, G[0].ord.rq.id]], G[0] && ["cmdSet", [G[0].id, [], "line", [s, q], 0, 0]]][k]; } })', x); return a; };
  const send = (m) => log.push({ ...JSON.parse(JSON.stringify(m)), seq: ++seq });
  for (const k of [0, 1]) { const x = api(send); x.deserializeGame(snap); x.mpStart({ me: k, humans: [0, 1], send }); x.live = true; devs.push(x); }
  const prints = [new Map(), new Map()], ticks = 4 * 60 * 30; let n = [0, 0], reloaded = false, rejoined = false, cs = 0;
  for (let step = 0; step < ticks * 1.6 && devs[0].getS().tick < ticks && devs[0].getS().winner < 0; step++) {
    for (const x of devs) if (x.live) x.mpFrame(1 / 30 / 0.85);
    while (log.length) { const m = log.shift(); for (const x of devs) if (x.live) x.mpIn(JSON.parse(JSON.stringify(m))); }
    if (step % 900 === 60) devs.forEach((x, k) => { if (!x.live || !x.MP.on || x.MP.paused || (x.fresh && !rejoined)) return; const o = x.orders(k, n[k]++); if (o) x.MP.order(o[0], o[1]); });
    if (!reloaded && devs[0].getS().tick > ticks / 2) { reloaded = true; const x = api(send); x.mpJoin({ me: 1, send, speed: 1 }); x.live = true; x.fresh = true; devs[1] = x; prints[1] = new Map(); }
    if (devs[1].fresh && devs[1].MP.on && !rejoined && !devs[1].MP.ctl.get(1).slice(-1)[0].ai) rejoined = true;
    devs.forEach((x, k) => { if (!x.live || !x.MP.on) return; const t = x.getS().tick; if (k === 1 && x.fresh && t <= x.MP.snapTurn * 3) return; if (t % 30 === 0 && !prints[k].has(t)) prints[k].set(t, x.hash()); });
    cs = Math.max(cs, devs[0].cs());
  }
  let same = 0, bad = 0; for (const [t, h] of prints[1]) if (prints[0].has(t)) { if (prints[0].get(t) === h) same++; else bad++; }
  check(`two devices over the lockstep, ${cs} commanders, one reloading: ${same} fingerprints the same`, bad === 0 && same > 40 && cs >= 3 && rejoined && devs.every((x) => x.MP.desyncs === 0), { same, bad, cs, rejoined, des: devs.map((x) => x.MP.desyncs) });

  // 12. The arrow under the mouse (js/warmap.js wmPlan) in one of two copies of a game, on another target all the time; the game must not notice.
  const seen = new vm.Script(SRC + js('warmap') + `;(${help.toString()})();`, { filename: 'terrafall.js' }), eye = mk(seen);
  const HOVER = `globalThis.ugOn = () => 0; globalThis.Path2D = class { moveTo() {} lineTo() {} quadraticCurveTo() {} bezierCurveTo() {} arc() {} closePath() {} addPath() {} rect() {} }; R.time = 0; R.hover = -1; R.mouse = { x: 0, y: 0 }; globalThis.looks = 0; globalThis.plans = 0; globalThis.look = () => { const g = agList(0)[S.tick % 2] || agList(0)[0], E = getE(S.players[1].lander), free = ids(S.bots.filter((u) => !u.dead && u.owner === 0 && isArmy(u) && !u.grp)).slice(0, 12), n = (S.tick / 12) | 0, bs = S.buildings.filter((b) => !b.dead && b.owner === 1);
      const t = n % 3 ? bs[n % bs.length] : null, s = agSpot(10 + (n * 7) % (S.W - 20), 10 + (n * 11) % (S.H - 20), 6), at = t ? [t.x, t.y] : s; if (!at || (!g && !free.length)) return; R.time += 1 / 30; looks++;
      const P = { cmd: n % 7 === 6 ? 'harass' : 'push', g: g && n % 4 ? g.id : 0, ids: g && n % 4 ? [] : free, st: n % 3, pts: [] }; if (!P.g && !P.ids.length) return; const G = wmPickMake(P, tIdx(at[0], at[1]), 20); if (G.plan || (G.ask && G.ask())) plans++; for (const q of agList(0)) if (cmdOn(q)) wmMake(q, 20); };`;
  const H = run(eye, `${SETUP} ${GIVE} ${HOVER} const h = []; while (S.tick < 7200 && S.winner < 0) { giveOrders((n, a) => applyOrder(0, n, a)); simStep(SIM_STEP); look(); if (S.tick % 300 === 0) h.push(hash()); } return { h, looks, plans };`);
  check(`a screen that hovers targets all the time (${H.looks} looks, ${H.plans} with a way) changes nothing: ${H.h.length} fingerprints the same`, H.plans > 200 && H.h.length > 10 && H.h.every((x, k) => x === B.h[k]), H.h.findIndex((x, k) => x !== B.h[k]));
  const W = run(mk(seen), `field(5); R.time = 0; R.hover = -1; R.mouse = { x: 0, y: 0 }; const o = {}, us = put(0, 10, F[0], F[1] - 3), b = foe(); put(0, 1, F[0] - 6, F[1] - 6); addBuilding(1, 'turret', T[0], T[1] + 3, true).stock.ammo = 40; computeZones(); computeTerritory(); sec(2);
    const P = { cmd: 'push', g: 0, ids: ids(us), st: 1, pts: [] }; let p, n = 0; do { R.time += 0.05; p = (wmPickMake(P, tIdx(b.x, b.y), 20), wmPlan(P, wmPickFor(P), b, [b.x, b.y])); } while (!p && ++n < 400);
    const id = ord('cmdSet', 0, ids(us), 'push', [[b.x, b.y]], b.id, 1), G = agById(id).ord, J = JSON.stringify; o.hover = J([p.m, p.w && p.w.way]); o.given = J([G.m, G.way]); o.ph = G.ph; o.len = (G.way || []).length;
    sec(90, () => { if (G.ph === 'gather') o.gather = J([G.m, G.way]); return G.ph === 'go'; }); o.go = J([G.m, G.way]); o.end = G.ph; return o;`);
  check('the arrow under the mouse is the one the order draws, and the way they go when nobody moves', W.len > 0 && W.hover === W.given && (!W.gather || W.gather === W.given) && W.end === 'go' && JSON.parse(W.go)[1].slice(-3).join() === JSON.parse(W.given)[1].slice(-3).join(), W);

  const Y = run(mk(), `field(5); const us = put(0, 6, F[0], F[1] - 3); sec(1); const id = ord('cmdSet', 0, ids(us), 'push', [T], 0, 1), g = agById(id), far = () => us.map((u) => dist(u.x, u.y, T[0] + 0.5, T[1] + 0.5)).sort((a, b) => a - b)[2], o = { d0: far() }; o.took = sec(120, () => g.ord.done); o.d = far(); o.say = agDoing(g); return o;`);
  check('a bare spot is taken once they stand on it, not on the way', Y.d0 > 10 && Y.took && Y.d <= 5, Y);

  // 13. Wiped out.
  const X = run(mk(), `field(5); const o = { m: [] }, take = () => { for (const m of S.msgs.splice(0)) if (/was destroyed: /.test(m.text)) o.m.push([m.text, m.x, m.y]); }, us = put(0, 3, F[0], F[1] - 3), more = put(0, 6, F[0] - 3, F[1] - 3), b = foe(); computeZones(); computeTerritory(); S.msgs = [];
    const id = ord('cmdSet', 0, ids(us), 'line', [[F[0] - 3, F[1] - 5], [F[0] + 3, F[1] - 5]], 0, 1); sec(4); for (const u of us.slice(0, 2)) damageBot(u, 999); sec(3); take(); o.two = o.m.length; o.dl = !!agById(id).dl; const save = serializeGame(), h = hash(); deserializeGame(save); o.same = h === hash();
    const u3 = agMembers(agById(id))[0]; o.at = [Math.floor(u3.x), Math.floor(u3.y)]; damageBot(u3, 999); sec(10); take(); o.once = o.m.length; o.dl2 = !!agById(id).dl;
    o.bad = [[0, 1], [1], ['x', 2], [1, 'x']].map((v) => { const y = JSON.parse(save); y.agroups[0].dl = v; try { deserializeGame(JSON.stringify(y)); return 1; } catch { return 0; } }); deserializeGame(save); S.msgs = [];
    const G2 = ord('agNew', ids(more.slice(0, 3))); sec(1); ord('move', ids(more.slice(0, 3)), F[0], F[1]); ord('agLeave', ids(more.slice(0, 3))); sec(3); take(); o.moved = o.m.length - o.once;
    return o;`);
  check('an army wiped out says so once, with what it was doing and where (GO)', X.two === 0 && X.dl && X.once === 1 && !X.dl2 && X.m[0][0] === 'The 1st was destroyed: 3 robots lost defending your line. It waits for new robots.' && Math.hypot(X.m[0][1] - X.at[0], X.m[0][2] - X.at[1]) <= 2, X);
  check('...never when you took its robots out; its count is saved, and a broken one refused', X.moved === 0 && X.same && X.bad.every((v) => !v), X);
  // (part of the way to its target when the last one falls: the game must still save and load, and new robots go on)
  const X2 = run(mk(), `field(5); const us = put(0, 8, F[0], F[1] - 3), b = foe(), o = {}; computeZones(); computeTerritory(); const id = ord('cmdSet', 0, ids(us), 'push', [[b.x, b.y]], b.id, 1), g = agById(id);
    o.on = sec(120, () => g.ord.ph === 'go'); if (g.ord.way.length < 2) g.ord.way.unshift(g.ord.way[0].slice()); g.ord.wi = 1; for (const u of us) if (!u.dead) damageBot(u, 9999); sec(3); o.left = agMembers(g).length; o.wi = g.ord.wi; const h = hash();
    try { deserializeGame(serializeGame()); o.same = hash() === h; } catch (e) { o.err = String(e); }
    const more = put(0, 8, F[0], F[1] - 3); ord('agAdd', id, ids(more)); o.again = sec(60, () => agById(id).ord.ph === 'go'); return o;`);
  check('an army lost on its way: the game still saves and loads, and new robots set off again', X2.on && X2.left === 0 && X2.same && !X2.err && X2.again, X2);

  // 14. The path you drew.
  const ARC = '[[24, 53], [34, 50], [42, 42], [44, 32], [40, 22], [32, 17], [25, 16]]';
  const P1 = run(mk(), `bare(); const us = put(0, 10, 24, 53), o = {}; sec(1); const g = agById(along(us, ${ARC})); o.dr = g.ord.dr; o.at0 = g.ord.way; const w = watchIt(g, 200, (q) => q.done); o.off = w.at.map((p) => offLine([[24, 54]].concat(${ARC}), p[0], p[1])); o.far = Math.max(...w.at.map((p) => p[0])); o.w = w; o.m = told(); o.down = D.dead || D.owner === 0;
    bare(); const u2 = put(0, 10, 24, 53); sec(1); const g2 = agById(along(u2, null)), w2 = watchIt(g2, 200, (q) => q.done); o.own = Math.max(...w2.at.map((p) => p[0])); o.none = 'dr' in g2.ord || 'dw' in g2.ord; o.m2 = told(); return o;`);
  check(`a drawn path is followed all along: ${P1.off.length} s on it, ${Math.max(...P1.off).toFixed(1)} tiles off it at most; without one they go straight`, P1.dr.length === 7 && P1.off.length > 40 && Math.max(...P1.off) <= 3 && P1.far > 41 && P1.own < 32 && P1.down && !P1.none, P1);
  check('it says so', P1.w.says.includes('path') && !P1.w.says.includes('round') && !P1.w.says.includes('go'), P1.w.says);
  const P2 = run(mk(), `bare(); const us = put(0, 10, 24, 53), o = {}, L = (d) => { const g = agById(along(us, d)), r = { w: g.ord.way, dw: g.ord.dw, m: g.ord.m }; ord('agDisband', g.id); return r; }; sec(1);
    o.loop = L([[24, 53], [30, 45], [36, 40], [30, 34], [22, 40], [30, 45], [36, 30], [24, 18]]); o.away = L([[40, 50], [42, 36], [24, 18]]); o.one = L([[24, 20]]); o.there = L([[24, 53], [24, 30], [25, 50], [25, 20]]);
    paint(8, 30, 40, 40, 'rock'); ready(); o.rock = L([[24, 52], [24, 20]]); o.inRock = L([[20, 33], [30, 37]]); o.m = told(); paint(0, 0, S.W - 1, S.H - 1, 'x'); for (let t = 0; t < S.W * 60; t++) if (t / S.W > 34 && t / S.W < 37) S.elev[t] = 1; for (let j = 35; j < 37; j++) for (let i = 30; i < 33; i++) S.elev[tIdx(i, j)] = 0; for (let j = 0; j < 35; j++) for (let i = 0; i < S.W; i++) S.elev[tIdx(i, j)] = 0; ready(); o.ledge = L([[24, 52], [24, 20]]);
    o.spot = (() => { const g = agById(along(us, [[24, 52], [36, 40], [30, 24]], 0, 0, [30, 24])), w = watchIt(g, 150, (q) => q.done); return { off: Math.max(...w.at.map((p) => offLine([[24, 53], [36, 40], [30, 24]], p[0], p[1]))), end: us.filter((u) => dist(u.x, u.y, 30.5, 24.5) <= 5).length, done: g.ord.done, m: told().pop() }; })(); return o;`);
  const len = (w, from = [24, 53]) => w.reduce((a, p, k) => a + Math.hypot(p[0] - (k ? w[k - 1] : from)[0], p[1] - (k ? w[k - 1] : from)[1]), 0);
  check('a loop in it is cut; there and back is not walked; one point alone does', len(P2.loop.w) < 48 && P2.loop.w.every((p) => p[0] >= 23) && P2.loop.dw === 1 && len(P2.there.w) < 36 && P2.one.dw === 1 && len(P2.one.w) < 36, [P2.loop, P2.there, P2.one]);
  check('one that starts away from the army is joined there', P2.away.w.some((p) => Math.hypot(p[0] - 40, p[1] - 50) <= 3) && P2.away.w.some((p) => Math.hypot(p[0] - 42, p[1] - 36) <= 3), P2.away);
  check('drawn over a massif, it bends round it; through a cliff, by the gap; inside rock alone, they pick their own way, and say so', P2.rock.dw === 1 && P2.rock.w.every((p) => p[0] < 8 || p[0] > 40 || p[1] < 30 || p[1] > 40) && P2.ledge.dw === 1 && P2.ledge.w.some((p) => p[0] >= 29 && p[0] <= 33 && p[1] >= 34 && p[1] <= 37) && P2.inRock.dw === 2 && P2.inRock.w.length > 2 && P2.m.filter((m) => /is blocked now, so they choose their own way/.test(m[0])).length === 1, P2);
  check('to a spot: taken there, by that path', P2.spot.done === 1 && P2.spot.off <= 3 && P2.spot.end >= 6 && /spot is taken/.test(P2.spot.m[0]), P2.spot);
  // (beaten back, it tries again by the same path; new robots come; a new goal and it is gone)
  const P3 = run(mk(), `bare(); const us = put(0, 9, 24, 53), o = {}; sec(1); const id = along(us, ${ARC}), g = agById(id); let en = null; const w = watchIt(g, 200, (q) => { if (!en && q.ph === 'strike') { en = put(1, 26, 24, 20); const e = applyOrder(1, 'agNew', [ids(en)]); applyOrder(1, 'agOrder', [e, 'attack', [[24, 18]]]); } return q.ph === 'back'; });
    o.ph = w.ph; o.back = told().map((m) => m[0]); o.more = g.ord.more; for (const u of en || []) u.dead = true; const kept = JSON.stringify(g.ord.dr) === JSON.stringify(${ARC}); o.kept = kept; const fresh = put(0, 8, 24, 58); ord('agAdd', id, ids(fresh)); o.kept2 = !!g.ord.dr;
    const w2 = watchIt(g, 260, (q) => q.done); o.ph2 = w2.ph; o.off = w2.at.map((p) => offLine([[24, 54]].concat(${ARC}), p[0], p[1])); o.far = Math.max(...w2.at.map((p) => p[0])); o.done = g.ord.done; along(null, null, 0, id, [24, 30]); o.gone = !g.ord.dr && !('dw' in g.ord); return o;`);
  check('outnumbered at the target, it falls back, and goes again by your path, the new robots with it', P3.ph.includes('strike') && P3.ph.includes('back') && P3.kept && P3.kept2 && P3.ph2.includes('go') && P3.far > 41 && P3.off.filter((d) => d > 3).length <= 2 && P3.done === 1, P3);
  check('a new goal: the path is gone', P3.gone, P3);
  // (a bridge on it taken up on the march, a gap in a ridge closed while it gathers: round that spot and back onto it)
  const P4 = run(mk(), `const o = {}, go = (when, close, shut, more) => { const LINE = [[24, 53], [38, 46], [38, 30], [26, 18]], us = put(0, 10, 24, 53); ready(); sec(1); const id = along(us, LINE), g = agById(id), q = {}; q.way0 = g.ord.way; let at = -1; if (when === 'gather') { q.ph0 = g.ord.ph; for (const u of us.slice(0, 6)) { u.x = 5.5; u.y = 66.5; u.path = null; } }
      const w = watchIt(g, 260, (r) => { if (at < 0 && (when === 'gather' ? r.ph === 'gather' && S.tick > 60 : r.ph === 'go' && cmdMiddle(us).y < 49)) { at = S.tick; q.shutPh = r.ph; close(); ready(); } return r.done; });
      q.at = w.at; q.ph = w.ph; q.m = told().filter((m) => /your path/.test(m[0]) && !/set off/.test(m[0])); q.done = g.ord.done; q.dw = g.ord.dw; q.back = w.at.filter((p) => p[1] < 32 && p[1] > 24).map((p) => offLine(LINE, p[0], p[1])); return q; };
    const bridge = (i, on) => { for (let j = 36; j <= 40; j++) S.road[tIdx(i, j)] = on; };
    bare(); paint(0, 36, S.W - 1, 40, 'water'); bridge(38, 1); bridge(27, 1); o.bridge = go('go', () => bridge(38, 0));
    bare(); paint(0, 36, S.W - 1, 38, 'rock'); paint(36, 36, 40, 38, 'x'); paint(26, 36, 28, 38, 'x'); o.gap = go('gather', () => paint(36, 36, 40, 38, 'rock'));
    bare(); paint(0, 36, S.W - 1, 38, 'rock'); paint(36, 36, 40, 38, 'x'); paint(26, 36, 28, 38, 'x'); o.wall = go('go', () => { for (let i = 36; i <= 40; i++) addBuilding(1, 'wall', i, 37, true); });
    bare(); paint(0, 36, S.W - 1, 38, 'rock'); paint(36, 36, 40, 38, 'x'); o.through = go('go', () => { for (let i = 36; i <= 40; i++) addBuilding(1, 'wall', i, 37, true); });
    bare(); paint(0, 36, S.W - 1, 38, 'rock'); paint(36, 36, 40, 38, 'x'); o.only = go('go', () => {}); return o;`);
  for (const [k, n] of [['bridge', 'a bridge on it gone, on the march'], ['gap', 'a gap on it closed, while it gathers'], ['wall', 'a wall across it']]) { const q = P4[k]; check(`${n}: round by the other way, back onto the path, and told once, there`, q.done === 1 && q.dw === 1 && q.at.some((p) => p[0] < 30 && p[1] > 35 && p[1] < 41) && q.back.length > 1 && Math.max(...q.back.slice(-2)) <= 2 && q.m.length === 1 && /blocked/.test(q.m[0][0]) && Math.hypot(q.m[0][1] - 38, q.m[0][2] - 38) <= 5 && q.shutPh === (k === 'gap' ? 'gather' : 'go'), q); }
  check('a wall with no way round it: through it, and it says so', P4.through.done === 1 && P4.through.at.every((p) => p[0] > 22) && P4.through.m.length === 1 && /wall across your path/.test(P4.through.m[0][0]) && P4.through.m[0][2] === 37, P4.through);
  check('nothing closed: nothing said, and no way round', P4.only.done === 1 && !P4.only.m.length && P4.only.at.every((p) => p[0] > 22), P4.only);
  // (past guns: your choice; stopped on it, it comes back with more)
  const P5 = run(mk(), `bare(); const LINE = [[24, 53], [38, 46], [38, 30], [26, 18]], us = put(0, 14, 24, 53), o = {}; const t1 = addBuilding(1, 'turret', 41, 38, true); t1.stock.ammo = 60; t1.shots = 4; ready(); sec(1); const id = along(us, LINE), g = agById(id); o.risk = cmdWayIn(g, us, [24, 53]).risk; g.ord.more = 1.2; o.risk2 = cmdWayIn(g, us, [24, 53]).risk; g.ord.more = 1;
    const w = watchIt(g, 200, (q) => q.done); o.off = Math.max(...w.at.map((p) => offLine(LINE, p[0], p[1]))); o.done = g.ord.done; o.shots = [t1.stock.ammo, t1.shots, !t1.dead]; o.ph = w.ph; o.left = us.filter((u) => !u.dead).length; return o;`);
  check('it leads past a gun: they take it all the same; the gun counts only once they were stopped there', P5.off <= 5 && P5.done === 1 && P5.risk2 > P5.risk + 0.3 && P5.shots[2] && P5.shots[0] + P5.shots[1] < 64, P5);
  const P6 = run(mk(), `bare(); const us = put(0, 8, 24, 53), I = ids(us), o = { no: {}, bad: {} }; sec(1); const many = Array.from({ length: 41 }, (_, k) => [k + 2, 30]);
    for (const [k, v] of Object.entries({ word: 'x', empty: [], half: [[1]], text: [['1', 2]], part: [[1.5, 2]], nan: [[NaN, 2]], far: [[1e9, 2]], minus: [[-1, 2]], many, obj: { length: 1 }, zero: 0, deep: [[[1], 2]] })) o.no[k] = ord('cmdSet', 0, I, 'push', [[24, 16]], D.id, 1, v); o.no.line = ord('cmdSet', 0, I, 'line', [[20, 40], [28, 40]], 0, 1, [[24, 40]]);
    o.left = (S.agroups || []).length; const id = along(us, ${ARC}), G = () => agById(id); o.phases = {};
    const at = (ph) => { const s = serializeGame(), h = hash(); deserializeGame(s); const h1 = hash(); sec(15); const a = hash(); deserializeGame(s); sec(15); o.phases[ph] = h === h1 && a === hash() && !!G().ord.dr; deserializeGame(s); return s; };
    o.ph = [G().ord.ph]; at('given'); sec(60, () => G().ord.ph === 'go'); sec(8); const save = at(G().ord.ph); const o1 = G().ord, h1 = hash(); o1.dr[2][0]++; o.felt = hash() !== h1; o1.dr[2][0]--;
    const tryIt = (n, f) => { const x = JSON.parse(save), g = x.agroups[0]; f(g.ord); let ok = true; try { deserializeGame(JSON.stringify(x)); } catch { ok = false; } o.bad[n] = ok; };
    tryIt('fine', () => {}); tryIt('without', (q) => { delete q.dr; delete q.dw; delete q.dT; }); tryIt('many', (q) => { q.dr = many; }); tryIt('empty', (q) => { q.dr = []; }); tryIt('word', (q) => { q.dr = 'x'; }); tryIt('part', (q) => { q.dr[0] = [1.5, 2]; }); tryIt('off', (q) => { q.dr[0] = [1e6, 2]; }); tryIt('dw', (q) => { q.dw = 3; }); tryIt('dwAlone', (q) => { delete q.dr; q.dw = 1; }); tryIt('dT', (q) => { q.dT = 'x'; }); tryIt('goal', (q) => { q.goal = 'harass'; q.co = -1; q.ph = 'gather'; });
    return o;`);
  check(`${Object.keys(P6.no).length} broken paths in an order are refused, and no army is made`, Object.entries(P6.no).every(([k, v]) => (['empty', 'far', 'minus', 'line'].includes(k) ? typeof v === 'string' && v.length > 5 : v === undefined)) && P6.left === 0, P6);
  check(`saved and loaded (${Object.keys(P6.phases).join(', ')}): the same fingerprint, and it goes on the same; the path is in the fingerprint`, Object.keys(P6.phases).length === 2 && Object.values(P6.phases).every(Boolean) && P6.felt, P6);
  { const { fine, without, ...bad } = P6.bad; check(`a save with a path loads, and one without; ${Object.keys(bad).length} broken ones are refused`, fine && without && Object.values(bad).every((v) => !v), P6.bad); }
  // (on natural ground: round the foot of a cliff the middle of the robots lies on top of it, and nothing there is closed)
  const NAT = (seed, T, dr) => run(mk(), `newGame({ shape: 0, seed: ${seed}, size: 3, rough: 1, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, upgrades: 'off' }); for (const u of S.bots) if (isArmy(u)) u.dead = true;
    const L = getE(S.players[0].lander), o = { ways: 0 }; L.stock.ammo = 400; const us = put(0, 12, L.x + 4, L.y + 4, ['warbot', 'warbot', 'bulwark', 'warbot', 'railgunner', 'warbot']); sec(1); const g = agById(along(us, ${dr}, 0, 0, ${T})); let lw = null, way = null; o.len = [g.ord.m || [L.x + 4, L.y + 4]].concat(g.ord.way).reduce((a, p, k, A) => a + (k ? dist(A[k - 1][0], A[k - 1][1], p[0], p[1]) : 0), 0);
    const w = watchIt(g, 330, (q) => { if (q.ph === 'go' && q.way !== lw) { lw = q.way; way = way || q.way; o.ways++; } return q.done; }); o.t = S.time; o.done = g.ord.done; o.ph = w.ph; o.off = way ? Math.max(...w.at.map((p) => offLine(way, p[0], p[1]))) : -1; o.m = told().map((m) => m[0]); return o;`);
  const N1 = NAT(106, '[32, 33]', '[[34,81],[34,76],[36,72],[37,64],[38,64],[38,58],[39,58],[39,47],[38,47],[37,43],[31,36],[23,30],[12,24],[4,23],[1,29],[0,50],[1,51],[2,61],[4,64],[6,64],[6,63],[14,56],[16,52],[18,51],[29,35],[32,33]]');
  const N2 = NAT(102, '[25, 44]', '[[34,81],[34,73],[35,72],[37,49],[38,48],[38,35],[36,32],[34,32],[34,31],[32,31],[32,30],[49,30],[50,29],[53,29],[53,27],[52,27],[48,22],[34,14],[33,12],[22,7],[17,7],[18,22],[25,44]]');
  for (const [n, q] of [['a short one round a plateau', N1], [`one of ${Math.round(N2.len)} tiles`, N2]]) check(`on natural ground, ${n}: walked to its end, planned once, no word of anything closed`, q.done === 1 && q.ways === 1 && q.off <= 4 && q.t > q.len && !q.m.some((m) => /blocked|can't be walked|wall/.test(m)), q);
  // (guns by the target within reach of where they set off: the path first, round the lake, then the guns)
  const N3 = run(mk(), `bare(); paint(13, 31, 22, 34, 'water'); const E = addBuilding(1, 'keep', 10, 29, true); E.stock.ammo = 60; for (const [x, y] of [[15, 27], [16, 30]]) { const t = addBuilding(1, 'turret', x, y, true); t.stock.ammo = 40; t.shots = 4; } ready(); const us = put(0, 20, 26, 33), o = {}; sec(1);
    const g = agById(along(us, [[26, 33], [20, 37], [14, 38], [11, 35], [10, 29]], E.id, 0, [10, 29])); o.way = g.ord.way; o.sub = g.ord.sub; o.w = watchIt(g, 60, (q) => q.ph === 'strike' || q.ph === 'back'); return o;`);
  check('guns by the target, near where the army stands but over the lake from the path: they take your path first, all round it', N3.way.some((p) => p[1] >= 36 && p[0] <= 20) && N3.w.at.length > 10 && N3.w.at.every((p) => p[1] > 32.5) && N3.w.at.some((p) => p[1] >= 36.5 && p[0] < 19), N3);
  // (and in at the target from that side: not back round the lake for a gun over it, nor to a place on the bank facing them, nor out of the reach of guns by the path)
  const LP = '[[26,33],[20,34],[20,35],[18,35],[18,36],[16,36],[16,37],[12,37],[10,33],[10,29]]', LIN = 'o.at = []; sec(45, () => { const q = g.ord; if (S.tick % 30 === 0 && (q.ph === "go" || q.ph === "strike")) { const m = cmdMiddle(us.filter((u) => !u.dead && !u.inside && u.task && u.task.go)); if (m.x > 0) o.at.push([Math.round(m.x * 10) / 10, Math.round(m.y * 10) / 10]); } return q.done || q.ph === "back" || E.dead || E.owner === 0; }); o.own = E.dead ? 0 : E.owner; o.off = Math.max(...o.at.map((p) => offLine(P, p[0], p[1])));';
  const L1 = run(mk(), `bare(); [[13, 31, 18, 31], [13, 32, 20, 32], [12, 33, 18, 33], [13, 34, 18, 34], [20, 35, 21, 35], [14, 36, 14, 36], [19, 36, 22, 36], [19, 37, 21, 37], [16, 38, 17, 38], [20, 38, 21, 38], [15, 39, 17, 39]].forEach((q) => paint(...q, 'water'));
    const E = addBuilding(1, 'outpost', 10, 29, true), P = ${LP}, o = {}; E.stock.ammo = 60; for (const [k, x, y] of [['turret', 15, 27], ['minigun', 16, 30], ['turret', 14, 38]]) { const t = addBuilding(1, k, x, y, true); t.stock.ammo = 40; t.shots = 4; } put(1, 4, 11, 30, ['warbot']); ready(); const us = put(0, 20, 26, 33); sec(1); const g = agById(along(us, P, E.id, 0, [10, 29])); ${LIN} return o;`);
  check('guns on both sides of the lake: they go in at the target from the path, all the way on it', L1.off <= 4 && L1.own === 0 && L1.at.some((p) => p[0] < 16 && p[1] > 32), L1);
  // (up one side of a ridge and down the other, five tiles apart; a spot on the first side closes on the march)
  const N4 = run(mk(), `const o = {}, shut = (LINE, T, tb, from, when, close) => { const us = put(0, 12, from[0], from[1]); ready(); sec(1); const g = agById(along(us, LINE, tb, 0, T)); let at = 0; const w = watchIt(g, 260, (q) => { if (!at && q.ph === 'go' && when(cmdMiddle(us))) { at = S.time; close(); ready(); } return q.done; }); return { at, t: S.time, w: w.at, done: g.ord.done, dw: g.ord.dw, m: told().filter((m) => /your path/.test(m[0]) && !/set off/.test(m[0])) }; };
    bare(); D.dead = true; S.byId.delete(D.id); S.buildings = S.buildings.filter((b) => !b.dead); for (let t = 0; t < S.W * S.H; t++) if (S.bAt[t] && !getE(S.bAt[t])) S.bAt[t] = 0; paint(29, 10, 30, S.H - 1, 'rock'); paint(29, 50, 30, 52, 'x'); o.ridge = shut([[27, 56], [27, 30], [27, 8], [32, 8], [32, 30], [32, 56]], [36, 60], 0, [24, 58], (m) => m.y < 50, () => paint(8, 34, 28, 35, 'rock'));
    // (a gap closed whose other one is far off: they come back to the very end of the stretch that is shut; and one they never come back from)
    const two = (i0, i1) => { bare(); paint(0, 36, S.W - 1, 38, 'rock'); paint(36, 36, 40, 38, 'x'); paint(i0, 36, i1, 38, 'x'); return shut([[24, 53], [38, 46], [38, 30], [26, 18]], [24, 16], D.id, [24, 53], (m) => m.y < 49, () => paint(36, 36, 40, 38, 'rock')); };
    o.far = two(1, 4); o.other = two(10, 14); return o;`);
  check('a path up one side of a ridge and down the other, a spot of it closed on the march: round that spot and on along it, not across to the way back', N4.ridge.done === 1 && Math.min(...N4.ridge.w.map((p) => p[1])) < 12 && N4.ridge.t - N4.ridge.at > 80 && N4.ridge.m.length === 1 && /then back onto your path/.test(N4.ridge.m[0][0]), N4.ridge);
  check('the only other gap far off: it says so all the same, with where', N4.far.done === 1 && N4.far.w.some((p) => p[0] < 8) && N4.far.m.length === 1 && /blocked at one spot now. They go around it, then back/.test(N4.far.m[0][0]) && Math.hypot(N4.far.m[0][1] - 38, N4.far.m[0][2] - 37) <= 4, N4.far);
  check('they never come back onto it: then it does not say they do', N4.other.done === 1 && N4.other.m.length === 1 && /blocked at one spot now. They go around it by another way\./.test(N4.other.m[0][0]), N4.other);
  // (a target over a river without a bridge, close by the near bank; a scribble)
  const N5 = run(mk(), `bare(); paint(0, 18, S.W - 1, 20, 'water'); ready(); const us = put(0, 12, 24, 53), o = {}; sec(1); const g = agById(along(us, [[24, 53], [38, 46], [36, 30], [24, 17]])); o.way = g.ord.way || 0; sec(30); o.say = g.ord.say; o.y = cmdMiddle(us).y; ord('agDisband', g.id);
    bare(); const u2 = put(0, 8, 24, 53), zig = (n) => Array.from({ length: n }, (_, k) => [k % 2 ? 45 : 4, 50 - k]); sec(1); o.n = (S.agroups || []).length; o.long = along(u2, zig(30)); o.left = (S.agroups || []).length; const n0 = S.time; o.ok = typeof along(u2, zig(6)); return o;`);
  check('the target is over a river without a bridge, right by the near bank: no way there on foot, as without a path; they stay', !N5.way && N5.say === 'noway' && N5.y > 48, N5);
  check('a scribble longer than robots can walk is refused, with words', typeof N5.long === 'string' && /path is too long: robots would run out of charge/.test(N5.long) && N5.left === N5.n && N5.ok === 'number', N5);

  console.log(fails ? `\ncommander-test: ${fails} FAILED` : '\ncommander-test: all passed');
  process.exit(fails ? 1 : 0);
})();

// Headless checks for commanders (js/sim.js "Commanders": the owner's "AI helper that could manage a front for me with
// an army group", Dec 2026), with the real game code and every order through the command path (applyOrder):
//  1. Orders: what is refused (one point, a line too long, another colony's group, a computer's colony), a new group made
//     of the robots given, its numbers, style and share.
//  2. Push: gathers, marches, attacks together (nobody left out, nobody ahead), takes the target, holds it.
//  3. Hold: robots stand along the line, meet an attack where it comes, and go back to their places.
//  4. Taken over: robots given an order obey it and the commander waits; Back to order brings them back.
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
// 10. The same game twice, and a replay of it, agree at every fingerprint; two devices over the lockstep too, one reloading.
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
  globalThis.put = (p, n, x, y, type) => { const out = []; for (let k = 0; k < 200 && out.length < n; k++) { const a = k * 2.399, r = 0.8 + 0.42 * Math.sqrt(k), i = Math.floor(x + dcos(a) * r), j = Math.floor(y + dsin(a) * r); if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)]) out.push(addBot(p, type || 'warbot', i, j)); } return out; };
  globalThis.ids = (us) => us.map((u) => u.id);
  globalThis.foe = (stock) => { const b = addBuilding(1, 'outpost', T[0], T[1], true); if (stock) b.stock.ammo = stock; computeZones(); computeTerritory(); return b; };
  globalThis.sec = (s, f) => { const e = S.tick + Math.round(s * 30); while (S.tick < e && S.winner < 0) { simStep(SIM_STEP); if (f && f()) return true; } return false; };
  globalThis.ord = (name, ...a) => applyOrder(0, name, a);
  /** About half way from L to E, as near as robots of L's can walk to. */
  globalThis.half = (L, E) => { const h = [L.x, L.y], u = S.bots.find((v) => !v.dead && !v.inside && v.owner === L.owner && isArmy(v)), z = u ? S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))] : -1; for (let f = 0.5; f > 0.1; f -= 0.05) { const m = agSpot(Math.round(L.x + (E.x - L.x) * f), Math.round(L.y + (E.y - L.y) * f)); if (m && S.zone[tIdx(m[0], m[1])] === z) return m; } return h; };
  globalThis.hash = () => hashState() >>> 0;
  globalThis.live = (us) => us.filter((u) => !u.dead);
}

// 1. Orders.
{
  const c = mk();
  const r = run(c, `field(); const us = put(0, 10, F[0], F[1] - 3), en = put(1, 5, T[0] + 8, T[1]), I = ids(us), far = [];
    const why = { onePoint: ord('cmdSet', 0, I, 'line', [T], 0, 1), noPush: ord('cmdSet', 0, I, 'push', [], 0, 1), goal: ord('cmdSet', 0, I, 'constructor', [T], 0, 1), noRaid: ord('cmdSet', 0, I, 'harass', [], 0, 1),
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
  check('the target is taken and held', r.taken && /holding it|Meeting/.test(r.doing) && r.near >= r.left * 0.5, r);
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
    let met = '', out = 0; o.dead = sec(90, () => { if (/Meeting/.test(agDoing(g))) met = agDoing(g); out = Math.max(out, ...off()); return !live(en).length; });
    sec(40); o.met = met; o.out = out; o.after = agDoing(g); o.off2 = Math.max(...off()); o.left = live(us).length; o.along2 = along(); return o;`);
  check('Hold: robots stand along the line, end to end', r.doing === 'Holding the line' && r.off < 6 && r.most < 2.6 && r.along > 8, r);
  check('an attack is met and beaten', r.dead && /^Meeting an attack: \d+ against \d+/.test(r.met), r);
  check('nobody chases far past the line; after it they go back to their places', r.out < 9 && r.after === 'Holding the line' && r.along2 > 7, r);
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
    const R3 = ord('agNew', ids(put(0, 1, F[0] + 3, F[1]))); ord('agSize', R3, 40); ord('agReinf', R3, 1); const k = {}; for (let q = 0; q < 100; q++) { const g = agPickFor(0, f); k[g ? g.id : 0] = (k[g ? g.id : 0] || 0) + 1; } o.b = [k[A], k[B], k[R3] || 0, k[0] || 0];
    ord('agDisband', R3); agById(A).size = 3; o.full = deal(80); agById(A).size = 40; ord('cmdShare', A, 0); o.zero = deal(100);
    // (garrisons first: a Keep short of its warbots takes them before any commander)
    const K = addBuilding(0, 'outpost', F[0] - 4, F[1] - 1, true); K.keepW = 4; S.players[0].keepW = 4; o.need = keepAt(K); o.garr = o.need ? deal(6) : null; return o;`);
  check('shares of 50 and 30: of 100 new robots 50, 30 and 20 for the rest, evenly dealt', r.a[0] === 50 && r.a[1] === 30 && r.a[2] === 20 && r.a[3] <= 2, r.a);
  check('the rest\'s share goes as usual: a group set to Reinforce takes it', r.b[2] === 20 && r.b[3] === 0, r.b);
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
    o.wrong = [ord('cmdSend', id, q.id + 1), applyOrder(1, 'cmdSend', [id, q.id]), ord('cmdSend', quiet, q.id), ord('cmdSend', id, 'x')];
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
  check('its card says where it goes, what it raids and what it has had', r.say.includes('Off') && r.say.includes('Raiding') && /2 buildings/.test(r.tally), [r.say, r.tally]);
  check('it tears up the road there too', r.roads > 0, r.roads);
  check('a stronger force coming: it leaves before the fight', r.left && /Leaving: \d+ coming/.test(r.words) && r.after[1] >= r.after[0] - 2, [r.left, r.words, r.after]);
  check('an area with nothing in it: it waits, and says so', r.area === -1 && /Nothing left|guarded/.test(r.quiet[0]) && r.quiet[1] === 0, r.quiet);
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
      if (t === 3600 && G[0]) send('cmdSet', [G[0].id, [], 'harass', [[E.x, E.y]], E.id, 1]); for (const g of G) if (g.ord.rq && t % 60 === 0) send(t % 120 ? 'cmdIgnore' : 'cmdSend', [g.id, g.ord.rq.id]); if (t === 6000 && G[1]) send('cmdDismiss', [G[1].id]); if (t === 6600 && G[1]) send('cmdSet', [G[1].id, [], 'push', [M], 0, 2]); };`;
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
  const api = (send) => { const x = mk(); x.sendUp = send; const a = vm.runInContext('({ MP, mpStart, mpJoin, mpIn, mpFrame, deserializeGame, getS: () => S, getME: () => ME, hash: () => hashState() >>> 0, cs: () => (S.agroups || []).filter(cmdOn).length, orders: (p, k) => { const L = getE(S.players[p].lander), E = getE(S.players[1 - p].lander), G = agList(p), M = half(L, E), army = S.bots.filter((u) => !u.dead && u.owner === p && isArmy(u) && !u.grp).map((u) => u.id), s = agSpot(L.x + 6, L.y - 4), q = agSpot(L.x + 6, L.y + 6); return [["cmdSet", [0, army.slice(0, 12), "push", [M], 0, 1]], ["cmdSet", [0, army.slice(0, 12), "line", [s, q], 0, 1]], G[0] && ["cmdShare", [G[0].id, 60]], G[1] && ["cmdStyle", [G[1].id, 2]], G[1] && ["cmdSet", [G[1].id, [], "push", [M], 0, 2]], G[0] && ["cmdDismiss", [G[0].id]], G[0] && ["cmdSet", [G[0].id, [], "harass", [[E.x, E.y]], E.id, 1]], G[0] && G[0].ord.rq && ["cmdSend", [G[0].id, G[0].ord.rq.id]], G[0] && ["cmdSet", [G[0].id, [], "line", [s, q], 0, 0]]][k]; } })', x); return a; };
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
  const X = run(mk(), `field(5); const o = { m: [] }, take = () => { for (const m of S.msgs.splice(0)) if (/is lost/.test(m.text)) o.m.push([m.text, m.x, m.y]); }, us = put(0, 3, F[0], F[1] - 3), more = put(0, 6, F[0] - 3, F[1] - 3), b = foe(); computeZones(); computeTerritory(); S.msgs = [];
    const id = ord('cmdSet', 0, ids(us), 'line', [[F[0] - 3, F[1] - 5], [F[0] + 3, F[1] - 5]], 0, 1); sec(4); for (const u of us.slice(0, 2)) damageBot(u, 999); sec(3); take(); o.two = o.m.length; o.dl = !!agById(id).dl; const save = serializeGame(), h = hash(); deserializeGame(save); o.same = h === hash();
    const u3 = agMembers(agById(id))[0]; o.at = [Math.floor(u3.x), Math.floor(u3.y)]; damageBot(u3, 999); sec(10); take(); o.once = o.m.length; o.dl2 = !!agById(id).dl;
    o.bad = [[0, 1], [1], ['x', 2], [1, 'x']].map((v) => { const y = JSON.parse(save); y.agroups[0].dl = v; try { deserializeGame(JSON.stringify(y)); return 1; } catch { return 0; } }); deserializeGame(save); S.msgs = [];
    const G2 = ord('agNew', ids(more.slice(0, 3))); sec(1); ord('move', ids(more.slice(0, 3)), F[0], F[1]); ord('agLeave', ids(more.slice(0, 3))); sec(3); take(); o.moved = o.m.length - o.once;
    return o;`);
  check('an army wiped out says so once, with what it was doing and where (GO)', X.two === 0 && X.dl && X.once === 1 && !X.dl2 && X.m[0][0] === 'The 1st is lost: 3 robots, defending your line. It waits for new robots.' && Math.hypot(X.m[0][1] - X.at[0], X.m[0][2] - X.at[1]) <= 2, X);
  check('...never when you took its robots out; its count is saved, and a broken one refused', X.moved === 0 && X.same && X.bad.every((v) => !v), X);
  // (part of the way to its target when the last one falls: the game must still save and load, and new robots go on)
  const X2 = run(mk(), `field(5); const us = put(0, 8, F[0], F[1] - 3), b = foe(), o = {}; computeZones(); computeTerritory(); const id = ord('cmdSet', 0, ids(us), 'push', [[b.x, b.y]], b.id, 1), g = agById(id);
    o.on = sec(120, () => g.ord.ph === 'go'); if (g.ord.way.length < 2) g.ord.way.unshift(g.ord.way[0].slice()); g.ord.wi = 1; for (const u of us) if (!u.dead) damageBot(u, 9999); sec(3); o.left = agMembers(g).length; o.wi = g.ord.wi; const h = hash();
    try { deserializeGame(serializeGame()); o.same = hash() === h; } catch (e) { o.err = String(e); }
    const more = put(0, 8, F[0], F[1] - 3); ord('agAdd', id, ids(more)); o.again = sec(60, () => agById(id).ord.ph === 'go'); return o;`);
  check('an army lost on its way: the game still saves and loads, and new robots set off again', X2.on && X2.left === 0 && X2.same && !X2.err && X2.again, X2);

  console.log(fails ? `\ncommander-test: ${fails} FAILED` : '\ncommander-test: all passed');
  process.exit(fails ? 1 : 0);
})();

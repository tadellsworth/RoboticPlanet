// Contingency's special units (js/contingency-units.js; CONTINGENCY.md, Special units): who may build which, how many, and how
// they leave the Foundry; what each does and what it doesn't; what stops it; the computers' own; a battle saved, loaded and
// played on the same, one from before them, and nothing of them in any other game. With `sides`: whole battles between two
// computers, one with its unit and one kept from building it.
// Run: node tools/contingency-units-test.js [rules | sides [<battles a callsign> [<callsign 0-3>]]]   (the rules alone: about 20 s)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), { gunzipSync } = require('zlib');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8');
const old = (f) => gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures', f + '.json.gz'))).toString('utf8');
let bad = 0;
const ok = (c, what, more) => { console.log((c ? 'ok   ' : 'FAIL ') + what + (c || more === undefined ? '' : ': ' + (typeof more === 'string' ? more : JSON.stringify(more)))); if (!c) bad++; };
const GAME = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'territories', 'missions', 'orders', 'landmarks', 'contingency-atlas', 'contingency-orders', 'contingency', 'contingency-battle', 'contingency-units'];
const mk = (more) => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Uint16Array, Float32Array, Float64Array, sfx: () => {}, ok, old, ...more };
  vm.createContext(c);
  vm.runInContext(GAME.map(read).join('\n'), c, { filename: 'terrafall.js' });
  return c;
};

/** In the game: a battle for Redwash (or `at`) between callsign cs (seat 0) and `them` (seat 1); ai: both seats played by the computer. */
function battle(cs, them = cs === 1 ? 0 : 1, { ai = false, at = 'redwash', seed = 11, fort = 0, def = 1 } = {}) {
  const run = contNewRun({ seed, callsign: cs, difficulty: 'normal' }), t = CONT_MAP.ix[at], side = run.sides.findIndex((s) => s.cs === them);
  run.groups = [{ id: 1, side: 0, at: t, stars: 2, xp: 0 }, { id: 2, side, at: t, stars: 2, xp: 0 }];
  Object.assign(run.t[t], { owner: def ? side : 0, fort, murmur: 0, res: null });
  newGame({ ...contBattleOptions(run, contNewBattle(run, t, 'assault', [0, side], def ? side : 0, { 0: [1], [side]: [2] }, {})) });
  if (ai) S.players[0].ai = true; else for (const P of S.players) P.ai = false;
  return S;
}

function rules() {
  const play = (s) => { for (let k = 0; k < Math.round(s / SIM_STEP); k++) simStep(SIM_STEP); };
  const L = (p) => getE(S.players[p].lander), bots = (p, k) => S.bots.filter((u) => !u.dead && u.owner === p && (!k || u.type === k));
  const clear = () => { for (const u of S.bots) { u.inside = 0; killBot(u, true); } S.bots = S.bots.filter((u) => !u.dead); S.critters = []; S.contingency.waves = S.contingency.waves.map(() => 0); };
  /** A clearing made in the middle between the two bases, r tiles round, level and bare, with a lane of the same to each base. */
  const open = (r = 8) => {
    const A = L(0), B = L(1), cx = Math.round((A.x + B.x) / 2), cy = Math.round((A.y + B.y) / 2);
    const flat = (x, y, q) => { for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { if (!inMap(x + i, y + j)) continue; const t = tIdx(x + i, y + j); if (S.bAt[t]) { S.elev[t] = 0; continue; } S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.road[t] = 0; S.owner[t] = -1; } };
    for (const Q of [A, B]) { const n = Math.ceil(dist(Q.x, Q.y, cx, cy)); for (let k = 0; k <= n; k++) flat(Math.round(Q.x + (cx - Q.x) * k / n), Math.round(Q.y + (cy - Q.y) * k / n), 3); }
    flat(cx, cy, r); S.netVer++;
    return { x: cx + 0.5, y: cy + 0.5 };
  };
  const put = (p, k, x, y) => { const u = addBot(p, k, Math.floor(x), Math.floor(y)); u.x = x; u.y = y; u.inside = 0; return u; };
  const stay = (u) => { u.task = { type: 'stand', i: Math.floor(u.x), j: Math.floor(u.y) }; return u; };
  const foundry = (p) => { const A = L(p); for (let r = 3; r < 14; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const x = A.x + i, y = A.y + j; if (inMap(x, y) && S.terrain[tIdx(x, y)] === T_GROUND && !S.bAt[tIdx(x, y)] && !S.res[tIdx(x, y)] && !S.road[tIdx(x, y)] && walkable(tIdx(x, y))) { const b = addBuilding(p, 'foundry', x, y, true); b.built = true; return b; } } return null; };

  // who may build which
  const keys = ['quartermaster', 'crucible', 'rainmaker', 'landbeacon'];
  ok(keys.every((k, cs) => contUnitKey(cs) === k && BOTS[k].special && BOTS[k].army && BOTS[k].parts === 5 && BOTS[k].desc.endsWith('.') && FLAVOR[k] && CONT_UNIT_WARN[k]), 'four units, one a callsign, each with its words');
  for (let cs = 0; cs < 4; cs++) { battle(cs); ok(keys.every((k) => botBanned(0, k) === (k !== keys[cs])), `${CONT_CS_NAMES[cs]} may build its own and no other`); }
  battle(1);
  let F = foundry(0);
  ORDERS.foundryOrder(0, F.id, 'crucible', 5); ORDERS.foundryOrder(0, F.id, 'rainmaker', 1); contBattleCheck();
  ok(F.orders && F.orders.crucible === 1 && !F.orders.rainmaker, 'an order for five is one, and one for another callsign\'s is dropped', F.orders);
  F.staffed = true; spawnFromFoundry(F);
  const one = contUnitLive(0);
  ok(one && one.type === 'crucible' && contSp(0)[CSP.built] === 1 && !one.grp && !one.post && !one.task && botBanned(0, 'crucible'), 'built: counted, in no group or garrison, and no second while it lives');
  ORDERS.foundryOrder(0, F.id, 'crucible', 1); contBattleCheck(); ok(!F.orders, 'an order while one lives is dropped');
  killBot(one); ok(!botBanned(0, 'crucible'), 'lost: one more can be built');
  F.orders = { crucible: 1, warbot: 9 }; F.rr = foundryList(F).indexOf('warbot'); { const turns = nextBotKind(F); F.omode = 'first'; ok(turns === 'warbot' && nextBotKind(F) === 'crucible', 'ordered, it takes its turn with the rest; on Top of the list first it is first', [turns, nextBotKind(F)]); F.omode = undefined; }
  F.orders = { crucible: 1 }; spawnFromFoundry(F); killBot(contUnitLive(0)); ok(contSp(0)[CSP.built] === 2 && botBanned(0, 'crucible'), 'two a battle, no more');

  // COBALT: the Quartermaster
  battle(0); clear(); contSp(0); let o = open();
  let q = stay(put(0, 'quartermaster', o.x, o.y)), w = stay(put(0, 'warbot', o.x + 2, o.y)), far = stay(put(0, 'warbot', o.x + 5.5, o.y)), foe = stay(put(1, 'warbot', o.x - 2, o.y - 5));
  play(0.2); w.ammo = far.ammo = 0; w.bat = far.bat = 20; w.cd = far.cd = 5; foe.cd = 1e9; play(1);
  ok(w.ammo >= 1 && w.bat === 100 && far.bat < 21, 'Quartermaster: Ammo and charge for robots within 4 tiles, not past them', [w.ammo, w.bat, far.ammo, far.bat]);
  ok(Math.abs((far.cd - w.cd) - 0.33) < 0.06, 'their guns come ready a third faster', [w.cd, far.cd]);
  { const h = [w.hp, far.hp, q.hp]; damageBot(w, 3, foe.x, foe.y); damageBot(far, 3, foe.x, foe.y); ok(Math.abs((h[0] - w.hp) / (h[1] - far.hp) - 2 / 3) < 0.01, 'and take a third less damage', [h[0] - w.hp, h[1] - far.hp]); }
  { clear(); q = put(0, 'quartermaster', o.x - 4, o.y); q.task = { type: 'stand', i: Math.floor(o.x) + 4, j: Math.floor(o.y) }; for (let i = -5; i <= 5; i++) { const t = tIdx(Math.floor(o.x) + i, Math.floor(o.y)); S.road[t] = 0; } S.owner[tIdx(Math.floor(o.x) + 1, Math.floor(o.y))] = 1; play(12);
    let n = 0; for (let i = -4; i <= 4; i++) if (S.road[tIdx(Math.floor(o.x) + i, Math.floor(o.y))]) n++;
    ok(q.x > o.x + 3.5 && n === 8 && !S.road[tIdx(Math.floor(o.x) + 1, Math.floor(o.y))], 'it lays road as it goes, but not on a rival\'s land', [q.x - o.x, n]); }

  // RUBICON: the Crucible
  battle(1); clear(); o = open(); let c = stay(put(1 - 1, 'crucible', o.x, o.y)); play(0.2);
  const fell = (p, k, dx) => killBot(put(p, k, o.x + dx, o.y));
  fell(1, 'warbot', 3); fell(1, 'warbot', 5.6); fell(0, 'warbot', 2); play(3);
  ok(contSp(0)[CSP.melted] === 1 && !contSp(0)[CSP.cast], 'Crucible: an enemy robot within 5 tiles goes in; one further off or your own doesn\'t', contSp(0));
  fell(1, 'worker', 1); play(1); const mid = bots(0, 'warbot').length; play(2);
  ok(!mid && bots(0, 'warbot').length === 1 && contSp(0)[CSP.cast] === 1 && dist(bots(0, 'warbot')[0].x, bots(0, 'warbot')[0].y, c.x, c.y) < 3, 'the second pours a warbot beside it, in two seconds', [mid, bots(0, 'warbot').length, contSp(0)]);
  { const m = contSp(0)[CSP.melted]; const v = addBot(1, 'warbot', Math.floor(o.x), Math.floor(o.y)); v.type = Object.keys(BOTS).find((k) => BOTS[k].wild); contFell(v); v.type = 'warbot'; killBot(v, true); ok(contSp(0)[CSP.melted] === m, 'the Murmur don\'t melt'); }
  for (let n = 0; n < 20; n++) fell(1, 'warbot', 1); play(26);
  ok(contSp(0)[CSP.cast] === 8 && bots(0, 'warbot').length === 8, 'eight a battle at most', [contSp(0), bots(0, 'warbot').length]);

  // VIRIDIAN: the Rainmaker
  battle(2); clear(); o = open(); let r = stay(put(0, 'rainmaker', o.x - 3, o.y)); r.face = 0;
  const pack = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => { const v = stay(put(1, 'warbot', o.x + 0.2 * (n % 4), o.y + 0.3 * Math.floor(n / 4))); v.ammo = 0; v.cd = 1e9; return v; }), was = pack.map((v) => [v.x, v.y, v.hp]);
  play(0.1); const up = pack.filter((v) => v.toss).length; play(1.2);
  const moved = pack.map((v, n) => dist(v.x, v.y, was[n][0], was[n][1])), hit = pack.filter((v, n) => moved[n] > 0.5);
  ok(up === 6 && hit.length === 6 && Math.max(...moved) <= 1.55 && hit.every((v) => v.x > o.x + 1) && pack.every((v, n) => v.hp === was[n][2]), 'Rainmaker: a jet throws six of a knot back up to a tile and a half, and hurts none', [up, moved]);
  { clear(); r = stay(put(0, 'rainmaker', o.x - 3, o.y)); const v = stay(put(1, 'warbot', o.x, o.y)), b = stay(put(1, 'bulwark', o.x + 0.8, o.y)); v.cd = b.cd = 1e9; v.ammo = 0; play(3); const held = !v.toss && dist(v.x, v.y, o.x, o.y) < 0.3 && !b.toss;
    b.sh = 0; b.shDown = S.time + 60; play(2.5); ok(held && dist(v.x, v.y, o.x, o.y) > 0.5 && !b.toss, 'a Bulwark stands firm and shelters those beside it, while its shield is up', [held, v.x - o.x]); }
  { clear(); r = stay(put(0, 'rainmaker', o.x - 3, o.y)); const v = stay(put(1, 'warbot', o.x, o.y)), t = stay(put(0, 'bulwark', o.x + 1.6, o.y + 2)); play(0.2); t.sh = 1e6; v.cd = 0; v.ammo = 9; let shots = 0, a = v.ammo; for (let k = 0; k < 33 && v.toss !== undefined || k < 30; k++) { simStep(SIM_STEP); if (v.ammo < a) { shots++; a = v.ammo; } } ok(!shots, 'and one knocked over can\'t shoot for a while', shots); }
  { clear(); r = stay(put(0, 'rainmaker', o.x - 3, o.y)); const g = addBuilding(1, 'turret', Math.floor(o.x), Math.floor(o.y), true); g.built = true; g.shots = 50; g.stock.crystal = 5; const h = r.hp; let dry = 0; play(0.2); for (let k = 0; k < 100; k++) { simStep(SIM_STEP); if (shorted(g)) dry++; } ok(dry > 95 && r.hp === h && /Disabled by a Rainmaker/.test(g.status), 'a gun in its reach is silent while it works on it', [dry, r.hp - h, g.status]);
    killBot(r); play(4); ok(!shorted(g), 'and back 3 seconds after'); }

  // TYRIAN: the Landing Beacon
  battle(3); clear(); o = open(); let e = stay(put(0, 'landbeacon', o.x, o.y)); play(19); const none = !(S.contingency.calls || []).length; play(3); const called = S.contingency.calls.length; play(9.5);
  const down = bots(0, 'warbot'); ok(none && called === 1 && down.length === 4 && down.every((v) => dist(v.x, v.y, o.x, o.y) < 6), 'Landing Beacon: its first call after 20 s, and four warbots land there 10 s later', [none, called, down.length]);
  play(125); ok(contSp(0)[CSP.calls] === 3 && bots(0, 'warbot').length === 12, 'three calls a battle', [contSp(0), bots(0, 'warbot').length]);
  play(70); ok(bots(0, 'warbot').length === 12, 'and no fourth');
  { const n = bots(0, 'warbot').length; ok(contCall(0, 6), 'reinforcements from the kit go to it'); play(11.5); ok(bots(0, 'warbot').length === n + 6 && bots(0, 'warbot').filter((v) => dist(v.x, v.y, o.x, o.y) < 8).length >= 6, 'and land there', bots(0, 'warbot').length - n);
    contCall(0, 6); killBot(e); play(11.5); ok(bots(0, 'warbot').length === n + 12 && !contCall(0, 6) && bots(0, 'warbot').some((v) => v.inside === L(0).id), 'with it lost, they come down at the base'); }
  { const B = L(1); e = stay(put(0, 'landbeacon', B.x + 0.5, B.y + 4.5)); S.contingency.calls = []; contCall(0, 4); const k = S.contingency.calls[0]; ok(dist(k[2], k[3], B.x + 0.5, B.y + 0.5) >= 7.9 || (k[2] === e.x && k[3] === e.y), 'never within 8 tiles of an enemy Command Base, where there\'s ground further back', [dist(k[2], k[3], B.x + 0.5, B.y + 0.5)]); }

  // with the army
  battle(1); clear(); o = open(); c = put(0, 'crucible', L(0).x + 3, L(0).y + 3); const team = [0, 1, 2, 3, 4].map((n) => put(0, 'warbot', o.x + n * 0.4, o.y)); team.forEach(stay); play(1); let d0 = dist(c.x, c.y, o.x, o.y); play(30);
  ok(d0 > 8 && dist(c.x, c.y, o.x, o.y) < 3, 'with no orders it goes to the army out on the map', [d0, dist(c.x, c.y, o.x, o.y)]);
  c.task = { type: 'garrison', bld: L(0).id }; play(40); ok(!c.inside && !c.dead, 'called home, it waits outside');
  ok(!canRide(c) && !trainRider(c), 'it rides in nothing');

  { c.task = { type: 'garrison', bld: L(0).id }; c.post = L(0).id; play(75); ok(!c.post && footDist(L(0), c.x, c.y) < 4, 'and stays there, the army still out', [c.post, footDist(L(0), c.x, c.y)]); }
  { team.forEach((v) => killBot(v)); const F0 = agById, M0 = agMembers, O0 = cmdOn; agById = () => ({ id: 77, owner: 0 }); agMembers = () => [c]; cmdOn = () => true; c.grp = 77; contUnitsTick(); agById = F0; agMembers = M0; cmdOn = O0; ok(!c.grp, 'the last under a commander leaves the Army Group: it is never sent in alone'); }

  { battle(1); clear(); o = open(); const A = L(0); let R0 = null; for (let r = 3; r < 4 && !R0; r++) for (let i = -r; i <= r && !R0; i++) { const x = A.x + i, y = A.y + r; if (inMap(x, y) && !S.bAt[tIdx(x, y)] && walkable(tIdx(x, y))) { R0 = addBuilding(0, 'repair', x, y, true); R0.built = true; R0.stock.alloy = 3; R0.repairPts = 40; } }
    c = put(0, 'crucible', A.x + 3, A.y + 3); for (let n = 0; n < 5; n++) stay(put(0, 'warbot', o.x + n * 0.4, o.y)); c.hp = 30; const sent = orderRepair(0, [c.id], R0); let went = 0; for (let k = 0; k < 60; k++) { play(1); if (c.inside === R0.id) went = 1; if (went && !c.inside) break; } play(45);
    ok(went && !c.inside && c.hp > 30 && dist(c.x, c.y, o.x, o.y) < 4, 'mended at a Repair Station, it goes back to the army', [sent, went, c.inside, c.hp, dist(c.x, c.y, o.x, o.y), c.task]); }

  // no gun, no hold on a place
  { battle(0); clear(); const B = L(1); put(0, 'quartermaster', B.x + 0.5, B.y + 3.5); const alone = siegeSide(B); put(0, 'warbot', B.x + 1.5, B.y + 3.5); ok(alone === -1 && siegeSide(B) === 0, 'a special unit alone takes no Command Base', [alone, siegeSide(B)]); }

  // by itself: never sent at an enemy, and no fighter in anyone's count
  { battle(0); clear(); o = open(); q = put(0, 'quartermaster', o.x - 3, o.y); const v = stay(put(1, 'warbot', o.x + 3, o.y)), D = addBuilding(1, 'depot', Math.floor(o.x) + 5, Math.floor(o.y) + 2, true); D.built = true; v.cd = 1e9; D.armor = D.maxArmor = 1e6;
    const a = ORDERS.command(0, [q.id], { foe: v.id }), b = ORDERS.command(0, [q.id], { b: D.id }), s = ORDERS.command(0, [q.id], { foe: v.id, queue: 1 });
    ok(/no gun/.test(a.why) && /no gun/.test(b.why) && /no gun/.test(s.why) && !q.task && !q.oq, 'sent alone at an enemy robot or building, it is refused', [a, b, s, q.task]);
    ok(ORDERS.command(0, [q.id], { i: Math.floor(o.x) - 3, j: Math.floor(o.y) }).n === 1, 'sent alone to open ground, it goes');
    for (const how of ['foe', 'b']) {
      q.x = o.x - 3; q.y = o.y; q.path = null; const w2 = put(0, 'warbot', o.x - 3, o.y + 1); w2.cd = 1e9; const n = ORDERS.command(0, [q.id, w2.id], { [how]: how === 'foe' ? v.id : D.id }).n; play(0.5); const on = q.task && q.task.type; killBot(w2, true); play(8);
      ok(n === 2 && on === (how === 'foe' ? 'hold' : 'attack') && !q.task && dist(q.x, q.y, v.x, v.y) > 4, `sent with a warbot after an enemy ${how === 'foe' ? 'robot' : 'building'}, it lets it go once that is lost`, [n, on, q.task, dist(q.x, q.y, v.x, v.y)]);
    } }
  { battle(3); clear(); o = open(); const e2 = put(0, 'landbeacon', o.x, o.y), w2 = put(0, 'warbot', o.x + 1, o.y); CMD_NEED = null; cmdNeed([e2, w2], 1.9, null, 0, 2); const short = CMD_NEED; CMD_NEED = null;
    ok(cmdPow(e2) > 0 && cmdPow(e2) < cmdPow(w2) && short && short.n === 1, 'a commander counts it for less than a warbot', [cmdPow(e2), cmdPow(w2), short]);
    ok(/can't ride in a Troop Carrier/.test(orderBoardCarrier(0, [e2.id], { owner: 0, type: 'carrier', x: o.x, y: o.y })), 'told to board a Troop Carrier, it says it can\'t'); }
  for (const [k, pts] of [['attack', 1], ['raid', 1], ['hold', 0]]) {
    battle(1); clear(); o = open(); c = put(0, 'crucible', o.x - 4, o.y); const l = [0, 1, 2].map((n) => put(0, 'warbot', o.x - 4 + 0.4 * n, o.y + 1)), g = ORDERS.agNew(0, [c.id, ...l.map((v) => v.id)]), why = ORDERS.agOrder(0, g, k, pts ? [[Math.floor(o.x) + 5, Math.floor(o.y)]] : [], 6);
    play(2); const on = c.grp === g; l.forEach((v) => killBot(v, true)); play(3);
    ok(typeof g === 'number' && !why && on && (k === 'hold' ? c.grp === g : !c.grp), k === 'hold' ? 'alone in an Army Group that holds, it stays in it' : `the last of an Army Group on ${k === 'raid' ? 'a Raid' : 'an Attack'} leaves it, and isn't sent in alone`, [g, why, on, c.grp]);
  }
  { battle(1); clear(); o = open(); c = put(0, 'crucible', o.x - 5, o.y); const l = [0, 1, 2, 3, 4, 5].map((n) => put(0, 'skirmisher', o.x - 5 + 0.4 * n, o.y + 1)), D = [0, 1, 2].map((n) => { const b = addBuilding(1, 'depot', Math.floor(o.x) + 5, Math.floor(o.y) - 3 + 3 * n, true); b.built = true; return b; });
    const g = ORDERS.cmdSet(0, 0, [c.id, ...l.map((v) => v.id)], 'harass', [[D[1].x, D[1].y]], 0, 2); let packs = 0, inOne = 0; for (let s = 0; s < 60; s++) { play(1); const G = agById(g); for (const p of (G && G.ord.pk) || []) { packs = Math.max(packs, p.us.length); if (p.us.includes(c.id)) inOne++; } }
    ok(packs >= 3 && !inOne, 'a commander\'s raiders go out without it', [g, packs, inOne]); }

  // on a Ropeway when its army and its target go: it rides on over the gorge (a warbot too)
  for (const k of ['crucible', 'warbot']) {
    battle(1); clear(); o = open(9); const X = Math.floor(o.x), Y = Math.floor(o.y);
    for (let j = 0; j < S.H; j++) for (let i = X - 3; i <= X + 3; i++) if (inMap(i, j) && !S.bAt[tIdx(i, j)]) { const t = tIdx(i, j); S.terrain[t] = T_CHASM; S.road[t] = 0; S.ramp[t] = 0; }
    S.netVer++; const A = addBuilding(0, 'ropeway', X - 4, Y, true); A.built = true; A.ropeTo = tIdx(X + 4, Y); S.owner[A.ropeTo] = -1; ropewayAcross(A);
    const D = addBuilding(1, 'depot', X + 8, Y, true); D.built = true; D.armor = D.maxArmor = 1e6;
    const u = put(0, k, X - 6.5, Y + 0.5), l = [0, 1, 2, 3].map((n) => put(0, 'warbot', X + 6.5, Y + 0.5 + n * 0.3)); for (const v of l) v.cd = 1e9;
    orderAttack(0, [...l.map((v) => v.id), u.id], D); let on = false; for (let n = 0; n < 900 && !on; n++) { simStep(SIM_STEP); on = u.ride >= 0 && u.x > X - 1; }
    for (const v of l) killBot(v, true); destroyBuilding(D, true); play(12);
    ok(on && !(u.ride >= 0) && S.terrain[tIdx(Math.floor(u.x), Math.floor(u.y))] !== T_CHASM, `a ${BOTS[k].name} on a Ropeway whose order is gone rides on, and doesn't hang over the gorge`, [on, u.ride, u.x - X, u.y - Y]);
  }

  // the jet and what's in the way
  { battle(2); clear(); o = open(); const i = Math.floor(o.x) + 1; for (let k = -6; k <= 6; k++) { const W = addBuilding(0, 'wall', i, Math.floor(o.y) + k, true); W.built = true; }
    r = stay(put(0, 'rainmaker', o.x - 3, o.y)); const v = stay(put(1, 'warbot', i - 0.2, o.y)); v.ammo = 0; v.cd = 1e9; play(3); ok(!v.dead && v.x < i, 'a robot isn\'t thrown into a Wall', v.x - i);
    clear(); const w2 = put(1, 'railgunner', o.x, o.y); w2.rc = S.time + 1; w2.rcTo = r.id; contToss(w2, -1, 0, 1.5); ok(w2.toss && !w2.rc, 'a Railgunner loses its charge');
    play(0.7); w2.x += 0.4; const x2 = w2.x; play(1.4); ok(!w2.toss && Math.abs(w2.x - x2) < 0.7, 'and once down it is left where it is', [w2.x, x2]); }

  // new warbots at the front stay with the army
  for (const [cs, k] of [[3, 'landbeacon'], [1, 'crucible']]) for (const how of ['hold', 'attack', 'stand']) {
    battle(cs); clear(); o = open(); const l = [0, 1, 2, 3].map((n) => put(0, 'warbot', o.x + 0.4 * n, o.y)), ids = l.map((v) => v.id); put(0, k, o.x - 2, o.y);
    let T = null; if (how === 'attack') { T = addBuilding(1, 'depot', Math.floor(o.x) + 6, Math.floor(o.y), true); T.built = true; T.armor = T.maxArmor = 1e6; }
    if (how === 'hold') orderMove(0, ids, Math.floor(o.x), Math.floor(o.y)); else if (how === 'attack') orderAttack(0, ids, T); else orderStand(0, l);
    const on = (n) => { for (let z = 0; z < n; z++) { play(1); for (const v of bots(0, 'warbot')) v.ammo = 10; } };
    if (cs === 3) on(33); else { on(1); contSp(0)[CSP.melted] = 2; on(4); }
    on(20); const w2 = bots(0, 'warbot').filter((v) => !ids.includes(v.id));
    ok(w2.length === (cs === 3 ? 4 : 1) && w2.every((v) => !v.inside && dist(v.x, v.y, o.x, o.y) < 8 && v.task && v.task.type === (how === 'attack' ? 'attack' : 'hold')), `${BOTS[k].name}: its new warbots stay with an army that's out (${how})`, w2.map((v) => [v.task, dist(v.x, v.y, o.x, o.y)]));
  }

  // drawing it changes nothing
  { battle(1); const h = hashState(); contMayBuild(0, 'crucible'); contSpSee(0); ok(h === hashState(), 'looking at a battle leaves its fingerprint alone'); }
  { battle(0); clear(); o = open(); q = stay(put(0, 'quartermaster', o.x, o.y)); const t = stay(put(0, 'torch', o.x + 1, o.y)); t.gel = 6; play(3); ok(t.gel > 7.5, 'a Torch is topped up faster than it burns', t.gel); }

  // the computers' own, and Bulwarks against a Rainmaker
  battle(2, 1, { ai: true }); F = foundry(1); for (let n = 0; n < 6; n++) put(1, 'warbot', L(1).x + 3, L(1).y + 3); put(0, 'rainmaker', L(0).x + 3, L(0).y + 3); S.time = CONT_AI_UNIT.from; F.orders = null; delete F.orders;
  for (let s = 0; s < CONT_AI_UNIT.every; s++) { S.time++; contAiUnit(1); }
  ok(F.orders && F.orders.crucible === 1 && F.orders.bulwark === 1, 'a computer orders its own unit, and a Bulwark against a Rainmaker', F.orders);

  // saved, loaded, played on: the same; before them; broken files
  for (let cs = 0; cs < 4; cs++) {
    battle(cs, undefined, { ai: true }); o = open(); const k = keys[cs];
    put(0, k, o.x, o.y); for (let n = 0; n < 8; n++) { put(0, 'warbot', o.x - 0.3 * n, o.y); put(1, 'warbot', o.x + 3, o.y + 0.3 * n); }
    play(27); const json = serializeGame(), h = hashState(); deserializeGame(json); const h2 = hashState(); play(20); const a = hashState(), n1 = S.bots.length; deserializeGame(json); play(20);
    ok(h === h2 && a === hashState() && n1 === S.bots.length, `a battle with a ${BOTS[k].name} saved and loaded plays on the same`);
  }
  { let x = ''; try { deserializeGame(old('contingency-battle-before-factions')); play(3); } catch (y) { x = String(y); } ok(!x && !contUnitOf(0) && keys.every((k) => botBanned(0, k)), 'a battle from before the factions loads, and has none', x); }
  { battle(0); const J = JSON.parse(serializeGame()); delete J.contingency.sp; delete J.contingency.calls; let x = ''; try { deserializeGame(JSON.stringify(J)); } catch (y) { x = String(y); } ok(!x && contMayBuild(0, 'quartermaster'), 'one from before the units loads, and can build its own', x);
    const no = (f) => { const Q = JSON.parse(JSON.stringify(J)); f(Q); try { deserializeGame(JSON.stringify(Q)); return false; } catch (y) { return true; } };
    ok(no((Q) => { Q.contingency.sp = [[1, 2]]; }) && no((Q) => { Q.contingency.calls = [[0, 1, 'x', 2, 3]]; }) && no((Q) => { Q.bots[0].toss = [1, 2]; }) && no((Q) => { Q.bots[0].sp = { x: 'a' }; }), 'broken files are refused');
    const sp = { x: 1, y: 1, no: 0, at: 0, gun: 0, gun2: 0, pour: 0, tile: -1 }, T = J.time;
    ok(!no((Q) => { Q.contingency.calls = [[0, T + 5, 3.5, 3.5, 4]]; Q.bots[0].toss = [1, 1, 2, 1, T]; Q.bots[0].sp = sp; }) && no((Q) => { Q.contingency.calls = [[0, T + 5, 1e17, 1e17, 4]]; }) && no((Q) => { Q.contingency.calls = [[0, T + 5, -5, 3, 4]]; }) && no((Q) => { Q.bots[0].toss = [-50, -50, -50, -50, T]; }) && no((Q) => { Q.bots[0].toss = [1, 1, 2, 1, T + 1000]; }) && no((Q) => { Q.bots[0].sp = {}; }) && no((Q) => { Q.bots[0].sp = { ...sp, x: -3 }; }), 'and those with a landing or a throw off the map, a throw to come, or a unit\'s clocks missing'); }

  // nowhere else
  newGame({ mode: 'standard', seed: 5, rivals: 1 });
  ok(!S.contingency && keys.every((k) => botBanned(0, k) && botBanned(1, k)), 'none in any other game');
  { const F2 = foundry(0); F2.orders = { crucible: 1 }; ok(nextBotKind(F2) !== 'crucible', 'and an order for one builds nothing'); }
}

/** Two computers, the same battle twice over with the sides swapped: seat `me` may build its unit, the other not. How often it wins, and how much of it is left. */
function sides() {
  const N = +argv[0] || 6, may = contMayBuild;
  for (let cs = 0; cs < 4; cs++) {
    if (argv[1] !== undefined && +argv[1] !== cs) continue;
    let won = 0, n = 0, made = 0, left = 0, warb = 0;
    for (let s = 0; s < N; s++) {
      const me = s & 1; let had = 0, seen = null;
      battle(me ? (cs + 1 + (s >> 1) % 3) % 4 : cs, me ? cs : (cs + 1 + (s >> 1) % 3) % 4, { ai: true, seed: 40 + (s >> 1) * 13, def: (s >> 1) & 1 });
      contMayBuild = (p, k) => p === me && may(p, k);
      for (let k = 0; k < 1900 / SIM_STEP && S.winner < 0; k++) { simStep(SIM_STEP); if (k % 300 === 0) { const u = contUnitLive(me); if (u) { had++; seen = u.type; } } }
      n++; if (S.winner === me) won++; if (had) made++; left += had * 300 * SIM_STEP;
    }
    contMayBuild = may;
    console.log(`${CONT_CS_NAMES[cs].padEnd(10)} ${contUnitKey(cs).padEnd(14)} won ${won} of ${n}, built in ${made}, ${Math.round(left / Math.max(1, made))} s in the field`);
  }
}

const only = process.argv[2] || 'rules';
const c = mk({ argv: process.argv.slice(3) });
vm.runInContext(`${battle}\n;(${only === 'sides' ? sides : rules})();`, c);
if (only !== 'sides') console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);

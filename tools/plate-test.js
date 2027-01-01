// Headless checks for Plate (js/plate.js; the armor of the Titanium switch), with the real game code. The goods are handed out by the test:
//  1. Who wears it: the six army robots and nobody else; how much each puts on; one Plate each, no more while it has some.
//  2. What a hit takes: a Bulwark's shield first, then Plate, then health; no experience for shooting Plate off.
//  3. Where and when: at a Command Base, a Depot or in a Barracks; not in a Command Base on guard, nor at an Outpost; not with an
//     enemy near, just after a hit, or on ground out of supply; nothing at all with the switch off.
//  4. An army at rest sends its bare robots for it, never more than half at once, and they come back; as many as there is Plate
//     for; not too far; not on the way or in a fight. A person's flag that is no army's too.
//  5. Commanders: how much Plate counts for in weighing a fight; one leaves without those still off for it (and not without those
//     being mended), in every goal that waits for its robots; those off for Plate are not "mending".
//  6. The Plate Mill's goods: Haulers bring it Titanium and Alloy, take its Plate to storage, to a Barracks with bare robots
//     in it, and to a Depot with a supply order; what a Barracks holds stays there.
//  7. Saves in the middle of it all: loaded, the game goes on with the same fingerprint; broken ones are refused.
//  8. Asking what the screen asks changes nothing in the game.
//  9. Sent out of the Command Base (an attack, a flag, an army) robots put it on as they leave; not to guard an Outpost, nor in its
//     defence. One that never stands still gets its own too. What the panels say of the bare ones.
// Run: node tools/plate-test.js   (about a minute)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const FILES = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'caves', 'hubs', 'titanium', 'plate', 'parts', 'juggernaut', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'];
const script = new vm.Script(FILES.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n') + `;(${help.toString()})();`, { filename: 'terrafall.js' });
const mk = () => { const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c); return c; };
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })() ?? null)`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

/* (runs inside the game's own scope) */
function help() {
  /** A quiet two-person game, its robots gone; F open ground on our side, T open ground 17 tiles off it. more: other settings. */
  globalThis.field = (more = {}) => {
    newGame({ shape: 0, seed: 5, size: 3, rough: 1, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, upgrades: 'off', advanced: true, ...more });
    for (const u of S.bots) u.dead = true;
    S.bots = []; for (const b of S.buildings) { b.garrison = []; b.garInc = 0; }
    const L = getE(S.players[0].lander), E = getE(S.players[1].lander), z = S.zone[tIdx(L.x + 1, L.y)] || S.zone[tIdx(L.x, L.y)];
    const open = (i, j, r) => { for (let y = j - r; y <= j + r; y++) for (let x = i - r; x <= i + r; x++) if (!inMap(x, y) || !walkable(tIdx(x, y)) || S.bAt[tIdx(x, y)] || S.zone[tIdx(x, y)] !== z) return false; return true; };
    const spots = [];
    for (let j = 10; j < S.H - 10; j++) for (let i = 10; i < S.W - 10; i++) if (dist(i, j, L.x, L.y) >= 24 && dist(i, j, E.x, E.y) >= 14 && open(i, j, 3)) spots.push([Math.abs(dist(i, j, L.x, L.y) - dist(i, j, E.x, E.y)), i, j]);
    spots.sort((p, q) => p[0] - q[0]);
    for (const [, i, j] of spots) {
      const a = datan2(L.y - j, L.x - i), x = Math.round(i + dcos(a) * 17), y = Math.round(j + dsin(a) * 17);
      if (open(x, y, 3) && findPath(x, y, i, j, undefined, { who: 0 })) { globalThis.T = [i, j]; globalThis.F = [x, y]; break; }
    }
    globalThis.L = L; globalThis.E = E;
    computeZones(); computeTerritory();
  };
  /** n robots of type for player p round (x, y), whole and loaded. */
  globalThis.put = (p, n, x, y, type) => {
    const out = [];
    for (let k = 0; k < 300 && out.length < n; k++) { const a = k * 2.399, r = 0.8 + 0.42 * Math.sqrt(k), i = Math.floor(x + dcos(a) * r), j = Math.floor(y + dsin(a) * r); if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)]) { const u = addBot(p, type || 'warbot', i, j); u.hp = u.maxHp; u.bat = 100; out.push(u); } }
    return out;
  };
  globalThis.build = (type, x, y, stock, p = 0) => { const s = agSpot(x, y) || [x, y], b = addBuilding(p, type, s[0], s[1], true); Object.assign(b.stock, stock || {}); computeZones(); computeTerritory(); return b; };
  globalThis.sec = (s, f) => { const e = S.tick + Math.round(s * 30); while (S.tick < e && S.winner < 0) { simStep(SIM_STEP); if (f && f()) return true; } return false; };
  globalThis.ord = (name, ...a) => applyOrder(0, name, a);
  globalThis.ids = (us) => us.map((u) => u.id);
  globalThis.hash = () => hashState() >>> 0;
  /** An army of robots us on Hold at (x, y). */
  globalThis.army = (us, x, y) => { const id = agNew(us[0].owner, ids(us)), g = agById(id); g.home = { x, y }; g.ord = { k: 'hold', pts: [], at: 0 }; return g; };
  globalThis.trips = (us) => us.filter((u) => !u.dead && u.task && u.task.plate).length;
  globalThis.worn = (us) => us.filter((u) => !u.dead && u.pl > 0).length;
  /** Building b joined by road to building a. */
  globalThis.join = (a, b) => { const r = roadRouteTo(b.owner, b); for (const t of r || []) setRoad(t % S.W, (t / S.W) | 0, true, b.owner); S.roadVer = (S.roadVer || 0) + 1; computeZones(); return roadLinked(a, b); };
}

// 1. Who wears it.
{
  const r = run(mk(), `field(); const D = build('depot', F[0], F[1], { plate: 500 }), wore = [], o = {}; let i = 0;
    for (const t of Object.keys(BOTS)) { let u; try { u = addBot(0, t, D.x + 1, D.y); } catch (e) { continue; } if (!u) continue; i++; u.x = D.x + 1.5; u.y = D.y + 0.5; plateOn(u, D); if (u.pl !== undefined) wore.push([t, u.pl]); }
    o.wore = wore; o.asked = i; o.left = D.stock.plate; const w = S.bots.find((u) => u.type === 'warbot'); plateOn(w, D); w.pl = 1; plateOn(w, D); o.again = [w.pl, D.stock.plate]; return o;`);
  check(`of ${r.asked} kinds of robot the six of the army put on 6 Plate points each, nobody else`, JSON.stringify(r.wore.map((e) => e[0]).sort()) === '["arccaster","bulwark","railgunner","skirmisher","torch","warbot"]' && r.wore.every((e) => e[1] === 6), r);
  check('it takes one Plate from the store each, and none while any is left on', r.left === 494 && r.again[0] === 1 && r.again[1] === 494, r);
}

// 2. What a hit takes.
{
  const r = run(mk(), `field(); const o = {}, [a] = put(0, 1, F[0], F[1]), [s] = put(1, 1, F[0] + 3, F[1]); a.pl = 6;
    vetFiring(s, () => damageBot(a, 4, s.x, s.y)); o.one = [a.pl, a.hp, s.xp || 0]; vetFiring(s, () => damageBot(a, 5, s.x, s.y)); o.two = [a.pl === undefined, a.hp, s.xp || 0]; vetFiring(s, () => damageBot(a, 2, s.x, s.y)); o.three = [a.hp, s.xp];
    const [c] = put(0, 1, F[0], F[1] + 2); c.pl = 6; damageBot(c, 999); o.dead = !!c.dead;
    const [w, v] = put(0, 2, F[0] - 2, F[1] - 2, 'bulwark'); w.pl = 6; simStep(SIM_STEP); w.sh = 5; w.shAim = 0; w.face = 0; w.shDown = -99; const before = [w.sh, w.pl, w.hp];
    const hit = (n) => { SHIELDS.length = 0; if (w.sh > 0) SHIELDS.push(w); damageBot(w, n, w.x + 5, w.y); return [w.sh, w.pl ?? 0, w.hp]; };
    o.sh = [before, hit(3), hit(3), hit(4), hit(4)]; return o;`);
  check('Plate takes the first 6 damage, health the rest', r.one[0] === 2 && r.one[1] === 12 && r.two[0] && r.two[1] === 9 && r.three[0] === 7, r);
  check('no experience for shooting Plate off, only for the health behind it', r.one[2] === 0 && r.two[2] === 3 && r.three[1] === 5, r);
  check('a blow big enough goes through it and kills', r.dead, r);
  const [b, h1, h2, h3, h4] = r.sh;
  check('a Bulwark: the shield first, then its Plate, then its health', h1[0] === 2 && h1[1] === 6 && h2[0] <= 0 && h2[2] === b[2] && h4[1] === 0 && h4[2] < b[2] && h3[2] === b[2], r.sh);
}

// 3. Where and when.
{
  const r = run(mk(), `const o = {}, near = (b) => { const [u] = put(0, 1, b.x + 1, b.y); u.x = b.x + 1.5; u.y = b.y + 0.5; return u; }, ask = (u, b) => { reloadArmy(u, b); return u.pl || 0; };
    field(); const D = build('depot', F[0], F[1], { plate: 50 }), P = build('outpost', F[0] + 3, F[1], { plate: 50, ammo: 20 }), B = build('barracks', F[0] - 3, F[1] + 3, { plate: 50 }); L.stock.plate = 50;
    o.at = [D, P, L].map((b) => ask(near(b), b)); // (beside it)
    const go = (b) => { const u = near(b); u.task = { type: 'garrison', bld: b.id }; return u; }, guard = go(L), post = go(P), bar = go(B); sec(12); o.inside = [guard, post, bar].map((u) => [getE(u.inside) ? getE(u.inside).type : '', u.pl || 0]);
    const [f] = put(1, 1, F[0], F[1] - 8); f.x = D.x + 1.5; const u = near(D); f.y = u.y - 8.9; o.foe = ask(u, D); f.y = u.y - 9.2; o.off = ask(u, D); f.dead = true;
    const h = near(D); h.hurtT = S.time - 7.9; o.hit = ask(h, D); h.hurtT = S.time - 8.1; o.calm = ask(h, D);
    D.stock.plate = 0; o.none = ask(near(D), D); D.stock.plate = 2; D.res.plate = 2; o.promised = ask(near(D), D); return o;`);
  check('put on beside a Depot or the Command Base, not at an Outpost', r.at[0] === 6 && r.at[1] === 0 && r.at[2] === 6, r.at);
  check('in a garrison only in a Barracks: guards in a Command Base or an Outpost get none', JSON.stringify(r.inside) === '[["lander",0],["outpost",0],["barracks",6]]', r.inside);
  check('not with an enemy within 9 tiles, nor within 8 seconds of a hit', r.foe === 0 && r.off === 6 && r.hit === 0 && r.calm === 6, r);
  check('not from an empty store, nor Plate promised to others', r.none === 0 && r.promised === 0, r);
  const c = run(mk(), `field({ victory: 'territories', supply: true }); const o = { sup: !!(S.terr && S.terr.sup) }; const D = build('depot', L.x + 4, L.y + 3, { plate: 50 }), m = ttyOf(tIdx(D.x, D.y)); m.o = 0;
    const ask = () => { const [u] = put(0, 1, D.x + 1, D.y); u.x = D.x + 1.5; u.y = D.y + 0.5; reloadArmy(u, D); return u.pl || 0; };
    m.s = SUP.warn + 1; o.cut = ask(); o.stores = plateStores(0).length; m.s = 0; o.ok = ask(); o.stores2 = plateStores(0).length; return o;`);
  check('not on your side\'s ground that is out of supply', c.sup && c.cut === 0 && c.stores === 0 && c.ok === 6 && c.stores2 === 1, c);
  const f = run(mk(), `field({ advanced: undefined }); const D = build('depot', F[0], F[1], { plate: 50 }), us = put(0, 8, F[0] + 5, F[1]), g = army(us, F[0] + 5, F[1]); let n = 0; sec(20, () => { n = Math.max(n, trips(us)); }); for (const u of us) { u.x = D.x + 1.5; u.y = D.y + 0.5; reloadArmy(u, D); } return [advOn(), worn(us), D.stock.plate, n];`);
  check('with the switch off nobody goes for it or puts it on', !f[0] && f[1] === 0 && f[2] === 50 && f[3] === 0, f);
}

// 4. An army at rest.
{
  const r = run(mk(), `const o = {}; field(); const D = build('depot', F[0], F[1], { plate: 20 }), us = put(0, 11, F[0] + 9, F[1]).concat(put(0, 1, F[0] + 9, F[1] + 2, 'bulwark')), g = army(us, F[0] + 9, F[1]); let most = 0, far = 0;
    o.all = sec(150, () => { most = Math.max(most, trips(us)); return worn(us) === 12; }); o.t = Math.round(S.time); o.most = most; o.left = D.stock.plate; sec(25); o.back = us.filter((u) => u.task && u.task.type === 'hold' && u.task.rally === g.flag && dist(u.x, u.y, rallyById(g.flag).x, rallyById(g.flag).y) < 6 && !u.resume).length; o.used = S.players[0].stats;
    // hit one, so its Plate is gone: it goes for another; one only scratched doesn't
    const [a, b] = us; damageBot(a, 6); damageBot(b, 2); sec(60); o.again = [a.pl, b.pl, D.stock.plate]; o.used = 0;
    // no more off than there is Plate for
    field(); const D2 = build('depot', F[0], F[1], { plate: 2 }), vs = put(0, 12, F[0] + 9, F[1]), g2 = army(vs, F[0] + 9, F[1]); most = 0; sec(60, () => { most = Math.max(most, trips(vs)); }); o.few = [worn(vs), most, D2.stock.plate || 0];
    // too far
    field(); const a3 = put(0, 6, T[0], T[1]), g3 = army(a3, T[0], T[1]); L.stock.plate = 20; let n = 0; const d = dist(T[0], T[1], L.x, L.y); sec(30, () => { n = Math.max(n, trips(a3)); }); o.far = [Math.round(d), n];
    return o;`);
  check(`all 12 of an army 9 tiles from a Depot wear Plate (${r.t} s), never more than half away at once`, r.all && r.most >= 2 && r.most <= 6 && r.left === 8, r);
  check('and they are back on their flag', r.back === 12, r);
  check('one whose Plate was shot off gets another, one with some left doesn\'t', r.again[0] === 6 && r.again[1] === 4 && r.again[2] === 7, r);
  check('no more go than there is Plate for', r.few[0] === 2 && r.few[1] === 2 && r.few[2] === 0, r);
  check('none goes more than 25 tiles for it', r.far[0] > 25 && r.far[1] === 0, r);
  const q = run(mk(), `const o = {}; field(); const D = build('depot', F[0], F[1], { plate: 20 }), us = put(0, 8, F[0] + 8, F[1]), g = army(us, F[0] + 8, F[1]); let n = 0;
    const [f] = put(1, 1, F[0] + 8, F[1] + 7); f.ammo = 0; f.task = { type: 'stand', i: Math.floor(f.x), j: Math.floor(f.y) }; sec(12, () => { f.hp = f.maxHp; n = Math.max(n, trips(us)); }); o.foe = [n, worn(us)]; f.dead = true;
    // on its way: an attack order; none leaves till it is done
    n = 0; ord('agOrder', g.id, 'attack', [[T[0], T[1]]]); o.k = g.ord.k; sec(20, () => { if (!g.ord.done) n = Math.max(n, trips(us)); }); o.way = n;
    // a flag that is no army's
    field(); const D2 = build('depot', F[0], F[1], { plate: 20 }), vs = put(0, 6, F[0] + 8, F[1]); ord('rally', F[0] + 8, F[1], ids(vs)); const R1 = S.rallies.length; if (!R1) { const r = { id: S.nextId++, owner: 0, x: F[0] + 8.5, y: F[1] + 0.5 }; S.rallies.push(r); vs.forEach((u, k) => { u.task = { type: 'hold', rally: r.id, slot: k }; }); }
    n = 0; sec(80, () => { n = Math.max(n, trips(vs)); }); o.flag = [n, worn(vs)]; return o;`);
  check('nobody leaves with an enemy near or on the way to an attack', q.foe[0] === 0 && q.foe[1] === 0 && q.k === 'attack' && q.way === 0, q);
  check('robots round a flag of their own, no army\'s, go for it too, half at a time', q.flag[1] === 6 && q.flag[0] >= 1 && q.flag[0] <= 3, q.flag);
  const z = run(mk(), `field(); const D = build('depot', F[0], F[1], { plate: 20 }), us = put(0, 6, F[0] + 12, F[1]), g = army(us, F[0] + 12, F[1]), o = {}; sec(20, () => trips(us) > 0); const u = us.find((v) => v.task && v.task.plate); o.go = !!u; damageBot(u, 1); simStep(SIM_STEP); o.hit = [u.task && u.task.type, u.pl || 0, !!u.resume];
    sec(30, () => trips(us) > 0); const v = us.find((w) => w.task && w.task.plate); o.go2 = !!v; D.dead = true; removeE(D); simStep(SIM_STEP); o.gone = [v.task && v.task.type]; return o; function removeE(b) { b.stock.plate = 0; }`);
  check('hit on the way, or the store gone: back to the flag', z.go && z.hit[0] === 'hold' && z.hit[1] === 0 && !z.hit[2] && z.go2 && z.gone[0] === 'hold', z);
}

// 5. Commanders.
{
  const r = run(mk(), `const o = {}; field(); const pw = (t, pl) => { const [u] = put(0, 1, F[0], F[1], t), a = cmdPow(u); u.pl = pl; const b = cmdPow(u); u.dead = true; return Math.round((b / a) * 1000) / 1000; }; o.pw = [pw('warbot', 6), pw('warbot', 3), pw('bulwark', 6), pw('skirmisher', 6)]; return o;`);
  check('weighing a fight: a Warbot in Plate counts a fifth more, a Bulwark 8%, a Skirmisher 27%; half of it, half as much', JSON.stringify(r.pw) === '[1.2,1.1,1.08,1.267]', r);
  // An army of 12 given a push while four are off: for Plate, or to refill. All of the rest there (it goes at once), or four of them still coming up (it gathers first).
  const go = (how, goal, apart, off = 4) => run(mk(), `const o = {}; field(); const D = build('depot', F[0] - 14, F[1], { plate: 20, fuel: 50 }), O = build('outpost', F[0], F[1], { ammo: 400 }), foe = build('outpost', T[0], T[1], {}, 1), us = put(0, 12, F[0] + 2, F[1] + 2), g = army(us, F[0] + 2, F[1] + 2), push = '${goal || 'push'}';
    for (const u of us) u.pl = 6; sec(3); const away = us.slice(0, ${off}), says = new Set();
    ${apart ? 'const w = datan2(L.y - F[1], L.x - F[0]); put(0, 4, Math.round(F[0] + dcos(w) * 12), Math.round(F[1] + dsin(w) * 12)).forEach((q, k) => { const u = us[4 + k]; u.x = q.x; u.y = q.y; u.path = null; q.dead = true; }); S.bots = S.bots.filter((u) => !u.dead);' : ''}
    for (const u of away) { delete u.pl; u.resume = { type: 'hold', rally: g.flag, slot: u.task.slot }; u.task = ${how === 'plate' ? "{ type: 'refill', bld: D.id, plate: 1 }" : "{ type: 'refill', bld: D.id }"}; u.path = null; }
    o.r = ord('cmdSet', g.id, ids(us), push, push === 'adv' ? [[T[0], T[1] - 4], [T[0], T[1] + 4]] : [[T[0], T[1]]], 0, 1);
    const t0 = S.time, off = push === 'adv' ? 'adv' : 'go'; o.went = sec(28, () => { ${how === 'plate' ? '' : 'for (const u of away) { u.x = D.x - 3.5; u.y = D.y + 0.5; u.path = null; }'} says.add(g.ord.say); return g.ord.ph === off; }); o.after = Math.round((S.time - t0) * 10) / 10; o.off = trips(us); o.n0 = g.ord.n0; o.says = [...says];
    sec(60); o.home = away.filter((u) => !u.dead && u.task && u.task.type !== 'refill').length; o.worn = away.filter((u) => u.dead || u.pl > 0).length; return o;`);
  const p = go('plate'), m = go('refill');
  check(`a commander sets off at once without the four off for Plate (${p.after} s, ${p.off} away)`, p.went && p.after < 2 && p.off === 4 && p.n0 === 8, p);
  check('and they put it on and come after it', p.home === 4 && p.worn === 4, p);
  check(`with four of twelve off to refill, most are there: it sets off, and those four come after it (${m.after} s)`, m.went && m.after >= 2 && m.after < 10 && m.home === 4, m);
  const half = go('refill', 'push', false, 6);
  check('with six of twelve off to refill it waits for them first', half.says.includes('mend') && (!half.went || half.after > m.after + 5), half);
  const q = go('plate', 'push', true), l = go('plate', 'adv'), l2 = go('refill', 'adv');
  check(`gathering, it waits for those coming up, not for those off for Plate, nor calls them mending (${q.after} s, ${q.off} away)`, q.went && q.after > 2 && q.off >= 1 && q.n0 >= 5 && !q.says.includes('mend'), q);
  check(`the same for a push to a line (${l.after} s, ${l.off} away)`, l.went && l.after < 10 && l.off >= 1 && !l.says.includes('mend') && !l2.went && l2.says.includes('mend'), [l, l2]);
  // Its own care: hurt robots away, it waits, and meanwhile the bare ones go for Plate; at a line held no more than a third.
  const c = run(mk(), `const o = {}; field(); const D = build('depot', F[0] - 7, F[1], { plate: 40 }), O = build('outpost', F[0], F[1], { ammo: 400 }), Q = build('repair', F[0] - 3, F[1] - 3, { alloy: 200 }), foe = build('outpost', T[0], T[1], {}, 1), us = put(0, 12, F[0] + 2, F[1] + 2), g = army(us, F[0] + 2, F[1] + 2);
    put(1, 10, T[0], T[1]).forEach((u) => { u.task = { type: 'stand', i: Math.floor(u.x), j: Math.floor(u.y) }; }); for (const u of us) u.hurtT = S.time - 6; sec(1); for (const u of us.slice(0, 4)) u.hp = 3;
    ord('cmdSet', g.id, ids(us), 'push', [[T[0], T[1]]], 0, 1); let most = 0, early = 0, was = trips(us); o.pre = was; o.went = sec(70, () => { const n = trips(us); if (n > was) { most = Math.max(most, n + us.filter((u) => u.task && u.task.type === 'repair').length); if (S.time - g.ord.t < 3.9) early++; } was = n; return g.ord.ph === 'go'; });
    o.most = most; o.early = early; o.worn = worn(us); o.ph = g.ord.ph;
    field(); const D2 = build('depot', F[0] - 6, F[1], { plate: 40 }), O2 = build('outpost', F[0], F[1], { ammo: 400 }), vs = put(0, 12, F[0], F[1] + 2), g2 = army(vs, F[0], F[1] + 2); o.r2 = ord('cmdSet', g2.id, ids(vs), 'line', [[F[0] + 2, F[1] - 4], [F[0] + 2, F[1] + 4]], 0, 1); most = 0;
    sec(120, () => { most = Math.max(most, trips(vs)); return worn(vs) === 12; }); o.line = [g2.ord.ph, most, worn(vs)]; return o;`);
  check('while it mends for a push, bare robots go for Plate, half of it away at most with the wounded; none in the first seconds', c.went && c.early === 0 && c.worn >= 4 && c.most <= 6 && c.most >= 2, c);
  check('an army holding a line sends a third at most, till all have theirs', c.line[0] === 'line' && c.line[1] >= 1 && c.line[1] <= 4 && c.line[2] === 12, c);
  // Every goal that waits for its robots: cmdOff is what it counts without.
  const n = run(mk(), `field(); const us = put(0, 5, F[0], F[1]); const o = [cmdOff(us)]; us[0].task = { type: 'refill', bld: 1, plate: 1 }; us[1].task = { type: 'refill', bld: 1 }; o.push(cmdOff(us)); for (const u of us) u.task = { type: 'refill', bld: 1, plate: 1 }; o.push(cmdOff(us)); S.settings.advanced = false; o.push(cmdOff(us)); return o;`);
  check('those off for Plate are left out of the count, one robot at least is kept in it', JSON.stringify(n) === '[0,1,4,0]', n);
}

// 6. The Mill and its goods.
{
  const r = run(mk(), `const o = {}; field(); L.stock.alloy = 60; L.stock.titanium = 40; L.stock.ammo = 40; for (const g of ['cement', 'fiber', 'stone', 'fuel']) L.stock[g] = 40;
    const at = (type, a, b) => { for (let r = a; r <= b; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (Math.max(Math.abs(i), Math.abs(j)) === r) { const c = canPlace(0, type, L.x + i, L.y + j); if (c === true || (c && c.ok)) return [L.x + i, L.y + j]; } return null; };
    S.time = ADV.at + 1; const mk1 = (type, a, b) => { const s = at(type, a, b), B = addBuilding(0, type, s[0], s[1], true); computeZones(); computeTerritory(); o[type] = join(L, B); return B; };
    const M = mk1('platemill', 3, 8), B = mk1('barracks', 4, 9), D = mk1('depot', 6, 12);
    put(0, 3, L.x + 2, L.y + 2, 'worker'); put(0, 5, L.x + 2, L.y + 2, 'hauler');
    const bare = put(0, 4, B.x + 1, B.y + 1); for (const u of bare) u.task = { type: 'garrison', bld: B.id };
    ord('keep', D.id, 'plate', 5); o.keep = D.keep && D.keep.plate; sec(5); o.before = [B.stock.plate || 0, needsOf(B).filter((e) => e[0] === 'plate').length];
    let made = 0; o.done = sec(420, () => { made = Math.max(made, S.players[0].stats.made && S.players[0].stats.made.plate || 0); return worn(bare) === 4 && (D.stock.plate || 0) >= 5; }); o.t = Math.round(S.time - ADV.at); o.worn = worn(bare); o.inn = bare.filter((u) => u.inside === B.id).length; o.D = D.stock.plate; o.st = M.status; o.L = [L.stock.titanium, L.stock.alloy, L.stock.plate || 0];
    sec(60); o.D2 = D.stock.plate; o.want = needsOf(B).filter((e) => e[0] === 'plate').length; ord('keep', B.id, 'plate', 6); o.bk = B.keep && B.keep.plate; o.full = sec(300, () => (B.stock.plate || 0) >= 6); const b0 = B.stock.plate; sec(60); o.stays = [b0, B.stock.plate, supplyOf(B, 'plate')]; ord('keep', B.id, 'plate', 60); o.cap = B.keep.plate; o.lim = [goodTotal(0, 'plate'), M.status]; return o;`);
  check('the Mill, the Barracks and the Depot stand on roads home', r.platemill && r.barracks && r.depot, r);
  check('with no Plate anywhere a Barracks asks for none', r.before[0] === 0 && r.before[1] === 0, r.before);
  check(`Haulers feed the Mill and carry its Plate to the bare robots in the Barracks and to the Depot's order of 5 (${r.t} s)`, r.done && r.keep === 5 && r.worn === 4 && r.inn === 4 && r.D >= 5, r);
  check('once they all wear it the Barracks asks for no more', r.want === 0, r);
  check('a Barracks takes an order for Plate, 12 at most, and Haulers leave there what it holds', r.bk === 6 && r.full && r.stays[1] >= r.stays[0] && r.stays[2] === 0 && r.cap === 12, r);
}

// 7. Saves.
{
  const a = mk(), b = mk();
  const at = (code, cut) => {
    run(a, code); run(a, cut);
    b.J = vm.runInContext('serializeGame()', a); run(b, 'deserializeGame(J);');
    const h = (c) => run(c, 'const o = [hash()]; for (let k = 0; k < 90; k++) { sec(1); o.push(hash()); } const us = S.bots.filter((u) => u.owner === 0 && isArmy(u)); return [o, worn(us), trips(us), us.length];');
    const st = run(a, 'const us = S.bots.filter((u) => u.owner === 0 && isArmy(u)); return [trips(us), worn(us)];'), x = h(a), y = h(b);
    return { st, same: JSON.stringify(x[0]) === JSON.stringify(y[0]), off: x[0].findIndex((v, k) => v !== y[0][k]), x: x.slice(1), y: y.slice(1) };
  };
  const trip = at(`field(); build('depot', F[0], F[1], { plate: 9, fuel: 20 }); const us = put(0, 9, F[0] + 10, F[1]).concat(put(0, 1, F[0] + 10, F[1] + 2, 'torch'), put(0, 1, F[0] + 10, F[1] - 2, 'bulwark')); army(us, F[0] + 10, F[1]);`, 'const us = S.bots.filter((u) => u.owner === 0); sec(60, () => trips(us) >= 2 && worn(us) >= 1); sec(0.5); damageBot(us.find((u) => u.pl > 0), 2.5);');
  check(`a save with robots on their way for Plate and some worn down goes on the same for 90 s (${trip.st[0]} off, ${trip.st[1]} with it on)`, trip.st[0] >= 1 && trip.st[1] >= 1 && trip.same && trip.x[0] > trip.st[1], trip);
  const barr = at(`field(); const B = build('barracks', F[0], F[1], { plate: 3 }); for (const u of put(0, 6, F[0] + 1, F[1] + 2)) u.task = { type: 'garrison', bld: B.id };`, 'const us = S.bots.filter((u) => u.owner === 0); sec(30, () => worn(us) >= 1);');
  check('and so does one of robots putting it on in a Barracks', barr.st[1] >= 1 && barr.same, barr);
  const cmd = at(`field(); build('depot', F[0] - 7, F[1], { plate: 40 }); build('outpost', F[0], F[1], { ammo: 400 }); build('repair', F[0] - 3, F[1] - 3, { alloy: 200 }); build('outpost', T[0], T[1], { ammo: 20 }, 1); const us = put(0, 12, F[0] + 2, F[1] + 2), g = army(us, F[0] + 2, F[1] + 2); sec(1); for (const u of us.slice(0, 4)) u.hp = 3; put(1, 6, T[0], T[1]).forEach((u) => { u.pl = 6; }); ord('cmdSet', g.id, ids(us), 'push', [[T[0], T[1]]], 0, 1);`, 'const us = S.bots.filter((u) => u.owner === 0); sec(40, () => trips(us) >= 2);');
  check('and one under a commander, both sides in Plate', cmd.st[0] >= 2 && cmd.same, cmd);
  const bad = run(mk(), `field(); const D = build('depot', F[0], F[1], { plate: 9 }), us = put(0, 3, F[0] + 6, F[1]), [w] = put(0, 1, F[0] + 6, F[1], 'worker'); army(us, F[0] + 6, F[1]); us[0].pl = 4; sec(20, () => trips(us) > 0);
    const load = (f) => { const o = JSON.parse(serializeGame()), G = o.S || o.game || o; f(G); try { deserializeGame(JSON.stringify(o)); return 'opened'; } catch (e) { return 'refused'; } }, B = (G, id) => G.bots.find((u) => u.id === id), on = us.find((u) => u.task && u.task.plate).id;
    return { ok: load(() => {}), neg: load((G) => { B(G, us[0].id).pl = -1; }), txt: load((G) => { B(G, us[0].id).pl = 'x'; }), much: load((G) => { B(G, us[0].id).pl = 1e6; }), more: load((G) => { B(G, us[0].id).pl = 99; }), stock: ['titanium', 'plate', 'mparts'].map((g) => [-5, 'x', 1e30].map((v) => load((G) => { G.buildings.find((b) => b.id === D.id).stock[g] = v; }))).flat().every((s) => s === 'refused') ? 'refused' : 'opened', worker: load((G) => { B(G, w.id).pl = 6; }), trip: load((G) => { B(G, on).task.plate = 2; }), off: load((G) => { delete G.settings.advanced; }) };`);
  check('a save with Plate that can\'t be is refused, a good one opens', bad.ok === 'opened' && ['neg', 'txt', 'much', 'more', 'stock', 'worker', 'trip', 'off'].every((k) => bad[k] === 'refused'), bad);
}

// 8. The screen only reads.
{
  const go = (look) => run(mk(), `globalThis.goodTag = (g, t) => t; globalThis.ME = 0; field(); const D = build('depot', F[0], F[1], { plate: 9 }), B = build('barracks', F[0] - 3, F[1] - 3, { plate: 1 }), M = build('platemill', F[0] - 5, F[1], {}), us = put(0, 8, F[0] + 8, F[1]), g = army(us, F[0] + 8, F[1]), out = []; for (const u of put(0, 3, B.x + 1, B.y + 1)) u.task = { type: 'garrison', bld: B.id };
    const o = []; for (let k = 0; k < 60; k++) { sec(1, () => { ${look ? 'for (const b of [D, B, M, L]) out.push(platePanel(b, true).length + needsOf(b).length); out.push(plateArmyLine(g).length); for (const u of us) plateBotLine(u);' : ''} }); o.push(hash()); } return [o, out.length, [M, B, D, L].map((b) => platePanel(b, true).join('').replace(/<[^>]*>/g, ' ').replace(/ +/g, ' ').trim()), plateArmyLine(g).replace(/<[^>]*>/g, ''), us.map((u) => plateBotLine(u).replace(/<[^>]*>/g, ' ').trim())[0]];`);
  const a = go(false), b = go(true);
  check('a screen that asks for all of it every step changes nothing in the game', b[1] > 1000 && JSON.stringify(a[0]) === JSON.stringify(b[0]), [a[1], b[1]]);
  console.log('  (it says: ' + JSON.stringify(b.slice(2)) + ')');
}

// 9. Sent out, and what is said of those who stay bare.
{
  // Twelve robots wait in the Command Base with Plate in it; `how` sends them. [in Plate of those sent, of how many, Plate left, in Plate at home]
  const go = (how, more = '') => run(mk(), `field(${more ? more : ''}); L.stock.plate = 20; L.stock.ammo = 60; const us = put(0, 12, L.x + 1, L.y + 2); for (const u of us) { u.task = null; enterBuilding(u, L); } const foe = build('outpost', Math.round(L.x + (F[0] - L.x) * 0.62), Math.round(L.y + (F[1] - L.y) * 0.62), {}, 1), O = build('outpost', L.x + 4, L.y + 3, { ammo: 40 });
    sec(15); const calm = worn(us); let r; ${how}; const out = us.filter((u) => !u.dead && u.inside !== L.id); return { calm, r: r && r.n !== undefined ? r.n : r, on: worn(out), out: out.length, left: L.stock.plate, home: worn(us.filter((u) => u.inside === L.id)) };`);
  const atk = go("r = ord('sendAttack', foe.id, 8)"), flag = go("r = ord('rally', T[0], T[1], 6)"), sel = go("r = orderMove(0, ids(us.slice(0, 5)), T[0], T[1])"), hit = go("r = orderAttack(0, ids(us.slice(0, 5)), foe)");
  check('waiting in the Command Base they stay bare: Plate is for those who go out', atk.calm === 0 && atk.home === 0 && atk.left === 20 - atk.on, atk);
  check(`an attack from the Army panel, a flag, a move and an attack by hand: all who leave wear it (${[atk, flag, sel, hit].map((o) => `${o.on} of ${o.out}`).join(', ')})`, [atk, flag, sel, hit].every((o) => o.out >= 5 && o.on === o.out && o.left === 20 - o.on), [atk, flag, sel, hit]);
  const arm = go("const g = army(us.slice(0, 7), T[0], T[1]); g.size = 7; sec(4); r = agMembers(g).length");
  check(`robots taken into an army set out in it (${arm.on} of ${arm.out})`, arm.out === 7 && arm.on === 7, arm);
  const post = go("r = ord('station', O.id, 4)"), def = go("r = sortieNow(L)"), off = go("r = ord('sendAttack', foe.id, 8)", '{ advanced: undefined }');
  check('not those sent to guard an Outpost, nor those who come out to defend the Command Base, nor with the switch off', post.out === 4 && post.on === 0 && def.on === 0 && off.out >= 5 && off.on === 0 && off.left === 20, [post, def, off]);
  const near = go("const [f] = put(1, 1, L.x + 6, L.y); f.ammo = 0; r = ord('sendAttack', foe.id, 8)");
  check('and not with an enemy within 9 tiles', near.out >= 5 && near.on === 0, near);
  // One whose place lies over a ledge walks to and fro for good.
  const w = run(mk(), `field(); const D = build('depot', F[0], F[1], { plate: 20 }), us = put(0, 8, F[0] + 8, F[1]), g = army(us, F[0] + 8, F[1]), u = us[3]; sec(90, () => { if (u.task && u.task.type === 'hold') u.moved = 1; }); return [worn(us), u.pl || 0];`);
  check('a robot that never stands still at its flag gets its own too', w[0] === 8 && w[1] === 6, w);
  const s = run(mk(), `globalThis.goodTag = (g, t) => t; globalThis.ME = 0; field(); const B = build('barracks', F[0] - 3, F[1] - 3, {}), O = build('outpost', F[0], F[1], { ammo: 40 }), M = build('platemill', F[0] - 5, F[1], {}); L.stock.plate = 9;
    const say = (b) => platePanel(b, true).join(' ').replace(/<[^>]*>/g, ' ').replace(/ +/g, ' ').trim(), o = { empty: say(B) };
    const us = put(0, 9, F[0] + 9, F[1]); for (const u of us.slice(0, 3)) enterBuilding(u, L); for (const u of us.slice(3, 5)) enterBuilding(u, O); us[5].pl = 6; us[6].pl = 6; enterBuilding(us[5], B);
    const g = army(us.slice(6), F[0] + 9, F[1]); return { ...o, full: say(B), mill: say(M), base: say(L), row: typeof plateArmyRow === 'function' ? plateArmyRow(g).replace(/<[^>]*>/g, ' ').replace(/ +/g, ' ').trim() : '' };`);
  check('an empty Barracks says nobody is in it, one whose robots all wear Plate says that', /no warbots in here/.test(s.empty) && /all here have theirs/.test(s.full), s);
  check('the Mill says who waits at home and who stands guard, the Command Base when they put it on, an army\'s own panel how many wear it', /2 of 9/.test(s.mill) && /3 wait in the Command Base: they put Plate on as you send them out/.test(s.mill) && /2 stand guard/.test(s.mill) && /as you send them out/.test(s.base) && /Plate 1 of 3/.test(s.row), s);
}

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);

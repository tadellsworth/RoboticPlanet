// The Warlord's army meets a big band together (aiMuster, aiWalkIn, aiStorm in js/ai.js, goGarrison in js/sim.js; Dec 25 2026), each with the real game code:
//  1. The muster: 14 warbots walking on its Command Base are answered when they are past half way: its army stands at one flag beside the base
//     before they are there, and the base holds. A Commander's comes only once they are 24 tiles out. (Six maps, their average: the last
//     three to come are 10 to 13 tiles out at that second, so one map alone gives 11, 14 or 17, by any change to what the colony builds.)
//  2. A band that only stands past half way keeps it home for no more than about a minute.
//  3. Walking in: a lone warbot on its way to an Outpost with eight enemies about it turns for another fort of its own; ten together go on.
//  4. New warbots aren't sent to that Outpost (goGarrison), and are again once the enemies are gone.
//  5. A storm that has gone in, with 9 left of 30 at a base that takes fewer, stays; with nobody left there it is over; a Commander's goes home.
//     One shot at while it forms up goes in with those together when they are enough, and turns when not.
//  6. A counter-raid that joined the march's flag leaves it standing when it is over. Defenders 20 tiles out count for what a Command Base
//     takes. Robots called home keep the post a person gave them.
//  7. A game saved in the middle of a muster and loaded plays on the same (hashState); damaged notes of it don't keep a save from opening.
// Run: node tools/ai-homeband-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => { const c = { console, sfx: () => {} }; vm.createContext(c); vm.runInContext(source, c); return c; };
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })() ?? null)`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// A duel on open ground. Computer 1 has two Outposts out toward colony 0 (`F` the farther one) and one behind; colony 0 stands idle.
const stage = (level, seed = 9) => {
  const c = mk();
  run(c, `newGame(${JSON.stringify({ seed, mode: 'versus', difficulty: level, style: 'balanced', size: 3, rough: 0, rich: 3, shape: 0, players: 2, events: false, murmur: 'off', humans: [0] })}); S.time = 900; S.players[0].passive = true;`);
  vm.runInContext(`
    var P = S.players[1], L = getE(P.lander), E = getE(S.players[0].lander), D = dist(L.x, L.y, E.x, E.y);
    var spot = (x, y, r = 9) => { let b = null, bd = Infinity; for (let j = Math.floor(y) - r; j <= y + r; j++) for (let i = Math.floor(x) - r; i <= x + r; i++) { if (!inMap(i, j)) continue; const t = tIdx(i, j), d = dist(i, j, x, y); if (d >= bd || S.bAt[t] || !walkable(t) || S.zone[t] !== homeZone(1)) continue; bd = d; b = [i, j]; } return b; };
    var on = (f, side = 0) => spot(L.x + (E.x - L.x) * f - (E.y - L.y) / D * side, L.y + (E.y - L.y) * f + (E.x - L.x) / D * side); // (a spot f of the way from its base to colony 0's, side tiles off that line)
    var fort = (q, n) => { const b = addBuilding(1, 'outpost', q[0], q[1], true); b.stock.ammo = 20; for (let k = 0; k < n; k++) { const u = addBot(1, 'warbot', b.x, b.y); u.ammo = 10; enterBuilding(u, b); } return b; };
    var men = (o, n, q) => { const l = []; for (let k = 0; k < n; k++) { const u = addBot(o, 'warbot', q[0], q[1]); u.x += (k % 4) * 0.2; u.y += ((k >> 2) % 4) * 0.2; u.ammo = 10; l.push(u); } return l; };
    var secs = (n, each) => { for (let k = 0; k < n; k++) { for (let j = 0; j < Math.round(1 / SIM_STEP); j++) simStep(SIM_STEP); if (each && each(k) === false) return; } };
    var flag = (o, q) => { const r = { id: S.nextId++, owner: o, x: q[0] + 0.5, y: q[1] + 0.5 }; S.rallies.push(r); return r; };
    var hold = (l, r) => l.forEach((u, k) => { u.task = { type: 'hold', rally: r.id, slot: k }; });
    var nearBase = (r) => S.bots.filter((u) => !u.dead && u.owner === 1 && isArmy(u) && dist(u.x, u.y, L.x, L.y) <= r).length;
  `, c);
  return c;
};

// ---- 1. The muster
const push = (level, seed) => run(stage(level, seed), `const a = fort(on(0.33, 7), 6), b = fort(on(0.33, -7), 6), c = fort(on(-0.12, 5), 6);
  const foe = men(0, 14, on(0.66)); for (const u of foe) u.task = { type: 'attack', target: L.id }; // (an order, no flag: a flag on its land brings its counter-raid out, aiCounterRaid, with or without the muster)
  const o = { D: Math.round(D), called: null, flag: null, base: 0 };
  secs(110, () => {
    const l = foe.filter((u) => !u.dead).map((u) => dist(u.x, u.y, L.x, L.y)).sort((p, q) => p - q), near = l.length ? l[Math.min(7, l.length - 1)] : Infinity, r = P.homeRally && rallyById(P.homeRally);
    if (o.called === null && (P.muster || P.homeFirst > S.time)) o.called = Math.round(near);
    if (o.flag === null && l.length && l[0] <= 24) o.flag = r ? rallyMembers(r.id).filter((u) => dist(u.x, u.y, L.x, L.y) <= 11).length : 0;
    if (!l.length) return false;
  });
  o.left = foe.filter((u) => !u.dead).length; o.base = L.owner === 1 && !L.dead ? 1 : 0; return o;`);
{
  const w = [9, 1, 2, 3, 4, 5].map((seed) => push('warlord', seed)), h = push('hard'), mean = w.reduce((n, o) => n + (o.flag || 0), 0) / w.length;
  check('a band past half way: the Warlord calls its army then', w.every((o) => o.called !== null && o.called > 26), w);
  check('12 or more on average, and never under 8, stand at its flag by the base when the band is 24 tiles out', mean >= 12 && w.every((o) => o.flag >= 8), { mean, w });
  check('and the base holds, every time', w.every((o) => o.base === 1), w);
  check('a Commander calls only when they are 24 tiles out', h.called !== null && h.called <= 26 && h.flag < 5, h);
}
// ---- 2. A band that only stands there
{
  const r = run(stage('warlord'), `fort(on(0.2, 6), 6); const foe = men(0, 14, on(0.55)); hold(foe, flag(0, on(0.55)));
    let on1 = 0, last = 0; secs(200, (k) => { if (P.muster) { on1++; last = k; } }); return { on1, last, foe: foe.filter((u) => !u.dead).length };`);
  check('a band that comes no nearer keeps the army home for about a minute, not for ever', r.on1 >= 20 && r.last <= 110, r);
}
// ---- 3 and 4. Walking in
const walk = (n, inside = 2) => run(stage('warlord'), `const F = fort(on(0.36), ${inside}), G = fort(on(0.05, 6), 1); L.garrison = [];
  men(0, 8, spot(F.x + (E.x - L.x) / D * 6, F.y + (E.y - L.y) / D * 6)); const l = men(1, ${n}, on(0.12));
  for (const u of l) { u.task = { type: 'garrison', bld: F.id }; F.garInc++; }
  const us = S.buildings.filter((b) => !b.dead && b.owner === 1); aiWalkIn(1, us);
  const o = { over: (P.overrun || []).includes(F.id), on: l.filter((u) => u.task && u.task.bld === F.id).length, inc: F.garInc, G: G.garInc };
  const u = men(1, 1, on(0.12))[0]; goGarrison(u); o.fresh = u.task && u.task.bld === F.id;
  for (const v of S.bots) if (v.owner === 0) v.dead = true;
  aiWalkIn(1, us); o.after = !!P.overrun; return o;`);
{
  const one = walk(1), ten = walk(10);
  check('eight enemies about an Outpost with two in it: it counts as overrun', one.over, one);
  check('a lone warbot on its way there turns for another fort', one.on === 0 && one.inc === 0, one);
  check('ten together go on', ten.on === 10, ten);
  check('a new warbot is not sent there; with the enemies gone it is overrun no more', !one.fresh && !one.after, one);
}
// ---- 5. A storm that has gone in
const storm = (level, left, away) => run(stage(level), `const q = spot(E.x + 2, E.y + 2), r = flag(1, q), l = men(1, ${left}, ${away ? 'on(0.5)' : 'q'}); hold(l, r);
  for (const u of S.bots) if (u.owner === 0 && isArmy(u)) u.dead = true;
  P.march = r.id; P.lastMarch = S.time - 60; P.marchN = 30; P.stormOn = { id: r.id, base: E.id, foe: 0, n: 30, go: 1 };
  aiStorm(1); return { on: !!P.stormOn, flag: !!rallyById(r.id), need: aiTakeNeed(E, aiLevel(1), 0) };`);
{
  const w = storm('warlord', 9), away = storm('warlord', 9, true), h = storm('hard', 9);
  check('9 left of 30 at a base that takes fewer: the storm stays', w.on && w.flag && w.need < 9, w);
  check('none of them left at the base: it is over', !away.on, away);
  check("a Commander's goes home, as before", !h.on, h);
}
// ---- 5b. A storm shot at while it forms up (aiStormFire): 14 of 26 stand at its flag, four just hit
const fire = (def) => run(stage('warlord'), `for (const u of S.bots) if (u.owner === 0 && isArmy(u)) u.dead = true;
  const q = on(0.86), r = flag(1, q), l = men(1, 14, q); hold(l.concat(men(1, 12, on(0.6))), r); if (${def}) men(0, ${def}, spot(E.x + 3, E.y + 3));
  P.march = r.id; P.lastMarch = S.time; P.marchN = 26; P.stormOn = { id: r.id, base: E.id, foe: 0, n: 26, go: 0, all: 1 }; for (const u of l.slice(0, 4)) u.hurtT = S.time - 1;
  aiStorm(1); return { on: !!P.stormOn, go: !!(P.stormOn && P.stormOn.go) };`);
{
  const few = fire(0), many = fire(30);
  check('shot at while it forms up, enough together: it goes in without the rest', few.on && few.go, few);
  check('and with 30 robots at the base it is off', !many.on, many);
}
// ---- 6. A counter-raid that joined the march's flag
{
  const r = run(stage('warlord'), `const f = flag(1, on(0.3)), l = men(1, 12, on(0.3)); hold(l, f); P.march = f.id; P.lastMarch = S.time; P.marchN = 12;
    P.counters = [{ stray: { x: Math.floor(f.x), y: Math.floor(f.y) }, mine: f.id, at: S.time - 500, old: 1 }]; aiCounterRaid(1);
    return { flag: !!rallyById(f.id), left: P.counters.length };`);
  check("a counter-raid over at the march's flag leaves the march be", r.flag && r.left === 0, r);
  const j = run(stage('warlord'), `const over = (o) => { const f = flag(1, on(0.3)); hold(men(1, 6, on(0.3)), f); P.march = 0; P.counters = [{ stray: { x: Math.floor(f.x), y: Math.floor(f.y) }, mine: f.id, at: S.time - 500, ...(o ? { old: 1 } : {}) }]; aiCounterRaid(1); return !!rallyById(f.id); };
    return { joined: over(1), own: over(0) };`);
  check('nor any other flag it joined; one of its own comes home', j.joined && !j.own, j);
}
// ---- 6b. What a Command Base takes: its owner's army within 25 tiles of it counts (AI_ANSWER.base)
{
  const n = run(stage('warlord'), `for (const u of S.bots) if (u.owner === 0 && isArmy(u)) u.dead = true; men(0, 10, spot(E.x + (L.x - E.x) / D * 20, E.y + (L.y - E.y) / D * 20)); return aiAnswerNeed(E, 0);`);
  check('ten defenders 20 tiles from their Command Base are counted', n >= 13, n);
}
// ---- 6c. A person whose line dropped (the computer ran his colony meanwhile): his Outpost's crew keeps its post
{
  const r = run(stage('warlord'), `const F = fort(on(0.33, 7), 6), l = F.garrison.map((id) => getE(id)); for (const u of l) u.post = F.id;
    for (const u of men(0, 14, on(0.6))) u.task = { type: 'attack', target: L.id }; secs(12); return { on: !!P.muster, out: l.filter((u) => !u.inside).length, post: l.filter((u) => u.post === F.id).length };`);
  check('called home to the flag, an Outpost\'s crew keeps its post there', r.on && r.out >= 4 && r.post === 6, r);
}
// ---- 7. Saves
{
  const c = stage('warlord');
  const on = run(c, `fort(on(0.33, 7), 6); fort(on(0.33, -7), 6); const foe = men(0, 14, on(0.6)); for (const u of foe) u.task = { type: 'attack', target: L.id }; secs(12); return !!P.muster && !!P.bands && !!P.homeRally && rallyMembers(P.homeRally).length > 0;`);
  const d = mk(); d.__json = run(c, `return serializeGame();`); run(d, `deserializeGame(__json);`);
  const go = `const o = []; for (let k = 0; k < 40 * Math.round(1 / SIM_STEP); k++) { simStep(SIM_STEP); if (k % 60 === 0) o.push(hashState()); } return o;`, a = run(c, go), b = run(d, go);
  check('saved in the middle of a muster and loaded: the same game from there on', on && a.length > 10 && a.join() === b.join(), { on, at: a.findIndex((h, i) => h !== b[i]) });
  const bad = [];
  for (const [k, v] of [['muster', 5], ['muster', { seen: 'x' }], ['bands', [1]], ['bands', { 0: null }], ['bands', { 0: { d: 1, t: null, seen: 3 } }], ['overrun', 7], ['overrun', ['a']]]) {
    const e = mk(), s = JSON.parse(d.__json); s.players[1][k] = v; e.__json = JSON.stringify(s);
    try { run(e, `deserializeGame(__json); for (let k = 0; k < 90; k++) simStep(SIM_STEP);`); } catch (x) { bad.push([k, v, String(x).slice(0, 80)]); }
  }
  check('damaged notes of it: the save opens and plays on', !bad.length, bad);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

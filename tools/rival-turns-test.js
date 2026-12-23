// Who a computer fights in a free-for-all: its foes take turns, evenly and at random (the owner, Dec 23 2026: "it should just
// be even or random"; rivalOf, rivalTurns, RIVAL_TURN in js/sim.js, aiFaces in js/ai.js), each with the real game code:
//  1. Three and four colonies: over eight hours each foe gets an equal share of a computer's time, and no foe more than two turns running.
//  2. The same shares with one colony stripped of its army, and with another far bigger that shoots at it; a person gets no more and no less.
//  3. A colony that is out is never picked; one across water has its turn like the others; the Murmur takes no turn.
//  4. Its attacks go for the colony whose turn it is, not for a bare fort of the other's in reach; but whoever's it is, for one
//     right by its own fort or Command Base, and for one just taken from it (at every level).
//  5. Napalm: the farms of the colony whose turn it is.
//  6. Played on after a win on land (Keep playing): the turns go on, not everyone at the winner. A colony about to win draws
//     everyone until then. A Mandate Array's holder is dropped from the turns at once.
//  7. An Easy rival's finishing band is seen through to its end; a march 180 s at most.
//  8. Unchanged: a duel (with the Murmur too), 2 vs 2, Sovereign (the land leader), The Redoubt (FORT_RIVAL), a person's own robots.
//  9. A game saved in the middle of a turn and loaded goes on to the same picks; an old save without the turns' fields plays on.
// Run: node tools/rival-turns-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => { const c = { console, sfx: () => {} }; vm.createContext(c); vm.runInContext(source, c); return c; };
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })() ?? null)`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const game = (seed, players, more = {}) => `newGame(${JSON.stringify({ seed, mode: 'versus', difficulty: 'warlord', style: 'balanced', size: 3, rough: 0, rich: 3, shape: 0, players, events: false, murmur: 'off', humans: [0], ...more })});`;
const on = (seed, players, more) => { const c = mk(); run(c, game(seed, players, more)); return c; };
// (only the clock runs: who p is set on every 5 s for `hours`, as each foe's share of the time and the longest run of turns)
const share = (p, hours) => `const n = {}, turns = []; const t0 = S.time; let k = 0; for (; k < ${hours} * 720; k++) { S.time = t0 + k * 5; const q = rivalOf(${p}), u = S.players[${p}].rivalUntil; n[q] = (n[q] || 0) + 1; if (!turns.length || turns[turns.length - 1][1] !== u) turns.push([q, u]); }
  let run = 0, most = 0; turns.forEach(([q], i) => { run = i && turns[i - 1][0] === q ? run + 1 : 1; most = Math.max(most, run); }); for (const q in n) n[q] = Math.round(n[q] / k * 1000) / 10; return { n, most, turns: turns.length };`;
const even = (r, foes) => Object.keys(r.n).length === foes && Object.values(r.n).every((v) => Math.abs(v - 100 / foes) <= 2) && r.most <= 2;

// ---- 1. Equal shares
for (const [players, foes] of [[3, 2], [4, 3]]) for (const seed of [3, 11]) {
  const r = run(on(seed, players), share(1, 8));
  check(`${players} colonies, seed ${seed}: each foe an equal share of a computer's time, two turns running at most`, even(r, foes), r);
}
// ---- 2. Weak, strong, a person
{
  const c = on(7, 3);
  run(c, `for (const u of S.bots) if (u.owner === 2 && isArmy(u)) u.dead = true; const L = getE(S.players[1].lander); for (let k = 0; k < 14; k++) addBot(1, 'warbot', L.x, L.y);`);
  let r = run(c, share(1, 8));
  check('one foe with no army left, the computer with sixteen: the same shares', even(r, 2), r);
  const d = on(7, 3); run(d, `const L = getE(S.players[0].lander); for (let k = 0; k < 40; k++) addBot(0, 'warbot', L.x, L.y); S.players[1].hitBy = { 0: S.time };`);
  r = run(d, share(1, 8));
  check('the person with forty more warbots, and shooting at it: the same shares', even(r, 2), r);
}
// ---- 3. Who can be picked
{
  const c = on(5, 4); run(c, `S.players[2].out = true;`);
  let r = run(c, share(1, 4));
  check('a colony that is out is never picked, the others share', even(r, 2) && !r.n[2], r);
  const d = on(3, 4), cut = `const L = getE(S.players[3].lander), z = 9999; for (let j = L.y - 3; j <= L.y + 3; j++) for (let i = L.x - 3; i <= L.x + 3; i++) if (inMap(i, j)) S.zone[tIdx(i, j)] = z;`;
  run(d, cut);
  r = run(d, share(1, 8));
  check('one across water, no way to it yet: its turn like the others (the crossing goes up then)', even(r, 3), r);
  const f = on(3, 3, { murmur: 'active', wildlife: true });
  r = run(f, share(1, 8));
  check('with the Murmur in a free-for-all: only the two colonies take turns', run(f, `return S.players.length;`) > 3 && even(r, 2), r);
}
// ---- 4. Its attacks: computer 1 with eight warbots in an Outpost; an Outpost of colony 0's and one of colony 2's in reach.
// `d2`: how far colony 2's stands from computer 1's Outpost; `taken`: colony 2's was computer 1's a minute ago.
const raid = (level, seed, d2, taken, more = '') => run(on(seed, 3, { difficulty: level }), `const L = getE(S.players[1].lander), far = (q, i, j) => dist(q[0], q[1], i, j);
  const spot = (r0, r1, ok) => { let b = null, bd = Infinity; for (let j = 2; j < S.H - 2; j++) for (let i = 2; i < S.W - 2; i++) { const e = dist(i, j, L.x, L.y), t = tIdx(i, j); if (e < r0 || e > r1 || e >= bd || S.bAt[t] || !walkable(t) || S.zone[t] !== homeZone(1) || !ok(i, j)) continue; bd = e; b = [i, j]; } return b; };
  const a = spot(13, 15, () => true), z = spot(15, 26, (i, j) => far(a, i, j) >= 9.5 && far(a, i, j) <= 13), w = z && spot(13.5, 26, (i, j) => far(a, i, j) >= ${d2} && far(a, i, j) <= ${d2 + 2} && far(z, i, j) >= 6);
  if (!w) return { none: [a, z, w] };
  const base = addBuilding(1, 'outpost', a[0], a[1], true), of0 = addBuilding(0, 'outpost', z[0], z[1], true), of2 = addBuilding(2, 'outpost', w[0], w[1], true), P = S.players[1];
  base.stock.ammo = 12; S.time = 900;
  ${more}
  if (${!!taken}) { of2.takenFrom = 1; of2.takenAt = S.time - 60; }
  const men = []; for (let k = 0; k < 8; k++) { const u = addBot(1, 'warbot', base.x, base.y); u.ammo = 99; men.push(u); }
  const go = (q) => { for (const u of men) { u.task = null; u.x = base.x; u.y = base.y; if (!u.inside) enterBuilding(u, base); if (!base.garrison.includes(u.id)) base.garrison.push(u.id); }
    P.rival = q; P.rivalUntil = S.time + 400; P.rivalLeft = []; P.nextAttack = 0; P.beaten = null; P.march = 0; P.stormOn = null; aiThink(1);
    return [...new Set(S.bots.filter((u) => !u.dead && u.owner === 1 && u.task && u.task.type === 'attack').map((u) => (getE(u.task.target) || {}).owner))]; };
  of0.dead = ${!!taken || d2 < 8}; const on0 = go(0); of0.dead = false; const on2 = go(2);
  return { on0, on2, d: [base, of0, of2].map((b) => Math.round(dist(b.x, b.y, L.x, L.y))) };`);
{
  let r = raid('warlord', 9, 9.5);
  check('both forts in reach: its attack goes for the colony whose turn it is, either way round', !r.none && r.on0.join() === '0' && r.on2.join() === '2', r);
  r = raid('warlord', 9, 6);
  check("another's fort right by its own, on someone else's turn: attacked all the same", !r.none && r.on0.join() === '2', r);
  for (const level of ['normal', 'warlord']) {
    r = raid(level, 9, 9.5, true);
    check(`a fort just taken from it, on someone else's turn: attacked all the same (${level})`, !r.none && r.on0.join() === '2', r);
  }
}
// ---- 5. Napalm
{
  const c = on(9, 3);
  const r = run(c, `const P = S.players[1]; goodTotal = () => 99; napalmSoil = () => 9; napalmBlocked = () => false;
    for (const q of [0, 2]) { const L = getE(S.players[q].lander); for (const d of [4, 7]) addBuilding(q, 'farm', L.x + d, L.y + 4, true); }
    const u = addBot(1, 'bomber', 5, 5), who = (s) => s && (dist2(s.i, s.j, getE(S.players[0].lander).x, getE(S.players[0].lander).y) < dist2(s.i, s.j, getE(S.players[2].lander).x, getE(S.players[2].lander).y) ? 0 : 2);
    return [aiNapalmSpot(1, u, () => false, 0), aiNapalmSpot(1, u, () => false, 2)].map(who);`);
  check('napalm falls on the farms of the colony whose turn it is', r.join() === '0,2', r);
}
// ---- 6. A win on land, Keep playing, a Mandate Array's hold
{
  const c = on(3, 3, { victory: 'domination' });
  const lead = run(c, `S.dom = S.dom || {}; S.dom.lead = 0; return [rivalOf(1), rivalOf(2), aiFaces(1), aiFaces(2)];`);
  check('a colony about to win on land draws everyone', lead.join() === '0,0,0,0', lead);
  const r = run(c, `S.endless = true; ` + share(1, 8));
  check('played on after its win (Keep playing): the turns go on, even', even(r, 2), r);
  const w = raid('warlord', 9, 9.5, false, `S.victory = 'uplinks'; S.upLead = -1; holdsUplink = (b) => b === of2;`), e = raid('warlord', 9, 9.5, false, `S.victory = 'uplinks'; S.upLead = 0; S.endless = true; holdsUplink = (b) => b === of2;`);
  check('a fort that holds an Uplink is attacked on any turn; played on after the win, only on its own', w.on0.join() === '2' && e.on0.join() === '0', { w, e });
  const d = on(3, 3);
  const h = run(d, `const P = S.players[1]; P.rival = 0; P.rivalUntil = S.time + 400; const was = rivalOf(1); S.hj = [-1, 0, -1]; return { was, foe: foes(0, 1), now: rivalOf(1) };`);
  check("held by a Mandate Array: its holder is dropped from the turns at once", h.was === 0 && !h.foe && h.now === 2, h);
}
// ---- 7. Seen through
{
  const c = on(3, 3);
  const r = run(c, `const P = S.players[1], L = getE(P.lander), out = {}; const u = addBot(1, 'warbot', L.x, L.y);
    const R = { id: 987654, owner: 1, x: L.x, y: L.y, target: 0 }; S.rallies.push(R);
    const at = (dt) => { P.rival = 0; P.rivalLeft = [2]; P.rivalUntil = S.time - dt; return rivalOf(1); };
    P.march = R.id; out.march = [at(60), at(200)]; P.easyFin = R.id; out.easy = [at(60), at(900)]; P.march = P.easyFin = 0; out.none = at(1);
    return out;`);
  check('a march under way is seen through, 180 s at most', r.march.join() === '0,2', r);
  check("an Easy rival's finishing band is seen through to its end", r.easy.join() === '0,0' && r.none === 2, r);
}
// ---- 8. Unchanged
{
  const c = on(3, 2);
  check('a duel: the other colony, no turns', run(c, `return [rivalOf(0), rivalOf(1), rivalTurns(1), aiFaces(1)];`).join() === '1,0,false,-1');
  const m = on(3, 2, { murmur: 'active', wildlife: true });
  check('a duel with the Murmur: no turns, no colony singled out', run(m, `return [nColonies(), rivalTurns(1), aiFaces(1)];`).join() === '2,false,-1');
  const t = on(3, 4, { teams: true });
  check('2 vs 2: no turns', run(t, `return [!!S.teams, rivalTurns(1), aiFaces(1)];`).join() === 'true,false,-1');
  const s = on(3, 3, { difficulty: 'sovereign' });
  const sl = run(s, `const out = []; for (const q of [0, 2]) { S.sovLead = null; for (let t = 0; t < S.owner.length; t++) S.owner[t] = q; out.push(rivalOf(1)); } return [rivalTurns(1), ...out];`);
  check('Sovereign: no turns, the colony with the most land', sl.join() === 'false,0,2', sl);
  const f = mk(), fort = run(f, `return SHAPE_PRESETS.findIndex((q) => q.fort);`); run(f, game(3, 4, { shape: fort }));
  const fr = run(f, `const out = [], P = S.players[1]; for (let k = 0; k < 40; k++) { S.seed = k; P.rival = -1; const free = rivalOf(1); S.players[2].rival = 0; S.players[2].rivalUntil = S.time + 90; P.rival = -1; const crowd = rivalOf(1); S.players[2].rival = -1; out.push([free, crowd]); }
    return { turns: rivalTurns(1), hill: out.filter((q) => q[0] === 0).length, crowded: out.filter((q) => q[1] === 0).length, keep: P.rivalUntil - S.time };`);
  check('The Redoubt: no turns; the hill less often while another is set on it (FORT_RIVAL)', !fr.turns && fr.crowded < fr.hill && fr.keep === 90, fr);
  const h = on(3, 3);
  check("a person's own robots: no turns", run(h, `return [rivalTurns(0), aiFaces(0), rivalTurns(1)];`).join() === 'false,-1,true');
}
// ---- 9. Saves
{
  const c = on(13, 3); run(c, `for (let k = 0; k < 40; k++) { S.time += 30; rivalOf(1); rivalOf(2); }`);
  const d = mk(); d.__json = run(c, `return serializeGame();`); run(d, `deserializeGame(__json);`);
  const go = `const o = []; for (let k = 0; k < 300; k++) { S.time += 30; o.push(rivalOf(1) * 10 + rivalOf(2)); } return o;`, a = run(c, go), b = run(d, go);
  check('saved in the middle of a turn and loaded: the same picks from there on', a.length === 300 && a.join() === b.join(), [a.slice(0, 40).join(' '), b.slice(0, 40).join(' ')]);
  const old = on(13, 3); run(old, `const P = S.players[1]; P.rival = 2; P.rivalUntil = S.time + 50; delete P.rivalN; delete P.rivalLeft;`);
  const r = run(old, share(1, 8));
  check("an old save without the turns' fields: takes them up", even(r, 2), r);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

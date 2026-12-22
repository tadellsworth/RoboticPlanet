// Whole games with commanders (js/sim.js "Commanders") running a person's army: the computer runs colony 0's economy (its
// own marches, raids and assaults switched off), and its army is an Army Group on Push (at the rival's nearest building, one after another, then its Command Base) and
// one on Hold (a line across the way home). The same again with plain groups on Attack and Defend area for comparison, and
// optionally with the computer's own generals ('own'). 'ask' and 'quiet' are for the commanders' requests: once they have
// their first robots they get no more than 30% of the new ones each, the rest wait in the Reserve, and every request is
// answered with Send ('ask') or Ignore ('quiet').
//   node tools/commander-games.js [seeds=3,11] [shape=Standard] [arms=cmd,plain,own,ask,quiet] [min=30] [diff=normal] [verbose]
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const opt = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.split('='); return [k, v === undefined ? true : v]; }));
const src = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'].map((n) => fs.readFileSync(path.join(__dirname, '..', 'js', n + '.js'), 'utf8')).join('\n');

/* (runs inside the game's own scope) */
function play(seed, shape, arm, min, diff, log) {
  newGame({ shape: Math.max(0, SHAPE_PRESETS.findIndex((p) => p.name.toLowerCase() === shape.toLowerCase())), seed, size: 2, rough: 2, players: 2, humans: [0], mode: 'versus', difficulty: diff, murmur: 'off', events: false, victory: 'capture', upgrades: 'off' });
  const P = S.players[0], ids = {}; P.ai = true;
  if (arm !== 'own') for (const n of ['aiMarch', 'aiPush', 'aiAssault', 'aiRaid', 'aiCounterRaid']) { const f = globalThis[n]; globalThis[n] = (p, ...a) => (p === 0 ? undefined : f(p, ...a)); }
  const lost = { 0: 0, 1: 0 }, was = [new Map(), new Map()], says = [];
  const mine = () => S.bots.filter((u) => !u.dead && u.owner === 0 && isArmy(u) && !u.ferryWait), give = (name, ...a) => { P.ai = false; try { return applyOrder(0, name, a); } finally { P.ai = true; } };
  const target = () => { const L = getE(P.lander), c = S.buildings.filter((b) => !b.dead && b.owner === 1 && b.built && !BDEFS[b.type].barrier && b.type !== 'bridge').map((b) => [dist(b.x, b.y, L.x, L.y) + (b.type === 'lander' ? 6 : 0), b]).sort((p, q) => p[0] - q[0] || p[1].id - q[1].id); return c.length ? c[0][1] : null; };
  let taken = 0, last = 0; const req = arm === 'ask' || arm === 'quiet', cmd = arm === 'cmd' || req, asks = [], seen = new Set();
  for (let t = 0; t < min * 1800 && S.winner < 0; t++) {
    simStep(SIM_STEP);
    if (t % 30 === 0) for (const p of [0, 1]) { const now = new Map(); for (const u of S.bots) if (!u.dead && u.owner === p && isArmy(u)) now.set(u.id, 1); for (const id of was[p].keys()) if (!now.has(id)) lost[p]++; was[p] = now; }
    if (req && t % 30 === 0) for (const k of ['line', 'push']) { const g = ids[k] && agById(ids[k]), q = g && cmdOn(g) && g.ord.rq; if (q && !seen.has(g.id + ':' + q.id)) { seen.add(g.id + ':' + q.id); const w = cmdAskWords(g); if (log) console.log(`  ${(S.time / 60).toFixed(1)}m ${k} ASKS: ${w.say} ${w.ask}`); const n = arm === 'ask' && w.send ? give('cmdSend', g.id, q.id) : 0; if (!(n > 0)) give('cmdIgnore', g.id, q.id); asks.push([+(S.time / 60).toFixed(1), k, q.k, n]); } }
    if (arm === 'own' || t % 300 !== 299 || S.winner >= 0) continue;
    const L = getE(P.lander), E = getE(S.players[1].lander), free = mine().filter((u) => !u.grp && botArmed(u)).slice(1); // (one stays home)
    if (!L || L.dead || !E) break;
    const line = () => { const d = dist(L.x, L.y, E.x, E.y), f = Math.min(0.4, 14 / d), x = L.x + (E.x - L.x) * f, y = L.y + (E.y - L.y) * f, nx = -(E.y - L.y) / d, ny = (E.x - L.x) / d; return [-7, 0, 7].map((k) => agSpot(clamp(Math.round(x + nx * k), 1, S.W - 2), clamp(Math.round(y + ny * k), 1, S.H - 2))).filter(Boolean); };
    for (const [k, share] of [['line', 0.3], ['push', 1]]) {
      const g = ids[k] && agById(ids[k]);
      if (!g) { if (free.length < (k === 'line' ? 3 : 6)) continue; const us = free.splice(0, k === 'line' ? 4 : free.length).map((u) => u.id), T = target(), l = line(); if (k === 'line' && l.length < 2) continue;
        if (cmd) ids[k] = give('cmdSet', 0, us, k, k === 'push' ? [[T.x, T.y]] : l, k === 'push' ? T.id : 0, 1);
        else { ids[k] = give('agNew', us); give('agSize', ids[k], 40); give('agOrder', ids[k], k === 'push' ? 'attack' : 'defend', [k === 'push' ? agSpot(T.x, T.y, 1) || [T.x, T.y] : l[l.length >> 1]], 8); }
        if (typeof ids[k] !== 'number') ids[k] = 0; else { if (k === 'push') last = T.id; if (req) give('cmdShare', ids[k], 30); } continue; }
      const n = k === 'line' && agMembers(g).length >= 12 ? 0 : Math.ceil(free.length * share), us = req ? [] : free.splice(0, n).map((u) => u.id); if (us.length) give('agAdd', g.id, us);
      if (log) { const s = k + ': ' + agDoing(g); if (says[says.length - 1] !== s) { says.push(s); console.log(`  ${(S.time / 60).toFixed(1)}m ${s} [${agMembers(g).length}]`); } }
      if (k === 'push') { const b = getE(last); if (!b || b.dead || b.owner !== 1) { taken++; const T = target(); if (T) { last = T.id; if (cmd) give('cmdSet', g.id, [], 'push', [[T.x, T.y]], T.id, -1); else give('agOrder', g.id, 'attack', [agSpot(T.x, T.y, 1) || [T.x, T.y]], 8); } } }
    }
  }
  const val = (p) => S.buildings.filter((b) => !b.dead && b.owner === p).length;
  return { seed, shape, arm, winner: S.winner, min: +(S.time / 60).toFixed(1), targets: taken, lost: lost[0], killed: lost[1], army: mine().length, blds: val(0), theirs: val(1), ...(req ? { asked: asks.length, sent: asks.reduce((n, a) => n + Math.max(0, a[3]), 0), asks: asks.map((a) => a.join(' ')).join(', ') } : {}) };
}
const script = new vm.Script(src + `;globalThis.play = ${play.toString()};`);
for (const seed of String(opt.seeds || '3,11').split(',')) for (const arm of String(opt.arms || 'cmd,plain').split(',')) {
  const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c);
  console.log(JSON.stringify(c.play(+seed, String(opt.shape || 'Standard'), arm, +(opt.min || 30), String(opt.diff || 'normal'), !!opt.verbose)));
}

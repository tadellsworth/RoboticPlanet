// An army set to Rally takes every new army robot (node tools/army-rally-test.js): before garrisons, commanders and other armies, one
// army at a time, its size growing with it; the recruits go to where it is, also while it is under direct orders.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const files = fs.readFileSync(path.join(__dirname, 'void-fleet-test.js'), 'utf8').match(/\[('util'[^\]]*)\]/);
const names = files ? files[1].split(',').map((s) => s.trim().slice(1, -1)) : [];
const src = names.map((n) => fs.readFileSync(path.join(__dirname, '..', 'js', n + '.js'), 'utf8')).join('\n');
const run = (body) => new Function('sfx', src + '\n' + body)(() => {});
let bad = 0; const check = (what, ok, info) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}${ok ? '' : '  ' + JSON.stringify(info)}`); if (!ok) bad++; };
const body = `
  newGame({ seed: 11, shape: 0, size: 1, rough: 0, rich: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', caves: false });
  for (const P of S.players) P.aiT = 1e9;
  const L = getE(S.players[0].lander), E = getE(S.players[1].lander), out = {};
  for (const u of S.bots) if (isArmy(u)) { u.dead = true; } S.bots = S.bots.filter((u) => !u.dead);
  const open = (t) => { const x = L.x + (E.x - L.x) * t, y = L.y + (E.y - L.y) * t; for (let q = 0; q < 12; q++) for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const a = Math.floor(x) + i, b = Math.floor(y) + j; if (inMap(a, b) && walkable(tIdx(a, b)) && !S.bAt[tIdx(a, b)] && S.zone[tIdx(a, b)] === S.zone[tIdx(L.x + 2, L.y)]) return [a, b]; } };
  const put = (n, p) => Array.from({ length: n }, (_, k) => { const u = addBot(0, 'warbot', p[0] + 0.3 + 0.2 * (k % 3), p[1] + 0.3 + 0.2 * (k / 3 | 0)); u.ammo = botMag('warbot', 0); u.bat = 100; u.task = null; return u; });
  const F = addBuilding(0, 'foundry', open(0.12)[0], open(0.12)[1], true); computeZones(); computeTerritory();
  const made = [];
  const make = () => { F.orders = { warbot: 1 }; F.rr = 0; const n = S.nextId; spawnFromFoundry(F); const u = S.bots.filter((q) => q.id >= n)[0]; u.ammo = botMag('warbot', 0); u.bat = 100; made.push(u.id); return u; };
  const go = (s) => { for (let k = Math.round(s / SIM_STEP); k--;) { simStep(SIM_STEP); for (const u of S.bots) if (u.owner === 0 && isArmy(u)) { u.bat = 100; } } };
  const p1 = open(0.3), p2 = open(0.42);
  const a = applyOrder(0, 'agNew', [put(3, p1).map((u) => u.id)]), b = applyOrder(0, 'agNew', [put(3, open(0.2)).map((u) => u.id)]);
  const A = agById(a), B = agById(b);
  out.none = make().grp || 0; // (both full, nobody on Rally)
  out.on = applyOrder(0, 'agReinf', [a, 1]); applyOrder(0, 'agReinf', [b, 1]); out.one = [A.reinf || 0, B.reinf || 0];
  applyOrder(0, 'agReinf', [a, 1]); out.back = [A.reinf || 0, B.reinf || 0];
  out.joined = [make(), make(), make()].map((u) => u.grp === a); out.size = A.size;
  const near = (g, x, y, r) => agMembers(g).filter((u) => !u.inside && dist(u.x, u.y, x, y) < r).length;
  go(70); const r = rallyById(A.flag); out.there = near(A, r.x, r.y, 5); out.n = agMembers(A).length;
  // led by hand: sent on, its order waits, and the next ones go there
  applyOrder(0, 'command', [agMembers(A).map((u) => u.id), { i: p2[0], j: p2[1] }]); out.paused = A.paused; go(30);
  const more = [make(), make(), make()]; out.more = more.every((u) => u.grp === a && u.grpNew === 1); go(90);
  out.hand = more.filter((u) => !u.dead && dist(u.x, u.y, p2[0] + 0.5, p2[1] + 0.5) < 5).length; out.still = A.paused;
  // full at the most; off again
  out.max = (() => { const s = AGROUP.maxSize; AGROUP.maxSize = agMembers(A).length; const u = make(); AGROUP.maxSize = s; return u.grp || 0; })();
  // a commander's army takes them too, whatever the shares
  applyOrder(0, 'cmdSet', [b, [], 'push', [p2], 0, 1]); out.cmd = cmdOn(B); applyOrder(0, 'agReinf', [b, 1]); out.cmdAll = [make(), make(), make(), make()].every((u) => u.grp === b);
  applyOrder(0, 'agReinf', [b, 0]); out.off = [A.reinf || 0, B.reinf || 0];
  const t = serializeGame(), h = hashState(); deserializeGame(t); out.save = hashState() === h; out.h = h;
  return out;`;
const r = run(body), q = run(body);
check('with nobody on Rally and every army full, a new robot joins none', r.none === 0, r);
check('one army at a time', r.on === true && r.one.join() === '0,1' && r.back.join() === '1,0', r);
check('every new robot joins it, over its size, which grows', r.joined.every(Boolean) && r.size === 6, r);
check('they go to where it is', r.there === 6 && r.n === 6, r);
check('led by hand, the new ones go to where it stands, and its order still waits', r.paused === 1 && r.more && r.hand === 3 && r.still === 1, r);
check('at the most robots an army can have, it takes no more', r.max === 0, r);
check('a commander\'s army takes all of them too', r.cmd && r.cmdAll, r);
check('off again', r.off.join() === '0,0', r);
check('saved and loaded the same, and the same game twice is the same', r.save && r.h === q.h, r);
console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);

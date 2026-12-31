// How an army with a commander keeps together (js/sim.js cmdRejoin, cmdFallTo, cmdNearer, cmdHaul, staffMeet, staffWay, staffWarJoin; from the owner's game of Dec 30 2026), on bare ground
// with the front far from the base: a robot that comes back goes to the fight, not to the gathering place; a short way back when beaten, shooting at those who follow; few away at a time with enemies near;
// the gathering place moves up to a new Outpost; a far front is said; armies at one target gather in one place and go one way; the Theater commander takes in an army sent at its target, but
// none its player left out. Every setup saved, loaded and played on the same. Run: node tools/commander-regroup-test.js   (about half a minute)
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, 'staff-test.js'), 'utf8'), files = eval(/const files = (\[.*?\]);/.exec(src)[1]);
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const HELP = `
  const O = (name, ...a) => applyOrder(0, name, a), sec = (s, f) => { const e = S.tick + Math.round(s * 30); while (S.tick < e && S.winner < 0) { simStep(SIM_STEP); if (f && f()) return true; } return false; }, h = () => hashState() >>> 0;
  const ready = () => { computeZones(); computeTerritory(); };
  const put = (p, n, x, y, type = 'warbot') => { const out = []; for (let k = 0; k < 300 && out.length < n; k++) { const a = k * 2.399, r = 0.8 + 0.42 * Math.sqrt(k), i = Math.floor(x + dcos(a) * r), j = Math.floor(y + dsin(a) * r); if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)]) { const u = addBot(p, type, i, j); u.bat = 100; u.ammo = botMag(type, p); out.push(u); } } return out; };
  newGame({ shape: 0, seed: 13, size: 2, rough: 0, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, upgrades: 'off' });
  for (const u of S.bots) u.dead = true; S.bots = []; for (const b of S.buildings) b.garrison = [];
  for (let t = 0; t < S.W * S.H; t++) { S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; if (!S.bAt[t]) S.road[t] = 0; if (S.ford) S.ford[t] = 0; }
  const Q = addBuilding(0, 'outpost', 24, 58, true), R = addBuilding(0, 'repair', 27, 58, true), D = addBuilding(1, 'depot', 24, 14, true); Q.stock.ammo = 900; R.stock.alloy = 300; D.hp = D.maxHp = 9000; S.msgs = []; ready();
  const army = (us, tb = D, st = 1) => { const id = O('agNew', us.map((u) => u.id)); O('cmdSet', id, [], 'push', [[tb.x, tb.y]], tb.id, st); return agById(id); }, live = (us) => us.filter((u) => !u.dead);
  const told = (re) => (S.msgs || []).filter((m) => re.test(m.text)).map((m) => m.text), again = () => { const a = h(), j = serializeGame(); deserializeGame(j); return a === h(); };
`;
const run = (code) => { const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c); return JSON.parse(vm.runInContext(`JSON.stringify((() => { ${HELP} ${code} })())`, c)); };
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

{ // Back to the fight.
  const r = run(`const us = put(0, 14, 24, 54), g = army(us), o = {}; o.at = sec(200, () => g.ord.ph === 'strike'); const e = put(1, 1, 24, 11)[0]; e.hp = e.maxHp = 1e6; const eid = e.id; const M = g.ord.m.slice(), off = live(us).filter((u) => u.task.go).slice(0, 5), at = cmdMiddle(us.filter((u) => u.task.go && !off.includes(u)));
    // (two that have reloaded stand 10 tiles behind the attack, three at the gathering place)
    off.forEach((u, k) => { delete u.task.go; delete u.task.gt; u.path = null; u.x = k < 2 ? at.x : M[0] + 0.5; u.y = k < 2 ? at.y + 10 : M[1] + 0.5; });
    sec(2); const c = agMembers(g).find((u) => u.task.jn); o.jn = off.map((u) => (u.task.jn || u.task.go ? 1 : 0)); o.same = again(); const g2 = agById(g.id), my = off.map((u) => getE(u.id)); let low = 0;
    o.back = sec(60, () => { const e = getE(eid); e.cd = 9; e.x = 24.5; e.y = 12.5; e.path = null; low = Math.max(low, ...my.slice(0, 2).map((u) => u.y)); return my.every((u) => u.task.go); }); o.low = low - at.y; o.ph = g2.ord.ph; o.far = Math.abs(M[1] - at.y); const j = JSON.parse(serializeGame()), b = j.bots.find((u) => u.task && u.task.type === 'hold'); b.task.jn = 7; try { deserializeGame(JSON.stringify(j)); o.bad = false; } catch { o.bad = true; } return o;`);
  check('robots that come back mid-attack go on to the fight: those near it at once, those at the gathering place as a party', r.at && r.far > 25 && r.jn.join('') === '11111' && r.back && r.ph === 'strike', r);
  check('those near it do not walk back to the gathering place first', r.low < 13, r);
  check('saved and loaded on their way it plays on the same; a save with nonsense there is refused', r.same && r.bad, r);
}
{ // A short way back.
  const r = run(`const us = put(0, 12, 24, 54), g = army(us), o = {}; o.at = sec(200, () => g.ord.ph === 'strike'); const M = g.ord.m.slice(); for (const u of us) { u.hp = u.maxHp; } const en = put(1, 30, 24, 12);
    o.back = sec(60, () => g.ord.ph === 'back'); const w = live(us).filter((u) => u.march > S.time), a = cmdMiddle(live(us)); o.n = w.length; o.d = dist(a.x, a.y, g.ord.m[0], g.ord.m[1]); o.far = dist(a.x, a.y, M[0], M[1]); o.gun = cmdGunsAt(0, g.ord.m[0] + 0.5, g.ord.m[1] + 0.5).length;
    const am = w.map((u) => u.ammo); let shot = 0; sec(8, () => { w.forEach((u, k) => { if (!u.dead && u.march > S.time && u.ammo < am[k]) shot++; }); return shot > 0; }); o.shot = shot; return o;`);
  check('beaten, but fit: they fall back a short way, not all the way to where they gathered', r.back && r.n >= 4 && r.far > 25 && r.d < 22 && r.d > 8 && !r.gun, r);
  check('they shoot at those who come after them on the way', r.shot > 0, r);
  const d = run(`const us = put(0, 12, 24, 54), g = army(us), o = {}; o.at = sec(200, () => g.ord.ph === 'strike'); const M = g.ord.m.slice(); for (const u of us) u.hp = u.maxHp * 0.4; put(1, 30, 24, 12); o.back = sec(60, () => g.ord.ph === 'back'); o.d = dist(M[0], M[1], g.ord.m[0], g.ord.m[1]); return o;`);
  check('badly damaged, they go back to the gathering place by the Outpost', d.back && d.d <= 5, d);
}
{ // Supplies.
  const AWAY = `const away = () => us.filter((u) => !u.dead && (agAwayReload(g, u) || u.task.type === 'repair')).length;`;
  const r = run(`const us = put(0, 12, 24, 54), g = army(us); sec(1); const o = {}; ${AWAY} for (const u of us) u.hp = u.maxHp * 0.5; const e = put(1, 1, 24, 40)[0]; e.ammo = 0; e.hp = e.maxHp = 9999; o.near = 0; g.ord.ph = 'gather'; sec(6, () => { e.x = 24.5; e.y = 40.5; e.path = null; o.near = Math.max(o.near, away()); });
    e.dead = true; o.all = 0; sec(10, () => { o.all = Math.max(o.all, away()); }); return o;`);
  check('with enemies near the gathering place about a third go for repairs at a time; with none near, all who need to', r.near >= 2 && r.near <= 5 && r.all > r.near, r);
  const m = run(`const us = put(0, 12, 24, 54), g = army(us, D, 0), o = {}; const en = put(1, 40, 24, 12), xy = en.map((u) => [u.x, u.y]), still = () => { en.forEach((u, k) => { [u.x, u.y] = xy[k]; u.path = null; }); }; sec(8, still); o.ph = g.ord.ph; o.m = g.ord.m.slice(); const N = addBuilding(0, 'outpost', 24, 38, true); N.stock.ammo = 300; ready(); sec(45, still); o.ph2 = g.ord.ph; o.m2 = g.ord.m.slice(); o.y = cmdMiddle(us).y; return o;`);
  check('an Outpost with Ammo built nearer the front: they move up to it', m.ph === 'gather' && m.m[1] > 48 && m.m2[1] < 44 && m.y < 46, m);
  const f = run(`const us = put(0, 12, 24, 54), g = army(us); sec(120); const far = told(/nearest (Ammo|Repair Station) is \\d+ tiles away\\. Build/); S.msgs = []; return { far, ph: g.ord.ph };`);
  check('a front far from Ammo or repairs: its player is told once, and what to build', f.far.length === 1, f);
}
{ // Two armies.
  const TWO = `const P2 = addBuilding(0, 'outpost', 38, 56, true); P2.stock.ammo = 900; ready(); const a = put(0, 10, 24, 54), b = put(0, 10, 40, 60);`;
  const r = run(`${TWO} D.hp = D.maxHp = 1500; const g = [army(a), army(b)], o = { go: [0, 0] }; put(1, 8, 24, 11); sec(2); sec(200, () => { g.forEach((q, k) => { if (!o.go[k] && q.ord.ph === 'go') { o.go[k] = S.time; o['m' + k] = q.ord.m.slice(); o['w' + k] = JSON.stringify([q.ord.a, q.ord.way]); } }); return o.go[0] && o.go[1]; }); o.gap = Math.abs(o.go[0] - o.go[1]); o.one = o.m0 && o.m1 ? dist(o.m0[0], o.m0[1], o.m1[0], o.m1[1]) : 99; o.way = o.w0 === o.w1; delete o.w0; delete o.w1; o.same = again(); return o;`);
  check('two armies sent at one target gather in one place, set off together and take one way', r.go[0] > 0 && r.go[1] > 0 && r.gap <= 12 && r.one <= 2 && r.way && r.same, r);
  const T = `const t = () => S.players[0].staff.t, inn = (g) => t().gs.some((e) => e[0] === g.id);`;
  const s = run(`${TWO} ${T} const A = O('agNew', a.map((u) => u.id)), o = {}; O('theater', D.id, 1, [A]); sec(2); const g = army(b); sec(2); o.in = inn(g); o.told = told(/joins the Theater commander/).length;
    O('theater', D.id, 1, [A]); o.out = !inn(g); sec(5); o.stays = !inn(g); o.push = g.ord.goal === 'push'; o.same = again(); sec(5); const g2 = agById(g.id); o.still = !inn(g2); O('theater', D.id, 1, [A, g.id]); sec(2); o.ticked = inn(g2); O('staff', 't', 'on', 0); o.off = t().ex === undefined; return o;`);
  check('an army sent at the Theater commander\'s target comes under it, and its player is told once', s.in && s.told === 1, s);
  check('unticked, it stays out, over a save too, until it is ticked again', s.out && s.stays && s.push && s.same && s.still && s.ticked && s.off, s);
  const p = run(`${TWO} ${T} const A = O('agNew', a.map((u) => u.id)), g = army(b), o = {}; O('theater', D.id, 1, [A]); sec(4); o.left = !inn(g); const c = army(put(0, 6, 30, 60)); O('agPause', c.id, 1); c.paused = c.paused || 1; sec(3); o.paused = !inn(c);
    const j = JSON.parse(serializeGame()); delete j.players[0].staff.t.ex; deserializeGame(JSON.stringify(j)); sec(3); o.old = !inn(agById(g.id)); const bad = JSON.parse(serializeGame()); bad.players[0].staff.t.ex = ['x']; try { deserializeGame(JSON.stringify(bad)); o.bad = false; } catch { o.bad = true; } return o;`);
  check('left out from the start or paused, it is left alone; a save from before loads, and takes nobody in it had not; nonsense is refused', p.left && p.paused && p.old && p.bad, p);
}
console.log(fails ? `\ncommander-regroup-test: ${fails} FAILED` : '\ncommander-regroup-test: all passed');
process.exit(fails ? 1 : 0);

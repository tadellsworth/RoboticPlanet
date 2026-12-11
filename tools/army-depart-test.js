// Headless regression for the owner's report of Dec 11 2026 (DOOR_JAM in js/sim.js): "groups of warbots get stuck while
// moving to attack enemies from my barracks, half the group will move and the other half just stays clumped and doesnt
// move until i command it around". An order from the Army panel (Attack, Hold ground) draws on every garrison, the
// Command Base's free warbots first; staggered departure (paceSquad) then held every robot nearer than the farthest at
// its door (task.wait, up to PACE_MAX = 45 s) so the squad would arrive together. A Barracks full of warbots a short
// march from the target stood clumped on its door while the Command Base's few walked up from far behind, then took as
// long again to file out of the one door; a new order (any) cleared the wait, so "until I command it around". Now a
// person's squad keeps to its bulk: a garrison's crowd is timed by the last of it out, and the time is when most of the
// squad gets there. With the real game code:
//  1. Army -> Hold ground: a Barracks of 20 with 4 free warbots in the Command Base far behind: the Barracks' set off
//     at once (none waits), and most are well clear of the door within 12 s; the Command Base's come on too.
//  2. Army -> Attack a building in reach of both, the Barracks a few tiles from it: the same.
//  3. A squad split down the middle (8 at the Barracks, 8 at an Outpost far behind) still waits, to arrive together.
//  4. The rival's marches keep the old rule (the farthest sets the time).
// Fails on the code before the fix (1 and 2: every Barracks warbot waits). Run: node tools/army-depart-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source, c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// A tall map: our Command Base at one end, a Barracks `D` tiles out from it towards the rival, the
// rival's base at the far end. `n` warbots stationed in the Barracks, `cb` free ones in the Command Base, `op`
// stationed at an Outpost behind the Command Base.
const setup = (n, cb, op, D = 30) => `
  newGame({ seed: 5150, mode: 'versus', size: 2, rough: 0, rich: 3, events: false, murmur: 'off' });
  S.players[1].aiT = 1e9; S.players[0].ai = false;
  for (const u of S.bots) if (u.owner === 0 && isArmy(u)) { exitBuilding(u); u.dead = true; S.byId.delete(u.id); } // (the start's own warbots out of it)
  S.bots = S.bots.filter((u) => !u.dead);
  const L0 = getE(S.players[0].lander), L1 = getE(S.players[1].lander);
  const dir = Math.sign(L1.y - L0.y) || 1;
  let bar = null;
  for (let d = ${D}; d < ${D} + 8 && !bar; d++) for (const dx of [0, 2, -2, 4, -4]) { const i = L0.x + dx, j = L0.y + dir * d; if (!bar && inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && !S.bAt[tIdx(i, j + 1)]) bar = addBuilding(0, 'barracks', i, j, true); }
  let out = null;
  if (${op}) for (let d = 10; d < 20 && !out; d++) for (const dx of [0, 3, -3]) if (!out) out = preBuild(0, 'outpost', L0.x + dx, L0.y - dir * d, { road: true });
  if (!bar || (${op} && !out)) return null;
  bar.stock.ammo = 30;
  const army = (b, k, posted) => { const us = []; for (let q = 0; q < k; q++) { const u = addBot(0, 'warbot', b.x, b.y); enterBuilding(u, b); if (posted) u.post = b.id; us.push(u.id); } return us; };
  const inBar = army(bar, ${n}, true), inL = army(L0, ${cb}, false), inOut = ${op} ? army(out, ${op}, true) : [];
  for (const u of S.bots) u.bat = 100;
  // The spot: well past the Barracks towards the rival, on open ground.
  let spot = null;
  for (let d = 14; d < 30 && !spot; d++) { const i = bar.x, j = bar.y + dir * d; if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)]) spot = [i, j]; }
  Object.assign(globalThis, { L0, L1, bar, out, inBar, inL, inOut, spot });
  return { bar: [bar.x, bar.y], spot, L0: [L0.x, L0.y] };
`;
const waits = (ids) => `${ids}.map((id) => { const u = getE(id); return u && u.task && u.task.wait > S.time ? +(u.task.wait - S.time).toFixed(1) : 0; })`;
const clear = `(() => { for (let k = 0; k < 12 * 30; k++) { for (const u of S.bots) u.bat = 100; simStep(SIM_STEP); }
  return inBar.filter((id) => { const u = getE(id); return u && !u.dead && !u.inside && dist(u.x, u.y, bar.x + 0.5, bar.y + 0.5) > 4; }).length; })()`;

// ---- 1. Army -> Hold ground
{
  const c = mk();
  const s = run(c, setup(20, 4, 0));
  if (!s || !s.spot) check('setup: a Barracks and a spot past it', false, s);
  else {
    const r = run(c, `
      const sent = applyOrder(0, 'rally', [spot[0], spot[1], -1]);
      const wBar = ${waits('inBar')}, wL = ${waits('inL')};
      const cbOut = inL.filter((id) => { const u = getE(id); return u && u.task && u.task.type === 'hold'; }).length;
      return { sent, wBar: Math.max(...wBar), wL: Math.max(...wL), cbOut, clear: ${clear} };
    `);
    check('Hold ground: the Command Base\'s free warbots go too (it keeps one at home)', r.sent.sent === 23 && r.cbOut === 3, r);
    check('Hold ground: the Barracks\' warbots set off at once (none waits at its door for the Command Base\'s few)', r.wBar === 0, r);
    check('Hold ground: most of the Barracks\' are well clear of its door within 12 s', r.clear >= 15, r);
  }
}

// ---- 2. Army -> Attack
{
  const c = mk();
  const s = run(c, setup(20, 4, 0, 16));
  if (s && s.spot) {
    const r = run(c, `
      // (in reach of both garrisons, ATTACK_RANGE: the Barracks a few tiles from it, the Command Base at the edge of it)
      const dir = Math.sign(bar.y - L0.y) || 1;
      let tg = null;
      for (let d = 3; d <= 6 && !tg; d++) { const i = bar.x, j = bar.y - dir * d; if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && dist(i, j, L0.x, L0.y) <= ATTACK_RANGE - 1) tg = addBuilding(1, 'depot', i, j, true); }
      if (!tg) return { tg: false };
      const sent = applyOrder(0, 'assault', [tg.id, -1]);
      const wBar = ${waits('inBar')};
      const cbOut = inL.filter((id) => { const u = getE(id); return u && u.task && u.task.type === 'attack'; }).length;
      for (let k = 0; k < 10 * 30; k++) { for (const u of S.bots) u.bat = 100; simStep(SIM_STEP); }
      const off = inBar.filter((id) => { const u = getE(id); return u && !u.dead && !u.inside && dist(u.x, u.y, bar.x + 0.5, bar.y + 0.5) > 1.2; }).length;
      return { sent, cbOut, wBar: Math.max(...wBar), off, hit: tg.dead || tg.armor < BDEFS.depot.armor };
    `);
    check('Attack: with the Command Base\'s in it, the Barracks\' warbots set off at once and are on the target within 10 s', r.sent === 23 && r.cbOut === 3 && r.wBar === 0 && r.hit, r);
  }
}

// ---- 3. A squad split down the middle still waits, to arrive together
{
  const c = mk();
  const s = run(c, setup(8, 0, 8));
  if (!s || !s.spot) check('setup: a Barracks, an Outpost and a spot', false, s);
  else {
    const r = run(c, `
      const sent = applyOrder(0, 'rally', [spot[0], spot[1], -1]);
      return { sent: sent.sent, wBar: Math.max(...${waits('inBar')}), wOut: Math.max(...${waits('inOut')}) };
    `);
    check('Split squad: the half nearer waits for the half from far behind (arriving together)', r.sent === 16 && r.wBar > 5 && r.wOut === 0, r);
  }
}

// ---- 4. The rival's marches: the farthest sets the time, as before
{
  const c = mk();
  const s = run(c, setup(20, 4, 0));
  if (s && s.spot) {
    const r = run(c, `
      const us = inBar.concat(inL).map(getE);
      for (const u of us) { exitBuilding(u); u.task = { type: 'hold', rally: 0, slot: 0 }; }
      paceSquad(us, spot[0], spot[1], false);
      return { wBar: Math.max(...${waits('inBar')}), wL: Math.max(...${waits('inL')}) };
    `);
    check('Without bulk (a rival\'s march): those nearer still wait for the farthest', r.wBar > 5 && r.wL === 0, r);
  }
}

console.log(fails ? `${fails} FAILED` : 'All passed');
process.exit(fails ? 1 : 0);

// Headless checks of how Gunships sent to one place spread out (gunSpots, gunApart in js/sim.js): a row side by side on the
// spot, whether sent together or one by one, a free place round a target, abreast on the way; still once they are there;
// clear of the map's edge, of an asteroid's way and of enemy Point-Defence where the spot tapped is; one alone goes to the
// very spot; saves; two runs alike. Run: node tools/gunship-row-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const DIR = process.env.JS_DIR || path.join(__dirname, '..', 'js');
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'caves', 'hubs'];
const source = files.map((f) => fs.readFileSync(path.join(DIR, f + '.js'), 'utf8')).join('\n');
const HELP = `
  const SH_RING = SHAPE_PRESETS.findIndex((s) => s.asteroids), SH_VOID = SHAPE_PRESETS.findIndex((s) => s.voidf || /Void Fleet/.test(s.name));
  const free = (t) => S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t] && !S.road[t] && !S.ramp[t];
  const spot = (cx, cy, rmin, rmax, ok) => { let best = null, bd = 1e9; for (let j = 2; j < S.H - 2; j++) for (let i = 2; i < S.W - 2; i++) { const d = dist(i, j, cx, cy); if (d < rmin || d > rmax || !free(tIdx(i, j)) || (ok && !ok(i, j))) continue; if (d < bd) { bd = d; best = [i, j]; } } return best; };
  const until = (fn, secs) => { for (let k = 0; k < 30 * secs && !fn(); k++) simStep(SIM_STEP); return !!fn(); };
  const wait = (secs) => until(() => false, secs);
  const quiet = () => { for (const P of S.players) P.ai = false; if (S.space) S.space.rocks = []; };
  const pad = (p, x, y, type) => { const z = S.zone[tIdx(x, y)], s = spot(x, y, 4, 16, (i, j) => [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]].every(([a, c]) => free(tIdx(a, c)) && S.zone[tIdx(a, c)] === z)); const b = addBuilding(p, type || 'launchpad', s[0], s[1], true); bump(b.stock, 'fuel', 8); return b; };
  const craft = (p, type, b) => { const u = addBot(p, type, b.x, b.y); u.bat = 100; if (b.ent === 'b') parkCraft(u, b); return u; };
  const nuke = (x, y, by) => { S.missiles.push({ owner: by === undefined ? 1 : by, from: 0, nuke: true, t: 0, dur: NUKE.flight, x0: 2, y0: 2, x1: x, y1: y }); };
  const blast = () => until(() => !S.missiles.some((m) => m.nuke), 60);
  const EVR = NUKE.radius + EVAC_MARGIN;
  Object.assign(globalThis, { SH_RING, SH_VOID, free, spot, until, wait, quiet, pad, craft, nuke, blast, EVR });
`;
const mk = () => {
  const c = { console, Math, JSON, Map, Set, WeakMap, WeakSet, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c); vm.runInContext(source, c); vm.runInContext(HELP, c); return c;
};
const run = (code) => { try { return JSON.parse(vm.runInContext(`(() => JSON.stringify((() => { ${code} })()))()`, mk())); } catch (e) { return { threw: String(e.stack).slice(0, 300) }; } };
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

const SCENE = (n, sh) => `
  const gap = (us) => { let m = 99; us.forEach((u, k) => us.forEach((v, q) => { if (q > k && !u.dead && !v.dead) m = Math.min(m, dist(u.x, u.y, v.x, v.y)); })); return +m.toFixed(2); };
  newGame({ seed: 9, mode: 'versus', shape: ${sh || 'SH_RING'}, size: 1 }); quiet();
  const L = getE(S.players[0].lander), E = getE(S.players[1].lander), up = L.y > S.H / 2 ? -1 : 1, gs = []; let P = null;
  for (let k = 0; k < ${n}; k++) { if (k % 2 === 0 && k < 6) P = pad(0, L.x, L.y); const u = craft(0, 'gunship', k < 6 ? P : { x: P.x, y: P.y }); if (k >= 6) { u.alt = 1; u.home = P.id; u.sf = { ph: 'hold', tx: u.x, ty: u.y }; } gs.push(u); }
  const ids = gs.map((u) => u.id), at = [L.x, L.y + up * 18], ok = () => gs.every((u) => !u.dead && u.sf && u.sf.ph === 'hold');
  // how far each moves in s seconds
  const drift = (s) => { const w = gs.map((u) => [u.x, u.y]); let far = 0; until(() => { gs.forEach((u, k) => { far = Math.max(far, dist(u.x, u.y, w[k][0], w[k][1])); }); return false; }, s); return +far.toFixed(2); };
`;

// ---- 1. Sent to a spot
for (const n of [2, 5, 6, 12]) {
  const r = run(`${SCENE(n)} const out = {}; applyOrder(0, 'command', [ids, { i: at[0], j: at[1] }]); let way = 0, tot = 0; const there = until(() => { if (gs.every((u) => u.sf && u.sf.ph === 'go' && dist(u.x, u.y, at[0], at[1]) > 5)) { tot++; if (gap(gs) > 0.5) way++; } return ok(); }, 40);
    out.there = there; out.gap = gap(gs); out.far = +Math.max(...gs.map((u) => dist(u.x, u.y, at[0] + 0.5, at[1] + 0.5))).toFixed(2); out.on = gs.filter((u) => dist(u.x, u.y, at[0] + 0.5, at[1] + 0.5) < 0.1).length; out.still = drift(6); out.rows = new Set(gs.map((u) => Math.round((u.y - at[1]) / 1.0))).size; out.way = tot ? +(way / tot).toFixed(2) : 1; return out;`);
  check(`${n} Gunships sent to a spot hold side by side round it, one on the spot itself, and stay put`, r.there && r.gap >= 1.35 && r.on === 1 && r.far < (n > 6 ? 4.6 : 3.2) && r.still < 0.1, r);
  if (n < 6) check('  and fly there abreast, not as one', r.way > 0.5, r);
}
{
  const r = run(`${SCENE(4)} gs.forEach((u) => { applyOrder(0, 'gunships', [[u.id], 'hold', 0, at[0], at[1]]); wait(3); }); const there = until(ok, 40); const g = gap(gs), still = drift(5); applyOrder(0, 'command', [ids, { i: at[0], j: at[1] }]); wait(6); return { there, g, still, again: gap(gs), on: gs.filter((u) => dist(u.x, u.y, at[0] + 0.5, at[1] + 0.5) < 0.1).length };`);
  check('Sent there one by one, each finds a free place beside the others; all sent again they still do', r.there && r.g >= 1.2 && r.still < 0.1 && r.again >= 1.35 && r.on === 1, r);
}
{
  const r = run(`${SCENE(1)} const u = gs[0]; applyOrder(0, 'command', [ids, { i: at[0], j: at[1] }]); return [u.task.x - at[0], u.task.y - at[1]];`);
  check('One alone goes to the very spot', JSON.stringify(r) === '[0.5,0.5]', r);
}
// ---- 2. On an attack
for (const n of [2, 4, 6]) {
  const r = run(`${SCENE(n)} const e = E.hp ?? E.armor, out = {}; applyOrder(0, 'command', [ids, { b: E.id, i: E.x, j: E.y }]); out.there = until(ok, 40); wait(9); const c = bCentre(E); out.gap = gap(gs); out.d = gs.map((u) => +dist(u.x, u.y, c.x, c.y).toFixed(1)); out.still = drift(6); out.shot = (E.hp ?? E.armor) < e; return out;`);
  check(`${n} Gunships sent at a building stand round it side by side, all in reach, and stay put`, r.there && r.gap >= 1.2 && r.d.every((d) => d <= 4.5) && r.still < 0.15 && r.shot, r);
}
{
  const r = run(`${SCENE(4)} const t = addBot(1, 'shuttle', L.x, L.y + up * 14); t.alt = 1; t.bat = 100; t.hp = t.maxHp = 900; t.sf = { ph: 'go', tx: L.x + 9, ty: L.y + up * 22, land: false }; t.mission = { kind: 'none', phase: 'x' };
    applyOrder(0, 'command', [ids, { foe: t.id, i: Math.floor(t.x), j: Math.floor(t.y) }]); let hit = 0, g = [], turn = 0, was = gs.map((u) => u.face); wait(9); for (let k = 0; k < 60; k++) { if (k % 15 === 0) { t.sf.tx = L.x + (k % 30 ? 9 : -9); t.sf.ph = 'go'; } const h = t.hp; wait(0.5); if (t.hp < h) hit++; g.push(gap(gs)); }
    return { hit, low: Math.min(...g), mid: g.sort((a, b) => a - b)[30], kind: gs.map((u) => u.task && u.task.type).join() };`);
  check('After a moving craft they keep up with it, firing, and keep apart', r.hit > 20 && r.mid > 0.9 && r.low > 0.4 && r.kind === 'hunt,hunt,hunt,hunt', r);
}
// ---- 3. Where the row must not go
{
  const r = run(`${SCENE(6)} const out = {}; for (const [n, i, j] of [['corner', 0, 0], ['side', S.W - 1, Math.floor(S.H / 2)]]) { applyOrder(0, 'command', [ids, { i, j }]); out[n] = { in: gs.every((u) => u.task.x >= 0.5 && u.task.y >= 0.5 && u.task.x <= S.W - 0.5 && u.task.y <= S.H - 0.5), gap: Math.min(...gs.flatMap((u, k) => gs.slice(k + 1).map((v) => dist(u.task.x, u.task.y, v.task.x, v.task.y)))) }; } return out;`);
  check('At the map\'s edge and in its corner they all stay on the map, and apart', !!r.corner && r.corner.in && r.side.in && r.corner.gap > 1.35 && r.side.gap > 1.35, r);
  const w = run(`${SCENE(5)} const lanes = S.space.lanes, near = (i, j) => Math.min(...lanes.map((l) => laneDist(l, i, j))); let n = 0, bad = 0, on = 0; for (let j = 3; j < S.H - 3; j += 2) for (let i = 3; i < S.W - 3; i += 2) { const q = near(i + 0.5, j + 0.5); if (q < 1.7 || q > 2.6) continue; n++; applyOrder(0, 'gunships', [ids, 'hold', 0, i, j]); if (gs.some((u) => near(u.task.x, u.task.y) < 1.55)) bad++; if (gs.some((u) => u.task.x === i + 0.5 && u.task.y === j + 0.5)) on++; }
    const pd = addBuilding(1, 'pdturret', E.x + 3, E.y - up * 4, true); let m = 0, hot = 0; for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, i = Math.floor(pd.x + dcos(a) * 8.4), j = Math.floor(pd.y + dsin(a) * 8.4); if (!inMap(i, j) || dist(i, j, pd.x, pd.y) <= 7.6) continue; m++; applyOrder(0, 'gunships', [ids, 'hold', 0, i, j]); if (gs.some((u) => dist(u.task.x, u.task.y, pd.x + 0.5, pd.y + 0.5) <= 7)) hot++; }
    return { n, bad, on, m, hot };`);
  check('Sent beside an asteroid\'s way or just out of a turret\'s reach, none is put in it', w.n > 10 && !w.bad && w.on === w.n && w.m > 5 && !w.hot, w);
}
{
  const r = run(`${SCENE(12)} applyOrder(0, 'command', [ids, { i: at[0], j: at[1] }]); until(ok, 40); wait(1); let far = 0; for (let k = 0; k < 4; k++) { if (k === 2) gs.forEach((u) => { u.face = 2; }); applyOrder(0, 'command', [ids, { i: at[0], j: at[1] }]); far = Math.max(far, drift(3)); }
    applyOrder(0, 'command', [ids, { i: at[0] + 4, j: at[1] }]); wait(6); return { far, moved: gs.every((u) => Math.abs(u.task.to[0] - at[0] - 4.5) < 0.01), gap: gap(gs) };`);
  check('Sent to the same spot again they stay where they are; to another, they go', r.far < 0.05 && r.moved && r.gap > 1.35, r);
  // (a Command Base with a turret 8 tiles to its side: from straight ahead it is out of the turret's reach)
  const g = (n) => run(`${SCENE(n)} const T = addBuilding(1, 'lander', 12, 40, true), pd = addBuilding(1, 'pdturret', 20, 40, true); let low = 99;
    gs.forEach((u, q) => { u.inside = 0; u.alt = 1; u.x = 12.5 + (q - n / 2) * 0.2; u.y = 40 + 16 * (L.y > 40 ? 1 : -1); u.sf = { ph: 'hold', tx: u.x, ty: u.y, land: false }; }); applyOrder(0, 'command', [ids, { b: T.id, i: T.x, j: T.y }]);
    for (let k = 0; k < 40; k++) { pd.stock.ammo = 4; wait(0.5); for (const u of gs) low = Math.min(low, u.dead ? 0 : dist(u.x, u.y, pd.x + 0.5, pd.y + 0.5)); } return { low: +low.toFixed(1), gap: gap(gs) };`.replace('n / 2', `${n} / 2`));
  const g4 = g(4), g6 = g(6);
  check('Spreading out round a target takes none into the reach of a turret beside it', g4.low > 7 && g6.low > 7 && g4.gap > 0.4, [g4, g6]);
  // (and flying in from the side, where the way in only just touches its reach)
  const e = run(`${SCENE(3)} const T = addBuilding(1, 'depot', Math.floor(S.W / 2), Math.floor(S.H / 2), true), pd = addBuilding(1, 'pdturret', T.x + 9, T.y, true), hp = T.armor = 9999; let low = 99;
    gs.forEach((u) => { u.inside = 0; u.alt = 1; u.face = Math.PI / 3 - Math.PI; u.x = T.x + 0.5 + dcos(Math.PI / 3) * 11; u.y = T.y + 0.5 + dsin(Math.PI / 3) * 11; u.sf = { ph: 'hold', tx: u.x, ty: u.y, land: false }; });
    applyOrder(0, 'gunships', [ids, 'attack', T.id]); for (let k = 0; k < 40; k++) { pd.stock.ammo = 8; T.armor = 9999; wait(0.5); for (const u of gs) low = Math.min(low, u.dead ? 0 : dist(u.x, u.y, pd.x + 0.5, pd.y + 0.5)); } return { low: +low.toFixed(1), gap: gap(gs) };`);
  check('Nor when the way in just touches its reach', e.low > 7 && e.gap > 0.4, e);
  const l = run(`${SCENE(5)} applyOrder(0, 'command', [ids, { i: at[0], j: at[1] }]); until(ok, 40); wait(1); const left = gs.slice().sort((u, v) => dist2(v.x, v.y, at[0] + 0.5, at[1] + 0.5) - dist2(u.x, u.y, at[0] + 0.5, at[1] + 0.5))[0];
    const was = dist(left.x, left.y, at[0] + 0.5, at[1] + 0.5); applyOrder(0, 'command', [[left.id], { i: at[0], j: at[1] }]); wait(4); const still = dist(left.x, left.y, at[0] + 0.5, at[1] + 0.5);
    applyOrder(0, 'gunships', [ids.filter((id) => id !== left.id), 'home']); wait(4); applyOrder(0, 'command', [[left.id], { i: at[0], j: at[1] }]); wait(8); return { was, still, now: dist(left.x, left.y, at[0] + 0.5, at[1] + 0.5) };`);
  check('One of a row sent there again keeps its place; when the others have left it takes the very spot', l.was > 2.5 && Math.abs(l.still - l.was) < 0.05 && l.now < 0.2, l);
  const v = run(`${SCENE(4)} nuke(L.x + 14, L.y + up * 20); S.missiles[0].t = NUKE.flight - 5; wait(0.5); applyOrder(0, 'evac', []); applyOrder(1, 'evac', []); blast(); wait(25); applyOrder(0, 'command', [ids, { b: E.id, i: E.x, j: E.y }]); until(ok, 40); wait(5); return { evac: !!S.evac, gap: gap(gs) };`);
  check('And after an evacuation, by anyone, they still spread out', v.evac && v.gap > 1.2, v);
}
{
  const r = run(`${SCENE(2)} const foe = addBot(1, 'gunship', E.x, E.y), w = addBot(0, 'warbot', L.x, L.y); const n = [[], [foe.id], [w.id], [999999], [ids[0], ids[0]], [ids[0], foe.id, 999999]].map((l) => orderGunships(0, l, 'hold', 0, at[0], at[1])); wait(1); return { n, foe: foe.task || null };`);
  check('An order with none of your Gunships in it (submarines only, say) does nothing and stops nothing', !r.threw && r.n.slice(0, 4).every((k) => !k) && r.n[5] === 1 && !r.foe, r);
}
{
  // (turrets at places of the test's own: any others gone; the Gunships set off from their own base)
  const FROM = `for (const b of S.buildings) if (!b.dead && b.owner !== 0 && BDEFS[b.type].pd) b.dead = true; const pdAt = (x, y) => { const b = addBuilding(1, 'pdturret', x, y, true); b.stock.ammo = 0; return b; };
    gs.forEach((u, k) => { u.inside = 0; u.alt = 1; u.x = L.x + (k - 2) * 0.4; u.y = L.y - up * 2; u.task = null; u.sf = { ph: 'hold', tx: u.x, ty: u.y, land: false }; }); const hold = (i, j) => { applyOrder(0, 'command', [ids, { i, j }]); };
    const near = (b) => Math.min(...gs.map((u) => dist(u.task.x, u.task.y, b.x + 0.5, b.y + 0.5))), far = (i, j) => Math.max(...gs.map((u) => dist(u.task.x, u.task.y, i + 0.5, j + 0.5)));`;
  const r = run(`${SCENE(6, 'SH_RING')} ${FROM} const b = pdAt(22, 12); hold(22, 4); return { far: far(22, 4), near: near(b) };`);
  check('With a turret behind the spot the rest line up before it: none is left on the far side', r.far < 5 && r.near > 7.3, r);
  const g = run(`${SCENE(4, "SHAPE_PRESETS.findIndex((q) => q.name === 'The Graveyard')")} ${FROM} const b = pdAt(17, 12), c = pdAt(17, 18); hold(13, 25); return { near: Math.min(near(b), near(c)), lane: Math.min(...S.space.lanes.map((l) => laneDist(l, 13.5, 25.5))) };`);
  check('A spot on an asteroid\'s way still keeps the row out of a turret\'s reach', g.lane < 1.6 && g.near > 7.3, g);
  const k = run(`${SCENE(5)} ${FROM} S.space.lanes = []; const x = Math.floor(S.W / 2), y = Math.floor(S.H / 2), b = pdAt(x, y); addBuilding(1, 'keep', x, y - 3, true); hold(x + 9, y); const a = near(b); hold(x + 9, y + 1); return { a, b: near(b), reach: BDEFS.pdturret.range + auraRange(b) };`);
  check('A turret by a Keep reaches further, and the row keeps clear of that too', k.reach > 7.5 && k.a > k.reach && k.b > k.reach, k);
  const m = run(`${SCENE(5)} ${FROM} S.space.lanes = []; const x = Math.floor(S.W / 2), y = Math.floor(S.H / 2), b = pdAt(x, y); hold(x + 7, y + 1); const d = gs.map((u) => dist(u.task.x, u.task.y, x + 0.5, y + 0.5)).sort((p, q) => p - q); return { spot: d[0], next: d[1] };`);
  check('A spot just out of a turret\'s reach keeps the rest of the row out of it too', m.spot > 7 && m.next > 7.3, m);
  const t = run(`${SCENE(5)} ${FROM} S.space.lanes = []; const x = Math.floor(S.W / 2), y = Math.floor(S.H / 2); hold(x, y); wait(30); const w = Math.max(...gs.map((u) => u.task.x)); const b = pdAt(x + 9, y), was = near(b); hold(x, y); return { was, now: near(b), spot: dist(x, y, b.x, b.y) };`);
  check('A turret finished beside a row since: sent there again, they move out of its reach', t.was < 7.3 && t.now > 7.3, t);
  const e = run(`${SCENE(12)} S.space.lanes = []; const T = addBuilding(1, 'depot', 1, 40, true); gs.forEach((u) => { u.inside = 0; u.alt = 1; u.x = T.x + 11; u.y = T.y + 4; u.sf = { ph: 'hold', tx: u.x, ty: u.y, land: false }; }); applyOrder(0, 'gunships', [ids, 'attack', T.id]);
    const turn = gs.map(() => 0); let q = 0; until(() => { T.armor = 9999; q++; gs.forEach((u, k) => { u.bat = 100; if (q > 900) turn[k] += Math.abs(wrapAngle(u.face - u.was)); u.was = u.face; }); return false; }, 40); return { turn: Math.max(...turn), gap: gap(gs) };`);
  check('Twelve round a target at the map\'s edge come to rest', e.turn < 0.5 && e.gap > 0.5, e);
}
// ---- 4. Their target gone, home again, a save, two runs
{
  const r = run(`${SCENE(4)} const D = addBuilding(1, 'depot', E.x, E.y - up * 9, true), out = {}; applyOrder(0, 'command', [ids, { b: D.id, i: D.x, j: D.y }]); out.gone = until(() => D.dead, 60); wait(8); out.kind = gs.map((u) => u.task && u.task.type).join(); out.gap = gap(gs); out.still = drift(4); applyOrder(0, 'gunships', [ids, 'home', 0, 0, 0]); out.home = until(() => gs.every((u) => u.inside), 60); return out;`);
  check('Their target destroyed they hold where they are, still apart; called home they all park', r.gone && r.gap >= 1 && r.still < 0.15 && r.home, r);
  const code = `${SCENE(6)} applyOrder(0, 'command', [ids, { b: E.id, i: E.x, j: E.y }]); wait(6); const j = serializeGame(); wait(12); const a = hashState() >>> 0, pos = gs.map((u) => [u.x, u.y]).join(); deserializeGame(j); wait(12); return { a, b: hashState() >>> 0, same: S.bots.filter((u) => u.owner === 0 && u.type === 'gunship').map((u) => [u.x, u.y]).join() === pos };`;
  const a = run(code), b = run(code);
  check('Saved and loaded on their way, they end up in the same places; two runs alike', a.same && a.a === a.b && a.a === b.a, [a, b]);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

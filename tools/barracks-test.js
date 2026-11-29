// Headless checks for the Barracks (the owner's ask of Nov 29 2026), each with the real game code:
//  1. A garrison of 25: Station here fills it to 25 (Bulwarks count), no more; it can be moved, an Outpost can't.
//  2. No land: building one claims no tiles, it goes beside an Outpost, but not out on no-one's ground.
//  3. It falls wrecked, not captured: the robots inside walk out, alive.
//  4. The rally point: it can be one, and a new warbot from the Bot Foundry is posted there.
//  5. Supply orders: Ammo up to 30 (GARRISON_KEEP), nothing else, and Haulers stock it.
//  6. The rival builds one when it needs one (aiBarracks): not with room at the front, yes with an army past the room of
//     its forward fort, near that fort, inside its land.
//  7. Saves and lockstep: a Barracks, its garrison, supply order and rally point and a rival's want of one survive a save
//     and play on alike; an old save without the rival's want loads; the same game twice gives the same hash.
// Run: node tools/barracks-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source, c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

const HELP = `
  const charged = () => { for (const u of S.bots) u.bat = 100; };
  const until = (fn, secs) => { for (let k = 0; k < 30 * secs && !fn(); k++) { if (k % 30 === 0) charged(); simStep(SIM_STEP); } return fn(); };
  const L0 = getE(S.players[0].lander), L1 = getE(S.players[1].lander);
  const army = (p, n, type) => { const L = getE(S.players[p].lander), out = []; for (let k = 0; k < n; k++) { const u = addBot(p, type || 'warbot', L.x, L.y); enterBuilding(u, L); out.push(u); } return out; };
  const owned = (p) => { let n = 0; for (let t = 0; t < S.owner.length; t++) if (S.owner[t] === p) n++; return n; };
  Object.assign(globalThis, { charged, until, L0, L1, army, owned });
`;
const versus = (seed, think) => `newGame({ seed: ${seed}, mode: 'versus', size: 1, rough: 0, rich: 3, events: false, murmur: 'off' });
  ${think ? '' : 'S.players[1].aiT = 1e9; // (the rival thinks no more)'}
  ${HELP}`;
const barracksAt = (p, dx, dy) => `preBuild(${p}, 'barracks', getE(S.players[${p}].lander).x + ${dx}, getE(S.players[${p}].lander).y + ${dy}, { road: true })`;

// ---- 1. A garrison of 25
{
  const r = run(mk(), `
    ${versus(61)}
    const b = ${barracksAt(0, 5, 2)}, o = preBuild(0, 'outpost', L0.x - 6, L0.y, { road: true });
    if (!b) return { b: false };
    army(0, 27); army(0, 2, 'bulwark');
    const sent = applyOrder(0, 'station', [b.id, -1]);
    until(() => b.garrison.length >= 25, 120); until(() => false, 10);
    const kinds = {}; for (const id of b.garrison) { const u = getE(id); kinds[u.type] = (kinds[u.type] || 0) + 1; }
    return { sent, n: b.garrison.length, cap: BDEFS.barracks.garrison, kinds, moves: movable(b), outpostMoves: o ? movable(o) : null,
      land: landFort(BDEFS.barracks), wrecks: wrecksFalling(BDEFS.barracks), guns: !!(BDEFS.barracks.gun || BDEFS.barracks.range || BDEFS.barracks.slots) };
  `);
  check('garrison: Station here fills a Barracks to 25 and no more', r.n === 25 && r.cap === 25, r);
  check('garrison: no guns, not a land fort; it can be moved, an Outpost can\'t', !r.guns && !r.land && r.wrecks && r.moves && r.outpostMoves === false, r);
}

// ---- 2. No land
{
  const r = run(mk(), `
    ${versus(62)}
    computeTerritory();
    const before = owned(0);
    const b = ${barracksAt(0, 6, 0)};
    computeTerritory();
    const after = owned(0);
    // (beside an Outpost, within 4 tiles: forts keep apart, a Barracks needn't)
    const o = preBuild(0, 'outpost', L0.x - 7, L0.y + 1, { road: true }); computeTerritory();
    let beside = false;
    for (let j = o.y - 2; j <= o.y + 2 && !beside; j++) for (let i = o.x - 2; i <= o.x + 2 && !beside; i++) if (canPlace(0, 'barracks', i, j).ok) beside = true;
    let outside = null;
    for (let t = 0; t < S.owner.length && outside === null; t++) if (S.owner[t] < 0 && inReach(0, t) && S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t]) outside = canPlace(0, 'barracks', t % S.W, (t / S.W) | 0);
    return { built: !!b, before, after, beside, outside };
  `);
  check('land: a Barracks claims no land (the colony holds as many tiles with it as without)', r.built && r.after === r.before, r);
  check('land: it goes beside an Outpost, but not out on no-one\'s ground', r.beside && r.outside && !r.outside.ok && /border/.test(r.outside.reason), r);
}

// ---- 3. Wrecked, not captured; the robots walk out
{
  const r = run(mk(), `
    ${versus(63)}
    const b = ${barracksAt(0, 5, 2)};
    const us = army(0, 10); for (const u of us) { exitBuilding(u); enterBuilding(u, b); }
    const inBefore = b.garrison.length;
    b.armor = 0; captureBuilding(b, 1);
    const alive = us.filter((u) => !u.dead).length, outside = us.filter((u) => !u.dead && !u.inside).length;
    until(() => false, 5);
    return { inBefore, dead: !!b.dead, owner: b.owner, alive, outside, gone: !S.buildings.some((x) => x.id === b.id && !x.dead) };
  `);
  check('falls: wrecked, not captured, and the 10 inside walk out alive', r.inBefore === 10 && r.dead && r.owner === 0 && r.alive === 10 && r.outside === 10 && r.gone, r);
}

// ---- 4. The rally point
{
  const r = run(mk(), `
    ${versus(64)}
    const b = ${barracksAt(0, 6, 2)}, f = preBuild(0, 'foundry', L0.x - 4, L0.y + 3, { road: true });
    const on = applyOrder(0, 'rallyPost', [b.id]);
    f.orders = { warbot: 1 };
    const n0 = S.bots.length; spawnFromFoundry(f);
    const u = S.bots.length > n0 ? S.bots[S.bots.length - 1] : null;
    until(() => u && u.inside === b.id, 60);
    return { on, rp: rallyPostOf(0) ? rallyPostOf(0).id : 0, id: b.id, post: u && u.post, inside: u && u.inside };
  `);
  check('rally point: a Barracks is the rally point, and a new warbot is posted there and walks in', r.on && r.rp === r.id && r.post === r.id && r.inside === r.id, r);
}

// ---- 5. Supply orders
{
  const r = run(mk(), `
    ${versus(65)}
    const b = ${barracksAt(0, 5, 2)};
    L0.stock.ammo = 60;
    for (let k = 0; k < 8; k++) applyOrder(0, 'keep', [b.id, 'ammo', 5]);
    const ammo = b.keep && b.keep.ammo;
    applyOrder(0, 'keep', [b.id, 'cement', 5]);
    const cement = (b.keep && b.keep.cement) || 0;
    until(() => (b.stock.ammo || 0) >= 10, 240);
    return { ammo, cement, most: GARRISON_KEEP.barracks.ammo, stocked: b.stock.ammo || 0 };
  `);
  check('supply orders: Ammo up to 30 and nothing else, and Haulers bring it', r.ammo === 30 && r.most === 30 && r.cement === 0 && r.stocked >= 10, r);
}

// ---- 6. The rival builds one when it needs one
{
  const setup = (fwd, n) => `
    ${versus(66, true)}
    S.difficulty = 'normal';
    const P = S.players[1];
    for (const g of ['cement', 'fiber', 'alloy', 'stone']) L1.stock[g] = (L1.stock[g] || 0) + 60;
    ${fwd ? `// a fort out towards the enemy, 16 tiles or more from its Command Base: its front
    let o = null;
    // (put down as a mission's setup does: out past where it could build in one go)
    const z = S.zone[tIdx(L1.x, L1.y)];
    for (let r = 16; r <= 24 && !o; r++) {
      const k = r / dist(L1.x, L1.y, L0.x, L0.y), i = Math.round(L1.x + (L0.x - L1.x) * k), j = Math.round(L1.y + (L0.y - L1.y) * k);
      for (let dj = -2; dj <= 2 && !o; dj++) for (let di = -2; di <= 2 && !o; di++) {
        const t = tIdx(i + di, j + dj);
        if (inMap(i + di, j + dj) && S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t] && !S.ramp[t] && S.zone[t] === z && S.owner[t] !== 0) {
          o = addBuilding(1, 'outpost', i + di, j + dj, true);
          for (const u of roadRouteTo(1, o) || []) setRoad(u % S.W, (u / S.W) | 0, true, 1);
        }
      }
    }
    computeTerritory();` : 'const o = null;'}
    army(1, ${n});
    P.massFor = { need: ${n}, until: 1e9 };
    let want = null, site = null;
    until(() => { if (P.barWant && !want) want = { ...P.barWant }; site = S.buildings.find((b) => !b.dead && b.owner === 1 && b.type === 'barracks'); return !!site; }, 150);
    return { want, fwd: !!o, site: site ? { x: site.x, y: site.y, land: S.owner[tIdx(site.x, site.y)], fromFort: o ? Math.round(dist(site.x, site.y, o.x, o.y)) : null } : null };
  `;
  const none = run(mk(), setup(false, 30));
  check('rival: with its Command Base its front (room for 40), no Barracks for 30 warbots', !none.want && !none.site, none);
  const small = run(mk(), setup(true, 8));
  check('rival: a small army that fits its forward fort, no Barracks', !small.want && !small.site, small);
  const yes = run(mk(), setup(true, 30));
  check('rival: 30 warbots to mass past its forward Outpost\'s room, it builds a Barracks near that fort, on its own land',
    yes.fwd && yes.want && yes.want.want >= 30 && yes.want.room === 10 && yes.site && yes.site.land === 1 && yes.site.fromFort <= 8, yes);
}

// ---- 7. Saves and lockstep
{
  const game = `
    ${versus(67)}
    const b = ${barracksAt(0, 5, 2)};
    army(0, 12); applyOrder(0, 'station', [b.id, 12]); applyOrder(0, 'rallyPost', [b.id]); applyOrder(0, 'keep', [b.id, 'ammo', 10]);
    L0.stock.ammo = 30;
    S.players[1].barT = 77; S.players[1].barWant = { x: L1.x, y: L1.y, until: 900, n: 1, want: 30, room: 10 };
    until(() => false, 60);
  `;
  const a = run(mk(), `${game} return { h: hashState(), save: serializeGame() };`);
  const b = run(mk(), `${game} return { h: hashState() };`);
  check('lockstep: the same game played twice gives the same hash', a.h === b.h, { a: a.h, b: b.h });
  const load = (save) => `
    newGame({ seed: 1, mode: 'colony', size: 0 });
    deserializeGame(${JSON.stringify(save)});
    const x = S.buildings.find((e) => e.type === 'barracks' && e.owner === 0);
    const seen = { n: x && x.garrison.length, keep: x && x.keep, rally: S.players[0].rallyPost === (x && x.id), want: S.players[1].barWant && S.players[1].barWant.n };
    for (let i = 0; i < 600; i++) simStep(SIM_STEP);
    return { ...seen, h: hashState() };
  `;
  const c = run(mk(), load(a.save)), c2 = run(mk(), load(a.save));
  check('saves: a Barracks, its garrison, supply order and rally point and a rival\'s want survive a save, and play on alike',
    c.h === c2.h && c.n === 12 && c.keep && c.keep.ammo === 10 && c.rally && c.want === 1, c);
  const o = JSON.parse(a.save);
  for (const P of o.players) { delete P.barT; delete P.barWant; }
  const e = run(mk(), `
    newGame({ seed: 1, mode: 'colony', size: 0 });
    let ok = true;
    try { deserializeGame(${JSON.stringify(JSON.stringify(o))}); for (let i = 0; i < 300; i++) simStep(SIM_STEP); } catch (err) { ok = String(err); }
    return { ok };
  `);
  check('saves: an old save without a rival\'s Barracks want loads and plays', e.ok === true, e);
}

console.log(fails ? `${fails} check(s) failed` : 'barracks: all checks passed');
process.exit(fails ? 1 : 0);

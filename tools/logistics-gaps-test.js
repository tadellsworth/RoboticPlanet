// Headless checks for the logistics gaps batch (the owner's ask of Nov 28 2026), each with the real game code:
//  1. Priority is delivery order: with one Hauler, a High-priority Depot's supply order is filled before a Normal one's,
//     whichever is nearer, and a Cargo Plane flies to a High place before a Normal one.
//  2. Stock caps (Hold at most, ORDERS.cap): the steps, a cap never under the store's own supply order, nothing more
//     brought past it, and what is over carried on to other storage.
//  3. Supply orders on garrisons (ORDERS.keep on a Keep, Bunker or Outpost): only Ammo (and a Keep's Crystal), up to
//     GARRISON_KEEP; Haulers stock an empty Keep with it.
//  4. Why short? (js/insight.js): an empty supply order says why (nothing makes it; no road).
//  5. A line's traffic (LINE): goods carried by a Freight Truck to and from a Depot counted, as goods a minute and busy.
//  6. The rival's settings (aiLogistics): supply orders on its Keeps and Bunkers while Ammo is to spare, its Fuel Tanks, a cap on a forward Depot,
//     High priority on a fort under attack and back once calm.
//  7. Saves and lockstep: caps, garrison orders, a line's record and a rival's own priority survive a save, an old save
//     without them loads, and the same game played twice gives the same hash.
// Run: node tools/logistics-gaps-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'insight'];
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
  const L0 = getE(S.players[0].lander);
  const only = (type, n) => { let k = 0; for (const u of S.bots) if (!u.dead && u.owner === 0 && u.type === type && k++ >= n) { u.dead = true; } S.bots = S.bots.filter((u) => !u.dead); };
  Object.assign(globalThis, { charged, until, L0, only });
`;
const colony = (seed) => `newGame({ seed: ${seed}, mode: 'colony', size: 1, rough: 0, rich: 3, events: false, murmur: 'off' });
  ${HELP}`;
const versus = (seed) => `newGame({ seed: ${seed}, mode: 'versus', size: 1, rough: 0, rich: 3, events: false, murmur: 'off' });
  S.players[1].aiT = 1e9; // (the rival thinks no more, but for what the test asks of it)
  ${HELP}`;

// ---- 1. Priority is delivery order
for (const highNear of [true, false]) {
  const r = run(mk(), `
    ${colony(41)}
    only('hauler', 1); only('truck', 0); only('roadtrain', 0);
    for (const g in L0.stock) L0.stock[g] = 0;
    L0.stock.cement = 6;
    const near = preBuild(0, 'depot', L0.x + 4, L0.y, { road: true }), far = preBuild(0, 'depot', L0.x - 8, L0.y, { road: true });
    if (!near || !far) return { near: !!near, far: !!far };
    applyOrder(0, 'keep', [near.id, 'cement', 5]); applyOrder(0, 'keep', [far.id, 'cement', 5]);
    const hi = ${highNear} ? far : near; // (the High one is the farther one first, then the nearer one)
    applyOrder(0, 'prio', [hi.id, 'high']);
    const lo = hi === near ? far : near;
    let loFirst = -1, hiFull = -1;
    for (let k = 0; k < 30 * 240 && (hiFull < 0 || loFirst < 0); k++) {
      if (k % 30 === 0) charged();
      simStep(SIM_STEP);
      if (hiFull < 0 && (hi.stock.cement || 0) >= 5) hiFull = S.time;
      if (loFirst < 0 && ((lo.stock.cement || 0) + (lo.inc.cement || 0)) > 0) loFirst = S.time;
    }
    return { hiFull, loFirst, hi: hi.stock.cement || 0, lo: lo.stock.cement || 0 };
  `);
  check(`priority: the High Depot (${highNear ? 'the farther' : 'the nearer'}) is stocked before the Normal one gets any`, r.hiFull > 0 && (r.loFirst < 0 || r.loFirst >= r.hiFull - 1), r);
}
{
  // A Cargo Plane's next run: two places supplied by air, the same need; the High one is flown to first.
  const r = run(mk(), `
    ${colony(43)}
    const af = preBuild(0, 'airfield', L0.x + 6, L0.y + 4, { road: true });
    if (!af) return { af: false };
    af.stock.cement = 40;
    const u = addBot(0, 'cargoplane', af.x, af.y); u.home = af.id; u.inside = af.id;
    const a = preBuild(0, 'depot', L0.x + 16, L0.y - 10), b = preBuild(0, 'depot', L0.x - 16, L0.y - 10);
    if (!a || !b) return { a: !!a, b: !!b };
    for (const d of [a, b]) { d.airSupply = true; d.keep = { cement: 10 }; d.born = 0; }
    const pick = () => { const run = airSupplyRun(u, af); return run ? run.c.id : 0; };
    applyOrder(0, 'prio', [b.id, 'high']); const toB = pick() === b.id;
    applyOrder(0, 'prio', [b.id, 'normal']); applyOrder(0, 'prio', [a.id, 'high']); const toA = pick() === a.id;
    return { toA, toB };
  `);
  check('priority: a Cargo Plane flies to the High place first', r.toA && r.toB, r);
}

// ---- 2. Stock caps
{
  const r = run(mk(), `
    ${colony(41)}
    const d = preBuild(0, 'depot', L0.x + 4, L0.y, { road: true });
    const steps = [];
    applyOrder(0, 'cap', [d.id, 'stone', -1]); steps.push(d.cap && d.cap.stone);
    for (let k = 0; k < 9; k++) applyOrder(0, 'cap', [d.id, 'stone', -1]);
    steps.push(d.cap.stone);
    applyOrder(0, 'cap', [d.id, 'stone', 1]); steps.push(d.cap.stone);
    for (let k = 0; k < 9; k++) applyOrder(0, 'cap', [d.id, 'stone', 1]);
    steps.push(d.cap ? d.cap.stone : 'none');
    const lander = applyOrder(0, 'cap', [L0.id, 'stone', -1]) === undefined && !L0.cap;
    // never under its own supply order
    applyOrder(0, 'cap', [d.id, 'cement', -1]); applyOrder(0, 'cap', [d.id, 'cement', -1]); applyOrder(0, 'cap', [d.id, 'cement', -1]); applyOrder(0, 'cap', [d.id, 'cement', -1]); applyOrder(0, 'cap', [d.id, 'cement', -1]); applyOrder(0, 'cap', [d.id, 'cement', -1]);
    applyOrder(0, 'keep', [d.id, 'cement', 20]);
    const floor = storeCap(d, 'cement');
    return { steps, lander, floor, capCement: d.cap.cement };
  `);
  check('caps: − from no cap is 150, down to 5, + steps back up and past 150 is no cap', JSON.stringify(r.steps) === JSON.stringify([150, 5, 10, 'none']), r);
  check('caps: the Command Base takes none', r.lander, r);
  check('caps: a cap never goes under the store\'s own supply order', r.capCement === 5 && r.floor === 20, r);
}
{
  const r = run(mk(), `
    ${colony(47)}
    const d = preBuild(0, 'depot', L0.x + 5, L0.y, { road: true });
    for (const b of S.buildings) if (b.owner === 0 && b.built && BDEFS[b.type].inp && BDEFS[b.type].inp.stone) b.paused = true; // (nothing burns Stone meanwhile)
    d.stock.stone = 30;
    const total0 = playerGoods(0).stone, base0 = L0.stock.stone || 0, used0 = (S.players[0].used || {}).stone || 0;
    for (let k = 0; k < 4; k++) applyOrder(0, 'cap', [d.id, 'stone', -1]); // 150, 80, 40, 20
    applyOrder(0, 'cap', [d.id, 'stone', -1]); // 10
    const capped = d.cap.stone;
    until(() => (d.stock.stone || 0) <= 10 && !(d.res.stone > 0), 120);
    const takes = storeTakes(d, 'stone');
    return { capped, stone: d.stock.stone || 0, base0, base: L0.stock.stone || 0, takes, total0, total: playerGoods(0).stone, used: ((S.players[0].used || {}).stone || 0) - used0 };
  `);
  check('caps: what is over a Depot\'s cap goes to other storage, and it takes no more', r.capped === 10 && r.stone <= 10 && r.stone >= 9 && !r.takes && r.base >= r.base0 + 10, r);
}

// ---- 3. Supply orders on garrisons
{
  const r = run(mk(), `
    ${versus(52)}
    only('hauler', 3);
    L0.stock.ammo = 60; L0.stock.crystal = 30; L0.stock.cement = 100;
    const k = preBuild(0, 'keep', L0.x + 7, L0.y + 2, { road: true }), bk = preBuild(0, 'bunker', L0.x - 5, L0.y + 3, { road: true });
    if (!k || !bk) return { k: !!k, bk: !!bk };
    const want0 = needsOf(k).find((e) => e[0] === 'ammo');
    applyOrder(0, 'keep', [k.id, 'ammo', 16]); applyOrder(0, 'keep', [k.id, 'crystal', 6]); applyOrder(0, 'keep', [k.id, 'cement', 10]);
    applyOrder(0, 'keep', [k.id, 'ammo', 100]); const most = k.keep.ammo; applyOrder(0, 'keep', [k.id, 'ammo', -(most - 16)]);
    applyOrder(0, 'keep', [bk.id, 'ammo', 6]); applyOrder(0, 'keep', [bk.id, 'crystal', 5]);
    until(() => (k.stock.ammo || 0) >= 16 && (k.stock.crystal || 0) >= 6 && (bk.stock.ammo || 0) >= 6, 240);
    return { empty: want0 ? want0[1] : 0, keep: k.keep, most, bunker: bk.keep, ammo: k.stock.ammo || 0, crystal: k.stock.crystal || 0, bAmmo: bk.stock.ammo || 0 };
  `);
  check('garrison orders: an empty Keep asks for no Ammo of itself', r.empty <= 0, r);
  check('garrison orders: Ammo and Crystal on a Keep (Cement refused), up to 40 Ammo; Ammo only on a Bunker', r.keep && r.keep.ammo === 16 && r.keep.crystal === 6 && !r.keep.cement && r.most === 40 && r.bunker.ammo === 6 && !r.bunker.crystal, r);
  check('garrison orders: Haulers stock the Keep and the Bunker before any warbot comes', r.ammo >= 16 && r.crystal >= 6 && r.bAmmo >= 6, r);
}

// ---- 4. Why short?
{
  const r = run(mk(), `
    ${colony(41)}
    for (const g in L0.stock) L0.stock[g] = 0;
    for (const b of S.buildings) if (b.owner === 0 && b.type === 'kiln') b.dead = true;
    S.buildings = S.buildings.filter((b) => !b.dead);
    const d = preBuild(0, 'depot', L0.x + 5, L0.y, { road: true }), off = preBuild(0, 'depot', L0.x - 9, L0.y + 6);
    applyOrder(0, 'keep', [d.id, 'cement', 10]); applyOrder(0, 'keep', [off.id, 'alloy', 5]);
    L0.stock.alloy = 20;
    until(() => false, 4);
    const a = whyNow(d), b = whyNow(off);
    return { a: a && a.text, b: b && b.text, starved: starvedGood(d), consumer: whyConsumer(d) && !whyConsumer(L0) };
  `);
  check('why short: an empty supply order with nothing making it says so', r.consumer && r.starved === 'cement' && /supply order of Cement is empty/.test(r.a || '') && /Cement Works/.test(r.a || ''), r);
  check('why short: one with no road to it says so', /no road/.test(r.b || ''), r);
}

// ---- 5. A line's traffic
{
  const r = run(mk(), `
    ${colony(41)}
    only('hauler', 0);
    L0.stock.cement = 60;
    const d = preBuild(0, 'depot', L0.x + 14, L0.y, { road: true });
    if (!d) return { d: false };
    const t = addBot(0, 'truck', L0.x, L0.y + 1);
    applyOrder(0, 'keep', [d.id, 'cement', 24]);
    L0.stock.asphalt = 0; applyOrder(0, 'keep', [d.id, 'asphalt', 5]); // (none to be had: it waits)
    until(() => (d.stock.cement || 0) >= 24, 300);
    for (let k = 0; k < 30 * 30; k++) simStep(SIM_STEP);
    const st = lineStats(d), g = d.ln ? d.ln.g.reduce((a, b) => a + b, 0) : 0;
    // a record a few minutes old rolls over and is gone from the rate
    const saved = JSON.parse(JSON.stringify(d.ln));
    S.time += 60 * (LINE.mins + 1);
    const old = lineStats(d);
    S.time -= 60 * (LINE.mins + 1); d.ln = saved;
    return { cement: d.stock.cement || 0, g, perMin: st && st.perMin, busy: st && st.busy, wait: st && st.wait, oldPerMin: old && old.perMin, lander: !!L0.ln };
  `);
  check('lines: a Freight Truck\'s loads to a Depot are counted, with how busy it was and how long the Depot waited', r.g >= 24 && r.perMin > 0 && r.busy > 0 && r.busy <= 1 && r.wait > 0 && r.wait <= 1, r);
  check('lines: a record older than the window counts for nothing', r.oldPerMin === 0, r);
}

// ---- 6. The rival's settings
{
  const r = run(mk(), `
    ${versus(52)}
    const L1 = getE(S.players[1].lander);
    const k = preBuild(1, 'keep', L1.x + 7, L1.y + 2, { road: true }), bk = preBuild(1, 'bunker', L1.x - 5, L1.y + 3, { road: true });
    const tank = preBuild(1, 'fueltank', L1.x + 3, L1.y - 5), arm = preBuild(1, 'armory', L1.x - 3, L1.y - 4);
    const near = preBuild(1, 'depot', L1.x + 4, L1.y - 2), far = preBuild(1, 'depot', L1.x - 14, L1.y, { reach: 20 });
    if (!k || !bk || !tank || !arm || !near || !far) return { k: !!k, bk: !!bk, tank: !!tank, arm: !!arm, near: !!near, far: !!far };
    const me = () => S.buildings.filter((b) => !b.dead && b.owner === 1);
    L1.stock.ammo = 5; aiLogistics(1, me(), L1);
    const poor = { keep: k.keep || null, bunker: bk.keep || null };
    L1.stock.ammo = 40; S.tick++; aiLogistics(1, me(), L1);
    const set = { keep: k.keep && { ...k.keep }, bunker: bk.keep && { ...bk.keep }, tank: tank.keep, near: near.cap || null, far: far.cap || null, poor };
    L1.stock.ammo = 20; S.tick++; aiLogistics(1, me(), L1); const still = k.keep && k.keep.ammo;
    L1.stock.ammo = 6; S.tick++; aiLogistics(1, me(), L1); const gone = !k.keep && !bk.keep;
    set.still = still; set.gone = gone;
    setKeep(k, 'ammo', 16); setKeep(bk, 'ammo', 6); L1.stock.ammo = 40; S.tick++; aiLogistics(1, me(), L1);
    // a fort under attack, low on Ammo, goes High; back once no enemy is near
    const w = addBot(1, 'warbot', k.x, k.y); w.inside = k.id; k.garrison.push(w.id); k.stock.ammo = 0;
    const foe = addBot(0, 'warbot', k.x + 3, k.y);
    aiLogistics(1, me(), L1); const hot = k.prio, flag = k.aiHot;
    foe.dead = true; S.bots = S.bots.filter((u) => !u.dead);
    aiLogistics(1, me(), L1); const calm = k.prio || 'normal';
    // a priority it didn't set (a player's, a site's) it leaves alone
    bk.prio = 'low'; const foe2 = addBot(0, 'warbot', bk.x + 2, bk.y); aiLogistics(1, me(), L1); const left = bk.prio;
    return { set, hot, flag, calm, left };
  `);
  check('rival: supply orders on its Keep and Bunker while it has Ammo to spare, none while short, gone again once short', r.set && !r.set.poor.keep && !r.set.poor.bunker && r.set.keep && r.set.keep.ammo === 16 && r.set.bunker && r.set.bunker.ammo === 6 && r.set.still === 16 && r.set.gone, r);
  check('rival: its Fuel Tank keeps Crude; a forward Depot holds at most 20 Ammo, one at home no cap', r.set && r.set.tank && r.set.tank.crude === 20 && r.set.far && r.set.far.ammo === 20 && !r.set.near, r);
  check('rival: a fort under attack and low on Ammo goes High, and back once calm', r.hot === 'high' && r.flag === 1 && r.calm === 'normal', r);
  check('rival: it leaves a priority it didn\'t set alone', r.left === 'low', r);
}

// ---- 7. Saves and lockstep
{
  const game = `
    ${versus(52)}
    L0.stock.ammo = 40; L0.stock.cement = 80; L0.stock.stone = 40;
    const k = preBuild(0, 'keep', L0.x + 7, L0.y + 2, { road: true }), d = preBuild(0, 'depot', L0.x + 14, L0.y, { road: true });
    addBot(0, 'truck', L0.x, L0.y + 1);
    applyOrder(0, 'keep', [k.id, 'ammo', 12]); applyOrder(0, 'keep', [d.id, 'cement', 20]);
    applyOrder(0, 'cap', [d.id, 'stone', -1]); applyOrder(0, 'cap', [d.id, 'stone', -1]);
    applyOrder(0, 'prio', [d.id, 'high']);
    k.aiHot = 1;
    until(() => false, 90);
  `;
  const a = run(mk(), `${game} return { h: hashState(), save: serializeGame() };`);
  const b = run(mk(), `${game} return { h: hashState() };`);
  check('lockstep: the same game played twice gives the same hash', a.h === b.h, { a: a.h, b: b.h });
  // (Loaded twice, on two devices as it were, it plays on the same: a multiplayer catch-up loads a save.)
  const load = `
    newGame({ seed: 1, mode: 'colony', size: 0 });
    deserializeGame(${JSON.stringify(a.save)});
    const d = S.buildings.find((x) => x.type === 'depot' && x.owner === 0), k = S.buildings.find((x) => x.type === 'keep' && x.owner === 0);
    const seen = { cap: d && d.cap, ln: !!(d && d.ln), keep: k && k.keep, hot: k && k.aiHot };
    for (let i = 0; i < 600; i++) simStep(SIM_STEP);
    return { ...seen, h: hashState() };
  `;
  const c = run(mk(), load), c2 = run(mk(), load);
  check('saves: caps, garrison orders, a line\'s record and a rival\'s priority survive a save, and play on alike', c.h === c2.h && c.cap && c.cap.stone === 80 && c.ln && c.keep && c.keep.ammo === 12 && c.hot === 1, c);
  const o = JSON.parse(a.save);
  for (const x of o.buildings) { delete x.cap; delete x.ln; delete x.aiHot; }
  const bad = JSON.parse(a.save); bad.buildings.find((x) => x.type === 'depot' && x.owner === 0).cap = { stone: 7 };
  const e = run(mk(), `
    newGame({ seed: 1, mode: 'colony', size: 0 });
    let old = true, refused = false;
    try { deserializeGame(${JSON.stringify(JSON.stringify(o))}); for (let i = 0; i < 300; i++) simStep(SIM_STEP); } catch (err) { old = String(err); }
    try { deserializeGame(${JSON.stringify(JSON.stringify(bad))}); } catch (err) { refused = true; }
    return { old, refused };
  `);
  check('saves: an old save without them loads and plays; a cap off the steps is refused', e.old === true && e.refused, e);
}

console.log(fails ? `${fails} check(s) failed` : 'logistics-gaps: all checks passed');
process.exit(fails ? 1 : 0);

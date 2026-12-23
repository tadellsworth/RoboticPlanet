// The rival's field Repair Station and Barracks follow its front (the owner's way, Dec 22 2026: move them, never build
// more and leave the old ones behind; aiMoveUp, aiMend, aiBarracks in js/ai.js), each with the real game code:
//  1. The front goes forward, fort by fort: a home Repair Station and one field one, which moves up behind each new
//     front with the Barracks, close by it; the home one stays; never more than two stations or two Barracks.
//  2. The front falls back: its forts lost, the field station and the Barracks come back to the new front.
//  3. With only one station left, out in the field, that one follows the front.
//  4. Never packed up: on the move with its base under attack, the old station still mends and the old Barracks still
//     holds its garrison, and the move is over (done or called off) within AI_MOVE_UP.wait.
//     Not needlessly: no move with an armed foe by the new front, nor with the front fort just hit; a move whose site a
//     foe comes to is called off, and the building stays; a warbot being mended when it moves is mended still.
//     With three colonies the front doesn't jump about with its rival of the minute (aiFieldFoe).
//     In Territories both stand only on ground it has built up without them, and don't stretch its reach (ttyBuilt).
//  5. The same game twice gives the same hash; a save in the middle of a move loads and plays on to the same hash.
//     An old save's want of a third station builds none.
//  6. A whole game's thinking (a Warlord with three forts taken for it): never more than two stations.
// Run: node tools/rival-move-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source, c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })() ?? null)`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// A Warlord rival (colony 2) that thinks only of its field stations and Barracks: two forts' worth of ground toward the
// player, a Barracks and a Repair Station at home, sixteen warbots. HELP is (re)defined on a loaded game too.
const HELP = `
  Object.assign(globalThis, {
    L0: getE(S.players[0].lander), L1: getE(S.players[1].lander),
    mine: () => S.buildings.filter((b) => !b.dead && b.owner === 1),
    of: (t) => mine().filter((b) => b.type === t && b.built), sitesOf: (t) => mine().filter((b) => b.type === t && !b.built),
    d: (a, b) => dist(a.x, a.y, b.x, b.y),
    // the rival's own thinking, only about these (and its roads); a station it wants built goes up at once
    think: () => {
      const me = mine(), counts = {}; for (const b of me) counts[b.type] = (counts[b.type] || 0) + 1;
      const lvl = aiLevel(1), P = S.players[1];
      aiBarracks(1, lvl, me, counts); aiMend(1, lvl, me, counts);
      if (P.mendWant && (counts.repair || 0) < P.mendWant.n) { const s = aiFindSpot(1, 'repair', L1); if (s) { preBuild(1, 'repair', s.x, s.y, { reach: 1, road: true, stock: { alloy: 3 } }); P.mendWant = null; } }
      globalThis.most = Math.max(most, stationsOf(mine()).length); globalThis.mostBar = Math.max(mostBar, of('barracks').length);
    },
    play: (secs, fn) => { for (let k = 0; k < Math.round(secs / SIM_STEP); k++) { if (S.tick % 30 === 0) { for (const u of S.bots) u.bat = 100; L1.stock.cement = 60; L1.stock.alloy = 60; think(); } simStep(SIM_STEP); if (fn && fn()) return true; } return !fn; },
    // the rival's forts out to n tiles from its base on the way to the player's, a chain of Outposts; the last is returned
    fort: (n) => {
      const D = d(L0, L1); let b = null;
      for (let k = Math.max(9, globalThis.chain || 0); k <= n; k += 5) { b = preBuild(1, 'outpost', Math.round(L1.x + (L0.x - L1.x) * k / D), Math.round(L1.y + (L0.y - L1.y) * k / D), { reach: 5, road: true }) || b; computeTerritory(); }
      globalThis.chain = n + 5;
      return b;
    },
    army: (p, n, at) => { const out = []; for (let k = 0; k < n; k++) { const u = addBot(p, 'warbot', at.x, at.y); out.push(u); } return out; },
  });
  globalThis.most = globalThis.most || 0; globalThis.mostBar = globalThis.mostBar || 0;
`;
const stage = (seed) => `newGame({ seed: ${seed}, mode: 'versus', difficulty: 'warlord', style: 'balanced', size: 3, rough: 0, rich: 3, shape: 0, events: false, murmur: 'off', humans: [0] });
  S.players[1].aiT = 1e9;
  ${HELP}
  S.time = 600;
  for (let k = 0; k < 8; k++) addBot(1, 'worker', L1.x, L1.y);
  preBuild(1, 'repair', L1.x + 3, L1.y + 3, { road: true, stock: { alloy: 3 } });
  preBuild(1, 'barracks', L1.x - 3, L1.y + 3, { road: true, stock: { ammo: 8 } });
  army(1, 16, L1);
`;
const seeds = [61, 62];

for (const seed of seeds) {
  const c = mk();
  // ---- 1. Forward
  const r = run(c, `${stage(seed)}
    const home = of('repair')[0].id, out = [];
    play(30);
    for (const f of [19, 39, 59]) {
      const F = fort(f);
      if (!F) { out.push(null); continue; }
      play(300);
      const st = of('repair'), field = st.find((b) => b.id !== home), bar = of('barracks')[0];
      out.push({ n: st.length, home: st.some((b) => b.id === home), field: field && Math.round(d(field, F)), bar: bar && Math.round(d(bar, F)), apart: field && bar && Math.round(d(field, bar)), far: Math.round(d(F, L1)), front: S.players[1].fieldF.id === F.id });
      globalThis.forts = (globalThis.forts || []).concat([F]);
    }
    globalThis.home = home;
    return { out, most, mostBar, moved: S.players[1].stats.moved || 0 };`);
  const outs = r.out.filter(Boolean);
  check(`seed ${seed}: forward: at each of ${outs.length} fronts the home station stands and the one field station is within 14 tiles`, outs.length >= 2 && outs.every((o) => o.n === 2 && o.home && o.front && o.field <= 14), r);
  check(`seed ${seed}: forward: the Barracks moves up with it, the station within 10 tiles of it`, outs.every((o) => o.bar <= 14 && o.apart <= 10), r);
  check(`seed ${seed}: forward: moved, not built: never more than two stations or two Barracks`, r.most === 2 && r.mostBar <= 2 && r.moved >= 3, r);

  // ---- 2. Back
  const b = run(c, `
    for (const F of of('outpost')) if (d(F, L1) > d(forts[0], L1) + 1) destroyBuilding(F, false, true); // (all past the first front)
    computeTerritory();
    play(420);
    const F = forts[0], st = of('repair'), field = st.find((x) => x.id !== home);
    return { n: st.length, home: st.some((x) => x.id === home), field: field && Math.round(d(field, F)), bar: of('barracks')[0] && Math.round(d(of('barracks')[0], F)), most };`);
  check(`seed ${seed}: back: with the forward forts lost, the field station and the Barracks return to the fort left`, b.n === 2 && b.home && b.field <= 14 && b.bar <= 14 && b.most === 2, b);

  // ---- 3. One left
  const one = run(c, `
    globalThis.chain = 24; fort(39); play(400);
    destroyBuilding(getE(home), false, true);
    const F = fort(59); if (!F) return null;
    const id = of('repair')[0].id, n0 = S.players[1].stats.moved;
    play(300);
    return { n: of('repair').length, moved: S.players[1].stats.moved - n0, field: Math.round(d(of('repair')[0], F)), same: of('repair')[0].id === id };`);
  check(`seed ${seed}: one left, out in the field: it follows the front, no other is built`, one && one.n === 1 && !one.same && one.field <= 14, one);
}

// ---- 4. Not needlessly
{
  const c = mk();
  const r = run(c, `${stage(61)}
    play(30); fort(19); play(300);
    const F = fort(39), field = () => of('repair').sort((a, b) => d(b, L1) - d(a, L1))[0], was = field().id;
    // an armed foe parked by the new front: no move
    const foe = army(0, 1, { x: F.x + 4, y: F.y })[0]; foe.maxHp = foe.hp = 1e6;
    const hold = () => { foe.x = F.x + 4.5; foe.y = F.y + 0.5; foe.inside = 0; foe.task = null; F.lastHit = -99; F.armor = 60; return false; };
    play(150, hold);
    const byFoe = { moving: !!field().moving, same: field().id === was };
    foe.dead = true; S.bots = S.bots.filter((u) => u !== foe);
    // the fort just hit: no move
    play(60, () => { F.lastHit = S.time; return false; });
    const hit = { moving: !!field().moving, same: field().id === was };
    F.lastHit = -99;
    // quiet: it moves, and a foe at its site calls it off
    const u = army(1, 1, field())[0]; u.hp = 2; enterBuilding(u, field());
    const began = play(120, () => !!field().moving);
    const site = began && getE(field().moving);
    const foe2 = army(0, 1, site || F)[0]; foe2.maxHp = foe2.hp = 1e6;
    const off = play(40, () => { foe2.x = site.x + 1.5; foe2.y = site.y + 1.5; foe2.task = null; return !field().moving; });
    const called = { off, same: field().id === was, site: !!(site && !getE(site.id)) };
    foe2.dead = true; S.bots = S.bots.filter((x) => x !== foe2);
    // and then it moves after all
    u.hp = Math.min(u.hp, 2);
    const done = play(500, () => field().id !== was);
    const mended = play(120, () => u.hp >= u.maxHp);
    return { byFoe, hit, began, called, done, mended, dead: !!u.dead };`);
  check('an armed foe by the new front: it stays', r.byFoe.same && !r.byFoe.moving, r);
  check('the front fort just hit: it stays', r.hit.same && !r.hit.moving, r);
  check('a foe at the new site: the move is called off, the station stays and works', r.began && r.called.off && r.called.same && r.called.site, r);
  check('quiet again: it moves, and a warbot that was being mended is mended', r.done && r.mended && !r.dead, r);
}

// ---- 4b. Its base under attack while they move
{
  const c = mk();
  const r = run(c, `${stage(62)}
    play(30); fort(19); play(300); fort(39);
    const began = play(200, () => mine().some((b) => b.type === 'repair' && b.moving));
    const old = mine().find((b) => b.type === 'repair' && b.moving), site = getE(old.moving), t0 = S.time;
    const u = army(1, 1, old)[0]; u.hp = 1; enterBuilding(u, old); u.task = { type: 'repair', bld: old.id };
    old.stock.alloy = 3;
    // the base under attack: its garrisons called home, foes at its gates; and the new site held up so that it stays on the move
    const foe = army(0, 3, L1); for (const f of foe) f.maxHp = f.hp = 1e6;
    let moving = 0, works = 0, up = 0;
    const hp0 = u.hp;
    play(15, () => { S.players[1].homeCall = S.time + 30; site.progress = Math.min(site.progress || 0, 0.5); for (const f of foe) { f.x = L1.x + 2.5; f.y = L1.y - 1.5; } if (old.moving && !old.dead) { moving++; if (old.built && !megaPacked(old) && !repairDry(old)) works++; } up = Math.max(up, u.hp); return false; });
    for (const f of foe) f.dead = true; S.bots = S.bots.filter((x) => !foe.includes(x));
    const over = play(AI_MOVE_UP.wait + 5, () => old.dead || !old.moving);
    return { began, moving, works, hp0, up, over, took: Math.round(S.time - t0), dead: !!u.dead };`);
  check('on the move with its base under attack: the old station works and mends, and the move ends in time', r.began && r.moving > 0 && r.works === r.moving && r.up > r.hp0 && r.over && r.took <= 260 && !r.dead, r);
  const o = run(mk(), `${stage(62)}
    play(30); fort(19); fort(39); play(300);
    const P = S.players[1], two = stationsOf(mine()).length;
    P.mendWant = { x: L1.x, y: L1.y, until: S.time + 120, n: 3 }; P.aiT = 0; // (as a save from when it built three had it; and its whole thinking on)
    let top = 0; for (let k = 0; k < 90 * 30; k++) { if (S.tick % 30 === 0) { L1.stock.cement = 60; L1.stock.alloy = 60; } simStep(SIM_STEP); top = Math.max(top, stationsOf(mine()).length); }
    return { two, top };`);
  check('an old save that wants a third station: it builds none', o.two === 2 && o.top === 2, o);
}

// ---- 4c. Three colonies: the front its field buildings face doesn't jump about with its rival of the minute
{
  const r = run(mk(), `newGame({ seed: 62, mode: 'versus', difficulty: 'warlord', players: 3, size: 3, rough: 0, shape: 0, events: false, murmur: 'off', humans: [0] });
    S.time = 600; const P = S.players[1], set = (q) => { P.rival = q; P.rivalUntil = 1e9; }, faces = () => { const L = aiFieldFoe(1); return S.players.findIndex((Q) => Q.lander === L.id); };
    set(0); const first = faces(), seen = [];
    for (let k = 0; k < 40; k++) { S.time += 30; set(k >> 1 & 1 ? 0 : 2); seen.push(faces()); }
    set(0); faces(); set(2); faces(); S.time += AI_MOVE_UP.turn - 20; const early = faces(); S.time += 25; const turned = faces();
    S.players[2].out = true; set(0); const out = faces();
    return { first, jumps: seen.filter((q) => q !== 0).length, early, turned, out };`);
  check('three colonies: its field buildings keep facing one foe while its rival changes by the minute, and turn once it stays changed', r.first === 0 && !r.jumps && r.early === 0 && r.turned === 2 && r.out === 0, r);
}

// ---- 4d. Territories: only on ground it has built up, and never what makes ground built up
{
  const r = run(mk(), `newGame({ seed: 11, mode: 'versus', difficulty: 'warlord', style: 'balanced', players: 2, size: 3, rough: 0, shape: 0, events: false, murmur: 'off', humans: [0], victory: 'territories' });
    S.players[1].aiT = 1e9; ${HELP}
    S.time = 600; const map = ttyMap(), at = (b) => map[tIdx(b.x, b.y)], home = at(L1), o = {};
    for (let t = 0; t < S.W * S.H; t++) if (!(S.owner[t] >= 0)) S.owner[t] = 1; // (all of the free ground its land: only the rule on territories keeps it out)
    const L = supLand(), n = S.terr.m.length, reach = () => ttyZones(1, L).r.reduce((a, v) => a + v, 0), next = S.terr.m.findIndex((m, k) => k !== home && L[home * n + k]);
    o.reach0 = reach();
    // a Barracks and a Repair Station side by side in the next territory: its reach is what it was
    const M = S.terr.m[next]; let put = 0;
    for (let q = 3; q < 9 && put < 2; q++) for (const [i, j] of [[M.x + q, M.y], [M.x - q, M.y], [M.x, M.y + q], [M.x, M.y - q]]) if (put < 2 && map[tIdx(i, j)] === next && preBuild(1, put ? 'repair' : 'barracks', i, j, { reach: 1 })) put++;
    o.put = put; o.reach1 = reach(); o.up = ttyBuilt(1)[next];
    // asked for a place right by that mast: none there while it only passes through, one there once an Outpost stands
    const ask = (type) => { const P = S.players[1], w = { x: M.x, y: M.y, until: S.time + 9, n: 3 }; P.noSpot = {}; P.barWant = type === 'barracks' ? w : null; P.mendWant = type === 'repair' ? w : null; const s = aiSearchSpot(1, type, L1); P.barWant = P.mendWant = null; return s ? map[tIdx(s.x, s.y)] === next ? 'there' : ttyBuilt(1)[map[tIdx(s.x, s.y)]] >= 2 ? 'built up' : 'passing' : 'none'; };
    o.before = [ask('barracks'), ask('repair')];
    for (let q = 2; q < 9 && !o.fort; q++) for (const [i, j] of [[M.x + q, M.y + 1], [M.x - q, M.y + 1], [M.x + 1, M.y + q], [M.x + 1, M.y - q]]) if (!o.fort && map[tIdx(i, j)] === next && preBuild(1, 'outpost', i, j, { reach: 1, road: true })) o.fort = 1;
    o.after = [ask('barracks'), ask('repair')]; o.reach2 = reach(); return o;`);
  check('Territories: a Barracks and a Repair Station in the next territory do not stretch its reach', r.put === 2 && r.reach1 === r.reach0 && r.up === 0, r);
  check('Territories: neither is put in a territory it only passes through; there once its Outpost stands in it', r.before.every((q) => q !== 'there' && q !== 'passing') && r.fort === 1 && r.after.every((q) => q === 'there'), r);
}

// ---- 5. The same twice, and a save in the middle of a move
{
  const go = `${stage(62)} play(30); fort(19); play(300); fort(39); const mid = play(200, () => mine().some((b) => b.type === 'repair' && b.moving) && mine().some((b) => b.moveFrom && b.progress > 0));`;
  const A = mk(), B = mk();
  const a = run(A, `${go} return { mid, h: hashState() >>> 0, json: serializeGame() };`), b = run(B, `${go} return { mid, h: hashState() >>> 0 };`);
  check('the same game twice, in the middle of a move: the same hash', a.mid && b.mid && a.h === b.h, { a: [a.mid, a.h], b: [b.mid, b.h] });
  const C = mk(); C.__json = a.json;
  const l = run(C, `deserializeGame(__json); ${HELP} return { h: hashState() >>> 0, moving: S.buildings.filter((x) => !x.dead && x.moving).length };`);
  check('saved in the middle of a move and loaded: the same hash, still moving', l.h === a.h && l.moving > 0, { a: a.h, l });
  const on = `const n0 = S.players[1].stats.moved || 0; play(240); return { h: hashState() >>> 0, moved: S.players[1].stats.moved - n0, most };`;
  const a2 = run(A, on), c2 = run(C, on), b2 = run(B, on);
  check('played on four minutes: the move is done, and all three hash the same', a2.h === c2.h && a2.h === b2.h && a2.moved > 0 && a2.most === 2, { a2, b2, c2 });
}

// ---- 6. Its whole thinking
{
  const c = mk();
  const r = run(c, `newGame({ seed: 61, mode: 'versus', difficulty: 'warlord', style: 'balanced', size: 3, rough: 0, rich: 3, shape: 0, events: false, murmur: 'off', humans: [0] });
    ${HELP}
    let top = 0, sites = 0;
    const go = (secs) => { for (let k = 0; k < Math.round(secs / SIM_STEP); k++) { if (S.tick % 30 === 0) { L1.stock.cement = Math.max(40, L1.stock.cement || 0); L1.stock.alloy = Math.max(30, L1.stock.alloy || 0); L0.armor = BDEFS.lander.armor; top = Math.max(top, stationsOf(mine()).length); sites = Math.max(sites, mine().filter((b) => b.type === 'repair').length); } simStep(SIM_STEP); if (S.winner >= 0) return; } };
    go(480); army(1, 14, L1); fort(19); go(240); fort(39); go(240); fort(54); go(240);
    return { top, sites, moved: S.players[1].stats.moved || 0, end: S.winner };`);
  check('its whole thinking, 20 minutes with its front moved up three times: two stations at most', r.top <= 2 && r.sites <= 3, r);
  console.log('     (' + JSON.stringify(r) + ')');
}

console.log(fails ? `${fails} check(s) failed` : 'rival-move: all checks passed');
process.exit(fails ? 1 : 0);

// Rivals on Titanium (js/ai.js: aiMillStays, aiPlateUp; the Titanium switch on).
//   1. Its Plate Mill's site, half its Alloy in, isn't called off after seven minutes because Chips stand at zero; one
//      that can't be finished (no road, ground lost, an enemy gun over it, twenty minutes gone) or has hardly been begun still is.
//   2. A robot on its way to a Bunker walks on: it isn't sent for Plate, which is no use in there.
//   3. One who came back without any isn't sent again at once, and one who got some may go again when it's shot off;
//      when it was last sent is in the save and the fingerprint, and a broken one is refused.
//   4. The site of its Titanium Mine, and of the Outpost for it, comes before everything on Normal, isn't called off after
//      two minutes, and with every place for a site taken the next one free is kept for it.
//   5. A Plate Mill on High that stands still because its box is full is emptied before any delivery, a person's too, but
//      after the Fuel for an empty Fuel Station: without that nothing moves.
//   6. Plate goes to a store where robots can put it on, past a nearer one where they can't (a Rail Station); what lies in one
//      goes on from there, but for its supply order. Set to fill first it gets the Plate all the same. A rival's and a person's.
//   7. A Mill far out beside a Rail Station a train serves, on High and always full: its Plate goes into that Station, not
//      65 tiles home by Hauler.
//   8. No Haulers, and water between the Mill and the Command Base: its Workers take the Plate to the Station beside it, and
//      never set out for the Command Base; on the same ground they do go there.
// Usage: node tools/titanium-rivals-test.js
'use strict';
const { game, run } = require('./titanium-colony.js');
let fails = 0;
const T0 = Date.now(), check = (ok, text, got) => { if (!ok) fails++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${text}${got === undefined ? '' : `  (${JSON.stringify(got)})`}`); };

console.log('1. the half-paid Plate Mill');
{
  const c = game();
  run(c, `
    /** A rival with a Mill's site 'age' s old, 'alloy' of its 6 Alloy in, no Chips anywhere and no place for another site: is it there after the next look? */
    globalThis.scene = (o) => {
      newGame({ seed: 5, size: 1, shape: 0, players: 2, difficulty: 'hard', humans: [], mode: 'versus', murmur: 'off', wildlife: 'off', caves: false, nuke: false, mega: false, advanced: true });
      S.time = ADV.at + 1500; S.tick = Math.round(S.time * 30);
      for (const Q of S.players) Q.aiT = 1e9;
      const P = S.players[1], L = getE(P.lander);
      for (let k = 0; k < 16; k++) addBot(1, 'worker', L.x + 0.5, L.y + 1.5);
      for (let k = 0; k < 4; k++) addBot(1, 'hauler', L.x + 0.5, L.y + 1.5);
      const b = tiPut(1, 'platemill', L.x + 5, L.y, 6);
      b.built = false; b.born = S.time - o.age; b.stock = { cement: 8, alloy: o.alloy, chip: 1 }; b.inc = {}; b.staff = 0;
      tiStock(1, 30); for (const q of S.buildings) if (q.owner === 1 && q !== b) q.stock.chip = 0;
      P.siteCap = 1;
      if (o.cut) b.unlinked = true;
      if (o.lost) S.owner[tIdx(b.x, b.y)] = 0;
      if (o.gun) { let g = null; for (let r = 2; r < 6 && !g; r++) for (let j = b.y - r; j <= b.y + r && !g; j++) for (let i = b.x - r; i <= b.x + r && !g; i++) if (inMap(i, j) && !S.bAt[tIdx(i, j)] && S.terrain[tIdx(i, j)] === T_GROUND) g = addBuilding(0, 'turret', i, j, true); g.stock.crystal = 20; g.stock.ammo = 20; gameMoves(true); updateDanger(); if (!gunCovers(1, tIdx(b.x, b.y))) throw new Error('no gun over it'); }
      aiThink(1);
      return !b.dead;
    };`);
  const stays = (o) => run(c, `return scene(${JSON.stringify(o)});`);
  const half = [stays({ age: 430, alloy: 3 }), stays({ age: 1100, alloy: 6 })];
  check(half.every(Boolean), 'half its Alloy in and no Chips to be had: it stays after 7 minutes, and after 18', half);
  const bare = [stays({ age: 300, alloy: 0 }), stays({ age: 430, alloy: 2 })];
  check(bare[0] && !bare[1], 'with less in it, 7 minutes as before', bare);
  const end = [stays({ age: 1210, alloy: 6 }), stays({ age: 430, alloy: 6, cut: 1 }), stays({ age: 430, alloy: 6, lost: 1 })];
  check(end.every((x) => !x), 'after 20 minutes, with no road to it, or on ground it lost, it is given up', end);
  const gun = [stays({ age: 430, alloy: 6, gun: 1 }), stays({ age: 300, alloy: 6, gun: 1 })];
  check(!gun[0] && gun[1], 'so it is after 7 minutes under an enemy gun, where nobody will build', gun);
}

console.log('2. robots on the way to a post');
{
  const c = game();
  run(c, `
    /** A rival (it plans nothing itself here) with Plate in its Command Base and a post ('type') toward the foe, two robots on the way there. 'fail': the Plate is gone as soon as one sets out. */
    globalThis.scene = (o) => {
      newGame({ seed: 5, size: 1, shape: 0, players: 2, difficulty: 'hard', humans: [], mode: 'versus', murmur: 'off', wildlife: 'off', caves: false, nuke: false, mega: false, advanced: true });
      S.time = ADV.at + 1; S.tick = Math.round(S.time * 30);
      for (const Q of S.players) Q.aiT = 1e9;
      const P = S.players[1], L = getE(P.lander), F = getE(S.players[0].lander), k = 1 / dist(L.x, L.y, F.x, F.y), at = (d) => [Math.round(L.x + (F.x - L.x) * k * d), Math.round(L.y + (F.y - L.y) * k * d)];
      for (const u of S.bots) if (u.owner === 1 && isArmy(u)) u.dead = true;
      const [x, y] = at(14); for (let j = y - 6; j <= y + 6; j++) for (let i = x - 6; i <= x + 6; i++) if (inMap(i, j)) S.owner[tIdx(i, j)] = 1; // (a Bunker stands on its own land alone)
      const post = tiPut(1, o.type, x, y, 5), w = at(2), us = [];
      P.ti = { t: -1, look: S.time, id: 0, site: 0, n: 0, wait: 0, fit: 0 };
      L.stock.plate = 8;
      for (let n = 0; n < 2; n++) { const u = addBot(1, 'warbot', w[0] + 0.5, w[1] + 0.5); u.task = { type: 'garrison', bld: post.id }; post.garInc++; us.push(u); }
      return { P, L, post, us };
    };`);
  const to = (type) => run(c, `
    const { us } = scene({ type: '${type}' }); let went = 0; const seen = us.map(() => 0);
    tiGo(40, () => { if (S.tick % 30 === 0) aiPlateUp(1); us.forEach((u, i) => { const t = u.task && u.task.plate ? 1 : 0; if (t && !seen[i]) went++; seen[i] = t; }); });
    return { went, inside: us.filter((u) => u.inside).length, plated: us.filter((u) => u.pl > 0).length };`);
  const bunker = to('bunker'), outpost = to('outpost');
  check(outpost.went === 2 && outpost.plated === 2 && outpost.inside === 2, 'to an Outpost: each fetches Plate on the way', outpost);
  check(bunker.went === 0 && bunker.inside === 2, 'to a Bunker: straight there', bunker);

  // Four stand in the Outpost, and the Plate is always gone as soon as one has set out for it; a moment later there is some again.
  const r = run(c, `
    const { P, L, post, us } = scene({ type: 'outpost' }); for (let n = 0; n < 2; n++) us.push(addBot(1, 'warbot', post.x + 0.5, post.y + 1.5));
    for (const u of us) { u.task = null; post.garInc = 0; enterBuilding(u, post); }
    const at = us.map(() => []), was = us.map(() => 0);
    tiGo(120, () => {
      L.stock.plate = us.some((u) => u.task && u.task.plate) ? 0 : 8;
      if (S.tick % 30 === 0) aiPlateUp(1);
      us.forEach((u, i) => { const t = u.task && u.task.plate ? 1 : 0; if (t && !was[i]) at[i].push(S.time); was[i] = t; });
    });
    const gap = Math.min(...at.map((a) => (a.length > 1 ? a[1] - a[0] : 999))), u = us.find((q) => q.plT !== undefined) || us[0], sent = u.plT !== undefined;
    L.stock.plate = 8; plateOn(u, L, true); return { trips: at.map((a) => a.length), gap, sent, free: u.plT === undefined && u.pl > 0 };`);
  check(r.trips.some((n) => n === 2) && r.trips.every((n) => n <= 2) && r.gap >= 90, 'one who came back without any is let be for a minute and a half', r);
  check(r.sent && r.free, 'one who puts some on may go again when it is shot off', r);
}

console.log('3. saved, and in the fingerprint');
{
  const c = game();
  const r = run(c, `
    newGame({ seed: 5, size: 1, shape: 0, players: 2, difficulty: 'hard', humans: [], mode: 'versus', murmur: 'off', wildlife: 'off', caves: false, nuke: false, mega: false, advanced: true });
    S.time = ADV.at + 1; S.tick = Math.round(S.time * 30);
    const L = getE(S.players[1].lander), u = addBot(1, 'warbot', L.x + 0.5, L.y + 2.5), h0 = hashState();
    u.plT = S.time - 5; const h1 = hashState(), save = serializeGame();
    deserializeGame(save); const back = S.bots.find((v) => v.id === u.id).plT, h2 = hashState();
    const refused = (v) => { const o = JSON.parse(save); o.bots.find((q) => q.id === u.id).plT = v; try { deserializeGame(JSON.stringify(o)); return false; } catch (e) { return true; } };
    return { seen: h0 !== h1, back: back === u.plT, same: h1 === h2, bad: [refused('x'), refused(-4), refused({})] };`);
  check(r.seen && r.back && r.same, 'when a robot was last sent goes with the save and shows in the fingerprint', r);
  check(r.bad.every(Boolean), 'a broken one is refused', r.bad);
}

console.log('4. its Titanium Mine');
{
  const c = game();
  const r = run(c, `
    const out = {};
    for (const how of ['own land', 'no land', 'all taken', 'poor']) {
      newGame({ seed: 5, size: 1, shape: 0, players: 2, difficulty: 'warlord', humans: [], mode: 'versus', murmur: 'off', wildlife: 'off', caves: false, nuke: false, mega: false, advanced: true });
      S.time = ADV.at + 1; S.tick = Math.round(S.time * 30);
      for (const Q of S.players) Q.aiT = 1e9;
      const P = S.players[1], L = getE(P.lander), t = aiTiSpot(1, L), x = t % S.W, y = Math.floor(t / S.W);
      for (const type of ['smelter', 'smelter', 'foundry']) tiPut(1, type, L.x + 5, L.y, 8);
      for (let k = 0; k < 16; k++) addBot(1, 'worker', L.x + 0.5, L.y + 1.5);
      for (let k = 0; k < 14; k++) addBot(1, 'warbot', L.x + 0.5, L.y + 1.5);
      tiStock(1, 30);
      if (how !== 'no land') for (let j = y - 5; j <= y + 5; j++) for (let i = x - 5; i <= x + 5; i++) if (inMap(i, j)) S.owner[tIdx(i, j)] = 1;
      const fill = []; if (how === 'all taken') while (siteCount(1) < MAX_SITES) { const b = tiPut(1, 'charger', L.x - 5, L.y, 12); b.built = false; b.born = S.time; fill.push(b); }
      if (how === 'all taken') for (let j = y - 5; j <= y + 5; j++) for (let i = x - 5; i <= x + 5; i++) if (inMap(i, j)) S.owner[tIdx(i, j)] = 1;
      P.ti = undefined;
      const me = S.buildings.filter((b) => !b.dead && b.owner === 1);
      aiTitanium(1, me, L, {}, false);
      const b = getE(P.ti.site);
      out[how] = b ? [b.type, b.prio, b.sitePrio] : [P.nukeSlot === S.time];
      if (how === 'poor') { // (its Mine's site stands two minutes and Fiber is at zero, with no other site to be had)
        const o = tiPut(1, 'charger', L.x - 5, L.y, 12); o.built = false; o.born = S.time; o.stock = { ...siteCost(o) }; P.siteCap = 1; // (its one usual place taken)
        b.born = S.time - 130; b.stock = {}; b.inc = {}; for (const q of S.buildings) if (q.owner === 1) q.stock.fiber = 0; aiThink(1); out[how] = !b.dead;
        b.born = S.time - 430; b.stock = {}; b.inc = {}; for (const q of S.buildings) if (q.owner === 1) q.stock.fiber = 0; aiThink(1); out.end = b.dead;
      }
    }
    return out;`);
  check(JSON.stringify(r['own land']) === '["mine","high",1]' && JSON.stringify(r['no land']) === '["outpost","high",1]', 'the Mine\'s site, or the Outpost\'s, is on High until it is built', r);
  check(r['all taken'][0] === true, 'every place for a site taken: the next one free is kept for it', r['all taken']);
  check(r.poor === true && r.end === true, 'no Fiber: it stays after two minutes, and is given up after seven', [r.poor, r.end]);
}

console.log('5. a full Plate Mill');
{
  const c = game();
  const who = (ai, prio) => run(c, `
    tiGame(5, 1); const P = S.players[0], L = getE(P.lander); P.ai = ${ai};
    for (const u of S.bots) if (u.owner === 0) u.dead = true;
    const m = tiPut(0, 'platemill', L.x + 5, L.y, 6); m.stock = { plate: 6 }; ${prio ? `m.prio = '${prio}';` : ''}
    const k = tiPut(0, 'smelter', L.x - 5, L.y, 6), k2 = tiPut(0, 'smelter', L.x - 5, L.y, 8); k.prio = k2.prio = 'high'; k.born = k2.born = 0;
    tiStock(0, 40); for (const b of S.buildings) if (b.owner === 0 && !BDEFS[b.type].store && b !== m) b.stock = {};
    computeZones(); const hs = [0, 1].map(() => addBot(0, 'hauler', L.x + 0.5, L.y + 1.5));
    dispatch(0); return hs.map((u) => (u.task && u.task.type === 'haul' ? getE(u.task.src).type + '>' + getE(u.task.dst).type : u.task ? u.task.type : 'none')).sort();`);
  const high = [who(false, 'high'), who(true, 'high')], normal = who(false, '');
  check(high.every((h) => h.includes('platemill>lander')), 'on High, a Hauler fetches its Plate first, a person\'s and a rival\'s', high);
  check(normal.length === 2 && !normal.includes('platemill>lander'), 'on Normal, deliveries first, as ever', normal);
  const dry = (n, type) => run(c, `
    tiGame(5, 1); const P = S.players[0], L = getE(P.lander); P.ai = false;
    for (const u of S.bots) if (u.owner === 0) u.dead = true;
    const m = tiPut(0, '${type}', L.x + 5, L.y, 6), f = tiPut(0, 'charger', L.x - 5, L.y, 6); m.stock = { ${type === 'platemill' ? 'plate: 6' : 'mparts: 12'} }; m.prio = 'high'; f.stock = {}; f.energy = 0; if (!chargerDry(f)) throw new Error('not dry');
    tiStock(0, 40); computeZones(); const hs = Array.from({ length: ${n} }, () => addBot(0, 'hauler', L.x + 0.5, L.y + 1.5));
    dispatch(0); return hs.map((u) => (u.task && u.task.type === 'haul' ? getE(u.task.src).type + '>' + getE(u.task.dst).type : u.task ? u.task.type : 'none')).sort();`);
  const one = [dry(1, 'platemill'), dry(1, 'machineshop')], two = dry(2, 'platemill');
  check(one.every((h) => h[0] === 'lander>charger') && two.includes('lander>charger') && two.includes('platemill>lander'), 'the Fuel for an empty Fuel Station goes first, then the Mill', [one, two]);
}

console.log('6. where Plate goes');
{
  const c = game();
  run(c, `
    /** Colony 0 with a full Plate Mill, a Rail Station nearer to it than the Command Base, and four Haulers. */
    globalThis.scene = (ai, o = {}) => {
      tiGame(5, 1); const P = S.players[0], L = getE(P.lander); P.ai = ai; P.aiT = 1e9;
      for (const u of S.bots) if (u.owner === 0) u.dead = true;
      const m = tiPut(0, 'platemill', L.x + 6, L.y, 6), q = tiPut(0, 'station', m.x, m.y, 5), D = o.depot ? tiPut(0, 'depot', m.x, m.y, 8) : null;
      if (dist2(m.x, m.y, q.x, q.y) >= dist2(m.x, m.y, L.x, L.y)) throw new Error('the Station is no nearer');
      computeZones(); for (let k = 0; k < 4; k++) addBot(0, 'hauler', L.x + 0.5, L.y + 1.5).bat = 100;
      return { P, L, m, q, D };
    };`);
  const full = (ai) => run(c, `const { L, m, q } = scene(${ai}); m.stock = { plate: 6 }; tiGo(60); return [L.stock.plate || 0, q.stock.plate || 0, m.stock.plate || 0];`);
  const p = full(false), r = full(true);
  check([p, r].every((g) => g[0] >= 5 && g[1] === 0), 'out of the Mill, past a Rail Station that is nearer, to the Command Base', [p, r]);
  const lies = run(c, `const { L, q } = scene(false); q.stock.plate = 9; q.keep = { plate: 4 }; tiGo(90); return [L.stock.plate || 0, q.stock.plate || 0];`);
  check(lies[0] === 5 && lies[1] === 4, 'what lies in the Station goes on to it, all but its supply order of 4', lies);
  const fill = run(c, `const { L, m, q } = scene(false); m.stock = { plate: 6 }; q.smode = 'fill'; tiGo(90); return [L.stock.plate || 0, q.stock.plate || 0];`);
  check(fill[0] === 0 && fill[1] >= 5, 'a Station set to fill first gets it, and keeps it', fill);
  const other = run(c, `const { m, q } = scene(false); return ['cement', 'mparts', 'plate'].map((g) => storeFor(0, g, m.x + 0.5, m.y + 0.5, null, m).type);`);
  check(other[0] === 'station' && other[1] === 'station' && other[2] === 'lander', 'other goods go to the nearest store, as ever', other);
  const only = run(c, `const { L, m, q } = scene(false); L.reject = { plate: true }; m.stock = { plate: 6 }; tiGo(60); return [L.stock.plate || 0, q.stock.plate || 0];`);
  check(only[0] === 0 && only[1] >= 5, 'with no such store to take it, to the nearest there is', only);
}

console.log('7. a far Mill by a railway, 8. no Haulers');
{
  const c = game();
  run(c, `
    /**
     * A flat strip north of colony 0's Command Base (30, 77), a road up it, a Plate Mill on it that never lacks anything and a
     * Rail Station beside that. 'rail': the Mill at the far end, a railway home with a Freight Train, three Haulers and three
     * Smelters by the Command Base. Without: the Mill 6 tiles out, seven Workers, no Haulers; 'water': a strait between.
     * 'secs' played: which way the Plate went (trips), what each store has.
     */
    globalThis.strip = (o) => {
      newGame({ seed: 5, mode: 'colony', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
      S.settings.advanced = true; for (const P of S.players) { P.aiT = 1e9; P.mpOff = 1; }
      for (const u of S.bots) if (u.owner === 0) u.dead = true;
      const L = getE(S.players[0].lander), my = o.rail ? 14 : 71;
      for (let j = 6; j <= 81; j++) for (let i = 24; i <= 44; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; for (const k of ['elev', 'ramp', 'res', 'amt', 'owner', 'road', 'rail']) S[k][t] = 0; }
      if (o.water) for (let i = 0; i < S.W; i++) for (const j of [73, 74]) { const t = tIdx(i, j); S.terrain[t] = T_WATER; S.res[t] = S.ramp[t] = 0; }
      computeZones();
      for (let j = 8; j <= 78; j++) if (S.terrain[tIdx(32, j)] === T_GROUND) setRoad(32, j, true, 0);
      setRoad(31, 77, true, 0);
      if (o.rail) for (let j = 12; j <= 76; j++) setRail(tIdx(33, j), true, 0);
      computeZones();
      const bot = (type, x, y) => { const u = addBot(0, type, x + 0.5, y + 0.5); u.bat = 100; return u; };
      const q = addBuilding(0, 'station', 33, o.rail ? 11 : my - 2, true), m = addBuilding(0, 'platemill', 31, my, true);
      if (o.rail) { const A = addBuilding(0, 'station', 33, 77, true); enterBuilding(addBot(0, 'freight', A.x, A.y - 1), A); S.railVer = (S.railVer || 0) + 1; }
      m.limit = -1; m.prio = 'high'; bot('worker', m.x, m.y);
      const fs = [76, 50, 30, o.rail ? 16 : my - 5].map((y) => addBuilding(0, 'charger', 31, y, true));
      if (o.rail) { for (const y of [70, 66, 62]) { addBuilding(0, 'smelter', 31, y, true).limit = -1; bot('worker', 31, y); } for (let k = 0; k < 3; k++) bot('hauler', 32, 40 + 6 * k); }
      else for (const y of [my - 1, 76]) for (let k = 0; k < 3; k++) bot('worker', 32, y);
      L.stock = { ore: 900, alloy: 300, fuel: 200, cement: 100 }; computeZones();
      if (!o.rail && (S.zone[tIdx(m.x, m.y)] !== S.zone[tIdx(L.x, L.y)]) !== !!o.water) throw new Error('the ground is not as asked');
      if (o.off) q.reject = { plate: true };
      if (o.lies) { q.stock.plate = o.lies; m.paused = true; }
      const trips = { base: 0, station: 0 }, was = new Map();
      tiGo(o.secs, () => {
        if (!m.paused) { m.stock.alloy = 3; m.stock.titanium = 4; }
        for (const f of fs) { f.stock.fuel = 4; f.energy = 100; }
        for (const u of S.bots) if (!u.dead && u.owner === 0 && u.task && u.task.type === 'haul' && u.task.good === 'plate' && was.get(u.id) !== u.task && !BOTS[u.type].rail) { was.set(u.id, u.task); if (getE(u.task.src) === m || o.lies) trips[u.task.dst === L.id ? 'base' : 'station']++; }
      });
      return { trips, base: L.stock.plate || 0, station: q.stock.plate || 0, mill: m.stock.plate || 0 };
    };`);
  const go = (o) => run(c, `return strip(${JSON.stringify(o)});`);
  const far = go({ rail: 1, secs: 300 });
  check(far.trips.base === 0 && far.trips.station >= 5, 'a far Mill on High: into the Rail Station beside it, for the train to take home', far);
  const wet = go({ water: 1, secs: 150 });
  check(wet.trips.base === 0 && wet.station >= 8, 'no Haulers, the Command Base across the water: into the Station beside the Mill', wet);
  const none = [go({ water: 1, secs: 60, off: 1 }), go({ water: 1, secs: 60, lies: 6 })];
  check(none.every((r) => r.trips.base + r.trips.station === 0) && none[1].station === 6, 'with no other store to take it, nobody sets out for one across the water', none);
  const dry = go({ secs: 150 });
  check(dry.trips.station === 0 && dry.base >= 5, 'on the same ground, to the Command Base', dry);
}

console.log(fails ? `${fails} FAILED (${Math.round((Date.now() - T0) / 1000)} s)` : `All passed (${Math.round((Date.now() - T0) / 1000)} s).`);
process.exit(fails ? 1 : 0);

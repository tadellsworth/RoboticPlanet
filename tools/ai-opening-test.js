// The Warlord's opening (Warlord and Sovereign: AI_OPEN_SHARP, AI_PLAN_SHARP, aiPlantRoom, AI_CUT in js/ai.js), each with the real game code:
//  1. Played: its first Grove Planter stands early (four maps, both colonies a Warlord).
//  2. The order it builds in, with every good in store and each site finished at once: the first Planter before the second Harvester, the
//     second Planter after the Bot Foundry and before the second Quarry, the third Mine straight after the second Smelter. A Commander's
//     order is the plain plan's.
//  3. Where a Planter goes: to ground it can plant and its own Harvester reaches, not into a pocket beside the Harvester, nor to a wide
//     field no Harvester reaches. A Commander's goes to the pocket, as ever.
//  4. Short of Fiber with ripe groves uncut on its land: one more Harvester, past the usual limit on sites, first in line for its goods, five
//     at most and one at a time. Not with Fiber in store, not with few groves or groves still growing, not for a Commander.
//  5. The Hollow, where nothing can be planted: no Planter, the plain plan's order, and no Harvester out of turn.
//  6. No extra Harvester while the Smelter, Chip Fab or Bot Foundry is missing.
//  7. Saving for a Viaduct: the Chip Fab rests while Alloy is short, and works while only Cement is. A Commander's rests either way.
//  8. No Ammo Plant and no site for one by minute 5: one goes up, also with every place for a site taken and while it saves; behind a
//     Chip Fab that is missing too, which gets past the saving as well. With no spot for one, the Bot Foundry makes warbots without it.
// Run: node tools/ai-opening-test.js
const { readFileSync } = require('node:fs');
const path = require('node:path');

const modules = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories'];
const code = modules.map((name) => readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8')).join('\n');
const game = new Function('sfx', code + `
  const start = (level, shape, seed, humans = [0], size = 3) => {
    newGame({ shape: SHAPE_PRESETS.findIndex((p) => p.name === shape), seed, size, players: 2, humans, mode: 'versus', difficulty: level, style: 'balanced',
      nuke: false, mega: true, events: false, murmur: 'off', upgrades: 'off' });
    return { P: S.players[1], L: getE(S.players[1].lander) };
  };
  const mine = (type) => S.buildings.filter((b) => !b.dead && b.owner === 1 && (!type || b.type === type));
  const goods = (L, o) => { for (const b of mine()) for (const g in b.stock) b.stock[g] = 0; for (const g of ['fiber', 'cement', 'stone', 'alloy', 'chip', 'crystal', 'ore', 'fuel']) L.stock[g] = o && o[g] !== undefined ? o[g] : 60; };
  /** What colony 1 puts up, one after the other, n of them or (n = 0) till its opening is done: every good in store, each site done at once. */
  const build = (c, n) => {
    const out = [];
    for (let k = 0; k < 30; k++) enterBuilding(addBot(1, 'worker', c.L.x, c.L.y), c.L);
    for (let k = 0; k < (n * 2 || 40) && (n ? out.length < n : !c.P.opened); k++) {
      S.time = 5 + k * 0.5; S.tick++;
      goods(c.L);
      aiThink(1);
      for (const b of mine()) if (!b.built) { out.push(b.type); b.built = true; }
    }
    return out;
  };
  /** Bare, level ground of colony 1's round (x, y), all of it full of boulders but where open(dx, dy) says so. */
  const ground = (L, x, y, r, open) => {
    const at = tIdx(L.x, L.y);
    for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++) {
      if (!inMap(i, j)) continue;
      const t = tIdx(i, j);
      if (S.bAt[t]) continue;
      S.terrain[t] = T_GROUND; S.elev[t] = S.elev[at]; S.zone[t] = S.zone[at]; S.ramp[t] = 0; S.road[t] = 0; S.plan[t] = 0; S.fert[t] = 0; S.owner[t] = 1;
      S.res[t] = open(i - x, j - y) ? R_NONE : R_BOULDER; S.amt[t] = S.res[t] ? 20 : 0; S.grow[t] = 1;
    }
  };
  /** Tiles a Planter at (x, y) can plant that Harvester h reaches (as findPlantSpot looks for them, with the Planter standing). */
  const room = (x, y, h) => {
    const R = BDEFS.grower.radius, H = BDEFS.harvester.radius;
    let n = 0;
    for (let j = y - R; j <= y + R; j++) for (let i = x - R; i <= x + R; i++) {
      const t = tIdx(i, j), d = dist2(i, j, x, y);
      if (d > R * R + 0.3 || d < 2.5 || S.terrain[t] !== T_GROUND || S.res[t] || S.bAt[t] || S.road[t] || S.plan[t] || S.fert[t] || dist2(i, j, h.x, h.y) > H * H + 0.3) continue;
      let by = false;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (S.bAt[tIdx(i + di, j + dj)]) by = true;
      if (!by) n++;
    }
    return n;
  };
  const open = (c) => {
    const free = [];
    for (let t = 0; t < S.W * S.H; t++) if (S.owner[t] === 1 && S.terrain[t] === T_GROUND && !S.res[t] && !S.bAt[t] && !S.ramp[t] && S.zone[t] === S.zone[tIdx(c.L.x, c.L.y)]) free.push(t);
    return free;
  };
  return {
    // When each colony's first Planter stands (s; the time it was played for when it doesn't)
    planter: (level, seed, secs) => {
      start(level, 'Standard', seed, [], 4);
      const at = [secs, secs], end = Math.round(secs / SIM_STEP);
      for (let k = 0; k < end && at.includes(secs); k++) {
        simStep(SIM_STEP);
        if (k % 30 === 0) for (const b of S.buildings) if (b.type === 'grower' && b.built && !b.dead && at[b.owner] === secs) at[b.owner] = Math.round(S.time);
      }
      return at;
    },
    order: (level, shape, seed, n) => { const c = start(level, shape, seed); return { list: build(c, n), opened: !!c.P.opened }; },
    // A Planter's spot by a lone Harvester 11 tiles off its base: open(dx, dy) is the ground free round the Harvester
    spot: (level, open) => {
      const c = start(level, 'Standard', 3), dir = c.L.x > S.W / 2 ? -1 : 1, x = c.L.x + dir * 14, y = clamp(c.L.y, 16, S.H - 17);
      ground(c.L, x, y, 15, () => true);
      const h = addBuilding(1, 'harvester', x, y, true);
      ground(c.L, x, y, 15, new Function('dx', 'dy', 'return ' + open));
      goods(c.L);
      const s = aiFindSpot(1, 'grower', c.L);
      return s && { dx: s.x - x, dy: s.y - y, room: room(s.x, s.y, h) };
    },
    // Past the opening with n Harvesters, so much Fiber in store and so many ripe groves on its land: is one more Harvester asked for?
    cut: (level, shape, seed, o) => {
      const c = start(level, shape, seed);
      build(c, 0);
      if (!c.P.opened) return { got: 'not opened' };
      for (const b of mine()) b.built = true;
      const r = gatherRes('harvester'), h = mine('harvester')[0];
      for (let t = 0; t < S.W * S.H; t++) if (S.res[t] === r && S.owner[t] === 1) { S.res[t] = 0; S.amt[t] = 0; }
      const free = [];
      for (let t = 0; t < S.W * S.H; t++) if (S.owner[t] === 1 && S.terrain[t] === T_GROUND && !S.res[t] && !S.bAt[t] && !S.ramp[t] && !S.fert[t] && S.zone[t] === S.zone[tIdx(c.L.x, c.L.y)]) free.push(t);
      const off = (t) => dist2(t % S.W, (t / S.W) | 0, h.x, h.y);
      free.sort((a, b) => off(a) - off(b) || a - b);
      const near = free.filter((t) => off(t) >= 4 && off(t) <= 25);
      for (const [k, t] of near.slice(0, o.ripe + (o.young || 0)).entries()) { S.res[t] = r; S.amt[t] = 6; S.grow[t] = k < o.ripe ? 1 : 0.5; }
      const spare = free.filter((t) => !S.res[t] && off(t) >= 4).reverse();
      const put = (type, built) => addBuilding(1, type, spare[0] % S.W, (spare.shift() / S.W) | 0, built);
      while (mine('harvester').length < o.have) put('harvester', true);
      for (let k = 0; k < (o.sites || 0); k++) put('depot', false);
      for (let k = 0; k < (o.chargers || 0); k++) put('charger', true);
      const old = new Set(mine().map((b) => b.id));
      S.time = o.time || 140; S.tick++;
      goods(c.L, { fiber: o.fiber, fuel: 400 });
      for (const type of o.gone || []) for (const b of mine(type)) { b.dead = true; S.bAt[tIdx(b.x, b.y)] = 0; }
      aiThink(1); // (one turn: on the next it takes down the Harvesters put where they have nothing to cut)
      const got = mine().filter((b) => !old.has(b.id) && !BDEFS[b.type].barrier).map((b) => b.type).join();
      S.time++; S.tick++;
      if (got === 'harvester') aiThink(1);
      const sites = mine('harvester').filter((b) => !b.built);
      return { got, high: sites.every((b) => b.prio === 'high' && b.sitePrio === 1), sites: sites.length };
    },
    // Past the opening, saving for a Viaduct of 27 Cement and 5 Alloy with so much Alloy in store: is the Chip Fab resting?
    cross: (level, alloy) => {
      const c = start(level, 'Standard', 7);
      build(c, 0);
      if (!mine('armory').length) { const t = open(c)[0]; addBuilding(1, 'armory', t % S.W, (t / S.W) | 0, true); }
      for (const b of mine()) { b.built = true; b.paused = false; }
      S.time = 200; S.tick++;
      goods(c.L, { alloy, cement: 3, chip: 0, fuel: 100 });
      c.P.bridgeWant = S.time; c.P.bridgeNeed = { cement: 27, alloy: 5 };
      aiThink(1);
      return { fab: mine('fab').map((b) => !!b.paused), armory: mine('armory').map((b) => !!b.paused) };
    },
    // Past the opening with no Ammo Plant and Workers for every building: what the Bot Foundry makes, with or without a spot for one
    noSpot: (level, full) => {
      const c = start(level, 'Standard', 7);
      build(c, 0);
      for (const b of mine('armory')) { b.dead = true; S.bAt[tIdx(b.x, b.y)] = 0; }
      for (const b of mine()) b.built = true;
      for (let k = 0; k < 40; k++) addBot(1, 'worker', c.L.x + 2, c.L.y + 2);
      S.time = 280; S.tick++; // (before AI_ARMS_LATE, and Fiber for no site: none goes up)
      goods(c.L, { fuel: 100, alloy: 30, chip: 10, cement: 0, fiber: 0 });
      if (full) c.P.noSpot = { armory: { ver: S.territoryVer, until: S.time + 20 } };
      aiThink(1);
      const m = mine('foundry')[0].mode;
      return m === 'off' ? 'off' : 'warbot';
    },
    // Past the opening with no Ammo Plant, every place for a site taken, saving for a Missile Factory or not
    ammo: (level, saving, at = 310, noFab = false) => {
      const c = start(level, 'Standard', 7);
      build(c, 0);
      for (const b of mine('armory')) { b.dead = true; S.bAt[tIdx(b.x, b.y)] = 0; }
      for (const b of mine()) b.built = true;
      const free = open(c);
      for (let k = 0; k < 4; k++) { const t = free[free.length - 1 - k * 7]; addBuilding(1, 'depot', t % S.W, (t / S.W) | 0, false); }
      if (saving) c.P.style = 'architect';
      if (noFab) for (const b of mine('fab')) { b.dead = true; S.bAt[tIdx(b.x, b.y)] = 0; }
      for (let k = 0; k < 6 && !mine('armory').length; k++) { S.time = at + k; S.tick++; goods(c.L, { fuel: 100, alloy: 12, chip: 3 }); aiThink(1); }
      return { armory: mine('armory').length, fabFirst: mine('fab').some((f) => f.id < (mine('armory')[0] || { id: Infinity }).id) };
    },
  };`)(() => {});

let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const nth = (list, type, n) => list.reduce((r, t, i) => (t === type && --n === 0 ? i : r), Infinity);

// ---- 1. Played
{
  const at = [221, 222, 223, 224].flatMap((seed) => game.planter('warlord', seed, 130)), mean = at.reduce((a, b) => a + b, 0) / at.length;
  check('a Warlord\'s first Grove Planter stands early', mean <= 45, { mean, at });
}
// ---- 2. The order
{
  for (const level of ['warlord', 'sovereign']) {
    const { list, opened } = game.order(level, 'Standard', 7, level === 'warlord' ? 24 : 15);
    check(`${level}: the first Planter after the Cement Works, before the second Harvester`, opened && nth(list, 'grower', 1) > nth(list, 'kiln', 1) && nth(list, 'grower', 1) < nth(list, 'harvester', 2), list);
    check(`${level}: the second Planter after the Bot Foundry, before the first Bio Farm and the second Quarry`, nth(list, 'grower', 2) > nth(list, 'foundry', 1) && nth(list, 'grower', 2) < nth(list, 'farm', 1) && nth(list, 'grower', 2) < nth(list, 'quarry', 2), list);
    if (level === 'warlord') check('warlord: the third Mine straight after the second Smelter, the second Quarry later', nth(list, 'mine', 3) === nth(list, 'smelter', 2) + 1 && nth(list, 'quarry', 2) > nth(list, 'mine', 3), list);
  }
  const { list } = game.order('hard', 'Standard', 7, 40);
  check('a Commander: the first Planter after the second Quarry, the third Mine after the third Harvester', nth(list, 'grower', 1) > nth(list, 'quarry', 2) && nth(list, 'grower', 1) < Infinity && nth(list, 'grower', 2) > nth(list, 'mine', 3) && nth(list, 'mine', 3) > nth(list, 'harvester', 3) && nth(list, 'mine', 3) < Infinity, list);
}
// ---- 3. Where it goes
{
  const pocket = '(dx === 2 && dy === 0) || (dx <= -3 && dx >= -9 && Math.abs(dy) <= 5)', far = '(dx >= 3 && dx <= 6 && Math.abs(dy) <= 2) || (dx <= -6 && Math.abs(dy) <= 6)';
  const w = game.spot('warlord', pocket), h = game.spot('hard', pocket), f = game.spot('warlord', far);
  check('by a pocket beside the Harvester and open ground a little farther: to the open ground', !!w && w.room >= 6, w);
  check('a Commander\'s goes to the pocket', !!h && h.dx === 2 && h.dy === 0, h);
  check('not to a wide field its Harvester doesn\'t reach', !!f && f.room >= 3, f);
}
// ---- 4. Another Harvester
{
  const cut = (o, level = 'warlord') => game.cut(level, 'Standard', 7, { have: 3, fiber: 3, ripe: 14, ...o }), asked = (r) => r.got === 'harvester', none = (r) => !asked(r) && r.got !== 'not opened';
  const three = cut({}), four = cut({ have: 4 }), five = cut({ have: 5 }), late = cut({ time: 1500, chargers: 3 }), full = cut({ sites: 4 }), one = cut({ fiber: 12 }), few = cut({ ripe: 5 }), young = cut({ ripe: 5, young: 9 }), hard = cut({}, 'hard');
  check('Fiber short, ripe groves uncut, three Harvesters: one more', asked(three), three);
  check('its site gets its goods first, and only one goes up at a time', asked(three) && three.high && three.sites === 1, three);
  check('with four, a fifth; with every place for a site taken too; late in the game too', asked(four) && asked(full) && asked(late), { four, full, late });
  check('with five, no more', none(five), five);
  check('with Fiber in store, none', none(one), one);
  check('with few ripe groves, none', none(few), few);
  check('with few ripe groves among many still growing, none', none(young), young);
  check('not for a Commander', none(hard), hard);
}
// ---- 5. The Hollow
{
  const w = game.order('warlord', 'The Hollow', 7, 24).list;
  check('The Hollow: no Planter, and the second Quarry before the third Harvester, as in the plain plan', !w.includes('grower') && nth(w, 'quarry', 2) < nth(w, 'harvester', 3), w);
  const c = game.cut('warlord', 'The Hollow', 7, { have: 3, fiber: 3, ripe: 14 });
  check('The Hollow: no Harvester out of turn', c.got !== 'harvester' && c.got !== 'not opened', c);
}
// ---- 6. The chain first
{
  const r = ['smelter', 'fab', 'foundry'].map((t) => game.cut('warlord', 'Standard', 7, { have: 3, fiber: 3, ripe: 14, gone: [t] }));
  check('no extra Harvester while the Smelter, the Chip Fab or the Bot Foundry is missing', r.every((x) => x.got !== 'harvester' && x.got !== 'not opened'), r);
}
// ---- 7. Saving for a crossing
{
  const rich = game.cross('warlord', 40), poor = game.cross('warlord', 6), hard = game.cross('hard', 40), all = (r, v, t = 'fab') => r[t].length > 0 && r[t].every((x) => x === v);
  check('saving for a Viaduct with 40 Alloy in store and no Cement, the Chip Fab works on', all(rich, false), rich);
  check('its Ammo Plant the same', all(rich, false, 'armory') && all(poor, true, 'armory'), { rich, poor });
  check('with 6 Alloy it rests; a Commander\'s rests with 40 too', all(poor, true) && all(hard, true), { poor, hard });
}
// ---- 8. The Ammo Plant
{
  const a = game.ammo('warlord', false), b = game.ammo('warlord', true), early = game.ammo('warlord', false, 200), f = game.ammo('warlord', true, 310, true), none = game.noSpot('warlord', true), some = game.noSpot('warlord', false);
  check('no Ammo Plant by minute 5: one goes up, with every place for a site taken and while it saves', a.armory === 1 && b.armory === 1, { a, b });
  check('not yet at minute 3', early.armory === 0, early);
  check('no spot for an Ammo Plant: the Bot Foundry makes warbots without one; with a spot it waits', none === 'warbot' && some === 'off', { none, some });
  check('a missing Chip Fab goes first, while it saves too', f.fabFirst, f);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

// Headless checks for Moving night and Local storms (js/skies.js), with the real game code and every order through the command path:
//  1. Off: neither exists, and localT is the game's clock. On: only on maps under the sky, not Horde's or the scenarios'.
//  2. Local time: later toward the west, the first base's night when it always came, the bases close together, day and night
//     both somewhere on a Planetary map at every hour.
//  3. The Murmur over two days on an Immense map: up only where it is dark (or just been, going home), in more than one band.
//  4. Guns: a tile less into unlit dark, not by day, nor where a building lights the ground; the plans know (gunReach).
//  5. Storms: a minute's notice, a minute or two long, on their own ground, never twice running on one base, never two more
//     on one base than another.
//  6. Their edges: just inside and just outside, each kind: robots in dust, off the roads in a blizzard, ships at sea; Missiles; aircraft.
//  7. A rival's attack waits for one over its target.
//  8. Saves: mid-storm at night the game goes on the same; broken ones are refused; an old one loads.
//  9. The same game twice, and two devices over the lockstep, one reloading, agree at every fingerprint.
// Run: node tools/moving-night-test.js [parts, as 4,6]   (about six minutes for all)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const js = (f) => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8');
const script = new vm.Script(['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'replay', 'lockstep'].map(js).join('\n') + `;(${help.toString()})();`, { filename: 'terrafall.js' });
const mk = () => {
  const c = { console, Promise, TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream, sfx: () => {}, performance: { now: () => 0 } };
  vm.createContext(c);
  script.runInContext(c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })() ?? null)`, c));
let fails = 0;
const want = (n) => !process.argv[2] || process.argv[2].split(',').includes(String(n));
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

/* (runs inside the game's own scope) */
function help() {
  globalThis.hash = () => hashState() >>> 0;
  globalThis.sec = (n, f) => { for (let k = 0; k < n * 30; k++) { simStep(SIM_STEP); if (f && f()) return true; } return !f; };
  /** A quiet game of people's colonies, both on, its robots gone. */
  globalThis.field = (o = {}) => {
    newGame({ shape: 0, seed: 5, size: 2, rough: 1, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, biome: 'desert', movingNight: true, localStorms: true, ...o });
    for (const u of S.bots) u.dead = true;
    S.bots = []; for (const b of S.buildings) b.garrison = [];
    if (S.ls) S.ls.next = 1e9;
  };
  /** Make it clock c at (x, y). */
  globalThis.clockAt = (x, y, c) => { S.mn.o += c - mnClock(x, y); };
  /** A storm of kind k over (x, y), blowing at full strength now. */
  globalThis.storm = (k, x, y, r = 8) => { const e = { id: ++S.ls.seq, k, x, y, vx: 0, vy: 0, r, t0: S.time - 20, t1: S.time + 80, told: [] }; S.ls.list = [e]; return e; };
  /** The middle of an open square of n tiles a side, near (x, y), its deposits cleared. */
  globalThis.open = (n, x, y, ter = T_GROUND) => { let best = null, bd = 1e9; for (let j = 1; j < S.H - n - 1; j++) for (let i = 1; i < S.W - n - 1; i++) { const d = dist2(i + n / 2, j + n / 2, x, y); if (d >= bd) continue; let ok = true; for (let b = j; ok && b < j + n; b++) for (let a = i; ok && a < i + n; a++) { const t = tIdx(a, b); if (S.terrain[t] !== ter || S.bAt[t] || S.road[t]) ok = false; } if (ok) { bd = d; best = { x: i + n / 2, y: j + n / 2, i, j }; } } if (best) for (let b = best.j; b < best.j + n; b++) for (let a = best.i; a < best.i + n; a++) S.res[tIdx(a, b)] = 0; return best; };
}

if (want(1)) { // 1. On and off.
  const r = run(mk(), `const o = {}, G = (q) => newGame({ shape: 0, seed: 5, size: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', ...q });
    G({}); o.off = [S.mn, S.ls, S.settings.movingNight, S.settings.localStorms, localT(3, 3) === S.time, stormAt(500)];
    G({ movingNight: true, localStorms: true }); o.on = [!!S.mn, !!S.ls, S.settings.movingNight, S.settings.localStorms];
    o.none = []; SHAPE_PRESETS.forEach((SH, i) => { if (SH.removed || !noSkiesWhy(i)) return; try { G({ shape: i, movingNight: true, localStorms: true }); } catch { return; } o.none.push([SH.name, !S.mn && !S.ls]); });
    o.offer = [skiesOffered(0, 1), skiesOffered(0, 2), skiesOffered(-1, 5), SHAPE_PRESETS.findIndex((q) => q.hollow) >= 0 && skiesOffered(SHAPE_PRESETS.findIndex((q) => q.hollow), 3)]; return o;`);
  check('off: neither exists; on: both', JSON.stringify(r.off) === '[null,null,null,null,true,""]' && r.on.join() === 'true,true,1,1', r);
  check(`never on ${r.none.map((n) => n[0]).join(', ')}`, r.none.length > 2 && r.none.every((n) => n[1]), r.none);
  check('offered on Large maps and up, under the sky', r.offer.join() === 'false,true,true,false', r.offer);
}

if (want(2)) { // 2. Local time.
  const r = run(mk(), `const o = { sizes: [] };
    for (const size of [2, 3, 4, 5]) { newGame({ shape: 0, seed: 7, size, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', movingNight: true });
      const row = []; let west = true; for (let i = 1; i < S.W; i++) if (mnRaw(i, S.H / 2) >= mnRaw(i - 1, S.H / 2)) west = false;
      const B = S.players.map((P) => { const L = getE(P.lander); return mnDelay(L.x + 0.5, L.y + 0.5); });
      let always = true, part = 1; const t0 = S.time; for (let k = 0; k < 48; k++) { S.time = k * 15; let n = 0, m = 0; for (let j = 0; j < S.H; j += 6) for (let i = 0; i < S.W; i += 3) { m++; if (darkAt(i, j)) n++; } if (!n || n === m) always = false; part = Math.min(part, n / m); } S.time = t0;
      o.sizes.push({ size, W: S.W, west, first: Math.min(...B), spread: Math.round(Math.max(...B) - Math.min(...B)), always, part: +part.toFixed(2) }); }
    return o;`);
  check('night comes from the east, on every size', r.sizes.every((s) => s.west), r.sizes);
  check(`the first base's first night when it always came; the others within ${Math.max(...r.sizes.map((s) => s.spread))} s`, r.sizes.every((s) => Math.abs(s.first) < 0.01 && s.spread < 300), r.sizes);
  check('on a Planetary map some of the planet is always dark, and some always light', r.sizes[3].always && r.sizes[3].part > 0.1, r.sizes[3]);
}

if (want(3)) { // 3. The Murmur only where it is dark. (A few of a night attack wait just outside the night's edge, seconds before dusk there; none may be out in the day.)
  const r = run(mk(), `newGame({ shape: 0, seed: 7, size: 4, rough: 2, players: 2, humans: [], mode: 'versus', difficulty: 'normal', murmur: 'active', events: false, biome: 'desert', movingNight: true });
    let all = 0, light = 0, far = 0; const zs = new Set(), w = [];
    for (let k = 0; k < 1300 * 30 && S.winner < 0; k++) { simStep(SIM_STEP); if (S.tick % 30) continue;
      for (const z of S.mur.z || []) if (z.night) zs.add(z.z);
      for (const u of S.bots) if (!u.dead && u.task && u.task.night) { all++; if (!darkAt(u.x, u.y)) { light++; const c = mnClock(u.x, u.y); if (c < NIGHT_FROM - 45 || (c > NIGHT_TO + 60 && c < TOD_LEN - 1)) { far++; if (w.length < 5) w.push([u.type, Math.round(c), u.task.type]); } } } }
    return { all, light, far, bands: zs.size, w };`);
  check(`the Murmur at night: ${r.all} creature-seconds, ${r.light} of them in the light, ${r.far} well into the day, in ${r.bands} bands`, r.all > 500 && r.light < r.all * 0.08 && !r.far && r.bands >= 2, r);
}

if (want(4)) { // 4. The guns in the dark.
  const r = run(mk(), `const o = {}; field({ size: 3 }); S.wildlife = 0; const L = getE(S.players[0].lander), P = open(11, S.W / 2, S.H / 2), x = Math.floor(P.x), y = Math.floor(P.y);
    const g = addBuilding(0, 'turret', x, y, true); for (const k in BDEFS.turret.inp || {}) g.stock[k] = 9; g.stock.crystal = 9; g.shots = 9; o.g = !!g; const R0 = turretRange(g);
    const seen = (d, c) => { clockAt(g.x, g.y, c); const u = addBot(1, 'warbot', g.x, g.y); u.x = g.x + 0.5 + d; u.y = g.y + 0.5; const f = !!nearestEnemyBot(g.owner, g.x + 0.5, g.y + 0.5, R0, true, false, false, darkSees(g.x + 0.5, g.y + 0.5, R0)); u.dead = true; S.bots = S.bots.filter((q) => !q.dead); return f; };
    o.day = seen(R0 - 0.4, 250); o.night = seen(R0 - 0.4, 600); o.near = seen(R0 - 1.2, 600); clockAt(g.x, g.y, 600); o.reach = [R0, gunReach(g)]; clockAt(g.x, g.y, 250); o.reachDay = gunReach(g);
    const w = addBuilding(0, 'depot', g.x + Math.round(R0) - 1, g.y - 2, true); clockAt(g.x, g.y, 600); o.lit = [mnLamp(w), seen(R0 - 0.4, 600)]; w.dead = true; S.bAt[tIdx(w.x, w.y)] = 0; o.out = seen(R0 - 0.4, 600);
    S.mn = null; o.off = [gunReach(g), darkSees(1, 1, 5) === undefined]; return o;`);
  check('a gun reaches its last tile by day, not in the dark', r.day && !r.night && r.near, r);
  check('...but does where a building lights the ground, and not once that is gone', r.lit.join() === 'true,true' && !r.out, r);
  check(`plans and routes know it: ${r.reach[0]} tiles by day, ${r.reach[1]} at night`, r.reach[1] === r.reach[0] - 1 && r.reachDay === r.reach[0], r);
  check('off: as ever', r.off[0] === r.reach[0] && r.off[1], r.off);
}

if (want(5)) { // 5. The storms' places and times.
  const r = run(mk(), `const o = [];
    for (const [biome, shape, size, players] of [['desert', 0, 3, 2], ['polar', 0, 2, 4], ['tropical', SHAPE_PRESETS.findIndex((q) => /Seas/.test(q.name)), 4, 2], ['autumn', 0, 5, 3], ['jungle', 0, 2, 2]]) {
      newGame({ shape, seed: 9, size, players, humans: [0, 1, 2, 3].slice(0, players), mode: 'versus', difficulty: 'normal', murmur: 'off', biome, localStorms: true });
      const q = { biome, big: S.W * S.H >= LSTORM.big, n: 0, kinds: {}, warn: [], life: [], ground: true, twice: 0, uneven: 0, apart: true, most: 0 }, seen = new Set(); let last = null;
      for (S.tick = 6; S.time < 3 * 3600; S.time += 1) { stormTick(); q.most = Math.max(q.most, S.ls.list.length);
        for (const e of S.ls.list) { if (seen.has(e.id)) continue; seen.add(e.id); q.n++; q.kinds[e.k] = (q.kinds[e.k] || 0) + 1; q.warn.push(Math.round(e.t0 - S.time)); q.life.push(e.t1 - e.t0);
          if (stormKind(tIdx(Math.floor(e.x), Math.floor(e.y)), e.r) !== e.k) q.ground = false;
          if (e.k !== 'sea') { const hit = S.players.filter((P) => { const L = getE(P.lander); for (let k = 0; k <= 8; k++) { const c = [e.x + e.vx * (e.t1 - e.t0) * k / 8, e.y + e.vy * (e.t1 - e.t0) * k / 8]; if (dist(c[0], c[1], L.x + 0.5, L.y + 0.5) <= e.r) return true; } return false; }).map((P) => P.id);
            if (hit.length) { if (last && hit.some((p) => last.includes(p))) q.twice++; last = hit; } } }
        const v = S.ls.cov; if (Math.max(...v) - Math.min(...v) > 1) q.uneven++; }
      q.cov = S.ls.cov; q.warn = [Math.min(...q.warn), Math.max(...q.warn)]; q.life = [Math.round(Math.min(...q.life)), Math.round(Math.max(...q.life))]; o.push(q); }
    return o;`);
  const k = (b) => Object.keys((r.find((q) => q.biome === b) || {}).kinds || {}).join();
  check(`over three hours: ${r.map((q) => `${q.biome} ${q.n}`).join(', ')}`, r.slice(0, 4).every((q) => q.n > 10), r);
  check('dust on dry ground, blizzards in the cold, sea storms at sea, none in the jungle', /dust/.test(k('desert')) && !/blizzard/.test(k('desert')) && /blizzard/.test(k('polar')) && !/dust/.test(k('polar')) && /sea/.test(k('tropical')) && !/dust|blizz/.test(k('jungle')) && r.every((q) => q.ground), r);
  check('a minute of warning, a minute or two long', r.slice(0, 4).every((q) => q.warn[0] >= 59 && q.warn[1] <= 61 && q.life[0] >= 60 && q.life[1] <= 125), r);
  check('never twice running over one base, and in turn: no base has two more than another', r.every((q) => !q.twice && !q.uneven) && r.some((q) => Math.max(...q.cov) > 1), r);
  check('one at a time, two on the largest', r.slice(0, 4).every((q) => q.most === (q.big ? 2 : 1)) && r.some((q) => q.big), r.map((q) => [q.most, q.big]));
}

if (want(5)) { // 5b. The Global War's map, Ithaca I: many biomes on one map.
  const w = run(mk(), `const o = [];
    for (const seed of [3, 8, 14]) { newGame({ shape: SHAPE_PRESETS.findIndex((q) => q.world), seed, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', victory: 'territories', supply: true, movingNight: true, localStorms: true });
      const q = { size: S.W + 'x' + S.H, on: !!S.mn && !!S.ls, homes: S.players.slice(0, 2).map((P) => { const L = getE(P.lander); return Math.round(mnDelay(L.x + 1, L.y + 1)); }), dark: [], west: 0, kinds: {}, most: 0, fit: [] }, seen = new Set(), t0 = S.time;
      let last = null; for (S.time = 0; S.time < 1440; S.time += 30) { const l = []; for (let i = 0; i < S.W; i++) if (darkAt(i + 0.5, S.H / 2)) l.push(i); q.dark.push(l.length / S.W);
        const lead = l.find((i) => !darkAt(i - 0.5, S.H / 2)); if (last !== null && lead !== undefined && ((last - lead + S.W) % S.W) < S.W / 4) q.west++; if (lead !== undefined) last = lead; }
      for (S.time = t0, S.tick = 6; S.time < 3 * 3600; S.time += 1) { stormTick(); q.most = Math.max(q.most, S.ls.list.length);
        for (const e of S.ls.list) { if (seen.has(e.id)) continue; seen.add(e.id); q.kinds[e.k] = (q.kinds[e.k] || 0) + 1;
          let n = 0, all = 0; const a = (e.t1 - e.t0) / 2, x = e.x + e.vx * a, y = e.y + e.vy * a; // (halfway through its drift)
          for (let j = Math.max(0, Math.floor(y - e.r)); j < Math.min(S.H, y + e.r); j++) for (let i = Math.max(0, Math.floor(x - e.r)); i < Math.min(S.W, x + e.r); i++) if (dist2(i + 0.5, j + 0.5, x, y) <= e.r * e.r) { const t = tIdx(i, j); all++; if ((S.terrain[t] === T_WATER ? 'sea' : LSTORM.lands[biomeAt(t)] || '') === e.k) n++; }
          q.fit.push(n / all); } }
      q.cov = S.ls.cov; q.fit.sort((a, b) => a - b); q.fit = [q.fit[0], q.fit[q.fit.length >> 1]].map((v) => +v.toFixed(2)); q.dark = [Math.min(...q.dark), Math.max(...q.dark)]; o.push(q); }
    return o;`);
  check(`Ithaca I (${w[0].size}): night crosses it from east to west, ${Math.round(w[0].dark[0] * 100)} to ${Math.round(w[0].dark[1] * 100)}% of it dark at any time`, w.every((q) => q.on && q.dark[0] > 0.2 && q.dark[1] < 0.4 && q.west >= 40), w);
  check(`...dust, blizzards and sea storms, two at once, each on its own ground (${w.map((q) => Object.entries(q.kinds).map((k) => k.join(' ')).join(', ')).join('; ')})`, w.every((q) => q.most === 2 && q.kinds.dust && q.kinds.blizzard && q.kinds.sea && q.fit[0] > 0.35 && q.fit[1] > 0.7 && Math.abs(q.cov[0] - q.cov[1]) < 2), w);
}

if (want(6)) { // 6. What they do, and their edges.
  const r = run(mk(), `const o = {}; field({ size: 3 }); S.wildlife = 0; const P = open(9, S.W / 2, S.H / 2), e = storm('dust', P.x, P.y, 4), at = (x, y, type = 'worker') => { const u = addBot(0, type, Math.floor(x), Math.floor(y)); u.x = x; u.y = y; return u; };
    const walk = (x, y, type) => { const u = at(x, y, type), v = speedMul(u); u.dead = true; return v; }, base = (() => { S.ls.list = []; const v = walk(P.x, P.y); S.ls.list = [e]; return v; })();
    o.dust = [walk(P.x, P.y) / base, walk(P.x + 3.9, P.y) / base, walk(P.x + 4.1, P.y) / base]; o.pace = LSTORM.dust;
    const t = tIdx(Math.floor(P.x), Math.floor(P.y)); o.at = [stormAt(t), stormAt(tIdx(Math.floor(P.x) + 6, Math.floor(P.y)))];
    o.mis = [!!stormMissile(P.x, P.y, P.x + 20, P.y), !!stormMissile(P.x + 20, P.y, P.x, P.y), !!stormMissile(P.x + 6, P.y, P.x + 20, P.y)];
    o.soft = [stormSpot({ ...e, t0: S.time - 1, t1: S.time + 60 }).r < e.r, stormSpot({ ...e, t1: S.time + 1 }).r < e.r];
    e.k = 'blizzard'; o.snow = walk(P.x, P.y) / base; S.road[t] = 1; o.road = walk(P.x, P.y) / base; S.road[t] = 0;
    o.air = [stormGround({ x: P.x, y: P.y }, 2, 2) > 0, stormGround({ x: P.x + 9, y: P.y }, P.x, P.y) > 0, stormGround({ x: P.x + 9, y: P.y }, P.x + 20, P.y)]; o.mis2 = stormMissile(P.x, P.y, P.x + 20, P.y);
    e.k = 'sea'; o.land = [stormAt(t), walk(P.x, P.y) / base]; S.time = e.t1 + 1; o.over = [stormAt(t), stormHere(P.x, P.y)]; return o;`);
  const eq = (a, b) => Math.abs(a - b) < 1e-9;
  check('dust: two-thirds speed inside to the edge, none outside', eq(r.dust[0], r.pace) && eq(r.dust[1], r.pace) && eq(r.dust[2], 1) && Math.abs(r.pace - 0.66) < 0.03 && r.at.join() === 'dust,', r);
  check('dust: no Missile from it or to it, others fly', r.mis.join() === 'true,true,false', r.mis);
  check('a blizzard: slower off the roads, not on them; aircraft wait at either end; Missiles fly', r.snow < 0.7 && eq(r.road / r.dust[2], r.road) && r.road >= 1 && r.air.join() === 'true,true,0' && r.mis2 === '', r);
  check('they spread out and die down, a sea storm leaves the land alone, and then it is over', r.soft.join() === 'true,true' && r.land[0] === '' && eq(r.land[1], 1) && r.over.join() === ',', r);
  const w = run(mk(), `const o = {}; newGame({ shape: SHAPE_PRESETS.findIndex((q) => /Seas/.test(q.name)), seed: 11, size: 2, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, biome: 'tropical', movingNight: true, localStorms: true }); S.ls.next = 1e9;
    const P = open(13, S.W / 2, S.H / 2, T_WATER), ship = Object.keys(BOTS).find((k) => BOTS[k].sea && !BOTS[k].capital); if (!P) return { P };
    const e = storm('sea', P.x, P.y, 6), u = addBot(0, ship, Math.floor(P.x), Math.floor(P.y)); u.x = P.x; u.y = P.y; o.ship = ship; o.at = stormAt(tIdx(Math.floor(P.x), Math.floor(P.y))); o.pace = [stormPace(u), (u.x = P.x + 6.3, stormPace(u))]; return o;`);
  check(`a sea storm: ships (${w.ship}) at half speed in it, stormAt says 'sea'`, w.at === 'sea' && w.pace && w.pace.join() === '0.5,1', w);
}

if (want(6)) { // 6b. Aircraft: a plane on the ground waits a blizzard out, one in the air comes home; none is lost.
  const r = run(mk(), `const o = {}; field({ size: 3, biome: 'polar' }); S.wildlife = 0; const L = getE(S.players[0].lander), P = open(6, L.x, L.y), A = addBuilding(0, 'airfield', Math.floor(P.x), Math.floor(P.y), true); if (!A) return o;
    A.stock.fuel = 200; for (const g of ['steel', 'parts', 'chips', 'ammo', 'fuel']) L.stock[g] = 200; const u = addBot(0, 'cargoplane', A.x, A.y); if (!u) return { no: 'plane' }; u.inside = A.id; u.home = A.id; u.base = A.id; A.garrison = A.garrison || [];
    o.based = S.bots.filter((q) => !q.dead && q.home === A.id).length; const e = storm('blizzard', A.x, A.y, 9); o.wait = stormGround(A, A.x + 25, A.y); u.fl = null;
    o.hp = u.hp; sec(70); o.after = [u.dead ? 1 : 0, u.hp]; return o;`);
  check('an aircraft in its hangar through a blizzard: held, and none the worse', r.based >= 1 && r.wait > 0 && r.after && r.after[0] === 0 && r.after[1] === r.hp, r);
}

if (want(7)) { // 7. A rival waits.
  const r = run(mk(), `field(); const L = getE(S.players[0].lander), e = storm('dust', L.x, L.y, 8), o = [stormHolds(L.x, L.y)]; e.t0 = S.time + 20; o.push(stormHolds(L.x, L.y)); e.t0 = S.time + 50; o.push(stormHolds(L.x, L.y)); e.t0 = S.time - 90; e.t1 = S.time; o.push(stormHolds(L.x, L.y)); return o;`);
  check('an attack waits for a storm over its target or due there in half a minute, not longer', r.join() === 'true,true,false,false', r);
}

if (want(8)) { // 8. Saves.
  const r = run(mk(), `const o = { bad: {} }; newGame({ shape: 0, seed: 7, size: 3, rough: 2, players: 2, humans: [], mode: 'versus', difficulty: 'warlord', murmur: 'active', events: true, biome: 'savanna', movingNight: true, localStorms: true });
    o.found = sec(1100, () => S.mur && S.mur.night && S.ls.list.some((e) => S.time > e.t0 + 10 && S.time < e.t1 - 10)); o.at = Math.round(S.time);
    const save = serializeGame(), h0 = hash(), go = () => { const h = []; for (let k = 0; k < 12; k++) { sec(10); h.push(hash()); } return h.join(); }, a = go(); deserializeGame(save); o.same = [hash() === h0, go() === a]; o.on = [!!S.mn, !!S.ls];
    const tryIt = (n, f) => { const x = JSON.parse(save); f(x); let ok = true; try { deserializeGame(JSON.stringify(x)); } catch { ok = false; } o.bad[n] = ok; };
    tryIt('fine', () => {}); tryIt('p', (x) => { x.mn.p = 0; }); tryIt('o', (x) => { x.mn.o = 'a'; }); tryIt('w', (x) => { x.mn.w = {}; }); tryIt('z', (x) => { x.mur.z = [{ z: 1.5 }]; }); tryIt('k', (x) => { x.ls.list[0].k = 'toString'; }); tryIt('r', (x) => { x.ls.list[0].r = 900; }); tryIt('t', (x) => { x.ls.list[0].t1 = 0; }); tryIt('cov', (x) => { x.ls.cov = [-1]; }); tryIt('last', (x) => { x.ls.last = [9]; }); tryIt('list', (x) => { x.ls.list = 3; });
    tryIt('old', (x) => { delete x.ls; delete x.mn; if (x.mur) delete x.mur.z; }); return o;`);
  const { fine, old, ...broken } = r.bad;
  check(`a save mid-storm, at night (${r.at} s): goes on the same`, r.found && r.same.join() === 'true,true' && r.on.join() === 'true,true', r);
  check(`${Object.keys(broken).length} broken ones refused; one without them loads`, fine && old && Object.values(broken).every((v) => !v), r.bad);
}

(async () => { // 9. Twice the same, and the lockstep.
  if (!want(9)) { console.log(fails ? `\n${fails} FAILED` : '\npassed'); process.exit(fails ? 1 : 0); }
  const O = `{ seed: 77, shape: 0, size: 2, rough: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'active', events: false, biome: 'desert', movingNight: true, localStorms: true }`;
  const twice = [0, 1].map(() => run(mk(), `newGame({ ...${O}, humans: [] }); const h = []; while (S.tick < 21600 && S.winner < 0) { simStep(SIM_STEP); if (S.tick % 300 === 0) h.push(hash()); } return h;`));
  check(`the same game twice: the same at every fingerprint (${twice[0].length})`, twice[0].join() === twice[1].join() && twice[0].length > 40);
  const pre = mk();
  vm.runInContext(`newGame({ ...${O}, humans: [0, 1] }); clockAt(getE(S.players[0].lander).x, getE(S.players[0].lander).y, 460); S.ls.next = 5; for (const p of [0, 1]) { const L = getE(S.players[p].lander); for (let k = 0; k < 8; k++) addBot(p, 'warbot', L.x + 3 + (k % 4), L.y + 3 + (k >> 2)); }`, pre);
  const snap = vm.runInContext('serializeGame()', pre), log = [], devs = []; let seq = 0;
  const api = (send) => { const x = mk(); x.sendUp = send; return vm.runInContext(`({ MP, mpStart, mpJoin, mpIn, mpFrame, deserializeGame, getS: () => S, hash: () => hashState() >>> 0,
    orders: (p, k) => { const L = getE(S.players[p].lander); return ['rally', [clamp(L.x + 6 - (k % 5) * 3, 2, S.W - 3), clamp(L.y + 5 - (k % 4) * 3, 2, S.H - 3), 3]]; } })`, x); };
  const send = (m) => log.push({ ...JSON.parse(JSON.stringify(m)), seq: ++seq });
  for (const k of [0, 1]) { const x = api(send); x.deserializeGame(snap); x.mpStart({ me: k, humans: [0, 1], send }); x.live = true; devs.push(x); }
  const prints = [new Map(), new Map()], ticks = 5 * 60 * 30, n = [0, 0]; let reloaded = false, rejoined = false, storms = 0;
  for (let step = 0; step < ticks * 1.6 && devs[0].getS().tick < ticks && devs[0].getS().winner < 0; step++) {
    for (const x of devs) if (x.live) x.mpFrame(1 / 30 / 0.85);
    while (log.length) { const m = log.shift(); for (const x of devs) if (x.live) x.mpIn(JSON.parse(JSON.stringify(m))); }
    if (step % 900 === 60) devs.forEach((x, k) => { if (!x.live || !x.MP.on || x.MP.paused || (x.fresh && !rejoined)) return; const o = x.orders(k, n[k]++); if (o) x.MP.order(o[0], o[1]); });
    if (!reloaded && devs[0].getS().tick > ticks / 2) { reloaded = true; const x = api(send); x.mpJoin({ me: 1, send, speed: 1 }); x.live = true; x.fresh = true; devs[1] = x; prints[1] = new Map(); }
    if (devs[1].fresh && devs[1].MP.on && !rejoined && !devs[1].MP.ctl.get(1).slice(-1)[0].ai) rejoined = true;
    storms = Math.max(storms, devs[0].getS().ls.seq);
    devs.forEach((x, k) => { if (!x.live || !x.MP.on) return; const t = x.getS().tick; if (k === 1 && x.fresh && t <= x.MP.snapTurn * 3) return; if (t % 30 === 0 && !prints[k].has(t)) prints[k].set(t, x.hash()); });
  }
  let same = 0, bad = 0; for (const [t, h] of prints[1]) if (prints[0].has(t)) { if (prints[0].get(t) === h) same++; else bad++; }
  check(`two devices over the lockstep through a night and ${storms} storms, one reloading: ${same} fingerprints the same`, bad === 0 && same > 40 && storms > 0 && rejoined && devs[1].getS().mn && devs.every((x) => x.MP.desyncs === 0), { same, bad, storms, rejoined, des: devs.map((x) => x.MP.desyncs) });
  console.log(fails ? `\nmoving-night-test: ${fails} FAILED` : '\nmoving-night-test: all passed');
  process.exit(fails ? 1 : 0);
})();

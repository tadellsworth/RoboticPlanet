// A save is the game exactly as it stands: hashState(load(save(game))) === hashState(game) at any tick, and the loaded
// game plays on in lockstep with the one it was saved from (a multiplayer catch-up or rejoin loads the host's save on
// another device: js/lockstep.js). Each scenario plays a seeded AI-vs-AI game in Node with the real game code and, at
// a few ticks that fall between the 15-tick sweeps of dead robots and buildings (simStep), checks:
//  1. saving changes nothing in the game (its hash is the same after serializeGame);
//  2. the save, loaded on a fresh "device", hashes the same, and so does a save of that loaded game, loaded again;
//     (and its robots don't look their routes over again for having been loaded: routeVer);
//  3. at the fork tick, the loaded game and the un-saved twin play on N more minutes and hash the same all the way;
//  4. the same save as an older version wrote it (no `exact`, the dead swept out) still loads and plays.
// Scenarios: Standard; Standard at Sovereign (its income banked: P.boonAcc); Standard with the Murmur on; six co-op scenarios (Supply line, Relief column, The Uplink race, Two fronts, Argos landing with cargo hops in flight, Pathfinder salvage with Graders at the dig: js/scenarios.js); Long haul with the rival's railway and trains; a naval map (Tidal
// flats: the tide moves the shore); The Graveyard (space); Long Haul 2v2 (teams, four colonies); The Redoubt; High Relay (the peak's Uplink feeding); The Gray Sound (a flooded factory, submarines, warbots hidden in the kelp); a setup with buildings
// put down by preBuild (as missions do: its land not yet worked out again); and the owner's own Long haul save from an
// older version (tools/fixtures). Then the in-browser paths: Save → File (saveFileText), Load a save file
// (loadSaveText), the save slots, the autosave and Continue, and the multiplayer snapshot all go through serializeGame
// and deserializeGame.
// Run: node tools/save-hash-test.js [scenario-name-substring]   (10 to 15 minutes)
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { gunzipSync } = require('node:zlib');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const modules = ['util', 'defs', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'scenarios', 'landmarks', 'city', 'walker', 'dam'];
const source = modules.map((m) => read('js/' + m + '.js')).join('\n');
const script = new vm.Script(source, { filename: 'terrafall.js' });
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  script.runInContext(c);
  return c;
};
const run = (c, code) => vm.runInContext(`(() => { ${code} })()`, c);
const hash = (c) => run(c, 'return hashState() >>> 0;');
// (A scenario's `hook` runs every 10 s of play, the same in every copy of the game: the orders a player would give.)
const toTick = (c, min) => run(c, `const T = Math.round(${min} * 60 / SIM_STEP); while (S.tick < T && S.winner < 0) { simStep(SIM_STEP); if (globalThis.HOOK && S.tick % 300 === 0) HOOK(); } return S.tick;`);
let hook = '';
const load = (json, c = mk()) => { c.SAVE = json; run(c, `deserializeGame(SAVE); S.watch = true; delete globalThis.SAVE; ${hook ? `globalThis.HOOK = () => { ${hook} };` : ''}`); return c; };

let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// A save as the version before SAVE_EXACT wrote it: no mark, the robots and buildings that died this step left out.
const olderSave = (json) => { const o = JSON.parse(json); delete o.exact; o.buildings = o.buildings.filter((b) => !b.dead); o.bots = o.bots.filter((u) => !u.dead); return JSON.stringify(o); };

const RIVALS = "humans: [], mode: 'versus', difficulty: 'normal'";
const SCENARIOS = [
  { name: 'Standard', start: `newGame({ shape: 0, seed: 7, players: 2, ${RIVALS}, murmur: 'off' });`, at: [2.71, 6.13], fork: 2.71, on: 3 },
  // (Sovereign, Dec 17 2026: both colonies with its income, P.boon, and the fractions it banks, P.boonAcc)
  { name: 'Standard, Sovereign (its income)', start: `newGame({ shape: 0, seed: 11, players: 2, humans: [], mode: 'versus', difficulty: 'sovereign', murmur: 'off' });`, at: [2.63, 5.27], fork: 2.63, on: 2 },
  { name: 'Standard, the Murmur on', start: `newGame({ shape: 0, seed: 25, players: 2, ${RIVALS}, murmur: 'active', nuke: true, mega: true });`, at: [4.29, 9.07], fork: 4.29, on: 3 },
  // (The rival builds a railway only with a far busy cluster and the goods for it, rarely before a war-paced game is
  // decided: colony 1 is given one, as rail-signals-test.js does, the ground flattened and a working Depot 22 tiles
  // out, and its line planned by aiRail and put down at once, a Freight Train in each station. They are sent from station to station whenever they stand in one.)
  { name: 'Long haul, rail and trains', start: `newGame({ shape: 1, seed: 12, players: 2, ${RIVALS}, difficulty: 'hard', murmur: 'off' });
      const P = S.players[0], L = getE(P.lander), dir = L.y > S.H / 2 ? -1 : 1, fy = L.y + dir * 22, fx = L.x;
      for (let j = Math.min(fy, L.y) - 3; j <= Math.max(fy, L.y) + 3; j++) for (let i = L.x - 6; i <= L.x + 6; i++) {
        if (!inMap(i, j)) continue; const t = tIdx(i, j); if (S.bAt[t]) continue;
        S.terrain[t] = T_GROUND; S.elev[t] = S.elev[tIdx(L.x, L.y)]; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.decor[t] = 0;
      }
      for (let i = L.x - 6; i <= L.x - 1; i++) setRoad(i, L.y + dir, true, 0);
      const D = addBuilding(0, 'depot', fx, fy, true);
      for (const [a, b] of [[2, 1], [-2, 1], [2, -1]]) addBuilding(0, 'kiln', fx + a, fy + b, true);
      computeZones(); computeTerritory();
      const had = { ...L.stock }; for (const g of ['cement', 'alloy', 'chip']) L.stock[g] = 400;
      const t = S.time; S.time = AI_RAIL.from + 40; P.lastRail = -999; aiRail(0, playerBuildings(0), L); S.time = t; P.lastRail = 0; // (its clock as it was)
      for (const t of P.rail.line) { if (wayPlanBy('railPlan', t, 0)) dropWayPlan('railPlan', t, 0); setRail(t, true, 0); } // (the track down at once,
      for (const g of ['cement', 'alloy', 'chip']) L.stock[g] = had[g] || 0; // and the goods as they were: a war-chest of 400 would decide the game)
      for (const st of [getE(P.rail.a), getE(P.rail.b)]) { st.progress = 1; completeBuilding(st); st.stock.alloy = 20; st.stock.chip = 20; }
      for (const st of [getE(P.rail.a), getE(P.rail.b)]) { const u = addBot(0, 'freight', st.x, st.y); enterBuilding(u, st); } /* (a train in each station) */`,
    hook: `const R = S.players[0].rail, a = R && getE(R.a), b = R && getE(R.b);
      if (a && b) for (const u of S.bots) if (!u.dead && u.owner === 0 && BOTS[u.type].rail && u.inside && !(u.task && u.task.type === 'home')) { const to = u.inside === a.id ? b : a; u.task = { type: 'home', bld: to.id }; goTo(u, to.x, to.y); }`,
    at: [3.13, 6.29], fork: 3.13, on: 2.5,
    has: 'return S.bots.filter((u) => !u.dead && BOTS[u.type].rail).length >= 2 && S.rail.some((v) => v) ? "" : "no railway";' },
  { name: 'Tidal flats (naval)', start: `newGame({ shape: 12, seed: 11, players: 2, ${RIVALS} });`, at: [3.37, 7.21], fork: 3.37, on: 3,
    has: 'return S.tidal ? "" : "no tide";' },
  { name: 'The Graveyard (space)', start: `newGame({ shape: 31, seed: 5, players: 2, ${RIVALS} });`, at: [2.53, 5.41], fork: 2.53, on: 2.5,
    has: 'return S.space && S.grave ? "" : "no space";' },
  { name: 'Long Haul 2v2 (teams, 4 colonies)', start: `newGame({ shape: 22, seed: 3, players: 4, ${RIVALS}, teams: true, murmur: 'active' });`, at: [3.19, 6.07], fork: 3.19, on: 2,
    has: 'return S.settings.players === 4 && S.teams && S.teams.length === 4 ? "" : "not a 4-colony teams game";' },
  // (The Redoubt: colony 0 on the hill in the middle, three round the edges; the hill laid apart from the symmetry: `fort` in generateMap)
  { name: 'The Redoubt (the hill, 4 colonies)', start: `newGame({ shape: SHAPE_PRESETS.findIndex((p) => p.fort), seed: 9, players: 4, ${RIVALS}, murmur: 'off' });`, at: [2.41, 5.17], fork: 2.41, on: 2,
    has: 'const e = (p) => { const L = getE(S.players[p].lander); return S.elev[tIdx(L.x, L.y)]; }; return S.players.length === 4 && e(0) > e(1) ? "" : "not on the hill";' },
  // (The Hard Crossing: the first freeze brought on at 3 minutes, so the first save is made in winter and the fork plays on through the thaw: updateSeason)
  { name: 'The Hard Crossing (frozen, 3 colonies)', start: `newGame({ shape: SHAPE_PRESETS.findIndex((p) => p.frost), seed: 13, players: 3, ${RIVALS}, murmur: 'off' }); S.sn.next = 180;`, at: [3.43, 6.71], fork: 3.43, on: 3.5,
    has: 'return S.sn && S.sn.n >= 1 ? "" : "no freeze";' },
  // (High Relay: the peak's one Uplink with Capture, past its coming online: who holds it, and its feed, S.peakFeed)
  { name: 'High Relay (the peak\'s Uplink feeding, 3 colonies)', start: `newGame({ shape: SHAPE_PRESETS.findIndex((p) => p.summit), seed: 9, players: 3, ${RIVALS}, murmur: 'off', victory: 'capture' });`, at: [8.23, 9.41], fork: 8.23, on: 1.5,
    has: 'return S.summit && S.uplinks && S.uplinks.length === 1 && S.upOnline ? "" : "no peak Uplink online";' },
  { name: 'Co-op scenario: Supply line', start: `newGame({ scen: { id: 'supply' }, humans: [0, 1], difficulty: 'normal' });`, at: [2.17, 4.43], fork: 2.17, on: 1.5,
    has: 'return S.scen && S.scen.id === "supply" && S.scen.up > 60 ? "" : "no scenario";' },
  { name: 'Co-op scenario: Relief column (its waves)', start: `newGame({ scen: { id: 'relief' }, humans: [0, 1], difficulty: 'normal' });`, at: [2.77, 4.13], fork: 2.77, on: 1.5,
    has: 'return S.scen && S.horde && S.horde.n >= 1 ? "" : "no waves";' },
  { name: 'Co-op scenario: The Uplink race (its Uplinks)', start: `newGame({ scen: { id: 'uplinks' }, humans: [0, 1], difficulty: 'normal' });`, at: [2.41, 8.53], fork: 2.41, on: 1.5,
    has: 'return S.scen && S.uplinks && S.uplinks.length === 3 && Array.isArray(S.upHeld) ? "" : "no Uplinks";' },
  { name: 'Co-op scenario: Argos landing (cargo hops in flight)', start: `newGame({ scen: { id: 'argos' }, humans: [0, 1], difficulty: 'normal' });`, at: [2.33, 4.57], fork: 2.33, on: 1.5,
    hook: `for (const p of [0, 1]) { const L = getE(S.players[p].lander); for (const g of ['fuel', 'crystal']) if (L && (L.stock[g] || 0) > 14) scenSendGoods(p, g); }`, // (each sends on what it has over 14: hops always in the air)
    has: 'return S.scen && S.scen.ship && S.scen.ship.length && S.scen.tx[1].crystal > 0 ? "" : "no cargo hops";' },
  { name: 'Co-op scenario: Pathfinder salvage (Graders at the dig)', start: `newGame({ scen: { id: 'salvage' }, humans: [0, 1], difficulty: 'normal' }); scenDigSend(0);`, at: [2.37, 4.63], fork: 2.37, on: 1.5,
    hook: `scenDigSend(0);`, // (the Digger's Graders, new ones too, sent to the dig)
    has: 'return S.scen && S.scen.dig && S.scen.dig.some((d) => d.w > 0 && d.w < SCEN_DIG.sec) ? "" : "no digging";' },
  { name: 'Co-op scenario: Two fronts (two rivals, the reserve)', start: `newGame({ scen: { id: 'fronts' }, humans: [0, 1], difficulty: 'normal' }); scenCallReserve(0, 'warbot');`, at: [2.29, 4.61], fork: 2.29, on: 1.5,
    has: 'return S.scen && S.players.length === 4 && S.scen.res.warbot >= 1 && S.scen.resT ? "" : "no reserve";' },
  // (Its first minutes are quiet: colony 0 is given a Sub Pen, three submarines, a factory under glass that is then broken, and warbots in the
  // dark kelp. Saves with the squid up are in ocean-test.js.)
  { name: 'The Gray Sound (flooded, subs, hidden)', start: `newGame({ shape: SHAPE_PRESETS.findIndex((q) => q.ocean), seed: 12, size: 1, players: 2, ${RIVALS}, difficulty: 'hard', murmur: 'off' });
      const L = getE(S.players[0].lander), near = (type, x, y) => { let b = -1, bd = Infinity; for (let t = 0; t < S.W * S.H; t++) { const i = t % S.W, j = (t / S.W) | 0, d = dist2(i, j, x, y); if (d < bd && canPlace(0, type, i, j, true).ok) { bd = d; b = t; } } return addBuilding(0, type, b % S.W, (b / S.W) | 0, true); };
      L.stock.fuel = 40; L.stock.ammo = 40; near('kiln', L.x, L.y); const pen = near('subpen', L.x, L.y + (L.y < S.H / 2 ? 7 : -7));
      for (const k of ['pike', 'pike', 'troopsub']) { const u = addBot(0, k, pen.x + 1, pen.y + 1); u.bat = 100; }
      const h = S.ocean.hide[0]; for (let k = 0; k < 3; k++) { const i = h[k] % S.W, j = (h[k] / S.W) | 0, u = addBot(0, 'warbot', i, j); u.bat = 100; u.task = { type: 'stand', i, j }; }
      seaHurt(L, 500, 1);`,
    at: [0.21, 1.93], fork: 0.21, on: 2, has: 'return S.tick > 999 ? "" : !S.buildings.some((b) => b.sunk) ? "nothing flooded" : !S.bots.some((u) => !u.dead && BOTS[u.type].sub) ? "no submarine" : S.bots.filter(seaHid).length < 3 ? "nobody hidden" : "";' },
  // (Pikes shooting the ice, a Torch cutting a wall, one plate cracked and one about to fall.)
  { name: 'Under the Ice (cracks, a fall, a wall cut)', start: `newGame({ shape: SHAPE_PRESETS.findIndex((q) => q.ice), seed: 12, size: 1, players: 2, ${RIVALS}, difficulty: 'hard', murmur: 'off' });
      const L = getE(S.players[0].lander), at = (x, y) => S.ocean.ice.plate[tIdx(x, y)], ps = [[L.x + 9, L.y - 4], [L.x + 15, L.y - 2]].map((q) => at(...q)); L.stock.fuel = 40; L.stock.ammo = 40;
      for (let k = 0; k < 2; k++) { const u = addBot(0, 'pike', L.x + 5, L.y - 8 + k); u.bat = 100; u.torp = 6; }
      iceCrack(tIdx(L.x + 9, L.y - 4), 11, 1); iceCrack(tIdx(L.x + 15, L.y - 2), 24, 1); const T = addBot(0, 'torch', L.x, L.y - 8); T.bat = 100;
      const w = S.ocean.ice.wall.slice().sort((a, b) => dist2(a % S.W, (a / S.W) | 0, L.x, L.y) - dist2(b % S.W, (b / S.W) | 0, L.x, L.y) || a - b)[0]; iceCutOrder(0, [T.id], w % S.W, (w / S.W) | 0);
      iceShot(0, S.bots.filter((u) => u.type === 'pike').map((u) => u.id), L.x + 8, L.y - 12);`,
    at: [0.05, 0.6, 1.93], fork: 0.05, on: 2, has: 'return S.tick < 300 ? S.ice.st.includes(1) || S.ice.st.includes(2) ? "" : "nothing falls" : S.ice.falls && S.ice.dug.length ? "" : "no fall or no way through: " + S.ice.falls + " " + S.ice.dug.length;' },
  // (The clock set on so that the water drops: a Pike caught on a reef, two breaking coral, a Torch at it, one tile broken long ago about to come back.)
  { name: 'The Sunlit Reef (the tide turns, a stuck Pike, coral broken)', start: `newGame({ shape: SHAPE_PRESETS.findIndex((q) => q.reef), seed: 12, size: 1, players: 2, ${RIVALS}, difficulty: 'hard', murmur: 'off' });
      const L = getE(S.players[0].lander), w = S.ocean.reef.wall.slice().sort((a, b) => dist2(a % S.W, (a / S.W) | 0, L.x, L.y) - dist2(b % S.W, (b / S.W) | 0, L.x, L.y) || a - b), xy = (t) => [(t % S.W) + 0.5, ((t / S.W) | 0) + 0.5]; L.stock.fuel = 40; L.stock.ammo = 40;
      S.reef.off = REEF.first + REEF.high + REEF.turn; reefTick(0);
      const held = addBot(0, 'pike', ...xy(w[3])); Object.assign(held, { bat: 100, torp: 6, alt: 1, sf: { ph: 'hold', tx: held.x, ty: held.y }, task: { type: 'hold', x: held.x, y: held.y } });
      for (let k = 0; k < 2; k++) { const u = addBot(0, 'pike', L.x + 4, L.y - 3 + k * 6); u.bat = 100; u.torp = 6; u.alt = 1; }
      const T = addBot(0, 'torch', L.x + 3, L.y + 4); T.bat = 100; reefHurt(w[40], 9);
      reefShot(0, S.bots.filter((u) => u !== held && (u.type === 'pike' || u.type === 'torch')).map((u) => u.id), w[0] % S.W, (w[0] / S.W) | 0);`,
    at: [0.2, 0.7, 1.93], fork: 0.2, on: 2, has: 'return !Object.keys(S.reef.dug).length ? "no coral broken" : S.tick < 600 && !S.bots.some((u) => reefStuck(u)) ? "nobody stuck" : "";' },
  // (Two Torches cutting a tree, one tree on fire and one about to fall, warbots hidden under another, mushrooms lit.)
  { name: 'The Giant Forest (a cut, a fall, a fire)', start: `newGame({ shape: SHAPE_PRESETS.findIndex((q) => q.forest), seed: 12, size: 1, players: 2, ${RIVALS}, difficulty: 'hard', murmur: 'off' });
      const L = getE(S.players[0].lander), T = S.forest.trees, k = T.map((_, q) => q).sort((a, b) => dist2(T[a][0], T[a][1], L.x, L.y) - dist2(T[b][0], T[b][1], L.x, L.y) || a - b), by = (q, n) => nearestTile(tIdx(T[q][0] + 2, T[q][1] + n), walkable);
      const put = (type, t) => { const u = addBot(0, type, t % S.W, (t / S.W) | 0); u.bat = 100; return u; };
      woodFell(k[1], datan2(T[k[1]][1] - L.y, T[k[1]][0] - L.x), 1); woodLight(k[4], 1); for (let n = 0; n < 3; n++) { const t = by(k[2], n - 1), u = put('warbot', t); u.task = { type: 'stand', i: t % S.W, j: (t / S.W) | 0 }; }
      woodCutOrder(0, [put('torch', by(k[0], 0)).id, put('torch', by(k[0], 1)).id], k[0], Math.round(datan2(T[k[0]][1] - L.y, T[k[0]][0] - L.x) * 32 / Math.PI) & 63);`,
    at: [0.03, 0.12, 1.93], fork: 0.12, on: 2, has: 'const F = S.forest; return S.tick < 100 ? F.st.includes(1) && F.fire.some((v) => v > 0) ? "" : "nothing falls or burns" : S.tick < 400 ? F.cut.some((v) => v > 0) && F.falls ? "" : "nobody cuts" : F.falls > 1 && Object.keys(F.log).length ? "" : "no second fall: " + F.falls;' },
  // (A crystal being turned, one blown up and growing back, the Heart burning, warbots shooting a heap.)
  { name: 'The Geode (a turn, a blast, burning light)', start: `newGame({ shape: SHAPE_PRESETS.findIndex((q) => q.geode), seed: 12, size: 1, players: 2, ${RIVALS}, difficulty: 'hard', murmur: 'off' });
      const G = S.geode, put = (type, x, y) => { const t = nearestTile(tIdx(Math.floor(x), Math.floor(y)), walkable), u = addBot(0, type, t % S.W, (t / S.W) | 0); u.bat = 100; if (isArmy(u)) u.ammo = botMag(type, 0); return u.id; };
      gemTurnOrder(0, [put('worker', G.gems[1][0] + 2, G.gems[1][1] + 1)], 1, 6); gemFuse(0, 0.5, 1); G.a[12] = 3; G.n++; gemShootOrder(0, [0, 1, 2].map((k) => put('warbot', G.burst[2][0] + k, G.burst[2][1] + 5)), 102);`,
    // (by the last one the rival may have turned its crystal back)
    at: [0.05, 0.6, 1.93], fork: 0.05, on: 2, has: 'const G = S.geode; return S.tick < 200 ? G.gone[0] && S.bots.some((u) => u.task && u.task.gem === "turn") ? "" : "nothing blew up, or no one turns one" : (G.a[1] === 6 || S.tick > 2000) && G.open[2] ? "" : "not turned or no heap gone: " + G.a[1] + " " + G.open[2];' },
  { name: 'Emerald Caldera (a surge, and a Thermal Plant on the rim)', start: `newGame({ shape: SHAPE_PRESETS.findIndex((q) => q.caldera), seed: 7, size: 1, players: 2, ${RIVALS}, difficulty: 'hard', murmur: 'off' }); { const v = S.cald.vents[0]; addBuilding(0, 'thermal', v % S.W, (v / S.W) | 0, true); }`,
    at: [0.05, 4.2, 5.5], fork: 4.2, on: 1.5, has: 'const G = S.cald; return S.tick < 5000 ? "" : S.tick < 8500 ? (G.ph !== "calm" && G.ph !== "warn" ? "" : "no lava: " + G.ph) : G.n && S.buildings.some((b) => b.type === "thermal" && !b.dead) ? "" : "no surge or no plant";' },
  // (Warbots spreading out over the salt, some following a trail, some breaking the crust, one stuck in a hole.)
  { name: 'The Salt Mirror (a hole, a trail followed, an army spread out)', start: `newGame({ shape: SHAPE_PRESETS.findIndex((q) => q.salt), seed: 12, size: 1, players: 2, ${RIVALS}, difficulty: 'hard', murmur: 'off' });
      const put = (p, type, x, y) => { const t = nearestTile(tIdx(x, y), walkable), u = addBot(p, type, t % S.W, (t / S.W) | 0); u.bat = 100; if (isArmy(u)) u.ammo = botMag(type, p); return u; }, open = [];
      for (let t = 40 * S.W; t < 56 * S.W; t++) if (saltThin(t) && saltThin(t + 1) && saltThin(t - 1)) open.push(t);
      const e = put(1, 'hauler', 27, 47); for (let k = 0; k < 8; k++) { e.x -= 1; saltWalkTick(); } killBot(e, true); const q = S.salt.tr[0], A = [0, 1, 2].map((k) => put(0, 'warbot', 20 + k, 54).id), B = [0, 1, 2, 3, 4, 5].map((k) => put(0, 'warbot', 20 + k, 55).id), C = [0, 1, 2].map((k) => put(0, 'warbot', 26 + k, 55).id);
      saltFollowOrder(0, A, q[0] % S.W, (q[0] / S.W) | 0); saltSpreadOrder(0, B, 24, 42); saltBreakOrder(0, C, open[open.length - 40]); const u = put(0, 'warbot', open[60] % S.W, (open[60] / S.W) | 0); saltBreak([Math.floor(u.y) * S.W + Math.floor(u.x)]);`,
    at: [0.05, 0.2, 1.93], fork: 0.05, on: 2, has: 'const G = S.salt; return S.tick < 200 ? S.bots.some((u) => u.saltT) && S.bots.some((u) => u.wide) && G.hunts.length ? "" : "nobody stuck, spread or hunting" : G.broke > 1 || S.tick < 800 ? "" : "only broke " + G.broke;' },
  { name: 'preBuild setup (as missions do)', start: `newGame({ seed: 52, mode: 'versus', size: 1, rough: 0, rich: 3, events: false, murmur: 'off' });
      const L0 = getE(S.players[0].lander); L0.stock.cement = 80; L0.stock.stone = 40;
      preBuild(0, 'keep', L0.x + 7, L0.y + 2, { road: true }); preBuild(0, 'depot', L0.x + 14, L0.y, { road: true }); addBot(0, 'truck', L0.x, L0.y + 1);`,
    at: [0.003, 1.07], fork: 0.003, on: 1.5 },
  { name: 'the owner\'s Long haul save (an older version\'s)', start: () => JSON.parse(gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures', 'long-haul-warlord-min37.json.gz'))).toString('utf8')).game,
    at: [37.36, 38.12], fork: 37.36, on: 1.5 },
];

const only = process.argv[2];
for (const sc of SCENARIOS) {
  if (only && !sc.name.toLowerCase().includes(only.toLowerCase())) continue;
  const t0 = Date.now();
  hook = sc.hook || '';
  let A;
  if (typeof sc.start === 'function') {
    const json = sc.start();
    A = mk();
    let err = null;
    try { load(json, A); } catch (e) { err = String(e); }
    check(`${sc.name}: loads`, !err, err);
    if (err) continue;
  } else {
    A = mk();
    run(A, sc.start + '\n S.watch = true;');
  }
  if (hook) run(A, `globalThis.HOOK = () => { ${hook} };`);
  // The checkpoints, and from the fork on the times the loaded game and the un-saved twin are compared (every 0.43 min).
  const cmp = [];
  for (let m = sc.fork + 0.43; m < sc.fork + sc.on; m += 0.43) cmp.push(+m.toFixed(3));
  cmp.push(sc.fork + sc.on);
  const times = [...new Set([...sc.at, ...cmp])].sort((x, y) => x - y);
  let B = null, bad = null, over = false;
  for (const m of times) {
    toTick(A, m);
    if (run(A, 'return S.winner;') >= 0) { over = true; break; }
    if (B) {
      toTick(B, m);
      const ha = hash(A), hb = hash(B);
      if (ha !== hb && !bad) bad = { min: m, twin: ha, loaded: hb };
    }
    if (!sc.at.includes(m)) continue;
    const tick = run(A, 'return S.tick;'), what = `${sc.name} at ${m} min (tick ${tick}, ${run(A, 'return S.bots.filter((u) => u.dead).length + S.buildings.filter((b) => b.dead).length;')} dead not yet swept)`;
    if (sc.has) { const no = run(A, sc.has); check(`${what}: the game has what it's here for`, !no, no); }
    const h0 = hash(A), json = run(A, 'return serializeGame();'), h1 = hash(A);
    check(`${what}: saving changes nothing`, h0 === h1, { h0, h1 });
    const C = load(json), hc = hash(C);
    const again = load(run(C, 'return serializeGame();')), ha = hash(again);
    check(`${what}: the loaded save hashes the same, saved and loaded again too`, hc === h0 && ha === h0, { game: h0, loaded: hc, again: ha });
    const fresh = (c) => run(c, 'return S.bots.filter((u) => !u.dead && u.rv === routeVer()).length;'), fa = fresh(A), fc = fresh(C);
    check(`${what}: the robots that had looked their routes over needn't after a load`, fa === fc, { game: fa, loaded: fc });
    if (m === sc.fork) {
      B = C;
      // The same save as the version before this one wrote it: it loads and plays on.
      let err = null;
      try { const D = load(olderSave(json)); run(D, 'for (let k = 0; k < 300; k++) simStep(SIM_STEP);'); } catch (e) { err = String(e); }
      check(`${sc.name}: the save as an older version wrote it loads and plays`, !err, err);
    }
  }
  check(`${sc.name}: the game was still on to the end`, !over);
  // And a tick with a robot or building dead this step and not yet swept out (found by playing on, up to 60 s).
  if (!over) {
    const found = run(A, 'for (let k = 0; k < 1800 && S.winner < 0; k++) { if (S.bots.some((u) => u.dead) || S.buildings.some((b) => b.dead)) return S.tick; simStep(SIM_STEP); if (globalThis.HOOK && S.tick % 300 === 0) HOOK(); } return -1;');
    if (found < 0) console.log(`  (${sc.name}: nothing died in the next minute)`);
    else {
      const h0 = hash(A), C = load(run(A, 'return serializeGame();')), hc = hash(C);
      check(`${sc.name} at tick ${found}, with the dead not yet swept: the loaded save hashes the same`, hc === h0, { game: h0, loaded: hc });
    }
  }
  if (B) check(`${sc.name}: loaded at ${sc.fork} min, it plays on ${sc.on} min in lockstep with the un-saved twin`, !bad, bad);
  console.log(`  (${sc.name}: ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}

// ---- The in-browser paths use the same serializer.
{
  const ui = read('js/ui.js'), qol = read('js/qol.js'), lock = read('js/lockstep.js'), world = read('js/world.js'), cloud = read('js/cloud.js');
  const body = (src, name) => { const k = src.indexOf(`function ${name}(`); if (k < 0) return ''; const e = src.indexOf('\n}\n', k); return src.slice(k, e + 2); };
  // Save → File: the file's game is serializeGame's text, run for real on a game.
  const c = mk();
  run(c, `newGame({ seed: 9, ${RIVALS}, players: 2 }); for (let k = 0; k < 1000; k++) simStep(SIM_STEP);`);
  vm.runInContext(body(ui, 'saveFileText'), c);
  const same = run(c, 'return JSON.parse(saveFileText()).game === serializeGame();');
  check('Save → File writes serializeGame\'s save', same);
  check('Load a save file (loadSaveText) loads with deserializeGame', /deserializeGame\(json\)/.test(body(ui, 'loadSaveText')));
  check('Continue: saveGame writes serializeGame, loadGame reads with deserializeGame', /serializeGame\(\)/.test(body(world, 'saveGame')) && /deserializeGame\(json\)/.test(body(world, 'loadGame')));
  check('the save slots write serializeGame (saveSlot)', /serializeGame\(\)/.test(body(qol, 'saveSlot')));
  check('the autosave\'s restore points write serializeGame (checkpointTick)', /serializeGame\(\)/.test(body(ui, 'checkpointTick')));
  check('the multiplayer snapshot sends serializeGame and loads with deserializeGame', /data: serializeGame\(\)/.test(lock) && /deserializeGame\(msg\.data\)/.test(lock));
  check('a cloud save loads through loadSaveText or saveGame, nothing of its own', !/JSON\.stringify\(S\)|serializeGame|deserializeGame/.test(cloud.replace(/\/\/.*$/gm, '')));
}

console.log(fails ? `${fails} check(s) failed` : 'save-hash: all checks passed');
process.exit(fails ? 1 : 0);

// Trace late-game attacks and production in a deterministic Versus match.
// Every Barracks a colony puts up is listed (barracks: placed, built, the most warbots in it, when it fell).
// TERRAFALL_ECONOMY_TRACE=1 adds one-minute factory input and staffing observations.
// TERRAFALL_ECONOMY_LOSS=colony:building:minute optionally simulates one targeted building loss.
// TERRAFALL_PICKUP_TRACE=1 records every time a goods carrier gives up a trip for safety (noSafeRoute, haltUnsafe), the
// building it was going to and what covered it, so a stalled pickup (the Ore drought) can be put down to its cause.
// TERRAFALL_ROAD_CUT=colony:minute optionally removes the road tiles of the colony's busiest link (see cutRoadLink).
// node tools/late-attack-audit.js Standard 25 4 75 [git-ref|-] [difficulty] [rival-doctrine] [hold-after-min]
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const [shape, seedArg, playersArg, minutesArg, revision, difficulty = 'normal', doctrine = 'balanced', holdArg = '0'] = process.argv.slice(2);
const seed = Number(seedArg), players = Number(playersArg), minutes = Number(minutesArg);
if (!shape || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff || ![2, 4].includes(players) ||
    !Number.isFinite(minutes) || minutes <= 0) {
  throw new Error('Use: node tools/late-attack-audit.js MAP SEED 2|4 MINUTES [git-ref|-] [difficulty] [rival-doctrine] [hold-after-min]');
}
const ref = revision === '-' ? null : revision;
const holdAfter = Number(holdArg);
const root = path.join(__dirname, '..');
const read = (file) => ref ? execFileSync('git', ['show', ref + ':' + file], { cwd: root, encoding: 'utf8', maxBuffer: 4e6 }) :
  readFileSync(path.join(root, file), 'utf8');
const modules = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'];
const source = modules.map((name) => read('js/' + name + '.js')).join('\n');
const game = new Function('sfx', source + `
  return ({ shape, seed, players, minutes, difficulty, doctrine, holdAfter, detail, economy, loss, pickups, roadCut }) => {
    const shapeId = SHAPE_PRESETS.findIndex((p) => p.name.toLowerCase() === shape.toLowerCase());
    if (shapeId < 0) throw new Error('Unknown map ' + shape);
    if (!DIFFICULTY[difficulty] || !isDoctrine(doctrine) || !Number.isFinite(holdAfter) || holdAfter < 0 || (holdAfter && players !== 2)) throw new Error('Invalid scenario');
    newGame({ shape: shapeId, seed, players, humans: [], mode: 'versus', difficulty, style: doctrine,
      nuke: true, mega: true, events: false, murmur: 'active', victory: 'capture' });
    S.watch = true;
    const intervention = loss && /^([1-4]):(mine|smelter|charger|fab):([1-9][0-9]*)$/.exec(loss);
    if (loss && (!intervention || Number(intervention[1]) > players || Number(intervention[3]) >= minutes)) throw new Error('Invalid economic setback');
    const lossTick = intervention ? Math.round(Number(intervention[3]) * 60 / SIM_STEP) : -1;
    const cutPlan = roadCut && /^([1-4]):([1-9][0-9]*)$/.exec(roadCut);
    if (roadCut && (!cutPlan || Number(cutPlan[1]) > players || Number(cutPlan[2]) >= minutes)) throw new Error('Invalid road cut');
    const cutTick = cutPlan ? Math.round(Number(cutPlan[2]) * 60 / SIM_STEP) : -1;
    let cut = null;
    // The colony's key road link: the middle three tiles of the road from its Command Base to its farthest Mine or
    // Smelter on the same road network (the longest haul every Ore load makes), taken up as if bulldozed.
    function cutRoadLink(p) {
      const base = getE(S.players[p].lander);
      if (!base || base.dead) return { colony: p + 1, at: round(S.time), tiles: [] };
      const near = (b) => { const out = []; const w = BDEFS[b.type].long ? 2 : 1;
        for (let j = b.y - 1; j <= b.y + 1; j++) for (let i = b.x - 1; i <= b.x + w; i++) if (inMap(i, j) && S.road[tIdx(i, j)]) out.push(tIdx(i, j)); return out; };
      const prev = new Map(), q = near(base);
      for (const t of q) prev.set(t, -1);
      for (let k = 0; k < q.length; k++) {
        const a = q[k], i = a % S.W, j = (a / S.W) | 0;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (!inMap(i + di, j + dj)) continue;
          const b = tIdx(i + di, j + dj);
          if (S.road[b] && !prev.has(b)) { prev.set(b, a); q.push(b); }
        }
      }
      let target = null, best = -1, end = -1;
      for (const b of playerBuildings(p)) {
        if (!b.built || (b.type !== 'mine' && b.type !== 'smelter')) continue;
        for (const t of near(b)) { let n = 0; for (let x = t; prev.has(x) && x >= 0; x = prev.get(x)) n++; if (prev.has(t) && n > best) { best = n; target = b; end = t; } }
      }
      if (!target || best < 6) return { colony: p + 1, at: round(S.time), tiles: [] };
      const route = [];
      for (let x = end; x >= 0; x = prev.get(x)) route.push(x);
      const mid = Math.floor(route.length / 2), tiles = route.slice(mid - 1, mid + 2);
      for (const t of tiles) setRoad(t % S.W, (t / S.W) | 0, false);
      return { colony: p + 1, at: round(S.time), type: target.type, id: target.id, x: target.x, y: target.y, route: route.length,
        tiles: tiles.map((t) => [t % S.W, (t / S.W) | 0]), linkedAfter: roadLinked(base, target), rejoined: null, roadBack: null };
    }
    let setback = null;
    // Trace successful decisions from the running simulation. Samples do not issue orders.
    const events = [], strikes = Array.from({ length: players }, () => 0);
    const contacts = Array.from({ length: players }, () => []);
    const launch = sendAttack, march = aiMarch, hit = hitBuilding;
    // Carrier trips given up for safety: why, and at what.
    const stalls = [];
    if (pickups) {
      const cause = (u, goal) => {
        const b = S.bAt[goal] ? getE(S.bAt[goal]) : null, gx = goal % S.W, gy = (goal / S.W) | 0, at = tIdx(Math.floor(u.x), Math.floor(u.y));
        const gun = b ? gunOver(u.owner, gx, gy) : null, here = gunOver(u.owner, Math.floor(u.x), Math.floor(u.y));
        return { at: round(S.time), colony: u.owner + 1, carrier: u.type, phase: u.task?.phase || u.task?.type || '', type: b ? b.type : '', x: gx, y: gy,
          good: u.task?.good || '', gunAtGoal: gun ? gun.type : '', foesAtGoal: foeCovers(u.owner, goal), gunHere: here ? here.type : '', foesHere: foeCovers(u.owner, at) };
      };
      const nsr = noSafeRoute, halt = haltUnsafe;
      noSafeRoute = (u, goal) => { stalls.push({ kind: 'noSafeRoute', ...cause(u, goal) }); return nsr(u, goal); };
      const target = (u) => { const t = u.task, id = t && (t.type === 'haul' ? (t.phase === 'toSrc' ? t.src : t.dst) : t.type === 'build' ? t.site : t.bld); return id ? getE(id) : null; };
      haltUnsafe = (u) => { const b = target(u); if (b) stalls.push({ kind: 'haltUnsafe', ...cause(u, tIdx(b.x, b.y)) }); return halt(u); };
      // (giving way to enemy warbots or the Murmur: the building it was going to waits SHY_WAIT)
      const cover = takeCover;
      takeCover = (u, caught) => {
        const b = !caught && target(u), foe = nearestFoe(u);
        if (b && b.owner === u.owner) stalls.push({ kind: 'takeCover', ...cause(u, tIdx(b.x, b.y)), foe: foe ? foe.type : '', foeOwner: foe ? foe.owner + 1 : 0,
          foeDist: foe ? +Math.sqrt(dist2(foe.x, foe.y, u.x, u.y)).toFixed(1) : null, foeToGoal: foe ? +Math.sqrt(dist2(foe.x, foe.y, b.x + 0.5, b.y + 0.5)).toFixed(1) : null });
        return cover(u, caught);
      };
    }
    let thinking = -1;
    const think = aiThink;
    aiThink = (p) => {
      thinking = p;
      const old = S.players[p].raid;
      think(p);
      if (S.players[p].raid && S.players[p].raid !== old) events.push({ p: p + 1, at: round(S.time), kind: 'raid' });
      thinking = -1;
    };
    sendAttack = (...args) => {
      const n = launch(...args);
      if (n && thinking === args[0]) events.push({ p: thinking + 1, at: round(S.time), kind: 'attack', n, target: args[1].type });
      return n;
    };
    aiMarch = (...args) => {
      const p = args[0], P = S.players[p], result = march(...args);
      if (result) events.push({ p: p + 1, at: round(S.time), kind: P.stormOn ? 'storm' : 'march',
        n: rallyMembers(P.march).length, enemy: args[2] + 1 });
      return result;
    };
    // A rival that gives up (checkSurrender): when, and what it still had (a Bot Foundry, warbots, buildings of its peak).
    const giveUp = surrender;
    surrender = (p, by) => {
      const n = colonyCounts()[p];
      events.push({ p: p + 1, at: round(S.time), kind: 'surrender', foundry: n.fd, warbots: n.wb, workers: n.wk, buildings: n.b, peak: S.players[p].peakB || 0 });
      return giveUp(p, by);
    };
    // (An Easy rival's finishing march, where the revision has one: see aiEasyFinish.)
    if (typeof aiEasyFinish === 'function') {
      const finish = aiEasyFinish;
      aiEasyFinish = (...args) => {
        const p = args[0], P = S.players[p], result = finish(...args), r = result && rallyById(P.march);
        if (result) events.push({ p: p + 1, at: round(S.time), kind: 'finish', n: rallyMembers(P.march).length,
          target: (r && r.first && getE(r.first) || {}).type });
        return result;
      };
    }
    hitBuilding = (b, dmg, by, src) => {
      if (by >= 0 && by < players && b.owner >= 0 && b.owner < players && foes(by, b.owner) && dmg > 0) {
        strikes[by]++;
        if (detail) {
          const runs = contacts[by], last = runs[runs.length - 1], at = round(S.time);
          if (last && at - last.end <= 1) { last.end = at; last.hits++; }
          else runs.push({ start: at, end: at, hits: 1 });
        }
      }
      hit(b, dmg, by, src);
    };
    const size = SIZE_PRESETS[S.settings.size].name;
    function round(seconds) { return +(seconds / 60).toFixed(2); }
    const colonies = () => S.players.slice(0, players);
    const built = () => colonies().map((p) => p.stats.built);
    const snapshot = () => ({
      at: round(S.time), built: built(),
      alive: colonies().flatMap((p) => {
        const base = getE(p.lander);
        if (!base || base.dead || base.owner !== p.id) return [];
        const army = S.bots.filter((u) => !u.dead && u.owner === p.id && isArmy(u));
        const buildings = playerBuildings(p.id).filter((b) => b.built);
        const foundries = buildings.filter((b) => b.type === 'foundry');
        const inputs = foundries.map((b) => {
          const parts = ['alloy', 'chip'];
          const nearby = new Set(buildingGroups(b));
          const connected = buildings.filter((s) => s === b || buildingGroups(s).some((group) => nearby.has(group)));
          return { x: b.x, y: b.y, mode: b.mode, staffed: !!b.staff,
            hopper: parts.map((g) => b.stock[g] || 0), incoming: parts.map((g) => b.inc[g] || 0),
            stockOnNetwork: parts.map((g) => connected.reduce((n, s) => n + supplyOf(s, g), 0)) };
        });
        const goods = playerGoods(p.id);
        const enemy = rivalOf(p.id), target = enemy >= 0 ? getE(S.players[enemy].lander) : null;
        return { colony: p.id + 1, buildings: built()[p.id], army: army.length, garrisoned: army.filter((u) => u.inside).length,
          armed: army.filter(botArmed).length, produced: Object.entries(p.madeBots).reduce((n, [k, v]) => n + (BOTS[k]?.army ? v : 0), 0),
          ...(detail ? {
            pressure: {
              produced: ['crystal', 'chip', 'alloy', 'ammo'].map(g => p.made?.[g] || 0),
              used: ['crystal', 'chip', 'alloy', 'ammo'].map(g => p.used?.[g] || 0),
              smelters: buildings.filter(b => b.type === 'smelter').map(b => ({
                status: b.status, ore: b.stock.ore || 0, fiber: b.stock.fiber || 0, alloy: b.stock.alloy || 0,
              })),
              armoryParts: buildings.filter(b => b.type === 'armory').map(b => [b.stock.alloy || 0, b.inc.alloy || 0, b.stock.cement || 0, b.inc.cement || 0, b.stock.ammo || 0]),
              trade: buildings.filter(b => b.type === 'terminal').map(b => ({ route: b.route && { ...b.route }, runs: b.runs || 0, status: b.status })),
              fieldOrders: army.filter(u => !u.inside && botArmed(u)).map(u => [u.id, u.task?.type || 'idle', u.task?.rally || u.task?.bot || u.task?.bld || 0]),
            },
          } : {}),
          ammo: goods.ammo || 0, armories: buildings.filter((b) => b.type === 'armory').map((b) => b.status || ''),
          unarmedInDryGarrison: army.filter((u) => !botArmed(u) && u.inside && !(getE(u.inside)?.stock.ammo > 0)).length,
          ore: goods.ore || 0, alloy: goods.alloy || 0, chip: goods.chip || 0, hit: strikes[p.id],
          ...(economy ? {
            economy: {
              goods: Object.fromEntries(['ore', 'alloy', 'crystal', 'chip', 'fuel', 'cement'].map(g => [g, goods[g] || 0])),
              made: { ...p.made },
              buildings: buildings.filter(b => ['mine', 'smelter', 'tap', 'fab', 'foundry', 'armory', 'charger', 'kiln', 'farm', 'refinery'].includes(b.type))
                .map(b => {
                  const nearby = new Set(buildingGroups(b));
                  const connected = buildings.filter(source => source !== b && buildingGroups(source).some(group => nearby.has(group)));
                  const required = Object.keys(BDEFS[b.type].inp || (b.type === 'charger' ? { fuel: 1 } : {}));
                  const oreSources = b.type === 'smelter' && (b.stock.ore || 0) < BDEFS.smelter.inp.ore
                    ? buildings.filter(source => supplyOf(source, 'ore') > 0).map(source => {
                      const onNetwork = connected.includes(source);
                      const carrier = { type: 'hauler', owner: p.id, x: source.x + 0.5, y: source.y + 0.5, inside: source.id, bat: 100 };
                      return { type: source.type, x: source.x, y: source.y, amount: supplyOf(source, 'ore'), onNetwork,
                        dangerous: shunned(source), reachable: reachable(source),
                        deliveryPath: onNetwork && Number.isFinite(cargoPickupTime(carrier, b)) };
                    }) : [];
                  return { id: b.id, type: b.type, x: b.x, y: b.y, status: b.status, staffed: !!b.staff, paused: !!b.paused,
                    cut: !!b.cut, danger: shunned(b), oreSources, stock: { ...b.stock }, incoming: { ...b.inc },
                    supply: Object.fromEntries(required.map(g => [g, [
                      connected.reduce((n, source) => n + Math.max(0, supplyOf(source, g)), 0),
                      connected.reduce((n, source) => n + (shunned(source) || !reachable(source) ? 0 : Math.max(0, supplyOf(source, g))), 0),
                    ]])) };
                }),
            },
          } : {}),
          inputs, foundries: foundries.map((b) => b.status || (b.paused ? 'Paused' : '')),
          goal: p.massFor?.until > S.time ? p.massFor.need : 0,
          spareAtBase: target && !target.dead ? aiSpare(p.id, target, 'flag').n : null,
          homeThreat: p.homeCall > S.time, routeZone: target ? homeZone(p.id) === homeZone(enemy) : null };

      }),
    });
    const checkpoints = [];
    const checkEvery = economy || detail ? 1 : 5;
    let nextCheck = checkEvery;
    const cap = Math.round(minutes * 60 / SIM_STEP), holdTick = Math.round(holdAfter * 60 / SIM_STEP);
    // Each Barracks a colony put up (aiBarracks): when its site was placed and finished, the most warbots in it, when it fell.
    const barracks = new Map();
    const noteBarracks = () => {
      for (const b of S.buildings) {
        if (b.type !== 'barracks') continue;
        let r = barracks.get(b.id);
        if (!r) barracks.set(b.id, (r = { colony: b.owner + 1, placed: round(S.time), built: null, most: 0, fell: null }));
        if (b.built && r.built === null) r.built = round(S.time);
        if (!b.dead) r.most = Math.max(r.most, b.garrison.length); else if (r.fell === null) r.fell = round(S.time);
      }
    };
    while (S.winner < 0 && S.tick < cap) {
      // A defensive proxy keeps its economy and local defence. The other colony runs its regular AI.
      if (holdTick && S.tick === holdTick && !S.players[0].out) {
        S.players[0].passive = true;
        events.push({ p: 1, at: round(S.time), kind: 'hold' });
      }
      if (S.tick === lossTick) {
        const owner = Number(intervention[1]) - 1, type = intervention[2];
        const target = playerBuildings(owner).find(b => b.built && b.type === type);
        if (target) destroyBuilding(target);
        setback = { colony: owner + 1, type, at: round(S.time), id: target?.id ?? null };
      }
      if (S.tick === cutTick) cut = cutRoadLink(Number(cutPlan[1]) - 1);
      simStep(SIM_STEP);
      if (S.tick % 30 === 0) noteBarracks();
      if (cut && cut.id && S.tick % 30 === 0) {
        const base = getE(S.players[cut.colony - 1].lander), b = getE(cut.id);
        if (cut.rejoined === null && base && b && !b.dead && roadLinked(base, b)) cut.rejoined = round(S.time);
        if (cut.roadBack === null && cut.tiles.every(([i, j]) => S.road[tIdx(i, j)])) cut.roadBack = round(S.time);
      }
      if (S.tick === Math.round(nextCheck * 60 / SIM_STEP)) { checkpoints.push(snapshot()); nextCheck += checkEvery; }
    }
    if (S.winner >= 0 && snapshot().alive.length !== 1) throw new Error('Capture ended before only one colony remained');
    return {
      shape, size, seed, players, difficulty, doctrine, holdAfter, events, ...(loss ? { setback } : {}), ...(roadCut ? { cut } : {}), ...(pickups ? { stalls } : {}), ...(detail ? { contacts } : {}), winner: S.winner < 0 ? null : S.winner + 1, time: round(S.time), ramps: S.players.map((P) => ({ sorties: P.stats.unramp || 0, broke: P.stats.tfunramp || 0, lost: P.stats.rampLost || 0, mend: P.stats.rampMend || 0, graders: (P.madeBots && P.madeBots.grader) || 0 })), trains: S.players.map((P) => { const ts = S.bots.filter((u) => !u.dead && u.owner === P.id && BOTS[u.type].rail); return { n: ts.length, stream: ts.filter((u) => u.stream).length, troop: ts.filter((u) => u.cars && u.cars.troop).length, rides: P.stats.trRides || 0, riders: P.stats.trRiders || 0, wouldS: P.trWouldS || 0, railCut: P.stats.railCut || 0, railMend: P.stats.railMend || 0 }; }), built: built(), checkpoints,
      end: snapshot().alive, eliminations: (S.log || []).filter((e) => e.k === 'out').map((e) => [e.p + 1, round(e.t), e.how]),
      barracks: [...barracks.values()],
      megastructuresSeized: colonies().map((p) => p.stats.megaSeized || 0), maglevRaids: colonies().map((p) => p.magCuts || 0),
      fetched: colonies().map((p) => (p.fetched || []).length), // (The Graveyard: Dropship trips that fetched a stranded band, aiStranded)
    };
  };
`)(() => {});
console.log(JSON.stringify({ ref: ref || 'working tree', ...game({ shape, seed, players, minutes, difficulty, doctrine, holdAfter, detail: process.env.TERRAFALL_PRESSURE_TRACE === '1', economy: process.env.TERRAFALL_ECONOMY_TRACE === '1', loss: process.env.TERRAFALL_ECONOMY_LOSS,
  pickups: process.env.TERRAFALL_PICKUP_TRACE === '1', roadCut: process.env.TERRAFALL_ROAD_CUT }) }));

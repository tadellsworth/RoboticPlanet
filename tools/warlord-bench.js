// The Warlord bench (the owner's ask of Dec 5 2026): the rival against a player-like opponent that turtles, then
// pushes, the way the owner beats it on Long haul and Standard. Colony 2 is the rival at the chosen level and doctrine;
// colony 1 is "the turtler", a scripted player. It runs the colony's economy and local defence on the computer's own
// code as a Warden (turtle), with these changes, all from this file:
// - Its economy runs at the rival's level rate (TURTLER_RATE=level, the default: the computer's economy code standing in
//   for a person's, which wastes less), or a human's plain rate and opening stock (TURTLER_RATE=human). No other help.
// - It never strikes first: no raids, no marches, no attacks on forts, no Outposts pushed toward the rival. It does
//   answer: raids on its land, guns over its buildings, an army parked at its gates (the computer's own aiCounterRaid,
//   aiClearGuns, aiSally, home guard).
// - Layered guns at the way the rival comes: on top of the Warden's turrets, walls and Keeps, Mortar Pits, Bunkers and
//   Minigun Nests by its fort nearest the rival and by its Command Base, aimed along that way (TURTLER.guns, by minute).
// - From 12 minutes it masses (its army target lifted to TURTLER.mass); from 16 it pushes with everything: once its army is TURTLER.push
//   strong and well ahead of the rival's (or very big, or late), it storms the rival's Command Base with all it can
//   gather, Bulwarks and Torches with it (the computer's own storm: aiStage, aiStorm, the guns first). A push that is
//   beaten comes home and it masses again.
// - The turtler runs the same AI code as the rival: a change to the rival's economy or defence that should not be the
//   turtler's too (it stands in for a person) is kept off for colony 1 here, as aiRaid and aiMarch are below.
// Per game it prints one JSON line: the winner and minutes; the rival's attacks (size, kind, what they hit, what they
// lost and what they killed in 3 minutes, and whether they broke in: a gun, fort or a building by the turtler's
// Command Base taken); the turtler's pushes (size, what the rival had there to meet it, guns it lost, how it ended);
// and the rival's waste (megastructure sites never finished, buildings it took down, minutes with no Bot Foundry at
// work, Alloy and Chips piled up, minutes dry of Ammo with warbots unarmed). Its `snaps` (20, 30, 45 minutes) and `end`
// also give each side's civilians by kind (`civ`), army robots made and lost so far, the other side's killed, and what
// its lost ones were doing (`lostBy`: march, group, attack, home, or f:TASK out in the field).
// node tools/warlord-bench.js MAP SEED SIZE ROUGH MINUTES [difficulty] [rival-doctrine] [git-ref|-]
//   e.g. node tools/warlord-bench.js "Long haul" 11 3 2 75 warlord balanced
//   (the set: Standard on Immense, 4 2, and Long haul on Huge, 3 2; seeds 3, 7, 11, 21, 25; Warlord; 75 minutes. The
//   big bench, 24 games two at a time with the steadier measures summed up: tools/warlord-bench-set.js)
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const [shape, seedArg, sizeArg, roughArg, minutesArg, difficulty = 'warlord', doctrine = 'balanced', revision = '-'] = process.argv.slice(2);
const seed = Number(seedArg), size = Number(sizeArg), rough = Number(roughArg), minutes = Number(minutesArg);
if (!shape || !Number.isInteger(seed) || !Number.isInteger(size) || !Number.isInteger(rough) || !(minutes > 0)) {
  throw new Error('Use: node tools/warlord-bench.js MAP SEED SIZE ROUGH MINUTES [difficulty] [rival-doctrine] [git-ref|-]');
}
const ref = revision === '-' ? null : revision, root = path.join(__dirname, '..');
const read = (file) => ref ? execFileSync('git', ['show', ref + ':' + file], { cwd: root, encoding: 'utf8', maxBuffer: 4e6 }) : readFileSync(path.join(root, file), 'utf8');
const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'].map((n) => read('js/' + n + '.js')).join('\n');
const game = new Function('sfx', source + `
  return ({ shape, seed, size, rough, minutes, difficulty, doctrine, rate }) => {
    const jitter = Number(process.env.BENCH_JITTER || 0) | 0;
    const shapeId = SHAPE_PRESETS.findIndex((p) => p.name.toLowerCase() === shape.toLowerCase());
    if (shapeId < 0) throw new Error('Unknown map ' + shape);
    if (!DIFFICULTY[difficulty] || !isDoctrine(doctrine)) throw new Error('Invalid scenario');
    newGame({ shape: shapeId, seed, size, rough, players: 2, humans: [], mode: 'versus', difficulty, style: doctrine,
      nuke: true, mega: true, events: false, murmur: 'active', victory: 'capture', upgrades: process.env.BENCH_UPGRADES || 'off' });
    S.watch = true;
    const ME = 0, RV = 1;
    // BENCH_OPP=rival:DOCTRINE (Dec 10 2026, upgrades phase 4): colony 1 is no turtler but a second computer rival of that
    // doctrine at the same level, the computer's own play unchanged (none of the turtler's rules below), so doctrines can
    // be set against each other. BENCH_UPGRADES=off|lab|full: the Upgrades setting for both (Off, as Versus starts, by default).
    const RIVAL_OPP = /^rival:/.test(process.env.BENCH_OPP || '') ? process.env.BENCH_OPP.slice(6) : null;
    if (RIVAL_OPP && !isDoctrine(RIVAL_OPP)) throw new Error('Unknown doctrine ' + RIVAL_OPP);
    // The turtler: a Warden on a human's rules (the plain rate, the plain opening stock).
    const TURTLER = {
      from: 960, massFrom: 720, push: 28, ahead: 1.25, plus: 4, big: 40, late: 2400, lateN: 22, mass: 44, again: 0.9,
      // Its extra guns by minute: [minute, type] (each wanted from then on, by the fort nearest the rival or the base).
      guns: [[6, 'mortar'], [9, 'bunker'], [12, 'mortar'], [15, 'minigun'], [18, 'bunker'], [21, 'mortar'], [25, 'bunker'], [29, 'minigun'], [33, 'mortar']],
    };
    // BENCH_OPP=sealed (Dec 6 2026, from the owner's own Long haul and Standard games against Warlord): the turtler seals
    // the map with one gun belt across it at mid-map instead of guns at home. Outposts out to the line (none past
    // SEALED.frac and a bit), then by minute a Keep, Mortar Pits (the killing), Minigun Nests, a Repair Station, a
    // Barracks, turrets out to the sides, a Missile Silo; its army waits at the line (every armed robot sent there), its
    // home nearly empty (no bench guns there, not a Warden: no walls), and its push comes after SEALED.from.
    const SEALED = process.env.BENCH_OPP === 'sealed' ? {
      // (as in their minute-19 save: the line 0.27 to 0.3 of the way, two Mortar Pits, a Minigun Nest, a Barracks, the
      // army holding there; by minute 57 it stood at the middle, 0.53 to 0.56, with a Keep, Silos and a Nuclear Silo)
      // (the owner's settled rule, Dec 7 2026: seal the line first, then creep the fortress forward creep of the way at a
      // time, every creepEvery s from fwdAt minutes up to fwd, its Mortar Pits, Keep and Repair Station moving
      // together (moves), only with the line built and no rival army within clear tiles of it; and attack only with
      // ahead times the rival's army near the front (within near tiles of the line) and its whole army, or once the
      // rival's last army was wiped (wiped or fewer left): no early or late all-in pushes)
      frac: 0.3, fwd: 0.55, fwdAt: 25, creep: 0.04, creepEvery: 150, clear: 12, moves: ['mortar', 'keep', 'repair'],
      ahead: 1.5, near: 30, wiped: 3, sites: 3, from: 1500, every: 20, outFrom: 240, late: 10,
      // [minute, type, across (tiles, + to one side), along (tiles, + toward the rival)]; a null across: by the Command Base
      line: [[6, 'mortar', -3, -2], [7, 'minigun', -2, 1], [9, 'mortar', 3, -2], [10, 'minigun', 2, 1], [11, 'barracks', 4, -5], [12, 'repair', 0, -4],
        [14, 'keep', 0, 0], [16, 'mortar', -8, -2], [17, 'minigun', -7, 1], [18, 'mortar', 8, -2], [19, 'minigun', 7, 1], [21, 'bunker', 0, 2],
        [23, 'turret', -12, 0], [24, 'turret', 12, 0], [26, 'mortar', 0, -1], [28, 'flak', -2, -3], [30, 'silo', 2, -7], [31, 'munitions', null, null],
        [33, 'mortar', -5, -3], [35, 'mortar', 5, -3]],
    } : null;
    if (SEALED) { TURTLER.from = SEALED.from; TURTLER.guns = []; }
    // BENCH_OPP=fortress (Dec 7 2026, from the owner's Long haul game against Warlord, seed 344771: walled into a
    // defensible spot, its economy built up, then a Lance of Corvane that took 29 of the rival's buildings in a shot and
    // kept firing): the Warden turtler as above (its walls, Keeps and bench guns at home), and from FORTRESS.lanceAt
    // minutes the Lance, chosen outright (P.megaPick: no Uranium needed), its site placed at once near its Command Base
    // as a high-priority site, two Generators beside it for its charge once it stands, fired by the
    // computer's own aim (aiLanceAim) at whatever line takes the most of the rival.
    // (Dec 10 2026, from the owner's game g2108: its forward base, a Barracks with Mortar Pits and mixed turrets clumped
    // round it, out at FORTRESS.base.frac of the way to the rival, the army waiting there; built and held as the sealed
    // line is (sealedLine, sealedHold), but one tight clump that never creeps. The rival's armies were fed into it.)
    const FORTRESS = process.env.BENCH_OPP === 'fortress' ? { lanceAt: 20, every: 20, base: {
      frac: 0.4, fwd: 0.4, fwdAt: 999, creep: 0, creepEvery: 1e9, clear: 12, moves: [], sites: 3, every: 20, outFrom: 240, late: 12,
      line: [[8, 'barracks', 0, -3], [9, 'mortar', -2, -1], [10, 'turret', 2, 1], [11, 'mortar', 2, -1], [12, 'minigun', -2, 1], [14, 'flak', 3, -3],
        [15, 'bunker', 0, 2], [16, 'mortar', -3, -3], [18, 'disruptor', -1, 3], [19, 'repair', 1, -5], [20, 'turret', -4, 0], [22, 'minigun', 4, 0], [24, 'flak', -3, -5]]
        // (BENCH_FORT_FLAK=1, Dec 10 2026: two Flak Guns more round the forward base, four in all, so a rival's bombers
        // have a base they should leave alone: the bombers' Flak rule, aiBomber)
        .concat(process.env.BENCH_FORT_FLAK === '1' ? [[25, 'flak', 4, 2], [26, 'flak', -4, 2]] : []),
    } } : null;
    const LINE = SEALED || (FORTRESS && FORTRESS.base);
    // (BENCH_OPP_LEVEL, Dec 17 2026, the Sovereign job (from the Overlord bench of Dec 11): colony 1's level, the rival's
    // own by default, but Warlord's against a Sovereign rival, so its turtler, sealed, fortress and second rival play as on
    // the Warlord bench, with no Sovereign income. Each colony thinks at its own level: S.difficulty is set to it for that
    // colony's think, and its next think is its level's think time away.)
    const OPP_LEVEL = process.env.BENCH_OPP_LEVEL || (difficulty === 'sovereign' ? 'warlord' : difficulty);
    if (!DIFFICULTY[OPP_LEVEL]) throw new Error('Unknown level ' + OPP_LEVEL);
    S.players[ME].boon = DIFFICULTY[OPP_LEVEL].boon ? 1 : 0;
    // (Sovereign's rules outside its thinks, aiSovereign in js/ai.js: by each colony's level)
    if (typeof aiSovereign === 'function') aiSovereign = (p) => DIFF_ORDER.indexOf(p === RV ? difficulty : p === ME ? OPP_LEVEL : S.difficulty) >= DIFF_ORDER.indexOf('sovereign') && !!S.players[p] && !!S.players[p].ai && S.mode !== 'colony';
    const ups = [], upLog = (q, k) => { if (q === ME || q === RV) ups.push([Math.round(S.time / 6) / 10, q === RV ? 'R' : 'T', k]); };
    {
      const P = S.players[ME], L = getE(P.lander);
      P.style = RIVAL_OPP || (SEALED ? 'balanced' : 'turtle');
      // (Dec 10 2026: colony 1 run by the computer was held to 2 sites at a time (js/ai.js, maxSites) until then. The
      // owner's call the same day: the turtler gets its level's own (4 at Warlord) from now on, as a real player would;
      // results from before are not comparable. BENCH_TURTLER_SITES=2 brings back the old limit to compare with them.)
      if (!RIVAL_OPP && process.env.BENCH_TURTLER_SITES === '2') P.siteCap = 2;
      if (RIVAL_OPP) P.mult = DIFFICULTY[OPP_LEVEL].mult * (PERSONALITIES[RIVAL_OPP].econ || 1);
      else if (rate === 'human') { P.mult = 1; for (const g in START_STOCK) L.stock[g] = START_STOCK[g]; }
      // (BENCH_TURTLER_X=1.5: the turtler's economy that many times as fast as its level's: a tougher test since Dec 24 2026,
      // when the rival won 46 of the 48 against the plain turtler, too many for a better one to show. The bench only.)
      else P.mult = DIFFICULTY[OPP_LEVEL].mult * Number(process.env.BENCH_TURTLER_X || 1);
    }
    const r1 = (x) => Math.round(x * 10) / 10, mins = () => r1(S.time / 60);
    const GUNS = new Set(['turret', 'minigun', 'bunker', 'disruptor', 'mortar', 'flak', 'keep']);
    const armyOf = (q) => S.bots.filter((u) => !u.dead && u.owner === q && isArmy(u));
    const gunsNear = (q, x, y, r) => { const o = {}; for (const b of S.buildings) if (!b.dead && b.built && b.owner === q && (GUNS.has(b.type) || BDEFS[b.type].barrier) && dist2(b.x, b.y, x, y) <= r * r) o[b.type] = (o[b.type] || 0) + 1; return o; };
    // Buildings lost to the other colony (taken, shot down, shelled or bombed): once each.
    const lost = [[], []], seen = new Set();
    const lose = (b, by) => {
      if (seen.has(b.id) || b.owner < 0 || b.owner > 1 || by === b.owner || by < 0 || by > 1 || !b.built) return;
      seen.add(b.id);
      const L = getE(S.players[b.owner].lander);
      lost[b.owner].push({ t: S.time, type: b.type, gun: GUNS.has(b.type), fort: !!BDEFS[b.type].mil && !GUNS.has(b.type), wall: !!BDEFS[b.type].barrier,
        home: !!L && dist2(b.x, b.y, L.x, L.y) <= 100 });
    };
    const take = captureBuilding;
    captureBuilding = (b, by) => { lose(b, by); return take(b, by); };
    const taken = fortTaken;
    fortTaken = (b, by) => { lose(b, by); return taken(b, by); };
    const wreck = destroyBuilding;
    destroyBuilding = (b, burn, quiet) => { if (!b.dead && !b.gone && b.built && b.owner >= 0 && b.owner <= 1 && S.time - (b.lastHit || -99) < 3) lose(b, 1 - b.owner); return wreck(b, burn, quiet); };
    // Army losses, by colony, with time.
    const fell = [[], []], lostBy = [{}, {}];
    const kill = killBot;
    // (TERRAFALL_BENCH_DEATHS=1: where each of the rival's army fell, and what stood round it: the turtler's guns within
    // 10 tiles, its army within 8, the Murmur within 8, and whether it was on the turtler's land.)
    const deaths = [], why = process.env.TERRAFALL_BENCH_DEATHS === '1';
    killBot = (u, quiet) => {
      if (!u.dead && (u.owner === 0 || u.owner === 1) && isArmy(u)) {
        fell[u.owner].push(S.time);
        // (what it was doing: on a march or storm, a raid or other Army Group, an attack, at home, out in the field)
        const P = S.players[u.owner], L = getE(P.lander), rid = u.task && u.task.type === 'hold' ? u.task.rally : 0;
        const cause = rid && (rid === P.march || (P.stormOn && P.stormOn.id === rid)) ? 'march' : u.grp ? 'group' : u.task && u.task.type === 'attack' ? 'attack'
          : u.inside || (L && dist2(u.x, u.y, L.x, L.y) <= 400) ? 'home' : 'f:' + (u.task ? u.task.type : 'none'); // (out in the field: by its task)
        lostBy[u.owner][cause] = (lostBy[u.owner][cause] || 0) + 1;
        if (why && u.owner === RV) {
          const near = (f, r) => S.bots.filter((v) => !v.dead && f(v) && dist2(v.x, v.y, u.x, u.y) <= r * r).length;
          const guns = S.buildings.filter((b) => !b.dead && b.built && b.owner === ME && GUNS.has(b.type) && dist2(b.x + 0.5, b.y + 0.5, u.x, u.y) <= 100).map((b) => b.type);
          deaths.push([r1(S.time / 60), Math.round(u.x), Math.round(u.y), guns.join('+'), near((v) => v.owner === ME && isArmy(v), 8), near((v) => isWild(v.owner), 8), S.owner[tIdx(Math.floor(u.x), Math.floor(u.y))] === ME ? 1 : 0, u.task ? u.task.type : '', ...(() => {
            // (the building its task heads for, how far it is, and the turtler's nearest Mortar Pit and other gun to it)
            const tb = u.task && getE(u.task.bld || u.task.station || u.task.target);
            if (!tb || !tb.type) return [];
            const nd = (f) => Math.round(Math.sqrt(Math.min(Infinity, ...S.buildings.filter((b) => !b.dead && b.built && b.owner === ME && f(b)).map((b) => dist2(b.x, b.y, tb.x, tb.y)))));
            return [tb.type, Math.round(dist(u.x, u.y, tb.x, tb.y)), nd((b) => b.type === 'mortar'), nd((b) => GUNS.has(b.type) && b.type !== 'mortar')];
          })()]);
        }
      }
      return kill(u, quiet);
    };
    // Army robots made, by colony (the bench's warbots built against lost).
    const madeArmy = [0, 0];
    const born = addBot;
    addBot = function (owner, type, ...rest) { const u = born.call(this, owner, type, ...rest); if ((owner === 0 || owner === 1) && BOTS[type] && BOTS[type].army) madeArmy[owner]++; return u; };
    // (Dec 9 2026, the traffic job) Haulers' road time and the share lost to traffic (TDELAY's own measure, trafficCost,
    // not faded): hl in the snaps, [seconds on the road, seconds lost]; and the rival's lights, overpasses, asphalt.
    const hl = [[0, 0], [0, 0]];
    if (typeof trafficCost === 'function') {
      const tc = trafficCost;
      trafficCost = function (u, here, nx, ideal, step, jf, tf, why, dt) {
        if (u.type === 'hauler' && (u.owner === 0 || u.owner === 1) && ideal > 0) { const h = hl[u.owner]; h[0] += dt; if (why || jf < 1 || tf < 1) h[1] += (step >= ideal ? 0 : 1 - step / ideal) * dt; }
        return tc.call(this, u, here, nx, ideal, step, jf, tf, why, dt);
      };
    }
    const roadKit = (q) => { let lights = 0, over = 0, asph = 0, road = 0, ow = 0; for (let t = 0; t < S.W * S.H; t++) if (S.road[t] && wayOwner(t) === q) { road++; if (S.lights[t]) lights++; if (S.over[t]) over++; if (S.pave && S.pave[t] >= 2) asph++; if (S.road[t] >= 2) ow++; } return [road, lights, over, asph, ow]; }; // (ow: one-way tiles)
    // The rival's waste: buildings it took down, megastructure sites.
    const downs = [], megas = new Map(), railSites = [];
    const dem = demolish;
    demolish = (b) => {
      if (b && !b.dead && b.owner === RV) { const c = BDEFS[b.type].cost || {}; downs.push({ t: mins(), type: b.type, built: !!b.built, alloy: b.built ? c.alloy || 0 : b.stock.alloy || 0, chip: b.built ? c.chip || 0 : b.stock.chip || 0 }); }
      return dem(b);
    };
    // The turtler holds: no raids, attacks, marches or forward Outposts, but in a push.
    const P0 = S.players[ME];
    // The Mandate Array (MANDATE): the turtler counts as a person's colony for it (it keeps its robots when held, and slips
    // the hold at the Array: mandateSlip) and never builds one. The rival's own use (MANDATE.ai, off by default):
    // BENCH_MANDATE=sovereign turns it on for Sovereign, =1 from Warlord, =0 off.
    if (!RIVAL_OPP) { P0.mnPerson = true; if (typeof aiMandateOn === 'function') { const f = aiMandateOn; aiMandateOn = (p) => p !== ME && f(p); } }
    { const m = process.env.BENCH_MANDATE; if (m !== undefined && m !== '') MANDATE.ai = m === '0' ? '' : m === '1' ? true : m; }
    const raid = aiRaid, scorch = aiRaidScorch, march = aiMarch, push = aiPush, place = placeSite;
    // (The turtler stands in for a person, whose play doesn't change with the rival's code: a new rival rule goes behind
    // a function of the player that is wrapped off for colony 1 here, checked for with typeof so an older git-ref runs
    // too, e.g. if (typeof aiNewRule === 'function') { const f = aiNewRule; aiNewRule = (p) => p !== ME && f(p); }.
    // The variants of Dec 6 2026 did so: rival-experiments/econ-* and lean-* on origin.)
    // (BENCH_JITTER=k, the noise check: the rival's first think k steps late, nothing else. Its rules are the same, but
    // the game takes another course from there, as two near-identical versions of the rival's code do.)
    if (jitter) S.players[RV].aiT = (jitter + 1) * SIM_STEP;
    // (BENCH_POSTHOLD=off|rival|turtler, Dec 12 2026: no band for the Trade Post from both sides, the rival or the
    // turtler (aiPostHold): what fighting over the one post is worth)
    const PH = process.env.BENCH_POSTHOLD;
    if (PH && typeof aiPostHold === 'function') { const f = aiPostHold; aiPostHold = (p, ...a) => ((PH === 'off' || (PH === 'rival') === (p === RV)) ? undefined : f(p, ...a)); }
    // (The sharper Warlord's counters, aiSharp in js/ai.js, Dec 6 2026: the rival's alone.)
    if (!RIVAL_OPP) {
    // (BENCH_RIVAL_REFIT=0, Dec 10 2026: the rival (colony 2) never refits, its opponent still may: what its refits are worth)
    if (process.env.BENCH_RIVAL_REFIT === '0' && typeof aiRefit === 'function') { const f = aiRefit; aiRefit = (p, ...a) => (p === RV ? undefined : f(p, ...a)); }
    if (typeof aiSharp === 'function') { const f = aiSharp; aiSharp = (p) => p !== ME && f(p); }
    // (The rival's guard at home, aiGuardHome, Dec 14 2026: the rival's alone.)
    // (Its Barracks and field Repair Station moving up with its front, aiMovesUp in js/ai.js, Dec 22 2026: the rival's alone.)
    if (typeof aiMovesUp === 'function') { const f = aiMovesUp; aiMovesUp = (p) => p !== ME && f(p); }
    if (typeof aiGuardHome === 'function') { const f = aiGuardHome; aiGuardHome = (p) => p !== ME && f(p); }
    // (The Redoubt's hill pits, aiHillPits, Dec 18 2026: a computer's on the hill, not the turtler's, which stands in for a person.)
    if (typeof aiHillPits === 'function') { const f = aiHillPits; aiHillPits = (p, ...a) => (p === ME ? undefined : f(p, ...a)); }
    // (The rival's traffic fixes, aiTraffic, Dec 10 2026: the rival's alone.)
    if (typeof aiTraffic === 'function') { const f = aiTraffic; aiTraffic = (p, me) => p !== ME && f(p, me); }
    aiRaid = (p, lvl) => (p === ME ? undefined : raid(p, lvl));
    aiRaidScorch = (p) => (p === ME ? undefined : scorch(p));
    aiMarch = (...a) => (a[0] === ME ? false : march(...a));
    if (typeof aiTunnel === 'function') { const tun = aiTunnel; aiTunnel = (...a) => (a[0] === ME ? undefined : tun(...a)); } // (the turtler bores no tunnels: it never strikes first)
    aiPush = (...a) => (a[0] === ME ? undefined : push(...a));
    }
    placeSite = (owner, type, i, j, ...rest) => {
      const L = getE(S.players[owner].lander), F = getE(S.players[1 - owner].lander);
      // (its forward Outposts: the computer's march toward the rival, none past halfway)
      if (!RIVAL_OPP && owner === ME && type === 'outpost' && L && F && (LINE ? sealedAlong(i, j) > LINE.frac + 0.06 : dist2(i, j, F.x, F.y) < dist2(i, j, L.x, L.y))) return { ok: false, reason: 'bench: no forward Outposts' };
      // (BENCH_NOTERM=1, Dec 12 2026: the rival builds no Trade Terminal: what its Terminal at the one post costs it)
      if (process.env.BENCH_NOTERM === '1' && owner === RV && type === 'terminal') return { ok: false, reason: 'bench: no Terminal' };
      const r = place(owner, type, i, j, ...rest), b = r && r.ok && r.building;
      if (b && owner === RV && BDEFS[type].mega) megas.set(b.id, { t: mins(), type, done: null, fell: null });
      if (b && owner === RV && BDEFS[type].station && !BDEFS[type].terminal) railSites.push(mins());
      if (b && (type === 'lab' || type === 'works')) upLog(owner, 'site:' + type);
      return r;
    };
    // Lance shots (either side's): when, whose, and how many of the other side's buildings each took (and whether a Dome caught it).
    const lances = [], fireL = lanceFire;
    lanceFire = (b) => {
      const q = b.owner, n0 = playerBuildings(1 - q).length;
      const r = fireL(b);
      if (q === ME || q === RV) lances.push([mins(), q === RV ? 'R' : 'T', n0 - playerBuildings(1 - q).length]);
      return r;
    };
    // (Dec 10 2026, upgrades phase 4) Research and refits started, by colony: [minute, 'T' or 'R', key], and the Long Trains and yards ordered.
    if (typeof startResearch === 'function') { const f = startResearch; startResearch = (q, k, ...a) => { const r = f(q, k, ...a); if (!r || r === true) upLog(q, 'lab:' + k); return r; }; }
    if (typeof startRefit === 'function') { const f = startRefit; startRefit = (q, k) => { const r = f(q, k); if (!r) upLog(q, 'refit:' + k + (refitLv(q, k) + 1)); return r; }; }
    if (typeof orderTrainLong === 'function') { const f = orderTrainLong; orderTrainLong = (q, u, dry) => { const r = f(q, u, dry); if (!r && !dry) upLog(q, 'long'); return r; }; }
    if (typeof orderYard === 'function') { const f = orderYard; orderYard = (q, b) => { const r = f(q, b); if (!r) upLog(q, 'yard:' + b.type); return r; }; }
    // (BENCH_RIVAL_YARDS=0, Dec 14 2026: the rival (colony 2) buys no container yards, AI_LOGI.noYards; its Long Trains as
    // before: what the yards are worth)
    if (process.env.BENCH_RIVAL_YARDS === '0' && typeof AI_LOGI === 'object' && AI_LOGI.noYards) AI_LOGI.noYards.push(RV);
    // (Dec 14 2026, the containers job) Goods each colony's trucks and trains delivered, in the snaps' 'frt': by vehicle
    // type [goods, of those in boxes, trips]. Read-only: lineCarrier(u) is asked just before a delivery's lineNote.
    const frt = [{}, {}];
    let frtU = null;
    if (typeof lineNote === 'function' && typeof lineCarrier === 'function') {
      const lc = lineCarrier, ln = lineNote;
      lineCarrier = (u) => { frtU = u; return lc(u); };
      lineNote = (b, n, boxed) => {
        const u = frtU; frtU = null;
        if (u && (u.owner === ME || u.owner === RV) && n > 0) { const r = frt[u.owner][u.type] = frt[u.owner][u.type] || [0, 0, 0]; r[0] += n; if (boxed) r[1] += n; r[2]++; }
        return ln(b, n, boxed);
      };
    }
    // (Dec 10 2026) Missiles fired, by colony.
    const fired = [0, 0], fireM = fireMissileAt;
    fireMissileAt = (silo, ...rest) => { const r = fireM(silo, ...rest); if (r && (silo.owner === ME || silo.owner === RV)) fired[silo.owner]++; return r; };
    // The rival's attacks: launches of 3 or more.
    const attacks = [];
    let thinking = -1;
    // (who sent it: the rival's function that called sendAttack or sendToRally)
    const caller = () => { const m = /at (ai[A-Za-z]+)/.exec((new Error().stack || '').split('\\n').slice(3).join('\\n')); return m ? m[1] : '?'; };
    const note = (kind, ids, target) => {
      const L = getE(P0.lander);
      attacks.push({ t: S.time, kind, by: caller(), n: ids.length, ids, armies: [armyOf(RV).length, armyOf(ME).length], target: target ? target.type : '', near: target && L ? Math.round(dist(target.x, target.y, L.x, L.y)) : null,
        guns: target ? Object.values(gunsNear(ME, target.x, target.y, 10)).reduce((a, b) => a + b, 0) : 0 });
    };
    const send = sendAttack;
    sendAttack = (owner, target, ...rest) => {
      const before = new Set(S.bots.filter((u) => !u.dead && u.owner === owner && u.task && u.task.type === 'attack' && u.task.target === target.id).map((u) => u.id));
      const n = send(owner, target, ...rest);
      if (owner === RV && n >= 3 && target.owner === ME) note('attack', S.bots.filter((u) => !u.dead && u.owner === RV && u.task && u.task.type === 'attack' && u.task.target === target.id && !before.has(u.id)).map((u) => u.id), target);
      return n;
    };
    const rally = sendToRally;
    sendToRally = function (owner, i, j, count, rear, hurry, lead) {
      const res = rally.apply(this, arguments);
      if (owner === RV && res && res.sent >= 3 && rear && thinking === RV) {
        let nb = null, nd = Infinity;
        for (const b of S.buildings) if (!b.dead && b.owner === ME) { const d = dist2(b.x, b.y, i, j); if (d < nd) { nd = d; nb = b; } }
        const tgt = { type: (S.owner[tIdx(i, j)] === ME ? 'flag(turtler land)' : 'flag') + (nb && nd <= 16 ? ':' + nb.type : ''), x: i, y: j };
        note(S.players[RV].stormOn && S.players[RV].stormOn.id === res.rally.id ? 'storm' : 'march', rallyMembers(res.rally.id).map((u) => u.id), tgt);
      }
      return res;
    };
    // (sealed: how far (i, j) lies along the way from the turtler's Command Base to the rival's, 0 to 1)
    function sealedAlong(i, j) {
      const L = getE(P0.lander), F = getE(S.players[RV].lander);
      if (!L || !F) return 0;
      const dx = F.x - L.x, dy = F.y - L.y;
      return ((i - L.x) * dx + (j - L.y) * dy) / Math.max(1, dx * dx + dy * dy);
    }
    // (sealed: the open tile nearest (x, y) within r where a site of this type can go, or null)
    function sealedSpot(type, x, y, r) {
      let best = null, bd = Infinity;
      for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(S.H - 1, Math.ceil(y + r)); j++) for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(S.W - 1, Math.ceil(x + r)); i++) {
        const d = dist2(i, j, x, y);
        if (d > r * r || d >= bd || !canPlace(ME, type, i, j).ok) continue;
        bd = d; best = { i, j };
      }
      return best;
    }
    const sealedBuilt = [];
    function sealedLine() {
      const P = P0, L = getE(P.lander), F = getE(S.players[RV].lander);
      if (S.time - (P.sealT || -999) < LINE.every) return;
      P.sealT = S.time;
      // (the line's place: LINE.frac, then crept forward, P.sealFrac, see below)
      const frac = P.sealFrac || LINE.frac;
      const dx = F.x - L.x, dy = F.y - L.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
      const fx = L.x + dx * frac, fy = L.y + dy * frac;
      const mine = (x, y) => S.owner[tIdx(clamp(Math.round(x), 0, S.W - 1), clamp(Math.round(y), 0, S.H - 1))] === ME;
      // Outposts out to the line: one site at a time, each the furthest step toward it (on its land or no-one's in reach).
      if (S.time >= LINE.outFrom && !mine(fx, fy) && !playerBuildings(ME).some((b) => b.type === 'outpost' && !b.built)) {
        let best = null, bd = Infinity;
        for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) {
          const t = tIdx(i, j), o = S.owner[t];
          if (o !== ME && !(o < 0 && inReach(ME, t))) continue;
          const d = dist2(i, j, fx, fy);
          if (d < bd && sealedAlong(i, j) <= frac + 0.06 && canPlace(ME, 'outpost', i, j).ok && !aiOverreach(ME, i, j, AI_WALK.site, false)) { bd = d; best = { i, j }; }
        }
        const r = best && placeSite(ME, 'outpost', best.i, best.j);
        if (r && r.ok) r.building.prio = 'high';
      }
      // The line stands at the fort furthest out (up to the line's place): once that is within 0.08 of it, or from LINE.late.
      let anchor = null, ba = -1;
      for (const b of playerBuildings(ME)) if (b.built && landFort(BDEFS[b.type]) && b.type !== 'lander') { const a = sealedAlong(b.x, b.y); if (a <= frac + 0.06 && a > ba) { ba = a; anchor = b; } }
      if (!anchor || (ba < frac - 0.08 && S.time < LINE.late * 60 && !P.sealAt)) return;
      // Crept up: once the fort furthest out stands a step further, the Mortar Pits, Keep and Repair Station are taken
      // down and put up again by it (the rest of the line stays where it is).
      if (!P.sealAt || ba > P.sealAt.a + LINE.creep * 0.5) {
        if (P.sealAt) for (let k = 0; k < sealedBuilt.length; k++) { const b = sealedBuilt[k] && getE(sealedBuilt[k]); if (b && !b.dead && b.owner === ME && LINE.line[k][2] !== null && LINE.moves.includes(LINE.line[k][1])) { demolish(b); sealedBuilt[k] = 0; } }
        P.sealAt = { a: ba, x: anchor.x, y: anchor.y };
      }
      // The next step forward: from LINE.fwdAt, every LINE.creepEvery s, with every piece due standing and no rival army near the line.
      const due = LINE.line.filter(([m]) => S.time >= m * 60).length;
      const whole = due && sealedBuilt.slice(0, due).every((id) => { const b = id && getE(id); return b && !b.dead && b.built; });
      if (S.time >= LINE.fwdAt * 60 && whole && frac < LINE.fwd && S.time - (P.sealCreepT || 0) >= LINE.creepEvery && ba >= frac - 0.06 &&
          !armyOf(RV).some((u) => dist2(u.x, u.y, P.sealAt.x, P.sealAt.y) <= LINE.clear * LINE.clear)) {
        P.sealFrac = Math.min(LINE.fwd, frac + LINE.creep); P.sealCreepT = S.time;
      }
      const cx = P.sealAt.x, cy = P.sealAt.y;
      // The belt: the pieces due (LINE.sites going up at a time), and any that fell put up again.
      let pending = 0;
      for (let k = 0; k < LINE.line.length; k++) {
        const [m, type, a, b] = LINE.line[k];
        if (S.time < m * 60) break;
        const had = sealedBuilt[k] && getE(sealedBuilt[k]);
        if (had && !had.dead && had.owner === ME) { if (!had.built && ++pending >= LINE.sites) return; continue; }
        const x = a === null ? L.x : cx - uy * a + ux * b, y = a === null ? L.y : cy + ux * a + uy * b;
        const at = sealedSpot(type, x, y, a === null ? 8 : 4);
        if (!at) continue;
        const r = placeSite(ME, type, at.i, at.j);
        if (r && r.ok) { sealedBuilt[k] = r.building.id; r.building.prio = 'high'; if (++pending >= LINE.sites) return; } // (a person puts their line first)
      }
    }
    // (sealed: the army waits at the line, a flag two tiles behind it, every armed robot sent there)
    function sealedHold() {
      const P = P0, L = getE(P.lander);
      if (P.stormOn || !P.sealAt || S.time - (P.sealHoldT || -999) < LINE.every) return;
      P.sealHoldT = S.time;
      const c = P.sealAt, d = dist(c.x, c.y, L.x, L.y) || 1;
      let i = Math.round(c.x - (c.x - L.x) / d * 2), j = Math.round(c.y - (c.y - L.y) / d * 2);
      if (!inMap(i, j) || !walkable(tIdx(i, j)) || S.bAt[tIdx(i, j)]) { const at = sealedSpot('minigun', i, j, 3); if (!at) return; i = at.i; j = at.j; }
      if (P.sealRally) { const r = rallyById(P.sealRally); if (r && (Math.abs(r.x - i - 0.5) > 1.5 || Math.abs(r.y - j - 0.5) > 1.5)) recallRally(r.id); }
      const res = sendToRally(ME, i, j, 80, 'all', false, false);
      if (!res || !res.rally) return;
      P.sealRally = res.rally.id;
      let slot = rallyMembers(res.rally.id).length;
      for (const u of armyOf(ME)) if (!u.inside && !u.grp && botArmed(u) && !BOTS[u.type].air && !u.task && dist2(u.x, u.y, i, j) > 64) { u.task = { type: 'hold', rally: res.rally.id, slot: slot++ }; u.path = null; }
    }
    // (fortress: its Lance, chosen outright, and two Generators by it)
    function fortressLance() {
      const P = P0, L = getE(P.lander);
      if (S.time < FORTRESS.lanceAt * 60 || S.time - (P.fortT || -999) < FORTRESS.every) return;
      P.fortT = S.time;
      P.megaPick = 'lance';
      const lance = playerBuildings(ME).find((b) => b.type === 'lance');
      // (as a person does: its site placed at once, near its Command Base on the rival's side, its goods first)
      if (!lance) { const at = aiMegaSpot(ME, 'lance', [L], 12, L, 1); const r = at && placeSite(ME, 'lance', at[0], at[1]); if (r && r.ok) r.building.prio = 'high'; return; }
      if (!lance.built) return;
      const gens = playerBuildings(ME).filter((b) => b.type === 'generator' && footDist(lance, b.x + 0.5, b.y + 0.5) <= LANCE.reach + 0.5);
      if (gens.length >= LANCE.gens || gens.some((b) => !b.built)) return;
      const at = aiMegaSpot(ME, 'generator', [lance], LANCE.reach, L, -1);
      if (at) { const r = placeSite(ME, 'generator', at[0], at[1]); if (r && r.ok) r.building.prio = 'high'; }
    }
    // The turtler's guns and pushes.
    const pushes = [];
    let pushAt = TURTLER.push;
    const think = aiThink;
    aiThink = (p) => {
      thinking = p;
      const lv = p === RV ? difficulty : OPP_LEVEL, d0 = S.difficulty;
      S.difficulty = lv;
      try {
        if (p === ME && !P0.out && !RIVAL_OPP) turtler();
        think(p);
      } finally { S.difficulty = d0; }
      S.players[p].aiT = DIFFICULTY[lv].think;
      thinking = -1;
    };
    // Held by a Mandate Array, as a person would: every armed robot marched to within MANDATE.jam tiles of it (on the side
    // toward home), sent again every 40 s while none of its bands is there or on the way. Allied while held, no gun fires on them.
    function mandateSlip() {
      const P = P0, A = mandateOf(ME), L = getE(P.lander);
      if (!A || !L || S.time - (P.slipT || -999) < 40 || (P.slipRally && rallyById(P.slipRally) && rallyMembers(P.slipRally).length)) return;
      let spot = null, bd = Infinity;
      for (let j = A.y - 2; j < A.y + 5; j++) for (let i = A.x - 2; i < A.x + 5; i++) {
        if (!inMap(i, j) || !walkable(tIdx(i, j)) || S.bAt[tIdx(i, j)] || footDist(A, i + 0.5, j + 0.5) > MANDATE.jam - 0.6) continue;
        const d = dist2(i, j, L.x, L.y);
        if (d < bd) { bd = d; spot = { i, j }; }
      }
      if (!spot) return;
      const res = sendToRally(ME, spot.i, spot.j, 80, 'all', false, true);
      P.slipT = S.time;
      if (res && res.rally) P.slipRally = res.rally.id;
    }
    function turtler() {
      const P = P0, L = getE(P.lander), R = S.players[RV], F = getE(R.lander);
      if (!L || !F || L.owner !== ME || F.owner !== RV) return;
      if (hjHeld(ME)) { mandateSlip(); return; } // (held by the rival's Mandate Array: a person marches to it to slip the hold)
      P.nextAttack = Infinity; // (no attacks on its own: aiThink's step 5)
      const me = playerBuildings(ME), counts = {};
      for (const b of me) counts[b.type] = (counts[b.type] || 0) + 1;
      if (SEALED) { sealedLine(); sealedHold(); }
      if (FORTRESS) { sealedLine(); sealedHold(); fortressLance(); }
      // Layered guns: the next one due, by the fort nearest the rival (every other one by the Command Base), aimed along the way it comes.
      if (!SEALED && !(P.defWant && S.time < P.defWant.until) && S.time - (P.benchGunT || -999) > 45) {
        const due = {};
        for (const [m, type] of TURTLER.guns) if (S.time >= m * 60) due[type] = (due[type] || 0) + 1;
        const type = Object.keys(due).find((k) => (counts[k] || 0) < due[k]);
        if (type) {
          const forts = me.filter((b) => b.built && landFort(BDEFS[b.type])).sort((a, c) => dist2(a.x, a.y, F.x, F.y) - dist2(c.x, c.y, F.x, F.y));
          const at = (P.benchGunN = (P.benchGunN || 0) + 1) % 2 && forts[0] ? forts[0] : L;
          const d = dist(at.x, at.y, F.x, F.y) || 1, k = Math.min(type === 'mortar' ? 7 : 4, d / 2);
          P.defWant = { type, n: (counts[type] || 0) + 1, until: S.time + 150, x: at.x, y: at.y, ax: Math.round(at.x + (F.x - at.x) / d * k), ay: Math.round(at.y + (F.y - at.y) / d * k) };
          P.benchGunT = S.time;
        }
      }
      const army = armyOf(ME), armed = army.filter(botArmed).length, foe = armyOf(RV).length;
      // A push under way: it runs as the computer's storm (aiStorm). Noted when it ends.
      const cur = pushes[pushes.length - 1];
      if (cur && cur.end === null && !P.stormOn) {
        cur.end = mins(); cur.back = rallyMembers(cur.rally).length || army.filter((u) => cur.ids.includes(u.id)).length;
        cur.rivalGunsLost = lost[RV].filter((x) => x.t >= cur.t0 && (x.gun || x.wall)).length;
        cur.rivalFortsLost = lost[RV].filter((x) => x.t >= cur.t0 && x.fort).length;
        cur.rivalArmyLost = fell[RV].filter((t) => t >= cur.t0).length;
        cur.result = cur.rivalGunsLost + cur.rivalFortsLost >= 2 ? 'broke in' : 'held';
        pushAt = Math.max(TURTLER.push, Math.ceil(cur.n * TURTLER.again));
      }
      // (A person's push takes as long as the walk takes: the computer's storm gives up forming after five minutes, too
      // short across Long haul, so the clock is held while most of the band is still on its way.)
      if (P.stormOn && !P.stormOn.go) { const r = rallyById(P.stormOn.id); if (r && rallyMembers(r.id).filter(botArmed).length * 5 >= P.stormOn.n * 3) P.lastMarch = S.time; }
      if (P.stormOn) { if (cur && cur.end === null && P.stormOn.go && !cur.arrived) { cur.arrived = mins(); cur.metBy = armyOf(RV).filter((u) => dist2(u.x, u.y, F.x, F.y) <= 256).length; } return; }
      // Massing (from TURTLER.massFrom: its economy first, as a person turtling builds it): the army target lifted, Bulwarks to lead.
      if (S.time < TURTLER.massFrom) return;
      P.massFor = { need: TURTLER.mass, until: S.time + 60, march: true };
      if (armed >= pushAt * 0.6) P.shieldWant = S.time;
      let go = (armed >= pushAt && armed >= foe * TURTLER.ahead + TURTLER.plus) || armed >= TURTLER.big || (S.time >= TURTLER.late && armed >= TURTLER.lateN && armed >= foe);
      if (SEALED) {
        // (sealed: a real attack only with SEALED.ahead times the rival's army near the front and its whole army, or once its last army was wiped)
        const c = P.sealAt, nearN = c ? armyOf(RV).filter((u) => dist2(u.x, u.y, c.x, c.y) <= SEALED.near * SEALED.near).length : foe;
        go = (armed >= pushAt && armed >= nearN * SEALED.ahead && armed >= foe) || (foe <= SEALED.wiped && armed >= 12);
      }
      if (!go || P.homeCall > S.time || S.time < TURTLER.from) return;
      const by = aiStage(ME, F);
      if (!by) return;
      const res = sendToRally(ME, by.i, by.j, 80, 'all', false, true);
      if (!res || !res.rally) return;
      // (and every armed unit out in the field, as a person drag-selects the army: home guard, sorties, crate pickers)
      let slot = rallyMembers(res.rally.id).length;
      for (const u of army) if (!u.inside && !u.grp && botArmed(u) && !BOTS[u.type].air && !(u.task && u.task.rally === res.rally.id)) { u.task = { type: 'hold', rally: res.rally.id, slot: slot++ }; u.path = null; res.sent++; }
      if (res.sent < Math.min(pushAt * 0.7, foe + TURTLER.plus)) { recallRally(res.rally.id); P.benchShort = (P.benchShort || 0) + 1; return; } // (most of it held in forts it can't empty: not yet)
      P.march = res.rally.id; P.lastMarch = S.time; P.massFor = null;
      P.stormOn = { id: res.rally.id, base: F.id, foe: RV, n: res.sent, go: 0 };
      P.siegeAt = { x: F.x, y: F.y, until: S.time + 600 };
      const ids = rallyMembers(res.rally.id).map((u) => u.id), kinds = {};
      for (const id of ids) { const u = getE(id); kinds[u.type] = (kinds[u.type] || 0) + 1; }
      pushes.push({ t: mins(), t0: S.time, n: res.sent, kinds, rally: res.rally.id, ids, rivalArmy: foe, rivalAtBase: armyOf(RV).filter((u) => dist2(u.x, u.y, F.x, F.y) <= 256).length,
        rivalGuns: gunsNear(RV, F.x, F.y, 16), end: null });
    }
    // Per minute: the rival's Foundries, goods and Ammo.
    const waste = { noFoundry: 0, foundryIdle: 0, ammoDry: 0, unarmed: 0, alloyPile: 0, chipPile: 0, alloyMax: 0, chipMax: 0, minutes: 0 };
    const cap = Math.round(minutes * 60 / SIM_STEP), perMin = Math.round(60 / SIM_STEP);
    const track = [];
    let sovMin = 0;
    // (Dec 22 2026, 'field': the rival's Repair Stations and Barracks and where they stand, every 20 s: how many (finished
    // ones, the most at once), how far the nearest of each is from its front fort (its fort nearest the foe's Command Base)
    // (outHeld, barHeld: from its foremost fort no enemy gun reaches; beside: that station from the nearest Barracks) and how far the farthest-out Repair Station is once it has two, how often each moved, and its warbots mended: visits
    // that ended whole, and the health given back. Read-only.)
    const FD = { n: 0, st: 0, stMax: 0, two: 0, near: 0, nearN: 0, out: 0, bar: 0, barN: 0, barMax: 0, moved: {}, called: {}, mends: 0, hp: 0, twoAt: null, held: 0, heldN: 0, beside: 0, besideN: 0, barHeld: 0, barHeldN: 0 }, fdIn = new Map();
    { const f = finishMove, c = cancelMove;
      finishMove = (b) => { if (b.owner === RV) FD.moved[b.type] = (FD.moved[b.type] || 0) + 1; return f(b); };
      cancelMove = (b) => { if (b.owner === RV) FD.called[b.type] = (FD.called[b.type] || 0) + 1; return c(b); }; }
    const fieldTick = () => {
      const now = new Map();
      for (const u of S.bots) if (!u.dead && u.owner === RV && u.inside && isArmy(u) && BDEFS[(getE(u.inside) || {}).type]?.repair) now.set(u.id, u.hp);
      for (const [id, hp] of now) { const w = fdIn.get(id); if (w !== undefined && hp > w) FD.hp += hp - w; fdIn.set(id, hp); }
      for (const id of [...fdIn.keys()]) if (!now.has(id)) { const u = getE(id); if (u && !u.dead && u.hp >= u.maxHp) FD.mends++; fdIn.delete(id); }
      if (S.tick % (every10 * 2) !== 5) return; // (in the middle of a danger map's 15 ticks: read as it stands, never worked out here)
      const foe = getE(S.players[ME].lander), L = getE(S.players[RV].lander);
      if (!foe || !L) return;
      let fr = null, fd = Infinity, fh = null, hd = Infinity; const st = [], bar = [];
      for (const b of playerBuildings(RV)) {
        if (!b.built) continue;
        if (b.type === 'repair') st.push(b); else if (b.type === 'barracks') bar.push(b);
        if (landFort(BDEFS[b.type]) && S.zone[tIdx(b.x, b.y)] === S.zone[tIdx(L.x, L.y)] && dist2(b.x, b.y, foe.x, foe.y) < fd) { fd = dist2(b.x, b.y, foe.x, foe.y); fr = b; }
        if (landFort(BDEFS[b.type]) && S.zone[tIdx(b.x, b.y)] === S.zone[tIdx(L.x, L.y)] && dist2(b.x, b.y, foe.x, foe.y) < hd && !(DANGER.maps[RV] && DANGER.maps[RV][tIdx(b.x, b.y)] & 1)) { hd = dist2(b.x, b.y, foe.x, foe.y); fh = b; }
      }
      if (!fr) return;
      const far = (b) => dist(b.x, b.y, fr.x, fr.y);
      FD.n++; FD.st = st.length; FD.stMax = Math.max(FD.stMax, st.length); FD.barMax = Math.max(FD.barMax, bar.length); FD.bars = bar.length;
      if (st.length) { FD.near += Math.min(...st.map(far)); FD.nearN++; }
      if (st.length >= 2) { FD.two++; if (FD.twoAt === null) FD.twoAt = mins(); FD.out += far(st.slice().sort((a, b) => dist2(b.x, b.y, L.x, L.y) - dist2(a.x, a.y, L.x, L.y))[0]); }
      if (fh && st.length >= 2) { const o = st.slice().sort((a, b) => dist2(b.x, b.y, L.x, L.y) - dist2(a.x, a.y, L.x, L.y))[0]; FD.held += dist(o.x, o.y, fh.x, fh.y); FD.heldN++; if (bar.length) { FD.beside += Math.min(...bar.map((b) => dist(b.x, b.y, o.x, o.y))); FD.besideN++; } }
      if (fh && bar.length) { FD.barHeld += Math.min(...bar.map((b) => dist(b.x, b.y, fh.x, fh.y))); FD.barHeldN++; }
      if (bar.length) { FD.bar += Math.min(...bar.map(far)); FD.barN++; }
    };
    const fdState = {}, every10 = Math.round(10 / SIM_STEP);
    // The steadier measures (the big bench, tools/warlord-bench-set.js): each colony's Bot Foundry every 10 s, sorted
    // as at work, waiting for Alloy, for Chips, at the bot limit, without its Worker (none, away or charging), turned
    // off (the computer's own call: its army big enough, Fuel short), none built, or else; and at SNAP minutes each side's army, those looks so far, and the Alloy and Chips made so far.
    const fdLook = (q) => {
      const fd = playerBuildings(q).filter((b) => b.built && b.type === 'foundry');
      if (!fd.length) return 'none';
      if (fd.some((b) => !(b.mode === 'off' || b.paused || !b.staff) && /^Working/.test(b.status || ''))) return 'work';
      const st = fd.map((b) => b.mode === 'off' || b.paused ? 'off' : !b.staff ? 'staff' : b.status || '');
      return st.some((x) => /^Waiting for Alloy/.test(x)) ? 'alloy' : st.some((x) => /^Waiting for Chip/.test(x)) ? 'chips' : st.some((x) => /^Bot limit/.test(x)) ? 'limit'
        : st.some((x) => x === 'staff' || /^(Worker|Needs a worker)/.test(x) || /went to help/.test(x)) ? 'staff' : st.includes('off') ? 'off' : 'other';
    };
    const civOf = (q) => {
      const o = { worker: 0, hauler: 0, truck: 0, other: 0 };
      for (const u of S.bots) if (!u.dead && u.owner === q && !isArmy(u) && !BOTS[u.type].war) {
        if (u.type === 'worker' || u.type === 'hauler') o[u.type]++; else if (u.type === 'truck' || u.type === 'tanker' || u.type === 'roadtrain') o.truck++; else o.other++;
      }
      return o;
    };
    const fdc = [{}, {}], snaps = {}, SNAP = [20, 30, 40, 45, 60], tradeLog = [];
    const snap = () => {
      const o = {};
      for (const q of [ME, RV]) {
        const P = S.players[q], n = Object.values(fdc[q]).reduce((a, b) => a + b, 0) || 1, pc = (k) => Math.round(100 * (fdc[q][k] || 0) / n);
        o[q ? 'rival' : 'turtler'] = { army: armyOf(q).length, fd: { work: pc('work'), alloy: pc('alloy'), chips: pc('chips'), limit: pc('limit'), staff: pc('staff'), off: pc('off'), none: pc('none'), other: pc('other') },
          alloy: Math.round((P.made && P.made.alloy) || 0), chips: Math.round((P.made && P.made.chip) || 0), bots: botCount(q),
          // (the civilians by kind, and the army made and lost so far, and the other side's army killed so far)
          civ: civOf(q), armyMade: madeArmy[q], armyLost: fell[q].length, killed: fell[1 - q].length, lostBy: { ...lostBy[q] },
          // (Dec 7 2026, the Long haul job: every good made so far, the statistics screen's Economy, and its railway: Rail
          // Stations standing and trains running; and its megastructures standing)
          goods: Math.round(sumValues(P.made || {})), rail: [playerBuildings(q).filter((b) => b.built && BDEFS[b.type].station && !BDEFS[b.type].terminal).length, S.bots.filter((u) => !u.dead && u.owner === q && BOTS[u.type].rail).length],
          megas: playerBuildings(q).filter((b) => b.built && BDEFS[b.type].mega).map((b) => b.type),
          hl: [Math.round(hl[q][0]), Math.round(hl[q][1])], roads: roadKit(q),
          frt: JSON.parse(JSON.stringify(frt[q])), yards: playerBuildings(q).filter((b) => b.cy && yardOn(b)).map((b) => b.type) };
      }
      return o;
    };

    // BENCH_DIAG=1 (Dec 10 2026, the Alloy and Chips job): where each side's Alloy, Chips, Ore and Crystal go and what holds
    // its chain up, in 'diag' (one entry each 10 minutes and at the end, per colony): goods in store, made and used; what
    // used them ('use': make:TYPE, a factory's inputs; build:TYPE, a building finished; yard:TYPE, robots made at a yard;
    // else the function that took them); every 10 s each Mine, Tap, Harvester, Smelter, Chip Fab, Ammo Plant and Bot
    // Foundry's state ('st': its stallWhy or status, off, nostaff), the feed links they work in ('st.FEED'), and what
    // each Hauler (h:) and Freight Truck (t:) is doing ('st.HAUL': GOOD>where, charge, crate, idle...). Read-only: the
    // game plays the same to the second with it on. 'node tools/warlord-bench-set.js diag FILE...' sums it up.
    const DIAG = !!process.env.BENCH_DIAG, DG = [0, 1].map(() => ({ use: {}, st: {}, at: {} }));
    const CH = ['mine', 'tap', 'harvester', 'smelter', 'fab', 'armory', 'foundry'];
    let dgLook = () => {}, dgSnap = () => {};
    if (DIAG) {
      let curB = null, curK = '';
      const by = (f, k) => function (b, ...r) { const o = curB, ok = curK; curB = b; curK = k; try { return f.call(this, b, ...r); } finally { curB = o; curK = ok; } };
      produce = by(produce, 'make'); completeBuilding = by(completeBuilding, 'build'); updateYard = by(updateYard, 'yard');
      const used = usedGood;
      usedGood = function (owner, g, n) {
        if ((owner === ME || owner === RV) && (g === 'alloy' || g === 'chip' || g === 'ore' || g === 'crystal')) {
          let k;
          if (curB) k = curK + ':' + curB.type;
          else { const st = new Error().stack.split(String.fromCharCode(10)).slice(2, 5).map((l) => (l.match(/at (?:Object[.])?([A-Za-z0-9_$.]+)/) || [])[1] || '?'); k = st[0] === 'takeGood' ? 'take:' + st[1] + '<' + st[2] : st[0] + '<' + st[1]; }
          const u = DG[owner].use[g] = DG[owner].use[g] || {}; u[k] = (u[k] || 0) + n;
        }
        return used.call(this, owner, g, n);
      };
      const tally = (o, k) => { o[k] = (o[k] || 0) + 1; };
      dgLook = () => {
        for (const q of [ME, RV]) {
          const st = DG[q].st;
          for (const b of playerBuildings(q)) {
            if (!CH.includes(b.type) || !b.built) continue;
            tally(st[b.type] = st[b.type] || {}, b.mode === 'off' || b.paused ? 'off' : !b.staff ? 'nostaff' : (stallWhy(b) || b.status || '?').replace(/[:(,0-9].*/, '').trim().slice(0, 34));
            const ft = feedTargets(b);
            tally(st.FEED = st.FEED || {}, b.type + (beingFed(b) ? ':fed' : '') + (ft.length ? ':feeds ' + ft.map((l) => l.c.type).join('+') : ''));
          }
          for (const u of S.bots) {
            if (u.dead || u.owner !== q || (u.type !== 'hauler' && u.type !== 'truck')) continue;
            const t = u.task;
            tally(st.HAUL = st.HAUL || {}, u.type[0] + ':' + (!t ? 'idle' : t.type === 'haul' ? (t.good || '?') + '>' + ((getE(t.dst) || {}).type || '?') : t.type));
          }
        }
      };
      dgSnap = () => {
        const r = (x) => Math.round(x || 0), four = (o) => ({ ore: r(o && o.ore), crystal: r(o && o.crystal), alloy: r(o && o.alloy), chip: r(o && o.chip) });
        for (const q of [ME, RV]) {
          const P = S.players[q], cnt = {};
          for (const b of playerBuildings(q)) if (CH.includes(b.type) || b.type === 'depot' || b.type === 'terminal') cnt[b.type] = (cnt[b.type] || 0) + (b.built ? 1 : 0);
          DG[q].at[Math.round(S.time / 60)] = { cnt, have: { ...four(playerGoods(q)), fiber: r(playerGoods(q).fiber) }, made: four(P.made), used: four(P.used),
            use: JSON.parse(JSON.stringify(DG[q].use)), st: JSON.parse(JSON.stringify(DG[q].st)), civ: civOf(q), bots: botCount(q), army: armyOf(q).length };
        }
      };
    }
    while (S.winner < 0 && S.tick < cap) {
      simStep(SIM_STEP);
      if (S.tick % 5 === 0) fieldTick();
      if (S.tick % every10 === 0) {
        const fd = playerBuildings(RV).filter((b) => b.built && b.type === 'foundry');
        const k = !fd.length ? 'none' : fd.some((b) => !(b.mode === 'off' || b.paused || !b.staff || /^(Waiting|No |Idle|Bot limit)/.test(b.status || ''))) ? 'working'
          : fd[0].mode === 'off' ? 'off' : !fd[0].staff ? 'unstaffed' : (fd[0].status || '?').replace(/:.*/, '');
        fdState[k] = (fdState[k] || 0) + 1;
        for (const q of [ME, RV]) { const c = fdLook(q); fdc[q][c] = (fdc[q][c] || 0) + 1; }
        dgLook();
      }
      if (S.tick % perMin === 0 && SNAP.includes(Math.round(S.time / 60))) snaps[Math.round(S.time / 60)] = snap();
      // (every 5 minutes: who holds the Trade Post, each side's runs so far and its Terminals: the trade measure)
      if (S.tick % (perMin * 5) === 0) tradeLog.push([Math.round(S.time / 60), (S.posts || []).map((q) => (q.hold ?? -1) + 1).join(''), ...[ME, RV].map((q) => (S.players[q].trade && S.players[q].trade.sold) || 0), ...[ME, RV].map((q) => S.buildings.filter((b) => !b.dead && b.owner === q && b.type === 'terminal').map((b) => (b.built ? 'T' : 't') + (b.route ? '>' : '')).join(''))]);
      if (S.tick % perMin) continue;
      if (S.players[RV].turtle && S.time < S.players[RV].turtle.until) sovMin++;
      if (DIAG && Math.round(S.time / 60) % 10 === 0) dgSnap();
      for (const a of attacks) if (a.alive === undefined && S.time >= a.t + 180) a.alive = a.ids.filter((id) => { const u = getE(id); return u && !u.dead && u.owner === RV; }).length;
      const R = S.players[RV], goods = playerGoods(RV), fd = playerBuildings(RV).filter((b) => b.built && b.type === 'foundry'), ra = armyOf(RV);
      waste.minutes++;
      if (!fd.length) waste.noFoundry++;
      else if (fd.every((b) => b.mode === 'off' || b.paused || !b.staff || /Waiting|No /.test(b.status || ''))) waste.foundryIdle++;
      if ((goods.ammo || 0) < 1 && ra.some((u) => !botArmed(u))) waste.ammoDry++;
      waste.unarmed += ra.length ? ra.filter((u) => !botArmed(u)).length / ra.length : 0;
      waste.alloyPile += goods.alloy || 0; waste.chipPile += goods.chip || 0;
      waste.alloyMax = Math.max(waste.alloyMax, goods.alloy || 0); waste.chipMax = Math.max(waste.chipMax, goods.chip || 0);
      for (const [id, m] of megas) { const b = getE(id); if (m.done === null && b && !b.dead && b.built) m.done = mins(); if (m.fell === null && (!b || b.dead)) m.fell = mins(); }
      if (S.tick % (perMin * 5) === 0) track.push([mins(), armyOf(ME).length, ra.length, playerBuildings(ME).filter((b) => b.built).length, playerBuildings(RV).filter((b) => b.built).length]);
      // (Dec 10 2026: the rival's missiles each minute: Silos standing, Missiles in them, Missile Factories at work)
      { const rb = playerBuildings(RV).filter((b) => b.built), si = rb.filter((b) => b.type === 'silo'), mu = rb.filter((b) => b.type === 'munitions');
        if (si.length || mu.length) { waste.siloMin = (waste.siloMin || 0) + si.length; waste.misIn = (waste.misIn || 0) + si.reduce((n, b) => n + (b.stock.warhead || 0), 0);
          waste.munMin = (waste.munMin || 0) + mu.length; waste.munWork = (waste.munWork || 0) + mu.filter((b) => !b.paused && /^Working|^Making|^Build/.test(b.status || '')).length;
          for (const b of mu) { const k = b.paused ? 'paused' : (b.status || '').replace(/[0-9(). %s]+$/, ''); (waste.munSt = waste.munSt || {})[k] = (waste.munSt[k] || 0) + 1; } } }
    }
    // The rival's attacks: what each lost and did in its first three minutes.
    const atk = attacks.map((a) => {
      const w = (t) => t >= a.t && t < a.t + 180, gone = lost[ME].filter((x) => w(x.t));
      const alive = a.alive ?? a.ids.filter((id) => { const u = getE(id); return u && !u.dead && u.owner === RV; }).length; // (alive three minutes on)
      return { t: r1(a.t / 60), kind: a.kind, by: a.by, n: a.n, armies: a.armies, target: a.target, near: a.near, guns: a.guns, lostOwn: a.n - alive, killedArmy: fell[ME].filter(w).length,
        tookGuns: gone.filter((x) => x.gun || x.wall).length, tookForts: gone.filter((x) => x.fort).length, broke: gone.some((x) => x.gun || x.fort || x.home) };
    });
    const cur = pushes[pushes.length - 1];
    if (cur && cur.end === null) { cur.end = mins(); cur.result = S.winner === ME ? 'won' : 'open'; cur.rivalGunsLost = lost[RV].filter((x) => x.t >= cur.t0 && (x.gun || x.wall)).length; cur.rivalFortsLost = lost[RV].filter((x) => x.t >= cur.t0 && x.fort).length; }
    const big = atk.filter((a) => a.n >= 6);
    const lineUp = sealedBuilt.map((id) => getE(id)).filter((b) => b && !b.dead && b.built && b.owner === ME).map((b) => b.type);
    return { shape, seed, size, rough, difficulty, oppLevel: OPP_LEVEL, doctrine, rate, opp: RIVAL_OPP ? 'rival:' + RIVAL_OPP : SEALED ? 'sealed' : FORTRESS ? 'fortress' : 'turtle', upgrades: S.settings.upgrades, ups, ...(LINE ? { line: lineUp, lineAt: P0.sealAt ? r1(P0.sealAt.a) : null } : {}), winner: S.winner < 0 ? null : S.winner + 1, time: mins(), how: S.endHow || null, md: (S.log || []).filter((e) => /^md/.test(e.k)).map((e) => [Math.round(e.t / 6) / 10, e.k, e.p, e.q ?? null]),
      rival: { attacks: atk.length, big: big.length, broke: atk.filter((a) => a.broke).length, maxN: Math.max(0, ...atk.map((a) => a.n)),
        lost: atk.reduce((n, a) => n + a.lostOwn, 0), killedArmy: fell[ME].length, lostArmy: fell[RV].length, tookGuns: lost[ME].filter((x) => x.gun || x.wall).length, tookForts: lost[ME].filter((x) => x.fort).length, tookHome: lost[ME].filter((x) => x.home).length,
        firstBreak: (atk.find((a) => a.broke) || {}).t ?? null, took: lost[ME].length, missiles: fired[RV] },
      turtler: { short: P0.benchShort || 0, pushes: pushes.map(({ ids, rally, t0, ...p }) => p), lostArmy: fell[ME].length, gunsAtEnd: Object.values(gunsNear(ME, getE(P0.lander)?.x ?? 0, getE(P0.lander)?.y ?? 0, 30)).reduce((a, b) => a + b, 0) },
      waste: { ...waste, foundry: fdState, unarmed: r1(waste.unarmed / Math.max(1, waste.minutes)), alloyPile: Math.round(waste.alloyPile / Math.max(1, waste.minutes)), chipPile: Math.round(waste.chipPile / Math.max(1, waste.minutes)),
        megas: [...megas.values()], railSites, downs: downs.length, downsBuilt: downs.filter((d) => d.built).length, downAlloy: downs.reduce((n, d) => n + d.alloy, 0), downChip: downs.reduce((n, d) => n + d.chip, 0),
        downTypes: downs.reduce((o, d) => (o[d.type] = (o[d.type] || 0) + 1, o), {}) },
      // (trade: runs made by the turtler and the rival, and, with one Trade Post to hold (Dec 11 2026), how often each took it and who held it at the end)
      trade: { log: tradeLog, runs: [ME, RV].map((q) => (S.players[q].trade && S.players[q].trade.sold) || 0), took: [ME, RV].map((q) => S.players[q].stats.posts || 0), hold: (S.posts || []).map((q) => (q.hold ?? -1) + 1) },
      // (the Tunneler's tunnels, Dec 12 2026: each colony's, when it began, how long, whether it broke through, what for)
      tunnels: (S.tunnels || []).map((T) => ({ o: T.o, n: T.p.length, op: T.op, cv: T.cv ? 1 : 0, rd: T.rd, kind: T.sup ? 'sup' : T.raid ? 'raid' : '' })), tunnelers: (S.players[RV].madeBots && S.players[RV].madeBots.tunneler) || 0,
      // (Dec 17 2026, Sovereign: how long it saw a turtle, its Mortar Pits at the end and those aimed at the turtle's buildings, its Outposts)
      sov: { turtleMin: sovMin, pits: playerBuildings(RV).filter((b) => b.built && b.type === 'mortar').length, aimed: playerBuildings(RV).filter((b) => b.built && b.sovAim).length, outposts: playerBuildings(RV).filter((b) => b.built && b.type === 'outpost').length },
      field: { stations: FD.st, most: FD.stMax, twoAt: FD.twoAt, twoMin: r1(FD.two / 3), nearFront: FD.nearN ? r1(FD.near / FD.nearN) : null, outFront: FD.two ? r1(FD.out / FD.two) : null, barracks: FD.bars || 0, barMost: FD.barMax, barFront: FD.barN ? r1(FD.bar / FD.barN) : null, outHeld: FD.heldN ? r1(FD.held / FD.heldN) : null, barHeld: FD.barHeldN ? r1(FD.barHeld / FD.barHeldN) : null, beside: FD.besideN ? r1(FD.beside / FD.besideN) : null, moved: FD.moved, called: FD.called, mends: FD.mends, mendedHp: Math.round(FD.hp) },
      track, snaps, end: snap(), ...(DIAG ? (dgSnap(), { diag: { turtler: DG[ME].at, rival: DG[RV].at } }) : {}), lances, attacks: atk, ...(why ? { deaths } : {}) };
  };
`)(() => {});
console.log(JSON.stringify({ ref: ref || 'working tree', ...game({ shape, seed, size, rough, minutes, difficulty, doctrine, rate: process.env.TURTLER_RATE || 'level' }) }));

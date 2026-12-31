'use strict';
/*
 * Terrafall — rival AI. It plays by the same rules as the player: it places construction sites
 * from a build plan, picks good spots, balances worker/warbot production and attacks once it
 * has gathered enough warbots near a target.
 */

/** [good, pause at, resume below]: producers the AI rests when it has plenty. */
const AI_CAPS = { fab: ['chip', 8, 3], armory: ['ammo', 18, 6], refinery: ['fuel', 30, 10] };
const AI_FUEL_TANK_PUMPS = 1; // Oil Pumps at work (and a Refinery built) before the rival puts up a Fuel Tank by them
// The Hollow: what each tile further from home takes off an Oil Pump spot's score (0.3 elsewhere). The richer seeps out
// toward the middle won at 0.3: a pump 18 tiles out among the nests, unstaffed and dry for minutes, while a seep 6
// tiles from home went unused.
const AI_HOLLOW_PUMP_FAR = 0.8;
/** Why colony p's own ground (its Command Base's tile) won't take a `type` ('' if it will): worldBan, and in Hollowgate what the caves' roof rules out for a colony that starts inside. */
function aiBan(p, type) { const L = getE(S.players[p].lander); return worldBan(type, L ? tIdx(L.x, L.y) : undefined); }
/** Is colony p one that has no crops to grow (nothing grows in the Hollow, or in the caves of Hollowgate when it starts inside)? */
function aiNoCrops(p) { const L = getE(S.players[p].lander); return hollowOn() || !!(L && caveTile(tIdx(L.x, L.y))); }
const AI_OIL_CRUDE = 5; // Crude in storage that wants a Refinery even with no Oil Pump at work (the Hollow: see oilFirst in aiThink)
/**
 * [building type, how many the AI wants]. Entries are tried in order. (No Missile Factory or Silo here: those
 * come only through aiMissilePlan, which waits for an economy and an army and saves up for them. As ordinary
 * entries they went up as soon as the goods happened to be there, a Hard rival's four minutes in.)
 */
const AI_PLAN = [
  ['charger', 1], ['harvester', 1], ['quarry', 1], ['kiln', 1], ['harvester', 2], ['mine', 1], ['tap', 1], ['smelter', 1],
  ['fab', 1], ['foundry', 1], ['outpost', 1], ['armory', 1], ['farm', 1], ['quarry', 2], ['grower', 1], ['mine', 2],
  ['smelter', 2], ['kiln', 2],
  ['turret', 1], ['repair', 1], ['outpost', 2], ['tap', 2], ['pump', 1], ['refinery', 1], ['harvester', 3], ['outpost', 3], ['generator', 1],
  ['depot', 1], ['charger', 2], ['farm', 2], ['mine', 3], ['outpost', 4], ['turret', 2], ['bunker', 1],
  ['grower', 2], ['fab', 2], ['outpost', 5], ['mortar', 1], ['disruptor', 1], ['armory', 2], ['quarry', 3], ['outpost', 6], ['bunker', 2], ['charger', 3], ['pump', 2],
  ['tap', 3], ['farm', 3], ['generator', 2], ['outpost', 8], ['turret', 3], ['mortar', 2], ['bunker', 3],
];

/** The build plan's opening, up to the first Bot Foundry: what a colony with one site at a time builds first (see aiThink). */
const AI_OPENING = AI_PLAN.slice(0, AI_PLAN.findIndex(([t]) => t === 'foundry') + 1), AI_EASY_OPENING = 360;
/** A Medium, Normal or Hard rival's opening: the same buildings with the Bot Foundry straight after the first Fuel Station. */
const AI_OPEN_FIRST = [AI_OPENING[0], ['foundry', 1]].concat(AI_OPENING.slice(1, -1));
/** ...and how many Workers its buildings take between them. */
const AI_OPEN_STAFF = Object.entries(Object.fromEntries(AI_OPEN_FIRST)).reduce((n, [t, k]) => n + (BDEFS[t].staff && !BDEFS[t].crew ? k : 0), 0);

/** The buildings that make new bots between them (and what they run on), and the ones a colony down to a handful of
 * workers keeps running come what may (see the triage in aiThink). */
const AI_CHAIN = ['harvester', 'quarry', 'kiln', 'mine', 'tap', 'smelter', 'fab', 'foundry'];
const AI_CORE = ['mine', 'smelter', 'fab', 'foundry'];
/**
 * Fewer workers than AI_FEW is an emergency (triage); it's over once there are as many as its buildings want and two
 * to spare, AI_ENOUGH at least and AI_PLENTY at most. (The chain alone takes eight and two are kept free to build: out
 * of triage at eight, with thirty buildings, the workers sat in the Smelter, the Chip Fab and the Quarries, two kept
 * free, while no Harvester had one, and the colony stood still for want of Fiber.)
 */
const AI_FEW = 8, AI_ENOUGH = 10, AI_PLENTY = 16;
/** Room kept under the bot limit for the army it wants (a share of the limit at most), and for workers past that. */
const AI_ARMY_ROOM = 0.4, AI_WORKER_ROOM = 6;
/** The sharper Warlord's civilians (aiSharp): at most this share of the bot limit. */
const AI_CIV_SHARE = 0.5;
/**
 * More hands for a Warlord (Dec 23 2026): a Hauler for each `haul` of a building (0.35 below it), `most` at most, and
 * `free` more Workers than its buildings take before its Bot Foundry turns to warbots: four to six of them pave the long
 * roads to its Outposts from minute 2 to 7. Over 8 openings against the same rival without: 7% more Alloy and 4 more
 * robots by minute 12, more of them warbots. (At its limit of civilians, aiCivCap, `work` of its buildings' places come
 * first: at 19 Haulers and 20 Workers for 48 buildings on Standard seed 5 its Chip Fabs stood empty two thirds of the time.)
 */
const AI_MOREHANDS = { haul: 0.42, most: 19, free: 2, work: 0.9 };
/** How many civilians p (aiSharp) keeps at most: AI_CIV_SHARE of its limit, or at Sovereign SOVEREIGN.civ (fewer from its third number of seconds), the rest of its bigger limit left to the army. */
function aiCivCap(p, cap = botCap(p)) {
  if (!S.players[p] || !S.players[p].boon) return Math.floor((cap - botCapMore()) * AI_CIV_SHARE); // (Ithaca I's higher limit is all army)
  const [a, b, at] = SOVEREIGN.civ;
  return S.time >= at ? b : a;
}
/**
 * Scrapping extras (see aiScrap): robots it has more of than it uses go to its Bot Foundry to be recycled, at most
 * `batch` on their way at once, and only ones with nothing to do (none carrying goods, running a building or building).
 * More than it uses: Workers past the ones its buildings call for and `workers` more, Haulers past the ones it wants and
 * `haulers` more (`minHaulers` at least), Tankers past the ones it wants and one more, Freight Trucks and Road Trains
 * past the ones it wants, Agribots and Pavers past the ones its buildings (sites too) take and one more; and of the
 * vehicles and crews only ones idle for a while, or with nothing to do now while it has `far` or more past those. It
 * scraps them:
 * - too many: with less room under the bot limit than the army it wants (vehicles and crews idle `idle` seconds);
 * - in a crisis: no Alloy or no Chips for `crisis` seconds (P.dry) with next to none being made, the ones that give back
 *   what it lacks (only vehicles give Chips back; vehicles and crews idle `crisisIdle` seconds; in triage no Workers);
 * - when it makes economic sense (not Easy): its Bot Foundry waits for parts that a vehicle, crew or Hauler idle for
 *   `eco` seconds gives back, one at a time, at most one every `ecoGap` seconds.
 * A kind scrapped isn't ordered again for `hold` seconds (P.scrapT), nor Haulers in place of scrapped Freight Trucks.
 */
const AI_SCRAP = { workers: 4, haulers: 2, minHaulers: 4, far: 3, batch: 4, idle: 120, crisis: 90, crisisIdle: 60, eco: 300, ecoGap: 60, hold: 300 };
/** The robots it may scrap, vehicles first (they give Chips back too); never the army, planes, ships, trains or Crawlers. */
const AI_SCRAP_KINDS = ['roadtrain', 'truck', 'tanker', 'agribot', 'paver', 'worker', 'hauler'];
const AI_SCRAPPABLE = Object.fromEntries(AI_SCRAP_KINDS.map((k) => [k, true])); // (a quick lookup)
/**
 * Crystal: every robot takes a Chip, and every Chip a Crystal. It counts as running short once what's left (in stock and
 * in the ground on its land) would last under AI_CRYSTAL_MINS minutes at the rate it's used (AI_CRYSTAL_BURN a minute at
 * least, once there's a Foundry); a colony short of it docks its Trade Terminal (AI_TRADE_AT) before anything else, and
 * one whose Crystal runs low puts up Crystal Taps first, up to AI_CRYSTAL_TAPS. Short of it, its Outposts head for Crystal
 * no-one holds within AI_CRYSTAL_REACH tiles of its forts. Its Smelters rest while its Crystal runs low with
 * AI_ALLOY_PILE Alloy in stock (until it's down to half that). A trade route that has made no run for AI_TRADE_STALL
 * seconds is dropped for another. Every rival docks a Trade Terminal from AI_TRADE_AT seconds (an Architect a minute
 * sooner), so its route runs from about ten minutes in.
 */
const AI_CRYSTAL_MINS = 10, AI_CRYSTAL_BURN = 4, AI_CRYSTAL_TAPS = 4, AI_CRYSTAL_REACH = 20;
/**
 * Ore running dry (P.oreLow), from AI_ORE_AT (15 minutes; the opening and the early war go as they did, the doctrines'
 * balance with them): a Bot Foundry stands, under 4 Ore in stock, and no Mine of its own works AI_ORE_FIELD
 * deposits or more (one on the last node or two of a field counts as dry). Then a Mine on fresh Ore goes first, past
 * the usual limit on sites and with no spare worker (as for a colony with none at work, `starved`), on a lone deposit
 * too; with none to be had on its land, Ore counts as short (P.short) and its Outposts head for the Ore no-one holds,
 * out of enemy guns' reach, on the same ground and within AI_ORE_REACH tiles of the spot (a chain of them if need be).
 * Its Trade Terminal buys Ore, or else Alloy, first then (aiTrade). A megastructure's site no longer takes one of its
 * usual sites (megaSites in aiThink). (Standard Large for four, seed 2: the last two colonies sat at 0 Ore from 40 minutes on with
 * fresh fields in their own land and more out on open ground, and the game ran past an hour.)
 */
const AI_ORE_FIELD = 3, AI_ORE_REACH = 30, AI_ORE_AT = 900;
/** A chain too thin for what it makes, from `at` s (see aiThink; Commander and Warlord: another Cement Works with `stone` Stone piled up and no Cement, `kilns` at most): `mines` Mines at work a Smelter (`minesMax` at most), another Smelter with `ore` Ore piled up (`smelters` at most), another Chip Fab with `crystal` Crystal piled up and every Fab busy (`fabs` at most), another Harvester with under `fiber` Fiber and fewer than `harvesters` cutting. */
const AI_THIN = { at: 360, mines: 2, minesMax: 4, ore: 16, smelters: 3, crystal: 16, fabs: 3, fiber: 8, harvesters: 2, stone: 12, kilns: 3, easy: 1800 };
const AI_CAVE_OUT_ORE = 16; // Hollowgate: Ore or Crystal tiles a colony on the surface holds before it stops counting them short (see aiThink)
const AI_CAVE_REACH = 110; // Hollowgate: how far off (tiles) a deposit it lacks still pulls a colony's Outposts toward it (see aiSearchSpot)
const AI_ALLOY_PILE = 40, AI_TRADE_STALL = 300, AI_TRADE_AT = 480;
/**
 * Fuel with no source: low (P.fuelLow) for AI_FUEL_DRY s with no Bio Farm that has soil and no Refinery with oil
 * (aiFuelSource), it's dry (P.fuelDry): its Trade Terminal's route brings Fuel (dear on the market board), and dry for
 * AI_FUEL_TRADE s it docks its Terminal before anything else.
 */
const AI_FUEL_DRY = 60, AI_FUEL_TRADE = 180;
/**
 * Fuel sized to its robots (aiThink, Pioneer and up): a robot burns about `perBot` Fuel a minute. From `from` s, with a
 * Fuel Station dry and under `stock` Fuel a robot in store (6 at least) while it makes less than they burn (or than
 * `perBot` each), for `short` s,
 * it's short (P.fuelShortAt, P.fuelShort) until it has twice that in store or makes a quarter more than they need: it
 * adds a Fuel maker (an Oil Pump for a Refinery that has none, a Bio Farm for every `farmBots` robots and one more, a
 * Refinery for its pumps, up to `pumps` Oil Pumps), keeps its Bio Farms when Cement runs short, puts on a Tanker more
 * (one for every 3 buildings that make or burn Fuel, not 5), and its Trade Terminal buys Fuel; short for `trade` s,
 * it docks a Terminal first. (Long haul seed 11, Warlord, squeezed: from 40 minutes every Fuel Station stood dry, 15 to
 * 35 of its 50 robots flat, its four Bio Farms on 5 to 10 tiles of soil making 4.5 Fuel a minute against 6 to 7, a
 * Refinery and Fuel Tank with no Oil Pump though two seeps lay in its land, one Tanker left and its Terminal trading
 * Fiber for Chips: it bought Fuel only with no Fuel source at all.)
 * Short, its Fuel Stations charge its Fuel makers' crews first (crewFirst in js/sim.js). Short for `lean` s more with no
 * Fuel maker going up, it's lean on Fuel (P.fuelLeanAt) until Fuel has been back in store (twice the mark above, its
 * Fuel Stations' counted) for `leanOff` s: Workers for the buildings that have one or want one now and `leanFree` more
 * (and one a site, up to `leanSites`), Haulers `leanHaul` of the ones it wants (4 at least); no more made, and the rest,
 * idle `leanIdle` s, recycled at its Bot Foundry (aiScrap). Its warbots charge in their garrisons and lose nothing. (In
 * that war, from 35 minutes: every Fuel maker's crew flat, a robot in two flat; lean, it recycled 10 to 15 Workers and
 * 6 Haulers and they charged again.)
 */
const AI_FUEL = { from: 900, perBot: 0.13, stock: 0.25, short: 60, trade: 120, farmBots: 10, pumps: 3, lean: 120, leanOff: 180, leanFree: 2, leanSites: 2, leanHaul: 0.5, leanIdle: 20 };
/**
 * Fuel Stations by the robots that charge at them (Dec 23 2026; aiSharp): one for every `per` of its Workers, Haulers
 * and the like, `most` at most, where its buildings have none within `near` tiles. A Worker or Hauler drives itself flat
 * in about two and a half minutes and at half speed from there. On the Warlord bench most rivals had one Fuel Station
 * for 45 to 55 of them at minute 15, and still at 34 (16 Workers on their way to the one, up to 9 of 27 flat), its four
 * Fuel gone as soon as it came: charging took 10 to 17% of its Haulers' time. With batteries that never ran down, one
 * stalled Warlord made twice the Alloy with the same robots. (From `from` s on: before that none ran flat, and three
 * stations at minute 4 cost it a tenth of its Alloy by minute 10.)
 */
const AI_CHARGE = { from: 600, per: 14, most: 5, near: 9 };
/** Workers before the army's specialists while fewer than this share of the places in its buildings are filled (aiSharp; see the Foundry in aiThink). */
const AI_HANDS = 0.75;
/**
 * Fuel before it runs out (Dec 23 2026; aiSharp): from `from` s on, making less Fuel than its robots burn, with what is
 * in store and at its Fuel Stations gone within `mins` minutes at that rate (P.fuelAhead, until it would last `off`), it
 * puts up another Fuel maker now, one at a time: a Refinery for Crude in store, a Bio Farm, or an Oil Pump. Under
 * `rush` minutes it takes a site past the usual limit. (In 14 of 16 bench games it made 3 to 5 Fuel a minute from minute
 * 9 to 15 and burned 4.5 to 6: one Bio Farm, no Refinery, up to 57 Crude lying idle with its one Pump run dry, and over
 * 10 in store no second maker was planned. Then every station stood dry, and lean on Fuel, AI_FUEL, it recycled 15 to 20
 * of its 30 Workers in five minutes.)
 */
const AI_FUEL_AHEAD = { from: 480, mins: 10, off: 20, rush: 5, crude: 5 };
/** Fiber deadlocked this long (no Harvester cutting, too little Fiber for a new one): an idle Harvester is taken down for its Fiber (see aiThink). */
const AI_FIBER_DRY = 90;
/**
 * Bio Farms go by the patch: a farm works about AI_FARM_TILES fertile tiles (its Agribot keeps up with no more), so
 * each farm of ours claims its nearest AI_FARM_TILES in reach, and a new one counts only the tiles none has claimed;
 * a site with fewer than AI_FARM_MIN of them isn't worth a farm (see aiFarmClaims).
 */
const AI_FARM_TILES = 5, AI_FARM_MIN = 3;

/** Rival p's doctrine (PERSONALITIES; the code says personality and style). */
// (With the Murmur Active, AI_ACTIVE_STYLE over the doctrine: the Warden's army grows as fast as the Salvager's there,
// the parity pass of Nov 2026, when it won 3 of 16 on Active against 7 on Quiet.)
// (Warlord, AI_SHARP_STYLE over the doctrine, not Sovereign: with its faster start the rush left at minute 2 and won by 5; Dec 30 2026: on 20 bench games the five played almost alike there,
// every march's threshold at its least and every army as big as the parts allow, whatever the numbers in PERSONALITIES.)
// The Herald's rush (aiRush): `workers` and `haulers` and then every part to warbots until `to`; no march, raid or side job
// until it has `army` of them or it is `by`; then a storm of the enemy Command Base with everyone, and the next one sooner.
const AI_RUSH_WALK = 104; // (tiles between the two Command Bases, P.rushWalk: over 48 games it won 18 of 21 before minute 15 up to here, 10 of 27 beyond, and lost its later games)
const AI_SHARP_STYLE = { rusher: { waveFrom: 120, marchGap: 75, rush: { mend: 900, workers: 12, haulers: 4, to: 420, army: 24, by: 330 } } }, AI_SHARP_CACHE = {};
const AI_ACTIVE_STYLE = { turtle: { army: 1.15 } }, AI_ACTIVE_CACHE = {};
function aiStyle(p) {
  const k = S.players[p].style;
  let st = PERSONALITIES[k] || PERSONALITIES.balanced;
  if (AI_SHARP_STYLE[k] && S.players[p].rushWalk <= AI_RUSH_WALK && aiSharp(p)) st = AI_SHARP_CACHE[k] || (AI_SHARP_CACHE[k] = Object.assign({}, st, AI_SHARP_STYLE[k]));
  if (!AI_ACTIVE_STYLE[k] || murmurLevel() !== 'active') return st;
  return AI_ACTIVE_CACHE[k] || (AI_ACTIVE_CACHE[k] = Object.assign({}, st, AI_ACTIVE_STYLE[k]));
}
/** The walk from p's Command Base to its enemy's, in tiles (1e6: none, or no rush there: more colonies than two, Uplinks, a mission). */
function aiRushWalk(p) {
  const P = S.players[p];
  const L = getE(P.lander), Q = S.players[rivalOf(p)], E = Q && getE(Q.lander);
  if (!L || !E || nColonies() !== 2 || S.victory === 'uplinks' || S.mission) return 1e6;
  const D = new Int32Array(S.W * S.H).fill(-1), z = homeZone(p), q = [];
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) if (inMap(L.x + di, L.y + dj)) { const t = tIdx(L.x + di, L.y + dj); if (walkable(t) && S.zone[t] === z) { D[t] = Math.max(Math.abs(di), Math.abs(dj)); q.push(t); } }
  q.sort((a, b) => D[a] - D[b] || a - b);
  // (steps to the side and at a slant, counted 2 and 3: near enough to their length, and whole numbers)
  let far = 1e6;
  const B = [];
  for (const t of q) { D[t] *= 2; (B[D[t]] || (B[D[t]] = [])).push(t); }
  for (let d = 0; d < B.length && far === 1e6; d++) for (const t of B[d] || []) {
    if (D[t] !== d) continue;
    const i = t % S.W, j = (t / S.W) | 0;
    if (Math.abs(i - E.x) <= 2 && Math.abs(j - E.y) <= 2) { far = Math.round(d / 2); break; }
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if ((!di && !dj) || !inMap(i + di, j + dj)) continue;
      const u = tIdx(i + di, j + dj), n = d + (di && dj ? 3 : 2);
      if (!walkable(u) || (D[u] >= 0 && D[u] <= n)) continue;
      D[u] = n; (B[n] || (B[n] = [])).push(u);
    }
  }
  return far;
}
/** The rush p's doctrine opens with (AI_SHARP_STYLE, with P.rushWalk at AI_RUSH_WALK or less), or null. */
function aiRush(p) {
  const R = aiStyle(p).rush;
  if (!R || S.time >= R.to) return null;
  const Q = S.players[rivalOf(p)], eb = Q && getE(Q.lander);
  return eb && !eb.dead && eb.owner === Q.id && spotLinked(eb, homeZone(p)) ? R : null;
}
/** Has p's rush left the enemy with next to no army (its next wave goes at once)? */
function aiRout(p, army, foe) { return S.time < 900 && S.players[p].lastMarch > 0 && army >= foe * 3 + 3; }
/**
 * A rush coming at p (Warlord and up, two colonies): before AI_ALARM.to s the enemy has `foe` fighting robots or more and
 * `lead` more than p. Then its Bot Foundry makes warbots only (aiThink), once it has `workers` Workers (and a Hauler when under
 * `haulers`), till it is within `near` of the enemy's. Off under fog of war: it couldn't have counted them.
 */
const AI_ALARM = { to: 480, foe: 12, lead: 6, near: 2, workers: 10, haulers: 3 };
function aiAlarm(p) {
  const P = S.players[p], A = AI_ALARM;
  if (S.time >= A.to || !aiSharp(p) || S.mission || S.mode === 'colony' || fogOn() || nColonies() !== 2) { P.alarm = 0; return false; }
  const foe = aiArmyOf(rivalOf(p)), lead = foe - aiArmyOf(p);
  P.alarm = foe >= A.foe && lead >= (P.alarm ? A.near : A.lead) ? 1 : 0; // (once on, till its army is nearly as big)
  return !!P.alarm;
}
/** Is p still gathering for its rush's storm? */
function aiRushWait(p) { const R = aiRush(p); return !!R && S.time < R.by && aiArmyOf(p) < R.army; }
/** Player q's army: its warbots, Bulwarks and Torches (none for no player). */
/** The whole army in a count of robots by kind (warbots and every specialist). */
function aiArmyKinds(kinds) { let n = 0; for (const k in kinds) if (BOTS[k] && BOTS[k].army) n += kinds[k]; return n; }

/**
 * How many of the three answers to a Bulwark blob (Skirmishers, Arc Casters, Railgunners) rival p wants with `wb`
 * warbots and `army` in all, and how many Bulwarks at most (bulwarkMax). Its doctrine's own mix first (AI_ANSWERS:
 * for each, one for every `per` warbots, `max` at most): the Salvager runs Skirmishers, the Warden Railgunners, the
 * Herald masses warbots, the Architect and the Steward a mix. Then what the rival fields: Bulwarks or a big army call
 * for Arc Casters and Railgunners, the rival's Railgunners and Arc Casters for Skirmishers, its Skirmishers for warbots
 * (no more of them). The answers are half the army at most.
 */
const AI_ANSWERS = {
  balanced: { skirmisher: [6, 2], arccaster: [8, 1], railgunner: [8, 1] },
  turtle: { skirmisher: [12, 1], arccaster: [8, 1], railgunner: [6, 2] },
  raider: { skirmisher: [2, 7], arccaster: [12, 1], railgunner: [0, 0] },
  rusher: { skirmisher: [8, 2], arccaster: [12, 1], railgunner: [0, 0] },
  tycoon: { skirmisher: [6, 2], arccaster: [5, 2], railgunner: [5, 2] },
};
function aiAnswers(p, wb, army) {
  const mix = AI_ANSWERS[S.players[p].style] || AI_ANSWERS.balanced, want = {};
  for (const k in mix) want[k] = mix[k][0] ? Math.min(mix[k][1], Math.floor(wb / mix[k][0])) : 0;
  const foe = rivalOf(p), them = {};
  for (const u of S.bots) if (!u.dead && u.owner === foe && isArmy(u)) them[u.type] = (them[u.type] || 0) + 1;
  const theirArmy = aiArmyKinds(them);
  if ((them.bulwark || 0) >= 2 || theirArmy >= 18) {
    want.arccaster += Math.min(3, Math.ceil(((them.bulwark || 0) + theirArmy / 8) / 2));
    want.railgunner += Math.min(2, them.bulwark || 0);
  }
  if (them.earthshaker) want.railgunner += 4;
  if (them.juggernaut) want.railgunner += 3 * them.juggernaut; // (what hurts one most)
  if ((them.railgunner || 0) + (them.arccaster || 0) >= 2) want.skirmisher += Math.min(4, (them.railgunner || 0) + (them.arccaster || 0));
  if ((them.skirmisher || 0) >= 4) want.skirmisher = Math.min(want.skirmisher, 1);
  let room = Math.floor(army / 2);
  for (const k of ['arccaster', 'railgunner', 'skirmisher']) { want[k] = Math.max(0, Math.min(want[k], room)); room -= want[k]; }
  want.bulwarkMax = them.skirmisher >= 4 ? 1 : 3; // (Skirmishers about: a Bulwark only leads them to it)
  return want;
}

/**
 * Is player q fielding a blob: at least AI_BLOB.bulwarks Bulwarks and AI_BLOB.army robots in its army? (A rival that sees
 * one builds Mortar Pits toward it, and Arc Casters and Railgunners: aiAnswers.)
 */
const AI_BLOB = { bulwarks: 2, army: 12, mortars: 4, wait: 360, big: 18, near: 6, reach: 30 };
function aiBlob(q) {
  if (q === undefined || q < 0 || !S.players[q]) return false;
  let b = 0, n = 0;
  for (const u of S.bots) if (!u.dead && u.owner === q && isArmy(u)) { n++; if (BOTS[u.type].shield) b++; }
  return b >= AI_BLOB.bulwarks && n >= AI_BLOB.army;
}

/**
 * The foe whose blob (aiBlob, or a big army of AI_BLOB.big with no Bulwarks) rival p answers with Mortar Pits: its rival
 * (rivalOf), or with aiGuardHome (Dec 14 2026, the owner's three-way games, where the third colony's slug walked into a
 * base whose owner only watched its rival) any foe with AI_BLOB.near of its army within AI_BLOB.reach tiles of p's
 * Command Base, the most there first. { q, x, y }: the foe and where to aim (its army's middle near p, else its
 * Command Base), or null.
 */
function aiBlobFoe(p, lander) {
  const R = rivalOf(p);
  if (!aiGuardHome(p)) return aiBlob(R) ? { q: R } : null;
  let best = null, bn = 0;
  for (const Q of S.players) {
    const q = Q.id;
    if (q === p || Q.absent || Q.out || isWild(q) || !foes(q, p)) continue;
    let n = 0, b = 0, m = 0, sx = 0, sy = 0;
    for (const u of S.bots) {
      if (u.dead || u.owner !== q || !isArmy(u)) continue;
      n++; if (BOTS[u.type].shield) b++;
      if (lander && !u.inside && dist2(u.x, u.y, lander.x, lander.y) <= AI_BLOB.reach * AI_BLOB.reach && u.kh !== 1) { m++; sx += u.x; sy += u.y; }
    }
    if (n < AI_BLOB.army || (b < AI_BLOB.bulwarks && n < AI_BLOB.big)) continue;
    if (q !== R && m < AI_BLOB.near) continue;
    const k = m * 100 + (q === R ? 50 : 0) + n;
    if (k > bn) { bn = k; best = m >= AI_BLOB.near ? { q, x: Math.round(sx / m), y: Math.round(sy / m) } : { q }; }
  }
  return best;
}

/**
 * The rival's guard at home (Dec 14 2026, the owner's three-way games against computers: one colony's slug of warbots
 * walked into another's base and took it in moments). Hard and up: a blob from any foe near its land is answered
 * (aiBlobFoe), its army comes home when a big force makes for its base (aiHomeFirst), and Mortar Pits and Bunkers ring
 * its Command Base early (AI_RING). A function of the player so that the Warlord bench can keep it off for its turtler.
 */
function aiGuardHome(p) { return S.mode !== 'colony' && diffAtLeast('hard') && !!S.players[p] && !!S.players[p].ai; }

/**
 * Home first (aiGuardHome): the most armed army robots of one foe within AI_HOMEFIRST.r tiles of p's Command Base, at
 * least AI_HOMEFIRST.n and more than p's own armed army at home (within AI_HOMEFIRST.home tiles, and inside it), call
 * p's march or storm home, unless it is about to take the foe's Command Base (that base's capture clock theirs and over
 * half run), hold off new marches for AI_HOMEFIRST.hold s (P.homeFirst),
 * and send warbots from every garrison, the rear's too, to a flag beside the base (P.homeRally): enough for that
 * foe's count and AI_HOMEFIRST.more, less those at home and on their way. Once nothing has called it for `hold` s the
 * flag is called back. (A storm went on across the map, and its Outposts kept their warbots, while a blob twice the
 * home guard walked in behind it and took the base.) On Ithaca I, where a Ferry's six land anywhere, from `land` of them
 * on: its army is out at the masts, and six walked in and took a base in the tenth minute.
 */
const AI_HOMEFIRST = { r: 24, n: 8, home: 12, hold: 45, more: 2, land: 3 };
function aiHomeFirst(p, lander) {
  const P = S.players[p], H = AI_HOMEFIRST, cx = lander.x + 0.5, cy = lander.y + 0.5;
  if (P.homeRally && (!(P.homeFirst > S.time) || !rallyById(P.homeRally))) { if (rallyById(P.homeRally)) recallRally(P.homeRally); P.homeRally = 0; }
  const per = {};
  let mine = 0;
  for (const u of S.bots) {
    if (u.dead || !isArmy(u) || !botArmed(u)) continue;
    if (u.owner === p) { if (u.inside === lander.id || (!u.inside && dist2(u.x, u.y, cx, cy) <= H.home * H.home)) mine++; continue; }
    if (u.inside || u.owner < 0 || isWild(u.owner) || !foes(u.owner, p) || dist2(u.x, u.y, cx, cy) > H.r * H.r || u.kh === 1) continue;
    per[u.owner] = (per[u.owner] || 0) + 1;
  }
  const top = Math.max(0, ...Object.values(per));
  if (top < (S.region ? H.land : H.n) || top <= mine) return;
  P.homeFirst = S.time + H.hold;
  const T = P.stormOn, eb = T && getE(T.base);
  const closing = !!(eb && eb.sg && eb.sgBy === p && eb.sgT >= siegeSecs(eb) * 0.5);
  if (T && !closing) { const r = rallyById(T.id); if (r) recallRally(r.id); if (P.march === T.id) P.march = 0; P.stormOn = null; }
  const m = P.march && rallyById(P.march);
  if (m && !closing && dist2(m.x, m.y, cx, cy) > H.r * H.r) { recallRally(m.id); P.march = 0; }
  let coming = 0;
  if (P.homeRally) for (const u of rallyMembers(P.homeRally)) if (botArmed(u) && dist2(u.x, u.y, cx, cy) > H.home * H.home) coming++;
  const want = top + H.more - mine - coming;
  if (want <= 0) return;
  let spot = null;
  for (const [di, dj] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, 2], [2, -2], [-2, -2], [3, 0], [-3, 0], [0, 3], [0, -3]]) {
    const i = lander.x + di, j = lander.y + dj;
    if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === S.zone[tIdx(lander.x, lander.y)]) { spot = { i, j }; break; }
  }
  if (!spot) return;
  const r0 = P.homeRally && rallyById(P.homeRally);
  const { sent, rally } = sendToRally(p, r0 ? Math.floor(r0.x) : spot.i, r0 ? Math.floor(r0.y) : spot.j, want, true, true);
  if (sent && rally) P.homeRally = rally.id;
}

/**
 * The muster (Warlord and up, land maps): a foe's band on its way is answered while it is still on its way. The band: a
 * foe's armed army robots out in the open that are nearer this Command Base than AI_MUSTER.way of the way between the
 * two bases (past `half` way while on their own land); `n` of them, and `share` of that foe's army, start it (P.muster),
 * and it goes on till fewer than `keep` were there for `gone` s. While it lasts, aiHomeFirst and aiSally rest, and:
 *  - The army comes to one flag beside the base (P.homeRally), nearest first: from the garrisons, the road to them,
 *    old flags and squads, up to `more` times the band and `plus`, less the loaded guns by the base, and never fewer
 *    than the band and `least`. A raid is called home when those are too few for that, a march only when the band alone
 *    outweighs them and it isn't in its fight yet, and no new march sets off till enough stand there.
 *  - They fight together: the flag goes out to what has come within `hit` tiles when those gathered, with the guns that
 *    reach there, beat all of it that is near, and comes back beside the base when they fall under `stay` of that. So too
 *    at a band among its Mines, factories and stores farther out (aiSally's work, which rests).
 * A band further out than `close` of the way counts only while it comes on: `still` s without getting `gain` tiles
 * nearer (the `n`th nearest of it: P.bands) and the muster is over till it does. (A person's army that holds a flag on
 * his own land at half way kept the muster on, and the marches at home, for ever.) One nearer, but not within `hit`: `sit` s.
 * Before, the army was called at 24 tiles from the base, 10 to 40 s before the storm went in, while new robots still
 * walked out to the Outposts one by one into it: in 13 lost games 0 to 8 robots stood at home then, of up to 28 alive.
 */
const AI_MUSTER = { half: 0.5, way: 0.62, n: 8, share: 0.25, keep: 6, gone: 20, hold: 10, more: 1.25, plus: 3, least: 2, hit: 19, by: 9, edge: 1.15, stay: 0.7, rad: 8,
  fit: 0.5, bat: 20, close: 0.4, still: 60, sit: 150, gain: 4 };
/** What army robot u counts for in a fight between two bands: a Bulwark two warbots, a Railgunner 1.3 (as aiSally weighs them). */
function aiFightWorth(u) { return BOTS[u.type].shield ? 2 : BOTS[u.type].railgun ? 1.3 : 1; }
/** Has guard e of its own (aiGuards) something to fire? */
function aiLoaded(e) { return gunReach(e.b) > 0 || (!!BDEFS[e.b.type].disrupt && aiDefReach(e.b) > 0 && (e.b.pulses || 0) + (e.b.stock.fuel || 0) > 0); }
/** Is march m of p's in it by now: a storm gone in, or half of it within 14 tiles of the band `us` that comes the other way? */
function aiMarchIn(p, m, us) {
  const T = S.players[p].stormOn;
  if (T && T.id === m.id && T.go) return true;
  const band = rallyMembers(m.id);
  return band.length > 0 && band.filter((u) => us.some(([, v]) => dist2(u.x, u.y, v.x, v.y) <= 196)).length * 2 >= band.length;
}
/** The muster (AI_MUSTER) for p, whose Command Base is `lander`: true while it is on. */
function aiMuster(p, lander) {
  const P = S.players[p], H = AI_MUSTER, cx = lander.x + 0.5, cy = lander.y + 0.5, z = S.zone[tIdx(lander.x, lander.y)];
  if (!(aiSharp(p)) || navalMap() || S.region) return false;
  // The band: each foe's armed robots in the open past half way, and whose is the biggest.
  const per = {};
  for (const u of S.bots) {
    if (u.dead || u.inside || u.owner < 0 || !isArmy(u) || isWild(u.owner) || !foes(u.owner, p) || !botArmed(u) || aloft(u) || u.kh === 1) continue;
    let e = per[u.owner];
    if (!e) { const F = getE(S.players[u.owner].lander); e = per[u.owner] = { q: u.owner, D: F ? dist(F.x, F.y, lander.x, lander.y) : 0, w: 0, us: [] }; }
    if (S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))] !== z || !ugSame(u.y, cy)) continue; // (one that can't walk here, or down in a cave)
    const d = Math.sqrt(dist2(u.x, u.y, cx, cy));
    if (d > e.D * H.way || (d > e.D * H.half && S.owner[tIdx(Math.floor(u.x), Math.floor(u.y))] === u.owner)) continue;
    e.w += aiFightWorth(u); e.us.push([d, u]);
  }
  // Is it coming, or does it stand there? (P.bands, by foe: how near its `n`th was last, and since when. At the gates it counts either way.)
  for (const q in per) {
    const e = per[q];
    if (!e.us.length) continue;
    e.army = aiArmyOf(e.q);
    e.us.sort((a, b) => a[0] - b[0] || a[1].id - b[1].id);
    const k = Math.round(e.us[Math.min(H.n, e.us.length) - 1][0] * 10) / 10, W = P.bands || (P.bands = {}), B = W[q], far = k > e.D * H.close;
    if (!B || S.time - B.seen > H.still * 2) W[q] = { d: k, t: S.time, seen: S.time };
    else { B.seen = S.time; if (k <= B.d - H.gain) { B.d = k; B.t = S.time; } else if (k > B.d + H.gain) B.d = Math.round((k - H.gain) * 10) / 10; }
    if ((far || e.us[0][0] > H.hit) && S.time - W[q].t >= (far ? H.still : H.sit)) { e.us = []; e.w = 0; }
  }
  for (const q in per) for (const o in per) if (+o > +q && allies(+q, +o) && per[q].us.length && per[o].us.length) { // (allies' bands are one)
    const a = per[q], b = per[o];
    a.w += b.w; a.army = Math.min(a.army, b.army); a.us = a.us.concat(b.us).sort((x, y) => x[0] - y[0] || x[1].id - y[1].id); b.w = 0; b.us = [];
  }
  let top = null;
  for (const q in per) if (!top || per[q].us.length > top.us.length) top = per[q];
  const n = top ? top.us.length : 0;
  if (n >= H.n && n >= top.army * H.share) { if (!P.muster) P.muster = { seen: S.time }; P.muster.seen = S.time; }
  else if (P.muster && n >= H.keep) P.muster.seen = S.time;
  const M = P.muster;
  if (!M) return false;
  if (S.time - M.seen > H.gone) { P.muster = null; return true; }
  if (!n) return true;
  if (P.sally) { if (rallyById(P.sally.id)) recallRally(P.sally.id); P.sally = null; } // (they come to this flag)
  // Who can come: the fit and armed ones in forts, on the road to one, attacking or at an old flag. Not those fetching
  // crates, riding, holding a capture clock, or with a fight of their own out there.
  const us = [], held = {};
  for (const u of S.bots) {
    if (u.dead || u.owner !== p || u.grp || !isArmy(u) || !botArmed(u) || u.hp < u.maxHp * H.fit || (u.bat ?? 100) < H.bat || aloft(u) || u.ferryWait || u.loot || (u.task && u.task.type === 'loot')) continue;
    const b = u.inside ? getE(u.inside) : null, t = u.task;
    if (b ? !BDEFS[b.type].mil || BDEFS[b.type].bunker || !b.built || !b.garrison.includes(u.id) : t && (t.type === 'hold' ? aiFlagKept(p, t.rally) && t.rally !== P.homeRally : !['garrison', 'attack'].includes(t.type))) continue;
    if (b && b !== lander) {
      if (held[b.id] === undefined) held[b.id] = S.time - (b.lastHit ?? -99) < 30 || !!nearestEnemyBot(p, b.x + 0.5, b.y + 0.5, 10, true, false, true);
      if (held[b.id]) continue;
    }
    if (!b && t && t.type === 'garrison' && getE(t.bld) && BDEFS[getE(t.bld).type].bunker) continue;
    if (!b && t && t.type === 'attack') { const g = getE(t.target); if (g && g.sg && g.sgBy === p) continue; }
    if (!b && dist2(u.x, u.y, cx, cy) > H.hit * H.hit && nearestEnemyBot(p, u.x, u.y, 10, true, false, true)) continue; // (it would have to walk home past them)
    if (S.zone[b ? tIdx(b.x, b.y) : tIdx(Math.floor(u.x), Math.floor(u.y))] !== z) continue; // (it can't walk here)
    us.push([dist2(b ? b.x : u.x, b ? b.y : u.y, cx, cy), u, b]);
  }
  // What the flag may go out at: what has come (of two enemies' bands the nearer), or a band among its Mines, factories and stores farther out, or at a teammate's Command Base.
  const out = Object.values(per).filter((e) => e.us.length && e.us[0][0] <= H.hit).sort((a, b) => a.us[0][0] - b.us[0][0] || a.q - b.q)[0] || top;
  if (M.hit && M.q !== out.q) M.hit = 0;
  M.q = out.q;
  const works = out.us[0][0] <= H.hit ? [] : S.buildings.filter((b) => !b.dead && b.built && (b.type === 'lander' ? b.owner === p || allies(b.owner, p) : b.owner === p && (AI_CORE.includes(b.type) || b.type === 'armory' || BDEFS[b.type].charger || BDEFS[b.type].store)));
  const [nd, near] = out.us.find(([d, u]) => d <= H.hit || works.some((b) => dist2(b.x + 0.5, b.y + 0.5, u.x, u.y) <= 64)) || [Infinity, null];
  // How many stand here, how many it takes (loaded guns help, but never stand in for the army, nor out there), and how many there are without the march.
  const m = P.march && rallyById(P.march);
  let r = P.homeRally && rallyById(P.homeRally), have = 0, slot = 0, more = 0;
  if (r) for (const u of rallyMembers(r.id)) { slot++; if (botArmed(u)) have += aiFightWorth(u); }
  for (const id of lander.garrison) { const u = getE(id); if (u && isArmy(u) && botArmed(u)) have += aiFightWorth(u); }
  for (const [, u, b] of us) { const t = u.task; if (b !== lander && !(!b && t && t.type === 'hold' && (t.rally === P.homeRally || t.rally === P.march))) more += aiFightWorth(u); }
  const guns = aiFire(aiGuards(p, lander.x, lander.y, 3, null).filter(aiLoaded), 0), want = Math.max(top.w + H.least, top.w * H.more + H.plus - (near && nd > H.hit ? 0 : guns));
  if (m && have + more + guns < top.w && dist2(m.x, m.y, cx, cy) > H.hit * H.hit && !aiOnClock(p, m) && !(top.us[Math.min(H.n, n) - 1][0] > H.hit && aiMarchIn(p, m, top.us))) {
    if (P.fights && !(P.stormOn && P.stormOn.go)) P.fights = P.fights.filter((f) => f.r !== m.id); // (nothing was fought where it was going)
    recallRally(m.id); P.march = 0; P.stormOn = null;
  }
  if (P.raid && have + more < want) { const g = P.raid.g && agById(P.raid.g); if (g && g.owner === p) { agDisband(g, true); P.raid = null; } }
  // The flag beside the base, on the side they come from.
  let fx = 0, fy = 0;
  for (const [, u] of top.us) { fx += u.x / n; fy += u.y / n; }
  let spot = null, bd = Infinity;
  for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
    const i = lander.x + di, j = lander.y + dj, far = Math.max(Math.abs(di), Math.abs(dj));
    if (far < 2 || !inMap(i, j) || !walkable(tIdx(i, j)) || S.bAt[tIdx(i, j)] || S.zone[tIdx(i, j)] !== z) continue;
    const d = dist(i, j, fx, fy) + (far - 2) * 0.3;
    if (d < bd) { bd = d; spot = { i, j }; }
  }
  if (!spot) return true;
  if (!r) { r = { id: S.nextId++, owner: p, x: spot.i + 0.5, y: spot.j + 0.5 }; S.rallies.push(r); P.homeRally = r.id; }
  if (have < want) {
    us.sort((a, b) => a[0] - b[0] || a[1].id - b[1].id);
    for (const [, u, b] of us) {
      if (have >= want) break;
      if (b && b !== lander && (S.victory === 'uplinks' || S.victory === 'domination' || S.terr || S.summit) && spareFrom(b, true, false) < 1) continue; // (a front fort's last robot holds an Uplink, the peak or the land that wins)
      if (b === lander) { if (spareFrom(b, 'all', false) < 1) continue; have -= aiFightWorth(u); }
      if (!b && u.task && u.task.type === 'hold' && (u.task.rally === r.id || u.task.rally === P.march)) continue;
      if (b) { suitUp(u); b.garrison.splice(b.garrison.indexOf(u.id), 1); u.inside = 0; u.path = null; } else readyForOrder(u);
      u.task = { type: 'hold', rally: r.id, slot: slot++ }; have += aiFightWorth(u); // (its post stays: a person whose line dropped finds his Outposts' crews going back to them)
    }
  }
  if (have < want) P.homeFirst = S.time + H.hold; // (no new march till enough stand here)
  // Out at it, or back beside the base.
  let to = spot, rad = 0;
  if (near) {
    let them = 0, here = 0;
    const i = Math.floor(near.x), j = Math.floor(near.y);
    for (const q in per) for (const [, u] of per[q].us) if (dist2(u.x, u.y, near.x, near.y) <= 196) them += aiFightWorth(u);
    if (nd > H.hit) them += aiFire(aiGuards(out.q, i, j, 1, null).filter((e) => aiDefReach(e.b)), 0);
    for (const u of rallyMembers(r.id)) if (botArmed(u) && !u.inside && (dist2(u.x, u.y, r.x, r.y) <= H.by * H.by || dist2(u.x, u.y, cx, cy) <= H.by * H.by || (nd > H.hit && dist(u.x, u.y, cx, cy) + dist(u.x, u.y, near.x, near.y) <= nd + H.by))) here += aiFightWorth(u);
    here += aiFire(aiGuards(p, i, j, 0, null).filter(aiLoaded), 0);
    if (here >= (M.hit ? them * H.stay : them * H.edge + 1) && inMap(i, j) && walkable(tIdx(i, j))) { to = { i, j }; rad = H.rad; M.hit = 1; } else M.hit = 0;
  } else M.hit = 0;
  if (Math.abs(r.x - to.i - 0.5) > 1.5 || Math.abs(r.y - to.j - 0.5) > 1.5) { r.x = to.i + 0.5; r.y = to.j + 0.5; }
  if (rad) r.rad = rad; else delete r.rad;
  return true;
}

/**
 * The Redoubt (the owner's ask, Dec 18 2026: "make the computer on the hill use mortar pits"): a computer colony holding
 * the hill (player 0's) puts Mortar Pits on the hilltop behind its ramp heads, `back` tiles in, where their shells reach
 * down the ramp and out over its foot (3 to `far` tiles in, on its own land: a ramp its land doesn't reach yet waits). The
 * first from `from` s, then one more every `every` s, up to `perRamp` behind each ramp: the ramp with the fewest first
 * (within `far` tiles of its head), the one nearest a foe's Command Base on a tie.
 * The usual site, costs and builders (P.defWant, aiSearchSpot): no bonus.
 */
const AI_HILL_PITS = { from: 240, every: 120, perRamp: 2, back: 5, far: 8 };
/** The Redoubt's hill (fortressHome of player 0): its ramp heads, each the middle of a run of ramp tiles leading off it. [{ x, y }] */
function aiHillRamps(p) {
  const mask = fortressHome(p);
  if (!mask) return [];
  const W = S.W, N = W * S.H, exits = [];
  for (let t = 0; t < N; t++) {
    if (!mask[t]) continue;
    const i = t % W;
    for (const u of [i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W]) {
      if (u < 0 || u >= N || mask[u] || S.terrain[u] !== T_GROUND) continue;
      if (S.ramp[u] && S.elev[u] === S.elev[t] - 1 && !exits.includes(u)) exits.push(u);
    }
  }
  const heads = [], used = new Set();
  for (const t0 of exits) {
    if (used.has(t0)) continue;
    const run = [t0];
    used.add(t0);
    for (let h = 0; h < run.length; h++) for (const u of exits) if (!used.has(u) && dist2(u % W, (u / W) | 0, run[h] % W, (run[h] / W) | 0) <= 8) { used.add(u); run.push(u); }
    heads.push({ x: run.reduce((a, u) => a + (u % W), 0) / run.length, y: run.reduce((a, u) => a + ((u / W) | 0), 0) / run.length });
  }
  return heads;
}
function aiHillPits(p, me, counts) {
  const P = S.players[p], H = AI_HILL_PITS;
  if (S.time < H.from || S.time - (P.hillPitAt ?? -1e9) < H.every || me.some((b) => b.type === 'mortar' && !b.built)) return;
  const L = getE(P.lander), lv = L ? S.elev[tIdx(L.x, L.y)] : -1;
  // (only the ramps its land reaches: a spot of its own on the hilltop 3 to `far` tiles in from the head)
  const F = H.far, heads = aiHillRamps(p).filter((h) => {
    for (let j = Math.floor(h.y - F); j <= Math.ceil(h.y + F); j++) for (let i = Math.floor(h.x - F); i <= Math.ceil(h.x + F); i++) {
      if (!inMap(i, j)) continue;
      const t = tIdx(i, j), d2 = dist2(i, j, h.x, h.y);
      if (d2 >= 9 && d2 <= F * F && S.owner[t] === p && S.elev[t] === lv && !S.bAt[t]) return true;
    }
    return false;
  });
  if (!heads.length) return;
  const pits = me.filter((b) => b.type === 'mortar');
  const at = (h) => pits.filter((b) => dist2(b.x, b.y, h.x, h.y) <= F * F).length;
  const want = Math.min(H.perRamp * heads.length, 1 + Math.floor((S.time - H.from) / H.every));
  if (heads.reduce((n, h) => n + Math.min(H.perRamp, at(h)), 0) >= want) return;
  const foeD = (h) => { let d = Infinity; for (const Q of S.players) { const E = !Q.out && !Q.absent && foes(Q.id, p) && !isWild(Q.id) && getE(Q.lander); if (E) d = Math.min(d, dist(h.x, h.y, E.x, E.y)); } return d; };
  const h = heads.filter((k) => at(k) < H.perRamp).sort((a, c) => at(a) - at(c) || foeD(a) - foeD(c))[0];
  if (!h) return;
  P.defWant = { type: 'mortar', n: (counts.mortar || 0) + 1, until: S.time + 120, x: Math.round(h.x), y: Math.round(h.y), hill: 1 };
  P.hillPitAt = S.time;
}

/**
 * Mortar Pits and Bunkers round its own Command Base (aiGuardHome), early: AI_RING.steps [minute, kind] each wanted
 * from then on within AI_RING.r tiles of it (a fourth step, a third colony's worth, with three or more colonies).
 */
const AI_RING = { r: 7, every: 60, steps: [[8, 'mortar'], [11, 'bunker'], [15, 'mortar']], ffa: [19, 'bunker'] };
/**
 * High Relay: holding the peak's Uplink, this many Mortar Pits and Pulse Turrets on its top, after the Bunker by it (aiPeakGun);
 * held back from a rival's fort holding it, the rival masses for a march on it of up to `mass` warbots (aiThink, step 5).
 */
const AI_PEAK = { mortars: 2, turrets: 1, mass: 34 };

/**
 * The Hard Crossing (FROST, S.sn): once each winter, at the freeze, a rival with an army of its attack threshold or more
 * pushes (P.pushOn: it marches with its threshold, not twice it, see aiMarch) until 30 s before the thaw's closing, so
 * it crosses the ice while it bears; in the last FROST.closing + 10 s of winter its rally points out on the ice move to
 * the nearest bank, where its warbots hold instead of being thrown ashore (the closing replans their routes: iceClosing).
 */
function aiFrost(p, lvl) {
  const F = S.sn, P = S.players[p];
  if (!F.w || S.mode === 'colony') return;
  const left = F.next - S.time;
  if (P.frostN !== F.n && left > FROST.closing + 60) {
    P.frostN = F.n;
    if (aiArmyOf(p) >= lvl.threshold) P.pushOn = Math.max(P.pushOn || 0, S.time + left - FROST.closing - 30);
  }
  if (left > FROST.closing + 10) return;
  for (const r of S.rallies) {
    if (r.owner !== p) continue;
    const t = tIdx(Math.floor(r.x), Math.floor(r.y));
    if (!iceAt(t)) continue;
    const to = nearestTile(t, (v) => walkable(v) && !S.tidal[v] && !S.bAt[v]);
    if (to >= 0) { r.x = (to % S.W) + 0.5; r.y = ((to / S.W) | 0) + 0.5; }
  }
}

function aiArmyOf(q) { let n = 0; if (q >= 0) for (const u of S.bots) if (!u.dead && u.owner === q && isArmy(u)) n += u.type === 'juggernaut' ? JUGG.worth : u.type === 'earthshaker' ? SHAKER.worth : 1; return n; }

/**
 * Rival p's difficulty settings with its doctrine applied (later or earlier attacks, bigger or smaller). The attack
 * threshold stays between 3 and AI_THRESHOLD_MAX: an Easy Warden's came to 11 (22 warbots to march), more than its army
 * ever grew to.
 */
const AI_THRESHOLD_MAX = 9;
function aiLevel(p) {
  const base = DIFFICULTY[S.difficulty], st = aiStyle(p);
  return { ...base, grace: base.grace * (st.grace || 1), threshold: clamp(Math.round(base.threshold * (st.threshold || 1)), 3, AI_THRESHOLD_MAX) };
}

/**
 * How each doctrine fortifies (in a war): `turrets` Pulse Turrets at most, one more every `every` seconds after
 * the first; `front` Minigun Nests and Bunkers put up at the front (by the fort nearest the rival) without waiting
 * to be attacked there, one every six minutes from about ten minutes in; and the chance (`walls`, decided once a
 * game) that it walls off the side of its base facing the rival (see aiFortWalls; a Turtle rings it all round,
 * see aiTurtleWalls). An easy rival builds half as much, and walls half as often.
 */
const AI_FORT = {
  balanced: { turrets: 3, every: 420, front: 2, walls: 0.5 },
  tycoon: { turrets: 4, every: 360, front: 2, walls: 0.6 },
  raider: { turrets: 2, every: 540, front: 1, walls: 0.2 },
  rusher: { turrets: 2, every: 600, front: 1, walls: 0.15 },
  turtle: { turrets: 4, every: 360, front: 3, walls: 1 },
};
function aiFort(p) {
  const F = AI_FORT[S.players[p].style] || AI_FORT.balanced;
  return S.difficulty === 'easy' ? { turrets: Math.ceil(F.turrets / 2), every: F.every * 1.5, front: Math.ceil(F.front / 2), walls: F.walls / 2 } : F;
}

/**
 * A rival that isn't a Turtle may wall off the side of its base that faces the rival (aiFort's `walls` chance,
 * decided once a game): from nine minutes in, an arc of Wall seven tiles out from its Command Base, about 50°
 * either side of the way to the rival's, with a Gate where a road crosses, two pieces every half minute while
 * Cement allows, up to 16 pieces. Its ends are open, so its own robots go round.
 */
function aiFortWalls(p) {
  if (aiStyle(p).walls || !warOn() || S.mode === 'colony' || S.time < 540) return;
  const P = S.players[p];
  if (P.fortWalls === undefined) P.fortWalls = hash2(S.seed % 100000, p + 1, 77) < aiFort(p).walls;
  if (!P.fortWalls || S.time - (P.fwT || 0) < 30) return;
  P.fwT = S.time;
  const L = getE(P.lander), R0 = S.players[rivalOf(p)], F = R0 && getE(R0.lander);
  if (!L || L.owner !== p || !F || spendable(p).cement < 40) return;
  let have = 0;
  for (const b of S.buildings) if (!b.dead && b.owner === p && BDEFS[b.type].barrier) have++;
  if (have >= 16) return;
  const R = 7, fa = datan2(F.y - L.y, F.x - L.x), ring = [];
  for (let d = -R; d <= R; d++) ring.push([L.x + d, L.y - R], [L.x + d, L.y + R], [L.x - R, L.y + d], [L.x + R, L.y + d]);
  const off = ([i, j]) => Math.abs(wrapAngle(datan2(j - L.y, i - L.x) - fa));
  ring.sort((a, c) => off(a) - off(c));
  let placed = 0;
  for (const [i, j] of ring) {
    if (placed >= 2 || have + placed >= 16 || off([i, j]) > 0.9) break;
    if (!inMap(i, j)) continue;
    const t = tIdx(i, j);
    if (S.bAt[t] || S.owner[t] !== p || S.terrain[t] !== T_GROUND || S.res[t]) continue;
    const kind = S.road[t] || S.plan[t] ? 'gate' : 'wall';
    if (canPlace(p, kind, i, j).ok) { placeSite(p, kind, i, j); placed++; }
  }
}

/**
 * A Turtle walls its base in: a square ring six tiles out from its Command Base, a Wall on each free tile and a Gate
 * where a road crosses, a few pieces at a time while Cement allows, the side facing its rival first, and no more than
 * AI_TURTLE_WALLS pieces standing in all (The Narrows' and The Vale's mouths included). (Balance audit, Nov 2026: with no cap it sank
 * its Cement into 26 to 39 pieces by 18 minutes, built two turrets of its six, fell behind on Outposts and won 1.5 games
 * in 16.)
 */
const AI_TURTLE_WALLS = 12, AI_TURTLE_KEEP = 3;
// (With the Murmur Active its ring waits until 20 minutes: their Sappers dig in under Walls, and the Cement it sank into
// a ring they kept breaking cost it its early Outposts. Parity pass, Nov 2026.)
const AI_TURTLE_ACTIVE = 1200;
function aiTurtleWalls(p) {
  if (!aiStyle(p).walls || !warOn() || S.time < (murmurLevel() === 'active' ? AI_TURTLE_ACTIVE : 360)) return;
  const P = S.players[p];
  // (Not before its land has AI_TURTLE_KEEP Outposts: its Cement and Workers went into the ring while its first
  // Outposts waited for roads, and it fell behind on land and income for good.)
  if (S.buildings.reduce((n, b) => n + (!b.dead && b.built && b.owner === p && b.type === 'outpost' ? 1 : 0), 0) < AI_TURTLE_KEEP) return;
  if (S.time - (P.wallT || 0) < 20) return;
  P.wallT = S.time;
  const L = getE(P.lander);
  if (!L || L.owner !== p || spendable(p).cement < 30) return;
  let have = 0;
  for (const b of S.buildings) if (!b.dead && b.owner === p && BDEFS[b.type].barrier) have++;
  if (have >= AI_TURTLE_WALLS) return;
  const R = 6, R0 = S.players[rivalOf(p)], F = R0 && getE(R0.lander), ring = [];
  for (let d = -R; d <= R; d++) ring.push([L.x + d, L.y - R], [L.x + d, L.y + R], [L.x - R, L.y + d], [L.x + R, L.y + d]);
  if (F) {
    const fa = datan2(F.y - L.y, F.x - L.x), off = ([i, j]) => Math.abs(wrapAngle(datan2(j - L.y, i - L.x) - fa));
    ring.sort((a, c) => off(a) - off(c) || a[1] - c[1] || a[0] - c[0]);
  }
  let placed = 0;
  for (const [i, j] of ring) {
    if (placed >= 3 || have + placed >= AI_TURTLE_WALLS) break;
    if (!inMap(i, j)) continue;
    const t = tIdx(i, j);
    if (S.bAt[t] || S.owner[t] !== p || S.terrain[t] !== T_GROUND) continue;
    const kind = S.road[t] || S.plan[t] ? 'gate' : 'wall';
    if (canPlace(p, kind, i, j).ok) { placeSite(p, kind, i, j); placed++; }
  }
}

/**
 * A factory, gatherer or Fuel Station an enemy gun has covered for over a minute: out of action (no robot goes near
 * it), so the build plan doesn't count it and puts up another out of the gun's reach (aiFindSpot keeps clear of guns).
 * Without this, a turret over the only Chip Fab or Fuel Station left the colony unable to make the warbots to clear it.
 */
function aiShut(b) {
  return b.built && !!b.underFire && S.time - b.underFire > 60 && !BDEFS[b.type].mil && (!!BDEFS[b.type].staff || b.type === 'charger');
}

/**
 * Has gatherer b anything left to gather: a node in its reach, on its ground, with something in it, on no rival's land
 * and out of enemy guns' reach (what its worker can go to: see findNode)? A Tap whose last Crystal lies just across the
 * border still counts it in gatherReach, and its worker stands there saying none is left in reach. With n: at least n
 * such nodes. A stalk grove counts only once it's ripe (findNode skips one still growing).
 */
function aiGathers(b, n = 1) {
  const def = BDEFS[b.type], r = def.radius, r2 = r * r + 0.3, zone = S.zone[tIdx(b.x, b.y)], types = gatherTypes(b.type).filter((k) => k !== R_TITANIUM); // (a Mine on Titanium alone brings no Ore: aiTitanium)
  if (!b.built || aiShut(b)) return false;
  for (let j = Math.max(0, b.y - r); j <= Math.min(S.H - 1, b.y + r); j++) {
    for (let i = Math.max(0, b.x - r); i <= Math.min(S.W - 1, b.x + r); i++) {
      const t = j * S.W + i;
      if (!types.includes(S.res[t]) || !S.amt[t] || S.zone[t] !== zone || dist2(i, j, b.x, b.y) > r2 || ((S.res[t] === R_STALK || S.res[t] === R_VEIN) && S.grow[t] < 1)) continue;
      if ((S.owner[t] < 0 || S.owner[t] === b.owner) && !hotFor(b.owner, t) && --n <= 0) return true;
    }
  }
  return false;
}

/**
 * Nothing left to dig (Dec 23 2026; aiSharp): P.noDig = the deposit (R_CRYSTAL or R_ORE) a rival has under AI_DRY.have of in
 * store with no spot on its land for another Tap or Mine (the last look found none, P.noSpot, or under two deposits
 * there), from AI_DRY.at s on; it stays so for AI_DRY.hold s, unless the store fills up. Then an Outpost goes first, past
 * the limit on sites, by the field nearest its Command Base that no one holds and no enemy covers (aiDryScore), and not
 * toward the front: in the owner's game of Dec 16 all three Warlords stood at 0 Chips at minute 34 with 20 Workers
 * idle, their Outposts sent to the front and three Keeps waiting for Chips in every building place, while five Crystal
 * clusters lay free 8 tiles behind each Command Base.
 */
const AI_DRY = { at: 480, have: 8, every: 45, hold: 25, near: 14, look: 40, step: 2, rest: 200 };
function aiDryUp(p, me, inLand) {
  const P = S.players[p];
  if (!aiSharp(p) || S.mode === 'colony' || S.time < AI_DRY.at || !me.some((b) => b.type === 'foundry')) { P.noDig = 0; return; }
  const have = playerGoods(p), none = (t) => !!(P.noSpot && P.noSpot[t] && P.noSpot[t].ver === S.territoryVer && S.time < P.noSpot[t].until);
  const out = (t, g, r) => (have[g] || 0) < AI_DRY.have && !me.some((b) => b.type === t && !b.built && !aiTiMine(b)) && (none(t) || (inLand[r] || 0) < 2);
  const cr = out('tap', 'crystal', R_CRYSTAL), ore = out('mine', 'ore', R_ORE), now = cr && ((have.chip || 0) < (P.noDig === R_CRYSTAL ? 6 : 4) || !ore) ? R_CRYSTAL : ore ? R_ORE : 0;
  if (now) { P.noDig = now; P.noDigT = S.time; }
  else if (P.noDig && ((have[P.noDig === R_ORE ? 'ore' : 'crystal'] || 0) >= AI_DRY.have || S.time - P.noDigT > AI_DRY.hold)) P.noDig = 0;
  // (Is there a field to dig at all, on its home ground? Looked for every AI_DRY.look s: with none, a Terminal or a crossing is the answer.)
  if (P.noDig && (S.time >= (P.digLook || 0) || P.digFor !== P.noDig)) { P.digFor = P.noDig; P.digLook = S.time + AI_DRY.look; P.digOk = S.time >= ((P.digNo && P.digNo[P.noDig]) || 0) && aiDryField(p, P.noDig).at.length ? 1 : 0; }
}
/** The site of the Outpost P digs from next (aiDryUp), or null. */
function aiDigSite(P) { const b = P.digSite ? getE(P.digSite) : null; return b && !b.dead && !b.built ? b : null; }
/**
 * Does an Outpost at `spot` bring rival p to that field: its land takes some in, or it is AI_DRY.step tiles nearer than the
 * last one was? (A field across a cliff or a rival's ring is never reached: the Outposts clumped beside each other.) If
 * not, no more of them for AI_DRY.rest s. P.digD1: how near this one gets.
 */
function aiDryGain(p, spot) {
  const P = S.players[p], R = BDEFS.outpost.terr - 1, F = aiDryField(p, P.noDig);
  let n = 0, near = Infinity;
  for (const q of F.at) { const d = dist(spot.i, spot.j, q.x, q.y); if (d <= R) n += q.n; near = Math.min(near, d); }
  if (n >= 1.5) { delete P.digD1; return true; }
  if (F.at.length && near <= ((P.digD && P.digD[P.noDig]) ?? Infinity) - AI_DRY.step) { P.digD1 = near; return true; }
  P.digOk = 0; P.digLook = S.time + AI_DRY.look; // (each field its own rest)
  (P.digNo = P.digNo || {})[P.noDig] = S.time + AI_DRY.rest;
  if (P.digD) delete P.digD[P.noDig];
  return false;
}
/** Free deposits of kind r for rival p's next Outpost (aiDryUp): no one's, on its home ground, out of enemy reach; and the foes' forts. */
function aiDryField(p, r) {
  const hz = homeZone(p), t0 = [];
  for (let t = 0; t < S.W * S.H; t++) if (S.res[t] === r && S.amt[t] && S.owner[t] < 0 && S.zone[t] === hz && !hotFor(p, t)) t0.push({ x: t % S.W, y: (t / S.W) | 0, n: Math.min(1, S.amt[t] / RES[r].amount) });
  // (Only those with AI_DRY's worth of an Outpost's reach round them: a lone scrap is no field to build toward.)
  const R2 = (BDEFS.outpost.terr - 1) * (BDEFS.outpost.terr - 1), at = t0.filter((q) => { let n = 0; for (const o of t0) if (dist2(q.x, q.y, o.x, o.y) <= R2) n += o.n; return n >= 1.5; });
  return { at, foes: S.buildings.filter((b) => !b.dead && b.owner >= 0 && foes(b.owner, p) && BDEFS[b.type].terr) };
}
/** How good (i, j) is for that Outpost: what its land would take in, near home, away from the foe's forts; with none in reach, the way to the nearest. */
function aiDryScore(F, i, j, dHome) {
  const R2 = (BDEFS.outpost.terr - 1) * (BDEFS.outpost.terr - 1);
  let n = 0, near = Infinity, foe = Infinity;
  for (const q of F.at) { const d = dist2(i, j, q.x, q.y); if (d <= R2) n += q.n; if (d < near) near = d; }
  for (const b of F.foes) foe = Math.min(foe, dist2(i, j, b.x, b.y));
  const shy = Math.max(0, AI_DRY.near - Math.sqrt(foe));
  return n >= 1.5 ? 60 + Math.min(n, 6) * 3 - dHome - shy * 2 : -Math.sqrt(near) * 1.5 - dHome * 0.3 - shy * 2;
}

/**
 * What a gatherer at (i, j) could really work, for picking its spot: nodes of `type` in reach and in the same walkable
 * area, on p's own or no-one's land, out of enemy guns' reach; a stalk grove still growing counts half (it will be
 * ripe soon), and one on a rival's land not at all. (reachableRes counted the other colony's groves across the border,
 * and its new Harvester went up beside them, cutting next to nothing.)
 */
function aiUsableRes(p, i0, j0, radius, type) {
  const r2 = radius * radius + 0.3, zone = S.zone[tIdx(i0, j0)];
  let n = 0;
  for (let j = Math.max(0, j0 - radius); j <= Math.min(S.H - 1, j0 + radius); j++) {
    for (let i = Math.max(0, i0 - radius); i <= Math.min(S.W - 1, i0 + radius); i++) {
      const t = j * S.W + i;
      if (S.res[t] !== type || S.zone[t] !== zone || dist2(i, j, i0, j0) > r2) continue;
      if ((S.owner[t] >= 0 && S.owner[t] !== p) || hotFor(p, t)) continue;
      n += (type === R_STALK || type === R_VEIN) && S.grow[t] < 1 ? 0.5 : 1;
    }
  }
  return n;
}

/** Did rival P scrap robots of `kind` in the last AI_SCRAP.hold seconds? Then its Foundry doesn't order that kind yet. */
function aiScrapHeld(P, kind) { return !!(P.scrapT && S.time - (P.scrapT[kind] ?? -1e9) < AI_SCRAP.hold); }

/** Has robot u something to do (a job, a load aboard, taking cover)? Going home, charging, filling up or being mended isn't. */
function aiBusy(u) {
  const tt = u.task && u.task.type;
  return !!(tt && tt !== 'home' && tt !== 'charge' && tt !== 'refuel' && tt !== 'repair') ||
    !!(u.carry || u.mix || u.cargo || u.fight || u.fought || u.ferryWait || u.dropping || u.ride >= 0);
}

/**
 * Rival p sends robots it has more of than it uses to its Bot Foundry to be recycled (see AI_SCRAP). c: { me (its
 * buildings), few (triage), smart (not Easy), room (the room under the bot limit it lacks for the army it wants), use
 * (how many of each kind it uses: what its Foundry orders them for) }. It keeps u.idleSince on its robots of the kinds
 * it may scrap: since when each has had nothing to do (gone when it's busy).
 */
function aiScrap(p, c) {
  const P = S.players[p], have = {};
  let away = 0;
  for (const u of S.bots) {
    if (u.owner !== p || u.dead || !(u.type in AI_SCRAPPABLE)) continue;
    if (recycling(u)) { away++; continue; }
    if (aiBusy(u)) { if (u.idleSince !== undefined) u.idleSince = undefined; } // (not deleted: that slows every use of the robot)
    else if (u.idleSince === undefined) u.idleSince = S.time;
    if (u.type === 'worker' && (u.ferryWait || u.dropping || u.ride >= 0)) continue;
    have[u.type] = (have[u.type] || 0) + 1;
  }
  if (away >= AI_SCRAP.batch) return;
  const U = c.use, keep = {
    worker: Math.max(U.worker + AI_SCRAP.workers, workersWanted(p)), hauler: Math.max(AI_SCRAP.minHaulers, U.hauler + AI_SCRAP.haulers), tanker: U.tanker + 1,
    truck: U.truck, roadtrain: U.roadtrain, agribot: (U.agribot || 0) + 1, paver: (U.paver || 0) + 1,
  };
  if (c.lean) { keep.worker = c.lean.worker; keep.hauler = c.lean.hauler; } // (lean on Fuel: AI_FUEL.lean)
  if (!AI_SCRAP_KINDS.some((k) => have[k] > keep[k])) return; // (nothing spare)
  const foundries = c.me.filter((b) => b.built && BDEFS[b.type].bots);
  if (!foundries.length) return;
  let sent = 0;
  // Up to `max` robots past `keep` with nothing to do, of the kinds that give back `gives` (any: null), each to the nearest
  // Foundry it can get to, the vehicles first, then the longest idle: ones idle `idleFor` seconds, and with `plain` any
  // Hauler, and vehicles while there are AI_SCRAP.far or more past `keep`.
  const send = (max, idleFor, plain, gives, kinds) => {
    if (max <= 0) return 0;
    const ok = {}, list = [];
    for (const k of AI_SCRAP_KINDS) ok[k] = have[k] > keep[k] && (!kinds || kinds.includes(k)) && (!gives || recycleYield(k)[gives] > 0);
    for (const u of S.bots) {
      if (u.dead || u.owner !== p || !ok[u.type] || recycling(u)) continue;
      if (u.idleSince === undefined || aiBusy(u) || u.shyUntil > S.time || !recyclable(u) || (u.base && baseOf(u))) continue; // (nor one based at a far Depot: aiDepotCrew)
      if (S.time - u.idleSince < idleFor && !(plain && u.type !== 'worker' && (u.type === 'hauler' || have[u.type] - keep[u.type] >= AI_SCRAP.far))) continue;
      list.push(u);
    }
    list.sort((a, b) => AI_SCRAP_KINDS.indexOf(a.type) - AI_SCRAP_KINDS.indexOf(b.type) || a.idleSince - b.idleSince || a.id - b.id);
    let n = 0;
    for (const u of list) {
      if (n >= max) break;
      if (have[u.type] <= keep[u.type]) continue;
      if (S.time - u.idleSince < idleFor && u.type !== 'worker' && u.type !== 'hauler' && have[u.type] - keep[u.type] < AI_SCRAP.far) continue;
      const f = recycleFoundry(u);
      if (!f) continue;
      startRecycle(u, f);
      have[u.type]--; n++;
      (P.scrapT = P.scrapT || {})[u.type] = S.time;
    }
    sent += n;
    return n;
  };
  // Crisis: no Alloy or no Chips for a while (P.dry: none on hand while the Foundry or a site waits for it), with next to
  // none being made: the robots that give back what it lacks (only vehicles give Chips back).
  const dryFor = (g) => { const r = P.dry && P.dry[g]; return r && S.time - r[1] <= 4 ? S.time - r[0] : 0; };
  let lackChip = dryFor('chip') >= AI_SCRAP.crisis, lackAlloy = dryFor('alloy') >= AI_SCRAP.crisis;
  if (lackChip || lackAlloy) {
    const goods = playerGoods(p), rates = goodRates(p), lacks = (g) => rates[g].made < 1 && (goods[g] || 0) < 1;
    lackChip = lackChip && lacks('chip'); lackAlloy = lackAlloy && lacks('alloy');
  }
  if (lackChip || lackAlloy) send(AI_SCRAP.batch - away, AI_SCRAP.crisisIdle, true, lackChip ? 'chip' : null, c.few ? AI_SCRAP_KINDS.filter((k) => k !== 'worker') : null);
  // Lean on Fuel (AI_FUEL.lean): the Workers and Haulers past what it keeps, idle AI_FUEL.leanIdle s.
  if (c.lean && !c.few) send(AI_SCRAP.batch - away - sent, AI_FUEL.leanIdle, false, null, ['worker', 'hauler']);
  // Too many: no room under the bot limit for the army it wants.
  if (!c.few && c.room > 0) send(Math.min(AI_SCRAP.batch - away, c.room - away) - sent, AI_SCRAP.idle, true, null, null);
  // Economic sense (not Easy): the Foundry waits for parts that a robot idle for minutes would give back. One at a time.
  if (c.smart && !c.few && !away && !sent && S.time - (P.scrapEco ?? -1e9) >= AI_SCRAP.ecoGap) {
    const waits = (g) => foundries.some((f) => f.status && f.status.startsWith('Waiting for ' + GOOD[g].name));
    const gives = waits('chip') ? 'chip' : waits('alloy') ? 'alloy' : null;
    if (gives && send(1, AI_SCRAP.eco, false, gives, AI_SCRAP_KINDS.filter((k) => k !== 'worker'))) P.scrapEco = S.time;
  }
}

/** Garrisons that hold a third of a rival's army waiting for Ammo. Tanked units need Fuel or Crystal instead. */
function aiDryGarrisons(p) {
  if (!S.players[p].ai || !warOn()) return null;
  let army = 0, waiting = 0, dry = null;
  for (const u of S.bots) {
    if (u.dead || u.owner !== p || !isArmy(u)) continue;
    army++;
    if (!u.inside || botTank(u.type, u.owner) || botArmed(u)) continue;
    const b = getE(u.inside);
    if (!b || b.dead || b.owner !== p || !BDEFS[b.type].ammoStock || b.stock.ammo > 0) continue;
    if (!dry) dry = new Map();
    dry.set(b.id, (dry.get(b.id) || 0) + 1);
    waiting++;
  }
  return waiting >= Math.max(4, army / 3) ? dry : null;
}

function aiThink(p) {
  const P = S.players[p];
  if (P.rushWalk === undefined && AI_SHARP_STYLE[P.style] && aiSharp(p) && !aiSovereign(p)) P.rushWalk = aiRushWalk(p); // (once a game, here in the simulation: aiStyle reads it)
  let lvl = aiLevel(p);
  const st = aiStyle(p);
  // An Easy rival keeps to the plain rules: the ones marked `smart` below are for Medium, Normal and Hard.
  const smart = S.difficulty !== 'easy';
  let me = playerBuildings(p);
  const lander = getE(P.lander);
  if (!lander || lander.owner !== p) return;
  aiAllyCmds(p); // (a teammate's commands: see allyCommand)
  aiArmorTrains(p);
  aiTrainCars(p, lander); // (a Troop Car and a Tank Car on its line: TRAIN_CARS)
  aiResearch(p, me); // (the Upgrades setting on: its Research Lab's next upgrade, AI_LAB)
  aiRefit(p, me); // (Upgrades on Full: its Refit Works' next refit, AI_REFIT)
  aiFreightUps(p); // (container yards on its rail stations, Long Trains: AI_LOGI)
  if (S.town) aiTown(p, lander); // (Passenger Town: buildings to strip)
  if (S.walker) aiWalker(p, lvl); // (the Walking Factory: board it, hold it)
  if (S.dam) aiDam(p, lander); // (The Dam: guard its own, break a foe's)
  if (S.cd) aiCarrier(p); // (the Carrier drop: a few warbots race for the pod, CARRIER_DROP)
  aiRamps(p, lander); // (Break Ramp: its lost Ramps built again; Commander and up, a foe's push cut off)
  aiMegaHold(p, lander); // (a knocked-out megastructure: seize a foe's, take its own back)
  if (S.bt && S.bt.ps.length) aiTide(p); // (the Bloom tide on its land: its Torches burn it back, BLOOM_TIDE)
  if (S.sn) aiFrost(p, lvl); // (The Hard Crossing: cross the ice while it bears, off it before the thaw, FROST)
  aiPostHold(p, lander); // (the Trade Post: take it to trade, keep a foe from it)
  if (S.terr) ttyAi(p, lander); // (Territories: its bands at the relay masts, js/territories.js)
  if (S.ocean) seaAi(p, me, lander, lvl); // (The Gray Sound: its domes, its submarines, js/ocean-ai.js)
  if (S.forest) woodAi(p, lander); // (The Giant Forest: its ambushes, its Torches at the trees, js/forest-ai.js)
  if (S.geode) geodeAi(p, lander); // (The Geode: its light, the Heart, blasts, js/geode-ai.js)
  if (S.stilt) stiltAi(p, me, lander); // (Stormhold: decks, waves, cutting legs, js/stormhold-ai.js)
  if (S.salt) saltAi(p, lander); // (The Salt Mirror: spreading out, trails, breaking the crust, js/salt-ai.js)
  if (S.horde && S.teams) aiRetakeRuin(p, lander); // (co-op Horde: a fallen partner's ruin held, to bring them back)
  // Triage: down to a handful of workers (a raid got the rest), the colony does one thing only, make more. Nothing
  // new is started but a missing link of the chain that makes bots (AI_CHAIN), the other open sites are called off
  // (dispatch keeps two workers free for building while any site stands, which left no one to run the Foundry),
  // every building rests but the ones that make bots, and the Foundry builds workers alone, until there are enough.
  let nWorkers = 0;
  for (const u of S.bots) if (!u.dead && u.owner === p && u.type === 'worker') nWorkers++;
  const wantStaff = me.reduce((n, b) => n + (b.built && BDEFS[b.type].staff && !BDEFS[b.type].crew ? 1 : 0), 0);
  const few = S.mode !== 'colony' && S.time > 60 && nWorkers < (P.triage ? clamp(wantStaff + MIN_FREE_WORKERS, AI_ENOUGH, AI_PLENTY) : AI_FEW);
  const needsCharge = me.some(b => b.built && b.type === 'foundry') &&
    !me.some(b => b.built && BDEFS[b.type].charger && !aiShut(b));
  if (few) for (const b of me) if (!b.built && !BDEFS[b.type].prepaid && !AI_CHAIN.includes(b.type) &&
      !(needsCharge && b.type === 'charger')) demolish(b);
  if (few) me = me.filter((b) => !b.dead);
  // A gatherer's or an Outpost's site its robots won't go near (aiHotSites), with nothing coming, is given up.
  if (aiHotSites(p, me)) me = me.filter((b) => !b.dead);

  // 1) Construction
  const counts = {};
  // (A megastructure's site is not one of the usual sites (megaSites): saved up for as long as it takes, Arrival City
  // and the Deep Core held both of a rival's usual two from 20 minutes on, and nothing else was built again: no Mine on
  // the Ore in its own land, so Standard Large for four, Scarce, seed 2, ended in two colonies at 0 Ore by 40 minutes.)
  let sites = 0, megaSites = 0;
  for (const b of me) {
    if (!aiShut(b) && !aiTiMine(b)) counts[b.type] = (counts[b.type] || 0) + 1; // (a Mine that reaches Titanium and no Ore is none of the plan's Mines)
    if (!b.built && !BDEFS[b.type].prepaid && !b.moveFrom) { if (BDEFS[b.type].mega) megaSites++; else if (b.id !== P.digSite && !(P.ti && b.id === P.ti.site)) sites++; } // (nor the Outpost it digs from next, aiDryUp, nor its Titanium Mine's or the Outpost for it, AI_TI; a moved building's new site, aiMoveUp, costs nothing and holds no place)
  }
  // (Dec 10 2026: no longer 2 for colony 1 when the computer runs it: that held COBALT to half a Warlord's sites in
  // Observer mode and the bench's doctrine games, which colony 1 then always lost. The menu's backdrop is Colonist: 2.
  // P.siteCap is the bench's alone: BENCH_TURTLER_SITES=2 gives its turtler the old 2, to compare with runs before Dec 10.)
  const maxSites = P.siteCap || lvl.maxSites;
  if (!few) {
    aiWalls(p);
    aiTurtleWalls(p);
    aiFortWalls(p);
    aiBridge(p, maxSites);
    aiRopeway(p, maxSites);
    aiTunnel(p, lander); // (its Tunneler: supply lines and raids, TUNNEL)
    aiMaglev(p, me, lander);
    aiMassDriver(p, me, lander);
    aiRail(p, me, lander);
  }
  // Warbots can't fight without Ammo: in a war, once the opening is done, an Ammo Plant comes
  // first, its site is never given up, and the Foundry rests so the Alloy reaches it.
  const needArmory = warOn() && S.time > 150 && !me.some((b) => b.type === 'armory' && b.built);
  let workers = 0, staffed = 0;
  const kinds = {};
  for (const u of S.bots) if (!u.dead && u.owner === p) kinds[u.type] = (kinds[u.type] || 0) + 1;
  workers = kinds.worker || 0;
  const islandWar = S.mode !== 'colony' && navalMap() && SHAPE_PRESETS[S.settings.shape].islands;
  const hz = islandWar ? homeZone(p) : 0;
  // A first sea crossing needs its ships before the small home fields can run dry.
  const seaCrossing = islandWar && !kinds.ferry && !botBanned(p, 'ferry') && !S.players.some((q) => {
    const base = foes(q.id, p) && !isWild(q.id) && !q.out && !q.absent && getE(q.lander);
    return base && S.zone[tIdx(base.x, base.y)] === hz;
  });
  for (const b of me) if (BDEFS[b.type].staff && !BDEFS[b.type].crew && !aiShut(b)) staffed++;
  // Keep a few workers free to build: a colony with every worker staffed stalls.
  const canStaffMore = staffed + Math.max(3, Math.round(workers * 0.2)) <= workers;
  // Resources are in separate fields: when one kind runs short inside our land, expanding toward
  // more of it comes before anything else.
  const inLand = {}, seas = seasOn(), seaFree = {};
  let crGround = 0, homeOre = 0;
  for (let t = 0; t < S.W * S.H; t++) {
    const r = S.res[t];
    if (!r) continue;
    if (seaCrossing && r === R_ORE && S.amt[t] && S.zone[t] === hz && (S.owner[t] < 0 || S.owner[t] === p)) homeOre++;
    if (seas && (r === R_ORE || r === R_CRYSTAL) && S.amt[t] && S.owner[t] < 0 && S.zone[t] === hz) seaFree[r] = (seaFree[r] || 0) + 1;
    if (S.owner[t] !== p) continue;
    inLand[r] = (inLand[r] || 0) + 1;
    if (r === R_CRYSTAL && !hotFor(p, t)) crGround += S.amt[t];
  }
  // At most the six deposits the usual three Mines need, even with all the home island Ore in reach.
  // (Long Haul: Seas: the home land is thin by design and the islands are the economy: the crossing comes first from the start.)
  const firstFerry = seaCrossing && (homeOre <= 3 * 2 || seasOn());
  // Crystal is judged by how long what's left would last at the rate the Chip Fabs burn it (see AI_CRYSTAL_MINS), not
  // only by the clusters left: counted by tiles, it ran short only once the last three were all that was left, too late
  // to expand or trade for more, and the army stopped for good while Alloy piled up. It runs low (crLow) when it's short,
  // or when the Taps bring in less than the Fabs use with little in stock: then more Taps, and Crystal by trade.
  // Deposits under fire cannot be worked, even when they are inside our border.
  const rates = goodRates(p), crRate = rates.crystal, crHave = playerGoods(p).crystal || 0;
  const crBurn = Math.max(crRate.used, counts.foundry ? AI_CRYSTAL_BURN : 0);
  const crShort = S.mode !== 'colony' && crBurn > 0 && crGround + crHave < crBurn * AI_CRYSTAL_MINS;
  const crLow = P.crLow = crShort || (S.mode !== 'colony' && crHave < 10 && crRate.made < crBurn);
  // Short of it by what's left, it expands toward Crystal no-one holds, if there's some within AI_CRYSTAL_REACH tiles of
  // a fort of ours, on the same ground (with none, an Outpost every 40 seconds only takes a site the Terminal or a Port
  // could use: the Trade Terminal brings Crystal instead).
  let crNear = false;
  if (crShort) {
    const forts = me.filter((b) => b.built && BDEFS[b.type].mil && BDEFS[b.type].terr), R2 = AI_CRYSTAL_REACH * AI_CRYSTAL_REACH;
    for (let t = 0; t < S.W * S.H && !crNear; t++) {
      if (S.res[t] === R_CRYSTAL && S.amt[t] && S.owner[t] < 0 && !hotFor(p, t)) crNear = forts.some((b) => S.zone[tIdx(b.x, b.y)] === S.zone[t] && dist2(b.x, b.y, t % S.W, (t / S.W) | 0) <= R2);
    }
  }
  // Ore running dry (see AI_ORE_FIELD): and when the last look for a Mine's spot found none, short of Ore too.
  const oreLow = P.oreLow = S.mode !== 'colony' && S.time >= AI_ORE_AT && (playerGoods(p).ore || 0) < 4 && me.some((b) => b.type === 'foundry' && b.built) &&
    !me.some((b) => b.type === 'mine' && aiGathers(b, AI_ORE_FIELD));
  const noMine = !!(P.noSpot && P.noSpot.mine && P.noSpot.mine.ver === S.territoryVer && S.time < P.noSpot.mine.until);
  // Stone goes into nearly everything (and Cement for roads), so boulders count as running short sooner.
  // (Hollowgate: a colony starting on the surface counts its Ore and Crystal short unless it holds a good deal of them, a starter field is not enough: the caves hold the rest, and it goes in early.)
  const caveOut = !!S.caves && !aiNoCrops(p);
  P.short = [gatherRes('harvester'), R_BOULDER, R_ORE, R_CRYSTAL].filter((r) => (inLand[r] || 0) < (r === R_BOULDER ? 6 : caveOut && (r === R_ORE || r === R_CRYSTAL) ? AI_CAVE_OUT_ORE : 4) || (r === R_CRYSTAL && crShort && crNear) || (r === R_ORE && oreLow && noMine));
  // (Long Haul: Seas: Ore or Crystal counts as short only while there is some no-one holds on ground it can reach: its thin
  // home land soon has none, and an Outpost every 40 seconds there only spent the Cement and Fiber its crossing needs.)
  if (seas) P.short = P.short.filter((r) => (r !== R_ORE && r !== R_CRYSTAL) || seaFree[r] > 0);
  if (S.stilt) P.short = []; // (Stormhold: a deck brings its own land and what is under it, no Outpost needed)
  aiDryUp(p, me, inLand); // (nothing left to dig on its own land: P.noDig)
  const stoneLow = (inLand[R_BOULDER] || 0) < 10;
  const quarrying = me.some((b) => b.type === 'quarry'); // a Quarry always has Stone to cut or dig (see BDEFS.quarry.bedrock)
  // While boulders run low, keep enough Cement for the Outpost that reaches new ones.
  const reserveCement = stoneLow && playerGoods(p).cement < BDEFS.outpost.cost.cement + 2;
  if (stoneLow && !quarrying) aiFreeCement(p, me);
  // Cancel construction sites that have waited a long time for goods we don't have.
  if (sites >= maxSites) {
    const have = playerGoods(p);
    for (const b of me) {
      if (b.built || b.dead || S.time - b.born < 120 || (needArmory && b.type === 'armory')) continue;
      if ((b.type === 'silo' || b.type === 'lab' || b.type === 'works' || b.type === 'platemill' || b.type === 'munitions' || b.type === 'keep' || b.type === 'terminal' || b.type === 'airfield' || b.type === 'launchpad' || b.type === 'subpen' || b.type === 'torpturret' || b.type === 'mdriver' || b.type === 'catcher') && S.time - b.born < 420) continue; // saved up for: give it time
      if (BDEFS[b.type].mega) continue; // (a megastructure is saved up for as long as it takes: see aiMega)
      if (b.type === 'platemill' ? aiMillStays(p, b) : P.ti && b.id === P.ti.site && S.time - b.born < 420) continue; // (AI_TI; its Titanium Mine called off was a try lost, and five minutes)
      if (BDEFS[b.type].nukeSilo && S.time - b.born < AI_NUKE.site && aiSharp(p) && aiNukeFly(p)) continue; // (AI_NUKE)
      if ((b.type === 'refinery' || b.type === 'pump') && (P.fuelAhead || P.fuelShort) && S.time - b.born < 420 && aiSharp(p)) continue; // (AI_FUEL_AHEAD)
      const cost = siteCost(b);
      let stuck = false;
      for (const g in cost) if ((b.stock[g] || 0) + (b.inc[g] || 0) < cost[g] && have[g] <= 0) stuck = true;
      if (stuck) { demolish(b); if (b.id !== P.digSite && !(P.ti && b.id === P.ti.site)) { sites--; break; } } // (the Outpost it digs from holds no place: aiDryUp; nor its Titanium Mine's site)
    }
  }
  let plan = S.mode === 'colony' ? AI_PLAN.concat([['outpost', 40]]) : AI_PLAN;
  // The Hollow: nothing grows (no Bio Farms or Grove Planters), so Oil Pumps for Fuel and more Harvesters on the Bloom
  // veins, and nothing that flies (see worldBan).
  if (hollowOn()) plan = plan.flatMap(([t, n]) => (t === 'farm' ? [['pump', n]] : t === 'grower' ? [['harvester', n + 3]] : worldBan(t) ? [] : [[t, n]]));
  // A colony that starts inside the caves (Hollowgate): no crops, nothing that flies, nothing fired from under the roof; Oil Pumps for its Fuel.
  else if (aiNoCrops(p)) plan = plan.flatMap(([t, n]) => (t === 'farm' ? [['pump', n]] : aiBan(p, t) ? [] : [[t, n]]));
  // A Turtle wants twice the turrets (and its first one early); a Tycoon a bigger industry and a
  // second Silo straight after the first Ammo Plant.
  if (st.turrets) plan = plan.map(([t, n]) => (t === 'turret' ? [t, n * 2] : [t, n]));
  // Keeps: one for every rival, about ten minutes into the war; a Turtle builds its first early and adds one
  // every eight minutes after, up to three. When one is due it goes first and holds its goods (see defence).
  const keepAt = AI_DEFENCE_AT + (st.walls ? 120 : 600);
  let wantKeeps = S.mode === 'colony' || S.time < keepAt ? 0 : st.walls ? Math.min(3, 1 + Math.floor((S.time - keepAt) / 480)) : 1;
  // (A Turtle's first Keep waits for AI_TURTLE_KEEP turrets and Outposts: put first at seven minutes, its site held the
  // Alloy and a site slot for minutes while its Bot Foundry took every bar, and its turrets and Outposts never came.)
  if (st.walls && !counts.keep && ((counts.turret || 0) < AI_TURTLE_KEEP || (counts.outpost || 0) < AI_TURTLE_KEEP)) wantKeeps = 0;
  // A Keep site given up (it waited too long for goods, or for a road) isn't tried again for five minutes.
  if (S.time - (S.players[p].keepFail ?? -999) < 300) wantKeeps = Math.min(wantKeeps, counts.keep || 0);
  if ((counts.keep || 0) < wantKeeps) plan = [['keep', wantKeeps]].concat(plan);
  // Bombers, now and then: every rival but a Turtle puts up an Airfield late in a war (from 22 minutes, with its
  // Ammo Plant running) for a single Vulcan Bomber (see aiBomber).
  // On an isolated, Ore-poor island, the first Ferry gets the construction budget before a bomber.
  if (S.mode !== 'colony' && !firstFerry && !st.walls && S.time >= 1320 && !counts.airfield && !aiBan(p, 'airfield') && !botBanned(p, 'bomber') && me.some((b) => b.type === 'armory' && b.built)) plan = [['airfield', 1]].concat(plan); // (only for a bomber)
  // Its planes burn Fuel (a bomber sortie BOMBER.fuel on top of its tank): with an Airfield going up, one more Fuel
  // maker, whichever fits its land (decided once, P.airFuel): a Refinery while it pumps more Crude than its Refineries
  // take, or else a Bio Farm where there's soil none of its farms works, or else a Refinery (and Oil Pump) on oil.
  // Over a gap it cannot cross on foot (The Ring, Sky islands), the Airfield comes early, and a second one: a Cargo Plane
  // flies its warbots across (aiAir).
  const airN = aiAirFields(p, me);
  if (airN && (counts.airfield || 0) < airN) plan = [['airfield', airN]].concat(plan.filter(([t]) => t !== 'airfield'));
  // Out in space: Launch Pads for its craft, and Point-Defence against Gunships (aiSpace).
  if (S.stilt) plan = stiltPlan(p, me, counts, plan); // (Stormhold: Lightning Rods)
  if (S.ocean) plan = seaPlan(p, me, counts, plan); // (The Gray Sound: Torpedo Turrets, a Sub Pen)
  if (S.space) {
    const padN = aiPads(p, me, counts), pdN = aiPDs(p);
    if (padN && (counts.launchpad || 0) < padN) plan = [['launchpad', padN]].concat(plan.filter(([t]) => t !== 'launchpad'));
    if (pdN && (counts.pdturret || 0) < pdN) plan = [['pdturret', pdN]].concat(plan.filter(([t]) => t !== 'pdturret'));
    // (The Void Fleet: Line Ships burn Fuel to build, so short of it, more Oil Pumps and a second Refinery: aiVoid)
    if (S.vf && S.time >= AI_VOID.fuelAt && (playerGoods(p).fuel || 0) < AI_VOID.fuelLow) { const pu = counts.pump || 0; plan = (pu < 3 ? [['pump', pu + 1]] : (counts.refinery || 0) < 2 ? [['refinery', 2]] : []).concat(plan); }
  }
  if ((counts.airfield || counts.launchpad) && !P.airFuel) {
    const pumps = me.filter((b) => b.built && b.type === 'pump' && !pumpDry(b)).length;
    const type = pumps > (counts.refinery || 0) ? 'refinery' : aiFindSpot(p, 'farm', lander) ? 'farm' : pumps || aiFindSpot(p, 'pump', lander) ? 'refinery' : 'farm';
    P.airFuel = { type, n: (counts[type] || 0) + 1 };
  }
  const airFuel = P.airFuel && (counts.airfield || counts.launchpad) && (counts[P.airFuel.type] || 0) < P.airFuel.n ? P.airFuel : null;
  if (airFuel) {
    plan = [[airFuel.type, airFuel.n]].concat(plan);
    if (airFuel.type === 'refinery' && !counts.pump) plan = [['pump', 1]].concat(plan); // (a Refinery waits for a pump)
  }
  // Trade: a Trade Terminal docked at a post from AI_TRADE_AT (an Architect a minute sooner), so its route runs from
  // about ten minutes in, with a Road Train to serve it (see the Foundry, and aiTrade). It goes first; running short of
  // Crystal, or dry of Fuel with no way to make any, past the usual limit on sites too.
  const fuelTrade = (!!P.fuelDry && S.time - P.fuelLow > AI_FUEL_TRADE) || (!!P.fuelShort && S.time - P.fuelShortAt > AI_FUEL.trade);
  const tradeAt = st.missiles ? AI_TRADE_AT - 60 : AI_TRADE_AT;
  let tradeFirst = false;
  // (Not where there are no Trade Posts: the Hollow, which the Pathfinder never mapped.)
  if (S.mode !== 'colony' && S.time >= tradeAt && !counts.terminal && counts.foundry && S.time - (P.termFail ?? -999) > 240 && S.posts && S.posts.length && !worldBan('terminal')) {
    plan = [['terminal', 1]].concat(plan);
    // (And with its Ore run dry (oreLow): aiTrade buys Ore once a Terminal stands, but waiting for a free site, the
    // Terminal came too late for a colony whose Mines were lost: the Warlord recovery audit of Nov 27 2026.)
    tradeFirst = crShort || fuelTrade || oreLow;
  }
  // (An Architect's second Crystal Tap with them: Chips are what its Missiles and its warbots both wait for.)
  // (Its inputs first: a third Harvester, a Grove Planter and a second Mine come before the second Smelter, and a second Bio Farm before the second Tap and Fab.
  // With the Smelter, Tap and Fab straight after the Ammo Plant, its second Smelter stood "Waiting for Ore" and its Fab
  // "Waiting for Alloy" from ten minutes in, Fiber at 0 with one Harvester, and its Fuel at 2 or 3 while the Missiles
  // and the Generators wanted it: the economy audit of Nov 26 2026.)
  if (st.missiles) { const k = plan.findIndex(([t]) => t === 'armory') + 1; plan = plan.slice(0, k).concat([['harvester', 3], ['grower', 1], ['mine', 2], ['smelter', 2], ['farm', 2], ['tap', 2], ['fab', 2]], plan.slice(k)); } // (its Missile Factory and Silos come through aiMissilePlan)
  // Nuclear race: a Reactor once there's Uranium to enrich (or a mine on a deposit), then a Nuclear Silo.
  if (nukeOn()) {
    const k = plan.findIndex(([t]) => t === 'depot'); // (after the first Generator, where the Missile Factory used to stand in the plan)
    const nuke = [];
    if (goodTotal(p, 'uranium') > 0 || me.some((b) => b.type === 'mine' && reachableRes(b.x, b.y, BDEFS.mine.radius, R_URANIUM) > 0)) nuke.push(['reactor', 1]);
    if (counts.reactor && goodTotal(p, 'fissile') + goodTotal(p, 'uranium') / 2 >= 2 && P.megaPick !== 'lance' && P.megaPick !== 'sunder' && !S.nukesOff) nuke.push(['nukesilo', 1]); // (not when it chose the Lance: aiMegaPick)
    plan = plan.slice(0, k).concat(nuke, plan.slice(k));
  }
  // Under attack at the front: a Bunker, a Mortar Pit or a Disruptor Tower beside the fort that is being hit
  // (whichever we have fewest of), one every two minutes or so, up to one more every eight minutes of play.
  const hitFort = me.filter((b) => b.built && landFort(BDEFS[b.type]) && S.time - (b.lastHit || -99) < 45)
    .sort((a, c) => (c.lastHit || 0) - (a.lastHit || 0))[0];
  if (hitFort && S.mode !== 'colony' && S.time > AI_DEFENCE_AT && !(P.defWant && S.time < P.defWant.until)) {
    const nDef = (counts.bunker || 0) + (counts.mortar || 0) + (counts.disruptor || 0) + (counts.minigun || 0);
    if (nDef < 1 + Math.floor(S.time / 480) && S.time - (P.defAt || -999) > 120) {
      const type = ['minigun', 'bunker', 'mortar', 'disruptor'].sort((a, c) => (counts[a] || 0) - (counts[c] || 0))[0];
      P.defWant = { type, n: (counts[type] || 0) + 1, until: S.time + 120, x: hitFort.x, y: hitFort.y };
      P.defAt = S.time;
    }
  }
  // The Redoubt's hill (aiHillPits): Mortar Pits behind its ramp heads, one more every so often (before the calls below:
  // on the hill, the ramp heads are where its guns belong).
  if (p === 0 && fortMap(S.settings) && warOn() && !few && !(P.defWant && S.time < P.defWant.until)) aiHillPits(p, me, counts);
  // An army parked on its land, or within 14 tiles of its Command Base, while none of its forts is being hit (so
  // nothing above asks for a defence): four or more enemy warbots standing there call for a Mortar Pit, the one gun
  // that reaches them from out of their own reach, by the fort nearest them, 7 to 10 tiles from where they stand (see
  // aiSearchSpot; its builder keeps out of their way), up to three, one at most every three minutes (P.parkAt: a raiding
  // besieger wrecked the sites as fast as they went up). Normal and Hard rivals, and a Warden (turtle) on any. (Nothing
  // answered a besieger parked just outside the guns.)
  if ((diffAtLeast('normal') || st.walls) && S.mode !== 'colony' && S.time > AI_DEFENCE_AT && !few &&
      !(P.defWant && S.time < P.defWant.until) && S.time - (P.defAt || -999) > 60 && S.time - (P.parkAt ?? -999) > 180 && (counts.mortar || 0) < 3) {
    let n = 0, sx = 0, sy = 0;
    for (const u of S.bots) {
      if (u.dead || u.inside || u.owner < 0 || !foes(u.owner, p) || !isArmy(u)) continue;
      const ti = Math.floor(u.x), tj = Math.floor(u.y);
      if (!inMap(ti, tj) || (S.owner[tIdx(ti, tj)] !== p && dist2(u.x, u.y, lander.x, lander.y) > 196)) continue;
      n++; sx += u.x; sy += u.y;
    }
    if (n >= 4) {
      sx /= n; sy /= n;
      let f = null, fd = Infinity;
      for (const b of me) { if (!b.built || !landFort(BDEFS[b.type])) continue; const d = dist2(b.x, b.y, sx, sy); if (d < fd) { fd = d; f = b; } }
      if (f) { P.defWant = { type: 'mortar', n: (counts.mortar || 0) + 1, until: S.time + 120, x: f.x, y: f.y, ax: Math.round(sx), ay: Math.round(sy) }; P.defAt = P.parkAt = S.time; }
    }
  }
  let blobFoe = null;
  // A rival fielding a blob behind Bulwarks (aiBlob; any foe's big army near its land too, aiBlobFoe): Mortar Pits, whose shells come down over any shield, by its fort
  // nearest that rival's Command Base, aimed out along the way the blob would come (7 to 10 tiles off, see
  // aiSearchSpot): one every three minutes, up to AI_BLOB.mortars from this (and no more than that, or three, Mortar Pits in all).
  if (S.mode !== 'colony' && warOn() && S.time > AI_DEFENCE_AT && !few && !(P.defWant && S.time < P.defWant.until) &&
      S.time - (P.blobMortAt ?? -999) > 180 && (counts.mortar || 0) < Math.max(3, AI_BLOB.mortars) && (P.blobMortN || 0) < AI_BLOB.mortars && (blobFoe = aiBlobFoe(p, lander))) {
    const R0 = S.players[blobFoe.q], foeL = blobFoe.x !== undefined ? { x: blobFoe.x, y: blobFoe.y } : R0 && getE(R0.lander); // (toward the blob near its land, or the foe's base)
    const front = foeL && me.filter((b) => b.built && landFort(BDEFS[b.type])).sort((a, c) => dist2(a.x, a.y, foeL.x, foeL.y) - dist2(c.x, c.y, foeL.x, foeL.y) || a.id - c.id)[0];
    if (front) {
      const d = dist(front.x, front.y, foeL.x, foeL.y) || 1, k = Math.min(8, d / 2);
      P.defWant = { type: 'mortar', n: (counts.mortar || 0) + 1, until: S.time + AI_BLOB.wait, x: front.x, y: front.y,
        ax: Math.round(front.x + ((foeL.x - front.x) / d) * k), ay: Math.round(front.y + ((foeL.y - front.y) / d) * k), blob: true };
      P.blobMortAt = S.time; P.blobMortN = (P.blobMortN || 0) + 1; // (its site waits up to AI_BLOB.wait s for its Alloy: the Foundry takes every bar)
    }
  }
  // Front defences without waiting to be hit there: a Minigun Nest or a Bunker (whichever it has fewer of) by its
  // fort nearest the rival's Command Base, one every six minutes from about ten minutes in, up to aiFort's `front`.
  const FT = aiFort(p);
  if (S.mode !== 'colony' && warOn() && S.time > AI_DEFENCE_AT + 300 && !(P.defWant && S.time < P.defWant.until) && S.time - (P.frontAt ?? -999) > 360) {
    const nFront = (counts.bunker || 0) + (counts.minigun || 0), R0 = S.players[rivalOf(p)], foeL = R0 && getE(R0.lander);
    if (foeL && nFront < Math.min(FT.front, 1 + Math.floor((S.time - AI_DEFENCE_AT - 300) / 360))) {
      const front = me.filter((b) => b.built && landFort(BDEFS[b.type])).sort((a, c) => dist2(a.x, a.y, foeL.x, foeL.y) - dist2(c.x, c.y, foeL.x, foeL.y))[0];
      if (front) {
        const type = (counts.minigun || 0) <= (counts.bunker || 0) ? 'minigun' : 'bunker';
        P.defWant = { type, n: (counts[type] || 0) + 1, until: S.time + 150, x: front.x, y: front.y };
        P.frontAt = S.time;
      }
    }
  }
  // The ring at home (aiGuardHome, AI_RING): a Mortar Pit, a Bunker, a second Mortar Pit (and with three or more
  // colonies a second Bunker) by its Command Base from 8, 11, 15 (19) minutes, whatever the front has.
  if (aiGuardHome(p) && warOn() && !few && !(P.defWant && S.time < P.defWant.until) && S.time - (P.ringAt ?? -999) > AI_RING.every) {
    const steps = AI_RING.steps.concat(nColonies() >= 3 ? [AI_RING.ffa] : []).filter(([m]) => S.time >= m * 60);
    const at = (t) => me.filter((b) => b.type === t && dist2(b.x, b.y, lander.x, lander.y) <= AI_RING.r * AI_RING.r).length;
    for (const t of ['mortar', 'bunker']) {
      if (at(t) >= steps.filter(([, k]) => k === t).length) continue;
      P.defWant = { type: t, n: (counts[t] || 0) + 1, until: S.time + 150, x: lander.x, y: lander.y };
      P.ringAt = S.time;
      break;
    }
  }
  // Uplinks: guards, first call on warbots and a Bunker for the Uplinks it holds (see aiUplinks).
  if (S.victory === 'uplinks' || (S.summit && S.uplinks)) aiUplinks(p, lvl, counts); // (High Relay: its peak's Uplink, with any Victory)
  if (P.defWant && S.time < P.defWant.until && (counts[P.defWant.type] || 0) < P.defWant.n) plan = [[P.defWant.type, P.defWant.n]].concat(plan);
  // A Barracks behind the front when the army it gathers has outgrown the garrisons there (aiBarracks).
  if (smart) aiBarracks(p, lvl, me, counts);
  aiCarriers(p, lvl, me, counts); // (Troop Carriers: Commander and Warlord)
  aiAssault(p); // (an armored train's assault run beside a march: Commander and Warlord)
  aiMend(p, lvl, me, counts); // (a field Repair Station behind the front, and hurt warbots pulled out sooner: Warlord)
  if (aiSharp(p) && stationsOf(me).length >= AI_MEND.most) { counts.repair = Math.max(counts.repair || 0, AI_MEND.most); plan = plan.filter(([t]) => t !== 'repair'); } // (never a third, one an enemy gun reaches counted too)
  if (P.mendWant && S.time < P.mendWant.until && (counts.repair || 0) < Math.min(P.mendWant.n, AI_MEND.most)) plan = [['repair', Math.min(P.mendWant.n, AI_MEND.most)]].concat(plan);
  const barWant = !!(P.barWant && S.time < P.barWant.until && (counts.barracks || 0) < P.barWant.n);
  if (barWant) plan = [['barracks', P.barWant.n]].concat(plan);
  // No Cement Works: Cement builds nearly everything (and every road), so one comes first, even
  // past the usual limit on sites.
  const cementStarved = !me.some((b) => b.type === 'kiln');
  let siteCap = maxSites;
  if (cementStarved) { plan = [['kiln', 1]].concat(plan); siteCap = maxSites + 1; }
  const outSite = me.some((b) => b.type === 'outpost' && !b.built && !b.fw); // (fw: one by a mast across the water, waiting for its Ferry, holds up nothing at home: ttyPostTick)
  if (P.short.length && !outSite && S.time - (P.lastExpand || -99) > 40) plan = [['outpost', (counts.outpost || 0) + 1]].concat(plan);
  // Domination: land wins the game, so an Outpost every so often (once the colony runs), wherever it claims most.
  else if (S.victory === 'domination' && !outSite && S.time > 240 && S.time - (P.lastExpand || -99) > 50) plan = [['outpost', (counts.outpost || 0) + 1]].concat(plan);
  // Uplinks: an Outpost every 40 seconds or so on the way to the nearest free Uplink, while they bring it nearer
  // (two that don't, and it waits three minutes: one across the sea or past a rival may be out of reach for now).
  else if (S.victory === 'uplinks' && !outSite && S.time > 180 && S.time - (P.lastExpand || -99) > 40 && S.time >= (P.upWait || 0)) {
    const gap = aiUplinkGap(p);
    if (P.upGapT !== undefined && (P.lastExpand || -99) > P.upGapT) P.upMiss = gap < P.upGap - 1 ? 0 : (P.upMiss || 0) + 1;
    P.upGap = gap; P.upGapT = S.time;
    if (P.upMiss >= 2) { P.upMiss = 0; P.upWait = S.time + 180; }
    else if (gap < Infinity) plan = [['outpost', (counts.outpost || 0) + 1]].concat(plan);
  }
  // (Sovereign facing a turtle: it out-expands it, an Outpost to the free fields every so often and a site more: aiSovereign)
  // (Sovereign: a second Bot Foundry from AI_SOV.foundry2 s, so one strike on it doesn't end its army)
  if (aiSovereign(p) && S.time >= AI_SOV.foundry2 && (counts.foundry || 0) < 2) plan = [['foundry', 2]].concat(plan);
  if (aiTurtled(p)) { siteCap++; if (!outSite && aiSovExpand(p) && !(plan[0] && plan[0][0] === 'outpost')) plan = [['outpost', (counts.outpost || 0) + 1]].concat(plan); }
  // Missiles are expensive, so the AI saves up for them (see aiMissilePlan): while it is saving,
  // the building it saves for goes first and nothing else that costs Alloy or Chips is started.
  // (A site of that kind already going up is the one being saved for, not a reason for one more: asking for
  // "one more" every time left some rivals with several Missile Factories, or many Silos.)
  const sieging = aiSiege(p, me);
  const saving = few ? null : aiMissilePlan(p, me, counts, kinds, workers, staffed);
  const railSaving = aiRailSaving(P); // (saving for a railway on Long haul: aiRail)
  if (saving) plan = [[saving, (counts[saving] || 0) + (me.some((b) => b.type === saving && !b.built) ? 0 : 1)]].concat(plan);
  // (An Architect's doesn't wait for a free site either: with both sites always taken it stood in the queue for minutes.)
  if (saving && (st.missiles || sieging) && !me.some((b) => b.type === saving && !b.built)) siteCap = Math.max(siteCap, maxSites + 1);
  if (needArmory) plan = [['armory', 1]].concat(plan);
  // Workers no longer haul, so spare ones go to work: another gatherer for the scarcest raw good.
  if (S.time > 150 && workers - staffed >= 4 && canStaffMore) {
    const have = playerGoods(p);
    const g = ['harvester', 'quarry', 'mine', 'tap'].filter((t) => (counts[t] || 0) < 3 && (have[RES[BDEFS[t].gather].good] || 0) < 8)
      .sort((a, c) => (have[RES[BDEFS[a].gather].good] || 0) - (have[RES[BDEFS[c].gather].good] || 0));
    if (g.length) plan = [[g[0], (counts[g[0]] || 0) + 1]].concat(plan);
  }
  // Crystal running low with clusters left on our land: another Crystal Tap first (up to AI_CRYSTAL_TAPS of them), even
  // with every worker busy, and it gets a worker before the rest (see where it's placed). With one Tap at work the Fabs
  // burned Crystal twice as fast as it came in while clusters lay untouched on its land.
  const tapSite = me.some((b) => b.type === 'tap' && !b.built);
  const tapsFirst = crLow && !few && !tapSite && (counts.tap || 0) < AI_CRYSTAL_TAPS && (inLand[R_CRYSTAL] || 0) >= 2;
  if (tapsFirst) plan = [['tap', (counts.tap || 0) + 1]].concat(plan);
  // A Harvester site only counts once its materials are in: one waiting for Fiber never gets any. Nor does a
  // Harvester down to its last couple of stalks (a few regrow round a cut-out grove, enough to look busy but not to
  // keep the Smelters going). Only stalks it can cut now count (aiGathers: ripe, on our side, out of enemy guns):
  // counting the ones still growing, or the rival's across the border, a Harvester said "No stalk groves left in
  // reach" while it counted four to eight, no new one went up, and Fiber sat at 0 for many minutes.
  const cutting = me.some((b) => b.type === 'harvester' &&
    (b.built ? aiGathers(b, 3) : sumValues(b.stock) >= sumValues(BDEFS.harvester.cost)));
  const fiberLow = !cutting || playerGoods(p).fiber < 4;
  // With none cutting, a new Harvester goes first; and with none on the way either, past the usual limit on sites:
  // sites waiting for Alloy could otherwise hold every place while the Smelters wait for the Fiber to make it.
  const fiberStarved = !cutting && !me.some((b) => b.type === 'harvester' && !b.built);
  // The same for Ore and Crystal once the Bot Foundry stands: with no Mine (or no Crystal Tap) at work, none on the way
  // and next to none in store, one goes first, past the usual limit (`starved`). Sites stuck where the colony's robots
  // won't go (a road to pave across ground where they were just shot, see noteDanger) could hold every place for ten
  // minutes and more while the last field ran dry: no Alloy or no Chips, so the Bot Foundry made nothing, and both
  // rivals sat at 0 Chips with a few warbots each until the clock ran out. (On the way: a site placed in the last
  // 150 s, or one a road reaches, and not one that has stood unsafe with nothing coming for AI_HOT_SITE.brief s, see
  // aiHotSites: a road to it says nothing when the haulers won't take that road. The opening, before the Foundry, goes
  // as it always has.)
  const haveG = playerGoods(p);
  // (Ore running dry, oreLow: a Mine on fresh Ore is starved for too, with one still at work on the last of a field.)
  const starved = !me.some((b) => b.type === 'foundry' && b.built) ? [] : ['mine', 'tap'].filter((t) => (haveG[RES[BDEFS[t].gather].good] || 0) < 4 &&
    !me.some((b) => b.type === t && (b.built ? (t !== 'mine' || !oreLow) && aiGathers(b) : (S.time - b.born < 150 || !b.unlinked) && !aiHotStalled(P, b) && !aiTiMine(b))));
  // A link of the chain that makes robots lost once it had stood (its Smelter, Chip Fab or Bot Foundry, wrecked by a raid
  // or the Murmur, with no site going up for it): put back first, past the usual limit on sites, and given a worker
  // first, as a starved Mine is. (The Hollow, Scarce, seed 25: the Murmur wrecked a colony's Foundry, Fab and Smelters
  // at 25 minutes, an Outpost and a Refinery waiting for goods held both its sites, and it never made a robot again.)
  if ((P.opened || (!smart && S.time > AI_EASY_OPENING * 2)) && !few) for (const t of ['smelter', 'fab', 'foundry']) if (!me.some((b) => b.type === t)) starved.push(t);
  // A chain too thin for what it makes (AI_THIN): past the opening, Fiber under AI_THIN.fiber with fewer Harvesters cutting
  // than AI_THIN.harvesters, another Harvester; the Smelters waiting for Ore with fewer Mines at work
  // than AI_THIN.mines a Smelter, and Ore left in its land, another Mine; Ore piling up past AI_THIN.ore with every
  // Smelter busy, another Smelter; Crystal piling up past AI_THIN.crystal with every Chip Fab busy, another Fab; Crystal running low (crLow) with fewer Taps at work than its Chip Fabs and one, and
  // Crystal left in its land, another Tap: each goes first, past the usual limit on sites, as a starved one does. (The
  // economy audit of Nov 26 2026, Long haul: rivals ran one Mine and one Smelter for most of a 40-minute game, 3 to 5 Ore
  // a minute, with hundreds of Ore in their own land, while a Reactor's, a Terminal's and Outposts' sites held both
  // their places; the Foundry and the Chip Fab sat "Waiting for Alloy", and the Chips ran out for want of Alloy.)
  // (A Settler, which has no opening of the kind (P.opened), widens its chain too once a war has run past
  // AI_THIN.easy (half an hour): on Standard seed 7 two Settlers ran one Smelter each for 75 minutes, Ore piling up by them, their
  // Foundries "Waiting for Alloy" or "Chip", armies of 5 to 15 that never pulled apart, and the game was never decided.)
  if ((P.opened || (!smart && S.mode !== 'colony' && S.time >= AI_THIN.easy)) && !few && S.time >= AI_THIN.at && me.some((b) => b.type === 'foundry' && b.built)) {
    const built = (t) => me.filter((b) => b.type === t && b.built), site = (t) => me.some((b) => b.type === t && !b.built && !aiTiMine(b));
    const smelters = built('smelter'), mining = built('mine').filter((b) => aiGathers(b, AI_ORE_FIELD)).length;
    const oreWait = smelters.some((b) => /^Waiting for Ore/.test(b.status || ''));
    if (oreWait && (haveG.ore || 0) < 4 && mining < Math.min(AI_THIN.minesMax, smelters.length * AI_THIN.mines) && !site('mine') &&
        (inLand[R_ORE] || 0) >= 2 && !starved.includes('mine')) starved.push('mine');
    if ((haveG.ore || 0) >= AI_THIN.ore && smelters.length < AI_THIN.smelters && !site('smelter') &&
        smelters.every((b) => /^Working|^Output full/.test(b.status || '')) && !starved.includes('smelter')) starved.push('smelter');
    const cutters = built('harvester').filter((b) => aiGathers(b, 3)).length;
    if ((haveG.fiber || 0) < AI_THIN.fiber && cutters < AI_THIN.harvesters && !site('harvester') && !starved.includes('harvester')) starved.push('harvester');
    const fabs = built('fab');
    if ((haveG.crystal || 0) >= AI_THIN.crystal && fabs.length && fabs.length < AI_THIN.fabs && !site('fab') &&
        fabs.every((b) => /^Working|^Output full/.test(b.status || '')) && !starved.includes('fab')) starved.push('fab');
    const tapping = built('tap').filter((b) => aiGathers(b)).length;
    if (crLow && tapping < Math.min(AI_CRYSTAL_TAPS, built('fab').length + 1) && !site('tap') && (inLand[R_CRYSTAL] || 0) >= 2 && !starved.includes('tap')) starved.push('tap');
    // (Commander and Warlord: the Cement run dry, Stone piling up, every Cement Works busy: another, AI_THIN.kilns at most.
    // Late in the Long haul games the Armory and every site stood "Waiting for Cement" with 20 to 30 Stone in store.)
    const kilns = built('kiln');
    if (diffAtLeast('hard') && S.mode !== 'colony' && (haveG.cement || 0) < 4 && (haveG.stone || 0) >= AI_THIN.stone && kilns.length && kilns.length < AI_THIN.kilns &&
        !site('kiln') && kilns.every((b) => /^Working|^Output full/.test(b.status || '')) && !starved.includes('kiln')) starved.push('kiln');
  }
  // Fewer than two Mines with 40 Ore or more to dig, none coming and Ore left on its land: a Mine on Ore goes first.
  const oreThin = aiSharp(p) && P.opened && !few && S.time >= 900 && !noMine && (haveG.ore || 0) < AI_DRY.have && me.some((b) => b.type === 'foundry' && b.built) && (inLand[R_ORE] || 0) >= 2 && aiOreMines(p, me) < 2 && !me.some((b) => b.type === 'mine' && !b.built && aiOreAt(p, b) > 0 && !aiHotStalled(P, b));
  if (oreThin && !starved.includes('mine')) starved.push('mine');
  // Out of Crystal or Ore with nowhere on its land to dig any (aiDryUp): an Outpost by the nearest safe field, past the limit too.
  // (Not while a link of its chain is missing or wanted, nor with every place taken; it comes after the rest of `starved`.)
  const links = ['smelter', 'fab', 'foundry'];
  const dryOut = !few && P.noDig && P.digOk && !aiDigSite(P) && S.time - (P.digSiteT ?? -999) > AI_DRY.every && siteCount(p) < MAX_SITES &&
    links.every((t) => me.some((b) => b.type === t && b.built)) && !starved.some((t) => links.includes(t));
  if (dryOut && !starved.includes('outpost')) starved.unshift('outpost');
  // Recover charging as a critical link even when other construction occupies the normal slots.
  const replaceCharger = needsCharge && !counts.charger;
  if (replaceCharger) starved.push('charger');
  for (const t of starved) plan = [[t, (counts[t] || 0) + 1]].concat(plan);
  if (starved.length) siteCap = Math.max(siteCap, sites + 1);
  if (!cutting) plan = [['harvester', (counts.harvester || 0) + 1]].concat(plan);
  if (fiberStarved) siteCap = Math.max(siteCap, maxSites + 1) + (cementStarved ? 1 : 0);
  // (With none cutting, a Harvester site gets its Fiber and Cement first: on Standard 11 an Architect's waited behind a
  // Deep Core's, an Airfield's and a Reactor's for ten minutes, Fiber in storage, and its Smelters and Mines with it.)
  if (!cutting) for (const b of me) if (b.type === 'harvester' && !b.built && !b.prio) { b.prio = 'high'; b.sitePrio = 1; }
  // (Crystal running out: the Terminal that buys more doesn't wait for a free site either. It waited minutes behind
  // Outposts and Mines while the last Crystal went, and with no Chips left there was no Road Train to serve it.)
  if (tradeFirst) siteCap = Math.max(siteCap, maxSites + 1);
  // (aiSharp, AI_CHARGE: a Fuel Station for every so many robots that charge at one, before the rest of its plan.)
  let chargeFirst = false;
  if (aiSharp(p) && !few && P.opened && S.time >= AI_CHARGE.from && counts.charger && !me.some((b) => !b.built && b.type === 'charger') && (counts.charger < 2 || !P.fuelShort)) {
    let n = 0; for (const u of S.bots) if (!u.dead && u.owner === p && !isArmy(u) && !BOTS[u.type].truck && !BOTS[u.type].rail && !BOTS[u.type].sea && !BOTS[u.type].air) n++;
    if (counts.charger < Math.min(AI_CHARGE.most, Math.ceil(n / AI_CHARGE.per))) { plan = [['charger', counts.charger + 1]].concat(plan); chargeFirst = true; } // (one place past the limit, its own: `own` below)
  }
  // Fuel first when it runs low: with the Fuel Stations dry every robot slows to a crawl, and everything else with
  // it. A Bio Farm (or an Oil Pump where there's oil on our land), and an Oil Pump with no Refinery gets one.
  // (Low for half a minute, not a dip; never while a Bio Farm still waits for its Agribot; at most a Bio Farm for
  // every 15 robots and two more.)
  const fuelNow = playerGoods(p).fuel || 0;
  const fuelSite = me.some((b) => !b.built && (b.type === 'farm' || b.type === 'pump' || b.type === 'refinery') &&
    !(aiSharp(p) && S.time - b.born > 180 && (b.stock.alloy || 0) + (b.inc.alloy || 0) < (siteCost(b).alloy || 0))); // (aiSharp: not one still short of its Alloy after three minutes)
  P.fuelLow = fuelNow < 6 ? (P.fuelLow ?? S.time) : undefined;
  P.fuelDry = P.fuelLow !== undefined && S.time - P.fuelLow > AI_FUEL_DRY && !aiFuelSource(p, me);
  // Fuel sized to its robots (AI_FUEL): short of it, another Fuel maker of whatever kind it can use.
  const fuelBots = S.bots.reduce((n, u) => n + (!u.dead && u.owner === p && !isArmy(u) ? 1 : 0), 0);
  const fuelRate = goodRates(p).fuel, fuelNeed = fuelBots * AI_FUEL.perBot;
  const stationDry = me.some((b) => b.built && BDEFS[b.type].charger && BDEFS[b.type].charger.fuel && !(b.stock.fuel > 0) && (b.energy || 0) < 5);
  if (smart && S.time > AI_FUEL.from && stationDry && fuelNow < Math.max(6, fuelBots * AI_FUEL.stock) && fuelRate.made < Math.max(fuelNeed, fuelRate.used)) P.fuelShortAt = P.fuelShortAt ?? S.time;
  else if (fuelNow >= Math.max(12, 2 * fuelBots * AI_FUEL.stock) || fuelRate.made >= 1.25 * fuelNeed) P.fuelShortAt = undefined;
  P.fuelShort = P.fuelShortAt !== undefined && S.time - P.fuelShortAt > AI_FUEL.short;
  if (P.fuelShort) {
    const siteOf = (t) => me.some((b) => !b.built && b.type === t); // (one site of each kind at a time)
    const foundry = me.some((b) => b.built && b.type === 'foundry');
    const pumps = me.filter((b) => b.built && b.type === 'pump' && !pumpDry(b)).length;
    const add = [];
    if (foundry && (pumps || (aiSharp(p) && (playerGoods(p).crude || 0) >= AI_FUEL_AHEAD.crude)) && !counts.refinery && !siteOf('refinery')) add.push(['refinery', 1]); // (aiSharp: for Crude in store too, its Pump run dry)
    if (foundry && counts.refinery && !pumps && !siteOf('pump') && (counts.pump || 0) < AI_FUEL.pumps) add.push(['pump', (counts.pump || 0) + 1]); // (a Refinery with no pump at work: one on a seep)
    const farmWaiting = me.some((b) => b.built && b.type === 'farm' && !b.paused && !b.staff && !(aiSharp(p) && (b.depleted || aiShut(b))));
    if (!aiNoCrops(p) && !farmWaiting && !siteOf('farm') && (counts.farm || 0) < 1 + Math.ceil(fuelBots / AI_FUEL.farmBots)) add.push(['farm', (counts.farm || 0) + 1]);
    if (siteOf('pump')) { /* (one at a time) */ } else if (foundry && counts.refinery && pumps && (counts.pump || 0) < AI_FUEL.pumps) add.push(['pump', (counts.pump || 0) + 1]);
    else if (foundry && !counts.pump) add.push(['pump', 1]);
    plan = add.concat(plan);
  }
  // (aiSharp: before it is short, AI_FUEL_AHEAD.)
  const crudeIdle = aiSharp(p) && (playerGoods(p).crude || 0) >= AI_FUEL_AHEAD.crude && !counts.refinery;
  let fuelRush = false;
  if (aiSharp(p) && !few && P.opened && S.time > AI_FUEL_AHEAD.from) {
    const burn = Math.max(fuelNeed, fuelRate.used) - fuelRate.made, store = fuelNow + me.reduce((n, b) => n + (b.built && BDEFS[b.type].charger ? b.stock.fuel || 0 : 0), 0);
    const mins = burn > 0 ? store / burn : Infinity;
    P.fuelAhead = mins < (P.fuelAhead ? AI_FUEL_AHEAD.off : AI_FUEL_AHEAD.mins) ? 1 : 0;
    const foundry = me.some((b) => b.built && b.type === 'foundry');
    const siteOf = (t) => me.some((b) => !b.built && b.type === t); // (one site of each kind at a time)
    if (P.fuelAhead) {
      const pumps = me.some((b) => b.built && b.type === 'pump' && !pumpDry(b)), add = [];
      if (foundry && !counts.refinery && (pumps || crudeIdle)) add.push(['refinery', 1]);
      if (!aiNoCrops(p) && !siteOf('farm') && !me.some((b) => b.built && b.type === 'farm' && !b.paused && !b.staff && !b.depleted && !aiShut(b)) && (counts.farm || 0) < 1 + Math.ceil(fuelBots / AI_FUEL.farmBots)) add.push(['farm', (counts.farm || 0) + 1]);
      if (foundry && !crudeIdle && !pumps && !siteOf('pump') && (counts.pump || 0) < AI_FUEL.pumps) add.push(['pump', (counts.pump || 0) + 1]);
      plan = add.concat(plan);
      if (add.length && mins < AI_FUEL_AHEAD.rush) fuelRush = true; // (one place past the limit, its own: `own` below)
    }
  } else if (P.fuelAhead) P.fuelAhead = 0;
  // Lean on Fuel (AI_FUEL.lean): short of it for minutes with no Fuel maker going up, it makes do with fewer robots
  // until Fuel recovers (see the Foundry and aiScrap below).
  // (Over once Fuel has been back in store, its Fuel Stations' too, for AI_FUEL.leanOff s: once it makes enough for the
  // robots it kept, it isn't short any more, but making Workers again then had it recycle them again a few minutes later.)
  const fuelBack = fuelNow + me.reduce((n, b) => n + (b.built && BDEFS[b.type].charger ? b.stock.fuel || 0 : 0), 0) >= Math.max(12, 2 * fuelBots * AI_FUEL.stock);
  P.fuelBackAt = P.fuelLeanAt !== undefined && fuelBack ? P.fuelBackAt ?? S.time : undefined;
  if (!smart || (P.fuelBackAt !== undefined && S.time - P.fuelBackAt > AI_FUEL.leanOff)) { P.fuelLeanAt = undefined; P.fuelBackAt = undefined; }
  else if (P.fuelShort && !fuelSite && S.time - P.fuelShortAt > AI_FUEL.short + AI_FUEL.lean) P.fuelLeanAt = P.fuelLeanAt ?? S.time;
  const fuelLean = P.fuelLeanAt !== undefined && !few;
  if (P.fuelLow !== undefined && S.time - P.fuelLow > 30 && !fuelSite && S.time > 60) {
    const pumped = me.some((b) => b.built && b.type === 'pump' && !pumpDry(b));
    const farmWaiting = me.some((b) => b.built && b.type === 'farm' && !b.paused && !b.staff && !(aiSharp(p) && (b.depleted || aiShut(b))));
    const robots = S.bots.reduce((n, u) => n + (!u.dead && u.owner === p && !isArmy(u) ? 1 : 0), 0);
    const foundry = me.some((b) => b.built && b.type === 'foundry'); // (oil costs Alloy: the Foundry's comes first)
    // (In the Hollow oil is the only Fuel: Crude waiting for a Refinery gets one, Foundry or not; see oilFirst.)
    const add = (pumped || (aiNoCrops(p) && (playerGoods(p).crude || 0) >= AI_OIL_CRUDE)) && !counts.refinery && (foundry || aiNoCrops(p)) ? [['refinery', 1]] : [];
    if (aiNoCrops(p)) { if (!add.length && foundry && (counts.pump || 0) < 3) add.push(['pump', (counts.pump || 0) + 1]); } // (no farms underground: oil it is)
    else {
      if (!add.length && !farmWaiting && (counts.farm || 0) < 2 + Math.ceil(robots / 15)) add.push(['farm', (counts.farm || 0) + 1]);
      if ((!add.length || add[0][0] === 'farm') && !counts.pump && foundry) add.push(['pump', 1]); // (one Oil Pump, where there's oil)
    }
    plan = add.concat(plan);
    if (fuelNow < 3) siteCap = Math.max(siteCap, maxSites + 1);
  }
  // An oil bloc: with AI_FUEL_TANK_PUMPS Oil Pumps at work and a Refinery built, a Fuel Tank by them, touching the
  // Refinery where it can (AI_FEED): it feeds the Refinery Crude and stores its Fuel, and Tankers fill up there. First in
  // the plan (it's cheap): a pump runs dry in a few minutes, so a tank left for later comes too late.
  if (!counts.fueltank && me.filter((b) => b.built && b.type === 'pump' && !pumpDry(b)).length >= AI_FUEL_TANK_PUMPS && me.some((b) => b.built && b.type === 'refinery') && me.some((b) => b.built && b.type === 'foundry')) plan = [['fueltank', 1]].concat(plan);
  // With Fiber nearly gone (no Harvester at work, or construction waiting for it), the Smelters
  // stop burning it until there's some to spare. Construction waits for it at a site that is short of it, and
  // before there is a site at all: none is started without the Fiber in storage (P.fiberWait, set below), and a
  // busy Smelter burned every Fiber the Harvesters cut, so a colony could go many minutes unable to start a
  // Harvester, a Mine or an Outpost.
  const fiberNow = playerGoods(p).fiber;
  // ...and while Crystal runs low with Alloy piling up (no Chips to make robots with, so nothing to spend it on), they
  // rest too, until it's down to half: the Alloy in hand buys Crystal at the Trade Terminal (a made good for a raw one,
  // at three-quarters of its worth), and their workers go to the Taps. (Crystal-starved colonies used to sit on 60 to 90 Alloy.)
  const alloyNow = playerGoods(p).alloy || 0, resting = me.some((b) => b.alloyRest);
  const alloyPile = !few && crLow && alloyNow >= (resting ? AI_ALLOY_PILE / 2 : AI_ALLOY_PILE);
  const sitesWantFiber = S.time - (P.fiberWait ?? -99) < 8 || me.some((b) => !b.built && !b.unlinked && !aiHotStalled(P, b) && (siteCost(b).fiber || 0) > (b.stock.fiber || 0) + (b.inc.fiber || 0)); // (a site no road reaches yet can't take any)
  // A Smelter already loaded with a batch (its Ore and Fiber in its hopper, which playerGoods doesn't count) finishes
  // what it holds while the colony is out of Alloy, but takes in nothing more (b.drain, see needsOf): that Fiber is
  // no use to a site, and resting on it, a colony sat at 0 Alloy for 45 minutes with six Ore and six Fiber in its only
  // Smelter, its Foundry waiting and its army unarmed (the rival-persistence audit of Nov 27 2026, Standard 11, Settler).
  const inp = BDEFS.smelter.inp;
  for (const b of me) {
    if (b.type !== 'smelter' || !b.built) continue;
    if (alloyPile) { if (!b.paused) { setPaused(b, true); b.alloyRest = true; } delete b.drain; continue; }
    if (b.alloyRest) { delete b.alloyRest; if (b.paused) setPaused(b, false); }
    const loaded = (b.stock.ore || 0) >= inp.ore && (b.stock.fiber || 0) >= inp.fiber;
    const rest = fiberNow < 3 && (!cutting || sitesWantFiber);
    // (Back to work once there's some to spare, Harvester or not: with none cutting it used to stay off while the
    // Fiber a cut-out grove still gave piled up, and the Bot Foundry's site waited minutes for its Alloy.)
    const wake = cutting ? fiberNow >= 6 || !sitesWantFiber : fiberNow >= 6 && !sitesWantFiber;
    // (Resting for the Fiber: going off now, or kept off until there are 6; not one triage rested, see below.)
    const forFiber = rest || ((b.paused || b.drain) && !wake && !(P.triage && P.triage.includes(b.id)));
    if (forFiber && loaded && alloyNow < BDEFS.smelter.make.alloy) { b.drain = true; if (b.paused) setPaused(b, false); continue; }
    if (b.drain) { delete b.drain; if (!wake) { setPaused(b, true); continue; } } // (its batch done: it rests again)
    if (rest) { if (!b.paused) setPaused(b, true); }
    else if (b.paused && wake) setPaused(b, false);
  }
  // A Smelter short of an input that lies ready to fetch gets it first (its own High, b.aiHot), until 4 are held or coming.
  // (Its own High comes off again when the rivals' level drops below Warlord too.)
  const smeltFirst = aiSharp(p) && S.time >= 900;
  if (smeltFirst || me.some((b) => b.type === 'smelter' && b.aiHot)) {
    const ready = (g) => me.some((b) => b.built && (b.type === 'mine' || b.type === 'harvester' || BDEFS[b.type].store) && !shunned(b) && supplyOf(b, g) >= 2), oreR = ready('ore'), fibR = ready('fiber');
    for (const b of me) {
      if (b.type !== 'smelter' || !b.built) continue;
      const lack = (g) => (b.stock[g] || 0) + (b.inc[g] || 0) < 4, o = lack('ore'), f = lack('fiber');
      const hot = smeltFirst && !few && !b.paused && !b.cut && !b.drain && (b.staff || b.staffInc || b.benched) && (o || f) && (!o || oreR) && (!f || fibR);
      if (hot && !b.prio) { b.prio = 'high'; b.aiHot = 1; }
      else if (!hot && b.aiHot) { if (b.prio === 'high') delete b.prio; delete b.aiHot; }
    }
  }
  // Goods held back for a key building we can't afford yet: nothing that needs them starts first.
  const held = new Set();
  // Defences come first once the colony is running: the first Pulse Turret, then a Repair Station.
  // In a Nuclear race the Reactor and Nuclear Silo get the same treatment: the race is the point.
  // More Pulse Turrets as the game goes on: one more every so often, up to its doctrine's number (aiFort; a
  // Turtle starts early and builds most).
  // (The Murmur cut the power at one of our buildings lately, with no gun over it: one Pulse Turret more, beside it: see aiMurCut.)
  const defAt = AI_DEFENCE_AT * (st.turrets ? 0.5 : 1);
  const turretsWanted = Math.min(FT.turrets, 1 + Math.floor(Math.max(0, S.time - defAt) / FT.every)) + (aiMurCut(P) ? 1 : 0);
  const defence = (type) => (S.mode !== 'colony' || !!S.horde) && (type === 'turret' ? (counts.turret || 0) < turretsWanted : type === 'keep' ? (counts.keep || 0) < wantKeeps : !counts[type]) &&
    ((type === 'turret' && S.time > AI_DEFENCE_AT * (st.turrets ? 0.5 : 1)) || (type === 'repair' && counts.turret && S.time > AI_DEFENCE_AT + 120) ||
     (nukeOn() && (type === 'reactor' || type === 'nukesilo')) || (type === airGun && enemyAir && (counts[airGun] || 0) < 2) || (type === 'pdturret' && !!S.space && (counts.pdturret || 0) < aiPDs(p)) ||
     (type === 'keep' && wantKeeps > 0));
  // Only Fuel Stations charge robots: the first one comes before anything else.
  // Flak once a rival has aircraft: two Flak Guns by the Command Base (and Ammo to feed them).
  // (Out in space: Gunships, or a rival's Launch Pad from AI_SPACE.pd, and Point-Defence in the Flak Gun's place.)
  const airGun = S.space ? 'pdturret' : 'flak';
  const lanterns = !!S.horde && !!S.horde.lan && ((counts.turret || 0) > 0 || hordeLanternNext() - S.horde.n <= 1); // (Horde: Lanterns announced, which only Flak Guns stop (LANTERN): after its first Pulse Turret, or when one comes next)
  const enemyAir = S.space ? S.bots.some((u) => !u.dead && foes(u.owner, p) && BOTS[u.type].gunship) || (S.time >= AI_SPACE.pd && S.buildings.some((b) => !b.dead && b.built && b.owner >= 0 && foes(b.owner, p) && BDEFS[b.type].pad)) : S.bots.some((u) => !u.dead && foes(u.owner, p) && BOTS[u.type].air) ||
    S.buildings.some((b) => !b.dead && b.built && b.owner >= 0 && foes(b.owner, p) && BDEFS[b.type].airfield) || lanterns;
  if (enemyAir && (S.mode !== 'colony' || lanterns) && (counts[airGun] || 0) < 2 && !plan.some(([t]) => t === airGun)) plan = [[airGun, 2]].concat(plan); // (a copy: AI_PLAN is shared)
  // The first Flak Gun doesn't wait for a free site (nothing else goes past the usual limit for it).
  const flakFirst = enemyAir && (S.mode !== 'colony' || lanterns) && !counts[airGun], capBefore = Math.max(siteCap, maxSites + 1);
  if (flakFirst) siteCap = Math.max(capBefore, sites + 1);
  // Uplinks: the Bunker for an Uplink it holds goes first, past the usual limit on sites, once they're nearly online.
  // (High Relay: the guns on the peak's top too, aiPeakGun, as soon as it is held.)
  const upType = P.defWant && P.defWant.up ? P.defWant.type : 'bunker';
  const upFirst = !!(P.defWant && P.defWant.up && S.time < P.defWant.until && (S.time >= UPLINK.online - 60 || P.defWant.gun) && (counts[upType] || 0) < P.defWant.n);
  if (upFirst) { siteCap = Math.max(siteCap, capBefore, sites + 1); plan = [[upType, P.defWant.n]].concat(plan); }
  // A Mortar Pit against a rival's blob (P.defWant.blob, see aiBlob) doesn't wait for a free site either, and goes up as
  // soon as the Cement is there (its Alloy delivered to the site): waiting, it waited behind the Mines and Outposts. (So
  // does one behind The Redoubt's ramp heads, P.defWant.hill: aiHillPits.)
  const blobFirst = !!(P.defWant && (P.defWant.blob || P.defWant.hill) && S.time < P.defWant.until && (counts.mortar || 0) < P.defWant.n);
  if (blobFirst) siteCap = Math.max(siteCap, capBefore, sites + 1);
  // The late game of a Nuclear race (AI_MEGA.reactorAt on): with Uranium in hand or a Mine on a deposit and no Reactor,
  // the Reactor goes first, past the usual limit on sites (see aiUranium). Tenth in the plan it waited behind every
  // Outpost, Mine and Harvester the colony wanted, with its price in hand, and in most games never went up.
  const reactorFirst = nukeOn() && S.mode !== 'colony' && S.time >= (aiSharp(p) && aiNukeFly(p) ? AI_NUKE.from : AI_MEGA.reactorAt) && !counts.reactor &&
    (goodTotal(p, 'uranium') > 0 || me.some((b) => b.type === 'mine' && reachableRes(b.x, b.y, BDEFS.mine.radius, R_URANIUM) > 0));
  const nukeFirst = aiSharp(p) && aiNukeFly(p) && !few && S.time >= AI_NUKE.from && counts.reactor && !counts.nukesilo && P.megaPick !== 'lance' && P.megaPick !== 'sunder' && aiUraniumAll(p, me) >= 2 * AI_NUKE.siloAt; // (AI_NUKE)
  if (nukeFirst) { siteCap = Math.max(siteCap, capBefore, sites + 1); plan = [['nukesilo', 1]].concat(plan); }
  if (reactorFirst) { siteCap = Math.max(siteCap, capBefore, sites + 1); plan = [['reactor', 1]].concat(plan); }
  const key = (type) => (type === 'charger' && !counts.charger) || type === 'foundry' || type === 'harvester' || type === 'quarry' || (type === 'kiln' && (playerGoods(p).cement || 0) < 3) || defence(type) ||
    (P.defWant && P.defWant.type === type && S.time < P.defWant.until) ||
    (type === 'outpost' && P.short.length > 0) || (type === 'tap' && tapsFirst);
  // One site at a time (an Easy rival): from AI_EASY_OPENING on, until its Bot Foundry is under way, the plan's opening
  // (AI_OPENING) comes before every other ask. Expansion Outposts, a spare gatherer and the Ammo Plant took the only slot
  // first, the Outposts then waited minutes for their roads, and most Easy rivals never built a Smelter or a robot.
  // (Its first minutes go as they always have: with the opening first from the start it had its Foundry as soon as a
  // Normal rival and beat one in half its games.)
  // Oil first (the Hollow, where oil is the only Fuel): with an Oil Pump at work, or Crude in storage, and no Refinery,
  // the Refinery comes before anything else after the opening, and is started as soon as the Cement is there, its
  // Alloy delivered first (defenceNow below). Waiting for its whole price in storage, it waited for good: the Bot
  // Foundry turned every bit of Alloy into robots, and colonies ran on no Fuel from minute 4 to minute 19.
  const oilFirst = aiNoCrops(p) && !counts.refinery &&
    (me.some((b) => b.built && b.type === 'pump' && !pumpDry(b)) || (playerGoods(p).crude || 0) >= AI_OIL_CRUDE);
  if (oilFirst) plan = [['refinery', 1]].concat(plan);
  if (maxSites === 1 && !counts.foundry && S.mode !== 'colony' && S.time >= AI_EASY_OPENING) plan = AI_OPENING.concat(plan);
  // The opening (Medium and up): until each of its buildings has stood once (P.opened), AI_OPEN_FIRST comes before every
  // other ask, the Bot Foundry straight after the first Fuel Station: the colony lands with what it costs, and every
  // Worker it makes speeds up the rest. Tenth in the plan, its site waited behind Outposts toward what was short and
  // their long roads, spare gatherers, Bio Farms and the Ammo Plant, then for a Worker of its own once the buildings
  // before it had taken every one, and both rivals sat at their ten landing Workers for 10 to 15 minutes (on Long haul
  // most of all). (What it can't place yet, a Mine with no Ore on its land say, is passed over for the rest.)
  if (smart && !P.opened) {
    const built = {};
    for (const b of me) if (b.built) built[b.type] = (built[b.type] || 0) + 1;
    if (AI_OPEN_FIRST.every(([t, n]) => (built[t] || 0) >= n)) P.opened = S.time;
    else plan = AI_OPEN_FIRST.filter(([t, n]) => (counts[t] || 0) < n).concat(plan);
  }
  // The first Pulse Turret waits for its doctrine's time (a Warden's comes at half of it, and first once it is due):
  // as a plain plan entry it went up whenever the goods happened to be there, a Herald's three minutes in and a
  // Warden's a minute late, behind the Refinery and the rest of the plan.
  const firstTurret = (S.mode !== 'colony' || !!S.horde) && !counts.turret;
  if (firstTurret && st.turrets && S.time > defAt && counts.foundry) plan = [['turret', 1]].concat(plan);
  // (A Warden's next turrets, up to its six, go first too as each falls due: behind the plan's Mines, Outposts and Keep
  // it had two of the six it promises by 18 minutes.)
  else if (st.turrets && !firstTurret && (counts.turret || 0) < turretsWanted && counts.foundry && !me.some((b) => b.type === 'turret' && !b.built)) plan = [['turret', turretsWanted]].concat(plan);
  if (replaceCharger) plan = [['charger', 1]].concat(plan.filter(([type]) => type !== 'charger'));
  // (Its Research Lab and Refit Works go up past the usual cap on sites, upCap: one site of its own, nothing else with
  // it. Under the cap the Lab waited behind the colony's other sites and went up at 10 to 12 minutes, not 8.)
  const labWant = aiLabWant(p, me), worksWant = aiWorksWant(p, me), millWant = aiMillWant(p, me), coreWant = typeof aiCoreWant === 'function' && aiCoreWant(p, me), upCap = siteCap;
  if (labWant) plan = [['lab', 1]].concat(plan); // (the Upgrades setting on: one Research Lab, once it can spare it: AI_LAB)
  if (worksWant) plan = [['works', 1]].concat(plan); // (Upgrades on Full: one Refit Works: AI_REFIT)
  if (millWant) plan = [['platemill', 1]].concat(plan); // (the Titanium switch: one Plate Mill: AI_TI)
  if (coreWant) plan = [['coreworks', 1]].concat(plan); // (it has a Harrow's core: aiCore in js/deep.js)
  if ((labWant || worksWant || millWant || coreWant) && !me.some((b) => (b.type === 'lab' || b.type === 'works' || b.type === 'platemill' || b.type === 'coreworks') && !b.built)) siteCap = Math.max(siteCap, sites + 1);
  if (chargeFirst || fuelRush) siteCap = Math.max(siteCap, maxSites + 1); // (aiSharp: one place, theirs alone: `own`)
  const dryOnly = dryOut && starved.length === 1 && !cementStarved && !fiberStarved && !tradeFirst;
  if (sites < siteCap && !(aiSharp(p) && siteCount(p) >= MAX_SITES - (S.time - (P.nukeSlot ?? -999) < 25 ? 1 : 0))) { // (aiSharp: its megastructures' sites and the Outpost it digs from count to MAX_SITES too: placeSite would refuse)
    const spotMemo = {}; // (the spot searches share one map of road costs till a site goes down: aiFindSpot)
    if (dryOut) spotMemo.dry = 1; // (only the Outpost it digs from next is placed by the field: aiDryScore)
    for (const [type, want0] of plan) {
      const own = sites <= maxSites && ((chargeFirst && type === 'charger') || (fuelRush && (type === 'farm' || type === 'pump' || type === 'refinery')) ||
        (dryOnly && ((flakFirst && type === airGun) || (upFirst && type === 'bunker') || (blobFirst && type === 'mortar') || (reactorFirst && type === 'reactor') || (nukeFirst && type === 'nukesilo'))));
      if (sites >= upCap && type !== 'lab' && type !== 'works' && type !== 'platemill' && type !== 'coreworks' && !own) continue; // (the room made for the Lab, the Works, the Plate Mill or the Core Works: theirs alone)
      if (type === 'turret' && firstTurret && S.time <= defAt && !aiMurCut(P)) continue;
      const restoreCharge = type === 'charger' && replaceCharger;
      const hillPit = type === 'mortar' && blobFirst && !!P.defWant.hill; // (The Redoubt's hill, aiHillPits: before the extra sites for supply and its savings)
      if (few && !restoreCharge && (!AI_CHAIN.includes(type) || counts[type])) continue; // triage: only a missing link of the chain
      // Extra sites are for urgent supply only. Trade and a missing factory can qualify at the same time.
      if (sites >= maxSites && !hillPit && !own && (cementStarved || fiberStarved || starved.length || tradeFirst) &&
          !(cementStarved && type === 'kiln') && !(fiberStarved && type === 'harvester') &&
          !starved.includes(type) && !(tradeFirst && type === 'terminal')) continue;
      if (flakFirst && sites >= capBefore && type !== airGun && !restoreCharge) continue;
      if (upFirst && sites >= capBefore && type !== 'bunker' && !restoreCharge) continue;
      if (blobFirst && sites >= capBefore && type !== 'mortar' && !restoreCharge) continue;
      if (reactorFirst && sites >= capBefore && type !== 'reactor' && !restoreCharge) continue;
      if (nukeFirst && sites >= capBefore && type !== 'nukesilo' && !restoreCharge) continue;
      if (S.mode === 'colony' && !S.horde && BDEFS[type].war) continue; // (Horde: guns and Ammo, against the waves)
      // One more Fuel Station for every four Outposts as the colony spreads out, and a Bio
      // Farm for every two stations to keep them in Fuel.
      const nCh = 1 + Math.floor((counts.outpost || 0) / 4);
      // Only Fuel Stations charge, so Fuel scales with the colony: a Bio Farm for every 18 robots.
      const nBots = S.bots.reduce((n, u) => n + (!u.dead && u.owner === p && !isArmy(u) ? 1 : 0), 0);
      const want = type === 'charger' ? Math.max(want0, nCh) : type === 'farm' && counts.charger ? Math.max(want0, Math.ceil((counts.charger || 0) / 2), Math.ceil(nBots / 18)) : want0;
      // (Short of Fuel, AI_FUEL: Fuel makers whatever lies in store.)
      if (type === 'refinery' && !counts.pump && !oilFirst && !crudeIdle) continue;
      // A Generator only once there's Fuel to spare for it (and a refinery or farm to keep it coming).
      if (type === 'generator' && ((playerGoods(p).fuel || 0) < 15 || !(counts.refinery || (counts.farm || 0) >= 2))) continue;
      // Plenty of Fuel in stock: no need for more farms or oil yet.
      // (Not the one more that goes with an Airfield: see P.airFuel.)
      if ((type === 'farm' || type === 'pump' || type === 'refinery') && (counts[type] || 0) >= 1 && playerGoods(p).fuel > 10 && !P.fuelShort && !P.fuelAhead && !(airFuel && (type === airFuel.type || type === 'pump'))) continue;
      if ((counts[type] || 0) >= want) continue;
      // (An Architect saves from early on: its first Ammo Plant and first turret don't wait for it.)
      if (saving && !hillPit && type !== saving && type !== 'keep' && type !== 'terminal' && type !== 'airfield' && type !== 'launchpad' && !(type === airGun && flakFirst) && !BDEFS[type].nuke &&
          !(st.missiles && !counts[type] && (type === 'turret' || type === 'armory')) && (BDEFS[type].cost.alloy || BDEFS[type].cost.chip)) continue;
      // Keep enough Fiber for a Harvester while none is cutting: without Fiber there's no way back.
      if (type !== 'harvester' && fiberLow && (BDEFS[type].cost.fiber || 0) > 0 && playerGoods(p).fiber - BDEFS[type].cost.fiber < BDEFS.harvester.cost.fiber) continue;
      // The first of each staffed building is always allowed, so the production chain is complete (and a Crystal Tap
      // while Crystal runs low, and a Mine or Tap the colony is starved of).
      if (BDEFS[type].staff && !BDEFS[type].crew && !canStaffMore && counts[type] && !(type === 'tap' && tapsFirst) && !starved.includes(type)) continue;
      if (Object.keys(BDEFS[type].cost).some((g) => held.has(g))) continue;
      // (Saving for a railway, aiRail: no second of anything that costs Alloy but its defences and what it is starved of.)
      if (railSaving && counts[type] && BDEFS[type].cost.alloy && !BDEFS[type].mil && !BDEFS[type].war && !starved.includes(type)) continue;
      if (reserveCement && type !== 'outpost' && type !== 'quarry' && type !== 'kiln' && BDEFS[type].cost.cement) continue;
      if (type === 'kiln' && stoneLow && counts.kiln) continue;
      // A turret or Repair Station is started as soon as the Cement is there: new Alloy goes straight
      // into factories, so it never piles up in storage; the high-priority site gets it delivered.
      // So is an Architect's Missile Factory or Silo: waiting for the whole price to lie in storage while the Foundry and
      // the Chip Fab drew on it, it saved for a Silo for minutes at a time and seldom built one.
      const defenceNow = ((restoreCharge || (chargeFirst && type === 'charger')) && counts.smelter && aiAffordable(p, type, ['alloy'])) || (defence(type) && counts.smelter && aiAffordable(p, type, ['alloy', 'chip'])) || ((type === 'terminal' || type === 'airfield') && aiAffordable(p, type, ['alloy'])) || (type === 'launchpad' && counts.smelter && aiAffordable(p, type, ['alloy', 'chip'])) || (S.ocean && seaNow(p, type)) ||
        ((st.missiles || sieging) && type === saving && counts.smelter && counts.fab && aiAffordable(p, type, ['alloy', 'chip'])) ||
        ((type === 'refinery' || type === 'pump') && (P.fuelAhead || P.fuelShort) && aiSharp(p) && rates.alloy.made > 0 && aiAffordable(p, type, ['alloy'])) || // (AI_FUEL_AHEAD: its Alloy never lies in store, the Foundry takes it as it comes)
        (type === 'refinery' && oilFirst && aiAffordable(p, type, ['alloy'])) || // (the Hollow's first Refinery: see oilFirst)
        (type === 'mortar' && blobFirst && aiAffordable(p, type, ['alloy'])) || // (against a blob: see blobFirst)
        ((type === 'lab' || type === 'works' || type === 'platemill' || type === 'coreworks') && aiAffordable(p, type, ['alloy', 'chip'])); // (its Research Lab, Refit Works and Plate Mill: AI_LAB, AI_REFIT, AI_TI)
      if (!aiAffordable(p, type) && !defenceNow) {
        if ((BDEFS[type].cost.fiber || 0) > playerGoods(p).fiber) P.fiberWait = S.time; // (the Smelters rest for it: see above)
        if (key(type) && (!counts[type] || (type === 'outpost' && !dryOut) || type === 'tap')) {
          const have = playerGoods(p), cost = BDEFS[type].cost;
          for (const g in cost) if (have[g] < cost[g]) held.add(g);
        }
        continue;
      }
      // (And a Tap on a single Crystal cluster, on any map, for a colony short of Crystal with no Tap at all: on Standard
      // seed 11 a Turtle's last clusters were single ones, its Chips ran dry at minute 30 and its army never grew again.)
      if (type === 'outpost' && dryOut && !P.digOk) continue; // (refused this second: aiDryGain)
      const spot = aiFindSpot(p, type, lander, ((islandWar || aiNoCrops(p) || oreLow) && type === 'mine' && starved.includes(type)) || (type === 'tap' && crLow && !counts.tap), spotMemo);
      if (type === 'silo' && sieging && !spot) P.siegeSpot = S.time + 30; // (no land in reach of it: looked for again in half a minute)
      if (spot && type === 'outpost' && dryOut && P.digOk && !aiDryGain(p, { i: spot.x, j: spot.y })) continue;
      const placed = spot ? placeSite(p, type, spot.x, spot.y) : null;
      if (spot) spotMemo.reach = null;
      if (placed && placed.ok) {
        if (type === 'outpost') P.lastExpand = S.time;
        if (type === 'outpost' && dryOut) { P.digSite = placed.building.id; P.digSiteT = S.time; P.digD = P.digD || {}; if (P.digD1 === undefined) delete P.digD[P.noDig]; else P.digD[P.noDig] = P.digD1; placed.building.prio = 'high'; placed.building.sitePrio = 1; }
        // The chain that makes new bots gets workers first; the Ammo Plant gives its worker up first.
        if (['mine', 'smelter', 'fab', 'foundry'].includes(type) && (!counts[type] || (type === 'mine' && (oreLow || oreThin)))) placed.building.prio = 'high';
        if (type === 'armory') placed.building.prio = 'low';
        if (restoreCharge || defenceNow || defence(type) || (type === 'tap' && tapsFirst)) placed.building.prio = 'high';
        if (aiSharp(p) && P.fuelAhead && (type === 'refinery' || type === 'pump' || type === 'farm')) { placed.building.prio = 'high'; placed.building.sitePrio = 1; } // (AI_FUEL_AHEAD)
        if (chargeFirst && type === 'charger' && !restoreCharge) placed.building.sitePrio = 1; // (for its site only)
        if (type === 'platemill') { delete placed.building.prio; placed.building.limit = PLATE.rival; } // (the Foundry's Alloy first. The limit as a player sets it on the panel: it stops there, its Worker free for other work)
        break;
      }
    }
  }

  // 1a) Repairs: damaged buildings get fixed once the fighting there stops (military ones first,
  //     the rest only with Cement to spare).
  //     While it saves for a crossing (a Viaduct to the enemy), repairs never dip into that Cement, or
  //     a long war of patching forts keeps it from ever reaching the enemy again.
  if (S.mode !== 'colony') {
    const keep = P.bridgeNeed && S.time - (P.bridgeWant || -999) < 30 ? (P.bridgeNeed.cement || 0) : 0;
    for (const b of me) {
      if (!b.built || b.fixLeft > 0 || S.time - (b.lastHit || -99) < 6 || b.armor >= BDEFS[b.type].armor * 0.75) continue;
      const left = playerGoods(p).cement - repairCost(b);
      if ((BDEFS[b.type].mil && left >= keep) || left >= 6 + keep) requestRepair(p, b);
    }
  }

  // 1b) Roads: haulers only travel on roads, so every building needs one to storage. The Cement
  //     Works rests while there is plenty of Cement, so it doesn't burn all the Stone.
  aiRoads(p, me);
  aiMendRoads(p, me);
  // Producers rest once there's plenty of what they make, so they don't eat inputs other
  // buildings need (Chips and Ammo would otherwise swallow all the Alloy the Foundry needs).
  const stockNow = playerGoods(p), missiles = !!(saving || P.feedMissiles);
  // Saving Alloy for a Viaduct (the only way to reach the enemy): Ammo and Chips stop until it's
  // paid for, or they'd eat every bit of Alloy the Smelter makes (Outposts keep asking for Ammo).
  const forBridge = !!(P.bridgeNeed && P.bridgeNeed.alloy && S.time - (P.bridgeWant || -999) < 30);
  // No Bot Foundry yet (or a site still short of its Alloy): it comes first. The Ammo Plant, and the Chip Fab once
  // there are Chips enough for the Foundry, rest until it has its Alloy: put up before it, they'd eat every bit the
  // Smelter makes and the colony would never make another robot.
  const fCost = BDEFS.foundry.cost;
  const forFoundry = !me.some((b) => b.type === 'foundry' && (b.built || (b.stock.alloy || 0) + (b.inc.alloy || 0) >= fCost.alloy));
  const labSave = aiLabSaving(p, aiArmyOf(p)); // (saving for an upgrade, its Foundry resting for it: AI_LAB)
  const navyDry = aiNavyDry(p, me); // (its Destroyers out of shells with no Ammo at its Ports: aiNavyDry)
  // (The Titanium switch: its Plate Mill rests with the Ammo Plant while Alloy is spoken for; no Machine Parts, so a
  // Machine Shop it took stands still, and so does a Mill taken by a rival below Commander: AI_TI.)
  if (advOn() && !few) for (const b of me) {
    if (!b.built || (b.type !== 'platemill' && b.type !== 'machineshop')) continue;
    const rest = b.type === 'machineshop' || !aiTiOn(p) || forBridge || forFoundry || labSave || (aiRailSaving(P) && P.railRest && !(P.homeCall > S.time)) || (typeof jugSaving === 'function' && jugSaving(p)); // (saving for an Ironback: js/juggernaut.js)
    if (!!b.paused !== !!rest) setPaused(b, rest);
  }
  for (const b of me) {
    const cap = AI_CAPS[b.type];
    if (!cap || !b.built || b.feeRest) continue; // (resting for a seized megastructure's fee: below)
    if (navyDry && b.type === 'armory' && !forFoundry) { if (b.paused && (stockNow.ammo || 0) < cap[1]) setPaused(b, false); continue; }
    if (forBridge && (b.type === 'armory' || b.type === 'fab')) { if (!b.paused) setPaused(b, true); continue; }
    if (b.type === 'armory' && S.time - (P.seaKit ?? -999) < 5 && (stockNow.ammo || 0) >= 4) { if (!b.paused) setPaused(b, true); continue; } // (Long Haul: Seas: the founding kit's Alloy first, aiSeas)
    // (Saving for a railway, aiRail, with the army it wants (P.railRest, the Foundry resting for it): the Ammo Plant and
    // Chip Fab rest too while there is a little of what they make.)
    if (aiRailSaving(P) && P.railRest && !(P.homeCall > S.time) && ((b.type === 'armory' && (stockNow.ammo || 0) >= AI_RAIL_HAUL.ammo) || (b.type === 'fab' && (stockNow.chip || 0) >= AI_RAIL_HAUL.chip))) { if (!b.paused) setPaused(b, true); continue; }
    if (forFoundry && (b.type === 'armory' || (b.type === 'fab' && (stockNow.chip || 0) >= fCost.chip))) { if (!b.paused) setPaused(b, true); continue; }
    if (labSave && b.type === 'armory' && (stockNow.ammo || 0) >= 4) { if (!b.paused) setPaused(b, true); continue; } // (saving Alloy for an upgrade: AI_LAB)
    if (b.type === 'armory' && aiMissileShort(p, me) && (stockNow.ammo || 0) >= 4) { if (!b.paused) setPaused(b, true); continue; } // (an Architect's missile site first: aiMissileShort)
    const hi = Math.max(cap[1] * (missiles && b.type === 'fab' ? 2 : 1), labSave && b.type === 'fab' ? (aiUpNeed(p).chip || 0) + 2 : 0), lo = cap[2]; // (saving for an upgrade or a refit: Chips enough for it)
    const have = stockNow[cap[0]] || 0;
    if (!b.paused && have >= hi) setPaused(b, true);
    else if (b.paused && have < lo) setPaused(b, false);
  }
  // A seized megastructure of its own still owed Alloy or Chips to come online (megaFeeOwed; or a Mass Driver line's
  // sites or kit it put first, aiMassDriver): the Ammo Plant rests at
  // once, and the Bot Foundry too once the fee has waited a while, so what the Smelters and Chip Fabs make reaches it
  // (they ate it all, and a seized Lance sat a few Alloy and Chips short for ten minutes). The wait scales with the
  // fee's Alloy and Chips (P.feeN, the most owed since it began): AI_SEIZE.rest s for AI_SEIZE.restFee or more (an
  // Orbital Lift's or a Great Uplink's), twice that for half as much (a Shield Dome's 9: 90 s), and a fee of under
  // AI_SEIZE.restMin never rests it at all (the economy audit of Nov 26 2026: a Dome's small fee came in within the
  // minute with the Foundry running, and resting it cost the army a warbot or two for nothing). Not in triage.
  const owedN = few ? 0 : megaFeeOwed(p, 'alloy') + megaFeeOwed(p, 'chip'), owe = owedN >= 1;
  if (owe) { P.feeT = P.feeT ?? S.time; P.feeN = Math.max(P.feeN || 0, owedN); } else { delete P.feeT; delete P.feeN; }
  const feeWait = owe && P.feeN >= AI_SEIZE.restMin ? AI_SEIZE.rest * Math.max(1, AI_SEIZE.restFee / P.feeN) : Infinity;
  for (const b of me) {
    if (!b.built) continue;
    if (owe && (b.type === 'armory' || (b.type === 'foundry' && S.time - P.feeT >= feeWait))) { if (!b.paused) { setPaused(b, true); b.feeRest = 1; } }
    else if (b.feeRest) { delete b.feeRest; if (b.paused) setPaused(b, false); }
  }

  // Fuel first: a Grove Planter gives up its Agribot while a Bio Farm has none (and takes one back
  // once every farm has its own). But with Fiber running out and no stalks left to cut, groves come first:
  // a Bio Farm gives up its Agribot to a Grove Planter (without Fiber there's no Alloy for another Agribot),
  // and gets it back once a Harvester has stalks to cut again.
  // (With Fuel to spare too: from 30, until under 15 while a farm is lending.)
  const fuelRich = aiSharp(p) && !P.fuelAhead && !P.fuelShort && me.filter((b) => b.built && ((b.type === 'farm' && (b.staff || b.staffInc || (b.paused && b.forGrove))) || (b.type === 'refinery' && b.staff))).length >= 2 && (playerGoods(p).fuel || 0) >= (me.some((b) => b.type === 'farm' && b.paused && b.forGrove) ? 15 : 30);
  const groveFirst = ((!cutting && playerGoods(p).fiber < 6) || fuelRich) && me.some((b) => b.built && b.type === 'grower');
  const groveStaffed = me.some((b) => b.built && b.type === 'grower' && !b.paused && (b.staff || b.staffInc));
  let freed = false;
  // (aiSharp: only to a planter an Agribot can go to, one farm at a time while it's for the Fuel, and back once an Agribot has no place.)
  let agriSpare = aiSharp(p) ? (kinds.agribot || 0) - me.filter((b) => b.built && BDEFS[b.type].crew === 'agribot' && !b.paused && (b.staff || b.staffInc || (!b.cut && !b.depleted && !shunned(b)))).length : 0;
  const mayLend = !aiSharp(p) || (groveFirst && !groveStaffed && agriSpare <= 0 && me.some((b) => b.built && b.type === 'grower' && !b.cut && !shunned(b) && reachableRes(b.x, b.y, BDEFS.grower.radius, R_STALK) < 16) && !(fuelRich && me.some((b) => b.type === 'farm' && b.paused && b.forGrove)));
  for (const b of me) {
    if (b.type !== 'farm' || !b.built) continue;
    if (groveFirst && !groveStaffed && !freed && mayLend && !b.paused && (b.staff || b.staffInc)) { setPaused(b, true); b.forGrove = true; freed = true; }
    else if (b.paused && b.forGrove && (!groveFirst || agriSpare > 0)) { setPaused(b, false); delete b.forGrove; agriSpare--; }
  }
  const farmWaits = !groveFirst && me.some((b) => b.built && b.type === 'farm' && !b.paused && !b.staff && !b.staffInc && !(aiSharp(p) && (b.depleted || aiShut(b))));
  const farms = me.filter((b) => b.built && b.type === 'farm' && !(aiSharp(p) && b.depleted)).length;
  for (const b of me) {
    if (b.type !== 'grower' || !b.built) continue;
    if (farmWaits && !b.paused && (b.staff || b.staffInc)) setPaused(b, true);
    else if (b.paused && !farmWaits && (groveFirst || (kinds.agribot || 0) > farms)) setPaused(b, false);
  }

  // 2) Retire gatherers and pumps that have run dry so their worker can be reused.
  for (const b of me) {
    const def = BDEFS[b.type];
    // (While its Ore runs dry, a Mine with no Ore left and only Uranium it can't dig, on a foe's land or under guns, is a dry
    // one too: seven of them held their Workers for half an hour, Dec 24 2026. Not put up there again for a while: P.avoid.)
    if (aiSharp(p) && P.oreLow && b.built && b.type === 'mine' && S.time - b.born > 60 && !(b.stock.ore > 1) && !(b.stock.uranium > 0) && reachableRes(b.x, b.y, def.radius, R_ORE) === 0 && !aiGathers(b) && !aiTiMine(b) && aiUranShut(p, b)) {
      P.avoid = (P.avoid || []).concat([{ x: b.x, y: b.y, until: S.time + AI_HOT_SITE.avoid }]);
      demolish(b);
    } else if (b.built && def.gather && S.time - b.born > 30 && gatherReach(b.x, b.y, b.type) === 0 && !(b.stock[RES[def.gather].good] > 1) && !(b.stock.titanium > 1)) {
      // A Quarry out of boulders still cuts or digs Stone: it's only moved if there's a boulder field to go to.
      if (def.bedrock && (rockFacesIn(b.x, b.y, def.radius) > 0 || !aiFindSpot(p, b.type, lander))) continue;
      demolish(b);
    } else if (b.built && def.pump && pumpSeep(b) < 0 && !(b.stock.crude > 0)) {
      demolish(b);
    }
  }
  // Fiber deadlocked: no Harvester cutting and too little Fiber for a new one (or a Grove Planter) for AI_FIBER_DRY s.
  // A Harvester waiting on half-grown stalks is taken down, its Fiber back in crates for the Haulers, so a new one can
  // go up where stalks are ripe. (The economy audit of Nov 26 2026: an Architect on Standard 11 sat at 0 Fiber from 20
  // minutes to the end with one idle Harvester, so no Smelter, Mine or Harvester could ever be paid for again.)
  if (!few && !cutting && (playerGoods(p).fiber || 0) < BDEFS.harvester.cost.fiber) P.fiberDryT = P.fiberDryT ?? S.time;
  else delete P.fiberDryT;
  if (P.fiberDryT !== undefined && S.time - P.fiberDryT >= AI_FIBER_DRY) {
    const idle = me.find((b) => b.built && b.type === 'harvester' && !b.dead && !aiGathers(b, 3) && !((b.stock.fiber || 0) >= 1));
    if (idle) { demolish(idle); P.fiberDryT = S.time; }
  }

  // 2b) Pipelines: an Oil Pump gets pipe to the nearest Refinery (cheap, and its Crude never waits
  //     for a Tanker), one pump at a time, while there's Cement and Alloy to spare.
  if (S.time - (P.pipeT || -99) > 15) {
    P.pipeT = S.time;
    if (P.pipeNo) for (const id in P.pipeNo) if (P.pipeNo[id] <= S.time) delete P.pipeNo[id];
    const have = spendable(p);
    let laid = false;
    for (const b of me) {
      if (!b.built || !BDEFS[b.type].pump || pumpDry(b) || (have.cement || 0) < 6 || (P.pipeNo && P.pipeNo[b.id] > S.time)) continue;
      const r = pipeToRefinery(p, b);
      if (r.why || r.tiles.length > 40) { (P.pipeNo = P.pipeNo || {})[b.id] = S.time + AI_PIPE_RETRY; continue; }
      if ((have.cement || 0) < 6 + (r.cost.cement || 0) || (have.alloy || 0) < (r.cost.alloy || 0)) continue;
      pipeUp(p, r.tiles);
      laid = true;
      break;
    }
    // ...and a Fuel Station or Generator near storage or a Refinery gets Fuel by a short pipe: no more Tanker runs to it.
    // So does an Airfield with planes, up to twice as far: its bombers wait for their Fuel on the ground.
    if (!laid) for (const b of me) {
      const air = BDEFS[b.type].airfield && S.bots.some((u) => !u.dead && u.home === b.id && BOTS[u.type].air);
      if (!b.built || !(BDEFS[b.type].charger || BDEFS[b.type].burner || air) || (BDEFS[b.type].store && !air) || (have.cement || 0) < 10 || (P.pipeNo && P.pipeNo[b.id] > S.time)) continue;
      const r = pipeToFuel(p, b);
      if (r.why || r.tiles.length > (air ? 20 : 10)) { (P.pipeNo = P.pipeNo || {})[b.id] = S.time + AI_PIPE_RETRY; continue; }
      if ((have.cement || 0) < 10 + (r.cost.cement || 0)) continue;
      pipeUp(p, r.tiles);
      break;
    }
  }

  // 3) Foundry: keep enough workers, then grow the army. Order specialists when a building needs
  //    one, and enough Haulers (a Freight Truck counts as one and a half) to carry every good in the colony.
  // (In the opening it counts the buildings of the opening too, built or not: each will want a Worker, so the Foundry
  // it puts up first makes Workers, not warbots with the Alloy and Chips the colony landed with.)
  const opening = smart && !P.opened, staffSoon = opening ? Math.max(staffed, AI_OPEN_STAFF) : staffed;
  let wantWorkers = staffSoon + 3 + Math.min(3, sites);
  const needWorkers = wantWorkers; // (what its buildings call for, before the bot limit has its say)
  // A Freight Truck takes the long runs off the Haulers, but sits idle much of the time: it counts as one and a half.
  const wantHaulers = (aiSharp(p) ? clamp(Math.ceil(me.length * AI_MOREHANDS.haul), 4, clamp(aiCivCap(p) - Math.ceil(staffed * AI_MOREHANDS.work) - (sumValues(kinds) - aiArmyKinds(kinds) - (kinds.worker || 0) - (kinds.hauler || 0)), 8, AI_MOREHANDS.most)) : clamp(Math.ceil(me.length * 0.35), 4, 16)) - Math.floor(1.5 * (kinds.truck || 0)) + aiHaulMore(p, me);
  // Tankers carry every drop of Crude and Fuel: one, and another for every five buildings that make or burn them.
  const liquidBlds = me.filter((b) => b.built && (BDEFS[b.type].charger || BDEFS[b.type].pump || BDEFS[b.type].burner ||
    ['refinery', 'farm', 'munitions', 'tarworks', 'disruptor'].includes(b.type))).length;
  // Lean on Fuel (AI_FUEL.lean): Workers for the buildings that have one or want one now (wantsStaff: not one run dry,
  // full or paused) and AI_FUEL.leanFree more (and one a site, up to AI_FUEL.leanSites), Haulers AI_FUEL.leanHaul of the
  // ones it wants (AI_SCRAP.minHaulers at least); no more made, the rest recycled (aiScrap).
  const lean = fuelLean ? {
    worker: me.reduce((n, b) => n + (b.built && BDEFS[b.type].staff && !BDEFS[b.type].crew && (b.staff || b.staffInc || wantsStaff(b)) ? 1 : 0), 0) + AI_FUEL.leanFree + Math.min(AI_FUEL.leanSites, sites),
    hauler: Math.max(AI_SCRAP.minHaulers, Math.ceil(wantHaulers * AI_FUEL.leanHaul)),
  } : null;
  if (lean) wantWorkers = Math.min(wantWorkers, lean.worker);
  const wantTankers = P.fuelShort ? Math.min(5, 1 + Math.floor(liquidBlds / 3)) : Math.max(P.siege ? AI_SIEGE.tankers : 0, Math.min(4, 1 + Math.floor(liquidBlds / 5))); // (short of Fuel: AI_FUEL)
  // A forward Depot with supply orders gets a Freight Truck to keep it stocked (and one more for every 35 buildings).
  const wantTrucks = me.some((d) => d.keep && d.built && BDEFS[d.type].store && !BDEFS[d.type].terminal) ? 1 + Math.floor(me.length / 35) : 0; // (storage's supply orders: a garrison's Ammo goes by Hauler)
  const army = aiArmyKinds(kinds); // (the whole army, specialists too)
  // (An enemy gun covering our buildings: at least enough warbots to knock it out, see aiClearGuns.)
  const wantArmy = (S.mode === 'colony' && !S.horde) || botBanned(p, 'warbot') ? 0 : Math.max(aiWantArmy(lvl, p), P.gunWant || 0); // (barred from making warbots: no army to build)
  const armyBehind = army < Math.min(wantArmy, Math.max(aiWantArmy(lvl, p, true), P.gunWant || 0)) - 2; // (not by what it wants only because it is ahead: aiGrow)
  // The bot limit: the room left under it is kept for the army it wants (AI_ARMY_ROOM of the limit at most), so a
  // colony that has taken a lot of buildings can't fill the limit with workers, Haulers and the rest and never field an
  // army again. Workers stop where they would eat into that room, and so do the other non-fighting robots (but the one
  // Tanker it can't do without); warbots past what it wants leave AI_WORKER_ROOM free, for the workers it loses.
  const cap = botCap(p), more = botCapMore(), spare = cap - sumValues(kinds);
  // (aiSharp: its civilians stop at AI_CIV_SHARE of the limit whatever the army it wants, so late in a war the room
  // they would fill goes to warbots, and the extras with nothing to do are recycled: aiScrap.)
  const armyRoom = S.mode === 'colony' && !S.horde ? 0 : Math.max(0, Math.min(wantArmy, Math.floor((cap - more) * AI_ARMY_ROOM)) + more - army, // (`more`: Ithaca I's higher limit, kept for the army)
    aiSharp(p) ? cap - aiCivCap(p, cap) - army : 0);
  const civilOk = spare > armyRoom;
  wantWorkers = Math.min(wantWorkers, workers + Math.max(0, spare - armyRoom));
  let unarmed = 0;
  // (Warbots stranded across the water, say landed on an enemy shore, can't get home to rearm: they don't count.)
  const hzA = homeZone(p);
  for (const u of S.bots) if (!u.dead && u.owner === p && isArmy(u) && !botArmed(u) && (u.inside || S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))] === hzA)) unarmed++;

  const crewNeed = {};
  for (const b of me) {
    const crew = BDEFS[b.type].crew;
    if (crew && b.built && !(b.depleted && aiSharp(p))) crewNeed[crew] = (crewNeed[crew] || 0) + 1; // (aiSharp: none for a farm with no soil left)
  }
  // Triage (see above): every building that takes a worker rests but the links of the chain the next robot waits for
  // (and a gatherer, or the Quarry and Cement Works, while there's next to none of what they're for), so the few
  // workers go down the chain to the link that can work; the ones rested here are switched back on when it's over.
  // Each link of the chain works only while what it makes is short and what it needs is there (counting what lies in
  // the chain's hoppers): the Foundry while it has a part of each kind (always, with more than three workers), the
  // Chip Fab while Chips are short, the Smelter while Alloy is short, a Mine while Alloy and Ore are both short. (Two
  // workers left after a raid ran the Smelter for ten minutes, Alloy piling up to 25 with no Chips, while the Chip
  // Fab and the Foundry stood still.)
  if (few) {
    P.triage = P.triage || [];
    const have = { ...playerGoods(p) }, got = (g) => have[g] || 0;
    for (const b of me) if (b.built && AI_CORE.includes(b.type)) for (const g in BDEFS[b.type].inp || {}) have[g] = got(g) + (b.stock[g] || 0);
    for (const b of me) {
      const def = BDEFS[b.type];
      if (!b.built || !def.staff || def.crew) continue;
      const need = b.type === 'foundry' ? workers > 3 || (got('alloy') >= 1 && got('chip') >= 1)
        : b.type === 'fab' ? got('chip') < 4 && got('crystal') >= 1 && got('alloy') >= 1
        : b.type === 'smelter' ? got('alloy') < 6 && got('ore') >= 2 && got('fiber') >= 2
        : b.type === 'mine' ? got('alloy') < 6 && got('ore') < 4 && !aiTiMine(b)
        : b.type === 'quarry' || b.type === 'kiln' ? got('cement') < 4 : !!def.gather && got(RES[def.gather].good) < 4;
      if (need) { if (b.paused && P.triage.includes(b.id)) setPaused(b, false); }
      else if (!b.paused) { setPaused(b, true); if (!P.triage.includes(b.id)) P.triage.push(b.id); }
    }
  } else if (P.triage) {
    for (const id of P.triage) { const b = getE(id); if (b && !b.dead && b.owner === p && b.paused) setPaused(b, false); }
    delete P.triage;
  }
  const alarm = aiAlarm(p);
  const missileSite = st.missiles ? aiMissileShort(p, me) : null; // (an Architect's missile site waiting for Alloy or Chips)
  for (const b of me) {
    if (b.type !== 'foundry' || !b.built) continue;
    // Triage: workers, and nothing else, until there are enough (but Haulers first while short of the few its
    // economy can't run without, or of the ones it wants while goods wait for pickup with none free, once there are a
    // few workers: until then a worker has to stay free to carry. See aiTriageHaulers).
    // (aiSharp: Keep staffed on its Bot Foundry, as a player can set it, so its Worker stays while it waits for parts
    // and it starts the moment they come; not in triage, where every Worker goes down the chain.)
    if (aiSharp(p)) { if (!few) b.keepStaff = 1; else if (b.keepStaff) delete b.keepStaff; }
    if (few) { b.mode = 'worker'; b.orders = workers >= 3 && aiTriageHaulers(p, me, kinds, wantHaulers) ? { hauler: 1 } : {}; continue; }
    // Workers first while buildings stand empty; then the army gets its share as the game goes on.
    b.mode = S.mode === 'colony' && !S.horde ? 'worker' : workers < Math.min(staffSoon + MIN_FREE_WORKERS + (aiSharp(p) ? AI_MOREHANDS.free : 0), wantWorkers) ? 'worker'
      : army < wantArmy ? (workers < wantWorkers ? 'alt' : 'warbot')
        : workers < wantWorkers ? 'worker' : spare <= AI_WORKER_ROOM ? 'off' : workers > wantWorkers + 4 ? 'warbot' : 'alt';
    // (A rush, aiRush: past its few Workers and Haulers every part goes to warbots, one Bulwark for every eight robots.)
    const rush = aiRush(p), rout = !!st.rush && aiRout(p, army, aiArmyOf(rivalOf(p)));
    if ((rout || (rush && (!(P.lastMarch > 0) || P.stormOn))) && workers >= st.rush.workers && (rout || unarmed < 4)) {
      b.mode = 'warbot';
      b.orders = (kinds.hauler || 0) < st.rush.haulers ? { hauler: 1 } : (kinds.bulwark || 0) < Math.floor(army / 8) && !botBanned(p, 'bulwark') ? { bulwark: 1 } : {};
      continue;
    }
    // (A rush coming, aiAlarm: every part to warbots, till its army is near the enemy's.)
    if (alarm && workers >= AI_ALARM.workers && !botBanned(p, 'warbot') && unarmed < Math.max(4, army / 3)) {
      b.mode = 'warbot';
      b.orders = (kinds.hauler || 0) < AI_ALARM.haulers ? { hauler: 1 } : {};
      continue;
    }
    // (Workers scrapped lately (see aiScrap): no spare ones made in their place, only the ones its buildings call for.)
    if (b.mode === 'alt' && aiScrapHeld(P, 'worker')) b.mode = 'warbot';
    // A third of the army with no Ammo: no more warbots until it's armed (the Alloy goes to Ammo).
    if (unarmed >= Math.max(4, army / 3) && (b.mode === 'warbot' || b.mode === 'alt')) b.mode = workers < wantWorkers ? 'worker' : 'off';
    if (botBanned(p, 'warbot') && (b.mode === 'warbot' || b.mode === 'alt')) b.mode = workers < wantWorkers ? 'worker' : 'off';
    b.orders = b.orders || {};
    for (const crew in crewNeed) if ((kinds[crew] || 0) < crewNeed[crew] && !(b.orders[crew] > 0)) b.orders[crew] = 1;
    // No Tanker left: Fuel only trickles by Hauler, so a new one comes before anything else.
    if (!(kinds.tanker > 0) && !(b.orders.tanker > 0)) b.orders.tanker = 1;
    if (P.siege) for (const k of ['truck', 'tanker']) if ((kinds[k] || 0) < aiSiegeWants(p, k) && !(b.orders[k] > 0)) b.orders[k] = 1; // (aiSiege)
    // Saving up for missiles (or feeding the Missile Factory): the Foundry rests so Alloy and Chips
    // pile up, unless workers are badly short.
    // (Not while the army is well behind: warbots come first.)
    // Saving for a bridge to the enemy's island too: until it's built the army can't reach anyone.
    // (Long Haul: Seas: a Ferry at home waiting to load the kit to found a Port on an island, P.seaKit: aiSeas.)
    const bridging = (P.bridgeWant > 0 && S.time - P.bridgeWant < 30) || S.time - (P.seaKit ?? -999) < 5;
    // A Tycoon rests it for missiles even with a small army (as long as a few warbots stand guard). The others only
    // while the army isn't well behind and the colony has the workers and the Haulers its buildings call for: with the
    // army alone to go by it stood off for missiles up to two fifths of a war while buildings stood empty. (An Easy
    // rival keeps the old rule.)
    // (An Architect rests it only for a Missile Factory or Silo site short of its Alloy or Chips (aiMissileShort), for
    // AI_MISSILE_REST s at most per site, with its army no more than two behind its rival's. Resting it whenever it had
    // three warbots more than its rival, it never pulled far ahead and won 5 of 16 AI games; never resting it, 8, but
    // its Silo sites waited for Alloy the Foundry took and one Silo stood in 16 games.)
    let misRest = false;
    if (missileSite) {
      if (!P.misRest || P.misRest.id !== missileSite.id) P.misRest = { id: missileSite.id, t: S.time };
      misRest = S.time - P.misRest.t < AI_MISSILE_REST && army >= Math.max(4, aiArmyOf(rivalOf(p)) - 2);
    }
    const forMissiles = (saving || P.feedMissiles) && (sieging ? true : st.missiles ? misRest
      : !armyBehind && (!smart || (workers >= wantWorkers && (kinds.hauler || 0) >= wantHaulers)));
    // (Saving for a crossing with a fair army already: the Foundry rests even if workers are short.)
    // (Saving for a railway on Long haul, aiRail: only with a clear lead over its rival's army (AI_RAIL_HAUL.lead), and
    // the Command Base not under attack.)
    const foeArmy = aiArmyOf(rivalOf(p)), railRest = aiRailSaving(P) && army >= Math.max(AI_RAIL_HAUL.lead.min, foeArmy + AI_RAIL_HAUL.lead.more, Math.ceil(foeArmy * AI_RAIL_HAUL.lead.times)) && !(P.homeCall > S.time) && workers >= staffed + 3;
    P.railRest = railRest ? 1 : 0;
    const labRest = aiLabSaving(p, army); // (saving Alloy and Chips for an upgrade: AI_LAB)
    const ramRest = workers >= staffed * 0.75 && aiNukeSaving(p, me, army); // (a nuclear missile first: AI_NUKE; not while its buildings stand empty)
    const mdRest = aiMandateRest(p); // (its Mandate Array's upkeep: Chips kept in store, MANDATE)
    // (Long haul, aiRailRoom: room kept under the bot limit for its line's trains still to come)
    if (P.rail && aiRailRoom(p)) {
      const st = getE(P.rail.a), trains = S.bots.filter((u) => !u.dead && u.owner === p && BOTS[u.type].rail).length, due = Math.max(0, AI_RAIL.trains - trains);
      if (st && !st.dead && due && spare <= due) b.mode = 'off';
    }
    if (((forMissiles || (needArmory && !opening) || bridging) && workers >= staffed + 3) || (bridging && (P.bridgeNeed || (S.time - (P.seaKit ?? -999) < 5 && aiSeaLead(p, army))) && army >= Math.min(wantArmy, 8)) || railRest || labRest || mdRest || S.time - (P.navRest ?? -999) < 5) { b.mode = 'off'; delete b.orders.hauler; delete b.orders.truck; }
    else if (ramRest) { b.mode = 'off'; for (const k in b.orders) if (k !== 'tanker') delete b.orders[k]; }
    // Haulers when short; while the army is well behind, only when badly short.
    // (aiSharp, Dec 23 2026: only with its base under attack, its buildings short of Workers or less than half the enemy's army. Its own schedule asks for 16 to 25 warbots by minute 2 to 8,
    // with the enemy at 8 to 12, so it was nearly always "behind" and stopped at 6: its Ore, Stone and Cement stood in
    // full buildings, and on the maps it kept losing it made half the turtler's Alloy by minute 10 (84 to 144, 87 to 201).
    // Over 7 openings: 23% more Alloy and 16% more robots by minute 12, for four or five warbots fewer at minute 6.)
    else if ((kinds.hauler || 0) < Math.min(armyBehind && (!aiSharp(p) || P.homeCall > S.time || workers < staffed * AI_HANDS || army * 2 < foeArmy) ? Math.min(wantHaulers, 6) : wantHaulers, lean ? lean.hauler : Infinity) && !(b.orders.hauler > 0)) b.orders.hauler = 1;
    else if ((kinds.tanker || 0) < wantTankers && !(b.orders.tanker > 0)) b.orders.tanker = 1;
    // A forward Depot with supply orders gets a Freight Truck to keep it stocked.
    else if ((kinds.truck || 0) < wantTrucks && !(b.orders.truck > 0)) b.orders.truck = 1;
    // The army's specialists, a third of it at most once it's up: a Bulwark to lead its attacks for every five
    // warbots (two at most) and a Torch to burn down defences and Walls for every four (three at most, and only
    // with Fuel to fill them); one more of each against a rival dug in behind guns or Walls.
    // (Not while it rests for an upgrade, labRest: its Bulwarks, Torches and answers took the Alloy and Chips it saved.)
    // (aiSharp: Workers before specialists while fewer than AI_HANDS of the places in its buildings are filled and the
    // enemy's army is no bigger: orders come before the standing mode, so one Tunneler or Torch it had no Chips for kept a
    // colony of 14 Workers for 31 places at 14 for minutes.)
    const handsFirst = aiSharp(p) && !few && ((b.mode === 'worker' && workers < staffed * AI_HANDS) || (st.rush && P.lastMarch > 0 && !(rush && P.stormOn) && S.time < st.rush.mend && (workers < 18 || (kinds.hauler || 0) < 10))) && army >= aiArmyOf(rivalOf(p));
    if (handsFirst && st.rush && workers >= 18 && b.mode !== 'worker') b.mode = 'worker';
    if (handsFirst) for (const k in b.orders) if ((BOTS[k] && BOTS[k].army) || k === 'tunneler') delete b.orders[k];
    if (S.mode !== 'colony' && S.time >= lvl.grace && army >= lvl.threshold && !armyBehind && !handsFirst && !labRest && !ramRest) {
      const foe = rivalOf(p), wb = kinds.warbot || 0;
      const dug = !!P.gunTarget || S.buildings.some((e) => !e.dead && e.built && e.owner === foe && (BDEFS[e.type].barrier || e.type === 'turret' || e.type === 'bunker' || e.type === 'minigun'));
      const wantB = Math.min(dug ? 3 : 2, Math.floor(wb / 5)), wantT = Math.min(dug ? 4 : 3, Math.floor(wb / 4) + (dug && wb >= 3 ? 1 : 0));
      // The three answers to a Bulwark blob (aiAnswers): by doctrine, and more of each against what the rival fields.
      const want = aiAnswers(p, wb, army);
      const ordered = (k) => b.orders[k] > 0;
      const can = { skirmisher: () => true, arccaster: () => goodTotal(p, 'crystal') >= 3, railgunner: () => goodTotal(p, 'ammo') >= 4 };
      const next = ['arccaster', 'railgunner', 'skirmisher'].filter((k) => (kinds[k] || 0) < want[k] && !ordered(k) && !botBanned(p, k) && can[k]())
        .sort((a, c) => (kinds[a] || 0) / Math.max(1, want[a]) - (kinds[c] || 0) / Math.max(1, want[c]))[0];
      if ((kinds.bulwark || 0) < Math.min(wantB, want.bulwarkMax) && !ordered('bulwark') && !botBanned(p, 'bulwark')) b.orders.bulwark = 1;
      else if (next && !['skirmisher', 'arccaster', 'railgunner'].some(ordered)) b.orders[next] = 1;
      else if ((kinds.torch || 0) < wantT && !ordered('torch') && !botBanned(p, 'torch') && goodTotal(p, 'fuel') >= 3) b.orders.torch = 1;
    }
    if (typeof jugRival === 'function' && !handsFirst) jugRival(p, b); // (an Ironback late in the game: js/juggernaut.js)
    // An attack held back by enemy guns (P.shieldWant, in the last minute): a Bulwark to lead the next one, if it has
    // none, whatever the size of its army.
    if (S.mode !== 'colony' && S.time - (P.shieldWant ?? -999) < 60 && !(kinds.bulwark > 0) && !(b.orders.bulwark > 0) && !botBanned(p, 'bulwark')) b.orders.bulwark = 1;
    // The Bloom tide over its roads or track and no Torch to burn it (aiTide): one, like any it builds (it fights later).
    if (S.bt && !(kinds.torch > 0) && !(b.orders.torch > 0) && !botBanned(p, 'torch') && goodTotal(p, 'fuel') >= 3 && S.bt.ps.some((q) => q.o === p && q.tiles.some((t) => S.road[t] || (S.rail && S.rail[t])))) b.orders.torch = 1;
    // A Trade Terminal is served only by Road Trains: one for it. Short of Crystal, one as soon as the Terminal is
    // wanted, before it stands: it takes four Chips, and once the Crystal had run out there were none left to make it.
    if ((tradeFirst || me.some((t) => BDEFS[t.type].terminal)) && !(kinds.roadtrain > 0) && !(b.orders.roadtrain > 0)) b.orders.roadtrain = 1;
    // No room under the bot limit but the army's: only the army's specialists (and a first Tanker) are made.
    // (a Tunneler, aiTunnel, is a war tool: it stays.)
    if (!civilOk) for (const k in b.orders) if (!(BOTS[k] && BOTS[k].army) && k !== 'tunneler' && !(k === 'tanker' && !(kinds.tanker > 0)) && !(P.siege && (kinds[k] || 0) < aiSiegeWants(p, k)) && !(k === 'agribot' && aiSharp(p) && (kinds.agribot || 0) < (crewNeed.agribot || 0))) delete b.orders[k];
    // A kind it scrapped lately isn't ordered again (but a Tanker when it has none: see aiScrap), nor are Haulers in place
    // of the Freight Trucks it scrapped (they count towards its Haulers), past AI_SCRAP.minHaulers.
    for (const k in b.orders) if ((aiScrapHeld(P, k) && !(k === 'tanker' && !(kinds.tanker > 0)) && !(P.siege && (kinds[k] || 0) < aiSiegeWants(p, k))) ||
      (k === 'hauler' && aiScrapHeld(P, 'truck') && (kinds.hauler || 0) >= AI_SCRAP.minHaulers)) delete b.orders[k];
    break;
  }
  // Scrap the extras: robots it has more of than it uses go to its Foundry to be recycled, a few at a time, when it has
  // no room under the bot limit for the army it wants (a colony that took a lot of buildings and lost them again, say,
  // sits at the limit full of Workers, trucks and crews it has no work for), when it's starved of Alloy or Chips, or
  // when they have stood idle for minutes while the Foundry waits for parts (see AI_SCRAP).
  if (S.mode !== 'colony') {
    const use = { worker: needWorkers, hauler: wantHaulers, tanker: wantTankers, truck: Math.max(wantTrucks, aiSiegeWants(p, 'truck')), agribot: 0, paver: 0,
      roadtrain: tradeFirst || wantTrucks || me.some((t) => BDEFS[t.type].terminal) ? 1 : 0 }; // (a Terminal to serve, or a far Depot)
    for (const b of me) { const crew = BDEFS[b.type].crew; if (crew) use[crew] = (use[crew] || 0) + 1; } // (sites too: they will take one)
    aiScrap(p, { me, few, smart, room: armyRoom - spare, use, lean });
  }
  // Depots out towards the front keep Cement for building there (and Ammo), and take in nothing that is dug or cut:
  // a Depot among the far Mines was the nearest storage for their Ore, which then lay there, a long run from the
  // Smelters that stood waiting for it.
  for (const d of me) {
    if (d.type !== 'depot' || !d.built || dist(d.x, d.y, lander.x, lander.y) < 12) continue;
    if (!d.keep) { setKeep(d, 'cement', 12); if (S.mode !== 'colony') setKeep(d, 'ammo', 4); }
    if (smart && !d.reject) d.reject = { ore: true, crystal: true, stone: true, fiber: true };
  }
  aiLogistics(p, me, lander);

  // 3b) An enemy gun covering our buildings: our robots keep clear of them, so the work there has stopped.
  //     Knock it out (missile, bomber, warbots) so they can get back to work.
  if (S.mode !== 'colony') aiClearGuns(p, lvl);
  // 3b2) Sovereign facing a turtle: its Mortar Pits shell the walls from out of their reach (aiSovAim, aiSovPits).
  if (S.mode !== 'colony' && aiTurtled(p)) { aiSovAim(p); if (!few && sites < maxSites + 1) aiSovPits(p, me, lander); }

  // 3c) Home guard (Medium and up): while four or more enemy warbots stand within 12 tiles of the base, or it has been
  //     hit in the last half minute (P.homeCall), the Command Base keeps about a third of the army (2 to 8), and each
  //     Keep up to three, out of every attack, raid and march (P.homeGuard, see keepAt), and every new and idle
  //     warbot goes there (goGarrison); otherwise 2, and the plain one when no enemy army can walk to the base. (New
  //     warbots used to walk to the Outpost nearest the enemy: at minute 34 a Hard rival had 26 of 28 out there and
  //     one at home. Kept back all the time, a third of the army never fought, and evenly matched wars ran out the
  //     clock.) With twice its rivals' warbots and two more it throws everything in: its Outposts keep no warbot back
  //     (keepW 0, as a player can set), so a march can gather the army; and while it masses for a march (P.massFor,
  //     see aiMarch) so do its Outposts with no enemy near. Each keeps one again afterwards. (`smart`: not Easy.)
  if (S.mode !== 'colony') {
    // (Only against an army that can walk to the base, `reach`: across the sea, where only a landing of six can come,
    // it kept a third of its warbots out of its own landings, and island wars it led ran out the clock.)
    let them = 0, near = 0, reach = 0;
    const hz = S.zone[tIdx(lander.x, lander.y)];
    if (smart) for (const u of S.bots) {
      if (u.dead || u.owner < 0 || !isArmy(u) || !foes(u.owner, p)) continue;
      them++;
      const h = u.inside ? getE(u.inside) : null, zi = h ? h.x : Math.floor(u.x), zj = h ? h.y : Math.floor(u.y);
      if (inMap(zi, zj) && S.zone[tIdx(zi, zj)] === hz) reach++;
      if (!u.inside && dist2(u.x, u.y, lander.x + 0.5, lander.y + 0.5) <= 144 && u.kh !== 1) near++; // (it knows of none hidden in the kelp, or under the trees)
    }
    // (The Murmur biting at the base never call the army home: lastHit by them is wildHit too. See aiMurmur. Nor do a submarine's torpedoes: torpHit.)
    if (smart && (near >= 4 || (S.time - (lander.lastHit || -99) < 30 && lander.wildHit !== lander.lastHit && lander.torpHit !== lander.lastHit))) P.homeCall = S.time + 20;
    if ((!reach || !aiSharp(p)) && P.muster) { P.muster = null; if (P.homeRally && rallyById(P.homeRally)) recallRally(P.homeRally); P.homeRally = 0; } // (nobody left who could come, or the level turned down)
    if (!reach && P.homeRally && aiSharp(p) && !(P.homeFirst > S.time)) { if (rallyById(P.homeRally)) recallRally(P.homeRally); P.homeRally = 0; } // (aiHomeFirst, which takes its flag down, rests then)
    if (aiGuardHome(p) && reach && !aiMuster(p, lander)) aiHomeFirst(p, lander); // (a big force making for the base: the army comes home)
    aiHoldClock(p); // (a foe's base beaten down, its capture clock ours: hold it till it falls)
    // Under siege (P.homeCall), each doctrine answers in its own way: a Salvager (raider) raids at once (aiRaid), a
    // Warden (turtle) starts no push (aiPush), an Architect (tycoon) fires its Missiles into the army at its gates (below).
    if (P.homeCall > S.time && st.harass && P.nextRaid > S.time + 15 && !P.raid) P.nextRaid = S.time + 15;
    const pushing = P.pushOn > S.time; // (a Warden's big push: see aiPush)
    // (A Salvager keeps only the usual one, threatened or not: its home guard is thin, its bands go out from five minutes
    // in. A Warden used to keep a third home until its push, outnumbered or not: about four wins in 16 lost to it, Nov 2026.)
    if (smart) P.homeGuard = st.harass ? 0 : P.homeCall > S.time ? clamp(Math.ceil(army / 3), 2, 8) : reach ? 2 : 0;
    if (smart && S.region && S.time > 300) P.homeGuard = Math.max(P.homeGuard, 3); // (Ithaca I: a landing can come ashore anywhere, so a few always stay)
    if (smart) aiHomeGuard(p, lander, P.homeCall > S.time && !st.harass);
    const allIn = (smart && army >= lvl.threshold * 2 && army >= them * 2 + 2) || pushing, massing = P.massFor && S.time <= P.massFor.until;
    for (const b of me) {
      if (b.type !== 'outpost' || b.dead || !b.built) continue;
      if (b.seaGuard) { b.keepW = AI_SEAS.guard; continue; } // (an island Port's guard stays manned: aiSeaIsle)
      if (allIn || (massing && S.time - (b.lastHit || -99) > 30 && !nearestEnemyBot(p, b.x + 0.5, b.y + 0.5, 10, true, false, true))) b.keepW = 0;
      else if (b.keepW !== undefined) delete b.keepW;
    }
  }

  // 3c2) The relentless rival (Commander and Warlord, from AI_RELENT.from): a Bot Foundry put back from what it can take
  //      down (aiRestart), and everything it can gather out against an army parked at its gates (aiSally).
  if (aiRelentOn(p)) { aiRestart(p, me); if (!P.muster) aiSally(p, lvl, me, lander); }
  if (aiSharp(p)) aiWalkIn(p, me); else delete P.overrun;

  // 3d) The Murmur: exits near its land collapsed, nests struck by day, a guard at home by night (aiMurmur).
  if (S.wildlife && S.mode !== 'colony') aiMurmur(p, lvl, lander, smart);

  // A passive rival (an early mission's, on Easy): it builds, grows and defends, but never strikes first.
  if (P.passive) return;
  // 4) Missiles: soften turrets and Outposts first, the Command Base once the army is big. (With
  //    two rivals, the one it's up against is the nearest still in the game.)
  const enemy = rivalOf(p);
  const rival = (o) => o >= 0 && foes(o, p) && !S.players[o].out && !S.players[o].absent;
  // Parts gone for good (no Alloy or Chips made or held for AI_SCRAP.crisis), and a smaller army can still finish.
  const enemyArmy = S.bots.reduce((n, u) => n + (!u.dead && u.owner === enemy && isArmy(u) ? 1 : 0), 0);
  const ready = army - unarmed;
  const partsOut = (q, made) => ['alloy', 'chip'].some((g) => {
    const dry = S.players[q].dry?.[g], have = playerGoods(q)[g] || 0;
    return have < 1 && ((dry && S.time - dry[0] >= AI_SCRAP.crisis) || made?.[g].made === 0);
  });
  const stalledParts = smart && partsOut(p, rates);
  // A dead planet: neither side can make another warbot (on Islands seed 21 the Ore ran out on every island by minute
  // 40, the colonies held four armed warbots and three, and neither ever reached the army it attacks or lands with).
  // Its attack threshold comes down to what it has, four at least, while it has more than the enemy's whole army.
  const deadPlanet = stalledParts && enemy >= 0 && S.players[enemy].dry && partsOut(enemy) && ready >= 2 && ready > enemyArmy;
  if (deadPlanet) lvl = { ...lvl, threshold: Math.min(lvl.threshold, Math.max(2, ready - 2)) };
  const heldBack = allyHeld(p); // (held back by a teammate, Hold back on the Ally panel: no Missiles, nukes, marches or raids)
  if (S.mode !== 'colony' && S.time >= lvl.grace && !heldBack) {
    // Damage already on its way: never two missiles for a target one wrecks, nor a Command Base or Keep a
    // missile can knock no lower (see captureOnly).
    const dmg = BDEFS.silo.missile.damage, coming = new Map(), soft = P.soften && S.time < P.soften.until ? P.soften : null;
    for (const m of S.missiles) if (m.owner === p && m.target && !m.nuke) coming.set(m.target, (coming.get(m.target) || 0) + dmg);
    // An Architect on Normal or Hard rains them on what its rival lives on (aiMissileWorth), and under siege into the
    // army at its gates (aiMissileKnot).
    const rain = !!st.missiles && diffAtLeast('normal'), siegeAt = P.siege ? getE(S.players[P.siege.q].lander) : null;
    if (rain && P.homeCall > S.time) for (const silo of me) {
      if (silo.type !== 'silo' || !siloReady(silo)) continue;
      const k = aiMissileKnot(p, lander, silo);
      if (k) fireMissileAt(silo, k.i, k.j);
    }
    for (const silo of me) {
      if (silo.type !== 'silo' || !siloReady(silo)) continue; // (not the Missile Factory with a Missile in it)
      let best = null, bs = -Infinity;
      for (const e of S.buildings) {
        if (e.dead || e.owner !== enemy || !e.built || e.kh === 1) continue; // (The Giant Forest: none it can't see under the trees)
        const d = dist(silo.x, silo.y, e.x, e.y);
        if (d > BDEFS.silo.missile.range) continue;
        const left = e.armor - (coming.get(e.id) || 0);
        if (captureOnly(e) ? left <= missileFloor(e) + 2 : left <= 0) continue;
        const s = (rain ? aiMissileWorth(p, e, lvl) : e.type === 'turret' ? 10 : e.type === 'nukesilo' ? 12 : e.type === 'silo' || e.type === 'reactor' ? 9 : e.type === 'outpost' ? 8 :
          e.type === 'mortar' || e.type === 'disruptor' || e.type === 'bunker' || e.type === 'keep' ? 7 : e.type === 'lander' ? (S.victory === 'uplinks' ? 1 : 5) : 3) - d * 0.1 +
          (S.victory === 'uplinks' && holdsUplink(e) ? 7 : 0) + // (Uplinks: knock out the forts that hold them)
          (aiSovereign(p) ? (e.type === 'repair' ? 9 : e.type === 'keep' || e.type === 'barracks' ? 6 : 0) : 0) + // (Sovereign: the Repair Station that keeps their army alive first, then the Keeps and Barracks)
          (e.gOn && BDEFS[e.type].gup ? 40 : 0) + // (a Great Uplink transmitting: the first target there is)
          (BDEFS[e.type].mandate && (e.mnTo === p || (e.mnHold ?? -1) >= 0) ? 30 : 0) + // (a Mandate Array locking onto it, or holding a colony)
          (soft && aiDefReach(e) && dist2(e.x, e.y, soft.x, soft.y) <= 64 ? 6 : 0); // (the guns holding back an attack: see step 5)
        if (aiDomed(p, e.x + 0.5, e.y + 0.5)) continue; // (under a Shield Dome: the Missile would only wear it down)
        if (siegeAt && !aiSiegeGun(e, siegeAt)) continue; // (a siege: nothing but the guns over the base, below)
        if (siegeAt && (missileBlocked(silo, e.x, e.y) || aiSiegeWorth(e, siegeAt) <= bs)) continue;
        if (siegeAt) { bs = aiSiegeWorth(e, siegeAt); best = e; continue; }
        if (s > bs && !(rain && s < 1)) { bs = s; best = e; } // (an Architect's: nothing worth less, such as a Wall)
      }
      if (best && fireMissile(p, best)) coming.set(best.id, (coming.get(best.id) || 0) + dmg);
    }
  }

  // 4a) Nuclear race: fire a ready nuclear missile where it destroys the most, and clear out of the
  //     blast ring of any heading this way.
  if (!few && !heldBack && aiSharp(p) && aiNukeFly(p)) aiNukeForward(p, me); // (AI_NUKE)
  if (aiSharp(p) && P.nukeReady && !me.some((b) => b.type === 'nukesilo' && b.built && b.armed && !b.dead)) delete P.nukeReady; // (fired, or lost)
  if (nukeOn() && !S.nukesOff && !heldBack) for (const silo of me) if (silo.type === 'nukesilo' && silo.armed && silo.built) aiFireNuke(p, silo);
  if (S.missiles.some((m) => m.nuke) && nukesThreatening(p).some((m) => !evacuating(p, m))) startEvac(p);
  // 4b) Megastructures: the Lance of Corvane (or the nukes), and a Shield Dome when threatened (late in the game).
  aiUranium(p, me, lander, !few && (sites + megaSites < maxSites + 1 || (aiSharp(p) && aiNukeFly(p) && !me.some((b) => !b.built && b.uDig)))); // (AI_NUKE: a site of its own)
  aiTitanium(p, me, lander, counts, few); // (the Titanium switch: AI_TI)
  if (S.uc && S.uc.cores && typeof aiCore === 'function') aiCore(p, me, lander, few || heldBack); // (Harrows' cores: js/deep.js)
  aiMega(p, me, lander, !few && sites + megaSites < maxSites + 1 && !(aiRelentOn(p) && P.starved)); // (starved of Ore or Crystal, a Commander or Warlord starts none: aiBreakout)
  // Held back: it only answers raids on its land and its allies' (aiCounterRaid).
  if (heldBack) { if (S.mode !== 'colony') aiCounterRaid(p); return; }

  // 4c) Naval maps: a Port, a Ferry, and beach landings on the enemy's shore.
  // A colony short on home-island Ore can use an extra site for its first Port.
  if (S.mode !== 'colony' && navalMap()) {
    const portRoom = firstFerry && !counts.port && aiSiteCount(p) <= maxSites;
    aiNaval(p, me, kinds, lvl, lander, !few && (sites < maxSites || portRoom), firstFerry);
    if (seasOn()) aiSeas(p, me, lvl, lander); // (Long Haul: Seas: Ports founded on the islands, ferry lines and shipping to them)
    aiNavy(p, me, lvl, lander, !few && sites < maxSites + 1, aiArmyKinds(kinds)); // (the war at sea: Destroyers and Coastal Batteries, where there is one)
  }

  // 4d) A gap with no crossing on foot (The Ring, Sky islands): Cargo Planes fly warbots over it.
  if (S.mode !== 'colony') aiAir(p, me, kinds, lvl);
  if (S.space && S.mode !== 'colony') aiSpace(p, me, kinds, lvl); // (space: Launch Pads, the craft, Point-Defence)
  if (S.vf && S.mode !== 'colony') aiVoid(p, me, lvl); // (The Void Fleet: the Flagship and its Line Ships)

  // 4d2) Orbital platforms: work the drawbridges whose control boxes we hold.
  if (S.orb && S.mode !== 'colony') aiBridges(p);

  // 4f) Bulk trade: pick a contract at the Trade Terminal.
  aiTrade(p, me);
  // 4g) A Vulcan Bomber now and then.
  if (S.mode !== 'colony') aiBomber(p, me);

  // 4b) Raids on the enemy's supply lines, and answering the enemy's raids on ours.
  if (S.mode !== 'colony') aiCounterRaid(p);
  if (S.mode !== 'colony' && S.time >= lvl.grace) { aiRaid(p, lvl); aiRaidScorch(p); }

  // 5) Attack. Domination: a rival about to win on land is attacked at once, at the Outposts and Keeps that hold it.
  // Uplinks: the same for one whose clock is running, at the forts whose land holds its Uplinks (and a band of
  // warbots goes to jam the nearest of them).
  const won = !!S.endless && rivalTurns(p); // (a free-for-all played on past a win on land or Uplinks: that clock is over, rivalOf)
  const domFoe = !won && S.victory === 'domination' && S.dom && S.dom.lead >= 0 && foes(S.dom.lead, p) ? S.dom.lead : -1;
  const upFoe = !won && S.victory === 'uplinks' && (S.upLead ?? -1) >= 0 && foes(S.upLead, p) ? S.upLead : -1; // (foes: a teammate's running clock is its own win too, and it used to jam it)
  const upWant = !won && S.victory === 'uplinks' && S.time - (P.lastAttack || -999) > 60 && ((S.upHeld && S.upHeld[p]) || 0) < uplinksNeeded() &&
    (S.uplinks || []).some((u) => u.owner >= 0 && u.owner !== p);
  if ((domFoe >= 0 || upFoe >= 0 || upWant) && S.time >= lvl.grace) P.nextAttack = Math.min(P.nextAttack, S.time);
  if (upFoe >= 0 && S.time >= lvl.grace) aiJamUplink(p, upFoe);
  // The Great Uplink win: a foe transmitting is everyone's first target (rivalOf): warbots go to jam it now, and the
  // marches, Missiles, bombers and the Lance go for it (see aiMarch, aiBomber, aiLanceWorth).
  const gupFoe = gupFoeLive(p);
  if (gupFoe) { P.nextAttack = Math.min(P.nextAttack, S.time); aiJamGup(p, gupFoe); }
  // (a foe's Mandate Array locking onto it or its team: the same, jam it now; GUP.jam is MANDATE.jam)
  const mdFoe = !hjHeld(p) && aiMandateFoe(p);
  if (mdFoe) { P.nextAttack = Math.min(P.nextAttack, S.time); aiJamGup(p, mdFoe); }
  // Medium, Normal and Hard rivals (`smart`) remember where their attacks were beaten (aiBattles), choose their marches
  // by what it takes to win there, mass before they march and storm the base with a decisive lead (aiMarch, aiStorm).
  if (P.stormOn) aiStorm(p);
  if (aiSharp(p)) { aiColumn(p); aiMarchLook(p); }
  // (A squeezed Commander or Warlord fights its way out to Ore or Crystal: aiBreakout.)
  if (aiRelentOn(p) && S.time >= lvl.grace) aiBreakout(p, lvl, me, lander);
  if (S.time < lvl.grace || S.time < P.nextAttack) return;
  aiBattles(P);
  let best = null, bestScore = -Infinity, bestAvail = 0, bestNeed = 0, heldB = null, heldScore = -Infinity, heldGun = 0;
  const sharp = aiSharp(p);
  // (Whichever rival's building is in reach; in a free-for-all only those of the colony whose turn it is (aiFaces), but for
  // what stands by its own Command Base or right by a fort of its own (AI_FACE), a fort just lost, an Uplink's and the Murmur's.)
  const face = aiFaces(p), forts = face >= 0 ? me.filter((e) => e.built && !e.dead && landFort(BDEFS[e.type])) : [];
  if (face >= 0 && face !== enemy) return; // (its turn passed on during this think, its storm just over: from the next one)
  const free = (b) => b.owner === face || isWild(b.owner) || (b.takenFrom === p && S.time - (b.takenAt ?? -1e9) < AI_RETAKE.secs) || dist2(b.x, b.y, lander.x, lander.y) <= AI_FACE.base * AI_FACE.base ||
    forts.some((e) => dist2(b.x, b.y, e.x, e.y) <= AI_FACE.fort * AI_FACE.fort) || (!won && S.victory === 'uplinks' && holdsUplink(b));
  for (const b of S.buildings) {
    if (b.dead || !rival(b.owner)) continue;
    if (face >= 0 && !free(b)) continue;
    if (aiGraveHomeShut(b)) continue; // (on The Graveyard, nothing on a rival's home hulk early on)
    const sp = aiSpare(p, b, false), avail = sp.n;
    if (avail < 2) continue;
    // Enough for the garrison, the defences that cover it (aiGuards: Pulse Turrets, Minigun Nests, Bunkers, Mortar
    // Pits, Disruptor Towers, a Keep, garrisons close enough to sortie) and any warbots standing guard nearby, fewer
    // with Bulwarks at the head of the squad (they go first: aiFire); a gun, enough for its own fire too (aiGunNeed).
    // A fort already shot down to a quarter of its armor, or a construction site, needs only the usual band, or one
    // more than the guns over it are worth. Under heavy guns with no Bulwark to lead, a third more (aiBare).
    const weak = b.built && BDEFS[b.type].mil && b.armor <= BDEFS[b.type].armor * SORTIE_ARMOR;
    const gar = b.built && !weak ? Math.ceil(b.garrison.length * 1.3) : 0;
    const base = !b.built ? 2 : weak ? lvl.threshold : Math.max(lvl.threshold, gar + 2);
    if (avail < base || (gar && avail < gar + 2)) continue;
    if (aiBeaten(P, b, avail)) continue; // (not where an attack was just beaten, without half as many again: aiBattles)
    const guard = guardsNear(b, sp.shields), gun = aiDefReach(b) > 0;
    let need = aiBare(Math.max(base, !b.built || weak ? guard + 1 : gar + 2 + guard, gun ? aiGunNeed(b, sp.shields) : 0), gun ? aiGunNeed(b) - 1 : guardsNear(b), sp.shields);
    if (diffAtLeast('hard')) need = Math.max(need, aiAnswerNeed(b, sp.shields)); // (all that will answer it: aiAnswerNeed)
    if (aiSovereign(p)) need = Math.ceil(need * aiSovMargin(p, b) - 1e-9); // (Sovereign: all in one go, or not at all: AI_SOV.margin)
    const def = BDEFS[b.type];
    let score = (def.mil ? 12 : 0) + (b.type === 'lander' ? (S.victory === 'uplinks' ? 5 : 25) : 0) - ugD(b.x, b.y, lander.x, lander.y) * 0.4 - b.garrison.length * 2;
    if (b.owner === domFoe && b.built && def.mil && def.terr && b.type !== 'lander') score += 30;
    if (aiNukeSeeks(p, b)) score += AI_NUKE.score; // (land in its missile's reach)
    if (aiRetake(p, b)) score += AI_RETAKE.score; // (a fort of ours just captured: back before its new owner digs in)
    // A fallen teammate's Command Base, held by the enemy: taken back, they're back in the game (FALLEN). First of all.
    if (b.type === 'lander' && b.was !== undefined && b.was !== p && isDown(b.was) && allies(p, b.was)) score += 40;
    // Short of Crystal: a fort whose land holds Crystal is worth more (taken, its land and the clusters on it are ours).
    if (crShort && b.built && def.mil && def.terr) score += Math.min(crystalHeld(b, def.terr), 80) * 0.1;
    // A Salvager (raider) goes for what the enemy lives on: a working building, a Fuel Station or a Depot over a fort
    // (where little guards it: it got this far). (It used to attack forts twice as often as anything else.)
    if (st.harass && b.built && !def.mil && !def.barrier && (def.staff || def.charger || def.store)) score += 16;
    if (!won && S.victory === 'uplinks' && holdsUplink(b)) score += b.owner === upFoe ? 40 : 30;
    if (!b.built) score -= 8;
    // Held back by the guns over it (it had the warbots for the rest): noted, for what it does instead (below). A
    // mission's scripted rival (P.bold: Hold the Line's Herald) makes its assault whatever the guns.
    if (avail < need && !P.bold) { if (score > heldScore) { heldScore = score; heldB = b; heldGun = 0; } continue; }
    // (aiSharp: the way there too, aiRoutePrice: held back the same by the guns and the army on the way. Priced only for
    // a target that would be the best yet.)
    if (score - guard > bestScore && sharp) {
      const rp = aiRoutePrice(p, b.x, b.y);
      if (rp && rp.later) return; // (its way is looked at next think, and the choice made then: AI_LATER)
      if (rp && avail < rp.need(sp.shields)) { if (score > heldScore) { heldScore = score; heldB = b; heldGun = rp.first; } continue; }
    }
    score -= guard; // (an unguarded target, if there's one as good)
    if (score > bestScore) { bestScore = score; best = b; bestAvail = avail; bestNeed = need; }
  }
  if (best) {
    // A target under a gun: the gun first. Warbots on an attack shoot back only at robots, so a squad sent at a building
    // a turret or Minigun Nest covers stood there hitting it while the gun shot them down; at the gun they knock it out.
    const gun = aiDefReach(best) ? null : getE(aiFirstGun(best.owner, best.x, best.y, best, (e) => attackAvailable(p, e) >= bestNeed));
    // (Not at walls the band couldn't shoot its way through: see attackBreach. The place is left alone a minute.)
    const tg = gun || best, n = gun ? attackAvailable(p, gun) : bestAvail, br = attackBreach(p, tg, n);
    if (br.need > br.shots) { aiWalled(P, tg); return; }
    const was = new Set();
    if (smart) for (const u of S.bots) if (!u.dead && u.owner === p && u.task && u.task.type === 'attack' && u.task.target === tg.id) was.add(u.id);
    const sent = sendAttack(p, tg, n, false, false, true);
    if (smart && sent && tg.built) (P.fights = P.fights || []).push({ x: tg.x, y: tg.y, n: sent, t: S.time, ids: S.bots.filter((u) => !u.dead && u.owner === p && u.task && u.task.type === 'attack' && u.task.target === tg.id && !was.has(u.id)).map((u) => u.id) });
    P.siegeAt = { x: best.x, y: best.y, until: S.time + 120 };
    P.nextAttack = S.time + 25;
    P.lastAttack = S.time;
    return;
  }
  // Nothing it can take: the best target the guns held back gets softened up while the army gathers (its Missiles
  // go for the defences round it, see step 4), and the Foundry makes a Bulwark
  // to lead the next attack (P.shieldWant).
  if (heldB) {
    // (held back by a gun on the way there, aiSharp: that gun is what is softened)
    const hg = heldGun && getE(heldGun), hb = hg && !hg.dead ? hg : heldB;
    P.shieldWant = S.time;
    if (!(P.siegeAt && S.time < P.siegeAt.until)) P.siegeAt = { x: hb.x, y: hb.y, until: S.time + 60 };
    P.soften = { x: hb.x, y: hb.y, until: S.time + 60 };
  }
  // A big army with nothing in reach marches on an enemy garrison (a rally flag beside it: the warbots fight what
  // they meet and attack what stands there): Medium and up, the one that takes the fewest to beat, with enough, or it
  // masses first; with a decisive lead, a storm of the enemy Command Base (aiMarch). An Easy rival marches on the
  // nearest, and with twice the enemy's army on the enemy Command Base itself.
  // A stranded Foundry cannot supply the usual march. A clear advantage still counts with a
  // smaller army, provided it can actually beat its target's guns and garrison. (Not held to the attack threshold
  // as well: with no parts the army never grows to it, and on Hollow Small seed 25 a colony with four armed warbots
  // against none sat out the last half hour; aiMarch's own floor for a crushing march, 4, stands.)
  // (Any map since the dead-planet rule above: it was the Hollow's alone.) With the enemy out of parts as well, a lead
  // of two is enough.
  // (`finish` carries the band that is enough into aiMarch, which used to ask twice the enemy's army and two more
  // again: four armed against two on a dead planet went to march, and the march sent nobody.)
  const finishAt = Math.max(4, deadPlanet ? enemyArmy + 2 : enemyArmy * 2 + 2);
  const finish = stalledParts && ready >= finishAt ? finishAt : 0;
  const crushing = (army >= lvl.threshold * 2 && army >= enemyArmy * 2 + 2) || finish > 0;
  if (P.massFor && S.time > P.massFor.until) P.massFor = null;
  // (A Herald that rushed, st.rush, with three times the enemy's army: it wasn't beaten there, it ran out of Ammo. It goes again with who is armed, none kept home.)
  if (st.rush && aiRout(p, army, enemyArmy)) { P.beaten = null; P.homeGuard = 0; }
  if (st.push) aiPush(p, lvl, army, enemyArmy);
  const pushing = P.pushOn > S.time; // (a Warden's push: it marches then with all it can gather, see aiPush)
  // An Easy rival far ahead late in the game: its gentler finishing march (aiEasyFinish).
  // (Or, well ahead in buildings too, with AI_EASY_FINISH.ahead's smaller lead in warbots: two Settlers short of parts on
  // Standard seed 7 ran armies of 5 to 18 to the 75-minute cap, the one ahead never quite two and a half times the other.)
  const built = (q) => { let n = 0; for (const b of S.buildings) if (!b.dead && b.built && b.owner === q) n++; return n; }, EA = AI_EASY_FINISH.ahead;
  const easyFin = !smart && S.time >= AI_EASY_FINISH.at && (ready >= Math.max(AI_EASY_FINISH.least, enemyArmy * AI_EASY_FINISH.lead + AI_EASY_FINISH.plus) ||
    (ready >= Math.max(AI_EASY_FINISH.least, enemyArmy * EA.lead + EA.plus) && built(enemy) < built(p) * EA.built));
  if ((pushing || army >= lvl.threshold * 2 || finish || easyFin) && !aiRushWait(p) && S.time - (P.lastMarch || -999) > (st.marchGap || 120) && !(P.march && rallyById(P.march)) && !P.stormOn) {
    let tgt = null, bd = Infinity;
    const enemyBase = getE(S.players[enemy].lander);
    // Uplinks: the nearest fort holding one of the enemy's Uplinks comes first, even ahead of a crushed rival's Command Base.
    if (S.victory === 'uplinks') for (const b of S.buildings) {
      if (b.dead || b.owner !== enemy || !holdsUplink(b)) continue;
      const d = dist2(b.x, b.y, lander.x, lander.y);
      if (d < bd) { bd = d; tgt = b; }
    }
    if (tgt) { /* (an Uplink fort) */ }
    else if (smart) { if (aiMarch(p, lvl, enemy, army, enemyArmy, crushing, finish)) return; }
    else if (easyFin) { if (aiEasyFinish(p, lvl, enemy)) return; }
    else if (crushing && enemyBase && !enemyBase.dead && enemyBase.owner === enemy && !aiGraveHomeShut(enemyBase)) tgt = enemyBase;
    else for (const b of S.buildings) {
      if (b.dead || b.owner !== enemy || !b.built || fogHid(b) || !BDEFS[b.type].mil || BDEFS[b.type].barracks || aiGraveHomeShut(b)) continue; // (not a Barracks: no land to take)
      const d = dist2(b.x, b.y, lander.x, lander.y);
      if (d < bd) { bd = d; tgt = b; }
    }
    if (tgt) {
      let spot = null;
      for (const [di, dj] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
        const i = tgt.x + di, j = tgt.y + dj;
        if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === homeZone(p)) { spot = { i, j }; break; }
      }
      // A march may empty the garrisons far behind the lines (a big empire keeps one warbot in each).
      // Against a rival with next to no army, a small band is enough to finish it; and either way, more for the
      // guns that cover the flag (their worth in warbots: aiGuards, less what its Bulwarks take, which lead it).
      const sp = spot ? aiSpare(p, { x: spot.i, y: spot.j }, 'flag') : null, avail = sp ? sp.n : 0;
      const guns = spot ? Math.ceil(aiFire(aiGuards(tgt.owner, spot.i, spot.j, 2, null).filter((e) => aiDefReach(e.b)), sp.shields) - 1e-9) : 0;
      const need = (crushing ? Math.max(4, enemyArmy * 2 + 2) : pushing ? lvl.threshold : lvl.threshold * 2) + guns;
      if (spot && avail >= need) {
        const { sent, rally } = sendToRally(p, spot.i, spot.j, pushing ? Math.min(30, avail) : Math.min((crushing ? 22 : 14) + guns, crushing ? avail : avail - 2), true, false, true);
        if (sent) { rally.first = aiFirstGun(tgt.owner, spot.i, spot.j); P.march = rally.id; P.lastMarch = S.time; return; }
      } else if (spot && avail >= need - guns) P.shieldWant = S.time; // (held back by the guns there)
      // High Relay: its one Uplink is the game, and a held peak is never cheap to take: held back from the fort holding it,
      // the rival masses for it, as for any march (aiMarch: its army target rises, its Outposts give up their keepers), and
      // goes once it has them. (It used to wait for the army to grow on its own, and the first colony up the peak sat out
      // its clock in every two-colony bench game.)
      if (spot && avail < need && S.summit && tgt && holdsUplink(tgt) && need <= AI_PEAK.mass && !(P.massFor && S.time <= P.massFor.until && P.massFor.need >= need + 2)) {
        P.massFor = { need: need + 2, until: S.time + 240, march: true }; P.shieldWant = S.time;
      }
    }
  }
  // Recall a march after it has had time to reach the flag and fight. (Storms use aiStorm; an Easy rival's finishing
  // band moves on from what it took, aiEasyRoll.)
  const march = P.march && rallyById(P.march);
  if (march && P.easyFin === march.id) {
    if (S.time - (P.lastMarch || 0) > aiMarchTime(lander, march, AI_EASY_FINISH.stay)) aiEasyHome(P, march);
    else aiEasyRoll(p, lvl, enemy, march);
  } else if (march && !(P.stormOn && P.stormOn.id === P.march) && !aiOnClock(p, march) && (S.time - (P.lastMarch || 0) > Math.max(aiMarchTime(lander, march, 150), march.col && march.eta ? march.eta + MARCH_COL.stay - (P.lastMarch || 0) : 0) + (aiSeizing(p, march) ? AI_SEIZE.stay : 0) || aiMarchLost(p, march))) {
    recallRally(march.id); P.march = 0;
  }
  // A big army with nothing in reach: push a forward Outpost toward the enemy Command Base.
  const enemyL = getE(S.players[enemy].lander);
  if (enemyL && army >= lvl.threshold * 2 && S.time - (P.lastAttack || 0) > 60 && aiSiteCount(p) < maxSites && aiAffordable(p, 'outpost')) {
    let spot = null, bd = Infinity;
    // (Uplinks: toward the nearest one that isn't ours)
    const goal = S.victory === 'uplinks' ? (S.uplinks || []).filter((u) => u.owner !== p).sort((a, c) => dist2(a.x, a.y, lander.x, lander.y) - dist2(c.x, c.y, lander.x, lander.y))[0] || enemyL : enemyL;
    // (Where its Workers can walk to on a charge, its army going with them under the guns: aiOverreach. It used to
    // pick the reachable tile nearest the enemy base whatever the way there, and in the owner's Long haul game put one
    // 150 tiles' walk away in the player's half every minute for a quarter of an hour. Hard and Warlord only: an Easy
    // rival held to it on Standard 21 never won, its push spot being on a shelf only the enemy's side reaches.)
    const walkTo = diffAtLeast('hard');
    for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) {
      const o = S.owner[j * S.W + i];
      if (o !== p && !(o < 0 && inReach(p, j * S.W + i))) continue; // our land, or no-one's within reach
      const d = dist(i, j, goal.x, goal.y);
      if (d >= bd || (walkTo && aiOverreach(p, i, j, AI_WALK.site, false))) continue;
      if (canPlace(p, 'outpost', i, j, true).ok && !wouldBlock(j * S.W + i)) { bd = d; spot = { x: i, y: j }; }
    }
    if (spot) { placeSite(p, 'outpost', spot.x, spot.y); P.lastAttack = S.time - 30; }
  }
}

/**
 * Living with the Murmur (see MURMUR; Versus with them in the game). The Murmur are nobody's side: they hit every
 * colony alike, and the rival treats them as the third enemy they are, not as its war.
 * - By night its garrisons defend: the Command Base keeps two warbots home (Medium and up: P.homeGuard), and every
 *   fort answers creatures battering the buildings round it (critterBite marks them raided, see garrisonDefense).
 * - A tunnel exit near its land (within AI_EXIT_NEAR tiles of a building of its own) is collapsed, by day or night: a
 *   band of warbots, more where creatures stand round it.
 * - By day, with no night coming soon and an army to spare (its attack threshold and AI_NEST_SPARE more), it strikes
 *   the nearest nest within AI_NEST_REACH tiles of its buildings: enough for the nest, its guards and its level.
 *   First, though, a nest that sits on what it's running out of (aiNestRiches: Ore, and oil where that's its Fuel),
 *   within AI_NEST_RICH_REACH tiles: for that one its rear garrisons send every warbot they hold, and while it hasn't
 *   the warbots it masses for it (P.massFor: the army target rises and its Outposts give up their keepers).
 *   (The Hollow, Medium seed 11: once the home Ore and seeps were worked out, all the Ore and oil left lay 2 to 5 tiles
 *   from the flank caverns' nests. The rival builds nothing within aiNestClear() tiles of a nest, and it struck the
 *   nests nearest its buildings, which guarded nothing, so both colonies ran dry of Alloy and Fuel at half an hour with
 *   ten warbots each and no way to make more, and the game never ended.)
 * - The Murmur never stall its own attacks: their bites don't call the army home (homeCall: wildHit), and they
 *   aren't counted as an enemy army anywhere.
 * One order every AI_MURMUR_EVERY seconds at most.
 */
const AI_EXIT_NEAR = 12, AI_NEST_REACH = 26, AI_NEST_SPARE = 4, AI_MURMUR_EVERY = 8, AI_NEST_CLEAR = 8;
// (In Versus a nest's guards only go for what comes within GUARD_VERSUS (3) tiles, so the rival builds as near as
// AI_NEST_CLEAR_VS: on the Hollow the Ore off its home ground can all lie 3 to 7 tiles from nests, and kept 8 off them
// it ran out of Ore a quarter of an hour in, for good.)
const AI_NEST_CLEAR_VS = 6;
function aiNestClear() { return S.mode === 'colony' ? AI_NEST_CLEAR : AI_NEST_CLEAR_VS; }
/** Ore and oil it can still get at with every nest standing, under which a nest holding more is worth a strike (see aiNestRiches). */
const AI_NEST_ORE = 150, AI_NEST_OIL = 60, AI_NEST_RICH_REACH = 34;
/**
 * What clearing each nest would give rival p: the Ore and oil within aiNestClear() tiles of it (the ground it keeps
 * off while the nest stands, and where the guards keep its workers off), on ground its robots can walk to and no rival
 * holds, and by no other nest (clearing this one wouldn't free that). It counts only what p is running out of: Ore once
 * the Ore it can still get at elsewhere is under AI_NEST_ORE, and oil once that's under AI_NEST_OIL, where oil is its
 * Fuel (no Bio Farm at work: in the Hollow, always). A Map of nest id to how much.
 */
function aiNestRiches(p, nests) {
  const out = new Map(), zone = homeZone(p), c2 = aiNestClear() ** 2, held = [];
  const farm = S.buildings.some((b) => !b.dead && b.owner === p && b.built && b.type === 'farm' && !b.depleted);
  // Once its last working Mine runs out, a vein on the far side of the Hollow is not a reserve.
  const oreCrisis = hollowOn() && goodTotal(p, 'ore') < BDEFS.smelter.inp.ore &&
    !S.buildings.some((b) => !b.dead && b.owner === p && b.type === 'mine' && aiGathers(b));
  let ore = 0, oil = 0;
  for (let t = 0; t < S.W * S.H; t++) {
    const r = S.res[t];
    if ((r !== R_ORE && (r !== R_OIL || farm)) || !S.amt[t] || S.zone[t] !== zone) continue;
    if (S.owner[t] >= 0 && S.owner[t] !== p && !isWild(S.owner[t])) continue; // (a rival's)
    const i = t % S.W, j = (t / S.W) | 0;
    let by = null, n = 0;
    for (const b of nests) if (dist2(b.x, b.y, i, j) < c2) { by = b; n++; }
    if (!n) {
      if (r === R_OIL) oil += S.amt[t];
      else if (!oreCrisis || S.owner[t] === p || (inReach(p, t) && !hotFor(p, t))) ore += S.amt[t];
    }
    else if (n === 1) held.push([by.id, r, S.amt[t]]);
  }
  for (const [id, r, a] of held) if (r === R_ORE ? ore < AI_NEST_ORE : oil < AI_NEST_OIL) out.set(id, (out.get(id) || 0) + a);
  return out;
}
/**
 * Where the Murmur cut the power at one of p's buildings in the last two nights with no gun of p's over it now (see
 * murmurCut), or null: a Pulse Turret goes there (the rival's answer to their craft on Active).
 */
function aiMurCut(P) {
  const c = P.murCut;
  if (!c || S.time - c.t > TOD_LEN * 2) return null;
  for (const b of S.buildings) if (!b.dead && b.owner === P.id && b.type === 'turret' && dist2(b.x, b.y, c.x, c.y) <= 16) return null;
  return c;
}

function aiMurmur(p, lvl, lander, smart) {
  const P = S.players[p], now = localT(lander.x, lander.y); // (Moving night: by the hour at its Command Base)
  const night = murmurNight(now);
  if (smart && night && (P.homeGuard || 0) < 2) P.homeGuard = 2;
  if (S.time < (P.murT || 0)) return;
  P.murT = S.time + AI_MURMUR_EVERY;
  if (aiHarrow(p)) return; // (a Harrow coming: the whole army against it, nothing sent off in small squads)
  const mine = S.buildings.filter((b) => !b.dead && b.owner === p);
  const near = (e, r) => { let bd = r * r + 1; for (const b of mine) { const d = dist2(b.x, b.y, e.x, e.y); if (d < bd) bd = d; } return Math.sqrt(bd); };
  const going = new Map();
  for (const u of S.bots) if (!u.dead && u.owner === p && u.task && u.task.type === 'attack') going.set(u.task.target, (going.get(u.task.target) || 0) + 1);
  for (const r of S.rallies) if (r.owner === p && r.target) going.set(r.target, (going.get(r.target) || 0) + 1);
  const around = (e, r) => { let n = 0; for (const u of S.bots) if (!u.dead && !u.inside && isWild(u.owner) && dist2(u.x, u.y, e.x + 0.5, e.y + 0.5) <= r * r) n++; return n; };
  // 0) A Sapper underground heading in under its Walls or guns (Active): warbots to where the ground heaves up, to
  //    strike it as it comes up (it can't be hit below).
  if (P.sapRally && S.time - P.sapRally.t > 40) { if (rallyById(P.sapRally.id)) recallRally(P.sapRally.id); P.sapRally = null; } // (called home after)
  for (const u of S.bots) {
    if (P.sapRally || u.dead || !u.under || !u.task || u.task.role !== 'sap' || near({ x: u.task.x, y: u.task.y }, 12) > 12) continue;
    if (rallyAvailable(p, u.task.x, u.task.y) < 2) continue;
    const res = sendToRally(p, u.task.x, u.task.y, 3, false, true);
    if (res && res.sent) { P.sapRally = { id: res.rally.id, t: S.time }; return; }
  }
  // 0b) A road its carriers keep turning back on from the Murmur: by day, with the army to spare, a few warbots to
  //     clear it (aiRoadGuard; with a smaller army, two against one or two Murmur alone).
  if (aiMassing(p)) return; // (a decisive march first)
  if (!night && aiRoadGuard(p, aiArmyOf(p) >= lvl.threshold + AI_NEST_SPARE)) return;
  // 1) Exits near its land, nearest first (the first three it might reach). By day, with nothing up round it, the
  //    garrisons send even the warbots they keep at home (all: only the Command Base keeps its own): a quiet exit is
  //    a short walk and a few shots, and every night it stays open it brings a pack.
  const exits = S.buildings.filter((e) => !e.dead && e.type === 'burrow' && !going.get(e.id)).map((e) => ({ e, d: near(e, AI_EXIT_NEAR) }))
    .filter((o) => o.d <= AI_EXIT_NEAR).sort((a, b) => a.d - b.d || a.e.id - b.e.id).slice(0, 3);
  for (const { e } of exits) {
    const up = around(e, 6), need = 3 + Math.ceil(up * 0.7);
    if (aiMurmurStrike(p, e, need, need + 1, !night && !up)) return;
  }
  // 2) By day, a nest, with the army to spare.
  if (night || murmurNight(now + 100) || P.passive) return;
  const army = aiArmyOf(p);
  if (army < lvl.threshold + AI_NEST_SPARE) return;
  // (A nest on what it's running out of first, the one holding most, further off too: see aiNestRiches.)
  const nests = S.buildings.filter((b) => !b.dead && isNestB(b)), riches = aiNestRiches(p, nests);
  let nest = null, ns = Infinity;
  for (const b of nests) {
    if (going.get(b.id)) continue;
    const rich = riches.get(b.id) || 0, reach = rich ? AI_NEST_RICH_REACH : AI_NEST_REACH, d = near(b, reach);
    const s = d - (rich ? 100 + Math.min(rich, 200) * 0.1 : 0);
    if (d <= reach && s < ns) { ns = s; nest = b; }
  }
  if (!nest) return;
  const rich = riches.has(nest.id), need = 4 + (nest.level || 1) + Math.ceil(around(nest, 6) * 0.6);
  if (aiMurmurStrike(p, nest, need + 2, need + 2, false, rich) || !rich) return;
  if (!(P.massFor && S.time <= P.massFor.until && P.massFor.need >= need + 2)) P.massFor = { need: need + 2, until: S.time + 120 };
}

/**
 * The Carrier drop (CARRIER_DROP): rival p races for the pod from the warning on, with CARRIER_DROP.ai.n warbots (no
 * fewer than ai.min to spare) sent to a rally flag on it from its garrisons, as any flag: the first to stand on it takes
 * it. The flag comes down once the pod is taken (by anyone) or after ai.hold s. One try a pod; a squad it can't spare yet
 * waits for a later think. Its normal tools only: no bonus.
 */
function aiCarrier(p) {
  const P = S.players[p], pod = S.cd.pod, A = CARRIER_DROP.ai;
  if (P.cdRally) {
    const r = rallyById(P.cdRally.id);
    if (r && pod && pod.n === P.cdRally.n && S.time - P.cdRally.t <= A.hold) return;
    if (r) recallRally(r.id);
    P.cdRally = null;
    return;
  }
  if (!pod || P.cdTry === pod.n || S.mode === 'colony' || aiMassing(p)) return;
  const avail = rallyAvailable(p, pod.x, pod.y);
  if (avail < A.min) return;
  P.cdTry = pod.n;
  const res = sendToRally(p, pod.x, pod.y, Math.min(A.n, avail), false, true);
  if (res && res.sent) P.cdRally = { id: res.rally.id, t: S.time, n: pod.n };
}

/**
 * A building of rival p's whose carriers keep turning back from the Murmur on their way to it (murmurShy, SHY_ROAD:
 * on Standard seed 25 Haulers turned back 102 times on one Mine's road and its Ore stalled): AI_ROAD_GUARD.n warbots
 * to a rally flag where they last turned back from (b.shyX, b.shyY), to clear the road; the flag comes down after
 * AI_ROAD_GUARD.hold s. One such flag at a time; the building worst off first; by day, with the army to spare for a
 * nest (aiMurmur: a squad sent off early, before its first march, cost a Steward its Command Base on Standard seed 25).
 * Its gatherers turning back on their way out count too (GATHER_SHY). With a smaller army (`spare` false), a lone
 * Murmur or two (AI_ROAD_GUARD.lone or fewer within AI_ROAD_GUARD.look tiles of where they turned back, none of them
 * a nest's guards) still gets AI_ROAD_GUARD.few warbots while it has AI_ROAD_GUARD.keep more at home: one Scuttler
 * parked by its Harvesters starved a Settler rival of Fiber for the rest of the game (Standard seed 11: the
 * rival-persistence review of Nov 27 2026). True if it sent a squad.
 */
const AI_ROAD_GUARD = { n: 3, hold: 90, near: 3, few: 2, lone: 2, look: 5, keep: 2 };
function aiRoadGuard(p, spare) {
  const P = S.players[p];
  if (P.roadRally) {
    const r = rallyById(P.roadRally.id);
    if (r && S.time - P.roadRally.t <= AI_ROAD_GUARD.hold) return false;
    if (r) recallRally(r.id);
    P.roadRally = null;
  }
  let b = null;
  const shyOf = (e) => Math.max(e.shyN || 0, e.gshyN || 0);
  for (const e of S.buildings) if (!e.dead && e.owner === p && e.shyX !== undefined && murmurShy(e) && (!b || shyOf(e) > shyOf(b))) b = e;
  if (!b) return false;
  let send = AI_ROAD_GUARD.n;
  if (!spare) {
    // (a smaller army: only against a lone Murmur or two out in the open, not a nest's guards)
    let n = 0, guards = false;
    const R2 = AI_ROAD_GUARD.look * AI_ROAD_GUARD.look;
    for (const v of S.bots) if (!v.dead && isWild(v.owner) && foeReach(v) && dist2(v.x, v.y, b.shyX + 0.5, b.shyY + 0.5) <= R2) { n++; if (nestGuarding(v)) guards = true; }
    if (!n || n > AI_ROAD_GUARD.lone || guards) return false;
    let armed = 0;
    for (const u of S.bots) if (!u.dead && u.owner === p && isArmy(u) && botArmed(u)) armed++;
    if (armed < AI_ROAD_GUARD.few + AI_ROAD_GUARD.keep) return false;
    send = AI_ROAD_GUARD.few;
  }
  const hz = homeZone(p);
  let spot = null;
  for (let r = 0; r <= AI_ROAD_GUARD.near && !spot; r++) for (let dj = -r; dj <= r && !spot; dj++) for (let di = -r; di <= r && !spot; di++) {
    const i = b.shyX + di, j = b.shyY + dj;
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r || !inMap(i, j) || !walkable(tIdx(i, j)) || S.bAt[tIdx(i, j)] || S.zone[tIdx(i, j)] !== hz) continue;
    spot = [i, j];
  }
  if (!spot || rallyAvailable(p, spot[0], spot[1]) < send) return false;
  const res = sendToRally(p, spot[0], spot[1], send, false, true);
  if (!res || !res.sent) return false;
  P.roadRally = { id: res.rally.id, t: S.time };
  return true;
}

/**
 * A Harrow coming for colony p (going for it, or within HARROW.aiReach tiles of its buildings): its army gathers on one
 * rally flag in its way, every warbot it can spare (the rear garrisons too), a few tiles ahead of it on the way to what
 * it's after (or by that, if it's already close), the flag moved as it comes; it masses more (P.massFor), calls home
 * the squads out at exits or nests and sends no more meanwhile. The flag comes
 * down when the Harrow is gone. True while one is coming.
 */
function aiHarrow(p) {
  const P = S.players[p];
  let h = null, hd = Infinity;
  for (const u of S.bots) {
    if (u.dead || !isHarrow(u) || !u.task) continue;
    let d = u.task.p === p ? 0 : Infinity;
    if (d) for (const b of S.buildings) if (!b.dead && b.owner === p) d = Math.min(d, dist(b.x + 0.5, b.y + 0.5, u.x, u.y));
    if (d <= HARROW.aiReach && (d < hd || (d === hd && h && u.id < h.id))) { hd = d; h = u; }
  }
  if (!h) {
    if (P.hwRally) { if (rallyById(P.hwRally.id)) recallRally(P.hwRally.id); P.hwRally = null; }
    return false;
  }
  if (!(P.massFor && S.time <= P.massFor.until && P.massFor.need >= HARROW.aiNeed + 4)) P.massFor = { need: HARROW.aiNeed + 4, until: S.time + 120 };
  const tb = getE(h.task.tb), L = getE(P.lander), aim = tb && !tb.dead && tb.owner === p ? bCentre(tb) : L ? { x: L.x + 0.5, y: L.y + 0.5 } : null;
  if (!aim) return true;
  const d = dist(h.x, h.y, aim.x, aim.y), k = d > 10 ? 7 / d : 0;
  let gx = Math.floor(d > 10 ? h.x + (aim.x - h.x) * k : aim.x), gy = Math.floor(d > 10 ? h.y + (aim.y - h.y) * k : aim.y);
  // (open ground for the flag, near there)
  let spot = null;
  for (let r = 0; r <= 4 && !spot; r++) for (let dj = -r; dj <= r && !spot; dj++) for (let di = -r; di <= r && !spot; di++) {
    const i = gx + di, j = gy + dj;
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r || !inMap(i, j) || !walkable(tIdx(i, j)) || S.bAt[tIdx(i, j)] || S.zone[tIdx(i, j)] !== homeZone(p)) continue;
    spot = [i, j];
  }
  if (!spot) return true;
  let old = P.hwRally && rallyById(P.hwRally.id);
  // (A squad out at a Murmur exit or nest comes to it: its flag becomes the Harrow's, the rest are called home. With
  // the Murmur bolder, a night can find much of the army out there.)
  const wildFlag = (r) => { const tg = r.owner === p && r.target ? getE(r.target) : null; return !!tg && !tg.dead && isWild(tg.owner); };
  if (!old) { const r = S.rallies.find(wildFlag); if (r) { r.target = 0; r.first = 0; r.x = spot[0] + 0.5; r.y = spot[1] + 0.5; old = r; P.hwRally = { id: r.id, t: S.time }; } }
  for (const r of S.rallies.filter(wildFlag)) recallRally(r.id);
  // (the flag moves with it, its army with the flag, until the fight is on there)
  if (old && dist(old.x, old.y, h.x, h.y) > 6) { old.x = spot[0] + 0.5; old.y = spot[1] + 0.5; }
  const res = sendToRally(p, old ? Math.floor(old.x) : spot[0], old ? Math.floor(old.y) : spot[1], 99, true, true);
  if (!old) P.hwRally = res && res.rally ? { id: res.rally.id, t: S.time } : null;
  return true;
}

/**
 * Send `send` warbots at Murmur building e if at least `need` can go: straight at it from the garrisons in reach
 * (sendAttack; with `all`, those they keep at home too, but the Command Base's), or, from further off, to a rally flag beside it that comes down with it (as the Army's Attack does:
 * the 'assault' order; with `rear`, garrisons far from the rival send every warbot they hold, as for a march). True if any went.
 */
function aiMurmurStrike(p, e, need, send, all, rear) {
  if (attackAvailable(p, e, all) >= need) return sendAttack(p, e, send, all, false, true) > 0;
  for (const [di, dj] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
    const i = e.x + di, j = e.y + dj;
    if (!inMap(i, j) || !walkable(tIdx(i, j)) || S.bAt[tIdx(i, j)] || S.zone[tIdx(i, j)] !== homeZone(p)) continue;
    if (rallyAvailable(p, i, j, !!rear) < need) return false;
    const res = sendToRally(p, i, j, send, !!rear, false, true);
    if (res.sent) res.rally.target = e.id; // (it comes down with the target: followRallies)
    return res.sent > 0;
  }
  return false;
}

/**
 * Naval maps: once the colony runs (a Foundry, a few minutes in), a Port on its shore; with a fair army,
 * a Ferry for it; and every few minutes, with warbots to spare, a beach landing of up to six of them on
 * the shore beside the enemy building the Ferry can reach that's least covered by turrets and garrisons.
 */
function aiNaval(p, me, kinds, lvl, lander, canBuild, firstFerry) {
  const P = S.players[p];
  // Warbots it landed march on from the beach once there's nothing left to fight round the flag: the
  // nearest enemy building they can walk to (the enemy Command Base if it's not much further).
  // (Not a band still gathering on its beach: see aiBeach.) "Round the flag" is as near as the warbots holding it
  // go for a building (RALLY_REACH2, holdRally): it was 4 tiles, so a band landed on Islands seed 21 with a Quarry
  // 3.6 tiles off stood by its flag from minute 26 to the cap, neither shooting the Quarry nor marching on.
  for (const r of S.rallies) {
    if (r.owner !== p || !r.landing || S.time - r.landing < 15 || (P.beach && !P.beach.go && P.beach.rid === r.id) || (S.terr && ttyBand(p, r.id))) continue;
    if (S.buildings.some((b) => !b.dead && foes(b.owner, p) && b.owner >= 0 && dist2(b.x + 0.5, b.y + 0.5, r.x, r.y) < RALLY_REACH2)) continue;
    const z = S.zone[tIdx(Math.floor(r.x), Math.floor(r.y))];
    let tgt = null, bd = Infinity;
    for (const b of S.buildings) {
      if (b.dead || !foes(b.owner, p) || b.owner < 0 || BDEFS[b.type].wild || S.zone[tIdx(b.x, b.y)] !== z) continue;
      const d = dist(b.x, b.y, r.x, r.y) - (b.type === 'lander' ? 8 : 0);
      if (d < bd) { bd = d; tgt = b; }
    }
    if (tgt) { for (const u of rallyMembers(r.id)) if (!(u.task && u.task.type === 'attack' && u.task.target === tgt.id)) { u.task = { type: 'attack', target: tgt.id }; u.path = null; } }
    else if (seasOn() && z !== homeZone(p) && S.time - r.landing >= AI_SEAS.strand) aiSeaStrand(p, r);
  }
  // Armed warbots of ours left idle across the water (landed, with no garrison of ours there to go to)
  // go after the nearest enemy building on their island.
  const hz = homeZone(p);
  for (const u of S.bots) {
    if (u.dead || u.owner !== p || !isArmy(u) || u.inside || u.ferryWait || !botArmed(u)) continue;
    if (u.task && u.task.type !== 'garrison') continue;
    const z = S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))], gb = u.task && getE(u.task.bld);
    if (z === hz || (gb && S.zone[tIdx(gb.x, gb.y)] === z)) continue;
    let tgt = null, bd = Infinity;
    for (const b of S.buildings) {
      if (b.dead || !foes(b.owner, p) || b.owner < 0 || BDEFS[b.type].wild || S.zone[tIdx(b.x, b.y)] !== z) continue;
      const d = dist(b.x, b.y, u.x, u.y) - (b.type === 'lander' ? 8 : 0);
      if (d < bd) { bd = d; tgt = b; }
    }
    if (tgt) { cancelTask(u); u.task = { type: 'attack', target: tgt.id }; u.path = null; }
  }
  if (S.time < 240 || !me.some((b) => b.type === 'foundry' && b.built)) return;
  const ports = me.filter((b) => BDEFS[b.type].port);
  if (!ports.length) {
    if (canBuild && aiAffordable(p, 'port')) { const spot = aiFindSpot(p, 'port', lander); if (spot) placeSite(p, 'port', spot.x, spot.y); }
    return;
  }
  const army = aiArmyKinds(kinds); // (the whole army, specialists too)
  // Ships are built at the Port nearest home (its shipyard).
  const yard = ports.filter((b) => b.built).sort((a, b) => dist2(a.x, a.y, lander.x, lander.y) - dist2(b.x, b.y, lander.x, lander.y))[0];
  // (Long Haul: Seas: the first Ferry keeps to its ferry line to the islands and its founding (aiSeas); landings take the others.)
  const ferries = S.bots.filter((u) => !u.dead && u.owner === p && BOTS[u.type].ferry).slice(seasOn() ? 1 : 0), ferry = ferries[0];
  if (!ferry && yard && army >= lvl.threshold && !(yard.yard && yard.yard.ferry > 0) && !botBanned(p, 'ferry')) {
    orderAtYard(yard, 'ferry', 1);
    if (firstFerry) yard.prio = 'high';
  }
  // (Ithaca I: half the planet is across a sea: a second Ferry, and a third once it is short of the share that wins or late on, so
  // landings go to more than one coast.)
  if (S.region && ferry && yard && army >= lvl.threshold && !(yard.yard && yard.yard.ferry > 0) && !botBanned(p, 'ferry') &&
    ferries.length < (S.time > PLANET.ferries[1] && army >= lvl.threshold * 2 ? 3 : S.time > PLANET.ferries[0] ? 2 : 1)) orderAtYard(yard, 'ferry', 1);
  // Later on, a second Port out toward the enemy, kept stocked from home by a Container Ship (Cement for
  // building at the front, Ammo for the warbots there).
  if (ports.length === 1 && ports[0].built && S.time > 900 && canBuild && aiAffordable(p, 'port')) {
    const spot = aiFindSpot(p, 'port', lander);
    if (spot && dist(spot.x, spot.y, ports[0].x, ports[0].y) >= 15) placeSite(p, 'port', spot.x, spot.y);
  }
  const built = ports.filter((b) => b.built);
  if (built.length >= 2 && yard) {
    const far = built.reduce((a, b) => (dist2(b.x, b.y, lander.x, lander.y) > dist2(a.x, a.y, lander.x, lander.y) ? b : a));
    if (!far.keep) { setKeep(far, 'cement', 12); setKeep(far, 'ammo', 6); }
    // (Not while a Ferry is on order: the yard builds a Container Ship first, and short of Alloy that held the Ferry back
    // for half an hour.)
    if (!S.bots.some((u) => !u.dead && u.owner === p && u.type === 'cargoship') && !(yard.yard && (yard.yard.cargoship > 0 || yard.yard.ferry > 0))) orderAtYard(yard, 'cargoship', 1);
  }
  // (Long Haul: Seas: the Ferry founds a Port on an island first (aiSeas); landings only once one stands, and until
  // AI_SEAS.land s only on the islands, to contest them: an early landing at a rival's home on its thin land ended
  // games at 11 minutes, before either colony had crossed.)
  const isleOnly = seasOn() && S.time < AI_SEAS.land;
  if (isleOnly && !aiSeaPorts(p).length) return;
  // Medium and up, against a rival across the water: a band that gathers on a beach first (aiBeach).
  if (S.difficulty !== 'easy' && !isleOnly && aiBeach(p, lvl, army, ferries, yard)) return;
  if (!ferry || ferry.landing || !ferry.inside || S.time < lvl.grace || S.time - (P.lastLanding || -999) < 150) return;
  const port = getE(ferry.inside);
  if (!port || !BDEFS[port.type].port) return;
  const lead = aiSeaLead(p, army), avail = rallyAvailable(p, port.x, port.y, lead ? 'all' : true);
  if (avail < Math.min(4, lvl.threshold) || army < lvl.threshold + 2) return;
  // The beach: a shore tile the Ferry can reach beside an enemy building, scored by how close it is and
  // how little guards it (turrets and garrisons within 6 tiles count against it).
  let targets = S.buildings.filter((b) => !b.dead && b.owner >= 0 && foes(b.owner, p) && !fogHid(b) && !BDEFS[b.type].wild && S.players[b.owner] && !S.players[b.owner].out);
  const face = aiFaces(p);
  if (face >= 0 && targets.some((b) => b.owner === face)) targets = targets.filter((b) => b.owner === face);
  if (!targets.length) return;
  // A rival with next to no army left (in a free-for-all, the one whose turn it is: aiFaces): land right by its Command Base to finish it.
  let weak = -1, wa = 4;
  for (let o = 0; o < S.players.length; o++) {
    const eL = getE(S.players[o].lander);
    if (!foes(o, p) || S.players[o].out || !eL || eL.dead || eL.owner !== o || (face >= 0 && o !== face)) continue;
    const n = S.bots.reduce((k, u) => k + (!u.dead && u.owner === o && isArmy(u) ? 1 : 0), 0);
    if (n < wa) { wa = n; weak = o; }
  }
  if (weak >= 0) targets = [getE(S.players[weak].lander)];
  if (isleOnly) targets = targets.filter((b) => seaIsleTile(tIdx(b.x, b.y)));
  if (!targets.length) return;
  const guard = (i, j) => targets.reduce((n, b) => n + (dist2(b.x, b.y, i, j) <= 36 ? (aiDefReach(b) ? 3 : 0) + (b.garrison ? b.garrison.length : 0) : 0), 0);
  let best = null, bs = Infinity;
  for (let j = 1; j < S.H - 1; j++) for (let i = 1; i < S.W - 1; i++) {
    const t = j * S.W + i, o = S.owner[t];
    if (o === p || S.terrain[t] !== T_GROUND || S.bAt[t]) continue;
    let near = Infinity;
    for (const b of targets) { const d = dist2(b.x, b.y, i, j); if (d < near) near = d; }
    if (near > 49 || landingBlocked(p, ferry, i, j)) continue;
    const sc = Math.sqrt(near) + guard(i, j) * 2;
    if (sc < bs) { bs = sc; best = { i, j }; }
  }
  if (!best) { P.lastLanding = S.time - 100; return; }
  // Not onto a beach under guns the boatload can't beat (two more than what covers it: aiGuards): look again later.
  const near = targets.reduce((a, b) => (!a || dist2(b.x, b.y, best.i, best.j) < dist2(a.x, a.y, best.i, best.j) ? b : a), null);
  if (!lead && near && Math.min(FERRY_SEATS, avail) < 2 + Math.ceil(aiFire(aiGuards(near.owner, best.i, best.j, 2, null), 0) - 1e-9)) { P.lastLanding = S.time - 100; P.landHeld = S.time; return; } // (see aiBeach)
  if (!orderLanding(p, ferry, best.i, best.j, Math.min(FERRY_SEATS, avail), lead)) P.lastLanding = S.time;
  else P.lastLanding = S.time - 100;
}

/*
 * The naval war for a rival (the owner's, Nov 28 2026: Destroyers and Coastal Batteries, sim.js "Warships"), on a naval
 * map where there is a war at sea to fight: its Ports share water with an enemy's Ports or ships (aiNavyStake). With
 * none, nothing: no Destroyer, no Battery, so a map with little water costs it nothing. Fair: the same orders and costs
 * as a player's (orderAtYard, placeSite, orderNavy).
 * - Destroyers (from AI_NAVY.from s, with a fair army): one to escort its shipping (a Ferry out on a landing first, then
 *   its Container Ships and Ferries under way), one to hunt the enemy's, one more for each enemy Destroyer on its water,
 *   up to AI_NAVY.most for its level; ordered one at a time at its shipyard.
 * - Each Destroyer: an escort for a ship of ours under way that has none (the nearest free one goes); else a hunt for
 *   the nearest enemy ship afloat on its water that isn't under a Coastal Battery's guns and not met by more enemy
 *   Destroyers than it brings; else (Commander and up, two or more free) shelling an enemy Port no Battery or Pulse
 *   Turret covers; else on guard off its own most exposed Port. A badly hurt, dry or empty one goes to mend by itself.
 * - Coastal Batteries: by a Port of its own once an enemy warship or Ferry has come near its Ports (P.navSeen), one a
 *   Port (two by its island Ports on Commander and up once the enemy has Destroyers), up to AI_NAVY.batteries.
 */
const AI_NAVY = {
  from: 540, most: { easy: 1, medium: 1, normal: 2, hard: 3, warlord: 3, sovereign: 3 }, batteries: { easy: 1, medium: 1, normal: 2, hard: 3, warlord: 4, sovereign: 4 },
  seen: 13, seenFor: 600, guard: 4, hunt: 45, portHit: 11, battR: 6,
  // The shipyard (aiNavyYard): the Foundry rests at most `rest` s a Destroyer for its parts, only with the army at most
  // `behind` short of its rival's; other ship orders wait for it `hold` s at most. At sea: a ship under `hurt` of its hit points with enemy guns near goes home before it
  // sinks; an enemy Destroyer within `defend` tiles of its Port is met there; enemy aircraft within `air` tiles of its
  // Ports or ships draw a free one over for its laser; a Coastal Battery is shelled only by `batt` ships together (or
  // `battLand` with a landing of its own ashore within `landR` tiles of it).
  rest: 240, hold: 360, behind: 2, hurt: 0.5, defend: 12, air: 12, batt: 3, battLand: 2, landR: 9,
};
/** What rival p has at stake at sea: the bodies of water its Ports open onto, and what of the enemy's is on them. Null with nothing there. */
function aiNavyStake(p, ports) {
  const comps = new Set();
  for (const b of ports) for (const c of portComps(b)) comps.add(c);
  if (!comps.size) return null;
  const comp = seaNet().comp, on = (u) => (u.inside ? (() => { const b = getE(u.inside); return !!b && portComps(b).some((c) => comps.has(c)); })() : comps.has(comp[tIdx(Math.floor(u.x), Math.floor(u.y))]));
  const out = { comps, ships: 0, wars: 0, ports: 0, mine: 0, foes: [] };
  for (const u of S.bots) {
    if (u.dead || !BOTS[u.type].sea) continue;
    if (u.owner === p) { if (!BOTS[u.type].destroyer) out.mine++; continue; }
    if (!foes(u.owner, p) || u.owner < 0 || !on(u)) continue;
    if (BOTS[u.type].destroyer) out.wars++; else out.ships++;
    if (!u.inside) out.foes.push(u);
  }
  for (const b of S.buildings) if (!b.dead && b.built && b.owner >= 0 && foes(b.owner, p) && BDEFS[b.type].port && portComps(b).some((c) => comps.has(c))) out.ports++;
  return out.ports || out.ships || out.wars ? out : null;
}
function aiNavy(p, me, lvl, lander, canBuild, army) {
  const P = S.players[p];
  if (!warOn() || S.time < AI_NAVY.from) return;
  const ports = me.filter((b) => b.built && BDEFS[b.type].port);
  if (!ports.length) return;
  const stake = aiNavyStake(p, ports);
  if (!stake) return;
  const ds = S.bots.filter((u) => !u.dead && u.owner === p && isWarship(u));
  // Enemy ships near our Ports: remembered (P.navSeen), for the Batteries.
  for (const u of stake.foes) if (BOTS[u.type].destroyer || BOTS[u.type].ferry) for (const b of ports) if (dist2(u.x, u.y, b.x, b.y) <= AI_NAVY.seen * AI_NAVY.seen) { P.navSeen = S.time; break; }
  // 1) Destroyers on order at the shipyard (the home Port nearest the Command Base).
  const yard = ports.slice().sort((a, b) => dist2(a.x, a.y, lander.x, lander.y) - dist2(b.x, b.y, lander.x, lander.y))[0];
  const most = AI_NAVY.most[S.difficulty] ?? 2, want = Math.min(most, (stake.mine ? 1 : 0) + (stake.ships || stake.ports ? 1 : 0) + stake.wars);
  const onOrder = S.buildings.reduce((n, b) => n + (!b.dead && b.owner === p && b.yard ? b.yard.destroyer || 0 : 0), 0);
  if (yard && !botBanned(p, 'destroyer') && ds.length + onOrder < want && !onOrder && army >= lvl.threshold + 2 && S.time - (P.seaKit ?? -999) >= 5) orderAtYard(yard, 'destroyer', 1);
  aiNavyYard(p, yard, ds, stake, army);
  // 2) Coastal Batteries by our Ports, once an enemy warship or Ferry has come near them.
  if (canBuild && P.navSeen !== undefined && S.time - P.navSeen < AI_NAVY.seenFor && !me.some((b) => b.type === 'coastal' && !b.built)) {
    const have = me.filter((b) => b.type === 'coastal'), cap = AI_NAVY.batteries[S.difficulty] ?? 2;
    if (have.length < cap && aiAffordable(p, 'coastal')) {
      const two = stake.wars > 0 && DIFF_ORDER.indexOf(S.difficulty) >= DIFF_ORDER.indexOf('hard');
      const need = ports.filter((b) => have.filter((c) => dist2(c.x, c.y, b.x, b.y) <= 64).length < (two && seasOn() && seaIsleTile(tIdx(b.x, b.y)) ? 2 : 1))
        .sort((a, b) => dist2(b.x, b.y, lander.x, lander.y) - dist2(a.x, a.y, lander.x, lander.y)); // (the furthest out first)
      for (const b of need) { const s = aiCoastSpot(p, b); if (s) { placeSite(p, 'coastal', s.i, s.j); break; } }
    }
  }
  if (!ds.length) return;
  // 3) Each Destroyer's job.
  const batt = S.buildings.filter((b) => !b.dead && b.built && b.owner >= 0 && foes(b.owner, p) && b.type === 'coastal');
  const covered = (x, y, r) => batt.some((b) => dist2(b.x + 0.5, b.y + 0.5, x, y) <= r * r);
  const foeDs = stake.foes.filter((v) => BOTS[v.type].destroyer);
  // Badly hurt with enemy guns near (an enemy Destroyer, a Battery in reach): home before it sinks, not at its last third
  // as the ship turns by itself (navalLow).
  for (const u of ds) {
    if (u.inside || (u.task && u.task.type === 'nhome') || u.hp >= u.maxHp * AI_NAVY.hurt) continue;
    if (foeDs.some((v) => dist2(v.x, v.y, u.x, u.y) <= (DESTROYER.gun.range + 3) ** 2) || covered(u.x, u.y, BDEFS.coastal.range + 1)) orderNavy(p, [u.id], 'home');
  }
  const free = ds.filter((u) => !(u.task && u.task.type === 'nhome') && !navalLow(u));
  const busy = new Set();
  // (an escort whose ship is tied up at home, not on a landing, is free again)
  for (const u of free) {
    const t = u.task, c = t && t.type === 'escort' ? getE(t.target) : null;
    if (c && (c.inside && !c.landing) && !c.path) { u.task = null; continue; }
    if (c) busy.add(c.id);
  }
  const charges = S.bots.filter((v) => !v.dead && v.owner === p && BOTS[v.type].sea && !isWarship(v) && !busy.has(v.id) && (v.landing ? v.landing.phase === 'sail' || !!v.path : !!v.path))
    .sort((a, b) => (b.landing ? 1 : 0) - (a.landing ? 1 : 0) || a.id - b.id);
  const idle = () => free.filter((u) => !u.task || u.task.type === 'nhold' || u.task.type === 'nmove' || (u.task.type === 'nattack' && S.time - (u.navAt ?? -99) > 30));
  for (const c of charges) {
    const cand = idle();
    if (!cand.length) break;
    const d = cand.reduce((a, b) => (dist2(b.x, b.y, c.x, c.y) < dist2(a.x, a.y, c.x, c.y) ? b : a));
    orderNavy(p, [d.id], 'escort', c.id);
  }
  // An enemy Destroyer off one of our Ports: met there by all that are free, if they are as many (or a Battery of ours
  // covers the Port).
  const ours = me.filter((b) => b.built && b.type === 'coastal');
  for (const b of ports) {
    const raider = foeDs.filter((v) => dist2(v.x, v.y, b.x + 0.5, b.y + 0.5) <= AI_NAVY.defend * AI_NAVY.defend).sort((a, c) => dist2(a.x, a.y, b.x, b.y) - dist2(c.x, c.y, b.x, b.y))[0];
    if (!raider) continue;
    const mine = idle().filter((u) => shipComps(u).includes(seaNet().comp[tIdx(Math.floor(raider.x), Math.floor(raider.y))]));
    const theirs = foeDs.filter((v) => dist2(v.x, v.y, raider.x, raider.y) <= 100).length;
    if (mine.length && (mine.length >= theirs || ours.some((c) => dist2(c.x, c.y, b.x, b.y) <= 64))) { orderNavy(p, mine.map((u) => u.id), 'attack', raider.id); for (const u of mine) u.navAt = S.time; }
  }
  // (Territories with Supply lines: a blocked lane of its own cleared, an enemy's that matters blocked: supNavy)
  const kept = S.terr && S.terr.sup ? supNavy(p, idle(), foeDs, covered) : new Set();
  // Hunting: the nearest enemy ship afloat that no Battery covers, if we bring at least as many as meet us there.
  for (const u of idle()) {
    if (kept.has(u.id)) continue;
    if (u.task && u.task.type === 'nattack' && navalValid(u, u.task)) continue;
    const pick = stake.foes.filter((v) => !v.dead && !v.inside && dist2(v.x, v.y, u.x, u.y) <= AI_NAVY.hunt * AI_NAVY.hunt && shipComps(u).includes(seaNet().comp[tIdx(Math.floor(v.x), Math.floor(v.y))]) && !covered(v.x, v.y, BDEFS.coastal.range + 1))
      .sort((a, b) => dist2(a.x, a.y, u.x, u.y) - dist2(b.x, b.y, u.x, u.y))[0];
    if (pick) {
      const theirs = stake.foes.filter((v) => BOTS[v.type].destroyer && dist2(v.x, v.y, pick.x, pick.y) <= 100).length;
      const mine = idle().filter((w) => (dist2(w.x, w.y, pick.x, pick.y) <= 400 || w === u) && !kept.has(w.id));
      if (mine.length >= theirs) { orderNavy(p, mine.map((w) => w.id), 'attack', pick.id); for (const w of mine) w.navAt = S.time; continue; }
    }
  }
  // A Coastal Battery on its water: shelled only by AI_NAVY.batt ships together (a lone one is sunk by it: it outranges
  // the Destroyer), or AI_NAVY.battLand with warbots of ours landed within AI_NAVY.landR tiles of it.
  let left = idle().filter((u) => !kept.has(u.id) && !(u.task && u.task.type === 'nattack') && u.hp >= u.maxHp * 0.8 && dMag(u) >= DESTROYER.mag / 2);
  if (left.length >= AI_NAVY.battLand && batt.length) {
    const comps = shipComps(left[0]);
    const landed = (b) => S.rallies.some((r) => r.owner === p && r.landing && dist2(r.x, r.y, b.x + 0.5, b.y + 0.5) <= AI_NAVY.landR * AI_NAVY.landR && rallyMembers(r.id).length >= 2);
    const tgt = batt.filter((b) => portComps(b).some((c) => comps.includes(c)) && (left.length >= AI_NAVY.batt || landed(b)) && batt.filter((c) => c !== b && dist2(c.x, c.y, b.x, b.y) <= 100).length === 0)
      .sort((a, b) => dist2(a.x, a.y, left[0].x, left[0].y) - dist2(b.x, b.y, left[0].x, left[0].y))[0];
    if (tgt) { orderNavy(p, left.map((u) => u.id), 'attack', tgt.id); for (const u of left) u.navAt = S.time; return; }
  }
  left = idle().filter((u) => !kept.has(u.id) && !(u.task && u.task.type === 'nattack'));
  // Commander and up, two or more free: shell an enemy Port no Battery or Pulse Turret covers.
  if (left.length >= 2 && DIFF_ORDER.indexOf(S.difficulty) >= DIFF_ORDER.indexOf('hard')) {
    const guns = S.buildings.filter((b) => !b.dead && b.built && b.owner >= 0 && foes(b.owner, p) && !fogHid(b) && (b.type === 'turret' || BDEFS[b.type].keep)), face = aiFaces(p);
    const tgt = S.buildings.filter((b) => !b.dead && b.built && b.owner >= 0 && foes(b.owner, p) && !fogHid(b) && (face < 0 || b.owner === face) && BDEFS[b.type].port && portComps(b).some((c) => shipComps(left[0]).includes(c)) && !covered(b.x + 0.5, b.y + 0.5, AI_NAVY.portHit + 1) && !guns.some((g) => dist2(g.x, g.y, b.x, b.y) <= 64))
      .sort((a, b) => dist2(a.x, a.y, left[0].x, left[0].y) - dist2(b.x, b.y, left[0].x, left[0].y))[0];
    if (tgt) { orderNavy(p, left.map((u) => u.id), 'attack', tgt.id); for (const u of left) u.navAt = S.time; return; }
  }
  // On guard: off our most exposed Port (the one furthest from home), not tied up; or, with enemy aircraft over one of
  // our Ports, off that one, for the laser.
  const air = S.bots.filter((v) => !v.dead && foes(v.owner, p) && v.owner >= 0 && BOTS[v.type].air && v.flight);
  const bombed = air.length ? ports.find((b) => air.some((v) => dist2(v.x, v.y, b.x + 0.5, b.y + 0.5) <= AI_NAVY.air * AI_NAVY.air)) : null;
  const post = bombed || ports.slice().sort((a, b) => dist2(b.x, b.y, lander.x, lander.y) - dist2(a.x, a.y, lander.x, lander.y))[0];
  for (const u of left) {
    if (u.task && u.task.type === 'nattack') continue;
    if (u.task && (u.task.type === 'nhold' || u.task.type === 'nmove') && dist2(u.task.i, u.task.j, post.x, post.y) <= AI_NAVY.guard * AI_NAVY.guard * 2) continue;
    const s = navalSpot(u, post.x + 0.5, post.y + 0.5, AI_NAVY.guard, 1.5);
    if (s >= 0) orderNavy(p, [u.id], 'move', 0, s % S.W, (s / S.W) | 0);
  }
}
/**
 * The shipyard with a Destroyer on order (aiNavy). Ordered one at a time, it used to wait behind every Ferry and Container
 * Ship ordered after it (the yard builds them first: BDEFS.port.yard) and on Alloy and Chips its Bot Foundry ate as they
 * came: on Long Haul: Seas seed 11 one ordered at minute 9 was never launched. Now its first
 * Destroyer (and another while enemy Destroyers outnumber its own) comes first: once it has a Ferry afloat, the yard's
 * other ship orders are held (P.navHeld) and put back once it's launched (or after AI_NAVY.hold s, so a long wait for
 * parts doesn't keep its Ferries and shipping from the islands), the yard is set to High priority (its parts and Fuel come first), and,
 * with the army no more than AI_NAVY.behind short of its rival's and nothing at its gates, the Bot Foundry rests while
 * the yard waits for Alloy or Chips, AI_NAVY.rest s at most a Destroyer (P.navRest: aiThink). The same orders a player
 * gives (a yard's orders, a building's priority, the Foundry's mode).
 */
function aiNavyYard(p, yard, ds, stake, army) {
  const P = S.players[p];
  const on = !!(yard && yard.yard && yard.yard.destroyer > 0);
  const ferries = S.bots.some((u) => !u.dead && u.owner === p && BOTS[u.type].ferry);
  const first = on && (!ds.length || stake.wars > ds.length);
  // (held orders back as they were: no more than that on order, whatever was ordered again meanwhile)
  const release = () => { const b = getE(P.navHeld.yard); if (b && !b.dead && b.owner === p) for (const k in P.navHeld.n) { const n = P.navHeld.n[k] - ((b.yard && b.yard[k]) || 0); if (n > 0) orderAtYard(b, k, n); } P.navHeld = null; };
  if (!first) {
    if (P.navHeld) release();
    if (P.navPrio) { const b = getE(P.navPrio); if (b && !b.dead && b.prio === 'high') delete b.prio; P.navPrio = 0; }
    P.navRestFor = null;
    return;
  }
  const made = (P.madeBots && P.madeBots.destroyer) || 0;
  if (!P.navRestFor || P.navRestFor.n !== made) P.navRestFor = { n: made, t: 0, since: S.time };
  // (its first Ferry is never held back: with none afloat it comes first, as before; nor any for more than AI_NAVY.hold s)
  if (P.navHeld && S.time - P.navRestFor.since > AI_NAVY.hold) release();
  else if (ferries && S.time - P.navRestFor.since <= AI_NAVY.hold) {
    if (!P.navHeld || P.navHeld.yard !== yard.id) P.navHeld = { yard: yard.id, n: {} };
    for (const k of BDEFS[yard.type].yard) if (k !== 'destroyer' && yard.yard[k] > 0) { P.navHeld.n[k] = Math.max(P.navHeld.n[k] || 0, yard.yard[k]); orderAtYard(yard, k, 0); }
  }
  if (!yard.prio) { yard.prio = 'high'; P.navPrio = yard.id; }
  if (nextYardKind(yard) !== 'destroyer') return;
  // (the Foundry's rest, for the parts: not for Fuel, which it doesn't take)
  const free = (g) => (yard.stock[g] || 0) - (yard.res[g] || 0) + (yard.inc[g] || 0), rd = BOTS.destroyer.round;
  const short = free('alloy') < rd.alloy || free('chip') < rd.chip;
  if (short && P.navRestFor.t < AI_NAVY.rest && army >= aiArmyOf(rivalOf(p)) - AI_NAVY.behind && !(P.homeCall > S.time)) {
    P.navRest = S.time; P.navRestFor.t += S.time - (P.navRestFor.at ?? S.time);
  }
  P.navRestFor.at = S.time;
}
/**
 * Are rival p's Destroyers short of shells with no Ammo at any of its Ports? Then its Ammo Plant works on whatever it is
 * saving for (aiThink): with a little Ammo held in its Keeps and Command Base, the rests for a founding kit, an upgrade or
 * a missile site kept it paused, its Outposts held the rest, and on Long Haul: Seas seed 21 both rivals' Ports stood
 * empty from the first Destroyer to the end, the ships going out with empty magazines. Never on a map with no Destroyers.
 */
function aiNavyDry(p, me) {
  if (!warOn() || !navalMap()) return false;
  if (!S.bots.some((u) => !u.dead && u.owner === p && isWarship(u) && dMag(u) < DESTROYER.mag / 2)) return false;
  return !me.some((b) => b.built && BDEFS[b.type].port && (b.stock.ammo || 0) - (b.res.ammo || 0) + (b.inc.ammo || 0) >= 1);
}
/** A shore tile of rival p's by its Port f for a Coastal Battery: on its land, within AI_NAVY.battR, facing the most open water. */
function aiCoastSpot(p, f) {
  const R = AI_NAVY.battR, wz = walkZones(), z = wz[tIdx(f.x, f.y)];
  let best = null, bs = -Infinity;
  for (let j = f.y - R; j <= f.y + R; j++) for (let i = f.x - R; i <= f.x + R; i++) {
    if (!inMap(i, j)) continue;
    const t = tIdx(i, j);
    if (S.owner[t] !== p || wz[t] !== z || dist2(i, j, f.x, f.y) < 2 || !portDocks(i, j).length || wouldBlock(t) || !canPlace(p, 'coastal', i, j, true).ok) continue;
    let w = 0;
    for (let dj = -6; dj <= 6; dj += 2) for (let di = -6; di <= 6; di += 2) if (inMap(i + di, j + dj) && S.terrain[tIdx(i + di, j + dj)] === T_WATER) w++;
    const s = w - dist(i, j, f.x, f.y) * 0.5 + hash2(i, j, S.seed + p) * 0.1;
    if (s > bs) { bs = s; best = { i, j }; }
  }
  return best;
}
/**
 * What counts as across the water for a rival's landings. Ithaca I: whatever it can't walk to on its own feet. Its sea is narrow enough in a place or
 * two for a Viaduct, and one of those (anybody's) or a ferry line joins S.zone over the whole planet: the strong side then saw nothing to land at, its
 * Ferries tied up, and sent its bands round over the one crossing a few at a time. Elsewhere S.zone, as ever.
 */
function seaZones() { return S.region ? walkZones() : S.zone; }
/** Player p's home ground in those areas (Z: seaZones). */
function seaHome(p, Z) { const L = S.region && getE(S.players[p].lander); return L && L.owner === p ? Z[tIdx(L.x, L.y)] : homeZone(p); }

/**
 * A band on the beach (P.beach), a Medium, Normal or Hard rival's, against a rival across the water (one it can't walk
 * to: Islands, Four Isles): its single landings of six (aiNaval) go on as before until it has a decisive lead over that
 * rival (half as many warbots again and four more, as for a storm: aiMarch) or one is held back by the guns over the
 * beach (P.landHeld, in the last minute). Then a band gathers on the enemy shore before it attacks. With the lead it goes
 * for the rival's Command Base, if it has the warbots to take it (aiTakeNeed, and AI_BEACH.more to spare); otherwise, and
 * after a landing held back, for the enemy fort across the water it takes the fewest warbots to take (one nearer the
 * Command Base counts a little cheaper). The beach: a shore tile its Ferries can reach within AI_BEACH.reach tiles of
 * the target, out of the enemy's guns' reach (by two tiles), as clear as can be of garrisons that would come out at it,
 * off the enemy's land where it can be (a warbot standing about there runs its battery down: BATTERY.warbotWait).
 * Every Ferry that ties up with warbots to spare brings a load (a second Ferry is ordered for it), until the band is as
 * strong as that; then it goes in, its flag beside the target and the gun covering it first (as a storm does: aiStorm).
 * It goes with what it has once it has waited AI_BEACH.wait s with `part` of what it needs, or its batteries are down to
 * AI_BEACH.bat; with too few after AI_BEACH.give s, it's called off (they go for what is nearest, as a single landing's
 * do), and so it is when it loses two in five of what it sent there before it goes (that place is then left alone for
 * five minutes: aiBeaten). Returns whether a band is gathering or on its way in (single landings wait meanwhile). (Six
 * at a time, each load marching on as it landed, the leading rival on Islands lost load after load to a healthy base,
 * or never landed at all by a Command Base its guns covered, and the war ran out the clock with 35 warbots to the
 * loser's few.)
 */
const AI_BEACH = { reach: 16, more: 2, wait: 240, part: 0.7, give: 420, bat: 40 };
function aiBeach(p, lvl, army, ferries, yard) {
  const P = S.players[p], B = P.beach, Z = seaZones();
  const docked = (f) => !f.landing && f.inside && !f.path && getE(f.inside) && BDEFS[getE(f.inside).type].port;
  if (B) {
    const T = getE(B.tgt);
    let r = B.rid ? rallyById(B.rid) : null;
    if (!r && !B.go) {
      r = S.rallies.find((q) => q.owner === p && q.landing && Math.abs(q.x - B.i - 0.5) < 1.5 && Math.abs(q.y - B.j - 0.5) < 1.5) || null;
      if (r) B.rid = r.id;
    }
    const band = r ? rallyMembers(r.id).filter((u) => botArmed(u)) : [];
    const lost = !T || T.dead || !foes(T.owner, p) || S.players[T.owner].out;
    if (B.go) {
      // Gone in: over once the target is taken or the band is spent (what's left goes on as a single landing's do).
      if (lost || !r || band.length * 5 < B.go * 2) { P.beach = null; P.lastLanding = S.time; return true; }
      const g = getE(r.first);
      if (!g || g.dead || !foes(g.owner, p)) r.first = aiFirstGun(T.owner, Math.floor(r.x), Math.floor(r.y));
      return true;
    }
    if (lost) { P.beach = null; P.lastLanding = S.time - 60; return true; }
    // A second Ferry to bring the band twice as fast.
    if (ferries.length === 1 && yard && !(yard.yard && yard.yard.ferry > 0) && !botBanned(p, 'ferry')) orderAtYard(yard, 'ferry', 1);
    let coming = 0;
    for (const f of ferries) if (f.landing && !f.landing.found && f.landing.x === B.i && f.landing.y === B.j) coming += f.landing.n || 0;
    const have = band.length, waited = S.time - B.since;
    B.need = Math.max(lvl.threshold, aiTakeNeed(T, lvl, band.filter((u) => BOTS[u.type].shield).length) + AI_BEACH.more);
    const low = have && band.reduce((n, u) => n + (u.bat ?? 100), 0) < AI_BEACH.bat * have;
    if (r && have && (have >= B.need || ((waited > AI_BEACH.wait || low) && have >= B.need * AI_BEACH.part))) {
      const z = Z[tIdx(B.i, B.j)];
      for (const [di, dj] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
        const i = T.x + di, j = T.y + dj;
        if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && Z[tIdx(i, j)] === z) { r.x = i + 0.5; r.y = j + 0.5; break; }
      }
      r.first = aiFirstGun(T.owner, Math.floor(r.x), Math.floor(r.y));
      B.go = have;
      (P.fights = P.fights || []).push({ x: T.x, y: T.y, n: have, t: S.time, ids: band.map((u) => u.id) });
      P.siegeAt = { x: T.x, y: T.y, until: S.time + 120 };
      return true;
    }
    if (waited > AI_BEACH.give) { P.beach = null; P.lastLanding = S.time; return true; }
    // Losing the band on the beach as fast as it lands (a sortie, guns it didn't see coming): it goes now if it has
    // `part` of what it needs, or else it's called off and the place left alone a while (aiBeaten).
    if (B.sent - have - coming >= Math.max(4, B.sent * 0.4)) {
      if (r && have >= B.need * AI_BEACH.part) B.need = have;
      else { (P.beaten = P.beaten || []).push({ x: T.x, y: T.y, n: B.sent, until: S.time + 300 }); P.beach = null; P.lastLanding = S.time; return true; }
      return true;
    }
    // More loads: each Ferry tied up with warbots to spare brings one.
    for (const f of ferries) {
      const want = B.need + AI_BEACH.more - have - coming;
      if (want <= 0) break;
      if (!docked(f)) continue;
      const port = getE(f.inside), avail = rallyAvailable(p, port.x, port.y, B.all ? 'all' : true);
      if (avail < Math.min(3, want)) continue;
      const n = Math.min(FERRY_SEATS, avail, want);
      if (orderLanding(p, f, B.i, B.j, n, B.all)) { if (!coming && !have) { P.beach = null; P.lastLanding = S.time - 60; } return true; } // (the beach can't be had now)
      coming += f.landing ? f.landing.n : 0;
      B.sent = (B.sent || 0) + (f.landing ? f.landing.n : 0);
    }
    return true;
  }
  // No band gathering: start one, with a decisive lead over a rival across the water or a single landing just held back
  // by guns, a Ferry tied up, warbots to spare and the army for it.
  const f0 = ferries.find(docked), hz = seaHome(p, Z), held = S.time - (P.landHeld ?? -999) < 60;
  if (!f0 || S.time < lvl.grace || S.time - (P.lastLanding || -999) < 60 || army < lvl.threshold + 2) return false;
  const face = aiFaces(p);
  let storm = -1, sa = Infinity;
  for (let o = 0; o < S.players.length; o++) {
    const eL = getE(S.players[o].lander);
    if (o === p || !foes(o, p) || S.players[o].out || S.players[o].absent || !eL || eL.dead || eL.owner !== o || Z[tIdx(eL.x, eL.y)] === hz || (face >= 0 && o !== face)) continue;
    const n = aiArmyOf(o);
    if (army >= n * 1.5 + 4 && n < sa) { sa = n; storm = o; }
  }
  if (storm < 0 && !held) return false;
  const lead = aiSeaLead(p, army), port = getE(f0.inside), avail = rallyAvailable(p, port.x, port.y, lead ? 'all' : true);
  if (avail < Math.min(4, lvl.threshold)) return false;
  const cands = [];
  for (const b of S.buildings) {
    if (b.dead || !b.built || b.owner < 0 || !foes(b.owner, p) || !landFort(BDEFS[b.type]) || BDEFS[b.type].wild) continue;
    if (S.players[b.owner].out || Z[tIdx(b.x, b.y)] === hz || (face >= 0 && b.owner !== face) || (S.ug && ugRow(b.y))) continue; // (nor one in a cave: no beach there)
    const need = Math.max(lvl.threshold, aiTakeNeed(b, lvl, 0) + AI_BEACH.more);
    if (need > avail + FERRY_SEATS || aiBeaten(P, b, need)) continue;
    const eL = getE(S.players[b.owner].lander);
    // (With the lead, the Command Base it can take before anything else.)
    cands.push({ b, need, s: (storm >= 0 && b.id === S.players[storm].lander ? -100 : 0) + need + (eL ? dist(b.x, b.y, eL.x, eL.y) * 0.15 : 0) });
  }
  if (!cands.length) return false;
  cands.sort((a, c) => a.s - c.s || a.b.id - c.b.id);
  dangerMap(p);
  const guns = DANGER.guns[p] || [];
  for (const c of cands.slice(0, 4)) {
    const T = c.b, z = Z[tIdx(T.x, T.y)], R = AI_BEACH.reach;
    const forts = S.buildings.filter((e) => !e.dead && e.built && e.owner >= 0 && foes(e.owner, p) && BDEFS[e.type].mil && !BDEFS[e.type].bunker && e.garrison && e.garrison.length && dist2(e.x, e.y, T.x, T.y) <= (R + 8) * (R + 8));
    let best = null, bs = Infinity;
    for (let j = Math.max(1, T.y - R); j <= Math.min(S.H - 2, T.y + R); j++) for (let i = Math.max(1, T.x - R); i <= Math.min(S.W - 2, T.x + R); i++) {
      const t = tIdx(i, j), d = dist(i, j, T.x, T.y);
      if (d > R || Z[t] !== z || S.terrain[t] !== T_GROUND || S.bAt[t] || !walkable(t)) continue;
      let cover = 0;
      for (const g of guns) if (dist2(g.b.x + 0.5, g.b.y + 0.5, i + 0.5, j + 0.5) <= (g.r + 2) * (g.r + 2)) cover++;
      if (cover && !lead) continue; // (never under the guns: a band gathering there was shot down load by load)
      cover *= 3; // (far ahead (aiSeaLead): the beach least under the guns, if none is clear)
      for (const e of forts) if (dist2(e.x, e.y, i, j) <= (SORTIE_REACH + 2) * (SORTIE_REACH + 2)) cover++;
      const sc = cover * 10 + (S.owner[t] >= 0 && S.owner[t] !== p ? 3 : 0) + d * 0.4;
      if (sc >= bs || landingBlocked(p, f0, i, j)) continue;
      bs = sc; best = { i, j };
    }
    if (!best) continue;
    P.beach = { i: best.i, j: best.j, tgt: T.id, need: c.need, since: S.time, go: 0, rid: 0, sent: 0, all: lead };
    if (orderLanding(p, f0, best.i, best.j, Math.min(FERRY_SEATS, avail, c.need + AI_BEACH.more), lead)) { P.beach = null; P.lastLanding = S.time - 60; return false; }
    P.beach.sent = f0.landing ? f0.landing.n : 0;
    return true;
  }
  return false;
}

/**
 * Long Haul: Seas (seasOn): its home land is thin and the riches are on the two islands across the deep sea, so a rival
 * crosses for them by Port. Once its first Port stands (aiNaval) it orders a Ferry there at once (not waiting for an
 * army, as a landing's does), and the Ferry founds a Port on an island shore (orderFoundPort: the kit and up to four
 * Workers): the free shore spot with the most Ore and Crystal round it (Crystal counting more, AI_SEAS.cr), nearer its
 * home Port the better, not under enemy guns, by no rival's land and clear of its warbots. A ferry line joins the island
 * Port to a home Port of its own that has none (a Port has one line: for a second island Port a second Port goes up at
 * home), so Workers and warbots go across as part of their routes, and the island Port keeps supply orders (`keep`) that
 * the Container Ship (aiNaval) fills; what its Mines dig goes home by ship. A second island Port, on the other island,
 * from AI_SEAS.second s (both are contested). It keeps a Ferry for each line and one more for landings, up to
 * AI_SEAS.ferries. A Port it founded that is lost is founded again after AI_SEAS.gap s.
 */
const AI_SEAS = { strand: 60, lead: 3, leadMin: 9, guard: 3, guardR: 6, workR: 6, isleGap: 30, ship: 40, crew: 4, far: 6, land: 900, kitWait: 300, second: 900, gap: 60, reach: 7, cr: 1.5, foe: 7, ferries: 3, keep: { cement: 16, fiber: 8, alloy: 6, ammo: 6 } };
/** The island Port of `ports` (aiSeaPorts) on the same ground as building b, the nearest, or null. */
function aiSeaPortFor(b, ports) {
  const wz = walkZones(), z = wz[tIdx(b.x, b.y)];
  let best = null, bd = Infinity;
  for (const q of ports) { const d = dist2(q.x, q.y, b.x, b.y); if (wz[tIdx(q.x, q.y)] === z && d < bd) { bd = d; best = q; } }
  return best;
}
/** Is building b joined by road to island Port `port`? */
function aiSeaLinked(b, port) { const pn = buildingNets(port); return buildingNets(b).some((c) => pn.indexOf(c) >= 0); }
/** The road (as roadRouteTo gives it) from building b to island Port `port`: Long Haul: Seas, where no road from home reaches. */
function aiSeaRoute(p, b, port) {
  if (aiSeaLinked(b, port)) { const r = []; r.cost = 0; r.pending = 0; r.planned = []; return r; }
  const net = roadNet(p), pn = buildingNets(port), next = new Uint8Array(S.W * S.H), st = tIdx(port.x, port.y);
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inMap(port.x + di, port.y + dj)) { const u = tIdx(port.x + di, port.y + dj); if (canStep(st, u)) next[u] = 1; }
  const res = roadSearch(p, roadSides(p, b.x, b.y), (t) => (net.comp[t] >= 0 && pn.indexOf(net.comp[t]) >= 0) || next[t]);
  if (res.end < 0) return null;
  const out = [];
  out.cost = 0; out.pending = 0; out.goods = {}; out.cross = 0; out.planned = [];
  for (let k = res.end; k >= 0; k = res.prev[k]) {
    if (planBy(k, p)) { out.pending++; out.planned.push(k); }
    else if (!roadLike(k)) {
      out.push(k); out.cost += roadTileMul(k, p);
      const c = roadTileCost(k);
      for (const g in c) out.goods[g] = (out.goods[g] || 0) + c[g];
      if (crossTile(k)) out.cross++;
    }
  }
  return out;
}
/** The Outpost or Bunker (built or a site) guarding island Port f (within AI_SEAS.guardR, on its ground), or null. */
function aiSeaGuard(p, f, wz) {
  const z = wz[tIdx(f.x, f.y)], R2 = AI_SEAS.guardR * AI_SEAS.guardR;
  return S.buildings.find((b) => !b.dead && b.owner === p && (b.type === 'outpost' || b.type === 'bunker') && dist2(b.x, b.y, f.x, f.y) <= R2 && wz[tIdx(b.x, b.y)] === z) || null;
}
/** Is island Port f guarded by a finished Outpost or Bunker of p's (aiSeaIsle)? Nothing else goes up round it till then. */
function aiSeaGuarded(p, f) { const g = aiSeaGuard(p, f, walkZones()); return !!(g && g.built); }
/** The free spot nearest island Port f, on its ground within `R` tiles, where p can put a `type` (out of enemy guns), or null. */
function aiSeaSpotNear(p, f, type, wz, R) {
  const z = wz[tIdx(f.x, f.y)];
  let best = null, bd = Infinity;
  for (let j = f.y - R; j <= f.y + R; j++) for (let i = f.x - R; i <= f.x + R; i++) {
    if (!inMap(i, j)) continue;
    const t = tIdx(i, j), d = dist2(i, j, f.x, f.y) + hash2(i, j, S.seed + p) * 0.5;
    if (d >= bd || d < 2 || wz[t] !== z || S.owner[t] !== p || gunCovers(p, t) || wouldBlock(t) || !canPlace(p, type, i, j, true).ok) continue;
    bd = d; best = { i, j };
  }
  return best;
}
/**
 * Rival p's island Port f (Long Haul: Seas; the owner's calls of Dec 4 2026): first a guard, an Outpost by the Port
 * (High priority) that keeps AI_SEAS.guard warbots, whatever the march wants (b.seaGuard); nothing else goes up on that
 * island till it stands (aiSearchSpot). Then its industry beside the Port, where the island's Ore and Crystal come in:
 * a Smelter, then a Chip Fab (one site at a time, every AI_SEAS.isleGap s), so Alloy and Chips are made out there and
 * the spare ones go home by ship instead of raw Ore and Crystal waiting for a single Container Ship.
 */
function aiSeaIsle(p, me, f, wz) {
  if (S.time - (f.seaT ?? -999) < AI_SEAS.isleGap) return;
  const g = aiSeaGuard(p, f, wz);
  if (g) { if (g.type === 'outpost') { g.seaGuard = 1; if (g.built) g.keepW = AI_SEAS.guard; } }
  if (!g) {
    if (!aiAffordable(p, 'outpost')) return;
    const T = aiSeaSpotNear(p, f, 'outpost', wz, AI_SEAS.guardR - 1);
    if (T && placeSite(p, 'outpost', T.i, T.j).ok) { const b = getE(S.bAt[tIdx(T.i, T.j)]); if (b) { b.prio = 'high'; b.seaGuard = 1; } f.seaT = S.time; }
    return;
  }
  if (!g.built) return;
  const z = wz[tIdx(f.x, f.y)], R2 = AI_SEAS.workR * AI_SEAS.workR;
  const here = (type) => me.some((b) => b.type === type && !b.dead && dist2(b.x, b.y, f.x, f.y) <= R2 && wz[tIdx(b.x, b.y)] === z);
  if (me.some((b) => !b.built && !b.dead && (b.type === 'smelter' || b.type === 'fab') && dist2(b.x, b.y, f.x, f.y) <= R2)) return;
  for (const type of ['smelter', 'fab']) {
    if (here(type)) continue;
    if (!aiAffordable(p, type)) return;
    const T = aiSeaSpotNear(p, f, type, wz, AI_SEAS.workR);
    if (T && placeSite(p, type, T.i, T.j).ok) f.seaT = S.time;
    return;
  }
}
/**
 * Is rival p far ahead in Long Haul: Seas (its `army` AI_SEAS.lead times its rival's warbots or more, and at least
 * AI_SEAS.leadMin)? Then its landings draw on every fort at home, its home guard too (orderLanding `all`), and go
 * ashore whatever guns cover the beach, at the least covered spot (aiNaval, aiBeach). (Seed 21 Commander: twelve to
 * eighteen warbots against three for fifty minutes, its landings waiting on two spare at the Port.)
 */
function aiSeaLead(p, army) {
  if (!seasOn() || army < AI_SEAS.leadMin) return false;
  let foe = 0;
  for (let o = 0; o < S.players.length; o++) if (o !== p && foes(o, p) && !S.players[o].out) foe = Math.max(foe, aiArmyOf(o));
  return army >= AI_SEAS.lead * foe;
}
/**
 * A landing band of rival p's (flag r) that has nothing left to fight where it stands, out on an island it has cleared
 * (Long Haul: Seas; aiNaval): it goes home by its ferry line, into the home garrisons nearest its shipyard Port, so its
 * next landings can take it. (Seed 21 Commander: eight of colony 2's twelve warbots stood under a landing flag on an
 * empty island from minute 31 to the cap, the landings at home had two to spare, and colony 1 held on with three.)
 * Without a way home (no ferry line from that island) they go into a fort of ours there, if one has room.
 */
function aiSeaStrand(p, r) {
  const hz = homeZone(p), L = getE(S.players[p].lander);
  const yard = S.buildings.filter((b) => !b.dead && b.built && b.owner === p && BDEFS[b.type].port && S.zone[tIdx(b.x, b.y)] === hz)
    .sort((a, c) => (L ? dist2(a.x, a.y, L.x, L.y) - dist2(c.x, c.y, L.x, L.y) : 0) || a.id - c.id)[0] || L;
  if (!yard) return;
  const forts = S.buildings.filter((b) => !b.dead && b.built && b.owner === p && BDEFS[b.type].mil && !BDEFS[b.type].bunker && !evacuated(b))
    .sort((a, c) => dist2(a.x, a.y, yard.x, yard.y) - dist2(c.x, c.y, yard.x, yard.y) || a.id - c.id);
  const room = (b) => BDEFS[b.type].garrison - b.garrison.length - b.garInc;
  const us = rallyMembers(r.id);
  S.rallies = S.rallies.filter((q) => q.id !== r.id);
  const z = S.zone[tIdx(Math.floor(r.x), Math.floor(r.y))];
  for (const u of us) {
    u.task = null; u.path = null; u.fight = 0;
    for (const home of [true, false]) {
      const b = forts.find((e) => room(e) > 0 && (home ? S.zone[tIdx(e.x, e.y)] === hz : S.zone[tIdx(e.x, e.y)] === z));
      if (!b) continue;
      u.task = { type: 'garrison', bld: b.id }; b.garInc++;
      if (goTo(u, b.x, b.y)) break;
      b.garInc--; u.task = null;
    }
  }
}
/**
 * Warbots of rival p's stranded out on an island (Long Haul: Seas): AI_SEA_FETCH.min or more, armed, on island ground
 * with no Port of p's on it and nothing of the enemy's left there (a landing's that took all there was, garrisoned in
 * a fort it took or standing about). A spare Ferry docked at home goes for them as a player's would (Ferry orders:
 * orderSail to the shore nearest them, orderBoardFerry, then orderSail home, where they get off for a garrison), so the
 * next landing can take them (P.seaFetch: the Ferry, the warbots, when it set out; given up after AI_SEA_FETCH.give s).
 * (Seed 21 Commander: eight of colony 2's twelve warbots sat in an Outpost on an empty island from minute 34 to the
 * cap while its landings had two to spare, and its founding kit never came for a Port out there.)
 */
const AI_SEA_FETCH = { min: 3, wait: 90, give: 420, gap: 60 };
function aiSeaFetch(p, yard, ferries) {
  const P = S.players[p], F = P.seaFetch;
  if (F) {
    const f = getE(F.f);
    const over = () => { if (f && !f.dead && f.owner === p && f.manual) { if (ferryAboard(f).length) orderSail(p, f, yard.x, yard.y); else ferryBack(f); } P.seaFetch = null; P.seaFetchT = S.time; };
    if (!f || f.dead || f.owner !== p || S.time - F.t > AI_SEA_FETCH.give) { over(); return; }
    if (F.home) { if (!f.manual || f.inside) P.seaFetch = null; return; } // (on its way home: the Port takes it back on its line)
    if (!f.manual || f.path) return; // (still sailing out)
    const aboard = ferryAboard(f).length, left = F.ids.map(getE).filter((u) => u && !u.dead && u.owner === p && !u.ferryWait && botArmed(u));
    if (!F.board) {
      const n = left.length ? orderBoardFerry(p, left.map((u) => u.id), f) : 0;
      if (typeof n !== 'number' || !n) { over(); return; }
      F.board = S.time;
      return;
    }
    if (aboard && (!left.length || ferrySeats(f) < 1 || S.time - F.board > AI_SEA_FETCH.wait)) {
      if (orderSail(p, f, yard.x, yard.y)) { over(); return; }
      F.home = 1;
    } else if (!aboard && S.time - F.board > AI_SEA_FETCH.wait * 2) over();
    return;
  }
  if (S.time - (P.seaFetchT ?? -999) < AI_SEA_FETCH.gap) return;
  // The stranded: by island ground (S.zone), loose or in a fort of ours there.
  const keep = new Set([P.march, P.beach && P.beach.rid].filter(Boolean)), by = new Map(), clear = new Map();
  for (const u of S.bots) {
    if (u.dead || u.owner !== p || !isArmy(u) || !botArmed(u) || u.ferryWait || u.grp) continue;
    if (u.task && !(u.task.type === 'hold' || u.task.type === 'garrison') && !u.inside) continue;
    if (u.task && u.task.type === 'hold' && keep.has(u.task.rally)) continue;
    const b = u.inside ? getE(u.inside) : null, x = b ? b.x : Math.floor(u.x), y = b ? b.y : Math.floor(u.y), t = tIdx(x, y), z = S.zone[t];
    if (b && !BDEFS[b.type].mil) continue;
    if (!seaIsleTile(t)) continue;
    if (!clear.has(z)) clear.set(z, !S.buildings.some((e) => !e.dead && S.zone[tIdx(e.x, e.y)] === z && ((e.owner === p && BDEFS[e.type].port) || (e.owner >= 0 && foes(e.owner, p) && !BDEFS[e.type].wild))));
    if (!clear.get(z)) continue;
    if (!by.has(z)) by.set(z, []);
    by.get(z).push(u);
  }
  let us = null;
  for (const [, list] of by) if (list.length >= AI_SEA_FETCH.min && (!us || list.length > us.length)) us = list;
  if (!us) return;
  const f = ferries.filter((u) => u.inside && !u.landing && !u.path && !u.manual && !ferryAboard(u).length).sort((a, c) => c.id - a.id)[0];
  if (!f) return;
  // The shore nearest them that the Ferry can sail to.
  const comps = shipComps(f), comp = seaNet().comp, z = S.zone[tIdx(Math.floor(us[0].x), Math.floor(us[0].y))];
  let cx = 0, cy = 0;
  for (const u of us) { cx += u.x; cy += u.y; }
  cx /= us.length; cy /= us.length;
  let best = null, bd = Infinity;
  for (let j = 1; j < S.H - 1; j++) for (let i = 1; i < S.W - 1; i++) {
    const t = tIdx(i, j), d = dist2(i + 0.5, j + 0.5, cx, cy);
    if (d >= bd || S.zone[t] !== z || S.terrain[t] !== T_GROUND || S.bAt[t] || !walkable(t) || !portDocks(i, j).some((k) => comps.includes(comp[k]))) continue;
    bd = d; best = { i, j };
  }
  P.seaFetchT = S.time;
  if (!best || orderSail(p, f, best.i, best.j)) return;
  P.seaFetch = { f: f.id, ids: us.map((u) => u.id), t: S.time, board: 0, home: 0 };
}
/** Rival p's built Ports out on the islands (on ground its Command Base can't walk to), Long Haul: Seas. */
function aiSeaPorts(p) { return S.buildings.filter((b) => !b.dead && b.built && b.owner === p && BDEFS[b.type].port && seaIsleTile(tIdx(b.x, b.y))); }
/** Is tile t out on the islands of Long Haul: Seas (the middle of the planet, between the two coasts), not on a home land? */
function seaIsleTile(t) { const j = (t / S.W) | 0; return j > S.H * 0.3 && j < S.H * 0.7; }
function seasOn() { return !!(S && S.mode !== 'colony' && navalMap() && (SHAPE_PRESETS[S.settings.shape || 0] || {}).seas); }
function aiSeas(p, me, lvl, lander) {
  const P = S.players[p];
  if (!me.some((b) => b.type === 'foundry' && b.built)) return;
  const wz = walkZones(), hw = wz[tIdx(lander.x, lander.y)];
  const ports = me.filter((b) => b.built && BDEFS[b.type].port);
  const homeP = ports.filter((b) => !seaIsleTile(tIdx(b.x, b.y)) && dist2(b.x, b.y, lander.x, lander.y) < S.H * S.H * 0.09), farP = ports.filter((b) => seaIsleTile(tIdx(b.x, b.y)));
  // A founding Ferry waiting at home for its kit (Haulers bring it to the Port, which goes High meanwhile, and the Bot
  // Foundry rests till it is in: P.seaKit): still short after AI_SEAS.kitWait s, or with its Port gone, it's called off. (Holding the kit back as a crossing's price is, the Chip Fabs rested with it, and
  // with a founding called for every minute a colony made no Chips for half an hour.)
  for (const u of S.bots) {
    const Lf = u.owner === p && !u.dead && BOTS[u.type].ferry ? u.landing : null;
    if (!Lf || !Lf.found || Lf.loaded) continue;
    const at = u.inside ? getE(u.inside) : null;
    if (S.time - Lf.since < AI_SEAS.kitWait && at && !at.dead) { P.seaKit = S.time; at.prio = 'high'; continue; } // (the Bot Foundry rests meanwhile, so the Alloy reaches the Port)
    for (const v of S.bots) if (!v.dead && v.task && v.task.type === 'board' && v.task.ferry === u.id) v.task = null;
    for (const v of ferryAboard(u)) { v.ferryWait = null; v.inside = 0; v.task = null; }
    u.aboard = []; u.landing = null; ferryChanged();
  }
  // No Port at home (lost to a landing): a new one first, on our own shore nearest the Command Base (the island ones
  // can't ship home without it), as soon as it can be paid for.
  if (!homeP.length) {
    if (!me.some((b) => BDEFS[b.type].port && !b.built && !seaIsleTile(tIdx(b.x, b.y))) && aiAffordable(p, 'port')) {
      let best = null, bd = Infinity;
      for (let j = 1; j < S.H - 1; j++) for (let i = 1; i < S.W - 1; i++) {
        const t = tIdx(i, j), d = dist2(i, j, lander.x, lander.y);
        if (d >= bd || S.owner[t] !== p || seaIsleTile(t) || wz[t] !== hw || gunCovers(p, t) || !canPlace(p, 'port', i, j, true).ok) continue;
        bd = d; best = { i, j };
      }
      if (best) placeSite(p, 'port', best.i, best.j);
    }
    return;
  }
  const yard = homeP.slice().sort((a, b) => dist2(a.x, a.y, lander.x, lander.y) - dist2(b.x, b.y, lander.x, lander.y))[0];
  const ferries = S.bots.filter((u) => !u.dead && u.owner === p && BOTS[u.type].ferry);
  aiSeaFetch(p, yard, ferries);
  // Ferries: one for each line and one more (founding, landings).
  const lines = farP.filter((b) => b.ferryTo).length, onOrder = (yard.yard && yard.yard.ferry) || 0;
  if (!botBanned(p, 'ferry') && ferries.length + onOrder < Math.min(AI_SEAS.ferries, lines + 1)) { orderAtYard(yard, 'ferry', 1); yard.prio = 'high'; }
  // Each island Port: a ferry line home (to a home Port with none of its own), and its supply orders.
  for (const f of farP) {
    if (!f.seaKeep) { f.seaKeep = 1; for (const g in AI_SEAS.keep) setKeep(f, g, AI_SEAS.keep[g]); }
    // Workers of its own live there (based, as at a far Depot: crewDepots), so the island's sites are built and their goods
    // carried from the Port; no Worker from home crosses the sea for one job at a time.
    if (!f.keepWk) { f.keepWk = AI_SEAS.crew; f.aiCrew = 1; }
    aiSeaIsle(p, me, f, wz);
    if (f.ferryTo && getE(f.ferryTo) && !getE(f.ferryTo).dead) continue;
    const to = homeP.filter((b) => !b.ferryTo && seaLinked(b, f)).sort((a, b) => dist2(a.x, a.y, f.x, f.y) - dist2(b.x, b.y, f.x, f.y))[0];
    if (to) setFerryLine(to, f);
    else if (!me.some((b) => BDEFS[b.type].port && !b.built) && aiAffordable(p, 'port')) { const spot = aiFindSpot(p, 'port', lander); if (spot) placeSite(p, 'port', spot.x, spot.y); }
  }
  // A second Container Ship once an island Port holds AI_SEAS.ship of anything (its goods wait for the one ship).
  const ships = S.bots.filter((u) => !u.dead && u.owner === p && u.type === 'cargoship').length;
  if (ships === 1 && !(yard.yard && yard.yard.cargoship > 0) && farP.some((f) => Object.keys(f.stock).some((g) => (f.stock[g] || 0) >= AI_SEAS.ship))) orderAtYard(yard, 'cargoship', 1);
  // Founding: one island Port, then a second on the other island; not while a Ferry is out founding one.
  const want = S.time >= AI_SEAS.second ? 2 : 1;
  if (farP.length >= want || ferries.some((u) => u.landing && u.landing.found) || S.time - (P.seaFoundT ?? -999) < AI_SEAS.gap) return;
  const f = ferries.find((u) => u.inside === yard.id && !u.landing && !u.path && !u.manual);
  if (!f) return;
  // (Not waiting for the kit's Alloy to pile up in storage first: in a war it never does, the Bot Foundry takes every bar.
  // The Ferry is told at once and the Port gathers the kit, the Foundry and the Ammo Plant resting meanwhile: P.seaKit.)
  if ((playerGoods(p).cement || 0) < PORT_FOUND.cost.cement) return;
  P.seaFoundT = S.time;
  const T = aiSeaSpot(p, f, yard, wz, hw, farP);
  if (T) orderFoundPort(p, f, T.i, T.j);
}

/** Where rival p's Ferry f founds its next island Port (aiSeas): { i, j } or null. */
function aiSeaSpot(p, f, yard, wz, hw, farP) {
  const W = S.W, H = S.H, R = AI_SEAS.reach, held = new Set(farP.map((b) => wz[tIdx(b.x, b.y)]));
  const armed = S.bots.filter((u) => !u.dead && u.owner >= 0 && u.owner !== p && foes(u.owner, p) && isArmy(u) && !u.inside);
  // (An island where warbots of ours stand with no Port of ours to take them home, a landing's that took all there was
  // to take: there first, on our own land beside them, so a ferry line brings them back for the next landing.)
  const ours = new Set();
  for (const u of S.bots) if (!u.dead && u.owner === p && isArmy(u) && botArmed(u)) { const b = u.inside ? getE(u.inside) : null, x = b ? b.x : Math.floor(u.x), y = b ? b.y : Math.floor(u.y); const z = wz[tIdx(x, y)]; if (z >= 0 && z !== hw && !held.has(z) && seaIsleTile(tIdx(x, y))) ours.add(z); }
  let best = null, bs = -Infinity;
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    const t = j * W + i, z = wz[t];
    if (z < 0 || !seaIsleTile(t) || S.terrain[t] !== T_GROUND || (S.owner[t] >= 0 && !(S.owner[t] === p && ours.has(z)))) continue;
    if (!portDocks(i, j).length || gunCovers(p, t) || rivalLandNear(p, i, j, AI_SEAS.foe)) continue;
    if (armed.some((u) => dist2(u.x, u.y, i, j) < 64)) continue;
    let v = 0;
    for (let y = Math.max(0, j - R); y <= Math.min(H - 1, j + R); y++) for (let x = Math.max(0, i - R); x <= Math.min(W - 1, i + R); x++) {
      const u = y * W + x, r = S.res[u];
      if ((r !== R_ORE && r !== R_CRYSTAL && r !== R_OIL) || wz[u] !== z || dist2(x, y, i, j) > R * R) continue;
      v += r === R_OIL ? 12 : S.amt[u] * (r === R_CRYSTAL ? AI_SEAS.cr : 1) / 10;
    }
    const s = v - dist(i, j, yard.x, yard.y) * 0.3 + (held.has(z) ? -1000 : 0) + (ours.has(z) ? 500 : 0) + hash2(i, j, S.seed + p) * 0.5;
    if (s > bs && !foundPortBlocked(p, f, i, j)) { bs = s; best = { i, j }; }
  }
  return best;
}

/**
 * Over a gap it cannot cross on foot (The Ring's empty space, Sky islands' canyons: the rival's Command Base stands in
 * another area, `S.zone`), a Medium, Normal or Hard rival flies: an Airfield (a second one too) with a Cargo Plane each,
 * and the warbots go across two to a flight, landing out of the enemy guns' reach near the target (aiAirSpot) to gather
 * under a flag, as a beach landing does (aiBeach), then go in together. Its Viaducts go up as ever (aiBridge) and shut
 * the gap if they get there first. Only on those two maps, never in the Hollow (no aircraft there). A doctrine sets
 * when it starts (`at`), the lead over the rival's army it wants first (`lead`, a multiple, with `more` over it), the band
 * (`need`, a multiple of what the target takes), and how many planes it keeps (`planes`): the Herald rushes soonest with
 * a small band, the Salvager raids the cheapest fort rather than the base (`raid`), the Architect brings the biggest band
 * with two planes, the Warden waits for a decisive lead.
 */
const AI_AIR = { second: 10, third: 18, first: 5, reach: 22, more: 2, wait: 300, part: 0.7, give: 540, bat: 40, gap: 60, flight: 2, max: 24, tries: 3 };
const AI_AIR_STYLE = {
  rusher: { at: 480, lead: 0.9, more: 2, need: 0.7, planes: 1 },
  raider: { at: 540, lead: 1, more: 2, need: 0.8, planes: 1, raid: true },
  balanced: { at: 600, lead: 1.15, more: 3, need: 1, planes: 2 },
  tycoon: { at: 660, lead: 1.2, more: 3, need: 1.15, planes: 2 },
  turtle: { at: 780, lead: 1.5, more: 4, need: 1.2, planes: 1 },
};
function aiAirStyle(p) { return AI_AIR_STYLE[S.players[p].style] || AI_AIR_STYLE.balanced; }

/** Rivals of p to fly to: [{ q, L }]. Empty off The Ring and Sky islands (every way across is a Viaduct, a Ropeway or a flight there). */
function aiAirFoes(p) {
  const out = [], sh = SHAPE_PRESETS[(S.settings && S.settings.shape) || 0];
  if (!sh || !(sh.asteroids || sh.sky || sh.orbital || sh.graveyard) || S.difficulty === 'easy' || !warOn() || (spaceMap() ? worldBan('launchpad') || botBanned(p, 'dropship') : worldBan('airfield') || botBanned(p, 'cargoplane'))) return out; // (out in space a Dropship flies the band: aiSpace)
  for (let q = 0; q < S.players.length; q++) {
    const Q = S.players[q], L = getE(Q.lander);
    if (q === p || !foes(q, p) || isWild(q) || Q.out || Q.absent || !L || L.dead || L.owner !== q) continue;
    out.push({ q, L });
  }
  return out;
}

/** How many Airfields rival p wants (0: none: it has no gap to fly over yet, or the basics aren't up). */
function aiAirFields(p, me) {
  const P = S.players[p], st = aiAirStyle(p);
  if (spaceMap()) return 0; // (out in space: Launch Pads, aiPads)
  if (S.time < st.at - 240 || aiArmyOf(p) < AI_AIR.first || !me.some((b) => b.type === 'armory' && b.built) || !me.some((b) => b.type === 'foundry' && b.built)) return 0;
  if (!aiAirFoes(p).length) return 0;
  // (A second Airfield and plane once there is an army worth carrying: Chips go to the first plane, then to warbots.)
  return S.bots.some((u) => !u.dead && u.owner === p && u.type === 'cargoplane') ? aiAirPlanes(p) : 1;
}

/** How many Cargo Planes rival p keeps: one, then its doctrine's count from an army of AI_AIR.second, one more from AI_AIR.third. */
function aiAirPlanes(p) {
  const a = aiArmyOf(p);
  return a < AI_AIR.second ? 1 : a < AI_AIR.third ? aiAirStyle(p).planes : aiAirStyle(p).planes + 1;
}

/** Cargo Planes of p, and the ones parked ready (idle, at their Airfield, with a tank to fly). */
function aiPlanes(p) {
  const all = [], ready = [];
  const kind = spaceMap() ? 'dropship' : 'cargoplane'; // (out in space the band flies in a Dropship)
  for (const u of S.bots) {
    if (u.dead || u.owner !== p || u.type !== kind) continue;
    all.push(u);
    const b = kind === 'dropship' ? craftPad(u) : planeBase(u);
    if (b && u.inside === b.id && !u.mission && !u.flight && !u.sf) ready.push(u);
  }
  return { all, ready };
}

/**
 * Where a band of `n` warbots lands to take building T: a ground tile of T's area within AI_AIR.reach of it that a plane
 * of p's can drop on, out of every gun's reach (two tiles more) and of the sortie of the forts round it, off the enemy's
 * land where it can be, the nearer the better. {i, j} or null.
 */
function aiAirSpot(p, pl, T) {
  const z = S.zone[tIdx(T.x, T.y)], R = AI_AIR.reach;
  dangerMap(p);
  const guns = DANGER.guns[p] || [];
  const forts = S.buildings.filter((e) => !e.dead && e.built && e.owner >= 0 && foes(e.owner, p) && BDEFS[e.type].mil && !BDEFS[e.type].bunker && e.garrison && e.garrison.length && dist2(e.x, e.y, T.x, T.y) <= (R + 8) * (R + 8));
  const craft = BOTS[pl.type].craft, flak = S.buildings.filter((e) => !e.dead && e.built && e.owner >= 0 && foes(e.owner, p) && (craft ? BDEFS[e.type].pd : BDEFS[e.type].flak)), base = craft ? craftPad(pl) : planeBase(pl);
  let best = null, bs = Infinity;
  for (let j = Math.max(1, T.y - R); j <= Math.min(S.H - 2, T.y + R); j++) for (let i = Math.max(1, T.x - R); i <= Math.min(S.W - 2, T.x + R); i++) {
    const t = tIdx(i, j), d = dist(i, j, T.x, T.y);
    if (d > R || S.zone[t] !== z || S.terrain[t] !== T_GROUND || S.bAt[t] || !walkable(t) || S.res[t] || scorched(t)) continue;
    let cover = 0;
    for (const g of guns) if (dist2(g.b.x + 0.5, g.b.y + 0.5, i + 0.5, j + 0.5) <= (g.r + 2) * (g.r + 2)) cover++;
    if (cover) continue;
    for (const e of forts) if (dist2(e.x, e.y, i, j) <= (SORTIE_REACH + 2) * (SORTIE_REACH + 2)) cover++;
    const sc = cover * 10 + (S.owner[t] >= 0 && S.owner[t] !== p ? 3 : 0) + d * 0.4;
    if (sc >= bs || (flak.length && base && aiAirFlak(flak, base.x, base.y, i + 0.5, j + 0.5)) || (craft ? !craftLandable(t, pl) || rampTile(t) < 0 : airdropBlocked(p, pl, 'warbot', i, j))) continue;
    bs = sc; best = { i, j };
  }
  return best;
}

/** Does a Flak Gun of `flak` reach the plane's way from (x0, y0) to (x1, y1) (its range and a margin from the line, or the spot's)? */
function aiAirFlak(flak, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1, m = (flak[0] && BDEFS[flak[0].type].pd ? BDEFS.pdturret.range : BDEFS.flak.range) + 3;
  for (const f of flak) {
    const k = clamp(((f.x + 0.5 - x0) * dx + (f.y + 0.5 - y0) * dy) / l2, 0, 1);
    if (dist2(f.x + 0.5, f.y + 0.5, x0 + dx * k, y0 + dy * k) <= m * m || dist2(f.x + 0.5, f.y + 0.5, x1, y1) <= (m + 2) * (m + 2)) return true;
  }
  return false;
}

/**
 * How many warbots a band needs to take building b (aiTakeNeed and a few over, by the doctrine's `need`; AI_AIR.max at most;
 * its attack threshold at least). Against a rival crushed (twice its army and four more on our side) no more than that
 * army's twice and two (as for a storm: aiMarch).
 */
function aiAirNeed(p, b, lvl, st, shields, army) {
  let n = Math.min(AI_AIR.max, Math.ceil((aiTakeNeed(b, lvl, shields) + AI_AIR.more) * st.need));
  const foe = aiArmyOf(b.owner);
  if (army >= foe * 2 + 4) n = Math.min(n, Math.max(8, foe * 2 + 2));
  return Math.max(Math.ceil(lvl.threshold * st.need), n);
}

/** The flag (rally) of rival p's band on the spot (i, j), made if none stands there yet. */
function aiAirFlag(p, i, j) {
  const ox = i + 0.5, oy = j + 0.5;
  let r = S.rallies.find((q) => q.owner === p && !q.grp && Math.abs(q.x - ox) < 1.5 && Math.abs(q.y - oy) < 1.5);
  if (!r) { r = { id: S.nextId++, owner: p, x: ox, y: oy }; S.rallies.push(r); }
  return r;
}

/**
 * Rival P's air band is over (`back` s of its wait for the next left off the gap). Its flag comes down: the warbots that
 * landed under it go home if they can walk there, or else (out on ground no walk from home reaches) are left free, and
 * the next look (aiAir, its first step) sends them at the nearest enemy building there. (Left holding the flag, a band
 * given up on The Graveyard stood in the rival's home for 40 minutes, 16 warbots against its 4, and never attacked.)
 */
function aiAirEnd(P, why, back) {
  const r = P.air && P.air.rid ? rallyById(P.air.rid) : null;
  if (r && !r.grp && r.owner === P.id) {
    const hz = homeZone(P.id);
    for (const u of rallyMembers(r.id)) {
      if (S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))] === hz) callBack(u);
      else { u.task = null; u.path = null; }
    }
    S.rallies = S.rallies.filter((q) => q.id !== r.id);
  }
  P.air = null; P.airLast = S.time - back;
}

function aiAir(p, me, kinds, lvl) {
  const P = S.players[p], foesAir = aiAirFoes(p), st = aiAirStyle(p);
  if (!foesAir.length) { if (P.air) aiAirEnd(P, 'nofoes', 0); return; }
  const hz = homeZone(p);
  // Warbots of ours left idle in another area (a band called off, a flight that missed) go after the nearest enemy building there.
  for (const u of S.bots) {
    if (u.dead || u.owner !== p || !isArmy(u) || u.inside || u.dropping || u.ferryWait || !botArmed(u) || u.task) continue;
    const z = S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))];
    if (z === hz || z < 0 || (P.air && dist2(u.x, u.y, P.air.i + 0.5, P.air.j + 0.5) <= 64)) continue; // (not the ones just landed for a band: they fall in under its flag)
    let tgt = null, bd = Infinity;
    for (const b of S.buildings) {
      if (b.dead || !foes(b.owner, p) || b.owner < 0 || BDEFS[b.type].wild || S.zone[tIdx(b.x, b.y)] !== z || aiGraveHomeShut(b)) continue;
      const d = dist(b.x, b.y, u.x, u.y) - (b.type === 'lander' ? 8 : 0);
      if (d < bd) { bd = d; tgt = b; }
    }
    if (tgt) { u.task = { type: 'attack', target: tgt.id }; u.path = null; }
  }
  if (S.time < st.at - 240 || !me.some((b) => b.type === 'foundry' && b.built) || aiArmyOf(p) < AI_AIR.first) return;
  // The planes: each Airfield's hangar builds a Cargo Plane (up to what the doctrine keeps).
  const { all, ready } = aiPlanes(p);
  const fields = spaceMap() ? [] : me.filter((b) => b.built && BDEFS[b.type].airfield); // (out in space aiSpace orders the Dropship)
  let have = all.length;
  for (const b of fields) if (b.yard && b.yard.cargoplane > 0) have += b.yard.cargoplane;
  const want = have ? aiAirPlanes(p) : 1; // (more planes wait for an army)
  for (const b of fields) {
    if (have >= want) break;
    const h = hangarCount(b, 'cargoplane');
    if (h.have + h.making < 1 && !(b.yard && b.yard.cargoplane > 0)) { orderAtYard(b, 'cargoplane', 1); have++; }
  }
  if (S.time < st.at) return;
  const army = aiArmyKinds(kinds);
  let B = P.air;
  if (B) {
    const T = getE(B.tgt);
    let r = B.rid ? rallyById(B.rid) : null;
    if (!r) { r = S.rallies.find((q) => q.owner === p && !q.grp && Math.abs(q.x - B.i - 0.5) < 1.5 && Math.abs(q.y - B.j - 0.5) < 1.5) || null; B.rid = r ? r.id : 0; } // (a drop leaves the warbots under a flag of their own: updateDrops)
    const z = S.zone[tIdx(B.i, B.j)];
    // Any landed warbot with nothing to do falls in under the flag.
    let landed = 0;
    for (const u of S.bots) {
      if (u.dead || u.owner !== p || !isArmy(u) || u.inside || u.dropping || u.task || dist2(u.x, u.y, B.i + 0.5, B.j + 0.5) > 64 || S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))] !== z) continue;
      if (!r) { r = aiAirFlag(p, B.i, B.j); B.rid = r.id; r.landing = S.time; }
      u.task = { type: 'hold', rally: r.id, slot: rallyMembers(r.id).length };
      landed++;
    }
    const band = r ? rallyMembers(r.id).filter((u) => botArmed(u)) : [];
    const lost = !T || T.dead || !foes(T.owner, p) || S.players[T.owner].out;
    if (B.go) {
      if (lost || !r || band.length * 5 < B.go * 2) { aiAirEnd(P, 'goend ' + (lost ? 'lost ' : '') + (r ? band.length + '/' + B.go : 'noflag'), 0); return; }
      const g = getE(r.first);
      if (!g || g.dead || !foes(g.owner, p)) r.first = aiFirstGun(T.owner, Math.floor(r.x), Math.floor(r.y));
      return;
    }
    if (lost) { aiAirEnd(P, 'lost target', 30); return; }
    let coming = 0;
    for (const u of all) if (u.mission && u.mission.kind === 'warbot' && u.mission.x === B.i && u.mission.y === B.j) coming += (u.aboard ? u.aboard.length : 0) || u.mission.n || 0;
    for (const u of S.bots) if (!u.dead && u.dropping && u.owner === p) coming++;
    const nHave = band.length, waited = S.time - B.since;
    B.need = aiAirNeed(p, T, lvl, st, band.filter((u) => BOTS[u.type].shield).length, army);
    const low = nHave && band.reduce((n, u) => n + (u.bat ?? 100), 0) < AI_AIR.bat * nHave;
    if (r && nHave && (nHave >= B.need || ((waited > AI_AIR.wait || low) && nHave >= B.need * AI_AIR.part))) {
      for (const [di, dj] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
        const i = T.x + di, j = T.y + dj;
        if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === z) { r.x = i + 0.5; r.y = j + 0.5; break; }
      }
      r.first = aiFirstGun(T.owner, Math.floor(r.x), Math.floor(r.y));
      B.go = nHave;
      (P.fights = P.fights || []).push({ x: T.x, y: T.y, n: nHave, t: S.time, ids: band.map((u) => u.id) });
      P.siegeAt = { x: T.x, y: T.y, until: S.time + 120 };
      return;
    }
    if (waited > AI_AIR.give) { aiAirEnd(P, 'gave up', 0); return; }
    if (B.sent - nHave - coming >= Math.max(4, B.sent * 0.4)) {
      if (r && nHave >= B.need * AI_AIR.part) B.need = nHave;
      else { (P.beaten = P.beaten || []).push({ x: T.x, y: T.y, n: B.sent, until: S.time + 300 }); aiAirEnd(P, 'beaten', 0); return; }
      return;
    }
    // More flights: each Cargo Plane ready on its Airfield brings two.
    for (const u of ready) {
      const want = B.need + st.more - nHave - coming;
      if (want <= 0) break;
      const sp = BOTS[u.type].craft, base = sp ? craftPad(u) : planeBase(u), avail = rallyAvailable(p, base.x, base.y, true);
      if (avail < Math.min(2, want)) continue;
      const n = Math.min(sp ? BOTS[u.type].seats : AI_AIR.flight, avail, want), why = sp ? orderSquad(p, u, B.i, B.j, null, 'warbot', n) : orderAirdrop(p, u, 'warbot', B.i, B.j, n);
      if (why) { B.fails = (B.fails || 0) + 1; if (B.fails >= AI_AIR.tries) { aiAirEnd(P, 'flights failed', 0); return; } continue; }
      B.fails = 0; B.sent += n; coming += n;
    }
    return;
  }
  // No band under way: start one, with the lead over a rival across the gap, a plane ready, warbots to spare.
  if (!ready.length || S.time < lvl.grace || S.time - (P.airLast || -999) < AI_AIR.gap || S.time < (P.airTry || 0) || army < lvl.threshold + 2) return;
  P.airTry = S.time + 20;
  const pl = ready[0], base = BOTS[pl.type].craft ? craftPad(pl) : planeBase(pl), avail = rallyAvailable(p, base.x, base.y, true);
  if (avail < Math.min(4, lvl.threshold)) return;
  const face = aiFaces(p);
  let best = null;
  for (const { q } of foesAir) { const n = aiArmyOf(q); if ((face < 0 || q === face) && army >= n * st.lead + st.more && (!best || n < best.n)) best = { q, n }; }
  if (!best) return;
  const cands = [], bases = best.q;
  for (const b of S.buildings) {
    if (b.dead || !b.built || b.owner !== bases || !landFort(BDEFS[b.type]) || BDEFS[b.type].wild || aiGraveHomeShut(b)) continue;
    const need = aiAirNeed(p, b, lvl, st, 0, army);
    if (need > avail + 2 * AI_AIR.flight * 4 || aiBeaten(P, b, need)) continue;
    const eL = getE(S.players[b.owner].lander), base0 = b.id === S.players[b.owner].lander;
    // (The Command Base first when it has the lead for it; a Salvager raids the cheapest fort instead.)
    cands.push({ b, need, s: (base0 && !st.raid ? -100 : 0) + need + (eL ? dist(b.x, b.y, eL.x, eL.y) * 0.15 : 0) - (S.grave && arbHolder() === b.owner && aiArbFort(b) ? 60 : 0) }); // (The Graveyard: the forts that hold the Arbiter first)
  }
  if (!cands.length) return;
  cands.sort((a, c) => a.s - c.s || a.b.id - c.b.id);
  const none = new Set(); // (a candidate's spot is looked for round it: one more fort in an area with no free ground is not looked at again)
  for (const c of cands.slice(0, 12)) {
    const spot = none.has(c.b.id) ? null : aiAirSpot(p, pl, c.b);
    if (!spot) { for (const e of cands) if (dist2(e.b.x, e.b.y, c.b.x, c.b.y) <= 36) none.add(e.b.id); continue; }
    P.air = { i: spot.i, j: spot.j, tgt: c.b.id, need: c.need, since: S.time, go: 0, rid: 0, sent: 0, fails: 0 };
    const n = Math.min(BOTS[pl.type].craft ? BOTS[pl.type].seats : AI_AIR.flight, avail), why = BOTS[pl.type].craft ? orderSquad(p, pl, spot.i, spot.j, null, 'warbot', n) : orderAirdrop(p, pl, 'warbot', spot.i, spot.j, n);
    if (why) { P.air = null; P.airLast = S.time - 30; return; }
    P.air.sent = n;
    return;
  }
}

/*
 * Orbital platforms (S.orb): how a rival works the drawbridges whose control boxes it holds (every few seconds).
 *   - It lowers a raised bridge of its own once the threat is gone and AI_BRIDGE.hold seconds have passed, at once if its home
 *     deck can no longer reach the enemy's (it never shuts itself in), and whenever it has no raised bridge to its name to defend.
 *   - Medium and up raise a bridge, nothing on it, when AI_BRIDGE.threat or more enemy warbots stand on the far deck within
 *     AI_BRIDGE.near tiles of it and outnumber ours on the near deck, none of ours is out on the far deck, and fewer than
 *     AI_BRIDGE.most of its bridges are up. A delay, not a wall: the army marches on the other routes, aircraft fly.
 */
const AI_BRIDGE = { every: 4, hold: { medium: 90, normal: 75, hard: 60, warlord: 45, sovereign: 45 }, threat: 3, near: 16, most: 2 };
function aiBridges(p) {
  const P = S.players[p], O = S.orb, L = getE(P.lander);
  if (!L || L.dead || S.time - (P.bridgeT ?? -99) < AI_BRIDGE.every) return;
  P.bridgeT = S.time;
  const deckOf = (x, y) => O.plats.findIndex((D) => x >= D.x0 && x <= D.x1 + 1 && y >= D.y0 && y <= D.y1 + 1);
  const mine = O.br.map((B, k) => k).filter((k) => orbHolds(p, k));
  const up = mine.filter((k) => O.br[k].up && !O.br[k].mv);
  const enemy = S.players.findIndex((Q) => Q.id !== p && foes(Q.id, p) && !isWild(Q.id) && !Q.out && !Q.absent);
  const EL = enemy >= 0 ? getE(S.players[enemy].lander) : null;
  const cut = EL && !EL.dead && S.zone[tIdx(L.x, L.y)] !== S.zone[tIdx(EL.x, EL.y)];
  const hold = AI_BRIDGE.hold[S.difficulty] || 75;
  // Lower: the threat has passed (or we are shut in).
  for (const k of up) {
    const B = O.br[k], cx = (B.x0 + B.x1 + 1) / 2, cy = (B.y0 + B.y1 + 1) / 2;
    let threat = 0;
    for (const u of S.bots) if (!u.dead && !u.inside && isArmy(u) && u.owner >= 0 && foes(u.owner, p) && dist2(u.x, u.y, cx, cy) <= AI_BRIDGE.near * AI_BRIDGE.near) threat++;
    if ((cut && S.time - B.t0 > 20) || (S.time - B.t0 > hold && threat < AI_BRIDGE.threat)) { orbSet(p, k, 0); return; }
  }
  if (S.difficulty === 'easy') return;
  if (up.length + mine.filter((k) => O.br[k].mv === 1 || O.br[k].mv === 2).length >= AI_BRIDGE.most) return;
  // Raise: an army massing on the far deck of a bridge of ours.
  for (const k of mine) {
    const B = O.br[k];
    if (B.up || B.mv || S.time < B.cd || S.time < 240) continue;
    const dA = dist2(O.plats[B.a].x0 + O.plats[B.a].x1, O.plats[B.a].y0 + O.plats[B.a].y1, L.x * 2, L.y * 2), dB = dist2(O.plats[B.b].x0 + O.plats[B.b].x1, O.plats[B.b].y0 + O.plats[B.b].y1, L.x * 2, L.y * 2);
    const far = dA <= dB ? B.b : B.a, near = far === B.a ? B.b : B.a, cx = (B.x0 + B.x1 + 1) / 2, cy = (B.y0 + B.y1 + 1) / 2;
    let foe = 0, ours = 0, out = 0;
    for (const u of S.bots) {
      if (u.dead || u.inside || !isArmy(u) || u.owner < 0) continue;
      const d = deckOf(u.x, u.y);
      if (foes(u.owner, p)) { if (d === far && dist2(u.x, u.y, cx, cy) <= AI_BRIDGE.near * AI_BRIDGE.near) foe++; }
      else if (u.owner === p) { if (d === near) ours++; else if (d === far) out++; }
    }
    if (foe >= AI_BRIDGE.threat && foe > ours && !out && !orbOccupied(k)) { orbSet(p, k, 1); return; }
  }
}

/**
 * Islands (or any war where the enemy can't be reached on foot): bridge the sea toward it. Plan
 * the bridge from our shore that reaches other land for the least, weighted toward the enemy
 * Command Base; if our border doesn't reach a shore facing it yet, put an Outpost there first.
 * One bridge at a time.
 */
function aiBridge(p, maxSites) {
  if (!warOn() || seasOn()) return; // (Long Haul: Seas: no bridge or Viaduct crosses its deep sea: it crosses by Port, aiSeas)
  const P = S.players[p], L = getE(P.lander), E = getE(S.players[rivalOf(p)].lander);
  if (!L || !E || L.owner !== p) return;
  const home = homeZone(p);
  // What to cross toward: a free Uplink we can't walk to (Uplinks), else the enemy Command Base. Where we can walk to
  // it but its home ground is a fortress (a mesa or plateau with one or two ramps up, which its guns hold), a Viaduct
  // straight onto that ground, from midgame on (see aiFortressSpan).
  const T = aiCrossTarget(p, home) || (S.zone[tIdx(E.x, E.y)] !== home ? E : null);
  if (!T) { if (S.time - (P.lastBridge || -999) >= 12) { P.lastBridge = S.time; aiFortressSpan(p, home, E); } return; }
  if (S.time - (P.lastBridge || -999) < 12) return;
  P.lastBridge = S.time;
  // One of our bridges is going up already (one its workers can't get to for a long while is called off).
  P.bridgeSince = P.bridgeSince || {};
  let pending = false;
  for (const k in P.bridgeSince) {
    if (!planBy(+k, p)) { delete P.bridgeSince[k]; continue; }
    if (S.time - P.bridgeSince[k] > 240) { cancelPlan(+k, p); delete P.bridgeSince[k]; } else pending = true;
  }
  if (pending) return;
  // Viaducts of ours that have been knocked down: remember where, and try somewhere else for a while.
  P.viaSeen = P.viaSeen || {}; P.viaLost = P.viaLost || {};
  for (const id in P.viaSeen) { const v = getE(+id); if (!v || v.dead) { P.viaLost[P.viaSeen[id]] = S.time; delete P.viaSeen[id]; } }
  for (const v of S.buildings) if (!v.dead && v.owner === p && v.type === 'viaduct' && !v.far) P.viaSeen[v.id] = tIdx(v.x, v.y);
  // A Viaduct of ours is still going up.
  if (S.buildings.some((v) => !v.dead && v.owner === p && v.type === 'viaduct' && !v.built)) return;
  const W = S.W, N = W * S.H;
  const nb = (t, fn) => { const i = t % W; if (i > 0) fn(t - 1); if (i < W - 1) fn(t + 1); if (t >= W) fn(t - W); if (t + W < N) fn(t + W); };
  const sea = (t) => bridgeable(t) && !S.road[t] && !S.plan[t] && !S.bAt[t] && !scorched(t);
  const steps = new Int16Array(N).fill(-1), from = new Int32Array(N).fill(-1), q = [];
  // Start from water at our own shore (our land, inside our border).
  for (let t = 0; t < N; t++) {
    if (!sea(t) || !canRoad(p, t % W, (t / W) | 0)) continue;
    let shore = false;
    nb(t, (u) => { if (S.terrain[u] === T_GROUND && S.zone[u] === home && S.owner[u] === p) shore = true; });
    if (shore) { steps[t] = 1; q.push(t); }
  }
  let best = -1, bestS = Infinity;
  for (let h = 0; h < q.length; h++) {
    const t = q[h];
    nb(t, (u) => {
      if (S.terrain[u] === T_GROUND && S.zone[u] >= 0 && S.zone[u] !== home) {
        const s = steps[t] * 3 + dist(u % W, (u / W) | 0, T.x, T.y);
        if (s < bestS) { bestS = s; best = t; }
      } else if (steps[t] < 9 && sea(u) && steps[u] < 0) { steps[u] = steps[t] + 1; from[u] = t; q.push(u); }
    });
  }
  if (best >= 0) {
    const tiles = [];
    for (let t = best; t >= 0; t = from[t]) tiles.push(t);
    tiles.reverse(); // from the shore out
    const cost = {};
    for (const t of tiles) { const c = crossCost(t); for (const g in c) cost[g] = (cost[g] || 0) + c[g]; }
    // Short of Cement or Alloy: the Foundry rests until the bridge is paid for (see aiThink).
    if (!canAffordRoad(p, cost)) { P.bridgeWant = S.time; return; }
    P.bridgeWant = 0;
    for (const t of tiles) { if (buildRoad(p, t % W, (t / W) | 0)) break; P.bridgeSince[t] = S.time; }
    return;
  }
  // A Viaduct of ours landed on a mesa with no Outpost yet: claim that mesa first, with an Outpost
  // on the ground the Viaduct's end claimed, on the side toward the enemy.
  const landed = S.buildings.find((v) => !v.dead && v.owner === p && v.type === 'viaduct' && v.far && v.built &&
    !S.buildings.some((o) => !o.dead && o.owner === p && BDEFS[o.type].mil && dist2(o.x, o.y, v.x, v.y) <= 49));
  if (landed && aiSiteCount(p) < maxSites) {
    if (!aiAffordable(p, 'outpost') || S.buildings.some((b) => !b.dead && b.owner === p && b.type === 'outpost' && !b.built)) return;
    let best = null, bs = Infinity;
    for (let j = landed.y - VIA_CLAIM; j <= landed.y + VIA_CLAIM; j++) for (let i = landed.x - VIA_CLAIM; i <= landed.x + VIA_CLAIM; i++) {
      if (!inMap(i, j) || S.owner[tIdx(i, j)] !== p || S.zone[tIdx(i, j)] !== home) continue;
      const sc = dist(i, j, T.x, T.y);
      if (sc < bs && canPlace(p, 'outpost', i, j, true).ok && !wouldBlock(tIdx(i, j))) { bs = sc; best = [i, j]; }
    }
    if (best) { placeSite(p, 'outpost', best[0], best[1]); return; }
  }
  // No water to bridge (Sky islands): a Viaduct from our clifftop across the canyon, onto a clifftop
  // our border already reaches if there is one (so we can build there), else onto no-one's land.
  const via = aiViaductSpot(p, home, T);
  if (via) {
    const cost = viaductCost(via.a % W, (via.a / W) | 0, via.b % W, (via.b / W) | 0);
    // (The Graveyard: its dearer spans wait for a Smelter and a Launch Pad (salvage first), and its Cement Works make room for the span's Cement, past their usual limit.)
    if (S.grave) { if (!['smelter', 'launchpad'].every((k) => S.buildings.some((b) => !b.dead && b.owner === p && b.type === k && b.built))) return; for (const b of S.buildings) if (!b.dead && b.owner === p && b.type === 'kiln' && stockLimit(b) < (cost.cement || 0) + 15) b.limit = (cost.cement || 0) + 15; }
    if (!canPay(p, cost)) { P.bridgeWant = S.time; P.bridgeNeed = cost; return; }
    P.bridgeWant = 0; P.bridgeNeed = null;
    placeViaduct(p, via.a % W, (via.a / W) | 0, via.b % W, (via.b / W) | 0);
    return;
  }
  // No crossing from inside our border yet: an Outpost on the shore facing the nearest land toward the enemy.
  if (aiSiteCount(p) >= maxSites || !aiAffordable(p, 'outpost')) return;
  if (S.buildings.some((b) => !b.dead && b.owner === p && b.type === 'outpost' && !b.built)) return;
  let tx = -1, ty = -1, td = Infinity;
  const lowest = S.elev[tIdx(L.x, L.y)] - VIA_RISE;
  for (let t = 0; t < N; t++) {
    if (S.terrain[t] !== T_GROUND || S.zone[t] < 0 || S.zone[t] === home || S.elev[t] < lowest) continue;
    const i = t % W, j = (t / W) | 0, d = dist(i, j, L.x, L.y) + dist(i, j, T.x, T.y) * 0.6;
    if (d < td) { td = d; tx = i; ty = j; }
  }
  if (tx < 0) return;
  const cands = [];
  for (let t = 0; t < N; t++) if (S.owner[t] === p && S.terrain[t] === T_GROUND && S.zone[t] === home && !S.bAt[t]) cands.push([dist(t % W, (t / W) | 0, tx, ty), t]);
  cands.sort((a, b) => a[0] - b[0]);
  for (let k = 0; k < Math.min(cands.length, 40); k++) {
    const t = cands[k][1], i = t % W, j = (t / W) | 0;
    if (canPlace(p, 'outpost', i, j, true).ok && !wouldBlock(t)) { placeSite(p, 'outpost', i, j); return; }
  }
}

/**
 * The Hollow: a Ropeway out to a floating Crystal mass (S.hollow.masses) that no colony has reached yet, once ours has a
 * Bot Foundry and the goods: from ground we can build on as near the mass as can be (and near home), to a free tile of
 * its platform. One at a time, every half minute at most. Once it runs, the mass is ground our bots can reach, and a
 * Crystal Tap goes up there like anywhere else (aiFindSpot).
 */
function aiRopeway(p, maxSites) {
  const P = S.players[p], L = getE(P.lander);
  if (!S.hollow || !L || S.time < 300 || S.time - (P.lastRope || -999) < 30) return;
  P.lastRope = S.time;
  // (It goes up past the usual limit on sites: the Crystal out there is what keeps the Chip Fabs going.)
  if (aiSiteCount(p) > maxSites || !S.buildings.some((b) => !b.dead && b.owner === p && b.type === 'foundry' && b.built)) return;
  if (S.buildings.some((b) => !b.dead && b.owner === p && b.type === 'ropeway' && (!b.built || S.time - b.born < 120))) return;
  const home = homeZone(p), W = S.W, reach = roadReach(p, 4); // (only spots 4 road tiles from ours or fewer count: see below)
  let best = null, bs = Infinity;
  for (const m of S.hollow.masses) {
    const ends = [];
    for (let j = m.y - 4; j <= m.y + 4; j++) for (let i = m.x - 4; i <= m.x + 4; i++) {
      if (!inMap(i, j)) continue;
      const t = tIdx(i, j);
      if (S.terrain[t] === T_GROUND && S.elev[t] >= 3 && !S.res[t] && !S.bAt[t] && S.zone[t] !== home && (S.owner[t] < 0 || S.owner[t] === p)) ends.push(t);
    }
    // (Reached already by anyone: a station of theirs or ours stands on it.)
    if (!ends.length || S.buildings.some((b) => !b.dead && b.type === 'ropeway' && dist2(b.x, b.y, m.x, m.y) <= 16 && S.elev[tIdx(b.x, b.y)] >= 3)) continue;
    for (let j = m.y - ROPE_MAX; j <= m.y + ROPE_MAX; j++) for (let i = m.x - ROPE_MAX; i <= m.x + ROPE_MAX; i++) {
      if (!inMap(i, j)) continue;
      const t = tIdx(i, j);
      if (S.zone[t] !== home || S.elev[t] >= 3 || S.res[t] || S.bAt[t] || gunCovers(p, t)) continue;
      // (Close by our roads already: out on a chasm's rim a long road to it is easily cut off by the next building.)
      let rc = Infinity;
      for (const u of roadSides(p, i, j)) rc = Math.min(rc, reach[u]);
      if (rc > 4) continue;
      const sc0 = dist(i, j, L.x, L.y) * 0.3 + (S.owner[t] === p ? 0 : 4) + rc * 2;
      if (sc0 >= bs) continue;
      for (const e of ends) {
        const ei = e % W, ej = (e / W) | 0, d = dist(i, j, ei, ej), sc = sc0 + d;
        if (sc >= bs || d < ROPE_MIN || d > ROPE_MAX || ropeEndBlocked(p, i, j, ei, ej)) continue;
        if (!canPlace(p, 'ropeway', i, j, true).ok || wouldBlock(t)) break;
        bs = sc; best = { i, j, ei, ej };
      }
    }
  }
  if (!best) return;
  // Saving up for it (the Foundry rests meanwhile, as for a bridge: see P.bridgeNeed) once its land runs short of Crystal,
  // or from eight minutes in.
  const cost = BDEFS.ropeway.cost;
  let cry = 0;
  for (let t = 0; t < S.W * S.H; t++) if (S.res[t] === R_CRYSTAL && S.owner[t] === p) cry += S.amt[t];
  if (!canPay(p, cost)) { if (P.crLow || cry < 60 || S.time > 480) { P.bridgeWant = S.time; P.bridgeNeed = cost; } return; }
  if (P.bridgeNeed === cost) { P.bridgeWant = 0; P.bridgeNeed = null; }
  placeRopeway(p, best.i, best.j, best.ei, best.ej);
}

/*
 * The rival's Tunneler (TUNNEL), on the player's terms: no bonus, its Fuel and goods as anyone's. From `from` s in, with
 * `fuel` Fuel in hand and its army at `army` of what it wants, it has one Tunneler made at its Bot Foundry (one at a
 * time; at most `most` tunnels a game, one supply line and one raid), and only when it has a tunnel to bore then (the
 * Foundry pays its parts round by round as for any robot). At the face it cuts only while it has more than `keepFuel`
 * Fuel (boreStep: its chargers come first), sets off only with the whole tunnel's Fuel in hand, and stuck for Fuel
 * `stall` s it stops, to go on with that tunnel later. An idle Tunneler bores, every `every` s at most:
 *  - a supply line: to one of its far buildings (a mine, a Tap, a Depot, an Outpost, a Trade Terminal) whose way on foot
 *    from the Command Base runs through a foe's gun cover (or, with `detour` set, is that many times the straight line:
 *    0 since the Warlord bench of Dec 12 2026, where every version that bored for the detour alone lost a game it won);
 *    from open ground by its base toward it, out by it; then road laid through it (paid like a road, as anyone's);
 *  - a raid (its army at `raidArmy` of what it wants): from open ground of its own toward the rival's Command Base, out `raidNear` tiles short of it, away from
 *    the guns there if it can; when it breaks through, a strike of `strike` warbots goes for the nearest building
 *    there (its routes take the tunnel when it's the shorter way: findPath's link).
 * It answers drilling it hears (tunHear: its nearest guard goes, as for a raid on its land: P.raided) and sends `hunt`
 * warbots at an enemy portal it sees within `see` tiles of its buildings (once a minute a portal). It has no Grader to
 * cave a tunnel in (the owner's call of Dec 6 2026: the rival orders none), so guarding is its answer.
 */
const AI_TUNNEL = { alloy: 8, chips: 5, from: 1500, every: 20, army: 0.6, raidArmy: 0.9, fuel: 10, keepFuel: 2, stall: 180, most: 2, detour: 0, minLen: 10, maxLen: 60, raidNear: 9, strike: 8, hunt: 4, see: 14 };
function aiTunnel(p, lander) {
  const P = S.players[p];
  if (S.mode === 'colony' || S.time < AI_TUNNEL.from || S.tick % 30 !== (p * 7) % 30) return;
  aiPortalHunt(p);
  const T0 = S.tunnels ? S.tunnels.filter((T) => T.o === p) : [];
  // a raid tunnel that broke through: the strike goes
  const R = P.tunRaid && tunById(P.tunRaid.tn);
  if (R && R.op && !P.tunRaid.sent && tunOpen(R)) {
    const e = R.p[R.p.length - 1], ex = e % S.W, ey = (e / S.W) | 0;
    let tg = null, bd = 400;
    for (const b of S.buildings) if (!b.dead && b.built && b.owner >= 0 && foes(b.owner, p) && !isWild(b.owner) && dist2(b.x, b.y, ex, ey) < bd) { bd = dist2(b.x, b.y, ex, ey); tg = b; }
    if (tg) sendAttack(p, tg, AI_TUNNEL.strike);
    P.tunRaid.sent = 1;
  }
  // road through a supply tunnel once it's open
  for (const T of T0) if (T.op && T.sup && !T.lay && !tunRoad(T) && tunOpen(T) && canPay(p, tunLayCost(T, 'road'))) tunLayOrder(p, T, 'road');
  const tn = S.bots.find((u) => !u.dead && u.owner === p && BOTS[u.type].tunneler);
  if (!tn) {
    if (T0.length >= AI_TUNNEL.most || botBanned(p, 'tunneler') || botCount(p) >= botCap(p) - 4) return;
    if (goodTotal(p, 'fuel') < AI_TUNNEL.fuel) return;
    // (aiSharp: only while its Foundry can carry it: `alloy` and `chips` made a minute, and an army no smaller than the
    // enemy's. It takes twelve rounds of Alloy and Chips; on the Warlord bench it was ordered in the stalled wars only, four
    // of seven, and the Bot Foundry stood ten minutes over it, with 16 of 31 buildings without their Worker and a Warlord at
    // 5 Alloy and 2 Chips a minute. With its parts in store it never was: the Foundry leaves none.)
    if (aiSharp(p)) { const R = goodRates(p); if (R.alloy.made < AI_TUNNEL.alloy || R.chip.made < AI_TUNNEL.chips || aiArmyOf(p) < aiArmyOf(rivalOf(p)) || P.saveStart || P.feedMissiles || aiRailSaving(P)) return; }
    let army = 0;
    for (const u of S.bots) if (!u.dead && u.owner === p && isArmy(u)) army++;
    if (army < aiWantArmy(aiLevel(p), p, true) * AI_TUNNEL.army) return;
    // (only with a tunnel worth boring now: planned for a Tunneler standing at its Command Base)
    const f = S.buildings.find((b) => !b.dead && b.built && b.owner === p && b.type === 'foundry');
    if (!f || (f.orders && f.orders.tunneler > 0) || S.time - (P.tunLook || -1e9) < 60) return;
    P.tunLook = S.time;
    const ghost = { owner: p, type: 'tunneler', x: lander.x + 0.5, y: lander.y + 0.5, dead: false };
    if ((!T0.some((T) => T.sup) && aiTunnelSupply(p, lander, ghost)) || (army >= aiWantArmy(aiLevel(p), p, true) * AI_TUNNEL.raidArmy && !T0.some((T) => T.raid) && aiTunnelRaid(p, lander, ghost))) (f.orders || (f.orders = {})).tunneler = 1;
    return;
  }
  // (short of Fuel at the face for `stall` s: it stops and comes up, to go on later with the Fuel in hand)
  if (tn.tnF && /Fuel/.test(tn.bStat || '')) { if (!tn.fuelWait) tn.fuelWait = S.time; else if (S.time - tn.fuelWait > AI_TUNNEL.stall) { boreStop(tn); delete tn.fuelWait; P.tunAt = S.time + AI_TUNNEL.stall; return; } }
  else if (tn.fuelWait) delete tn.fuelWait;
  if (botBanned(p, 'tunneler') || tn.task || tn.tnF || S.time - (P.tunAt || -1e9) < AI_TUNNEL.every) return;
  P.tunAt = S.time;
  // a tunnel of its own left caved in or unfinished: on with that one
  for (const T of T0) {
    for (const e of [0, 1]) {
      const t = e ? T.p[T.p.length - 1] : T.p[0];
      const left = T.cv && T.cv.length ? T.cv.reduce((n, c) => n + c[1] - c[0] + 1, 0) : T.p.length - T.d;
      if (boreResumable(p, t) && S.zone[t] === botZone(tn) && goodTotal(p, 'fuel') >= left + AI_TUNNEL.keepFuel && !orderBore(p, tn, [t])) return;
    }
  }
  if (T0.length >= AI_TUNNEL.most || goodTotal(p, 'fuel') < AI_TUNNEL.fuel) return;
  let army = 0;
  for (const u of S.bots) if (!u.dead && u.owner === p && isArmy(u)) army++;
  const route = (T0.some((T) => T.sup) ? null : aiTunnelSupply(p, lander, tn)) || (T0.some((T) => T.raid) || army < aiWantArmy(aiLevel(p), p, true) * AI_TUNNEL.raidArmy ? null : aiTunnelRaid(p, lander, tn));
  if (!route || goodTotal(p, 'fuel') < route.list.length + AI_TUNNEL.keepFuel) return; // (the Fuel for all of it in hand)
  if (orderBore(p, tn, route.list)) return;
  P.tunPlan = { kind: route.kind, at: S.time };
}
/** When tunneler u's tunnel is begun, the rival notes what it is for (boreStep made it: the newest of its own). */
function aiTunnelNote(p) {
  const P = S.players[p];
  if (!P.tunPlan || !S.tunnels) return;
  const T = S.tunnels.filter((x) => x.o === p).pop();
  if (!T || T.sup || T.raid) return;
  if (P.tunPlan.kind === 'raid') { T.raid = 1; P.tunRaid = { tn: T.id }; } else T.sup = 1;
  P.tunPlan = null;
}
/** A straight run of tiles from a to b (diagonals too), a and b both in. */
function aiTunnelLine(a, b) {
  const W = S.W, out = [a], ax = a % W, ay = (a / W) | 0, bx = b % W, by = (b / W) | 0, n = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
  for (let k = 1; k <= n; k++) { const t = tIdx(ax + Math.round(((bx - ax) * k) / n), ay + Math.round(((by - ay) * k) / n)); if (t !== out[out.length - 1]) out.push(t); }
  return out;
}
/** Open ground for a portal within r tiles of (x, y), the nearest to (tx, ty) first: owned by p (or anyone's: any). */
function aiTunnelEnd(p, x, y, r, tx, ty, any, zone) {
  let best = -1, bd = Infinity;
  for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++) {
    if (!inMap(i, j)) continue;
    const t = tIdx(i, j);
    if (tunEndWhy(t) || (zone !== undefined && S.zone[t] !== zone) || (!any && S.owner[t] >= 0 && S.owner[t] !== p)) continue;
    let near = 0; // (not hard against a building: room to come and go)
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inMap(i + di, j + dj) && S.bAt[tIdx(i + di, j + dj)]) near++;
    if (near > 1) continue;
    const d = dist2(i, j, tx, ty) + (gunCovers(p, t) ? 400 : 0);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}
/** A supply tunnel for the rival: to its far building whose way on foot is long, or under a foe's guns. { kind, list } or null. */
function aiTunnelSupply(p, lander, tn) {
  const z = botZone(tn), danger = dangerMap(p);
  let best = null, bs = 0;
  for (const b of S.buildings) {
    if (b.dead || !b.built || b.owner !== p || !(b.type === 'mine' || b.type === 'tap' || b.type === 'depot' || b.type === 'outpost' || BDEFS[b.type].terminal)) continue;
    const d = dist(b.x, b.y, lander.x, lander.y);
    if (d < AI_TUNNEL.minLen || d > AI_TUNNEL.maxLen) continue;
    if (S.tunnels && S.tunnels.some((T) => T.o === p && T.sup && dist2((T.p[T.p.length - 1] % S.W), (T.p[T.p.length - 1] / S.W) | 0, b.x, b.y) < 64)) continue;
    const path = findPath(lander.x, lander.y, b.x, b.y, undefined, { who: p, maxExpanded: 20000 });
    const hot = path ? path.some((t) => danger[t] & 1) : true, ratio = path ? path.length / d : 99;
    if (!hot && (!AI_TUNNEL.detour || ratio < AI_TUNNEL.detour)) continue;
    const score = (hot ? 2 : 1) * ratio;
    if (score > bs) { bs = score; best = b; }
  }
  if (!best) return null;
  const s = aiTunnelEnd(p, lander.x, lander.y, 5, best.x, best.y, false, z), e = aiTunnelEnd(p, best.x, best.y, 3, lander.x, lander.y, true);
  if (s < 0 || e < 0) return null;
  const list = aiTunnelLine(s, e);
  return list.length >= 3 && !boreWhy(p, tn, list) ? { kind: 'sup', list } : null;
}
/** A raid tunnel for the rival: from its land toward the rival's Command Base, out raidNear tiles short of it. { kind, list } or null. */
function aiTunnelRaid(p, lander, tn) {
  const q = rivalOf(p), L2 = q >= 0 ? getE(S.players[q].lander) : null;
  if (!L2 || L2.dead) return null;
  const z = botZone(tn), d = dist(lander.x, lander.y, L2.x, L2.y);
  if (d < AI_TUNNEL.raidNear + 6) return null;
  // the entrance: its own building nearest the rival's base, open ground by it
  let fwd = lander, fd = d;
  for (const b of S.buildings) if (!b.dead && b.built && b.owner === p && (b.type === 'outpost' || b.type === 'keep' || b.type === 'depot') && S.zone[tIdx(b.x, b.y)] === z) { const k = dist(b.x, b.y, L2.x, L2.y); if (k < fd) { fd = k; fwd = b; } }
  if (fd - AI_TUNNEL.raidNear > AI_TUNNEL.maxLen) return null;
  const s = aiTunnelEnd(p, fwd.x, fwd.y, 4, L2.x, L2.y, false, z);
  if (s < 0) return null;
  const f = AI_TUNNEL.raidNear / Math.max(1, dist(s % S.W, (s / S.W) | 0, L2.x, L2.y)), ex = Math.round(L2.x + ((s % S.W) - L2.x) * f), ey = Math.round(L2.y + (((s / S.W) | 0) - L2.y) * f);
  const e = aiTunnelEnd(p, clamp(ex, 0, S.W - 1), clamp(ey, 0, S.H - 1), 3, s % S.W, (s / S.W) | 0, true);
  if (e < 0) return null;
  const list = aiTunnelLine(s, e);
  return list.length >= 6 && !boreWhy(p, tn, list) ? { kind: 'raid', list } : null;
}
/** Enemy portals the rival sees within AI_TUNNEL.see tiles of its buildings: a few warbots go for each, once a minute. */
function aiPortalHunt(p) {
  if (!S.tunnels) return;
  const P = S.players[p], seen = P.portalHunt || (P.portalHunt = {}), r2 = AI_TUNNEL.see * AI_TUNNEL.see;
  for (const e of S.buildings) {
    if (e.dead || !BDEFS[e.type].portal || !foes(e.owner, p) || isWild(e.owner) || (seen[e.id] || -1e9) > S.time - 60) continue;
    if (!S.buildings.some((b) => !b.dead && b.owner === p && b.built && dist2(b.x, b.y, e.x, e.y) <= r2)) continue;
    seen[e.id] = S.time;
    sendAttack(p, e, AI_TUNNEL.hunt);
  }
  for (const k in seen) if (!(seen[k] > S.time - 600)) delete seen[k];
}

/**
 * The Architect's Maglev line (AI_MAGLEV): from its twelfth minute (Normal and up), one line from a Terminal by its
 * Command Base to its far working cluster (a Depot or Outpost `far` tiles out or more with `works` working buildings
 * round it and no Rail Station of its own there), when the haul is long and it has the line's goods with `spare` Alloy
 * and Chips besides: the home Terminal's site first, then the line (straight, else with bends round what's in the way),
 * a Generator by each end (the far one touching its Terminal, so the pods bring its Fuel) and `pods` pods. Once a line
 * runs it builds no other. Checked every `every` s. Measured in AI-vs-AI games (IDEAS.md).
 */
const AI_MAGLEV = { from: 720, every: 20, far: 24, works: 3, spare: { alloy: 30, chip: 15 }, pods: 2 };
function aiMaglev(p, me, lander) {
  const P = S.players[p], M = AI_MAGLEV;
  if (P.style !== 'tycoon' || S.difficulty === 'easy' || S.time < M.from || worldBan('magterm') || S.time - (P.lastMag || -999) < M.every) return;
  P.lastMag = S.time;
  const terms = me.filter((b) => b.type === 'magterm');
  // A line up: Generators by its ends and its pods.
  for (const [A, B] of magLines(p)) {
    for (const [T, r] of [[A, 3], [B, 1.5]]) {
      if (me.some((g) => g.type === 'generator' && dist(g.x, g.y, T.x, T.y) <= (g.built ? BDEFS.generator.burner.radius : r))) continue;
      let best = null, bd = Infinity;
      for (let j = T.y - 3; j <= T.y + 3; j++) for (let i = T.x - 3; i <= T.x + 3; i++) { const d = dist(i, j, T.x, T.y); if (d > r || d >= bd || !inMap(i, j) || !canPlace(p, 'generator', i, j, true).ok || wouldBlock(tIdx(i, j))) continue; bd = d; best = [i, j]; }
      if (best) placeSite(p, 'generator', best[0], best[1]);
    }
    const H = dist(A.x, A.y, lander.x, lander.y) <= dist(B.x, B.y, lander.x, lander.y) ? A : B; // (the pod bay at home)
    if (linePods(H).length + ((H.yard && H.yard.magpod) || 0) < M.pods) orderAtYard(H, 'magpod', M.pods - linePods(H).length);
  }
  if (magLines(p).length) return;
  const plan = P.magPlan, have = playerGoods(p);
  // The home Terminal stands: plan the line.
  if (plan) {
    const A = getE(plan.home);
    if (!A || A.dead || A.owner !== p) { P.magPlan = null; return; }
    if (!A.built || magPending(A) || A.magFrom) return;
    P.magPlan = null;
    if (placeMagLine(p, A, plan.far[0], plan.far[1], plan.bends || []).ok) return;
    // (something's in the way now: look again from this Terminal, below)
  }
  // A Terminal of its own with no line (its line couldn't go where it was planned): a line from it, if one will do.
  const idle = terms.find((t) => t.built && !magPartners(t).length && !magPending(t) && !t.magFrom && !t.magMissing);
  if (terms.length && !idle) return; // (one line: a Terminal of its own already stands or goes up)
  // The far cluster, and whether the haul pays: far enough, busy enough, no rail there, and the goods in hand.
  let best = null, bs = -Infinity;
  for (const d of me) {
    if (!d.built || (d.type !== 'depot' && d.type !== 'outpost')) continue;
    const dl = dist(d.x, d.y, lander.x, lander.y);
    if (dl < M.far || dl > MAGLEV.maxBent - 2) continue;
    const works = me.filter((c) => c.built && BDEFS[c.type].out && !BDEFS[c.type].store && dist(c.x, c.y, d.x, d.y) <= 8).length;
    if (works < M.works || me.some((s) => s.built && BDEFS[s.type].station && dist(s.x, s.y, d.x, d.y) <= 8)) continue;
    const sc = works * 4 + dl;
    if (sc > bs) { bs = sc; best = d; }
  }
  if (!best) return;
  const n = Math.ceil(dist(best.x, best.y, lander.x, lander.y)) + 4, need = magLineCost(n), T = BDEFS.magterm.cost;
  if (have.alloy < need.alloy + 2 * T.alloy + 2 * 4 + M.spare.alloy || have.chip < need.chip + 2 * T.chip + 2 * 2 + M.spare.chip || have.cement < need.cement + 2 * T.cement) return;
  // The home Terminal's spot (3 to 7 tiles from the Command Base, toward the cluster) and the far end's (by the cluster).
  const fars = [];
  for (let j = best.y - 4; j <= best.y + 4; j++) for (let i = best.x - 4; i <= best.x + 4; i++) if (inMap(i, j) && !magFarBlocked(p, i, j) && canPlace(p, 'magterm', i, j, true).ok && !wouldBlock(tIdx(i, j))) fars.push([i, j]);
  fars.sort((a, b) => dist(a[0], a[1], best.x, best.y) - dist(b[0], b[1], best.x, best.y) || a[1] - b[1] || a[0] - b[0]);
  const homes = [];
  for (let j = lander.y - 7; j <= lander.y + 7; j++) for (let i = lander.x - 7; i <= lander.x + 7; i++) {
    const dl = dist(i, j, lander.x, lander.y);
    if (dl < 3 || dl > 7 || !inMap(i, j) || !canPlace(p, 'magterm', i, j, true).ok || wouldBlock(tIdx(i, j))) continue;
    homes.push([i, j, dist(i, j, best.x, best.y)]);
  }
  homes.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
  if (idle) {
    for (const [fi, fj] of fars.slice(0, 10)) {
      const bends = !magLineCheck(p, idle, fi, fj).why ? [] : magRouteBend(p, idle, fi, fj);
      if (bends && placeMagLine(p, idle, fi, fj, bends).ok) return;
    }
    return;
  }
  for (const [hi, hj] of homes.slice(0, 6)) {
    const G = magGhost(p, hi, hj);
    for (const [fi, fj] of fars.slice(0, 8)) {
      const bends = !magLineCheck(p, G, fi, fj).why ? [] : magRouteBend(p, G, fi, fj);
      if (!bends) continue;
      const r = placeSite(p, 'magterm', hi, hj);
      if (r && r.ok !== false) P.magPlan = { home: S.bAt[tIdx(hi, hj)], far: [fi, fj], bends };
      return;
    }
  }
}

/**
 * Rail (the owner's standing ask: the rival uses what the player has, and uses it well). From AI_RAIL.from s (Normal and
 * up), a rival with a far working cluster (a Depot or Outpost AI_RAIL.far tiles or more from its Command Base, on the
 * same ground, AI_RAIL.works working buildings round it, no station or Maglev Terminal there) and the goods for it
 * (the stations, the track's Alloy and AI_RAIL.cementShare of its Cement, and AI_RAIL.spare: the rest of the track goes
 * down as Cement comes in) builds a line: a Rail Station 2 to 5 tiles from its Command Base beside one of its roads
 * (its Haulers serve it; with room under the bot limit for its trains), one touching the far Depot or Outpost (joined by conveyor), the track between them by Route
 * to's search (pathRoute, with a Ramp at each one-level cliff) and AI_RAIL.trains Freight Trains at the home station's yard (railPlan stocks the far station). Then it watches the line
 * (P.railWait: seconds its trains spent held at red signals): when they wait more than AI_RAIL.waitLoop seconds a minute
 * a train, it lays a passing loop beside the line (the straight stretch furthest from its stations and loops, AI_RAIL.loopLen
 * tiles), up to AI_RAIL.loops; still waiting with those, it doubles the line (track beside every straight stretch, and
 * a Signal every AI_RAIL.sigGap tiles of each) and runs up to AI_RAIL.most trains; waiting little, it adds a train while
 * the far station holds two loads (one more than it starts with, and one more for each loop). One line; lost, it tries again after AI_RAIL.retry s. Checked every AI_RAIL.every s.
 */
const AI_RAIL = { from: 660, every: 20, far: 18, maxLen: 90, works: 3, spare: { cement: 10, alloy: 12, chip: 4 }, cementShare: 0.3, trains: 2, most: 5,
  loopLen: 7, loops: 2, waitLoop: 8, sigGap: 10, retry: 300 };
/**
 * Long haul (the owner, Nov 29 2026: the map is built for rail, and a rival that only lays a line with goods to spare
 * never did in a war). On a Long haul shape (`haulRich`) a rival's far cluster counts from AI_RAIL_HAUL.far tiles in a
 * straight line, with AI_RAIL_HAUL.works working buildings round it and AI_RAIL_HAUL.track tiles of track or more
 * between the stations (the haul is long), and the rival budgets for the line rather than waiting for goods to spare
 * (in a war they never pile up in storage: sites and factories draw on every bit): it places the two stations at once as
 * high-priority sites (not while its Command Base is under attack) and lays the track's plan, and then, for
 * AI_RAIL_HAUL.build s at most, what the track still to be laid costs and the first trains' parts are spoken for
 * (P.railSave: aiAffordable leaves them be for anything but defences; the track is paid as the goods come in,
 * settlePlans, and the yard takes the parts). While it saves, no second of anything that costs Alloy goes up but its defences and what it is starved of, and its Bot
 * Foundry rests only with a clear lead over its rival's army (AI_RAIL_HAUL.lead: at least `min`, `more` over the rival's
 * and `times` it), never while the Command Base is under attack; while the Foundry rests, so do the Ammo Plant and Chip
 * Fab with AI_RAIL_HAUL.ammo Ammo and AI_RAIL_HAUL.chip Chips in store. The bot-limit check stands as for any line.
 */
const AI_RAIL_HAUL = { far: 13, works: 3, track: 14, build: 600, ammo: 6, chip: 6, lead: { min: 8, more: 3, times: 1.25 } };
function aiRailHaul() { const sh = SHAPE_PRESETS[(S.settings && S.settings.shape) || 0]; return !!(sh && sh.haulRich && !sh.seas); } // (not Long Haul: Seas: its long way is by sea, and its thin home land has no far cluster to lay a line to)
/**
 * Room for its trains on Long haul (aiSharp, Dec 7 2026): the Warlord in the owner's Long haul game (seed 344771) held 88
 * to 90 robots from minute 15 on, its army filling the limit, so aiRail's room check never passed and it never laid a
 * line on a 200-tile map; it made a third less than the player with twice the land. With this, the room check is passed
 * on Long haul, and while its line wants trains (fewer than AI_RAIL.trains standing and ordered at its home station),
 * its Bot Foundry makes no robot that would take their room (aiThink: 'off' at the limit, less the trains to come).
 */
function aiRailRoom(p) { return aiSharp(p) && aiRailHaul(); }
/** Is rival P saving up for a line now (P.railSave fresh)? */
function aiRailSaving(P) { return !!(P.railSave && S.time - P.railSave.at < AI_RAIL.every * 2 + 5); }
function aiRail(p, me, lander) {
  const P = S.players[p], A = AI_RAIL, haul = aiRailHaul();
  if (S.difficulty === 'easy' || S.time < A.from || aiBan(p, 'station') || botBanned(p, 'freight') || S.time - (P.lastRail || -999) < A.every) return;
  P.lastRail = S.time;
  aiRailMend(p);
  const L = P.rail;
  if (L) {
    // (Long haul: the rest of it is budgeted for, the track still to be paid and its first trains' parts, for
    // AI_RAIL_HAUL.build s at most.)
    const trains = S.bots.filter((u) => !u.dead && u.owner === p && BOTS[u.type].rail).length, left = L.line.filter((t) => !S.rail[t]).length, cars = Math.max(0, A.trains - trains);
    P.railSave = haul && (left || cars) && S.time - L.t0 < AI_RAIL_HAUL.build ? { t0: L.t0, at: S.time,
      need: { cement: Math.ceil(left * RAIL_COST.cement), alloy: Math.ceil(left * RAIL_COST.alloy) + cars * BOTS.freight.parts, chip: cars * BOTS.freight.parts } } : null;
    aiRailRun(p, L, me);
    return;
  }
  P.railSave = null;
  if (S.time < (P.railRetry || 0) || me.some((b) => BDEFS[b.type].station && !BDEFS[b.type].terminal)) return;
  // (No room under the bot limit for its trains. Long haul, aiRailRoom: a Warlord at war fills the limit with its army,
  // and in the owner's game never laid a line; there the Foundry leaves the trains their room instead.)
  if (botCount(p) + A.trains + 2 > botCap(p) && !(haul && aiRailRoom(p))) return;
  const have = playerGoods(p), hz = S.zone[tIdx(lander.x, lander.y)];
  const far = haul ? AI_RAIL_HAUL.far : A.far, works0 = haul ? AI_RAIL_HAUL.works : A.works;
  // (Not even the two stations and the spare in store: the goods check below would turn any line down, so no route is
  // looked for. This is that check with no track at all, the least a line can need.)
  if (!haul) {
    const c = BDEFS.station.cost, least = { cement: 2 * c.cement + A.spare.cement, alloy: 2 * c.alloy + A.spare.alloy, chip: A.spare.chip };
    for (const g in least) if ((have[g] || 0) < least[g]) return;
  }
  // The far cluster: busy enough, far enough by land, no station or Maglev Terminal there yet.
  let best = null, bs = -Infinity;
  for (const d of me) {
    if (!d.built || (d.type !== 'depot' && d.type !== 'outpost') || S.zone[tIdx(d.x, d.y)] !== hz) continue;
    const dl = dist(d.x, d.y, lander.x, lander.y);
    if (dl < far || dl > A.maxLen * 0.8) continue;
    if (me.some((s) => (BDEFS[s.type].station || BDEFS[s.type].magterm) && dist(s.x, s.y, d.x, d.y) <= 8)) continue;
    const works = me.filter((c) => c.built && BDEFS[c.type].out && !BDEFS[c.type].store && dist(c.x, c.y, d.x, d.y) <= 8).length;
    if (works < works0) continue;
    const sc = works * 4 + dl;
    if (sc > bs) { bs = sc; best = d; }
  }
  if (!best) return;
  // A station spot touching each end (as near the other end as can be), and the track between them.
  const spots = (b, to) => {
    const out = [];
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const i = b.x + di, j = b.y + dj;
      if (!inMap(i, j) || !canPlace(p, 'station', i, j, true).ok || wouldBlock(tIdx(i, j))) continue;
      out.push([i, j, dist(i, j, to.x, to.y)]);
    }
    return out.sort((a, c) => a[2] - c[2] || a[1] - c[1] || a[0] - c[0]);
  };
  // (Nothing may touch the Command Base: the home station goes 2 to 5 tiles from it, beside one of its roads so its
  // Haulers serve it, on the side toward the far end.)
  const hs = [];
  for (let j = lander.y - 5; j <= lander.y + 5; j++) for (let i = lander.x - 5; i <= lander.x + 5; i++) {
    const dl = dist(i, j, lander.x, lander.y);
    if (dl < 2 || dl > 5 || !inMap(i, j) || !canPlace(p, 'station', i, j, true).ok || wouldBlock(tIdx(i, j))) continue;
    const road = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([di, dj]) => inMap(i + di, j + dj) && S.road[tIdx(i + di, j + dj)] && wayOwner(tIdx(i + di, j + dj)) === p);
    if (road) hs.push([i, j, dist(i, j, best.x, best.y) + dl]);
  }
  hs.sort((a, c) => a[2] - c[2] || a[1] - c[1] || a[0] - c[0]);
  const fs = spots(best, lander);
  if (!hs.length || !fs.length) return;
  let plan = null;
  for (const [hi, hj] of hs.slice(0, 2)) {
    for (const [fi, fj] of fs.slice(0, 2)) {
      const r = pathRoute(p, 'rail', [tIdx(hi, hj)], tIdx(fi, fj));
      if (!r.tiles || r.tiles.length > A.maxLen) continue;
      plan = { hi, hj, fi, fj, tiles: r.tiles.filter((t) => t !== tIdx(hi, hj) && t !== tIdx(fi, fj)) };
      break;
    }
    if (plan) break;
  }
  if (!plan || (haul && plan.tiles.length < AI_RAIL_HAUL.track)) return;
  const n = plan.tiles.filter((t) => !S.rail[t]).length, c = BDEFS.station.cost;
  // (The stations now and the track's Alloy, a share of its Cement: the rest of the track goes down as Cement comes in,
  // settlePlans, and the trains' parts reach the yard as they come.)
  const need = { cement: 2 * c.cement + n * RAIL_COST.cement * A.cementShare + A.spare.cement, alloy: 2 * c.alloy + n * RAIL_COST.alloy + A.spare.alloy, chip: A.spare.chip };
  // (Long haul: not waiting for goods to pile up in storage, which never happens while sites and factories draw on it:
  // the stations go up at once as high-priority sites, not while its Command Base is under attack, and the rest is
  // budgeted for: see the top of aiRail.)
  if (haul) { if (P.homeCall > S.time) return; }
  else for (const g in need) if ((have[g] || 0) < need[g]) return;
  const a = placeSite(p, 'station', plan.hi, plan.hj), b = placeSite(p, 'station', plan.fi, plan.fj);
  if (!a || a.ok === false || !b || b.ok === false) {
    // (one end placed, the other refused: the lone site is called off, or it would stand with no line for the rest of
    // the game, a station of its own stopping any other try: Long haul 5 on the bench, one station at minute 15 and no line)
    for (const r of [a, b]) if (r && r.ok !== false && r.building && !r.building.built) demolish(r.building);
    return;
  }
  if (haul) for (const r of [a, b]) if (r.building) r.building.prio = 'high';
  aiLayTrack(p, plan.tiles);
  P.rail = { a: S.bAt[tIdx(plan.hi, plan.hj)], b: S.bAt[tIdx(plan.fi, plan.fj)], line: plan.tiles, t0: S.time, loops: 0, dbl: 0, w0: P.railWait || 0, wt: S.time };
}

/** Rival p lays track on `tiles` (in order: a route's), with a Ramp at each one-level cliff the way climbs. */
function aiLayTrack(p, tiles) {
  const W = S.W;
  for (let k = 1; k < tiles.length; k++) {
    const q = tiles[k - 1], t = tiles[k];
    if (Math.abs((q % W) - (t % W)) + Math.abs(((q / W) | 0) - ((t / W) | 0)) !== 1 || canStep(q, t) || stepPlan(q, t)) continue;
    if (S.terrain[q] !== T_GROUND || S.terrain[t] !== T_GROUND || Math.abs(S.elev[q] - S.elev[t]) !== 1) continue;
    const r = [t, q].find((u) => !S.rail[u] && canPlace(p, 'ramp', u % W, (u / W) | 0).ok);
    if (r !== undefined) placeSite(p, 'ramp', r % W, (r / W) | 0, null, true);
  }
  for (const t of tiles) if (!S.bAt[t] || getE(S.bAt[t]).type === 'ramp') queueRail(p, t);
  settlePlans();
}

/**
 * Rival p's track torn up by raiders (P.railCut, wreckRail): planned again, a tile at a time as it's paid for, once no
 * enemy gun or warbot is near it (re-laid under the raiders' noses it would only be torn up again).
 */
function aiRailMend(p) {
  const P = S.players[p];
  if (!P.railCut || !P.railCut.length) return;
  P.railCut = P.railCut.filter((t) => {
    if (S.rail[t] || wayPlanBy('railPlan', t, p)) return false;
    const i = t % S.W, j = (t / S.W) | 0;
    if (roadKept(p, t)) return true; // (a foe's Grader cleared it: not for now, roadKeepOff)
    if (gunCovers(p, t) || nearestEnemyBot(p, i + 0.5, j + 0.5, 7, false, false, true, armedThreat)) return true; // (later)
    if (railBlocked(p, t)) return false; // (something stands there now)
    queueRail(p, t);
    P.stats.railMend = (P.stats.railMend || 0) + 1;
    return false;
  });
  if (!P.railCut.length) delete P.railCut;
  settlePlans();
}

/** Rival p's line L, once a minute or so: its trains, and a loop, double track and Signals where its trains wait. */
function aiRailRun(p, L, me) {
  const P = S.players[p], A = AI_RAIL, a = getE(L.a), b = getE(L.b);
  if (!a || a.dead || a.owner !== p || !b || b.dead || b.owner !== p) { P.rail = null; P.railRetry = S.time + A.retry; return; }
  // (Long haul: its trains are ordered as soon as the home station stands, so the yard gathers their parts while the
  // track goes down: AI_RAIL_HAUL.)
  if (a.built && aiRailHaul()) { const n = S.bots.filter((u) => !u.dead && u.owner === p && BOTS[u.type].rail).length + ((a.yard && a.yard.freight) || 0); if (n < A.trains) orderAtYard(a, 'freight', A.trains - n); }
  // Track that didn't go down (something built in the way since): planned again where it can be.
  if (!a.built || !b.built) return;
  const gaps = L.line.filter((t) => !S.rail[t] && !wayPlanBy('railPlan', t, p));
  if (gaps.length) { for (const t of gaps) if (!railBlocked(p, t)) queueRail(p, t); return; }
  if (L.line.some((t) => !S.rail[t])) return; // (still being paid for)
  const trains = S.bots.filter((u) => !u.dead && u.owner === p && BOTS[u.type].rail).length, ordered = (a.yard && a.yard.freight) || 0;
  // How long its trains waited at red signals, a train and a minute, since the last look.
  const span = S.time - L.wt;
  if (span < 55 && trains) { if (trains + ordered < A.trains) orderAtYard(a, 'freight', A.trains - trains - ordered); return; }
  const waited = trains ? ((P.railWait || 0) - L.w0) / trains / (span / 60) : 0;
  L.w0 = P.railWait || 0; L.wt = S.time;
  L.lastWait = Math.round(waited * 10) / 10;
  const want = L.dbl ? A.most : A.trains + 1 + L.loops; // (a train more than it starts with while the far end has loads waiting; one more a loop)
  if (L.sigs && L.sigs.length) { // (double track's Signals, where its track is down)
    L.sigs = L.sigs.filter((t) => !(S.sig && S.sig[t] !== undefined) && (S.rail[t] ? toggleSignal(p, t) !== '' && !railBlocks().junc[t] && !railBlocks().plat[t] : !!S.railPlan[t]));
    if (!L.sigs.length) delete L.sigs;
  }
  if (waited > A.waitLoop) {
    if (L.loops < A.loops) { if (aiRailLoop(p, L, false)) L.loops++; return; }
    if (!L.dbl) { if (aiRailLoop(p, L, true)) L.dbl = 1; return; }
  } else if (trains + ordered < want && (b.stock && sumValues(b.stock) >= RAIL_MIN_LOAD * 2 || trains < A.trains)) orderAtYard(a, 'freight', 1);
}

/**
 * Rival p's track beside its line L (railBeside: a line beside a line joins it only at its ends): one passing loop
 * (AI_RAIL.loopLen tiles beside the straight stretch furthest from its stations and loops), or with `double` beside
 * every straight stretch it can, and a Signal every AI_RAIL.sigGap tiles along both lines. True if any was laid.
 */
function aiRailLoop(p, L, double) {
  const W = S.W, A = AI_RAIL, line = L.line, at = (i, j) => (inMap(i, j) ? tIdx(i, j) : -1);
  // The straight stretches of the line: [from, to] indices into it, at least two tiles beyond the loop's ends.
  const runs = [];
  let s = 0;
  const dirOf = (k) => line[k + 1] - line[k];
  for (let k = 1; k < line.length - 1; k++) if (dirOf(k) !== dirOf(k - 1)) { if (k - s >= 4) runs.push([s, k]); s = k; }
  if (line.length - 1 - s >= 4) runs.push([s, line.length - 1]);
  const free = (t) => t >= 0 && !S.rail[t] && !S.bAt[t] && !S.road[t] && !S.railPlan[t] && S.terrain[t] === T_GROUND && !railBlocked(p, t);
  const options = [];
  for (const [r0, r1] of runs) {
    const d = dirOf(r0), horiz = Math.abs(d) === 1;
    for (const side of [1, -1]) {
      const off = horiz ? side * W : side; // (across the line)
      const len = double ? r1 - r0 - 1 : A.loopLen;
      for (let k0 = r0 + 1; k0 + len <= r1; k0 += double ? len : 1) {
        const tiles = [];
        let ok = true;
        for (let k = k0; k < k0 + len && ok; k++) {
          const m = line[k], i = m % W, j = (m / W) | 0, c = horiz ? at(i, j + side) : at(i + side, j);
          const far = horiz ? at(i, j + 2 * side) : at(i + 2 * side, j);
          if (!free(c) || (far >= 0 && S.rail[far]) || Math.abs(S.elev[c] - S.elev[m]) > 0 || !canStep(c, m)) ok = false;
          else tiles.push(c);
        }
        if (!ok || tiles.length < 4) continue;
        // (Its ends must be ends: no track carrying on beyond them on that side.)
        const e0 = line[k0 - 1] + off, e1 = line[k0 + len] + off;
        if ((e0 >= 0 && e0 < W * S.H && S.rail[e0]) || (e1 >= 0 && e1 < W * S.H && S.rail[e1])) continue;
        const mid = k0 + len / 2, gap = Math.min(mid, line.length - 1 - mid, ...(L.at || []).map((x) => Math.abs(x - mid)));
        options.push({ tiles, mid, sc: gap, off });
      }
    }
  }
  if (!options.length) return false;
  options.sort((x, y) => y.sc - x.sc || x.mid - y.mid);
  const take = double ? options.filter((o, k) => !options.slice(0, k).some((q) => q.tiles.some((t) => o.tiles.includes(t) || Math.abs(t - o.tiles[0]) <= W + 1))) : [options[0]];
  let n = 0;
  for (const o of take) {
    for (const t of o.tiles) if (!queueRail(p, t)) n++;
    (L.at || (L.at = [])).push(o.mid);
    // (Signals along both lines, put up once the track is down: aiRailRun.)
    if (double) for (let k = A.sigGap; k < o.tiles.length - 2; k += A.sigGap) (L.sigs || (L.sigs = [])).push(o.tiles[k], o.tiles[k] - o.off);
  }
  settlePlans();
  return n > 0;
}

/**
 * A Mass Driver line (MASSDRIVER) to an island or mesa of its own: on a map of islands, mesas or canyons (aiMdMap), a
 * rival holding a fort or store on ground its robots can't walk to from home (an Outpost over a Viaduct, a landing's, a
 * Port founded by sea, a Drop Outpost), and on any other map one no road, Viaduct or ferry reaches, AI_MDRIVER.near
 * to MASSDRIVER.max tiles from its Command Base builds a Driver at home (a Generator by it). At the far end: where its
 * Workers get (the same area as home, links and all) and the ground round the foothold has mines or the like with goods
 * to send home (aiMdTwoWay), a second Driver (a Generator by it too), and the two are paired: goods both ways. Otherwise
 * a Catcher there, or a Catcher kit thrown there when its robots can't get there at all: supply one way, and the Catcher
 * is the foothold. A line to a Catcher its Workers reach is upgraded later, once mines stand round it: a Driver beside
 * the Catcher, and the home Driver pairs with it (the Catcher stays, as storage). The line supplies itself (mdPlan).
 * The Architect from AI_MDRIVER.from, the others from AI_MDRIVER.others; one line each; not on Easy. Lost, it tries
 * again after AI_MDRIVER.retry. (The owner's Mass Driver rules of Nov 28 2026: a Catcher only catches.)
 */
const AI_MDRIVER = { from: 600, others: 900, every: 20, near: 16, retry: 300, cement: 10, fuel: 12, mines: 1 };
function aiMdMap() { const sh = SHAPE_PRESETS[S.settings.shape] || {}; return !!(sh.islands || sh.sky || /Canyon/.test(sh.name || '')); }
/** Has player p goods to send home from round (x, y): AI_MDRIVER.mines or more of its mines, quarries and the like (an output and no input) there? */
function aiMdTwoWay(p, x, y) {
  const z = S.zone[tIdx(x, y)], r2 = (STATION_REACH + 3) * (STATION_REACH + 3);
  let n = 0;
  for (const b of S.buildings) {
    const d = BDEFS[b.type];
    if (b.dead || !b.built || b.owner !== p || !d.out || d.inp || d.store || S.zone[tIdx(b.x, b.y)] !== z || dist2(b.x, b.y, x, y) > r2) continue;
    if (++n >= AI_MDRIVER.mines) return true;
  }
  return false;
}
/** A Driver site for player p by foothold T, its ramp toward (x, y) (the Driver at the other end): its id, or 0. */
function aiMdFarDriver(p, T, x, y) {
  for (const [fi, fj] of aiMdFarSpots(p, T, x, y)) {
    const axis = Math.abs(x - fi) >= Math.abs(y - fj) ? 'ew' : 'ns', [i2, j2] = longTile(fi, fj, axis);
    if (!inMap(i2, j2) || dist(i2, j2, x, y) < MASSDRIVER.min || !canPlace(p, 'mdriver', fi, fj, true, axis).ok || wouldBlock(tIdx(fi, fj)) || wouldBlock(tIdx(i2, j2))) continue;
    const q = placeSite(p, 'mdriver', fi, fj, undefined, false, axis);
    if (q && q.ok !== false) return S.bAt[tIdx(fi, fj)] || 0;
  }
  return 0;
}
function aiMassDriver(p, me, lander) {
  const P = S.players[p], A = AI_MDRIVER, M = MASSDRIVER;
  if (S.difficulty === 'easy' || S.time < (P.style === 'tycoon' ? A.from : A.others) || aiBan(p, 'mdriver') || aiBan(p, 'catcher') || S.time - (P.lastMd || -999) < A.every) return;
  P.lastMd = S.time;
  const pair = P.mdPair, hz = S.zone[tIdx(lander.x, lander.y)];
  if (pair) {
    const D = getE(pair.d);
    if (!D || D.dead || D.owner !== p) { P.mdPair = null; P.mdRetry = S.time + A.retry; return; }
    // Its sites (and a kit's load) come first: High priority, back to Normal once built (sitePrio), as for a
    // megastructure's (its Alloy and Chips otherwise all went to the Foundry and the Missile programme, and the sites
    // were given up unbuilt after seven minutes on Sky islands).
    for (const b of [D, getE(pair.c), getE(pair.up), ...me.filter((g) => g.type === 'generator' && !g.built && dist(g.x, g.y, D.x, D.y) <= 3)]) if (b && !b.dead && !b.built && !b.prio) { b.prio = 'high'; b.sitePrio = 1; }
    if (D.built && D.kitPrio && !D.mdKit) { delete D.prio; delete D.kitPrio; }
    // A Generator by each Driver (a Driver fires only with power; a Catcher needs none).
    const gen = (E) => {
      if (me.some((g) => g.type === 'generator' && !g.dead && dist(g.x, g.y, E.x, E.y) <= (g.built ? BDEFS.generator.burner.radius : 3))) return;
      let best = null, bd = Infinity;
      for (let j = E.y - 3; j <= E.y + 3; j++) for (let i = E.x - 3; i <= E.x + 3; i++) { const d = dist(i, j, E.x, E.y); if (d > 3 || d >= bd || !inMap(i, j) || !canPlace(p, 'generator', i, j, true).ok || wouldBlock(tIdx(i, j))) continue; bd = d; best = [i, j]; }
      if (best) placeSite(p, 'generator', best[0], best[1]);
    };
    gen(D);
    if (!D.built) return;
    const C = pair.c ? getE(pair.c) : null, up = pair.up ? getE(pair.up) : null, aimed = mdTarget(D);
    const fuelOk = (playerGoods(p).fuel || 0) >= A.fuel;
    // The upgrade: a Driver going up beside its Catcher. Once it stands, the two Drivers are paired.
    if (up && !up.dead && up.owner === p) {
      if (up.built) { if (!setMdAim(p, D, up)) { pair.c = up.id; pair.up = 0; } else if (mdBusy(up, D)) pair.up = 0; }
      else if (fuelOk) gen(up);
      return;
    }
    if (pair.up) pair.up = 0; // (lost while it went up)
    if (aimed && BDEFS[aimed.type].mdriver && mdLinks(D).includes(aimed)) { // (a pair: mdPlan runs it)
      pair.c = aimed.id;
      if (S.zone[tIdx(aimed.x, aimed.y)] === hz && fuelOk) gen(aimed);
      return;
    }
    if (aimed && BDEFS[aimed.type].catcher) { // (one way: mdPlan runs it; a Driver beside the Catcher once it pays)
      pair.c = aimed.id;
      if (S.zone[tIdx(aimed.x, aimed.y)] === hz && fuelOk && aiSiteCount(p) < 2 && (playerGoods(p).cement || 0) >= BDEFS.mdriver.cost.cement + A.cement && aiMdTwoWay(p, aimed.x, aimed.y)) {
        const id = aiMdFarDriver(p, aimed, D.x, D.y);
        if (id) pair.up = id;
      }
      return;
    }
    if (C && !C.dead && C.owner === p) {
      if (C.built && !setMdAim(p, D, C)) return;
      if (BDEFS[C.type].mdriver && fuelOk) gen(C); // (the far Driver's Generator goes up with it)
      return;
    }
    if (D.mdKit || (S.cans || []).some((m) => m.kit && m.from === D.id)) return; // (a kit on its way)
    // No far end (or it was lost): a kit to the foothold's ground, when there's one to throw it to and it can pay.
    const T = getE(pair.to);
    if (!T || T.dead || T.owner !== p) { P.mdPair = null; P.mdRetry = S.time + A.retry; return; }
    for (const [i, j] of aiMdFarSpots(p, T, D.x, D.y)) if (!mdKitWhy(p, D, i, j)) { if (!setMdKit(p, D, i, j) && !D.prio) { D.prio = 'high'; D.kitPrio = 1; } return; }
    return;
  }
  if (S.time < (P.mdRetry || 0) || me.some((b) => b.type === 'mdriver')) return;
  // The foothold: the nearest of its own forts and stores out on ground its robots can't walk to from home, no road joining it.
  const wz = walkZones(), hw = wz[tIdx(lander.x, lander.y)], onMap = aiMdMap();
  let T = null, bt = Infinity;
  for (const b of me) {
    const d = BDEFS[b.type];
    if (!b.built || b.type === 'lander' || !(d.store || (d.mil && d.terr)) || d.mdriver || d.catcher || b.cut) continue;
    const t = tIdx(b.x, b.y), dl = dist(b.x, b.y, lander.x, lander.y);
    if (wz[t] === hw || dl < A.near || dl > M.max + 2) continue;
    if (!onMap && (S.zone[t] === hz || onHomeNet(b))) continue; // (on other maps only ground no road, Viaduct or ferry reaches)
    if (dl < bt) { bt = dl; T = b; }
  }
  if (!T) return;
  // (Its Alloy and Chips never sit in storage, so it doesn't wait to hold them: the sites ask for them as any site does.
  // Only Cement in hand, a usual site free, a Bot Foundry and Chip Fab of its own, and Fuel to spare for the Generator
  // the Driver fires by, from a Refinery or two Bio Farms: on Sky islands, seed 3, a Steward's pair stood idle for
  // minutes by a Generator with no Fuel, the colony holding 1.)
  const have = playerGoods(p), built = (t) => me.filter((b) => b.built && b.type === t).length;
  if ((have.cement || 0) < BDEFS.mdriver.cost.cement + A.cement || (have.fuel || 0) < A.fuel || aiSiteCount(p) >= 2 || !built('foundry') || !built('fab') || !(built('refinery') || built('farm') >= 2)) return;
  // The Driver's spot at home (3 to 9 tiles from the Command Base, nearest the foothold), its axis toward it.
  const axis = Math.abs(T.x - lander.x) >= Math.abs(T.y - lander.y) ? 'ew' : 'ns';
  const homes = [];
  for (let j = lander.y - 9; j <= lander.y + 9; j++) for (let i = lander.x - 9; i <= lander.x + 9; i++) {
    const dl = dist(i, j, lander.x, lander.y);
    if (dl < 3 || dl > 9 || !inMap(i, j) || S.zone[tIdx(i, j)] !== hz) continue;
    const dt = dist(i, j, T.x, T.y);
    if (dt < M.min + 2 || dt > M.max - 4) continue;
    homes.push([i, j, dt]);
  }
  homes.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
  for (const [i, j] of homes) {
    const [i2, j2] = longTile(i, j, axis);
    if (!inMap(i2, j2) || !canPlace(p, 'mdriver', i, j, true, axis).ok || wouldBlock(tIdx(i, j)) || wouldBlock(tIdx(i2, j2))) continue;
    const fars = aiMdFarSpots(p, T, i, j);
    if (!fars.length) continue;
    const r = placeSite(p, 'mdriver', i, j, undefined, false, axis);
    if (!r || r.ok === false) return;
    P.mdPair = { d: S.bAt[tIdx(i, j)], to: T.id, c: 0, up: 0 };
    // Where its Workers and Haulers get to the foothold (a Viaduct, a ferry line: the same area as home, links and
    // all): a second Driver there when that ground has goods to send home, else a Catcher; otherwise a kit, thrown
    // once the Driver stands.
    if (S.zone[tIdx(T.x, T.y)] === hz) {
      if (aiMdTwoWay(p, T.x, T.y)) P.mdPair.c = aiMdFarDriver(p, T, i, j);
      if (!P.mdPair.c) for (const [fi, fj] of fars) {
        if (!canPlace(p, 'catcher', fi, fj, true).ok || wouldBlock(tIdx(fi, fj))) continue;
        const q = placeSite(p, 'catcher', fi, fj);
        if (q && q.ok !== false) { P.mdPair.c = S.bAt[tIdx(fi, fj)]; break; }
      }
    }
    return;
  }
}

/** Spots by foothold T (2 to 5 tiles off, on its ground) for a Catcher, a kit or a far Driver, MASSDRIVER.min + 1 to max - 1 tiles from (x, y): nearest T first. */
function aiMdFarSpots(p, T, x, y) {
  const M = MASSDRIVER, z = S.zone[tIdx(T.x, T.y)], out = [];
  for (let j = T.y - 5; j <= T.y + 5; j++) for (let i = T.x - 5; i <= T.x + 5; i++) {
    if (!inMap(i, j)) continue;
    const d = dist(i, j, T.x, T.y), dd = dist(i, j, x, y), t = tIdx(i, j);
    if (d < 2 || d > 5 || dd < M.min + 1 || dd > M.max - 1 || S.zone[t] !== z || !mdKitGround(p, i, j) || wouldBlock(t)) continue;
    out.push([i, j, d]);
  }
  out.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
  return out.slice(0, 12);
}

/** Uplinks: the nearest free Uplink player p can't walk to (across water or a canyon), to cross toward; or null. */
function aiCrossTarget(p, home) {
  const L = getE(S.players[p].lander);
  if (S.grave && L && arbHolder() !== p) { const C = S.grave.core, x = L.x <= C.x0 ? C.x0 : L.x >= C.x1 ? C.x1 : L.x, y = L.y <= C.y0 ? C.y0 : L.y >= C.y1 ? C.y1 : L.y, z = S.zone[tIdx(x, y)]; if (z >= 0 && z !== home) return { x, y }; } // (The Graveyard: span the gaps to the Arbiter first: the relay tile nearest our base, so both colonies aim alike)
  if (S.terr && L) return ttyCross(p, home, L); // (Territories: a relay mast across it)
  if (S.victory !== 'uplinks' || !S.uplinks || !L) return null;
  let best = null, bd = Infinity;
  for (const u of S.uplinks) {
    const z = S.zone[tIdx(u.x, u.y)];
    if (u.owner >= 0 || z === home || z < 0) continue;
    const d = dist2(u.x, u.y, L.x, L.y);
    if (d < bd) { bd = d; best = u; }
  }
  return best;
}

/**
 * Player q's home ground if it is a fortress (Three Mesas, Plateaus and The Redoubt's hill): the area on its Command Base's level round it (open ground, joined
 * without a ramp), when no more than six ramp tiles lead off it (a mesa or plateau: one, two or three ramps two lanes
 * wide) and it is big enough to hold a colony. A mask of its tiles, or null.
 */
function fortressHome(q) {
  const L = getE(S.players[q] && S.players[q].lander), SH = SHAPE_PRESETS[(S.settings && S.settings.shape) || 0] || {};
  if (!L || L.dead || !(SH.mesas || SH.plateau || SH.fort)) return null; // (the maps built round them: elsewhere a few ramps are just the lie of the land)
  if (SH.fort && q !== 0) return null; // (The Redoubt: only the hill, player 0's; the edge sites are open ground)
  const W = S.W, N = W * S.H, t0 = tIdx(L.x, L.y), lv = S.elev[t0], mask = new Uint8Array(N), list = [t0];
  mask[t0] = 1;
  for (let h = 0; h < list.length; h++) {
    const t = list[h], i = t % W;
    for (const u of [i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W]) {
      if (u < 0 || u >= N || mask[u] || S.terrain[u] !== T_GROUND || S.elev[u] !== lv) continue;
      mask[u] = 1; list.push(u);
    }
    if (list.length > N / 3) return null; // (half the planet: open country, not a fortress)
  }
  const exits = new Set(); // (the ramp tiles that lead off it: a ramp sits on the lower tile of its step)
  for (const t of list) {
    const i = t % W;
    for (const u of [i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W]) {
      if (u < 0 || u >= N || mask[u] || S.terrain[u] !== T_GROUND || Math.abs(S.elev[u] - lv) !== 1) continue;
      if (S.ramp[u] && S.elev[u] < lv) exits.add(u);
      else if (S.ramp[t] && S.elev[u] > lv) exits.add(t);
    }
  }
  return exits.size <= (SH.fort ? 14 : 6) && list.length >= 60 ? mask : null; // (The Redoubt's hill: three or four ramps, two or three lanes each)
}

/**
 * The enemy can be walked to, but its home ground is a fortress (fortressHome): from midgame, with the goods to
 * spare, a Viaduct from a clifftop of ours straight onto that ground, out of its guns' reach, so an attack doesn't
 * have to come up the one ramp they hold. One at a time, and no more than two standing onto the same fortress.
 */
function aiFortressSpan(p, home, E) {
  const P = S.players[p];
  if (S.time < AI_FORTRESS_SPAN_AT || S.buildings.some((v) => !v.dead && v.owner === p && v.type === 'viaduct' && !v.built)) return;
  const mask = fortressHome(E.owner);
  if (!mask) return;
  const L = getE(P.lander);
  if (L && mask[tIdx(L.x, L.y)]) return; // (our own Command Base on it: an ally's, or a shared plateau)
  const onto = S.buildings.filter((v) => !v.dead && v.owner === p && v.type === 'viaduct' && v.far && mask[tIdx(v.x, v.y)]).length;
  if (onto >= 2) return;
  const via = aiViaductSpot(p, home, E, mask);
  if (!via) return;
  const cost = viaductCost(via.a % S.W, (via.a / S.W) | 0, via.b % S.W, (via.b / S.W) | 0);
  // (Only with the goods to spare: the colony and its army come first.)
  const have = spendable(p);
  for (const g in cost) if ((have[g] || 0) < cost[g] * 2 + 10) return;
  placeViaduct(p, via.a % S.W, (via.a / S.W) | 0, via.b % S.W, (via.b / S.W) | 0);
}

/**
 * The best Viaduct for player p to put up toward enemy base E: from a clifftop tile of ours (in
 * our border, where our bots go) straight across lower ground to a clifftop in another area, as
 * close to the enemy as possible, and short. Far ends inside our border come first. {a, b, owned} or null.
 * With `onto` (a mask: a rival's fortress), to a clifftop on it instead, never into its guns' reach.
 */
function aiViaductSpot(p, home, E, onto) {
  const W = S.W, N = W * S.H, lost = S.players[p].viaLost || {};
  let best = null, bs = Infinity;
  for (let a = 0; a < N; a++) {
    if (S.owner[a] !== p || S.zone[a] !== home || S.terrain[a] !== T_GROUND || S.bAt[a] || S.res[a] || S.ramp[a]) continue;
    const ai = a % W, aj = (a / W) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      // Only from a rim: the next tile drops away.
      if (!inMap(ai + di, aj + dj)) continue;
      const n1 = tIdx(ai + di, aj + dj);
      if (S.terrain[n1] === T_GROUND && S.elev[n1] >= S.elev[a]) continue;
      for (let k = VIA_MIN; k <= VIA_MAX; k++) {
        const bi = ai + di * k, bj = aj + dj * k;
        if (!inMap(bi, bj)) break;
        const b = tIdx(bi, bj);
        if (S.terrain[b] !== T_GROUND || (onto ? !onto[b] : S.zone[b] === home || S.zone[b] < 0) || Math.abs(S.elev[b] - S.elev[a]) > VIA_RISE) continue;
        if (onto && (gunCovers(p, b) || gunCovers(p, a))) break;
        if (viaductBlocked(p, ai, aj, bi, bj)) continue;
        if (dist(bi, bj, E.x, E.y) > dist(ai, aj, E.x, E.y) - 2) break; // only spans that bring us closer
        const owned = S.owner[b] === p;
        // Not into the enemy's guns (they'd shoot it down as soon as it's up), nor where one was just knocked down.
        const shot = (gunCovers(p, b) ? 18 : 0) + (gunCovers(p, a) ? 10 : 0) + (lost[a] && S.time - lost[a] < 240 ? 25 : 0);
        const sc = dist(bi, bj, E.x, E.y) + k * 0.8 - (owned ? 20 : 0) + shot;
        if (sc < bs && canPlace(p, 'viaduct', ai, aj, true).ok) { bs = sc; best = { a, b, owned }; }
        break; // the first clifftop across is the one
      }
    }
  }
  return best;
}

/** From how long (s) into a game a rival walls off The Narrows' shelf roads out on no-one's land too (aiWalls). */
const AI_SHELF_WALLS = 480;

/**
 * The Narrows and The Vale (Normal and Hard): once a narrow way through on our side (S.choke: on The Narrows the mouth of a
 * shelf road, the top of its ramp; on The Vale the narrow gate in our own ridge; in older saves a channel through the crags)
 * is inside our border, or for a shelf road on no-one's land after a while (AI_SHELF_WALLS), wall it off, with a Gate where
 * our own bots still get through it to the middle of the map (see aiWallGate: an existing Gate, our road through it, or the
 * middle tile), and put back any piece the enemy breaks.
 * A mouth no Gate would keep open is left alone: a Wall on the one tile that leads on, and the Gate on a spur beside
 * it, shut the colony's own warbots in. On The Spine, its flank crossings instead (aiSpineWalls).
 * Cement for the colony comes first.
 */
function aiWalls(p) {
  const cp = chokePass() || spineFlanks();
  if (!cp || !warOn() || (S.difficulty === 'easy' && !aiStyle(p).walls) || S.time < 240) return;
  const P = S.players[p], L = getE(P.lander);
  if (!L) return;
  if (cp.open) { aiSpineWalls(p, cp); return; }
  const bottom = L.y > S.H / 2;
  // Each mouth on our side, once it's inside our border. (The neck's lanes and hill, S.chokeWide, are too wide: never walled.)
  const mouths = cp.mouths.map((m) => m.filter((t) => (((t / S.W) | 0) > S.H / 2) === bottom && S.terrain[t] === T_GROUND)).filter((m) => m.length);
  // (A mouth with every piece in place is looked at again twice a minute, in case it's one that was walled shut.)
  const recheck = S.time - (P.gateChk || -99) > 30;
  if (recheck) P.gateChk = S.time;
  // (The Vale's wide gate is never walled, but it is a way round the narrow one: aiWallGate's walk from home stops at it.
  // Our narrow gate is ours to wall once our land reaches it, all of it or a part, as a Wall goes anywhere our robots walk.)
  const wide = (S.chokeWide || []).flatMap((ts) => (bottom ? ts : ts.map((t) => S.W * S.H - 1 - t))), ours = (tiles) => (S.vale ? tiles.some((t) => S.owner[t] === p) && !tiles.some((t) => S.owner[t] >= 0 && S.owner[t] !== p) : !tiles.some((t) => S.owner[t] !== p));
  for (const tiles of mouths) {
    // (A shelf road's mouth lies well out from the base: from AI_SHELF_WALLS s on, no-one's land will do too.)
    const free = S.chokeWide && !S.vale && S.time >= AI_SHELF_WALLS;
    if (!(free ? !tiles.some((t) => S.owner[t] !== p && S.owner[t] >= 0) : ours(tiles)) || (!recheck && tiles.every((t) => S.bAt[t]))) continue;
    if (!recheck && spendable(p).cement < BDEFS.wall.cost.cement + 10) return; // (nothing to place yet: no need to walk the ground)
    const others = mouths.filter((m) => m !== tiles).flat().concat(wide);
    const gate = aiWallGate(p, L, tiles, others, bottom, false);
    if (gate < 0) {
      // Shut by a Wall of our own (a save from before the Gate was checked): the piece that stands in the way comes
      // down, and a Gate goes there next time.
      const w = aiWallGate(p, L, tiles, others, bottom, true);
      if (w >= 0) demolish(getE(S.bAt[w]));
      continue;
    }
    for (const t of tiles) {
      if (S.bAt[t]) continue;
      const kind = t === gate || S.road[t] || S.plan[t] ? 'gate' : 'wall';
      if (spendable(p).cement < BDEFS[kind].cost.cement + 10) return;
      const i = t % S.W, j = (t / S.W) | 0;
      if (canPlace(p, kind, i, j).ok) placeSite(p, kind, i, j);
    }
  }
}

/**
 * The Spine (spineShape): its two flank crossings on each side, the ways a raid comes round the range: the inner tile
 * of each high pass's one-tile neck, and each bore's portal (no Wall goes inside the tunnel). Each is one tile, and
 * the tunnel beyond it is the bore in its column (a high pass tops out at the rival's bore). The wide pass is not one:
 * it is held with the usual defences. { open: true, mouths: [tile, ...] } (both sides), or null off The Spine.
 */
function spineFlanks() {
  const sp = S.spine;
  if (!sp || !sp.neck || !sp.bore || !sp.mouths || !sp.mouths[2] || !sp.mouths[2].length) return null;
  const N = S.W * S.H, neck = sp.neck.find((t) => ((t / S.W) | 0) === Math.floor(S.H / 2) + 1), portal = sp.mouths[2][0];
  if (neck == null) return null;
  return { open: true, mouths: [neck, N - 1 - neck, portal, N - 1 - portal] };
}

/** How long (s) after our army was last in a flank crossing's tunnel its mouth keeps a Gate, not a Wall (aiSpineWalls). */
const AI_SPINE_GATE = 180;

/**
 * The Spine (aiWalls, Normal and Hard): player p shuts its own side's flank crossings (spineFlanks) with a Wall on
 * the mouth tile, out on no-one's land too (a Wall goes anywhere our bots can walk). A crossing our own army goes
 * through to attack (warbots of ours in its tunnel in the last AI_SPINE_GATE s) gets a Gate instead: a Wall of ours
 * there comes down, and the Gate goes up once the Alloy is in storage. A piece the enemy breaks is put back.
 * Cement for the colony comes first.
 */
function aiSpineWalls(p, cp) {
  const P = S.players[p], W = S.W, half = S.H / 2, use = P.spineUse || (P.spineUse = {});
  const L = getE(P.lander), bottom = L.y > half;
  for (const t of cp.mouths) {
    if ((((t / W) | 0) > half) !== bottom || (S.owner[t] >= 0 && S.owner[t] !== p)) continue;
    const i = t % W, j = (t / W) | 0;
    if (S.bots.some((u) => !u.dead && u.owner === p && isArmy(u) && Math.floor(u.x) === i && S.spine.bore.includes(tIdx(i, Math.floor(u.y))))) use[t] = S.time;
    const gate = use[t] !== undefined && S.time - use[t] < AI_SPINE_GATE, b = S.bAt[t] ? getE(S.bAt[t]) : null;
    if (b) { if (gate && b.owner === p && b.type === 'wall' && b.built) demolish(b); continue; }
    const kind = gate || S.road[t] || S.plan[t] || (S.rail && S.rail[t]) ? 'gate' : 'wall'; // (across a road or track: a Gate, as a wall line gets)
    if (spendable(p).cement < BDEFS[kind].cost.cement + 10) return;
    if (canPlace(p, kind, i, j).ok) placeSite(p, kind, i, j);
  }
}

/**
 * The tile of a mouth (`tiles`: a shelf road's or a channel's) for player p's Gate: one its bots can walk to from the Command Base (L)
 * without going through any mouth (`others`: the other mouths on its side), and from which, with a Wall on every
 * other free tile of this mouth (road tiles get Gates), they get on across the middle line of the map. A Gate already
 * standing comes first, then our road through the mouth, then the middle tile and outwards. -1 if there is none:
 * then the mouth isn't walled. With `walls`, the Wall of ours that stands on such a tile instead (or -1).
 */
function aiWallGate(p, L, tiles, others, bottom, walls) {
  const W = S.W, at = (t) => getE(S.bAt[t]);
  const isGate = (t) => !!at(t) && at(t).type === 'gate';
  // The ground our bots reach without going through a mouth.
  const home = new Uint8Array(W * S.H);
  for (const t of others) home[t] = 1;
  for (const t of tiles) home[t] = 1;
  // (The Narrows' lanes and The Vale's wide gate stay open: only our own half counts as home ground there, or it would run round through the
  // lanes into the shelf road from its far end.)
  const m0 = Math.floor(S.H / 2) * W, far = S.chokeWide ? [bottom ? 0 : m0, bottom ? m0 : W * S.H] : null;
  if (far) home.fill(1, far[0], far[1]);
  aiFlood(p, L.y * W + L.x, home, bottom);
  if (far) home.fill(0, far[0], far[1]);
  const mid = (tiles.length - 1) / 2;
  const order = tiles.map((t, k) => ({ t, s: isGate(t) ? -2 : S.road[t] || S.plan[t] ? -1 : Math.abs(k - mid) })).sort((a, b) => a.s - b.s || a.t - b.t);
  for (const { t } of order) {
    if (walls ? !(at(t) && at(t).owner === p && at(t).type === 'wall') : S.bAt[t] && !isGate(t)) continue;
    const i = t % W;
    if (![i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W].some((u) => u >= 0 && home[u] === 2 && canStep(u, t))) continue;
    // On from there: not back over the home ground, nor through the tiles that get Walls.
    const seen = home.slice();
    for (const u of tiles) seen[u] = u !== t && !S.bAt[u] && !S.road[u] && !S.plan[u] ? 1 : 0;
    if (aiFlood(p, t, seen, bottom, true)) return t;
  }
  return -1;
}

/**
 * Flood out from tile `from` over the ground player p's bots can walk (stepping as they do, and through the
 * buildings that let them pass: their own Gates and Outposts), marking it 2 in `seen`; tiles already set there are
 * closed. True if the flood gets across the middle line of the map (to the far half from a base in the `bottom` half);
 * with `early`, it stops as soon as it does.
 */
function aiFlood(p, from, seen, bottom, early) {
  const W = S.W, N = W * S.H, mid = Math.floor(S.H / 2) * W, q = [from];
  const step = (a, b) => {
    if (b < 0 || b >= N || seen[b] || !walkable(b) || !canStep(a, b) || (S.bAt[b] && !passTile(b, p))) return;
    seen[b] = 2;
    q.push(b);
  };
  let across = false;
  seen[from] = 2;
  for (let h = 0; h < q.length; h++) {
    const a = q[h], i = a % W;
    if (bottom ? a < mid : a >= mid) { across = true; if (early) return true; }
    if (i > 0) step(a, a - 1);
    if (i < W - 1) step(a, a + 1);
    step(a, a - W);
    step(a, a + W);
  }
  return across;
}

/*
 * Megastructures (megaOn), late in the game. AI_MEGA: `lanceAt` s in, a rival in a Nuclear race with a Reactor and
 * Uranium to feed it (a Mine on a deposit, or `uranium` in hand) chooses, once, between the Lance of Corvane and the
 * nukes (aiMegaPick, kept in P.megaPick); with the Lance it builds no Nuclear Silo, puts the Lance up within reach of
 * its Reactor, and fires it along the line that takes the most of its enemies' (aiLanceAim, at least `worth`). From
 * `domeAt` s (sooner once a foe's Lance is going up), a rival threatened from afar (a foe with a Lance, a Missile or
 * Nuclear Silo, an Airfield or bombers) puts up a Shield Dome by a Generator near its Command Base. Either goes up once it
 * has half its cost in hand (aiHalfway), the site filling as the rest comes in.
 */
const AI_MEGA = { lanceAt: 900, domeAt: 1020, cityAt: 720, liftAt: 900, heraldLift: 1140, uranium: 4, worth: 6, think: 5, look: 20, reactorAt: 780, uReach: 3,
  liftSpare: 60, liftKeep: 40, liftShort: { alloy: 15, chip: 8 }, liftWorth: 4, ambush: 6,
  gupAt: 1320, gupGuard: 6, gupJam: 45 };

/*
 * How many megastructures a rival builds (the owner's rule, Nov 2026): at most AI_MEGA_CAP.weapons weapon and
 * AI_MEGA_CAP.total in all. Each kind of megastructure is a 'weapon' (the Lance; the nukes count as one too: the choice
 * between them, P.megaPick), a 'main' project (Arrival City, the Orbital Lift) or a 'shield' (the Shield Dome, put up in
 * answer to a threat: it never counts). A doctrine's main project is AI_MEGA_MAIN: Arrival City for the Architect and
 * the Steward, the Orbital Lift for the Warden (relief from above) and for the Herald once a game runs past
 * AI_MEGA.heraldLift s (robots on demand), none for the Salvager (it waits at other colonies' Lifts instead:
 * aiLiftAmbush); in Domination every doctrine's is Arrival City. A megastructure added later takes a kind here and fits
 * under the cap.
 */
const AI_MEGA_CAP = { weapons: 1, total: 2 };
const AI_MEGA_KIND = { lance: 'weapon', nukesilo: 'weapon', sunder: 'weapon', dome: 'shield', city: 'main', lift: 'main', gup: 'main', atmos: 'main' };
const AI_MEGA_MAIN = { tycoon: 'city', turtle: 'lift', balanced: 'city', raider: null, rusher: 'lift' };

/** Rival p's megastructure projects so far: { weapons, total, has: the kinds of each type it has or has chosen }. */
function aiMegaProjects(p) {
  const P = S.players[p], types = new Set();
  if (P.megaPick) types.add(P.megaPick === 'nuke' ? 'nukesilo' : P.megaPick);
  for (const b of S.buildings) if (!b.dead && b.owner === p && AI_MEGA_KIND[b.type] && AI_MEGA_KIND[b.type] !== 'shield' && (BDEFS[b.type].mega || P.megaPick)) types.add(b.type);
  let weapons = 0, total = 0;
  for (const t of types) { if (AI_MEGA_KIND[t] === 'weapon') weapons++; total++; }
  // (the Lance or the nukes is one choice: one weapon, however it's built)
  if (weapons > 1) { total -= weapons - 1; weapons = 1; }
  return { weapons, total, has: types };
}
/** May rival p start a megastructure project of `kind` ('weapon', 'main' or 'shield') under AI_MEGA_CAP? */
function aiMegaRoom(p, kind) {
  if (kind === 'shield') return true;
  const n = aiMegaProjects(p);
  return n.total < AI_MEGA_CAP.total && (kind !== 'weapon' || n.weapons < AI_MEGA_CAP.weapons);
}
/**
 * Rival p's main megastructure project ('city', 'lift', 'gup' or null): its doctrine's, or Arrival City for anyone in
 * Domination; with the Great Uplink win on (gupWinOn) the Steward's is the Great Uplink (it believes the arks are only late).
 */
function aiMegaMain(p) { const st = S.players[p].style; return st === 'balanced' && gupWinOn() ? 'gup' : S.victory === 'domination' ? 'city' : st === 'balanced' && aiAtmosHome() ? 'atmos' : AI_MEGA_MAIN[st] || null; }

/**
 * A nuclear missile that is really fired (Dec 23 2026; aiSharp, in a Nuclear race). In 48 bench games up to 75 minutes
 * long no rival ever fired one. Its Mine dug one deposit (three Uranium) and it looked for no other, so its Silo stood
 * minutes, or half an hour, at three of the six Enriched Uranium a missile takes; and the Silo stood by its Command Base,
 * 105 to 130 tiles from the enemy's, with a missile that flies NUKE.range (40). Now it digs until it has `want` Uranium in
 * hand and in reach of its Mines (aiUranium, a site of its own), its Bot Foundry leaves the Silo and its missile the
 * Alloy and Chips for `rest` s each while its army holds (`hold` of the enemy's), and with the missile finished it moves
 * the Silo, as a player can, to its own land within `reach` tiles of the enemy's Command Base and `clear` of its forts
 * (aiNukeForward), and fires (aiFireNuke). (A Silo built out there took 12 minutes and more to supply, one load at a time
 * over 80 tiles, and the front had moved by then.) Its foe sees it coming: the missile is announced when it is finished,
 * and again NUKE.flight s before it lands.
 */
const AI_NUKE = { from: 600, claim: 15, want: 12, reach: 39, look: 5, clear: 7, hold: 0.9, rest: 150, site: 900, siloAt: 2, wait: 900, slow: 210, fortGap: 20, step: 4, score: 20, march: 10, forts: 10 };
/** Can a nuclear missile of p's ever land on a foe's Command Base in this game? (Not in an endless dust storm, nor with every one of them under a cave roof.) */
function aiNukeFly(p) {
  if (!nukeOn() || S.nukesOff || (modOn('dust') && !ringShape())) return false;
  return !S.cave || S.players.some((Q) => { const L = !Q.out && !Q.absent && foes(Q.id, p) && !isWild(Q.id) ? getE(Q.lander) : null; return !!L && !L.dead && !caveAt(L.x + 0.5, L.y + 0.5); });
}
/** All of p's Uranium, counted in Uranium (an Enriched one is two): in storage, on its way, in its Reactor and in its Nuclear Silo (a finished missile's too). */
function aiUraniumAll(p, me) {
  let n = 0;
  for (const b of me) { const q = b.stock || {}, w = b.inc || {}; n += (q.uranium || 0) + (w.uranium || 0) + 2 * ((q.fissile || 0) + (w.fissile || 0)) + (b.armed && BDEFS[b.type].nukeSilo ? AI_NUKE.want : 0); }
  return n;
}
/** Is p (aiSharp) finishing a Nuclear Silo or its missile, so its Bot Foundry leaves the Alloy and Chips to it? */
function aiNukeSaving(p, me, army) {
  const P = S.players[p];
  if (!aiSharp(p) || !aiNukeFly(p) || S.time < AI_NUKE.from || P.homeCall > S.time) return false;
  const silo = me.find((b) => BDEFS[b.type].nukeSilo && !b.moveFrom);
  if (!silo || silo.armed || army < aiArmyOf(rivalOf(p)) * AI_NUKE.hold) return false;
  const need = silo.built ? NUKE.parts : BDEFS.nukesilo.cost;
  if ((!silo.built && silo.unlinked) || !['alloy', 'chip'].some((g) => (silo.stock[g] || 0) < need[g])) return false;
  const key = silo.id * 2 + (silo.built ? 1 : 0);
  if (!P.nukeSave || P.nukeSave.key !== key) P.nukeSave = { key, t: S.time };
  return S.time - P.nukeSave.t < AI_NUKE.rest;
}
/** Would fort b of its enemy's, taken, put p's finished missile in reach (AI_NUKE)? Its marches and raids go for those first. */
function aiNukeSeeks(p, b) {
  const P = S.players[p];
  if (!P.nukeReady || S.time - P.nukeReady.t > AI_NUKE.wait || P.nukeSeek === undefined || S.time - P.nukeSeek > 3 * AI_NUKE.look || b.type === 'lander' || !landFort(BDEFS[b.type])) return false;
  const foe = rivalOf(p), eb = foe >= 0 ? getE(S.players[foe].lander) : null;
  return !!eb && !caveAt(eb.x + 0.5, eb.y + 0.5) && b.owner === foe && dist2(b.x, b.y, eb.x, eb.y) <= AI_NUKE.reach * AI_NUKE.reach;
}
/**
 * No land in reach for its finished missile (AI_NUKE): an Outpost out there on no one's ground, for its Silo to move up
 * to, by the nearest of p's own forts; with none to be had yet, one AI_NUKE.step tiles or more nearer to the enemy's
 * Command Base than its nearest fort is, and so on from there. None within 11 tiles of an enemy fort.
 */
function aiNukeFort(p, me, eb) {
  const P = S.players[p], N = P.nukeReady; // (N.n: the Outposts put up for this missile)
  if (!N || (N.n || 0) >= AI_NUKE.forts || S.time - (P.nukeFortT ?? -999) < AI_NUKE.fortGap || me.some((b) => !b.built && b.nukeFort) || !aiAffordable(p, 'outpost')) return;
  P.nukeFortT = S.time;
  const own = me.filter((b) => b.built && landFort(BDEFS[b.type])).map((b) => ({ b, d: dist(b.x, b.y, eb.x, eb.y) })).sort((x, y) => x.d - y.d || x.b.id - y.b.id);
  if (!own.length) return;
  const foe = S.buildings.filter((b) => !b.dead && b.owner >= 0 && foes(b.owner, p) && (BDEFS[b.type].mil || DEFENCE_TYPES.has(b.type)));
  const R = AI_NUKE.reach + 3, zone = S.zone[tIdx(eb.x, eb.y)], shy = aiNukeShy(p), r = BUILD_REACH + 2, seen = new Set();
  let best = null, bs = Infinity;
  for (const { b, d } of own.slice(0, 6)) for (let j = Math.max(0, b.y - r); j <= Math.min(S.H - 1, b.y + r); j++) for (let i = Math.max(0, b.x - r); i <= Math.min(S.W - 1, b.x + r); i++) {
    const t = tIdx(i, j);
    if (seen.has(t)) continue; seen.add(t);
    if (S.owner[t] >= 0 || S.bAt[t] || S.zone[t] !== zone) continue;
    const e = dist(i, j, eb.x, eb.y), sc = e <= R ? 0 : e - R; // (its land in reach, or the nearest to it)
    if (sc >= bs || (e > R && e > own[0].d - AI_NUKE.step)) continue;
    if (foe.some((c) => dist2(c.x, c.y, i, j) < 11 * 11) || shy(i, j) || !canPlace(p, 'outpost', i, j).ok) continue;
    bs = sc; best = [i, j];
  }
  if (!best) return;
  const q = placeSite(p, 'outpost', best[0], best[1]);
  if (q && q.ok && q.building) { N.n = (N.n || 0) + 1; q.building.prio = 'high'; q.building.sitePrio = 1; q.building.nukeFort = 1; }
  else if (siteCount(p) >= MAX_SITES) P.nukeSlot = S.time;
}
/** Where p sends no Worker for its missile: past their walk (aiOverreach), under the enemy's guns, where its robots were shot down, or a spot it gave up lately. */
function aiNukeShy(p) {
  const no = (S.players[p].avoid || []).filter((q) => q.until > S.time);
  return (i, j) => gunCovers(p, tIdx(i, j)) || aiOverreach(p, i, j, AI_WALK.giveUp) || dangerAt(p, i, j) || no.some((q) => dist2(q.x, q.y, i, j) < (q.r2 || 12));
}
/** The foe p's missile is for: its rival, or another foe whose Command Base its Silo (or the site it moves to) has in reach while the rival's is not. */
function aiNukeFoe(p, silo) {
  const at = (silo.moving && getE(silo.moving)) || silo, q0 = rivalOf(p), R2 = NUKE.range * NUKE.range;
  // (how far off q's Command Base is, squared; Infinity where no missile can hit it: not its own any more, or under a cave roof)
  const far = (q) => { const Q = S.players[q], L = Q && !Q.out && !Q.absent && foes(q, p) && !isWild(q) ? getE(Q.lander) : null; return L && !L.dead && L.owner === q && !caveAt(L.x + 0.5, L.y + 0.5) ? dist2(at.x, at.y, L.x, L.y) : Infinity; };
  const d0 = far(q0);
  if (d0 <= R2) return q0;
  let best = -1, bd = Infinity;
  for (let q = 0; q < S.players.length; q++) { const d = far(q); if (d < bd) { bd = d; best = q; } }
  if (best >= 0 && (bd <= R2 || d0 === Infinity)) return best; // (another in reach; or its rival's can't be hit at all: the nearest that can)
  if (q0 >= 0 && foes(q0, p)) return q0;
  for (let q = 0; q < S.players.length; q++) { const Q = S.players[q]; if (!Q.out && !Q.absent && foes(q, p) && !isWild(q)) return q; } // (its rival is on its own side: a teammate that leads on land or Uplinks, or a Mandate Array's hold)
  return -1; // (nobody it may fire at)
}
/** Is b the new site of a Nuclear Silo on the move that aiNukeForward looks after (it calls the move off by itself)? Not once the old Silo is lost or has fired. */
function aiNukeSite(p, b) {
  if (!b.moveFrom || b.type !== 'nukesilo' || !aiSharp(p) || !aiNukeFly(p)) return false;
  const o = getE(b.moveFrom);
  return !!o && !o.dead && !!o.armed;
}
/** p's (aiSharp) finished nuclear missile out of reach of its rival's Command Base: its Silo moves up to land of its own that is in reach (AI_NUKE). */
function aiNukeForward(p, me) {
  const P = S.players[p];
  if (S.time - (P.nukeLook ?? -999) < AI_NUKE.look) return;
  const silo = me.find((b) => BDEFS[b.type].nukeSilo && b.built && b.armed && !b.dead);
  if (!silo) return;
  const foe = aiNukeFoe(p, silo), eb = foe >= 0 ? getE(S.players[foe].lander) : null;
  if (!eb || eb.dead || !foes(foe, p) || caveAt(eb.x + 0.5, eb.y + 0.5)) return;
  P.nukeLook = S.time;
  const R = AI_NUKE.reach, R2 = R * R, s0 = silo.moving ? getE(silo.moving) : null;
  if (dist2(silo.x, silo.y, eb.x, eb.y) <= NUKE.range * NUKE.range) return;
  const forts = S.buildings.filter((b) => !b.dead && b.owner >= 0 && foes(b.owner, p) && (BDEFS[b.type].mil || DEFENCE_TYPES.has(b.type)) && dist2(b.x, b.y, eb.x, eb.y) <= (R + 12) ** 2);
  const near = (i, j) => { let d = 12 * 12; for (const b of forts) d = Math.min(d, dist2(i, j, b.x, b.y)); return Math.sqrt(d); };
  if (s0 && !s0.dead) { // (on its way; the land lost meanwhile, or no Worker there in AI_NUKE.slow s: another spot)
    const w = s0.builder ? getE(s0.builder) : null, coming = !!w && !w.dead && !!w.task && w.task.type === 'build' && w.task.site === s0.id;
    const late = S.time - s0.born > AI_NUKE.slow * (s0.progress > 0 || coming ? 2 : 1);
    if (late) P.avoid = (P.avoid || []).filter((q) => q.until > S.time).concat([{ x: s0.x, y: s0.y, until: S.time + 300 }]);
    if (late || S.owner[tIdx(s0.x, s0.y)] !== p || near(s0.x, s0.y) < AI_NUKE.clear - 2) cancelMove(silo);
    return;
  }
  const shy = aiNukeShy(p);
  let best = null, bs = -Infinity;
  for (let j = Math.max(0, eb.y - R); j <= Math.min(S.H - 1, eb.y + R); j++) for (let i = Math.max(0, eb.x - R); i <= Math.min(S.W - 1, eb.x + R); i++) {
    if (S.owner[tIdx(i, j)] !== p || S.bAt[tIdx(i, j)] || dist2(i, j, eb.x, eb.y) > R2) continue;
    const n = near(i, j); if (n < AI_NUKE.clear || shy(i, j)) continue;
    const sc = n + dist(i, j, eb.x, eb.y) * 0.3 - dist(i, j, silo.x, silo.y) * 0.1;
    if (sc > bs && canPlace(p, 'nukesilo', i, j).ok && !wouldBlock(tIdx(i, j))) { bs = sc; best = [i, j]; }
  }
  if (!best) { P.nukeSeek = S.time; aiNukeFort(p, me, eb); return; }
  const r = startMove(p, silo, best[0], best[1]);
  if (r.ok) { r.building.prio = 'high'; r.building.sitePrio = 1; }
  else if (siteCount(p) >= MAX_SITES) P.nukeSlot = S.time; // (the next place free is kept for it)
}

/**
 * Uranium for the late game (a Nuclear race): from AI_MEGA.reactorAt s in, a rival with no Ore Mine on a Uranium
 * deposit and none in hand puts one on the deposit nearest its Command Base that it can build by (its own land, or
 * within AI_MEGA.uReach tiles of it: an Outpost goes up first to claim it), every AI_MEGA.look s while it finds none.
 * The Mine digs the Uranium first; the Reactor then comes in its plan (in a Nuclear race a key building), and with it
 * the late choice of the Lance or the nukes (aiMegaPick). Before, a rival only got a Reactor when an early Mine
 * happened to reach a deposit, and in most games none did: the choice almost never came up.
 */
function aiUranium(p, me, lander, canBuild) {
  const sharp = aiSharp(p) && aiNukeFly(p);
  if (!nukeOn() || S.mode === 'colony' || S.time < (sharp ? AI_NUKE.from : AI_MEGA.reactorAt) || !lander) return;
  const P = S.players[p];
  const mines = me.filter((b) => b.type === 'mine' && reachableRes(b.x, b.y, BDEFS.mine.radius, R_URANIUM) > 0), dug = new Set(), open = (t) => !sharp || ((S.owner[t] < 0 || S.owner[t] === p) && !gunCovers(p, t)); // (`open`: what a Mine's Worker may dig)
  if (!sharp && (mines.length || goodTotal(p, 'uranium') + goodTotal(p, 'fissile') >= 2)) return;
  if (!canBuild || S.time - (P.uLook ?? -999) < AI_MEGA.look) return;
  if (sharp) { // (AI_NUKE: until a missile's worth is in hand or in reach of its Mines, one new Mine at a time)
    if (P.megaPick === 'lance' || P.megaPick === 'sunder' ? mines.length || goodTotal(p, 'uranium') + goodTotal(p, 'fissile') >= 2 : mines.some((b) => !b.built)) return;
    let u = aiUraniumAll(p, me);
    const r = BDEFS.mine.radius;
    for (const b of mines) for (let j = b.y - r; j <= b.y + r; j++) for (let i = b.x - r; i <= b.x + r; i++) if (inMap(i, j)) { const t = tIdx(i, j); if (S.res[t] === R_URANIUM && S.amt[t] > 0 && dist2(i, j, b.x, b.y) <= r * r + 0.3 && !dug.has(t)) { dug.add(t); if (open(t)) u += S.amt[t]; } }
    if (P.megaPick !== 'lance' && P.megaPick !== 'sunder') for (const b of mines) if (b.built && !b.staff && !b.prio) b.prio = 'high'; // (one stood 17 minutes without a Worker)
    if (u >= AI_NUKE.want || (P.oreLow && mines.length)) return; // (while its Ore runs dry, one Uranium Mine at a time)
  }
  P.uLook = S.time;
  const no = sharp ? aiNukeShy(p) : () => false; // (where it would only be given up again)
  const zone = S.zone[tIdx(lander.x, lander.y)], R = BDEFS.mine.radius;
  let best = null, bd = Infinity, claim = null, cd = Infinity;
  for (let t = 0, N = S.W * S.H; t < N; t++) {
    if (S.res[t] !== R_URANIUM || !(S.amt[t] > 0) || dug.has(t) || !open(t)) continue;
    const ui = t % S.W, uj = (t / S.W) | 0;
    for (let j = uj - R; j <= uj + R; j++) for (let i = ui - R; i <= ui + R; i++) {
      if (!inMap(i, j) || S.zone[tIdx(i, j)] !== zone) continue;
      const d = dist2(i, j, lander.x, lander.y);
      if (S.owner[tIdx(i, j)] === p) { if (d < bd && canPlace(p, 'mine', i, j).ok && reachableRes(i, j, R, R_URANIUM) > 0 && !no(i, j)) { bd = d; best = [i, j]; } }
      else if (S.owner[tIdx(i, j)] < 0 && d < cd && !no(i, j)) { cd = d; claim = [i, j]; }
    }
  }
  const first = (r) => { if (sharp && r && r.ok && r.building) { r.building.prio = 'high'; r.building.sitePrio = 1; r.building.uDig = 1; } else if (sharp && siteCount(p) >= MAX_SITES) P.nukeSlot = S.time; }; // (AI_NUKE)
  const back = best;
  if (sharp && best && claim && Math.sqrt(cd) + AI_NUKE.claim < Math.sqrt(bd)) best = null; // (AI_NUKE: one near home that wants an Outpost before one far out on land it took, with no road there)
  if (best) { if (aiAffordable(p, 'mine')) first(placeSite(p, 'mine', best[0], best[1])); return; }
  // None on its land: an Outpost by the nearest deposit no one holds, when its land comes close (a short walk).
  if (!claim || !aiAffordable(p, 'outpost') || me.some((b) => !b.built && b.type === 'outpost' && (!sharp || b.uDig))) return;
  for (let r = 1; r <= AI_MEGA.uReach + 3; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
    const i = claim[0] + di, j = claim[1] + dj;
    if (inMap(i, j) && canPlace(p, 'outpost', i, j).ok && !no(i, j)) { first(placeSite(p, 'outpost', i, j)); return; }
  }
  if (sharp && back && aiAffordable(p, 'mine')) first(placeSite(p, 'mine', back[0], back[1])); // (no Outpost can go up there)
}
/*
 * Titanium and Plate for the rivals (the Titanium switch, advOn: js/titanium.js, js/plate.js). No bonus: the same map,
 * hour (ADV.at), costs, sites and Barracks as a player's. Commander and up, in a war. From AI_TI.from s it knows its own
 * spot (P.ti.t: the Titanium on its home ground nearest its Command Base and at least AI_TI.own nearer to it than to any
 * foe's), and an Outpost that would take it in is worth more (AI_TI.score, aiSearchSpot). Once settled (AI_TI.smelters
 * Smelters, an army of AI_TI.army or more, its Bot Foundry up, not under attack: aiLabCalm) it puts a Mine there: on its
 * own land, or else an Outpost by the spot first, or a Mine on no one's ground where none fits; never under an enemy gun
 * or farther than its Workers walk (aiNukeShy). A Mine lost there is tried once more after AI_TI.retry s, then no more.
 * One site at a time (P.ti.site), and none of its usual ones (a Warlord's are always taken; with all MAX_SITES taken the next
 * place free is kept for it: P.nukeSlot). Its few goods come first (aiTiFirst): behind everything else it was 3 to 6 minutes building.
 * Then one Plate Mill, in its plan like its Refit Works (aiMillWant), by a Smelter if there's room, stopping at
 * PLATE.rival Plate. Its site comes behind everything on High for the first AI_TI.behind s, then only behind the Foundry;
 * it rests with the Ammo Plant while Alloy is spoken for (aiThink). Plate goes on in a Barracks (plate.js), so with
 * AI_TI.plate in store and no Barracks it asks for one by its front (P.barWant, as aiCarriers does); each Barracks keeps
 * AI_TI.keep to spare (a supply order), robots on the way to a post pass a store that is AI_TI.by tiles or less out of the
 * way, and robots in its other garrisons go for theirs (aiPlateUp); who marches out of its Command Base puts it on there, as
 * a player's robots do (suitUp, js/sim.js).
 * A Mine that reaches Titanium and no Ore (aiTiMine) is no Ore Mine to anything that counts them, and an Ore Mine is
 * never put where it would reach Titanium if there is anywhere else (AI_TI.off): or it would run short of Ore.
 * No Machine Parts, and it sets out to take no one's Titanium.
 */
const AI_TI = { from: 600, smelters: 2, army: 12, every: 20, own: 0.15, score: 8, off: 20, retry: 300, tries: 2, plate: 8, behind: 60, fit: 5, away: 1 / 3, by: 12, keep: 4, again: 90, mill: 1200 };
function aiTiOn(p) { return advOn() && !S.mission && aiRides(p); }
/** Is b an Ore Mine (or the site of one) that reaches Titanium and no Ore, or holds the last of it? Told by the ground, so one it took counts too. */
function aiTiMine(b) {
  if (b.type !== 'mine' || !advOn()) return false;
  const R = BDEFS.mine.radius;
  return reachableRes(b.x, b.y, R, R_ORE) === 0 && ((b.stock.titanium || 0) >= 1 || reachableRes(b.x, b.y, R, R_TITANIUM) > 0);
}
/** Rival p's own Titanium: the tile it goes for, or -1. (Straight lines: which spot is whose shows from the map.) */
function aiTiSpot(p, lander) {
  const zone = S.zone[tIdx(lander.x, lander.y)];
  let best = -1, bd = Infinity;
  for (const o of tiSpots()) {
    const t = o.ts.find((u) => S.zone[u] === zone);
    if (t === undefined) continue;
    const i = t % S.W, j = (t / S.W) | 0, d = dist(i, j, lander.x, lander.y);
    if (d >= bd) continue;
    let mine = true;
    for (const Q of S.players) {
      const L = Q.id !== p && !Q.out && !Q.absent && !isWild(Q.id) ? getE(Q.lander) : null;
      if (L && !L.dead && dist(i, j, L.x, L.y) * (foes(Q.id, p) ? 1 - AI_TI.own : 1) < d) { mine = false; break; }
    }
    if (mine) { best = t; bd = d; }
  }
  return best;
}
/** Is rival p settled enough to put a Titanium Mine up (AI_TI)? */
function aiTiReady(p, me) {
  let smelt = 0, foundry = false;
  for (const b of me) if (b.built) { if (b.type === 'smelter') smelt++; else if (b.type === 'foundry') foundry = true; }
  return foundry && smelt >= AI_TI.smelters && aiArmyOf(p) >= AI_TI.army && aiLabCalm(p);
}
/** Does rival p want its Plate Mill put up now? (aiThink adds it to the plan.) */
function aiMillWant(p, me) {
  if (!aiTiOn(p) || S.time < ADV.at || me.some((b) => b.type === 'platemill')) return false;
  if (goodTotal(p, 'titanium') < BDEFS.platemill.inp.titanium && !me.some((b) => b.built && aiTiMine(b))) return false;
  if (aiRailSaving(S.players[p]) || aiLabSaving(p, aiArmyOf(p))) return false; // (its Alloy is spoken for)
  return me.some((b) => b.type === 'foundry' && b.built) && aiLabCalm(p); // (no saving up for it: put up when its Cement lies in store, aiThink)
}
/**
 * Its Plate Mill's site, half its Alloy in, only waits for the last goods, mostly Chips: it is not called off for that
 * (after 420 s, whenever one good stood at zero, it was, and begun again from nothing by the next look: 3 to 7 minutes
 * lost). One that can't be finished is, as before: on ground it lost, with no road to storage, under an enemy gun, or not up
 * after AI_TI.mill s. (aiThink asks only while all its places for sites are taken, and calls a site off only if a good it
 * lacks stands at zero in store: with some there, or a place to spare, it stays wherever it is.)
 */
function aiMillStays(p, b) {
  const t = tIdx(b.x, b.y);
  return (b.stock.alloy || 0) >= siteCost(b).alloy / 2 && !b.unlinked && S.owner[t] === p && S.time - b.born < AI_TI.mill && !gunCovers(p, t);
}
/**
 * Its bare robots on the way to a post, new from the Bot Foundry or home from a march, pass by Plate that lies in store:
 * the Foundry stands by the Command Base and the posts at the front, so they walked past it and stood there bare while the
 * Mill had stopped at its limit. Not to a post just hit nor to a Bunker (it shoots only with robots in it, and Plate is no
 * use in there), and nobody while it is called home. One who came back without any (shot at on the way, the last one gone)
 * is let be for AI_TI.again s from when it set out (u.plT): it was sent again five seconds later, over and over.
 * Those waiting in Outposts, Keeps or its Command Base go for it too, on the trip a player's
 * robots at rest make (plate.js: task refill, plate: 1), and back into a garrison. Every AI_TI.fit s; AI_TI.away of its
 * army at most at once and half of any garrison, never the last one there or its home guard, nobody while it is called
 * home. (Most of its robots wait in Outposts, not in a Barracks: measured Dec 24 2026 in four long games without this,
 * Plate lay in store while its marches set off with 1 to 4 plated robots of 9 to 23, once with 8 of 14.)
 */
function aiPlateUp(p) {
  const P = S.players[p], T = P.ti;
  if (!T || S.time < (T.fit || 0)) return;
  T.fit = S.time + AI_TI.fit;
  if (P.homeCall > S.time || P.muster || !(tickTotal(p, 'plate') >= 1)) return;
  const at = plateStores(p);
  if (!at.length) return;
  let army = 0, off = 0;
  for (const u of S.bots) if (!u.dead && u.owner === p && isArmy(u)) { army++; if (u.task && u.task.plate) off++; }
  // (No post is weaker for these, so they are not held to a share of the army.)
  for (const u of S.bots) {
    if (u.dead || u.owner !== p || u.inside || u.grp || !u.task || u.task.type !== 'garrison' || !plateBare(u) || S.time - (u.plT ?? -999) < AI_TI.again || u.fight || u.trr || u.ride >= 0 || !agFree(u) || !plateCalm(u)) continue;
    const g = getE(u.task.bld);
    if (!g || g.type === 'lander' || BDEFS[g.type].bunker || S.time - (g.lastHit ?? -99) < PLATE.calm || (g.type === 'barracks' && (g.stock.plate || 0) >= 1)) continue; // (needed there now, or it puts Plate on there)
    let s = null, d = AI_TI.by;
    for (const q of at) {
      const a = dist(u.x, u.y, q.b.x, q.b.y), e = a + dist(q.b.x, q.b.y, g.x, g.y) - dist(u.x, u.y, g.x, g.y);
      if (q.n >= 1 && a <= PLATE.far && e <= d && q.z === S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))]) { d = e; s = q; }
    }
    if (!s || plateFoe(p, u.x, u.y)) continue;
    s.n--;
    cancelTask(u);
    u.resume = null; u.path = null; u.plT = S.time;
    u.task = { type: 'refill', bld: s.b.id, plate: 1 };
  }
  let left = Math.floor(army * AI_TI.away) - off;
  for (const b of S.buildings) {
    if (left < 1) return;
    if (b.dead || b.owner !== p || !b.built || !BDEFS[b.type].mil || BDEFS[b.type].bunker || b.type === 'barracks' || S.time - (b.lastHit ?? -99) < PLATE.calm) continue;
    let some = Math.min(Math.ceil(b.garrison.length / 2), b.garrison.length - Math.max(1, keepAt(b)), left);
    for (const id of some > 0 ? b.garrison.slice() : []) {
      if (some < 1) break;
      const u = getE(id);
      if (!u || u.dead || (u.task && u.task.type !== 'garrison') || !plateBare(u) || S.time - (u.plT ?? -999) < AI_TI.again || !plateCalm(u) || !freeToGo(u, b)) continue;
      let s = null, d = PLATE.far * PLATE.far;
      for (const q of at) { const e = dist2(b.x, b.y, q.b.x, q.b.y); if (q.n >= 1 && q.z === S.zone[tIdx(b.x, b.y)] && e <= d) { d = e; s = q; } }
      if (!s) break; // (none within its walk, or none left)
      s.n--; some--; left--;
      exitBuilding(u);
      u.resume = null; u.path = null; u.plT = S.time;
      u.task = { type: 'refill', bld: s.b.id, plate: 1 };
    }
  }
}
/** Rival p's Titanium Mine, and its Barracks for the Plate (AI_TI): each look, after its plan. */
function aiTitanium(p, me, lander, counts, few) {
  if (!aiTiOn(p) || S.time < AI_TI.from || !lander) return;
  const P = S.players[p], T = P.ti || (P.ti = { t: -1, look: -999, id: 0, site: 0, n: 0, wait: 0, fit: 0 });
  aiPlateUp(p);
  if (S.time - T.look < AI_TI.every) return;
  T.look = S.time;
  const mine = T.id ? getE(T.id) : null;
  if (T.id && (!mine || mine.dead || mine.owner !== p)) { // (gone: given up, shot or taken; with Titanium left there, one more try)
    T.id = 0;
    T.wait = S.time + AI_TI.retry;
  }
  const now = T.site ? getE(T.site) : null;
  if (!now || now.dead || now.owner !== p || now.built) T.site = 0;
  // (Its Mill's site waits behind the Foundry for Alloy and Chips, which never lie in store, for so long and no longer.
  // Built, it is served first: 1 Alloy makes 3 Plate, and behind the Foundry it had none for two minutes in three.)
  const mill = few ? null : me.find((b) => b.type === 'platemill' && !b.prio);
  if (mill && (mill.built || S.time - mill.born >= AI_TI.behind) && aiLabCalm(p)) mill.prio = 'high';
  T.t = aiTiSpot(p, lander);
  // A supply order of Plate for each Barracks (as a player sets one): some lies there for the robots of the garrisons round
  // it, which stand too far from its other stores on a long map.
  if (me.some((b) => b.type === 'platemill' && b.built)) for (const b of me) if (b.type === 'barracks' && b.built && !garKeep(b, 'plate')) setKeep(b, 'plate', AI_TI.keep);
  // Plate in store and nowhere to put it on: a Barracks by its fort nearest the foe.
  const foeL = getE(S.players[rivalOf(p)] && S.players[rivalOf(p)].lander);
  if (foeL && !foeL.dead && !(counts.barracks || 0) && (playerGoods(p).plate || 0) >= AI_TI.plate && !(P.barWant && S.time < P.barWant.until)) {
    let front = null, fd = Infinity;
    for (const b of me) {
      if (!b.built || !landFort(BDEFS[b.type]) || S.zone[tIdx(b.x, b.y)] !== homeZone(p) || gunCovers(p, tIdx(b.x, b.y))) continue;
      const d = dist2(b.x, b.y, foeL.x, foeL.y);
      if (d < fd || (d === fd && b.id < front.id)) { fd = d; front = b; }
    }
    if (front) P.barWant = { x: front.x, y: front.y, until: S.time + AI_BARRACKS.hold, n: 1, want: 0, room: 0 };
  }
  if (T.t < 0 || S.time < ADV.at || S.time < T.wait || T.n >= AI_TI.tries || few || T.site || me.some(aiTiMine) || !aiTiReady(p, me)) return;
  if (siteCount(p) >= MAX_SITES) { P.nukeSlot = S.time; return; } // (the next place free is kept for it, as for its Uranium Mine: aiThink)
  const ti = T.t % S.W, tj = (T.t / S.W) | 0, R = BDEFS.mine.radius, zone = S.zone[T.t], shy = aiNukeShy(p);
  // The best tile for its Mine: its own land, the nearer home the better, off any Ore (it digs the Titanium first).
  let best = null, bs = -Infinity, open = null, os = -Infinity;
  for (let j = tj - R; j <= tj + R; j++) for (let i = ti - R; i <= ti + R; i++) {
    if (!inMap(i, j) || dist2(i, j, ti, tj) > R * R + 0.3 || S.zone[tIdx(i, j)] !== zone) continue;
    const own = S.owner[tIdx(i, j)] === p, sc = -dist(i, j, lander.x, lander.y) - (reachableRes(i, j, R, R_ORE) ? 6 : 0);
    if (sc <= (own ? bs : os) || S.fert[tIdx(i, j)] || shy(i, j) || !canPlace(p, 'mine', i, j).ok) continue;
    if (own) { bs = sc; best = [i, j]; } else { os = sc; open = [i, j]; }
  }
  const dig = (at) => {
    if (!aiAffordable(p, 'mine')) return;
    const q = placeSite(p, 'mine', at[0], at[1]);
    if (q && q.ok && q.building) { T.id = T.site = q.building.id; T.n++; aiTiFirst(q.building); }
  };
  if (best) { dig(best); return; }
  if (me.some((b) => b.type === 'outpost' && !b.built && dist2(b.x, b.y, ti, tj) <= TITANIUM.post ** 2)) return; // (its Outpost there is on its way)
  // None on its land: an Outpost whose land takes the spot in.
  let post = null, ps = -Infinity;
  const K = TITANIUM.post;
  for (let j = tj - K; j <= tj + K; j++) for (let i = ti - K; i <= ti + K; i++) {
    if (!inMap(i, j) || dist2(i, j, ti, tj) > K * K || S.zone[tIdx(i, j)] !== zone) continue;
    const sc = -dist(i, j, lander.x, lander.y) - dist(i, j, ti, tj);
    if (sc <= ps || S.fert[tIdx(i, j)] || !canPlace(p, 'outpost', i, j).ok || shy(i, j)) continue;
    ps = sc; post = [i, j];
  }
  if (post) {
    const q = aiAffordable(p, 'outpost') ? placeSite(p, 'outpost', post[0], post[1]) : null;
    if (q && q.ok && q.building) { T.site = q.building.id; aiTiFirst(q.building); }
    return;
  }
  if (open) dig(open);
}
/** The site b of its Titanium Mine, or of the Outpost for it: High until it is built, as a player would set it. */
function aiTiFirst(b) { b.prio = 'high'; b.sitePrio = 1; }

/** How each doctrine leans between the Lance (more) and the nukes (less): the Architect builds, the Herald strikes. */
const AI_MEGA_LEAN = { tycoon: 2, turtle: 1, balanced: 0, raider: -1, rusher: -2 };

/**
 * The Lance or the nukes, for rival p (decided once, deterministically: P.megaPick, with the reasons in P.megaWhy):
 * its doctrine's lean (AI_MEGA_LEAN), plus a point for the Lance when its enemy's buildings lie strung out (the best line
 * through them, as wide as the Lance's core, hits two or more buildings more than the best blast), a point for the nukes when they're bunched (the
 * other way round), a point for the Lance when the enemy has a Shield Dome (it swallows a nuke whole; a Lance line can
 * pass beside it, or knock it down and come again), and a point for the Lance when Uranium is scarce (a nuke takes 12, a
 * Lance shot 2). More than 0: the Lance; otherwise the nukes. (A nuke's fallout, RAD, isn't weighed: it slows the enemy's
 * rebuilding where it lands, and slows this rival's own march in to capture as much; a Lance shot leaves none.)
 */
function aiMegaPick(p) {
  const P = S.players[p], enemy = rivalOf(p), L = getE(P.lander);
  let score = AI_MEGA_LEAN[P.style] || 0;
  const why = [`doctrine ${score >= 0 ? '+' : ''}${score}`];
  const theirs = S.buildings.filter((b) => !b.dead && b.built && b.owner === enemy && !fogHid(b) && !BDEFS[b.type].barrier);
  let blast = 0, line = 0;
  const R2 = NUKE.radius * NUKE.radius;
  for (const c of theirs) {
    let n = 0;
    for (const b of theirs) if (dist2(b.x, b.y, c.x, c.y) <= R2) n++;
    blast = Math.max(blast, n);
    if (!L) continue;
    const dx = c.x - L.x, dy = c.y - L.y, len = dhypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    let m = 0;
    for (const b of theirs) { const fx = b.x - L.x, fy = b.y - L.y; if (fx * ux + fy * uy > 0 && Math.abs(fx * uy - fy * ux) < LANCE.width / 2 + 0.5) m++; } // (its core: what it wrecks)
    line = Math.max(line, m);
  }
  if (line >= blast + 2) { score++; why.push('strung out +1'); } else if (blast >= line + 2) { score--; why.push('bunched -1'); }
  if (S.buildings.some((b) => !b.dead && b.owner === enemy && !fogHid(b) && BDEFS[b.type].dome)) { score++; why.push('enemy Dome +1'); }
  if (goodTotal(p, 'uranium') + 2 * goodTotal(p, 'fissile') < 12 && !S.buildings.some((b) => !b.dead && b.owner === p && b.type === 'mine' && reachableRes(b.x, b.y, BDEFS.mine.radius, R_URANIUM) > 0)) { score++; why.push('little Uranium +1'); }
  P.megaWhy = `${why.join(', ')} = ${score} (line ${line}, blast ${blast})`;
  // (The Lance only with half its cost in hand, the owner's call of Nov 22 2026: chosen without it, 28 rivals in 160
  // games gave up their Silo for a Lance none of them ever placed. Short of it: no choice yet, and the Nuclear Silo
  // plan goes on; once a Silo stands or is going up, the nukes it is.)
  if (S.nukesOff) return aiHalfway(p, 'lance') ? 'lance' : null; // (nukes switched off in the hidden menu)
  if (score > 0 && !aiHalfway(p, 'lance')) return S.buildings.some((b) => !b.dead && b.owner === p && b.type === 'nukesilo') ? 'nuke' : null;
  return score > 0 ? 'lance' : 'nuke';
}

/** Does p have a Reactor and Uranium to feed it (a Mine on a deposit, or AI_MEGA.uranium in hand)? */
function aiUraniumFed(p, me) {
  return me.some((b) => b.built && b.type === 'reactor') && (goodTotal(p, 'uranium') + 2 * goodTotal(p, 'fissile') >= AI_MEGA.uranium ||
    me.some((b) => b.built && b.type === 'mine' && reachableRes(b.x, b.y, BDEFS.mine.radius, R_URANIUM) > 0));
}

/** Rival p's megastructures, each think: the choice, the Lance and its aim, the Dome. */
function aiMega(p, me, lander, canBuild) {
  if (!megaOn() || S.mode === 'colony') return;
  const P = S.players[p];
  // The Warden's other answer: the Sundering Ray, when the Murmur dig toward it (aiSunder: its own pick, build and use).
  aiSunder(p, me, lander, canBuild);
  // The choice, once it has a Reactor fed with Uranium, late in the game.
  if (!P.megaPick && nukeOn() && S.time >= AI_MEGA.lanceAt && aiUraniumFed(p, me) && !aiBan(p, 'lance') && aiMegaRoom(p, 'weapon') && S.time - (P.megaTry ?? -999) >= AI_MEGA.look) {
    P.megaTry = S.time; // (no choice yet, short of the Lance's half: looked at again every AI_MEGA.look s)
    const k = aiMegaPick(p);
    if (k) P.megaPick = k;
  }
  aiCity(p, me, lander, canBuild);
  aiLift(p, me, lander, canBuild);
  aiLiftAmbush(p);
  aiGup(p, me, lander, canBuild);
  aiMandate(p, me, lander, canBuild);
  aiDeep(p, me, lander, canBuild);
  aiAtmos(p, me, lander, canBuild);
  const lance = me.find((b) => b.type === 'lance');
  // Its Lance: within reach of a Reactor of its own; with no room by one, on open ground near its Command Base, and a
  // Reactor goes up beside it once it stands (a search every AI_MEGA.look s while it finds none).
  if (P.megaPick === 'lance' && !lance && canBuild && aiHalfway(p, 'lance') && S.time - (P.lanceLook ?? -999) >= AI_MEGA.look) {
    P.lanceLook = S.time;
    const Rs = me.filter((b) => b.built && b.type === 'reactor');
    const spot = aiMegaSpot(p, 'lance', Rs, LANCE.reach, lander, 1) || aiMegaSpot(p, 'lance', [lander], 12, lander, 1);
    if (spot) placeSite(p, 'lance', spot[0], spot[1]);
  }
  // Having chosen the Lance over the nukes, it charges on its Reactor when one is in reach (Use Reactor: faster, and the
  // Uranium has no nuke to go to).
  if (lance && lance.built) lance.lUseR = P.megaPick === 'lance';
  if (lance && lance.built && P.megaPick === 'lance' && !lanceReactor(lance) && megaGens(lance, LANCE.reach).length < LANCE.gens && canBuild && nukeOn() &&
    !me.some((b) => !b.built && b.type === 'reactor') && aiAffordable(p, 'reactor') && S.time - (P.lanceLook ?? -999) >= AI_MEGA.look) {
    P.lanceLook = S.time;
    const spot = aiMegaSpot(p, 'reactor', [lance], LANCE.reach, lander, -1);
    if (spot) placeSite(p, 'reactor', spot[0], spot[1]);
  }
  if (lance && lance.built && S.time - (P.lanceT || -99) >= AI_MEGA.think) { P.lanceT = S.time; aiLanceAim(p, lance); }
  // The Dome: threatened from afar, late in the game (or by a Lance at any time), and within its means.
  const foeHas = (f) => S.buildings.some((b) => !b.dead && b.owner >= 0 && foes(b.owner, p) && !isWild(b.owner) && f(b));
  const lanceUp = foeHas((b) => BDEFS[b.type].lance);
  if (!me.some((b) => b.type === 'dome') && canBuild && (lanceUp || S.time >= AI_MEGA.domeAt) && aiHalfway(p, 'dome')) {
    const threat = lanceUp || foeHas((b) => BDEFS[b.type].missile || BDEFS[b.type].nukeSilo || BDEFS[b.type].airfield) ||
      S.bots.some((u) => !u.dead && foes(u.owner, p) && BOTS[u.type].bomber);
    const gens = me.filter((b) => b.built && b.type === 'generator');
    if (threat && !gens.length) {
      // (no Generator yet to power one: a Generator by the Command Base first, unless one is going up)
      if (!me.some((b) => b.type === 'generator') && aiAffordable(p, 'generator')) {
        const g = aiFindSpot(p, 'generator', lander) || (() => { for (let r = 3; r <= 7; r++) for (let j = lander.y - r; j <= lander.y + r; j++) for (let i = lander.x - r; i <= lander.x + r; i++) if (Math.max(Math.abs(i - lander.x), Math.abs(j - lander.y)) === r && inMap(i, j) && canPlace(p, 'generator', i, j).ok) return { x: i, y: j }; return null; })();
        if (g) placeSite(p, 'generator', g.x, g.y);
      }
      return;
    }
    const spot = threat && aiMegaSpot(p, 'dome', gens, DOME.reach, lander);
    if (spot) placeSite(p, 'dome', spot[0], spot[1]);
  }
}

/*
 * The Deep Core (DEEP), for any rival: it never counts against its two megastructures (it has no AI_MEGA_KIND). Once a
 * game is DEEP.aiAt s in (20 minutes since the owner's call of Nov 22 2026; it was 30 and waited for its last Ore Mine to
 * run dry, and 13 Cores were placed in 160 games, none finished), with half its Cement and Crystal in hand it puts one up by a Generator (or Reactor) near its Command Base, or near
 * the Base with a Generator going up beside it, the goods of both first. Built, before dusk on a night the Core has called the Murmur for (b.dcCall), its spare warbots rally to
 * it (P.deepRally), called back at dawn. (The Salvager goes for foes' stage-3 Cores: see the marches.)
 */
function aiDeep(p, me, lander, canBuild) {
  const P = S.players[p], core = me.find((b) => BDEFS[b.type].deepcore);
  if (core) {
    if (!core.built && !core.prio) { core.prio = 'high'; core.sitePrio = 1; }
    // (no power in reach of it: a Generator goes up beside it, its goods first)
    if (!deepReactor(core) && !me.some((g) => g.type === 'generator' && footDist(core, g.x + 0.5, g.y + 0.5) <= DEEP.reach + 0.5) && aiAffordable(p, 'generator') && S.time - (P.deepLook ?? -999) >= AI_MEGA.look / 4) {
      P.deepLook = S.time;
      const g = aiMegaSpot(p, 'generator', [core], DEEP.reach, lander, 0), r = g && placeSite(p, 'generator', g[0], g[1]);
      if (r && r.ok) { r.building.prio = 'high'; r.building.sitePrio = 1; }
    }
    if (core.built) aiDeepGuard(p, core);
    return;
  }
  if (P.deepRally) { recallRally(P.deepRally); P.deepRally = 0; }
  if (!canBuild || !lander || S.time < DEEP.aiAt || worldBan('deepcore') || megaBlocked(p, 'deepcore')) return;
  // (half its Cement and Crystal in hand: its Alloy and Chips never pile up, going into warbots as made, so the site
  // waits for those and gets them first, as Arrival City's does)
  const have = playerGoods(p), c = BDEFS.deepcore.cost;
  if (have.cement < c.cement / 2 || have.crystal < c.crystal / 2 || S.time - (P.deepLook ?? -999) < AI_MEGA.look || !aiMegaSpare(p, 'deepcore')) return;
  P.deepLook = S.time;
  const pow = me.filter((b) => b.built && (b.type === 'generator' || b.type === 'reactor') && dist2(b.x, b.y, lander.x, lander.y) <= 14 * 14);
  // (clear of the map's edge, with open ground at its door, the corner its Workers and Haulers come to)
  const ok = (i, j) => i >= 2 && j >= 2 && i + 4 < S.W && j + 4 < S.H && [[i - 1, j], [i, j - 1], [i - 1, j - 1]].some(([a, b]) => { const t = tIdx(a, b); return walkable(t) && !S.bAt[t]; });
  const spot = (pow.length && aiMegaSpot(p, 'deepcore', pow, DEEP.reach, lander, -1, ok)) || aiMegaSpot(p, 'deepcore', [lander], 10, lander, -1, ok);
  const r = spot && placeSite(p, 'deepcore', spot[0], spot[1]);
  if (r && r.ok) { P.deepAt = Math.round(S.time); r.building.prio = 'high'; r.building.sitePrio = 1; }
}
/*
 * The Atmosphere Engine (ATMOS). The Steward's main project in place of Arrival City (aiMegaMain) with Planetary events
 * on (aiAtmosHome), from ATMOS.aiAt s once its economy runs (a Bot Foundry,
 * half its Cement and Crystal and its Fiber in hand): near its Command Base, with its 2 Generators going up beside it,
 * their goods first, and again as one is lost. And the Herald, its clock frozen at "Arrival in one day", sees a foe's
 * greening as overgrowth on the landing zone: every ATMOS.burnEvery s, up to ATMOS.burnN of its Torches with full tanks
 * go to burn the fertile ground a foe's Engine has made (its Rain or more), where no gun of theirs covers it; while the
 * Engine has power its rain puts their fire out there, so they go for its Generators (or Reactor) instead. Any rival with
 * an Engine at Rain sets its Storm Front down (aiAtmosStorm).
 */
// (Only with Planetary events on, the owner's call of Nov 22 2026: on The Rust and Cinderlands with them off, the Engine
// as the Steward's main project made it the strongest doctrine, 11 of 16 against 7 with Arrival City. The player's own
// Engine is unchanged.)
function aiAtmosHome() { return !worldBan('atmos') && !!S.events; }
function aiAtmos(p, me, lander, canBuild) {
  const P = S.players[p];
  if (P.style === 'rusher') aiAtmosBurn(p);
  const e = me.find((b) => BDEFS[b.type].atmos);
  if (e) {
    if (!e.built && !e.prio) { e.prio = 'high'; e.sitePrio = 1; }
    const gens = me.filter((b) => b.type === 'generator' && footDist(e, b.x + 0.5, b.y + 0.5) <= ATMOS.reach + 0.5), have = playerGoods(p), c = BDEFS.generator.cost;
    if (gens.length < ATMOS.gens && !atmosReactor(e) && canBuild && lander && have.cement >= c.cement && have.alloy >= c.alloy && S.time - (P.aeLook ?? -999) >= AI_MEGA.look / 4) {
      P.aeLook = S.time;
      const spot = aiMegaSpot(p, 'generator', [e], ATMOS.reach, lander, 0), r = spot && placeSite(p, 'generator', spot[0], spot[1]);
      if (r && r.ok) { r.building.prio = 'high'; r.building.sitePrio = 1; }
    }
    aiAtmosStorm(p, e);
    return;
  }
  if (aiMegaMain(p) !== 'atmos' || !canBuild || !lander || S.time < ATMOS.aiAt || megaBlocked(p, 'atmos') || aiBan(p, 'atmos') || !aiMegaRoom(p, 'main')) return;
  const have = playerGoods(p), k = BDEFS.atmos.cost;
  if (!me.some((b) => b.built && BDEFS[b.type].bots) || have.cement < k.cement / 2 || have.crystal < k.crystal / 2 || have.fiber < k.fiber / 2 || S.time - (P.aeLook ?? -999) < AI_MEGA.look) return;
  P.aeLook = S.time;
  const ok = (i, j) => i >= 2 && j >= 2 && i + 5 < S.W && j + 5 < S.H && [[i - 1, j], [i, j - 1], [i - 1, j - 1]].some(([a, b]) => { const t = tIdx(a, b); return walkable(t) && !S.bAt[t]; });
  const spot = aiMegaSpot(p, 'atmos', [lander], 10, lander, -1, ok);
  const r = spot && placeSite(p, 'atmos', spot[0], spot[1]);
  if (r && r.ok) { P.aeAt = Math.round(S.time); r.building.prio = 'high'; r.building.sitePrio = 1; }
}
/** The Herald's Torches go to burn a foe's greening (see aiAtmos): the fertile ground nearest a foe's Engine, out of its guns' reach. */
function aiAtmosBurn(p) {
  const P = S.players[p];
  if (S.time - (P.aeBurn ?? -999) < ATMOS.burnEvery) return;
  const eng = S.buildings.find((b) => !b.dead && b.built && BDEFS[b.type].atmos && b.owner >= 0 && foes(b.owner, p) && !isWild(b.owner) && (b.aeStage || 0) >= 2);
  if (!eng) return;
  P.aeBurn = S.time;
  const torches = [];
  for (const u of S.bots) {
    if (torches.length >= ATMOS.burnN) break;
    if (u.dead || u.owner !== p || !BOTS[u.type].flame || !scorchReady(u) || u.fight || (u.task && u.task.type !== 'guard' && u.task.type !== 'idle' && u.task.type !== 'hold')) continue;
    const at = u.inside ? getE(u.inside) : null;
    if (at && !freeToGo(u, at)) continue;
    torches.push(u);
  }
  if (!torches.length) return;
  const c = bCentre(eng), R = atmosReach(eng), taken = new Set();
  for (const v of S.bots) if (!v.dead && v.task && v.task.type === 'scorch') taken.add(v.task.tile);
  for (const u of torches) {
    let best = -1, bd = Infinity;
    for (let j = Math.floor(c.y - R); j <= Math.ceil(c.y + R); j++) for (let i = Math.floor(c.x - R); i <= Math.ceil(c.x + R); i++) {
      if (!inMap(i, j)) continue;
      const t = tIdx(i, j);
      if (!(S.green[t] >= 2) || taken.has(t) || scorchTileWhy(t, p) || gunCovers(p, t)) continue;
      const d = dist2(i, j, u.x, u.y);
      if (d < bd) { bd = d; best = t; }
    }
    if (best < 0) {
      // Rained out: they go for what powers it (a Generator feeding it, or its Reactor), so the rain stops.
      const pw = [...(eng.aeGens || []), eng.aeUr || 0].map(getE).find((g) => g && !g.dead && g.owner === eng.owner);
      if (!pw || !atmosRainAt(c.x, c.y, p)) break;
      exitBuilding(u);
      u.task = { type: 'attack', target: pw.id }; u.path = null;
      P.stats.aeCutSent = (P.stats.aeCutSent || 0) + 1;
      continue;
    }
    taken.add(best);
    exitBuilding(u);
    u.task = { type: 'scorch', tile: best }; u.path = null;
    P.stats.aeBurnSent = (P.stats.aeBurnSent || 0) + 1;
  }
}

/*
 * The Bloom tide (BLOOM_TIDE): a rival clears its own patches with its own Torches (its Harvesters cut any in their reach
 * on their own, as anyone's do), no help beyond that. Every AI_TIDE.every s, up to AI_TIDE.n Torches that are standing
 * by (in a garrison, guarding or on a flag, not in a fight; a low tank refills on the way) go to burn a patch: first the ones over its
 * roads or track (they stop its traffic), then those nearest its buildings (the ground it builds on), AI_TIDE.per Torches
 * a patch at most. With a patch over its roads or track and no Torch at all, its Bot Foundry orders one (in aiThink, with its other orders).
 */
const AI_TIDE = { every: 10, n: 2, per: 2 };
function aiTide(p) {
  const P = S.players[p];
  if (S.time - (P.tideT ?? -999) < AI_TIDE.every) return;
  P.tideT = S.time;
  const mine = S.bt.ps.filter((q) => q.o === p);
  if (!mine.length) return;
  const on = new Map();
  for (const v of S.bots) if (!v.dead && v.owner === p && v.task && v.task.type === 'tideburn') on.set(v.task.patch, (on.get(v.task.patch) || 0) + 1);
  const way = (q) => q.tiles.some((t) => S.road[t] || (S.rail && S.rail[t]));
  const L = getE(P.lander), lx = L ? L.x : mine[0].x, ly = L ? L.y : mine[0].y;
  const list = mine.filter((q) => (on.get(q.id) || 0) < AI_TIDE.per).sort((a, b) => (way(b) - way(a)) || (dist2(a.x, a.y, lx, ly) - dist2(b.x, b.y, lx, ly)) || a.id - b.id);
  if (!list.length) return;
  let sent = 0;
  for (const u of S.bots) {
    if (sent >= AI_TIDE.n || !list.length) break;
    if (u.dead || u.owner !== p || !BOTS[u.type].flame || u.fight || u.retreat) continue; // (a low tank refills on the way: doTideBurn)
    if (u.task && !['guard', 'idle', 'hold'].includes(u.task.type) && !(u.inside && u.task.type === 'garrison')) continue;
    const at = u.inside ? getE(u.inside) : null;
    if (at && !freeToGo(u, at)) continue;
    const ux = at ? at.x + 0.5 : u.x, uy = at ? at.y + 0.5 : u.y, zone = S.zone[tIdx(Math.floor(ux), Math.floor(uy))];
    const q = list.find((x) => S.zone[x.tiles[0]] === zone);
    if (!q) continue;
    const resume = u.task && u.task.type === 'hold' ? { type: 'hold', rally: u.task.rally, slot: u.task.slot } : null;
    readyForOrder(u);
    u.task = { type: 'tideburn', tile: tideNearest(q, ux, uy), patch: q.id }; u.path = null; u.resume = resume;
    on.set(q.id, (on.get(q.id) || 0) + 1);
    if ((on.get(q.id) || 0) >= AI_TIDE.per) list.splice(list.indexOf(q), 1);
    P.stats.tideSent = (P.stats.tideSent || 0) + 1;
    sent++;
  }
}

/*
 * A rival's Storm Front (STORM): once its Engine is at Rain with power, every AI_STORM.think s (P.wxT) it sets the storm where it
 * hurts most: a warlike rival (the Herald, the Salvager, the Warden, or any at Warlord) over the foe's guns just before
 * its next attack (AI_STORM.soon s off); the Steward and the Architect over the foe's fields; otherwise over the foe's
 * base (as anyone does when the first has nothing to hit). It moves it only to a better spot.
 */
const AI_STORM = { think: 20, soon: 75 };
function aiAtmosStorm(p, e) {
  const P = S.players[p];
  if (!e.built || (e.aeStage || 0) < 2 || !e.aeSrc || S.time - (P.wxT ?? -999) < AI_STORM.think || S.time - (e.aeStormT ?? -1e9) < STORM.cd) return;
  // (Its own clock, P.wxT: sharing P.stormT, the ground storm's four-minute wait for the enemy base, every look here
  // put that wait back to the start, so the army kept massing for the base and never went for a cheaper fort instead;
  // and every march cleared it, so the weather was looked at again at once. The audit of Nov 27 2026.)
  P.wxT = S.time;
  const st = P.style, war = st === 'rusher' || st === 'raider' || st === 'turtle' || diffAtLeast('warlord');
  const want = war && S.mode !== 'colony' && P.nextAttack - S.time <= AI_STORM.soon ? 'guns' : st === 'balanced' || st === 'tycoon' ? 'fields' : 'base';
  const spot = aiStormSpot(p, e, want) || (want !== 'base' ? aiStormSpot(p, e, 'base') : null);
  if (!spot) return;
  const now = e.aeStorm ? aiStormScore(p, e.aeStorm[0], e.aeStorm[1], spot.want) : -1;
  if (e.aeStorm && spot.s <= now * 1.25 + 1) return; // (where it is will do)
  if (!setAtmosStorm(e, spot.i, spot.j)) { P.stats.stormSet = (P.stats.stormSet || 0) + 1; P.stormWant = spot.want; }
}
/** How much a storm centred on (i, j) would hurt rival p's foes, for what it wants ('fields', 'guns' or 'base'). */
function aiStormScore(p, i, j, want) {
  const x = i + 0.5, y = j + 0.5, R2 = STORM.r * STORM.r;
  let s = 0;
  for (const o of S.buildings) {
    if (o.dead || !(o.owner >= 0) || isWild(o.owner) || !foes(o.owner, p) || dist2(o.x + 0.5, o.y + 0.5, x, y) > R2 || atmosAt(o.x + 0.5, o.y + 0.5) >= 1) continue;
    const def = BDEFS[o.type];
    s += want === 'guns' ? (DEFENCE_TYPES.has(o.type) && !def.barrier ? 3 : def.barrier ? 0.5 : 0.25) : want === 'fields' ? (o.type === 'farm' ? 2 : 0.1) : (o.type === 'lander' ? 3 : o.built ? 1 : 1.5);
  }
  if (want === 'fields') for (let jj = j - STORM.r; jj <= j + STORM.r; jj++) for (let ii = i - STORM.r; ii <= i + STORM.r; ii++) {
    if (!inMap(ii, jj) || dist2(ii + 0.5, jj + 0.5, x, y) > R2) continue;
    const t = tIdx(ii, jj);
    if (S.res[t] === R_CROP && atmosAt(ii + 0.5, jj + 0.5) < 1 && foes(S.owner[t], p) && S.owner[t] >= 0) s += 0.5;
  }
  return s;
}
/** The best spot for rival p's Storm Front from Engine e, for what it wants: { i, j, s, want } on a foe's building, or null. */
function aiStormSpot(p, e, want) {
  let best = null;
  for (const o of S.buildings) {
    if (o.dead || !(o.owner >= 0) || isWild(o.owner) || !foes(o.owner, p)) continue;
    if (want === 'fields' ? o.type !== 'farm' : want === 'guns' ? !DEFENCE_TYPES.has(o.type) || BDEFS[o.type].barrier : false) continue;
    if (atmosStormBlocked(e, o.x, o.y)) continue;
    const s = aiStormScore(p, o.x, o.y, want);
    if (s >= (want === 'base' ? 2 : 3) && (!best || s > best.s)) best = { i: o.x, j: o.y, s, want };
  }
  return best;
}

/** Rival p's warbots stand by its Deep Core through a night it has called the Murmur for, and go home at dawn. */
function aiDeepGuard(p, core) {
  const P = S.players[p], now = localT(core.x, core.y), night = murmurNight(now);
  if (core.dcCall && !night && murmurNights(now) + 1 >= (core.dcCallN || 0) && dayClock(now) >= NIGHT_FROM - MURMUR.warn - 30) {
    if (P.deepRally || P.deepGuardN === core.dcCallN) return;
    P.deepGuardN = core.dcCallN;
    const c = bCentre(core), i = Math.floor(c.x), j = Math.floor(c.y) + 3;
    const r = sendToRally(p, inMap(i, j) ? i : Math.floor(c.x), inMap(i, j) ? j : Math.floor(c.y), 8, false, true);
    if (r && r.sent && r.rally) P.deepRally = r.rally.id;
    return;
  }
  if (P.deepRally && !night && !core.dcCall && !core.dcHeldN) { recallRally(P.deepRally); P.deepRally = 0; }
}

/**
 * Arrival City, rival p's main project (aiMegaMain), from AI_MEGA.cityAt s once its economy runs (a Bot Foundry, and
 * aiCityFunds; its site then has its goods first, prio 'high', and fills as they come in), on its own land where the most of its factories and gatherers will be within
 * CITY.reach of its middle (aiCitySpot), a search every AI_MEGA.look s while it finds none. Never past the cap.
 */
function aiCity(p, me, lander, canBuild) {
  const P = S.players[p], site = me.find((b) => !b.built && BDEFS[b.type].city);
  if (site) { // (its goods come first: it fills as they come in; an Architect's missile sites before it, see aiMissileFirst)
    if (aiMissileFirst(p, me, false)) { if (site.prio === 'high') delete site.prio; site.sitePrio = 1; } else if (!site.prio) { site.prio = 'high'; site.sitePrio = 1; }
    return;
  }
  if (aiMegaMain(p) !== 'city' || !canBuild || !lander || S.time < AI_MEGA.cityAt || me.some((b) => BDEFS[b.type].city) || aiMissileFirst(p, me, true)) return;
  if (worldBan('city') || megaBlocked(p, 'city') || !aiMegaRoom(p, 'main') || !me.some((b) => b.built && BDEFS[b.type].bots) || !aiCityFunds(p)) return;
  if (S.victory !== 'domination' && !aiMegaSpare(p, 'city')) return;
  if (S.time - (P.cityLook ?? -999) < AI_MEGA.look) return;
  P.cityLook = S.time;
  const spot = aiCitySpot(p, lander);
  const r = spot && placeSite(p, 'city', spot[0], spot[1]);
  if (r && r.ok) { P.cityAt = Math.round(S.time); r.building.prio = 'high'; r.building.sitePrio = 1; }
}

/**
 * Has rival p the bulk goods for Arrival City in hand (half its Cement and Fiber)? Its Alloy and Chips never pile up
 * (they go into warbots as fast as they're made), so the site waits for those, and gets them first.
 */
function aiCityFunds(p) { const have = playerGoods(p), c = BDEFS.city.cost; return have.cement >= c.cement / 2 && have.fiber >= c.fiber / 2 && have.alloy >= 2; }

/**
 * A megastructure's Alloy and Chips are Bot Foundry runs (Arrival City's 30 and 15 are about ten warbots), and its site
 * at High takes them first: a rival starts Arrival City outside Domination (where its land counts for nothing more and
 * all it pays is a fifth more work within 8 tiles), its Orbital Lift or a Deep Core only with that Alloy and those Chips
 * in hand over and above, its army at strength (AI_MEGA_SPARE: as big as its rival's and a few more, and a fair size)
 * and its base not under attack. (On the Warlord bench of Dec 5 2026, 10 games, Arrival City was placed 11 times and
 * finished once, a Deep Core placed 15 times and finished never: each site took the Alloy and Chips first, then was torn
 * down when the army fell to half its rival's (aiBreakout), and placed again.)
 */
const AI_MEGA_SPARE = { ahead: 4, army: 20 };
function aiMegaSpare(p, type) {
  const have = playerGoods(p), c = BDEFS[type].cost, P = S.players[p];
  return (have.alloy || 0) >= (c.alloy || 0) && (have.chip || 0) >= (c.chip || 0) && !(P.homeCall > S.time) &&
    aiArmyOf(p) >= Math.max(AI_MEGA_SPARE.army, aiArmyOf(rivalOf(p)) + AI_MEGA_SPARE.ahead);
}

/** Where rival p's Arrival City goes: its corner on p's land, where its bonus reaches the most work, near its Command Base. */
function aiCitySpot(p, lander) {
  const F = BDEFS.city.foot, R = 16, work = [], cands = [];
  for (const b of S.buildings) if (!b.dead && b.owner === p && b.built && (BDEFS[b.type].staff || BDEFS[b.type].inp)) work.push(b);
  for (let j = lander.y - R; j <= lander.y + R; j++) for (let i = lander.x - R; i <= lander.x + R; i++) {
    if (!inMap(i, j) || !inMap(i + F - 1, j + F - 1)) continue;
    let open = true;
    for (let dj = 0; dj < F && open; dj++) for (let di = 0; di < F; di++) { const t = tIdx(i + di, j + dj); if (S.owner[t] !== p || S.bAt[t] || S.terrain[t] !== T_GROUND || S.res[t] || S.road[t]) { open = false; break; } }
    if (!open) continue;
    const cx = i + F / 2, cy = j + F / 2;
    let n = 0;
    for (const b of work) if (dist2(b.x + 0.5, b.y + 0.5, cx, cy) <= CITY.reach * CITY.reach) n++;
    cands.push([n * 3 - dist(cx, cy, lander.x + 0.5, lander.y + 0.5) * 0.25, i, j]);
  }
  cands.sort((a, b) => b[0] - a[0] || a[2] - b[2] || a[1] - b[1]);
  for (let k = 0; k < Math.min(14, cands.length); k++) if (canPlace(p, 'city', cands[k][1], cands[k][2]).ok) return [cands[k][1], cands[k][2]];
  return null;
}

/*
 * The Orbital Lift, rival p's main project (aiMegaMain: the Warden's, and the Herald's in a game past AI_MEGA.heraldLift
 * s), from AI_MEGA.liftAt s once its economy runs (a Bot Foundry, and aiLiftFunds; its site then has its goods first). Its
 * fall line points at empty ground or the map's edge, never through its Command Base (aiLiftSpot), and it keeps its
 * other buildings off that line (aiOnLiftLine, see canPlace). Built, it is used (aiLiftUse): a Security detail when its
 * colony is attacked or before a push, Alloy or Chips when it's short of them, and it sends up what it holds more than
 * AI_MEGA.liftSpare of.
 */
function aiLift(p, me, lander, canBuild) {
  const P = S.players[p], lift = me.find((b) => BDEFS[b.type].lift);
  if (lift) { if (!lift.built && !lift.prio) { lift.prio = 'high'; lift.sitePrio = 1; } if (lift.built) aiLiftUse(p, lift); return; }
  if (aiMegaMain(p) !== 'lift' || !canBuild || !lander || S.time < (P.style === 'rusher' ? AI_MEGA.heraldLift : AI_MEGA.liftAt)) return;
  if (aiBan(p, 'lift') || megaBlocked(p, 'lift') || !aiMegaRoom(p, 'main') || !me.some((b) => b.built && BDEFS[b.type].bots) || !aiLiftFunds(p) || !aiMegaSpare(p, 'lift')) return;
  if (S.time - (P.liftLook ?? -999) < AI_MEGA.look) return;
  P.liftLook = S.time;
  const spot = aiLiftSpot(p, lander);
  const r = spot && placeSite(p, 'lift', spot[0], spot[1], undefined, undefined, spot[2]);
  if (r && r.ok) { P.liftAt = Math.round(S.time); r.building.prio = 'high'; r.building.sitePrio = 1; }
}

/** Has rival p the bulk goods for the Orbital Lift in hand (half its Cement and Crystal; its Alloy and Chips come as made, first)? */
function aiLiftFunds(p) { const have = playerGoods(p), c = BDEFS.lift.cost; return have.cement >= c.cement / 2 && have.crystal >= c.crystal / 2 && have.alloy >= 2; }

/**
 * Where rival p's Orbital Lift goes, and which way it falls: [i, j, dir] on its own land near its Command Base, its line
 * over the fewest of its own buildings (never its Command Base) and toward open ground or the map's edge, or null.
 */
function aiLiftSpot(p, lander) {
  const F = BDEFS.lift.foot, R = 14, cands = [];
  for (let j = lander.y - R; j <= lander.y + R; j++) for (let i = lander.x - R; i <= lander.x + R; i++) {
    if (!inMap(i, j) || !inMap(i + F - 1, j + F - 1)) continue;
    let open = true;
    for (let dj = 0; dj < F && open; dj++) for (let di = 0; di < F; di++) { const t = tIdx(i + di, j + dj); if (S.owner[t] !== p || S.bAt[t] || S.terrain[t] !== T_GROUND || S.res[t] || S.road[t]) { open = false; break; } }
    if (!open) continue;
    const dd = dist(i + 1.5, j + 1.5, lander.x + 0.5, lander.y + 0.5);
    if (dd < 5) continue;
    for (let d = 0; d < 8; d++) {
      const L = liftLineTiles(i, j, d);
      if (L.some((t) => t < 0)) continue;
      let own = 0, wild = 0, base = false;
      for (const t of L) {
        const e = S.bAt[t] ? getE(S.bAt[t]) : null;
        if (e && e.owner === p) { if (e.type === 'lander') base = true; own += BDEFS[e.type].mil ? 3 : 2; }
        if (S.road[t]) own += 0.5;
        if (S.owner[t] < 0) wild++;
      }
      if (base) continue;
      cands.push([own * 4 - wild * 0.3 + dd * 0.3, i, j, d]);
    }
  }
  cands.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1] || a[3] - b[3]);
  for (let k = 0; k < Math.min(16, cands.length); k++) if (canPlace(p, 'lift', cands[k][1], cands[k][2], false, cands[k][3]).ok) return [cands[k][1], cands[k][2], cands[k][3]];
  return null;
}

/** Does tile t lie on the fall line of rival p's own Orbital Lift (site or built)? Its other buildings keep off it. */
let _aiLL = { S: null, tick: -1, id: -1, p: -1, set: null };
function aiOnLiftLine(p, t) {
  // (worked out again each tick, and whenever anything new is added: a Lift placed this tick counts at once)
  if (_aiLL.S !== S || _aiLL.tick !== S.tick || _aiLL.id !== S.nextId || _aiLL.p !== p) {
    _aiLL = { S, tick: S.tick, id: S.nextId, p, set: null };
    for (const b of S.buildings) if (!b.dead && b.owner === p && BDEFS[b.type].lift) { _aiLL.set = _aiLL.set || new Set(); for (const u of liftLineTiles(b.x, b.y, b.lfDir || 0)) if (u >= 0) _aiLL.set.add(u); }
  }
  return !!(_aiLL.set && _aiLL.set.has(t));
}

/** Rival p uses its Orbital Lift: what to call down, and what to send up (see aiLift). */
function aiLiftUse(p, b) {
  const P = S.players[p];
  if (S.time - (P.liftT ?? -99) < AI_MEGA.think) return;
  P.liftT = S.time;
  const have = playerGoods(p);
  // Send up what it holds a lot of (up to LIFT.goods kinds), keeping AI_MEGA.liftKeep of each at home.
  const spare = LIFT_GOODS.filter((g) => !isLiquid(g) && (have[g] || 0) > AI_MEGA.liftSpare && (warOn() || !WAR_GOODS.includes(g))).sort((a, c) => (have[c] || 0) - (have[a] || 0) || LIFT_GOODS.indexOf(a) - LIFT_GOODS.indexOf(c)).slice(0, LIFT.goods);
  for (const g in b.lfSend || {}) if (!spare.includes(g) && (have[g] || 0) < AI_MEGA.liftKeep) setLiftSend(b, g, false);
  for (const g of spare) if (!b.lfSend || b.lfSend[g] === undefined) { if (setLiftSend(b, g, true)) break; b.lfSend[g] = AI_MEGA.liftKeep; }
  if (liftCallWhy(b, 'alloy')) return;
  const attacked = P.raided && S.time - (P.raided.t ?? -999) < 30, push = (P.massFor && S.time <= P.massFor.until) || P.pushOn > S.time;
  const load = attacked || push ? 'security' : (have.alloy || 0) < AI_MEGA.liftShort.alloy ? 'alloy' : (have.chip || 0) < AI_MEGA.liftShort.chip ? 'chips' : '';
  // (with the Carrier's reserve low, it keeps the last drop for when it's attacked)
  if (load && (attacked || b.lfRes > 1)) liftCall(b, load);
}

/**
 * The Salvager at other colonies' Lifts: a foe's climber coming down (heard by everyone), it sends AI_MEGA.ambush
 * warbots to wait at the anchor, to take the drop's robots as they step out. Once a climb.
 */
function aiLiftAmbush(p) {
  const P = S.players[p];
  if (P.style !== 'raider') return;
  for (const b of S.buildings) {
    if (b.dead || !b.built || !BDEFS[b.type].lift || b.lfMove !== 1 || !b.lfPaid || !foes(b.owner, p) || isWild(b.owner)) continue;
    const key = b.id * 1000 + (b.lfDrops || 0);
    if (P.ambushFor === key) continue;
    P.ambushFor = key;
    const t = liftSpots(b)[0];
    if (t === undefined) continue;
    const i = t % S.W, j = (t / S.W) | 0, n = Math.min(AI_MEGA.ambush + 2, rallyAvailable(p, i, j));
    if (n >= 3) { const r = sendToRally(p, i, j, n); if (r && r.sent) P.ambushes = (P.ambushes || 0) + 1; }
  }
}

/**
 * What bringing down a foe's Orbital Lift b would be worth to rival p: the foes' buildings its cable would crush along
 * its line (as aiLanceWorth weighs a shot), less p's own side's (heavily). Marches go for one worth AI_MEGA.liftWorth.
 */
function aiLiftWorth(p, b) {
  let s = 0;
  const seen = new Set();
  for (const t of liftLineTiles(b.x, b.y, b.lfDir || 0)) {
    const e = t >= 0 && S.bAt[t] ? getE(S.bAt[t]) : null;
    if (!e || e.dead || seen.has(e) || isWild(e.owner)) continue;
    seen.add(e);
    const d = BDEFS[e.type], w = d.mega ? 3 : d.keep || e.type === 'lander' ? 1 : d.mil || d.staff || d.store ? 2 : 1;
    s += foes(e.owner, p) ? w : -6 * w;
  }
  return s;
}

/** Has p half (or `share`) of everything a `type` costs in hand (a megastructure's site then fills as the rest comes in)? */
function aiHalfway(p, type, share = 0.5) {
  const have = playerGoods(p), cost = BDEFS[type].cost;
  for (const g in cost) if ((have[g] || 0) < cost[g] * share) return false;
  return true;
}

/**
 * A spot for megastructure `type` of p's within `reach` of one of `near` (its power), as close to its Command Base as can
 * be. `front` 1: rather on the enemy's side of what it's near (a Lance in front of its Reactor, so its own buildings
 * aren't on its lines of fire); -1: rather behind it (a Reactor behind its Lance). `ok(i, j)`, if given, must pass too.
 */
function aiMegaSpot(p, type, near, reach, lander, front, ok) {
  const F = BDEFS[type].foot || 1, E = front ? getE(S.players[rivalOf(p)] && S.players[rivalOf(p)].lander) : null;
  const eu = E ? (() => { const dx = E.x - lander.x, dy = E.y - lander.y, l = dhypot(dx, dy) || 1; return [dx / l, dy / l]; })() : null;
  let best = null, bs = Infinity;
  for (const n of near) {
    for (let j = n.y - reach - F; j <= n.y + reach; j++) for (let i = n.x - reach - F; i <= n.x + reach; i++) {
      if (!inMap(i, j) || S.owner[tIdx(i, j)] !== p) continue;
      if (BDEFS[n.type].foot ? footDist(n, i + F / 2, j + F / 2) - F / 2 > reach : footDist({ type, x: i, y: j }, n.x + 0.5, n.y + 0.5) > reach) continue;
      let s = dist(i + F / 2, j + F / 2, lander.x + 0.5, lander.y + 0.5);
      if (eu) { const nc = BDEFS[n.type].foot ? bCentre(n) : { x: n.x + 0.5, y: n.y + 0.5 }, vx = i + F / 2 - nc.x, vy = j + F / 2 - nc.y, l = dhypot(vx, vy) || 1; s -= front * 8 * (vx * eu[0] + vy * eu[1]) / l; }
      if (s >= bs || (ok && !ok(i, j)) || !canPlace(p, type, i, j).ok) continue;
      bs = s; best = [i, j];
    }
  }
  return best;
}

/**
 * What Lance b's shot along line L would be worth to p: the foes' buildings and army in its core, and a part for those
 * only scorched by its edge (half their armor), less its own side's (heavily).
 */
function aiLanceWorth(p, b, L) {
  let s = 0;
  const tg = lanceTargets(b, L);
  for (const [n, e] of tg.core.concat(tg.edge).entries()) {
    if (isWild(e.owner)) continue;
    const d = BDEFS[e.type], k = n < tg.core.length ? 1 : 0.3;
    const w = d.gup && e.gOn ? 14 : d.gup ? 5 : e.type === 'lander' ? 4 : d.lance || d.dome || d.nukeSilo || d.missile || e.type === 'reactor' ? 6 : d.keep ? 3 : d.mil || DEFENCE_TYPES.has(e.type) ? 3 : d.staff || d.store ? 2 : 1;
    s += k * (foes(e.owner, p) ? (e.built ? w : w / 2) : -6 * w);
  }
  for (const u of S.bots) {
    if (u.dead || u.inside || isWild(u.owner)) continue;
    const band = lanceBand(L, u);
    if (!band) continue;
    s += (band === 2 ? 1 : 0.3) * (foes(u.owner, p) ? (isArmy(u) ? 0.6 : 0.3) : -1);
  }
  if (L.dome) s += 5; // (it drops their Dome for a minute: their base open to the next bombardment, and to a ground assault)
  return s;
}

/** Aim rival p's Lance b through the foe building whose line is worth the most (re-aimed while it charges); start the charge. */
function aiLanceAim(p, b) {
  if (!b.lOn && lanceBlocked(b)) return;
  let best = null, bs = AI_MEGA.worth;
  const tried = new Set(), c = bCentre(b);
  for (const e of S.buildings) {
    if (e.dead || !e.built || e.owner < 0 || !foes(e.owner, p) || isWild(e.owner) || BDEFS[e.type].barrier) continue;
    const a = Math.round(datan2(e.y + 0.5 - c.y, e.x + 0.5 - c.x) * 120); // (one try for each narrow bearing)
    if (tried.has(a)) continue;
    tried.add(a);
    const s = aiLanceWorth(p, b, lanceLine(b, e.x + 0.5, e.y + 0.5));
    if (s > bs) { bs = s; best = e; }
  }
  if (!best) { if (b.lOn && b.lCharge > lanceTime(b) - 1) { b.lAim = null; } return; } // (nothing worth it: it holds, charged)
  if (b.lOn) b.lAim = [best.x, best.y];
  else setLanceAim(b, best.x, best.y);
}

/** Is (x, y) under an up Shield Dome of a foe of p's? (Its Missiles and nukes would be spent on the Dome.) */
function aiDomed(p, x, y) {
  for (const d of S.buildings) if (!d.dead && d.built && d.dUp && BDEFS[d.type].dome && foes(d.owner, p)) { const c = bCentre(d); if (dist2(c.x, c.y, x, y) <= DOME.radius * DOME.radius) return true; }
  return false;
}

/**
 * Pick the nuclear target: each rival building is a candidate centre; score what the blast would
 * take (military buildings and the Command Base count extra), minus our own buildings caught in it.
 */
function aiFireNuke(p, silo) {
  const R2 = NUKE.radius * NUKE.radius, F2 = RAD.nuke.r * RAD.nuke.r, enemy = aiSharp(p) ? aiNukeFoe(p, silo) : rivalOf(p);
  if (aiSharp(p) && (enemy < 0 || !foes(enemy, p))) return; // (on our side for now: a Mandate Array's hold)
  if (aiSharp(p)) { // (AI_NUKE: kept for the Command Base, for `wait` s, not spent on the first Outpost in reach)
    const P = S.players[p], eb = enemy >= 0 ? getE(S.players[enemy].lander) : null, site = silo.moving ? getE(silo.moving) : null;
    if (!P.nukeReady) P.nukeReady = { t: S.time };
    if (eb && !eb.dead && eb.sg && !foes(eb.sgBy, p) && siegeSide(eb) === eb.sgBy) return; // (our side holds its capture clock alone: not on top of it)
    if (eb && !eb.dead && !caveAt(eb.x + 0.5, eb.y + 0.5) && dist(silo.x, silo.y, eb.x, eb.y) > NUKE.range && ((site && !site.dead) || S.time - P.nukeReady.t < AI_NUKE.wait)) return;
  }
  let best = null, bs = 3;
  for (const c of S.buildings) {
    if (c.dead || c.owner !== enemy || fogHid(c) || dist(silo.x, silo.y, c.x, c.y) > NUKE.range || (aiSharp(p) && caveAt(c.x + 0.5, c.y + 0.5))) continue;
    let s = 0;
    for (const b of S.buildings) {
      const d2 = b.dead ? Infinity : dist2(b.x, b.y, c.x, c.y);
      if (d2 > F2) continue;
      const w = b.type === 'lander' ? 6 : BDEFS[b.type].mil ? 3 : b.type === 'nukesilo' || b.type === 'reactor' ? 5 : 1;
      if (d2 > R2) { if (b.owner === p || (aiSharp(p) && allies(b.owner, p))) s -= w; continue; } // (its own just past the blast: in the fallout, slowed for minutes)
      s += b.owner === enemy ? w : -w * 2;
    }
    if (c.type === 'lander') s += 40; // (a direct hit on its Command Base ends the enemy colony)
    if (aiDomed(p, c.x + 0.5, c.y + 0.5)) s = s * 0.25; // (a Shield Dome over it would take the nuke whole)
    if (s > bs) { bs = s; best = c; }
  }
  if (best && aiSharp(p)) {
    const T = S.players[p].stormOn;
    if (T && T.go && aiDomed(p, best.x + 0.5, best.y + 0.5)) return; // (its storm is in, and the Dome would take the missile: both lost)
    let n = 0;
    for (const u of S.bots) if (!u.dead && !u.inside && isArmy(u) && human(u.owner) && allies(u.owner, p) && dist2(u.x, u.y, best.x + 0.5, best.y + 0.5) <= R2) n++;
    if (n >= 4) return; // (a person's band on its side stands in the blast)
  }
  if (best) fireNukeAt(silo, best.x, best.y);
}

/**
 * The army the AI aims for: its starting warbots until AI_ARMY_FROM seconds in, then about one
 * more a minute (scaled by difficulty), up to AI_ARMY_MAX (and botCapMore: 30 more on Ithaca I).
 */
const AI_ARMY_FROM = 240, AI_ARMY_MAX = 30, AI_DEFENCE_AT = 300;
/**
 * Ahead, it builds on (Dec 23 2026). A sharp rival's army stopped at AI_ARMY_MAX and one for each fort past eight however
 * far ahead it was: on Long haul 5 it stood at 32 to 35 against 12 for six minutes, with 13 of them in its garrisons, at a
 * Command Base that took 32 (five guns), and the turtler built itself level again. With AI_GROW.lead times the enemy's
 * army and AI_GROW.plus more (and for AI_GROW.hold s after, while it is still ahead) it wants what the enemy's Command
 * Base takes, AI_GROW.more times over, and one for each garrison on top, within the robot limit less its civilians
 * (P.growT). It isn't "behind" for wanting them: its Haulers, Bulwarks and the rest are built as before.
 */
const AI_GROW = { from: 480, lead: 1.25, plus: 2, more: 1.2, hold: 300 };
/** Can robots of land zone z stand beside building b? */
function spotLinked(b, z) {
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) if (inMap(b.x + di, b.y + dj) && walkable(tIdx(b.x + di, b.y + dj)) && S.zone[tIdx(b.x + di, b.y + dj)] === z) return true;
  return false;
}
function aiGrow(p, foe) {
  if (!aiSharp(p) || aiSovereign(p) || S.time < AI_GROW.from || S.victory === 'uplinks') return 0;
  const e = rivalOf(p), eb = e >= 0 && S.players[e] ? getE(S.players[e].lander) : null;
  const P = S.players[p], home = getE(P.lander);
  if (!eb || eb.dead || eb.owner !== e || !home || !spotLinked(eb, homeZone(p))) return 0;
  let own = 0, held = P.homeGuard || 1;
  for (const u of S.bots) if (!u.dead && u.owner === p && isArmy(u)) own++;
  if (own >= foe * AI_GROW.lead + AI_GROW.plus) P.growT = S.time + AI_GROW.hold;
  if (!(P.growT > S.time) || own <= foe) return 0;
  for (const b of S.buildings) if (!b.dead && b.owner === p && b.built && BDEFS[b.type].mil && b.type !== 'lander') held++;
  return Math.min(botCap(p) - aiCivCap(p), Math.ceil(aiTakeNeed(eb, aiLevel(p), 0) * AI_GROW.more) + held);
}
function aiWantArmy(lvl, p, plain) {
  // A colony with many garrisons (a free-for-all winner owns two colonies' worth) needs more
  // warbots to man them all and still march. Its doctrine sets how fast the army grows.
  let extra = 0;
  if (p !== undefined) for (const b of S.buildings) if (!b.dead && b.owner === p && b.built && BDEFS[b.type].mil) extra++;
  const st = p !== undefined ? aiStyle(p) : PERSONALITIES.balanced;
  // (Sovereign: its army grows SOVEREIGN.armyBuild times as fast, as its Bot Foundry makes it, and wants all its bigger
  // robot limit leaves past its civilians, aiCivCap: an army of 90 and more, to send at a fort in one go)
  const sov = p !== undefined && aiSovereign(p);
  const from = AI_ARMY_FROM * (st.armyFrom || 1), rate = lvl.mult * (st.army || 1) * (sov ? SOVEREIGN.armyBuild : 1);
  // ...and never stops short of the rival's army: it keeps up with it, and a few more.
  let rivalArmy = 0;
  if (p !== undefined) { const e = rivalOf(p); for (const u of S.bots) if (!u.dead && u.owner === e && isArmy(u)) rivalArmy++; }
  const cap = Math.max(sov ? botCap(p) - aiCivCap(p) : AI_ARMY_MAX + botCapMore(), rivalArmy + 6) + Math.max(0, extra - 8);
  // Massing for a march (P.massFor, see aiMarch): that many, the home guard and one for each fort besides.
  const P = p !== undefined ? S.players[p] : null, mass = P && P.massFor && S.time <= P.massFor.until ? P.massFor.need + (P.homeGuard || 1) + extra : 0;
  return Math.max(Math.min(cap, START_WARBOTS + 1 + Math.floor((Math.max(0, S.time - from) / 60) * rate)), Math.min(mass, cap + 10), p !== undefined && !plain ? aiGrow(p, rivalArmy) : 0);
}

/**
 * How far building b reaches as a defence against an army (tiles; 0: it isn't one): a Pulse Turret, Minigun Nest,
 * Mortar Pit, Disruptor Tower, a Bunker with armed warbots inside, a Keep (its roof cannon and gun slots). Loaded or
 * not (a gun that is out of ammo now may not be by the time the squad gets there); not one that is cut off or paused.
 */
function aiDefReach(b) {
  if (b.dead || !b.built || b.cut || b.paused || b.owner < 0) return 0;
  const def = BDEFS[b.type];
  if (b.type === 'turret') return turretRange(b);
  if (def.keep) return Math.max(turretRange(b), KEEP.fire);
  if (def.bunker) return armedIn(b) ? def.range + auraRange(b) : 0;
  if (def.minigun || def.mortar || def.disrupt) return def.range + auraRange(b);
  return 0;
}

/**
 * The defences of `owner` (and its allies) that would fire on an enemy army round tile (x, y), its target there or its
 * flag: each one whose reach comes within `pad` tiles of the spot (a squad stands round what it attacks, and comes in
 * from one side), as { b, v, shield } with what it's worth in warbots (v): a Pulse Turret 3, a Mortar Pit 3 (its shells
 * burst among a squad bunched on its way in), a Minigun Nest 2, a Disruptor Tower 2, a Bunker 2 for each armed warbot
 * inside, a Keep 3 for its roof cannon, 1.3 for each warbot at its gun slots and 1 for each of the rest (they come out
 * to fight); a quarter more for one in a Keep's aura (it fires a quarter faster); and the armed warbots of any other
 * garrison close enough to come out at them (one each). `shield`: its fire comes straight at the squad, so a Bulwark's
 * shield can take it (a Mortar lobs its shells over, a Disruptor's pulse and a sortie's warbots come from every side).
 * Never the building `except`.
 */
function aiGuards(owner, x, y, pad, except) {
  const out = [], cx = x + 0.5, cy = y + 0.5;
  for (const e of S.buildings) {
    if (e === except || e.dead || !e.built || e.owner < 0 || (e.owner !== owner && !allies(e.owner, owner))) continue;
    const def = BDEFS[e.type], r = aiDefReach(e);
    if (r) {
      if (dist2(e.x + 0.5, e.y + 0.5, cx, cy) > (r + pad) * (r + pad)) continue;
      const n = def.keep || def.bunker ? armedIn(e) : 0;
      const v = e.type === 'turret' || def.mortar ? 3 : def.keep ? 3 + 1.3 * Math.min(n, def.slots) + Math.max(0, n - def.slots) : def.bunker ? 2 * n : 2;
      out.push({ b: e, v: v * (!def.keep && keepOver(e) ? 1 / KEEP.rate : 1), shield: !def.mortar && !def.disrupt });
    } else if (def.mil && !def.bunker && e.garrison && e.garrison.length && dist2(e.x + 0.5, e.y + 0.5, cx, cy) <= (SORTIE_REACH + pad) * (SORTIE_REACH + pad)) {
      const n = armedIn(e);
      if (n) out.push({ b: e, v: n, shield: false });
    }
  }
  return out;
}

/** How much of a gun's fire (in warbots) a Bulwark's shield takes when it faces it: about one Pulse Turret's. */
const AI_SHIELD_TAKES = 2.25;
/**
 * The gun covering tile (x, y) for `owner` that a squad there should knock out first (aiGuards: a Pulse Turret, Minigun
 * Nest, Mortar Pit, Disruptor Tower or Bunker, the strongest, then the nearest, and `ok` of it if given), or 0. Not a
 * Keep or other fort: those are taken, not knocked out first.
 */
function aiFirstGun(owner, x, y, except, ok) {
  let best = null;
  for (const e of aiGuards(owner, x, y, 2, except)) {
    const def = BDEFS[e.b.type];
    if ((def.mil && !def.bunker) || !aiDefReach(e.b) || (ok && !ok(e.b))) continue;
    if (!best || e.v > best.v || (e.v === best.v && (dist2(e.b.x, e.b.y, x, y) - dist2(best.b.x, best.b.y, x, y) || e.b.id - best.b.id) < 0)) best = e;
  }
  return best ? best.b.id : 0;
}

/**
 * What guards g (aiGuards) come to against a squad led by `shields` Bulwarks: each Bulwark faces one gun firing
 * straight at the squad (the strongest left), and its shield takes up to AI_SHIELD_TAKES of that gun's worth (never
 * more than three quarters of it: shots get round it, and it's down a while once worn through). The rest counts in full.
 */
function aiFire(g, shields) {
  let f = 0, k = shields || 0;
  for (const e of g.slice().sort((a, c) => c.v - a.v || a.b.id - c.b.id)) {
    f += e.v;
    if (k > 0 && e.shield) { f -= Math.min(e.v * 0.75, AI_SHIELD_TAKES); k--; }
  }
  return f;
}

/**
 * What stands guard round building b besides its garrison (in warbots, rounded up): its owner's defences that
 * reach within two tiles of it (aiGuards: Pulse Turrets, Minigun Nests, Mortar Pits, Disruptor Towers, Bunkers,
 * Keeps, and the garrisons close enough to sortie), less what `shields` Bulwarks leading the attack take (aiFire),
 * plus its owner's warbots out in the field within 7 (on a rally flag, say).
 */
function guardsNear(b, shields) {
  let n = aiFire(aiGuards(b.owner, b.x, b.y, 2, b), shields);
  for (const u of S.bots) if (!u.dead && !u.inside && u.owner === b.owner && isArmy(u) && dist2(u.x, u.y, b.x + 0.5, b.y + 0.5) <= 49 && u.kh !== 1) n++;
  return Math.ceil(n - 1e-9);
}

/**
 * The army units of p's garrisons that an attack on `target` (sendAttack with `all`) or a flag at tile `target`
 * (sendToRally with `rear`, for all = 'flag'; with rear 'all', every garrison's, for all = 'storm') could send: { n, shields, by }, how many, how many of them Bulwarks
 * (they go first, sent with `lead`: a spare place in a garrison that has one goes to it), and per garrison, nearest
 * first, as they are drawn on ([spare, Bulwarks]).
 */
function aiSpare(p, target, all) {
  const out = { n: 0, shields: 0, by: [] };
  const flag = all === 'flag' || all === 'storm', rear = all === 'storm' ? 'all' : true;
  const srcs = flag ? rallySources(p, target.x, target.y, rear, false) : attackSources(p, target, false, all);
  for (const b of srcs) {
    const n = flag ? spareFrom(b, rear, false) : spareArmed(b, false, all);
    let sh = 0;
    for (const id of b.garrison) { const u = getE(id); if (u && botArmed(u) && BOTS[u.type].shield) sh++; }
    sh = Math.min(sh, n);
    out.n += n; out.shields += sh; out.by.push([n, sh]);
  }
  return out;
}
/** How many Bulwarks are among the first k units sent from spare `sp` (aiSpare): garrisons are drawn on nearest first. */
function aiShieldsIn(sp, k) {
  let sh = 0;
  for (const [n, s] of sp.by) { if (k <= 0) break; sh += Math.min(s, k); k -= n; }
  return sh;
}
/**
 * The squad to send from spare `sp` against something that takes need(shields) army units with that many Bulwarks
 * leading (and `help` already at it): { count, need }, count 0 when it can't be done. It sends a couple more than it
 * needs where it can, and works out the need again if the Bulwarks are in garrisons further off than that squad draws on.
 */
function aiSquad(sp, need, help) {
  let n = need(sp.shields), k = Math.min(sp.n, n - help + 2);
  const sh = aiShieldsIn(sp, k);
  if (sh < sp.shields) { n = need(sh); k = Math.min(sp.n, n - help + 2); }
  return sp.n > 0 && sp.n + help >= n ? { count: Math.max(1, k), need: n } : { count: 0, need: n };
}

/**
 * Raids: every few minutes a small band of warbots goes to the enemy's busiest road clear of its
 * turrets and garrisons, shoots up passing haulers, tears up the road (then hits whatever stands
 * near it), and comes home: RAID_TIME after it gets there, or as soon as it is outnumbered.
 */
const RAID_GAP = { easy: 320, medium: 250, normal: 180, hard: 120, warlord: 90, sovereign: 90 };
const RAID_TIME = 60;    // seconds a raid lasts before the raiders head home
const RAID_FIRST = 200;  // the first raid comes this long after the grace period
function aiRaid(p, lvl) {
  const P = S.players[p], enemy = S.scen && typeof scenRaidFoe === 'function' && scenRaidFoe(p) >= 0 ? scenRaidFoe(p) : rivalOf(p); // (a co-op scenario's rival raids the colony it names: Supply line's home, js/scenarios.js)
  // A raid made by an Army Group (aiGroupRaid): the Raid order does the rest. When it's home (or gone), the group is
  // broken up and its units go back to their garrisons; past its time, it's called out.
  if (P.raid && P.raid.g) {
    const g = agById(P.raid.g);
    if (!g || g.owner !== p || g.ord.k !== 'raid' || g.ord.done || !agMembers(g).length) {
      if (g && g.owner === p) agDisband(g, true);
      P.raid = null;
      P.nextRaid = S.time + (RAID_GAP[S.difficulty] || 170) / (aiStyle(p).raids || 1);
    } else if (S.time > P.raid.until && (g.ord.at | 0) === 0) agRaidOut(g, agFlag(g), 'time');
    return;
  }
  if (P.raid) {
    const r = rallyById(P.raid.id), band = r ? rallyMembers(P.raid.id) : [];
    // A Salvager's band forms up out of the enemy's land first (P.raid.to: the road tile it is going for, see below): once
    // the first of it gets there, the flag moves on to the road, and it has two seconds a tile and half a minute more.
    if (r && P.raid.to !== undefined && band.some((u) => dist2(u.x, u.y, r.x, r.y) <= 9)) {
      const ti = P.raid.to % S.W, tj = (P.raid.to / S.W) | 0;
      P.raid.until = S.time + 30 + 2 * dist(ti, tj, r.x, r.y);
      r.x = ti + 0.5; r.y = tj + 0.5; r.raid = true; delete P.raid.to;
      return;
    }
    // The raid's clock starts when the first raider reaches the flag (P.raid.at; it used to start as they set off, and
    // bands were called home before they got there), and the band comes home early when the enemy warbots within 5
    // tiles of it outnumber it.
    if (r && P.raid.at === 0 && P.raid.to === undefined && band.some((u) => dist2(u.x, u.y, r.x, r.y) <= 9)) { P.raid.at = S.time; P.raid.until = S.time + RAID_TIME + (P.raid.convoy ? 60 : 0); } // (waiting for a convoy: a minute more)
    let them = 0;
    if (band.length) {
      let cx = 0, cy = 0;
      for (const u of band) { cx += u.x / band.length; cy += u.y / band.length; }
      for (const u of S.bots) if (!u.dead && !u.inside && u.owner >= 0 && foes(u.owner, p) && isArmy(u) && dist2(u.x, u.y, cx, cy) <= 25 && u.kh !== 1) them++;
    }
    if (!r || S.time > P.raid.until || !band.length || them > band.length) {
      if (r) recallRally(P.raid.id);
      P.raid = null;
      P.nextRaid = S.time + (RAID_GAP[S.difficulty] || 170) / (aiStyle(p).raids || 1);
    }
    return;
  }
  if (aiMassing(p)) return; // (a decisive march first)
  const st = aiStyle(p);
  if (S.time < (P.nextRaid || lvl.grace + RAID_FIRST * (st.raidFirst || 1))) return;
  P.nextRaid = S.time + 30; // nothing worth raiding yet: look again soon
  if (HEAT.of !== S || !HEAT.flow) return;
  // Keep clear of every defence (Pulse Turrets, Minigun Nests, Bunkers, Mortar Pits, Disruptor Towers, Keeps: what they
  // reach, and the three and a half tiles round the flag where the raiders spread out and hit what stands), and of
  // garrisons with warbots in them.
  // (A Salvager keeps 10 tiles clear of any fort with an armed warbot in it, and 8 of enemy warbots out in the field:
  // most of its bands that never got there were met by them on the way.)
  const H = !!st.harass, guards = [];
  for (const b of S.buildings) {
    if (b.dead || b.owner < 0 || !foes(b.owner, p) || !b.built) continue;
    const r = aiDefReach(b);
    if (r) guards.push({ x: b.x, y: b.y, r2: (r + 3.5) * (r + 3.5) });
    else if (BDEFS[b.type].mil && armedIn(b) >= (H ? 1 : 2)) guards.push({ x: b.x, y: b.y, r2: H ? 100 : 56 }); // (beyond where a garrison sorties)
  }
  if (H) for (const u of S.bots) if (!u.dead && !u.inside && u.owner >= 0 && foes(u.owner, p) && isArmy(u) && u.kh !== 1) guards.push({ x: u.x, y: u.y, r2: 64 });
  // (A Salvager counts what its band can wreck once the road is cut, too: half as much again for each of the enemy's
  // working buildings, Fuel Stations and Depots within 3 tiles.)
  const econ = H ? S.buildings.filter((b) => !b.dead && b.owner === enemy && !fogHid(b) && b.built && !BDEFS[b.type].mil && (BDEFS[b.type].staff || BDEFS[b.type].charger || BDEFS[b.type].store)) : null;
  // (A Salvager's favourite of all: the road the enemy's trade convoys run, its Terminals' lanes (see doHaul), out of
  // the guns' reach. It waits a minute longer there for one.)
  const lanes = H ? aiConvoyLanes(enemy) : null;
  const spots = [];
  for (let t = 0; t < S.W * S.H; t++) {
    if (!S.road[t] || wayOwner(t) !== enemy) continue;
    const lane = !!lanes && lanes.has(t);
    if (HEAT.flow[t] < 1 && !lane) continue;
    const i = t % S.W, j = (t / S.W) | 0;
    if (guards.some((g) => dist2(g.x, g.y, i, j) < g.r2)) continue;
    let sc = HEAT.flow[t] - dist(i, j, S.W / 2, S.H / 2) * 0.05;
    if (H && sc > 0) { let n = 0; for (const b of econ) if (dist2(b.x, b.y, i, j) <= 9) n++; sc *= 1 + 0.5 * Math.min(n, 4); }
    if (lane) sc = (Math.max(sc, 1) + 4) * 3;
    spots.push({ t, s: sc, lane });
  }
  // Rail raids (the owner's call, Dec 5 2026): the enemy's track where it hurts, a line its trains run on (the more trains
  // the better), its junctions and the track by its stations first (aiRailSpots).
  for (const sp of aiRailSpots(p, enemy, guards)) spots.push(sp);
  if (S.scen && typeof scenRaidBonus === 'function') for (const sp of spots) sp.s += scenRaidBonus(sp.t); // (Supply line: the road and track up to the front first)
  const size = st.raidSize || 3;
  const cave = S.ug ? aiCaveSpots(p, guards) : []; // (a foe's cave it knows of, now and then: aiCaveSpots)
  if (cave.length) spots.splice(0, spots.length, ...cave);
  else if (S.ug && aiCaveForce(p, lvl)) return; // (guns over all of it: in force)
  // Now and then (Medium and up), a foe's Maglev line instead: a pylon or a Terminal no gun covers (aiMagCut).
  if (!cave.length && aiMagCut(p, guards, size, st)) return;
  if (!spots.length) return;
  spots.sort((a, c) => c.s - a.s || a.t - c.t);
  // Every other raid, with a Torch of ours ready to burn (a full tank, in a garrison), on an enemy that farms: the
  // busiest road near its farmland instead, and the Torch goes along to scorch it (aiRaidTorch, aiRaidScorch).
  let pick = spots, farmRaid = false;
  if (!cave.length && !((P.raidN || 0) % 2) && S.bots.some((u) => !u.dead && u.owner === p && BOTS[u.type].flame && u.inside && scorchReady(u))) {
    const farms = aiFoeFarms(p), near = spots.filter(({ t }) => farms.some((f) => dist2(f.x, f.y, t % S.W, (t / S.W) | 0) <= AI_SCORCH_NEAR * AI_SCORCH_NEAR));
    if (near.length) { pick = near; farmRaid = true; }
  }
  // The busiest stretch whose way in doesn't run through the reach of a gun (the army goes round where it can: if the
  // way there still crosses one, there's no way round it); a few tried, from the best down.
  for (const { t, lane } of pick.slice(0, 4)) {
    const i = t % S.W, j = (t / S.W) | 0;
    // (A Salvager's band may take the last warbot of a fort behind the lines: rear, see rallySources.)
    // (A Commander or Warlord quiet for minutes late in a war keeps one back, not two: aiQuiet.)
    if (rallyAvailable(p, i, j, H) < size + (aiQuiet(p) ? Math.min(1, st.raidKeep ?? 2) : st.raidKeep ?? 2)) return; // keep enough warbots at home (a Raider sends all it can spare)
    if (aiRouteHot(p, i, j)) continue;
    // (Until they get there the raid has a walking allowance: two seconds a tile from home, and half a minute.) A
    // Salvager plants its flag first on the way there, out of the enemy's land (4 tiles clear of it), so the enemy's
    // warbots aren't waiting at the road when it arrives (they answer a flag in their land: aiCounterRaid).
    const L = getE(P.lander), stage = H && L && !cave.length ? aiRaidStage(p, t, L) : -1;
    const at = stage >= 0 ? stage : t, ai = at % S.W, aj = (at / S.W) | 0;
    // (As an Army Group with the Raid order, but a Torch's farm raid: aiGroupRaid.)
    if (!farmRaid && aiGroupRaid(p, t, stage, size, H, lane, L)) { P.raidN = (P.raidN || 0) + 1; P.lastRaidGo = S.time; if (cave.length) P.caveRaid = S.time; return; }
    const { sent, rally } = sendToRally(p, ai, aj, size, H);
    if (sent) {
      rally.raid = stage < 0;
      P.raid = { id: rally.id, at: 0, until: S.time + RAID_TIME + 30 + 2 * (L ? dist(ai, aj, L.x, L.y) : 30) };
      if (stage >= 0) P.raid.to = t;
      if (lane) P.raid.convoy = true;
      P.raidN = (P.raidN || 0) + 1; P.lastRaidGo = S.time; if (cave.length) P.caveRaid = S.time;
      if (farmRaid) aiRaidTorch(p, rally, ai, aj);
    }
    return;
  }
}

/**
 * Raids on a foe's cave (caves under the map: js/caves.js). Rivals dig, survey and settle none, but one that knows of a foe's
 * (kn: it saw the traffic, heard the drilling or has been inside, the same as a person) raids it like a road: at most one raid in
 * UG.raid seconds goes there. Its spots: road down there, busy road first, track, and the ground beside each working building;
 * none that a gun covers (`guards`): under guns a bigger band goes instead (aiCaveForce). The attacks and marches pick what stands
 * in such a cave like anything on the surface. In a free-for-all, only the cave of the colony whose turn it is (aiFaces).
 */
function aiCaveSpots(p, guards) {
  const W = S.W, N = W * S.H, out = [], face = aiFaces(p);
  if (S.time - (S.players[p].caveRaid ?? -1e9) < UG.raid || !S.ug.c.some((c) => ugKnows(p, c) >= 3)) return out;
  const add = (t, s) => { const i = t % W, j = (t / W) | 0; if (!guards.some((g) => dist2(g.x, g.y, i, j) < g.r2)) out.push({ t, s, lane: false }); };
  for (let t = N; t < W * S.ug.rows; t++) if (S.road[t] && !ugHides(p, t) && wayOwner(t) >= 0 && foes(wayOwner(t), p) && (face < 0 || wayOwner(t) === face)) add(t, HEAT.flow[t] * 2 + 1); else if (S.rail && S.rail[t] && !ugHides(p, t) && railRaidable(t, p) && (face < 0 || wayOwner(t) === face)) add(t, 5); // (and its track: raiders tear that up as they do up here)
  for (const b of S.buildings) {
    if (b.dead || b.y < S.H || b.owner < 0 || !foes(b.owner, p) || isWild(b.owner) || (face >= 0 && b.owner !== face) || ugHides(p, tIdx(b.x, b.y))) continue;
    const v = agRaidValue(b);
    if (!v) continue;
    for (const [i, j] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const t = tIdx(b.x + i, b.y + j); if (walkable(t) && !S.bAt[t]) { add(t, v * 3); break; } }
  }
  return out;
}
/**
 * When guns cover all of a foe's cave it knows of, so that no raid goes there: a band big enough to beat them, sent as a march is (a
 * flag by the easiest building there, the gun over it first), once in UG.raid seconds at most. Not while clearly outnumbered (a
 * quarter more than its own army), and with half of its own at most. True once sent. It never shares its robots with a storm: it is
 * P.march, so it waits for a march or a storm to end and they for it, and aiRaid isn't reached while a wave gathers (aiMassing).
 */
function aiCaveForce(p, lvl) {
  const P = S.players[p], hz = homeZone(p);
  if (S.time - (P.caveRaid ?? -1e9) < UG.raid || (P.march && rallyById(P.march)) || P.stormOn || P.homeFirst > S.time) return false;
  const army = aiArmyOf(p), face = aiFaces(p);
  let best = null;
  for (const b of S.buildings) {
    if (b.dead || b.y < S.H || !b.built || b.owner < 0 || !foes(b.owner, p) || isWild(b.owner) || (face >= 0 && b.owner !== face) || !agRaidValue(b) || ugHides(p, tIdx(b.x, b.y)) || aiArmyOf(b.owner) > army * 1.25) continue;
    const at = [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([i, j]) => tIdx(b.x + i, b.y + j)).find((t) => walkable(t) && !S.bAt[t] && S.zone[t] === hz);
    if (at === undefined) continue;
    const i = at % S.W, j = (at / S.W) | 0, sp = aiSpare(p, { x: i, y: j }, 'flag'), rp = aiSharp(p) ? aiRoutePrice(p, i, j) : null;
    if (rp && rp.later) return false; // (its way is looked at next think: AI_LATER)
    const need = Math.max(aiTakeNeed(b, lvl, sp.shields), rp ? rp.need(sp.shields) : 0), n = Math.min(22, army >> 1, sp.n, Math.max(lvl.threshold, need + 2));
    if (n >= need && !aiBeaten(P, b, n) && (!best || need < best.need)) best = { b, i, j, n, need };
  }
  if (!best) return false;
  const { sent, rally, breach } = sendToRally(p, best.i, best.j, best.n, true, false, true);
  if (sent && breach && breach.need > breach.shots) { recallRally(rally.id); aiWalled(P, best.b); return false; }
  if (!sent) return false;
  rally.first = aiFirstGun(best.b.owner, best.i, best.j) || best.b.id;
  if (aiSharp(p)) rally.sweep = 1; // (it breaks the guns it comes to, as aiMarch's do)
  P.march = rally.id; P.lastMarch = P.caveRaid = P.lastRaidGo = S.time; P.marchN = sent;
  (P.fights = P.fights || []).push({ x: best.b.x, y: best.b.y, n: sent, t: S.time, ids: rallyMembers(rally.id).map((u) => u.id) });
  return true;
}
/**
 * Rail raid spots on `enemy`'s track for rival p's raids (aiRaid): track a raid can tear up (railRaidable) on a stretch its
 * trains run (AI_RAIL_RAID.train a train on it), a junction AI_RAIL_RAID.junc more and within AI_RAIL_RAID.near tiles of
 * one of its Rail Stations AI_RAIL_RAID.station more, kept clear of `guards` as road spots are. Scored on the road spots'
 * scale (HEAT.flow: about TRAFFIC_BUSY on a busy road). Only the best few of each stretch.
 */
const AI_RAIL_RAID = { train: 6, most: 3, junc: 6, station: 4, near: 6 };
function aiRailSpots(p, enemy, guards) {
  if (!S.rail || enemy < 0) return [];
  const comp = railNet().comp, B = railBlocks(), per = new Map();
  for (const u of S.bots) if (!u.dead && u.owner === enemy && BOTS[u.type].rail) {
    const t = u.inside ? (railPlatforms(getE(u.inside).x, getE(u.inside).y)[0] ?? -1) : botTile(u), c = t >= 0 ? comp[t] : -1;
    if (c >= 0) per.set(c, (per.get(c) || 0) + 1);
  }
  if (!per.size) return [];
  const sts = S.buildings.filter((b) => !b.dead && b.owner === enemy && !fogHid(b) && BDEFS[b.type].station);
  const best = new Map();
  for (let t = 0; t < S.W * S.H; t++) {
    if (!S.rail[t] || !per.has(comp[t]) || !railRaidable(t, p) || wayOwner(t) !== enemy) continue;
    const i = t % S.W, j = (t / S.W) | 0;
    if (guards.some((g) => dist2(g.x, g.y, i, j) < g.r2)) continue;
    let sc = AI_RAIL_RAID.train * Math.min(per.get(comp[t]), AI_RAIL_RAID.most) - dist(i, j, S.W / 2, S.H / 2) * 0.05;
    if (B.junc[t]) sc += AI_RAIL_RAID.junc;
    if (sts.some((b) => dist2(b.x, b.y, i, j) <= AI_RAIL_RAID.near * AI_RAIL_RAID.near)) sc += AI_RAIL_RAID.station;
    const c = comp[t], list = best.get(c) || [];
    list.push({ t, s: sc, lane: false, rail: true });
    best.set(c, list);
  }
  const out = [];
  for (const list of best.values()) { list.sort((a, b) => b.s - a.s || a.t - b.t); out.push(...list.slice(0, 3)); }
  return out;
}

/**
 * Cutting a foe's Maglev line (Medium and up): in place of a road raid, at most once every AI_MAGCUT.every seconds and
 * never two raids running, a band of a raid's size (one more when it can spare it) goes for a building of a running line (pods on it)
 * that no gun covers, clear of every garrison the raid keeps clear of (`guards`, see aiRaid) and of as many armed
 * warbots as the band within AI_MAGCUT.fort tiles. Prefer the middle third of a long line, away from its Terminals.
 * If a target has no safe approach, try the next. The band shoots its target first and is recalled once it falls.
 */
const AI_MAGCUT = { every: 300, long: MAGLEV.spacing * 4, term: 12, pylon: 7, far: 0.08, fort: 8 };
function aiMagCut(p, guards, size, st) {
  const P = S.players[p], L = getE(P.lander);
  if (S.difficulty === 'easy' || !L || S.time - (P.magCutT ?? -999) < AI_MAGCUT.every || (P.raidN || 0) % 2 !== 1) return false;
  const z = homeZone(p), forts = S.buildings.filter((f) => !f.dead && f.built && f.owner >= 0 && foes(f.owner, p) && BDEFS[f.type].mil), face = aiFaces(p);
  const targets = [];
  for (const b of S.buildings) {
    if (b.dead || !b.built || b.owner < 0 || isWild(b.owner) || !foes(b.owner, p) || (face >= 0 && b.owner !== face)) continue;
    const d = BDEFS[b.type];
    if (!d.pylon && !d.magterm) continue;
    const ends = magLineOf(b);
    if (!ends || !linePods(ends[0]).length) continue; // (a line that carries something)
    if (gunCovers(p, tIdx(b.x, b.y)) || guards.some((g) => dist2(g.x, g.y, b.x, b.y) < g.r2)) continue;
    // (Less where a fort near it would sortie, or the foe's warbots stand: a band sent at a Terminal by an Outpost was
    // met there and called home before it fired a shot.)
    let near = 0;
    for (const f of forts) if (f.owner === b.owner && dist2(f.x, f.y, b.x, b.y) <= AI_MAGCUT.fort * AI_MAGCUT.fort) near += armedIn(f);
    near += agFoesNear(p, b.x + 0.5, b.y + 0.5, AI_MAGCUT.fort);
    if (near >= size) continue;
    let middle = false;
    if (d.pylon) {
      const [A, B] = ends, length = magPathLen(magPathOf(A, B));
      if (length >= AI_MAGCUT.long) {
        const along = magSpotD(A, B, b.k);
        middle = along >= length / 3 && along <= length * 2 / 3;
      }
    }
    const score = (d.magterm ? AI_MAGCUT.term : AI_MAGCUT.pylon) - dist(b.x, b.y, L.x, L.y) * AI_MAGCUT.far - near * 4;
    targets.push({ b, middle, score });
  }
  targets.sort((a, b) => b.middle - a.middle || b.score - a.score || a.b.id - b.b.id);
  for (const { b } of targets) {
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const i = b.x + di, j = b.y + dj;
      if (!inMap(i, j)) continue;
      const t = tIdx(i, j);
      if (!walkable(t) || S.bAt[t] || S.zone[t] !== z || gunCovers(p, t)) continue;
      const n = Math.min(size + 1, rallyAvailable(p, i, j, !!st.harass) - (st.raidKeep ?? 2));
      if (n < size || aiRouteHot(p, i, j)) continue;
      const { sent, rally } = sendToRally(p, i, j, n, !!st.harass);
      if (!sent) continue;
      rally.target = b.id;
      P.raid = { id: rally.id, at: 0, until: S.time + RAID_TIME + 30 + 2 * dist(i, j, L.x, L.y) };
      P.raidN = (P.raidN || 0) + 1; P.magCutT = S.time;
      P.magCuts = (P.magCuts || 0) + 1;
      return true;
    }
  }
  return false;
}

/**
 * Rivals use Army Groups: under siege (P.homeCall; not a Salvager, whose home guard is thin by doctrine) the warbots the
 * Command Base keeps (P.homeGuard) come out of it as a group, "Home Guard", on Defend area round the base
 * (AI_GUARD_RAD tiles): they take on what comes into that circle and come back, instead of each sortieing on its own.
 * Half a minute after the siege lifts the group is broken up and they go back in. Its behaviours are the defaults.
 */
const AI_GUARD_RAD = 8, AI_GUARD_LINGER = 30;
function aiHomeGuard(p, lander, siege) {
  const P = S.players[p];
  let g = P.guardG ? agById(P.guardG) : null;
  if (g && g.owner !== p) g = null;
  if (siege) P.guardT = S.time;
  if (!g) {
    P.guardG = 0;
    if (!siege || agList(p).length >= AGROUP.max) return;
    const us = [];
    while (us.length < (P.homeGuard || 0) && spareFrom(lander, false, false) > 0) { const u = takeArmed(lander, false); if (!u) break; u.inside = 0; u.path = null; u.task = null; us.push(u); }
    if (us.length < 2) { for (const u of us) goGarrison(u); return; }
    const gid = agNew(p, []);
    g = typeof gid === 'number' ? agById(gid) : null;
    if (!g) { for (const u of us) goGarrison(u); return; }
    g.name = 'Home Guard'; g.size = us.length;
    agTake(g, us);
    agSetOrder(g, 'defend', [], AI_GUARD_RAD);
    P.guardG = g.id;
    return;
  }
  if (!agMembers(g).length || S.time - (P.guardT || 0) > AI_GUARD_LINGER) { agDisband(g, true); P.guardG = 0; }
}

/**
 * Rivals use Army Groups (stage 2 of the owner's design): a raid goes out as a group of its own, "Raiders", with the Raid
 * order on the road tile t that aiRaid picked (that road first, then whatever the order finds worth hitting within
 * AI_RAID_RAD tiles, out of the guns' reach both ways), raiding once: it pulls out when the trade turns bad (losses,
 * enemy reinforcements, damage, Ammo, time) and comes home, where the group is broken up (aiRaid). A Salvager's forms up
 * at `stage` first, out of sight. The squad is drawn as sendToRally draws a raid's (`rear`: a fort's last warbot too).
 * True if it went.
 */
const AI_RAID_RAD = 8;
function aiGroupRaid(p, t, stage, size, rear, lane, L) {
  if (!L || agList(p).length >= AGROUP.max) return false;
  const ti = t % S.W, tj = (t / S.W) | 0, us = [];
  for (const b of rallySources(p, ti, tj, rear, false)) {
    while (spareFrom(b, rear, false) > 0 && us.length < size) {
      const u = takeArmed(b, false);
      if (!u) break;
      suitUp(u);
      u.inside = 0; u.path = null; u.task = null;
      us.push(u);
    }
  }
  if (!us.length) return false;
  const gid = agNew(p, []), g = typeof gid === 'number' ? agById(gid) : null;
  if (!g) { for (const u of us) goGarrison(u); return false; }
  g.name = 'Raiders';
  g.size = us.length;
  agTake(g, us);
  if (agSetOrder(g, 'raid', [[ti, tj]], AI_RAID_RAD, 0, 0)) { agDisband(g, true); return false; }
  g.ord.tk = 'road'; g.ord.tg = t;
  if (stage >= 0) { g.ord.sx = stage % S.W; g.ord.sy = (stage / S.W) | 0; }
  S.players[p].raid = { g: g.id, until: S.time + RAID_TIME + (lane ? 60 : 0) + 30 + 2 * ugD(ti, tj, L.x, L.y) };
  return true;
}

/** The road tiles player q's trade convoys drive (the lanes of its Trade Terminals that run a route). */
function aiConvoyLanes(q) {
  const out = new Set();
  if (q < 0) return out;
  for (const b of S.buildings) if (!b.dead && b.built && b.owner === q && BDEFS[b.type].terminal && b.route && b.lane) for (const t of b.lane) out.add(t);
  return out;
}

/** Built Bio Farms of p's enemies that still have soil to work. */
function aiFoeFarms(p) { return S.buildings.filter((b) => !b.dead && b.built && b.type === 'farm' && b.owner >= 0 && foes(b.owner, p) && !b.depleted); }

/**
 * Scorched earth on a raid: a Torch with a full tank on our raid's flag (and not in a fight) burns the nearest patch
 * of an enemy Bio Farm's soil within AI_SCORCH_REACH tiles of it that no enemy gun covers, one patch each (its whole
 * tank: doScorch), then refills and comes back to the flag if the raid's still on. A farmland raid (AI_SCORCH_NEAR:
 * a road that near an enemy farm) takes a Torch along (aiRaidTorch).
 */
const AI_SCORCH_NEAR = 6, AI_SCORCH_REACH = 8;
function aiRaidScorch(p) {
  const P = S.players[p];
  if (!P.raid) return;
  const torches = rallyMembers(P.raid.id).filter((u) => BOTS[u.type].flame && u.task && u.task.type === 'hold' && !u.fight && scorchReady(u));
  if (!torches.length) return;
  const farms = aiFoeFarms(p), r2 = BDEFS.farm.radius * BDEFS.farm.radius + 0.3, R = AI_SCORCH_REACH;
  if (!farms.length) return;
  const taken = new Set();
  for (const v of S.bots) if (!v.dead && v.task && v.task.type === 'scorch') taken.add(v.task.tile);
  for (const u of torches) {
    const ui = Math.floor(u.x), uj = Math.floor(u.y), zone = S.zone[tIdx(ui, uj)];
    let best = -1, bd = Infinity;
    for (let j = uj - R; j <= uj + R; j++) for (let i = ui - R; i <= ui + R; i++) {
      if (!inMap(i, j)) continue;
      const t = tIdx(i, j), d = dist2(i, j, ui, uj);
      if (d >= bd || !S.fert[t] || taken.has(t) || S.zone[t] !== zone || scorchTileWhy(t, p) || gunCovers(p, t)) continue;
      if (!farms.some((f) => dist2(f.x, f.y, i, j) <= r2)) continue;
      bd = d; best = t;
    }
    if (best < 0) continue;
    taken.add(best);
    u.resume = { type: 'hold', rally: u.task.rally, slot: u.task.slot };
    u.task = { type: 'scorch', tile: best };
    u.path = null;
  }
}

/** A farmland raid (rally r, at (i, j)): one Torch with a full tank from our nearest garrison goes too, if none is in the squad. */
function aiRaidTorch(p, r, i, j) {
  if (rallyMembers(r.id).some((u) => BOTS[u.type].flame)) return;
  for (const b of rallySources(p, i, j, false, false)) {
    const k = b.garrison.findIndex((id) => { const u = getE(id); return !!u && BOTS[u.type].flame && scorchReady(u) && freeToGo(u, b); });
    if (k < 0) continue;
    const u = getE(b.garrison[k]), slot = rallyMembers(r.id).length;
    b.garrison.splice(k, 1);
    suitUp(u);
    u.inside = 0; u.path = null;
    u.task = { type: 'hold', rally: r.id, slot };
    return;
  }
}

/**
 * Where a Salvager's band forms up before a raid on road tile t: the first tile on the straight way back from t to its
 * Command Base L that its warbots can walk to and that lies 4 tiles clear of every rival's land, if that is within
 * 24 tiles of t; else -1 (it goes straight there).
 */
function aiRaidStage(p, t, L) {
  const ti = t % S.W, tj = (t / S.W) | 0, D = dist(ti, tj, L.x, L.y), z = S.zone[t];
  for (let k = 1; k <= Math.min(24, D); k++) {
    const i = Math.round(ti + ((L.x - ti) * k) / D), j = Math.round(tj + ((L.y - tj) * k) / D);
    if (!inMap(i, j)) continue;
    const u = tIdx(i, j);
    if (S.zone[u] !== z || !walkable(u) || S.bAt[u]) continue;
    if (!rivalLandNear(p, i, j, 4)) return k < 3 ? -1 : S.forest ? woodShade(p, u) : u; // (The Giant Forest: it meets under the trees)
  }
  return -1;
}

/**
 * Does the way p's army would take to tile (i, j), from the nearest of its garrisons that could send warbots there,
 * cross ground an enemy gun reaches (dangerMap)? (Routes on the march go round guns where they can: see routeOpts.)
 * True too if there's no way there.
 */
function aiRouteHot(p, i, j) {
  const src = rallySources(p, i, j, false, false)[0];
  if (!src) return true;
  const u = { owner: p, type: 'warbot', x: src.x + 0.5, y: src.y + 0.5, ammo: WARBOT_AMMO, fight: 0 };
  const path = squadRoute(u, tIdx(src.x, src.y), i, j);
  if (!path) return true;
  const m = dangerMap(p);
  return path.some((t) => (m[t] & 1) === 1);
}

/**
 * The sharper Warlord (Dec 6 2026, the owner's ask after their Long haul and Standard games: tough and efficient, fair,
 * no bonuses). The rules it plays by besides the rest, each a counter to how the owner beat it: it prices the way to
 * a target, not only the target (aiRoutePrice); it leaves alone guns that cover nothing worth the army (aiGunThreats) and
 * keeps no Trade Terminal out past the middle under the foe's guns. A function of the player so that the Warlord bench
 * can keep it off for its turtler (tools/warlord-bench.js).
 */
function aiSharp(p) { return S.mode !== 'colony' && diffAtLeast('warlord') && !!S.players[p] && !!S.players[p].ai; }

/*
 * Sovereign's plan against a turtle (the owner's call, Dec 17 2026: they beat every Warlord by walling in, so the top
 * level must not feed armies into the walls). A function of the player so that the Warlord bench can keep it off for
 * its turtler (tools/warlord-bench.js). Every AI_SOV.every s it looks at its rival (aiTurtled): a turtle has AI_SOV.guns
 * guns or more (Pulse Turrets, Minigun Nests, Mortar Pits, Bunkers, Keeps, Disruptor Towers, Flak Guns; a Wall
 * section counts a quarter) and few warbots out past its own land. While it faces one (held AI_SOV.hold s past the last
 * sighting):
 * (a) it feeds no army into the walls: an attack or march on a target under guns needs AI_SOV.margin times what it
 *     takes (aiSovMargin), and it expands instead, an Outpost every AI_SOV.expand s to the free fields, one site more;
 * (b) a march sets off with a second band at the weakest place on the far side of the walls (aiSovFeint), so the
 *     turtle is hit from two sides at once;
 * (c) it shells the walls from out of their reach: Mortar Pits on its land 7 to 10 tiles from the turtle's guns, beyond
 *     every gun but a Mortar Pit, more as the game goes on (AI_SOV.pits), an Outpost pushed up to bring them in reach
 *     (aiSovPits), and every Mortar Pit it has aimed at the turtle's guns, walls and forts in reach while no army comes
 *     at it (aiSovAim), as a player aims one; its Missiles soften the same place (P.soften), and its army goes in once
 *     the guns there are down (the margin above).
 */
const AI_SOV = { foundry2: 600, every: 15, guns: 6, out: 0.3, hold: 180, margin: 1.6, jamR: 15, jamMin: 10, expand: 90, pits: [[0, 2], [1200, 4], [2100, 6], [3000, 8]],
  near: 9.2, clear: 1.6, outGap: 60, feint: 4, feintFar: 16, aimEvery: 4 };
function aiSovereign(p) { return S.mode !== 'colony' && diffAtLeast('sovereign') && !!S.players[p] && !!S.players[p].ai; }
/** The guns that make a turtle (aiTurtled): what fires on an army, or a Flak Gun. */
function aiSovGun(b) { return !b.dead && b.built && (aiDefReach(b) > 0 || BDEFS[b.type].flak || (BDEFS[b.type].keep && b.owner >= 0)); }
/** Whether p (at Sovereign) faces a turtle now: P.turtle, worked out every AI_SOV.every s. */
function aiTurtled(p) {
  const P = S.players[p];
  if (!aiSovereign(p)) return false;
  if (S.time - (P.sovT ?? -1e9) < AI_SOV.every) return !!(P.turtle && S.time < P.turtle.until);
  P.sovT = S.time;
  const e = rivalOf(p);
  if (e < 0) { P.turtle = null; return false; }
  let guns = 0, army = 0, out = 0;
  for (const b of S.buildings) if (b.owner === e && !b.dead && b.built) guns += aiSovGun(b) ? 1 : BDEFS[b.type].barrier ? 0.25 : 0;
  for (const u of S.bots) {
    if (u.dead || u.owner !== e || !isArmy(u)) continue;
    army++;
    if (!u.inside && S.owner[tIdx(clamp(Math.floor(u.x), 0, S.W - 1), clamp(Math.floor(u.y), 0, S.H - 1))] !== e) out++;
  }
  if (guns >= AI_SOV.guns && out <= Math.max(3, army * AI_SOV.out)) P.turtle = { e, guns: Math.round(guns), until: S.time + AI_SOV.hold };
  return !!(P.turtle && S.time < P.turtle.until);
}
/** How many times what an attack on b takes p sends, facing a turtle (aiTurtled): AI_SOV.margin under guns, else 1. */
function aiSovMargin(p, b) {
  if (!aiSovereign(p)) return 1;
  return aiGuards(b.owner, b.x, b.y, 2, b).length || (b.garrison && b.garrison.length) ? AI_SOV.margin : 1;
}
/** Facing a turtle: an Outpost to the free fields every AI_SOV.expand s (in aiThink's plan), and a site more. */
function aiSovExpand(p) {
  const P = S.players[p];
  return aiTurtled(p) && S.time - (P.lastExpand || -99) > AI_SOV.expand;
}
/**
 * A march on `tgt` just set off, facing a turtle: a second band, AI_SOV.feint warbots or what it takes, at the
 * turtle's least-guarded building AI_SOV.feintFar tiles or more from the march's target, from what is left at home.
 */
function aiSovFeint(p, tgt, most = Infinity) {
  if (!aiSovereign(p) || !tgt) return;
  let best = null, bs = Infinity;
  for (const b of S.buildings) {
    if (b.dead || b.owner !== tgt.owner || !b.built || BDEFS[b.type].barrier || dist2(b.x, b.y, tgt.x, tgt.y) < AI_SOV.feintFar * AI_SOV.feintFar) continue;
    const g = guardsNear(b, 0) + (b.garrison ? b.garrison.length : 0);
    if (g < bs || (g === bs && best && b.id < best.id)) { bs = g; best = b; }
  }
  if (!best) return;
  const n = Math.max(AI_SOV.feint, bs + 2), have = attackAvailable(p, best);
  if (have < n || n > most) return;
  if (sendAttack(p, best, n, false, false, most === Infinity)) S.players[p].feintAt = best.id; // (before a storm: not its Bulwarks first; feintAt: aiEvery leaves this band alone)
}
/** Facing a turtle, p's built Mortar Pits are aimed (as ORDERS.focus) at its guns, walls and forts in reach, guns first, while no enemy army robot (or the Murmur) comes within their reach. */
function aiSovAim(p) {
  const P = S.players[p];
  if (!aiTurtled(p) || S.time - (P.sovAimT ?? -1e9) < AI_SOV.aimEvery) return;
  P.sovAimT = S.time;
  const e = P.turtle.e;
  for (const b of S.buildings) {
    if (b.dead || b.owner !== p || !b.built || !BDEFS[b.type].mortar) continue;
    const cx = b.x + 0.5, cy = b.y + 0.5, R = BDEFS.mortar.range + auraRange(b);
    // (robots coming at it: back to shelling them, its own pick)
    if (nearestEnemyBot(p, cx, cy, R, true, false, false, (u) => isArmy(u) || BOTS[u.type].wild)) { if (b.sovAim) { clearFocus(b); delete b.sovAim; } continue; }
    const cur = b.focus && getE(b.focus);
    if (b.sovAim && cur && !cur.dead && cur.owner === e && !focusWhy(b, cur)) continue;
    let best = null, bs = -Infinity;
    for (const t of S.buildings) {
      if (t.dead || t.owner !== e || !BDEFS[t.type] || dist2(t.x, t.y, cx, cy) > (R + 2) * (R + 2)) continue;
      const d = BDEFS[t.type], s = (aiSovGun(t) ? 30 : d.barrier ? 18 : d.mil ? 12 : 4) - t.armor / Math.max(1, d.armor) * 8;
      if (s <= bs || focusWhy(b, t)) continue;
      bs = s; best = t;
    }
    if (best) { setFocus(b, best); b.sovAim = 1; } else if (b.sovAim) { clearFocus(b); delete b.sovAim; }
  }
}
/**
 * Facing a turtle: Mortar Pits within reach of its walls (AI_SOV.pits, by game time), each on p's land AI_SOV.near tiles
 * or less from a gun or fort of the turtle's and out of reach of all its guns but its Mortar Pits (AI_SOV.clear tiles
 * to spare), where the most of them are in reach. With no such spot on its land, an Outpost (every AI_SOV.outGap s) on
 * the way there, as near as it can be while out of their reach. Called from aiThink with a site to spare.
 */
function aiSovPits(p, me, lander) {
  const P = S.players[p];
  if (!aiTurtled(p) || !lander) return;
  const e = P.turtle.e, want = aiByClock(AI_SOV.pits), R = AI_SOV.near;
  const foeB = S.buildings.filter((b) => !b.dead && b.built && b.owner === e && !BDEFS[b.type].barrier && (aiSovGun(b) || BDEFS[b.type].mil));
  if (!foeB.length) return;
  const guns = foeB.filter((b) => aiDefReach(b) > 0 && !BDEFS[b.type].mortar).map((b) => [b.x + 0.5, b.y + 0.5, aiDefReach(b) + AI_SOV.clear]);
  const safe = (x, y) => guns.every(([gx, gy, r]) => dist2(gx, gy, x, y) > r * r);
  let pits = 0, siteUp = false;
  for (const b of me) if (BDEFS[b.type].mortar && foeB.some((f) => dist2(f.x, f.y, b.x, b.y) <= R * R)) { pits++; if (!b.built) siteUp = true; }
  if (pits >= want || siteUp || !aiAffordable(p, 'mortar')) return;
  // The spot: p's land round the turtle's guns and forts, out of reach of all but its Mortar Pits, the most in reach.
  let best = null, bs = -Infinity;
  const seen = new Set();
  for (const f of foeB) for (let j = Math.floor(f.y - R); j <= Math.ceil(f.y + R); j++) for (let i = Math.floor(f.x - R); i <= Math.ceil(f.x + R); i++) {
    if (!inMap(i, j)) continue;
    const t = tIdx(i, j);
    if (seen.has(t)) continue;
    seen.add(t);
    if (S.owner[t] !== p || S.bAt[t] || !safe(i + 0.5, j + 0.5)) continue;
    let n = 0;
    for (const g of foeB) if (dist2(g.x, g.y, i, j) <= R * R) n += aiSovGun(g) ? 2 : 1;
    if (!n) continue;
    const s = n * 10 - dist(i, j, lander.x, lander.y) * 0.05;
    if (s <= bs || !canPlace(p, 'mortar', i, j).ok) continue;
    bs = s; best = { i, j };
  }
  if (best) { const r = placeSite(p, 'mortar', best.i, best.j); if (r && r.ok && r.building) r.building.prio = 'high'; return; }
  // None in reach: an Outpost toward them, the nearest spot to its guns and forts out of their reach.
  if (S.time - (P.sovOutT ?? -1e9) < AI_SOV.outGap || me.some((b) => b.type === 'outpost' && !b.built && !b.fw) || !aiAffordable(p, 'outpost')) return;
  P.sovOutT = S.time;
  let spot = null, bd = Infinity;
  for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) {
    const t = j * S.W + i, o = S.owner[t];
    if (o !== p && !(o < 0 && inReach(p, t))) continue;
    let d = Infinity;
    for (const f of foeB) d = Math.min(d, dist2(f.x, f.y, i, j));
    if (d >= bd || !safe(i + 0.5, j + 0.5) || aiOverreach(p, i, j, AI_WALK.site, false)) continue;
    if (canPlace(p, 'outpost', i, j, true).ok && !wouldBlock(t)) { bd = d; spot = { x: i, y: j }; }
  }
  if (spot) { const r = placeSite(p, 'outpost', spot.x, spot.y); if (r && r.ok && r.building) r.building.prio = 'high'; P.lastExpand = S.time; }
}

/**
 * What the way there costs (aiSharp): p's army walking from its nearest garrison (rallySources, else its Command Base)
 * to tile (i, j) by the route a march takes (squadRoute: round guns where it can), and every enemy defence whose reach
 * that route crosses, valued as aiGuards values them (a garrison by how many armed warbots could sortie), plus the
 * enemy's armed army out within AI_ROUTE.army tiles of it. { guns, army, need(shields), first }: `need` the army units
 * it takes to come through (all that fire on it, a quarter more for the army, and 2); `first` the gun on the way nearest
 * its start, the one to break first. Kept AI_ROUTE.ttl s by start and the target's 4-tile block. (In the owner's game the
 * rival's march on their Command Base was priced at 4: the Keep, Mortar Pits and Miniguns sealing the only way there
 * were never counted, and 168 of its robots died there to their 9.)
 */
const AI_ROUTE = { army: 6, ttl: 20, more: 1.25, fresh: 2, stale: 180 }; // (more: as AI_ANSWER's)
/**
 * What aiRoutePrice says of a way it has no search left for: on a big map the searches of one think look round
 * routeWork() tiles between them (a march looked at 9 to 17 ways at once: a freeze of a quarter of a second). The rest
 * wait for the next think, a second on, and so does the choice they are for.
 */
const AI_LATER = { need: () => Infinity, first: 0, later: true };
/** A pump or Fuel user whose pipe couldn't be laid (no way, or too long) isn't searched for again for this many s (P.pipeNo). */
const AI_PIPE_RETRY = 90;
function aiRoutePrice(p, i, j) {
  const P = S.players[p], src = rallySources(p, i, j, false, false)[0] || getE(P.lander);
  if (!src || !inMap(i, j)) return null;
  const key = src.id + ':' + (i >> 2) + ',' + (j >> 2);
  // (kept with the player, plain data, so that a save made meanwhile plays on exactly as the game it came from. Each
  // way kept AI_ROUTE.ttl s from its own search; past that it is searched again, but no more than AI_ROUTE.fresh a
  // think: the rest go on with the way as last found, up to AI_ROUTE.stale s old. All of them at once, each a search
  // across the map from the same start, held the owner's Long haul game up by a third of a second: Dec 8 2026.)
  if (!P.routeCache || P.routeCache.v !== 2) {
    // (an older save's ways, all found at once at P.routeCache.t, kept as found then)
    const old = P.routeCache, m = {};
    if (old && old.m) for (const k in old.m) m[k] = { t: old.t, c: old.m[k] };
    P.routeCache = { v: 2, m, n: 0, at: -1 };
  }
  const R = P.routeCache;
  if (R.at !== S.tick) {
    R.at = S.tick; R.n = 0; R.w = 0;
    for (const k in R.m) if (S.time - R.m[k].t > AI_ROUTE.stale) delete R.m[k];
  }
  const e = R.m[key];
  let c = e ? e.c : undefined;
  if (e && S.time - e.t > AI_ROUTE.ttl && R.n < AI_ROUTE.fresh && R.w < routeWork()) c = undefined;
  if (c === undefined) {
    if (R.w >= routeWork()) return AI_LATER;
    R.n++;
    c = null;
    const u = { owner: p, type: 'warbot', x: src.x + 0.5, y: src.y + 0.5, ammo: WARBOT_AMMO, fight: 0 };
    const path = squadRoute(u, tIdx(src.x, src.y), i, j);
    R.w += ROUTES.work;
    if (path && path.length) {
      const W = S.W, pts = path.map((t) => [t % W + 0.5, ((t / W) | 0) + 0.5]);
      const near = (x, y, r) => { const r2 = r * r; for (let k = 0; k < pts.length; k++) if (dist2(pts[k][0], pts[k][1], x, y) <= r2) return k; return -1; };
      const guns = [];
      let first = null, fk = Infinity;
      for (const e of S.buildings) {
        if (e.dead || !e.built || e.owner < 0 || isWild(e.owner) || !foes(e.owner, p)) continue;
        const def = BDEFS[e.type], r = aiDefReach(e);
        if (r) {
          const k = near(e.x + 0.5, e.y + 0.5, r + 0.5);
          if (k < 0) continue;
          const n = def.keep || def.bunker ? armedIn(e) : 0;
          const v = e.type === 'turret' || def.mortar ? 3 : def.keep ? 3 + 1.3 * Math.min(n, def.slots) + Math.max(0, n - def.slots) : def.bunker ? 2 * n : 2;
          guns.push([e.id, v * (!def.keep && keepOver(e) ? 1 / KEEP.rate : 1), !def.mortar && !def.disrupt ? 1 : 0]);
          if (k < fk && !(def.mil && !def.bunker)) { fk = k; first = e; }
        } else if (def.mil && !def.bunker && e.garrison && e.garrison.length && near(e.x + 0.5, e.y + 0.5, SORTIE_REACH) >= 0) {
          const n = armedIn(e);
          if (n) guns.push([e.id, n, 0]);
        }
      }
      let army = 0;
      for (const v of S.bots) if (!v.dead && !v.inside && v.owner >= 0 && !isWild(v.owner) && foes(v.owner, p) && isArmy(v) && botArmed(v) && near(v.x, v.y, AI_ROUTE.army) >= 0 && v.kh !== 1) army++;
      c = { guns, army, first: first ? first.id : 0 };
    }
    R.m[key] = { t: S.time, c };
  }
  if (!c) return null;
  const guns = c.guns.map(([id, v, sh]) => ({ b: getE(id) || { id }, v, shield: !!sh }));
  return { guns, army: c.army, first: c.first, need: (sh) => Math.ceil(aiFire(guns, sh) + c.army * AI_ROUTE.more - 1e-9) + 2 };
}

/**
 * Each Trade Terminal's route: bring back what we're shortest of (tradeShortest), sending a good we have plenty to
 * spare of (TRADE_KEEP and a couple of runs besides), the better the rate the better. While its Crystal runs low
 * (P.crLow, see aiThink) a route that brings Crystal comes first, then Chips (every robot takes one), and it never sends
 * Crystal; dry of Fuel with no way to make any (P.fuelDry), one that brings Fuel, after Crystal and before Chips. A route
 * is changed for one of those, when it has made no run for AI_TRADE_STALL seconds (its good spread too thin to make a
 * load, say), or, every AI_TRADE_REVIEW seconds, for one clearly better. Escort goes on in a war, and two Terminals run
 * different routes. (Before, it took Alloy for Stone while its Foundry stood idle for want of Chips.)
 */
const AI_TRADE_REVIEW = 300;
/**
 * The shared board (TERMINAL): a good that some colony has sold down below AI_TRADE_FLOOR of its full price isn't sent,
 * unless what it brings back is wanted outright (want: short of Crystal, Fuel or Ore); it waits for the price to come
 * back, or sends something else. (On one board two colonies selling the same good drive it to the floor: a rival
 * would otherwise go on dumping into a crashed price.)
 */
const AI_TRADE_FLOOR = 0.6;
/**
 * A deadly road (Pioneer and up): a Terminal that has lost `n` convoys within `within` s (b.lostN, b.aiLost: when the
 * last ones were lost) stands its route down for `down` s (b.aiDown), so the Road Trains and goods aren't fed to the
 * foe's raiders run after run. (Long haul seed 11, Warlord, squeezed: its Terminal at the Trade Posts 55 rows south lost
 * 4 to 5 convoys in 20 minutes, the Fuel it was buying with them, and a Road Train each time.)
 */
const AI_TRADE_LOSS = { n: 2, within: 600, down: 600 };
function aiTrade(p, me) {
  const terms = me.filter((b) => BDEFS[b.type].terminal && b.built);
  if (!terms.length) return;
  const P = S.players[p];
  const want = (g) => (P.crLow ? (g === 'crystal' ? 2 : g === 'chip' ? 1 : 0) : 0) + ((P.fuelDry || P.fuelShort) && g === 'fuel' ? 1.5 : 0) +
    (P.oreLow ? (g === 'ore' ? 1.2 : g === 'alloy' ? 1 : 0) : 0); // (Ore running dry: see AI_ORE_FIELD)
  let have = null, short = null;
  for (const b of terms) {
    if (S.mode !== 'colony' && !b.escort) b.escort = true;
    // (A deadly road: AI_TRADE_LOSS.)
    if (S.difficulty !== 'easy' && (b.lostN || 0) !== (b.aiLostN || 0)) {
      b.aiLostN = b.lostN || 0;
      b.aiLost = (b.aiLost || []).concat(S.time).slice(-AI_TRADE_LOSS.n);
      if (b.aiLost.length >= AI_TRADE_LOSS.n && S.time - b.aiLost[0] <= AI_TRADE_LOSS.within) { b.aiDown = S.time + AI_TRADE_LOSS.down; b.aiLost = []; }
    }
    if (b.aiDown > S.time) { if (b.route) setTradeRoute(b, null); continue; }
    const cur = b.route;
    if (cur && (b.runs || 0) !== b.aiRuns) { b.aiRuns = b.runs || 0; b.aiAt = S.time; } // (a run made: it's moving)
    if (cur && !terminalOpen(b)) b.aiAt = S.time; // (a post it doesn't hold: no runs, but the route isn't to blame: aiPostHold)
    const stalled = !!cur && S.time - (b.aiAt ?? S.time) > AI_TRADE_STALL;
    const urgent = !!cur && (((P.crLow || P.fuelDry || P.fuelShort || P.oreLow) && !want(cur.get)) || (P.crLow && cur.give === 'crystal'));
    if (cur && !stalled && !urgent && S.time - (b.aiPick ?? -999) < AI_TRADE_REVIEW) continue;
    if (!have) { have = spendable(p); short = tradeShortest(p); }
    const taken = new Set(terms.filter((t) => t !== b && t.route).map((t) => t.route.give + '>' + t.route.get));
    const score = (give, get) => {
      if (!tradePairOk(give, get) || taken.has(give + '>' + get) || (P.crLow && give === 'crystal') || give === 'chip') return -Infinity;
      const lot = routeLot({ give, get }), spare = (have[give] || 0) - (TRADE_KEEP[give] || 10) - lot;
      if (spare < 0) return -Infinity;
      const k = short.indexOf(get);
      if (k < 0 && !want(get)) return -Infinity; // (only for what it's short of, or wants)
      if (!want(get) && ((S.market && S.market.sat[give]) ?? 1) < AI_TRADE_FLOOR) return -Infinity; // (a crashed price: AI_TRADE_FLOOR)
      // (How much of what it sends comes back in worth: a little over a third for a raw good, three-quarters for a made one buying a raw one.)
      const worth = ((sellPrice(give) / buyPrice(get)) * TRADE_VALUE[get]) / TRADE_VALUE[give];
      // When the Fabs run short, the actual batch of parts matters more than a good exchange rate on a small lot.
      const parts = P.crLow && (get === 'chip' || get === 'crystal') ? tradeRun(p, { give, get }, b).pay : 0;
      // (Fuel too: Cement brings back 2 Fuel a run, Alloy 8. Short of Fuel, a squeezed rival sent Cement.)
      const fuelPay = (P.fuelShort || P.fuelDry) && get === 'fuel' ? tradeRun(p, { give, get }, b).pay : 0;
      return want(get) * 100 + parts * 10 + fuelPay * 10 + (k >= 0 ? (short.length - k) * 10 : 0) + Math.min(spare, 60) * 0.1 + worth * 20;
    };
    let best = null, bs = -Infinity;
    for (const get of tradeGets()) for (const give of tradeSends()) {
      const sc = score(give, get);
      if (sc > bs) { bs = sc; best = { give, get }; }
    }
    b.aiPick = S.time;
    // (Nothing worth sending, and what it sends has crashed: it stops till the price comes back. AI_TRADE_FLOOR)
    if (!best) { if (cur && !want(cur.get) && ((S.market && S.market.sat[cur.give]) ?? 1) < AI_TRADE_FLOOR) setTradeRoute(b, null); continue; }
    // (One under way is only given up for something better: a stalled one for any other, the rest for what's wanted
    // more, or for a clearly better route at a review.)
    if (cur && !stalled && (best.give !== cur.give || best.get !== cur.get)) {
      const now = score(cur.give, cur.get);
      if (urgent ? want(best.get) <= want(cur.get) && now > -Infinity : now > -Infinity && bs < now + 25) continue;
    }
    if (cur && best.give === cur.give && best.get === cur.get) continue;
    setTradeRoute(b, best.give, best.get);
    b.aiAt = S.time; b.aiRuns = b.runs || 0;
  }
}

/** Has rival p a Fuel source at work: a Bio Farm with soil left in reach, or a Refinery with an Oil Pump that isn't dry? */
function aiFuelSource(p, me) {
  const pumped = me.some((b) => b.built && b.type === 'pump' && !pumpDry(b));
  return me.some((b) => b.built && ((b.type === 'farm' && !b.depleted) || (b.type === 'refinery' && pumped)));
}

/** The Crystal in the ground on b's owner's land within r tiles of b (what taking a fort would bring). */
function crystalHeld(b, r) {
  let n = 0;
  for (let j = Math.max(0, b.y - r); j <= Math.min(S.H - 1, b.y + r); j++) for (let i = Math.max(0, b.x - r); i <= Math.min(S.W - 1, b.x + r); i++) {
    const t = j * S.W + i;
    if (S.res[t] === R_CRYSTAL && S.owner[t] === b.owner && dist2(i, j, b.x, b.y) <= r * r) n += S.amt[t];
  }
  return n;
}

/** What a bomb is worth dropping on, for the AI: its most valuable buildings, and a loaded Tanker. */
const AI_BOMB_VALUE = { nukesilo: 14, silo: 12, munitions: 10, reactor: 9, fueltank: 9, keep: 7, refinery: 7, foundry: 6, armory: 6, airfield: 6, fab: 5, generator: 4, smelter: 4 }; // (no Trade Terminal: its warbots go for those and their convoys)

/**
 * The AI's Vulcan Bomber: one, built at its Airfield's hangar, and a sortie at most every AI_BOMB_GAP s, at the
 * enemy building (or loaded Tanker) worth most that no Flak Gun covers.
 */
const AI_BOMB_GAP = 240;
function aiBomber(p, me) {
  const P = S.players[p];
  const field = me.find((b) => b.type === 'airfield' && b.built);
  if (!field) return;
  const bombers = S.bots.filter((u) => !u.dead && u.owner === p && BOTS[u.type].bomber);
  // (Over a gap with no crossing on foot a Cargo Plane first: its Chips go to that, not to a bomber: see aiAir.)
  const planeFirst = aiAirFoes(p).length && !S.bots.some((u) => !u.dead && u.owner === p && u.type === 'cargoplane');
  if (!bombers.length && !(field.yard && field.yard.bomber > 0) && !botBanned(p, 'bomber') && !planeFirst) orderAtYard(field, 'bomber', 1);
  const gun = P.gunTarget ? getE(P.gunTarget) : null;
  if (S.time - (P.lastStrike || -999) < (gun && !gun.dead ? AI_BOMB_GAP / 4 : AI_BOMB_GAP)) return;
  const u = bombers.find((v) => !v.mission && !v.flight && !(v.rearmUntil > S.time) && planeBase(v) && v.inside === planeBase(v).id);
  if (!u) return;
  const flak = S.buildings.filter((b) => !b.dead && b.built && foes(b.owner, p) && BDEFS[b.type].flak);
  const covered = (x, y) => flak.some((f) => dist2(f.x + 0.5, f.y + 0.5, x, y) <= 49);
  // An enemy gun keeping our robots off our own buildings: bomb it first.
  if (gun && !gun.dead && foes(gun.owner, p) && !covered(gun.x + 0.5, gun.y + 0.5) && !strikeBlocked(p, u, gun) && !orderStrike(p, u, gun)) { P.lastStrike = S.time; return; }
  // Napalm on the farmland of an enemy that lives on Bio Farm Fuel (aiNapalmSpot), at most every AI_NAPALM_GAP s.
  const face = aiFaces(p); // (a free-for-all: the colony whose turn it is)
  if (S.time - (P.napalmAt ?? -999) >= AI_NAPALM_GAP) {
    const spot = aiNapalmSpot(p, u, covered, face);
    if (spot && !orderNapalm(p, u, spot.i, spot.j)) { P.lastStrike = S.time; P.napalmAt = S.time; return; }
  }
  let best = null, bs = 0;
  const soft = P.soften && S.time < P.soften.until ? P.soften : null; // (the guns holding back an attack: see aiThink, step 5)
  for (const b of S.buildings) {
    let v = S.victory === 'uplinks' && holdsUplink(b) ? Math.max(13, AI_BOMB_VALUE[b.type] || 0) : AI_BOMB_VALUE[b.type]; // (Uplinks: the forts that hold them)
    if (soft && aiDefReach(b) && dist2(b.x, b.y, soft.x, soft.y) <= 64) v = Math.max(v || 0, 9);
    if (b.gOn && BDEFS[b.type].gup) v = 30; // (a Great Uplink transmitting: the first target there is)
    if (BDEFS[b.type].mandate && (b.mnTo === p || (b.mnHold ?? -1) >= 0)) v = 28; // (a Mandate Array locking onto it, or holding a colony)
    if (!v || b.dead || !b.built || !foes(b.owner, p) || b.owner < 0 || (face >= 0 && b.owner !== face && !isWild(b.owner) && v < 28) || covered(b.x + 0.5, b.y + 0.5) || strikeBlocked(p, u, b)) continue;
    const sc = v - dist(b.x, b.y, field.x, field.y) * 0.05;
    if (sc > bs) { bs = sc; best = b; }
  }
  for (const v of S.bots) {
    if (v.dead || !foes(v.owner, p) || (face >= 0 && v.owner !== face) || v.type !== 'tanker' || !v.carry || v.inside || covered(v.x, v.y) || strikeBlocked(p, u, v)) continue;
    const sc = 8 - dist(v.x, v.y, field.x, field.y) * 0.05;
    if (sc > bs) { bs = sc; best = v; }
  }
  if (best && !orderStrike(p, u, best)) P.lastStrike = S.time;
}

/**
 * Napalm, for the AI: an enemy getting its Fuel mainly from Bio Farms (AI_NAPALM_FARMS or more at work, and no Oil
 * Pump that isn't dry) has its farmland burned, while our own Fuel is fine (AI_NAPALM_FUEL in hand: a napalm sortie
 * takes BOMBER.fuel + NAPALM.fuel and its tank). The spot: where the napalm scorches the most soil round one of its
 * farms (AI_NAPALM_SOIL patches at least), with no Flak Gun covering it and in the bomber's reach; or null. (`face`: only
 * on that colony's land, or -1, anyone's: aiFaces.)
 */
const AI_NAPALM_FARMS = 2, AI_NAPALM_FUEL = 12, AI_NAPALM_SOIL = 3, AI_NAPALM_GAP = 480;
function aiNapalmSpot(p, u, covered, face = -1) {
  if (goodTotal(p, 'fuel') < AI_NAPALM_FUEL) return null;
  const R = BDEFS.farm.radius;
  let best = null, bs = -Infinity;
  for (const Q of S.players) {
    const q = Q.id;
    if (q === p || Q.out || !foes(q, p) || (face >= 0 && q !== face)) continue;
    const farms = S.buildings.filter((b) => !b.dead && b.built && b.owner === q && b.type === 'farm' && !b.depleted);
    if (farms.length < AI_NAPALM_FARMS || S.buildings.some((b) => !b.dead && b.built && b.owner === q && b.type === 'pump' && !pumpDry(b))) continue;
    for (const f of farms) {
      if (covered(f.x + 0.5, f.y + 0.5)) continue;
      for (let j = f.y - R + 1; j <= f.y + R - 1; j++) for (let i = f.x - R + 1; i <= f.x + R - 1; i++) {
        if (!inMap(i, j)) continue;
        const n = napalmSoil(i, j), sc = n - dist(i, j, f.x, f.y) * 0.1;
        if (n >= AI_NAPALM_SOIL && sc > bs && !covered(i + 0.5, j + 0.5) && !napalmBlocked(p, u, i, j)) { bs = sc; best = { i, j }; }
      }
    }
  }
  return best;
}

/**
 * Enemy guns hurting the economy: a rival's Pulse Turret, Mortar Pit, manned Bunker or Keep whose reach covers
 * buildings of ours (our robots keep clear of them, so the work there stops: see dangerSweep). Each:
 * { b: the gun, score, n: how many of our buildings it covers }, worst first.
 */
function aiGunThreats(p) {
  dangerMap(p);
  const out = [], sharp = aiSharp(p);
  for (const g of DANGER.guns[p] || []) {
    const b = g.b;
    if (b.dead || b.owner < 0 || isWild(b.owner)) continue;
    const r2 = g.r * g.r;
    let score = 0, n = 0;
    for (const e of S.buildings) {
      if (e.dead || e.owner !== p || dist2(e.x + 0.5, e.y + 0.5, b.x + 0.5, b.y + 0.5) > r2) continue;
      const def = BDEFS[e.type];
      n++;
      score += e.type === 'lander' ? 8 : def.store || def.staff || def.out || def.charger ? 3 : def.war ? 1 : 2;
    }
    // (aiSharp: a gun over nothing that works, stores or charges, only a fort, a wall or a gun of ours, is no threat to
    // send an army at. In the owner's game the Keep over its mid-map Trade Terminal kept its army target at 64 to 83.)
    if (n && !(sharp && score < 3)) out.push({ b, score, n });
  }
  out.sort((a, c) => c.score - a.score);
  return out;
}

/**
 * Army units it takes to knock out gun b: what it fires itself (a Pulse Turret or Keep 3, any other 2, and the
 * warbots shooting from it), its guards (guardsNear), and a margin. With `shields` Bulwarks leading, the first faces
 * b itself and its shield takes some of b's own fire (not a Mortar's or a Disruptor's: then it faces a guard), any
 * more face its guards (aiFire).
 */
function aiGunNeed(b, shields) {
  const def = BDEFS[b.type], shooting = Math.min(b.garrison ? b.garrison.length : 0, def.slots || Infinity); // (only a Keep's gun slots fire)
  let own = Math.ceil(shooting * 1.3) + (b.type === 'turret' || def.keep ? 3 : 2), sh = shields || 0;
  if (sh > 0 && !def.mortar && !def.disrupt) { own = Math.ceil(own - Math.min(own * 0.75, AI_SHIELD_TAKES) - 1e-9); sh--; }
  return own + guardsNear(b, sh) + 1;
}

/**
 * Heavy defences and no Bulwark to lead: a squad attacking where guns worth AI_HEAVY warbots or more (`fire`) cover
 * it takes a third more than `need` when none of its units is a Bulwark (with several guns on it, from more than one
 * side, the losses on the way in add up faster than the count says).
 */
const AI_HEAVY = 5;
function aiBare(need, fire, shields) { return !shields && fire >= AI_HEAVY ? Math.ceil(need * 1.3 - 1e-9) : need; }

/**
 * Army units it takes to take enemy building b with `shields` Bulwarks leading, counted as an attack counts it (aiThink,
 * step 5): its garrison and two more, the defences that cover it (guardsNear: aiGuards, less what the Bulwarks take),
 * a gun's own fire (aiGunNeed), and a third more under heavy guns with no Bulwark (aiBare). (The march and the storm
 * size themselves by it: see aiMarch.)
 */
function aiTakeNeed(b, lvl, shields) {
  const weak = b.built && BDEFS[b.type].mil && b.armor <= BDEFS[b.type].armor * SORTIE_ARMOR;
  const gar = b.built && !weak ? Math.ceil(b.garrison.length * 1.3) : 0, base = !b.built ? 2 : weak ? lvl.threshold : Math.max(lvl.threshold, gar + 2);
  const guard = guardsNear(b, shields), gun = aiDefReach(b) > 0;
  const need = aiBare(Math.max(base, !b.built || weak ? guard + 1 : gar + 2 + guard, gun ? aiGunNeed(b, shields) : 0), gun ? aiGunNeed(b) - 1 : guardsNear(b), shields);
  return diffAtLeast('hard') ? Math.max(need, aiAnswerNeed(b, shields)) : need;
}

/**
 * What answers an attack on enemy building b (Commander and Warlord, AI_ANSWER): every armed warbot of its owner within
 * AI_ANSWER.r tiles, in its garrisons or out (the garrisons round a building that is hit send theirs, AREA_DEFENCE, and a
 * rival's whole home army comes out at a band at its gates), a quarter more, and the guns that reach it (aiFire). (A
 * Warlord sized its marches by the garrison, the guns and the guards within 7 tiles, and its bands of 6 to 21 walked into
 * a turtling player's army kept at home: the Warlord bench, tools/warlord-bench.js, Dec 5 2026.)
 */
const AI_ANSWER = { r: AREA_DEFENCE + 2, base: 25, more: 1.25 };
function aiAnswerNeed(b, shields) {
  const R2 = sq(b.type === 'lander' && S.mode !== 'colony' && !navalMap() && diffAtLeast('warlord') ? AI_ANSWER.base : AI_ANSWER.r), cx = b.x + 0.5, cy = b.y + 0.5;
  let n = 0;
  for (const u of S.bots) {
    if (u.dead || u.owner !== b.owner || !isArmy(u) || !botArmed(u) || u.kh === 1) continue;
    const h = u.inside ? getE(u.inside) : null, x = h ? h.x + 0.5 : u.x, y = h ? h.y + 0.5 : u.y;
    if (dist2(x, y, cx, cy) <= R2) n++;
  }
  return Math.ceil(n * AI_ANSWER.more + aiFire(aiGuards(b.owner, b.x, b.y, 2, null).filter((e) => aiDefReach(e.b)), shields) - 1e-9) + 2;
}

/**
 * What became of rival P's attacks and marches (P.fights: where each went, how many, who; Medium and up): one that
 * lost more than half its warbots within three minutes is remembered (P.beaten), and nothing goes within 8 tiles of
 * that place for five minutes unless half as many again go (aiBeaten). A place it can't get at through the enemy's
 * walls is left alone for a minute the same way (aiWalled, every level).
 */
function aiBattles(P) {
  if (P.fights) P.fights = P.fights.filter((f) => {
    if (f.ids.reduce((n, id) => { const u = getE(id); return n + (u && !u.dead ? 1 : 0); }, 0) * 2 < f.n) { (P.beaten = P.beaten || []).push({ x: f.x, y: f.y, n: f.n, until: S.time + 300 }); return false; }
    return S.time - f.t < 180;
  });
  if (P.beaten) P.beaten = P.beaten.filter((q) => q.until > S.time);
}
function aiBeaten(P, b, n) { return !!P.beaten && P.beaten.some((q) => q.until > S.time && dist2(q.x, q.y, b.x, b.y) <= 64 && n < q.n * 1.5); }
function aiWalled(P, b) { (P.beaten = P.beaten || []).push({ x: b.x, y: b.y, n: 1e6, until: S.time + 60 }); }

/**
 * A Warden's big push (st.push), besides the marches any rival makes. Before AI_PUSH_AT one starts only with twice its
 * attack threshold and AI_PUSH_EARLY times its rival's army and two more; from then on, with its attack threshold and two
 * more than its rival's (and, after a push, as many as that push took less two). For four minutes (P.pushOn) its home
 * guard is two, its Keeps hold two and its Outposts none, and its march takes all it can gather, its attack threshold
 * at least (aiMarch). Not while its base is threatened. (It used to march in a quarter of its games, half an hour in,
 * with a third of its army kept back; then only on a push, with a third of its army at home until it went: it won 3 AI
 * games of 16. The doctrine retune of Nov 2026.)
 */
const AI_ALL_IN = 1680; // from 28 minutes, when long wars are fought out, an Architect stops its missile programme (see aiMissilePlan)
const AI_PUSH_AT = 960, AI_PUSH_EARLY = 1.2;
function aiPush(p, lvl, army, enemyArmy) {
  const P = S.players[p];
  if (P.pushOn > S.time || P.homeCall > S.time || S.mode === 'colony') return; // (not while its base is threatened)
  const need = S.time < AI_PUSH_AT ? Math.max(lvl.threshold * 2, Math.ceil(enemyArmy * AI_PUSH_EARLY) + 2) : Math.max(lvl.threshold, enemyArmy + 2, (P.pushN || 0) - 2);
  if (army >= need) { P.pushOn = S.time + 240; P.pushN = army; }
}

/**
 * One wave (Dec 22 2026). On the bench the rival's first march, at minute 5 to 9, settled most games: with twice the
 * turtler's army it sent half of it (12 of 22) and lost most of them, and with them its lead. aiSpare counts the robots
 * inside garrisons only, less what each keeps, and at a time when most were walking to one (11 of 29) it had 4 to send.
 * With `lead` times the enemy's army and `plus` more, a march of Warlord's and up is every garrison's (its Command Base
 * keeps its own) and takes along those on their way to one (aiLoose), and while it gathers for one with a decisive lead
 * nothing else takes its robots (aiMassing: 11 of 28 went to clear a Murmur exit, with 13 against it).
 * A function of the player so that the Warlord bench can keep it off for its turtler (aiSharp is).
 */
const AI_WAVE = { lead: 1.25, plus: 2, fit: 0.6, meet: 0, from: 420, most: 60, share: 0.65, sure: 1.5, wait: 120 };
function aiWave(p, army, them, enemy) {
  if (S.players[p].siege && S.players[p].siege.q === enemy && S.players[p].siege.on && army >= them * AI_SIEGE.wave + 4) return !(S.players[p].homeCall > S.time); // (a siege with its Silo up: everyone, whatever a third colony has)
  return S.victory !== 'uplinks' && aiSharp(p) && S.time >= (aiStyle(p).waveFrom || AI_WAVE.from) && army >= them * AI_WAVE.lead + AI_WAVE.plus && !(S.players[p].homeCall > S.time) && // (not in an Uplinks game: its front forts' last robots hold its Uplinks)
    (nColonies() < 3 || S.players.every((Q) => Q.absent || Q.out || Q.id === enemy || isWild(Q.id) || !foes(p, Q.id) || aiArmyOf(Q.id) * 2 <= army)); // (three and more colonies: not with another foe's army half as big as its own)
}
/** p's armed robots on their way to a garrison (not to its Command Base or a Bunker), fit and charged, nearest (i, j) first. */
function aiLoose(p, i, j) {
  const zone = S.zone[tIdx(i, j)], out = [];
  for (const u of S.bots) {
    if (u.dead || u.owner !== p || u.inside || u.grp || !u.task || u.task.type !== 'garrison' || !isArmy(u) || !botArmed(u) || u.hp < u.maxHp * AI_WAVE.fit || (u.bat ?? 100) < BATTERY.low || !agFree(u)) continue;
    const g = getE(u.task.bld);
    if (!g || g.dead || g.type === 'lander' || BDEFS[g.type].bunker || S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))] !== zone) continue;
    out.push({ u, d: dist2(u.x, u.y, i, j) });
  }
  out.sort((a, c) => a.d - c.d || a.u.id - c.u.id);
  return out.map((o) => o.u);
}
/** Is flag id of p's one a storm takes no one from: a teammate's order, or a band that decides the game or guards the colony? */
function aiFlagKept(p, id) {
  const P = S.players[p], r = rallyById(id);
  return !r || r.ally !== undefined || [P.homeRally, P.gupRally, P.mnGuardRally, P.jamRally, P.gunRally, P.wkRally, P.deepRally, P.hwRally && P.hwRally.id, P.sally && P.sally.id, P.sunderRally, P.megaHold && P.megaHold.rid, P.beach && P.beach.rid, P.air && P.air.rid, P.ruin && P.ruin.rid, P.unramp && P.unramp.rid].includes(id) ||
    (P.counters || []).some((c) => c.mine === id) || Object.values(P.damRally || {}).includes(id) || Object.values(P.upGuards || {}).includes(id) || !!(S.terr && ttyBand(p, id));
}
/**
 * Everyone p could put in a storm at (i, j) besides its garrisons: aiLoose's, and those on any other job that can wait:
 * a Murmur nest, the Trade Post, another flag, a crate not picked up yet. (Long haul 3, minute 13: 39 robots to 18, 17 of
 * them stormed the base, killed 6 and had its clock running; 11 went for a nest that minute, 5 sat in a Barracks.)
 */
function aiEvery(p, i, j) {
  const P = S.players[p], zone = S.zone[tIdx(i, j)], out = [];
  for (const u of S.bots) {
    if (u.dead || u.owner !== p || u.inside || u.grp || !u.task || !isArmy(u) || !botArmed(u) || u.loot || u.hp < u.maxHp * AI_WAVE.fit || (u.bat ?? 100) < BATTERY.low) continue;
    if (u.fight || u.task.type === 'defend' || (u.task.type === 'attack' && (u.task.target === P.gunTarget || (P.feintAt && u.task.target === P.feintAt)))) continue; // (in a fight, out from a fort to defend it, at a gun by its own land, or Sovereign's second band)
    if (!(u.task.type === 'loot' || agFree(u)) || (u.task.type === 'hold' && aiFlagKept(p, u.task.rally)) || S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))] !== zone) continue;
    const g = u.task.type === 'garrison' && getE(u.task.bld);
    if (g && (g.type === 'lander' || BDEFS[g.type].bunker)) continue;
    out.push({ u, d: dist2(u.x, u.y, i, j) });
  }
  out.sort((a, c) => a.d - c.d || a.u.id - c.u.id);
  return out.map((o) => o.u);
}
/** aiSpare for a wave: with those on their way to a garrison (aiLoose), or everyone who can come (`every`: aiEvery). */
function aiWaveSpare(p, at, all, every) {
  const sp = aiSpare(p, at, all), us = every ? aiEvery(p, at.x, at.y) : aiLoose(p, at.x, at.y), sh = us.filter((u) => BOTS[u.type].shield).length;
  if (us.length) { sp.n += us.length; sp.shields += sh; sp.by.push([us.length, sh]); }
  return sp;
}
/** Up to n of those (aiLoose) with the march that has just set off for flag r, all of it paced to arrive together. How many joined. */
function aiWaveJoin(p, r, n, every) {
  const us = n > 0 ? (every ? aiEvery : aiLoose)(p, Math.floor(r.x), Math.floor(r.y)).filter((u) => u.task.rally !== r.id).slice(0, n) : [];
  let slot = rallyMembers(r.id).length;
  for (const u of us) { readyForOrder(u); u.post = 0; u.task = { type: 'hold', rally: r.id, slot: slot++ }; }
  if (us.length) { const all = rallyMembers(r.id).filter((u) => u.task.type === 'hold'); marchTogether(all); paceOrder(p, all, Math.floor(r.x), Math.floor(r.y), ROUTE_WORK.tiles, r.col ? r : undefined); } // (the big maps' share of searching: it is a lot of robots at once)
  return us.length;
}
/** Is p gathering for a march with a decisive lead (P.massFor.lead)? */
function aiMassing(p) { const P = S.players[p], M = P.massFor; if (aiRushWait(p)) return true; if (aiSharp(p) && P.stormOn && P.stormOn.all) return true; return aiSharp(p) && S.time >= (aiStyle(p).waveFrom || AI_WAVE.from) && !!M && !!M.lead && M.until > S.time && !(S.time - (P.massT ?? S.time) > 240); }

/**
 * A march by a Medium, Normal or Hard rival p (its army `army`, the enemy's `enemyArmy`) on an enemy garrison: the one
 * that takes the fewest to beat (what taking it takes, aiTakeNeed, and never less than the plain march sends: twice
 * its attack threshold, or against a crushed rival twice the enemy's army and two more, and the guns that cover the
 * flag; a little more for every tile it stands from home, the enemy Command Base a little cheaper, much cheaper
 * against a crushed rival). It goes only with that many (14 at least, 22 at most; up to 30 against a crushed rival),
 * Bulwarks and Torches at its head, at the gun covering the flag first (rally.first); with fewer it masses for it
 * (P.massFor: the army target rises, see aiWantArmy, and its Outposts give up their keepers), softens the spot and
 * orders a Bulwark (P.soften, P.shieldWant), and goes once it has them. (It used to send the 10 to 14 it had to stand
 * beside the nearest fort, whatever guarded it, and lose most of them.)
 * With a decisive lead (half as many warbots again as the enemy and four more) the next march is a storm of the
 * enemy Command Base: with every warbot it can gather (up to 30, or what the base takes and two more when that is more),
 * as soon as that is enough to take the base (while it masses, a warbot that brought a crate home stays there: lootHeld);
 * until then, while its whole army would be, it masses for the base and marches on nothing else, for up to four
 * minutes (P.stormT; then a cheaper fort first, as above). Against a crushed rival (twice its army and two more) it
 * can use the smaller storm only against light gun cover. Heavy guns require the estimated full assault force.
 * It gathers that force if it has the army, or looks for a cheaper fort to take and weaken the defences. The band forms up out of the
 * guns' reach (aiStage) and goes in once it has (aiStorm). Not in an Uplinks game, which is won at the Uplinks.
 * (With the bases defended, a rival far ahead used to march on the cheapest Outpost every few minutes and never on
 * the base, losing band after band, until the game ran out.) Returns true when a march set off, or is still being
 * weighed (AI_LATER).
 */
function aiMarch(p, lvl, enemy, army, enemyArmy, crushing, finish) {
  const P = S.players[p], lander = getE(P.lander), hz = homeZone(p);
  if (P.homeFirst > S.time) return false; // (a big force at its gates: home first, aiHomeFirst)
  const spotBy = (b) => {
    for (const [di, dj] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
      const i = b.x + di, j = b.y + dj;
      if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === hz) return { i, j };
    }
    return null;
  };
  // (Finishing with no parts left, `finish` is the band that does it, see aiThink: the target's own garrison, guns and
  // walls are still counted below, aiTakeNeed, the guns over the flag, and the breach check once it has gone.)
  const pushing = P.pushOn > S.time, floor = finish ? finish : crushing ? Math.max(4, enemyArmy * 2 + 2) : pushing ? lvl.threshold : lvl.threshold * 2;
  // What a march on b from flag spot `at` takes, with the spare army there (aiSpare) and its Bulwarks leading.
  // (aiSharp: and what the way to the flag costs, aiRoutePrice; `routeHeld` the best target the way there held back.)
  const sharp = aiSharp(p);
  let routeHeld = null, later = false; // (later: a way is still to be looked at, so the march is weighed again next think: AI_LATER)
  const sov = aiSovereign(p); // (Sovereign: what a march takes, AI_SOV.margin times under guns, aiSovMargin)
  const needBase = (b, at, sp) => { const n = Math.max(aiTakeNeed(b, lvl, sp.shields), floor + Math.ceil(aiFire(aiGuards(b.owner, at.i, at.j, 2, null).filter((e) => aiDefReach(e.b)), sp.shields) - 1e-9)); return sov ? Math.ceil(n * aiSovMargin(p, b) - 1e-9) : n; };
  const needAt = (b, at, sp, g0) => {
    const g = g0 ?? needBase(b, at, sp);
    const rp = sharp && aiRoutePrice(p, at.i, at.j), r = rp ? rp.need(sp.shields) : 0;
    if (rp && rp.later) later = true;
    if (r > g && rp.first && (!routeHeld || r < routeHeld.need)) routeHeld = { b, need: r, gun: rp.first };
    return Math.max(g, r);
  };
  let tgt = null, spot = null, size = 0, bs = Infinity, hard = null, hs = Infinity, storm = false, over = 0; // (`over`: how many more it has than a storm of the base takes)
  const strong = S.victory !== 'uplinks' && army >= enemyArmy * 1.5 + 4;
  // The last fight of a free-for-all (three or four colonies, one rival left): a storm of a crushed rival draws on every
  // garrison, front forts, Keeps and the Command Bases it took too (its own keeps its home guard). The colony that won
  // the earlier fights holds two or three colonies' forts, nearly all of them in reach of the last rival and each
  // keeping warbots back, so it could never gather the storm (Crossroads on a small planet: the last two sat out the
  // clock). A Hollow colony short of parts can make this same call if its base is safe.
  const fullGarrisons = (finish && !(P.homeCall > S.time)) ||
    (crushing && nColonies() >= 3 && S.players.every((Q) => Q.absent || Q.out || Q.id === enemy || !foes(p, Q.id)));
  // (aiWave: with the bigger army it goes in one wave, every garrison's and those on their way to one too)
  const wave = aiWave(p, army, enemyArmy, enemy), allIn = fullGarrisons || wave, spare = wave ? aiWaveSpare : aiSpare, meet = wave ? Math.ceil(enemyArmy * AI_WAVE.meet) + 1 : 0; // (`meet`: the enemy's whole army comes home to meet a storm, however few stand by its base as it sets off)
  const eb = getE(S.players[enemy].lander), by = strong && eb && !eb.dead && eb.owner === enemy && !aiBeaten(P, eb, 30) && !aiGraveHomeShut(eb) ? (sharp && aiSides(p, eb, 0)[0]) || aiStage(p, eb) || spotBy(eb) : null;
  // (aiSides: in from the side with the least fire; what fires on that lane and not on the base itself counts too)
  const lane = by && by.fire !== undefined ? Math.max(0, by.fire - aiFire(aiGuards(eb.owner, eb.x, eb.y, 2, eb).filter((e) => aiDefReach(e.b)), 0)) : 0;
  if (by) {
    const sp = spare(p, { x: by.i, y: by.j }, allIn ? 'storm' : 'flag', wave);
    const rpS = sharp && aiRoutePrice(p, by.i, by.j);
    if (rpS && rpS.later) return true; // (next think: AI_LATER)
    const takeS = (k) => Math.ceil(Math.max(aiTakeNeed(eb, lvl, k) + lane, rpS ? rpS.need(k) : 0, meet) * (sov ? aiSovMargin(p, eb) : sharp ? AI_LOOK.margin : 1) - 1e-9); // (aiSharp: the way there too; Sovereign facing a turtle, its margin)
    let n = Math.min(wave ? AI_WAVE.most : 30, sp.n), g = takeS(aiShieldsIn(sp, n)); // (a wave: everyone)
    // (A base that takes more than 30: the storm is as big as that and two more, when it can gather them. It used to
    // stop at 30 whatever the base took, so a base behind enough guns could never be stormed, and the rival marched
    // on its cheapest Outpost with 18 instead, and lost them, to the end of the game.)
    if (g > n && sp.n > n) { n = Math.min(sp.n, g + 2); g = takeS(aiShieldsIn(sp, n)); }
    if (rpS && rpS.first && rpS.need(aiShieldsIn(sp, n)) > Math.max(n, aiTakeNeed(eb, lvl, aiShieldsIn(sp, n)))) routeHeld = { b: eb, need: g, gun: rpS.first };
    let whole = 0; // (its armed army outside Bunkers)
    if (crushing || wave) for (const u of S.bots) if (!u.dead && u.owner === p && isArmy(u) && botArmed(u) && !(u.inside && BDEFS[getE(u.inside).type].bunker)) whole++;
    // A weak field army says little about fixed defences. Use the smaller assault only when the base lacks heavy gun cover.
    const heavy = crushing && n < g && aiFire(aiGuards(eb.owner, eb.x, eb.y, 2, eb).filter((e) => aiDefReach(e.b)), 0) >= AI_HEAVY;
    const seek = !(crushing && !heavy && army >= enemyArmy * 3 + 4) && P.nukeSeek !== undefined && S.time - P.nukeSeek <= 3 * AI_NUKE.look && S.buildings.some((b) => !b.dead && aiNukeSeeks(p, b) && !aiBeaten(P, b, 22));
    const go = crushing && !heavy ? Math.max(finish || Math.max(8, enemyArmy * 2 + 2), Math.min(g, Math.ceil(whole * 0.6))) : Infinity;
    const most = !wave || n >= Math.min((whole - (P.homeGuard || 0)) * AI_WAVE.share, AI_WAVE.most) || n >= g * AI_WAVE.sure || (P.stormT > 0 && S.time - P.stormT >= AI_WAVE.wait); // (a wave: not with half of it still walking home from the last; it waits for them)
    if (most && (n >= Math.max(4, g) || (n >= go && !(sharp && n < g * AI_LOOK.look)))) { tgt = eb; spot = by; size = n; storm = true; over = sp.n - g; }
    else if (seek) { /* (AI_NUKE: no massing for the Command Base meanwhile: a fort in its missile's reach will do) */ }
    else if (crushing && !heavy && army >= enemyArmy * 3 + 4 && (!sharp || S.time - (P.stormT || (P.stormT = S.time)) < 240)) { storm = true; hard = { b: eb, need: (sharp ? Math.max(go, Math.ceil(g * AI_LOOK.look)) : go) - 2 }; } // (overwhelming: it masses for that, and marches on nothing else)
    else if (g <= army - 2 && S.time - (P.stormT || (P.stormT = S.time)) < 240) { storm = true; hard = { b: eb, need: g }; }
  }
  // (On the biggest maps the forts' ways take several thinks to look at, AI_LATER: 30 s for them before it masses for the base again.)
  const stormT0 = P.stormT || 0; // (put back below when the march is only put off)
  if (tgt || (!storm && !(sharp && routeWork() < Infinity && P.stormT > 0 && S.time - P.stormT >= 240 && S.time - P.stormT < 270))) P.stormT = 0;
  if (!storm) for (const b of S.buildings) {
    // (Its forts, and the enemy's Arrival City: knocked down and held, it's theirs, land, bonus and all: see cityCapture.)
    if (S.ug && ugHides(p, tIdx(b.x, b.y))) continue; // (nothing in a cave it doesn't know)
    if (b.dead || b.owner !== enemy || !b.built || fogHid(b) || !(BDEFS[b.type].mil || BDEFS[b.type].city || (BDEFS[b.type].gup && b.gOn) || (BDEFS[b.type].lift && aiLiftWorth(p, b) >= AI_MEGA.liftWorth) || (BDEFS[b.type].deepcore && (b.dcStage || 1) >= 3 && P.style === 'raider')) || wrecksFalling(BDEFS[b.type]) || aiGraveHomeShut(b)) continue; // (a Lift: when its fall would crush enough of theirs)
    const at = !aiBeaten(P, b, 22) && spotBy(b);
    if (!at) continue;
    // (A march may empty the garrisons far behind the lines; against a rival with next to no army, a small band is
    // enough to finish it.)
    const sp = spare(p, { x: at.i, y: at.j }, wave ? 'storm' : 'flag'), avail = sp.n, g0 = needBase(b, at, sp);
    const rest = ugD(b.x, b.y, lander.x, lander.y) * 0.15 - (aiRetake(p, b) ? AI_RETAKE.march : 0) - (aiNukeSeeks(p, b) ? AI_NUKE.march : 0) - (b.type === 'lander' ? (crushing ? 12 : 3) + (b.was !== undefined && isDown(b.was) && allies(p, b.was) ? 15 : 0) : 0) - (BDEFS[b.type].city ? (S.victory === 'domination' ? 6 : 2) : 0) - (BDEFS[b.type].lift ? 2 : 0) - (BDEFS[b.type].gup ? 30 : 0) - (BDEFS[b.type].deepcore ? 3 : 0); // (Arrival City: the richest prize, more so in Domination; a Lift whose fall pays)
    // (the way there, aiRoutePrice, only adds to what it takes: one that can't win without it isn't priced, Dec 8 2026)
    if (g0 + rest >= bs && g0 + rest >= hs) continue;
    const g = needAt(b, at, sp, g0), sc = g + rest;
    if (later) return true;
    if (sc >= bs && sc >= hs) continue;
    const n = pushing || wave ? Math.min(30, avail) : Math.min(crushing ? 30 : 22, crushing ? avail : avail - 2, Math.max(14, g + 2)); // (a Warden's push: all it can gather)
    if (n >= g && !aiBeaten(P, b, n)) { if (sc < bs) { bs = sc; tgt = b; spot = at; size = n; } }
    else if (sc < hs && g <= 28) { hs = sc; hard = { b, need: g }; }
  }
  // (aiSharp: held back by the way there, the first gun on it is the march's target when it can be taken: the guns
  // first, then the march. Not a gun under a Keep's own fire it can't take: then it masses, or its Missiles go first.)
  if (!tgt && routeHeld && !(P.stormOn)) {
    const gun = getE(routeHeld.gun), at = gun && !gun.dead && gun.owner === enemy && !aiBeaten(P, gun, 22) && spotBy(gun);
    if (at) {
      const sp = aiSpare(p, { x: at.i, y: at.j }, 'flag'), g = needAt(gun, at, sp), n = Math.min(crushing ? 30 : 22, sp.n - (crushing ? 0 : 2), Math.max(14, g + 2));
      if (later) return true;
      if (n >= g && !aiBeaten(P, gun, n)) { tgt = gun; spot = at; size = n; storm = false; }
      else if (g <= 28 && !hard) hard = { b: gun, need: g };
    }
  }
  // (After a think of long searches it sets off at the next: the squad's own ways, paceSquad, are as long again.)
  const R = sharp && P.routeCache;
  if (tgt && R && R.at === S.tick && R.n > AI_ROUTE.fresh && R.w >= routeWork() / 2) { P.stormT = stormT0; return true; }
  if (tgt && S.ls && stormHolds(spot.i + 0.5, spot.j + 0.5)) { if (sharp) P.stormT = stormT0; return true; } // (a local storm over it, or due: it waits)
  if (tgt) {
    if (sov && wave && storm) aiSovFeint(p, tgt, over); // (first, out of what the base doesn't take: everyone else goes with the storm)
    let { sent, rally, breach } = sendToRally(p, spot.i, spot.j, size, (storm && fullGarrisons) || wave ? 'all' : true, false, sharp ? 'col' : true);
    if (sent && wave) sent += aiWaveJoin(p, rally, size - sent, storm);
    if (sent && breach && breach.need > breach.shots) { recallRally(rally.id); aiWalled(P, tgt); } // (walls in the way it can't shoot through)
    else if (sent) {
      if (rally.col) { rally.tgt = tgt.id; rally.foe = tgt.owner; rally.looked = 0; }
      if (aiSharp(p) && !storm) rally.sweep = 1; // (it breaks the guns it comes to: sweepGun; a storm's once it goes in, aiStorm)
      P.march = rally.id; P.lastMarch = S.time; P.massFor = null; P.massT = 0; P.marchN = sent;
      if (sharp && P.stormT > 0 && S.time - P.stormT >= 240) P.stormT = 0; // (a clock that has run out only: a gun on the way taken while it masses doesn't start the 240 s again)
      if (storm) P.stormOn = { id: rally.id, base: tgt.id, foe: tgt.owner, n: sent, go: 0, all: wave ? 1 : 0, ...(by && by.fire !== undefined && spot === by ? { si: by.si, sj: by.sj, lane } : {}) };
      else rally.first = aiFirstGun(tgt.owner, spot.i, spot.j) || (BDEFS[tgt.type].city || BDEFS[tgt.type].lift || BDEFS[tgt.type].gup || BDEFS[tgt.type].deepcore ? tgt.id : 0); // (at the gun covering the flag first: see holdRally; at Arrival City, then the City)
      if (BDEFS[tgt.type].lift) megaWreckOrder(p, tgt, true); // (a Lift it marches on for its fall: wrecked, not seized; any other megastructure it seizes)
      const late = rally.col && rally.eta ? Math.max(0, rally.eta + MARCH_COL.stay - 150 - S.time) : 0; // (in column: its time counts from when it is there)
      (P.fights = P.fights || []).push({ r: rally.id, x: tgt.x, y: tgt.y, n: sent, t: S.time + late, ids: rallyMembers(rally.id).map((u) => u.id) });
      P.siegeAt = { x: tgt.x, y: tgt.y, until: S.time + 150 + late };
      if (sov && !(wave && storm)) aiSovFeint(p, tgt); // (Sovereign: a second band at the foe's weakest place, the far side)
      return true;
    }
  } else if (hard) {
    // Held back: it masses for it, its Missiles and bomber soften the spot meanwhile, and a Bulwark comes to lead.
    P.massFor = { need: hard.need + 2, until: S.time + 240, march: true, lead: strong || wave }; if (!(P.massT > S.time - 480)) P.massT = S.time; // (`lead`: with a decisive lead its warbots stay home off the crates meanwhile, see lootHeld)
    P.siegeAt = { x: hard.b.x, y: hard.b.y, until: S.time + 60 };
    P.soften = { x: hard.b.x, y: hard.b.y, until: S.time + 60 };
    P.shieldWant = S.time;
  }
  return false;
}

/**
 * An Easy rival's finishing march (the owner, Nov 28 2026). Medium and up finish a beaten rival through aiMarch; an Easy
 * rival keeps a warbot in each Outpost and drew its marches from the spares near the flag only, so with 20 warbots to 3
 * it never marched (Standard 11, Settler, ran out the clock). From AI_EASY_FINISH.at in, with `lead` times the rival's
 * army and `plus` more armed (`least` at least: see aiThink), it gathers every spare warbot, its forts' last ones too
 * (rear 'all', as a storm does; its Command Base keeps its own), up to `most`, and marches on the rival's least-defended
 * building (aiEasyPick). Once that is down and nothing is left by the flag, the flag moves on to the next least-defended
 * the band can take from there (aiEasyRoll), and so on; it comes home after `stay` s with nothing taken, or when there
 * is nothing it can take, leaving crates be on the way (a band called home went back for the crates under a Keep and
 * was shot down a few at a time). Returns true when a march set off.
 */
const AI_EASY_FINISH = { at: 3000, lead: 2.5, plus: 4, least: 10, pad: 4, route: 1, tries: 16, base: 4, spare: 2, most: 30, stay: 240, near: 3.5,
  ahead: { lead: 2, plus: 2, built: 0.75 } };
function aiEasyFinish(p, lvl, enemy) {
  const P = S.players[p], lander = getE(P.lander), F = AI_EASY_FINISH;
  if (!lander) return false;
  const sp = aiSpare(p, { x: lander.x, y: lander.y }, 'storm');
  if (sp.n < F.least) return false;
  const pick = aiEasyPick(p, lvl, enemy, { x: lander.x + 0.5, y: lander.y + 0.5 }, Math.min(F.most, sp.n), sp.shields);
  if (!pick) return false;
  const { sent, rally } = sendToRally(p, pick.spot.i, pick.spot.j, Math.min(F.most, sp.n), 'all', false, true);
  if (!sent) return false;
  rally.first = pick.b.id;
  P.march = rally.id; P.lastMarch = S.time; P.easyFin = rally.id;
  (P.fights = P.fights || []).push({ x: pick.b.x, y: pick.b.y, n: sent, t: S.time, ids: rallyMembers(rally.id).map((u) => u.id) });
  return true;
}
/**
 * The rival's least-defended building for an Easy rival's finishing band of n (`shields` of them Bulwarks) setting out
 * from `from`: { b, spot }, its flag beside it on the side the band comes from, or null. What it takes is aiTakeNeed's
 * count, and twice the fire of every other gun that reaches within `route` tiles of the band's way there (findPath, as
 * a march goes, for the `tries` cheapest) or `pad` of the flag: it keeps out of gun reach unless it far outnumbers the
 * guns (the first try at an Easy finish marched 14 at the nearest fort, guns and all, and lost them all; a later one
 * walked round the far side of the map, past a Keep). Its Command Base counts `base` less, the nearer a little less;
 * never where it was beaten (aiBeaten), nor on a home hulk in The Graveyard's first minutes.
 */
function aiEasyPick(p, lvl, enemy, from, n, shields) {
  const P = S.players[p], hz = homeZone(p), F = AI_EASY_FINISH, guns = aiGuards(enemy, 0, 0, 1e4, null).filter((e) => aiDefReach(e.b));
  const fi = clamp(Math.floor(from.x), 0, S.W - 1), fj = clamp(Math.floor(from.y), 0, S.H - 1);
  const list = [];
  for (const b of S.buildings) {
    if (b.dead || b.owner !== enemy || !b.built || fogHid(b) || BDEFS[b.type].barrier || aiGraveHomeShut(b) || aiBeaten(P, b, n)) continue;
    let at = null, ad = Infinity;
    for (const [di, dj] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
      const i = b.x + di, j = b.y + dj, d = dist2(i + 0.5, j + 0.5, from.x, from.y);
      if (d < ad && inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === hz) { ad = d; at = { i, j }; }
    }
    if (!at) continue;
    const need = aiTakeNeed(b, lvl, shields);
    if (n < need + F.spare) continue;
    list.push({ b, spot: at, need, sc: need + dist(b.x, b.y, from.x, from.y) * 0.05 - (b.type === 'lander' ? F.base : 0) });
  }
  list.sort((a, c) => a.sc - c.sc || a.b.id - c.b.id);
  for (const c of list.slice(0, F.tries)) {
    const way = findPath(fi, fj, c.spot.i, c.spot.j, undefined, { who: p, breach: true, offMul: WARBOT_OFFROAD, cover: p });
    if (!way) continue;
    const ax = c.spot.i + 0.5, ay = c.spot.j + 0.5;
    const fire = aiFire(guns.filter((e) => {
      if (e.b === c.b) return false;
      const r = aiDefReach(e.b), gx = e.b.x + 0.5, gy = e.b.y + 0.5, rr = (r + F.route) * (r + F.route);
      return dist2(gx, gy, ax, ay) <= (r + F.pad) * (r + F.pad) || way.some((t) => dist2(gx, gy, (t % S.W) + 0.5, ((t / S.W) | 0) + 0.5) <= rr);
    }), shields);
    if (n >= c.need + 2 * Math.ceil(fire - 1e-9) + F.spare) return c;
  }
  return null;
}
/**
 * An Easy rival's finishing band (aiEasyFinish) with its building down and nothing left by its flag: the flag moves on
 * to the next least-defended building the band can take from there (aiEasyPick), or the band comes home.
 */
function aiEasyRoll(p, lvl, enemy, r) {
  const P = S.players[p], F = AI_EASY_FINISH, g = getE(r.first);
  if (g && !g.dead && g.owner === enemy) return;
  for (const b of S.buildings) if (!b.dead && b.owner === enemy && !fogHid(b) && !BDEFS[b.type].barrier && dist2(b.x + 0.5, b.y + 0.5, r.x, r.y) <= F.near * F.near) return;
  const band = rallyMembers(r.id).filter((u) => botArmed(u));
  const sh = band.filter((u) => BOTS[u.type].shield).length;
  const pick = band.length && aiEasyPick(p, lvl, enemy, { x: r.x, y: r.y }, band.length, sh);
  if (!pick) { aiEasyHome(P, r); return; }
  r.x = pick.spot.i + 0.5; r.y = pick.spot.j + 0.5; r.first = pick.b.id;
  P.lastMarch = S.time;
  (P.fights = P.fights || []).push({ x: pick.b.x, y: pick.b.y, n: band.length, t: S.time, ids: band.map((u) => u.id) });
}
/** An Easy rival's finishing band comes home, leaving crates be on the way (RECALL_NO_LOOT). */
function aiEasyHome(P, r) {
  for (const u of rallyMembers(r.id)) u.noLoot = S.time + RECALL_NO_LOOT;
  recallRally(r.id);
  if (P.march === r.id) P.march = 0;
  P.easyFin = 0;
}

/**
 * A Barracks when it needs one (Medium and up; the owner's ask, Nov 29 2026: "if they have the need"). Every
 * AI_BARRACKS.every seconds: the army it means to gather (what it masses for a march, P.massFor, or its whole army
 * once that is big enough to march: twice its attack threshold) against the room in the garrisons near its front (its
 * fort nearest the enemy Command Base, on its home ground, and every garrison of its within AI_BARRACKS.near tiles of
 * it, Barracks and their sites included). More than AI_BARRACKS.over past that room, it wants one more Barracks there
 * (P.barWant: the front fort, for AI_BARRACKS.hold seconds), up to AI_BARRACKS.most, one site at a time. Its warbots
 * fill the garrisons nearest the front first (goGarrison), so the army gathers there, and a march draws on the
 * garrisons near its flag (aiSpare). With its front a Keep or the Command Base (room enough) it builds none.
 * One the front has left behind is moved up instead (aiMoveUp), as the owner plays: when that room is wanted, or none
 * stands within AI_BARRACKS.near tiles of the front fort. Another is built only when none is left behind.
 */
const AI_BARRACKS = { every: 15, near: 12, over: 4, most: 2, hold: 120, back: 4 };
function aiBarracks(p, lvl, me, counts) {
  const P = S.players[p];
  if (aiMoving(p, me, 'barracks') || S.time < (P.barT || 0)) return;
  P.barT = S.time + AI_BARRACKS.every;
  if (P.barWant && S.time >= P.barWant.until) P.barWant = null;
  const ups = aiMovesUp(p);
  if (!warOn() || S.mode === 'colony' || (!ups && (counts.barracks || 0) >= AI_BARRACKS.most) || me.some((b) => b.type === 'barracks' && !b.built && !b.moveFrom)) return;
  const foeL = ups ? aiFieldFoe(p) : getE(S.players[rivalOf(p)] && S.players[rivalOf(p)].lander);
  if (!foeL || foeL.dead) return;
  const F = ups ? aiFront(p, me, foeL) : null, bars = ups ? me.filter((b) => b.type === 'barracks' && b.built) : [];
  const army = aiArmyOf(p), massing = P.massFor && S.time <= P.massFor.until ? P.massFor.need : 0;
  const want = Math.max(massing, army >= lvl.threshold * 2 ? army : 0);
  // The Barracks farthest from the front, left behind it.
  const left = F && bars.filter((b) => dist(b.x, b.y, F.x, F.y) > AI_MOVE_UP.far).sort((a, b) => dist2(b.x, b.y, F.x, F.y) - dist2(a.x, a.y, F.x, F.y) || a.id - b.id)[0];
  if (left && !bars.some((b) => dist2(b.x, b.y, F.x, F.y) <= AI_BARRACKS.near * AI_BARRACKS.near)) { aiMoveUp(p, lvl, left, F, F); return; }
  if (!want) return;
  const hz = homeZone(p);
  let front = null, fd = Infinity;
  for (const b of me) {
    if (!b.built || !landFort(BDEFS[b.type]) || S.zone[tIdx(b.x, b.y)] !== hz) continue;
    const d = dist2(b.x, b.y, foeL.x, foeL.y);
    if (d < fd || (d === fd && b.id < front.id)) { fd = d; front = b; }
  }
  if (!front) return;
  let room = 0;
  const R2 = AI_BARRACKS.near * AI_BARRACKS.near;
  for (const b of me) if (BDEFS[b.type].mil && !BDEFS[b.type].bunker && S.zone[tIdx(b.x, b.y)] === hz && dist2(b.x, b.y, front.x, front.y) <= R2) room += BDEFS[b.type].garrison;
  if (want <= room + AI_BARRACKS.over) return;
  if (left) { aiMoveUp(p, lvl, left, F, F); return; }
  if ((counts.barracks || 0) >= AI_BARRACKS.most) return;
  P.barWant = { x: front.x, y: front.y, until: S.time + AI_BARRACKS.hold, n: (counts.barracks || 0) + 1, want, room };
}

/**
 * Field buildings follow the front (the owner's way, Dec 22 2026: "I follow my front with my barracks and repair station,
 * moving each time instead of building new"). The rival's front fort is its fort nearest the enemy Command Base out of
 * reach of enemy guns, on its home ground (aiFront; P.fieldF: which, and since when). A Barracks (aiBarracks) or its field Repair Station (aiMend)
 * more than AI_MOVE_UP.far tiles from it moves up behind it by the player's own Move (startMove: free, its Workers put the
 * new one up, the old one works till then and its warbots go with it), one of a kind at a time, once every
 * AI_MOVE_UP.every seconds at most. Only when that fort has been the front for AI_MOVE_UP.hold seconds; with no armed foe
 * within AI_MOVE_UP.foe tiles of the building or the new spot, and neither building nor fort hit in the last
 * AI_MOVE_UP.quiet; and at least AI_MOVE_UP.gain tiles nearer for it. Going forward takes an army of its attack
 * threshold; falling back to a front nearer home doesn't. A move is called off (aiMoving) when a foe comes to its site,
 * the front has gone elsewhere, or it isn't done in AI_MOVE_UP.wait seconds.
 * aiMovesUp is a function of the player so that the Warlord bench can keep it off for its turtler.
 */
const AI_MOVE_UP = { far: 14, gain: 5, hold: 45, every: 90, wait: 240, quiet: 20, foe: 7, turn: 180 };
function aiMovesUp(p) { return S.mode !== 'colony' && warOn() && S.difficulty !== 'easy' && !!S.players[p] && !!S.players[p].ai; }
/**
 * The Command Base of the foe rival p's field buildings face (P.fieldQ: q, that foe; n, another it is set on, since t). With
 * two colonies there is only the one. With more, its rival (rivalOf) changes, every minute or two where foes don't take
 * turns (rivalTurns), and buildings that went with it crossed the map and back: they turn to another foe only once it has
 * been set on it for AI_MOVE_UP.turn seconds, or theirs is out.
 */
function aiFieldFoe(p) {
  const P = S.players[p], q = rivalOf(p), at = (k) => { const L = S.players[k] && !S.players[k].out && foes(k, p) ? getE(S.players[k].lander) : null; return L && !L.dead ? L : null; };
  if (nColonies() > 2) {
    const F = P.fieldQ;
    if (!F || !at(F.q)) P.fieldQ = { q, n: q, t: S.time };
    else if (q === F.q || q !== F.n) { F.n = q; F.t = S.time; }
    else if (S.time - F.t >= AI_MOVE_UP.turn) { F.q = q; F.t = S.time; }
    return at(P.fieldQ.q);
  }
  return at(q);
}
/** Rival p's Repair Stations, one on the move counted once (not its new site). */
function stationsOf(me) { return me.filter((b) => b.type === 'repair' && !b.dead && !(b.moveFrom && !b.built)); }
/**
 * Rival p's front fort for its field buildings: the nearest to its foe's Command Base foeL, on its home ground, out of
 * reach of an enemy gun (its foremost Outpost often stands in one's, where no Worker builds; with none out of reach, the
 * nearest). And since when it has been: P.fieldF.
 */
function aiFront(p, me, foeL) {
  const P = S.players[p], hz = homeZone(p), T = S.terr ? ttyBuilt(p) : null; // (Territories: on ground it has built up, not one it only passes through)
  let front = null, fd = Infinity, any = null, ad = Infinity;
  for (const b of me) {
    if (b.dead || !b.built || !landFort(BDEFS[b.type]) || S.zone[tIdx(b.x, b.y)] !== hz || (T && T[ttyMap()[tIdx(b.x, b.y)]] < 2)) continue;
    const d = dist2(b.x, b.y, foeL.x, foeL.y);
    if (d < ad || (d === ad && b.id < any.id)) { ad = d; any = b; }
    if ((d < fd || (d === fd && b.id < front.id)) && !gunCovers(p, tIdx(b.x, b.y))) { fd = d; front = b; }
  }
  front = front || any;
  if (front && (!P.fieldF || P.fieldF.id !== front.id)) P.fieldF = { id: front.id, since: S.time };
  return front;
}
/** Is an armed foe of p's within AI_MOVE_UP.foe tiles of (x, y), or in reach of its guns? */
function aiHotGround(p, x, y) { return gunCovers(p, tIdx(x, y)) || !!nearestEnemyBot(p, x + 0.5, y + 0.5, AI_MOVE_UP.foe, false, false, true, armedThreat); }
/** Is one of rival p's `type` buildings on the move? One that has gone wrong (AI_MOVE_UP) is called off here, every think. */
function aiMoving(p, me, type) {
  const P = S.players[p], b = me.find((e) => e.type === type && !e.dead && e.moving);
  if (!b) return false;
  const s = getE(b.moving), foeL = aiFieldFoe(p), front = foeL && aiFront(p, me, foeL);
  if (s && !s.dead && front && S.time - s.born <= AI_MOVE_UP.wait && dist(s.x, s.y, front.x, front.y) <= AI_MOVE_UP.far + 4 && !aiHotGround(p, s.x, s.y)) return true;
  cancelMove(b);
  (P.mvT = P.mvT || {})[type] = S.time + AI_MOVE_UP.every;
  return true;
}
/** Move rival p's building b to a spot close by `at` (its front fort, or a Barracks there), if it's time and safe to (AI_MOVE_UP). */
function aiMoveUp(p, lvl, b, front, at, back) {
  const P = S.players[p], L = getE(P.lander), A = AI_MOVE_UP, T = P.mvT = P.mvT || {};
  if (S.time < (T[b.type] || 0) || !P.fieldF || S.time - P.fieldF.since < A.hold || !movable(b)) return false;
  if (S.time - (b.lastHit ?? -99) < A.quiet || S.time - (front.lastHit ?? -99) < A.quiet) return false;
  const ahead = !L || dist2(at.x, at.y, L.x, L.y) > dist2(b.x, b.y, L.x, L.y);
  if (ahead && aiArmyOf(p) < lvl.threshold) return false;
  if (nearestEnemyBot(p, b.x + 0.5, b.y + 0.5, A.foe, false, false, true, armedThreat)) return false;
  // The spot, as for a new one (aiSearchSpot, by its want).
  const k = b.type === 'barracks' ? 'barWant' : 'mendWant', was = P[k];
  P[k] = { x: at.x, y: at.y, until: S.time + 1, n: 0, back };
  const spot = aiFindSpot(p, b.type, L);
  P[k] = was;
  T[b.type] = S.time + A.every / 3; // (no good spot: another look in a while)
  if (!spot || dist(spot.x, spot.y, at.x, at.y) > AI_MEND.near || dist(spot.x, spot.y, at.x, at.y) > dist(b.x, b.y, at.x, at.y) - A.gain || aiHotGround(p, spot.x, spot.y)) return false;
  const r = startMove(p, b, spot.x, spot.y);
  if (!r.ok) return false;
  r.building.prio = 'high';
  T[b.type] = S.time + A.every;
  return true;
}

/**
 * Field repairs (aiSharp; the owner's ask of Dec 10 2026, "pull back damaged units instead of fighting to the death"):
 * two Repair Stations at most, the one at home (the first, by its Command Base, which stays) and a field one: every
 * AI_MEND.every seconds, with an army of its attack threshold or more and none within AI_MEND.near tiles of its front
 * (aiFront: the Barracks close behind the front fort, or the fort itself), it puts the field one up there (P.mendWant: the
 * plan builds it, aiSearchSpot places it AI_MEND.back tiles behind the fort, AI_MEND.beside from the Barracks). From then
 * on that one moves with the front, forward or back (aiMoveUp), and no third is ever built. With only one left and that
 * one out in the field, it is the one that moves. And its hurt warbots pull out at AI_MEND.retreat
 * of their health (P.retreatAt, as a player's Army Group's Retreat when weak), not REPAIR_RETREAT, and go back in once
 * mended (resumeAfterRepair). A player can do both: build where they like, and set the level their group pulls out at.
 */
const AI_MEND = { every: 20, near: 10, most: 2, hold: 120, back: 4, beside: 3, home: 14, retreat: 0.5, far: 30 };
function aiMend(p, lvl, me, counts) {
  const P = S.players[p];
  if (!aiSharp(p) || !warOn() || aiMoving(p, me, 'repair') || S.time < (P.mendT || 0)) return;
  P.mendT = S.time + AI_MEND.every;
  P.retreatAt = AI_MEND.retreat; P.retreatFar = AI_MEND.far;
  if (P.mendWant && S.time >= P.mendWant.until) P.mendWant = null;
  if (me.some((b) => b.type === 'repair' && !b.built && !b.moveFrom)) return;
  const foeL = aiFieldFoe(p), L = getE(P.lander);
  if (!foeL || !L) return;
  const front = aiFront(p, me, foeL);
  if (!front) return;
  // Beside the Barracks its warbots wait in at the front (or the site of one moving up), or the front fort.
  let at = front, bd = (AI_BARRACKS.near + 2) ** 2;
  for (const b of me) if (b.type === 'barracks' && !b.dead && !b.moving) { const d = dist2(b.x, b.y, front.x, front.y); if (d <= bd && (at === front || d < bd)) { bd = d; at = b; } }
  const near = (b) => dist2(b.x, b.y, at.x, at.y) <= AI_MEND.near * AI_MEND.near || dist2(b.x, b.y, front.x, front.y) <= AI_MEND.near * AI_MEND.near;
  const back = at === front ? AI_MEND.back : AI_MEND.beside, dL = (b) => dist2(b.x, b.y, L.x, L.y);
  const st = stationsOf(me).sort((a, b) => dL(a) - dL(b) || a.id - b.id);
  const field = st.length >= 2 ? st[st.length - 1] : st.length && dL(st[0]) > AI_MEND.home * AI_MEND.home ? st[0] : null;
  if (field) { if (!near(field)) aiMoveUp(p, lvl, field, front, at, back); return; }
  if (st.length >= AI_MEND.most || st.some(near) || aiArmyOf(p) < lvl.threshold) return;
  P.mendWant = { x: at.x, y: at.y, until: S.time + AI_MEND.hold, n: (counts.repair || 0) + 1, back };
}

/**
 * Troop Carriers for the rival (the owner's rule: the rival uses what the player has, and well; sim.js "Troop
 * Carriers"). Commander and Warlord only (aiRides), with its foe's Command Base TROOP.aiFar tiles or more from its own:
 * every 10 s, with an army of its attack threshold or more and no Barracks, it wants one by its front fort (aiBarracks'
 * want, P.barWant), orders carriers one at a time (with an army of twice its threshold and a carrier's Alloy and Chips
 * to spare) up to TROOP.aiPer at each Barracks it has, and its robots on their way to a far garrison
 * (new ones from the Foundry for the front, a march called home) ride if that is quicker (rideHome). Its marches ride
 * too (sendToRally). P.tcT (when it looks again) is hashed.
 */
/**
 * A Commander or Warlord on the march (P.march, P.siegeAt; aiRides): an armored train of its own with a Troop Car, idle
 * or between runs with nothing aboard, whose track joins track of its foe's within 8 tiles of what the march is after
 * (assaultDropWhy), makes an assault run beside it, as the player's order does (orderAssault): up to 8 of its armed
 * warbots within 14 tiles of the train's station ride (3 at least). It buys no train or upgrade for it, and gets nothing
 * a player wouldn't. Every 15 s at most.
 */
function aiAssault(p) {
  const P = S.players[p], at = P && P.siegeAt;
  if (!aiRides(p) || S.time < (P.asT || 0)) return;
  P.asT = S.time + 15;
  if (!P.march || !at || S.time > at.until) return;
  const trains = S.bots.filter((u) => !u.dead && u.owner === p && BOTS[u.type].rail && u.armored && u.cars && u.cars.troop && !assaultWhy(p, u) && !cargoCount(u) && !(u.task && u.task.type !== 'haul')).sort((a, b) => a.id - b.id);
  if (!trains.length) return;
  const W = S.W, R0 = 8, drops = [];
  for (let dj = -R0; dj <= R0; dj++) for (let di = -R0; di <= R0; di++) {
    const i = Math.floor(at.x) + di, j = Math.floor(at.y) + dj;
    if (!inMap(i, j) || di * di + dj * dj > R0 * R0) continue;
    const t = j * W + i, o = wayOwner(t);
    if (S.rail[t] && ((o >= 0 && foes(o, p)) || (S.owner[t] >= 0 && foes(S.owner[t], p)))) drops.push([di * di + dj * dj, t]);
  }
  if (!drops.length) return;
  drops.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const T of trains) {
    const home = assaultHome(T);
    if (!home) continue;
    const drop = drops.slice(0, 3).find(([, t]) => !assaultDropWhy(T, t));
    if (!drop) continue;
    const us = S.bots.filter((u) => !u.dead && u.owner === p && isArmy(u) && botArmed(u) && trainRider(u) && !(u.task && u.task.type === 'hold' && u.task.rally === P.march) && dist2(u.x, u.y, home.x + 0.5, home.y + 0.5) <= 14 * 14)
      .sort((a, b) => dist2(a.x, a.y, home.x, home.y) - dist2(b.x, b.y, home.x, home.y) || a.id - b.id).slice(0, 8);
    if (us.length < 3) continue;
    if (!orderAssault(p, T, drop[1] % W, (drop[1] / W) | 0, us.map((u) => u.id))) { P.stats.aiAssault = (P.stats.aiAssault || 0) + 1; return; }
  }
}
function aiRides(p) { const P = S.players[p]; return !!(P && P.ai && warOn() && S.mode !== 'colony' && diffAtLeast('hard')); }
function aiCarriers(p, lvl, me, counts) {
  const P = S.players[p];
  if (!aiRides(p) || S.time < (P.tcT || 0)) return;
  P.tcT = S.time + 10;
  const L = getE(P.lander), foeL = getE(S.players[rivalOf(p)] && S.players[rivalOf(p)].lander);
  if (!L || !foeL || foeL.dead || dist(L.x, L.y, foeL.x, foeL.y) < TROOP.aiFar || S.time < AI_DEFENCE_AT) return;
  if (!(counts.barracks || 0) && !(P.barWant && S.time < P.barWant.until) && aiArmyOf(p) >= lvl.threshold) {
    const hz = homeZone(p);
    let front = null, fd = Infinity;
    for (const b of me) {
      if (!b.built || !landFort(BDEFS[b.type]) || S.zone[tIdx(b.x, b.y)] !== hz) continue;
      const d = dist2(b.x, b.y, foeL.x, foeL.y);
      if (d < fd || (d === fd && b.id < front.id)) { fd = d; front = b; }
    }
    if (front) P.barWant = { x: front.x, y: front.y, until: S.time + AI_BARRACKS.hold, n: 1, want: 0, room: 0 };
  }
  // One at a time, and only with the parts to spare and an army worth carrying: the yard's parts are hauled as urgently
  // as the Foundry's, and a rival short of Chips that ordered two at once starved its Foundry for minutes (Long haul 11).
  const sp = spendable(p), rd = BOTS.carrier.parts;
  if (aiArmyOf(p) >= lvl.threshold * 2 && (sp.alloy || 0) >= rd && (sp.chip || 0) >= rd) {
    for (const b of me) if (b.built && BDEFS[b.type].barracks && !(b.yard && b.yard.carrier) && bayOf(b).length < TROOP.aiPer) { orderAtYard(b, 'carrier', 1); break; }
  }
  const going = [];
  for (const u of S.bots) if (!u.dead && u.owner === p && isArmy(u) && !u.inside && u.task && u.task.type === 'garrison' && canRide(u)) going.push(u);
  if (going.length >= 3) rideHome(p, going, 3);
}

/** Allow time for the slow units and detours on long marches on Immense or Planetary. */
function aiMarchTime(lander, flag, baseTime) {
  if (S.settings.size < IMMENSE_SIZE || !lander) return baseTime;
  const extraTiles = Math.max(0, ugD(lander.x + 0.5, lander.y + 0.5, flag.x, flag.y) - 60);
  return baseTime + extraTiles * WARBOT_OFFROAD / BOTS.bulwark.speed;
}

/**
 * A march in column (Dec 23 2026; Warlord and up, r.col). Logged over 24 games, a march whose front met the enemy with
 * less than half of it there lost 173 robots for 95: 26 set out on Long haul 3, two stood at the front, and 23 died for
 * one. So from AI_COL.from tiles of its flag its head stands (task.wait, dropped when it's shot at) while the bulk of it
 * (AI_COL.bulk of those within AI_COL.with tiles of the head) is more than AI_COL.gap tiles behind: AI_COL.most seconds
 * in all, not with one of them in a fight, nor under a gun, nor closer to the flag than AI_COL.to.
 */
const AI_COL = { from: 45, to: 9, with: 35, bulk: 0.75, gap: 5, back: 3, most: 40, step: 1.6 };
function aiColumn(p) {
  const P = S.players[p], r = P.march && rallyById(P.march);
  if (!r || !r.col || (r.colT || 0) >= AI_COL.most) return;
  const us = [];
  let head = Infinity, by = 0;
  for (const u of rallyMembers(r.id)) {
    if (u.inside || !isArmy(u) || u.task.type !== 'hold' || u.task.phase === 'recharge' || !botArmed(u) || aloft(u)) continue;
    const d = dist(u.x, u.y, r.x, r.y);
    if (d < AI_COL.to) { if (u.fight) return; by++; continue; } // (one or two there already don't count; a quarter of it there, and the rest go in)
    us.push([d, u]);
    if (!(u.task.wait > S.time + AI_COL.step)) head = Math.min(head, d); // (not one still waiting to set off)
  }
  if (head > AI_COL.from || by * 4 > us.length + by) return;
  const near = us.filter((q) => q[0] >= head && q[0] <= head + AI_COL.with).sort((a, c) => a[0] - c[0] || a[1].id - c[1].id);
  if (near.length < 4 || near.some((q) => q[1].fight || S.time - (q[1].hurtT ?? -99) < 3)) return;
  const bulk = near[Math.min(near.length - 1, Math.floor(near.length * AI_COL.bulk))][0];
  if (bulk - head <= AI_COL.gap) return;
  const go = near.filter((q) => q[0] < bulk - AI_COL.back && !S.rail[tIdx(Math.floor(q[1].x), Math.floor(q[1].y))]);
  if (go.some((q) => gunCovers(p, tIdx(Math.floor(q[1].x), Math.floor(q[1].y))))) return;
  for (const q of go) q[1].task.wait = Math.max(q[1].task.wait || 0, S.time + AI_COL.step);
  r.colT = (r.colT || 0) + 1;
}

/**
 * A march that is losing (Commander and Warlord): under half of it left armed and as many enemy army round it as it has
 * left. It comes home to join what the Foundry has made since, rather than be shot down to the last (P.marchN: what set
 * off). (Marches used to stand at their flag for their full time whatever was left of them.)
 */
function aiMarchLost(p, r) {
  const P = S.players[p];
  if (!diffAtLeast('hard') || !P.marchN) return false;
  const band = rallyMembers(r.id).filter(botArmed);
  if (band.length * 2 >= P.marchN) return false;
  if (!band.length) return true;
  let cx = 0, cy = 0, them = 0;
  for (const u of band) { cx += u.x / band.length; cy += u.y / band.length; }
  for (const u of S.bots) if (!u.dead && u.owner >= 0 && !isWild(u.owner) && foes(u.owner, p) && isArmy(u) && dist2(u.x, u.y, cx, cy) <= 81 && u.kh !== 1) them++;
  return them >= band.length;
}

/**
 * The last look before a storm goes in (Dec 22 2026). It was weighed when it set off, two or three minutes earlier, and the
 * enemy builds meanwhile: a storm of 27 that needed 27 went in where it took 39 by then (Standard 9: 7 guns and 14 robots)
 * and lost 20 in fifteen seconds, and its lead with them. AI_LOOK.margin times what the base takes to set off (what it
 * loses 16 of 17 to is no fair estimate), AI_LOOK.look times it to go in.
 */
const AI_LOOK = { margin: 1, look: 0.8, bat: 15, reach: 30, at: 25, by: 12, march: 0.9 };
function aiStormShort(p, eb, band, stay) {
  let n = 0, sh = 0; for (const u of band) { if ((u.bat ?? 100) >= AI_LOOK.bat) n++; if (BOTS[u.type].shield) sh++; }
  let more = 0; // (`stay`: one that is in already counts whoever else stands there against it, a teammate's or a third colony's: aiAnswerNeed knows the owner's only)
  if (stay) for (const u of S.bots) if (!u.dead && !u.inside && u.owner !== eb.owner && u.owner >= 0 && foes(u.owner, p) && isArmy(u) && botArmed(u) && u.kh !== 1 && dist2(u.x, u.y, eb.x + 0.5, eb.y + 0.5) <= AI_ANSWER.r * AI_ANSWER.r) more++;
  return n < (aiTakeNeed(eb, aiLevel(p), sh) + more * AI_ANSWER.more + (S.players[p].stormOn && S.players[p].stormOn.lane || 0)) * AI_LOOK.look;
}
/**
 * The same look for a march in column (Dec 23 2026), once, as its first robots come within AI_LOOK.at tiles of its flag and six in ten of
 * it are with them. Logged over 12 games: in the 70 s a march walks, what its target takes went from 13 to 20 while it stayed 14; those
 * that still had enough at the gate took 4 of 6 and killed more than they lost, the rest took 5 of 17 and lost 141 for 99.
 */
function aiMarchLook(p) {
  const P = S.players[p], r = P.march && rallyById(P.march);
  if (!r || !r.col || r.looked || !r.tgt || (P.stormOn && P.stormOn.id === r.id)) return;
  const band = rallyMembers(r.id).filter((u) => botArmed(u) && isArmy(u)), d = (u) => dist(u.x, u.y, r.x, r.y);
  const ds = band.map((u) => (u.task.wait > S.time + AI_COL.step ? 1e9 : d(u))).sort((a, b) => a - b), head = ds.length ? ds[ds.length >> 2] : Infinity; // (a quarter of it is there: one that got ahead alone isn't the march)
  if (head > AI_LOOK.at) return;
  const with_ = band.filter((u) => d(u) <= head + AI_LOOK.by);
  if (with_.length * 10 < band.length * 6 && head > AI_COL.to) return;
  r.looked = 1;
  const b = getE(r.tgt);
  if (!b || b.dead || !foes(b.owner, p)) return;
  if (!S.endless && ((BDEFS[b.type].gup && b.gOn) || (S.victory === 'domination' && S.dom && S.dom.lead === b.owner))) return; // (it is there to stop a win: short or not)
  if (aiOnClock(p, r) || aiSeizing(p, r)) return;
  let sh = 0, fit = 0; for (const u of band) { if (BOTS[u.type].shield) sh++; if ((u.bat ?? 100) >= BATTERY.low) fit++; }
  if (fit >= aiTakeNeed(b, aiLevel(p), sh) * AI_LOOK.march || with_.filter((u) => u.fight || S.time - (u.hurtT ?? -99) < 3).length * 4 >= with_.length) return; // (enough; or in it already)
  aiStormTurn(p, r, band);
}
/**
 * Is this storm shot at on its way, or while it forms up at its flag r? Then the robots of it that are together, else null:
 * AI_UFIRE.hit of them hit in the last `secs` seconds, and one in `share`; together: within `by` tiles of the middle of
 * it, or of the flag if more are there, and that middle within `at` of the flag. Mortar Pits shot storms to pieces that stood waiting for four in five to arrive.
 */
const AI_UFIRE = { hit: 3, share: 8, secs: 4, by: 12, at: 32 };
function aiStormFire(band, r) {
  const hit = band.filter((u) => S.time - (u.hurtT ?? -99) < AI_UFIRE.secs).length;
  if (hit < AI_UFIRE.hit || hit * AI_UFIRE.share < band.length) return null;
  let x = 0, y = 0;
  for (const u of band) { x += u.x / band.length; y += u.y / band.length; }
  if (dist(x, y, r.x, r.y) > AI_UFIRE.at) return null;
  const by = (cx, cy) => band.filter((u) => dist2(u.x, u.y, cx, cy) <= AI_UFIRE.by * AI_UFIRE.by), mid = by(x, y), at = by(r.x, r.y);
  return at.length > mid.length ? at : mid; // (a few on their way back from the charger pull the middle off the flag)
}
/** A storm that is too small by now (aiStormShort) goes for the fort in reach that costs it least and that it can take, as a march; with none, it goes home. */
function aiStormTurn(p, r, band) {
  const P = S.players[p], T = P.stormOn || { foe: r.foe }, lvl = aiLevel(p), at = { x: r.x, y: r.y }, z = S.zone[tIdx(Math.floor(r.x), Math.floor(r.y))];
  let sh = 0, fit = 0; for (const u of band) { if (BOTS[u.type].shield) sh++; if ((u.bat ?? 100) >= BATTERY.low) fit++; } // (flat ones take no fort either)
  let best = null, spot = null, bs = Infinity;
  for (const b of S.buildings) {
    if (S.ug && ugHides(p, tIdx(b.x, b.y))) continue; // (nothing in a cave it doesn't know)
    if (b.dead || !b.built || b.owner !== T.foe || b.type === 'lander' || !BDEFS[b.type].mil || wrecksFalling(BDEFS[b.type]) || aiGraveHomeShut(b) || aiBeaten(P, b, fit)) continue;
    const d = dist(b.x, b.y, at.x, at.y);
    if (d > AI_LOOK.reach) continue;
    const need = aiTakeNeed(b, lvl, sh), sc = need + d * 0.3;
    if (need > fit || sc >= bs) continue;
    for (const [di, dj] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
      const i = b.x + di, j = b.y + dj;
      if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === z) { best = b; bs = sc; spot = [i, j]; break; }
    }
  }
  P.stormOn = null;
  if (r.col && P.fights) P.fights = P.fights.filter((f) => f.r !== r.id); // (nothing was fought where it was going)
  if (!best) { recallRally(r.id); P.march = 0; return; }
  r.x = spot[0] + 0.5; r.y = spot[1] + 0.5; r.first = aiFirstGun(best.owner, spot[0], spot[1]) || 0; r.sweep = 1;
  r.tgt = best.id; r.foe = best.owner; r.looked = 1;
  if (r.col) (P.fights = P.fights || []).push({ r: r.id, x: best.x, y: best.y, n: band.length, t: S.time, ids: band.map((u) => u.id) });
  P.lastMarch = S.time; if (r.eta) r.eta = 0; P.siegeAt = { x: best.x, y: best.y, until: S.time + 150 };
}

/**
 * More for a storm on its way (Dec 23 2026). A storm was whoever could go the moment it set off: on Long haul 5, 27 to 29
 * went with 42 in the army, two to four minutes' walk, and 12 more stood charged in a Keep at home. So while a wave
 * walks, every AI_FOLLOW.every s those since charged, built or mended (AI_FOLLOW.bat charge and more, AI_FOLLOW.least of
 * them at least, none of a Bunker's or its Command Base's guard) go after it to the same flag, if they can be there within
 * AI_FOLLOW.by s of its setting off (AI_FOLLOW.tile s a tile). The storm waits AI_FOLLOW.wait s at most for them
 * (aiStorm), and not once it has AI_FOLLOW.sure times what the base takes. P.stormOn.late: their ids.
 */
const AI_FOLLOW = { every: 10, bat: 60, least: 3, by: 270, tile: 1.5, wait: 40, sure: 1.25 };
function aiFollow(p, r) {
  const P = S.players[p], T = P.stormOn;
  if (S.time < (T.more || 0) || P.homeFirst > S.time) return;
  T.more = S.time + AI_FOLLOW.every;
  if (!aiWave(p, aiArmyOf(p), aiArmyOf(T.foe), T.foe)) return;
  const i = Math.floor(r.x), j = Math.floor(r.y), left = Math.max(AI_FOLLOW.by - (S.time - (P.lastMarch || 0)), r.col && r.eta ? r.eta - S.time : 0), near = (q) => dist(q.x, q.y, i, j) * AI_FOLLOW.tile <= left, go = [];
  for (const u of aiEvery(p, i, j)) if (u.task.rally !== r.id && u.hp >= u.maxHp * 0.8 && (u.bat ?? 100) >= AI_FOLLOW.bat && near(u)) go.push([u, null]);
  for (const b of rallySources(p, i, j, 'all', false)) {
    if (!near(b) || BDEFS[b.type].bunker || S.time - (b.lastHit || -99) < 30 || nearestEnemyBot(p, b.x + 0.5, b.y + 0.5, 10, true, false, true)) continue; // (a fort under attack keeps its own)
    let n = spareFrom(b, 'all', false);
    for (const id of b.garrison) {
      const u = getE(id);
      if (n > 0 && u && isArmy(u) && botArmed(u) && !u.grp && freeToGo(u, b) && (u.bat ?? 100) >= AI_FOLLOW.bat && u.hp >= u.maxHp * 0.8) { go.push([u, b]); n--; }
    }
  }
  if (go.length < AI_FOLLOW.least) return;
  let slot = rallyMembers(r.id).length;
  for (const [u, b] of go) {
    if (b) { suitUp(u); b.garrison.splice(b.garrison.indexOf(u.id), 1); u.inside = 0; u.path = null; } else readyForOrder(u);
    u.post = 0; u.task = { type: 'hold', rally: r.id, slot: slot++ };
    (T.late = T.late || []).push(u.id);
  }
  const us = go.map((q) => q[0]); marchTogether(us); paceOrder(p, us, i, j, ROUTE_WORK.tiles);
  if (r.col && r.eta) for (const u of us) { const w = Math.min(MARCH_COL.wait, r.eta - S.time - dist(u.x, u.y, r.x, r.y) * AI_FOLLOW.tile); if (w > PACE_MIN) u.task.wait = Math.max(u.task.wait || 0, S.time + w); } // (there with the rest)
}

/**
 * A storm of the enemy Command Base under way (P.stormOn: the march's flag `id`, the `base` and its owner `foe`, the
 * `n` sent, and `go` once it goes in). The band forms up under its flag, out of the guns' reach (aiStage); once three in
 * five of it stand within 5 tiles of the flag, the flag moves beside the base and the band goes in, at the gun that
 * covers the flag first (rally.first, see holdRally), then the next, then the base. It is called off when fewer than
 * two in five are left armed, or when the band hasn't formed up after five minutes plus any extra time for a long march on Immense or Planetary.
 * A Warlord's storm that has gone in isn't called off for its losses while some are still there and those left would still be let in (aiStormShort, Dec 25 2026):
 * what it killed on the way in counts as well as what it lost. On the Warlord bench 9 left of 26 went home from a base that took 3 by then,
 * its armor all but gone, and it fell 8 minutes later (Long haul 7).
 */
function aiStorm(p) {
  const P = S.players[p], T = P.stormOn, eb = getE(T.base), r = rallyById(T.id);
  const band = r ? rallyMembers(r.id).filter((u) => botArmed(u)) : [];
  if (!eb || eb.dead || eb.owner !== T.foe || !foes(T.foe, p) || !r || (band.length * 5 < T.n * 2 && !(eb.sg && eb.sgBy === p && band.length) && !(aiSharp(p) && T.go && band.some((u) => dist2(u.x, u.y, r.x, r.y) <= 225) && !aiStormShort(p, eb, band, true))) || (!T.go && S.time - (P.lastMarch || 0) > Math.max(aiMarchTime(getE(P.lander), r, 300), r.col && r.eta ? r.eta + MARCH_COL.stay - (P.lastMarch || 0) : 0))) {
    if (r) recallRally(r.id);
    if (P.march === T.id) P.march = 0;
    P.stormOn = null;
    return;
  }
  if (!T.go) {
    const there = band.filter((u) => dist2(u.x, u.y, r.x, r.y) <= 25), by = band.filter((u) => dist2(u.x, u.y, r.x, r.y) <= 225); // (`by`: those a few seconds behind too, for the last look)
    const hot = aiSharp(p) && aiStormFire(band.filter((u) => (!T.late || !T.late.includes(u.id) || there.includes(u)) && u.task.phase !== 'recharge'), r);
    if (hot) { if (aiStormShort(p, eb, hot)) { aiStormTurn(p, r, band); return; } } // (under fire on its way: it looks now, with those who are together)
    else if (aiSharp(p) && T.all) {
      aiFollow(p, r);
      const late = new Set(T.late || []), first = band.filter((u) => !late.has(u.id) || there.includes(u)).length; // (those still on their way after it are no part of it yet)
      if (there.length * 5 < first * 4) return; // (forming up)
      if (!T.up) T.up = S.time;
      if (first < band.length && S.time - T.up < AI_FOLLOW.wait && there.length < (aiTakeNeed(eb, aiLevel(p), 0) + (T.lane || 0)) * AI_FOLLOW.sure) return;
      if (aiStormShort(p, eb, by)) { aiStormTurn(p, r, band); return; }
    } else {
      if (there.length * 5 < band.length * 3) return; // (forming up)
      if (aiSharp(p) && aiStormShort(p, eb, by)) { aiStormTurn(p, r, band); return; } // (more guns there by now than it set off for)
    }
    const z = S.zone[tIdx(Math.floor(r.x), Math.floor(r.y))];
    if (T.si !== undefined && walkable(tIdx(T.si, T.sj)) && !S.bAt[tIdx(T.si, T.sj)] && S.zone[tIdx(T.si, T.sj)] === z) { r.x = T.si + 0.5; r.y = T.sj + 0.5; }
    else for (const [di, dj] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
      const i = eb.x + di, j = eb.y + dj;
      if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === z) { r.x = i + 0.5; r.y = j + 0.5; break; }
    }
    T.go = 1;
    if (aiSharp(p)) r.sweep = 1;
  }
  const g = getE(r.first);
  if (!g || g.dead || !foes(g.owner, p)) r.first = (aiSharp(p) ? aiSoftGun : aiFirstGun)(eb.owner, Math.floor(r.x), Math.floor(r.y));
  P.siegeAt = { x: eb.x, y: eb.y, until: S.time + 30 };
}

/**
 * The side of enemy building b a storm goes in from (Dec 23 2026): of AI_SIDE.dirs ways round it, a place to form up
 * clear of its guns, the spot beside it on that side, and the fire on the lane between: each gun that reaches any of
 * it, once (aiGuards' worth). Returns [{ i, j, si, sj, fire, blocked, cover }], the least fire first.
 */
const AI_SIDE = { dirs: 24, from: 10, to: 19, pad: 1, wall: 1.5, walk: 0.12, by: 45, turn: 0.4 };
function aiSides(p, b, sh) {
  const z = homeZone(p), out = [], G = aiGuards(b.owner, b.x, b.y, 24, null).filter((e) => aiDefReach(e.b)), home = getE(S.players[p].lander), free = (i, j) => inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === z;
  const over = (g, x, y, pad) => { const r = aiDefReach(g.b) + pad; return dist2(g.b.x + 0.5, g.b.y + 0.5, x, y) <= r * r; };
  // (The way there counts as well: the last AI_SIDE.by tiles of a straight line from home. A side round the back had the
  // least fire on it, and a storm of 29 lost 16 walking past the base's guns to get to it: Long haul 5, minute 25; so only
  // the sides within about 65 degrees of the way home, AI_SIDE.turn its cosine.)
  const way = (x, y) => { if (!home) return 0; const d = dist(x, y, home.x, home.y), hit = []; for (const g of G) { const gx = g.b.x + 0.5, gy = g.b.y + 0.5, ux = (home.x - x) / (d || 1), uy = (home.y - y) / (d || 1), t = Math.max(0, Math.min(Math.min(d, AI_SIDE.by), (gx - x) * ux + (gy - y) * uy)), r = aiDefReach(g.b) + 2; if (dist2(x + ux * t, y + uy * t, gx, gy) <= r * r) hit.push(g); } return aiFire(hit, sh); };
  for (let k = 0; k < AI_SIDE.dirs; k++) {
    const a = k * 2 * Math.PI / AI_SIDE.dirs, cx = dcos(a), cy = dsin(a);
    if (home && (cx * (home.x - b.x) + cy * (home.y - b.y)) < AI_SIDE.turn * dist(b.x, b.y, home.x, home.y)) continue; // (only the sides that face home)
    let st = null, bs = Infinity;
    for (let d = AI_SIDE.from; d <= AI_SIDE.to; d++) {
      const i = Math.round(b.x + cx * d), j = Math.round(b.y + cy * d);
      if (!free(i, j)) continue;
      let c = 0; for (const g of G) if (over(g, i + 0.5, j + 0.5, 3)) c++;
      const sc = c * 8 + (d - AI_SIDE.from) * 0.5 - (S.forest && woodCov(tIdx(i, j)) ? 1.6 : 0); // (The Giant Forest: under the trees)
      if (sc < bs) { bs = sc; st = { i, j, c }; }
    }
    if (!st) continue;
    let sp = null, sd = Infinity;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { if (!free(b.x + di, b.y + dj)) continue; const q = dist2(b.x + di, b.y + dj, st.i, st.j) + (Math.max(Math.abs(di), Math.abs(dj)) > 1 ? 4 : 0); if (q < sd) { sd = q; sp = { i: b.x + di, j: b.y + dj }; } }
    if (!sp) continue;
    const n = Math.ceil(dist(st.i, st.j, sp.i, sp.j)), hit = new Set(); let blocked = 0;
    for (let s = 0; s <= n; s++) { const x = st.i + 0.5 + (sp.i - st.i) * s / n, y = st.j + 0.5 + (sp.j - st.j) * s / n; if (s && s < n && !free(Math.floor(x), Math.floor(y))) blocked++; for (const g of G) if (!hit.has(g) && over(g, x, y, AI_SIDE.pad)) hit.add(g); }
    out.push({ i: st.i, j: st.j, si: sp.i, sj: sp.j, fire: aiFire([...hit], sh), blocked, cover: st.c, way: way(st.i + 0.5, st.j + 0.5), far: home ? dist(st.i, st.j, home.x, home.y) : 0, keep: [...hit].some((g) => BDEFS[g.b.type].keep) });
  }
  const price = (q) => q.fire + q.way + q.blocked * AI_SIDE.wall + q.cover * 3 + q.far * AI_SIDE.walk;
  return out.sort((a, c) => price(a) - price(c) || a.i - c.i || a.j - c.j);
}
/**
 * The gun covering tile (x, y) that a storm there breaks first: the one under the least fire of the others (then the
 * nearest), or 0. aiFirstGun takes the strongest, and a gun by a Keep counts for more, so a storm of 27 went from two
 * bare turrets to a Mortar Pit under a Keep, two Bunkers and a Disruptor (Long haul 5, minute 29: 20 lost for 1).
 */
function aiSoftGun(owner, x, y) {
  let best = 0, bs = Infinity;
  for (const e of aiGuards(owner, x, y, 2, null)) {
    const def = BDEFS[e.b.type];
    if ((def.mil && !def.bunker) || !aiDefReach(e.b)) continue;
    const sc = aiFire(aiGuards(owner, e.b.x, e.b.y, 1, e.b).filter((g) => aiDefReach(g.b)), 0) + dist(e.b.x, e.b.y, x, y) * 0.3;
    if (sc < bs || (sc === bs && e.b.id < best)) { bs = sc; best = e.b.id; }
  }
  return best;
}

/**
 * Where a storm of enemy building b forms up: a free tile within 16 tiles of it that p's warbots can walk to, that as
 * few enemy guns reach, with three tiles to spare, as can be (none, where there is such a tile: DANGER.guns), more
 * than 7 tiles from the enemy's forts if that can be had, about 9 tiles out, and on the side p comes from (a band
 * staged beyond the base walked past its guns to get there). Null if there is none.
 */
function aiStage(p, b) {
  dangerMap(p);
  const guns = DANGER.guns[p] || [], z = homeZone(p), forts = S.buildings.filter((e) => !e.dead && e.built && e.owner === b.owner && BDEFS[e.type].mil);
  const home = getE(S.players[p].lander), dh = home ? dist(b.x, b.y, home.x, home.y) : 0;
  let best = null, bs = Infinity;
  for (let j = Math.max(0, b.y - 16); j <= Math.min(S.H - 1, b.y + 16); j++) for (let i = Math.max(0, b.x - 16); i <= Math.min(S.W - 1, b.x + 16); i++) {
    const t = tIdx(i, j), d = dist(i, j, b.x, b.y);
    if (d > 16 || d < 4 || !walkable(t) || S.bAt[t] || S.zone[t] !== z) continue;
    // (Three tiles clear of each gun's reach: the band spreads round its flag and goes for what comes near, and one
    // formed up just outside a turret's reach was shot down piecemeal while it waited for the rest.)
    let cover = 0;
    for (const g of guns) if (dist2(g.b.x + 0.5, g.b.y + 0.5, i + 0.5, j + 0.5) <= (g.r + 3) * (g.r + 3)) cover++;
    const sc = cover * 8 + Math.abs(d - 9) * 0.5 + (forts.some((e) => dist2(e.x, e.y, i, j) <= 49) ? 3 : 0) + (home ? (dist(i, j, home.x, home.y) - dh) * 0.4 : 0) - (S.forest && woodCov(t) ? 1.6 : 0); // (on the side it comes from: not past the guns; The Giant Forest: under the trees)
    if (sc < bs) { bs = sc; best = { i, j }; }
  }
  return best;
}

/**
 * A Trade Terminal of p's at (i, j) out where the foe holds the way (aiSharp): nearer the enemy's Command Base than its
 * own, or the way from its Command Base crossing an enemy gun's reach (dangerMap, as aiRouteHot). None is placed there, and one that
 * stands there is taken down (aiClearGuns): the guns over it drew the army into them, and the convoys too.
 */
function aiTermExposed(p, i, j) { return aiTermPast(p, i, j) || aiTermHot(p, i, j); }
/** (Its two halves: nearer the foe's Command Base than its own; and the way there under the foe's guns, a search across the map.) */
function aiTermPast(p, i, j) {
  const L = getE(S.players[p].lander), q = rivalOf(p), F = q >= 0 ? getE(S.players[q].lander) : null;
  return !!L && !!F && dist2(i, j, F.x, F.y) < dist2(i, j, L.x, L.y);
}
function aiTermHot(p, i, j) {
  const L = getE(S.players[p].lander);
  if (!L) return false;
  const u = { owner: p, type: 'warbot', x: L.x + 0.5, y: L.y + 0.5, ammo: WARBOT_AMMO, fight: 0 };
  const path = squadRoute(u, tIdx(L.x, L.y), i, j), m = dangerMap(p);
  return !!path && path.some((t) => (m[t] & 1) === 1);
}

/**
 * Clear the worst enemy gun covering our buildings: a missile if a Silo can reach it, a Vulcan Bomber, and a band
 * of warbots big enough to win. Until the army can win, the Foundry makes warbots (P.gunNeed). P.gunTarget names
 * the gun for aiBomber.
 */
function aiClearGuns(p, lvl) {
  const P = S.players[p];
  if (aiSharp(p) && S.time - (P.termLook ?? -999) > 60) {
    P.termLook = S.time;
    for (const b of S.buildings) if (!b.dead && b.built && b.owner === p && BDEFS[b.type].terminal && aiTermExposed(p, b.x, b.y)) demolish(b);
  }
  // A construction site an enemy gun covers would never be built (no robot goes there) and holds up the
  // rest: call it off (its materials go back), and build somewhere else.
  for (const b of S.buildings) if (!b.dead && b.owner === p && !b.built && b.underFire && S.time - b.underFire > 10) demolish(b);
  const threats = aiGunThreats(p);
  // The gun a rally flag was sent against is gone: call the warbots home.
  if (P.gunRally && (!threats.length || threats[0].b.id !== P.gunTarget)) { if (rallyById(P.gunRally)) recallRally(P.gunRally); P.gunRally = 0; }
  if (!threats.length) { P.gunTarget = 0; P.gunNeed = 0; P.gunWant = 0; return; }
  const t = threats[0].b;
  const army = S.bots.filter((u) => !u.dead && u.owner === p && isArmy(u)).length;
  if (P.gunTarget !== t.id) { P.gunTarget = t.id; P.gunSince = S.time; P.gunArmyN = army; P.gunArmyT = S.time; }
  if (army > (P.gunArmyN ?? -1)) { P.gunArmyN = army; P.gunArmyT = S.time; }
  if (army < (P.gunArmyN ?? 0)) P.gunArmyN = army;
  // A missile, if a Silo is in range and none is on its way already.
  if (!S.missiles.some((m) => m.owner === p && m.target === t.id) && silosInRange(p, t).some(siloReady)) fireMissile(p, t);
  // Warbots: a squad that can win, from the garrisons in reach, a Bulwark at its head when there's one (it goes first,
  // and its shield takes the gun's fire: fewer are needed). Already on their way: wait for them. A new squad goes only
  // when it can win with half the ones still at it (those left of one being shot down are no great help), never a
  // few at a time to feed the gun. Too few to spare (each garrison keeps one at home): the Foundry makes up the
  // difference (P.gunWant sets the army it wants) and a Bulwark if it has none (P.shieldWant).
  const going = S.bots.filter((u) => !u.dead && u.owner === p && isArmy(u) && u.task && u.task.type === 'attack' && u.task.target === t.id).length;
  const help = Math.floor(going / 2), needOf = (sh) => aiBare(aiGunNeed(t, sh), aiGunNeed(t) - 1, sh);
  let sp = aiSpare(p, t, false), sq = aiSquad(sp, needOf, help), all = false;
  P.gunWant = Math.max(aiGunNeed(t) + 2, army + Math.max(0, sq.need - help - sp.n));
  P.gunNeed = Math.max(0, sq.need - going);
  // (aiSharp: never more than the bot limit leaves it room for, its civilians as they are. A gun that takes more than
  // that is softened instead, by Missiles, bombs and shells, and no squad is fed to it.)
  if (aiSharp(p)) {
    let civ = 0;
    for (const u of S.bots) if (!u.dead && u.owner === p && !isArmy(u)) civ++;
    const room = Math.max(army, botCap(p) - civ - AI_WORKER_ROOM);
    if (needOf(0) > room) { P.gunWant = 0; P.gunNeed = 0; P.soften = { x: t.x, y: t.y, until: S.time + 60 }; return; }
    P.gunWant = Math.min(P.gunWant, room);
  }
  if (going >= sq.need || S.time < (P.gunAttackAt || 0)) return;
  // Just short: the forts in reach send their last warbots too (never the Command Base's), the gun is that bad.
  if (!sq.count) { const s = aiSpare(p, t, true), q = aiSquad(s, needOf, help); if (q.count) { sp = s; sq = q; all = true; } }
  // Stuck: the gun has stood for over two and a half minutes and no new warbot has come for two (the gun may be what
  // stops the Foundry: a Chip Fab or Fuel Station under it). Then every warbot goes, the Command Base's last one too:
  // when that gives it a real chance (enough without the margin), or when the colony can make no more army anyway
  // (no Bot Foundry at work: it's that or nothing, as before).
  const stuck = S.time - (P.gunSince ?? S.time) > 150 && S.time - (P.gunArmyT ?? S.time) > 120;
  if (!sq.count && stuck) {
    const stalled = !S.buildings.some((b) => !b.dead && b.owner === p && b.type === 'foundry' && b.built && !aiShut(b));
    const s = aiSpare(p, t, 'every'), q = aiSquad(s, (sh) => needOf(sh) - 1, help);
    if (q.count) { sp = s; sq = q; all = 'every'; }
    else if (stalled && s.n && s.n + going >= needOf(s.shields)) { sp = s; sq = { count: s.n, need: s.n }; all = 'every'; }
  }
  if (!sq.count) P.shieldWant = S.time;
  else {
    const sent = sendAttack(p, t, sq.count, all, false, true);
    if (sent) { P.gunAttackAt = S.time + 20; P.lastAttack = S.time; P.siegeAt = { x: t.x, y: t.y, until: S.time + 90 }; }
    return;
  }
  // No garrison near enough to attack from: a rally flag beside the gun (they fight what they meet there
  // and attack what stands there), called home once the gun is gone. The same rule: a squad that can win.
  if (P.gunRally && rallyById(P.gunRally)) return;
  let spot = null;
  for (const [di, dj] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2]]) {
    const i = t.x + di, j = t.y + dj;
    if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === homeZone(p)) { spot = { i, j }; break; }
  }
  if (!spot) return;
  const fq = aiSquad(aiSpare(p, { x: spot.i, y: spot.j }, 'flag'), needOf, help);
  if (fq.count) {
    const { sent, rally } = sendToRally(p, spot.i, spot.j, fq.count, true, false, true);
    if (sent) { rally.first = t.id; P.gunRally = rally.id; P.gunAttackAt = S.time + 20; P.lastAttack = S.time; }
  }
}

/**
 * Answer a hostile rally flag on our land, or cover an ally who hasn't responded yet.
 * Send up to twice as many warbots and call them back when the raiders are gone. Only commit
 * if we can spare a third more than the raiders, and keep defenders home under a home alert.
 * Enemy warbots standing on our land under no flag (aiStrays) get the same answer.
 * (Sent to within a tile and a half of a march's, a storm's, the muster's or any other flag of its own, a counter joins that flag, sendToRally (`old`): over, a Warlord's leaves it be.
 * A storm of 41 at a base with 4 robots left went home with the counter to the strays it had just shot: Long haul 21, minute 33.)
 */
function aiCounterRaid(p) {
  const P = S.players[p];
  P.counters = (P.counters || []).filter((c) => {
    const ours = rallyById(c.mine);
    const over = c.stray ? !aiStrays(p).some((u) => dist2(u.x, u.y, c.stray.x + 0.5, c.stray.y + 0.5) <= 36) || S.time - c.at > 120
      : !rallyById(c.enemy) || !rallyMembers(c.enemy).length || S.time - c.at > 120;
    if (over && ours && !(aiSharp(p) && (c.mine === P.march || (P.stormOn && P.stormOn.id === c.mine) || (c.mine === P.homeRally ? P.muster || P.homeFirst > S.time : c.old)))) recallRally(c.mine);
    return !over && ours;
  });
  // Strays: a landing party whose flag came down, or a band that can't walk home across the water, stands about on
  // our land with no flag to answer. The nearest group to the Command Base gets a counter like a raid's. (Islands
  // seed 21: four rival warbots stood at a colony's Port from minute 20, its robots kept away from the Port and its
  // seven warbots never went, and the game ran to the cap.)
  const strays = P.counters.some((c) => c.stray) ? [] : aiStrays(p), L = getE(P.lander);
  if (strays.length && L) {
    let first = null, bd = Infinity;
    for (const u of strays) { const d = dist2(u.x, u.y, L.x, L.y); if (d < bd) { bd = d; first = u; } }
    const i = Math.floor(first.x), j = Math.floor(first.y);
    // (Counted by those that can still shoot: on Islands seed 21 three rival warbots sat out of Ammo in an Outpost they
    // had planted on a colony's island from minute 36, and the one warbot it could spare never went for all four.)
    const raiders = strays.filter((u) => dist2(u.x, u.y, first.x, first.y) <= 36 && botArmed(u)).length;
    if (rallyAvailable(p, i, j) >= Math.max(1, Math.ceil(raiders * 1.3))) {
      const was = S.nextId, { sent, rally } = sendToRally(p, i, j, Math.max(3, raiders * 2));
      if (sent) P.counters.push({ stray: { x: i, y: j }, mine: rally.id, at: S.time, ...(rally.id < was ? { old: 1 } : {}) });
    }
  }
  for (const r of S.rallies) {
    if (!foes(r.owner, p) || P.counters.some((c) => c.enemy === r.id)) continue;
    const i = Math.floor(r.x), j = Math.floor(r.y);
    if (!inMap(i, j)) continue;
    const owner = S.owner[tIdx(i, j)];
    if (owner !== p) {
      if (owner < 0 || !allies(owner, p) || P.homeCall > S.time) continue;
      const ally = S.players[owner];
      if (ally.out || ally.absent || ally.counters?.some((c) => c.enemy === r.id && rallyById(c.mine))) continue;
    }
    const raiders = rallyMembers(r.id).filter((u) => u.kh !== 1).length; // (it knows of none hidden in the kelp, or under the trees)
    // (Only with a third more warbots than the flag has, at least: fewer stay behind their walls. It used to send
    // whatever it had, one warbot as often as not.)
    if (!raiders || rallyAvailable(p, i, j) < Math.ceil(raiders * 1.3)) continue;
    const was = S.nextId, { sent, rally } = sendToRally(p, i, j, raiders * 2);
    if (sent) P.counters.push({ enemy: r.id, mine: rally.id, at: S.time, ...(rally.id < was ? { old: 1 } : {}) });
  }
}

/**
 * Enemy warbots out in the open on p's land, under no flag and on no attack (aiCounterRaid). Not the Murmur. Also
 * those on p's home island when theirs is another one, out in the open or in a garrison they planted there.
 */
function aiStrays(p) {
  const hz = homeZone(p);
  return S.bots.filter((u) => {
    if (u.dead || !isArmy(u) || !foes(u.owner, p) || isWild(u.owner) || u.kh === 1 || (u.task && (u.task.type === 'hold' || u.task.type === 'attack'))) return false;
    const t = tIdx(Math.floor(u.x), Math.floor(u.y));
    if (hz >= 0 && S.zone[t] === hz && homeZone(u.owner) !== hz) return true;
    return !u.inside && S.owner[t] === p;
  });
}

/**
 * What a Missile on enemy building e is worth to an Architect p (Normal and Hard): what its rival lives on first, by
 * AI_BOMB_VALUE (Silos and the Missile Factory, the Ammo Plant, the Bot Foundry, Fuel, the Chip Fab and Smelters),
 * then any other building with a worker or that charges robots, and a fort (an Outpost too) only when it has the
 * warbots in reach to follow the Missile in. (Most of its Missiles used to go into Outposts and turrets.)
 */
function aiMissileWorth(p, e, lvl) {
  const def = BDEFS[e.type];
  if (AI_BOMB_VALUE[e.type] && !captureOnly(e)) return AI_BOMB_VALUE[e.type];
  if (def.mil) return attackAvailable(p, e) >= lvl.threshold ? 3 : 0.5;
  return def.barrier ? 0 : def.staff || def.charger || def.pump ? 4 : def.war ? 3 : 2;
}

/**
 * Where an Architect p under siege fires a Missile from `silo` (see aiThink): at the enemy warbot, out in the open
 * within 12 tiles of its Command Base L and in the Silo's reach, with the most others within a blast's reach of it
 * (three or more, counting itself). {i, j} or null.
 */
function aiMissileKnot(p, L, silo) {
  const md = BDEFS.silo.missile, foesNear = S.bots.filter((u) => !u.dead && !u.inside && u.owner >= 0 && foes(u.owner, p) && isArmy(u) && u.kh !== 1 && dist2(u.x, u.y, L.x, L.y) <= 144);
  let best = null, bn = 2;
  for (const u of foesNear) {
    if (dist(silo.x, silo.y, u.x, u.y) > md.range) continue;
    let n = 0;
    for (const v of foesNear) if (dist2(u.x, u.y, v.x, v.y) <= md.splash * md.splash) n++;
    if (n > bn) { bn = n; best = { i: Math.floor(u.x), j: Math.floor(u.y) }; }
  }
  return best;
}

/**
 * The AI's missile programme (Versus). Once it has an economy and an army (past most of the grace
 * period, two Outposts, a few warbots and spare workers) it saves up for a Missile Factory, then a
 * Silo (a second one later). It gives up for a while if saving drags on too long. With both built,
 * it keeps the factory fed (P.feedMissiles pauses the Foundry) until its silos are nearly full.
 * Returns the building type it is saving for, or null.
 */
const AI_MISSILE_GAP = 4; // (an Architect's missile programme starts with its army no more than this behind its rival's)
const AI_MISSILE_FROM = 480; // (and from eight minutes in)
/**
 * An Architect's Missile Factory or Silo site still short of its Alloy or Chips, or null. Until it has them its Ammo Plant
 * rests (with 4 Ammo in hand) and its Bot Foundry too for up to AI_MISSILE_REST s (aiThink): the Alloy is kept for the
 * missile programme. (Taken as it came by the Ammo Plant and Arrival City,
 * the 4 Alloy of a site took 2 to 6 minutes to arrive, and its Silos stood at 22.6 minutes on average in the balance
 * audit of Nov 2026. Resting the Foundry for as long as a site waited left its army too thin: it won 4 games of 16, not 6.)
 */
const AI_MISSILE_REST = 45;
function aiMissileShort(p, me) {
  if (!aiStyle(p).missiles) return null;
  return me.find((b) => !b.built && (b.type === 'munitions' || b.type === 'silo') &&
    ['alloy', 'chip'].some((g) => (b.stock[g] || 0) + (b.inc[g] || 0) < (BDEFS[b.type].cost[g] || 0))) || null;
}
/**
 * Does an Architect's Arrival City wait for its missile programme? Its site isn't placed until a Silo stands (or from
 * AI_MISSILE_CITY on, or with no Silos to be had), and while a Missile Factory or Silo is going up the City's site loses
 * its high priority. (Opened at 12 minutes, the City's 30 Alloy went first and its Silos waited behind it for minutes.)
 */
const AI_MISSILE_CITY = 1080;
function aiMissileFirst(p, me, placing) {
  if (!aiStyle(p).missiles || S.difficulty === 'easy' || aiBan(p, 'silo') || S.time >= AI_ALL_IN) return false;
  if (me.some((b) => !b.built && (b.type === 'munitions' || b.type === 'silo'))) return true;
  return placing && S.time < AI_MISSILE_CITY && !me.some((b) => b.built && b.type === 'silo');
}
const AI_SIEGE = { from: 1200, lead: 2, plus: 8, hold: 60, keep: 1.3, wave: 1.5, most: 1500, rest: 300, r: 12, aims: 3, silos: 2, ahead: 2, call: 20, tankers: 3, trucks: 3, swap: 30 };
/** Is building e one of the guns a siege of Command Base L knocks out? */
function aiSiegeGun(e, L) { return e.owner === L.owner && e.built && !e.dead && (e.type === 'turret' || e.type === 'mortar' || e.type === 'bunker' || e.type === 'minigun' || e.type === 'disruptor') && dist2(e.x, e.y, L.x, L.y) <= AI_SIEGE.r * AI_SIEGE.r; }
/** Which of them a Missile goes for: one it destroys before one it only damages (a Bunker: repaired before the next lands), then the nearest to the base. */
function aiSiegeWorth(e, L) { return (e.armor <= BDEFS.silo.missile.damage ? 200 : 100) - dist(e.x, e.y, L.x, L.y); }
/** How many robots of kind k a siege keeps at least (its Missiles' Fuel, its Silos' goods). */
function aiSiegeWants(p, k) { return !S.players[p].siege || botBanned(p, k) ? 0 : k === 'tanker' ? AI_SIEGE.tankers : k === 'truck' ? AI_SIEGE.trucks : 0; }
/** How many of them a Silo at (x, y) reaches. */
function aiSiegeAims(L, x, y) { let n = 0; for (const e of S.buildings) if (aiSiegeGun(e, L) && dist(x, y, e.x, e.y) <= BDEFS.silo.missile.range && !caveAt(e.x + 0.5, e.y + 0.5)) n++; return n; }
/**
 * A siege (Warlord and up, from AI_SIEGE.from, not in an Uplinks game). A base late in a game takes more warbots than the
 * robot limit leaves a colony (45 to 57 against an army of 40), so a rival far ahead never stormed it. With `lead` times
 * its foe's army and `plus` more for `hold` s, it knocks out the guns over the foe's Command Base with Missiles, the nearest
 * first: a Missile Factory, then up to `silos` Silos where `aims` of those guns are in reach (aiMissilePlan, aiFindSpot).
 * Once a Silo stands (`on`) every garrison may join the storm (aiWave), and aiMarch sends it when it is enough. It keeps
 * to that foe until it is out, its lead is gone (`keep`) or `most` s have passed; then `rest` s before the next.
 */
function aiSiege(p, me) {
  const P = S.players[p], Q = AI_SIEGE, stop = (rest) => { P.siege = null; P.siegeT = 0; if (rest) P.siegeNo = S.time + Q.rest; return false; };
  if (!P.siege && S.time < Q.from) return false;
  if (S.mode !== 'versus' || S.mission || S.scen || !aiSharp(p) || S.victory === 'uplinks' || aiBan(p, 'silo')) return P.siege ? stop(false) : false;
  const q = P.siege ? P.siege.q : rivalOf(p), F = S.players[q], L = F && !F.out && getE(F.lander);
  if (!L || L.dead || L.owner !== q || !foes(q, p) || caveAt(L.x + 0.5, L.y + 0.5) || (S.ug && ugHides(p, tIdx(L.x, L.y)))) return stop(false);
  const army = aiArmyOf(p), them = aiArmyOf(q);
  if (P.siege) {
    if (army < them * Q.keep + 4 || S.time - P.siege.t > Q.most) return stop(true); // (a raid on its own base doesn't end it: aiMarch waits for that)
    // (With one Tanker the Missile Factory waited minutes for Fuel, and a far Silo's goods wait for a Freight Truck: it has
    // more of both made. At the robot limit a Hauler with nothing to carry makes room for the next.)
    const have = { tanker: 0, truck: 0 };
    let n = 0, h = null;
    for (const u of S.bots) { if (u.dead || u.owner !== p) continue; n++; if (have[u.type] !== undefined) have[u.type]++; else if (u.type === 'hauler' && !u.carry && (!u.task || u.task.type === 'home') && !recycling(u) && recyclable(u) && !(h && h.id < u.id)) h = u; }
    if ((have.tanker < Q.tankers || have.truck < Q.trucks) && n >= botCap(p) && h && S.time - (P.siegeSwap ?? -999) >= Q.swap) { const fo = recycleFoundry(h); if (fo) { P.siegeSwap = S.time; startRecycle(h, fo); } }
    if (!P.siege.on && me.some((b) => b.type === 'silo' && b.built && aiSiegeAims(L, b.x, b.y))) P.siege.on = 1; // (and it stays on: with the guns gone, the storm)
    return true;
  }
  if (S.time < (P.siegeNo || 0) || army < them * Q.lead + Q.plus || S.zone[tIdx(L.x, L.y)] !== homeZone(p)) { P.siegeT = 0; return false; }
  if (!P.siegeT) { P.siegeT = S.time; return false; }
  if (S.time - P.siegeT < Q.hold) return false;
  P.siege = { q, t: S.time, on: 0 };
  return true;
}
/** A siege's Missile Factory and Silos: what it saves for next, or null (aiMissilePlan). */
function aiSiegePlan(p, me) {
  const P = S.players[p], Q = AI_SIEGE, L = getE(S.players[P.siege.q].lander), r = BDEFS.silo.ammoCap;
  const site = me.find((b) => !b.built && (b.type === 'munitions' || b.type === 'silo')), silos = me.filter((b) => b.type === 'silo' && b.built && aiSiegeAims(L, b.x, b.y));
  const room = silos.some((b) => (b.stock.warhead || 0) + (b.inc.warhead || 0) < r), lying = me.reduce((n, b) => n + (b.type === 'munitions' && b.built ? b.stock.warhead || 0 : 0), 0);
  for (const b of me) if (b.type === 'munitions' && b.built) { const rest = !room && lying >= Q.ahead; if (!!b.paused !== rest) setPaused(b, rest); }
  if (site) {
    site.prio = 'high';
    if (!site.builder && siteReady(site) && S.time - (P.siegeCall ?? -999) >= Q.call) { P.siegeCall = S.time; callBuilder(p, site); } // (its goods in and nobody building: it calls a builder, as a player can)
    return site.type;
  }
  if (!me.some((b) => b.type === 'munitions')) return 'munitions';
  if (!silos.length || (silos.length < Q.silos && silos.every((b) => (b.stock.warhead || 0) >= 1 || b.reload > 0))) return S.time < (P.siegeSpot || 0) ? null : 'silo';
  P.feedMissiles = silos.reduce((n, b) => n + (b.stock.warhead || 0) + (b.inc.warhead || 0), lying) < silos.length * r;
  return null;
}
function aiMissilePlan(p, me, counts, kinds, workers, staffed) {
  const P = S.players[p], lvl = aiLevel(p), st = aiStyle(p);
  P.feedMissiles = false;
  if (S.mode === 'colony') return null;
  if (P.siege) { P.saveStart = 0; return aiSiegePlan(p, me); }
  const site = me.find((b) => !b.built && (b.type === 'munitions' || b.type === 'silo'));
  // A Silo site waiting for Alloy: the Missile Factory stops eating it until the Silo stands. It rests too while
  // no Silo that's built has room for another Missile: with nowhere to load them it only turned Alloy, Chips
  // and Fuel into Missiles lying in storage.
  const room = me.some((b) => b.type === 'silo' && b.built && (b.stock.warhead || 0) + (b.inc.warhead || 0) < BDEFS.silo.ammoCap);
  // (An Architect's doesn't rest for a Silo site, its next one goes down early, but while its army is more than two behind
  // its rival's, until it is level again: the Chips go to warbots first. From AI_ALL_IN, when long wars are fought out,
  // its factory rests and it saves for no more Silos: short of Chips, its factory kept its army just above its rival's
  // and some wars ran to the end undecided.)
  const army = st.missiles ? aiArmyOf(p) : 0, foeArmy = st.missiles ? aiArmyOf(rivalOf(p)) : 0, late = st.missiles && S.time >= AI_ALL_IN;
  for (const b of me) {
    if (b.type !== 'munitions' || !b.built) continue;
    const rest = st.missiles ? late || !room || army < foeArmy - (b.paused ? 0 : 2) : !!(site && site.type === 'silo') || !room;
    if (!!b.paused !== rest) setPaused(b, rest);
  }
  if (late) { P.saveStart = 0; return null; }
  if (site) { site.prio = 'high'; return site.type; } // keep the Foundry resting (and goods coming here first) until the site has its materials
  // A Tycoon goes for missiles sooner, with fewer warbots at home, once its Bot Foundry runs. The
  // others start no sooner than a Balanced rival would (a Rusher spends on warbots instead).
  const base = DIFFICULTY[S.difficulty];
  // An Architect's starts from ten minutes, once its army is within AI_MISSILE_GAP of its rival's (four at least), with two
  // workers to spare (four was more than its extra Smelter and Chip Fab left it). (From five minutes with an army level
  // with its rival's, it spent the Alloy on Silos early and was stormed. Waiting for an army two up on its rival's, under
  // pressure it put its Silos up at 24 minutes on average, after most games were over, and fired 6 Missiles in 40
  // games: the balance audit of Nov 2026. Its description promises them 8 to 16 minutes in.)
  // (And only with its economy running: a Mine and a Harvester at work. Saving from nine minutes or so, just as its
  // first Mine and Harvesters worked out, its new ones waited behind the Missile Factory's site for minutes, Ore and
  // Fiber stood still and its army melted away: the economy audit of Nov 26 2026, Standard 11.)
  const running = !st.missiles || (me.some((b) => b.type === 'mine' && aiGathers(b, AI_ORE_FIELD)) && me.some((b) => b.type === 'harvester' && aiGathers(b, 3)));
  const ready = (st.missiles
    ? S.time >= Math.max(base.grace * 0.8, AI_MISSILE_FROM) && running && me.some((b) => b.type === 'foundry' && b.built) && army >= Math.max(4, foeArmy - AI_MISSILE_GAP)
    : S.time >= base.grace * 0.7 * Math.max(1, st.grace || 1) && (kinds.warbot || 0) >= Math.max(base.threshold, lvl.threshold)) &&
    (counts.outpost || 0) >= 2 && workers >= staffed + (st.missiles ? (counts.munitions ? 0 : 2) : 4); // (an Architect's Silos, once its Missile Factory stands, wait for no spare workers)
  if (!ready || S.time < (P.saveCooldown || 0)) { P.saveStart = 0; return null; }
  if (aiBan(p, 'silo')) { P.saveStart = 0; return null; } // (the Hollow: no missiles)
  let want = null;
  if (!counts.munitions) want = 'munitions';
  // (An Architect's next Silo, up to three, once the ones it has hold a Missile each.)
  else if (!counts.silo || (counts.silo < (st.missiles ? 3 : 2) && S.time > lvl.grace * (st.missiles ? 1.2 : 2.5) &&
    (!st.missiles || me.every((b) => b.type !== 'silo' || (b.stock.warhead || 0) >= 1)))) want = 'silo';
  if (want) {
    P.saveStart = P.saveStart || S.time;
    if (S.time - P.saveStart > (st.missiles ? 300 : 180)) { P.saveCooldown = S.time + (st.missiles ? 120 : 240); P.saveStart = 0; return null; }
    return want;
  }
  P.saveStart = 0;
  // Both built: feed the factory until the silos hold nearly two missiles each.
  let stored = 0, silos = 0;
  for (const b of me) {
    if (!b.built) continue;
    if (b.type === 'silo') { silos++; stored += (b.stock.warhead || 0) + (b.inc.warhead || 0); }
    if (b.type === 'munitions') stored += b.stock.warhead || 0;
  }
  P.feedMissiles = silos > 0 && stored < silos * 2;
  return null;
}

/**
 * The rival's road crew limit (roadCrew), chosen as a player could on the Roads tool: No limit. It builds no Roadworks,
 * so its Workers lay all its roads, and every road it plans is to a site or building waiting on it: a site goes up
 * only once its road brings the goods. Only free Workers lay road, and a site still takes a Worker off the road first
 * (roadToSites), which keeps its builders. (Measured: held to 3, or to 5 while it had Workers to spare, a long road's
 * plan stood two to five times as long on Long haul, and both Hollow games of the batch ran to 75 minutes; with no
 * limit they ended. See README, Road crew.)
 */
function aiRoadCrew(p) { S.players[p].roadCrew = 0; }

/**
 * The rival's traffic fixes (Dec 10 2026, the traffic job; the owner saw a Warlord's base jammed at unlit T-junctions):
 * what the player's road panel offers, at the player's price. Every AI_TRAFFIC.every s at most one fix, on its own road
 * where it saves most (roadTrafficHTML's own sums from S.tdel: a light saves the junction crawl, tdelRate part 1; an
 * overpass, on a four-way crossing, the crawl and the waits, parts 1 and 2):
 * - only out of Alloy that piles up (AI_TRAFFIC.pile in store, its Bot Foundry not waiting for Alloy), so a fix never
 *   takes Alloy a robot was waiting for;
 * - a light where it saves AI_TRAFFIC.min s a minute or more, the worst first; an overpass where the player's traffic
 *   advisor would name the spot (tdelSpot at TDELAY.advise s a minute or more) and Cement is there too.
 * (Four lights a minute on every bad junction, Dec 9, and lights whenever the colony had the Alloy, Dec 10, both lost
 * games to the turtler on the Warlord bench: IDEAS.md. Medium and up.)
 */
const AI_TRAFFIC = { every: 30, from: 480, min: 4, pile: 20, overKeep: 8 };
function aiTraffic(p, me) {
  const P = S.players[p];
  if (!diffAtLeast('medium') || !S.tdel || S.time < AI_TRAFFIC.from || S.time - (P.trafT ?? -999) < AI_TRAFFIC.every) return;
  P.trafT = S.time;
  const have = playerGoods(p), alloy = have.alloy || 0;
  if (alloy < AI_TRAFFIC.pile || me.some((b) => b.built && b.type === 'foundry' && /^Waiting for Alloy/.test(b.status || ''))) return;
  const junc = roadNet().junc;
  let best = -1, bestSave = 0, bestOver = false;
  for (let t = 0; t < junc.length; t++) {
    if (!junc[t] || S.over[t] || !S.tdel[t * 4] || junPlanAt(t) || wayOwner(t) !== p) continue;
    const crawl = tdelRate(t, 1), over = junc[t] === 4 && !crossTile(t) ? crawl + tdelRate(t, 2) : 0;
    const lit = !!S.lights[t];
    if (lit && !over) continue;
    // An overpass where the advisor would speak and the colony has the Cement too; else a light.
    const canOver = over > crawl && tdelSpot(t) >= TDELAY.advise && (have.cement || 0) >= OVERPASS_COST.cement + 2 && alloy >= OVERPASS_COST.alloy + AI_TRAFFIC.overKeep;
    const save = canOver ? over : lit ? 0 : crawl;
    if (save < AI_TRAFFIC.min) continue;
    if (save > bestSave) { best = t; bestSave = save; bestOver = canOver; }
  }
  if (best < 0) return;
  const i = best % S.W, j = (best / S.W) | 0;
  if (bestOver) placeOverpass(p, i, j); else placeLight(p, i, j);
}

/**
 * Sites the colony's robots won't go near (shunned: an enemy gun covers it, or enemy warbots stand by it): a gatherer's
 * (a Mine, a Crystal Tap, a Harvester, a Quarry), a Depot's or an Outpost's site earns its place only by what comes in.
 * Each is watched (P.hotSite, by id: when something last came in, `t`, and how often it was seen unsafe since): one
 * unsafe now, unsafe most of the time since anything last came (goods delivered, work done, or goods on the way), for
 * AI_HOT_SITE.stall s and at least AI_HOT_SITE.age s old, is given up (its goods come back), and the spot is passed
 * over for AI_HOT_SITE.avoid s (P.avoid), so the next one goes up somewhere safe. A site with goods on the way, or under
 * a threat that passes, keeps its place; the haulers' own care (dispatch skips a shunned building) is unchanged.
 * (Standard seed 11, Warlord, its rival holding at minute 12: its replacement Mine stood unsafe by its road for an hour
 * with nothing delivered, counted as the answer to its Ore running out, with its Tap's, a Depot's and an Outpost's
 * holding the other sites, and its army never came back: the Warlord recovery audit of Nov 27 2026.)
 * Returns how many it gave up.
 */
const AI_HOT_SITE = { stall: 120, age: 180, avoid: 240, brief: 30, idle: 300 };
const AI_HOT_TYPES = new Set(['mine', 'tap', 'harvester', 'quarry', 'depot', 'outpost']);
function aiHotSites(p, me) {
  const P = S.players[p], old = P.hotSite || {}, seen = {};
  let gone = 0, have = null;
  for (const b of me) {
    if (b.built || b.dead || !AI_HOT_TYPES.has(b.type)) continue;
    const prog = (b.progress || 0) + sumValues(b.stock), hot = shunned(b);
    let h = old[b.id];
    const s = h && prog === h.prog ? h.s ?? h.t : S.time; // (when anything last arrived or work was last done, goods on the way or not)
    if (!h || prog !== h.prog || sumValues(b.inc) > 0) h = { t: S.time, prog, n: 0, hot: 0 };
    h.s = s;
    h.n++; if (hot) h.hot++;
    seen[b.id] = h;
    // Nothing has arrived for AI_HOT_SITE.idle s though the goods it lacks lie in store: its goods set out and never get
    // there (a Hauler turning back from a road the enemy covers, again and again), so it is given up too. (The owner's
    // Long haul game: three Outposts down a long road by the player's land sat for ten minutes, two Fiber "on the way".)
    let idle = false;
    if (S.time - s >= AI_HOT_SITE.idle && S.time - b.born >= AI_HOT_SITE.idle && diffAtLeast('medium') && !(S.terr && ttyByFerry(b))) {
      have = have || playerGoods(p);
      const cost = siteCost(b);
      idle = Object.keys(cost).every((g) => (b.stock[g] || 0) >= cost[g] || (have[g] || 0) >= cost[g] - (b.stock[g] || 0));
    }
    if (idle || (hot && h.hot * 2 >= h.n && S.time - h.t >= AI_HOT_SITE.stall && S.time - b.born >= AI_HOT_SITE.age)) {
      P.avoid = (P.avoid || []).concat([{ x: b.x, y: b.y, until: S.time + AI_HOT_SITE.avoid }]);
      demolish(b);
      delete seen[b.id];
      gone++;
    }
  }
  P.hotSite = seen;
  return gone;
}
/** Has site b stood unsafe with nothing coming in for AI_HOT_SITE.brief s (see aiHotSites)? Then it's no answer to a shortage. */
function aiHotStalled(P, b) {
  const h = P.hotSite && P.hotSite[b.id];
  return !!h && h.hot * 2 >= h.n && S.time - h.t >= AI_HOT_SITE.brief && shunned(b);
}

/**
 * The roads a rival mends though its robots were lately shot down there (Dec 23 2026; aiSharp). A spot where Workers died
 * is kept off for up to DANGER_MAX (noteDanger), also long after the enemy left: in the owner's game of Dec 22 one tile
 * of road torn up nine tiles from a Warlord's Command Base, planned and paid for, cut off a Mine, three Harvesters, a
 * Tap and a Farm, and its Smelters and Bot Foundry stood still with 7 to 11 Workers idle. So every AI_MEND_ROAD.every s,
 * while such spots are in force, it looks which of its finished buildings no laid road off the enemy's guns joins to its
 * Command Base, and the planned tiles on the shortest way to join each (own land only) may be paved once nobody has died
 * there for ROAD_MEND.quiet s (ROAD_MEND.again after a death at such a mend) and no enemy is about: P.fixR, roadMendOk in
 * sim.js.
 */
const AI_MEND_ROAD = { every: 5 };
function aiMendRoads(p, me) {
  const P = S.players[p];
  if (!aiSharp(p)) { if (P.fixR) { P.fixR = null; P.fixL = null; } return; } // (the level lowered in the pause menu)
  if (S.time < (P.fixT || 0)) return;
  P.fixT = S.time + AI_MEND_ROAD.every;
  P.fixR = null;
  if (!P.danger || !P.danger.some((d) => d.until > S.time)) return;
  const W = S.W, N = W * S.H, m = dangerMap(p), home = new Uint8Array(N), road1 = (t) => roadLikeFor(t, p), nb = (t) => { const i = t % W; return [i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W]; };
  let q = [];
  // (Its own Outposts, Keeps and Gates carry a road through them: roadLikeFor.)
  const near = (b) => { const t = tIdx(b.x, b.y), o = nb(t).filter((v) => v >= 0 && v < N && canStep(t, v)); if (road1(t)) o.push(t); return o; };
  for (const b of me) if (b.type === 'lander' && b.built) for (const v of near(b)) if (road1(v) && !(m[v] & 1) && !home[v]) { home[v] = 1; q.push(v); }
  const pass = (t) => { const b = S.bAt[t] && getE(S.bAt[t]); return !b || b.owner === p; };
  for (let k = 0; k < q.length; k++) for (const v of nb(q[k])) if (v >= 0 && v < N && !home[v] && road1(v) && !(m[v] & 1) && pass(v) && canStep(q[k], v)) { home[v] = 1; q.push(v); }
  const planned = new Set(planList(p).filter((t) => S.owner[t] === p && !(m[t] & 5)));
  if (!planned.size) return;
  const out = [];
  for (const b of me) {
    if (!b.built || b.type === 'lander' || !needsRoad(b) || (m[tIdx(b.x, b.y)] & 1)) continue;
    const from = near(b);
    if (from.some((v) => home[v])) continue;
    // (fewest tiles to pave: road first, then a tile of plan)
    const prev = new Map(); let now = [], end = -1;
    for (const v of from) if ((road1(v) && !(m[v] & 1)) || planned.has(v)) { prev.set(v, -1); now.push(v); }
    now.sort((x, y) => (road1(x) ? 0 : 1) - (road1(y) ? 0 : 1) || x - y);
    while (now.length && end < 0) {
      const next = [];
      for (let k = 0; k < now.length && end < 0; k++) for (const v of nb(now[k])) {
        if (v < 0 || v >= N || prev.has(v) || !pass(v)) continue;
        const road = road1(v) && !(m[v] & 1);
        if (!road && !planned.has(v)) continue;
        if (!(road ? canStep(now[k], v) : stepPlan(now[k], v))) continue;
        prev.set(v, now[k]);
        if (home[v]) { end = v; break; }
        if (road) now.push(v); else next.push(v);
      }
      if (end < 0) for (const v of now) if (!road1(v)) for (const w of nb(v)) if (w >= 0 && w < N && home[w] && canStep(v, w)) { end = v; break; }
      now = next;
    }
    for (let t = end; t >= 0; t = prev.get(t)) if (!road1(t) && planned.has(t) && !out.includes(t)) out.push(t);
  }
  if (!out.length) return;
  P.fixR = out.sort((x, y) => x - y);
  const open = P.fixR.filter((t) => dangerAt(p, t % W, (t / W) | 0) && roadMendOk(P, t)); // (fixL: those open to mend now, so a second death in one raid is none at the mend)
  if (open.length) P.fixL = { t: open, at: S.time };
}

/**
 * Lay roads from storage to buildings that have none, seized megastructures and then sites first,
 * as far as the Cement allows. A site that no road can reach is given up after a while.
 */
function aiRoads(p, me) {
  const P = S.players[p];
  aiRoadCrew(p);
  aiTraffic(p, me);
  aiFarSweep(p, me);
  let budget = roadTilesAffordable(p), done = 0;
  if (P.rampNo) for (const id in P.rampNo) if (P.rampNo[id] <= S.time) delete P.rampNo[id];
  // (A working building cut off from storage comes before new sites: raids that take up the roads of its core left a
  // rival's Kiln, Quarries, Smelters and Taps cut off while its few tiles of Cement went to far sites first, and with no
  // Stone reaching the Kiln no more Cement came; its economy stood still with goods piled up. The owner's Long haul
  // save, the player's side played on by a rival: Nov 29 2026. Medium and up: an Easy rival keeps the old order.)
  const working = (b) => diffAtLeast('medium') && b.built && (BDEFS[b.type].out || BDEFS[b.type].inp || BDEFS[b.type].bots || BDEFS[b.type].charger);
  const roadRank = (b) => b.mNeed ? 0 : working(b) ? 1 : b.built ? 3 : 2;
  // (Long Haul: Seas: out on an island a building's road goes to the island Port there, which a ferry line joins to home.)
  const isle = seasOn() ? aiSeaPorts(p) : null, seaOf = (b) => (isle && isle.length && seaIsleTile(tIdx(b.x, b.y)) ? aiSeaPortFor(b, isle) : null);
  const todo = me.filter((b) => { if (!needsRoad(b) && !(b.built && !b.moving && b.type === 'nukesilo' && aiSharp(p))) return false; /* (a Silo moved up: its next missile's parts come by road) */ const sp = seaOf(b); return sp ? sp !== b && !aiSeaLinked(b, sp) : !onHomeNet(b); })
    .sort((a, b) => roadRank(a) - roadRank(b) || a.born - b.born);
  // (What these searches work out of the map, kept from one site to the next until something is built or taken down:
  // several sites cut off at once each had the whole road network searched afresh, Dec 22 2026.)
  let M = {};
  for (const b of todo) {
    if (done >= 3) break;
    if (!M.ask) M.ask = roadAsk();
    // Ramps cut for this one's road still going up: wait for them (aiRampCut), the road then takes the short way.
    const rw = P.rampWait && P.rampWait[b.id];
    if (rw) {
      if (rw.until > S.time && rw.ids.some((id) => { const r = getE(id); return r && !r.dead && !r.built; })) continue;
      delete P.rampWait[b.id];
    }
    const sp = seaOf(b), route = sp ? aiSeaRoute(p, b, sp) : roadRouteTo(p, b, false, undefined, M.ask);
    if (BDEFS[b.type].ramp) {
      // A Ramp cut for another site waits for the Ramp before it on the way (its road follows once that stands).
      if (!route && P.rampWait && Object.keys(P.rampWait).some((k) => P.rampWait[k].until > S.time && P.rampWait[k].ids.includes(b.id))) continue;
    } else if ((!route || route.length >= AI_RAMP_MIN) && !(P.rampNo && P.rampNo[b.id] > S.time) && !(S.uc && ucRow(b.y))) { // (the floor of the great cavern has no slopes for a Ramp to cut)
      // (a building no Ramp helps is looked at again AI_RAMP_RETRY s on, not every think: each look is a search from
      // its whole road network, Dec 8 2026)
      if (aiRampCut(p, b, route, M)) { M = {}; continue; }
      (P.rampNo = P.rampNo || {})[b.id] = S.time + AI_RAMP_RETRY;
    }
    if (!route) {
      if (!b.built && !aiNukeSite(p, b) && S.time - b.born > 60) {
        P.avoid = (P.avoid || []).concat([{ x: b.x, y: b.y, until: S.time + 240 }]);
        demolish(b); M = {};
      }
      continue;
    }
    // Its road on paper runs over ground its Workers won't pave (aiRoadDetour): round it, or the site given up.
    const detour = aiRoadDetour(p, b, route, budget);
    if (detour) { M = {}; if (detour > 0) { budget -= detour; done++; } continue; }
    // A road on paper can still leave a site with no deliveries. Give up an idle site after four minutes
    // even when its road is entirely planned: workers may never be able to lay those tiles.
    if (!route.length && !b.built && !aiNukeSite(p, b) && b.unlinked && !b.progress && !sumValues(b.inc) && S.time - b.born > 240) {
      P.avoid = (P.avoid || []).concat([{ x: b.x, y: b.y, until: S.time + 240 }]);
      demolish(b); M = {};
      continue;
    }
    if (route.cost > budget || !canAffordRoad(p, route.goods)) {
      P.roadShort = S.time;
      // A site that has waited long for a road we can't pay for is given up (its goods come back).
      if (!b.built && !aiNukeSite(p, b) && S.time - b.born > 150) { demolish(b); M = {}; }
      continue;
    }
    for (const t of route) buildRoad(p, t % S.W, (t / S.W) | 0);
    M = {};
    budget -= route.cost;
    done++;
  }
  if (done < 3) aiJoinBases(p);
}

/**
 * What rival p's Workers can no longer walk to on a charge (aiOverreach: past AI_WALK.giveUp tiles, or cut off by a
 * foe's land or guns, as when the player's land grows round it): a gatherer's, store's, Outpost's, Terminal's or Fuel
 * Station's site with no work done on it is given up and its spot avoided, and road planned past AI_WALK.plan tiles is called off (its Cement comes
 * back), so no Worker sets out for it.
 */
const AI_FAR_TYPES = new Set(['mine', 'tap', 'harvester', 'quarry', 'depot', 'outpost', 'terminal', 'farm', 'pump', 'charger']);
function aiFarSweep(p, me) {
  const P = S.players[p];
  if (!diffAtLeast('medium')) return; // (an Easy rival keeps to the plain rules)
  // (every AI_WALK.sweep s, not every think: it works out the walk to every tile of the map, Dec 8 2026)
  if (S.time - (P.farSweepT ?? -999) < AI_WALK.sweep) return;
  P.farSweepT = S.time;
  for (const b of me) {
    if (b.built || b.dead || !AI_FAR_TYPES.has(b.type) || b.progress > 0) continue;
    if (!aiOverreach(p, b.x, b.y, AI_WALK.giveUp) || (S.terr && ttyByFerry(b))) continue; // (one by a mast across the water: a Ferry brings its Workers, and ttySettle gives it up)
    P.avoid = (P.avoid || []).concat([{ x: b.x, y: b.y, until: S.time + AI_HOT_SITE.avoid }]);
    demolish(b);
  }
  if (spaceMap()) return;
  const walk = aiWalkMap(p), zone = homeZone(p);
  // (Not a tile only an enemy gun keeps it from: aiRoadDetour plans round those.)
  for (let t = 0; t < S.W * S.H; t++) if (S.plan[t] && S.zone[t] === zone && walk[t] > AI_WALK.plan && planBy(t, p) && !gunCovers(p, t)) cancelPlan(t, p);
}

/**
 * Does rival p in triage (down to a handful of workers) want another Hauler before its next worker? With none, yes;
 * then while it has fewer than one for every AI_TRIAGE_HAUL.per buildings that make goods (AI_TRIAGE_HAUL.min to .max,
 * and never past `want`, what the colony calls for outside triage); and, up to `want`, while AI_TRIAGE_HAUL.full or more
 * of them stand full of what they make with no Hauler free to take it (losses to replace). Triage used to make one
 * only when there was none: a Warlord with one Hauler left kept full Mines waiting for minutes (Standard seed 11,
 * Warlord hold: the rival-persistence review of Nov 27 2026).
 */
const AI_TRIAGE_HAUL = { per: 4, min: 2, max: 4, full: 2 };
/**
 * More Haulers while gatherers stand full (Commander and Warlord): with AI_HAUL_FULL.full or more of its Mines, Crystal Taps,
 * Harvesters and Quarries holding all they can ("Storage full, waiting for pickup") and no Hauler free, it wants one
 * more for each (AI_HAUL_FULL.most at most) on top of the usual, for AI_HAUL_FULL.keep s after (P.haulMore), so it
 * doesn't scrap them the moment they catch up. On Huge and Immense maps the runs to far gatherers are long: the usual
 * Haulers (about one for every three buildings) were all out, and Mines and Taps 20 to 70 tiles out sat full for
 * minutes, their Workers sent off to help elsewhere (Long haul 11 and 25, Commander, Dec 3 2026: none of it the Murmur).
 */
const AI_HAUL_FULL = { full: 2, most: 6, keep: 180 };
function aiHaulMore(p, me) {
  const P = S.players[p];
  if (!diffAtLeast('hard') || S.mode === 'colony') return 0;
  let full = 0;
  for (const b of me) {
    const def = BDEFS[b.type];
    if (!b.built || !def.gather || !def.out || b.paused) continue;
    for (const g in def.out) if ((b.stock[g] || 0) - (b.res[g] || 0) >= def.out[g]) { full++; break; }
  }
  if (full >= AI_HAUL_FULL.full && !S.bots.some((u) => !u.dead && u.owner === p && u.type === 'hauler' && !u.carry && (!u.task || u.task.type === 'home'))) {
    const n = Math.min(AI_HAUL_FULL.most, full);
    if (!P.haulMore || P.haulMore.until <= S.time || P.haulMore.n < n) P.haulMore = { n, until: S.time + AI_HAUL_FULL.keep };
    else P.haulMore.until = S.time + AI_HAUL_FULL.keep;
  }
  return P.haulMore && P.haulMore.until > S.time ? P.haulMore.n : 0;
}
function aiTriageHaulers(p, me, kinds, want) {
  const have = kinds.hauler || 0;
  if (!have) return true;
  if (have >= want) return false;
  let eco = 0, full = 0;
  for (const b of me) {
    const def = BDEFS[b.type];
    if (!b.built || !def.out || def.store) continue;
    if (!b.paused) eco++; // (one triage rested still holds what it made)
    for (const g in def.out) if ((b.stock[g] || 0) - (b.res[g] || 0) >= def.out[g]) { full++; break; }
  }
  if (have < clamp(Math.ceil(eco / AI_TRIAGE_HAUL.per), AI_TRIAGE_HAUL.min, AI_TRIAGE_HAUL.max)) return true;
  if (full < AI_TRIAGE_HAUL.full) return false;
  for (const u of S.bots) if (!u.dead && u.owner === p && u.type === 'hauler' && !u.carry && (!u.task || u.task.type === 'home')) return false;
  return true;
}

/**
 * A road planned for b whose tiles its Workers won't pave (paveHot: an enemy gun reaches them, enemy warbots or the
 * Murmur bite there, its robots were shot down nearby; or no Worker can get to them, P.paveSkip): paving skips such
 * tiles, so the road waited, and the site with it, "No road to storage yet" with its Workers idle (Standard seed 25,
 * Warlord, its rival holding at minute 12: Ore 0 from minute 12, its replacement Mines and its Terminal waiting on a
 * road planned all the way: the rival-persistence review of Nov 27 2026). Once some of them have been out of bounds
 * for AI_ROAD_DETOUR.wait s on end (P.roadHot, by id), the road is planned again round that ground (roadRouteTo with
 * `safe`; at most AI_ROAD_DETOUR.most times as long and AI_ROAD_DETOUR.extra tiles more): the new tiles go down and
 * the planned ones it no longer runs over that are out of bounds are called off (their goods come back). With no way
 * round, a site (not a building already up) that has waited AI_HOT_SITE.stall s like this and is AI_HOT_SITE.age s old
 * is given up and its spot avoided, as aiHotSites does. Returns the road tiles paid for when it planned a way round, -1
 * if it gave the site up, 0 otherwise.
 */
const AI_ROAD_DETOUR = { wait: 45, most: 2, extra: 10 };
function aiRoadDetour(p, b, route, budget) {
  const P = S.players[p], skip = P.paveSkip || {};
  const out = (t) => paveHot(p, t) || skip[t] > S.time;
  const blocked = (route.planned || []).filter(out);
  P.roadHot = P.roadHot || {};
  for (const id in P.roadHot) { const e = getE(+id); if (!e || e.dead || e.owner !== p) delete P.roadHot[id]; }
  if (!blocked.length) { delete P.roadHot[b.id]; return 0; }
  if (P.roadHot[b.id] === undefined) P.roadHot[b.id] = S.time;
  const since = P.roadHot[b.id];
  if (S.time - since < AI_ROAD_DETOUR.wait) return 0;
  const alt = roadRouteTo(p, b, false, true), was = route.length + route.planned.length;
  if (alt && !alt.planned.some(out) && !alt.some(out) && alt.length + alt.planned.length <= was * AI_ROAD_DETOUR.most + AI_ROAD_DETOUR.extra &&
      alt.cost <= budget && canAffordRoad(p, alt.goods)) {
    const keep = new Set(alt.planned);
    for (const t of blocked) if (!keep.has(t) && planBy(t, p)) cancelPlan(t, p);
    for (const t of alt) buildRoad(p, t % S.W, (t / S.W) | 0);
    delete P.roadHot[b.id];
    return Math.max(1, alt.cost);
  }
  if (!b.built && !aiNukeSite(p, b) && S.time - since >= AI_HOT_SITE.stall && S.time - b.born >= AI_HOT_SITE.age) {
    P.avoid = (P.avoid || []).concat([{ x: b.x, y: b.y, until: S.time + AI_HOT_SITE.avoid }]);
    delete P.roadHot[b.id];
    demolish(b);
    return -1;
  }
  return 0;
}

/**
 * A road that goes the long way round a low cliff, or can't get there at all: cut a Ramp instead, as Route to does in
 * Paths (a Ramp is only 3 Cement and 1 Fiber, and needs no build slot). The cheapest way from the roads that reach
 * storage to b, Ramps allowed (pathRoute: a Ramp costs as much as ROUTE_RAMP tiles), against the road the usual way
 * (roadRouteTo, which only follows the slopes there are): when the Ramp way is at most AI_RAMP_GAIN of it (counting
 * each Ramp as AI_RAMP_TILES tiles) and saves AI_RAMP_SAVE tiles or more, its Ramps go up and b's road waits for them
 * (P.rampWait; a few minutes at most), then takes the short way through. Two Ramps at most, and none for a Ramp. Not
 * off a fortress home (fortressHome: Plateaus and Three Mesas, where its few slopes are what its guns hold). (A rival
 * used to run a road forty tiles round a one-level cliff to a site eight tiles away, and gave up a site no slope led
 * to.) Returns true if it cut any.
 */
const AI_RAMP_MIN = 8, AI_RAMP_TILES = 6, AI_RAMP_GAIN = 0.6, AI_RAMP_SAVE = 6, AI_RAMP_MAX = 2, AI_RAMP_RETRY = 30;
function aiRampCut(p, b, route, M = {}) {
  const g = roadGoals(p, b);
  if (!g.stores.length) return false;
  const net = roadNet(p), seeds = [], N = S.W * S.H;
  for (let t = 0; t < N; t++) if ((net.comp[t] >= 0 && g.nets.has(net.comp[t])) || g.next[t]) seeds.push(t);
  if (!seeds.length) return false;
  // (M: the search kept for the next site, aiRoads. A captured Command Base's own seeds leave itself out.)
  if (!M.from || b.type === 'lander') M.from = routeFrom(p, 'road', seeds);
  const r = pathRoute(p, 'road', seeds, tIdx(b.x, b.y), undefined, M.from);
  if (b.type === 'lander') M.from = null;
  if (!r.tiles) return false;
  const busy = (u) => (S.road[u] || S.plan[u] ? 1 : 0);
  let fresh = 0, fort;
  const cuts = [];
  for (let k = 0; k < r.tiles.length; k++) {
    const t = r.tiles[k];
    if (!roadLike(t) && !S.plan[t] && !S.bAt[t]) fresh++;
    if (!k) continue;
    const a = r.tiles[k - 1], dx = Math.abs((a % S.W) - (t % S.W)), dy = Math.abs(((a / S.W) | 0) - ((t / S.W) | 0));
    if (dx + dy !== 1 || S.terrain[a] !== T_GROUND || S.terrain[t] !== T_GROUND || Math.abs(S.elev[a] - S.elev[t]) !== 1 || canStep(a, t)) continue;
    if (fort === undefined) fort = fortressHome(p);
    if (fort && (fort[a] || fort[t])) return false; // (not a new way up onto its own fortress)
    const ok = [t, a].filter((u) => canPlace(p, 'ramp', u % S.W, (u / S.W) | 0).ok).sort((x, y) => busy(x) - busy(y));
    if (!ok.length) return false;
    cuts.push(ok[0]);
    if (cuts.length > AI_RAMP_MAX) return false;
  }
  if (!cuts.length) return false;
  const before = route ? route.length : Infinity, after = fresh + cuts.length * AI_RAMP_TILES;
  if (after > before * AI_RAMP_GAIN || before - after < AI_RAMP_SAVE) return false;
  const have = playerGoods(p), cost = BDEFS.ramp.cost;
  for (const k in cost) if ((have[k] || 0) < cost[k] * cuts.length) return false;
  const ids = [];
  for (const t of cuts) {
    const res = placeSite(p, 'ramp', t % S.W, (t / S.W) | 0);
    if (!res || !res.ok) break;
    ids.push(res.building.id);
  }
  if (!ids.length) return false;
  (S.players[p].rampWait = S.players[p].rampWait || {})[b.id] = { until: S.time + 180, ids };
  return true;
}

/**
 * A Command Base we captured stands on its own roads, and everything built round it counts as linked home through
 * it: join its roads to ours, or goods never cross between the two (in a 2 v 2 the Chip Fabs on one side waited
 * for Crystal piled up on the other, and the army stopped growing for want of Chips). Every 20 seconds, the
 * captured base on the same land as ours, its road queued and paid for as the goods come in.
 */
function aiJoinBases(p) {
  const P = S.players[p], L = getE(P.lander);
  if (!L || L.dead || L.owner !== p || S.time - (P.joinAt || -999) < 20) return;
  P.joinAt = S.time;
  const z = S.zone[tIdx(L.x, L.y)];
  for (const b of S.buildings) {
    if (b.dead || b.owner !== p || b.type !== 'lander' || b === L || !b.built || S.zone[tIdx(b.x, b.y)] !== z || roadLinked(b, L)) continue;
    const route = roadRouteTo(p, b, true);
    if (!route || !route.length) continue; // (no way, or the road is planned already and being laid)
    // (Queued, as from Paths: paid for tile by tile as the goods come in, so a long road doesn't wait for all of it.)
    for (const t of route) buildRoad(p, t % S.W, (t / S.W) | 0, true);
    return;
  }
}

/**
 * Last resort when the land has no boulders left and there isn't enough Cement for an Outpost to
 * reach new ones: take down a spare building (half its Cement comes back), at most once a minute.
 */
function aiFreeCement(p, me) {
  const P = S.players[p];
  const need = BDEFS.outpost.cost.cement;
  const g = playerGoods(p);
  if (g.cement + g.stone * 2 >= need || S.time - (P.stoneBreak || -999) < 60 || me.some((b) => b.type === 'outpost' && !b.built)) return;
  const spare = ['depot', 'grower', 'charger', 'turret', 'armory', 'refinery', 'farm', 'tarworks', 'roadworks', 'kiln'];
  let best = null, bs = -1;
  for (const b of me) {
    if (!b.built || b.dead) continue;
    const k = spare.indexOf(b.type);
    if (k < 0) continue;
    if (b.type === 'kiln' && me.filter((x) => x.type === 'kiln').length < 2) continue; // never the last one: roads need Cement
    if ((b.type === 'charger' || b.type === 'farm') && me.filter((x) => x.type === b.type).length < 2) continue;
    if ((P.fuelShort || P.fuelAhead) && (b.type === 'farm' || b.type === 'refinery')) continue; // (short of Fuel: AI_FUEL)
    const back = Math.floor((BDEFS[b.type].cost.cement || 0) / 2);
    const s = back * 10 - k;
    if (back > 0 && s > bs) { bs = s; best = b; }
  }
  if (best) { P.stoneBreak = S.time; demolish(best); }
}

/** Only start a building when the needed materials exist somewhere (stops the AI hoarding sites). */
/** Can player p pay for a `type` site now (ignoring the goods in `except`)? */
function aiAffordable(p, type, except) {
  const have = { ...playerGoods(p) };
  // Saving up for a crossing (a Viaduct it can't pay for yet): that much is spoken for.
  const P = S.players[p];
  if (P.bridgeNeed && S.time - (P.bridgeWant || -999) < 30) for (const g in P.bridgeNeed) have[g] = (have[g] || 0) - P.bridgeNeed[g];
  // Saving up for a railway (Long haul: aiRail): that much is spoken for too, but for what keeps it safe.
  if (aiRailSaving(P) && !BDEFS[type].mil && !BDEFS[type].war && type !== 'station') for (const g in P.railSave.need) have[g] = (have[g] || 0) - P.railSave.need[g];
  // Saving for an upgrade or a refit (aiUpNeed), its Foundry resting: the same, but for its defences, forts and the Lab and Works.
  const up = !BDEFS[type].mil && !BDEFS[type].war && type !== 'lab' && type !== 'works' && aiLabSaving(p, aiArmyOf(p)) && aiUpNeed(p); // (only while its Foundry rests for it)
  if (up) for (const g in up) have[g] = (have[g] || 0) - up[g];
  const cost = BDEFS[type].cost;
  for (const g in cost) if (have[g] < cost[g] && !(except && except.includes(g))) return false;
  return true;
}

/** Construction sites of p's that count against its limit: not a megastructure's (see megaSites in aiThink). */
function aiSiteCount(p) { let n = 0; for (const b of S.buildings) if (!b.dead && b.owner === p && !b.built && !b.moveFrom && !BDEFS[b.type].prepaid && !BDEFS[b.type].ramp && !BDEFS[b.type].earthwork && !BDEFS[b.type].mega && b.id !== S.players[p].digSite) n++; return n; }

/** Square-window resource counts for every tile (summed-area table), for cheap Outpost scoring. */
function resourceSums(type) {
  const W = S.W, H = S.H, sum = new Int32Array((W + 1) * (H + 1));
  for (let j = 0; j < H; j++) {
    let row = 0;
    for (let i = 0; i < W; i++) {
      row += S.res[j * W + i] === type ? 1 : 0;
      sum[(j + 1) * (W + 1) + i + 1] = sum[j * (W + 1) + i + 1] + row;
    }
  }
  return (i, j, r) => {
    const x0 = Math.max(0, i - r), y0 = Math.max(0, j - r), x1 = Math.min(W, i + r + 1), y1 = Math.min(H, j + r + 1);
    return sum[y1 * (W + 1) + x1] - sum[y0 * (W + 1) + x1] - sum[y1 * (W + 1) + x0] + sum[y0 * (W + 1) + x0];
  };
}

/** Buildings the AI likes to put beside their suppliers or customers, for feed links. */
const AI_FEED = new Set(['smelter', 'fab', 'foundry', 'armory', 'munitions', 'tarworks', 'roadworks', 'refinery', 'kiln', 'charger', 'generator', 'repair', 'fueltank', 'platemill']);

/**
 * The Void Fleet: open ground a Grove Planter at (ci, cj) could plant (as findPlantSpot: bare ground, no deposit, building,
 * road, plan or soil, none of its eight neighbours built on). A station's deck fills with buildings and roads, and a Planter
 * boxed in by them planted nothing: the colony ran out of Fiber, so of Alloy and Chips, and never rebuilt its Line Ships
 * (seed 1, Nov 28 2026). aiFindSpot puts one only where there are AI_PLANT_ROOM such tiles at least.
 */
const AI_PLANT_ROOM = 6;
function aiPlantRoom(ci, cj, r) {
  const r2 = r * r + 0.3, zone = S.zone[tIdx(ci, cj)];
  let n = 0;
  for (let j = Math.max(1, cj - r); j <= Math.min(S.H - 2, cj + r); j++) for (let i = Math.max(1, ci - r); i <= Math.min(S.W - 2, ci + r); i++) {
    const t = j * S.W + i, d = dist2(i, j, ci, cj);
    if (d > r2 || d < 2.5 || S.terrain[t] !== T_GROUND || S.res[t] || S.bAt[t] || S.road[t] || S.plan[t] || S.fert[t] || S.zone[t] !== zone) continue;
    let blocked = false;
    for (let dj = -1; dj <= 1 && !blocked; dj++) for (let di = -1; di <= 1; di++) if (S.bAt[t + dj * S.W + di]) { blocked = true; break; }
    if (!blocked) n++;
  }
  return n;
}
function aiFindSpot(p, type, lander, singleOre, memo = {}) {
  // A search that found nothing isn't repeated until the territory changes or 20 s pass.
  const P = S.players[p];
  P.noSpot = P.noSpot || {};
  const miss = P.noSpot[type];
  if (miss && miss.ver === S.territoryVer && S.time < miss.until) return null;
  // A stranded colony can use an isolated Ore deposit once its mines have run dry (and one short of Crystal a lone cluster).
  // (The second search reads the first's map of road costs: nothing has changed in between. So may the searches of a
  // caller's that passes `memo`, aiThink's for each building of its plan in turn, until it puts a site down.)
  const spot = aiSearchSpot(p, type, lander, 2, memo) || (singleOre ? aiSearchSpot(p, type, lander, 1, memo) : null);
  if (!spot) P.noSpot[type] = { ver: S.territoryVer, until: S.time + 20 };
  return spot;
}

/** Out on no-one's ground the AI builds at least this far from a rival's land, and pays this much score for leaving its own. */
const AI_CLEAR_OF_RIVAL = 7, AI_OUT_COST = 2;

/** Does any tile within r of (i, j) belong to a rival of p's (not creatures)? */
function rivalLandNear(p, i, j, r) {
  for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (!inMap(i + di, j + dj) || di * di + dj * dj > r * r) continue;
    const o = S.owner[tIdx(i + di, j + dj)];
    if (o >= 0 && o !== p && !isWild(o)) return true;
  }
  return false;
}

/**
 * How far rival p's Workers walk to each tile, on foot, from where they charge and shelter (its Command Base, its
 * Fuel Stations, its Outposts, Keeps and other land forts, its stores): counted in off-road tiles (a road tile counts
 * half: they go twice as fast there, on the same charge), round cliffs and water as they walk, and never through a
 * foe's land, a foe's building or ground an enemy gun reaches. Infinity past AI_WALK.cap or where no such way goes.
 * Worked out afresh each tick it's asked for (from the game as it stands: nothing kept). With `guns` false, ground
 * enemy guns reach counts as open (an army marches with the Workers that go there: the forward Outpost of a push).
 * (The owner's Long haul game, Warlord, Nov 28 2026: squeezed into the top of the map, the rival put Ore Mines,
 * Outposts, a Trade Terminal and their roads 70 to 150 tiles' walk away, round mountains and through the player's
 * land; its Workers ran flat on the way and were shot, and for 15 minutes it made one robot.)
 */
const AI_WALK = { site: 26, giveUp: 34, plan: 38, cap: 80, sweep: 10 };
let _aiWalk = { S: null, tick: -1, maps: [] };
function aiWalkMap(p, guns = true) {
  if (_aiWalk.S !== S || _aiWalk.tick !== S.tick) _aiWalk = { S, tick: S.tick, maps: [] };
  const key = p * 2 + (guns ? 0 : 1);
  if (_aiWalk.maps[key]) return _aiWalk.maps[key];
  const W = S.W, H = S.H, N = W * H, CAP = AI_WALK.cap * 2;
  const d = new Uint16Array(N).fill(65535), dm = dangerMap(p);
  const buckets = [];
  const push = (t, c) => { if (c < d[t]) { d[t] = c; (buckets[c] || (buckets[c] = [])).push(t); } };
  for (const b of S.buildings) {
    if (b.dead || b.owner !== p || !b.built) continue;
    const def = BDEFS[b.type];
    if (b.type === 'lander' || def.charger || landFort(def) || def.store) push(tIdx(b.x, b.y), 0);
  }
  const shut = (u) => {
    const o = S.owner[u];
    if (o >= 0 && o !== p && !isWild(o) && foes(o, p)) return true;
    if (guns && (dm[u] & 1)) return true;
    const id = S.bAt[u];
    if (id) { const e = getE(id); if (e && e.owner >= 0 && e.owner !== p && foes(e.owner, p)) return true; }
    return false;
  };
  for (let c = 0; c <= CAP; c++) {
    const q = buckets[c];
    if (!q) continue;
    for (let k = 0; k < q.length; k++) {
      const t = q[k];
      if (d[t] !== c) continue;
      const i = t % W, j = (t / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const x = i + di, y = j + dj;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const u = y * W + x;
        if (!walkable(u) || !canStep(t, u) || shut(u)) continue;
        const nc = c + (S.road[u] ? 1 : 2);
        if (nc <= CAP) push(u, nc);
      }
    }
    buckets[c] = null;
  }
  const out = new Float32Array(N);
  for (let t = 0; t < N; t++) out[t] = d[t] === 65535 ? Infinity : d[t] / 2;
  return (_aiWalk.maps[key] = out);
}
/**
 * Too far for rival p's Workers to build at (i, j): on its home ground, more than `most` tiles' walk (aiWalkMap) from
 * where they charge, or reached only through a foe's land or guns. Not on other ground (an island, a rock in space:
 * Ferries, Dropships and planes get them there).
 */
function aiOverreach(p, i, j, most = AI_WALK.site, guns = true) {
  const t = tIdx(i, j);
  if (!diffAtLeast('medium') || spaceMap() || S.zone[t] !== homeZone(p)) return false; // (an Easy rival keeps to the plain rules)
  return aiWalkMap(p, guns)[t] > most;
}

/** Can a Bio Farm of p's standing at (cx, cy) farm tile t (i, j): fertile, free to plant, in reach, on its ground? */
function aiFarmable(p, t, i, j, cx, cy, zone) {
  if (!(S.stilt ? cropSoil(t) : S.fert[t]) || (S.res[t] && S.res[t] !== R_CROP) || S.bAt[t] || S.road[t] || S.ramp[t] || S.zone[t] !== zone || (i === cx && j === cy)) return false;
  if (S.owner[t] >= 0 && S.owner[t] !== p) return false;
  const r = BDEFS.farm.radius;
  return dist2(i, j, cx, cy) <= r * r + 0.3;
}

/**
 * The fertile tiles p's Bio Farms (sites too) already work: each claims the nearest AI_FARM_TILES it can farm that no
 * farm before it claimed (by id, so it's the same every time). A Uint8Array over the map, 1 where claimed.
 */
function aiFarmClaims(p) {
  const claimed = new Uint8Array(S.W * S.H), r = BDEFS.farm.radius;
  for (const b of S.buildings) {
    if (b.dead || b.owner !== p || b.type !== 'farm') continue;
    const zone = S.zone[tIdx(b.x, b.y)], mine = [];
    for (let j = Math.max(0, b.y - r); j <= Math.min(S.H - 1, b.y + r); j++) for (let i = Math.max(0, b.x - r); i <= Math.min(S.W - 1, b.x + r); i++) {
      const t = j * S.W + i;
      if (!claimed[t] && aiFarmable(p, t, i, j, b.x, b.y, zone)) mine.push(t);
    }
    mine.sort((a, c) => dist2(a % S.W, (a / S.W) | 0, b.x, b.y) - dist2(c % S.W, (c / S.W) | 0, b.x, b.y) || a - c);
    for (const t of mine.slice(0, AI_FARM_TILES)) claimed[t] = 1;
  }
  return claimed;
}

/** The fertile tiles a Bio Farm of p's at (cx, cy) could farm that none of p's farms claims (see aiFarmClaims). */
function aiFarmSoil(p, cx, cy, claimed) {
  const r = BDEFS.farm.radius, zone = S.zone[tIdx(cx, cy)];
  let n = 0;
  for (let j = Math.max(0, cy - r); j <= Math.min(S.H - 1, cy + r); j++) for (let i = Math.max(0, cx - r); i <= Math.min(S.W - 1, cx + r); i++) {
    const t = j * S.W + i;
    if (!claimed[t] && aiFarmable(p, t, i, j, cx, cy, zone)) n++;
  }
  return n;
}

/** Live drizzle deposits of a scarce good that this colony could work with a new gatherer. */
function aiDrizzleTargets(p, type) {
  if (S.mode !== 'versus' || !S.drizzle?.spots?.length || !['outpost', 'mine', 'tap'].includes(type)) return [];
  const P = S.players[p], have = playerGoods(p);
  const wanted = (r) => {
    const gatherer = r === R_ORE ? 'mine' : 'tap';
    return (type === 'outpost' || type === gatherer) &&
      ((P.short || []).includes(r) || (r === R_CRYSTAL && P.crLow) || have[RES[r].good] < 8);
  };
  const targets = [], buildings = playerBuildings(p);
  for (const drop of S.drizzle.spots) {
    if ((drop.r !== R_ORE && drop.r !== R_CRYSTAL) || !wanted(drop.r)) continue;
    const gatherer = drop.r === R_ORE ? 'mine' : 'tap', r2 = BDEFS[gatherer].radius ** 2 + 0.3;
    for (const t of [drop.t, drop.u]) {
      if (t < 0 || S.res[t] !== drop.r || !S.amt[t] || hotFor(p, t)) continue;
      if (S.owner[t] >= 0 && (S.owner[t] !== p || type === 'outpost')) continue;
      const x = t % S.W, y = (t / S.W) | 0, zone = S.zone[t];
      if (buildings.some((b) => b.type === gatherer && !aiShut(b) &&
          S.zone[tIdx(b.x, b.y)] === zone && dist2(x, y, b.x, b.y) <= r2)) continue;
      targets.push({ t, x, y, zone, score: 5 + Math.min(15, S.amt[t]) * 0.5 });
    }
  }
  return targets;
}

/**
 * Where the rival puts an Ore Mine or a Crystal Tap (aiSearchSpot; Commander and Warlord): its deposits are counted by what is
 * left in them, a full one as one (a rich one AI_DIG_SPOT.rich at most), a vein dug down to a few Ore as next to
 * nothing, and none one of its own Mines or Taps already works. Counted by tiles, Mines went up on the
 * last scraps of a field, or by another Mine's, and read "No ore veins left in reach" the moment they stood, to be taken
 * down again: on Long haul seed 25, Commander, all four far Mines a colony finished after 35 minutes, and it made no
 * Ore for a quarter of an hour with a rich field untouched (Dec 3 2026).
 */
const AI_DIG_SPOT = { rich: 2.5 };
function aiSearchSpot(p, type, lander, minDeposits = 2, memo = null) {
  const def = BDEFS[type], P = S.players[p];
  // A Trade Terminal goes beside a Trade Post or nowhere (canPlace): only the tiles round the posts are looked at, and
  // with none of them free, none at all, nor any roads. (It asked canPlace of every tile in reach, 12,000 of them on a
  // big map, each time the borders moved: Dec 22 2026.)
  let docks = null;
  if (type === 'terminal') {
    docks = new Uint8Array(S.W * S.H);
    let any = false;
    for (const q of S.posts || []) for (let j = q.y - TRADE_POST.dock; j <= q.y + TRADE_POST.dock; j++) for (let i = q.x - TRADE_POST.dock; i <= q.x + TRADE_POST.dock; i++) {
      if (inMap(i, j) && canPlace(p, type, i, j, true).ok) { docks[j * S.W + i] = 1; any = true; }
    }
    if (!any) { P.avoid = (P.avoid || []).filter((a) => a.until > S.time); return null; }
  }
  const drizzle = aiDrizzleTargets(p, type);
  const wReach = new Map(); // (out in space: can its Workers get to each area, aiWorkersReach)
  const fib = gatherRes('harvester'), sums = type === 'outpost' ? [R_ORE, R_CRYSTAL, fib, R_BOULDER, R_OIL, R_URANIUM].map(resourceSums) : null;
  // The Titanium switch: an Ore Mine keeps off Titanium (it would dig that first and bring no Ore for twenty minutes), and
  // an Outpost whose land takes in its own spot (AI_TI) is worth more while no Mine of its is there.
  const tiOff = type === 'mine' && advOn() ? tiSpots().flatMap((o) => o.ts) : null;
  const tiAt = type === 'outpost' && aiTiOn(p) && P.ti && P.ti.t >= 0 && S.time >= AI_TI.from && S.owner[P.ti.t] !== p ? P.ti.t : -1;
  // Short of Crystal: the Crystal no-one holds, for an Outpost to head toward (see below).
  const freeCr = type === 'outpost' && (P.short || []).includes(R_CRYSTAL) ? [] : null;
  if (freeCr) for (let t = 0; t < S.W * S.H; t++) if (S.res[t] === R_CRYSTAL && S.owner[t] < 0) freeCr.push(t);
  // ...and the Ore no-one holds, out of enemy guns' reach, while its Ore runs dry with none on its land to mine (AI_ORE_REACH).
  const freeOre = type === 'outpost' && P.oreLow && (P.short || []).includes(R_ORE) ? [] : null;
  if (freeOre) for (let t = 0; t < S.W * S.H; t++) if (S.res[t] === R_ORE && S.amt[t] && S.owner[t] < 0 && !hotFor(p, t)) freeOre.push(t);
  // Hollowgate: what a colony has none of lies through the mouths in the wall (Fiber for one that starts inside the caves, Ore and Crystal for one on the surface):
  // the nearest such deposit no one holds, however far, pulls its Outposts on, a chain of them out through a mouth (see below).
  let freeFar = null;
  if (type === 'outpost' && S.caves) {
    const want = (P.short || []).filter((r) => (aiNoCrops(p) ? r === fib : r === R_ORE || r === R_CRYSTAL)), zone0 = homeZone(p);
    if (want.length) { freeFar = []; for (let t = 0; t < S.W * S.H; t += 1) if (want.includes(S.res[t]) && S.amt[t] && S.owner[t] < 0 && S.zone[t] === zone0 && (t + (t / S.W | 0)) % 3 === 0) freeFar.push(t); }
  }
  const dryF = type === 'outpost' && memo && memo.dry && P.noDig && P.digOk ? aiDryField(p, P.noDig) : null; // (out of Crystal or Ore: aiDryUp)
  const enemyL = getE(S.players[rivalOf(p)].lander);
  const ex = enemyL ? enemyL.x : S.W / 2, ey = enemyL ? enemyL.y : S.H / 2;
  const cands = [];
  // (Long Haul: Seas: its Ports out on the islands, for gatherers: see dHome below.)
  const seaIsle = seasOn() ? aiSeaPorts(p) : null;
  const seaPorts = def.gather && seaIsle && seaIsle.length ? seaIsle : null;
  // Every building needs a road to storage: skip spots no road can reach, and (except for
  // Outposts and Silos, which want to be far out) prefer spots close to the roads we have.
  // (Worked out only as far as the budget: roadReach. A tile can only be a spot beside a tile within it, so the search
  // skips the rest of the map at once, `near`: the full scan of every tile with canPlace held a big map's game up for
  // 30 to 110 ms at a time, Dec 18 2026. Not with an overpass, whose road links a tile two away, nor out on the Seas'
  // islands, whose Ports link them.)
  const budget = roadTilesAffordable(p) + 10;
  const reach = memo && memo.reach && memo.budget === budget ? memo.reach : roadReach(p, budget);
  if (memo) { memo.reach = reach; memo.budget = budget; }
  let near = null;
  if (!(seaIsle && seaIsle.length) && !anyOverpass()) {
    const N = S.W * S.H;
    near = new Uint8Array(N);
    for (let t = 0; t < N; t++) if (reach[t] <= budget) { near[t] = 1; if (t > 0) near[t - 1] = 1; if (t + 1 < N) near[t + 1] = 1; if (t >= S.W) near[t - S.W] = 1; if (t + S.W < N) near[t + S.W] = 1; }
  }
  const far = type === 'outpost' || type === 'silo';
  const avoid = (S.players[p].avoid || []).filter((a) => a.until > S.time);
  S.players[p].avoid = avoid;
  // (and nowhere near a Murmur nest, aiNestClear tiles: its guards keep the workers off, and the site never rises)
  const nests = S.wildlife ? S.buildings.filter((b) => !b.dead && isNestB(b)) : [], nestClear2 = aiNestClear() ** 2;
  const defence = DEFENCE_TYPES.has(type);
  // (Territories: a Barracks or field Repair Station only in one it has built up without them: aiMoveUp, ttyBuilt)
  const fieldAt = type === 'barracks' ? P.barWant : type === 'repair' ? P.mendWant : null, builtUp = S.terr && fieldAt && S.time < fieldAt.until ? ttyBuilt(p) : null;
  let chFar = null; // (a Fuel Station's: our buildings with none near)
  const foeB = type === 'silo' && aiStyle(p).missiles ? S.buildings.filter((b) => !b.dead && b.built && b.owner === rivalOf(p)) : null;
  // An Ore Mine counts only the Ore none of our Mines already works (two side by side on a small patch both ran dry
  // inside a minute). Not the others: Stone and Fiber lie thick, and spreading Quarries out slowed whole colonies.
  // So does a Crystal Tap (Commander and Warlord: see AI_DIG_SPOT).
  let covered = null;
  if (type === 'mine' || (type === 'tap' && diffAtLeast('hard'))) {
    covered = new Uint8Array(S.W * S.H);
    const r = def.radius, r2 = r * r + 0.3;
    for (const b of S.buildings) {
      if (b.dead || b.type !== type || b.owner !== p) continue;
      for (let j = Math.max(0, b.y - r); j <= Math.min(S.H - 1, b.y + r); j++) for (let i = Math.max(0, b.x - r); i <= Math.min(S.W - 1, b.x + r); i++) {
        if (dist2(i, j, b.x, b.y) <= r2) covered[j * S.W + i] = 1;
      }
    }
  }
  // Bio Farms go by the patch: only the fertile tiles none of our farms works yet count (see AI_FARM_TILES).
  const claimed = def.farm ? aiFarmClaims(p) : null;
  const dig = diffAtLeast('hard'), full = RES[gatherRes(type)] ? RES[gatherRes(type)].amount : 1;
  // Uranium in reach makes a Mine's spot too, but for a Warlord only early on (later aiUranium sees to it): two put seven and nine Mines
  // round one Uranium vein each that way and dug no Ore for 25 minutes, with 2,100 Ore on the map (Dec 24 2026).
  const uran = type === 'mine' && nukeOn() && !(aiSharp(p) && S.time >= 900);
  const freeRes = (cx, cy) => {
    const r = def.radius, r2 = r * r + 0.3, zone = S.zone[tIdx(cx, cy)];
    let n = 0;
    for (let j = Math.max(0, cy - r); j <= Math.min(S.H - 1, cy + r); j++) for (let i = Math.max(0, cx - r); i <= Math.min(S.W - 1, cx + r); i++) {
      const t = j * S.W + i;
      if (S.res[t] !== gatherRes(type) || covered[t] || S.zone[t] !== zone || dist2(i, j, cx, cy) > r2) continue;
      if (!dig) { n++; continue; }
      // (Commander and Warlord: by what is left in it, AI_DIG_SPOT; a Tap's, as aiUsableRes counts them, on no rival's land and out of enemy guns.)
      if (type === 'tap' && ((S.owner[t] >= 0 && S.owner[t] !== p) || hotFor(p, t))) continue;
      n += Math.min(AI_DIG_SPOT.rich, (S.amt[t] || 0) / full);
    }
    return n;
  };
  // rivalLandNear, as one row's span at a time: how many tiles of a rival's land lie west of each tile, row by row (worked
  // out on the first ask: only the search out on no-one's ground asks).
  let rivPre = null;
  const rivalNear = (i, j, r) => {
    const W = S.W, W1 = W + 1;
    if (!rivPre) {
      rivPre = new Int32Array(W1 * S.H);
      for (let y = 0; y < S.H; y++) for (let x = 0, n = 0; x < W; x++) { const o = S.owner[y * W + x]; if (o >= 0 && o !== p && !isWild(o)) n++; rivPre[y * W1 + x + 1] = n; }
    }
    for (let dj = -r; dj <= r; dj++) {
      const y = j + dj;
      if (y < 0 || y >= S.H) continue;
      let w = r;
      while (w * w + dj * dj > r * r) w--;
      const x0 = Math.max(0, i - w), x1 = Math.min(W - 1, i + w);
      if (x0 <= x1 && rivPre[y * W1 + x1 + 1] > rivPre[y * W1 + x0]) return true;
    }
    return false;
  };
  // (A Trade Terminal's way there, aiTermHot, is a search across the map: asked of the best spots only, best first.)
  const termAsk = type === 'terminal' && aiSharp(p), termHot = (c) => c.hot ?? (c.hot = aiTermHot(p, c.x, c.y));
  // Our own land first; only when there's no spot there, no-one's ground within reach (in AI-vs-AI games,
  // building out on open ground from the start left the economy short of Fiber and Alloy).
  // (May it stand there, and can its Workers walk there: the dear questions, asked of the best spots only, best first, `fit`; of every one only till the
  // map of their walks is made, so that it is made at the same moment as ever.)
  const fits = (i, j) => {
    if (!canPlace(p, type, i, j, true).ok) return false;
    if (termAsk && aiTermPast(p, i, j)) return false; // (aiSharp: not out past the middle, nor beyond the foe's guns)
    if (aiOverreach(p, i, j)) return false; // (not further than its Workers can walk on a charge, nor through a foe's land or guns)
    if (spaceMap()) { const z = S.zone[j * S.W + i]; if (!wReach.has(z)) wReach.set(z, aiWorkersReach(p, z)); if (!wReach.get(z)) return false; } // (out in space: not where only warbots of ours stand, landed: no Worker of ours gets there)
    return true;
  }, fit = (c) => c.ok ?? (c.ok = fits(c.x, c.y)), walked = () => !diffAtLeast('medium') || (_aiWalk.S === S && _aiWalk.tick === S.tick && !!_aiWalk.maps[p * 2]);
  for (let pass = 0; pass < 2 && !cands.length; pass++)
  for (let j = 0; j < S.H; j++) {
    for (let i = 0; i < S.W; i++) {
      if (near && !near[j * S.W + i]) continue; // (no road of ours could reach it for the Cement we have: see above)
      if (docks && !docks[j * S.W + i]) continue;
      if (S.terrain[j * S.W + i] !== T_GROUND || S.bAt[j * S.W + i] || S.ramp[j * S.W + i]) continue; // (canPlace's plainest refusals, for any building, before the dearer checks)
      if (builtUp && builtUp[ttyMap()[j * S.W + i]] < 2) continue;
      // Out on no-one's ground (never for defences), a building keeps clear of a rival's land (their ring
      // could cut it off), an Outpost a little less so.
      let out = false;
      if (S.owner[j * S.W + i] !== p) {
        const dock = type === 'terminal'; // a Terminal docks at a Trade Post, wherever it stands (a road follows)
        if (!pass || defence || S.owner[j * S.W + i] >= 0 || !(dock || inReach(p, j * S.W + i))) continue;
        if (rivalNear(i, j, type === 'outpost' || dock ? 3 : AI_CLEAR_OF_RIVAL)) continue;
        out = true;
      }
      if (S.fert[j * S.W + i] && !(S.green && S.green[j * S.W + i]) && type !== 'farm') continue; // keep fertile soil for farming (not an Atmosphere Engine's: that's everywhere round it)
      if (gunCovers(p, j * S.W + i) || dangerAt(p, i, j)) continue; // not where an enemy gun reaches: nobody could build it (nor where its robots were just shot down: noteDanger)
      if (avoid.some((a) => dist2(a.x, a.y, i, j) < (a.r2 || 12))) continue;
      if (radAt(i + 0.5, j + 0.5, 1.5)) continue; // (nor in or right beside a radiation zone: RAD)
      if (nests.length && nests.some((n) => dist2(n.x, n.y, i, j) < nestClear2)) continue;
      let ok;
      if (!walked()) { ok = fits(i, j); if (!ok) continue; }
      let rc = Infinity;
      // (a building two tiles square (def.foot: a Launch Pad) is linked by road at its own corner tile, from the west or
      // north: the tiles east and south of it are its own. Counted as road sides, they made a Pad's site look linked
      // where it wasn't, and only on one side of a map turned half round: The Graveyard's colony 1 waited 0.2 to 0.8
      // minutes longer for its Pad's road in 10 seeds of 12, colony 0 in none.)
      for (const u of roadSides(p, i, j)) if (!def.foot || (u % S.W < i || ((u / S.W) | 0) < j)) rc = Math.min(rc, reach[u]);
      // (Long Haul: Seas: out on an island no road from home reaches; there an island Port of ours is its storage, by its tiles off it.)
      // (Not till the Port has its guard standing, aiSeaIsle: the guard's own site is placed there by aiSeaIsle.)
      if (rc > budget && seaIsle) { const wz = walkZones(); for (const b of seaIsle) if (wz[tIdx(b.x, b.y)] === wz[tIdx(i, j)] && aiSeaGuarded(p, b)) rc = Math.min(rc, Math.round(dist(i, j, b.x, b.y))); }
      if (rc > budget) continue;
      let dHome = dist(i, j, lander.x, lander.y);
      if (seaPorts) for (const b of seaPorts) dHome = Math.min(dHome, dist(i, j, b.x, b.y) + AI_SEAS.far); // (Long Haul: Seas: a gatherer by an island Port of ours is near home: its goods go home by ship)
      const jitter = hash2(i, j, S.seed + p) * 0.8;
      let s, gn = -1, dropScore = 0;
      if (def.gather) {
        const n = type === 'mine' || (type === 'tap' && dig) ? freeRes(i, j) : aiUsableRes(p, i, j, def.radius, gatherRes(type)); // (only what it could work: see aiUsableRes)
        gn = n;
        const u = uran ? reachableRes(i, j, def.radius, R_URANIUM) : 0;
        for (const d of drizzle) {
          if (d.zone === S.zone[tIdx(i, j)] && dist2(i, j, d.x, d.y) <= def.radius ** 2 + 0.3) dropScore += d.score;
        }
        if (n < minDeposits && !u && !dropScore) {
          // No boulders left anywhere near: a Quarry by a cliff or crag cuts Stone from it instead.
          if (!def.bedrock) continue;
          const f = rockFacesIn(i, j, def.radius);
          if (f < 3) continue;
          s = Math.min(f, 10) * 0.6 - dHome * 0.35 - 8;
        } else s = Math.min(n, 10) * 2 - dHome * 0.35 + u * 12 + dropScore;
        if (tiOff && tiOff.some((t) => dist2(i, j, t % S.W, (t / S.W) | 0) <= def.radius ** 2 + 0.3)) s -= AI_TI.off;
      } else if (def.plant) {
        let dh = 99;
        for (const b of S.buildings) if (!b.dead && b.owner === p && b.type === 'harvester') dh = Math.min(dh, dist(i, j, b.x, b.y));
        s = -(dh < 99 ? dh : dHome) - countResIn(i, j, def.radius, R_STALK) * 0.2; // (by a Harvester, or else near home)
        if (S.vf) { const o = aiPlantRoom(i, j, def.radius); if (o < AI_PLANT_ROOM) continue; s += Math.min(o, 12) * 0.6; } // (The Void Fleet: a station's deck fills up, so only where it has ground to plant)
      } else if (type === 'outpost') {
        const ore = Math.min(sums[0](i, j, 5), 8), cry = Math.min(sums[1](i, j, 5), 8);
        const rest = Math.min(sums[2](i, j, 5), 6) + Math.min(sums[3](i, j, 5), 6) + Math.min(sums[4](i, j, 5), 4) * 1.5;
        s = -dist(i, j, ex, ey) * 0.6 + dHome * 0.5 + ore * 1.6 + cry * 1.0 + rest * 0.3;
        if (nukeOn()) s += Math.min(sums[5](i, j, 6), 3) * 6; // the race for uranium
        if (tiAt >= 0 && dist2(i, j, tiAt % S.W, (tiAt / S.W) | 0) <= TITANIUM.post ** 2) s += AI_TI.score;
        // Value deposits this Outpost will actually claim on its side of a crossing.
        const zone = S.zone[tIdx(i, j)];
        let claim = 0;
        for (const d of drizzle) {
          if (d.zone === zone && dist2(i, j, d.x, d.y) <= def.terr ** 2) claim += d.score;
        }
        s += Math.min(24, claim);
        if (S.terr) s += ttyFort(p, i, j); // (Territories: near a relay mast)
        if (S.victory === 'domination') s += newLandAt(p, i, j, BDEFS.outpost.terr) * 0.1; // Domination: the land it claims
        if ((S.victory === 'uplinks' || S.summit) && S.uplinks) { // Uplinks: one its land would cover, not ours yet, and the way to the nearest free one
          let near = Infinity;
          const w = S.victory === 'uplinks' ? 1 : 0.6; // (High Relay with another Victory: the peak's feed is worth less than the game)
          for (const u of S.uplinks) {
            if (u.owner === p) continue;
            const du = dist(i, j, u.x, u.y);
            if (du <= BDEFS.outpost.terr - 1) s += (40 - du * 2) * w;
            if (u.owner < 0) near = Math.min(near, du);
          }
          if (near < Infinity) s += Math.max(0, 44 - near) * 0.9 * w; // (stronger than the pull toward the enemy base)
        }
        // Space: a derelict module its land would take in (its shore tile), not ours yet (the Hulk's haul most of all), and
        // the way to the nearest free one (a chain of Outposts, as toward an Uplink; one across the void counts a little less).
        if (S.space) {
          let near = Infinity;
          for (const m of S.space.mods) {
            if (modHolder(m) === p || S.owner[m.st] === p || (m.k === 'hulk' && m.done)) continue;
            const si = m.st % S.W, sj = (m.st / S.W) | 0, dm = dist(i, j, si, sj);
            if (dm <= BDEFS.outpost.terr - 1.5) s += AI_SPACE.grabValue[m.k] + 6 - dm;
            if (m.owner < 0) near = Math.min(near, S.zone[m.st] === S.zone[j * S.W + i] ? dm : dm + 6); // (one on another rock: a Dropship lands Workers there once it's in reach, aiSpaceGrab)
          }
          if (near < Infinity) s += Math.max(0, 36 - near) * 0.5;
        }
        if (S.grave && S.grave.owner !== p) { const am = graveMid(), dm = dist(i + 0.5, j + 0.5, am.x, am.y); if (dm <= BDEFS.outpost.terr - 0.5) s += 34 - dm; } // (The Graveyard: the Arbiter's relay, in our land)
        // Crossroads for three: the rich quarter no one landed in draws expansion too.
        if (S.spare) s += Math.max(0, 34 - dist(i, j, S.spare.x, S.spare.y)) * 0.3;
        // Head for whatever we're running out of.
        for (const r of P.short || []) s += Math.min(sums[[R_ORE, R_CRYSTAL, fib, R_BOULDER].indexOf(r)](i, j, 5), 6) * 1.5;
        // ...and short of Crystal, the way to the nearest no-one holds on this ground too, when none is in reach yet (a
        // chain of Outposts).
        if (freeCr && freeCr.length) {
          let dc = Infinity;
          for (const t of freeCr) if (S.zone[t] === S.zone[j * S.W + i]) dc = Math.min(dc, dist2(i, j, t % S.W, (t / S.W) | 0));
          s += Math.max(0, AI_CRYSTAL_REACH - Math.sqrt(dc)) * 0.6;
        }
        if (freeOre && freeOre.length) {
          let dc = Infinity;
          for (const t of freeOre) if (S.zone[t] === S.zone[j * S.W + i]) dc = Math.min(dc, dist2(i, j, t % S.W, (t / S.W) | 0));
          s += Math.max(0, AI_ORE_REACH - Math.sqrt(dc)) * 0.8;
        }
        if (freeFar && freeFar.length) {
          let dc = Infinity;
          for (const t of freeFar) dc = Math.min(dc, dist2(i, j, t % S.W, (t / S.W) | 0));
          s += Math.max(0, AI_CAVE_REACH - Math.sqrt(dc)) * 0.7;
        }
        if (dryF && dryF.at.length) s = aiDryScore(dryF, i, j, dHome);
      } else if (def.farm) {
        // The best patch none of our farms works: up to what one farm keeps up with (a little more for a spare tile
        // or two), off the soil itself where it can be.
        const n = aiFarmSoil(p, i, j, claimed);
        if (n < AI_FARM_MIN) continue;
        s = Math.min(n, AI_FARM_TILES) * 3 + Math.min(Math.max(0, n - AI_FARM_TILES), 3) * 0.5 - dHome * 0.3 - (S.fert[j * S.W + i] ? 2 : 0);
      } else if (def.pump) {
        let oil = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          if (inMap(i + di, j + dj) && S.res[tIdx(i + di, j + dj)] === R_OIL) oil += S.amt[tIdx(i + di, j + dj)];
        }
        s = oil * 0.2 - dHome * (aiNoCrops(p) ? AI_HOLLOW_PUMP_FAR : 0.3);
      } else if (type === 'generator') {
        // Among the factories: the most buildings it can power, not beside another Generator.
        let n = 0, dg = 99;
        for (const b of S.buildings) {
          if (b.dead || b.owner !== p) continue;
          const d2 = dist2(i, j, b.x, b.y);
          if (BDEFS[b.type].work && d2 <= 16) n++;
          if (b.type === 'generator') dg = Math.min(dg, Math.sqrt(d2));
        }
        if (n < 3 || dg < 5) continue;
        s = n * 3 - dHome * 0.2;
      } else if (type === 'refinery' || type === 'fueltank') {
        let dp = dHome;
        for (const b of S.buildings) if (!b.dead && b.owner === p && b.type === 'pump') dp = Math.min(dp, dist(i, j, b.x, b.y));
        s = -dp - dHome * 0.2;
      } else if (type === 'turret') {
        // Round the Command Base, on the side facing the enemy, spread out from the other turrets; or, where the Murmur
        // cut the power, a couple of tiles from what they cut (aiMurCut).
        let dt = 7;
        for (const b of S.buildings) if (!b.dead && b.owner === p && b.type === 'turret') dt = Math.min(dt, dist(i, j, b.x, b.y));
        const mc = aiMurCut(P), up = P.defWant && P.defWant.up && P.defWant.type === 'turret' && S.time < P.defWant.until ? P.defWant : null;
        s = up ? -Math.abs(dist(i, j, up.x, up.y) - 2.5) * 3 + dt * 0.3 // (High Relay: on the peak's top, by its Uplink: aiPeakGun)
          : mc ? -Math.abs(dist(i, j, mc.x, mc.y) - 2.5) * 3 + dt * 0.3 : -Math.abs(dHome - 3.5) * 2 - dist(i, j, ex, ey) * 0.15 + dt * 0.9;
      } else if (type === 'bunker' || type === 'disruptor' || type === 'mortar' || type === 'minigun') {
        // Out at the front: beside the fort nearest the enemy (a Mortar a little behind it, to reach
        // over it), and spread out from others of its kind.
        let df = 99, dk = 99;
        const at = P.defWant && P.defWant.type === type && S.time < P.defWant.until ? P.defWant : null; // beside the fort under attack
        for (const b of S.buildings) {
          if (b.dead || b.owner !== p) continue;
          const d = dist(i, j, b.x, b.y);
          if (landFort(BDEFS[b.type]) && (!at || (b.x === at.x && b.y === at.y))) df = Math.min(df, d + (at ? 0 : dist(b.x, b.y, ex, ey) * 0.25));
          if (b.type === type) dk = Math.min(dk, d);
        }
        if (at && at.up) { df = dist(i, j, at.x, at.y); dk = 8; } // (beside an Uplink: its guns reach all round it)
        const want = at && at.up ? (at.gun ? 2.5 : 1.5) : type === 'mortar' ? 4 : 2.5; // (High Relay's peak guns, at.gun: a little out from the Uplink, on the top)
        s = -Math.abs(df - want - 0) * 1.5 - dist(i, j, ex, ey) * 0.25 + Math.min(dk, 8) * 0.5;
        // (Against a parked army, at.ax: 7 to 10 tiles from it, so that it is in reach and the builder isn't.)
        if (at && at.ax !== undefined) { const da = dist(i, j, at.ax, at.ay); if (da < 7) continue; s = -Math.abs(da - 8.5) * 2 - Math.abs(df - want) * 0.5 + Math.min(dk, 8) * 0.3; }
        // (The Redoubt's hill, aiHillPits: on the hilltop, AI_HILL_PITS.back tiles in from the ramp head, clear of the others.)
        if (at && at.hill) { if (S.elev[j * S.W + i] !== S.elev[tIdx(lander.x, lander.y)]) continue; const dh = dist(i, j, at.x, at.y); if (dh < 3 || dh > AI_HILL_PITS.far) continue; s = -Math.abs(dh - AI_HILL_PITS.back) * 2 + Math.min(dk, 6) * 0.4; }
      } else if (type === 'barracks') {
        // Close behind the fort it gathers its army at (P.barWant, see aiBarracks): AI_BARRACKS.back tiles from it, on
        // the side away from the enemy rather than out in front, and clear of its other Barracks. (Never in an enemy
        // gun's reach: see above. Inside its own border only: landRule.)
        const at = P.barWant && S.time < P.barWant.until ? P.barWant : null;
        let db = 8;
        for (const b of S.buildings) if (!b.dead && b.owner === p && b.type === 'barracks') db = Math.min(db, dist(i, j, b.x, b.y));
        s = at ? -Math.abs(dist(i, j, at.x, at.y) - AI_BARRACKS.back) * 2 + clamp(dist(i, j, ex, ey) - dist(at.x, at.y, ex, ey), -4, 3) * 0.6 + Math.min(db, 8) * 0.4 : -dHome;
      } else if (type === 'port') {
        let dp = 99;
        for (const b of S.buildings) if (!b.dead && b.owner === p && BDEFS[b.type].port) dp = Math.min(dp, dist(i, j, b.x, b.y));
        s = dp < 99 ? Math.min(dp, 30) - dist(i, j, ex, ey) * 0.3 : -dHome; // a second Port: away from the first, toward the enemy
      } else if (type === 'keep') {
        // Toward the front but not out on a limb, covering as many of our Walls, Gates and defences as it can.
        let cover = 0;
        for (const b of S.buildings) {
          if (b.dead || b.owner !== p || dist2(b.x, b.y, i, j) > KEEP.aura * KEEP.aura) continue;
          if (BDEFS[b.type].barrier || ['turret', 'minigun', 'bunker', 'mortar', 'flak', 'disruptor'].includes(b.type)) cover++;
          else if (BDEFS[b.type].mil) cover += 0.5;
        }
        s = -Math.abs(dHome - 8) * 0.8 - dist(i, j, ex, ey) * 0.15 + Math.min(cover, 12) * 0.7;
        // Uplinks: beside one of ours (or a free one its ring would take), to hold it.
        if (S.victory === 'uplinks' && (S.uplinks || []).some((u) => u.owner === p || u.owner < 0 ? dist(i, j, u.x, u.y) <= BDEFS.keep.terr - 1 : false)) s += 12;
      } else if (type === 'munitions' && S.players[p].siege) {
        if (rc > 0 || ![...roadSides(p, i, j)].some((u) => S.road[u] && !(reach[u] > 0))) continue; // (a siege's: beside a road that is there, as no Worker may be free to lay one)
        s = -dHome;
      } else if (type === 'terminal') {
        // Out far enough to pay well (but not past the bonus), away from the enemy, close to our roads.
        s = Math.min(dHome, TERMINAL.minDist + TERMINAL.maxBonus / TERMINAL.perTile) * 0.5 + dist(i, j, ex, ey) * 0.3 - rc * 0.4;
      } else if (type === 'silo') {
        // A siege's: where the most of the guns over the base are in reach, out of their warbots' reach, near home (aiSiege).
        const sg = S.players[p].siege, sL = sg && getE(S.players[sg.q].lander);
        if (sL) {
          if (dist2(i, j, sL.x, sL.y) > (BDEFS.silo.missile.range + AI_SIEGE.r) ** 2) continue;
          const n = aiSiegeAims(sL, i, j);
          if (n < AI_SIEGE.aims || dangerAt(p, i, j)) continue;
          s = Math.min(n, 8) * 4 - dHome * 0.15;
        } else s = -dist(i, j, ex, ey); // as close to the enemy as our land allows
        // An Architect's stand back: the spot nearest home with six of its rival's buildings in a Missile's reach (fewer
        // count for less), out of reach of an attack from any of them if it can be. (Up at the border its Silos were
        // the first thing the rival's warbots reached.)
        if (foeB && !sL) {
          let n = 0, near = Infinity;
          for (const b of foeB) { const d = dist(i, j, b.x, b.y); if (d <= BDEFS.silo.missile.range) n++; if (d < near) near = d; }
          s = n ? Math.min(n, 6) * 4 - Math.max(0, ATTACK_RANGE + 2 - near) * 1.5 - dHome * 0.15 : s - 50;
        }
      } else if (type === 'depot') {
        // A forward base: out towards the Outposts, but on the road network.
        s = Math.min(dHome, 18) * 0.6 - dist(i, j, ex, ey) * 0.1;
      } else if (type === 'repair' && P.mendWant && S.time < P.mendWant.until) {
        // A field Repair Station (aiMend): close behind the front fort, on the side away from the enemy.
        const at = P.mendWant;
        s = -Math.abs(dist(i, j, at.x, at.y) - (at.back || AI_MEND.back)) * 2 + clamp(dist(i, j, ex, ey) - dist(at.x, at.y, ex, ey), -4, 3) * 0.6;
      } else if (type === 'charger') {
        // The first Fuel Station by the Command Base (on the home roads, so the Haulers can stock it at once: out by a
        // site no road reaches yet, the robots ran flat waiting for it). The rest spread out, near where bots work: by
        // buildings that stand, not sites (an Outpost site far out can wait for its road for minutes).
        let dc = 99, db = 99;
        for (const b of S.buildings) {
          if (b.dead || b.owner !== p) continue;
          const d = dist(i, j, b.x, b.y);
          if (BDEFS[b.type].charger) dc = Math.min(dc, d); else if (b.built) db = Math.min(db, d);
        }
        s = dc === 99 ? -dHome * 2 - rc * 2 : Math.min(dc, 12) - db * 0.8;
        if (dc !== 99 && aiSharp(p)) { // (aiSharp: by the buildings with none near: AI_CHARGE)
          if (!chFar) chFar = S.buildings.filter((b) => !b.dead && b.built && b.owner === p && needsRoad(b) && !S.buildings.some((c) => !c.dead && c.owner === p && BDEFS[c.type].charger && dist(b.x, b.y, c.x, c.y) <= AI_CHARGE.near));
          let n = 0; for (const b of chFar) if (dist(i, j, b.x, b.y) <= AI_CHARGE.near) n++;
          s += Math.min(n, 10);
        }
      } else {
        s = (S.ocean ? seaSpot(p, type, i, j, dHome, ex, ey) : S.stilt ? stiltSpot(p, type, i, j, dHome) : undefined) ?? -dHome;
      }
      s -= Math.min(rc, 30) * (far ? 0.05 : 0.35);
      if (S.ice && iceWeak(tIdx(i, j))) s -= 30; // (Under the Ice: the ice over it is well cracked)
      if (S.geode) s += gemSpotAi(type, i, j); // (The Geode: in the light)
      // Feed links: a factory beside the building that makes its input (or uses its output) is worth a few tiles.
      if (AI_FEED.has(type)) s += Math.min(2, feedPreview(p, type, i, j).length) * 3;
      s += jitter;
      if (out && type !== 'outpost') s -= AI_OUT_COST; // (our own land first)
      cands.push({ x: i, y: j, s, gn, dropScore, ok });
    }
    if (j === S.H - 1 && cands.length && cands.sort((a, b) => b.s - a.s).every((c) => !fit(c) || (termAsk && termHot(c)))) cands.length = 0;
  }
  // Only the best few spots get the (costly) checks that a building won't block a pass and that
  // a road can reach it.
  if (def.gather) {
    // A gatherer's best spots are walked (walkRes): groves on a clifftop two tiles off can be fifty tiles away on
    // foot, and a Harvester below them cut one Fiber every other minute. Best first, each scored again with the
    // nodes it can reach on a short walk, until no spot left could beat the best found (a walked score is never higher).
    let best = null;
    for (let k = 0, n = 0; k < cands.length && n < 120 && !(best && cands[k].s <= best.s); k++) {
      const c = cands[k];
      if (!fit(c)) continue;
      n++;
      let s = c.s;
      if (c.gn >= minDeposits || c.dropScore) {
        const resource = gatherRes(type);
        let walkedDrop = 0;
        const visit = c.dropScore ? (t) => {
          const d = drizzle.find((site) => site.t === t);
          if (d) walkedDrop += d.score;
        } : undefined;
        // Count only the Ore no Mine of ours works, and keep the bonus only for drops a worker can reach.
        const w = Math.min(c.gn, walkRes(c.x, c.y, def.radius, resource, visit));
        if (w < minDeposits && !walkedDrop && !(uran && reachableRes(c.x, c.y, def.radius, R_URANIUM))) continue;
        s += (Math.min(w, 10) - Math.min(c.gn, 10)) * 2 + walkedDrop - c.dropScore;
      }
      if ((best && s <= best.s) || wouldBlock(tIdx(c.x, c.y))) continue;
      best = { x: c.x, y: c.y, s };
    }
    return best;
  }
  for (let k = 0, n = 0; k < cands.length && n < 12; k++) {
    if (!fit(cands[k]) || (termAsk && termHot(cands[k]))) continue;
    n++;
    if (!wouldBlock(tIdx(cands[k].x, cands[k].y))) return cands[k];
  }
  return null;
}

/**
 * In a war, the rival armors its Freight Trains (see TRAIN_ARMOR), one at a time, once it has the goods to spare
 * (three times the cost and a margin; once its trains have been shot at, just the margin). Checked every half
 * minute or so.
 */
/**
 * A fort rival p held that the enemy captured in the last AI_RETAKE.secs seconds (b.takenFrom, b.takenAt:
 * captureBuilding): Hard and Warlord rivals go for it first, while it stands at the 40% armor it changed hands with and
 * its new garrison is small (a bonus of AI_RETAKE.score to an attack's choice, AI_RETAKE.march off a march's cost). The
 * owner (Nov 29 2026): a hard rival should make every push cost something, not sit and wait to be overrun.
 */
const AI_RETAKE = { secs: 300, score: 20, march: 6 };
function aiRetake(p, b) { return b.takenFrom === p && S.time - (b.takenAt ?? -1e9) < AI_RETAKE.secs && diffAtLeast('hard'); }

/*
 * The relentless rival (Commander and Warlord; the owner, Nov 29 2026: "a huge, long struggle... a relentless AI that
 * struggles every minute to fight against you, even as you encroach", not one the player dodges a few armies of and then
 * creeps up on while it can do nothing meaningful). From AI_RELENT.from on, a squeezed Hard or Warlord rival:
 * - Breaks out (aiBreakout): with no Ore (or Crystal) left to work, little in store and none free within its Workers'
 *   walk (AI_RELENT.walk: an Outpost there would reach it), it marches on the enemy fort whose land holds the most of it
 *   for the least fight (aiTakeNeed, and the way there), massing first when it hasn't the army (P.massFor). Taken, the
 *   fort's ring and the deposits in it are its own (captureBuilding): its usual Mine and the walk rules do the rest, and
 *   a gun goes up by the fort to hold it (P.defWant).
 * - Puts the war first (aiBreakout, P.starved): starved as above, out of Alloy or Chips for AI_RELENT.dry s, or with
 *   under half its rival's army, it starts no megastructure, and a megastructure's site holding Alloy or Chips that it
 *   can't finish yet is taken down (its goods come back in crates) for the Foundry.
 * - Restarts (aiRestart): no Bot Foundry and not the Alloy, Chips or Cement to put one up for AI_RELENT.restart s (and
 *   none being made), it takes down the sites (a megastructure's too), then the buildings it can best do without
 *   (AI_RELENT_SCRAP), that hold what it lacks, one a minute: their
 *   materials come back in crates (demolish), the Foundry goes up, and aiScrap recycles its idle robots into parts.
 * - Sallies (aiSally): an enemy army parked by its core, shooting in (Railgunners out of its guns' reach, a siege band),
 *   is met by everything it can gather when that wins the local fight (its armed warbots and the guns over the spot
 *   against theirs and the guns over it, with AI_RELENT.edge to spare): a flag on them, called home after
 *   AI_RELENT.sallyHold s, once they're gone, or when the trade turns (more of them by the flag than of its own). Too
 *   strong to meet: a Bulwark to lead (P.shieldWant), and its raids go for the besieger's supply lines meanwhile.
 * - Keeps the pressure on (aiQuiet): from AI_RELENT.press, with no attack, march or raid for AI_RELENT.quiet s, its next
 *   raid keeps one warbot back where it would keep two, so a small army still raids every few minutes.
 * - A second Cement Works (and a third) when the Cement runs dry while Stone piles up and every Kiln is busy (AI_THIN).
 * Settler to Colonist rivals keep the old rules.
 */
const AI_RELENT = { from: 900, free: 4, walk: AI_WALK.site + 7, rich: 24, hold: 300, every: 30, ore: 8, alloy: 12, crystal: 8, chip: 6,
  restart: 60, dry: 180, most: 12, sallyR: 14, core: 8, cluster: 10, edge: 1.3, sallyHold: 90, sallyGap: 30, press: 1500, quiet: 240 };
const AI_RELENT_SCRAP = ['airfield', 'lab', 'reactor', 'munitions', 'silo', 'flak', 'disruptor', 'mortar', 'minigun', 'turret', 'generator', 'fueltank', 'grower'];
function aiRelentOn(p) { return S.mode !== 'colony' && warOn() && diffAtLeast('hard') && !!S.players[p].ai && S.time >= AI_RELENT.from; }

/**
 * Is rival p starved of good g ('ore' or 'crystal'): little in store (nor much of what it makes), no gatherer of its
 * own still working a field, and fewer than AI_RELENT.free deposits no foe holds or covers within AI_RELENT.walk tiles'
 * walk on its ground?
 */
function aiStarved(p, me, g) {
  const res = g === 'ore' ? R_ORE : R_CRYSTAL, type = g === 'ore' ? 'mine' : 'tap', made = g === 'ore' ? 'alloy' : 'chip', have = playerGoods(p);
  if ((have[g] || 0) >= AI_RELENT[g] || (have[made] || 0) >= AI_RELENT[made]) return false;
  if (me.some((b) => b.type === type && b.built && aiGathers(b, AI_ORE_FIELD))) return false;
  const W = aiWalkMap(p), hz = homeZone(p);
  let n = 0;
  for (let t = 0; t < S.W * S.H; t++) {
    if (S.res[t] !== res || !S.amt[t] || S.zone[t] !== hz || (S.owner[t] >= 0 && S.owner[t] !== p) || W[t] > AI_RELENT.walk || hotFor(p, t)) continue;
    if (++n >= AI_RELENT.free) return false;
  }
  return true;
}

/** The spot beside building b a march on it plants its flag at (on p's ground), or null. */
function aiFlagBy(p, b) {
  const hz = homeZone(p);
  for (const [di, dj] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
    const i = b.x + di, j = b.y + dj;
    if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === hz) return { i, j };
  }
  return null;
}

function aiBreakout(p, lvl, me, lander) {
  const P = S.players[p];
  if (P.breakout) {
    const e = getE(P.breakout.id);
    if (e && !e.dead && e.owner === p && e.built) {
      // Taken: a gun by it to hold it (a Bunker for warbots to shoot from, or a Pulse Turret), its Mine does the rest.
      const type = (playerGoods(p).crystal || 0) >= 4 ? 'turret' : 'bunker';
      P.defWant = { type, n: me.filter((b) => b.type === type).length + 1, until: S.time + 150, x: e.x, y: e.y };
      P.breakout = null; P.breakT = S.time + AI_RELENT.every;
      return;
    }
    if (!e || e.dead || e.owner === p || S.time > P.breakout.until) P.breakout = null;
  }
  if (S.time < (P.breakT || 0) || (P.march && rallyById(P.march)) || P.stormOn) return;
  P.breakT = S.time + AI_RELENT.every;
  // (Starved too, for what it starts: no Alloy or no Chips for AI_RELENT.dry s, with sites waiting for them. On Long haul
  // seed 11 a Warlord's four sites were Arrival City, an Airfield and a Keep, its Chips at 0 for twenty minutes, and the
  // Outpost toward the Crystal by its border never got a place.)
  const dryLong = ['alloy', 'chip'].some((g) => { const r = P.dry && P.dry[g]; return r && S.time - r[1] <= 4 && S.time - r[0] >= AI_RELENT.dry; });
  // (And with its army under half its rival's: on Long haul seed 11 an Arrival City site held 30 Alloy and 10 Chips,
  // ten warbots' worth, while a Warlord's army stood at 2 to 5 against 17 to 31.)
  const res = aiStarved(p, me, 'ore') ? R_ORE : aiStarved(p, me, 'crystal') ? R_CRYSTAL : 0;
  const behind = aiArmyOf(p) * 2 < aiArmyOf(rivalOf(p));
  P.starved = res || (dryLong ? -1 : behind ? -2 : 0);
  if (!P.starved) return;
  // Starved, a megastructure's site holding Alloy or Chips it can't finish gives them back (and no new one is started
  // meanwhile, see aiThink): in the owner's game a Deep Core site held 40 Alloy and 4 Chips while the army stood at 8.
  // (A Mandate Array's site too: kept while behind, it held the goods of an army that never came, bench of Dec 18 2026.)
  for (const b of me) if (!b.built && BDEFS[b.type].mega && ((b.stock.alloy || 0) + (b.stock.chip || 0)) > 0 && Object.keys(siteCost(b)).some((g) => (b.stock[g] || 0) + (b.inc[g] || 0) < siteCost(b)[g])) { demolish(b); break; }
  if (!res || P.homeCall > S.time) return;
  const hz = homeZone(p), most = Math.max(AI_RELENT.most, aiArmyOf(p) + 6);
  // How far each enemy fort stands from its land: one whose ring doesn't reach it would be an island in the enemy's land,
  // no road to it (the owner's save: the first Outpost it took that way held 5 Ore its Haulers could never fetch). The
  // fort holding most for the least fight is the goal; when that one is out of touch, the fort that touches its land
  // nearest the goal is taken first, a step on the way.
  const mine = [];
  for (let t = 0; t < S.W * S.H; t++) if (S.owner[t] === p && S.zone[t] === hz) mine.push(t);
  const gap = (b) => { let d = Infinity; for (const t of mine) { const e = dist2(t % S.W, (t / S.W) | 0, b.x, b.y); if (e < d) d = e; } return Math.sqrt(d); };
  const steps = [];
  let tgt = null, spot = null, need = 0, avail = 0, bs = Infinity;
  for (const b of S.buildings) {
    if (b.dead || !b.built || b.owner < 0 || isWild(b.owner) || !foes(b.owner, p) || b.type === 'lander') continue;
    const def = BDEFS[b.type];
    if (!landFort(def) || S.zone[tIdx(b.x, b.y)] !== hz || aiGraveHomeShut(b)) continue;
    const near = gap(b) <= def.terr + 3;
    let rich = 0;
    const r = def.terr;
    for (let j = b.y - r; j <= b.y + r; j++) for (let i = b.x - r; i <= b.x + r; i++) {
      if (!inMap(i, j)) continue;
      const t = tIdx(i, j);
      if (S.res[t] === res && S.amt[t] && S.owner[t] === b.owner && dist2(i, j, b.x, b.y) <= r * r) rich += S.amt[t];
    }
    const at = (near || rich >= AI_RELENT.rich) && aiFlagBy(p, b);
    if (!at) continue;
    const sp = aiSpare(p, { x: at.i, y: at.j }, 'flag');
    const g = Math.max(aiTakeNeed(b, lvl, sp.shields), lvl.threshold + Math.ceil(aiFire(aiGuards(b.owner, at.i, at.j, 2, null).filter((e) => aiDefReach(e.b)), sp.shields) - 1e-9)); // (as aiMarch sizes a march)
    if (aiBeaten(P, b, sp.n) || g > most) continue; // (not one that would take a far bigger army than it has: it raids meanwhile)
    if (near) steps.push({ b, at, g, n: sp.n });
    if (rich < AI_RELENT.rich) continue;
    const sc = g * 2 + gap(b) * 0.5 - Math.min(rich, 200) * 0.05 - (aiRetake(p, b) ? AI_RETAKE.march : 0);
    if (sc < bs) { bs = sc; tgt = b; spot = at; need = g; avail = sp.n; }
  }
  if (tgt && !steps.some((s) => s.b === tgt)) {
    let st = null, sd = Infinity;
    for (const s of steps) { const d = dist(s.b.x, s.b.y, tgt.x, tgt.y) + s.g; if (d < sd && dist(s.b.x, s.b.y, tgt.x, tgt.y) < gap(tgt)) { sd = d; st = s; } }
    if (st) { tgt = st.b; spot = st.at; need = st.g; avail = st.n; } else tgt = null;
  }
  if (!tgt) return;
  P.breakout = { id: tgt.id, until: S.time + AI_RELENT.hold, res };
  P.siegeAt = { x: tgt.x, y: tgt.y, until: S.time + 120 };
  if (avail >= need) {
    const { sent, rally, breach } = sendToRally(p, spot.i, spot.j, Math.min(avail, need + 4), true, false, true);
    if (sent && breach && breach.need > breach.shots) { recallRally(rally.id); aiWalled(P, tgt); P.breakout = null; return; }
    if (sent) {
      rally.first = aiFirstGun(tgt.owner, spot.i, spot.j);
      P.march = rally.id; P.lastMarch = P.lastAttack = S.time; P.massFor = null;
      (P.fights = P.fights || []).push({ x: tgt.x, y: tgt.y, n: sent, t: S.time, ids: rallyMembers(rally.id).map((u) => u.id) });
      P.breakout.sent = sent;
    }
    return;
  }
  // Not the army for it yet: it masses (its Outposts give up their keepers, its Foundry makes more), and a Bulwark leads.
  P.massFor = { need: need + 2, until: S.time + 240, march: true };
  P.soften = { x: tgt.x, y: tgt.y, until: S.time + 60 };
  P.shieldWant = S.time;
}

function aiRestart(p, me) {
  const P = S.players[p];
  if (me.some((b) => b.type === 'foundry' && b.built)) { P.restartT = undefined; return; }
  const cost = BDEFS.foundry.cost, have = playerGoods(p), site = me.find((b) => b.type === 'foundry' && !b.built);
  // (what lies in its crates on the ground counts too: its Haulers are bringing it in)
  const crates = {};
  for (const l of S.loot || []) if (l.dismantled === p) for (const g in l.goods) crates[g] = (crates[g] || 0) + l.goods[g];
  const got = (g) => (have[g] || 0) + (crates[g] || 0) + (site ? (site.stock[g] || 0) + (site.inc[g] || 0) : 0);
  const rates = goodRates(p), lacks = Object.keys(cost).filter((g) => got(g) < cost[g] && !(rates[g] && rates[g].made >= 1)); // (not one it's making)
  if (!lacks.length) { P.restartT = undefined; return; }
  if (P.restartT === undefined) { P.restartT = S.time; return; }
  if (S.time - P.restartT < AI_RELENT.restart) return;
  P.restartT = S.time;
  const holds = (b, c) => lacks.reduce((n, g) => n + Math.min(c[g] || 0, cost[g]), 0);
  const chain = new Set(AI_CHAIN.concat(['foundry', 'charger', 'kiln']));
  let pick = null, ps = 0;
  // (A megastructure's site too: in the owner's game a Deep Core site held 40 Alloy and 4 Chips, and no Foundry stood.)
  for (const b of me) if (!b.built && !chain.has(b.type)) { const n = holds(b, b.stock); if (n > ps) { ps = n; pick = b; } }
  if (!pick) {
    const L = getE(S.players[rivalOf(p)].lander);
    for (const b of me) {
      if (!b.built || !AI_RELENT_SCRAP.includes(b.type)) continue;
      const n = holds(b, siteCost(b)) * 100 + (L ? dist(b.x, b.y, L.x, L.y) * 0.1 : 0) + AI_RELENT_SCRAP.length - AI_RELENT_SCRAP.indexOf(b.type);
      if (n >= 100 && n > ps) { ps = n; pick = b; }
    }
  }
  if (pick) demolish(pick);
}

function aiSally(p, lvl, me, lander) {
  const P = S.players[p];
  const foeArmy = (u) => !u.dead && !u.inside && u.owner >= 0 && !isWild(u.owner) && foes(u.owner, p) && isArmy(u) && !BOTS[u.type].air && u.kh !== 1;
  if (P.sally) {
    const r = rallyById(P.sally.id), mine = r ? rallyMembers(P.sally.id) : [];
    let near = 0, close = null, cd = 64;
    if (r) for (const u of S.bots) if (foeArmy(u)) { const d = dist2(u.x, u.y, r.x, r.y); if (d <= 36) near++; if (d < cd) { cd = d; close = u; } }
    if (!r || !mine.length || S.time > P.sally.until || (!close && S.time - P.sally.at > 20) || near > mine.length * 1.2) {
      if (r) recallRally(P.sally.id);
      P.sally = null; P.sallyT = S.time + AI_RELENT.sallyGap;
    } else if (close && cd > 4) {
      // (After them as they back off, but not off its own land and out past its gates: a sally that chased a beaten band
      // home ran into the guns there.)
      const ci = Math.floor(close.x), cj = Math.floor(close.y);
      if (S.owner[tIdx(ci, cj)] === p || dist2(ci, cj, lander.x, lander.y) <= AI_RELENT.sallyR * AI_RELENT.sallyR) { r.x = ci + 0.5; r.y = cj + 0.5; }
    }
    return;
  }
  if (S.time < (P.sallyT || 0)) return;
  P.sallyT = S.time + 5;
  const core = me.filter((b) => b.built && (b.type === 'lander' || AI_CORE.includes(b.type) || b.type === 'armory' || BDEFS[b.type].charger || BDEFS[b.type].store));
  const R2 = AI_RELENT.sallyR * AI_RELENT.sallyR, C2 = AI_RELENT.core * AI_RELENT.core;
  const by = [];
  for (const u of S.bots) {
    if (!foeArmy(u)) continue;
    const tg = u.task && u.task.type === 'attack' ? getE(u.task.target) : null;
    if ((tg && tg.owner === p && core.includes(tg)) || dist2(u.x, u.y, lander.x + 0.5, lander.y + 0.5) <= R2 || core.some((b) => dist2(u.x, u.y, b.x + 0.5, b.y + 0.5) <= C2)) by.push(u);
  }
  if (by.length < 2) return;
  let first = null, fd = Infinity;
  for (const u of by) { const d = dist2(u.x, u.y, lander.x, lander.y); if (d < fd) { fd = d; first = u; } }
  const i = Math.floor(first.x), j = Math.floor(first.y);
  if (!inMap(i, j) || !walkable(tIdx(i, j)) || S.zone[tIdx(i, j)] !== homeZone(p)) return;
  // (Counted: the whole band at its gates, and whatever else stands within AI_RELENT.cluster tiles of the nearest: the
  // rest of their army close by joins the fight.)
  const K2 = AI_RELENT.cluster * AI_RELENT.cluster, foe = first.owner, at = new Set(by);
  let them = 0;
  for (const u of S.bots) if (foeArmy(u) && (at.has(u) || dist2(u.x, u.y, first.x, first.y) <= K2)) them += BOTS[u.type].shield ? 2 : BOTS[u.type].railgun ? 1.3 : 1;
  const theirGuns = aiFire(aiGuards(foe, i, j, 1, null).filter((e) => aiDefReach(e.b)), 0);
  const ourGuns = aiFire(aiGuards(p, i, j, 0, null).filter((e) => aiDefReach(e.b)), 0);
  const ours = rallyAvailable(p, i, j, 'all');
  if (ours >= 3 && ours + ourGuns >= (them + theirGuns) * AI_RELENT.edge + 1) {
    const { sent, rally } = sendToRally(p, i, j, ours, 'all', true, true);
    if (sent) { P.sally = { id: rally.id, at: S.time, until: S.time + AI_RELENT.sallyHold, n: sent }; P.lastAttack = S.time; }
    return;
  }
  // Too strong to meet: a Bulwark to lead the next one, and a raid on the besieger's supply lines while its army is here.
  if (them >= 3) {
    P.shieldWant = S.time;
    if (!P.raid && (P.nextRaid || 0) > S.time + 15) P.nextRaid = S.time + 15;
  }
}

/** From AI_RELENT.press, a Hard or Warlord rival that has made no attack, march or raid for AI_RELENT.quiet s (see aiRaid). */
function aiQuiet(p) {
  const P = S.players[p];
  return aiRelentOn(p) && S.time >= AI_RELENT.press && S.time - Math.max(P.lastAttack || 0, P.lastMarch || 0, P.lastRaidGo || 0) > AI_RELENT.quiet;
}

/** Uplinks: whether fort b's ring takes in an Uplink its owner holds. */
function holdsUplink(b) {
  const r = BDEFS[b.type].terr;
  return !!(r && b.built && !b.dead && S.uplinks && S.uplinks.some((u) => u.owner === b.owner && dist(u.x, u.y, b.x, b.y) <= r + 0.5));
}

/** A free tile right beside Uplink u (on the side toward `from`, if given) for a flag, or null. */
function besideUplink(u, from) {
  let best = null, bd = Infinity;
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const i = u.x + di, j = u.y + dj;
    if (!inMap(i, j) || !walkable(tIdx(i, j)) || S.bAt[tIdx(i, j)]) continue;
    const d = from ? dist2(i, j, from.x, from.y) : di * di + dj * dj;
    if (d < bd) { bd = d; best = { i, j }; }
  }
  return best;
}

/**
 * Uplinks: the rival plays for the Uplinks rather than the usual siege of the Command Base. It races for the free
 * ones (its Outposts head for them, see aiSearchSpot and the plan in aiThink; aiBridge crosses to one it can't walk
 * to), goes for the forts holding the others (step 5 of aiThink, its missiles and bombers), and holds its own:
 * - its forts there call on new warbots first (garrison priority High);
 * - from a little before the Uplinks come online, a band of guards on a flag beside each one (2 to 4 by difficulty),
 *   topped up, with two more for every enemy warbot jamming it, to drive them off;
 * - a Bunker right beside each one (one at a time, through the defence plan).
 */
function aiUplinks(p, lvl, counts) {
  const P = S.players[p];
  if (!S.uplinks) return;
  P.upGuards = P.upGuards || {}; P.upGuardAt = P.upGuardAt || {};
  const soon = S.time >= UPLINK.online - 90, guards = Math.max(2, Math.min(4, 8 - lvl.threshold));
  for (const u of S.uplinks) {
    const r = P.upGuards[u.id] ? rallyById(P.upGuards[u.id]) : null;
    if (u.owner !== p) { if (r) recallRally(r.id); delete P.upGuards[u.id]; continue; } // lost (or never ours): the guards come home
    for (const b of S.buildings) {
      if (b.dead || b.owner !== p || !b.built || !BDEFS[b.type].terr || b.gprio === 'high' || dist(b.x, b.y, u.x, u.y) > BDEFS[b.type].terr + 0.5) continue;
      b.gprio = 'high'; b.upHold = true;
    }
    if (!soon) continue;
    const jammers = u.jam ? S.bots.filter((w) => !w.dead && !w.inside && isArmy(w) && w.owner >= 0 && foes(w.owner, p) && dist2(w.x, w.y, u.x + 0.5, u.y + 0.5) <= 16).length : 0;
    const want = guards + jammers * 2, have = r ? rallyMembers(r.id).length : 0;
    if (have >= want || S.time - (P.upGuardAt[u.id] || -99) < (jammers ? 5 : 20)) continue;
    P.upGuardAt[u.id] = S.time;
    const E = getE(S.players[rivalOf(p)].lander);
    const spot = r ? { i: Math.floor(r.x), j: Math.floor(r.y) } : besideUplink(u, E);
    if (!spot) continue;
    const n = Math.min(want - have, rallyAvailable(p, spot.i, spot.j) - (jammers ? 0 : 1)); // (jammed: everyone it can spare)
    if (n <= 0) continue;
    const res = sendToRally(p, spot.i, spot.j, n);
    if (res.sent) P.upGuards[u.id] = res.rally.id;
  }
  // Forts that no longer hold one go back to the usual priority.
  for (const b of S.buildings) if (b.upHold && b.owner === p && !holdsUplink(b)) { b.gprio = undefined; b.upHold = false; }
  // A Bunker right beside each Uplink it holds that has no gun of ours beside it, one at a time.
  if (S.time > AI_DEFENCE_AT && !(P.defWant && S.time < P.defWant.until) && S.time - (P.upDefAt || -999) > 90) {
    const bare = S.uplinks.find((u) => u.owner === p && !S.buildings.some((b) => !b.dead && b.owner === p && ['bunker', 'minigun', 'turret', 'keep'].includes(b.type) && dist2(b.x, b.y, u.x, u.y) <= 16));
    if (bare) { P.defWant = { type: 'bunker', n: (counts.bunker || 0) + 1, until: S.time + 150, x: bare.x, y: bare.y, up: true }; P.upDefAt = S.time; }
    // High Relay: the peak held, its top gunned as well: Mortar Pits (they reach down the ledges, where an army climbs in
    // single file) and a Pulse Turret by the Uplink, at the usual prices, one at a time (aiPeakGun).
    else if (S.summit) { const g = aiPeakGun(p, counts); if (g) { P.defWant = g; P.upDefAt = S.time; } }
  }
}

/**
 * High Relay: what player p, holding the peak's Uplink, next puts on the peak's top (P.defWant, beside the Uplink: aiUplinks), or
 * null: AI_PEAK.mortars Mortar Pits, then AI_PEAK.turrets Pulse Turrets, counted on the top (within S.summit.r + 1 of its
 * middle). (Those that need War supplies only with it on: warOn.)
 */
function aiPeakGun(p, counts) {
  const Pk = S.summit, u = S.uplinks && S.uplinks[0];
  if (!Pk || !u || u.owner !== p) return null;
  const on = (type) => S.buildings.filter((b) => !b.dead && b.owner === p && b.type === type && dist(b.x, b.y, Pk.x, Pk.y) <= Pk.r + 1).length;
  for (const [type, most] of [['mortar', AI_PEAK.mortars], ['turret', AI_PEAK.turrets]]) {
    if (on(type) >= most || (BDEFS[type].war && !warOn())) continue;
    return { type, n: (counts[type] || 0) + 1, until: S.time + 150, x: u.x, y: u.y, up: true, gun: true };
  }
  return null;
}

/**
 * Uplinks: a rival is running its clock, so a band of warbots goes to stand beside the nearest Uplink it holds,
 * jamming it (once a minute at most, with warbots to spare, and not while a band is already out there).
 */
function aiJamUplink(p, foe) {
  const P = S.players[p], L = getE(P.lander);
  if (!L || S.time - (P.lastJam || -999) < 60 || (P.jamRally && rallyById(P.jamRally))) return;
  let best = null, bd = Infinity;
  for (const u of S.uplinks || []) {
    if (u.owner !== foe || u.jam) continue;
    const d = dist2(u.x, u.y, L.x, L.y);
    if (d < bd) { bd = d; best = u; }
  }
  if (!best) return;
  const spot = besideUplink(best, L);
  if (!spot) return;
  // (Five at least, and more for the defences round it: they'd stand there under its guns.)
  const sp = aiSpare(p, { x: spot.i, y: spot.j }, 'flag'), avail = sp.n;
  const guns = Math.ceil(aiFire(aiGuards(foe, spot.i, spot.j, 2, null), sp.shields) - 1e-9);
  if (aiSovereign(p)) {
    // (Sovereign: one band of twice what defends it, the foe's guns and its army within AI_SOV.jamR tiles, or none:
    // a few at a time are only fed to its guns)
    let them = 0;
    for (const u of S.bots) if (!u.dead && u.owner === foe && isArmy(u) && dist2(u.x, u.y, spot.i, spot.j) <= AI_SOV.jamR * AI_SOV.jamR) them++;
    const need = Math.max(AI_SOV.jamMin, Math.ceil(2 * (guns + them)));
    if (avail < need) { P.massFor = { need, until: S.time + 120, march: true }; P.shieldWant = S.time; return; }
    const { sent, rally } = sendToRally(p, spot.i, spot.j, Math.min(avail, need + 4), true, false, true);
    if (sent) { rally.first = aiFirstGun(foe, spot.i, spot.j); P.jamRally = rally.id; P.lastJam = S.time; }
    return;
  }
  if (avail < 5 + guns) { if (guns && avail >= 5) P.shieldWant = S.time; return; }
  const { sent, rally } = sendToRally(p, spot.i, spot.j, Math.min(8 + guns, avail - 2), true, false, true);
  if (sent) { rally.first = aiFirstGun(foe, spot.i, spot.j); P.jamRally = rally.id; P.lastJam = S.time; }
}

/** Uplinks: how far the nearest free Uplink lies past the rings of our Outposts, Keeps and Command Base (sites too), or Infinity with none free. */
function aiUplinkGap(p) {
  let gap = Infinity;
  for (const u of S.uplinks || []) {
    if (u.owner >= 0) continue;
    for (const b of S.buildings) {
      if (b.dead || b.owner !== p || !BDEFS[b.type].terr) continue;
      gap = Math.min(gap, Math.max(0, dist(u.x, u.y, b.x, b.y) - BDEFS[b.type].terr));
    }
  }
  return gap;
}

/** Domination: about how much land an Outpost at (i, j) would add (no-one's ground in its ring, a rival's at half). */
function newLandAt(p, i, j, r) {
  let n = 0;
  for (let dj = -r; dj <= r; dj += 2) for (let di = -r; di <= r; di += 2) {
    const x = i + di, y = j + dj;
    if (!inMap(x, y) || di * di + dj * dj > r * r) continue;
    const t = tIdx(x, y);
    if (S.terrain[t] !== T_GROUND || S.owner[t] === p) continue;
    n += S.owner[t] < 0 ? 4 : 2; // (every other tile each way: four tiles' worth)
  }
  return n;
}

/**
 * Train cars for the rival (the owner's rule: the rival uses what the player has, and well; TRAIN_CARS). Once its line
 * runs (P.rail, both stations up, a train on it), every AI_CARS.every s: a Troop Car on one of its trains (Pioneer and up)
 * once AI_CARS.would rides would have paid had it had one (railRideOffer checks now and then as if one were coming,
 * P.trWould: on its usual short lines they seldom do, and a car carrying no one costs the line a wagon), so its Workers ride out to far sites
 * and jobs and its marches and robots going to a far garrison ride when that's quicker (railRideOffer from workerRide,
 * sendToRally, rideHome); and a Tank Car on another (the same one if it has only one) while AI_CARS.users or more of the
 * buildings the far station serves burn or refine Crude or Fuel, or a load of Crude or Fuel waits there to go home. Each only with its cost and AI_CARS.spare to
 * spare, one at a time. Where rides would pay only at a Streamliner's speed (P.trWouldS, counted by the same check), it refits
 * one train (not an armored one, nor its Tank Car train) as a Streamliner first, then gives it the Troop Car (TRAIN_STREAM).
 */
const AI_CARS = { every: 20, would: 3, users: 2, spare: { alloy: 3, chip: 2, cement: 6 } };
function aiTrainCars(p, lander) {
  const P = S.players[p], L = P.rail;
  if (!L || S.difficulty === 'easy' || S.time < (P.carT || 0)) return;
  P.carT = S.time + AI_CARS.every;
  const a = getE(L.a), b = getE(L.b);
  if (!a || !b || a.dead || b.dead || !a.built || !b.built || L.line.some((t) => !S.rail[t])) return;
  const trains = S.bots.filter((u) => !u.dead && u.owner === p && BOTS[u.type].rail && trainAt(u, a)).sort((u, v) => u.id - v.id);
  if (!trains.length || trains.some((u) => u.carOrder || u.streamOrder)) {
    // (its robots on their way to a far garrison ride the train when that's quicker)
    if (troopTrains(p).length) { const going = S.bots.filter((u) => !u.dead && u.owner === p && isArmy(u) && !u.inside && u.task && u.task.type === 'garrison' && trainRider(u)); if (going.length >= 3) rideHome(p, going, 3); }
    return;
  }
  const can = (k) => { const C = TRAIN_CARS[k].cost, sp = spendable(p); return Object.keys(C).every((g) => (sp[g] || 0) >= C[g] + (AI_CARS.spare[g] || 0)); };
  // (A Troop Car once AI_CARS.would rides would have paid had it had one: railRideOffer's check, P.trWould.)
  if ((P.trWould || 0) >= AI_CARS.would && !trains.some((u) => u.cars && u.cars.troop)) {
    const t = trains.find((u) => !(u.cars && u.cars.tank)) || trains[0];
    if (can('troop')) { orderTrainCar(p, t, 'troop'); return; }
  } else if ((P.trWouldS || 0) >= AI_CARS.would && !trains.some((u) => u.cars && u.cars.troop)) {
    // (Rides that pay only with a Streamliner's speed, P.trWouldS: one train refitted, then its Troop Car. TRAIN_STREAM)
    const sl = trains.find((u) => u.stream);
    if (sl) { if (can('troop') && !(sl.cars && sl.cars.tank)) { orderTrainCar(p, sl, 'troop'); return; } }
    else if (trains.length >= 2 || !(trains[0].cars && trains[0].cars.tank)) {
      const t = trains.find((u) => !u.armored && !u.armorOrder && !(u.cars && u.cars.tank)) || null, sp = spendable(p);
      if (t && Object.keys(TRAIN_STREAM.cost).every((g) => (sp[g] || 0) >= TRAIN_STREAM.cost[g] + (AI_CARS.spare[g] || 0))) { orderTrainStream(p, t); return; }
    }
  }
  if (!trains.some((u) => u.cars && u.cars.tank) && trains.some((u) => !u.stream)) {
    const fs = b.home === b.id ? a : b; // (the far station: railPlan's)
    // (Only where it will carry something: two or more of the buildings the far station serves burn or refine Crude or Fuel,
    // or a load of either waits there. A Tank Car that carries nothing costs the line a wagon.)
    const near = (c) => { const d = dist(c.x, c.y, fs.x, fs.y); return d <= STATION_REACH && d <= dist(c.x, c.y, lander.x, lander.y) - STATION_NEARER && (touching(c).includes(fs) || roadLinked(c, fs)); }; // (as railPlan picks the buildings a far station serves)
    const users = S.buildings.filter((c) => !c.dead && c.owner === p && c.built && (BDEFS[c.type].charger || BDEFS[c.type].burner || (BDEFS[c.type].inp && BDEFS[c.type].inp.crude)) && near(c)).length;
    if (users >= AI_CARS.users || keepSupply(fs, 'crude') + keepSupply(fs, 'fuel') >= RAIL_MIN_LOAD) {
      const t = trains.find((u) => !(u.cars && u.cars.troop) && !u.stream) || trains.find((u) => !u.stream);
      if (can('tank')) { orderTrainCar(p, t, 'tank'); return; }
    }
  }
  if (troopTrains(p).length) { const going = S.bots.filter((u) => !u.dead && u.owner === p && isArmy(u) && !u.inside && u.task && u.task.type === 'garrison' && trainRider(u)); if (going.length >= 3) rideHome(p, going, 3); }
}

/*
 * Research for the rival (the Upgrades setting on, labOn: docs/upgrades-plan.md, phase 1). The same Lab, costs and times
 * as the player's, no bonus. From AI_LAB.from s, with a Bot Foundry and a Chip Fab built, it puts up one Research Lab
 * (a plan entry, aiThink: its site waits for Alloy and Chips like a turret's) once it holds the Lab's Cement with
 * AI_LAB.spare besides. Then every AI_LAB.every s, with the Lab built and nothing under way, it starts the next upgrade
 * in its doctrine's order (AI_LAB.order) as soon as it holds the cost (Crystal and Cement with AI_LAB.spare besides).
 * Its Alloy and Chips never lie in storage (the Foundry takes them), so short of them it saves (P.labNeed): the Foundry
 * rests and the Chip Fab makes up to the cost (and the Ammo Plant rests, with a little Ammo by), for AI_LAB.rest s at
 * most; the Foundry only with AI_LAB.army warbots or more and AI_LAB.ahead times its rival's (phase 4: resting while merely level
 * with it, its army stalled and Full games turned into draws). Not paid for by then, it waits AI_LAB.wait s and tries again. Its Lab is
 * staffed as the player's is: a Worker goes in while research is under way. Never while it is losing ground or
 * starving (aiLabCalm), and not on Easy (the plain rules).
 *   Steward (balanced): economy and army in turn. Warden (turtle): Sentry Optics for its turrets (not on Full, where it
 *   is the Refit Works' Defences Mk II: labTechs; the rival's refits are phase 4), then Nanite Repair.
 *   Herald (rusher): Turbo Motors, Nanite Repair. Salvager (raider): Turbo Motors, Long-life Cells. Architect (tycoon):
 *   Power Tools, Cargo Racks, Rapid Paving.
 */
const AI_LAB = {
  from: 360, every: 15, rest: 150, wait: 150, army: 8, ahead: 1.25, spare: { crystal: 4, cement: 6 },
  // (Dec 10 2026: the economic doctrines rest their Foundry for research when merely level with their rival)
  aheadBy: { tycoon: 1.0 },
  order: {
    balanced: ['tools', 'motors', 'cargo', 'nanites', 'paving', 'sentry', 'cells'],
    turtle: ['sentry', 'nanites', 'tools', 'cargo', 'paving', 'motors', 'cells'],
    rusher: ['motors', 'nanites', 'tools', 'cargo', 'paving', 'cells', 'sentry'],
    raider: ['motors', 'cells', 'tools', 'cargo', 'nanites', 'paving', 'sentry'],
    tycoon: ['tools', 'cargo', 'paving', 'cells', 'nanites', 'motors', 'sentry'],
  },
};
/** Does rival p have cost C in storage, with AI_LAB.spare besides? */
function aiLabCan(p, C) { const sp = spendable(p); return Object.keys(C).every((g) => (sp[g] || 0) >= C[g] + (AI_LAB.spare[g] || 0)); }
/** Is rival p settled enough to spend on research: not starved (aiBreakout), not short of Fuel, not under attack at home, and its army not under half its rival's? */
function aiLabCalm(p) {
  const P = S.players[p], r = rivalOf(p);
  if (P.starved || P.fuelShort || P.homeCall > S.time) return false;
  return !(warOn() && r >= 0 && foes(r, p) && aiArmyOf(p) * 2 < aiArmyOf(r));
}
/** Does rival p want its Research Lab put up now? (aiThink adds it to the plan.) */
function aiLabWant(p, me) {
  if (!labOn() || S.difficulty === 'easy' || S.time < AI_LAB.from || me.some((b) => b.type === 'lab')) return false;
  if (!me.some((b) => b.type === 'foundry' && b.built) || !me.some((b) => b.type === 'fab' && b.built)) return false;
  return aiLabCalm(p) && aiLabCan(p, { cement: BDEFS.lab.cost.cement });
}
/** What rival p is saving Alloy and Chips for now: its research's cost (P.labNeed) or its refit's (P.refitNeed), or null. One at a time. */
function aiUpNeed(p) {
  const P = S.players[p];
  if (P.labNeed && TECHS[P.labNeed.k] && S.time - P.labNeed.t < AI_LAB.rest) return TECHS[P.labNeed.k].cost;
  if (P.refitNeed && REFITS[P.refitNeed.k] && S.time - P.refitNeed.t < AI_LAB.rest) { const t = REFITS[P.refitNeed.k].mk[refitLv(p, P.refitNeed.k)]; return t ? t.cost : null; }
  return null;
}
/** Is rival p saving Alloy and Chips for an upgrade or a refit now (aiUpNeed)? With `army` given: may its Foundry rest for it (aiThink)? */
function aiLabSaving(p, army) {
  const r = rivalOf(p);
  if (!aiUpNeed(p) || !aiLabCalm(p)) return false;
  return army === undefined || army >= Math.max(AI_LAB.army, (r >= 0 && foes(r, p) ? aiArmyOf(r) : 0) * (AI_LAB.aheadBy[S.players[p].style] ?? AI_LAB.ahead));
}
/** The rival's research: the next upgrade in its doctrine's order, when it holds the cost (or saving for it: P.labNeed). */
function aiResearch(p, me) {
  const P = S.players[p];
  if (!labOn() || S.difficulty === 'easy' || P.research) { P.labNeed = null; return; }
  if (S.time < (P.labT || 0)) return;
  P.labT = S.time + AI_LAB.every;
  const k = me.some((b) => b.type === 'lab' && b.built) && aiLabCalm(p) && (AI_LAB.order[P.style] || AI_LAB.order.balanced).find((t) => !tech(p, t) && labTechs().includes(t)); // (Sentry Optics is the Works' with Upgrades on Full: skipped)
  if (!k) { P.labNeed = null; return; }
  if (!P.labNeed && P.refitNeed && aiUpNeed(p)) return; // (saving for a refit: that first, one at a time)
  if (aiLabCan(p, TECHS[k].cost)) { P.labNeed = null; startResearch(p, k); return; }
  if (P.labNeed && S.time - P.labNeed.t >= AI_LAB.rest) { P.labNeed = null; P.labT = S.time + AI_LAB.wait; return; } // (not paid for in time: later)
  if (!P.labNeed || P.labNeed.k !== k) P.labNeed = { k, t: S.time };
}

/*
 * Refits for the rival (Upgrades on Full, refitOn: docs/upgrades-plan.md, phase 4). The same Refit Works, costs, times
 * and one-at-a-time queue as the player's, no bonus. From AI_REFIT.from s, with a Bot Foundry and a Chip Fab built, it
 * puts up one Refit Works (a plan entry like its Lab's: aiWorksWant) once it holds the Works' Cement with AI_LAB.spare
 * besides; an Architect only once its Lab stands (its research comes first). Then every AI_REFIT.every s, with the Works
 * built, nothing under way and no research being saved for, it refits the next kind it wants (aiRefitPick), paid like
 * research (aiLabCan; short of Alloy or Chips it saves for it the same way, P.refitNeed, AI_LAB.rest s at most).
 * Never while it is losing ground: not starved, short of Fuel or called home (aiLabCalm), and its army at least
 * AI_REFIT.army and no less than AI_REFIT.even of its rival's. Not on Easy.
 * Which kind: only kinds it fields (AI_REFIT.fields: that many of the kind out, or defences standing), the next tier of
 * the first in its doctrine's list (AI_REFIT.order: a kind listed n times is wanted up to Mk n+1) that it fields, after
 * the counters: against a Bulwark clump (aiBlob) its Arc Casters, then its Railgunners; against aircraft (a foe's
 * Vulcan Bomber or Airfield) its defences. The Herald refits Warbots, the Salvager Skirmishers, the Warden defences, the
 * Architect its logistics (Haulers, trucks, trains, Workers), the Steward army and colony in turn.
 */
const AI_REFIT = {
  from: 420, every: 15, army: 6, even: 0.75,
  fields: { warbot: 4, bulwark: 2, torch: 2, skirmisher: 2, arccaster: 2, railgunner: 2, worker: 1, hauler: 4, truck: 2, train: 1, air: 1, ship: 1, defence: 3 },
  order: {
    rusher: ['warbot', 'warbot', 'skirmisher', 'warbot', 'arccaster', 'torch', 'bulwark', 'skirmisher', 'arccaster', 'torch', 'bulwark'],
    raider: ['skirmisher', 'skirmisher', 'warbot', 'arccaster', 'warbot', 'torch', 'arccaster', 'bulwark', 'torch'],
    turtle: ['defence', 'railgunner', 'defence', 'warbot', 'railgunner', 'bulwark', 'warbot', 'arccaster', 'bulwark'],
    tycoon: ['hauler', 'truck', 'train', 'worker', 'warbot', 'hauler', 'train', 'ship', 'air', 'truck', 'warbot', 'defence'],
    balanced: ['warbot', 'hauler', 'warbot', 'defence', 'skirmisher', 'train', 'arccaster', 'truck', 'railgunner', 'worker', 'defence', 'warbot'],
  },
};
/** Does rival p want its Refit Works put up now? (aiThink adds it to the plan.) */
function aiWorksWant(p, me) {
  if (!refitOn() || S.mission || S.difficulty === 'easy' || S.time < AI_REFIT.from || me.some((b) => b.type === 'works')) return false;
  if (!me.some((b) => b.type === 'foundry' && b.built) || !me.some((b) => b.type === 'fab' && b.built)) return false;
  if (S.players[p].style === 'tycoon' && !me.some((b) => b.type === 'lab' && b.built)) return false; // (the Architect: its Lab first)
  return aiRefitCalm(p) && aiLabCan(p, { cement: BDEFS.works.cost.cement });
}
/** Is rival p holding its ground well enough to refit: settled (aiLabCalm), with an army out of AI_REFIT.army and no less than AI_REFIT.even of its rival's? */
function aiRefitCalm(p) {
  if (!aiLabCalm(p)) return false;
  const r = rivalOf(p), army = aiArmyOf(p);
  return army >= AI_REFIT.army && !(warOn() && r >= 0 && foes(r, p) && army < AI_REFIT.even * aiArmyOf(r));
}
/** How many of each refit kind rival p fields: its robots by kind (REFIT_OF), and its defences standing. */
function aiRefitFielded(p) {
  const n = {};
  for (const u of S.bots) if (!u.dead && u.owner === p && REFIT_OF[u.type]) n[REFIT_OF[u.type]] = (n[REFIT_OF[u.type]] || 0) + 1;
  for (const b of S.buildings) if (!b.dead && b.owner === p && b.built && DEFENCE_TYPES.has(b.type) && b.type !== 'wall' && b.type !== 'gate') n.defence = (n.defence || 0) + 1;
  return n;
}
/** The refit kind rival p wants next (the counters, then its doctrine's list), or null. */
function aiRefitPick(p) {
  const P = S.players[p], has = aiRefitFielded(p), r = rivalOf(p);
  const ok = (k, upTo) => refitShown(k) && (has[k] || 0) >= AI_REFIT.fields[k] && refitLv(p, k) < Math.min(upTo, REFITS[k].mk.length);
  if (r >= 0 && foes(r, p)) {
    if (aiBlob(r)) { const c = ['arccaster', 'railgunner'].find((k) => ok(k, 2)); if (c) return c; } // (a Bulwark clump: what breaks it)
    if (S.bots.some((u) => !u.dead && u.owner === r && u.type === 'bomber') || S.buildings.some((b) => !b.dead && b.owner === r && b.type === 'airfield')) { if (ok('defence', 2)) return 'defence'; } // (aircraft: its guns)
  }
  const seen = {};
  for (const k of AI_REFIT.order[P.style] || AI_REFIT.order.balanced) { seen[k] = (seen[k] || 0) + 1; if (ok(k, seen[k])) return k; }
  return null;
}
/** The rival's refits: the kind aiRefitPick names, when it holds the cost (or saving for it: P.refitNeed). */
function aiRefit(p, me) {
  const P = S.players[p];
  if (!refitOn() || S.mission || S.difficulty === 'easy' || P.refit) { P.refitNeed = null; return; } // (no rival refits in a mission: the Works is the player's lesson there)
  if (S.time < (P.refitT || 0)) return;
  P.refitT = S.time + AI_REFIT.every;
  const k = me.some((b) => b.type === 'works' && b.built) && aiRefitCalm(p) && aiRefitPick(p);
  if (!k) { P.refitNeed = null; return; }
  if (!P.refitNeed && P.labNeed && aiUpNeed(p)) return; // (saving for research: that first, one at a time)
  if (aiLabCan(p, REFITS[k].mk[refitLv(p, k)].cost)) { P.refitNeed = null; startRefit(p, k); return; }
  if (P.refitNeed && S.time - P.refitNeed.t >= AI_LAB.rest) { P.refitNeed = null; P.refitT = S.time + AI_LAB.wait; return; } // (not paid for in time: later)
  if (!P.refitNeed || P.refitNeed.k !== k) P.refitNeed = { k, t: S.time };
}

/*
 * The logistics upgrades the rival had skipped (docs/upgrades-plan.md, phase 4), where it already runs the vehicles they
 * help: once its railway runs (P.rail, both stations up, a train on it), every AI_LOGI.every s, a container yard on each
 * of its two stations (CONTAINER: a crane lifts its trains' boxes) with the yard's cost and AI_LOGI.spare in storage, then
 * a Long Train refit for each of its trains that is not a Streamliner (TRAIN_LONG: twice the goods), ordered with its
 * Crystal and Cement and AI_LOGI.spare in hand (the train's yard takes the rest as it comes, as for a player's order),
 * one at a time, and only while it holds its ground (aiRefitCalm). Not on Easy. (`noYards`: colonies that buy no yards,
 * none in a game; only the Warlord bench fills it, BENCH_RIVAL_YARDS=0, to measure what the yards are worth.)
 */
const AI_LOGI = { every: 30, from: 900, spare: { cement: 6, alloy: 2, crystal: 4 }, noYards: [] };
function aiFreightUps(p) {
  const P = S.players[p], L = P.rail;
  if (!L || S.difficulty === 'easy' || !warOn() || S.time < AI_LOGI.from || S.time < (P.logiT || 0)) return;
  P.logiT = S.time + AI_LOGI.every;
  const a = getE(L.a), b = getE(L.b);
  if (!a || !b || a.dead || b.dead || !a.built || !b.built || a.owner !== p || b.owner !== p) return;
  const trains = S.bots.filter((u) => !u.dead && u.owner === p && BOTS[u.type].rail);
  if (!trains.length || !aiRefitCalm(p)) return;
  const have = playerGoods(p), spare = (C) => Object.keys(C).every((g) => (have[g] || 0) >= C[g] + (AI_LOGI.spare[g] || 0));
  const st = !AI_LOGI.noYards.includes(p) && [a, b].find((s) => !s.cy && yardFits(s));
  if (st) { if (spare(CONTAINER.cost)) orderYard(p, st); return; }
  if (trains.some((u) => u.longOrder || u.armorOrder || u.carOrder || u.streamOrder || u.strip)) return;
  const t = trains.find((u) => !u.long && !u.stream);
  const C = trainUpCost('long', p);
  if (t && spare({ crystal: C.crystal || 0, cement: C.cement || 0 })) orderTrainLong(p, t);
}

function aiArmorTrains(p) {
  const P = S.players[p];
  if (!warOn() || S.time < (P.armorCheckAt || 0)) return;
  P.armorCheckAt = S.time + 25;
  const trains = S.bots.filter((u) => !u.dead && u.owner === p && BOTS[u.type].rail);
  if (!trains.length || trains.some((u) => u.armorOrder)) return;
  const t = trains.find((u) => !u.armored && !u.stream && !u.streamOrder); // (a Streamliner takes no armor: TRAIN_STREAM)
  if (!t) return;
  const have = playerGoods(p), spare = trains.some((u) => u.hp < u.maxHp) ? 1 : 3;
  for (const g in TRAIN_ARMOR.cost) if ((have[g] || 0) < TRAIN_ARMOR.cost[g] * spare + (g === 'alloy' ? 10 : 4)) return;
  orderTrainArmor(p, t);
}

/*
 * The Great Uplink (GUP), with its win on: the Steward's main project (aiMegaMain), from AI_MEGA.gupAt s once its economy
 * runs (a Bot Foundry, and aiGupFunds; its site then has its goods first), near its Command Base on the side away from its
 * rival (the safe choice), its GUP.gens Generators going down beside its site at once. It begins the transmission once it may
 * (gupBlocked: 25 minutes in, all three Generators fed) with an army of AI_MEGA.gupGuard at home to guard it.
 */
function aiGup(p, me, lander, canBuild) {
  if (!gupWinOn() || !lander) return;
  const P = S.players[p], g = me.find((b) => BDEFS[b.type].gup);
  if (g) {
    if (!g.built && !g.prio) { g.prio = 'high'; g.sitePrio = 1; }
    // Its Generators go down with it, all three at once, their goods first (a Generator is cheap: it waits only for those),
    // and again as any is lost.
    const gens = me.filter((b) => b.type === 'generator' && footDist(g, b.x + 0.5, b.y + 0.5) <= GUP.reach + 0.5), have = playerGoods(p), c = BDEFS.generator.cost;
    if (gens.length < GUP.gens && canBuild && have.cement >= c.cement && have.alloy >= c.alloy && S.time - (P.gupLook ?? -999) >= AI_MEGA.look / 4) {
      P.gupLook = S.time;
      const spot = aiMegaSpot(p, 'generator', [g], GUP.reach, lander, 0);
      const r = spot && placeSite(p, 'generator', spot[0], spot[1]);
      if (r && r.ok) { r.building.prio = 'high'; r.building.sitePrio = 1; }
    }
    if (g.built && !g.gOn && !gupBlocked(g) && aiArmyNear(p, g, 14) >= AI_MEGA.gupGuard) gupBegin(g);
    return;
  }
  if (aiMegaMain(p) !== 'gup' || !canBuild || S.time < AI_MEGA.gupAt) return;
  if (megaBlocked(p, 'gup') || !aiMegaRoom(p, 'main') || !me.some((b) => b.built && BDEFS[b.type].bots) || !aiGupFunds(p)) return;
  if (S.time - (P.gupLook ?? -999) < AI_MEGA.look) return;
  P.gupLook = S.time;
  const spot = aiMegaSpot(p, 'gup', [lander], 10, lander, -1);
  const r = spot && placeSite(p, 'gup', spot[0], spot[1]);
  if (r && r.ok) { P.gupAt = Math.round(S.time); r.building.prio = 'high'; r.building.sitePrio = 1; }
}

/*
 * The Mandate Array (MANDATE): a Sovereign rival (aiMandateOn: MANDATE.ai, Sovereign only since the owner's call of Dec 18
 * 2026), MANDATE.aiAt s into a game, with a colony it could take and the goods in hand (aiMandateFunds), puts one up by
 * its Command Base on the side away from its rival, its Generators beside it as the Great Uplink's go, and MANDATE.aiGuns
 * Pulse Turrets by it once it stands; it never counts against its two megastructures. Its target is its rival (rivalOf:
 * Sovereign's land leader in a free-for-all, the opponent in a 1v1), else the colony with the most warbots it could take.
 * Built, with MANDATE.aiGuard armed warbots by it and the upkeep for a lock and a few minutes' hold in store, it locks on;
 * a foe's warbot jamming it calls its spare army home to the Array (aiMandateGuard). It lets a hold go only by running dry.
 */
function aiMandateOn(p) {
  const a = MANDATE.ai;
  if (!a) return false;
  return a === true ? diffAtLeast('warlord') : a === 'sovereign' ? aiSovereign(p) : diffAtLeast(a);
}
function aiMandateTarget(p) {
  const r = rivalOf(p);
  if (r >= 0 && !mandateWhyNot(null, r, p)) return r;
  let best = -1, bs = -Infinity;
  for (const Q of S.players) {
    if (mandateWhyNot(null, Q.id, p)) continue;
    const sc = aiArmyOf(Q.id) + (mandatePerson(Q.id) ? 0 : 10);
    if (sc > bs) { bs = sc; best = Q.id; }
  }
  return best;
}
// (half its Cement and Crystal in hand; its Alloy and Chips come as made, first: its site is on high, as the Great Uplink's.
// Asking for 20 Chips in hand it never started one: a Warlord's Foundry takes every Chip as it's made.)
function aiMandateFunds(p) { const have = playerGoods(p), c = BDEFS.mandate.cost; return have.cement >= c.cement / 2 && have.crystal >= c.crystal / 2 && have.alloy >= 2; }
/**
 * Does rival p's Bot Foundry rest for its Mandate Array? While its site lacks Chips the store doesn't cover; while the Array stands ready, locks or holds and the
 * Chips or Crystal in store are under AI_MANDATE_KEEP (it would starve the lock, or the hold would break), so the Chip
 * Fabs' output piles up for it.
 */
const AI_MANDATE_KEEP = { chip: 8, crystal: 16 };
/** Is rival p's army ahead of its Mandate target's (MANDATE.aiGuard twice over at least)? It starts one only then, and only then rests its Foundry for the site's Chips (a bench of Dec 18 2026: resting it while behind, two Sovereigns' armies stalled at 15 to 25 while the owner's grew back to 36). */
function aiMandateAhead(p) { const t = aiMandateTarget(p); return t >= 0 && aiArmyOf(p) >= Math.max(MANDATE.aiGuard * 2, aiArmyOf(t)); }
function aiMandateRest(p) {
  if (!aiMandateOn(p)) return false;
  // (its site short of Chips: the Foundry rests until those in store cover what the site still lacks)
  const site = S.buildings.find((b) => !b.dead && b.owner === p && !b.built && BDEFS[b.type].mandate);
  if (site) { const need = (siteCost(site).chip || 0) - (site.stock.chip || 0) - (site.inc.chip || 0); return need > 0 && (spendable(p).chip || 0) < need && aiMandateAhead(p); }
  const a = S.buildings.find((b) => !b.dead && b.owner === p && b.built && BDEFS[b.type].mandate);
  if (!a || megaDark(a) || ((a.mnTo ?? -1) < 0 && (a.mnHold ?? -1) < 0 && (mandateBlocked(a) || aiMandateTarget(p) < 0))) return false;
  const sp = spendable(p);
  return (sp.chip || 0) < AI_MANDATE_KEEP.chip || (sp.crystal || 0) < AI_MANDATE_KEEP.crystal;
}
/** A foe's warbot jams rival p's Mandate Array a while it locks or holds: its spare army, garrisons too, to a flag by it, every 30 s while none of its bands is on the way. */
function aiMandateGuard(p, a) {
  const P = S.players[p];
  if (((a.mnTo ?? -1) < 0 && (a.mnHold ?? -1) < 0) || !mandateJammer(a)) return;
  if (S.time - (P.mnGuardT ?? -999) < 30 || (P.mnGuardRally && rallyById(P.mnGuardRally) && rallyMembers(P.mnGuardRally).length)) return;
  const c = bCentre(a), L = getE(P.lander) || a;
  let spot = null, bd = Infinity;
  for (let j = a.y - 2; j < a.y + 5; j++) for (let i = a.x - 2; i < a.x + 5; i++) {
    if (!inMap(i, j) || !walkable(tIdx(i, j)) || S.bAt[tIdx(i, j)] || footDist(a, i + 0.5, j + 0.5) > MANDATE.jam - 0.6) continue;
    const d = dist2(i, j, L.x, L.y);
    if (d < bd) { bd = d; spot = { i, j }; }
  }
  if (!spot) spot = { i: Math.floor(c.x), j: Math.floor(c.y) };
  const avail = aiSpare(p, { x: spot.i, y: spot.j }, 'storm').n;
  if (avail < 2) return;
  const { sent, rally } = sendToRally(p, spot.i, spot.j, Math.min(30, avail), 'all', false, true);
  P.mnGuardT = S.time;
  if (sent && rally) P.mnGuardRally = rally.id;
}
function aiMandate(p, me, lander, canBuild) {
  if (!lander || S.mode === 'colony' || S.mission || !aiMandateOn(p)) return; // (Sovereign's own: MANDATE.ai)
  const P = S.players[p], a = me.find((b) => BDEFS[b.type].mandate);
  if (a) {
    if (!a.built && !a.prio) { a.prio = 'high'; a.sitePrio = 1; }
    const have = playerGoods(p);
    const gens = me.filter((b) => b.type === 'generator' && footDist(a, b.x + 0.5, b.y + 0.5) <= MANDATE.reach + 0.5), c = BDEFS.generator.cost;
    if (gens.length < MANDATE.gens && canBuild && have.cement >= c.cement && have.alloy >= c.alloy && S.time - (P.mnLook ?? -999) >= AI_MEGA.look / 4) {
      P.mnLook = S.time;
      const spot = aiMegaSpot(p, 'generator', [a], MANDATE.reach, lander, 0);
      const r = spot && placeSite(p, 'generator', spot[0], spot[1]);
      if (r && r.ok) { r.building.prio = 'high'; r.building.sitePrio = 1; }
    } else if (a.built && gens.length >= MANDATE.gens && S.time - (P.mnGunLook ?? -999) >= AI_MEGA.look) {
      // (its guns: MANDATE.aiGuns Pulse Turrets within a few tiles, toward its rival)
      P.mnGunLook = S.time;
      const t = BDEFS.turret.cost, guns = me.filter((b) => b.type === 'turret' && footDist(a, b.x + 0.5, b.y + 0.5) <= MANDATE.reach + 1);
      if (guns.length < MANDATE.aiGuns && have.cement >= t.cement + 4 && have.alloy >= t.alloy + 4) {
        const spot = aiMegaSpot(p, 'turret', [a], MANDATE.reach, lander, 1);
        const r = spot && placeSite(p, 'turret', spot[0], spot[1]);
        if (r && r.ok) r.building.prio = 'high';
      }
    }
    if (a.built) aiMandateGuard(p, a);
    if (a.built && (a.mnTo ?? -1) < 0 && (a.mnHold ?? -1) < 0 && !mandateBlocked(a) && aiArmyNear(p, a, 14) >= MANDATE.aiGuard) {
      const t = aiMandateTarget(p), sp = spendable(p);
      // (a few minutes' upkeep in store first, the Foundry resting for it: aiMandateRest; a lock that runs dry only runs back)
      if (t >= 0 && (sp.crystal || 0) >= AI_MANDATE_KEEP.crystal && (sp.chip || 0) >= AI_MANDATE_KEEP.chip) mandateAim(a, t);
    }
    return;
  }
  if (!megaOn() || !canBuild || S.time < MANDATE.aiAt || megaBlocked(p, 'mandate') || aiBan(p, 'mandate')) return;
  if (!aiMandateAhead(p) || !me.some((b) => b.built && BDEFS[b.type].bots) || !aiMandateFunds(p)) return;
  if (S.time - (P.mnLook ?? -999) < AI_MEGA.look) return;
  P.mnLook = S.time;
  const spot = aiMegaSpot(p, 'mandate', [lander], 10, lander, -1);
  const r = spot && placeSite(p, 'mandate', spot[0], spot[1]);
  if (r && r.ok) { r.building.prio = 'high'; r.building.sitePrio = 1; }
}

/** A foe's Mandate Array locking onto p or a colony on p's side, or holding one on p's side (not p: held, p has no army): the one furthest along. */
function aiMandateFoe(p) {
  let best = null;
  for (const b of S.buildings) {
    if (b.dead || !b.built || !BDEFS[b.type].mandate || b.owner < 0 || !foes(b.owner, p)) continue;
    const to = (b.mnTo ?? -1) >= 0 ? b.mnTo : -1, held = (b.mnHold ?? -1) >= 0 ? b.mnHold : -1;
    if (!((to >= 0 && (to === p || allies(to, p))) || (held >= 0 && held !== p && S.players[held] && !S.players[held].out && teamOf(held) !== teamOf(p) && (S.teams ? S.teams[held] === S.teams[p] : false)))) continue;
    if (!best || (b.mnT || 0) > (best.mnT || 0)) best = b;
  }
  return best;
}

/** Has rival p the bulk goods for the Great Uplink in hand (half its Cement and Crystal; its Alloy and Chips come as made, first)? */
function aiGupFunds(p) { const have = playerGoods(p), c = BDEFS.gup.cost; return have.cement >= c.cement / 2 && have.crystal >= c.crystal / 2 && have.alloy >= 2; }

/** How many of p's armed warbots stand (or are garrisoned) within r tiles of building b. */
function aiArmyNear(p, b, r) {
  let n = 0;
  for (const u of S.bots) if (!u.dead && u.owner === p && isArmy(u) && botArmed(u) && footDist(b, u.x, u.y) <= r) n++;
  return n;
}

/**
 * A foe's Great Uplink b is transmitting: rival p sends everything it can spare, its garrisons too (as for a storm), up
 * to 30, to a flag within GUP.jam tiles of its square (on the side toward p's base) to jam it, every AI_MEGA.gupJam s
 * while none of its bands is there or on the way.
 */
function aiJamGup(p, b) {
  const P = S.players[p], L = getE(P.lander);
  if (!L || S.time - (P.gupJamT || -999) < AI_MEGA.gupJam || (P.gupRally && rallyById(P.gupRally))) return;
  let spot = null, bd = Infinity;
  const F = BDEFS[b.type].foot || 1;
  for (let j = b.y - 2; j < b.y + F + 2; j++) for (let i = b.x - 2; i < b.x + F + 2; i++) {
    if (!inMap(i, j) || !walkable(tIdx(i, j)) || S.bAt[tIdx(i, j)] || footDist(b, i + 0.5, j + 0.5) > GUP.jam - 0.6) continue;
    const d = dist2(i, j, L.x, L.y);
    if (d < bd) { bd = d; spot = { i, j }; }
  }
  if (!spot) return;
  // (All in: a transmission ends the game, so every garrison sends what it can, as for a storm; a band at a time
  // only fed the guard round it.)
  const sp = aiSpare(p, { x: spot.i, y: spot.j }, 'storm'), avail = sp.n;
  if (avail < 4) return;
  const { sent, rally } = sendToRally(p, spot.i, spot.j, Math.min(30, avail), 'all', false, true);
  if (sent) { rally.first = aiFirstGun(b.owner, spot.i, spot.j) || b.id; P.gupRally = rally.id; P.gupJamT = S.time; }
}

/* ------------------------------------------------------------------ commands from a teammate (orders.js: allyCmd) */
/*
 * A person in a team game commands their computer ally (the Ally panel): Attack here, Defend this area, Help me, Hold
 * back, Ask for goods, or back to its own plan. What it's doing for them is kept on the ally (P.allyCmd: `atk`, an
 * attack or Help me under way; `def`, ground held; `hold`, its army kept home; with the person who asked, `by`, and
 * its rally flag, `rid`), and goods on their way in S.allyRuns (by truck) and S.allyShips (by air); all are in hashState
 * and a save. It acts at once
 * (an order runs on every device at the same tick) and answers in its own voice; aiAllyCmds keeps it up as it thinks.
 */

/** The computer allies of player p that take its commands: `to`, or all of them (-1). */
function allyCmdTargets(p, to) {
  const out = [];
  for (const P of S.players) if (P.ai && !P.out && !P.absent && !isWild(P.id) && allies(p, P.id) && (to < 0 || P.id === to)) out.push(P.id);
  return out;
}
/** Ally q tells player `to` (in its voice, on their device): ALLY_SAYS[key] with {n}, {g}, {b}, {who} filled in. */
function allySay(q, to, key, x, y, fill) {
  let t = ALLY_SAYS[key] || key;
  for (const k in fill || {}) t = t.split('{' + k + '}').join(fill[k]);
  const plain = ALLY_PLAIN[key];
  postMsg(to, plain ? t : `${callsign(q)}: “${t}”`, x, y, plain || 'voice');
}
/** A tile beside (i, j) ally q's warbots can walk to and stand on (its home ground's area), or null. */
function allySpot(q, i, j) {
  const z = homeZone(q);
  for (let r = 0; r <= ALLY_CMD.reach; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r || !inMap(i + di, j + dj)) continue;
    const t = tIdx(i + di, j + dj);
    if (walkable(t) && !S.bAt[t] && S.zone[t] === z) return { i: i + di, j: j + dj };
  }
  return null;
}
/** Where Help me sends them: player p's warbots in a fight (the one nearest its Command Base), else its base. */
function allyHelpSpot(p) {
  const L = getE(S.players[p].lander);
  let best = null, bd = Infinity;
  for (const u of S.bots) {
    if (u.dead || u.owner !== p || u.inside || !u.fight || !isArmy(u)) continue;
    const d = L ? dist2(u.x, u.y, L.x, L.y) : 0;
    if (d < bd) { bd = d; best = u; }
  }
  if (best) return { i: Math.floor(best.x), j: Math.floor(best.y) };
  return L && !L.dead && L.owner === p ? { i: L.x, j: L.y } : null;
}
/** Ally q stops what it was doing for someone (slot 'atk', 'def' or 'hold'): its flag comes down, and it says `key`. */
function allyEnd(q, slot, key) {
  const C = S.players[q].allyCmd, c = C && C[slot];
  if (!c) return;
  if (c.rid && rallyById(c.rid)) recallRally(c.rid);
  delete C[slot];
  if (key) allySay(q, c.by, key, c.x, c.y);
}
/** Is computer player p holding its army back (a teammate's Hold back)? */
function allyHeld(p) { const C = S.players[p].allyCmd; return !!(C && C.hold && S.time < C.hold.until); }

/**
 * Computer ally q carries out player p's command `kind` (spot (i, j), target `tid`, good `g`): '' if it does, else
 * why not (it says so too).
 */
function allyCommand(q, p, kind, i, j, tid, g) {
  const P = S.players[q], C = P.allyCmd || (P.allyCmd = {}), L = getE(P.lander);
  const no = (key, fill) => { allySay(q, p, key, i >= 0 ? i + 0.5 : undefined, j >= 0 ? j + 0.5 : undefined, fill); return ALLY_SAYS[key].replace('{g}', fill && fill.g || ''); };
  if (!L || L.dead || L.owner !== q) return no('noArmy');
  if (kind === 'cancel') { allyEnd(q, 'atk'); allyEnd(q, 'def'); allyEnd(q, 'hold'); allySay(q, p, 'cancel'); return ''; }
  if (kind === 'hold') {
    allyEnd(q, 'atk');
    // Its own marches, raids and storms come home (not ground it holds for someone, nor a counter to a raid).
    for (const r of S.rallies.slice()) if (r.owner === q && !(C.def && C.def.rid === r.id) && !(P.counters || []).some((c) => c.mine === r.id)) recallRally(r.id);
    C.hold = { by: p, until: S.time + ALLY_CMD.holdFor };
    allySay(q, p, 'hold', L.x + 0.5, L.y + 0.5);
    return '';
  }
  if (kind === 'goods') {
    const name = GOOD[g].name.toLowerCase(), have = spendable(q)[g] || 0;
    const n = Math.min(ALLY_CMD.goodsMax, Math.floor((have - ALLY_CMD.keep) * ALLY_CMD.goodsShare));
    if (n < ALLY_CMD.goodsMin) return no('noGoods', { g: name });
    if (S.time < (P.allyGoodsAt || -1e9) + ALLY_CMD.goodsEvery) return no('wait');
    // By truck when a road joins one of its stores to one of yours (allyRoute), else by air (the old way, slower).
    const way = allyRoute(q, p, g, L);
    if (!way.dst) return no('noStore');
    takeGood(q, g, n);
    P.allyGoodsAt = S.time;
    const fill = { n, g: goodN(g, n).toLowerCase(), b: BDEFS[way.dst.type].name };
    if (way.src) {
      const R = { id: S.nextId++, from: q, to: p, g, n, left: n, got: 0, lost: 0, src: way.src.id, dst: way.dst.id, t0: S.time, at: S.time, fail: 0, vs: [] };
      (S.allyRuns || (S.allyRuns = [])).push(R);
      allyRunRecruit(R);
      allySay(q, p, R.vs.length ? 'goodsTruck' : 'goodsWait', way.dst.x, way.dst.y, fill);
    } else {
      allyAir(q, p, g, n, L.x + 0.5, L.y + 0.5, way.dst);
      allySay(q, p, way.join ? 'goodsJoin' : 'goodsAir', way.dst.x, way.dst.y, fill);
    }
    return '';
  }
  if (kind === 'help') { const h = allyHelpSpot(p); if (!h) return no('noGround'); i = h.i; j = h.j; }
  const s = allySpot(q, i, j);
  if (!s) return no('noGround');
  const avail = rallyAvailable(q, s.i, s.j, true);
  if (avail < ALLY_CMD.min) return no('noArmy');
  const slot = kind === 'defend' ? 'def' : 'atk';
  allyEnd(q, slot);
  const want = kind === 'defend' ? clamp(Math.ceil(avail * ALLY_CMD.defendShare), ALLY_CMD.min, ALLY_CMD.defendMax) : Math.min(avail, ALLY_CMD.send);
  const { sent, rally } = sendToRally(q, s.i, s.j, want, true, kind === 'help', true);
  if (!sent) return no('noArmy');
  rally.ally = p;
  const t = tid ? getE(tid) : null;
  if (t && !t.dead && BDEFS[t.type] && foes(t.owner, q)) { rally.target = t.id; rally.first = t.id; }
  C[slot] = { k: kind, by: p, x: s.i, y: s.j, rid: rally.id, tid: t && BDEFS[t.type] ? t.id : 0, want, at: S.time, top: S.time, until: kind === 'defend' ? S.time + ALLY_CMD.defendFor : undefined };
  allySay(q, p, kind, s.i + 0.5, s.j + 0.5);
  return '';
}

/** Ally p keeps up its teammates' commands as it thinks: attacks end, held ground is topped up, a hold runs out. */
function aiAllyCmds(p) {
  const P = S.players[p], C = P.allyCmd;
  if (!C) return;
  const L = getE(P.lander);
  if (C.atk) {
    const c = C.atk, r = rallyById(c.rid), t = c.tid ? getE(c.tid) : null, down = !!c.tid && (!t || t.dead || !foes(t.owner, p));
    if (down || !r) allyEnd(p, 'atk', down ? 'done' : 'back');
    else if (S.time - c.at > aiMarchTime(L, r, c.k === 'help' ? ALLY_CMD.helpFor : ALLY_CMD.attackFor)) allyEnd(p, 'atk', 'back');
  }
  if (C.def) {
    const c = C.def;
    if (S.time > c.until) allyEnd(p, 'def', 'defendEnd');
    else {
      const have = rallyById(c.rid) ? rallyMembers(c.rid).length : 0;
      if (have < Math.ceil(c.want / 2) && S.time - c.top > ALLY_CMD.topUp && rallyAvailable(p, c.x, c.y, true) >= 1) {
        c.top = S.time;
        const { sent, rally } = sendToRally(p, c.x, c.y, c.want - have, true, false, true);
        if (sent) { rally.ally = c.by; c.rid = rally.id; }
      }
    }
  }
  if (C.hold && S.time >= C.hold.until) allyEnd(p, 'hold', 'holdEnd');
}

/** Goods sent by air (no road joins the two colonies: S.allyShips) land in the storage they were sent to (or the nearest left). */
function allyShipsTick() {
  const left = [];
  for (const s of S.allyShips) {
    if (S.time < s.at) { left.push(s); continue; }
    let b = getE(s.sid);
    if (!b || b.dead || b.owner !== s.to) b = nearestStoreTo(s.to, s.x, s.y);
    if (!b) continue; // (nowhere left to land: lost)
    bump(b.stock, s.g, s.n);
    allySay(s.from, s.to, 'arrived', b.x, b.y, { n: s.n, g: goodN(s.g, s.n).toLowerCase(), who: callsign(s.from), b: BDEFS[b.type].name });
  }
  S.allyShips = left;
}
/** n of good g from ally q to player p by air, from (x, y) to store `to`: slower than a truck on a good road. */
function allyAir(q, p, g, n, x, y, to) {
  const d = dist(x, y, to.x + 0.5, to.y + 0.5);
  (S.allyShips || (S.allyShips = [])).push({ id: S.nextId++, from: q, to: p, g, n, x, y, sid: to.id, t0: S.time, at: S.time + clamp(d / ALLY_CMD.airSpeed, ALLY_CMD.airMin, ALLY_CMD.airMax) });
}

/*
 * Supply runs by truck (S.allyRuns). Asked for goods, a computer ally takes them out of its stock at once and loads
 * them onto its own vehicles: Freight Trucks (Tankers for Fuel), Road Trains, or Haulers when no truck is free, up to
 * ALLY_CMD.vans of them, only ones with nothing else to do but go home or set off empty for a pickup. They drive the
 * roads from its store (`src`) to yours (`dst`: the one nearest its Command Base that a road joins to one of its
 * stores), unload there and come back for more until it's all sent, then go home. On the road they are ordinary
 * vehicles: shot at, raided, held up in traffic, and a truck lost drops its load in crates where it fell (a Tanker
 * explodes): that much never arrives. Each run: { id, from, to, g, n, left (still to load), got, lost, src, dst, t0,
 * at (last progress), fail (routes that failed), vs: [[vehicle id, load aboard, x, y]] }; a vehicle on one has
 * u.allyRun and the task { type: 'ally', run, phase 'toSrc' | 'toDst' }. With no vehicle free it orders one at its Bot
 * Foundry as it would anyway (paid as usual: a Freight Truck, or a Tanker for Fuel) and waits; with none after
 * ALLY_CMD.runWait seconds, or once its trucks fail to find a way ALLY_CMD.tries times, what's left goes by air.
 */
function allyRunOf(id) { return (S.allyRuns || []).find((R) => R.id === id) || null; }
/** The road networks (ally q's view of them: its gates, not yours) beside building b. */
function allyNets(q, b, trucks) {
  const net = roadNet(q), comp = trucks ? net.compT : net.comp, t = tIdx(b.x, b.y), out = [];
  if (comp[t] >= 0) out.push(comp[t]);
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!inMap(b.x + di, b.y + dj)) continue;
    const u = tIdx(b.x + di, b.y + dj);
    if (comp[u] >= 0 && canStep(t, u) && !out.includes(comp[u])) out.push(comp[u]);
  }
  return out;
}
/**
 * How ally q (Command Base L) gets good g to player p: { src, dst } by road (its store and yours, joined for trucks),
 * else { dst, join } by air (`join`: the two on the same land, so a road could join them).
 */
function allyRoute(q, p, g, L) {
  const near = (o, x, y) => S.buildings.filter((b) => b.owner === o && storeAccepts(b) && !evacuated(b) && storeTakes(b, g))
    .sort((a, b) => dist2(a.x, a.y, x, y) - dist2(b.x, b.y, x, y) || a.id - b.id);
  const mine = near(p, L.x, L.y);
  if (!mine.length) return { dst: null };
  for (const dst of mine.slice(0, 6)) {
    const dn = allyNets(q, dst, true);
    if (!dn.length) continue;
    for (const src of near(q, dst.x, dst.y).slice(0, 8)) if (allyNets(q, src, true).some((c) => dn.includes(c))) return { src, dst };
  }
  return { dst: mine[0], join: S.zone[tIdx(L.x, L.y)] === S.zone[tIdx(mine[0].x, mine[0].y)] };
}
/** Is ally q's vehicle u free to go on a run for good g (and on the roads of the run's store)? */
function allyVanOk(u, q, g, nets) {
  const bt = BOTS[u.type];
  if (u.dead || u.owner !== q || !bt.haul || !bt.roadOnly || bt.rail || bt.sea || bt.air || u.allyRun || cargoCount(u) || u.trade || u.ferryWait || u.trr || u.tcr || recycling(u) || u.shyUntil > S.time) return false;
  if (isLiquid(g) ? !(bt.tanker || u.type === 'hauler') : bt.tanker) return false;
  if ((u.bat ?? 100) < 30) return false;
  const t = u.task;
  if (t && !(t.type === 'home' || (t.type === 'haul' && t.phase === 'toSrc' && t.hT === undefined))) return false;
  const tr = !!bt.truck, here = u.inside ? getE(u.inside) : null;
  const mine = here ? allyNets(q, here, tr) : [roadNet(q)[tr ? 'compT' : 'comp'][tIdx(Math.floor(u.x), Math.floor(u.y))]];
  return mine.some((c) => c >= 0 && nets.includes(c));
}
/** Run R takes on more of its ally's free vehicles while what's left to load is more than they'll carry. */
function allyRunRecruit(R) {
  const src = getE(R.src);
  if (!src || src.dead || src.owner !== R.from || R.left <= 0 || R.vs.length >= ALLY_CMD.vans || R.fail >= ALLY_CMD.tries) return;
  let room = 0;
  for (const v of R.vs) { const u = getE(v[0]); if (u && !v[1]) room += carryOf(u, R.g); }
  if (room >= R.left) return;
  const nets = allyNets(R.from, src, true), netsH = allyNets(R.from, src, false);
  const vans = S.bots.filter((u) => allyVanOk(u, R.from, R.g, BOTS[u.type].truck ? nets : netsH))
    .sort((a, b) => (a.type === 'hauler') - (b.type === 'hauler') || dist2(a.x, a.y, src.x, src.y) - dist2(b.x, b.y, src.x, src.y) || a.id - b.id);
  // (Haulers only when no truck is free: they keep its own colony going.)
  const trucks = vans.some((u) => BOTS[u.type].truck) || R.vs.some((v) => { const u = getE(v[0]); return u && BOTS[u.type].truck; });
  for (const u of vans) {
    if (room >= R.left || R.vs.length >= ALLY_CMD.vans) break;
    if (trucks && !BOTS[u.type].truck) continue;
    cancelTask(u);
    u.task = { type: 'ally', run: R.id, phase: 'toSrc' };
    u.path = null; u.idleT = 0;
    u.allyRun = R.id;
    R.vs.push([u.id, 0, Math.floor(u.x), Math.floor(u.y)]);
    room += carryOf(u, R.g);
  }
}
/**
 * Vehicle u leaves its run and drives home to the store it loaded at (or its nearest): what it has aboard, if anything,
 * goes back into that store.
 */
function allyVanFree(u) {
  const R = allyRunOf(u.allyRun);
  if (R) R.vs = R.vs.filter((v) => v[0] !== u.id);
  delete u.allyRun;
  if (!u.task || u.task.type !== 'ally') return;
  u.task = null; u.path = null;
  let h = R && getE(R.src);
  if (!h || h.dead || h.owner !== u.owner || !storeAccepts(h)) h = nearestStoreTo(u.owner, u.x, u.y);
  if (!h || !goTo(u, h.x, h.y)) return; // (no way: it waits, and a load aboard is stashed as any other)
  if (u.carry && u.carryN > 0) { u.task = { type: 'haul', src: 0, dst: h.id, good: u.carry, phase: 'toDst', n: u.carryN }; bump(h.inc, u.carry, u.carryN); }
  else u.task = { type: 'home', bld: h.id };
}
/** Vehicle u of run R found no way: it drops out, and what it had aboard goes back on the run's list (by air, at worst). */
function allyVanFail(u, R) {
  R.fail++;
  const k = u.carry === R.g ? u.carryN || 0 : 0;
  if (k > 0) { R.left += k; u.carry = null; u.carryN = 0; }
  allyVanFree(u);
}
/** The store of run R's that gets the goods: the one it was sent to, or your nearest left. */
function allyRunDst(R, x, y) {
  let b = getE(R.dst);
  if (!b || b.dead || b.owner !== R.to || !storeAccepts(b)) { b = nearestStoreTo(R.to, x, y); if (b) R.dst = b.id; }
  return b;
}
/** A vehicle on a supply run for its ally (task 'ally', from updateWorker). */
function doAllyRun(u, t, dt) {
  const R = allyRunOf(t.run);
  if (!R || u.allyRun !== R.id) { allyVanFree(u); return; }
  if (t.phase === 'toSrc') {
    const src = getE(R.src);
    if (!src || src.dead || src.owner !== R.from || R.left <= 0) { allyVanFree(u); return; }
    if ((!u.path || u.goal !== tIdx(src.x, src.y)) && !goTo(u, src.x, src.y)) { allyVanFail(u, R); return; }
    if (!moveAlong(u, dt)) return;
    const dst = allyRunDst(R, src.x, src.y), k = Math.min(carryOf(u, R.g), R.left);
    if (!dst || k < 1) { allyVanFree(u); return; }
    if (!goTo(u, dst.x, dst.y)) { allyVanFail(u, R); return; }
    R.left -= k; R.at = S.time;
    u.carry = R.g; u.carryN = k;
    const v = R.vs.find((e) => e[0] === u.id);
    if (v) v[1] = k;
    t.phase = 'toDst';
    return;
  }
  const dst = allyRunDst(R, u.x, u.y);
  if (!dst) { allyVanFree(u); return; } // (nowhere of yours left to take it: home with it)
  if ((!u.path || u.goal !== tIdx(dst.x, dst.y)) && !goTo(u, dst.x, dst.y)) { allyVanFail(u, R); return; }
  if (!moveAlong(u, dt)) return;
  const k = u.carry === R.g ? u.carryN || 0 : 0;
  if (k > 0) {
    bump(dst.stock, R.g, k);
    R.got += k; R.at = S.time;
    allySay(R.from, R.to, 'arrived', dst.x, dst.y, { n: k, g: goodN(R.g, k).toLowerCase(), who: callsign(R.from), b: BDEFS[dst.type].name });
  }
  u.carry = null; u.carryN = 0;
  const v = R.vs.find((e) => e[0] === u.id);
  if (v) v[1] = 0;
  if (R.left > 0 && R.fail < ALLY_CMD.tries) { t.phase = 'toSrc'; u.path = null; }
  else allyVanFree(u); // (empty: it drives home)
}
/** A vehicle on a run, idle (it took cover, or a route was cut short): back to it. */
function allyVanResume(u) {
  const R = allyRunOf(u.allyRun), v = R && R.vs.find((e) => e[0] === u.id);
  if (!R || !v) { delete u.allyRun; return; }
  if (u.carry === R.g && u.carryN > 0) u.task = { type: 'ally', run: R.id, phase: 'toDst' };
  else if (R.left > 0 && R.fail < ALLY_CMD.tries) u.task = { type: 'ally', run: R.id, phase: 'toSrc' };
  else { allyVanFree(u); return; }
  u.path = null;
}
/**
 * Every second: each run's vehicles checked (one destroyed, recycled or that lost its load: that load is lost, and you
 * hear of it), more taken on while there's more to load, and a run with no vehicle for ALLY_CMD.runWait seconds (or
 * whose trucks can't find a way) sends the rest by air. A run with nothing left to load or aboard is over.
 */
function allyRunsTick() {
  const keep = [];
  for (const R of S.allyRuns) {
    for (const v of R.vs.slice()) {
      const u = getE(v[0]), gone = !u || u.dead || u.allyRun !== R.id || (u.task && u.task.type === 'recycle');
      const aboard = u && !u.dead && u.carry === R.g ? u.carryN || 0 : 0;
      if (gone || aboard < v[1]) {
        const k = gone ? v[1] : v[1] - aboard;
        if (k > 0) { R.lost += k; allySay(R.from, R.to, 'lost', v[2] + 0.5, v[3] + 0.5, { n: k, g: goodN(R.g, k).toLowerCase(), who: callsign(R.from) }); }
        v[1] = gone ? 0 : aboard;
        if (gone) { R.vs = R.vs.filter((e) => e !== v); if (u && !u.dead && u.allyRun === R.id) delete u.allyRun; if (u && !u.dead && u.task && u.task.type === 'ally') { u.task = null; u.path = null; } continue; }
      }
      v[2] = Math.floor(u.x); v[3] = Math.floor(u.y);
    }
    const P = S.players[R.from], Q = S.players[R.to];
    if (!P || P.out || !Q || Q.out) { for (const v of R.vs) { const u = getE(v[0]); if (u) allyVanFree(u); } continue; }
    if (R.left > 0) {
      allyRunRecruit(R);
      const s0 = getE(R.src), dst = allyRunDst(R, s0 ? s0.x : 0, s0 ? s0.y : 0);
      // No vehicle for a while, or no way through: the rest by air.
      if (!R.vs.length && dst && (R.fail >= ALLY_CMD.tries || S.time - R.at > ALLY_CMD.runWait)) {
        const L = getE(P.lander), o = s0 && !s0.dead ? s0 : L;
        allyAir(R.from, R.to, R.g, R.left, o ? o.x + 0.5 : dst.x + 0.5, o ? o.y + 0.5 : dst.y + 0.5, dst);
        allySay(R.from, R.to, R.fail >= ALLY_CMD.tries ? 'airBlocked' : 'airLate', dst.x, dst.y, { n: R.left, g: goodN(R.g, R.left).toLowerCase() });
        R.left = 0;
      } else if (!R.vs.length && !R.ord && S.time - R.t0 > ALLY_CMD.orderAfter) { R.ord = 1; allyOrderVan(R); }
    }
    if (R.left > 0 || R.vs.length) keep.push(R);
  }
  S.allyRuns = keep;
}
/** Run R found no vehicle free: its ally orders one at its Bot Foundry, as it would anyway (paid as usual), if it has none of the kind. */
function allyOrderVan(R) {
  const q = R.from, k = isLiquid(R.g) ? 'tanker' : 'truck';
  if (botBanned(q, k) || botCount(q) >= botCap(q) || S.bots.some((u) => !u.dead && u.owner === q && u.type === k)) return;
  const f = S.buildings.find((b) => !b.dead && b.built && b.owner === q && BDEFS[b.type].bots && !evacuated(b));
  if (f && !(f.orders && f.orders[k] > 0)) (f.orders || (f.orders = {}))[k] = 1;
}

/* ------------------------------------------------------------------ the Sundering Ray (SUNDER) */

/*
 * The Sundering Ray for a rival (the design sheet: it is the rival's one weapon, the pick of the Lance of Corvane, the
 * nukes or the Ray). The Warden picks it (P.megaPick 'sunder') from AI_SUNDER.pickAt s in when the Murmur are Active and
 * a nest's tunnels reach within AI_SUNDER.near tiles of its Command Base; it goes up near home with its 2 Generators. It
 * strikes the deep over the nest closest to home after a night the Murmur raided it (or once its tunnels come that
 * close, or every AI_SUNDER.every nights while that nest is within SUNDER.lure tiles of home), by day, and the night after a blow keeps AI_SUNDER.guard warbots at the Ray. Any rival that owns one Quakes a
 * foe's cluster of buildings and roads within reach (at least AI_SUNDER.worth) just before a push (its next attack due
 * within the wind-up), so its army arrives while the Walls are cracked.
 */
const AI_SUNDER = { pickAt: 900, near: 12, guard: 6, worth: 5, look: 20, think: 5, every: 2 };

/** Does a nest's tunnel come within r tiles of (x, y)? The nest it belongs to, the nearest such, or null. */
function aiTunnelNear(x, y, r) {
  if (!S.tun || !S.mur) return null;
  let best = null, bd = r * r;
  for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(S.H - 1, Math.ceil(y + r)); j++) for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(S.W - 1, Math.ceil(x + r)); i++) {
    const t = tIdx(i, j);
    if (!S.tun[t]) continue;
    const d = dist2(i + 0.5, j + 0.5, x, y);
    if (d > bd) continue;
    const n = tunnelNest(t);
    if (n) { bd = d; best = n; }
  }
  return best;
}

/** Where rival p's Quake from Ray b would do the most: the foe's buildings and road tiles in a circle within reach. { i, j, s } or null. */
function aiQuakeSpot(p, b) {
  const c = bCentre(b), R2 = SUNDER.quake * SUNDER.quake;
  const theirs = S.buildings.filter((e) => !e.dead && e.built && e.owner >= 0 && foes(e.owner, p) && !isWild(e.owner) && dist(c.x, c.y, e.x + 0.5, e.y + 0.5) <= SUNDER.range + SUNDER.quake);
  const mine = S.buildings.filter((e) => !e.dead && e.built && (e.owner === p || (e.owner >= 0 && !foes(e.owner, p))) && dist(c.x, c.y, e.x + 0.5, e.y + 0.5) <= SUNDER.range + SUNDER.quake);
  let best = null;
  for (const e of theirs) {
    const i = e.x, j = e.y;
    if (sunderAimBlocked(b, i, j, 'quake')) continue;
    let s = 0;
    for (const o of theirs) if (dist2(o.x + 0.5, o.y + 0.5, i + 0.5, j + 0.5) <= R2) s += BDEFS[o.type].barrier ? 0.5 : DEFENCE_TYPES.has(o.type) || o.type === 'lander' ? 2 : 1;
    for (const o of mine) if (dist2(o.x + 0.5, o.y + 0.5, i + 0.5, j + 0.5) <= R2) s -= 3;
    for (let dj = -SUNDER.quake; dj <= SUNDER.quake; dj += 2) for (let di = -SUNDER.quake; di <= SUNDER.quake; di += 2) {
      if (!inMap(i + di, j + dj) || di * di + dj * dj > R2) continue;
      const t = tIdx(i + di, j + dj);
      if (S.road[t] && foes(wayOwner(t), p)) s += 0.25;
    }
    if (!best || s > best.s) best = { i, j, s };
  }
  return best;
}

/** Rival p and the Sundering Ray, each think: the pick (the Warden), building it and its Generators, its blows and its guard. */
function aiSunder(p, me, lander, canBuild) {
  const P = S.players[p];
  if (!lander || aiBan(p, 'sunder')) return;
  const ray = me.find((b) => BDEFS[b.type].sunder);
  // (With half its cost in hand only, as the Lance: aiMegaPick. Chosen without it, 19 Wardens in 160 games gave up their
  // Nuclear Silo for a Ray none of them placed.)
  if (!P.megaPick && P.style === 'turtle' && murmurLevel() === 'active' && S.time >= AI_SUNDER.pickAt && aiMegaRoom(p, 'weapon') && aiHalfway(p, 'sunder') &&
    !me.some((b) => b.type === 'nukesilo') && aiTunnelNear(lander.x + 0.5, lander.y + 0.5, AI_SUNDER.near)) {
    P.megaPick = 'sunder'; P.megaWhy = 'the Murmur dig toward its base';
  }
  if (!ray) {
    if (P.sunderRally) P.sunderRally = 0;
    if (P.megaPick !== 'sunder' || !canBuild || megaBlocked(p, 'sunder') || !aiHalfway(p, 'sunder') || S.time - (P.sunderLook ?? -999) < AI_SUNDER.look) return;
    P.sunderLook = S.time;
    const spot = aiMegaSpot(p, 'sunder', [lander], 10, lander, -1);
    const r = spot && placeSite(p, 'sunder', spot[0], spot[1]);
    if (r && r.ok) { r.building.prio = 'high'; r.building.sitePrio = 1; P.sunderAt = Math.round(S.time); }
    return;
  }
  if (!ray.built && !ray.prio) { ray.prio = 'high'; ray.sitePrio = 1; }
  // Its two Generators, with the site (their goods first), and again as any is lost.
  const gens = me.filter((b) => b.type === 'generator' && footDist(ray, b.x + 0.5, b.y + 0.5) <= SUNDER.reach + 0.5), have = playerGoods(p), gc = BDEFS.generator.cost;
  if (gens.length < SUNDER.gens && canBuild && have.cement >= gc.cement && have.alloy >= gc.alloy && S.time - (P.sunderLook ?? -999) >= AI_SUNDER.look / 4) {
    P.sunderLook = S.time;
    const spot = aiMegaSpot(p, 'generator', [ray], SUNDER.reach, lander, 0);
    const r = spot && placeSite(p, 'generator', spot[0], spot[1]);
    if (r && r.ok) { r.building.prio = 'high'; r.building.sitePrio = 1; }
  }
  if (!ray.built) return;
  ray.sUseR = false; // (the Uranium is kept for whatever else wants it)
  // The night after a blow: a guard at the Ray, once a night.
  const now = localT(ray.x, ray.y), n = murmurNights(now), lureNight = ray.sLure && (ray.sLure === n + 1 || (ray.sLure === n && murmurNight(now)));
  if (!lureNight && P.sunderRally) P.sunderRally = 0; // (the night is over: a storm may take them)
  if (lureNight && P.sunderGuard !== ray.sLure && aiArmyNear(p, ray, 6) < AI_SUNDER.guard) {
    const c = bCentre(ray), i = Math.round(c.x), j = Math.round(c.y + 2.5);
    const sp = aiSpare(p, { x: i, y: j }, false);
    if (sp.n >= 2) { const { sent, rally } = sendToRally(p, i, j, Math.min(AI_SUNDER.guard, sp.n)); if (sent) { P.sunderGuard = ray.sLure; if (aiSharp(p)) P.sunderRally = rally.id; } }
  }
  if (ray.sOn || S.time - (P.sunderT || -99) < AI_SUNDER.think) return;
  P.sunderT = S.time;
  if (sunderBlocked(ray)) return;
  // Strike the Deep: by day, over the nest closest to home once the Murmur raided it, or their tunnels come that close,
  // or (keeping it down) every AI_SUNDER.every nights while that nest is within SUNDER.lure tiles of home.
  if (sunderDeepOn() && !murmurNight(now)) {
    const raided = P.hitBy && (P.hitBy[wildOwner()] || -999) > S.time - TOD_LEN, near = aiTunnelNear(lander.x + 0.5, lander.y + 0.5, AI_SUNDER.near);
    let nest = near;
    if (!nest) { let bd = Infinity; for (const b of S.buildings) if (!b.dead && isNestB(b)) { const d = dist2(b.x, b.y, lander.x, lander.y); if (d < bd) { bd = d; nest = b; } } }
    const due = nest && n - (P.sunderNight ?? -99) >= AI_SUNDER.every && dist(nest.x, nest.y, lander.x, lander.y) <= SUNDER.lure;
    if (nest && (raided || near || due) && !setSunderAim(ray, nest.x, nest.y, 'deep')) { P.sunderDeeps = (P.sunderDeeps || 0) + 1; P.sunderNight = n; return; }
  }
  // A Quake just before a push: its next attack due within the wind-up and the ripple's way there.
  if (S.mode !== 'colony' && P.nextAttack - S.time <= sunderTime(ray) + SUNDER.travelMax + 10) {
    const q = aiQuakeSpot(p, ray);
    if (q && q.s >= AI_SUNDER.worth && !setSunderAim(ray, q.i, q.j, 'quake')) P.sunderQuakes = (P.sunderQuakes || 0) + 1;
  }
}

/* ------------------------------------------------------------------ Passenger Town */

/**
 * A rival on Passenger Town (S.town) orders buildings stripped (townStrip) near the way to its enemy: once every
 * TOWN.ai.every seconds, while fewer than TOWN.ai.max of its orders stand, the unguarded building its Workers can reach
 * that lies nearest the line from its Command Base to the nearest enemy's, within TOWN.ai.reach tiles of its land (or 20
 * of its base), the richer the better. Stripped, its lot opens a way through for its army. Sentries it leaves be: its
 * warbots shoot one down when they pass it.
 */
function aiTown(p, lander) {
  const P = S.players[p];
  if (S.time < (P.townT || 0)) return;
  P.townT = S.time + TOWN.ai.every;
  const mine = S.town.r.filter((r) => !r.gone && (r.by >> p) & 1).length;
  if (mine >= TOWN.ai.max) return;
  let foe = null, fd = Infinity;
  for (const Q of S.players) { const L = !Q.out && !Q.absent && foes(p, Q.id) && !isWild(Q.id) ? getE(Q.lander) : null; if (L && dist2(L.x, L.y, lander.x, lander.y) < fd) { fd = dist2(L.x, L.y, lander.x, lander.y); foe = L; } }
  const z = S.zone[tIdx(lander.x, lander.y)], R = TOWN.ai.reach;
  const near = (r) => {
    if (dist2(r.x + r.w / 2, r.y + r.h / 2, lander.x, lander.y) <= 400) return true;
    for (let j = r.y - R; j < r.y + r.h + R; j += 2) for (let i = r.x - R; i < r.x + r.w + R; i += 2) if (inMap(i, j) && S.owner[tIdx(i, j)] === p) return true;
    return false;
  };
  let best = null, bs = Infinity;
  for (const r of S.town.r) {
    if (r.gone || r.sen > 0 || (r.by >> p) & 1 || !townStands(r).some((t) => S.zone[t] === z && !hotFor(p, t)) || !near(r)) continue;
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    let off = 0;
    if (foe) { // (how far off the straight line between the bases)
      const ax = lander.x + 0.5, ay = lander.y + 0.5, bx = foe.x + 0.5 - ax, by = foe.y + 0.5 - ay, L2 = bx * bx + by * by || 1;
      const k = clamp(((cx - ax) * bx + (cy - ay) * by) / L2, 0, 1);
      off = Math.sqrt(dist2(cx, cy, ax + k * bx, ay + k * by));
    }
    const sc = off * 2 + Math.sqrt(dist2(cx, cy, lander.x, lander.y)) * 0.5 - r.n0 * 0.1 + (r.k === 'car' ? 6 : 0);
    if (sc < bs || (sc === bs && r.id < best.id)) { bs = sc; best = r; }
  }
  if (best) townStrip(p, best.id, true);
}

/* ------------------------------------------------------------------ The Walking Factory */

/**
 * A rival on the Walking Factory's map (S.walker) plays for it. Held by it (or an ally): guards on its deck, on a flag
 * that rides it (from WALKER.ai.guards, by difficulty), with two more for every enemy robot aboard, topped up. Held by
 * an enemy, or no one's: a band to board it (WALKER.ai.band at least, and two more for every enemy robot aboard), once
 * every WALKER.ai.every seconds at most (WALKER.ai.hot with enemies aboard), and against an enemy crew only once it can
 * outnumber them half again (its rear garrisons too). The flag is planted on its deck, so the band walks with it
 * (walkerFlag), and fights whoever is aboard.
 */
function aiWalker(p, lvl) {
  const P = S.players[p], w = S.walker, A = WALKER.ai;
  if (S.time < walkerWakeAt() - 40) return; // (it can't be claimed yet: be there as it can)
  let r = P.wkRally ? rallyById(P.wkRally) : null;
  if (r && !r.walker) { r = null; P.wkRally = 0; }
  if (!r) { r = S.rallies.find((q) => q.owner === p && q.walker && !q.follow && !q.target) || null; if (r) P.wkRally = r.id; }
  const have = r ? rallyMembers(r.id).length : 0;
  let foesOn = 0;
  for (const u of S.bots) if (!u.dead && u.owner >= 0 && foes(u.owner, p) && walkerAboard(u)) foesOn++;
  const ours = w.owner >= 0 && !foes(w.owner, p);
  const guards = clamp(8 - lvl.threshold, A.guards[0], A.guards[1]);
  const want = ours ? guards + foesOn * 2 : Math.max(A.band, guards + foesOn * 2);
  if (have >= want || S.time - (P.wkAt ?? -999) < (foesOn ? A.hot : A.every)) return;
  P.wkAt = S.time;
  const i = Math.floor(w.x), j = Math.floor(w.y);
  if (!inMap(i, j) || !walkable(tIdx(i, j))) return;
  // (To take it from an enemy crew: from the rear garrisons too, and only once it can outnumber them half again, so it
  // doesn't feed them a few at a time.)
  const rear = !ours && foesOn > 0, need = ours ? 1 : rear ? Math.ceil(foesOn * 1.5) + 1 : Math.min(want, 3);
  const n = Math.min(want - have, rallyAvailable(p, i, j, rear));
  if (n <= 0 || have + n < need) return; // (too few to board it: wait for more)
  const res = sendToRally(p, i, j, n, rear);
  if (res.sent && res.rally.walker) P.wkRally = res.rally.id;
}

/*
 * A rival on The Dam (S.dam), every DAM.ai.every seconds:
 *  - Its own dam (over its valley, or an ally's): foes' armed robots within DAM.ai.watch tiles of it, or a foe hit it in
 *    the last 10 seconds, and it sends warbots to stand by it (a flag within reach of its face, on the side its robots
 *    can get to), more the more foes there are; called back once nothing has come near or hit it for a minute. Hurt and
 *    quiet, it orders it shored up (its Workers mend it).
 *  - A foe's dam: from DAM.ai.from seconds in (twice that on Easy), with at least DAM.ai.army armed robots to spare and
 *    DAM.ai.worth or more of that foe's buildings where the flood would go, it orders the dam wrecked and sends a band
 *    to stand at it (again every two minutes while it stands and none of its band is left), and with a ready Silo in
 *    range it fires a Missile at it (one every DAM.ai.missile seconds at most). Once it bursts, the band comes home.
 */
/*
 * Knocked-out megastructures (MEGA): a rival holds a foe's it can reach to seize it, and goes back for its own to take
 * it back, with a band under a flag by its walls (P.megaHold: { rid, id, t }), called home once it's taken or after
 * AI_SEIZE.stay s. Bringing one online is its Haulers' work (needsOf), as far as its goods go.
 */
const AI_SEIZE = { every: 5, stay: 180, reach: 45, own: 4, foe: 6, rest: 45, restFee: 18, restMin: 6 };
/** Is a band of rival p's seizing a knocked-out megastructure near flag r (its clock theirs)? */
/**
 * Holding a capture clock (SIEGE): a foe's Command Base or Keep that p's robots have beaten to 0, its clock p's
 * (b.sgBy). A march or storm by it isn't called home (aiOnClock), and while fewer than AI_HOLD.n of p's armed army
 * robots stand within its ring, its armed army robots out within AI_HOLD.r tiles (not in a garrison, nearest first, up
 * to AI_HOLD.n in all) are sent at it (attack: they stand at its walls), so the clock fills. Every level: without it a
 * band that beat a base down wandered off after the next fight and the clock ran back.
 */
const AI_HOLD = { n: 4, r: 18 };
function aiOnClock(p, r) { return S.buildings.some((b) => !b.dead && b.sg && b.sgBy === p && dist2(b.x, b.y, r.x, r.y) <= 144); }
function aiHoldClock(p) {
  for (const b of S.buildings) {
    if (b.dead || !b.sg || b.sgBy !== p || b.armor > 0.01 || !foes(p, b.owner)) continue;
    const cx = b.x + 0.5, cy = b.y + 0.5, near = [];
    let at = 0;
    for (const u of S.bots) {
      if (u.dead || u.owner !== p || u.inside || !isArmy(u) || !botArmed(u) || aloft(u)) continue;
      if (footDist(b, u.x, u.y) <= SIEGE.reach - 0.3) { at++; continue; }
      const d = dist2(u.x, u.y, cx, cy);
      if (d <= AI_HOLD.r * AI_HOLD.r && !(u.task && u.task.type === 'attack' && u.task.target === b.id)) near.push([d, u]);
    }
    let want = AI_HOLD.n - at;
    for (const u of S.bots) if (want > 0 && !u.dead && u.owner === p && u.task && u.task.type === 'attack' && u.task.target === b.id && footDist(b, u.x, u.y) > SIEGE.reach - 0.3) want--; // (on their way)
    near.sort((a, c) => a[0] - c[0] || a[1].id - c[1].id);
    for (const [, u] of near) {
      if (want <= 0) break;
      u.task = { type: 'attack', target: b.id }; u.path = null; u.fight = 0;
      want--;
    }
  }
}

function aiSeizing(p, r) { return S.buildings.some((b) => !b.dead && b.mDown && b.mBy === p && dist2(bCentre(b).x, bCentre(b).y, r.x, r.y) <= 100); }
/** A free tile by megastructure b's walls (within MEGA.reach) that rival p's robots can walk to, nearest its base; -1 if none. */
function aiMegaHoldSpot(p, b, lander) {
  const z = S.zone[tIdx(lander.x, lander.y)], f = BDEFS[b.type].foot || 1, R = Math.floor(MEGA.reach);
  let best = -1, bd = Infinity;
  for (let j = b.y - R; j < b.y + f + R; j++) for (let i = b.x - R; i < b.x + f + R; i++) {
    if (!inMap(i, j)) continue;
    const t = tIdx(i, j);
    if (!walkable(t) || S.bAt[t] || S.zone[t] !== z || footDist(b, i + 0.5, j + 0.5) > MEGA.reach - 0.6) continue;
    const d = dist2(i, j, lander.x, lander.y);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}
/**
 * Co-op Horde (FALLEN): a partner's Command Base battered down is held back to life (hordeRetake): every AI_SEIZE.every
 * seconds, with no march of its own on it and enough armed warbots to spare (twice the Murmur at it, two more, at least
 * AI_SEIZE.own), it sends them to stand by the ruin until the partner is back.
 */
function aiRetakeRuin(p, lander) {
  const P = S.players[p];
  if (S.time < (P.ruinT || 0)) return;
  P.ruinT = S.time + AI_SEIZE.every;
  const R = P.ruin ? rallyById(P.ruin.rid) : null;
  if (P.ruin) {
    if (R && isDown(P.ruin.c)) return; // (holding it)
    if (R) recallRally(R.id);
    P.ruin = null;
    return;
  }
  const c = hordeCols().find((q) => q !== p && isDown(q) && allies(p, q));
  const B = c === undefined ? null : getE(S.players[c].lander);
  if (!B) return;
  const z = S.zone[tIdx(lander.x, lander.y)];
  let t = -1, bd = Infinity;
  for (let j = B.y - 2; j <= B.y + 2; j++) for (let i = B.x - 2; i <= B.x + 2; i++) {
    if (!inMap(i, j)) continue;
    const k = tIdx(i, j);
    if (!walkable(k) || S.bAt[k] || S.zone[k] !== z) continue;
    const d = dist2(i, j, lander.x, lander.y);
    if (d < bd) { bd = d; t = k; }
  }
  if (t < 0) return;
  let near = 0;
  for (const u of S.bots) if (!u.dead && u.hw && dist2(u.x, u.y, B.x + 0.5, B.y + 0.5) <= 64) near++;
  const at = { x: t % S.W, y: (t / S.W) | 0 }, avail = aiSpare(p, at, 'flag').n, need = Math.max(AI_SEIZE.own, near * 2 + 2);
  if (avail < need) return;
  const r = sendToRally(p, at.x, at.y, Math.min(avail, need + 4), true, false, true);
  if (r && r.sent && r.rally) P.ruin = { rid: r.rally.id, c };
}

function aiMegaHold(p, lander) {
  const P = S.players[p];
  if (S.time < (P.megaHoldT || 0)) return;
  P.megaHoldT = S.time + AI_SEIZE.every;
  const H = P.megaHold;
  if (H) {
    const b = getE(H.id), r = rallyById(H.rid);
    if (r && b && !b.dead && b.mDown && S.time - H.t < AI_SEIZE.stay) return; // (holding it)
    if (r) recallRally(H.rid);
    P.megaHold = null;
    return;
  }
  let tgt = null, bd = Infinity;
  for (const b of S.buildings) {
    if (b.dead || !b.mDown || !BDEFS[b.type].mega || (b.owner !== p && !foes(b.owner, p)) || b.mBy === p) continue;
    const c = bCentre(b), d = dist2(c.x, c.y, lander.x, lander.y);
    if (b.owner !== p && (d > AI_SEIZE.reach * AI_SEIZE.reach || megaWrecking(b, p))) continue;
    if (d < bd) { bd = d; tgt = b; }
  }
  if (!tgt) return;
  const t = aiMegaHoldSpot(p, tgt, lander);
  if (t < 0) return;
  const c = bCentre(tgt);
  let near = 0;
  for (const u of S.bots) if (!u.dead && !u.inside && u.owner >= 0 && foes(u.owner, p) && !isWild(u.owner) && isArmy(u) && botArmed(u) && dist2(u.x, u.y, c.x, c.y) <= 64) near++;
  const avail = aiSpare(p, { x: t % S.W, y: (t / S.W) | 0 }, 'flag').n, need = Math.max(tgt.owner === p ? AI_SEIZE.own : AI_SEIZE.foe, near * 2 + 2);
  if (avail < need) return;
  const r = sendToRally(p, t % S.W, (t / S.W) | 0, Math.min(avail, need + 4), true, false, true);
  if (r && r.sent && r.rally) { if (tgt.owner !== p) r.rally.first = tgt.id; P.megaHold = { rid: r.rally.id, id: tgt.id, t: S.time }; }
}

/*
 * The Trade Post (TRADE_POST): only the colony holding it trades. Once its own Trade Terminal stands docked there, a
 * rival takes the post when it doesn't hold it (no one does, or a foe does), and goes back to it when a foe's clock
 * runs there or a foe's armed robots stand by it: a band under a flag by the pad (P.postHold: { rid, t, q }), as for a
 * knocked-out megastructure (aiMegaHold), called home once the post is its own and quiet for AI_POST.stay s, or after
 * AI_POST.give s if it can't take it or its band is beaten off (then it rests AI_POST.rest s before it tries again).
 * It's a side show, never the war: a small band (AI_POST.own, or twice the foes there and 2 more), none at all when
 * more than AI_POST.most of the foe's armed robots guard it, and none to a spot the foe's guns cover. (Benched Dec 11 2026: a band of 8 sent from 7 minutes in, before any Terminal,
 * cost a Warlord its first attack, the one that won Long haul seed 3 at 11 minutes.) Not while it is shut in and
 * starved (P.starved, P.breakout): breaking out comes first.
 */
const AI_POST = { every: 5, stay: 45, give: 240, rest: 240, own: 3, near: 8, most: 2 };
function aiPostHold(p, lander) {
  if (!S.posts || !S.posts.length || !warOn()) return;
  const P = S.players[p];
  if (S.time < (P.postT || 0)) return;
  P.postT = S.time + AI_POST.every;
  // (Not while it is shut in, starved of a resource: breaking out comes first. AI_RELENT)
  if (P.starved || P.breakout) { if (P.postHold) { if (rallyById(P.postHold.rid)) recallRally(P.postHold.rid); P.postHold = null; } return; }
  // (The post its Terminal is docked at: none, nothing to trade there, no band.)
  const term = S.buildings.find((b) => !b.dead && b.built && b.owner === p && BDEFS[b.type].terminal && nearPost(b.x, b.y));
  if (!term && !P.postHold) return;
  const post = term ? nearPost(term.x, term.y) : S.posts.reduce((a, q) => (dist2(q.x, q.y, lander.x, lander.y) < dist2(a.x, a.y, lander.x, lander.y) ? q : a));
  const cx = post.x + 0.5, cy = post.y + 0.5, R2 = AI_POST.near * AI_POST.near;
  let foeNear = 0;
  for (const u of S.bots) if (!u.dead && !u.inside && u.owner >= 0 && foes(u.owner, p) && !isWild(u.owner) && isArmy(u) && botArmed(u) && dist2(u.x, u.y, cx, cy) <= R2) foeNear++;
  const ours = postTrades(p, post), quiet = ours && !foeNear && !(post.by >= 0 && foes(post.by, p) && post.cap > 0);
  const H = P.postHold;
  if (H) {
    const r = rallyById(H.rid);
    if (r) {
      if (quiet) { if (!H.q) H.q = S.time; if (S.time - H.q < AI_POST.stay) return; }
      else { H.q = 0; if (S.time - H.t < AI_POST.give) return; P.postT = S.time + AI_POST.rest; }
      recallRally(H.rid);
    } else if (!ours) P.postT = S.time + AI_POST.rest; // (its band beaten off: it rests too)
    P.postHold = null;
    return;
  }
  if (quiet || !term || foeNear > AI_POST.most || aiMassing(p)) return;
  // (A free tile within reach of the pad its robots can walk to, nearest its base.)
  const z = S.zone[tIdx(lander.x, lander.y)], Rr = Math.ceil(TRADE_POST.pad + 0.5 + MEGA.reach);
  let t = -1, bd = Infinity;
  for (let j = post.y - Rr; j <= post.y + Rr; j++) for (let i = post.x - Rr; i <= post.x + Rr; i++) {
    if (!inMap(i, j)) continue;
    const k = tIdx(i, j);
    if (!walkable(k) || S.bAt[k] || S.zone[k] !== z || padAt(i + 0.5, j + 0.5) || !postReach(post, { x: i + 0.5, y: j + 0.5 }) || gunCovers(p, k)) continue;
    const d = dist2(i, j, lander.x, lander.y);
    if (d < bd) { bd = d; t = k; }
  }
  if (t < 0) return;
  const at = { x: t % S.W, y: (t / S.W) | 0 }, avail = aiSpare(p, at, 'flag').n, need = Math.max(AI_POST.own, foeNear * 2 + 2);
  if (avail < need) return;
  const r = sendToRally(p, at.x, at.y, need, true, false, true);
  if (r && r.sent && r.rally) P.postHold = { rid: r.rally.id, t: S.time, q: 0 };
}

function aiDamSpot(p, d, lander) {
  const z = S.zone[tIdx(lander.x, lander.y)];
  let best = -1, bd = Infinity;
  for (let j = d.y0 - 4; j <= d.y1 + 4; j++) for (let i = d.x0 - 4; i <= d.x1 + 4; i++) {
    if (!inMap(i, j)) continue;
    const t = tIdx(i, j);
    if (!walkable(t) || S.bAt[t] || damAt(t) || S.zone[t] !== z || damDist(d, i + 0.5, j + 0.5) > DAM.reach - 0.6) continue;
    const dd = dist2(i, j, lander.x, lander.y);
    if (dd < bd) { bd = dd; best = t; }
  }
  return best;
}
function aiDam(p, lander) {
  const P = S.players[p], A = DAM.ai;
  if (S.time < (P.damT || 0)) return;
  P.damT = S.time + A.every;
  const R = P.damRally || (P.damRally = {});
  S.dam.d.forEach((d, k) => {
    const rid = R[k] && rallyById(R[k]) ? R[k] : 0;
    if (!rid) delete R[k];
    if (d.broke >= 0) { if (rid) { recallRally(rid); delete R[k]; } if ((d.by >> p) & 1) damOrder(p, k, 'wreck', false); return; }
    const c = damMid(d);
    if (!foes(d.k, p)) {
      // Guard it.
      let near = 0;
      for (const u of S.bots) if (!u.dead && !u.inside && u.owner >= 0 && foes(u.owner, p) && !isWild(u.owner) && isArmy(u) && dist2(u.x, u.y, c.x, c.y) <= A.watch * A.watch) near++;
      const hit = S.time - d.hitT < 10 && d.hitBy >= 0 && foes(d.hitBy, p);
      if (near || hit) {
        P.damCalm = P.damCalm || {}; P.damCalm[k] = S.time;
        if (!rid || rallyMembers(rid).length < near) {
          const t = aiDamSpot(p, d, lander);
          if (t >= 0) {
            const want = clamp(Math.ceil(near * 1.5) + 2, 4, 16) - (rid ? rallyMembers(rid).length : 0);
            const r = want > 0 ? sendToRally(p, t % S.W, (t / S.W) | 0, want, true, true) : null;
            if (r && r.sent && r.rally) R[k] = r.rally.id;
          }
        }
      } else if (rid && S.time - ((P.damCalm && P.damCalm[k]) || 0) > 60) { recallRally(rid); delete R[k]; }
      if (!near && !hit && d.hp < DAM.hp * 0.95 && S.time - d.hitT > DAM.calm && !((d.mend >> p) & 1)) damOrder(p, k, 'mend', true);
      return;
    }
    // Break a foe's.
    if (S.time < A.from * (S.difficulty === 'easy' ? 2 : 1) || S.players[d.k].out) return;
    if (rid && rallyMembers(rid).length) return;
    if (S.time - ((P.damGo && P.damGo[k]) || -1e9) < 120) return;
    const fl = new Set(d.flood);
    let worth = 0;
    for (const b of S.buildings) if (!b.dead && b.owner >= 0 && foes(b.owner, p) && fl.has(tIdx(b.x, b.y))) worth++;
    if (worth < A.worth) return;
    if (S.buildings.some((b) => !b.dead && b.owner === p && fl.has(tIdx(b.x, b.y)))) return; // (never on its own)
    // A Missile at it, from a ready Silo in range (one every DAM.ai.missile s at most): it takes two fifths of it.
    const mid = d.gap[Math.floor(d.gap.length / 2)], mi = mid % S.W, mj = (mid / S.W) | 0;
    if (!allyHeld(p) && S.time - ((P.damMis && P.damMis[k]) ?? -1e9) >= A.missile) {
      const silo = S.buildings.find((b) => !b.dead && b.owner === p && b.type === 'silo' && siloReady(b) && !missileBlocked(b, mi, mj));
      if (silo && fireMissileAt(silo, mi, mj)) (P.damMis = P.damMis || {})[k] = S.time;
    }
    const t = aiDamSpot(p, d, lander);
    if (t < 0) return;
    const avail = aiSpare(p, { x: t % S.W, y: (t / S.W) | 0 }, 'flag').n;
    if (avail < A.army) return;
    damOrder(p, k, 'wreck', true);
    const r = sendToRally(p, t % S.W, (t / S.W) | 0, Math.min(avail, 16), true, false, true);
    if (r && r.sent && r.rally) { R[k] = r.rally.id; (P.damGo = P.damGo || {})[k] = S.time; }
  });
}

/*
 * Space (spaceMap: The Ring, Orbital platforms): how a rival uses spacecraft and Point-Defence (every think).
 *   - A Launch Pad once its Bot Foundry stands, from AI_SPACE.pad s (a second from AI_SPACE.pad2 s, or a bigger army).
 *   - Its yards build a Dropship (with a gap to fly over: aiAir flies the warbots across in it, as it would in a Cargo
 *     Plane), a Shuttle (from AI_SPACE.shuttle s) and, Medium and up, Gunships (from AI_SPACE.gun s, up to its `guns`).
 *   - The Shuttle keeps its cut-off places stocked (Supply by air: an Outpost or Depot of its no road from home reaches)
 *     and, short of Ore or Crystal, tows a passing asteroid of it home (once every AI_SPACE.towGap s).
 *   - The Gunships go after the richest enemy building no Point-Defence Turret covers (its range and `pdMargin` more),
 *     a new target every AI_SPACE.gunEvery s; with none, they wait on guard at their pad.
 *   - Point-Defence: one from AI_SPACE.pd s, and one more for every two enemy Gunships (up to `pdMost`), at once if the
 *     enemy has any.
 *   - Its Outposts lean toward the derelict modules no one holds (aiSearchSpot: one its land would take in, and the way
 *     to the nearest on that ground), and from AI_SPACE.grab s it goes after one (aiSpaceGrab, every `grabEvery` s): an
 *     Outpost site whose land takes the module in, the Salvage Hulk with its haul first (`grabValue`). Where its Workers
 *     can walk, they build it as any site; on a rock no one can walk to (The Ring), Medium and up, a Dropship lands
 *     `grabWorkers` Workers there first (no warbots: its defence stays home; Workers landed let an Outpost go up there and
 *     build it: footLanded), then the site goes up and the Shuttle flies it its goods (Supply by air). Not while it is short of Workers or an army (`grabArmy` of its threshold), nor more than one at a
 *     time; a site not built in `grabGive` s is called off, and the next waits `grabGap` s.
 */
const AI_SPACE = { pad: 360, pad2: 900, shuttle: 480, gun: 720, guns: { easy: 0, medium: 1, normal: 2, hard: 3, warlord: 3, sovereign: 3 }, gunEvery: 20, pdMargin: 1.5,
  pd: 840, pdMost: 3, towGap: 150, towShort: 25, supplyEvery: 30,
  grab: 540, grabEvery: 15, grabGive: 420, grabGap: 90, grabWorkers: 2, grabArmy: 0.6, grabValue: { hulk: 30, dock: 20, solar: 16 } };
/** How much a rival's Gunships want to wreck each kind of enemy building (the rest: 2). */
const AI_GUN_VALUE = { launchpad: 9, foundry: 8, smelter: 7, fab: 7, refinery: 6, armory: 6, generator: 5, pump: 4, mine: 4, tap: 4, depot: 3, outpost: 3, turret: 3, minigun: 3, charger: 3 };

/** How many Launch Pads rival p wants now. */
function aiPads(p, me, kinds) {
  if (S.vf && S.space && !worldBan('launchpad')) return S.time < AI_VOID.pad || !me.some((b) => b.type === 'smelter' && b.built) ? 0 : S.time >= AI_SPACE.pad2 ? 2 : 1; // (The Void Fleet: its Line Ships come off a pad)
  if (S.grave && S.space && !worldBan('launchpad')) return S.time < AI_GRAVE.pad || !me.some((b) => b.type === 'smelter' && b.built) ? 0 : S.time >= AI_SPACE.pad2 || aiArmyOf(p) >= AI_AIR.second ? 2 : 1; // (The Graveyard: salvage is the economy)
  if (!S.space || worldBan('launchpad') || !me.some((b) => b.type === 'foundry' && b.built)) return 0;
  if (S.time < AI_SPACE.pad) return 0;
  return S.time >= AI_SPACE.pad2 || aiArmyOf(p) >= AI_AIR.second ? 2 : 1;
}
/**
 * The derelict module rival p goes after next, and where an Outpost of its would take it in: { m, i, j, foot } (foot: its
 * Workers can walk there from home; else the spot is on a deck or rock they can only be landed on, where it may go once
 * they stand there: footLanded) or null. Only one out in no one's land yet (one in a rival's is a war aim, one in ours
 * is coming) with no enemy warbots by it, the Salvage Hulk while its haul is in it first (AI_SPACE.grabValue), the nearer
 * home the better. `only`: that module alone.
 */
/** Can rival p's Workers get to area z (home, a store or fort of its there, or Workers of its standing there)? */
function aiWorkersReach(p, z) {
  if (z === homeZone(p)) return true;
  for (const b of S.buildings) if (!b.dead && b.owner === p && b.built && (BDEFS[b.type].store || BDEFS[b.type].mil) && S.zone[tIdx(b.x, b.y)] === z) return true;
  return S.bots.some((u) => u.owner === p && u.type === 'worker' && footBot(u) && S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))] === z);
}
function aiGrabSpot(p, L, only) {
  const R = BDEFS.outpost.terr - 1.5, R0 = Math.ceil(R), hz = homeZone(p);
  let best = null, bs = -Infinity;
  for (const m of S.space.mods) {
    if ((only && m !== only) || m.owner >= 0 || S.owner[m.st] >= 0 || (m.k === 'hulk' && m.done)) continue;
    if (S.bots.some((v) => !v.dead && v.owner >= 0 && v.owner !== p && foes(v.owner, p) && isArmy(v) && botArmed(v) && dist2(v.x, v.y, m.x + 1, m.y + 1) <= 64)) continue; // (not into a rival's guns)
    const si = m.st % S.W, sj = (m.st / S.W) | 0, z = S.zone[m.st], walk = reachZone(p, m.st) && aiWorkersReach(p, z); // (warbots of ours standing there alone make it a place to build, not one its Workers get to: footLanded)
    for (let j = sj - R0; j <= sj + R0; j++) for (let i = si - R0; i <= si + R0; i++) {
      if (!inMap(i, j)) continue;
      const t = tIdx(i, j);
      if (S.zone[t] !== z || dist2(i, j, si, sj) > R * R || (S.owner[t] >= 0 && S.owner[t] !== p)) continue;
      const s = AI_SPACE.grabValue[m.k] - dist(i, j, L.x, L.y) * 0.3 + (z === hz ? 6 : 0);
      if (s <= bs || wouldBlock(t)) continue;
      const r = canPlace(p, 'outpost', i, j, true);
      if (!r.ok && (walk || !/cannot reach this spot/.test(r.reason) || reachMap(p)[t] > BUILD_REACH - 2)) continue; // (out of reach on foot: all but that is checked, and a tile or two inside its reach, for a road side)
      bs = s; best = { m, i, j, foot: z === hz || walk };
    }
  }
  return best;
}

/**
 * Rival p's grab of a derelict module (P.spGrab: { mod, i, j, foot, site, since, sent }): see AI_SPACE. Where it walks,
 * the site goes up at once; out on a rock, the Dropship lands Workers first (they make the rock a place an Outpost can
 * go: footLanded), then the site goes up and the Shuttle flies it its goods.
 */
function aiSpaceGrab(p, me, lvl, L) {
  const P = S.players[p], G = P.spGrab;
  P.spGrabT = S.time;
  const ready = () => aiPlanes(p).ready.find((u) => (u.bat ?? 100) > 50);
  if (G) {
    const m = S.space.mods.find((q) => q.id === G.mod), b = G.site ? getE(G.site) : null;
    const live = m && modHolder(m) < 0 && S.time - G.since < AI_SPACE.grabGive && (!G.site || (b && !b.dead && b.owner === p && !b.built));
    if (live && !G.site) {
      // Out on a rock: once its Workers stand there, the site; until then a Dropship lands them (again, if none got there).
      const z = S.zone[tIdx(G.i, G.j)];
      if (S.bots.some((u) => u.owner === p && u.type === 'worker' && footBot(u) && S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))] === z)) { // (its Workers, not only warbots: they build it)
        const T = canPlace(p, 'outpost', G.i, G.j, true).ok ? G : aiGrabSpot(p, L, m);
        if (T && placeSite(p, 'outpost', T.i, T.j).ok) { const s = getE(S.bAt[tIdx(T.i, T.j)]); if (s) { G.site = s.id; s.airSupply = true; } }
        else G.since = -1e9; // (nowhere it may go after all: given up)
      } else if (!G.sent || (S.time - G.sent > 150 && !S.bots.some((u) => !u.dead && u.owner === p && u.mission && u.type === 'dropship'))) {
        const ds = ready();
        if (ds && !orderSquad(p, ds, G.i, G.j, null, 'worker', AI_SPACE.grabWorkers)) G.sent = S.time;
      }
      return;
    }
    if (live) return;
    if (b && !b.dead && b.owner === p && !b.built) demolish(b); // (given up: the site called off)
    P.spGrab = null; P.spGrabLast = S.time;
    return;
  }
  if (S.time - (P.spGrabLast ?? -999) < AI_SPACE.grabGap || aiSiteCount(p) >= lvl.maxSites || !aiAffordable(p, 'outpost')) return;
  if (warOn() && aiArmyOf(p) < lvl.threshold * AI_SPACE.grabArmy) return; // (its defence first)
  let nW = 0;
  for (const u of S.bots) if (!u.dead && u.owner === p && u.type === 'worker') nW++;
  if (nW < AI_ENOUGH + AI_SPACE.grabWorkers) return;
  const T = aiGrabSpot(p, L);
  if (!T) return;
  if (T.foot) {
    if (!placeSite(p, 'outpost', T.i, T.j).ok) return;
    const b = getE(S.bAt[tIdx(T.i, T.j)]);
    if (b) P.spGrab = { mod: T.m.id, i: T.i, j: T.j, foot: 1, site: b.id, since: S.time, sent: 0 };
    return;
  }
  // Out on a rock: a Dropship to land the Workers (ordered if there is none: aiSpace) and a Shuttle to fly the goods.
  if (S.difficulty === 'easy' || botBanned(p, 'dropship') || botBanned(p, 'shuttle')) return;
  P.spWantDrop = 1;
  const ds = ready();
  if (!ds || !S.bots.some((u) => !u.dead && u.owner === p && u.type === 'shuttle')) return;
  if (orderSquad(p, ds, T.i, T.j, null, 'worker', AI_SPACE.grabWorkers)) return;
  P.spGrab = { mod: T.m.id, i: T.i, j: T.j, foot: 0, site: 0, since: S.time, sent: S.time };
}

/** How many Point-Defence Turrets rival p wants now. */
function aiPDs(p) {
  if (!S.space || !warOn() || worldBan('pdturret')) return 0;
  let foeGuns = 0;
  for (const u of S.bots) if (!u.dead && BOTS[u.type].gunship && foes(u.owner, p)) foeGuns++;
  if (!foeGuns && S.time < AI_SPACE.pd) return 0;
  return Math.min(AI_SPACE.pdMost, 1 + Math.floor(foeGuns / 2));
}

/** Rival p's craft of `kind`, built and on order at its pads. */
function aiCraftCount(p, me, kind) {
  let n = 0;
  for (const u of S.bots) if (!u.dead && u.owner === p && u.type === kind) n++;
  for (const b of me) if (b.built && BDEFS[b.type].pad && b.yard && b.yard[kind] > 0) n += b.yard[kind];
  return n;
}
/** Order one more `kind` at a pad of p's with room for it (the emptiest first). */
function aiOrderCraft(p, me, kind) {
  const pads = me.filter((b) => b.built && BDEFS[b.type].pad && !b.dead);
  let best = null, bn = Infinity;
  for (const b of pads) {
    const n = padCraft(b).length + (b.yard ? sumValues(b.yard) : 0);
    if (n < SPACE.holds && n < bn) { bn = n; best = b; }
  }
  if (best) orderAtYard(best, kind, 1);
  return !!best;
}

/** The enemy building rival p's Gunships go after: the most worth wrecking that no Point-Defence covers, nearer home first. */
function aiGunTarget(p, from) {
  const pds = S.buildings.filter((e) => !e.dead && e.built && e.owner >= 0 && foes(e.owner, p) && BDEFS[e.type].pd);
  const R = BDEFS.pdturret.range + AI_SPACE.pdMargin;
  let best = null, bs = -Infinity;
  for (const b of S.buildings) {
    if (b.dead || !b.built || b.owner < 0 || !foes(b.owner, p) || isWild(b.owner) || BDEFS[b.type].wild || BDEFS[b.type].pd || BDEFS[b.type].viaduct || BDEFS[b.type].ropeway || BDEFS[b.type].barrier || captureOnly(b)) continue; // (never the spans: its own army crosses on the land they join)
    const c = bCentre(b);
    if (pds.some((d) => dist2(d.x + 0.5, d.y + 0.5, c.x, c.y) <= R * R)) continue;
    const s = (AI_GUN_VALUE[b.type] || 2) - dist(c.x, c.y, from.x, from.y) * 0.06 + (S.grave && arbHolder() === b.owner && aiArbFort(b) ? 8 : 0); // (The Graveyard: what holds the Arbiter)
    if (s > bs) { bs = s; best = b; }
  }
  return best;
}

function aiSpace(p, me, kinds, lvl) {
  const P = S.players[p], L = getE(P.lander);
  if (!L || L.dead) return;
  const pads = me.filter((b) => b.built && BDEFS[b.type].pad);
  if (!pads.length) return;
  // The craft: a Dropship for a gap (aiAir flies it) or a derelict on a rock no one walks to (aiSpaceGrab), a Shuttle, Gunships.
  if ((aiAirFoes(p).length || P.spWantDrop) && aiCraftCount(p, me, 'dropship') < 1) aiOrderCraft(p, me, 'dropship');
  if (S.time >= AI_SPACE.shuttle && aiCraftCount(p, me, 'shuttle') < 1) aiOrderCraft(p, me, 'shuttle');
  if (S.grave) { aiGrave(p, me, L); aiGraveJam(p, lvl); aiStranded(p, lvl); } // (The Graveyard: salvage, Drop Outposts onto the hulks, the Arbiter, and a rival's hold of it jammed)
  else aiSpacePost(p, me, L); // (The Ring, Orbital platforms: a Drop Outpost by Shuttle beside a derelict no walk reaches)
  const gunWant = warOn() && S.time >= AI_SPACE.gun ? AI_SPACE.guns[S.difficulty] ?? 1 : 0;
  if (aiCraftCount(p, me, 'gunship') < gunWant) aiOrderCraft(p, me, 'gunship');
  // Logistics: its places no road from home reaches are supplied by Shuttle.
  if (S.time - (P.spSupT ?? -999) >= AI_SPACE.supplyEvery && S.bots.some((u) => !u.dead && u.owner === p && u.type === 'shuttle')) {
    P.spSupT = S.time;
    for (const b of me) if (b.built && !b.airSupply && (BDEFS[b.type].mil || BDEFS[b.type].store) && b.type !== 'lander' && !BDEFS[b.type].pad && airSuppliable(b) && !onHomeNet(b)) b.airSupply = true;
  }
  // Towing: short of Ore or Crystal, a passing asteroid of it.
  if (!S.grave && S.time - (P.spTowT ?? -999) >= AI_SPACE.towGap) {
    const sh = S.bots.find((u) => !u.dead && u.owner === p && u.type === 'shuttle' && !u.mission && !u.sf && craftPad(u) && u.inside === craftPad(u).id && u.bat > 60);
    if (sh) {
      const want = ['ore', 'crystal'].filter((g) => goodTotal(p, g) < AI_SPACE.towShort);
      const pad = craftPad(sh);
      let best = null, bd = Infinity;
      for (const r of S.space.rocks) {
        if (r.gone || r.tow || !want.includes(r.k) || r.amt < 10 || S.bots.some((v) => !v.dead && v.mission && v.mission.kind === 'tow' && v.mission.rock === r.id)) continue;
        const q = rockPos(r), d = dist2(q.x, q.y, pad.x + 1, pad.y + 1);
        if (d < bd) { bd = d; best = r; }
      }
      if (best && !orderTow(p, sh, best.id)) P.spTowT = S.time;
    }
  }
  // Derelicts: an Outpost out to one no one holds.
  if (S.time >= AI_SPACE.grab && S.time - (P.spGrabT ?? -999) >= AI_SPACE.grabEvery) aiSpaceGrab(p, me, lvl, L);
  // Gunships: off at the richest enemy building no Point-Defence covers, or home on guard.
  if (S.time - (P.spGunT ?? -999) >= AI_SPACE.gunEvery) {
    P.spGunT = S.time;
    const guns = S.bots.filter((u) => !u.dead && u.owner === p && BOTS[u.type].gunship && !u.wing); // (not a Flagship's wing: aiVoid)
    const ready = guns.filter((u) => !(u.task && u.task.type === 'attack' && gunshipGoal(u)) && u.bat >= SPACE.low + 25 && u.hp >= u.maxHp * 0.7);
    if (ready.length && warOn() && S.time >= lvl.grace) {
      const T = aiGunTarget(p, L);
      if (T) orderGunships(p, ready.map((u) => u.id), 'attack', T.id);
      else orderGunships(p, ready.filter((u) => u.task && !u.task.guard).map((u) => u.id), 'home');
    }
  }
}

/*
 * The Graveyard (S.grave): how a rival lives off salvage and fights for the Arbiter (from aiSpace, every think).
 *   - Its first Launch Pad from AI_GRAVE.pad s once a Smelter stands (no Bot Foundry needed: it would save for the pad's
 *     Alloy and Chips with no way to make them), Shuttles at once (`shuttles`, by the clock), and every
 *     idle Shuttle on its pad tows the nearest salvage wreck no one else is after home (Alloy and Chips: the economy).
 *   - While the Arbiter is not its own and it can't walk there, a Shuttle lands a Drop Outpost beside the relay, as near the
 *     middle as it may (its land takes the relay), once every AI_GRAVE.postGap s; then one on the nearest wreck nobody holds.
 *   - Its Viaducts reach for the Arbiter first (aiCrossTarget), its Outposts lean toward the relay (aiSearchSpot), and its
 *     Dropship bands and Gunships go first for the forts that hold it for a rival (aiAir, aiGunTarget: aiArbFort).
 */
const AI_GRAVE = { pad: 150, shuttles: [[150, 1], [540, 2]], towEvery: 6, postGap: 75, postMost: 4, wreckAt: 900, jamGap: 90, jamMin: 3, home: 1320 };
/**
 * The Graveyard: is building b on its owner's home hulk (its Command Base's ground) while a rival leaves that alone
 * (the first AI_GRAVE.home s)? Till then its war is for the wrecks and the Arbiter: no attack, march, storm or band by
 * Dropship goes for anything on a rival's home hulk (raids, Gunships and its defence go on as ever). Without it AI games
 * here were over in 13 to 20 minutes in five seeds of twelve, the first warbots over the spans taking a base that was
 * still being built; the owner asked for longer games. A human player's home hulk is spared the same (the owner kept it
 * so, Nov 28 2026); it holds back the rivals only, never a player.
 */
function aiGraveHomeShut(b) { return !!S.grave && S.time < AI_GRAVE.home && b.owner >= 0 && S.zone[tIdx(b.x, b.y)] === homeZone(b.owner); }
/**
 * The Graveyard: rival p's army robots out on ground no walk from home reaches (a band by Dropship that ended, a squad
 * that jammed the Arbiter, the leftovers of a storm), once every AI_STRAND.every s (the owner, Nov 29 2026). Idle ones,
 * or standing under a flag that no longer leads anywhere (not its march's, its band's, its beach's, an Army Group's, nor
 * a jam of a rival's Arbiter), go for the nearest enemy building on that ground (the Command Base first among near ties,
 * as aiAir's). With nothing there to fight (no such building, nor armed robots of a foe's) for AI_STRAND.wait s (a home hulk still spared counts as
 * nothing: aiGraveHomeShut), AI_STRAND.min or more are stranded: a Dropship parked and ready fetches them (orderFetch),
 * to the flag of a band it is gathering (P.air, not yet gone in) if there is one, else home to its pad. Ones still loose
 * twice that long with something there to fight (they can't get at it) are fetched too.
 */
const AI_STRAND = { every: 10, wait: 45, min: 2 };
function aiStranded(p, lvl) {
  const P = S.players[p];
  if (S.difficulty === 'easy' || !warOn() || S.time - (P.stT ?? -999) < AI_STRAND.every) return;
  P.stT = S.time;
  const hz = homeZone(p);
  if (hz < 0) return;
  const keep = new Set([P.march, P.air && P.air.rid, P.beach && P.beach.rid].filter(Boolean));
  const h = arbHolder(), m = graveMid(), J = GRAVE.arb.jam;
  const loose = (u) => { // (free to be sent: no orders, or under a flag that leads nowhere now)
    if (!u.task) return true;
    if (u.task.type !== 'hold') return false;
    const r = rallyById(u.task.rally);
    if (!r) return true;
    if (r.grp || keep.has(r.id) || r.landing && S.time - r.landing < 60) return false;
    return !(h >= 0 && foes(h, p) && dist2(r.x, r.y, m.x, m.y) <= J * J); // (jamming a rival's Arbiter: aiGraveJam)
  };
  const by = new Map();
  for (const u of S.bots) {
    if (u.dead || u.owner !== p || !isArmy(u) || u.inside || u.dropping || u.ferryWait || BOTS[u.type].craft) continue;
    const z = botZone(u);
    if (z < 0 || z === hz) continue;
    (by.get(z) || by.set(z, []).get(z)).push(u);
  }
  const seen = P.strand || {};
  P.strand = {};
  for (const [z, us] of by) {
    // What there is to fight on that ground.
    let tgts = [];
    for (const b of S.buildings) if (!b.dead && b.owner >= 0 && foes(b.owner, p) && !BDEFS[b.type].wild && S.zone[tIdx(b.x, b.y)] === z && !aiGraveHomeShut(b)) tgts.push(b);
    const foeBots = S.bots.filter((v) => !v.dead && v.owner >= 0 && foes(v.owner, p) && !isWild(v.owner) && !v.inside && !v.dropping && !BOTS[v.type].craft && armedThreat(v) && botZone(v) === z);
    // (Robots there still loose after being sent for 2 × AI_STRAND.wait s can't get at what is there: fetched as well.)
    const free0 = us.filter(loose);
    if (free0.length >= AI_STRAND.min) P.strand[z] = seen[z] ?? S.time;
    const stuck = free0.length >= AI_STRAND.min && S.time - P.strand[z] >= 2 * AI_STRAND.wait;
    if ((tgts.length || foeBots.length) && !stuck) {
      for (const u of us) {
        if (!loose(u)) continue;
        let tgt = null, bd = Infinity;
        for (const b of tgts) { const d = dist(b.x, b.y, u.x, u.y) - (b.type === 'lander' ? 8 : 0); if (d < bd) { bd = d; tgt = b; } }
        if (!tgt) continue; // (armed robots of a foe's only: they fight where they meet)
        const r = u.task && u.task.type === 'hold' ? rallyById(u.task.rally) : null;
        u.task = { type: 'attack', target: tgt.id }; u.path = null;
        if (r && !rallyMembers(r.id).length) S.rallies = S.rallies.filter((q) => q.id !== r.id); // (its flag, with no one left under it, comes down)
      }
      continue;
    }
    // Nothing to fight there: stranded. A Dropship fetches them once they have stood so long.
    const free = free0;
    if (free.length < AI_STRAND.min || S.time - P.strand[z] < AI_STRAND.wait) continue;
    const ds = S.bots.find((u) => !u.dead && u.owner === p && u.type === 'dropship' && !u.mission && !u.sf && craftPad(u) && u.inside === craftPad(u).id && u.bat > 60);
    if (!ds) continue;
    const pad = craftPad(ds), B = P.air, ids = free.map((u) => u.id);
    const why = B && !B.go && B.rid ? orderFetch(p, ds, ids, B.i, B.j, false) : 'home';
    if (why && orderFetch(p, ds, ids, pad.x, pad.y, true)) continue;
    (P.fetched = P.fetched || []).push({ t: S.time, n: ds.mission ? ds.mission.ids.length : 0, to: why ? 'home' : 'band' });
    P.strand[z] = S.time; // (the next trip, if more stand there, after the same wait)
  }
}

/** The Ring and Orbital platforms: a rival's Shuttle lands a Drop Outpost beside a derelict module no walk reaches, once every `gap` s from `at` s, at most `most` Drop Outposts. */
const AI_SPACE_POST = { at: 600, gap: 120, most: 2 };

/** A tile within R of (cx, cy), on area `zone`, where Shuttle sh of rival p may land a Drop Outpost (nearest first), or null. */
function aiPostNear(p, sh, cx, cy, zone, R) {
  const c = [];
  for (let j = Math.floor(cy - R); j <= Math.ceil(cy + R); j++) for (let i = Math.floor(cx - R); i <= Math.ceil(cx + R); i++) {
    if (!inMap(i, j) || S.zone[tIdx(i, j)] !== zone) continue;
    c.push([dist2(i + 0.5, j + 0.5, cx, cy), i, j]);
  }
  const L = getE(S.players[p].lander), near = (q) => (L ? dist2(q[1], q[2], L.x, L.y) : 0); // (a tie: the tile nearer our own base, so both colonies land alike)
  c.sort((a, b) => a[0] - b[0] || near(a) - near(b) || a[1] - b[1] || a[2] - b[2]);
  for (const [, i, j] of c.slice(0, 40)) if (!shuttleOutpostBlocked(p, sh, i, j)) return { i, j };
  return null;
}

/**
 * The Graveyard: a rival holds the Arbiter, so rival p lands warbots by Dropship beside its relay to jam it (within
 * GRAVE.arb.jam of its middle), once every AI_GRAVE.jamGap s, when it has a Dropship parked, no band of its own in the air
 * (aiAir) and at least AI_GRAVE.jamMin warbots to spare, and none of its own already there.
 */
function aiGraveJam(p, lvl) {
  const P = S.players[p], h = arbHolder();
  // The Arbiter ours now: the squads it landed to jam it stand down (home, if they can walk there; else free, and aiAir
  // sends them at the nearest enemy building there). Left under their flags, ten warbots of a colony that had long held
  // the Arbiter stood by its relay for 50 minutes, out of every march, while its rival had three (seed 2).
  if (h === p) {
    const m = graveMid(), hz = homeZone(p), air = P.air && P.air.rid;
    for (const r of S.rallies.slice()) {
      if (r.owner !== p || r.grp || r.id === P.march || r.id === air || dist2(r.x, r.y, m.x, m.y) > GRAVE.arb.jam * GRAVE.arb.jam) continue;
      for (const u of rallyMembers(r.id)) { if (S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))] === hz) callBack(u); else { u.task = null; u.path = null; } }
      S.rallies = S.rallies.filter((q) => q.id !== r.id);
    }
  }
  if (h < 0 || !foes(h, p) || !warOn() || S.difficulty === 'easy' || S.time < lvl.grace || P.air || S.time - (P.grJamT ?? -999) < AI_GRAVE.jamGap) return;
  const m = graveMid(), J = GRAVE.arb.jam;
  if (S.bots.some((v) => !v.dead && v.owner === p && isArmy(v) && !v.inside && dist2(v.x, v.y, m.x, m.y) <= J * J)) return;
  const ds = S.bots.find((u) => !u.dead && u.owner === p && u.type === 'dropship' && !u.mission && !u.sf && craftPad(u) && u.inside === craftPad(u).id && u.bat > 60);
  if (!ds) return;
  const pad = craftPad(ds), avail = rallyAvailable(p, pad.x, pad.y, true);
  if (avail < AI_GRAVE.jamMin) return;
  P.grJamT = S.time;
  let best = null, bd = Infinity;
  for (let j = Math.floor(m.y - J); j <= Math.ceil(m.y + J); j++) for (let i = Math.floor(m.x - J); i <= Math.ceil(m.x + J); i++) {
    if (!inMap(i, j)) continue;
    const t = tIdx(i, j), d0 = dist2(i + 0.5, j + 0.5, m.x, m.y), d = d0 + dist2(i, j, pad.x, pad.y) * 1e-4; // (a tie: the side nearer its own pad, so both colonies land alike)
    if (d0 > (J - 1) * (J - 1) || d >= bd || !craftLandable(t, ds) || rampTile(t) < 0) continue;
    bd = d; best = { i, j };
  }
  if (best) orderSquad(p, ds, best.i, best.j, null, 'warbot', Math.min(BOTS.dropship.seats, avail));
}

/** The Ring and Orbital platforms: rival p's Shuttle lands a Drop Outpost beside a derelict module it doesn't hold, on ground it can't walk to and no one holds. */
function aiSpacePost(p, me, L) {
  const P = S.players[p];
  if (!S.space || S.time < AI_SPACE_POST.at || S.time - (P.spPostT ?? -999) < AI_SPACE_POST.gap || !warOn()) return;
  if (me.filter((b) => b.type === 'dropost').length >= AI_SPACE_POST.most || !aiAffordable(p, 'dropost')) return;
  if (S.bots.some((u) => !u.dead && u.owner === p && u.mission && u.mission.kind === 'outpost')) return;
  const sh = S.bots.find((u) => !u.dead && u.owner === p && u.type === 'shuttle' && !u.mission && !u.sf && craftPad(u) && u.inside === craftPad(u).id && u.bat > 55);
  if (!sh) return;
  P.spPostT = S.time;
  const home = S.zone[tIdx(L.x, L.y)];
  let best = null, bd = Infinity;
  for (const m of S.space.mods) {
    if (modHolder(m) === p || (m.k === 'hulk' && m.done)) continue;
    const z = S.zone[m.st], si = m.st % S.W, sj = (m.st / S.W) | 0;
    if (z < 0 || z === home || S.owner[m.st] >= 0) continue;
    const d = dist2(si, sj, L.x, L.y);
    if (d < bd) { bd = d; best = { si, sj, z }; }
  }
  if (!best) return;
  const spot = aiPostNear(p, sh, best.si + 0.5, best.sj + 0.5, best.z, 3);
  if (spot) orderShuttleOutpost(p, sh, spot.i, spot.j);
}

/** Does building b hold the Arbiter's relay in its land (a fort within its ring of the relay's middle)? */
function aiArbFort(b) {
  const m = graveMid(), r = BDEFS[b.type].terr || 0;
  return r > 0 && dist(b.x + 0.5, b.y + 0.5, m.x, m.y) <= r + 2.5;
}

function aiGrave(p, me, L) {
  const P = S.players[p];
  let want = 0;
  for (const [t, n] of AI_GRAVE.shuttles) if (S.time >= t) want = n;
  if (aiCraftCount(p, me, 'shuttle') < want) aiOrderCraft(p, me, 'shuttle');
  const idle = S.bots.filter((u) => !u.dead && u.owner === p && u.type === 'shuttle' && !u.mission && !u.sf && craftPad(u) && u.inside === craftPad(u).id && u.bat > 55);
  if (!idle.length) return;
  // A Drop Outpost onto the Arbiter's hulk (or, later, a wreck nobody holds).
  const posts = me.filter((b) => b.type === 'dropost').length, flying = S.bots.some((u) => !u.dead && u.owner === p && u.mission && u.mission.kind === 'outpost');
  if (!flying && posts < AI_GRAVE.postMost && S.time - (P.grPostT ?? -999) >= AI_GRAVE.postGap && warOn() && aiAffordable(p, 'dropost')) {
    P.grPostT = S.time;
    const spot = aiGravePostSpot(p, L);
    if (spot) { const u = idle.shift(); if (orderShuttleOutpost(p, u, spot.i, spot.j)) idle.unshift(u); }
  }
  // Every other idle Shuttle tows the nearest salvage home (a few seconds apart).
  if (!idle.length || S.time - (P.grTowT ?? -999) < AI_GRAVE.towEvery) return;
  P.grTowT = S.time;
  const sh = idle[0], pad = craftPad(sh);
  let best = null, bd = Infinity;
  for (const r of S.space.rocks) {
    if (r.gone || r.tow || r.k !== 'salvage' || S.bots.some((v) => !v.dead && v.mission && v.mission.kind === 'tow' && v.mission.rock === r.id)) continue;
    const q = rockPos(r), d = dist2(q.x, q.y, pad.x + 1, pad.y + 1);
    if (d < bd) { bd = d; best = r; }
  }
  if (best) orderTow(p, sh, best.id);
}

/** Where rival p's Shuttle lands its next Drop Outpost: beside the Arbiter's relay while it isn't ours, else on the nearest wreck nobody holds. {i, j} or null. */
function aiGravePostSpot(p, L) {
  const W = S.W, home = S.zone[tIdx(L.x, L.y)], m = graveMid(), mz = S.zone[tIdx(Math.floor(m.x), Math.floor(m.y))];
  const sh = S.bots.find((u) => !u.dead && u.owner === p && u.type === 'shuttle' && !u.mission && !u.sf && craftPad(u) && u.inside === craftPad(u).id);
  if (!sh) return null;
  const tryNear = (cx, cy, zone, R) => aiPostNear(p, sh, cx, cy, zone, R);
  // The Arbiter: ours by land unless walking there (our Viaducts) already does it.
  if (S.grave.owner !== p && mz >= 0 && mz !== home) { const s = tryNear(m.x, m.y, mz, BDEFS.dropost.terr); if (s) return s; }
  if (S.time < AI_GRAVE.wreckAt) return null;
  // A wreck no one holds yet, nearest home.
  let best = null, bd = Infinity;
  for (const h of S.grave.hulks) {
    if (h.kind !== 'bridge' && h.kind !== 'far') continue;
    const cx = (h.x0 + h.x1 + 1) / 2, cy = (h.y0 + h.y1 + 1) / 2, z = S.zone[tIdx(Math.floor(cx), Math.floor(cy))];
    if (z < 0 || z === home) continue;
    let held = false;
    for (let j = h.y0; j <= h.y1 && !held; j++) for (let i = h.x0; i <= h.x1; i++) if (S.owner[j * W + i] >= 0) { held = true; break; }
    if (held) continue;
    const d = dist2(cx, cy, L.x, L.y);
    if (d < bd) { bd = d; best = { cx, cy, z }; }
  }
  return best ? tryNear(best.cx, best.cy, best.z, 4) : null;
}

/*
 * The Void Fleet (S.vf; space expansion, phase 3): how a rival fights with its Flagship and Line Ships (from aiThink, every
 * think, beside aiSpace). The stall lessons of tools/ai-persistence-test.js kept in mind: every order is given again each
 * AI_VOID.every s (none waits on a state that may never come), a strike that has gone on AI_VOID.strikeMax s without the
 * enemy Flagship's hull going down is called off and a fresh one comes later, and past AI_VOID.late s it strikes with
 * whatever it has (no waiting for an edge that never comes).
 *   - Its first Launch Pad from AI_VOID.pad s once a Smelter stands (aiPads). Line Ships: `lines` [time s, how many]
 *     (CAPITAL.line.most at most), ordered at a Launch Pad (its parts are brought to it, a yard's hopper) or, when its
 *     Command Base has their parts spare, on the Flagship's deck. Gunships for its wing: `wing` [time s, how many].
 *   - Crystal: a Tap for its home station's Crystal no Tap reaches (the far corner's field), once its nearer fields are
 *     tapped or it is short (aiVoidTap: `tapAt`, `tapGap`, `tapLow`, `tapMin`, `tapFar`).
 *   - Guard (by default): the Line Ships escort the Flagship (no order) and the Flagship holds at its station, `hold`
 *     tiles out toward the middle; enemy capital ships within `near` tiles of it, or of the Command Base, are hunted.
 *   - Strike, once it has the edge (its fleet `edge` times the enemy's, `strikeLines` Line Ships at least) or past `late`:
 *     the Line Ships go for the enemy Flagship (an enemy Line Ship much nearer first) and the Flagship follows `behind`
 *     tiles back, so they rearm close, while its hull is `follow` or more (with the enemy out of Line Ships, it closes to its
 *     main battery's reach and joins in while its hull is `duel` or more: a lone Line Ship can't outfight a Flagship's battery); its wing goes at the enemy's Line Ships. Called off when its Flagship's hull is
 *     under `flee` (home it goes), its Line Ships are thinned out, or `strikeMax` s go by without the enemy Flagship's hull
 *     going down; the next waits `strikeGap` s.
 */
const AI_VOID = { pad: 240, fuelAt: 600, fuelLow: 15, every: 8, follow: 0.6, duel: 0.45, mend: [0.35, 0.8], pd: [[600, 1], [1200, 2], [1680, 3]], dis: [[900, 1], [1500, 2]], defGap: 30, lines: [[420, 1], [780, 2], [1140, 3], [1500, 4]], wing: [[900, 1], [1500, 2]], hold: 3, near: 16, edge: 1.3, strikeLines: 3, late: 1800, strikeMax: 420, strikeGap: 120, behind: 12, flee: 0.45,
  tapAt: 360, tapGap: 20, tapLow: 20, tapMin: 20, tapFar: 8 };

/**
 * Rival p's defences round its Flagship's guard spot `home` on its station, once every AI_VOID.defGap s: Point-Defence
 * Turrets (`pd` [time s, how many]; one more once the enemy has Line Ships) and Disruptor Towers (`dis`: they drain a
 * capital ship's shield three times as fast), each on its own station within 6 tiles of the spot.
 */
function aiVoidDefence(p, home, lvl) {
  const P = S.players[p];
  if (S.difficulty === 'easy' || S.time - (P.vfDefT ?? -999) < AI_VOID.defGap || aiSiteCount(p) >= lvl.maxSites) return;
  P.vfDefT = S.time;
  const foeLines = S.bots.some((u) => !u.dead && u.type === 'line' && u.owner >= 0 && foes(u.owner, p));
  for (const [type, list, more] of [['pdturret', AI_VOID.pd, foeLines ? 1 : 0], ['disruptor', AI_VOID.dis, 0]]) {
    if (worldBan(type)) continue;
    const want = aiByClock(list) + more;
    let have = 0;
    for (const b of S.buildings) if (!b.dead && b.owner === p && b.type === type && dist(b.x + 0.5, b.y + 0.5, home.x, home.y) <= 7) have++;
    if (have >= want || !aiAffordable(p, type)) continue;
    let best = null, bs = -Infinity;
    for (let j = Math.floor(home.y - 6); j <= Math.ceil(home.y + 6); j++) for (let i = Math.floor(home.x - 6); i <= Math.ceil(home.x + 6); i++) {
      if (!inMap(i, j) || !vfOnStation(p, i, j)) continue;
      const d = dist(i + 0.5, j + 0.5, home.x, home.y);
      if (d > 6 || d < 1.5) continue;
      let near = 9;
      for (const b of S.buildings) if (!b.dead && b.owner === p && (b.type === 'pdturret' || b.type === 'disruptor')) near = Math.min(near, dist(i, j, b.x, b.y));
      const ci = p === 0 ? i : S.W - 1 - i, cj = p === 0 ? j : S.H - 1 - j, sc = Math.min(near, 4) * 2 - Math.abs(d - 3.5) - (ci * 1e-7 + cj * 1e-5); // (a tie: the same spot as its twin would pick, turned half round)
      if (sc <= bs || !canPlace(p, type, i, j).ok || wouldBlock(tIdx(i, j))) continue;
      bs = sc; best = { i, j };
    }
    if (best) { placeSite(p, type, best.i, best.j); return; }
  }
}
/**
 * The Void Fleet: rival p's Crystal Tap for the Crystal on its home station no Tap of its reaches yet (the far corner's
 * field, the reserve), once every AI_VOID.tapGap s from AI_VOID.tapAt s: once its nearer fields are tapped (no untapped
 * Crystal left within AI_VOID.tapFar tiles of its Command Base) and it holds under twice AI_VOID.tapLow, or it is short
 * of Crystal (under AI_VOID.tapLow in all its stores), and AI_VOID.tapMin or more lies out of every Tap's reach. One site
 * past its limit is allowed for it (its sites are hardly ever under the limit). (With 40 or more in store the Tap's
 * Cement and Worker went to it all the same, and on seed 7 both colonies, short of Ore, built no Line Ship in 70 minutes.) The spot whose
 * reach takes in the most of that Crystal, the nearer its Command Base the better (a tie: its twin's spot, turned half
 * round). Its usual planning (aiSearchSpot) weighs a field by its tiles near the Command Base, and left the far corner's
 * 49 Crystal to the last half of the game, or for good (seed 2: colony 0's from minute 20, colony 1's from 26).
 */
function aiVoidTap(p, me, lvl, L) {
  const P = S.players[p], st = S.vf.st[p];
  if (!st || S.time < AI_VOID.tapAt || S.time - (P.vfTapT ?? -999) < AI_VOID.tapGap || worldBan('tap') || aiSiteCount(p) > lvl.maxSites) return; // (one site past its limit: its sites are never fewer than the limit for long)
  P.vfTapT = S.time;
  if (me.some((b) => b.type === 'tap' && !b.built) || !aiAffordable(p, 'tap')) return;
  const R = BDEFS.tap.radius, R2 = R * R + 0.3, taps = me.filter((b) => b.type === 'tap');
  const left = [];
  for (let j = st.y0; j <= st.y1; j++) for (let i = st.x0; i <= st.x1; i++) {
    const t = tIdx(i, j);
    if (S.res[t] !== R_CRYSTAL || !(S.amt[t] > 0) || (S.owner[t] >= 0 && S.owner[t] !== p)) continue;
    if (!taps.some((b) => dist2(b.x, b.y, i, j) <= R2)) left.push([i, j, S.amt[t]]);
  }
  if (!left.length) return;
  const total = left.reduce((n, q) => n + q[2], 0);
  if (total < AI_VOID.tapMin) return;
  const cr = goodTotal(p, 'crystal');
  if (cr >= AI_VOID.tapLow * 2 || (cr >= AI_VOID.tapLow && left.some((q) => dist(q[0], q[1], L.x, L.y) < AI_VOID.tapFar))) return; // (a nearer field untapped and not short, its usual planning sees to that; plenty in store, no Tap's cost and Worker yet)
  let best = null, bs = -Infinity;
  for (let j = st.y0; j <= st.y1; j++) for (let i = st.x0; i <= st.x1; i++) {
    let got = 0;
    for (const q of left) if (dist2(q[0], q[1], i, j) <= R2) got += q[2];
    if (got < AI_VOID.tapMin) continue;
    const ci = p === 0 ? i : S.W - 1 - i, cj = p === 0 ? j : S.H - 1 - j;
    const sc = got - dist(i, j, L.x, L.y) * 0.5 - (ci * 1e-7 + cj * 1e-5); // (a tie: the spot its twin would pick, turned half round)
    if (sc <= bs || !canPlace(p, 'tap', i, j).ok || wouldBlock(tIdx(i, j))) continue;
    bs = sc; best = { i, j };
  }
  if (!best) return;
  const r = placeSite(p, 'tap', best.i, best.j);
  if (r && r.ok && r.building) r.building.prio = 'high';
}
/** Is tile (i, j) on player p's home station (S.vf.st[p])? */
function vfOnStation(p, i, j) { const r = S.vf.st[p]; return !!r && i >= r.x0 && i <= r.x1 && j >= r.y0 && j <= r.y1; }

/** Rival p's fleet strength: its Line Ships' hulls and shields, a little for each Gunship. */
function aiFleetPower(p) {
  let n = 0;
  for (const u of S.bots) {
    if (u.dead || u.owner !== p) continue;
    if (u.type === 'line') n += (u.hp + (u.cs || 0)) / (u.maxHp + CAPITAL.line.sh);
    else if (BOTS[u.type].gunship) n += 0.25;
  }
  return n;
}
/** How many rival p wants by now, from a list of [time s, how many]. */
function aiByClock(list) { let n = 0; for (const [t, k] of list) if (S.time >= t) n = k; return n; }

function aiVoid(p, me, lvl) {
  const P = S.players[p], F = flagshipOf(p), L = getE(P.lander);
  if (!F || !L || L.dead || !warOn() || S.time - (P.vfT ?? -999) < AI_VOID.every) return;
  P.vfT = S.time;
  const foe = S.players.find((Q) => Q.id !== p && !Q.absent && !Q.out && foes(Q.id, p)), EF = foe ? flagshipOf(foe.id) : null;
  // The fleet: Line Ships ordered at a pad (or on the Flagship's deck when the Command Base has their parts), Gunships for its wing.
  const wantLines = Math.min(CAPITAL.line.most, S.difficulty === 'easy' ? Math.min(2, aiByClock(AI_VOID.lines)) : aiByClock(AI_VOID.lines));
  if (lineCount(p, true) < wantLines && !botBanned(p, 'line')) {
    const pad = me.find((b) => b.built && BDEFS[b.type].pad && !(b.yard && b.yard.line > 0));
    const rd = BOTS.line.round, spare = Object.keys(rd).every((g) => (L.stock[g] || 0) - (L.res[g] || 0) >= rd[g] * 2);
    if (spare || !pad) orderAtFlag(F, 'line', 1); else orderAtYard(pad, 'line', 1);
  }
  const wantWing = S.difficulty === 'easy' ? 0 : aiByClock(AI_VOID.wing), wing = wingCraft(F).length + ((F.yard && F.yard.gunship) || 0);
  if (wing < Math.min(wantWing, CAPITAL.flagship.wing) && !botBanned(p, 'gunship')) orderAtFlag(F, 'gunship', 1);
  const lines = S.bots.filter((u) => !u.dead && u.owner === p && u.type === 'line');
  const caps = S.bots.filter((u) => !u.dead && BOTS[u.type].capital && u.owner >= 0 && foes(u.owner, p));
  // Its station: where the Flagship holds on guard, over its home station's far edge (its Point-Defence and Disruptors
  // round it there: aiVoidDefence), and those defences.
  const st = S.vf.st[p] || S.vf.st[0], home = P.vfHome || (P.vfHome = { x: F.x, y: p === 0 ? st.y0 + AI_VOID.hold : st.y1 + 1 - AI_VOID.hold }); // (the twins of each other: world units, a tile row y spanning y to y + 1)
  aiVoidDefence(p, home, lvl);
  aiVoidTap(p, me, lvl, L);
  // Strike: on with the edge (or late), off when the Flagship is hurt, the Line Ships are thinned out, or it has gone on too long.
  const mine = aiFleetPower(p), theirs = foe ? aiFleetPower(foe.id) : 0;
  // (late, with no Line Ships on either side, the Flagships go at each other: two colonies short of Alloy that never
  // built one sat out a 70-minute game, seed 7)
  const foeLines = caps.some((v) => v.type === 'line');
  if (P.vfStrike) {
    const S0 = P.vfStrike;
    if (EF && EF.hp < S0.hp0 - 20) { S0.hp0 = EF.hp; S0.t = S.time; } // (it is telling: the clock starts again)
    if (!EF || (F.hp < F.maxHp * AI_VOID.flee && S.time < AI_VOID.late) || lines.length < (S.time >= AI_VOID.late ? (foeLines ? 1 : 0) : 2) || S.time - S0.t > AI_VOID.strikeMax) { P.vfStrike = null; P.vfStrikeEnd = S.time; }
  } else if (EF && S.time >= lvl.grace && S.time - (P.vfStrikeEnd ?? -999) >= AI_VOID.strikeGap && (F.hp >= F.maxHp * 0.7 || S.time >= AI_VOID.late) &&
    ((lines.length >= AI_VOID.strikeLines && mine >= theirs * AI_VOID.edge) || (S.time >= AI_VOID.late && (lines.length >= 1 || !foeLines)))) {
    P.vfStrike = { t: S.time, hp0: EF.hp };
  }
  // A Line Ship badly hurt pulls back to the Flagship to be mended (and goes back in once it is).
  for (const u of lines) { if (u.hp < u.maxHp * AI_VOID.mend[0] && !u.rearm) u.aiMend = 1; else if (u.hp >= u.maxHp * AI_VOID.mend[1]) u.aiMend = 0; if (u.aiMend && u.task) orderCapital(p, [u.id], 'home'); }
  if (P.vfStrike && EF) {
    for (const u of lines) {
      if (u.rearm || u.aiMend) continue;
      let tg = EF, td = dist(u.x, u.y, EF.x, EF.y);
      for (const v of caps) if (v.type === 'line') { const d = dist(u.x, u.y, v.x, v.y); if (d < td - 6) { td = d; tg = v; } }
      if (!(u.task && u.task.type === 'hunt' && u.task.target === tg.id)) orderCapital(p, [u.id], 'hunt', tg.id);
    }
    // (the enemy out of Line Ships and its own Flagship at AI_VOID.duel of its hull or more: it closes to its main battery's reach and joins in, else its
    // Line Ships alone could never outfight that Flagship's battery, and the game would stall)
    const el = caps.filter((v) => v.type === 'line'), duel = !el.length && F.hp >= F.maxHp * AI_VOID.duel;
    const back = duel ? CAPITAL.flagship.battery.range + capR(F) + capR(EF) - 1.5 : AI_VOID.behind;
    const d = dist(F.x, F.y, EF.x, EF.y), k = d > 0.1 ? Math.max(0, d - back) / d : 0;
    if (!duel && F.hp < F.maxHp * AI_VOID.follow) { if (dist(F.x, F.y, home.x, home.y) > 1.5) orderCapital(p, [F.id], 'move', 0, home.x, home.y); } // (hurt, it stays home: its Line Ships strike alone)
    else if (d > back + (duel ? 0.8 : 2)) orderCapital(p, [F.id], 'move', 0, F.x + (EF.x - F.x) * k, F.y + (EF.y - F.y) * k);
    for (const g of wingCraft(F)) if (!g.task && el.length && (g.bat ?? 100) > SPACE.low + 30 && g.hp > g.maxHp * 0.7) g.task = { type: 'hunt', target: el[g.id % el.length].id, guard: 1 };
    return;
  }
  // Guard: home it holds; enemy capital ships near it or the Command Base are hunted.
  if (dist(F.x, F.y, home.x, home.y) > 1.5 && !(F.task && F.task.type === 'move' && Math.abs(F.task.x - home.x) < 0.6 && Math.abs(F.task.y - home.y) < 0.6)) orderCapital(p, [F.id], 'move', 0, home.x, home.y);
  let threat = null, td = AI_VOID.near;
  for (const v of caps) { const d = Math.min(dist(v.x, v.y, F.x, F.y), dist(v.x, v.y, L.x, L.y)); if (d < td) { td = d; threat = v; } }
  for (const u of lines) {
    if (u.rearm || u.aiMend) continue;
    if (threat) { if (!(u.task && u.task.target === threat.id)) orderCapital(p, [u.id], 'hunt', threat.id); }
    else if (u.task) orderCapital(p, [u.id], 'home');
  }
}

/*
 * The rival's logistics settings, what a player sets in a building's panel (the owner's ask, Nov 28 2026):
 *  - Supply orders on its Keeps, Bunkers and Barracks while it has Ammo to spare: AI_GARRISON_KEEP, so a fort holds a fight's
 *    worth before the fight comes. Spare means AI_AMMO_RICH.on or more in storage, until it drops under
 *    AI_AMMO_RICH.off (P.ammoRich); then the orders go, so its warbots and Ammo Plant come first. (Set from the first
 *    Ammo Plant on, they lost a Settler rival on Standard 21 a won game: its Bunkers took the Ammo its army needed.)
 *  - No supply order on a Fuel Tank: its pumps' pipes and Refineries fill it anyway. (Tried: 20 Crude, so Crude a Tanker
 *    took elsewhere came back to the oil bloc. Its Tankers shuttled Crude to and fro, and a won game on Standard 21,
 *    Pioneer, ended 15 minutes later.)
 *  - A Depot out towards the front (12 tiles or more from its Command Base) holds at most AI_DEPOT_CAP Ammo: past that
 *    it goes to storage nearer home rather than pile up where a raid takes it.
 *  - A Keep or Bunker with warbots in it, low on Ammo (under AI_HOT.low held and on the way) with an enemy within AI_HOT.r
 *    tiles, goes to High priority, so its Ammo comes before anything else; back to Normal once no enemy is near (only
 *    a priority it set itself: b.aiHot).
 *  - Commander and Warlord: Workers based at a Depot far out (AI_DEPOT_CREW, aiDepotCrew), so the sites and buildings out
 *    there get a builder at once instead of one walking from home and back.
 *  - Its Command Base keeps AI_LANDER_AMMO Ammo for its guards (Keep Ammo here, set from the start: newGame). A player's
 *    keeps none unless they ask (the owner, Dec 1 2026); the rival's guards are its last line, so it keeps what every
 *    Command Base kept before.
 * Each only where nothing is set yet, so a building it captured keeps what its owner set.
 */
const AI_LANDER_AMMO = 10;
const AI_GARRISON_KEEP = { keep: 16, bunker: 6, barracks: 10 };
const AI_AMMO_RICH = { on: 30, off: 12 };
const AI_DEPOT_CAP = 20, AI_HOT = { r: 8, low: 4 };
function aiLogistics(p, me, lander) {
  const war = warOn(), P = S.players[p];
  if (war) { const n = tickTotal(p, 'ammo'); P.ammoRich = n >= AI_AMMO_RICH.on ? 1 : n < AI_AMMO_RICH.off ? 0 : P.ammoRich || 0; }
  if (war && lander && lander.built && !lander.ammoKeep) setLanderAmmo(lander, AI_LANDER_AMMO); // (a colony handed to it)
  for (const b of me) {
    if (!b.built) continue;
    const want = war && AI_GARRISON_KEEP[b.type];
    if (want && ((b.keep && b.keep.ammo) || 0) !== (P.ammoRich ? want : 0)) setKeep(b, 'ammo', P.ammoRich ? want : 0);
    if (war && b.type === 'depot' && lander && dist(b.x, b.y, lander.x, lander.y) >= 12 && !b.cap) b.cap = { ammo: AI_DEPOT_CAP };
    if (war && (b.type === 'keep' || b.type === 'bunker') && (b.aiHot || !b.prio)) {
      const near = foesNear(p, b.x + 0.5, b.y + 0.5, AI_HOT.r);
      if (near && !b.aiHot && b.garrison && b.garrison.length && (b.stock.ammo || 0) + (b.inc.ammo || 0) < AI_HOT.low) { b.prio = 'high'; b.aiHot = 1; }
      else if (!near && b.aiHot) { if (b.prio === 'high') delete b.prio; delete b.aiHot; }
    }
  }
  aiDepotCrew(p, me, lander);
  aiUnderFire(p, me, lander);
}

/*
 * Work under fire, the rival's own (b.uf with b.aiUf; braveB in sim.js), Commander and Warlord only. Its Workers keep
 * clear of enemies like anyone's, so under siege its Command Base and forts were never mended and its defence sites at
 * home never finished until the attack had gone. Now, while enemies (warbots or the Murmur) are within AI_UF.r tiles
 * and it has at least AI_UF.min Workers: its Command Base, or a fort or gun of its own within AI_UF.home tiles of it,
 * below AI_UF.hurt of its armor is put up for repair at once (not only once the fighting stops: 1a in aiThink), and
 * that repair, and the defence sites there with their goods in, are worked under fire, AI_UF.most at a time, the Command
 * Base first. Never where an enemy gun covers the place (but the Command Base): its Workers would only be shot on the
 * way. Losing AI_UF.lose Workers under fire within a minute (ufDown), it stops for AI_UF.rest s. Cleared once the
 * enemies have gone or the work is done (only what it set itself).
 */
const AI_UF = { r: 8, min: 5, home: 12, hurt: 0.6, most: 2, lose: 3, rest: 90 };
function aiUnderFire(p, me, lander) {
  const P = S.players[p];
  let workers = 0;
  if (diffAtLeast('hard') && lander) for (const u of S.bots) if (!u.dead && u.owner === p && u.type === 'worker' && !recycling(u)) workers++;
  const on = workers >= AI_UF.min && !(P.aiUfHold > S.time), want = new Set();
  if (on) {
    const def = (b) => { const d = BDEFS[b.type]; return b.type === 'lander' || d.mil || d.range || d.mortar || d.minigun || d.barrier; };
    const cands = [];
    for (const b of me) {
      if (b.dead || !def(b) || dist2(b.x, b.y, lander.x, lander.y) > AI_UF.home * AI_UF.home) continue;
      if (b.type !== 'lander' && gunCovers(p, tIdx(b.x, b.y))) continue;
      if (!foesNear(p, b.x + 0.5, b.y + 0.5, AI_UF.r)) continue;
      if (b.built) {
        if (b.armor >= BDEFS[b.type].armor * AI_UF.hurt) continue;
        if (!(b.fixLeft > 0) && S.mode !== 'colony' && playerGoods(p).cement >= repairCost(b) + (BDEFS[b.type].mil || b.type === 'lander' ? 0 : 6)) requestRepair(p, b);
        if (!(b.fixLeft > 0)) continue;
      } else if (!siteReady(b) && !b.builder) continue;
      cands.push(b);
    }
    cands.sort((a, c) => (a.type === 'lander' ? 0 : 1) - (c.type === 'lander' ? 0 : 1) || (a.built ? 0 : 1) - (c.built ? 0 : 1) || a.id - c.id);
    for (const b of cands.slice(0, AI_UF.most)) want.add(b.id);
  }
  for (const b of me) {
    if (want.has(b.id)) { if (!b.uf) { b.uf = 1; b.aiUf = 1; P.stats.aiUf = (P.stats.aiUf || 0) + 1; } }
    else if (b.aiUf) { delete b.uf; delete b.aiUf; }
  }
}

/*
 * Workers based at its far Depots ("Keep N Workers here", crewDepots in sim.js), Commander and Warlord only: a Depot of
 * its own at least AI_DEPOT_CREW.far tiles from its Command Base, on the same ground, with work round it (a site, or a
 * building that takes a Worker, within DEPOT_CREW.reach) keeps `base` Workers, `busy` while AI_DEPOT_CREW.sites sites
 * or more wait there; and never more than a share (`share`) of its Workers in all, nor any while it has fewer than
 * `min`. With no work round it the Depot keeps none (its Workers go back to the pool). Only Depots it set itself
 * (b.aiCrew): one it captured keeps its owner's number.
 */
const AI_DEPOT_CREW = { far: 22, base: 2, busy: 3, sites: 3, share: 0.34, min: 7, every: 30, works: 2, most: 3 };
function aiDepotCrew(p, me, lander) {
  if (!diffAtLeast('hard') || !lander) return;
  const A = AI_DEPOT_CREW, R2 = DEPOT_CREW.reach * DEPOT_CREW.reach, hz = S.zone[tIdx(lander.x, lander.y)];
  let workers = 0;
  for (const u of S.bots) if (!u.dead && u.owner === p && u.type === 'worker' && !recycling(u)) workers++;
  aiCrewDepotSite(p, me, lander, workers);
  let room = workers >= A.min ? Math.floor(workers * A.share) : 0;
  const deps = me.filter((d) => d.type === 'depot' && d.built && (d.aiCrew || !d.keepWk));
  deps.sort((a, c) => dist2(c.x, c.y, lander.x, lander.y) - dist2(a.x, a.y, lander.x, lander.y) || a.id - c.id); // (the farthest first)
  for (const d of deps) {
    let want = 0;
    if (room > 0 && S.zone[tIdx(d.x, d.y)] === hz && dist(d.x, d.y, lander.x, lander.y) >= A.far) {
      let sites = 0, works = 0;
      for (const b of me) {
        if (b === d || dist2(b.x, b.y, d.x, d.y) > R2) continue;
        if (!b.built) sites++;
        else if (BDEFS[b.type].staff && !BDEFS[b.type].crew) works++;
      }
      if (sites || works) want = Math.min(room, sites >= A.sites ? A.busy : A.base);
    }
    room -= want;
    if ((d.keepWk || 0) === want) continue;
    if (want) { d.keepWk = want; d.aiCrew = 1; } else { delete d.keepWk; delete d.aiCrew; }
  }
}
/*
 * A Depot for its far Workers to live at: by an Outpost of its own AI_DEPOT_CREW.far tiles or more out (on the same
 * ground) with AI_DEPOT_CREW.works sites or staffed buildings within DEPOT_CREW.reach and no Depot (or Depot site) of its
 * own there, a Depot site beside it, on a tile next to a road if it can; one at a time, every `every` s, at most `most`
 * such far Depots, while it has the Workers (`min`), a site to spare and the goods.
 */
function aiCrewDepotSite(p, me, lander, workers) {
  const A = AI_DEPOT_CREW, P = S.players[p], R2 = DEPOT_CREW.reach * DEPOT_CREW.reach, hz = S.zone[tIdx(lander.x, lander.y)];
  if (workers < A.min || S.time - (P.crewDepT ?? -999) < A.every) return;
  P.crewDepT = S.time;
  const deps = me.filter((d) => d.type === 'depot');
  if (deps.some((d) => !d.built) || deps.filter((d) => dist(d.x, d.y, lander.x, lander.y) >= A.far).length >= A.most) return;
  if (siteCount(p) >= DIFFICULTY[S.difficulty].maxSites || !aiAffordable(p, 'depot') || aiBan(p, 'depot')) return;
  let best = null, bw = 0;
  for (const o of me) {
    if (o.type !== 'outpost' || !o.built || S.zone[tIdx(o.x, o.y)] !== hz || dist(o.x, o.y, lander.x, lander.y) < A.far) continue;
    if (deps.some((d) => dist2(d.x, d.y, o.x, o.y) <= R2)) continue;
    let works = 0;
    for (const b of me) if (b !== o && dist2(b.x, b.y, o.x, o.y) <= R2 && (!b.built || (BDEFS[b.type].staff && !BDEFS[b.type].crew))) works++;
    if (works >= A.works && works > bw) { bw = works; best = o; }
  }
  if (!best) return;
  let spot = null, sd = Infinity;
  for (let j = best.y - 4; j <= best.y + 4; j++) for (let i = best.x - 4; i <= best.x + 4; i++) {
    if (!inMap(i, j)) continue;
    const t = tIdx(i, j);
    if (S.zone[t] !== hz || !canPlace(p, 'depot', i, j, true).ok || wouldBlock(t)) continue;
    let road = false;
    for (const v of [t - 1, t + 1, t - S.W, t + S.W]) if (v >= 0 && v < S.W * S.H && S.road[v]) road = true;
    const d = dist(i, j, best.x, best.y) + (road ? 0 : 3);
    if (d < sd) { sd = d; spot = [i, j]; }
  }
  if (spot) placeSite(p, 'depot', spot[0], spot[1]);
}

/*
 * Ramps and Break Ramp (rampBreak, js/sim.js), every think:
 *   - Mend (aiRampMend, any difficulty): a Ramp it needs that was dug out (P.rampLost: its own, one in its land or by
 *     its buildings, or one it broke itself) is planned again where the cliff is, on that tile or the one up or down the
 *     step, once no enemy gun covers it and no armed enemy is within RAMP_MEND.foe tiles (one it broke itself not before
 *     RAMP_MEND.after s), while it has the Cement and Fiber; given up after RAMP_MEND.give s.
 *   - Break (aiRampBreak, Commander and Warlord, not before AI_UNRAMP.from s): with AI_UNRAMP.army or more enemy
 *     warbots within AI_UNRAMP.near tiles of its Command Base, the Ramp that AI_UNRAMP.cross or more of them are routed
 *     over, within AI_UNRAMP.home tiles of its base, not in a foe's land and no enemy within AI_UNRAMP.clear tiles of
 *     it, is dug out behind them: its Grader goes (ordered at the Foundry first if it has none and can pay for one), the
 *     site set to work under fire, with an escort of up to AI_UNRAMP.escort warbots (two at least spare, or it waits).
 *     One at a time; a sortie not begun in AI_UNRAMP.give s is called off, and the next waits AI_UNRAMP.gap s. No
 *     bonuses: the same Grader, Foundry and rules a player has.
 */
const AI_UNRAMP = { from: 480, every: 15, near: 30, army: 6, cross: 3, home: 22, clear: 7, escort: 4, give: 150, gap: 180, look: 80 };
function aiRamps(p, lander) {
  aiRampMend(p);
  if (diffAtLeast('hard') && S.mode !== 'colony' && !S.horde) aiRampBreak(p, lander);
}
function aiRampMend(p) {
  const P = S.players[p];
  if (!P.rampLost || !P.rampLost.length || S.time < (P.rampMendT || 0)) return;
  P.rampMendT = S.time + RAMP_MEND.every;
  const have = playerGoods(p), cost = BDEFS.ramp.cost;
  P.rampLost = P.rampLost.filter((r) => {
    const t = r.t, i = t % S.W, j = (t / S.W) | 0;
    if (S.time > r.until) return false;
    const step = [t, ...tfSides(t).filter((u) => S.terrain[u] === T_GROUND && Math.abs(S.elev[u] - S.elev[t]) === 1)];
    if (step.some((u) => u !== t && S.ramp[u] && canStep(t, u)) || S.ramp[t]) return false; // (a way up there again)
    if (step.some((u) => { const b = S.bAt[u] ? getE(S.bAt[u]) : null; return b && !b.dead && !b.built && b.type === 'ramp' && b.owner === p; })) return true; // (its site: wait for it)
    if (S.time < r.after || gunCovers(p, t) || nearestEnemyBot(p, i + 0.5, j + 0.5, RAMP_MEND.foe, false, false, true, armedThreat)) return true; // (later)
    for (const k in cost) if ((have[k] || 0) < cost[k]) return true;
    for (const u of step) {
      if (!canPlace(p, 'ramp', u % S.W, (u / S.W) | 0).ok) continue;
      const res = placeSite(p, 'ramp', u % S.W, (u / S.W) | 0);
      if (!res || !res.ok) continue;
      for (const k in cost) have[k] = (have[k] || 0) - cost[k];
      P.stats.rampMend = (P.stats.rampMend || 0) + 1;
      return true;
    }
    return true;
  });
  if (!P.rampLost.length) delete P.rampLost;
}
function aiRampBreak(p, lander) {
  const P = S.players[p], A = AI_UNRAMP;
  if (S.time < A.from || S.time < (P.unrampT || 0)) return;
  P.unrampT = S.time + A.every;
  const J = P.unramp;
  if (J) {
    const b = getE(J.id);
    if (b && !b.dead && b.owner === p && !b.built && (S.time - J.at < A.give || b.progress > 0)) return; // (under way)
    if (b && !b.dead && b.owner === p && !b.built) demolish(b);
    if (J.rid && rallyById(J.rid)) recallRally(J.rid);
    delete P.unramp;
    P.unrampT = S.time + A.gap;
    return;
  }
  const E = [];
  for (const u of S.bots) if (!u.dead && !u.inside && u.owner >= 0 && foes(u.owner, p) && !isWild(u.owner) && isArmy(u) && dist2(u.x, u.y, lander.x, lander.y) <= A.near * A.near) E.push(u);
  if (E.length < A.army) return;
  // The Ramps on their routes, and how many of them are routed over each.
  const n = new Map();
  for (const u of E) {
    if (!u.path) continue;
    const seen = new Set(), k0 = u.pi || 0;
    for (let k = k0; k < Math.min(u.path.length, k0 + A.look); k++) { const t = u.path[k]; if (S.ramp[t] && !seen.has(t)) { seen.add(t); n.set(t, (n.get(t) || 0) + 1); } }
  }
  let best = -1, bs = 0;
  for (const [t, c] of n) {
    const i = t % S.W, j = (t / S.W) | 0;
    if (c < A.cross || c < bs || (c === bs && t > best)) continue;
    if (dist2(i, j, lander.x, lander.y) > A.home * A.home || (S.owner[t] >= 0 && foes(p, S.owner[t]))) continue;
    if (E.some((u) => dist2(u.x, u.y, i + 0.5, j + 0.5) < A.clear * A.clear) || rampBreakJob(p, t).why) continue;
    best = t; bs = c;
  }
  if (best < 0) return;
  if (!S.bots.some((u) => !u.dead && u.owner === p && BOTS[u.type].grader)) return; // (only a Grader it already has: none is ordered for this, owner Dec 6 2026)
  // Its escort waits on the near side of the Ramp, the side its base is on.
  const z = S.zone[tIdx(lander.x, lander.y)];
  const side = tfSides(best).filter((u) => walkable(u) && S.terrain[u] === T_GROUND && S.zone[u] === z && !S.bAt[u])
    .sort((a, b) => dist2(a % S.W, (a / S.W) | 0, lander.x, lander.y) - dist2(b % S.W, (b / S.W) | 0, lander.x, lander.y) || a - b)[0];
  if (side === undefined) return;
  const sx = side % S.W, sy = (side / S.W) | 0, avail = aiSpare(p, { x: sx, y: sy }, 'flag').n;
  if (avail < 2) return;
  const r = tfPlace(p, 'unramp', [best]);
  const site = r.placed ? rampBreakAt(best) : null;
  if (!site) return;
  site.uf = 1; // (a sortie: it goes on despite the enemy)
  const esc = sendToRally(p, sx, sy, Math.min(avail, A.escort), true, false, true);
  P.unramp = { id: site.id, t: best, rid: esc && esc.sent && esc.rally ? esc.rally.id : 0, at: S.time };
  P.stats.unramp = (P.stats.unramp || 0) + 1;
}

/**
 * The one colony computer p goes for now in a free-for-all, the one whose turn it is (rivalTurns, rivalOf), or -1: anyone.
 * Its attacks, landings, air bands, bombers and raids on Maglevs and Ports used to look for the least-defended building of anyone's in reach, so two
 * computers met at the weakest colony (the owner, Dec 23 2026: "it should just be even or random"). What stands within
 * AI_FACE.base tiles of its own Command Base, or AI_FACE.fort of a fort of its own, is attacked whoever's it is.
 */
const AI_FACE = { base: 12, fort: 8 };
function aiFaces(p) { return rivalTurns(p) ? rivalOf(p) : -1; }
/** Ore the Mine (or Mine site) b's Worker may dig: in its reach, not on a foe's land nor under its guns. */
function aiOreAt(p, b) {
  const r = BDEFS.mine.radius; let o = 0;
  for (let j = Math.max(0, b.y - r); j <= Math.min(S.H - 1, b.y + r); j++) for (let i = Math.max(0, b.x - r); i <= Math.min(S.W - 1, b.x + r); i++) {
    const t = tIdx(i, j);
    if (S.res[t] === R_ORE && dist2(i, j, b.x, b.y) <= r * r + 0.3 && (S.owner[t] < 0 || S.owner[t] === p) && !gunCovers(p, t)) o += S.amt[t];
  }
  return o;
}
/** Is there Uranium in Mine b's reach, all of it shut to its Worker: on a foe's land, under an enemy gun or by a Murmur nest (not only while robots or creatures pass by)? */
function aiUranShut(p, b) {
  const r = BDEFS.mine.radius, zone = S.zone[tIdx(b.x, b.y)], nests = S.wildlife ? S.buildings.filter((q) => !q.dead && isNestB(q)) : [];
  let n = 0;
  for (let j = Math.max(0, b.y - r); j <= Math.min(S.H - 1, b.y + r); j++) for (let i = Math.max(0, b.x - r); i <= Math.min(S.W - 1, b.x + r); i++) {
    const t = tIdx(i, j);
    if (S.res[t] !== R_URANIUM || !S.amt[t] || S.zone[t] !== zone || dist2(i, j, b.x, b.y) > r * r + 0.3) continue;
    n++;
    if ((S.owner[t] < 0 || S.owner[t] === p) && !gunCovers(p, t) && !nests.some((q) => dist2(q.x, q.y, i, j) <= (GUARD_VERSUS + 1) ** 2)) return false;
  }
  return n > 0;
}
/** How many of its built Mines have 40 Ore or more to dig. */
function aiOreMines(p, me) { return me.filter((b) => b.type === 'mine' && b.built && aiOreAt(p, b) >= 40).length; }

// Robots on their way to a garrison don't walk one by one into a bigger enemy band. A fort is overrun while `least` or
// more enemy army robots stand within `r` tiles of it, more than `edge` times the own and allied ones within `near`, those inside
// and its guns: no one is sent there from afar meanwhile (P.overrun: goGarrison), and a robot already on its way, or one
// that sees such a band within `eye` tiles, turns for the nearest own fort with room on its own side of it. One within
// `shot` tiles of the enemy, or `in` tiles of the fort, keeps on: turning there only shows its back. So does a band whose robots
// within `eye` tiles of one another, with those at the fort, outweigh them by `edge`.
const AI_WALKIN = { r: 10, near: 12, least: 3, edge: 1.15, eye: 9, by: 6, shot: 3.5, in: 4 };
function aiWalkIn(p, me) {
  const P = S.players[p], A = AI_WALKIN, foe = [], own = [], pals = [];
  for (const u of S.bots) {
    if (u.dead || u.inside || u.under || u.dropping || u.owner < 0 || !isArmy(u) || BOTS[u.type].air) continue;
    if (u.owner === p) own.push(u); else if (!isWild(u.owner) && allies(u.owner, p)) pals.push(u); else if (!isWild(u.owner) && foes(u.owner, p) && botArmed(u) && u.kh !== 1) foe.push(u);
  }
  delete P.overrun;
  if (foe.length < A.least) return;
  const cnt = (L, x, y, r, f) => { let n = 0; const z = S.zone[tIdx(Math.floor(x), Math.floor(y))]; for (const u of L) if (dist2(u.x, u.y, x, y) <= r * r && (u.deck || u.ride >= 0 || S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))] === z) && (!f || f(u))) n += BOTS[u.type].shield ? 1.5 : 1; return n; }; // (those who can walk there)
  const forts = me.filter((b) => b.built && !b.dead && BDEFS[b.type].mil && !BDEFS[b.type].bunker && !evacuated(b)), hot = [], gap = {}; // (gap: what an overrun one is short of to outweigh them)
  const guns = (x, y) => aiFire(aiGuards(p, x, y, 0, null).filter((e) => aiDefReach(e.b)), 0);
  for (const b of forts) {
    if (b.type === 'lander') continue;
    const e = cnt(foe, b.x + 0.5, b.y + 0.5, A.r);
    if (e < A.least) continue;
    const have = cnt(own, b.x + 0.5, b.y + 0.5, A.near, botArmed) + cnt(pals, b.x + 0.5, b.y + 0.5, A.near, botArmed) + armedIn(b) + guns(b.x, b.y);
    if (e > have * A.edge) { hot.push(b.id); gap[b.id] = e * A.edge - have; }
  }
  if (hot.length) P.overrun = hot;
  for (const u of own) {
    const t = u.task;
    if (!t || t.type !== 'garrison' || u.grp || u.fight || u.ferryWait || u.deck || u.ride >= 0 || !botArmed(u)) continue; // (out of Ammo: it is going there to reload)
    const g = getE(t.bld);
    if (!g || g.type === 'lander') continue; // (home is never turned away from: one robot at its walls stops the capture clock, SIEGE)
    const gx = g.x + 0.5, gy = g.y + 0.5;
    if (dist2(u.x, u.y, gx, gy) <= A.in * A.in) continue;
    // Its fort is overrun and those it walks with don't make up the gap? If they do, or the fort holds, only a band met on the road counts, not the one at the fort.
    if (!(gap[g.id] && gap[g.id] > cnt(own, u.x, u.y, A.eye, (v) => botArmed(v) && v.task && v.task.type === 'garrison' && v.task.bld === g.id && dist2(v.x, v.y, gx, gy) > A.near * A.near))) {
      const e = cnt(foe, u.x, u.y, A.eye, (v) => dist2(v.x, v.y, gx, gy) > A.r * A.r);
      if (e < A.least) continue;
      const f = cnt(own, u.x, u.y, A.by, botArmed) + cnt(pals, u.x, u.y, A.by, botArmed) + forts.reduce((n, b) => n + (dist2(b.x + 0.5, b.y + 0.5, u.x, u.y) <= A.by * A.by ? armedIn(b) : 0), 0);
      if (e <= (f + guns(Math.floor(u.x), Math.floor(u.y))) * A.edge) continue;
    }
    let near = Infinity, cx = 0, cy = 0, n = 0;
    for (const v of foe) { const q = dist2(v.x, v.y, u.x, u.y); if (q < near) near = q; if (q <= A.eye * A.eye) { cx += v.x; cy += v.y; n++; } }
    if (near <= A.shot * A.shot) continue; // (too late to turn: it fights)
    if (n) { cx /= n; cy /= n; } else { cx = gx; cy = gy; }
    const z = S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))], du = dist(u.x, u.y, cx, cy);
    let to = null, bd = Infinity;
    for (const b of forts) {
      if (hot.includes(b.id) || S.zone[tIdx(b.x, b.y)] !== z || (b !== g && b.garrison.length + b.garInc >= BDEFS[b.type].garrison)) continue;
      const q = dist(b.x + 0.5, b.y + 0.5, u.x, u.y);
      if (q >= bd || (q > 5 && dist(b.x + 0.5, b.y + 0.5, cx, cy) <= du + q * 0.3)) continue; // (away from them, not past them)
      bd = q; to = b;
    }
    if (!to || to === g) continue; // (already on its way to the right one: no turning to and fro)
    if (u.trr) trideLeave(u, trideById(u.trr)); // (or it would ride out to the overrun one all the same)
    cancelTask(u);
    u.task = { type: 'garrison', bld: to.id }; to.garInc++; u.path = null; u.fight = 0;
  }
}

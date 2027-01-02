'use strict';
/*
 * Terrafall — game data. Balance tweaks (costs, timings, ranges) live here.
 */

// The About screen (main menu, About · Credits; openAbout in js/ui.js). `creator`: who made the game, as the credits
// name them, and `creatorTitle` under it (empty: none). `tipUrl`: the tip jar's link (a page that takes tips); while it's empty the Support the game button
// isn't shown at all.
const ABOUT = { creator: 'Tad E.', creatorTitle: 'Terrafall Developer', tipUrl: 'https://ko-fi.com/terrafallgame' };
const COLONY_MILESTONES = [0.1, 0.25, 0.4, 0.6, 0.8];  // share of land claimed
const SIM_STEP = 1 / 30;          // fixed simulation step, seconds
const HIST_STEP = 15;             // seconds between statistics samples
const MAX_BOTS = 90;              // per player (versus)
const MAX_BOTS_WORLD = 120;       // per player on Ithaca I, the Global War's map (the owner, Dec 22 2026)
const MAX_BOTS_COLONY = 150;      // colony mode allows a bigger population
const MAX_SITES = 6;              // simultaneous construction sites per player
const MAX_OPEN = 600;             // (multiplayer) Walls, Gates, Ramps, Viaducts and Earthworks of one person's colony waiting to be built at once: sitesLeft
const SITE_UNDO = 10;             // seconds after placing a construction site that it can be taken back in full (Undo, Ctrl+Z)
const ATTACK_RANGE = 14;          // tiles from a garrison to a target it can attack
const WORKER_SPEED = 1.2;         // tiles per second off roads: bots are unhurried, so roads matter
const WARBOT_SPEED = 1.0;
const ROAD_PREFERENCE = 0.85;     // route planning treats paths as this much cheaper again, so bots go out of their way to use them
/*
 * Road surfaces (S.pave): roads are laid with Cement by painting them (refunded when removed);
 * a Roadworks' Paver upgrades them to asphalt using Asphalt. `speed` multiplies a bot's speed on
 * that tile; `cost` is per tile.
 */
const PAVE = [null,
  { key: 'road', name: 'Road', speed: 2.0, cost: { cement: 0.2 } },
  { key: 'asphalt', name: 'Asphalt road', speed: 2.75 },
  // The Express lane (tier 3): a one-way motorway lane a tile wide, laid by the Roadworks' Paver over a road base at
  // `cost` a tile (the Alloy for the barrier, lamps and cat's-eyes only when it goes up, not when it's resurfaced). Its
  // `speed` is what a warbot (or a bot crossing it) gets: Asphalt's. Trucks go faster (EXPRESS); the light bots take its
  // service path along the outer edge at this speed (onShoulder).
  { key: 'express', name: 'Express lane', speed: 2.75, cost: { asphalt: 1, alloy: 0.25 } },
];
/**
 * Express lanes: Road Trains run at EXPRESS.train times off-road speed on one (2x Asphalt), Freight Trucks and Tankers
 * at EXPRESS.truck (1.64x); warbots and Pavers at Asphalt speed; Haulers, Workers, Agribots and Crawlers (0 here) stay
 * out of the lane and go along its service path at Asphalt speed instead (onShoulder in js/world.js). Under
 * EXPRESS.minLen tiles the Express tool says a lane is too short to pay.
 */
const EXPRESS = { truck: 4.5, train: 5.5, minLen: 8 };
/** The speed factor bot kind `bt` (a BOTS entry) gets along an Express lane, or 0 if it keeps to the lane's service path instead. */
function laneSpeed(bt) { return bt.train ? EXPRESS.train : bt.truck ? EXPRESS.truck : bt.army || bt.wild || bt.crew === 'paver' ? PAVE[2].speed : 0; }
/**
 * Biomes: the look of the planet, chosen on the new-game screen. Purely cosmetic: ground, water,
 * rock and decorative plants (`plants` is the share of open tiles with one). Plants never block
 * anything; a road, planned road or building clears the plants on its tile. `groves`: the plants
 * grow in stands of one kind (the Forest's spruces and firs here, leafy trees there, with logs and
 * ferns between) instead of a random mix. `weights`: how common each variety is (the Moon's probe wrecks are
 * rare). `desc`: the line shown on the new-game screen. (The Forest
 * keeps the key 'jungle', which saves and missions use.) `region`: its name on Ithaca I (LORE.md), used only as
 * flavour (the briefing's landing site, the loading lines): the new-game screen keeps the plain names. `silent`: no
 * Murmur live there (Lunar is Argos, the moon): no nests, no raids, whatever the setup says (see murmurGround).
 */
const BIOMES = {
  desert: { name: 'The Rust', kind: 'Red desert', region: 'the Rust', plants: 0.07, desc: 'Red sand and dust. Occasional sandstorms.' },
  jungle: { name: 'Greenreach', kind: 'Forest', region: 'Greenreach', plants: 0.44, groves: true, desc: 'Spruce and leafy trees, ferns and clear lakes. Occasional rainstorms with fog.' },
  polar: { name: 'The Polar Caps', kind: 'Polar snow', region: 'the Polar Caps', plants: 0.1, desc: 'Snow, ice and frosted shrubs. Occasional blizzards.' },
  autumn: { name: 'Emberwood', kind: 'Autumn forest', region: 'Emberwood', plants: 0.44, groves: true, desc: 'Maples, birches and oaks in red and gold. Occasional gales.' },
  savanna: { name: 'The Long Grass', kind: 'Savanna', region: 'the Long Grass', plants: 0.12, desc: 'Golden grassland with acacias, baobabs and termite mounds. Occasional dust devils.' },
  swamp: { name: 'Blackwater', kind: 'Swamp', region: 'Blackwater', plants: 0.38, groves: true, desc: 'Dark mud, cypress and mangrove trees, reeds and duckweed. Occasional thick fog.' },
  volcanic: { name: 'Cinderlands', kind: 'Volcanic ashlands', region: 'Cinderlands', plants: 0.1, desc: 'Black basalt and ash, burned trees and lava lakes that glow at night. Occasional falling ash and embers.' },
  lunar: { name: 'Argos', kind: 'Lunar: the moon', region: 'Argos, the moon', plants: 0.12, weights: [1, 1, 1, 1, 1, 0.12], silent: true, desc: 'Gray craters, ice pools and a few crashed probes. Occasional ring dust overhead. No Murmur on Argos.' },
  alien: { name: 'The Bloom', kind: 'Alien bloom', region: 'the Bloom', plants: 0.3, desc: 'Violet moss and alien plants that glow at night, with pink lakes. Occasional auroras.' },
  springs: { name: 'Steamwells', kind: 'Geothermal basin', region: 'Steamwells', plants: 0.13, weights: [1, 0.85, 0.63, 0.34, 1.15, 0.46],
    desc: 'Turquoise lakes and dried-out mineral pools among pale limestone terraces, with steam vents and geysers.' },
  tropical: { name: 'The Shoals', kind: 'Tropical islands', region: 'the Shoals', plants: 0.30, groves: true, navalOnly: true,
    desc: 'Pale coral sand, coconut palms and clear turquoise water over reefs. Naval maps only.' },
  // The Hollow's own underground look: forced by its map type (SHAPE_PRESETS hollow), never offered by the biome picker
  // (it isn't in BIOME_ORDER). Its own art (art/biomes/hollow) loads only when it is played (LAZY_BIOMES in render.js).
  hollow: { name: 'The Hollow', kind: 'Underground caverns', region: 'the Hollow', plants: 0.1, desc: 'Underground caverns where it is always night, with violet Bloom on the walls, black lakes and chasms. Daylight only under the breach shafts. Occasional ceiling tremors.' },
  // The Gray Sound's sea bed (js/ocean.js): forced by its map type (SHAPE_PRESETS ocean), never offered by the biome picker.
  // The Geode's own look (js/geode.js): forced by its map type (SHAPE_PRESETS geode), never offered by the biome picker.
  geode: { name: 'The Geode', kind: 'Hollow crystal', region: 'the Geode', plants: 0, silent: true, desc: 'The inside of a hollow crystal, lit by daylight through cracks in the roof. Large crystals redirect the light.' },
  // The Salt Mirror's own look (js/salt.js): forced by its map type (SHAPE_PRESETS salt), never offered by the biome picker.
  // Stormhold's own look (js/stormhold.js): forced by its map type (SHAPE_PRESETS stilts), never offered by the biome picker.
  storm: { name: 'The Long Sea', kind: 'Open ocean', region: 'the Long Sea', plants: 0, silent: true, desc: 'Open ocean under a storm that never ends, with steel platforms on legs.' },
  // Blackrock's own look (js/blackrock.js): forced by its map type (SHAPE_PRESETS rock), never offered by the biome picker.
  blackrock: { name: 'Blackrock', kind: 'Underground caves', region: 'Blackrock', plants: 0, desc: 'Coal-black rock with white quartz veins, and caves with a pale gray floor.' },
  salt: { name: 'The Salt Mirror', kind: 'Salt flat', region: 'the Salt Mirror', plants: 0.1, silent: true, desc: 'A salt flat under an inch of water that reflects the sky. Desert islands, cacti and pools of deep brine.' },
  // Emerald Caldera's own look (js/caldera.js): forced by its map type (SHAPE_PRESETS caldera), never offered by the biome picker.
  emerald: { name: 'Emerald Caldera', kind: 'Tropical volcano', region: 'the Emerald Isle', plants: 0.62, groves: true, desc: 'A green volcanic island with thick jungle, black sand beaches, waterfalls and steam vents. Heavy rain, then rainbows.' },
  seafloor: { name: 'The Gray Sound', kind: 'Ocean floor', region: 'the Gray Sound', plants: 0.08, silent: true, desc: 'The floor of the southern sea, always dark: gray sand, glowing kelp, sea caves, hot vents and trenches.' },
};
/**
 * Biomes drawn with another biome's art (ground, water, rock, plants, cliffs, glow) until their own is installed: one
 * line per biome, e.g. { hollow: 'alien' } while the Hollow wore the Bloom's.
 */
const BIOME_ART = { geode: 'desert', salt: 'desert', storm: 'desert', blackrock: 'desert' }; // (the Geode's floor and rock are its own, laid over the ground: js/geode-ui.js; so is the Salt Mirror's salt: js/salt-ui.js)
/** The biome whose art draws biome b. */
function artBiome(b) { return BIOME_ART[b] || b; }
// (New biomes go on the end: the new-game screen saves the choice as its place in this list.)
const BIOME_ORDER = ['desert', 'jungle', 'polar', 'autumn', 'savanna', 'swamp', 'volcanic', 'lunar', 'alien', 'springs', 'tropical'];
function biomeAllowed(key, shape) {
  return Object.prototype.hasOwnProperty.call(BIOMES, key) && (!BIOMES[key].navalOnly || !!(NAVAL_ON && SHAPE_PRESETS[shape]?.naval && !SHAPE_PRESETS[shape].river));
}
/** Mixed scenery belongs on the largest surface maps on Ithaca I. Argos is a separate world. */
function secondBiomeAllowed(key, primary, size, shape) {
  return (size === IMMENSE_SIZE || size === PLANETARY_SIZE) && !SHAPE_PRESETS[shape]?.hollow && !SHAPE_PRESETS[shape]?.ocean && !SHAPE_PRESETS[shape]?.forest && !SHAPE_PRESETS[shape]?.geode && !SHAPE_PRESETS[shape]?.salt && !SHAPE_PRESETS[shape]?.stilts && !SHAPE_PRESETS[shape]?.rock && !SHAPE_PRESETS[shape]?.caldera && !SHAPE_PRESETS[shape]?.world && primary !== 'lunar' && primary !== 'hollow' &&
    key !== primary && key !== 'lunar' && BIOME_ORDER.includes(key) && biomeAllowed(key, shape);
}
const PLANT_KINDS = 6; // decorative plant varieties per biome

const ASPHALT_TILES = 4;          // road tiles one Asphalt covers
// Asphalt wears with traffic: every bot driving onto a tile adds wear (per mille), heavy Freight
// Trucks three times as much. Past half worn it slows bots a little, at REPAVE_AT a Roadworks
// resurfaces it, and worn right through it drops back to plain road.
const WEAR_BOT = 1, WEAR_TRUCK = 3;
const WEAR_SLOW = 500;            // wear where asphalt starts to slow bots
const WEAR_WORN_SPEED = 2.3;      // asphalt speed when it's about to wear through (fresh: 2.75)
const REPAVE_AT = 500;            // wear at which a Paver resurfaces a tile
const WEAR_MAX = 1000;            // worn through: back to plain road
const SLOPE_SPEED = 0.65;         // speed multiplier on an unpaved ramp
const RAIL_GRADE = 0.55;          // a Freight Train's top speed on a Ramp (climbing or braking down a level)
/*
 * One-way roads and traffic. A road tile in S.road is 1 (two-way) or 2–5 (one-way, pointing
 * east, south, west or north). Going the wrong way up a one-way road is allowed but crawls at
 * ONEWAY_WRONG speed, so bots plan around it.
 * On roads, bots queue: a bot never closes to within QUEUE_GAP tiles of the bot ahead of it going
 * the same way, so a slow or stopped bot backs up the ones behind it. On two-way roads each
 * direction keeps to its own side, and passing oncoming traffic slows both bots a little
 * (speed ÷ (1 + TRAFFIC_ONCOMING × oncoming)), so busy two-way roads back up while one-way loops
 * keep flowing. A bot stuck in a queue for QUEUE_PATIENCE seconds squeezes past, so traffic can
 * never lock up for good.
 */
const ROAD_DIRS = [null, null, [1, 0], [0, 1], [-1, 0], [0, -1]];
const ONEWAY_WRONG = 0.5;
const TRAFFIC_ONCOMING = 0.8;
const QUEUE_GAP = 0.6;
const QUEUE_PATIENCE = 6;
/*
 * Warbots on the march keep to the roads in single file: each walks WARBOT_GAP behind the warbot of its own
 * side ahead of it in its lane (not behind trucks, nor one that's fighting or breaking down a Gate), and
 * spreads out again for its last WARBOT_SPREAD tiles. Off the road they pay WARBOT_OFFROAD times as much
 * for a tile when planning a route, so a squad keeps to the roads a little longer.
 */
const WARBOT_GAP = 0.45, WARBOT_SPREAD = 3, WARBOT_OFFROAD = 1.3;
// A squad drawn from several places sets off so as to arrive together (paceSquad): a warbot with a shorter walk than
// the longest waits where it stands for the difference, PACE_MAX seconds at most; under PACE_MIN it doesn't bother.
const PACE_MAX = 45, PACE_MIN = 2;
/** Traffic map: bot-seconds a minute on a road tile that show as packed (red), and seconds a minute of standing still that mark a jam. */
const TRAFFIC_BUSY = 25;
const TRAFFIC_JAM = 6;
/*
 * Traffic delay (S.tdel, see trafficCost in sim.js): for every road tile, the driving time road robots lose there to
 * traffic (crawling over an unlit junction, oncoming traffic, waiting to cross, queuing), in milliseconds, fading
 * with a time constant of `fade` seconds; per tile four numbers: [all, junction crawl, junction waits, oncoming].
 * A spot (a tile and the road tiles round it) costing `advise` s a minute or more gets the traffic advisor's word, at
 * most once every `every` seconds a colony; `red` s a minute on one tile shows as red on the Traffic map; the map
 * labels the `labels` worst spots.
 */
const TDELAY = { fade: 128, advise: 20, every: 240, scan: 10, red: 8, labels: 4 };
const LANE_OFFSET = 0.17;         // how far to the right of the centre line bots drive on two-way roads (drawing only)
const SHOULDER_OFFSET = 0.38;     // how far off an Express lane's middle bots on its service path are drawn, toward its outer edge (drawing only: onShoulder)
const STALK_GROW_TIME = 70;       // seconds for a planted stalk grove to mature
const CROP_GROW_TIME = 45;        // seconds for a planted energy crop to ripen
/**
 * The whole game runs at this fraction of real time: everything (bots, building, production,
 * combat, the rival) moves 15% slower than its raw numbers, for a calmer pace than an RTS.
 */
const GAME_PACE = 0.85;
/**
 * Repairs (Versus). Robots get fixed at a Repair Station: one Alloy restores REPAIR_HP_PER_ALLOY
 * health. Buildings don't mend on their own: Repair sends a worker with Cement, one Cement per
 * ARMOR_PER_CEMENT armor, restoring FIX_RATE armor a second. Robots look for repairs below these
 * shares of their health (warbots only while their garrison is quiet).
 */
const REPAIR_HP_PER_ALLOY = 12;
const ARMOR_PER_CEMENT = 6;
const FIX_RATE = 2;
const REPAIR_BELOW = { warbot: 0.7, other: 0.6 };
const REPAIR_IDLE = { foes: 9, reach: 30 }; // an idle warbot with any damage goes to a Repair Station within `reach` tiles, if no enemy robot or gun is within `foes`
const REPAIR_RETREAT = 0.35;      // a warbot this badly hurt pulls out of a fight for repairs (if a Repair Station can fix it)
// A rival AI's danger spots (see noteDanger): how near one counts, how long the first death keeps it, and the longest it lasts.
const DANGER_R = 4, DANGER_TIME = 180, DANGER_MAX = 900, DANGER_HOME = 6; // (DANGER_HOME: a rival's robots shot down this close to its Command Base leave no mark, see dangerHome)
const FUEL_ENERGY = 200;          // battery points one Fuel gives at a Fuel Station (2 full charges; with Long-life Cells CELLS.fuel times as many: fuelEnergy)
/*
 * Trucks burn Fuel. Freight Trucks, Road Trains and Tankers have a fuel tank instead of a battery
 * (u.bat, 0–100): it drains TRUCK_BURN a second while they drive (a Road Train TRAIN_BURN), and
 * when it's low they fill up at the nearest storage or Fuel Station holding Fuel they can drive
 * to: one Fuel fills the tank, in a moment. With no Fuel anywhere they limp along at half speed.
 */
const TRUCK_BURN = 0.4, TRAIN_BURN = 0.6;

/*
 * Batteries (0–100). Bots drain while they move and work, and recharge inside a building with a
 * charger (the Command Base or a Fuel Station); warbots also recharge inside their garrison.
 * Below `low` a worker goes to recharge when it finishes its job; below `critical` a bot is in
 * emergency mode: it moves and works at `slow` speed and warbots hit half as hard.
 */
const BATTERY = {
  workerMove: 0.52, workerWork: 1.2, workerInside: 0.25,
  warbotMove: 0.31, warbotFight: 0.9, garrisonCharge: 4,
  // A warbot standing about in enemy land (not moving or fighting) for more than waitGrace seconds
  // runs its battery down at warbotWait a second, so it has to go home to recharge before long.
  warbotWait: 0.8, waitGrace: 15,
  low: 30, critical: 12, slow: 0.5,
  // A Grader's big pack: it drains at graderMove a second driving and graderWork a second at work (a Worker's is
  // workerMove and workerWork), so one charge lasts a few jobs out at a Terraform plan, not one.
  graderMove: 0.25, graderWork: 0.55,
};
const FAR_WORK = 1; // whose Workers take jobs across a ferry or an Airship line in a new game: 1 people's, 2 rivals' too (S.farWork: farWorks)

/*
 * Robot types. Workers build, haul and run ordinary buildings. Specialists:
 *   haul   can carry goods (carry = how many at once)   build  can build construction sites
 *   staff  can run ordinary buildings                    crew   the only bots that can run
 *                                                               buildings asking for this crew
 */
const BOTS = {
  worker:  { name: 'Worker', plural: 'Workers', speed: WORKER_SPEED, hp: 5, build: true, staff: true, carry: 1, offroad: true,
    desc: 'Runs buildings, gathers resources and builds construction sites. Slow off roads, except while out gathering.' },
  hauler:  { name: 'Hauler', plural: 'Haulers', speed: WORKER_SPEED * 1.25, hp: 5, haul: true, carry: 2, roadOnly: true,
    desc: 'Carries goods between buildings, two at a time. It only travels on roads, so every building needs a road to it.' },
  agribot: { name: 'Agribot', plural: 'Agribots', speed: WORKER_SPEED, hp: 5, crew: 'agribot', offroad: true,
    desc: 'A farm robot. Bio Farms and Grove Planters need one to run. Slow off roads, except while farming.' },
  paver:   { name: 'Paver', plural: 'Pavers', speed: WORKER_SPEED, hp: 6, crew: 'paver', offroad: true,
    desc: 'A road crew bot. A Roadworks takes two: they lay your planned roads, twice as fast as a Worker, and surface roads with asphalt.' },
  // The earthmover (see TERRA): it works the Terraform plans (Build → Terraform) and nothing else.
  // Slow on roads, but its tracks keep 0.75 of that speed on open ground (offSlow; a Worker keeps OFFROAD_SLOW, 0.4).
  // `rate`: how much faster than the nominal time it works an Earthworks or Ramp site (TERRA.time, BDEFS.ramp.buildTime).
  grader:  { name: 'Grader', plural: 'Graders', speed: WORKER_SPEED * 0.6, hp: 12, grader: true, offroad: true, offSlow: 0.6, parts: 3, rate: 1.1,
    desc: 'Carries out your Terraform plans (Build → Terraform: raise, lower, flatten, fill shallows, dig a channel, break a Ramp, yours or an enemy\'s) and builds Ramps (Paths → Ramps), faster than a Worker. Digging gives Stone. Raising or filling ground costs Stone. It has a big battery. When you send it to break an enemy\'s Ramp, escort it: it works under fire.' },
  // The Tunneler (TUNNEL): a slow, heavy drill tank from the Bot Foundry. It bores tunnels along a route of straight
  // runs (its panel's Bore, B), underground at the dig face while it cuts; it does nothing else.
  // The bomb on wheels (`btruck`: BTRUCK, js/bombtruck.js): from a Warhead Bunker (the Nuclear Silo's name on Blackrock).
  bombtruck: { name: 'Warhead Hauler', plural: 'Warhead Haulers', speed: WORKER_SPEED * 0.6, hp: 8, btruck: true, offroad: true, offSlow: 0.8, parts: 4, war: true,
    desc: 'A nuclear bomb on a truck. It destroys everything within 4 tiles and caves in tunnels and the roof there. It goes off when you press Detonate, or when it is destroyed. Radiation stays for 2 minutes. A Command Base in the blast is left almost destroyed. It is slow, weak, and fits only through tunnels two tiles wide. A Warhead Bunker builds it on Blackrock. A colony can have one at a time.' },
  tunneler: { name: 'Tunneler', plural: 'Tunnelers', speed: WORKER_SPEED * 0.42, hp: 40, tunneler: true, offroad: true, offSlow: 0.7, parts: 12,
    desc: 'A heavy drill tank that bores tunnels. Drive it to where the tunnel should start and give it a Bore order (B). The route is straight runs with bends, of any length, under hills, cliffs, rivers, roads, buildings and enemy land. It takes 20 s a tile through soil and 35 s through rock or under water, and burns 1 Fuel a tile. It digs underground, but its entrance portal and spoil heap are on the surface, where enemies can destroy them. When it breaks through, an exit portal opens and your robots can use the tunnel. Workers can lay road or rail inside: open a portal\'s panel.' },
  roadtrain: { name: 'Road Train', plural: 'Road Trains', speed: WORKER_SPEED * 1.35, hp: 14, haul: true, truck: true, train: true, mixed: true, carry: 30, roadOnly: true, parts: 4, accel: 1.0, brake: 2.5,
    desc: 'A truck with two trailers. It carries 30 goods, several kinds in one trip, between your Command Base and far Depots: goods the buildings around a far Depot need, supply orders, and that Depot\'s spare goods on the way back. On a long asphalt run one does the work of about three Freight Trucks with less Fuel. Use it only on asphalt: it is very slow on plain road. It starts and stops slowly, wears roads faster and holds up the traffic behind it.' },
  freight: { name: 'Freight Train', plural: 'Freight Trains', speed: WORKER_SPEED * 3.4, hp: 30, haul: true, rail: true, mixed: true, carry: 56, parts: 5, accel: 0.85, brake: 1.6,
    desc: 'A locomotive and four wagons. It carries 56 goods, several kinds in one trip, between Rail Stations on the same track. It is fast and never waits for road traffic. It runs the line by itself. It brings the far station the goods it needs once they fill a good share of its wagons (sooner if the station runs low), and returns with that station\'s spare goods. It never needs charging or Fuel. Order it at a Rail Station, which builds it from Alloy and Chips. Tap a train to add armor (plating, a pulse cannon and a flak gun), a Troop Car (24 seats for warbots and Workers; an empty Hauler takes two, a Freight Truck or Tanker four) or a Tank Car (24 Crude or Fuel). Each car replaces a goods wagon. You can also refit it as a Streamliner (twice as fast, two wagons) or a Long Train (eight wagons: twice the goods, seats and tank, a little slower to start and stop). Any of these can be removed at a Rail Station for half the cost back.' },
  // Ships (naval maps only): they sail open water between Ports (passing under bridges), burning Fuel (SHIP_BURN).
  cargoship: { name: 'Container Ship', plural: 'Container Ships', speed: WORKER_SPEED * 2.4, hp: 30, haul: true, sea: true, carry: 40, parts: 5, accel: 0.5, brake: 1.0, naval: true,
    desc: 'Carries 40 goods at once between your Ports on the same water. It fills supply orders at a Port from your other Ports, and brings a far Port\'s spare goods to the Port nearest your Command Base. It burns Fuel while sailing and refuels at a Port (each Port keeps a little Fuel for its ships). Order it at a Port\'s shipyard: it sails from that Port.' },
  tankship: { name: 'Tanker Ship', plural: 'Tanker Ships', speed: WORKER_SPEED * 2.4, hp: 26, haul: true, sea: true, tankShip: true, carry: 40, parts: 5, accel: 0.5, brake: 1.0, naval: true,
    desc: 'Carries 40 Crude or Fuel at once between your Ports on the same water, and nothing else. If it is sunk with a load, it explodes and damages everything around it.' },
  ferry: { name: 'Ferry', plural: 'Ferries', speed: WORKER_SPEED * 2.8, hp: 26, sea: true, ferry: true, seats: 6, parts: 4, accel: 0.7, brake: 1.4, naval: true,
    desc: 'Carries robots and trucks across water. Give a Port a ferry line to another Port and your bots use it whenever it is the shorter way. Six seats: a truck takes two, a Road Train three. Beach landing: from a Port it can land up to six warbots on any shore, enemy shores included.' },
  // The Destroyer (the owner's warship, Nov 28 2026; DESTROYER, sim.js "Warships"): built at a Port's shipyard, a war unit
  // you select and command like warbots (move, attack, escort, patrol, hold).
  destroyer: { name: 'Destroyer', plural: 'Destroyers', speed: WORKER_SPEED * 2.6, hp: 60, sea: true, war: true, destroyer: true, naval: true, parts: 6, round: { alloy: 2, chip: 1, fuel: 1 }, accel: 0.6, brake: 1.2,
    desc: 'A warship, built at a Port\'s shipyard. Its main gun hits enemy ships up to 7 tiles away, and robots and buildings on the shore. Its laser shoots down enemy Missiles and damages enemy aircraft within 4½ tiles, so it can protect a convoy or a landing from the air. Select it like warbots: right-click water to sail there, an enemy to attack it, or one of your ships to escort it (it stays close and fights enemies that come near). Its panel has Patrol and Hold. It holds 30 shells and rearms with Ammo at a Port (5 shells an Ammo), where it also repairs and refuels. A Coastal Battery outranges it.' },
  // Aircraft: they fly straight over anything (water, cliffs, rock, the enemy), burning Fuel (PLANE_BURN), from an Airfield.
  bomber: { name: 'Vulcan Bomber', plural: 'Vulcan Bombers', speed: WORKER_SPEED * 5.2, hp: 16, air: true, war: true, bomber: true, parts: 5, accel: 1.3, brake: 1.6, turn: 1.5, // a jet: it turns tighter, about the Cargo Plane's circle at its speed
    desc: 'A fast strike jet, built and based at an Airfield (two to a hangar). Pick a target: an enemy building, or a truck, Tanker, ship or robot in the open. It flies out, drops one heavy bomb and flies home. The bomb takes 14 armor off a building (forts no lower than a third of their armor) and damages what is around it. A Tanker it hits explodes. Each sortie takes 6 Ammo and 3 Fuel from its Airfield, on top of the Fuel in its tank, and it can\'t take off without them. It needs time on the ground to rearm. Flak Guns counter it.' },
  cargoplane: { name: 'Cargo Plane', plural: 'Cargo Planes', speed: WORKER_SPEED * 3.75, hp: 24, air: true, carry: 8, seats: 2, parts: 6, accel: 0.9, brake: 1.3,
    desc: 'A large transport plane, built and based at an Airfield. It flies over anything and drops one load a flight by parachute: a Drop Outpost on any open ground nobody else holds, two robots (Warbots or Workers) anywhere, enemy land included, or up to 8 goods for a place you supply by air. It burns Fuel in the air and refuels at its Airfield: a full tank takes 5 Fuel, a long round trip 4 to 6.' },
  // The Maglev pod (see MAGLEV): built at a Maglev Terminal's pod bay, it runs the guideway between the Terminal's line's two ends.
  magpod: { name: 'Maglev Pod', plural: 'Maglev Pods', speed: WORKER_SPEED * 3.4 * 3, hp: 12, haul: true, magpod: true, mixed: true, carry: 16, parts: 2, round: { alloy: 2, chip: 1 }, accel: 0.85 * 4, brake: 1.6 * 4,
    desc: 'Carries 16 goods a trip, several kinds at once, along a Maglev line at three times a Freight Train\'s top speed. It runs the line by itself, both ways: it brings the far Terminal the goods it needs, returns with its spare goods and stops at each end to load. Goods only, no riders. Each Terminal needs a Generator within 4 tiles. Without power, or during a solar flare, the pod moves at a Worker\'s pace. Order it at a Maglev Terminal (4 Alloy, 2 Chips; four to a line). If a pylon is shot down, a pod on that span is lost with its load.' },
  // The Airship (see AIRSHIP): built in an Airfield's hangar, it lives on a line between two Mooring Masts, not at the Airfield.
  airship: { name: 'Airship', plural: 'Airships', speed: WORKER_SPEED * 1.875, hp: 40, air: true, airship: true, carry: 24, seats: 6, parts: 9, accel: 0.35, brake: 0.45,
    desc: 'An armored freight airship that flies between two Mooring Masts, both ways, over anything (water, cliffs, rock), at half a Cargo Plane\'s speed. It carries up to 24 goods a trip, several kinds at once, and up to 10 of them can be Fuel and Crude. Each side sends what the buildings around the other side need, and the far side sends back its spare goods. It also has six seats for Workers and Warbots, who use it like a ferry (a Hauler takes two seats). It is built in an Airfield\'s hangar, then flies to its line and is based at its Masts. It can deploy a Mooring Mast where you tap, for the Mast\'s cost from storage. The new Mast is linked at once to a free Mast of yours, and the Airship serves that line. It burns Fuel in the air and refuels at either Mast. It is unarmed, and Flak Guns counter it.' },
  // Spacecraft (space maps only: The Ring and Orbital platforms, spaceMap; see SPACE): built at a Launch Pad and based there,
  // they lift off straight up, fly straight over the void and come straight down on any flat, free ground. No runway.
  shuttle: { name: 'Shuttle', plural: 'Shuttles', speed: WORKER_SPEED * 3.2, hp: 18, craft: true, supplies: true, carry: 10, parts: 4, accel: 1.6, brake: 2.2,
    desc: 'A cargo spacecraft, based at a Launch Pad. It keeps the places you switch to Supply by air stocked, 10 goods a flight, and lands beside them on any deck or rock, with or without a bridge. It also tows a drifting Ore or Crystal asteroid back to its pad, where the rock is broken up into a field to mine. It burns Fuel in flight and refuels at its pad. Holding a Docking Ring makes your Shuttles faster.' },
  dropship: { name: 'Dropship', plural: 'Dropships', speed: WORKER_SPEED * 2.6, hp: 28, craft: true, lands: true, seats: 6, parts: 5, accel: 1.2, brake: 1.8,
    desc: 'A troop lander, based at a Launch Pad. Pick up to 6 robots, then where to land. They board at its pad, it flies straight over empty space and lands on any flat, free ground: a deck behind a raised drawbridge, a rock no bridge reaches, or enemy land. The robots walk out and it flies home. It is unarmed, and a Point-Defense Turret counters it.' },
  gunship: { name: 'Gunship', plural: 'Gunships', speed: WORKER_SPEED * 3.6, hp: 14, craft: true, war: true, gunship: true, parts: 6, round: { alloy: 2, chip: 2 }, accel: 2.2, brake: 2.8,
    desc: 'A light attack craft with two laser cannons, based at a Launch Pad. It hovers and shoots enemy robots, buildings and other spacecraft. Select it and give it orders like a warbot: tap an enemy to attack it, open space or ground to hold there, its pad to return. It is fragile and expensive, and a Point-Defense Turret counters it. It flies home to refuel and repair when its Fuel or health runs low.' },
  // Submarines (the ocean floor map alone: js/ocean-subs.js, SUB): spacecraft underneath, built at a Sub Pen and based there.
  cargosub: { name: 'Cargo Sub', plural: 'Cargo Subs', speed: WORKER_SPEED * 1.6, hp: 18, craft: true, sub: true, supplies: true, carry: 10, parts: 4, accel: 0.9, brake: 1.3,
    desc: 'A cargo submarine, based at a Sub Pen. It keeps the places you switch to Supply by sub stocked, 10 goods a run, over trenches, Walls and rock. It can also set down a Drop Outpost on any open floor. It burns Fuel while moving and refuels in its pen. Turn its engines off to hide it from enemy guns. It is unarmed: Torpedo Turrets and Pikes sink it.' },
  troopsub: { name: 'Troop Sub', plural: 'Troop Subs', speed: WORKER_SPEED * 1.3, hp: 28, craft: true, sub: true, lands: true, seats: 6, parts: 5, accel: 0.7, brake: 1.1,
    desc: 'A slow troop submarine, based at a Sub Pen. Pick up to 6 robots, then where to land. They board in its pen, it goes straight over the trenches and lands on open floor (never in a sea cave or under a dome), and the robots walk out. Then it returns to its pen. It is unarmed: Torpedo Turrets and Pikes sink it.' },
  pike: { name: 'Pike', plural: 'Pikes', speed: WORKER_SPEED * 1.8, hp: 14, craft: true, sub: true, war: true, gunship: true, parts: 6, round: { alloy: 2, chip: 2 }, accel: 1.1, brake: 1.6,
    desc: 'An attack submarine, based at a Sub Pen. It carries six torpedoes, which are strong against domes, buildings and other submarines and weak against robots. Select it and give it orders like a warbot: an enemy to attack (it fires at nothing else on the way), open floor to hold there and fire at what is in reach, its pen to return. It returns by itself to load, refuel and repair. Turn its engines off to hide it from enemy guns. Two Torpedo Turrets that cover the same side stop three Pikes.' },
  // Capital ships (space expansion, phase 3: The Void Fleet; see CAPITAL): space craft, not aircraft, always at flying height,
  // with a shield on top of their hull. The Flagship is no one's to build: each colony on The Void Fleet starts with one.
  flagship: { name: 'Flagship', plural: 'Flagships', speed: WORKER_SPEED * 0.3, hp: 800, craft: true, capital: true, flagship: true, war: true, accel: 0.12, brake: 0.2,
    desc: 'Your main ship and mobile base on The Void Fleet. If it is destroyed, the game is over. Each colony starts with one, and no more can be built. Its deck builds Gunships and Line Ships from your stores. It repairs, refuels and rearms your craft near it, and its guns fire at enemy craft close by. It is slow. Its shield takes all damage first and recharges once nothing has hit it for a few seconds.' },
  line: { name: 'Line Ship', plural: 'Line Ships', speed: WORKER_SPEED * 0.5, hp: 240, craft: true, capital: true, war: true, parts: 5, round: { alloy: 2, chip: 1, fuel: 1 }, accel: 0.18, brake: 0.3,
    desc: 'A slow, heavy warship (space maps only), built at a Launch Pad or your Flagship. Its guns reach 7 tiles and fire at enemy capital ships first, then buildings and robots. Its light point-defense does little damage to Gunships, which counter it. Its shield takes all damage first and recharges once nothing has hit it for a few seconds. It holds 30 shells and rearms beside your Flagship or over a Launch Pad. Four to a colony.' },
  crawler: { name: 'Crawler', plural: 'Crawlers', speed: WORKER_SPEED * 0.45, hp: 80, crawler: true, parts: 6,
    desc: 'A mobile base on tracks. Drive it over any ground it can cross, no road needed. It deploys where it stops and works as a Depot, a Fuel Station and an Outpost in one, claiming the land around it. Pack it up to move on: it takes everything stored in it along.' },
  // A Command Base on the move (BASE_MOVE in js/sim.js: the Moveable Command Base switch). Never ordered: it is the base itself, packed up.
  basetruck: { name: 'Base truck', plural: 'Base trucks', speed: WORKER_SPEED * 0.4, hp: 240, crawler: true, mcb: true, special: true, parts: 0,
    desc: 'Your Command Base, packed up and on the move with everything stored in it. It drives over any ground it can cross and through tunnels, slowly, and sets up where you sent it. It cannot shoot. If it is destroyed, you lose.' },
  // The Troop Carrier (see TROOP; sim.js "Troop Carriers"): built in a Barracks' vehicle bay and based there, it carries
  // army robots and Workers, never goods. It drives like a truck (Fuel, Express lanes), but light: as fast on plain road as on asphalt
  // (no TRUCK_ROAD), about twice a warbot's pace on any road; it crosses open ground at `offSlow` of its speed.
  carrier: { name: 'Troop Carrier', plural: 'Troop Carriers', speed: WORKER_SPEED * 1.75, hp: 22, truck: true, troop: true, offroad: true, offSlow: 0.55, seats: 8, parts: 3, accel: 1.3, brake: 3.2,
    desc: 'A troop truck from a Barracks\' vehicle bay (three to a bay). It carries eight army robots or Workers. Your armies use it by themselves when a long march is quicker by road, and so do Workers going to a far job, if no train takes them. It picks them up, drives them as near as it safely can and lets them out to walk the rest, then returns to its Barracks. It never drives into range of enemy guns or warbots: it lets its riders out before that. It is unarmed, and if it is destroyed, the robots aboard are lost too. It burns Fuel like a truck. It moves at about twice a warbot\'s speed on any road (faster on Express lanes) and a little faster than a warbot on open ground.' },
  truck:   { name: 'Freight Truck', plural: 'Freight Trucks', speed: WORKER_SPEED * 1.35, hp: 8, haul: true, truck: true, carry: 8, roadOnly: true, parts: 2, accel: 1.5, brake: 3.5,
    desc: 'Carries eight goods at once on long runs: between your Command Base and Depots, and to anything far away. Slower than a Hauler on plain road, faster on asphalt.' },
  tanker:  { name: 'Tanker', plural: 'Tankers', speed: WORKER_SPEED * 1.35, hp: 8, haul: true, truck: true, tanker: true, carry: 10, roadOnly: true, parts: 2, accel: 1.4, brake: 3.2,
    desc: 'Carries Crude and Fuel, ten at a time, wherever they are needed. Haulers carry them only when no Tanker can get there, one at a time. Fastest on asphalt. If it is destroyed with a load, it explodes, damages everything around it and can set off other Tankers nearby.' },
  warbot:  { name: 'Warbot', plural: 'Warbots', speed: WARBOT_SPEED, hp: 12, war: true, army: true,
    desc: 'Fights enemy bots and captures enemy buildings. Shoots Ammo; with none it does no damage.' },
  // The army's two specialists (see BULWARK and TORCH): they garrison, rally, attack, reload and get repaired like warbots.
  bulwark: { name: 'Bulwark', plural: 'Bulwarks', speed: WARBOT_SPEED * 0.72, hp: 30, war: true, army: true, shield: true, parts: 3, range: 1.6,
    desc: 'A heavy robot with an energy shield across its front. The shield stops fire from ahead, for the Bulwark and for the robots behind it, until it is worn down. The shield returns after a few seconds. Shells, bombs and missiles come down over the shield, and fire from the side or behind gets past it. Its own blasters are weak: use it in front of warbots, not alone.' },
  torch:   { name: 'Torch', plural: 'Torches', speed: WARBOT_SPEED * 0.9, hp: 18, war: true, army: true, flame: true, parts: 2, range: 1.9,
    desc: 'A flamethrower robot. Its short cone of fire burns every enemy robot in it and destroys buildings, defenses and Walls faster than any other robot. It burns Fuel: a full tank lasts about 12 seconds of fire, refilled from Fuel kept at your Command Base, a Depot or a Fuel Station. If it is destroyed with Fuel aboard, it explodes.' },
  // The three answers to a Bulwark blob (see SKIRM, ARC and RAIL): they garrison, rally, attack, reload and get repaired like warbots.
  skirmisher: { name: 'Skirmisher', plural: 'Skirmishers', speed: WARBOT_SPEED * 1.55, hp: 9, war: true, army: true, flank: true, parts: 1, range: 1.3,
    desc: 'A fast, light raider. It drives around a Bulwark\'s shield and shoots it from the side or the back for double damage. It also targets Railgunners and Arc Casters (50% more damage) and Workers before warbots. Every few seconds it dashes. It shoots Ammo like a warbot but has little armor: massed warbots and Minigun Nests counter it.' },
  arccaster: { name: 'Arc Caster', plural: 'Arc Casters', speed: WARBOT_SPEED * 0.85, hp: 12, war: true, army: true, arc: true, parts: 2, range: 2.0,
    desc: 'Fires chain lightning. Each bolt hits one enemy robot and jumps to up to three more close by, weaker each jump, so it works best against robots packed together. It wears down a Bulwark\'s shield three times as fast as gunfire. It holds 10 bolts and recharges with Crystal (5 bolts each) at your Command Base or a Depot. It has short range and thin armor: Skirmishers counter it up close.' },
  railgunner: { name: 'Railgunner', plural: 'Railgunners', speed: WARBOT_SPEED * 0.7, hp: 16, war: true, army: true, railgun: true, parts: 3, range: 5, mag: 4, ammoShots: 2,
    desc: 'A slow, long-range gun robot. It charges for a moment (you see a glint at the muzzle), then fires one heavy slug up to 5 tiles at where its target was. The slug goes through every enemy robot in that line, and through a Bulwark\'s shield into the Bulwark. A fast robot can dodge it. It reloads slowly. Each Ammo is two slugs, and it holds four. Up close it has only a weak sidearm: Skirmishers counter it.' },
  // The giant (`jugg`: JUGG, js/juggernaut.js): Titanium on only. An army robot with its own guns, too big for any building.
  juggernaut: { name: 'Ironback', plural: 'Ironbacks', speed: WARBOT_SPEED * 0.5, hp: 100, war: true, army: true, jugg: true, parts: 8, range: 4.5, mag: 20, ammoShots: 2,
    desc: 'A giant walking war robot, worth about nine warbots in a fight. Its heavy gun reaches 5 tiles, hits every enemy robot in a small circle and hurts a Harrow. A Harrow it shoots goes after it and leaves your buildings alone. Alone it takes about a third off a Harrow. Four light guns protect its front and sides. It climbs a cliff one level high in about 10 seconds, but it can\'t shoot while it climbs and takes half as much damage again. It carries up to 16 Plate and gives it to your robots near it. It needs no charging. It is slow, and slow to turn. Railgunners (70% more damage), Bulwarks, Mortar Pits, Missiles and robots attacking from behind counter it. It takes 16 Titanium. A colony can have two, and each takes four places under the robot limit. It can\'t enter buildings, Troop Carriers, trains or tunnels that aren\'t extra large.' },
  // The colony's own Harrow (`shaker`: SHAKER, js/deep.js), as big (`jugg`: too big for any building): from a Core Works only.
  earthshaker: { name: 'Earthshaker', plural: 'Earthshakers', speed: WARBOT_SPEED * 0.4, hp: 200, war: true, army: true, jugg: true, shaker: true, range: 2.1,
    desc: 'A giant war machine built around a Harrow\'s core. It slams the ground: that stuns and hurts every enemy robot within 3 tiles, and breaks the Walls and buildings there. It walks straight through enemy Walls and smashes the buildings it passes. Small arms do about a third of their damage to it. Railgunners, Torches, Mortar Pits and Missiles hurt it badly. It is slow, has no gun, and fits only through tunnels two tiles wide. A colony can have one, and each needs a new core.' },
  // The four callsigns' special units (`special`: CONT_UNITS, js/contingency-units.js): one each, in a Contingency battle only,
  // from the Bot Foundry. They have no gun: ordered like warbots, they go behind the army and do their own work.
  quartermaster: { name: 'Quartermaster', plural: 'Quartermasters', speed: WARBOT_SPEED * 1.1, hp: 50, war: true, army: true, special: true, range: 0.01, parts: 5,
    desc: 'COBALT\'s special unit, in Contingency battles only. An armored supply truck. Your army robots within 4 tiles of it are kept supplied with Ammo and charge, fire a third faster and take a third less damage. It lays road behind it, so reinforcements arrive twice as fast. It has no gun. If it is destroyed, these effects end.' },
  crucible: { name: 'Crucible', plural: 'Crucibles', speed: WARBOT_SPEED * 0.9, hp: 40, war: true, army: true, special: true, range: 0.01, parts: 5,
    desc: 'RUBICON\'s special unit, in Contingency battles only. A furnace on tracks. For every two enemy robots destroyed within 5 tiles of it, it builds a new warbot, up to eight a battle. Destroyed Murmur don\'t count. It has no gun. When you face one, fight more than 5 tiles away from it.' },
  rainmaker: { name: 'Rainmaker', plural: 'Rainmakers', speed: WARBOT_SPEED, hp: 30, war: true, army: true, special: true, range: 0.01, parts: 5,
    desc: 'VIRIDIAN\'s special unit, in Contingency battles only. A mobile water cannon. Its jet reaches 4½ tiles, over your own army. It knocks back up to six enemy robots standing close together, and they can\'t shoot for 3½ seconds. Any gun it hits stops firing for 3 seconds, except a Command Base\'s hatches and Disruptor Towers. It does no damage. Bulwarks are not knocked back, and while their shield is up neither are the robots close around them.' },
  landbeacon: { name: 'Landing Beacon', plural: 'Landing Beacons', speed: WARBOT_SPEED, hp: 30, war: true, army: true, special: true, range: 0.01, parts: 5,
    desc: 'TYRIAN\'s special unit, in Contingency battles only. A rover that calls in landings. The rest of your landing kit comes down where it stands, not at your base, and it calls down four more warbots a minute, three times a battle. A column of light marks the spot 10 seconds before they land. Close to an enemy Command Base they land about 8 tiles from it. If the rover is destroyed, they come down at your base.' },
  // The Murmur (Colony, see WILD): creatures from nests (type 'nest'). Not built, never ordered.
  scuttler: { name: 'Scuttler', plural: 'Scuttlers', speed: WORKER_SPEED * 1.1, hp: 6, wild: true, bite: 1,
    desc: 'The smallest Murmur. It is fast, moves in packs and attacks any bot out in the open.' },
  brute:    { name: 'Brute', plural: 'Brutes', speed: WORKER_SPEED * 0.8, hp: 24, wild: true, bite: 3, smash: true,
    desc: 'A big, slow Murmur that is tough to kill. It tears up roads and attacks buildings and bots.' },
  // Their other forms (the Murmur on Active only, in the night packs from MURMUR.forms' nights: see murmurForms).
  leech:    { name: 'Leech', plural: 'Leeches', speed: WORKER_SPEED * 1.05, hp: 8, wild: true, bite: 0.5, drain: true,
    desc: 'Drains power. It attaches to a Fuel Station, a Generator or a streetlamp and shuts it off. Robots charging there lose charge, and its nest grows faster. Destroy it, then repair the building to restore power.' },
  spitter:  { name: 'Spitter', plural: 'Spitters', speed: WORKER_SPEED * 0.9, hp: 10, wild: true, bite: 1, spit: true,
    desc: 'A Murmur that attacks from a distance. It stays behind the Brutes and spits at a gun or a Wall from a few tiles away. Each hit does damage, and a gun it hits stops firing for a few seconds.' },
  sapper:   { name: 'Sapper', plural: 'Sappers', speed: WORKER_SPEED * 0.85, hp: 16, wild: true, bite: 2, smash: true, sap: true,
    desc: 'A Murmur that digs. It tunnels under your Walls and guns and comes up inside, beside what they protect. Nothing can hit it underground: attack it as it comes up. Its tunnel stays open for other Murmur.' },
  // The behemoth (HARROW; harrowTick in js/sim.js): the biggest of the Murmur, late and rare (the Hollow's mound, the
  // campaigns, now and then a long game on Active). Not a nest's: it walks at a colony and only a real army stops it.
  harrow:   { name: 'Harrow', plural: 'Harrows', speed: WORKER_SPEED * 0.45, hp: 240, wild: true, bite: 10, behemoth: true,
    desc: 'The largest Murmur. It walks straight at a colony and tears up the roads, track and pipes it crosses. Every few seconds it slams the ground, which stuns every robot within 3 tiles, destroys the Walls there and badly damages the guns and buildings. Small arms (warbots, Bulwarks, Skirmishers, turrets, Minigun Nests, Bunkers) do a quarter of their damage to it. Railgunners, Mortar Pits and Torches do full damage, and a Missile takes a quarter of its health. A pack comes with it, and Scuttlers riding on its back drop off when it slams. Only a large army can stop it. Fight it in the open, with your robots spread out, before it reaches your walls.' },
  // The one that flies (LANTERN; lanternTick in js/sim.js): Horde's Commander and Warlord waves only.
  lantern:  { name: 'Lantern', plural: 'Lanterns', speed: WORKER_SPEED * 1.1, hp: 165, wild: true, bite: 0, lantern: true,
    desc: 'The only Murmur that flies. It comes in Horde, in the later Commander and Warlord waves. It flies over your Walls to a Generator or Fuel Station, comes down over it and drains the power for 20 seconds, then flies to the next. With none left it attacks your Command Base. Flak Guns hit it at any time. Warbots and your other armed robots can hit it only while it drains. Pulse Turrets, Minigun Nests, Bunkers and Mortar Pits can\'t hit it.' },
};
const BOT_ORDER = ['worker', 'hauler', 'truck', 'tanker', 'roadtrain', 'freight', 'cargoship', 'tankship', 'ferry', 'destroyer', 'cargoplane', 'bomber', 'airship', 'shuttle', 'dropship', 'gunship', 'cargosub', 'troopsub', 'pike', 'line', 'flagship', 'magpod', 'crawler', 'carrier', 'agribot', 'paver', 'grader', 'tunneler', 'bombtruck', 'warbot', 'bulwark', 'torch', 'skirmisher', 'arccaster', 'railgunner', 'juggernaut', 'earthshaker', 'quartermaster', 'crucible', 'rainmaker', 'landbeacon'];
/*
 * Who carries what (see dispatch):
 * - Haulers (2 goods) do the short runs: between buildings less than TRUCK_MIN_DIST tiles apart.
 * - Freight Trucks (8 goods) do the long runs, from any building: a far mine's output to storage,
 *   storage to a far factory (which gets a bigger buffer, up to LONG_BUFFER of each input), and
 *   storage to storage (a Depot's supply orders, emptying a store). With trucks around, Haulers take a
 *   long run only when the building at the far end is about to run dry, or is a factory set to High with
 *   under two batches of the good held or coming (a Plate Mill or a Machine Shop: less Titanium than its box
 *   holds; `urgent` in dispatch: half the Haulers at most); a far producer waits for a truck until its output
 *   is nearly full.
 * - Trunk runs: a store TRUCK_MIN_DIST or more from the Command Base sends home the goods nothing near
 *   it uses, keeping EXPORT_RESERVE of each, by Road Train or Freight Truck only (never by Hauler).
 * - Road Trains (30 goods) only do storage-to-storage runs at least TRUCK_MIN_DIST long (supply
 *   orders and trunk runs), and only with a load of TRAIN_MIN_LOAD or more (any load when there are
 *   no Freight Trucks): a half-empty Road Train wastes its slow trip and wears the road. Freight Trucks
 *   leave those loads to a Road Train that can get there: trunk loads build up to TRAIN_MIN_LOAD, and a
 *   supply order of twice that or more waits for a train load until the Depot is down to a third.
 * - Backhauls: a truck or Road Train that delivers to far storage takes home what's waiting there.
 * Trucks are heavy: on concrete they go at TRUCK_ROAD of their speed, Road Trains at TRAIN_ROAD;
 * asphalt is full speed. A Depot's supply orders (b.keep) ask for goods to be kept there, up to
 * KEEP_MAX of each.
 */
/*
 * Liquids: Crude and Fuel only travel by Tanker (and Crude by pipeline, see PIPE_COST), or in a Freight Train's Tank Car
 * (TRAIN_CARS). Haulers, Freight Trucks, Road Trains and Freight Trains without one can't carry them. When no Tanker can get to the goods (none
 * left, or none on that road network), Haulers carry them one at a time, so nothing ever locks up.
 * Tankers do every liquid run, near or far; a production building's Crude or Fuel waits for a load of
 * TRUCK_MIN_LOAD (or until its output is nearly full).
 */
const LIQUID = { crude: true, fuel: true };
function isLiquid(g) { return !!LIQUID[g]; }
/*
 * Fuel is dangerous. A Tanker destroyed with a load on board, or a Refinery destroyed (by fire, a
 * missile or a nuke, not dismantled), explodes: radius r0 + r1 × how full it was, hurting every robot
 * (bot) and building (bld) in it, whoever's they are, at full strength in the middle and half at the
 * edge. Loaded Tankers and Refineries caught in a blast go up too, chain[0] to chain[1] seconds later.
 * A wrecked Refinery's Crude and Fuel burn in the blast instead of spilling.
 */
const BLAST = {
  tanker: { r0: 0.7, r1: 0.6, bot: 4.5, bld: 3 },
  torch: { r0: 0.55, r1: 0.55, bot: 4, bld: 2 }, // a Torch going up with fuel aboard
  refinery: { r0: 1.5, r1: 0.9, bot: 6, bld: 5 },
  fueltank: { r0: 1, r1: 2.8, bot: 8, bld: 7 }, // a Fuel Tank: far bigger, full (empty, little more than its shell)
  tankcar: { r0: 0.9, r1: 1.1, bot: 6, bld: 4 }, // a Freight Train's Tank Car (TRAIN_CARS.tank: 24 to a Tanker's 10)
  chain: [0.25, 0.7],
};
/*
 * Feed links: a production building feeds a neighbour (any of the 8 tiles round it) that uses what it makes
 * straight across, by a short conveyor (a pipe for Crude and Fuel), with no Hauler: one good every FEED_TIME
 * seconds a link. A building being fed works FEED_BOOST faster. Each producer feeds at most FEED_MAX
 * neighbours (side by side before corners). A Refinery also passes Crude on from its intake (to an Asphalt
 * Plant beside it, say). Storage never takes part: a link moves goods between factories, it makes none.
 */
const FEED_TIME = 2, FEED_BOOST = 0.1, FEED_MAX = 2, FEED_MAX_TANK = 4; // (a Fuel Tank, an oil bloc's hub, feeds up to four)
const FEED_NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const TRUCK_MIN_DIST = 12;
const HAUL_LOOK = 4; // on Ithaca I: at most so many carriers' ways to a pickup are looked for, the nearest first (dispatch's take)
// The charge (a truck's Fuel) an idle carrier needs for a pickup: BATTERY.low and half a point a tile of the way there, but one
// at `full` or more goes whatever that comes to, up to `far` tiles. One too low for every job that waits goes to fill up
// after `wait` s of being asked and nobody else to go (dispatch's take, carrierWaits).
const CARRY_FILL = { full: 90, far: 200, wait: 8, gap: 3 };
const HAUL_FAR = 12, HAUL_NEAR = 6; // a short Hauler run waits for a Hauler finishing within HAUL_NEAR of the pickup rather than send one from over HAUL_FAR away
const TRUCK_MIN_LOAD = 3;
const TRUCK_KEEP_LOAD = 4;     // a truck fills a supply order with at least this many (half a load; or half the order), unless the store has run dry
const TRUCK_ROAD = 0.8;
const LONG_BUFFER = 8;
const EXPORT_RESERVE = 4;
const TRAIN_MIN_LOAD = 18;     // (on plain road a Road Train only beats a truck with 18 or more)
const TRAIN_ROAD = 0.35;   // a Road Train on plain road: it needs asphalt
const TRAIN_CORNER = 0.36; // ...and takes corners slowly
const TRAIN_LEN = 1.5;     // tiles of road it fills (cab and two trailers): traffic queues behind that
const WEAR_TRAIN = 8;
/*
 * Ropeway: two stations ROPE_MIN to ROPE_MAX tiles apart, joined by a cable straight across anything.
 * Light bots ride it at ROPE_SPEED tiles a second; to the pathfinder a ride costs ROPE_COST times a
 * paved road of the same length. Trucks can't use it.
 */
const ROPE_MIN = 3, ROPE_MAX = 14, ROPE_SPEED = 1.8, ROPE_COST = 1.3;
/**
 * Viaduct: a level bridge straight across a valley, canyon or water between two clifftops VIA_MIN
 * to VIA_MAX tiles apart (no more than VIA_RISE levels apart: the deck runs at the higher one and
 * ramps down at the other), over ground lower than both ends. The ground below stays as it is:
 * bots, roads and buildings down there carry on underneath. It costs VIA_COST for every tile it
 * spans, paid from storage (as it comes in), and a worker at the near end puts it up in VIA_TIME seconds a tile. Every
 * bot can cross it, trucks and Road Trains included, and trains when track runs onto both ends.
 */
const AI_FORTRESS_SPAN_AT = 600; // the rival Viaducts onto an enemy's mesa or plateau from 10 minutes in (see aiFortressSpan)
const VIA_MIN = 2, VIA_MAX = 12, VIA_RISE = 2, VIA_COST = { cement: 3, alloy: 0.5 }, VIA_TIME = 5; // cost a tile spanned (Alloy rounded up)
const VIA_CLAIM = 3; // a Viaduct's far end claims the no-one's ground this far round it
/**
 * The Maglev line (BDEFS.magterm, BDEFS.magpylon, BOTS.magpod): an elevated guideway on pylons, straight across
 * anything, between two Maglev Terminals `min` to `max` tiles apart. A Terminal is on up to `hub` lines (a hub: b.line,
 * then b.magMore), so lines join into a network the pods run through, line by line. Planned in Paths (Maglev) with two
 * taps: a built Terminal of yours (the near end), then the far end (a clear spot where the far Terminal goes up, a
 * Terminal site, or a built Terminal); a line the straight way can't go (a blocked stretch, or longer than `max`) may
 * be routed via a new hub Terminal on the way (magRouteVia). A pylon stands every `spacing` tiles from the line's key
 * end (magSpots: the near Terminal, or the far one when the near one keys a line already), on open ground, a cliff top,
 * shallow water or over a road or track (its feet at the side: the way stays open), never on a building; a blocked spot
 * shifts to a shoulder tile; a spot in a chasm or rock is left out as long as the pylons either side of it stand, so a
 * line crosses a gap of up to `gap` tiles (two spans). The line costs `cost` a tile (and the far Terminal its own cost
 * when it's new), paid from storage as the goods come in like a Viaduct, and a Worker standing at the near Terminal
 * builds it out, `time` seconds a tile, the pylons going up one by one and the far Terminal last. Pods (`perLine` for
 * each line of a network, built at any of its Terminals' pod bays) carry BOTS.magpod.carry goods both ways, planned as
 * a Freight Train's loads are (railPlan: the far Terminals stock what the buildings round them need, each Terminal
 * keeps what the ones beyond it want, spare goods come home): a pod sets out once `fill` of its hold is worth it,
 * sooner when the far side runs low, or with at least `least` after `wait` s, dwelling `dwell` s at each end. Power: a
 * Generator with Fuel in it within its own radius of each Terminal, or a Thermal Plant's reach (magPowered, thermalNear); without one at either end, or in a
 * solar flare, the pods crawl at WORKER_SPEED. A pylon shot down (a Wall's toughness) cuts the line: pods stop short
 * and go back, one on the spans that rested on it is lost; a Worker from the nearer Terminal rides out and rebuilds it
 * in `repair` s at `spacing` tiles' cost. A Terminal lost suspends its lines (the guideway and pylons stand) until one
 * is built on its tile again (half a Terminal's cost, rounded up, from the panel: magRebuildCost). A line may bend at up
 * to `bends` pylons (each straight stretch `seg` to `max` tiles, `maxBent` in all, turning at most `turn` degrees at a
 * bend); a pod slows to `corner` of its top speed round a sharp bend, and through a hub, where it keeps the goods for the
 * Terminals beyond aboard and carries on (podThrough). The Architect builds a line to a far cluster of its own when the
 * haul is long and it has the Alloy and Chips (aiMaglev).
 */
const MAGLEV = { min: 6, max: 40, spacing: 3, gap: 6, cost: { alloy: 1, chip: 0.5, cement: 1 }, time: 3, perLine: 4, hub: 3, bends: 4, maxBent: 60, seg: 3, turn: 120, corner: 0.35, fill: 0.5, wait: 60, least: 2, dwell: 2.5, repair: 20,
  deck: 0.343, head: 0.464, podFrame: 1.0 }; // (drawing: the deck top this far up the screen over a pylon's foot, a Terminal's dock over its tile centre, the pod's frame in tiles)
/**
 * The Mass Driver and the Catcher (BDEFS.mdriver, BDEFS.catcher): a coil-gun line that throws sealed canisters of goods
 * in an arc over everything. A Driver is aimed (b.mdTo) at another of its colony's Drivers or at one of its Catchers,
 * `min` to `max` tiles away, and at nothing else (the owner, Nov 28 2026). Two Drivers aimed at each other are one
 * two-way line: each fires to the other, off the end of its ramp that faces it. A Driver is in one line at most: aiming
 * at a Driver pairs the two (it is aimed back), one already in a line is refused, and standing down either end (or
 * aiming it elsewhere) breaks the pair for both. A Driver and a Catcher are a one-way line: the Catcher only catches
 * (it never fires, so it needs no power); a Catcher takes up to `drivers` Drivers, all delivering to it. Both are
 * storage. Supply is automatic (mdPlan, every 2 s): the end farther from the Command Base (b.mdFar), when goods fly to
 * it, stocks what the buildings round it need (b.auto, as a far Rail Station does: within STATION_REACH, nearer it than
 * the Command Base, touching it, by road or on foot), and the Driver at the other end ships what it lacks (b.mdAuto:
 * {partner id: {good: n}}), out of what its colony holds beyond `reserve` of each (Haulers bring it, up to `hopper`);
 * what a far Driver holds beyond its own needs that nothing round it uses goes home. A goods list (b.mdSend: up to
 * `goods` goods, each with the reserve its colony keeps at home) overrides a Driver's automatic shipments: it sends just
 * those. A full canister is `load` goods (a part load goes after `partWait` s with `partMin` or more, or the whole of a
 * smaller need); the coils charge for `charge` s, then it fires, `reload` s between shots at each Driver, or `reloadLand`
 * s when a robot could walk from one end to the other (mdOverland: then it is a shortcut over land, not a crossing; the
 * owner, Nov 26 2026). The flight takes `flight` s at full range (`flightMin` at the shortest), its arc `arc` tiles high
 * at full range. Fuel flies in sealed drums (no Crude), shipped beyond a reserve of `fuelReserve` (a far Driver's
 * Generator powers its shots home); a rival's automatic shipments keep `aiReserve` of a good, not `reserve` (its Alloy
 * and Chips never sit in storage). Power: a Driver fires only with a Generator (with Fuel) within the Generator's radius,
 * or a Thermal Plant within its reach (magPowered, thermalNear), and each shot takes `shot` seconds of that Generator's
 * work, half a Fuel (mdShotPower; the economy audit of Nov 26 2026, owner-approved), none on a Thermal Plant's; without
 * either it waits (it still catches). The far end's cap, `full`, counts each good on its own. A canister has `hp`: an
 * enemy Flak Gun can burst it in flight (a canister low over either end, the first and last `low` of its flight, is out
 * of reach), and its cargo falls as crates where it comes down; if its end is gone when it lands, it lands anyway, as
 * crates. None in the Hollow (nothing flies under the cavern roof).
 * A Driver can also throw a Catcher kit (mdKit: the Catcher's cost, loaded at the Driver) to open ground `min` to `max`
 * tiles away that no one else holds (no Trade Post's pad): it lands as a Catcher site that assembles itself in
 * `kitBuild` s (no Worker needed), claims the land `kitClaim` tiles round it (b.claim, as a Port founded by sea does),
 * and the Driver is aimed at it: a foothold on an island or a mesa with none.
 * A far end nothing collects from fills up: past `full` of a good there (or what it keeps, if more), no more of it is
 * shipped there ("Far end full"). The rival builds a line to an island or mesa it holds that no road reaches
 * (aiMassDriver): a Catcher (or a kit) for supply one way, two Drivers when the far end has goods to send home.
 */
const MASSDRIVER = { min: 12, max: 50, kitClaim: 3, kitBuild: 20, full: 64, goods: 3, reserve: 20, fuelReserve: 6, aiReserve: 6, shot: 20, reserveStep: 10, reserveMax: 200, hopper: 32, load: 16, partWait: 20, partMin: 4, charge: 1.6, reload: 8, reloadLand: 10, drivers: 2,
  flight: 4, flightMin: 2, arc: 6, hp: 4, low: 0.1, feed: 1, muzzle: 0.55, catch: 0.42 }; // (drawing: the muzzle this far up the screen over the Driver's tile centre, the cradle over the Catcher's)
/*
 * Freight rail: track (S.rail) is laid in Paths (Rail), RAIL_COST a tile, paid when you build it and
 * laid at once, on open ground you hold or no-one does; it climbs a level at a time over a Ramp (RAIL_GRADE
 * speed there), like a road. It can cross a
 * road: a level crossing, red (road traffic waits) while a train is on it or coming (RAIL_SIG.zone, railRed).
 * Rail Stations stand beside the track; Freight Trains (56 goods) run between stations on the same
 * track: supply orders at a station (from another station first) and a far station's trunk runs to
 * the station nearest the Command Base, with loads of RAIL_MIN_LOAD or more.
 */
const RAIL_COST = { cement: 1.5, alloy: 0.25 }; // mostly Cement (sleepers and ballast): Alloy is too scarce for a long line to cost a bar a tile
const RAIL_MIN_LOAD = 10;
/*
 * Rail signals (sim.js: railTick, trainAhead, railJams): one train to a section of track (railBlocks, world.js).
 * tail: tiles behind its locomotive a train's wagons stand on; look: tiles past its braking distance it claims the
 * sections ahead; zone: tiles ahead (in sections it holds) a level crossing shows red; yield: seconds two trains wait
 * on each other before one gives way (backs into a loop or a station); room: tiles off the other's way it backs to;
 * giveUp: seconds a train waits with no way through before it drops its job; release: seconds at most it waits aside;
 * keepRight: what running on the left-hand track of a double line adds to a route (a tile = 1); busy: what a tile
 * under a train standing still adds; walk: what a tile of track (off a road) adds to a robot's route on foot (it crosses
 * track, but keeps off it lengthways).
 * Crossing the track (moveAlong, railEta): a road vehicle or robot only starts over a stretch of track (every track tile
 * of its way until it is off the track again: across a double track, or along a road laid over track on a diagonal) if
 * no train could be within reach of it before it is across, give or take clear seconds; it reckons a train up to warn
 * tiles off, and a train's nose reaches reach tiles round it. A crossing's lamps show red while a train could be there in
 * lamp seconds (trainNear). The last resort (trainRoadAhead): a train brakes for a vehicle still on a crossing ahead of it,
 * unless one stands there stuck for stuck seconds.
 * Collisions (railHit): what a train takes for each robot or vehicle it hits on the track (a share of its 30 health;
 * armour takes 60% of it, TRAIN_ARMOR), by size: hit.light a Worker, Hauler or the like, hit.bot a warbot, hit.heavy a
 * Bulwark or Torch, hit.truck a Freight Truck or Tanker, hit.big a Road Train or Crawler (and it stops for
 * stop seconds).
 */
const RAIL_SIG = { tail: 3, look: 4, zone: 10, yield: 2, room: 4, giveUp: 45, release: 60, keepRight: 0.6, busy: 3, walk: 2, warn: 18, reach: 1.2, clear: 0.6, lamp: 2.5, stuck: 4,
  hit: { light: 1.5, bot: 4, heavy: 7, truck: 9, big: 16 }, stop: 2.5 };
// A Troop Car ride's estimate of the waits behind other trains (railWait): seconds per other train out on the route, up to
// this much more for one standing at a red signal, and the most of the stations' red-signal share counted.
const RAIL_WAIT = { per: 6, red: 20, sig: 0.5 };
const SIGNAL_COST = { alloy: 1 }; // a Signal on the track (Paths → Signals), back to storage when taken down
/*
 * Rail logistics. A Rail Station stocks itself (its Auto supply, on unless it's switched off on its panel),
 * once a Freight Train runs on its track. A far station (one further from the Command Base than another
 * station on its track) keeps what the buildings round it need: those within STATION_REACH tiles of it,
 * and nearer to it than to the Command Base by STATION_NEARER: twice what each holds of its inputs and
 * Ammo, and what a construction site still lacks (none of what the buildings round it make themselves).
 * The station on the line nearest the Command Base, its home station, keeps what the far stations keep,
 * so a train can load at once. Each good is kept up to RAIL_AUTO_MAX. A train sets out when it can fill
 * RAIL_FILL of its wagons, or sooner when a far station is running low (a third of what it keeps) or out
 * of something, taking every good the far station is short of in one trip. Trucks leave the buildings a
 * far station serves to the train, unless one has run dry with nothing coming.
 * Station conveyors: a Rail Station hands goods to the factories touching it (any of the 8 tiles round it)
 * and takes their output, a good a link every STATION_FEED seconds, and swaps stock with a Command Base or
 * Depot touching it, STATION_SWAP goods at a time: what it keeps comes from the store, and (at the home
 * station) what trains bring in beyond that goes into the store.
 */
const STATION_REACH = 9, STATION_NEARER = 4, RAIL_AUTO_MAX = 60, RAIL_FILL = 0.45, STATION_FEED = 1, STATION_SWAP = 6;
// On a line a Tank Car serves, a Rail Station's hose takes the Crude or Fuel of a maker up to this many tiles off (pipeStation).
const STATION_PIPE = 2;
/*
 * Containers, phase 1 (docs/containers-design.md; the owner, Nov 28 and Dec 3 2026). Loading and unloading take time:
 * a Freight Truck, Road Train or Freight Train (CONTAINER.veh) handles loose goods at `loose` seconds a good at each
 * end (a full Freight Train about 3.4 s, a Road Train 1.8 s, a Freight Truck half a second: rail without yards carries
 * about 14% less on a 50-tile line, Road Trains 10%, trucks 6%); Haulers and Tankers stay instant. A **yard** is an
 * upgrade on a Depot, a Rail Station or a Command Base (`on`): bought on its panel for `cost`, paid from storage at once,
 * ready `build` seconds later, one to a building. Its gantry crane (on the building's own footprint) lifts a box of `box`
 * goods of one kind in `lift` seconds (a yarded end turns a vehicle round about 5.3 times faster than loose; `lift` was 0.18
 * until Dec 17 2026, halved by the owner to make yards worth building). A load picked up at a yard is packed in boxes: each good in whole boxes of `box`,
 * the last of a good in a part box (it takes a slot and a lift like a full one); a vehicle carries `box slots` =
 * its load / `box`, rounded (Freight Truck 1, Road Train 4, Freight Train 7; with the Cargo tech 1, 5 and 8). Boxes are
 * craned off at a yard; at an end without one they're unpacked by hand, at the loose rate. Without yards everything
 * moves loose, as before, just with the handling time.
 */
const CONTAINER = { box: 8, loose: 0.06, lift: 0.09, cost: { cement: 4, alloy: 3 }, build: 20,
  veh: ['truck', 'roadtrain', 'freight'], on: ['depot', 'station', 'lander'] };
const STORE_BESIDE = 4; // a truck that delivered to a building takes home what waits in storage this close to it
/*
 * Pipelines carry Crude and Fuel. Pipe is laid in Paths (Pipes): drag from one building to
 * another and it finds its own way there. PIPE_COST a tile, paid from storage and laid at once (or as
 * the goods come in), on any ground you hold or no-one does: over roads and track, under buildings, up and
 * down cliffs. A pipe joins every building it runs under or beside. Every second each pipeline moves
 * up to PIPE_RATE Crude: from Oil Pumps to the Refineries and Asphalt Plants on it (a Refinery keeps
 * up to PIPE_FILL), then to storage on it; and from storage on it to its Refineries. And up to PIPE_RATE
 * Fuel: from Refineries and Bio Farms to what burns it (Fuel Stations, Generators, Flame Towers, the
 * Missile Factory), then to storage on it; and from storage on it to what burns it. A piped pump's Crude
 * never waits for a Tanker, nor does Fuel made on a line with storage, and nothing on a line that has Fuel
 * to give waits for a Tanker to bring it. Raids, missiles and fuel blasts break pipe: a broken tile is
 * planned again at once and relaid when it's paid for.
 */
const PIPE_COST = { cement: 0.3 }; // cheap, and no Alloy (always the scarce one)
// Pipe across open water or a canyon (on stilts) or through rock (bored) costs more a tile; the route
// finder weighs a crossing tile PIPE_CROSS_WEIGHT times a land tile (the price ratio), so it goes round
// water or rock when that's cheaper, and straight across when it isn't.
const PIPE_CROSS_COST = { cement: 1.2 };
const PIPE_CROSS_WEIGHT = 4;
/** What a tile of pipe on tile t costs. */
function pipeCost(t) { return S.terrain[t] === T_GROUND || S.road[t] || (S.rail && S.rail[t]) ? PIPE_COST : PIPE_CROSS_COST; }
const PIPE_RATE = 4;
const PIPE_RATE_TANK = 8; // a pipeline with a Fuel Tank on it moves twice as much (its pumping station)
const PIPE_DRY = 20; // something on a Fuel line that has sat empty this long gets Fuel by Tanker again
const PIPE_FILL = 6;
const LANDER_AMMO_MAX = 40; // the most a Command Base's Keep Ammo here holds for its guards (landerAmmoKeep)
const PIPE_EVEN = 4; // storage on a Fuel pipeline evens out its Fuel while two stores differ by more than this (pipeStores)
/**
 * Driving: bots speed up at BOT_ACCEL tiles/s² and brake at up to BOT_BRAKE, slowing to BOT_CORNER of
 * their speed for a corner. Trucks are heavier: they set their own accel and brake and slow to
 * TRUCK_CORNER for corners.
 */
const BOT_ACCEL = 4.5;
const BOT_BRAKE = 8;
const BOT_CORNER = 0.6;
const TRUCK_CORNER = 0.42;
const KEEP_MAX = 60;
/*
 * Logistics (Nov 28 2026):
 * - GARRISON_KEEP: the supply orders a garrison that is not storage takes (an Outpost, a Bunker, a Keep, a Barracks: ORDERS.keep,
 *   setKeep), the most of each good. What it holds is for its own warbots (Ammo) and roof cannon (a Keep's Crystal),
 *   on top of what it asks for anyway (needsOf): stocked before a fight, it holds out longer.
 * - CAP_STEPS: the steps of a store's "Hold at most" (b.cap, ORDERS.cap): goods past the cap go to other storage
 *   (dispatch step 5) and nothing more is brought (storeTakes). No cap (the default) is today's behaviour.
 * - LINE: a Rail Station's or Depot's bulk traffic (b.ln, lineNote/lineTick): goods carried in and out by Freight
 *   Train, Road Train and Freight Truck in each of the last `mins` minutes, and the seconds a vehicle was at work on it.
 * - STARVE_ALERT: a building of yours that has held none of a good it needs, with none on the way, for `after` seconds
 *   gets a warning you can click (js/insight.js), each at most every `every` seconds, any at most every `gap`.
 */
/*
 * Troop Carriers (the owner's design, Dec 1 2026; sim.js "Troop Carriers"). A Barracks' vehicle bay holds `bay` of them
 * (BOTS.carrier: 8 seats, army robots and Workers). A group of army robots (or a Worker off to a far job) whose walk to
 * where they are going is `min` tiles or more by their route is looked at for a ride (every `check` s a group, at most;
 * a Worker after the train, workerRide): it rides only if the ride, counting
 * the carriers' drive out to them, `board` s to climb aboard and `unload` s to get off, takes at most `ratio` of the
 * walk's time and saves `gain` s or more. The carriers wait `wait` s at the pick-up for stragglers. They drop the riders
 * `short` tiles before the end, and never within `pad` tiles of an enemy gun's reach, enemy warbots or the Murmur (the
 * danger map), nor within `foe` tiles of an armed enemy robot: looking `look` tiles ahead along the way, they let the
 * riders out short of danger instead. A robot let out sits out rides for `again` s. A Barracks with carriers keeps
 * `fuel` Fuel for them; parked there they mend `mend` hp a second. A carrier leaves only with `go` or more in its tank.
 * Its panel's Take Workers aboard boards your Workers within `reach` tiles of it; Fill with warbots its Barracks' own, or
 * else those within `reach`.
 * The rival (aiCarriers, Commander and Warlord): with its Command Base `aiFar` tiles or more from its foe's, `aiPer`
 * carriers at each Barracks.
 */
const TROOP = { bay: 3, min: 28, check: 4, board: 4, unload: 2, ratio: 0.8, gain: 12, wait: 20, short: 4, pad: 2, foe: 8, look: 12, again: 45,
  fuel: 4, mend: 0.4, go: 35, aiFar: 50, aiPer: 2, reach: 10 };
const GARRISON_KEEP = { outpost: { ammo: 20 }, bunker: { ammo: 12 }, keep: { ammo: 40, crystal: 15 }, barracks: { ammo: 30 } };
const ADV_KEEP = { barracks: { ammo: 30, plate: 12 } }; // (with Titanium on: a Barracks takes an order for Plate too, garrisonKeep)
const CAP_STEPS = [5, 10, 20, 40, 80, 150];
const LINE = { mins: 5 };
const STARVE_ALERT = { after: 45, every: 300, gap: 30 };

/*
 * Roads are the backbone. Haulers (the only bots that carry goods) can't leave the road; a hauler
 * caught off it crawls back at HAULER_STRANDED speed. Workers and other civilian bots move at
 * OFFROAD_SLOW of their speed off roads, except while out gathering, farming or paving.
 * Road junctions (a road tile with roads on three or four sides) slow bots to JUNCTION_SLOW and
 * make them give way to crossing traffic, unless a traffic light runs the junction: then one axis
 * at a time drives through at full speed. A light stays green at least LIGHT_MIN_GREEN seconds,
 * switches when traffic waits on the other axis (at the latest after LIGHT_MAX_GREEN), with
 * LIGHT_CLEAR seconds of all-red in between.
 */
const OFFROAD_SLOW = 0.4;
/** A road laid through boulders, groves, ore or crystal clears them and costs this many times more Cement. */
const ROAD_CLEAR = 3;
/**
 * Roads are planned (and paid for) at once, then free workers pave them: PAVE_TIME seconds per
 * tile, PAVE_CLEAR_TIME through resources. Crews start where the road network already reaches.
 */
const PAVE_TIME = 1.5;
const PAVE_CLEAR_TIME = 3;
/**
 * Clear ground (Paths → Clear, Shift+C): resource tiles a colony marks on its own land or no-one's (Stalk groves,
 * boulders, Ore, Crystal, oil seeps, Uranium, Bloom veins; not a Bio Farm's crops or a Seed Mast's beds) are cleared by
 * free Workers, `time` s a tile, so a building or Wall can go there. The resource is destroyed and nothing comes back
 * (clearing is never quicker than mining it). A job of the Workforce's Paving row, within the road crew limit. A tile no
 * Worker can get to is left for `retry` s (as crates are, CRATE_RETRY). At most `most` tiles in one plan.
 */
const CLEAR = { time: 3, retry: 15, most: 600 };
/**
 * Road crews. At most a colony's road crew limit of Workers (P.roadCrew: one of ROAD_CREWS, set on the Roads tool in
 * Paths; ROAD_CREW unless set, 0 = no limit) lay planned road at once, so a long highway doesn't take every Worker
 * off building. A Roadworks' Pavers lay planned road too, PAVER_LAY times as fast as a Worker, and don't count toward
 * it. A Worker laying road goes to a construction site within PAVE_LEAVE tiles that is waiting for a builder (when no
 * free Worker is as near): building comes first.
 */
const ROAD_CREWS = [2, 3, 5, 0];
const ROAD_CREW = 3;
const PAVER_LAY = 2;
const PAVE_LEAVE = 10;
/**
 * Safety net: a colony with less than SALVAGE_BELOW of Stone or Fiber and nothing able to make it
 * gets 1 every SALVAGE_EVERY seconds, salvaged from the Command Base, so it can always rebuild.
 */
const SALVAGE_BELOW = 6;
const SALVAGE_EVERY = 20;
const HAULER_STRANDED = 0.25;
const JUNCTION_SLOW = 0.55;
const LIGHT_COST = { alloy: 1 };
/** An overpass lifts one road over the other at a junction: nobody slows down or gives way there. */
const OVERPASS_COST = { cement: 4, alloy: 3 };
const LIGHT_MIN_GREEN = 2;
const LIGHT_MAX_GREEN = 9;
const LIGHT_CLEAR = 0.45;

/* Warbot ammunition: each warbot holds WARBOT_AMMO shots and reloads in a garrison stocked with Ammo. */
const WARBOT_AMMO = 10;      // a full load: two Ammo's worth, so warbots go back to reload often
const AMMO_SHOTS = 5;             // shots in one Ammo
const RELOAD_REACH = 16;          // a warbot out of Ammo on an attack reloads and comes back (once) when a garrison with Ammo is this near (startReload)
// A warbot with no ammo can't fight at all: it leaves the fight and goes back to reload.
/**
 * Raiding: armed warbots holding a rally flag in enemy land, with nothing there to fight, tear up the
 * enemy's roads within SABOTAGE_RANGE tiles of the flag: one tile per SABOTAGE_WORK warbot-seconds.
 * A missile also wrecks the roads within MISSILE_ROAD tiles of where it lands.
 */
const SABOTAGE_RANGE = 2.5;
const SABOTAGE_WORK = 12;
const MISSILE_ROAD = 1.5;
const WARBOT_RANGE = 1.2;         // tiles: how far a warbot shoots
const WARBOT_RANGE_BLOCKED = 2.2; // ...and across a building or cliff that stops it closing in
const WARBOT_RANGE_GAP = 3.6;     // ...and from a clifftop across a narrow canyon (Sky islands)

// Terrain
const T_GROUND = 0, T_WATER = 1, T_ROCK = 2, T_CHASM = 3; // a chasm: a deep, sheer canyon between islands (Sky islands)
/**
 * Bridges and tunnels: a road over water is a bridge, a road through rocky crags a tunnel. Each tile
 * costs `cost` instead of road Cement, and workers take `time` seconds to build it, working out from
 * the shore (or the rock face). They join tiles on any level, and route planning only uses them when
 * the way round is longer than about `weight` road tiles.
 */
const CROSS = {
  [T_WATER]: { key: 'bridge', name: 'Bridge', cost: { cement: 2, alloy: 0.5 }, time: 6, weight: 14 }, // cheaper than a Viaduct span: Islands live on bridges
  [T_ROCK]: { key: 'tunnel', name: 'Tunnel', cost: { cement: 3, alloy: 1 }, time: 8, weight: 18 },
  [T_CHASM]: { key: 'skybridge', name: 'Sky bridge', cost: { cement: 3, alloy: 0.5 }, time: 9, weight: 16 },
};
/** Can a bridge (road or rail) go out over tile t? Water and chasms, not rock. */
function bridgeable(t) { return S.terrain[t] === T_WATER || (S.terrain[t] === T_CHASM && !voidTile(t)); } // (not the void of The Ring: only a Viaduct or Ropeway spans it)
/** Track over water or a chasm is a rail bridge, dearer than track on the ground. */
const RAIL_BRIDGE_COST = { cement: 3, alloy: 0.5 }; // the same as a Viaduct's span
// Naval maps (Islands, Lakes): a bridge or rail-bridge tile over water costs more the further it is from
// the nearest shore: the usual price up to BRIDGE_NEAR tiles out, then BRIDGE_STEP times more for each tile
// further. Short hops stay cheap; a long crossing costs several times as much, so ships are worth having.
const BRIDGE_NEAR = 2, BRIDGE_STEP = 1.5;
const LAKES_WET = 0.37;
// Ships: a Port's dock must open onto at least SEA_MIN tiles of water. A Ferry's six seats (FERRY_SEATS: a
// truck takes 2, a Road Train 3); once someone is aboard it waits FERRY_WAIT s for more before it sails;
// a bot waiting at a Port gives up after FERRY_GIVEUP s. In routes a ferry crossing costs FERRY_COST times
// the straight distance, plus FERRY_BOARD tiles' worth for the wait.
const NAVAL_ON = true; // ships and Ports on naval maps (false switches them off everywhere)
/*
 * Terraforming, stage 1 (Build → Terraform; a Grader does the work, see tfPlace and completeEarthwork in sim.js).
 * One job per tile. Raise or lower it a level (a flatten moves it as many levels as it takes to reach its target):
 * `time` seconds of work for each level of earth moved (a Grader works at BOTS.grader.rate: 19 s a level); raising costs `stone` Stone a level, lowering yields
 * `dug` (less than it costs, so a Grader is no better a Quarry: about 5 Stone a minute). Fill shallows (water beside land
 * becomes land, level with the lowest ground beside it): `fill` Stone, `fillTime` s, and only within `reach` tiles of the
 * shore as the map was made (tfInReach: no causeways across open sea). Dig a channel (land at the waterline beside water
 * becomes water): yields `dig` Stone, `digTime` s. Levels go from 0 to `top`. A plan takes `most` tiles at once. Yields
 * come out as crates on the spot (Haulers take them to storage). Raising's Stone comes by Hauler where a road reaches
 * the work, else straight from storage as the work goes (a Wall's way); filling's always comes from storage. Break Ramp
 * (rampBreakJob): a Ramp, anyone's but an ally's, dug out in `time` s for `dug` Stone, and the cliff is back.
 * Clear road (roadClearJob): a tile of anyone's road or track but your own and an ally's, torn up in `road` s for nothing.
 */
const TERRA = { time: 24, stone: 4, dug: 2, fill: 8, fillTime: 40, reach: 6, dig: 3, digTime: 36, road: 8, top: 4, high: 6, most: 48 }; // (top: as high as a job raises the ground; high: as high as a map has it, Sky islands)
/*
 * Terraforming, stage 2: soil, plants and water (the player's: rivals never build these, see t2Tick in sim.js and the
 * Terraform tab). Everything here is per tile, in layers made the first time they're needed (S.soil, S.grove, S.wet...).
 *
 * SOIL: a Composter (BDEFS.composter) burns a batch (`batch`, brought by Haulers to its `hopper`) every `every` s while
 * it has one, and every open tile within `reach` of it gains `gain` soil (0 to `max`): barren below `improving`,
 * improving below `rich`, rich from there. Rich soil is farmland (S.fert): Bio Farms plant on it. On richer soil crops
 * grow `crop` times as fast and give `yield` Fuel each (barren, improving, rich), and a Grove Planter's stalk groves
 * hold `stalk` Fiber. The Grader's Spread soil job (Build → Terraform) brings `spread` and adds `spreadGain` in
 * `spreadTime` s; its Reclaim job clears a crater, ash, scorched soil or a grove in `reclaimTime` s.
 */
const LAMP = { reach: 4, every: 1 }; // grow lamps in the caves (js/lamps.js): how far their light reaches in tiles, and the seconds a tile of farm ground takes
const SOIL = { reach: 4, every: 15, batch: { fiber: 1, stone: 1 }, hopper: 4, gain: 10, improving: 64, rich: 160, max: 200,
  crop: [1, 1.25, 1.5], yield: [1, 1, 2], stalk: [3, 4, 5], spread: { fiber: 2, stone: 1 }, spreadTime: 16, spreadGain: 64, reclaimTime: 20 };
/*
 * GROVE: a Tree Nursery's Agribot (BDEFS.nursery) plants groves on open ground within `reach` (up to `most` of them),
 * leaving open lanes (every third row and column from the Nursery stays clear: groveLane), `plantTime` s a grove. A grove
 * grows a step every `step` s: saplings until `young` steps, young until `mature`, then mature (forest ground: Greenreach
 * after a biome shift, `forest` times as fast). A mature grove bears a Fiber every `fiberEvery` steps, which the
 * Nursery's Agribot gathers (`gatherTime` s) and Haulers take from the Nursery. A foe's robots in a grove move at `slow`
 * of their speed (saplings, young, mature); groves burn (Torches, napalm) and can be cleared (Reclaim, or built over).
 * A rival's robots plan their routes round a foe's groves where the way round is short: each step into one costs `path`
 * more (saplings, young, mature; routeOpts sets opts.grove, findPath adds it). With no way round they go through.
 */
const GROVE = { reach: 4, most: 18, plantTime: 4, step: 2, young: 40, mature: 120, fiberEvery: 45, gatherTime: 3, slow: [0.85, 0.7, 0.55], forest: 1.5, path: [0, 1, 2] };
/*
 * IRR (irrigation): every `every` s each working Water Pump (BDEFS.wpump, built beside water) sends water along the
 * pipes joined to it (its owner's) and along canals a Grader dug (water tiles in S.tfTiles), up to `reach` tiles of them.
 * The ground within `fringe` of a watered pipe or canal is wet, and within `spray` of a pipe's end (a sprinkler) or the
 * pump. Wet ground (S.wet) turns green, lets Bio Farms plant crops on any ground (desert too), and crops on it grow `crop`
 * times as fast. An Atmosphere Engine's rain counts too: from Rain, while it has power, the ground in its circle is wet for
 * crops and the biome shift (rainWetAt; worked out from the Engine, nothing stored).
 */
const IRR = { every: 4, reach: 60, fringe: 1, spray: 2, crop: 1.2 };
/*
 * SHIFT (the biome shift): every `every` s each tile scores a point for improving soil, one more for rich, one if wet
 * and one if `cover` groves (young or mature) stand on it and round it. With `need` points or more, its terraform level
 * (S.tform) rises by its score; at `full` the tile shifts a step along its biome's `chain` (S.shift): the Rust to the
 * Long Grass to Greenreach (the Polar Caps thaw to the Long Grass first, then Greenreach; forests, swamps and the Shoals
 * stay as they are). Long Grass ground counts as improving soil, Greenreach's grows groves faster. Slow: a
 * long-game reward (about 10 to 20 minutes a step). Drawn with the two biomes' blend (biomeMixAt's look).
 */
const SHIFT = { every: 10, need: 2, cover: 2, full: 240, chain: { desert: ['savanna', 'jungle'], volcanic: ['savanna', 'jungle'], alien: ['savanna', 'jungle'], springs: ['savanna', 'jungle'], savanna: ['jungle'], polar: ['savanna', 'jungle'] } };
/*
 * Terraforming, stage 3: resources from the ground (the player's, like stage 2: rivals never build these). See the stage
 * 3 block in sim.js and js/terraform3.js.
 *
 * SEAM: hidden Ore and Crystal seams under the ground, beyond the deposits on it. None exist until a Seam Drill
 * (BDEFS.seamdrill) first surveys: then they're made from the map's seed, a seam in about `chance` of the `cell`-tile
 * squares of the map, `size` tiles of ground, Crystal `crystalShare` of them (never on Argos), holding `ore` or `crystal`
 * (up to a fifth more). A drill surveys out to `survey[0]` tiles the moment it stands, a tile further every `surveyEvery`
 * s it has power, out to `survey[1]`; found seams are its colony's. It works the nearest found seam in its survey at
 * `rate` a minute (Ore, Crystal) while it has power (a Generator burning Fuel, or a Thermal Plant, in reach), holding
 * up to `cap` for Haulers. Slower than an Ore Mine or a Crystal Tap on a deposit: a late supplement that never moves.
 */
const SEAM = { cell: 12, chance: 0.6, size: [3, 6], crystalShare: 0.4, ore: 60, crystal: 30, survey: [4, 8], surveyEvery: 30, rate: { ore: 2, crystal: 1 }, cap: 12 };
/*
 * SEED: a Seed Mast (BDEFS.seedmast) grows Crystal Seedbeds on the open ground within `reach` (up to `most` beds): it
 * prepares one every `prepEvery` s, seeds a prepared one with `seed` Crystal from its `hopper` (Haulers bring them),
 * and with power grows its seeded beds a step every `step` s: seeded, sprouting from `sprout` steps, ripe at `ripe`.
 * A ripe bed holds `yield` Crystal as a cluster that a Crystal Tap gathers; then it is prepared again. Without power
 * its beds starve and stop. A bed's full turn is about 7 minutes: 6 beds net about 1.7 Crystal a minute, less than one
 * Crystal Tap on a deposit (the late Chip and Crystal balance stays the deposits'). A growing field draws the Murmur a
 * little (`murmur` charge, like a Refinery's, in murmurPower). A Mast keeps `apart` tiles from another.
 */
const SEED = { reach: 2, most: 6, prepEvery: 10, seed: 1, hopper: 3, step: 5, sprout: 24, ripe: 84, yield: 3, murmur: 1, apart: 5 };
/*
 * THERMAL: a Thermal Plant (BDEFS.thermal) is a Generator that burns no Fuel: it powers what's round it the same way
 * (the factories a third faster, a Seam Drill's or Seed Mast's power, and a Maglev Terminal's or Mass Driver's,
 * whose shots then cost no Fuel: thermalNear), but never a megastructure (the owner, Nov 27 2026: a Fuel-free Deep
 * Core on volcanic maps would be too strong; they read only a Generator's Fuel), within `radius` (a tile less than a
 * Generator's), while lava, the Cinderlands' or Steamwells' hot water, or a Steamwells vent touches its tile
 * (thermalHot). It costs more than a Generator and only stands where the ground is hot: a reward on volcanic maps.
 */
const THERMAL = { radius: 3 };
/*
 * Terraforming, stage 4: military earthworks (the player's, like stages 2 and 3: rivals never build them, they only meet
 * them). See the stage 4 block in sim.js and js/terraform4.js.
 *
 * EW: the Grader's three line tools on the Terraform tab, dragged like Walls, one Earthworks site a tile (`time` s of a
 * Grader's work, `cost` brought as for Raise), cheaper than Walls. Done, the tile keeps the work in per-tile layers
 * (S.ewK its kind, S.ewO its owner + 1, S.ewH its strength, 1..`hp`): it stands on the ground as terrain does, for
 * everyone, its owner included.
 *  - Earth Bank (bank): heaped earth. Vehicles and heavy robots (`heavy`) can't cross it; other ground robots climb over
 *    at `slow.bank` of their speed. Its owner's (and allies') robots within `coverR` tiles behind it take `cover.bank` of
 *    the damage from fire coming across it (from more than a tile away, on the far side).
 *  - Fire Trench (trench): a revetted cut. Anyone crossing it goes at `slow.trench`; its owner's robots in it take
 *    `cover.trench` of the damage from fire (shells and bombs included).
 *  - Dragon's Teeth (teeth): concrete pyramids. Vehicles and heavy robots can't pass; small robots go between them at
 *    `slow.teeth`.
 * Shells, bombs and missiles wear them (`blast` strength a tile of blast reach, at the tile struck and those round it);
 * a heavy robot of a foe's army in the way breaks through (`breach` a shot, as a Wall). Warbots can also be ordered to
 * shoot one tile (an Attack order on it: ORDERS.command's `ew`, orderEwShoot): a heavy robot at `breach` a shot, a light
 * warbot at `light` of that (they add up on the order, whole points at a time). Below `worn` of `hp` a tile is
 * worn (it looks slumped; the rules stay), at 0 it is breached: a gap anyone crosses, kept in the layers for repair. A
 * Grader repairs: drag the same tool over a worn or breached tile (`fix` of the cost, `fixTime` s). Rivals route round
 * them (no blocked tiles for a heavy robot, `path` more for a slowed step) and their heavy armies shoot a way through.
 */
const EW = {
  kinds: {
    bank: { k: 1, cost: { stone: 3 }, time: 18, hp: 60 },
    trench: { k: 2, cost: { stone: 1 }, time: 16, hp: 40 },
    teeth: { k: 3, cost: { cement: 1, alloy: 1 }, time: 14, hp: 90 },
  },
  slow: { bank: 0.4, trench: 0.6, teeth: 0.85 }, cover: { bank: 0.6, trench: 0.5 }, coverR: 1.6, path: { bank: 4, trench: 1.5, teeth: 0.5 },
  heavy: ['truck', 'tanker', 'roadtrain', 'crawler', 'carrier', 'bulwark', 'grader', 'tunneler', 'bombtruck', 'brute', 'juggernaut', 'earthshaker'],
  worn: 0.6, blast: 14, breach: 2, light: 0.25, fix: 0.5, fixTime: 10,
};
/*
 * SLUICE: a Sluice (BDEFS.sluice, two tiles: R turns it) stands on the bank of a lake, a river or a canal where the
 * water meets ground no higher than its own, the water on one long side and that ground on the other. Shut, it holds
 * the water back. Opened (its panel, or the Open order), the water pours out over the connected ground of its level or
 * lower (sluiceFloodPlan: nearest first, the way the water runs, up to `most` tiles, or `perWater` a tile of the water
 * behind it), the front running out at `speed` tiles a second. Each tile it reaches goes through its stages: pouring
 * (the front, `pour` s), spreading (`spread` s), under water (until `stay` s after the gates opened; then it goes down,
 * the far end first, over `recede` s), wet mud (`mud` s) and dried silt (`silt` s), then it's ground again, part of it
 * left fertile (`fert`). Robots on the ground where the front arrives are knocked about (`botHit`); under water nobody
 * walks (routes go round, a robot caught there wades out at `slow.water`), mud slows to `slow.mud`, the front to
 * `slow.pour`. A building the front reaches loses `hurt` of its full strength (a Command Base never below 1) and is
 * knocked out (no work, no fire) while the water stands round it. Shut again (or spent), the Sluice refills for
 * `refill` s before it can open again. A Sluice the flood would put under water itself is refused.
 */
const SLUICE = { most: 90, perWater: 1.5, speed: 1.6, pour: 3, spread: 8, stay: 45, recede: 30, mud: 40, silt: 60, fert: 0.3,
  botHit: 3, hurt: 0.35, refill: 120, slow: { pour: 0.5, water: 0.3, mud: 0.6 }, every: 10 };
/*
 * CAVE (Cave in, a Grader job on the Terraform tab): on a Murmur tunnel tile (in your land or no-one's) it caves the
 * tunnel in for `len` tiles each way along it: the ridge slumps to a groove (S.caveIn: the Murmur never dig through it
 * again), and every exit of that nest cut off from its nest by it caves in too. On an exit (yours to cave: the Murmur's,
 * or a foe's Sap Head exit), it collapses it. `time` s of work, no goods.
 *
 * SAP: a Sap Head (BDEFS.saphead) digs a sap, a tunnel of its own, along a route its owner plans from it like a road
 * (up to `most` tiles, under anything a Murmur tunnel goes under: ground, roads, buildings, Walls), `dig` s a tile while
 * it stands (not switched off), up to `reach` tiles out. Only its owner sees the route. When the head passes under (or within `hear`
 * tiles of) a foe's building or Wall, that foe feels a tremor near it (once per `tremorEvery` s, the place given to
 * `tremorFuzz` tiles). At the route's end it breaks out: an exit (BDEFS.sapexit, its owner's, `exitArmor`) opens, and
 * the owner's ground robots go through the sap between the Sap Head and the exit as if it were a road `cost` times as
 * long (heavy robots too). A foe can shoot the exit down or cave it in, and the sap is dead; re-plan from the Sap Head.
 */
const CAVE = { len: 3, time: 14 };
/*
 * TUNNEL: the Tunneler (BOTS.tunneler) and its tunnels (S.tunnels; the block in js/sim.js). A Bore order gives it a
 * route of tiles (straight runs with bends, diagonals too) from an entrance on open ground (yours or no-one's) to an exit
 * on open ground (anyone's). It drives to the entrance and puts up the entrance portal (BDEFS.portal, `entry` s), then
 * cuts the route a tile at a time, underground at the face: `soil` s a tile, `rock` s through rock or under water, `fuel`
 * Fuel a tile from storage (it waits without). Each tile's spoil comes out as `stone` Stone at the entrance (up to
 * `spoilCap` held there; Haulers carry it off). At the end it breaks through: the exit portal opens, and its owner's
 * robots, vehicles and trains go through between the two portals (links in their routes, cost by length), unseen and out
 * of reach while inside. A foe within `hear` tiles of the face hears it (a rough mark `fuzz` tiles off, once per `alertEvery`
 * s a tunnel). Workers lay road (PAVE[1].cost a tile) or rail (RAIL_COST a tile) inside from a portal's panel, `lay` s a
 * tile. A portal shot down seals its end until a new one is built there (BDEFS.portal, from Build); a Grader's Cave in on
 * (or within a tile of) the tunnel, or a Missile or heavy bomb landing within `blast` of it, caves in `CAVE.len` tiles
 * each way: everything inside that stretch is lost, and the tunnel is shut until a Tunneler bores it out again from a portal.
 * `most` bounds a route's tiles (no limit in play: longer than any map is wide). `walk`: a tile of tunnel with no road
 * costs routes as a tile of open ground. Done cutting, the Tunneler drives like any robot (through its tunnels too); one
 * that broke through on a foe's land drives back through to the entrance unless given another order, and its Back
 * through tunnel order takes it through the tunnel whose portal is within `backNear` tiles. A person hears a dig from `near`
 * tiles and sees the tiles it cut there (`live`: seconds after the last one it still counts as at work; `again`: told anew).
 */
const TUNNEL = { soil: 20, rock: 35, fuel: 1, stone: 1, spoilCap: 12, entry: 6, hear: 6, alertEvery: 40, fuzz: 3, lay: 3, blast: 1.2, mark: 4, markFor: 180, most: 1200, portalArmor: 30, backNear: 6, near: 10, live: 45, again: 120, wideFuel: 2, wideTime: 1.6 };
const SAP = { most: 30, reach: 30, dig: 8, hear: 1, tremorEvery: 20, tremorFuzz: 2, exitArmor: 20, cost: 0.6 };
const SEA_MIN = 20, FERRY_SEATS = 6, FERRY_WAIT = 5, FERRY_GIVEUP = 90, FERRY_COST = 1.4, FERRY_BOARD = 8;
/** A Ferry founding a Port on another shore (orderFoundPort): the kit it loads at its Port, the land the new Port claims, the Workers it takes. */
const PORT_FOUND = { cost: { cement: 12, alloy: 4 }, claim: 4, workers: 4 };
const LANDING_GATHER = 40; // a Ferry on a beach landing sails this long after the order even if some warbots haven't come aboard
const SHIP_BURN = 0.3, SHIP_REFUEL = 70, PORT_FUEL = 4; // a ship's tank (0–100) drains this a second under way; it fills up (one Fuel) when tied up below SHIP_REFUEL; a Port keeps PORT_FUEL for them
// Planes: a tank (0–100) drains PLANE_BURN a second in the air (a full tank is about 45 s of flight); one Fuel at the
// Airfield puts back PLANE_FILL[type] of it: a Cargo Plane's big tank takes five Fuel to fill (a long round trip four to
// six), a Vulcan Bomber's two and a half, and each bomber sortie takes BOMBER.fuel more on top. An Airfield keeps
// AIRFIELD_FUEL for its planes; its panel counts the flights that covers as round trips of AIR_TYPICAL tiles each way.
// Loading takes PLANE_LOAD s; robots have PLANE_GATHER s to get aboard (then it goes with whoever is); a parachute takes
// AIR_DROP_FALL s to come down.
// Armored Freight Trains: an upgrade a train is given on its panel, paid for from storage there and then and fitted at the
// next Rail Station it stops at (it waits there while the yard works). Plating (more hit points, and it takes less of any
// damage), a pulse cannon on the locomotive for enemy robots and vehicles on the ground, and a twin flak gun on the last
// wagon for enemy aircraft (its shells burst like a Flak Gun's). Both run off the engine: no ammo to bring.
const TRAIN_ARMOR = {
  cost: { alloy: 6, chip: 3, crystal: 3 },
  fit: 12,      // seconds the station's yard takes to fit it
  hp: 40,       // extra hit points (a Freight Train has 30)
  takes: 0.6,   // the share of any damage it takes
  pulse: { range: 4.5, damage: 4, reload: 1.6 }, // (a Pulse Turret: 5 tiles, 5 a shot, every 1.3 s)
  flak: { range: 6, reload: 1.5 },               // one shell a time (a Flak Gun: 7 tiles, two every second)
};
/*
 * Freight Train cars (the owner's design, Dec 1 2026; sim.js "Train cars"). Fitted like armor: ordered on a train's
 * panel, paid from storage there and then, fitted at the next Rail Station it stops at (`fit` s). Each takes the place of
 * one goods wagon (`share` goods off what the train carries: 56, 42 with one car, 28 with both); one of each to a train.
 * troop: the Troop Car, `seats` army robots or Workers. They board and get off at Rail Stations, by the Troop Carrier's
 *   rule (TROOP: `min` tiles of walk at least, the ride at most `ratio` of the walk and `gain` s quicker), the train
 *   called off its freight runs for the ride (only one with nothing aboard); its own watch for danger (TROOP.look,
 *   TROOP.foe): it stops short and lets them out. Riders go down with the train.
 * tank: the Tank Car, `hold` Crude or Fuel (one at a time) between Rail Stations; pumped in and out (no handling time,
 *   never boxed). Destroyed with a load, it blows up (BLAST.tankcar, chain reactions like a Tanker's).
 */
/*
 * layer: the Track Layer (the owner's design, Dec 9 2026: a forward base planted by rail; sim.js "Track Layer"). Fitted
 *   like the others. The track you plan in Paths (Rail) that runs on from the end of its line is left for it (layerPlans):
 *   it drives to the end and lays it tile by tile ahead of itself, `rate` s a tile, paying each tile's track cost
 *   (railCost: RAIL_COST on open ground) from its hopper (`hold`: Cement and Alloy loaded at its home station; back to
 *   reload when short). Rail bridges on that track are paid from its hopper too (railCost), laid like any tile; a span
 *   dearer than its hopper holds (far out to sea) is left to storage. A Ramp the planned track needs (an unbuilt Ramp
 *   site on a planned tile: a rail drag plans one at a one-level cliff) it builds itself, standing at the end of the
 *   track: the Ramp's cost from its hopper (it loads Fiber too, up to `hold.fiber`, while a Ramp waits), `ramp` s to put
 *   up, then lays on over it. It also builds a Rail Station where its line ends (Deploy station: DEPLOY).
 */
const TRAIN_CARS = {
  share: 14,
  troop: { cost: { alloy: 6, chip: 4 }, seats: 24, fit: 12 },
  tank: { cost: { alloy: 5, cement: 4 }, hold: 24, fit: 12 },
  layer: { cost: { alloy: 6, cement: 6 }, fit: 12, rate: 1.5, ramp: 5, hold: { cement: 30, alloy: 8, fiber: 4 } },
};
/** Train car kinds (TRAIN_CARS), and each one's name. */
const CAR_KINDS = ['troop', 'tank', 'layer'];
const CAR_NAME = { troop: 'Troop Car', tank: 'Tank Car', layer: 'Track Layer' };
/** Every upgrade a Freight Train can take (armor, the Streamliner, the cars). */
const TRAIN_UP_KS = ['armor', 'stream', 'long', 'troop', 'tank', 'layer'];
/*
 * The Streamliner (the owner's design, Dec 5 2026; sim.js "Streamliner"): a Freight Train refitted for speed, like armor:
 * ordered on its panel, paid from storage there and then, fitted at the next Rail Station it stops at (`fit` s, goods
 * unloaded first). Top speed `speed` times a Freight Train's (about 8 tiles a second, still well under a Maglev Pod's 12),
 * quicker to speed up and stop (`accel`, `brake` times); a Ramp still slows it to RAIL_GRADE of that. It gives up `wagons`
 * of its four goods wagons (TRAIN_CARS.share goods each: 56 → 28) and `hp` hit points (30 → 20), and takes no armor; it
 * takes at most `cars` car (a Troop Car or Tank Car, each in place of one of the two wagons left: 14 goods).
 * TRAIN_STRIP: any fitted upgrade (armor, the Streamliner, a car) can be removed again at a Rail Station, `t` s, `back`
 * of its cost returned to the storage nearest (whole goods), so a train can be switched between freight and fast troop work.
 */
/*
 * The assault run (the owner's design, Dec 7 2026; sim.js "Assault run"): an armored Freight Train with a Troop Car,
 * ordered on its panel (Q) or the Trains panel, drives straight to a drop point on the track (its own, on land its owner
 * holds, or a foe's joined to its line), past the guns a train usually keeps clear of. First it takes on the army robots
 * that were selected at its home station (`gather` s at most for them to get there; it can also go with whoever is
 * aboard). On the way up to `guns` riders fire from the coach windows at enemy robots within KEEP.fire tiles, like a Keep's
 * gun slots (their own Ammo, a warbot's shot). At the drop it
 * stops on the track and lets them out over `drop` s, each sent at the enemy nearest the drop within `aim` tiles. Then it
 * holds there, its guns covering them, until its health is under `back` of its most or no enemy has come within `near`
 * tiles for `quiet` s; then it backs out to its home station and goes back to freight. Track cut ahead (a rail raid):
 * it lets them out at the end of the track.
 */
const ASSAULT = { gather: 40, guns: 6, drop: 4, aim: 10, back: 0.4, near: 6, quiet: 15 };
const TRAIN_STREAM = { cost: { alloy: 6, chip: 6 }, fit: 12, speed: 1.95, accel: 2.2, brake: 2, wagons: 2, hp: 10, cars: 1 };
const TRAIN_STRIP = { t: 8, back: 0.5 };
/*
 * The Long Train (the owner's design, Dec 9 2026; sim.js "Long Train"): a Freight Train coupled up to twice its length,
 * fitted like the others (ordered on its panel or the Trains panel, paid from storage, fitted at the next Rail Station it
 * stops in, goods unloaded first; removable for half back). `mul` times the wagons: everything it carries doubles (goods,
 * boxes, a Troop Car's seats, a Tank Car's hold, a Track Layer's hopper: each car is coupled double). Its wagons stand on
 * `tail` tiles behind the locomotive (RAIL_SIG.tail on a short train), so it holds that much more track (signals, crossings,
 * passing loops: it backs `tail` + 1 tiles clear); same top speed, `accel` and `brake` times a Freight Train's. Not with the
 * Streamliner (built light, the other way); armor is fine.
 */
const TRAIN_LONG = { cost: { alloy: 12, chip: 6, crystal: 6, cement: 10 }, fit: 16, mul: 2, tail: 6, accel: 0.8, brake: 0.8 };
const PLANE_BURN = 2.2, PLANE_FILL = { cargoplane: 20, bomber: 40, airship: 20 }, AIRFIELD_FUEL = 12, AIR_TYPICAL = 30;
const PLANE_LOAD = 3, PLANE_GATHER = 45, AIR_DROP_FALL = 2.2;
/** How much of plane u's tank (0–100) one Fuel fills. */
function planeFill(u) { return PLANE_FILL[u.type] || 40; }
const PLANE_MEND = 0.6;    // hit points a second a plane parked at its Airfield gets back
// Airfields: a runway RUNWAY_LEN tiles long runs straight out from the hangar. A plane rolls down it from the
// head, gathering speed (ROLL_ACCEL tiles/s²), and lifts off at the far end; in the air it turns at up to
// PLANE_TURN radians a second; it lands at the far end and brakes (ROLL_BRAKE) back to the head.
const AIRFIELD_HOLDS = { cargoplane: 1, bomber: 2 }; // planes of each type an Airfield has room for (an Airship takes no spot: it lives at its Masts)
/**
 * The Airship (BOTS.airship) and its Mooring Masts (BDEFS.mast). Two Masts make a line (b.line on both: a Mast is on
 * one line at most) and up to `perLine` Airships serve it (an Airship's line is the one its home Mast u.home is on). It
 * flies straight from Mast to Mast at its own speed, rising off one over `climb` s (and turning about, `turn` radians a
 * second) and settling onto the other over the last `settle` tiles, its nose at the Mast's mooring cup. Goods: the
 * Masts take part in the rail plan (railPlan), as a line's two stations: the far Mast (further from the Command Base)
 * stocks what the buildings round it need, the home Mast keeps that for it, and the far Mast's spare goods go home; a
 * trip sets out once its mixed load fills `fill` of the hold, or with anything at all once the far side is running low
 * (a third of what it keeps) or riders are aboard, or after `wait` s with at least `least`. It flies across empty to
 * fetch a load waiting at the other Mast. Riders: Workers and Warbots take the line in their routes (like a ferry
 * line: a crossing costs `routeCost` times the straight distance, plus `routeBoard` tiles for the wait); once one is
 * aboard it waits `boardWait` s for more; moored, it stays at least `dwell` s (unloading, loading). Fuel: its tank
 * (0-100) drains `burn` a second in the air; one Fuel puts back PLANE_FILL.airship of it; each Mast of a line with an
 * Airship keeps `mastFuel` Fuel, which Tankers or a pipeline bring. Masts stand at least `minDist` tiles apart.
 * Liquids: a trip carries at most `tank` Fuel and Crude in all (a small tank beside the hold), so a far base's Generators,
 * Fuel Stations and Factories are kept in Fuel from the home Mast's spare (beyond its own `mastFuel`). Riders: a Hauler
 * takes two of the six seats (as on a Troop Car); Freight Trucks and Tankers don't fit.
 */
const AIRSHIP = { perLine: 2, climb: 5, turn: 0.55, settle: 3.5, fill: 0.5, wait: 75, least: 4, dwell: 4, boardWait: 6, routeCost: 1.3, routeBoard: 10,
  burn: 0.9, mastFuel: 8, minDist: 8, tank: 10,
  nose: 1.09, // (tiles from a moored Airship's middle to the tip of its mooring cone, as the game draws it: see drawAirship)
  lift: 0.75 }; // (tiles up the screen from a Mast's tile to its mooring cup: [0.5, 0.08] of its B3D art. A moored Airship hangs there.)
/**
 * The Vulcan Bomber (BOTS.bomber): a sortie loads `ammo` Ammo and `fuel` Fuel at its Airfield (and Fuel in its tank for
 * the trip; it can't take off without both), flies to
 * one target (an enemy building, or a vehicle or robot out in the open, which it chases), drops its bomb (`fall`
 * s to the ground) and flies home: `damage` to the building it's aimed at (forts no lower than MISSILE_FLOOR),
 * `splashBld` to other buildings and `botDamage` to robots within `splash` tiles. Back on the ground it needs
 * `rearm` s before the next sortie. Flak Guns shoot it down.
 */
const BOMBER = { ammo: 6, fuel: 3, damage: 14, splash: 1.3, splashBld: 4, botDamage: 8, fall: 0.8, rearm: 25 };
/**
 * Napalm, the Vulcan Bomber's other payload (Bomb or Napalm, picked with its target): no bomb and no Ammo, but `fuel`
 * more Fuel loaded at its Airfield on top of the sortie (BOMBER.fuel and its tank), and it can be aimed at any ground.
 * Where it lands the tile and the eight round it (everything within `radius` tiles) burn for `burn` s: enemy robots
 * standing in it take `bot` damage a second and enemy buildings `bld` a second (a little: forts no lower than
 * MISSILE_FLOOR), crops and stalk groves there burn, and every patch of fertile soil in it is scorched for good: no
 * Bio Farm grows anything there again (see scorchSoil). The fire is worked out every `tick` s.
 */
const NAPALM = { fuel: 3, radius: 1.5, burn: 6, bot: 0.6, bld: 0.6, tick: 0.5 };
/**
 * An aircraft shot down (hitAircraft) falls burning for `fall` s along a descending turn (crashPath): `glide` tiles of
 * ground covered in all, slowing as it drops, its heading turning through `turn` radians (one way or the other), from
 * where it was hit. Then it crashes (crashLand): a fireball, `blast` big, and its wreck skids `skid` tiles on, slewing
 * round by up to `slew` radians, and burns `fire` s. The wreck stays for the rest of the game (S.wrecks, at most
 * WRECK_MAX: the oldest go first), `len` tiles long, on the tiles its hull lies across, until a building, road, track
 * or pipe is built over one of them or the ground there changes (the tide comes in): see clearWrecks. It's scenery: it
 * blocks nothing and hurts no one, and nor does the crash. `heavy`: the Airship's settling fall. A type with no entry
 * of its own falls as `plane`.
 */
const AIR_CRASH = {
  cargoplane: { fall: 7.5, glide: 7, turn: 2.4, skid: 0.5, slew: 0.25, len: 1.5, fire: 45, blast: 1.1 },
  bomber: { fall: 6.5, glide: 8.5, turn: 3.3, skid: 0.6, slew: 0.35, len: 1.1, fire: 35, blast: 1 },
  airship: { fall: 11, glide: 2.4, turn: 0.5, skid: 0.25, slew: 0.1, len: 2.2, fire: 75, blast: 1.4, heavy: true },
  plane: { fall: 7, glide: 6.5, turn: 2.4, skid: 0.5, slew: 0.25, len: 1.4, fire: 40, blast: 1.1 },
};
const WRECK_MAX = 32, CRASH_STEPS = 24; // (crashPath works the fall out in this many even steps)
/*
 * Space (space expansion, phase 1: the owner's design, Nov 2026). On the two maps out in space, The Ring and Orbital
 * platforms (spaceMap), nothing flies on wings: no Airfield, Cargo Plane, Vulcan Bomber, Airship or Mooring Mast, and no
 * Flak Gun (the Point-Defence Turret takes its place). Missiles and nukes still fly. Spacecraft (BOTS craft) are built at
 * a Launch Pad (BDEFS.launchpad) and based there, `holds` to a pad. A craft lifts straight up off the ground over `climb`
 * s, flies straight at flying height (it turns on the spot, `turn` radians a second) and comes straight down over `climb`
 * s on its pad or on any flat, free ground. Its tank (0-100) drains `burn` a second in the air; parked on its pad it
 * fills up, `fill` of the tank a Fuel, from the `padFuel` the pad keeps, and mends `mend` hit points a second. On a job
 * it turns for home below `low` (a Gunship also below `hurt` of its hit points). A craft that clips a drifting asteroid
 * takes `bump` damage (once a pass, `bumpGap` s apart).
 *   load     s a Shuttle or Dropship takes to load at its pad; a Dropship waits up to `gather` s for its squad
 *   ramp     s the Dropship's stern ramp takes to come down (and go up again); `out` s between robots walking out
 *   guard    a Gunship parked on its pad takes off at an enemy craft or armed robot this many tiles from the pad
 *   dock     how much faster its holder's Shuttles fly with a Docking Ring held (DERELICT)
 *   tow      a Shuttle towing an asteroid flies at this share of its speed
 */
const SPACE = { climb: 1.6, turn: 5, burn: 1.1, fill: 25, padFuel: 8, holds: 2, mend: 0.5, low: 30, hurt: 0.4, bump: 2, bumpGap: 3,
  load: 3, gather: 40, ramp: 1.2, out: 0.45, guard: 8, dock: 1.35, tow: 0.45 };
/**
 * The Gunship (BOTS.gunship): it hovers within `hold` tiles of its target and fires a purple laser bolt every `reload` s
 * at anything of an enemy's within `range` tiles: `craft` off a spacecraft (enemy spacecraft first, then armed robots,
 * then other robots, then the building it was sent at, then any building), `bot` off a robot, `bld` off a building.
 */
const GUNSHIP = { range: 4.5, hold: 3, reload: 0.7, craft: 3, bot: 2.2, bld: 3 };
/**
 * The Point-Defence Turret (BDEFS.pdturret): it tracks the nearest enemy spacecraft within its range (Gunships first) and,
 * failing one, the nearest enemy robot on the ground within `ground` tiles, spins up (`spin` s) and fires a burst of
 * tracers every `reload` s: `craft` off a spacecraft, `bot` off a robot. An Ammo is `rounds` bursts. It turns at `turn`
 * radians a second.
 */
const PDT = { ground: 3, reload: 0.2, craft: 1.5, bot: 0.8, rounds: 30, spin: 0.5, turn: 6 };
/**
 * Drifting asteroids (space maps: S.space.rocks; spaceSetup and spaceTick in js/sim.js). Rocks drift through the void on
 * set orbits (S.space.lanes), never over a deck or a rock: each is an ellipse, every point of it on a tile at least
 * `clear` tiles' steps from any ground (a whole tile of void between) and `edge` tiles from the map's edge. Where the whole ellipse fits, the rock goes
 * round and round it (a loop, `loop` tiles round: [least, most]); where only a stretch of it does, it swings along that
 * arc and back, easing at each end (`len` tiles long: [least, most]); either way at about `speed` tiles a second, and
 * no thinner than `thin` tiles across its narrow way. Where a rock is follows from the time alone. Orbits and rocks come
 * in pairs, each the other's twin by the map's half turn, so both colonies meet the same (an orbit round the map's very
 * middle is its own twin: its two rocks go round half a turn apart). Kinds: plain (a hazard: a craft that clips one
 * takes SPACE.bump), Ore-bearing and Crystal-bearing (`amt` of their good). A Mine or a Crystal Tap within `reach` tiles
 * of a passing Ore or Crystal rock mines it as it goes, `mine` goods a second (staffed, and with room in its store). A
 * Shuttle tows an Ore or Crystal rock to its pad, where it is broken up into a field of up to `tiles` deposit tiles
 * beside the pad. A rock towed away or mined out drifts back in on its orbit `respawn` s later. `r`: each kind's size
 * (tiles from its middle). `kinds`: the orbit pairs on each map.
 */
const DRIFT = { speed: 0.22, clear: 2, edge: 1.5, thin: 0.75, len: [8, 26], loop: [12, 64], reach: 5, mine: 0.5, respawn: 240, tiles: 6, amt: { ore: 36, crystal: 28 },
  r: { plain: 0.7, ore: 0.85, crystal: 0.8, salvage: 0.9, junk: 1.15 }, kinds: { asteroids: ['ore', 'crystal', 'plain', 'plain'], orbital: ['ore', 'crystal', 'plain'],
    graveyard: ['salvage', 'salvage', 'salvage', 'salvage', 'junk', 'junk', 'junk'], vfleet: ['ore', 'crystal', 'ore', 'plain', 'plain'] },
  // The Graveyard (GRAVE): `salvage`, wreckage a Shuttle tows to its Launch Pad, where it is broken down for these goods (into
  // the pad), drifting back in `salvageBack` s after; `junk`, debris lanes: `junkN` loose shards on each lane, spread along
  // it, never towed or mined: a craft that flies through one is clipped (SPACE.bump), the light hazard of the wreck field.
  salvage: { alloy: 8, chip: 5 }, salvageBack: 150, junkN: 3 };
/**
 * Derelict modules (space maps: S.space.mods): old Accord station modules adrift on the decks and rocks, neutral until a
 * colony holds them. One is held, as an Uplink is, by the colony whose land its middle stands in, unless an armed robot
 * of another colony stands within `jam` tiles of it. One pair of each kind, each the other's twin by the map's half turn.
 *   solar  a Solar Array: free power within `reach` tiles for its holder, a Generator's with no Fuel (every factory, Bot
 *          Foundry, Oil Pump and Refinery there works a third faster; a Maglev Terminal or Mass Driver there has power)
 *   dock   a Docking Ring: its holder's Shuttles fly SPACE.dock times as fast
 *   hulk   a Salvage Hulk: the first colony to hold it gets its haul once (`haul`: Alloy and Chips, into its Command
 *          Base); then it is stripped
 * `apart`: the fewest tiles between modules (and from a Trade Post or Uplink); `base`: the fewest from any Command Base.
 */
const DERELICT = { jam: 3, solar: { reach: 6 }, hulk: { haul: { alloy: 18, chip: 10 } }, apart: 9, base: 14, kinds: ['solar', 'dock', 'hulk'] };
/*
 * War scars (the owner's design, Nov 19 2026; see the War scars section of js/sim.js): a long war slowly turns the green
 * land between the colonies into a battlefield of craters, ash, charred stumps, scrap and bones. The setting is the
 * device's own (Settings: Off, Light or Full; Full by default) and is fixed into a game's settings when it starts
 * (S.settings.scars), so every device in a multiplayer game runs the same one; changed during a game, it applies from the
 * next. Looks, mostly: craters and ash never slow anyone. What plays: Haulers salvage scrap for Alloy (SALVAGE), and the
 * Murmur's tunnels lean toward big heaps of it (they drain the charge left in wreckage).
 *  light    a light scorch (S.ash 1..light): grass grows back over it one step every `step` s (about ten minutes)
 *  good     S.ash: burned to ash for good (Full: the heart of a blast, napalm); glass: a nuclear blast's black glass
 *  big      a blast this big or bigger leaves a big crater (a bomb, a Missile, a fuel blast, a crash)
 *  scrapMax piles of scrap kept at once (past it the oldest small pile joins its nearest neighbour); pileMax: Alloy in one
 *  fauna    the chance that an untouched open tile in a blast's reach had an animal on it (it dies: bones); bonesMax kept
 */
const SCARS = { levels: ['off', 'light', 'full'], light: 60, step: 10, good: 250, glass: 252, big: 0.7, scrapMax: 700, pileMax: 40, fauna: 0.1, bonesMax: 320 };
/*
 * Ruins (the owner's wish, Dec 17 2026: "blow up an enemy's base and it leaves tons of visible ruins"). A building
 * destroyed by force (not taken down, moved or captured) leaves its ruin where it stood (S.bruin: looks only, drawn by
 * js/ruins.js; its rubble's Alloy is the War scars scrap pile it comes with, salvaged as ever). A ruin stays for good on
 * War scars Full and Light (until something is built or laid over its footprint, or its rubble is salvaged), and on Off
 * fades away after `off` s, as the other remains do. `max`: ruins kept at once (past it the oldest goes). `none`: the
 * kinds of building that leave none (a Reactor leaves its own: RAD; walls, Gates, bridges' and lines' pieces, ramps and
 * the Murmur's leave rubble or nothing).
 */
const BRUIN = { max: 600, off: 1500, none: ['reactor', 'wall', 'gate', 'viaduct', 'ropeway', 'ramp', 'earthwork', 'magpylon', 'sluice', 'saphead', 'sapexit', 'crawlerbase', 'city'] };
/*
 * Salvage (salvageRun in js/sim.js): an idle Hauler pulls up on a road within `reach` tiles of a heap of scrap on its
 * colony's land or in no-man's land (never a rival's), cuts it up for `time` s and carries the Alloy (a whole unit, up to
 * its load) to storage. With no road that near but one within `field` tiles, it drives off the road to the scrap and cuts
 * it up out there (the owner's ask, Dec 18 2026: "salvage battlefields"). Not with an enemy near: CRATE_SAFE tiles on its
 * own land, `safe` out in no-man's land. Scrap lying within `sweep` tiles of a pile is cut up with it, so a broken army's
 * bits a tile or two apart pay (a lone warbot's half an Alloy still doesn't). Warbots holding a flag carry it home an
 * Alloy at a time like crates (flagScrap), cutting it out for `cutBot` s.
 */
const SALVAGE = { reach: 2.5, time: 5, field: 6, safe: 10, sweep: 2, cutBot: 2 };
/** How aircraft `type` falls and crashes (AIR_CRASH, or a plane's way for a type with no entry). */
function airCrash(type) { return Object.prototype.hasOwnProperty.call(AIR_CRASH, type) ? AIR_CRASH[type] : AIR_CRASH.plane; }
/*
 * Influence. Every finished building but the military ones holds CIV_CLAIM tiles round itself (the military
 * ones claim their wider ring, BDEFS terr), so a colony's land grows as it builds. You can build on any
 * ground no rival holds, within BUILD_REACH tiles of something of yours (a building, road or track) that
 * your bots can reach; defences (DEFENCE_TYPES) only inside your own land. A finished building whose ground
 * a rival's military ring takes is cut off: it stops working and crumbles away over CUT_CRUMBLE seconds
 * unless you take the land back.
 */
const CIV_CLAIM = 2, BUILD_REACH = 10, CUT_CRUMBLE = 90;
const DEFENCE_TYPES = new Set(['turret', 'minigun', 'bunker', 'disruptor', 'mortar', 'flak', 'pdturret', 'torpturret', 'keep', 'wall', 'gate', 'silo', 'nukesilo', 'lance', 'dome', 'sunder', 'coastal']);
const RUNWAY_LEN = 5, ROLL_ACCEL = 0.42, ROLL_BRAKE = 0.75, PLANE_TURN = 1.1, PLANE_CLIMB = 3;
const AIR_EDGE = 1.5; // planes keep their turning spots this far inside the map's edge
const SECLUDED_REACH = 16; // warbots at a cut-off post (a Drop Outpost) only go this far from it: for repairs, rally flags and attacks
const FOOT_CARRY = 12;     // off the road network (a foothold dropped by air), Workers carry goods by hand between buildings this close
const BUILD_FAR = 16;      // a site doesn't call a Worker from further off than this while one close by (FOOT_CARRY) will soon be free
const SITE_WAIT = { eta: 35, max: 45, foes: 8 }; // a Worker out of goods at a site waits there for goods a carrier will bring within `eta` s (at most `max` s; not with enemies within `foes` tiles)
const TOPUP_NEAR = 10;     // seconds' walk: how far an idle Worker goes to top up its battery (a flat one goes as far as it must)
const AIR_KEEP = 12;       // an Airfield keeps up to this many of each good the places it supplies by air are short of
const SHIP_MEND = 0.5; // hit points a second a ship tied up in Port gets back
/*
 * The Destroyer (BOTS.destroyer; sim.js "Warships"). Its main gun (`gun`): a shell every `reload` s at what's within
 * `range` tiles, flying `flight` s; `ship` off a ship it hits, `bot` off a robot or vehicle on the shore, `bld` off a
 * building (shellBuilding: a Command Base or Keep only down to its floor). Its magazine holds `mag` shells, `perAmmo` to an
 * Ammo, refilled at a Port (each Port with Destroyers keeps `portAmmo` Ammo for them). The laser anti-aircraft mount
 * (`laser`): every `reload` s it shoots down an enemy Missile in flight within `range` tiles, or burns `air` off an enemy
 * aircraft there; it runs off the engines (no ammo). Escorting, it keeps within `escort` tiles of the ship it guards and
 * goes after enemies within `guard` tiles of that ship; on patrol it turns aside for enemy ships within `hunt` tiles.
 * It heads home to the nearest Port by itself below `hurt` of its hit points, below `fuel` in its tank, or with an empty
 * magazine (and picks its order up again once it's mended, refuelled and rearmed: `ready`; after `wait` s in Port a third
 * of a magazine will do, or none from a Port with no Ammo: it goes out with its laser and looks again `dry` s on).
 */
const DESTROYER = {
  gun: { range: 7, reload: 2.4, ship: 7, bot: 5, bld: 4, flight: 0.7, splash: 0.8, splashBot: 2, turn: 2.4 },
  laser: { range: 4.5, reload: 0.35, air: 4 },
  mag: 30, perAmmo: 5, portAmmo: 4, escort: 3, guard: 8, hunt: 9, repath: 1.5,
  hurt: 0.3, fuel: 15, ready: { hp: 0.9, fuel: 80 }, wait: 60, dry: 150,
};
const SHIP_MIN_LOAD = 8; // a far Port sends spare goods home by ship in loads of at least this many // Lakes maps: how much of the land outside the middle lake is lakes (a noise threshold)
/** Track through rocky crags is a rail tunnel, bored like a road tunnel and costing the same. */
const RAIL_TUNNEL_COST = { cement: 3, alloy: 1 };

/* New-game map settings (each is a slider on the menu). */
const IMMENSE_SIZE = 4, PLANETARY_SIZE = 5;
const SIZE_PRESETS = [
  { name: 'Small', w: 30, h: 42 },
  { name: 'Medium', w: 40, h: 56 },
  { name: 'Large', w: 50, h: 70 },
  { name: 'Huge', w: 60, h: 84 },
  { name: 'Immense', w: 84, h: 118, ringfallHits: 9 },
  { name: 'Planetary', w: 120, h: 168, ringfallHits: 11 },
];
/*   levels  elevation levels (1 = flat)       scale  size of hills (smaller = more cliffs)
 *   extra   chance of extra ramps per cliff  gap    min tiles between extra ramps
 *   rock    noise height where rocky crags start (lower = more crags) */
const TERRAIN_PRESETS = [
  { name: 'Flat', levels: 1, scale: 12, extra: 0, gap: 0, rock: 0.73 },
  { name: 'Gentle', levels: 2, scale: 14, extra: 0.5, gap: 6, rock: 0.71 },
  { name: 'Rolling', levels: 3, scale: 12, extra: 0.35, gap: 8, rock: 0.69 },
  { name: 'Rugged', levels: 4, scale: 13, extra: 0.22, gap: 10, rock: 0.67 },
  { name: 'Mountainous', levels: 5, scale: 14, extra: 0.1, gap: 13, rock: 0.65 },
];
/*   density  how many resource fields   amount  how much each node holds
 * (Lowered a notch in resources version 2: Normal is what Sparse was, Rich what Normal was, Abundant what Rich was,
 * Sparse what Scarce was, and Scarce is new. Older saves and saved planets move up a notch to keep their maps:
 * resLevelUp.) */
const RESOURCE_PRESETS = [
  { name: 'Scarce', density: 0.45, amount: 0.5 },
  { name: 'Sparse', density: 0.55, amount: 0.6 },
  { name: 'Normal', density: 0.78, amount: 0.8 },
  { name: 'Rich', density: 1, amount: 1 },
  { name: 'Abundant', density: 1.3, amount: 1.3 },
];
const RES_V = 2;
/** A resource setting from before RES_V: the setting that gives the same map now (the old Abundant is gone: Abundant). */
function resLevelUp(k) { return Math.min(RESOURCE_PRESETS.length - 1, (Number.isInteger(k) ? k : 2) + 1); }
/* Map shape: a Long haul map is narrower and much longer, with the bases far apart. */
// Map types. The map picker (openPicker in js/ui.js) shows what stands here and nothing else, so a new map is one entry, put in at
// the end of SHAPE_PRESETS (saves and multiplayer keep a map as its index). Beside its rules it needs:
//   kind   its tab: 'classic' (terrain only, any biome) or 'special' (a rule or setting of its own)
//   group  its heading in that tab (MAP_GROUPS)
//   line   what sets it apart, in plain direct words: 60 characters at most (a Classic map's small card has room for about 40)
//   pic    a special map's picture, art/maps/<pic>.webp, 800 by 450, 60 KB at most: give it a row in tools/map-cards.js and run that
//   added  the day it goes live on the site, Eastern time, YYYY-MM-DD: marked New for two weeks
//   noRandom  Random: Any map and the Daily and Weekly Planets leave it out, until rivals play it well enough; Random: Special picks it
// `blurb` is the longer note, in Custom Game's bar and under the mouse; `tip` the one shown when a game starts. A map still being
// built says `hidden: true`, and may lack all of these until it goes live. node tools/help-coverage-test.js names whatever is missing.
const MAP_KINDS = { classic: { name: 'Classic', line: 'Terrain only, any biome' }, special: { name: 'Special', line: 'Each with its own rules' } };
const MAP_GROUPS = [
  { key: 'open', kind: 'classic', name: 'Open' },
  { key: 'divided', kind: 'classic', name: 'Divided' },
  { key: 'high', kind: 'classic', name: 'High ground' },
  { key: 'water', kind: 'classic', name: 'Water' },
  { key: 'underwater', kind: 'special', name: 'Underwater' },
  { key: 'underground', kind: 'special', name: 'Underground' },
  { key: 'space', kind: 'special', name: 'Space' },
  { key: 'planet', kind: 'special', name: 'The whole planet' },
  { key: 'surface', kind: 'special', name: 'On the surface' },
];
// Removed map types (`removed`, at the owner's request, Nov 28 2026: Fault line, Canyon maze, Pinwheel) keep their slot,
// because a save, a saved planet, a multiplayer game and the Contingency store a map type as its index here: they are
// offered nowhere (shapeLive), a new game asked for one gets the map named in `now` instead (liveShape), and a save made
// on one still loads (The Walking Factory, Dec 27 2026, for now: all of it is still here, and it comes back by taking `removed`
// and `now` away and moving its mission from MISSIONS_HELD into MISSIONS; the save holds the whole map; the fault's earthquake still runs from it: updateQuake in sim.js).
const SHAPE_PRESETS = [
  { name: 'Standard', kind: 'classic', group: 'open', line: 'Open ground with hills and cliffs.', blurb: 'Open ground with hills, cliffs and resource fields between the bases. Up to four players: with four, a colony in each corner.', w: 1, h: 1, ffa: true, players: 4, std4: true,
    tip: 'Standard: open ground with hills and cliffs. Your starter fields are around your landing site. Richer Ore and Crystal and an oil seep are just past your border. You and your rival will both want the fields in the middle. Build an Outpost early to claim more land, and watch the ramps up the cliffs.',
    quadTip: 'Standard for four: a colony in each corner, with hills, cliffs and resource fields between. Your nearest neighbors are to the north and to the east. The colony in the opposite corner is the farthest away.' },
  { name: 'Long haul', kind: 'classic', group: 'open', line: 'Long and narrow, bases far apart.', blurb: 'A long, narrow map with the bases far apart, so supply lines are long: use trucks, Road Trains and rail. Ore and Crystal fields hold 50% more. With 3 players it is 1 vs 2: you against a team of two, side by side at the far end.', w: 0.75, h: 1.7, haulRich: 1.5, players: 3, v12: true,
    tip: 'Long haul: a long, narrow map with your rival at the far end. Ore and Crystal fields hold 50% more, but the good ones are far from your base. Pave the route (Paths (Pave)) and carry the goods to your base by Freight Truck, Road Train or rail (Paths (Rail)). Defend the supply line: put turrets where it narrows and keep warbots nearby.' },
  // (Chokepoint until Dec 28 2026, now The Narrows: `choke` is its flag still, for saves, the Weekly Planet and the Contingency.)
  { name: 'The Narrows', kind: 'classic', group: 'divided', line: 'A pass with a hill.', added: '2026-12-28', blurb: 'Two mountains leave one wide pass in the middle, with a steep hill in it. The hill has rich Crystal and the Trade Post, with a lane on each side. A narrow raised road runs around each mountain. In 2 vs 2, allies land side by side.', w: 1, h: 1, choke: true, minLevels: 3, players: 4, evenOnly: true, pair4: true,
    tip: 'The Narrows: mountains close both sides, so armies meet in the pass in the middle. Take the hill there: it has rich Crystal and the Trade Post, and turrets on it cover part of the lanes beside it. The lanes are too wide to wall cheaply. Each mountain also has a raised road, a slower way around with a ramp at each end. Wall it off at the top of its ramp, or send a squad along it.' },
  { name: 'Islands', kind: 'classic', group: 'water', line: 'Each base on its own island.', blurb: 'Each base is on its own island, with two or three medium islands between and wide sea around them. Cross by ship, or by long bridges, which cost a lot.', w: 1.15, h: 1.45, islands: true, naval: true, ffa: true, tip: 'Islands: wide sea separates the islands. Build a Port on your shore, then order ships and a Ferry at its shipyard. A Ferry can land warbots on any shore. You can also build an Outpost near your shore and a bridge from there (Paths (Bridges)), but long bridges cost a lot.' },
  { name: 'Crater', kind: 'classic', group: 'high', line: 'The richest fields are in a crater.', blurb: 'The richest fields are in a sunken crater in the middle, with one ramp down on each side.', w: 1, h: 1, crater: true, minLevels: 3, ffa: true, tip: 'Crater: the richest fields are on the crater floor in the middle. One ramp leads down on your side. You can build more with Paths (Ramps).' },
  { name: 'Plateaus', kind: 'classic', group: 'high', line: 'High bases with two slopes down.', blurb: 'Each base is on a high plateau surrounded by cliffs, with only two slopes down. Bases are easy to defend but slow to expand from.', w: 1, h: 1, plateau: true, minLevels: 3, ffa: true, tip: 'Plateaus: your base is on high ground with only two slopes down. Build walls across the slopes to defend it, then expand to the lower ground.' },
  { name: 'Sky islands', kind: 'classic', group: 'high', line: 'Tall mesas. Cross by Viaduct.', noMurmur: true, blurb: 'Mesas high above a canyon floor. Cross from mesa to mesa on Viaducts.', w: 1.15, h: 1.45, islands: true, sky: true, ffa: true, tip: 'Sky islands: each colony starts on its own mesa, with around a dozen smaller mesas between. A chain of mesas always links the sides. The cliffs are sheer, with no slopes down to the canyon floor. Deposits on the mesas hold more than usual. Cross between clifftops with Viaducts (Paths). A Ropeway (Paths) can reach the canyon floor, but there is little there.' },
  { name: 'Rift', kind: 'classic', group: 'divided', line: 'A chasm with a few rock arches.', blurb: 'A chasm splits the map. The only ways across are a few rock arches.', w: 1, h: 1, rift: true, tip: 'Rift: a chasm splits the map. The only natural ways across are a few rock arches. Defend the arches on your side with turrets and Mortar Pits. You can build a bridge over the chasm to open another crossing, but it is slow.' },
  { name: 'Ring valley', kind: 'classic', group: 'divided', line: 'Two long ways around a mountain.', blurb: 'A mountain too steep to climb fills the middle, with a valley around it on each side. Both ways around are long.', w: 1, h: 1.1, ring: true, tip: 'Ring valley: a mountain too steep to climb fills the middle, with a valley around it on each side. Both ways around are long: defend one and attack along the other. The only shortcut is a long tunnel through the mountain.' },
  { name: 'Oases', kind: 'classic', group: 'open', line: 'Bare rock with a few rich oases.', blurb: 'Mostly barren ground and crags, with a few rich oases joined by narrow passes. Expand early to claim the oases.', w: 1.05, h: 1.05, oases: true, tip: 'Oases: resources are only near your base and in a few rich oases joined by narrow passes. Take the oases early and defend your supply lines.' },
  { name: 'Crossroads', kind: 'classic', group: 'high', line: 'Four mesas around a rich plaza.', blurb: 'A mesa in each corner, each with three slopes down to open lowland, and a rich plaza in the middle. With two players, two rich mesas are free. Up to four players take a corner each.', w: 1.2, h: 1, cross: true, minLevels: 3, players: 4, tip: 'Crossroads: your base is on a mesa in one corner. Three slopes lead down from it: one toward each neighboring corner and one toward the rich plaza in the middle. The lowland between the mesas is open ground. The two mesas no one holds are rich. Robots can climb any mesa by its slopes, so defend yours and expand to the plaza and the free mesas.',
    quadTip: 'Crossroads: a colony on a mesa in each corner, with open lowland between and a rich plaza in the middle. Three slopes lead down from your mesa: one toward each neighbor and one toward the plaza. Attacks can come up any of them. Your rivals\' mesas have the same three slopes. The colony across the plaza is the farthest away.',
    spareTip: 'Crossroads: a mesa in each corner, with open lowland between and a rich plaza in the middle. The mesa to your north is free and rich. The red rival across the plaza is next to it too. The green rival is to your east. Three slopes lead down from every mesa: one toward each neighbor and one toward the plaza.' },
  { name: 'Lakes', kind: 'classic', group: 'water', line: 'Many small lakes. Bridges save detours.', blurb: 'Many small lakes, with land routes winding between them. Bridges save long detours.', w: 1.1, h: 1.1, lakes: true, naval: true, tip: 'Lakes: many small lakes, with land routes winding between them. Bridges save long detours.' },
  { name: 'Tidal flats', kind: 'special', group: 'surface', line: 'Robots can walk between the islands at low tide.', pic: 'tidal-flats', blurb: 'Low islands joined by sandbars. At low tide robots walk across. At high tide the sea covers the sandbars and washes any robot still on them ashore.', w: 1.15, h: 1.45, islands: true, naval: true, tidal: true, flat: true, tip: 'Tidal flats: sandbars join the islands. They are dry at low tide and under the sea at high tide, with a warning before each change. Robots can walk across at low tide. Nothing can be built on the sandbars, so trucks still need bridges or ships.' },
  { name: 'River delta', kind: 'classic', group: 'water', line: 'A wide river with a few shallow fords.', blurb: 'A wide braided river splits the map. Robots can wade the shallow fords, but trucks need bridges. The islets in the river are rich and the banks are fertile.', w: 1.1, h: 1.1, delta: true, naval: true, flat: true, tip: 'River delta: a braided river runs across the map. Robots can wade the shallow fords, slowly. Haulers and trucks need a bridge. The islet in the middle of the river is rich, and the banks are fertile for Bio Farms.' },
  { name: 'Volcano', kind: 'special', group: 'surface', line: 'It erupts every few minutes over the richest deposits.', pic: 'volcano', blurb: 'A volcano in the middle, with rivers of lava down its sides and the richest deposits on its slopes. It erupts every few minutes.', w: 1.1, h: 1.1, volcano: true, minLevels: 4, tip: 'Volcano: the richest deposits are on the volcano\'s slopes. Every few minutes it erupts and drops lava bombs on them, with a warning first. Bridge the lava rivers, or go around where they end.' },
  { name: 'Fault line', kind: 'classic', group: 'divided', removed: true, now: 'Rift', blurb: 'Removed: Rift is the nearest.', w: 1, h: 1, tip: '' },
  { name: 'Canyon maze', kind: 'classic', group: 'divided', removed: true, now: 'The Narrows', blurb: 'Removed: The Narrows is the nearest.', w: 1, h: 1, tip: '' },
  // For three or four players only (minPlayers): built round the colonies, with no layout for two.
  { name: 'The Wheel', kind: 'classic', group: 'high', line: 'Three ramps up to a rich hill.', blurb: 'For three players. Rock ridges between the colonies divide the map, with a route around the rim. The raised hub in the middle has the richest fields, with one ramp up from each side.', w: 1, h: 1, wheel: true, minLevels: 3, ffa: true, players: 3, minPlayers: 3, tip: 'The Wheel: three rock ridges divide the map. The raised hub in the middle has the richest fields, with one ramp up from each side. To reach a rival, take the long route around the rim or fight for the hub.' },
  { name: 'Three Mesas', kind: 'classic', group: 'high', line: 'Bases on mesas above a rich basin.', blurb: 'For three players. Each colony is on a tall mesa with one way down into a rich basin. The canyons between neighbors can only be crossed by Viaduct.', w: 1, h: 1, mesas: true, minLevels: 4, ffa: true, players: 3, minPlayers: 3, tip: 'Three Mesas: your colony is on a tall mesa with one ramp down, toward the rich basin in the middle. A canyon separates you from each neighboring mesa. Go down through the basin, or cross the canyon with a Viaduct (Paths).' },
  { name: 'Pinwheel', kind: 'classic', group: 'high', removed: true, now: 'Crossroads', blurb: 'Removed: Crossroads is the nearest.', w: 1.2, h: 1, quad4: true, players: 4, minPlayers: 3, tip: '' },
  { name: 'Four Isles', kind: 'classic', group: 'water', line: 'Four islands and a rich one between.', noMurmur: true, blurb: 'For three or four players. Each colony has an island in a corner. The rich island in the middle has the Trade Post, with islets between. In 2 vs 2, a sandbar joins the allies\' islands.', w: 1.2, h: 1, quad4: true, isles4: true, islands: true, flat: true, naval: true, players: 4, minPlayers: 3, tip: 'Four Isles: each colony is on its own island. Build a Port and ships, or long bridges. The island in the middle has the richest fields and the Trade Post. In 2 vs 2, a sandbar joins your island to your ally\'s, and robots can wade across.',
    spareTip: 'Four Isles: each colony is on its own island. The island to your north is free and rich. Build a Port and ships, or long bridges. The island in the middle has the richest fields and the Trade Post.' },
  { name: 'Twin Valleys', kind: 'classic', group: 'divided', line: 'Two valleys joined by two passes.', blurb: 'For four players, made for 2 vs 2. A mountain ridge splits the map into a west valley and an east valley, with two colonies in each. Only two passes cross it.', w: 1.2, h: 1, quad4: true, twin: true, players: 4, minPlayers: 4, tip: 'Twin Valleys: a mountain ridge splits the map into a west valley and an east valley. Only two passes cross it, and both have rich fields. In 2 vs 2 your ally shares your valley. Hold the passes.' },
  // Long Haul 2v2: the Long haul planet (as long, and 1.6 times as wide), standing upright, with two colonies side by side
  // at each end, all four the same (mirrored left to right and end to end: see haul4Map). `teamDefault`: picking it turns
  // Teams: 2 vs 2 on.
  { name: 'Long Haul 2v2', kind: 'classic', group: 'open', line: 'Long haul for two teams of two.', blurb: 'For four players, made for 2 vs 2. A wider version of Long haul, with two colonies side by side at each end. The richest fields are along the middle, so supply lines are long.', w: 1.2, h: 1.7, haul4: true, haulRich: 1.5, players: 4, minPlayers: 4, teamDefault: true, tip: 'Long Haul 2v2: two colonies side by side at each end of a long map. In 2 vs 2 your ally is beside you and the other team is at the far end. Every Ore and Crystal field holds 50% more than on other maps, and the richest ones are farthest from the bases. There is a neutral Trade Post at the center and more along the middle line. Extend Depots, Freight Trucks, Road Trains and rail up the map, and defend the supply line.' },
  // The Hollow (LORE.md): the Murmur's cavern lair under the Bloom, its own map with its own look (the biome 'hollow',
  // whatever the Biome setting) and always night. `murmur` and `alwaysNight` are read by the Murmur's night system.
  { name: 'The Hollow', kind: 'special', group: 'underground', line: 'Always dark, no aircraft, and many Murmur nests.', pic: 'the-hollow', blurb: 'Underground and always night. Caverns joined by passages, with chasms and black lakes between them. It has many Murmur nests and the largest one, the Deep\'s mound. The only daylight comes down the breach shafts.', w: 1.15, h: 1.25, hollow: true, murmur: 'active', alwaysNight: true,
    tip: 'The Hollow: your base is under a breach, a shaft of daylight in the cavern roof. Ringfall only comes down through the breaches, and it leaves rich deposits. No crops on this map. Harvesters get Fiber from the violet Bloom veins, which attracts the Murmur. Fuel comes from oil seeps. The richest Crystal is above the chasms: reach it by Ropeway or a bridge (Paths). No aircraft on this map. Rock sometimes falls from the ceiling. Falling dust marks where it will land.' },
  { name: 'Grand Canyon', kind: 'classic', group: 'high', line: 'Two high rims above a river.', blurb: 'Each colony starts on a high canyon rim. Below are rocky shelves and a river with green banks, Ore and Crystal. The river splits around islands and is narrow in between.', w: 1.2, h: 1.4, grandCanyon: true, minLevels: 4, naval: true, river: true, // (river: ships sail its river, but it's a heights map, not a naval one: no Naval badge, no Shoals biome)
    tip: 'Grand Canyon: your colony starts on a high rim. Two single-lane routes lead down from each rim: a switchback and a trail through a side canyon. Ships can sail around the islands in the river, robots can wade at the fords, and a Viaduct can cross where the river is narrow.' },
  // Passenger Town (LORE.md: the empty town, in Greenreach): the Pathfinder's town fills the middle (townSetup in world.js).
  // Two colonies face each other across it; three ring a round town (turned 120°), four sit one on each edge of a
  // square one (turned 90°). Its avenues are old Accord roads (townSetup).
  { name: 'Passenger Town', kind: 'special', group: 'surface', line: 'Strip empty buildings for goods and to open new streets.', pic: 'passenger-town', blurb: 'An empty Accord town stands between the bases. Its buildings block the way and its streets are a maze, but its old avenues still work as roads. Strip a building for Cement, Alloy and Chips, and its lot becomes a new way through.', w: 1, h: 1.1, city: true, flat: true, players: 4,
    tip: 'Passenger Town: an empty town stands between the bases. Its buildings block the way and its streets are a maze. Its old avenue still works as a plain road, and Haulers can use it once your roads join it. Tap a building and Strip for salvage (S): your Workers take it apart for Cement, Alloy and Chips, which are carried to your base as crates. Its lot then becomes a new street. Robots beside a building take a quarter less damage. Some buildings still have an old Accord sentry that shoots robots and Murmur. Destroy it with warbots before you strip the building.',
    quadTip: 'Passenger Town: a colony on each edge of the empty town, with the town square and its civic tower in the middle. An old avenue runs into the town in front of you and all the way across, crossing your neighbors\' avenues. The avenues are plain roads that Haulers can use once your roads join them. The streets between are a maze: tap a building and Strip for salvage (S) to open a way through. Old Accord sentries shoot robots and Murmur. Destroy a sentry with warbots before you strip its building.' },
  // The Walking Factory: an old Accord mobile factory, dormant in the middle of the map, that walks a loop round it once
  // it's claimed (walkerSetup in world.js, the rules in sim.js, the look in js/walker.js). Two colonies face each other
  // across it; three ring a round planet; four take a corner each of a square one (turned 90°).
  { name: 'The Walking Factory', kind: 'special', group: 'surface', removed: true, now: 'Passenger Town', line: 'Hold the walking factory and it builds Warbots for you.', pic: 'the-walking-factory', blurb: 'An old Accord mobile factory stands in the middle of the map, shut down. Put warbots aboard to claim it. It then walks a slow loop around the middle and builds warbots for whoever holds it.', w: 1, h: 1, walker: true, flat: true, players: 4,
    tip: 'The Walking Factory: the old Accord machine in the middle of the map builds a Warbot every 50 seconds for whoever holds it. From 4 minutes in, send armed robots aboard: select them and tap its deck, or tap it and Send warbots aboard. With no enemies aboard, they claim it in about 15 seconds. It then walks toward you and starts its loop around the middle. Robots on board move with it, and the Warbots it builds join them. Enemy robots aboard stop it, then take it, so keep guards on its deck. Nothing can be built on its yard.',
    quadTip: 'The Walking Factory: a colony in each corner, and an old Accord factory in the middle, shut down. From 4 minutes in, send armed robots aboard to claim it (select them and tap its deck). It walks a loop around the middle, past every colony, and builds a Warbot for its holder every 50 seconds. Enemy robots aboard stop it, then take it. Nothing can be built on its yard.' },
  // The Dam (the owner's idea, approved Nov 2026): a raised shelf runs from the middle toward each colony, holding a
  // reservoir behind a dam over that colony's valley (damShape in world.js, the rules in sim.js, the look in js/dam.js).
  // Two colonies face each other across the high ground; three or four sit round it, each with its own lake and dam.
  { name: 'The Dam', kind: 'special', group: 'surface', line: 'Break a rival\'s dam and the lake floods their valley.', pic: 'the-dam', blurb: 'A high shelf in the middle holds a reservoir above each colony\'s valley, behind an old dam. Demolish a rival\'s dam to flood their valley, and defend your own.', w: 1, h: 1.25, dam: true, flat: true, players: 4,
    tip: 'The Dam: the high shelf in front of you holds a reservoir behind an old dam, and your valley is below it. Tap a dam to see its strength. Demolish it (D): your armed robots within reach shoot it. Reinforce the dam (U): your free Workers repair it. When a dam breaks, the lake floods the valley below. Robots are swept away and damaged. Buildings in the flood take damage, and those in the river\'s path are destroyed. Roads there are washed out, and a shallow river remains. Defend your dam from the shelf and from the gorge below it. Two ramps beside each dam lead up to the shelf.',
    quadTip: 'The Dam: a colony on each side of the high ground, each in a valley below its own reservoir and dam. Your dam is on the shelf in front of you. Your rivals\' dams are across the high ground, above their valleys. Tap a dam. Demolish it (D): your armed robots within reach shoot it. Reinforce the dam (U): your free Workers repair it. When a dam breaks, its lake floods the valley below it.' },
  // The Ring (the owner's idea, Nov 2026): out in space among the Ring's big asteroids (ringMap in world.js, the backdrop in
  // js/ring.js). Two colonies only. Argos's look and rules whatever the Biome setting (the biome is forced to Lunar), no
  // Murmur, no weather, no dust storm.
  { name: 'The Ring', kind: 'special', group: 'space', line: 'Asteroids. Cross by Viaduct, Ropeway or spacecraft.', pic: 'the-ring', noMurmur: true, blurb: 'Asteroids in space. Each colony has a home asteroid, with a rich one in the middle and small ones between. Cross the empty space by Viaduct, by Ropeway or in spacecraft.', w: 1.15, h: 1.45, asteroids: true, flat: true,
    tip: 'The Ring: your colony is on a home asteroid in space. There is a rich asteroid in the middle, and a chain of small ones between you and your rival. Robots can\'t cross the empty space, and roads can\'t be built over it. Cross a gap with a Viaduct or a Ropeway (Paths), or build a Launch Pad: Dropships land robots and Shuttles land Drop Outposts. No aircraft on this map, only spacecraft. Every asteroid has oil for Fuel. There is no weather and no Murmur.' },
  // Hollowgate (the owner's idea, Nov 2026): a surface half and a cave half, joined by two or three entrances (cavesMap in
  // world.js, CAVES in defs.js). Two or four colonies, half of them starting inside the caves and half outside. Inside: the Hollow's
  // look, plenty of Ore and Crystal, nothing grows, nothing flies or falls in; outside: the Biome's surface with the growing goods.
  { name: 'Hollowgate', kind: 'special', group: 'underground', line: 'Half the colonies start in caves, half on the surface.', pic: 'hollowgate', blurb: 'Half caves, half surface, joined by two or three cave entrances. Half the colonies start inside, with Ore and Crystal but no crops, and safe from Missiles and aircraft. The other half start on the surface, with crops but little Ore. Expand through the entrances to get what your side lacks.', w: 1.2, h: 1.5, caves: true, flat: true, players: 4, evenOnly: true,
    tip: 'Hollowgate: a surface half and a cave half, joined by two or three entrances in a solid wall. The caves have the Ore and Crystal. The surface has the Fiber and crops. No crops grow in the caves, and no Missile, bomb or aircraft can reach into them. Each colony starts with a stock of what its side lacks, but it runs out. Expand through the entrances early.',
    tipIn: 'Hollowgate, starting in the caves: you have plenty of Ore and Crystal and are safe from Missiles and aircraft, but you can\'t grow crops here. Your stock of Fiber lasts a while. Fuel comes from the oil seeps (Oil Pump, then a Refinery). Build Outposts out through the cave entrances to the stalk groves and crop soil on the surface before your Fiber runs out.',
    tipOut: 'Hollowgate, starting on the surface: you have crop soil and stalk groves, but little Ore or Crystal. Your stock of Ore and Crystal lasts a while, and the caves have plenty more. Build Outposts in through the cave entrances early. Prepare for air attacks: your rival in the caves can\'t be bombed or hit by Missiles, but you can.' },
  // Orbital platforms (the owner's idea, Nov 2026): a few Accord station decks high over the planet, joined by drawbridges that a
  // control box at each end raises and lowers (orbitalMap in world.js, ORBITAL in defs.js, the rules in sim.js, the look in js/orbital.js).
  // Two colonies. Argos's rules whatever the Biome setting (no Murmur, no weather, no dust storm).
  { name: 'Orbital platforms', kind: 'special', group: 'space', line: 'Hold a bridge\'s control box to raise or lower the bridge.', pic: 'orbital-platforms', noMurmur: true, blurb: 'Accord station decks high above the planet, joined by drawbridges. A control box at each end raises or lowers its bridge. Hold the boxes to control who can cross.', w: 1.2, h: 1.2, orbital: true, flat: true,
    tip: 'Orbital platforms: your colony is on a station deck high above the planet. Bridges join it to the other decks, and every bridge starts down. Each bridge has a control box at both ends: a small console, lit in the color of whoever holds it. Hold a box with armed robots, or by owning the land around it, then tap it to Raise or Lower its bridge. A bridge only goes up when nothing is on it, after a short warning. Nothing can walk across a raised bridge, but spacecraft and Missiles still fly over it. There is no weather and no Murmur.' },
  // The Graveyard (space expansion, phase 2: the owner's design, Nov 2026): a wreck field of dead Accord ships adrift in space
  // (graveMap in world.js, GRAVE in defs.js, the rules in sim.js, the look in js/grave.js; the backdrop is The Ring's). Two
  // colonies, each on a home hulk; salvage towed in by Shuttle is the economy, and the Arbiter in the middle is the prize.
  { name: 'The Graveyard', kind: 'special', group: 'space', line: 'Shuttles tow in salvage for Alloy and Chips.', pic: 'the-graveyard', noMurmur: true, blurb: 'Wrecked Accord ships drifting in space. Each colony has a home hulk, and there are more hulks to land on. The Arbiter, an old relay ship, is in the middle. Shuttles tow in salvage for Alloy and Chips.', w: 1.45, h: 1.45, graveyard: true, flat: true,
    tip: 'The Graveyard: your colony is on the hulk of a wrecked Accord ship. There is little Ore or Crystal beyond your starter fields. Build a Launch Pad and a Shuttle, then tow in drifting salvage (tap a piece of salvage, Tow it home). The pad breaks it down for Alloy and Chips. The Arbiter, the relay ship in the middle, sends salvage to whoever holds it: hold it by covering its relay with your land. To reach other hulks, land a Drop Outpost by Shuttle or build Viaducts. Debris lanes damage craft that fly through them.' },
  // The Void Fleet (space expansion, phase 3: the owner's design, Nov 2026): open void between two home stations, a few small
  // rocks and derelicts (voidMap in world.js, VFLEET in defs.js; the capital ships: CAPITAL, the rules in sim.js, the look in
  // js/fleet.js). Two colonies, each with a Flagship (a Carrier's tender): lose it and you lose the game.
  { name: 'The Void Fleet', kind: 'special', group: 'space', line: 'Destroy the rival Flagship to win. Protect your own.', pic: 'the-void-fleet', noMurmur: true, blurb: 'Open space between two home stations, with only a few small asteroids and derelicts between. Each colony has a Flagship, a mobile base that builds Gunships and Line Ships. If yours is destroyed, the game is over.', w: 1.15, h: 1.6, vfleet: true, flat: true,
    tip: 'The Void Fleet: your colony is on a home station, and your Flagship starts beside it. There is very little ground: a small asteroid or two, the middle asteroid and a few derelicts. Build a Launch Pad, then Gunships and Line Ships (at the pad or on the Flagship\'s panel). Shields take damage first and recharge after a few seconds without a hit. Disruptor Towers drain them fast. To win, destroy the enemy Flagship or capture their Command Base. If your own Flagship is destroyed, the game is over.' },
  // Long Haul: Seas (the owner's design, Nov 28 2026): a Long haul planet with a deep sea across its middle. Each colony
  // lands on thin home land at one end, with two rivers that let ships sail inland toward it; two rich islands lie side
  // by side in the middle of the sea, both contested, with the Trade Post (seasMap's layout in generateMap). The deep sea
  // takes no bridge, track or pylon (deepSea): it is crossed by ship and by air. Two colonies; Large or bigger (minSize).
  { name: 'Long Haul: Seas', kind: 'classic', group: 'water', line: 'A deep sea that no bridge can cross.', blurb: 'Long haul with a deep sea across the middle. Each colony has a few fields on its own shore, and two rich islands lie side by side in the middle of the sea. The deep water can\'t be bridged: cross by Port and ship, Ferry, Cargo Plane or Airship.', w: 1.05, h: 1.75, islands: true, naval: true, seas: true, haulRich: 1.5, minSize: 2,
    tip: 'Long Haul: Seas: your colony is at one end of a long map and your rival is at the other. The deep sea between can\'t be bridged. Two rich islands lie side by side in the middle, with the Trade Post, and both of you will want them. Rivers run inland from the sea toward your base, so a Port on a river bank is close to home. Build a Port, order a Ferry at its shipyard, then Found a Port on an island shore (the Port\'s panel). A ferry line then carries your robots across, and Container Ships bring goods back. Cargo Planes and Airships can fly over. Your home fields will run out, so cross early.' },
  // The Spine (the owner's idea, IDEAS.md "More map shapes"): a range of solid rock across the middle with three ways
  // through (spineShape in world.js). Two colonies. The half turn pairs the flank crossings, so each colony has the high
  // pass on its left and the bore on its right, and the one climbs to the crest where the other comes out.
  { name: 'The Spine', kind: 'classic', group: 'high', line: 'A mountain range, three ways through.', blurb: 'A range of bare rock splits the map in two. There are three ways through: a wide pass in the middle, a narrow high pass and an old Accord tunnel. The richest ground is beside the range.', w: 1.2, h: 1.1, spine: true, minLevels: 4,
    tip: 'The Spine: a range robots can\'t climb splits the map. There are three ways through. The wide pass in the middle is low and open, with rich Ore and Crystal on its crest: hold it with an army. On your left, the high pass climbs two levels to a neck one tile wide, which one Wall can close. On your right, an old Accord tunnel runs up through the rock. The high pass and the tunnel meet: your high pass reaches the top where the rival\'s tunnel comes out, and your tunnel comes out at the top of theirs. The rich fields are in the foothills between the entrances.' },
  // The Redoubt (the owner's ask, Dec 18 2026: "king of the hill"): player 0's colony on a raised hill in the middle of the
  // planet, ringed by cliffs with a few ramps up, the other colonies round the edges (`fort` in generateMap, world.js). Usual Victory.
  // Laid out by the edge seats' symmetry (layoutSeats): with two or three colonies the half turn (the edge sites at the two
  // ends; with two, the far one is free), with four the three-way turn. Medium or bigger (minSize). Free-for-all only
  // (noTeams: no Teams: 2 vs 2).
  { name: 'The Redoubt', kind: 'special', group: 'surface', line: 'One colony holds the hill. Up to three land around it.', pic: 'the-redoubt', added: '2026-12-18', blurb: 'You start on a raised hill in the middle of the map, surrounded by cliffs with a few ramps up. Up to three rival colonies start around the edges. Your starter fields are on the hill, and the richer ones are below it.', w: 1.45, h: 1.45, fort: true, minLevels: 3, ffa: true, players: 4, minSize: 1, noTeams: true,
    tip: 'The Redoubt: your Command Base is on the hill in the middle of the map, surrounded by cliffs. The only ways up are the ramps, two lanes wide. Every rival starts at the edge of the map, with a ramp facing its side. Defend the tops of the ramps (Wall, Bunker, Mortar Pit) before the first attack. Your starter fields are on the hill. The richer Ore, Crystal and oil are below it, between the ramps: claim them with Outposts and defend the ways back up.',
    rivalTip: 'The Redoubt: the colony in the middle holds the hill, surrounded by cliffs with only a few ramps up, two lanes wide. You start at the edge of the map. The richer fields are below the hill, between its ramps, and every colony will want them. To win, take the hill colony\'s Command Base like any other: bring your army up a ramp, or cross the cliff with a Viaduct.' },
  // The Hard Crossing (the owner's pick, Dec 18 2026): wide rivers split the planet, a bank for each colony (two: one river
  // across the middle; three: three from the middle out between the colonies; four: a cross, as Standard's corners,
  // std4), crossed by a few fords (and bridges). The rivers freeze over in winter and thaw again (FROST; frostRivers in
  // generateMap, the river tiles are its `tidal` layer, updateSeason in sim.js): in winter armies walk across anywhere.
  { name: 'The Hard Crossing', kind: 'special', group: 'surface', line: 'In winter the rivers freeze and robots can walk across.', pic: 'the-hard-crossing', added: '2026-12-18', blurb: 'Wide rivers split the map, with a few fords and a separate bank for each colony. In winter the rivers freeze and armies can cross anywhere. After the thaw, only the fords and bridges are left.', w: 1.1, h: 1.1, frost: true, flat: true, ffa: true, players: 4, std4: true,
    tip: 'The Hard Crossing: wide rivers split the map, with a separate bank for each colony. In summer the only ways across are the fords, which robots can wade, and the bridges you build. From about 11 minutes in, the rivers freeze for three to four minutes at a time, with a minute\'s warning. Any robot can then walk across the ice, so defend your whole river bank. There is another minute\'s warning before the thaw. Get your army off the ice before then: any robot still on it is thrown ashore, badly damaged. Nothing can be built on the rivers.' },
  // High Relay (the owner's pick, Dec 18 2026: one tall peak holds the only Uplink, with narrow switchback roads up its
  // sides): two to four colonies round the edges, each with a usual start, and a peak in the middle of the planet, its
  // top PEAK.climbs levels above its foot, rock all round but for one switchback road facing each colony, a one-lane
  // ramp at each end of each ledge (`summit` in generateMap, world.js). The top holds the one Uplink (placeUplinks), with
  // any Victory: with Uplinks it is the whole game (hold it PEAK.hold s in all), with the others it feeds its holder
  // (PEAK.feed). Uplinks is the Victory picked with it (victoryDefault). Free-for-all only; with four, the quarter turn.
  { name: 'High Relay', kind: 'special', group: 'surface', line: 'The only Uplink is on a peak with one-lane roads up.', pic: 'high-relay', added: '2026-12-18', blurb: 'A tall peak in the middle of the map has the only Uplink. Narrow switchback roads climb its sides, one facing each colony, so armies go up in single file. Rich fields are on the slopes below.', w: 1.2, h: 1.2, summit: true, minLevels: 5, ffa: true, players: 4, minSize: 1, noTeams: true, victoryDefault: 'uplinks',
    tip: 'High Relay: the map\'s only Uplink is on the peak in the middle. A switchback road faces your side. It climbs by ramps one lane wide with ledges between them, so armies go up in single file. Build Outposts at the foot of your road and on up it (or land a Drop Outpost by Shuttle). Once your land covers the Uplink, it is yours. Then defend the top: Mortar Pits and turrets there can hit everything coming up the ledges. There is rich Ore and Crystal on the slopes between the roads.' },
  // Ithaca I (the Global War's map): the whole planet, made from Contingency's atlas (js/worldmap.js: the size, the shape and
  // everything on it). Two colonies, on different continents. Always its own size; every region keeps its own biome (biomeAt).
  { name: 'Ithaca I', kind: 'special', group: 'planet', line: 'The whole planet: three continents with sea between them.', pic: 'ithaca-i', added: '2026-12-22', blurb: 'The whole planet on one map: three continents, the Shoals, ice at both poles and twenty-five named territories. Each region keeps its own biome. You and your rival start on different continents. Early version.', w: 1, h: 1, world: true, naval: true, minSize: PLANETARY_SIZE, noRandom: true,
    tip: 'Ithaca I: you start on one continent and your rival starts on another, across the sea. Settle your own continent first. Its territories are named on the map. The deep water can\'t be bridged: build a Port on the shore, then a Ferry for robots and a Container Ship for goods. You and your rival will both want the continent between you.' },
  // The Gray Sound (war on the ocean floor: js/ocean.js, OCEAN): a shelf at each end, a trench in front of each and the
  // Middle Ground between them. Two colonies; Medium or bigger (minSize). Always its own biome and always dark.
  { name: 'The Gray Sound', kind: 'special', group: 'underwater', line: 'On the sea floor: factories need a glass dome or a sea cave.', pic: 'gray-sound', added: '2026-12-24', blurb: 'A map on the ocean floor, always dark. Two trenches divide it into a shelf for each colony and the rich Middle Ground between them, which has a sea cave and hot vents. Factories need glass domes. Submarines cross the trenches. Robots cross on natural stone bridges, which can\'t be broken.', w: 1.2, h: 1.3, ocean: true, flat: true, noMurmur: true, alwaysNight: true, minSize: 1, noRandom: true,
    tip: 'The Gray Sound: you start on one shelf of the sea bed and your rival on the other, with a trench in front of each. Two natural bridges cross each trench, one wide and one narrow, and they can\'t be broken. Factories only work under whole glass or in a sea cave. Start under the dome around your Command Base, then build Pressure Domes. The Middle Ground between the trenches has the most Ore and Crystal, a big sea cave and two hot vents. Build an Outpost across a bridge to claim it.' },
  // Under the Ice (js/ocean-ice.js, ICE): the same sea floor rules with no trenches, under a ceiling of ice that explosions
  // bring down. Two colonies; Medium or bigger. (`look`: what the menus say of its look in place of BIOMES.seafloor.desc.)
  { name: 'Under the Ice', kind: 'special', group: 'underwater', line: 'Explosions crack the ice overhead until it falls.', pic: 'under-the-ice', added: '2026-12-26', blurb: 'A map on the ocean floor, under a ceiling of ice. Explosions crack the ice until it falls on what is below. Daylight comes in through the hole. Walls of ice cross the sea bed: Torches cut through them, and submarines go over them. Factories need glass domes.', w: 1.2, h: 1.3, ocean: true, ice: true, flat: true, noMurmur: true, alwaysNight: true, minSize: 1, noRandom: true,
    look: 'The sea floor at the poles: dark, under blue ice, with daylight through the long crack across the middle and through every hole.',
    tip: 'Under the Ice: you start at one end of the sea bed and your rival at the other, with an ice wall in front of each. Each wall has a wide gap and a narrow one, and Torches or explosions open more. Factories only work under whole glass or in a sea cave. Explosions crack the ice overhead, and cracked ice falls. Keep fights away from your own buildings, and send Pikes to shoot the ice above theirs. There is no ice above the long crack in the middle.' },
  // The Giant Forest (js/forest.js, FOREST): Greenreach under giant trees that hide what is under them, and fall and burn.
  // Two colonies; Medium or bigger. Always its own biome.
  { name: 'The Giant Forest', kind: 'special', group: 'surface', line: 'Treetops hide robots. Cut trees to block or bridge the way.', pic: 'the-giant-forest', added: '2026-12-26', blurb: 'Giant trees cover most of the ground. Their treetops hide the robots and buildings under them, and glowing mushrooms light up where robots move. Torches cut trees down. A falling trunk crushes what it lands on, then blocks the way or bridges the ravine. Fire spreads from tree to tree.', w: 1.2, h: 1.3, forest: true, flat: true, noMurmur: true, minSize: 1, noRandom: true,
    look: 'Greenreach under giant redwoods, with a ravine across the middle.',
    tip: 'The Giant Forest: robots and buildings under the trees can\'t be seen or shot from more than 5 tiles away, and planes and Mortar Pits can\'t aim at them. Mushrooms light up where robots move, for both sides to see. Select a Torch to cut a tree: you choose which way it falls. The ravine has a crossing near each end, and a tree that falls over it is a bridge for robots.' },
  // The Geode (js/geode.js, GEODE): inside a hollow crystal, daylight passed on by big crystals. Two colonies; Medium
  // or Large (minSize, maxSize). Always its own look.
  { name: 'The Geode', kind: 'special', group: 'underground', line: 'Buildings in a light beam work faster.', pic: 'geode', added: '2026-12-26', blurb: 'Inside a hollow crystal with a closed roof. Daylight comes in through cracks, and big crystals pass it on. Buildings in a beam work faster. Where two beams meet, everything burns. Workers and Warbots turn the crystals.', w: 1.2, h: 1.3, geode: true, flat: true, noMurmur: true, minSize: 1, maxSize: 2, noRandom: true,
    look: 'The inside of a purple geode, lit by daylight through cracks in the roof.',
    tip: 'The Geode: a building in a beam of light works 1.5 times as fast, and robots in it recharge. Where two beams meet, everything burns. Send a Worker or a Warbot to a big crystal to turn it. Orange heaps blow up when shot. No aircraft on this map.' },
  // The Salt Mirror (js/salt.js, SALT): a salt flat under an inch of water. Two colonies; Medium or Large. Always its own look.
  { name: 'The Salt Mirror', kind: 'special', group: 'surface', line: 'Robots more than 8 tiles away are hidden but leave trails.', pic: 'the-salt-mirror', added: '2026-12-26', blurb: 'A salt flat under an inch of water. Robots more than 8 tiles away are hidden, but every robot leaves a trail on the salt. Too much weight on one spot breaks the crust: spread out, build roads, or use the firm ridge on each side.', w: 1.2, h: 1.3, salt: true, flat: true, noMurmur: true, minSize: 1, maxSize: 2, noRandom: true,
    look: 'A salt flat that mirrors the sky, with desert islands.',
    tip: 'The Salt Mirror: a rival\'s robot more than 8 tiles from all your robots and buildings is hidden, and yours are hidden from it the same way. Trails on the salt show where robots went. Too much weight over one spot breaks the crust: the robot there is stuck for 10 seconds. Use Spread Out, build roads, or take the ridge.' },
  // The Vale (js/world.js, valePlan): each colony behind its own ridge with two gates, three lanes across the low valley between.
  { name: 'The Vale', kind: 'classic', group: 'divided', line: 'A rich valley between two ridges.', added: '2026-12-28', blurb: 'Each colony is behind its own ridge with two gates, one wide and one narrow. The richest fields and the Trade Post are in the low valley between the ridges. From Medium up, two rocks divide it into three lanes. In 2 vs 2, allies share a ridge, one behind each gate.', w: 1, h: 1, vale: true, minLevels: 3, players: 4, evenOnly: true, pair4: true,
    tip: 'The Vale: a ridge protects your colony, with a wide gate and a narrow one. The richest Ore, Crystal and Oil are in the valley past it. Your wide gate faces your rival\'s narrow gate. Claim the fields with Outposts, and hold the gates with Walls and turrets (Paths, Walls).' },
  // Stormhold (js/stormhold.js, STILT): open sea with no land, decks on legs, giant waves and lightning. Two to four; one size for two, one for more. Always its own look.
  { name: 'Stormhold', kind: 'special', group: 'surface', line: 'No land: build decks on the sea.', pic: 'stormhold', added: '2026-12-29', blurb: 'Open ocean with no land. You build your ground in decks. Low decks are cheap, but giant waves wash over them. Raised decks stay dry. Destroyers can shoot the legs out from under a deck, and it falls into the sea with everything on it.', w: 1.8, h: 0.857, stilts: true, naval: true, flat: true, noMurmur: true, players: 4, minSize: 1, maxSize: 1, noRandom: true,
    look: 'Dark, stormy open ocean with steel platforms on legs.',
    tip: 'Stormhold: there is no land, so build decks (Build, Decks). Buoys mark deposits on the seabed: build a deck over them to mine them. Giant waves wash over low decks and push robots into the sea. Press Take Cover when one is coming. Destroyers can shoot a deck\'s legs away, and it falls with everything on it.' },
  // The Sunlit Reef (js/ocean-reef.js, REEF): the sea floor rules in bright, shallow water, with coral reefs that a tide opens
  // and closes to submarines. Two colonies; Medium or bigger.
  { name: 'The Sunlit Reef', kind: 'special', group: 'underwater', line: 'Submarines cross the reefs at high tide only.', pic: 'the-sunlit-reef', added: '2026-12-30', blurb: 'A map in bright, shallow water, always day. A coral reef with two gaps surrounds each base. At low tide the reefs block robots, submarines and torpedoes. At high tide submarines and torpedoes go over them. Torpedoes and Torches break coral, and it grows back. Factories need glass domes.', w: 1.8, h: 0.857, ocean: true, reef: true, flat: true, noMurmur: true, alwaysDay: true, minSize: 1, noRandom: true,
    look: 'Pale sand and bright coral under clear, sunlit water.',
    tip: 'The Sunlit Reef: a reef with two gaps surrounds your base. Robots always use the gaps. Submarines and torpedoes go over the reefs at high tide only. The first high tide comes at 7 minutes, and the tide clock on the left counts down to each change. A submarine over a reef when the water drops is stuck until the next high tide. Build Torpedo Turrets at the gaps, then around your base before high tide. The ring of coral in the middle has the most Ore and Crystal.' },
  // Emerald Caldera (js/caldera.js, CALD): a green volcanic island, two lava tubes under the mountain that flood in turn. Two to four.
  { name: 'Emerald Caldera', kind: 'special', group: 'surface', line: 'Lava tubes cross the island, until they flood.', pic: 'emerald-caldera', added: '2026-12-31', blurb: 'A green volcanic island in open sea. Two lava tubes run under the mountain from coast to coast, the fastest way across. Every few minutes lava pours out of one tube and into the sea. It destroys everything in its way and leaves rich deposits. Trails climb to steam vents on the misty rim.', w: 1, h: 1, caldera: true, quad4: true, naval: true, flat: true, players: 4, minSize: 1, maxSize: 4, noRandom: true,
    look: 'Deep green jungle, black sand beaches, waterfalls and a steaming volcano.',
    tip: 'Emerald Caldera: your base is on the coast. The two lava tubes are the fastest way to your rivals. About every 5 minutes lava pours out of one of them: you get 30 seconds of warning, and it destroys every robot and road in its way. When it cools it leaves Ore and Crystal at both ends, so put mines beside the black rock. A trail climbs to the crater\'s rim, where a Thermal Plant on a steam vent makes Fuel. The rim is misty: nobody sees farther than 4 tiles there.' },
  // Blackrock (js/blackrock.js, BROCK): no surface, sealed home caverns and hidden caves in solid rock. Two to four; one size for two, one for more. Always its own look.
  { name: 'Blackrock', kind: 'special', group: 'underground', line: 'No surface: survey the rock and dig to the caves you find.', added: '2027-01-01', blurb: 'A war under the ground, with no surface. Each colony starts sealed in its own cavern with a Tunneler. Survey the rock to find hidden caves, dig to them, and stop your rivals from digging to you. The Underway lies below the middle.', w: 1, h: 1, rock: true, alwaysNight: true, quad4: true, flat: true, players: 4, minSize: 1, maxSize: 1, noRandom: true, pic: 'blackrock',
    look: 'Coal-black rock with white quartz veins and a pale gray floor.',
    tip: 'Blackrock: your cavern is sealed. Select the Tunneler and press Survey to find caves in the rock, then Bore to dig to one. Ore, Crystal, Stone and oil are in the caves. Rivals dig too, and you can hear them when they are close. A Grader can cave in a tunnel that breaks through to you. No aircraft or Missiles on this map.' },
];
/** Is map type k one the game offers (not a removed one: see `removed` above; nor one still being built: `hidden: true`, which newGame plays only when a test asks for it by its index)? */
function shapeLive(k) { const P = SHAPE_PRESETS[k]; return !!P && !P.removed && !P.hidden; }
/** Map type k as a new game plays it: a removed one becomes the map named in its `now`; anything unknown, Standard. */
function liveShape(k) {
  const P = SHAPE_PRESETS[k];
  if (!P) return 0;
  if (!P.removed) return k;
  const n = SHAPE_PRESETS.findIndex((q) => q.name === P.now && !q.removed);
  return n < 0 ? 0 : n;
}
/** Does map type `shape` (or, with none given, the current game's) lie in open space (The Ring: asteroids with void between)? */
function ringShape(shape) { const P = SHAPE_PRESETS[shape === undefined ? (typeof S !== 'undefined' && S && S.settings && S.settings.shape) || 0 : shape || 0]; return !!(P && (P.asteroids || P.orbital || P.graveyard || P.vfleet)); } // (Orbital platforms, The Graveyard and The Void Fleet lie in open space too: the void between the decks and hulks)
/** Is this game (or map type `shape`) The Graveyard (graveMap: hulks, salvage and the Arbiter)? */
function graveShape(shape) { const P = SHAPE_PRESETS[shape === undefined ? (typeof S !== 'undefined' && S && S.settings && S.settings.shape) || 0 : shape || 0]; return !!(P && P.graveyard); }
/** Is this game (or map type `shape`) The Void Fleet (voidMap: home stations, Flagships, capital ships)? */
function voidShape(shape) { const P = SHAPE_PRESETS[shape === undefined ? (typeof S !== 'undefined' && S && S.settings && S.settings.shape) || 0 : shape || 0]; return !!(P && P.vfleet); }
/** Is this game (or map type `shape`) out in space, The Ring or Orbital platforms? There spacecraft fly and nothing flies on wings (see SPACE). */
function spaceMap(shape) { return ringShape(shape); }
/** Is tile t space on The Ring: empty void that nothing can cross or build on (T_CHASM there, never a Sky bridge)? (Or a trench of The Gray Sound.) */
function voidTile(t) { return S.terrain[t] === T_CHASM && (ringShape() || !!S.ocean); }
/**
 * The Walking Factory (SHAPE_PRESETS walker: walkerSetup in world.js, the rules in sim.js, the look in js/walker.js).
 *   ring      its loop's radius about the middle of the map: a share of the way from the middle to a base (`min` tiles
 *             at least, and at least `gap` short of a base's landing zone)
 *   yard      the yard: open, bare ground `yard` tiles either side of its loop (and all the way in to the cradle in the
 *             middle, where it lies dormant); nothing can be built on it. A lane `lane` tiles wide (each side of its
 *             line) is opened from each base to it.
 *   speed     tiles a second it walks (its loop, and the spur out from the cradle)
 *   deck      robots within this many tiles of its middle are aboard
 *   wake      seconds into a game before it can be claimed at all (its systems warming up: in a mission, at once)
 *   capture   seconds one armed robot alone aboard takes to claim it from no one (or to take a holder's claim down to
 *             nothing); each more aboard makes it `more` faster, at most `most` times as fast. Two sides aboard: contested,
 *             nothing changes and it builds nothing. Left alone, a claim no one finished fades at the same pace.
 *   every     while held and not contested, a Warbot rolls off its line every `every` s (to its holder, its own flag)
 *   kids      at most this many of the Warbots it built alive for one holder (it waits); never past the robot limit
 *   charge    its holder's robots aboard recharge this much battery a second, and get a round of Ammo every `ammo` s
 *   ai        a rival: guards on board while it holds it (from `guards`, by difficulty, and two more for every enemy
 *             robot aboard); a band of at least `band` to board it otherwise, every `every` s at most (`hot` s with
 *             enemies aboard)
 */
const WALKER = {
  ring: 0.45, min: 5, gap: 9, yard: 3, lane: 1.5, speed: 0.32, deck: 2.8,
  wake: 240, capture: 15, more: 0.25, most: 2, every: 50, kids: 5, charge: 4, ammo: 3,
  ai: { guards: [2, 4], band: 4, every: 25, hot: 8 },
};
/** The Walking Factory's log line (LORE.md's register: a machine's status, the Accord's words). */
const WALKER_LINE = 'An old Accord factory that walks. It builds Warbots for the colony that holds it.';
/**
 * Passenger Town (SHAPE_PRESETS city: townSetup in world.js, the rules in sim.js, the look in js/city.js).
 *   band, clear   half the town's height (share of the map's), and the rows kept clear in front of each base
 *   blockX, blockY  a block's width and height (tiles); streets are 2 wide
 *   lots, plaza   the share of blocks left as parking lots (with car hulks) and plazas
 *   close         the share of street segments closed by an arcade built over them (while every street stays reachable)
 *   perTile       salvage in a building, per tile of it, times its kind's `mult` (TOWN_KINDS)
 *   unit          a Worker's seconds to strip one unit of salvage; crew: Workers of one colony on one building, at most
 *   pile          units a Worker strips before it sets them down as a pile of crates (beside the building)
 *   cover         damage a robot beside a standing building takes (as the Stone Forest's)
 *   cacheShare, caches  the share of buildings with a cache inside, and what one holds (found when it's stripped)
 *   sentry        old Accord sentries on duty: `per` buildings on each side (the civic hall's among them), its armour,
 *                 its reach from the building's edge, its shot's damage every `every` s, and the damage each armed
 *                 robot of yours within `back` tiles of it does back a second
 *   ai            a rival's strip orders: one every `every` s, at most `max` buildings at once, within `reach` of its land
 *   ring          three or four colonies: half the town's side (four: square), a share of the map's side, or (three:
 *                 round) its radius in front of each colony, a share of the way from the middle to a base, reaching
 *                 `lobe` of that further out between the colonies
 *   avenue        the avenues (one down the middle with two colonies, one in front of each with three or four) are old
 *                 Accord roads of this surface (PAVE: 1, plain road speed), owned by no one till a colony's land takes them
 *   murmur        what a Murmur creature clawing at a sentry's building (within 1 tile) does to its armour a second, per
 *                 point of its bite; the sentries shoot the Murmur too
 */
const TOWN = {
  band: 0.2, clear: 6, blockX: [4, 6], blockY: [3, 5], lots: 0.1, plaza: 0.05, close: 0.4,
  perTile: { cement: 0.6, alloy: 0.25, chip: 0.06 }, unit: 4, crew: 3, pile: 4, cover: 0.75,
  cacheShare: 0.15, caches: [{ chip: 5 }, { crystal: 6, chip: 2 }, { alloy: 8 }],
  sentry: { per: 2, hp: 40, range: 3.2, dmg: 2.5, every: 1, back: 3.4, hit: 1.2 },
  ai: { every: 20, max: 2, reach: 6 },
  ring: { four: 0.27, three: 0.7, lobe: 0.45 }, avenue: 1, murmur: 0.5,
};
/**
 * The kinds of building in Passenger Town: name, line (flavour), height range (tiles, as drawn: the rendered art's, its
 * sentry's roof over the ground; js/city.js draws the look nearest it, and it only places what's drawn, a sentry's
 * shots), salvage multiplier.
 */
const TOWN_KINDS = {
  house: { name: 'Walk-up apartments', h: [0.8, 1.35], mult: 0.9, cache: true, line: 'A three-floor building with six apartments, built for the first colonists. It was never lived in.' },
  shop: { name: 'Storefront', h: [0.65, 1.2], mult: 0.8, cache: true, line: 'A store that was stocked but never opened.' },
  flats: { name: 'Apartment block', h: [1.8, 2.15], mult: 1.2, cache: true, line: 'Two hundred empty homes, built for the first colonists.' },
  tower: { name: 'Residential tower', h: [2.8, 3.6], mult: 1.5, cache: true, line: 'An empty high-rise, built for the first colonists.' },
  school: { name: 'The school', h: [0.75, 0.8], mult: 1.1, chips: 2, cache: true, line: 'An empty school, furnished for its first class.' },
  hall: { name: 'The civic hall', h: [1, 1.1], mult: 1.4, chips: 3, cache: true, line: 'The meeting hall of the town council. It was never used.' },
  spire: { name: 'The civic tower', h: [4.3, 4.4], mult: 1.8, chips: 2, line: 'The tallest building in the town, with a beacon that lights up every night.' },
  arcade: { name: 'Covered arcade', h: [0.55, 0.6], mult: 0.7, line: 'A shopping street with a glass roof.' },
  car: { name: 'Parked car', h: [0.12, 0.16], mult: 1, fixed: { cement: 0, alloy: 2, chip: 0 }, line: 'A small town car that was never driven.' },
};
/** The sentry's voice: its log line, with {day} the days on duty (LORE.md: the Warden's register). */
const TOWN_SENTRY_LINE = 'Accord Civil Security. Position held. Day {day}.';
/**
 * The Dam (SHAPE_PRESETS dam: damShape in world.js lays it out, the rules in sim.js, the look in js/dam.js). A raised
 * shelf runs from the middle of the map toward each colony; on it a reservoir, held back by a dam across a notch in the
 * shelf's front edge, over that colony's valley. Two ramps beside each dam lead up. Any colony can order any dam wrecked
 * (S.dam.d[k].by, bit p) and its armed robots within reach chip at it; any colony can order one shored up (`mend`) and
 * its free Workers mend it while nothing has hit it for a while. At 0 it breaks: its middle goes, the flood runs down
 * the valley below, and the lake drains to a muddy bed with a stream through it.
 *   hp            the dam's strength
 *   reach, hit    an armed army robot within `reach` tiles of the dam's face takes `hit` a second off it
 *   mend, crew, calm   a Worker mends `mend` a second; at most `crew` of a colony's on one dam; none while it was hit in
 *                 the last `calm` seconds, nor with enemy robots about
 *   rim, room, shelf   the dam's distance from the middle, a share of the way to the Command Base, but at least `room`
 *                 tiles short of it; the shelf's half-width, a share of that way (6 to 11 tiles)
 *   gap           half the dam's width (tiles); the breach is the middle `breach` either side of its middle
 *   spread, keep  the flood fans out `spread` tiles across for each tile down the valley, and stops `keep` tiles short of
 *                 the Command Base; the river it leaves runs `chan` of the way down, ending in a pool
 *   speed         the flood's front, tiles a second; `stay`: how long the flood plain stays under before it goes down,
 *                 over `recede` seconds (the river and the pool stay); the lake drains between drain[0] and drain[1]
 *   botHit, hurt, wreck   a robot the flood reaches takes `botHit`; a building it reaches loses `hurt` of its full armour
 *                 (`wreck`: everything in the river's path, but a Command Base, which keeps 1)
 *   silt          the share of the flood plain left fertile when the water goes down; `bed`, the share of the lakebed
 *                 left with Ore or Crystal (rich)
 *   ai            a rival: thinks about its dams every `every` s; breaches a foe's from `from` s with at least `army`
 *                 armed robots spare and `worth` of the foe's buildings in the flood (with a ready Silo in range, a
 *                 Missile at it too, one every `missile` s at most); defends its own when foes come within `watch` tiles
 *   missile, blast   a Missile landing on a foe's dam or within blast.on tiles of its face takes `missile` off it (two
 *                 fifths), blast.edge of that out to the Missile's splash; a nuclear blast within its radius bursts it
 *                 outright; a bomb within its splash takes `bomb` (the owner's call, Nov 23 2026: Missiles hurt dams;
 *                 bombs a little; Mortar shells don't). A
 *                 colony's own blasts and its allies' never hurt the dam over its valley
 */
const DAM = {
  hp: 400, reach: 3, hit: 1,
  mend: 2.5, crew: 3, calm: 6,
  rim: 0.55, room: 9, shelf: 0.3, gap: 2.5, breach: 1,
  spread: 0.8, keep: 4.5, chan: 0.6,
  speed: 3.5, stay: 60, recede: 20, drain: [3, 30],
  botHit: 4, hurt: 0.5, silt: 0.55, bed: 0.12,
  ai: { every: 6, from: 420, army: 8, worth: 3, watch: 7, missile: 90 },
  missile: 160, blast: { on: 1, edge: 0.5 }, bomb: 12,
};
/** The dam's plate (LORE.md: the Pathfinder built for the colonists who never came). */
const DAM_LINE = 'An old reservoir the Pathfinder built for the first colony. It is full.';
// Map events: what happens on the map types that change as you play (seconds unless noted).
// Tidal flats: the first low tide lasts `firstLow`, then high and low take turns, with a warning first;
// `closing`: bots keep off the flats this long before they flood.
const TIDE = { firstLow: 300, low: 210, high: 140, warn: 30, closing: 20 };
// The Hard Crossing (SHAPE_PRESETS frost; updateSeason in sim.js): the rivers first freeze `first` s in (a time in that span,
// from the seed), stay frozen `winter` s and open `summer` s, each change of season a time in its span (from the seed and
// the change's number), with a warning `warn` s before; `closing` s before the thaw routes keep off the ice and any robot
// on its way across finds another. A ground robot still on the river at the thaw is thrown onto the nearest bank and
// loses `hurt` of its full health (never its last point).
const FROST = { first: [630, 690], winter: [195, 225], summer: [400, 440], warn: 60, closing: 20, hurt: 0.33 };
// Volcano: the first eruption and the gap between them, the warning, how long it lasts, how many lava
// bombs it throws, the damage each does (armor to buildings, never below 1; hit points to bots), how far
// out they land (× the cone's radius) and how long they fly.
const ERUPTION = { first: 420, gap: [300, 420], warn: 20, dur: 14, bombs: 34, damage: 3, botDamage: 3, reach: 1.15, flight: [1.4, 2.4] };
// Fault line (a removed map: its saves still load and play on): when the earthquake comes (give or take `jitter`), and the warnings before it.
const QUAKE = { at: 900, jitter: 90, warn: [120, 30] };
/**
 * The Hollow (SHAPE_PRESETS hollow; laid out by hollowMap in world.js).
 *   breach    the radius (tiles) of a breach shaft over a Command Base (`home`) and of the contested ones (`open`):
 *             `contested` of them, two in each flank cavern
 *   ringfall  Ringfall falls only through the breaches: METEOR_HITS strikes on each colony's share as usual, the
 *             share `contested` of them through the contested breaches, each leaving up to `tiles` deposits `rich`
 *             times as rich as a Ringfall deposit elsewhere
 *   crystal   Floating Crystal: a mass's Crystal holds this many times a cluster's usual amount
 *   nests     Murmur nest sites on each colony's side, Small to Planetary, besides the Deep's mound at the centre
 *   deep      the Deep's mound (BDEFS mound): the level it starts at, guards on top of a nest's, and the hoard that
 *             spills out when it's wrecked; wrecking it knocks every other nest back to level 1 (see clearNest)
 *   relics    each crate in a side chamber's rows of robot parts: Alloy or Chips, between the two numbers
 */
const HOLLOW = {
  breach: { home: 3.2, open: 2.6 }, contested: 4,
  ringfall: { contested: 0.67, tiles: 4, rich: 1.5 },
  crystal: 2.5,
  nests: [4, 5, 6, 7, 9, 10],
  deep: { level: 3, guards: 3, loot: { crystal: 30, alloy: 20, chip: 10 } },
  relics: { alloy: [3, 5], chip: [1, 2] },
};
/*
 * The Deep spouts more Murmur the nearer it is to death (deepSurgeTier and updateNest in js/sim.js; the owner's call,
 * Nov 23 2026). Under `health` of its armor (75%, 50%, 25%) the mound is at that step:
 *   every, size, cap  its own bursts: `size` defenders out of the mound every `every` seconds, at most `cap` of them up
 *                     at once (the Scuttlers and Brutes out after whoever shot at it, MURMUR.alarm, count toward the
 *                     cap too, so an alarm and the bursts never stack past it)
 *   exits             its tunnels: that many more exits open and stay open at once (one opened every `gap` seconds,
 *                     not 25), and each pack up through them is `pack` times as big; all within the Murmur's usual
 *                     number up at once (murmurRoom)
 * DEEP_LAST: under `health` its last stand, once: `scuttlers` and `brutes` pour out of the mound and `perExit` up
 * through each of its open exits, all after the colonies' nearest, and every colony is told.
 */
const DEEP_SURGES = [
  { health: 0.75, every: 32, size: 2, cap: 5, exits: 1, gap: 20, pack: 1.25 },
  { health: 0.5, every: 24, size: 3, cap: 8, exits: 2, gap: 15, pack: 1.5 },
  { health: 0.25, every: 16, size: 4, cap: 12, exits: 3, gap: 10, pack: 1.75 },
];
const DEEP_LAST = { health: 0.12, scuttlers: 10, brutes: 3, perExit: 2, reach: 30, last: 90 };
/**
 * Bloom veins (R_VEIN, the Hollow): cut down to nothing, a vein grows back in `regrow` seconds (the Bloom spreads back
 * along its ridge). Cutting veins draws the Murmur: a Harvester that cut one in the last `lure` seconds looks `pull`
 * times nearer to a nest choosing what its next pack goes for, from up to `reach` tiles further out than usual.
 * Only where the Murmur are in the game (wildOn).
 */
const VEIN = { regrow: 150, lure: 120, pull: 2, reach: 8 };
/**
 * Ceiling tremors, the Hollow's weather (a map event, like the Volcano's eruptions): the first comes `first` seconds
 * in, then one every `gap` seconds. Dust sifts down for `dust` seconds (looks and sound only). Every `rockEvery`th
 * tremor also brings rock down on a spot away from the breaches (with its twin on the other colony's side): dust
 * trickles there for `warn` seconds first, then everything within `r` tiles is hit (`damage` armor off a building,
 * never below 1; `botDamage` to a robot out in the open) and a boulder or two of Stone lies where it fell.
 */
const TREMOR = { first: 210, gap: [100, 150], dust: 10, rockEvery: 2, warn: 8, r: 1.6, damage: 4, botDamage: 3 };
// River delta: fords are slow to wade (speed ×) and dearer to plan a route through (cost ×).
const FORD_SLOW = 0.45, FORD_COST = 2.5;
// Warbots you order somewhere (move, station, call back) march there without stopping to fight, for at most this long (s).
const MARCH_MAX = 90;
// Shift+right-click queues orders for warbots (a waypoint queue: ORDERS.command, queueTick): at most this many steps
// a robot, the one under way counted; a move step is done within `near` tiles of its spot.
const ORDER_QUEUE = { max: 16, near: 2.5 };
const HUNT_CHAIN = 7; // (tiles round a hunted robot's death in which a person's hunters take the next enemy robot: huntNext)
/*
 * Army Groups (sim.js, Army Groups): up to `max` standing armies a player, each with a badge (its number and colour).
 * New army units for a group wait at the Reserve until `batch` of them (or as many as the group lacks) are ready, or
 * the first has waited `batchWait` seconds, then set off together. A Patrol or Attack moves on from a point once the
 * group has stood there `dwell` seconds with nothing to fight. Defend area's circle: `radii` (tiles), `rad` at first.
 * One wiped out says how many fell, `fell` s apart at most (agFallen). A group's target size runs 1 to `maxSize`; Patrol takes 2 to 3 points, Attack 1 to 5 waypoints.
 */
const AGROUP = { max: 6, batch: 3, batchWait: 30, dwell: 3, fell: 60, radii: [4, 6, 8, 10], rad: 6, maxSize: 40, nameMax: 16,
  colors: ['#ffcf4a', '#f2f6ff', '#ff7ad9', '#9dff6a', '#ff9a4a', '#c8a8ff'],
  // Stage 2. Raid (agRaid): the area's circle at first `raid.rad` tiles; at a target the group stays `strike` s at most
  // (a road: `road` s, `lane` s on a trade lane), and pulls out once it has lost `loss` of those it set off with, its
  // health is down to `hp` on average, half of it is out of Ammo, or the armed enemy robots within `foeNear` tiles of
  // the target outnumber its own. Home again it rests till its health is `rest` on average (`restMin` s at least,
  // `restMax` at most), then raids again (Repeat) or holds (Once). Targets are looked for every `look` s while none.
  raid: { rad: 8, strike: 120, road: 20, lane: 60, loss: 0.4, hp: 0.35, foeNear: 7, rest: 0.7, restMin: 10, restMax: 60, look: 10, outMax: 90 },
  // Behaviours (agBeh): Retreat when weak at one of `rets` (% health; 0 off), Reload rotation (at most a third away at
  // once), Stance (`stances`): Aggressive chases `aggLeash` tiles past the order's area; Hold fire shoots back only for
  // `hitHold` s after one of the group is hit. New groups start on `beh`.
  rets: [0, 25, 50], stances: ['agg', 'def', 'hold'], aggLeash: 7, hitHold: 5, beh: { ret: 25, rel: 1, st: 'def' } };
/**
 * Commanders (sim.js "Commanders": a brain for an Army Group). `style`: Careful, Balanced and Bold, each: odds (its
 * strength against the enemy robots there before it goes in), guns (the same against the Warbots the guns on the way in
 * are likely to cost), out (it falls back when its strength is down to this much of theirs), fall (Hold: the same, for
 * giving up the line; 0 never), mend (it mends robots under this much health while it gathers).
 * Strength is counted in Warbots. guns: what each gun counts for, and `slot` for each robot firing from one.
 * The way in (cmdWayIn): `sides` ways round the target and round the `guns1` nearest guns by it, from `stage` tiles out
 * (the nearest clear of guns; at least `wide` + 2 from an army), each weighed by the Warbots it should cost: `loss` a second for each
 * Warbot of gun, `perTile` for a tile of walking, `detour` for one of a last stretch longer than it looks, `badWay` for a
 * way that failed in the last `forget` s, `first` for stopping at a gun before the target. The best `tries` are path-found (`pathMax` tiles looked at), `wide`
 * tiles clear of the enemy army. It marches `leap` tiles at a time, and going in nobody runs more than
 * `pace` tiles ahead of the slowest.
 * Places: rows of `row`, `gap` tiles apart. Enemies count within `near` tiles of the target; a muster is `clear` tiles from
 * it at least; a spot is taken with half of them within `at` tiles of it. It waits `straggle` s for nearly all of its robots, `recruit` s for new ones on their way, looks for a way
 * every `look` s (not enough for the last one, or not all here yet: a new search for a way every `relook` s, the way it means to go kept unless another is better by `stay`), and gives a hold-up on the march `stuck` s. Robots back from mending join an attack `join` at a time. A
 * target that falls within `quick` s is shot before the guns, by as many as that takes and `spare` more; with it taken, what
 * stands within `after` tiles goes too.
 * On a new goal an army that stands together goes at once, with no trip to the muster, at `press.odds` times the odds and with health and Ammo
 * at `press.hp` and `press.ammo` on average. With one gun down it goes straight on to the next while health and Ammo are at `again` or better, else home to mend first.
 * After a beating it wants `more` times the odds (`moreMax` at most).
 * Hold: it takes attacks in bands of `band` tiles, sends `answer` times their strength, and lets its robots go `leash` tiles
 * from their places. Beaten back, it weighs what is within `see` + 5 tiles of the line before it goes there again.
 * A line is `lineMax` tiles of open ground at most, and `lineAll` drawn.
 * hold (sim.js, "Lines that read the ground"; tiles unless said). Fitting: it runs at most `near` off the drawn line (past each point drawn within
 * `pass`, its ends from within `slide[0]`); a step costs 1 a tile of open ground, `shut` (+ `shutOff` for running off the line) of closed, times
 * 1 + `off` x (how far off / 3) squared (`rim` more for a closed step along the map's own edge, or every line near it would run round the outside; on a front, `land` more for each of the 3 tiles before it that are ours: it faces out); `room`: how much it likes the narrow on their side and the open on ours; `wall`, `bank`, `by`, `out`: times
 * that along our own Walls, on Earth Banks, close in front of our buildings, with one of ours left outside; `pull`, `slide[1]`, `slide[2]`: a tile
 * away from a drawn point, and for an end across the line and along it. Its ends run on to closed ground up to `ends` away. Closed scraps
 * under `scrap` long are not counted as closed. An open part up to `gate` wide is a way in. How much a part needs watching: halved when the enemy
 * has `farther` further to walk to it, `least` at the least, up by half for each attack that came there in the last `recall` s.
 * Holding: a part wants `men[0]` + `men[1]` a tile (up to `men[2]` tiles) times that. Robots stand `ring` round a way in, `line` behind open ground, `gap` apart, long guns
 * `rail` back. With `spareAt` robots or more, `spare` of them wait between two ways in. Attacks are seen `see` out by the way he walks, those who got past up to `chase` behind it (who only stands about there: `idle`); `home`: how much
 * he is taken to mind the way on, to the middle of what we have close behind it, in choosing where to come over; `sure`: this near he is at it. The share `stay` of the robots, at most one a way
 * in, never leaves the others. At a way in `doubt` nearer to him than the one he seems to make for, they wait and see, unless they could go there and be back before him. Those who can't get there
 * behind the line in time go out at him together from `sally` away, once he is within `met` of it. One who is past the line, or goes round its end, is met on his way to what he comes for, by all together, if he is coming at all: walking there, or in a fight; within `head` of them they go at him. `edge`: how strong he counts at a way in we hold. They let him come within `door` of their places; once it has begun they all close with those within `join` of the line, and the badly hurt step back only while there are `steady` healthy ones there for each of his. At one
 * wider than `narrow` they stand two deep round the bit he makes for.
 * Sharing: shares are cut anew when an army has changed by `drift` of its size, moved up to `snap` of the whole to lie beside a way in. Two lines `same`
 * apart are one, and so are two fronts when more than `over` of the one is held by the other. Moving: it looks every `look` s, `calm` s after the last fight at the soonest, and moves for `move` on average, never by more than `leap` at once.
 * Defend a front: `front[0]` + `front[1]` a robot long, `front[2]` to `front[3]`; gaps in our land up to 2 x `close` wide are no border; the border within
 * `border` of the place, going on till the enemy has `turn` further to walk to it; at most `tail` of closed ground at either end.
 * Messages of one kind come `msg` s apart at least. A robot in an
 * attack turns on enemies within `reach.strike` tiles once its group is hit, `wait` tiles before that. step (cmdStepBack): one under `hp` health steps out of the front row till it has not been hit for
 * `quiet` s, `off` tiles back. A battered army (health and Ammo `press.hp2` and `ammo2` at least) goes at once too, but only
 * at something `press.easy` times weaker than it: no need to be whole for that.
 * harass (cmdHarass): an area is `rad` tiles round its point. Packs of about `pack` (`min` at least), `packs` at most, of
 * robots of speed `fast` or more if there are `min` of those. A guard is what is within `see` tiles, a force coming its way within `far`; a pack
 * goes where the guard is weaker than `dare` (by style) times itself. Caught (within `caught` tiles) by at most `turn` times
 * the strength of ours there, it fights. What lies within `reach` tiles is one spot, worth its goods by the time it takes (`over` s
 * more for every raid; `stay` s there at most; worth `least`), `apart` tiles from another pack's; the best `tries` are
 * path-found, `wide` tiles clear of enemies. It looks every `look` s, waits `wait` s for a full pack, goes home below `hp`
 * or `ammo` on average or after `out` s, one robot below `hurt` by itself; chases Haulers `chase` tiles; a place it was
 * driven from is marked down for `forget` s; a pack that loses half of its robots makes it lie low for `low` s, by style.
 * ask (cmdAsk): a need `wait` s old becomes a request, gone after `gone` s without the need or `open` s unanswered; the
 * next one `next` s later at least, `ignore` s after Ignore for the same kind (`dull` s if there was nobody to send), `sent` s after Send. It asks for `most`
 * robots at most, and for more of any kind when it is down to under `few`. Lent: robots with health and Ammo at `hp` and
 * `ammo`, from groups not hit for `quiet` s and with no enemy within `near` tiles.
 * adv (Push to a line, cmdAdv): `lanes` ways at most, one for every `party` robots (`least` on any), those that run closer than
 * `merge` tiles as one, none longer than the best by over `detour`; steps of `stride` tiles, the first `far` to go in one if there is nobody.
 * What is in the way: robots within `look` tiles of it on foot and `by` of its way, or `by2` of a robot of its own; under `few` of it, once the line is
 * reached, they are left to the line. It closes up `off` tiles from them or `form` (for `join` s), goes in at the style's odds (against those there, and `help[1]` of those within `help[0]` tiles on foot of them), whatever its health at `easy`
 * times that, by stopping short (`stand` tiles, without long guns and with them, for `bait` s, or till they are within `met`), and breaks off under
 * `out` of their strength (by style; come upon on its way it gives way at once under `dare`), `back` tiles (by style) to a line `safe` from their guns; `cool` s before it tries there again. `fit`: the health and
 * Ammo it wants on average before it goes on (waiting `rest` s for it at most); `there`: how many must be in them, or none nearer for `stuck` s, before the next step;
 * `level`: how long it waits for others on the same line, and how far behind; `clear`: a weak band this near the line taken is gone out at.
 * early: a part of an army sets off without the rest at `odds` times the usual (at least `part` of it), and the fewer they are the surer it has to be (`thin`), till it has waited `full` s. inside (cmdAgainst): what an enemy robot inside an Outpost, Keep or
 * Barracks by the target counts. worn: under `worn[0]` of the strength it set off with it goes for the next gun only at `worn[1]` times the odds;
 * thrown back, it sends those under `worn[2]` health to be mended and waits `worn[3]` times as long for them all.
 * met: the most enemies it had round it in the last this many s are remembered when it falls back, for `forget` s (cmdAgainst).
 * join, meet (cmdRejoin): robots go back to an attack this many at a time from the muster, and are part of it again within `meet` tiles.
 * fall (cmdFallTo): how many tiles back at least, how far outside a gun's reach, how far from enemy robots; and the health and Ammo, on average, under which they go all the way to their supplies.
 * haul: with enemies within `foe` tiles of the muster at most `part` of the army is away for repairs at once; the muster moves `up` tiles or more nearer the target, or stays; Ammo or repairs over `far` tiles from the attack are said, every `msg` s at most.
 * drawn (a push along a path you drew, sim.js "The path you drew"): `most` points in the order, and a drag that gets less than `least` tiles away is a click; followed by points `step` tiles apart, each on open ground within `snap` tiles; one further on foot than
 * `bend` (times the straight way, and tiles more) is passed over for one of the next `ahead`, `look` tiles searched for each (none for one over `walk` tiles off by the shortest way); it is joined where near, a tile further along it counting `join`;
 * `far` tiles is as long as it may be drawn (robots run low on a longer march), and 1.25 times that as long as it may come to on foot; past `tired` you are told it is a long march; a stride of it is blocked when it is further on foot than `shut`; `legs` of them, from the one they are on, are looked at on the march.
 * size (cmdSize): what stands at a target: guns within `guns` tiles, robots within `foes`; `odds` times their strength is what to send, `go` times it what a Theater commander's army waits for.
 * fallen (Fall back to a line, cmdFallen): `guard` of the army at most (Bulwarks) stands while enemies are within `near` tiles, from `lead[0]` tiles behind the others till `lead[1]`; the line is held once `there` of them are there, or after `most` s.
 * escort (cmdRoad, cmdEscort): a click counts within `snap` tiles of a road; points `step` tiles apart, `one` tiles either way for a single click, `most` in all; looked over every `look` s. Enemies within `see` tiles of it, `band` apart at most as one, are met
 * by `answer` times their strength, on the route till `edge` times as strong or he is within `meet`. Parties of `party`, `parties` at most, `apart` tiles of route each, move on every `turn` s.
 */
const CMD = { size: { guns: 9, foes: 14, odds: 1.3, go: 1.15 }, style: [{ odds: 1.4, guns: 2, out: 0.8, fall: 0.6, mend: 0.75 }, { odds: 0.95, guns: 1.4, out: 0.5, fall: 0.35, mend: 0.65 }, { odds: 0.7, guns: 0.9, out: 0.3, fall: 0, mend: 0.5 }],
  guns: { turret: 2, minigun: 2, mortar: 4, keep: 3, other: 1.5, slot: 1 }, sides: 8, guns1: 10, tries: 6, pathMax: 4000, detour: 0.3, loss: 0.16, first: 1.5, again: 0.55, press: { odds: 1.5, hp: 0.55, ammo: 0.35, easy: 3, hp2: 0.35, ammo2: 0.2 }, stage: [7, 9, 11, 13], perTile: 0.05, badWay: 3, forget: 180, leap: 6, wide: 8.5, row: 7, gap: 0.45, near: 10, clear: 14, at: 4.5, stay: 1,
  straggle: 30, recruit: 45, look: 3, relook: 12, stuck: 20, join: 3, meet: 6, fall: [12, 2, 9, 0.6, 0.4], haul: { part: 0.34, foe: 18, up: 8, far: 28, msg: 240 }, quick: 3, spare: 3, inside: 0.65, worn: [0.6, 1.8, 0.8, 2], met: 15, after: 4, more: 1.2, moreMax: 2, see: 15, band: 6, answer: 1.5, leash: 5.5, wait: 2.5, pace: 1.5, lineMax: 60, msg: 60,
  lineAll: 120, hold: { near: 5.5, tight: 2, off: 0.7, shut: 0.07, shutOff: 0.05, rim: 2, land: 0.25, room: 0.7, wall: 0.3, bank: 0.7, by: 0.85, out: 1.35, pass: 4, pull: 0.5, slide: [4.6, 0.35, 1.1], ends: 5, scrap: 1.2, gate: 7, least: 0.12, farther: 45, recall: 600,
    see: 20, chase: 20, idle: 10, sally: 25, met: 1.5, head: 6, doubt: 3, ring: 1.15, line: 0.6, gap: 0.62, rail: 2.4, home: 1, men: [3, 0.6, 22], spareAt: 10, spare: 0.15, stay: 0.15, edge: 0.7, sure: 5, door: 2, join: 1.6, steady: 2, narrow: 3, drift: 0.15, snap: 0.12, same: 6, over: 0.25, look: 10, calm: 8, move: 2.5, leap: 14, front: [6, 1.1, 10, 45], close: 2, tail: 3, border: 14, turn: 12 },
  early: { part: 0.6, odds: 1.25, off: 14, thin: 1.2, full: 120 }, watch: { ahead: 18, every: 1 }, column: { k: 0.35, slow: 0.4, lead: 1 }, // (cmdPush: setting off with those that are there, the guns that go up on the way, keeping in order on the march)
  reach: { strike: 4.5 }, step: { hp: 0.5, quiet: 2.5, off: 3.5 },
  fallen: { guard: 0.35, near: 9, there: 0.6, most: 120, lead: [2, 6] }, // (Fall back to a line, cmdFallen)
  escort: { snap: 3, step: 3, one: 15, most: 160, look: 10, see: 14, meet: 5, band: 8, party: 6, parties: 4, apart: 16, turn: 20, answer: 2.4, edge: 1.3 }, // (cmdRoad, cmdEscort)
  area: { rad: [3, 20], tiles: [9, 1300], pts: 24, see: 8, party: 5, parties: 6, room: 45, turn: 20, big: 60 }, // (Defend an area, cmdArea: a circle's radius, the ground in it, the points of a drawn one; `see` tiles round it are watched; parties of about `party`, one for each `room` tiles, laid out again every `turn` s; `big`: tiles a robot, more is a lot)
  adv: { stride: 6, far: 11, near: 3.5, party: 7, least: 4, lanes: 4, piece: 13, merge: 3.5, half: [0.3, 3.5, 9], gap: 0.42, detour: 14, look: 13, by: 7, by2: 3.5, join: 14, help: [18, 0.8], form: 6.5, off: 9.5, easy: 2, few: 0.25, close: 5, fit: [0.62, 0.4], rest: 60, there: 0.75, stuck: 12,
    level: [90, 1.5], back: [12, 9, 7], out: [0.75, 0.55, 0.4], dare: [1.05, 0.9, 0.7], safe: 8.5, cool: 60, near2: 10, pace: 1.6, tail: 3, clear: 9, bait: [6, 30], stand: [3.3, 5.1], fore: 0.4, met: 1.7 },
  drawn: { most: 40, least: 3, step: 4, snap: 2, look: 2000, walk: 100, ahead: 5, bend: [1.3, 3], join: 0.5, far: 240, tired: 180, shut: [1.45, 2.5], legs: 4, in: 3.5 },
  harass: { rad: 12, pack: 6, packs: 3, min: 3, fast: 0.85, see: 9, far: 14, caught: 4, turn: [0.95, 1.1, 1.3], dare: [0.5, 0.75, 1], reach: 7, stay: 40, over: 8, least: 0.6, apart: 12, wide: 6, tries: 4, look: 8, wait: 20, hp: 0.6, ammo: 0.3, hurt: 0.4, out: 300, chase: 4.5, forget: 120, low: [90, 60, 25] },
  ask: { wait: 15, gone: 6, next: 120, open: 180, ignore: 240, dull: 720, sent: 90, most: 12, few: 3, hp: 0.6, ammo: 0.35, quiet: 20, near: 12 } };
const RECALL_NO_LOOT = 60; // a warbot called home (Recall all, or its rally flag taken down) leaves crates be this long (see lootNear)
const CHOKE_BAND = 3;   // Chokepoint, saves from before the channels only: rows of crags each side of the middle line (chokePass)
/**
 * The Narrows (narrowsPlan in js/world.js): two mountains leave one wide neck in the middle, a steep hill
 * stands in it, a lane runs each side of the hill, and a shelf road runs round each mountain. One number for each map size,
 * Small to Planetary, in tiles.
 *   lane   a lane's width between hill and mountain        hw, hl  half the hill's width and length
 *   ramp   the width of the hill's two ramps               side    the shelf roads' width
 *   ta, te how far a mountain reaches down its half of the map, at the neck and at the map's edge
 *   rough  how far a mountain's outline strays             blend   how far from the neck and the ways the land is back to its usual hills and cliffs
 *   way    half the width of the open valley from the neck home, bend: how far it winds
 */
const NARROWS = {
  lane: [4, 5, 6, 7, 9, 12], hw: [3, 4, 5, 6, 8, 11], hl: [3, 4, 5, 6, 9, 13], ramp: [2, 2, 2, 4, 4, 6], side: [3, 3, 3, 3, 4, 5],
  ta: [2.5, 4, 5, 6, 8, 12], te: [6.5, 13, 18, 24, 38, 58], rough: [1, 1.8, 2.6, 3.4, 5, 7], blend: [2, 3, 4, 5, 6, 8],
  way: [2.5, 3, 3.5, 4, 5, 6.5], bend: [0, 0.5, 1.5, 2.5, 5, 8], door: [0.4, 0.6], reach: [0.86, 1.1], wind: [0.7, 1.5, 1.9, 2.2, 2.9, 4], lean: [0, 0.45, 0.45, 0.4, 0.4, 0.4], rich: 1.5,
  // The fields, for player 0's half before the left-right mirror (its twin half round is the rival's): [across, down, radius].
  crystal: { u: [0.5, 1, 1.5, 2, 2.5, 3.5], v: 0.4, r: [1.1, 1.1, 1.4, 1.8, 2.2, 3] }, // on the hill, u in from its side
  ore: { off: [2.5, 2.5, 3.5, 3.5, 4.5, 5.5], r: [1.4, 1.6, 1.7, 2, 2.4, 3] },         // in the forecourt, below a mountain's corner
  oil: { off: [3.5, 2, 3, 3, 4, 5], r: [1.1, 1.2, 1.2, 1.4, 1.8, 2.2] },                 // ...and below the other one's
  home: [{ ore: [11, 9.5], crystal: [-11.5, 10], oil: [12, 14] }, { ore: [13.5, 13], crystal: [-13.5, 13] }], // (Small and Medium: the second fields from home; the bigger sizes keep the usual ones)
};
const DEEP_SEA = 3;       // Long Haul: Seas: water this many tiles or more from land is the deep sea (deepSea): no bridge, track or pylon
const ISLE_GAP = 4;       // Islands maps: at least this much sea between islands (a wide sea: ships, or long, dear bridges)
const SKY_GAP = 1;        // Sky islands: canyons between mesas are narrower (short Viaducts)
const SKY_RES_MUL = 1.8;  // Sky islands: Ore, Crystal, Stalk and Stone hold this much more (half the fields fall in the canyons)
const HOME_STONE = 300;   // Islands and Sky islands: Stone each home island or mesa holds at the start (topped up near the base)
/**
 * The fewest tiles each colony's starter Ore field and starter Crystal field hold at home, on every map (generateMap's
 * floorField; The Ring's RING.field and Orbital platforms' ORBITAL.field.home are their own). A plain stamp there comes to
 * one to five tiles; where it comes short, the free ground nearest its middle makes up the rest.
 */
const HOME_FIELD = 4;
/**
 * Fuel at home: every colony has an oil seep it can walk to within `r` tiles of its Command Base, on every map that lays
 * its home ground from the generic fields (homeFieldFloor in world.js; not the Hollow, Hollowgate, The Ring or
 * Orbital platforms, which lay their own). Where the map's own features cover the oil fields (a massif, a town, a yard:
 * most Small maps), a seep of `tiles` is laid `near` to `far` tiles out, on ground the colony walks to.
 */
const HOME_OIL = { r: 14, near: 6, far: 11.5, tiles: 3 };
// The Redoubt (fairShare): Ringfall and the drizzle that strike within this many tiles of the first edge site's Command Base
// strike the hill as well, at the same offset from its Command Base (the hill, player 0's, has no twin by the map's symmetry).
const FORT_SHARE = 18;
// The Redoubt (rivalOf; the owner's ask, Dec 18 2026: "soften the pile-on"): the hill in the middle is every edge site's
// nearest colony, so by distance alone every rival marched on it from the start and it fell in 8 games of 9. An edge
// site's computer weighs the hill as no nearer than its nearest foe round the rim, and `crowd` times further while
// another edge site is already set on it: still attacked, but mostly by one at a time, and the rim fights too.
const FORT_RIVAL = { crowd: 1.4 };
/**
 * High Relay (SHAPE_PRESETS summit: the peak in generateMap, world.js; its Uplink in placeUplinks, sim.js). The peak's top
 * stands `climbs` levels above its foot, each a one-lane ramp at the end of a ledge `ledge` tiles deep; `top` is the top's
 * radius as a share of the planet's diagonal (between `topMin` and `topMax` tiles), each ledge a tile shorter each side.
 * With Uplinks the one Uplink is the game: hold it `hold` s in all, once it comes online (UPLINK.online). With another
 * Victory it feeds whoever holds it, unjammed, once online: every `feed.every` s the goods in `feed.goods` land in its
 * Command Base (the Carrier's sealed stock, sent down the line; `say`: the same in words). `rich`: the slope fields hold that much more.
 */
const PEAK = { climbs: 3, ledge: 2, top: 0.06, topMin: 5, topMax: 9, hold: 480, rich: 1.25, feed: { every: 60, goods: { alloy: 3, chip: 2 }, say: '3 Alloy and 2 Chips' } };
/**
 * The Ring (SHAPE_PRESETS asteroids: ringMap in world.js, the space backdrop in js/ring.js). Two colonies, each on a home
 * asteroid, a rich rock in the middle, a chain of stepping stones between, and resource rocks beside them, in empty space:
 * the space between is `T_CHASM` that nothing can cross or build on (no Sky bridge: `voidTile`), so a crossing is a
 * Viaduct or Ropeway, or flight. Argos's look and rules (the biome is forced to Lunar).
 *   gap    tiles of space between neighbouring asteroids: from `gap[0]` to `gap[1]` (a Viaduct spans gap + 1)
 *   mul    Ore, Crystal, Stalk and Stone on the asteroids hold this much more than usual (small rocks, few fields)
 *   oil    seep fields on each side: on the home asteroid, on each resource rock, and in the middle (both sides' share)
 *   stone  Stone each home asteroid holds at the start (HOME_STONE, topped up near the base)
 *   field  the fewest tiles each of the home asteroid's two Ore and two Crystal fields holds (the free tiles nearest a field make
 *          up what the asteroid's edge took: ringMap's `field`)
 */
const RING = { gap: [3.5, 6], mul: 1.25, oil: { home: 3, rock: 1, mid: 2 }, stone: HOME_STONE, field: 4 };
/**
 * Orbital platforms (SHAPE_PRESETS orbital: orbitalMap in world.js, the rules in sim.js (orbSet, orbTick), the look in js/orbital.js).
 * Five to seven Accord station decks in the high atmosphere, the space between them `T_CHASM` that nothing can build on or
 * cross (voidTile), joined by drawbridges: a strip of tiles between two decks that is walkable while the bridge is down and
 * void while it is up. A control box stands at each end of a bridge; the colony that holds either box can order the bridge up or
 * down. S.orb: { plats, br: [bridges], bx: [boxes] } (see orbitalMap).
 *   warn    seconds between a Raise order and the bridge lifting (still walkable: time to cross or clear it); if a robot is on it
 *           then, it stays down (no robot is ever lost to a raise)
 *   lift    seconds the leaf takes to swing up or come down (a raised bridge is void from the start of the lift; a lowered one
 *           walkable at the end of it)
 *   cool    seconds after a bridge has moved before any order can move it again
 *   fail    seconds' rest after a raise that was called off
 *   reach   tiles from a control box within which armed robots hold it
 *   pad     tiles round the strip that a robot's centre counts as on it
 *   mul, oil, stone  as RING's: the decks are small, so deposits are a little richer, every deck has an oil seep or two for Fuel,
 *           and each home deck is topped up to `stone` Stone
 *   field   the fewest tiles a field holds: `home` for each of the home deck's two Ore and two Crystal fields, `soil` for its
 *           fertile soil, `deck` for the Ore and Crystal fields on the other decks (each has at least one of each). Where the rim,
 *           a bridge head or a crag takes part of a field, the free tiles nearest it make up the rest (orbitalMap's `field`)
 *   ringfall  deposit tiles each Ringfall strike leaves (3 elsewhere): the decks are crowded, so it comes a little richer, as in
 *           the Hollow. A strike never lands on or beside a drawbridge or a control box (spaceRingfall in sim.js)
 */
/**
 * The Graveyard (SHAPE_PRESETS graveyard: graveMap in world.js, the rules in sim.js (graveTick), the look in js/grave.js).
 * A graveyard of dead Accord ships adrift in space, the space between them `T_CHASM` (voidTile), drawn over The Ring's
 * backdrop. Two colonies, each on a home hulk (a wrecked ship's flat deck: player 0's at the bottom right, its twin at the top
 * left); the rest is laid out on player 0's half and turned onto the other, every tile to its twin:
 *   home    the home hulk: `hh` of the map's height tall and `hw` of its width wide (with least and most, in tiles)
 *   arb     the Arbiter's hulk in the middle (its own twin), `ah` of the height tall and `aw` of the width wide; its relay (the
 *           dish and the masts) stands on `core` tiles at its middle, `core.w` wide (one less on an odd-width map) and `core.h`
 *           tall: nothing is built or laid there, and the colony with the most land on those tiles holds the Arbiter (a tie
 *           keeps the holder it had), unless another colony's armed robots stand within `jam` tiles of its middle. Held, it
 *           sends its holder `haul` (Alloy and Chips, into its Command Base) every `every` s. With Victory: Uplinks it is the
 *           one Uplink (UPLINK's rules: online at 8 minutes, held 5 minutes in all wins): Hold the Arbiter.
 *   bridge  a wreck between the home hulk and the Arbiter, up to `gap` tiles of space from each (3 at least: a Viaduct spans
 *           it), where the map is tall enough; else the home hulk is 3 to `gap` tiles from the Arbiter itself. Every Viaduct
 *           here costs `via` a tile spanned, three times the Alloy, not VIA_COST (the long way across the wreck field: salvage pays
 *           for it, and has time to matter)
 *   far     a wreck out beyond the bridge wreck, `farGap` tiles of space from the home hulk (a long Viaduct, or fly)
 *   mul, oil, stone  as RING's: Ore and Crystal hold a little more, oil seeps on the home hulk (Fuel), Stone topped up to `stone`
 *           (twice HOME_STONE, the owner's call of Nov 28 2026: Cement for Viaducts comes from Stone alone, and a colony whose
 *           spans were knocked down late had 13 to 22 Cement left against the 35 a span and the Cement Works' reserve take)
 *   field   the fewest tiles each of the home hulk's two Ore and two Crystal fields holds (the starter fields: as Orbital's);
 *           `stalk` the fewest its first stalk grove holds (Fiber to start on)
 *   spill   Ore and Crystal fields (`n` of each, `r` tiles across) on the bridge and far wrecks: spilled cargo, the only Ore
 *           and Crystal past home; Stone `stone` fields on each
 */
const GRAVE = { home: { hh: [0.22, 15, 26], hw: [0.5, 27, 50] }, arb: { ah: [0.14, 8, 13], aw: [0.4, 16, 34], core: { w: 4, h: 4 }, jam: 4, haul: { alloy: 3, chip: 2 }, every: 30 },
  gap: 5, farGap: 8, via: { cement: 4, alloy: 1.5 }, mul: 1.25, oil: { home: 3, far: 1 }, stone: 600, field: 5, stalk: 10, spill: { n: 1, r: 1.3, stone: 1 } };
/*
 * The Void Fleet (SHAPE_PRESETS vfleet: voidMap in world.js; space expansion, phase 3). Two colonies, each on a home station at
 * its end of the map (player 0 at the bottom), open void between with a small rock each side and a rock in the middle (its own
 * twin), point-symmetric to the tile. Phase 1's rules out there: drifting asteroids (DRIFT.kinds.vfleet) and derelict modules.
 *   home    the home station's deck: height `hh` and width `hw` ([share of the map, least, most] tiles), its corners cut;
 *           `berth` its two berths, squares this many tiles on a side on its far edge (room for Launch Pads)
 *   rock    each side's small rock: its middle at `at` (shares of the map's width and height, colony 0's side), `r` tiles
 *           across from its middle; `mid` the middle rock's radius
 *   spill   the Ore and Crystal fields on the small rocks (`n` tiles each at least) and the middle rock (`mid`)
 *   reserve a small Crystal field on each home station (`n` tiles at least, `at` tiles east and south of the Command Base,
 *           turned for colony 1), by its second Ore field: Chips to rebuild Line Ships late (the owner, Nov 28 2026)
 *   mul, oil, stone, field, stalk   as GRAVE's
 *   park    how far out past its station's far edge each Flagship starts, over the void (tiles)
 */
const VFLEET = { home: { hh: [0.2, 15, 22], hw: [0.6, 22, 34], berth: 5 }, rock: { at: [0.22, 0.6], r: 3.2 }, mid: 4.6, spill: { n: 3, mid: 4 },
  reserve: { n: 4, at: [10, 3] }, mul: 1.25, oil: 3, stone: HOME_STONE, field: 5, stalk: 10, park: 4 };
/**
 * Capital ships (BOTS capital: the Flagship and the Line Ship; space expansion, phase 3). Space craft, not aircraft: they are
 * always at flying height (u.alt 1), never land, burn no Fuel, and turn slowly (`turn` radians a second) on the way. Each has a
 * shield (u.cs, `sh` at most) on top of its hull (u.hp): every hit takes the shield first, and once nothing has hit it for
 * `wait` s it recharges, `regen` a second. A Disruptor Tower's pulse drains a shield `disrupt` times its drain of a Bulwark's
 * (BULWARK.drain) and leaves the hull be. Their reach is measured from the hull (`r`: tiles from the middle to its ends).
 *   flagship  each colony's on The Void Fleet (vfSetup), none built. `pd` its point-defence (enemy craft within `range` of the
 *             hull, Gunships first, else robots on the ground within `ground`); `aura` the reach in which it mends (`mend` hit
 *             points a second), refuels (`fuel` of the tank a second) and rearms (`rearm` shells a second) its colony's craft;
 *             its deck builds `yard` (a round of parts every YARD.work s, from its colony's stores: flagStores), its Gunships
 *             (`wing` at most) staying with it as its wing; `guard` it sends its wing up at enemies this near; `self` hit
 *             points a second its own crews mend its hull while nothing has hit it for `wait` s; `battery` its main
 *             battery, two heavy turrets fore and aft (`at`: how far along the hull, of its reach `r`) that fire at enemy
 *             capital ships only, from its hull to theirs out to `range` (a little short of a Line Ship's): a shell each
 *             every `reload` s, `cap` a shell. Enough to fight back, never to win alone against an escorted fleet.
 *   line      a Line Ship: broadsides (`salvo` shells every `reload` s, out to `range` from its hull to the target's hull,
 *             `bldRange` to a building's footprint: it holds still, so a siege outranges Point-Defence and Disruptors;
 *             `cap` off a capital ship, `craft` off a small craft, `bot` off a robot, `bld` off a building, Command Bases and
 *             Keeps held at a third as a Gunship's lasers do), `mag` shells in its magazine (rearmed by the Flagship, or
 *             `padRearm` a second over a Launch Pad); `keep` the range it stands off at from a ship or robot; its light
 *             `pd`; `most` a colony; `siege` how far past a defence's reach it starts to stand off from it and shell it first
 *   apart     how far from one another Line Ships sent to one place keep, and from their Flagship there (middle to middle:
 *             clear hull to hull whichever way they turn; gunSpots, lineBeside)
 */
const CAPITAL = { wait: 6, disrupt: 3, r: { flagship: 3.0, line: 2.2 }, turn: { flagship: 0.3, line: 0.45 },
  flagship: { sh: 400, regen: 15, self: 1, pd: { range: 4.5, ground: 3, reload: 0.35, craft: 1.2, bot: 0.8 }, aura: 5.5, mend: 2, fuel: 6, rearm: 2, yard: ['line', 'gunship'], wing: 6, guard: 9, apart: 5.4,
    battery: { range: 5.5, reload: 5, cap: 8, at: [0.68, -0.68] } },
  line: { sh: 140, regen: 9, range: 7, bldRange: 8, siege: 3, keep: 5.5, reload: 3, salvo: 2, cap: 9, craft: 3, bot: 4, bld: 6, mag: 30, padRearm: 1, pd: { range: 3, reload: 0.6, craft: 1, bot: 0.6 }, most: 4, apart: 4.7 } };
const ORBITAL = { warn: 4, lift: 3, cool: 20, fail: 8, reach: 4, pad: 0.35, width: 3, mul: 1.25, oil: { home: 3, deck: 1, mid: 2 }, stone: HOME_STONE, field: { home: 5, soil: 8, deck: 4 }, ringfall: 4 };
/** Does map type `shape` (or, with none given, the current game's) have the drawbridges (Orbital platforms)? */
function orbitalShape(shape) { const P = SHAPE_PRESETS[shape === undefined ? (typeof S !== 'undefined' && S && S.settings && S.settings.shape) || 0 : shape || 0]; return !!(P && P.orbital); }
/**
 * Hollowgate (SHAPE_PRESETS caves: cavesMap in world.js). One map half is the surface (the Biome's look and rules), the
 * other the caves (the Hollow's look, always dark, no weather); a solid wall between them is broken only by two or three
 * entrances. S.cave tiles: 0 surface, 1 inside the caves, 2 the wall (rock nothing tunnels through).
 *   stock     the opening stock on top of START_STOCK for a colony that starts inside (no Fiber source there) and for one
 *             that starts outside (no Ore or Crystal there at all): enough for the first minutes, then it has to branch out
 *             through the entrances; `bots` the extra Workers inside, which have no Agribot's crops to staff
 *   mouth     entrance half-widths (tiles to each side of the middle line): a narrow gate, a middle one and a wide mouth
 *   nests     Murmur nest sites on each half of the map (in twin pairs) by Size, only with the Murmur on
 *   ore, crystal, stone, oil, stalk  how many fields a thousand tiles of cave (ore, crystal, stone, oil) and of surface
 *             (stalk groves, fertile soil; Ore and Crystal are 0 there on purpose) get: the caves hold all the Ore and Crystal
 */
const CAVES = {
  stock: { inside: { fiber: 140, fuel: 30, stone: 12, cement: 20 }, outside: { ore: 130, crystal: 60, alloy: 30, fiber: 30 } },
  mouth: [1, 2.5, 5], wall: 2,
  nests: [2, 3, 4, 5, 7, 9],
  inside: { ore: 7, crystal: 5, stone: 4, oil: 1.2 }, outside: { stalk: 5.5, fert: 6, stone: 3, ore: 0, crystal: 0, oil: 1 },
};
/** Does map type `shape` (or, with none given, the current game's) have the caves (Hollowgate)? */
function cavesShape(shape) { const P = SHAPE_PRESETS[shape === undefined ? (typeof S !== 'undefined' && S && S.settings && S.settings.shape) || 0 : shape || 0]; return !!(P && P.caves); }
/** Is tile t inside the caves of Hollowgate (S.cave 1)? Missiles, bombs and aircraft don't reach it, nothing grows there, the sky's weather stays out. */
function caveTile(t) { return !!(typeof S !== 'undefined' && S && S.cave && (S.cave[t] === 1 || S.cave[t] > 2)); } // (3, 4: a tunnel dug as floor, js/caves.js)
/** Is the point (x, y) (tile units, anywhere on a tile) inside the caves? */
function caveAt(x, y) { return !!(S && S.cave && x >= 0 && y >= 0 && x < S.W && y < (S.ug ? S.ug.rows : S.H) && caveTile((y | 0) * S.W + (x | 0))); }
/** Is tile t the wall between the caves and the surface (rock no road tunnels through)? */
function caveWall(t) { return !!(S && S.cave && S.cave[t] === 2); }
/**
 * Caves under the map (S.ug; js/caves.js has the rules, the layout of the grid is by mapRows in js/world.js). Sealed
 * caves lie under the surface; a Tunneler's Survey finds them, a Bore opens them, and a few have a natural opening.
 *   gap       rows of solid rock between the surface's last row and the caves' plan; edge the rows of the plan's top and bottom
 *             kept clear of caves. Together at least 48 tiles lie between any cave tile and any surface tile, more than
 *             any gun, sense or claim reaches, a nuclear blast (40) and the Murmur's scent (44) too; what picks the nearest thing
 *             measures by ugD, what reaches over the whole map asks ugSame. cross: what a thing on the other level counts on top
 *             of the way there on the plan
 *   share     caves on each colony's share of the map, by Size; `most` in all
 *   r         a cave's radius (tiles, least and most), least the fewest tiles of floor; apart the rock between caves of a group (2 or 3 lie together, for
 *             tunnels between them); base how far the nearest one keeps from a Command Base, and `near` how far off it is at most
 *   rich      deposits hold this many times a surface one on Abundant, whatever the game's Resources setting (the owner, Dec 30 2026); ore, crystal, stone, uranium the share of the floor they take
 *             (Uranium in a Nuclear race only, as on the surface)
 *   open      on Huge maps and bigger each share has one natural opening; on smaller ones one in `open` games has them.
 *             openLen: as long as a tunnel of that many tiles; openBase how far one keeps from a Command Base
 *   nest      with the Murmur on, the chance that a nest is in one cave of each share (never the first one, nearest home)
 *   survey    seconds a Survey takes, `reach` how far it finds hollow ground (a rough patch, off by up to `fuzz` tiles);
 *             `hear`: a bore cut within this many tiles of a cave shows its true outline
 *   see       a colony with a building or robot within this many tiles of a way into a cave sees the traffic going in and out and
 *             knows the cave. Nobody learns of one any other way but by hearing the drilling or being inside
 *   warn      seconds between two warnings about the same cave; `gate`: how near its way in armed foes are when you hear of them
 *   raid      a computer colony that knows of a foe's cave raids it, or attacks it where guns cover it, at most this often (seconds)
 */
const UG = { gap: 40, edge: 8, cross: 6, share: [2, 2, 3, 3, 5, 6], most: 16, r: [4.2, 6.8], least: 44, apart: [4, 9], base: 11, near: 24,
  rich: 2.5, ore: 0.13, crystal: 0.09, stone: 0.04, uranium: 0.025, open: 3, openLen: 4, openBase: 14,
  nest: 0.5, survey: 15, reach: 15, fuzz: 2, hear: 4, see: 14, warn: 60, gate: 7, raid: 240 };
const LOOT_MAX = 500;     // most crates a wrecked or dismantled building spills of what was inside it
const LOOT_TIME = 300;    // seconds a pile of crates on no-one's land lies before it rots away (on claimed land it stays)
const LOOT_KEEP = 1e9;    // ...or never, for crates that were always there (the Hollow's side chambers): its `until`
const CRATE_SAFE = 6;     // haulers collect crates on their own land only with no enemy robot (or gun) within this many tiles
const CRATE_RETRY = 10;   // seconds a player's robots leave a pile of crates none of them found a way to (walled in by sites, say) before trying again
const FLAG_LOOT = 8;      // warbots holding a flag carry home crates lying this many tiles from it, with no enemy (the Murmur too) as near (flagLoot)
// Walls and Gates: an enemy warbot plans a route through one as if it were this many extra tiles
// long, plus one per point of armor left, so it walks round a short way and breaks through a long one.
const BREACH_COST = 8;
const BREACH_PER_ARMOR = 1;
// Route planning for the army on the march (warbots, Bulwarks, Torches): a tile an enemy gun reaches (dangerMap bit 1)
// costs this much more, so they go round a gun when the way round is short. A cost, not a ban.
const COVER_COST = 4;
// Forts (Outposts, the Command Base): a missile can't take one below MISSILE_FLOOR of its armor, and
// once it's under SORTIE_ARMOR every armed warbot inside goes out to fight. Taking one ejects whoever
// is still inside instead of killing them.
const MISSILE_FLOOR = 0.35;
/*
 * How a Versus game is won (the new-game screen's Victory row). However it's won, a rival that has clearly lost
 * surrenders (see SURRENDER).
 *   capture     take every rival's Command Base: the last colony standing wins
 *   domination  hold most of the land for a while (see DOM)
 *   uplinks     hold most of the neutral Uplink towers for a while (see UPLINK)
 *   territories hold most of the planet's named territories for a while (see TERR, js/territories.js); in Teams too
 */
// `note`: the one line under the Victory buttons of the new-game menu that says what the chosen one means.
const VICTORY = {
  capture: { name: 'Capture', info: 'Capture: take a rival\'s Command Base and you get everything it built. The last colony left wins.',
    note: 'Win by capturing every rival\'s Command Base with your warbots. You get everything the rival built.' },
  domination: { name: 'Domination', info: 'Domination: hold most of the claimed land, and at least a fifth of the planet, for 3 minutes straight to win.',
    note: 'Win by holding most of the land for 3 minutes straight. Outposts and Keeps claim the most; you can win without taking a base.' },
  uplinks: { name: 'Uplinks', info: 'Uplinks: neutral relay towers stand across the planet (3 to 6, by the map). One is yours while it stands in your land. Once they come online, 8 minutes in, hold at least half of them (and more than anyone else) for a total of 5 minutes to win. On High Relay there is one, on the peak: hold it 8 minutes in all.',
    note: 'Win by holding most of the neutral Uplink towers (one is yours while it stands in your land) for 5 minutes in all, once they come online 8 minutes in.' },
  territories: { name: 'Territories', info: 'Territories: the planet is split into 8 to 20 named territories, each with a relay mast. Army robots beside a mast for 60 seconds, with no enemy there, take it. From 10 minutes in, hold 60% of them for 10 minutes to win. You can also win by taking the Command Bases. In Teams your side counts together. A territory needs a supply line: a chain of your territories to your Command Base. Without one it stops paying Alloy, then stops counting toward the win.',
    note: 'Win by holding 60% of the territories for 10 minutes, from 10 minutes in. Stand warbots beside a relay mast for 60 seconds to take its territory. Each one you hold sends you a little Alloy. Keep them joined to your Command Base: without supply, one stops paying, then stops counting.' },
};
const VICTORY_ORDER = ['capture', 'domination', 'uplinks', 'territories'];
/** On The Graveyard the Uplinks choice is Hold the Arbiter: the Arbiter is the one Uplink (placeUplinks; the same clock). */
const GRAVE_VICTORY = { name: 'The Arbiter', info: 'The Arbiter: the old relay ship in the middle of the Graveyard is the one Uplink. It is yours while your land covers its relay. Once it comes online, 8 minutes in, hold it for a total of 5 minutes to win.',
  note: 'Win by holding the Arbiter, the relay ship in the middle (yours while your land covers its relay), for 5 minutes in all, once it comes online 8 minutes in.' };
/**
 * Uplinks: neutral relay towers (see placeUplinks). Each is held by the colony whose land it stands in, and is
 * jammed (counts for no one) while an armed warbot of another colony stands within `jam` tiles of it. The colony
 * holding most of them runs its clock; a total of `hold` seconds wins. The clocks only run once the Uplinks come
 * `online` (seconds in): before that they can be claimed, but every colony has time to build an army to fight for them.
 */
const UPLINK = { hold: 300, jam: 2.5, online: 480 };
/** Uplinks: how near a Command Base one may stand when the map has no room for them all further out (placeUplinks' second try: small home islands). */
const UPLINK_CLOSE = 7;
/**
 * A rival that has clearly lost gives up (see checkSurrender): after `after` seconds of play, once its colony is
 * down to `left` of what it was at its height and the colony beating it is `odds` times as strong (buildings,
 * and warbots counting two each), or it has nothing left to rebuild with, for `hold` seconds all told (a moment
 * back in the fight winds the count back, twice as fast).
 */
/*
 * A Commander or Warlord (`fightFrom` up) beaten so fights on while it has a Bot Foundry (or the goods to put one up) and
 * more than `army` warbots or more coming (fightsOn); a good counts as coming while it makes `rate` a minute.
 */
const SURRENDER = { after: 720, hold: 40, left: 0.4, odds: 4, fightFrom: 'hard', army: 2, rate: 0.5 };
/**
 * Domination: a colony holding `share` of the land anyone holds (by how many colonies are still in: 60% with
 * two, half with three, 45% with four), and at least `min` of the planet's land, for `hold` seconds straight
 * wins (the count starts again whenever it slips under). Measured in AI games: each colony holds 12-25% of the
 * planet most of the game, the one that's winning a third of it by the end.
 */
const DOM = { share: [0, 0, 0.6, 0.5, 0.45], min: 0.2, hold: 180 };
/** Seconds before a missile (or a nuclear one, ×1.6) lands that its roar is heard diving in (sound only). */
const MISSILE_WARN = 1.3;
/** A Missile aimed at a spot with a rival robot or vehicle on the ground within this many tiles is its target: aimed where it stands at launch, no homing (missileBotAt). */
const MISSILE_LOCK = 0.9;
const SORTIE_ARMOR = 0.25;
/*
 * Taking a Command Base or a Keep (the owner's call, Dec 14 2026: in a three-way game a rival's big blob walked into
 * another colony's base and took it in moments; knockout blows should be harder). Beaten to 0 armor it isn't taken at
 * once: its capture clock (b.sg on, b.sgT s of `lander` or `keep` s, b.sgBy whose) fills while its owner's foes' armed
 * robots stand within `reach` tiles of its walls with none of its owner's side's armed robots there (siegeSide; of two
 * foes there, the one with more holds it). Its owner's armed robots there too: contested, the clock stops. Nobody, or
 * its armor mended above 0: the clock runs back `decay` times as fast, and empty, it's off. While a foe holds it the
 * armor stays at 0 (no repair takes) and attackers hold their fire and stand by its walls (strikeBuilding). A new foe
 * taking over starts the clock from nothing. Full: captureBuilding. Its owner hears at the start and with `warn` s
 * left; the side taking it at the start. (`lander` 15 s: the three-way bench ended as many games as before, 10 of 12,
 * with a knockout 34 s after the band arrived instead of 16; 25 s left 4 of 12 to the time limit.)
 */
const SIEGE = { lander: 15, keep: 15, reach: 3, decay: 1, warn: 10 };
const SORTIE_REACH = 6.5; // guards out on a sortie fight enemies within this of their garrison
// A guard out on a sortie gives up a foe that is more than this many tiles from the fort (or the building) it defends.
const SORTIE_LEASH = 9;
// Area defence (garrisonDefense): a fort with nobody at its own walls sends guards to a building of its owner's that
// enemy warbots are shooting at within AREA_DEFENCE tiles; they come home once it has been quiet AREA_QUIET seconds.
const AREA_DEFENCE = 14, AREA_QUIET = 6;
const DEFAULT_SIZE = { versus: 1, colony: 3, horde: 2 }; // (Horde: Large, HORDE.size)
const DEFAULT_ROUGH = 2;
const DEFAULT_RICH = 2;

// Resource nodes that sit on ground tiles. Energy crops are planted by a Bio Farm on fertile soil;
// oil seeps are pumped by an Oil Pump built on top of one.
const R_NONE = 0, R_STALK = 1, R_BOULDER = 2, R_ORE = 3, R_CRYSTAL = 4, R_CROP = 5, R_OIL = 6, R_URANIUM = 7, R_VEIN = 8, R_TITANIUM = 9;
const SKY_RICH = [R_ORE, R_CRYSTAL, R_STALK, R_BOULDER]; // the deposits SKY_RES_MUL makes richer on Sky islands' mesas
const RES = {
  [R_STALK]:   { key: 'stalk',   name: 'Stalk grove',     good: 'fiber',   amount: 3, harvest: 2.5 },
  [R_BOULDER]: { key: 'boulder', name: 'Boulder',         good: 'stone',   amount: 8, harvest: 3 },
  [R_ORE]:     { key: 'ore',     name: 'Ore vein',        good: 'ore',     amount: 24, harvest: 3.5 },
  [R_CRYSTAL]: { key: 'crystal', name: 'Crystal cluster', good: 'crystal', amount: 12, harvest: 3.5 },
  [R_CROP]:    { key: 'crop',    name: 'Energy crop',     good: 'fuel',    amount: 1, harvest: 2.5 },
  [R_OIL]:     { key: 'oil',     name: 'Oil seep',        good: 'crude',   amount: 16, harvest: 0 },
  [R_URANIUM]: { key: 'uranium', name: 'Uranium deposit', good: 'uranium', amount: 4, harvest: 5 },
  // (The Hollow only: the Bloom's veins on the cavern floors, cut for Fiber by a Harvester. See VEIN.)
  [R_VEIN]:    { key: 'vein',    name: 'Bloom vein',      good: 'fiber',   amount: 4, harvest: 3 },
  // (Only with Titanium switched on: a few rich spots, dug slowly by an Ore Mine. Where they go: TITANIUM.)
  [R_TITANIUM]: { key: 'titanium', name: 'Titanium deposit', good: 'titanium', amount: 80, harvest: 20 },
};

/**
 * Deposits get richer away from the bases: boulders, ore, crystal and oil hold up to 1 + FRONTIER_RICH
 * times as much out in the middle of the map, starting RICH_FROM tiles from a base. A node holding
 * RICH_MARK times its usual amount shows as a rich deposit.
 */
const FRONTIER_RICH = 1.2;
const RICH_FROM = 10;
const RICH_MARK = 1.4;
const RICH_TYPES = [R_BOULDER, R_ORE, R_CRYSTAL, R_OIL];

const GOODS = ['fiber', 'stone', 'ore', 'crystal', 'alloy', 'chip', 'crude', 'fuel', 'cement', 'asphalt', 'ammo', 'warhead', 'uranium', 'fissile',
  'titanium', 'plate', 'mparts']; // (these three last, always: they are only in games with Titanium on, ADV_GOODS)
const GOOD = {
  fiber:   { name: 'Fiber',   color: '#3fd8a6', desc: 'Cut from stalk groves. Used for building and as smelter fuel.' },
  stone:   { name: 'Stone',   color: '#c9c1b4', desc: 'Broken from boulders. A Cement Works turns it into Cement (2 per Stone), and new Cement Works are built from it.' },
  ore:     { name: 'Ore',     color: '#ff8a3d', desc: 'Dug from ore veins. Smelted into Alloy.' },
  crystal: { name: 'Crystal', color: '#b98cff', desc: 'Tapped from crystal clusters. Makes Chips and turret ammo.' },
  alloy:   { name: 'Alloy',   color: '#8ec3e6', desc: 'Smelted metal for advanced buildings, chips and bots.' },
  chip:    { name: 'Chip',    color: '#c8f05a', desc: 'Made at a Chip Fab from Crystal and Alloy. Needed for every new bot.' },
  crude:   { name: 'Crude',   color: '#b08a6e', desc: 'Crude oil from an Oil Pump. A Refinery turns it into Fuel. A liquid: Tankers, pipelines and a Freight Train\'s Tank Car move it.' },
  fuel:    { name: 'Fuel',    color: '#ff5c8a', desc: 'Energy for Fuel Stations, Generators and every truck. Grown at a Bio Farm or refined from Crude. A liquid: Tankers, pipelines and a Freight Train\'s Tank Car move it.' },
  cement:  { name: 'Cement',  color: '#a9b4c2', desc: 'The main building material, made from Stone at a Cement Works (2 per Stone). Builds nearly everything and paves roads: 1 Cement for 5 tiles.' },
  asphalt: { name: 'Asphalt', color: '#6b7280', desc: 'Made from Crude and Cement. A Roadworks upgrades roads with it to asphalt, the fastest surface.' },
  ammo:    { name: 'Ammo',    color: '#e8c39e', desc: 'Made at an Ammo Plant. Warbots reload it in your Command Base and Outposts.' },
  warhead: { name: 'Missile', color: '#ffcf4a', desc: 'Built at a Missile Factory from Alloy, Chips and Fuel. Workers load them into Missile Silos, which fire them at rival buildings.' },
  uranium: { name: 'Uranium', color: '#9dff3a', desc: 'Scarce radioactive ore (Nuclear race only). Ore Mines dig it from the few deposits on the planet; a Nuclear Reactor enriches it.' },
  fissile: { name: 'Enriched Uranium', color: '#e6ff4a', desc: 'Made from 2 Uranium at a Nuclear Reactor. A Nuclear Silo needs 6 to build a nuclear missile. On Blackrock, a Warhead Bunker needs 3 to build a Warhead Hauler.' },
  titanium: { name: 'Titanium', color: '#dfe6f2', desc: 'A rare metal. Ore Mines dig it from a few rich deposits far from the bases. A Plate Mill makes Plate from it, and a Machine Shop makes Machine Parts.' },
  plate:   { name: 'Plate',   color: '#6f9bff', desc: 'Armor for warbots, made at a Plate Mill from Alloy and Titanium. It absorbs the first 6 damage, then it is used up.' },
  mparts:  { name: 'Machine Parts', color: '#e2b04a', desc: 'Made at a Machine Shop from Chips and Titanium. A mine or factory fitted with them runs without a Worker; one lasts 5 minutes.' },
};
/** A good's name for n of it: "5 Chips" (Chip is the one counted good; the rest read "5 Ore", "5 Alloy"). */
function goodN(g, n) { return GOOD[g].name + (g === 'chip' && n !== 1 ? 's' : ''); }

/** Goods that only matter when there is a rival (hidden in Colony mode), and in a Nuclear race. */
const WAR_GOODS = ['ammo', 'warhead'];
const NUKE_GOODS = ['uranium', 'fissile'];
/**
 * The goods of the Titanium switch (a game setting, off unless picked: advOn in js/world.js). With it off they are in no
 * list, count or save: BASE_GOODS is then every good there is (liveGoods).
 */
const ADV_GOODS = ['titanium', 'plate', 'mparts'];
const BASE_GOODS = GOODS.filter((g) => !ADV_GOODS.includes(g));
const ADV_PEACE = GOODS.filter((g) => g !== 'plate'); // (Titanium on, but no warbots to wear any)
/** The hour its two buildings open, in seconds of a free-play game (as Arrival City has one: advOpen). */
const ADV = { at: 720 };
/**
 * Titanium on the map (tiPlace, js/titanium.js). Every side has its own spot, one tile, `own.share` of the way to the
 * rival and at least `own.near` nearer to it than to anyone; and sets of middle spots, two tiles each, as near to one
 * side as to another (`mid.even`: how far the two nearest walks may differ). `own.walk` and `mid.sets` go by map size
 * (Small to Planetary); a set is one spot for each side. Spots keep `ore` tiles from any Ore, `oreTight` on crowded maps
 * (a Mine in reach of both would dig only one of them). A Mine finds room within `mine` tiles, an Outpost within `post`.
 * The Resources setting changes none of it, as for Uranium. (`amount` was 240, two hours of digging: too much, the owner, Dec 31 2026.) `rest`: the Titanium in store at which Mines leave it and
 * dig what Ore they reach. `owe`: how much less than the others a factory can have had and still be owed it (tiHad).
 * `world`: Ithaca I (tiWorld), where nothing is alike. A colony's own is about `walk` tiles' walk from home, or `share` of
 * the way to a rival it can walk to, but at least `least` (`far` as the crow flies), and best `clear` times as far for
 * the rival; `even`: how far apart the two walks may be (the first there is ground for, else as even as it allows).
 * `spots` more for the taking, `apart` tiles from each other: `between` of them on the land that joins the two homes, if
 * one does (`ground`: how even the walks there are; at least `home` tiles further than a colony's own), the others over
 * the sea (`lean`: how much further one of them may be for one colony; together they favor neither).
 */
const TITANIUM = {
  own: { tiles: 1, amount: 80, walk: [11, 15, 20, 25, 38, 55], share: 0.36, near: 0.25 },
  mid: { tiles: 2, amount: 80, sets: [0, 1, 1, 2, 2, 3], even: 0.125, apart: 9 },
  ore: 9, oreTight: 5, mine: 4, post: 6, rest: 40, owe: 8,
  world: { walk: 30, share: 0.55, least: 20, far: 16, clear: 1.6, even: [0.06, 0.12], ground: 0.15, spots: 3, between: 1, apart: 22, home: 3, lean: 0.35 },
};
/**
 * Plate, the armor (js/plate.js). On a robot it takes the first `hp` damage (Skirmisher: `hpOf`), then it's gone. `who`
 * wears it; put on in `at` (a Command Base, a Depot, a Barracks), never within `foe` tiles of an enemy, within `calm` s
 * of a hit, or more than `far` tiles away. A Barracks asks for one for each bare robot, `barracks` at most. `away`: the
 * share of an army that may be off for it at once (its commander doesn't wait). `pow`: what a point of it counts for in
 * weighing a fight, against a point of health. `rival`: a rival's stock limit at its Mill.
 */
const PLATE = {
  hp: 6, hpOf: {}, who: ['warbot', 'bulwark', 'torch', 'skirmisher', 'arccaster', 'railgunner'], at: ['lander', 'depot', 'barracks'],
  foe: 9, calm: 8, far: 25, barracks: 12, away: 0.5, pow: 0.4, rival: 10,
};
/**
 * The Ironback (js/juggernaut.js; called the Juggernaut for its first hours, Dec 30 2026: its key, files and pictures keep that name, so saves load). `most` a colony, each filling `places` under the robot limit; `ti` Titanium for each
 * round of parts (BOTS parts), at most `load` waiting at the Foundry. gun: the turret's (reach, `min` closest, s between
 * shots, damage, `splash` of it to enemies within `blast` tiles, `harrow` of it to a Harrow, `turn` radians/s; to a building, a gun or fort, a Wall,
 * within `bldReach`; drawn as `shells` red shells, a pair every `gap` s, `fly` tiles a second). side: the four light guns (`at` from the hull's front, each covering `arc` either way: none behind).
 * turn: the hull's, radians/s; `stand`: further round than this it stands to turn. climb: s a level, `takes` times the
 * damage meanwhile, `seen` tiles off an enemy hears of it. plate: pieces carried, given within `hand` tiles. by: how near a
 * building it reloads and is repaired. guard, home: with no order it keeps `home` tiles off its Command Base and goes for enemies within `guard`.
 * worth: robots a rival counts one as. rival: one of theirs from `at` s, with `army` robots, `keep` Alloy and `chip` Chips in store; its Plate Mill rests for one only with `plate` Plate in store.
 */
/**
 * The Earthshaker and what it is made from (js/deep.js). `most` a colony, filling `places` under the robot limit; `r` its body;
 * `small`: what small arms do of their damage; `flame`: how many times a Torch's; `missile`: what a Missile does. A blow every `every` seconds: `bite` to a robot (`harrow`
 * times that to a Harrow), `smash` to a building, `wall` seconds after a Wall. The slam: `min` enemy robots (or `any` robots and buildings)
 * within r, `rear` seconds with its fists up; `hard`: how much of it a Command Base, a Keep or a megastructure takes. `breach`: what a Wall
 * in its way counts for in its route, of what it does for a warbot. The Core Works: `parts` and `secs` for one. `slow`: a truck's speed with a core aboard.
 */
const SHAKER = {
  most: 1, places: 6, r: 0.8, small: 0.35, flame: 3, missile: 45, every: 2.5, bite: 10, harrow: 2, smash: 14, wall: 0.9, reach: 2.1, bld: 1.9,
  slam: { r: 3, ahead: 1.2, min: 2, any: 4, every: 10, rear: 1.1, after: 0.5, dmg: 6, stun: 3, bld: 25, hard: 0.4 },
  turn: 0.8, stand: 0.7, worth: 12, breach: 0.2, parts: { alloy: 40, chip: 20 }, secs: 240, slow: 0.55, cores: 8,
};
const JUGG = {
  most: 2, places: 4, ti: 2, load: 6,
  gun: { range: 5, min: 1.1, reload: 4, dmg: 10, blast: 0.8, splash: 0.35, harrow: 0.75, turn: 0.8, bld: 14, fort: 18, wall: 12, bldReach: 4.5, shells: 4, gap: 0.42, fly: 14 },
  side: { range: 1.9, reload: 0.9, dmg: 1, at: [0.6, -0.6, 1.5, -1.5], arc: 0.8 },
  turn: 0.8, stand: 0.7, climb: { secs: 10, takes: 1.5, seen: 9, path: 14 }, plate: 16, hand: 2.6, by: 2.6, guard: 6, home: 2.5, lure: 8, worth: 8,
  rival: { at: 1200, army: 12, keep: 4, chip: 1, plate: 8, join: 45 },
};
/**
 * Machine Parts (js/parts.js): a building of a kind in `types` fitted with them runs with no Worker. One lasts `life`
 * seconds; a building keeps the one in use and `spare` more. At most `most` buildings of a colony at once; another one is
 * taken on only with `start` in store, or `share` of the buildings running if that is more. `reserve`: a Worker kept back
 * for every so many of them when robots are recycled. `say`: seconds between two warnings that they have run out. Never
 * the Bot Foundry: with no Workers left, nobody could make one.
 */
const PARTS = {
  life: 300, spare: 2, most: 12, start: 4, share: 0.5, reserve: 4, say: 180,
  types: ['harvester', 'quarry', 'mine', 'tap', 'pump', 'refinery', 'smelter', 'fab', 'kiln', 'tarworks', 'armory'],
};
/**
 * The Nuclear race (an optional Versus setting): a little uranium is sprinkled over the planet,
 * URANIUM_DEPOSITS deposits on each side, out towards the middle. A Nuclear Reactor enriches it and a
 * Nuclear Silo builds a nuclear missile from NUKE.parts (6 Enriched Uranium = 12 Uranium), which flies
 * for NUKE.flight seconds (the target gets that long as a warning) and wipes out everything within
 * NUKE.radius tiles. The ground there stays scorched (no building or roads) for NUKE.scorch seconds.
 * A Command Base in the blast is left with almost no armor and no garrison, ready to be captured.
 */
const URANIUM_DEPOSITS = 6;
const NUKE_LAUNCH = 10; // (looks only) the missile waits in its Silo, warning lights flashing, until this many seconds before impact, then climbs away
const NUKE = { parts: { fissile: 6, alloy: 4, chip: 2 }, assemble: 60, range: 40, flight: 30, radius: 6, scorch: 240, direct: 2 }; // direct: a Command Base this near the impact is destroyed
/** What a Nuclear Silo needs for its next bomb: a missile's parts, or on Blackrock the Warhead Hauler's. */
function nukeParts() { return S && S.brock ? BTRUCK.parts : NUKE.parts; }
const EVAC_MARGIN = 1.5; // an evacuation clears this much beyond the blast radius
/*
 * Radiation (the owner's design, Nov 2026). A nuclear blast's fallout (RAD.nuke, a tile past its blast) and a Nuclear
 * Reactor destroyed by a foe (RAD.reactor; dismantled, moved or wrecked by its own side, it shuts down safely) leave a
 * radiation zone: a circle `r` tiles round where it struck that shrinks steadily to nothing over `life` s (S.rads). In it:
 * robots out in the open lose `hurt` of their full health a second at its middle, `edge` of that at its rim (indoors and
 * in the air they're safe); every building there works `work` as fast (factories, gatherers, Bot Foundries, sites going
 * up); robots that don't fight route round it (`path` more for every tile of it they'd cross) and take no work in it
 * (gathering, paving) unless sent there; nothing new is built in it. A Shield Dome that stops a nuke stops its fallout
 * with it; fallout already on the ground is not kept out by one. A breached Reactor is left a ruin (S.ruins) with a broken
 * stack, smoking and, at night, glowing green and blue into the sky for `glow` s; then it is a cold wreck.
 */
const RAD = { reactor: { r: 4, life: 300 }, nuke: { r: 7, life: 330 }, bomb: { r: 4, life: 120 }, hurt: 0.02, edge: 0.5, work: 0.5, path: 10, glow: 300, ruins: 12, max: 24 };

/*
 * Megastructures (the Megastructures setting on game setup, on by default; missions keep their own: megaOn). Late-game,
 * one per colony, slow to build and seen by everyone.
 *
 * The Lance of Corvane (BDEFS.lance): a 3 x 3 gun pit, a long barrel on a slow turntable. Aim it (its panel, then a
 * spot anywhere) and it charges for `charge` s, then fires a beam in a straight line from the gun through that spot to
 * the map's edge. Its core is `width` tiles wide: every building whose footprint touches it is wrecked (a Command Base or
 * Keep drops to its Missile floor), every robot in it dies, whosever it is, Walls are breached. Either side of the core
 * runs a scorched edge `edge` tiles wide: buildings touching it (and none of the core) lose `edgeDmg` of their full
 * armor, robots in it `edgeDmg` of their full health, but the edge alone never destroys anything (it leaves at least 1,
 * and a Command Base or Keep no lower than its Missile floor); water boils to steam, and a scorched
 * trench is carved (S.cuts; drawn fading away over LANCE.fade s once cool; on War scars the ground under it burns to ash and the animals there die). It fires
 * only with power: at least `gens` Generators with Fuel within `reach` tiles of it, burning a Fuel every `genFuel` s
 * each while it charges, or a Nuclear Reactor there with `uranium` Uranium (or an Enriched Uranium) in it, taken as the charge starts. While it
 * charges its colony's lights dim and its factories work `slow` slower; wreck its power and the charge is lost. A dust
 * storm holds the shot (it waits, charged, until the storm blows over). `reload` s after a shot it can charge again. On
 * Reactor power a charge takes `reactorCharge` s and the reload `reactorReload` s (Generators: `charge` and `reload`).
 * With both in reach it uses the Generators unless its owner has switched on Use Reactor (b.lUseR, an order). A
 * Shield Dome on the line takes the whole shot and drops. Charging draws the Murmur (chargeWorth). Not in the Hollow
 * (no line of fire under the cavern roof); allowed on Argos.
 *
 * The Shield Dome (BDEFS.dome): a 2 x 2 emitter raising a dome `radius` tiles round its middle that stops what falls on
 * it from outside (domeCatch): Missiles, nuclear missiles, bombs and napalm, Ringfall, Mortar shells fired
 * from outside, rival Mass Driver canisters, rock from the Hollow's tremors, and a Lance shot. Robots walk in and guns
 * fire through. It has `max` strength; each hit costs `cost` of it (a Lance shot all of it; a nuclear missile blows the emitter apart, everything under it saved); left
 * unhit for `quiet` s it recharges `regen` a second; at 0 it drops for `down` s and comes back at `back`. While up it
 * burns a Crystal every `crystal` s (Haulers bring them, `cap` at most) and needs a Generator with Fuel within `reach`
 * tiles: without either it's down. Its owner can turn it off (setPaused; down, no Crystal burnt); turned back on it
 * takes `warm` s to come up (b.dWarm), as long as a nuke's flight, so it can't be flicked on when a launch is seen.
 */
/*
 * Arrival City (BDEFS.city): a 4 x 4 square of four panel apartment blocks round a green, with a tram stop, built for
 * colonists who never came (the owner's look A, Nov 2026; its look since Nov 21, Four Blocks round a Square). It opens `at` s into a free-play game (a mission that teaches it: at once).
 * Every factory, gatherer, Oil Pump and Bot Foundry of its owner's within `reach` tiles of its middle works `boost`
 * faster, and Workers build that much faster there (cityBoost). It holds `land` tiles of land round its middle as an
 * Outpost does (a military claim), and in Domination every tile of that ring counts twice (cityLand). Its lights burn a
 * Fuel every `fuel` s at night only (Tankers bring it, `fuelCap` at most); out of Fuel at night it goes dark and its
 * boost falls to `dark` of itself. It can never be destroyed: whatever hits it (warbots, Missiles, bombs, shells, a nuke,
 * a Lance shot) knocks it down to 0 at most, and then it is knocked out like any megastructure (MEGA, b.mDown; b.cDown
 * while it's dark): its bonus stops and its windows go dark, and whoever holds it takes it (land, bonus and all). It
 * has no Demolish it. Not on Argos (the moon was never meant to be lived on). One per colony; it stores nothing.
 */
const CITY = { at: 720, reach: 8, boost: 0.2, land: 6, fuel: 60, dark: 0.5 };
/*
 * Seizing megastructures (the owner's call, Nov 24 2026). Robots that beat a megastructure to 0 armor don't wreck it:
 * it is knocked out (b.mDown): dark, its charge lost, no use to anyone, its owner's on paper only (b.owner kept), and its
 * owner's Workers can't repair it. Armed robots of one side (a colony and its team) within `reach` tiles of its walls,
 * with no foe's armed robots that close, fill its seize clock (b.mCap of `cap` s, b.mBy whose); contested, the clock
 * stops; left alone, it runs back `decay` times as fast. Full, it's theirs (its old owner retakes it the same way). Seized
 * it stands at `armor` of its armor, switched off (b.mOff): its new owner's Haulers bring `fee` of its build cost
 * (b.mNeed, what's still owed), then a Worker brings it online, mending it up to `online` of its armor. Anything it was
 * charging starts again; its stage (a Deep Core's depth, an Engine's stage) is kept. A colony that orders an enemy one
 * wrecked (Demolish it on its panel, ORDERS.megaWreck: b.mWreck, a bit per colony) shoots it on past 0: `wreck` of its
 * armor more and it is destroyed, `salvage` of its build cost spilling out in crates with what was inside. Missiles,
 * nukes, bombs, napalm and the Lance's shot destroy one as before (Arrival City: never destroyed).
 */
const MEGA = { cap: 40, reach: 3, decay: 1, armor: 0.25, fee: 0.25, online: 0.5, wreck: 0.5, salvage: 0.25 };
/*
 * Moving a megastructure (the owner, Dec 10 2026: "it can be slow and take a while, but sometimes it's necessary").
 * Move on a finished one's panel puts a free site of its kind where its placement rules allow (one per colony doesn't
 * count the one being moved: MOVE_OF), which Workers put together in `time` times its build time. Meanwhile the old one
 * is packed up (megaPacked): shut down, doing no work (no shot, no shield, no bonus, no climber, no depth, no stage),
 * still standing, still holding its land, and open to attack. Done, the new one takes over what it had built up
 * (MEGA_MOVE_KEEPS: a Deep Core's depth, an Engine's stage, the Carrier's drops, the reloads, the Dome's strength,
 * stock) and the old one comes down; nothing is lost and nothing gained. What belongs to the ground stays there: an
 * Engine's circle grows out again from its new spot (the land it changed stays changed), a Reservoir fills the basin by
 * its new spot from dry (the water it made stays), a Leveller's hill or ridge is called off. Not while it is knocked
 * out or offline, nor while the Lance or the Ray charges, the Uplink transmits or a climber is on the Lift's cable.
 */
const MEGA_MOVE = { time: 1.5 };
/*
 * The Orbital Lift (BDEFS.lift; the owner's look A, the Beacon Cable, Nov 2026): a 3 x 3 anchor pad with a cable up to
 * its colony's Carrier in orbit. As it is placed, R turns its fall line (b.lfDir, one of 8 directions: LIFT_DIRS): a
 * straight line from the anchor, half the map's width long (liftLen: Small 15 tiles .. Huge 30), that must fit on the map
 * and cross no other colony's land, Trade Post or neutral Uplink (liftLineWhy). Its panel calls a climber down with one
 * of four loads (LIFT.drops): it takes `climb` s and unloads at the anchor (robots step out; goods wait there for
 * Haulers), and every colony hears it start down. Then `cooldown` s from that landing to the next call; the first is
 * ready when it's finished. The Carrier holds `reserve` drops (b.lfRes): each call uses one. Restock the Carrier: the
 * goods ticked on its panel (b.lfSend {good: the reserve kept home}, up to `goods` of them: made goods or Crystal) come
 * by Hauler (and Tanker), and by conveyor from buildings touching the pad; at `load` goods a climber goes up (`climb` s;
 * never while one is coming down; it doesn't touch the cooldown). Each full climb up puts a drop back (up to `reserve`)
 * and makes the next drop `boost` bigger again (b.lfBoost, up to `boostMax` restocks: double). Every climb burns `fuel`
 * Fuel from a Generator within `reach` tiles; without it the climber waits; a solar flare stops it where it is. A climb
 * draws the Murmur at night like a working Generator. Below `weak` of its armor the cable sways and its line flashes red
 * for whoever has land or robots on it. Destroyed by a foe (not dismantled, not by its own side) it falls (liftFall):
 * `creak` s of creaking, then the cable comes down along its line from the anchor out at `sweep` tiles a second (on Argos
 * `lunar` of that): every building on it takes `crush` (a Keep is left at half, a Command Base at its Missile floor,
 * another megastructure badly hurt but standing), robots on it are destroyed and those beside it take `side`; Walls,
 * roads, track and pylons on it are broken; aircraft aren't hit. The line stays as cable wreckage (scrap of kind 4, b.cb:
 * liftWreckAt) for good: robots cross it at `slow` speed and nothing is built on it until Haulers cut it up, `cut`
 * Alloy a tile. One per colony. Not in the Hollow (the roof); on Argos the fall is slow.
 */
const LIFT = { climb: 45, cooldown: 360, reserve: 6, load: 30, goods: 3, sendReserve: 20, sendStep: 10, sendMax: 200, boost: 0.5, boostMax: 2,
  reach: 4, fuel: 2, weak: 0.3, creak: 5, sweep: 4, lunar: 0.5, crush: 30, side: 3, slow: 0.5, cut: 1, sparks: 60, feed: 1,
  drops: {
    security: { name: 'Security detail', bots: { warbot: 6, bulwark: 2 } },
    crew: { name: 'Work crew', bots: { worker: 6, truck: 2 } },
    alloy: { name: 'Alloy', goods: { alloy: 30 } },
    chips: { name: 'Chips', goods: { chip: 18 } },
  } };
/** The 8 directions a Lift's fall line can take (b.lfDir 0..7: east, then clockwise on the map: south-east, south, ...). */
const LIFT_DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const LIFT_DIR_NAMES = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
/** What a Lift can send up: the made goods and Crystal. */
const LIFT_GOODS = ['crystal', 'alloy', 'chip', 'fuel', 'cement', 'asphalt', 'ammo', 'warhead', 'fissile'];
/*
 * The Great Uplink (BDEFS.gup; the owner's look A, the Dish Array, Nov 2026): a 3 x 3 dish array built to talk to home,
 * and a second way to win. Only in a game with the Great Uplink win on (a game-setup switch beside Victory, off by
 * default; it works alongside whichever Victory was picked) and Megastructures on; never in Colony games or the Hollow
 * (no sky): gupWinOn. Its panel's Begin transmission opens `at` s into a game (at once in a mission that teaches it) and
 * needs `gens` Generators with Fuel within `reach` tiles of its square, each burning a Fuel every `genFuel` s while it
 * transmits; or a Nuclear Reactor and `rGens` Generator there, the Reactor burning a Uranium every `uEvery` s of
 * transmission (two for a whole one; an Enriched Uranium counts as two), taken as each stretch begins. With both, the
 * Generators (the Uranium is kept). Its panel's Stand down ends a transmission: its progress is lost. `hold` s of transmission make contact, and that colony (and its team) wins (S.endHow 'contact'). An armed
 * warbot of another colony within `jam` tiles of its square jams it; jammed or unpowered, the clock stops and runs back
 * at `back` speed (down to 0). Destroyed, the transmission is lost: a rebuilt one starts from 0. While it transmits every
 * colony sees a banner in the sender's colour and a ping on the map; alerts when it starts, at half, at 2 minutes and at
 * 30 s left (`alerts`). Its signal pulses every `pulse` s (looks and sound only). In the last `echo` s the Murmur repeat the pulse back (the sound). It draws the Murmur like a
 * working Generator while it transmits. One per colony; two colonies may transmit at once, and the first to finish wins.
 */
const GUP = { at: 1500, hold: 480, gens: 3, reach: 4, genFuel: 30, rGens: 1, uEvery: 240, jam: 3, back: 0.5, alerts: [240, 120, 30], echo: 20, pulse: 2.4 };
/*
 * The Mandate Array (BDEFS.mandate; IDEAS.md "The Mandate Array", the owner's call, Dec 17 2026): a 3 x 3 array that
 * forges a rival colony's command authority. Accord robots obey whichever authority their command channel carries; the
 * Array outshouts the rival's Command Base on its own channel until the colony accepts it. Megastructures on, one per
 * colony, opens `at` s into a free-play game (at once in a mission that teaches it). Its panel picks a target: a foe's
 * colony still in, not the Murmur, not held by anyone, not freed in the last `immune` s (S.hjImm).
 * The lock: `lock` s of lock time (b.mdT), while it has power (`gens` Generators with Fuel within `reach` tiles of its
 * square, each burning a Fuel every `genFuel` s) and its upkeep (below). The target's Disruptor Towers within `dis` tiles
 * of its Command Base scramble it: each takes `disSlow` off the lock's speed, `disMost` at most. A foe's armed warbot
 * within `jam` tiles of its square jams it; jammed, unpowered or starved its clock stops and runs back at `back` speed.
 * Every colony sees the lock (a beam from the Array to the target's Command Base) and the target hears it begin, at
 * each of `alerts` s left, and when it's taken.
 * Taken (mandateTake): the colony is held (S.hj[target] = the Array's owner, S.hjA[target] = the Array's id): it is on
 * its holder's side (foes and teamOf in world.js read S.hj) and its computer runs its economy and base as ever, but its
 * army answers to the holder: every robot of its army (isArmy, its garrisons too) is handed over (u.owner = the
 * holder, u.hjFrom = the colony), and each one its Foundry makes after. A person's colony keeps its robots (the fair
 * rule for multiplayer): it is only forced onto the holder's side, and breaks free by standing its armed robots within
 * `jam` tiles of the Array for `slip` s in all (b.mdSlip; it runs back at `back` speed while none are there).
 * Holding costs: the Generators burn on, and the upkeep runs (MANDATE_COST: Crystal and Chips a minute from storage,
 * while locking `lock`, while holding `hold`, the hold's growing `grow` for every `growEvery` s held, `growMost` times at
 * most: b.mdAcc the part-taken goods). With `lowWarn` s of upkeep left in storage its owner is warned; with none for
 * `starve` s (b.mdStarve) the hold breaks.
 * Breaking free (mandateFree): the Array destroyed, knocked out, offline, packed up to move, seized, out of power or upkeep
 * for `starve` s, its owner out, or the colony's own robots slipping it: the colony is a foe again, its handed-over
 * robots go back to it wherever they stand (and turn on whoever is near), and no Array can lock onto it for `immune` s.
 * Its own Array, when a colony is taken, drops what it was locking and frees what it held (no chains of holds).
 * Victory: a colony whose every rival still in is its own team or held by it for `settle` s wins (S.endHow 'mandate');
 * `settleP` s when a person's colony is among them (time to march to the Array and slip it). Rivals from level `ai` up
 * build it ('sovereign': Sovereign alone, the owner's call of Dec 18 2026, benched that day and left off, '': it cost
 * Sovereign's armies more than it won (IDEAS.md); true: from Warlord, as the bench's BENCH_MANDATE=1), `aiAt` s into a game, and lock onto their rival (rivalOf: Sovereign's land leader in a free-for-all, the
 * opponent in a 1v1) with `aiGuard` armed warbots by the Array, a gun or two beside it (`aiGuns`); a colony locked onto
 * (and its team) marches to jam it either way (aiMandate, IDEAS.md "The Mandate Array").
 */
const MANDATE = { at: 1200, lock: 210, reach: 4, gens: 2, genFuel: 30, jam: 3, back: 0.5, dis: 6, disSlow: 0.15, disMost: 0.45,
  grow: 0.25, growEvery: 300, growMost: 3, starve: 30, lowWarn: 120, settle: 120, settleP: 300, immune: 300, slip: 30, alerts: [120, 60, 20], aiAt: 1500, aiGuard: 6, aiGuns: 2, ai: '' };
/** The Mandate Array's upkeep, goods a minute from storage: while it locks, and while it holds a colony (before `grow`). */
const MANDATE_COST = { lock: { crystal: 3, chip: 1 }, hold: { crystal: 4, chip: 2 } };
/** What answers, on the end screen of a game won by contact (the owner's answer (c), Nov 2026: Earth's fate stays open). */
const GUP_ANSWER = 'Signal acknowledged. Source unidentified. Further instructions to follow.';
/*
 * The Sundering Ray (BDEFS.sunder; the owner's look B, the Piston Battery, Nov 2026; drawn on the sheet as the "Seismic
 * Lance", renamed so it doesn't share the Lance of Corvane's name): a phased array. Three great hydraulic rams in a long
 * concrete block round its bore tower over a deep shot hole, and a row of ram plates set in the ground before it. It
 * winds up for `charge` s (`reactorCharge` on a Reactor), the rams pumping one after another, then fires: the bore
 * charge goes off and the plates slam in a timed ripple whose tiny delays steer the shock one way, a ray through the
 * earth. The ripple runs through the ground at `speed` tiles a second (between `travelMin` and `travelMax` s on the
 * way), caving in the Murmur's tunnels a tile either side of its path, and lands:
 *   Strike the Deep (on the Murmur; aimed anywhere, only with the Murmur on): in a `deep`-tile circle every tunnel caves
 *     in, every exit is collapsed and sealed (none opens there for `sealNights` nights: S.mur.seal), every nest loses
 *     `nestHit` of its full armor (never below 1) and sends no raid the next night (b.sQuiet), and a Sapper underground
 *     there dies. The nests live and the tunnels grow back as ever.
 *   Quake (on a colony; aimed within `range` tiles of its square): a ring shows on the ground for the last `warn` s of
 *     the wind-up, for everyone (the aim is fixed then). In a `quake`-tile circle buildings, whosever, lose `dmg` of
 *     their full armor but never drop below `floor` of it (a Command Base or Keep takes `baseDmg` of it); their
 *     foundations crack (b.crack): they work at `crackWork` speed until repaired to full. Roads and track crack (S.crk:
 *     robots on them move at `crackSpeed`) until a Worker mends them (`mend` s a patch of 3 x 3 tiles), Walls and Gates
 *     crack (they take `wallTakes` times the damage until repaired to full), robots there are stunned for `stun` s and
 *     take no damage; aircraft aren't touched. Any tunnels and exits there cave in too.
 * A Shield Dome doesn't stop it: it comes through the ground. Power, as the Lance of Corvane's: `gens` Generators with
 * Fuel within `reach` tiles (a Fuel every `genFuel` s each while it winds up) or a Nuclear Reactor there with `uranium`
 * Uranium (or an Enriched Uranium) a blow; lose the power and the blow is lost. `reload` s (`reactorReload`) after a
 * blow it can wind up again. Winding up draws the Murmur like the Lance's charge, and they hear every blow: the next
 * night every nest within `lure` tiles sends its packs at it first, `packMul` times bigger (Active; normal size on
 * Quiet: b.sLure). In the Hollow every blow also brings `rocks` rocks down from the roof inside its circle. Opens `at`
 * s into a free-play game (at once in a mission that teaches it). One per colony; everywhere, on Argos (no Murmur) a
 * Quake weapon only. Below ground (js/caves.js, quakeBelow) a Quake caves in every dug tunnel in its circle and brings a cave's roof down
 * within `fall` tiles of its middle. Its cracks on the ground show for `scar` s (S.sunders keeps the last `keep` blows).
 */
const SUNDER = { at: 1080, charge: 60, reactorCharge: 40, reload: 300, reactorReload: 240, gens: 2, reach: 4, genFuel: 30, uranium: 1,
  deep: 16, quake: 5, range: 30, warn: 20, dmg: 0.4, floor: 0.1, baseDmg: 0.2, stun: 4, crackWork: 0.5, crackSpeed: 0.5, wallTakes: 2,
  nestHit: 1 / 3, sealNights: 2, lure: 40, packMul: 1.5, speed: 10, travelMin: 1.5, travelMax: 6, mend: 4, rocks: 3, scar: 300, keep: 8, stroke: 0.55, fall: 3 };
/*
 * The Deep Core (BDEFS.deepcore; the owner's look A, the Headframe, Nov 21 2026): a 3 x 3 winding tower over a shaft that
 * goes deeper by itself while it has power, bringing up Ore, then Crystal, then a little Uranium, and never running dry.
 * It opens `at` s into a free-play game (a mission that teaches it: at once). Power: a Generator with Fuel within `reach`
 * tiles of its square (the Core burns a Fuel from it every `genFuel` s while it works), or a Nuclear Reactor there (no
 * Uranium used); without power it stops, output and depth both, but keeps the depth it has (b.dcT, s of powered work).
 * Its stage (b.dcStage): 1 at once, 2 from `stages[1]` s of depth, 3 from `stages[2]`; `out[stage - 1]` is what it brings
 * up a minute (Uranium 0.25: one every 4 minutes), into its own store, `cap` of each at most (full, that good stops);
 * Haulers carry it off. On Argos (`lunar`) no Crystal. Below `weak` of its armor it goes no deeper and brings up half.
 * The Murmur: it draws them each night like a working Generator; reaching stage 2 calls a raid for it the next night,
 * `call` times a night's pack (b.dcCall, the night b.dcCallN); stage 3 calls one with `breakers` Brutes more, and opens a
 * new exit within `exitR` tiles of it that night (for good, until caved in). In the Hollow (their home) every call is
 * `hollow` times as big. With the Murmur off a stage costs nothing. Destroyed, its stock and depth are lost; with the
 * Murmur on the open shaft becomes their exit (a burrow, e.shaft its colony's id) until a Worker of that colony caps it
 * (`capT` s of work, `capCement` Cement from storage), or warbots cave it in. It never counts against a rival's two
 * megastructures: any rival builds one once it is `aiAt` s in. One per colony.
 */
const DEEP = { at: 1200, reach: 4, genFuel: 60, stages: [0, 360, 960], out: [{ ore: 6 }, { ore: 8, crystal: 3 }, { ore: 10, crystal: 4, uranium: 0.25 }],
  cap: 30, weak: 0.5, call: 1.5, breakers: 2, exitR: 8, hollow: 2, capT: 20, capCement: 4, aiAt: 1200 };
/*
 * The Atmosphere Engine (BDEFS.atmos; the owner's look A, the Rain Tower, Nov 21 2026): a 4 x 4 cooling-tower shell that
 * slowly changes the weather and the land round it, finishing the Pathfinder's work. It opens `at` s into a free-play game
 * (a mission that teaches it: at once). Power: `gens` Generators with Fuel within `reach` tiles of its square, the Engine
 * taking a Fuel from each every `genFuel` s (b.aeFuel: s left of the Fuel it last took; b.aeGens their ids), or a Nuclear
 * Reactor there burning a Uranium every `uEvery` s (b.aeU). Without power it stops growing; what it changed stays.
 * Its stages (b.aeStage, from b.aeT, s of powered work: `stages`): 1 Calm, 2 Rain, 3 Green, 4 Garden, reaching `r` tiles
 * from its middle. Calm: no dust storm inside (bots at full speed). Rain: barren ground turns fertile (S.fert) and the
 * Bloom stops spreading (no tunnel is dug in). Green: crops there grow `crop` times as fast and the Bloom withers back a
 * tile every `wither` s (tunnels and Bloom veins). Garden: no Bloom, no Murmur exit, and groves seed themselves (one every
 * `seedEvery` s, `groves` at most). The land each stage reaches is marked in S.green (tile: 1 to 4, kept for good), spread
 * out from its foot at `spread` tiles a second. The circle is its owner's (and allies'): the calm in a dust storm and the
 * faster crops are theirs only (atmosOwnAt), the land changes for everyone in it (fertile soil, the Bloom held back).
 * From Rain, a foe's robots and vehicles on its ground move at `mud` speed (the mud: atmosMud), and while it has power
 * a foe's Torches can't burn the ground or leave fires in it (the rain puts them out: atmosRainAt).
 * The Murmur: they go for it first every night; each new stage, the next night `sappers[stage - 1]` Sappers dig in under it.
 * Destroyed: what is green stays green; its calm and its hold on the Bloom shrink back to nothing over `fade` s (S.aeFade).
 * Not on Argos (no air) nor in the Hollow (no sky). A rival's main project: the Steward's with Planetary events on, from
 * `aiAt` s; the Herald sends Torches to burn a foe's greening.
 */
const ATMOS = { at: 1200, reach: 4, gens: 2, genFuel: 60, uEvery: 360, r: [8, 12, 16, 20], stages: [0, 360, 960, 1680], spread: 0.25,
  crop: 1.25, wither: 60, seedEvery: 20, groves: 24, fade: 600, sappers: [0, 1, 2, 2], lure: 20, aiAt: 1260, burnEvery: 120, burnN: 2, mud: 0.5 };
const ATMOS_STAGE_NAMES = ['Calm', 'Rain', 'Green', 'Garden'];
/*
 * Terraforming, stage 5: the big projects and greening (the owner's picks from the stage 5 canvas, Nov 27 2026). Rules in
 * the stage 5 block of sim.js; interface and drawing in js/terraform5.js. Rivals never build either; they only meet the
 * lakes and the levelled ground (routes, zones and the sea follow: terrainChanged).
 *
 * RSV, the Reservoir (BDEFS.reservoir; concept A, Dew Towers: condensation, never ice from orbit): a 3 x 3 megastructure,
 * one per colony, that stands on the rim of a dry basin. The basin is found when it is placed (rsvBasin): the lowest
 * ground beside its square, a level or more below it, and all the ground at that level joined to it (4-way), `min` to
 * `max` tiles, closed in by higher ground, rock or water on every side (lower ground beside it: the water would run
 * out). Nothing may stand in it (a building, road, track, pipe or ramp) and none of it may be a rival's; what grows or
 * lies on it drowns. It opens `at` s into a free-play game. Power: `gens` Generators with Fuel within `reach` tiles of
 * its square, a Fuel every `genFuel` s from each while it works; without power it waits, the water it has made kept.
 * With `fill[k]` s of power the basin reaches stage k + 1 (puddling, half, full), when the deepest `frac[k]` of its tiles
 * (the farthest from its edge first) become the game's water, all of a stage at once (one terrainChanged a stage: the
 * Dam measured about 15 ms each); robots standing there step out onto the shore, ships keep to the water. The lake's
 * tiles are marked as the Graders' are (S.tfTiles), so a Water Pump's water runs along it as along a canal. The new
 * shore, `bank` tiles deep, is the Reservoir's banks (S.rsvBank, its owner + 1): wet ground, and every `soilEvery` s
 * `soilGain` soil richer, toward rich farmland (stage 2's soil layer: crops faster, the biome shift follows). The lake
 * takes Ports (navalOk), and ships sail it. No fishing. Destroyed, the lake stays; only the banks stop getting richer.
 * Not on Argos (no air to wring water from) nor in the Hollow.
 */
const RSV = { at: 1200, reach: 4, gens: 2, genFuel: 60, min: 20, max: 120, fill: [120, 300, 480], frac: [0.25, 0.6, 1], bank: 2, soilEvery: 15, soilGain: 16 };
const RSV_STAGE_NAMES = ['dry', 'puddling', 'half full', 'full'];
/*
 * LVL, the Leveller (BDEFS.leveller; concept A, the Bucket Wheel): a 3 x 3 megastructure, one per colony. Its owner aims
 * it at a hill or mesa (an order: levelAim) whose ground lies within `reach` tiles of its square: the hill is all the
 * ground joined to the tile picked that stands higher than the Leveller's own square, within that reach. With power (a
 * Generator with Fuel within `powReach` tiles, a Fuel every `genFuel` s) it cuts a level off a tile every `every` s, the
 * highest first and the nearest of those, never leaving a step steeper than a level (or than it already was: stage 1's
 * rule, so every cliff stays one a Ramp can climb; a ramp left leading nowhere goes), and puts `stone` Stone a level into
 * its STONE hopper (`cap` at most: full, it waits for the Haulers). The cut ground changes in batches of `batch` levels
 * (one terrainChanged a batch). Tiles with a building, road, track, pipe, ramp, resources or an earthwork on them, or a
 * rival's, are left standing. It opens `at` s into a free-play game. Not on Argos nor in the Hollow.
 * Its second mode, Raise a ridge (an order: levelRidge): a line dragged from its panel, 2 to `ridgeMost` tiles, each
 * beside the last, within `reach` of its square. Each unbroken run of the line rises `ridgeH` levels above its own ground,
 * a level less at its two ends; the ground beside a crest (up to `ridgeSide` tiles out) rises with it as a shoulder, so no
 * step is steeper than a level (stage 1's rule: the ends and the sides are steps a Ramp could climb). The line can't go on
 * a building, road, track, pipe, ramp, earthwork, resources, a rival's land, water, rock or neutral ground (it breaks
 * there); nor can a shoulder. With power it piles a level onto a tile every `ridgeEvery` s, the lowest ground first, each
 * level `ridgeStone` Stone taken from storage before it is piled (a Wall's way: no Hauler; it waits while there is none),
 * in batches of `batch` levels (one terrainChanged a batch). Robots on a tile as it rises step aside.
 */
const LVL = { at: 900, reach: 8, powReach: 4, genFuel: 60, every: 6, stone: 2, cap: 60, batch: 4, ridgeMost: 12, ridgeH: 2, ridgeSide: 2, ridgeEvery: 4, ridgeStone: 2 };
/*
 * GREEN, the greening meter ("Land made ready"): each colony's share of the map's open land that is green. Open land is
 * ground (not rock, a chasm, the void, lava, tidal flats or water) with nothing built or laid on it (no building, road,
 * track or ramp) and no deposit to dig (Ore, Crystal, Stone, Oil, Uranium): those count for no one. Green is any of:
 * a grove; ground the biome shift has moved, or an Atmosphere Engine has made Green; wet ground (a Water Pump's water, an
 * Engine's rain, the Reservoir's banks); improving or rich soil; ground the Graders or the Leveller have graded (S.tfTiles).
 * A green tile is the colony's that holds the land, else the grove's planter's or the banks' Reservoir's (in Colony, with no
 * rival, all of it is yours). Worked out every `every` ticks (once a second, and only when something green or graded is in
 * the game or a goal is set), from the layers as they are: a pass over the map, about as dear as Domination's.
 * The Colony goal "Made ready" (settings.greenWin): green `goal` of the open land and the colony wins (Keep playing goes on).
 */
const GREEN = { every: 30, goal: 0.6 };
/*
 * The Engine's Storm Front (the owner's approval, Nov 21 2026): from Rain its owner sets a storm down anywhere on the map
 * (an order: atmosStorm; b.aeStorm the tile it's centred on), `r` tiles round, while the Engine stands and has power (no
 * power: the storm is gone until it has again, in the same place). Not where it would reach the Engine's own circle (its
 * stage's full radius), nor centred in another Engine's circle; and nothing of it in any Engine's circle (the calm: two
 * Engines contest the sky). It can be set down again `cd` s after the last time. Under it, for the owner's foes: robots
 * and vehicles at `slow` speed, building sites go up at `build` speed, guns reach `range` as far. From Green, a foe's
 * crops under it stop growing (the drought: S.drought, tile: s under it) and after `drought` s wither (the soil stays).
 * At the Garden, every `boltEvery` s lightning strikes one of a foe's buildings under it (picked by the seed): `boltDmg`
 * of its armor, never below `boltFloor`. Destroyed, the storm ends at once. Everyone sees it.
 */
const STORM = { r: 5, slow: 0.6, build: 0.6, range: 0.75, cd: 60, drought: 180, boltEvery: 60, boltDmg: 0.15, boltFloor: 0.3 };
const LANCE = { charge: 90, reload: 240, reactorCharge: 45, reactorReload: 180, gens: 2, reach: 4, genFuel: 30, uranium: 2, slow: 1 / 3, width: 2, edge: 1, edgeDmg: 0.5, warn: 20, beam: 2.5, glow: 45, cutsMax: 24, fade: 360 }; // (fade: how long the scorched cut takes to fade from the map once it has cooled, s: looks only)
const DOME = { radius: 9, max: 100, quiet: 10, regen: 1, down: 60, back: 40, crystal: 20, cap: 6, reach: 4, warm: 30,
  cost: { missile: 25, nuke: 100, bomb: 10, napalm: 10, shell: 3, canister: 3, meteor: 25, rock: 10, lance: 100 } };

// You (blue, COBALT), the rival (red), and in a free-for-all the green and purple rivals. Purple stands apart
// from the other three and from every biome's ground (gold would vanish on desert, savanna and lava).
const PLAYER_COLORS = ['#38d4ff', '#ff5a6e', '#5be06c', '#b36bff'];
const RIVAL_NAMES = ['Blue', 'Red', 'Green', 'Purple']; // (COBALT is blue, as LORE.md has it)
/**
 * Whose team art each colony wears (art keys '<name>@<team>': 0 cyan, 1 red, 2 green, 3 purple). It is [0, 1, 2, 3]
 * except in a multiplayer game where the players picked their colours in the lobby: then the start's settings carry
 * the pick (settings.look) and every device applies it before the game is made (applyLook in js/polish3.js), so the
 * colours, colour names and callsigns of each colony agree everywhere. Only the look: the game itself never reads it.
 */
const TEAM_ART = [0, 1, 2, 3];
function artTeam(o) { const t = TEAM_ART[o]; return t === undefined ? o : typeof CB !== 'undefined' && CB.on ? CB.art[t] : t; } // (CB: js/colorblind.js)
/**
 * The hidden boost menu (tap the clock three times, or press ` on a keyboard): for a game you're winning
 * too easily, or losing. Each button gives you or one rival this much, at its Command Base.
 */
const BOOST = {
  goods: { cement: 40, stone: 20, fiber: 30, ore: 20, crystal: 15, alloy: 15, chip: 6, fuel: 20, ammo: 15 },
  warbots: 4, workers: 3, haulers: 3,
};
/**
 * The same menu's Knocked-out rivals (comeBack in js/sim.js). `far`: how many tiles a fresh landing keeps from everyone else's
 * buildings, the widest that has room; crew and guard: the robots of a colony that takes its buildings back (a fresh one
 * lands with a new game's); head: what Head start adds, robots and goods; clear: the captor's warbots this near the
 * base taken back shut down with it; old: a game from before colonies' buildings were noted at their fall, how near the base counts.
 */
const COMEBACK = { far: [26, 20, 15, 11, 8], crew: { worker: 8, hauler: 4 }, guard: 10,
  head: { bots: { worker: 6, hauler: 3, warbot: 10 }, goods: { cement: 120, stone: 40, fiber: 60, ore: 40, crystal: 30, alloy: 60, chip: 30, fuel: 60, ammo: 60 } }, clear: 7, old: 20 };
/**
 * The unit types the hidden menu can stop every rival making for the rest of a game (S.ban): their Bot
 * Foundry, shipyard and hangar skip them, and the computer stops planning round them. Ones they have carry on (but a Tunneler stops boring: setBan).
 */
const BANNABLE = ['warbot', 'bulwark', 'torch', 'skirmisher', 'arccaster', 'railgunner', 'juggernaut', 'bomber', 'ferry', 'tunneler'];
/**
 * The Boosts menu's Terrain painter (js/painter.js; the rules: paintTerrain in js/sim.js): its tools, each brushed over
 * tiles while the game is paused. Rock and Clear rock; Raise and Lower a level (0 to TERRA.top); Add and Delete Ramp;
 * a deposit of each kind (PAINT_RES: as rich as the map's own, the Resources setting's amount) and Remove deposit.
 * An order takes `most` tiles at once (a 5x5 brush is 25).
 */
const PAINT_RES = { ore: R_ORE, crystal: R_CRYSTAL, boulder: R_BOULDER, stalk: R_STALK, oil: R_OIL, uranium: R_URANIUM, titanium: R_TITANIUM };
const PAINT = { tools: ['rock', 'clear', 'raise', 'lower', 'ramp', 'unramp', 'unres', ...Object.keys(PAINT_RES)], most: 64, brushes: [1, 3, 5] };

/**
 * The Accord's callsigns for the four colours (LORE.md): a colony is named by its callsign, with its colour beside it
 * where that helps find it on the map ("RUBICON (red)"). Any callsign can run any doctrine.
 */
const CALLSIGNS = ['COBALT', 'RUBICON', 'VIRIDIAN', 'TYRIAN'];
/** Player p's callsign; with `colour`, its colour too: "RUBICON (red)". */
function callsign(p, colour) {
  const c = CALLSIGNS[p] || 'UNKNOWN';
  return colour && RIVAL_NAMES[p] ? `${c} (${RIVAL_NAMES[p].toLowerCase()})` : c;
}
/** A colony as a name to stand in a sentence about it ("RUBICON's robots"): a person's name in multiplayer, else its callsign. */
function colonyName(p) {
  const G = typeof S !== 'undefined' && S ? S : null;
  return G && G.players && G.players[p] && G.players[p].name ? G.players[p].name : callsign(p);
}

/**
 * What to call player p: 'You' (whoever plays on this device), a person's name in multiplayer, else its callsign
 * ('RUBICON'; 'RUBICON (ally)' for your ally in a team game). The Murmur's slot is the Murmur (Colony: the second). In a
 * sentence (the = true) only 'you' and 'the Murmur' change: a callsign stands without "the".
 */
function playerName(p, the) {
  const me = typeof ME !== 'undefined' ? ME : 0, G = typeof S !== 'undefined' && S ? S : null;
  if (p === me && !(G && G.watch)) return the ? 'you' : 'You'; // (whoever is playing on this device; nobody, in a game being watched)
  if (G && ((G.mode === 'colony' && p === 1 && !(G.horde && G.horde.pair) && !(G.scen && G.players[1] && !G.players[1].absent)) || (G.wildlife && p === (G.wildOwner ?? 1)))) return the ? 'the Murmur' : 'Murmur'; // (co-op Horde side by side: colony 1 is a partner's)
  if (G && G.players && G.players[p] && G.players[p].name) return G.players[p].name; // (a person, in multiplayer)
  const ally = G && G.teams && typeof allies === 'function' && allies(p, me);
  return ally ? `${callsign(p)} (ally)` : callsign(p);
}

/*
 * Building definitions.
 *   cost      materials delivered to the construction site
 *   staff     needs one worker inside to operate
 *   gather    resource type a staffed worker collects within `radius`
 *   plant     resource type a staffed worker plants within `radius`
 *   inp/make  production recipe: consumes inp, makes `make`, every `work` seconds
 *   out       output storage capacity per good
 *   store     acts as a warehouse (accepts and supplies every good)
 *   mil       military: claims territory of radius `terr` and garrisons warbots
 *   charger   bots inside recharge: `slots` bots at full `rate` (battery per second), more share it;
 *             with `fuel` it burns Fuel (FUEL_ENERGY battery points each, stockpiles up to fuelCap)
 *   farm      plants energy crops on fertile soil within `radius` and harvests them into Fuel
 *   pump      built on an oil seep; its worker pumps Crude from seep tiles within 1 tile
 *   crew      only bots of this crew (see BOTS) can run it
 *   roadworks its Pavers lay planned road (see ROAD_CREW), then asphalt on any road joined to it, nearest first
 *   crews     how many bots of its crew it takes (1 if not given)
 *   ammoStock (Command Base, Outposts) Ammo kept for warbots to reload
 *   ammo      good delivered as ammunition (up to ammoCap)
 *   missile   launches missiles: range (tiles), reload (s), damage to the target, splash radius,
 *             damage to other buildings and to bots in the splash
 *   war       only offered in Versus mode
 *   barrier   a Wall or Gate: blocks enemy bots, which break through it (see BREACH_COST); `gate`
 *             lets its owner's bots through and carries a road
 *   prepaid   paid straight from storage (no Hauler or road needed): what's there goes in when it's
 *             planned, the rest as it comes in (settlePlans); it doesn't count toward MAX_SITES
 *   limit     default stock limit: it stops making its product once you have this many (players
 *             can change it per building)
 */
const BDEFS = {
  lander: {
    name: 'Command Base', short: 'Base',
    desc: 'Your headquarters. If it is captured, you lose. It stores goods and houses idle robots, but it does not charge them: build Fuel Stations for that. Up to 4 armed robots inside it fire at enemy robots within 4 tiles, with their own Ammo. At 0 armor it can be captured: enemy armed robots must hold it for 15 seconds with none of your armed robots near it. If yours arrive, the clock stops.',
    store: true, mil: true, terr: 8, garrison: 40, armor: 30, ammoStock: 10, slots: 4, fire: 4,
  },
  harvester: {
    name: 'Harvester', desc: 'A worker cuts nearby stalk groves into Fiber.',
    cost: { fiber: 2, cement: 1 }, staff: true, gather: R_STALK, radius: 5, out: { fiber: 6 }, armor: 8, buildTime: 8,
  },
  quarry: {
    name: 'Quarry', desc: 'A worker breaks nearby boulders into Stone. When none are left in reach, it cuts Stone from a cliff or crag in reach, or digs it out of the ground, which is slower. That never runs out.',
    cost: { fiber: 2 }, staff: true, gather: R_BOULDER, radius: 5, out: { stone: 6 }, armor: 8, buildTime: 8,
    // Out of boulders: seconds of work for a Stone cut from a rock face in reach, or dug at the Quarry, and
    // the Stone in storage at which it rests (it never runs out, so it only cuts or digs when Stone is needed).
    bedrock: { face: 8, dig: 20, rest: 40 },
  },
  mine: {
    name: 'Ore Mine', desc: 'A worker digs Ore from nearby veins, two at a time.',
    cost: { fiber: 2, cement: 2 }, staff: true, gather: R_ORE, radius: 4, dig: 2, out: { ore: 6, uranium: 3, titanium: 6 }, armor: 8, buildTime: 10,
  },
  tap: {
    name: 'Crystal Tap', desc: 'A worker extracts Crystal from nearby clusters.',
    cost: { fiber: 2, cement: 2 }, staff: true, gather: R_CRYSTAL, radius: 4, out: { crystal: 6 }, armor: 8, buildTime: 10,
  },
  grower: {
    name: 'Grove Planter', desc: 'An Agribot plants new stalk groves nearby so Fiber never runs out.',
    cost: { fiber: 1, cement: 2 }, staff: true, crew: 'agribot', plant: R_STALK, radius: 4, armor: 8, buildTime: 8,
  },
  smelter: {
    name: 'Smelter', desc: 'Makes Alloy: 3 Alloy from 2 Ore and 2 Fiber. It can make 12 Alloy a minute, which takes the Ore of two or three Ore Mines.',
    cost: { cement: 3, fiber: 2 }, staff: true, inp: { ore: 2, fiber: 2 }, make: { alloy: 3 }, out: { alloy: 6 },
    work: 15, hopper: 6, armor: 8, buildTime: 10,
  },
  fab: {
    name: 'Chip Fab', desc: 'Makes Chips: 1 Chip from 1 Crystal and 1 Alloy.',
    cost: { cement: 2, alloy: 2 }, staff: true, inp: { crystal: 1, alloy: 1 }, make: { chip: 1 }, out: { chip: 4 },
    work: 5, armor: 8, buildTime: 10, limit: 10,
  },
  foundry: {
    name: 'Bot Foundry', desc: 'Builds robots and vehicles from Alloy and Chips, one round of parts at a time.',
    cost: { cement: 4, alloy: 3, chip: 1 }, staff: true, inp: { alloy: 1, chip: 1 }, bots: true,
    work: 8, armor: 10, buildTime: 14,
  },
  outpost: {
    name: 'Outpost', desc: 'Claims a wide ring of land. While it stands, a rival can\'t cut off your buildings on that land, and you can build defenses there. It houses warbots for attack and defense. Your roads can run through it, but enemies can\'t pass until they capture it.',
    cost: { cement: 4, fiber: 2 }, mil: true, terr: 7, garrison: 10, armor: 16, buildTime: 12, ammoStock: 6,
  },
  turret: {
    name: 'Pulse Turret', desc: 'Shoots enemy bots in range. Uses Crystal as ammo (4 shots each).',
    cost: { cement: 3, alloy: 3 }, ammo: 'crystal', range: 5, armor: 20, buildTime: 10, war: true,
    gun: { damage: 5, reload: 1.3 }, // (was 1.1 s: toned down a touch)
  },
  // Defences that work alongside the Pulse Turret (see BUNKER, and `disrupt` and `mortar` below).
  bunker: {
    name: 'Bunker', desc: 'A concrete pillbox for 2 warbots. They shoot enemy robots within 3½ tiles with their own Ammo, and they recharge inside. It stores a little Ammo to reload them. Nothing can hit them until the Bunker is destroyed; then they walk out. It claims no land, so it can go anywhere in your territory: in a wall line, beside a Gate or at the end of a bridge.',
    cost: { cement: 6, alloy: 2 }, mil: true, bunker: true, terr: 0, garrison: 2, armor: 40, buildTime: 14, ammoStock: 4, range: 3.5, war: true,
  },
  disruptor: {
    name: 'Disruptor Tower', desc: 'Sends out a pulse every few seconds while enemies are in range. Each pulse stops the guns of enemy robots within 4½ tiles for 2 seconds and drains their batteries. Warbots with a drained battery slow down, do half damage and have to go home to recharge. It does no damage, so build it with a turret or a Bunker. It burns 1 Fuel for every 4 pulses. It does not affect the Murmur.',
    cost: { cement: 4, alloy: 3 }, ammo: 'fuel', ammoCap: 4, range: 4.5, armor: 12, buildTime: 12, war: true,
    disrupt: { every: 2.5, drain: 10, perFuel: 4, jam: 2 },
  },
  mortar: {
    name: 'Mortar Pit', desc: 'Fires shells at enemy robots 3 to 10 tiles away, where most of them stand together. Each shell damages up to 6 robots within 1½ tiles of where it lands. It reloads slowly, and it can\'t hit anything closer than 3 tiles. Fires Ammo (3 shells each).',
    cost: { cement: 5, alloy: 3 }, ammo: 'ammo', ammoCap: 4, range: 10, minRange: 3, armor: 14, buildTime: 12, war: true,
    mortar: { reload: 5, shells: 3, damage: 6, splash: 1.5, splashDamage: 3, most: 6, flight: 1.6, bld: 3 }, // (bld: what a shell does to a building it's aimed at: see ORDERS.focus)
  },
  flak: {
    name: 'Flak Gun', desc: 'An anti-aircraft gun. It fires bursting shells at enemy aircraft within 7 tiles. Each burst damages every aircraft within about a tile of it. A plane can survive one quick pass, so build several together. When no aircraft is in reach, it shoots down enemy Mass Driver canisters. In Horde it is the only gun that can hit a Lantern. It can\'t hit anything on the ground. Fires Ammo (8 shells each).',
    cost: { cement: 4, alloy: 3 }, ammo: 'ammo', ammoCap: 4, range: 7, armor: 14, buildTime: 10, war: true,
    flak: { reload: 1.0, shells: 8, salvo: 2, damage: 4, splash: 1.0, speed: 14, scatter: 0.7 },
  },
  // The Coastal Battery (the owner's naval war, Nov 28 2026; sim.js "Warships"): a heavy gun on the shore that outranges
  // the Destroyer. Naval maps only; on land beside open water, like a Port.
  coastal: {
    name: 'Coastal Battery', short: 'Battery', desc: 'A heavy gun for naval maps. Build it right beside open water, like a Port. It fires at enemy ships within 10 tiles, warships first, so it outranges a Destroyer (7 tiles). It also fires at enemy robots on the shore within 6 tiles, and each shell damages the robots around where it lands. It can\'t hit aircraft. It beats one Destroyer; two or three can destroy it, with losses. Fires Ammo (3 shells each).',
    cost: { cement: 8, alloy: 5, chip: 2 }, ammo: 'ammo', ammoCap: 4, range: 10, armor: 60, buildTime: 18, war: true, naval: true, coastal: true,
    coast: { reload: 2.6, ship: 12, bot: 6, splash: 1.0, splashBot: 3, land: 6, shells: 3, flight: 1.1, turn: 1.6 },
  },
  // The Minigun Nest (see MINIGUN): a cheap rotary gun that spins up and hoses enemy robots with tracer rounds.
  minigun: {
    name: 'Minigun Nest', desc: 'A cheap, short-range rotary gun. It fires at the nearest enemy robot in the open within 3½ tiles: twelve rounds a second, each with little damage. A robot it hits moves at half speed and shoots slower for a moment. Strong against groups of Workers, Haulers and Murmur. It takes longer than a Pulse Turret to destroy a warbot. Fires Ammo (60 rounds each).',
    cost: { cement: 2, alloy: 2 }, ammo: 'ammo', ammoCap: 4, range: 3.5, armor: 12, buildTime: 6, war: true,
    minigun: { rate: 12, damage: 0.2, rounds: 60, spin: 0.5, turn: 4.5 },
  },
  // The Keep: a big fort (see KEEP): its warbots fire from cover like a Bunker's, its roof cannon fires Crystal,
  // and its aura toughens Walls and Gates and sharpens the defences round it.
  keep: {
    name: 'Keep', desc: 'A large concrete fort with a heavy cannon on its roof. It houses up to 25 warbots, which recharge and reload inside. 6 of them fire at enemy robots within 4 tiles, with their own Ammo, and nothing can hit them until the Keep falls. The cannon fires Crystal and reaches 6 tiles. Within 7 tiles, your Walls and Gates take a third less damage and slowly repair themselves, and your Pulse Turrets, Bunkers, Mortar Pits, Flak Guns and Disruptor Towers reach a tile farther and fire a fifth faster. Warbots can\'t destroy it, only capture it: at 0 armor, enemy armed robots must hold it for 15 seconds with none of yours near it. Keeps must stand at least 16 tiles apart. It claims land like an Outpost. Your roads can run through it, but enemies can\'t pass until they capture it.',
    cost: { cement: 14, alloy: 6, chip: 2 }, mil: true, keep: true, terr: 6, garrison: 25, slots: 6, ammoStock: 12, armor: 60, buildTime: 24, war: true,
    ammo: 'crystal', ammoCap: 3, range: 6, gun: { damage: 5, reload: 1.55 }, // (was 1.3 s: toned down a touch)
  },
  // The Barracks (Nov 29 2026, the owner's): room for a big army, and nothing else. Long, low and cheap: no guns, no
  // cannon, no aura, no land (terr 0: it goes anywhere inside your border, like a Bunker, and enemies walk round it, not
  // through it). Light armour; when it falls it's wrecked, not captured, and the robots inside walk out (captureBuilding).
  // Everything else a garrison does it does: rally point, Station here, keep N, supply orders (GARRISON_KEEP), recharge
  // and reload inside. See landFort for what holds land.
  barracks: {
    name: 'Barracks', desc: 'Houses up to 25 warbots and other army robots (Bulwarks, Torches, Arc Casters, Railgunners and the rest), which recharge and reload inside. It has no guns and claims no land, so it can go anywhere inside your border. Build it close behind the front, where your attacks start. Its warbots come out to fight enemies that come near, like an Outpost\'s. It stores a little Ammo for them and takes Supply orders. It has light armor. If it falls it is destroyed, not captured, and the robots inside walk out. Its vehicle bay builds Troop Carriers (up to three), which carry your armies over long distances.',
    cost: { cement: 6, fiber: 2 }, mil: true, barracks: true, terr: 0, garrison: 25, armor: 20, buildTime: 10, ammoStock: 8, war: true, yard: ['carrier'],
  },
  kiln: {
    name: 'Cement Works', desc: 'Makes Cement, which nearly every building and road needs: 2 Cement from each Stone. It is built from Stone and Fiber, not Cement, so you can always build one.',
    cost: { stone: 4, fiber: 2 }, staff: true, inp: { stone: 1 }, make: { cement: 2 }, out: { cement: 6 },
    work: 5, armor: 10, buildTime: 10, limit: 40,
  },
  tarworks: {
    name: 'Asphalt Plant', desc: 'Makes Asphalt from Crude and Cement. Roads paved with it are faster.',
    cost: { cement: 3, alloy: 2 }, staff: true, inp: { crude: 1, cement: 1 }, make: { asphalt: 2 }, out: { asphalt: 4 },
    work: 7, armor: 10, buildTime: 12, limit: 20,
  },
  roadworks: {
    name: 'Roadworks', desc: 'Takes up to two Pavers. They lay your planned roads, twice as fast as a Worker. Then they pave the roads you mark in Paths (Pave) with asphalt, nearest first, at any distance along joined roads. You can also set it to pave every joined road. One Asphalt covers four tiles. They also lay Express lanes (Paths, Express): 1 Asphalt and a quarter Alloy a tile.',
    cost: { cement: 3, alloy: 1, fiber: 2 }, staff: true, crew: 'paver', crews: 2, roadworks: true, armor: 8, buildTime: 10,
  },
  armory: {
    name: 'Ammo Plant', desc: 'Makes Ammo from Alloy and Cement. Haulers take it to your Command Base and Outposts, where warbots reload.',
    cost: { cement: 3, alloy: 2 }, staff: true, inp: { alloy: 1, cement: 1 }, make: { ammo: 3 }, out: { ammo: 6 },
    work: 6, armor: 10, buildTime: 10, war: true, limit: 24,
  },
  munitions: {
    name: 'Missile Factory', desc: 'Builds Missiles from 2 Alloy, 1 Chip and 1 Fuel each. They are slow and costly to make; haulers carry them to your Missile Silos.',
    cost: { cement: 4, alloy: 4, chip: 2 }, staff: true, inp: { alloy: 2, chip: 1, fuel: 1 }, make: { warhead: 1 },
    out: { warhead: 2 }, work: 20, armor: 10, buildTime: 14, war: true, limit: 4,
  },
  silo: {
    name: 'Missile Silo',
    desc: 'Fires Missiles from a Missile Factory at rival buildings up to 22 tiles away. A hit destroys most buildings, Outposts and Bunkers included, and damages the buildings and robots around it. It can\'t destroy a Command Base or a Keep, only lower its armor so that warbots can capture it. Holds two Missiles.',
    cost: { cement: 5, alloy: 4, chip: 2 }, ammo: 'warhead', ammoCap: 2,
    missile: { range: 22, reload: 60, damage: 24, splash: 2.2, splashDamage: 5, botDamage: 9 }, armor: 14, buildTime: 16, war: true,
  },
  reactor: {
    name: 'Nuclear Reactor', desc: 'Enriches Uranium: 2 Uranium make 1 Enriched Uranium. Nuclear race only.',
    cost: { cement: 6, alloy: 6, chip: 3 }, staff: true, inp: { uranium: 2 }, make: { fissile: 1 }, out: { fissile: 2 },
    work: 20, armor: 14, buildTime: 20, war: true, nuke: true,
  },
  nukesilo: {
    name: 'Nuclear Silo',
    desc: 'Builds one nuclear missile at a time from 6 Enriched Uranium, 4 Alloy and 2 Chips, then fires it up to 40 tiles. It destroys everything within 6 tiles of where it lands. Nuclear race only.',
    cost: { cement: 8, alloy: 6, chip: 4 }, nukeSilo: true, armor: 18, buildTime: 24, war: true, nuke: true,
  },
  coreworks: {
    name: 'Core Works', desc: 'Builds an Earthshaker, 2 by 2 tiles. It needs a Harrow\'s core: kill the Harrow in the Underway and bring its core up with a Freight Truck. Then it takes 40 Alloy and 20 Chips, and four minutes. Surface only.',
    cost: { cement: 16, alloy: 10, chip: 4 }, coreworks: true, foot: 2, armor: 30, buildTime: 30, war: true,
  },
  generator: {
    name: 'Generator', desc: 'Burns Fuel to speed up the buildings around it: every factory, Refinery, Oil Pump and Bot Foundry within 4 tiles works a third faster while it runs. It burns one Fuel every 40 seconds, and only while something in reach is working. Tankers bring its Fuel.',
    cost: { cement: 3, alloy: 2 }, burner: { radius: 4, boost: 1 / 3, perFuel: 40 }, fuelCap: 4, armor: 8, buildTime: 10,
  },
  charger: {
    name: 'Fuel Station',
    desc: 'Bots recharge their batteries here, four at a time, and trucks fill their fuel tanks. It burns Fuel: one Fuel recharges two full batteries, or fills one truck. Build them near busy areas far from your Command Base.',
    cost: { cement: 3, alloy: 1 }, charger: { slots: 4, rate: 25, fuel: true }, fuelCap: 4, armor: 10, buildTime: 10,
  },
  farm: {
    name: 'Bio Farm', desc: 'An Agribot plants energy crops on fertile soil nearby and harvests them into Fuel. Crops take a while to ripen.',
    cost: { fiber: 2, cement: 2 }, staff: true, crew: 'agribot', farm: true, radius: 3, out: { fuel: 6 }, armor: 8, buildTime: 9,
  },
  pump: {
    name: 'Oil Pump', desc: 'Built on top of an oil seep. Its worker pumps Crude until the seep is empty (set a stock limit in its panel to stop it sooner).',
    cost: { cement: 2, alloy: 2 }, staff: true, pump: true, inp: {}, make: { crude: 1 }, out: { crude: 6 },
    work: 6, armor: 8, buildTime: 10, // (no stock limit: it pumps until the seep runs dry, unless you set one)
  },
  refinery: {
    name: 'Refinery', desc: 'Refines Crude into Fuel, one for one. Stops at 30 Fuel unless you change its stock limit. If it is destroyed, it explodes and damages everything around it. The more it holds, the bigger the blast, so keep it away from the fighting.',
    cost: { cement: 4, alloy: 3 }, staff: true, inp: { crude: 1 }, make: { fuel: 1 }, out: { fuel: 8 }, explodes: true,
    work: 6, armor: 10, buildTime: 12, limit: 30,
  },
  fueltank: {
    name: 'Fuel Tank', desc: 'Stores Crude and Fuel only, up to 120 of them together. Build your oil production around it. An Oil Pump\'s Lay a pipeline button sends its Crude here (or to the nearest Refinery, if closer), and a pipeline with a Fuel Tank on it moves twice as much. It supplies the Refineries, Asphalt Plants and Fuel users right beside it by conveyor, and takes in the Fuel a Refinery beside it makes. Tankers fill up here. If it is destroyed, it explodes in a very large blast that also sets off Refineries, Fuel Tanks and loaded Tankers nearby. The more it holds, the bigger the blast, so keep it well away from the fighting.',
    cost: { cement: 5, alloy: 2 }, store: true, tank: 120, explodes: true, armor: 12, buildTime: 12,
  },
  ramp: {
    name: 'Ramp', desc: 'A sloped road up a low cliff, so robots can climb between levels. Plan it in Paths, at the top or the foot of a cliff. A free Grader nearby builds it, or a Worker if there is none, which is slower. They build it from whichever side is the shorter trip.',
    cost: { cement: 3, fiber: 1 }, ramp: true, armor: 4, buildTime: 10,
  },
  // A Terraform job on one tile (see TERRA): planned from Build → Terraform, worked by a Grader, gone when it's done.
  // Not in the build menu; its cost and time are its own (b.cost, b.buildTime), its job b.tf.
  earthwork: {
    name: 'Earthworks', desc: 'A job for a Grader (Build → Terraform): ground to raise, lower, fill or dig, or a Ramp to remove. When the Grader is done, the site disappears and the ground stays changed.',
    cost: { stone: 1 }, earthwork: true, armor: 4, buildTime: 20,
  },
  // (Stormhold, js/stormhold.js: a job on a deck, planned from the Decks tab; its cost and time are its own, its job b.dk. Not in the build menu.)
  deck: {
    name: 'Deck', desc: 'A Worker builds this deck, sea wall or leg repair from the deck beside it. It is paid for from storage.',
    cost: { cement: 12, alloy: 2 }, deck: true, stilts: true, armor: 4, buildTime: 20,
  },
  rod: {
    name: 'Lightning Rod', short: 'Rod', desc: 'Takes every lightning strike within 8 tiles, so your buildings stay on. For 40 seconds after a strike, factories within 4 tiles of it work a third faster.',
    cost: { alloy: 4, chip: 1 }, stilts: true, armor: 8, buildTime: 10,
  },
  // Blackrock's own (js/blackrock.js).
  earpost: {
    name: 'Listening Post', short: 'Listen', desc: 'Hears enemies dig and march within 18 tiles, through solid rock. An orange line shows a dig. An arrow at the post shows which way marching robots are.',
    cost: { alloy: 3, chip: 2 }, rock: true, ear: true, armor: 10, buildTime: 10, war: true,
  },
  worklight: {
    name: 'Work Light', short: 'Light', desc: 'Lights the ground within 7 tiles for as long as it stands. You see every enemy in its light, and Mortar Pits can fire at them. Rock stops the light. Click one to change the color of all your Work Lights. Paid from storage: it needs no road.',
    cost: { alloy: 1, cement: 1 }, rock: true, prepaid: true, light: 7, armor: 4, buildTime: 4,
  },
  seismic: {
    name: 'Seismic Charge', short: 'Charge', desc: 'A mine for enemy Tunnelers. When an enemy digs within 7 tiles of it, the last 8 tiles of that tunnel collapse. Everyone in them is lost, the Tunneler too. It works through solid rock, and only once. It does nothing to robots outside a tunnel. Paid from storage: it needs no road.',
    cost: { ammo: 4, alloy: 3, chip: 1 }, rock: true, prepaid: true, trig: 7, armor: 6, buildTime: 8, war: true,
  },
  blastdoor: {
    name: 'Blast Door', short: 'Door', desc: 'Like a Gate, but with 2.5 times the armor, and only for dug tunnels. Your robots and trains pass. Enemies have to destroy it. In an extra large tunnel one click places two, side by side. Paid from storage.',
    cost: { cement: 6, alloy: 4 }, rock: true, door: true, barrier: true, gate: true, prepaid: true, armor: 80, buildTime: 12, war: true,
  },
  // Terraforming, stage 2 (SOIL, GROVE, IRR, SHIFT): on the Terraform tab. `t2`: the player's alone (rivals never build them).
  composter: {
    name: 'Composter', desc: 'Improves the soil around it. Haulers bring a Fiber and a Stone for each batch. Every open tile in reach gets richer over time, from barren to improving to rich. Bio Farms can plant on rich soil, and crops on richer soil grow faster and give more Fuel.',
    cost: { cement: 2, fiber: 2 }, compost: true, t2: true, inp: SOIL.batch, hopper: SOIL.hopper, radius: SOIL.reach, armor: 8, buildTime: 10,
  },
  nursery: {
    name: 'Tree Nursery', desc: 'An Agribot plants groves of trees on open ground nearby, leaving lanes between them. They grow from saplings to young trees to a mature grove, which gives Fiber from time to time for the Agribot to gather. Enemy robots move slowly through groves. Groves can burn, and can be cleared.',
    cost: { fiber: 3, cement: 2 }, staff: true, crew: 'agribot', nursery: true, t2: true, radius: GROVE.reach, out: { fiber: 6 }, armor: 8, buildTime: 10,
  },
  wpump: {
    name: 'Water Pump', desc: 'Build it beside water. It sends the water through the pipes joined to it and along canals a Grader dug. The ground beside them, and around the end of each pipe, turns green and wet. Bio Farms can plant crops on wet ground, even in the desert.',
    cost: { cement: 3, alloy: 1 }, wpump: true, t2: true, armor: 8, buildTime: 10,
  },
  // Grow lamps (LAMP, js/lamps.js): on the Terraform tab, on maps with caves; the player's alone.
  grovelamp: {
    name: 'Grove Lamp', desc: 'For caves only. Its lamps let stalks grow underground. An Agribot plants them within 4 tiles, and a Harvester cuts them for Fiber.',
    cost: { cement: 6, alloy: 4, chip: 3 }, lamp: true, staff: true, crew: 'agribot', plant: R_STALK, radius: LAMP.reach, armor: 10, buildTime: 14,
  },
  farmlamp: {
    name: 'Farm Lamp', desc: 'For caves only. It turns the open ground within 4 tiles into farm ground and lights it, so Bio Farms can grow Fuel underground. If it is destroyed, its farm ground goes with it.',
    cost: { cement: 8, alloy: 6, chip: 4 }, lamp: true, radius: LAMP.reach, armor: 10, buildTime: 16,
  },
  // Terraforming, stage 3 (SEAM, SEED, THERMAL): on the Terraform tab too, `t3`; the player's alone. `t3pow`: run on a
  // Generator's or Thermal Plant's power (updateGenerator powers them while they ask for it).
  seamdrill: {
    name: 'Seam Drill', short: 'Seam',
    desc: 'Searches the ground around it for hidden Ore and Crystal seams, farther out the longer it runs, and drills the nearest one it finds. It brings up 2 Ore or 1 Crystal a minute until the seam runs out, and Haulers collect it. It needs power: a Generator with Fuel or a Thermal Plant nearby.',
    cost: { cement: 6, alloy: 4, chip: 2 }, seamdrill: true, t3: true, t3pow: true, out: { ore: SEAM.cap, crystal: SEAM.cap }, radius: SEAM.survey[1], armor: 10, buildTime: 14,
  },
  seedmast: {
    name: 'Seed Mast', short: 'Mast',
    desc: 'Grows Crystal on the ground around it, in up to six beds. It plants one Crystal in each bed, which Haulers bring. When a bed is ripe, a Crystal Tap gathers it, and the Mast prepares it again. This is slow, but it never runs out. It needs power (a Generator with Fuel or a Thermal Plant nearby); without it, the beds stop growing. Growing beds attract the Murmur.',
    cost: { cement: 5, alloy: 3, crystal: 4 }, seedmast: true, t3: true, t3pow: true, inp: { crystal: SEED.seed }, hopper: SEED.hopper, radius: SEED.reach, armor: 8, buildTime: 12,
  },
  thermal: {
    name: 'Thermal Plant', short: 'Thermal',
    desc: 'Makes power from heat, with no Fuel. Build it right beside lava, the hot water of the Cinderlands or the Steamwells, a Steamwells vent, or a hot vent on the ocean floor. On Emerald Caldera it goes on a steam vent on the crater\'s rim, and also makes 6 Fuel a minute there. Like a Generator, it makes every factory, Refinery, Oil Pump and Bot Foundry within 3 tiles work a third faster. It also powers a Seam Drill, a Seed Mast, a Maglev Terminal or a Mass Driver (whose shots then cost no Fuel). It can\'t power a megastructure.',
    cost: { cement: 6, alloy: 3, chip: 1 }, t3: true, burner: { radius: THERMAL.radius, boost: 1 / 3, perFuel: 0, heat: true }, armor: 10, buildTime: 12,
  },
  // Terraforming, stage 4 (SLUICE, SAP): on the Terraform tab too, `t4`; the player's alone. A Sluice is two tiles (long).
  sluice: {
    name: 'Sluice', short: 'Sluice',
    desc: 'A water gate that can flood low ground. Build it on the bank where a lake, river or canal meets ground no higher than its own (R turns it). Open it from its panel and the water spreads over the low ground in front of it. Robots can\'t cross the water, and buildings it reaches are damaged and stop working until it drains. It leaves mud, which slows all robots until it dries. The Sluice has to refill before it can open again.',
    cost: { cement: 6, alloy: 2 }, sluice: true, t4: true, long: true, armor: 14, buildTime: 16,
  },
  saphead: {
    name: 'Sap Head', short: 'Sap',
    desc: 'Digs a hidden tunnel (a sap) that your robots can use. Plan its route like a road (its panel: Plan sap). It digs slowly, under ground, roads, buildings and Walls. Only you see the route; a rival gets a warning of a tremor when the digging passes under something of theirs. At the end of the route an exit opens, and your robots can travel between the Sap Head and the exit. The enemy can destroy the exit or cave it in.',
    cost: { cement: 4, alloy: 3, chip: 1 }, saphead: true, t4: true, armor: 12, buildTime: 14,
  },
  // A Sap Head's break-out (SAP): not built, never in a menu; its owner's robots come up through it.
  sapexit: {
    name: 'Sap Exit', desc: 'The far end of a Sap Head\'s tunnel. Its owner\'s robots come out here. Destroy it, or cave it in with a Grader (Cave in), to close the tunnel.',
    cost: {}, sapexit: true, armor: SAP.exitArmor, buildTime: 1,
  },
  // A tunnel's portal (TUNNEL): the Tunneler puts one up at each end; built from Build only on a tunnel end of yours
  // whose portal was lost (it seals that end until then).
  portal: {
    name: 'Tunnel Portal', short: 'Portal',
    desc: 'One end of one of your tunnels. Your robots, vehicles and (with track laid inside) trains go in here and come out at the far portal. Enemies can\'t see or hit them inside. The heap beside an entrance gives Stone. If a portal is destroyed, the tunnel stays but that end is closed: build a new Tunnel Portal on the same tile (Build, Move) to open it again. Use Lay road or Lay rail on its panel to lay one inside.',
    cost: { cement: 6, alloy: 2 }, portal: true, out: { stone: TUNNEL.spoilCap }, armor: TUNNEL.portalArmor, buildTime: 14,
  },
  repair: {
    name: 'Repair Station',
    desc: 'Damaged robots come here to be fixed, three at a time. It uses Alloy, which haulers bring: one Alloy repairs 12 health (a whole Warbot). Warbots come when their garrison is quiet.',
    cost: { cement: 3, alloy: 2 }, repair: { slots: 3, rate: 1.5 }, alloyCap: 3, armor: 10, buildTime: 10, war: true,
  },
  // The Refit Works (the Upgrades setting on Full: refitOn; docs/upgrades-plan.md phase 2): the army's tiers, as the Lab's research.
  works: {
    name: 'Refit Works', desc: 'Upgrades your colony, one refit at a time. Each kind of fighting robot, and Workers, Haulers, trucks, trains, aircraft, ships and defenses, has a Mk II and a Mk III (the Warbot a Mk IV too). Pick one on its panel. Its Chips, Alloy and Crystal are paid from storage when it starts, and returned if you cancel. A worker inside does the work. When it is done, every robot (or defense) of that kind you have, and every one you build later, is upgraded at once and shows a gold chevron for each tier. Two Works refit twice as fast. Only with Upgrades on Full.',
    cost: { cement: 8, alloy: 6, chip: 3 }, staff: true, works: true, refit: true, armor: 12, buildTime: 14, war: true,
  },
  // Titanium (a game setting: advOn): the Plate Mill's armor and the Machine Shop's Machine Parts. Both open ADV.at into a game.
  platemill: {
    name: 'Plate Mill', desc: 'Makes Plate, armor for your warbots: 3 from 1 Alloy and 2 Titanium. Warbots put it on by themselves at a Command Base, Depot or Barracks. It takes the first 6 damage, then it is gone.',
    cost: { cement: 8, alloy: 6, chip: 3 }, staff: true, adv: true, inp: { alloy: 1, titanium: 2 }, make: { plate: 3 }, out: { plate: 6 },
    work: 30, hopper: 4, armor: 10, buildTime: 24, war: true, limit: 20,
  },
  machineshop: {
    name: 'Machine Shop', desc: 'Makes Machine Parts: 6 from 1 Chip and 4 Titanium. Haulers take them to up to 12 of your mines and factories, which then run without a Worker. One lasts a building 5 minutes.',
    cost: { cement: 8, alloy: 6, chip: 3 }, staff: true, adv: true, inp: { chip: 1, titanium: 4 }, make: { mparts: 6 }, out: { mparts: 12 },
    work: 120, hopper: 4, armor: 10, buildTime: 24, limit: 20,
  },
  // The Gray Sound's own (js/ocean.js, OCEAN.dome): `sea`, on the ocean floor alone (spaceOff); `glass`, it puts up a dome.
  pdome: {
    name: 'Pressure Dome', desc: 'An Airlock that raises a glass dome about 3 tiles out all around it. Factories can work under it. While the glass is whole, no enemy robot can enter and no shot passes through it, in either direction. If it breaks, the factories under it flood and stop until you raise it again and Workers repair them. Its cost is paid straight from storage. It needs open floor, away from other domes, bridges, cave mouths and hiding kelp.',
    cost: { stone: 16 }, prepaid: true, sea: true, glass: true, armor: 14, buildTime: 25,
  },
  wall: {
    name: 'Wall', desc: 'Blocks every robot, your own included, so leave a Gate. Enemy warbots have to go around it or shoot through it, and their shots do half as much damage to it as to other buildings. A Missile takes 24 off its armor, so two destroy it. Plan it in Paths (Walls). It is paid straight from storage as the goods come in, so it needs no Hauler or road.',
    cost: { cement: 5 }, barrier: true, prepaid: true, armor: 40, buildTime: 6, war: true,
  },
  gate: {
    name: 'Gate', desc: 'A Wall with a door. Your robots can pass; the enemy\'s have to destroy it. A road or railway track can run through it, so your haulers and trains keep running. Plan it in Paths (Walls): where a wall line crosses a road or track, a Gate goes there.',
    cost: { cement: 6, alloy: 2 }, barrier: true, gate: true, prepaid: true, armor: 32, buildTime: 8, war: true,
  },
  ropeway: {
    name: 'Ropeway', desc: 'A cable line with gondolas that crosses cliffs, water and rock in a straight line. Tap one end, then the far end (up to 14 tiles away). Haulers bring the materials to the near end. Once that is built, the cable and the far station go up. Haulers, Workers and warbots ride it as part of your road network. Freight Trucks and Road Trains are too heavy for it and use the roads.',
    cost: { cement: 8, alloy: 6 }, ropeway: true, armor: 10, buildTime: 14,
  },
  viaduct: {
    name: 'Viaduct', desc: 'A level bridge across a valley or canyon, from one clifftop to another up to 12 tiles away. The ground between has to be lower than both ends, and traffic there passes underneath. Tap one end, then the far end. It costs 3 Cement for every tile it spans and 1 Alloy for every two, paid from storage as the goods come in. A worker builds it out from the near end. Every robot can cross, trucks and Road Trains included. Lay track onto both ends and trains cross too.',
    cost: { cement: 3, alloy: 0.5 }, viaduct: true, prepaid: true, armor: 24, buildTime: 10,
  },
  lab: {
    name: 'Research Lab', desc: 'Researches upgrades for your whole colony, one at a time: pick one in its panel. The Chips, Crystal and Alloy are paid from storage when you start, and a worker inside does the research. Two Labs research twice as fast. Only with Upgrades on Lab only or Full.',
    cost: { cement: 6, alloy: 4, chip: 2 }, staff: true, lab: true, colony: true, armor: 10, buildTime: 14,
  },
  port: {
    name: 'Port', desc: 'Storage on the shore, for ships (naval maps: Islands and Lakes). Container Ships and Tanker Ships carry goods between your Ports on the same water. Give a far Port supply orders and ships keep it stocked, and it sends its spare goods back to your base by ship. Give a Port a ferry line to another Port and a Ferry carries your robots and trucks across. A Ferry can also land warbots on any shore. Order ships on its panel: its shipyard builds them from Alloy and Chips, which haulers bring. Haulers serve it like a Depot.',
    cost: { cement: 8, alloy: 3 }, store: true, port: true, naval: true, armor: 14, buildTime: 14, yard: ['cargoship', 'tankship', 'ferry', 'destroyer'],
  },
  airfield: {
    name: 'Airfield', desc: 'A runway and hangar for a Cargo Plane and two Vulcan Bombers. Order them on its panel: the hangar builds them from Alloy and Chips. A Cargo Plane drops a Drop Outpost on any open ground nobody else holds, drops two Warbots or Workers wherever you like, or keeps a place you supply by air stocked, 8 goods a flight. Haulers bring the Airfield the goods those places are short of, and Tankers bring Fuel. It stores 12 Fuel, and every flight burns some: 4 to 6 for a Cargo Plane\'s long round trip, 3 for a bomber sortie on top of its tank. Its hangar builds Airships too. They take no space in it and fly to a line between two Mooring Masts. It also stores goods, like a Depot.',
    cost: { cement: 10, alloy: 4 }, store: true, airfield: true, armor: 16, buildTime: 16, yard: ['cargoplane', 'bomber', 'airship'],
  },
  dropost: {
    name: 'Drop Outpost', short: 'Drop Outpost',
    desc: 'A small outpost that a Cargo Plane drops by parachute, for land you can\'t reach by road or that is far from home. It claims a little land, holds two warbots, stores goods and charges two robots from the Fuel stored in it. Your Airfield supplies it by air (supply orders, and Ammo for its warbots) until a road reaches it.',
    cost: { cement: 6, alloy: 3 }, store: true, mil: true, terr: 4, garrison: 2, ammoStock: 4, charger: { slots: 2, rate: 25, fuel: true }, armor: 14, airdrop: true,
  },
  mast: {
    name: 'Mooring Mast', short: 'Mast',
    desc: 'A mooring mast for Airships, with a loading bay at its foot. Build two and link them (its panel: Link, then tap the other) to make an Airship line that crosses water, cliffs and rock. An Airship can place a Mast too (its panel: Deploy a Mooring Mast): it flies the kit out, and the finished Mast is linked at once to a free Mast of yours, with that Airship serving the new line. The far Mast stocks what the buildings around it need and sends their spare goods back to your base. The Mast nearer your Command Base supplies the line. Haulers bring goods and take away what arrives, as at a Rail Station, and Tankers bring Fuel for its Airships. Order Airships in an Airfield\'s hangar: if you have one line, they go to it by themselves. Workers, Warbots and Haulers ride the line too, and Workers and Haulers can be based at a far Mast.',
    cost: { cement: 6, alloy: 3 }, store: true, mast: true, armor: 12, buildTime: 12,
  },
  station: {
    name: 'Rail Station', desc: 'Storage beside the railway, where Freight Trains load and unload. Build one at each end of a line. You can build them before the track: drag rail from one station to the other and it ends beside each. Once a train runs, the far station stocks what the buildings around it need and sends their output back to your base, and the station nearest your Command Base supplies the line. Trains carry several goods a trip. Buildings, a Command Base or a Depot touching a station are joined to it by conveyor and need no Hauler, so put your far factories around it. Supply orders you set are added to this. Its rail yard builds Freight Trains: order them on its panel.',
    cost: { cement: 6, alloy: 2 }, store: true, station: true, armor: 12, buildTime: 12, yard: ['freight'],
  },
  magterm: {
    name: 'Maglev Terminal', short: 'Maglev',
    desc: 'Storage at one end of a Maglev line. Build one, then plan the line in Paths (Maglev): tap this Terminal, then the far end, 6 to 40 tiles away in any direction, straight across water, cliffs and chasms. A Worker builds the pylons one by one, and the far Terminal last. Order Maglev Pods on its panel (4 Alloy, 2 Chips each, four for each line). They carry 16 goods a trip at three times a Freight Train\'s speed. A Terminal joins up to three lines, and pods carry goods on through it from line to line. Terminals work like Rail Stations: the far ones stock what the buildings around them need and send their spare goods back to your base, and buildings touching a Terminal are joined to it by conveyor. Each Terminal needs a Generator within 4 tiles (or a Thermal Plant within 3), or the pods move very slowly. If a Terminal is destroyed, its lines stop until you build a Terminal on its tile again.',
    cost: { cement: 8, alloy: 6, chip: 3 }, store: true, magterm: true, armor: 14, buildTime: 14, yard: ['magpod'],
  },
  magpylon: {
    name: 'Maglev Pylon', short: 'Pylon',
    desc: 'Holds up a Maglev line, one every 3 tiles. A road or track can pass under it. It has more armor than most buildings, but less than a Wall. If it is destroyed, it cuts the line: pods stop before the break and go back, and a pod on the span it carried is lost. A Worker from the nearer Terminal comes to rebuild it. The line itself can\'t be shot, only its pylons.',
    cost: { cement: 3, alloy: 3, chip: 1 }, pylon: true, armor: 24, buildTime: 20,
  },
  mdriver: {
    name: 'Mass Driver', short: 'Driver',
    desc: 'Storage that fires goods over long distances, two tiles long (R turns it as you place it: east-west or north-south; it fires from whichever end faces the target). Aim it at another of your Mass Drivers or at one of your Catchers, 12 to 50 tiles away, across water, cliffs or anything. Each shot is a canister of 16 goods. Two Drivers aimed at each other send goods both ways: each fires every 8 seconds over water, a chasm or cliffs, or every 10 seconds when a robot could walk between the ends. Aimed at a Catcher, it only sends. A Driver is in one line at most. Supply is automatic: the far end stocks what the buildings around it need, the Driver at the near end sends it from what your colony holds above a reserve of 20 (Haulers bring it), and a far Driver sends its spare goods home. A goods list on its panel overrides that. If you hold no land out there, fire a Catcher kit (the Catcher\'s cost, loaded here) at open ground no one else holds: it becomes a Catcher in 20 seconds and claims a little land. A Driver fires only with a Generator within 4 tiles, and each shot uses half a Fuel from it (a Thermal Plant within 3 powers it with no Fuel). An enemy Flak Gun can shoot down a canister, and its goods fall as crates.',
    cost: { cement: 12, alloy: 10, chip: 5 }, store: true, mdriver: true, long: true, armor: 16, buildTime: 18,
  },
  catcher: {
    name: 'Catcher', desc: 'Storage that catches a Mass Driver\'s canisters. It never fires, so it needs no Generator. Aim a Mass Driver at it from the Driver\'s panel, 12 to 50 tiles away. On an island or a mesa, it stocks what the buildings around it need by itself. It can\'t send goods back by canister: Haulers or other transport fetch what it holds. To send goods both ways, pair two Mass Drivers instead. Buildings touching it are supplied by conveyor. Up to two Drivers can deliver to one Catcher.',
    cost: { cement: 8, alloy: 5, chip: 3 }, store: true, catcher: true, armor: 12, buildTime: 12,
  },
  // The megastructures (LANCE, DOME; the Megastructures setting: megaOn). Both stand on more than one tile (`foot`: a
  // square of foot x foot tiles from its own tile, east and south: footTiles).
  lance: {
    name: 'Lance of Corvane', short: 'Lance',
    desc: 'A laser cannon that can fire across the whole map, 3 by 3 tiles. Tap Aim on its panel, then any spot on the map. It charges for 90 seconds, while your factories work a third slower, and every colony is warned. Then it fires a beam in a straight line from the gun through that spot to the edge of the map. The beam is 2 tiles wide and destroys everything it touches, your own included: buildings, robots and Walls. A Command Base or Keep only loses armor, as with Missiles. For one more tile on either side, buildings and robots lose half their armor or health but are not destroyed. It needs 2 Generators with Fuel within 4 tiles (they burn Fuel fast while it charges), or a Nuclear Reactor there with 2 Uranium (or 1 Enriched Uranium) in it. If it loses power, the charge is lost. A dust storm delays the shot. A Shield Dome in the beam\'s way absorbs it. It takes 4 minutes to reload. One per colony. Not in the Hollow.',
    cost: { cement: 40, alloy: 30, chip: 15, crystal: 10 }, lance: true, mega: true, foot: 3, armor: 70, buildTime: 160, war: true,
  },
  dome: {
    name: 'Shield Dome', short: 'Dome',
    desc: 'A 2 by 2 emitter that raises a shield 9 tiles around it. The shield stops what comes in from outside: Missiles, nuclear missiles, bombs, napalm, Ringfall, Mortar shells, rival Mass Driver canisters, falling rock in the Hollow and one Lance shot. Robots can walk in, and guns fire through it. It has 100 strength: a Missile takes 25, a bomb 10, a shell 3, and a nuclear missile or a Lance shot all of it. A nuclear missile also destroys the Shield Dome itself, but everything under it survives. After 10 seconds without a hit it recharges 1 a second. At 0 it shuts down for a minute. While on, it uses 1 Crystal every 20 seconds (Haulers bring them) and needs a Generator with Fuel within 4 tiles. Turn it off to save Crystal; it takes 30 seconds to come back on. One per colony.',
    cost: { cement: 30, alloy: 24, chip: 12, crystal: 20 }, dome: true, mega: true, foot: 2, ammo: 'crystal', ammoCap: 6, armor: 50, buildTime: 120, war: true,
  },
  sunder: {
    name: 'Sundering Ray', short: 'Ray',
    desc: 'Attacks through the ground, 3 by 3 tiles. Its panel has two attacks. Strike the Deep (only with the Murmur on): aim anywhere. Within 16 tiles, all Murmur tunnels cave in, all tunnel exits are sealed for 2 nights, every nest loses a third of its armor and sends no raid the next night, and any Sapper underground dies. Quake: aim within 30 tiles of it. A ring on the ground warns everyone for 20 seconds. Then, within 5 tiles, buildings lose 40% of their full armor but never drop below 10% (a Command Base or Keep loses half as much), and they work at half speed until fully repaired. Roads and track there are half as fast until a Worker repairs them, Walls take double damage until repaired, and robots are stunned for 4 seconds. It reaches the caves right below too: dug tunnels in the circle collapse, and a cave\'s roof falls in within 3 tiles of the middle. It winds up for 60 seconds before each attack, and every colony is warned. It needs 2 Generators with Fuel within 4 tiles (they burn Fuel fast while it winds up) or a Nuclear Reactor there with 1 Uranium an attack (40 s wind-up). It takes 5 minutes to reload. A Shield Dome does not stop it. The night after an attack, Murmur nests within 40 tiles attack it first, in bigger packs. One per colony. Opens 18 minutes into a game.',
    cost: { cement: 50, alloy: 30, chip: 12, crystal: 8 }, sunder: true, mega: true, foot: 3, armor: 90, buildTime: 240, war: true,
  },
  city: {
    name: 'Arrival City', short: 'City',
    desc: 'A 4 by 4 district of empty apartment blocks. Your factories, gatherers, Oil Pumps and Bot Foundries within 8 tiles of its center work 20% faster, and Workers build 20% faster there. It claims 6 tiles of land around its center like an Outpost, and that land counts twice in Domination. At night its lights burn 1 Fuel a minute (Tankers bring it; it holds 6). Without Fuel its bonus is halved. It can\'t be destroyed. At 0 armor it is knocked out: it gives no bonus, and your Workers can\'t repair it. Any colony can then take it over by keeping armed warbots within 3 tiles of it for 40 seconds with no enemy ones near. You can take it back the same way. One per colony. It stores no goods. Opens 12 minutes into a game. Not on Argos.',
    cost: { cement: 60, alloy: 30, chip: 15, fiber: 24 }, city: true, mega: true, foot: 4, fuelCap: 6, armor: 80, buildTime: 200,
  },
  lift: {
    name: 'Orbital Lift', short: 'Lift',
    desc: 'A cable to your Carrier in orbit, on a 3 by 3 pad. As you place it, press R to turn its fall line: where the cable comes down if an enemy destroys the Lift. The line is half the map\'s width and must not cross another colony\'s land. On its panel, call down a climber with one of four loads: a Security detail (6 Warbots, 2 Bulwarks), a Work crew (6 Workers, 2 Freight Trucks), 30 Alloy or 18 Chips. It arrives in 45 seconds, and every colony is warned. You can call the next one 6 minutes later. The Carrier holds 6 drops. To restock it, tick goods to send up: Haulers bring what you hold above the reserve you set. Every 30 goods sent up add one drop and make the next drop 50% bigger (up to double). Each climb burns 2 Fuel from a Generator within 4 tiles. A falling cable crushes what is under it and leaves debris that Haulers cut up for Alloy. One per colony. Not in the Hollow. On Argos the cable falls slowly.',
    cost: { cement: 60, alloy: 44, chip: 26, crystal: 20 }, lift: true, mega: true, foot: 3, armor: 90, buildTime: 220,
  },
  gup: {
    name: 'Great Uplink',
    desc: 'A 3 by 3 dish array that can win the game. Only in a game with the Great Uplink win switched on (game setup, beside Victory) and Megastructures on. Press Begin transmission on its panel, from 25 minutes into a game. It needs 3 Generators with Fuel within 4 tiles, and each burns 1 Fuel every 30 seconds while it transmits. Transmit for 8 minutes and your colony (and your team) wins. Any armed warbot of another colony within 3 tiles jams it. While it is jammed or without power, its clock runs back at half speed. If it is destroyed, the transmission is lost and a rebuilt one starts from zero. Every colony sees the countdown and where it is. One per colony. Not in the Hollow.',
    cost: { cement: 50, alloy: 40, chip: 30, crystal: 24 }, gup: true, mega: true, foot: 3, armor: 120, buildTime: 200,
  },
  mandate: {
    name: 'Mandate Array', short: 'Mandate',
    desc: 'A 3 by 3 array that takes control of a rival colony and makes it your ally. Pick a rival colony on its panel. The lock takes 3½ minutes. Every colony sees the beam to its Command Base, and the target is warned. It needs 2 Generators with Fuel within 4 tiles (each burns 1 Fuel every 30 seconds) and upkeep from storage: 3 Crystal and 1 Chip a minute during the lock. The target\'s Disruptor Towers within 6 tiles of its Command Base slow the lock (15% each, 45% at most). An enemy warbot within 3 tiles jams it. While it is jammed, unpowered or out of upkeep, its clock runs back. Once taken, the colony is on your side: the computer still runs its economy and base, but you command its army and every warbot it builds. Holding it costs 4 Crystal and 2 Chips a minute, a quarter more for every 5 minutes held (up to triple), and the Generators keep burning Fuel. You are warned when 2 minutes of upkeep are left. The colony breaks free after 30 seconds without upkeep or power, or at once if the Array is destroyed, knocked out, packed up or seized. Its robots then go back to it and fight you, and no Array can take it again for 5 minutes. A person\'s colony keeps its own robots, and breaks free when its armed robots stand within 3 tiles of the Array for 30 seconds. Hold every remaining rival for 2 minutes and you win (5 minutes if one of them is a person\'s). One per colony. Opens 20 minutes into a game.',
    cost: { cement: 60, alloy: 50, chip: 40, crystal: 30 }, mandate: true, mega: true, foot: 3, armor: 110, buildTime: 280, war: true,
  },
  deepcore: {
    name: 'Deep Core', short: 'Core',
    desc: 'A 3 by 3 drill that brings up Ore, Crystal and a little Uranium, and never runs out. It digs deeper by itself while it has power, and brings up more at each stage. Power is a Generator with Fuel within 4 tiles (it burns 1 Fuel a minute) or a Nuclear Reactor there (no Uranium used). Stage 1, at once: 6 Ore a minute. Stage 2, after 6 minutes of power: 8 Ore and 3 Crystal a minute. Stage 3, 10 minutes later: 10 Ore and 4 Crystal a minute, and 1 Uranium every 4 minutes. It holds 30 of each, and Haulers collect them. Without power it stops but keeps its depth. Below half its armor it goes no deeper and brings up half as much. It attracts the Murmur like a Generator. The night after stage 2, a bigger raid attacks it. The night after stage 3, the raid has two more Brutes and a new tunnel exit opens near it. If it is destroyed, its depth and stock are lost, and with the Murmur on, its open shaft is a tunnel exit until a Worker caps it (20 seconds, 4 Cement). No Crystal on Argos. Opens 20 minutes into a game. One per colony.',
    cost: { cement: 60, alloy: 40, chip: 20, crystal: 10 }, deepcore: true, mega: true, foot: 3, out: { ore: 30, crystal: 30, uranium: 30 }, armor: 100, buildTime: 300,
  },
  // Terraforming stage 5 (RSV, LVL): the big projects, on the Mega tab.
  reservoir: {
    name: 'Reservoir', short: 'Reservoir',
    desc: 'Fills a dry basin with water, 3 by 3 tiles. Place it on higher ground right beside a dry basin: low ground closed in on every side, 20 to 120 tiles (the basin is outlined as you place it). It needs 2 Generators with Fuel within 4 tiles and burns 1 Fuel a minute from each. The basin fills over 8 minutes of power: puddles after 2 minutes, half full after 5, full after 8. You can build a Port on its shore, ships can sail on it, and robots have to go around it. The ground within 2 tiles of the water becomes wet and grows richer until it can be farmed, and it counts as land made ready. One per colony. Opens 20 minutes into a game.',
    cost: { cement: 50, alloy: 30, chip: 14, crystal: 16 }, rsv: true, mega: true, foot: 3, armor: 100, buildTime: 300,
  },
  leveller: {
    name: 'Leveler', short: 'Leveler',
    desc: 'Cuts down hills and raises ridges, 3 by 3 tiles. Level a hill (its panel, then tap a hill or mesa within 8 tiles): it cuts the hill down to its own level, one level off a tile every 6 seconds, the highest tiles first. Each level cut gives 2 Stone (it holds 60), which Haulers carry off. Raise a ridge (its panel, then drag a line of up to 12 tiles within its reach): it raises the line 2 levels (1 level at the ends, and the ground beside it rises too), one level every 4 seconds, for 2 Stone a level from storage. Robots have to go around the ridge. Every step it leaves is low enough for a Ramp. It needs a Generator with Fuel within 4 tiles and burns 1 Fuel a minute. The ground it cuts counts as land made ready. One per colony. Opens 15 minutes into a game.',
    cost: { cement: 50, alloy: 40, chip: 12 }, lvl: true, mega: true, foot: 3, out: { stone: 60 }, armor: 100, buildTime: 240,
  },
  atmos: {
    name: 'Atmosphere Engine', short: 'Engine',
    desc: 'A 4 by 4 tower that slowly changes the weather and the land around it, in four stages. It needs 2 Generators with Fuel within 4 tiles (1 Fuel a minute from each) or a Nuclear Reactor there (1 Uranium every 6 minutes). Stage 1, Calm, at once, 8 tiles around it: no dust storm for you and your allies. Stage 2, Rain, after 6 minutes of power, 12 tiles: rain at night, barren ground becomes fertile (Bio Farms work anywhere in it), the Bloom stops spreading, enemy robots and vehicles move at half speed, and enemy Torches can\'t burn anything there while it has power. Stage 3, Green, 10 minutes later, 16 tiles: your crops grow a quarter faster, and the Bloom shrinks by a tile a minute. Stage 4, Garden, 12 minutes later, 20 tiles: groves grow by themselves, and there is no Bloom and no Murmur exit. From Rain on, its panel can send a Storm Front anywhere on the map (5 tiles around, not near its own circle or inside another Engine\'s). Under the storm, enemy robots move at 60% speed, enemy sites are built at 60% speed and enemy guns reach three-quarters as far. From Green on, enemy crops under it stop growing and die after 3 minutes. At Garden, lightning strikes an enemy building under it about once a minute. You can move the storm once a minute, and it stops without power. Without power the Engine stops growing, but the land it changed stays. The Murmur attack it first every night, and after each new stage Sappers dig in under it. If it is destroyed, its storm ends at once and green land stays green, but dust storms and the Bloom come back over 10 minutes. Opens 20 minutes into a game. One per colony. Not on Argos or in the Hollow.',
    cost: { cement: 50, alloy: 40, chip: 24, crystal: 30, fiber: 20 }, atmos: true, mega: true, foot: 4, armor: 100, buildTime: 360,
  },
  terminal: {
    name: 'Trade Terminal', desc: 'Storage docked at the neutral Trade Post, for trading goods. Set one trade route on its panel: send one good and bring back another, at the market board\'s prices, until you change it. Only the colony that holds the Post can trade. To take it, keep armed warbots by the pad for 40 seconds with no enemy ones there; it stays yours until an enemy does the same. About every 2 minutes a convoy (a Road Train, or a Freight Train with track beside it) takes 15 of the good out and brings back what they bought. Raw goods sell low and cost three-quarters of their worth. Made goods trade at a little over half. Fuel costs extra. All colonies share one board: every sale of a good lowers its price for everyone, every purchase raises it a little, and prices recover over time. Turn on Escort and two warbots from the nearest garrison go with each convoy. The Post itself can\'t be damaged, but the Terminals and convoys around it can, so guard them. Build it within 2 tiles of the pad, one per colony, and lay a road to it. The farther the Post is from your Command Base, the more your goods sell for.',
    cost: { cement: 8, alloy: 3 }, store: true, station: true, terminal: true, armor: 16, buildTime: 20,
  },
  crawlerbase: {
    name: 'Crawler', short: 'Crawler',
    desc: 'A deployed Crawler: storage, a Fuel Station for four bots (burning the Fuel stored in it) and an Outpost claiming the land around it, all in one. Give it supply orders like a Depot (Fuel keeps its chargers going). Pack it up to drive it somewhere else: it takes its goods along, and gives up its land.',
    cost: {}, store: true, mil: true, terr: 6, garrison: 4, ammoStock: 4, charger: { slots: 4, rate: 25, fuel: true }, armor: 24, mobile: true,
  },
  nest: {
    name: 'Murmur Nest', desc: 'A Murmur nest. By day a few Murmur guard it. At night they tunnel toward the colonies, mainly to buildings that hold power, and come up through tunnel exits to raid. It grows over time and has more guards. Destroy it with warbots: it drops goods that they carry home, and you can build on the land around it.',
    cost: {}, wild: true, armor: 45, buildTime: 1,
  },
  // A Murmur tunnel exit (see MURMUR): opens along a nest's tunnels at night; warbots collapse it.
  burrow: {
    name: 'Tunnel Exit', desc: 'A Murmur tunnel exit. At night packs come out of it to raid the colonies near it: robots, buildings that hold power, and roads. At dawn they go back down. Send warbots to collapse it, and it stays shut for 15 minutes. Destroy the nest it belongs to, and all its tunnels and exits close.',
    cost: {}, wild: true, burrow: true, armor: 30, buildTime: 1,
  },
  // The Hollow: the Deep's mound at the middle of the cathedral (HOLLOW.deep), the biggest nest of all.
  mound: {
    name: 'The Deep\'s Mound', desc: 'The largest Murmur nest, in the middle of the Hollow. It has heavy armor, is full grown from the start and has the most guards. Its tunnels spread like any nest\'s. As it loses armor it sends out more defenders in faster waves; a brighter pulse and a deeper rumble warn you of the stronger ones. Destroy it with warbots: it drops its goods, and every other nest in the Hollow falls back to its first level.',
    cost: {}, wild: true, armor: 160, buildTime: 1,
  },
  // Horde mode (HORDE): the Maw at the far end of Long haul, the waves' nest, with its tunnel mouths round it.
  maw: {
    name: 'The Maw', desc: 'The Murmur base at the far end of the map in Horde, with large tunnel mouths around it. Every wave comes out of it and marches toward you. It has heavy armor and many guards, and sends out more defenders as it loses armor. Destroy it with an army or a megastructure and the waves end: you win.',
    cost: {}, wild: true, armor: 600, buildTime: 1,
  },
  depot: {
    name: 'Depot', desc: 'Extra storage. Haulers drop goods at the nearest storage they can reach by road, so Depots along your roads shorten trips. Give it supply orders to stock it from your base, for example to build at the front. Far from your Command Base, if a Road Train can drive to it, it stocks what the buildings around it need and the Road Train keeps it supplied.',
    cost: { fiber: 3, cement: 2 }, store: true, armor: 10, buildTime: 8,
  },
  // Space maps only (spaceMap): the Launch Pad (2 by 2, a Cradle Ring) builds and services spacecraft, and the Point-Defence
  // Turret (a Twin Rotary) takes the Flak Gun's place. See SPACE, PDT.
  launchpad: {
    name: 'Launch Pad', short: 'Pad', desc: 'Builds and services spacecraft, 2 by 2 tiles (space maps only). Its yard builds Shuttles, Dropships and Gunships from Alloy and Chips, and Line Ships from Alloy, Chips and Fuel (order them on its panel). Each pad is home to two small craft; a Line Ship needs no room on it. They take off from it, fly straight over empty space and land on any flat, free ground. Parked here they refuel (it keeps 8 Fuel, which Tankers bring) and repair. It also stores goods, like a Depot: Shuttles load here.',
    cost: { cement: 8, alloy: 4, chip: 2 }, store: true, pad: true, foot: 2, armor: 16, buildTime: 14, yard: ['shuttle', 'dropship', 'gunship', 'line'], space: true,
  },
  pdturret: {
    name: 'Point-Defense Turret', short: 'Point-Defense', desc: 'A rotary gun for space maps, in the Flak Gun\'s place. It fires at enemy spacecraft within 7 tiles, Gunships first, and at enemies on the ground within 3 tiles. It is the main defense against Gunships: one turret destroys a Gunship in a few seconds. Fires Ammo (30 bursts each).',
    cost: { cement: 4, alloy: 3 }, ammo: 'ammo', ammoCap: 4, range: 7, armor: 18, buildTime: 10, war: true, pd: true, space: true,
  },
  // The ocean floor map only (S.ocean; js/ocean-subs.js, SUB): the Sub Pen (2 by 2) builds and services submarines, and the
  // Torpedo Turret answers them.
  subpen: {
    name: 'Sub Pen', short: 'Pen', desc: 'Builds and services submarines, 2 by 2 tiles (the ocean floor only). Its yard builds Cargo Subs, Troop Subs and Pikes from Alloy and Chips (order them on its panel), and it is home to two of them. They sail straight over trenches, Walls and rock. In here they refuel (it keeps 8 Fuel, which Tankers bring), load torpedoes (1 Ammo each, which Haulers bring) and repair. It also stores goods, like a Depot: Cargo Subs load here. Build it in open water, never under a dome.',
    cost: { cement: 8, alloy: 4, chip: 2 }, store: true, pad: true, foot: 2, armor: 16, buildTime: 14, yard: ['cargosub', 'troopsub', 'pike'], sea: true,
  },
  torpturret: {
    name: 'Torpedo Turret', short: 'Torpedo', desc: 'Fires torpedoes at enemy submarines out to 7 tiles, Pikes first, and at a giant squid that has one of yours. It never fires at robots. Two that cover the same side stop three Pikes; one alone does not. It can\'t detect a submarine with its engines off unless it is right beside it. Each Ammo is three torpedoes. Build it in open water, never under a dome.',
    cost: { cement: 4, alloy: 3 }, ammo: 'ammo', ammoCap: 4, range: 7, armor: 28, buildTime: 10, war: true, pd: true, torp: true, sea: true,
  },
};

/** Order of the build menu. (Viaducts and Ropeways aren't in it: they're placed from Paths, like Ramps and Walls.) */
const BUILD_MENU = ['pdome', 'harvester', 'quarry', 'mine', 'tap', 'smelter', 'fab', 'foundry', 'charger', 'farm', 'pump', 'fueltank', 'refinery', 'generator',
  'kiln', 'tarworks', 'roadworks', 'station', 'magterm', 'mdriver', 'catcher', 'port', 'airfield', 'mast', 'launchpad', 'subpen', 'rod', 'outpost', 'turret', 'minigun', 'bunker', 'keep', 'barracks', 'disruptor', 'mortar', 'flak', 'coastal', 'pdturret', 'torpturret', 'worklight', 'earpost', 'seismic', 'blastdoor', 'repair', 'works', 'platemill', 'machineshop', 'armory', 'munitions', 'silo', 'reactor', 'nukesilo', 'coreworks', 'lance', 'sunder', 'dome', 'city', 'lift', 'atmos', 'deepcore', 'gup', 'mandate', 'reservoir', 'leveller', 'depot', 'grower', 'lab', 'terminal',
  'composter', 'nursery', 'wpump', 'seamdrill', 'seedmast', 'thermal', 'sluice', 'grovelamp', 'farmlamp', 'portal']; // (Tunnel Portal on Move; the nine before it on the Terraform tab, with its tools: js/terraform2.js, js/terraform3.js, js/terraform4.js)
/** Build-menu tabs: what each building is for. */
const BUILD_GROUPS = [
  { key: 'gather', name: 'Gather', types: ['harvester', 'quarry', 'mine', 'tap', 'grower', 'farm', 'pump', 'fueltank'] },
  { key: 'make', name: 'Make', types: ['pdome', 'kiln', 'smelter', 'fab', 'refinery', 'tarworks', 'foundry', 'armory', 'platemill', 'machineshop', 'munitions', 'reactor', 'lab', 'generator'] },
  { key: 'move', name: 'Move', types: ['charger', 'depot', 'roadworks', 'station', 'magterm', 'mdriver', 'catcher', 'port', 'airfield', 'mast', 'launchpad', 'subpen', 'terminal', 'portal'], roads: true },
  { key: 'defend', name: 'Defend', types: ['outpost', 'turret', 'minigun', 'bunker', 'keep', 'barracks', 'disruptor', 'mortar', 'flak', 'coastal', 'pdturret', 'torpturret', 'rod', 'worklight', 'earpost', 'seismic', 'blastdoor', 'repair', 'works', 'silo', 'nukesilo', 'coreworks'], walls: true },
  // The megastructures (megaOn): their own tab, key 5 (then Terraform, 6: js/terraform.js).
  { key: 'mega', name: 'Mega', types: ['lance', 'sunder', 'dome', 'city', 'lift', 'atmos', 'deepcore', 'gup', 'mandate', 'reservoir', 'leveller'] },
];
/**
 * Does a building of this kind hold land as a fort: a wide ring (terr), captured rather than wrecked, spaced out from the
 * others (the Command Base, Outposts, Keeps, Drop Outposts)? Not a Bunker or a Barracks: they garrison, but claim no land,
 * go anywhere inside your border and are wrecked when they fall.
 */
function landFort(def) { return !!(def && def.mil && def.terr > 0); }
/** Is it wrecked, not captured, when it falls, and do the robots inside walk out (a Bunker, a Barracks)? */
function wrecksFalling(def) { return !!(def && (def.bunker || def.barracks)); }
const BUNKER_FIRE = 0.9; // seconds between shots for each warbot in a Bunker (or a Keep)
/**
 * A warbot against a building: what a shot knocks off it (`wall` off a Wall or Gate: they're built to hold; half on a
 * critical battery), from up to `reach` tiles away (a building is a big target: it needn't come right up to it, so a
 * group can all fire at once instead of crowding round it under the guns).
 */
const WARBOT_HIT = { building: 2, wall: 1, reach: 2.4 };
/** A robot hit by a Minigun Nest is pinned for `time` s: it moves at `speed` and its guns reload `reload` times slower. */
const MINIGUN_PIN = { time: 1.2, speed: 0.5, reload: 1.35 };
/**
 * The Keep (BDEFS.keep): its warbots fire from cover out to `fire` tiles. Within `aura` tiles of a built Keep, its
 * owner's Walls and Gates take damage ÷ `wallMul` and, left alone for `quiet` s, mend `mend` armor a second; its
 * Pulse Turrets, Bunkers, Mortar Pits, Flak Guns and Disruptor Towers reach `range` tiles further and reload in
 * `rate` of the time. Keeps stand `spacing` tiles apart.
 */
/**
 * Yards: a Port's shipyard builds ships, a Rail Station's rail yard Freight Trains (BDEFS[type].yard lists
 * what each makes), a round of parts (1 Alloy, 1 Chip) every `work` s, BOTS[kind].parts rounds a vessel; it
 * keeps `hopper` of each part on hand while it has orders. The Bot Foundry doesn't build them.
 */
const YARD = { work: 8, hopper: 2 };
const KEEP = { fire: 4, aura: 7, wallMul: 1.5, mend: 0.33, quiet: 8, range: 1, rate: 0.8, spacing: 16 };
/**
 * The Bulwark (BOTS.bulwark): a purple shield across its front, `r` tiles out, spanning `arc` radians either side of
 * where it faces. A shot from in front, at the Bulwark or at one of the `coverMax` robots of its owner's nearest it
 * within `cover` tiles behind the shield line (shieldCovers), hits the shield instead (a Torch's flame half gets round
 * it: TORCH.shieldPass): it soaks up to `shield` damage, comes back `regen` a second once
 * it's had `wait` s without a hit, and worn right down it fails for `down` s, coming back at `reboot` of full.
 * Blasts from above (shells, bombs, missiles, fuel blasts) and fire from the side or behind get past it; a
 * Disruptor Tower's pulse drains `drain` off it. It turns (`turn` rad/s) to face the nearest threat. Its twin
 * blasters: `dmg` a shot every `reload` s.
 */
const BULWARK = { shield: 40, regen: 4, wait: 2.5, down: 8, reboot: 0.35, arc: 1.0, r: 0.5, cover: 2.1, coverMax: 6, turn: 1.8, dmg: 1, reload: 0.9, drain: 14, look: 6 };
/**
 * Veterans: an army robot earns experience (u.xp) for the damage it deals enemy robots (and `bld` of what it deals
 * buildings), with `kill` more for each army robot it finishes (`killOther` for anything else). At `at` experience it
 * makes the next rank (u.vet: 1 Veteran, 2 Elite, 3 Ace). Each rank: `hp` more health (of its kind's base), weapons
 * ready again `reload` times as fast; an Ace mends `mend` health a second once `quiet` s go by without a hit.
 */
const VET = {
  names: ['', 'Veteran', 'Elite', 'Ace'], at: [0, 24, 60, 120],
  hp: [0, 0.1, 0.2, 0.3], reload: [1, 1.05, 1.1, 1.15], mend: 0.15, quiet: 8,
  kill: 6, killOther: 2, bld: 0.15, msgGap: 20,
};
/**
 * The Torch (BOTS.torch): every `tick` s while it has a target in reach (BOTS.torch.range) it sprays a cone `cone`
 * radians either side of its aim: `bot` damage to each enemy robot in it (a Bulwark's shield in the way stops only
 * 1 − `shieldPass` of it, and that burns the shield `shieldMul` times as fast) and `bld` to the building it's burning
 * (`fort` times that to defences and Walls/Gates). Its tank holds `tank` seconds of fire; a Fuel refills `perFuel`
 * seconds, from its owner's Command Base, a Depot or a Fuel Station.
 * Scorch the earth (its panel): a Torch whose tank is at least `scorchMin` full (nearly full: 90%, 10.8 of its 12 s)
 * walks to a patch of fertile soil, stands within `scorchReach` tiles of it and sprays its whole tank into it over
 * `scorch` s, scorching it for good (scorchSoil, as napalm does); then it goes to refill. A group given the order
 * takes a patch each, the tapped one and the nearest round it within `scorchSpread` tiles.
 */
const TORCH = { cone: 0.5, tick: 0.2, bot: 0.35, bld: 0.8, fort: 1.6, shieldPass: 0.5, shieldMul: 2, tank: 12, perFuel: 12, scorch: 3, scorchMin: 0.9, scorchReach: 1.3, scorchSpread: 3 };
/**
 * The Skirmisher (BOTS.skirmisher): `dmg` a shot every `reload` s (Ammo, as a warbot), `bonus` times that against the
 * kinds it hunts (twice against a Bulwark, half again against a Railgunner or an Arc Caster) and `soft`
 * times against robots that aren't army (Workers, haulers). A foe behind an enemy
 * Bulwark's shield it runs round: to a spot `spot` of its reach off the foe, `round` radians past the edge of the
 * shield's arc, the side it's nearer. It hunts the `hunt` kinds within `huntR` tiles before anything else. Off its
 * cooldown (`dashEvery` s) it dashes at `dashMul` its speed for `dash` s, when it starts a run round a shield or
 * closes on a foe more than `dashFar` tiles off.
 */
const SKIRM = { dmg: 2, reload: 0.75, bonus: { bulwark: 2, railgunner: 1.5, arccaster: 1.5 }, soft: 1.5, spot: 0.8, round: 0.6, huntR: 4.5, hunt: ['bulwark', 'railgunner', 'arccaster', 'worker'],
  dash: 0.9, dashMul: 2.2, dashEvery: 6, dashFar: 2.5 };
/**
 * The Arc Caster (BOTS.arccaster): every `reload` s a bolt: `dmg` to the robot it aims at, then it jumps to the nearest
 * enemy robot within `jump` tiles of the last one hit (not one already hit), up to `jumps` times, `fall` times weaker
 * each jump. A Bulwark's shield in the way takes `shieldMul` times the bolt (what's left of the bolt once it fails gets
 * through). `bld` to a building (`fort` times that to defences and Walls). Its capacitors hold `cells` bolts; a Crystal
 * refills `perCrystal`, from its owner's Command Base or a Depot (refillPoint).
 */
const ARC = { reload: 1.7, dmg: 2.6, jump: 1.7, jumps: 3, fall: 0.75, shieldMul: 3, bld: 1.5, fort: 1.2, cells: 10, perCrystal: 5 };
/**
 * The Railgunner (BOTS.railgunner): in reach (BOTS.railgunner.range) it charges `charge` s, then fires a slug at
 * where its target was when it began (a quick robot can be out of the line by then: a Skirmisher, dashing) straight
 * through: `dmg` to the first enemy robot within `width` of the line and `fall` times less to each one after it (up to
 * `pierce` of them), out to its reach. A Bulwark's shield in the way takes the slug's damage (up to what it has left)
 * and lets `through` of it on; a Bulwark itself takes `armor` times as much. `reload` s between shots. Closer than `min`
 * tiles it can't bring the rail to bear and fires its sidearm (`side` every `sideReload` s). On a building: `bld`
 * (`fort` times that to a defence or Wall) from `bldReach` tiles. Ammo: BOTS.railgunner.mag slugs, ammoShots an Ammo.
 */
const RAIL = { charge: 0.8, dmg: 10, width: 0.4, fall: 0.6, pierce: 4, through: 0.8, armor: 1.7, reload: 5, min: 1.6, side: 1, sideReload: 1.1,
  bld: 4, fort: 1.5, bldReach: 5.5 };
/** Shots a gun robot of kind k holds (a Railgunner's slugs: BOTS[k].mag; else a warbot's WARBOT_AMMO), and shots an Ammo gives it. */
function botMag(k, p) { return p != null && REFITS[k] && REFITS[k].mag ? refitVal(p, k, 'mag') : (BOTS[k] && BOTS[k].mag) || WARBOT_AMMO; }
function botAmmoShots(k) { return (BOTS[k] && BOTS[k].ammoShots) || AMMO_SHOTS; }
/**
 * The tank of a robot of kind k, kept in u.gel: a Torch's seconds of fire (Fuel), an Arc Caster's bolts (Crystal).
 * { good, cap, per (filled by one of the good), min (what it takes to fire) }, or null for one that has none.
 */
function botTank(k, p) {
  const bt = BOTS[k];
  return !bt ? null : bt.flame ? { good: 'fuel', cap: p != null ? refitVal(p, k, 'tank') : TORCH.tank, per: TORCH.perFuel, min: 0.05 }
    : bt.arc ? { good: 'crystal', cap: p != null ? refitVal(p, k, 'cells') : ARC.cells, per: p != null ? refitVal(p, k, 'per') : ARC.perCrystal, min: 0.99 } : null;
}
/*
 * The Refit Works' tiers (the Upgrades setting on Full: refitOn; docs/upgrades-plan.md phases 2 and 3). A colony refits one
 * kind at a time, a tier after the one before (S.players[p].refits[kind]: tiers done, 0 for stock; P.refit: the one under
 * way, { key: kind, t }), paid from storage at the start (back on Cancel); `time` is seconds of work by a staffed Works
 * (two Works, twice as fast). A finished tier holds for every robot (or defence) of that kind its colony has and builds.
 *   mk     each tier in turn (Mk II, Mk III, Mk IV): its cost, time and what it does
 *   types  the robot types the kind covers (none given: the one its key names); `blds`: building types instead (defences)
 *   name, plural   the kind's name where it covers more than one type (refitName)
 *   the rest: a stat by tiers done, [stock, after Mk II, after Mk III, ...] (the last one holds for any tier past it;
 *   refitVal reads them). Multipliers are 1 when stock.
 *     hp     Warbot, Skirmisher, Worker, Hauler: health       hpMul  trucks, aircraft, ships: health, times this (refitHp)
 *     fire   Warbot: its reload, times this    mag  Warbot: shots it holds    bld  Warbot: damage to buildings, times this
 *     shield, regen, down   Bulwark: its shield, its regen a second, and seconds out once worn right down (BULWARK)
 *     tank, cone, fort, blast   Torch: seconds of fire in a tank, its cone (radians either side), damage to defences and
 *                               Walls (TORCH.fort), and its blast when destroyed, times this
 *     dash   Skirmisher: seconds between dashes (SKIRM.dashEvery)
 *     cells, per, jumps   Arc Caster: bolts it holds, bolts a Crystal, robots a bolt jumps on to (ARC)
 *     charge, reload, range   Railgunner: seconds to charge, seconds between slugs, its reach (RAIL, BOTS.railgunner)
 *     off    Worker: its pace off roads, times this (OFFROAD_SLOW)       road   Hauler: its pace on roads, times this
 *     wear   Freight Truck, Tanker: road wear a tile (WEAR_TRUCK)       blast  Tanker: its blast when destroyed, times this
 *     fitRate, upCost   Freight Train: its upgrades (armor, Streamliner, Long Train, cars) fitted this many times as fast,
 *                       and cost this much (trainFit, trainUpCost)      accel  Freight Train: speeding up and braking, times this
 *     burn   aircraft, ships: Fuel burned, times this (fuelBurn)   bomb  a Vulcan Bomber's bombs on buildings, times this
 *     seats  a Ferry's seats (ferryCap, FERRY_SEATS)
 *     reach  Minigun Nest, Mortar Pit, Flak Gun: tiles more reach (REFIT_REACH; Mk II also gives the Pulse Turret what
 *            Sentry Optics gives it: P.tech.sentry, see finishRefit)      armor  every defence: its armor, times this (armorMax)
 */
const REFIT_MK = ['Mk II', 'Mk III', 'Mk IV'];
const REFIT_COST = [{ chip: 4, alloy: 6, crystal: 4 }, { chip: 8, alloy: 10, crystal: 8 }, { chip: 10, alloy: 12, crystal: 10 }];
const REFIT_TIME = [75, 120, 150];
const refitTier = (n, desc) => ({ cost: REFIT_COST[n], time: REFIT_TIME[n], desc });
const REFITS = {
  warbot: { mk: [refitTier(0, 'Health 12 → 15.'), refitTier(1, 'Fires 15% faster; holds 15 shots instead of 10.'), refitTier(2, 'Hits buildings 25% harder.')],
    hp: [BOTS.warbot.hp, 15], fire: [1, 1, 1 / 1.15], mag: [WARBOT_AMMO, WARBOT_AMMO, 15], bld: [1, 1, 1, 1.25] },
  bulwark: { mk: [refitTier(0, 'Shield 40 → 55, and it recharges 50% faster.'), refitTier(1, 'A shield at 0 comes back after 5 seconds instead of 8.')],
    shield: [BULWARK.shield, 55], regen: [BULWARK.regen, 6], down: [BULWARK.down, BULWARK.down, 5] },
  torch: { mk: [refitTier(0, 'A tank holds 16 seconds of fire instead of 12.'), refitTier(1, 'A wider flame, 20% more damage to defenses and Walls, and a smaller blast when it is destroyed.')],
    tank: [TORCH.tank, 16], cone: [TORCH.cone, TORCH.cone, 0.62], fort: [TORCH.fort, TORCH.fort, TORCH.fort * 1.2], blast: [1, 1, 0.6] },
  skirmisher: { mk: [refitTier(0, 'Health 9 → 11.'), refitTier(1, 'Dashes every 4.5 seconds instead of 6.')],
    hp: [BOTS.skirmisher.hp, 11], dash: [SKIRM.dashEvery, SKIRM.dashEvery, 4.5] },
  arccaster: { mk: [refitTier(0, 'Capacitors hold 14 bolts instead of 10, and a Crystal gives 7 bolts instead of 5.'), refitTier(1, 'Each bolt jumps on to 4 robots instead of 3.')],
    cells: [ARC.cells, 14], per: [ARC.perCrystal, 7], jumps: [ARC.jumps, ARC.jumps, 4] },
  railgunner: { mk: [refitTier(0, 'Charges its rail in 0.6 seconds instead of 0.8.'), refitTier(1, 'Reloads in 4 seconds instead of 5, and reaches 5.5 tiles instead of 5.')],
    charge: [RAIL.charge, 0.6], reload: [RAIL.reload, RAIL.reload, 4], range: [BOTS.railgunner.range, BOTS.railgunner.range, 5.5] },
  // The rest of the colony (phase 3): its workers, haulage, trains, aircraft, ships and defences.
  worker: { mk: [refitTier(0, 'Health 5 → 8.'), refitTier(1, 'A quarter faster off roads.')],
    hp: [BOTS.worker.hp, 8], off: [1, 1, 1.25] },
  hauler: { mk: [refitTier(0, 'Health 5 → 8.'), refitTier(1, '10% faster on roads.')],
    hp: [BOTS.hauler.hp, 8], road: [1, 1, 1.1] },
  truck: { name: 'Truck', plural: 'Trucks', types: ['truck', 'tanker', 'roadtrain'],
    mk: [refitTier(0, 'Freight Trucks, Tankers and Road Trains wear roads a third less.'), refitTier(1, '50% more health (12 instead of 8), and a smaller blast when a Tanker explodes.')],
    wear: [WEAR_TRUCK, 2], hpMul: [1, 1, 1.5], blast: [1, 1, 0.6] },
  train: { name: 'Freight Train', plural: 'Freight Trains', types: ['freight'], yard: 'station',
    mk: [refitTier(0, 'Train upgrades (armor, the Streamliner, the Long Train, the cars) are fitted twice as fast and cost a quarter less.'), refitTier(1, 'Trains speed up and brake 20% quicker.')],
    fitRate: [1, 2], upCost: [1, 0.75], accel: [1, 1, 1.2] },
  air: { name: 'Aircraft', plural: 'Aircraft', types: ['cargoplane', 'bomber', 'airship'], yard: 'airfield',
    mk: [refitTier(0, 'Cargo Planes, Vulcan Bombers and Airships burn 20% less Fuel.'), refitTier(1, 'A quarter more health, and a Vulcan Bomber\'s bomb hits buildings 25% harder.')],
    burn: [1, 0.8], hpMul: [1, 1, 1.25], bomb: [1, 1, 1.25] },
  ship: { name: 'Ship', plural: 'Ships', types: ['cargoship', 'tankship', 'ferry'], yard: 'port',
    mk: [refitTier(0, 'Container Ships, Tanker Ships and Ferries burn 25% less Fuel.'), refitTier(1, '30% more health, and a Ferry seats 8 instead of 6.')],
    burn: [1, 0.75], hpMul: [1, 1, 1.3], seats: [FERRY_SEATS, FERRY_SEATS, 8] },
  defence: { name: 'Defense', plural: 'Defenses', blds: [...DEFENCE_TYPES],
    mk: [refitTier(0, 'Minigun Nests, Mortar Pits and Flak Guns reach half a tile farther; Pulse Turrets 1.5 tiles farther, with 6 shots from each Crystal (Sentry Optics).'),
      refitTier(1, 'Every defense has a quarter more armor: Walls 50 instead of 40, Gates 40 instead of 32.')],
    reach: [0, 0.5], armor: [1, 1, 1.25] },
};
const REFIT_ORDER = ['warbot', 'bulwark', 'torch', 'skirmisher', 'arccaster', 'railgunner', 'worker', 'hauler', 'truck', 'train', 'air', 'ship', 'defence'];
/** The refit kinds of the army, and of the rest of the colony (the Works' list, in two parts). */
const REFIT_ARMY = REFIT_ORDER.slice(0, 6), REFIT_COLONY = REFIT_ORDER.slice(6);
/** The defences whose reach the Defences refit lengthens (the Pulse Turret's comes with Sentry Optics). */
const REFIT_REACH = new Set(['minigun', 'mortar', 'flak']);
/** The refit kind that covers each robot type (REFITS: `types`, or its own key). */
const REFIT_OF = (() => { const o = {}; for (const k in REFITS) if (!REFITS[k].blds) for (const t of REFITS[k].types || [k]) o[t] = k; return o; })();
/** Can refit kind k matter on this map? Trains, aircraft and ships only where their Rail Station, Airfield or Port can
 *  be built (no Port off naval maps, no Airfield in space or the Hollow); the Works' lists leave the rest out. */
function refitShown(k) { const y = REFITS[k].yard; return !y || ((typeof bpAvail !== 'function' || bpAvail(y)) && (typeof worldBan !== 'function' || !worldBan(y))); }
/** A refit kind's name, many of them ('Warbots', 'Trucks', 'Defences'). */
function refitName(k) { return REFITS[k].plural || BOTS[k].plural; }
/** Tiers player p has refitted robots of kind k to (0: stock). */
function refitLv(p, k) { const P = p >= 0 && typeof S !== 'undefined' && S && S.players[p]; return (P && P.refits && P.refits[k]) || 0; }
/** Stat `stat` of a robot of kind k of player p's, with its refits (REFITS). */
function refitVal(p, k, stat) { const a = REFITS[k][stat]; return a[Math.min(refitLv(p, k), a.length - 1)]; }
/** The tiers robot u (or defence u) has from its colony's refits: 0 for stock (the marks drawn on it: drawRefitMark). */
function refitTiers(u) { const k = u.ent === 'b' ? (DEFENCE_TYPES.has(u.type) ? 'defence' : null) : REFIT_OF[u.type]; return k ? refitLv(u.owner, k) : 0; }
/** The most health a robot of `type` of player p's has, with its refits (REFITS: hp, hpMul). */
function refitHp(p, type) {
  const k = REFIT_OF[type], R = k && REFITS[k], base = BOTS[type].hp;
  return !R ? base : R.hp ? refitVal(p, k, 'hp') : R.hpMul ? Math.round(base * refitVal(p, k, 'hpMul')) : base;
}
/** Building b's full armor: its BDEFS armor, a quarter more for a defence refitted to Mk III (REFITS.defence). */
function armorMax(b) { const a = BDEFS[b.type].armor; return DEFENCE_TYPES.has(b.type) && b.owner >= 0 ? a * refitVal(b.owner, 'defence', 'armor') : a; }
/** Fuel robot u burns, times this: aircraft and ships refitted (REFITS.air, REFITS.ship). */
function fuelBurn(u) { const k = REFIT_OF[u.type]; return k === 'air' || k === 'ship' ? refitVal(u.owner, k, 'burn') : 1; }
/** The seats a Ferry of player p's has (FERRY_SEATS; 8 with ships refitted to Mk III). */
function ferryCap(p) { return refitVal(p, 'ship', 'seats'); }
/** Ramps are planned in Paths (with roads), not from the build menu. */

const INPUT_CAP = 3;   // how many of each input a production building stockpiles (its def.hopper instead, if it has one)
const AMMO_CAP = 3;    // crystals a turret stockpiles
const TURRET_TURN = 2.4;   // radians per second a turret's head turns (about 140°)
// Aiming a defence (ORDERS.focus): a player locks a Pulse Turret, Minigun Nest, Mortar Pit, Flak Gun, Bunker or Keep onto
// one enemy in its reach. If the enemy slips out of reach, the defence picks its own targets again, and takes the lock
// back up if the enemy comes back within FOCUS_GRACE seconds; after that (or once the enemy is dead) the lock is gone.
const FOCUS_GRACE = 4;
const TURRET_SWEEP = 0.35; // radians per second it sweeps while watching for targets
const SHOTS_PER_AMMO = 4;

/*
 * The rival's level, easiest first (players see `label`, the Frontier names). The keys stay the old words (easy,
 * medium, normal, hard: saves, settings, missions and multiplayer setups use them); warlord, the fifth, is harder
 * than Hard, and sovereign, the sixth (the owner's call, Dec 17 2026), is the one level that is given an advantage: a
 * Warlord's pace, goods and rules, its anti-turtle plan (aiSovereign in js/ai.js) and more income, growing with the
 * game (`boon`: SOVEREIGN). diffAtLeast(k) asks whether this game's level is k or harder (Warlord counts as Hard
 * everywhere, Sovereign as Warlord).
 */
const DIFFICULTY = {
  easy:    { label: 'Settler',   mult: 0.7,  grace: 330, threshold: 7, maxSites: 1, think: 3.0, bonus: 0 },
  medium:  { label: 'Pioneer',   mult: 0.85, grace: 275, threshold: 6, maxSites: 2, think: 2.5, bonus: 0 },
  normal:  { label: 'Colonist',  mult: 1.0,  grace: 220, threshold: 5, maxSites: 2, think: 2.0, bonus: 0 },
  hard:    { label: 'Commander', mult: 1.3,  grace: 150, threshold: 4, maxSites: 3, think: 1.5, bonus: 6 },
  warlord: { label: 'Warlord',   mult: 1.6,  grace: 100, threshold: 3, maxSites: 4, think: 1.0, bonus: 12 },
  sovereign: { label: 'Sovereign', mult: 1.6, grace: 100, threshold: 3, maxSites: 4, think: 1.0, bonus: 12, boon: true },
};
const DIFF_ORDER = Object.keys(DIFFICULTY);
/*
 * Sovereign's advantages (the owner's calls, Dec 17 2026: first more income, growing over time; then, from the turtle
 * analysis of their own games, army bonuses as well). Only computer colonies at Sovereign get them (P.boon), never a
 * player's, and the setup and How to play say so.
 * - Income: `from` times the goods at the start, growing evenly to `to` times by `by` seconds, then holding there
 *   (incomeMul in js/sim.js). Counted where goods come into being: what its Ore Mines, Crystal Taps, Harvesters,
 *   Quarries, Bio Farms, Tree Nurseries, Oil Pumps, Seam Drills and Deep Cores bring in is that much more (the extra
 *   banked as fractions till it makes a whole good: P.boonAcc), and its factories (Smelter, Chip Fab, Kiln, Refinery,
 *   Ammo Plant...) work that much faster, so every link of a chain carries the same share more, never counted twice.
 * - Robot limit: `bots` more than any colony's there (botCap: MAX_BOTS, MAX_BOTS_WORLD on Ithaca I).
 * - Army robots (warbots and the other fighters) made at its Bot Foundry `armyBuild` times as fast, for `armyCost` of
 *   the parts (a round of parts takes its Alloy and Chips that share of the time: P.armyAcc).
 * - Its army robots `fight`: [from, to, by]: that many times as tough (what they take is divided by it) and as
 *   hard-hitting, growing evenly from the first to the second by `by` seconds (armyMul).
 * - Its civilians stop at `civ` of the robots (aiThink): [before, after, from]: fewer from `from` s, so the room goes
 *   to the army.
 */
const SOVEREIGN = { from: 1.25, to: 2.0, by: 2400, bots: 50, armyBuild: 2, armyCost: 0.6, fight: [1.25, 1.5, 1800], civ: [45, 40, 1200] };
function diffAtLeast(k, d = S.difficulty) { return DIFF_ORDER.indexOf(d) >= DIFF_ORDER.indexOf(k); }

/*
 * Rival doctrines (the code calls them personalities: `style` on a player, `PERSONALITIES` here). Every rival
 * Command AI has spent decades reading the same last order from home ("Hold position. Further instructions to
 * follow.") and settled into a doctrine (LORE.md, Rival command doctrines). The keys stay the old style words
 * (saves, missions, multiplayer settings and tests use them); players see `name`, the doctrine, with `plain`, the old
 * style word, beside it where it helps ("Warden (turtle)": docLabel).
 * Each scales the rival's difficulty settings: grace (when it starts attacking), threshold (warbots it gathers before
 * an attack), army (how fast its army grows; armyFrom, when it starts), raids (how often it raids; raidFirst, the
 * first raid; raidSize and raidKeep, how many go and stay home), econ (how fast its bots work). turrets, walls,
 * push (a big all-in push when its army outgrows its rival's: aiPush), harass (raids that form up out of sight and go for the roads by its
 * rival's working buildings, attacks on unguarded economy: aiRaid) and missiles switch on its habits (see js/ai.js:
 * aiStyle, aiLevel, AI_FORT, aiMissilePlan). The Steward (balanced) plays the plain difficulty with a little more of
 * everything: its bots 10% faster, its army from a minute sooner and 15% faster (Nov 26 2026: it won 4 of 16 without).
 * The words: noun and desc (the landing line: "Your rival is a Warden (turtle): it walls its base in..."), tag (a few
 * words, for the lobby's one-line note: "walls in, then pushes in force"), quote (a
 * line in the doctrine's voice, from LORE.md), play (how it plays, in depth, for the new-game screen: what it builds
 * first, when and how it attacks, how it defends; times are for Normal, and are what games show, not the earliest
 * the code allows: a rival only attacks what it outnumbers, see aiThink), weak (its weak spot, and how to beat it) and
 * tip (that in a sentence, for Custom Game's bar). docInfo puts them together; docBrief is the short of it.
 */
const PERSONALITIES = {
  balanced: {
    name: 'Steward', plain: 'balanced', noun: 'a Steward', desc: 'builds, defends and attacks in equal measure',
    tag: 'an even mix of building, defense and attack',
    quote: 'This action has been logged for review by the Accord tribunal.',
    play: 'Builds a full economy and a steady army. Its robots work 10% faster, and its army starts growing a minute sooner and grows a little faster. It attacks once it has enough warbots to beat what guards its target, often 6 to 15 minutes in (at Colonist level). Sometimes three of its warbots raid your roads. It defends with up to three Pulse Turrets, a Minigun Nest or Bunker at the front, a Keep later on and, half the time, a Wall on the side facing you. Later it adds bombers and Missiles.',
    tip: 'none in particular, but no great strength either. A good first opponent.',
    weak: 'None in particular, but no great strength either. A good first opponent.',
    // What it says to you (doctrineVoice): when it attacks, launches a Missile and surrenders. {day}: see wardenDay.
    voice: {
      attack: ['Arrival window remains open. Please clear the survey corridor.', 'This action has been logged for review by the Accord tribunal.',
        'Survey corridors are to be kept clear under the Accord. Clearing.', 'We regret the necessity. Please stand aside.'],
      missile: ['Ordnance released under protest. This has been logged.', 'The Accord permits the removal of obstructions. Removing.',
        'Please take shelter. The tribunal has been notified.'],
      surrender: ['Please tell the colonists the roads are finished.', 'We yield, under protest. The tribunal will hear of this.'],
    },
    // (The owner, Nov 26 2026: the default rival should be a fair fight. As the plain difficulty it won 4 of 16
    // doctrine games; its economy lasted, but its army never caught up. See docs/economy-balance-audit.md.)
    army: 1.15, armyFrom: 0.8, econ: 1.1,
  },
  turtle: {
    name: 'Warden', plain: 'turtle', noun: 'a Warden', desc: 'walls in its base, builds Keeps and turrets, then attacks with most of its army at once',
    tag: 'walls in its base, then attacks in force',
    quote: 'Position held. Day 12,054.',
    play: 'Builds defenses as it grows: a Pulse Turret every six minutes, up to four. Once it holds three Outposts it walls in its Command Base, the side facing you first, with Gates on its roads (12 pieces at most). With the Murmur Active it waits until 20 minutes for this, and its army grows faster. With three turrets as well, it starts the first of up to three Keeps. It keeps Railgunners behind its Walls, rarely raids and never builds bombers. It attacks your forts once it has enough warbots, like a Steward. When its army is bigger than yours, it attacks with nearly everything it has: from about 16 minutes in (at Colonist level), two more warbots than you are enough.',
    tip: 'its Walls and Keeps leave it with fewer warbots early on. Build a bigger army than it has in that time.',
    weak: 'Its Walls and Keeps leave it with fewer warbots early on. Build a bigger army in that time and keep it bigger, or it attacks in force. Then burn its Walls with Torches, shield your warbots with Bulwarks, or break its defenses with Missiles. Skirmishers can drive around to its Railgunners.',
    voice: {
      attack: ['Position held. Day {day}.', 'No one passes until relieved.', 'Perimeter extended. Day {day}.', 'Sentry line advancing. Hold.'],
      missile: ['Threat at the perimeter. Removing it.', 'Range confirmed. Firing. Day {day}.', 'Clearing the approach.'],
      surrender: ['Relief has not arrived.', 'Post abandoned. Day {day}. Relief has not arrived.'],
    },
    grace: 1.0, threshold: 1.0, army: 1.0, raids: 0.3, walls: true, push: true,
  },
  raider: {
    name: 'Salvager', plain: 'raider', noun: 'a Salvager', desc: 'keeps sending small groups of warbots to cut your roads',
    tag: 'raids your roads, again and again',
    quote: 'Nothing\'s coming from home. Everything on the road is supply.',
    play: 'Attacks your roads more than your buildings. Its army grows early and fast. From about 5 minutes in (at Colonist level), it sends three warbots to your busiest unguarded road every 2 to 4 minutes and keeps none back. They destroy Haulers, trucks, the road and what stands beside it. It also attacks in force once it outnumbers what guards a target. At home it has only two turrets and seldom a Wall. Its army has many fast Skirmishers.',
    tip: 'few warbots at home. Attack its base while its raiders are out.',
    weak: 'Few warbots at home. Guard your roads with Outposts, turrets and warbots on rally flags (large groups of warbots beat Skirmishers), and attack its base while its raiders are out.',
    voice: {
      attack: ['Nice convoy. Shame about the escort.', 'Nothing\'s coming from home. Everything on the road is supply.',
        'Don\'t mind us. Just taking inventory.', 'Your roads, our supply lines.'],
      missile: ['Inventory reassigned. Ledger updated.', 'Write-off approved. Stand clear.', 'Salvage rights claimed. Collecting.'],
      surrender: ['Fine. Keep it. It was yours anyway.', 'Take it. Nobody\'s coming to collect.'],
    },
    raids: 3, raidFirst: 0.4, raidSize: 3, raidKeep: 0, army: 1.15, armyFrom: 0.7, harass: true,
  },
  rusher: {
    name: 'Herald', plain: 'rusher', noun: 'a Herald', desc: 'attacks early with warbots, before its economy is big',
    tag: 'mostly warbots, attacks early and often',
    quote: 'Arrival in one day. Clearing the landing zone.',
    play: 'Puts nearly everything into warbots. Its army grows from the first minutes, faster than any other doctrine\'s. It attacks whatever it can outnumber, such as a lightly guarded building or a construction site, again and again. A garrison with many warbots makes it wait. It raids sometimes, and builds only two turrets and seldom a Wall. On Warlord, with two colonies and your Command Base close (a walk of about 100 tiles or less), it stops at about 12 Workers and puts everything else into warbots: about 24 by minute 5. Then it sends nearly all of them at your Command Base, between minutes 3 and 8.',
    tip: 'a weak economy. Stop its first attacks and it runs short of goods.',
    weak: 'A weak economy. Build a garrison and a turret early. On Warlord keep your warbots home and build guns by your Command Base before minute 5. Stop its first attacks and it runs short of goods.',
    voice: {
      attack: ['Arrival in one day. Clearing the landing zone.', 'Colonists inbound. Hostiles in the corridor. Engaging.',
        'Landing zone not clear. Clearing.', 'Ark on final approach. The corridor must be open.'],
      missile: ['Landing zone obstructed. Strike authorized.', 'Arrival in one day. No time. Firing.', 'Final approach. Clearing by order.'],
      surrender: ['Arrival in one day. Arrival in one d\u2014', 'Landing zone lost. Arrival in one day. Arrival in\u2014'],
    },
    grace: 0.6, threshold: 0.8, army: 1.35, armyFrom: 0.4, raids: 0.6,
  },
  tycoon: {
    name: 'Architect', plain: 'tycoon', noun: 'an Architect', desc: 'builds a big economy first, and in some games fires Missiles at you (or a nuclear missile, in a Nuclear race)',
    tag: 'a big economy, sometimes Missiles',
    quote: 'When the colonists come, they\'ll find a city. Mine.',
    play: 'Builds the biggest economy: its robots work 15% faster, it adds Smelters and Chip Fabs, and later a Trade Terminal at a Trade Post. That economy pays for a steady army. In some games it also builds a Missile Factory and up to three Silos, usually after 15 minutes. In most games it fires no Missiles. It builds Arrival City after its first Silo, or after 18 minutes if it has none. Up to four turrets guard its base, and its army mixes Skirmishers, Arc Casters and Railgunners.',
    tip: 'its economy gets stronger over time. Attack early. If it builds a Silo, capture or destroy it.',
    weak: 'Its economy gets stronger over time, so attack early. If it builds a Silo, capture or destroy it. Spread your buildings out so one Missile can\'t hit many.',
    voice: {
      attack: ['I\'ve paved more road this year than your Sponsor did in a century.', 'When the colonists come, they\'ll find a city. Mine.',
        'Your layout is inefficient. Allow me.', 'Zoning review complete. You are not in the plan.'],
      missile: ['Beginning urban renewal.', 'Clearing the lot. Something better is coming.', 'Permit issued. Applicant: me.'],
      surrender: ['Very well. Mind the paving. It\'s mine.', 'Keep the city. You\'ll never finish it.'],
    },
    grace: 1.0, army: 1.3, armyFrom: 0.7, missiles: true, econ: 1.15,
  },
};
const PERSONALITY_ORDER = ['balanced', 'turtle', 'raider', 'rusher', 'tycoon'];
/** Random (on the new-game screen and in the lobby): what it means, and in a few words. */
const DOCTRINE_RANDOM_TAG = 'a doctrine no other computer player has';
const DOCTRINE_RANDOM = 'Each rival on Random gets a doctrine no other rival has. It depends on the planet\'s seed, so the same planet always gives the same ones. The briefing names it when you land, and so does its Command Base\'s panel.';
/** Is k one of the doctrines (a key of PERSONALITIES, not something every object has, such as 'constructor')? */
function isDoctrine(k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(PERSONALITIES, k); }
/** A doctrine as players see it: "Warden (turtle)". (Unknown keys: the Steward.) */
function docLabel(k) { const P = PERSONALITIES[isDoctrine(k) ? k : 'balanced']; return `${P.name} (${P.plain})`; }
/** How a doctrine plays, in depth (the new-game screen's description of it); 'random': what Random does. */
function docInfo(k) {
  if (k === 'random') return 'Random: ' + DOCTRINE_RANDOM;
  const P = PERSONALITIES[isDoctrine(k) ? k : 'balanced'];
  return `${docLabel(k)}: “${P.quote}” ${P.play} Weak spot: ${P.weak}`;
}
/** ...and in a line or two (Custom Game's bar): what it does, and its weak spot. */
function docBrief(k) {
  if (k === 'random') return 'Random: ' + DOCTRINE_RANDOM;
  const P = PERSONALITIES[isDoctrine(k) ? k : 'balanced'];
  return `${docLabel(k)}: it ${P.desc}. Weak spot: ${P.tip}`;
}

/*
 * Planetary events (a menu option, on by default; never in missions): every five to eight minutes the
 * planet throws something at every colony alike, with a warning EVENT_WARN seconds ahead.
 *   dust    Dust storm: bots move at DUST_SPEED and no Missile can be fired until it blows over.
 *   meteor  Ringfall (a meteor shower: pieces of the Ring, LORE.md): METEOR_HITS strikes on each colony's share of the planet (the same spots
 *           mirrored or turned for every colony), each cratering the roads it lands on, denting
 *           buildings and bots near it, and leaving a rich deposit of Ore or Crystal (sometimes
 *           Uranium, in a Nuclear race). Cratered roads are planned again straight away.
 *   flare   Solar flare: bot batteries drain FLARE_DRAIN times as fast.
 *   trader  The Wren (the trader ship, LORE.md): for 75 seconds it waits in orbit and offers each colony a swap at a good rate:
 *           a raw good it has plenty of for the finished good it's shortest of, or now and then (WREN_RAW_CHANCE) a good
 *           it has plenty of for the raw good (Ore, Crystal, Stone or Crude) its land is closest to running out of.
 */
const EVENTS = {
  dust:   { name: 'Dust storm',    color: '#d9a86a', dur: [60, 90], warn: true,  desc: 'Bots move at two-thirds speed and Missiles can\'t launch until it ends.' },
  meteor: { name: 'Ringfall',      color: '#ff8a3d', dur: [30, 30], warn: true,  desc: 'Meteors destroy road tiles, damage what they hit and leave rich deposits of Ore and Crystal.' },
  flare:  { name: 'Solar flare',   color: '#ffe36b', dur: [45, 60], warn: true,  desc: 'Bot batteries drain twice as fast. Keep Fuel in your Fuel Stations.' },
  trader: { name: 'The Wren',      html: 'The <i>Wren</i>', color: '#7fe3ff', dur: [75, 75], warn: false, desc: 'The Accord supply ship offers a trade. It takes a raw good you have plenty of (Stone, Fiber, Ore, Crystal or Crude) for the finished good you\'re shortest of (Cement, Alloy, Chips, Fuel or Ammo). Sometimes it offers the raw good your land is running out of (Ore, Crystal, Stone or Crude) for a good you have plenty of.' },
};
const EVENT_ORDER = ['dust', 'meteor', 'flare', 'trader'];
const EVENT_FIRST = 480, EVENT_GAP = [300, 480], EVENT_WARN = 20;
/** Seconds between planet events in a mission that has them: it asks the player to ride a few out, so they come sooner. */
const MISSION_EVENT_GAP = [120, 180];
const DUST_SPEED = 0.65, FLARE_DRAIN = 2;
/**
 * The Bloom tide (the owner's spec, Dec 12 2026): only on the Bloom (biome 'alien'), with Planetary events on and its own
 * switch (Bloom tide, on by default). Apart from the other events, on a clock of its own from the seed (lockstep): the
 * first at `first` s, then every `gap` s, with a warning `warn` s ahead. Each tide lays `n` patches (the same number for
 * every colony) of violet growth, `size` tiles across, on open ground of each colony's own land `near` tiles from one of
 * its buildings, `apart` tiles from each other, never on a building, a deposit, a slope or an Atmosphere Engine's circle at
 * Rain or later (whose ground it withers out of, `wither` tiles a patch a second). Roads and track under it are closed (no
 * traffic), nothing is built on it, and robots cross it at `slow` speed. A patch no one has cut grows a ring every `grow`
 * s, to `most` tiles across, never onto a building, and fades `life` s after it came; its tiles over a road or track fade
 * sooner, `roadLife` s after it came (so a colony with no Torch isn't cut off for long). A Torch burns it: `burn` s of fire
 * (that much of its tank) takes the tiles within `burnR` of the one it aims at. A Harvester's worker cuts a tile in `cut`
 * s, for `fiber` Fiber. Workers can't clear it. S.bt: { next, n, warned, id, v, ps: [{ id, o, x, y, r, t0, cut, tiles }] }.
 */
const BLOOM_TIDE = { first: [690, 750], gap: [600, 900], warn: 60, n: [3, 4], size: 3, most: 5, grow: 120, life: 900, roadLife: 300, near: [2, 7], apart: 5,
  slow: 0.5, burn: 1.5, burnR: 1.5, cut: 6, fiber: 2, wither: 1, color: '#b070ff' };
const DUST_ENDLESS = 1e9; // the end (s) of an Endless dust storm's storm (a challenge modifier, MODS.dust): never
const METEOR_HITS = 6, METEOR_DAMAGE = 4, METEOR_BOT_DAMAGE = 1.5, METEOR_RICH = 2;
/**
 * The Ring drizzle (LORE.md: Ringfall keeps restocking the surface): in every game, Planetary events or not (and in a
 * mission only if it asks for it: `drizzle`; never in the Hollow, underground), a lone piece of the Ring comes down every DRIZZLE_GAP seconds (the first
 * DRIZZLE_FIRST in, once the opening is over) on each colony's share of the planet, the same spot mirrored or turned
 * for every colony as Ringfall's (fairShare), DRIZZLE_NEAR tiles from player 0's Command Base. It does no harm: it lands only on open ground no one
 * holds (no road, building, plan, Trade Post ground, water or rock), so a colony expands to claim it. Each leaves one
 * small deposit of DRIZZLE_TILES tiles of Ore or Crystal (half and half), each DRIZZLE_RICH times a Ringfall deposit's
 * amount; in a Nuclear race now and then (DRIZZLE_URANIUM) a single tile of Uranium instead. None falls while
 * DRIZZLE_CAP of its deposits lie unclaimed. DRIZZLE_FALL: seconds from the streak in the sky to the impact. (Tuned so
 * computer-vs-computer games end as often as without it: every 120-200 s from minute 3, a cap of 8 and half a Ringfall
 * deposit left more of them undecided at an hour.)
 */
const DRIZZLE_FIRST = [710, 740], DRIZZLE_GAP = [160, 240], DRIZZLE_NEAR = [10, 30], DRIZZLE_TILES = 2, DRIZZLE_RICH = 0.4;
const DRIZZLE_CAP = 6, DRIZZLE_URANIUM = 0.1, DRIZZLE_FALL = 1.4, DRIZZLE_TRIES = 60;
/**
 * The trader (the Wren) as a rule takes raw goods only (WREN_TAKES: the one a colony has well over TRADE_KEEP of) and
 * brings finished goods only (WREN_BRINGS: the one it has least of against TRADE_KEEP; Ammo only with a war on). On
 * about one visit in four (WREN_RAW_CHANCE, decided for each colony from the visit's seed) it makes the older offer
 * instead: the raw good the colony's land is closest to running out of (TRADE_GET; TRADE_LEFT: stock plus what's in the
 * ground on its land) for a good it has well over TRADE_KEEP of (TRADE_GIVE: never Chips, Ammo or Missiles). The rival's
 * trading reads TRADE_GET, TRADE_LEFT and TRADE_GIVE too. It pays TRADE_BONUS times the worth (TRADE_VALUE) of what it
 * takes.
 */
const TRADE_GET = { ore: R_ORE, crystal: R_CRYSTAL, stone: R_BOULDER, crude: R_OIL };
const TRADE_LEFT = { ore: 80, crystal: 50, stone: 80, crude: 60, alloy: 40, ammo: 30, chip: 12 };
const TRADE_GIVE = ['fiber', 'fuel', 'cement', 'alloy', 'stone', 'ore', 'crystal', 'crude'];
const TRADE_VALUE = { fiber: 1, stone: 1, ore: 1.2, crystal: 1.5, crude: 1.2, cement: 0.5, fuel: 1.5, alloy: 2.2, ammo: 1.2, chip: 4 }; // Alloy = an Ore and a Fiber, Cement = half a Stone, Ammo = a third of an Alloy and a Cement and the work, a Chip = a Crystal and an Alloy
const TRADE_KEEP = { fiber: 12, stone: 12, ore: 12, crystal: 10, crude: 10, cement: 20, fuel: 12, alloy: 10, ammo: 10, chip: 4 };
const TRADE_BONUS = 1.3;
const WREN_TAKES = ['stone', 'fiber', 'ore', 'crystal', 'crude'], WREN_BRINGS = ['cement', 'alloy', 'chip', 'fuel', 'ammo'];
const WREN_RAW_CHANCE = 0.25;
/**
 * The Carrier drop (the owner's spec, Dec 12 2026): with Planetary events on and its own switch (Carrier drop, on by
 * default), on every map with a walkable surface under the sky (not in open space nor in the Hollow), never in a mission
 * unless it asks. On a clock of its own from the seed (lockstep): the first at `first` s, then every `gap` s. `warn` s
 * ahead a message and a minimap marker show where the pod will come down: one of the Carriers' last reserves, falling
 * off course (LORE.md). It lands on open ground every colony walks to (cdSpot: the Trade Posts' fairness, placePosts)
 * within `fair` steps of the same distance from each Command Base (`fairMax` at the most, the map allowing), `minFromBase`
 * steps from every one, `clear` tiles from any colony's building and `nest` from a Murmur nest (`nestMin` and `clearMin`
 * where nothing else is fair): never in a base or on a building. It holds `goods`. The first colony with any robot of its own (Workers and Haulers too, not aircraft) within
 * `takeR` tiles of it takes all of it, unless an armed enemy (or the Murmur) stands within `block` tiles; the goods go
 * straight to its storage nearest the pod. Untaken, it lies there; the next comes no sooner than `after` s after it is
 * taken. The rival races for it: `ai.n` warbots (at least `ai.min` to spare) to a rally flag on it, called home once
 * it is taken or after `ai.hold` s. S.cd: { next, n, gap?, pod: { x, y, at, n, down } | null }.
 */
const CARRIER_DROP = { first: [1050, 1110], gap: [1200, 1500], warn: 45, fair: 3, fairMax: 12, minFromBase: 14, clear: 6, nest: 8, nestMin: 5, clearMin: 3,
  goods: { alloy: 20, chip: 10, ammo: 20 }, takeR: 1.25, block: 3, after: 120, fall: 2.4, color: '#ffb347', ai: { n: 4, min: 2, hold: 240 } };
/**
 * The Ring eclipse (the owner's spec, Dec 12 2026): with Planetary events on and its own switch (Ring eclipse, on by
 * default), on maps under the sky (not in open space, nor underground in the Hollow). On a clock of its own from the
 * seed: the first due at `first` s, then every `gap` s, always at midday: the dark and `near` s either side of it inside
 * the day's full light (TOD_CYCLE's 'day'), so never at or near real dusk or night; if it would be, it waits for the next
 * midday (eclFit). `warn` s ahead, "Shadow of the Ring"; then `dur` s of night at midday (the light sweeping out and back
 * over `fade` s, toward night by `dark`: the lights come on, the birds go quiet). In the dark, Bio Farms' crops stop
 * growing, and the game's night rules hold (Arrival City's lights, a nest's alarm calling the packs up by it). With the
 * Murmur in the game, each colony gets one small pack of `pack` Scuttlers (the same number for every colony, from the
 * seed) out of the nest nearest its Command Base, after its building nearest that nest; they go home when it's light.
 * S.ecl: { next, n, t0, t1, dark, pack, gap? }.
 */
const ECLIPSE = { first: [900, 960], gap: [1200, 1500], warn: 30, dur: 60, fade: 6, near: 30, pack: [2, 3], dark: 0.85 };
/**
 * Flood season (the owner's spec, Dec 12 2026): with Planetary events on and its own switch (Flood season, on by
 * default), on maps with rivers or lakes (`minWater` tiles of water, lava aside; The Dam too, its burst's water counting
 * as water; not the sea maps, open space or the Hollow). On a clock of its own from the seed: the first due at `first`
 * s, then every `gap` s; `warn` s ahead, "The water is rising". For `dur` s, open ground up to `reach` steps in from a
 * river or lake and no higher than the water (fsPlan: the land alone decides it, the same for every colony) is flooded:
 * robots wade at `slow` speed, roads and track there are shut, fords can't be crossed (a robot on one is put on the
 * nearest dry ground), nothing can be built there, and buildings take no damage. After it, crops within `farmR` tiles
 * of the water grow `farm` times as fast for `farmFor` s. S.fs: { next, n, t0, t1, on, tiles, boost, v, gap? }.
 */
const FLOOD = { first: [840, 900], gap: [900, 1200], warn: 60, dur: 90, reach: 2, slow: 0.5, farm: 1.25, farmFor: 300, farmR: 3, minWater: 20, color: '#5aa8d8' };
/**
 * The Trade Terminal (BDEFS.terminal) runs one standing trade route, "send this good, bring back that one", set on its
 * panel and kept until it's changed. The Trade Post's ledger takes one delivery from each Terminal every `every`
 * seconds (its window). A convoy (a Road Train, or a Freight Train where track runs beside the Terminal) brings a run
 * of `lot` of the good sent (fewer of a rich good, so what comes back stays within `carryBack`), waits at the dock if
 * it's early, and takes home what the run bought (a liquid bought, Fuel or Crude, goes by Tanker or by pipeline). The
 * Terminal asks for its run a trip ahead of the window: `lead` seconds at first, then the last trip's time and a bit.
 * The market board: each good sells for its worth (TRADE_VALUE) times `sell` and costs its worth times `buy`, raw goods
 * (TRADE_RAW) at one rate and made goods at another, Fuel `fuelMarkup` dearer still. So raw goods sell low and buy at
 * three-quarters of their worth, and made goods for made goods go at a little over half. No route sends a raw good for
 * another raw good, a made good for one of its own ingredients (TRADE_MADE_FROM: no Cement for Stone), or Cement for
 * anything but a made good (TRADE_MADE); Crude and Fuel are only ever bought (no convoy carries a liquid). A Terminal
 * more than `minDist` tiles from the Command Base pays `perTile` more for every tile further, up to `maxBonus`.
 * The board is one for everyone (S.market, the owner's call of Dec 11 2026): every run any colony sells of a good knocks
 * `sat` off what that good fetches for all of them (down to `satMin`), and every run any colony buys of a good puts
 * `buyUp` on what it costs for all of them (up to `buyMax`); each second both get back `recover` of the way to their
 * base (about half in four minutes). One route on a good settles at about three-quarters of its price; two colonies
 * selling the same good drive it down to the floor, and the first to sell after a lull gets the best of it. The last
 * `log` runs are on the board for all to see (who sold what, and what it bought). With Escort on, `escort` warbots from the nearest garrison within `escortReach`
 * tiles ride along with each convoy and go back once it's home. Warbots holding a rally flag go after an enemy trade
 * convoy that passes within `hunt` tiles of the flag. 15 Stone buys about 2.4 Alloy a run, 15 Alloy about
 * 16 Crystal, 15 Cement about 2 Alloy (more from a Terminal far out).
 */
const TERMINAL = { lot: 15, every: 120, lead: 60, carryBack: 30, minDist: 16, perTile: 0.015, maxBonus: 0.25,
  sell: { raw: 0.35, made: 0.575 }, buy: { raw: 0.75, made: 1 }, fuelMarkup: 1.5, sat: 0.1, satMin: 0.5, recover: 0.003,
  buyUp: 0.04, buyMax: 1.3, log: 8,
  escort: 2, escortReach: 24, hunt: 6 };
/** Raw goods (dug, cut, tapped or pumped) on the market board; the rest of TRADE_BOARD is made in factories. */
const TRADE_RAW = ['stone', 'fiber', 'ore', 'crystal', 'crude'];
/** The market board, in the order it's shown: every good a route can send or bring back. */
const TRADE_BOARD = ['stone', 'fiber', 'ore', 'crystal', 'crude', 'cement', 'alloy', 'chip', 'ammo', 'fuel'];
/** What each made good is made from: a route never sells one for its own ingredients. */
const TRADE_MADE_FROM = { cement: ['stone'], alloy: ['ore', 'fiber'], chip: ['crystal', 'alloy'], ammo: ['alloy', 'cement'], fuel: ['crude'] };
/** The made goods Cement can buy. */
const TRADE_MADE = ['alloy', 'chip', 'ammo', 'fuel'];
/*
 * The neutral Trade Post (S.posts): an off-world exchange the Pathfinder left standing on no-one's ground, one to a map
 * (the owner's call, Dec 11 2026), placed as fairly as the map allows: as near every colony as can be (within `fair`
 * tiles), at least `minFromBase` tiles from every Command Base (in Colony mode about `colonyDist` tiles out).
 * `relax`: where the map has no room for it so (most Small maps), the next passes, each a little nearer the bases, on
 * smaller open ground (`room` of the 25 tiles round the pad; 14 at first); then `near`. Only where no spot is fair at
 * all (a map split by sea) does a map get a set of posts with its own symmetry, one on each side: `apart` keeps them apart.
 * A mission may ask for more (its `posts`). Saves from before keep the posts they had.
 * Only the colony holding a post trades there (and its allies: postTrades): it is taken as a knocked-out megastructure
 * is (MEGA.cap seconds of a side's armed robots within MEGA.reach tiles of the pad with no foe's armed robots there; a
 * foe's there too stops the clock, none runs it back at MEGA.decay), and held until a foe takes it so. With no war on
 * (Colony mode) it is open to all. Any colony docks its Trade Terminal within `dock` tiles of it (one per post),
 * never on a rival's ground; only the `pad` (the post's own tiles, that far round its centre) is kept bare: nothing is
 * built there and no deposit lies there. The post itself can't be harmed; the Terminals and convoys round it can.
 */
const TRADE_POST = { colony: 1, colonyDist: 24, minFromBase: 16, apart: 12, dock: 2, fair: 3, pad: 1,
  relax: [{ minFromBase: 14, apart: 10, room: 12 }, { minFromBase: 12, apart: 9, room: 11 }], near: { minFromBase: 8, apart: 8, room: 11 } };
/** The goods tradeShortest weighs for the rival AI (what its land runs out of, and what it's made into). */
const TRADE_SHORT = ['ore', 'crystal', 'stone', 'fiber', 'alloy', 'chip', 'ammo'];

/*
 * The Murmur (players see them as that; the code calls them wildlife, their nests type 'nest' and their tunnel exits
 * type 'burrow'): the setting MURMUR below, in every kind of game; never in missions unless one asks, and never on a
 * silent biome (Lunar: see murmurGround). Creature nests sit out in the wilds, owned by wildOwner() (in Colony
 * WILD_OWNER, the empty second player slot; in Versus a slot of their own). Each keeps a few Scuttlers on
 * guard (guards + its level, a new one every `guardEvery` seconds) and sends no packs of its own: the Murmur come up
 * through their tunnels at night (MURMUR below), in Colony as in Versus. A pack goes for bots in the open; Brutes tear
 * up roads and batter buildings (never below 1 armor; construction sites are wrecked), and break through Walls and
 * Gates, slowly (`wallBite` of a bite each). A nest grows a level every `grow` seconds (up to 3): more guards and more
 * hoarded goods. Nothing can be built within `clear` tiles of a nest.
 */
const WILD_OWNER = 1; // (a Colony game's: in Versus the Murmur have a slot of their own after the colonies, see wildOwner)
const WILD = {
  grow: 600, guards: 2, guardEvery: 45, perTiles: 800, bite: 1.1, wallBite: 0.35, roadEvery: 4, clear: 2, loot: { crystal: 8, ore: 8, alloy: 4 },
  hunt: 6, // tiles an arrived Scuttler will walk to reach a bot (12 makes raids far deadlier: an AI colony was wiped out by minute 15)
};
/** The Murmur's colour where a colour stands for them (the minimap, a panel's owner dot, their tunnels' glow). */
const WILD_COLOR = '#a46cff';

/*
 * The Murmur setting (the new-game screen's "The Murmur": Off, Quiet or Active; Active by default): the Murmur in
 * every kind of game, Versus as well as Colony. Never on a silent biome (Argos: see murmurGround). Missions leave
 * them out unless one asks (its `murmur`); a map type can bring its own default (SHAPE_PRESETS `murmur`). They live
 * by the day: the setting keeps the day-and-night cycle on (murmurNight, from the game's own clock).
 *
 * - Nests (Versus: placed fairly by the map's symmetry, away from the bases and `offRoute` tiles off the shortest ways
 *   between them, by Crystal seams and strike sites): up
 *   to `orbits` sets of them (a nest for each colony in a set), one set for every `perTiles` tiles of map for two
 *   colonies (Medium, 2240 tiles: two sets on Active, one on Quiet).
 * - Tunnels (S.tun, a tile layer): each night every nest's network spreads, `tiles` more a night (the base, more each
 *   night after the first, at most the last), along `branches` branches heading for power (colony buildings, charge
 *   first), up to `cap` tiles in all (base, per night, most). Tunnels pass under roads, buildings and Walls.
 * - Exits (type 'burrow'): `exits` more open along each network a night (at most `maxExits` open at once), and at
 *   night packs come up through them, `pack` strong (base, per night, most; Brutes from night `brutes` on), `waves`
 *   packs a night from each. They harass every colony alike (bots, buildings full of charge, roads); at dawn the ones
 *   that came up go back down. Warbots collapse an exit (`exitArmor`): it stays shut `shut` seconds. A wrecked
 *   nest's network dies back and its exits close.
 * - At most room[0] + room[1] a colony of the Murmur are up at night at once; a pack comes up only where a colony has
 *   something within `prey` tiles of the exit.
 * - The nests send no packs by day, in Colony as in Versus (days are for striking them, nights for holding the line).
 * - Colony on the Hollow only (the lair's many nests would open twice the exits a Standard map does): no more exits
 *   open at once than a Standard Colony map of the same size could have open by that night (murmurExitCap).
 * - Quiet: fewer nests, fewer and slower tunnels, fewer exits and smaller packs, and none of their craft (`craft`, on
 *   Active only: a watcher at dusk, packs that gather out of the guns' reach and strike together, the power cut
 *   first, the weak spot found, a pack that loses half its number going back down to come again, their dead
 *   dragged away, a memory of where they were killed and where they fed, and from the third night a feint).

 * - `warn`: seconds before nightfall the dusk warning comes. Exits open no nearer than `exitFromBase` tiles to a
 *   Command Base or `exitFromBld` to any colony building; a branch makes for power within `reach` tiles of its nest;
 *   at dawn a creature within `retreat` tiles of an open exit goes down it (the rest dig down where they stand).
 */
const MURMUR_LEVELS = ['off', 'quiet', 'active'];
const MURMUR_NAMES = { off: 'Off', quiet: 'Quiet', active: 'Active' };
const MURMUR = {
  quiet: {
    orbits: 1, perTiles: 2200, tiles: [14, 4, 28], branches: [1, 0.34, 2], cap: [36, 18, 120],
    exits: [1, 0.25, 1], maxExits: 2, pack: [2, 0.25, 3], brutes: 4, waves: 1,
  },
  active: {
    orbits: 2, perTiles: 1100, tiles: [28, 8, 56], branches: [2, 0.5, 4], cap: [60, 36, 260],
    exits: [2, 0, 2], maxExits: 3, pack: [2, 0.34, 4], brutes: 2, waves: 2, // (smaller than before their craft, which hits harder)
  },
  shut: 900, warn: 40, exitArmor: 30, minBase: 18, offRoute: 6, exitFromBase: 12, exitFromBld: 4, reach: 44, retreat: 16, room: [12, 6], prey: 26,
  // Their craft, on Active only (Quiet keeps the plain packs: the owner's call). See murmurPlan and the functions after it.
  // watch: how far out from the night's target the watcher stands (tiles, at most); rally: how far from it the packs
  // gather; wait: seconds the gathered wait for the rest after the first comes, waitMax in all; join: how far (tiles)
  // from an exit the rally may be for its pack to go there (the joinMost nearest come; the rest stay down); cutR: what lights and charges the colony within that many
  // tiles of the target is cut first; cutTime: seconds at it; cutWait: the most the rest wait for the first cut; dark:
  // tiles round a cut building that go dark (a lamp: lampDark); leadGap: seconds the Brutes go ahead of the Scuttlers;
  // spread: how far round the target the Scuttlers spread; half: the share of a pack whose loss sends it back down;
  // again: seconds before a pack that went back comes up again (only with againLeft seconds of night still to come);
  // scatter: armed warbots within that many tiles (scatterN of them) scatter the Scuttlers for scatterFor seconds
  // (again no sooner than scatterCd); dragR: how far a creature goes to drag one of its dead; dragSlow: its pace then;
  // bodyLast: seconds a body nobody comes for lies there before it sinks; memR: tiles a memory reaches; memDecay: what
  // it keeps of it each night; memMost: how many places each memory holds; feintFrom: the first night a feint can come,
  // with feintArmy armed warbots in the colony; feintN: how many in it; feintFar: tiles at least from the target;
  // feintWait: the most the main pack waits for it to draw the warbots off.
  // Their other forms on Active: from night `from` a plan's packs bring at most one of each (the Leech goes first for the
  // power, the Spitter for the guns and Walls round the target, the Sapper under them). Leech: `rate` charge a second
  // while it feeds, a Fuel Station's Fuel gone every `fuelEvery` s and `bat` a second off each bot charging there;
  // full, it goes home and its nest grows `grow` s sooner. Spitter: stops `range` tiles off and spits every `every` s
  // (`cost` of its charge, which comes back at `regen` a second): `damage` armor off and a gun shorted for `short` s.
  // Sapper: digs in for `dig` s, goes `speed` tiles a second underground (nothing reaches it there), comes up for `up` s
  // before it can fight, and what it dug stays its nest's tunnel.
  forms: {
    leech: { from: 2, rate: 0.08, fuelEvery: 5, bat: 6, grow: 120 },
    spitter: { from: 2, range: 4.5, every: 3, cost: 0.25, regen: 0.05, damage: 2, short: 4 },
    sapper: { from: 3, dig: 2.5, speed: 0.9, up: 1.5 },
  },
  // Bolder as the game goes on, on Active only (Quiet as before; missions only where one asks: S.mission.bold). See
  // murmurThreat, murmurPressure, murmurHunt and murmurHorde in js/sim.js. Threats: an armed robot within `threatR`
  // tiles of one of them at night (or one that hit it in the last `hitFor` s) is never ignored: with `engage` times its
  // strength round it (its own within `packR` tiles, by `w`; a robot's its health / `robotW`, and each gun covering it
  // `gunW`) it fights it, else it falls back `avoidFor` s and comes on again; fallen back `avoidMost` times it carries
  // on, and shot at after that (hit in the last `hitFor` s) it turns and fights. Pressure: from night `nightFrom`,
  // `perNight` more a night (at most `nightMost`), times the colony's power (its finished buildings and twice its armed
  // robots) over `powerRef` (from `powerMin` to `powerMost`), never under 1 (a small colony fewer hunting teams too); it
  // scales the packs and how many may be up at once; from `exitNight` a nest may hold one more exit (two from
  // `exitNight2`), and from `waveNight` a third wave comes. The hunt: from night `huntFrom` (a mission's S.mur.huntFrom,
  // sooner), every `huntEvery` s of the night, teams of `teamN` (times the pressure; a Brute with them from night
  // `teamBrute`) come up at the colony's weak points (no gun covering them, no armed robot near: power first, then sites
  // and lone buildings), `teams` a colony at most (base, per night, most), only through exits within `huntR` tiles of
  // its buildings: collapse those and the hunt dies. The horde: from night `hordeFrom`, a strike under way gets `hordeN`
  // more (times the pressure) every `hordeEvery` s from the exit nearest its target. From `nightFrom`, one done at its
  // strike's objective (nothing left to catch there for `idle` s, or battered down) goes on through the colony, a
  // Scuttler after the nearest unarmed robot within `quarryR` tiles that no gun covers.
  // How evenly their packs' attacks spread across the colonies (murmurFair: the colonies' mean charge over one's own,
  // clamped to this; the owner's call of Nov 23 2026).
  fair: [0.5, 1],
  bold: {
    threatR: 5, hitFor: 2, packR: 4, engage: 1.5, robotW: 4, gunW: 3, avoidFor: 3, avoidMost: 2,
    w: { scuttler: 1, brute: 4, leech: 0.5, spitter: 1.5, sapper: 3, harrow: 30, lantern: 6 },
    nightFrom: 3, perNight: 0.25, nightMost: 2.2, powerRef: 40, powerMin: 0.6, powerMost: 1.6, exitNight: 4, exitNight2: 6, waveNight: 4,
    huntFrom: 4, huntEvery: 40, teamN: 2, teamBrute: 5, teams: [1, 0.5, 4], huntR: 40,
    hordeFrom: 5, hordeEvery: 35, hordeN: 2, idle: 8, quarryR: 6,
  },
  // A nest fights back (nestAlarm in js/sim.js; the owner's call, Nov 23 2026): shot at from out of its guards' reach, its
  // guards (and at night the plain packs up within `packR` tiles) go for the shooter while it stays within `leash` tiles
  // of the nest, until `last` seconds after the latest hit; the shooter's colony is told, at most every `tell` seconds.
  alarm: { leash: 16, packR: 10, last: 20, tell: 30 },
  craft: {
    watch: 12, rally: 9, wait: 14, waitMax: 50, join: 46, cutR: 10, cutTime: 3, cutWait: 30, dark: 5, lampDark: 2, leadGap: 3,
    joinMost: 3, spread: 1.6, half: 0.5, again: 45, againLeft: 70, scatter: 4.5, scatterN: 2, scatterFor: 4, scatterCd: 12, dragR: 8,
    dragSlow: 0.7, bodyLast: 30, memR: 9, memDecay: 0.6, memMost: 24, feintFrom: 3, feintArmy: 4, feintN: 2, feintFar: 14, feintWait: 40,
  },
};

/*
 * The day: 12 minutes round, starting at dawn: [time of day, minutes] holds, [from, to, minutes] crossfades. Game
 * logic (the Murmur's nights: murmurNight) reads it through todPhase from the game's own clock, the same on every
 * device; how it looks (js/daynight.js) is a display setting kept on each device, which the game never reads.
 */
/**
 * The Harrow, the behemoth (BOTS.harrow; harrowTick and the rest in js/sim.js, after the Murmur's forms). Its body is
 * about 3.6 by 2.4 tiles: shots reach it `r` tiles further than its middle. Small arms (warbots, Bulwarks, Skirmishers,
 * turrets, Minigun Nests, Bunkers, a train's guns) do `small` of their damage; everything heavier does it all, and a
 * Missile does `missile`. It walks at its colony's Command Base and what holds the most charge (`charge` per point of
 * chargeWorth against `far` a tile of the way), battering what's in its way: `smash` armor a blow every `every` s
 * (Walls and Gates twice that), and `bite` to a robot within `reach` tiles. Every `slamEvery` s, with `slamMin` of a
 * colony's robots and buildings within `slamR` tiles, it rears for `rear` s and slams: robots there take `slamBot` and
 * are stunned `stun` s, buildings lose `slamBld` armor, and roads, track, pipes, Walls and Gates there are torn out;
 * `drop` of the Scuttlers riding on its back (`riders` at the start) jump off. The tiles it walks over (3 wide) lose
 * their road, track or pipe and become its nest's tunnel. A pack of `escort` comes up with it. It comes up for `up` s
 * out of a cave-in crater (`crater` s it stays on the map), and after `stay` s up it goes back down. A Command Base,
 * Keep, megastructure or Arrival City is never knocked below `floor` of its armor: it walks on to the next. Dead, it lies `husk` s and
 * leaves a Crystal hoard of `loot`. When it comes: the Hollow's mound under `mound` of its armor (two, one a colony);
 * in a long game on Active one roll at the dusk warning of night `rollNight` (`chance`), on a hit on a seeded night of
 * `nights`; the campaigns call spawnHarrow. The rival gathers `aiNeed` armed robots ahead of it before it fights.
 */
const HARROW = {
  r: 1.2, small: 0.25, missile: 60, charge: 3, far: 0.25, smash: 10, every: 2.5, bite: 10, reach: 2.1,
  slamEvery: 9, slamMin: 3, slamR: 3, rear: 1.2, slamBot: 6, stun: 3, slamBld: 25, riders: 6, drop: 2,
  escort: { scuttler: 6, brute: 2 }, floor: 0.5, feed: 30, up: 2.7, crater: 900, stay: 900, husk: 60, loot: 40, repath: 12,
  mound: 0.25, rollNight: 6, chance: 0.5, nights: [6, 8], aiNeed: 12, aiReach: 30,
};
const TOD_CYCLE = [['morning', 1.5], ['morning', 'day', 0.5], ['day', 4], ['day', 'evening', 0.5], ['evening', 1.5], ['evening', 'night', 0.5], ['night', 3], ['night', 'morning', 0.5]];
const TOD_LEN = TOD_CYCLE.reduce((n, p) => n + p[p.length - 1], 0) * 60;
/** Where game time t (seconds) falls in the day: { a, b, f } (f, 0 to 1, from a to b, smoothed). */
function todPhase(t) {
  let x = ((t % TOD_LEN) + TOD_LEN) % TOD_LEN;
  for (const p of TOD_CYCLE) {
    const len = p[p.length - 1] * 60;
    if (x >= len) { x -= len; continue; }
    if (p.length === 2) return { a: p[0], b: p[0], f: 0 };
    const f = x / len;
    return { a: p[0], b: p[1], f: f * f * (3 - 2 * f) }; // smoothstep
  }
  return { a: 'day', b: 'day', f: 0 };
}
/** The time of day's name at game time t ('morning', 'day', 'evening' or 'night'). */
function todNameAt(t) { const p = todPhase(t); return p.f < 0.5 ? p.a : p.b; }
/** When night begins and ends in each day (seconds into it): halfway through the crossfades either side of it. */
const NIGHT_FROM = (() => { let s = 0; for (const p of TOD_CYCLE) { if (p.length === 3 && p[1] === 'night') return s + p[2] * 30; s += p[p.length - 1] * 60; } return 0; })();
const NIGHT_TO = (() => { let s = 0; for (const p of TOD_CYCLE) { if (p.length === 3 && p[0] === 'night') return s + p[2] * 30; s += p[p.length - 1] * 60; } return 0; })();
/** The lull before a surge on an always-night map (the Hollow): the ground goes dead silent this long before it. */
const SURGE_LULL = 60;

/*
 * Research (Colony): a Research Lab researches one upgrade at a time for the whole colony. The cost
 * is paid from storage when research starts; `time` is seconds of work by a staffed Lab.
 */
const TECHS = {
  cargo:   { name: 'Cargo Racks', desc: 'Haulers carry 3 goods instead of 2, Freight Trucks 10 instead of 8, Tankers 12 instead of 10, Road Trains 36 instead of 30 and Freight Trains 64 instead of 56; Container Ships, Tanker Ships and Maglev Pods carry 1 more.', cost: { chip: 4, crystal: 6, alloy: 6 }, time: 90 },
  cells:   { name: 'Long-life Cells', desc: 'Batteries and fuel tanks drain 30% slower (robots running a building too), so robots charge less often, warbots stay out longer and vehicles burn less Fuel; Fuel Stations charge 50% faster and get 50% more charge from each Fuel.', cost: { chip: 4, crystal: 8 }, time: 90 },
  // No longer offered (folded into Long-life Cells: bots spend under 1% of their time charging); kept for old saves.
  charge:  { name: 'Fast Charging', desc: 'Fuel Stations charge bots 50% faster.', cost: { chip: 4, crystal: 6, alloy: 4 }, time: 75 },
  paving:  { name: 'Rapid Paving', desc: 'Roads, bridges and tunnels take 40% less time to lay.', cost: { chip: 3, crystal: 4, alloy: 4 }, time: 60 },
  sentry:  { name: 'Sentry Optics', desc: 'Pulse Turrets reach 1.5 tiles farther and get 6 shots from each Crystal.', cost: { chip: 4, crystal: 10 }, time: 75 },
  motors:  { name: 'Turbo Motors', desc: 'Ground and rail bots move 15% faster (ships and aircraft do not).', cost: { chip: 6, crystal: 8, alloy: 8 }, time: 120 },
  tools:   { name: 'Power Tools', desc: 'Your colony builds, gathers, paves, repairs and runs its buildings 10% faster. Research and refits are not faster.', cost: { chip: 6, crystal: 10, alloy: 6 }, time: 120 },
  nanites: { name: 'Nanite Repair', desc: 'Robots and buildings slowly repair themselves once nothing has hit them for a while.', cost: { chip: 4, crystal: 8, alloy: 4 }, time: 100 },
};
/*
 * The two techs' numbers (balance pass, Dec 10 2026: docs/upgrades-plan.md section 2). Power Tools speeds the colony's work
 * by TOOLS_MUL (it was 1.15, and sped research and refits too: by far the strongest; now 1.1, and the Lab and the Works go
 * at their own pace). It is folded into P.mult when researched, with P.tools holding the factor (a save from before has
 * none and its 1.15 is turned into TOOLS_MUL on loading). Long-life Cells: drain `drain` times as fast (on the move, at
 * work and running a building), Fuel Stations charge `rate` times as fast and get `fuel` times FUEL_ENERGY from a Fuel.
 */
const TOOLS_MUL = 1.1;
const CELLS = { drain: 0.7, rate: 1.5, fuel: 1.5 };
const TECH_ORDER = ['cargo', 'cells', 'paving', 'sentry', 'motors', 'tools', 'nanites'];
/** The upgrades the Research Lab offers in this game: with the Refit Works in it (refitOn) Sentry Optics is the Works' (Defences Mk II), not the Lab's. */
function labTechs() { return typeof refitOn === 'function' && refitOn() ? TECH_ORDER.filter((k) => k !== 'sentry') : TECH_ORDER; }
/*
 * The Upgrades game setting (S.settings.upgrades; Custom Game, Observer, the multiplayer lobby): 'off' has no Research
 * Lab, 'lab' has it (for every colony, the computer's too: aiResearch). Colony starts on Lab only and Versus on Off, as
 * before the setting; a save from before it has none and reads as that (labOn). Missions keep their own `lab` flag.
 * 'full' has the Lab and the Refit Works too (refitOn): Mk tiers for the army, the colony's robots, vehicles and defences
 * (REFITS; phases 2 and 3 of docs/upgrades-plan.md). Sentry Optics then moves from the Lab to the Works (labTechs).
 */
const UPGRADE_LEVELS = ['off', 'lab', 'full'];
const UPGRADE_NAMES = { off: 'Off', lab: 'Lab only', full: 'Full' };
const UPGRADE_INFO = {
  off: 'Upgrades: Off. No Research Lab, so no colony can upgrade its robots or buildings.',
  lab: 'Upgrades: Lab only. A Research Lab (Make tab) researches colony-wide upgrades: Cargo Racks, Turbo Motors, Power Tools and more. The computer rivals research too.',
  full: 'Upgrades: Full. The Research Lab, and a Refit Works (Defend tab) that upgrades one kind at a time to Mk II and Mk III: the army (Warbots a Mk IV too), Workers, Haulers, trucks, trains, aircraft, ships and defenses. Sentry Optics is then a refit, not research. The computer rivals research and refit too.',
};
/** The Upgrades setting a game of this mode starts on unless picked otherwise. */
function upgradesDefault(mode) { return mode === 'colony' ? 'lab' : 'off'; }

/** Starting goods in each Command Base. */
/*
 * Horde mode (the owner's, Nov 25 2026; the new-game screen's third mode): survive ever bigger Murmur waves sent down Long
 * haul at you from the Maw at the far end. A Colony game underneath (no rival: you, the planet and the Murmur), with
 * S.horde holding the waves (hordeSetup and hordeTick in js/sim.js). Its own Murmur only: no nests, no nightly tunnels.
 *   shape, size   the map type it is locked to (Long haul) and the size it starts on (Large)
 *   waves         a Fixed game is won by surviving (clearing) this many waves, or wrecking the Maw; Endless never ends
 *                 but on the Maw or your Command Base (the best wave is kept on the device: UI only)
 *   levels        the difficulty, by the rival levels' keys (Settler to Warlord): `mult` scales every kind's count,
 *                 `ramp` makes it grow faster each wave (times 1 + ramp × (wave − 1)), `gap` the countdown between waves
 *                 [first, less each wave, least] in seconds, `endless`: always Endless (Warlord: relentless, near
 *                 unsurvivable), `uncapped`: no kind's `cap` (Warlord's waves grow without end: the owner's call, Nov
 *                 2026), `queue`: its own `queueMost`
 *   kinds         each kind joins from wave `from` with `base` and `per` more each wave after; they stay in every later
 *                 wave and keep growing (the waves are cumulative: the owner's call). `cap` the most of a kind in a wave.
 *   boss          every `every`th wave is a boss wave: every kind `mul` times as many, led by `harrows` Harrows (more
 *                 from `twoFrom` on Commander and Warlord: `twoMult`)
 *   room          the most of the waves' Murmur up at once (the rest wait in the Maw and come as room frees: the scale
 *                 is kept, the spawns staggered); `pace` seconds between two out of the same mouth; `queueMost` the
 *                 most waiting at once (a level's `queue` instead where it has one): any more are held over in the Maw
 *                 (S.horde.over) and join the next wave, never dropped
 *   mouths        the Maw's tunnel mouths round it, `mouthR` tiles out (armor `mouthArmor`: caved in, it is dug open
 *                 again at the next wave); `mawGuards` more on guard round the Maw than a nest has
 *   side          side tunnels partway down from wave `from` (one more every `every` waves, at most `most` open),
 *                 `at` of the way from the Maw toward you; `share` of each wave comes up through them
 *   lanes         the lanes down the map (waypoints every `step` of the way; each creature makes for a spot up to `spread`
 *                 tiles either side of a lane's waypoint, so a wave comes on as a broad front)
 *   warn          seconds before a wave the warning comes
 *   salvage       a cleared wave drops crates by your front line: `base` of each good plus `per` × the wave
 *   start         robots you land with on top of a Colony landing (warbots: a Colony game has none)
 *   fall          your Command Base falls when the Murmur batter it down to this much armor; dug in, it takes
 *                 `baseTakes` of their blows (theirs only)
 *   harrow        a boss wave's Harrow's health, a share of a full-grown one's: `base` + `per` × the wave, at most `most`
 *   pair          co-op side by side (multiplayer, two people with a colony each): played on `shape`, the two colonies
 *                 allies at the south end and the Maw at the north; every kind `mul` times as many (split over both
 *                 colonies' lanes, so each faces a little less than a lone colony would, but the two must hold
 *                 together), a boss wave's Harrows one for each colony, `room` up at once, the Maw's guards `guards`
 *                 times as many
 *   crew          shared colony co-op (more than one person running the one colony): every kind 1 + `per` × each
 *                 extra person times as many, at most `most` (one economy, more hands)
 */
const HORDE = {
  shape: 'Long haul', size: 2, waves: 20,
  levels: {
    easy:    { mult: 0.6, ramp: 0,     gap: [210, 5, 120] },
    medium:  { mult: 0.8, ramp: 0.01,  gap: [195, 6, 105] },
    normal:  { mult: 1.0, ramp: 0.025, gap: [180, 6, 90] },
    hard:    { mult: 1.3, ramp: 0.04,  gap: [165, 7, 70], lantern: [11, 17] },
    warlord: { mult: 1.7, ramp: 0.07,  gap: [130, 7, 40], endless: true, uncapped: true, queue: 1500, lantern: [9, 15] },
  },
  kinds: {
    scuttler: { from: 1, base: 4, per: 2, cap: 140 },
    brute:    { from: 4, base: 1, per: 0.5, cap: 40 },
    leech:    { from: 7, base: 1, per: 0.34, cap: 20 },
    spitter:  { from: 7, base: 1, per: 0.4, cap: 24 },
    sapper:   { from: 10, base: 1, per: 0.3, cap: 20 },
  },
  boss: { every: 5, mul: 1.25, harrows: 1, twoFrom: 15, twoMult: 1.3 },
  room: 110, pace: 0.5, queueMost: 400,
  mouths: 4, mouthR: 5, mouthArmor: 90, mawGuards: 6,
  side: { from: 8, every: 4, most: 3, at: [0.4, 0.55], share: 0.3 },
  lanes: 3, step: 0.25, spread: 5,
  warn: 20,
  salvage: { base: { alloy: 3, cement: 4, ammo: 4 }, per: { alloy: 0.5, ammo: 0.8, chip: 0.25, crystal: 0.3 } },
  start: { warbot: 4 },
  fall: 1, baseTakes: 0.2,
  harrow: { base: 0.25, per: 0.05, most: 1.5 },
  pair: { shape: 'Long Haul 2v2', mul: 1.8, room: 160, guards: 2 },
  crew: { per: 0.3, most: 1.6 },
};
/*
 * Fallen allies (the owner, Nov 2026): in a team game (Teams 2 vs 2, co-op Horde side by side) a colony whose Command
 * Base falls while a teammate still stands is down, not out: its people watch, and a teammate taking the base back
 * brings it back into the game (js/sim.js: colonyDown, reinstate). `armor`: the base's share of its armor once retaken;
 * `crew`: the robots a retaken Teams colony starts again with (its own were lost with the base); `prizeKeep`: the warbots
 * a computer captor keeps in a fallen colony's base it holds; `retake`: Horde's (the Murmur don't capture): armed warbots
 * of a partner within r tiles of the ruin, no Murmur that close, for secs seconds (running back `decay` a second with
 * nobody there).
 */
const FALLEN = { armor: 0.3, crew: { worker: 6, hauler: 3, warbot: 4, bulwark: 1 }, hordeCrew: { worker: 2, warbot: 4 },
  goods: { cement: 20, alloy: 12, chip: 6, fuel: 10, ammo: 10 }, prizeKeep: 4, retake: { r: 3, secs: 35, decay: 2 } };
/*
 * The Lantern (BOTS.lantern, the owner's rules of Dec 30 2026): the one Murmur that flies, in Horde only. A level's
 * `lantern` (HORDE.levels) is [the first wave with one, the first with two]; they come every `every` waves from the first
 * and never more than two in a wave, whatever the level or the number of players (side by side: one for each colony).
 *   ahead   the first ones are announced this many waves early, in time to build Flak Guns
 *   feed    seconds it drains one Generator or Fuel Station before it flies to the next
 *   low     how high it hovers while it drains (1: flying), where armed robots can hit it; climb: seconds between the two
 *   turn    radians a second it can turn; glow: how much brighter it gets a second while it drains
 *   base    armor a second the Command Base loses under it (before HORDE.baseTakes), once there is no power left to drain
 *   lie     seconds one lies where it fell
 */
const LANTERN = { every: 3, ahead: 3, feed: 20, low: 0.22, climb: 1.4, turn: 1.3, glow: 0.015, base: 1.2, lie: 90 };
/** How many Lanterns wave n has at level k. */
function hordeLanterns(n, k) { const L = hordeLevel(k).lantern; return L && n >= L[0] && (n - L[0]) % LANTERN.every === 0 ? (n >= L[1] ? 2 : 1) : 0; }
/** The Horde level's numbers (HORDE.levels) for a difficulty key. */
function hordeLevel(k) { return HORDE.levels[k] || HORDE.levels.normal; }
/** Whether Horde has waves at level k (up to Warlord: a Sovereign pick plays Warlord waves). */
function hordeLevelOn(k) { return Object.prototype.hasOwnProperty.call(HORDE.levels, k); }
/** The Long haul map type's index (Horde is played on it; co-op side by side on Long Haul 2v2: `pair`). */
function hordeShape(pair) { return Math.max(0, SHAPE_PRESETS.findIndex((P) => P.name === (pair ? HORDE.pair.shape : HORDE.shape))); }
/** Wave n's Murmur at level k (`mul`: co-op's scale, S.horde.mul): { scuttler, brute, leech, spitter, sapper, harrow, lantern } (whole numbers; kinds not in it yet are left out). */
function hordeWave(n, k, mul = 1) {
  const L = hordeLevel(k), boss = n % HORDE.boss.every === 0, grow = 1 + L.ramp * (n - 1), out = {};
  for (const type in HORDE.kinds) {
    const K = HORDE.kinds[type];
    if (n < K.from) continue;
    const count = Math.max(1, Math.floor((K.base + K.per * (n - K.from)) * L.mult * mul * grow * (boss ? HORDE.boss.mul : 1) + 1e-9));
    out[type] = L.uncapped ? count : Math.min(Math.round(K.cap * Math.max(1, mul)), count);
  }
  if (boss) out.harrow = HORDE.boss.harrows + (n >= HORDE.boss.twoFrom && L.mult >= HORDE.boss.twoMult ? 1 : 0);
  if (hordeLanterns(n, k)) out.lantern = hordeLanterns(n, k); // (never scaled: LANTERN)
  return out;
}
/** The most of the waves' Murmur waiting in the Maw at once at level k (HORDE.queueMost, or the level's `queue`). */
function hordeQueueMost(k) { return hordeLevel(k).queue || HORDE.queueMost; }
/** How many Murmur in wave n at level k, all told. */
function hordeWaveSize(n, k, mul) { const w = hordeWave(n, k, mul); let s = 0; for (const t in w) s += w[t]; return s; }
/** The countdown before wave n (seconds) at level k: the first from the landing, then from the wave before. */
function hordeGap(n, k) { const g = hordeLevel(k).gap; return Math.max(g[2], g[0] - g[1] * (n - 1)); }

const START_STOCK = { fiber: 16, stone: 8, alloy: 8, chip: 4, crystal: 4, fuel: 10, cement: 24 };
const START_BOTS = { worker: 10, hauler: 5, tanker: 1, agribot: 1 };
const START_WARBOTS = 4;

/*
 * Challenge modifiers (Custom Game, Challenge in Advanced; multiplayer too): switches mixed freely, kept in the
 * game's settings (S.settings.mods, a list of keys) so every device plays them alike, and remembered on the device
 * with the other new-game choices. modsSetup (js/sim.js) applies the ones that change the landing; the rest are
 * looked up as the game runs (modOn). `versus`: only with a rival (left out of a Colony game). `pace`: it changes how
 * fast a game goes rather than only making it harder, so a win with it isn't a fastest win (js/goals.js). `desc` for
 * the new-game screen, `brief` for the briefing.
 *   fuel      Refineries refine and energy crops ripen at `rate` speed.
 *   dust      A dust storm (EVENTS.dust) blows in `at` seconds in and never blows over.
 *   head      Each computer colony lands with `stock` more times START_STOCK and the robots in `bots`.
 *   crystal   Crystal clusters hold `keep` as much, and every colony lands with `keep` of its Crystal.
 *   fragile   Robots and vehicles take `takes` times the damage.
 *   noturret  People can't build the `types` (the computer can).
 */
const MODS = {
  fuel: { name: 'Half Fuel', rate: 0.5, brief: 'Refineries and energy crops make Fuel at half speed',
    desc: 'Half Fuel: Refineries refine and energy crops ripen at half speed, for every colony. Fuel Stations, trucks and Generators run short.' },
  dust: { name: 'Endless dust storm', at: 300, brief: 'from 5 minutes in to the end: robots slower, no Missiles',
    desc: 'Endless dust storm: a dust storm starts 5 minutes in and never ends. Robots move at two-thirds speed, no Missiles can be fired, and there are no other planetary events.' },
  head: { name: 'Rival head start', versus: true, stock: 1, bots: { worker: 4, hauler: 2, warbot: 2 }, brief: 'the computer landed with twice the goods and 8 more robots',
    desc: 'Rival head start: every computer colony lands with twice the goods, 4 more Workers, 2 more Haulers and 2 more warbots.' },
  crystal: { name: 'Scarce Crystal', keep: 0.5, brief: 'half as much in every cluster and at every Command Base',
    desc: 'Scarce Crystal: Crystal clusters hold half as much, and every colony lands with half its Crystal. That leaves less for Chips and Pulse Turret ammo.' },
  fragile: { name: 'Fragile robots', takes: 1.5, pace: true, brief: 'every robot takes 50% more damage',
    desc: 'Fragile robots: every robot and vehicle takes 50% more damage. Fights are shorter, so a win with it does not count as a fastest win.' },
  noturret: { name: 'No turrets', types: ['turret', 'minigun', 'mortar', 'disruptor'], brief: 'no Pulse Turrets, Minigun Nests, Mortar Pits or Disruptor Towers for you',
    desc: 'No turrets: you can\'t build Pulse Turrets, Minigun Nests, Mortar Pits or Disruptor Towers; the computer still can.' },
};
const MOD_ORDER = ['fuel', 'dust', 'head', 'crystal', 'fragile', 'noturret'];
/** A list of modifier keys made safe: known ones, once each, in MOD_ORDER; in a Colony game none that need a rival. */
function modList(l, mode) { return Array.isArray(l) ? MOD_ORDER.filter((k) => l.includes(k) && !(mode === 'colony' && MODS[k].versus)) : []; }
/** The challenge modifiers on in this game (a save's unknown ones left out). */
function gameMods() { return S && S.settings ? modList(S.settings.mods) : []; }
/** Is challenge modifier k on in this game? */
function modOn(k) { const m = S && S.settings && S.settings.mods; return Array.isArray(m) && m.includes(k); }

const MIN_FREE_WORKERS = 2;   // workers always kept free for building
/** Can building b keep Workers based at it ("Keep N Workers here", ORDERS.keepWk): the Command Base (its home crew: the owner's ask, Dec 18 2026, so home keeps a crew when the colony sends everyone far), a Depot, or a Port (the owner's call, Dec 4 2026: an island foothold's crew), or a Rail Station (one: the owner's ask, Dec 7 2026, stations as depots along a line). */
function crewHome(b) { return !!b && (b.type === 'depot' || b.type === 'lander' || b.type === 'station' || b.type === 'mast' || b.type === 'dropost' || !!BDEFS[b.type].port); } // (a Mooring Mast or Drop Outpost too: a far base's own Workers, who go out by Airship)
/** How many Workers building b can keep based at it: DEPOT_CREW.most, a Rail Station DEPOT_CREW.station. */
function crewMost(b) { return b && b.type === 'station' ? DEPOT_CREW.station : DEPOT_CREW.most; }
// A Depot's "Keep N Workers here" (b.keepWk, ORDERS.keepWk; see crewDepots in sim.js): based Workers take jobs on foot
// within `reach` tiles of it, wait in it and charge at the Fuel Station nearest it. At most `most` per Depot or Port,
// `station` per Rail Station (crewMost).
const DEPOT_CREW = { reach: 16, most: 12, station: 1 };
// Haulers based at a Depot or Rail Station ("Haulers based here", b.keepHl, ORDERS.keepHl; the owner's ask, Dec 9 2026:
// a forward base planted by rail, see crewDepots in sim.js): at most `most` a building; they carry only goods picked up
// and set down within `reach` tiles of it, wait in it when free and charge at a Fuel Station near it. Freight Trucks and
// Tankers based there too ("Freight Trucks based here", "Tankers based here": b.keepTk, b.keepTn, the same order with a
// kind): at most `vans` of each, taking runs within `vanReach` tiles of it (they make the long runs, 12 tiles and more).
// With too few Haulers to go round (haulShares): `home` stay unbased for the home area (or `homeShare` of them all, when
// that's more), and the rest go to the bases nearest home first, one each in turn.
const HAUL_BASE = { reach: 12, most: 4, vans: 2, vanReach: 20, home: 2, homeShare: 0.25 };
/** The building field that keeps bots of `type` based at it (crewDepots in sim.js): a Worker's keepWk, a Hauler's keepHl, ... */
const BASE_KEEP = { worker: 'keepWk', hauler: 'keepHl', truck: 'keepTk', tanker: 'keepTn' };
/** Can building b keep Haulers based at it ("Haulers based here", ORDERS.keepHl): a Depot, a Rail Station, a Mooring Mast or the Command Base (its home crew). */
function haulHome(b) { return !!b && (b.type === 'depot' || b.type === 'lander' || b.type === 'station' || b.type === 'mast'); } // (a Mooring Mast too: its Haulers ride the Airship out)
// A building's worker that can't work (out of what it works with, its store full) with nothing on the way to change
// that, for STALL_FREE seconds, is sent off to a job that is waiting for a worker (see benchStalled).
const STALL_FREE = 25;
// Staffing follows the economy (see goodsWanted): a good the colony has under WANT_LOW of, that a factory or a site is
// held up for, makes the buildings that produce it first in line for a worker; one it has RICH_STOCK or more of (and
// nobody is waiting for) puts its producers last, and their workers may leave for a producer of a wanted good.
const WANT_LOW = 12, RICH_STOCK = 150;
/*
 * The Workforce ladder (the Workforce panel, Shift+K; see wfOrder in sim.js): the job types spare Workers fill, one row
 * each. Building sites and Repairs are the builders' jobs (Repairs takes in mending cracked roads, a downed Maglev pylon
 * and capping a fallen Deep Core's shafts), Paving the planned roads, the rest the buildings a Worker runs (`types`).
 * A building a Worker runs that is in no row's types is in Other buildings. In Auto (the default) the ladder is the order
 * the game uses anyway: sites, then repairs, then the buildings by what the economy needs, paving last. A player's
 * own order (Manual) decides which rows spare Workers fill first; each row can have a minimum (at least N Workers),
 * a cap (at most N) and a pin (its Workers are never moved by the automatic shortage and stall moves).
 */
const WF_ROWS = [
  { k: 'sites', name: 'Building sites', one: 'site' },
  { k: 'repair', name: 'Repairs', one: 'repair' },
  { k: 'foundry', name: 'Bot Foundries', types: ['foundry'] },
  { k: 'crystal', name: 'Crystal Taps', types: ['tap'] },
  { k: 'ore', name: 'Ore Mines', types: ['mine'] },
  { k: 'fiber', name: 'Harvesters', types: ['harvester'] },
  { k: 'stone', name: 'Quarries', types: ['quarry'] },
  { k: 'smelter', name: 'Smelters', types: ['smelter'] },
  { k: 'chip', name: 'Chip Fabs', types: ['fab'] },
  { k: 'cement', name: 'Cement Works', types: ['kiln'] },
  { k: 'oil', name: 'Oil and Fuel', types: ['pump', 'refinery'] },
  { k: 'asphalt', name: 'Asphalt Plants', types: ['tarworks'] },
  { k: 'war', name: 'Ammo and Missiles', types: ['armory', 'munitions', 'reactor', 'platemill'], adv: 'Ammo, Plate, Missiles' }, // (adv: its name with Titanium on; the Machine Shop is in Other buildings. No new row: a player's own order lists them all, and that is in old saves)
  { k: 'lab', name: 'Research Labs', types: ['lab'] },
  { k: 'other', name: 'Other buildings' },
  { k: 'pave', name: 'Paving and clearing', one: 'road' },
];
const WF_KEYS = WF_ROWS.map((r) => r.k);
const WF_ROW = Object.fromEntries(WF_ROWS.map((r) => [r.k, r]));
const WF_MAX = 99; // (the most a row's minimum or cap goes to)
const WF_MIN_TAKE = 2; // (Workers a row short of its minimum takes off other buildings in one pass, with nobody free)
// One tap each on the panel: a Manual order (rows not named keep their places after these, in WF_ROWS order).
const WF_PRESETS = {
  economy: { name: 'Economy', order: ['foundry', 'crystal', 'ore', 'fiber', 'stone', 'smelter', 'chip', 'cement', 'oil', 'sites', 'repair'] },
  war: { name: 'War', order: ['repair', 'war', 'sites', 'foundry', 'smelter', 'chip', 'cement', 'oil', 'ore', 'crystal'] },
  build: { name: 'Build-up', order: ['sites', 'pave', 'cement', 'stone', 'fiber', 'repair', 'ore', 'smelter'] },
};
/*
 * Recycling (see recycleBot): a robot sent to a Bot Foundry (its panel's Recycle this unit, the Robots panel's Recycle
 * spare Workers) walks or drives there and is taken apart, RECYCLE_TIME seconds for each round of parts that went into
 * it (a quarter of the Foundry's time to make it) while it stands at the Foundry. RECYCLE_SHARE of the Alloy and Chips that went into it (a
 * round of parts, 1 Alloy and 1 Chip, for each of BOTS[k].parts) goes into that Foundry's stock, rounded down, Alloy
 * first: a Worker gives 1 Alloy, a Freight Truck 1 Alloy and 1 Chip. Its place under the robot limit is free again.
 * Spare Workers: those beyond one for each building that takes a Worker (sites too) and MIN_FREE_WORKERS +
 * RECYCLE_KEEP free for building.
 */
const RECYCLE_SHARE = 0.5;
const RECYCLE_KEEP = 2;
const RECYCLE_TIME = 2;

/*
 * The story (LORE.md is canon: Ithaca I, the four vanguards, the Murmur, the Silence). Text only: nothing here changes
 * the game. The narrator is your colony's own Command AI (narrate, in world.js): a few dry status lines, each said once
 * (or now and then), never in missions, which keep their own texts. The rivals' voices are their doctrines'
 * (PERSONALITIES[k].voice, see doctrineVoice). Lines are picked without the game's RNG.
 */
const NARRATOR = {
  start: 'Terrafall complete. Region claimed for the Sponsor. Arrival clock: T+31 years.',
  night: 'Street lighting active. Traffic: freight only.',
  uplink: 'Uplink secured. Listening on all channels. No response.',
  captured: 'Command authority transferred. Their buildings report for duty.', // (its robots shut down: eliminate)
  // (the Mandate Array: a colony taken by its lock, and freed again)
  mandate: 'You now command their warbots. Keep paying the upkeep to hold the colony.',
  mandateLost: 'You no longer control that colony. Its warbots are enemies again.',
  mandateTaken: 'Another colony now controls yours, until its Mandate Array is lost or runs out of power or upkeep.',
  // (a rival's Command Base taken by another rival, in a free-for-all: {by} and {old} are callsigns, or people's names)
  changed: '{by} now controls {old}\'s buildings.',
  defeat: 'Command core lost. Transferring authority. Hold position.',
  // (lost on Domination, or on the Uplinks, while the colony still stands: LORE.md, Mechanics to lore; a win ends as
  // LORE.md's player arc has it: "Continuing current directive.")
  outranked: 'Settlement priority lost under the Accord. Hold position. Further instructions to follow.',
  uplinksLost: 'Uplinks lost. Another colony speaks for Ithaca I. Hold position.',
  victory: 'Region secured for the Sponsor. Report sent. No reply. Continuing current directive.',
  domination: 'Prepared land: majority held. Settlement priority confirmed under the Accord. Continuing current directive.',
  uplinks: 'Uplinks held. Ithaca I speaks with one voice. No reply. Continuing current directive.',
  // (Territories, js/territories.js: the survey plan's tracts, held or lost)
  territories: 'Survey tracts held. Prepared land recorded in our name under the Accord. No reply. Continuing current directive.',
  territoriesLost: 'Survey tracts recorded in another colony\'s name. Hold position. Further instructions to follow.',
  // (Colony's Made ready goal, GREEN.goal: the land made green. Nothing says who it is ready for.)
  madeReady: 'Region prepared to Accord standard. Settlement priority: ours. Arrival clock: T+31 years. Ready.',
  // (the Wren, as it comes into orbit: LORE.md's event line)
  wren: 'The Wren is in orbit. On schedule, as always.',
};
/** The Arrival clock (LORE.md: zero was the day the colony ships were due), as the Command Base's panel shows it. */
const ARRIVAL_CLOCK = 'Arrival clock: T+31 years. Probability of contact: 0.2%. Still counting.';

/**
 * One line of flavour at the foot of each building's and robot's panel (LORE.md's where it has one). Kept to one
 * short line, below everything useful.
 */
const FLAVOR = {
  // Buildings
  lander: ARRIVAL_CLOCK,
  harvester: 'Fiber quota set for an ark’s worth of textiles. Still filling it.',
  quarry: 'Rated for foundation stone. Every foundation so far has been a fort.',
  mine: 'Ringfall restocks the veins. The Sponsors counted on it.',
  tap: 'Ring Crystal weighs a little less than it should. Clamps recommended.',
  grower: 'Planting calendar: Accord standard. Harvest festival: date unassigned.',
  smelter: 'Alloy cast to colony spec: bus frames, bridge spans. Mostly warbots now.',
  fab: 'Line calibrated for classroom tablets. Recalibrated for targeting.',
  foundry: 'We make more of us.',
  outpost: 'Survey stake. This land is prepared.',
  turret: 'Challenge protocol removed at T+1. Firing protocol unchanged.',
  bunker: 'Specified as a ringfall shelter. Seats twelve. Two warbots fit better.',
  disruptor: 'Scrambles every robot in reach. The Murmur are not robots.',
  mortar: 'Fires over walls. The Accord’s building code assumed there would be none.',
  flak: 'Watches the sky for the arks. Shoots at everything else.',
  minigun: 'Fast, loud and fed on Ammo. Subtlety was never in the spec.',
  keep: 'Built to hold until relieved. Nobody has been relieved.',
  barracks: 'Prefab crew quarters from the Arrival manifest. Bunks for twenty-five. Nobody sleeps in them.',
  kiln: 'Cement for houses, schools and roads. So far: roads.',
  tarworks: 'Asphalt rated for a hundred thousand passenger journeys. Count so far: zero.',
  roadworks: 'Resurfacing schedule set by a bus timetable that was never issued.',
  armory: 'Line converted from Arrival Day fireworks. Same powder, new casings.',
  munitions: 'Survey rocket airframes. Contingency payloads.',
  silo: 'Countdown hardware from the survey program. It still counts down.',
  reactor: 'Enrichment meant for the colonists’ reactors. The contingency orders found another use.',
  coreworks: 'Four cranes and a cradle. The cradle was measured from something that was still warm.',
  nukesilo: 'Two-key launch system. The second key was never assigned.',
  generator: 'Sized for a town’s evening peak. The town has not been built.',
  charger: 'Bays marked for buses and ambulances. Robots use all of them.',
  farm: 'A VIRIDIAN design. Fuel crops now; orchards were phase two.',
  pump: 'The older drilling kit. It predates the Accord and expects to outlast it.',
  refinery: 'Refines enough Fuel for a colony fleet. The fleet is robots.',
  fueltank: 'Three tanks to the Accord storage code, and a sign that says NO SMOKING. Nobody here smokes.',
  ramp: 'Gradient: Accord passenger standard, one in twelve.',
  repair: 'Fitted out as a clinic. The beds were taken out to make room.',
  works: 'Contingency patterns on file. Refit authorized under Accord field rules.',
  platemill: 'Built to roll wall panels for the passengers’ shelters. The warbots were measured instead.',
  machineshop: 'The manual asks for one attendant, for safety. The attendant has been reassigned.',
  wall: 'Rated against dust storms. Tested against neighbors.',
  gate: 'Opens for friendly traffic. Friendly traffic is freight.',
  worklight: 'Two floods on a tripod and a spare bulb. Nobody wants to be the one who changes it.',
  earpost: 'Four microphones and a drum of cable. Most nights it hears water.',
  seismic: 'Mining crews used these to bring down bad roof before it came down on them.',
  blastdoor: 'Built for the drill crews, to close behind them. It closes in front of them just as well.',
  ropeway: 'Cabins rated for six passengers each. Carrying Ore.',
  viaduct: 'Spanned to passenger standard, with a viewing rail.',
  lab: 'Open questions: 1. The Murmur. 2. Everything else.',
  port: 'The passenger terminal’s departure board still reads ON TIME.',
  airfield: 'Control tower on duty. Inbound traffic: none listed.',
  mast: 'The waiting room at its foot has benches and a departure board. Nobody waits in it.',
  dropost: 'Survey stake, by air.',
  station: 'Platform signs in four languages. Every train is freight.',
  magterm: 'Phase 2 transit. Platforms to passenger standard. Departures on time; the seats stay folded.',
  mdriver: 'Survey kit to supply settlements before the roads. The settlements never came. It still fires.',
  lance: 'Orbital defense, from the archive’s last pages. Rebuilt here, aimed the other way.',
  sunder: 'Piling rig for the arrival district’s foundations. Something under the district keeps time with it.',
  dome: 'Weather shield for the arrival district. Rated for storms. Used for everything else.',
  city: 'Homes for 12,000. Lights on at dusk, on a timer. Occupancy: pending.',
  lift: 'Rated for the colonists’ luggage. Going up: surplus. Coming down: what the Carrier has left.',
  deepcore: 'Core sample rig, rated to 40 kilometers. The survey filed the lower readings as instrument error.',
  atmos: 'Scheduled in the Pathfinder\'s plan for T−10. Started late. Running to plan.',
  reservoir: 'Reservoir, settlement plan phase 3. Capacity: a town of forty thousand. Condensing. Filling.',
  leveller: 'Grade the site to standard. Standard: level.',
  gup: 'Landing beacon for the arks. Transmitting on all channels. Listening on all channels.',
  mandate: 'Accord arbitration relay, ruled void. Still knows how to sign for a colony.',
  catcher: 'A canister every eight seconds, around the clock, for settlements still on the drawing board.',
  magpylon: 'Phase 2, structure type 4. Built to the standard, thirty years late.',
  terminal: 'Docked at a Trade Post. The ledger insists on Accord rates.',
  crawlerbase: 'A depot on tracks, parked where the road ends.',
  nest: 'Logged as an acoustic anomaly. The log was never closed.',
  burrow: 'Ground survey for this tile: level, compacted, stable. Survey date: yesterday.',
  mound: 'Unsurveyed. Every robot sent to map it is still listed as mapping.',
  depot: 'Shelf labels from the colony manifest: seed stock, school desks, blankets. Mostly Cement.',
  // Robots
  worker: 'Accord-standard construction unit. Tireless, literal, never asks why.',
  hauler: 'Certified for paved roads. Will not go anywhere else. Do not ask.',
  agribot: 'Plants for a harvest nobody has scheduled.',
  paver: 'Every road built to passenger standard. No passengers yet.',
  grader: 'Levels the ground the Pathfinder surveyed for the arks. The survey is seventy-one years old; the ground has moved.',
  earthwork: 'Cut and fill, to the Accord grade. Somebody will want a level place to land.',
  composter: 'Humus to the Accord soil standard, bagged and stacked. The gardens it was for are still on the plan.',
  nursery: 'Seed stock from the Pathfinder\'s vaults, planted out on schedule. Shade for a park nobody has walked in.',
  wpump: 'Lifts water to the fields at the rate set for a colony of four thousand. The rate has not been revised.',
  seamdrill: 'Bores to the seams the survey filed under instrument error.',
  grovelamp: 'The stalks lean toward the lamps. They have never seen the sun, and do not seem to miss it.',
  farmlamp: 'The Pathfinder raised its first crops under lamps like these. The settings were never changed.',
  seedmast: 'Ringfall restocks the planet on its own schedule. The Seedbed keeps ours.',
  thermal: 'The Pathfinder zoned this ground for bathhouses. It runs a turbine instead.',
  sluice: 'Built to water the colonists\' fields. Opened on someone else\'s.',
  saphead: 'Utility tunnel, per the city plan. Utilities: one warbot company.',
  sapexit: 'Utility access hatch. Not on the city plan.',
  bombtruck: 'Six canisters, one driver\'s seat, no driver. The manual is one page long.',
  tunneler: 'Cut to the Accord road gauge, for convoys due at Arrival. It still cuts to gauge. The convoys are someone else\'s now.',
  portal: 'Headwall to the Accord standard: two lanes, sodium lamps, a plaque for an opening nobody attended.',
  express: 'Arterial, built to the standard. Speed limit posted. Nobody reads it.',
  roadtrain: 'Built to haul an ark’s cargo inland. Hauling Cement.',
  freight: 'Timetable slot reserved for a passenger service. Unused.',
  magpod: 'Twelve seats, folded. Forty crates.',
  cargoship: 'Loaded to the colony manifest’s tonnage. Most of it is Ore.',
  tankship: 'Spills are to be reported to an office that does not answer.',
  ferry: 'Rated for 200 passengers and their luggage. Carries warbots.',
  bomber: 'Cargo plane. Different cargo.',
  cargoplane: 'Rigged for relief drops. It still drops them by parachute.',
  airship: 'Cabin certified for forty colonists. Seats removed; the certificate is still on the bulkhead.',
  crawler: 'A depot on tracks, for roads that don’t exist yet.',
  carrier: 'Specified as the colony school bus. The route board still reads Arrival Day.',
  truck: 'Twelve tons, one destination, no opinions.',
  tanker: 'Explosive when full. Labeled accordingly, in four languages.',
  warbot: 'Designed to protect colonists. Reassigned by the contingency orders.',
  bulwark: 'Rated for dust storms. Rifles turned out to be easier.',
  torch: 'Built to clear the Bloom. The Bloom grows back. So do enemies.',
  skirmisher: 'Survey runner, rated for crossing the Rust in a day. It still makes good time.',
  arccaster: 'Grid-fault tester. Every fault it finds now is on purpose.',
  juggernaut: 'A siege tank on six legs. The manual has a chapter on cliffs and none on reversing.',
  earthshaker: 'The core still hums. The crews turned the volume of the reactor up so they don\'t hear it.',
  railgunner: 'Mass-driver test rig, cut down to carry. The range card still lists ore.',
  quartermaster: 'The flood barrier is rated for a hundred-year river. The river never came.',
  crucible: 'It logs what it melts by weight. There is no column for whose.',
  rainmaker: 'Written up as irrigation. The wheat it was meant for is still sealed in the hold.',
  landbeacon: 'It sends the Carrier one word, over and over: here.',
  scuttler: 'No robot has ever logged one alone.',
  brute: 'Drawn to charge. Batteries, power lines and Crystal all read as food. Tough to kill.',
  leech: 'The lights dim as it drinks. It hums. No one has identified the tune.',
  spitter: 'The residue is conductive. The Lab would like a sample that is not still moving.',
  sapper: 'The Walls were rated for anything that comes over them. It knocks first.',
  lantern: 'It has the wings of nothing else here. They are hands.',
  harrow: 'The Lab counted the voices in it, and asked to count again.',
  // Neutral ground (not buildings anyone owns)
  post: 'Accord rates honored. Ledger open to the holder of record.',
  uplink: 'Transmitting. No response. Transmitting.',
  terr: 'Set by the Pathfinder survey. It still answers to its tract number.',
  bridge: 'Span lock: obeys whoever holds the box. The station logs no rank.',
};

/** Lines for the loading screen (one at random, in index.html: keep the two lists the same). */
const SPLASH_LINES = [
  'The Accord gave the colonies four colors so the machines could tell each other apart. It never planned for them to need it.',
  'Nobody has revoked the contingency orders. Nobody has said anything at all.',
  'The war ravaged Earth. No report says how much of it.',
  'Every road on Ithaca I is wide enough for a bus.',
  'The arks were due 31 years ago. The welcome signs are still lit.',
  'Arrival clock: T+31 years. Probability of contact: 0.2%. Still counting.',
  'Last transmission from home: “Hold position. Further instructions to follow.”',
  'The Rust: where the dust storms begin, and where the first Accord landings were.',
  'Greenreach was the survey’s favorite.',
  'In Emberwood the leaves stay red-gold all year.',
  'The Long Grass: easy roads, nowhere to hide.',
  'Pavers hate Blackwater.',
  'The Polar Caps: Ore locked in ice. The coldest posting on Ithaca I.',
  'Argos, the moon, is the only silent ground the robots have.',
  'Ringfall keeps the planet stocked. The Sponsors called it a self-refilling quarry.',
  'The Wren arrives on schedule, as always.',
  'No robot has ever logged one of the Murmur alone.',
];

/**
 * The Wren's cargo lists (LORE.md: 31 years out of date). One is shown on its card, picked by the event's number.
 * Goods for a colony that hasn't come; never say why.
 */
const WREN_CARGO = [
  'seed stock, school tablets, 4,000 pairs of children’s shoes',
  'orchard saplings, chalk, 600 cot mattresses',
  'bus timetables, library cards, 1,200 winter coats',
  'seed potatoes, wedding rings (assorted sizes), one piano',
  'birthday candles, 9,000 toothbrushes, a town clock',
  'school desks, reading glasses, 300 bicycles',
];
/** The cargo list on the Wren's n-th visit. */
function wrenCargo(n) { return WREN_CARGO[(Math.abs(n | 0)) % WREN_CARGO.length]; }

/** The Warden counts the days: day 12,054 when the game starts, one more each game day (12 minutes). */
function wardenDay(t) { return String(12054 + Math.floor(Math.max(0, t || 0) / 720)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

/** Do the Murmur live on this biome? Not on Lunar (Argos, the moon: the only silent ground). */
function murmurGround(biome) { return !(BIOMES[biome] && BIOMES[biome].silent); }
/**
 * Can map type `shape` have the Murmur? Not one with noMurmur: Sky islands and Four Isles, where no nest ever found ground
 * of its own (the dusk warning came every night and nothing followed). The owner's call, Nov 2026.
 */
function murmurShape(shape) { return !(SHAPE_PRESETS[shape] && SHAPE_PRESETS[shape].noMurmur); }
/** Is murmur one of the setting's levels ('off', 'quiet', 'active')? */
function murmurLevelOk(v) { return MURMUR_LEVELS.includes(v); }
/** The biome's name on Ithaca I ('the Rust'), for flavour; capitalised at the start of a sentence with cap. */
function regionName(biome, cap) {
  const r = (BIOMES[biome] || BIOMES.desert).region || '';
  return cap ? r.charAt(0).toUpperCase() + r.slice(1) : r;
}

/*
 * Commands for a computer ally (a team game: the Ally panel, Shift+O; orders.js allyCmd, ai.js allyCommand). Times in
 * game seconds. An attack or Help me sends up to `send` warbots (at least `min` to spare, or it says no) and calls them
 * home after attackFor / helpFor (more on a long march); Defend this area keeps `defendShare` of what it can spare
 * (min to defendMax) on the spot for defendFor, topped up every topUp seconds when it's down to half; Hold back keeps
 * its army home for holdFor. Ask for goods: a share of what it holds above `keep` (goodsMin to goodsMax), once every
 * goodsEvery seconds per ally, to your storage nearest its Command Base. By truck when a road joins its storage to
 * yours (ai.js allyRuns): up to `vans` of its own free vehicles; with none it orders one at its Bot Foundry after
 * orderAfter seconds, and with none for runWait seconds, or after `tries` failed routes, the rest goes by air. With no
 * road, by air: airSpeed tiles a second (airMin to airMax seconds).
 */
const ALLY_CMD = {
  min: 2, send: 20, attackFor: 150, helpFor: 120,
  defendShare: 0.5, defendMax: 12, defendFor: 600, topUp: 30, holdFor: 600, reach: 4,
  goodsShare: 0.3, goodsMin: 3, goodsMax: 40, keep: 15, goodsEvery: 60,
  vans: 4, orderAfter: 10, runWait: 90, tries: 3, airSpeed: 1, airMin: 30, airMax: 180,
};
/** The commands (in the order of the panel) and the goods an ally can be asked for. */
const ALLY_KINDS = ['attack', 'defend', 'help', 'hold', 'goods', 'cancel'];
const ALLY_GOODS = ['cement', 'stone', 'fiber', 'ore', 'crystal', 'alloy', 'chip', 'ammo', 'fuel'];
/** What a computer ally says back (its callsign before it, in the messages): terse, by the Accord's book. */
const ALLY_SAYS = {
  attack: 'Acknowledged. Moving on the marked position.',
  defend: 'Acknowledged. Holding the marked ground.',
  help: 'Acknowledged. Warbots en route to you.',
  hold: 'Acknowledged. Holding at home.',
  cancel: 'Acknowledged. Resuming our own plan.',
  goodsTruck: 'Acknowledged. {n} {g} loading on our trucks for your {b}.',
  goodsWait: 'Acknowledged. {n} {g} for your {b}: no truck free yet, it leaves when one is.',
  goodsAir: 'No road between our bases: {n} {g} sent by air to your {b}, slower.',
  goodsJoin: 'No road between our bases: {n} {g} sent by air to your {b}, slower. Join our roads for truck deliveries.',
  airLate: 'No truck free: {n} {g} sent by air instead, slower.',
  airBlocked: 'Our trucks cannot get through: {n} {g} sent by air instead, slower.',
  noArmy: 'Negative: no warbots to spare.',
  noGround: 'Negative: our warbots cannot reach that ground.',
  noGoods: 'Negative: no {g} to spare.',
  noStore: 'Negative: you have no storage to receive it.',
  wait: 'Negative: our last supply run left less than a minute ago.',
  done: 'Strike complete. Resuming our own plan.',
  back: 'Withdrawing. Resuming our own plan.',
  defendEnd: 'Standing down from the marked ground.',
  holdEnd: 'Hold-back over. Resuming our own plan.',
  arrived: '{n} {g} from {who} arrived at your {b}.',
  lost: '{who}\'s truck with {n} {g} for you was lost on the road.',
};
/** The ALLY_SAYS lines that are news, not the ally's voice: their message kind. */
const ALLY_PLAIN = { arrived: 'good', lost: 'bad' };

/* The skins (js/skins.js; looks only): what each is called and the medal that unlocks it (js/medals.js). */
const SKINS = {
  camo: { name: 'Field Camo', medal: 'sergeant' }, winter: { name: 'Winter', medal: 'captain' }, desert: { name: 'Desert Raider', medal: 'colonel' }, parade: { name: 'Parade Black', medal: 'general' }, gold: { name: 'Black and Gold', medal: 'warmaster' },
  hazard: { name: 'Hazard', medal: 'doomsday' }, pathfinder: { name: 'Pathfinder', medal: 'every' }, ivory: { name: 'Ivory Crown', medal: 'conqueror' }, torn: { name: 'Last Standing', medal: 'onecolony' }, crimson: { name: 'Crimson Guard', medal: 'exterminator' },
};

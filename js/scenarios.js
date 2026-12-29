'use strict';
/*
 * Terrafall — Co-op scenarios: a multiplayer mode of its own, two people against the computer, apart from the solo
 * campaign (IDEAS.md, "Co-op scenarios"). Two Commands landed by the same vanguard's Carrier, each a colony of its own
 * (allies: S.teams), each with a different job, a different small head start, its own goal list, and one goal they share.
 * The host picks a scenario in the multiplayer lobby (mpScenSettings in js/mpui.js); its id travels with the start's
 * settings, and every device builds the same game from it (newGame → scenOpts, scenInit, scenSetup).
 *
 * A scenario: { id, name, line (a few words for the lobby), brief (a sentence or two), intro: [lines for the briefing],
 * mode, shape, size, players, seed, biome, rough, rich, murmur, style (the rival's doctrine, Supply line only),
 * seats: [{ key, name, job (a sentence), start (its head start, in words), ban (building types it may not build),
 * goals: [goal, goal] }, ...] (seat k plays place k), shared (the goal both share), rival (the computer rival's place,
 * or -1), layout(m, W, H) (the map: where each place lands), init(C, opts, m) (S.scen made, before the landing),
 * setup(C) (after the landing: the head starts), tick(C) (once a second) }.
 * A goal: { key (its met flag in S.scen.got), text ("{n}" the number), n (one number, or one per level as missions'
 * [Settler, Colonist, Commander] or five), hint (at most 110 visible characters, the real buttons and keys), ui (the CSS
 * selector of the button to light up), count(C) (how far along), hold (must still hold at the end) }.
 * S.scen: { id, d (the level: an index into DIFF_ORDER), got ({ goal key: 1 } once met), result ('won' or 'lost'),
 * why ('starved', 'fell', 'capture', 'maw', 'time'), Pathfinder salvage's hull { x, y } and dig [{ x, y, w (work left), stop
 * (the rival on it) }], and Supply line's: up (seconds), sent (goods drawn by the front), hunger
 * (seconds the front has gone short), warned, foeLost0 }. In hashState and checkSave.
 * Deterministic: the sim part runs from the game's clock and state alone, the same on every device.
 */

const SCEN_ORDER = ['supply', 'relief', 'convoys', 'fortress', 'uplinks', 'builder', 'fronts', 'holdout', 'argos', 'salvage'];

/**
 * Supply line's numbers. The front's Command Base draws what it's short of (`want`, up to `chunk` of each good every
 * `every` s) from Home's storage within `reach` tiles of it (the forward Depot, a Rail Station, a Mooring Mast). Every
 * `ration.every` s the front eats a ration (`ration`: Ammo and Fuel); short of one, it goes hungry, and `starve` s of
 * hunger (by level) and the front falls. A ration eaten takes `ration.every` s of hunger off again. No Ore, Crystal or
 * oil within `dry` tiles of the front; the railhead (Home's Outpost and the forward Depot) is `railhead` tiles from it,
 * toward home. The rival's raids score road and track within `lane` tiles of the line from home to the front `raid` more.
 * And from `probe.from` s, every `probe.every` s (by level) the rival sends a band of `probe.size` of its own warbots
 * (keeping `keep` at home), by the same rally orders its raids use (scenProbe): in turn at Home's storage by the front
 * (the supply line) and at the front itself, a few tiles out toward its own base.
 */
const SCEN_SUPPLY = {
  reach: 13, every: 5, chunk: 8, want: { ammo: 40, fuel: 30, cement: 30, alloy: 16, crystal: 16, chip: 6 },
  ration: { every: 20, ammo: 1, fuel: 1 }, starve: [240, 210, 180, 150, 120], dry: 12, railhead: 10, lane: 6, raid: 8,
  probe: { from: 300, every: [420, 330, 270, 210, 180], size: [3, 4, 5, 6, 7], keep: 2 },
};
/** Relief column's numbers: the first wave at `first` s, every wave `mul` times Horde's and its Harrows `hmul` times as tough (one colony and a fixed army hold it); the relief counts as there within `reach` tiles of the Holdfast's base. */
const SCEN_RELIEF = { first: 150, reach: 10, mul: 0.7, hmul: 0.4 };
/** The guns a goal counts. */
const SCEN_GUNS = ['turret', 'minigun', 'bunker', 'mortar', 'flak', 'disruptor', 'keep'];
/**
 * Breaking the fortress: the rival's Walls `ring` tiles round its Command Base (a Gate where its roads cross), and inside
 * them its guns: `mortar` Mortar Pits, `flak` Flak Guns and `turret` Pulse Turrets, `ring - 3` tiles out, stocked; the
 * colony counts as inside within `ring - 1` tiles of the base.
 */
const SCEN_FORT = { ring: 7, mortar: 4, flak: 2, turret: 2 };
/** The Uplink race: the shared clock runs while the two of you hold every Uplink, none jammed (seconds in all, S.scen.upT). */
const SCEN_UPLINK = { near: 6 };

/**
 * Argos landing: every `ration.every` s each Command Base burns a ration (`ration`: Fuel and Crystal); short of one it
 * goes hungry, and `starve` s of hunger (by level) and it shuts down (lost). A ration eaten takes `ration.every` s off
 * again. Each starts with `short` of what its side lacks. The map: no Crystal from `south` of the way down, no Ore, oil
 * or uranium above `north`, and Ore fields at `ore` of their size.
 */
const SCEN_ARGOS = { ration: { every: 30, fuel: 1, crystal: 1 }, starve: [240, 210, 180, 150, 120], short: 10, south: 0.6, north: 0.4, ore: 0.5 };
/**
 * Sending goods to your partner (a scenario with `send`: ORDERS.scenSend): `lot` of one of `goods` at a time from your
 * Command Base's stock, at most once every `every` s per seat, landing in theirs `fly` s later (S.scen.ship). What
 * arrives counts in S.scen.tx[sender][good].
 */
const SCEN_SEND = { lot: 10, every: 15, fly: 40, goods: ['fuel', 'crystal', 'alloy', 'chip', 'ore', 'cement', 'fiber'] };
/**
 * Pathfinder salvage, the dig (a scenario with `dig`): the hull's four sections (S.scen.dig[0..3], `out` tiles from the
 * hull) and its vault (S.scen.dig[4], on the hull), each with `w` of work left (`sec`, `vault`: a Grader's seconds at
 * BOTS.grader.rate 1). Once a second every site still to dig (the vault only once the four are out) is worked by the
 * pair's Graders out in the open within `near` tiles of it, at most `most` of them, unless a rival robot (army, armed,
 * out in the open) stands within `guard` tiles: then nothing digs there. A section dug leaves crates of `crates` (by
 * level) beside it, the vault `vcrates`; warbots carry them home (doLoot). Not open by minute `by` (by level) and the
 * dust buries the dig (lost, 'time'). From `probe.from` s, every `probe.every` s (by level), the rival sends a band of
 * `probe.size` warbots at the hull (keeping `keep` at home). Nothing may be built within `clear` tiles of a site.
 */
const SCEN_DIG = {
  out: 4, sec: 240, vault: 600, near: 1.6, most: 3, guard: 5, clear: 1,
  crates: [{ alloy: 8, chip: 4 }, { alloy: 7, chip: 3 }, { alloy: 6, chip: 3 }], vcrates: { alloy: 10, chip: 6, crystal: 6 },
  by: [44, 39, 34, 28, 24],
  probe: { from: 240, every: [420, 330, 270, 220, 180], size: [3, 4, 5, 6, 7], keep: 2 },
  names: ['the cargo bay', 'the drone hangar', 'the relay mast', 'the survey bay', 'the vault'],
};

const SCENARIOS = {
  supply: {
    id: 'supply', name: 'Supply line', line: 'One holds the front, one supplies it.',
    brief: 'One of you holds a front far up Long haul, with no mines near it. The other supplies it from the home colony by rail, road or air. The rival raids the supply line. If the front has no supplies for too long, you lose.',
    intro: [
      'Contingency directive: hold the forward position. Two Commands landed: one at the front, one at home.',
      'The front has no Ore, Crystal or oil in reach. It uses a ration of Ammo and Fuel every 20 seconds.',
      'It takes what it lacks from Home\'s storage near it: the forward Depot by the railhead, or a Rail Station or Mooring Mast there.',
      'The rival, a Salvager, raids the line between them. Hold the front until the time is up.',
    ],
    mode: 'versus', shape: 1, size: 1, players: 3, seed: 11, biome: 'desert', rough: 1, rich: 1, murmur: 'off', style: 'raider', rival: 2,
    seats: [
      { key: 'front', name: 'The Front', job: 'Hold the far front against the rival. You run its guns, its garrison and its walls.', start: 'Ten warbots, two Bulwarks and two Minigun Nests; no mines in reach.',
        goals: [
          { key: 'guns', text: 'Have {n} guns up at the front', n: [4, 5, 6], count: (C) => scenGuns(0),
            hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Minigun Nest</b> (<kbd>G</kbd>) or <b>Pulse Turret</b> (<kbd>T</kbd>).', ui: ".bcard[data-t='minigun'], .bcard[data-t='turret']" },
          { key: 'kills', text: 'Destroy {n} of the rival\'s robots', n: [15, 25, 35], count: (C) => Math.max(0, (S.players[2] ? S.players[2].stats.lost : 0) - (C.foeLost0 || 0)),
            hint: 'Meet raiders with your warbots: <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) where they come.', ui: '#btn-attack, #ar-hold' },
        ] },
      { key: 'home', name: 'Home', job: 'Run the home economy and keep the front stocked: Ammo and Fuel above all.', start: 'A Rail Station by the base, and the railhead: an Outpost and the forward Depot by the front.',
        goals: [
          { key: 'sent', text: 'Send {n} goods to the front', n: [150, 250, 350], count: (C) => C.sent || 0,
            hint: 'Tap the forward Depot → <b>Supply orders</b>: Ammo and Fuel <b>+5</b>. The front draws from it.', ui: "#sh-keep .keep-cell[data-g='ammo'] [data-d='5'], #sh-keep .keep-cell[data-g='fuel'] [data-d='5']" },
          { key: 'carrier', text: 'Run a Freight Train, Road Train or Airship', n: 1, count: (C) => scenOwn(1, ['freight', 'roadtrain', 'airship']),
            hint: 'Lay rail to a <b>Rail Station</b> (<kbd>N</kbd>) by the Depot, then its yard: Freight Trains <b>+1</b>.', ui: ".bcard[data-t='station'], #sh-yard .order-row[data-k='freight'] [data-d='1']" },
        ] },
    ],
    shared: { key: 'hold', text: 'Hold the front for {n} minutes', n: [18, 22, 26], count: (C) => Math.floor(S.time / 60),
      hint: 'Keep the front supplied (Ammo and Fuel) and both Command Bases standing. <b>1×</b> (<kbd>]</kbd>) speeds time.', ui: '#btn-speed' },
    layout(m, W, H) {
      // Home lands at the south end (place 1, the generated colony's), the rival at the nearer of the north end's two
      // (place 2), and the front (place 0) on open level ground two fifths of the way down, with no deposits in reach.
      const home = m.bases[0], north = [m.bases[1], m.bases[2]].filter(Boolean).sort((a, b) => b.y - a.y || a.x - b.x)[0];
      const front = scenSpot(m, W, H, Math.floor(W / 2), Math.round(H * 0.42), 14) || { x: Math.floor(W / 2), y: Math.round(H * 0.42) };
      scenDry(m, W, H, front.x, front.y, SCEN_SUPPLY.dry);
      m.bases = [front, home, north];
    },
    init(C) { S.teams = [0, 0, 1]; C.foeLost0 = 0; C.sent = 0; C.hunger = 0; C.up = 0; },
    setup(C) {
      const F = getE(S.players[0].lander), Hm = getE(S.players[1].lander), R = getE(S.players[2].lander);
      if (!F || !Hm) return;
      // The front: a garrison to hold with, two Minigun Nests toward the rival, and a little stock.
      const stock = { ammo: 30, fuel: 20, cement: 20, alloy: 8, crystal: 12 };
      for (const g in stock) bump(F.stock, g, stock[g]);
      scenArmy(0, F, { warbot: 6, bulwark: 2 });
      const tow = R ? scenToward(F, R, 4) : { x: F.x, y: F.y - 4 };
      preBuild(0, 'minigun', tow.x - 2, tow.y, { reach: 4, road: true });
      preBuild(0, 'minigun', tow.x + 2, tow.y, { reach: 4, road: true });
      // Home: a Rail Station beside the base, and the railhead by the front (an Outpost of Home's, the forward Depot in its land).
      bump(Hm.stock, 'cement', 20); bump(Hm.stock, 'alloy', 10); bump(Hm.stock, 'ammo', 20); bump(Hm.stock, 'fuel', 16);
      preBuild(1, 'station', Hm.x, Hm.y - 4, { reach: 6, road: true });
      const at = scenToward(F, Hm, SCEN_SUPPLY.railhead), zone = S.zone[tIdx(Hm.x, Hm.y)];
      const spot = hordeSpot(at.x, at.y, 6, zone, true) || hordeSpot(at.x, at.y, 9, zone, false);
      if (spot) {
        const op = addBuilding(1, 'outpost', spot.x, spot.y, true);
        computeTerritory();
        const dp = preBuild(1, 'depot', spot.x + 2, spot.y, { reach: 4 });
        if (!dp) computeTerritory();
        if (op) postMsg(1, 'Your railhead: an Outpost and the forward Depot, south of the front. The front draws from your storage there.', op.x, op.y, 'info');
      }
      for (const p of [0, 1]) postMsg(p, p === 0 ? 'You hold the front. Its Command Base draws Ammo, Fuel and building goods from Home\'s storage within 13 tiles: the forward Depot to the south.'
        : 'You run the home base. The front needs the supplies you send: stock the forward Depot by the railhead (its Supply orders), or run a train, Road Train or Airship there.', F.x, F.y, 'info');
    },
    tick(C) {
      const F = getE(S.players[0].lander);
      if (!F || F.dead) return;
      C.up = (C.up || 0) + 1;
      if (C.up % SCEN_SUPPLY.every === 0) scenDraw(C, F);
      if (C.up % SCEN_SUPPLY.ration.every === 0) scenRation(C, F);
      if (C.up % 10 === 3) scenProbe(C, F);
    },
  },
  relief: {
    id: 'relief', name: 'Relief column', line: 'One holds out, one builds the column.',
    brief: 'One Command is under siege far up the map, with a fixed army and no factory. Waves of the Murmur attack it. The other lands far away with an economy but no army. It must build an army and arrive in time.',
    intro: [
      'Contingency directive: relieve the Holdfast. Two Commands landed sixty tiles apart.',
      'The Holdfast has only the army it landed with: no Bot Foundry, no Barracks, no Airfield. The Maw lies north of it.',
      'Every few minutes a wave of the Murmur attacks the Holdfast, bigger each time.',
      'The Relief has a Bot Foundry and an economy, but no army. Build one, march it north, and hold together.',
    ],
    mode: 'colony', shape: 1, size: 1, players: 2, seed: 5521, biome: 'desert', rough: 1, rich: 1, murmur: 'active', rival: -1,
    seats: [
      { key: 'hold', name: 'The Holdfast', job: 'Hold out under siege with the army you landed with. You have no factory, so you can\'t replace losses.', start: 'Twelve warbots, two Bulwarks, two Skirmishers, two Pulse Turrets, two Minigun Nests and a Fuel Station.',
        ban: ['foundry', 'barracks', 'airfield'],
        goals: [
          { key: 'guns', text: 'Have {n} guns up', n: [5, 6, 7], count: (C) => scenGuns(0),
            hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Pulse Turret</b> (<kbd>T</kbd>), facing the Maw to the north.', ui: ".bcard[data-t='turret'], .bcard[data-t='minigun']" },
          { key: 'alive', text: 'Keep {n} of your army standing', n: [6, 5, 4], hold: true, count: (C) => scenOwn(0, null),
            hint: 'Pull damaged warbots back behind the guns: <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) by the base.', ui: '#btn-attack, #ar-hold' },
        ] },
      { key: 'col', name: 'The Relief', job: 'Build an army from nothing and march it north to the Holdfast in time.', start: 'A Bot Foundry already standing, and Alloy and Chips for the first warbots.',
        goals: [
          { key: 'built', text: 'Build {n} warbots', n: [8, 10, 12], count: (C) => scenMade(1),
            hint: 'Tap the Bot Foundry → <b>Order bots</b>: Warbots <b>+1</b>. It needs Alloy and Chips.', ui: "#sh-orders .order-row[data-k='warbot'] [data-d='1']" },
          { key: 'there', text: 'Reach the Holdfast with {n} armed warbots', n: [6, 8, 10], count: (C) => scenAtHold(),
            hint: '<b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>), then click beside the Holdfast\'s Command Base.', ui: '#btn-attack, #ar-hold' },
        ] },
    ],
    shared: { key: 'waves', text: 'Hold out through wave {n}', n: [7, 8, 9], count: (C) => (S.horde ? S.horde.cleared || 0 : 0),
      hint: 'The waves attack only the Holdfast. Destroy each one before the next; <b>1×</b> (<kbd>]</kbd>) speeds time.', ui: '#btn-speed' },
    layout(m, W, H) {
      // The Relief lands at the south end (place 1), the Holdfast (place 0) on open level ground three tenths of the way
      // down from the north; the Maw goes where the north colony would have landed (m.scenMaw: see scenInit).
      const south = m.bases[0], north = m.bases[1] || { x: Math.floor(W / 2), y: 4 };
      const hold = scenSpot(m, W, H, Math.floor(W / 2), Math.round(H * 0.3), 14) || { x: Math.floor(W / 2), y: Math.round(H * 0.3) };
      m.scenMaw = { x: north.x, y: north.y };
      m.bases = [hold, south];
    },
    init(C, opts, m) {
      S.teams = [0, 0];
      const lv = ownKey(HORDE.levels, S.difficulty) ? S.difficulty : 'warlord';
      const maw = m.scenMaw || { x: Math.floor(S.W / 2), y: 3 };
      S.horde = { p: 0, lv, goal: 'endless', of: HORDE.waves, n: 0, at: SCEN_RELIEF.first, warned: 0, q: [], open: [], cleared: 0, kills: 0, sides: 0, rr: 0, maw: 0, lanes: [], mx: maw.x, my: maw.y, mul: SCEN_RELIEF.mul, hmul: SCEN_RELIEF.hmul };
    },
    setup(C) {
      const F = getE(S.players[0].lander), Rl = getE(S.players[1].lander);
      if (!F || !Rl) return;
      const stock = { ammo: 50, crystal: 40, cement: 30, alloy: 14 };
      for (const g in stock) bump(F.stock, g, stock[g]);
      scenArmy(0, F, { warbot: 12, bulwark: 2, skirmisher: 2 });
      const m = S.horde ? { x: S.horde.mx, y: S.horde.my } : { x: F.x, y: F.y - 10 }, tow = scenToward(F, m, 4);
      preBuild(0, 'turret', tow.x - 1, tow.y, { reach: 4, road: true });
      preBuild(0, 'turret', tow.x + 1, tow.y, { reach: 4, road: true });
      preBuild(0, 'minigun', tow.x - 3, tow.y + 1, { reach: 4, road: true });
      preBuild(0, 'minigun', tow.x + 3, tow.y + 1, { reach: 4, road: true });
      const fs = preBuild(0, 'charger', F.x - 3, F.y + 2, { reach: 5, road: true }); // (its Fuel Station charges the Relief's warbots too: chargeOwnerOk)
      if (fs) bump(fs.stock, 'fuel', 12);
      bump(Rl.stock, 'alloy', 8); bump(Rl.stock, 'chip', 4);
      preBuild(1, 'foundry', Rl.x + 3, Rl.y - 2, { reach: 6, road: true });
      postMsg(0, 'You are the Holdfast. No factory: the army you landed with is all you get until the Relief arrives. The Maw lies to the north.', F.x, F.y, 'info');
      postMsg(1, `You are the Relief. The Holdfast is besieged ${Math.round(dist(F.x, F.y, Rl.x, Rl.y))} tiles north. Your Bot Foundry is ready: build warbots and march them there.`, Rl.x, Rl.y, 'info');
    },
  },

  convoys: {
    id: 'convoys', name: 'Trade Post convoys', line: 'One trades, one escorts the convoys.',
    brief: 'Both Commands run trade convoys to the neutral Trade Post and hold it. A Salvager rival ambushes the convoys and tries to take the Post. You win by delivering trade runs, not by holding land.',
    intro: [
      'Contingency directive: keep the Accord ledger open. The Trade Post still trades at Accord rates, with whoever holds it.',
      'Both Commands have a Trade Terminal docked and a Road Train on the road. Every run that gets through counts.',
      'You hold the Post. The rival, a Salvager, ambushes convoys and tries to take the Post. Hold it, escort the convoys and clear the road.',
    ],
    mode: 'versus', shape: 0, size: 1, players: 3, seed: 21, biome: 'savanna', rough: 1, rich: 1, murmur: 'off', style: 'raider', rival: 2,
    seats: [
      { key: 'trade', name: 'The Trader', job: 'Run the long trade routes: keep the Terminal busy and the convoys moving.', start: 'A Trade Terminal at the Trade Post, two Road Trains, and goods to sell.',
        goals: [
          { key: 'runs', text: 'Make {n} trade runs', n: [4, 6, 8], count: (C) => scenRuns(0),
            hint: 'Tap the Terminal → a <b>Send</b> good, a <b>Bring back</b> one → <b>Start route</b> (<kbd>G</kbd>).', ui: '#sh-tgive, #sh-tget, #sh-tgo' },
          { key: 'safe', text: 'Lose at most {n} convoys', n: [3, 2, 1], hold: true, count: (C) => ((S.players[0].stats.convoysLost || 0) <= mPick([3, 2, 1], C.d) ? mPick([3, 2, 1], C.d) : 0),
            hint: 'Tap the Terminal → <b>Escort</b> (<kbd>O</kbd>): two warbots ride with each convoy.', ui: '#sh-escort' },
        ] },
      { key: 'escort', name: 'The Escort', job: 'Protect the convoy roads from the Salvager with warbots and guns, and run a short route of your own.', start: 'A Trade Terminal at the Trade Post, a Road Train, and six more warbots.',
        goals: [
          { key: 'runs', text: 'Make {n} trade runs', n: [2, 3, 4], count: (C) => scenRuns(1),
            hint: 'Tap the Terminal → a <b>Send</b> good, a <b>Bring back</b> one → <b>Start route</b> (<kbd>G</kbd>).', ui: '#sh-tgive, #sh-tget, #sh-tgo' },
          { key: 'kills', text: 'Destroy {n} of the rival\'s robots', n: [10, 15, 20], count: (C) => Math.max(0, (S.players[2] ? S.players[2].stats.lost : 0) - (C.foeLost0 || 0)),
            hint: 'Guard the lanes: <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) on the convoy road.', ui: '#btn-attack, #ar-hold' },
        ] },
    ],
    shared: { key: 'runs', text: 'Deliver {n} trade runs between you', n: [8, 11, 14], count: (C) => scenRuns(0) + scenRuns(1),
      hint: 'Every run either of you finishes counts. Escort the convoys; <b>1×</b> (<kbd>]</kbd>) speeds time.', ui: '#btn-speed' },
    init(C) { S.teams = [0, 0, 1]; C.foeLost0 = 0; },
    setup(C) {
      // Each colony's Terminal docked at the Trade Post (one to a map now: both at the same one; a map with two, the Trader
      // at the farther), a road out to it and Road Trains to serve it, as the Convoy mission lays them.
      const A = getE(S.players[0].lander), B = getE(S.players[1].lander);
      if (!A || !B) return;
      const posts = (S.posts || []).slice().sort((a, c) => (dist2(a.x, a.y, A.x, A.y) + dist2(a.x, a.y, B.x, B.y)) - (dist2(c.x, c.y, A.x, A.y) + dist2(c.x, c.y, B.x, B.y)) || a.x - c.x);
      const pB = posts[0], pA = posts[1] || posts[0];
      for (const [p, L, post, trains] of [[0, A, pA, 2], [1, B, pB, 1]]) {
        if (post) preBuild(p, 'terminal', post.x, post.y, { reach: 2, road: true });
        for (let k = 0; k < trains; k++) enterBuilding(addBot(p, 'roadtrain', L.x, L.y), L);
      }
      if (pB) pB.hold = 0; // (the Trader's team holds the Trade Post from the start: the Salvager comes to take it)
      computeTerritory();
      for (const g in { cement: 30, crystal: 16, fiber: 10 }) bump(A.stock, g, { cement: 30, crystal: 16, fiber: 10 }[g]);
      scenArmy(1, B, { warbot: 6 });
      postMsg(0, 'You are the Trader: your Terminal stands at a Trade Post, and your Road Trains are ready. Start a route and keep it running.', A.x, A.y, 'info');
      postMsg(1, 'You are the Escort: guard the convoy lanes against the Salvager, hold the Trade Post, and run a route of your own from it.', B.x, B.y, 'info');
    },
  },
  fortress: {
    id: 'fortress', name: 'Breaking the fortress', line: 'One digs under, one shells from afar.',
    brief: 'A Warden\'s Command Base stands behind Walls, with Mortar Pits and Flak Guns inside. One Command bores a tunnel under the Walls. The other destroys the guns with Missiles. Take the base together.',
    intro: [
      'Contingency directive: reduce the fortified position. It is walled in, and its Mortar Pits cover every approach.',
      'A Tunneler bores under Walls and breaks out inside. Missile Silos reach the guns from beyond their range.',
      'Open a way in, destroy the guns, and take the Command Base.',
    ],
    mode: 'versus', shape: 0, size: 1, players: 3, seed: 33, biome: 'autumn', rough: 1, rich: 1, murmur: 'off', style: 'turtle', rival: 2,
    seats: [
      { key: 'sap', name: 'The Sappers', job: 'Bore under the Walls with your Tunneler and get warbots inside.', start: 'A Tunneler and Fuel for it, and four more warbots.',
        goals: [
          { key: 'dig', text: 'Bore a tunnel and break out', n: 1, count: (C) => (S.players[0].stats.tunnels || 0) + (S.players[0].stats.sapOpen || 0), // (an older save's sap counts too)
            hint: 'Tap your <b>Tunneler</b> → <b>Bore</b> (<kbd>B</kbd>): click the entrance, each bend, an exit inside the Walls; <kbd>Enter</kbd>.', ui: '#sh-bore, #banner-ok' },
          { key: 'in', text: 'Get {n} warbots inside the Walls', n: [3, 5, 7], count: (C) => scenInside(0),
            hint: 'Select warbots, then <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) past the tunnel\'s exit.', ui: '#btn-attack, #ar-hold' },
        ] },
      { key: 'gun', name: 'The Battery', job: 'Destroy the fortress\'s guns with Missiles, and draw their fire away from the Sappers.', start: 'A Missile Factory already standing, and Alloy, Chips and Fuel for the first Missiles.',
        goals: [
          { key: 'silo', text: 'Build a Missile Silo', n: 1, count: (C) => scenBuilt(1, 'silo'),
            hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Missile Silo</b> (<kbd>I</kbd>), within reach of the fortress.', ui: ".bcard[data-t='silo']" },
          { key: 'guns', text: 'Destroy {n} of the fortress\'s guns', n: [3, 4, 5], count: (C) => Math.max(0, (C.guns0 || 0) - scenGuns(2)),
            hint: 'Tap the Silo → <b>Aim missile</b> (<kbd>F</kbd>), then click a Mortar Pit or Flak Gun.', ui: '#sh-aim' },
        ] },
    ],
    shared: { key: 'base', text: 'Take the fortress\'s Command Base', n: 1, count: (C) => (S.players[2] && S.players[2].out ? 1 : 0),
      hint: 'Once inside, tap the rival <b>Command Base</b> → <b>Send warbots</b> (<kbd>Q</kbd>) to capture it.', ui: '#sh-send' },
    init(C) { S.teams = [0, 0, 1]; },
    setup(C) {
      const A = getE(S.players[0].lander), B = getE(S.players[1].lander), R = getE(S.players[2].lander);
      if (!A || !B || !R) return;
      scenFortress(R);
      C.guns0 = scenGuns(2);
      bump(A.stock, 'cement', 16); bump(A.stock, 'fuel', 30);
      scenArmy(0, A, { warbot: 4 });
      addBot(0, 'tunneler', A.x + 0.5, A.y + 2.5);
      preBuild(1, 'munitions', B.x + 3, B.y - 2, { reach: 6, road: true });
      for (const g in { alloy: 14, chip: 6, fuel: 10, cement: 10 }) bump(B.stock, g, { alloy: 14, chip: 6, fuel: 10, cement: 10 }[g]);
      postMsg(0, 'You are the Sappers. The fortress has Walls all around it: your Tunneler bores under the Walls and breaks out inside.', A.x, A.y, 'info');
      postMsg(1, 'You are the Battery. Your Missile Factory is ready: build a Missile Silo in reach of the fortress and destroy its guns.', B.x, B.y, 'info');
    },
  },
  uplinks: {
    id: 'uplinks', name: 'The Uplink race', line: 'Hold all three, together.',
    brief: 'There are three Uplinks on the map. Hold all three between you, unjammed, until the clock runs out. The rival wins if it holds two of them for five minutes.',
    intro: [
      'Contingency directive: secure the Uplinks. Under Accord rules, whoever holds them speaks for the planet.',
      'They come online at minute 8. An Uplink is held while it stands in your land and no rival warbot jams it.',
      'The rival wants them too. It wins if it has two of them in its land for five minutes.',
    ],
    mode: 'versus', shape: 0, size: 1, players: 3, seed: 21, biome: 'desert', rough: 1, rich: 1, murmur: 'off', style: 'balanced', rival: 2,
    seats: [
      { key: 'claim', name: 'The Signal', job: 'Push Outposts out to the Uplinks and claim them.', start: 'Cement and Fiber for Outposts, and two Skirmishers to scout.',
        goals: [
          { key: 'held', text: 'Hold {n} Uplinks in your land', n: 2, count: (C) => (S.upHeld ? S.upHeld[0] || 0 : 0),
            hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Outpost</b> (<kbd>O</kbd>) beside an Uplink.', ui: ".bcard[data-t='outpost']" },
          { key: 'posts', text: 'Have {n} Outposts', n: [3, 4, 5], count: (C) => scenBuilt(0, 'outpost'),
            hint: 'Outposts hold the land the Uplinks stand in: <b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Outpost</b> (<kbd>O</kbd>).', ui: ".bcard[data-t='outpost']" },
        ] },
      { key: 'shield', name: 'The Shield', job: 'Guard the Uplinks you hold, and jam the rival\'s.', start: 'A Pulse Turret by the base, and Alloy and Crystal for more guns.',
        goals: [
          { key: 'guns', text: 'Have {n} guns by the Uplinks', n: [2, 3, 4], count: (C) => scenGunsNear(1),
            hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Pulse Turret</b> (<kbd>T</kbd>) within 6 tiles of an Uplink.', ui: ".bcard[data-t='turret'], .bcard[data-t='minigun']" },
          { key: 'jam', text: 'Jam the rival\'s Uplinks for {n} seconds', n: [30, 60, 90], count: (C) => C.jamT || 0,
            hint: 'Warbots by a rival Uplink jam it: <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) beside it.', ui: '#btn-attack, #ar-hold' },
        ] },
    ],
    shared: { key: 'all', text: 'Hold all the Uplinks between you for {n} minutes', n: [3, 4, 5], count: (C) => Math.floor((C.upT || 0) / 60),
      hint: 'Every Uplink in your two colonies\' land, none jammed: the clock runs (from minute 8).', ui: '#btn-speed' },
    init(C) { S.teams = [0, 0, 1]; S.victory = 'uplinks'; C.upT = 0; C.jamT = 0; },
    setup(C) {
      const A = getE(S.players[0].lander), B = getE(S.players[1].lander);
      if (!A || !B) return;
      bump(A.stock, 'cement', 24); bump(A.stock, 'fiber', 12);
      scenArmy(0, A, { skirmisher: 2 });
      const tw = (S.uplinks || []).length ? scenToward(B, S.uplinks.slice().sort((a, c) => dist2(a.x, a.y, B.x, B.y) - dist2(c.x, c.y, B.x, B.y))[0], 4) : { x: B.x, y: B.y - 4 };
      preBuild(1, 'turret', tw.x, tw.y, { reach: 4, road: true, stock: { crystal: 12 } });
      bump(B.stock, 'alloy', 10); bump(B.stock, 'crystal', 16); bump(B.stock, 'cement', 10);
      postMsg(0, 'You are the Signal: push Outposts out to the Uplinks and claim them.', A.x, A.y, 'info');
      postMsg(1, 'You are the Shield: guard the Uplinks you hold, and jam the rival\'s with warbots beside them.', B.x, B.y, 'info');
    },
    tick(C) {
      // (the Uplinks themselves: updateUplinks, the Uplinks victory; here, the shared clock and the jamming)
      const U = S.uplinks || [];
      if (!U.length) return;
      if (S.time >= UPLINK.online && U.every((u) => (u.owner === 0 || u.owner === 1) && !u.jam)) C.upT = (C.upT || 0) + 1;
      if (U.some((u) => u.owner === 2 && u.jam === 2)) C.jamT = (C.jamT || 0) + 1;
    },
  },

  builder: {
    id: 'builder', name: 'Builder and guard', line: 'One builds the Great Uplink, one defends it.',
    brief: 'One Command builds a Great Uplink and transmits from it. The other defends it against a Steward rival that tries to destroy it. Transmit for eight minutes to win.',
    intro: [
      'Contingency directive: open a channel home. A Great Uplink can still reach past the Silence, if it is held long enough.',
      'Transmission opens 25 minutes in and needs three Generators with Fuel by the dish. Eight minutes of transmission wins.',
      'Every rival attacks a transmitting dish first. Its armed warbots within 3 tiles jam it.',
    ],
    mode: 'versus', shape: 0, size: 1, players: 3, seed: 45, biome: 'polar', rough: 1, rich: 1, murmur: 'off', style: 'balanced', rival: 2, upWin: true,
    seats: [
      { key: 'build', name: 'The Builder', job: 'Build the Great Uplink, power it and transmit.', start: 'The Great Uplink\'s Cement, Alloy, Chips and Crystal already in store.',
        goals: [
          { key: 'dish', text: 'Build the Great Uplink', n: 1, count: (C) => scenBuilt(0, 'gup'),
            hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Mega</b> (<kbd>5</kbd>) → <b>Great Uplink</b> (<kbd>U</kbd>): 3 by 3, near your base.', ui: "#build-tabs [data-g='mega'], .bcard[data-t='gup']" },
          { key: 'gens', text: 'Power it: {n} Generators beside it', n: 3, count: (C) => scenGens(0),
            hint: '<b>Make</b> (<kbd>2</kbd>) → <b>Generator</b> (<kbd>G</kbd>), within 4 tiles of the Great Uplink; keep them fed with Fuel.', ui: ".bcard[data-t='generator']" },
        ] },
      { key: 'guard', name: 'The Guard', job: 'Keep the dish standing and unjammed: guns around it, warbots in front of it.', start: 'Two Pulse Turrets and six more warbots.',
        goals: [
          { key: 'guns', text: 'Have {n} guns by the Great Uplink', n: [3, 4, 5], count: (C) => scenGunsBy(1, scenDish()),
            hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Pulse Turret</b> (<kbd>T</kbd>) within 6 tiles of the dish.', ui: ".bcard[data-t='turret'], .bcard[data-t='minigun']" },
          { key: 'kills', text: 'Destroy {n} of the rival\'s robots', n: [10, 15, 20], count: (C) => Math.max(0, (S.players[2] ? S.players[2].stats.lost : 0) - (C.foeLost0 || 0)),
            hint: 'Stop them before they reach the dish: <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) on their way in.', ui: '#btn-attack, #ar-hold' },
        ] },
    ],
    shared: { key: 'air', text: 'Transmit for {n} minutes', n: 8, count: (C) => { const b = scenDish(); return b ? Math.floor((b.gT || 0) / 60) : 0; },
      hint: 'The dish\'s panel → <b>Begin transmission</b>, from minute 25. Keep rival warbots 3 tiles off it.', ui: '#sh-gup-begin' },
    init(C) { S.teams = [0, 0, 1]; C.foeLost0 = 0; },
    setup(C) {
      const A = getE(S.players[0].lander), B = getE(S.players[1].lander), R = getE(S.players[2].lander);
      if (!A || !B) return;
      for (const g in BDEFS.gup.cost) bump(A.stock, g, BDEFS.gup.cost[g]);
      const tw = R ? scenToward(A, R, 6) : { x: A.x, y: A.y - 6 };
      preBuild(1, 'turret', B.x + 2, B.y - 3, { reach: 4, road: true, stock: { crystal: 12 } });
      preBuild(1, 'turret', B.x - 2, B.y - 3, { reach: 4, road: true, stock: { crystal: 12 } });
      scenArmy(1, B, { warbot: 6 });
      postMsg(0, `You are the Builder: the Great Uplink's goods are in your store. Build it near your base${tw ? '' : ''}, power it, and begin transmission at minute 25.`, A.x, A.y, 'info');
      postMsg(1, 'You are the Guard: the dish goes up in your partner\'s land. Every rival attacks it once it transmits: have your guns and warbots there first.', B.x, B.y, 'info');
    },
  },
  fronts: {
    id: 'fronts', name: 'Two fronts', line: 'Each holds one front; you share one reserve.',
    brief: 'Two rivals attack from the north and the south ends of Long Haul, and each of you holds one side. You share one reserve of warbots: those one of you calls are not there for the other.',
    intro: [
      'Contingency directive: hold the corridor. Two rival Commands are advancing from either end.',
      'Each of you holds a front. The Carrier\'s reserve is shared: call warbots from it on the Goal card.',
      'A warbot called to one front is not there for the other. Agree on how to use them.',
    ],
    mode: 'versus', shape: 22, size: 1, players: 4, seed: 6, biome: 'jungle', rough: 1, rich: 1, murmur: 'off', style: 'rusher', styles: ['rusher', 'raider'], rival: 2, rivals: [2, 3],
    reserve: { warbot: [14, 12, 10], bulwark: [4, 3, 2] },
    seats: [
      { key: 'north', name: 'The North Front', job: 'Hold the north against the rival coming down from that end.', start: 'Two Minigun Nests facing north, and Fuel.',
        goals: [
          { key: 'guns', text: 'Have {n} guns up', n: [4, 5, 6], count: (C) => scenGuns(0),
            hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Minigun Nest</b> (<kbd>G</kbd>) or <b>Pulse Turret</b> (<kbd>T</kbd>).', ui: ".bcard[data-t='minigun'], .bcard[data-t='turret']" },
          { key: 'kills', text: 'Destroy {n} of the north rival\'s robots', n: [10, 15, 20], count: (C) => Math.max(0, (S.players[2] ? S.players[2].stats.lost : 0) - (C.foeLost0 || 0)),
            hint: 'Short of warbots? <b>Call 2</b> from the reserve on the Goal card, then <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b>.', ui: '#objective [data-scenres], #btn-attack' },
        ] },
      { key: 'south', name: 'The South Front', job: 'Hold the south against the rival coming up from that end.', start: 'Four Skirmishers, and Cement for Walls.',
        goals: [
          { key: 'guns', text: 'Have {n} guns up', n: [4, 5, 6], count: (C) => scenGuns(1),
            hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Minigun Nest</b> (<kbd>G</kbd>) or <b>Pulse Turret</b> (<kbd>T</kbd>).', ui: ".bcard[data-t='minigun'], .bcard[data-t='turret']" },
          { key: 'kills', text: 'Destroy {n} of the south rival\'s robots', n: [10, 15, 20], count: (C) => Math.max(0, (S.players[3] ? S.players[3].stats.lost : 0) - (C.foeLost1 || 0)),
            hint: 'Short of warbots? <b>Call 2</b> from the reserve on the Goal card, then <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b>.', ui: '#objective [data-scenres], #btn-attack' },
        ] },
    ],
    shared: { key: 'hold', text: 'Hold both fronts for {n} minutes', n: [16, 20, 24], count: (C) => Math.floor(S.time / 60),
      hint: 'Both Command Bases standing to the end. Share the reserve; <b>1×</b> (<kbd>]</kbd>) speeds time.', ui: '#btn-speed' },
    layout(m, W, H) {
      // The two of you back to back in the middle, the North Front two fifths of the way down, the South Front three fifths;
      // a rival at each end, at the west landing sites (the east ones stay empty).
      const north = [m.bases[2], m.bases[3]].filter(Boolean).sort((a, b) => a.x - b.x)[0], south = [m.bases[0], m.bases[1]].filter(Boolean).sort((a, b) => a.x - b.x)[0];
      const a = scenSpot(m, W, H, Math.floor(W / 2), Math.round(H * 0.4), 12) || { x: Math.floor(W / 2), y: Math.round(H * 0.4) };
      const b = scenSpot(m, W, H, Math.floor(W / 2), Math.round(H * 0.6), 12) || { x: Math.floor(W / 2), y: Math.round(H * 0.6) };
      m.bases = [a, b, north, south];
    },
    init(C) { S.teams = [0, 0, 1, 1]; C.foeLost0 = 0; C.foeLost1 = 0; },
    setup(C) {
      const A = getE(S.players[0].lander), B = getE(S.players[1].lander);
      if (!A || !B) return;
      preBuild(0, 'minigun', A.x - 2, A.y - 4, { reach: 4, road: true });
      preBuild(0, 'minigun', A.x + 2, A.y - 4, { reach: 4, road: true });
      bump(A.stock, 'fuel', 16);
      scenArmy(1, B, { skirmisher: 4 });
      bump(B.stock, 'cement', 30);
      for (const p of [0, 1]) postMsg(p, `You hold the ${p ? 'south' : 'north'} front. A rival attacks you from that end of the map. The shared reserve's warbots are on the Goal card: ${SCEN_RESERVE.n} at a time, at your Command Base.`, p ? B.x : A.x, p ? B.y : A.y, 'info');
    },
  },
  holdout: {
    id: 'holdout', name: 'Holdout together', line: 'One base, two build menus.',
    brief: 'One colony run by both of you against growing waves of the Murmur. The Engineer builds the economy and the Warden builds the defenses. Neither can build what the other does.',
    intro: [
      'Contingency directive: hold the landing site. One Command Base, two Commands sharing it.',
      'The Maw lies at the far end of Long haul. A wave comes out of it every few minutes, bigger each time.',
      'The Engineer builds everything but the defenses; the Warden builds only the defenses.',
    ],
    mode: 'colony', shape: 1, size: 1, players: 2, seed: 77, biome: 'savanna', rough: 1, rich: 1, murmur: 'active', rival: -1, crew: true,
    seats: [
      { key: 'eng', name: 'The Engineer', job: 'Build the economy: mines, factories, Fuel and the Bot Foundry.', start: 'A Bot Foundry already standing.',
        menu: (type) => !(BDEFS[type].war || BDEFS[type].mil), menuText: 'The Engineer builds everything on Gather, Make and Move; the Warden, the Defend tab.',
        goals: [
          { key: 'ammo', text: 'Make {n} Ammo', n: [30, 50, 70], count: (C) => (S.players[0].made && S.players[0].made.ammo) || 0,
            hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Make</b> (<kbd>2</kbd>) → <b>Ammo Plant</b> (<kbd>I</kbd>): Alloy and Cement in, Ammo out.', ui: ".bcard[data-t='armory']" },
          { key: 'bots', text: 'Build {n} warbots', n: [6, 8, 10], count: (C) => scenMade(0),
            hint: 'Tap the Bot Foundry → <b>Order bots</b>: Warbots <b>+1</b>. It needs Alloy and Chips.', ui: "#sh-orders .order-row[data-k='warbot'] [data-d='1']" },
        ] },
      { key: 'ward', name: 'The Warden', job: 'Build the defenses: guns, Bunkers, Outposts, and the Walls in Paths.', start: 'Two Pulse Turrets and four warbots.',
        menu: (type) => !!(BDEFS[type].war || BDEFS[type].mil), menuText: 'The Warden builds the Defend tab; the Engineer, the rest.',
        goals: [
          { key: 'guns', text: 'Have {n} guns up', n: [5, 7, 9], count: (C) => scenGuns(0),
            hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Pulse Turret</b> (<kbd>T</kbd>), across the way the Maw comes.', ui: ".bcard[data-t='turret'], .bcard[data-t='minigun']" },
          { key: 'walls', text: 'Have {n} Walls and Gates', n: [8, 12, 16], count: (C) => scenBuilt(0, 'wall') + scenBuilt(0, 'gate'),
            hint: '<b>Paths</b> (<kbd>R</kbd>) → <b>Walls</b> (<kbd>X</kbd>): drag a line in front of the guns, then <b>Build</b>.', ui: "#banner-seg [data-v='wall'], #banner-ok" },
        ] },
    ],
    shared: { key: 'waves', text: 'Hold out through wave {n}', n: [8, 10, 12], count: (C) => (S.horde ? S.horde.cleared || 0 : 0),
      hint: 'Clear each wave before the next. The Warden\'s guns need the Engineer\'s Ammo and Crystal.', ui: '#btn-speed' },
    init(C, opts, m) {
      const lv = ownKey(HORDE.levels, S.difficulty) ? S.difficulty : 'warlord', maw = m.bases[1] || { x: Math.floor(S.W / 2), y: 3 };
      S.horde = { p: 0, lv, goal: 'endless', of: HORDE.waves, n: 0, at: 150, warned: 0, q: [], open: [], cleared: 0, kills: 0, sides: 0, rr: 0, maw: 0, lanes: [], mx: maw.x, my: maw.y, mul: 1 + HORDE.crew.per }; // (as Horde's for a colony two people run)
    },
    setup(C) {
      const L = getE(S.players[0].lander), maw = S.horde ? { x: S.horde.mx, y: S.horde.my } : { x: L.x, y: L.y - 10 }, tw = scenToward(L, maw, 4);
      preBuild(0, 'foundry', L.x + 3, L.y + 2, { reach: 6, road: true });
      preBuild(0, 'turret', tw.x - 1, tw.y, { reach: 4, road: true, stock: { crystal: 12 } });
      preBuild(0, 'turret', tw.x + 1, tw.y, { reach: 4, road: true, stock: { crystal: 12 } });
      scenArmy(0, L, { warbot: 4 });
      postMsg(0, 'One colony, two Commands: the Engineer builds the economy, the Warden the defenses. The Maw lies at the far end; the first wave comes in 2½ minutes.', L.x, L.y, 'info');
    },
  },
  argos: {
    id: 'argos', name: 'Argos landing', line: 'Two bases that must supply each other.',
    brief: 'Two Commands land at opposite ends of Argos, the silent moon. The Rim has Ore and oil but no Crystal; the Mare has Crystal but no Ore or oil. Each Command Base burns Fuel and Crystal. Send your partner what it lacks, or its base shuts down and you both lose.',
    intro: [
      'Contingency directive: hold the landing on Argos. Two Commands down, the length of the moon apart.',
      'Each Command Base burns 1 Fuel and 1 Crystal every 30 seconds. Without either one for too long, it shuts down.',
      'The Rim has Ore and oil and no Crystal. The Mare has Crystal and no Ore or oil. Neither can last without the other.',
      'Send goods to your partner from the Goal card: a cargo hop over the craters, 40 seconds in flight. A rival Command holds the middle.',
    ],
    mode: 'versus', shape: 1, size: 2, players: 3, seed: 61, biome: 'lunar', rough: 1, rich: 1, murmur: 'off', style: 'turtle', rival: 2, send: true,
    seats: [
      { key: 'rim', name: 'The Rim', job: 'Mine the little Ore there is, make Fuel from oil, and keep the Mare supplied with Fuel and Alloy.', start: 'Fuel and Alloy in store, and only 10 Crystal.',
        goals: [
          { key: 'fuel', text: 'Send {n} Fuel to the Mare', n: [30, 40, 50], count: (C) => scenGave(0, 'fuel'),
            hint: 'Goal card → <b>10 Fuel</b>. More: <b>Build</b> (<kbd>B</kbd>) → <b>Gather</b> (<kbd>1</kbd>) → <b>Oil Pump</b> (<kbd>P</kbd>), then a <b>Refinery</b> (<kbd>2</kbd> <kbd>R</kbd>).', ui: "#objective [data-scensend='fuel']" },
          { key: 'bots', text: 'Build {n} warbots', n: [4, 6, 8], count: (C) => scenMade(0),
            hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Make</b> (<kbd>2</kbd>) → <b>Bot Foundry</b> (<kbd>B</kbd>); its Chips come from the Mare.', ui: ".bcard[data-t='foundry'], #sh-orders .order-row[data-k='warbot'] [data-d='1']" },
        ] },
      { key: 'mare', name: 'The Mare', job: 'Mine the Crystal fields, make Chips, and keep the Rim supplied with Crystal and Chips.', start: 'Crystal in store, and only 10 Fuel.',
        goals: [
          { key: 'crystal', text: 'Send {n} Crystal to the Rim', n: [30, 40, 50], count: (C) => scenGave(1, 'crystal'),
            hint: 'Goal card → <b>10 Crystal</b>. More: <b>Build</b> (<kbd>B</kbd>) → <b>Gather</b> (<kbd>1</kbd>) → <b>Crystal Tap</b> (<kbd>C</kbd>) by a field.', ui: "#objective [data-scensend='crystal']" },
          { key: 'chips', text: 'Make {n} Chips', n: [8, 12, 16], count: (C) => (S.players[1].made && S.players[1].made.chip) || 0,
            hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Make</b> (<kbd>2</kbd>) → <b>Chip Fab</b> (<kbd>F</kbd>): Crystal and Alloy in; the Rim sends Alloy.', ui: ".bcard[data-t='fab']" },
        ] },
    ],
    shared: { key: 'hold', text: 'Keep both Commands supplied for {n} minutes', n: [18, 22, 26], count: (C) => Math.floor(S.time / 60),
      hint: 'Fuel and Crystal in both Command Bases, both standing. <b>1×</b> (<kbd>]</kbd>) speeds time.', ui: '#btn-speed' },
    layout(m, W, H) {
      // The Rim at the south end (place 0, the generated colony's), the Mare at the farther of the north end's two (place
      // 1), the rival on open ground in the middle (place 2). Then the moon's split: no Crystal in the south part, no Ore,
      // oil or uranium in the north, the middle (the rival's) as made; and half the Ore there was everywhere.
      const rim = m.bases[0], mare = [m.bases[1], m.bases[2]].filter(Boolean).sort((a, b) => a.y - b.y || a.x - b.x)[0];
      const mid = scenSpot(m, W, H, Math.floor(W / 2), Math.floor(H / 2), 14) || { x: Math.floor(W / 2), y: Math.floor(H / 2) };
      const K = SCEN_ARGOS;
      for (let t = 0; t < W * H; t++) {
        const y = (t / W) | 0, r = m.res[t];
        if (r === R_ORE) m.amt[t] = Math.max(1, Math.round(m.amt[t] * K.ore));
        if ((y >= H * K.south && r === R_CRYSTAL) || (y < H * K.north && (r === R_ORE || r === R_OIL || r === R_URANIUM))) { m.res[t] = 0; m.amt[t] = 0; }
      }
      m.bases = [rim, mare, mid];
    },
    init(C) { S.teams = [0, 0, 1]; C.hung = [0, 0]; C.warn = [0, 0]; C.up = 0; C.tx = [{}, {}]; C.ship = []; },
    setup(C) {
      const A = getE(S.players[0].lander), B = getE(S.players[1].lander);
      if (!A || !B) return;
      // Each starts short of what its side lacks: the Rim of Crystal, the Mare of Fuel (and of Alloy, with no Ore).
      A.stock.crystal = SCEN_ARGOS.short; bump(A.stock, 'fuel', 20); bump(A.stock, 'alloy', 10);
      B.stock.fuel = SCEN_ARGOS.short; bump(B.stock, 'crystal', 30); bump(B.stock, 'fiber', 8);
      postMsg(0, 'You are the Rim: Ore and oil on your side, no Crystal. Your Command Base burns Fuel and Crystal: the Mare sends Crystal, you send Fuel (Goal card).', A.x, A.y, 'info');
      postMsg(1, 'You are the Mare: Crystal on your side, no Ore or oil. Your Command Base burns Fuel and Crystal: the Rim sends Fuel, you send Crystal (Goal card).', B.x, B.y, 'info');
    },
    tick(C) {
      C.up = (C.up || 0) + 1;
      scenLand(C);
      if (C.up % SCEN_ARGOS.ration.every === 0) for (const k of [0, 1]) scenUpkeep(C, k);
    },
  },
  salvage: {
    id: 'salvage', name: 'Pathfinder salvage', line: 'One digs, one keeps the dig clear.',
    brief: 'The Pathfinder\'s hull lies half-buried in the Rust, on neutral ground between you. Dig out its four sections with Graders and open its vault before sand buries it again. A Salvager wants the same wreck.',
    intro: [
      'Contingency directive: recover the Pathfinder. Its hull lies in the dunes between the two landings. Last contact: T−40.',
      'Four sections to dig out, then the vault. Graders parked beside a dig site dig it; nothing digs while a rival robot stands within 5 tiles.',
      'Each section dug out gives crates of the Pathfinder\'s stock. Warbots on Hold ground by the hull carry them to your base.',
      'A Salvager wants the same wreck. Sand is also covering the dig again: open the vault before it is buried.',
    ],
    mode: 'versus', shape: 0, size: 2, players: 3, seed: 51, biome: 'desert', rough: 1, rich: 1, murmur: 'off', style: 'raider', rival: 2, dig: true,
    seats: [
      { key: 'dig', name: 'The Digger', job: 'Dig the hull out with Graders, and build more of them.', start: 'Two Graders, a Bot Foundry with Alloy and Chips for more, two Minigun Nests and two more warbots.',
        goals: [
          { key: 'secs', text: 'Dig out {n} sections of the hull', n: 4, count: (C) => scenDug(),
            hint: 'Goal card → <b>Send Graders</b>, or select a Grader (<kbd>Shift+J</kbd>) and right-click beside a dig site.', ui: '#objective [data-scendig]' },
          { key: 'graders', text: 'Have {n} Graders', n: [3, 4, 5], count: (C) => scenOwn(0, ['grader']),
            hint: 'Tap the Bot Foundry → <b>Order bots</b>: Graders <b>+1</b>. It needs Alloy and Chips.', ui: "#sh-orders .order-row[data-k='grader'] [data-d='1']" },
        ] },
      { key: 'screen', name: 'The Screen', job: 'Keep the Salvager away from the dig, and bring the salvage back.', start: 'Six more warbots, two Bulwarks and a Pulse Turret.',
        goals: [
          { key: 'crates', text: 'Bring back {n} crates from the dig', n: [6, 10, 14], count: (C) => (S.players[1].stats.looted || 0),
            hint: 'Select warbots, then <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) by the hull: they bring back its crates.', ui: '#btn-attack, #ar-hold' },
          { key: 'kills', text: 'Destroy {n} of the Salvager\'s robots', n: [8, 12, 16], count: (C) => Math.max(0, (S.players[2] ? S.players[2].stats.lost : 0) - (C.foeLost0 || 0)),
            hint: 'Stop its warbots before they reach the hull: <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) on their way in.', ui: '#btn-attack, #ar-hold' },
        ] },
    ],
    shared: { key: 'vault', text: 'Open the Pathfinder\'s vault', n: 1, count: (C) => (C.dig && C.dig[4] && C.dig[4].w <= 0 ? 1 : 0),
      hint: 'Dig out the four sections, then Graders by the hull open the vault. Keep the Salvager 5 tiles off.', ui: '#objective [data-scendig]' },
    // (the landings as the map makes them: the Digger, the Screen, the rival; the hull is found once all is down: scenDigSites)
    init(C) { S.teams = [0, 0, 1]; C.foeLost0 = 0; C.up = 0; C.dig = []; },
    setup(C) {
      const A = getE(S.players[0].lander), B = getE(S.players[1].lander);
      if (!A || !B) return;
      scenDigSites(C, A);
      preBuild(0, 'foundry', A.x + 3, A.y + 2, { reach: 6, road: true });
      for (let k = 0; k < 2; k++) enterBuilding(addBot(0, 'grader', A.x, A.y), A);
      scenArmy(0, A, { warbot: 2 });
      const R0 = getE(S.players[2].lander), at = scenToward(A, R0 || C.hull, 4);
      for (const dx of [-2, 2]) preBuild(0, 'minigun', at.x + dx, at.y, { reach: 4, road: true, stock: { ammo: 8 } });
      bump(A.stock, 'alloy', 16); bump(A.stock, 'chip', 8); bump(A.stock, 'fuel', 10);
      const tw = scenToward(B, C.hull, 4);
      preBuild(1, 'turret', tw.x, tw.y, { reach: 4, road: true, stock: { crystal: 12 } });
      scenArmy(1, B, { warbot: 6, bulwark: 2 });
      bump(B.stock, 'ammo', 20);
      // The Salvager came for the wreck in strength: a garrison and two Pulse Turrets toward the hull.
      const R = getE(S.players[2].lander);
      if (R) {
        scenArmy(2, R, { warbot: 4 });
        const rt = scenToward(R, C.hull, 4);
        for (const dx of [-2, 2]) preBuild(2, 'turret', rt.x + dx, rt.y, { reach: 4, road: true, stock: { crystal: 12 } });
      }
      postMsg(0, 'You are the Digger. The Pathfinder\'s hull lies between the landings: send your Graders to it from the Goal card, and order more at the Bot Foundry.', A.x, A.y, 'info');
      postMsg(1, 'You are the Screen. Keep the Salvager 5 tiles off the dig, or nothing gets dug; your warbots on Hold ground by the hull bring its crates back.', B.x, B.y, 'info');
    },
    tick(C) {
      C.up = (C.up || 0) + 1;
      scenDigTick(C);
      if (C.result) return;
      if (C.up % 10 === 7) scenDigProbe(C);
      const by = mPick(SCEN_DIG.by, C.d) * 60, left = by - S.time;
      if (left === 300 || left === 60) for (const p of [0, 1]) postMsg(p, `Sand is covering the Pathfinder again: ${left / 60} minute${left === 60 ? '' : 's'} to open the vault.`, C.hull.x, C.hull.y, left === 60 ? 'lost' : 'bad');
      if (S.time >= by && !(C.dig[4] && C.dig[4].w <= 0)) {
        for (const p of [0, 1]) postMsg(p, 'The dunes have buried the Pathfinder again. The dig is lost.', C.hull.x, C.hull.y, 'lost');
        scenLose('time');
      }
    },
  },
};

/* ------------------------------------------------------------------ the map and the landing */

/** newGame's options for a co-op scenario (opts.scen: { id }): the scenario's own map and rules, the level and people kept. */
function scenOpts(opts) {
  const def = opts.scen && typeof opts.scen === 'object' && ownKey(SCENARIOS, opts.scen.id) ? SCENARIOS[opts.scen.id] : null;
  if (!def) { const o = { ...opts }; delete o.scen; return o; }
  return {
    seed: def.seed, difficulty: opts.difficulty, mode: def.mode, size: def.size, rough: def.rough, rich: def.rich, shape: def.shape, biome: def.biome,
    players: def.players, style: def.style || 'balanced', styles: def.styles, murmur: def.murmur, humans: opts.humans, scars: opts.scars, mega: def.upWin ? true : opts.mega,
    upgrades: opts.upgrades, nuke: false, events: false, upWin: !!def.upWin, victory: 'capture', teams: false, mods: [],
    layout: def.layout ? (m, W, H) => def.layout(m, W, H) : undefined, scenDef: def,
  };
}

/** The nearest middle of a 5 by 5 square of open, level ground to (tx, ty), within r tiles, on the map as generated (m), or null. */
function scenSpot(m, W, H, tx, ty, r) {
  let best = null, bd = Infinity;
  for (let j = 3; j < H - 3; j++) for (let i = 3; i < W - 3; i++) {
    const d = dist2(i, j, tx, ty);
    if (d > r * r || d >= bd) continue;
    const e = m.elev[j * W + i];
    let ok = true;
    for (let dj = -2; dj <= 2 && ok; dj++) for (let di = -2; di <= 2; di++) {
      const u = (j + dj) * W + i + di;
      if (m.terrain[u] !== T_GROUND || m.ramp[u] || m.elev[u] !== e || (m.lava && m.lava[u]) || (m.ford && m.ford[u]) || (m.tidal && m.tidal[u]) || (m.fault && m.fault[u])) { ok = false; break; }
    }
    if (ok) { bd = d; best = { x: i, y: j }; }
  }
  if (best) for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const u = (best.y + dj) * W + best.x + di; m.res[u] = 0; m.amt[u] = 0; } // (nothing on the landing ground)
  return best;
}

/** No deposits to mine within r tiles of (x, y): Ore, Crystal, oil, uranium and Bloom veins taken off the map as generated. */
function scenDry(m, W, H, x, y, r) {
  for (let j = Math.max(0, y - r); j <= Math.min(H - 1, y + r); j++) for (let i = Math.max(0, x - r); i <= Math.min(W - 1, x + r); i++) {
    const t = j * W + i;
    if (dist2(i, j, x, y) <= r * r && [R_ORE, R_CRYSTAL, R_OIL, R_URANIUM, R_VEIN].includes(m.res[t])) { m.res[t] = 0; m.amt[t] = 0; }
  }
}

/** The colonies the seats play: each seat its own (place k), or one shared colony (def.crew: colony 0, run by both). */
function scenCols() { const def = scenDef(); return !def ? [] : def.crew ? [0] : def.seats.map((s, k) => k); }
/** (one shared colony) Which seat lockstep player q plays: place 0 is seat 0; the partner, seated after the colonies, seat 1. */
function scenSeatOf(q) { return q === 0 ? 0 : 1; }

/**
 * (ORDERS.place: one shared colony, different build menus) Why the person giving this order (`by`, ORDER_BY) may not
 * place `type` ('' if they may): each seat's `menu(type)` says what it builds. Alone (no person: single player) nothing is refused.
 */
function scenPlaceBan(by, type) {
  const def = scenDef();
  if (!def || !def.crew || !(by >= 0) || !BDEFS[type]) return '';
  const k = scenSeatOf(by), seat = def.seats[k];
  if (!seat.menu || seat.menu(type)) return '';
  const other = def.seats[1 - k];
  return `${BDEFS[type].name} isn't on ${seat.name}'s build menu: ${other.name} builds it (${scenWho(1 - k)}). ${seat.menuText}`;
}

/**
 * The shared reserve (def.reserve: { kind: how many, by level }): warbots either seat calls up, SCEN_RESERVE.n at a time,
 * at its own Command Base, from one pool (ORDERS.scenReserve). What one takes, the other can't. In S.scen.res.
 */
const SCEN_RESERVE = { n: 2, every: 20 };
function scenCallReserve(p, kind) {
  const def = scenDef(), C = S.scen;
  if (!def || !def.reserve || !C.res || !scenCols().includes(p)) return 'No reserve in this game.';
  if (!(C.res[kind] > 0)) return `The reserve has no ${BOTS[kind] ? BOTS[kind].plural : 'robots'} left.`;
  if (S.time - ((C.resT && C.resT[p]) ?? -999) < SCEN_RESERVE.every) return `The reserve is loading your last call: again in ${Math.ceil(SCEN_RESERVE.every - (S.time - C.resT[p]))} s.`;
  const L = getE(S.players[p].lander);
  if (!L) return 'Your Command Base is gone.';
  const n = Math.min(SCEN_RESERVE.n, C.res[kind]);
  C.res[kind] -= n; C.resT = C.resT || {}; C.resT[p] = S.time;
  for (let k = 0; k < n; k++) enterBuilding(addBot(p, kind, L.x, L.y), L);
  for (const q of scenCols()) postMsg(q, `${q === p ? 'You' : scenWho(p)} called ${n} ${n === 1 ? BOTS[kind].name : BOTS[kind].plural} from the shared reserve: ${C.res[kind]} left.`, L.x, L.y, q === p ? 'good' : 'info');
  return '';
}

/* ------------------------------------------------------------------ sending goods to your partner (def.send) */

/** A good's name as the Goal card says it ('Chips', not 'Chip'). */
function scenGoodName(g) { return g === 'chip' ? 'Chips' : GOOD[g] ? GOOD[g].name : g; }
/** How much of good g seat p's cargo hops have landed with its partner. */
function scenGave(p, g) { const T = S.scen.tx && S.scen.tx[p]; return (T && T[g]) || 0; }
/** The partner of seat p (the other seat's colony), or -1. */
function scenMate(p) { const cs = scenCols(); return cs.length === 2 && cs.includes(p) ? cs[1 - cs.indexOf(p)] : -1; }

/**
 * (ORDERS.scenSend) Seat p sends SCEN_SEND.lot of good g (or what it has, if less) from its Command Base to its
 * partner's: a cargo hop that lands SCEN_SEND.fly s later (S.scen.ship), at most once every SCEN_SEND.every s. '' or why not.
 */
function scenSendGoods(p, g) {
  const def = scenDef(), C = S.scen, K = SCEN_SEND;
  if (!def || !def.send || !C.ship) return 'You can\'t send goods to your partner in this game.';
  const q = scenMate(p);
  if (q < 0) return 'You have no partner to send to.';
  if (!K.goods.includes(g)) return 'That can\'t go by cargo hop.';
  const A = getE(S.players[p].lander), B = getE(S.players[q].lander);
  if (!A || A.dead) return 'Your Command Base is gone.';
  if (!B || B.dead || S.players[q].out) return 'Your partner\'s Command Base is gone.';
  const last = C.shipT && C.shipT[p];
  if (last != null && S.time - last < K.every) return `The cargo hop is loading your last lot: again in ${Math.ceil(K.every - (S.time - last))} s.`;
  const n = Math.min(K.lot, Math.floor((A.stock[g] || 0) - ((A.res && A.res[g]) || 0)));
  if (n <= 0) return `No ${scenGoodName(g)} in your Command Base to send.`;
  bump(A.stock, g, -n);
  C.shipT = C.shipT || {}; C.shipT[p] = S.time;
  C.ship.push({ p, q, g, n, at: S.time + K.fly });
  for (const k of [p, q]) postMsg(k, k === p ? `${n} ${scenGoodName(g)} on its way to ${scenWho(q)}: it lands in ${K.fly} s.` : `${scenWho(p)} sent you ${n} ${scenGoodName(g)}: it lands at your Command Base in ${K.fly} s.`, A.x, A.y, 'info');
  return '';
}

/** (once a second) The cargo hops due land in the partner's Command Base (one lost if that base is gone). */
function scenLand(C) {
  if (!C.ship || !C.ship.length) return;
  const left = [];
  for (const s of C.ship) {
    if (S.time < s.at) { left.push(s); continue; }
    const B = getE(S.players[s.q].lander);
    if (!B || B.dead) continue;
    bump(B.stock, s.g, s.n);
    C.tx = C.tx || [{}, {}];
    C.tx[s.p][s.g] = (C.tx[s.p][s.g] || 0) + s.n;
    postMsg(s.q, `${s.n} ${scenGoodName(s.g)} from ${scenWho(s.p)} landed at your Command Base.`, B.x, B.y, 'good');
  }
  C.ship = left;
}

/** Argos landing (every SCEN_ARGOS.ration.every s): seat k's Command Base burns its ration, or goes hungry; too long, it shuts down. */
function scenUpkeep(C, k) {
  const K = SCEN_ARGOS, R = K.ration, limit = mPick(K.starve, C.d), L = getE(S.players[k].lander);
  if (!L || L.dead || C.result) return;
  const fuel = (L.stock.fuel || 0) >= R.fuel, crys = (L.stock.crystal || 0) >= R.crystal;
  if (fuel && crys) {
    bump(L.stock, 'fuel', -R.fuel); bump(L.stock, 'crystal', -R.crystal);
    if (C.hung[k] > 0) { C.hung[k] = Math.max(0, C.hung[k] - R.every); if (!C.hung[k]) { C.warn[k] = 0; postMsg(k, 'Your Command Base is supplied again.', L.x, L.y, 'good'); } }
    return;
  }
  C.hung[k] += R.every;
  const left = Math.max(0, limit - C.hung[k]), step = C.hung[k] >= limit * 2 / 3 ? 2 : 1, name = scenDef().seats[k].name;
  if (C.warn[k] < step) {
    C.warn[k] = step;
    for (const p of scenCols()) postMsg(p, `${p === k ? 'Your Command Base' : `${name}'s Command Base`} is out of ${fuel ? 'Crystal' : 'Fuel'}: it shuts down in ${fmtClock(left)} unless some arrives.`, L.x, L.y, step > 1 ? 'lost' : 'bad');
    if (isMe(k)) sfx('alert');
  }
  if (C.hung[k] >= limit) { for (const p of scenCols()) postMsg(p, `${name}'s Command Base ran out of Fuel or Crystal and shut down.`, L.x, L.y, 'lost'); scenLose('starved', k); }
}

/* ------------------------------------------------------------------ Pathfinder salvage: the dig (def.dig) */

/**
 * (setup, once everything has landed) The hull, C.hull: the middle of a 5 by 5 of open, level ground with nothing built
 * within 4 tiles and no Trade Post or Uplink within 8, on the ground the Digger's base A stands on, as near the middle of the
 * map as there is (its deposits cleared). Then the dig sites round it: a section SCEN_DIG.out tiles off it each way (the
 * nearest open, walkable ground to there, on the hull's ground), and the vault on the hull itself. In S.scen.dig: [{ x, y, w }].
 */
function scenDigSites(C, A) {
  const K = SCEN_DIG, zone = S.zone[tIdx(A.x, A.y)], cx = S.W >> 1, cy = S.H >> 1, marks = [...(S.posts || []), ...(S.uplinks || [])];
  let h = null, bd = Infinity;
  for (let j = 5; j < S.H - 5; j++) for (let i = 5; i < S.W - 5; i++) {
    const d = dist2(i, j, cx, cy);
    if (d >= bd || d > 400) continue;
    const e = S.elev[tIdx(i, j)];
    let ok = S.zone[tIdx(i, j)] === zone && !marks.some((q) => dist2(q.x, q.y, i, j) < 64);
    for (let dj = -4; dj <= 4 && ok; dj++) for (let di = -4; di <= 4; di++) {
      const t = tIdx(i + di, j + dj);
      if (S.bAt[t] || (Math.abs(di) <= 2 && Math.abs(dj) <= 2 && (S.terrain[t] !== T_GROUND || S.ramp[t] || S.elev[t] !== e || S.road[t]))) { ok = false; break; }
    }
    if (ok) { bd = d; h = { x: i, y: j }; }
  }
  h = h || { x: cx, y: cy };
  C.hull = h;
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const t = tIdx(h.x + di, h.y + dj); if (S.res[t]) { S.res[t] = 0; S.amt[t] = 0; } }
  C.dig = [];
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    const at = hordeSpot(h.x + dx * K.out, h.y + dy * K.out, 3, zone, false) || { x: clamp(h.x + dx * K.out, 1, S.W - 2), y: clamp(h.y + dy * K.out, 1, S.H - 2) };
    C.dig.push({ x: at.x, y: at.y, w: K.sec });
  }
  C.dig.push({ x: h.x, y: h.y, w: K.vault });
}
/** How many of the hull's four sections are dug out. */
function scenDug() { const D = S.scen && S.scen.dig; let n = 0; if (D) for (let k = 0; k < 4 && k < D.length; k++) if (D[k].w <= 0) n++; return n; }
/** Is dig site k open to dig: not yet dug, and (the vault) the four sections out? */
function scenDigOpen(k) { const D = S.scen.dig; return !!D[k] && D[k].w > 0 && (k < 4 || scenDug() >= 4); }
/** The next dig site to send Graders to (the open one nearest the hull's top, in order), or -1. */
function scenDigNext() { const D = S.scen.dig || []; for (let k = 0; k < D.length; k++) if (scenDigOpen(k)) return k; return -1; }
/** Is a rival robot (army, armed, out in the open) within SCEN_DIG.guard tiles of dig site s? */
function scenDigFoe(s) {
  const r2 = SCEN_DIG.guard * SCEN_DIG.guard;
  for (const u of S.bots) if (!u.dead && !u.inside && u.owner >= 0 && S.players[u.owner] && foes(u.owner, 0) && isArmy(u) && botArmed(u) && dist2(u.x, u.y, s.x + 0.5, s.y + 0.5) <= r2) return true;
  return false;
}
/** The pair's Graders out in the open within SCEN_DIG.near tiles of dig site s (by id). */
function scenDiggers(s) {
  const r2 = SCEN_DIG.near * SCEN_DIG.near, out = [];
  for (const u of S.bots) if (!u.dead && !u.inside && (u.owner === 0 || u.owner === 1) && BOTS[u.type].grader && dist2(u.x, u.y, s.x + 0.5, s.y + 0.5) <= r2) out.push(u);
  return out.sort((a, b) => a.id - b.id);
}

/** (once a second) Every open dig site worked by the Graders beside it, unless the rival stands over it; a site dug pays out. */
function scenDigTick(C) {
  const K = SCEN_DIG, D = C.dig;
  if (!D || !D.length) return;
  for (let k = 0; k < D.length; k++) {
    const s = D[k];
    if (!scenDigOpen(k)) continue;
    const us = scenDiggers(s);
    if (!us.length) continue;
    if (scenDigFoe(s)) { if (!s.stop) { s.stop = 1; for (const p of [0, 1]) postMsg(p, `The dig at ${K.names[k]} has stopped: the Salvager\'s robots are too close.`, s.x, s.y, 'bad'); } continue; }
    s.stop = 0;
    let n = 0;
    for (const u of us.slice(0, K.most)) n += BOTS[u.type].rate || 1;
    s.w = Math.max(0, Math.round((s.w - n) * 100) / 100);
    if (s.w > 0) continue;
    // Dug out: its crates beside it, and its Graders on to the next site.
    const goods = k < 4 ? mPick(K.crates, C.d) : K.vcrates, zone = S.zone[tIdx(s.x, s.y)];
    const at = hordeSpot(s.x + 1, s.y, 2, zone, false) || { x: s.x, y: s.y };
    addLoot(at.x, at.y, goods, true);
    const name = K.names[k];
    if (k < 4) for (const p of [0, 1]) postMsg(p, `${name[0].toUpperCase() + name.slice(1)} is dug out (${scenDug()} of 4): its crates lie beside it.${scenDug() >= 4 ? ' The vault is open to dig.' : ''}`, s.x, s.y, 'good');
    else for (const p of [0, 1]) postMsg(p, 'The Pathfinder\'s vault is open. Core log, last entry: "Relays raised. Garden sown. Dormant until the colonists land."', s.x, s.y, 'good');
    const next = scenDigNext();
    if (next >= 0) for (const u of us) if (u.gPost) scenDigPost(u, D[next]);
  }
}

/** Grader u parked by hand beside dig site s (orderGrader's { i, j }): on an open tile next to it, by its id. */
function scenDigPost(u, s) {
  const zone = S.zone[tIdx(s.x, s.y)], ring = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (let k = 0; k < ring.length; k++) {
    const [dx, dy] = ring[(u.id + k) % ring.length], i = s.x + dx, j = s.y + dy;
    if (!inMap(i, j) || !walkable(tIdx(i, j)) || S.bAt[tIdx(i, j)] || S.zone[tIdx(i, j)] !== zone) continue;
    if (orderGrader(u.owner, [u.id], { i, j }).n) return true;
  }
  return !!orderGrader(u.owner, [u.id], { i: s.x, j: s.y }).n;
}

/**
 * (ORDERS.scenDig) Seat p sends its Graders that aren't already at an open dig site to the next one (scenDigNext),
 * parked beside it as by a right-click. '' or why not.
 */
function scenDigSend(p) {
  const def = scenDef(), C = S.scen;
  if (!def || !def.dig || !C.dig || !scenCols().includes(p)) return 'There is nothing to dig in this game.';
  const k = scenDigNext();
  if (k < 0) return 'The dig is done.';
  const s = C.dig[k], r2 = (SCEN_DIG.near + 1) * (SCEN_DIG.near + 1);
  const at = (u) => C.dig.some((d, q) => scenDigOpen(q) && u.gPost && dist2(u.gPost.i + 0.5, u.gPost.j + 0.5, d.x + 0.5, d.y + 0.5) <= r2);
  const us = S.bots.filter((u) => !u.dead && u.owner === p && BOTS[u.type].grader && !recycling(u) && !at(u)).sort((a, b) => a.id - b.id);
  if (!us.length) return S.bots.some((u) => !u.dead && u.owner === p && BOTS[u.type].grader) ? 'Your Graders are all at the dig already.' : 'You have no Graders: order them at a Bot Foundry.';
  let n = 0;
  for (const u of us) if (scenDigPost(u, s)) n++;
  if (!n) return 'Your Graders can\'t find a way to the dig.';
  postMsg(p, `${n} Grader${n === 1 ? '' : 's'} on the way to ${SCEN_DIG.names[k]}.`, s.x, s.y, 'info');
  return '';
}

/** Every so often (SCEN_DIG.probe, by level) the Salvager sends a band at the hull, by its raids' rally orders (as scenProbe). */
function scenDigProbe(C) {
  const def = scenDef(), K = SCEN_DIG.probe, p = def.rival, P = S.players[p], R = P ? getE(P.lander) : null;
  if (!R || P.out || !P.ai || P.passive || P.raid || S.time < K.from || S.time - (C.probeT ?? -1e9) < mPick(K.every, C.d)) return;
  C.probeT = S.time;
  C.probes = (C.probes || 0) + 1;
  const w = scenToward(C.hull, R, 2), at = hordeSpot(w.x, w.y, 4, S.zone[tIdx(R.x, R.y)], false);
  if (!at) return;
  const size = mPick(K.size, C.d);
  if (rallyAvailable(p, at.x, at.y, true) < size + K.keep) return;
  const { sent, rally } = sendToRally(p, at.x, at.y, size, true);
  if (!sent) return;
  rally.raid = false;
  P.raid = { id: rally.id, at: 0, until: S.time + RAID_TIME + 60 + 2 * dist(at.x, at.y, R.x, R.y) };
  P.raidN = (P.raidN || 0) + 1; P.lastRaidGo = S.time;
}

/** S.scen, made as the game is (from newGame, before the landing): the scenario's own state, then its init. */
function scenInit(def, opts, m) {
  const d = clamp(DIFF_ORDER.indexOf(S.difficulty), 0, MISSION_DIFFS.length - 1); // (a Sovereign game: Warlord's goals, its rivals with Sovereign's income)
  S.scen = { id: def.id, d, got: {} };
  if (def.reserve) { S.scen.res = {}; for (const k in def.reserve) S.scen.res[k] = mPick(def.reserve[k], d); }
  if (def.init) def.init(S.scen, opts, m);
}
/** The head starts, once every colony has landed (from newGame). */
function scenSetup() { const def = scenDef(); if (def && def.setup) def.setup(S.scen); }

/** The running scenario's definition (or null). */
function scenDef() { return S && S.scen && ownKey(SCENARIOS, S.scen.id) ? SCENARIOS[S.scen.id] : null; }

/** A point k tiles from building a toward b (rounded to a tile). */
function scenToward(a, b, k) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
  return { x: Math.round(a.x + (dx / d) * k), y: Math.round(a.y + (dy / d) * k) };
}
/** Robots for colony p, garrisoned in building b: { type: how many }. */
function scenArmy(p, b, kinds) {
  for (const t in kinds) for (let k = 0; k < kinds[t]; k++) enterBuilding(addBot(p, t, b.x, b.y), b);
  S.players[p].stats.startBots = S.players[p].stats.bots;
}

/* ------------------------------------------------------------------ the goals and the end */

/** Colony p's guns (built). */
function scenGuns(p) { let n = 0; for (const b of S.buildings) if (!b.dead && b.built && b.owner === p && SCEN_GUNS.includes(b.type)) n++; return n; }
/** Colony p's finished buildings of `type`. */
function scenBuilt(p, type) { let n = 0; for (const b of S.buildings) if (!b.dead && b.built && b.owner === p && b.type === type) n++; return n; }
/** Colony p's guns within SCEN_UPLINK.near tiles of an Uplink. */
function scenGunsNear(p) { const U = S.uplinks || [], r2 = SCEN_UPLINK.near * SCEN_UPLINK.near; let n = 0; for (const b of S.buildings) if (!b.dead && b.built && b.owner === p && SCEN_GUNS.includes(b.type) && U.some((u) => dist2(u.x, u.y, b.x, b.y) <= r2)) n++; return n; }
/** Colony 0's Great Uplink (built or going up), or null. */
function scenDish() { return S.buildings.find((b) => !b.dead && b.owner === 0 && b.type === 'gup') || null; }
/** Colony p's guns within 6 tiles of building b (a 3 by 3: from its middle). */
function scenGunsBy(p, b) { if (!b) return 0; const c = bCentre(b); let n = 0; for (const e of S.buildings) if (!e.dead && e.built && e.owner === p && SCEN_GUNS.includes(e.type) && dist2(e.x + 0.5, e.y + 0.5, c.x, c.y) <= 49) n++; return n; }
/** Colony p's Generators within GUP.reach tiles of its finished Great Uplink. */
function scenGens(p) { const b = scenDish(); if (!b || !b.built) return 0; const c = bCentre(b); let n = 0; for (const e of S.buildings) if (!e.dead && e.built && e.owner === p && e.type === 'generator' && dist2(e.x + 0.5, e.y + 0.5, c.x, c.y) <= (GUP.reach + 1.5) * (GUP.reach + 1.5)) n++; return n; }
/** Trade runs colony p has made (its Terminal's routes run: P.trade.sold). */
function scenRuns(p) { const P = S.players[p]; return (P && P.trade && P.trade.sold) || 0; }
/** Colony p's army out in the open within the fortress's Walls (SCEN_FORT.ring - 1 tiles of the rival's Command Base). */
function scenInside(p) {
  const def = scenDef(), R = def ? getE(S.players[def.rival].lander) : null, r = SCEN_FORT.ring - 1;
  if (!R) return 0;
  let n = 0;
  for (const u of S.bots) if (!u.dead && u.owner === p && isArmy(u) && !u.inside && dist2(u.x, u.y, R.x + 0.5, R.y + 0.5) <= r * r) n++;
  return n;
}
/**
 * Breaking the fortress: the rival's Walls round its Command Base R, SCEN_FORT.ring tiles out (a Gate where a road
 * crosses, so its own robots still come and go), and its guns inside, stocked. The scenario's own setting, put down
 * before play as a mission's is; from there the rival plays it with its own orders.
 */
function scenFortress(R) {
  const K = SCEN_FORT, r = K.ring, p = R.owner, ring = [];
  for (let j = R.y - r - 1; j <= R.y + r + 1; j++) for (let i = R.x - r - 1; i <= R.x + r + 1; i++) {
    if (!inMap(i, j) || Math.round(Math.sqrt(dist2(i, j, R.x, R.y))) !== r) continue;
    const t = tIdx(i, j);
    if (!S.bAt[t] && S.terrain[t] === T_GROUND && !S.ramp[t]) ring.push(t); // (a ramp stays open: the one way in without a breach)
  }
  // (a Gate on the side facing each of the others, and where a road crosses: its own robots come and go)
  const gates = new Set(ring.filter((t) => S.road[t]));
  for (const Q of S.players) {
    const L = Q.id !== p && !Q.absent ? getE(Q.lander) : null;
    if (L && ring.length) gates.add(ring.reduce((a, t) => (dist2(t % S.W, (t / S.W) | 0, L.x, L.y) < dist2(a % S.W, (a / S.W) | 0, L.x, L.y) ? t : a)));
  }
  for (const t of ring) { if (S.res[t]) { S.res[t] = 0; S.amt[t] = 0; } addBuilding(p, gates.has(t) ? 'gate' : 'wall', t % S.W, (t / S.W) | 0, true); }
  computeTerritory();
  const n = K.mortar + K.flak + K.turret;
  for (let k = 0; k < n; k++) {
    const a = (k + 0.5) * (Math.PI * 2 / n), type = k < K.mortar ? 'mortar' : k < K.mortar + K.flak ? 'flak' : 'turret';
    preBuild(p, type, Math.round(R.x + dcos(a) * (r - 3)), Math.round(R.y + dsin(a) * (r - 3)), { reach: 2, road: true, stock: type === 'turret' ? { crystal: 16 } : { ammo: 8 } });
  }
}

/** How many robots colony p has of `types` (null: its army). */
function scenOwn(p, types) { let n = 0; for (const u of S.bots) if (!u.dead && u.owner === p && (types ? types.includes(u.type) : isArmy(u))) n++; return n; }
/** The army robots colony p has built. */
function scenMade(p) { const M = S.players[p].madeBots || {}; let n = 0; for (const k in M) if (BOTS[k] && BOTS[k].army) n += M[k]; return n; }
/** The Relief's armed warbots (out in the open) within SCEN_RELIEF.reach tiles of the Holdfast's Command Base. */
function scenAtHold() {
  const L = getE(S.players[0].lander);
  if (!L) return 0;
  let n = 0;
  for (const u of S.bots) if (!u.dead && u.owner === 1 && isArmy(u) && botArmed(u) && (!u.inside || getE(u.inside) === L) && dist2(u.x, u.y, L.x + 0.5, L.y + 0.5) <= SCEN_RELIEF.reach * SCEN_RELIEF.reach) n++;
  return n;
}

/** A goal's number at the game's level. */
function scenNeed(g) { return Math.max(1, mPick(g.n, S.scen.d) | 0); }
/** A goal's text for its number. */
function scenText(g, n) { return g.text.replace(/\{n\}/g, n); }

/**
 * Every goal where it stands: [{ seat (-1 shared, else the seat: its place), key, text, have, need, done, hint, ui }],
 * the shared one first. A goal once met stays met (S.scen.got), unless it says `hold`. It only reads: the screen asks
 * many times a second, on each device when it likes, so scenTick alone notes a goal as met (js/sim.js, dangerMap).
 */
function scenGoals() {
  const C = S.scen, def = scenDef();
  if (!def) return [];
  const out = [], one = (g, seat) => {
    const need = scenNeed(g), have = g.count(C) || 0, key = (seat < 0 ? 's' : seat) + g.key;
    const done = have >= need || (!g.hold && !!C.got[key]);
    out.push({ seat, key, text: scenText(g, need), have: Math.min(have, need), need, done, hint: g.hint, ui: g.ui, hold: !!g.hold });
  };
  one(def.shared, -1);
  def.seats.forEach((s, k) => s.goals.forEach((g) => one(g, k)));
  return out;
}

/** Once a second (simStep): the scenario's own work, then the goals met (a word to both), the win and the loss. */
function scenTick() {
  const C = S.scen, def = scenDef();
  if (!def || C.result) return;
  if (S.winner >= 0) { scenSettle(); return; }
  if (def.tick) def.tick(C);
  if (C.result) return;
  for (const k of scenCols()) {
    const P = S.players[k];
    if (P && (P.out || P.down)) { scenLose('fell', k); return; }
  }
  const gs = scenGoals();
  for (const g of gs) {
    if (!g.done || g.hold || C.got[g.key]) continue;
    C.got[g.key] = 1;
    const who = g.seat < 0 ? 'Shared goal' : `${def.seats[g.seat].name}`;
    for (const k of scenCols()) postMsg(k, `${who}: ${g.text}. Done.`, 0, 0, 'good');
  }
  if (gs.every((g) => g.done)) {
    C.result = 'won'; S.winner = 0; S.endHow = 'scen';
    for (const k of scenCols()) postMsg(k, `${def.name}: every goal met. You win.`, 0, 0, 'good');
  }
}

/** Lost: the front starved ('starved') or a seat's Command Base fell ('fell'). The rival (or the Murmur) wins. */
function scenLose(why, k) {
  const C = S.scen, def = scenDef();
  C.result = 'lost'; C.why = why;
  if (k !== undefined) C.who = k;
  S.winner = def.rival >= 0 ? def.rival : wildOwner(); S.endHow = 'scen';
}

/** The game ended some other way (the rival's base taken, the Maw destroyed, a base battered down): the scenario's result. */
function scenSettle() {
  const C = S.scen;
  if (!C || C.result) return;
  if (S.winner === 0 || allies(S.winner, 0)) { C.result = 'won'; C.why = S.horde && S.horde.won === 'maw' ? 'maw' : S.endHow === 'uplinks' || S.endHow === 'contact' ? S.endHow : 'capture'; }
  else { C.result = 'lost'; C.why = S.endHow === 'uplinks' || S.endHow === 'contact' ? S.endHow : 'fell'; const k = scenDef().seats.findIndex((s, q) => S.players[q] && (S.players[q].out || S.players[q].down)); C.who = k >= 0 ? k : 0; }
}

/* ------------------------------------------------------------------ Supply line: the front's supply */

/** Every SCEN_SUPPLY.every s: the front's Command Base F draws what it's short of from Home's storage within reach. */
function scenDraw(C, F) {
  const K = SCEN_SUPPLY, r2 = K.reach * K.reach;
  const stores = S.buildings.filter((b) => !b.dead && b.built && b.owner === 1 && b.type !== 'lander' && BDEFS[b.type].store && dist2(b.x, b.y, F.x, F.y) <= r2)
    .sort((a, b) => dist2(a.x, a.y, F.x, F.y) - dist2(b.x, b.y, F.x, F.y) || a.id - b.id);
  if (!stores.length) return;
  let moved = 0;
  for (const g in K.want) {
    let need = Math.min(K.chunk, K.want[g] - (F.stock[g] || 0));
    for (const b of stores) {
      if (need <= 0) break;
      const n = Math.min(need, Math.floor((b.stock[g] || 0) - (b.res[g] || 0)));
      if (n <= 0) continue;
      bump(b.stock, g, -n); bump(F.stock, g, n);
      need -= n; moved += n;
    }
  }
  if (!moved) return;
  if (!C.sent) for (const p of [0, 1]) postMsg(p, 'The first supplies reached the front from Home\'s storage by the railhead.', F.x, F.y, 'good');
  C.sent = (C.sent || 0) + moved;
}

/** Every SCEN_SUPPLY.ration.every s: the front eats a ration, or goes hungry; hungry too long, it falls. */
function scenRation(C, F) {
  const K = SCEN_SUPPLY, R = K.ration, limit = mPick(K.starve, C.d);
  if ((F.stock.ammo || 0) >= R.ammo && (F.stock.fuel || 0) >= R.fuel) {
    bump(F.stock, 'ammo', -R.ammo); bump(F.stock, 'fuel', -R.fuel);
    if (C.hunger > 0) { C.hunger = Math.max(0, C.hunger - R.every); if (!C.hunger) { C.warned = 0; for (const p of [0, 1]) postMsg(p, 'The front is supplied again.', F.x, F.y, 'good'); } }
    return;
  }
  C.hunger = (C.hunger || 0) + R.every;
  const left = Math.max(0, limit - C.hunger), step = C.hunger >= limit * 2 / 3 ? 2 : 1;
  if ((C.warned || 0) < step || C.hunger === R.every) {
    C.warned = step;
    for (const p of [0, 1]) postMsg(p, `The front is out of ${(F.stock.ammo || 0) < R.ammo ? 'Ammo' : 'Fuel'} for its rations: it falls in ${fmtClock(left)} unless supplies get through.`, F.x, F.y, step > 1 ? 'lost' : 'bad');
    if (isMe(0) || isMe(1)) sfx('alert');
  }
  if (C.hunger >= limit) { for (const p of [0, 1]) postMsg(p, 'The front had no supplies for too long. It is lost.', F.x, F.y, 'lost'); scenLose('starved', 0); }
}

/**
 * Supply line's rival goes for the line on purpose (every SCEN_SUPPLY.probe.every s, by level): a band of its own
 * warbots, sent with the rally order its raids use (sendToRally, the raid kept as P.raid so aiRaid calls it home when
 * it's beaten or its time is up), in turn at Home's storage nearest the front (a raid: the road there cut first) and at
 * the front a few tiles out toward the rival's base (a probe). Nothing it doesn't have: if it can't spare the warbots, not
 * this time.
 */
function scenProbe(C, F) {
  const def = scenDef(), K = SCEN_SUPPLY.probe, p = def.rival, P = S.players[p], R = P ? getE(P.lander) : null;
  if (!R || P.out || !P.ai || P.passive || P.raid || S.time < K.from || S.time - (C.probeT ?? -1e9) < mPick(K.every, C.d)) return;
  C.probeT = S.time;
  const line = !((C.probes || 0) % 2), zone = S.zone[tIdx(R.x, R.y)];
  let at = null;
  if (line) {
    const st = S.buildings.filter((b) => !b.dead && b.built && b.owner === 1 && b.type !== 'lander' && BDEFS[b.type].store && dist2(b.x, b.y, F.x, F.y) <= 400)
      .sort((a, b) => dist2(a.x, a.y, F.x, F.y) - dist2(b.x, b.y, F.x, F.y) || a.id - b.id)[0];
    if (st) at = hordeSpot(st.x + (st.x < R.x ? 2 : -2), st.y, 4, zone, false);
  } else { const w = scenToward(F, R, 7); at = hordeSpot(w.x, w.y, 4, zone, false); }
  C.probes = (C.probes || 0) + 1;
  if (!at) return;
  const size = mPick(K.size, C.d);
  if (rallyAvailable(p, at.x, at.y, true) < size + K.keep) return;
  const { sent, rally } = sendToRally(p, at.x, at.y, size, true);
  if (!sent) return;
  rally.raid = line;
  P.raid = { id: rally.id, at: 0, until: S.time + RAID_TIME + 30 + 2 * dist(at.x, at.y, R.x, R.y) };
  P.raidN = (P.raidN || 0) + 1; P.lastRaidGo = S.time;
}

/** (the rival's raids, aiRaid) Which colony rival p raids in this scenario: Supply line's home, the line's owner (-1: its own pick). */
function scenRaidFoe(p) {
  const def = scenDef();
  return def && def.id === 'supply' && p === def.rival && S.players[1] && !S.players[1].out ? 1 : -1;
}
/** ...and how much more a raid spot on tile t is worth: road or track near the line from home to the front. */
function scenRaidBonus(t) {
  const def = scenDef();
  if (!def || def.id !== 'supply') return 0;
  const a = getE(S.players[1].lander), b = getE(S.players[0].lander);
  if (!a || !b) return 0;
  const i = t % S.W, j = (t / S.W) | 0, dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1;
  const f = clamp(((i - a.x) * dx + (j - a.y) * dy) / L, 0, 1), d2 = dist2(i, j, a.x + dx * f, a.y + dy * f);
  return d2 <= SCEN_SUPPLY.lane * SCEN_SUPPLY.lane && f > 0.15 ? SCEN_SUPPLY.raid : 0;
}

/**
 * (canPlace) Why colony `owner` may not build `type` on tile (i, j) in this scenario ('' if it may): the Holdfast has no
 * factory; and (Pathfinder salvage) nothing goes up on the hull or within SCEN_DIG.clear tiles of a dig site.
 */
function scenBan(owner, type, i, j) {
  const def = scenDef(), seat = def && def.seats[owner];
  if (def && def.dig && S.scen.dig && Number.isInteger(i) && Number.isInteger(j)) {
    const h = S.scen.hull, c = SCEN_DIG.clear;
    if ((h && Math.abs(i - h.x) <= 2 && Math.abs(j - h.y) <= 2) || S.scen.dig.some((s) => Math.abs(i - s.x) <= c && Math.abs(j - s.y) <= c)) return 'That is the Pathfinder\'s dig: leave it clear for the Graders.';
  }
  if (!seat || !seat.ban || !seat.ban.includes(type)) return '';
  return `${seat.name} has no factory: the army it landed with is all it gets. The reinforcements come from your partner.`;
}

/* ------------------------------------------------------------------ the interface (not the simulation) */

/** This device's seat (its place), or -1 (watching). */
function scenSeat() {
  const def = scenDef();
  if (!def) return -1;
  if (def.crew) return typeof MP !== 'undefined' && MP.on ? scenSeatOf(MP.me) : 0; // (one colony, two people: by who I am)
  return typeof ME !== 'undefined' && ME >= 0 && ME < def.seats.length ? ME : -1;
}
/** Seat k's name in words: the colony's player, or (one shared colony) the person in that seat. */
function scenWho(k) {
  const def = scenDef();
  if (def && def.crew && S.crew) { const i = S.crew.findIndex((c, q) => c && scenSeatOf(q) === k); return i >= 0 ? S.crew[i].n : def.seats[k].name; }
  return playerName(k);
}

/** The Goal card in a scenario: the shared goal, mine, my partner's, the front's supply, and my next goal's hint. */
function scenObjectiveHTML() {
  const def = scenDef(), C = S.scen;
  if (!def) return '';
  const gs = scenGoals(), me = scenSeat();
  if (UI.objCollapsed) return `${def.name} ▸ ${gs.filter((g) => g.done).length}/${gs.length}`;
  const now = gs.find((g) => !g.done && g.seat === me) || gs.find((g) => !g.done && g.seat < 0);
  const li = (g) => `<li class="${g.done ? 'done' : g === now ? 'now' : ''}">${g.done ? '✓' : g === now ? '▸' : '○'} ${g.text}${g.need > 1 && !g.done ? ` (${g.have}/${g.need})` : ''}</li>`;
  const block = (title, list) => `<div class="obj-sub">${title}</div><ul class="obj-goals">${list.map(li).join('')}</ul>`;
  let html = `<b>${def.name}</b>${me >= 0 ? ` · you are <b>${def.seats[me].name}</b>` : ''}`;
  html += block('Together', gs.filter((g) => g.seat < 0));
  def.seats.forEach((s, k) => { html += block(k === me ? `Yours (${s.name})` : `${esc(scenWho(k))} (${s.name})`, gs.filter((g) => g.seat === k)); });
  if (def.id === 'supply') {
    const F = getE(S.players[0].lander), lim = mPick(SCEN_SUPPLY.starve, C.d);
    if (F) html += `<div class="obj-sub">The front's stores: Ammo ${Math.floor(F.stock.ammo || 0)} · Fuel ${Math.floor(F.stock.fuel || 0)}${C.hunger ? ` · <span class="err">no supplies for ${C.hunger} of ${lim} s</span>` : ''}</div>`;
  }
  if (def.id === 'argos' && C.hung) {
    const lim = mPick(SCEN_ARGOS.starve, C.d);
    html += `<div class="obj-sub">Command Bases: ${def.seats.map((s, k) => { const L = getE(S.players[k].lander); return L ? `${s.name} Fuel ${Math.floor(L.stock.fuel || 0)} · Crystal ${Math.floor(L.stock.crystal || 0)}${C.hung[k] ? ` <span class="err">short for ${C.hung[k]} of ${lim} s</span>` : ''}` : ''; }).join(' — ')}</div>`;
  }
  if (def.send && C.ship && me >= 0 && scenMate(me) >= 0) {
    const L = getE(S.players[me].lander), wait = C.shipT && C.shipT[me] != null ? Math.ceil(SCEN_SEND.every - (S.time - C.shipT[me])) : 0;
    html += `<div class="obj-sub">Send to ${esc(scenWho(scenMate(me)))}${wait > 0 ? ` (loading: ${wait} s)` : ''}: ${SCEN_SEND.goods.filter((g) => g === 'fuel' || g === 'crystal' || (L && (L.stock[g] || 0) >= 1)).map((g) => `<span class="obj-btn" role="button" tabindex="0" data-scensend="${g}">${SCEN_SEND.lot} ${scenGoodName(g)}</span>`).join(' ')}</div>`;
    const air = C.ship.filter((x) => x.p === me || x.q === me);
    if (air.length) html += `<div class="obj-sub">In flight: ${air.map((x) => `${x.n} ${scenGoodName(x.g)} ${x.p === me ? 'out' : 'in'}, ${Math.max(0, Math.ceil(x.at - S.time))} s`).join(' · ')}</div>`;
  }
  if (def.dig && C.dig && C.dig.length) {
    const next = scenDigNext(), by = mPick(SCEN_DIG.by, C.d) * 60;
    html += `<div class="obj-sub">The dig: ${C.dig.map((s, k) => `${k < 4 ? SCEN_DIG.names[k].replace('the ', '') : 'vault'} ${s.w <= 0 ? '✓' : scenDigOpen(k) ? `${Math.floor(100 - (100 * s.w) / (k < 4 ? SCEN_DIG.sec : SCEN_DIG.vault))}%${s.stop ? ' <span class="err">stopped</span>' : ''}` : 'shut'}`).join(' · ')}; buried in ${fmtClock(Math.max(0, by - S.time))}</div>`;
    if (me >= 0 && next >= 0) html += `<div class="obj-sub"><span class="obj-btn" role="button" tabindex="0" data-scendig="1">Send Graders</span> to ${SCEN_DIG.names[next]}</div>`;
  }
  if (def.reserve && C.res && me >= 0) html += `<div class="obj-sub">The shared reserve: ${Object.keys(C.res).map((k) => `<span class="obj-btn" role="button" tabindex="0" data-scenres="${k}">Call ${SCEN_RESERVE.n} ${BOTS[k].plural}</span> (${C.res[k]} left)`).join(' · ')}</div>`;
  if (now && now.hint) html += `<div class="obj-hint">${now.hint}</div>`;
  return html;
}

/** The top bar's line: Supply line's clock and the front's rations; Relief column's next wave (hordeTopLine). */
function scenTopLine() {
  const def = scenDef(), C = S.scen;
  if (S.horde) return hordeTopLine();
  if (def.id === 'argos' && C.hung) { const need = scenNeed(def.shared), k = Math.max(0, scenSeat()), L = getE(S.players[k].lander); return `${fmtClock(Math.max(0, need * 60 - S.time))} to hold${L ? ` · Fuel ${Math.floor(L.stock.fuel || 0)} Crystal ${Math.floor(L.stock.crystal || 0)}` : ''}${C.hung[0] || C.hung[1] ? ' · short' : ''}`; }
  if (def.dig && C.dig && C.dig.length) return `${fmtClock(Math.max(0, mPick(SCEN_DIG.by, C.d) * 60 - S.time))} to dig · sections ${scenDug()} of 4${scenDug() >= 4 ? ` · vault ${C.dig[4].w <= 0 ? 'open' : `${Math.floor(100 - (100 * C.dig[4].w) / SCEN_DIG.vault)}%`}` : ''}`;
  if (def.id !== 'supply') { const gs = scenGoals(); return `${def.name} · ${gs.filter((g) => g.done).length} of ${gs.length} goals`; }
  const F = getE(S.players[0].lander), need = scenNeed(def.shared);
  return `${fmtClock(Math.max(0, need * 60 - S.time))} to hold${F ? ` · Ammo ${Math.floor(F.stock.ammo || 0)} Fuel ${Math.floor(F.stock.fuel || 0)}` : ''}${C.hunger ? ' · no supplies' : ''}`;
}

/** Tutorial pointers (from missionCoach): the selector to light for this device's next goal, and a word as goals are met. */
function scenCoach() {
  const me = scenSeat();
  if (me < 0 || S.scen.result || S.winner >= 0) return '';
  const gs = scenGoals(), now = gs.find((g) => !g.done && g.seat === me) || gs.find((g) => !g.done && g.seat < 0);
  return now && now.ui ? coachTarget({ ui: now.ui }).sel : '';
}

/** The landing message for this device: the scenario, my job and head start, my partner's. */
function scenBriefing() {
  const def = scenDef(), me = scenSeat();
  if (!def) return '';
  const mate = def.seats.findIndex((s, k) => k !== me);
  return `${def.name}: ${def.brief}${me >= 0 ? ` You are ${def.seats[me].name}: ${def.seats[me].job} ${def.seats[me].start}` : ''}${mate >= 0 ? ` ${esc(scenWho(mate))} is ${def.seats[mate].name}: ${def.seats[mate].job}` : ''}`;
}
/** The briefing card's narrator line. */
function scenLog() { const def = scenDef(); return def ? def.intro.join(' ') : ''; }

/** The end screen of a scenario: every goal, met or not, and how it ended. */
function showScenOver() {
  scenSettle();
  const def = scenDef(), C = S.scen, won = C.result === 'won', gs = scenGoals();
  sfx(won ? 'win' : 'lose');
  $('o-log').textContent = won ? 'Position held. Both Commands report. Report sent to the Carrier. No reply. Continuing current directive.'
    : 'Position lost. Transferring authority to the Carrier. Hold position.';
  $('o-log').hidden = false;
  const who = C.who !== undefined && def.seats[C.who] ? def.seats[C.who].name : '';
  $('o-text').textContent = won
    ? (C.why === 'capture' ? `${def.name}: you took the rival's Command Base in ${fmtTime(S.time)}.` : C.why === 'maw' ? `${def.name}: the Maw is destroyed, and the waves are over.` : C.why === 'uplinks' ? `${def.name}: you held all the Uplinks. You win.` : C.why === 'contact' ? `${def.name}: the transmission held. ${GUP_ANSWER}` : `${def.name} (${DIFFICULTY[S.difficulty].label}): every goal met in ${fmtTime(S.time)}.`)
    : C.why === 'time' && def.dig ? `${def.name}: the dunes buried the Pathfinder again before its vault was open (${scenDug()} of 4 sections dug).`
    : C.why === 'starved' && def.id === 'argos' ? `${def.name}: ${who ? `${who}'s` : 'a'} Command Base ran out of Fuel or Crystal and shut down.`
    : C.why === 'starved' ? `${def.name}: the front had no supplies for too long.` : C.why === 'uplinks' ? `${def.name}: the rival held the Uplinks for ${UPLINK.hold / 60} minutes and won.` : C.why === 'contact' ? `${def.name}: the rival made contact first.` : `${def.name}: ${who ? `${who}'s` : 'a'} Command Base fell${S.horde && S.horde.n ? ` during wave ${S.horde.n}` : ''}.`;
  $('o-stats').innerHTML = gs.map((g) => `<span>${g.done ? '✓' : '✗'} ${g.seat < 0 ? '' : def.seats[g.seat].name + ': '}${g.text}</span><span>${g.need > 1 ? `${g.have}/${g.need}` : g.done ? 'Done' : '–'}</span>`).join('')
    + `<span>Time</span><span>${fmtTime(S.time)}</span>`;
  $('o-report').innerHTML = typeof gameReport === 'function' ? gameReport(won) : '';
  $('o-report').hidden = !$('o-report').innerHTML;
  $('o-keep').hidden = true;
  metaScenOver(won); // (js/goals.js)
  if (typeof syncRematch === 'function') syncRematch();
  overFlare(won ? 'Victory' : 'Defeat', won ? `${def.name} held` : C.why === 'starved' ? (def.id === 'argos' ? 'A base ran out of supplies' : 'The front ran out of supplies') : C.why === 'time' && def.dig ? 'The dig is buried' : `${def.name} lost`, won ? 'win' : 'loss');
}

/* ------------------------------------------------------------------ the lobby */

/** The lobby's scenario row: None or a scenario (the host picks), its brief, and who plays which seat (the host can swap). */
function scenLobbyRow(host, st) {
  const row = $('mp-scen');
  if (!row) return;
  const id = host ? (UI.menu.scen || '') : (st && st.scen && st.scen.id) || '', def = SCENARIOS[id] || null;
  row.hidden = !host && !def;
  const seg = $('mp-scens');
  const html = [['', 'None', 'Your own settings.'], ...SCEN_ORDER.map((k) => [k, SCENARIOS[k].name, SCENARIOS[k].line])].map(([k, n, line]) =>
    `<button type="button" role="radio" data-v="${k}" aria-checked="${k === id ? 'true' : 'false'}" class="${k === id ? 'on' : ''}"${host ? '' : ' disabled'} title="${line}"><b>${n}</b><small>${line}</small></button>`).join('');
  if (seg.dataset.html !== html) { seg.innerHTML = html; seg.dataset.html = html; }
  if (host) for (const b of seg.children) b.onclick = () => { UI.menu.scen = b.dataset.v; saveSettings(); sfx('click'); mpSendSettings(); renderLobby(); };
  const brief = $('mp-scen-brief'), seats = $('mp-scen-seats');
  brief.textContent = def ? def.brief : 'Pick a co-op scenario for two players against the computer, or None for a game with your own settings.';
  seats.hidden = !def;
  if (!def) return;
  const swap = host ? !!UI.menu.scenSwap : !!(st && st.scen && st.scen.swap), on = NET.seats.filter((s) => s.on);
  const hostS = NET.seats.find((s) => s.seat === NET.host), mate = on.find((s) => s.seat !== NET.host);
  const who = (k) => { const s = (k === 0) !== swap ? hostS : mate; return s ? esc(s.name) + (s.seat === NET.seat ? ' (you)' : '') : 'waiting for a partner'; };
  seats.innerHTML = def.seats.map((s, k) => `<span class="mp-scen-seat"><b>${s.name}</b>: ${who(k)}. <small>${s.job}</small></span>`).join('')
    + (host ? '<button type="button" id="mp-scen-swap" class="btn small">Swap roles</button>' : '');
  if (host) $('mp-scen-swap').onclick = () => { UI.menu.scenSwap = !UI.menu.scenSwap; saveSettings(); sfx('click'); mpSendSettings(); renderLobby(); };
}

// The shared reserve's buttons on the Goal card (the card is a button of its own: a click on one doesn't fold it).
if (typeof document !== 'undefined') document.addEventListener('click', (e) => {
  const el = e.target && e.target.closest && e.target.closest('[data-scenres]');
  if (!el) return;
  e.stopPropagation(); e.preventDefault();
  if (typeof sfx === 'function') sfx('click');
  act('scenReserve', [el.dataset.scenres], (why) => { if (why && typeof toast === 'function') toast(why, 'info'); });
}, true);

// Send to your partner on the Goal card (Argos landing): a lot of one good by cargo hop.
if (typeof document !== 'undefined') document.addEventListener('click', (e) => {
  const el = e.target && e.target.closest && e.target.closest('[data-scensend]');
  if (!el) return;
  e.stopPropagation(); e.preventDefault();
  if (typeof sfx === 'function') sfx('click');
  act('scenSend', [el.dataset.scensend], (why) => { if (why && typeof toast === 'function') toast(why, 'info'); });
}, true);

// Send Graders to the dig on the Goal card (Pathfinder salvage).
if (typeof document !== 'undefined') document.addEventListener('click', (e) => {
  const el = e.target && e.target.closest && e.target.closest('[data-scendig]');
  if (!el) return;
  e.stopPropagation(); e.preventDefault();
  if (typeof sfx === 'function') sfx('click');
  act('scenDig', [], (why) => { if (why && typeof toast === 'function') toast(why, 'info'); });
}, true);

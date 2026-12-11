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
 * why ('starved', 'fell', 'capture', 'maw'), and Supply line's: up (seconds), sent (goods drawn by the front), hunger
 * (seconds the front has gone short), warned, foeLost0 }. In hashState and checkSave.
 * Deterministic: the sim part runs from the game's clock and state alone, the same on every device.
 */

const SCEN_ORDER = ['supply', 'relief', 'convoys', 'fortress', 'uplinks', 'builder', 'fronts', 'holdout', 'argos'];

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

const SCENARIOS = {
  supply: {
    id: 'supply', name: 'Supply line', line: 'One holds the front, one keeps it fed.',
    brief: 'A front far up Long haul with no mines near it, and a home colony to keep it stocked by rail, road or air. The rival raids the line on purpose; starve the front and it falls.',
    intro: [
      'Contingency directive: hold the forward position. Two Commands landed: one at the front, one at home.',
      'The front has no Ore, Crystal or oil in reach. It eats a ration of Ammo and Fuel every 20 seconds.',
      'It draws what it lacks from Home\'s storage near it: the forward Depot by the railhead, or a Rail Station or Mooring Mast there.',
      'The rival, a Salvager, raids the line between them on purpose. Hold the front until relieved.',
    ],
    mode: 'versus', shape: 1, size: 1, players: 3, seed: 11, biome: 'desert', rough: 1, rich: 1, murmur: 'off', style: 'raider', rival: 2,
    seats: [
      { key: 'front', name: 'The Front', job: 'Hold the far front against the rival: its guns, its garrison, its walls.', start: 'Ten warbots, two Bulwarks and two Minigun Nests; no mines in reach.',
        goals: [
          { key: 'guns', text: 'Have {n} guns up at the front', n: [4, 5, 6], count: (C) => scenGuns(0),
            hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Minigun Nest</b> (<kbd>G</kbd>) or <b>Pulse Turret</b> (<kbd>T</kbd>).', ui: ".bcard[data-t='minigun'], .bcard[data-t='turret']" },
          { key: 'kills', text: 'Destroy {n} of the rival\'s robots', n: [15, 25, 35], count: (C) => Math.max(0, (S.players[2] ? S.players[2].stats.lost : 0) - (C.foeLost0 || 0)),
            hint: 'Meet raiders with your warbots: <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) where they come.', ui: '#btn-attack, #ar-hold' },
        ] },
      { key: 'home', name: 'Home', job: 'Run the home economy and keep the front stocked: Ammo and Fuel above all.', start: 'A Rail Station by the base, and the railhead: an Outpost and the forward Depot by the front.',
        goals: [
          { key: 'sent', text: 'Send {n} goods up the line', n: [150, 250, 350], count: (C) => C.sent || 0,
            hint: 'Tap the forward Depot → <b>Supply orders</b>: Ammo and Fuel <b>+5</b>. The front draws from it.', ui: "#sh-keep .keep-cell[data-g='ammo'] [data-d='5'], #sh-keep .keep-cell[data-g='fuel'] [data-d='5']" },
          { key: 'carrier', text: 'Run a Freight Train, Road Train or Airship', n: 1, count: (C) => scenOwn(1, ['freight', 'roadtrain', 'airship']),
            hint: 'Lay rail to a <b>Rail Station</b> (<kbd>N</kbd>) by the Depot, then its yard: Freight Trains <b>+1</b>.', ui: ".bcard[data-t='station'], #sh-yard .order-row[data-k='freight'] [data-d='1']" },
        ] },
    ],
    shared: { key: 'hold', text: 'Hold the front for {n} minutes', n: [18, 22, 26], count: (C) => Math.floor(S.time / 60),
      hint: 'Keep the front fed (Ammo and Fuel) and both Command Bases standing. <b>1×</b> (<kbd>]</kbd>) speeds time.', ui: '#btn-speed' },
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
        : 'You run home. The front lives on what you send: stock the forward Depot by the railhead (its Supply orders), or run a train, Road Train or Airship there.', F.x, F.y, 'info');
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
    brief: 'One Command is besieged far up the map with a fixed army and no factory; waves of the Murmur come at it. The other lands far off with an economy and no army, and must build one and arrive in time.',
    intro: [
      'Contingency directive: relieve the Holdfast. Two Commands landed sixty tiles apart.',
      'The Holdfast has its army and nothing more: no Bot Foundry, no Barracks, no Airfield. The Maw lies north of it.',
      'Every few minutes a wave of the Murmur comes down at the Holdfast, bigger each time.',
      'The Relief has a Bot Foundry and an economy, but no army. Build one, march it north, and hold together.',
    ],
    mode: 'colony', shape: 1, size: 1, players: 2, seed: 5521, biome: 'desert', rough: 1, rich: 1, murmur: 'active', rival: -1,
    seats: [
      { key: 'hold', name: 'The Holdfast', job: 'Hold out under siege with the army you landed with: no factory, so spend it well.', start: 'Twelve warbots, two Bulwarks, two Skirmishers, two Pulse Turrets, two Minigun Nests and a Fuel Station.',
        ban: ['foundry', 'barracks', 'airfield'],
        goals: [
          { key: 'guns', text: 'Have {n} guns up', n: [5, 6, 7], count: (C) => scenGuns(0),
            hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Pulse Turret</b> (<kbd>T</kbd>), facing the Maw to the north.', ui: ".bcard[data-t='turret'], .bcard[data-t='minigun']" },
          { key: 'alive', text: 'Keep {n} of your army standing', n: [6, 5, 4], hold: true, count: (C) => scenOwn(0, null),
            hint: 'Pull hurt warbots back behind the guns: <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) by the base.', ui: '#btn-attack, #ar-hold' },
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
      hint: 'The waves come at the Holdfast only. Clear each before the next; <b>1×</b> (<kbd>]</kbd>) speeds time.', ui: '#btn-speed' },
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
      postMsg(1, `You are the Relief. The Holdfast is besieged ${Math.round(dist(F.x, F.y, Rl.x, Rl.y))} tiles north. Your Bot Foundry stands ready: build warbots and march them there.`, Rl.x, Rl.y, 'info');
    },
  },

  convoys: {
    id: 'convoys', name: 'Trade Post convoys', line: 'One trades, one rides shotgun.',
    brief: 'Both Commands run trade convoys to the neutral Trade Posts, the last part of the Accord anyone obeys. A Salvager rival ambushes the lanes. Scored on runs delivered, not land.',
    intro: [
      'Contingency directive: keep the Accord ledger open. The Trade Posts still trade at Accord rates.',
      'Both Commands have a Trade Terminal docked and a Road Train on the road. Every run that gets through counts.',
      'The rival, a Salvager, waits on the lanes for convoys. Escort them, or clear the road ahead.',
    ],
    mode: 'versus', shape: 0, size: 1, players: 3, seed: 21, biome: 'savanna', rough: 1, rich: 1, murmur: 'off', style: 'raider', rival: 2,
    seats: [
      { key: 'trade', name: 'The Trader', job: 'Run the long routes: keep the Terminal busy and the convoys rolling.', start: 'A Trade Terminal at the farther Trade Post, two Road Trains, and goods to sell.',
        goals: [
          { key: 'runs', text: 'Make {n} trade runs', n: [4, 6, 8], count: (C) => scenRuns(0),
            hint: 'Tap the Terminal → a <b>Send</b> good, a <b>Bring back</b> one → <b>Start route</b> (<kbd>G</kbd>).', ui: '#sh-tgive, #sh-tget, #sh-tgo' },
          { key: 'safe', text: 'Lose at most {n} convoys', n: [3, 2, 1], hold: true, count: (C) => ((S.players[0].stats.convoysLost || 0) <= mPick([3, 2, 1], C.d) ? mPick([3, 2, 1], C.d) : 0),
            hint: 'Tap the Terminal → <b>Escort</b> (<kbd>O</kbd>): two warbots ride with each convoy.', ui: '#sh-escort' },
        ] },
      { key: 'escort', name: 'The Escort', job: 'Keep the lanes open: warbots and guns where the Salvager waits, and a short route of your own.', start: 'A Trade Terminal at the nearer Trade Post, a Road Train, and six more warbots.',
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
      // Each colony's Terminal docked at a Trade Post (the Trader at the farther of the two nearest the pair, the Escort at
      // the nearer one), a road out to it and Road Trains to serve it, as the Convoy mission lays them.
      const A = getE(S.players[0].lander), B = getE(S.players[1].lander);
      if (!A || !B) return;
      const posts = (S.posts || []).slice().sort((a, c) => (dist2(a.x, a.y, A.x, A.y) + dist2(a.x, a.y, B.x, B.y)) - (dist2(c.x, c.y, A.x, A.y) + dist2(c.x, c.y, B.x, B.y)) || a.x - c.x);
      const pB = posts[0], pA = posts[1] || posts[0];
      for (const [p, L, post, trains] of [[0, A, pA, 2], [1, B, pB, 1]]) {
        if (post) preBuild(p, 'terminal', post.x, post.y, { reach: 2, road: true });
        for (let k = 0; k < trains; k++) enterBuilding(addBot(p, 'roadtrain', L.x, L.y), L);
      }
      computeTerritory();
      for (const g in { cement: 30, crystal: 16, fiber: 10 }) bump(A.stock, g, { cement: 30, crystal: 16, fiber: 10 }[g]);
      scenArmy(1, B, { warbot: 6 });
      postMsg(0, 'You are the Trader: your Terminal stands at a Trade Post, your Road Trains ready. Start a route and keep it running.', A.x, A.y, 'info');
      postMsg(1, 'You are the Escort: guard the convoy lanes against the Salvager, and run a route of your own from the nearer Trade Post.', B.x, B.y, 'info');
    },
  },
  fortress: {
    id: 'fortress', name: 'Breaking the fortress', line: 'One digs under, one shells from afar.',
    brief: 'A Warden has walled its Command Base in, with Mortar Pits and Flak behind the Walls. One Command saps under them; the other brings Missiles up on the guns. Take the base together.',
    intro: [
      'Contingency directive: reduce the fortified position. Its Walls hold; its Mortar Pits cover every approach.',
      'Sap Heads dig under Walls and break out inside. Missile Silos reach the guns from beyond their range.',
      'Open a way in, silence the guns, and take the Command Base.',
    ],
    mode: 'versus', shape: 0, size: 1, players: 3, seed: 33, biome: 'autumn', rough: 1, rich: 1, murmur: 'off', style: 'turtle', rival: 2,
    seats: [
      { key: 'sap', name: 'The Sappers', job: 'Dig under the Walls with Sap Heads and get warbots inside.', start: 'Goods for two Sap Heads, and four more warbots.',
        goals: [
          { key: 'dig', text: 'Dig a sap and break out', n: 1, count: (C) => S.players[0].stats.sapOpen || 0,
            hint: '<b>Terraform</b> (<kbd>6</kbd>) → <b>Sap Head</b> (<kbd>Q</kbd>); tap it → <b>Plan sap</b> (<kbd>T</kbd>), drag it under the Walls.', ui: "#build-tabs [data-g='terra'], .bcard[data-t='saphead'], #sh-sap" },
          { key: 'in', text: 'Get {n} warbots inside the Walls', n: [3, 5, 7], count: (C) => scenInside(0),
            hint: 'Select warbots, then <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) past the sap\'s exit.', ui: '#btn-attack, #ar-hold' },
        ] },
      { key: 'gun', name: 'The Battery', job: 'Bring Missiles up on the fortress\'s guns, and draw their fire.', start: 'A Missile Factory already standing, and Alloy, Chips and Fuel for the first Missiles.',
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
      bump(A.stock, 'cement', 16); bump(A.stock, 'alloy', 8); bump(A.stock, 'chip', 3);
      scenArmy(0, A, { warbot: 4 });
      preBuild(1, 'munitions', B.x + 3, B.y - 2, { reach: 6, road: true });
      for (const g in { alloy: 14, chip: 6, fuel: 10, cement: 10 }) bump(B.stock, g, { alloy: 14, chip: 6, fuel: 10, cement: 10 }[g]);
      postMsg(0, 'You are the Sappers. The fortress is walled all round: a Sap Head digs under the Walls and breaks out inside.', A.x, A.y, 'info');
      postMsg(1, 'You are the Battery. Your Missile Factory stands ready: a Missile Silo in reach of the fortress knocks out its guns.', B.x, B.y, 'info');
    },
  },
  uplinks: {
    id: 'uplinks', name: 'The Uplink race', line: 'Hold all three, together.',
    brief: 'Three Uplinks, and whoever holds them speaks for Ithaca I. Hold all three between you, unjammed, long enough; the rival wins if it holds two of them alone for five minutes.',
    intro: [
      'Contingency directive: secure the Uplinks. Under Accord rules, whoever holds them speaks for the planet.',
      'They come online at minute 8. An Uplink is held while it stands in your land and no rival warbot jams it.',
      'The rival wants them too: two of them in its land for five minutes, and it speaks for Ithaca I.',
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
    id: 'builder', name: 'Builder and guard', line: 'One raises the Great Uplink, one keeps it standing.',
    brief: 'One Command raises a Great Uplink and transmits from it; the other keeps it alive against a Steward rival that wants the dish down. Eight minutes of transmission and you make contact.',
    intro: [
      'Contingency directive: open a channel home. A Great Uplink can still reach past the Silence, if it is held long enough.',
      'Transmission opens 25 minutes in and needs three Generators with Fuel by the dish. Eight minutes on air makes contact.',
      'Every rival goes for a transmitting dish first. Its armed warbots within 3 tiles jam it.',
    ],
    mode: 'versus', shape: 0, size: 1, players: 3, seed: 45, biome: 'polar', rough: 1, rich: 1, murmur: 'off', style: 'balanced', rival: 2, upWin: true,
    seats: [
      { key: 'build', name: 'The Builder', job: 'Raise the Great Uplink, power it and transmit.', start: 'The Great Uplink\'s Cement, Alloy, Chips and Crystal already in store.',
        goals: [
          { key: 'dish', text: 'Raise the Great Uplink', n: 1, count: (C) => scenBuilt(0, 'gup'),
            hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Mega</b> (<kbd>5</kbd>) → <b>Great Uplink</b> (<kbd>U</kbd>): 3 by 3, near your base.', ui: "#build-tabs [data-g='mega'], .bcard[data-t='gup']" },
          { key: 'gens', text: 'Power it: {n} Generators beside it', n: 3, count: (C) => scenGens(0),
            hint: '<b>Make</b> (<kbd>2</kbd>) → <b>Generator</b> (<kbd>G</kbd>), within 4 tiles of the Great Uplink; keep them fed with Fuel.', ui: ".bcard[data-t='generator']" },
        ] },
      { key: 'guard', name: 'The Guard', job: 'Keep the dish standing and unjammed: guns round it, warbots in front of it.', start: 'Two Pulse Turrets and six more warbots.',
        goals: [
          { key: 'guns', text: 'Have {n} guns by the Great Uplink', n: [3, 4, 5], count: (C) => scenGunsBy(1, scenDish()),
            hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Defend</b> (<kbd>4</kbd>) → <b>Pulse Turret</b> (<kbd>T</kbd>) within 6 tiles of the dish.', ui: ".bcard[data-t='turret'], .bcard[data-t='minigun']" },
          { key: 'kills', text: 'Destroy {n} of the rival\'s robots', n: [10, 15, 20], count: (C) => Math.max(0, (S.players[2] ? S.players[2].stats.lost : 0) - (C.foeLost0 || 0)),
            hint: 'Meet them before the dish: <b>Army</b> (<kbd>Q</kbd>) → <b>Hold ground</b> (<kbd>G</kbd>) on their way in.', ui: '#btn-attack, #ar-hold' },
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
      postMsg(0, `You are the Builder: the Great Uplink's goods are in your store. Raise it near your base${tw ? '' : ''}, power it, and begin transmission at minute 25.`, A.x, A.y, 'info');
      postMsg(1, 'You are the Guard: the dish goes up in your partner\'s land. Every rival will come for it once it transmits: be there first.', B.x, B.y, 'info');
    },
  },
  fronts: {
    id: 'fronts', name: 'Two fronts', line: 'Back to back, one reserve.',
    brief: 'Two rivals close in from the north and the south ends of Long Haul; each of you holds one side. Between you stands one reserve of warbots: what one calls up, the other can\'t.',
    intro: [
      'Contingency directive: hold the corridor. Two rival Commands are advancing from either end.',
      'Each of you holds a front. The Carrier\'s reserve is shared: call warbots from it on the Goal card.',
      'Every warbot one front takes is one the other won\'t have. Spend it together.',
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
      for (const p of [0, 1]) postMsg(p, `You hold the ${p ? 'south' : 'north'} front. A rival comes at you from that end of the map. The shared reserve's warbots are on the Goal card: ${SCEN_RESERVE.n} at a time, at your Command Base.`, p ? B.x : A.x, p ? B.y : A.y, 'info');
    },
  },
  holdout: {
    id: 'holdout', name: 'Holdout together', line: 'One base, two build menus.',
    brief: 'One colony run by both of you against rising waves of the Murmur. The Engineer builds the economy, the Warden the defences: neither can build what the other does.',
    intro: [
      'Contingency directive: hold the landing site. One Command Base, two Commands sharing it.',
      'The Maw lies at the far end of Long haul. A wave comes out of it every few minutes, bigger each time.',
      'The Engineer builds everything but the defences; the Warden builds only the defences. Cover each other.',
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
      { key: 'ward', name: 'The Warden', job: 'Build the defences: guns, Bunkers, Outposts, and the Walls in Paths.', start: 'Two Pulse Turrets and four warbots.',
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
      postMsg(0, 'One colony, two Commands: the Engineer builds the economy, the Warden the defences. The Maw lies at the far end; the first wave comes in 2½ minutes.', L.x, L.y, 'info');
    },
  },
  argos: {
    id: 'argos', name: 'Argos landing', line: 'Two ends of the moon, one supply.',
    brief: 'Two Commands land at opposite ends of Argos, the silent moon. The Rim has Ore and oil but no Crystal; the Mare has Crystal but no Ore or oil. Each Command Base burns Fuel and Crystal: send each other what the other lacks, or starve.',
    intro: [
      'Contingency directive: hold the landing on Argos. Two Commands down, the length of the moon apart.',
      'Each Command Base burns 1 Fuel and 1 Crystal every 30 seconds. Short of either, it goes hungry, and in time it shuts down.',
      'The Rim has Ore and oil and no Crystal. The Mare has Crystal and no Ore or oil. Neither lasts alone.',
      'Send goods to your partner from the Goal card: a cargo hop over the craters, 40 seconds in flight. A rival Command holds the middle.',
    ],
    mode: 'versus', shape: 1, size: 2, players: 3, seed: 61, biome: 'lunar', rough: 1, rich: 1, murmur: 'off', style: 'turtle', rival: 2, send: true,
    seats: [
      { key: 'rim', name: 'The Rim', job: 'Mine the little Ore there is, pump oil into Fuel, and keep the Mare in Fuel and Alloy.', start: 'Fuel and Alloy in store, and only 10 Crystal.',
        goals: [
          { key: 'fuel', text: 'Send {n} Fuel to the Mare', n: [30, 40, 50], count: (C) => scenGave(0, 'fuel'),
            hint: 'Goal card → <b>10 Fuel</b>. More: <b>Build</b> (<kbd>B</kbd>) → <b>Gather</b> (<kbd>1</kbd>) → <b>Oil Pump</b> (<kbd>P</kbd>), then a <b>Refinery</b> (<kbd>2</kbd> <kbd>R</kbd>).', ui: "#objective [data-scensend='fuel']" },
          { key: 'bots', text: 'Build {n} warbots', n: [4, 6, 8], count: (C) => scenMade(0),
            hint: '<b>Build</b> (<kbd>B</kbd>) → <b>Make</b> (<kbd>2</kbd>) → <b>Bot Foundry</b> (<kbd>B</kbd>); its Chips come from the Mare.', ui: ".bcard[data-t='foundry'], #sh-orders .order-row[data-k='warbot'] [data-d='1']" },
        ] },
      { key: 'mare', name: 'The Mare', job: 'Tap the Crystal fields, etch Chips, and keep the Rim in Crystal and Chips.', start: 'Crystal in store, and only 10 Fuel.',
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
  if (C.hung[k] >= limit) { for (const p of scenCols()) postMsg(p, `${name}'s Command Base ran dry and shut down.`, L.x, L.y, 'lost'); scenLose('starved', k); }
}

/** S.scen, made as the game is (from newGame, before the landing): the scenario's own state, then its init. */
function scenInit(def, opts, m) {
  const d = Math.max(0, DIFF_ORDER.indexOf(S.difficulty));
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
 * the shared one first. A goal once met stays met (S.scen.got), unless it says `hold`.
 */
function scenGoals() {
  const C = S.scen, def = scenDef();
  if (!def) return [];
  const out = [], one = (g, seat) => {
    const need = scenNeed(g), have = g.count(C) || 0, key = (seat < 0 ? 's' : seat) + g.key;
    let done = have >= need;
    if (!g.hold) { if (done) C.got[key] = 1; else if (C.got[key]) done = true; }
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
  const was = { ...C.got }, gs = scenGoals();
  for (const g of gs) {
    if (!C.got[g.key] || was[g.key]) continue;
    const who = g.seat < 0 ? 'Shared goal' : `${def.seats[g.seat].name}`;
    for (const k of scenCols()) postMsg(k, `${who}: ${g.text}. Done.`, 0, 0, 'good');
  }
  if (gs.every((g) => g.done)) {
    C.result = 'won'; S.winner = 0; S.endHow = 'scen';
    for (const k of scenCols()) postMsg(k, `${def.name}: every goal met. The position holds.`, 0, 0, 'good');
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
    if (C.hunger > 0) { C.hunger = Math.max(0, C.hunger - R.every); if (!C.hunger) { C.warned = 0; for (const p of [0, 1]) postMsg(p, 'The front is fed again.', F.x, F.y, 'good'); } }
    return;
  }
  C.hunger = (C.hunger || 0) + R.every;
  const left = Math.max(0, limit - C.hunger), step = C.hunger >= limit * 2 / 3 ? 2 : 1;
  if ((C.warned || 0) < step || C.hunger === R.every) {
    C.warned = step;
    for (const p of [0, 1]) postMsg(p, `The front is out of ${(F.stock.ammo || 0) < R.ammo ? 'Ammo' : 'Fuel'} for its rations: it falls in ${fmtClock(left)} unless supplies get through.`, F.x, F.y, step > 1 ? 'lost' : 'bad');
    if (isMe(0) || isMe(1)) sfx('alert');
  }
  if (C.hunger >= limit) { for (const p of [0, 1]) postMsg(p, 'The front has starved. Its garrison stands down.', F.x, F.y, 'lost'); scenLose('starved', 0); }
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

/** (canPlace) Why colony `owner` may not build `type` in this scenario ('' if it may): the Holdfast has no factory. */
function scenBan(owner, type) {
  const def = scenDef(), seat = def && def.seats[owner];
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
    if (F) html += `<div class="obj-sub">The front's stores: Ammo ${Math.floor(F.stock.ammo || 0)} · Fuel ${Math.floor(F.stock.fuel || 0)}${C.hunger ? ` · <span class="err">hungry ${C.hunger} of ${lim} s</span>` : ''}</div>`;
  }
  if (def.id === 'argos' && C.hung) {
    const lim = mPick(SCEN_ARGOS.starve, C.d);
    html += `<div class="obj-sub">Command Bases: ${def.seats.map((s, k) => { const L = getE(S.players[k].lander); return L ? `${s.name} Fuel ${Math.floor(L.stock.fuel || 0)} · Crystal ${Math.floor(L.stock.crystal || 0)}${C.hung[k] ? ` <span class="err">hungry ${C.hung[k]} of ${lim} s</span>` : ''}` : ''; }).join(' — ')}</div>`;
  }
  if (def.send && C.ship && me >= 0 && scenMate(me) >= 0) {
    const L = getE(S.players[me].lander), wait = C.shipT && C.shipT[me] != null ? Math.ceil(SCEN_SEND.every - (S.time - C.shipT[me])) : 0;
    html += `<div class="obj-sub">Send to ${esc(scenWho(scenMate(me)))}${wait > 0 ? ` (loading: ${wait} s)` : ''}: ${SCEN_SEND.goods.filter((g) => g === 'fuel' || g === 'crystal' || (L && (L.stock[g] || 0) >= 1)).map((g) => `<span class="obj-btn" role="button" tabindex="0" data-scensend="${g}">${SCEN_SEND.lot} ${scenGoodName(g)}</span>`).join(' ')}</div>`;
    const air = C.ship.filter((x) => x.p === me || x.q === me);
    if (air.length) html += `<div class="obj-sub">In flight: ${air.map((x) => `${x.n} ${scenGoodName(x.g)} ${x.p === me ? 'out' : 'in'}, ${Math.max(0, Math.ceil(x.at - S.time))} s`).join(' · ')}</div>`;
  }
  if (def.reserve && C.res && me >= 0) html += `<div class="obj-sub">The shared reserve: ${Object.keys(C.res).map((k) => `<span class="obj-btn" role="button" tabindex="0" data-scenres="${k}">Call ${SCEN_RESERVE.n} ${BOTS[k].plural}</span> (${C.res[k]} left)`).join(' · ')}</div>`;
  if (now && now.hint) html += `<div class="obj-hint">${now.hint}</div>`;
  return html;
}

/** The top bar's line: Supply line's clock and the front's rations; Relief column's next wave (hordeTopLine). */
function scenTopLine() {
  const def = scenDef(), C = S.scen;
  if (S.horde) return hordeTopLine();
  if (def.id === 'argos' && C.hung) { const need = scenNeed(def.shared), k = Math.max(0, scenSeat()), L = getE(S.players[k].lander); return `${fmtClock(Math.max(0, need * 60 - S.time))} to hold${L ? ` · Fuel ${Math.floor(L.stock.fuel || 0)} Crystal ${Math.floor(L.stock.crystal || 0)}` : ''}${C.hung[0] || C.hung[1] ? ' · hungry' : ''}`; }
  if (def.id !== 'supply') { const gs = scenGoals(); return `${def.name} · ${gs.filter((g) => g.done).length} of ${gs.length} goals`; }
  const F = getE(S.players[0].lander), need = scenNeed(def.shared);
  return `${fmtClock(Math.max(0, need * 60 - S.time))} to hold${F ? ` · Ammo ${Math.floor(F.stock.ammo || 0)} Fuel ${Math.floor(F.stock.fuel || 0)}` : ''}${C.hunger ? ' · hungry' : ''}`;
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
    ? (C.why === 'capture' ? `${def.name}: you took the rival's Command Base in ${fmtTime(S.time)}.` : C.why === 'maw' ? `${def.name}: the Maw is destroyed, and the waves are over.` : C.why === 'uplinks' ? `${def.name}: you held the Uplinks. You speak for Ithaca I.` : C.why === 'contact' ? `${def.name}: the transmission held. ${GUP_ANSWER}` : `${def.name} (${DIFFICULTY[S.difficulty].label}): every goal met in ${fmtTime(S.time)}.`)
    : C.why === 'starved' && def.id === 'argos' ? `${def.name}: ${who ? `${who}'s` : 'a'} Command Base ran dry of Fuel or Crystal and shut down.`
    : C.why === 'starved' ? `${def.name}: the front starved. Nothing got through to it in time.` : C.why === 'uplinks' ? `${def.name}: the rival held the Uplinks for ${UPLINK.hold / 60} minutes. It speaks for Ithaca I.` : C.why === 'contact' ? `${def.name}: the rival made contact first.` : `${def.name}: ${who ? `${who}'s` : 'a'} Command Base fell${S.horde && S.horde.n ? ` during wave ${S.horde.n}` : ''}.`;
  $('o-stats').innerHTML = gs.map((g) => `<span>${g.done ? '✓' : '✗'} ${g.seat < 0 ? '' : def.seats[g.seat].name + ': '}${g.text}</span><span>${g.need > 1 ? `${g.have}/${g.need}` : g.done ? 'Done' : '–'}</span>`).join('')
    + `<span>Time</span><span>${fmtTime(S.time)}</span>`;
  $('o-report').innerHTML = typeof gameReport === 'function' ? gameReport(won) : '';
  $('o-report').hidden = !$('o-report').innerHTML;
  $('o-keep').hidden = true;
  if (typeof syncRematch === 'function') syncRematch();
  overFlare(won ? 'Victory' : 'Defeat', won ? `${def.name} held` : C.why === 'starved' ? (def.id === 'argos' ? 'A base ran dry' : 'The front starved') : `${def.name} lost`, won ? 'win' : 'loss');
}

/* ------------------------------------------------------------------ the lobby */

/** The lobby's scenario row: None or a scenario (the host picks), its brief, and who plays which seat (the host can swap). */
function scenLobbyRow(host, st) {
  const row = $('mp-scen');
  if (!row) return;
  const id = host ? (UI.menu.scen || '') : (st && st.scen && st.scen.id) || '', def = SCENARIOS[id] || null;
  row.hidden = !host && !def;
  const seg = $('mp-scens');
  const html = [['', 'None'], ...SCEN_ORDER.map((k) => [k, SCENARIOS[k].name])].map(([k, n]) =>
    `<button type="button" role="radio" data-v="${k}" aria-checked="${k === id ? 'true' : 'false'}" class="${k === id ? 'on' : ''}"${host ? '' : ' disabled'}>${n}</button>`).join('');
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

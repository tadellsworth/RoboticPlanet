'use strict';
/*
 * Recent updates (the owner, Dec 23 2026): what is new in the game, in a few plain words, newest first. Shown on the About
 * screen (Recent updates: the small link at the foot of the main menu's rail, or the tab on About; newsHtml, newsMark and
 * aboutTab in js/ui.js). A change players will notice adds a line under the day it goes live, in the same commit; small
 * fixes don't need one. Only what is live goes in, never what is planned.
 *
 * Each entry: at (the day, or the last day of a stretch, YYYY-MM-DD: the order, and what counts as new to this device),
 * when (as shown), title, and items: [name, a sentence or two, mark]. tools/help-coverage-test.js checks it all.
 *
 * The mark (every item from Dec 26 2026 on has one) is 'small', or for a big addition its card in What's new, the row of
 * pictures over Play on the main menu: { card: 'caves', name: 'Caves', line: 'A few words, and more where there is room' }.
 * A new card goes in at the top of the list, its picture (art/news/caves.webp) cut from any screenshot of the game with
 *   node tools/news-card.js shot.png caves 60,45,1.5     (what matters is 60% across and 45% down; 1.5 times nearer)
 * That is all: the menu shows the newest five cards of this list (newsCards), the first one large, and the oldest drops off.
 * (An early version says so in its line. focus: '80% 50%', seldom needed, is the part of the picture a narrow tile keeps.)
 */
const NEWS = [
  { at: '2026-12-25', when: 'December 25', title: 'Open games', items: [
    ['What\'s new, in pictures', 'The latest big additions stand in a row over Play on the main menu. Click one to read about it here.', 'small'],
    ['War scars on The Grey Sound', 'Blasts kill fish, which sink and leave their bones on the sea bed. Kelp is torn and goes dark, then grows back. Torpedoes leave small craters.'],
    ['Titanium in the Global War', 'With Titanium on, each side has a deposit of its own. Three richer ones, overseas or between you, are for whoever takes them.'],
    ['Ropeways on The Graveyard', 'Ropeways can be built on The Graveyard now: a cheap way from ship to ship for Workers, Haulers and warbots.'],
    ['Buttons that count', 'A Dropship\'s and a Troop Sub\'s Land buttons say how many robots can go right now, and with spacecraft selected the tip on screen is about them.'],
    ['Titanium runs smoother', 'Big games with Titanium on run faster. Haulers take Plate where your warbots can put it on, and no longer leave it lying in a Rail Station.'],
    ['Messages you can read', 'Planning while paused, the Paused bar and your messages no longer cover each other. In multiplayer, a try to reconnect that hangs starts over after ten seconds.'],
    ['Warlords defend together', 'March a big army at a Warlord\'s base and its robots gather to meet you as one, instead of walking in one at a time.'],
    ['Open games', 'Switch a game you host to Public and anyone online can join it from the list in Multiplayer. The main menu shows how many people are online.'],
    ['Cheaters can\'t crash the game', 'A cheater\'s page can no longer crash a multiplayer game for everyone. If an error does stop one, the host can take everyone back to a restore point.'],
    ['Back in the game by itself', 'Your connection was down so long that you missed too much? You get the game from the others by itself, and play on.'],
    ['No more stranded Tankers', 'A Hauler, truck or ship too low for the jobs that wait now goes to charge or fill up by itself, then does them.'],
    ['Big armies set off smoothly', 'Sending a large army a long way over the biggest maps no longer holds the game up.'],
    ['Army cards stay put', 'Open a building\'s panel and your armies\' cards stand beside it at the same height, instead of jumping about.'],
    ['Supply lines in Observer mode', 'Watching a Territories game, zoom out to see each territory\'s name and every colony\'s supply lines.'],
    ['Enemy guns named at once', 'A building\'s panel says so the moment an enemy gun covers it, and stops as soon as the gun is gone.'],
    ['Softer shores', 'In the Shoals, Blackwater and the Rust the water fades softly into the ground and its edge follows every bend.'],
  ] },
  { at: '2026-12-24', when: 'December 24', title: 'War on the ocean floor', items: [
    ['Titanium (early version)', 'A switch in Custom Game, under Advanced: dig a rare metal far from base, put armor on your warbots, and run mines and factories with no Worker.', { card: 'titanium', name: 'Titanium', line: 'Early version: armored warbots, mines with no Worker', focus: '95% 50%' }],
    ['The Grey Sound', 'War on the ocean floor, a new map for two: factories under glass domes that flood when they break, submarines, kelp to hide in, and a giant squid in the trenches.', { card: 'grey-sound', name: 'The Grey Sound', line: 'War on the ocean floor', focus: '90% 50%' }],
    ['High priority reaches further', 'Set a far factory to High and your Haulers help the Freight Trucks feed it as soon as it runs low, up to half of them.'],
    ['Warlords run a better economy', 'Their Smelters stand waiting for Ore far less, a new Ore Mine goes up before the old ones are dug out, and they build more robots in a long war.'],
    ['In step, whatever you look at', 'Multiplayer games stay in step whatever each player looks at, and when one who dropped out comes back. A building\'s panel keeps saying when an enemy gun covers it.'],
    ['Robots glide onto roads', 'They ease into a road\'s lane and out of it instead of hopping sideways.'],
    ['Naval guns you can hear', 'Destroyers and Coastal Batteries were silent when they fired. Now each has a sound of its own.'],
    ['Spacecraft hold their ground', 'Gunships and the rest keep their orders when enemy warbots are near.'],
    ['Gunships and Line Ships line up', 'Send several to one spot and they hold it side by side instead of on top of each other. At a target they spread out too, and Line Ships fire as one.'],
    ['Evacuate works for spacecraft', 'Press it when a nuclear missile is coming: your spacecraft fly clear of the blast, then go back to their orders.'],
    ['A crash mended', 'An Ammo Plant or Refinery set to Supply by air could stop the game when its Airfield, Launch Pad or Sub Pen held the same good.'],
  ] },
  { at: '2026-12-23', when: 'December 23', title: 'Global War', items: [
    ['Global War (early version)', 'One war for the whole planet: all of Ithaca I on a single map, with 25 territories to take on land and across the seas.', { card: 'global-war', name: 'Global War', line: 'Early version: the whole planet' }],
    ['Caves under the map', 'On in new games. Survey with a Tunneler to find one, bore in and mine: their Ore and Crystal run deep. Guard the way in. U looks below ground.', { card: 'caves', name: 'Caves', line: 'Bore in for Ore and Crystal' }],
    ['Your armies, one click away', 'A card for each at the top right: click it or press F to select it, Add puts the robots you have selected in it, Assign a commander has it run for you.', { card: 'armies', name: 'Armies', line: 'A commander can run one for you', focus: '40% 50%' }],
    ['Draw your own attack path', 'Pick Push at a target, then hold the mouse on the army and drag to the target: it goes the way you drew. A plain click still lets the commander choose.'],
    ['Orders drawn on the map', 'See each commander\'s front and arrows on the ground. Lines bend round lakes and cliffs, and Push to a line moves the whole front up. Shift+Q hides them.'],
    ['Passenger Town rebuilt', 'The empty town in Greenreach is a district now: long blocks on an avenue, a tram at its stop, a school and a square, with streets your robots can drive through.'],
    ['All of Passenger Town in a Global War', 'The empty town now stands in Greenreach on every planet, nearly always the whole of it.'],
    ['Moving night and local storms', 'On large maps night rolls in from the east, and a storm covers only part of the map. Both are switches in Custom Game.'],
    ['Caves linked by rail', 'Click a cave\'s name, Link by rail, then another cave: the tunnel, the track, the stations and the train are planned and built for you, out of reach of any bomb.'],
    ['The four special units, tidied', 'Contingency\'s own units show their price, and wait for the army instead of driving at the enemy unarmed. No robot gets stuck over a gorge on a Ropeway any more.'],
    ['What happened to Earth', 'The war ravaged it. Whether Earth survived, or anyone on it, is not on file: see The Arrival clock in the Lore guide.'],
    ['Why Earth\'s animals are here', 'The Lore guide has a new page, The garden: what covered Ithaca I before, who burned it back, and where the deer and the bison came from.'],
    ['Ithaca I, then and now', 'The Lore guide says it plainly: the planet is being terraformed. See it before and after, and the regions in new pictures, Steamwells and the Shoals for the first time.'],
    ['Contingency with other people', 'Two to four people on one globe: allied or at war, fighting their battles for real. Host it from Multiplayer.'],
    ['Workers across the water', 'Workers a Ferry lands now mend and build at the new Port by themselves.'],
    ['An Outpost at a mast you hold', 'Hold a territory\'s mast and you can build an Outpost beside it, however far from home. Across water a Ferry brings the Workers.'],
    ['Global War under Mode, and where you land', 'Pick it like any other mode. Six pairs of landing sites to choose from, or Random: a new pair and a new planet each game.'],
    ['A simpler Custom Game', 'The first screen has only what you pick every time. Advanced shows every other setting at once, and what you change there is named beside it.'],
    ['The Weekly Planet', 'A harder planet every Monday, the same for everyone: big maps, Warlord rivals and a twist or two. It is under the Daily Planet on the main menu.'],
    ['A unit of your own', 'In Contingency battles each callsign can build one no other has: the Quartermaster, the Crucible, the Rainmaker or the Landing Beacon.'],
    ['Rivals that react', 'In Contingency the rivals answer the sealed orders you open: with their own picks, their walls, and the price of a truce.'],
    ['Troop Carriers do as they are told', 'Send one home in the middle of a ride, let everyone out on the spot, or press Fill with warbots to load it from its Barracks.'],
    ['Commanders can call out garrisons', 'Giving one the robots of a front, you can add those stationed in a Barracks, Outpost or Keep there. One stays in each.'],
    ['Placing a Coastal Battery', 'It shows under the mouse again while you place or move it, and the game no longer stops saving because of it.'],
    ['Saved games that would not open', 'Some gave "Unsupported save", with a Leech going home or a commander told to keep six territories, say. They open now, and so do the ones you already have.'],
    ['Every click counts', 'Cards, messages and panels that change during a battle no longer lose a click made at that moment.'],
    ['Paving marks', 'Marking a road to pave now shows one continuous road, and road lines stay sharp at night.'],
    ['Warlords play to win', 'They run a stronger economy, grow while they are ahead, come at you in one big wave from your weak side, and in a Nuclear race they really build the bomb and fire it.'],
    ['Fair turns in a free-for-all', 'With three or four colonies each rival below Sovereign takes its foes in turns, in a random order, you included. They no longer pick on the nearest or the weakest.'],
    ['Rivals move up with their front', 'They move their Barracks forward as they advance, as you can with M, and a Warlord its field Repair Station, instead of building more.'],
    ['Multiplayer that keeps going', 'A game no longer gets stuck when a connection drops for a moment, and what you look at can\'t put it out of step with the others.'],
    ['The red colony is RUBICON', 'It was VERMILION until today, too easy to mix up with VIRIDIAN. Only the name has changed.'],
    ['Warlords march as one', 'A Warlord\'s march now reaches you all together, not a few at a time, and it counts your guns again on the way in: too many, and it picks a weaker fort or goes home.'],
  ] },
  { at: '2026-12-22', when: 'December 22', title: 'Territories and commanders', items: [
    ['Territories', 'A new way to win: take territories, keep them joined to your base by supply lines, and hold 60% of the map for 10 minutes.'],
    ['Commanders', 'An AI helper runs an army for you. Tell it to hold, push, harass or take territory; it asks you for what it needs.'],
    ['Four deeper factions', 'In Contingency each callsign has its own strengths, a weakness and sealed orders.'],
    ['Ithaca I drawn anew', 'A new planet on the main menu, in the skies and on the Contingency globe.'],
    ['Smoother big maps', 'Freezes in large, late games are cut from up to a second to about a tenth of one.'],
    ['A new multiplayer lobby', 'Full screen, with a countdown when the host starts. Every other menu got the same look.'],
    ['Roads that look driven', 'Robots follow the curves, and sounds fade with distance from your view.'],
    ['Wildlife', 'Wildebeest, bison, deer and alligators redrawn, and alligators swim.'],
  ] },
  { at: '2026-12-21', when: 'December 20 and 21', title: 'War at sea', items: [
    ['Destroyers and Coastal Batteries', 'A warship for your Port, and a heavy shore gun to keep enemy ships off.'],
    ['Find a resource', 'FIND on the minimap, or Shift+X, lights up one kind of deposit across the map.'],
    ['Express lanes over rough ground', 'They find their own way through hills and mountains.'],
    ['Roads and rail redrawn', 'New roads, track, tunnels and runways, and deposits that match each region.'],
  ] },
  { at: '2026-12-19', when: 'December 18 and 19', title: 'Three new maps', items: [
    ['The Redoubt', 'King of the hill: one fortress in the middle, for two to four colonies.'],
    ['High Relay', 'One tall peak with the planet\'s only Uplink on top.'],
    ['The Hard Crossing', 'Rivers that freeze over in winter and can be crossed on foot.'],
    ['The Murmur move like animals', 'And late games run faster.'],
  ] },
  { at: '2026-12-17', when: 'December 17', title: 'Fronts, veterans and a sixth rival level', items: [
    ['Fronts', 'Your army sorts itself into fronts, one toward each rival.'],
    ['Veterans', 'Army robots rank up by fighting: Veteran, Elite, Ace.'],
    ['The Mandate Array', 'A megastructure that takes over a rival colony\'s command channel.'],
    ['Sovereign', 'A sixth rival level, given advantages and labelled as such.'],
    ['Ruins and stats', 'Destroyed buildings leave real ruins, and a Stats screen keeps your lifetime numbers.'],
  ] },
  { at: '2026-12-14', when: 'December 12 to 14', title: 'Under the map', items: [
    ['The Tunneler', 'Drives road and rail tunnels under mountains, and into enemy land.'],
    ['Four planetary events', 'The Bloom tide, the Carrier drop, the Ring eclipse and Flood season.'],
    ['The Spine', 'A new map with a mountain range down its middle.'],
    ['Multiplayer restore points', 'Go back a few minutes by a vote, or pick the game up again after everyone dropped.'],
    ['The Murmur have voices', 'You can hear what each kind is doing.'],
  ] },
  { at: '2026-12-11', when: 'December 9 to 11', title: 'Replays, refits and co-op', items: [
    ['Replays', 'Your single-player games are recorded on your device: More, then Replays.'],
    ['The Refit Works', 'Better versions of your robots, vehicles and defences.'],
    ['Ten co-op scenarios', 'Set pieces for two people, picked in the multiplayer lobby.'],
    ['Track Layer', 'A train car that lays its own line ahead of it, and Haulers and trucks that ride the train to far bases.'],
  ] },
  { at: '2026-12-07', when: 'Early December', title: 'Accounts and longer reach', items: [
    ['Sign in with Google', 'Optional: your settings, progress and saves on every computer you use.'],
    ['Troop Carriers and train cars', 'Trucks and trains that take your army to the front.'],
    ['Long Haul: Seas', 'A long map with water to cross, and a rival that crosses it.'],
  ] },
  { at: '2026-11-30', when: 'November', title: 'Before that', items: [
    ['Contingency', 'A campaign for the whole globe, one turn a year.'],
    ['Space maps', 'The Ring, the orbital platforms, the Graveyard and the Void Fleet.'],
    ['Army Groups, the Barracks and terraforming', 'And the Walking Factory, The Dam and Passenger Town to fight over.'],
  ] },
];

/** The cards of What's new: how many show; a picture's size and weight (KB); and how long the words may be to fit the tiles in a window 900 wide (word: the longest word of a name; first: a line up to its first comma). */
const NEWS_CARD = { n: 5, w: 720, h: 450, kb: 70, name: 16, word: 10, line: 56, first: 32 };
/** The newest items with a card, newest first: the card, its day (at), its title, and its place in NEWS (day, item). */
function newsCards(list = NEWS) {
  return list.flatMap((d, day) => d.items.map(([title, , c], item) => ({ ...(c && c.card ? c : null), at: d.at, title, day, item }))).filter((c) => c.card).slice(0, NEWS_CARD.n);
}

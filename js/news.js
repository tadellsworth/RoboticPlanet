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
 * The mark, which every item has, is 'small', or for a big addition its card in What's new, the row of pictures over Play
 * on the main menu: { card: 'caves', name: 'Caves', line: 'A few words, and more where there is room' }.
 * A new card goes in at the top of the list, its picture (art/news/caves.webp) cut from any screenshot of the game with
 *   node tools/news-card.js shot.png caves 60,45,1.5     (what matters is 60% across and 45% down; 1.5 times nearer)
 * That is all: the menu shows the newest five cards of this list (newsCards), the first one large, and the oldest drops off.
 * Big news about a thing already up there: its card moves to the new item, and the older item becomes 'small'. An early
 * version says so in the item and in the line, and neither does once it is finished. (focus: '80% 50%', seldom needed, is
 * the part of the picture a narrow tile keeps.)
 */
const NEWS = [
  { at: '2026-12-29', when: 'December 29', title: 'A new map: Stormhold, and a base that moves', items: [
    ['Move your Command Base', 'Turn it on under Advanced. Once a game, drive your base somewhere new, even into a cave. If its truck is destroyed, you lose.', { card: 'movebase', name: 'Moving Base', line: 'Take your base down into a cave' }],
    ['A new mission: On the Move', 'Pack up your Command Base and set it up in a cave. It is in the First Contact chapter.', 'small'],
    ['A new map: Stormhold', 'Open ocean with no land. You build your ground in decks. Giant waves wash over low decks, and Destroyers can shoot a deck\'s legs away so it falls into the sea.', { card: 'stormhold', name: 'Stormhold', line: 'Decks on a stormy sea, with giant waves' }],
    ['Your medal on the main menu', 'Signed in, the medal you wear now shows beside your name on the main menu.', 'small'],
    ['See your planet before you land', 'Custom Game shows each map as a slab of land in 3D, with its real cliffs, water, trees and deposits.', 'small'],
    ['A new mission: Stormhold', 'Learn decks, giant waves, the Lightning Rod and Shoot Legs. It is in the War chapter.', 'small'],
    ['16 war medals', 'Rise from Sergeant to Warmaster, earn war feats, or try for one of three legends. See them under Your account.', 'small'],
    ['Fewer pop-ups', 'Your first road no longer brings up a message.', 'small'],
    ['28 medals to earn', 'Earn them with missions, achievements, Murmur kills and multiplayer wins. See them all and pick one to wear under Your account.', 'small'],
    ['Eight free unit medals', 'Bulwark, Torch, Skirmisher, Arc Caster, Railgunner, Vulcan Bomber, Tunneler and Destroyer. Anyone can wear them.', 'small'],
    ['See what you earned', 'The end screen shows a card for each achievement and medal from that game. Click Wear to put a medal on.', 'small'],
    ['Medals beside player names', 'Pick one on the Multiplayer screen. Others see it in the lobby, on the list of open games and in the countdown.', 'small'],
    ['Calmer sea on Stormhold', 'The water moves slower and no longer flickers.', 'small'],
    ['See where Machine Parts go', 'The Machine Shop\'s panel lists every building that uses them, with the time left. Show goes to the building.', 'small'],
    ['Army cards fit again', 'An army in Plate no longer runs over the edge of its card. With a warning beside it, Rally is an arrow.', 'small'],
  ] },
  { at: '2026-12-28', when: 'December 28', title: 'Two new maps, and new bridges, rail track and pipes', items: [
    ['Two new maps: The Narrows and The Vale', 'They replace Chokepoint, with clear lanes. The Narrows has a hill in its one wide pass. The Vale has a rich valley between ridges. Both take 2 vs 2.', { card: 'lanes', name: 'Two New Maps', line: 'The Narrows and The Vale, with clear lanes to fight over' }],
    ['A new look for bridges, track and pipes', 'Road bridges are asphalt on steel trusses, rail track is a dark guideway with lit edges, and pipes are white with orange bands. Loot crates are redrawn too.', 'small'],
    ['A new countdown sound', 'A quiet burst of data and a rising reactor hum on each number, before every game and in the multiplayer lobby.', 'small'],
    ['A rally point for new warbots', 'Click Rally on an army\'s card: every new warbot joins that army and goes to where it is. One army at a time.', 'small'],
    ['The main menu goes to war', 'Two new scenes play behind the menu: a base under siege, and the Murmur overrunning one at night. Watch that one for a minute and a half.', 'small'],
    ['Uranium an Ore Mine can dig is circled', 'As you place or select an Ore Mine, the Uranium in its reach is circled, the same as Ore.', 'small'],
  ] },
  { at: '2026-12-27', when: 'December 27', title: 'A new look for the land and the space maps, and leaderboards', items: [
    ['A new look for Passenger Town', 'Every building in the empty town is redrawn: dark stacked blocks with roof fans, pipes, red signs and lit windows at night.', 'small'],
    ['A new look for the space maps', 'The Ring, Orbital platforms, The Graveyard and The Void Fleet are redrawn: decks, wrecks, asteroids and lights. The planet behind them shows Ithaca I\'s real map.', { card: 'space', name: 'Space Maps', line: 'A new look for all four, with the real Ithaca I below' }],
    ['New stations, asteroids and wrecks', 'Solar arrays, docks, wrecked stations, the Arbiter and its salvage are redrawn, and asteroids come in nine shapes. A station is repaired and lit once you hold it.', 'small'],
    ['A new look for the land', 'All twelve regions are redrawn to look like real ground, with cliffs of layered rock, winding shores and new plants. Ore, Crystal and the other deposits look new too.', { card: 'land', name: 'The New Land', line: 'All twelve regions, with real-looking cliffs and shores' }],
    ['Scenes behind the main menu', 'The main menu now shows 22 places, from the Rust to a colony in orbit, by day and night. None comes twice until you\'ve seen them all.', 'small'],
    ['Opens with far fewer downloads', 'After your first visit, only files that changed are downloaded. "Rate limit exceeded" no longer shows after a few reloads.', 'small'],
    ['1 vs 2 on The Redoubt', 'Under Players, pick 1 vs 2: you hold the hill, with a rival on each side, and the two are allies against you.', 'small'],
    ['The Walking Factory is gone', 'The map and its mission are out of the game for now. Saved games on it still open.', 'small'],
    ['New-look landmarks', 'The landmarks are redrawn to match: the Pathfinder\'s hull, the Ring Shard Spire, the Stone Forest, the Clock Geyser, the walls of The Dam and more.', 'small'],
    ['Clear enemy roads', 'Build → Terraform → Clear road (J): drag along an enemy\'s road on any land and a Grader removes it, so you can terraform or build there.', 'small'],
    ['Ramps are easy to find', 'Pick Break Ramp and every Ramp lights up, also under a road. A click right beside one works too.', 'small'],
    ['A countdown before you start', 'A new game loads its map, then counts down from 5; a saved game, from 3. What the opening card said is in the pause menu, under Game info.', 'small'],
    ['Leaderboards', 'The best times on the Daily and the Weekly Planet: today, yesterday, this week and last week. Sign in and pick a name, and your best win on each planet is added.', { card: 'leaderboards', name: 'Best times', line: 'Leaderboards, for the Daily and the Weekly Planet', focus: '85% 50%' }],
    ['Watch the winning games', 'When a day or a week is over, anyone can watch its ten best games from the board.', 'small'],
    ['A saved Daily counts', 'Save the Daily Planet and finish it later: the time counts for the day you started it.', 'small'],
    ['When a board closes', 'Win the Daily Planet by 06:00 UTC the next day, the Weekly Planet by the end of the next Monday (UTC).', 'small'],
  ] },
  { at: '2026-12-26', when: 'December 26', title: 'The Salt Mirror, The Geode, The Giant Forest and Under the Ice', items: [
    ['The Salt Mirror', 'A new map for two, on a salt flat under an inch of water. Robots are hidden from a distance, but every robot leaves a trail.', { card: 'salt-mirror', name: 'The Salt Mirror', line: 'A new map, where every robot leaves a trail' }],
    ['Follow Trail, Spread Out and Break the Crust', 'On The Salt Mirror, Warbots follow a rival\'s trail, cross the salt side by side so it holds, and break it under a rival\'s army.', 'small'],
    ['A salt mission', 'The Salt Mirror is also a new mission: follow a trail, cross the salt without breaking it, build a road over it, and break it under a rival column.', 'small'],
    ['Flamingos and shrimp', 'On The Salt Mirror, a flock of flamingos flies up honking when any robot comes within 5 tiles, even one you can\'t see. Shrimp swim in the brine.', 'small'],
    ['The Geode', 'A new map for two, inside a hollow crystal. Buildings in a beam of light work 1.5 times as fast. Where two beams meet, robots and buildings take damage.', { card: 'geode', name: 'The Geode', line: 'A new map, where robots turn the light' }],
    ['Turn Crystal and Shoot Crystal', 'Workers and Warbots turn the big crystals to send the light elsewhere, onto a rival base too. Orange heaps blow up when shot.', 'small'],
    ['A crystal mission', 'The Geode is also a new mission: build in a beam, turn a crystal, blow up a heap, and burn a line of Warbots with the Heart.', 'small'],
    ['Moths and crabs', 'On The Geode, silk moths gather in the beams of light, and glass crabs eat crystal dust. They are only scenery.', 'small'],
    ['The Giant Forest', 'A new map for two, under giant trees that hide your robots and buildings. Mushrooms light up where robots move, for both sides to see.', { card: 'giant-forest', name: 'The Giant Forest', line: 'A new map, under trees you can cut down' }],
    ['Cut Tree and Burn Tree', 'Torches cut a giant tree down the way you choose. It crushes what it lands on, blocks the way, or bridges the ravine. Fire goes from tree to tree.', 'small'],
    ['A forest mission', 'The Giant Forest is also a new mission: hide an army, stop a fire, and drop a tree across a ravine and another on a Turret.', 'small'],
    ['Under the Ice', 'A new ocean map for two, under a ceiling of ice. Explosions crack it, and it falls on whatever is below: robots, buildings and glass domes.', 'small'],
    ['Shoot the Ice', 'Pikes and Mortar Pits have a Shoot the Ice button. Explosions open the walls of ice on the sea bed, and Torches cut through them.', 'small'],
    ['An ice mission', 'Under the Ice is also a new mission: cut through the ice wall, bring the ice down on two Mortar Pits, and take the base.', 'small'],
    ['Seals and jellyfish', 'Under the Ice has ringed seals and glowing jellyfish. They are only scenery.', 'small'],
    ['Plants and animals in the Lore guide', 'The Lore guide now says which plants and animals came from Earth and which were on Ithaca I first. Every region has its own mixture.', 'small'],
    ['A way across', 'On The Hard Crossing every ford now leads all the way across, and on Tidal flats there is always a way over at low tide. On some planets there was none.', 'small'],
    ['Maps in two tabs', 'Map type in Custom Game now has two tabs. Classic maps are terrain only. Special maps each have their own rules. Random picks from one tab or both.', 'small'],
    ['Clearer texts', 'Descriptions, tips, alerts, mission hints and How to play now say what things do in short, direct words.', 'small'],
    ['No more black ground', 'On planets with caves, the land along the bottom edge no longer turns to black rock when something is built or cleared there.', 'small'],
  ] },
  { at: '2026-12-25', when: 'December 25', title: 'The Underway', items: [
    ['A cavern under the caves', 'Survey with a Tunneler in a cave of yours, then dig down to a very large cavern with the richest Crystal and Uranium. Too much drilling there wakes the Murmur.', { card: 'underway', name: 'The Underway', line: 'A large cavern under the caves' }],
    ['What\'s new, in pictures', 'The latest big additions are shown in a row above Play on the main menu. Click one to read about it here.', 'small'],
    ['War scars on The Gray Sound', 'Blasts kill fish, which sink and leave their bones on the sea bed. Kelp is torn and goes dark, then grows back. Torpedoes leave small craters.', 'small'],
    ['Faster start', 'On a first visit, the Command Base and the first robots show sooner on every map. On The Gray Sound, so do the dome, the kelp and the fish.', 'small'],
    ['Titanium in the Global War', 'With Titanium on, each side has a deposit of its own. Three richer ones, overseas or between you, are open to both.', 'small'],
    ['Ropeways on The Graveyard', 'Ropeways can be built on The Graveyard now: a cheap way from ship to ship for Workers, Haulers and warbots.', 'small'],
    ['Land buttons show how many', 'A Dropship\'s and a Troop Sub\'s Land buttons say how many robots can go right now, and with spacecraft selected the tip on screen is about them.', 'small'],
    ['Titanium runs smoother', 'Big games with Titanium on run faster. Haulers take Plate where your warbots can put it on, and no longer leave it lying in a Rail Station.', 'small'],
    ['Messages you can read', 'Planning while paused, the Paused bar and your messages no longer cover each other. In multiplayer, a reconnection that gets stuck starts again after ten seconds.', 'small'],
    ['Warlords defend together', 'When a big army marches on a Warlord\'s base, its robots now gather and fight it together, not one at a time.', 'small'],
    ['Open games', 'Switch a game you host to Public and anyone online can join it from the list in Multiplayer. The main menu shows how many people are online.', 'small'],
    ['Cheaters can\'t crash the game', 'A cheater\'s page can no longer crash a multiplayer game for everyone. If an error does stop one, the host can take everyone back to a restore point.', 'small'],
    ['Back in the game by itself', 'If your connection was down too long to catch up, you now get the game from the other players automatically, and play on.', 'small'],
    ['No more stranded Tankers', 'A Hauler, truck or ship with too little charge or Fuel for the waiting jobs now charges or fills up first, then does them.', 'small'],
    ['Big armies set off smoothly', 'Sending a large army a long way over the biggest maps no longer holds the game up.', 'small'],
    ['Army cards stay in place', 'When you open a building\'s panel, your armies\' cards stay beside it at the same height.', 'small'],
    ['Supply lines in Observer mode', 'Watching a Territories game, zoom out to see each territory\'s name and every colony\'s supply lines.', 'small'],
    ['Enemy guns named at once', 'A building\'s panel says so the moment an enemy gun covers it, and stops as soon as the gun is gone.', 'small'],
    ['Softer shores', 'In the Shoals, Blackwater and the Rust the edge of the water is smoother.', 'small'],
  ] },
  { at: '2026-12-24', when: 'December 24', title: 'War on the ocean floor', items: [
    ['Titanium (early version)', 'A switch in Custom Game, under Advanced: dig a rare metal far from base, put armor on your warbots, and run mines and factories with no Worker.', { card: 'titanium', name: 'Titanium', line: 'Early version: armored warbots, mines with no Worker', focus: '95% 50%' }],
    ['The Gray Sound', 'War on the ocean floor, a new map for two: factories under glass domes that flood when they break, submarines, kelp to hide in, and a giant squid in the trenches.', { card: 'grey-sound', name: 'The Gray Sound', line: 'War on the ocean floor', focus: '90% 50%' }],
    ['High priority reaches farther', 'Set a far factory to High and your Haulers help the Freight Trucks feed it as soon as it runs low, up to half of them.', 'small'],
    ['Warlords run a better economy', 'Their Smelters stand waiting for Ore far less, a new Ore Mine goes up before the old ones are dug out, and they build more robots in a long war.', 'small'],
    ['Multiplayer stays in sync', 'Games no longer go out of sync because of what a player looks at, or when one who dropped out comes back. A building\'s panel keeps saying when an enemy gun covers it.', 'small'],
    ['Robots join roads smoothly', 'They turn into a road\'s lane and out of it instead of jumping sideways.', 'small'],
    ['Naval guns you can hear', 'Destroyers and Coastal Batteries were silent when they fired. Now each has a sound of its own.', 'small'],
    ['Spacecraft keep their orders', 'Gunships and the rest keep their orders when enemy warbots are near.', 'small'],
    ['Gunships and Line Ships line up', 'Send several to one spot and they hold it side by side instead of on top of each other. At a target they spread out too, and Line Ships fire together.', 'small'],
    ['Evacuate works for spacecraft', 'Press it when a nuclear missile is coming: your spacecraft fly clear of the blast, then go back to their orders.', 'small'],
    ['A crash fixed', 'An Ammo Plant or Refinery set to Supply by air could stop the game when its Airfield, Launch Pad or Sub Pen held the same good.', 'small'],
  ] },
  { at: '2026-12-23', when: 'December 23', title: 'Global War', items: [
    ['Global War (early version)', 'One war for the whole planet: all of Ithaca I on a single map, with 25 territories to take on land and across the seas.', { card: 'global-war', name: 'Global War', line: 'Early version: the whole planet' }],
    ['Caves under the map', 'On in new games. Survey with a Tunneler to find one, bore in and mine: they hold a lot of Ore and Crystal. Guard the entrance. U shows the caves.', { card: 'caves', name: 'Caves', line: 'Bore in for Ore and Crystal' }],
    ['Army cards', 'A card for each at the top right: click it or press F to select it, Add puts the robots you have selected in it, Assign a commander has it run for you.', { card: 'armies', name: 'Armies', line: 'A commander can run one for you', focus: '40% 50%' }],
    ['Draw your own attack path', 'Pick Push at a target, then hold the mouse on the army and drag to the target: it goes the way you drew. A plain click still lets the commander choose.', 'small'],
    ['Orders drawn on the map', 'See each commander\'s front and arrows on the ground. Lines go around lakes and cliffs, and Push to a line moves the whole front up. Shift+Q hides them.', 'small'],
    ['Passenger Town rebuilt', 'The empty town in Greenreach is bigger now, with long blocks, a school, a square and streets your robots can drive through.', 'small'],
    ['All of Passenger Town in a Global War', 'The empty town now stands in Greenreach on every planet, nearly always the whole of it.', 'small'],
    ['Moving night and local storms', 'On large maps night comes in from the east, and a storm covers only part of the map. Both are switches in Custom Game.', 'small'],
    ['Caves linked by rail', 'Click a cave\'s name, Link by rail, then another cave: the tunnel, the track, the stations and the train are planned and built for you, out of reach of any bomb.', 'small'],
    ['Contingency\'s four units improved', 'They show their price, and wait for the army instead of driving at the enemy unarmed. No robot gets stuck over a gorge on a Ropeway anymore.', 'small'],
    ['What happened to Earth', 'The war ravaged it. Whether Earth survived, or anyone on it, is not on file: see The Arrival clock in the Lore guide.', 'small'],
    ['Why Earth\'s animals are here', 'The Lore guide has a new page, The garden: what covered Ithaca I before, who burned it back, and where the deer and the bison came from.', 'small'],
    ['Ithaca I, then and now', 'The Lore guide now says that the planet is being terraformed, and shows it before and after. The regions have new pictures, the first of Steamwells and the Shoals.', 'small'],
    ['Contingency with other people', 'Two to four people on one globe, as allies or enemies, who play their battles against each other. Host it from Multiplayer.', 'small'],
    ['Workers across the water', 'Workers a Ferry lands now repair and build at the new Port by themselves.', 'small'],
    ['An Outpost at a mast you hold', 'Hold a territory\'s mast and you can build an Outpost beside it, however far from home. Across water a Ferry brings the Workers.', 'small'],
    ['Global War under Mode, and where you land', 'Pick it like any other mode. Six pairs of landing sites to choose from, or Random: a new pair and a new planet each game.', 'small'],
    ['A simpler Custom Game', 'The first screen has only what you pick every time. Advanced shows every other setting at once, and what you change there is named beside it.', 'small'],
    ['The Weekly Planet', 'A harder planet every Monday, the same for everyone: big maps, Warlord rivals and one or two special rules. It is under the Daily Planet on the main menu.', 'small'],
    ['A unit of your own', 'In Contingency battles each callsign can build one no other has: the Quartermaster, the Crucible, the Rainmaker or the Landing Beacon.', 'small'],
    ['Rivals that react', 'In Contingency the sealed orders you open change what the rivals pick, how they fortify, and the price of a truce.', 'small'],
    ['New orders for Troop Carriers', 'Send one home in the middle of a ride, let everyone out on the spot, or press Fill with warbots to load it from its Barracks.', 'small'],
    ['Commanders can call out garrisons', 'Giving one the robots of a front, you can add those stationed in a Barracks, Outpost or Keep there. One stays in each.', 'small'],
    ['Placing a Coastal Battery', 'It shows under the mouse again while you place or move it, and the game no longer stops saving because of it.', 'small'],
    ['Saved games that would not open', 'Some gave "Unsupported save", with a Leech going home or a commander told to keep six territories, say. They open now, and so do the ones you already have.', 'small'],
    ['No more lost clicks', 'Cards, messages and panels that change during a battle no longer lose a click made at that moment.', 'small'],
    ['Paving marks', 'Marking a road to pave now shows one continuous road, and road lines stay sharp at night.', 'small'],
    ['Stronger Warlords', 'They run a stronger economy, grow while they are ahead, attack in one big wave from your weakest side, and in a Nuclear race they build nuclear missiles and fire them.', 'small'],
    ['Fair turns in a free-for-all', 'With three or four colonies each rival below Sovereign attacks its enemies in turns, in a random order, you included. They no longer only attack the nearest or weakest.', 'small'],
    ['Rivals move up with their front', 'They move their Barracks forward as they advance, as you can with M, and a Warlord its field Repair Station, instead of building more.', 'small'],
    ['Multiplayer that keeps going', 'A game no longer gets stuck when a connection drops for a moment, and what you look at can\'t put it out of sync with the others.', 'small'],
    ['The red colony is RUBICON', 'It was VERMILION until today, too easy to mix up with VIRIDIAN. Only the name has changed.', 'small'],
    ['Warlords march together', 'A Warlord\'s march now reaches you all together, not a few at a time, and counts your guns again on the way. If there are too many, it attacks a weaker fort or goes home.', 'small'],
  ] },
  { at: '2026-12-22', when: 'December 22', title: 'Territories and commanders', items: [
    ['Territories', 'A new way to win: take territories, keep them joined to your base by supply lines, and hold 60% of the map for 10 minutes.', 'small'],
    ['Commanders', 'An AI helper runs an army for you. Tell it to hold, push, harass or take territory; it asks you for what it needs.', 'small'],
    ['Four deeper factions', 'In Contingency each callsign has its own strengths, a weakness and sealed orders.', 'small'],
    ['Ithaca I redrawn', 'A new planet on the main menu, in the skies and on the Contingency globe.', 'small'],
    ['Smoother big maps', 'Freezes in large, late games are cut from up to a second to about a tenth of one.', 'small'],
    ['A new multiplayer lobby', 'Full screen, with a countdown when the host starts. Every other menu got the same look.', 'small'],
    ['Smoother driving', 'Robots follow the curves, and sounds fade with distance from your view.', 'small'],
    ['Wildlife', 'Wildebeest, bison, deer and alligators redrawn, and alligators swim.', 'small'],
  ] },
  { at: '2026-12-21', when: 'December 20 and 21', title: 'War at sea', items: [
    ['Destroyers and Coastal Batteries', 'A warship for your Port, and a heavy shore gun to keep enemy ships off.', 'small'],
    ['Find a resource', 'FIND on the minimap, or Shift+X, lights up one kind of deposit across the map.', 'small'],
    ['Express lanes over rough ground', 'They find their own way through hills and mountains.', 'small'],
    ['Roads and rail redrawn', 'New roads, track, tunnels and runways, and deposits that match each region.', 'small'],
  ] },
  { at: '2026-12-19', when: 'December 18 and 19', title: 'Three new maps', items: [
    ['The Redoubt', 'King of the hill: one fortress in the middle, for two to four colonies.', 'small'],
    ['High Relay', 'One tall peak with the planet\'s only Uplink on top.', 'small'],
    ['The Hard Crossing', 'Rivers that freeze over in winter and can be crossed on foot.', 'small'],
    ['The Murmur move more like animals', 'Late games also run faster.', 'small'],
  ] },
  { at: '2026-12-17', when: 'December 17', title: 'Fronts, veterans and a sixth rival level', items: [
    ['Fronts', 'Your army sorts itself into fronts, one toward each rival.', 'small'],
    ['Veterans', 'Army robots rank up by fighting: Veteran, Elite, Ace.', 'small'],
    ['The Mandate Array', 'A megastructure that takes control of a rival colony.', 'small'],
    ['Sovereign', 'A sixth rival level, given advantages and labeled as such.', 'small'],
    ['Ruins and stats', 'Destroyed buildings leave real ruins, and a Stats screen keeps your lifetime numbers.', 'small'],
  ] },
  { at: '2026-12-14', when: 'December 12 to 14', title: 'Under the map', items: [
    ['The Tunneler', 'Drives road and rail tunnels under mountains, and into enemy land.', 'small'],
    ['Four planetary events', 'The Bloom tide, the Carrier drop, the Ring eclipse and Flood season.', 'small'],
    ['The Spine', 'A new map with a mountain range down its middle.', 'small'],
    ['Multiplayer restore points', 'Go back a few minutes by a vote, or pick the game up again after everyone dropped.', 'small'],
    ['Sounds for the Murmur', 'You can hear what each kind is doing.', 'small'],
  ] },
  { at: '2026-12-11', when: 'December 9 to 11', title: 'Replays, refits and co-op', items: [
    ['Replays', 'Your single-player games are recorded on your device: More, then Replays.', 'small'],
    ['The Refit Works', 'Better versions of your robots, vehicles and defenses.', 'small'],
    ['Ten co-op scenarios', 'Scenarios for two people, picked in the multiplayer lobby.', 'small'],
    ['Track Layer', 'A train car that lays its own line ahead of it, and Haulers and trucks that ride the train to far bases.', 'small'],
  ] },
  { at: '2026-12-07', when: 'Early December', title: 'Accounts and longer reach', items: [
    ['Sign in with Google', 'Optional: your settings, progress and saves on every computer you use.', 'small'],
    ['Troop Carriers and train cars', 'Trucks and trains that take your army to the front.', 'small'],
    ['Long Haul: Seas', 'A long map with water to cross, and a rival that crosses it.', 'small'],
  ] },
  { at: '2026-11-30', when: 'November', title: 'Before that', items: [
    ['Contingency', 'A campaign for the whole globe, one turn a year.', 'small'],
    ['Space maps', 'The Ring, the orbital platforms, the Graveyard and the Void Fleet.', 'small'],
    ['Army Groups, the Barracks and terraforming', 'And three new maps: The Walking Factory, The Dam and Passenger Town.', 'small'],
  ] },
];

/** The cards of What's new: how many show; a picture's size and weight (KB); and how long the words may be to fit the tiles in a window 900 wide (word: the longest word of a name; first: a line up to its first comma). */
const NEWS_CARD = { n: 5, w: 720, h: 450, kb: 70, name: 16, word: 10, line: 56, first: 32 };
/** The newest items with a card (n of them), newest first: the card, its day (at), its title, and its place in NEWS (day, item). */
function newsCards(n = NEWS_CARD.n) {
  return NEWS.flatMap((d, day) => d.items.map(([title, , c], item) => ({ ...(c && c.card ? c : null), at: d.at, title, day, item }))).filter((c) => c.card).slice(0, n);
}

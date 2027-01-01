# Ideas waiting their turn

Notes on features we've talked about but not built yet, open questions on what is built, and the rival-AI experiments
that were tried and not shipped (kept so they aren't repeated). What is built and settled is in README.md; this file's
git history keeps the full write-ups and measurements of everything that left it.

**Desktop first (owner, Nov 28 2026):** the game is big enough now that playability is designed and tested for desktop
(mouse, keyboard, wide screens); phones and touch are kept working where cheap but no longer a priority, and no new
touch-only features.

## Open list

One line each; the section named holds the detail.

**Next, in order (the owner, Dec 23 2026; all three of them, cave hubs, the Underway and the leaderboards, are in the game, to be tuned after he has played them: *Caves under the map*, *Next*, *The Underway* and *Leaderboards for the Daily and the Weekly Planet*).**

Waiting: Global War for four players, until the owner has played the two-player one.

**Menus**
- Custom Game has its two steps (*Two steps on one page* in README.md). Open: should Observer's setup get the same two? It keeps its one page for now.
  For the owner: Rival (Versus) and Waves (Horde) share one kept level, so picking one changes the other, as it always did:
  keep them apart? And Reset takes this device's Time of day, Graphics and Weather along with the rest of Advanced (Undo
  brings them back): leave those out?

**Steam**
- Terrafall on Steam, as a desktop app: a goal of the owner's (Dec 27 2026) (*Terrafall on Steam*).

**Skins**
- Custom skins earned by levels and achievements, and premium skins for donors (the owner's idea, Dec 27 2026; for the future) (*Skins*).

**Player icons**
- The medals beside names are in (Dec 29 2026: 16 free, eight of them units; 44 earned, six of them for Murmur kills and 16 war medals; and the creator's own).
- Friends are in (Dec 29 2026). Left out: an invite button in the multiplayer Contingency lobby (its room code can be shared), a note when a friend comes online, private messages (the owner: no).
- Player cards are in (Dec 29 2026). Later: the battle picture at the top as something to earn or buy, with a few to choose from (an idea, not decided).
- Medals to buy (the owner, Dec 29 2026: "purchasable ones that look nice and cool like people will want, for like $2 a piece or so"). To do first: designs for the owner to pick from; a way to take payments (the game has none), with refunds, tax and the privacy notice; then each goes to the buyer's account as the creator's does (`OWNED` in `relay/src/medals.js`, checked by the server).
- Not on the leaderboards: the privacy notice says only a name, place and time show there.

**Fog of war** (built Dec 29 2026; `FOG` in `js/sim.js`, README)
- Left for later: a destroyed building staying on the map until you look again, and roads and borders as last seen.

**Quick Match and ranked seasons**
- A Quick Match button that finds an opponent by itself, and ranked play with a rating and seasons (the owner, Dec 29 2026: "Save #5 for later if we have enough people"; not started). Wait until enough people are online that nobody sits in a queue: the live player count and the public games list show when.

**The Mandate Array**
- Its rival use for Sovereign alone (the owner's ask): written and benched Dec 18 2026, left off: on his saves it cost Sovereign's armies more than it won; a cheaper rival-side Array or a lock with no Foundry rest next (*The Mandate Array*).

**Rival AI**
- Overlord, a sixth level: benched; v7 (around the Mortar Pits, thinking at 1 s) about even with Warlord on 78 games (*Overlord*).
- Focus fire and the Mortar Pit blind-zone rush on more seeds; the bombers' targets in the bench JSON (*The rival fights smarter*).
- Hold: reload from a garrison next to it, a rival holding a chokepoint (*Hold*).
- Research earlier for the rival (a cheap upgrade first) (*Upgrades*).
- Pressing a lead: a lower storm threshold when the base's guns are light (*Pressing a lead*).
- Rail that carries: a far station by the fields, a factory hub around it, a Depot and Road Train trunk (*The rival's carrying*, *The rival's Alloy and Chips*, *Rail on Long haul*).
- Traffic: asphalt under the surplus gate, a parallel second road made a one-way pair (*The rival's traffic*).
- The Track Layer and far-station crews for the rival (*A forward base planted by rail*).
- Rival terraforming by the owner's rule; ridges across chokes; a cheaper use of the Terraform tab (*Terraforming*, *The rival's think kept light*).
- A Lance answer: strike priorities alone, or a Dome once the Lance has fired (*The Warlord on Long haul*).
- Breaking a sealed line: counters 3 and 4 apart, a Foundry rest tied to a loaded Silo (*The sharper Warlord*).
- Marches sized by what can answer in time (the walk) (*A lean, careful rival*).
- Fuel sized to the carrying on Long haul; far roads paved first by taking a Worker off a building; a hard finish (*A sharper rival*, *Late draws*, *Long late games*).
- Rivals raid each other's guarded railways; the army sent by rail to a forward station (*The Streamliner and rail raids*, *Train cars*).
- A breakout to a Trade Post's ground (*The relentless rival*); idle landed bands pressing on on The Ring (*Rail on Long haul, and a Dropship*).
- Rival Airships, Mooring Masts and Drop Outposts, and cutting a player's lines; rival Express lanes (*Airships and the rival*, *High-speed transit*).
- Rival defenses that aim (*Aiming defenses*); a rival Roadworks (*Road crews*).
- Free-for-all: a passive rival that still trades and builds a Port (*Held for later*).
- Sky islands: guarding crossings, bombing Viaducts, Drop Outposts on the ore mesas; noticing napalmed farms (*Balance decisions*).
- A Salvager rule for Murmur maps (*Balance audit*); a storm beaten once waits for what the base takes; an oil seep kept for a Hollow Deep Core (*The Hollow*, *AI stalemates*).
- 1v1 games update colony 1's units first (*Economy balance audit to-do*).
- Three-way knockouts: the home ring that rarely goes up, the guard at home that finds no army to call (*Knockouts in three-way games*).
- The Murmur: the horde past night 7, the Harrow leading a horde, the hunt in more missions, a Ray fired after dark (*The owner's notes, Nov 21*).

**Units and buildings**
- Titanium, Plate and Machine Parts are live as an early version behind a switch in Custom Game, off (Dec 24 2026): the owner plays it, then the balance
  runs, and last a giant walking war robot (*Titanium, Plate and Machine Parts*).
- Tunneler follow-ups (its time-of-day art, portals and spoil included, is in: Dec 13 2026): a rival Grader to cave tunnels in, re-routing a cut tunnel (*Underground roads and rail*).
- Tunneler, after the owner's playtest (Dec 16 2026): a box drag doesn't take it (a click does, as a Grader); a right-click on your own portal with it selected isn't an order yet; robots surfacing at an exit on enemy land stand there unguarded (*Underground roads and rail*).
- Caves under the map are in, with Link by rail (Dec 23 2026): the Underway far under them too (*The Underway*); a few things to look at after the owner's playtest (*Caves under the map*).
- Rail gun train (*Rail gun train*).
- Army Groups: Escort, a target mix, the main army as a group, whole-group retreat, Raid waypoints (*Army Groups*). The armies' cards at the top right,
  their orders on the map, Defend a front, Push to a line and a push's way drawn by hand are in (Dec 23-24 2026, README *Armies*); what they left open: *Global war and commanders*.
- The naval war: the Destroyer and Coastal Battery are in (Dec 21 2026); next the Diver, Sonar Buoy, Flak Corvette, Monitor, sea mines (*Logistics plan*, *Ships*).
- The air war and the rest of the roster: Interceptor, Radar Station, Transport Helicopter, SAM, Repair Drone, Mine Layer, carrier ship (*Air*, *Round out the military*).
- Veterans follow-ups (ranks are in: Dec 17 2026, `VET`): a rank kept by a recycled robot's parts, Aces named in the log, a rival that sends its Aces first (*Suggestions from the November review*).
- Refits at the next dock (*Upgrades*).
- Airships: a home Mast for several lines, routes of several Masts, hand-flown drops, vehicles aboard (*An Airship deploys a Mooring Mast*, *Airships and the rival*).
- Track Layer: carrying a bridge's cost, a rolling lay; Workers laying track tile by tile (*A forward base planted by rail*, *The Streamliner and rail raids*).
- Building tiers and Deep Bore for gatherers, Automated Harvesters, economy research (*Upgrades for long games*).
- Electricity: power plants, pylons, power lines, a Nuclear Power Plant (*Electricity*, *Power for the megastructures*).
- The Sunlance; the Lift's reserve Command Base (*Megastructures*).
- A Generator that explodes (*Fuel*); Maglev riders and a hand-driven pod; Express flyovers and fencing (*High-speed transit*); interchanges (*Interchanges*).
- The Dam's open rules; the Walking Factory's open rules (*The Dam*, *Three new maps* and *The Walking Factory*).
- Earthworks follow-ups: Breach Bank, Gabion Berm, Slit Trench, the Mole, a wadeable dig, blasting cliffs and landslides (*Terraforming*).
- Clear ground options; a curving ridge (*Clear ground*, *Terraforming stage 5*).
- Radiation: Dome shelter, drifting fallout, decontamination, ruins salvaged (*Radiation*).
- War scars as game state, grass fires, burning wells to cap; Torches burning out tunnels (*The war on the land*, *The Hollow*).

**Maps and modes**
- Chokepoint became two maps, The Narrows and The Vale (Dec 28 2026, the owner's pick of three layouts, with lanes "like a StarCraft map"). Both take 2 vs 2 since the same day. Open: how they feel to
  play. The third layout, the Long Ridge (one range, a pass in its middle and a way around each end), was not picked.
- Boiling Springs biome (*The owner's ideas, filed Nov 19 2026*).
- Map shapes: Terraces, Twin rivers, The Spine, Isthmus, The Thaw (*More map shapes*).
- Orbital platforms, The Ring and Hollowgate extras: more players, layouts, bridges that break, drifting rocks, missions (*Three new maps*); the Hollow for three or four (*The Hollow*).
- War on the ocean floor: The Gray Sound is in the game (Dec 24 2026). Still ideas: rivals that use the caves, vents that erupt, a bigger map for four, Random, the Daily and Weekly Planets and Contingency, the caves under the map there (*War on the ocean floor*).
- Under the Ice: a second underwater map, a dark sea beneath a frozen ceiling that blasts break open. The owner wants it, later (*War on the ocean floor*, at its end).
- An asymmetric Dam (*The Dam*).
- Challenge modifiers: no bridges, no defenses; a map editor; truce and tribute, drafted Dec 12 and on hold (*Suggestions from the November review*).
- Leaderboards: all-time boards, streaks and Mission times; the Daily's and the Weekly's boards are in the game (Dec 26 2026) (*Global leaderboards*).
- Neutral sites (*Neutral sites*).
- Horde on other maps, side by side for more (*Horde*); co-op with Teams, a solo mission unlocking its co-op version, scenarios on other maps (*Co-op scenarios*).
- Team surrender (*Polish rounds 1 to 3*, *The owner's ideas, filed Nov 19 2026*).
- A level for each rival (*Five rival levels*); Fallen allies follow-ups (*Fallen allies*).
- Multiplayer Contingency (CONTINGENCY.md, *Multiplayer*; built Dec 23 2026), left: a short campaign alone.
  Contingency's battle odds use `Math.pow(power, 2.2)` (`contOdds`), which browsers may round apart by a bit: every device works out the year, and one that comes to another result takes the host's copy, so it can stay (`lint-ok`).
- Contingency's special units (CONTINGENCY.md, *Special units*; built Dec 23 2026), left: the losing looks (two a unit, in the scenes in `renderer/b/rob_*.js`) as skins.
- Planet-conquest campaign follow-ups (Contingency: the globe greened or flooded, fleets intercepted) (*Contingency*).
- The Murmur campaign (CAMPAIGN.md); The Arrival (*The Arrival*).

**Economy and logistics**
- A rail-only line (*Missions: follow-ups*).
- Trade: a Port-side Terminal, one shared market, a neutral exchange, contracts (*Trade routes*, *City layout and a siege gun*).
- Routes that weigh traffic as a player's tool (*The rival's traffic*).
- Rail stations: the hose drawn, a station's own busy share (*Rail beside the road*).
- Join the roads past the first split; per-building throughput (*The Economy panel*).
- Workforce: a ladder per Outpost area, a Workers graph, shared presets (*The Workforce panel*).
- Road crews per foothold, Pavers from the Roadworks (*Road crews*).
- Carriers: crawling around a short gap, a memory of enemy patrols, rival roads dearer; a Hauler that passes raiders (*Safe routes*, *Held for later*).
- An ally asking for help (*Commands for an AI teammate*).
- Long-life Cells with a time effect (*Power Tools and Long-life Cells*).
- Claiming roads across the border; arrows and rip-up by the same rule (*A rival's road outside its land*).
- Co-op goods sending beyond the Argos scenario (*Co-op scenarios*).
- Economy audit leftovers: a road cut held under guns; truck, rail and trade payback (*Economy balance audit to-do*).

**Interface**
- (Key rebinding is in: js/keys.js.) Gamepad, translations; subtitles and high-contrast; (colorblind colors are in: js/colorblind.js) team patterns, screen-reader labels (*Polish and quality of life*).
- Multiplayer: pings in a free-for-all (*Polish rounds 1 to 3*).
- Public games: what the last check left (*Public games, left after the last check*).
- Box-select for buildings, Aim on armored trains, "hold for it" (*Aiming defenses*).
- −N popups, one reach outline for a big selection (*Polish rounds 1 to 3*).
- Terrain routes: a Ramp preview, air and sea origins, the walk over Viaducts and Ropeways (*Terrain routes view*).
- An edge marker for an off-screen nuke; greening history in Statistics; Horde's backlog on the top bar (*Nuclear missile*, *Terraforming stage 5*, *Horde*).
- The Murmur's light and landmarks on the minimap; a Sapper under ground hovered (*The Murmur as a real enemy*, *Contingency*).
- The rival doctrines' texts (*Held for later*).
- Game-recording uploads (*Game recordings*).
- Viaduct and Ropeway markings (*High-speed transit*, nicer one-way arrows).
- Lifetime stats (built Dec 17 2026, README *Lifetime stats*), open (a Reset stats button since Dec 17 2026: a reset epoch the merge honors; games played on a device that hadn't heard of a reset yet go with it): signing in to a second account on the same device adds this device's counts to it too, as with records; stats on the end screen ("your 50th win").

**Art and sound**
- Redraw the code-drawn art, items 3 to 10 (*Redraw the code-drawn art*); close-zoom art and WebGL (*Bigger graphics upgrades*).
- Renders for code-drawn pieces: the Refit Works, Signals, Dam, Maw, knocked-out megastructures, the Silo's hatch, scrap and bones (in the sections of each).
- Troop Carrier headlights and a Barracks with its bay (*Troop Carriers*); nicer one-way arrows (*Nicer one-way road arrows*).
- The space maps' look: what is left (*The space maps' look*); Orbital platforms' backdrop (*Three new maps*).
- Long shadows at dusk, the Ring's shadow and ringshine, a per-tile biome blend (*Sunsets per biome*).
- The Walking Factory's lit deck; cave mouths by size (*The Walking Factory*, *Three new maps*).
- Fauna: Bloom creatures, deer and herds reworked, animals pushed out by building, wildlife on shifted land (*Fauna*).
- The Murmur's looks stay as they are in the game (the owner, Dec 22 2026: none of the new ones offered were liked, https://claude.ai/artifact/BLF5dX1Z472M4H4aR9ZYTW); start afresh if it comes up again.
- **The Lantern** (built Dec 30 2026: Horde only, Commander and Warlord; README, Horde). Open: whether it ever comes outside Horde.
- The Murmur's regional variants; the oil seep's bubble; the menu's other planets and horizon (*The Murmur as a real enemy*, *Held for later*).
- Megastructure touches: the Uplink's dish turning, Arrival City's sounds and courtyards (*Megastructures*).
- Sound: the Hollow's ambience (the Murmur's voices are built); ground fires and shockwaves; a Bloom night chorus; voice callouts now and then (*Sounds for the Hollow*, *The war on the land*, *Night sounds*, *Voice*).
- Real art for the Campaigns cards (*The main menu*).

**Story**
- Mission story pass, Research Lab story, the Pathfinder wreck and named places (*Lore expansions*).
- Cutscenes and the ending's glimmer of hope (*Cutscenes*).
- Easter eggs (*Easter eggs*).
- Archives that fill with logs; a narrator in missions; rivals' voices on their own events (*Lore expansions*).
- The somber theme for LORE.md (*Fauna and the living world*).

## The natural land: what is left (Dec 26 2026)

The new look of all twelve regions on land is built and approved (README, *The natural land*; ART_GUIDE.md, *The natural land: how it is drawn and
made*). It settles two older questions: rock no longer stands in squares, and lava, water and rock follow one outline. Open:

- **The landmarks redrawn for it** (Contingency's and the missions') are in. Look at each on its own ground, at noon and at midnight.
- **Pictures of the game** come from one script, `node tools/retake-pictures.js` (it lists them): run it again, a part at a time, whenever the land,
  the roads or the buildings change their look.
- **The Graveyard, The Gray Sound, Under the Ice, The Sunlit Reef, The Geode, The Salt Mirror and Stormhold** keep their own ground, and so do the metal decks of the space maps.
- **`?oldland`** and the old ground, rock, water and deposit pictures stay for now, to compare with. When a new picture can't be fetched its small copy
  stands in (`js/land-small.js`), not the old one, so only `?oldland` and the maps that keep their own ground still need them. Once nobody compares
  anymore, the switch can go, and with it every old picture those maps don't use.
- **The size**: a first visit downloads 24.7 MB (22.7 before), and each region's own pictures are 1.2 to 2.5 MB (0.2 to 1.1 before;
  counted Dec 26 2026, without the 0.25 MB of small copies; ART_GUIDE.md, *The natural land's pictures*). If the land stays soft for long on slow
  lines, make the crags and drifts smaller before anything else.
- **Small faults left** (the last check before the release, Dec 27 2026): a seep beside which a ramp is cut draws back from it only once it is pumped or the
  game is loaded again (`landSeepField` is kept by `sp.sig`, which doesn't know the tiles around the seep: `landSeepShut`); on Argos (seed 10398, Sky islands,
  lower right) a tongue of rock ends in a straight cut; and in the first minute after a big save is loaded, while the map is still being finished, a big fight's frames take about half as long
  again as with the old look (without a graphics card, `landLater`).

## The space maps' look: what is left (Dec 27 2026)

The new look of The Ring, Orbital platforms, The Graveyard and The Void Fleet, with the true Ithaca I behind them, is built and approved by the owner (README, the
maps' own sections; ART_GUIDE.md, *Space: the shared look* and the parts after it). High Relay is on the ground and has the land's look. Open:

- **The size**: about 1.8 MB more art. It loads only on these maps, and of the planet only the hours in use.
- **Orbital platforms' planet on a slow line** comes in some seconds after the map; until then the planet is plain and dark. A small copy, as the land has, would close the gap.
- **The decks have no small copies either**, so a first start on a slow line waits up to 6 seconds under the cover (`LANDR.decks`); on a line slower than that the decks open drawn in code and change over.
- **By night big towns look like clusters of dots**, and **some pale ground in the Rust is about as bright as deck plates**. Both were accepted as they are.
- **The planet doesn't turn**, and its night side shows the towns but not the war on them. Ringfall crosses the sky in code. Nothing asked for yet.
- **The menus' space scenes** can use these maps now.

## Terrafall on Steam (a goal of the owner's, Dec 27 2026; not started)

The owner: "i think steam is a great platform for distribution, perhaps the best one... a goal of ours should be to get it onto steam."

How: the game wrapped as a desktop app (Electron or the like), with its files on the player's computer. That ends the host's download limit
and the long first load, and gives real full screen, saves as files and all the keys. Big battles don't get much faster by it: it's still a
browser engine.

To do when it's picked up:
- A Steam developer account (a fee per game, about $100; check the current terms), a store page with pictures and a trailer, Valve's review.
- Google sign-in, multiplayer, the leaderboards and saves tested inside the app (sign-in by Google may need the player's own browser).
- Versions: multiplayer needs both players on the same one, so the website and Steam must be updated together, or play apart.
- Steam's rules on the Ko-fi link, and on premium skins for donors (see Skins).
- Builds for Windows and Mac, and whether achievements and friends' invitations go through Steam.

## Skins (owner's idea, Dec 27 2026)

**Earned skins are in** (Dec 30 2026, README *Skins*): ten, each unlocked by a medal. The owner turned down Tiger, Murmur Hide,
Bone Hunter and Acid Splash. Premium ones wait for a way to pay. The notes from before:

The owner: "some custom skins for users who surpass certain levels / achievements, and then some premium skins for donors."

Two kinds:
- **Earned:** a player unlocks a skin by passing certain levels or achievements (the list in js/goals.js is a start: Every chapter,
  Survey complete, Perimeter held and so on).
- **Premium:** for people who donate (the Ko-fi page behind Support the game).

Suggestions, for the owner to decide on when it's picked up:
- Looks only, never strength, so that nobody can buy or earn an advantage in multiplayer.
- What a skin covers: robots, buildings, or the whole colony. A set of new pictures for everything is a lot of art and download; a
  paint pattern, trim or emblem over the pictures there are is far cheaper. The looks not chosen for the Contingency's special
  units are already drawn and could be the first skins (Open list, Contingency).
- A side's color must still be plain to see at a glance, whatever the skin.
- Other players should see yours: the choice travels with the lobby, outside the simulation, so games stay in step.
- Where they're kept: with the signed-in account, so they follow the player to another device.
- Donors: today the game doesn't learn who has donated. It needs a way to tie a donation to an account (a code sent to the
  donor, or Ko-fi telling the server), and a line in the privacy notice, which the owner approves first.

## High Relay (built Dec 18 2026)

The owner's pick from the map brainstorm: one tall peak holds the only Uplink, with switchback roads up its sides.
Built as `SHAPE_PRESETS` `summit` (README, High Relay). The owner's calls (Dec 19 2026): **keep all three** of the
built rules: the 8-minute hold (`PEAK.hold`), Uplinks as the map's default Victory, and the Uplink feeding its holder
3 Alloy and 2 Chips a full minute with Capture or Domination (`PEAK.feed`). Still open: the rival's massing for a march
on the fort holding the peak (`AI_PEAK.mass`, High Relay only) might help on the other Uplinks maps (not benched there).

## The Mandate Array (built Dec 17 2026; the rival's own use benched and left off, Dec 18, for Sovereign too)

The owner's idea (Dec 16-17 2026): a giant array that, over a few minutes, overrides a rival colony's command channel and
makes it your ally that you command. His calls: the colony stays yours **while the Array stands and is paid for**, and
breaks free and turns on you when it's destroyed, knocked out or runs out of upkeep; a **continuous cost** both while it
locks and while it holds, growing the longer it holds; you command the held colony's army while its computer runs its
economy; rivals build and use it on hard levels, late. Built as README "The Mandate Array" says. Settled here:
- **Upkeep.** Crystal and Chips from storage (3 + 1 a minute locking, 4 + 2 holding, a quarter more every 5 minutes held,
  up to triple at 40 minutes) on top of 2 Generators burning a Fuel every 30 s each: about 12 Crystal and 6 Chips a minute
  after 40 minutes, a real drain for a strong economy. Warned at 2 minutes of upkeep left; 30 s without it breaks the hold.
- **Victory.** Every rival still in held by you (or your team) for 2 minutes wins (`'mandate'`); 5 minutes when a
  person's colony is among them, so they have time to march to the Array and slip it.
- **A person as the target (the multiplayer rule).** Taking a person's robots away is no fun and no fair fight, so a
  person's colony is only **forced onto the holder's side**: no fighting either way while the hold lasts, but they keep
  every robot and building and their own orders. They break free by standing armed robots within 3 tiles of the Array for
  30 seconds in all (it runs back at half speed while none are there), or as anyone can: destroying it from a third side,
  starving it. Since a held person counts toward the Mandate win, the Array is a real answer to a person who turtles:
  held, they must come out to the Array (allied, nothing there fires on them) within 5 minutes.
- **Counterplay.** Jam it (an armed warbot within 3 tiles), destroy or knock it out, starve it, and Disruptor Towers by
  the Command Base (15% slower each, 45% at most). A freed colony can't be taken again for 5 minutes.
- **The look:** the owner picked A, the Crown Dish (Dec 17 2026), installed with its build stages.
- **The rival's use, benched Dec 18 2026 (left off: `MANDATE.ai` false).** The bench is ready for it: `BENCH_MANDATE=1`
  turns it on in `tools/warlord-bench.js` and `tools/ffa-bench.js`; the turtler counts as a person's colony
  (`P.mnPerson`: it keeps its robots when held) and, held, marches every armed robot to the Array to slip it
  (`mandateSlip`, as a person would); each game's JSON lists the Mandate events (`md`). Asking for 20 Chips in hand, no
  rival ever started one (a Warlord's Foundry takes every Chip as it is made); now it asks for half its Cement and
  Crystal (its site's Alloy and Chips come first, as the Great Uplink's), and with an Array up its Foundry rests while
  the store is under 8 Chips or 16 Crystal (`aiMandateRest`). Even so, on the first 10 games (the turtler on Standard
  3, 5, 7 and Long haul 3, 5, 7; the FFA on Standard 3, 7, Crater 3, The Wheel 3; machine heavily loaded, the rest of
  the set not run) no rival locked onto anyone: most games are decided before 35 minutes (`aiAt`), and in the three that
  ran long (Long haul 5 to 42.5 minutes, Long haul 7 and The Wheel 3 to the cap) it never had the goods and a free site
  at once. Every winner was the same as without it: it added no wins, so it stays off. **Open:** an earlier `aiAt` (25
  minutes) for a Warlord ahead on goods, or a Sovereign-only rival use; then the whole 36-game set and the 3-player FFA. Ideas not built: the held
  colony's buildings answering to the holder too (repair, research), a cheaper short "jam" mode that only freezes a
  colony's army, and the Array's channel cut by a Lance shot through the beam.
- **Sovereign alone, Dec 18 2026 (the owner's ask; written, benched, left off: `MANDATE.ai` `''`, `'sovereign'` turns it
  on).** `aiMandate` for a Sovereign: from 25 minutes, once its army is ahead of its target's (12 at least,
  `aiMandateAhead`), its rival as the target (`rivalOf`: the land leader in a free-for-all), the site by its Command Base
  away from its rival, its Generators, then 2 Pulse Turrets; it locks on with 6 armed warbots within 14 tiles and the
  upkeep in store, and a foe jamming it calls its spare army to the Array (`aiMandateGuard`). Benches (machine heavily
  loaded, a handful of games): the Warlord bench at Sovereign (turtler Long haul 13, fortress Standard 7, sealed Long
  haul 3) is won by Sovereign in 9 to 13 minutes, before the Array opens, as without it. The 3-Sovereign FFA (Standard
  3, The Wheel 3, 60 minutes): sites from 26 minutes, none finished before the game ended (minute 32 and 34 to 37), the
  same winner as without. The owner's saves played on 30 minutes at Sovereign (his colony a Warden that never strikes
  first and marches to the Array to slip a hold): without the Array, Dec 17 (from minute 43) the two Sovereigns ended
  at 100 and 50 warbots and his colony at 4 warbots and 41 buildings; with it, first try (the Foundry resting only for
  the upkeep), every site was given up half built by `aiBreakout` (behind on army) and they ended at 80 and 38 (his 6
  and 49); with the site's Chips first (the Foundry resting for them), 23 and 15 (his 36 and 86); with that only while
  ahead, one Array was up at minute 65, locked onto him at 68, held him from 71.6 and was slipped at 72.9, but the two
  ended at 33 and 21 (his 8 and 76). Dec 16 (from minute 34): sites only from minute 60, none finished; 29, 39 and 41
  against 26, 31 and 49 without. Every version left Sovereign weaker in the long games it is for, so it stays off.
  **Open:** an Array that costs a rival no Chips (its Foundry never rests), or one started only when far ahead (twice
  the target's army) so the lock lands while the lead holds.

## The rules for the rival and its bench

The owner's standing rules (kept verbatim where they were given):
- The Warlord must be tough and efficient, **fair, smarter, no bonuses** (`MAX_BOTS` stays 90; Mortar Pits hit
  buildings only when aimed) (the owner, Dec 7 2026).
- **Mortar Pits don't target towers** (they shell robots; only a Mortar Pit aimed by hand hits a building) (the owner's corrections, Dec 6 2026).
- Draws are scored as the owner settled: a rival loss turned draw is better, a rival win turned draw worse, totals as
  wins and half the draws (`show` prints it), and a counter that adds draws without adding wins doesn't ship (Dec 7
  2026).
- The rule to ship (Overlord): more wins than Warlord, not just more draws, and by more than noise (3 wins or more on 36
  games).
- **Every step must be used well by the rival AI**, checked with AI-vs-AI games, not just built (the owner's
  logistics plan, Nov 28 2026).
- The bench's turtler plays on its level's sites (4 at Warlord) (owner, Dec 10 2026; `BENCH_TURTLER_SITES=2` brings
  back the old limit to compare). The bench's noise: a game in three flips between near-identical rivals, so a change
  is real when the Foundry moves 4 points or more, or the wins by more than 3, the same way.
- The rival orders no Grader (the owner's call of Dec 6 2026), and the Break Ramp sortie stays as modest as it is.
- **In a free-for-all rivals pick who they fight evenly or at random**, never the weakest first, a person or not: "No it
  should just be even or random" (the owner, Dec 23 2026; built as turns, *Fair turns in a free-for-all*).

## Sovereign, a sixth level given advantages, Dec 17 2026 (built; the owner's calls)

The owner beats every Warlord by turtling and wins the long game, and asked for a top level that simply gets advantages,
labeled as such. First call: more income only, ramping (+25% to +100% by 40 minutes), with a fair anti-turtle plan.
Then, from the turtle analysis of their own Dec 16 and 17 games (scratchpad `turtle-analysis/report.md`: income alone
can't help, the 90-robot limit and 45 to 50 civilians cap a rival's army near 40, its attacks of 4 to 13 lose about
15 to 1, while one wave of about twice the defenders takes any fort), army bonuses on top. What shipped (README, under
the rival levels; `SOVEREIGN`, `aiSovereign`, `AI_SOV`): the income ramp, a robot limit of 140, army robots built twice
as fast for 0.6 of the parts, its army 1.25 times as tough and hard-hitting growing to 1.5 by 30 minutes; and its own
fair rules: one wave of 1.6 times what a defended target takes or none, Uplink jams of twice the defenders or none,
civilians held to 45 (40 from 20 minutes), a second Bot Foundry, a second band at the far side whenever it marches,
Missiles at Repair Stations, Keeps and Barracks first, every Sovereign after the land leader in a free-for-all, and
against a turtle Outposts to the free fields and Mortar Pits pushed up just outside the guns' reach, aimed at them.
- *Income alone* (the first version): on Long haul 5 at 18 minutes the rival had made 1,965 goods to a Warlord's 1,478
  (+33%), but its army was no bigger (24 against 33): its Foundry waited on Chips, its Taps stood full for want of
  hauling, and the army it wants is a schedule capped near 30 to 45, so more goods sat idle. Not enough on its own,
  as the analysis said.
- *Bench (the 18-game set at jitter 0, Sovereign against the Warlord opponents, BENCH_LEVEL=sovereign; the opponent
  stays a Warlord with no bonuses, BENCH_OPP_LEVEL):* **18 / 0 / 0**: turtler 12/0/0, sealed 3/0/0, fortress 3/0/0, every
  game won in 8 to 26 minutes (median 11). Long haul 13, which Warlord lost at every jitter, fell at minute 13. Warlord on the same set (Dec 14, 72 games): turtler
  16/19/13, sealed 7/2/3, fortress 8/1/3.
- *The owner's saves* (played on 30 minutes at Sovereign, their colony run by the computer as a Warden that never strikes
  first, the Uplink win off): on Dec 17 (from minute 43) the
  Sovereign Warden's army went from 7 to 100, the owner's from 22 to 2 to 5, and his buildings from 68 to 53; on Dec 16
  (from minute 34) his army went from 32 to 1 to 11 while his 44 buildings held at 42 to 49. Neither colony fell in the
  30 minutes: from those positions (he had a 2-to-1 lead and the Uplinks) the rivals still spent much of their army on
  one another (the Dec 16 Warden lost a quarter of its buildings to them). Warlord on the same saves, per the analysis:
  he lost no buildings and 6 warbots in 20 minutes.
- **Nothing went into Warlord:** the fair rules were not benched on Warlord alone (a 72-game set was out of reach this
  session), so by the rule they stay Sovereign's. **Open:** bench `aiSovereign`'s fair rules alone at Warlord (a
  `BENCH_LEVEL=warlord` run with them switched on), and whether Sovereign is too strong early (it wins the bench games in
  9 to 15 minutes, before a turtle is built): the owner's call whether its army bonuses should start lower and ramp.

## Hold, and the Barracks squad that stood at its door (built Dec 11 2026)

Hold (Shift+H) and a person's squad keeping to its bulk on the march are in the game (README). **Open questions:**
should a held robot leave its tile to reload when a garrison with Ammo is next to it? Should the rival ever hold a chokepoint this way (not now: the owner said no change to
the rival)?

## Caves under the map (owner's idea, Dec 22 2026; the first version built Dec 23)

**Built** (README, *Caves under the map*; How to play, *Caves under the map*; the mission *Hollow Ground*), as extra rows below the surface's own in the
same grid, and by the owner's calls: caves under each map, natural openings rare, the Tunneler finds the sealed ones, you mine and build there as on the
surface, one switch between the views, and rivals that settle none but attack yours once they know of them, by the ways anyone can walk in.

**Moveable Command Base (the owner, Dec 29 2026; built, off by default).** For a game fought from below: the base goes down into a cave once a game. Left for
later: the strongest rivals dig their own way down to it, and the switch in multiplayer.

**The looks: answered (the owner, Dec 23 2026).** All three stay, by biome: layered sandstone under the dry maps, pale limestone under the green and snowy
ones, black stone and crystal under the Bloom, the volcanic lands and Argos (the table is in ART_GUIDE.md, Batch 73).

**Settled while building:**
- What a colony knows of a cave it noticed itself: traffic in or out within a robot's or building's 14 tiles, the drilling, or a robot of its own inside. The same for people and rivals.
- Natural openings show to everyone from the start; on maps smaller than Huge only about a third of the games have any.
- None on the Graveyard and the Void Fleet (no ground), in Horde, the co-op scenarios or Contingency's battles. Three Mesas at Small with three colonies has too little room and gets none.
- A cave's land is its own: holding it claims nothing above and counts for no share of the map or territory.

**To look at after the owner has played it:** how rich the caves are (2.5 times a field on Abundant, at every Resources setting) against the dig it takes; whether the first one lies near enough;
whether the warnings come too often; a rival that would dig for a cave itself (today none does).

**Something only the Underway has (asked for by the owner, Dec 31 2026; the first is built, the others wait for their pick):**
- *Harrow Core*: **built as the Earthshaker** (Dec 31 2026; README, "The Harrow's core and the Earthshaker"). To look at after the owner has played it: its strength, its four minutes. Rivals go after cores since Dec 31 2026 (README); they don't dig down or hunt the Harrow themselves.
- *Resonance crystal*: a new deposit by the mound, a few tiles a map, mined with a Crystal Tap. It upgrades guns and robots for the rest of the game. Mining it raises the hum twice as fast.
- *A vanguard's vault*: a sealed door in the far wall, opened by a Tunneler in some minutes, with one old war machine inside. First come, first served.
- *Hum Lure*: a device made of the Underway's crystal that sends the Murmur at a rival's base for a night.

**Next (the owner's picks, Dec 22 2026), in this order:**
- **Cave hubs: built, rules and screen (Dec 23 2026).** README, *Cave hubs*; How to play and the guide, *Caves under the map*; the last goal of *Hollow Ground*. **Link by rail** (L) on a Rail Station's panel and on a cave's own, the plan on both levels
  with price and time, a card while it is built, linked and cut-off caves marked on the map and the minimap, supply lines drawn below ground.
  - *The screen's calls, the owner's to change:* caves go by a number (CAVE 3) and no names; a place is planned as soon as the button is pressed, so one more click (Link) is enough: a broken link first, then a front out of supply, then the nearest; the names of your own land show below ground while you choose; Stop on the Tunneler calls its link off; a click on a cave's name opens its panel (the floor is left for buildings and robots); the view goes to the caves' level by itself;
    Call off asks once more; the card takes the top left and shows three links at most in full.
  - *Open:* whether caves should have names (the setting has a tone for it: LORE.md). One click for all the caves of a group.
    A list of all links in one panel, if there are ever many. Not tried on a touch screen.
  - *Calls made while building, the owner's to change:* goods short don't stop the order, it builds as they come; the link is done, and leaves the list, once its first train runs; one that breaks later isn't repaired by itself, the same order repairs it; the first train is part of the price;
    no Missile or bomb reaches a tunnel from cave to cave (a Grader's Cave in does); a Tunneler can put a lost portal up again from inside.
  - *To look at after he has played it:* a new cave station goes where it is nearest the mines there and the spot clicked, not where the most Ore is; the train only starts for home with 10 Ore, so the first takes two to four minutes, and up to nine with one Worker who goes up to charge (the cave's panel now says so and names the Fuel Station); Workers trapped in a sealed cave have no charger. On an Immense map the order for a far natural opening costs one step of about 140 ms, nearly all of it the ordinary track planner run twice over the long way on the surface.
- **The deep** is built: see *The Underway* below.
- Offered with these and not picked: listening posts that hear digging from far off, charges set in your own tunnel.

## Titanium, Plate and Machine Parts (the owner, Dec 23 2026; live behind a switch since Dec 24 2026, off by default)

**Built** (README, *Titanium: Plate and Machine Parts*; How to play and the guide, *Titanium*; the look: ART_GUIDE.md, Batches
74 to 77). They asked for a further level of goods, as in Anno. A rare metal on every map type, few and rich
and far from the bases, becomes armor for warbots or lets mines and factories run with no Worker. There is never enough for both.

**The owner's calls (Dec 23 2026):**
- The metal is **Titanium** (Nickel was the first idea), an ordinary deposit on every map type, not a crater that comes down.
- **Without Titanium there is no armor**: no recipe for Plate from home goods alone.
- **Machine Parts are in.** Fittings and a Fitting Shop, which finished Outposts, are out: something for the economy instead.
- The five names: Titanium, Plate, Plate Mill, Machine Parts, Machine Shop (LORE.md has them).
- A big war machine at the top comes last, if the rest is fun.

**Settled while planning, theirs to change:**
- A side's own spot is one deposit and so one Mine: enough for Plate or for Machine Parts, not both. A spot in the middle has two: the prize.
- At most 12 buildings run on Machine Parts. The Bot Foundry never does: with no Workers left nothing could make one.
- Warbots on guard in forts wear no Plate, so it helps whoever attacks. A commander never waits for it.
- None of the three goods is for sale or a gift, and the Resources setting doesn't touch the deposits.
- The switch is called Titanium. In the code it is `advanced`, for Advanced is already a page of Custom Game.
- High on a far Plate Mill or Machine Shop brings it Haulers too, though its box holds only two batches of Titanium or one: without that,
  High changed nothing there. 40 tiles out, 10 minutes, one truck: 54 Plate for 45, 24 Machine Parts for 18; with three trucks no difference to speak of.

**It is live as an early version (the owner's word, Dec 24 2026: "put it on main and i will play it tonight"). Before it could be on by default, in this order:**
1. **The owner plays it.** Do they notice when the Plate is gone, their own or a rival's? Do Machine Parts matter before 90 robots? They
   were not meant to: they free places for warbots late in a game.
2. **The pictures**: all picked and in the game (ART_GUIDE.md, Batches 74 to 77).
3. **Balance runs**, each beside a fresh main on the same seeds. Every number is a first guess (`TITANIUM`, `PLATE`, `PARTS` in `js/defs.js`). What must hold:
   - Against the fort of the siege bench, 20 robots in Plate win 3 to 9 of 12, and 16 win 2 at most. If not: Plate 5 or 8 instead of 6.
   - 20 in Plate beat 20 bare in at least 9 of 12.
   - **The choice**, at the robot limit: 25 in Plate against 31 bare (the places Machine Parts free), each side wins 35 to 65 in 100. If Machine
     Parts win more: 10 buildings at most, then 8. If Plate wins more: 3 Titanium a batch.
   - A colony with its own spot and one Mine in the middle beats one with only its own in 70 of 100 at most. If more: 10 buildings, then a smaller middle.
   - The rival with it on wins no fewer games than with it off, and the leader of a free-for-all is no further ahead at 45 minutes.
   - With the Mine lost at the robot limit, no building stands empty for more than 3 minutes while Workers are left in reserve.
   Measured Dec 25 2026 (nothing changed on it before the owner has said how the armor felt):
   - *The fort*: 20 in Plate won 12 of 12 under a commander, 16 won 9, 20 bare won 8, 16 bare 3. Above the limits, but this fort (7 guns, 7 robots outside)
     falls to bare robots too. On one that 20 bare can't take (7 guns, 14 outside, 4 in Bunkers, no new robots, under a commander): 20 in Plate 8 of 12, 16 none,
     30 bare 10. Use that one from now on. If the owner finds armor too strong: Plate 6 to 5.
   - *In the open*: 20 in Plate beat 20 bare in 44 of 48 (four mixed armies, both ways around).
   - *The choice*: 25 in Plate against 31 bare is 50 to 50 in 100. But on the owner's own two saves Machine Parts freed 6, 8, 9 and 9 places, not 6: against
     32 Plate won 15 of 40, against 34 only 10. If Machine Parts are always the better pick: 10 buildings at most instead of 12.
   - *The rival* with it on won 20, with it off 18 (19 planets, both sides); armor was worn in 11 of those 38 games.
   - *The Mine lost*: no building stood empty while Workers were in reserve, in 4 runs of 4 on those saves.
   - Not measured: one Mine in the middle against none, and the leader of a free-for-all.
4. **The Mission** *Titanium* is in the list, after *Motor Pool*.
5. Co-op. (The Global War has its spots since Dec 25 2026.)

**Open:**
- **Rivals and Machine Parts.** Rivals are to use Plate (Commander and up) but no Machine Parts at first: they are short of Chips, not of
  Workers. That helps a person a little, late in a game.
- **Rivals' Plate comes late.** In 16 games between computer sides (Commander and Warlord, 17 to 36 minutes long, Dec 24 2026) half the
  sides made any, the first of it 15 to 29 minutes in. A third of their marches after 20:00 left before their side had one Plate; from 6
  minutes after the first, 9 marches of 11 were half in it. Tried and left out: asking for the Mill as soon as the Mine is a site. The first
  Plate came about a minute sooner (9 sides: 6 sooner, 2 the same, 1 later), but no more marches were half in it (6 of 23 against 7 of 24).
  Repaired Dec 25 2026, all of it plain faults: a rival tore down its own half-paid Mill after 7 minutes when any good stood at zero (one
  game: no Plate at all in 36 minutes); the Mine's site stood last in line for its goods, or found no place among the sites; the Mill's box was
  full and no Hauler came for it (one game: 4 minutes); a bare robot was sent to a Bunker's or an empty store's Plate again and again; Plate
  went to a Rail Station near the Command Base, where nobody can put it on (one game: 9 minutes).
  **It did not make their Plate come sooner or oftener.** 44 games of each code, 88 sides: worn by 22 sides before and 20 after, by 20:00 by 8
  of 46 and 5 of 48 still playing. The Mine comes a little sooner, but the Mill's site then takes longer (done within 5 minutes: 84% before,
  62% after). What takes the time now: that site waits behind the Foundry for Alloy and Chips. That stays, or their early strength would pay
  for it.
  **Nor stronger, as far as 92 games can tell.** At Warlord, each planet from both sides: 25 to 31 over 28 planets, and once main and the last repairs
  (Fuel for an empty Fuel Station before a full Mill, Plate past the Rail Station) were in, 19.5 to 16.5 over 18 others (5 to the new code, 3
  to the old, 10 even; 3 draws of 36). Together 44.5 to 47.5, so even. Plate was worn by 17 sides of 36 with either code, at 22:40 and 23:20
  on average. In the first 28 planets the new army was 2 robots smaller at 21:00, in the other 18 it was as big. More games would have to show a gain.
- **A rival's Mill site with less than half its Alloy in** is still called off after 7 minutes when a good stands at zero (2 of 88 sides; one, on a Huge
  planet, had no Mill by 27:00). Kept longer it would hold one of the places for sites; not tried.
- **A rival's Mill site its robots can't walk to, though a road reaches it,** holds its Alloy (6 at most) and a place for sites for 20 minutes, not 7. Staged only, never seen in a game.
- **What Titanium costs a big game** (Dec 25 2026; processor time of a step, 235 robots, 150 to 175 buildings, four colonies that all use
  it, the least of 4 or 8 runs; against the same save with it off): minute 20 8.1% before, 4.0% now; minute 40 8.8% before, 6.1% now. With one person and
  three rivals 9.3% and 7.0% before, 3.4% and none now. Measured again by someone else: 3.5%, 4.8%, 2.5% and none; the mean of the four 2.5%, down from 7.6%.
  The aim was 3%, so it is still missed when four people use it. Its own code is about 1.3% now; most of the rest is
  more robots under way at a time (minute 40: 137 for 124): fetching Plate, carrying Titanium, and paving, by Workers whose building runs by itself.
- **Plate goes to a Command Base or Depot however far** when no train serves the store beside the Mill: 66 tiles out, 4 Haulers spend 20 of 60 minutes on
  it (10 before); over a Ferry line 13.5 (3.3 before), and a Container Ship there gets none. Before, it lay in that store. A limit, or as it is: their call.
- **Six factories on High starve the Foundry and the guns** when Haulers are few (2 of them, boxes kept full by hand, no stock limit: 21 warbots for 48 in 12
  minutes; three factories 42; with 6 Haulers no loss). At most half the Haulers for it, as for far factories on High, would repair it; not tried.
- **A store with a good switched off and a supply order for the same good** is filled and emptied for ever (279 trips in 5 minutes). Any good, Titanium on or off.
- **The Global War** has its spots since Dec 25 2026 (README, *In the Global War*). Three games between Warlords with it on, up to 40 minutes: all
  six sides started a Mine at their own spot, five of them by 24:00 and the sixth at 29:20; four finished it (13:00 to 30:40) and dug. Ash and steam
  cost both sides theirs: a Destroyer shot one unfinished Mine from the sea, and the other was given up, its road over ground its Workers wouldn't
  pave with five enemy warbots by it. Two sides wore Plate (16:10 and 36:10). On The Long Sea both waited for a Mill's 8 Cement: one had it at
  39:00, the other never had more than 5 at once. Nobody went for the three spots between or overseas: rivals only ever go for their own
  (`aiTiSpot`), so those are a person's to take. (On 9 of 84 planets with the neck of land the Delta's could take the one on Palm Keys for its own, once a
  road went over the channel, and end up with none; repaired the same day.) Three games are too few to say which landing gains by it. A step takes as long as with the switch off
  (the first 15 minutes of two of these games, five at a time: 4.1, 5.6 and 7.4 ms with it, 4.1, 5.7 and 7.4 without).
- **The Global War, an ocean apart: the west can walk to the three rich spots** (70 to 200 tiles, over the neck at Tallpine), the east needs ships. Told in How to play, not weighed in the choice of spots; games would have to show whether it is an edge.
- **The Global War, the road to one's own spot:** the walks are even, the Cement isn't (27% apart on average, 3 times as much at most, 230 maps). Evening that out too needs a search for the cheapest road for each pair of spots; not tried.
- **A march that can't get there** (seen Dec 25 2026 in one of those games, in code Titanium doesn't touch): a rival sent 30 warbots at an Outpost on
  Palm Keys, an island, on foot. Its choice of a target goes by `S.zone`, which counts any ferry line as a way across, whoever runs it; their searches
  for a way failed one after the other (3 or 4 a step), and a step went from 11 to 33 ms in the game's last five minutes. `walkZones()` would tell. Not
  repaired here: that would change games without Titanium too.
- **The Gray Sound** has none either. Every factory there stands under a Pressure Dome, whose glass has room for a few; two more would change what fits.
- **Caves under the map** hold none. A cave with some would be a reason to dig; it would also be a spot nobody sees.
- **Contingency, co-op and Horde** leave it out. Contingency pays Crystal for strike sites already, and could pay Titanium.
- **On for everyone?** On by default, off by default, or on only in Versus: their call once they have played it. With it off, nothing changes for anybody.

**Deposits cut to a third (the owner, Dec 31 2026: "the titanium reserves are too high"):** 80 for 240 on the surface, 120 a tile in the Underway. A deposit lasts one
Mine about 45 minutes. The balance runs above were made with 240. Open: whether that is rare enough; `TITANIUM` and `UC.titan` hold the numbers.

**The last step, the giant walking war robot: in the game as the Ironback** (Dec 30 2026; README, "The Ironback"). The owner: "powerful as a late game unit
but not overpowered, and costs titanium of course". Open: it needs Titanium, so there is none in Horde, where most Harrows are; rivals don't climb with theirs;
the numbers come from fights in the open, so watch it against forts and in long games.

## War on the ocean floor (owner's idea, Dec 23 2026; the owner said yes to all of it; built Dec 23-24 2026)

A battle at the bottom of the ocean, on a custom map of its own like the space ones (The Ring, Orbital platforms): some
units redesigned for it, underwater domes to build in, and whatever else the sea floor suggests. The caves are in, and the
owner moved it ahead of the air war (Dec 23 2026).

**Built:** the map, the domes and the flood, sea caves, submarines, the Torpedo Turret, currents, the squid, hiding kelp, hot vents
and rivals that play it, with two missions (Under Glass, The Gray Sound). The rules as they are now: README, *The Gray Sound*, and How
to play. Where the game differs from the plan below:
- A Torpedo Turret has armor 28 and does 7 damage every 4.8 s, three torpedoes to an Ammo: two that cover the same side stop three
  Pikes, and one doesn't (`tools/ocean-test.js subs`).
- Mortar shells do reach into a sea cave. Torpedoes don't.
- A Thermal Plant by a vent makes factories within 3 tiles work a third faster, as everywhere.
- The squid comes in Colony free play too (the plan had none in a peaceful game); not in the mission Under Glass.
- Each trench's squid keeps its own 4 minutes, so the two can come closer together than that. Only the submarine's own side fires at one.

**Still an idea:**
- Rivals that put factories in the sea caves. (From Commander up they do hide a party in the kelp.)
- Vents that erupt.
- More players: a bigger map for four.
- Random, the Daily and Weekly Planets and Contingency, once rivals play it well enough.
- The caves under the map (*Caves under the map*): left out here by the owner's call, "no level below on this map".
- Hiding, tidied: a hidden robot's battery still drains on enemy land, it still counts for who holds a base, and robots under a
  Commander don't hold their fire.

**The owner's calls (Dec 23 2026):**
- **Production buildings stand under a dome or in a sea cave**, never on the open floor.
- **A dome that is cracked floods at once:** the producing buildings under it are damaged and go offline. They aren't
  lost: once another dome is built over them, they can be repaired.
- **The Command Base is sealed:** it keeps working when its own dome breaks.
- **The regular robots, waterproofed:** the same ones with a look of their own down there.
- **No planes under water: submarines take their place,** as spacecraft do in space.
- **Two players, for now;** a bigger one for four could follow.
- **No level below on this map:** no deep, no tunnels under it, only ordinary sea caves.
- **Stealth patches of kelp:** a few special patches that hide the robots in them from the enemy. Ordinary kelp is for
  Fiber and hides nothing. Both are Lantern Kelp: the ordinary glows, and a stealth patch is taller, thicker and dark, its
  lanterns out. A robot moving in it makes a few of them flicker.
- **The looks** (picked from three each, https://claude.ai/artifact/R3abtYyfWWMBLKw6sa1fxT): the dome **A, Geodesic**; the
  waterproofed robots **B, Dry Suit**; the attack sub **B, Pike**, which the cargo sub and the troop sub follow; the kelp
  **C, Lantern Kelp**; the sharks **B, Lantern Hunter**; the giant squid **A, Red Giant**; the fish
  **mostly A, Silver and Blue, with some of B, Lantern Dark** among them, as the more realistic mix; and, picked on Dec 24,
  the Sub Pen **A, Slipway**, the Torpedo Turret **A, Twin Tube**, the Cargo Sub **B, Barge** and the Troop Sub **C, Sledge**. All are in
  the game (ART_GUIDE.md, The Gray Sound); the models are kept, all three looks of each: `renderer/b/pdome.js`, `rob_deep.js`, `attacksub.js`, `kelp.js`,
  `sea_fish.js`, `sea_shark.js` and `sea_squid.js`, with the sea laid over them by `renderer/post/ocean/`
  (`renderer/tools/render_ocean.sh`).
- **Animals live down there:** fish, a few sharks, and a giant squid or two.
- **The giant squid attacks a submarine occasionally,** and can sink it if nobody comes to help. The rest of the animals
  are to look at.

**The rules and the layout, as the owner said yes to them (Dec 23 2026).** The page with the labeled map:
https://claude.ai/artifact/BpSKPgfGAnmK7vzqK8Quou. Four reviewers went over a first draft; their finds are worked in.
- **The map, The Gray Sound** (the southern sea already in LORE.md): Medium 48x72 and Large 60x92, one half the other turned
  half a turn. A shelf at each end with a base; two trenches 6 to 7 tiles wide (about 10 at the ends) from edge to edge; the
  Middle Ground between them with nearly four times the Ore near each base. Each trench has two stone bridges, 5 and 3 tiles
  wide, that can't be broken, carry a road from the start and take nothing else; a Viaduct works at today's price.
- **Sea caves:** the big one in the middle (52 floor tiles, about ten factories, a mouth 3 wide to each side) and a small one 13
  tiles from each base (17 tiles, about four factories, one mouth 2 wide; an Outpost claims it). Nothing cracks one and
  no torpedo or shell reaches in; robots walk in. Walls and Gates can shut a mouth; no gun on a cave floor.
- **Domes:** the Command Base starts with one (4 tiles from middle to glass, strength 160, about a dozen factories). An Outpost
  brings none. A Pressure Dome is built for 16 Stone in 25 s: 3.2 tiles, strength 120, on your own land or free land near
  your buildings, over open floor only, a tile clear of bridges, cave mouths and hiding kelp, never over another dome.
  Whole glass keeps enemy robots out and stops every shot, in or out. One full attack: 8 Warbots, 3 Torches or 3 Pikes for the
  starting dome, 6, 2 or 2 for a built one. Repaired with Cement until it breaks.
- **When it breaks:** every factory under it stops, loses half its strength and keeps its goods; torpedoes can't finish one off,
  robots that walk in can. The same dome, same size and strength, goes back up for 8 Stone in 15 s, but not while an enemy robot is
  inside the ring. Then Workers repair each factory: 10 s, no goods, one button for all. (At 2 Stone each, the Cement Works ate the
  Stone the others waited for.) A built dome's middle is a one-tile Airlock that survives the break; without it, 16 Stone again.
  Taking your own dome down floods what is under it and gives nothing back.
- **Must be dry:** Cement Works, Smelter, Chip Fab, Bot Foundry, Ammo Plant, Asphalt Plant, Refinery, Research Lab, Refit Works,
  Generator. **Out on the floor:** mines, Quarries, Crystal Taps, Oil Pumps, Harvesters, Grove Planters (without them Fiber runs
  out in minutes), Bio Farms, Depots, Fuel Tanks, Fuel and Repair Stations, Roadworks, Barracks, Outposts, Thermal Plants. **Never
  under glass:** guns, Bunkers, Keeps, Walls, Gates, Sub Pens, Rail Stations, track. Roads and pipes pass under the glass.
  **Not here:** planes, airships, spacecraft, ships, Flak, missiles, megastructures, Tunnelers and the underground, Ropeways,
  Maglev, Mass Drivers, Graders and terraforming, Trade Posts, Uplinks.
- **Submarines**, from a Sub Pen (2x2, 8 Cement 4 Alloy 2 Chips, two berths), at half the spacecraft's speed: cargo sub (4 and 4,
  10 goods, a Drop Outpost), troop sub (5 and 5, 6 robots, open floor only), Pike (12 and 12; six torpedoes, range 4.5, 12 off a
  dome, 9 off a sub or building, 5 off a robot; 1 Ammo each and 20 s to load; sent at a target it fires at nothing else).
  Torpedo turret: 4 Cement 3 Alloy, range 7, strength 18, 9 damage every 1.4 s, uses Ammo.
- **Engines off:** no Fuel burnt, no firing; guns and subs lose it after 5 s unless within 2 tiles; people still see it. A current
  (3 tiles wide, up the left edge and down the right) carries only a sub in that state, about 1.5 tiles a second.
- **The squid:** one a trench, about one crossing in 15 with the engines on (over a bridge counts), never in the first 8 minutes or
  twice in 4, the same odds for both. About 4 s of warning that starts before the sub reaches the trench, or a straight crossing
  is over first. A held Pike lasts 14 s, a cargo sub 18, a troop sub 28; 30 damage from anyone drives it off. It can't be killed.
- **Hiding kelp:** four patches, one by each side's narrow bridge and two on the Middle Ground; they can't be cut. A robot standing
  still in one isn't drawn for the enemy or targeted, and holds its fire until an enemy walks up to it or it is ordered. Moving
  makes lanterns flicker, firing shows it for 3 s, an enemy within a tile finds it. There is no fog of war in the game, so this is
  the first way to hide above ground.
- **Robots:** today's numbers. A Torch is a cutter (1.6 times against domes, as against forts); an Arc Caster's arc jumps 2.6 tiles.
- **Hot vents:** two by the big cave; a Thermal Plant beside one needs no Fuel. No eruptions at first. Always dark, no weather, no
  planetary events; the Ring's small pieces still fall. No Murmur logged there at first (never "none live there").
- **Rivals:** the dome back first, then repair, with 8 Stone kept aside; attack subs together from Colonist up, at the side no torpedo
  turret covers; engines off at the squid's warning. Settler builds no attack subs, but its Warbots do break glass, or it could never
  win. Blind to hidden robots. No ambushes of their own and no factories in caves at first.
- **Where it is played:** a rival, two online, Colony, Observer; Capture or Domination. Not in Random, the Daily or Weekly Planet or
  Contingency until rivals play it well. Two new missions.
- **Lore, with the owner's yes** (now in LORE.md, *The garden now*): "The Accord counted the sea floor as claimable land, so the Carriers drop Command Bases there too.
  The Pathfinder let Earth's fish and kelp go in every sea it charted, but it never sounded the trenches. What went down there has
  had seventy years in the dark. The kelp has learned to glow, and some of the animals have grown very large. No vanguard has them
  on file, so no order says to spare them."
- **Tried so far:** rivals against each other on this layout with rough stand-in domes, five pairings of 35 minutes: 3 ended with no
  glass, 3 with a starting dome of 160, 1 with 240. Subs, squid, currents and hiding untried.
- **The layout in numbers** (u across, v down, 0 to 1, one half; the other is it turned half a turn): base v .14 from its edge;
  trench center v .668, half-width .044 of the height, .072 at the ends (u under .15 or over .89); bridges u .27 (5) and .80 (3);
  big cave (.5, .5), 5.2 by 2.8 tiles; home cave (.825, .915), 2.5 by 1.9; vent (.375, .565); hiding kelp (.66, .755) and
  (.205, .485).
- **How:** files of its own (`js/ocean*.js`), and checks in the shared ones that do nothing on other maps. A flooded factory is the
  game's own Pause, locked. The glass is one round Wall to route-finding. The map goes at the end of the presets, so old saves stay as
  they are.
- **The animals to look at:** fish scatter from guns and engines and gather round lamps, sharks circle the wrecks. The silver shoals
  and big blue fish swim anywhere; the lantern fish keep to the dark along the trenches. The game never reads them.

**The hard part:** rivals that guard their own domes, crack yours, and build a new one over what they lost.

**Under the Ice (the owner picked it from three, Dec 26 2026: "let's do under the ice later on", then "Do your recs for all" to the plan page,
https://claude.ai/artifact/8ifaQYsATkAqa3VgezMnRj; built the same day).** The rules as they are now: README, *Under the Ice*, and How to play.
Still open:
- **Animals:** done, Dec 26 2026. The owner's picks of three looks each: the Ringed Seal and the Moon Lantern (ART_GUIDE.md, Under the Ice: the animals).
- **What the practice games showed** (rival against rival, 24 to 26 minutes, Medium, one game each): a wall is opened in every game, a plate falls in most, and none ended
  by minute 26. Commander shoots the ice least. A person's games would have to show whether the ice should fall sooner.
- Rivals that lure an army under cracked ice, or cut kelp faster under a hole.
- Random, the Daily and Weekly Planets, Contingency and four players: as for The Gray Sound.

**Six more places for a map (Dec 26 2026, after the owner asked for other locales as striking as the undersea maps: "All sound good. Let's do giant forest first after this", after Under the Ice. The first is built; for the rest a plan to look at comes before building).**
Each is dark or lit from within, with one big thing that changes how you fight. All numbers are open.
- **The Giant Forest** (the owner's pick, first of the six). Trees far taller than any building, glowing plants on a dark floor.
  Treetops hide what stands under them from the other side. A tree cut or shot down falls the way it was hit: it crushes what is under it, blocks a
  road, or bridges a ravine. Fire goes from tree to tree. Felled ground is open to the sky, so guns and planes see it.
  **Built, Dec 26 2026** ("Do great redwood", to the plan page, https://claude.ai/artifact/X8NsVvWHyMQRG9zRftyDZi). The rules as they are now: README, *The Giant
  Forest*, and How to play. Changed after practice games: cutting takes 20 s (two Torches 10), not 12, and a building takes the full 35 only where the trunk
  itself lands: with the plan's numbers one tree crushed six or seven buildings. Still open: rivals that hide a whole army for a big attack, more than one
  mission, four players, Random, the Daily and Weekly Planets, Contingency.
- **The Geode.** The inside of a hollow crystal. Beams of light bounce off its walls; a building in a beam works faster, and turning or breaking a
  crystal sends the beam elsewhere. A big crystal shatters when hit enough and sets off those beside it. Crystal is everywhere, Ore is scarce.
  **Built, Dec 26 2026** ("Yeah do amethyst", to the plan page, https://claude.ai/artifact/98N2gXQ6Ki6m4zWQ5U6jTV). The rules as they are now: README, *The
  Geode*, and How to play. The numbers are the plan's. Its animals are in too, Dec 26 2026: the owner's picks of three looks each
  (https://claude.ai/artifact/4bgaLMi9JPquinEB1msPF6), **A, Silk Moth** and **A, Glass Crab**. Still open: four players, Random, the Daily and Weekly Planets, Contingency.
- **Emerald Caldera.** In the game since December 31, 2026: README, *Emerald Caldera*, and How to play. Left for later: rivals that build Thermal Plants
  on the rim, and a scene of it behind the main menu.
- **The Salt Mirror.** A white salt flat under an inch of water that reflects the sky and the Ring. Nothing to hide behind. Every robot leaves a
  trail that anyone can follow back to where it came from. The crust breaks under heavy traffic, so roads and spread-out armies matter.
  **Built, Dec 26 2026** ("Do sky mirror, and your recs for the rest", to the plan page, https://claude.ai/artifact/Sb9r3nWVZ4PiGVgvWkzefr). The rules as they are
  now: README, *The Salt Mirror*, and How to play. The numbers are the plan's. The main rule: a rival's robots more than 8 tiles from all of yours are hidden,
  and their trails are not. Its two animals are in too ("do salt flamingo
  and salt shrimp", from https://claude.ai/artifact/RNot4Ec1qrZrHJFvma6bKw): flamingos that fly up when any robot comes near, even a hidden one, and shrimp in
  the brine. Still open: four players, Random, the Daily and Weekly Planets, Contingency.
- **The Storm Deck.** Platforms high in thunderclouds, joined by bridges. Lightning strikes tall buildings: a rod near by turns it into power, and
  without one it knocks them out for a while. Cloud banks drift across on a course you can see, and hide what is in them.
- **Stormhold** (the owner's idea, Dec 27 2026; built Dec 28 and 29, look A, Slate Storm): README, *Stormhold*, and How to play. Plan page: https://claude.ai/artifact/CE9yAucqsN77PoYQRRyNb4.
- **Blackrock** (the owner's idea, Dec 30 2026; built, look A, White Vein): README, *Blackrock*, and How to play. Plan page: https://claude.ai/artifact/9SrHiV5CfLiugzEJDEQU75. Saved for later: darkness that matters (robots and buildings see only where there is light), gas pockets a dig can open, old vaults to find.
- **Lights on every land unit**, at night and underground, as the Tunneler has (the owner, Dec 31 2026).
  Open: seabirds and a whale (the owner picks their looks).
- **The Sunlit Reef** (from the first three undersea ideas; built Dec 30 2026, look A, Coral Garden: "Do your recs for all. Do coral garden look"): README, *The Sunlit Reef*, and
  How to play. Plan page: https://claude.ai/artifact/8CwuZZEkVEDVXas891yJyc. The owner asked for "lots of pretty sea life on this one, make it a work of art": it is only drawn, never part of a rule.
- **The Smoker Ridge** (from the same three). A chain of vents down the middle of a black sea floor. They erupt in turn, with a warning, and leave rich
  Ore where they did. Factories beside one work faster until it goes off.

## Underground roads and rail: a Tunneler drill unit (owner's idea, Dec 10 2026; designed and built Dec 12)

**Built Dec 12 2026** as the owner's spec (README, "The Tunneler and tunnels"; How to play, The Tunneler and tunnels).
Where it differs from the spec, and why:
- **Cost:** 12 rounds of parts, 12 Alloy and 12 Chips (24 goods, as costly as asked), not 24 Alloy and 8 Chips: the Bot
  Foundry takes one Alloy and one Chip a round for every robot, and a per-kind mix would change its supply for all.
- **Your robots** moved from U to Shift+B, for the Underground view on U (every plain letter was taken).
- **Cave-ins:** a caved-in stretch shuts the tunnel until a Tunneler bores it out again (Bore, then a portal: from either
  end); nothing else reopens it. A Cave in may be planned on a tunnel tile or within 4 tiles of a drilling mark you heard.
- **Old Sap Heads** keep working in old saves but aren't turned into tunnels (they dig and break out as before).
- **The rival** guards where it hears drilling (its forts' guard, as for a raid) but caves nothing in: it has no Grader
  (the owner's call of Dec 6). Its raid strike is a plain attack sent once the raid tunnel opens; its marches take a
  tunnel only when findPath finds it shorter.
- **Art:** day art only (no morning, evening or night re-lights yet: ART_GUIDE Batch 53).
- **The owner's playtest (Dec 16 2026):** the Tunneler sat on the exit portal after breaking into an enemy base and took
  no orders (a click opened it, never selected it, and it stood on the portal's tile); Lay road did nothing (the portal
  panel's buttons were redrawn unbound a quarter-second after it opened, and the job came last in dispatch). Fixed: a
  click selects it, it comes up beside the portal and drives through tunnels like any robot, on enemy land it drives
  back to the entrance by itself, Back through tunnel on its panel; Lay road binds, goes out with the building sites and
  shows its progress (panel and map). Open: box selection, a right-click on a portal as "go through", guarding a
  raid's exit.
- **The rival on the Warlord bench** (the 18 games: turtler 12, fortress 3, sealed 3; main 90a20d21 against each
  version; R / T / d over the 18, score = wins + half the draws):
  - *main:* 7 / 9 / 2, **8**.
  - *v1* (Tunneler from 18 min, its army at 60% of its want, supply lines for a way round 1.7 times the straight line):
    stopped after 1 game; Standard 3 a draw, not main's win (army at 30 down 9).
  - *v3* (from 25 min, army 80%): 9 games, only Standard 3 and Long haul 9 bored; R to d and T to d.
  - *v4* (army 60%, ordered only with a tunnel in hand, the whole tunnel's Fuel first; up to 3 supply tunnels):
    Standard 3 bored three and drew; *v5* (one supply line) and *v6* (a way round twice the line) lost it to the turtler.
  - *v7, shipped* (supply lines only where the way on foot runs under a foe's guns, and raids): **7 / 9 / 2, 8**, every
    winner as main's: no tunnel was bored in the 18 (none of their supply routes ran under guns, the raid's army was
    never there). Standard 3 (main's win at 70 minutes) flipped with any tunnel at all: at 18 games one rule's worth is
    smaller than a game in three flipping, so the detour supply line waits for a bigger set. `node
    tools/tunneler-ai-test.js` turns the detour (1.7) and a lighter raid army on to run the machinery through whole games.
  - **Open:** the detour supply line and earlier raids on the bigger set (36 games, two jitters).
- **Open:** a rival Grader for cave-ins; re-routing or branching a cut tunnel; tunnels for allies; the night art.


**The owner's calls (Dec 12 2026):** a slow Tunneler from the Bot Foundry digs about 20 s a tile through soil, 35 s
through rock or under water, 1 Fuel a tile, no length limit; robots walk through, Workers lay road or rail inside;
portals on the surface are the weak points (shot down, or a stretch caved in by Graders, heavy bombs or Missiles);
the side being dug under hears it ("Drilling detected under your land", within 6 tiles of its buildings); it **replaces
the Sap Head** (old saves keep their saps); the rival tunnels for supply and for raids. The view: a faint dashed line
and lit portals in the normal view, and an **Underground view** toggle (U) that fades the surface to a gray third and
lights the tunnels. **Art: option A, "Auger"** (a squat armored tank on wide treads with a conical spiral auger, deck
hopper and belt; a round bore with a concrete road; a steel ring collar in a concrete headwall with sodium lights),
from the concepts canvas https://claude.ai/artifact/SesDTo2qrsmPX7ary9FFck; its scenes are renderer/b/tunneler.js
(`?v=a`), portal.js and spoil.js (portals still to render facing east and west).


The owner's idea: roads and rail lines underground, where towers and bombers can't hit them. A Tunneler, a drill
unit, digs underground passages in a line; units move through them, and builders lay road or track in them.

**What's there already:** the Sap Head (`BDEFS.saphead`, `SAP` in js/defs.js) digs a sap along a planned route (up to
30 tiles, under ground, roads, buildings and Walls) and opens an exit at the end. Ground robots then go through it as
if it were a road, unseen and untouchable while under (`u.under`, `aloft`: towers, bombers and trains already skip them).
Roads and track through rocky crags are already tunnels (`RAIL_TUNNEL_COST`), and Graders' Cave in collapses Murmur tunnels.

**What it would add:**
1. **The Tunneler:** a slow, costly vehicle from the Bot Foundry. Drive it to a start point and order it to bore a line;
   it's exposed at the entrance while it digs. It replaces the fixed Sap Head as the way to dig, or sits alongside it.
2. **Road and track in tunnels:** Workers lay road or rail in a dug tunnel; Haulers, trucks and trains use it like any
   road or line, safe from fire along that stretch.
3. **The ends are the weak points:** entrances and exits stand on the surface, where they can be shot down or caved in.
4. **The rival uses it on the same terms,** and learns to defend tunnel mouths and attack the player's.

**The hard parts:** a clear underground look on the map (a dashed or darkened corridor) without clutter; an
underground layer for roads and track, so a tunnel can run under a surface road without the two joining; balance
(cost, dig speed, the exposed ends) so forward supply doesn't get too safe.

**Size and order:** medium to large, like the Airship Mast drop. Proposed after the current rival combat work and
before an Overlord difficulty level, since the rival has to understand tunnels too.

## Overlord, a sixth level, Dec 11-12 2026 (benched; not shipped: it did not beat Warlord)

The owner's ask: a level above Warlord, since they beat two Warlords at once. It had to be **fair**: Warlord's mult 1.6
and 12 goods, no more; nothing a player hasn't got; stronger only by its decisions (`think`, `maxSites`, `grace`,
`threshold`, army growth, and rules of its own). The work is on branch `overlord` (one commit): the level in
`DIFFICULTY`, the pickers (Custom Game, Observer, the pause menu, Contingency), Records, an achievement ("Position not
held"), the docs; Missions and Horde stop at Warlord (`MISSION_DIFFS`, `hordeLevelOn`: an Overlord pick plays Warlord
waves). Its bench tools are there too: `BENCH_LEVEL=overlord` and `BENCH_OPP_LEVEL` (each colony thinks at its own
level: the bench sets `S.difficulty` for each colony's think, and its think time), so an Overlord can play a Warlord
head to head. The turtler, sealed and fortress opponents stay Warlords.

Five versions on the 18 games of Warlord's latest result (the 12 of the table above plus the turtler on seeds 5, 9,
13; R the rival wins, T its opponent, d a draw at 75 minutes, · not run; score = wins + half the draws). The Warlord column is
today's main: its 12 turtler games, run again with the new bench tools, came out game for game as before (4/7/1), so
the tools change nothing for a Warlord.
- *v1:* think 0.5 s, 6 sites, grace 80 s, the army growing at 2.0 a minute (not `mult`, which is also the work rate:
  a separate `army` knob).
- *v2:* think 0.5 s and 6 sites only. *v3:* grace 80 s and army 2.0 only (think 1 s, 4 sites).
- *v4:* think 0.5 s only. *v5:* v4, and its marches go around the foe's Mortar Pits (the owner's saves: their shells on
  the rival's marches were its biggest loss): a march (an army robot not fighting) pays `MORTAR_COST` = 12 more for
  each tile a foe's Mortar Pit reaches, on top of `COVER_COST` (4) for any gun (`mortarMap` from `updateDanger`,
  `o.mortar` in `routeOpts`, `findPath`).
- *v6 (Dec 11, branch `overlord-v6`, on main of that night with the one-way roads and co-op scenarios):* v5, but round
  the Mortar Pits only on the way: a pit whose reach comes within `MORTAR_NEAR` = 4 tiles of the march's goal guards the
  target and costs nothing (`mortarRoute`, a map for each goal, from the pits `updateDanger` lists). About 110 of 150
  of the rival's losses in the owner's saves came from Mortar Pits along its marches, not at the target.

| Game | Warlord | v1 | v2 | v3 | v4 | v5 | v6 |
|---|---|---|---|---|---|---|---|
| fort LH 11 | R | R | · | · | · | d | R |
| fort LH 3 | R | R | · | · | · | R | R |
| fort LH 7 | R | R | · | · | · | T | d |
| seal LH 11 | R | d | · | · | · | T | T |
| seal LH 3 | d | R | · | · | · | R | R |
| seal LH 7 | T | T | · | · | · | T | T |
| turt LH 3 | R | d | d | R | T | R | T |
| turt LH 5 | d | d | d | d | d | T | T |
| turt LH 7 | T | T | d | T | T | R | d |
| turt LH 9 | T | T | d | R | R | R | R |
| turt LH 11 | T | d | d | T | T | d | d |
| turt LH 13 | T | d | T | T | T | T | T |
| turt Std 3 | R | T | T | T | T | T | T |
| turt Std 5 | T | T | T | T | R | T | T |
| turt Std 7 | R | R | T | T | R | R | R |
| turt Std 9 | T | T | d | d | T | d | T |
| turt Std 11 | R | d | d | T | R | R | T |
| turt Std 13 | T | T | T | R | R | R | R |
| **turtler, 12: R / T / d, score** | 4/7/1, **4.5** | 1/6/5, **3.5** | 0/5/7, **3.5** | 3/7/2, **4** | 5/6/1, **5.5** | 6/4/2, **7** | 3/7/2, **4** |
| **all 18** | 8/8/2, **9** | 5/7/6, **8** | | | | 8/7/3, **9.5** | 6/9/3, **7.5** |

Head to head (v1 against a Warlord, the second-rival opponent, Steward against Steward, seeds 3, 7, 11 on both maps,
then the levels swapped for the other side of the map): the Overlord won 7, the Warlord 4, one draw (as colony 2: 5
of 6; as colony 1: 2, with 3 lost and a draw).

What came of it:
- Faster thinking and more sites (v1, v2) beat a Warlord head to head but did worse against the turtler: more of its
  games ended in draws, its economy behind the turtler's (goods made by 20 minutes 1408 against 1627), its Foundry
  short of Chips a third of the time. Earlier, bigger pressure alone (v3) changed little.
- Thinking twice as often alone (v4) was a win better against the turtler (5.5 against 4.5): inside the noise.
- Going around the Mortar Pits (v5) did best against the turtler, 6/4/2 against 4/7/1 (Long haul 7 and 9 to wins), but
  worse against the forward fortress (a clump of Mortar Pits around a Barracks, R R R to d R T) and the sealed line (R d T
  to T R T). Over the 18 games: 8 wins, as Warlord's, and a draw more (9.5 against 9). By the score rule (no draws
  added without wins) it does not beat Warlord, so the level was not shipped: harder in name only would be worse than
  none.
- **Open:** v5 against the fortress loses its marches' way: with the guns clumped around the base, going around them
  leaves the band out longer. Around the Mortar Pits only on the way, not at the target, is the next try, then a
  head-to-head of v5 and the 18 games again.
- Only on the way (v6) did repair the fortress (d R T to R R d) but lost most of what v5 had won against the turtler
  (6/4/2 to 3/7/2: Long haul 3, Standard 11 to losses, Long haul 7 to a draw, Standard 9 back to a loss): 6/9/3,
  **7.5**, under Warlord's 9 and v5's 9.5, so not shipped (no head-to-head run). The turtler games it changed have
  few Mortar Pits near the marches' goals, so most of that swing is the bench's noise (and main moved under it), which
  is the real finding: at 18 games, one rule's worth is smaller than a game in three flipping.
- *The bigger set (Dec 11, on main d22b7f47):* the same 18 games at two jitters (`BENCH_JITTER` 0 and 1: the rival's
  first think a step late, nothing else), 36 games for each, all four built on that main and run with the same bench
  tools (`BENCH_LEVEL`, `BENCH_OPP_LEVEL=warlord`; the turtler, sealed and fortress opponents Warlords). Warlord is main
  as it is; v1 here is think 0.5 s alone (the list's v4: v5 without the Mortar Pit routing); v5 the `overlord` branch;
  v6 the `overlord-v6` branch. Jitter 0 came out game for game as the table above for Warlord, v5 and v6 (8/8/2,
  8/7/3, 6/9/3; v1 as v4 against the turtler, 5/6/1), so main's moves since changed nothing here;
  the jitter 1 games are new.

  | Game | Warlord | v1 | v5 | v6 | v7 |
  |---|---|---|---|---|---|
  | turt LH 3 j0 | R | T | R | T | R |
  | turt LH 5 j0 | d | d | T | T | R |
  | turt LH 7 j0 | T | T | R | d | T |
  | turt LH 9 j0 | T | R | R | R | T |
  | turt LH 11 j0 | T | T | d | d | d |
  | turt LH 13 j0 | T | T | T | T | T |
  | turt Std 3 j0 | R | T | T | T | d |
  | turt Std 5 j0 | T | R | T | T | R |
  | turt Std 7 j0 | R | R | R | R | R |
  | turt Std 9 j0 | T | T | d | T | d |
  | turt Std 11 j0 | R | R | R | T | d |
  | turt Std 13 j0 | T | R | R | R | T |
  | seal LH 3 j0 | d | T | R | R | R |
  | seal LH 7 j0 | T | T | T | T | T |
  | seal LH 11 j0 | R | T | T | T | R |
  | fort LH 3 j0 | R | T | R | R | R |
  | fort LH 7 j0 | R | T | T | d | R |
  | fort LH 11 j0 | R | d | d | R | R |
  | turt LH 3 j1 | T | R | R | R | d |
  | turt LH 5 j1 | d | d | d | d | d |
  | turt LH 7 j1 | T | d | d | d | T |
  | turt LH 9 j1 | T | T | d | T | T |
  | turt LH 11 j1 | d | T | T | T | T |
  | turt LH 13 j1 | T | T | T | T | T |
  | turt Std 3 j1 | T | T | T | T | T |
  | turt Std 5 j1 | T | R | R | R | T |
  | turt Std 7 j1 | R | R | R | R | R |
  | turt Std 9 j1 | d | T | T | T | d |
  | turt Std 11 j1 | T | T | T | T | T |
  | turt Std 13 j1 | d | T | T | T | R |
  | seal LH 3 j1 | R | R | R | R | R |
  | seal LH 7 j1 | d | d | R | R | T |
  | seal LH 11 j1 | R | d | T | d | R |
  | fort LH 3 j1 | R | R | R | R | R |
  | fort LH 7 j1 | d | d | R | d | d |
  | fort LH 11 j1 | R | d | d | d | R |
  | **turtle** | 5/14/5, **7.5** | 8/13/3, **9.5** | 9/10/5, **11.5** | 6/14/4, **8** | 6/11/7, **9.5** |
  | **sealed** | 3/1/2, **4** | 1/3/2, **2** | 3/3/0, **3** | 3/2/1, **3.5** | 4/2/0, **4** |
  | **fortress** | 5/0/1, **5.5** | 1/2/3, **2.5** | 3/1/2, **4** | 3/0/3, **4.5** | 5/0/1, **5.5** |
  | **jitter 0** | 8/8/2, **9** | 5/11/2, **6** | 8/7/3, **9.5** | 6/9/3, **7.5** | 9/5/4, **11** |
  | **jitter 1** | 5/7/6, **8** | 5/7/6, **8** | 7/7/4, **9** | 6/7/5, **8.5** | 6/8/4, **8** |
  | **all (36/36/36/36/36)** | 13/15/8, **17** | 10/18/8, **14** | 15/14/7, **18.5** | 12/16/8, **16** | 15/13/8, **19** |

  The rule to ship: more wins than Warlord, not just more draws, and by more than noise (3 wins or more on 36 games).
  None does. v5 is best, 15/14/7 (**18.5**) against Warlord's 13/15/8 (**17**): two wins more, under the bar, all of
  them against the turtler (9 wins to 5), while it does worse against the sealed line and the forward fortress (6 wins
  to 8). Think 0.5 s alone (v1, **14**) is worse than Warlord, mostly against the sealed line and the fortress (2 wins to
  8); v6 (**16**) is between. So the Mortar Pit routing is worth about 5 wins over thinking faster alone, but thinking
  twice as often costs about as much against the walled-in opponents, and the sum is not a clear step over Warlord.
  Not shipped; no head-to-head run (none qualified).
- **Open:** why faster thinking loses to the sealed line and the fortress (v1 there: 2/5/5 against Warlord's 8/1/3),
  perhaps more, smaller attacks spent on the guns; a v5 that thinks at 1 s (Mortar Pit routing alone) is the next try.
- *v7 (Dec 12, the table's last column):* that try, v5 with Warlord's think of 1 s (the Mortar Pit routing alone, on the
  same main, the same 36 games and bench tools; Warlord's results reused, as main's sim had not changed). 15/13/8,
  **19**: the best score yet, but two wins over Warlord's 13 with the same 8 draws, under the 3-win bar, so not shipped
  and no head-to-head run. Thinking at 1 s gave back what v5 lost against the walled-in opponents (sealed 4/2/0,
  fortress 5/0/1, Warlord's own 5/0/1 there; 9 wins to Warlord's 8 on the two), but kept little of v5's gain against the
  turtler (6/11/7 against Warlord's 5/14/5 and v5's 9/10/5: fewer losses, more draws). By jitter 9/5/4 (**11**) and
  6/8/4 (**8**) against Warlord's 9 and 8. 25 of its 36 games ended as Warlord's (10 of them to the same minute: no
  Mortar Pit on those marches), so the routing moves about one game in three and nets two wins (four games to wins,
  two wins to draws). It is the right direction and nearly free, but at this bench's size not a clear step; a bigger
  set (more seeds, a third jitter) would be needed before calling Overlord harder than Warlord.
- *v7 on 78 games (Dec 12):* the bigger set, 26 games at jitters 0, 1 and 2: the turtler on seeds 3, 5, 7, 9, 11, 13,
  17 and 21 on Standard and Long haul (21 for 15: the bench's `SEEDS` skips 15 and 19), sealed and fortress on Long
  haul seeds 3, 5, 7, 9 and 11; the 36 earlier games reused, Warlord at d22b7f47, v7 at 3fbf0d9a (`ov3-v7`), both with
  3fbf0d9a's bench tool. (Main gained The Spine, ally truck runs and a test fix while it ran; none touches these games.)

  | Set | Warlord | v7 |
  |---|---|---|
  | turtler (48) | 13/24/11, **18.5** | 15/23/10, **20** |
  | sealed (15) | 10/2/3, **11.5** | 12/2/1, **12.5** |
  | fortress (15) | 13/0/2, **14** | 11/1/3, **12.5** |
  | jitter 0 / 1 / 2 | 15.5 / 13.5 / 15 | 18 / 13.5 / 13.5 |
  | **all 78** | **36/26/16, 44** | **38/26/14, 45** |

  Two wins more than Warlord with two draws fewer, under the 7-win bar (3 in 36, scaled): **not shipped**, no
  head-to-head run. The 36-game lead came from jitter 0 alone; jitter 2 went to Warlord (15 to 13.5), and the fortress
  favors Warlord. 24 games ended the same way to the same minute. The Mortar Pit routing is about even with Warlord;
  Overlord stays benched (branches `ov3-v7`, `overlord`, `overlord-v6`). Results: the session scratchpad `ov3/res-big`.

## The rival fights smarter, Dec 10-11 2026 (six ideas tried one at a time; field repairs shipped)

Each idea alone against main (e42f1fff) on 12 games (the turtler `s3,7,11` both maps, sealed and fortress `s3,7,11/lh`;
branches `fight/*`). R / T / d, score: main 5/5/2, **6**.
- *1, field repairs* (`aiMend`): 8/3/1, **8.5**; on 6 more turtler games 0.5 against main's 2.5; over 18 games 8/8/2
  **9** against 6/7/5 **8.5**. **Shipped on the rule; it wants watching** (the owner's games are the real test).
- *2, focus fire* (`aiFocus`, `fight/focus`): the next target the gun firing on the band worth most: 6/4/2, **7**. One
  win more; with 1 and 3 together 4/7/1, so not shipped with 1. Worth another look on more seeds.
- *3, Mortar Pit blind zone* (`aiMortarRush`, `fight/mortar`): run inside a Pit's 3 tiles: 6/5/1, **6.5**; rarely fires.
- *4, far raids* (`aiFarSpots`): 4/6/2, **5**: bands sent far out were missed at home. Dropped (Skirmisher-only bands
  not tried).
- *5, Silos forward* (`aiSiloForward`): 5/4/3, **6.5**; the rival seldom has a Silo. Not shipped.
- *6, bombers on forward positions* (`aiBombFwd`, `aiFlakOn`): 6/5/1, **6.5**; even over 15 games. Not shipped
  (`BENCH_FORT_FLAK=1`, shipped, adds two Flak to the fortress).
- The owner's saves (v-1229): the rival's hurt warbots die 0 to 3 s after falling under 35%, mostly to Mortar Pit
  splash on their marches.
- **Open:** focus fire and the blind-zone run on more seeds; the Silo move once a rival keeps Silos; the bombers'
  targets logged in the bench JSON.

## Power Tools and Long-life Cells rebalanced, Dec 10 2026

Power Tools 15% → 10% and Long-life Cells made a Fuel tech (README; docs/upgrades-plan.md Status). Open: a bigger bench
with the Architect and the Salvager (who takes Cells), and whether Cells wants a time effect too (a lower `BATTERY.low`
with it, so robots work longer before going to charge).

## The Steward's losses and the Architect's research, Dec 10 2026

Colony 1 run by the computer was held to 2 building sites (an old menu-backdrop rule); the rule is gone, and the Architect
rests its Foundry for research when merely level (`AI_LAB.aheadBy`). **Decided (owner, Dec 10):** 4 sites from now; new
baselines come first in the next rival work. **Open:** the doctrine games want a re-run with each doctrine on both sides
(the phase 4 doctrine table, with the Steward as a held colony 1, says nothing about doctrines).

## Upgrades (phases 1 to 5 built Dec 10 2026; docs/upgrades-plan.md)

The Upgrades setting (Off / Lab only / Full), the Refit Works and its tiers, the rival's research, refits, container
yards and Long Trains, How to play, the guide and the *Standing Orders* goal are in (README).
- **Owner's call: Versus keeps defaulting to Upgrades Off.** Full stays a pick in Custom Game, Observer and the lobby.
- **Owner's calls (Dec 10):** Road Trains take the Trucks refit (wear a third less, half again the health: 14 → 21). The
  Works' lists hide the Freight Train, Aircraft and Ship refits on maps where a Rail Station, Airfield or Port can't be
  built (`refitShown`; one already done or under way still shows).
- Tried, not shipped: research from what lies in storage when the Foundry may not rest (first research at 14 minutes
  instead of 15 to 46, but the turtler bench lost a game it had drawn: 3 against 3.5); the old "no more than 2 behind"
  rest gate (with the saving fixed it turned won games into draws).
- Bench (phase 4, 18 paired games): Off 16 against Full 15.5; Full adds draws and longer games when both sides refit.

**Open:**
- **Versus on Full by default**: more games first, or look at the draws (two colonies refitting their defenses turns a
  lost game into a stand-off).
- **Research still comes late** for the rival (the first at 14 to 20 minutes, where it does at all): start with a cheap
  upgrade (Rapid Paving) so research matters earlier?
- **Balance:** the tiers' numbers (phases 2 and 3) are untested for balance, and the colony's tiers had no economy and
  logistics measurement on and off.
- **The Works' art:** the Repair Station's bay with a gantry, claw and lamp drawn over it (ART_GUIDE Batch 52); a real
  render from `renderer/` would read better.
- **Refits at the next dock** (the plan's optional "later"): not built; every refit holds for every unit at once.

## An Airship deploys a Mooring Mast (built Dec 10 2026)

Built as the owner asked (README, Airships and Mooring Masts). Open: should a home Mast take several lines (a hub, like a
Maglev Terminal's `MAGLEV.hub`), so one home Mast serves every far base? That would change the rail plan's two-station
view of a line. The rival builds no Masts or Airships; if it ever flies them, a far Drop Outpost of its own
(`AI_SPACE_POST`, the Graveyard's) is where it would.

## Pressing a lead, forts and Missiles, Dec 10 2026 (three tried, none shipped)

From the owner's game g2108 (41 army robots to 26 at 25 minutes, never converted). Each alone against main (e9d8b344) on
the fortress (12 Long haul) and the 18 games; score fortress / 18: main 10.5 / 12. The bench's forward base
(`BENCH_OPP=fortress`) shipped.
- *1, press a lead* (`aiPress`, `rival-experiments/press-lead`): marches as a Warden's push a minute apart with 1.3× the
  army: 10.5 / 12.5, 1 win fewer and 3 draws more. Not shipped. **Next:** lower `strong` (1.5× and 4) to the press's
  lead only when the base's guns are light.
- *2, guns in a clump priced* (`aiClumpWorth`): 10.5 / 12, no winner changed. Not shipped.
- *3, Silos at the foe's guns* (`AI_SILO`): 10 / 8: Missiles fired, but the Alloy went from the army. At the Warlord's
  Alloy a Missile costs more army than it is worth (as the Dec 6 `counter-1to4` try).
- Not tried: rushing a fort inside the Mortar Pits' blind zone spread out (unit micro in the march code).

## One wave, a second look, everyone storms: Dec 22-23 2026 (tried, not shipped)

What a Warlord sends at the turtler's Command Base and when, with no commander (branch `claude/cool-goodall-o43o0f`).
Main (715f4125) on the 24 games: **11.5** (11 wins, 12 losses, 1 draw).
- *One wave* (96eed23e): with 1.25 times the turtler's army and 2 more, a march takes those walking between garrisons too.
  Level with main over the first 15 minutes of 12 maps; from the start it also rushed at minute 3 to 4 with 9 to 11 and
  lost them, so later ones do it from minute 7 on.
- *A second look before going in* (448b87f4): a storm set off a third stronger than the count says, counted again at the
  gate and turned to a weaker fort when short. Stopped at **1.5 of 6** (main 4 of 6 on those maps). It saved its robots,
  led 40 to 18 at minute 14, and never spent the lead: the turtler masses from minute 12 and had 37 at minute 20.
- *Everyone storms* (12817a07): when main would storm, every fit robot goes, off nests, crates and other flags too
  (`aiEvery`); no nest, Trade Post or raid starts till it's over; no storm with a handful; it turns only under 0.8 of the
  count. **12 of 24: 10 wins, 10 losses, 4 draws.** Fewer wins than main and three more draws, so not shipped. It lost
  731 robots in its marches for 801 kills (main 837 for 776).

**What it showed, for the next try:**
- **Correction: a lead at minute 15 tells the winner only for main** (the section below). A version that holds its robots
  back looks well ahead at minute 15 and loses (12.6 "estimated wins" of 18 to main's 8.7, then 1.5 of 6). Count games won
  by then; for the rest, play them out.
- **The count is good.** Every storm that took the base had at least as many robots as `aiTakeNeed` says at the gate (1.08
  times and up), and none with fewer did (about 15 storms).
- **The walk loses the lead.** Home to the enemy's base is 140 to 250 tiles, two and a half to five minutes; the turtler
  builds about 3 robots a minute, so enough setting off is short on arrival. Long haul 17's storm got there with 26% of
  its charge and fought on at half strength.
- **Half its army is on side jobs** when it storms. Long haul 3, minute 13: 17 of 39 went in, killed 6 and had the base's
  clock running, while 11 set off for a Murmur nest.
- **After a won fight it goes back with too few:** Long haul 13, 21 robots to 5, sent 8 and lost them, twice.
- *A rush at minute 5* (one game looked at): 12 robots, three minutes' walk, 14 waiting.
- Its Bot Foundry waits for Alloy 34% of the time and for Chips 30%, works 27% (24 games on main). Of its Alloy in the
  first ten minutes about 85% goes into robots and their Chips already.

## A forward camp, and cutting the turtler off from its Mines, Dec 23 2026 (tried, not shipped)

On top of *everyone storms* above, so the walk no longer eats the lead (branch `claude/cool-goodall-o43o0f`, ac3666f0 to
the commit "a cutting band counts what the enemy builds while it walks").
- *The camp* (`aiCamp`): spare garrison robots gather under a flag by the rival's fort nearest the enemy's Command Base,
  out of its guns' reach, charge there, and marches and storms set off from it.
- *Cutting it off* (`aiCutPick`): with more robots but no storm to be had, a march on an enemy Mine or Crystal Tap from the
  side the fewest guns reach, and on to the next one near. Most of the turtler's Mines stand 10 to 20 tiles from its base
  with no gun over them (15 saves at minute 13).
- *The march's clock* (`aiMarchOver`): a march's 150 s count from its first robot's arrival, not from setting off.

18 maps to minute 20: 3 won to main's 4, level on robots. **Full games stopped at 12 of 24: 5 wins, 7 losses, against
main's 7.5 on the same maps.** It lost 300 robots in its attacks to main's 500, but killed 435 to main's 516.

*The march's clock alone* on main's rival (90 s from its first robot's arrival on most maps, 420 s at most to get there), all
24 games: **9 (8 wins, 14 losses, 2 draws) to main's 11.5.** Fewer marches set off
(121 to 147, 11.4 robots each in both), the ordinary ones lost more (6.6 robots each to 5.9), and all of them together
killed fewer (571 to 759). Letting a march arrive is no help while what it arrives at beats it.

**What it showed:**
- **A camp of 15 to 26 out in the field is a target.** Long haul 3, minute 17: 20 of 26 lost to an army a little bigger.
- Where the Mines did fall it was decisive (Standard 5 from a save: both gone by minute 15, the turtler 18 robots to 6), but
  that is one game; how often a strike brings a Mine down was not counted.
- Once more, fewer losses did not make more wins: a rival that keeps its robots gives the turtler time.
- **It leads and cannot storm.** Long haul 5, minutes 25 to 31: about 34 robots to 12, at a Command Base that takes 32 (three
  Pulse Turrets, two Mortar Pits), with 13 of the 34 in its garrisons and up to 11 fetching crates on low charge.
  `aiWantArmy` stops at `AI_ARMY_MAX` (30) and one for each fort past eight, whatever its lead.

## Everything together: more Haulers, one wave, a missile that is fired, Dec 23 2026 (shipped)

The owner beats every Warlord by turtling, then winning the long game. The Warlord bench, 48 maps:

| maps | the rival before | this one |
|---|---|---|
| the 24 games (before: main 715f4125) | 11 won, 12 lost, 1 drawn: 11.5 | 20 won, 4 lost: 20 |
| 24 maps nothing had been tuned on, seeds 41 to 63 (before: main 833f76ed) | 10 won, 5 lost, 9 drawn: 14.5 | 17 won, 5 lost, 2 drawn: 18 |

Of its 37 wins 24 took the Command Base and 13 were a nuclear missile. Time per step is the same (3.6 and 4.0 ms).
- **It stopped at 6 Haulers.** The Bot Foundry made no more while the army was "behind", and a Warlord's own schedule asks
  for 16 to 25 warbots by minute 2 to 8 with the enemy at 8 to 12, so it nearly always was. On the maps it kept losing it
  made half the turtler's Alloy by minute 10 (Standard 3: 84 to 144; Standard 25: 87 to 201). Openings on 8 maps to
  minute 14, Alloy made by minute 10 and robots at 12: everything else 106 and 55 (three maps), the stop lifted 153 and 73;
  then on all 8 a Hauler for each 0.35 of a building 157 and 73, 0.42 and two spare Workers 169 and 78, 0.5 169 and 77,
  0.6 145 and 73 (six maps: too many). No second Outpost while one goes up before minute 8: no difference.
- *It must not take the Workers' places*: with no other limit it ended a lost game (Standard 5) at 19 Haulers and 20
  Workers for 48 buildings, its Chip Fabs empty two thirds of the time. Now Workers come first below three quarters of the
  places, and Haulers stay inside the civilian limit less 0.9 of the places.
- *The missile finishes stalled games.* No rival had fired one in 48 games: its Silo never had the Uranium (one deposit is 3
  of the 12), and stood 105 to 130 tiles from a base its missile reaches at 40. Built at the front the Silo never got its
  parts; armed at home and moved, it does. **The bench overstates this:** its turtler hardly ever builds a Shield Dome or
  goes for the Silo. A person has three warnings.
- *Openings with extra Fuel Stations from minute 4* cost a tenth of its Alloy by minute 10; from minute 10 they are level.
- *A storm that waits outside for more was worse.* Formed up short of what the base takes, it called every reserve and
  stood until it had enough (never in below 1.0 of the need): on two lost games neither storm went in. In three minutes the
  turtler grew from 13 to 20, or the band was shot up where it stood. Not kept.
- **What still loses:** the turtler's first big push, at minutes 16 to 18 in 4 of the 5 games lost on the new maps and 34 in
  the fifth: 24 to 30 against 16 to 22, of which 4 to 13 stand at home, and 8 to 17 of those are lost. Before it the rival's
  early marches (minutes 7 to 14) go with exactly the number counted, while the need grows on the way (15 to 29 in one). In
  those games 35% of the warbots it loses die in a garrison or walking to one, 11% in the others. Its Bot Foundry still waits
  for Alloy 36 to 47% of the time and works a third of it.
- **Open:** on the owner's Dec 17 free-for-all save it is a little worse (34 and 41 robots made in 8 minutes, the rival
  before it 47 and 38); on the Dec 16 save better (51 and 51 to 49 and 33), and on a game the owner turtled much better (19
  and 16 to 4 and 5). Tunnels are
  still rare: none in the 24 new-map games, one in the rival's before it (a Tunneler takes twelve rounds of the Foundry, so
  it is ordered only while that is affordable).

## Fair turns in a free-for-all, Dec 23 2026 (shipped)

Asked whether both rivals should go for the weakest colony early in a three-way game, the owner said no: "it should just
be even or random". A read of every place a rival chooses a colony, and a log of 18 games, showed it was neither:
- Its *marches* went to `rivalOf`'s pick: the nearest, pulled toward whoever hit it last, an army much bigger than its own
  and, most of all, a colony with almost no army left.
- Its *attacks* (the squads sent every 25 s or so) never asked `rivalOf`: the least-guarded building within reach, anyone's.
  Landings and air bands went for the smallest army outright.

Now each foe has a turn of 8 minutes in a random order (`RIVAL_TURN`, `rivalTurns`, `rivalDraw`), and the attacks, landings,
air bands, bombers and raids go for the one whose turn it is (`aiFaces`). The same 18 Warlord games each way (3 colonies:
Standard, The Wheel, Crater on seeds 3, 7, 11 and 21; 4 colonies: Standard and Crossroads on 3, 7 and 11; an hour each at
most):

| | before | turns |
|---|---|---|
| won outright / to the clock | 17 / 1 | 18 / 0 |
| mean length | 29.5 min | 31.1 min |
| knockouts, share of base assaults that take it | 16, 32% | 21, 44% |
| of unequal foes, time set on the weaker | 45% | 52% |
| attacks on the weaker | 58% | 51% |
| attacks on its rival of the moment | 86% | 93% |
| a computer's most-attacked foe gets (3 colonies) | 69% | 63% |
| two computers on the same third (chance: 75%) | 78% | 64% |
| attacks a minute, all colonies | 0.90 | 0.80 |

- Fewer attacks (a neighbor with a bare Outpost is left alone when it isn't its turn), but they end more colonies.
- 63% is not 50%: in half an hour a colony has three or four turns, and it attacks more in some than in others.
- *Right by a fort of its own* (8 tiles) it attacks whoever's turn it is, or a neighbor could build up at its door for 16
  minutes. Without that rule the attacks on the weaker were 53% and the attacks a minute 0.75: it doesn't pull it back to the weak.
- Tried and taken out again: *a foe it has no way to waits while there is one it can walk to*. The crossing goes up toward
  the rival of the moment (`aiBridge`), so on Sky islands at Settler the colony across the gap never got its turn or its
  bridge (3 of 10 seeds). *A finished nuclear missile keeps its first foe*: on Islands it then never flew, that foe being out of
  reach and the other's Outposts in it. *A Trade Terminal judged against every foe*: on Passenger Town one seat could never have one.
- Left as they were: a colony about to win draws everyone; Sovereign goes for the land leader; The Redoubt's own rule; a
  missile whose foe is out of reach takes the nearest base in reach (`aiNukeFoe`); the Lance goes for what is worth most; a
  breakout goes for the Ore it needs; in Territories the strike on a mast next door takes the cheapest (`ttyAi`), and after
  Keep playing its winner's clock still draws everyone.

## After it: closing ranks, Mines sooner, resting Quarries, bigger bands, Dec 23 2026 (tried on the shipped rival, not shipped)

- *Close ranks.* In the games it still loses, the turtler's push finds 2 to 13 of its warbots at its Command Base and the
  rest one to an Outpost. So, no longer ahead, its idle warbots went to the garrisons nearest its own base, far Outposts
  kept none, and a big force was answered from 40 tiles out instead of 24. On 45 saved games (minutes 11 to 15, played on 8
  minutes): **-0.1 +/- 1.2** against the shipped rival, better in 8, worse in 8. In those minutes it loses 17 warbots a
  game, 10 of them on its own marches and 2 in garrisons, so the garrisons were never where the numbers went.
- *Mines ordered sooner.* From minute 10 to 15 its Smelters wait for Ore 41% of the time, with 1.7 Mines up for 2.8 Smelters.
  Its rule for another Mine (`AI_THIN`: under 4 Ore in store) hardly ever fires, because "in store" counts what lies in
  the Mines' own boxes; and a later Mine, 12 to 35 tiles out, is up one to four minutes after it is ordered, half of that or
  more waiting for its road. Ordered once the Smelters stood waiting: no change over 8 openings (a Mine's site was nearly
  always up already). Ordered while fewer than two Mines have a good field left: 2.4 Mines, **2% more Alloy** by minute 20
  (14.3 a minute, from 14.1), within luck for 8 games, and the Smelters waited as long: the Mines' boxes stood full 23% of
  the time. Carrying is the limit (2 a trip, 6 to 26 tiles), as in the older notes; worth taking up only with something
  that carries more.
- *Quarries and Cement Works rest* while half the Smelters wait for Ore, with 10 Stone or 20 Cement in store. Over the same 8
  openings: **13.8 Alloy a minute, from 14.1**, armies 17 to 24 instead of 20 to 21. In the two Standard games looked at the
  freed time went on Crystal in one and on Fiber and Cement in the other; the Smelters waited for Ore 90 to 100% of the
  time as before (minutes 13 to 18).
- *A bigger band before it sets off* (a storm and a march both 1.3 times what was counted): 24 openings to minute 16, on maps
  of their own. Marches went with 10.0 instead of 7.9 and killed 2.1 for each lost instead of 1.8, but the armies ended level
  (27.1 to 19.5 against 27.0 to 18.2). Not taken to full games.
- **Where Haulers' time goes** (minutes 13 to 18, four games): Cement 10 to 15%, Fiber 6 to 15%, Ore 9 to 15%, Alloy 3 to 16%,
  Crystal 3 to 15%, Stone 6 to 13%, charging 6 to 33%; idle 1 to 6%.
- **Marches trade better than they did**: on the 24 new maps, 2.2 enemy warbots down for each one lost, to 1.5 for the rival
  before. Bands of 20 and more still only trade one for one.

## Ports back sooner on sea maps, Dec 23 2026 (tried, not shipped), and what the sea games show

On Islands seed 5 a Port shelled at minute 12 wasn't replaced in 18 minutes: a Port needs its whole price in store at once,
and the Bot Foundry takes every bar of Alloy as it is made. So a Warlord started a Port or a Coastal Battery with its
Cement in hand and its Alloy still to come, first in line for it (`aiStart`, `aiStarted`: High priority), and a lost Port
no longer waited for a free building site. 36 maps, 12 seeds each (13 to 59), Warlord against the bench's turtler, an hour:

| | shipped | Ports sooner |
|---|---|---|
| Islands | 4 won, 4 lost, 4 drawn: 6 | 3, 5, 4: 5 |
| Lakes | 10, 1, 1: 10.5 | 11, 1, 0: 11 |
| Long Haul: Seas | 1, 0, 11: 6.5 | 1, 2, 9: 5.5 |
| all | 15, 5, 16: **23** | 15, 8, 13: **21.5** |

- It does what it was meant to: of the looks taken every 2 minutes after its first Port, 9 found it with none, from 51; and
  24 Destroyers built, from 18. It doesn't win games: the same 15 won, and three draws became losses. (A first 7 maps: 5.5
  against 5.)
- **Open: Long Haul: Seas is a draw 11 times in 12**, and in five of those not for want of an army: seed 41 stood at 44
  warbots to 3 from minute 32 to the end, seed 23 at 45 to between 4 and 24, seed 53 at 34 to 10, seed 59 at 43 to 5,
  seed 13 at 25 to 11. It made 2 to 9 attacks in those hours and never took the Command Base. (Five tries at it: the next section.)

## Ore to the Smelters, Dec 24 2026 (shipped: 46 v 40 over 48 games)

From minute 15 a Warlord's Smelters waited for Ore about half the time while a third of its Mines stood full. Why:

- With any Freight Truck on the route, Haulers took a long run only to a building with nothing held or coming. One Hauler on its
  way with 2 Ore kept all the others off a Smelter that stood waiting, and rivals have two to four trucks (the bench's turtler 5 or 6).
- Those trucks carried about 3 Ore a trip, not 8. The Mines are 16 to 37 tiles from a Smelter; on the owner's saves 10 to 13.
- Two colonies put seven and nine Mines around one Uranium vein each and dug no Ore for 25 minutes with 2,100 on the map.
- Bio Farms sat on Agribots with Fuel to spare while Grove Planters stood empty, so Fiber ran short.

What went in, for Warlord and up unless it says otherwise (README, *Ore to the Smelters* and *Agribots where they're needed*):
a waiting Smelter served first, a new Ore Mine before the old ones are dug out, no ordinary Mines at Uranium, one farm at a
time lending its Agribot; and **for every colony, a person's too**, a far factory set to High calls Haulers as soon as it runs low.

| | games | before | with it |
|---|---|---|---|
| the first 24 maps | 24 | 19.5 | 23 |
| the 24 newer ones | 24 | 20.5 | 23 |
| all | 48 | 39 won, 7 lost, 2 drawn: **40** | 46, 2, 0: **46** |
| Alloy a minute, minutes 10 to 20 | 31 | 11.9 | 14.7 |
| minutes 20 to 30 | 17 | 8.4 | 11.5 |
| minutes 30 to 40 | 8 | 5.8 | 11.3 |

- **The first version didn't pass: 20.5 v 19.5 on the first 24 maps.** A bug check found eleven faults in it, among them: a gun
  over a Grove Planter shut every Bio Farm; a farm's Agribot was lent and not given back; Smelters stayed on High when the level
  dropped; Mine sites piled up while enemies stood near; the search for a spot took up to 244 ms. Fixing those and adding the
  Haulers' rule is the version above.
- *The Haulers' rule, three ways* (12 saved games, 6 minutes on, 8.9 Alloy a minute without it): never held back +1.4 +/- 0.5; held
  back once two batches are there or coming +1.4 +/- 0.3; the same, and trucks wait for 4 goods, +1.3 +/- 0.4. Only for factories
  set to High it gave most of that and leaves a player's Haulers alone until they ask, so that one went in.
- **Its two faults, found by a second bug check:** three far Smelters on High took all of a small fleet and the factories at home made
  half (now half the Haulers go at most); and a Reactor's box of 3 was full after one Hauler, so the truck with 8 was never
  asked and it made 5 to 20% less (now only where the box holds three batches). `tools/high-haulers-test.js` has both.
- *More Freight Trucks* didn't work: at its civilian limit it scraps or cancels as many as it orders (+0.2 trucks, Alloy level).
  *A Smelter beside a far Mine* doesn't pay on paper: 2 Ore less to carry, 2 Fiber out and 3 Alloy back.
- **Chips next, and four tries that didn't help.** Before this the Bot Foundry waited for Alloy a third of the time or more; now a
  quarter, and for Chips as long. Its Chip Fabs work about 5% of the time: 27% waiting for Crystal that lies ready 22 tiles off, 27%
  with no Worker, 15% resting because there were 8 Chips. On 12 saved games, 5 minutes on (3.3 Chips a minute and 7.3 warbots
  without them, +/- 0.2 and 0.6): a Fab short of what lies ready first, 0 and -0.8; the same, and one without a Worker too, +0.1 and -0.1;
  Fabs that rest at 14 Chips and wake under 8 (8 and 3 now), +0.4 and +0.1; the last two together, +0.5 and -0.3.
- **Where its Alloy goes** (the same saves): a third into Chips, a quarter straight into robots, the rest in small sums (Nuclear Silos 7%,
  repairs 6%, Ammo 5%). Next to nothing is wasted.
- **A Foundry with no orders is saving for a missile** (`aiNukeSaving`, 150 s for the Silo and 150 s for what goes in it): for 39% of
  that rest the parts were in store or on their way already. Going back to work as soon as they are, tried on 12 saves for 7 minutes:
  26 s less rest, but 10.4 warbots made became 9.9 (+/- 0.6) and three Silos stood 30 to 100 s later or not at all (the Foundry
  probably takes parts the Silo was about to get; not checked). Not shipped.
- **What still holds Ore back is the carrying, and two more tries made nothing.** Measured on 10 Warlord colonies, minutes 12 to 16
  (7.8 Ore and 13.0 Alloy a minute), by taking one cause away at a time with unfair test switches, 4 minutes on: Ore carried for
  free +4.3 +/- 1.5 Alloy a minute, all roads asphalt for free +3.5 +/- 0.6, nobody ever charging +3.0 +/- 0.8, Mines that dig six
  times as fast +0.6 +/- 0.5. Free carrying and fast digging together, +8.0 +/- 2.7: more digging pays only once it is carried.
  - *Mines and Crystal Taps beside their veins*: they go up at the edge of their reach, 3.1 tiles from what they dig first, where
    1.2 was free. Building them there gave +5.7 +/- 2.8 robots by minute 16 on 10 maps, then -5.5 +/- 2.7 on 10 new ones: 0 over
    all 20. **A second set of maps, fixed before it is played, caught it.**
  - *Its own asphalt* (an Asphalt Plant and a Roadworks from minute 6): what it cost ate the gain, -2.8 +/- 4.1 Alloy from minute 10
    to 16 and robots level (10 maps). Surfacing only the road from Mine to Smelter is untried.
  - How often a Smelter waits is a poor measure: one eats 12.8 Ore a minute, so three wait often even with plenty. Count Alloy.
- *On The Gray Sound* (4 maps, two Warlords, 14 minutes, before and after): 260 and 279 Alloy (+19 +/- 13), 38 and 39 warbots made. No
  harm there, and no slower.
- **The bench's turtler is too weak now**: 46 of 48 leaves no room for a better rival to show. The tougher test is two full
  Warlords (`BENCH_OPP=rival:balanced`) with the change kept off for colony 0, on the first 24 maps.
- **This economy against the live rival, that way**: 17 (16W 6L 2D), but colony 1's side is the better one: the live rival against
  itself scores 15 (14W 8L 2D) from it. So +2 on 24 maps (5 better, 2 worse), too few to prove anything alone. It does build
  more: 78 warbots a game to its foe's 66, where the live rival against itself makes 56 to 54. Always play both, never read the
  first score by itself. **And the new one against itself scores the same 17** (16W 6L 2D): against another Warlord nothing shows
  yet that it wins more. Its 46 v 40 is against the turtler.

## Tougher turtlers, and where the Warlord still loses, Dec 24 2026

With the new economy the Warlord won 46 of 48 against the bench's turtler, so four harder ones were tried (the live version, 83d2a77a):

| opponent | games | score |
|---|---|---|
| the turtler with the new economy too | 8 | 8 |
| a sealed line of guns (`BENCH_OPP=sealed`) | 8 | 8 |
| a fortress (`BENCH_OPP=fortress`) | 8 | 7 |
| the turtler's economy 1.3 times as fast (`BENCH_TURTLER_X=1.3`) | 24 | 19.5 |
| 1.5 times | 48 | 38 |

- A faster economy is not what makes a turtler hard: 1.5 is no harder than 1.3. It leaves ten points of room, though, so
  `BENCH_TURTLER_X=1.5` on the 48 maps is the set to use now. (Eight games at 1.3 had read 4.5; 24 read 19.5. Eight say nothing.)
- **It leads at minute 10 in the games it loses too.** Won games: 27.6 warbots to 15.3 at minute 10, 27.2 to 19.6 at 15, 30.4 to 21.9 at 20.
  The 16 not won: 24.4 to 16.6, then 29.0 to 26.5, then 24.1 to 25.1. So the lead goes between minutes 10 and 20, and mostly because the
  turtler's army grows, not in one lost battle: only 3 of 9 lost games have the army falling by 10 within 5 minutes while well ahead.
- 349 attacks of 48 games: about two robots killed for each one lost within three minutes of it (close attacks may count some twice).
- **Between two Warlords, Chips decide**: the side with more Chip Fabs won 18 games and lost 3; the winner had 4.4 Chips in hand at minute
  10, the loser 1.3. *A second Chip Fab ordered as soon as Chips run under 2, its site first*: +2.9 +/- 1.7 robots of lead at minute 15 between
  Warlords (22 maps), +1.6 +/- 2.5 against the turtler (16), and no more Chips made by minute 10. Not played in full.
- *Robots on an errand (a crate, repairs, a garrison) turning away from a bigger band*: +0.8 +/- 1.2 on 6 saves, -0.3 +/- 0.2 on 7 more. Nothing.
- *The band that answers a raid counting everyone near, walking together and coming home when outnumbered*: it hardly ever comes up.

## A storm shelled while it forms up, Dec 24 2026 (tried, not shipped: 61 v 57.5 over 72 games)

Both games the new Warlord lost to the plain turtler went the same way: its storm of 37 (and 19) stood at its flag waiting for four in
five to arrive while Mortar Pits shot it to pieces, 31 lost for 11 and 16 for 4 before it ever went in. The change, for Warlord and up:

- *A look under fire:* a storm still forming up, with 3 of it (and one in 8) hit in the last 4 seconds, takes its last look right then with the
  robots that stand together (within 12 tiles of its middle, that within 32 of the flag): enough, and it goes in; too few, and it turns away.
- *A wider count:* what a Command Base takes counts the enemy's armed robots within 25 tiles of it, not 16 (`AI_ANSWER`). Not on sea maps.

| | games | live | with it |
|---|---|---|---|
| turtler at 1.5 times | 48 | 37 won, 9 lost, 2 drawn: 38 | 40, 6, 2: 41 |
| at 1.3 times | 24 | 19, 4, 1: 19.5 | 20, 4, 0: 20 |
| all | 72 | **57.5** | **61** |

- Ten games ended another way, seven better and three worse. The mark set before the first game was 4 points more, so it stays out; it may go in with a
  bigger change, tested together. Robots lost a game at 1.5 times: 59.6, from 66.9; killed 55.8, from 61.3.
- By minute 15 it leads by 3.4 +/- 1.7 robots more on 24 maps it wasn't shaped on, by minute 20 no clear gain is left (+2.1 +/- 2.6). Between two Warlords: +0.8 +/- 0.8.
- The wider count alone: +4.5 +/- 2.3 robots of lead at minute 15 (10 maps), -4.7 +/- 4.0 at minute 20 (7). The look alone: no gain on two
  saves. 25 tiles is often the whole army (18 of 30 saves), and the count also moves the army target.

## The Command Base falls nearly undefended, Dec 24 2026 (none proven alone; together 89.5 v 77.5 over 96 games: shipped Dec 25)

In 72 games against the turtler at 1.5 and 1.3 times its economy the live Warlord won 56, lost 13 and drew 3. Every one of the 13 was
the same end: a storm of 15 to 29 robots went in against 0 to 8 near the base and 0 to 3 guns. (Storms reached it 35 times and took it 13
times: 1 in 8 with three guns or more there, 12 in 27 with fewer.) Three questions, each looked at by one reader and then attacked by another.

*Why the army isn't home.* `aiHomeFirst` looks 24 tiles out and fires 10 to 40 s before the storm goes in, though it was 2 to 8 minutes
on its way; it moves garrisons only; and new robots go on walking out to the Outposts one by one, into it. In 6 of the 13 the rival had
about as many robots as the storm when that set off; in the other 7 the army was already gone, and nothing done at home helps those much.

- *The muster:* from 8 armed robots past half way, everyone near comes to one flag by the base and fights together. The same storm met by 18
  to 24 robots instead of 4 to 7 was held four times in four.
- 13 lost games played on from a save: 5 won, 2 drawn, 6 lost. But the storm fix above, which has nothing to do with it, turns 5 and 1 of the
  same 13: **a lost game played again with any change is won about four times in ten**, so "won back so many of the lost" proves nothing.
- Three slow wins (minutes 60 to 68) became draws. A band that only stands past half way kept the muster on for ever: in the owner's
  own save 17 robots waited at home for 15 minutes, and nine robots parked there put off a win from minute 18.7 to 60.5. It also took robots
  off crates (`ai-relentless-test.js` failed). Repaired: a band that comes no nearer for 60 s doesn't count, crates are left alone.
- *A race* for the enemy's base while its army is out: three tries, one base, two bands lost. Dropped.

*Why no guns are there.* All wishes for guns share one slot (`P.defWant`), and the ring around the base (`AI_RING`) asks last. In the one
game logged the front's Mortar Pit against a blob held it at every look from minute 8 to 30, the ring never.

- What stops a storm of 28 with five warbots at home (3 saves each): nothing, 3 Pulse Turrets, 5 of them, 3 Bunkers, 5 Minigun Nests, an empty
  Keep, a Disruptor with 3 Turrets: the base fell 3 times in 3. **Three Mortar Pits: never**, 16 killed. Two are too few (32 robots: 4 in 4).
- In full games storms that met three pits or more took the base 3 times in 30. The wins are not shown to be more (0.05 +/- 0.17 a
  game better than the storm fix on the lost ones), and won games took 8.8 +/- 3.5 minutes longer: guns without an army only put the end off.
- A trap: pits at home counted as the front's (`counts.mortar`), so the front got one for the rest of the game. Repaired, and asked
  for only while a foe's army is 14 or more and two thirds of its own.

*Where the early lead goes.* It is not the early storms: 32 of the 35 games with one in minutes 8 to 15 were won, 24 of the 37 without.
Forming up farther out and going in as one: +0.7 +/- 2.5 robots of lead at minute 20 over 30 games. Storming from 1.25 times the enemy's army
instead of 1.5: +1.0 +/- 2.4 over 22. No storm before minute 20: level over 12, but the switch leaked. None goes on. The games to work on are
those with no early storm: 13 of the 16 not won.

*Put together and played in full, Dec 25 2026 (neither shipped).* The storm fix and the muster, with and without the Mortar Pits at home,
after two readers and two checkers had found about 20 faults in them, nearly all repaired before these games. Marks written down first: 63.5
points of 72, at least 60 wins, and 53 of the live Warlord's 56 wins kept. The turtler at 1.5 times its economy:

| | games | live | the storm fix alone | with it |
|---|---|---|---|---|
| storm fix, muster and Mortar Pits | 24 | 19 | 21.5 | 18 won, 3 lost, 3 drawn: **19.5**, stopped |
| storm fix and muster | 48 | 37, 9, 2: 38 | 40, 6, 2: 41 | 41, 6, 1: **41.5**, stopped |

- The second lost four games live had won, one more than the mark allowed. More telling: the muster adds half a point in 48 to the storm fix alone
  (+0.5 +/- 2.6), though in staged fights the same band defends far better with it. Coming home sooner doesn't win games by itself.
- The pits made draws: on Long haul 17 the rival broke three pushes of 38, led 41 to 28, 41 to 23 and 31 to 2, and never finished.
- **What the games not won have in common** (23 of these two sets' 120, live's 72 and the second version's 48): the lead goes between minutes 10 and
  20. At minute 10 the rival is ahead in 22 of the 23, by 9.2 robots (in the 97 won: 95 of 97, by 11.9); at minute 15 by 2.2 (7.9), at
  minute 20 it is 1.8 behind (8.3 ahead). By minute 20 it has made 48.7 robots and lost 29.1 (won: 51.2 and 24.5).
- Where they go: most are lost on marches in both kinds of game; what differs is robots killed *on their way to a garrison*: 19.5 by minute
  30 in the 15 games not won by then, 7.8 in the 43 won later. In live's own 72 the middle win has 2 such deaths in all, the middle loss 17,
  and the six games with 30 or more score 0.17 a game. That may be a cause or only a sign of losing; the fix below (*Robots walking into a
  fort the enemy holds*) was judged on average saves, where it is rare, so it is worth a full set on top of these two.

*Striking back after a broken push, Dec 25 2026 (no: 1 forced strike in 25 took the base).* When a big push has just died at the rival's gates
its owner looks bare, and the rival never goes for that base. Played on from 21 saves, 12 minutes each, marks written first:

- Sent at once or after 75 s of recharging: 25 strikes, **1 base taken**. 11 were broken up on the way (what is left of the enemy's army
  stands in its forward Outposts), 8 turned at the gate with too few, 4 were beaten there, 1 was cut short by a missile that ended the game.
- After a push the rival can send 18.7 robots on average and the base takes 31.3: a third of its own are flat, out of Ammo or hurt. Waiting till enough are fit: 2 saves in 21
  ever had them within 4 minutes. The most a perfect rule could give is 1.5 points in 72 games.
- *Is the count too strict?* No, if anything too loose. Of the storms that ran their course, those with up to 1.1 times what `aiTakeNeed` asks took
  the base 0 times in 30, 1.1 to 1.3 times 2 in 10, 1.3 to 1.6 3 in 9, more 7 in 9; against guns worth 12 or more 0 in 15. (67
  storms, several from the same save.) Far ahead and with no storm out, the rival had 1.3 times the need in only 9% of the
  seconds; letting a storm go then without waiting for the march's clocks was 0 better, 1 worse, 2 level, and dropped.
- *Two faults it did find.* A storm was called home when under two in five were left, whatever the base took by then: 9 left where 3 would do. And a small
  counter-raid that happened to join a march's or a storm's flag took that whole flag home when it was over: 41 robots left a base with 4
  enemy robots alive.
- Repaired ("a storm that can still win stays"): two readers played 17 pairs from the moment it parts from the live rival: 11 better by 3 minutes or more, 0 worse, 6
  level. Bases fall 4 to 17 minutes sooner, but the live rival won those games too: one more game won, and that by luck. It acts in 1 fresh
  game in 20. Good enough for a bundle, not for a full set of its own.
- Trap: with that rule a storm no longer has the "two in five" backstop, so it must also count a teammate's or a third colony's robots at the base, and be
  over when nobody of it is left there. (Staged with 18 robots of a third colony beside the base: it stayed 9 to 13 s and lost all 9.)

*All of it together, Dec 25 2026 (shipped).* The storm fix, the muster, not walking one by one into a bigger band (below, *Robots walking into a
fort the enemy holds*, reworked) and a storm that can still win staying. Marks written first: 63.5 of 72, at least 60 wins, at most 5 draws;
then 24 maps nobody had played, not below live there, and 8 points more over all 96.

| games | live | with it |
|---|---|---|
| 48, turtler at 1.5 times its economy | 37 won, 9 lost, 2 drawn: 38 | 42, 2, 4: 44 |
| 24, at 1.3 times | 19, 4, 1: 19.5 | 23, 1, 0: 23 |
| 24 new maps, at 1.5 times | 20, 4, 0: 20 | 22, 1, 1: 22.5 |
| all 96 | 76, 17, 3: **77.5** | 87, 4, 5: **89.5** |

- +0.125 +/- 0.044 a game; 19 maps better, 6 worse. No part showed this alone (the storm fix +3.5 in 72, the muster +0.5 in 48 on top of it).
- Robots killed on their way to a garrison: 5.1 a game over the first 48, 10.9 without that part.
- The first 48 were played before the last repairs (11 faults two bug checks had found, then a few in the repairs themselves), the other 48 with them.
- Three Warlords against each other, 12 maps, everyone with it or nobody: Command Bases taken 8, from 16; attacks on one 17, from 36; all 12
  decided within the hour, from 11, in about the same time (31 minutes, from 30). Sovereign: 6 of 6 won either way.
- **What it costs:** the 70 games both won take 2.5 +/- 1.5 minutes longer (33.0 from 30.5), and it draws more (5, 3).
  Three of the five draws it led by far at the end (24 robots to 9, 39 to 7, 35 to 8), one 34 to 20, one was level. Finishing won wars
  is the next thing to look at.
- *Traps found on the way.* A band of equal size sent in "because it is level" loses everyone: it takes 1.15 times. A robot turned back within
  3.5 tiles of the enemy is shot in the back. The band's distance alone kept the army home for ever when somebody parked there. A muster for a player
  whose line has dropped must not wipe the posts he gave his robots.
- *Left open then, tried Dec 26 and dropped:* `aiWalkIn` counts a Keep's own warbots twice (`armedIn` and `aiGuards`), so with 6 inside it takes 20
  enemies, not 13, to call it overrun. Counted once it loses more Keeps: see "Storms that break the guns and never take the base" below.

## Storms that break the guns and never take the base, Dec 25-26 2026 (tried with three more changes, not shipped: 87 v 89.5 over 96 games)

**In short.** Three changes together: a small team takes the empty base while the rest break guns, Troop Carriers no longer counted as Freight
Trucks, and a Worker sent at once to a finished missile's new Silo site. Each gained on saved positions. Over the 96 full games they scored 87
(86 won, 8 lost, 2 drawn) to the live rival's 89.5 (87, 4, 5). The marks set beforehand were 89.5 with at most 5 draws and shorter wins, or 92.5:
not shipped. The games both won were 1.53 +/- 0.96 minutes shorter (1.6 standard errors). The live Warlord wins 93 in 100 of these games, so
the set hardly shows a gain anymore: a tougher opponent comes first, then these are worth another look there.

Of 40 storms by the live Warlord (saved as they set off, 12 minutes played on) 22 took the Command Base and 18 did not. In most of the
18 the base stood empty while the whole band went on from gun to gun until it was spent. One robot within 3 tiles of a base with no
armor left runs its 15 s capture clock, so the band needn't all be there, and need not all be at the guns.

| who goes for the empty base | 40 saved storms: taken / robots lost | 318 staged storms: taken | defenders walking back in (60) |
|---|---|---|---|
| nobody till the guns are down (live) | 22 / 504 | 290 | 60 |
| everyone | 28 / 478 | 251 | |
| a fifth of the band, 4 at least, at once | 30 / 479 | 292 | 48 |
| the same, once 0.75 of the band is within 8 tiles | 28 / 471 | 292 | 58 |
| the same, once 0.6 is within 7 tiles | **29 / 473** | **293** | 58 |

- *Everyone at the base:* robots on the clock stand still and shoot nothing, so two or three Mortar Pits that reach the base kill the band
  (22 of 24 staged storms won live, 6 of 24 with it). A second bug check found it with 24 of its 96 games played: stopped, 22 points to live's 22.5.
  Its other faults: a lone passer-by turned the band to and fro, and robots hidden in the kelp counted as defenders.
- *A small team at once:* it walked into the ring in ones and twos while the rest were on their way to the first gun: 8 lost by second 18 where live lost 1.
- *Waiting while enemies are near* (12, 20 or 25 tiles): worse, the waiting costs more than the walk.
- A bigger team (5, or 0.3 of the band): 54 of 60 with defenders walking back.
- *The team wasn't marked* (the last row above): when a gun falls, `holdRally` gives everybody the base as target until the next one is named, and
  all of those skipped `sweepGun`. In staged storms 0.5 to 0.9 of the band stood at the base with guns up. Marked, the 40 saved storms
  play out robot for robot the same (29 / 473), so it hardly happens in real games; staged with defenders walking in, 1.3 to 2.6 more robots are left.
- *A Mortar Pit next:* the unmarked whose target is the base go for the Pit. 299 of 318 staged storms (live 290), and 116 of 120 on a checker's own
  scenes (live 94, marked only 97). The same for every kind of gun spreads the band out and loses to defenders walking back in.
- *Storms of under 10* send no team: with 5 robots and one Pit live keeps 5, the team form 2.7.
- 17 more storms from 11 maps not used before: 12 taken by live, 12 by this. All 57: 41 to 34, 7 gained and none lost.
- *Known weak spots:* one or two defenders walking back in every 8 s under three Pits and three turrets (55 seeds: live 33, this 29), and a lone team
  under five or six Pits is wiped out in any form.

*Keep crew counted once (dropped Dec 26).* `aiWalkIn` counts a Keep's own warbots twice (`armedIn` and the Keep's guns), so one with six inside takes 20 enemies
to be called overrun, not 13. Alone, such a Keep does fall to 14 or 15. But counted once, the robots on their way to it are turned back, and they are the ones who
save it: 33 of 48 staged Keeps lost, 18 with the double count. In 22 saved games played on, and 118 Keeps in 234 saves, the two counts never disagreed. Left as it is.

*Marches: which gun first, and from where, Dec 25 2026 (dropped).* A march goes for the first gun on its straight line, sometimes one it can't take. Choosing
the gun by what covers it, or the way around it, from 16 saved marches: +0.25 +/- 0.96 robots net, and staged marches lose clearly. The straight line is simple and keeps the band together.

*Far ahead: roll on, Dec 25 2026 (dropped).* A march that has broken its fort goes on to the next one instead of home, and guns at the edge count as
targets when no fort is left. From 44 positions where the rival is far ahead, 15 minutes each: won 34 in both forms, 33 without; mean time to the end 6.41 and 6.43 minutes,
from 6.31; about 2 more robots lost.

*Why games it leads by far don't end, Dec 25 2026.* Eleven positions with 35 to 43 robots against 5 to 12, looked at one by one:

- **Troop Carriers counted as Freight Trucks** (js/sim.js, the dispatcher's `vans`): with a Troop Carrier and no Freight Truck, Haulers left runs of 12
  tiles and more to a truck that wasn't there until the building had run dry. The Reactor got 1 Uranium at a time and the missile stood unfinished from minute 20 to 70 on Long haul 51.
- **A finished missile waits for a Worker** at the Silo's new site near the front (`aiNukeForward`): 13 minutes in one game, 5 in another.
- Storms that go in with barely the price fail: under 1.4 times `aiTakeNeed` 8 of 19 took the base, over it 20 of 21. Asking 1.4 of every storm
  is no fix: it stops storming. Storming again at once while the enemy is bled: 1 more win in 8 positions.
- *First try at the Worker:* one that never turned back to charge. No player can have that, so it was dropped.
- *Second try:* the nearest free Worker with 60 % charge. A bug check found two faults. It walked 73 tiles, built for a second and left to charge
  (9 of 20 sites were left unfinished so); and sent in the same look as the site's clock was read, it counted as on its way, so a spot nobody could reach was
  held 420 s, not 210 (Long haul 87: the missile 4.0 minutes later than before).
- *The form tested last:* `aiNukeHand` does what a player's Call a builder does: one who runs a building may be taken too, the walk is counted against the charge, nobody goes
  while enemies are by the site, and it is called as the move is ordered, or after the clock is read. Only free Workers, called at the order: no gain in 15 orders.
- A second bug check: one who had just turned back from enemies near the site was passed over for a few seconds, and one 23 to 40 tiles off was sent instead (three of the
  four orders that came out later); and one who ran a building was taken off it though there was no way to the site. Both repaired. 24 saved orders: the missile flies
  1.01 +/- 0.30 minutes sooner than with the second try (14 sooner, 2 later, 0.13 at worst). Against the live game, 22 orders where both fire: 1.34 minutes sooner
  (the form before the last repairs). Sending nobody into the ring of an enemy missile on its way: no gain
  (one order 2 minutes later), left out; those sent there turn back in a second or two.
- *44 far-ahead positions, 15 minutes each:* live won 31. Truck count and Worker (first try): 37, 0.95 +/- 0.29 minutes sooner, none lost.
  Each part by itself, on the same 44 positions: the truck count alone 34 won, 0.50 minutes sooner (1.9 standard errors); the truck
  count and the Worker (second try) 36 won, 0.88 minutes sooner (3.1), nobody lost, and 0.38 minutes sooner than the count alone (2.3). The truck count changes every colony, players' too; the owner said yes to that if the full games pass (Dec 26).
- Staged: a far Smelter with six Haulers made 51 Alloy in 5 minutes, 27 with one Troop Carrier about (as it is live), 51 again with the count repaired.
  In the same test one Freight Truck alone makes it 42: with a truck the Haulers hold back, and one truck can't carry it all. Not looked into yet.

**Full games**, 96 (turtler at 1.3 and 1.5 times, Standard and Long haul), points new / live: 23.5 / 22.5, 20 / 21.5, 23 / 23, 20.5 / 22.5.
Better on Long haul 9, 51 and Standard 25, 75 (draws won); worse on Long haul 43, 75, 83 and Standard 55, 87. 21 games were identical.

*Left open:* an army far ahead is held to about 35 warbots by the robot limit (45 to 51 civilians), 11 to 18 of them sit in forts, and storms go in with
about 20; after a failed storm it marches bands of 5 to 20 at Outposts for minutes though a storm is affordable.

## A march goes for the Disruptor Tower that jams it, Dec 26 2026 (tried, not shipped: no gain on saved positions)

**In short.** Staged fights gain a lot, real ones nothing: marches seldom end up at a working Disruptor Tower. Not shipped by itself.

Found from the worst marches: 37 of 473 attacks by 8 robots or more cost 496 robots for 54 kills. A Disruptor Tower keeps guns dead for two of every two
and a half seconds, and the band shoots at whatever stands nearest. Staged, on a base with 6 robots inside and two Pulse Turrets: 16 robots take it
4 times in 4; with one Disruptor Tower in front all 16 die, 4 times in 4, and 20 are needed.

**The rule tried:** a robot of a rival's march or storm that a Tower seen to pulse in the last 3 seconds jams goes for that Tower first.

| form | staged bases taken (15 layouts, 2 sizes, 4 seeds: 120) |
|---|---|
| live | 64 |
| any Tower within 4.6 tiles, pulsing or not | 79 |
| seen to pulse, within 5 tiles, breaking off a fight too | 72 |
| the same within 3.5 tiles | **83** (8.8 robots left on average, live 6.4; no layout below live) |

Three refinements of the last form (break off a fight only for a Tower in reach of the guns, and the like) took 22 to 24 of 56 bases on the 7 layouts
where the forms differ; the plain form took 24.

**Saved positions:** 21 from the long games where the turtler had a Disruptor Tower with Fuel, played on: 4 won in both, 579 robots lost live and 580 with the
rule, 214 and 218 killed. Only 2 of the 21 play out differently. The mark was clearly fewer losses (2 standard errors) or 3 more wins: failed.

*The ring at home, looked at in the same study (nothing changed).* A base with 4 robots inside and a Mortar Pit, a Bunker and a Mortar Pit, stormed by 14, 18, 22, 26
and 30 robots, 4 seeds each. Every storm of 22 or more takes it, whatever one gun is added. One more gun of any kind is worth about 3 to 4 attackers.
A Disruptor Tower in place of the second Pit is worse against an attacker who shoots the Tower first, as a player would: 14 robots are enough then.

## The new rival against the live one, and a faster opening, Dec 26 2026 (not shipped)

**In short.** The turtler set no longer tells versions apart (the live Warlord wins 93 in 100 of its games), so a changed Warlord now plays the live
one, each map twice with the sides swapped. Two changes were tried that way and both came out level: the storm bundle 21.5 of 45, a faster
opening 24.5 of 47. With four faults repaired the opening beat the live Warlord 32.5 to 13.5 on other maps, but did worse against the turtler (42 of 49), so
it isn't in the game. Three of the four fixes on their own change nearly nothing.

**The method.** 24 seeds on Standard (Immense) and Long haul (Huge), both sides, 96 games of up to 75 minutes; even is 48. Marks set before the first
game: 55 of 96 and the pairs of games 2 standard errors over half; at 48 games it stops with 26 or fewer. Always swap the sides: colony 1 won 26
of the 42 decided games of the opening's set and colony 0 16. A pass here doesn't ship a change that does worse on the turtler set.

**The storm bundle** (*Storms that break the guns*, with the Troop Carrier count, the missile's Worker and the Disruptor rule): 17 won, 19 lost, 9 drawn,
**21.5 of 45**. It had 87 to 89.5 on the turtler set, so nothing of it ships.

**The faster opening.** Two Warlords' openings watched on 12 seeds and two maps: from minute 2 to 5 the Bot Foundry waits for Alloy 68, 53 and 33 % of the
time, because the Smelters stand off for want of Fiber. The groves by the base are cut out by 1:50, a planted one takes 70 s to ripen, and
the first Grove Planter stood at 1:25. Meanwhile Ore, Crystal and Cement pile up.

| tried (minute 10, new less live) | fighting robots | Alloy made |
|---|---|---|
| first Planter before the second Harvester, on ground its own Harvester reaches; one more Harvester while ripe groves stand uncut | +4.1 +/- 0.8 | +17.0 +/- 3.5 |
| a second Planter and third Mine early, second Quarry and Cement Works later | +3.4 +/- 0.9 | +16.5 +/- 4.3 |
| no second Quarry with 12 Cement in store, a started batch of Alloy finished | +1.1 +/- 0.5, gone on fresh seeds | |
| Workers sent to the Smelters first | +0.9 +/- 0.6, nothing on top of the first two | |
| **the first two together**, 6 fresh seeds | **+4.5 +/- 1.0** | **+21.7 +/- 5.8** |
| the same, 6 more | +5.1 +/- 1.4 | +21.6 +/- 4.5 |

**The full games:** 22 won, 20 lost, 5 drawn, **24.5 of 47**, pairs +0.07 +/- 0.10. It couldn't pass 26 at the look anymore: stopped, not shipped alone.

*Three reviews of it* (the listed tests; 67 openings on 14 other maps, five doctrines, Sovereign, Territories; the later game). Over the 67 maps at minute 10:
army standing 16.2 to 19.5, made 17.0 to 22.4, Alloy +25 +/- 3. 60 early rushes took the base 19 times, 28 live. The faults, none of them in the tests:

- **The Ring:** 3 of 40 colonies had made 14 Chips or fewer by minute 10, none live (25 or fewer: 5, live 7). In one the Smelter and Chip Fab stood without a Worker for three
  minutes with 60 Ore, 80 Crystal and 50 Fiber in store, while the Mines, Taps and Harvesters had theirs: the game takes a Worker off a building by itself
  only at 150 of what it makes (`RICH_STOCK`). On Standard this is rare: 1 to 3 % of a Smelter's or Chip Fab's time.
- **Saving for a Viaduct or Ropeway** rests the Chip Fab, the Ammo Plant and the Bot Foundry until all of the price is in store, also when only Cement is short (an old rule, live too).
  Resting them only while Alloy is short: 3.3 +/- 0.9 more fighting robots at minute 10 on 20 maps of The Ring, up on 12 and down on none; +1.2 +/- 0.7 on 9 other maps with crossings.
- **Fewer guns at home** at minute 10: 3.0 to 2.2, most of it on The Ring (5.7 to 2.9).
- The Ammo Plant comes 46 s later, and in one colony of about 280 never: its building places were taken.
- 43 Fiber in store at minute 10, from 19: more Harvesters than it needs by then.

*Why a better opening wins nothing:* the lead is gone by minute 25.

| minute | 5 | 10 | 15 | 20 | 25 | 30 |
|---|---|---|---|---|---|---|
| fighting robots, new less live | +1.0 | +3.4 | +2.5 | +2.3 | +0.1 | +0.5 |

By minute 20 it has made 25 more Alloy but only 1.3 more fighting robots: both colonies stand near the limit of 90 with about 46 civilians, so there is no room
for what the Alloy would buy. (On the few games past minute 40 it was behind, 5 games.)

*What the civilians do at the limit* (19 saved positions, both colonies, minutes 15 to 40): of 26 Workers a third run a building, a quarter sit in one that
can't work, mostly for a full store (Harvesters, Quarries, Crystal Taps, Cement Works), and one in seven has nothing to do or takes cover. The owner ran 47 buildings
with 15 Workers. The next try was a smaller crew at the limit (the next section).

*The faults repaired* (four fixes, on top of the opening): a crossing rests the Chip Fab, Ammo Plant and Bot Foundry only while Alloy is short; a colony with no Ammo Plant by minute 5
puts one next, behind a missing Smelter, Chip Fab or Bot Foundry; the extra Harvester waits for those three; and with no spot for an Ammo Plant the Bot Foundry works on without one (a live rival
was seen standing off for good over that, with 28 Alloy in store). At minute 10 against the opening without them: The Ring, 20 maps, +3.0 +/- 0.8 fighting robots;
10 new ones, +3.3 +/- 1.3; 12 Standard and Long haul maps, the same game. Dropped: calling a Worker from a building with plenty of its goods in store to an empty Smelter or Chip Fab.
It added nothing on The Ring (-0.0 +/- 0.9) and cost 1.6 +/- 0.9 Alloy on the other 12.

*The opening with its four fixes, full games.* Marks set before each set.

| against | maps | score | mark | |
|---|---|---|---|---|
| the live Warlord, sides swapped | The Ring (8 seeds) and 15 other map types, one seed each | 29 won, 10 lost, 7 drawn: **32.5 of 46**, pairs +0.41 +/- 0.15 | 28, and 2 SE over half | passed |
| the turtler, 1.3 and 1.5 times its economy | Standard and Long haul | 40 won, 5 lost, 4 drawn: **42 of 49** | 89.5 of 96, what live has | failed, stopped there |

On the 43 turtler games live has played too: 36.5 to live's 40.5 (11 games differ; 1.4 SE, so luck isn't ruled out). At minute 10 it stood 4 to 6 fighting robots ahead of live, at minute 15
level or behind. It wins as many games by minute 20 (10 to live's 8 of the first 38) and fewer of the long ones. The code: `rival-experiments/faster-opening`. Twin Valleys gave no game: the bench places its sites for two colonies only.

*Not a way out:* playing the opening only where Fiber is short. Within 9 tiles of the Command Base stand 16 to 62 Fiber on every map type of the set, and Standard and Long haul (16 to 30) are at
the low end, not the high one.

*Three of the fixes on the live rival, without the opening* (the crossing, the late Ammo Plant, no spot for one; the fourth needs the opening's extra Harvester): The Ring, 20 maps, minute 10:
**+0.05 +/- 0.08 fighting robots**, up on 1, down on 1, and 16 of the 20 the same game throughout. The mark was 2 SE over 0: dropped, no full games. The crossing fix is worth 3 robots only on top
of the opening. A live rival with no spot for an Ammo Plant still stands off for good; that is rare.

*Big early leads* (291 turtler games of all versions): a Warlord 15 or more fighting robots ahead at minute 10 or 15 wins 92 % of its games, one 5 to 9 ahead 77 %, one 0 to 4 ahead 80 %. Nearly all are won in the
end, so the turtler leaves little room to show that a rival has got better.

## A smaller crew at the robot limit, Dec 26 2026 (four versions, not shipped)

*The idea:* a Warlord at the limit of 90 has about 45 civilians, and a third of its Workers sit in full buildings or have nothing to do. So for every 15 s
at the limit it keeps one civilian fewer (12 at most), recycles Workers with nothing to do for 10 s, then those in buildings that haven't worked for 20 s, and makes warbots in their place.

*How it was tested:* saved Warlord games played on for 10 minutes, once live and once with the rule for each colony in turn. Changes from live at +10 minutes:

| version | positions | fighting robots | Alloy made | Ammo in store |
|---|---|---|---|---|
| 1: as above, 3 Workers at a time | minutes 20 and 30, 28 pairs (stopped) | +2.7 +/- 1.5 | -3.6 +/- 3.2 | |
| 2: the next 3 only once it is back at the limit | minutes 25 and 35, 40 pairs | +3.4 +/- 1.3 | -3.1 +/- 2.0 | -3.4 +/- 1.1 |
| 2, where the crew shrank by 6 or more | 17 of those | +6.1 +/- 2.6 | -8.8 +/- 3.9 | -6.9 +/- 1.7 |
| 4: with the faults below fixed | the same 17 | +6.8 +/- 2.0 | -1.1 +/- 4.5 | +3.0 +/- 1.6 |
| **4, positions not used before** | minutes 40 and 45, 28 pairs | **+0.2 +/- 1.2** | -1.6 +/- 2.4 | +0.6 +/- 1.0 |

The mark was 2 SE over 0 on the new positions, so it was dropped. It had begun its full games with the faster opening (3.5 of 8), and they were stopped with it.
Late in a war most colonies are under the limit and the rule does nothing: in 20 of 36 the crew never shrank. Where it did, the army went from 10 robots more to 20
fewer. In two positions (minutes 20 and 40) the live rival took the base within the 10 minutes and the one with the smaller crew hadn't yet.

*The faults three readers and three checkers found* (useful for any rule that cuts Workers):

- **The Ammo Plant is the first to stand empty.** It is Low priority and nothing counts Ammo as wanted (`goodsWanted`), so with fewer Workers than places nobody goes: 13 of the 17 had no Ammo
  10 minutes on. High priority with under 8 in store fixed it. Keep staffed did not always: the rival pauses the plant at 18 Ammo, and a pause sends the Worker out.
- **Workers shot in a raid weren't made again.** The other civilians filled their share, so warbots came first until under 8 Workers were left and the colony did nothing but make
  Workers: 6 shot, and no warbots for about 3 minutes. Workers must come first below the number the rule keeps.
- **After losing its army** it built back more slowly in 2 of 3 staged scenes (3 warbots in 7 minutes against 17 in 5): out of Chips, with nobody in a Chip Fab that could work. Not solved.
- Lowering the rivals' level in the pause menu left the smaller crew, and with it a Warlord's army, on a Settler.
- The rival's own checks for missiles ask for more Workers than places, which a smaller crew never has.

## Marches that arrive together and count again, Dec 24 2026 (shipped: 40 v 34 over 48 games)

Every fight of 29 land games was logged (274 fights, 941 robots lost, 762 killed). Marches cost it most: 128 more lost than killed
over 97 fights, raids 34, while storms killed 27 more than they lost. When the first robot of a march was at its target, a third of the
march was there and its middle robot 25 tiles behind; and in the 70 seconds from 25 tiles out to contact the enemy went from
13 warbots' worth to 20 (`aiTakeNeed`) while the march stayed 14. So, for Warlord and up:

- *Together:* a robot near the target waits up to 150 s for those from far off (`paceSquad`, timed by the slowest but 15%), the
  head stands while the bulk is more than 5 tiles behind, nobody takes a Troop Carrier, and the march's clock counts from arrival.
- *A second look:* once, 25 tiles out, it counts again what the target takes; under 0.9 of that it goes for a fort within 30
  tiles it can take, or home. (Storms have had one since Dec 23.)

| | games | before | with it |
|---|---|---|---|
| the first 24 maps | 24 | 15 | 19.5 |
| the 24 newer ones | 24 | 19 | 20.5 |
| all | 48 | 33 won, 13 lost, 2 drawn: **34** | 39, 7, 2: **40** |
| robots lost, killed a game | | 52.5, 43.4 | 46.4, 47.9 |

- 16 games ended another way, 11 for it and 5 against. Killed less lost: +10.5 a game, +/- 3.9. Points a game: +0.13, +/- 0.08, so
  the wins alone could still be luck; the losses hardly. The 27 games both won took as long (mean minute 25.9, from 26.5).
- **The first count was wrong.** It read 40 v 38, not shipped: the "before" games were from older versions of main, not from the one the
  change was built on, and their games part from it by minute 10. Play the unchanged tree itself, every time main moves under the
  bench: a set of games is only the "before" of the very commit it was played on.
- *Together alone* is not enough: on 14 saves it took more forts (14 from 9) and lost as many robots as before (28.0, 26.8). With
  the look it lost 21.4 there.
- *Remembering a march that turned home* (the next one goes bigger for 5 minutes): no better, -4.1 +/- 3.3 a game on 14 saves.
- Three bug checks found 18 faults in it, none of them in the numbers of a few games: a waiting robot stood under a Railgunner
  without a shot, or ran after a passing Hauler to its death; one robot ahead alone used up the look; a march sent to stop a win
  turned home. Anything that makes robots wait needs those cases tested first.

## Robots walking into a fort the enemy holds, Dec 24 2026 (alone not shipped; reworked, part of what shipped Dec 25)

Robots on their way to a garrison walk in one or two at a time, also where a bigger enemy band stands: 7.2 and 3.0 die so a game on
the two sets against the turtler and 10.8 a game between two Warlords. Most of it is in a few games (10 of 48 hold 176 of 246
deaths; in one, 58 robots died going to the same Outpost), and the middle game has 2. The fix: no walk to such a fort, and those
on their way turn to the nearest own fort with room.

- On 22 saves it looked good: 3.0 +/- 1.3 fewer robots lost, as many killed, 3.8 +/- 1.5 more left. A second look at 13 saves not used
  before found no gain in robots lost (+0.4 +/- 1.0) or in the lead (+0.8 +/- 1.1). All 35: 1.7 +/- 0.9 fewer lost, and the middle save doesn't
  change at all. Most of the robots it saves die in the next fight.
- The first version had faults: robots turned to and fro every second while a band stood near; they turned away from their own
  Command Base under siege, where one robot at the walls stops the capture; a robot out of Ammo went around in a loop.
- Worth less than one game in 24 by itself, so no full set was played. The repaired version could go in with a bigger change.

## Finishing a won war across the sea, Dec 23 2026 (five tries, none shipped)

With twice the enemy's army and no way to it on foot, a Warlord sent bigger loads at a beach near the Command Base, founded a
new Port when it had none (12 Cement and 4 Alloy kept for the founding Ferry), and landed again until the base fell. Each
version against the shipped rival, on the first of the same 36 sea maps:

| version | games | shipped | new |
|---|---|---|---|
| the first | 20 | 8 won, 5 lost, 7 drawn: 11.5 | 11, 5, 4: 13 |
| a bug check's 22 finds fixed | 6 | 1, 0, 5: 3.5 | 1, 0, 5: 3.5 |
| Destroyers go before the Ferries, the beach out of a Coastal Battery's reach | 5 | 1, 0, 4: 3 | 2, 0, 3: 3.5 |
| the founding Ferry's parts stay in the Port, and the Bot Foundry's rest for them ends | 8 | 1, 0, 7: 4.5 | 2, 2, 4: 4 |
| more bugs fixed, ships kept wide of Coastal Batteries | 8 | 1, 0, 7: 4.5 | 2, 3, 3: 3.5 |

(In the first three the bench's turtler had the change too.) 47 games in all: 27 against 27.5, level. It wins a few of the draws and loses others: what goes over the water is missing at home.
- *The whole army in one wave of Ferries*: 8 saved positions it was far ahead in, played to the end: 8 draws.
- **Why the landings fail** (two games logged, so examples and not a count). The first load takes a fort and waits minutes for the next. One
  Destroyer sank three Ferries. The band gathered 14 tiles from the base in reach of its Mortar Pits (`aiBeach` takes "the
  beach least under the guns" when there is none without), and the next load landed on the same spot. The one that did reach
  the Command Base came with 20 at minute 45 and was down to 11 in seconds.
- **For the next try:** something that hurts the base from the sea first (Destroyers in numbers, Missiles), then one landing.
- *Standing still under Mortar Pit fire* looked like a big part of what it loses. On land it isn't: of 238 robots lost in 6
  games, 16 had stood still and one of those died to a shell.

## A bigger army in one storm from the weak side, Dec 23 2026 (tried alone, not shipped)

On top of *everyone storms* (branch `claude/cool-goodall-o43o0f`): a rival that leads keeps building past 30 robots, storms
the Command Base from the side the fewest guns cover (`aiSides`), and sends those charged or built since after it
(`aiFollow`). All 24 games: **14.5 (11 wins, 6 losses, 7 draws) to main's 11.5 (11 wins, 12 losses, 1 draw).** Six losses
became draws and not one more game was won, so by the owner's rule it doesn't ship alone. It holds a turtle in and can't
finish it.
- *Gun by gun from the outside* (a storm breaks the outermost gun first, then the next): from 29 saved games, no better.
- *Attack what you meet* (`sweepGun`: every squad on a march breaks each gun it reaches, where before it stood shooting at
  whatever was nearest): from saved games +7.8 a game in robots killed less lost, give or take 6.6; better in 6, worse in 4.
  Likely good, not proven alone.
- *Smaller storms* (going in at 0.7 or 0.5 of what the count says): worse both times. The count is right.
- Where main's rival loses its robots (24 games): 1,571 dead, 595 of them on marches and 334 walking to a garrison.

## The rival's economy against the owner's own, Dec 23 2026 (measured)

From a turtle game of the owner's and the bench. At minute 27 the owner made 10.1 Alloy a minute with 15 Workers and 5
Haulers; a Warlord made 8.4 with 28 Workers and 8 Haulers. **The rival has enough people; they don't work.**
- **It runs out of Fuel.** Between minutes 9 and 15 it burned more than it made in 14 of 16 bench games. Its charging
  stations then slow down and robots stand flat: one stalled Warlord had 15 flat robots at minute 34. Handing the same
  colony free charge took it from 25 Alloy in eight minutes to 56; 8 more Workers gave 35, 8 more Haulers 12.
- **It charges far from where it works**: one station to 25 robots or so, by the Command Base.
- When lean on Fuel it recycled 15 to 20 of its own Workers.
- It built Tunnelers mostly in games that had stalled, and they held up the Foundry.
- Alloy never lies in store at Warlord: anything that costs Alloy starts only if the plan saves for it.
- **More charging stations from the start cost more than they gave**: three at minute 4 took a tenth off its Alloy by
  minute 10, and nothing runs flat that early. From minute 10 the opening is level with main's.
- From minute 9 on, the fixes together (charging, Fuel, repairing, Crystal, Workers before Haulers) made 5% more Alloy, 9%
  more Chips and about 6 more robots by minute 17 (saved games).

## Rivals led by a commander, and the right robots for a fort, Dec 22 2026 (tried, not shipped)

The owner's question: bands of 4 to 13 lose badly to a turtler. Main (715f4125) on the 24 games: **11.5** (11 wins, 12
losses, 1 draw).
- *What a fort takes* (the commander bench's siege: 7 guns, two of them Mortar Pits, and 7 defenders): 20 robots lost
  all 6 times, 30 took it all 6 times, losing about 11. **The number decides it, not the kind**: six mixes of about 20
  (Bulwarks, Railgunners, Torches among them) all failed 0 of 6, and all took a lighter fort 5 or 6 times of 6.
- *A commander leads the rival's marches* (the player's Commanders, `aiCmdMarch`; the last of it is commit ebc235a4 on
  `claude/cool-goodall-o43o0f`). On the commander bench it won 28 fights of 30 against 15 for a plain
  attack, so it looked sure. Four versions, none shipped: the second (storms in one wave, against the enemy's whole army)
  stopped at 1 of 4 (main 2 of 4 on those maps); the third (gathers further off, marches in one wave too) and the fourth
  (takes robots between garrisons, strikes from nearer, presses on) were level with main over six minutes from 26
  mid-game saves (+1.4 and +1.3, error 2.8 and 2.3); the fourth then stopped at **1 of 7** in full games (main 3.5).
  **Why:** a commander saves its robots. It gathers for one to three minutes, while the turtler adds about four robots a
  minute, and it falls back when the odds turn; the rival's quick wins come from an early storm that fights to the end
  (Standard 7: main's 12 robots lost 8, killed 14 and won at 7.5 minutes; the commander's 15 fell back after one kill and
  lost at 62). A person with a base to hold is served by that; a rival with a lead that is running out isn't.

**What it showed, for the next try:**
- **The rival's first march, at minute 5 to 9, settles most games.** In 8 of the turtler's 10 wins that had one, it lost
  more than half its band for few kills; in the rival's 11 wins, twice. It had about twice the turtler's army nearly
  every time and sent about half of its own.
- **Most of its army can't be sent:** `aiSpare` counts the robots inside garrisons, not those walking to one. Long haul 17,
  minute 12: 29 robots to 13, a storm wanted, 3 to send (11 on their way to a garrison, 11 sent to a Murmur exit).
- **Minute 15 tells the winner:** won by then or 12 robots ahead, the rival won 7 of 8; else 4 of 16. So the first 15
  minutes (about a minute of computer time each) can be played over many more maps than whole games can.
- Its army isn't held back by its target: from minute 11 its Bot Foundry waits for Alloy or Chips, as the turtler's does.

## The rival's carrying, Dec 10 2026 (three tried, none shipped)

The Warlord's chain is carrying-limited (Smelters at work ~20%, Fabs ~10%, Mines and Taps full 35 to 40%, every carrier
busy at the bot limit). Each against main on the 18 games with `BENCH_DIAG=1`; score main **12**:
- *1, fewer Outposts while the Foundry starves* (`alloy-fewer-outposts`): **9.5**; the land was worth more than the
  carrying it saved.
- *2, Mines and Taps by the far Rail Station* (`alloy-rail-fields`): **11.5**; seldom fires, the ledger didn't move.
  **Next:** put the far station by a field on purpose, or a Smelter/Fab at the home station.
- *3, Crystal and Chips by trade, the Terminal first* (`alloy-chip-trade`): **11**; draws without wins.
- What loses the owner's Long haul games is the war after 25 minutes more than the carrying before it.

## The rival's Chips in the owner's games, Dec 17-18 2026 (traced; three fixes tried, none shipped)

The owner's Dec 16 and Dec 17 Warlord free-for-alls (`tools/bench-saves`): rivals with no Chips in hand 6 to 24 of 34-43
minutes, no Alloy 6 to 23 (the save's history, `S.hist`, 15 s looks). Played on 10 minutes with a ledger of every chain
building and carrier (scratchpad `chips/trace.js`), where it sticks:
- **Ore, carried from far.** By minute 35-45 the rivals' Mines stand 25 to 70 tiles from the Command Base, and every
  Smelter, Chip Fab and Bot Foundry is clustered by the Base (feeding each other by conveyor). The far Depots refuse Ore
  (`d.reject`, on purpose), so it goes home by Hauler, 2 at a time: Mines *Storage full* 22-71% of looks, Smelters
  *Waiting for Ore* 39-53%, Chip Fabs *Waiting for Alloy* 59-68%, the Foundry waiting for Alloy 48-62%. Chips ran out
  because Alloy did: Crystal sat at 20-35 in store. One Balanced rival's Haulers spent a third of their time on Ore runs
  of 50 to 68 tiles. The same on the Warlord bench (Long haul): Mines full 42-47%, Smelters waiting for Ore a third of
  the time, Haulers charging 8-21% of their looks.
- **Dead Taps.** A Warden (Dec 16) had both Crystal Taps on *No crystal clusters left in reach* from minute 15: the last
  Crystal in reach lay over a border or under guns, so `gatherReach` kept them standing (never retired), they held those
  deposits from a new Tap (`aiSearchSpot`), and it made 1 Chip in the next 20 minutes with Crystal left in its land.
  *Dead-Tap fix alone (C), Dec 18 2026:* a gatherer with nodes in reach but none its worker can go to (`canGather`) for
  90 s counts as dry, and the rival retires it (`b.depleted` in aiEconomy step 2; `aiGathers` on `canGather`). The 36
  Warlord games (turtler s3-13 both maps, sealed and fortress s3,7,11 Long haul, jitters 0 and 1) against main 86b5af80:
  **18/11/7, 21.5** against **17/9/10, 22**: a win more but two losses more, three draws fewer; 12 games changed.
  Not shipped (branch `rival-experiments/dead-tap`); the player's side (the alert, its Worker freed) shipped alone.
- **Unstaffed links** (Mines 37-51%, Smelters 27-32% of looks without a Worker in some colonies), partly because a link
  waiting for inputs is staffed last; and at the civilian cap (`AI_CIV_SHARE`) no Freight Truck can be made at all.

Tried (each its own 36-game Warlord set, jitters 0 and 1; also the two owner saves played on 20 minutes, owner idle):
- *A, Freight Trucks for far gatherers* (`aiFarTrucks`: one per 50 tiles of gatherer-to-storage runs, 4 at most) and
  *C, a Mine or Tap with nothing it can gather for 120 s is taken down* (`AI_DRY_GATHER`), both Warlord only. Owner
  saves, rivals together: Dec 16 Chips made 124 → 212, army robots made 65 → 119, the dead-Tap Warden 1 Chip → 48;
  Dec 17 Chips 157 → 168, army 122 → 119 (trucks barely built: the colonies are at the civilian cap). Bench on today's
  main (bd32b746), 19 of 36 paired before stopping: the rival's Chips +5%, Alloy +4%, Foundry at work 37.6% against 35.9%
  at 20 min and 27.1% against 23.1% at 45, army made at 45 min +15%; but **7/6/6, 10 against main's 11/3/5, 13.5**: fewer wins,
  more losses. Not shipped (branch `rival-experiments/chips-far-trucks`). An earlier set of A alone on the old main went
  5/0/0 against 3/1/1 over its first 5 games, then was stopped: too few to say.
- *B, the chain first* (A + C + every Smelter and Chip Fab at High priority while Alloy < 4 or Chips < 2, back at 10 and
  5): Foundry waiting for Chips 37% → 19% at 20 minutes but for Alloy 16% → 32% (the Fabs took it), at work no more; 14
  games 6/3/5, 8.5 against 9/3/2, 10. Not shipped (`rival-experiments/chips-chain-first`).
- **What it says:** the rival's economy can be made to make more, but on the bench more Alloy and Chips haven't turned
  into wins: its losses come from how the army is used (and the turtler's push) more than from supply, as the Dec 10
  notes found. **Still open:** a Depot that takes Ore by the far Mines with a truck run home (only with trucks; the
  `reject` was right without them); Smelters at a far Rail Station; the dead-Tap fix alone (C), which is a plain bug fix
  and could be benched on its own; whether the owner's games (free-for-alls with Uplinks) want a bench of their own
  rather than the 1v1 set.

## The rival's Alloy and Chips, Dec 10 2026 (the ledger shipped; three supply changes tried, not shipped)

The ledger (`BENCH_DIAG=1`) shipped. Spending is not it, the chain at home is right, carrying is the limit. Tried, score
against main's **12**: the chain at High **10.5**; Harvesters rest on Fiber **12.5** (a draw without a win); a Depot by
the far fields **12** (the Haulers, not the distance, are short). Branches `rival-experiments/alloy-chain-high`,
`alloy-fiber-rest`, `alloy-field-depot`. **Still open:** more carried per robot (a Road Train trunk from a far Depot, or
the railway with far Mines and Taps beside a Rail Station); Chips before Alloy (a Crystal-for-Fiber route earlier).

## The rival's traffic, Dec 9-11 2026 (lights from surplus Alloy shipped; the rest tried, not shipped)

- *Dec 9* (`rival-experiments/traffic`): lights, asphalt, overpasses, roads to build against: Hauler road time lost
  28.7% → 20.5 to 24.6%, goods made didn't move, score 9 → 7.5. The bench's traffic measure shipped.
- *Dec 10, shipped* (`aiTraffic`, README): lights and overpasses only out of piled-up Alloy (V4): LH 12 score 9 → 9.5.
  Tried: lights whenever it can pay (lost games to the turtler's pushes); buildings fronting a road (lost two of four).
- *Dec 11, one-way roads* (`oneway-rival`; `roadStretch`, `roadPairOf` shipped in js/world.js): rival roads have no
  pairs; the Command Base ring is a detour. 18 games 8/8/2 **9** → 7/7/4 **9**: two draws more, not shipped.
- *Dec 11, routes that weigh traffic* (`experiments/traffic-route`): 8/8/2 **9** → 7/7/4 **9**, road time lost 29.2% →
  29.0%: not shipped (rival roads have no second way to take).
- **Open:** asphalt under the surplus gate (untried); layout (fronting roads) measured on its own; a rival that lays a
  parallel road 2 to 3 tiles off a busy trunk, joined at both ends, then makes the pair (a real `road` plan, paid in
  Cement, the surplus gate). Routes that weigh traffic are a player-side tool more than a rival one: worth a look with a
  player-facing measure.

## A forward base planted by rail (built Dec 9 2026)

Haulers based at stations, Haulers riding the Troop Car, the Track Layer car and Deploy station are in (README). Open:
- **The rival doesn't use any of it** (unchanged on purpose). A Warlord on Long haul could push a line out with a Track
  Layer and base a crew at the far station; worth a bench run before building.
- **Bridges:** should the Track Layer carry a bridge's cost too? (It leaves a bridge tile to storage and waits.)
- **Laying pace:** about 3 s a tile; a faster "rolling" lay that doesn't stop between tiles would read better.
- **Art:** the Track Layer car is rendered (ART_GUIDE Batch 51, installed). Open: a sleeper held in the gantry's grab while it lays, and the gantry lowering it onto the new tile.

## The rival's think kept light; the Lance answer and the Terraform tab tried, Dec 9 2026

The light think shipped (24 games 11 → 16). Tried, dropped: *the Lance strike* (a foe's Lance first target: a Lance deep
in a walled base is priced as dear as the base, so the strike seldom goes); *a Dome once shot at* (never finished in 12
kit games); *the Terraform tab for rivals* (Seed Masts and Seam Drills; fortress 8 against 7.5 by draws, sealed 9.5
against 10; open if the tab gets a cheaper use).

## The Warlord on Long haul, Dec 7-8 2026 (the rail fix shipped; the rest tried or not built)

`aiRailRoom` shipped (a Warlord on Long haul gets its railway under the bot limit), and `BENCH_OPP=fortress`. Tried, not
shipped: *Lance answer v1 and v2* (`lance-answer-v1`, `-v2`): cut the Lance's harm (5 shots to 1 or 4) but the Dome and
its own Lance starved the Foundry: fortress 7.5 → 7 both. **Worth another look:** the strike priorities alone, or the Dome
only once the Lance has fired; the answer has to come before the first shot. Not built: siege instead of waves (the rival
orders no Grader), leaner land.

## The Herald's rush, Dec 30-31 2026 (rival types: each to play its own way; shipped at Warlord on the owner's word, "Put it live")

At Warlord the five doctrines played almost alike (20 bench games, the turtler at 1.5 times its economy): every march's threshold is at its least, every army
as big as the parts allow, 25 to 33 fighting robots at minute 10 for all five. The Warden stood behind 0 to 3 Walls, the Architect fired no Missile.
Raising the Herald's `army` to 2 or 3 changed nothing: parts, not wants, set its army. What did: past 12 Workers and 4 Haulers every part to warbots (24 v 12 at
minute 5), nothing sent until 24 stand, then everyone at the Command Base. Scores, wins and half the draws, against the live Herald on the same maps:

- Rush at 24, everywhere: 19 v 18.5 of 24 (wins before minute 15: 15 v 4). Under the mark of +2 set beforehand.
- The plain army target after the rush: 4 of 9 hard maps, as before. Workers and Haulers first after it: 4.5 of 9. Dropped alone, kept with the next.
- A second wave at once when three times the enemy's army is left (the storm had killed everyone, run out of Ammo, and been noted as beaten there): 16 v 19.5 on 24
  fresh maps. Failed. It wins by minute 10 or hardly at all.
- Only with a walk of 104 tiles or less between the bases (over 48 games it won 18 of 21 early up to there, 10 of 27 beyond): 19.5 v 18 on 24 fresh near maps, 1 draw v
  4, 19 wins before minute 15 v 10. Asked for twice the live one's early wins, 20: one short. Two of the maps played the same as two others, so 22 different games.
- Sovereign: 21 robots set off at minute 2, won by 5 in both looks. Kept out: `aiSovereign`.
- Weak on Crossroads (0 of 2). A rush that fails loses by minute 18 to 22: that is its weak spot.

Open: other doctrines note a fort as beaten (`P.beaten`) when their march killed everyone and ran out of Ammo, too.

## Sieges, and why three Warlords can't finish each other, Dec 31 2026 (three tries, none shipped: 3 of 6 bases, mark 4)

**The game.** The owner sent a save with three Warlords an hour in, none of them out. Played on for 25 and 60 minutes more, nobody was knocked out,
also with the owner's own colony (underground) left out of the turns, or with each rival kept on one enemy.

- The armies stop growing around minute 24, at about 100 robots for the three together. Their defenses go on from 75 to 125.
- In 48 looks at a Warlord far ahead of its rival (army 18 / 32 / 43: low, middle, high), a storm of the base needed 36 / 46 / 58 robots and it could send
  0 / 3 / 18. It was never enough. Each defense adds about three robots to what a storm needs.
- The attack with everyone (`aiWave`) was off all that time: a third colony had a fair army.

**The idea.** A Warlord far ahead (twice the enemy's army and 8 more for a minute, from minute 20) lays siege to one enemy: a Missile Factory and up to two
Silos, Missiles only at the guns within 12 tiles of its Command Base, then a storm with everyone, whatever a third colony has. It stays on that enemy
until it is out, the lead is gone or 25 minutes have passed. (The owner said yes to that on Dec 31 2026, as an exception to even-or-random turns. It holds
only for a siege.)

Six positions played on from the save, one Warlord with 40 to 45 robots against 7 to 11. The marks were set beforehand.

| | bases taken | minutes played |
|---|---|---|
| live | 0 of 6 | 15, and again 25 |
| the army called in, guns left alone | 0 of 6 | 15 |
| guns knocked out for free (one every 45 s) | 4 of 6 | 15 |
| both, free | 6 of 6 (after 6 to 12 minutes) | 15 |
| both, paid for: first version | 3 of 6 (mark: 4) | 25 |
| second version | 3 of 6 | 25 |
| third version | 3 of 6 | 25 |

It took the same three bases each time. In one of them the Warlord fired no Missile at all, so at most two are the siege's. No full games were played, and
the versions were fixed on the same six positions they were judged on.

**What went wrong, and what was fixed on the way:**

- One Tanker did all the Fuel runs, and the Missile Factory waited up to 9 minutes for Fuel (three Tankers in a siege, a Hauler recycled for each at the
  robot limit: they came).
- Eight Missiles went at Bunkers. A Bunker (armor 40) takes two and was repaired between them (guns one Missile destroys go first).
- At the robot limit no Worker was free to lay one tile of road to the Missile Factory: over 5 minutes (it goes beside a road that is there). Workers idle at
  a Depot only pave near it.
- The storm was called off once the guns were gone, because no Silo had a gun in reach by then: 41 robots against 1, and the base stood (it stays on).
- **Not solved: the Silo is slow.** 40 to 70 tiles out, its goods took up to 17 minutes to come together with three Freight Trucks. Chips were nearly always at 0
  to 3, and the site, the Missiles and the new trucks all want them. The enemy had its base rebuilt or its army back (11 to 26) by then.

What might be different next time: goods for a far Silo that come in one trip, or a siege that starts while Chips are in store. Two sets of full games (three-way, and
v the turtler) would have to decide it.

A small bug found on the way, still there and harmless: the Silo firing loop also asks a Missile Factory that holds a finished Missile, and is refused each second.

## The Salvager's raids, Dec 31 2026 (measured; two tries, neither shipped)

Sixteen Warlord games, 25 minutes at most, a Salvager v a Steward and v a Warden (Standard and Oases 151 and 152, Crossroads, Long haul, Crater, Rift 151),
every raid logged. Score 11.5 of 16 (10 won, 3 lost, 3 unfinished). The owner's word from Nov 24 stands: a tough opponent, to be left as it is but for how it raids.

- 67 raids, always three warbots. 54 reached their road. 77 of 201 warbots lost, for 68 civilian robots (nearly all Workers and Haulers), 57 buildings, 100
  tiles of road and 40 warbots. (Anything lost within 7 tiles of the band counts, so a march close by may have a part in it.) 17 raids did no damage.
- The 13 bands that never got there lost 30 of their 39 warbots. `agRaid` turns a band back when it is outnumbered at its target, not on the way.
- A raid starts every 2 to 4 minutes (middle 2.7), not "every minute or two", which the texts said: one band at a time, often no three
  warbots to spare, and sometimes no road clear of guns. At Colonist (8 games) 2.6 to 3.3, the first at minute 5 to 8. The texts are corrected.

| same 16 games | live | turns back on the way too | and a second band |
|---|---|---|---|
| raids | 67 | 67 | 80 |
| warbots lost | 77 | 41 | 45 |
| civilian robots and buildings destroyed | 125 | 105 | 119 |
| score | 11.5 | 11 | 9 |

- **Turns back on the way** (more enemy warbots within 7 tiles of the band than it has). Marks: at most 0.92 warbots lost a raid (0.61, passed), at least 1.7
  civilians and buildings a raid (1.57, failed), score 11.5 (failed).
- **And a second band** of three at a road 15 tiles or more from the first's, while that is out, with two more warbots to spare. Marks: at most 77 warbots lost
  (passed), 150 civilians and buildings (failed), score 11.5 (failed). Only 15 second bands went out.

Saving raiders didn't win games. Half a point is luck, and two and a half may be too. Not measured, but likely: what limits the raids is warbots to spare, so a
second band takes from the main army.

## Why the Architect fires no Missiles, Dec 31 2026 (three tries, none shipped)

Eight Warlord Architect games (four v a Steward, four v the turtler at 1.5x; Standard 111 and 112, Crater, Oases, Long haul, Crossroads, Rift, River
delta 111), traced every minute. Missiles were fired in one of them (4, on Rift). Score 4.5 of 8. Four of the eight were over before minute 20.

- **It doesn't start.** After minute 8.5 a check of `aiMissilePlan` said no in 74 of 109 minutes: Workers to spare in 41, the army within 4 of its
  rival's in 40, a Mine and a Harvester with 3 tiles or more in reach in 33 (more than one can fail at once). Its Mines are down to a tile or two by
  minutes 6 to 9.
- **Then Chips.** The Missile Factory's site on Crossroads and Rift had its Alloy and waited minutes for 2 Chips.
- **Then the Silo stands too far out.** On Long haul its site was 66 tiles from the base. It had all its goods at minute 26 and stood half
  built until past minute 31.
- **`AI_ALL_IN`** ends the program at minute 28, with 40 to 58 Alloy lying idle on Long haul.

| | Missiles fired in | score of 8 |
|---|---|---|
| live | 1 game | 4.5 |
| goes ahead with 10 Alloy idle, whatever its Mines, Workers and the hour, and an army up to 10 behind; the Foundry rests 90 s, not 45 | 2 games | 4.5 |
| the same, also with an army 8 ahead, and `callBuilder` for a Missile Factory or Silo site with its goods in | 0 games | 4.5 |

The mark set beforehand was Missiles in 4 of the 8. Ten idle Alloy is rare outside long games. `callBuilder` helped in quiet places, but on Long haul
it answered "Enemies nearby" from minute 25 to 30: the site itself was under threat. Starting sooner, the program was still at the Missile Factory or
the first Silo's site when the game ended. Keeping Alloy back for the Silos was tried twice before and cost wins both times (17 to 14 on branch
parity-nov22, and 6 to 4 of 16 with the Foundry resting for as long as a site waited).

**Missiles for long games only, Dec 31 2026 (tried, dropped).** From minute 20, with 10 Alloy lying idle: no end at minute 28, two Missiles made while the
Silo goes up, the Silo only where a target is in reach and no enemy is about, a loaded Silo with nothing to fire at for 90 s taken down and built again, and
forts count as targets. Judged on games that last past minute 25, Warlord Architect v the turtler at 3x, 50 minutes at most:

| | score, live | score, tried | Missiles fired in, live | tried | draws, live | tried |
|---|---|---|---|---|---|---|
| 8 games, first version | 5.5 | 5.0 | 1 | - | 3 | - |
| the same 8, repaired | 5.5 | 5.5 | 1 | 4 | 3 | 3 |
| 8 new ones | 4 | 4 | 1 | 5 | 6 | 4 |
| 16 more new ones (the deciding set) | 10.5 | 9 | 1 | 6 | 11 | 12 |

- The marks set beforehand for the last set were Missiles in at least 8 of the 16 and a score not under the live one's. It failed both.
- It does fire more (38 against 1 in the last set), but the Missiles don't end games: with 13, 9, 7 and 5 fired, all four games were still draws.
- A rule that sent Outposts toward land a Silo can fire from placed one in 10 games, and changed nothing in the three games compared: taken out.
- *Seen on the way, harmless, not fixed:* the firing loop in `aiThink` takes a Missile Factory with a finished Missile for a Silo and its order is
  refused every second (`silo.type !== 'silo'` is the check it lacks).

*Open:* texts that promise fewer Missiles.

## The Warden's forts and the answer to a rush, Dec 31 2026 (forts not shipped; the answer shipped, the owner's yes)

**The Warden with real forts** (Warlord): 4 turrets, Walls on 3 sides and a Keep in the first 15 minutes, fewer and bigger marches, and the answer to a rush.
With the Murmur Active its Walls wait until minute 20 by design (`AI_TURTLE_ACTIVE`), so in most bench games today's Warden stands behind none.
- First 16 maps: without the answer 5 v the live Warden's 6; with it 10.5 v 6.
- 24 fresh maps, the deciding set (asked for +2): **12.5 v 14.5, failed.** Against a Herald 3 v 1 of 6, a Steward 0.5 v 3 of 6, the turtler 9 v 10.5 of 12.
  Draws 7 v 5. The likely cause, not measured by itself: the forts' Cement, Alloy and Chips come out of the army while the enemy grows.

**The answer to a rush alone, for every doctrine** (`AI_ALARM`): against a live Herald today's Warlords have 8 to 11 warbots to its 24 at minute 5 and most are lost by
minute 8. With 12 enemy fighting robots or more and 6 ahead, before minute 8, every part goes to warbots until 2 behind.
- 8 short games, 2 a doctrine: lost by minute 8, 0 v 6.
- 48 full games on fresh maps (asked for +4 against a Herald): **12.5 v 3.5 of 16** (Steward 2.5 v 0, Warden 4 v 1, Salvager 3 v 1.5, Architect 3 v 1, of 4 each), and
  against the turtler 7 v 6.5 of 8, draws 0 v 1.

- Sovereign, 4 short games against a Herald with it and without: 0 v 2 lost by minute 7.

**The Warden's marches alone** (no forts; at least 10 robots, 2 more than the enemy, a beaten place forgotten when 3 times ahead), on top of the answer, 16 new
maps, asked for +2: **9.5 v 9, dropped.** A Steward 2.5 v 2 of 8, the turtler 7 v 7 of 8. Over both rounds today's Warden scored 5 of 14 against a Steward.

**Why a Warlord with 36 warbots sat still for six minutes against 24** (the owner's three-way game of Dec 30, at the robot limit). Not proven, the save is from 13
minutes later. Its count for the owner's Command Base (`aiAnswerNeed`, his army put back home, 28 robots) asks for 34, 43 with no Bulwark along (`aiTakeNeed`), more than
it could send of 36. After a beaten attack `aiBattles` also keeps it off the place for five minutes. Ammo is an unlikely cause: over four three-way games of Stewards (minute 8
on) the stores were at 2 or less in 31 to 100% of the minutes, but only 1 to 9% of the warbots were dry; in one-on-one games 0 to 10%.

**Next for the Warden:** find out why it loses to a Steward before changing it again.

## The sharper Warlord: counters to the owner's sealed line, Dec 7 2026 (counters 1 and 2 shipped)

The owner's ask and the scoring rule are under *The rules for the rival and its bench*. The owner settled the sealed
bench (`BENCH_OPP=sealed`, Dec 7): the line sealed first, then crept forward 0.04 of the way at a time, and a real attack
only with 1.5 times the rival's army near the front (and its whole army), or once the rival's last army was wiped.
- Shipped: counters 1 and 2 (`aiSharp`, `aiRoutePrice`, `aiTermExposed`): 24 games 14.5 → 18.5, sealed 8 → 10.5.
- Tried, not shipped: *3, Missiles as the tower-breaker* and *4, specialists while behind* together 14 (a thinner army);
  *5, a forward Nuclear Silo*, *7, bombers clear of Flak*, *8, forward defense* and *a band coming home together*: 17,
  more draws; *the lean economy* on top: 11 of 18.
- **Still open:** breaking a sealed line once the rival stops feeding it; counters 3 and 4 apart, with the Foundry rest
  tied to a Silo that is actually in range and loaded; then the lean economy again.

## A lean, careful rival, Dec 6 2026 (not shipped; the bench's new measures shipped)

`aiLean` (lean civilians, 40 of the 90 kept for the army) and `aiCareful` (marches sized by the enemy's armed army out
to 30 tiles, a bleeding march comes home): main 15/6/3 → v1 12/6/6, v3 13/5/6, Lm and v4 worse on Long haul, v5 more
draws (`rival-experiments/lean-*`). The bigger army either feeds the turtler or holds it off and ends at the cap.
**Still open:** breaking a turtle is the real wall (lean plus careful is worth having once it can break guns); lean
alone with marches sized to the answers that can reach in time (the march's walk, not a radius); field losses (965 of
1778 die out in the field after a march: a band home together). Calls for the owner: whether the bench's turtler should
push less readily.

## Game recordings (step 1 built Dec 10 2026; uploads not built)

Local recording and Replays are in (`js/replay.js`, More → Replays). **The owner's decision (Dec 11 2026): not for now;
nothing is built.** If it's picked up again, the owner's answers stand: a settings switch only (off by default, no
one-time card), no upload key, no install id, Cloudflare R2 for storage, and retention long enough for periodic scans
that gather playing data to tune the rival (about 180 days). Until then, the owner's own exported replays (More →
Replays → File) can feed the same analysis by hand.

The proposal, if revived: a finished single-player game of 5+ minutes, checkpoints dropped (under ~60 KB an hour),
Army Group names blanked, no IP stored; a relay route `POST /rec` into R2 and an owner-only pull; analysis by exact
headless replay on the recorded build (the rival's attacks, losses, shortages, the player's opening), positions replayed
under new rival code against old, and new bench opponents from real play. **Prerequisite, worth doing anyway: a build
id** (the git commit stamped into the page by the Pages workflow and `tools/build-single.js`, kept in each recording's
meta), so a replay can say which version it needs.

## Rail beside the road (built Dec 6 2026)

Backhauls that skip a station a train serves, the 2-tile hose on a Tank Car line and the station's line traffic are in.
**Open questions for the owner:** should the hose be drawn (a short pipe between pump and station)? Should a station's
busy figure be its own share of the trains' time rather than the line's?

## The rival's economy on the big bench, Dec 6 2026 (bench shipped; the economy changes tried, not shipped)

`tools/warlord-bench-set.js` (24 games) and `BENCH_JITTER` shipped. Tried against main 15/6/3: *the `AI_THIN` counting
fix* 12/9/3 (the Foundry 3 points less busy); *F1, the fix and Freight Trucks for far fields* 15/9/0; *F3, Trucks alone*
11/9/4 (more Alloy, no more army: on Long haul the bot limit caps it). Branches `rival-experiments/econ-*`. **Still
open:** the bot limit on Long haul is the real cap (fewer staffed buildings standing idle, recycling the Workers of
buildings that wait, Trucks only where they replace more than 1.5 Haulers); Chips by trade when Taps are far.

## A sharper rival, Dec 6 2026: feeding the Foundry, breaking guns, guns at home (tried, not shipped)

What does hurt a gun in the game as it is: warbots, Torches (fastest) and Bulwarks leading them, a Vulcan Bomber's bomb
(14 off a building; it skips anything a Flak Gun covers), and a Missile (24, from a Silo within 22 tiles). The turtler
runs the rival's own AI code: a change that should not be the turtler's too has to be kept off for colony 1.
Variants e1 to e7 (the chain fed, guns at home `aiHomeGuns`, bombers on the guns `AI_SOFTEN`, peeling `aiPeel`): none
clearly better than main on 10 games (main T1 R7 –2; e2 T2 R7 –1, faster), each made new draws in the AI sample. Kept
locally as tags `t-e1` to `t-e7`. **Still open:** a bigger bench before a war-side call; a Depot by far Mines and Taps
with a Truck or Road Train trunk home; Fuel on Long haul sized to the carrying (`AI_FUEL.perBot` is 0.13 a robot, and a
Hauler on a 40-tile run burns more); breaking a turtle's guns (Torches and Bulwarks leading, the outer guns first,
Missiles from a forward Silo); guns at home only while the rival's army masses within reach of the base.

## The Warlord bench, Dec 5 2026: the rival against a player who turtles, then pushes

`tools/warlord-bench.js` and three rules shipped (README: attacks sized by what answers them, a losing march comes home,
megastructures only with parts to spare): turtler 5 → 1, rival 3 → 7. Tried and set aside: *bracing for a push*
(`aiBrace`: holds AI bases that should fall), *a march's clock from its flag* with 8-minute storms (a new draw), *answers
alone*. **Still weak / open:** the Foundry waits for Alloy or Chips three quarters of the time; Long haul wins come late;
marches on far forts called home (150 s) before they get there (worth another try with the storm part left out); 0 to 3
guns at its Command Base when a push comes. Calls for the owner: whether the turtler should stay at the level rate (the
human rate makes the bench a rout).

## Late draws, Dec 5 2026: Seas landings fixed; "pave this first" tried and not shipped

The Seas fixes shipped (`aiSeaStrand`, `aiSeaFetch`, `aiSeaLead`: draws 1 → 0 on the 10 Seas games). *Pave this first*
(`aiPaveFirst`, `nextPaveTile`: the road to a far Mine or Tap first): works as meant but draws 3 → 3, games of 55+
minutes 3 → 5. **Open, for the owner:** a late rival that takes a Worker off a building for its far road (rather than
waiting for a free one), or fewer, richer far sites, would be the next economic thing to try; or a hard finish. Still: 7
Warlord on Seas runs to 68.6.

## The Streamliner and rail raids (built Dec 5 2026)

The Streamliner, taking upgrades off (**Remove**) and rail raids are in (README). Open:
- The ride estimate is about 5 to 10 s pessimistic for train rides (boarding counted one after another); recommend leaving
  it until players ask.
- If the owner wants rivals to raid each other's railways in AI games, their raids would have to accept a guarded spot
  (track was torn up in none of 47 games).
- **Open, the owner wants to revisit later (Dec 5 2026):** Workers lay track tile by tile like roads (instead of track
  appearing once paid), so raided track needs a Worker to walk out and re-lay it; it would slow the rival's railways too,
  so measure. Owner: revisit after rail raids are in.

## Long Haul: Seas (built Dec 4 2026)

**The owner's calls of Dec 4 2026:** no bridge, track or pylon over the deep sea; Large the smallest size; 1.05 by 1.75;
Mass Drivers unchanged; no rival Cargo Planes or Airships yet; the rival guards its island Port, builds its industry
there and adds a second Container Ship; players get Keep N Workers here on a Port (all built). Open: the rival flying
across here waits for the destroyer and coastal guns (see *Logistics plan*), which change landings.

## The rival's spot search on big maps (Dec 18 2026)

- Made quicker with the same results (README, *The rival's building spots on a big map*, and *No long steps*, Dec 22).
  What a search still costs is mostly the map of road costs (`roadReach`) and `canPlace` over the colony's land (out on
  no-one's ground, every tile in reach).
- *Not tried:* keeping that map from one think to the next (it hangs on deposits, Workers' claims on them, scorch, tides
  and buildings, which change all the time: no counter tells when it's stale), and splitting the search over several
  ticks (the half-done search would have to go in the save, a cost map per rival, and the rival would build later:
  a change to its play, for the Warlord bench).

## Freezes: what is left (Dec 22 2026)

- The simulation (README, *No long steps*; `node tools/step-time.js`; measured again Dec 24 2026, times on a busy
  machine). On Planetary (Long haul seed 7, two Warlords, 32 minutes) the five longest steps
  (160 to 178 ms) were a squad of up to 15 robots each looking for its own way across the map, 210,000 tiles in one step:
  spread now (`ROUTE_GO`). What is
  left there, and all of it late on Immense (four Warlords at minute 43), is the rival's think, 40 to 80 ms of one step: one
  spot looked for for one building (`aiSearchSpot`, half of it `roadReach`) and the cheapest road with Ramps to each cut-off
  site (`aiRoads`, `aiRampCut`, `pathRoute`: 12 ms a search).
  *Not done, js/ai.js, and each lets a rival decide later, so it needs the Warlord bench:* (1) one think makes one spot
  search with a map of road costs of its own: `aiFindSpot` counts them for the think (as `P.routeCache.w` does for ways),
  and past the first says "next think" the way `AI_LATER` does, without writing `P.noSpot`; (2) `aiRoads` does not start
  its Ramp searches in a think that has made such a spot search; (3) `aiMoveUp` and `aiMend` hand `aiFindSpot` the plan's
  `spotMemo`, so that they share its road costs while nothing
  has been put down or paved since (this one plays the same game).
- The interface: baking a Planetary map (`bakeMap`) takes a second or more at once, on entering a game and again as
  late art comes in (`js/main.js` spaces those out). *Not tried:* baking it in strips over several frames.
- *Tried and dropped:* the route budget (`ROUTE_WORK`) on every size of map. It only bit a few times a game on the
  smaller ones, freed little there, and sent games another way (Warlord bench 12.5 against 13.5 of 21): it is for the
  big maps only.

## Long late games: what stalls them (investigated Dec 2-4 2026)

Why AI-vs-AI games on big maps run long: both economies run dry, Alloy goes to megastructures first, storms bleed out
before they go in. Tried, none kept (each made a draw of a game that ends today): the Ammo Plant at Normal while Ammo is
short (3 draws in 20), megastructure sites at Normal, late storms from every fort, storms sized for the enemy in the
open, the first gun on the band's way as first target, storming from 55 minutes with a lead of 4, holding far Mine sites
while their road is paved (`aiGatherHold`: 4 draws). Shipped Dec 4: Mine and Tap spots by what's left, more Haulers for
full gatherers (`aiHaulMore`, `AI_DIG_SPOT`); the owner accepted draws moving to other games. **Open:** a hard finish
(a rule the player would see: e.g. from an hour in, a rival ahead gathers everything for one storm; it needs its own
design); far roads still wait for a free Worker. **The owner's calls (Dec 3 2026):** container loading times stay as they
are (`CONTAINER.loose` 0.06 s, `lift` 0.18 s). Changed Dec 17 2026: `lift` halved to 0.09 s (below, Containers).

## Work under fire and Collect crates under fire (built Dec 2 2026)

**The owner's calls (Dec 2 2026, as recommended):** Horde starts with Work under fire off (one key per site); no
drag-a-box area version for now (the colony-wide crates switch and the flags' areas cover it); the U key toggles it
only while a building's panel is open, else it opens Your robots. The rival's flags and Haulers still don't use
Collect crates under fire (their loot rules were tuned on their own).

## Pipes and the Command Base's Ammo (built Dec 1 2026)

**The owner's calls (Dec 1 2026, as recommended):** the rival keeps its 10 Ammo at its Command Base; Drop Outposts and
Crawlers keep their 4. Open: the rival rarely has two stores on one pipe, so storage sharing almost never runs for it.

## Workers based at a Depot (built Dec 1 2026)

The owner's calls (Dec 1 2026, all as recommended): keep the urgent rule, the fixed 16-tile reach (no per-Depot
setting), and freeing a Worker off the least useful building; the doctrine audit's flip (the Steward now beats the
Herald, 16.6 min, where the Herald won at 17.8) is accepted; no Keep N on Outposts for now.

## Troop Carriers (built Dec 1 2026)

The owner's calls (Dec 1 2026, all as recommended): the rival's use stays as it is for now (revisit once its marches
are bigger); speed and cost kept (at a plain truck's pace the walk-or-ride check almost always said walk); Workers ride
the train passenger car, not road carriers; no escorts (none lost). Open (art): its own headlight image (it borrows the
truck's beams, the same cab) and a Barracks drawing with the bay built in.

## Train cars (built Dec 4 2026)

The Troop Car and Tank Car are in (README). **Decided (Dec 5 2026, the owner's call "do C"):** the rival's trains stay
freight; it fits a Troop Car only if rides would ever pay (four versions of a longer line to a far fort, Long haul 7 and
21 Warlord: not one ride paid; work kept unpushed on `rival-rails`). Still open if wanted later: (a) quicker rides
(shared with players' Troop Carriers), or (b) a rival that gathers at home and sends its army by rail to a forward
station.

## Fuel for a squeezed rival (built Nov 29 2026; the owner kept all three calls)

Fuel crews first, lean on Fuel and a deadly road are in (README). The owner's calls (Nov 29 2026): crews first is the
rival's only, not a Fuel Station setting for the player (not now); a breakout to soil or a seep for a rival squeezed
dry, not now (rare outside these test games).

## Workers choose jobs by the walk (built Nov 29 2026)

Calls left for the owner: a site past everyone's walk and back on a charge is left waiting (it says why) rather than a
full Worker going anyway and running flat (a one-line change in `walkPick` if wanted otherwise); paving, crates and a
Ramp site keep their old picks.

## Rail on Long haul, and a Dropship that fetches stranded bands (built Nov 29 2026)

Calls for the owner:
- **Rail on Long haul as built lays lines that carry little in a war.** Keep it, narrow it to a rival well ahead, or go
  further: a far hub built around its station (its Mines and factories touching the station, joined by conveyor) so the
  trains have loads. Recommendation: keep it, and try the hub next if you want rail to matter in war games.
- **The rival's fetching is on The Graveyard only.** On The Ring and Orbital platforms it was left off; if the owner wants
  a rival's idle landed bands to press on, that is its own call (with a home grace like The Graveyard's
  `aiGraveHomeShut`, or games on The Ring will often end by 15 minutes).

## The relentless rival (built Nov 29 2026)

Breakout, war first, restart, sally, pressure, more Cement Works, surrender later and Fuel sized to its robots are in
(README). Open: a Trade Post past its walk is still out of reach (a breakout to a Trade Post's ground was not built,
only to Ore and Crystal); the breakout's numbers (4 free deposits, 33 tiles) are a guess.

## The Barracks (built Nov 29 2026)

The owner's answers (Nov 29 2026): a Barracks' warbots go out against enemies close by, "fine as is"; no Barracks for
Easy rivals, "idk, maybe not" (left as is for now); it costs Fiber, "nah fiber is good and cheap" (kept); the art is
the Rack Yard.

## Accounts: progress across devices (built Dec 2 2026)

**The owner's calls (Dec 3 2026):** the Graphics level does not sync (each device keeps its own); the Autosave keeps
syncing as built; Ironman campaigns are never offered as a choice (the copy played further stays). Not synced (yet):
restore points, cloud-save codes, the relay address, the Missions' last-used tab. **The owner's to-do:** before leaving
Testing mode in Google's console, add the privacy page (https://terrafall.app/privacy.html) and publish the app (README
has the steps).

## A rival's road outside its land (fixed Nov 29 2026)

Open questions: **both sides may do it**, so a road out in no-man's land can be marked back and forth (a rival AI marks
nothing today); should a free mark take a live enemy highway just outside its border, or should it need the road cut off
from its owner's land first? Should the arrows tool and ripping up follow the same rule (they still need your own road
or your land)?

## Plans never block another colony (the owner's rule, Nov 28 2026: built)

The owner: "I can't plan/build a road when an enemy has one planned in the same spot. I should be able to no matter who
plans what." Decided: a plan (road, bridge, tunnel, track, pipe) never blocks another colony; only what is built does
(roads, track, pipe, buildings and building sites, which are real buildings). Two colonies may plan the same tile; the
first to build it has it and the others' plans there are called off and refunded; a rival plans again around a tile you
took. Calls made, **agreed by the owner (Nov 28 2026)**: a building site (a Wall or Ramp site, say) still blocks even with nothing
delivered yet; an Express lane drawn over a tile a rival planned first is planned as plain road (the lane mark is the
first plan's); a rival's plan under a building you put up is refunded to the rival.

## Removed maps (Nov 28 2026)

Removed at the owner's request (Nov 28 2026): Fault Line, Canyon Maze, Pinwheel (never played). Their slots in
`SHAPE_PRESETS` stay (marked `removed`, with a stand-in: Rift, The Narrows, Crossroads); old saves on them still load.

## Logistics gaps (built Nov 28 2026)

Open: whether a rival should keep Fuel in its Fuel Tanks (tried 20 Crude: its Tankers shuttled Crude to and fro and a won
game ended 15 minutes later).

## Logistics plan (the owner, Nov 28 2026)

Logistics gaps, rail signals, containers and Long Haul: Seas are built. **Every step must be used well by the rival
AI**, checked with AI-vs-AI games, not just built. Mass Drivers: left as they are for now (the owner will decide later
whether the sea should be wider than their 50-tile reach).
**Owner, Nov 28 2026: later, add a warship / gunboat and coastal defense guns** (today nothing armed sails: ships
are only sunk by land guns, Missiles and bombers). To design with Long Haul: Seas: a gunboat built at a Port that
escorts convoys, hunts cargo ships and shells the shore; a coastal battery, long reach over water, to guard Ports
and landing beaches; the rival AI escorts its shipping and guards its Ports with them. **Owner: the warship is a modern
destroyer** with a main gun turret (ships and shore) and a **laser anti-aircraft gun** (shoots down aircraft and
Missiles near it), so it can cover a convoy or a landing from the air too. Needs containers phase 2 (Ports and ships),
so build them together.
**Built Dec 21 2026 (branch `naval-war`): the Destroyer and the Coastal Battery** (sim.js "Warships", `DESTROYER`,
`BDEFS.coastal`, `aiNavy`; README *Warships*). The calls made, for the owner to confirm or change:
- The Destroyer: 60 hit points, a little quicker than a Container Ship, six yard rounds of 2 Alloy, 1 Chip, 1 Fuel.
  Main gun 7 tiles, a shell every 2.4 s (7 to a ship, 5 to a robot on the shore, 4 to a building); a magazine of 30
  shells rearmed with Ammo at a Port (5 an Ammo; a Port keeps 4 Ammo once there are Destroyers). Laser 4½ tiles, every
  0.35 s: shoots down an enemy Missile in flight, or burns an aircraft for 4 (a Vulcan Bomber has 16). Orders: move,
  hold, attack, escort, patrol, home; it heads for a Port by itself when badly hurt, dry or out of shells, and takes its
  order up again after.
- The Coastal Battery: 8 Cement, 5 Alloy, 2 Chips, armor 60, on the shore beside open water (a defense: inside your
  border). 10 tiles against ships (warships first), 12 a shell every 2.6 s; it also shells robots on the shore within 6
  (the beach), never aircraft. Ammo, 3 shells each. Measured: it beats one Destroyer, two take it losing one, three take
  it with one badly hurt.
- Ship against ship: shells land on what they're aimed at (they follow it in flight), so there are no misses; open: a
  chance to miss a fast ship far off, and splash on ships close together.
- The rival builds them only where its Ports share water with an enemy's Ports or ships; caps by level (one, two,
  three Destroyers; one to four Batteries). Open: Destroyers escorting its Container Ships on Islands and Lakes (it
  escorts what sails; most of its shipping is Ferries), and a rival Destroyer screen for a beach landing's approach.
- Rival naval play, Dec 21 2026 (`aiNavyYard`, `aiNavyDry`, the Port's held Ammo and Fuel, `navalArmPort`): measured on
  all-computer Warlord games (Long Haul: Seas and Islands, seeds 3, 7, 11, 21, 70 minutes) its Destroyers were short of
  three things: parts (the yard built every Ferry and Container Ship first, the Foundry ate the Alloy and Chips), Ammo
  (a Port's 4 were carried back out to Outposts; its Ammo Plant sat paused for a founding kit or an upgrade while its
  Outposts held 30 and more; an island Port has none unless shipped) and Fuel (one tied up with 70 to 80 waited for ever:
  ships fill up only under 70, it went at 80). Open: the Alloy itself is the limit on these maps (a Destroyer is 12, the
  Ammo Plant waits on it too); Outposts' Ammo hoard; a Destroyer screen for the beach landing; Coastal Batteries shelled
  with a landing's warbots as the land support (`battLand`) rarely comes up, as its landings go where no guns are.
- Open for later: the Destroyer in the Ship refits (Mk II/III), a recall-to-yard button on the Port panel's Ships list,
  sound of its own (it uses the shot and laser sounds), and morning and evening renders for the art (graded from day).

## Containers (phase 1 built Dec 3 2026)

**The owner's calls (Dec 3 2026, as recommended):** the yard stays on its building's own tile for now (judge it in
play; proper art can fix the crowding later); Y stays the key; yards stay allowed on the Command Base. Not built: phase
2 (Ports, Airfields, ships and aircraft) and phase 3 (one crane per yard with a queue, a real stack of boxes waiting
that raids can hit in place of `yardStack`, crane upgrades). The yard's art is in (Dec 13 2026, ART_GUIDE Batch 48);
open: a `yard-crane-site` (the portal in scaffolding while it goes up), and whether the yard should move off the
building's tile now that it is drawn as art (it covers the building's front left).

**Are yards worth it? Measured Dec 14 2026 (nothing changed in the game).** Verdict: in real games, **no measurable
economic effect**; they only matter on a busy line, and nobody's lines are busy.
- *Warlord bench*, 72 games (the 36-game set at jitters 0-3), the rival with yards as now against none
  (`BENCH_RIVAL_YARDS=0`, `AI_LOGI.noYards`): **40.5 vs 37.5** (31/22/19 vs 30/27/15; jitters 0-1 19 vs 17.5, 2-3 21.5
  vs 20); sealed + fortress 18 vs 16.5. 61 of the 72 games play out the same: the rival ordered a yard in 17. Of the 11
  that differ, 5 change result, all toward the yards (4 losses to draws, 1 to a win), all on Long haul. Not freight:
  the rival's trains delivered the same either way (0.4 goods a minute over a game, 0.7 by minute 45; its trucks and
  trains together 6.2-6.4), 5% of it boxed; the Foundry's waits the same (Alloy 26-28%, Chips 27-30% of looks in both
  arms, Alloy and Chips made within 1%). What changes is timing: the yards come first in `aiFreightUps`, so without
  them its Long Train refits start minutes earlier (e.g. 22.9 vs 37.9 min), and in the flipped games its army at 45
  minutes was smaller (3 vs 16, 11 vs 26). **Open:** whether early Long Train refits hurt the rival (a bench of its own).
- *Economy alone* (two Warlord colonies played to 25-40 minutes, then the AI stopped and the armies taken off, the same
  save run 30 minutes with no yard, yards on every Rail Station, and on every Station, Depot and Command Base): Alloy
  and Chips made the same within 1-5% each way (Long haul 3: Alloy 303/300/303 and 231/231/228; Long haul 11: 375/378/378
  and 102/99/102; Standard 5: 186/186/177 and 84/84/81). All the handling time of a colony's trucks and trains over 30
  minutes is 10-53 s; yards everywhere save 0-10 s of it. (Long haul 7 read 431 goods made without yards against 696
  with them, but without yards and the loose time at 0.05 or 0.07 s it made 692-728: a stall in that one run, haulers
  piled up at the chargers, not the yards.) The rival's railways mostly stand: on Long haul 11 and 7 its trains carried
  nothing in 30 minutes.
- *The sum:* a yard saves 0.0375 s of vehicle time a good (0.06 loose against 0.18 for a box of 8). It pays only where
  that time turns into goods, on a line run flat out: a Freight Train on 50 tiles carries 89.6 goods a minute between
  plain ends and 95.2 between two yards (+6%), so a yard earns back its 4 Cement and 3 Alloy in about 2.5 minutes; on
  20 tiles 140 against 168 (+20%), about 30 s. A Road Train: 54 against 60.8 on 50 tiles (+13%), 90 against 109 on 20
  (+21%); a Freight Truck +5%. On a line at a few goods a minute, never.
- *Tuning, if the owner wants yards to count (option 1 shipped Dec 17 2026, below;* flat-out shuttles, 50 / 20 tiles, plain ends to two yards):
  1. `lift` 0.09 (from 0.18): Freight Train +13% / +32%, Road Train +19% / +24%; nothing changes without yards.
  2. One box more for a train loaded at a yard (Freight Train 8 boxes, 64 goods against 56; Road Train 5, 40 against
     30): Road Train +41% on 50 tiles; nothing changes without yards. (Not for the Freight Truck: one box more doubles
     it.) It overlaps the Cargo tech and the Long Train.
  3. `loose` 0.10 (from 0.06): yards +21% / +43% on rail, but by making plain ends slower (a Freight Train on 50 tiles
     89.6 to 78.4, -12.5%): the least fair to players without yards.
  A cheaper `cost` alone changes nothing: the cost is already small. None of these helps where lines stand idle, as the
  rival's mostly do: the bigger lever there is getting its trains to carry. (Scripts and results:
  `BENCH_RIVAL_YARDS=0` in tools/warlord-bench.js, which also logs each side's deliveries by vehicle as `frt` in its snaps.)
- **Shipped Dec 17 2026 (the owner's call): option 1, `lift` 0.18 to 0.09.** A Freight Train's 7 boxes take 0.63 s an end
  (3.36 s loose); flat out on 50 tiles a Freight Train carries 100.8 goods a minute between two yards against 89.6 plain
  (+12.5%), a Road Train 64 against 54 (+18.5%); turnaround 5.3× and 4.9× (`tools/containers-test.js` §4, now 4-6×).
  Nothing changes without yards. The drawn crane now moves two boxes a lift (`yardPer`, `YARD_CYCLE` in js/render.js)
  so a cycle still takes 0.18 s and stays legible; the sim is unchanged by that. **Open:** whether the rival's yards now
  shift the Warlord bench (not re-run; its lines mostly stand idle, so likely little).

## Space: The Ring, Orbital platforms, The Graveyard, The Void Fleet (built Nov 27-28 2026)

The owner's decisions still in force:
- **Salvage gives Alloy and Chips** (no "Accord parts" good). **"The Arbiter"** is the Graveyard's prize. **Gunship
  lasers hold a Command Base or Keep at a third of its armor**, like bombs. **Only Point-Defense and Gunships hit craft
  in the air.** **Curved orbits, not straight lanes.** **Space art loads only on the space maps.** Workers landed by
  Dropship give a foothold for **any building, not Outposts only** (Nov 27); **warbots landed as a foothold: yes** (Nov 28).
- The Graveyard (Nov 27-28): **two players only**, for good; **longer games** (taller map, 5-tile gaps, dearer
  Viaducts); **salvage trimmed** to 8 Alloy and 5 Chips a wreck, the Arbiter 3 Alloy and 2 Chips every 30 s; **rivals
  jam** a rival's hold of the Arbiter; **rivals land Drop Outposts by Shuttle** on The Ring and Orbital platforms too;
  **more Stone on the home hulks** (`GRAVE.stone` 600); **the 22-minute grace on a home hulk applies to a human player
  too** (kept as it is, Nov 28).
- The Void Fleet: the Flagship is a vanguard Carrier's **tender**; capital ships have **shields on top of health**;
  Gunships join **Army Groups** on every map; air units stay banned out in space; losing your Flagship on The Void Fleet
  loses the game. **Decided (Nov 28 2026):** the rival's Flagship closes in at 45% of its hull (`AI_VOID.duel`); a
  Crystal reserve on each home station (`VFLEET.reserve`); the wing fills first; Hollowgate's surface colonies keep no
  Ore near them, by design.

Open:
- **Thin loops on The Ring:** a smaller `DRIFT.clear` (one tile's step) would allow rounder loops nearer the rocks.
- More derelict kinds.
- A Flagship over its own station is covered by Point-Defense and Disruptors, which makes the defender strong: the
  balance wanted, or should the station guns reach less far up?
- The Void Fleet's split leaned 8 to 4 then 7 to 5: likely seed noise, to watch.

## Clear ground (built Nov 27 2026)

Open questions: should a boulder drop its last Stone as a crate? Should Clear also pull up crops? A crew limit of its own
(it shares the Road crew)? Confirm before destroying a rich Ore or Crystal field?

## Terraforming stage 5: big projects and greening (built Nov 27 2026)

The Reservoir, the Leveler (and its Raise a ridge), the greening meter, Made ready and co-op greening are in (README).
**Not built (for later):**
- The ridge: a **ridge that curves** (a tile at a time, like a sap); a **ramp left at an end**; whether the rival should
  ever **raise one across a choke**; the lore line "Embankment, to standard. The standard did not say against whom." (for
  the owner); the boom **turning smoothly** between its four headings (more renders).
- **Contingency: greened territories carry over to the globe** (painted green, a GREENED row, the planet's share, a
  campaign goal such as "green a quarter of Ithaca I"). Not now.
- Versus greening: the owner said Versus doesn't need it.
- The Greening panel's history beside the Statistics graphs.
- Should the banks reach further, or the lake raise the water table around it? (2 tiles deep now.)
- Watch in play: if 60% comes too quickly, raise it, or stop counting graded ground and soil short of rich.

## A lighter dusk on slow devices (built Nov 27 - Dec 2 2026, Auto only)

Open: the thresholds (33 and 20 ms) are a guess, to tune on a real machine; the light grade's sun side is a little less
bright than the full grade's. **The owner's call:** the evening is still about twice the night's frame (the sunset's two
soft-light passes, the long shadows, the cloud shadows); the next step would be a lighter evening for Auto only (say,
the cloud shadows gone once the light grade is in), which changes the look. Recommendation: leave it, and check a real
frame rate on the owner's machine in the evening (Chrome's DevTools: Rendering, Frame Rendering Stats) first.

## Economy balance audit to-do

The audits are in docs/economy-balance-audit.md and docs/economy-audit-nov26.md. Left:
1. **Opening fairness:** a 1v1 game always updates colony 1's units first (Teams alternate).
2. **Recovery after setbacks:** a road cut held under enemy guns or raiders, still to run.
3. **Investment payback:** roads with Trucks, Express and rail, and trade, on routes suited to each.
4. **Doctrines:** is the Warden's drop on the two-seed tournament these seeds only, or does it need the push the Steward
   had? Include human replays when available.
5. **Long Haul 2v2:** two of four games now reach the hour.

## The Economy panel (built Nov 26 2026)

Open: should **Join the roads** also look past the first split (a chain of three networks), or offer a Port and Ferry
where only water lies between? Per-building throughput (goods a minute each) would make the link widths exact; it needs
a counter in the sim and the save: worth it? The History tab's buildings list scrolls in its own box on a short screen:
fine, or page it?

## The Workforce panel and priority ladder (built Nov 25 2026)

Decided by the owner (Nov 25 2026): builders kept free on Manual (1 Worker, not 2; Building sites' At most 0 keeps none);
minimums fill faster; pins against full storage let the Worker go after 10 s and come back first; presets (Economy, War,
Build-up and three of the player's own, per device). Open: share a preset with a friend (a code), or keep them in the
cloud save; a ladder per Outpost area (far-off bases); the ladder's effect over time (Workers per row in Statistics).

## The cinematic main menu and the coral game (built Nov 24 2026)

Open: RUBICON's red still sits close to coral in the callsign block (worth a look in play).

## Aiming defenses (built Nov 23 2026)

Open:
- **Selecting several buildings.** There's no box- or Shift-select for buildings, so Shift+right-click stands in. A real
  multi-select (a box round defenses) would also help turning a row of guns off or on together.
- **Armored trains** keep picking their own targets: worth an Aim on the train's panel?
- **The rivals** don't aim (their defenses pick as before). A Warden that focuses its guns on a Bulwark would be a
  sharper opponent.
- Should an aimed defense also hold fire at everything else while its target is out of reach (a "hold for it" mode)?

## Safe routes for goods carriers (fixed Nov 23 2026)

Open: should a Hauler crawl around a short gap after all (with no safe way, they wait)? A short memory of where enemy
warbots stood (a decaying sightings map, saved for multiplayer), so a road a rival keeps guarded is avoided between
sightings too? An extra cost on a rival-owned road anywhere?

## City layout and a siege gun (built in November)

Feed links, the Keep and the Trade Terminal are in. A neutral, shared exchange the rivals
compete over is built (Dec 11 2026: one Trade Post to a map, held to trade, one market board for all; see Trade
routes below). Still open: contracts for Chips or Ammo.

## Redraw the code-drawn art through Claude Design (the owner, Nov 23 2026: the plan)

Everything the game draws live in code, with no images, looks plainer than the rendered 3D art. The owner's call: redo
it all, one piece at a time. Each piece starts as concepts on a Claude Design canvas (the Terrafall Art design system),
the owner picks or marks them up there, and the chosen look is then built into the game (rendered with `renderer/`
where it can be an image; where it has to move or follow the map, such as roads or rain, the code keeps drawing it but
to the approved design, with new textures and sprites). Done: 1, the Contingency globe; 2, Passenger Town's buildings;
also the Grader and Earthworks and The Ring's backdrop. Left, in order:
3. **Weapon effects:** laser beams, muzzle flashes, the white blast flash, tracers, missile trails, impacts.
4. **Sunsets, sunrises and the sky light** of each biome.
5. **Weather:** rain, snow, sandstorms, fog, storms and lightning (the Atmosphere Engine's too).
6. **War scars:** craters, scorch, burnt ground, wreck debris.
7. **Roads, Express lanes and their sign gantries,** rails and pipes where code-drawn.
8. **The Murmur's tunnel ridges, oil puddles, night light pools.**
9. **The robots' work animations** (welding, paving, drilling, scything): small tool sprites.
10. **The menu planet** (its shading, lights and clouds still to do), **the minimap** and **the interface** (panels,
    buttons, icons).

**The Ring's space backdrop**: settled with the space maps' new look (below, *The space maps' look: what is left*).

## The Walking Factory (built Nov 23 2026)

Taken out of the game Dec 27 2026: the owner doesn't like the map. The code, art and mission are kept (README, Removed map types).

Open: a loop that pauses at each colony's side, or a figure-eight through the middle for two players; let colonies build
inside the loop, or allow roads only; other output (robots by stage of the game, crates dropped as it walks, production
that speeds up the longer it's held); armor that guns can knock down to stall it for a while; B's lit deck ring and knee
lights for a "still running" feel at night; a Warbot seen rolling down the chute as one is built. Balance watch: holding
it early snowballs (the cap of 5 and the 50 s line are the knobs). Where it stands on Ithaca I is the owner's to place.

## Army Groups (stages 1 and 2 built Nov 23 2026)

Open: **Escort** (not approved yet); a target *mix* (12 warbots, 2 Bulwarks: groups take any army unit); should the main
army march as a group; Retreat for the whole group as an option; a waypoint route for Raid's way in; should a group's
units garrison inside an Outpost home on Hold (they stand beside it now); should the Army panel's Attack/Hold be able to
draw on groups.

## Fronts (built Dec 17 2026: the owner's "theater of war")

Built: automatic fronts (one a rival, plus loose ones, at most 4, and Home), a key for the front in view (; since Dec 23,
F before), twice for every warbot, the command view and minimap drawing, rename / pin / merge by hand, and reinforcements
by front (If needed, Send here, None here). Their cards and numbers went on Dec 23 2026 (the owner: "I am confused what I
am seeing here"): the column shows armies only and a front is a name on them, F steps through the armies. Open: fronts kept in a **save** (they
are this device's only, worked out again after a load; names given by hand are lost); a **target size per front** for
reinforcements (now: the weakest one, or the one marked); fronts drawn as **areas** (a hull) rather than rings; a front
for the **Murmur's nests** as its own anchor; a phone layout for the cards (hidden on the upright Command Deck row).

## Three new maps (built Nov 2026)

- **Orbital platforms.** Open: **four players** (a deck each round a middle deck); **more layouts** (a ring of decks, a
  long chain); **bridges that can be destroyed** (or a bridge that jams) and a Warbot or Missile attack on a control box;
  **raising with a Worker on it called off sooner**; whether boxes need a cost or a cooldown per colony; a **mission**
  teaching the bridges; a rival that **sends a squad to hold** a contested box. Backdrop: a **view that differs per planet
  seed**; a **ringfall streak** now and then; the Wren or a Carrier passing over.
- **The Ring.** Open: **drifting rocks** (the owner likes the idea as a later one; spans would need to hold or fail);
  **three and four players**; the rival flies Cargo Planes but builds **no Airships or Mooring Masts** and drops **no
  Outposts or supplies** (an Architect's Airship line to a foothold on the rival's asteroid is the natural next step);
  whether the Ring needs a **mission**.
- **Hollowgate.** Open: **three players** (parked: the owner will decide whether and how the split of three comes back);
  **more entrance layouts** (a mouth that opens or collapses, a drop shaft, a natural bridge over the wall, side by side
  gates, more than three); **caves with more to them** (underground lakes, floating Crystal masses and ceiling tremors as
  in the Hollow, a Murmur mound under the middle, the Bloom's veins as an optional Fiber source); **entities in the
  caves' own light**; **the caves for the Ring**; a colony on the wall's top; a Ropeway kit for an inside colony; the
  rival's mouth rush sooner; a mission. The mouths' look: B (an Accord adit, which would add history LORE.md doesn't
  have) or C; a look per mouth size; a ridge along the wall's long faces.

## Passenger Town (built Nov 22 2026; the owner's decisions Nov 23 2026)

Open: a mission goal (*Join a road to the town's old avenue*), recommended, not asked; the three-player town's diagonal
avenues are staircases on the grid, so a Hauler's trip along one is longer than straight down the first colony's.

## Contingency campaigns (built Nov 23 2026)

Open for the owner: is 5 the right number of slots? Should a finished run stay in the list (as a record, with its ending
to reread)? Only one battle can be under way in the normal game save; another campaign's is kept aside, but the main
menu's Continue only ever shows the latest battle.

## A Murmur nest fights back (built Nov 23 2026)

**Decided (owner, Nov 23 2026): Mortar Pits must not destroy nests themselves;** they stay as they are (a
Mortar can still shell the guards, which raises the alarm).

## The Dam (built Nov 23 2026)

Open: an asymmetric two-player version (one colony up, one down: a different plan for each side); whether shells should
chip it too, and whether a burst should need warbots at the end (a Missile floor, like a Command Base's); a Cement cost
per point repaired if repair proves too cheap; whether roads off the river's path should wash out too; the rival doesn't
yet avoid building in its own flood's path; whether the Pathfinder built dams is the owner's to say. **Not built:** Flood
season (the planetary event) and a dam that can be opened on purpose (a spillway gate); a rendered sprite (drawn in code).

## The owner's notes, Nov 21 2026 (for later)

- **Hollow seed 12 stalls again** (75 min, AI vs AI): the rule that fixed it (a rival's own dismantled crates not hauled
  first, `collectCrates` in js/sim.js) made a reloaded save play differently (murmur-forms-sim-test), so it was undone.
  The likely cause is cached road-network state the crate path reads; find it, then bring the rule back.
- **The Harrow** (built; the owner: keep the slam and its strength, its crater stays a tunnel exit). Open: whether a
  second roll comes much later; whether Arc Casters should heal it; whether its death should do something (stun robots
  around it as the core bursts?).
- **The bolder Murmur on Active** (built Nov 22). Open: whether the late horde should grow past the 7th night; whether
  the Harrow should lead a horde; the hunt in missions other than *What Comes Up*.
- **Leaderboards for the Daily and the Weekly Planet: in the game since Dec 26 2026** (`js/leaders.js`, `relay/src/leaders.js`; README.md, *Leaderboards*). They use
  Sign in with Google in place of a hidden player ID, so a person has one entry and can delete it from any device. A time is judged by the
  server's clock and its recording at once; the best three of a board are played again by a GitHub Action every six hours, as the
  free plan has no room to run the game. Open: check more than three (Actions time is free, so the limit is only patience); going back less than three minutes in a save, or to
  a save on another device, isn't noticed; a time past the tenth place loses its recording, so one that comes up again later can't be checked: it stands without a tick, and the check's run fails and names it until the owner takes it off (`remove`) or lets it stand (`back`); all-time boards, streaks and per-Mission times (below) are not built; whether a Weekly with
  a Sovereign should show it on its board's tab; **Watch** plays a game with today's version of the game, so one from before an update
  that changed the rules goes another way (the replay's bar says it may): keep the winning games' own versions on the site?
- **Global leaderboards (the owner, Nov 21 2026: for later, for when the game goes public): the first plan.** Built on the relay's
  Cloudflare Worker (a small table of scores + a page to read them). Scores are proved, not trusted: the game is
  deterministic, so a submission carries the day's setup and the player's orders, and the server (or a nightly job)
  replays it and only then accepts the time. Steps: (1) the Daily Planet board, no accounts: a hidden player ID made on
  the device and a chosen display name (lost if the browser is cleared); (2) all-time boards (Daily Planets won, longest
  daily streak) and per-Mission fastest clears, later a Versus ranking; (3) optional accounts (passkey or an email link,
  no passwords) that also carry cloud saves between devices. Plan for a name filter and a way to hide names, a short
  privacy note (only ID, name and scores until accounts), and Cloudflare's free tier covering it.
- **Seizing megastructures** (built Nov 24). Contingency (owner, Nov 24: "carry over to you maybe"): a seized one carries
  over to the globe; revisit if it makes megastructure territories too easy a prize. Open: 40 s to seize, a quarter of the
  cost, back online at half armor (is Arrival City now too easy to hold?); a knocked-out look for the seven that have
  none (the dark veil and amber lamp are drawn in code); should a Salvager wreck rather than seize, for the crates?
- **The megastructures from the design sheet** (all built). Open: whether the Murmur should also go for the Sundering
  Ray on the night of a blow struck after dark (now: only the next night); Arrival City's side blocks showing their
  courtyard faces, and a lit mosaic; the Atmosphere Engine's balance (the 60/60/75 numbers and the minute's wait),
  whether the mud should also catch the Murmur, and whether napalm should be rained out too.
- **Polish round 2:** skip the What's new popup and the credits for now.
- **Tip jar (for when the game goes public):** it's free, so a small, optional way to donate (a link on the main menu
  or in the pause menu; nothing pushy, nothing in a game). **Built, hidden (Dec 11 2026):** a small Support the game
  button at the bottom of the About · Credits screen (main menu, the link at the rail's foot), shown only once
  `ABOUT.tipUrl` in js/defs.js is set to a link (README, About · Credits). **Live Dec 12 2026:** the owner's Ko-fi page, https://ko-fi.com/terrafallgame.

## The main menu with room for campaigns (built Nov 22 2026)

Open: the card pictures are crops of the Lore guide's art; real art (a mission briefing frame, a sealed-orders envelope)
would be better later. Say if the Main Campaign card's act names (Act III's "The Silence") should stay hidden until the
campaign ships. Records could come back to Home if it grows into per-campaign records or leaderboards.

## Five rival levels (built Nov 21 2026)

Open: missions' Pioneer and Warlord values are worked out from the old three (`mPick`) and may need their own five-long
values once played; Observer mode gives every colony one level, and the pause menu's Rival difficulty is one setting for
every computer colony: a level for each rival apart (as diff5-aivai.js and the bench's `BENCH_OPP_LEVEL` do) would make
Warlord against Commander a thing to watch.

## Contingency (built Nov 22 2026; the plan is CONTINGENCY.md)

The campaign, its globe, landmarks and logs are in (README, Contingency). **Decided (the owner, Nov 21):** the name is
**Contingency**; the planet map is **turn-based**; battles are **shorter** than a free game (about 15 to 25 minutes);
**auto-resolve** is allowed for any battle. The landmarks were approved by the owner as shipped. Open:
- Whether fleets on the map can be intercepted before they land, and whether a run ends on a fixed turn count.
- A grace before a Command Base can be captured, or Medium-only maps for three sides (battles ran a median 13 minutes).
- Whether the wrecks' logs fit the canon (LORE.md has no wreck histories), who sent each; whether the Archive pages take
  them over; whether a log counts across devices.
- Landmark marks on the minimap; the Pathfinder wreck as a landmark is the owner's (LORE.md's open question).
- **Multiplayer Contingency: built Dec 23 2026.** 2 to 4 people on the same globe, as allies or against each other, at
  full length or in 11 turns. The plan, the owner's decisions and how it works: CONTINGENCY.md, *Multiplayer*.
- Later: the globe greened (stage 5) or flooded (a Sluice).
- Flavor lines for each landmark are new text in LORE's tone: the owner may want to rewrite them.
- **Passenger Town rebuilt as a district** (the owner's pick, look B, Dec 23 2026: README, Contingency). On Ithaca I
  a little land is cleared for it (the owner, Dec 23 2026: yes to that): the whole town on 21 of 24 planets, from 6, the
  compact one on 3, from 11, and none without, from 7. What stood in its way: the river runs through its mark on every
  planet, and around it crags (14 of the 18) or a terrace's edge (4). The last 3 would want about half its ground moved.

## Contingency: deeper factions with sealed orders (built Dec 22 2026)

In: the four callsigns' strengths, weaknesses, milestones and 24 orders, on the globe and in battles, for the rivals too, the
Sealed orders panel, and each callsign's dossier on New campaign (CONTINGENCY.md, Factions and Screens; README,
Contingency). The owner approved the list, revised from November's (*why* is on the list's canvas: orders open at T+12 and T+18, not T+14 and T+22; attacks still cross one border;
Living Hedges, half-cost farm Fuel and the neutral Pathfinder sites gave way to what the game has now). Open:
- **Built Dec 23 2026: a unit only one callsign can build**, one each (CONTINGENCY.md, *Special units*).
- Orbital Strike and The Garden Holds aimed by a tap on the globe, as the Lance is (today: a list in the panel, or the
  button on the territory's card).
- **Built Dec 23 2026: rivals that react to the orders you open** (their picks, truce terms, the Warden's walls, Contract Crews,
  the ground that pays: CONTINGENCY.md, *Rivals that react*). Their report and truce lines are new text: the owner may want
  to rewrite them. Left out after measuring: everyone rushing a side with Pathfinder Codes (TYRIAN fell to 22.9% of campaigns).

## Polish rounds 1 to 3 (built Nov 21 2026)

Open:
- Camera spots: Shift+F1–F4 needs fn on a Mac laptop: is another pair (say Shift+Z..V) worth it?
- "Storage nearly full": should a Fuel Tank (it has a cap) warn too, or a Depot's supply orders?
- Save slots live in localStorage; if browsers start refusing, the slots could move to IndexedDB.
- **The Weekly's order of maps** repeats after 30 weeks:
  a second plan for July 2027 on, and new map types and biomes from then (`WEEKLY_PLANS`, `DAILY_POOLS`).
- **Pings in a free-for-all** go nowhere (team-only): should a 1 vs 1 or FFA allow pinging for yourself, as a marker?
- **Colors beyond the four teams** would need more recolors (`recolorArt`).
- **Chat filter**: none beyond plain text and a rate limit; muting one player could come later.
- **Rematch in multiplayer:** built Dec 31 2026 (js/rematch.js). Left: guests can't ask for one with a button, and with the host gone nobody can start one.
- **Surrender with teams:** it gives up only your colony; should it ask the team, or offer the ally your colony?
- **−N popups** where construction spends goods, or the +N ones off by a switch of their own?
- Rings for a big picked army are skipped above 12 robots; a single outline around their combined reach could replace them.

## Sunsets per biome (built Nov 20 2026)

Open: a Sunsets switch of its own in Settings? Real cast shadows (re-lit "golden hour" sprite sets so buildings throw
long shadows too); the Ring as more than a faint arc (its shadow banding across the land, or ringshine on the night
side); a smooth per-tile blend of palettes on a two-biome map (today by the biome under the middle of the view).

## Radiation (built Nov 21 2026)

Open: should a raised Shield Dome shelter what's under it from a zone too, at a Crystal cost? Fallout drifting with the
wind (it would need the wind as game state)? Ways to clean it up faster: a decontamination crew or building, or rain
washing it out sooner. Should the rival weigh the fallout itself in the Lance-or-nukes choice? Should Haulers salvage a
cold ruin for Alloy, or should it stay as a monument?

## The war on the land (built Nov 19-20 2026, War scars)

Open:
- The healing is display-only, so it isn't shared (a loaded game heals afresh, two devices can differ). Making it game
  state (a per-tile healed-at time in `S`, saved and hashed) would fix both, and would let the herds come back.
- Ash for good and nuclear glass heal like the rest (glass less); should glass never green?
- A real grass-fire mechanic (spreading by wind, burning crops and groves): game state and a balance question.
- Burning oil wells are looks only; a gameplay version (a burning well can't be rebuilt until a Worker or a firefighting
  unit caps it; the smoke blinding turrets) is the owner's call.
- Burning oil's ruins are art now (ART_GUIDE Batch 54); the flame stays code.
- Ruins (built Dec 17 2026: `S.bruin`, `js/ruins.js`, ART_GUIDE Batch 56): every building destroyed by force leaves one,
  by family, with the Command Base, Keep and Bot Foundry their own. Open: a ruin for each building of its own (the
  generic scene breaks any building's model, but 100-odd sets of art at four times of day is a lot of weight); a ruin
  for each megastructure of its own (one generic one stands in for all, scaled to the square); a Worker's order to
  clear a ruin without building there (today salvage or a road clears it); should a ruin give cover, or slow robots,
  or hide a sniper (it's looks only now); should the Murmur nest in old ruins.
- Salvaging battlefields (built Dec 18 2026: Haulers off the road in no-man's land, warbots on a flag carrying scrap,
  bits within 2 tiles cut together). Open: should the rival's flags and marches carry scrap home too (its Haulers do
  already); should a lone warbot's half an Alloy ever pay (a Worker gathering bits by hand?); a scrap cart or salvage
  crawler for fields far past the roads; should no-man's land salvage be risky (a mine, a Murmur ambush) to weigh it.
- The Command Base's home crew (built Dec 18 2026): should it be offered at an Outpost or Keep too, and should the
  Workforce panel show the home crew apart from the far bases'?
- Sound: crackling for the ground fires, a low boom for the shockwave's ring reaching the camera.
- A renderer sprite set for scrap and bones; carrion birds over the old graveyards, not only fresh wrecks; whether ash
  should also stop Bio Farms and Harvesters.

## The owner's ideas, filed Nov 19 2026

Roadmap order the owner set: finish the new transit items, **add all the new megastructures and other units, then a
complete game-balance audit** (every unit and building has a defined, useful purpose, nothing over- or underpowered),
and only **then revamp the Missions** (to use the new units) and **then the Main Campaign**. Quick fixes can go any time.
  In the Missions revamp, also bring the long mission texts within the static test's limits (goals of 40 characters, intros of 5 lines): Arterial's goals, Maglev's hub goal and intro, and the older Blacktop and Lance ones (the owner, Nov 20).

### Road crews (built Nov 20)

Still open: should the limit count per foothold (a Drop Outpost's island has its own Workers, and today shares the
colony's crew of 3)? Should the Roadworks build its own Pavers rather than the Foundry? Should Pavers walk out to a far
stretch on their own? Should rivals build a Roadworks for its Pavers (today they build none, and choose No limit)? A
shorter phone label ("All" instead of "No limit").

### Night sounds in the wilds (built Nov 20)

Open: the owner to listen and set the level (the crickets' peak is `0.016` in `nightSchedule`, the calls' rates in
`NIGHT_SET`); whether the Shoals and Steamwells want more than their few crickets; whether the Bloom gets a night chorus
of its own (stranger, not insects); whether a Murmur night should thin the insects out near their tunnels.

### Other leftovers

- **Change the AI's difficulty mid-game** (built Nov 23): a level for each rival apart.
- **The Deep spouts more Murmur the nearer it is to death** (built Nov 23): the owner to play it and tune.
- **A rolling autosave to go back to** (built): let a multiplayer host offer them (a reload every player would have to
  take: today none).
- **Maglev follow-ups** (built). *Parked (the owner's call, Nov 24 2026):* an edit that moves a line's end Terminal
  (today: a new line), and a route planner for goods across networks joined only by conveyor.

### New content

- **Biome: Boiling Springs.** A geothermal basin: vibrant, mineral-hued hot springs and steaming geysers among
  sulfur-stained limestone terraces (colors: turquoise, ochre, rust-orange, white sinter; steam; its own plants,
  animals, ambience, music-less night glow). A standard biome entry (`BIOMES`, ART_GUIDE, a lazy `biome-*` bundle).
- **Voice** (built Nov 26: the Carrier at the start, the Command core at the end, Settings → Voice lines). **Both off
  for now** (owner: the opening Dec 10, the ending on the end screen Dec 17 2026); bring them back with `VOICE_OPENING_ON` /
  `VOICE_ENDING_ON` in js/voice.js (and the Voice lines texts in How to play, README and the guide). A 'droid'
  radio preset is ready for the "now and then" callouts, still open (which moments, how often).

### Fauna and the living world

(Every biome has its land animals and birds, alligators and turtles in Blackwater, sea life on naval maps: README.)
- **The Bloom: new, stranger creatures** in place of the floating jellyfish-like floaters (the owner doesn't care for
  them): think of weirder native life (design sheet first).
- **Development pushes animals out:** roads and buildings displace the animals: they leave the land a colony builds on and
  its edges, so habitat shrinks as the colonies grow (and war damage, the war-scars idea). Render-only scenery (animals
  are not in `S`), but the move-away must be steady and cheap.
- **Wildlife on shifted land** (terraforming stage 2: `wildlife.js` reads the map's biome, not the tile's).
- **The somber theme** (the owner's direction; for LORE.md when they confirm the wording, since LORE.md is the canon):
  the war is also the suffering of the planet and its animals, a meaningless robot-versus-robot war on behalf of humans
  who have not arrived; and the Murmur were mostly held in homeostasis until the robots came and brought tremendous
  energy to the planet, which feeds the Murmur and makes them ever more dominant. This fits the lore's "the war feeds
  them" and the Leech's power-draining; check wording so it never says whether Earth or mankind survived the war
  (LORE.md, "The question of Earth").
- **Fauna: better looks and movement** (the owner, Nov 18 2026): review every animal in js/wildlife.js and rework them
  with the renderer (Claude Design): more detailed models at the game's sizes, day and night, and better motion (walk
  and run cycles, wing beats, grazing and startle poses, flocks that turn together, herds that bunch when they run).
  Keep them scenery (LORE.md: nobody's side, no victory count).

## Held for later

- **Terrain routes view** (v1 built Nov 27 2026: `js/routes.js`, Shift+R or ROUTES on the minimap; see
  README "Terrain routes"). **Owner's decision, Dec 12 2026:** the Ground mode is a plain check for the owner's own use,
  "can enemy bots walk from my base through this terrain": it shows the walkable ground and cliffs, and a click draws a
  way on foot from your Command Base to the tile pointed at, over the terrain as it stands (breadth-first over
  `rtStep`, existing Ramps only, buildings ignored, any way, not the shortest), or says there is none. No ramps added,
  no `findPath` or army options, and the automatic approach routes, gates and back doors on Ground are gone. Aircraft
  and Ships stay as they were. Open:
  - While placing a Ramp or Break Ramp with the view open, redraw the way on foot as if the Ramp were there (ask the
    owner).
  - Ships carry no army yet: the sea routes show where a landing could come once they do (the AI's beach landings by
    ferry, `AI_BEACH`, are not drawn as routes). Airships and aircraft drops (Drop Outposts) as air origins; the minimap
    showing routes for Aircraft and Ships, and a message when a new back door opens there.
  - Viaducts and Ropeways carry robots but the way on foot doesn't use them (only `walkable` and `canStep`): should the
    walk cross them too, or mark them again?
- **Polish and quality of life, to feel like a studio game** (the owner, Nov 2026: saved for later). Most of the list is
  in (cheat sheet, camera spots, last-alert jump, acknowledgment blips, income rates and warnings, reach rings, health
  bars, +N popups, panel ?, save slots, Continue card, Surrender and Rematch, multiplayer chat, ready-up, pings,
  reconnect, color picker, the Daily Planet, replays). Left:
  - **Controls:** gamepad support (custom keys are in: Change keys in Settings).
  - **Accessibility:** subtitles for audio cues (alarms, the dusk warning); a high-contrast mode; team patterns
    (colorblind colors for the sides, health and placing are in: js/colorblind.js); fuller screen-reader labels.
  - **Bigger and optional:** translations.
  - **A UX audit by Gemini:** the owner sends it screenshots of the main screens, and it lists confusing or unpolished
    spots against studio standards (see handoff/ for how the export and import work).
- **Round out the military** (the owner, Nov 2026; the Skirmisher, Arc Caster and Railgunner built Nov 20 2026, the
  Bulwark toned down, blob counters in). The formula: every unit gets a role, a counter and a weakness; soft counters
  (about 1.5 to 2 times damage, not 5); equal cost means about equal power; keep the roster to about 8 combat robots
  (each needs art, rival AI, UI, tests). Still to add: *Mine Layer* (area denial on roads and chokepoints; not "Sapper":
  that is a Murmur form); *Interceptor* (mobile anti-air, once there are more aircraft); *Gunboat* (water combat; see
  Ships); *Repair Drone* (heals robots; careful, it strengthens blobs). Other levers: supply pressure (armies far from an
  Outpost or garrison lose Ammo and charge faster). Design sheets for new
  units could go through Gemini, as the megastructures did (handoff/ in the repo).
- **Neutral sites to find and use, as in Warcraft 3** (the owner, Nov 2026: saved for later). Neutral buildings, caches and
  oddities spread over the maps: they reward exploring, give objectives away from home, and add personality. We have a
  few already (Trade Posts, Uplinks, the Murmur's nests with their hoards, the *Wren*). The tone (LORE.md): dry and a
  little sad, machines applying old rules to a world that moved on, never slapstick.
  - **How it would work:** neutral buildings that belong to no colony and are claimed or used by standing near them for a
    while (as the Uplinks); placed from the seed and mirrored for fairness in Versus (as the Trade Posts); a Custom Game
    setting "Neutral sites: Off, Some, Many" (like the Murmur's); rivals seek them out too (the biggest piece of new
    work). Reuses: the Trade Posts' neutral ownership and no-fire zones, loot crates, parachute drops, Murmur hoards.
    New: a neutral-site system, the placement logic, the rivals' use of them, and art. Suggested first set: Charge Pool,
    Mercenary Foundry, Feral Sentinels, Archive Vault, Transit Stubs; then Weather Station, Seed Vault Annex, Hum Stone,
    Lottery Terminal, Salvage Field.
  - **Shops and services:** *Orphaned Mercenary Foundry* (an old vanguard stock never claimed: pay Alloy and Chips for a
    one-time squad of Bulwarks or Torches); *Charge Pool* (a hum of Ring Crystal where robots nearby recharge and repair
    free); *Accord Welcome Kiosk* (still running its script: greets you, hands out an "orientation brochure" of goods,
    charges a few Chips for a "map update"); *Empty Passenger Shelter* (a neutral rest stop with a no-fire zone: any side's
    robots recharge and repair there, so it is contested); *Carrier Callbox* (pay Chips for a one-time supply drop from
    the Carrier, by parachute); *Proving Ground* (destroy a set of target drones in 60 s for a temporary army buff).
  - **Guarded caches:** *Feral Sentinels* (old vanguard warbots still obeying orders from 31 years ago, "Position held",
    guarding a bridge or a cache; beat them for the salvage); *crashed supply pods* (dormant Carrier reserve pods: Workers
    pry them open, often guarded by a nest); *Lost Luggage* (crates from the arks that never came: goods, and now and
    then a pair of children's shoes).
  - **Map-changers:** *Accord Transit Stubs* (unfinished "Phase 2" transit stations from the lore: hold one to teleport
    to its twin, as Warcraft's Waygates; on big maps they change which routes matter; ties in with the Maglev idea);
    *Toll Gate* (a neutral checkpoint on a shortcut that demands "papers": 3 Chips to pass, or wreck it); *hazards*
    (steam geysers that burst now and then, hot springs that heal in Hoarfell, a "singing" Bloom patch).
  - **Information:** *Weather Station* (an Accord instrument array: a forecast of the next planetary event and the next
    Murmur night, "Dust storm in 2:40"); *Observatory* (on a high mesa: shows where the next Ringfall will land);
    *Survey Tower* (reveals hidden rich deposits within 20 tiles: a new mechanic, seams hidden until surveyed);
    *Listening Post* (stray machine traffic from other Catalog worlds: lore logs and a small bonus).
  - **Story sites:** *Archive Vault* (a sealed Accord data vault: hold it for a minute to open it: a lore log or a
    one-time perk; a way to deliver the campaign's story); *ghost town* (the empty Accord settlement of mission 2: claim it
    with an Outpost for lit streetlights, a free storage building and deer on the lawns); *Seed Vault Annex* (the
    Pathfinder's garden: plant a grove of Earth trees for free Fiber, or let Bio Farms grow anywhere near).
  - **Bargains and dry humor:** *Lottery Terminal* (5 Chips for a random reward, usually "Your number was not selected.
    Thank you for participating. Probability of contact: 0.2%."); *Tribunal* (the Accord's court that "has not met in
    decades": pay to file a complaint and call a 3-minute ceasefire; tied to the truce idea on the hold list);
    *Lost-and-Found Office* (pay a fee to recover half the goods lost to raids in the last five minutes; needs limits
    against exploiting it).
  - **The strange ones:** *Hum Stone* (a neutral monolith the Murmur gather round: leave it Crystal and they leave your
    colony alone for one night; bribery, ritual or both: the lore never answers); *Derelict Locomotive or Crawler* (an old
    machine waiting for orders: repair it with Alloy and it is yours).
  - **Contested economy:** *Salvage Field* (a graveyard of old robots with a big, finite pool of Alloy and Chips: a neutral
    mine to expand toward; the Murmur's Leeches feed on it, so it comes with a fight).
- **Easter eggs** (the owner asked for ideas, Nov 2026: saved for later). Quiet objects in the world and dry machine logs,
  not winks (LORE.md). There is one hidden feature already: tapping the clock three times opens Boosts. Small objects:
  *ARGOS*, a Hauler on the moon mission that waits idle beside the Pathfinder relay (the dog who waited twenty years;
  tapped, the log reads "Waiting."); *the ball*, a child's ball on a lawn of the empty town, nudged by the wind ("Object:
  ball. Purpose: unknown. Retained."); *the shoes*, a rare *Wren* offer of its 31-year-old cargo, 4,000 pairs of children's
  shoes, that does nothing useful but shows in the end-of-game stats; *the day counts always match* (the Warden's 12,054
  days, the Uplink's 11,324 days of static and the Arrival clock's 31 years agree). Hidden signals: the campaign ending's
  "one signal that matches no robot protocol" as real decodable data (Morse in the Uplink static, a repeating pattern)
  with a clue for the sequel; a console message ("Arrival clock: T+31 years. Probability of contact: 0.2%."). Hidden
  achievements (the game has the system): *Waited* (leave a game idle 31 minutes), *Lights On* (keep every road lit through
  a night), *Listener* (stay zoomed on an Uplink a full minute at night). Special seeds (cheap, easy to share): 2165 lands
  beside the Pathfinder wreck, 11324 gives a map where the animals are all deer, a text seed such as "Odysseus" triggers
  one; they change map generation, so need testing. The Murmur: a very rare Scuttler that follows a Hauler home and
  never attacks (deepens "are they only animals?", never answered).
- **Cutscenes: recorded game scenes with speech, and a glimmer of hope at the end** (the owner, Nov 2026: saved for
  later; the campaign itself is on hold until the new buildings, units, megastructures, biomes and maps are settled in
  the other chat, then it is rethought from the full roster: see CAMPAIGN.md).
  - **Recorded scenes (machinima).** The simulation is deterministic, so a scene is a script: a seed and setup, units
    given orders at set moments, camera keyframes (pans, slow zooms), a forced time of day and weather. A headless
    browser (Playwright, and `ffmpeg`, both available in the cloud environment) steps the game at a fixed rate, saves
    each frame at full quality on Ultra graphics, and encodes a video; retakes are exact. Sound: machine-voice clips
    (a TTS tool, perhaps Gemini's, to be checked) with a robotic filter, the game's own music and effects mixed in with
    `ffmpeg`, captions and a letterbox on top. Machines only, never faces (LORE.md). Limits: the camera is top-down
    (pans and zooms, no low angles); about 3 to 8 MB a minute, so videos load on demand from separate hosting (the single
    file is near its 16 MB cap), with a skip option on phones; this machine renders slowly (an estimated 30 to 60
    minutes a minute of footage, unattended); not interactive.
  - **The same script can play live in-engine** (no download, the player's own settings, as Warcraft 3 did most of its
    cutscenes): a cutscene system with camera script, captions with a portrait box, letterbox bars, a skip button, music
    ducking and a Voice volume beside Music, Effects and Ambience. Record to video only the big moments (the opening,
    the act endings, the finale) and a trailer for terrafall.app. Also motion-comic scenes (art with slow parallax) for
    flashbacks and orbital shots; art perhaps from Gemini.
  - **First step:** the scene-script and recording tool, then one 30-second test (the empty town at dusk with the beacon
    coming on) to see the real look and render time. Independent of the campaign: usable on today's tutorial missions.
  - **The ending's glimmer of hope** (to be chosen; hope without proof, so the sequel keeps the question of humans
    arriving or not open; the machines never say it, the world shows it: LORE.md tone). Options: (1) the Arrival clock,
    which has counted up for 31 years, stops and reads "Recalculating"; (2) one signal that matches no robot protocol,
    logged "Unclassified. Retain.", the channel left open as the credits play; (3) the Pathfinder's seed-vault manifest
    (mission 15): the planet really is prepared, and a deer grazes the lawn of the empty town; (4) the ark never
    accounted for, with a hypothetical arrival window computed and never confirmed; (5) a seed for the colonists
    themselves in the vault (a big lore choice: humans might begin here instead of arriving). Suggested: 1 and 2 for the
    ending with 3 as the image before it, and breadcrumbs earlier (mission 2's shelter, mission 10's archive noting one
    ark as "unaccounted"); the signal's origin left unknown for the sequel.
- **Electricity as a requirement** (the owner, Nov 17 2026: a design note, for later; builds on "Power for the
  megastructures" under Megastructures). The owner's question: should factories and production buildings, maybe
  turrets too, need power, made by Generators or power plants burning Fuel or Crystal, or a nuclear plant: more
  critical infrastructure to defend, for rivals to raid and for the Murmur to eat?
  - **For it:** LORE.md already has the Murmur feeding on charge (the Leech drawn at a power line; the Spitter already
    shorts buildings out); plants and pylons become targets; Fuel, Crystal and Uranium get a steady use; it feeds the
    megastructures; lights going dark pylon by pylon at night.
  - **Against it:** one more layer on top of roads, Haulers, Fuel for charging, Ammo, Tankers and rail, hardest on the
    early game and on phones; a dead plant silently stopping the economy feels bad; turrets that stop when it's cut
    make one raid decisive.
  - **Cost:** the grid is moderate work; the rival AI planning, building and guarding a grid (and riding out a
    blackout) is the big part; every mission wants retuning or a grid in its kit; balance runs. Lockstep is no problem.
  - **To keep it fun:** brownouts, not shutdowns (unpowered works at about half speed, powered at full); by tier (early
    buildings need none; advanced ones do: Chip Fab, Missile Factory, Reactor, Pulse Turret, the megastructures);
    coverage, not wiring (a plant and pylons cover an area, like today's Generator radius, pylons extending it); turrets
    keep a small backup battery; a power overlay like the traffic map and messages that say why ("your Chip Fabs are
    browned out: the Fuel plant ran dry").
  - **Suggested path:** first, power plants (Fuel, Crystal, Uranium) and pylons as a boost, required by the
    megastructures and a few advanced buildings; play it a while; then decide whether ordinary factories depend on it.
- **The Murmur undermine a colony** (the owner, Nov 17 2026: for later). Left alone long enough, a nest's tunnels grow
  so thick under a colony that the ground gives way: buildings over the densest tunnels sag, crack and at last collapse
  into a sinkhole, roads over them cave in, and robots on the spot fall in. Warning signs first, so it can be stopped:
  cracks in the ground and dust puffing up at night, tremors felt under the base, a building's panel saying
  "the ground under it is hollow". Collapsing the exits, wrecking the nest (its network dies back) or a Seismic Lance (see
  Megastructures) shores it up; the Sapper (the Murmur form that digs) would lead it. It makes ignoring the Murmur
  costly in long games, as the tunnel network keeps spreading under the old battlefields (LORE.md).
- **Nicer one-way road arrows** (the owner's to-do, Nov 18: for later). Today a one-way road shows a plain painted arrow
  on each tile (`drawRoadArrow` in js/render.js, the Arrows tool in Paths). The owner wants them to look better than an
  arrow on a road: candidates are painted lane markings in the road's style (a dashed center line with chevrons, an edge
  line, a "no entry" bar at the wrong-way end), small roadside signs or bollards at the entry, a lit cat's-eye string
  at night as the Expressway has, or an arrow that fades out along the lane. Pair with the Express highway's art so the
  two share a marking language. A small sheet of three looks first.
- **Redesign the nuclear missile** (done Nov 26 2026, the Garrison look). Open: the blast itself (`nuke-blast-sheet`) is
  unchanged; a rival's launch seen off screen shows only on the minimap and in the messages (an edge marker pointing to
  it?); the Silo's art still has no closed hatch to open.
- **Upgrades for long games** (the owner, Nov 17 2026: saved for later; the aim is economies that keep growing on large
  maps, enough to feed the megastructures). The units' Refit Works and the Lab in Versus are in; left:
  - **Building tiers (Mk II, Mk III).** An Upgrade button on a gatherer's panel, paid in Alloy and Chips (Crystal too
    for Mk III), with a short refit while it pauses. Harvester Mk II: 50% faster and its reach 5 tiles to 7; Mk III:
    twice as fast and a second Worker. The same for the Quarry, Mine, Crystal Tap and Oil Pump, and the factories could
    follow (Smelter, Chip Fab, Cement Works: Mk II makes 2 a batch). Upgraded buildings look it. The rival upgrades its
    own once it's established, so long games scale for everyone.
  - **Deep extraction.** A Deep Bore upgrade lets a Mine, Quarry or Crystal Tap keep drawing a trickle from a spent field
    for good. Partly answered (the Ring drizzle, the *Wren*); still open: whether long games on Huge maps need more.
  - **Economy research:** Diamond Blades (every gatherer 25% faster), Seam Survey (fields hold 30% more), Automation
    (factories need no Worker inside).
  - **Automated Harvesters.** A Mk III (or a research) where a Harvester runs on its own, a small drone cutting in place
    of a Worker: Workers saved in a big late colony.
- **Commands for an AI teammate** (done Nov 21 2026: the Ally panel). Goods by real trucks on the roads: built Dec 11
  2026 (`S.allyRuns`; by air, slower, only with no road between the bases). Still open for the owner: a Missions goal for it once there
  is a team mission, and whether an ally should ever ask you for help or goods in return.
- **Balance audit leftovers** (done Nov 21 2026; **the owner (Nov 21): the Warden is fine at 7; revisit it later**).
  Open: the Architect's Silos at 10 to 12 minutes without thinning its army (an Alloy reserve that doesn't stop the
  Foundry?); *marching together* (robots sent together move at the slowest one's pace): keep it, or try pacing through
  the fight too; Hollow Large seeds 11 and 21 ran out a 90-minute clock in one check: worth a closer look.
- **The main menu as Corvane's system** (done Nov 21 2026). Still open: the other planets of the system (Ithaca I is the
  fourth; LORE.md names none), and whether the Wren's waystation could show at the system's edge.
- **Map edges** (done Nov 20 2026). Still open: a true curve of the horizon at the very furthest zoom.
- **Orbital Lift:** an 18-minute opening time for the player as for the rivals? Rivals rarely reach it; the Warden in the
  Hollow gets no main project.
- **Megastructures** (the owner, Nov 17 2026). Built: the Lance of Corvane, the Shield Dome, the Great Uplink, Arrival
  City, the Orbital Lift, the Sundering Ray, the Deep Core, the Atmosphere Engine.
  - **Ring Breaker:** dropped from the line-up (Nov 20 2026: the Orbital Lift took its place).
  - **Sunlance** (weapon; saved for later, the owner, Nov 21 2026: not in this round of megastructures, as the Lance of
    Corvane already fills the beam-weapon role). A field of mirrors focuses Corvane's light into a beam that sweeps a target, burning
    buildings in a line. By day only; useless in a dust storm, and a solar flare overloads and damages it. Night leaves
    you open, in step with the Murmur.
  - **Great Uplink** open: the dish doesn't turn to follow the sky, the colony's street lights don't flicker in time
    (looks only); alerts don't repeat when the clock is pushed back; too strong for a Steward building it at home, or
    the counterplay working as meant?; the campaign's last mission ("No further instructions") and its ending.
  - **Arrival City** open: Fuel for its lights (the sheet's recommendation, not in the owner's answers): keep it?; real
    wildlife on its terraces; the school bell at dawn and the lights' click at dusk.
  - **Orbital Lift** open: **the reserve Command Base through the Lift** (restock the Carrier fully, say three times, for
    a second Command Base if the first falls): not approved yet; ask again later. Should the player's Lift open at 18
    minutes, as the rivals build it? The robots a drop brings come whatever the bot limit.
  - **The Lance** open: whether the core should grow to 3, or the edge burn crops and groves too.
- **Power for the megastructures: power lines and nuclear power** (the owner: a use for Uranium beyond the bomb). For
  now the Lance runs on 2 Generators or a Nuclear Reactor (2 Uranium a shot) within 4 tiles, and the Dome on a
  Generator: this is still open, and would take over from those.
  Today Uranium is only in a Nuclear race, enriched at the Reactor for the bomb, and Generators only speed up what is
  within 4 tiles. Instead: a **Nuclear Power Plant** burns Enriched Uranium for far more power than Generators, and
  **power lines** (pylons, laid like roads or track) carry it across the colony. The big structures (the Lance, the
  Shield Dome, the Mass driver, the Maglev, the Great Uplink) run on that grid and stop when it's cut; factories on it
  work faster. Uranium deposits would then appear in more games, not just a Nuclear race, so it is a choice: power or
  the bomb. Risks: a Plant hit hard enough melts down (a small fallout zone where nothing works for a while); the
  Murmur's Leeches drain power lines at night, the lights going out pylon by pylon (as LORE.md already has it); a
  rival cuts a line to stop a charging Lance.
- **High-speed transit** (the Maglev, Express highways and the Mass Driver are built). Open:
  - Maglev: riders (a Worker crew only, if ever) and a hand-driven pod; Flak at pods; whether 4× a train's acceleration
    is brisk enough on a short line.
  - Express highways: the rival (the Architect lays a pair base to Depot cluster once its late game has a Roadworks);
    C's flyover as a later piece over a second lane; nicer one-way arrows so a lane's arrow fits its markings; a Hauler
    or light bot off the road may step across a lane at any tile: should open ground beside a lane be fenced?
  - Mass Driver: rivals rarely reach a line before a versus game is decided; whether a rival should open lines earlier.
    **Decided (the owner, Nov 28 2026): the calls stand as they are** (the Catcher's price 8 Cement, 5 Alloy, 3 Chips; no
    factory feed into a Catcher; a Driver doesn't pull from a Catcher it touches; a kit doesn't re-aim a paired Driver).
- **Sounds for the Hollow, and for the Murmur up close** (the owner, Nov 17 2026: for later). Today the Hollow has a
  faint draft (its wind in `updateBeds`) and the low sound in the ground near nests, exits and the Deep's mound
  (`groundMurmur`: louder toward the mound, dead silent in the lull before a surge); the creatures themselves make no
  sound of their own. Ideas:
  - **The Hollow's own ambience:** water dripping and echoing off the cavern walls (a long reverb), stone settling far
    off and pebbles skittering down a chasm, the black lakes lapping, wind moaning down the breaches where daylight
    falls in, the Bloom veins crackling faintly with drained charge, and a deep cave hum that swells toward the Deep's
    mound. The tremors: a deep rumble and rock falling.
  - **The Murmur up close (BUILT Dec 12 2026, the owner's brief: `MURMUR_VOICES` and `murmurVoices` in js/audio.js,
    README's The Murmur's voices; `tools/murmur-voices.html` to listen; REMADE Dec 30 2026 as nearly human voices with the
    White Hands, `js/murmur-voices.js`; the first set was):** burrowing mammals, not insects: a Scuttler
    chitter and claws that thicken into a swarm with the pack, a Brute's grunt, thud and growl, a Leech's suck, its hum
    climbing as the lights dim and a crackle as it lets go, a Spitter's clack, spit, hiss and a shorted gun's fizz, a
    Sapper digging, scraping underground (the side, not the spot) and bursting up, the Harrow's breath before it's in
    view, a death as a sigh and a drag; very rarely a pack's chitter falls into an Uplink's pulse. At most 4 at once, on
    screen or just past it, on Effects, none on Argos or in the lull. Open: no shriek on finding prey and no off-screen
    warning by ear (the brief kept them on screen); louder at night was left out. As first filed:
    a voice for each form (zoomed in, near the middle of the view; louder at night):
    the Scuttler chittering and clicking, its legs skittering over rock; the Leech a wet suck with an electric whine
    that rises as it drains charge; the Spitter a throaty gurgle before it spits, and the crackle of its shards; the
    Brute low growls, heavy footfalls and a guttural huff as it smashes; the Sapper grinding and scraping under the
    ground before it surfaces. A pack on screen at night chitters together, and a shriek goes up when it finds prey.
  - **A warning by ear:** a pack's chittering heard from off screen, panned to the side it's coming from.
  - **Tone** (LORE.md: glimpsed, not seen): uncanny rather than monstrous roars, organic sounds with a faint electrical
    buzz in them (they feed on charge). None on Argos. The cave ambience on the Ambience volume (`AUDIO.natureBus`), the
    creatures on Effects.
- **More planetary events** (the owner, Nov 17 2026: saved for later). Today's four (`EVENTS` in `js/defs.js`): the dust
  storm, Ringfall, the solar flare and the *Wren*. Each new one hits every colony alike, comes from the seed and the
  clock (lockstep), and is mirrored for fairness where it touches the land. The owner's pick, if built: the eclipse
  and the Carrier drop.
  - **Ring eclipse (BUILT Dec 12 2026, the owner's numbers: `ECLIPSE` in js/defs.js, README's The Ring eclipse):** from
    15 minutes in, every 20 to 25 from the seed, always at midday (it waits rather than come near dusk or night); a
    30-second warning, "Shadow of the Ring"; 60 seconds of night at midday: lights on, birds quiet, Bio Farms paused,
    night rules; with the Murmur on, one small pack (2 or 3 Scuttlers) per colony out of its nearest nest, equal for all.
    Its own switch under Planetary events, on by default. Open: night-only sight (there is no fog of war to dim), a
    rival that holds its Harvesters in during the dark. As first filed: The Ring's shadow sweeps across the land and for about a minute it's night at midday: the
    streetlights come on and the birds fall silent. With the Murmur on they stir in the false dark and a few packs come
    up early (a small raid out of hours); without them it's mostly mood, and Bio Farms pause their growth. Brings the
    fear of the night into the day.
  - **Carrier drop (BUILT Dec 12 2026, the owner's numbers: `CARRIER_DROP` in js/defs.js, README's The Carrier drop):**
    the first at about 18 minutes, then every 20 to 25 from the seed; a 45-second warning with a minimap marker; on
    ground every colony walks to at about the same distance (the Trade Posts' fairness), never in a base or on a
    building; 20 Alloy, 10 Chips, 20 Ammo; the first colony with any robot on it takes it all (Workers and Haulers
    count) unless an armed enemy is within 3 tiles; the rival races with warbots from its garrisons. Its own switch under
    Planetary events, on by default. Open: a pod that lies untaken for long (it stays until taken). As first filed:
    A reserve supply pod from one of the Carriers in orbit falls off course into no-one's land, at a
    spot fair to every colony, and the first colony whose robots reach it takes its load (Alloy, Chips, Ammo). A race
    and a skirmish over neutral ground; in the lore, the Carriers' last reserves running out.
  - **Flood season (BUILT Dec 12 2026, the owner's numbers: `FLOOD` in js/defs.js, README's Flood season):** from 14
    minutes in, every 15 to 20 from the seed; a minute's warning, "The water is rising"; for 90 seconds low ground up to
    2 tiles from the water floods, the same for every colony: half-speed wading, roads and track at the edge shut, fords
    impassable, no building, no damage; afterward Bio Farms by the water 25% faster for 5 minutes. On The Dam it stacks
    with a burst. Its own switch under Planetary events, on by default. Open: Twin rivers (below) is still unbuilt; the
    rival doesn't plan around the flood beyond its normal routing. As first filed: (only on maps with rivers or lakes). The water rises for about 90 seconds: low ground beside it
    floods, robots wade slowly, and roads at the water's edge can't be used until it goes down; afterward Bio Farms by
    the water grow faster for a while. (See Twin rivers below: its fords "a Planet event can flood".)
  - **Bloom tide** (only in the Bloom): **built Dec 12 2026** to the owner's numbers (`BLOOM_TIDE`, README): its own Rule
    beside Planetary events, on by default; a tide every 10 to 15 minutes from the seed, the first at about 12, a minute's
    warning; 3 or 4 patches of 3x3 on each colony's land by its buildings, closing roads and track, blocking building,
    half speed; a ring more every 2 minutes uncut, to 5x5; gone after 15 minutes (over roads and track after 5, Dec 12:
    the no-Torch weak spot fixed); Torches burn it, Harvesters cut it for
    2 Fiber a tile, an Engine's circle at Rain keeps it clear.
- **Airships and the rival** (Nov 17). The Airship and its Mooring Masts are player-only for now: no rival builds Masts
  or Airships, though its Flak Guns (and armored trains' flak) shoot yours down. Open: should a rival (an Architect, say)
  link a far foothold home by Airship line, and should rivals then learn to cut a line (Flak under its path, a raid on a
  Mast)? Also: lines of more than two Masts (a route of stops), an Airship you can fly by hand (a one-off drop of riders,
  like a Ferry's beach landing), vehicles aboard (a truck in the pod?).
- **The oil seeps** (repainted with the natural land, Dec 26 2026). Open: a bubble that swells and pops now and then, if the shimmer is too
  quiet. The shimmer's timing check measures a full redraw when the seep is on screen: separate the two.
- **The rival doctrines' texts** (owner: on hold until the owner has finished fine-tuning the rivals). Then play each
  doctrine again, measure what it really does, and rewrite its text to match (the Architect's text promises a nuke it
  never builds; the Warden's says it "covers its land with turrets" but it builds about 2).
- **Bigger graphics upgrades** (owner: for later, after the Graphics quality setting). Installing the game as a
  desktop app gives it no more GPU than a tab does; Chrome already draws its canvas on the graphics card. For a bigger
  step up:
  - **More detailed art for buildings and robots at close zoom.** Today's sprites are drawn for the usual zoom and
    soften when you zoom right in. Higher-resolution versions would serve High and Ultra. A medium job; see Custom
    art in README.
  - **A WebGL renderer** in place of the 2D canvas. It would bring real lighting and shadows, glow, water
    reflections and thousands of particles. But it means rewriting the drawing side (`render.js`, `daynight.js`,
    `fx.js`), a big project, with the 2D renderer kept as the fallback for phones that can't run it. WebGPU, newer
    still, isn't needed.
- **A hauler turned back by raiders can still pass close to them** (a known edge case): a hauler with a load turns
  back before rival warbots on the road ahead, but on some maps the only other way to storage runs back past them
  (within about 2 tiles), and a worker caught at a site can fail to find cover. Seen with the foe-shy test's scenario
  on seeds 4242 (after the Fuel batch changed how the rival builds) and 4243 (before it); the test now plays seed 4244.
  A fix would have the hauler hold position or wait for the road to clear when every way home passes the threat.
- **A passive rival never trades, builds a Port, or raids** (to decide): `P.passive` (an early
  mission's rival, on Easy) returns from `aiThink` before the missiles, and everything after them is skipped too:
  the Port, Ferry and landings (`aiNaval`), the Trade Terminal's contracts (`aiTrade`), the Vulcan Bomber
  and supply raids. "It builds, grows and defends, but never strikes first" reads as if only the strikes should go;
  moving the Port and the trade above that line would let a passive rival on an island map, or short of Crystal, still
  grow. It changes the early missions' rivals, so their mission runs would want checking.
- **Co-op scenarios** (all ten built Dec 11-12 2026, `js/scenarios.js`; README, Co-op scenarios). None is tested by two
  people yet. Open, by scenario: *Supply line*, the front's ration and starve limit from headless runs only; *Two
  fronts*, no scripted attack clock; *Builder and guard*, no forced move of the megastructure; *Pathfinder salvage*,
  whether the vault should give something lasting, whether digging drains Graders' charge, the dig on other maps or in
  plain games, whether the Salvager should dig for itself; *Argos landing*, whether the hop should cost Fuel or be a
  building (a Mass Driver to an ally, a Cargo Plane, a Freight Train) rather than a Goal card button, whether other
  scenarios or plain team games should have sending, the rival never goes after the hops; *Trade Post convoys*, cargo by
  the amount rather than runs; *Holdout together*, Walls and the Foundry's orders aren't split; *Relief column*, should
  an ally's garrison reload the relief warbots, and should the Relief get the Troop Carrier or a rail line as its head
  start. The framework: a won solo mission unlocking its co-op version; scenarios on other maps (each needs its own
  `layout`).
  Shared rules: each player's own goal list plus one shared goal; a small different head start each (one has the Refit
  Works, the other trains); a won solo mission can unlock its co-op version.
  **Head starts (owner, Dec 12 2026):** a scenario's starting setup may give anyone a head start, the rival included
  (the fortress in Breaking the fortress; the Salvager's 4 extra warbots and 2 Pulse Turrets in Pathfinder salvage), as
  a mission's map does. Once play begins the rival follows the normal rules: no running bonuses, only a player's tools.
  Both scenarios keep their head starts as built.
- **More map shapes** (Rift, Ring valley, Oases, Crossroads and Lakes are now in the game; each would be a
  `SHAPE_PRESETS` entry with its own step in `shapeExtras`, mirrored for fairness like the others):
  - **Terraces:** the land climbs in steps toward a summit in the middle, a ramp or two per step, the richest fields
    (and a Nuclear race's Uranium) on top. Whoever holds the high ground sees and shoots down onto the rest.
  - **Twin rivers:** two rivers run the length of the map, splitting it into three lanes joined by shallow fords
    that bots wade slowly (and that a Planet event can flood). Bridges are worth their price here.
  - **The Spine (BUILT Dec 11 2026: `spineShape` in js/world.js, README's The Spine):** a mountain range down the middle with three crossings of different character: a wide, easy pass, a
    narrow high pass that can be walled off, and a tunnel through the rock (the game's tunnels). The far side is
    richer. Clean chokepoint warfare, each crossing suiting a different plan; the easiest of these to build. (As
    built, the half turn pairs the flank crossings: each colony's high pass tops out where the rival's bore comes up. Dec 12: the rival walls its own neck and bore
    portal, `aiSpineWalls`.)
  - **Isthmus:** two landmasses joined by a narrow neck, sea on both sides. Land armies fight over a tiny bridge while
    ships, Ferries and Airships go around it, so every kind of unit has a job.
  - **The Thaw** (polar; the most ambitious): a frozen sea that melts as the game goes on, so crossing routes open and
    close over time: walk to the enemy early, not late, unless you build a Port. Needs terrain that changes during
    play (a new piece of simulation).
- **Interchanges.** An overpass is a grade-separated crossing: both roads run straight through it and nobody turns
  there. Still open: an interchange, an overpass with slip roads (a bigger footprint, dearer) that lets traffic turn
  without stopping.
- **Recycling** (settled). The owner's answers: planes, ships and trains are not recycled at their own yards (Airfield,
  Port, Rail Station), not for now; no Recycle spare Haulers button for players.
- **Fuel.** Still open: a Generator that explodes too.
- **Ships.** Ports, Container Ships, Tanker Ships, Ferries and beach landings are in the game, and the rival keeps a
  forward Port stocked by Container Ship. Still open: the rival running ferry lines, and **the naval war** (owner,
  Nov 21: add a **Warboat**, and expand fighting at sea). Proposed roster, in build order:
  (Built: the Destroyer, the owner's modern warship, in the Warboat's place, and the Coastal Battery, Dec 21 2026: see
  *Logistics plan*.)
  - **Warboat** (built at a Port): a fast armed patrol craft with a pulse cannon. It escorts convoys, hunts enemy
    ships and Ferries, and lightly shells the shore. The core naval unit.
  - **Coastal Battery** (a shore building): a heavy gun that outranges the Warboat, so a held coast is a real defense.
  - **Diver**: a submersible drone, unseen until it surfaces to fire torpedoes at ships. It is spotted by Warboats
    close by, or by a **Sonar Buoy** (a cheap placeable picket on the water).
  - **Flak Corvette**: an anti-air escort that sails with convoys and Ferries against bombers and Airships.
  - **Monitor**: a slow, heavily armored shore-bombardment ship, floating artillery for breaking coastal forts.
    Weak against Divers.
  - **Sea mines** (dropped by a Warboat upgrade or a Mine Layer boat): close a channel or a Port mouth.
  Rock-paper-scissors: Warboat beats Diver once found; Diver beats Monitor and cargo; Coastal Battery beats Warboat;
  Monitor beats Coastal Battery; Flak Corvette guards the lot from the air. Needs: ship-vs-ship combat, the rival using
  it (`aiNaval`), art sheets for the owner to pick from, Missions goals, and How to play.
- **Air.** The Airfield, Cargo Plane, Vulcan Bomber and Flak Gun are in.
  **The air war (owner, Nov 21: save for later; again Dec 22 2026: caves first, air at some later point).** Offered Dec 22,
  in this order: (1) Interceptor, Radar Station and an air commander (mark an area to patrol or bombers to escort; it runs
  take-offs, Fuel and replacements); (2) bombing campaigns as a standing order (roads and rail, factories, air defenses),
  which pairs with supply lines; (3) the SAM back, once bombers have escorts; (4) helicopters and an aircraft carrier for
  Global War. Hardest: rivals that use fighters well. The roster as proposed before that, in build order:
  - **Interceptor** (a fighter from the Airfield): shoots down bombers and Airships and escorts your own bombers, so
    bombers meet a counter in the air and not only guns on the ground. The core air-combat unit.
  - **Radar Station** (a building): sees aircraft coming early (an alert), and Flak Guns near it fire further.
  - **Gunship / Attack Drone**: circles a spot for a while strafing warbots; close support, not a one-off strike.
  - **Transport Helicopter**: drops a small band of warbots anywhere, over walls and cliffs; slow and fragile, a raid tool
    beside the Ferry's beach landings.
  - **SAM Launcher** (a building, or mobile): long-range missiles, a hard hit and a slow reload; beats Gunships and
    Airships, while fast Interceptors can slip it.
    *Built Dec 21 and held back by the owner (Dec 22)* on branch `air-defence` (tip 58fda257): SAM Launcher (5 Cement,
    5 Alloy, 3 Chips, range 11, two missiles, 7 s reload, 90% hit, two hits down a bomber), cheaper Flak (3 Cement,
    2 Alloy, 55% burst chance), twin-rail art C, rival SAM/Flak response and SAM-shy bombers. The Warlord set fell
    19.5 -> 18 (four Long haul games: the defending side's SAM downed the rival's only bomber). The owner worried SAMs
    would make bombers useless. Before it comes back: give bombers an answer (Interceptor escorts, a stand-off weapon,
    or the rival switching to ground or missiles once SAMs appear) and re-bench.
  - **Repair Drone**: hovers over damaged robots and repairs them in the field.
  - **Carrier** (late, joins the naval war): a ship that launches and refuels aircraft.
  Counters: Interceptor beats bombers and Gunships; Flak and SAM beat low Interceptors; Gunship beats warbots; Radar
  makes every air defense better. First pair to build: Interceptor + Radar Station.
- **The Fuel Tank** (built). For the owner to check: the cap (120), the cost, the blast size, the 4 feed links and the
  doubled pipeline rate are first guesses.

## The Push commander's march, Dec 30 2026 (live)

`tools/commander-march-bench.js`, 24 mixed robots (38 parts), 30 maps not tuned on, before -> after:

- Setting off: 14.6 s -> 3.4 s, each robot idle 6.9 s -> 0.3 s. Bulwarks 1.2 tiles behind the Warbots on the march -> 1.0 ahead.
- Mortar Pits built after it set off: lost 19.3 of 38 -> 1.0, though it gets there later (72 s -> 94 s: it goes around, or takes them first).
- A fort with 2 Pits, 3 guns, 8 robots: 21 of 30 taken -> 26, in 195 s -> 166 s. An enemy army met on the way: no change in losses (6.5, 6.6).
- *Tried, worse:* spreading out under shells; leaving a losing attack earlier (16 of 40 forts against 26); the whole army ignoring other fire to rush the
  Pit; holding fire until a Bulwark is in front.
- *Left:* the first clash with an army is still loose; the way to a fort still falls to whoever is nearest, so Bulwarks lead by little there.

## Global war and commanders (the owner, Dec 22 2026)

The owner prefers macromanagement to micromanagement: large armies, fronts and planning over clicking single robots. New
features lean that way.

**Commanders** (an AI helper that runs a front with an Army Group). Built Dec 22 2026: **Hold** (now **Defend a front**) and **Push at a target**, then
**Requests** (it asks for what it needs, with Send and Ignore) and **Harass** (it picks, changes and times raids by
itself), and **Take and keep territory** (with the Territories victory): README "Commanders". Dec 23: assigned from an
army's card in three clicks, with **Defend a front** and **Push to a line**; Dec 24: a push's way drawn on the map by hand (README "Armies"). Kept for later:

- **Escort**: built Dec 31 2026 (README "Commanders"). Still open: staying with one convoy as it moves, rather than guarding its route.
- **Landing**: (the Theater commander does it since Dec 30 2026; an army of its own still can't) gathers at a Port, loads the Ferries, waits for Destroyers to clear the way, takes a beach and holds it.
- **Air, Missile and Sea commanders**: built Dec 30 2026 (README "The Missile, Air and Sea commanders"), with help for a pushing army.
  Measured over many seeds Dec 30 (README). Still open: the defaults after the owner has played.
- Night art still to draw (Dec 30 2026): the Sluice, the Sap Head and its exit have a glow around them but no lit windows or lamps of their own.
- Test note (Dec 29 2026): `tools/orders-fuzz-test.js --only deep` says ucRoad did nothing there; it did so before these commanders too (the spots it draws at random).
- **Theater commander**: built Dec 30 2026 (README). Landings, guards at home and several bases at once: built the same day. Still open: Ammo for an army on a far shore (it has what it carried), and landings by air.
- **Siege**: surrounds a strong base, cuts its roads, wears it down with Mortar Pits (the player approves building).
- **Fall back to a line** and the **strength check**: built Dec 31 2026 (README "Commanders").
- **Joint attack**: two commanders hit one target from different sides at the same moment.

Where the next ones attach: a new goal is an entry in `CMD_GOALS` (its points, its check, its think, its phases),
words in `CMD_SAYS` and `CMD_BRIEF`, a line in `CMD_MENU` (js/armies.js) and its picture in `wmMake` (js/warmap.js). Open from the first version: it is
slower than a plain Attack on something undefended (it gathers and marches in ranks); very strong forts without
Railgunners cost it a good part of its army; Defend a front takes your Walls as part of the line but puts nobody in
Bunkers near it; it doesn't use Troop Carriers once an attack has set off, only to gather; two commanders share a front or a line, and
push to one line level with each other, but know nothing of each other otherwise; a Harass commander doesn't tell raids apart by what would hurt the colony most just now (say its only
Alloy), only by what a building is worth. Rivals leading their marches with a commander: the
owner said yes on Dec 22 2026 if the bench passed it, and it didn't ("Rivals led by a commander" above).

Open from the armies at the top right, the orders drawn on the map, Defend a front and Push to a line (Dec 23 2026): a line on open ground
one to three tiles below a cliff can be refused ("No robot can cross there"); on lava and among cliffs a fitted line holds little better
than one as drawn; at even strength Push to a line still fails about one time in five; an ally's orders are not drawn; a commander's
request leaves out robots holding a rally flag (the owner to say); an army that joins another's front can move the front they share (the
picture shows it before the click); on a phone the cards are only the badge and the count; a line drawn 3 or 4 tiles past a river is held at the river
(shorter to watch, but not where it was drawn: the owner to say); in about 1 place in 80 a front picked by its place still has a piece of our land before it, where
the border turns back on itself; a line drawn along the way between the two bases, not across it, can still face
the wrong side (about 1 line in 250); on a Global War map the picture under the mouse can take a tenth of a second for a far spot; the 2nd army's blue is close to
the blue of COBALT's land (the owner to say); nothing on a card says how many enemies face an army, as
the fronts' cards once did.

**Global war**, for Custom games (Contingency stays as it is). **Territories** as a Victory choice on the maps there
are: built Dec 22 2026 (README "Territories"). The owner's call the same day: **60% of the territories for 10 minutes** (15 of
the Global War's 25). To say after playing it: is the clock running back a quarter as fast (not starting over) below it right? Also open: a relay mast of its
own (it borrows the Uplink's art, smaller: a later art pass); whether 1 Alloy per territory every 2 minutes is felt at
all; a landing goal for commanders (Take and keep only walks). Known limits in the computer's own games, both from the set of 12 in
README "Territories", with no winner at the 60-minute cap since rivals grow outward:
- **An even 2 vs 2** (Twin Valleys, seed 6): 6 to 6 for most of an hour, 7 to 5 at the end and no clock running. 35.5 minutes before.
- **Islands, seed 5:** 26.1 minutes before; now a clock running from 57.3, and left to play on it is won by territories at 62. One mast
  goes back and forth by sea, four times in the hour and about ten minutes or more apart, and each time a clock starts or stops.

**Ithaca I**, the whole atlas on one map (200 by 100 tiles, 25 territories, two colonies), **Global War** under Mode on the
Custom screen: a first version is built (Dec 22 2026, README "Ithaca I and the Global War"), for the owner to try before any new art. To say after playing
it: does a game last as long as it should; are the seas the right width (`STRAIT in tools/atlas/world_table.py`); is the ice worth having as
territory (long, poor, hard to guard); is the west too well off: over the isthmus at Tallpine
it can walk to 16 territories, so it can win without a ship, and the east to 8 (a wall of crags across it, to tunnel through, would even that).

Decided (the owner, Dec 23 2026): **long games are fine** (most of theirs run over an hour), so 15 of 25 territories for 10 minutes stays. Only a stalemate
nobody can break would be worth fixing. What rivals did against each other on it, on Hard:
- With the rules as they shipped, two games, no winner in either: 11 to 8 after 60 minutes (seed 5, night and storms on too), 12 to 11 after 90 (seed 7). Both were
  still being fought: in the first one army fell from 52 to 23 in three minutes near the end; in the second each side lost 25 to 57 robots in each of the last two
  stretches of ten minutes. But the map hardly moved: after minute 35 nothing changed hands in the first and three territories did in the second, where the Delta
  and Lantern Reef stayed nobody's to the end.
- With a slightly older rival, six games: three had a winner (by capture at 25 and 28 minutes, by territories at 85), three had none after 60 (8 to 11, 11 to 8,
  6 to 13). The last was changing hands to the end. The first had one change after minute 22. The second is the one to watch: none after
  minute 30, though one side grew to 65 warbots against 8 to 19. The cause: once a Viaduct or a ferry line joined two shores a rival took them for one
  stretch of ground, left its Ferries tied up and sent small bands round by the crossing.
- Since then a rival on Ithaca I keeps landing (README "Territories", computer colonies, by sea). The same three seeds without that and with it, on Hard, a small sample:
  seed 2, no winner after 60 minutes (10 to 11), now won by capture at 50; seed 5, the same game both ways (won by capture at 31); seed 7, no winner after 90 either way,
  but no longer stuck: 14 territories taken off each other where it was 2, the lead turned around from 15 to 10 to 9 to 16, and a clock running at the end where none ever had.

Proposed for it, none built:
- **What each region is good for** (a bonus for whoever holds all of one, small and told on its territories' panels): the Rust, Ore
  Mines a tenth faster; Greenreach, Stalks grow a tenth faster; Emberwood, robots repair a little faster under its trees; the
  Long Grass, Trade Posts pay a tenth more; Blackwater, Oil Rigs a tenth faster; the Cinderlands, Smelters use less power; Steamwells,
  Geothermal Taps give more; the Bloom, Crystal a tenth faster; the Shoals, ships a tenth faster; the Polar Caps, robots there see further.
- **A commander's landing** (Take and keep across a sea: it asks for the Ferry), the thing most missed when playing it with commanders.
- **Convoys**: Container Ships that keep together with a Destroyer.

**Supply lines** and blockades: built Dec 22 2026, part of Territories with no switch since Dec 23 (the owner; README "Supply lines"). Open:
- **Air supply without a line:** an Airfield supplying every territory within a circle around it, as the plan had it. Left out: it needs
  an aircraft range, which changes aircraft in every game. For now only a working Airship line between two Mooring Masts links by air.
- Is mild right (no pay, half-speed reload, then not counting), and 30 s and 2 minutes? No robot loses health for it.
- **Rivals growing outward** (the owner, Dec 22 2026: no "rat race" of a few robots trading far territories): built the same day, README
  "Territories" (`ttyZones`, `ttySettle`). Open: whether one territory past their built-up ground is the right reach on the biggest maps.
- **A relay mast at home:** an enemy on it takes that territory, but the Command Base goes on supplying its neighbors. Fair, or too kind?
- On a few maps the 60% can't be had without an enemy's home territory: Three Mesas with three players, The Hard Crossing, High Relay
  and Twin Valleys with four each for himself. There a win by territories takes an enemy's home mast first, or its colony.
- Escorts for a lane (a Destroyer told to keep it open), now that a lane is worth guarding.

**Night sweeping east to west** and **regional storms** are built (Dec 23 2026: README "Moving night and Local storms"; two Rules for Large maps and up,
and Global War turns both on). Open there: is a night that covers a little under a third of the planet enough; a storm that carries lightning to
towers; sound panned to a storm's side; who gains on Ithaca I itself, where one colony's night comes 3 to 4 minutes after the other's (on smaller maps it
came out even). Next, in order: ships and aircraft crossing the map's edge,
and three and four colonies (these wait until the owner has played it with two: Dec 23 2026). Not decided: Ithaca I or random planets.
Decided (the owner, Dec 22 2026): 120 robots each on the Global War map (built), 90 elsewhere.
Decided and built (the owner, Dec 23 2026, "yes let us build an outpost at a held mast"): an Outpost within 6 tiles of any mast you hold, in every Territories game (README
"Territories"). Open there: a Port at a held mast the same way (today a Ferry founds one by hand, or it goes on the Outpost's land by the shore); bringing the two Workers home again. Rivals use it too. The same five seeds of Ithaca I without it and
with it, on Hard: a winner in 2, now in 3 (seed 2 by capture at 50, now by territories at 45; seed 5 by capture at 31, now by territories at 41; seed 7 none after 90, now by
capture at 25; seeds 3 and 6 none after 60 either way, 3 with a clock running at the end). They put Outposts overseas in all five. (That was before their own rule on sites
too far to walk to, `aiFarSweep`, was told to leave these alone: it called many off within seconds. On Warlord, seed 2, the west had none up overseas by minute 45 before that, four after, and held 15 to 10, not 11 to 12.)
To watch: a rival whose Ferries are busy leaves such a site waiting, gives it up after 5 minutes and tries again. Not measured on other maps.
Workers across the water (Dec 23 2026, `farWorks`): the Workers who founded a Port now repair it and build there with a ferry line home, on every sea map, for the sides people
play. Open: the same for the rivals (`FAR_WORK` 2), once Warlord games on Islands, Lakes and Long Haul: Seas show they play no worse with it. And Workers at home don't
take a line over for a job on a shore with no Fuel Station: once those there have gone home to charge, a repair waits until **Keep N Workers here** on that Port sends some back
(tried: two crossed and repaired it in under 3 minutes). Doing it unasked would mean counting the ride in `walkTimes`, as `findPath` does: every colony with a line would then send
Workers over by itself, so it wants a bench of its own.

## Suggestions from the November review (not decided)

From a full review of the game after the audit work was merged. None is planned yet; each is for the owner to pick
or drop. (Replays, the Daily Planet, Horde and shared colony co-op from this list are built.)
- **A Warlord's Repair Stations: two, and the field one moves with the front** (the owner, Dec 22 2026: three looked
  like a waste; "I follow my front with my barracks and repair station, moving each time instead of building new").
  All on the 24-game Warlord set (seeds 3 to 37, Standard and Long haul), where the rival had 11 wins, 12 losses and 1
  game without a winner (11.5, a win 1 and a draw half):
  - *Two at most, nothing moved* (`AI_MEND.most` 2): 9/10/5, 11.5. Not shipped.
  - *v1, both move up behind the foremost fort*: stopped after 3 games (1/1/1, where today's won all 3). In the game
    looked into, Long haul 11, that fort stood in reach of an enemy gun at most of its looks, and each building moved once in 47 minutes.
  - *v2, behind the foremost fort out of enemy guns' reach*: 10/10/4, 12. Never more than two stations; 43 station and 42
    Barracks moves in 24 games, 37 more called off; the field station stood 19 tiles from the foremost fort on average and
    6 from the nearest Barracks. In the 7 games where the old rival was measured the same way: 17 tiles to its 23 (the 5 of
    them with a field station), and 13 warbots repaired a game to its 7 (in longer games: 20 minutes on average to 16).
  - *v3, v2 going forward only with an army no smaller than its foe's and its base not under attack*: 2/10/3 in the 15
    games played, where today's had 5/9/1. Stopped there.
  - **v2 shipped by the owner's call** (Dec 22 2026), for how it plays and not for its score: about level, with one win
    fewer and three more games without a winner. 24 games can't tell these apart.
  - Added to v2 on the way in, for three colonies or more (the set is all two-player, where nothing changes): the buildings
    stay with one foe until the rival has been set on another for 3 minutes (`aiFieldFoe`). Without it, one rival in a
    4-player game (Standard 21) took its Barracks 56 tiles across the map and sent it back 99 seconds later.
  - Does it cost the rival its Tunnelers? Not in the games played (`tools/tunneler-ai-test.js`'s settings, the same starts with
    and without the moves): 5 Tunnelers each way over the six starts that ran past 25 minutes on either side, 5 tunnels
    without and 7 with. In a 48-minute game that made none, Fuel, army or Chips ran short, not a Worker or a site.
- **Island maps still stall now and then:** a rival dug in behind several Mortar Pits, turrets and a Keep, where the
  leader's bands keep taking Outposts that are lost again; a staging island taken first isn't tried.
- **Free-for-alls** no longer run to the cap (18 of 18 won inside the hour, *Fair turns in a free-for-all*). The rivals don't
  gang up on anyone, by the owner's rule.
- **More challenge modifiers:** no roads over water (no bridges: route planning, the Paths tool and the rival's
  bridging all need to know) and no defenses for every colony (the rival's defense planning would have to skip them).
- **Truce and tribute in free-for-all:** pay a rival (say 20 Alloy) to leave you alone, or to hit the leader, for five
  minutes. It also gives stalled three- and four-player games a way to end. **Drafted Dec 12 2026, put on hold by the
  owner ("not for now"):**
  - *Where:* free-for-all Versus with 3-4 colonies (no teams), AI rivals and people alike; not 1v1 or Teams.
  - *Diplomacy panel* (top bar, Shift+P): a row a colony (callsign, color, a rough army/economy bar, its stance to you).
    **Truce:** you pay, 5 minutes of no fire either way (robots, guns, bombers, Missiles) and no entering each other's
    land. **Tribute:** pay a rival to send its army at the leader (top score on Statistics) for 5 minutes; not if you
    lead. Price 20 Alloy (or the same worth in what you hold most), doubling for each deal with that rival within 15 min.
  - *AI rivals:* accept a truce unless clearly winning against you (1.5x your army near your border); accept tribute unless
    the leader is far stronger; may counter ("Make it 30 Alloy"); reply in their voice like the Ally panel. A rival losing
    to another may offer you a truce; a strong one may demand tribute ("Pay 25 Alloy or we march"). Normal rules, no bonuses.
  - *People:* an offer card with Accept / Decline for 30 s, through the order system (lockstep).
  - *Breaking a truce:* your robots won't fire during one; Break truce ends it after a 10 s warning, no refund, and every
    rival distrusts you for the game (no deals for 10 min, more demands).
  - *Ending stalled games:* after 60 min a colony under a quarter of the leader's strength may Yield (goods handed over,
    a loss; AI rivals yield when hopeless); every colony in truce with every other for 5 min after 60 min ends the game
    as a shared draw, "The Accord holds".
  - *Lore:* a revived Accord clause ("Accord arbitration requested. Terms logged."); holding an Uplink makes truces 25%
    cheaper (the Uplinks carried Accord arbitration).
  - *Also:* a Diplomacy setting (on in free-for-all), a bench for free-for-all endings, How to play, README, guide, a
    mission step. Open calls for the owner: rivals demanding tribute; Yield and the shared draw; Uplinks cheaper.
- **Veteran warbots** (in, Dec 17 2026: Veteran, Elite, Ace, see README *Veterans*): a warbot that survives fights earns a
  pip, so pulling a hurt one back for repairs matters. Gun slots earn nothing (owner, Dec 17 2026): an early bench had
  turtles' defenders ranking up safely behind Bunker, Keep and Command Base slits (and Troop Car windows), which made a
  turtle stronger still; now only robots fighting in the open earn ranks. Open: a rank kept through recycling, named
  Aces, a rival that leads with its Aces.
- **Map editor:** paint terrain and cliffs, place deposits and starts, and share the planet as a short code (maps
  already come from a seed plus settings; a saved edit layer on top).
- **Accessibility:** a colorblind palette for the goods (the sides' is in: js/colorblind.js); captions for alert sounds.
- **Shared colony co-op** (built Nov 2026, as the owner decided Nov 19: shared control, no fixed roles). Still open:
  whether roles should also hide whole quick menus; co-op with Teams (two people on one side of a 2 vs 2); a touch
  gesture for pings.

## Trade routes and the finished-goods market (built Nov 2026)

Kept as built (the owner, Nov 17): the prices (raw goods cost 75% of their worth); docked Terminals couldn't be attacked at
all (until Dec 11 2026); raiders leave a convoy lane's road be and lie in wait for the convoys; an escorted convoy holds while its escort
fights; no deposits on a post's ground (the owner, Nov 2026). Still open:
- **Fertile soil on a post's ground** stays: should it be moved off too, or is it fine as it is?
- **One market or one each?** Built (the owner's call, Dec 11 2026): one market board for everyone (`S.market`); a
  sale by any colony eases that good's price for all, a buy raises its cost a little; the board shows trends and the
  last runs. With it, **one Trade Post to a map**, taken and held as a knocked-out megastructure is; only its holder
  trades. **The no-fire zone around the posts is gone** (`calmAt`): only the pad stays bare. See the README's Trade
  Terminal row. *Bench* (Warlord, the 18 games at jitters 0 and 1; `warlord-bench.js` now logs each side's runs and
  who holds the post): 7/9/2 and 4/14/0 against main's 8/8/2 and 5/7/6, so 12 against 17 over 36. Not the trade:
  both sides make 0 to 7 runs a game on main and on this (the rival's Terminal stands at 15 to 25 minutes). Its band
  for the post (v1: 8 warbots from 7 minutes) cost Long haul 3's 11-minute win, so it now goes only once its own
  Terminal stands, 3 strong, never against guns or more than 2 foes (v2/v3; Long haul 3 back to the win); a Fortress
  game lost at 19 minutes with the band switched off too. So what's left is the map and the fighting at the post (one
  post, no safe ground). Open: is that a weaker rival or a different game?
  *The clean baseline and the cause (Dec 12 2026; not shipped):* the same 36 games on f21fda2c's parent and on
  f21fda2c itself, one bench tool: **parent 13/15/8, 17; f21fda2c 11/23/2, 12**, so the drop is real. Nearly all of it
  is the 12 Long haul games against the sealed line and the forward base: 9.5 to 5 (six games flipped, all toward the
  turtler); the 24 turtler games 7.5 to 7. Not the trade (0 to 7 runs a game either way) and not the Terminal (the rival
  with no Terminal, `BENCH_NOTERM=1`: 3.5 of 12). **The no-fire ground was most of it:** the parent with `calm` 0 (its
  three posts and old rules, only the no-fire ground gone; tag `diag-calm0`) falls to 6 of 12 and flips the same games
  (Long haul 7 fortress at both jitters, sealed 11 at jitter 1, sealed 3 at jitter 0). On Long haul (45 wide) the old
  three posts stood across the middle row, their 7x7 no-fire squares 21 of its 45 tiles: no line piece could be built
  there and nothing in them was shot, so the sealed line's creep past the middle and the fortress army's reach were cut
  short, and the rival's Terminal and bands by the middle stood safe. The rest is the post band: with the rival's band
  off (`BENCH_POSTHOLD=rival`) the 12 come to 7.5; the one post lands on the straight line between the bases (the
  fairest spot is the middle of the war's road), so the band and the Terminal are fought for in front of the sealed line
  and the forward base (the rival's field losses on garrison and repair tasks double).
  Tried (branch `tradefix-v1`): the post placed off the war's road (`TRADE_POST.side`: up to 14 tiles off the lines
  between colonies, 0.5 a tile, inside the fairness limit; Long haul's post goes to a flank) and no band to a post with a
  foe gun within 12 tiles: **11/16/9, 15.5**, sealed and fortress 7 of 12, turtler 8.5 of 24. Better than 12, but under
  the 17 and only by draws (11 wins as before), so not shipped. Options: keep the one post and take the bench's 17 as
  partly the old no-fire strip hobbling the sealed and fortress opponents (a new baseline of 12, or 15.5 with the
  off-road post); or teach the rival to fight the sealed line and forward base without a safe strip (its field losses
  repairing and garrisoning near the front); a bigger set before either call. Results: the session scratchpad
  `tradefix/` (`par`, `main`, `nophR`, `noterm`, `calm0`, `v1`). Bench toggles shipped: `BENCH_POSTHOLD=off|rival|turtler`
  (no band for the post), `BENCH_NOTERM=1` (the rival builds no Terminal).
  *Teaching the rival to fight the line and the forward base without the strip (Dec 12 2026; not shipped):* main
  (d1c71684) on the 36 games is **11/23/2, 12** (the same games as f21fda2c; jitters 2 and 3 on the same 36: 14/12/10,
  19, so one 36 set swings by 7). Where its army dies (TERRAFALL_BENCH_DEATHS, patched locally to log where each task was headed):
  the f:repair losses are hurt warbots walking home 60 to 117 tiles from deep in the turtler's land after a march or
  storm (AI_MEND's retreat at half health), not losses by the Repair Station; the f:garrison ones are bands called home
  and new warbots walking into the turtler's push. Its marches before 15 minutes are the worst trade (about 90 sent, 50
  lost, 20 killed in the 12 games): storms of the turtler's Command Base across Long haul priced by what stands within
  16 tiles of it while the turtler's whole army stood at its line on the way, and marches past the line around a flank
  (the way's price counted foe warbots within 6 tiles of it only). It never marched on the fortress's forward base. Each
  tried on the 36 (local branches `exp-*`, runs in the session scratchpad `tradefix/`, `pair.js`/`sub.js` for tables):
  A, a rival's warbot pulls out for repairs only with its Repair Station within 30 tiles (`P.retreatFar`), else fights
  on: **11/16/9, 15.5** (sealed+fortress 6.5 of 12); f:repair deaths 268 to 65, but they die on the march instead.
  A plus E (the way's price counts foe warbots within 12 tiles) plus F (a storm or march on the Command Base counts the
  foe's whole armed army, `aiStormWhole`): **11/15/10, 16** (7 of 12). E+F without A: 8/14/7 over 29, worse.
  E+F' (F for any target within 20 tiles of the foe's Command Base): **10/16/10, 15**. F'+G (G: an enemy gun or fort,
  built or a site, 0.3 or more of the way out from its own base is a march target and preferred, `aiForward`): **10/15/10
  over 35, 15**. Mortar Pits when outnumbered 1.4 to 1 (B) almost never fired: the first six games matched main. So
  every one turns losses into draws (the turtler's push comes later or holds off) and none adds a win: the rival's
  early storms are also where its quick wins come from (Long haul 3 and 7 at 11 minutes, sealed 11 at 12), and late it
  stalls at the bot limit (MAX_BOTS 90) with 50 to 58 civilians and an army of about 31 against 39 to 50, its Foundry
  waiting on the limit or a Worker for a third of its looks. Open: what breaks a sealed line or a forward base once the
  rival stops feeding it (a leaner late economy at the cap, a Bulwark-led storm of the line's guns), and whether a 72-game
  set is the least that can tell a change of 2 from noise.
  *A leaner Warlord at the cap (Dec 13 2026):* on main's 36 its Foundry at 45 minutes worked 25% of its looks, waited
  for Alloy 28%, Chips 21%, **for its Worker 14%** (the turtler 7%) and at the bot limit only 4%; the army target, not
  the limit, held its army (`armyRoom` is the smaller of the army it wants, about the turtler's and 6 more, and 0.4 of
  the limit, so its civilians filled the rest: 49 at 45 minutes). The Worker waits were the Foundry's Worker sent off to
  help elsewhere while it waited for parts (`benchHolds`) and slow to come back. Tried (local branches `exp-civ-*`, runs
  in the session scratchpad `civcap/`):
  D, Keep staffed on its Bot Foundry out of triage (a player's button, `b.keepStaff`): **13/19/4, 15** (sealed+fortress
  8/2/2, 9 of 12); jitters 2 and 3 **16/13/7, 19.5** (main 19), so **29/32/11, 34.5 over 72 against main's 25/35/12,
  31**. Its Worker waits fall to 3% and its army at 45 minutes is 27 against the turtler's 23 (main: 21 against 26);
  now it does stand at the limit (10% of looks). **Shipped.**
  C, its civilians stopped at half the limit (`armyRoom` at least the limit's half less the army; the idle extras
  recycled by aiScrap): sealed+fortress 4/5/3, 5.5 of 12, no better than main; stopped there.
  D+C+A (A: warbots pull out for repairs only with their Repair Station within 30 tiles, `P.retreatFar`): jitters 0 and
  1 **15/11/10, 20** (sealed+fortress 8/1/3), jitters 2 and 3 **18/10/8, 22**: **33/21/18, 42 over 72** against D's
  29/32/11, 34.5 and main's 31; more draws, but 4 more wins than D and 8 more than main. **Shipped** (with a Tunneler
  order kept past the civilian cap: the cap had stopped the rival ever making one in `tunneler-ai-test`). D+A without C:
  12/19/5, 14.5 at jitters 0 and 1 (D alone 15), so A alone adds nothing and C alone nothing either; together they do,
  or 72 games still can't tell. At 45 minutes D+C+A has 44 civilians (D 50) and an army of 22 against the turtler's 18
  (D 24 against 22); its Foundry waits on the limit 4.5% of its looks (D 11%). Open: its Foundry still waits on Alloy
  and Chips more than half its looks; a 72-game D+C to tell C from A.
- **The rivals' escort:** two warbots, as for a person; the plan's "an Outpost on the way" isn't built.
- **Ports and ships:** a Port-side Terminal (Container Ship convoys) would suit the island maps.

## Missions: follow-ups from the tutorial campaign

- **A rail-only line.** A far Rail Station needs a road to be built at all (its builders and materials come by road),
  so Iron Road asks for one. Trains bringing a station site its materials would make a track-only line possible.
- **Bombs on a Command Base** didn't visibly dent it in the Final Descent solver runs. Worth a look with the bombers.
- **Mostly waiting.** Breakthrough is mostly research timers, and Assembly Line and Pipe Dreams take a scripted player
  4-7 minutes; their Hard clocks are generous on purpose.
- **Final Descent** is a real war now: if players find it too hard on Normal, its rival could go to Medium there.

## AI stalemates

Still open: a colony left with no Chips and no Road Train can't trade at all; on Islands a well dug-in rival can still
hold out to the clock against a leader landing band after band; at the Normal level Ore near home is sparse, so the
first minutes hang on how well the rival picks its first Ore Mine.
- **Late-game Ore** (shipped Nov 24 2026). Tried, not shipped: starving for a Mine from the start (no 15-minute gate) made
  every game longer and turned the Salvager from 14 to 7 of 16. Open on the Hollow: a Deep Core finished with no Fuel
  left gives nothing; a rival might keep one oil seep for its Generator.
- **Maglev raids** (`aiMagCut`): room to tune: a pylon in the middle of a long line, not the Terminal by an Outpost.

## Knockouts in three-way games (Dec 14 2026)

The owner's ask: in a three-way game against computers one colony's slug of warbots walked into another's base and
took it in seconds. Shipped: the capture clock (15 s for a Command Base and a Keep), hatch fire, the attackers holding
their fire on the clock, the bigger of two foes' bands keeping it, and the rivals' guard at home (README, *The capture
clock*). Bench: `tools/ffa-bench.js` (`set`, `show`), 12 Warlord free-for-alls (Standard, The Wheel, Crater; seeds 3,
7, 11, 21; 60-minute cap).
- Before: 10 of 12 won outright, 1.8 knockouts a game, the first at 21 min (mean), a knockout 16 s (median) after the
  band arrived, 44% of assaults taking the base. After: 10 of 12, 1.8, 26 min, 34 s, 32%.
  The 36-game Warlord set (turtler, sealed and fortress, jitters 0 and 1): 13/11/12 before, 19/7/10 after (score 19 to 24).
- **The stall that the first clock had** (25 s, before the attackers held their fire): 7 of 12 won, 5 to the limit.
  The band kept shooting the base at 0 (which did nothing), ran out of Ammo, went home to reload, and the clock ran
  back; on Standard 21 one band beat the same base to 0 eight times in 15 minutes and never took it. Holding the rivals'
  marches on a clock they started (`aiHoldClock`, `aiOnClock`) didn't help, because the robots dropped out of the count
  as soon as they were dry. Fixed at the root in `strikeBuilding`.
- **25 s with the fix**: 8 of 12 won, 4 to the limit, a knockout 47 s after arrival. Too many draws; 15 s kept the
  games ending. The extra draws weren't clock stalls but two-colony endgames where the leader never stormed again
  (Standard 21, Crater 7): see *AI stalemates*.
- **Open**: the home ring (`AI_RING`) shares `P.defWant` with the front's and a hit fort's guns and waits for them, so
  by the time a base is stormed it usually has no Mortar Pit by it (0.1 on average). Giving the ring its own slot
  changes the rival's whole defense spending and needs the Warlord set. The guard at home (`aiHomeFirst`) seldom has an
  army to call: a base that falls has 2 to 4 army robots left in all.

## Balance audit, Nov 22 2026, and the parity pass

The owner's goal: every rival doctrine wins 6 to 10 of 16 in the core batch (10 doctrine pairs x 4 games: Standard 11
and 23 seats swapped, Chokepoint 5, Standard Large 31; Colonist, Nuclear race on, The Rust), for Murmur Off, Quiet and
Active, megastructures on. Shipped then: the Engine the Steward's project only with Planetary events, the Lance and Ray
only with half their cost in hand, the Deep Core from 20 minutes. Latest wins of 16 (Salvager, Herald, Steward,
Architect, Warden): Off 10, 8, 7, 8, 7; Quiet 14, 11, 5, 3, 7; Active 14.5, 8.5, 6, 4, 7.

**The owner's answers, Nov 23 2026, built:** the Murmur spread their attacks more evenly (`murmurFair`); the hangar fix
for every colony (`yardHeld`); the Warden tweak on Active (army 1.15, its ring from 20 minutes).
**Owner, Nov 24: leave the Salvager as a tough opponent for now.**

Tried and held back (branch parity-nov22): the Architect's Alloy reserve (Silos finished, wins 17 to 14); the Warden
on Active beyond the tweak; bombers against a dug-in enemy (40 Airfields, 3 bombers); a computer-run colony arming 12
robots for the Harrow; trims of the Salvager with the Murmur on (12 to 15 of 16 whatever was tried). Open: how much Ore
and land each doctrine gives up to the nests, or a Salvager rule for Murmur maps; the Architect is weakest on Quiet (3
of 16), its Silos still late; megastructures never decide a game between rivals (49% of games are over by 20 minutes):
pacing (build times or costs to two thirds) is the owner's call.

## Balance decisions

Decided: Fuel a bit scarcer (one Fuel recharges 2 batteries); Viaducts stay open to both sides; a nuclear missile that
lands on a Command Base destroys it; Brutes break through Walls slowly; Road Train wear stays as it is. Still noted:

- **Smelter recipe.** Tried 2 Ore + 1 Fiber → 2 Alloy to ease Fiber; on Standard maps Ore then ran short
  (Smelters waited for Ore 56–88% of the time) and games stalled, so the 1 + 1 recipe stays.
- **Sky islands AI-vs-AI can stall:** every tile of an enemy mesa is within reach of a gun or a Mortar Pit from about
  minute 20, so a band flown in by Cargo Plane has nowhere to land out of fire, and Ore runs out on the home mesa. Open:
  the AI guarding or replacing its crossings, pulling more from forts far from the front, bombing the Mortar Pits and guns
  first, Drop Outposts and Workers on the ore mesas (an economy by air).
- **Bombing a Viaduct's deck.** Open: should a deck be a target for warbots' Attack and the Army panel too (today they go
  for an end tower)? The rival never bombs a Viaduct (`AI_BOMB_VALUE` has none): on Sky islands that could break a stall.
- **Napalm and scorched earth.** Open: a Grove Planter's stalk groves scorchable too? Should the rival notice its own
  farms burning and turn to oil, or put Flak over its fields? Napalm on a Murmur nest or the Bloom (the Torches' first
  job in the lore) could be a later use.

## Lore expansions (held for later)

From the lore bible (LORE.md). The owner's decisions (Nov 2026): the Silence stays 31 years, the Sponsors stay faceless,
and it stays ambiguous what the Murmur are (not animals, not quite human: the owner, Dec 30 2026). (The narrator lines, doctrine voices, callsigns, region
names, Ringfall, the *Wren* and the panels' flavor lines are in.)

Open questions for the owner: should the Herald really rush (take on a garrisoned Command Base sooner), or is the gentler
Herald right? Should the narrator also speak in missions once the mission story pass is done? Should a rival's voice
answer its own events (its nests cleared, a Ringfall on its land)? A Lore Guide page could collect the panel lines and
loading lines a player has seen.

These wait for a later expansion:

- **Mission story pass.** Rewrite the campaign briefings as "your first terrafall" in the narrator's voice, keeping the
  tutorial clear.
- **Research Lab story.** Results written as findings about the Murmur and the Silence, the last one "Home signal
  analysis complete. No further instructions will follow."
- **The Pathfinder wreck.** A neutral landmark on some maps (the joint lander that built the Trade Posts and Uplinks
  and sowed the garden: LORE.md, The Pathfinder's garden), holding archive logs. The campaign's last mission is played
  around it (CAMPAIGN.md).
- **Landmarks and named places for every map** (the owner: second batch, after the living-world layer). Each map gets a
  name and a few named landmarks (a waterfall off a cliff, a fallen ring shard with a crystal spire, a stone forest, a
  frozen lake), labeled in faded atlas lettering when zoomed out, each with a line of flavor on tap. Also: the
  Pathfinder's arrival camps (empty shelters, a lit "Welcome to Ithaca" sign, a landing field whose lights still blink
  at night) and the half-buried wrecks of earlier landings that failed, each with a log for the Archives. A
  once-a-game moment for each biome: a herd crossing the Long Grass, geese over Emberwood, a lava flow in the
  Cinderlands. Needs new art. The campaign's set pieces are listed in CAMPAIGN.md. (Contingency's battles have the
  atlas's own landmarks and wrecks now.)
- **The Hollow** (built Nov 2026). **Decided (owner, Nov 17):** no Trade Posts or Uplinks (the Pathfinder never mapped
  it); the Deep's mound stays as it is; four contested breaches; roof rock every other tremor; Colony's daytime raids are
  gone (packs only at night, in the Hollow in the surges); Small maps get a second oil seep by home; Off stays allowed on
  the Hollow, with the menu's warning; Colony on the Hollow caps the exits open at once; keep it hard there, it's their
  lair. Open: three or four players (the layout is made for two); with Fuel low later on, a pump can wait behind other
  sites for a slot (seed 12: no Oil Pump for ten minutes with 111 Crude on its own land); a storm beaten once could wait
  for what the base takes (Small seed 25: four crushing storms lost to the guns); *Into the Hollow* still has no Murmur.
- **The Murmur in regular games** (built Nov 17, as the owner decided: Off / Quiet / Active, Active by default, never on
  Argos; nests send nothing by day; the rival keeps 6 tiles off a Versus nest, owner OK; Quiet stays light, owner OK;
  Always night stays a choice with them on). Open: art for the tunnels and exits (procedural for now:
  `paintTunnelTile`, `paintTunnelVeins`, `drawBurrow`, `drawExitScar` in js/render.js); whether Torches should burn
  tunnels out.
- **A campaign mode built around the Murmur** (the owner's long-term wish): the owner's outline is in CAMPAIGN.md, 15
  missions in three acts, from the landing in the Rust to "No further instructions" at the Pathfinder. Its music is
  ready (**The Long Silence**, `MOODS.campaign`, `musicStory(level)`). Open: whether a mission should play it all
  through in place of the build themes, or only in its briefing and quiet stretches; whether the Now playing card should
  show over the Lore guide.
- **Archives.** The main menu's Lore guide (`#screen-lore`) is the archive as it stands, the same for everyone. Next: pages that fill with logs found across games (ark construction updates that stop, the last
  transmission's background noise, the *Wren*'s silent waystation, machine traffic from other Catalog worlds, one signal
  that matches no robot protocol), so players weigh what the war left of Earth and mankind without ever being told (LORE.md, "The question of Earth": every sign reads both ways).

### The Murmur as a real enemy

The forms (Scuttler, Brute, Leech, Spitter, Sapper, the Harrow) and their art are in. Still open from the lore's list:
the Research Lab studying them (earlier warnings, better counters); regional variants (armored in the Rust, pale and slow
in the Polar Caps, violet-glowing in the Bloom: `v=rust|white|bloom` in murmur_moles.js, not rendered for the game yet);
surges after a Ringfall. A Sapper under the ground shows only within `SIGHT_R` (6) tiles of the colony on this device
(`colonySees` in js/render.js), so the tap and hover there (js/ui.js) should skip one the player can't see; and whether
the Murmur's light should show on the minimap at night.

## Fallen allies, down not out (built Nov 25 2026)

Open: should the retaken Teams colony get back the robots it had (they die with the base now, hence the crew)? Should a
long-down colony's buildings in Horde decay or be the waves' first target? Is 35 s with no Murmur too hard to manage in a
late wave? Three- and four-colony teams (more than one down).

## Horde (built Nov 25 2026)

The owner's answers: Fixed or Endless as a setting, Long Haul only for now, pure survival, big waves; Warlord's waves
uncapped (Nov 26); co-op side by side on Long Haul 2v2. Left / open:
- Balance from real play (the gaps, the growth, the Harrow's health in the early boss waves, the salvage, the Command
  Base's toughness, the Maw's 600 armor); is co-op's ×1.8 right?
- Horde on other maps (the Maw opposite you); side by side for three or four; whether a held-over backlog should show on the top bar.
- Art: the Maw is drawn from the nest art (bigger, ringed with spires); its own mound and mouths would look better.

## Terraforming (stages 1 to 5 built Nov 26-27 2026)

**Owner's direction:** use this to expand **Colony mode** with greening / terraforming goals, and as part of the
**main campaign** and other campaigns (e.g. Contingency territories greened, campaign chapters with terraforming
objectives). Check LORE.md before writing the setting's side of it (the war ravaged Earth; never say whether Earth
or mankind survived it).

**The owner's decisions still in force:**
- Stage 1 (Nov 26 2026): **Stone supply: keep the split** (raising's Stone by Hauler where a road reaches, else from
  storage; filling's always from storage); **fill shallows reaches 6 tiles from the original shore** (`TERRA.reach`);
  **Graders run on batteries like Workers**; **lowering yields less than raising costs** (Lower 2 Stone a level, raising
  4; Dig channel 3).
- Stage 2 (Nov 27 2026, "go with your recs for all"): grove Fiber stays with the Nursery's own Agribot; water keeps the
  shared pipe; napalm and Scorch the earth still ruin rich soil and Reclaim brings it back; the Polar Caps thaw to the
  Long Grass first, then Greenreach; rivals route around a foe's groves, a light nudge; the Atmosphere Engine's rain
  counts as wet ground; a Composter keeps Fiber + Stone.
- Stage 3 (Nov 27 2026): spent seams don't refill; the Thermal Plant powers the Maglev and the Mass Driver, not the
  megastructures; rivals don't build Thermal Plants, Seam Drills or Seed Masts; anyone nearby can gather ripe grown
  Crystal; the Thermal Plant's reach (3) and cost stay until play-testing.
- Stage 4 (Nov 27 2026): earthworks are terrain, for everyone (blocking stays as it is); the Attack order on an
  earthwork is built; rivals don't build any of it, no change for now, revisit after play-testing.

**The rule for when rivals terraform (the owner, Nov 26 2026; not built yet):** a rival terraforms only a little, and only
where stage 1 clearly pays in a long game, never as a habit or for show. The cases: *flattening* a little ground for
room when its land has no spot left for a building it wants (a Mine or Smelter on a field ringed by rises, a
megastructure's footprint); a *land bridge* of filled shallows to a near island it means to hold, when the fill is
cheaper than a Port and Ferry or a Viaduct; *filling a channel* that blocks its expansion toward Ore or Crystal it is
short of (P.short). Each is a one-off job with a clear payback, a Grader or two at most, from the middle game (not in
the opening, when Stone builds its colony), and never moats, raised banks or anything aimed at a rival's ground. The
economy audit of Nov 26 2026 found nothing that needed it yet.

**Not built:**
- Stage 1: blasting cliffs into slopes with charges (new attack routes; a landslide onto an enemy road below);
  flooding; a ford-like "wadeable" dig (dug ground is plain water, so a moat stops walkers); a raised tile showing its new
  cliff face while it is being raised.
- Stage 2: a Composter's inputs could be other wastes (Crude sludge, scrap) once the economy has them (the owner's call
  for now is Fiber + Stone); rain wetness day and night, only if it reads oddly.
- Stage 4: **Breach Bank** (blow your own Earth Bank across a stream to let the water out: needs a Grader job that dams a
  stream tile with earth, and a one-shot Breach order); the runner-ups as upgrade tiers (Gabion Berm, Slit Trench); the
  caved-in exit's rendered look; the Mole (a robot bore); the Sluice's opening as an 8-frame loop; the flood on the
  Contingency globe; `EW.light` and the other numbers (`EW`, `SLUICE`, `CAVE`, `SAP`) to tune in play-testing.

## Map audit follow-ups (Nov 27 2026)

Left open: the starter Crystal under the Dam's ramp feet on Small (a layout choice; not changed). **Decided (the owner,
Nov 27 2026): `HOME_FIELD` stays at 4.**

## Idea: The Arrival (owner, Nov 29 2026; far future, after the main campaign; not canon yet)

The owner's thought: after the main campaign, the player's vanguard has won Ithaca I. Then a stray passenger ship
finally arrives, and Colony mode grows into a city builder as well: colonists' needs met, homes and services built,
and big transport and production networks run to keep cities happy. The aim is to make Terrafall more of a planning,
infrastructure and city-building game alongside the war.

- **Fits the canon's open door.** LORE.md, "The question of Earth": "Not every ark is accounted for. Human survivors
  stay possible for later expansions." One late ark, off course and decades overdue, is that door. It must still never
  say whether Earth or mankind survived the war: the passengers left before the last transmission, or don't know, or
  won't say. Changing the canon
  (humans on screen) is the owner's call when this is planned; LORE.md is unchanged for now.
- **What already points here:** the Arrival clock, Passenger Town and the empty shelters, Arrival City
  (megastructure), the Wren's cargo lists (seed stock, school tablets, children's shoes), the Pathfinder's survey
  districts ("future bathing and greenhouse district", "coastal settlement, phase two"), terraforming and the greening
  meter, the animals filed as "colony stock". The robots have spent 31 years building for people who never came;
  the payoff is that the roads, the lit signs and the shelters finally get used.
- **What it reuses:** roads, rail, Maglev, express highways, trucks, ports and air freight, Depots and supply
  orders, feed links, the goods chains, terraforming, day and night, the City-building ideas (layout matters).
- **What's new to design:** colonists as a population (housing, food, water, power, health, schooling, work,
  happiness), service buildings with catchments, passenger transport (buses, trams, passenger trains), zoning or
  districts, growth and decline, and how war threats (the Murmur, other vanguards' remnants) still press on a city.
  Whether robots stay the workforce and colonists set demand, or colonists work too.
- **Questions for later:** a separate mode or a phase of Colony mode? Does the campaign end on the ship's arrival?
  How human do colonists look at game scale (the lore avoids humans on screen so far)? How many come, and do more
  ships follow?

## Public games, left after the last check (Dec 24 2026)

What two testers with changed pages, bad lines and old versions found and wasn't repaired, or was repaired only in part:

- **A player slightly fast.** The player whose turns are furthest ahead can make the game run up to about 9% fast for everyone
  (a changed page only). Nobody gains by it, and holding the pace on the relay would hurt honest pages after a stutter. Left.
- **Just after the server is updated** in the middle of a game, its record of the turns may be a minute old, and for a minute and
  a half it takes a waiting player's word for it that another has gone, three times and then once a minute. A changed page could use that to put
  someone's colony in the computer's hands for a few seconds, until their page asks for it back. Update the server when nobody is playing.
- **The one who is asked for the game.** Someone who comes back is given the game by the first player still in it. A changed
  page that never sends it can leave them waiting (a page with a game on screen goes on with that after 20 seconds; a reloaded
  one has none). A remedy: whoever is asked and doesn't send it within about a minute goes out of the game.
- **Reloading the page after a long drop.** In a lobby that was public, someone whose place has gone gets back in by themselves
  while their page is open. After a reload the relay doesn't know them, and the new host has to let people in with the code first.
- **Whose game counts.** A host with a changed page decides the game the others have. So does whoever stays with a changed page while the other one's
  line is gone for ten seconds or more (in a game that was never public, while they look at another tab too): whoever comes back is given theirs.
  In a public game nobody who is connected can be brought back to another game unasked. Closing the rest means the room keeping the game itself.
- **Slow on purpose.** Someone who sends a turn every second and a half to two seconds makes the game crawl and never uses up the patience of a
  public game, which counts waits over two seconds. The others can leave. A lower limit would put out honest people on slow computers.
- **A line that dies without a word** counts as connected for up to 10 minutes, so in a public game the host can't go back to a restore point meanwhile.
- **Dropped in the first 15 seconds of a public lobby**, a guest who comes back while the host's line is down too is told that the game is full: their
  seat was given up (`JUST_MS`) and the game isn't on the list just then (`listing()`, `relay/src/index.js`). It needs the server.
- **Titanium on the list.** An open game's card doesn't say that Titanium is on (nor Nuclear race or Megastructures); the lobby does. The relay leaves it
  out (`card` in `relay/src/index.js`), so it needs the server and `onlineWords` in `js/online.js`.
- **A game stopped by an error.** A page that stopped alone could ask for the game and go on by itself, without a reload. If even the stopped
  game can't be saved, nobody can be let back into it. Only the host keeps restore points: with the host gone for good, the others have none.
  With the pause menu open, part of the banner is behind it. In a battle of a Contingency campaign *Withdraw* does nothing once an error has
  stopped it: the way on is what the banner says, to reload the page and rejoin.
- **Small things in the lobby and on the list.** Someone the host removed still sees that game with a *Join* that is always refused (it says why). A phone cuts a long host's name and a long mode short; a Share link on a phone fills the code in, but
  *Join* is under the edge of the screen.
- **New game on the end screen** gives a guest their own usual settings, not the map just played.
- **A chat line lost all the same.** Said while both players' lines are down, by the one who is back first, or while only one's own way out is dead for some 8 seconds: the other never sees it and nobody is told. The relay would have to keep the last lines for those who are away.
- **A chat line out of order.** One said into a dying connection is sent again after the next ones, so now and then (12 of 5,830 lines on very bad lines) it stands below a later one. The time it was said could go with it.
- **Four messages at once, with much else open** (a story line and a lost building among them): while paused at 1280 by 720 with Economy or Workforce open under a goal and two cards, the Paused bar covers part of one; with Paths open under three cards the last runs off the bottom (`placeToasts`, js/ui.js).
- **The newest message beside a panel over the whole width** (`#toasts.one`): one of four lines lies about 15 px over the panel's lower edge, and in multiplayer the Chat button covers its top left corner.
- **A message over a card** takes the click meant for the card's button (*Call off*, say) and moves the camera there, until it goes after up to 12 seconds.
- **Stopped games, more of them (the last look, Dec 25).** One false turn packet from a changed page makes the honest pages of a game that has
  already stopped for everyone believe that the others play on, and they hand over their colonies (`mpReceive`, js/lockstep.js: it takes `some`
  other past the stop; `every` would hold, at the price of about 12 seconds' wait when two of four devices stop alone). Someone who reloads
  when another had reloaded in the last second before the stop isn't given the colony back. A refused going-back is never called off
  while the lines ping, so the host can't ask again without a reload: count the 30 seconds from the first sending. Stopped and paused at once, with one
  person closing the page: nobody lets them go until somebody presses Resume in the pause menu.
- **Someone far behind on a slow computer** has 24 ms a frame to catch up in (`LS.CATCH_MS`): when a step takes longer, they get one step a frame, are
  given their colony, lose it again and stay behind for long. A larger budget while far behind. The banner then says that the connection
  dropped, though it was only the page that was slow.

## Rail gun train (later)

- **Rail gun train** (later, the owner's idea, Dec 7 2026): a train-mounted heavy gun, artillery on rails. For later: nothing is designed yet.

## The Underway (Dec 23 2026): open questions

The great cavern far under the caves, built as the owner picked and named it (look A, Rivers of root); how it works is in README.md, "The Underway".

- **To tune by playing:** how long the dig is (`UC.digSecs`, 12 minutes), how much is down there (`UC.crystal`, `UC.uranium`), how fast drilling wakes them (`UC.add`, `UC.fall`), how many come (`UC.waves`). The fights were measured with
  robots put in place by a test, not by people.
- **Rivals** never dig down or settle there, by plan. Should a rival that raids it often keep the way in for itself?
- **The minimap** shows only the ground a colony or its allies have seen, and black for the rest: decided by the owner on Dec 24 2026, "so there's something to explore" (the main view hides nothing). `UC.sight`, 9 tiles, is how far they see: to tune by playing.
- **To check on real machines:** how smooth the view of it is on the owner's graphics card (so far it was only drawn without one), and its hum with someone's ears.
- **Small things known and left:**
  - Road down there goes slowly while no road leads down: the crew from above arrives with little charge and has to charge first, or is swapped for another on its way (in a test the tiles waiting down there went from 39 to 57 in 12 minutes: more were planned than paved). Rare (the card lays the road down first), and who paves is chosen the same way in every game (`stepRoads`).
  - Haulers whose road passes a Murmur nest in a cave set off, turn back and set off again: goods for storage wait only 5 s after a scare (`SHY_WAIT`), on purpose, and the message says to clear the road. Longer would hold up every base that is shot at.
  - *You are through* is not said again on the device it was read on; the same save loaded on another one, or after another game with the Underway, still says it once more (`ucxLooked`).
- **For every game, at some later release:** with caves only (no Underway opened) a base whose Haulers are all below when the portal is lost still waits for good for the new portal's materials. `ucHaulersCut` is the repair; it only counts with `S.uc.open`, because games without the Underway were to play exactly as before.
- **For every game, at some later release:** a commander's Torch with a full tank and a low battery goes to and fro between its place and the Fuel Station, 60 to 80 changes in three minutes (`cmdCare` sends it to refill, and the tank is full). Tried in a copy: `&& agAmmoFrac(u) < ammo` after `botTank(u.type, u.owner)` there, and it goes once and charges. Left because it has nothing to do with the Underway and changes every game with Torches.
- **For every game, at some later release:** a road tile in an ordinary cave can go to and fro between a Worker at the cave's far end and those above by the tunnel (seen in a test: 60 times in half a minute, and then it was paved all the same). With the cavern open it can't (`nextPaveTile`, `stepRoads`: only one on the tile's own level takes it over). Taking `S.uc.open` out of those two lines repairs it in caves too, but games with caves then play a little differently from before.
- **For every game:** in a planning pause the Paused banner goes under a tall card at the top left (a storm's, the Underway's), but the messages stay where they were: it lies over the lower one (`syncPlanBanner`, `placeToasts`).
- Left out by plan: anything to win or attack at the mound, salvage from the robot parts, more than one cavern a map.

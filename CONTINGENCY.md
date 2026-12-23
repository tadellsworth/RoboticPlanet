# Contingency: design plan

A replayable planet-conquest campaign, apart from the Main Campaign (CAMPAIGN.md). You conquer Ithaca I territory by
territory on a turning globe, and each fight is a short Terrafall match. Inspired by Galactic Conquest in Star Wars
Battlefront II, but the name, look and rules are ours. Drafted Nov 21 2026. Items marked **(owner)** are already
decided; items marked **[open]** wait for the owner. The idea's first notes are in IDEAS.md, under Contingency.

## The fiction

Contingency starts at T+1 (2235). The Accord has just been ruled void, and every vanguard's sealed orders open:
*secure Ithaca I for us.* Each run is one way those orders could have played out. **One turn is one year on the
Arrival clock**, so a full run goes from T+1 to T+31, which is the present day in the rest of the game. The last turn's
report reads "Arrival clock: T+31." It's a quiet echo of every normal match, and the game never explains it.

**Voice.** Turn reports are written in the colony's log voice (LORE.md, Your colony's voice). Each rival speaks in
its doctrine's lines. The war ravaged Earth, and nothing ever says whether Earth or mankind survived it. Probability of contact drops a little each turn and is never
shown as zero.

## Factions

**Decided (owner, Nov 21):** you pick one of the four vanguard callsigns, and that gives you a perk and one card only your
callsign has. Each of the other three callsigns gets a random rival doctrine, shown on the globe, or you can set them
in Advanced. Doctrine also decides how each rival plays the globe (see Rival AI). The two ideas in IDEAS combine
cleanly this way: a callsign says who sent you, and a doctrine says how a rival thinks.

**Deeper factions (built Dec 22 2026; the owner approved the list and the panel's design).** Each callsign has a founding
strength in every battle and one on the globe, a weakness, a card of its own, a milestone and three **sealed orders**.
The first table is what it starts with, the second what it opens.

| Callsign | On the globe | Weakness | Milestone (opens the next order at once, once a campaign) |
| --- | --- | --- | --- |
| COBALT: roads, movement, supply | **Through Road:** a Command Group can redeploy two borders through land it holds; attacks cross one | A fortification level costs 7 Reserve, not 5 | 6 territories linked to home, by land or sea |
| RUBICON: industry, heavy armies | **Iron Ranks:** a beaten Command Group keeps its stars (one at 1 star is still lost) | Bio Farms 20% slower; the Murmur spreads into its land ×1.5 as often | 4 battles won |
| VIRIDIAN: growth, holding, clearing | **Old Growth:** territories held 5 years pay +1, up to +4 | Bot Foundries 25% slower for a battle's first 5 minutes | The Murmur cleared from 2 territories |
| TYRIAN: money, orbit, deals | **The Ledger:** the first card each year costs 2 less; a Trade Post pays +1 | Each Command Group lands 1 warbot fewer | Both Trade Posts held, or 40 Reserve banked |

Orders open at **T+6, T+12 and T+18** (November's T+6, T+14, T+22 left the last one barely used: half of all campaigns end
by T+23). Each is one of two, kept for the campaign.

| | I (T+6) | II (T+12) | III (T+18) |
| --- | --- | --- | --- |
| COBALT | Seawall Standard, or Interstate | Supply Lines, or Relay Convoys | The Grand Trunk, or Accord Engineers |
| RUBICON | War Foundries, or Deep Shafts | Heavy Patterns, or Salvage Rights | Mountain Works, or Siege Doctrine |
| VIRIDIAN | Firebreak, or Green Belt | Regrowth, or Biofuel | The Garden Holds, or Last Harvest |
| TYRIAN | Station Keepers, or Ledger Keepers | Pathfinder Codes, or Contract Crews | Truce Broker, or Orbital Strike |

What each does is written once, in `CONT_ORDERS` (js/contingency-orders.js), which the panel shows; every number is in
`CONT_FX`. Rivals open and use theirs too, and the year report names them. A campaign from before the factions carries on:
the orders whose year has passed are open to pick. **Balance:** with the computer on every side and picks at random each
callsign wins 24 to 27% of campaigns, and the two orders of a pair are within about 5 points (`CONT_ODDS`;
`node tools/contingency-factions-test.js balance`).

| Callsign | Perk (every battle) | Its own card |
| --- | --- | --- |
| COBALT | Roads, bridges and tunnels cost 25% less and go down 25% faster | **Road Standard:** the battle starts with your base already linked to its nearest Stone and Ore by road |
| RUBICON | Ore Mines and Smelters work 15% faster | **Foundry Surge:** for the first 5 minutes the Bot Foundry builds at double speed |
| VIRIDIAN | Bio Farms and Agribots work 20% faster | **Reseed:** a territory loses all its Murmur and grows +1 income for 3 turns |
| TYRIAN | Trade Posts give 20% better rates | **Ledger Credit:** buy any card at half price this turn |

### Special units (built Dec 23 2026; the owner approved the four, picked their looks, and set what they are worth)

In a battle each callsign's Bot Foundries can build one army unit no other callsign has. The rules are in
`js/contingency-units.js`, every number in `CONT_UNITS`. **The owner's target:** each worth about five more warbots, "a good
unit but not overpowered".

| Callsign | Unit | What it does | What stops it |
| --- | --- | --- | --- |
| COBALT | **Quartermaster** | Its side's army robots within 4 tiles have Ammo and charge, fire a third faster and take a third less damage. It lays road as it goes (free, never on a rival's land) | 50 health, no gun: shoot the truck |
| RUBICON | **Crucible** | Every 2 enemy colony robots destroyed within 5 tiles become a warbot, poured in 2 s, up to 8 a battle | Fight more than 5 tiles off. The Murmur don't melt |
| VIRIDIAN | **Rainmaker** | A jet every 1.4 s, 4.5 tiles: up to 6 robots thrown 1.5 tiles back and down (1.7 s, and as long again too wet to shoot), or a gun silenced while it's soaked and 3 s after. No damage | A Bulwark always stands firm, and with its shield up so do the robots within 1.2 tiles of it; the Murmur's Brutes, Sappers and Harrows |
| TYRIAN | **Landing Beacon** | The kit's waves land where it stands, and 4 more warbots at 20 s and each minute after, three times a battle; 10 s of warning, a column of light; never within 8 tiles of an enemy Command Base | Hunt it down (30 health): with it lost they land at the base |

- **Two a battle, one at a time;** 5 rounds of parts each (5 Alloy, 5 Chips). On Top of the list first it is built before
  the list. The totals (warbots poured, calls made) are the battle's, not the unit's.
- **It looks after itself.** With no order it keeps behind the thickest band out on one; ordered with others, behind
  those; sent alone to open ground, it goes there and stays. Ordered into a garrison it waits outside until it's sent on; called
  home with the whole army, it goes out with it again. Sent alone at an enemy, robot or building, the order
  is refused, and one whose army is lost on the way drops it. It takes and holds nothing (`botHolds`), and an Army Group under a commander, or
  on an Attack, Raid or Patrol, lets it go when nobody else is left. Hurt, it goes to a Repair Station only when sent.
- **Everyone is told** when one comes out, with what to do about it.
- **The computers** build theirs once a battle is 2:30 old and they have 5 warbots, and order up to 2 Bulwarks when
  the other side has a Rainmaker (`CONT_AI_UNIT`). In auto-resolve they count for nothing: every side has one.
- **Measured** (24 fights each, both ways round: two equal bands in the open with more landing at 1 and 2 minutes; and an attack on a
  fortified base), as how many more warbots would do as well:

  | | In the open | Against a base |
  | --- | --- | --- |
  | Quartermaster | 4 | 3 |
  | Crucible | 3 to 4 | 2 |
  | Rainmaker | 4 (2 when the foe brings two Bulwarks) | 4 |
  | Landing Beacon | 4 to 5 | 3 |

  A little under the target for one; a side can build a second.
- VIRIDIAN's first idea, the Scarecrow (a decoy), was turned down by the owner; the Rainmaker took its place.

## The globe

**The map is LORE.md's atlas (approved Nov 21; drawn anew Dec 22, the rules unchanged).** The territories, their land borders and the sea crossings are in
`tools/atlas/` and listed below.

- **What it is.** The turning Ithaca I from the main menu (js/menuplanet.js), which you can now spin and tap. Its
  surface is cut into **28 territories** grouped by region. Borders are drawn in faint atlas lines with region names,
  and each territory is tinted by its owner's color.
- **Layout.** Fixed region areas, but each run deals out the territories' resources, specials and home starts from the
  run's seed. So the Rust is always red desert, but its Uplink or Ore field can be in a different place.

| Region | Territories | Usual specials |
| --- | --- | --- |
| The Rust | 4 | **The Pathfinder's landing site** (orbital launch: the way to Argos), Ore |
| Greenreach | 3 | **Passenger Town** (the empty town: the Arrival City site), Fiber |
| Emberwood | 2 | Fiber, Stone |
| The Long Grass | 3 | a **Trade Post** (neutral, can't be taken) |
| Blackwater | 2 | Ports, oil |
| The Polar Caps | 2 | an **Uplink**, Ore |
| Cinderlands | 3 | **strike sites** (Crystal; extra after a ringfall season) |
| Steamwells | 2 | Fuel |
| The Shoals | 2 | an **Uplink**; reached only from a coastal territory you hold |
| The Bloom | 2 | Crystal; **where the Murmur start** |
| The Hollow | 1 | the Murmur's lair: an optional assault only |
| Argos | 2 | the **lunar relay** (an Uplink); reached only by orbit; no Murmur |

- **Uplinks.** Five sit on the globe, dealt out among the regions above. Four are fixed: Polar Caps, the Shoals, the
  lunar relay and one in the Rust or Greenreach. The fifth is dealt elsewhere each run.
- **Home territories.** Four starts spread around the globe, at least three borders apart. A home territory starts
  fortified (level 2), and losing it costs you a third of your Reserve.

## A turn

Each turn runs in this order:
1. **Income.** You get Reserve (the Carrier's stock) from every territory you hold.
2. **Spend.** You can buy a Command Group, fortify a territory, buy refits (permanent upgrades) or buy cards.
3. **Orders.** You move each Command Group one border at a time. All sides give orders together and reveal them at
   once; no fleets are intercepted mid-move **(owner)**. A Command Group can move to Argos only from a territory with
   orbital launch: the Pathfinder's site or a built Orbital Lift. The Shoals can only be entered from a coastal
   territory.
4. **Battles.** Every contested territory gets a battle. You choose for each one: **Play** or **Auto-resolve**
   **(owner: any battle can be auto-resolved)**. Battles between two rivals are always auto-resolved, and the report
   says who won.
5. **The Murmur spread** (see The Murmur).
6. **Events.** One may roll for the year: a ringfall season (strike sites pay double), a flare year (every battle
   starts with batteries drained), a *Wren* year (Trade Post deals are half price), a dust year in the Rust, or
   nothing.
7. **Report.** The turn's report comes in the log voice.

**Command Groups.** A Command Group is a reserve Command Base with its landing kit. You start with 2, can hold 1 more
for every 6 territories, and can never have more than 5. Each group has a rank from 1 to 5 stars:
- It gains a star when it wins a battle you played, or two wins it auto-resolved.
- It loses a star when it loses a battle and survives, by retreating to a neighboring territory you hold.
- It is destroyed if it has nowhere to retreat.

A higher rank means a bigger starting kit and better auto-resolve odds.

## Battles

Each battle is a normal Terrafall match built from its territory. **(owner: shorter, about 15 to 25 minutes.)**

- **The map.** The biome is the territory's region. The map shape comes from a short list for that region (the Rust:
  Open, Crater or Chokepoint; Blackwater: River Delta or Lakes; the Shoals: Islands; Cinderlands: Volcano or Rift;
  and so on: Canyon Maze and Fault Line were the Rust's and the Cinderlands' until those maps were removed, Nov 28 2026). Battles are played Small or Medium; a home territory is fought on a Large map, with a 35-minute cap (owner, Nov 21). Each battle's seed is fixed by the run, so loading a save
  replays the same map.
- **Who's in it.** Usually 1 vs 1. If two rivals both move into a territory you hold, you fight a three-way battle.
  An ally's Command Group in a neighboring territory can join as your teammate (see Truces and alliances).
- **The kit.** Each side lands with a kit sized by its rank, in the style of the missions' starting kits:
  - goods: 1 star is a basic stock, and 5 stars is about a 10-minute colony's worth;
  - warbots: 4 at 1 star, up to 14 at 5 stars;
  - plus anything its refits add.
  The defender also starts with the territory's **fortifications**:
  - level 1: 2 turrets;
  - level 2: adds walls and a Keep;
  - level 3: adds a Shield Dome site and Mortar Pits.
- **Winning.**
  - **Assault** (attacking a territory someone holds): capture the enemy Command Base, or have them surrender. At 25
    minutes the battle is scored on land held (the Domination count). If the scores are close, the defender wins.
  - **Uplink territories** use Uplinks victory (hold the most for 5 minutes).
  - **Unheld ground with Murmur:** destroy the nests near the landing, or hold for 12 minutes.
  - **The Hollow assault:** destroy the Deep's mound (see The Murmur).
- **Leaving mid-battle.** The battle is saved and the campaign resumes there. You can also **Withdraw**, which counts as
  a loss with a retreat.
- **What carries back.** The winner and loser, how many warbots each side has left (they become rank progress), any
  megastructure finished on the map (see Megastructures) and the fortifications standing at the end.
- **Auto-resolve.** A seeded roll from the run's RNG, so it is deterministic. Each side's strength is its rank ×
  callsign/refit factors × fortification and terrain factors. You see the odds before you choose, and they are tuned
  slightly below what a decent player gets by playing. The winner may lose a star on a close result.

## Reserve: income and spending

| Territory | Reserve a turn |
| --- | --- |
| Plain | 2 |
| Resource (Ore, Fiber, Fuel, Crystal) | 3 |
| Uplink | 3 |
| Pathfinder's landing site, Passenger Town | 4 |
| Infested by the Murmur | −1 per level |

**Supply lines.** Every resource type you hold adds that good to every battle's starting stock. Holding a Steamwells
territory, for example, means every battle starts with extra Fuel. This is why grabbing a varied spread of territory
pays off.

| Buy | Cost |
| --- | --- |
| A Command Group (lands at 1 star in a territory you hold) | 14 |
| Fortify a territory one level (up to 3) | 5 |
| A refit (permanent for the run) | 10 to 18 |
| A card (one use) | 4 to 8 |

**Refits:**
- Heavier Kit: +2 warbots in every battle.
- Forward Outpost: battles start with an Outpost built.
- Sealed Research: pick one Research Lab upgrade, done in every battle.
- Foundry Pattern: start with a Bot Foundry.
- Torch Doctrine: Torches do more to the Murmur.
- Orbital Lift Charter: cheaper moves to Argos.

**Cards:**
- **Orbital Drop:** reinforcements land mid-battle, at a spot you choose.
- **Called Ringfall:** a ringfall strike on a spot you choose mid-battle, or a −1 fortification on an adjacent
  territory.
- **Accord Ledger Deal:** a big trade at a Trade Post at old Accord rates.
- **Corvane Flare:** enemy batteries drain at the start of a battle.
- **Silent Running:** one Command Group moves two borders this turn.
- **Each callsign's own card,** listed under Factions.

Cards used mid-battle need sim orders (lockstep) and a small card bar in the battle.

## The Murmur

- **Infestation.** Each territory has an infestation level from 0 to 3. At the start, the Bloom is at 2 and the
  Hollow at 3.
- **Spread.** Every turn, each infested territory can spread +1 to a neighbor no one guards. "Guarded" means a Command
  Group stands there or it's fortified. The chance grows with the **Murmur meter**: every battle fought on the globe
  adds to it, because the war feeds them (LORE.md). Wrecks feed them, so long wars make a third enemy that threatens
  everyone.
- **In battle:**
  - level 0: the Murmur are off;
  - level 1: Quiet;
  - level 2: Active;
  - level 3: Active, with a nest near each landing. At a high meter, or late in a run, the behemoth (the biggest Murmur
    form, which only an army can bring down) appears (owner, Nov 21): the **Harrow**, built (README, "The Harrow"). The
    battle calls `spawnHarrow(x, y, p)` (js/sim.js) for it, at a nest's exit toward the landing.
- **Surges.** A level-3 territory can send a surge into a neighbor someone holds. That's a battle against the Murmur
  only: survive until dawn.
- **Clearing.** Win a battle in a territory, or keep a Command Group there for a turn, and its infestation drops by 1.
- **The Hollow assault.** A late, optional major battle on the Hollow map against the Murmur at full strength.
  Destroying the Deep's mound:
  - brings every territory's infestation to 0;
  - halves the meter;
  - slows the spread for the rest of the run.

  They never go away for good. The report says: "The murmur has stopped. … Faint signal, region unknown." Every rival
  can attempt it too.
- **Argos** never has Murmur.

## Megastructures on the globe

This is where all eight megastructures pay off in the campaign. If you finish a megastructure in a battle and win,
the territory keeps it for the rest of the run, as long as you hold it. Taking a territory wrecks its megastructure in
the fighting, unless the winner seized it during a battle that was played: then it carries over to the winner intact. Each one gives an effect on the globe, and
the next battle in that territory starts with it already built.

| Megastructure | On the globe |
| --- | --- |
| Lance of Corvane | Every 3 turns, strike a territory 2 borders away: −1 fortification, and its Command Group loses a star |
| Sundering Ray | Every 2 turns, quake a neighbor: −1 Murmur infestation, or −1 enemy fortification |
| Shield Dome | Enemy cards can't touch this territory; defending here, auto-resolve counts as +1 star |
| Arrival City | +3 Reserve a turn; counts as fortification level 3 |
| Orbital Lift | Orbital launch from here (reach Argos), and Orbital Drops cost half |
| Atmosphere Engine | This territory and its neighbors +1 Reserve; the Murmur can't spread into them; rivals' neighboring territories −1 (the storm) |
| Deep Core | +3 Reserve, but +1 Murmur infestation on its neighbors each turn (it draws them) |
| Great Uplink | Counts as two Uplinks toward victory |

## Winning and losing

**(owner: hold most of the Uplinks for a set number of turns, or take every rival's home territory.)**

- **Uplink win:** hold at least 3 of the 5 Uplinks at the end of 3 turns in a row. The rivals know this, and the
  globe shows a countdown.
- **Conquest win:** take every rival's home territory. A rival with no home left fights on in the territories it
  still holds, but it can't buy new Command Groups.
- **The last turn, T+31:** if no one has won by turn 30, the year's report opens **the window**: a last turn in which
  every Uplink territory is fought over. Whoever then holds the most Uplinks wins. A tie goes to whoever holds the
  most territory. This caps a run at about 3 to 6 hours **(owner)**.
- **The T+31 window is decided (owner, Nov 21).**
- **Losing:** you lose when you have no Command Group left and no Reserve to buy one. The report reads: "Reserve
  exhausted. Carrier dark."
- **The win screen:**
  - "Ithaca I secured for the Sponsor. Awaiting colonists. Arrival clock: T+31. Probability of contact: 0.2%. Still
    counting."
  - Then each beaten rival's on-defeat line.
  - Then the run's stats: battles, years, territories, and the Murmur meter at its highest.

## Rival AI on the globe

Each rival's doctrine decides how it moves:

| Doctrine | Strategy |
| --- | --- |
| Herald | Attacks every turn, aims at your nearest territory, ignores the Murmur |
| Warden | Fortifies to level 3 and attacks only where it's sure, holds Uplinks hard |
| Salvager | Hits weakly guarded resource territories, buys cards and Silent Running |
| Steward | Goes for Uplinks, clears the Murmur, and offers you a truce when you're stronger |
| Architect | Builds megastructures, wants Passenger Town (Arrival City), and goes nuclear late (Called Ringfall + Lance) |

Difficulty runs from Settler to Warlord **(owner)**. It sets the battle AI, as in a normal match, plus the rivals'
income on the globe (×0.8 to ×1.3). Advanced options: rival doctrines, the Murmur (off, normal, rampant), events on
or off, the turn cap on or off, and a fixed run seed.

### Rivals that react (built Dec 23 2026; the owner approved it)

A rival takes account of the sealed orders the other sides have opened, yours and each other's. All of it is in
`CONT_ANSWER` (js/contingency-orders.js).

- **Heard** (`contHeard`): an order counts from the year after the one it was opened in, when everyone has read it in a
  report. So a pick a person hasn't shown yet stays secret, with several people too. An ally's order is never answered.
  No more of the run's chance is used. (The odds of an attack still count what every side really has that year, as they
  do its walls and Command Groups.)
- **Its own picks** (`contAiPicks`): it leans to an order that answers one it has heard, by less than its strongest
  reasons of its own. The Steward and the Warden listen fully, the Architect and the Salvager by 0.6, the Herald not at
  all. TYRIAN never gives up Pathfinder Codes while it holds an Uplink. The report names the order it answers, the
  reader's own first.

  | It picks | Having heard |
  | --- | --- |
  | Relay Convoys | War Foundries, Heavy Patterns, Contract Crews |
  | The Grand Trunk | Pathfinder Codes |
  | Accord Engineers | Regrowth |
  | Heavy Patterns | Interstate, Relay Convoys, Contract Crews |
  | Mountain Works | Relay Convoys, Contract Crews |
  | Siege Doctrine | Regrowth, Accord Engineers |
  | Regrowth | War Foundries, Relay Convoys |
  | Biofuel | Heavy Patterns |
  | Contract Crews | Interstate, War Foundries, Heavy Patterns, Relay Convoys |
  | Truce Broker | Heavy Patterns, Relay Convoys, The Grand Trunk, Mountain Works, Siege Doctrine |
  | Orbital Strike | Regrowth, Accord Engineers |

- **Truces:** the terms change (below).
- **The Warden's walls** (`contWardenWalls`): on ground that faces a neighbour whose orders hit harder or sooner, up to two
  levels a year, one higher than it would build.
- **Contract Crews:** a rival that weighs an attack counts one crew against it, two at a home, whatever the Reserve (not the
  Herald). The odds a person is shown never include it.
- **Ground that pays** (`contOrderLoss`): the Salvager, and the Architect by half, value a territory more by what losing it
  would cost its owner's orders (at most 3 Reserve a year).

The report says what a rival did and why, after the year, and only where what it heard changed its plan (walls, an attack
put off, a group sent); never what it is about to do. **Balance** (9,600 full campaigns, the rivals' real picks): COBALT 23.6,
RUBICON 26.8, VIRIDIAN 25.4, TYRIAN 24.2%, against 23.7, 26.7, 25.5, 24.1% before
(`contingency-factions-test.js picks` checks it on 2,400).

## Truces and alliances (owner, Nov 21: in the first build)

- **Offers.** In the Spend phase, a rival may offer a truce, or you can offer one from a rival's card. A truce lasts 5
  turns. During a truce, neither side moves into the other's territory, and you share a border in peace.
- **Who agrees:**

  | Doctrine | Truces |
  | --- | --- |
  | Steward | Offers one when you're clearly stronger, or when the Murmur meter is high; quotes Accord clauses |
  | Warden | Accepts if you don't border its home |
  | Architect | Accepts only for a price in Reserve |
  | Salvager | Takes your Reserve and may break the truce |
  | Herald | Never agrees: "Arrival in one day. No delay authorised." |

  The orders you opened in earlier years change the terms: the Architect asks 4 Reserve, not 6, of a side whose orders pay
  every year; the Steward agrees from a Murmur meter of 30, not 50, with a side that opened Firebreak or The Garden Holds;
  the Warden refuses Siege Doctrine within two borders of its home. The button shows the price before you pay it.
- **Near an Uplink win** (Dec 23 2026: before, a side could win behind its truces). Once either side (or its team) transmits
  on 3 Uplinks, a truce has a year left; where the win could be a year away it ends at once (`contTruceNotice`: with
  Pathfinder Codes, or for TYRIAN while its second order is still to pick; in a short campaign always). No alliance comes
  of it, nobody signs a new truce with either side transmitting, rivals or people, and the Truce Broker's stands.

- **Alliance.** A truce kept for 5 turns can become an alliance for the run. Allied Command Groups in a neighboring
  territory join each other's battles as teammates, and allied Uplinks count together toward the Uplink win.
  - Only one alliance at a time.
  - Two allies can't win together: once one Uplink win is near, the alliance ends with a year's notice.
- **Breaking a truce.** Your Command Groups lose a star in morale, and every rival with a truce trusts you less (no
  offers for 5 turns). The report logs it: "Truce breach logged for review by the Accord tribunal."
- **Building it:** stage 7, with the rest of the doctrine writing; the engine (stage 1) keeps truce state from the
  start.

## Saving

There is one Contingency save slot apart from the normal slots. It saves between turns automatically, and during a
battle it uses the normal battle save tied to the run. **Ironman** is optional: one save, with no reloading a lost
battle.

## Screens

- **Main menu:** a Contingency button that opens the Campaigns screen (up to 5 saved campaigns: Continue, Delete,
  Save to file; New campaign, Load from file), and from it the new-run screen (callsign, difficulty, Advanced). The
  globe's top bar has Campaigns to switch at any time.
- **New campaign and Campaigns (owner, Dec 2026: "look cooler as well"):** full screens, with the live globe large and
  undimmed on the right and the controls on the left, all in the picked callsign's colour.
  - Picking a callsign is the main moment: four emblems, the picked one's banner (its emblem, its name, a line from LORE,
    its strength in battle and its weakness), and the globe swinging to country that suits it: COBALT the Narrows, RUBICON the Rust's
    mountains, VIRIDIAN the Long Grass, TYRIAN the Steamwells' coast with Argos over it. It never says or implies that is
    where you start: homes are dealt at random with the run.
  - **Sealed orders** on the banner opens the callsign's dossier, a drawer like Advanced: its strength on the globe, its own
    card, the three orders with the two upgrades each holds, and its milestone. Small emblems turn to the other callsigns,
    the drawer as tall for each, so you can compare them without leaving it. Start stays in reach.
  - The difficulty is five steps that rise; Advanced is a drawer over them (one drawer open at a time).
  - Start breaks the seal on the orders: about two seconds of show over a run already made and saved (any key or press
    skips it; none with motion kept down).
  - Campaigns: a card each, with its year and territories as gauges; the globe shows the war of the one pointed at.
- **The globe:**
  - spin it by drag, swipe or arrow keys;
  - tap a territory to open its card: owner, income, specials, fortification, Murmur level, megastructure,
    groups there;
  - drag a group to a neighbor to move it;
  - the top bar shows the Arrival clock, Reserve, the Uplink count and countdown, and the Murmur meter;
  - an End turn button.
- **Spend panel:** groups, fortify, refits and cards.
- **Sealed orders panel:** the three orders in turn (opened, open now, sealed), the milestone, what the rivals opened.
- **Battle card** (before each battle): the map preview, who's in it, the kit, the odds, and Play or Auto-resolve.
- **Year report:** results in the log voice, the rivals' lines, events and the Murmur's spread.
- **In a battle:** a small card bar, plus the Contingency's battle timer in the corner.
- **Music:** the globe plays the campaign theme (`MOODS.campaign`) at the Contingency stage of its story arc;
  battles play the normal themes.

## Building it (in order)

Each stage gets tested and shipped to `main` before the next starts.

1. **The campaign's engine, with no screens** (`js/contingency.js`):
   - the run state, generating a run from its seed, the territory graph, turns, income, the Murmur spread,
     auto-resolve, rival AI on the globe, win checks and saving;
   - fully deterministic (seeded RNG only).
   - **Test:** play 50 whole runs headless with every battle auto-resolved. Each run must end by T+31, and every
     doctrine and callsign must win some of them.
2. **The globe screen** (`js/contingency-ui.js`; since Nov 2026 the globe drawn as a planet from orbit in WebGL,
   `js/contingency-draw.js`, ART_GUIDE.md: The Contingency globe): territories on the sphere,
   tap and drag orders, panels and reports. Screenshots for the owner before going further.
3. **The bridge to battles:**
   - a territory becomes a new-game setup (biome, shape, size, rivals and doctrines, difficulty, victory, the 25-minute
     cap, the kit, pre-built fortifications and megastructures, the Murmur level);
   - when the battle ends, its result goes back to the globe;
   - Withdraw;
   - resuming a battle from the run's save.
   - **Check:** play-test battles to make sure they last 15 to 25 minutes.
4. **Reserve and its spending:** refits, cards, and the in-battle card orders (Orbital Drop, Called Ringfall, Corvane
   Flare) as lockstep orders with checkSave.
5. **The Murmur layer:** surges and the Hollow assault.
6. **Megastructures on the globe.**
7. **Callsign perks and cards,** events, endings and the year reports' writing (LORE tone). Ironman.
8. **Docs and balance:**
   - a How to play section `hs-contingency`, the guide, the README and IDEAS;
   - a short first-turn walkthrough inside Contingency (the Missions stay the tutorial for the matches themselves);
   - AI-vs-AI runs for balance.

9. **Several people on one globe:** see *Multiplayer*, next.

## Multiplayer: two to four people on one globe (built Dec 23 2026)

Two to four people share one globe; the computer plays any vanguard no one takes. Solo stays exactly as it is.

**The room.** The host opens a room (the usual five-letter code), picks the campaign's settings and the way to play:
every vanguard for itself, two against two, or everyone here together against the computer. Each person takes a
callsign, one each. A team wins together: its Uplinks count as one to the end.

**A year.**
1. **Plan.** Everyone plans at once: spending, sealed orders, moves. Nobody sees anybody else's. The host's clock can
   be off, or 2, 3 or 5 minutes.
2. **Ready.** When everyone is ready (or the clock runs out), all orders are shown together.
3. **Battles,** in one list. Those that share no person start together; anyone free can look round the globe.
   - Two people: an online match on that ground. It's auto-resolved only if both agree.
   - A person against the computer: Play or Auto-resolve, as alone. An ally with a Command Group next door can join.
     They share the ally's base and bring 0.6 of their group's warbots (as an ally's group counts in the odds), and it
     is their battle for the year. The battle waits for their answer unless the ally starts without them.
   - A person against the Murmur: as alone. Computer against computer: auto-resolved.
   - In a battle of three, whoever withdraws is back on the globe while the others go on.
   - A battle whose people are all away waits four minutes, then it is auto-resolved. The clock stands still while
     anyone is in a battle.
   - **Battles each (owner):** one per person per year is the default, *Every battle* a host's setting. A battle
     between two people comes first if both have one to play.
4. **Report.** Each person gets their own, their own lines first.

**Deals.** People offer each other truces: five years, and breaking one costs what it always has. The Truce Broker
works on people too: they can't refuse. Sealed orders stay secret until the year's report.

Offers are open while everyone plans: the other person sees one by the name in the bar, at once, and a yes counts at
once, so orders into each other's ground are called off. In the last year of a truce both have kept, either can offer an
alliance in its place, for the run, on the terms a computer's alliance has. Not in *two against two* or *together*,
where the teams are the alliances.

**Allies ordered onto the same ground** don't fight each other for it (`contSideBySide`; solo runs are as they were):
the stronger goes in, and the other's Command Group stops next door, no star lost, and fights beside it.

**Talking (owner, Dec 23 2026).** One chat from the room to the end (js/polish3.js, `chatAt`): open at the right in the room,
over the foot on the globe (Enter, or *Chat*), and the game's own in a battle, one you fight alone included. Everyone in
the campaign hears a line, on the globe or in any battle. *Team* sends it to your allies only; when an alliance ends, the
chat says so and goes back to everyone. The relay passes the lines on as in any match: they are no part of the campaign,
aren't kept, and someone who joins later doesn't see what was said before.

**Stopping and coming back.** Every device keeps the campaign after every step, and the newest copy counts. **Anyone
who was in it can bring it back (owner):** open it from Campaigns, share the room code, and everyone gets their own
vanguard. **Someone missing for an evening (owner):** the computer holds their ground. It defends, attacks nobody,
picks no sealed orders and saves their Reserve, and hands everything back the moment they join. Someone who quits for
good becomes a computer rival, or a new person takes their place.

How it's done: `run.mp.gid` names the campaign on every device, and its Continue (`cgmResume`) goes back into the room
if that's still open, else opens a new one that says what it brings back (`settings.cg.resume`). A device with a copy
claims its own vanguard; one without takes the vanguard under its person's name, or one nobody has come for. The host
can hand a missing person's vanguard to the computer. At the start everyone says how far their copy is and the newest
goes on (`cgmOwnCopy`), its people seated once for that room (`cgmSeat`). A place nobody came for stays open to the code
all evening. A battle under way when everyone stopped is chosen again (`cgmRewind`); one that was being played alone
goes on from where it was. Leaving asks: *for now*, or *for good* (`cgmGiveUp`: a doctrine nobody else has, and it
stays on its team).

**The short campaign (owner, built last):** 11 turns of three years each, T+1 to T+31, the host's *Length* in the room. A
solo campaign is always the full one. What goes by the date keeps its date (Old Growth, weapons, a rival's trust; the
sealed orders open on the first turn from theirs: T+7, T+13, T+19); what goes by the turn is the same a turn as a full
campaign's a year (income, moves, battles, the meter). A few numbers of its own (`CONT_PACE`, `contPace`) make a third of
the turns as full a campaign:

| | Full | Short |
|---|---|---|
| Command Groups to start with (and the cap's base) | 2 | 4 |
| Turns the Uplinks are held to win | 3 | 2 |
| Pathfinder Codes | 2 | 1 with 4 Uplinks, else 2 |
| A truce | 5 years | 6 years (2 turns) |
| The Murmur's chance to spread | as ever | times 2.2 |
| An auto-resolved win | half a star | a star |
| Orbital Strike | every 3rd turn | every turn |

Measured on 1200 of each with computers in every seat (`contingency-factions-test.js balance`): the callsigns win 22 to 28%
of full campaigns and 23 to 27% of short ones, and of any order's two upgrades neither leaves the other behind in either.
Short ones end by the window more often (six in ten, against a third), by the Uplinks four in ten, by conquest seldom; at
their end a side holds about 10 territories at most (11), 34 battles were fought (46), and the Murmur stand nearly as high (30 levels in all, 34). What a
short campaign says counts turns, not years (`contTurnWord`, `contByTurn`, `contOrderDesc`).

**How it works** (js/contingency-mp.js says it in full). The relay hands every message to every device in one order, so
each device takes the same messages through the same rules and works out the year itself. After each step the host's
device says what its campaign adds up to; a device that gets another number asks for the campaign (about 20 KB) and
carries on from that copy, so nothing depends on two browsers rounding alike (`contOdds`). What someone does while
planning stays on their own device until everyone is ready, the host's included. The host is only the first person
connected: when it goes, the next one takes over. Battles with two or more people in them are lockstep games, as every
online match is, their messages inside the campaign's own, so two can run at once; the first word of how one came out
counts. A battle with one person in it runs on their device alone, with its pause and its save. The relay's server code
doesn't change.

**In order:** (1) any seat on the globe can be a person (**done**: `run.mp`, js/contingency.js); (2) the room and the
shared year, battles auto-resolved (**done**: js/contingency-mp.js, js/contingency-mp-ui.js); (3) battles between people and beside each other (**done**: js/contingency-mp-play.js); (4) stopping and coming back (**done**);
(5) truces, alliances and teams (**done**); (6) the short campaign, balance and the guides (**done**).

## Decided Nov 21, and still open

Decided: callsigns with a perk and their own card, plus random rival doctrines; orders revealed together with no
interception; the T+31 window; truces and alliances in the first build.
Battle size: Small or Medium, and Large for home territories (35-minute cap). Nothing is open.

## The atlas: the territories and their links (Nov 21)

| Region | Territories |
| --- | --- |
| The Rust | Pathfinder's Landing, Redwash Flats, Dustgate, Ironbluff |
| Greenreach | Passenger Town, Tallpine, Stillwater |
| Emberwood | Goldleaf, Foxford |
| The Long Grass | Herdway, Ledger Post, Windsweep |
| Blackwater | the Delta, Heron Reach |
| The Polar Caps | Northcap, Southcap |
| Cinderlands | Ringfall Basin, Ashfield, Cinder Rift |
| Steamwells | Geyser Field, the Terraces |
| The Shoals | Palm Keys, Lantern Reef |
| The Bloom | Violet Reach, Bloom Edge |
| The Hollow | the Hollow (beneath Violet Reach) |
| Argos | Lunar Relay, Silent Crater |

**Land borders** are drawn from the map. The Tallpine isthmus and the Delta's shallows reach Lantern Reef on foot.
**Sea crossings** need a Port, so you must hold a coastal territory:

| From | To | Across |
| --- | --- | --- |
| Dustgate, Passenger Town | Palm Keys | the Warm Sea |
| Windsweep, Ledger Post | Geyser Field, Ringfall Basin | the Narrows |
| Heron Reach | Cinder Rift | the Grey Sound |
| Bloom Edge, Violet Reach | Goldleaf, Redwash Flats, Ironbluff | the Long Sea, where the map wraps |

**Orbit links:** Pathfinder's Landing (and any Orbital Lift) reaches Argos.
